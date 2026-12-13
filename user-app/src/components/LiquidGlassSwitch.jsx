import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Lightweight Liquid Glass Switch inspired by liquidglass.onemorethink.dev/r/switch.
 * Features an iOS-proportioned capsule knob that swells into a clear glass lens
 * while pressed, dragged, or travelling across the track — runs at 60fps in Telegram WebViews.
 */
export default function LiquidGlassSwitch({
  checked = false,
  onChange,
  isLight = false,
  disabled = false,
  color = '#34C759',
  ariaLabel,
}) {
  const [isPressed, setIsPressed] = useState(false);
  const [isTravelling, setIsTravelling] = useState(false);
  const dragRef = useRef({ active: false, startX: 0, moved: false });
  const travelTimerRef = useRef(null);

  const triggerTravelLens = () => {
    if (travelTimerRef.current) clearTimeout(travelTimerRef.current);
    setIsTravelling(true);
    travelTimerRef.current = setTimeout(() => {
      setIsTravelling(false);
    }, 260);
  };

  const toggle = () => {
    if (disabled) return;
    triggerTravelLens();
    onChange?.(!checked);
  };

  const handlePointerDown = (e) => {
    if (disabled) return;
    setIsPressed(true);
    dragRef.current = { active: true, startX: e.clientX, moved: false };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active || disabled) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragRef.current.moved = true;
    }
    if (dx > 12 && !checked) {
      dragRef.current.startX = e.clientX;
      triggerTravelLens();
      onChange?.(true);
    } else if (dx < -12 && checked) {
      dragRef.current.startX = e.clientX;
      triggerTravelLens();
      onChange?.(false);
    }
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    setIsPressed(false);
    if (!wasMoved) {
      toggle();
    }
  };

  const handlePointerCancel = () => {
    dragRef.current.active = false;
    setIsPressed(false);
  };

  const isLens = isPressed || isTravelling;
  // Track: 58x30px, Resting knob: 34x24px (iOS 26 elongated proportions)
  const knobOffsetX = checked ? 18 : 0;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle();
        }
      }}
      className="relative inline-flex items-center w-[58px] h-[30px] rounded-full p-[3px] shrink-0 select-none touch-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/60 disabled:opacity-50"
      style={{
        backgroundColor: checked ? color : isLight ? 'rgba(120, 120, 128, 0.28)' : 'rgba(120, 120, 128, 0.44)',
        boxShadow: isLight
          ? 'inset 0 1px 2px rgba(0,0,0,0.12)'
          : 'inset 0 1px 3px rgba(0,0,0,0.35)',
        transition: 'background-color 220ms ease',
      }}
    >
      {/* Subtle track inner gloss */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background: checked
            ? 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 55%)'
            : 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 50%)',
        }}
      />

      {/* Liquid Glass Capsule Knob / Swelling Lens */}
      <motion.span
        aria-hidden="true"
        animate={{
          x: knobOffsetX,
          scaleX: isLens ? 1.24 : 1,
          scaleY: isLens ? 1.32 : 1,
        }}
        transition={{
          x: { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 },
          scaleX: { type: 'spring', stiffness: 520, damping: 26 },
          scaleY: { type: 'spring', stiffness: 520, damping: 26 },
        }}
        className="relative z-10 block w-[34px] h-[24px] rounded-full will-change-transform"
        style={{
          background: isLens
            ? 'linear-gradient(160deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.16) 45%, rgba(255,255,255,0.34) 100%)'
            : 'linear-gradient(180deg, #FFFFFF 0%, rgba(248,249,252,0.96) 100%)',
          backdropFilter: isLens ? 'blur(4px) saturate(180%)' : 'none',
          WebkitBackdropFilter: isLens ? 'blur(4px) saturate(180%)' : 'none',
          border: isLens
            ? '1px solid rgba(255,255,255,0.85)'
            : '0.5px solid rgba(255,255,255,0.9)',
          boxShadow: isLens
            ? '0 6px 18px rgba(0,0,0,0.22), inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -2px 4px rgba(0,0,0,0.12)'
            : '0 2px 6px rgba(0,0,0,0.22), 0 1px 1px rgba(0,0,0,0.1), inset 0 1px 1px rgba(255,255,255,1)',
        }}
      >
        {/* Top specular glass glint */}
        <span
          className="pointer-events-none absolute left-1.5 right-1.5 top-[2px] h-[45%] rounded-full"
          style={{
            background: isLens
              ? 'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.08) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0) 100%)',
          }}
        />
      </motion.span>
    </button>
  );
}
