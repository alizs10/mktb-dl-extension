import { AlertCircle, BookOpen, ExternalLink, FolderDown, Loader2, Lock, LogIn, RefreshCw } from 'lucide-react';
import browser from 'webextension-polyfill';
import { Button, Result, Typography, type ResultVariant } from '@aure/ui';
import { formatBytes, toPersianDigits } from '@/shared/formatters';
import type { AccessState, CourseContext } from '@/shared/types';
import { getUnitTypeMeta } from '@/shared/unitTypes';
import { sanitizePathSegment } from '@/shared/urlParser';

interface CourseSummaryCardProps {
  context: CourseContext;
  knownTotalBytes: number;
  isCalculatingSizes: boolean;
  onRefresh: () => void;
}

type PreReadyState = Exclude<AccessState, 'ready' | 'checking'>;

const PRE_READY_CONFIG: Record<
  PreReadyState,
  {
    variant: ResultVariant;
    title: string;
    showOpenMaktab: boolean;
    icon: React.ReactNode;
  }
> = {
  idle: {
    variant: 'default',
    title: 'صفحه دوره را باز کنید',
    showOpenMaktab: true,
    icon: <BookOpen className="size-6" />,
  },
  'not-course-page': {
    variant: 'default',
    title: 'صفحه دوره را باز کنید',
    showOpenMaktab: true,
    icon: <BookOpen className="size-6" />,
  },
  unauthenticated: {
    variant: 'warning',
    title: 'ورود به حساب مکتب‌خونه',
    showOpenMaktab: true,
    icon: <LogIn className="size-6" />,
  },
  'no-access': {
    variant: 'error',
    title: 'عدم دسترسی به دوره',
    showOpenMaktab: false,
    icon: <Lock className="size-6" />,
  },
  error: {
    variant: 'error',
    title: 'خطا در دریافت اطلاعات دوره',
    showOpenMaktab: false,
    icon: <AlertCircle className="size-6" />,
  },
};

export default function CourseSummaryCard({
  context,
  knownTotalBytes,
  isCalculatingSizes,
  onRefresh,
}: CourseSummaryCardProps) {
  if (context.accessState === 'checking') {
    return (
      <Result
        variant="default"
        icon={<Loader2 className="size-6 animate-spin" />}
        title="در حال بررسی..."
        description={context.statusMessage}
      />
    );
  }

  if (context.accessState !== 'ready') {
    const config = PRE_READY_CONFIG[context.accessState];

    return (
      <Result
        variant={config.variant}
        icon={config.icon}
        title={config.title}
        description={context.statusMessage}
      >
        <div className="flex flex-wrap items-center gap-2 w-full">
          {config.showOpenMaktab && (
            <Button
              size="md"
              variant="primary-active"
              className="flex-1 whitespace-nowrap"
              rightIcon={<ExternalLink className="size-4.5" />}
              onClick={() => void browser.tabs.create({ url: 'https://maktabkhooneh.org/' })}
            >
              <Typography variant="sm" weight="medium">
                باز کردن مکتب‌خونه
              </Typography>
            </Button>
          )}

          <Button
            size="md"
            variant="primary"
            onClick={onRefresh}
            className="flex-1 whitespace-nowrap"
            rightIcon={<RefreshCw className="size-4.5" />}
          >
            <Typography variant="sm" weight="medium">
              بررسی مجدد
            </Typography>
          </Button>
        </div>
      </Result>
    );
  }

  const folderName = sanitizePathSegment(context.title, 'Course');

  const unitCountsByLabel = new Map<string, number>();
  for (const chapter of context.chapters) {
    for (const unit of chapter.units) {
      const { label } = getUnitTypeMeta(unit.type, unit.typeDisplay);
      unitCountsByLabel.set(label, (unitCountsByLabel.get(label) ?? 0) + 1);
    }
  }

  return (
    <div className="glass rounded-3xl p-4 space-y-3">
      <Typography variant="lg" weight="bold" as="h2" dir="auto" className="leading-snug">
        {context.title}
      </Typography>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-muted-foreground">
          <Typography variant="sm">تعداد فصل‌ها</Typography>
          <Typography variant="sm" weight="medium" className="text-foreground">
            {toPersianDigits(context.chapters.length)}
          </Typography>
        </div>

        {Array.from(unitCountsByLabel.entries()).map(([label, count]) => (
          <div key={label} className="flex items-center justify-between text-muted-foreground">
            <Typography variant="sm">{label}</Typography>
            <Typography variant="sm" weight="medium" className="text-foreground">
              {toPersianDigits(count)}
            </Typography>
          </div>
        ))}

        {(isCalculatingSizes || knownTotalBytes > 0) && (
          <div className="flex items-center justify-between text-muted-foreground">
            <Typography variant="sm">حجم کل</Typography>
            <Typography variant="sm" weight="medium" className="text-foreground">
              {isCalculatingSizes ? 'در حال محاسبه...' : formatBytes(knownTotalBytes)}
            </Typography>
          </div>
        )}
      </div>

      <div className="glass-sm rounded-2xl px-3.5 py-2.5 flex-center-between gap-2.5 text-muted-foreground">
        <div className="flex-row-center gap-x-1">
          <FolderDown className="size-5 shrink-0" />
          <Typography variant="sm" className="text-nowrap text-muted-foreground">
            مسیر ذخیره
          </Typography>
        </div>
        <Typography variant="sm" dir="ltr" className="truncate">
          Downloads/{folderName}
        </Typography>
      </div>
    </div>
  );
}
