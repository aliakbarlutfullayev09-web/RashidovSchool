import React from 'react';
import { motion } from 'framer-motion';

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Animated Sun icon for the Yorug‘ (Light) theme option.
 * Bursts rays outward and rotates 45° with a crisp spring pop when activated/clicked.
 */
export function AnimatedSunIcon({
  playKey = 0,
  isActive = false,
  className = 'w-3.5 h-3.5',
}) {
  const color = 'currentColor';
  const play = playKey > 0;

  return (
    <motion.svg
      key={playKey}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      initial={play ? { scale: 0.9 } : false}
      animate={play ? { scale: [0.9, 1.18, 0.95, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Core disc */}
      <motion.circle
        cx="12"
        cy="12"
        r="4"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        style={{ transformOrigin: '12px 12px' }}
        initial={play ? { scale: 0.8 } : false}
        animate={play ? { scale: [0.8, 1.16, 0.96, 1] } : { scale: 1 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* 8 rotating bursting rays */}
      <motion.g
        style={{ transformOrigin: '12px 12px' }}
        initial={play ? { rotate: 0, scale: 0.65, opacity: 0.45 } : false}
        animate={
          play
            ? { rotate: [0, 45], scale: [0.65, 1.18, 0.96, 1], opacity: [0.45, 1] }
            : { rotate: 0, scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
      >
        {RAYS.map((angle) => {
          const rad = (angle * Math.PI) / 180;
          const x1 = 12 + Math.cos(rad) * 6.8;
          const y1 = 12 + Math.sin(rad) * 6.8;
          const x2 = 12 + Math.cos(rad) * 9.3;
          const y2 = 12 + Math.sin(rad) * 9.3;
          return (
            <line
              key={angle}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              stroke={color}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          );
        })}
      </motion.g>
    </motion.svg>
  );
}

/**
 * Animated Moon icon for the Tungi (Dark) theme option.
 * Gently rocks the crescent and twinkles two tiny stars when activated/clicked.
 */
export function AnimatedMoonIcon({
  playKey = 0,
  isActive = false,
  className = 'w-3.5 h-3.5',
}) {
  const color = isActive ? '#60A5FA' : 'currentColor';
  const play = playKey > 0;

  return (
    <motion.svg
      key={playKey}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={{ transformOrigin: '12px 12px' }}
      initial={play ? { rotate: 0, scale: 0.9 } : false}
      animate={
        play
          ? { rotate: [0, -24, 10, -4, 0], scale: [0.9, 1.15, 0.96, 1] }
          : { rotate: 0, scale: 1 }
      }
      transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Crescent moon */}
      <path
        d="M20.2 14.3A8.2 8.2 0 0 1 9.7 3.8a8.2 8.2 0 1 0 10.5 10.5Z"
        fill={color}
        fillOpacity={isActive ? '0.2' : '0'}
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Twinkling star 1 */}
      <motion.path
        d="M17.5 4.2L18 5.7L19.5 6.2L18 6.7L17.5 8.2L17 6.7L15.5 6.2L17 5.7L17.5 4.2Z"
        fill={color}
        style={{ transformOrigin: '17.5px 6.2px' }}
        initial={play ? { scale: 0, opacity: 0 } : false}
        animate={
          play
            ? { scale: [0, 1.35, 0.85, 1], opacity: [0, 1, 0.7, isActive ? 1 : 0] }
            : { scale: isActive ? 1 : 0, opacity: isActive ? 1 : 0 }
        }
        transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Twinkling star 2 */}
      <motion.circle
        cx="20.2"
        cy="9.2"
        r="0.9"
        fill={color}
        style={{ transformOrigin: '20.2px 9.2px' }}
        initial={play ? { scale: 0, opacity: 0 } : false}
        animate={
          play
            ? { scale: [0, 1.4, 0.85, 1], opacity: [0, 1, 0.65, isActive ? 0.9 : 0] }
            : { scale: isActive ? 0.9 : 0, opacity: isActive ? 0.9 : 0 }
        }
        transition={{ duration: 0.45, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      />
    </motion.svg>
  );
}
