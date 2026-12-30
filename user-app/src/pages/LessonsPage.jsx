import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import VideoPlayer from '../components/VideoPlayer';
import RashidovLogo from '../components/RashidovLogo';
import SubjectBannerEffects from '../components/SubjectBannerEffects';
import { getSubjects, getCoursesAndLessons, getProgress, getVideoCheckpoints, getQuestions, submitLessonQuiz, sendLessonVideoToBot } from '../api/supabase';
import { mockSubjects } from '../mock/data';
import { 
  Play, Search, X, Bookmark, BookmarkCheck, Clock, 
  ChevronRight, MoreHorizontal, Trophy, RotateCcw,
  Download, Loader2, Check
} from 'lucide-react';
import ConfettiBurst from '../components/ConfettiBurst';
import ExamMistakeReview from '../components/ExamMistakeReview';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useHaptic } from '../hooks/useHaptic';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useVideoDurations } from '../hooks/useVideoDurations';
import DesktopSubjectCarousel from '../components/DesktopSubjectCarousel';
import AppGlassButton from '../components/AppGlassButton';

const DEFAULT_COVER_IMAGE = 'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=800&q=80';

const SEARCH_EXAMPLE_TOPICS = {
  biologiya: {
    uz: [
      'Mitoz', 'Meyoz', 'Fotosintez', 'DNK replikatsiyasi', 'Hujayra membranasi',
      'Mitoxondriya', 'Ribosoma', 'Glikoliz', 'Krebs sikli', 'Transkripsiya',
      'Translyatsiya', 'Mendel qonunlari', 'Krossingover', 'Xromosomalar', 'RNK turlari',
      'Fermentlar', 'Osmos', 'Golji majmuasi', 'Lizosoma', 'Mutatsiyalar',
      'Evolyutsiya', 'Ekotizim', 'Qon aylanishi', 'Nefron', 'Neyron va sinaps',
    ],
    ru: [
      'Митоз', 'Мейоз', 'Фотосинтез', 'Репликация ДНК', 'Клеточная мембрана',
      'Митохондрия', 'Рибосома', 'Гликолиз', 'Цикл Кребса', 'Транскрипция',
      'Трансляция', 'Законы Менделя', 'Кроссинговер', 'Хромосомы', 'Виды РНК',
      'Ферменты', 'Осмос', 'Аппарат Гольджи', 'Лизосома', 'Мутации',
      'Эволюция', 'Экосистема', 'Кровообращение', 'Нефрон', 'Нейрон и синапс',
    ],
  },
  kimyo: {
    uz: [
      'Atom tuzilishi', 'Mendeleyev jadvali', "Kovalent bog'lanish", "Ion bog'lanish", "Vodorod bog'lanish",
      'Mol va molar massa', 'Oksidlanish-qaytarilish', 'Elektroliz', 'Gidroliz', 'Kislotalar va asoslar',
      'Tuzlar', 'pH shkalasi', 'Kimyoviy muvozanat', 'Reaksiya tezligi', 'Katalizatorlar',
      'Alkanlar', 'Alkenlar', 'Alkinlar', 'Benzol halqasi', 'Spirtlar',
      'Aldegidlar', 'Karbon kislotalar', 'Esterlar', 'Polimerlar', 'Termokimyo',
    ],
    ru: [
      'Строение атома', 'Таблица Менделеева', 'Ковалентная связь', 'Ионная связь', 'Водородная связь',
      'Моль и молярная масса', 'ОВР', 'Электролиз', 'Гидролиз', 'Кислоты и основания',
      'Соли', 'Шкала pH', 'Химическое равновесие', 'Скорость реакции', 'Катализаторы',
      'Алканы', 'Алкены', 'Алкины', 'Бензольное кольцо', 'Спирты',
      'Альдегиды', 'Карбоновые кислоты', 'Эфиры', 'Полимеры', 'Термохимия',
    ],
  },
  matematika: {
    uz: [
      'Kvadrat tenglama', 'Logarifm', 'Hosila', 'Integral', 'Trigonometriya',
      'Progressiya', 'Vektorlar', 'Ehtimollar nazariyasi', 'Matritsalar', 'Tengsizliklar',
    ],
    ru: [
      'Квадратные уравнения', 'Логарифмы', 'Производная', 'Интеграл', 'Тригонометрия',
      'Прогрессия', 'Векторы', 'Теория вероятностей', 'Матрицы', 'Неравенства',
    ],
  },
};

function parseDurationToSeconds(dur) {
  if (!dur) return 0;
  if (typeof dur === 'number' && Number.isFinite(dur)) return Math.max(0, Math.floor(dur));
  const str = String(dur).trim();
  if (!str) return 0;
  if (str.includes(':')) {
    const parts = str.split(':').map((n) => parseInt(n, 10));
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const num = parseFloat(str);
  if (!Number.isNaN(num) && /daq|min|м/i.test(str)) return Math.round(num * 60);
  if (!Number.isNaN(num)) return Math.round(num);
  return 0;
}

function getLessonWatchState(lesson, uid, progressMap = {}, durationsById = {}) {
  const prog = progressMap[lesson?.id];
  const isCompletedByStars = Boolean(prog && prog.stars > 0);

  let parsed = null;
  try {
    const raw = localStorage.getItem(`rb_watch_progress_${uid || 'guest'}_${lesson?.id}`);
    if (raw) parsed = JSON.parse(raw);
  } catch {}

  const maxWatchedSeconds = Number(parsed?.maxWatchedSeconds) || 0;
  const lastPositionSeconds = Number(parsed?.lastPosition) || 0;
  const effectiveWatchedSeconds = Math.max(maxWatchedSeconds, lastPositionSeconds);
  const storedDuration = Number(parsed?.duration) || 0;
  const resolvedDuration = storedDuration > 0
    ? storedDuration
    : parseDurationToSeconds(durationsById[lesson?.id] || lesson?.duration);

  const isCompletedByWatch = Boolean(parsed?.completed)
    || (resolvedDuration > 0 && maxWatchedSeconds >= Math.max(1, resolvedDuration - 2));

  const isCompleted = isCompletedByStars || isCompletedByWatch;
  const hasStarted = effectiveWatchedSeconds > 0;
  const isInProgress = hasStarted && !isCompleted;

  const pct = resolvedDuration > 0
    ? Math.max(1, Math.min(99, Math.round((effectiveWatchedSeconds / resolvedDuration) * 100)))
    : Math.max(1, Math.min(99, Math.round((effectiveWatchedSeconds / 600) * 100)));

  const updatedAtMs = parsed?.updatedAt ? (Date.parse(parsed.updatedAt) || 0) : 0;

  return {
    lesson,
    hasStarted,
    isCompleted,
    isInProgress,
    pct,
    updatedAtMs,
  };
}

export default function LessonsPage({ user, onPlayingChange, onRegisterBackAction }) {
  const { t, lang } = useLanguage();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { selectionChanged, impactLight, impactMedium } = useHaptic();
  const isDesktop = useIsDesktop();

  const LESSON_FILTER_TABS = [
    { id: 'unwatched', label: lang === 'ru' ? 'Непросмотренные' : 'Ko‘rilmagan' },
    { id: 'continue', label: lang === 'ru' ? 'Повторить' : 'Qaytarish' },
    { id: 'saved', label: lang === 'ru' ? 'Сохранённые' : 'Saqlangan' }
  ];

  // Telegram client & BackButton support detection
  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
  const isTelegramWithBack = Boolean(
    tg && tg.initData !== undefined && tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')
  );

  // Navigation views: 'carousel' (Screen 1) | 'subject_hub' (Screen 2) | 'lesson_list' (Screen 3)
  const [currentView, setCurrentView] = useState('carousel');

  // Subjects & courses (seed immediately with mockSubjects to prevent blank frame before fetch completes)
  const [subjects, setSubjects] = useState(mockSubjects);
  const [activeSubjectIndex, setActiveSubjectIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1); // 1 = next, -1 = prev (spring jump & slide transition)
  const [selectedCourse, setSelectedCourse] = useState(null); // Category filter (e.g. Botanika)

  const [courses, setCourses] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [progressMap, setProgressMap] = useState({});
  const [loading, setLoading] = useState(true);
  const durationsById = useVideoDurations(lessons);

  const courseById = React.useMemo(() => {
    return courses.reduce((acc, c) => {
      acc[c.id] = c;
      return acc;
    }, {});
  }, [courses]);

  const getLessonCover = (lesson) =>
    lesson?.thumbnail_url || courseById[lesson?.course_id]?.image_url || DEFAULT_COVER_IMAGE;

  const getLessonDuration = (lesson) => durationsById[lesson?.id] || lesson?.duration || null;

  const getLessonCategory = (lesson) =>
    lesson?.category_name || courseById[lesson?.course_id]?.title || activeSubject?.name || 'Biologiya';

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'unwatched' | 'continue' | 'saved'
  const randomSeedRef = useRef(Math.floor(Math.random() * 100000));
  const [savedLessonIds, setSavedLessonIds] = useState(() => {
    try {
      const saved = localStorage.getItem('rb_saved_lessons');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Unfinished lessons for "Ko'rishni davom ettirish" carousel/grid (up to 3 most recent)
  const [continueLessons, setContinueLessons] = useState([]);

  // Video playback & bot download state
  const [playingLesson, setPlayingLesson] = useState(null);
  const [checkpoints, setCheckpoints] = useState([]);
  const [lessonQuiz, setLessonQuiz] = useState(null);
  const [downloadingLessonId, setDownloadingLessonId] = useState(null);
  const [downloadedLessonIds, setDownloadedLessonIds] = useState([]);
  const [downloadToast, setDownloadToast] = useState(null);

  // Carousel touch swipe handling
  const touchStartXRef = useRef(0);
  const mobileCarouselRef = useRef(null);
  const subjectNavRef = useRef({ next: () => {}, prev: () => {} });
  const touchStartYRef = useRef(0);
  const savedScrollPositionRef = useRef(0);
  const loadRequestIdRef = useRef(0);
  const loadedSubjectIdRef = useRef(null);

  // Sync playing state up to App to hide TabBar (and reset on unmount)
  useEffect(() => {
    if (onPlayingChange) {
      onPlayingChange(!!playingLesson);
    }
  }, [playingLesson, onPlayingChange]);

  useEffect(() => {
    return () => {
      onPlayingChange?.(false);
      onRegisterBackAction?.(null);
    };
  }, [onPlayingChange, onRegisterBackAction]);

  // Load subjects on mount
  useEffect(() => {
    loadSubjects();
  }, []);

  const loadSubjects = async () => {
    try {
      const dbSubjects = await getSubjects();
      if (dbSubjects && dbSubjects.length > 0) {
        setSubjects(dbSubjects);
      }
    } catch (e) {
      console.warn("Error loading subjects:", e);
    }
  };

  const activeSubject = subjects[activeSubjectIndex] || subjects[0] || { 
    id: 1, 
    key: 'biologiya', 
    name: 'Biologiya',
    bg_gradient: 'from-[#031B13] via-[#020E0A] to-[#000000]',
    border_class: 'border-emerald-500/35',
    shadow_class: 'shadow-[0_0_50px_rgba(16,185,129,0.22)]'
  };

  const searchPlaceholder = useMemo(() => {
    const rawKey = `${activeSubject?.key || ''} ${activeSubject?.name || ''}`.toLowerCase();
    const bucket = rawKey.includes('kim') || rawKey.includes('хим') || rawKey.includes('chem')
      ? 'kimyo'
      : rawKey.includes('mat') || rawKey.includes('мат')
      ? 'matematika'
      : 'biologiya';
    const pool = SEARCH_EXAMPLE_TOPICS[bucket]?.[lang === 'ru' ? 'ru' : 'uz'] || SEARCH_EXAMPLE_TOPICS.biologiya.uz;
    const topicIdx = (randomSeedRef.current + (Number(activeSubject?.id) || 0) * 7) % pool.length;
    const topic = pool[topicIdx];
    return lang === 'ru' ? `Например: ${topic}` : `Masalan: ${topic}`;
  }, [activeSubject?.key, activeSubject?.name, activeSubject?.id, lang]);

  // Load courses & lessons whenever active subject changes
  useEffect(() => {
    loadData();
  }, [activeSubject?.id, user]);

  const loadData = async () => {
    const requestId = ++loadRequestIdRef.current;
    const targetSubjectId = activeSubject.id;
    const subjectChanged = loadedSubjectIdRef.current !== targetSubjectId;
    loadedSubjectIdRef.current = targetSubjectId;

    setLoading(true);
    setContinueLessons([]);
    if (subjectChanged) {
      setCourses([]);
      setLessons([]);
    }
    try {
      const { courses: dbCourses, lessons: allLessons } = await getCoursesAndLessons(targetSubjectId);
      if (requestId !== loadRequestIdRef.current) return;
      setCourses(dbCourses || []);
      setLessons(allLessons || []);

      // User progress
      let pMap = {};
      const userUid = user?.telegram_id || user?.id;
      if (userUid) {
        const prog = await getProgress(userUid);
        if (requestId !== loadRequestIdRef.current) return;
        if (prog && prog.length > 0) {
          prog.forEach(p => { pMap[p.lesson_id] = p; });
        }
        setProgressMap(pMap);
      }

      // Check most recent unfinished watched lesson
      findLastWatchedLesson(allLessons, pMap, durationsById);
    } catch (err) {
      console.error("Error loading subject data:", err);
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const findLastWatchedLesson = (allLessons, pMap = progressMap, dMap = durationsById) => {
    if (!allLessons || allLessons.length === 0) {
      setContinueLessons([]);
      return;
    }

    const uid = user?.telegram_id || user?.id || 'guest';
    const inProgress = [];

    for (const l of allLessons) {
      const state = getLessonWatchState(l, uid, pMap, dMap);
      if (!state.isInProgress) continue;
      inProgress.push({
        lesson: state.lesson,
        pct: state.pct,
        updatedAtMs: state.updatedAtMs,
      });
    }

    inProgress.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    setContinueLessons(inProgress.slice(0, 3));
  };

  // Re-evaluate continue-watching card whenever durations/progress resolve or after returning from video/quiz
  useEffect(() => {
    if (!playingLesson && !lessonQuiz) {
      findLastWatchedLesson(lessons, progressMap, durationsById);
    }
  }, [lessons, progressMap, durationsById, playingLesson, lessonQuiz, user]);

  const handleNextSubject = () => {
    impactLight();
    selectionChanged();
    setSlideDirection(1);
    setActiveSubjectIndex(prev => (prev + 1) % (subjects.length || 1));
  };

  const handlePrevSubject = () => {
    impactLight();
    selectionChanged();
    setSlideDirection(-1);
    setActiveSubjectIndex(prev => (prev - 1 + subjects.length) % (subjects.length || 1));
  };

  subjectNavRef.current = { next: handleNextSubject, prev: handlePrevSubject };

  // Two-finger trackpad horizontal swipe + mouse wheel (vertical deltaY) for narrow-window subject carousel
  // Strictly 1 swipe/scroll gesture = 1 subject card (animation cooldown + momentum idle lock)
  useEffect(() => {
    if (currentView !== 'carousel' || isDesktop) return;
    const el = mobileCarouselRef.current;
    if (!el || (subjects.length || 0) <= 1) return;

    let acc = 0;
    let momentumLocked = false;
    let lockedUntil = 0;
    let lastDir = 0;
    let idleTimer = 0;

    const onWheel = (e) => {
      const unitScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unitScale;
      const dy = e.deltaY * unitScale;
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      if (!Number.isFinite(delta) || Math.abs(delta) < 0.5) return;

      e.preventDefault();

      const now = performance.now();
      const dir = Math.sign(delta);
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        acc = 0;
        momentumLocked = false;
        lastDir = 0;
      }, 240);

      if (momentumLocked && dir !== lastDir && Math.abs(delta) >= 24 && now >= lockedUntil - 160) {
        momentumLocked = false;
        acc = 0;
      }
      if (momentumLocked || now < lockedUntil) return;

      acc += delta;
      if (Math.abs(acc) >= 32) {
        if (acc > 0) {
          subjectNavRef.current.next();
          lastDir = 1;
        } else {
          subjectNavRef.current.prev();
          lastDir = -1;
        }
        acc = 0;
        momentumLocked = true;
        lockedUntil = now + 420;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(idleTimer);
    };
  }, [currentView, isDesktop, subjects.length]);

  const toggleBookmark = (e, lessonId) => {
    e.stopPropagation();
    impactLight();
    setSavedLessonIds(prev => {
      const updated = prev.includes(lessonId) 
        ? prev.filter(id => id !== lessonId)
        : [...prev, lessonId];
      localStorage.setItem('rb_saved_lessons', JSON.stringify(updated));
      return updated;
    });
  };

  const toastTimerRef = useRef(null);
  const slowUploadTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (slowUploadTimerRef.current) clearTimeout(slowUploadTimerRef.current);
    };
  }, []);

  const showDownloadNotice = (text, tone = 'info', { autoHide = true, action = null } = {}) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setDownloadToast({ text, tone, action });
    if (autoHide) {
      toastTimerRef.current = setTimeout(() => {
        setDownloadToast((curr) => (curr?.text === text ? null : curr));
      }, action ? 6000 : 3500);
    }
  };

  const handleOpenBotChat = () => {
    const botUsername = import.meta.env.VITE_BOT_USERNAME || 'RashidovSchool_bot';
    const url = `https://t.me/${botUsername}`;
    if (tg && typeof tg.openTelegramLink === 'function') {
      tg.openTelegramLink(url);
    } else {
      window.open(url, '_blank');
    }
    setDownloadToast(null);
  };

  const handleDownloadLessonToBot = async (e, lesson) => {
    e.stopPropagation();
    impactLight();
    if (!lesson || downloadingLessonId === lesson.id) return;

    if (!lesson.video_url && !lesson.has_video) {
      showDownloadNotice(
        lang === 'ru'
          ? 'Видео для этого урока пока не добавлено'
          : 'Ushbu dars uchun video hali yuklanmagan',
        'error'
      );
      return;
    }

    setDownloadingLessonId(lesson.id);
    showDownloadNotice(
      lang === 'ru'
        ? 'Отправляем видео в бот… подождите немного'
        : 'Video botga yuborilmoqda… bir necha soniya kuting',
      'loading',
      { autoHide: false }
    );

    if (slowUploadTimerRef.current) clearTimeout(slowUploadTimerRef.current);
    slowUploadTimerRef.current = setTimeout(() => {
      showDownloadNotice(
        lang === 'ru'
          ? 'Файл большой, продолжаем загрузку в бот…'
          : 'Fayl katta, botga yuklash davom etmoqda…',
        'loading',
        { autoHide: false }
      );
    }, 5000);

    const res = await sendLessonVideoToBot({ lessonId: lesson.id, lang });

    if (slowUploadTimerRef.current) {
      clearTimeout(slowUploadTimerRef.current);
      slowUploadTimerRef.current = null;
    }
    setDownloadingLessonId(null);

    if (res?.ok) {
      setDownloadedLessonIds((prev) => (prev.includes(lesson.id) ? prev : [...prev, lesson.id]));
      showDownloadNotice(
        lang === 'ru'
          ? 'Видеоурок отправлен вам в бот!'
          : 'Video dars Telegram botga yuborildi!',
        'success',
        {
          action: {
            label: lang === 'ru' ? 'Открыть бот' : 'Botni ochish',
            onClick: handleOpenBotChat,
          },
        }
      );
      return;
    }

    // Fallback inside Telegram Mini App: open bot deep link to receive protected video
    if (tg && tg.initData && lesson.id && (res?.code === 'BOT_TOKEN_MISSING' || res?.code === 'ENDPOINT_UNAVAILABLE' || res?.code === 'BOT_NOT_STARTED')) {
      setDownloadToast(null);
      const deepLink = `https://t.me/RashidovSchool_bot?start=video_${lesson.id}`;
      if (typeof tg.openTelegramLink === 'function') {
        tg.openTelegramLink(deepLink);
      } else {
        window.open(deepLink, '_blank');
      }
      return;
    }

    showDownloadNotice(
      res?.code === 'BOT_NOT_STARTED'
        ? (lang === 'ru'
          ? 'Сначала запустите @RashidovSchool_bot в Telegram (/start)'
          : 'Avval Telegramda @RashidovSchool_bot ga /start bosing')
        : (lang === 'ru'
          ? 'Не удалось отправить видео в бот. Попробуйте в Telegram'
          : 'Videoni botga yuborib bo‘lmadi. Telegram ichida urinib ko‘ring'),
      'error'
    );
  };

  const handleStartLesson = async (lesson) => {
    impactLight();
    savedScrollPositionRef.current = window.scrollY;
    try {
      const cps = await getVideoCheckpoints(lesson.id);
      setCheckpoints(cps && cps.length > 0 ? cps : []);
    } catch {
      setCheckpoints([]);
    }
    setPlayingLesson(lesson);
  };

  const handleBackFromPlayer = async () => {
    setPlayingLesson(null);
    const userUid = user?.telegram_id || user?.id;
    if (userUid) {
      try {
        const prog = await getProgress(userUid);
        const pMap = {};
        (prog || []).forEach(p => { pMap[p.lesson_id] = p; });
        setProgressMap(pMap);
      } catch {}
    }
    setTimeout(() => {
      window.scrollTo({ top: savedScrollPositionRef.current, behavior: 'instant' });
    }, 50);
  };

  // Synchronize Back Action with Telegram Native BackButton via App
  useEffect(() => {
    if (typeof onRegisterBackAction !== 'function') return;

    if (lessonQuiz) {
      window.__rb_exit_video = null;
      onRegisterBackAction(() => {
        impactLight();
        setLessonQuiz(null);
      });
    } else if (playingLesson) {
      window.__rb_exit_video = handleBackFromPlayer;
      onRegisterBackAction(() => handleBackFromPlayer());
    } else {
      window.__rb_exit_video = null;
      if (currentView === 'lesson_list') {
        onRegisterBackAction(() => {
          impactLight();
          setCurrentView('subject_hub');
          setSelectedCourse(null);
          setSearchQuery('');
        });
      } else if (currentView === 'subject_hub') {
        onRegisterBackAction(() => {
          impactLight();
          setCurrentView('carousel');
        });
      } else {
        onRegisterBackAction(null);
      }
    }

    return () => {
      window.__rb_exit_video = null;
    };
  }, [lessonQuiz, playingLesson, currentView, onRegisterBackAction]);

  // Filter lessons
  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/[`'‘’ʼ]/g, "'");

  const filteredLessons = lessons.filter(lesson => {
    if (selectedCourse && lesson.course_id !== selectedCourse.id) {
      return false;
    }
    if (normalizedQuery) {
      const title = (lesson.title || '').toLowerCase().replace(/[`'‘’ʼ]/g, "'");
      const category = (lesson.category_name || '').toLowerCase().replace(/[`'‘’ʼ]/g, "'");
      if (!title.includes(normalizedQuery) && !category.includes(normalizedQuery)) {
        return false;
      }
    }
    const uid = user?.telegram_id || user?.id || 'guest';
    const watchState = getLessonWatchState(lesson, uid, progressMap, durationsById);
    const isSaved = savedLessonIds.includes(lesson.id);

    if (activeFilter === 'unwatched') return !watchState.isCompleted;
    if (activeFilter === 'continue') return watchState.isInProgress;
    if (activeFilter === 'saved') return isSaved;

    return true;
  });

  // If in quiz mode for lesson (scrollable container + DTM-style final banner with confetti & mistake review)
  if (lessonQuiz) {
    const q = lessonQuiz.questions[lessonQuiz.currentQ];
    const isLast = lessonQuiz.currentQ === lessonQuiz.questions.length - 1;

    const handleAnswerQuiz = async (selectedOptionIndex) => {
      impactLight();
      const currentQuestion = lessonQuiz.questions[lessonQuiz.currentQ];
      const newAnswers = {
        ...lessonQuiz.answers,
        [lessonQuiz.currentQ]: selectedOptionIndex,
        ...(currentQuestion?.id !== undefined ? { [String(currentQuestion.id)]: selectedOptionIndex } : {}),
      };

      if (!isLast) {
        setLessonQuiz({ ...lessonQuiz, currentQ: lessonQuiz.currentQ + 1, answers: newAnswers });
      } else {
        const uid = user?.telegram_id || user?.id;
        const attemptId =
          lessonQuiz.attemptId ||
          (typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0').slice(-12)}`);

        // Immediately switch to results view with shimmering skeleton while grading on server
        setLessonQuiz({
          ...lessonQuiz,
          attemptId,
          answers: newAnswers,
          finished: true,
          isGrading: true,
        });

        let gradedQuestions = lessonQuiz.questions;
        let correctCount = 0;
        let pct = 0;
        let stars = 1;

        const serverRes = uid
          ? await submitLessonQuiz(attemptId, lessonQuiz.lesson.id, newAnswers)
          : { ok: false };

        if (serverRes?.ok) {
          correctCount = Number(serverRes.correct_count || 0);
          pct = Number(serverRes.pct || 0);
          stars = Number(serverRes.stars || 1);
          const qResults = Array.isArray(serverRes.question_results) ? serverRes.question_results : [];
          gradedQuestions = lessonQuiz.questions.map((question, idx) => {
            const matched = qResults.find((r) => Number(r.id) === Number(question.id)) || qResults[idx];
            return matched ? { ...question, correct_option_index: matched.correct_option_index } : question;
          });
        }

        setLessonQuiz({
          ...lessonQuiz,
          attemptId,
          questions: gradedQuestions,
          answers: newAnswers,
          finished: true,
          isGrading: false,
          correctCount,
          stars,
          pct,
        });

        if (uid) {
          const prog = await getProgress(uid);
          const pMap = {};
          (prog || []).forEach(p => { pMap[p.lesson_id] = p; });
          setProgressMap(pMap);
        }
      }
    };

    if (lessonQuiz.finished) {
      const isGrading = Boolean(lessonQuiz.isGrading);
      const totalQ = lessonQuiz.questions.length || 1;
      const cCount = lessonQuiz.correctCount ?? 0;
      const pct = lessonQuiz.pct ?? Math.round((cCount / totalQ) * 100);

      return (
        <div
          data-testid="lesson-quiz-results"
          className={`fixed inset-0 z-50 overflow-y-auto app-scroll-container select-none ${
            isLight ? 'bg-[#F2F2F7] text-[#1C1C1E]' : 'bg-[#000000] text-white'
          }`}
        >
          <ConfettiBurst active={!isGrading} duration={6500} />

          <div
            className="w-full max-w-lg sm:max-w-3xl desktop:max-w-5xl mx-auto px-4 sm:px-6 space-y-5"
            style={{
              paddingTop: isDesktop ? '24px' : 'max(calc(var(--safe-area-top, 16px) + 52px), 64px)',
              paddingBottom: 'calc(var(--safe-area-bottom, 16px) + 28px)'
            }}
          >
            {/* Final Results Banner Card matching DTM Mock */}
            <div
              className={`border rounded-[32px] p-6 sm:p-8 text-center space-y-5 shadow-lg ${
                isLight ? 'bg-white border-black/[0.06]' : 'bg-[#1C1C1E] border-white/[0.08]'
              }`}
            >
              <div
                data-testid="lesson-quiz-trophy"
                className="w-16 h-16 rounded-full bg-yellow-400 text-yellow-950 flex items-center justify-center mx-auto shadow-md shadow-yellow-500/20"
              >
                <Trophy className="w-8 h-8" />
              </div>

              <div>
                <h3 className={`font-extrabold text-2xl mb-1 ${isLight ? 'text-[#1C1C1E]' : 'text-white'}`}>
                  {lang === 'ru' ? 'Тест завершён!' : 'Test yakunlandi!'}
                </h3>
                <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                  {lessonQuiz.lesson?.title}
                </p>
                {isGrading && (
                  <p className="text-xs text-[#007AFF] font-semibold mt-2">
                    {lang === 'ru' ? 'Проверяем ответы на сервере...' : 'Javoblar serverda tekshirilmoqda...'}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 max-w-md mx-auto">
                <div className={`p-3 sm:p-4 rounded-2xl ${isLight ? 'bg-[#F2F2F7]' : 'bg-[#2C2C2E]'}`}>
                  <span className={`text-[10px] block mb-1 ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                    {lang === 'ru' ? 'Верно:' : "To'g'ri:"}
                  </span>
                  {isGrading ? (
                    <div className="skeleton-shimmer h-6 w-14 mx-auto rounded-lg" aria-label="loading" />
                  ) : (
                    <span className={`font-bold text-lg ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}>
                      {cCount} / {totalQ}
                    </span>
                  )}
                </div>
                <div className={`p-3 sm:p-4 rounded-2xl ${isLight ? 'bg-[#F2F2F7]' : 'bg-[#2C2C2E]'}`}>
                  <span className={`text-[10px] block mb-1 ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                    {lang === 'ru' ? 'Результат:' : 'Natija:'}
                  </span>
                  {isGrading ? (
                    <div className="skeleton-shimmer h-6 w-14 mx-auto rounded-lg" aria-label="loading" />
                  ) : (
                    <span className={`font-bold text-lg ${isLight ? 'text-blue-600' : 'text-blue-400'}`}>
                      {pct}%
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-2 max-w-xl mx-auto space-y-2.5">
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  type="button"
                  disabled={isGrading}
                  onClick={() =>
                    setLessonQuiz({
                      lesson: lessonQuiz.lesson,
                      questions: lessonQuiz.questions,
                      currentQ: 0,
                      answers: {},
                      finished: false,
                      isGrading: false,
                    })
                  }
                  className="w-full !h-auto bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-60 text-white font-bold !py-3.5 !px-3 rounded-full text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="!w-4 !h-4" />
                  <span>{lang === 'ru' ? 'Пройти заново' : 'Qayta topshirish'}</span>
                </AppGlassButton>

                <AppGlassButton
                  material="tinted"
                  pull={false}
                  type="button"
                  onClick={() => {
                    setLessonQuiz(null);
                    setPlayingLesson(null);
                  }}
                  className={`w-full !h-auto border font-bold !py-3 !px-3 rounded-full text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-gray-100 border-black/10 text-[#1C1C1E]'
                      : 'bg-[#2C2C2E] border-white/10 hover:bg-[#3A3A3C] text-white/90'
                  }`}
                >
                  <span>{lang === 'ru' ? 'Вернуться к урокам' : 'Darslarga qaytish'}</span>
                </AppGlassButton>
              </div>
            </div>

            {/* Detailed Mistake Breakdown */}
            {isGrading ? (
              <div className={`border rounded-3xl p-5 space-y-3 ${
                isLight ? 'bg-white border-black/[0.06]' : 'bg-[#1C1C1E] border-white/[0.08]'
              }`}>
                <div className="skeleton-shimmer h-5 w-40 rounded-lg" />
                <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
                <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
              </div>
            ) : (
              <ExamMistakeReview
                questions={lessonQuiz.questions}
                userAnswers={lessonQuiz.answers}
                isLight={isLight}
                lang={lang}
              />
            )}
          </div>
        </div>
      );
    }

    const progressPct = Math.round(((lessonQuiz.currentQ + 1) / (lessonQuiz.questions.length || 1)) * 100);

    return (
      <div
        data-testid="lesson-quiz-runner"
        className={`fixed inset-0 z-50 overflow-y-auto app-scroll-container select-none ${
          isLight ? 'bg-[#F2F2F7] text-[#1C1C1E]' : 'bg-[#000000] text-white'
        }`}
      >
        <div
          className="min-h-full w-full max-w-md sm:max-w-2xl desktop:max-w-4xl mx-auto px-4 sm:px-6 flex flex-col"
          style={{
            paddingTop: isDesktop ? '24px' : 'max(calc(var(--safe-area-top, 16px) + 52px), 64px)',
            paddingBottom: 'calc(var(--safe-area-bottom, 16px) + 28px)'
          }}
        >
          {/* Telegram-aligned Quiz Progress Header */}
          <div className={`rounded-2xl border p-3.5 mb-5 shrink-0 ${
            isLight ? 'bg-white border-black/[0.08] shadow-sm' : 'bg-[#1C1C1E] border-white/[0.08]'
          }`}>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className={`text-xs font-semibold truncate ${isLight ? 'text-gray-600' : 'text-[#8E8E93]'}`}>
                {lessonQuiz.lesson?.title || (lang === 'ru' ? 'Тест урока' : 'Dars testi')}
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#007AFF]/15 text-[#007AFF] shrink-0">
                {lang === 'ru'
                  ? `Вопрос ${lessonQuiz.currentQ + 1} / ${lessonQuiz.questions.length}`
                  : `Savol ${lessonQuiz.currentQ + 1} / ${lessonQuiz.questions.length}`}
              </span>
            </div>
            <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-gray-200' : 'bg-[#2C2C2E]'}`}>
              <div
                className="h-full bg-[#007AFF] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="my-auto pb-4 space-y-5">
            <div className={`rounded-3xl border p-4 sm:p-6 space-y-4 shadow-lg ${
              isLight ? 'bg-white border-black/[0.08]' : 'bg-[#1C1C1E] border-white/[0.08]'
            }`}>
              {q.image_url && !q.image_url.startsWith('cp_meta:') && (
                <div className={`relative w-full rounded-2xl overflow-hidden border flex items-center justify-center ${
                  isLight ? 'bg-[#F2F2F7] border-black/[0.06]' : 'bg-[#121214] border-white/[0.06]'
                }`}>
                  <img src={q.image_url} alt="" className="w-full max-h-60 object-contain" />
                </div>
              )}

              <h3 className={`text-base sm:text-lg font-bold leading-snug ${isLight ? 'text-[#1C1C1E]' : 'text-white'}`}>
                {q.text}
              </h3>
            </div>

            <div className="space-y-2.5">
              {(q.options || []).map((opt, optIdx) => (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => handleAnswerQuiz(optIdx)}
                  className={`w-full p-3.5 sm:p-4 rounded-full border hover:border-[#007AFF]/60 text-left text-sm font-semibold flex items-center gap-3 active:scale-[0.98] transition-all cursor-pointer ${
                    isLight
                      ? 'bg-white border-black/[0.08] text-[#1C1C1E] shadow-sm hover:bg-blue-50/40'
                      : 'bg-[#1C1C1E] border-white/[0.08] text-white hover:bg-[#242428]'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                    isLight ? 'bg-[#F2F2F7] text-[#1C1C1E]' : 'bg-[#2C2C2E] text-white/90'
                  }`}>
                    {['A', 'B', 'C', 'D'][optIdx]}
                  </span>
                  <span className="flex-1 leading-snug">{opt}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // If in video playback, render VideoPlayer covering screen
  if (playingLesson) {
    return (
      <VideoPlayer
        videoUrl={playingLesson.video_url}
        lessonId={playingLesson.id}
        lessonTitle={playingLesson.title}
        terms={playingLesson.terms || []}
        checkpoints={checkpoints}
        userId={user?.telegram_id || user?.id}
        onStartQuiz={async () => {
          const qs = await getQuestions(playingLesson.id);
          if (qs && qs.length > 0) {
            setLessonQuiz({ lesson: playingLesson, questions: qs, currentQ: 0, answers: {} });
          } else {
            alert(
              lang === 'ru'
                ? 'Вопросы к этому уроку ещё готовятся. Вы можете пройти общие тесты в разделе «Тесты».'
                : "Ushbu dars uchun savollar ustoz tomonidan tayyorlanmoqda. Umumiy testlarni Testlar bo'limida yechishingiz mumkin."
            );
            setPlayingLesson(null);
          }
        }}
        onBack={handleBackFromPlayer}
      />
    );
  }

  // Bulletproof Subject Detection (supports Uzbek, Russian, IDs, and dynamic custom subjects)
  const normKey = (activeSubject?.key || activeSubject?.name || '').toString().toLowerCase();
  const isBio = normKey.includes('bio') || normKey.includes('био') || activeSubject?.id === 1;
  const isKimyo = normKey.includes('kim') || normKey.includes('хим') || activeSubject?.id === 2;
  const isMatem = normKey.includes('mat') || normKey.includes('мат') || activeSubject?.id === 3;

  const currentSubjectKey = isBio ? 'biologiya' : isKimyo ? 'kimyo' : isMatem ? 'matematika' : (activeSubject?.key || 'subject');
  const currentSubjectTitle = isBio
    ? (lang === 'ru' ? 'БИОЛОГИЯ' : 'BIOLOGIYA')
    : isKimyo
    ? (lang === 'ru' ? 'ХИМИЯ' : 'KIMYO')
    : isMatem
    ? (lang === 'ru' ? 'МАТЕМАТИКА' : 'MATEMATIKA')
    : (activeSubject?.name || (lang === 'ru' ? 'ПРЕДМЕТ' : 'FAN')).toUpperCase();

  // Distinct custom high-res background & video per subject (Matematika has no photo)
  let subjectImage = activeSubject?.image_url;
  if (isBio) {
    subjectImage = '/banners/biologiya_banner.jpg';
  } else if (isKimyo) {
    subjectImage = '/banners/kimyo_banner.jpg';
  } else if (isMatem) {
    subjectImage = null;
  } else if (!subjectImage || subjectImage.includes('unsplash.com/photo-1530026405186') || subjectImage.includes('photo-1635070041078') || subjectImage.includes('photo-1451187580459')) {
    subjectImage = '/banners/biologiya_banner.jpg';
  }

  const subjectVideo = isBio 
    ? '/banners/biologiya_banner.mp4' 
    : isKimyo 
    ? '/banners/kimyo_banner.mp4' 
    : activeSubject?.video_url || null;

  const buttonGradient = isKimyo 
    ? 'from-[#8B5CF6] via-[#A855F7] to-[#7C3AED] shadow-[0_0_25px_rgba(168,85,247,0.45)]'
    : isMatem
    ? 'from-[#007AFF] via-[#0A84FF] to-[#0056D2] shadow-[0_0_25px_rgba(0,122,255,0.45)]'
    : isBio
    ? 'from-[#007AFF] via-[#0A84FF] to-[#0066FF] shadow-[0_0_25px_rgba(0,122,255,0.45)]'
    : 'from-[#06B6D4] via-[#0EA5E9] to-[#0284C7] shadow-[0_0_25px_rgba(6,182,212,0.45)]';

  const cardBorderClass = activeSubject?.border_class || (
    isKimyo ? 'border-purple-500/35' : isMatem ? 'border-blue-500/35' : 'border-emerald-500/35'
  );

  const cardShadowClass = activeSubject?.shadow_class || (
    isKimyo ? 'shadow-[0_8px_32px_rgba(168,85,247,0.22)]' : isMatem ? 'shadow-[0_8px_32px_rgba(0,122,255,0.22)]' : 'shadow-[0_8px_32px_rgba(16,185,129,0.22)]'
  );

  const cardBgGradient = activeSubject?.bg_gradient || (
    isKimyo ? 'from-[#19092B] via-[#0D0417] to-[#000000]' : isMatem ? 'from-[#05142B] via-[#020A17] to-[#000000]' : 'from-[#031B13] via-[#020E0A] to-[#000000]'
  );

  const handleBack = () => {
    impactLight();
    if (currentView === 'lesson_list') {
      setCurrentView('subject_hub');
      setSelectedCourse(null);
      setSearchQuery('');
    } else if (currentView === 'subject_hub') {
      setCurrentView('carousel');
    }
  };

  return (
    <div 
      className={`w-full select-none flex flex-col ${
        isLight ? 'text-[#1C1C1E]' : 'text-white'
      } ${
        currentView === 'carousel' ? 'h-full flex-1 overflow-hidden' : 'min-h-full'
      }`}
      style={{
        paddingBottom: isDesktop
          ? '0px'
          : (currentView === 'carousel' 
              ? 'calc(var(--safe-area-bottom, 0px) + 92px)' 
              : 'calc(var(--safe-area-bottom, 0px) + 88px)')
      }}
    >
      {/* ──────────────────────────────────────────────────────────
          SCREEN 1: HERO SUBJECT CAROUSEL BANNER (STRETCHED & THEMED)
      ────────────────────────────────────────────────────────── */}
      {currentView === 'carousel' && (
        isDesktop ? (
          <div 
            className="w-full max-w-7xl mx-auto pr-4 py-1 flex flex-col items-center justify-center h-screen overflow-hidden animate-in fade-in duration-300"
            style={{
              paddingLeft: 'calc(var(--safe-area-left, 0px) + 72px)'
            }}
          >
            <DesktopSubjectCarousel
              subjects={subjects}
              activeSubjectIndex={activeSubjectIndex}
              onSubjectChange={(idx) => setActiveSubjectIndex(idx)}
              onStartSubject={(sub) => {
                if (sub) {
                  const idx = subjects.findIndex(s => s.id === sub.id);
                  if (idx !== -1) setActiveSubjectIndex(idx);
                }
                setCurrentView('subject_hub');
              }}
            />
          </div>
        ) : (
        <div 
          ref={mobileCarouselRef}
          className="h-full flex-1 flex flex-col items-center px-4 pt-2 pb-2 w-full max-w-md mx-auto overflow-hidden overscroll-x-contain select-none gap-3"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0].clientX;
            touchStartYRef.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            const deltaX = touchStartXRef.current - e.changedTouches[0].clientX;
            const deltaY = Math.abs(touchStartYRef.current - e.changedTouches[0].clientY);
            if (Math.abs(deltaX) > 35 && Math.abs(deltaX) > deltaY) {
              if (deltaX > 0) handleNextSubject();
              else handlePrevSubject();
            }
          }}
        >
          {/* Card Container — explicit height leaves room for dots below */}
          <div className="relative w-full flex-1 min-h-0 overflow-hidden rounded-[28px]">
            <AnimatePresence initial={false} custom={slideDirection} mode="sync">
              <motion.div 
                key={activeSubjectIndex}
                custom={slideDirection}
                variants={{
                  enter: (dir) => ({
                    x: dir > 0 ? 'calc(100% + 20px)' : 'calc(-100% - 20px)',
                    opacity: 1,
                  }),
                  center: {
                    x: 0,
                    opacity: 1,
                    transition: {
                      x: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.4 },
                      opacity: { duration: 0 },
                    }
                  },
                  exit: (dir) => ({
                    x: dir > 0 ? 'calc(-100% - 20px)' : 'calc(100% + 20px)',
                    opacity: 1,
                    transition: {
                      x: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.4 },
                      opacity: { duration: 0 },
                    }
                  })
                }}
                initial="enter"
                animate="center"
                exit="exit"
                onClick={(e) => {
                  e.preventDefault();
                  impactLight();
                  setCurrentView('subject_hub');
                }}
                style={{
                  isolation: 'isolate',
                  WebkitMaskImage: '-webkit-radial-gradient(white, black)'
                }}
                className={`absolute inset-0 w-full h-full rounded-[28px] overflow-hidden border ${cardBorderClass} ${cardShadowClass} bg-gradient-to-b ${cardBgGradient} cursor-pointer group active:scale-[0.99] transition-transform duration-150 flex flex-col justify-between p-5 sm:p-6 select-none`}
              >
                {/* Background Subject Artwork */}
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                  {subjectVideo ? (
                    <video 
                      key={subjectVideo}
                      src={subjectVideo} 
                      poster={subjectImage}
                      autoPlay 
                      loop 
                      muted 
                      playsInline 
                      preload="auto"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-85" 
                    />
                  ) : subjectImage ? (
                    <img 
                      src={subjectImage} 
                      alt={currentSubjectTitle} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-80" 
                    />
                  ) : null}
                  {/* Deep Cinematic Vignette Overlays */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black" />
                </div>

                {/* ── DISTINCT SUBJECT ANIMATION EFFECTS (BIOLOGY / CHEMISTRY / MATH) ── */}
                <SubjectBannerEffects subjectKey={currentSubjectKey} />

                {/* Spacer that expands and keeps button and title at bottom */}
                <div className="relative z-10 w-full flex-1 min-h-0" />

                {/* Bottom Card Content: Title & "Boshlash" Button */}
                <div className="relative z-10 w-full flex flex-col items-start pt-3">
                  {/* Bold Uppercase Subject Title with Modern Display Font */}
                  <h2 className="text-white font-black text-2xl sm:text-3xl tracking-[0.06em] uppercase mb-3 drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] font-sans">
                    {currentSubjectTitle}
                  </h2>

                  {/* Glowing Action Button: "Boshlash" */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      impactMedium();
                      setCurrentView('subject_hub');
                    }}
                    className={`w-full bg-gradient-to-r ${buttonGradient} hover:brightness-110 text-white font-bold py-3 px-6 rounded-full text-sm sm:text-base active:scale-95 transition-all text-center flex items-center justify-center gap-2 shadow-lg cursor-pointer z-20`}
                  >
                    <span>{lang === 'ru' ? 'Начать' : 'Boshlash'}</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Carousel Pagination Dots — always below card, never overlapping */}
          <div className="relative z-10 flex items-center justify-center gap-2 py-1.5 flex-shrink-0 w-full">
            {subjects.map((s, idx) => (
              <button
                key={s.id || idx}
                onClick={() => {
                  impactLight();
                  setSlideDirection(idx >= activeSubjectIndex ? 1 : -1);
                  setActiveSubjectIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  activeSubjectIndex === idx 
                    ? isLight
                      ? 'w-6 bg-[#007AFF] shadow-[0_0_8px_rgba(0,122,255,0.45)]'
                      : 'w-6 bg-white shadow-[0_0_8px_white]'
                    : isLight
                    ? 'w-1.5 bg-black/20'
                    : 'w-1.5 bg-white/30'
                }`}
                aria-label={lang === 'ru' ? `Предмет ${idx + 1}` : `Fan ${idx + 1}`}
              />
            ))}
          </div>
        </div>
        )
      )}

      {/* ──────────────────────────────────────────────────────────
          SCREEN 2: SUBJECT HUB (RESPONSIVE COURSE GRID & RECENT LESSON)
      ────────────────────────────────────────────────────────── */}
      {currentView === 'subject_hub' && (
        <div className="w-full max-w-md sm:max-w-4xl desktop:max-w-7xl mx-auto px-4 desktop:px-2 pt-3 pb-8 animate-in fade-in duration-300">
          {/* Search Input Bar with glass styling & visible Search icon */}
          <div className="relative mb-3 desktop:mx-12">
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10 ${
              isLight ? 'text-gray-400' : 'text-white/60'
            }`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length > 0) {
                  setCurrentView('lesson_list');
                }
              }}
              placeholder={searchPlaceholder}
              className={`w-full backdrop-blur-md border focus:border-[#007AFF] rounded-full py-2.5 pl-10 pr-4 text-xs outline-none transition-colors shadow-sm ${
                isLight
                  ? 'bg-white border-black/10 text-[#1C1C1E] placeholder-gray-400'
                  : 'bg-[#1C1C1E]/85 border-white/10 text-white placeholder-[#8E8E93]'
              }`}
            />
          </div>

          {/* Filter Chips (Barchasi removed; active chip toggles off on second tap) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-5 py-1">
            {LESSON_FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    impactLight();
                    const next = activeFilter === tab.id ? 'all' : tab.id;
                    setActiveFilter(next);
                    if (next !== 'all') {
                      setCurrentView('lesson_list');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                    isActive
                      ? 'bg-[#007AFF] text-white shadow-md shadow-blue-500/20'
                      : isLight
                      ? 'bg-white border border-black/[0.08] text-gray-600 hover:text-[#1C1C1E] shadow-sm'
                      : 'bg-[#1C1C1E] border border-white/5 text-[#8E8E93] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Responsive Grid of Thematic Courses: 3 cols on wide/PC, 2 on tablet, 1 on phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 mb-6">
            {loading ? (
              [0, 1, 2].map((skeletonIdx) => (
                <div
                  key={`course-skeleton-${skeletonIdx}`}
                  aria-hidden="true"
                  className={`relative aspect-[16/10] rounded-2xl sm:rounded-3xl overflow-hidden border ${
                    isLight
                      ? 'border-black/[0.06] bg-white shadow-lg'
                      : 'border-white/[0.08] bg-[#1C1C1E] shadow-xl'
                  }`}
                >
                  <div className="skeleton-shimmer-soft absolute inset-0" />
                  <div className={`absolute inset-0 bg-gradient-to-t pointer-events-none ${
                    isLight
                      ? 'from-black/[0.08] via-transparent to-transparent'
                      : 'from-black/55 via-black/15 to-transparent'
                  }`} />
                  <div className="absolute bottom-4 left-4 right-4 space-y-2">
                    <div className="skeleton-shimmer h-6 sm:h-7 rounded-xl" style={{ width: skeletonIdx === 1 ? '52%' : '66%' }} />
                  </div>
                </div>
              ))
            ) : courses.length > 0 ? (
              courses.map((course, idx) => (
                <div
                  key={course.id || idx}
                  onClick={() => {
                    impactLight();
                    setSelectedCourse(course);
                    setCurrentView('lesson_list');
                  }}
                  className={`relative aspect-[16/10] rounded-2xl sm:rounded-3xl overflow-hidden border hover:border-emerald-500/45 cursor-pointer active:scale-[0.98] transition-all group ${
                    isLight ? 'border-black/10 shadow-lg bg-white' : 'border-white/10 shadow-xl bg-[#1C1C1E]'
                  }`}
                >
                  <img 
                    src={course.image_url || DEFAULT_COVER_IMAGE} 
                    alt={course.title} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/10" />

                  <div className="absolute bottom-4 left-4 right-4">
                    <h4 className="font-display text-white font-extrabold text-xl sm:text-2xl tracking-tight leading-tight first-letter:uppercase drop-shadow-md group-hover:text-emerald-300 transition-colors">
                      {course.title}
                    </h4>
                  </div>
                </div>
              ))
            ) : (
              <div className={`col-span-full p-5 border rounded-2xl text-center text-xs ${
                isLight ? 'bg-white border-black/[0.06] text-gray-500 shadow-sm' : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93]'
              }`}>
                {lang === 'ru' ? 'В этом предмете пока нет курсов' : 'Ushbu fanda kurslar mavjud emas'}
              </div>
            )}
          </div>

          {/* "Ko'rishni davom ettirish" (Continue Watching Section — carousel on phone, grid on tablet/PC) */}
          {continueLessons.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className={`text-xs font-bold ${isLight ? 'text-gray-600' : 'text-[#8E8E93]'}`}>
                  {lang === 'ru' ? 'Продолжить просмотр' : 'Ko‘rishni davom ettirish'}
                </span>
                {continueLessons.length > 1 && (
                  <span className={`text-[11px] font-semibold ${isLight ? 'text-gray-400' : 'text-[#8E8E93]/70'}`}>
                    {continueLessons.length}
                  </span>
                )}
              </div>

              <div
                className={
                  isDesktop
                    ? 'grid grid-cols-2 lg:grid-cols-3 gap-3'
                    : continueLessons.length === 1
                    ? 'flex flex-col'
                    : 'flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory -mx-4 px-4 pb-1'
                }
              >
                {continueLessons.map(({ lesson: item, pct }) => (
                  <div
                    key={item.id}
                    onClick={() => handleStartLesson(item)}
                    className={`border rounded-[24px] p-3 flex items-center justify-between min-w-0 cursor-pointer active:scale-[0.98] transition-all shadow-md ${
                      isDesktop
                        ? 'w-full'
                        : continueLessons.length > 1
                        ? 'w-[84%] shrink-0 snap-start'
                        : 'w-full'
                    } ${
                      isLight
                        ? 'bg-white border-black/[0.08] hover:border-black/15'
                        : 'bg-[#1C1C1E] border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={`relative w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 ${
                        isLight ? 'bg-gray-200' : 'bg-[#2C2C2E]'
                      }`}>
                        <img 
                          src={getLessonCover(item)} 
                          alt="" 
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h5 className={`font-bold text-xs truncate leading-snug ${
                            isLight ? 'text-[#1C1C1E]' : 'text-white'
                          }`}>
                            {item.title}
                          </h5>
                          <span className={`text-[10px] font-bold shrink-0 ${
                            isLight ? 'text-emerald-600' : 'text-emerald-400'
                          }`}>
                            {pct}%
                          </span>
                        </div>

                        <div className={`w-full h-1 rounded-full overflow-hidden ${isLight ? 'bg-black/10' : 'bg-white/10'}`}>
                          <div 
                            className="h-full bg-emerald-500 rounded-full transition-all duration-300" 
                            style={{ width: `${pct}%` }} 
                          />
                        </div>
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-[#8E8E93] flex-shrink-0 ml-2" />
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          SCREEN 3: LESSON LIST & SEARCH RESULTS
      ────────────────────────────────────────────────────────── */}
      {currentView === 'lesson_list' && (
        <div className="w-full max-w-md sm:max-w-4xl desktop:max-w-7xl mx-auto px-4 desktop:px-2 pt-3 pb-8 animate-in fade-in duration-300">
          {/* Search Input Bar with Clear button, visible Search icon & glass styling */}
          <div className="relative mb-3">
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10 ${
              isLight ? 'text-gray-400' : 'text-white/60'
            }`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className={`w-full backdrop-blur-md border focus:border-[#007AFF] rounded-full py-2.5 pl-10 pr-9 text-xs outline-none transition-colors shadow-sm ${
                isLight
                  ? 'bg-white border-black/10 text-[#1C1C1E] placeholder-gray-400'
                  : 'bg-[#1C1C1E]/85 border-white/10 text-white placeholder-[#8E8E93]'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className={`absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center z-10 ${
                  isLight ? 'bg-gray-200 text-gray-600 hover:text-gray-900' : 'bg-[#2C2C2E] text-[#8E8E93] hover:text-white'
                }`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Filter Chips (no Barchasi button; toggleable filters) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-5 py-1">
            {LESSON_FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    impactLight();
                    setActiveFilter(prev => prev === tab.id ? 'all' : tab.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                    isActive
                      ? 'bg-[#007AFF] text-white shadow-md shadow-blue-500/20'
                      : isLight
                      ? 'bg-white border border-black/[0.08] text-gray-600 hover:text-[#1C1C1E] shadow-sm'
                      : 'bg-[#1C1C1E] border border-white/5 text-[#8E8E93] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Lessons: Grid Cards (like Courses) on Tablet/PC, Compact Rows on Phone */}
          {loading ? (
            <div aria-busy="true" aria-label={lang === 'ru' ? 'Загрузка уроков...' : 'Darslar yuklanmoqda...'}>
              {/* Phone Loading Skeletons (exact match to compact row layout) */}
              <div className="space-y-2.5 sm:hidden mb-6">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={`lesson-row-skeleton-${idx}`}
                    aria-hidden="true"
                    className={`border rounded-2xl p-2.5 flex items-center gap-3 shadow-sm ${
                      isLight ? 'bg-white border-black/[0.06]' : 'bg-[#1C1C1E] border-white/[0.06]'
                    }`}
                  >
                    <div className="relative w-28 aspect-video rounded-xl overflow-hidden flex-shrink-0">
                      <div className="skeleton-shimmer w-full h-full rounded-xl" />
                    </div>
                    <div className="flex-1 min-w-0 pr-1 space-y-2">
                      <div className="skeleton-shimmer h-3.5 rounded-md" style={{ width: idx % 2 === 0 ? '88%' : '74%' }} />
                      <div className="skeleton-shimmer h-3 w-2/5 rounded-md" />
                    </div>
                    <div className="flex flex-col gap-1.5 flex-shrink-0">
                      <div className="skeleton-shimmer-soft w-8 h-8 rounded-full" />
                      <div className="skeleton-shimmer-soft w-8 h-8 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet & PC Loading Skeletons (exact match to course-style card grid) */}
              <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 mb-6">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={`lesson-card-skeleton-${idx}`}
                    aria-hidden="true"
                    className={`relative aspect-[16/10] rounded-2xl sm:rounded-3xl overflow-hidden border ${
                      isLight
                        ? 'border-black/[0.06] bg-white shadow-lg'
                        : 'border-white/[0.08] bg-[#1C1C1E] shadow-xl'
                    }`}
                  >
                    <div className="skeleton-shimmer-soft absolute inset-0" />
                    <div className={`absolute inset-0 bg-gradient-to-t pointer-events-none ${
                      isLight
                        ? 'from-black/[0.08] via-transparent to-transparent'
                        : 'from-black/55 via-black/15 to-transparent'
                    }`} />

                    {/* Top Row: Duration Pill & Action Circle Placeholders */}
                    <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
                      <div className="skeleton-shimmer h-6 w-16 rounded-full" />
                      <div className="flex flex-col gap-2">
                        <div className="skeleton-shimmer w-8 h-8 rounded-full" />
                        <div className="skeleton-shimmer w-8 h-8 rounded-full" />
                      </div>
                    </div>

                    {/* Bottom Title & Category Placeholders */}
                    <div className="absolute bottom-4 left-4 right-4 space-y-2">
                      <div className="skeleton-shimmer h-5 lg:h-6 rounded-lg" style={{ width: idx % 3 === 1 ? '64%' : '78%' }} />
                      <div className="skeleton-shimmer h-3.5 w-2/5 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : filteredLessons.length > 0 ? (
            <>
              {/* Phone Portrait Compact Row List */}
              <div className="space-y-2.5 sm:hidden mb-6">
                {filteredLessons.map((lesson, idx) => {
                  const isSaved = savedLessonIds.includes(lesson.id);
                  const realDuration = getLessonDuration(lesson);

                  return (
                    <div
                      key={lesson.id || idx}
                      onClick={() => handleStartLesson(lesson)}
                      className={`border rounded-2xl p-2.5 flex items-center gap-3 cursor-pointer active:scale-[0.98] transition-all shadow-md group ${
                        isLight
                          ? 'bg-white border-black/[0.08] hover:border-blue-500/40'
                          : 'bg-[#1C1C1E] border-white/5 hover:border-white/15'
                      }`}
                    >
                      {/* 16:9 Thumbnail Box */}
                      <div className={`relative w-28 aspect-video rounded-xl overflow-hidden flex-shrink-0 ${
                        isLight ? 'bg-gray-200' : 'bg-[#2C2C2E]'
                      }`}>
                        <img 
                          src={getLessonCover(lesson)} 
                          alt={lesson.title} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" 
                        />
                        {realDuration && (
                          <div className="absolute bottom-1 left-1 bg-black/80 backdrop-blur-md px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-white flex items-center gap-1">
                            <Play className="w-2 h-2 fill-white" />
                            <span>{realDuration}</span>
                          </div>
                        )}
                      </div>

                      {/* Lesson Title & Category */}
                      <div className="flex-1 min-w-0 pr-1">
                        <h4 className={`font-bold text-xs leading-snug line-clamp-2 mb-1 transition-colors ${
                          isLight ? 'text-[#1C1C1E] group-hover:text-blue-600' : 'text-white group-hover:text-blue-400'
                        }`}>
                          {lesson.title}
                        </h4>
                        <span className={`text-[11px] block truncate ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                          {getLessonCategory(lesson)}
                        </span>
                      </div>

                      {/* Bookmark & Download to Bot Buttons */}
                      <div className="flex flex-col gap-1.5 flex-shrink-0">
                        <button
                          onClick={(e) => toggleBookmark(e, lesson.id)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform ${
                            isLight ? 'bg-gray-100 text-gray-600' : 'bg-[#2C2C2E] text-white/80'
                          }`}
                          title={t('saqlash')}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Bookmark className="w-4 h-4 text-[#8E8E93]" />
                          )}
                        </button>

                        <button
                          type="button"
                          data-testid={`lesson-download-mobile-${lesson.id}`}
                          onClick={(e) => handleDownloadLessonToBot(e, lesson)}
                          disabled={downloadingLessonId === lesson.id}
                          className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform disabled:opacity-70 ${
                            isLight ? 'bg-gray-100 text-gray-600' : 'bg-[#2C2C2E] text-white/80'
                          }`}
                          title={lang === 'ru' ? 'Отправить в бот' : 'Botga yuklab olish'}
                        >
                          {downloadingLessonId === lesson.id ? (
                            <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                          ) : downloadedLessonIds.includes(lesson.id) ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Download className={`w-4 h-4 ${isLight ? 'text-gray-600' : 'text-[#8E8E93]'}`} />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tablet & PC Rich Course-Style Visual Card Grid */}
              <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 mb-6">
                {filteredLessons.map((lesson, idx) => {
                  const isSaved = savedLessonIds.includes(lesson.id);
                  const realDuration = getLessonDuration(lesson);

                  return (
                    <div
                      key={lesson.id || idx}
                      onClick={() => handleStartLesson(lesson)}
                      className={`relative aspect-[16/10] rounded-2xl sm:rounded-3xl overflow-hidden border hover:border-blue-500/45 cursor-pointer active:scale-[0.98] transition-all group ${
                        isLight ? 'border-black/10 shadow-lg bg-white' : 'border-white/10 shadow-xl bg-[#1C1C1E]'
                      }`}
                    >
                      <img 
                        src={getLessonCover(lesson)} 
                        alt={lesson.title} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/15" />

                      {/* Top Row: Real Duration Badge + Bookmark & Download Buttons */}
                      <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
                        {realDuration ? (
                          <div className="bg-black/70 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold text-white flex items-center gap-1.5 shadow">
                            <Play className="w-2.5 h-2.5 fill-white" />
                            <span>{realDuration}</span>
                          </div>
                        ) : (
                          <div />
                        )}

                        <div className="flex flex-col gap-2">
                          <button
                            onClick={(e) => toggleBookmark(e, lesson.id)}
                            className="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-all"
                            title={t('saqlash')}
                          >
                            {isSaved ? (
                              <BookmarkCheck className="w-4 h-4 text-amber-400" />
                            ) : (
                              <Bookmark className="w-4 h-4 text-white/80" />
                            )}
                          </button>

                          <button
                            type="button"
                            data-testid={`lesson-download-${lesson.id}`}
                            onClick={(e) => handleDownloadLessonToBot(e, lesson)}
                            disabled={downloadingLessonId === lesson.id}
                            className="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-all disabled:opacity-70 cursor-pointer"
                            title={lang === 'ru' ? 'Отправить в бот' : 'Botga yuklab olish'}
                          >
                            {downloadingLessonId === lesson.id ? (
                              <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
                            ) : downloadedLessonIds.includes(lesson.id) ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Download className="w-4 h-4 text-white/80" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Bottom Lesson Title & Category */}
                      <div className="absolute bottom-4 left-4 right-4">
                        <h4 className="font-display text-white font-extrabold text-lg lg:text-xl tracking-tight leading-snug line-clamp-2 drop-shadow-md group-hover:text-blue-300 transition-colors">
                          {lesson.title}
                        </h4>
                        <span className="text-xs text-white/65 font-medium block truncate mt-0.5">
                          {getLessonCategory(lesson)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Empty State */
            <div className={`border rounded-3xl p-8 text-center my-6 ${
              isLight ? 'bg-white border-black/[0.08] shadow-sm' : 'bg-[#1C1C1E] border-white/5'
            }`}>
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mx-auto mb-3 text-[#8E8E93] ${
                isLight ? 'bg-gray-100' : 'bg-white/5'
              }`}>
                {!searchQuery.trim() && activeFilter === 'saved'
                  ? <Bookmark className="w-5 h-5" />
                  : <Search className="w-5 h-5" />}
              </div>
              <h4 className={`font-bold text-xs mb-1 ${isLight ? 'text-[#1C1C1E]' : 'text-white'}`}>
                {!searchQuery.trim() && activeFilter === 'saved'
                  ? (lang === 'ru' ? 'Нет сохранённых уроков' : 'Saqlangan darslar yo‘q')
                  : (lang === 'ru' ? 'Уроки не найдены' : 'Dars topilmadi')}
              </h4>
              <p className={`text-[11px] mb-4 ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                {!searchQuery.trim() && activeFilter === 'saved'
                  ? (lang === 'ru' ? 'Нажмите на закладку на карточке урока, чтобы сохранить его' : 'Dars kartochkasidagi saqlash belgisini bosing')
                  : !searchQuery.trim() && activeFilter !== 'all'
                  ? (lang === 'ru' ? 'В этой категории пока нет уроков' : 'Bu bo‘limda hozircha darslar yo‘q')
                  : (lang === 'ru' ? 'Попробуйте поискать по другому запросу' : 'Boshqa kalit so‘z bilan qidirib ko‘ring')}
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCourse(null);
                  setActiveFilter('all');
                }}
                className={`px-4 py-2 text-xs font-bold rounded-full ${
                  isLight ? 'bg-gray-100 hover:bg-gray-200 text-[#1C1C1E]' : 'bg-[#2C2C2E] text-white'
                }`}
              >
                {!searchQuery.trim() && activeFilter !== 'all'
                  ? (lang === 'ru' ? 'Сбросить фильтр' : 'Filtrni tozalash')
                  : t('qidiruvni_tozalash')}
              </button>
            </div>
          )}

        </div>
      )}

      {/* Bot Download Toast */}
      {downloadToast && (
        <div
          data-testid="lesson-download-toast"
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-full text-xs font-bold shadow-2xl border backdrop-blur-xl flex items-center gap-2.5 animate-in fade-in zoom-in-95 duration-200 max-w-[92vw] ${
            downloadToast.tone === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : downloadToast.tone === 'error'
              ? 'bg-red-950/90 border-red-500/40 text-red-200'
              : downloadToast.tone === 'loading'
              ? 'bg-[#1C1C1E]/95 border-blue-500/40 text-white'
              : 'bg-[#1C1C1E]/95 border-white/15 text-white'
          }`}
        >
          {downloadToast.tone === 'success' && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
          {downloadToast.tone === 'loading' && <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />}
          <span>{downloadToast.text}</span>
          {downloadToast.action && (
            <button
              type="button"
              onClick={downloadToast.action.onClick}
              className="ml-1 px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-emerald-950 text-[11px] font-extrabold whitespace-nowrap active:scale-95 transition cursor-pointer shrink-0"
            >
              {downloadToast.action.label}
            </button>
          )}
        </div>
      )}

    </div>
  );
}
