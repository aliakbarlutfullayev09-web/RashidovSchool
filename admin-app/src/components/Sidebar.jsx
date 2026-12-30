import React, { useState, useRef, useEffect } from 'react';
import {
  ClipboardList,
  Ticket,
  School,
  Headphones,
  PanelLeft,
  PanelLeftOpen,
  Settings,
  EyeOff,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import KontentBookIcon from './icons/KontentBookIcon';
import XodimlarCapIcon from './icons/XodimlarCapIcon';
import OquvchilarUsersIcon from './icons/OquvchilarUsersIcon';
import AnimatedSidebarIcon from './icons/AnimatedSidebarIcon';
import { AnimatedSunIcon, AnimatedMoonIcon } from './icons/ThemeIcons';
import GlassTabs from './liquid-glass/glass-tabs';

const ROLE_LABELS = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  teacher: 'O‘qituvchi',
};

export default function Sidebar({
  user,
  activeSection,
  onSectionChange,
  isDockHidden = false,
  onToggleDock,
}) {
  const isSuperAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const { isLight, setTheme, toggleTheme } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [iconPlayKeys, setIconPlayKeys] = useState({});
  const popoverRef = useRef(null);
  const settingsBtnRef = useRef(null);

  const isCollapsed = Boolean(isDockHidden);

  const triggerIconPlay = (id) => {
    setIconPlayKeys((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  const handleNavClick = (id) => {
    triggerIconPlay(id);
    onSectionChange(id);
  };

  const handleSettingsToggle = () => {
    triggerIconPlay('settings');
    setSettingsOpen((prev) => !prev);
  };

  const handleThemeSelect = (next) => {
    triggerIconPlay(next === 'light' ? 'theme_sun' : 'theme_moon');
    setTheme(next);
  };

  const handleMobileThemeToggle = () => {
    triggerIconPlay(isLight ? 'theme_moon' : 'theme_sun');
    toggleTheme();
  };

  const primaryItems = [
    { id: 'content', label: 'Kontent', icon: KontentBookIcon, isLottie: true, roles: ['superadmin', 'admin', 'teacher'] },
    { id: 'tests', label: 'Testlar', icon: ClipboardList, roles: ['superadmin', 'admin', 'teacher'] },
    { id: 'promo', label: 'Promokod', icon: Ticket, roles: ['superadmin', 'admin', 'teacher'], condition: user?.permissions?.can_promo },
    { id: 'users', label: 'O‘quvchilar', icon: OquvchilarUsersIcon, isLottie: true, roles: ['superadmin', 'admin', 'teacher'], condition: user?.permissions?.can_gift },
    { id: 'groups', label: 'Guruhlar', icon: School, roles: ['superadmin', 'admin', 'teacher'] },
  ];

  const managementItems = [
    { id: 'staff', label: 'Xodimlar', icon: XodimlarCapIcon, isLottie: true, roles: ['superadmin', 'admin'] },
    { id: 'support', label: 'Aloqa', icon: Headphones, roles: ['superadmin', 'admin'] },
  ];

  const filterByRole = (items) =>
    items.filter(
      (item) =>
        item.roles.includes(user?.role) &&
        (isSuperAdmin || item.condition === undefined || item.condition)
    );

  const visiblePrimary = filterByRole(primaryItems);
  const visibleManagement = filterByRole(managementItems);
  const visibleItems = [...visiblePrimary, ...visibleManagement];

  const displayName = user?.full_name || 'Admin';
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || 'Admin';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'A';

  useEffect(() => {
    if (!settingsOpen) return;
    const handleClickOutside = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        settingsBtnRef.current &&
        !settingsBtnRef.current.contains(e.target)
      ) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

  // Persistent single DOM button per item so icons NEVER unmount or shift during collapse/expand
  const renderDesktopItem = (item) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    const playKey = iconPlayKeys[item.id] || 0;

    return (
      <div key={item.id} className="relative group">
        <button
          type="button"
          onClick={() => handleNavClick(item.id)}
          aria-label={item.label}
          aria-current={isActive ? 'page' : undefined}
          className={`gemini-nav-btn ${isActive ? 'is-active' : ''} w-full h-10 rounded-full flex items-center transition-colors duration-200 cursor-pointer text-left`}
        >
          {/* Stationary 40x40 icon anchor (centered in 64px rail with 12px padding) */}
          <span className="w-10 h-10 flex items-center justify-center shrink-0">
            {item.isLottie ? (
              <Icon
                className="w-[21px] h-[21px]"
                playKey={playKey}
                interactive={false}
                monochrome={!isActive}
              />
            ) : (
              <AnimatedSidebarIcon
                id={item.id}
                Icon={Icon}
                playKey={playKey}
                isActive={isActive}
                className="w-[21px] h-[21px]"
              />
            )}
          </span>

          {/* Smoothly fading label (padding lives inside so collapsed pill is an exact 40x40 circle) */}
          <span className="gs-label">
            <span className="block pr-3.5 text-[13.5px] font-medium">
              {item.label}
            </span>
          </span>
        </button>

        {/* Tooltip only active when collapsed */}
        {isCollapsed && (
          <span className="gemini-tooltip pointer-events-none invisible group-hover:visible group-focus-within:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-[opacity,transform] duration-150 z-50">
            {item.label}
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      {/* ── DESKTOP & TABLET LANDSCAPE SIDEBAR (Gemini Style with Fluid Collapse) ── */}
      <aside
        className={`gemini-sidebar ${isCollapsed ? 'is-collapsed w-[64px]' : 'w-[260px]'} hidden md:flex flex-col h-screen sticky top-0 z-30 shrink-0 select-none overflow-visible`}
      >
        {/* Top Brand Header — logo stays pinned at left: 12px */}
        <div className="relative h-[68px] px-3 flex items-center shrink-0">
          <div className="flex items-center min-w-0 flex-1">
            {/* Stationary 40x40 logo / expand toggle */}
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={isCollapsed ? onToggleDock : undefined}
                data-testid={isCollapsed ? 'restore-dock-btn' : undefined}
                aria-label={isCollapsed ? 'Yon panelni ochish' : 'Rashidov Studio'}
                tabIndex={isCollapsed ? 0 : -1}
                className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors duration-200 ${
                  isCollapsed
                    ? 'cursor-pointer hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30'
                    : 'cursor-default'
                }`}
              >
                <img
                  src="/rashidov-logo.jpg"
                  alt="Rashidov Studio"
                  className={`w-7 h-7 rounded-full object-cover ring-1 ring-white/10 transition-opacity duration-150 ${
                    isCollapsed ? 'group-hover:opacity-0 group-focus-within:opacity-0' : ''
                  }`}
                />
                {isCollapsed && (
                  <span className="gemini-sidebar-toggle absolute inset-0 rounded-full flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-[opacity,transform] duration-150">
                    <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </span>
                )}
              </button>

              {isCollapsed && (
                <span className="gemini-tooltip pointer-events-none invisible group-hover:visible group-focus-within:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                  Yon panelni ochish
                </span>
              )}
            </div>

            {/* Brand name smoothly fades away */}
            <span className="gs-label">
              <span className="block pl-2 text-[15px] font-semibold tracking-[-0.01em]">
                Rashidov Studio
              </span>
            </span>
          </div>

          {/* Collapse button on the right smoothly fades & shrinks out */}
          {onToggleDock && (
            <div
              className={`absolute right-3 top-1/2 -translate-y-1/2 group transition-[opacity,transform] duration-200 ${
                isCollapsed
                  ? 'opacity-0 scale-75 pointer-events-none'
                  : 'opacity-100 scale-100 delay-100'
              }`}
            >
              <button
                type="button"
                onClick={onToggleDock}
                data-testid="hide-dock-desktop-btn"
                aria-label="Yon panelni yopish"
                tabIndex={isCollapsed ? -1 : 0}
                className="gemini-sidebar-toggle w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer"
              >
                <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-1/2 -translate-x-1/2 top-[calc(100%+8px)] px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50">
                Yig‘ish
              </span>
            </div>
          )}
        </div>

        {/* Navigation Items — icons pinned at left: 12px (center 32px) */}
        <nav
          className={`flex-1 px-3 py-1 space-y-1 no-scrollbar ${
            isCollapsed ? 'overflow-visible' : 'overflow-y-auto overflow-x-hidden'
          }`}
        >
          {visiblePrimary.map(renderDesktopItem)}

          {visibleManagement.length > 0 && (
            <>
              {/* Fixed-height separator row so Xodimlar & Aloqa NEVER jump vertically */}
              <div className="relative h-8 mt-2 flex items-center">
                <span
                  className={`gemini-section-label text-[11px] font-medium px-3 whitespace-nowrap overflow-hidden transition-opacity duration-200 ${
                    isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100 delay-75'
                  }`}
                >
                  Boshqaruv
                </span>
                <span
                  className={`gemini-divider absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 w-5 h-px transition-opacity duration-250 ${
                    isCollapsed ? 'opacity-100 delay-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
              </div>
              {visibleManagement.map(renderDesktopItem)}
            </>
          )}
        </nav>

        {/* Bottom Profile & Settings Footer — Avatar pinned, Settings glides up-left in an arc */}
        <div className="relative h-[108px] shrink-0 overflow-visible">
          {/* Settings / Theme Popover */}
          {settingsOpen && (
            <div
              ref={popoverRef}
              className={`gemini-popover absolute rounded-[20px] p-2.5 z-50 w-56 ${
                isCollapsed
                  ? 'left-[calc(100%+12px)] bottom-4'
                  : 'left-3 right-3 w-auto bottom-[62px]'
              }`}
            >
              <div className="px-2 pt-1 pb-2 border-b border-white/[0.08] mb-2">
                <p className="text-[13px] font-medium truncate">{displayName}</p>
                <p className="gemini-section-label text-[11px]">{roleLabel}</p>
              </div>
              <div className="gemini-section-label text-[11px] font-medium px-2 pb-1.5">
                Mavzu
              </div>
              <GlassTabs
                aria-label="Mavzu"
                size="sm"
                fullWidth
                surface="hybrid"
                highlightClassName="bg-black/[0.08] dark:bg-white/[0.18]"
                value={isLight ? 'light' : 'dark'}
                onValueChange={handleThemeSelect}
                options={[
                  {
                    value: 'light',
                    label: 'Yorug‘',
                    icon: (
                      <AnimatedSunIcon
                        playKey={iconPlayKeys.theme_sun || 0}
                        isActive={isLight}
                        className="w-3.5 h-3.5"
                      />
                    ),
                    'data-testid': 'theme-light-btn',
                  },
                  {
                    value: 'dark',
                    label: 'Tungi',
                    icon: (
                      <AnimatedMoonIcon
                        playKey={iconPlayKeys.theme_moon || 0}
                        isActive={!isLight}
                        className="w-3.5 h-3.5"
                      />
                    ),
                    'data-testid': 'theme-dark-btn',
                  },
                ]}
              />
            </div>
          )}

          {/* Settings Gear — anchored at bottom-left, rises up slightly and glides left on collapse */}
          <div className="gs-settings-x absolute left-4 bottom-5 z-10 pointer-events-none">
            <div className="gs-settings-y relative group pointer-events-auto">
              <button
                ref={settingsBtnRef}
                type="button"
                onClick={handleSettingsToggle}
                aria-label="Sozlamalar"
                aria-expanded={settingsOpen}
                className={`gemini-nav-btn ${settingsOpen ? 'is-active' : ''} w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer`}
                title={isCollapsed ? undefined : 'Sozlamalar'}
              >
                <AnimatedSidebarIcon
                  id="settings"
                  Icon={Settings}
                  playKey={iconPlayKeys.settings || 0}
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.75}
                />
              </button>
              {isCollapsed && !settingsOpen && (
                <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                  Sozlamalar
                </span>
              )}
            </div>
          </div>

          {/* Stationary Avatar pinned at left: 16px, bottom: 20px (center x = 32px) */}
          <div className="absolute left-4 bottom-5 flex items-center max-w-[186px]">
            <div className="relative group shrink-0">
              <div className="gemini-avatar w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold">
                {initial}
              </div>
              {isCollapsed && (
                <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                  {displayName} · {roleLabel}
                </span>
              )}
            </div>

            {/* User Name & Role smoothly fade away */}
            <div className="gs-label">
              <div className="pl-2.5 leading-tight">
                <p className="text-[13px] font-medium truncate">{displayName}</p>
                <p className="gemini-section-label text-[11px] truncate">{roleLabel}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── MOBILE & TABLET PORTRAIT FLOATING BOTTOM DOCK ── */}
      {isDockHidden ? (
        <button
          type="button"
          onClick={onToggleDock}
          className="md:hidden fixed bottom-[calc(var(--safe-area-bottom,0px)+16px)] left-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full glass-dock text-white text-xs font-bold hover:border-blue-500/40 active:scale-95 transition-all cursor-pointer"
          title="Dokni ko'rsatish"
        >
          <PanelLeftOpen className="w-4 h-4 text-[#007AFF]" />
          <span>Menyu</span>
        </button>
      ) : (
        <nav className="md:hidden fixed bottom-[calc(var(--safe-area-bottom,0px)+12px)] left-1/2 -translate-x-1/2 w-[96%] max-w-[580px] z-40 select-none">
          <div className="glass-dock rounded-full px-1.5 py-1.5 flex items-center justify-between gap-0.5 overflow-x-auto no-scrollbar">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const playKey = iconPlayKeys[item.id] || 0;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex flex-col items-center justify-center flex-1 min-w-[44px] py-1.5 px-1 rounded-full cursor-pointer transition-all active:scale-95 whitespace-nowrap ${
                    isActive ? 'text-[#007AFF]' : 'text-[#8E8E93] hover:text-white'
                  }`}
                >
                  <div className={`p-1 rounded-full transition-colors ${isActive ? 'bg-[#007AFF]/15' : ''}`}>
                    {item.isLottie ? (
                      <Icon
                        className="w-[20px] h-[20px]"
                        playKey={playKey}
                        interactive={false}
                        monochrome={!isActive}
                      />
                    ) : (
                      <AnimatedSidebarIcon
                        id={item.id}
                        Icon={Icon}
                        playKey={playKey}
                        isActive={isActive}
                        className="w-[20px] h-[20px]"
                      />
                    )}
                  </div>
                  <span className={`text-[9.5px] font-semibold mt-0.5 leading-tight ${isActive ? 'text-[#007AFF]' : 'text-[#8E8E93]'}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}

            <div className="w-px h-7 bg-white/10 shrink-0 mx-0.5" />

            <button
              type="button"
              onClick={handleMobileThemeToggle}
              data-testid="theme-mobile-toggle-btn"
              className="flex flex-col items-center justify-center shrink-0 min-w-[38px] py-1.5 px-1 rounded-full cursor-pointer transition-all active:scale-95 text-[#8E8E93] hover:text-white whitespace-nowrap"
              title={isLight ? 'Tungi rejim' : 'Yorug‘ rejim'}
            >
              <div className="p-1 rounded-full">
                {isLight ? (
                  <AnimatedMoonIcon playKey={iconPlayKeys.theme_moon || 0} isActive className="w-[18px] h-[18px]" />
                ) : (
                  <AnimatedSunIcon playKey={iconPlayKeys.theme_sun || 0} isActive className="w-[18px] h-[18px]" />
                )}
              </div>
              <span className="text-[9.5px] font-semibold mt-0.5 leading-tight">
                {isLight ? 'Tungi' : 'Yorug‘'}
              </span>
            </button>

            {onToggleDock && (
              <button
                type="button"
                onClick={onToggleDock}
                data-testid="hide-dock-mobile-btn"
                className="flex flex-col items-center justify-center shrink-0 min-w-[38px] py-1.5 px-1 rounded-full cursor-pointer transition-all active:scale-95 text-[#8E8E93] hover:text-white whitespace-nowrap"
                title="Dokni yashirish"
              >
                <div className="p-1 rounded-full">
                  <EyeOff className="w-[18px] h-[18px]" />
                </div>
                <span className="text-[9.5px] font-semibold mt-0.5 leading-tight">Yashir</span>
              </button>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
