import React from 'react';
import { motion } from 'framer-motion';
import { BookOpen, FileCheck2, Trophy, User } from 'lucide-react';
import { useHaptic } from '../hooks/useHaptic';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { GlassLens } from './liquid-glass/glass-lens';

export default function TabBar({ activeTab, onTabChange }) {
  const { selectionChanged } = useHaptic();
  const { t } = useLanguage();
  const { resolvedTheme, liquidGlass } = useTheme();
  const isDesktop = useIsDesktop();
  const isLight = resolvedTheme === 'light';

  const handleTabClick = (tabIndex) => {
    if (activeTab !== tabIndex) {
      if (selectionChanged) selectionChanged();
      onTabChange(tabIndex);
    }
  };

  const tabs = [
    { id: 0, label: t('darslar'), icon: BookOpen },
    { id: 1, label: t('testlar'), icon: FileCheck2 },
    { id: 2, label: t('reyting'), icon: Trophy },
    { id: 3, label: t('profil'), icon: User },
  ];

  return (
    <nav 
      className={`fixed z-40 transition-all duration-200 ${
        isDesktop
          ? 'top-1/2 -translate-y-1/2 w-auto'
          : 'left-1/2 -translate-x-1/2 w-[92%] max-w-[420px]'
      }`}
      style={{
        bottom: isDesktop ? 'auto' : 'calc(var(--safe-area-bottom, 0px) + 12px)',
        top: isDesktop ? '50%' : 'auto',
        transform: isDesktop ? 'translateY(-50%)' : 'translateX(-50%)',
        left: isDesktop ? 'calc(var(--safe-area-left, 0px) + 14px)' : '50%'
      }}
    >
      <div
        role={liquidGlass ? 'radiogroup' : undefined}
        aria-label="Navigation"
        data-glass-host={liquidGlass ? '' : undefined}
        className={`isolate flex items-center relative backdrop-blur-2xl ${
          liquidGlass
            ? isLight
              ? 'bg-[#E9EBF0]/82 border border-black/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.12)]'
              : 'bg-[#18181B]/82 border border-white/12 shadow-[0_10px_32px_rgba(0,0,0,0.6)]'
            : 'glass-dock'
        } ${
          isDesktop
            ? `flex-col rounded-full p-1.5 sm:p-2 gap-1.5 sm:gap-2 shadow-2xl`
            : 'rounded-full px-2 py-1.5 justify-around'
        }`}
      >
        {/* Official Liquid Glass WebGL2 Lens (horizontal on mobile bottom dock, vertical on desktop/landscape side dock) */}
        {liquidGlass && (
          <GlassLens
            value={String(activeTab)}
            orientation={isDesktop ? 'vertical' : 'horizontal'}
          />
        )}

        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              role={liquidGlass ? 'radio' : undefined}
              aria-checked={liquidGlass ? isActive : undefined}
              onClick={() => handleTabClick(tab.id)}
              className={`relative flex flex-col items-center justify-center cursor-pointer select-none transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                isDesktop
                  ? 'flex-none w-12 h-12 sm:w-14 sm:h-14 p-1 sm:p-1.5 rounded-full'
                  : 'flex-1 py-1.5 px-2 rounded-full'
              }`}
              aria-label={tab.label}
            >
              {/* Active Tab Indicator: Liquid Glass highlight or classic framer-motion pill */}
              {isActive && (
                liquidGlass ? (
                  <span
                    aria-hidden="true"
                    data-glass-highlight=""
                    className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 border ${
                      isLight
                        ? 'bg-white border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.10)]'
                        : 'bg-white/20 border-white/15 shadow-[0_2px_10px_rgba(0,0,0,0.3)]'
                    }`}
                  />
                ) : (
                  <motion.div
                    layoutId="activeTabIndicator"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className={`absolute inset-0 rounded-full border ${
                      isLight
                        ? 'bg-[#007AFF]/15 border-[#007AFF]/25 shadow-[0_2px_10px_rgba(0,122,255,0.14)]'
                        : 'bg-white/12 border-white/10'
                    }`}
                  />
                )
              )}

              <div className={`relative z-20 transition-colors duration-200 ${
                isActive ? 'text-[#007AFF]' : isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
              }`}>
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
              </div>

              <span
                className={`relative z-20 text-[10px] font-semibold mt-0.5 leading-tight transition-colors duration-200 ${
                  isActive
                    ? isLight ? 'text-[#1C1C1E]' : 'text-white'
                    : isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
