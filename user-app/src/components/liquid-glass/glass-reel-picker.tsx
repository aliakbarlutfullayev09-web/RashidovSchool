import React, { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { rubberBand, stepSpring, type Spring } from './engine'

/**
 * Exact DATE_REEL geometry and motion from liquidglass.onemorethink.dev/r/date-reel.json.
 */
export const DATE_REEL = {
  row: 36,
  angle: (20 * Math.PI) / 180,
  radius: 3.36,
  depth: 4,
  fade: 1.5,
  drag: 42,
  friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  set: { omega: 12.75, zeta: 1.04 },
  stretch: { limit: 3, resistance: 0.5 },
  wheel: 60,
  wheelSpring: { omega: 52.5, zeta: 1.18 },
  stagger: 0.07,
  intro: 6,
  reveal: { duration: 0.36, ease: 'cubic-bezier(.22,1,.36,1)', turn: 0.12 },
}

const SIDE = 4
const NODES = SIDE * 2 + 1

const mod = (n: number, m: number) => ((n % m) + m) % m
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export type ReelOption = {
  value: string
  label: string
}

export type ReelConfig = {
  id: string
  options: ReelOption[]
  value: string
  onChange: (value: string) => void
  cyclic?: boolean
  className?: string
  'aria-label'?: string
}

type SingleReelProps = ReelConfig & {
  isLight: boolean
  order?: number
  intro?: boolean
  onSelectTick?: () => void
}

type MotionMode = 'rest' | 'drag' | 'glide' | 'wheel' | 'spring'

function SingleReel({
  options,
  value,
  onChange,
  cyclic = false,
  className = '',
  isLight,
  order = 0,
  intro = true,
  onSelectTick,
  'aria-label': ariaLabel,
}: SingleReelProps) {
  const count = options.length
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )

  const drumNodesRef = useRef<(HTMLDivElement | null)[]>([])
  const lensNodesRef = useRef<(HTMLDivElement | null)[]>([])
  const shownRef = useRef<string[]>(new Array(NODES * 2).fill(''))
  const optionsRef = useRef(options)
  const onChangeRef = useRef(onChange)
  const onTickRef = useRef(onSelectTick)
  optionsRef.current = options
  onChangeRef.current = onChange
  onTickRef.current = onSelectTick

  const stateRef = useRef<{
    pos: number
    target: number
    spring: Spring
    motion: MotionMode
    pace: { omega: number; zeta: number }
    rate: number
    wait: number
    wheelTarget: number
    wheelIdle: number
    commit: boolean
    lastValue: string
    raf: number
    lastTime: number
    dragging: boolean
    dragStartY: number
    dragStartPos: number
    samples: { y: number; t: number }[]
  }>({
    pos: selectedIndex,
    target: selectedIndex,
    spring: { x: selectedIndex, v: 0 },
    motion: 'rest',
    pace: DATE_REEL.spring,
    rate: DATE_REEL.friction,
    wait: 0,
    wheelTarget: selectedIndex,
    wheelIdle: 0,
    commit: false,
    lastValue: options[selectedIndex]?.value ?? '',
    raf: 0,
    lastTime: 0,
    dragging: false,
    dragStartY: 0,
    dragStartPos: selectedIndex,
    samples: [],
  })

  const draw = () => {
    const s = stateRef.current
    const opts = optionsRef.current
    const len = opts.length
    if (!len) return
    const { row, angle, radius, depth, fade } = DATE_REEL
    const R = radius * row
    const D = depth * R
    const safePos = Number.isFinite(s.pos) ? s.pos : 0
    const base = Math.round(safePos)

    for (let k = -SIDE; k <= SIDE; k++) {
      const i = base + k
      const slot = mod(i, NODES)
      const off = i - safePos
      const theta = off * angle
      const inside = cyclic || (i >= 0 && i < len)
      const idx = cyclic ? mod(i, len) : i
      const text = inside && opts[idx] ? opts[idx].label : ''
      const visible = Math.abs(theta) < Math.PI / 2 - 1e-3
      const cos = Math.cos(theta)
      const p = D / (D + R * (1 - cos))
      const transform = visible
        ? `translate3d(0px, ${(R * Math.sin(theta)).toFixed(2)}px, 0px) scale(${p.toFixed(4)}, ${(p * cos).toFixed(4)})`
        : 'scale(0)'
      const opacity = visible ? Math.pow(cos, fade).toFixed(3) : '0'

      const drumNode = drumNodesRef.current[slot]
      if (drumNode) {
        if (shownRef.current[slot] !== text) {
          drumNode.textContent = text
          shownRef.current[slot] = text
        }
        drumNode.style.transform = transform
        drumNode.style.opacity = opacity
      }

      const lensNode = lensNodesRef.current[slot]
      if (lensNode) {
        if (shownRef.current[slot + NODES] !== text) {
          lensNode.textContent = text
          shownRef.current[slot + NODES] = text
        }
        lensNode.style.transform = transform
        lensNode.style.opacity = visible ? '1' : '0'
      }
    }
  }

  const land = (at: number) => {
    const i = Math.round(at)
    return cyclic ? i : clamp(i, 0, Math.max(0, optionsRef.current.length - 1))
  }

  const rest = () => {
    const s = stateRef.current
    const opts = optionsRef.current
    const len = opts.length
    s.motion = 'rest'
    s.spring.v = 0
    if (cyclic && len > 0) {
      const wrapped = mod(s.target, len)
      s.pos += wrapped - s.target
      s.target = wrapped
    }
    s.spring.x = s.pos
    if (s.commit) {
      s.commit = false
      const idx = cyclic ? mod(Math.round(s.target), len) : clamp(Math.round(s.target), 0, Math.max(0, len - 1))
      const nextVal = opts[idx]?.value
      if (nextVal !== undefined && nextVal !== s.lastValue) {
        s.lastValue = nextVal
        onTickRef.current?.()
        onChangeRef.current(nextVal)
      }
    }
    return false
  }

  const wake = () => {
    const s = stateRef.current
    if (s.raf || typeof window === 'undefined') return
    s.lastTime = performance.now()
    const frame = (now: number) => {
      s.raf = 0
      const dt = Math.min(0.05, Math.max(0, (now - s.lastTime) / 1000))
      s.lastTime = now
      let moving = false

      if (s.wait > 0) {
        s.wait -= dt
        moving = true
        draw()
        wake()
        return
      }

      if (s.motion === 'glide') {
        const left = (s.target - s.pos) * Math.exp(-s.rate * dt)
        s.pos = s.target - left
        s.spring.v = s.rate * left
        if (Math.abs(left) < 0.002) {
          s.pos = s.target
          moving = rest()
        } else {
          moving = true
        }
      } else if (s.motion === 'wheel') {
        s.wheelIdle += dt
        const idle = s.wheelIdle > 0.15
        if (idle) s.wheelTarget = land(s.wheelTarget)
        const isMoving = stepSpring(s.spring, s.wheelTarget, DATE_REEL.wheelSpring, dt)
        s.pos = s.spring.x
        if (!isMoving && idle) {
          s.target = s.wheelTarget
          moving = rest()
        } else {
          moving = true
        }
      } else if (s.motion === 'spring') {
        const isMoving = stepSpring(s.spring, s.target, s.pace, dt)
        s.pos = s.spring.x
        moving = isMoving || rest()
      }

      draw()
      if (moving) wake()
    }
    s.raf = requestAnimationFrame(frame)
  }

  const settle = (target: number, { commit = false, pace = DATE_REEL.spring } = {}) => {
    const s = stateRef.current
    s.target = target
    s.pace = pace
    s.commit = commit
    s.motion = 'spring'
    s.spring.x = s.pos
    wake()
  }

  // Initial draw & redraw on options/count change
  useEffect(() => {
    shownRef.current.fill('')
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.length])

  // Sync external value changes
  useEffect(() => {
    const s = stateRef.current
    if (s.dragging || s.lastValue === value) return
    s.lastValue = value
    const cur = cyclic ? mod(Math.round(s.pos), count) : clamp(Math.round(s.pos), 0, Math.max(0, count - 1))
    if (selectedIndex !== cur) {
      if (cyclic) {
        let delta = selectedIndex - s.pos
        delta = (((delta + count / 2) % count) + count) % count - count / 2
        settle(s.pos + delta, { commit: false, pace: DATE_REEL.set })
      } else {
        settle(selectedIndex, { commit: false, pace: DATE_REEL.set })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, selectedIndex, count, cyclic])

  useEffect(() => {
    const s = stateRef.current
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (intro && !reduced && optionsRef.current.length > 1) {
      const len = optionsRef.current.length
      const to = selectedIndex
      let from = to - DATE_REEL.intro - order
      if (!cyclic && from < 0) {
        from = to + DATE_REEL.intro + order < len
          ? to + DATE_REEL.intro + order
          : to === 0
            ? Math.min(len - 1, 1)
            : 0
      }
      s.pos = from
      s.target = to
      s.motion = 'glide'
      s.rate = DATE_REEL.friction
      s.wait = order * DATE_REEL.stagger + DATE_REEL.reveal.turn
      s.commit = false
      draw()
      wake()
    } else {
      draw()
    }
    return () => {
      if (stateRef.current.raf) {
        cancelAnimationFrame(stateRef.current.raf)
        stateRef.current.raf = 0
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const applyDrag = (rawPos: number) => {
    const s = stateRef.current
    const maxIdx = Math.max(0, optionsRef.current.length - 1)
    if (cyclic) {
      s.pos = rawPos
    } else if (rawPos < 0) {
      s.pos = -rubberBand(-rawPos, DATE_REEL.stretch.limit, DATE_REEL.stretch.resistance)
    } else if (rawPos > maxIdx) {
      s.pos = maxIdx + rubberBand(rawPos - maxIdx, DATE_REEL.stretch.limit, DATE_REEL.stretch.resistance)
    } else {
      s.pos = rawPos
    }
    draw()
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current
    if (s.raf) {
      cancelAnimationFrame(s.raf)
      s.raf = 0
    }
    s.dragging = true
    s.motion = 'drag'
    s.dragStartY = e.clientY
    s.dragStartPos = s.pos
    s.samples = [{ y: e.clientY, t: performance.now() }]
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current
    if (!s.dragging) return
    const dy = s.dragStartY - e.clientY
    applyDrag(s.dragStartPos + dy / DATE_REEL.drag)
    const now = performance.now()
    s.samples.push({ y: e.clientY, t: now })
    while (s.samples.length > 2 && now - s.samples[0].t > 100) {
      s.samples.shift()
    }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current
    if (!s.dragging) return
    s.dragging = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}

    const moved = Math.abs(e.clientY - s.dragStartY)
    if (moved < 6) {
      const rect = e.currentTarget.getBoundingClientRect()
      const rowDelta = Math.round((e.clientY - (rect.top + rect.height / 2)) / DATE_REEL.row)
      if (rowDelta !== 0) {
        settle(land(s.pos + rowDelta), { commit: true })
        return
      }
      settle(land(s.pos), { commit: true })
      return
    }

    const first = s.samples[0]
    const last = s.samples[s.samples.length - 1]
    const dt = (last.t - first.t) / 1000
    const v = dt > 0.005 ? (first.y - last.y) / DATE_REEL.drag / dt : 0

    if (Math.abs(v) > 4.5) {
      const clampedV = clamp(v, -10, 10)
      const projected = s.pos + clampedV / (DATE_REEL.friction * 1.4)
      const target = land(projected)
      const dist = target - s.pos
      if (Math.sign(dist) === Math.sign(clampedV) && Math.abs(dist) > 0.05) {
        s.target = target
        s.rate = Math.max(2.2, Math.min(8, Math.abs(clampedV / dist)))
        s.motion = 'glide'
        s.commit = true
        wake()
        return
      }
    }

    s.spring.v = clamp(v * 0.4, -4, 4)
    settle(land(s.pos), { commit: true })
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const s = stateRef.current
    if (s.motion !== 'wheel') {
      s.wheelTarget = s.pos
      s.spring.x = s.pos
      s.spring.v = 0
    }
    const maxIdx = Math.max(0, optionsRef.current.length - 1)
    const next = s.wheelTarget + e.deltaY / DATE_REEL.wheel
    s.wheelTarget = cyclic ? next : clamp(next, -0.5, maxIdx + 0.5)
    s.wheelIdle = 0
    s.motion = 'wheel'
    s.commit = true
    wake()
  }

  const rowHeight = DATE_REEL.row
  const height = rowHeight * 5
  const bandTop = (height - rowHeight) / 2
  const bandBottom = (height + rowHeight) / 2
  const outerMask = `linear-gradient(to bottom, #000 0px, #000 ${bandTop}px, transparent ${bandTop}px, transparent ${bandBottom}px, #000 ${bandBottom}px, #000 100%)`

  return (
    <div
      role="listbox"
      aria-label={ariaLabel}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          settle(land(stateRef.current.pos + 1), { commit: true })
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          settle(land(stateRef.current.pos - 1), { commit: true })
        }
      }}
      className={`relative touch-none select-none cursor-grab active:cursor-grabbing outline-none overflow-hidden ${className}`}
      style={{ height }}
    >
      {/* Faded outer drum rows (masked out across center band so zero ghosting/shadow) */}
      <div
        className="absolute inset-0"
        style={{
          maskImage: outerMask,
          WebkitMaskImage: outerMask,
        }}
      >
        {Array.from({ length: NODES }).map((_, slot) => (
          <div
            key={`d-${slot}`}
            ref={(el) => {
              drumNodesRef.current[slot] = el
            }}
            className="absolute inset-x-0 top-1/2 -mt-[18px] flex items-center justify-center whitespace-nowrap pointer-events-none px-1.5 will-change-transform"
            style={{
              height: rowHeight,
              fontSize: 15,
              fontWeight: 600,
              color: isLight ? '#64748B' : '#94A3B8',
            }}
          />
        ))}
      </div>

      {/* Sharp focused copy clipped to the center band */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          clipPath: `inset(${bandTop}px 0 ${bandTop}px 0)`,
        }}
      >
        {Array.from({ length: NODES }).map((_, slot) => (
          <div
            key={`l-${slot}`}
            ref={(el) => {
              lensNodesRef.current[slot] = el
            }}
            className="absolute inset-x-0 top-1/2 -mt-[18px] flex items-center justify-center whitespace-nowrap pointer-events-none px-1.5 will-change-transform"
            style={{
              height: rowHeight,
              fontSize: 15,
              fontWeight: 700,
              color: isLight ? '#0F172A' : '#FFFFFF',
            }}
          />
        ))}
      </div>
    </div>
  )
}

export type GlassReelPickerProps = {
  reels: ReelConfig[]
  isLight: boolean
  onSelectTick?: () => void
  className?: string
}

export function GlassReelPicker({
  reels,
  isLight,
  onSelectTick,
  className = '',
}: GlassReelPickerProps) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Single quiet flat band across all reels */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-2xl pointer-events-none transition-colors ${
          isLight
            ? 'bg-black/[0.055] border border-black/[0.05]'
            : 'bg-white/[0.1] border border-white/[0.08]'
        }`}
        style={{ height: DATE_REEL.row }}
      />

      {/* Reels (smoothly animates width when a 3rd wheel appears in the middle) */}
      <div className="relative z-10 flex items-center w-full">
        <AnimatePresence initial={false}>
          {reels.map((reel, idx) => (
            <motion.div
              key={reel.id}
              layout
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className={`flex items-center overflow-hidden ${reel.className || 'flex-1'}`}
            >
              {idx > 0 && (
                <div
                  aria-hidden="true"
                  className={`w-px h-16 shrink-0 opacity-40 ${
                    isLight ? 'bg-slate-300' : 'bg-white/20'
                  }`}
                />
              )}
              <SingleReel
                {...reel}
                isLight={isLight}
                order={idx}
                intro={true}
                onSelectTick={onSelectTick}
                className="flex-1 min-w-0"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
