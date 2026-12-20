import React, { useEffect, useRef, useState } from 'react'
import { rubberBand, stepSpring, type Spring } from './engine'

export const DATE_REEL = {
  row: 36,
  angle: (20 * Math.PI) / 180,
  radius: 3.36,
  depth: 4,
  fade: 1.5,
  drag: 42,
  friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  stretch: { limit: 3, resistance: 0.5 },
  wheel: 60,
  wheelSpring: { omega: 52.5, zeta: 1.18 },
}

const SIDE = 3 // visible rows above and below the center band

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
  onSelectTick?: () => void
}

function wrapIndex(i: number, count: number) {
  return ((i % count) + count) % count
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function SingleReel({
  options,
  value,
  onChange,
  cyclic = false,
  className = '',
  isLight,
  onSelectTick,
  'aria-label': ariaLabel,
}: SingleReelProps) {
  const count = options.length
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )

  const [pos, setPos] = useState(selectedIndex)
  const posRef = useRef(selectedIndex)
  const targetRef = useRef(selectedIndex)
  const springRef = useRef<Spring>({ x: selectedIndex, v: 0 })
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)
  const draggingRef = useRef(false)
  const dragStartYRef = useRef(0)
  const dragStartPosRef = useRef(0)
  const lastPointerYRef = useRef(0)
  const lastPointerTimeRef = useRef(0)
  const velocityRef = useRef(0)
  const wheelAccumRef = useRef<number | null>(null)
  const wheelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastCommittedIdxRef = useRef(selectedIndex)
  const modeRef = useRef<'spring' | 'wheel'>('spring')

  const commitIfChanged = (rawIndex: number) => {
    const idx = cyclic ? wrapIndex(Math.round(rawIndex), count) : clamp(Math.round(rawIndex), 0, count - 1)
    if (idx !== lastCommittedIdxRef.current) {
      lastCommittedIdxRef.current = idx
      onSelectTick?.()
      onChange(options[idx].value)
    }
  }

  const stopAnim = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  const runSpring = (target: number, initialV = 0, useWheelSpring = false) => {
    stopAnim()
    const finalTarget = cyclic ? target : clamp(target, 0, count - 1)
    targetRef.current = finalTarget
    springRef.current = { x: posRef.current, v: initialV }
    modeRef.current = useWheelSpring ? 'wheel' : 'spring'
    lastTimeRef.current = performance.now()

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000))
      lastTimeRef.current = now

      const cfg = modeRef.current === 'wheel' ? DATE_REEL.wheelSpring : DATE_REEL.spring
      const s = springRef.current
      const moving = stepSpring(s, targetRef.current, cfg, dt)
      posRef.current = s.x
      setPos(s.x)

      if (!moving || (Math.abs(s.x - targetRef.current) < 0.002 && Math.abs(s.v) < 0.01)) {
        s.x = targetRef.current
        s.v = 0
        posRef.current = targetRef.current
        setPos(targetRef.current)
        rafRef.current = null
        commitIfChanged(targetRef.current)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }

  // Sync external value changes
  useEffect(() => {
    if (draggingRef.current) return
    const currentRounded = cyclic
      ? wrapIndex(Math.round(posRef.current), count)
      : clamp(Math.round(posRef.current), 0, count - 1)
    if (selectedIndex !== currentRounded) {
      lastCommittedIdxRef.current = selectedIndex
      if (cyclic) {
        let delta = selectedIndex - posRef.current
        delta = ((delta + count / 2) % count + count) % count - count / 2
        runSpring(posRef.current + delta)
      } else {
        runSpring(selectedIndex)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, count, cyclic])

  useEffect(() => {
    return () => {
      stopAnim()
      if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current)
    }
  }, [])

  const applyDragPos = (rawPos: number) => {
    if (cyclic) {
      posRef.current = rawPos
      setPos(rawPos)
    } else if (rawPos < 0) {
      const stretched = -rubberBand(-rawPos, DATE_REEL.stretch.limit, DATE_REEL.stretch.resistance)
      posRef.current = stretched
      setPos(stretched)
    } else if (rawPos > count - 1) {
      const stretched =
        count - 1 + rubberBand(rawPos - (count - 1), DATE_REEL.stretch.limit, DATE_REEL.stretch.resistance)
      posRef.current = stretched
      setPos(stretched)
    } else {
      posRef.current = rawPos
      setPos(rawPos)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopAnim()
    draggingRef.current = true
    dragStartYRef.current = e.clientY
    dragStartPosRef.current = posRef.current
    lastPointerYRef.current = e.clientY
    lastPointerTimeRef.current = performance.now()
    velocityRef.current = 0
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    const dy = dragStartYRef.current - e.clientY
    const rawPos = dragStartPosRef.current + dy / DATE_REEL.drag
    applyDragPos(rawPos)

    const now = performance.now()
    const dt = Math.max(1, now - lastPointerTimeRef.current) / 1000
    const instV = (lastPointerYRef.current - e.clientY) / DATE_REEL.drag / dt
    velocityRef.current = velocityRef.current * 0.35 + instV * 0.65
    lastPointerYRef.current = e.clientY
    lastPointerTimeRef.current = now
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}

    const moved = Math.abs(e.clientY - dragStartYRef.current)
    // Tap above or below the center band rotates to that item
    if (moved < 6) {
      const rect = e.currentTarget.getBoundingClientRect()
      const offsetY = e.clientY - (rect.top + rect.height / 2)
      const rowDelta = Math.round(offsetY / DATE_REEL.row)
      if (rowDelta !== 0) {
        const nextTarget = posRef.current + rowDelta
        runSpring(Math.round(nextTarget))
        return
      }
    }

    // Flick glide with DATE_REEL friction
    const v = velocityRef.current
    const glide = v / DATE_REEL.friction
    const target = Math.round(posRef.current + glide)
    runSpring(target, v)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (wheelAccumRef.current === null) {
      wheelAccumRef.current = posRef.current
    }
    const delta = e.deltaY / DATE_REEL.wheel
    wheelAccumRef.current += delta
    const target = cyclic ? wheelAccumRef.current : clamp(wheelAccumRef.current, 0, count - 1)
    runSpring(target, 0, true)

    if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current)
    wheelTimeoutRef.current = setTimeout(() => {
      const snapTarget = Math.round(posRef.current)
      wheelAccumRef.current = null
      runSpring(snapTarget)
    }, 120)
  }

  const rowHeight = DATE_REEL.row
  const height = rowHeight * (SIDE * 2 - 1) // 5 visible rows (2 above, center band, 2 below)
  const radiusPx = DATE_REEL.radius * rowHeight
  const perspectivePx = radiusPx * DATE_REEL.depth

  const renderRows = (focused: boolean) => {
    const items: React.ReactNode[] = []
    const safePos = Number.isFinite(pos) ? pos : selectedIndex
    const base = Math.round(safePos)
    for (let d = -SIDE; d <= SIDE; d++) {
      const virtualIdx = base + d
      const realIdx = cyclic ? wrapIndex(virtualIdx, count) : virtualIdx
      if (realIdx < 0 || realIdx >= count || !options[realIdx]) continue

      const delta = virtualIdx - safePos
      const angle = delta * DATE_REEL.angle
      if (Math.abs(angle) > Math.PI / 2) continue

      const y = Math.sin(angle) * radiusPx
      const scale = 1 / (1 + ((1 - Math.cos(angle)) * radiusPx) / perspectivePx)
      const opacity = focused ? 1 : Math.pow(Math.max(0, Math.cos(angle)), DATE_REEL.fade) * 0.58

      items.push(
        <div
          key={`${focused ? 'f' : 'b'}-${virtualIdx}`}
          className="absolute inset-x-0 top-1/2 flex items-center justify-center whitespace-nowrap select-none pointer-events-none px-2"
          style={{
            height: rowHeight,
            transform: `translateY(${y - rowHeight / 2}px) scale(${scale})`,
            opacity,
            fontSize: focused ? 15 : 14,
            fontWeight: focused ? 700 : 600,
            color: focused
              ? isLight
                ? '#0F172A'
                : '#FFFFFF'
              : isLight
                ? '#64748B'
                : '#94A3B8',
          }}
        >
          {options[realIdx].label}
        </div>,
      )
    }
    return items
  }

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
          runSpring(Math.round(posRef.current) + 1)
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          runSpring(Math.round(posRef.current) - 1)
        }
      }}
      className={`relative touch-none select-none cursor-grab active:cursor-grabbing outline-none overflow-hidden ${className}`}
      style={{ height }}
    >
      {/* Faded outer drum rows */}
      <div className="absolute inset-0">{renderRows(false)}</div>

      {/* Sharp focused copy clipped to the center band */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          clipPath: `inset(${(height - rowHeight) / 2}px 0 ${(height - rowHeight) / 2}px 0)`,
        }}
      >
        {renderRows(true)}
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

      {/* Reels */}
      <div className="relative z-10 flex items-center w-full">
        {reels.map((reel, idx) => (
          <React.Fragment key={reel.id}>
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
              onSelectTick={onSelectTick}
              className={reel.className || 'flex-1'}
            />
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}
