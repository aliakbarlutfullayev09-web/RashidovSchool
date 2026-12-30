import React from 'react';
import { motion } from 'framer-motion';

// Matches the exact 29-frame (~0.48s) spring bounce curve of the Telegram #0A84FF .tgs icons
const TG_TRANSITION = {
  duration: 0.48,
  times: [0, 0.34, 0.69, 1],
  ease: [0.4, 0, 0.2, 1],
};
const TG_BLUE = '#0A84FF';

function TestlarSvg({ play, color }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-full h-full"
      initial={play ? { scale: 1 } : false}
      animate={play ? { scale: [1, 1.18, 0.92, 1.05, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeInOut' }}
    >
      {/* Clipboard body */}
      <rect
        x="5"
        y="4.5"
        width="14"
        height="16.5"
        rx="2.6"
        stroke={color}
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      {/* Top clip */}
      <motion.rect
        x="8.7"
        y="2.7"
        width="6.6"
        height="3.2"
        rx="1.2"
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        initial={play ? { y: 0 } : false}
        animate={play ? { y: [0, -2, 0.6, 0] } : { y: 0 }}
        transition={TG_TRANSITION}
      />
      {/* Animated checklist rows (trim path draw effect like Lottie Trim Paths) */}
      <motion.path
        d="M8.5 10.5H15.5"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        initial={play ? { pathLength: 0.15 } : false}
        animate={play ? { pathLength: [0.15, 1] } : { pathLength: 1 }}
        transition={{ duration: 0.32, ease: 'easeOut' }}
      />
      <motion.path
        d="M8.5 14H15.5"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        initial={play ? { pathLength: 0.1 } : false}
        animate={play ? { pathLength: [0.1, 1] } : { pathLength: 1 }}
        transition={{ duration: 0.36, delay: 0.06, ease: 'easeOut' }}
      />
      <motion.path
        d="M8.5 17.5H12.8"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        initial={play ? { pathLength: 0.1 } : false}
        animate={play ? { pathLength: [0.1, 1] } : { pathLength: 1 }}
        transition={{ duration: 0.34, delay: 0.12, ease: 'easeOut' }}
      />
    </motion.svg>
  );
}

function PromokodSvg({ play, color }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-full h-full"
      style={{ transformOrigin: '12px 12px' }}
      initial={play ? { scale: 1, rotate: 0 } : false}
      animate={
        play
          ? { scale: [1, 1.18, 0.92, 1.05, 1], rotate: [0, -12, 9, -4, 0] }
          : { scale: 1, rotate: 0 }
      }
      transition={{ duration: 0.5, ease: 'easeInOut' }}
    >
      {/* Ticket outline */}
      <path
        d="M3.5 8.5C3.5 7.4 4.4 6.5 5.5 6.5H18.5C19.6 6.5 20.5 7.4 20.5 8.5V10.1C19.45 10.1 18.6 10.95 18.6 12C18.6 13.05 19.45 13.9 20.5 13.9V15.5C20.5 16.6 19.6 17.5 18.5 17.5H5.5C4.4 17.5 3.5 16.6 3.5 15.5V13.9C4.55 13.9 5.4 13.05 5.4 12C5.4 10.95 4.55 10.1 3.5 10.1V8.5Z"
        stroke={color}
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      {/* Perforation line */}
      <motion.path
        d="M9.5 7.5V16.5"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="1.6 2.2"
        initial={play ? { opacity: 1, y: 0 } : false}
        animate={play ? { opacity: [1, 0.25, 1], y: [0, -1, 0.8, 0] } : { opacity: 1, y: 0 }}
        transition={TG_TRANSITION}
      />
      {/* Right discount percent sign spins cleanly */}
      <motion.g
        style={{ transformOrigin: '14.6px 12px' }}
        initial={play ? { rotate: 0, scale: 1 } : false}
        animate={play ? { rotate: [0, 180], scale: [1, 1.3, 1] } : { rotate: 0, scale: 1 }}
        transition={TG_TRANSITION}
      >
        <path
          d="M13 13.6L16.2 10.4"
          stroke={color}
          strokeWidth="1.55"
          strokeLinecap="round"
        />
        <circle cx="13" cy="10.4" r="0.95" fill={color} />
        <circle cx="16.2" cy="13.6" r="0.95" fill={color} />
      </motion.g>
    </motion.svg>
  );
}

function GuruhlarSvg({ play, color }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-full h-full"
      initial={play ? { scale: 1 } : false}
      animate={play ? { scale: [1, 1.18, 0.92, 1.05, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeInOut' }}
    >
      {/* School roof bounces up slightly */}
      <motion.path
        d="M3.5 10.5L12 5L20.5 10.5"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={play ? { y: 0 } : false}
        animate={play ? { y: [0, -2.2, 0.6, 0] } : { y: 0 }}
        transition={TG_TRANSITION}
      />
      {/* Flag on top sways */}
      <motion.g
        style={{ transformOrigin: '12px 5px' }}
        initial={play ? { rotate: 0 } : false}
        animate={play ? { rotate: [0, -18, 14, -6, 0] } : { rotate: 0 }}
        transition={{ duration: 0.5, ease: 'easeInOut' }}
      >
        <path d="M12 5V2.3" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M12 2.5L15 3.4L12 4.3" fill={color} fillOpacity="0.3" stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
      </motion.g>
      {/* Building walls */}
      <path
        d="M5.5 10.2V19.2C5.5 19.65 5.85 20 6.3 20H17.7C18.15 20 18.5 19.65 18.5 19.2V10.2"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Door pops softly */}
      <motion.path
        d="M10.2 20V15.6C10.2 14.9 10.75 14.3 11.5 14.3H12.5C13.25 14.3 13.8 14.9 13.8 15.6V20"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ transformOrigin: '12px 20px' }}
        initial={play ? { scaleY: 1 } : false}
        animate={play ? { scaleY: [1, 1.18, 0.9, 1] } : { scaleY: 1 }}
        transition={TG_TRANSITION}
      />
      {/* Center clock window */}
      <motion.circle
        cx="12"
        cy="11"
        r="1.15"
        fill={color}
        style={{ transformOrigin: '12px 11px' }}
        initial={play ? { scale: 1 } : false}
        animate={play ? { scale: [1, 1.45, 0.85, 1] } : { scale: 1 }}
        transition={TG_TRANSITION}
      />
    </motion.svg>
  );
}

function AloqaSvg({ play, color }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-full h-full"
      initial={play ? { scale: 1 } : false}
      animate={play ? { scale: [1, 1.18, 0.92, 1.05, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeInOut' }}
    >
      {/* Headband flexes slightly */}
      <motion.path
        d="M4.5 14V12C4.5 7.86 7.86 4.5 12 4.5C16.14 4.5 19.5 7.86 19.5 12V14"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        initial={play ? { y: 0 } : false}
        animate={play ? { y: [0, -1.6, 0.5, 0] } : { y: 0 }}
        transition={TG_TRANSITION}
      />
      {/* Left earcup pulses */}
      <motion.rect
        x="3.6"
        y="12.5"
        width="3.6"
        height="6.4"
        rx="1.6"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeWidth="1.6"
        style={{ transformOrigin: '5.4px 15.7px' }}
        initial={play ? { x: 0, scaleY: 1 } : false}
        animate={play ? { x: [0, -1.4, 0.6, 0], scaleY: [1, 1.18, 0.92, 1] } : { x: 0, scaleY: 1 }}
        transition={TG_TRANSITION}
      />
      {/* Right earcup pulses */}
      <motion.rect
        x="16.8"
        y="12.5"
        width="3.6"
        height="6.4"
        rx="1.6"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeWidth="1.6"
        style={{ transformOrigin: '18.6px 15.7px' }}
        initial={play ? { x: 0, scaleY: 1 } : false}
        animate={play ? { x: [0, 1.4, -0.6, 0], scaleY: [1, 1.18, 0.92, 1] } : { x: 0, scaleY: 1 }}
        transition={TG_TRANSITION}
      />
      {/* Subtle sound pulse dot */}
      <motion.circle
        cx="12"
        cy="15.7"
        r="1.2"
        fill={color}
        style={{ transformOrigin: '12px 15.7px' }}
        initial={play ? { opacity: 0, scale: 0.4 } : false}
        animate={play ? { opacity: [0, 1, 0.4, 0], scale: [0.4, 1.9, 1, 0.4] } : { opacity: 0, scale: 0.4 }}
        transition={TG_TRANSITION}
      />
    </motion.svg>
  );
}

const CUSTOM_SVGS = {
  tests: TestlarSvg,
  promo: PromokodSvg,
  groups: GuruhlarSvg,
  support: AloqaSvg,
};

/**
 * Telegram-style click-triggered animated icons.
 * Active tab renders in Telegram blue (#0A84FF); inactive tabs inherit `currentColor`.
 * Animates strictly on click via `playKey` increment (never skipped by `initial={false}`).
 */
export default function AnimatedSidebarIcon({
  id,
  Icon,
  playKey = 0,
  isActive = false,
  className = 'w-[21px] h-[21px]',
  strokeWidth = 1.75,
}) {
  const CustomSvg = CUSTOM_SVGS[id];
  const color = isActive ? TG_BLUE : 'currentColor';

  if (CustomSvg) {
    return (
      <span
        key={playKey}
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        aria-hidden="true"
      >
        <CustomSvg play={playKey > 0} color={color} />
      </span>
    );
  }

  // Settings gear: smooth notch turn + Telegram spring bounce
  if (playKey <= 0) {
    return (
      <span className="inline-flex items-center justify-center shrink-0">
        <Icon className={className} strokeWidth={strokeWidth} />
      </span>
    );
  }

  return (
    <motion.span
      key={playKey}
      className="inline-flex items-center justify-center shrink-0 origin-center"
      initial={{ scale: 1, rotate: 0 }}
      animate={{ scale: [1, 1.15, 0.94, 1], rotate: [0, 120] }}
      transition={TG_TRANSITION}
    >
      <Icon className={className} strokeWidth={strokeWidth} />
    </motion.span>
  );
}
