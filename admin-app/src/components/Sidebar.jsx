import React from 'react';
import { 
  BookOpen, ClipboardList, Ticket, Users, UsersRound, GraduationCap, Headphones,
  Sun, Moon, PanelLeftClose, PanelLeftOpen, EyeOff
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function Sidebar({ user, activeSection, onSectionChange, isDockHidden = false, onToggleDock }) {
  const isSuperAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const { isLight, setTheme, toggleTheme } = useTheme();

  const navItems = [
    { id: 'content', label: 'Kontent', icon: BookOpen, roles: ['superadmin', 'admin', 'teacher'] },
    { id: 'tests', label: 'Testlar', icon: ClipboardList, roles: ['superadmin', 'admin', 'teacher'] },
    { id: 'promo', label: 'Promokod', icon: Ticket, roles: ['superadmin', 'admin', 'teacher'], condition: user?.permissions?.can_promo },
    { id: 'users', label: 'O‘quvchilar', icon: Users, roles: ['superadmin', 'admin', 'teacher'], condition: user?.permissions?.can_gift },
    { id: 'groups', label: 'Guruhlar', icon: UsersRound, roles: ['superadmin', 'admin', 'teacher'] },
    { id: 'staff', label: 'Xodimlar', icon: GraduationCap, roles: ['superadmin', 'admin'] },
    { id: 'support', label: 'Aloqa', icon: Headphones, roles: ['superadmin', 'admin'] },
  ];

  const visibleItems = navItems.filter(item => 
    item.roles.includes(user?.role) && (isSuperAdmin || item.condition === undefined || item.condition)
  );

  if (isDockHidden) {
    return (
      <button
        type="button"
        onClick={onToggleDock}
        data-testid="restore-dock-btn"
        className="fixed bottom-[calc(var(--safe-area-bottom,0px)+16px)] left-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full glass-dock text-white text-xs font-bold hover:border-blue-500/40 active:scale-95 transition-all cursor-pointer"
        title="Dokni ko'rsatish"
      >
        <PanelLeftOpen className="w-4 h-4 text-[#007AFF]" />
        <span>Menyu</span>
      </button>
    );
  }

  return (
    <>
      {/* ── DESKTOP & TABLET LANDSCAPE SIDEBAR ── */}
      <aside className="hidden md:flex w-64 bg-[#121214] border-r border-white/[0.06] flex-col h-screen sticky top-0 z-30 select-none">
        
        {/* Brand Header */}
        <div className="p-5 border-b border-white/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden border border-white/10 shadow-md shadow-blue-900/25 shrink-0 bg-[#0d1f5a]">
              <img
                src="/rashidov-logo.jpg"
                alt="Rashidov Studio"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-white font-extrabold text-sm leading-tight tracking-wide truncate">
                Rashidov Studio
              </h1>
              <span className="text-[11px] text-[#8E8E93] font-medium">Boshqaruv paneli</span>
            </div>
          </div>
          {onToggleDock && (
            <button
              type="button"
              onClick={onToggleDock}
              data-testid="hide-dock-desktop-btn"
              className="w-8 h-8 rounded-xl bg-[#1C1C1E] hover:bg-[#2C2C2E] border border-white/10 text-[#8E8E93] hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              title="Dokni yashirish"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {visibleItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl font-bold text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#007AFF] text-white shadow-lg shadow-blue-500/25'
                    : 'text-[#8E8E93] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={isActive ? 2.5 : 2} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Theme Switcher */}
        <div className="p-4 border-t border-white/[0.06] bg-[#161618]">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#1C1C1E] border border-white/10">
            <button
              type="button"
              onClick={() => setTheme('light')}
              data-testid="theme-light-btn"
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isLight
                  ? 'bg-[#007AFF] text-white shadow-sm'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Yorug‘</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              data-testid="theme-dark-btn"
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                !isLight
                  ? 'bg-[#007AFF] text-white shadow-sm'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Tungi</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── MOBILE & TABLET PORTRAIT FLOATING BOTTOM DOCK ── */}
      <nav className="md:hidden fixed bottom-[calc(var(--safe-area-bottom,0px)+12px)] left-1/2 -translate-x-1/2 w-[96%] max-w-[580px] z-40 select-none">
        <div className="glass-dock rounded-full px-1.5 py-1.5 flex items-center justify-between gap-0.5 overflow-x-auto no-scrollbar">
          {visibleItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className={`flex flex-col items-center justify-center flex-1 min-w-[44px] py-1.5 px-1 rounded-full cursor-pointer transition-all active:scale-95 whitespace-nowrap ${
                  isActive ? 'text-[#007AFF]' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                <div className={`p-1 rounded-full transition-colors ${isActive ? 'bg-[#007AFF]/15' : ''}`}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.5 : 2} />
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
    </>
  );
}
