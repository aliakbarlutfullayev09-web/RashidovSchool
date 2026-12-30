import React from 'react';

/**
 * Crisp 3D isometric 6-sided playing die SVG (pips 1, 2, 3 on visible faces)
 * representing random generation (1–6).
 */
export default function DiceIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Top face (1 pip) */}
      <path
        d="M12 2.4L20.5 7.2L12 12L3.5 7.2L12 2.4Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Left face (2 pips) */}
      <path
        d="M3.5 7.2L12 12V21.6L3.5 16.8V7.2Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Right face (3 pips) */}
      <path
        d="M20.5 7.2L12 12V21.6L20.5 16.8V7.2Z"
        fill="currentColor"
        fillOpacity="0.24"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Face 1: 1 pip */}
      <circle cx="12" cy="7.2" r="1.25" fill="currentColor" />
      {/* Face 2: 2 pips */}
      <circle cx="6.2" cy="11.6" r="1.05" fill="currentColor" />
      <circle cx="9.2" cy="16.8" r="1.05" fill="currentColor" />
      {/* Face 3: 3 pips */}
      <circle cx="14.5" cy="16.8" r="0.98" fill="currentColor" />
      <circle cx="16.25" cy="14.2" r="0.98" fill="currentColor" />
      <circle cx="18" cy="11.6" r="0.98" fill="currentColor" />
    </svg>
  );
}
