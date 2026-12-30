import React from 'react';
import { motion } from 'framer-motion';

const BACK_DIE_PATH =
  'M38.21 13.14L63.16 13.14C64.67 13.14 65.91 14.39 65.91 15.89C65.91 17.4 64.67 18.64 63.16 18.64L38.66 18.64C33.39 18.64 31.25 18.66 29.55 19.09C24.17 20.42 19.96 24.64 18.62 30.02C18.2 31.72 18.18 33.86 18.18 39.13L18.18 63.28C18.18 64.78 16.94 66.03 15.43 66.03C13.92 66.03 12.68 64.78 12.68 63.28L12.68 38.68C12.68 34 12.68 31.13 13.28 28.69C15.11 21.34 20.87 15.57 28.23 13.75C30.66 13.14 33.53 13.14 38.21 13.14Z';

const FRONT_DIE_OUTER =
  'M41.32 23.82L70.29 23.82C73.14 23.82 75.07 23.82 76.73 24.23C81.74 25.48 85.67 29.4 86.91 34.41C87.32 36.07 87.32 38.01 87.32 40.85L87.32 69.83C87.32 72.67 87.32 74.6 86.91 76.27C85.67 81.27 81.74 85.2 76.73 86.44C75.07 86.86 73.14 86.86 70.29 86.85L41.32 86.85C38.47 86.85 36.54 86.86 34.88 86.44C29.87 85.2 25.94 81.27 24.7 76.27C24.29 74.6 24.29 72.67 24.29 69.83L24.29 40.85C24.29 38.01 24.29 36.08 24.7 34.41C25.94 29.4 29.87 25.48 34.88 24.23C36.54 23.82 38.47 23.82 41.32 23.82Z';

const FRONT_DIE_INNER =
  'M41.71 29.32C38.32 29.32 37.12 29.34 36.2 29.57C33.17 30.33 30.79 32.7 30.04 35.74C29.81 36.66 29.79 37.85 29.79 41.25L29.79 69.43C29.79 72.82 29.81 74.02 30.04 74.94C30.79 77.97 33.17 80.35 36.2 81.11C37.12 81.34 38.32 81.36 41.71 81.36L69.89 81.36C73.29 81.36 74.48 81.34 75.41 81.11C78.44 80.35 80.82 77.97 81.57 74.94C81.8 74.02 81.82 72.82 81.82 69.43L81.82 41.25C81.82 37.86 81.8 36.66 81.57 35.74C80.82 32.7 78.44 30.33 75.41 29.57C74.48 29.34 73.29 29.32 69.9 29.32L41.71 29.32Z';

const PIPS = [
  { cx: 43.11, cy: 42.65, frames: [1, 0, 1, 0, 1] }, // top-left
  { cx: 68.5, cy: 42.65, frames: [1, 0, 1, 1, 1] }, // top-right
  { cx: 55.8, cy: 55.34, frames: [1, 1, 0, 1, 1] }, // center
  { cx: 43.11, cy: 68.03, frames: [1, 0, 1, 1, 1] }, // bottom-left
  { cx: 68.5, cy: 68.03, frames: [1, 0, 1, 0, 1] }, // bottom-right
];

/**
 * Exact vector shapes extracted from the uploaded dice .tgs sticker.
 * Stays static on mount and plays a tactile double-die tumble + pip roll
 * strictly when `playKey` increments (on click).
 */
export default function DiceIcon({ className = 'w-4 h-4', playKey = 0 }) {
  const play = playKey > 0;

  return (
    <motion.svg
      key={playKey}
      viewBox="8 8 84 84"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={{ transformOrigin: '50% 50%' }}
      initial={play ? { rotate: 0, y: 0, scale: 1 } : false}
      animate={
        play
          ? {
              rotate: [0, -18, 360],
              y: [0, -5, 1.5, 0],
              scale: [1, 1.22, 0.92, 1.06, 1],
            }
          : { rotate: 0, y: 0, scale: 1 }
      }
      transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Back peeking die frame — snaps apart slightly during the roll */}
      <motion.path
        d={BACK_DIE_PATH}
        fill="currentColor"
        initial={play ? { x: 0, y: 0, opacity: 1 } : false}
        animate={
          play
            ? { x: [0, -5, 2, 0], y: [0, -5, 2, 0], opacity: [1, 0.5, 1] }
            : { x: 0, y: 0, opacity: 1 }
        }
        transition={{ duration: 0.54, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Front die rounded-square frame */}
      <path
        d={`${FRONT_DIE_OUTER} ${FRONT_DIE_INNER}`}
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
      />

      {/* 5 circular pips cycling faces (5 → 1 → 4 → 3 → 5) while tumbling */}
      {PIPS.map((pip, idx) => (
        <motion.circle
          key={idx}
          cx={pip.cx}
          cy={pip.cy}
          r={4.29}
          fill="currentColor"
          style={{ transformOrigin: `${pip.cx}px ${pip.cy}px` }}
          initial={play ? { opacity: 1, scale: 1 } : false}
          animate={
            play
              ? {
                  opacity: pip.frames,
                  scale: pip.frames.map((v) => (v ? 1 : 0.35)),
                }
              : { opacity: 1, scale: 1 }
          }
          transition={{ duration: 0.54, ease: 'easeInOut' }}
        />
      ))}
    </motion.svg>
  );
}
