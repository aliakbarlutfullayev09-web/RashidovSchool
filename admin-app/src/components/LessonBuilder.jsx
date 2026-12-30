import React, { useState, useEffect } from 'react';
import { api } from '../api/supabase';
import { formatDurationFromSeconds } from '../utils/mediaUtils';
import VideoCheckpointStudio from './VideoCheckpointStudio';
import GlassButton from './liquid-glass/glass-button';
import { LessonsSkeleton } from './Skeletons';
import { tgConfirm } from '../utils/tgConfirm';
import { 
  Plus, Trash2, Video, Check, Dna, Clock, ClipboardList,
  Image as ImageIcon, X, BookOpen, Pencil, ArrowUp, ArrowDown 
} from 'lucide-react';

export default function LessonBuilder({ courseId, courseName, onSelectLesson, onSubViewBackChange }) {
  const [lessons, setLessons] = useState([]);
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [testQuestionCount, setTestQuestionCount] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [duration, setDuration] = useState('');
  const [isFree, setIsFree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  // Checkpoint Studio state
  const [editingCheckpointLesson, setEditingCheckpointLesson] = useState(null);

  useEffect(() => {
    if (!onSubViewBackChange) return;
    if (editingCheckpointLesson) {
      onSubViewBackChange(() => setEditingCheckpointLesson(null));
    } else {
      onSubViewBackChange(null);
    }
    return () => onSubViewBackChange(null);
  }, [editingCheckpointLesson, onSubViewBackChange]);

  // Edit title/media/duration modal state for existing lessons
  const [editingMediaLesson, setEditingMediaLesson] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editThumb, setEditThumb] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [savingMedia, setSavingMedia] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Edit lesson glossary terms modal state
  const [editingTermsLesson, setEditingTermsLesson] = useState(null);
  const [termsDraft, setTermsDraft] = useState([]);
  const [savingTerms, setSavingTerms] = useState(false);

  const formatTermSec = (sec) => {
    const sNum = Math.max(0, parseInt(sec, 10) || 0);
    const m = Math.floor(sNum / 60);
    const s = sNum % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const parseTermInput = (val) => {
    if (!val && val !== 0) return 0;
    const str = String(val).trim();
    if (str.includes(':')) {
      const [m, s] = str.split(':');
      return Math.max(0, (parseInt(m, 10) || 0) * 60 + (parseInt(s, 10) || 0));
    }
    return Math.max(0, parseInt(str, 10) || 0);
  };

  const handleOpenTermsModal = (lesson) => {
    setEditingTermsLesson(lesson);
    const existing = Array.isArray(lesson.terms) ? lesson.terms : [];
    setTermsDraft(
      existing.map((item, idx) => ({
        id: item.id || `${Date.now()}_${idx}`,
        term: item.term || item.title || '',
        definition: item.definition || item.description || '',
        timeInput: item.timestamp !== undefined && item.timestamp !== null ? formatTermSec(item.timestamp) : '00:00'
      }))
    );
  };

  const handleSaveTerms = async () => {
    if (!editingTermsLesson) return;
    setSavingTerms(true);
    const cleaned = termsDraft
      .filter((t) => t.term.trim())
      .map((t, idx) => ({
        id: t.id || idx + 1,
        term: t.term.trim(),
        definition: t.definition.trim(),
        timestamp: parseTermInput(t.timeInput)
      }))
      .sort((a, b) => a.timestamp - b.timestamp);

    const res = await api.updateLessonTerms(editingTermsLesson.id, cleaned);
    setSavingTerms(false);
    if (res?.success) {
      setLessons((prev) =>
        prev.map((l) => (l.id === editingTermsLesson.id ? { ...l, terms: cleaned } : l))
      );
      setEditingTermsLesson(null);
    }
  };

  useEffect(() => {
    loadLessons();
  }, [courseId]);

  const loadLessons = async () => {
    setInitialLoading(true);
    try {
      const data = await api.getLessons(courseId);
      setLessons(data || []);
    } finally {
      setInitialLoading(false);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);

    const qCount = testQuestionCount ? parseInt(testQuestionCount, 10) : null;
    const newLesson = await api.createLesson(
      courseId, 
      title.trim(), 
      videoUrl.trim() || null, 
      qCount, 
      thumbnailUrl.trim() || null, 
      duration.trim() || null, 
      isFree
    );
    
    setLoading(false);
    if (newLesson) {
      setLessons(prev => [...prev, newLesson]);
      setTitle('');
      setVideoUrl('');
      setTestQuestionCount('');
      setThumbnailUrl('');
      setDuration('');
      setIsFree(false);
    }
  };

  const handleSaveLessonMedia = async () => {
    if (!editingMediaLesson || !editTitle.trim()) return;
    setSavingMedia(true);
    const res = await api.updateLessonMedia(editingMediaLesson.id, {
      title: editTitle.trim(),
      thumbnail_url: editThumb.trim() || null,
      duration: editDuration.trim() || null
    });
    setSavingMedia(false);
    if (res?.success) {
      setLessons(prev =>
        prev.map(l =>
          l.id === editingMediaLesson.id
            ? { ...l, title: res.title || l.title, thumbnail_url: res.thumbnail_url, duration: res.duration }
            : l
        )
      );
      setEditingMediaLesson(null);
    }
  };

  const handleMoveLesson = async (index, direction) => {
    if (reordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;
    const prevLessons = lessons;
    const nextLessons = [...lessons];
    const [moved] = nextLessons.splice(index, 1);
    nextLessons.splice(targetIndex, 0, moved);
    setLessons(nextLessons.map((l, idx) => ({ ...l, order_index: idx })));
    setReordering(true);
    const res = await api.reorderLessons(nextLessons.map(l => l.id));
    setReordering(false);
    if (!res?.success) {
      setLessons(prevLessons);
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    const confirmed = await tgConfirm("Ushbu darsni o'chirishni xohlaysizmi?", {
      title: 'Darsni o‘chirish',
      confirmText: 'O‘chirish',
      destructive: true,
    });
    if (confirmed) {
      const success = await api.deleteLesson(id);
      if (success) {
        setLessons(prev => prev.filter(l => l.id !== id));
      }
    }
  };

  if (editingCheckpointLesson) {
    return (
      <VideoCheckpointStudio 
        lessonId={editingCheckpointLesson.id}
        videoUrl={editingCheckpointLesson.video_url}
        onBack={() => setEditingCheckpointLesson(null)}
        onSave={() => {
           setEditingCheckpointLesson(null);
           loadLessons();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 text-white pb-24">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs font-semibold text-[#8E8E93] bg-[#1C1C1E] p-3 px-4 rounded-full border border-white/5 w-fit">
        <span>Kurslar</span>
        <span>/</span>
        <span className="text-white font-bold">{courseName}</span>
      </div>

      {/* Add New Lesson Card with Live Video & Thumbnail Preview */}
      <div className="card p-6 bg-[#1C1C1E] border border-white/5 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Yangi dars qo'shish</h2>
            <p className="text-xs text-[#8E8E93]">Video havola, muqova va dars sozlamalari</p>
          </div>
        </div>

        <form onSubmit={handleAdd} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left Inputs */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5 uppercase tracking-wider">
                  Dars nomi *
                </label>
                <input 
                  type="text" 
                  value={title} 
                  onChange={e => setTitle(e.target.value)} 
                  className="input-field" 
                  placeholder="Masalan: 1-Dars: Sitologiya asoslari" 
                  required 
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5 uppercase tracking-wider">
                  Video havola (MP4 yoki Cloudflare R2 / Supabase)
                </label>
                <input 
                  type="url" 
                  value={videoUrl} 
                  onChange={e => setVideoUrl(e.target.value)} 
                  className="input-field" 
                  placeholder="https://.../video.mp4" 
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5 uppercase tracking-wider">
                  Muqova rasmi havolasi (URL, ixtiyoriy)
                </label>
                <input 
                  type="text" 
                  value={thumbnailUrl.startsWith('data:') ? '' : thumbnailUrl} 
                  onChange={e => setThumbnailUrl(e.target.value)} 
                  className="input-field" 
                  placeholder="https://images.unsplash.com/..." 
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5 uppercase tracking-wider">
                    Davomiyligi (avto)
                  </label>
                  <input 
                    type="text" 
                    value={duration} 
                    onChange={e => setDuration(e.target.value)} 
                    className="input-field font-mono" 
                    placeholder="Masalan: 12:35" 
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5 uppercase tracking-wider">
                    Test savollari soni
                  </label>
                  <input 
                    type="number" 
                    value={testQuestionCount} 
                    onChange={e => setTestQuestionCount(e.target.value)} 
                    className="input-field" 
                    placeholder="10" 
                  />
                </div>
              </div>

              {/* Free Lesson Checkbox */}
              <label className="flex items-center gap-3 p-3 rounded-2xl bg-[#2C2C2E] border border-white/5 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={isFree} 
                  onChange={e => setIsFree(e.target.checked)} 
                  className="w-4 h-4 accent-[#007AFF] rounded" 
                />
                <span className="text-xs font-bold text-white">
                  Bepul dars (Kanalga a'zo bo'lmasdan ochiq)
                </span>
              </label>
            </div>

            {/* Right: Live 16:9 Video & Thumbnail Preview */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wider">
                Jonli ko'rinish (Live 16:9 Preview)
              </label>

              <div className="relative w-full aspect-video max-h-[50vh] rounded-[28px] overflow-hidden bg-black border border-white/10 flex items-center justify-center shadow-xl">
                {videoUrl ? (
                  <video 
                    src={videoUrl} 
                    controls 
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const detected = formatDurationFromSeconds(e.currentTarget.duration);
                      if (detected && !duration) {
                        setDuration(detected);
                      }
                    }}
                    className="w-full h-full object-contain max-h-[50vh]" 
                    playsInline
                    webkit-playsinline="true"
                    x-webkit-airplay="allow"
                    poster={thumbnailUrl || undefined}
                  />
                ) : thumbnailUrl ? (
                  <img 
                    src={thumbnailUrl} 
                    alt="Preview" 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-4">
                    <Video className="w-10 h-10 text-white/20 mb-2" />
                    <span className="text-xs font-bold text-[#8E8E93]">Video havola kiritilmagan</span>
                    <span className="text-[10px] text-[#8E8E93]/60">16:9 formatda avtomatik moslashadi</span>
                  </div>
                )}
              </div>

              {videoUrl && (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Video yuklandi {duration ? `(${duration})` : ''} va ijroga tayyor</span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2">
            <GlassButton
              type="submit"
              material="tinted"
              size="lg"
              disabled={loading || !title.trim()}
              icon={<Plus className="w-4 h-4" />}
              className="bg-[#007AFF] text-white"
            >
              {loading ? "Saqlanmoqda..." : "Darsni saqlash"}
            </GlassButton>
          </div>
        </form>
      </div>

      {/* Existing Lessons List */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <span>Kurs darslari</span>
          <span className="bg-[#2C2C2E] text-xs font-semibold px-2.5 py-0.5 rounded-full text-[#8E8E93]">
            {lessons.length} ta
          </span>
        </h3>

        {initialLoading ? (
          <LessonsSkeleton count={4} />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {lessons.map((lesson, idx) => (
            <div 
              key={lesson.id || idx}
              className="card p-4 bg-[#1C1C1E] border border-white/5 hover:border-white/10 rounded-[28px] transition-all shadow-xl flex flex-col justify-between space-y-4"
            >
              <div className="flex gap-4">
                {/* Thumbnail */}
                <div className="relative w-28 aspect-video rounded-xl overflow-hidden bg-[#2C2C2E] border border-white/5 flex-shrink-0">
                  {lesson.thumbnail_url ? (
                    <img src={lesson.thumbnail_url} alt={lesson.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Dna className="w-6 h-6 text-emerald-400" strokeWidth={1.8} />
                    </div>
                  )}
                  {lesson.duration && (
                    <div className="absolute bottom-1 right-1 bg-black/80 text-white text-[9px] px-1 rounded font-mono">
                      {lesson.duration}
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-md">
                        #{idx + 1}
                      </span>
                      {lesson.is_free && (
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                          Bepul
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <GlassButton
                        type="button"
                        size="icon-sm"
                        material="clear"
                        pull={false}
                        disabled={idx === 0 || reordering}
                        onClick={() => handleMoveLesson(idx, -1)}
                        className="w-7 h-7"
                        title="Yuqoriga surish"
                        aria-label="Yuqoriga surish"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </GlassButton>
                      <GlassButton
                        type="button"
                        size="icon-sm"
                        material="clear"
                        pull={false}
                        disabled={idx === lessons.length - 1 || reordering}
                        onClick={() => handleMoveLesson(idx, 1)}
                        className="w-7 h-7"
                        title="Pastga surish"
                        aria-label="Pastga surish"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </GlassButton>
                    </div>
                  </div>
                  <h4 className="font-bold text-white text-sm truncate leading-snug">
                    {lesson.title}
                  </h4>
                  <p className="text-[11px] text-[#8E8E93] mt-1">
                    {lesson.questions_count || lesson.test_question_count || 0} ta savol
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-white/5 gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <GlassButton
                    type="button"
                    material="clear"
                    size="xs"
                    pull={false}
                    onClick={() => {
                      setEditingMediaLesson(lesson);
                      setEditTitle(lesson.title || '');
                      setEditThumb(lesson.thumbnail_url || '');
                      setEditDuration(lesson.duration || '');
                    }}
                    icon={<Pencil className="w-3.5 h-3.5 text-cyan-400" />}
                  >
                    Tahrirlash
                  </GlassButton>

                  <GlassButton
                    type="button"
                    material="clear"
                    size="xs"
                    pull={false}
                    onClick={() => handleOpenTermsModal(lesson)}
                    icon={<BookOpen className="w-3.5 h-3.5 text-purple-400" />}
                  >
                    Terminlar ({lesson.terms?.length || 0})
                  </GlassButton>

                  <GlassButton
                    material="clear"
                    size="xs"
                    pull={false}
                    onClick={() => setEditingCheckpointLesson(lesson)}
                    icon={<Clock className="w-3.5 h-3.5 text-amber-400" />}
                  >
                    Stop-Testlar
                  </GlassButton>

                  <GlassButton
                    material="tinted"
                    size="xs"
                    pull={false}
                    onClick={() => onSelectLesson(lesson)}
                    icon={<ClipboardList className="w-3.5 h-3.5 text-blue-400" />}
                    className="bg-[#007AFF]/20 text-blue-400"
                  >
                    Test savollari
                  </GlassButton>
                </div>

                <GlassButton
                  size="icon-sm"
                  material="tinted"
                  pull={false}
                  onClick={(e) => handleDelete(e, lesson.id)}
                  className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white"
                  title="O'chirish"
                  aria-label="O'chirish"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </GlassButton>
              </div>
            </div>
          ))}

          {lessons.length === 0 && (
            <div className="col-span-full card p-8 text-center text-[#8E8E93] text-xs">
              Ushbu kursda hozircha darslar mavjud emas. Yuqoridagi forma orqali yangi dars qo'shing.
            </div>
          )}
        </div>
        )}
      </div>

      {/* Edit Lesson Photo / Duration Modal */}
      {editingMediaLesson && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1C1C1E] border border-white/10 rounded-[28px] p-6 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white truncate pr-2">
                {editingMediaLesson.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMediaLesson(null)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#2C2C2E] border border-white/10">
              {editThumb ? (
                <img src={editThumb} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Dna className="w-10 h-10 text-emerald-400/75" strokeWidth={1.7} />
                </div>
              )}
              {editingMediaLesson.video_url && !editDuration && (
                <video
                  src={editingMediaLesson.video_url}
                  preload="metadata"
                  className="hidden"
                  onLoadedMetadata={(e) => {
                    const detected = formatDurationFromSeconds(e.currentTarget.duration);
                    if (detected) setEditDuration(detected);
                  }}
                />
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E8E93] mb-1">
                  Dars nomi
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  placeholder="Dars nomi"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E8E93] mb-1">
                  Muqova rasmi havolasi
                </label>
                <input
                  type="url"
                  value={editThumb.startsWith('data:') ? '' : editThumb}
                  onChange={e => setEditThumb(e.target.value)}
                  placeholder="Rasm havolasi (https://...)"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E8E93] mb-1">
                  Video davomiyligi (masalan: 12:35)
                </label>
                <input
                  type="text"
                  value={editDuration}
                  onChange={e => setEditDuration(e.target.value)}
                  placeholder="Masalan: 12:35"
                  className="input-field text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <GlassButton
                type="button"
                material="clear"
                size="md"
                onClick={() => setEditingMediaLesson(null)}
                className="flex-1"
              >
                Bekor qilish
              </GlassButton>
              <GlassButton
                type="button"
                material="tinted"
                size="md"
                disabled={savingMedia}
                onClick={handleSaveLessonMedia}
                className="flex-1 bg-[#007AFF] text-white"
              >
                {savingMedia ? 'Saqlanmoqda...' : 'Saqlash'}
              </GlassButton>
            </div>
          </div>
        </div>
      )}

      {/* Edit Lesson Terms / Glossary Modal */}
      {editingTermsLesson && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1C1C1E] border border-white/10 rounded-[28px] p-6 w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    Terminlar: {editingTermsLesson.title}
                  </h3>
                  <p className="text-[11px] text-[#8E8E93]">
                    Video darsdagi atamalar va ularning vaqti (mm:ss)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingTermsLesson(null)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {termsDraft.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#2C2C2E]/50 border border-white/5 text-center text-xs text-[#8E8E93]">
                  Hozircha terminlar yo'q. Pastdagi tugma orqali qo'shing.
                </div>
              ) : (
                termsDraft.map((item, tIdx) => (
                  <div
                    key={item.id || tIdx}
                    className="p-3.5 rounded-2xl bg-[#2C2C2E] border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={item.term}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTermsDraft((prev) =>
                              prev.map((x, i) => (i === tIdx ? { ...x, term: val } : x))
                            );
                          }}
                          placeholder="Termin nomi (masalan: Mitoxondriya)"
                          className="input-field py-2 text-xs w-full"
                        />
                      </div>
                      <div className="w-24 shrink-0">
                        <input
                          type="text"
                          value={item.timeInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTermsDraft((prev) =>
                              prev.map((x, i) => (i === tIdx ? { ...x, timeInput: val } : x))
                            );
                          }}
                          placeholder="00:15"
                          className="input-field py-2 text-xs w-full text-center font-mono"
                        />
                      </div>
                      <GlassButton
                        type="button"
                        size="icon-sm"
                        material="tinted"
                        pull={false}
                        onClick={() =>
                          setTermsDraft((prev) => prev.filter((_, i) => i !== tIdx))
                        }
                        className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white shrink-0"
                        aria-label="Terminni o'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </GlassButton>
                    </div>
                    <textarea
                      value={item.definition}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTermsDraft((prev) =>
                          prev.map((x, i) => (i === tIdx ? { ...x, definition: val } : x))
                        );
                      }}
                      placeholder="Termin ta'rifi / izohi..."
                      className="input-field py-2 text-xs min-h-[54px] resize-y"
                    />
                  </div>
                ))
              )}
            </div>

            <GlassButton
              type="button"
              material="tinted"
              size="md"
              onClick={() =>
                setTermsDraft((prev) => [
                  ...prev,
                  { id: Date.now(), term: '', definition: '', timeInput: '00:05' }
                ])
              }
              icon={<Plus className="w-4 h-4" />}
              className="w-full bg-purple-500/20 text-purple-300"
            >
              Yangi termin qo'shish
            </GlassButton>

            <div className="flex gap-2.5 pt-1">
              <GlassButton
                type="button"
                material="clear"
                size="md"
                onClick={() => setEditingTermsLesson(null)}
                className="flex-1"
              >
                Bekor qilish
              </GlassButton>
              <GlassButton
                type="button"
                material="tinted"
                size="md"
                disabled={savingTerms}
                onClick={handleSaveTerms}
                className="flex-1 bg-[#007AFF] text-white"
              >
                {savingTerms ? 'Saqlanmoqda...' : 'Saqlash'}
              </GlassButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
