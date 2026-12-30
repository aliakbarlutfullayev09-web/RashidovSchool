'use client'

// GlassTabs — a segmented control whose selection slides as a liquid glass lens.
// Patched locally to remove the @ui-sdk/react dependency while keeping the exact
// GlassLens contract (role="radiogroup" / role="radio", arrow keys, sliding lens).

import { useRef, type KeyboardEvent, type ReactNode } from 'react'

import { GlassLens } from './glass-lens'

export type GlassTabOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; 'aria-label'?: string }

export type GlassTabsProps<T extends string> = {
  options: readonly GlassTabOption<T>[]
  value: T | null
  onValueChange: (value: T) => void
  'aria-label': string
  /** Side by side (default) or stacked. */
  orientation?: 'horizontal' | 'vertical'
  /** Submits the selected value under this name with the form around it. */
  name?: string
  size?: 'sm' | 'md' | 'lg'
  /** Classes of the selected (resting) pill; its background colour is the lens colour. */
  highlightClassName?: string
  /** Optional override for inactive option text classes. */
  itemClassName?: string
  /** Optional override for selected option text classes. */
  activeItemClassName?: string
  className?: string
}

const sizes = {
  sm: 'h-7 px-3 text-xs gap-1.5 [&_svg]:size-3.5',
  md: 'h-8 px-3.5 text-[13px] gap-1.5 [&_svg]:size-4',
  lg: 'h-10 px-4 text-sm gap-2 [&_svg]:size-4',
}

// Outer corners concentric with the pill items (`item half-height + p-1`).
const stacked = {
  sm: 'rounded-[18px]',
  md: 'rounded-[20px]',
  lg: 'rounded-[24px]',
}

export function GlassTabs<T extends string>({
  options,
  value,
  onValueChange,
  orientation = 'horizontal',
  name,
  size = 'md',
  highlightClassName = 'bg-white shadow-sm',
  itemClassName,
  activeItemClassName,
  className = '',
  ...aria
}: GlassTabsProps<T>) {
  const vertical = orientation === 'vertical'
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : vertical ? stacked[size] : 'rounded-full'
  const groupRef = useRef<HTMLDivElement>(null)

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    if (![prevKey, nextKey, 'Home', 'End'].includes(e.key)) return
    const items = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])
    if (!items.length) return
    const idx = items.indexOf(document.activeElement as HTMLButtonElement)
    let next = idx
    if (e.key === nextKey) next = idx < 0 ? 0 : (idx + 1) % items.length
    else if (e.key === prevKey) next = idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    e.preventDefault()
    items[next].focus()
    const opt = options[next]
    if (opt) onValueChange(opt.value)
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={aria['aria-label']}
      aria-orientation={orientation}
      data-glass-host=""
      onKeyDown={handleKeyDown}
      className={`relative isolate inline-flex ${vertical ? 'flex-col items-stretch' : 'items-center'} gap-1 ${corners} bg-black/[0.05] p-1 ${className}`}
    >
      <GlassLens value={value} orientation={orientation} />
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o['aria-label']}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(o.value)}
            className={`relative inline-flex cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap transition-colors duration-200 outline-none [[data-glass-moving]_&]:transition-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] [&_svg]:shrink-0 ${sizes[size]} ${
              selected
                ? activeItemClassName || 'text-neutral-900 [[data-glass-traveling]_&]:text-neutral-500'
                : itemClassName || 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            {name && (
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={selected}
                readOnly
                tabIndex={-1}
                className="sr-only pointer-events-none"
              />
            )}
            {selected && (
              <span
                aria-hidden
                data-glass-highlight=""
                className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 ${highlightClassName}`}
              />
            )}
            {o.icon && <span className="relative z-20 flex">{o.icon}</span>}
            {o.label !== undefined && o.label !== null && o.label !== '' && <span className="relative z-20">{o.label}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default GlassTabs
