import React, { type HTMLAttributes } from 'react';
import { cn } from '@/lib/util';
import { BetterTypography } from '../common/BetterTypography';

export interface BadgeProps extends HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'secondary'
    | 'destructive'
    | 'warning'
    | 'success'
    | 'ghost'
    | 'lime'
    | 'ocean';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  withDot?: boolean;
  children: React.ReactNode;
}

const SIZE_CONFIG = {
  xs: { container: 'px-3 py-1.25 gap-1.5', dot: 'size-2', typography: 'xxs' as const },
  sm: { container: 'px-3.5 py-1.5 gap-2', dot: 'size-2.5', typography: 'xs' as const },
  md: { container: 'px-4.5 py-2 gap-2', dot: 'size-2.5', typography: 'sm' as const },
  lg: { container: 'px-5 py-2.5 gap-2.5', dot: 'size-3', typography: 'md' as const },
} as const;

const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = 'default', size = 'sm', withDot = false, children, ...props }, ref) => {
    const config = SIZE_CONFIG[size];

    return (
      <div
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-full transition-colors focus:outline-none focus:ring-0',
          config.container,
          {
            'liquid-glass-sm bg-primary/30! text-primary': variant === 'default',
            'liquid-glass-sm bg-muted/30! text-muted-foreground': variant === 'secondary',
            'liquid-glass-sm bg-destructive/30! text-destructive': variant === 'destructive',
            'liquid-glass-sm bg-warning/30! text-warning': variant === 'warning',
            'liquid-glass-sm bg-success/30! text-success': variant === 'success',
            'bg-muted/60 dark:bg-secondary/80 text-foreground': variant === 'ghost',
            'liquid-glass-sm bg-lime-accent/30! text-lime-accent': variant === 'lime',
            'liquid-glass-sm bg-ocean/30! text-ocean': variant === 'ocean',
          },
          className,
        )}
        {...props}
      >
        {withDot && (
          <span
            className={cn('rounded-full shrink-0', config.dot, {
              'bg-primary': variant === 'default',
              'bg-muted-foreground': variant === 'secondary' || variant === 'ghost',
              'bg-destructive': variant === 'destructive',
              'bg-warning': variant === 'warning',
              'bg-success': variant === 'success',
              'bg-lime-accent': variant === 'lime',
              'bg-ocean': variant === 'ocean',
            })}
          />
        )}

        <BetterTypography
          variant={config.typography}
          weight="medium"
          className="leading-none whitespace-nowrap"
        >
          {children}
        </BetterTypography>
      </div>
    );
  },
);

Badge.displayName = 'Badge';
export default Badge;
