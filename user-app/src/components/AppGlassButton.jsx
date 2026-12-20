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

  return (
    <button type={type} className={className} {...rest}>
      {children}
    </button>
  );
}
