import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'

type TabsContextValue = {
  value: string | null
  select: (next: string) => void
  baseId: string
}

const TabsContext = createContext<TabsContextValue | null>(null)

function useTabsContext() {
  const ctx = useContext(TabsContext)
  if (!ctx) throw new Error('Tabs components must be rendered inside <Tabs>')
  return ctx
}

export type TabsProps<T extends string> = {
  value?: T
  defaultValue?: T
  onValueChange?: (value: T | null) => void
  className?: string
  children: ReactNode | ((state: { value: T | null }) => ReactNode)
}

export function Tabs<T extends string>({
  value: controlledValue,
  defaultValue,
  onValueChange,
  className,
  children,
}: TabsProps<T>) {
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(defaultValue ?? null)
  const isControlled = controlledValue !== undefined
  const value = (isControlled ? controlledValue : uncontrolledValue) ?? null
  const baseId = useId()

  const select = useCallback(
    (next: string) => {
      if (!isControlled) setUncontrolledValue(next)
      onValueChange?.(next as T)
    },
    [isControlled, onValueChange]
  )

  const ctx = useMemo(() => ({ value, select, baseId }), [value, select, baseId])
  const content = typeof children === 'function' ? children({ value: value as T | null }) : children

  return (
    <TabsContext.Provider value={ctx}>
      <div className={className}>{content}</div>
    </TabsContext.Provider>
  )
}

export type TabsListProps = ComponentPropsWithoutRef<'div'> & {
  orientation?: 'horizontal' | 'vertical'
}

export const TabsList = forwardRef<HTMLDivElement, TabsListProps>(function TabsList(
  { onKeyDown, orientation = 'horizontal', ...rest },
  ref
) {
  const vertical = orientation === 'vertical'
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented) return

    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    const keys = [prevKey, nextKey, 'Home', 'End']
    if (!keys.includes(e.key)) return

    const list = e.currentTarget
    const enabledTabs = Array.from(
      list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled):not([aria-disabled="true"])')
    )
    if (enabledTabs.length === 0) return

    const currentIdx = enabledTabs.indexOf(document.activeElement as HTMLButtonElement)
    let nextIdx = currentIdx

    if (e.key === nextKey) nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % enabledTabs.length
    else if (e.key === prevKey)
      nextIdx = currentIdx < 0 ? enabledTabs.length - 1 : (currentIdx - 1 + enabledTabs.length) % enabledTabs.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = enabledTabs.length - 1

    e.preventDefault()
    const target = enabledTabs[nextIdx]
    target.focus()
    target.click()
  }

  return <div ref={ref} role="tablist" aria-orientation={orientation} onKeyDown={handleKeyDown} {...rest} />
})

export type TabsTabProps = Omit<ComponentPropsWithoutRef<'button'>, 'value'> & {
  value: string
  disabled?: boolean
}

export const TabsTab = forwardRef<HTMLButtonElement, TabsTabProps>(function TabsTab(
  { value, disabled = false, onClick, ...rest },
  ref
) {
  const { value: selectedValue, select, baseId } = useTabsContext()
  const isSelected = selectedValue === value

  return (
    <button
      ref={ref}
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-controls={`${baseId}-panel-${value}`}
      aria-selected={isSelected}
      aria-disabled={disabled || undefined}
      data-disabled={disabled ? '' : undefined}
      disabled={disabled}
      tabIndex={isSelected ? 0 : -1}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented && !disabled) {
          select(value)
        }
      }}
      {...rest}
    />
  )
})

export type TabsPanelProps = ComponentPropsWithoutRef<'div'> & {
  value: string
  keepMounted?: boolean
}

export const TabsPanel = forwardRef<HTMLDivElement, TabsPanelProps>(function TabsPanel(
  { value, keepMounted = true, ...rest },
  ref
) {
  const { value: selectedValue, baseId } = useTabsContext()
  const isSelected = selectedValue === value

  if (!isSelected && !keepMounted) return null

  return (
    <div
      ref={ref}
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      hidden={!isSelected}
      {...rest}
    />
  )
})
