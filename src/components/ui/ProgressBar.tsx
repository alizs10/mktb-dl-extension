import type { CSSProperties } from 'react';
import { cn } from '@/lib/util';
import { toPersianDigits } from '@/shared/formatters';
import { BetterTypography } from '../common/BetterTypography';

interface ProgressBarProps {
  value: number;
  fillClassName?: string;
  fillStyle?: CSSProperties;
  showThumb?: boolean;
  compact?: boolean;
}

export default function ProgressBar({
  value,
  fillClassName = 'bg-primary/60',
  fillStyle,
  showThumb = true,
  compact = false,
}: ProgressBarProps) {
  const percent = Math.max(0, Math.min(100, value));

  return (
    <div className={cn('relative w-full flex items-center', compact ? 'h-7' : 'h-8')} dir="ltr">
      <div
        className={cn(
          'absolute inset-x-0 rounded-3xl liquid-glass overflow-hidden',
          compact ? 'h-3' : 'h-4.5',
        )}
      >
        <div
          className={cn(
            'absolute inset-y-0 left-0 rounded-full transition-all duration-300 ease-out',
            fillClassName,
          )}
          style={{ width: `${percent}%`, ...fillStyle }}
        />
      </div>

      {showThumb && (
        <div
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none z-10 transition-all duration-300 ease-out"
          style={{ left: `clamp(26px, ${percent}%, calc(100% - 26px))` }}
        >
          <div
            className={cn(
              'rounded-full liquid-glass bg-background/75 flex-center shadow-lg -translate-x-1/2',
              compact ? 'h-7 w-12' : 'h-8.5 w-13',
            )}
          >
            <BetterTypography variant="xxs" weight="semibold" className="text-foreground tabular-nums">
              {toPersianDigits(Math.round(percent))}٪
            </BetterTypography>
          </div>
        </div>
      )}
    </div>
  );
}
