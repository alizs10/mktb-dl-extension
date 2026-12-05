import { BookOpen, ExternalLink, FolderDown, Lock, LogIn, UserCheck } from 'lucide-react';
import browser from 'webextension-polyfill';
import { Badge, Button, Skeleton, Typography } from '@aure/ui';
import { formatBytes, toPersianDigits } from '@/shared/formatters';
import type { CourseContext } from '@/shared/types';
import { sanitizePathSegment } from '@/shared/urlParser';

interface CourseSummaryCardProps {
  context: CourseContext;
  knownTotalBytes: number;
  isCalculatingSizes: boolean;
  onRefresh: () => void;
}

export default function CourseSummaryCard({
  context,
  knownTotalBytes,
  isCalculatingSizes,
  onRefresh,
}: CourseSummaryCardProps) {
  if (context.accessState === 'checking') {
    return (
      <div className="glass rounded-3xl p-4 space-y-3">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (context.accessState !== 'ready') {
    const isAuthIssue = context.accessState === 'unauthenticated';
    const isNoAccess = context.accessState === 'no-access';

    return (
      <div className="glass rounded-3xl p-4 space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="glass-sm rounded-2xl p-3 shrink-0 text-primary">
            {isAuthIssue ? (
              <LogIn className="size-6 text-warning" />
            ) : isNoAccess ? (
              <Lock className="size-6 text-destructive" />
            ) : (
              <BookOpen className="size-6" />
            )}
          </div>
          <div className="space-y-1.5 min-w-0">
            <Typography variant="md" weight="semibold" as="h2">
              {isAuthIssue
                ? 'ورود به حساب مکتب‌خونه'
                : isNoAccess
                  ? 'عدم دسترسی به دوره'
                  : 'صفحه دوره را باز کنید'}
            </Typography>
            <Typography variant="xs" className="text-muted-foreground leading-relaxed block">
              {context.statusMessage}
            </Typography>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAuthIssue || context.accessState === 'not-course-page' || context.accessState === 'idle' ? (
            <Button
              size="sm"
              variant="primary-active"
              className="flex-1"
              rightIcon={<ExternalLink className="size-4.5" />}
              onClick={() => void browser.tabs.create({ url: 'https://maktabkhooneh.org/' })}
            >
              باز کردن مکتب‌خونه
            </Button>
          ) : null}

          <Button size="sm" variant="primary" onClick={onRefresh} className="flex-1">
            بررسی مجدد
          </Button>
        </div>
      </div>
    );
  }

  const totalUnits = context.chapters.reduce((sum, ch) => sum + ch.units.length, 0);
  const folderName = sanitizePathSegment(context.title, 'Course');

  return (
    <div className="glass rounded-3xl p-4 space-y-3">
      <div className="flex-center-between gap-2 flex-wrap">
        <Badge variant="ghost" size="sm" className="max-w-full truncate">
          <span className="inline-flex items-center gap-1.5 truncate">
            <UserCheck className="size-4.5 text-success shrink-0" />
            <span className="truncate">{context.userName ?? 'کاربر وارد شده'}</span>
          </span>
        </Badge>
        <Badge variant="default" size="sm">
          {toPersianDigits(context.chapters.length)} فصل • {toPersianDigits(totalUnits)} مورد
          {isCalculatingSizes
            ? ' • در حال محاسبه حجم...'
            : knownTotalBytes > 0
              ? ` • ${formatBytes(knownTotalBytes)}`
              : ''}
        </Badge>
      </div>

      <Typography variant="md" weight="bold" as="h2" dir="auto" className="leading-snug">
        {context.title}
      </Typography>

      <div className="glass-sm rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-muted-foreground">
        <FolderDown className="size-5 shrink-0 text-primary" />
        <Typography variant="xs" dir="ltr" className="truncate font-mono">
          Downloads/{folderName}/01 - .../
        </Typography>
      </div>
    </div>
  );
}
