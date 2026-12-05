import { Clock, Download, Gauge, HardDrive, Pause, Play, RotateCcw, X } from 'lucide-react';
import { Button, ProgressBar, Typography } from '@aure/ui';
import {
  formatBytes,
  formatRemainingTimeFa,
  formatSpeed,
  toPersianDigits,
} from '@/shared/formatters';
import type { DownloadSessionState } from '@/shared/types';

interface QueueFooterProps {
  canStart: boolean;
  selectedCount: number;
  selectedKnownBytes: number;
  isCalculatingSelected: boolean;
  isCalculatingQueue: boolean;
  session: DownloadSessionState;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetryFailed: () => void;
}

export default function QueueFooter({
  canStart,
  selectedCount,
  selectedKnownBytes,
  isCalculatingSelected,
  isCalculatingQueue,
  session,
  onStart,
  onPause,
  onResume,
  onCancel,
  onRetryFailed,
}: QueueFooterProps) {
  const items = Object.values(session.items);
  const total = items.length;
  const finished = items.filter((i) => i.status === 'completed' || i.status === 'skipped').length;
  const failed = items.filter((i) => i.status === 'failed').length;
  const activeItems = items.filter((i) => i.status === 'downloading' || i.status === 'fetching');

  let downloadedBytes = 0;
  let queueTotalBytes = 0;
  for (const item of items) {
    const knownSize = item.totalBytes || session.unitSizesBytes[item.unitId] || 0;
    queueTotalBytes += knownSize;
    if (item.status === 'completed' || item.status === 'skipped') {
      downloadedBytes += item.bytesReceived || knownSize;
    } else if (item.status === 'downloading') {
      downloadedBytes += item.bytesReceived || 0;
    }
  }

  const activeProgressSum = activeItems.reduce((sum, item) => sum + item.progressPct / 100, 0);
  const overallPercent =
    total > 0 ? Math.round(((finished + activeProgressSum) / total) * 100) : 0;

  const remainingBytes = Math.max(0, queueTotalBytes - downloadedBytes);
  const allRemainingKnown = items.every(
    (item) =>
      item.status === 'completed' ||
      item.status === 'skipped' ||
      (item.totalBytes || session.unitSizesBytes[item.unitId] || 0) > 0,
  );

  let remainingTimeLabel = '';
  if (session.isRunning && !session.isPaused) {
    if (isCalculatingQueue || !allRemainingKnown || session.speedBytesPerSec <= 0 || queueTotalBytes <= 0) {
      remainingTimeLabel = 'در حال محاسبه...';
    } else if (remainingBytes <= 0) {
      remainingTimeLabel = 'در حال تکمیل...';
    } else {
      remainingTimeLabel = formatRemainingTimeFa(remainingBytes / session.speedBytesPerSec);
    }
  }

  return (
    <footer className="shrink-0 z-20 px-3.5 pb-3.5 pt-2.5 border-t border-border/50 bg-background/85 backdrop-blur-md shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.22)]">
      <div className="glass rounded-3xl p-4 space-y-3">
        {total > 0 ? (
          <div className="space-y-2.5">
            <div className="flex-center-between gap-2">
              <Typography variant="sm" weight="medium" className="truncate">
                {session.isPaused
                  ? 'صف دانلود متوقف شده'
                  : session.isRunning
                    ? `در حال دانلود (${toPersianDigits(activeItems.length)} همزمان)`
                    : failed > 0
                      ? `اتمام با ${toPersianDigits(failed)} خطا`
                      : 'همه دانلودها تکمیل شد'}
              </Typography>
              <Typography variant="xs" className="text-muted-foreground tabular-nums shrink-0">
                {toPersianDigits(finished)} از {toPersianDigits(total)}
              </Typography>
            </div>

            <ProgressBar value={overallPercent} />

            <div className="flex-center-between gap-x-3 gap-y-1.5 text-muted-foreground flex-wrap pt-0.5">
              <div className="inline-flex items-center gap-1.5">
                <HardDrive className="size-4.5 text-primary shrink-0" />
                <Typography variant="xs" className="tabular-nums">
                  {formatBytes(downloadedBytes)}
                  {isCalculatingQueue
                    ? ' از در حال محاسبه...'
                    : queueTotalBytes > 0
                      ? ` از ${formatBytes(queueTotalBytes)}`
                      : ''}
                </Typography>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Gauge className="size-4.5 text-primary shrink-0" />
                <Typography variant="xs" className="tabular-nums">
                  {session.isRunning && !session.isPaused
                    ? formatSpeed(session.speedBytesPerSec)
                    : 'متوقف'}
                </Typography>
              </div>
            </div>

            {remainingTimeLabel && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="size-4 text-primary shrink-0" />
                <Typography variant="xs" className="tabular-nums">
                  زمان باقیمانده: {remainingTimeLabel}
                </Typography>
              </div>
            )}
          </div>
        ) : (
          selectedCount > 0 &&
          (isCalculatingSelected || selectedKnownBytes > 0) && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <HardDrive className="size-4.5 text-primary shrink-0" />
              <Typography variant="xs" className="tabular-nums">
                حجم موارد انتخابی:{' '}
                {isCalculatingSelected ? 'در حال محاسبه...' : formatBytes(selectedKnownBytes)}
              </Typography>
            </div>
          )
        )}

        <div className="flex items-center gap-2">
          {!session.isRunning ? (
            <>
              <Button
                variant="primary-active"
                size="md"
                className="flex-1"
                disabled={!canStart || selectedCount === 0}
                leftIcon={<Download className="size-5" />}
                onClick={onStart}
              >
                شروع دانلود ({toPersianDigits(selectedCount)})
              </Button>
              {failed > 0 && (
                <Button
                  variant="destructive"
                  size="md"
                  leftIcon={<RotateCcw className="size-4.5" />}
                  onClick={onRetryFailed}
                >
                  تلاش مجدد ({toPersianDigits(failed)})
                </Button>
              )}
            </>
          ) : (
            <>
              {session.isPaused ? (
                <Button
                  variant="success-active"
                  size="md"
                  className="flex-1"
                  leftIcon={<Play className="size-5" />}
                  onClick={onResume}
                >
                  ادامه دانلود
                </Button>
              ) : (
                <Button
                  variant="warning"
                  size="md"
                  className="flex-1"
                  leftIcon={<Pause className="size-5" />}
                  onClick={onPause}
                >
                  توقف موقت
                </Button>
              )}
              <Button
                variant="destructive"
                size="icon"
                title="لغو صف دانلود"
                aria-label="لغو صف دانلود"
                onClick={onCancel}
              >
                <X className="size-6" />
              </Button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
