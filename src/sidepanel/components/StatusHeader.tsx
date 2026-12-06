import { RefreshCw, User } from 'lucide-react';
import { Button, Typography } from '@aure/ui';
import ThemeToggle from '@/components/common/ThemeToggle';

interface StatusHeaderProps {
  onRefresh: () => void;
  isRefreshing: boolean;
  userName?: string;
}

export default function StatusHeader({
  onRefresh,
  isRefreshing,
  userName,
}: StatusHeaderProps) {
  return (
    <header className="fixed inset-x-0 top-0 shrink-0 z-20 px-3.5 pt-3.5 bg-linear-to-b from-background to-transparent">
      <div className="glass rounded-3xl px-4 py-3 flex-center-between gap-2">
        <Typography variant="lg" weight="bold" className="truncate">
          دانلودر مکتب‌خونه
        </Typography>

        <div className="flex items-center gap-1.5 shrink-0">

          {userName && (
            <Button
              size="md"
              variant="muted"
              leftIcon={<User className="size-4.5 shrink-0" />}
              className="max-w-36 pointer-events-none"
              tabIndex={-1}
            >
              <Typography variant="sm" weight="medium" className="truncate">
                {userName}
              </Typography>
            </Button>
          )}

          <Button
            size="icon"
            variant="ghost"
            onClick={onRefresh}
            title="بروزرسانی وضعیت تب فعال"
            aria-label="بروزرسانی وضعیت تب فعال"
          >
            <RefreshCw className={`size-5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
