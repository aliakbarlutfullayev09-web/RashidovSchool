'use client'

// GlassButton — adapted from https://liquidglass.onemorethink.dev/r/button.json for React 18.
// Uses the kit's verbatim WebGL2 GlassLayer, GlassSwap, and GlassSurface engine without requiring
// @ui-sdk/react (React 19).

import {
  Children,
  cloneElement,
  forwardRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'

import type { GlassTempo } from './engine'
import { GlassLayer, GlassSwap, type GlassMaterial } from './glass-layer'
import { DEFAULT_SURFACE, useGlassSurface, type GlassSurface } from './glass-surface'

export type GlassButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'icon' | 'icon-sm'

export type GlassButtonProps = {
  children?: ReactNode
  /** Glass look. Default `clear`. */
  material?: GlassMaterial
  /** Which glass: `liquid`, `frosted`, or `hybrid`. */
  surface?: GlassSurface
  size?: GlassButtonSize
  /** An icon element rendered beside children. */
  icon?: ReactNode
  iconPosition?: 'start' | 'end'
  /** Clear glass: how much tint covers the backdrop (0–1). */
  tint?: number
  /** Hold and drag: button stretches like gel toward the pointer. Default `true`. */
  pull?: boolean
  /** Render the glass on the single child element instead of a `<button>`. */
  asChild?: boolean
  /** Transition speed for label/icon swaps. */
  tempo?: GlassTempo
  className?: string
  /** Optional custom click handler; returning a Promise puts button into pending state. */
  onClick?: (e: MouseEvent<HTMLButtonElement>) => unknown
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className' | 'onClick'>

const sizes: Record<GlassButtonSize, string> = {
  xs: 'h-7 gap-1 px-2.5 text-[11px] [&_svg]:size-3.5',
  sm: 'h-8 gap-1.5 px-3.5 text-xs [&_svg]:size-3.5',
  md: 'h-10 gap-2 px-5 text-sm [&_svg]:size-4',
  lg: 'h-11 gap-2 px-6 text-sm [&_svg]:size-[18px]',
  xl: 'h-14 gap-2.5 px-8 text-base [&_svg]:size-5',
  icon: 'h-9 w-9 p-0 [&_svg]:size-4',
  'icon-sm': 'h-8 w-8 p-0 [&_svg]:size-3.5',
}

// The look before the glass draws (first paint, and the permanent look without WebGL2).
const fallback: Record<GlassMaterial, string> = {
  clear:
    'border border-black/10 bg-white/70 text-neutral-900 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900',
  tinted:
    'border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_rgba(0,0,0,0.2)] backdrop-blur-md',
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(function GlassButton(
  {
    children,
    material = 'clear',
    surface,
    size = 'md',
    icon,
    iconPosition = 'start',
    tint,
    pull = true,
    asChild = false,
    tempo,
    className = '',
    type = 'button',
    disabled,
    onClick,
    ...rest
  },
  ref,
) {
  const [pending, setPending] = useState(false)

  // A pill unless the caller supplies its own `rounded-*` class.
  const own = asChild
    ? `${(Children.only(children) as ReactElement<{ className?: string }>).props.className ?? ''} ${className}`
    : className
  const corners = /(^|\s)!?rounded-/.test(own) ? '' : 'rounded-full'
  const classes = `inline-flex shrink-0 cursor-pointer items-center justify-center ${corners} font-semibold whitespace-nowrap select-none outline-none transition-transform focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:opacity-45 [&_svg]:shrink-0 ${sizes[size]} ${fallback[material]}`

  const glass = useGlassSurface(
    surface,
    tint === undefined && !own.includes('--glass-tint') ? DEFAULT_SURFACE : 'liquid',
  )

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled || pending) {
      e.preventDefault()
      return
    }
    const result = onClick?.(e)
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      setPending(true)
      ;(result as Promise<unknown>).finally(() => setPending(false))
    }
  }

  const content = (label: ReactNode) => (
    <>
      <GlassLayer material={material} surface={glass} tint={tint} pull={pull} />
      {icon && iconPosition === 'start' && <GlassSwap>{icon}</GlassSwap>}
      {label !== undefined && label !== null && label !== false && <GlassSwap>{label}</GlassSwap>}
      {icon && iconPosition === 'end' && <GlassSwap>{icon}</GlassSwap>}
    </>
  )

  if (asChild) {
    const child = Children.only(children) as ReactElement<{ className?: string; children?: ReactNode }>
    return cloneElement(
      child,
      {
        ...rest,
        'data-glass-host': '',
        'data-glass-tempo': tempo,
        className: `${classes} ${child.props.className ?? ''} ${className}`,
      } as Record<string, unknown>,
      content(child.props.children),
    )
  }

  return (
    <button
      ref={ref}
      data-glass-host=""
      data-glass-tempo={tempo}
      data-pending={pending ? '' : undefined}
      aria-busy={pending || undefined}
      type={type}
      disabled={disabled || pending}
      onClick={onClick ? handleClick : undefined}
      className={`${classes} ${className}`}
      {...rest}
    >
      {content(children)}
    </button>
  )
})

export default GlassButton
