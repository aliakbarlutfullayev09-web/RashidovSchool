import { createClient } from '@supabase/supabase-js';
import { mockStats, mockRedZones, mockCourses, mockLessons, mockTeachers, mockAllUsers } from '../mock/data';
import { mergeExamPortalData, normalizeSubjectKey } from './examDefaults';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

let sessionJwt = null;
let cachedInitData = '';

export function setSupabaseAuthToken(token) {
  sessionJwt = token || null;
}

export function setTelegramInitData(initData) {
  cachedInitData = initData || '';
}

const authedFetch = (input, init = {}) => {
  const headers = new Headers(init.headers || {});
  if (sessionJwt) {
    headers.set('Authorization', `Bearer ${sessionJwt}`);
  }
  return fetch(input, { ...init, headers });
};

export const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, { global: { fetch: authedFetch } })
    : createClient('https://invalid.supabase.local', 'missing-anon-key', {
        global: {
          fetch: async () => {
            throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not configured');
          },
        },
      });

export async function authenticateTelegramAdmin(initData) {
  if (!initData) {
    return { ok: false, status: 401, error: 'Missing Telegram initData' };
  }
  setTelegramInitData(initData);
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
  const endpoints = apiUrl
    ? [`${apiUrl}/api/auth/telegram`, '/api/auth/telegram']
    : ['/api/auth/telegram'];

  let lastError = 'Authorization failed';
  let lastStatus = 401;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData, app: 'admin' }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) continue;
      const data = await resp.json();
      if (resp.ok && data?.ok && data?.user) {
        if (data.token) {
          setSupabaseAuthToken(data.token);
        }
        return { ok: true, status: 200, token: data.token || null, user: data.user };
      }
      lastStatus = resp.status;
      lastError = data?.error || data?.detail || lastError;
      if (resp.status === 401 || resp.status === 403) break;
    } catch (e) {
      lastError = e?.message || lastError;
    }
  }
  return { ok: false, status: lastStatus, error: lastError };
}

export const api = {
  // Video Checkpoints (with questions table fallback for resilient cloud persistence)
  getVideoCheckpoints: async (lessonId) => {
    try {
      const { data, error } = await supabase
        .from('video_checkpoints')
        .select('*')
        .eq('lesson_id', lessonId)
        .order('trigger_time_sec', { ascending: true });
      
      if (!error && data) {
        return data.map(cp => ({
          ...cp,
          trigger_time_sec: cp.trigger_time_sec || 0,
          rewind_to_sec: cp.rewind_to_sec ?? cp.rewind_time_sec ?? 0,
          rewind_time_sec: cp.rewind_time_sec ?? cp.rewind_to_sec ?? 0,
          question_text: cp.question_text || cp.question || '',
          question: cp.question || cp.question_text || '',
          correct_option_index: cp.correct_option_index ?? cp.correct_option ?? 0,
          correct_option: cp.correct_option ?? cp.correct_option_index ?? 0
        }));
      }

      // Fallback: load from questions table where image_url starts with cp_meta:
      const { data: qData } = await supabase
        .from('questions')
        .select('*')
        .eq('lesson_id', lessonId);

      if (qData && qData.length > 0) {
        const cps = [];
        qData.forEach(q => {
          if (q.image_url && q.image_url.startsWith('cp_meta:')) {
            try {
              const meta = JSON.parse(q.image_url.replace('cp_meta:', ''));
              cps.push({
                id: q.id,
                lesson_id: q.lesson_id,
                trigger_time_sec: meta.trigger_time_sec || 0,
                rewind_to_sec: meta.rewind_time_sec || 0,
                rewind_time_sec: meta.rewind_time_sec || 0,
                question_text: q.text,
                question: q.text,
                options: Array.isArray(q.options) ? q.options : [],
                correct_option_index: q.correct_option_index,
                correct_option: q.correct_option_index
              });
            } catch {}
          }
        });
        return cps.sort((a, b) => a.trigger_time_sec - b.trigger_time_sec);
      }
    } catch (e) {
      console.warn('Error fetching checkpoints:', e);
    }
    return [];
  },

  saveVideoCheckpoints: async (lessonId, checkpoints) => {
    try {
      // 1. Try video_checkpoints table
      const { error: delError } = await supabase.from('video_checkpoints').delete().eq('lesson_id', lessonId);
      
      if (!delError) {
        if (checkpoints && checkpoints.length > 0) {
          const { error: insError } = await supabase.from('video_checkpoints').insert(
            checkpoints.map(cp => ({
              lesson_id: lessonId,
              trigger_time_sec: cp.trigger_time_sec || 0,
              rewind_time_sec: cp.rewind_time_sec !== undefined ? cp.rewind_time_sec : (cp.rewind_to_sec || 0),
              question: cp.question || cp.question_text || '',
              options: cp.options || [],
              correct_option: cp.correct_option !== undefined ? cp.correct_option : (cp.correct_option_index || 0)
            }))
          );
          if (!insError) return true;
        } else {
          return true;
        }
      }

      // 2. Fallback: Store checkpoints in questions table with cp_meta: image_url
      // Delete existing checkpoint questions for this lesson
      const { data: existingQ } = await supabase.from('questions').select('id, image_url').eq('lesson_id', lessonId);
      if (existingQ && existingQ.length > 0) {
        const cpIdsToDelete = existingQ
          .filter(q => q.image_url && q.image_url.startsWith('cp_meta:'))
          .map(q => q.id);
        if (cpIdsToDelete.length > 0) {
          await supabase.from('questions').delete().in('id', cpIdsToDelete);
        }
      }

      if (checkpoints && checkpoints.length > 0) {
        const rows = checkpoints.map(cp => ({
          lesson_id: lessonId,
          text: cp.question || cp.question_text || '',
          options: cp.options || [],
          correct_option_index: cp.correct_option !== undefined ? cp.correct_option : (cp.correct_option_index || 0),
          time_limit: 30,
          image_url: `cp_meta:${JSON.stringify({
            trigger_time_sec: cp.trigger_time_sec || 0,
            rewind_time_sec: cp.rewind_time_sec !== undefined ? cp.rewind_time_sec : (cp.rewind_to_sec || 0)
          })}`
        }));
        const { error: fallbackInsErr } = await supabase.from('questions').insert(rows);
        if (fallbackInsErr) {
          console.error('Fallback save error:', fallbackInsErr);
          return false;
        }
      }
      return true;
    } catch (e) {
      console.error('Error saving checkpoints:', e);
      return false;
    }
  },

  deleteVideoCheckpoint: async (id) => {
    try {
      await supabase.from('video_checkpoints').delete().eq('id', id);
      await supabase.from('questions').delete().eq('id', id);
      return true;
    } catch (e) {
      console.error('Error deleting checkpoint:', e);
      return false;
    }
  },

  getUser: async (telegramId) => {
    const { data, error } = await supabase.from('users').select('*').eq('telegram_id', telegramId).single();
    if (error) {
      console.error('Error fetching user:', error);
      return null;
    }
    return data;
  },

  getSubjectStats: async (subjectId) => {
    try {
      // 1. Total students
      const { count: studentsCount } = await supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'student');
      
      // 2. Total lessons in this subject
      const { data: coursesData } = await supabase.from('courses').select('id').eq('subject_id', subjectId || 1);
      const courseIds = (coursesData || []).map(c => c.id);
      
      let lessonsCount = 0;
      let testsCount = 0;
      let avg_score = 0;

      if (courseIds.length > 0) {
        const { data: lessonsData } = await supabase.from('lessons').select('id').in('course_id', courseIds);
        lessonsCount = lessonsData ? lessonsData.length : 0;
        const lessonIds = (lessonsData || []).map(l => l.id);

        if (lessonIds.length > 0) {
          const { data: progressData } = await supabase.from('progress').select('stars').in('lesson_id', lessonIds).gt('stars', 0);
          testsCount = progressData ? progressData.length : 0;
          if (testsCount > 0) {
            const sum = progressData.reduce((acc, curr) => acc + curr.stars, 0);
            avg_score = (sum / testsCount).toFixed(1);
          }
        }
      }

      // Active today
      const today = new Date().toISOString().split('T')[0];
      const { count: activeToday } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('last_active_date', today);

      return {
        total_students: studentsCount || 0,
        total_lessons: lessonsCount,
        total_tests_taken: testsCount,
        avg_score: avg_score || 0,
        active_today: activeToday || 0
      };
    } catch (e) {
      console.error(e);
      return mockStats;
    }
  },

  getRedZones: async (subjectId) => {
    try {
      const { data } = await supabase.from('users').select('*').order('streak_days', { ascending: true }).limit(5);
      return (data || []).map(u => ({
        id: u.telegram_id,
        studentName: u.full_name || `ID ${u.telegram_id}`,
        classGroup: u.class_group || '11-A',
        issue: u.streak_days === 0 ? 'Faollik pasaygan' : `${u.streak_days} kunlik streak`,
        lastActive: u.last_active_date || 'Noma‘lum',
        balance: u.balance || 0
      }));
    } catch {
      return mockRedZones;
    }
  },

  getSubjects: async () => {
    const { data } = await supabase.from('subjects').select('*').order('id');
    return data || [];
  },

  createSubject: async (name) => {
    const { data, error } = await supabase.from('subjects').insert([{ name }]).select().single();
    if (error) {
      alert("Fan yaratishda xatolik: " + error.message);
      return null;
    }
    return data;
  },

  deleteSubject: async (subjectId) => {
    const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
    if (error) alert("Fan o'chirishda xatolik: " + error.message);
    return !error;
  },

  createCourse: async (subjectId, title, price, imageUrl = null) => {
    const cleanImage = imageUrl?.trim() || null;
    let created = null;

    if (cleanImage) {
      const { data: withImg, error: imgErr } = await supabase.from('courses').insert([{
        subject_id: subjectId,
        title,
        price: parseInt(price, 10) || 0,
        image_url: cleanImage
      }]).select().single();
      if (!imgErr && withImg) created = withImg;
    }

    if (!created) {
      const { data: c, error } = await supabase.from('courses').insert([{
        subject_id: subjectId, 
        title, 
        price: parseInt(price, 10) || 0
      }]).select().single();
      
      if (error) {
        console.error("Course creation error:", error);
        alert("Kurs yaratishda xatolik: " + error.message);
        return null;
      }
      created = c;
    }

    if (created && cleanImage) {
      await api.updateCourseMedia(created.id, cleanImage);
      created = { ...created, image_url: cleanImage };
    }
    return created;
  },

  updateCourseMedia: async (courseId, imageUrl) => {
    const cleanImage = imageUrl?.trim() || null;
    try {
      await supabase.from('courses').update({ image_url: cleanImage }).eq('id', courseId);
    } catch {}
    await api._mergeSiteMeta((meta) => {
      const courseImages = { ...(meta.course_images || {}) };
      if (cleanImage) {
        courseImages[String(courseId)] = cleanImage;
      } else {
        delete courseImages[String(courseId)];
      }
      return { ...meta, course_images: courseImages };
    });
    return { success: true, image_url: cleanImage };
  },
  
  createLesson: async (courseId, title, videoUrl, testQuestionCount, thumbnailUrl, duration, isFree) => {
    const cleanThumb = thumbnailUrl?.trim() || null;
    const cleanDuration = duration?.trim() || null;
    try {
      let created = null;
      // 1. Try with extra columns
      const payload = {
        course_id: courseId,
        title,
        video_url: videoUrl,
        test_question_count: testQuestionCount,
        thumbnail_url: cleanThumb,
        duration: cleanDuration,
        is_free: !!isFree
      };
      const { data: l, error } = await supabase.from('lessons').insert([payload]).select().single();
      if (!error && l) {
        created = l;
      } else {
        // 2. Fallback if extra columns don't exist in live table
        const { data: fallbackL, error: fallbackErr } = await supabase.from('lessons').insert([{
          course_id: courseId,
          title,
          video_url: videoUrl,
          test_question_count: testQuestionCount
        }]).select().single();

        if (fallbackErr) {
          console.error("Lesson creation error:", fallbackErr);
          alert("Dars yaratishda xatolik: " + fallbackErr.message);
          return null;
        }
        created = fallbackL;
      }

      if (created && (cleanThumb || cleanDuration)) {
        await api.updateLessonMedia(created.id, { thumbnail_url: cleanThumb, duration: cleanDuration });
        created = { ...created, thumbnail_url: cleanThumb, duration: cleanDuration };
      }
      return created;
    } catch (e) {
      console.error("Lesson creation error:", e);
      return null;
    }
  },

  updateLessonMedia: async (lessonId, { title, thumbnail_url, duration }) => {
    const cleanThumb = thumbnail_url?.trim() || null;
    const cleanDuration = duration?.trim() || null;
    const cleanTitle = typeof title === 'string' ? title.trim() : undefined;
    try {
      const updatePayload = {
        thumbnail_url: cleanThumb,
        duration: cleanDuration,
        ...(cleanTitle !== undefined && cleanTitle ? { title: cleanTitle } : {})
      };
      const { error } = await supabase.from('lessons').update(updatePayload).eq('id', lessonId);
      if (error && cleanTitle !== undefined && cleanTitle) {
        // Fallback if extra media columns don't exist in live table
        await supabase.from('lessons').update({ title: cleanTitle }).eq('id', lessonId);
      }
    } catch {}
    await api._mergeSiteMeta((meta) => {
      const lessonMeta = { ...(meta.lesson_meta || {}) };
      const existing = lessonMeta[String(lessonId)] || {};
      lessonMeta[String(lessonId)] = {
        ...existing,
        ...(thumbnail_url !== undefined ? { thumbnail_url: cleanThumb } : {}),
        ...(duration !== undefined ? { duration: cleanDuration } : {})
      };
      return { ...meta, lesson_meta: lessonMeta };
    });
    return { success: true, title: cleanTitle, thumbnail_url: cleanThumb, duration: cleanDuration };
  },

  updateCourseTitle: async (courseId, title) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return { success: false, error: 'Title is required' };
    try {
      const { error } = await supabase.from('courses').update({ title: cleanTitle }).eq('id', courseId);
      if (error) {
        console.error('updateCourseTitle error:', error);
        alert("Kurs nomini yangilashda xatolik: " + error.message);
        return { success: false, error: error.message };
      }
      return { success: true, title: cleanTitle };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  reorderCourses: async (orderedIds) => {
    try {
      const ids = Array.isArray(orderedIds) ? orderedIds : [];
      const results = await Promise.all(
        ids.map((id, idx) =>
          supabase.from('courses').update({ order_index: idx }).eq('id', id)
        )
      );
      const failed = results.find((r) => r?.error);
      if (failed?.error) {
        console.error('reorderCourses error:', failed.error);
        alert("Kurslar tartibini saqlashda xatolik: " + failed.error.message);
        return { success: false, error: failed.error.message };
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  reorderLessons: async (orderedIds) => {
    try {
      const ids = Array.isArray(orderedIds) ? orderedIds : [];
      const results = await Promise.all(
        ids.map((id, idx) =>
          supabase.from('lessons').update({ order_index: idx }).eq('id', id)
        )
      );
      const failed = results.find((r) => r?.error);
      if (failed?.error) {
        console.error('reorderLessons error:', failed.error);
        alert("Darslar tartibini saqlashda xatolik: " + failed.error.message);
        return { success: false, error: failed.error.message };
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  updateLessonTerms: async (lessonId, terms) => {
    const cleanTerms = Array.isArray(terms) ? terms : [];
    try {
      await supabase.from('lessons').update({ terms: cleanTerms }).eq('id', lessonId);
    } catch {}
    await api._mergeSiteMeta((meta) => {
      const lessonMeta = { ...(meta.lesson_meta || {}) };
      const existing = lessonMeta[String(lessonId)] || {};
      lessonMeta[String(lessonId)] = {
        ...existing,
        terms: cleanTerms
      };
      return { ...meta, lesson_meta: lessonMeta };
    });
    return { success: true, terms: cleanTerms };
  },

  deleteCourse: async (courseId) => {
    const { error } = await supabase.from('courses').delete().eq('id', courseId);
    if (error) alert("Kurs o'chirishda xatolik: " + error.message);
    return !error;
  },

  deleteLesson: async (lessonId) => {
    const { error } = await supabase.from('lessons').delete().eq('id', lessonId);
    if (error) alert("Dars o'chirishda xatolik: " + error.message);
    return !error;
  },

  deleteQuestion: async (questionId) => {
    const { error } = await supabase.from('questions').delete().eq('id', questionId);
    if (error) alert("Savol o'chirishda xatolik: " + error.message);
    return !error;
  },

  createQuestion: async (lessonId, text, options, correctIndex, timeLimit = 30, imageUrl = null) => {
    const cleanImage = imageUrl?.trim() || null;
    const basePayload = {
      lesson_id: lessonId,
      text,
      options,
      correct_option_index: correctIndex,
      time_limit: timeLimit,
    };

    let data = null;
    let error = null;

    if (cleanImage) {
      const res = await supabase
        .from('questions')
        .insert([{ ...basePayload, image_url: cleanImage }])
        .select()
        .single();
      data = res.data;
      error = res.error;
    }

    const isMissingImageCol = error && (
      error.code === 'PGRST204' ||
      error.code === '42703' ||
      /image_url/i.test(error.message || '')
    );

    if (!cleanImage || isMissingImageCol) {
      const res = await supabase
        .from('questions')
        .insert([basePayload])
        .select()
        .single();
      data = res.data;
      error = res.error;

      if (!error && data && cleanImage && isMissingImageCol) {
        await api._mergeSiteMeta((meta) => ({
          ...meta,
          question_images: { ...(meta.question_images || {}), [String(data.id)]: cleanImage },
        }));
        data = { ...data, image_url: cleanImage };
      }
    }

    if (error) {
      console.error("Question creation error:", error);
      alert("Savol saqlashda xatolik: " + error.message);
      return null;
    }
    return data;
  },

  getCourses: async (subjectId) => {
    let query = supabase.from('courses').select('*, lessons(count)').order('order_index');
    if (subjectId) {
      query = query.eq('subject_id', subjectId);
    }
    const [{ data }, meta] = await Promise.all([query, api._readSiteMeta()]);
    const courseImages = meta?.course_images || {};
    return (data || []).map(c => ({
      ...c,
      image_url: c.image_url || courseImages[String(c.id)] || null,
      lessons_count: c.lessons?.[0]?.count || 0
    }));
  },

  getLessons: async (courseId) => {
    const [{ data }, meta] = await Promise.all([
      supabase.from('lessons').select('*, questions(count)').eq('course_id', courseId).order('order_index'),
      api._readSiteMeta()
    ]);
    const lessonMeta = meta?.lesson_meta || {};
    return (data || []).map(l => {
      const m = lessonMeta[String(l.id)] || {};
      return {
        ...l,
        thumbnail_url: l.thumbnail_url || m.thumbnail_url || null,
        duration: l.duration || m.duration || null,
        terms: Array.isArray(l.terms) ? l.terms : (Array.isArray(m.terms) ? m.terms : []),
        questions_count: l.questions?.[0]?.count || 0
      };
    });
  },

  getQuestions: async (lessonId) => {
    const [{ data }, meta] = await Promise.all([
      supabase.from('questions').select('*').eq('lesson_id', lessonId),
      api._readSiteMeta(),
    ]);
    const questionImages = meta?.question_images || {};
    // Filter out checkpoint metadata questions
    return (data || [])
      .filter(q => !q.image_url || !q.image_url.startsWith('cp_meta:'))
      .map(q => ({
        ...q,
        image_url: q.image_url || questionImages[String(q.id)] || null,
      }));
  },

  generatePromo: async (code, bonus, maxUses, createdBy) => {
    const { data, error } = await supabase.from('promo_codes').insert([{
      code: code.trim().toUpperCase(),
      bonus_amount: parseInt(bonus, 10) || 0,
      max_uses: parseInt(maxUses, 10) || 1,
      created_by: createdBy || null
    }]).select().single();

    if (error) {
      console.error("Promo error:", error);
      alert("Promokod yaratishda xatolik: " + error.message);
      return null;
    }
    return data ? { id: data.id, code: data.code, bonus: data.bonus_amount, maxUses: data.max_uses, currentUses: 0, createdAt: data.created_at } : null;
  },

  deletePromo: async ({ id, code }) => {
    try {
      let query = supabase.from('promo_codes').delete();
      if (id !== undefined && id !== null) {
        query = query.eq('id', id);
      } else if (code) {
        query = query.eq('code', String(code).trim().toUpperCase());
      } else {
        return { ok: false, error: "Promokod identifikatori topilmadi" };
      }

      const { data, error } = await query.select('id, code');
      if (error) {
        console.error("Delete promo error:", error);
        if (error.code === '23503') {
          return {
            ok: false,
            error: "Bu promokod o‘quvchilar tomonidan ishlatilgani uchun o‘chirib bo‘lmadi (promo_uses bog‘lanishi mavjud)."
          };
        }
        return { ok: false, error: error.message || "Promokodni o‘chirishda xatolik" };
      }

      if (!Array.isArray(data) || data.length === 0) {
        return { ok: false, error: "Promokodni o‘chirishga ruxsat yo‘q yoki promokod topilmadi" };
      }

      return { ok: true };
    } catch (e) {
      return { ok: false, error: e?.message || "Promokodni o‘chirishda xatolik" };
    }
  },

  addTeacher: async (telegramId, subjectName, permissions) => {
    // 1. Check if user exists in database
    const { data: userExists } = await supabase.from('users').select('telegram_id, full_name').eq('telegram_id', telegramId).single();
    if (!userExists) {
      alert(`Xatolik: ID ${telegramId} raqamli foydalanuvchi bazada topilmadi. Avval o'quvchi ilovani ochishi kerak.`);
      return null;
    }

    // 2. Find subject
    const { data: subjects } = await supabase.from('subjects').select('id, name');
    const matchedSubject = (subjects || []).find(s => 
      s.name.toLowerCase().includes(subjectName.toLowerCase()) || 
      subjectName.toLowerCase().includes(s.name.toLowerCase())
    );
    const assigned_subject_id = matchedSubject ? matchedSubject.id : null;

    // 3. Update user role and permissions
    try {
      await supabase.from('users').update({ 
        role: 'teacher',
        permissions: permissions,
        assigned_subject_id: assigned_subject_id
      }).eq('telegram_id', telegramId);
    } catch {
      await supabase.from('users').update({ role: 'teacher' }).eq('telegram_id', telegramId);
    }

    // 4. Upsert into subject_admins
    if (assigned_subject_id) {
      const { error: saErr } = await supabase.from('subject_admins').upsert({
        user_id: telegramId,
        subject_id: assigned_subject_id,
        permissions: permissions
      }, { onConflict: 'user_id, subject_id' });
      if (saErr) console.warn('subject_admins upsert warning:', saErr.message);
    }
    
    return { 
      telegram_id: telegramId, 
      full_name: userExists.full_name || `ID ${telegramId}`, 
      permissions, 
      subject: matchedSubject ? matchedSubject.name : subjectName 
    };
  },

  removeTeacher: async (telegramId) => {
    try {
      await supabase.from('users').update({ 
        role: 'student',
        permissions: { can_promo: false, can_gift: false, can_send: false },
        assigned_subject_id: null
      }).eq('telegram_id', telegramId);
    } catch {
      await supabase.from('users').update({ role: 'student' }).eq('telegram_id', telegramId);
    }
    const { error: rmSaErr } = await supabase.from('subject_admins').delete().eq('user_id', telegramId);
    if (rmSaErr) console.warn('subject_admins delete warning:', rmSaErr.message);
    return true;
  },
  
  getTeachers: async () => {
    try {
      const { data } = await supabase.from('users').select('*').in('role', ['teacher', 'superadmin']);
      const { data: subjects } = await supabase.from('subjects').select('id, name');
      const subMap = (subjects || []).reduce((acc, s) => ({ ...acc, [s.id]: s.name }), {});

      return (data || []).map(u => ({
        telegram_id: u.telegram_id,
        full_name: u.full_name || `ID ${u.telegram_id}`,
        subject: u.role === 'superadmin' ? 'Barcha fanlar' : (subMap[u.assigned_subject_id] || 'O‘qituvchi'),
        permissions: u.role === 'superadmin' ? {
          can_promo: true,
          can_gift: true,
          can_send: true
        } : (u.permissions || { can_promo: false, can_gift: false, can_send: false })
      }));
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  
  getAllUsers: async () => {
    const { data } = await supabase.from('users').select('*').order('created_at', { ascending: false });
    return data || [];
  },

  getStudentTelegramProfile: async (telegramId) => {
    const id = Number(telegramId);
    if (!id || Number.isNaN(id)) return null;
    const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
    const endpoints = apiUrl
      ? [
          `${apiUrl}/api/admin/student-profile/${encodeURIComponent(id)}`,
          `/api/admin/student-profile?telegramId=${encodeURIComponent(id)}`,
        ]
      : [`/api/admin/student-profile?telegramId=${encodeURIComponent(id)}`];
    const authHeaders = {};
    if (sessionJwt) authHeaders.Authorization = `Bearer ${sessionJwt}`;
    if (cachedInitData) authHeaders['X-Telegram-Init-Data'] = cachedInitData;

    for (const url of endpoints) {
      try {
        const res = await fetch(url, { headers: authHeaders });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) continue;
        const json = await res.json();
        if (json?.ok && json?.profile) {
          return json.profile;
        }
      } catch {}
    }
    return null;
  },

  sendMessageToStudent: async (telegramId, text) => {
    const id = Number(telegramId);
    const cleanText = (text || '').trim();
    if (!id || !cleanText) return { success: false, error: 'ID yoki xabar bo‘sh' };

    const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
    const endpoints = apiUrl
      ? [`${apiUrl}/api/admin/send-message`, '/api/admin/send-message']
      : ['/api/admin/send-message'];
    const headers = { 'Content-Type': 'application/json' };
    if (sessionJwt) headers.Authorization = `Bearer ${sessionJwt}`;
    if (cachedInitData) headers['X-Telegram-Init-Data'] = cachedInitData;

    let lastError = 'Xabar yuborish xizmati topilmadi';
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ telegramId: id, text: cleanText }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) continue;
        const json = await res.json();
        if (res.ok && json?.ok) {
          return { success: true };
        }
        lastError = json?.error || json?.detail || lastError;
      } catch (e) {
        lastError = e?.message || lastError;
      }
    }
    return { success: false, error: lastError };
  },
  
  updateUserBalance: async (telegramId, newBalance, giftAmount = null) => {
    let delta = giftAmount;
    if (delta === null || delta === undefined) {
      const { data: curr } = await supabase.from('users').select('balance').eq('telegram_id', telegramId).single();
      delta = Number(newBalance || 0) - Number(curr?.balance || 0);
    }
    const { data: rpcRes, error } = await supabase.rpc('admin_gift_balance', {
      p_target_user_id: Number(telegramId),
      p_delta: Math.trunc(Number(delta || 0)),
      p_description: delta !== null ? `Ustoz / Admin tomonidan neyronlar kiritildi: ${delta > 0 ? '+' : ''}${delta} 🧠` : null
    });
    if (error) {
      console.error('admin_gift_balance error:', error);
      return null;
    }
    return { telegram_id: telegramId, balance: rpcRes?.new_balance ?? newBalance };
  },

  getAllStats: async () => {
    try {
      // 1. Total students
      const { count: studentsCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student');
        
      // 2. Total lessons
      const { count: lessonsCount } = await supabase
        .from('lessons')
        .select('*', { count: 'exact', head: true });

      // 3. Tests taken (progress with stars > 0)
      const { data: progressData } = await supabase
        .from('progress')
        .select('stars')
        .gt('stars', 0);

      const testsCount = progressData ? progressData.length : 0;
      let avg_score = 0;
      if (testsCount > 0) {
        const sum = progressData.reduce((acc, curr) => acc + curr.stars, 0);
        avg_score = (sum / testsCount).toFixed(1);
      }

      // 4. Active today
      const today = new Date().toISOString().split('T')[0];
      const { count: activeToday } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('last_active_date', today);

      return {
        total_students: studentsCount || 0,
        total_lessons: lessonsCount || 0,
        total_tests_taken: testsCount,
        avg_score: avg_score || 0,
        active_today: activeToday || 0
      };
    } catch (e) {
      console.error(e);
      return mockStats;
    }
  },

  _readSiteMeta: async () => {
    try {
      const { data, error } = await supabase
        .from('subjects')
        .select('id, description')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data?.description) {
        const parsed = JSON.parse(data.description);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {}
    return {};
  },

  _mergeSiteMeta: async (updater) => {
    try {
      const current = await api._readSiteMeta();
      const next = updater(current);
      const jsonStr = JSON.stringify(next);
      const { error } = await supabase
        .from('subjects')
        .update({ description: jsonStr })
        .eq('id', 1);
      if (error) throw error;
      return { success: true, data: next };
    } catch (e) {
      console.error('Error updating site metadata:', e);
      return { success: false, error: e.message };
    }
  },

  // Testlar & Exam Portal Configuration (Per-subject exam_portal_configs with teacher RLS)
  getExamPortalData: async (subjectRows = []) => {
    try {
      const { data: cfgRows, error: cfgErr } = await supabase
        .from('exam_portal_configs')
        .select('subject_id, subject_key, config')
        .order('subject_id');

      if (!cfgErr && Array.isArray(cfgRows) && cfgRows.length > 0) {
        const subjectsMap = {};
        for (const row of cfgRows) {
          if (row?.subject_key && row?.config && typeof row.config === 'object') {
            subjectsMap[row.subject_key] = row.config;
          }
        }
        return mergeExamPortalData({ version: 1, subjects: subjectsMap }, subjectRows);
      }

      const meta = await api._readSiteMeta();
      return mergeExamPortalData(meta?.exam_portal_data || null, subjectRows);
    } catch (e) {
      console.warn('Error fetching exam portal data:', e);
      return mergeExamPortalData(null, subjectRows);
    }
  },

  saveExamPortalData: async (examPortalData, targetSubjectKey = null, targetSubjectId = null) => {
    try {
      const subjectsPayload = examPortalData?.subjects || {};
      const keysToSave = targetSubjectKey ? [targetSubjectKey] : Object.keys(subjectsPayload);
      if (keysToSave.length === 0) {
        return { success: false, error: 'Нет данных предмета для сохранения' };
      }

      let subjectRows = [];
      if (!targetSubjectId || keysToSave.length > 1) {
        const { data: rows } = await supabase.from('subjects').select('id, name').order('id');
        subjectRows = Array.isArray(rows) ? rows : [];
      }

      const upsertRows = [];
      for (const key of keysToSave) {
        const bundle = subjectsPayload[key];
        if (!bundle || typeof bundle !== 'object') continue;
        let subId = targetSubjectKey === key && targetSubjectId ? Number(targetSubjectId) : null;
        if (!subId) {
          const matched = subjectRows.find((r) => normalizeSubjectKey(r) === key);
          if (matched?.id) subId = Number(matched.id);
        }
        if (!subId) continue;
        upsertRows.push({
          subject_id: subId,
          subject_key: key,
          config: bundle,
          updated_at: new Date().toISOString()
        });
      }

      if (upsertRows.length === 0) {
        return { success: false, error: 'Не найден subject_id для сохранения' };
      }

      const { error } = await supabase
        .from('exam_portal_configs')
        .upsert(upsertRows, { onConflict: 'subject_id' });

      if (error) throw error;
      return { success: true, data: examPortalData };
    } catch (e) {
      console.error('Error saving exam portal config:', e);
      return { success: false, error: e.message };
    }
  },

  // Support Contacts Management (Superadmin)
  getSupportContacts: async () => {
    try {
      const parsed = await api._readSiteMeta();
      if (parsed && typeof parsed === 'object' && (parsed.bio || parsed.chem || parsed.tech || parsed.website)) {
        return {
          bio: parsed.bio || { telegram: '@rashidov_bio_mentor', phone: '+998 90 123 45 67' },
          chem: parsed.chem || { telegram: '@rashidov_chem_mentor', phone: '+998 90 765 43 21' },
          tech: parsed.tech || { telegram: '@rashidov_support', phone: '+998 71 200 00 00' },
          website: parsed.website || 'https://rashidovschool.uz'
        };
      }
    } catch (e) {
      console.warn('Error fetching support contacts:', e);
    }

    try {
      const cached = localStorage.getItem('rb_support_contacts');
      if (cached) return JSON.parse(cached);
    } catch {}

    return {
      bio: { telegram: '@rashidov_bio_mentor', phone: '+998 90 123 45 67' },
      chem: { telegram: '@rashidov_chem_mentor', phone: '+998 90 765 43 21' },
      tech: { telegram: '@rashidov_support', phone: '+998 71 200 00 00' },
      website: 'https://rashidovschool.uz'
    };
  },

  saveSupportContacts: async (contacts) => {
    try {
      const res = await api._mergeSiteMeta((meta) => ({
        ...meta,
        ...contacts
      }));
      if (!res.success) throw new Error(res.error);
      try {
        localStorage.setItem('rb_support_contacts', JSON.stringify(contacts));
      } catch {}
      return { success: true };
    } catch (e) {
      console.error('Error saving support contacts:', e);
      return { success: false, error: e.message };
    }
  }
};

async function callAdminApi(endpoint, payload) {
  const headers = { 'Content-Type': 'application/json' };
  if (sessionJwt) {
    headers.Authorization = `Bearer ${sessionJwt}`;
  }
  if (cachedInitData) {
    headers['X-Telegram-Init-Data'] = cachedInitData;
  }
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Invalid response' };
    }
    return await resp.json();
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

export const adminGroupsApi = {
  list: () => callAdminApi('/api/admin/groups', { action: 'list' }),
  create: (name) => callAdminApi('/api/admin/groups', { action: 'create', name }),
  regenerateLink: (groupId) => callAdminApi('/api/admin/groups', { action: 'regenerate_link', groupId }),
  deleteGroup: (groupId) => callAdminApi('/api/admin/groups', { action: 'delete', groupId }),
  removeMember: (groupId, telegramId) =>
    callAdminApi('/api/admin/groups', { action: 'remove_member', groupId, telegramId }),
  moveMember: (telegramId, targetGroupId) =>
    callAdminApi('/api/admin/groups', { action: 'move_member', telegramId, targetGroupId }),
};
