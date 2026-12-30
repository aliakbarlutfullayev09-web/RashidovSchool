import React, { useEffect, useState } from 'react';
import TgsIcon from './TgsIcon';
import loadingSpinner from '../assets/stickers/loading_spinner.json';

export default function LoadingScreen({ isLight = true, lang = 'uz' }) {
  const [dotCount, setDotCount] = useState(1);

  useEffect(() => {
    const timer = setInterval(() => {
      setDotCount((prev) => (prev >= 3 ? 1 : prev + 1));
    }, 420);
    return () => clearInterval(timer);
  }, []);

  const label = lang === 'ru' ? 'Загрузка' : 'Yuklanmoqda';
  const dots = '.'.repeat(dotCount);

  return (
    <div
      className={`h-screen w-full flex items-center justify-center p-6 text-center select-none ${
        isLight ? 'bg-[#F2F2F7] text-[#1C1C1E]' : 'bg-[#000000] text-white'
      }`}
    >
      <div className="flex flex-col items-center">
        <TgsIcon
          animationData={loadingSpinner}
          color={isLight ? '#007AFF' : '#0A84FF'}
          className="w-14 h-14 mb-4"
          autoplay={true}
          loop={true}
        />
        <h2 className="text-xl font-bold tracking-[-0.02em] mb-1">Rashidov School</h2>
        <p
          className={`text-xs font-medium flex items-center justify-center ${
            isLight ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
          }`}
        >
          <span>{label}</span>
          <span aria-hidden="true" className="inline-block w-[14px] text-left">
            {dots}
          </span>
        </p>
      </div>
    </div>
  );
}
