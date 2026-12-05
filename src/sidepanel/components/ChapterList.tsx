import { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  FileCode2,
  FileText,
  Film,
  Headphones,
  Laptop,
  Link2,
  RotateCcw,
} from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  ProgressBar,
  Typography,
  type BadgeProps,
} from '@aure/ui';
import { formatBytes, formatDurationFa, toPersianDigits } from '@/shared/formatters';
import type { CourseChapter, QueueItemState } from '@/shared/types';
import { getUnitTypeMeta, summarizeChapterUnits, UNIT_TYPE } from '@/shared/unitTypes';
import { padIndex } from '@/shared/urlParser';

interface ChapterListProps {
  chapters: CourseChapter[];
  selectedUnitIds: Set<number>;
  queueItems: Record<number, QueueItemState>;
  completedUnitIds: Record<number, boolean>;
  unitSizesBytes: Record<number, number>;
  resolvedSizeUnitIds: Record<number, boolean>;
  isCalculatingSizes: boolean;
  isQueueLocked: boolean;
  isExportingLinks: boolean;
  onToggleUnit: (unitId: number) => void;
  onToggleChapter: (chapter: CourseChapter) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onChapterVisible: (unitIds: number[]) => void;
  onRetryUnit: (unitId: number) => void;
  onExportSelectedLinks: (unitIds: number[], label: string) => void;
}

function renderUnitTypeIcon(type: number) {
  const cls = 'size-5 text-muted-foreground shrink-0';
  switch (type) {
    case UNIT_TYPE.VIDEO:
      return <Film className={cls} />;
    case UNIT_TYPE.AUDIO:
      return <Headphones className={cls} />;
    case UNIT_TYPE.QUIZ:
      return <ClipboardCheck className={cls} />;
    case UNIT_TYPE.PROJECT:
      return <FileCode2 className={cls} />;
    case UNIT_TYPE.ONLINE_PROJECT:
      return <Laptop className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

function chapterHasDownloadingUnit(
  chapter: CourseChapter,
  queueItems: Record<number, QueueItemState>,
): boolean {
  return chapter.units.some((u) => {
    const status = queueItems[u.id]?.status;
    return status === 'downloading' || status === 'fetching';
  });
}

function getStatusBadge(
  item: QueueItemState | undefined,
  wasCompleted: boolean,
): { label: string; variant: BadgeProps['variant'] } | null {
  if (item) {
    switch (item.status) {
      case 'pending':
        return { label: 'در صف', variant: 'secondary' };
      case 'fetching':
        return { label: 'دریافت لینک...', variant: 'default' };
      case 'downloading':
        return { label: 'در حال دانلود', variant: 'default' };
      case 'completed':
        return { label: 'تکمیل شد', variant: 'success' };
      case 'skipped':
        return { label: 'قبلاً دانلود شده', variant: 'lime' };
      case 'failed':
        return { label: 'ناموفق', variant: 'destructive' };
      default:
        return null;
    }
  }
  if (wasCompleted) {
    return { label: 'قبلاً دانلود شده', variant: 'success' };
  }
  return null;
}

export default function ChapterList({
  chapters,
  selectedUnitIds,
  queueItems,
  completedUnitIds,
  unitSizesBytes,
  resolvedSizeUnitIds,
  isCalculatingSizes,
  isQueueLocked,
  isExportingLinks,
  onToggleUnit,
  onToggleChapter,
  onSelectAll,
  onClearAll,
  onChapterVisible,
  onRetryUnit,
  onExportSelectedLinks,
}: ChapterListProps) {
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    for (const ch of chapters) {
      if (chapterHasDownloadingUnit(ch, queueItems)) {
        initial[ch.id] = true;
      }
    }
    if (Object.keys(initial).length === 0 && chapters[0]) {
      initial[chapters[0].id] = true;
    }
    return initial;
  });

  const prevDownloadingChapterIdsRef = useRef<Set<number>>(
    new Set(chapters.filter((ch) => chapterHasDownloadingUnit(ch, queueItems)).map((ch) => ch.id)),
  );

  useEffect(() => {
    const currentDownloadingIds = new Set<number>();
    const newlyDownloadingIds: number[] = [];

    for (const ch of chapters) {
      if (chapterHasDownloadingUnit(ch, queueItems)) {
        currentDownloadingIds.add(ch.id);
        if (!prevDownloadingChapterIdsRef.current.has(ch.id)) {
          newlyDownloadingIds.push(ch.id);
        }
      }
    }

    prevDownloadingChapterIdsRef.current = currentDownloadingIds;

    if (newlyDownloadingIds.length > 0) {
      setExpandedIds((prev) => {
        const next = { ...prev };
        for (const id of newlyDownloadingIds) {
          next[id] = true;
        }
        return next;
      });
      return;
    }

    const first = chapters[0];
    if (first && currentDownloadingIds.size === 0) {
      setExpandedIds((prev) => (Object.keys(prev).length === 0 ? { [first.id]: true } : prev));
    }
  }, [chapters, queueItems]);

  const totalUnits = chapters.reduce((acc, c) => acc + c.units.length, 0);

  const toggleExpand = (chapter: CourseChapter) => {
    const nextOpen = !expandedIds[chapter.id];
    setExpandedIds((prev) => ({ ...prev, [chapter.id]: nextOpen }));
    if (nextOpen) {
      onChapterVisible(chapter.units.map((u) => u.id));
    }
  };

  const allSelectedOrderedIds = chapters.flatMap((ch) =>
    ch.units.filter((u) => selectedUnitIds.has(u.id)).map((u) => u.id),
  );

  return (
    <section className="space-y-3">
      <div className="flex-center-between gap-2 flex-wrap px-1">
        <Typography variant="sm" weight="semibold" className="text-muted-foreground">
          سرفصل‌ها ({toPersianDigits(selectedUnitIds.size)} از {toPersianDigits(totalUnits)} انتخاب شده)
        </Typography>
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            size="xs"
            variant="ghost"
            leftIcon={<Link2 className="size-3.5" />}
            disabled={allSelectedOrderedIds.length === 0 || isExportingLinks}
            onClick={() =>
              onExportSelectedLinks(allSelectedOrderedIds, 'لینک‌های انتخاب‌شده دوره')
            }
          >
            خروجی لینک
          </Button>
          <Button size="xs" variant="ghost" disabled={isQueueLocked} onClick={onSelectAll}>
            انتخاب همه
          </Button>
          <Button size="xs" variant="ghost" disabled={isQueueLocked} onClick={onClearAll}>
            هیچ‌کدام
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {chapters.map((chapter) => {
          const isOpen = !!expandedIds[chapter.id];
          const allSelected =
            chapter.units.length > 0 && chapter.units.every((u) => selectedUnitIds.has(u.id));
          const chapterSelectedIds = chapter.units
            .filter((u) => selectedUnitIds.has(u.id))
            .map((u) => u.id);
          const chapterSizeBytes = chapter.units.reduce(
            (sum, u) => sum + (queueItems[u.id]?.totalBytes || unitSizesBytes[u.id] || 0),
            0,
          );
          const isChapterSizeReady = chapter.units.every(
            (u) =>
              Boolean(resolvedSizeUnitIds[u.id]) ||
              (queueItems[u.id]?.totalBytes || unitSizesBytes[u.id] || 0) > 0,
          );
          const chapterSummary = toPersianDigits(summarizeChapterUnits(chapter.units));

          return (
            <Collapsible
              key={chapter.id}
              open={isOpen}
              onOpenChange={() => toggleExpand(chapter)}
              className="glass rounded-3xl overflow-hidden"
            >
              <div className="flex items-center gap-2.5 px-4 py-3.5">
                <Checkbox
                  size="md"
                  checked={allSelected}
                  disabled={isQueueLocked}
                  onChange={() => onToggleChapter(chapter)}
                />

                <CollapsibleTrigger className="flex-1 min-w-0 p-0 text-start">
                  <div className="min-w-0">
                    <Typography variant="sm" weight="semibold" dir="auto" className="block truncate">
                      {toPersianDigits(padIndex(chapter.order))} — {chapter.title}
                    </Typography>
                    <Typography variant="xs" className="text-muted-foreground">
                      {chapterSummary}
                      {!isChapterSizeReady && isCalculatingSizes
                        ? ' • در حال محاسبه حجم...'
                        : chapterSizeBytes > 0
                          ? ` • ${formatBytes(chapterSizeBytes)}`
                          : ''}
                    </Typography>
                  </div>
                </CollapsibleTrigger>

                <Button
                  size="icon-xs"
                  variant="ghost"
                  disabled={chapterSelectedIds.length === 0 || isExportingLinks}
                  title="خروجی لینک‌های انتخاب‌شده این فصل"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExportSelectedLinks(chapterSelectedIds, chapter.title);
                  }}
                >
                  <Link2 className="size-4" />
                </Button>
              </div>

              <CollapsiblePanel className="border-t border-border/40">
                <div className="p-3 space-y-2">
                  {chapter.units.map((unit) => {
                    const checked = selectedUnitIds.has(unit.id);
                    const qItem = queueItems[unit.id];
                    const badge = getStatusBadge(qItem, !!completedUnitIds[unit.id]);
                    const typeMeta = getUnitTypeMeta(unit.type, unit.typeDisplay);
                    const duration = formatDurationFa(unit.effortSeconds);
                    const itemSizeBytes = qItem?.totalBytes || unitSizesBytes[unit.id] || 0;
                    const isDownloading =
                      qItem?.status === 'downloading' || qItem?.status === 'fetching';
                    const isFailed = qItem?.status === 'failed';

                    return (
                      <div
                        key={unit.id}
                        onClick={() => {
                          if (!isQueueLocked) onToggleUnit(unit.id);
                        }}
                        className="rounded-2xl px-3 py-2.5 hover:bg-background/40 transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <Checkbox
                            size="sm"
                            checked={checked}
                            disabled={isQueueLocked}
                            onChange={() => onToggleUnit(unit.id)}
                          />

                          {renderUnitTypeIcon(unit.type)}

                          <div className="flex-1 min-w-0">
                            <Typography variant="sm" weight="medium" dir="auto" className="block truncate">
                              {toPersianDigits(padIndex(unit.order))}. {unit.title}
                            </Typography>
                            <div className="flex items-center gap-1.5 text-muted-foreground flex-wrap mt-0.5">
                              <Badge variant={typeMeta.badgeVariant} size="xs">
                                {typeMeta.label}
                              </Badge>
                              {duration && (
                                <Typography variant="xxs" className="tabular-nums">
                                  {duration}
                                </Typography>
                              )}
                              {itemSizeBytes > 0 && (
                                <Typography variant="xxs" className="tabular-nums">
                                  • {formatBytes(itemSizeBytes)}
                                </Typography>
                              )}
                            </div>
                          </div>

                          {badge && (
                            <Badge variant={badge.variant} size="xs" className="shrink-0">
                              {badge.label}
                            </Badge>
                          )}
                        </div>

                        {isDownloading && (
                          <div className="pr-10 space-y-1.5">
                            <ProgressBar
                              size="sm"
                              showThumb={false}
                              value={qItem?.progressPct ?? 0}
                            />
                            {qItem && qItem.totalBytes > 0 && (
                              <div className="text-muted-foreground">
                                <Typography variant="xxs" className="tabular-nums">
                                  {formatBytes(qItem.bytesReceived)} از {formatBytes(qItem.totalBytes)}
                                </Typography>
                              </div>
                            )}
                          </div>
                        )}

                        {isFailed && (
                          <div className="pr-10 flex items-center justify-between gap-2 flex-wrap">
                            {qItem.error && (
                              <Typography
                                variant="xxs"
                                className="text-destructive leading-snug flex-1 min-w-0"
                              >
                                {qItem.error}
                              </Typography>
                            )}
                            <Button
                              size="xs"
                              variant="destructive"
                              leftIcon={<RotateCcw className="size-4" />}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRetryUnit(unit.id);
                              }}
                            >
                              تلاش مجدد
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CollapsiblePanel>
            </Collapsible>
          );
        })}
      </div>
    </section>
  );
}
