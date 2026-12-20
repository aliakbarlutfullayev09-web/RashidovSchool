import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, Square, Flame, Clock,
  SlidersHorizontal, CheckCircle2, AlertTriangle, Maximize2, Minimize2
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useHaptic } from '../hooks/useHaptic';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { pomodoroApi } from '../api/supabase';
import { GlassReelPicker } from '../components/liquid-glass/glass-reel-picker';
import AppGlassButton from '../components/AppGlassButton';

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
      {/* In-app confirmation modal fallback (when Telegram native popup isn't available, e.g. browser / webview) */}
      <AnimatePresence>
        {showStopConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowStopConfirm(false)}
            className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[320px] rounded-[28px] p-5 border shadow-2xl text-center ${
                isLight
                  ? 'bg-white/95 border-black/10 text-slate-900'
                  : 'bg-[#1C1C1E]/95 border-white/10 text-white'
              }`}
            >
              <h3 className="font-extrabold text-base mb-1.5">
                {isRu ? 'Остановить фокус?' : "Fokusni to'xtatish?"}
              </h3>
              <p className={`text-xs leading-relaxed mb-5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isRu
                  ? 'Вы уверены, что хотите выйти? Прогресс текущей сессии не сохранится.'
                  : "Haqiqatan ham to'xtatmoqchimisiz? Joriy sessiya natijasi saqlanmaydi."}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={() => setShowStopConfirm(false)}
                  className={`!h-11 w-full rounded-2xl border font-bold text-xs ${
                    isLight
                      ? 'bg-[#F2F2F7] border-black/5 text-slate-700'
                      : 'bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  {isRu ? 'Отмена' : 'Bekor qilish'}
                </AppGlassButton>
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={() => {
                    setShowStopConfirm(false);
                    handleStopAndReset();
                  }}
                  className="!h-11 w-full rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs"
                >
                  {isRu ? 'Остановить' : "To'xtatish"}
                </AppGlassButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PomodoroPage({ user, onFocusActiveChange, onStatsUpdated, onRegisterBackAction }) {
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
  const [showStopConfirm, setShowStopConfirm] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [phasePrompt, setPhasePrompt] = useState(null); // null | 'start_break' | 'cycle_done'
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

  // Hide dock when timer is running, in grace period, or waiting on phase transition prompt
  useEffect(() => {
    const active = isRunning || Boolean(graceState) || Boolean(phasePrompt);
    onFocusActiveChange?.(active);
    return () => onFocusActiveChange?.(false);
  }, [isRunning, graceState, phasePrompt, onFocusActiveChange]);

  // Native Telegram confirmation dialog before stopping active focus
  const requestExitConfirm = useCallback(() => {
    const title = isRu ? 'Остановить фокус?' : "Fokusni to'xtatish?";
    const message = isRu
      ? 'Вы уверены, что хотите выйти? Прогресс текущей сессии не сохранится.'
      : "Haqiqatan ham to'xtatmoqchimisiz? Joriy sessiya natijasi saqlanmaydi.";
    const cancelText = isRu ? 'Отмена' : 'Bekor qilish';
    const stopText = isRu ? 'Остановить' : "To'xtatish";

    const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
    if (tg?.initData && tg?.showPopup && tg?.isVersionAtLeast?.('6.2')) {
      tg.showPopup(
        {
          title,
          message,
          buttons: [
            { id: 'stop', type: 'destructive', text: stopText },
            { id: 'cancel', type: 'cancel', text: cancelText },
          ],
        },
        (btnId) => {
          if (btnId === 'stop') {
            handleStopAndReset();
          }
        }
      );
      return;
    }
    if (tg?.initData && tg?.showConfirm && tg?.isVersionAtLeast?.('6.2')) {
      tg.showConfirm(message, (ok) => {
        if (ok) handleStopAndReset();
      });
      return;
    }
    setShowStopConfirm(true);
  }, [isRu]); // eslint-disable-line react-hooks/exhaustive-deps

  // Register Back button handler to confirm before aborting active focus
  useEffect(() => {
    if (typeof onRegisterBackAction !== 'function') return;
    if (isRunning || Boolean(graceState)) {
      onRegisterBackAction(() => requestExitConfirm());
    } else if (phasePrompt) {
      onRegisterBackAction(() => handleStopAndReset());
    } else {
      onRegisterBackAction(null);
    }
    return () => onRegisterBackAction(null);
  }, [isRunning, graceState, phasePrompt, onRegisterBackAction, requestExitConfirm]); // eslint-disable-line react-hooks/exhaustive-deps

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
      // Wait for user to explicitly start the break after chime
      setIsRunning(false);
      setPhase('break');
      setPhasePrompt('start_break');
      setTotalSeconds(breakMin * 60);
      setRemainingSeconds(breakMin * 60);
      setCompletedBanner('focus');
    } else {
      // Full cycle (Focus + Break) completed! Show Restart / Exit buttons
      setIsRunning(false);
      setGraceState(null);
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      setPhasePrompt('cycle_done');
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
    setPhasePrompt(null);
    minimizeNotifiedRef.current = false;
    try { localStorage.removeItem(STORAGE_KEY); } catch {}

    setIsRunning(true);
    if (phase === 'focus') {
      pomodoroApi.setFocusStatus(true, selectedSubject, remainingSeconds);
    }
  };

  const handleStartBreak = () => {
    impactMedium();
    const { breakMin } = getCurrentPresetDurations();
    setExpiredNotice(false);
    setCompletedBanner(null);
    setGraceState(null);
    setPhasePrompt(null);
    minimizeNotifiedRef.current = false;
    setPhase('break');
    setTotalSeconds(breakMin * 60);
    setRemainingSeconds(breakMin * 60);
    setIsRunning(true);
  };

  const handleRestartCycle = () => {
    impactMedium();
    const { focus } = getCurrentPresetDurations();
    setExpiredNotice(false);
    setCompletedBanner(null);
    setGraceState(null);
    setPhasePrompt(null);
    minimizeNotifiedRef.current = false;
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    setPhase('focus');
    setTotalSeconds(focus * 60);
    setRemainingSeconds(focus * 60);
    setIsRunning(true);
    pomodoroApi.setFocusStatus(true, selectedSubject, focus * 60);
  };

  const handleStopAndReset = () => {
    impactLight();
    setIsRunning(false);
    setGraceState(null);
    setExpiredNotice(false);
    setCompletedBanner(null);
    setPhasePrompt(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    const { focus } = getCurrentPresetDurations();
    setPhase('focus');
    setTotalSeconds(focus * 60);
    setRemainingSeconds(focus * 60);
    pomodoroApi.setFocusStatus(false, null, 0);
  };

  const { focus: activeFocusMin, breakMin: activeBreakMin } = getCurrentPresetDurations();
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remainingSeconds) / totalSeconds)) : 0;

  // Fixed SVG coordinate system so fullscreen toggling never warps or animates radius/circumference
  const viewBoxSize = 280;
  const center = 140;
  const radius = 116;
  const circumference = 2 * Math.PI * radius;

  // Static Dual-arc 5:1 geometry (Focus = right 300deg, Break = left 60deg ending exactly at 12 o'clock)
  // Always use crisp flat ("butt") linecaps so arcs never cross the 12 o'clock line and the orange/green seam is straight
  const arcLinecap = 'butt';
  const focusArcMax = circumference * (5 / 6);
  const breakArcMax = circumference * (1 / 6);

  const focusRemainingLen = phase === 'focus' ? focusArcMax * (1 - progress) : 0;
  const breakRemainingLen = phase === 'break' ? breakArcMax * (1 - progress) : breakArcMax;

  // Focus shrinks clockwise from 12 o'clock (-90deg)
  const focusStartDeg = -90 + (phase === 'focus' ? 300 * progress : 300);
  // Break stays on the LEFT side (210deg..270deg, i.e. 300deg..360deg from 12 o'clock) and shrinks clockwise toward 12 o'clock
  const breakStartDeg = -90 + 300 + (phase === 'break' ? 60 * progress : 0);

  const accentColor = phase === 'focus' ? '#FF5722' : '#10B981';
  const cardBg = isLight
    ? 'bg-white/85 border-black/[0.06]'
    : 'bg-white/[0.06] border-white/10';

  const isCycleActive = isRunning || Boolean(graceState) || Boolean(phasePrompt);

  return (
    <div
      className={`min-h-full pt-4 px-4 ${
        isDesktop ? 'max-w-4xl mx-auto pt-8 pb-10' : 'max-w-md mx-auto pb-44'
      }`}
    >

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
          layout={!isFullscreen}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
                  strokeLinecap={arcLinecap}
                  strokeDasharray={`${focusRemainingLen} ${circumference}`}
                  style={{
                    transformOrigin: `${center}px ${center}px`,
                    transform: `rotate(${focusStartDeg}deg)`,
                    transition: isRunning && progress > 0
                      ? 'transform 0.98s linear, stroke-dasharray 0.98s linear'
                      : 'none',
                  }}
                />
              )}

              {/* Green Break Arc (stays on left side, shrinks clockwise toward 12 o'clock) */}
              {breakRemainingLen > 0.5 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="12"
                  strokeLinecap={arcLinecap}
                  strokeDasharray={`${breakRemainingLen} ${circumference}`}
                  style={{
                    transformOrigin: `${center}px ${center}px`,
                    transform: `rotate(${breakStartDeg}deg)`,
                    transition: isRunning && progress > 0
                      ? 'transform 0.98s linear, stroke-dasharray 0.98s linear'
                      : 'none',
                  }}
                />
              )}

              {/* Top-center 12 o'clock transition marker line */}
              <line
                x1={center}
                y1={center - radius - 9}
                x2={center}
                y2={center - radius + 9}
                stroke={isLight ? '#1E293B' : '#FFFFFF'}
                strokeWidth="2.5"
                strokeLinecap="butt"
                opacity="0.8"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <AnimatedTimerDigits
                formatted={formatTime(remainingSeconds)}
                className={`${isFullscreen ? (isDesktop ? 'text-6xl' : 'text-5xl') : (isDesktop ? 'text-5xl' : 'text-4xl')} font-black tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              />
            </div>
          </div>

          {/* Controls on Desktop (on mobile it's a floating dock-sized pill button below) */}
          {isDesktop && (
            <div className="flex items-center justify-center gap-3 mt-4">
              {phasePrompt === 'start_break' ? (
                <AppGlassButton
                  key="desk-break"
                  material="tinted"
                  pull={false}
                  onClick={handleStartBreak}
                  className="!h-12 !px-9 rounded-full font-bold text-white flex items-center gap-2.5 transition"
                  style={{ backgroundColor: '#10B981' }}
                >
                  <Play className="!w-5 !h-5 fill-current" />
                  <span>{isRu ? 'Начать отдых' : 'Dam olishni boshlash'}</span>
                </AppGlassButton>
              ) : phasePrompt === 'cycle_done' ? (
                <>
                  <AppGlassButton
                    material="tinted"
                    pull={false}
                    onClick={handleStopAndReset}
                    className={`!h-12 !px-7 rounded-full font-bold border transition ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-700'
                        : 'bg-white/10 border-white/15 text-slate-200'
                    }`}
                  >
                    {isRu ? 'Выйти' : 'Chiqish'}
                  </AppGlassButton>
                  <AppGlassButton
                    material="tinted"
                    pull={false}
                    onClick={handleRestartCycle}
                    className="!h-12 !px-8 rounded-full font-bold text-white transition"
                    style={{ backgroundColor: '#FF5722' }}
                  >
                    {isRu ? 'Заново' : 'Qaytadan'}
                  </AppGlassButton>
                </>
              ) : isRunning ? (
                <AppGlassButton
                  key="desk-stop"
                  material="tinted"
                  pull={false}
                  onClick={() => { impactLight(); requestExitConfirm(); }}
                  className={`!h-12 !px-7 rounded-full font-bold flex items-center gap-2 border transition ${
                    isLight
                      ? 'bg-red-500/10 border-red-500/30 text-red-600 hover:bg-red-500/15'
                      : 'bg-red-500/15 border-red-500/30 text-red-400 hover:bg-red-500/20'
                  }`}
                >
                  <Square className="!w-4 !h-4 fill-current" />
                  <span>{isRu ? 'Сбросить' : "To'xtatish"}</span>
                </AppGlassButton>
              ) : (
                <AppGlassButton
                  key="desk-start"
                  material="tinted"
                  pull={false}
                  onClick={handleStart}
                  className="!h-12 !px-9 rounded-full font-bold text-white flex items-center gap-2.5 transition"
                  style={{ backgroundColor: accentColor }}
                >
                  <Play className="!w-5 !h-5 fill-current" />
                  <span>
                    {graceState
                      ? (isRu ? 'Продолжить' : 'Davom etish')
                      : (isRu ? 'Начать фокус' : 'Fokusni boshlash')}
                  </span>
                </AppGlassButton>
              )}
            </div>
          )}
        </motion.div>

        {/* Right Column (or bottom on mobile): Settings + Stats — hidden when cycle is active */}
        <AnimatePresence>
          {!isCycleActive && (
            <motion.div
              key="pomodoro-side-panel"
              initial={isDesktop ? { opacity: 0, y: 60 } : { opacity: 0, x: -120 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={isDesktop ? { opacity: 0, y: 60 } : { opacity: 0, x: -120 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={`${isDesktop ? 'col-span-5' : ''} space-y-4`}
            >
              {/* Cycle Picker Card (Liquid Glass Date-Reel style drum picker) */}
              <div className={`rounded-3xl border p-4 backdrop-blur-xl ${cardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {isRu ? 'Длительность' : 'Davomiyligi'}
              </span>
            </div>

            <GlassReelPicker
              isLight={isLight}
              onSelectTick={() => impactLight()}
              reels={[
                {
                  id: 'cycle',
                  'aria-label': isRu ? 'Цикл' : 'Tsikl',
                  value: presetId,
                  onChange: (val) => applyPreset(val),
                  options: PRESETS.map((p) => ({
                    value: p.id,
                    label: p.label || (isRu ? p.labelRu : p.labelUz),
                  })),
                },
                ...(presetId === 'custom'
                  ? [
                      {
                        id: 'custom-duration',
                        'aria-label': isRu ? 'Своё время (5:1)' : 'Maxsus vaqt (5:1)',
                        value: String(Math.round(customFocus / 5) * 5),
                        onChange: (val) => {
                          const f = Math.min(120, Math.max(5, Number(val) || 25));
                          setCustomFocus(f);
                          if (phase === 'focus') {
                            setTotalSeconds(f * 60);
                            setRemainingSeconds(f * 60);
                          }
                        },
                        options: Array.from({ length: 24 }, (_, idx) => {
                          const f = (idx + 1) * 5;
                          const b = idx + 1;
                          return { value: String(f), label: `${f} / ${b}` };
                        }),
                      },
                    ]
                  : []),
              ]}
            />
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

      {/* Mobile Floating Dock-Sized Action Button: sits above dock when idle, glides down into dock's spot when active */}
      {!isDesktop && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 w-[92%] max-w-[420px] ${
            isFullscreen ? 'z-[60]' : 'z-40'
          }`}
          style={{
            bottom: 'calc(var(--safe-area-bottom, 0px) + 86px)',
          }}
        >
          <motion.div
            animate={{ y: isCycleActive ? 74 : 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            {phasePrompt === 'start_break' ? (
              <AppGlassButton
                key="mob-break"
                material="tinted"
                pull={false}
                onClick={handleStartBreak}
                className="w-full !h-[58px] rounded-full font-bold text-sm text-white flex items-center justify-center gap-2.5 transition"
                style={{ backgroundColor: '#10B981' }}
              >
                <Play className="!w-5 !h-5 fill-current" />
                <span>{isRu ? 'Начать отдых' : 'Dam olishni boshlash'}</span>
              </AppGlassButton>
            ) : phasePrompt === 'cycle_done' ? (
              <div className="grid grid-cols-2 gap-2.5">
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={handleStopAndReset}
                  className={`!h-[58px] w-full rounded-full font-bold text-sm border transition ${
                    isLight
                      ? 'bg-white border-black/10 text-slate-700'
                      : 'bg-white/10 border-white/15 text-slate-200'
                  }`}
                >
                  {isRu ? 'Выйти' : 'Chiqish'}
                </AppGlassButton>
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={handleRestartCycle}
                  className="!h-[58px] w-full rounded-full font-bold text-sm text-white transition"
                  style={{ backgroundColor: '#FF5722' }}
                >
                  {isRu ? 'Заново' : 'Qaytadan'}
                </AppGlassButton>
              </div>
            ) : isRunning ? (
              <AppGlassButton
                key="mob-stop"
                material="tinted"
                pull={false}
                onClick={() => { impactLight(); requestExitConfirm(); }}
                className={`w-full !h-[58px] rounded-full font-bold text-sm flex items-center justify-center gap-2.5 border transition ${
                  isLight
                    ? 'bg-red-500/15 border-red-500/35 text-red-600'
                    : 'bg-red-500/20 border-red-500/35 text-red-300'
                }`}
              >
                <Square className="!w-4 !h-4 fill-current" />
                <span>{isRu ? 'Сбросить' : "To'xtatish"}</span>
              </AppGlassButton>
            ) : (
              <AppGlassButton
                key="mob-start"
                material="tinted"
                pull={false}
                onClick={handleStart}
                className="w-full !h-[58px] rounded-full font-bold text-sm text-white flex items-center justify-center gap-2.5 transition"
                style={{ backgroundColor: accentColor }}
              >
                <Play className="!w-5 !h-5 fill-current" />
                <span>
                  {graceState
                    ? (isRu ? 'Продолжить' : 'Davom etish')
                    : (isRu ? 'Начать фокус' : 'Fokusni boshlash')}
                </span>
              </AppGlassButton>
            )}
          </motion.div>
        </div>
      )}
      {/* In-app confirmation modal fallback (when Telegram native popup isn't available, e.g. browser / webview) */}
      <AnimatePresence>
        {showStopConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowStopConfirm(false)}
            className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[320px] rounded-[28px] p-5 border shadow-2xl text-center ${
                isLight
                  ? 'bg-white/95 border-black/10 text-slate-900'
                  : 'bg-[#1C1C1E]/95 border-white/10 text-white'
              }`}
            >
              <h3 className="font-extrabold text-base mb-1.5">
                {isRu ? 'Остановить фокус?' : "Fokusni to'xtatish?"}
              </h3>
              <p className={`text-xs leading-relaxed mb-5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isRu
                  ? 'Вы уверены, что хотите выйти? Прогресс текущей сессии не сохранится.'
                  : "Haqiqatan ham to'xtatmoqchimisiz? Joriy sessiya natijasi saqlanmaydi."}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={() => setShowStopConfirm(false)}
                  className={`!h-11 w-full rounded-2xl border font-bold text-xs ${
                    isLight
                      ? 'bg-[#F2F2F7] border-black/5 text-slate-700'
                      : 'bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  {isRu ? 'Отмена' : 'Bekor qilish'}
                </AppGlassButton>
                <AppGlassButton
                  material="tinted"
                  pull={false}
                  onClick={() => {
                    setShowStopConfirm(false);
                    handleStopAndReset();
                  }}
                  className="!h-11 w-full rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs"
                >
                  {isRu ? 'Остановить' : "To'xtatish"}
                </AppGlassButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
