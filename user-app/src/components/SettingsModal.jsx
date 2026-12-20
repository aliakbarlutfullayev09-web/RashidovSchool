import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Moon, Sun, Monitor, Volume2, VolumeX, 
  Smartphone, Bell, BellOff, Check, Settings, X, Sparkles 
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useHaptic } from '../hooks/useHaptic';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { Switch as RealLiquidGlassSwitch } from './liquid-glass/controls/Switch';
import { GlassButton } from './liquid-glass/glass-button';
import { sweepPage, sweepFrom } from './liquid-glass/glass-sweep';

const SettingsActionButton = ({ useLiquidGlass, active, onClick, className, children }) => {
  if (useLiquidGlass) {
    return (
      <GlassButton
        pull
        material={active ? 'tinted' : 'clear'}
        onClick={onClick}
        className={className}
      >
        {children}
      </GlassButton>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {children}
    </button>
  );
};

const SettingsToggle = ({ checked, onToggle, isLight, ariaLabel, useLiquidGlass = true }) => {
  if (useLiquidGlass) {
    return (
      <div
        className="shrink-0 overflow-visible"
        style={{ '--glass-surface': isLight ? '#ffffff' : '#1c1c1e' }}
        aria-label={ariaLabel}
      >
        <RealLiquidGlassSwitch
          checked={checked}
          onChange={(next) => {
            if (next !== checked) onToggle();
          }}
          label=""
          theme={isLight ? 'light' : 'dark'}
          color="#34C759"
          size="md"
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      className={`w-12 h-7 rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
        checked ? 'bg-[#34C759]' : isLight ? 'bg-gray-300' : 'bg-[#3A3A3C]'
      }`}
    >
      <div className={`w-6 h-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`} />
    </button>
  );
};

// Authentic SVG Flag of Uzbekistan
const UzbekFlag = ({ className = "w-6 h-4" }) => (
  <svg className={`${className} rounded-[3px] shadow-sm shrink-0`} viewBox="0 0 640 480">
    <path fill="#0099b5" d="M0 0h640v160H0z"/>
    <path fill="#ce1126" d="M0 155h640v10H0z"/>
    <path fill="#ffffff" d="M0 160h640v160H0z"/>
    <path fill="#ce1126" d="M0 315h640v10H0z"/>
    <path fill="#1eb53a" d="M0 320h640v160H0z"/>
    <circle cx="80" cy="80" r="50" fill="#ffffff"/>
    <circle cx="95" cy="80" r="42" fill="#0099b5"/>
    <g fill="#ffffff">
      <circle cx="150" cy="45" r="7"/>
      <circle cx="175" cy="45" r="7"/>
      <circle cx="200" cy="45" r="7"/>
      <circle cx="150" cy="80" r="7"/>
      <circle cx="175" cy="80" r="7"/>
      <circle cx="200" cy="80" r="7"/>
      <circle cx="125" cy="80" r="7"/>
      <circle cx="150" cy="115" r="7"/>
      <circle cx="175" cy="115" r="7"/>
      <circle cx="200" cy="115" r="7"/>
      <circle cx="125" cy="115" r="7"/>
      <circle cx="100" cy="115" r="7"/>
    </g>
  </svg>
);

// Authentic SVG Flag of Russia
const RussianFlag = ({ className = "w-6 h-4" }) => (
  <svg className={`${className} rounded-[3px] shadow-sm shrink-0`} viewBox="0 0 640 480">
    <path fill="#ffffff" d="M0 0h640v160H0z"/>
    <path fill="#0039a6" d="M0 160h640v160H0z"/>
    <path fill="#d52b1e" d="M0 320h640v160H0z"/>
  </svg>
);

export default function SettingsModal({ isOpen, onClose, inlineDesktop = false }) {
  const { lang, setLang, t } = useLanguage();
  const { theme, setTheme, resolvedTheme, liquidGlass, setLiquidGlass } = useTheme();
  const { selectionChanged, impactLight, impactMedium, testFeedback } = useHaptic();
  const isDesktop = useIsDesktop();

  const isLight = resolvedTheme === 'light';

  // Audio / Sound state
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem('rb_sound') !== 'false';
  });

  // Haptic / Vibration state
  const [hapticEnabled, setHapticEnabled] = useState(() => {
    return localStorage.getItem('rb_haptic') !== 'false';
  });

  // Ref for the Liquid Glass toggle so sweepPage radiates outward from its center
  const liquidGlassToggleRef = useRef(null);
  const isSweepingRef = useRef(false);
  const sweepLockTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (sweepLockTimerRef.current) clearTimeout(sweepLockTimerRef.current);
    };
  }, []);

  // Push notifications state
  const [pushEnabled, setPushEnabled] = useState(() => {
    return localStorage.getItem('rb_push_notifications') !== 'false';
  });

  // Native Telegram WebApp BackButton integration
  useEffect(() => {
    if (!isOpen) return;

    // Sync document.title for Telegram native header
    const prevTitle = document.title;
    document.title = t('sozlamalar');

    const tg = window.Telegram?.WebApp;
    if (tg?.BackButton) {
      const handleTelegramBack = () => {
        onClose();
      };
      
      try {
        tg.BackButton.show();
        tg.BackButton.onClick(handleTelegramBack);
      } catch (e) {
        console.warn('Telegram BackButton attach error in SettingsModal:', e);
      }

      return () => {
        document.title = prevTitle;
        try {
          tg.BackButton.offClick(handleTelegramBack);
          tg.BackButton.hide();
        } catch {}
      };
    }

    return () => {
      document.title = prevTitle;
    };
  }, [isOpen, onClose, t]);

  // Keyboard Escape listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Theme switch handler
  const handleThemeChange = (newTheme) => {
    if (newTheme !== theme) {
      selectionChanged();
      setTheme(newTheme);
    }
  };

  // Language switch handler
  const handleLangChange = (newLang) => {
    if (newLang !== lang) {
      selectionChanged();
      setLang(newLang);
    }
  };

  // Sound toggle handler
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('rb_sound', String(next));
    if (next) {
      setTimeout(() => {
        testFeedback();
      }, 50);
    } else {
      impactLight();
    }
  };

  // Haptic toggle handler
  const toggleHaptic = () => {
    const next = !hapticEnabled;
    setHapticEnabled(next);
    localStorage.setItem('rb_haptic', String(next));
    if (next) {
      setTimeout(() => {
        impactMedium();
      }, 50);
    }
  };

  // Push notification toggle handler
  const togglePush = () => {
    impactLight();
    const next = !pushEnabled;
    setPushEnabled(next);
    localStorage.setItem('rb_push_notifications', String(next));
  };

  const modalContent = (
    <motion.div
      initial={isDesktop && inlineDesktop ? { opacity: 0 } : { opacity: 0, scale: 0.98, x: isDesktop ? 15 : 0 }}
      animate={isDesktop && inlineDesktop ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0 }}
      exit={isDesktop && inlineDesktop ? { opacity: 0 } : { opacity: 0, scale: 0.98, x: isDesktop ? 15 : 0 }}
      transition={{ duration: 0.18 }}
      className={`${
        isDesktop && inlineDesktop
          ? 'w-full rounded-[32px] border shadow-lg overflow-hidden flex flex-col select-none'
          : isDesktop
          ? 'fixed z-10 flex flex-col select-none pointer-events-auto right-10 top-1/2 -translate-y-1/2 w-[420px] max-w-[420px] h-[min(720px,calc(100vh-60px))] rounded-[32px] border shadow-2xl overflow-hidden'
          : 'fixed inset-0 z-10 flex flex-col select-none pointer-events-auto'
      } ${
        isLight
          ? 'bg-[#F2F2F7] text-gray-900 border-black/10'
          : 'bg-[#121214] text-white border-white/10'
      }`}
    >
          {/* Header with centered title between Telegram's back and menu controls */}
          <div 
            className={`relative px-4 pb-3 flex items-center justify-center border-b ${
              isLight ? 'border-black/5 bg-white/80' : 'border-white/5 bg-[#121214]/80'
            } backdrop-blur-xl shrink-0`}
            style={{
              paddingTop: isDesktop ? '16px' : 'max(calc(var(--safe-area-top, 0px) + 6px), 12px)'
            }}
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 font-bold shrink-0">
                <Settings className="w-4 h-4 text-blue-400" />
              </div>
              <h3 className="font-extrabold text-base leading-tight text-center">
                {t('sozlamalar')}
              </h3>
            </div>

            {/* Close Button (Desktop and Mobile Web browsers) */}
            {(isDesktop || (typeof window !== 'undefined' && !window.Telegram?.WebApp?.initData)) && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t('yopish')}
                className={`absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isLight
                    ? 'bg-black/5 hover:bg-black/10 text-gray-700'
                    : 'bg-white/10 hover:bg-white/20 text-white/80 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

        {/* Scrollable Compact Settings Body (unified page scroll when inlineDesktop) */}
        <div 
          className={isDesktop && inlineDesktop ? 'p-4 space-y-4' : 'flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar'}
          style={{
            paddingBottom: isDesktop && inlineDesktop ? '20px' : 'max(calc(var(--safe-area-bottom, 0px) + 24px), 32px)'
          }}
        >

          {/* ── SECTION 1: THEME SELECTION (Dark / Light / System) ── */}
          <div>
            <span className={`text-xs font-bold uppercase tracking-wider mb-2 block px-1 ${
              isLight ? 'text-gray-500' : 'text-[#8E8E93]'
            }`}>
              {t('mavzu_sarlavha')}
            </span>

            <div className="grid grid-cols-3 gap-2">
              {/* Dark Theme (Default) */}
              <SettingsActionButton
                useLiquidGlass={liquidGlass}
                active={theme === 'dark'}
                onClick={() => handleThemeChange('dark')}
                className={`!h-auto w-full !p-0 rounded-2xl border transition-all relative [&_svg]:!size-5 ${
                  theme === 'dark'
                    ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-lg shadow-blue-500/25'
                    : isLight
                      ? 'bg-white border-black/5 text-gray-700 hover:border-black/15'
                      : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className="relative w-full py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-center">
                  <Moon className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">{t('mavzu_qorongu')}</span>
                  {theme === 'dark' && (
                    <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-white shadow" />
                  )}
                </div>
              </SettingsActionButton>

              {/* Light Theme */}
              <SettingsActionButton
                useLiquidGlass={liquidGlass}
                active={theme === 'light'}
                onClick={() => handleThemeChange('light')}
                className={`!h-auto w-full !p-0 rounded-2xl border transition-all relative [&_svg]:!size-5 ${
                  theme === 'light'
                    ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-lg shadow-blue-500/25'
                    : isLight
                      ? 'bg-white border-black/5 text-gray-700 hover:border-black/15'
                      : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className="relative w-full py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-center">
                  <Sun className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">{t('mavzu_yorug')}</span>
                  {theme === 'light' && (
                    <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-white shadow" />
                  )}
                </div>
              </SettingsActionButton>

              {/* System Theme */}
              <SettingsActionButton
                useLiquidGlass={liquidGlass}
                active={theme === 'system'}
                onClick={() => handleThemeChange('system')}
                className={`!h-auto w-full !p-0 rounded-2xl border transition-all relative [&_svg]:!size-5 ${
                  theme === 'system'
                    ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-lg shadow-blue-500/25'
                    : isLight
                      ? 'bg-white border-black/5 text-gray-700 hover:border-black/15'
                      : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className="relative w-full py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-center">
                  <Monitor className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">{t('mavzu_tizim')}</span>
                  {theme === 'system' && (
                    <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-white shadow" />
                  )}
                </div>
              </SettingsActionButton>
            </div>
          </div>

          {/* ── SECTION 2: LANGUAGE (Uzbek / Russian with Real SVG Flags) ── */}
          <div>
            <span className={`text-xs font-bold uppercase tracking-wider mb-2 block px-1 ${
              isLight ? 'text-gray-500' : 'text-[#8E8E93]'
            }`}>
              {t('til_sarlavha')}
            </span>

            <div className="grid grid-cols-2 gap-2">
              {/* Uzbek (Default) */}
              <SettingsActionButton
                useLiquidGlass={liquidGlass}
                active={lang === 'uz'}
                onClick={() => handleLangChange('uz')}
                className={`!h-auto w-full !p-3 rounded-2xl border flex items-center !justify-between transition-all ${
                  lang === 'uz'
                    ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-lg shadow-blue-500/20'
                    : isLight
                      ? 'bg-white border-black/5 text-gray-800 hover:border-black/15'
                      : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <UzbekFlag className="!w-6 !h-4 shrink-0" />
                  <span className="text-xs font-bold">O'zbekcha</span>
                </div>
                {lang === 'uz' && <Check className="!w-4 !h-4 text-white shrink-0" />}
              </SettingsActionButton>

              {/* Russian */}
              <SettingsActionButton
                useLiquidGlass={liquidGlass}
                active={lang === 'ru'}
                onClick={() => handleLangChange('ru')}
                className={`!h-auto w-full !p-3 rounded-2xl border flex items-center !justify-between transition-all ${
                  lang === 'ru'
                    ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-lg shadow-blue-500/20'
                    : isLight
                      ? 'bg-white border-black/5 text-gray-800 hover:border-black/15'
                      : 'bg-[#1C1C1E] border-white/5 text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <RussianFlag className="!w-6 !h-4 shrink-0" />
                  <span className="text-xs font-bold">Русский</span>
                </div>
                {lang === 'ru' && <Check className="!w-4 !h-4 text-white shrink-0" />}
              </SettingsActionButton>
            </div>
          </div>

          {/* ── SECTION 3: SOUND & VIBRATION ── */}
          <div>
            <span className={`text-xs font-bold uppercase tracking-wider mb-2 block px-1 ${
              isLight ? 'text-gray-500' : 'text-[#8E8E93]'
            }`}>
              {t('ovoz_sarlavha')} & {t('vibratsiya_sarlavha')}
            </span>

            <div className={`rounded-2xl border overflow-visible divide-y ${
              isLight 
                ? 'bg-white border-black/5 divide-black/5' 
                : 'bg-[#1C1C1E] border-white/5 divide-white/5 shadow-md'
            }`}>
              {/* Sound FX Toggle */}
              <div className="p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    soundEnabled 
                      ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' 
                      : isLight ? 'bg-black/5 text-gray-400' : 'bg-white/5 text-white/40'
                  }`}>
                    {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                  </div>
                  <span className="text-xs font-bold">{t('ovoz_sarlavha')}</span>
                </div>

                <SettingsToggle
                  checked={soundEnabled}
                  onToggle={toggleSound}
                  isLight={isLight}
                  useLiquidGlass={liquidGlass}
                  ariaLabel={t('ovoz_sarlavha')}
                />
              </div>

              {/* Vibration Toggle */}
              <div className="p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    hapticEnabled 
                      ? 'bg-blue-500/20 text-blue-500 border border-blue-500/30' 
                      : isLight ? 'bg-black/5 text-gray-400' : 'bg-white/5 text-white/40'
                  }`}>
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold">{t('vibratsiya_sarlavha')}</span>
                </div>

                <SettingsToggle
                  checked={hapticEnabled}
                  onToggle={toggleHaptic}
                  isLight={isLight}
                  useLiquidGlass={liquidGlass}
                  ariaLabel={t('vibratsiya_sarlavha')}
                />
              </div>
            </div>
          </div>

          {/* ── SECTION 4: PUSH NOTIFICATIONS ── */}
          <div>
            <span className={`text-xs font-bold uppercase tracking-wider mb-2 block px-1 ${
              isLight ? 'text-gray-500' : 'text-[#8E8E93]'
            }`}>
              {t('push_sarlavha')}
            </span>

            <div className={`rounded-2xl border p-3.5 flex items-center justify-between ${
              isLight ? 'bg-white border-black/5' : 'bg-[#1C1C1E] border-white/5 shadow-md'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  pushEnabled 
                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' 
                    : isLight ? 'bg-black/5 text-gray-400' : 'bg-white/5 text-white/40'
                }`}>
                  {pushEnabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                </div>
                <span className="text-xs font-bold">{t('push_sarlavha')}</span>
              </div>

              <SettingsToggle
                checked={pushEnabled}
                onToggle={togglePush}
                isLight={isLight}
                useLiquidGlass={liquidGlass}
                ariaLabel={t('push_sarlavha')}
              />
            </div>
          </div>

          {/* ── SECTION 5: LIQUID GLASS TOGGLE ── */}
          <div>
            <span className={`text-xs font-bold uppercase tracking-wider mb-2 block px-1 ${
              isLight ? 'text-gray-500' : 'text-[#8E8E93]'
            }`}>
              Liquid Glass
            </span>

            <div className={`rounded-2xl border p-3.5 flex items-center justify-between ${
              isLight ? 'bg-white border-black/5' : 'bg-[#1C1C1E] border-white/5 shadow-md'
            }`}>
              <div className="flex items-center gap-3 min-w-0 pr-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  liquidGlass
                    ? 'bg-cyan-500/20 text-cyan-500 border border-cyan-500/30'
                    : isLight ? 'bg-black/5 text-gray-400' : 'bg-white/5 text-white/40'
                }`}>
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold block leading-tight">Liquid Glass</span>
                  <span className={`text-[10px] block leading-tight mt-0.5 truncate ${
                    isLight ? 'text-gray-500' : 'text-[#8E8E93]'
                  }`}>
                    {lang === 'ru'
                      ? (liquidGlass ? 'Эффект жидкого стекла включён' : 'Включён классический дизайн')
                      : (liquidGlass ? 'Suyuq shisha effekti yoqilgan' : 'Klassik dizayn yoqilgan')}
                  </span>
                </div>
              </div>

              <div ref={liquidGlassToggleRef} className="shrink-0">
                <SettingsToggle
                  checked={liquidGlass}
                  onToggle={() => {
                    if (isSweepingRef.current) return;
                    impactLight();
                    const next = !liquidGlass;
                    const el = liquidGlassToggleRef.current;
                    if (el) {
                      try {
                        isSweepingRef.current = true;
                        const started = sweepPage({
                          ...sweepFrom(el, 'center'),
                          under: null,
                          work: Promise.resolve(),
                          colors: next
                            ? ['#007AFF', '#38BDF8', '#60A5FA']
                            : ['#8E8E93', '#CBD5E1', '#64748B'],
                          change: () => setLiquidGlass(next),
                        });
                        if (started) {
                          if (sweepLockTimerRef.current) clearTimeout(sweepLockTimerRef.current);
                          sweepLockTimerRef.current = setTimeout(() => {
                            isSweepingRef.current = false;
                          }, 1200);
                          return;
                        }
                        isSweepingRef.current = false;
                      } catch {
                        isSweepingRef.current = false;
                      }
                    }
                    setLiquidGlass(next);
                  }}
                  isLight={isLight}
                  useLiquidGlass={liquidGlass}
                  ariaLabel="Liquid Glass"
                />
              </div>
            </div>
          </div>

        </div>
      </motion.div>
  );

  if (isDesktop && inlineDesktop) {
    return modalContent;
  }

  return (
    <AnimatePresence>
      <div className={`fixed inset-0 z-[120] ${isDesktop ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        {isDesktop && (
          <div 
            onClick={onClose} 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity" 
          />
        )}
        {modalContent}
      </div>
    </AnimatePresence>
  );
}
