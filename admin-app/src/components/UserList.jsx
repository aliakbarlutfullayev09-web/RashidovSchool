import React, { useState, useEffect } from 'react';
import { api } from '../api/supabase';
import { Search, Gift, Send, Users, User, Flame, Brain, X, ExternalLink, Copy, Check } from 'lucide-react';
import GlassButton from './liquid-glass/glass-button';
import { UsersTableSkeleton } from './Skeletons';

export default function UserList() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedUserForGift, setSelectedUserForGift] = useState(null);
  const [giftAmount, setGiftAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [profileLoadingId, setProfileLoadingId] = useState(null);
  const [tgProfiles, setTgProfiles] = useState({});
  const [selectedUserForProfile, setSelectedUserForProfile] = useState(null);
  const [selectedUserForMessage, setSelectedUserForMessage] = useState(null);
  const [directMessageText, setDirectMessageText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgStatus, setMsgStatus] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setInitialLoading(true);
    try {
      const data = await api.getAllUsers();
      setUsers(data || []);
    } finally {
      setInitialLoading(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = (search || '').trim().toLowerCase().replace(/^@/, '');
    if (!q) return true;
    const uname = (u.username || tgProfiles[u.telegram_id]?.username || '').toLowerCase();
    return (
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.telegram_id || '').toString().includes(q) ||
      (u.class_group || '').toLowerCase().includes(q) ||
      uname.includes(q)
    );
  });

  const handleSendGift = async (e) => {
    e.preventDefault();
    if (!selectedUserForGift || !giftAmount || isNaN(giftAmount)) return;
    setLoading(true);

    const amount = parseInt(giftAmount, 10);
    const newBalance = (selectedUserForGift.balance || 0) + amount;
    const result = await api.updateUserBalance(selectedUserForGift.telegram_id, newBalance, amount);
    setLoading(false);

    if (!result) {
      alert('Xatolik! Balansni yangilab bo‘lmadi. Qayta urinib ko‘ring.');
      return;
    }

    const finalBalance = result.balance ?? newBalance;
    setUsers(prev => prev.map(u => 
      u.telegram_id === selectedUserForGift.telegram_id ? { ...u, balance: finalBalance } : u
    ));

    setSelectedUserForGift(null);
    setGiftAmount('');
    alert(`Muvaffaqiyatli! ${selectedUserForGift.full_name} balansiga ${amount > 0 ? '+' : ''}${amount} Neyron kiritildi.`);
  };

  const openTelegramUrl = (url) => {
    if (url.startsWith('https://t.me/') && window.Telegram?.WebApp?.openTelegramLink) {
      window.Telegram.WebApp.openTelegramLink(url);
      return;
    }
    if (url.startsWith('tg://')) {
      window.location.href = url;
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleOpenProfile = async (student) => {
    if (!student) return;
    const id = student.telegram_id;
    const existingUsername = (student.username || tgProfiles[id]?.username || '').trim().replace(/^@/, '');
    if (existingUsername) {
      openTelegramUrl(`https://t.me/${existingUsername}`);
      return;
    }

    setProfileLoadingId(id);
    const tgProfile = await api.getStudentTelegramProfile(id);
    setProfileLoadingId(null);

    if (tgProfile) {
      setTgProfiles(prev => ({ ...prev, [id]: tgProfile }));
      const resolvedUsername = (tgProfile.username || '').trim().replace(/^@/, '');
      if (resolvedUsername) {
        openTelegramUrl(`https://t.me/${resolvedUsername}`);
        return;
      }
    }

    setCopiedId(false);
    setSelectedUserForProfile({ ...student, tgProfile: tgProfile || tgProfiles[id] || null });
  };

  const handleCopyTelegramId = (id) => {
    navigator.clipboard?.writeText(String(id));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleMessageUser = async (student) => {
    const target = typeof student === 'object' ? student : users.find(u => u.telegram_id === student) || { telegram_id: student };
    const id = target.telegram_id;
    const cachedUsername = (target.username || tgProfiles[id]?.username || '').trim().replace(/^@/, '');
    if (cachedUsername) {
      openTelegramUrl(`https://t.me/${cachedUsername}`);
      return;
    }

    setProfileLoadingId(id);
    const tgProfile = await api.getStudentTelegramProfile(id);
    setProfileLoadingId(null);

    if (tgProfile) {
      setTgProfiles(prev => ({ ...prev, [id]: tgProfile }));
      const resolvedUsername = (tgProfile.username || '').trim().replace(/^@/, '');
      if (resolvedUsername) {
        openTelegramUrl(`https://t.me/${resolvedUsername}`);
        return;
      }
    }

    setMsgStatus(null);
    setDirectMessageText('');
    setSelectedUserForMessage(target);
  };

  const handleSendDirectMessage = async (e) => {
    e.preventDefault();
    if (!selectedUserForMessage || !directMessageText.trim()) return;
    setSendingMsg(true);
    setMsgStatus(null);
    const res = await api.sendMessageToStudent(selectedUserForMessage.telegram_id, directMessageText);
    setSendingMsg(false);
    if (res?.success) {
      setMsgStatus({ ok: true, text: 'Xabar o‘quvchiga yuborildi!' });
      setDirectMessageText('');
      setTimeout(() => {
        setSelectedUserForMessage(null);
        setMsgStatus(null);
      }, 1100);
    } else {
      setMsgStatus({ ok: false, text: res?.error || 'Xabar yuborib bo‘lmadi' });
    }
  };

  return (
    <div className="space-y-6 text-white pb-24">
      {/* Top Search & Filter Bar */}
      <div className="card p-6 bg-[#1C1C1E] border border-white/5 rounded-[28px] shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">O'quvchilar ro'yxati</h2>
            <p className="text-xs text-[#8E8E93]">Jami ro'yxatdan o'tgan foydalanuvchilar: {users.length} ta</p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input 
            type="text" 
            placeholder="Ism yoki Telegram ID..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-field !pl-10 py-2.5 text-xs"
          />
        </div>
      </div>

      {/* Users Table Card */}
      <div className="card bg-[#1C1C1E] border border-white/5 rounded-[28px] overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-white/80">
            <thead className="bg-[#161618] text-[#8E8E93] text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Foydalanuvchi</th>
                <th className="px-6 py-4">Sinf</th>
                <th className="px-6 py-4">
                  <span className="inline-flex items-center gap-1">Balans <Brain className="w-3.5 h-3.5 text-blue-400" /></span>
                </th>
                <th className="px-6 py-4">
                  <span className="inline-flex items-center gap-1">Streak <Flame className="w-3.5 h-3.5 text-amber-400" /></span>
                </th>
                <th className="px-6 py-4">Rol</th>
                <th className="px-6 py-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {initialLoading && <UsersTableSkeleton rows={5} />}
              {!initialLoading && filteredUsers.map((u) => (
                <tr key={u.telegram_id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-bold text-white text-sm">{u.full_name || 'Noma‘lum'}</div>
                    <div className="text-[11px] text-[#8E8E93] font-mono">{u.telegram_id}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-[#2C2C2E] border border-white/5 px-2.5 py-1 rounded-full text-[11px]">
                      {u.class_group || 'Abituriyent'}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-mono font-bold text-blue-400">
                    {u.balance?.toLocaleString('ru-RU') || 0}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-amber-400 font-bold flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{u.streak_days || 0} kun</span>
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      u.role === 'superadmin' || u.role === 'admin' 
                        ? 'bg-purple-500/15 text-purple-300 border border-purple-500/20' 
                        : u.role === 'teacher' 
                        ? 'bg-blue-500/15 text-blue-300 border border-blue-500/20' 
                        : 'bg-white/5 text-[#8E8E93]'
                    }`}>
                      {u.role || 'student'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <GlassButton
                        type="button"
                        material="clear"
                        size="xs"
                        pull={false}
                        onClick={() => handleOpenProfile(u)}
                        disabled={profileLoadingId === u.telegram_id}
                        icon={<User className="w-3.5 h-3.5" />}
                        title="O'quvchi profiliga o'tish"
                      >
                        Profil
                      </GlassButton>

                      <GlassButton
                        material="tinted"
                        size="xs"
                        pull={false}
                        onClick={() => setSelectedUserForGift(u)}
                        icon={<Gift className="w-3.5 h-3.5" />}
                        className="bg-emerald-500/20 text-emerald-400"
                        title="Neyron qo'shish"
                      >
                        Neyron
                      </GlassButton>

                      <GlassButton
                        material="tinted"
                        size="xs"
                        pull={false}
                        onClick={() => handleMessageUser(u)}
                        icon={<Send className="w-3.5 h-3.5" />}
                        className="bg-blue-500/20 text-blue-400"
                        title="O'quvchiga yozish"
                      >
                        Yozish
                      </GlassButton>
                    </div>
                  </td>
                </tr>
              ))}

              {!initialLoading && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-[#8E8E93] text-xs">
                    Foydalanuvchilar topilmadi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Profile Fallback Modal (when user has no public @username) */}
      {selectedUserForProfile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card p-6 bg-[#1C1C1E] border border-white/10 rounded-[28px] max-w-sm w-full space-y-4 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setSelectedUserForProfile(null)}
              className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/70 absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#007AFF]/15 border border-[#007AFF]/30 text-[#007AFF] flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0 pr-6">
                <h3 className="text-white font-bold text-base truncate">
                  {selectedUserForProfile.full_name || 'Noma‘lum o‘quvchi'}
                </h3>
                <p className="text-xs text-[#8E8E93]">
                  @username mavjud emas (yopiq profil)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#242426] border border-white/5 rounded-2xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Telegram ID</span>
                <div className="flex items-center justify-between gap-1 mt-0.5">
                  <span className="font-mono font-bold text-white truncate">
                    {selectedUserForProfile.telegram_id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyTelegramId(selectedUserForProfile.telegram_id)}
                    className="text-blue-400 hover:text-blue-300 shrink-0"
                    title="Nusxalash"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="bg-[#242426] border border-white/5 rounded-2xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Sinf / Guruh</span>
                <span className="font-bold text-white block mt-0.5">
                  {selectedUserForProfile.class_group || 'Abituriyent'}
                </span>
              </div>
              <div className="bg-[#242426] border border-white/5 rounded-2xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Balans</span>
                <span className="font-mono font-bold text-blue-400 inline-flex items-center gap-1 mt-0.5">
                  <span>{(selectedUserForProfile.balance || 0).toLocaleString('ru-RU')}</span>
                  <Brain className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="bg-[#242426] border border-white/5 rounded-2xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Streak</span>
                <span className="font-bold text-amber-400 inline-flex items-center gap-1 mt-0.5">
                  <span>{selectedUserForProfile.streak_days || 0} kun</span>
                  <Flame className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <GlassButton asChild material="tinted" size="md" className="w-full bg-[#007AFF] text-white">
                <a href={`tg://openmessage?user_id=${selectedUserForProfile.telegram_id}`}>
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Telegramda topish (ID orqali)</span>
                </a>
              </GlassButton>
              <div className="grid grid-cols-2 gap-2">
                <GlassButton
                  type="button"
                  material="clear"
                  size="sm"
                  onClick={() => {
                    const target = selectedUserForProfile;
                    setSelectedUserForProfile(null);
                    setSelectedUserForGift(target);
                  }}
                  icon={<Gift className="w-3.5 h-3.5 text-emerald-400" />}
                >
                  Neyron
                </GlassButton>
                <GlassButton
                  type="button"
                  material="clear"
                  size="sm"
                  onClick={() => {
                    const target = selectedUserForProfile;
                    setSelectedUserForProfile(null);
                    setMsgStatus(null);
                    setDirectMessageText('');
                    setSelectedUserForMessage(target);
                  }}
                  icon={<Send className="w-3.5 h-3.5 text-blue-400" />}
                >
                  Yozish
                </GlassButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Direct Message Modal (for students without public @username) */}
      {selectedUserForMessage && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card p-6 bg-[#1C1C1E] border border-white/10 rounded-[28px] max-w-md w-full space-y-4 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setSelectedUserForMessage(null)}
              className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/70 absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0 pr-6">
                <h3 className="text-white font-bold text-sm truncate">
                  {selectedUserForMessage.full_name || `ID ${selectedUserForMessage.telegram_id}`}
                </h3>
                <p className="text-xs text-[#8E8E93] font-mono">
                  ID: {selectedUserForMessage.telegram_id}
                </p>
              </div>
            </div>

            <GlassButton asChild material="clear" size="md" className="w-full">
              <a href={`tg://openmessage?user_id=${selectedUserForMessage.telegram_id}`}>
                <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                <span>Telegramda lichkani ochish (ID orqali)</span>
              </a>
            </GlassButton>

            <form onSubmit={handleSendDirectMessage} className="space-y-3 pt-1 border-t border-white/10">
              <label className="block text-xs font-semibold text-[#8E8E93]">
                Yoki bot orqali to‘g‘ridan-to‘g‘ri xabar yuboring:
              </label>
              <textarea
                rows={3}
                value={directMessageText}
                onChange={e => setDirectMessageText(e.target.value)}
                placeholder="Xabar matnini yozing..."
                className="input-field resize-none text-xs"
                required
              />

              {msgStatus && (
                <div className={`p-2.5 rounded-xl text-xs font-semibold border ${
                  msgStatus.ok
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/30 text-red-300'
                }`}>
                  {msgStatus.text}
                </div>
              )}

              <div className="flex gap-2">
                <GlassButton
                  type="button"
                  material="clear"
                  size="md"
                  onClick={() => setSelectedUserForMessage(null)}
                  className="flex-1"
                >
                  Bekor qilish
                </GlassButton>
                <GlassButton
                  type="submit"
                  material="tinted"
                  size="md"
                  disabled={sendingMsg || !directMessageText.trim()}
                  icon={<Send className="w-3.5 h-3.5" />}
                  className="flex-1 bg-[#007AFF] text-white"
                >
                  {sendingMsg ? 'Yuborilmoqda...' : 'Yuborish'}
                </GlassButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Gift Modal */}
      {selectedUserForGift && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card p-6 bg-[#1C1C1E] border border-white/10 rounded-[28px] max-w-sm w-full space-y-4 shadow-2xl relative">
            <button
              onClick={() => setSelectedUserForGift(null)}
              className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/70 absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Gift className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-white font-bold text-sm">Neyron balansi boshqaruvi</h3>
                <p className="text-xs text-[#8E8E93]">{selectedUserForGift.full_name}</p>
              </div>
            </div>

            <form onSubmit={handleSendGift} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#8E8E93] mb-1.5">
                  Qo'shiladigan miqdor (musbat yoki manfiy)
                </label>
                <input 
                  type="number" 
                  value={giftAmount} 
                  onChange={e => setGiftAmount(e.target.value)} 
                  className="input-field text-center font-mono font-bold text-base" 
                  placeholder="Masalan: 500 yoki -200" 
                  required 
                />
              </div>

              <div className="flex gap-2">
                <GlassButton
                  type="button"
                  material="clear"
                  size="md"
                  onClick={() => setSelectedUserForGift(null)}
                  className="flex-1"
                >
                  Bekor qilish
                </GlassButton>
                <GlassButton
                  type="submit"
                  material="tinted"
                  size="md"
                  disabled={loading || !giftAmount}
                  className="flex-1 bg-[#007AFF] text-white"
                >
                  {loading ? "Bajarilmoqda..." : "Tasdiqlash"}
                </GlassButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
