import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, FileCheck2, Timer, User } from 'lucide-react';
import { useHaptic } from '../hooks/useHaptic';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { GlassLens } from './liquid-glass/glass-lens';
import { GlassTabBar } from './liquid-glass/glass-tab-bar';

export default function TabBar({ activeTab, onTabChange }) {
  const { selectionChanged } = useHaptic();
  const { t } = useLanguage();
  const { resolvedTheme, liquidGlass } = useTheme();
  const isDesktop = useIsDesktop();
  const isLight = resolvedTheme === 'light';

  const [dragTabId, setDragTabId] = useState(null);
  const isDraggingRef = useRef(false);
  const dockRef = useRef(null);

  const findTabAtPoint = (clientX, clientY) => {
    const dock = dockRef.current;
    if (!dock) return null;
    const buttons = dock.querySelectorAll('button[data-tab-id]');
    let closestId = null;
    let closestDist = Infinity;
    buttons.forEach((btn) => {
      const r = btn.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        closestId = Number(btn.getAttribute('data-tab-id'));
        closestDist = 0;
      } else if (closestDist > 0) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dist = isDesktop ? Math.abs(clientY - cy) : Math.abs(clientX - cx);
        if (dist < closestDist) {
          closestDist = dist;
          closestId = Number(btn.getAttribute('data-tab-id'));
        }
      }
    });
    return closestId;
  };

  const handleDockPointerDown = (e) => {
    if (!liquidGlass) return;
    isDraggingRef.current = true;
    const hit = findTabAtPoint(e.clientX, e.clientY);
    if (hit !== null) setDragTabId(hit);
  };

  const handleDockPointerMove = (e) => {
    if (!liquidGlass || !isDraggingRef.current) return;
    const hit = findTabAtPoint(e.clientX, e.clientY);
    if (hit !== null && hit !== dragTabId) {
      setDragTabId(hit);
    }
  };

  const handleDockPointerEnd = () => {
    isDraggingRef.current = false;
    setDragTabId(null);
  };

  const handleTabClick = (tabIndex) => {
    isDraggingRef.current = false;
    setDragTabId(null);
    if (activeTab !== tabIndex) {
      if (selectionChanged) selectionChanged();
      onTabChange(tabIndex);
    }
  };

  const tabs = [
    { id: 0, label: t('darslar'), icon: BookOpen },
    { id: 1, label: t('testlar'), icon: FileCheck2 },
    { id: 2, label: t('pomodoro'), icon: Timer },
    { id: 3, label: t('profil'), icon: User },
  ];

  // Official liquidglass.onemorethink.dev GlassTabBar (horizontal on mobile, vertical rail on desktop)
  if (liquidGlass) {
    const tabBarItems = tabs.map((tab) => {
      const Icon = tab.icon;
      return {
        value: String(tab.id),
        label: tab.label,
        icon: (
          <span className="grid place-items-center">
            <Icon className="w-[22px] h-[22px]" strokeWidth={1.9} />
          </span>
        ),
      };
    });

    return (
      <nav
        className={`fixed z-40 ${
          isDesktop ? 'top-1/2 -translate-y-1/2 w-auto' : 'left-1/2 -translate-x-1/2 w-[92%] max-w-[420px]'
        }`}
        style={{
          bottom: isDesktop ? 'auto' : 'calc(var(--safe-area-bottom, 0px) + 12px)',
          left: isDesktop ? 'calc(var(--safe-area-left, 0px) + 14px)' : undefined,
        }}
      >
        <motion.div
          initial={isDesktop ? { x: -120 } : { y: 120 }}
          animate={{ x: 0, y: 0 }}
          exit={isDesktop ? { x: -120 } : { y: 120 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <GlassTabBar
            key={isDesktop ? 'vertical' : 'horizontal'}
            orientation={isDesktop ? 'vertical' : 'horizontal'}
            aria-label="Navigation"
            items={tabBarItems}
            value={String(activeTab)}
            onValueChange={(next) => handleTabClick(Number(next))}
            style={{
              ...(isDesktop ? {} : { width: '100%' }),
              '--tab-bar-accent': isLight ? '#007AFF' : '#3B95FF',
            }}
          />
        </motion.div>
      </nav>
    );
  }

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
      <motion.div
        initial={isDesktop ? { x: -120 } : { y: 120 }}
        animate={{ x: 0, y: 0 }}
        exit={isDesktop ? { x: -120 } : { y: 120 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
      <div
        ref={dockRef}
        role={liquidGlass ? 'radiogroup' : undefined}
        aria-label="Navigation"
        data-glass-host={liquidGlass ? '' : undefined}
        onPointerDown={handleDockPointerDown}
        onPointerMove={handleDockPointerMove}
        onPointerUp={handleDockPointerEnd}
        onPointerCancel={handleDockPointerEnd}
        onPointerLeave={handleDockPointerEnd}
        className={`relative isolate flex items-center ${
          liquidGlass ? '' : 'glass-dock'
        } ${
          isDesktop
            ? 'flex-col rounded-full p-1.5 sm:p-2 gap-1.5 sm:gap-2'
            : 'rounded-full px-1.5 py-1.5 justify-around'
        }`}
        style={
          liquidGlass
            ? isLight
              ? {
                  backgroundColor: 'rgba(255, 255, 255, 0.72)',
                  backdropFilter: 'blur(28px) saturate(190%)',
                  WebkitBackdropFilter: 'blur(28px) saturate(190%)',
                  border: '0px solid transparent',
                  boxShadow:
                    'inset 0 0 0 1px rgba(255, 255, 255, 0.9), 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 28px rgba(0, 0, 0, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
                }
              : {
                  backgroundColor: 'rgba(34, 36, 40, 0.74)',
                  backdropFilter: 'blur(28px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(28px) saturate(180%)',
                  border: '0px solid transparent',
                  boxShadow:
                    'inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 12px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
                }
            : undefined
        }
      >
        {/* Official Liquid Glass WebGL2 Lens — strictly follows liquidglass.onemorethink.dev/docs/tabs */}
        {liquidGlass && (
          <GlassLens
            key={`${resolvedTheme}-${isDesktop ? 'v' : 'h'}`}
            value={String(activeTab)}
            orientation={isDesktop ? 'vertical' : 'horizontal'}
          />
        )}

        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const isUnderFinger = liquidGlass && dragTabId !== null && dragTabId === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              data-tab-id={tab.id}
              type="button"
              role={liquidGlass ? 'radio' : undefined}
              aria-checked={liquidGlass ? isActive : undefined}
              onClick={() => handleTabClick(tab.id)}
              className={`relative flex flex-col items-center justify-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                liquidGlass ? '' : 'transition-transform active:scale-95'
              } ${
                isDesktop
                  ? 'flex-none w-12 h-12 sm:w-14 sm:h-14 p-1 sm:p-1.5 rounded-full'
                  : 'flex-1 py-1.5 px-2 rounded-full'
              } ${
                liquidGlass
                  ? isActive
                    ? isLight
                      ? 'text-[#007AFF] [[data-glass-traveling]_&]:text-[#1C1C1E]'
                      : 'text-[#3B95FF] [[data-glass-traveling]_&]:text-white'
                    : isLight
                      ? 'text-[#1C1C1E]'
                      : 'text-white'
                  : ''
              }`}
              aria-label={tab.label}
            >
              {/* Active Tab Indicator: opaque hex pill so GlassLens (which ignores alpha) reads exact color */}
              {isActive && (
                liquidGlass ? (
                  <span
                    aria-hidden="true"
                    data-glass-highlight=""
                    className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 ${
                      isLight ? 'bg-[#E5E7EB]' : 'bg-[#121316]'
                    }`}
                  />
                ) : (
                  <motion.div
                    layoutId="activeTabIndicator"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className={`absolute inset-0 rounded-full border ${
                      isLight
                        ? 'bg-[#E5E7EB]/85 border-white/80 shadow-[0_2px_10px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
                        : 'bg-white/[0.14] border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                    }`}
                  />
                )
              )}

              <div className={`relative z-20 ${
                liquidGlass
                  ? isUnderFinger
                    ? isLight ? 'text-[#007AFF]' : 'text-[#3B95FF]'
                    : dragTabId !== null
                      ? isLight ? 'text-[#1C1C1E]' : 'text-white'
                      : ''
                  : `transition-colors duration-200 ${
                      isActive ? 'text-[#007AFF]' : isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
                    }`
              }`}>
                <Icon className="w-5 h-5" strokeWidth={2} />
              </div>

              <span
                className={`relative z-20 text-[10px] font-semibold mt-0.5 leading-[12px] text-center ${
                  liquidGlass
                    ? isUnderFinger
                      ? isLight ? 'text-[#007AFF]' : 'text-[#3B95FF]'
                      : dragTabId !== null
                        ? isLight ? 'text-[#1C1C1E]' : 'text-white'
                        : ''
                    : `transition-colors duration-200 ${
                        isActive
                          ? isLight ? 'text-[#1C1C1E]' : 'text-white'
                          : isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
                      }`
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
      </motion.div>
    </nav>
  );
}
