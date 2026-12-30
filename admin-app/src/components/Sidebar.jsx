import React, { useState, useRef, useEffect } from 'react';
import {
  ClipboardList,
  Ticket,
  School,
  Headphones,
  Sun,
  Moon,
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

  const isCollapsed = Boolean(isDockHidden);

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

  const renderDesktopItem = (item) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    const playKey = iconPlayKeys[item.id] || 0;

    if (isCollapsed) {
      return (
        <div key={item.id} className="relative group flex justify-center">
          <button
            type="button"
            onClick={() => handleNavClick(item.id)}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
            className={`gemini-nav-btn ${isActive ? 'is-active' : ''} w-10 h-10 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer`}
          >
            {item.isLottie ? (
              <Icon
                className="w-[22px] h-[22px]"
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
          </button>
          <span className="gemini-tooltip pointer-events-none invisible group-hover:visible group-focus-within:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-[opacity,transform] duration-150 z-50">
            {item.label}
          </span>
        </div>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavClick(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`gemini-nav-btn ${isActive ? 'is-active' : ''} w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13.5px] font-medium transition-colors duration-150 cursor-pointer text-left`}
      >
        {item.isLottie ? (
          <Icon
            className="w-[21px] h-[21px] flex-shrink-0"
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
            className="w-[21px] h-[21px] flex-shrink-0"
          />
        )}
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <>
      {/* ── DESKTOP & TABLET LANDSCAPE SIDEBAR (Gemini Style) ── */}
      <aside
        className={`gemini-sidebar ${isCollapsed ? 'is-collapsed w-[64px]' : 'w-[260px]'} hidden md:flex flex-col h-screen sticky top-0 z-30 shrink-0 select-none transition-[width,background-color] duration-200 ease-out`}
      >
        {/* Brand Header / Collapse-Expand Control */}
        <div
          className={`flex items-center shrink-0 ${
            isCollapsed ? 'justify-center pt-4 pb-3 px-2' : 'justify-between gap-2 px-4 pt-4 pb-3'
          }`}
        >
          {isCollapsed ? (
            <div className="relative group flex justify-center">
              <button
                type="button"
                onClick={onToggleDock}
                data-testid="restore-dock-btn"
                aria-label="Yon panelni ochish"
                className="relative w-10 h-10 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <img
                  src="/rashidov-logo.jpg"
                  alt="Rashidov Studio"
                  className="w-7 h-7 rounded-full object-cover transition-opacity duration-150 group-hover:opacity-0 group-focus-within:opacity-0"
                />
                <span className="gemini-sidebar-toggle absolute inset-0 rounded-full flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-all duration-150">
                  <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </span>
              </button>
              <span className="gemini-tooltip pointer-events-none invisible group-hover:visible group-focus-within:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                Yon panelni ochish
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/rashidov-logo.jpg"
                  alt="Rashidov Studio"
                  className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-white/10"
                />
                <span className="text-[15px] font-semibold tracking-[-0.01em] truncate">
                  Rashidov Studio
                </span>
              </div>
              {onToggleDock && (
                <div className="relative group shrink-0">
                  <button
                    type="button"
                    onClick={onToggleDock}
                    data-testid="hide-dock-desktop-btn"
                    aria-label="Yon panelni yopish"
                    className="gemini-sidebar-toggle w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer"
                  >
                    <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-1/2 -translate-x-1/2 top-[calc(100%+8px)] px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50">
                    Yig‘ish
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Navigation Items */}
        <nav
          className={`flex-1 ${
            isCollapsed
              ? 'px-2 py-2 flex flex-col items-center gap-1.5 overflow-visible'
              : 'px-2.5 py-1.5 space-y-0.5 overflow-y-auto no-scrollbar'
          }`}
        >
          {visiblePrimary.map(renderDesktopItem)}

          {visibleManagement.length > 0 && (
            <>
              {isCollapsed ? (
                <div className="gemini-divider w-5 h-px my-1.5" />
              ) : (
                <div className="gemini-section-label text-[11px] font-medium px-3.5 pt-5 pb-1.5">
                  Boshqaruv
                </div>
              )}
              {visibleManagement.map(renderDesktopItem)}
            </>
          )}
        </nav>

        {/* Bottom Profile & Settings Footer */}
        <div
          className={`relative shrink-0 ${
            isCollapsed ? 'py-4 px-2 flex flex-col items-center gap-3' : 'px-3 py-3'
          }`}
        >
          {/* Settings / Theme Popover */}
          {settingsOpen && (
            <div
              ref={popoverRef}
              className={`gemini-popover absolute rounded-2xl p-2.5 z-50 w-56 ${
                isCollapsed ? 'left-[calc(100%+12px)] bottom-3' : 'left-3 right-3 w-auto bottom-[calc(100%+6px)]'
              }`}
            >
              <div className="px-2 pt-1 pb-2 border-b border-white/[0.08] mb-2">
                <p className="text-[13px] font-medium truncate">{displayName}</p>
                <p className="gemini-section-label text-[11px]">{roleLabel}</p>
              </div>
              <div className="gemini-section-label text-[11px] font-medium px-2 pb-1.5">
                Mavzu
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full gemini-theme-track">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  data-testid="theme-light-btn"
                  className={`gemini-theme-btn ${isLight ? 'is-active' : ''} flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Yorug‘</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  data-testid="theme-dark-btn"
                  className={`gemini-theme-btn ${!isLight ? 'is-active' : ''} flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Tungi</span>
                </button>
              </div>
            </div>
          )}

          {isCollapsed ? (
            <>
              <div className="relative group flex justify-center">
                <button
                  ref={settingsBtnRef}
                  type="button"
                  onClick={handleSettingsToggle}
                  aria-label="Sozlamalar"
                  aria-expanded={settingsOpen}
                  className={`gemini-nav-btn ${settingsOpen ? 'is-active' : ''} w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer`}
                >
                  <AnimatedSidebarIcon
                    id="settings"
                    Icon={Settings}
                    playKey={iconPlayKeys.settings || 0}
                    className="w-[18px] h-[18px]"
                    strokeWidth={1.75}
                  />
                </button>
                {!settingsOpen && (
                  <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                    Sozlamalar
                  </span>
                )}
              </div>

              <div className="relative group flex justify-center">
                <div className="gemini-avatar w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold">
                  {initial}
                </div>
                <span className="gemini-tooltip pointer-events-none invisible group-hover:visible absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150 z-50">
                  {displayName} · {roleLabel}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1 py-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="gemini-avatar w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0">
                  {initial}
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-medium truncate">{displayName}</p>
                  <p className="gemini-section-label text-[11px] truncate">{roleLabel}</p>
                </div>
              </div>
              <button
                ref={settingsBtnRef}
                type="button"
                onClick={handleSettingsToggle}
                aria-label="Sozlamalar"
                aria-expanded={settingsOpen}
                className={`gemini-nav-btn ${settingsOpen ? 'is-active' : ''} w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer`}
                title="Sozlamalar"
              >
                <AnimatedSidebarIcon
                  id="settings"
                  Icon={Settings}
                  playKey={iconPlayKeys.settings || 0}
                  className="w-[17px] h-[17px]"
                  strokeWidth={1.75}
                />
              </button>
            </div>
          )}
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
              onClick={toggleTheme}
              data-testid="theme-mobile-toggle-btn"
              className="flex flex-col items-center justify-center shrink-0 min-w-[38px] py-1.5 px-1 rounded-full cursor-pointer transition-all active:scale-95 text-[#8E8E93] hover:text-white whitespace-nowrap"
              title={isLight ? 'Tungi rejim' : 'Yorug‘ rejim'}
            >
              <div className="p-1 rounded-full">
                {isLight ? <Moon className="w-[18px] h-[18px]" /> : <Sun className="w-[18px] h-[18px]" />}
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
