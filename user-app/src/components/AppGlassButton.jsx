import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { GlassButton } from './liquid-glass/glass-button';

export default function AppGlassButton({
  material = 'tinted',
  pull = false,
  size = 'md',
  tint,
  tempo,
  icon,
  iconPosition,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const { liquidGlass } = useTheme();

  if (liquidGlass) {
    return (
      <GlassButton
        type={type}
        material={material}
        pull={pull}
        size={size}
        tint={tint}
        tempo={tempo}
        icon={icon}
        iconPosition={iconPosition}
        className={className}
        {...rest}
      >
        {children}
      </GlassButton>
    );
  }

  const hasCorners = /(^|\s)!?rounded-/.test(className);
  const baseFallback = `inline-flex shrink-0 cursor-pointer items-center justify-center ${
    hasCorners ? '' : 'rounded-full'
  } font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0 active:scale-[0.97] transition-transform`;

  return (
    <button type={type} className={`${baseFallback} ${className}`} {...rest}>
      {children}
    </button>
  );
}
