import type { ElementType, ReactNode } from 'react';
import { cn } from '@/lib/util';

type FontWeight = 'thin' | 'light' | 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
type PredefinedVariant = 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';

interface BetterTypographyProps {
  variant?: PredefinedVariant | string;
  weight?: FontWeight;
  as?: ElementType;
  dir?: 'ltr' | 'rtl' | 'auto';
  className?: string;
  children?: ReactNode;
}

const PREDEFINED_SCALES: Record<PredefinedVariant, string> = {
  xxs: '13-14',
  xs: '14-15',
  sm: '16-17',
  md: '17-18',
  lg: '20-22',
  xl: '22-25',
  '2xl': '26-30',
  '3xl': '30-36',
};

const weightClasses: Record<FontWeight, string> = {
  thin: 'font-thin',
  light: 'font-light',
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
};

const defaultWeights: Record<PredefinedVariant, FontWeight> = {
  xxs: 'normal',
  xs: 'normal',
  sm: 'normal',
  md: 'normal',
  lg: 'medium',
  xl: 'semibold',
  '2xl': 'bold',
  '3xl': 'extrabold',
};

function parseDynamicSizes(input: string): React.CSSProperties {
  const parts = input.split('-');
  const vars = ['--size-base', '--size-sm'];
  const styles: Record<string, string> = {};
  parts.forEach((val, i) => {
    if (i < vars.length) {
      styles[vars[i]] = `${val}px`;
    }
  });
  return styles;
}

export function BetterTypography({
  variant = 'md',
  weight,
  as,
  dir,
  className,
  children,
}: BetterTypographyProps) {
  const scaleString = PREDEFINED_SCALES[variant as PredefinedVariant] ?? variant;
  const sizeStyles = parseDynamicSizes(scaleString);
  const resolvedWeight = weight ?? (defaultWeights[variant as PredefinedVariant] || 'normal');
  const isBlockVariant = ['md', 'lg', 'xl', '2xl', '3xl'].includes(variant);
  const Component = as ?? (isBlockVariant ? 'p' : 'span');

  return (
    <Component
      dir={dir}
      className={cn('responsive-text', weightClasses[resolvedWeight], className)}
      style={sizeStyles}
    >
      {children}
    </Component>
  );
}
