import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useHaptic } from '../hooks/useHaptic';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { GlassTabBar } from './liquid-glass/glass-tab-bar';
import TgsIcon from './TgsIcon';
import tabDarslar from '../assets/stickers/tab_darslar.json';
import tabTestlar from '../assets/stickers/tab_testlar.json';
import tabPomodoro from '../assets/stickers/tab_pomodoro.json';
import tabProfil from '../assets/stickers/tab_profil.json';

const TAB_ICONS = [tabDarslar, tabTestlar, tabPomodoro, tabProfil];
const TAP_SEGMENTS = [0, 32];

export default function TabBar({ activeTab, onTabChange }) {
  const { selectionChanged } = useHaptic();
  const { t } = useLanguage();
  const { resolvedTheme } = useTheme();
  const isDesktop = useIsDesktop();
  const isLight = resolvedTheme === 'light';
  const [tapCounts, setTapCounts] = useState([0, 0, 0, 0]);
  const navRef = useRef(null);
  const prevTabRef = useRef(activeTab);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const lastTapRef = useRef({ idx: -1, at: 0 });
  const timersRef = useRef({});

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((id) => clearTimeout(id));
      timersRef.current = {};
    };
  }, []);

  const triggerTap = (tabIndex, delayMs = 0) => {
    const now = performance.now();
    if (lastTapRef.current.idx === tabIndex && now - lastTapRef.current.at < 150) {
      return;
    }
    lastTapRef.current = { idx: tabIndex, at: now };

    const fire = () => {
      setTapCounts((prev) => {
        const next = [...prev];
        next[tabIndex] = (next[tabIndex] || 0) + 1;
        return next;
      });
    };

    if (timersRef.current[tabIndex]) clearTimeout(timersRef.current[tabIndex]);
    if (delayMs > 0) {
      timersRef.current[tabIndex] = setTimeout(fire, delayMs);
    } else {
      fire();
    }
  };

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      triggerTap(activeTab, 160);
    }
  }, [activeTab]);

  const handleTabClick = (tabIndex) => {
    if (activeTab !== tabIndex) {
      if (selectionChanged) selectionChanged();
      onTabChange(tabIndex);
    }
  };

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const onPointerUp = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const btn = e.target?.closest?.('[role="tab"]');
      if (!btn) return;
      const tabsEl = Array.from(nav.querySelectorAll('[role="tab"]'));
      const idx = tabsEl.indexOf(btn);
      if (idx < 0) return;
      // Trigger directly on native capture pointerup (cannot be blocked by GlassTabBar)
      triggerTap(idx, idx === activeTabRef.current ? 0 : 160);
    };
    nav.addEventListener('pointerup', onPointerUp, true);
    return () => nav.removeEventListener('pointerup', onPointerUp, true);
  }, []);

  const tabs = [
    { id: 0, label: t('darslar'), sticker: TAB_ICONS[0] },
    { id: 1, label: t('testlar'), sticker: TAB_ICONS[1] },
    { id: 2, label: t('pomodoro'), sticker: TAB_ICONS[2] },
    { id: 3, label: t('profil'), sticker: TAB_ICONS[3] },
  ];

  const activeColor = isLight ? '#0055B3' : '#7AC0FF';
  const inactiveColor = isLight ? '#1C1C1E' : '#FFFFFF';

  const tabBarItems = tabs.map((tab) => {
    const isActive = activeTab === tab.id;
    return {
      value: String(tab.id),
      label: tab.label,
      icon: (
        <span className="grid place-items-center w-full h-full overflow-visible">
          <TgsIcon
            animationData={tab.sticker}
            color={isActive ? activeColor : inactiveColor}
            className="w-[26px] h-[26px]"
            autoplay={false}
            loop={false}
            restFrame={30}
            playTrigger={tapCounts[tab.id]}
            segments={TAP_SEGMENTS}
          />
        </span>
      ),
    };
  });

  return (
    <nav
      ref={navRef}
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
          key={`${isDesktop ? 'vertical' : 'horizontal'}-${resolvedTheme}`}
          orientation={isDesktop ? 'vertical' : 'horizontal'}
          surface="liquid"
          lens="liquid"
          tint={isLight ? 0.88 : 0.9}
          blur={18}
          optics={
            isLight
              ? {
                  tintColor: '#F5F5F7',
                  borderColor: '#000000',
                  borderAlpha: 0.08,
                  borderWidth: 1,
                  light: 0.35,
                  rim: 0.35,
                  bevel: 0.35,
                  fresnel: 0.16,
                  inner: 0.1,
                  mirror: 0.12,
                  shadow: 0.3,
                  pointerLight: false,
                }
              : {
                  tintColor: '#25262A',
                  borderColor: '#FFFFFF',
                  borderAlpha: 0.14,
                  borderWidth: 1,
                  light: 0.14,
                  rim: 0.14,
                  bevel: 0.18,
                  fresnel: 0.06,
                  inner: 0.05,
                  mirror: 0.05,
                  shadow: 0.2,
                  pointerLight: false,
                }
          }
          pillClassName={
            isLight
              ? 'bg-black/[0.075]'
              : 'bg-black/[0.34]'
          }
          aria-label="Navigation"
          items={tabBarItems}
          value={String(activeTab)}
          onValueChange={(next) => handleTabClick(Number(next))}
          style={{
            ...(isDesktop ? {} : { width: '100%' }),
            color: inactiveColor,
            '--tab-bar-accent': activeColor,
          }}
        />
      </motion.div>
    </nav>
  );
}
