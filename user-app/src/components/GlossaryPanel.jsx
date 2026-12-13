import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, BookOpen, Clock, Lock } from 'lucide-react';
import { formatTime } from '../utils/formatters';
import { useHaptic } from '../hooks/useHaptic';
import { useLanguage } from '../context/LanguageContext';

export default function GlossaryPanel({
  isOpen,
  onClose,
  terms = [],
  maxWatchedSeconds = 0,
  isEnded = false,
  activeTermKey = null,
  onSeekToTimestamp,
  onBlockedTimestamp
}) {
  const { impactLight, impactMedium } = useHaptic();
  const { lang } = useLanguage();
  const itemRefs = useRef(new Map());

  useEffect(() => {
    if (!isOpen || !activeTermKey) return;
    const el = itemRefs.current.get(activeTermKey);
    if (el && typeof el.scrollIntoView === 'function') {
      const timer = setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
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
      onClose();
    } else {
      impactMedium();
      if (onBlockedTimestamp) {
        onBlockedTimestamp(ts);
      }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex justify-end select-none">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Side Drawer Panel */}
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
            className="relative z-10 w-full max-w-sm h-full bg-[#060D1F] border-l border-[#1E3A8A]/50 shadow-[0_0_40px_rgba(2,8,28,0.85)] flex flex-col justify-between pt-[calc(env(safe-area-inset-top,16px)+12px)] pb-[calc(env(safe-area-inset-bottom,16px)+16px)]"
          >
            {/* Header */}
            <div className="px-5 py-3 border-b border-[#1E3A8A]/40 bg-[#08122B]/80 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0F2352] border border-[#2563EB]/45 flex items-center justify-center text-blue-300">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm leading-tight">
                    {lang === 'ru' ? 'Термины урока' : 'Dars terminlari'}
                  </h3>
                  <span className="text-[11px] text-blue-200/70">
                    {terms.length > 0
                      ? (lang === 'ru'
                        ? `Открыто: ${unlockedCount} из ${terms.length}`
                        : `Ochilgan: ${unlockedCount} / ${terms.length}`)
                      : (lang === 'ru' ? 'Словарь' : "Lug'at")}
                  </span>
                </div>
              </div>

              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#0F2352]/90 border border-[#1E3A8A]/60 flex items-center justify-center text-blue-200 hover:bg-[#17306B] hover:text-white active:scale-95 transition-all"
                title={lang === 'ru' ? 'Закрыть' : 'Yopish'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Terms List Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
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
                      className={`p-3.5 rounded-2xl border transition-all duration-300 ${
                        hasTimestamp ? 'cursor-pointer active:scale-[0.98]' : ''
                      } ${
                        isActiveTerm
                          ? 'bg-[#10244E] border-[#3B82F6] ring-2 ring-[#3B82F6]/35 shadow-[0_0_24px_rgba(37,99,235,0.28)]'
                          : isAccessible
                            ? 'bg-[#0B1733] border-[#1E3A8A]/55 hover:border-[#3B82F6]/65'
                            : 'bg-[#081024] border-[#1E3A8A]/25 opacity-80'
                      }`}
                    >
                      {isAccessible ? (
                        <>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-white font-bold text-xs tracking-wide">
                              {item.term || item.title}
                            </span>

                            {hasTimestamp && (
                              <div className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border bg-[#172D61] border-[#3B82F6]/45 text-blue-200 font-bold shrink-0">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{formatTime(ts)}</span>
                              </div>
                            )}
                          </div>

                          <p className="text-[11px] text-blue-100/75 leading-relaxed">
                            {item.definition || item.description || (
                              lang === 'ru'
                                ? 'Подробное объяснение термина дано в видеоуроке.'
                                : 'Ushbu termin bo‘yicha qo‘shimcha izoh video darsda berilgan.'
                            )}
                          </p>
                        </>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-lg bg-[#172D61]/80 border border-[#2563EB]/35 flex items-center justify-center shrink-0">
                              <Lock className="w-3 h-3 text-blue-300" />
                            </div>
                            <span className="text-[11px] font-medium text-blue-200/65 truncate">
                              {lang === 'ru'
                                ? `Термин откроется на ${formatTime(ts)}`
                                : `Termin ${formatTime(ts)} da ochiladi`}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#0F2352] border border-[#1E3A8A]/45 text-blue-200/70 shrink-0">
                            {formatTime(ts)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                /* Honest Empty State */
                <div className="h-full flex flex-col items-center justify-center text-center p-6 my-auto">
                  <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-3 text-[#8E8E93]">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <h4 className="text-white font-bold text-xs mb-1">
                    {lang === 'ru' ? 'Словарь пока пуст' : 'Lug‘at hozircha bo‘sh'}
                  </h4>
                  <p className="text-[11px] text-[#8E8E93] max-w-[200px] leading-relaxed">
                    {lang === 'ru'
                      ? 'Словарь терминов для этого урока ещё не добавлен.'
                      : 'Ushbu dars uchun terminlar lug‘ati hali kiritilmagan.'}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Swipe Hint */}
            <div className="px-5 pt-3 border-t border-[#1E3A8A]/35 text-center">
              <span className="text-[10px] text-blue-300/60">
                {lang === 'ru'
                  ? 'Смахните вправо, чтобы закрыть'
                  : 'Yopish uchun o‘ng tomonga suring (swipe)'}
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
