import React, { useState, useEffect, useRef } from 'react';
import {
  ClipboardList,
  Plus,
  Trash2,
  Edit3,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Award,
  Save,
  Eye,
  EyeOff,
  FileText,
  X,
  Check,
  HelpCircle
} from 'lucide-react';
import { api } from '../api/supabase';
import GlassButton from '../components/liquid-glass/glass-button';
import { TestsSkeleton } from '../components/Skeletons';
import { tgConfirm } from '../utils/tgConfirm';
import {
  createSubjectSkeleton,
  formatDurationLabel,
  normalizeSubjectKey
} from '../api/examDefaults';
import { useTelegram } from '../hooks/useTelegram';

const BADGE_PRESETS = [
  { label: 'Oltin (A+ Daraja)', value: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  { label: 'Binafsha (Olimpiada)', value: 'bg-purple-500/15 text-purple-400 border-purple-500/30' },
  { label: 'Yashil (Boshlang‘ich)', value: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  { label: 'Ko‘k (Standart)', value: 'bg-blue-500/15 text-blue-400 border-blue-500/30' }
];

const DIFFICULTY_STYLES = {
  "O'rta": 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
  Yuqori: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
  Ekspert: 'text-purple-400 bg-purple-400/10 border-purple-400/20'
};

export default function TestsPage({ user }) {
  const isSuperAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const { setBackButton, hasNativeBackButton } = useTelegram();
  const questionFormRef = useRef(null);
  const questionTextareaRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);

  const [subjectRows, setSubjectRows] = useState([]);
  const [portalData, setPortalData] = useState(null);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('biologiya');
  const [selectedMode, setSelectedMode] = useState('sertifikat'); // 'sertifikat' | 'dtm'

  // Add / Edit Variant Modal or Drawer
  const [editingVariant, setEditingVariant] = useState(null); // null or variant object / { __isNew: true }

  // Question Builder inside a Variant
  const [activeVariantId, setActiveVariantId] = useState(null);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState(null);
  const [editingMatchIndices, setEditingMatchIndices] = useState([]);

  // New / Editing Question form state
  const [qType, setQType] = useState('choice'); // 'choice' | 'matching_group' | 'input'
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptions, setQOptions] = useState(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState(0);
  const [qCorrectAnswer, setQCorrectAnswer] = useState('');
  const [qTextbookRef, setQTextbookRef] = useState('');
  const [qMatchGroupId, setQMatchGroupId] = useState(null);
  const [qMatchOptions, setQMatchOptions] = useState(['', '', '', '', '', '']);
  const [qMatchItems, setQMatchItems] = useState([
    { text: '', correctIndex: 0 },
    { text: '', correctIndex: 1 },
    { text: '', correctIndex: 2 }
  ]);

  useEffect(() => {
    loadAll();
  }, [user?.assigned_subject_id, isSuperAdmin]);

  useEffect(() => {
    if (activeVariantId) {
      setBackButton(true, () => {
        setActiveVariantId(null);
        setEditingQuestionIdx(null);
        setEditingMatchIndices([]);
        setQType('choice');
        setQText('');
        setQImageUrl('');
        setQOptions(['', '', '', '']);
        setQCorrectIndex(0);
        setQCorrectAnswer('');
        setQTextbookRef('');
      });
    } else {
      setBackButton(false);
    }
    return () => setBackButton(false);
  }, [activeVariantId, setBackButton]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const dbSubjects = await api.getSubjects();
      const rows = dbSubjects && dbSubjects.length > 0
        ? dbSubjects
        : [
            { id: 1, name: 'Biologiya' },
            { id: 2, name: 'Kimyo' },
            { id: 3, name: 'Matematika' }
          ];
      setSubjectRows(rows);

      const data = await api.getExamPortalData(rows);
      setPortalData(data);

      if (!isSuperAdmin && user?.assigned_subject_id) {
        const assignedRow = rows.find(r => r.id === user.assigned_subject_id);
        setSelectedSubjectKey(normalizeSubjectKey(assignedRow || { id: user.assigned_subject_id }));
      } else if (rows.length > 0) {
        setSelectedSubjectKey(prev => prev || normalizeSubjectKey(rows[0]));
      }
    } catch (e) {
      console.error('Error loading tests manager:', e);
    } finally {
      setLoading(false);
    }
  };

  const persistPortalData = async (nextData, noticeText = 'O‘zgarishlar saqlandi') => {
    setSaving(true);
    setPortalData(nextData);
    const activeRow = subjectRows.find(r => normalizeSubjectKey(r) === selectedSubjectKey);
    const res = await api.saveExamPortalData(nextData, selectedSubjectKey, activeRow?.id || null);
    setSaving(false);
    if (res?.success) {
      setSaveNotice({ ok: true, text: noticeText });
    } else {
      setSaveNotice({ ok: false, text: res?.error || 'Saqlashda xatolik yuz berdi' });
    }
    setTimeout(() => {
      setSaveNotice(null);
    }, 3000);
  };

  if (loading || !portalData) {
    return <TestsSkeleton />;
  }

  const currentRow = subjectRows.find(r => normalizeSubjectKey(r) === selectedSubjectKey);
  const subjectData = portalData.subjects[selectedSubjectKey] || createSubjectSkeleton(selectedSubjectKey, currentRow?.name || 'Fan');
  const modeConfig = subjectData.modes?.[selectedMode] || createSubjectSkeleton(selectedSubjectKey).modes[selectedMode];
  const variants = Array.isArray(subjectData[selectedMode]) ? subjectData[selectedMode] : [];

  const updateSubjectBundle = (updater, noticeText) => {
    const nextSubject = updater(subjectData);
    const nextPortal = {
      ...portalData,
      subjects: {
        ...portalData.subjects,
        [selectedSubjectKey]: nextSubject
      }
    };
    persistPortalData(nextPortal, noticeText);
  };

  const handleToggleModeEnabled = (modeKey) => {
    const targetMode = subjectData.modes?.[modeKey] || {};
    const nextEnabled = !(targetMode.enabled ?? true);
    updateSubjectBundle(
      (sub) => ({
        ...sub,
        modes: {
          ...sub.modes,
          [modeKey]: {
            ...targetMode,
            enabled: nextEnabled
          }
        }
      }),
      nextEnabled ? 'Yo‘nalish yoqildi' : 'Yo‘nalish yashirildi'
    );
  };

  const handleSaveVariant = (formValues) => {
    const cleanTitle = formValues.title?.trim();
    if (!cleanTitle) return;

    const variantPayload = {
      id: formValues.id || `${selectedSubjectKey}-${selectedMode}-${Date.now()}`,
      title: cleanTitle,
      badge: formValues.badge?.trim() || '',
      badgeColor: formValues.badgeColor || BADGE_PRESETS[0].value,
      questionCount: Math.max(1, parseInt(formValues.questionCount, 10) || 40),
      durationMinutes: Math.max(1, parseInt(formValues.durationMinutes, 10) || 100),
      maxScore: Math.max(1, parseFloat(formValues.maxScore) || 75),
      difficulty: formValues.difficulty || 'Yuqori',
      difficultyColor: DIFFICULTY_STYLES[formValues.difficulty] || DIFFICULTY_STYLES.Yuqori,
      description: formValues.description?.trim() || 'Tasdiqlangan sinov varianti.',
      questions: Array.isArray(formValues.questions) ? formValues.questions : []
    };

    updateSubjectBundle((sub) => {
      const list = Array.isArray(sub[selectedMode]) ? [...sub[selectedMode]] : [];
      const existingIdx = list.findIndex(v => v.id === variantPayload.id);
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...variantPayload };
      } else {
        list.push(variantPayload);
      }
      return {
        ...sub,
        [selectedMode]: list
      };
    }, formValues.__isNew ? 'Yangi variant qo‘shildi' : 'Variant yangilandi');

    setEditingVariant(null);
  };

  const handleDeleteVariant = async (variantId) => {
    const confirmed = await tgConfirm(
      "Ushbu test variantini va uning barcha savollarini o‘chirishni xohlaysizmi?",
      { title: 'Variantni o‘chirish', confirmText: 'O‘chirish', destructive: true }
    );
    if (!confirmed) return;
    updateSubjectBundle((sub) => ({
      ...sub,
      [selectedMode]: (sub[selectedMode] || []).filter(v => v.id !== variantId)
    }), 'Variant o‘chirildi');
    if (activeVariantId === variantId) {
      setActiveVariantId(null);
    }
  };

  // Question builder screen inside a variant
  const activeVariant = activeVariantId ? variants.find(v => v.id === activeVariantId) : null;

  const getSuggestedSertifikatType = (qs = []) => {
    const count = qs.length;
    if (count >= 35) return 'input';
    if (count >= 32) return 'matching_group';
    return 'choice';
  };

  const resetQuestionForm = (overrideQuestions = null) => {
    setEditingQuestionIdx(null);
    setEditingMatchIndices([]);
    const list = overrideQuestions || activeVariant?.questions || [];
    setQType(selectedMode === 'dtm' ? 'choice' : getSuggestedSertifikatType(list));
    setQText('');
    setQImageUrl('');
    setQOptions(['', '', '', '']);
    setQCorrectIndex(0);
    setQCorrectAnswer('');
    setQTextbookRef('');
    setQMatchGroupId(null);
    setQMatchOptions(['', '', '', '', '', '']);
    setQMatchItems([
      { text: '', correctIndex: 0 },
      { text: '', correctIndex: 1 },
      { text: '', correctIndex: 2 }
    ]);
  };

  const startEditQuestion = (q, idx) => {
    if (selectedMode !== 'dtm' && q.type === 'matching') {
      const qs = activeVariant?.questions || [];
      const siblingIndices = q.groupId
        ? qs.map((item, i) => (item?.type === 'matching' && item?.groupId === q.groupId ? i : -1)).filter(i => i >= 0)
        : [idx];
      const siblings = siblingIndices.map(i => qs[i]);
      const opts = Array.isArray(q.options) ? q.options : [];

      setEditingQuestionIdx(siblingIndices[0]);
      setEditingMatchIndices(siblingIndices);
      setQType('matching_group');
      setQMatchGroupId(q.groupId || `match-${Date.now()}`);
      setQText(q.groupPrompt || '');
      setQImageUrl(q.groupImageUrl || q.imageUrl || '');
      setQMatchOptions([0, 1, 2, 3, 4, 5].map(i => opts[i] || ''));
      setQMatchItems([0, 1, 2].map(i => ({
        text: siblings[i]?.text || '',
        correctIndex: siblings[i]?.correctIndex ?? i
      })));
      setQTextbookRef(q.textbookRef || '');
      requestAnimationFrame(() => {
        questionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => questionTextareaRef.current?.focus(), 120);
      });
      return;
    }

    setEditingQuestionIdx(idx);
    setEditingMatchIndices([]);
    setQType(selectedMode !== 'dtm' && q.type === 'input' ? 'input' : q.imageUrl ? 'image' : 'choice');
    setQText(q.text || '');
    setQImageUrl(q.imageUrl || '');
    setQOptions(
      Array.isArray(q.options) && q.options.length > 0
        ? [q.options[0] || '', q.options[1] || '', q.options[2] || '', q.options[3] || '']
        : ['', '', '', '']
    );
    setQCorrectIndex(q.correctIndex ?? 0);
    setQCorrectAnswer(q.correctAnswer || '');
    setQTextbookRef(q.textbookRef || '');
    requestAnimationFrame(() => {
      questionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => questionTextareaRef.current?.focus(), 120);
    });
  };

  const handleSaveQuestion = (e) => {
    e.preventDefault();
    if (!activeVariant || !qText.trim()) return;

    const cleanImg = qImageUrl.trim() || undefined;
    const effectiveType = selectedMode === 'dtm' ? 'choice' : qType;

    if (effectiveType === 'matching_group') {
      const cleanSharedOpts = qMatchOptions.map(o => o.trim());
      if (cleanSharedOpts.some(o => !o)) {
        alert('Moslashtirish (33–35) uchun barcha 6 ta variantni (A–F) kiriting.');
        return;
      }
      const cleanItems = qMatchItems.map(it => ({
        text: (it.text || '').trim(),
        correctIndex: Math.min(5, Math.max(0, Number(it.correctIndex) || 0))
      }));
      if (cleanItems.some(it => !it.text)) {
        alert('6 ta variantdan tanlanadigan barcha 3 ta savol bandini kiriting.');
        return;
      }

      const groupId = qMatchGroupId || `match-${Date.now()}`;
      const baseTs = Date.now();
      const createdGroup = cleanItems.map((it, i) => ({
        id: editingMatchIndices[i] !== undefined
          ? activeVariant.questions[editingMatchIndices[i]]?.id || (baseTs + i)
          : baseTs + i,
        type: 'matching',
        groupId,
        groupPrompt: qText.trim(),
        ...(cleanImg ? { groupImageUrl: cleanImg } : {}),
        options: cleanSharedOpts,
        text: it.text,
        correctIndex: it.correctIndex,
        textbookRef: qTextbookRef.trim() || 'Rashidov School darsligi'
      }));

      let updatedQuestions = [];
      updateSubjectBundle((sub) => {
        const list = [...(sub[selectedMode] || [])];
        const idx = list.findIndex(v => v.id === activeVariant.id);
        if (idx >= 0) {
          const prevQs = [...(list[idx].questions || [])];
          if (editingMatchIndices.length > 0) {
            const firstPos = editingMatchIndices[0];
            const filtered = prevQs.filter((_, qIdx) => !editingMatchIndices.includes(qIdx));
            filtered.splice(firstPos, 0, ...createdGroup);
            updatedQuestions = filtered;
          } else {
            updatedQuestions = [...prevQs, ...createdGroup];
          }
          list[idx] = { ...list[idx], questions: updatedQuestions };
        }
        return { ...sub, [selectedMode]: list };
      }, editingMatchIndices.length > 0 ? 'Moslashtirish bloki yangilandi' : '3 ta moslashtirish savoli (33–35) qo‘shildi');

      resetQuestionForm(updatedQuestions);
      return;
    }

    const newQuestion = effectiveType === 'input'
      ? {
          id: editingQuestionIdx !== null ? activeVariant.questions[editingQuestionIdx]?.id || Date.now() : Date.now(),
          type: 'input',
          text: qText.trim(),
          ...(cleanImg ? { imageUrl: cleanImg } : {}),
          correctAnswer: qCorrectAnswer.trim(),
          textbookRef: qTextbookRef.trim() || 'Rashidov School darsligi'
        }
      : {
          id: editingQuestionIdx !== null ? activeVariant.questions[editingQuestionIdx]?.id || Date.now() : Date.now(),
          type: cleanImg ? 'image' : 'choice',
          text: qText.trim(),
          ...(cleanImg ? { imageUrl: cleanImg } : {}),
          options: qOptions.map(o => o.trim()).filter(Boolean),
          correctIndex: Math.min(qCorrectIndex, Math.max(0, qOptions.map(o => o.trim()).filter(Boolean).length - 1)),
          textbookRef: qTextbookRef.trim() || 'Rashidov School darsligi'
        };

    if (newQuestion.type !== 'input' && newQuestion.options.length < 2) {
      alert('Kamida 2 ta javob variantini kiriting.');
      return;
    }
    if (newQuestion.type === 'input' && !newQuestion.correctAnswer) {
      alert('To‘g‘ri javob matnini kiriting.');
      return;
    }

    let nextQsSnapshot = [];
    updateSubjectBundle((sub) => {
      const list = [...(sub[selectedMode] || [])];
      const idx = list.findIndex(v => v.id === activeVariant.id);
      if (idx >= 0) {
        const nextQs = [...(list[idx].questions || [])];
        if (editingQuestionIdx !== null) {
          nextQs[editingQuestionIdx] = newQuestion;
        } else {
          nextQs.push(newQuestion);
        }
        nextQsSnapshot = nextQs;
        list[idx] = { ...list[idx], questions: nextQs };
      }
      return { ...sub, [selectedMode]: list };
    }, editingQuestionIdx !== null ? 'Savol yangilandi' : 'Yangi savol qo‘shildi');

    resetQuestionForm(nextQsSnapshot);
  };

  const handleDeleteQuestion = async (qIdx) => {
    if (!activeVariant) return;
    const confirmed = await tgConfirm("Ushbu savolni o‘chirishni xohlaysizmi?", {
      title: 'Savolni o‘chirish',
      confirmText: 'O‘chirish',
      destructive: true,
    });
    if (!confirmed) return;
    updateSubjectBundle((sub) => {
      const list = [...(sub[selectedMode] || [])];
      const idx = list.findIndex(v => v.id === activeVariant.id);
      if (idx >= 0) {
        const nextQs = (list[idx].questions || []).filter((_, i) => i !== qIdx);
        list[idx] = { ...list[idx], questions: nextQs };
      }
      return { ...sub, [selectedMode]: list };
    }, 'Savol o‘chirildi');
    if (editingQuestionIdx === qIdx) resetQuestionForm();
  };

  // ── VIEW B: QUESTIONS EDITOR FOR A VARIANT ──
  if (activeVariant) {
    const questions = activeVariant.questions || [];
    const choiceCount = questions.filter(q => q.type !== 'matching' && q.type !== 'input').length;
    const matchingCount = questions.filter(q => q.type === 'matching').length;
    const inputCount = questions.filter(q => q.type === 'input').length;

    return (
      <div className="space-y-6 pb-24 text-white">
        {!hasNativeBackButton && (
          <div className="flex items-center gap-3">
            <GlassButton
              size="icon"
              material="clear"
              pull={false}
              onClick={() => {
                setActiveVariantId(null);
                resetQuestionForm();
              }}
              aria-label="Orqaga"
            >
              <ArrowLeft className="w-5 h-5" />
            </GlassButton>
            <span className="text-sm font-bold text-white">Variantlarga qaytish</span>
          </div>
        )}
        {saveNotice && (
          <div className="flex items-center justify-end">
            <div className={`px-3.5 py-2 rounded-full text-xs font-bold border ${saveNotice.ok ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>
              {saveNotice.text}
            </div>
          </div>
        )}

        <div className="bg-[#1C1C1E] border border-white/10 rounded-[28px] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                {modeConfig.title} • {currentRow?.name || selectedSubjectKey}
              </span>
              <h2 className="text-lg font-extrabold text-white mt-2">{activeVariant.title}</h2>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                Jami kiritilgan savollar: <strong className="text-white">{questions.length} ta</strong> • Vaqt: {formatDurationLabel(activeVariant.durationMinutes)} • Maksimal: {activeVariant.maxScore} ball
              </p>
            </div>
          </div>

          {selectedMode === 'dtm' ? (
            <div className="bg-blue-500/10 border border-blue-500/25 rounded-2xl px-3.5 py-2.5 text-xs text-blue-300 font-semibold">
              DTM Standarti: Faqat test savollari (A / B / C / D). Yozma va moslashtirish savollari ishlatilmaydi.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
              <div className="bg-[#242426] border border-white/5 rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[#8E8E93]">1–32: Test (A–D)</span>
                <span className="font-bold text-blue-400">{choiceCount} / 32</span>
              </div>
              <div className="bg-[#242426] border border-white/5 rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[#8E8E93]">33–35: Moslashtirish (6→3)</span>
                <span className="font-bold text-amber-400">{matchingCount} / 3</span>
              </div>
              <div className="bg-[#242426] border border-white/5 rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[#8E8E93]">36–40: Yozma javob</span>
                <span className="font-bold text-purple-400">{inputCount} / 5</span>
              </div>
            </div>
          )}
        </div>

        {/* Add / Edit Question Form */}
        <form
          ref={questionFormRef}
          onSubmit={handleSaveQuestion}
          className={`bg-[#1C1C1E] border rounded-[28px] p-5 space-y-4 shadow-xl transition-all scroll-mt-4 ${
            editingQuestionIdx !== null || editingMatchIndices.length > 0
              ? 'border-[#007AFF] ring-2 ring-[#007AFF]/25'
              : 'border-white/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#007AFF]" />
              <span>
                {editingMatchIndices.length > 0
                  ? `${editingMatchIndices[0] + 1}–${editingMatchIndices[editingMatchIndices.length - 1] + 1}-moslashtirish blokini tahrirlash`
                  : editingQuestionIdx !== null
                  ? `${editingQuestionIdx + 1}-savolni tahrirlash`
                  : 'Yangi savol qo‘shish'}
              </span>
            </h3>
            {(editingQuestionIdx !== null || editingMatchIndices.length > 0) && (
              <button
                type="button"
                onClick={() => resetQuestionForm()}
                className="text-xs font-semibold text-[#8E8E93] hover:text-white"
              >
                Bekor qilish
              </button>
            )}
          </div>

          {/* Question Type Selector (Milliy Sertifikat has 3 sections; DTM is Choice only) */}
          {selectedMode !== 'dtm' && (
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'choice', label: '1–32: Test (A/B/C/D)' },
                { id: 'matching_group', label: '33–35: Moslashtirish (6 dan 3)' },
                { id: 'input', label: '36–40: Yozma javob' }
              ].map(tab => {
                const isSelectedTab = tab.id === 'choice'
                  ? (qType === 'choice' || qType === 'image')
                  : qType === tab.id;
                return (
                  <GlassButton
                    key={tab.id}
                    type="button"
                    data-testid={`admin-qtype-${tab.id}`}
                    material={isSelectedTab ? 'tinted' : 'clear'}
                    size="sm"
                    onClick={() => {
                      setQType(tab.id);
                      if (tab.id !== 'matching_group') {
                        setEditingMatchIndices([]);
                      }
                    }}
                    className={isSelectedTab ? 'bg-[#007AFF] text-white' : ''}
                  >
                    {tab.label}
                  </GlassButton>
                );
              })}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1.5">
              {selectedMode !== 'dtm' && qType === 'matching_group'
                ? 'Umumiy savol matni (33–35 uchun bitta shart) *'
                : 'Savol matni *'}
            </label>
            <textarea
              ref={questionTextareaRef}
              rows={2}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder={
                selectedMode !== 'dtm' && qType === 'matching_group'
                  ? "Masalan: Quyidagi tushunchalar va ularning ta'riflarini moslashtiring:"
                  : 'Savol matnini kiriting...'
              }
              className="input-field resize-none"
              required
            />
          </div>

          {/* Image URL (optional) */}
          <div>
            <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1.5">Rasm havolasi (URL, ixtiyoriy)</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={qImageUrl}
                onChange={(e) => setQImageUrl(e.target.value)}
                placeholder="https://..."
                className="input-field flex-1 min-w-[200px]"
              />
              {qImageUrl && (
                <GlassButton
                  type="button"
                  material="tinted"
                  size="sm"
                  onClick={() => setQImageUrl('')}
                  className="bg-red-500/20 text-red-400"
                >
                  Olib tashlash
                </GlassButton>
              )}
            </div>
            {qImageUrl && (
              <img src={qImageUrl} alt="Savol rasmi" className="mt-2 h-24 rounded-xl object-contain border border-white/10 bg-black" />
            )}
          </div>

          {selectedMode !== 'dtm' && qType === 'matching_group' ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-[#8E8E93] uppercase">
                  6 ta mavjud javob varianti (A–F) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {['A', 'B', 'C', 'D', 'E', 'F'].map((letter, idx) => (
                    <div key={letter} className="flex items-center gap-2">
                      <span className="w-8 h-9 rounded-xl bg-[#2C2C2E] border border-white/10 text-xs font-extrabold text-amber-300 flex items-center justify-center shrink-0">
                        {letter}
                      </span>
                      <input
                        type="text"
                        value={qMatchOptions[idx] || ''}
                        onChange={(e) => {
                          const next = [...qMatchOptions];
                          next[idx] = e.target.value;
                          setQMatchOptions(next);
                        }}
                        placeholder={`${letter} varianti...`}
                        className="input-field flex-1 py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-[11px] font-bold text-[#8E8E93] uppercase">
                  So‘raladigan 3 ta band (har biri uchun A–F dan to‘g‘ri javobni belgilang) *
                </label>
                {qMatchItems.map((item, itemIdx) => (
                  <div key={itemIdx} className="bg-[#242426] border border-white/10 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-blue-400 shrink-0">
                        #{itemIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQMatchItems(prev => prev.map((it, i) => (i === itemIdx ? { ...it, text: val } : it)));
                        }}
                        placeholder={`${itemIdx + 1}-band matni...`}
                        className="input-field flex-1 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {['A', 'B', 'C', 'D', 'E', 'F'].map((letter, optIdx) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() =>
                            setQMatchItems(prev => prev.map((it, i) => (i === itemIdx ? { ...it, correctIndex: optIdx } : it)))
                          }
                          className={`py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            item.correctIndex === optIdx
                              ? 'bg-emerald-500 border-emerald-400 text-black'
                              : 'bg-[#1C1C1E] border-white/10 text-[#8E8E93] hover:text-white'
                          }`}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : selectedMode !== 'dtm' && qType === 'input' ? (
            <div>
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1.5">
                To‘g‘ri javob (sonli javoblar faqat aniq mos kelsagina qabul qilinadi) *
              </label>
              <input
                type="text"
                value={qCorrectAnswer}
                onChange={(e) => setQCorrectAnswer(e.target.value)}
                placeholder="Masalan: 2500 yoki Krossingover"
                className="input-field"
                required
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase">Variantlar va to‘g‘ri javobni belgilash</label>
              {['A', 'B', 'C', 'D'].map((letter, idx) => (
                <div key={letter} className="flex items-center gap-2">
                  <GlassButton
                    type="button"
                    size="icon"
                    material={qCorrectIndex === idx ? 'tinted' : 'clear'}
                    pull={false}
                    onClick={() => setQCorrectIndex(idx)}
                    className={qCorrectIndex === idx ? 'bg-emerald-500 text-black font-black' : ''}
                    title="To'g'ri javob sifatida belgilash"
                  >
                    {qCorrectIndex === idx ? <Check className="w-4 h-4 stroke-[3]" /> : letter}
                  </GlassButton>
                  <input
                    type="text"
                    value={qOptions[idx] || ''}
                    onChange={(e) => {
                      const next = [...qOptions];
                      next[idx] = e.target.value;
                      setQOptions(next);
                    }}
                    placeholder={`${letter} varianti...`}
                    className="input-field flex-1"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1.5">Darslik manbasi (Tahlil uchun)</label>
            <input
              type="text"
              value={qTextbookRef}
              onChange={(e) => setQTextbookRef(e.target.value)}
              placeholder="Masalan: 10-sinf Biologiya, §18, 76-bet"
              className="input-field"
            />
          </div>

          <GlassButton
            type="submit"
            material="tinted"
            size="lg"
            disabled={saving}
            icon={<Save className="w-4 h-4" />}
            className="w-full sm:w-auto bg-[#007AFF] text-white"
          >
            {editingMatchIndices.length > 0
              ? 'Moslashtirish blokini yangilash'
              : editingQuestionIdx !== null
              ? 'Savolni yangilash'
              : selectedMode !== 'dtm' && qType === 'matching_group'
              ? '3 ta moslashtirish savolini saqlash'
              : 'Savolni saqlash'}
          </GlassButton>
        </form>

        {/* Questions List */}
        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="bg-[#1C1C1E] border border-white/5 rounded-[28px] p-8 text-center text-xs text-[#8E8E93]">
              Hozircha bu variantga savollar qo‘shilmagan. Yuqoridagi forma orqali birinchi savolni qo‘shing.
            </div>
          ) : (
            questions.map((q, idx) => (
              <div key={q.id || idx} className="bg-[#1C1C1E] border border-white/10 rounded-[28px] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold bg-blue-500/15 text-blue-400 px-2 py-0.5 rounded-lg">
                      {idx + 1}-Savol
                    </span>
                    <span className="text-[10px] text-[#8E8E93] uppercase font-bold">
                      {q.type === 'matching'
                        ? 'Moslashtirish (A–F)'
                        : q.type === 'input'
                        ? 'Yozma javob'
                        : 'Test A/B/C/D'}
                    </span>
                  </div>
                  {q.groupPrompt && (
                    <p className="text-xs text-[#8E8E93] italic leading-snug">{q.groupPrompt}</p>
                  )}
                  <p className="text-sm font-bold text-white leading-snug">{q.text}</p>
                  {q.type === 'input' ? (
                    <div className="text-xs text-emerald-400 font-semibold">
                      To‘g‘ri javob: <span className="bg-emerald-500/15 px-2 py-0.5 rounded-md">{q.correctAnswer}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {(q.options || []).map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className={`text-xs px-3 py-1.5 rounded-xl border ${
                            oIdx === q.correctIndex
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 font-bold'
                              : 'bg-[#242426] border-white/5 text-[#8E8E93]'
                          }`}
                        >
                          {['A', 'B', 'C', 'D', 'E', 'F'][oIdx] || oIdx + 1}. {opt}
                        </div>
                      ))}
                    </div>
                  )}
                  {q.textbookRef && (
                    <div className="text-[11px] text-amber-300/90">Manba: {q.textbookRef}</div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <GlassButton
                    type="button"
                    size="icon"
                    material="clear"
                    pull={false}
                    onClick={() => startEditQuestion(q, idx)}
                    title="Tahrirlash"
                    aria-label="Tahrirlash"
                  >
                    <Edit3 className="w-4 h-4" />
                  </GlassButton>
                  <GlassButton
                    type="button"
                    size="icon"
                    material="tinted"
                    pull={false}
                    onClick={() => handleDeleteQuestion(idx)}
                    className="bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white"
                    title="O'chirish"
                    aria-label="O'chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </GlassButton>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ── VIEW A: SUBJECT TESTLAR DASHBOARD ──
  return (
    <div className="space-y-6 pb-24 text-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-[#007AFF]" />
            <span>Testlar boshqaruvi</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {saveNotice && (
            <div className={`px-3.5 py-2 rounded-full text-xs font-bold border ${saveNotice.ok ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>
              {saveNotice.text}
            </div>
          )}
          <GlassButton
            type="button"
            material="tinted"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            className="bg-[#007AFF] text-white"
            onClick={() =>
              setEditingVariant({
                __isNew: true,
                title: `${variants.length + 1}-Variant: ${currentRow?.name || 'Biologiya'} ${modeConfig.title}`,
                badge: '',
                badgeColor: BADGE_PRESETS[0].value,
                questionCount: modeConfig.questionCount || 40,
                durationMinutes: modeConfig.durationMinutes || 100,
                maxScore: modeConfig.maxScore || 75,
                difficulty: 'Yuqori',
                description: '',
                questions: []
              })
            }
          >
            Yangi test qo‘shish
          </GlassButton>
        </div>
      </div>

      {/* Subject Switcher */}
      {isSuperAdmin && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {subjectRows.map((row) => {
            const key = normalizeSubjectKey(row);
            const active = key === selectedSubjectKey;
            return (
              <GlassButton
                key={row.id || key}
                material={active ? 'tinted' : 'clear'}
                size="sm"
                onClick={() => {
                  setSelectedSubjectKey(key);
                }}
                className={active ? 'bg-[#007AFF] text-white' : ''}
              >
                {row.name}
              </GlassButton>
            );
          })}
        </div>
      )}

      {/* Mode Cards Row (DTM Mock Test & Milliy Sertifikat) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {['dtm', 'sertifikat'].map((modeKey) => {
          const cfg = subjectData.modes?.[modeKey] || {};
          const count = (subjectData[modeKey] || []).length;
          const isSelected = selectedMode === modeKey;
          const isEnabled = cfg.enabled ?? true;

          return (
            <div
              key={modeKey}
              onClick={() => setSelectedMode(modeKey)}
              className={`rounded-[28px] p-5 border cursor-pointer transition-all ${
                isSelected
                  ? 'bg-[#1C1C1E] border-[#007AFF] shadow-lg shadow-blue-500/10'
                  : 'bg-[#161618] border-white/5 hover:border-white/15 opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                  modeKey === 'sertifikat'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    : 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                }`}>
                  {cfg.badge || (modeKey === 'sertifikat' ? "Davlat Ta'lim Standarti" : 'DTM')}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleModeEnabled(modeKey);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                    isEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/5 border-white/10 text-[#8E8E93]'
                  }`}
                  title={isEnabled ? "Foydalanuvchiga ko'rinmoqda (yashirish)" : "Yashirilgan (ko'rsatish)"}
                >
                  {isEnabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>{isEnabled ? 'Faol' : 'Yashirin'}</span>
                </button>
              </div>

              <h3 className="text-base font-extrabold text-white">{cfg.title || modeKey}</h3>
              <p className="text-xs text-[#8E8E93] mt-1">
                {cfg.questionCount} ta savol • {formatDurationLabel(cfg.durationMinutes)} • Maksimal: {cfg.maxScore} ball • <strong className="text-white">{count} ta variant</strong>
              </p>
            </div>
          );
        })}
      </div>

      {/* Variants List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span>{modeConfig.title} Variantlari ({variants.length} ta)</span>
          </h2>
        </div>

        {variants.length === 0 ? (
          <div className="bg-[#1C1C1E] border border-dashed border-white/10 rounded-[28px] p-10 text-center space-y-3">
            <HelpCircle className="w-8 h-8 text-[#8E8E93] mx-auto" />
            <div className="text-sm font-bold text-white">Variantlar mavjud emas</div>
            <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
              Ushbu fan uchun test variantini qo‘shish uchun "Yangi test qo‘shish" tugmasini bosing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {variants.map((variant, idx) => (
              <div
                key={variant.id || idx}
                className="bg-[#1C1C1E] border border-white/10 hover:border-white/20 rounded-[28px] p-5 flex flex-col justify-between gap-4 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    {variant.badge?.trim() ? (
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${variant.badgeColor || BADGE_PRESETS[0].value}`}>
                        {variant.badge}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="text-xs font-mono text-[#8E8E93]">#{idx + 1}</span>
                  </div>

                  <h3 className="text-base font-extrabold text-white leading-snug">{variant.title}</h3>
                  {variant.description && (
                    <p className="text-xs text-[#8E8E93] leading-relaxed">{variant.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    <span className="bg-[#242426] px-2.5 py-1 rounded-xl text-white/90 flex items-center gap-1">
                      <FileText className="w-3 h-3 text-blue-400" />
                      {variant.questionCount} ta (tuzilgan: {(variant.questions || []).length} ta)
                    </span>
                    <span className="bg-[#242426] px-2.5 py-1 rounded-xl text-amber-300 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-400" />
                      {formatDurationLabel(variant.durationMinutes)}
                    </span>
                    <span className="bg-[#242426] px-2.5 py-1 rounded-xl text-emerald-300 font-semibold">
                      Max: {variant.maxScore} ball
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  <GlassButton
                    type="button"
                    material="tinted"
                    size="md"
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setActiveVariantId(variant.id);
                      resetQuestionForm();
                    }}
                    className="flex-1 bg-[#007AFF] text-white"
                  >
                    Savollar ({(variant.questions || []).length})
                  </GlassButton>

                  <GlassButton
                    type="button"
                    size="icon"
                    material="clear"
                    pull={false}
                    onClick={() => setEditingVariant({ ...variant, __isNew: false })}
                    title="Tahrirlash"
                    aria-label="Tahrirlash"
                  >
                    <Edit3 className="w-4 h-4" />
                  </GlassButton>

                  <GlassButton
                    type="button"
                    size="icon"
                    material="tinted"
                    pull={false}
                    onClick={() => handleDeleteVariant(variant.id)}
                    className="bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white"
                    title="O'chirish"
                    aria-label="O'chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </GlassButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Variant Modal */}
      {editingVariant && (
        <VariantFormModal
          initial={editingVariant}
          saving={saving}
          onClose={() => setEditingVariant(null)}
          onSubmit={handleSaveVariant}
        />
      )}
    </div>
  );
}

function VariantFormModal({ initial, saving, onClose, onSubmit }) {
  const [form, setForm] = useState(initial);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#1C1C1E] border border-white/15 rounded-[28px] p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-white">
            {form.__isNew ? 'Yangi test varianti qo‘shish' : 'Variantni tahrirlash'}
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1">Variant nomi *</label>
            <input
              type="text"
              value={form.title || ''}
              onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
              className="input-field"
              placeholder="Masalan: Milliy Sertifikat: 3-Variant"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase">
                Badge matni (ixtiyoriy)
              </label>
              {form.badge && (
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, badge: '' }))}
                  className="text-[11px] font-bold text-blue-400 hover:text-blue-300"
                >
                  O‘tkazib yuborish
                </button>
              )}
            </div>
            <input
              type="text"
              value={form.badge || ''}
              onChange={e => setForm(prev => ({ ...prev, badge: e.target.value }))}
              placeholder="Masalan: A+ Daraja (bo‘sh qoldirish mumkin)"
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1">Savollar</label>
              <input
                type="number"
                min={1}
                value={form.questionCount || 40}
                onChange={e => setForm(prev => ({ ...prev, questionCount: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1">Vaqt (daq)</label>
              <input
                type="number"
                min={1}
                value={form.durationMinutes || 100}
                onChange={e => setForm(prev => ({ ...prev, durationMinutes: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1">Max ball</label>
              <input
                type="number"
                min={1}
                step="0.5"
                value={form.maxScore || 75}
                onChange={e => setForm(prev => ({ ...prev, maxScore: e.target.value }))}
                className="input-field"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#8E8E93] uppercase mb-1">Tavsif</label>
            <textarea
              rows={2}
              value={form.description || ''}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
              className="input-field resize-none"
              placeholder="Qaysi mavzular qamrab olinganligi..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <GlassButton type="button" material="clear" size="md" onClick={onClose}>
              Bekor qilish
            </GlassButton>
            <GlassButton
              type="submit"
              material="tinted"
              size="md"
              disabled={saving}
              icon={<Save className="w-3.5 h-3.5" />}
              className="bg-[#007AFF] text-white"
            >
              Saqlash
            </GlassButton>
          </div>
        </form>
      </div>
    </div>
  );
}
