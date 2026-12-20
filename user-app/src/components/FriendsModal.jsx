import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Users, UserPlus, Search, Check, UserCheck,
  Flame, Clock, Trophy, Share2, Send, Loader2, Sparkles, UserMinus
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useHaptic } from '../hooks/useHaptic';
import { friendsApi } from '../api/supabase';

function FriendAvatar({ friend, size = 'w-11 h-11' }) {
  const [imgErr, setImgErr] = useState(false);
  const letter = (friend?.full_name || 'S').charAt(0).toUpperCase();
  if (friend?.photo_url && !imgErr) {
    return (
      <img
        src={friend.photo_url}
        alt={friend.full_name || 'Friend'}
        onError={() => setImgErr(true)}
        className={`${size} rounded-full object-cover shrink-0`}
      />
    );
  }
  return (
    <div className={`${size} rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold flex items-center justify-center shrink-0`}>
      {letter}
    </div>
  );
}

export default function FriendsModal({ isOpen, onClose, user, weeklyMinutes = 0, inlineDesktop = false, initialSubTab = 'friends' }) {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { lang } = useLanguage();
  const isRu = lang === 'ru';
  const { impactLight, impactMedium, notificationSuccess } = useHaptic();

  const [activeSubTab, setActiveSubTab] = useState(initialSubTab); // 'friends' | 'leaderboard' | 'requests'
  const [loading, setLoading] = useState(false);
  const [friends, setFriends] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [invitingId, setInvitingId] = useState(null);
  const [confirmRemoveFriend, setConfirmRemoveFriend] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const res = await friendsApi.getOverview();
    if (res?.ok) {
      setFriends(res.friends || []);
      setIncoming(res.incoming || []);
      setOutgoing(res.outgoing || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveSubTab(initialSubTab || 'friends');
      loadOverview();
    }
  }, [isOpen, initialSubTab, loadOverview]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      const res = await friendsApi.search(q);
      if (res?.ok) {
        setSearchResults(res.users || []);
      }
      setSearching(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSendRequest = async (targetId) => {
    impactMedium();
    const res = await friendsApi.sendRequest(targetId);
    if (res?.ok) {
      notificationSuccess?.();
      setSearchResults((prev) =>
        prev.map((u) => (u.telegram_id === targetId ? { ...u, friendship_status: res.status } : u))
      );
      loadOverview();
      showToast(
        res.status === 'accepted'
          ? (isRu ? 'Теперь вы друзья!' : "Endi siz do'stsiz!")
          : (isRu ? 'Заявка отправлена!' : "So'rov yuborildi!")
      );
    } else {
      showToast(res?.error || (isRu ? 'Ошибка отправки заявки' : "So'rov yuborishda xatolik"));
    }
  };

  const handleRespond = async (friendshipId, decision) => {
    impactLight();
    const res = await friendsApi.respondRequest(friendshipId, decision);
    if (res?.ok) {
      if (decision === 'accept') notificationSuccess?.();
      loadOverview();
    } else {
      showToast(res?.error || (isRu ? 'Ошибка выполнения действия' : 'Amalni bajarishda xatolik'));
    }
  };

  const handleInviteToStudy = async (friend) => {
    impactMedium();
    setInvitingId(friend.telegram_id);
    const res = await friendsApi.inviteToStudy(friend.telegram_id);
    setInvitingId(null);
    if (res?.ok) {
      notificationSuccess?.();
      showToast(
        isRu
          ? `Приглашение отправлено ${friend.full_name}!`
          : `${friend.full_name}ga taklif yuborildi!`
      );
    } else {
      showToast(
        isRu
          ? 'Подождите немного перед повторным приглашением'
          : 'Qayta taklif yuborishdan oldin biroz kuting'
      );
    }
  };

  const handleShareInviteLink = () => {
    impactLight();
    const botUsername = import.meta.env.VITE_BOT_USERNAME || 'Rashidovschool_bot';
    const uid = user?.telegram_id;
    const link = `https://t.me/${botUsername}?startapp=friend_${uid}`;
    const text = isRu
      ? 'Добавляйся ко мне в друзья в Rashidov School и давай учиться вместе в Помодоро!'
      : "Rashidov School'da menga do'st bo'lib qo'shiling va Pomodoroda birga o'qiylik!";

    const tg = window.Telegram?.WebApp;
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(link);
      showToast(isRu ? 'Ссылка скопирована!' : 'Havola nusxalandi!');
    }
  };

  if (!isOpen) return null;

  const cardBg = isLight ? 'bg-[#F2F2F7] border-black/[0.06]' : 'bg-[#2C2C2E] border-white/10';
  const containerBg = isLight ? 'bg-white text-[#1C1C1E]' : 'bg-[#1C1C1E] text-white';

  // Combined leaderboard (user + friends)
  const leaderboard = [
    {
      telegram_id: user?.telegram_id,
      full_name: user?.full_name || (isRu ? 'Вы' : 'Siz'),
      username: user?.username,
      photo_url: user?.photo_url,
      weekly_minutes: weeklyMinutes,
      streak_days: user?.streak_days || 0,
      isMe: true,
    },
    ...friends.map((f) => ({ ...f, isMe: false })),
  ].sort((a, b) => (b.weekly_minutes || 0) - (a.weekly_minutes || 0));

  const isTelegramWebApp = typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp?.initData);

  const content = (
    <div
      className={`relative flex flex-col h-full ${inlineDesktop ? 'rounded-3xl border overflow-hidden max-h-[82vh]' : ''} ${containerBg} ${isLight ? 'border-black/[0.06]' : 'border-white/10'}`}
    >
      {/* Top Bar (matches TopUpModal / SettingsModal exact height & safe-area alignment) */}
      <div
        className={`relative flex items-center ${inlineDesktop ? 'justify-between px-5 py-4' : 'justify-center px-4 pb-3'} border-b ${isLight ? 'border-black/5 bg-white/80' : 'border-white/5 bg-[#121214]/80'} backdrop-blur-xl shrink-0`}
        style={{
          paddingTop: inlineDesktop ? '16px' : 'max(calc(var(--safe-area-top, 0px) + 6px), 12px)',
        }}
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-500 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <h2 className="text-base font-extrabold leading-tight">
            {isRu ? 'Друзья' : "Do'stlar"}
          </h2>
        </div>

        {(inlineDesktop || !isTelegramWebApp) && (
          <button
            onClick={onClose}
            aria-label="Close"
            className={`${inlineDesktop ? '' : 'absolute right-4 top-1/2 -translate-y-1/2'} w-8 h-8 rounded-full flex items-center justify-center ${
              isLight ? 'bg-slate-100 text-slate-600' : 'bg-white/10 text-slate-300'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs font-bold text-center"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search bar + Invite button */}
      <div className="px-4 pt-3">
        <div className="flex items-center gap-2">
          <div className={`flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border ${
            isLight ? 'bg-[#F2F2F7] border-black/[0.06]' : 'bg-white/5 border-white/10'
          }`}>
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRu ? 'Поиск по @username или имени...' : "@username yoki ism bo'yicha qidirish..."}
              className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400"
            />
            {searching && <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" />}
          </div>
          <button
            onClick={handleShareInviteLink}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-blue-500 text-white text-xs font-bold shrink-0 active:scale-95 transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{isRu ? 'Пригласить' : 'Taklif'}</span>
          </button>
        </div>

        {/* Search results */}
        {searchQuery.trim().length >= 2 && (
          <div className={`mt-2 rounded-2xl border p-2 max-h-48 overflow-y-auto ${cardBg}`}>
            {searchResults.length === 0 && !searching ? (
              <p className="text-xs text-center py-3 text-slate-400">
                {isRu ? 'Никого не найдено' : 'Hech kim topilmadi'}
              </p>
            ) : (
              searchResults.map((u) => (
                <div key={u.telegram_id} className="flex items-center justify-between p-2 rounded-xl">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FriendAvatar friend={u} size="w-9 h-9" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{u.full_name}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {u.username ? `@${u.username}` : `ID: ${u.telegram_id}`}
                      </p>
                    </div>
                  </div>
                  {u.friendship_status === 'accepted' ? (
                    <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      {isRu ? 'Друг' : "Do'st"}
                    </span>
                  ) : u.friendship_status === 'pending_sent' ? (
                    <span className="text-[11px] font-semibold text-slate-400">
                      {isRu ? 'Отправлено' : 'Yuborildi'}
                    </span>
                  ) : u.friendship_status === 'pending_received' ? (
                    <button
                      onClick={() => handleRespond(u.friendship_id, 'accept')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-bold"
                    >
                      {isRu ? 'Принять' : 'Qabul'}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSendRequest(u.telegram_id)}
                      className="px-2.5 py-1 rounded-lg bg-blue-500 text-white text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
                    >
                      <UserPlus className="w-3 h-3" />
                      {isRu ? 'Добавить' : "Qo'shish"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="px-4 pt-3">
        <div className={`relative grid grid-cols-3 p-1 rounded-2xl ${isLight ? 'bg-slate-100' : 'bg-white/5'}`}>
          {[
            { id: 'friends', label: isRu ? 'Друзья' : "Do'stlar" },
            { id: 'leaderboard', label: isRu ? 'Топ недели' : 'Hafta topi' },
            { id: 'requests', label: isRu ? 'Заявки' : "So'rovlar", badge: incoming.length },
          ].map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { impactLight(); setActiveSubTab(tab.id); }}
                className={`relative py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? isLight ? 'text-slate-900' : 'text-white'
                    : 'text-slate-400'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="friendsSubTabPill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className={`absolute inset-0 rounded-xl ${
                      isLight ? 'bg-white shadow-sm' : 'bg-white/15'
                    }`}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="relative z-10 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-black">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {loading && friends.length === 0 ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div
                key={`skel-${i}`}
                className={`rounded-2xl border p-3.5 animate-pulse ${cardBg}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-full shrink-0 ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
                  <div className="flex-1 space-y-2">
                    <div className={`h-3.5 w-32 rounded-full ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
                    <div className={`h-2.5 w-20 rounded-full ${isLight ? 'bg-slate-200/80' : 'bg-white/10'}`} />
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-black/[0.05] dark:border-white/[0.06]">
                  <div className="flex items-center gap-2.5">
                    <div className={`h-3 w-12 rounded-full ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
                    <div className={`h-3 w-14 rounded-full ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
                  </div>
                  <div className={`h-7 w-20 rounded-xl ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />
                </div>
              </div>
            ))}
          </div>
        ) : activeSubTab === 'friends' ? (
          friends.length === 0 ? (
            <div className="text-center py-10 px-4">
              <Users className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-60" />
              <p className="text-sm font-bold mb-1">
                {isRu ? 'Пока нет друзей' : "Hozircha do'stlar yo'q"}
              </p>
              <p className="text-xs text-slate-400">
                {isRu
                  ? 'Найдите друзей по @username или отправьте им пригласительную ссылку!'
                  : "@username orqali qidiring yoki taklif havolasini yuboring!"}
              </p>
            </div>
          ) : (
            friends.map((friend) => (
              <div key={friend.telegram_id} className={`rounded-2xl border p-3.5 ${cardBg}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative">
                      <FriendAvatar friend={friend} />
                      {friend.is_focusing && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#2C2C2E] animate-pulse" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{friend.full_name}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {friend.username ? `@${friend.username}` : ''}
                        {friend.is_focusing && (
                          <span className="text-emerald-500 font-bold ml-1">
                            • {isRu ? 'В фокусе' : 'Diqqatda'}{friend.focus_subject ? ` (${friend.focus_subject})` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => { impactLight(); setConfirmRemoveFriend(friend); }}
                    title={isRu ? 'Удалить из друзей' : "Do'stlikdan chiqarish"}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 transition"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>

                {/* Stats + Invite to study */}
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-black/[0.05] dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="flex items-center gap-1 text-amber-500">
                      <Flame className="w-3.5 h-3.5" />
                      {friend.streak_days || 0} {isRu ? 'дн.' : 'kun'}
                    </span>
                    <span className="flex items-center gap-1 text-orange-500">
                      <Clock className="w-3.5 h-3.5" />
                      {friend.today_minutes || 0} {isRu ? 'м сег.' : 'd bugun'}
                    </span>
                    <span className="flex items-center gap-1 text-blue-500">
                      <Sparkles className="w-3.5 h-3.5" />
                      {friend.weekly_minutes || 0} {isRu ? 'м нед.' : 'd hafta'}
                    </span>
                  </div>

                  <button
                    disabled={invitingId === friend.telegram_id}
                    onClick={() => handleInviteToStudy(friend)}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 text-orange-500 hover:bg-orange-500 hover:text-white text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
                  >
                    {invitingId === friend.telegram_id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    <span>{isRu ? 'Позвать' : 'Chaqirish'}</span>
                  </button>
                </div>
              </div>
            ))
          )
        ) : activeSubTab === 'leaderboard' ? (
          leaderboard.map((entry, idx) => (
            <div
              key={entry.telegram_id || idx}
              className={`rounded-2xl border p-3 flex items-center justify-between ${
                entry.isMe
                  ? 'bg-orange-500/10 border-orange-500/40'
                  : cardBg
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                  idx === 0
                    ? 'bg-amber-500 text-white'
                    : idx === 1
                      ? 'bg-slate-400 text-white'
                      : idx === 2
                        ? 'bg-amber-700 text-white'
                        : isLight ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-slate-300'
                }`}>
                  {idx + 1}
                </div>
                <FriendAvatar friend={entry} size="w-9 h-9" />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {entry.full_name} {entry.isMe ? (isRu ? '(Вы)' : '(Siz)') : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    🔥 {entry.streak_days || 0} {isRu ? 'дн.' : 'kun'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-black text-orange-500">
                  {entry.weekly_minutes || 0}
                </p>
                <p className="text-[10px] text-slate-400">
                  {isRu ? 'мин/нед' : 'daq/hafta'}
                </p>
              </div>
            </div>
          ))
        ) : (
          <div className="space-y-3">
            {incoming.length === 0 && outgoing.length === 0 ? (
              <p className="text-xs text-center py-8 text-slate-400">
                {isRu ? 'Нет активных заявок' : "Faol so'rovlar yo'q"}
              </p>
            ) : (
              <>
                {incoming.map((req) => (
                  <div key={req.friendship_id} className={`rounded-2xl border p-3 flex items-center justify-between ${cardBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FriendAvatar friend={req} size="w-9 h-9" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{req.full_name}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {req.username ? `@${req.username}` : (isRu ? 'Хочет добавить вас' : "Sizni qo'shmoqchi")}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRespond(req.friendship_id, 'accept')}
                        className="p-2 rounded-xl bg-emerald-500 text-white active:scale-95 transition"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleRespond(req.friendship_id, 'decline')}
                        className="p-2 rounded-xl bg-red-500/15 text-red-500 active:scale-95 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {outgoing.map((req) => (
                  <div key={req.friendship_id} className={`rounded-2xl border p-3 flex items-center justify-between opacity-75 ${cardBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FriendAvatar friend={req} size="w-9 h-9" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{req.full_name}</p>
                        <p className="text-[11px] text-slate-400">
                          {isRu ? 'Ожидает подтверждения' : 'Tasdiq kutilmoqda'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleRespond(req.friendship_id, 'decline')}
                      className="text-[11px] font-bold text-red-500 px-2 py-1"
                    >
                      {isRu ? 'Отменить' : 'Bekor'}
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* Confirm Remove Friend Modal */}
      <AnimatePresence>
        {confirmRemoveFriend && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className={`w-full max-w-xs rounded-3xl border p-5 ${containerBg} ${isLight ? 'border-black/10' : 'border-white/10'}`}
            >
              <h3 className="text-base font-extrabold mb-1.5">
                {isRu ? 'Удалить из друзей?' : "Do'stlikdan chiqarish?"}
              </h3>
              <p className={`text-xs mb-4 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isRu
                  ? `Вы уверены, что хотите удалить ${confirmRemoveFriend.full_name} из списка друзей?`
                  : `${confirmRemoveFriend.full_name}ni do'stlar ro'yxatidan chiqarishni xohlaysizmi?`}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setConfirmRemoveFriend(null)}
                  className={`py-2.5 rounded-2xl text-xs font-bold ${
                    isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {isRu ? 'Отмена' : 'Bekor qilish'}
                </button>
                <button
                  onClick={() => {
                    const target = confirmRemoveFriend;
                    setConfirmRemoveFriend(null);
                    handleRespond(target.friendship_id, 'remove');
                  }}
                  className="py-2.5 rounded-2xl text-xs font-bold bg-red-500 text-white active:scale-95 transition"
                >
                  {isRu ? 'Удалить' : "O'chirish"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (inlineDesktop) {
    return (
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        transition={{ duration: 0.25 }}
      >
        {content}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col"
    >
      {content}
    </motion.div>
  );
}
