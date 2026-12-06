import { useEffect, useRef, useState } from 'react';
import {
  ListCheck,
  ListChecks,
  RotateCcw,
  ListXCorner
} from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Modal,
  ModalHeader,
  ProgressBar,
  Typography,
  type BadgeProps,
} from '@aure/ui';
import { formatBytes, formatDurationFa, toPersianDigits } from '@/shared/formatters';
import type { CourseChapter, QueueItemState } from '@/shared/types';
import { getUnitTypeMeta, summarizeChapterUnits } from '@/shared/unitTypes';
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
  onToggleUnit: (unitId: number) => void;
  onToggleChapter: (chapter: CourseChapter) => void;
  onSelectUnits: (unitIds: number[]) => void;
  onClearAll: () => void;
  onChapterVisible: (unitIds: number[]) => void;
  onRetryUnit: (unitId: number) => void;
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

function buildUnitTypeGroups(units: CourseChapter['units']) {
  const map = new Map<
    string,
    { type: number; label: string; unitIds: number[] }
  >();
  for (const unit of units) {
    const meta = getUnitTypeMeta(unit.type, unit.typeDisplay);
    const existing = map.get(meta.label);
    if (existing) {
      existing.unitIds.push(unit.id);
    } else {
      map.set(meta.label, {
        type: unit.type,
        label: meta.label,
        unitIds: [unit.id],
      });
    }
  }
  return Array.from(map.values());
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
  onToggleUnit,
  onToggleChapter,
  onSelectUnits,
  onClearAll,
  onChapterVisible,
  onRetryUnit,
}: ChapterListProps) {
  const [selectModalTarget, setSelectModalTarget] = useState<'all' | number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    for (const ch of chapters) {
      if (chapterHasDownloadingUnit(ch, queueItems)) {
        initial[ch.id] = true;
      }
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
    }
  }, [chapters, queueItems]);

  const allUnitIds = chapters.flatMap((c) => c.units.map((u) => u.id));
  const totalUnits = allUnitIds.length;

  const targetChapter =
    typeof selectModalTarget === 'number'
      ? (chapters.find((c) => c.id === selectModalTarget) ?? null)
      : null;
  const modalUnits = targetChapter
    ? targetChapter.units
    : chapters.flatMap((c) => c.units);
  const modalUnitIds = modalUnits.map((u) => u.id);
  const modalTotalUnits = modalUnitIds.length;
  const unitTypeGroups = buildUnitTypeGroups(modalUnits);
  const modalTitle = targetChapter
    ? `انتخاب محتوای فصل ${toPersianDigits(padIndex(targetChapter.order))}`
    : 'انتخاب محتوا';

  const toggleUnitsSelection = (unitIds: number[], shouldDeselect: boolean) => {
    const next = new Set(selectedUnitIds);
    for (const id of unitIds) {
      if (shouldDeselect) next.delete(id);
      else next.add(id);
    }
    onSelectUnits(Array.from(next));
  };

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
        <Typography variant="md" weight="semibold" className="text-muted-foreground">
          سرفصل‌ها
        </Typography>
        <div className="flex items-center gap-0.5 flex-wrap">
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ListCheck className="size-4" />}
            disabled={isQueueLocked || totalUnits === 0}
            onClick={() => setSelectModalTarget('all')}
          >
            <Typography variant="sm">
              انتخاب {`(${toPersianDigits(allSelectedOrderedIds.length)}/${toPersianDigits(totalUnits)})`}
            </Typography>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ListXCorner className="size-4" />}
            disabled={isQueueLocked} onClick={onClearAll}>
            <Typography variant="sm">
              هیچ‌کدام
            </Typography>
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {chapters.map((chapter) => {
          const isOpen = !!expandedIds[chapter.id];
          const allSelected =
            chapter.units.length > 0 && chapter.units.every((u) => selectedUnitIds.has(u.id));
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
                    <Typography variant="md" weight="semibold" dir="rtl" className="block truncate text-start">
                      {toPersianDigits(padIndex(chapter.order))}- {chapter.title}
                    </Typography>
                    <Typography variant="sm" className="text-muted-foreground">
                      {chapterSummary}
                      {!isChapterSizeReady && isCalculatingSizes
                        ? ' • در حال محاسبه حجم...'
                        : chapterSizeBytes > 0
                          ? ` • ${formatBytes(chapterSizeBytes)}`
                          : ''}
                    </Typography>
                  </div>
                </CollapsibleTrigger>

                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={isQueueLocked || chapter.units.length === 0}
                    title="انتخاب محتوای این فصل"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectModalTarget(chapter.id);
                    }}
                  >
                    <ListCheck className="size-4.5" />
                  </Button>
                </div>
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
                            size="md"
                            checked={checked}
                            disabled={isQueueLocked}
                            onChange={() => onToggleUnit(unit.id)}
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Typography variant="md" weight="medium" dir="rtl" className="text-start truncate">
                                {toPersianDigits(padIndex(unit.order))}. {unit.title}
                              </Typography>
                              {duration && (
                                <Typography variant="sm" className="text-muted-foreground tabular-nums shrink-0">
                                  {duration}
                                </Typography>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-muted-foreground flex-wrap mt-0.5">
                              <Badge variant={typeMeta.badgeVariant} size='sm'>
                                {typeMeta.label}
                              </Badge>
                              {itemSizeBytes > 0 && (
                                <Typography variant="sm" className="tabular-nums">
                                  {formatBytes(itemSizeBytes)}
                                </Typography>
                              )}
                            </div>
                          </div>

                          {badge && (
                            <Badge variant={badge.variant} size="sm" className="shrink-0">
                              {badge.label}
                            </Badge>
                          )}
                        </div>

                        {isDownloading && (
                          <div className="pr-10 space-y-1.5">
                            <div dir="ltr">
                              <ProgressBar
                                size="md"
                                value={qItem?.progressPct ?? 0}
                              />
                            </div>
                            {qItem && qItem.totalBytes > 0 && (
                              <div className="text-muted-foreground">
                                <Typography variant="xs" className="tabular-nums">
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
                                variant="xs"
                                className="text-destructive leading-snug flex-1 min-w-0"
                              >
                                {qItem.error}
                              </Typography>
                            )}
                            <Button
                              size="sm"
                              variant="destructive"
                              leftIcon={<RotateCcw className="size-4.5" />}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRetryUnit(unit.id);
                              }}
                            >
                              <Typography variant="sm" weight="medium">
                                تلاش مجدد
                              </Typography>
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

      <Modal
        open={selectModalTarget !== null}
        onClose={() => setSelectModalTarget(null)}
        size="md"
        className="rounded-3xl glass bg-(--aure-overlay-background)! p-4 md:p-5"
      >
        <ModalHeader title={modalTitle} onClose={() => setSelectModalTarget(null)} />

        <div className="mt-3 space-y-2">
          {(() => {
            const allSelected =
              modalTotalUnits > 0 && modalUnitIds.every((id) => selectedUnitIds.has(id));
            return (
              <button
                type="button"
                disabled={isQueueLocked || modalTotalUnits === 0}
                onClick={() => toggleUnitsSelection(modalUnitIds, allSelected)}
                className={`w-full glass-sm flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-start transition-colors cursor-pointer`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Checkbox
                    size="md"
                    checked={allSelected}
                    disabled={isQueueLocked || modalTotalUnits === 0}
                    onChange={() => { }}
                    className="pointer-events-none"
                  />
                  <ListChecks className="size-5 text-muted-foreground shrink-0" />
                  <Typography variant="md" weight="medium">
                    انتخاب همه
                  </Typography>
                </span>
                <Badge variant={'secondary'} size="sm">
                  {toPersianDigits(modalTotalUnits)} مورد
                </Badge>
              </button>
            );
          })()}

          {unitTypeGroups.length > 0 && (
            <div className="pt-1 space-y-2">
              <Typography variant="sm" className="text-muted-foreground block px-1">
                انتخاب بر اساس نوع
              </Typography>

              {unitTypeGroups.map((group) => {
                const isGroupSelected =
                  group.unitIds.length > 0 &&
                  group.unitIds.every((id) => selectedUnitIds.has(id));

                return (
                  <button
                    key={group.label}
                    type="button"
                    disabled={isQueueLocked}
                    onClick={() => toggleUnitsSelection(group.unitIds, isGroupSelected)}
                    className={`w-full glass-sm flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-start transition-colors cursor-pointer`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        size="md"
                        checked={isGroupSelected}
                        disabled={isQueueLocked}
                        onChange={() => { }}
                        className="pointer-events-none"
                      />
                      <Typography variant="md" weight="medium">
                        {group.label}
                      </Typography>
                    </span>
                    <Badge variant={'secondary'} size="sm">
                      {toPersianDigits(group.unitIds.length)} مورد
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-2">
            <Button
              size="md"
              variant="primary"
              className="w-full"
              onClick={() => setSelectModalTarget(null)}
            >
              <Typography variant="md" weight="medium">
                تایید
              </Typography>
            </Button>
          </div>
        </div>
      </Modal>
    </section >
  );
}
