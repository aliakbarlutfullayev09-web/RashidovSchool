import React, { useEffect, useRef, useState } from 'react';
import { rubberBand, stepSpring, type Spring } from './engine';
import { DATE_REEL, type ReelOption } from './glass-reel-picker';

const SIDE = 3;
const NODES = SIDE * 2 + 1;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const HORIZONTAL_REEL = {
  col: 132,
  height: 48,
  angle: (22 * Math.PI) / 180,
  radius: 2.35,
  depth: 3.6,
  fade: 1.55,
  drag: 82,
  friction: DATE_REEL.friction,
  spring: { omega: 13.5, zeta: 0.86 },
  set: { omega: 12.75, zeta: 0.92 },
  stretch: DATE_REEL.stretch,
  wheel: 70,
  wheelSpring: DATE_REEL.wheelSpring,
};

type MotionMode = 'rest' | 'drag' | 'glide' | 'wheel' | 'spring';

export type HorizontalGlassReelProps = {
  options: ReelOption[];
  value: string;
  onChange: (value: string) => void;
  isLight: boolean;
  onSelectTick?: () => void;
  className?: string;
  'aria-label'?: string;
};

/**
 * Horizontal 3D cylindrical Liquid Glass reel picker powered by the exact
 * DATE_REEL spring, inertia, rubber-band, and masked glass lens optics.
 */
export default function HorizontalGlassReel({
  options,
  value,
  onChange,
  isLight,
  onSelectTick,
  className = '',
  'aria-label': ariaLabel,
}: HorizontalGlassReelProps) {
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const trackNodesRef = useRef<(HTMLDivElement | null)[]>([]);
  const lensNodesRef = useRef<(HTMLDivElement | null)[]>([]);
  const [isMoving, setIsMoving] = useState(false);
  const shownRef = useRef<string[]>(new Array(NODES * 2).fill(''));
  const optionsRef = useRef(options);
  const onChangeRef = useRef(onChange);
  const onTickRef = useRef(onSelectTick);
  optionsRef.current = options;
  onChangeRef.current = onChange;
  onTickRef.current = onSelectTick;

  const stateRef = useRef<{
    pos: number;
    target: number;
    spring: Spring;
    motion: MotionMode;
    pace: { omega: number; zeta: number };
    rate: number;
    wheelTarget: number;
    wheelIdle: number;
    commit: boolean;
    lastIndex: number;
    raf: number;
    lastTime: number;
    dragging: boolean;
    dragStartX: number;
    dragStartPos: number;
    samples: { x: number; t: number }[];
  }>({
    pos: selectedIndex,
    target: selectedIndex,
    spring: { x: selectedIndex, v: 0 },
    motion: 'rest',
    pace: HORIZONTAL_REEL.spring,
    rate: HORIZONTAL_REEL.friction,
    wheelTarget: selectedIndex,
    wheelIdle: 0,
    commit: false,
    lastIndex: selectedIndex,
    raf: 0,
    lastTime: 0,
    dragging: false,
    dragStartX: 0,
    dragStartPos: selectedIndex,
    samples: [],
  });

  const draw = () => {
    const s = stateRef.current;
    const opts = optionsRef.current;
    const len = opts.length;
    if (!len) return;

    const { col, angle, radius, depth, fade } = HORIZONTAL_REEL;
    const R = radius * col;
    const D = depth * R;
    const safePos = Number.isFinite(s.pos) ? s.pos : 0;
    const base = Math.round(safePos);

    for (let k = -SIDE; k <= SIDE; k++) {
      const i = base + k;
      const slot = mod(i, NODES);
      const off = i - safePos;
      const theta = off * angle;
      const inside = i >= 0 && i < len;
      const text = inside && opts[i] ? opts[i].label : '';
      const visible = Math.abs(theta) < Math.PI / 2 - 1e-3;
      const cos = Math.cos(theta);
      const p = D / (D + R * (1 - cos));
      const transform = visible
        ? `translate3d(${(R * Math.sin(theta)).toFixed(2)}px, 0px, 0px) scale(${(p * cos).toFixed(4)}, ${p.toFixed(4)})`
        : 'scale(0)';
      const opacity = visible ? Math.pow(cos, fade).toFixed(3) : '0';

      const outerNode = trackNodesRef.current[slot];
      if (outerNode) {
        if (shownRef.current[slot] !== text) {
          outerNode.textContent = text;
          shownRef.current[slot] = text;
        }
        outerNode.style.transform = transform;
        outerNode.style.opacity = opacity;
      }

      const lensNode = lensNodesRef.current[slot];
      if (lensNode) {
        const lensSlot = NODES + slot;
        if (shownRef.current[lensSlot] !== text) {
          lensNode.textContent = text;
          shownRef.current[lensSlot] = text;
        }
        lensNode.style.transform = visible
          ? `translate3d(${(R * Math.sin(theta)).toFixed(2)}px, 0px, 0px) scale(${(p * (0.94 + 0.1 * cos)).toFixed(4)})`
          : 'scale(0)';
        lensNode.style.opacity = visible ? Math.pow(cos, 0.7).toFixed(3) : '0';
      }
    }
  };

  const land = (p: number) => {
    const maxIdx = Math.max(0, optionsRef.current.length - 1);
    return clamp(Math.round(p), 0, maxIdx);
  };

  const emitIndex = (idx: number, commit: boolean) => {
    const s = stateRef.current;
    const opts = optionsRef.current;
    if (!opts.length) return;
    const clamped = clamp(idx, 0, opts.length - 1);
    if (clamped !== s.lastIndex) {
      s.lastIndex = clamped;
      onTickRef.current?.();
      if (commit && opts[clamped]) {
        onChangeRef.current(opts[clamped].value);
      }
    } else if (commit && opts[clamped] && opts[clamped].value !== value) {
      onChangeRef.current(opts[clamped].value);
    }
  };

  const applyDrag = (raw: number) => {
    const s = stateRef.current;
    const maxIdx = Math.max(0, optionsRef.current.length - 1);
    if (raw < 0) {
      s.pos = -rubberBand(-raw, HORIZONTAL_REEL.stretch.limit, HORIZONTAL_REEL.stretch.resistance);
    } else if (raw > maxIdx) {
      s.pos = maxIdx + rubberBand(raw - maxIdx, HORIZONTAL_REEL.stretch.limit, HORIZONTAL_REEL.stretch.resistance);
    } else {
      s.pos = raw;
    }
    emitIndex(Math.round(s.pos), false);
    draw();
  };

  const tick = (now: number) => {
    const s = stateRef.current;
    if (!s.lastTime) s.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - s.lastTime) / 1000));
    s.lastTime = now;

    if (s.motion === 'glide') {
      const k = 1 - Math.exp(-s.rate * dt);
      s.pos += (s.target - s.pos) * k;
      emitIndex(Math.round(s.pos), false);
      if (Math.abs(s.target - s.pos) < 0.01) {
        s.pos = s.target;
        s.motion = 'rest';
        emitIndex(s.target, s.commit);
      }
    } else if (s.motion === 'wheel') {
      const stillMoving = stepSpring(
        s.spring,
        s.wheelTarget,
        HORIZONTAL_REEL.wheelSpring,
        dt,
      );
      s.pos = s.spring.x;
      emitIndex(Math.round(s.pos), false);
      s.wheelIdle += dt;
      if (!stillMoving && s.wheelIdle > 0.14) {
        s.target = land(s.wheelTarget);
        s.pace = HORIZONTAL_REEL.spring;
        s.motion = 'spring';
      }
    } else if (s.motion === 'spring') {
      const stillMoving = stepSpring(s.spring, s.target, s.pace, dt);
      s.pos = s.spring.x;
      emitIndex(Math.round(s.pos), false);
      if (!stillMoving) {
        s.pos = s.target;
        s.spring.x = s.target;
        s.spring.v = 0;
        s.motion = 'rest';
        emitIndex(s.target, s.commit);
      }
    }

    draw();
    if (s.motion !== 'rest') {
      s.raf = requestAnimationFrame(tick);
    } else {
      s.raf = 0;
      s.lastTime = 0;
      setIsMoving(false);
    }
  };

  const wake = () => {
    const s = stateRef.current;
    setIsMoving(true);
    if (!s.raf) {
      s.lastTime = 0;
      s.raf = requestAnimationFrame(tick);
    }
  };

  const settle = (target: number, { commit = true, pace = HORIZONTAL_REEL.spring } = {}) => {
    const s = stateRef.current;
    s.target = clamp(target, 0, Math.max(0, optionsRef.current.length - 1));
    s.spring.x = s.pos;
    s.pace = pace;
    s.commit = commit;
    s.motion = 'spring';
    wake();
  };

  useEffect(() => {
    draw();
    return () => {
      if (stateRef.current.raf) {
        cancelAnimationFrame(stateRef.current.raf);
        stateRef.current.raf = 0;
      }
    };
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    const idx = options.findIndex((o) => o.value === value);
    if (idx < 0 || s.dragging) return;
    if (Math.abs(s.pos - idx) < 0.01 && s.motion === 'rest') {
      s.lastIndex = idx;
      draw();
      return;
    }
    if (s.motion === 'rest') {
      s.lastIndex = idx;
      settle(idx, { commit: false, pace: HORIZONTAL_REEL.set });
    }
  }, [value, options]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (s.raf) {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    }
    s.dragging = true;
    s.motion = 'drag';
    setIsMoving(true);
    s.dragStartX = e.clientX;
    s.dragStartPos = s.pos;
    s.samples = [{ x: e.clientX, t: performance.now() }];
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.dragging) return;
    const dx = s.dragStartX - e.clientX;
    applyDrag(s.dragStartPos + dx / HORIZONTAL_REEL.drag);
    const now = performance.now();
    s.samples.push({ x: e.clientX, t: now });
    while (s.samples.length > 2 && now - s.samples[0].t > 100) {
      s.samples.shift();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.dragging) return;
    s.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    const moved = Math.abs(e.clientX - s.dragStartX);
    if (moved < 6) {
      const rect = e.currentTarget.getBoundingClientRect();
      const colDelta = Math.round((e.clientX - (rect.left + rect.width / 2)) / HORIZONTAL_REEL.col);
      if (colDelta !== 0) {
        settle(land(s.pos + colDelta), { commit: true });
        return;
      }
      settle(land(s.pos), { commit: true });
      return;
    }

    const first = s.samples[0];
    const last = s.samples[s.samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    const v = dt > 0.005 ? (first.x - last.x) / HORIZONTAL_REEL.drag / dt : 0;

    if (Math.abs(v) > 3.2) {
      const clampedV = clamp(v, -9, 9);
      const projected = s.pos + clampedV / (HORIZONTAL_REEL.friction * 1.35);
      const target = land(projected);
      const dist = target - s.pos;
      if (Math.sign(dist) === Math.sign(clampedV) && Math.abs(dist) > 0.05) {
        s.target = target;
        s.rate = Math.max(2.4, Math.min(8, Math.abs(clampedV / dist)));
        s.motion = 'glide';
        s.commit = true;
        wake();
        return;
      }
    }

    s.spring.v = clamp(v * 0.4, -4, 4);
    settle(land(s.pos), { commit: true });
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let acc = 0;
    let locked = false;
    let lastDir = 0;
    let idleTimer = 0;

    const onWheel = (e: WheelEvent) => {
      const unitScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unitScale;
      const dy = e.deltaY * unitScale;
      const useHorizontal = Math.abs(dx) >= Math.abs(dy) && Math.abs(dx) > 0;
      const delta = useHorizontal ? dx : dy;
      if (!Number.isFinite(delta) || Math.abs(delta) < 0.5) return;

      e.preventDefault();
      e.stopPropagation();

      const dir = Math.sign(delta);
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        acc = 0;
        locked = false;
        lastDir = 0;
      }, 160);

      // Allow immediate reversal of direction, otherwise stay locked until momentum stops
      if (locked && dir !== lastDir && Math.abs(delta) >= 8) {
        locked = false;
        acc = 0;
      }
      if (locked) return;

      acc += delta;
      if (Math.abs(acc) >= 28) {
        const step = acc > 0 ? 1 : -1;
        const base =
          stateRef.current.motion === 'spring'
            ? stateRef.current.target
            : Math.round(stateRef.current.pos);
        settle(land(base + step), { commit: true });
        acc = 0;
        locked = true;
        lastDir = step;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(idleTimer);
    };
  }, []);

  const lensWidth = 122;
  const sideMask =
    'linear-gradient(to right, transparent 0%, #000 18%, #000 82%, transparent 100%)';

  return (
    <div
      ref={containerRef}
      role="listbox"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          settle(land(stateRef.current.pos + 1), { commit: true });
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          settle(land(stateRef.current.pos - 1), { commit: true });
        }
      }}
      className={`relative w-full rounded-full border overflow-hidden select-none touch-none overscroll-x-contain cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/60 ${
        isLight
          ? 'bg-[#F2F2F7] border-black/10'
          : 'bg-[#2C2C2E] border-white/5'
      } ${className}`}
      style={{ height: HORIZONTAL_REEL.height }}
    >
      {/* Side-masked cylindrical drum items (faded & scaled away from center) */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        style={{
          maskImage: sideMask,
          WebkitMaskImage: sideMask,
        }}
      >
        {Array.from({ length: NODES }).map((_, slot) => (
          <div
            key={`outer-${slot}`}
            ref={(el) => {
              trackNodesRef.current[slot] = el;
            }}
            className={`absolute whitespace-nowrap font-semibold text-[13px] will-change-transform ${
              isLight ? 'text-[#1C1C1E]/55' : 'text-white/45'
            }`}
          />
        ))}
      </div>

      {/* Center Liquid Glass lens pill magnifying the active option */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 rounded-full overflow-hidden flex items-center justify-center transition-all duration-200 ease-out will-change-transform"
        style={{
          width: lensWidth,
          height: 36,
          transform: isMoving
            ? 'translate(-50%, -50%) scale(1.07, 1.12)'
            : 'translate(-50%, -50%) scale(1, 1)',
          background: isLight
            ? isMoving
              ? 'linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.68) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.72) 100%)'
            : isMoving
              ? 'linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.11) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.09) 100%)',
          backdropFilter: isMoving ? 'blur(16px) saturate(200%)' : 'blur(14px) saturate(180%)',
          WebkitBackdropFilter: isMoving ? 'blur(16px) saturate(200%)' : 'blur(14px) saturate(180%)',
          boxShadow: isLight
            ? isMoving
              ? 'inset 0 0 0 1px rgba(255,255,255,1), 0 0 0 0.5px rgba(0,122,255,0.16), 0 8px 20px rgba(0,0,0,0.13), inset 0 1px 1.5px rgba(255,255,255,1)'
              : 'inset 0 0 0 1px rgba(255,255,255,0.95), 0 0 0 0.5px rgba(0,0,0,0.08), 0 4px 14px rgba(0,0,0,0.09), inset 0 1px 1px rgba(255,255,255,1)'
            : isMoving
              ? 'inset 0 0 0 1px rgba(255,255,255,0.32), 0 10px 24px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.36)'
              : 'inset 0 0 0 1px rgba(255,255,255,0.22), 0 6px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.28)',
        }}
      >
        {Array.from({ length: NODES }).map((_, slot) => (
          <div
            key={`lens-${slot}`}
            ref={(el) => {
              lensNodesRef.current[slot] = el;
            }}
            className={`absolute whitespace-nowrap font-bold text-[14px] will-change-transform ${
              isLight ? 'text-[#007AFF]' : 'text-[#3B95FF]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
