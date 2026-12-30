'use client'

// GlassTabs — adapted from https://liquidglass.onemorethink.dev/r/tabs.json for React 18.
// Uses the kit's verbatim WebGL2 GlassLayer and GlassLens sliding lens engine without requiring
// @ui-sdk/react (React 19).

import type { KeyboardEvent, ReactNode } from 'react'

import { GlassLayer } from './glass-layer'
import { GlassLens } from './glass-lens'
import { DEFAULT_SURFACE, useGlassSurface, type GlassSurface } from './glass-surface'

export type GlassTabOption<T extends string> = {
  value: T
  label: ReactNode
  icon?: ReactNode
  'aria-label'?: string
  'data-testid'?: string
}

export type GlassTabsProps<T extends string> = {
  options: readonly GlassTabOption<T>[]
  value: T | null
  onValueChange: (value: T) => void
  'aria-label': string
  /** Side by side (default) or stacked. */
  orientation?: 'horizontal' | 'vertical'
  /** Which glass: `liquid`, `frosted`, or `hybrid`. */
  surface?: GlassSurface
  size?: 'sm' | 'md' | 'lg'
  /** Classes of the selected (resting) pill; its background colour is the lens colour. */
  highlightClassName?: string
  className?: string
  /** Stretch items equally across the full width of the track. */
  fullWidth?: boolean
}

/** The lens takes the light of a press, not the track under it. */
const TRACK = { pointerLight: false }

const COVERED =
  '[[data-glass-over-text]&]:bg-neutral-100/90 [[data-glass-over-text]&]:backdrop-blur-[3px] dark:[[data-glass-over-text]&]:bg-neutral-900/90'
const LABEL_OVER_TEXT =
  '[[data-glass-over-text]_&]:not-hover:text-neutral-600 dark:[[data-glass-over-text]_&]:not-hover:text-neutral-300'

const sizes = {
  sm: 'h-7 px-3 text-xs gap-1.5 [&_svg]:size-3.5',
  md: 'h-8 px-3.5 text-[13px] gap-1.5 [&_svg]:size-4',
  lg: 'h-10 px-4 text-sm gap-2 [&_svg]:size-4',
}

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
  size = 'md',
  surface,
  highlightClassName,
  className = '',
  fullWidth = false,
  ...aria
}: GlassTabsProps<T>) {
  const glass = useGlassSurface(
    surface,
    highlightClassName || /(^|\s)!?bg-/.test(className) ? 'liquid' : DEFAULT_SURFACE,
  )
  const frosted = glass !== 'liquid'
  const highlight =
    highlightClassName ?? (frosted ? 'bg-black/[0.075] dark:bg-black/[0.34]' : 'bg-white dark:bg-neutral-700')
  const vertical = orientation === 'vertical'
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : vertical ? stacked[size] : 'rounded-full'

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    if (![prevKey, nextKey, 'Home', 'End'].includes(e.key)) return

    const idx = options.findIndex((o) => o.value === value)
    let nextIdx = idx
    if (e.key === nextKey) nextIdx = idx < 0 ? 0 : (idx + 1) % options.length
    else if (e.key === prevKey) nextIdx = idx < 0 ? options.length - 1 : (idx - 1 + options.length) % options.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = options.length - 1

    e.preventDefault()
    const next = options[nextIdx]
    if (next) {
      onValueChange(next.value)
      const radios = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')
      radios[nextIdx]?.focus()
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={aria['aria-label']}
      aria-orientation={orientation}
      onKeyDown={handleKeyDown}
      data-glass-host=""
      className={`relative isolate ${fullWidth ? 'flex w-full' : 'inline-flex'} ${
        vertical ? 'flex-col items-stretch' : 'items-center'
      } gap-1 ${corners} ${
        frosted
          ? 'bg-white/70 backdrop-blur-md dark:bg-neutral-800/70'
          : `bg-black/[0.05] dark:bg-white/[0.08] ${/(^|\s)!?bg-/.test(className) ? '' : COVERED}`
      } p-1 ${className}`}
    >
      {/* The glass layer must be the host's first child. */}
      {frosted && <GlassLayer surface={glass} swell={false} optics={TRACK} />}
      <GlassLens value={value} orientation={orientation} surface={glass} />
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o['aria-label']}
            data-testid={o['data-testid']}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(o.value)}
            className={`relative ${fullWidth ? 'flex-1' : ''} inline-flex cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap ${
              frosted ? '' : 'transition-colors duration-200'
            } outline-none [[data-glass-moving]_&]:transition-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] [&_svg]:shrink-0 ${
              sizes[size]
            } ${
              frosted
                ? 'text-neutral-900 dark:text-white'
                : selected
                  ? 'text-neutral-900 dark:text-white [[data-glass-traveling]_&]:text-neutral-500 dark:[[data-glass-traveling]_&]:text-neutral-400'
                  : `text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white ${LABEL_OVER_TEXT}`
            }`}
          >
            {selected && (
              <span
                aria-hidden
                data-glass-highlight=""
                className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 ${highlight}`}
              />
            )}
            {o.icon && <span className="relative z-20 flex">{o.icon}</span>}
            {o.label !== undefined && o.label !== null && o.label !== '' && (
              <span className="relative z-20">{o.label}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default GlassTabs
