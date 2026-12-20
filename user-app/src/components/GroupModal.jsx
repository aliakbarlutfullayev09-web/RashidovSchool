import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, UsersRound, Trophy, Clock, Flame, LogOut, Link2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useHaptic } from '../hooks/useHaptic';
import { groupsApi } from '../api/supabase';
import AppGlassButton from './AppGlassButton';

function MemberAvatar({ member, size = 'w-10 h-10' }) {
  const [imgErr, setImgErr] = useState(false);
  const letter = (member?.full_name || 'S').charAt(0).toUpperCase();
  if (member?.photo_url && !imgErr) {
    return (
      <img
        src={member.photo_url}
        alt={member.full_name || 'Member'}
        onError={() => setImgErr(true)}
        className={`${size} rounded-full object-cover shrink-0`}
      />
    );
  }
  return (
    <div className={`${size} rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-bold flex items-center justify-center shrink-0`}>
      {letter}
    </div>
  );
}

function formatRankBadge(rank) {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return rank;
}

export default function GroupModal({ isOpen, onClose, user, inlineDesktop = false, onGroupChange }) {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { lang } = useLanguage();
  const isRu = lang === 'ru';
  const { impactLight, impactMedium, notificationSuccess } = useHaptic();

  const [loading, setLoading] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [group, setGroup] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 2600);
  };

  const loadGroup = useCallback(async () => {
    setLoading(true);
    const res = await groupsApi.getOverview();
    if (res?.ok) {
      setGroup(res.group || null);
      onGroupChange?.(res.group || null);
    }
    setLoading(false);
  }, [onGroupChange]);

  useEffect(() => {
    if (isOpen) {
      loadGroup();
    }
  }, [isOpen, loadGroup]);

  const executeLeave = async () => {
    setLeaving(true);
    impactMedium();
    const res = await groupsApi.leave();
    setLeaving(false);
    if (res?.ok) {
      notificationSuccess?.();
      setGroup(null);
      onGroupChange?.(null);
      showToast(isRu ? 'Вы вышли из группы' : 'Guruhdan chiqdingiz', 'info');
    } else {
      showToast(res?.error || (isRu ? 'Не удалось выйти из группы' : 'Guruhdan chiqib bo‘lmadi'), 'error');
    }
  };

  const requestLeaveGroup = () => {
    if (!group || leaving) return;
    impactLight();
    const title = isRu ? 'Выйти из группы?' : 'Guruhdan chiqish?';
    const message = isRu
      ? `Вы уверены, что хотите выйти из группы «${group.name}»? Чтобы вернуться, понадобится ссылка от преподавателя.`
      : `«${group.name}» guruhidan chiqmoqchimisiz? Qaytish uchun ustozdan havola kerak bo‘ladi.`;
    const cancelText = isRu ? 'Отмена' : 'Bekor qilish';
    const confirmText = isRu ? 'Выйти' : 'Chiqish';

    const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
    if (tg?.showPopup && tg?.isVersionAtLeast?.('6.2')) {
      tg.showPopup(
        {
          title,
          message,
          buttons: [
            { id: 'leave', type: 'destructive', text: confirmText },
            { id: 'cancel', type: 'cancel', text: cancelText },
          ],
        },
        (btnId) => {
          if (btnId === 'leave') executeLeave();
        }
      );
      return;
    }
    if (window.confirm(message)) {
      executeLeave();
    }
  };

  if (!isOpen) return null;

  const containerBg = isLight ? 'bg-white text-[#1C1C1E]' : 'bg-[#1C1C1E] text-white';
  const cardBg = isLight ? 'bg-[#F2F2F7] border-black/[0.06]' : 'bg-[#2C2C2E] border-white/10';
  const isTelegramWebApp = typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp?.initData);
  const myId = Number(user?.telegram_id || user?.id);

  const content = (
    <div
      className={`relative flex flex-col h-full ${inlineDesktop ? 'rounded-3xl border overflow-hidden max-h-[82vh]' : ''} ${containerBg} ${isLight ? 'border-black/[0.06]' : 'border-white/10'}`}
    >
      {/* Header */}
      <div
        className={`relative flex items-center justify-center px-4 pb-3 border-b ${isLight ? 'border-black/5 bg-white/80' : 'border-white/5 bg-[#121214]/80'} backdrop-blur-xl shrink-0`}
        style={{
          paddingTop: inlineDesktop ? '16px' : 'max(calc(var(--safe-area-top, 0px) + 6px), 12px)',
        }}
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-500 shrink-0">
            <UsersRound className="w-4 h-4" />
          </div>
          <h2 className="text-base font-extrabold leading-tight text-center">
            {isRu ? 'Моя группа' : 'Guruhim'}
          </h2>
        </div>

        {(inlineDesktop || !isTelegramWebApp) && (
          <AppGlassButton
            material="clear"
            pull={false}
            onClick={onClose}
            aria-label="Close"
            className={`!absolute right-4 top-1/2 -translate-y-1/2 !w-8 !h-8 !p-0 rounded-full flex items-center justify-center ${
              isLight ? 'bg-slate-100 text-slate-600' : 'bg-white/10 text-slate-300'
            }`}
          >
            <X className="!w-4 !h-4" />
          </AppGlassButton>
        )}
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`mx-4 mt-3 px-3.5 py-2 rounded-xl border text-xs font-bold text-center ${
              toast.tone === 'error'
                ? 'bg-red-500/15 border-red-500/30 text-red-500'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
            }`}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading && !group ? (
          <div className="space-y-3" aria-busy="true" aria-label={isRu ? 'Загрузка группы...' : 'Guruh yuklanmoqda...'}>
            <div className={`rounded-2xl border p-4 space-y-2.5 ${cardBg}`}>
              <div className="skeleton-shimmer h-5 w-1/2 rounded-lg" />
              <div className="flex gap-2">
                <div className="skeleton-shimmer-soft h-6 w-24 rounded-full" />
                <div className="skeleton-shimmer-soft h-6 w-24 rounded-full" />
              </div>
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div key={`g-skel-${i}`} className={`rounded-2xl border p-3 flex items-center gap-3 ${cardBg}`}>
                <div className="skeleton-shimmer-soft w-7 h-7 rounded-lg shrink-0" />
                <div className="skeleton-shimmer w-10 h-10 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton-shimmer h-3.5 w-3/5 rounded-md" />
                  <div className="skeleton-shimmer-soft h-2.5 w-1/3 rounded-md" />
                </div>
                <div className="skeleton-shimmer h-5 w-14 rounded-lg shrink-0" />
              </div>
            ))}
          </div>
        ) : !group ? (
          <div className={`rounded-3xl border p-7 text-center space-y-3 my-4 ${cardBg}`}>
            <div className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
              isLight ? 'bg-white text-emerald-600 shadow-sm' : 'bg-white/10 text-emerald-400'
            }`}>
              <Link2 className="w-7 h-7" />
            </div>
            <h3 className="text-base font-extrabold">
              {isRu ? 'Вы пока не в группе' : 'Siz hali guruhda emassiz'}
            </h3>
            <p className={`text-xs leading-relaxed max-w-[260px] mx-auto ${isLight ? 'text-gray-600' : 'text-[#8E8E93]'}`}>
              {isRu
                ? 'Попросите преподавателя прислать ссылку-приглашение в вашу группу, чтобы видеть рейтинг одногруппников.'
                : 'Guruhdoshlar reytingini ko‘rish uchun ustozingizdan guruhga taklif havolasini so‘rang.'}
            </p>
          </div>
        ) : (
          <>
            {/* Group Summary Banner */}
            <div className={`rounded-2xl border p-4 space-y-3 ${
              isLight
                ? 'bg-gradient-to-br from-emerald-50 to-teal-50/60 border-emerald-500/20'
                : 'bg-gradient-to-br from-emerald-500/15 to-teal-500/5 border-emerald-500/25'
            }`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${
                    isLight ? 'text-emerald-700' : 'text-emerald-400'
                  }`}>
                    {isRu ? 'Учебная группа' : 'O‘quv guruhi'}
                  </p>
                  <h3 className="text-lg font-black leading-tight truncate">{group.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={requestLeaveGroup}
                  disabled={leaving}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition cursor-pointer disabled:opacity-50 ${
                    isLight
                      ? 'bg-white border-red-500/25 text-red-600 hover:bg-red-50'
                      : 'bg-black/25 border-red-500/30 text-red-400 hover:bg-red-500/15'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isRu ? 'Выйти' : 'Chiqish'}</span>
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-2 text-xs font-bold">
                <div className={`px-2.5 py-1 rounded-full flex items-center gap-1.5 ${
                  isLight ? 'bg-white/90 text-[#1C1C1E] shadow-sm' : 'bg-black/30 text-white'
                }`}>
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {isRu ? `Ваше место: ${group.my_rank || '—'}` : `Sizning o‘rningiz: ${group.my_rank || '—'}`}
                  </span>
                </div>
                <div className={`px-2.5 py-1 rounded-full flex items-center gap-1.5 ${
                  isLight ? 'bg-white/90 text-[#1C1C1E] shadow-sm' : 'bg-black/30 text-white'
                }`}>
                  <UsersRound className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    {isRu ? `Участников: ${group.member_count || 0}` : `${group.member_count || 0} a‘zo`}
                  </span>
                </div>
              </div>
            </div>

            {/* Section Label */}
            <div className="flex items-center justify-between px-1 pt-1">
              <span className={`text-xs font-bold ${isLight ? 'text-gray-600' : 'text-[#8E8E93]'}`}>
                {isRu ? 'Рейтинг за неделю (Помодоро)' : 'Haftalik reyting (Pomodoro)'}
              </span>
            </div>

            {/* Members Leaderboard */}
            <div className="space-y-2">
              {(group.members || []).map((member, idx) => {
                const isMe = Number(member.telegram_id) === myId;
                const displayRank = member.rank || idx + 1;

                return (
                  <div
                    key={member.telegram_id}
                    className={`rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                      isMe
                        ? isLight
                          ? 'bg-emerald-50/90 border-emerald-500/40 shadow-sm'
                          : 'bg-emerald-500/15 border-emerald-500/40'
                        : cardBg
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                      displayRank <= 3
                        ? 'text-base'
                        : isLight
                        ? 'bg-white text-gray-600 border border-black/[0.06]'
                        : 'bg-white/10 text-white/80'
                    }`}>
                      {formatRankBadge(displayRank)}
                    </div>

                    <div className="relative shrink-0">
                      <MemberAvatar member={member} />
                      {member.is_focusing && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#2C2C2E] animate-pulse" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold truncate">
                          {member.full_name || 'Student'}
                        </p>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-[9px] font-black shrink-0">
                            {isRu ? 'Вы' : 'Siz'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3 text-amber-500" />
                          {member.streak_days || 0} {isRu ? 'дн.' : 'kun'}
                        </span>
                        {member.is_focusing && (
                          <span className="text-emerald-500 font-bold">
                            • {isRu ? 'В фокусе' : 'Diqqatda'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={`px-2.5 py-1 rounded-xl flex items-center gap-1 text-xs font-extrabold shrink-0 ${
                      isLight
                        ? 'bg-white text-blue-600 border border-black/[0.06]'
                        : 'bg-black/30 text-blue-400'
                    }`}>
                      <Clock className="w-3 h-3" />
                      <span>{member.weekly_minutes || 0} {isRu ? 'мин' : 'daq'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (inlineDesktop) {
    return content;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50"
    >
      {content}
    </motion.div>
  );
}
