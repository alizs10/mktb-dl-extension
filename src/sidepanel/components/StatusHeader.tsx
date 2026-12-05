import { RefreshCw } from 'lucide-react';
import { Badge, Button, Typography, type BadgeProps } from '@aure/ui';
import ThemeToggle from '@/components/common/ThemeToggle';
import type { AccessState } from '@/shared/types';

const STATUS_BADGE: Record<AccessState, { label: string; variant: BadgeProps['variant'] }> = {
  idle: { label: 'در انتظار', variant: 'secondary' },
  'not-course-page': { label: 'صفحه دوره باز نیست', variant: 'secondary' },
  checking: { label: 'در حال بررسی...', variant: 'default' },
  unauthenticated: { label: 'نیاز به ورود', variant: 'warning' },
  'no-access': { label: 'بدون دسترسی', variant: 'destructive' },
  ready: { label: 'دسترسی تایید شد', variant: 'success' },
  error: { label: 'خطا', variant: 'destructive' },
};

interface StatusHeaderProps {
  accessState: AccessState;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export default function StatusHeader({
  accessState,
  onRefresh,
  isRefreshing,
}: StatusHeaderProps) {
  const badge = STATUS_BADGE[accessState];

  return (
    <header className="glass rounded-3xl px-4 py-3 flex-center-between gap-2">
      <div className="flex flex-col gap-1.5 min-w-0">
        <Typography variant="md" weight="bold" className="truncate">
          دانلودر مکتب‌خونه
        </Typography>
        <Badge variant={badge.variant} size="sm" withDot className="w-fit">
          {badge.label}
        </Badge>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onRefresh}
          title="بروزرسانی وضعیت تب فعال"
          aria-label="بروزرسانی وضعیت تب فعال"
        >
          <RefreshCw className={`size-5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </Button>

        <ThemeToggle />
      </div>
    </header>
  );
}
