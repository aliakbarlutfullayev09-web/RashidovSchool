import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Wallet, Ticket, Gift, Clock, Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useHaptic } from '../hooks/useHaptic';
import { useIsDesktop } from '../hooks/useIsDesktop';
import AppGlassButton from './AppGlassButton';
import { GlassTabs } from './liquid-glass/glass-tabs';
import { applyPromoCode, createStarsInvoiceLink, getUserData } from '../api/supabase';

const STARS_PACKAGES = [
  { id: 'stars_5', stars: 5, neyrons: 1250 },
  { id: 'stars_100', stars: 100, neyrons: 25000 },
  { id: 'stars_400', stars: 400, neyrons: 100000 },
  { id: 'stars_600', stars: 600, neyrons: 150000 },
  { id: 'stars_1000', stars: 1000, neyrons: 250000 },
  { id: 'stars_3500', stars: 3500, neyrons: 1000000, hit: true }
];

// Crisp SVG Neuron / Brain icon (replaces brain emoji)
const NeuronSvgIcon = ({ className = "w-7 h-7" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.54" />
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.54" />
  </svg>
);

// Authentic static yellow Telegram Star icon (from menu_prem.tgs)
const TelegramStarIcon = ({ className = "w-3.5 h-3.5" }) => (
  <svg className={className} viewBox="-29.43 -28.72 59.74 57.62" fill="#FFB800">
    <path d="M-1.416,19.082 C-1.416,19.082 -14.338,26.998 -14.338,26.998 C-15.682,27.821 -17.438,27.399 -18.261,26.055 C-18.663,25.399 -18.782,24.609 -18.593,23.863 C-18.593,23.863 -16.593,15.990 -16.593,15.990 C-15.871,13.148 -13.926,10.772 -11.283,9.503 C-11.283,9.503 2.814,2.735 2.814,2.735 C3.471,2.419 3.749,1.630 3.433,0.973 C3.177,0.441 2.600,0.143 2.018,0.244 C2.018,0.244 -13.674,2.961 -13.674,2.961 C-16.864,3.513 -20.135,2.632 -22.616,0.553 C-22.616,0.553 -27.573,-3.601 -27.573,-3.601 C-28.781,-4.613 -28.939,-6.413 -27.927,-7.621 C-27.435,-8.208 -26.727,-8.572 -25.963,-8.632 C-25.963,-8.632 -10.818,-9.818 -10.818,-9.818 C-9.748,-9.902 -8.815,-10.578 -8.404,-11.570 C-8.404,-11.570 -2.562,-25.674 -2.562,-25.674 C-1.959,-27.130 -0.290,-27.821 1.166,-27.218 C1.865,-26.928 2.420,-26.373 2.710,-25.674 C2.710,-25.674 8.553,-11.570 8.553,-11.570 C8.964,-10.578 9.896,-9.902 10.966,-9.818 C10.966,-9.818 26.194,-8.626 26.194,-8.626 C27.765,-8.503 28.939,-7.130 28.816,-5.559 C28.757,-4.803 28.400,-4.102 27.823,-3.610 C27.823,-3.610 16.209,6.291 16.209,6.291 C15.391,6.988 15.035,8.085 15.286,9.130 C15.286,9.130 18.856,23.962 18.856,23.962 C19.225,25.494 18.282,27.035 16.750,27.404 C16.014,27.581 15.238,27.458 14.592,27.063 C14.592,27.063 1.564,19.082 1.564,19.082 C0.649,18.522 -0.501,18.522 -1.416,19.082 Z" />
  </svg>
);

export default function TopUpModal({ isOpen, onClose, user, onUpdateUser, inlineDesktop = false }) {
  const { lang } = useLanguage();
  const { resolvedTheme } = useTheme();
  const { selectionChanged, notificationSuccess, notificationError, impactMedium } = useHaptic();
  const isDesktop = useIsDesktop();
  const isLight = resolvedTheme === 'light';

  const [activeTab, setActiveTab] = useState('stars'); // 'stars' | 'promo' | 'quests'

  // Stars invoice state
  const [buyingStars, setBuyingStars] = useState(null);
  const [starsFeedback, setStarsFeedback] = useState(null);

  // Promo state
  const [promoInput, setPromoInput] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoMessage, setPromoMessage] = useState(null);

  // Native Telegram WebApp BackButton coordination & title sync (matches SettingsModal & SupportModal)
  useEffect(() => {
    if (!isOpen) return;

    const prevTitle = document.title;
    document.title = lang === 'ru' ? 'Баланс' : 'Balans';

    const tg = window.Telegram?.WebApp;
    if (tg?.BackButton) {
      const handleTelegramBack = () => {
        onClose();
      };

      try {
        tg.BackButton.show();
        tg.BackButton.onClick(handleTelegramBack);
      } catch (e) {
        console.warn('Telegram BackButton attach error in TopUpModal:', e);
      }

      return () => {
        document.title = prevTitle;
        try {
          tg.BackButton.offClick(handleTelegramBack);
          tg.BackButton.hide();
        } catch {}
      };
    }

    return () => {
      document.title = prevTitle;
    };
  }, [isOpen, onClose, lang]);

  // Keyboard Escape listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTabSwitch = (tab) => {
    if (tab !== activeTab) {
      selectionChanged();
      setActiveTab(tab);
      setStarsFeedback(null);
    }
  };

  const refreshBalanceAfterPayment = async (creditedNeurons) => {
    if (!user?.telegram_id) return;
    const initialBalance = Number(user?.balance || 0);

    // Poll briefly so webhook update from bot/handlers/payments.py reflects right away
    for (let attempt = 0; attempt < 3; attempt++) {
      await new Promise((r) => setTimeout(r, 450));
      try {
        const { data } = await getUserData(user.telegram_id);
        if (data && Number(data.balance) > initialBalance) {
          if (onUpdateUser) onUpdateUser({ ...user, ...data });
          return;
        }
      } catch {}
    }

    if (onUpdateUser) {
      onUpdateUser({ ...user, balance: initialBalance + creditedNeurons });
    }
  };

  const handleBuyStars = async (pkg) => {
    if (buyingStars !== null) return;
    impactMedium();
    setStarsFeedback(null);
    setBuyingStars(pkg.stars);

    try {
      const tg = window.Telegram?.WebApp;
      if (!tg || typeof tg.openInvoice !== 'function') {
        notificationError();
        setStarsFeedback({
          type: 'error',
          text: lang === 'ru'
            ? 'Оплата через Telegram Stars доступна внутри приложения Telegram.'
            : "Telegram Stars orqali to'lov faqat Telegram ilovasi ichida ishlaydi."
        });
        setBuyingStars(null);
        return;
      }

      const res = await createStarsInvoiceLink(pkg.id);
      if (!res?.ok || !res?.invoiceUrl) {
        notificationError();
        setStarsFeedback({
          type: 'error',
          text: res?.code === 'BOT_TOKEN_MISSING'
            ? (lang === 'ru'
                ? 'Счёт на оплату не настроен (отсутствует BOT_TOKEN на сервере).'
                : "To'lov schyotini yaratish uchun serverda BOT_TOKEN sozlanmagan.")
            : (res?.error || (lang === 'ru'
                ? 'Не удалось открыть счёт на оплату. Попробуйте позже.'
                : "To'lov schyotini ochib bo'lmadi. Keyinroq urinib ko'ring."))
        });
        setBuyingStars(null);
        return;
      }

      tg.openInvoice(res.invoiceUrl, async (status) => {
        setBuyingStars(null);
        if (status === 'paid') {
          notificationSuccess();
          setStarsFeedback({
            type: 'success',
            text: lang === 'ru'
              ? `+${pkg.neyrons.toLocaleString('ru-RU')} Нейронов зачислено!`
              : `+${pkg.neyrons.toLocaleString('ru-RU')} Neyron hisobingizga qo'shildi!`
          });
          await refreshBalanceAfterPayment(pkg.neyrons);
        } else if (status === 'failed') {
          notificationError();
          setStarsFeedback({
            type: 'error',
            text: lang === 'ru'
              ? 'Оплата не прошла. Попробуйте ещё раз.'
              : "To'lov amalga oshmadi. Qayta urinib ko'ring."
          });
        }
      });
    } catch (err) {
      notificationError();
      setStarsFeedback({
        type: 'error',
        text: err?.message || (lang === 'ru' ? 'Ошибка соединения' : 'Aloqa xatosi')
      });
      setBuyingStars(null);
    }
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    setPromoMessage(null);
    impactMedium();

    try {
      const res = await applyPromoCode(user?.telegram_id, promoInput.trim(), lang);
      if (res.success) {
        notificationSuccess();
        const unitLabel = lang === 'ru' ? 'Нейронов' : 'Neyron';
        const addedMsg = lang === 'ru'
          ? `+${res.bonus} ${unitLabel} зачислено!`
          : `+${res.bonus} ${unitLabel} qo'shildi!`;
        setPromoMessage({ type: 'success', text: res.message || addedMsg });
        if (onUpdateUser && res.bonus) {
          onUpdateUser({ ...user, balance: (user.balance || 0) + res.bonus });
        }
        setPromoInput('');
      } else {
        notificationError();
        setPromoMessage({
          type: 'error',
          text: res.message || (lang === 'ru' ? 'Неверный промокод' : 'Xato promo-kod')
        });
      }
    } catch (err) {
      notificationError();
      setPromoMessage({
        type: 'error',
        text: lang === 'ru' ? 'Ошибка соединения с сервером' : 'Server bilan aloqa uzildi'
      });
    } finally {
      setPromoLoading(false);
    }
  };

  const modalContent = (
    <motion.div
      initial={isDesktop && inlineDesktop ? { opacity: 0 } : { opacity: 0, scale: 0.98, x: isDesktop ? 15 : 0 }}
      animate={isDesktop && inlineDesktop ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0 }}
      exit={isDesktop && inlineDesktop ? { opacity: 0 } : { opacity: 0, scale: 0.98, x: isDesktop ? 15 : 0 }}
      transition={{ duration: 0.18 }}
      className={`${
        isDesktop && inlineDesktop
          ? 'w-full rounded-[36px] border shadow-lg overflow-hidden flex flex-col select-none'
          : isDesktop
          ? 'fixed z-10 flex flex-col select-none pointer-events-auto right-10 top-1/2 -translate-y-1/2 w-[420px] max-w-[420px] h-[min(720px,calc(100vh-60px))] rounded-[36px] border shadow-2xl overflow-hidden'
          : 'fixed inset-0 z-10 flex flex-col select-none pointer-events-auto'
      } ${
        isLight
          ? 'bg-[#F2F2F7] text-gray-900 border-black/10'
          : 'bg-[#121214] text-white border-white/10'
      }`}
    >
      {/* Header matching SettingsModal & SupportModal (centered between Telegram native controls on mobile) */}
      <div
        className={`relative px-4 pb-3 flex items-center justify-center border-b ${
          isLight ? 'border-black/5 bg-white/80' : 'border-white/5 bg-[#121214]/80'
        } backdrop-blur-xl shrink-0`}
        style={{
          paddingTop: isDesktop ? '16px' : 'max(calc(var(--safe-area-top, 0px) + 6px), 12px)'
        }}
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 font-bold shrink-0">
            <Wallet className="w-4 h-4 text-blue-400" />
          </div>
          <h3 className="font-extrabold text-base leading-tight text-center">
            {lang === 'ru' ? 'Баланс' : 'Balans'}
          </h3>
        </div>

        {/* Close Button (Desktop and Mobile Web; Telegram native BackButton handles inside Mini App) */}
        {(isDesktop || (typeof window !== 'undefined' && !window.Telegram?.WebApp?.initData)) && (
          <AppGlassButton
            material="clear"
            pull={false}
            type="button"
            onClick={onClose}
            aria-label={lang === 'ru' ? 'Закрыть' : 'Yopish'}
            className={`!absolute right-4 top-1/2 -translate-y-1/2 !w-8 !h-8 !p-0 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              isLight
                ? 'bg-black/5 hover:bg-black/10 text-gray-700'
                : 'bg-white/10 hover:bg-white/20 text-white/80 hover:text-white'
            }`}
          >
            <X className="!w-4 !h-4" />
          </AppGlassButton>
        )}
      </div>

      {/* Scrollable Compact Body (unified page scroll when inlineDesktop) */}
      <div
        className={isDesktop && inlineDesktop ? 'p-4 space-y-4' : 'flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar'}
        style={{
          paddingBottom: isDesktop && inlineDesktop ? '20px' : 'max(calc(var(--safe-area-bottom, 0px) + 24px), 32px)'
        }}
      >
        {/* Top Balance Overview & Tabs Card */}
        <div className={`p-4 rounded-[28px] border flex flex-col items-center ${
          isLight ? 'bg-white border-black/5 shadow-sm' : 'bg-[#1C1C1E] border-white/5 shadow-md'
        }`}>
          <div className="relative mb-2">
            <div className="absolute inset-0 bg-blue-500/20 blur-xl rounded-full" />
            <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-cyan-500/20 to-blue-600/25 border border-blue-400/35 flex items-center justify-center text-blue-400 shadow-lg relative">
              <NeuronSvgIcon className="w-7 h-7" />
            </div>
          </div>

          <h4 className={`font-bold text-base text-center ${isLight ? 'text-gray-900' : 'text-white'}`}>
            {lang === 'ru' ? 'Пополнение нейронов' : 'Neyronlarni xarid qilish'}
          </h4>
          <p className={`text-xs text-center mt-0.5 ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
            {lang === 'ru' ? 'Баланс: ' : 'Balans: '}
            <span className="text-blue-500 font-bold">
              {user?.balance?.toLocaleString('ru-RU') || 0} {lang === 'ru' ? 'Нейронов' : 'Neyron'}
            </span>
          </p>

          {/* Segmented 3 Tabs — Liquid Glass Tabs */}
          <div className="w-full mt-4">
            <GlassTabs
              aria-label={lang === 'ru' ? 'Способ пополнения' : "To'ldirish usuli"}
              value={activeTab}
              onValueChange={handleTabSwitch}
              size="md"
              className={`!w-full !grid !grid-cols-3 ${
                isLight ? 'bg-black/[0.06]' : 'bg-white/[0.08]'
              }`}
              highlightClassName={
                isLight ? 'bg-white shadow-sm' : 'bg-[#3A3A3C] shadow-sm'
              }
              activeItemClassName={
                isLight
                  ? 'text-[#1C1C1E] [[data-glass-traveling]_&]:text-[#6E6E73]'
                  : 'text-white [[data-glass-traveling]_&]:text-[#98989D]'
              }
              itemClassName={
                isLight
                  ? 'text-[#6E6E73] hover:text-[#1C1C1E]'
                  : 'text-[#98989D] hover:text-white'
              }
              options={[
                {
                  value: 'stars',
                  label: 'Stars',
                  icon: (
                    <TelegramStarIcon
                      className={`!w-3.5 !h-3.5 shrink-0 ${
                        activeTab === 'stars' ? 'text-amber-500' : 'text-amber-400'
                      }`}
                    />
                  ),
                },
                {
                  value: 'promo',
                  label: lang === 'ru' ? 'Промо' : 'Promo',
                  icon: <Ticket className="!w-3.5 !h-3.5 shrink-0" />,
                },
                {
                  value: 'quests',
                  label: lang === 'ru' ? 'Бесплатно' : 'Bepul',
                  icon: <Gift className="!w-3.5 !h-3.5 shrink-0" />,
                },
              ]}
            />
          </div>
        </div>

        {/* TAB 1: TELEGRAM STARS */}
        {activeTab === 'stars' && (
          <div className="space-y-3">
            {starsFeedback && (
              <div className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 border ${
                starsFeedback.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-red-500/15 text-red-400 border-red-500/30'
              }`}>
                {starsFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{starsFeedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {STARS_PACKAGES.map((pkg, idx) => {
                const isPkgLoading = buyingStars === pkg.stars;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={buyingStars !== null}
                    onClick={() => handleBuyStars(pkg)}
                    className={`border p-4 rounded-[24px] overflow-hidden flex flex-col items-center justify-center gap-2 transition-all active:scale-95 relative disabled:opacity-70 ${
                      isLight
                        ? 'bg-white hover:bg-gray-50 border-black/5 shadow-sm'
                        : 'bg-[#1C1C1E] hover:bg-[#242426] border-white/5 shadow-md'
                    }`}
                  >
                    {pkg.hit && (
                      <div className="absolute top-0 right-0 bg-red-500 text-white text-[9px] font-bold px-2.5 py-0.5 rounded-bl-xl rounded-tr-[24px]">
                        {lang === 'ru' ? 'ХИТ' : 'XIT'}
                      </div>
                    )}
                    <div className="w-10 h-10 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                      {isPkgLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                      ) : (
                        <NeuronSvgIcon className="w-5 h-5" />
                      )}
                    </div>
                    <div className={`font-bold text-sm ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      +{pkg.neyrons.toLocaleString('ru-RU')}
                    </div>
                    <div className={`bg-amber-500/15 border border-amber-500/30 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
                      isLight ? 'text-amber-600' : 'text-amber-400'
                    }`}>
                      <span>{pkg.stars}</span>
                      <TelegramStarIcon className={`w-3.5 h-3.5 ${isLight ? 'text-amber-500' : 'text-amber-400'}`} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: PROMO */}
        {activeTab === 'promo' && (
          <div className="space-y-4">
            <div className={`border p-5 rounded-[28px] flex flex-col gap-3 ${
              isLight ? 'bg-white border-black/5 shadow-sm' : 'bg-[#1C1C1E] border-white/5 shadow-md'
            }`}>
              <label className={`text-xs ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
                {lang === 'ru' ? 'Введите промокод:' : 'Promo-kodni kiriting:'}
              </label>
              <input
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder={lang === 'ru' ? 'ПРОМО КОД' : 'PROMO KOD'}
                className={`w-full border rounded-full p-3.5 font-bold tracking-wider text-center text-lg outline-none focus:border-[#007AFF] ${
                  isLight
                    ? 'bg-gray-100 border-black/10 text-gray-900 placeholder-gray-400'
                    : 'bg-[#2C2C2E] border-white/10 text-white placeholder-[#636366]'
                }`}
              />

              {promoMessage && (
                <div className={`p-3 rounded-full text-xs font-medium text-center ${
                  promoMessage.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-red-500/20 text-red-400 border border-red-500/30'
                }`}>
                  {promoMessage.text}
                </div>
              )}

              <AppGlassButton
                material="tinted"
                pull={false}
                type="button"
                onClick={handleApplyPromo}
                disabled={promoLoading || !promoInput.trim()}
                className="w-full !h-auto bg-[#007AFF] hover:bg-blue-600 disabled:opacity-50 text-white font-bold !py-3.5 rounded-full transition-all"
              >
                {promoLoading
                  ? (lang === 'ru' ? 'Проверка...' : 'Tekshirilmoqda...')
                  : (lang === 'ru' ? 'Активировать' : 'Faollashtirish')}
              </AppGlassButton>
            </div>
          </div>
        )}

        {/* TAB 3: BEPUL ("Tez kunlarda") */}
        {activeTab === 'quests' && (
          <div className={`border rounded-[28px] py-14 px-6 flex flex-col items-center justify-center text-center ${
            isLight ? 'bg-white border-black/5 shadow-sm' : 'bg-[#1C1C1E] border-white/5 shadow-md'
          }`}>
            <div className={`w-12 h-12 rounded-full border flex items-center justify-center mb-3 ${
              isLight
                ? 'bg-blue-500/10 border-blue-500/20 text-blue-500'
                : 'bg-white/5 border-white/10 text-[#8E8E93]'
            }`}>
              <Clock className="w-6 h-6" />
            </div>
            <p className={`text-sm font-semibold ${isLight ? 'text-gray-500' : 'text-[#8E8E93]'}`}>
              {lang === 'ru' ? 'Скоро' : 'Tez kunlarda'}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );

  if (isDesktop && inlineDesktop) {
    return modalContent;
  }

  return (
    <AnimatePresence>
      <div className={`fixed inset-0 z-[120] ${isDesktop ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        {isDesktop && (
          <div 
            onClick={onClose} 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity" 
          />
        )}
        {modalContent}
      </div>
    </AnimatePresence>
  );
}
