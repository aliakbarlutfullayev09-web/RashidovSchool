import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, BookOpen, Clock, Lock } from 'lucide-react';
import { formatTime } from '../utils/formatters';
import { useHaptic } from '../hooks/useHaptic';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

/**
 * Gemini-style Terms panel used beside the video (split-screen in landscape/desktop)
 * or as a slide-over drawer. Automatically follows the active app theme (light/dark).
 */
export default function GlossaryPanel({
  isOpen,
  onClose,
  terms = [],
  maxWatchedSeconds = 0,
  isEnded = false,
  activeTermKey = null,
  onSeekToTimestamp,
  onBlockedTimestamp,
  inline = false,
}) {
  const { impactLight, impactMedium } = useHaptic();
  const { lang } = useLanguage();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const itemRefs = useRef(new Map());

  useEffect(() => {
    if (!isOpen || !activeTermKey) return;
    const el = itemRefs.current.get(activeTermKey);
    if (el && typeof el.scrollIntoView === 'function') {
      const timer = setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeTermKey]);

  const parseTimestamp = (item) => {
    const raw = item?.timestamp ?? item?.time_sec ?? item?.seconds;
    if (raw === undefined || raw === null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const unlockedCount = terms.filter((item) => {
    const ts = parseTimestamp(item);
    return isEnded || ts === null || ts <= maxWatchedSeconds;
  }).length;

  const handleTermClick = (term) => {
    const ts = parseTimestamp(term);
    if (ts === null) return;
    impactLight();

    if (isEnded || ts <= maxWatchedSeconds) {
      if (onSeekToTimestamp) {
        onSeekToTimestamp(ts);
      }
      if (!inline) onClose();
    } else {
      impactMedium();
      if (onBlockedTimestamp) {
        onBlockedTimestamp(ts);
      }
    }
  };

  const panelBody = (
    <>
      {/* Header (Gemini-style clean title bar with X close button) */}
      <div
        className={`px-5 pb-3 pt-4 flex items-center justify-between shrink-0 border-b ${
          isLight ? 'border-black/[0.07]' : 'border-white/[0.08]'
        }`}
        style={{
          paddingTop: inline ? 'max(calc(var(--safe-area-top, 0px) + 12px), 16px)' : undefined,
        }}
      >
        <div className="min-w-0 pr-2">
          <h3 className={`font-bold text-[17px] leading-tight truncate ${
            isLight ? 'text-[#1C1C1E]' : 'text-white'
          }`}>
            {lang === 'ru' ? 'Термины урока' : 'Dars terminlari'}
          </h3>
          <span className={`text-[11px] font-medium ${
            isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
          }`}>
            {terms.length > 0
              ? (lang === 'ru'
                ? `Открыто: ${unlockedCount} из ${terms.length}`
                : `Ochilgan: ${unlockedCount} / ${terms.length}`)
              : (lang === 'ru' ? 'Словарь' : "Lug'at")}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-colors cursor-pointer ${
            isLight
              ? 'text-[#1C1C1E] hover:bg-black/[0.06]'
              : 'text-white/90 hover:bg-white/[0.1]'
          }`}
          title={lang === 'ru' ? 'Закрыть' : 'Yopish'}
          aria-label={lang === 'ru' ? 'Закрыть' : 'Yopish'}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Clean Gemini-style rounded term cards */}
      <div
        className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2.5 no-scrollbar"
        style={{
          paddingBottom: inline ? 'max(calc(var(--safe-area-bottom, 0px) + 16px), 20px)' : undefined,
        }}
      >
        {terms && terms.length > 0 ? (
          terms.map((item, idx) => {
            const itemKey = item?._key ?? item?.id ?? `term-${idx}`;
            const ts = parseTimestamp(item);
            const hasTimestamp = ts !== null;
            const isAccessible = isEnded || !hasTimestamp || ts <= maxWatchedSeconds;
            const isActiveTerm = Boolean(activeTermKey && itemKey === activeTermKey && isAccessible);

            return (
              <div
                key={itemKey}
                ref={(el) => {
                  if (el) itemRefs.current.set(itemKey, el);
                  else itemRefs.current.delete(itemKey);
                }}
                onClick={() => hasTimestamp && handleTermClick(item)}
                className={`p-3.5 rounded-[18px] border transition-all duration-200 ${
                  hasTimestamp ? 'cursor-pointer active:scale-[0.985]' : ''
                } ${
                  isActiveTerm
                    ? isLight
                      ? 'bg-[#007AFF]/[0.07] border-[#007AFF]/50 ring-1 ring-[#007AFF]/20'
                      : 'bg-[#007AFF]/[0.16] border-[#3B95FF]/60 ring-1 ring-[#3B95FF]/25'
                    : isAccessible
                      ? isLight
                        ? 'bg-white border-black/[0.1] hover:bg-[#F5F5F8] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        : 'bg-white/[0.05] border-white/[0.1] hover:bg-white/[0.08]'
                      : isLight
                        ? 'bg-[#F5F5F7] border-black/[0.06] opacity-80'
                        : 'bg-white/[0.025] border-white/[0.06] opacity-75'
                }`}
              >
                {isAccessible ? (
                  <>
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className={`font-semibold text-[13px] leading-snug ${
                        isLight ? 'text-[#1C1C1E]' : 'text-white'
                      }`}>
                        {item.term || item.title}
                      </span>

                      {hasTimestamp && (
                        <span className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                          isActiveTerm
                            ? 'bg-[#007AFF] text-white'
                            : isLight
                              ? 'bg-black/[0.06] text-[#3A3A3C]'
                              : 'bg-white/[0.1] text-white/80'
                        }`}>
                          <Clock className="w-2.5 h-2.5" />
                          <span>{formatTime(ts)}</span>
                        </span>
                      )}
                    </div>

                    <p className={`text-[12px] leading-relaxed ${
                      isLight ? 'text-[#52525B]' : 'text-[#A1A1AA]'
                    }`}>
                      {item.definition || item.description || (
                        lang === 'ru'
                          ? 'Подробное объяснение термина дано в видеоуроке.'
                          : 'Ushbu termin bo‘yicha qo‘shimcha izoh video darsda berilgan.'
                      )}
                    </p>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isLight ? 'bg-black/[0.06] text-[#6E6E73]' : 'bg-white/[0.08] text-[#A1A1AA]'
                      }`}>
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                      <span className={`text-[12px] font-medium truncate ${
                        isLight ? 'text-[#6E6E73]' : 'text-[#A1A1AA]'
                      }`}>
                        {lang === 'ru'
                          ? `Откроется на ${formatTime(ts)}`
                          : `${formatTime(ts)} da ochiladi`}
                      </span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                      isLight ? 'bg-black/[0.05] text-[#6E6E73]' : 'bg-white/[0.07] text-[#A1A1AA]'
                    }`}>
                      {formatTime(ts)}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 my-auto">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${
              isLight ? 'bg-black/[0.05] text-[#6E6E73]' : 'bg-white/[0.06] text-[#8E8E93]'
            }`}>
              <BookOpen className="w-5 h-5" />
            </div>
            <h4 className={`font-bold text-xs mb-1 ${isLight ? 'text-[#1C1C1E]' : 'text-white'}`}>
              {lang === 'ru' ? 'Словарь пока пуст' : 'Lug‘at hozircha bo‘sh'}
            </h4>
            <p className={`text-[11px] max-w-[210px] leading-relaxed ${
              isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
            }`}>
              {lang === 'ru'
                ? 'Словарь терминов для этого урока ещё не добавлен.'
                : 'Ushbu dars uchun terminlar lug‘ati hali kiritilmagan.'}
            </p>
          </div>
        )}
      </div>
    </>
  );

  // Split-screen inline mode (YouTube/Gemini right-side panel beside the shrunk video)
  if (inline) {
    return (
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            key="inline-glossary-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'clamp(280px, 34vw, 400px)', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className={`relative z-40 h-full shrink-0 overflow-hidden flex flex-col border-l shadow-2xl ${
              isLight
                ? 'bg-white text-[#1C1C1E] border-black/[0.08]'
                : 'bg-[#1C1C1E] text-white border-white/[0.08]'
            }`}
          >
            <div className="w-full h-full min-w-[280px] flex flex-col">
              {panelBody}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex justify-end select-none">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            drag="x"
            dragConstraints={{ left: 0, right: 300 }}
            dragElastic={0.1}
            onDragEnd={(_, info) => {
              if (info.offset.x > 80 || info.velocity.x > 300) {
                onClose();
              }
            }}
            className={`relative z-10 w-full max-w-sm h-full flex flex-col border-l shadow-2xl pt-[calc(env(safe-area-inset-top,16px)+8px)] pb-[calc(env(safe-area-inset-bottom,16px)+12px)] ${
              isLight
                ? 'bg-white text-[#1C1C1E] border-black/[0.08]'
                : 'bg-[#1C1C1E] text-white border-white/[0.08]'
            }`}
          >
            {panelBody}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
