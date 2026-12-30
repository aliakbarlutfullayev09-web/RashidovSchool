import React, { useState } from 'react';
import { motion } from 'framer-motion';
import RashidovLogo from './RashidovLogo';
import TgsIcon from './TgsIcon';
import { GlassButton } from './liquid-glass/glass-button';
import { GlassTabs } from './liquid-glass/glass-tabs';
import menuUnblock from '../assets/stickers/menu_unblock.json';
import menuBot from '../assets/stickers/menu_bot.json';
import menuTelegram from '../assets/stickers/menu_telegram.json';

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME || 'rashidovschool_bot').replace(/^@/, '');
const BOT_DISPLAY_USERNAME = 'rashidovapp';
const CHANNEL_USERNAME = (import.meta.env.VITE_CHANNEL_USERNAME || 'rashidov_biologiya').replace(/^@/, '');

const BOT_URL = `https://t.me/${BOT_USERNAME}`;
const CHANNEL_URL = `https://t.me/${CHANNEL_USERNAME}`;

const LANG_OPTIONS = [
  { value: 'uz', label: 'O‘zbekcha' },
  { value: 'ru', label: 'Русский' },
];

function openTelegramUrl(url) {
  const tg = window.Telegram?.WebApp;
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export default function TelegramRequiredScreen({ isLight = true, lang = 'uz', onToggleLang }) {
  const isRu = lang === 'ru';
  const [hovered, setHovered] = useState(null);

  const copy = isRu
    ? {
        title: 'Откройте через Telegram-бот',
        botTitle: 'Открыть Telegram-бот',
        channelTitle: 'Наш Telegram-канал',
        langAria: 'Язык интерфейса',
      }
    : {
        title: 'Telegram bot orqali oching',
        botTitle: 'Telegram botni ochish',
        channelTitle: 'Rasmiy Telegram kanal',
        langAria: 'Interfeys tili',
      };

  const handleLinkClick = (url) => (e) => {
    if (window.Telegram?.WebApp?.openTelegramLink) {
      e.preventDefault();
      openTelegramUrl(url);
    }
  };

  const handleLangChange = (nextLang) => {
    if (typeof onToggleLang === 'function' && nextLang !== lang) {
      onToggleLang(nextLang);
    }
  };

  const glassButtonClass = `group relative !flex !w-full !h-14 !pl-2.5 !pr-4 !justify-start !items-center transition-colors duration-200 ${
    isLight
      ? 'bg-[#EFEFF4] hover:bg-[#007AFF] text-[#1C1C1E] hover:text-white shadow-[0_6px_20px_-10px_rgba(0,0,0,0.14)] hover:shadow-[0_12px_28px_-10px_rgba(0,122,255,0.65)]'
      : 'bg-[#2C2C2E] hover:bg-[#007AFF] text-white shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)] hover:shadow-[0_12px_28px_-10px_rgba(0,122,255,0.65)]'
  }`;

  const iconCircleClass = `w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 ${
    isLight
      ? 'bg-[#007AFF]/[0.12] group-hover:bg-white/[0.20]'
      : 'bg-[#0A84FF]/[0.20] group-hover:bg-white/[0.20]'
  }`;

  const subtitleClass = `text-[11.5px] font-medium leading-tight mt-0.5 truncate transition-colors duration-200 ${
    isLight
      ? 'text-[#6E6E73] group-hover:text-white/80'
      : 'text-[#98989D] group-hover:text-white/80'
  }`;

  return (
    <div
      className={`relative h-screen w-full flex flex-col items-center justify-center p-5 overflow-hidden select-none ${
        isLight ? 'bg-[#F2F2F7] text-[#1C1C1E]' : 'bg-[#000000] text-white'
      }`}
    >
      {/* Subtle ambient background glows */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[380px] h-[380px] rounded-full blur-[110px] ${
          isLight ? 'bg-[#007AFF]/[0.16]' : 'bg-[#007AFF]/[0.24]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-28 right-1/2 translate-x-1/2 w-[340px] h-[340px] rounded-full blur-[110px] ${
          isLight ? 'bg-[#5856D6]/[0.10]' : 'bg-[#5856D6]/[0.16]'
        }`}
      />

      {/* Top brand bar */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mb-6 flex items-center justify-center"
      >
        <RashidovLogo className="h-8" />
      </motion.div>

      {/* Main glass card: concentric with p-4 (16px) + pill button radius 28px = 44px */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={`relative z-10 w-full max-w-[360px] rounded-[44px] border p-4 pt-7 backdrop-blur-2xl ${
          isLight
            ? 'bg-white/88 border-black/[0.06] shadow-[0_24px_60px_-20px_rgba(15,23,42,0.14)]'
            : 'bg-[#1C1C1E]/88 border-white/[0.10] shadow-[0_28px_70px_-20px_rgba(0,0,0,0.85)]'
        }`}
      >
        {/* Hero animated .tgs icon & title */}
        <div className="flex flex-col items-center text-center px-3 mb-6">
          <div
            onMouseEnter={() => setHovered('hero')}
            onMouseLeave={() => setHovered((prev) => (prev === 'hero' ? null : prev))}
            className={`w-[72px] h-[72px] rounded-full flex items-center justify-center mb-4 border cursor-default transition-transform duration-200 hover:scale-105 ${
              isLight
                ? 'bg-[#FF3B30]/[0.09] border-[#FF3B30]/[0.14] shadow-[0_12px_28px_-12px_rgba(255,59,48,0.35)]'
                : 'bg-[#FF453A]/[0.14] border-[#FF453A]/[0.24] shadow-[0_12px_30px_-12px_rgba(255,69,58,0.45)]'
            }`}
          >
            <TgsIcon
              animationData={menuUnblock}
              color={isLight ? '#FF3B30' : '#FF453A'}
              className="w-11 h-11"
              autoplay={true}
              loop={true}
              playing={hovered === 'hero'}
            />
          </div>

          <h1 className="text-[21px] leading-[1.25] font-bold tracking-[-0.02em]">
            {copy.title}
          </h1>
        </div>

        {/* Liquid Glass pill buttons: h-14 (r=28px) + pl-2.5 (10px) -> inner icon w-9 h-9 (r=18px) */}
        <div className="flex flex-col gap-2.5">
          <GlassButton
            asChild
            material="tinted"
            size="lg"
            pull={true}
            className={glassButtonClass}
          >
            <a
              href={BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleLinkClick(BOT_URL)}
              onMouseEnter={() => setHovered('bot')}
              onMouseLeave={() => setHovered((prev) => (prev === 'bot' ? null : prev))}
              onFocus={() => setHovered('bot')}
              onBlur={() => setHovered((prev) => (prev === 'bot' ? null : prev))}
            >
              <span className="relative z-10 flex items-center gap-3 w-full min-w-0">
                <span className={iconCircleClass}>
                  <TgsIcon
                    animationData={menuBot}
                    color={isLight ? '#007AFF' : '#64D2FF'}
                    className="w-[22px] h-[22px] transition-[filter] duration-200 group-hover:brightness-0 group-hover:invert"
                    autoplay={false}
                    loop={true}
                    playing={hovered === 'bot'}
                  />
                </span>
                <span className="flex flex-col items-start min-w-0 text-left">
                  <span className="text-[14.5px] font-semibold leading-tight truncate">
                    {copy.botTitle}
                  </span>
                  <span className={subtitleClass}>
                    @{BOT_DISPLAY_USERNAME}
                  </span>
                </span>
              </span>
            </a>
          </GlassButton>

          <GlassButton
            asChild
            material="tinted"
            size="lg"
            pull={true}
            className={glassButtonClass}
          >
            <a
              href={CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleLinkClick(CHANNEL_URL)}
              onMouseEnter={() => setHovered('channel')}
              onMouseLeave={() => setHovered((prev) => (prev === 'channel' ? null : prev))}
              onFocus={() => setHovered('channel')}
              onBlur={() => setHovered((prev) => (prev === 'channel' ? null : prev))}
            >
              <span className="relative z-10 flex items-center gap-3 w-full min-w-0">
                <span className={iconCircleClass}>
                  <TgsIcon
                    animationData={menuTelegram}
                    color={isLight ? '#007AFF' : '#64D2FF'}
                    className="w-[22px] h-[22px] transition-[filter] duration-200 group-hover:brightness-0 group-hover:invert"
                    autoplay={false}
                    loop={true}
                    playing={hovered === 'channel'}
                  />
                </span>
                <span className="flex flex-col items-start min-w-0 text-left">
                  <span className="text-[14.5px] font-semibold leading-tight truncate">
                    {copy.channelTitle}
                  </span>
                  <span className={subtitleClass}>
                    @{CHANNEL_USERNAME}
                  </span>
                </span>
              </span>
            </a>
          </GlassButton>
        </div>

        {/* Liquid Glass Tabs language switcher */}
        {typeof onToggleLang === 'function' && (
          <div className="mt-4 pt-1 flex justify-center">
            <GlassTabs
              aria-label={copy.langAria}
              value={lang}
              onValueChange={handleLangChange}
              options={LANG_OPTIONS}
              size="sm"
              className={isLight ? 'bg-black/[0.05]' : 'bg-white/[0.08]'}
              highlightClassName={isLight ? 'bg-white shadow-sm' : 'bg-[#3A3A3C] shadow-sm'}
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
            />
          </div>
        )}
      </motion.div>
    </div>
  );
}
