import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, Square, Flame, Clock,
  BookOpen, SlidersHorizontal, CheckCircle2, AlertTriangle, Maximize2, Minimize2
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useHaptic } from '../hooks/useHaptic';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { pomodoroApi } from '../api/supabase';

const STORAGE_KEY = 'rb_pomodoro_active_v1';
const GRACE_PERIOD_MS = 30000;

const PRESETS = [
  { id: '15_3', label: '15 / 3', focus: 15, breakMin: 3 },
  { id: '25_5', label: '25 / 5', focus: 25, breakMin: 5 },
  { id: '50_10', label: '50 / 10', focus: 50, breakMin: 10 },
  { id: 'custom', labelUz: 'Maxsus', labelRu: 'Свой', focus: 35, breakMin: 7 },
];

const SUBJECTS = [
  { id: 'Biologiya', uz: 'Biologiya', ru: 'Биология' },
  { id: 'Kimyo', uz: 'Kimyo', ru: 'Химия' },
  { id: 'Umumiy', uz: "O'qish", ru: 'Учёба' },
];

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.12;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Ignore audio errors
  }
}

function AnimatedTimerDigits({ formatted, className }) {
  const chars = formatted.split('');
  return (
    <div className={`inline-flex items-center justify-center tabular-nums ${className}`} aria-label={formatted}>
      {chars.map((char, idx) => {
        if (char === ':') {
          return (
            <span key={`colon-${idx}`} className="inline-block mx-0.5 opacity-80">
              :
            </span>
          );
        }
        return (
          <span
            key={`slot-${idx}`}
            className="relative inline-flex items-center justify-center overflow-hidden w-[0.62em] h-[1.15em]"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${idx}-${char}`}
                initial={{ y: 16, opacity: 0, filter: 'blur(2px)' }}
                animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                exit={{ y: -16, opacity: 0, filter: 'blur(2px)' }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="inline-block"
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </div>
  );
}

export default function PomodoroPage({ user, onFocusActiveChange, onStatsUpdated }) {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { lang } = useLanguage();
  const { impactLight, impactMedium, notificationSuccess } = useHaptic();
  const isDesktop = useIsDesktop();
  const isRu = lang === 'ru';

  const [presetId, setPresetId] = useState('25_5');
  const [customFocus, setCustomFocus] = useState(35);
  const [phase, setPhase] = useState('focus'); // 'focus' | 'break' (auto-transitions inside 1 cycle)
  const [selectedSubject, setSelectedSubject] = useState('Biologiya');
  const [taskTitle, setTaskTitle] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);

  // Grace period state after minimizing
  const [graceState, setGraceState] = useState(null); // { leftAt, expiresAt }
  const [graceSecondsLeft, setGraceSecondsLeft] = useState(0);
  const [expiredNotice, setExpiredNotice] = useState(false);
  const [completedBanner, setCompletedBanner] = useState(null); // null | 'focus' | 'cycle'

  // Stats from DB
  const [stats, setStats] = useState({
    rank: null,
    weekly_minutes: 0,
    today_minutes: 0,
  });

  const isRunningRef = useRef(isRunning);
  const phaseRef = useRef(phase);
  const remainingRef = useRef(remainingSeconds);
  const subjectRef = useRef(selectedSubject);
  const minimizeNotifiedRef = useRef(false);

  useEffect(() => { isRunningRef.current = isRunning; }, [isRunning]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { remainingRef.current = remainingSeconds; }, [remainingSeconds]);
  useEffect(() => { subjectRef.current = selectedSubject; }, [selectedSubject]);

  // Hide dock when timer is running or in active grace period
  useEffect(() => {
    const active = isRunning || Boolean(graceState);
    onFocusActiveChange?.(active);
    return () => onFocusActiveChange?.(false);
  }, [isRunning, graceState, onFocusActiveChange]);

  // Exit fullscreen when timer stops
  useEffect(() => {
    if (!isRunning) {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }, [isRunning]);

  const toggleFullscreen = () => {
    impactLight();
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  const fetchStats = useCallback(async () => {
    const res = await pomodoroApi.getStats();
    if (res?.ok && res.stats) {
      setStats(res.stats);
      onStatsUpdated?.(res.stats);
    }
  }, [onStatsUpdated]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Restore minimized state on mount if user reopened Mini App
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.leftAt) {
        const elapsed = Date.now() - saved.leftAt;
        if (elapsed <= GRACE_PERIOD_MS) {
          setPhase(saved.phase || 'focus');
          setSelectedSubject(saved.subject || 'Biologiya');
          setTaskTitle(saved.taskTitle || '');
          setTotalSeconds(saved.totalSeconds || 25 * 60);
          setRemainingSeconds(saved.remainingSeconds || 25 * 60);
          setGraceState({ leftAt: saved.leftAt, expiresAt: saved.leftAt + GRACE_PERIOD_MS });
          setIsRunning(false);
        } else {
          localStorage.removeItem(STORAGE_KEY);
          setExpiredNotice(true);
        }
      }
    } catch {
      // Ignore storage parse error
    }
  }, []);

  const formatTime = (secs) => {
    const s = Math.max(0, Math.floor(secs));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const getCurrentPresetDurations = useCallback(() => {
    if (presetId === 'custom') {
      const f = Math.min(120, Math.max(5, Number(customFocus) || 25));
      return {
        focus: f,
        breakMin: Math.max(1, Math.round(f / 5)),
      };
    }
    const found = PRESETS.find((p) => p.id === presetId) || PRESETS[1];
    return { focus: found.focus, breakMin: found.breakMin };
  }, [presetId, customFocus]);

  const applyPreset = (id) => {
    if (isRunning || graceState) return;
    impactLight();
    setPresetId(id);
    setPhase('focus');
    const p = id === 'custom'
      ? { focus: customFocus, breakMin: Math.max(1, Math.round(customFocus / 5)) }
      : PRESETS.find((x) => x.id === id) || PRESETS[1];
    setTotalSeconds(p.focus * 60);
    setRemainingSeconds(p.focus * 60);
    setCompletedBanner(null);
  };

  // Handle minimize / collapse while timer is running
  const handleAppMinimized = useCallback(() => {
    if (!isRunningRef.current) return;
    if (minimizeNotifiedRef.current) return;
    minimizeNotifiedRef.current = true;

    const now = Date.now();
    const snapshot = {
      phase: phaseRef.current,
      remainingSeconds: remainingRef.current,
      totalSeconds,
      subject: subjectRef.current,
      taskTitle,
      leftAt: now,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {}

    setIsRunning(false);
    setGraceState({ leftAt: now, expiresAt: now + GRACE_PERIOD_MS });
    pomodoroApi.notifyMinimize(
      subjectRef.current,
      formatTime(remainingRef.current),
      lang
    );
  }, [totalSeconds, taskTitle, lang]);

  const handleAppRestored = useCallback(() => {
    minimizeNotifiedRef.current = false;
    setGraceState((prev) => {
      if (!prev) return null;
      if (Date.now() > prev.expiresAt) {
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        setExpiredNotice(true);
        const { focus } = getCurrentPresetDurations();
        setPhase('focus');
        setTotalSeconds(focus * 60);
        setRemainingSeconds(focus * 60);
        pomodoroApi.setFocusStatus(false, null, 0);
        return null;
      }
      return prev;
    });
  }, [getCurrentPresetDurations]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        handleAppMinimized();
      } else {
        handleAppRestored();
      }
    };
    const onPageHide = () => handleAppMinimized();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    const tg = window.Telegram?.WebApp;
    if (tg?.onEvent) {
      tg.onEvent('deactivated', handleAppMinimized);
      tg.onEvent('activated', handleAppRestored);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      if (tg?.offEvent) {
        tg.offEvent('deactivated', handleAppMinimized);
        tg.offEvent('activated', handleAppRestored);
      }
    };
  }, [handleAppMinimized, handleAppRestored]);

  // Grace period countdown ticker
  useEffect(() => {
    if (!graceState) return;
    const tick = () => {
      const leftMs = graceState.expiresAt - Date.now();
      if (leftMs <= 0) {
        setGraceState(null);
        setGraceSecondsLeft(0);
        setExpiredNotice(true);
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        const { focus } = getCurrentPresetDurations();
        setPhase('focus');
        setTotalSeconds(focus * 60);
        setRemainingSeconds(focus * 60);
        pomodoroApi.setFocusStatus(false, null, 0);
      } else {
        setGraceSecondsLeft(Math.ceil(leftMs / 1000));
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [graceState, getCurrentPresetDurations]);

  // Main timer interval
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handlePhaseComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isRunning]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePhaseComplete = async () => {
    const finishedPhase = phaseRef.current;
    const { focus, breakMin } = getCurrentPresetDurations();
    const durationMinutes = finishedPhase === 'focus' ? focus : breakMin;

    playCompletionChime();
    notificationSuccess?.();

    const res = await pomodoroApi.completeSession({
      durationMinutes,
      sessionType: finishedPhase === 'focus' ? 'focus' : 'short_break',
      subjectName: selectedSubject,
      taskTitle: taskTitle.trim() || null,
    });
    if (res?.ok && res.stats) {
      setStats(res.stats);
      onStatsUpdated?.(res.stats);
    }

    if (finishedPhase === 'focus') {
      // Seamlessly transition into Break inside the same cycle!
      setCompletedBanner('focus');
      setPhase('break');
      setTotalSeconds(breakMin * 60);
      setRemainingSeconds(breakMin * 60);
      setIsRunning(true);
    } else {
      // Full cycle (Focus + Break) completed!
      setIsRunning(false);
      setGraceState(null);
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      setCompletedBanner('cycle');
      setPhase('focus');
      setTotalSeconds(focus * 60);
      setRemainingSeconds(focus * 60);
    }
  };

  const handleStart = () => {
    impactMedium();
    setExpiredNotice(false);
    setCompletedBanner(null);
    setGraceState(null);
    minimizeNotifiedRef.current = false;
    try { localStorage.removeItem(STORAGE_KEY); } catch {}

    setIsRunning(true);
    if (phase === 'focus') {
      pomodoroApi.setFocusStatus(true, selectedSubject, remainingSeconds);
    }
  };

  const handleStopAndReset = () => {
    impactLight();
    setIsRunning(false);
    setGraceState(null);
    setExpiredNotice(false);
    setCompletedBanner(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    const { focus } = getCurrentPresetDurations();
    setPhase('focus');
    setTotalSeconds(focus * 60);
    setRemainingSeconds(focus * 60);
    pomodoroApi.setFocusStatus(false, null, 0);
  };

  const { focus: activeFocusMin, breakMin: activeBreakMin } = getCurrentPresetDurations();
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remainingSeconds) / totalSeconds)) : 0;
  const radius = isFullscreen ? (isDesktop ? 140 : 124) : (isDesktop ? 116 : 98);
  const viewBoxSize = isFullscreen ? (isDesktop ? 320 : 284) : (isDesktop ? 270 : 230);
  const center = viewBoxSize / 2;
  const circumference = 2 * Math.PI * radius;

  // Dual-arc 5:1 geometry (Focus = 5/6 = 300deg, Break = 1/6 = 60deg)
  const capGap = 8;
  const focusArcMax = Math.max(0, circumference * (5 / 6) - capGap);
  const breakArcMax = Math.max(0, circumference * (1 / 6) - capGap);

  const focusRemainingLen = phase === 'focus' ? focusArcMax * (1 - progress) : 0;
  const breakRemainingLen = phase === 'break' ? breakArcMax * (1 - progress) : breakArcMax;

  // Focus arc starts at 12 o'clock (-90deg) + consumed degrees
  const focusStartDeg = -90 + (phase === 'focus' ? 300 * progress : 300) + 2;
  // Break arc base is left of 12 o'clock (210deg = -90 + 300).
  // Outer <g> smoothly slides +60deg onto the right side when phase becomes 'break'.
  const breakSlideDeg = phase === 'break' ? 60 : 0;
  const breakConsumeDeg = phase === 'break' ? 60 * progress : 0;

  const accentColor = phase === 'focus' ? '#FF5722' : '#10B981';
  const cardBg = isLight
    ? 'bg-white/85 border-black/[0.06]'
    : 'bg-white/[0.06] border-white/10';

  const isCycleActive = isRunning || Boolean(graceState);

  return (
    <div
      className={`min-h-full pb-28 pt-3 px-4 ${
        isDesktop ? 'max-w-4xl mx-auto pt-6 pb-10' : 'max-w-md mx-auto'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            {isRu ? 'Помодоро' : 'Pomodoro'}
          </h1>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {isRunning
              ? (isRu ? 'Цикл активен — пауза отключена' : "Tsikl faol — pauza o'chirilgan")
              : (isRu ? `Цикл: ${activeFocusMin} мин учёбы + ${activeBreakMin} мин отдыха` : `Tsikl: ${activeFocusMin} daq o'qish + ${activeBreakMin} daq dam`)}
          </p>
        </div>
      </div>

      {/* Grace Period / Expired / Completed Banners */}
      <AnimatePresence>
        {graceState && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-4 p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <p className={`text-xs font-bold ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                  {isRu
                    ? `Льготное время: ${graceSecondsLeft} сек`
                    : `Imtiyozli vaqt: ${graceSecondsLeft} soniya`}
                </p>
                <p className={`text-[11px] ${isLight ? 'text-amber-800/80' : 'text-amber-300/80'}`}>
                  {isRu
                    ? 'Нажмите «Продолжить», чтобы не потерять цикл'
                    : "Tsiklni yo'qotmaslik uchun «Davom etish»ni bosing"}
                </p>
              </div>
            </div>
            <button
              onClick={handleStart}
              className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold shrink-0 active:scale-95 transition"
            >
              {isRu ? 'Продолжить' : 'Davom etish'}
            </button>
          </motion.div>
        )}

        {expiredNotice && !graceState && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-4 p-3 rounded-2xl bg-red-500/15 border border-red-500/30 text-xs flex items-center gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
            <span className={isLight ? 'text-red-800' : 'text-red-200'}>
              {isRu
                ? 'Вы отсутствовали дольше 30 секунд — таймер сброшен.'
                : "30 soniyadan ko'proq vaqt o'tdi — taymer qayta o'rnatildi."}
            </span>
          </motion.div>
        )}

        {completedBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-xs flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className={isLight ? 'text-emerald-800' : 'text-emerald-200'}>
              {completedBanner === 'focus'
                ? (isRu ? 'Фокус завершён! Идёт автоматический перерыв.' : "Diqqat yakunlandi! Avtomatik tanaffus boshlandi.")
                : (isRu ? 'Полный цикл завершён и сохранён в статистику!' : "To'liq tsikl yakunlandi va statistikaga saqlandi!")}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Responsive Grid: 1 col on mobile, 2 cols on desktop (centers timer when cycle active) */}
      <div className={isDesktop && !isCycleActive ? 'grid grid-cols-12 gap-5 items-start' : 'space-y-4'}>
        {/* Left Column: Timer Card (or Fullscreen Overlay when active & fullscreen) */}
        <motion.div
          layout
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className={
            isFullscreen && isRunning
              ? `fixed inset-0 z-50 flex flex-col items-center justify-center p-6 ${
                  isLight ? 'bg-[#F2F2F7]' : 'bg-[#000000]'
                }`
              : `${isDesktop ? (isCycleActive ? 'max-w-lg mx-auto' : 'col-span-7') : ''} relative rounded-3xl border p-5 backdrop-blur-xl ${cardBg}`
          }
        >
          {/* Fullscreen Toggle Button (visible when timer is active) */}
          {isRunning && (
            <button
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              style={
                isFullscreen && !isDesktop
                  ? { top: 'max(calc(var(--safe-area-top, 0px) + 52px), 60px)' }
                  : undefined
              }
              className={`absolute top-4 right-4 w-9 h-9 rounded-xl flex items-center justify-center border transition active:scale-95 ${
                isLight
                  ? 'bg-black/[0.04] border-black/[0.06] text-slate-600 hover:bg-black/[0.08]'
                  : 'bg-white/[0.08] border-white/10 text-slate-300 hover:bg-white/[0.14]'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          {/* Circular Dual-Arc Progress Timer */}
          <div className="relative flex items-center justify-center my-2">
            <svg
              className={
                isFullscreen
                  ? (isDesktop ? 'w-80 h-80' : 'w-72 h-72')
                  : (isDesktop ? 'w-64 h-64' : 'w-56 h-56')
              }
              viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
            >
              {/* Background Track */}
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}
                strokeWidth="12"
              />

              {/* Orange Focus Arc (right side, shrinks clockwise from 12 o'clock) */}
              {focusRemainingLen > 0.5 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="#FF5722"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${focusRemainingLen} ${circumference}`}
                  style={{
                    transformOrigin: `${center}px ${center}px`,
                    transform: `rotate(${focusStartDeg}deg)`,
                    transition: isRunning
                      ? 'transform 1s linear, stroke-dasharray 1s linear'
                      : 'transform 0.3s ease, stroke-dasharray 0.3s ease',
                  }}
                />
              )}

              {/* Green Break Arc: outer <g> slides +60deg onto right side when break starts */}
              {breakRemainingLen > 0.5 && (
                <g
                  style={{
                    transformOrigin: `${center}px ${center}px`,
                    transform: `rotate(${breakSlideDeg}deg)`,
                    transition: 'transform 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${breakRemainingLen} ${circumference}`}
                    style={{
                      transformOrigin: `${center}px ${center}px`,
                      transform: `rotate(${-90 + 300 + 2 + breakConsumeDeg}deg)`,
                      transition: isRunning
                        ? 'transform 1s linear, stroke-dasharray 1s linear'
                        : 'transform 0.3s ease, stroke-dasharray 0.3s ease',
                    }}
                  />
                </g>
              )}

              {/* Top-center 12 o'clock transition marker line */}
              <line
                x1={center}
                y1={center - radius - 9}
                x2={center}
                y2={center - radius + 9}
                stroke={isLight ? '#1E293B' : '#FFFFFF'}
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.75"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <AnimatedTimerDigits
                formatted={formatTime(remainingSeconds)}
                className={`${isFullscreen ? (isDesktop ? 'text-6xl' : 'text-5xl') : (isDesktop ? 'text-5xl' : 'text-4xl')} font-black tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              />
              <span className={`text-xs font-semibold mt-1.5 max-w-[180px] truncate text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {phase === 'focus'
                  ? `${selectedSubject}${taskTitle ? ` • ${taskTitle}` : ''}`
                  : (isRu ? 'Отдых перед следующим циклом' : 'Dam olish vaqti')}
              </span>
            </div>
          </div>

          {/* Controls: No Pause and no idle Reset! */}
          <div className="flex items-center justify-center gap-3 mt-4">
            {isRunning ? (
              <button
                onClick={handleStopAndReset}
                className={`h-12 px-7 rounded-2xl font-bold flex items-center gap-2 border transition active:scale-95 ${
                  isLight
                    ? 'bg-red-500/10 border-red-500/30 text-red-600 hover:bg-red-500/15'
                    : 'bg-red-500/15 border-red-500/30 text-red-400 hover:bg-red-500/20'
                }`}
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{isRu ? 'Сбросить цикл' : "Tsiklni to'xtatish"}</span>
              </button>
            ) : (
              <button
                onClick={handleStart}
                className="h-12 px-9 rounded-2xl font-bold text-white flex items-center gap-2.5 active:scale-95 transition"
                style={{ backgroundColor: accentColor }}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>
                  {graceState
                    ? (isRu ? 'Продолжить' : 'Davom etish')
                    : (isRu ? 'Начать цикл' : 'Tsiklni boshlash')}
                </span>
              </button>
            )}
          </div>
        </motion.div>

        {/* Right Column (or bottom on mobile): Settings + Stats — hidden when cycle is active */}
        <AnimatePresence>
          {!isCycleActive && (
            <motion.div
              key="pomodoro-side-panel"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className={`${isDesktop ? 'col-span-5' : ''} space-y-4`}
            >
              {/* Presets & Subject Card */}
              <div className={`rounded-3xl border p-4 backdrop-blur-xl ${cardBg}`}>
            <div className="flex items-center justify-between mb-2.5">
              <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {isRu ? 'Цикл (учёба / отдых)' : "Tsikl (o'qish / dam)"}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3.5">
              {PRESETS.map((p) => {
                const active = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p.id)}
                    className={`py-2 px-1.5 rounded-xl text-xs font-bold border transition ${
                      active
                        ? 'bg-orange-500/15 border-orange-500 text-orange-500'
                        : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {p.label || (isRu ? p.labelRu : p.labelUz)}
                  </button>
                );
              })}
            </div>

            {presetId === 'custom' && (
              <div className="grid grid-cols-2 gap-3 mb-3.5">
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {isRu ? 'Учёба (мин, 5:1)' : "O'qish (daq, 5:1)"}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    step={5}
                    value={customFocus}
                    onChange={(e) => {
                      const val = Math.min(120, Math.max(5, Number(e.target.value) || 5));
                      setCustomFocus(val);
                      if (phase === 'focus') {
                        setTotalSeconds(val * 60);
                        setRemainingSeconds(val * 60);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-sm font-bold border outline-none ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-white/5 border-white/10 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {isRu ? 'Отдых (авто 5:1)' : 'Dam (avto 5:1)'}
                  </label>
                  <div className={`w-full px-3 py-2 rounded-xl text-sm font-bold border opacity-75 ${
                    isLight
                      ? 'bg-slate-100 border-slate-200 text-emerald-600'
                      : 'bg-white/5 border-white/10 text-emerald-400'
                  }`}>
                    {Math.max(1, Math.round(customFocus / 5))} {isRu ? 'мин' : 'daq'}
                  </div>
                </div>
              </div>
            )}

            {/* Subject & Task */}
            <div>
              <span className={`text-xs font-bold flex items-center gap-1.5 mb-2 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                <BookOpen className="w-3.5 h-3.5" />
                {isRu ? 'Предмет и цель' : 'Fan va maqsad'}
              </span>
              <div className="flex gap-2 mb-2.5">
                {SUBJECTS.map((s) => {
                  const active = selectedSubject === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => { impactLight(); setSelectedSubject(s.id); }}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500'
                          : isLight
                            ? 'bg-slate-50 border-slate-200 text-slate-600'
                            : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      {isRu ? s.ru : s.uz}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={80}
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder={isRu ? 'Например: Генетика, глава 4...' : 'Masalan: Genetika, 4-bob...'}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs border outline-none transition ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-orange-400'
                    : 'bg-white/5 border-white/10 text-white placeholder:text-slate-500 focus:border-orange-400'
                }`}
              />
            </div>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className={`rounded-2xl border p-3.5 backdrop-blur-xl ${cardBg}`}>
              <div className="flex items-center gap-1.5 text-orange-500 mb-1">
                <Clock className="w-4 h-4" />
                <span className="text-[11px] font-bold">{isRu ? 'Сегодня' : 'Bugun'}</span>
              </div>
              <p className={`text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {stats.today_minutes || 0} <span className="text-xs font-semibold opacity-60">{isRu ? 'мин' : 'daq'}</span>
              </p>
            </div>

            <div className={`rounded-2xl border p-3.5 backdrop-blur-xl ${cardBg}`}>
              <div className="flex items-center gap-1.5 text-emerald-500 mb-1">
                <Flame className="w-4 h-4" />
                <span className="text-[11px] font-bold">{isRu ? 'За неделю' : 'Haftalik'}</span>
              </div>
              <p className={`text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {stats.weekly_minutes || 0} <span className="text-xs font-semibold opacity-60">{isRu ? 'мин' : 'daq'}</span>
              </p>
            </div>
          </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
