import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import browser from 'webextension-polyfill';
import { Toaster, toast } from '@aure/ui';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { toPersianDigits } from '@/shared/formatters';
import { getQualityLabel } from '@/shared/quality';
import {
  isExerciseOrQuizUnit,
  isTextOrAudioUnit,
  isUnitIncludedBySettings,
} from '@/shared/unitTypes';
import type { BackgroundCommand, BackgroundEvent } from '@/shared/messages';
import type {
  CourseChapter,
  CourseContext,
  DownloadSessionState,
  ExportLinksResult,
} from '@/shared/types';
import StatusHeader from './components/StatusHeader';
import CourseSummaryCard from './components/CourseSummaryCard';
import SettingsPanel from './components/SettingsPanel';
import ChapterList from './components/ChapterList';
import QueueFooter from './components/QueueFooter';
import ExportLinksModal from './components/ExportLinksModal';

const EMPTY_CONTEXT: CourseContext = {
  tabId: null,
  url: '',
  slug: null,
  courseId: null,
  title: '',
  userName: null,
  accessState: 'checking',
  statusMessage: 'در حال بررسی صفحه فعال...',
  chapters: [],
};

const EMPTY_SESSION: DownloadSessionState = {
  courseId: null,
  courseTitle: '',
  isRunning: false,
  isPaused: false,
  isCalculatingSizes: false,
  activeUnitIds: [],
  items: {},
  completedUnitIds: {},
  unitSizesBytes: {},
  resolvedSizeUnitIds: {},
  speedBytesPerSec: 0,
};

function sendCommand(cmd: BackgroundCommand) {
  return browser.runtime.sendMessage(cmd);
}

export default function App() {
  const initSettings = useSettingsStore((s) => s.init);
  const settings = useSettingsStore((s) => s.settings);
  const settingsLoaded = useSettingsStore((s) => s.loaded);

  const [courseContext, setCourseContext] = useState<CourseContext>(EMPTY_CONTEXT);
  const [session, setSession] = useState<DownloadSessionState>(EMPTY_SESSION);
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<number>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTitle, setExportModalTitle] = useState('');
  const [isExportingLinks, setIsExportingLinks] = useState(false);
  const [exportResult, setExportResult] = useState<ExportLinksResult | null>(null);
  const autoSelectedCourseIdRef = useRef<number | null>(null);

  useEffect(() => {
    void initSettings();

    const port = browser.runtime.connect({ name: 'sidepanel' });
    port.onMessage.addListener((raw: unknown) => {
      const msg = raw as BackgroundEvent | undefined;
      if (msg?.type === 'STATE_SYNC') {
        setCourseContext(msg.courseContext);
        setSession(msg.session);
      }
    });

    void sendCommand({ type: 'GET_STATE' }).then((res) => {
      const state = res as { courseContext: CourseContext; session: DownloadSessionState } | undefined;
      if (state) {
        setCourseContext(state.courseContext);
        setSession(state.session);
      }
    });

    return () => {
      port.disconnect();
    };
  }, [initSettings]);

  useEffect(() => {
    if (courseContext.accessState !== 'ready' || !courseContext.courseId) {
      autoSelectedCourseIdRef.current = null;
      setSelectedUnitIds(new Set());
      return;
    }
    if (!settingsLoaded) return;
    if (autoSelectedCourseIdRef.current === courseContext.courseId) return;
    autoSelectedCourseIdRef.current = courseContext.courseId;
    const defaultIds = courseContext.chapters.flatMap((ch) =>
      ch.units.filter((u) => isUnitIncludedBySettings(u.type, settings)).map((u) => u.id),
    );
    setSelectedUnitIds(new Set(defaultIds));
  }, [courseContext.courseId, courseContext.accessState, courseContext.chapters, settingsLoaded, settings]);

  const orderedSelectedIds = useMemo(() => {
    const ordered: number[] = [];
    for (const ch of courseContext.chapters) {
      for (const u of ch.units) {
        if (selectedUnitIds.has(u.id)) ordered.push(u.id);
      }
    }
    return ordered;
  }, [courseContext.chapters, selectedUnitIds]);

  const activeSessionForThisCourse =
    session.courseId === courseContext.courseId ? session : EMPTY_SESSION;

  const knownCourseTotalBytes = useMemo(() => {
    let sum = 0;
    for (const ch of courseContext.chapters) {
      for (const u of ch.units) {
        sum +=
          activeSessionForThisCourse.items[u.id]?.totalBytes ||
          activeSessionForThisCourse.unitSizesBytes[u.id] ||
          0;
      }
    }
    return sum;
  }, [courseContext.chapters, activeSessionForThisCourse.items, activeSessionForThisCourse.unitSizesBytes]);

  const selectedKnownBytes = useMemo(() => {
    let sum = 0;
    for (const id of orderedSelectedIds) {
      sum +=
        activeSessionForThisCourse.items[id]?.totalBytes ||
        activeSessionForThisCourse.unitSizesBytes[id] ||
        0;
    }
    return sum;
  }, [orderedSelectedIds, activeSessionForThisCourse.items, activeSessionForThisCourse.unitSizesBytes]);

  const allCourseUnitIds = useMemo(
    () => courseContext.chapters.flatMap((ch) => ch.units.map((u) => u.id)),
    [courseContext.chapters],
  );

  const isCourseCalculatingSizes = useMemo(() => {
    if (activeSessionForThisCourse.isCalculatingSizes) return true;
    if (allCourseUnitIds.length === 0) return false;
    return allCourseUnitIds.some(
      (id) =>
        !activeSessionForThisCourse.resolvedSizeUnitIds[id] &&
        !(
          activeSessionForThisCourse.items[id]?.totalBytes ||
          activeSessionForThisCourse.unitSizesBytes[id]
        ),
    );
  }, [
    activeSessionForThisCourse.isCalculatingSizes,
    activeSessionForThisCourse.resolvedSizeUnitIds,
    activeSessionForThisCourse.items,
    activeSessionForThisCourse.unitSizesBytes,
    allCourseUnitIds,
  ]);

  const isSelectedCalculatingSizes = useMemo(() => {
    if (orderedSelectedIds.length === 0 || !isCourseCalculatingSizes) return false;
    return orderedSelectedIds.some(
      (id) =>
        !activeSessionForThisCourse.resolvedSizeUnitIds[id] &&
        !(
          activeSessionForThisCourse.items[id]?.totalBytes ||
          activeSessionForThisCourse.unitSizesBytes[id]
        ),
    );
  }, [
    orderedSelectedIds,
    isCourseCalculatingSizes,
    activeSessionForThisCourse.resolvedSizeUnitIds,
    activeSessionForThisCourse.items,
    activeSessionForThisCourse.unitSizesBytes,
  ]);

  const isQueueCalculatingSizes = useMemo(() => {
    const queueItems = Object.values(activeSessionForThisCourse.items);
    if (queueItems.length === 0 || !activeSessionForThisCourse.isCalculatingSizes) return false;
    return queueItems.some(
      (item) =>
        !activeSessionForThisCourse.resolvedSizeUnitIds[item.unitId] &&
        !(item.totalBytes || activeSessionForThisCourse.unitSizesBytes[item.unitId]),
    );
  }, [
    activeSessionForThisCourse.items,
    activeSessionForThisCourse.isCalculatingSizes,
    activeSessionForThisCourse.resolvedSizeUnitIds,
    activeSessionForThisCourse.unitSizesBytes,
  ]);

  const handleResolveUnitSizes = useCallback(
    (unitIds: number[]) => {
      if (!courseContext.courseId || unitIds.length === 0) return;
      void sendCommand({
        type: 'RESOLVE_UNIT_SIZES',
        courseId: courseContext.courseId,
        unitIds,
        quality: settings.quality,
      });
    },
    [courseContext.courseId, settings.quality],
  );

  // Calculate sizes of all course units upfront and re-probe when quality changes
  useEffect(() => {
    if (courseContext.accessState === 'ready' && settingsLoaded && allCourseUnitIds.length > 0) {
      handleResolveUnitSizes(allCourseUnitIds);
    }
  }, [courseContext.accessState, settingsLoaded, allCourseUnitIds, handleResolveUnitSizes]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = (await sendCommand({ type: 'REFRESH_ACTIVE_TAB' })) as
        | { courseContext: CourseContext; session: DownloadSessionState }
        | undefined;
      if (res) {
        setCourseContext(res.courseContext);
        setSession(res.session);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleUnit = (unitId: number) => {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const handleToggleChapter = (chapter: CourseChapter) => {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      const allSelected = chapter.units.every((u) => next.has(u.id));
      for (const u of chapter.units) {
        if (allSelected) next.delete(u.id);
        else next.add(u.id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const allIds = courseContext.chapters.flatMap((ch) => ch.units.map((u) => u.id));
    setSelectedUnitIds(new Set(allIds));
  };

  const handleClearAll = () => {
    setSelectedUnitIds(new Set());
  };

  const syncCategorySelection = (predicate: (type: number) => boolean, include: boolean) => {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      for (const ch of courseContext.chapters) {
        for (const u of ch.units) {
          if (predicate(u.type)) {
            if (include) next.add(u.id);
            else next.delete(u.id);
          }
        }
      }
      return next;
    });
  };

  const handleStart = async () => {
    if (!courseContext.courseId || orderedSelectedIds.length === 0) return;
    await sendCommand({
      type: 'START_QUEUE',
      payload: {
        courseId: courseContext.courseId,
        courseTitle: courseContext.title,
        unitIds: orderedSelectedIds,
        chapters: courseContext.chapters,
        quality: settings.quality,
        downloadCaptions: settings.downloadCaptions,
        downloadAttachments: settings.downloadAttachments,
        skipExisting: settings.skipExisting,
        maxConcurrent: settings.maxConcurrent,
      },
    });
    toast.success(
      `${toPersianDigits(orderedSelectedIds.length)} مورد در صف دانلود قرار گرفت (${getQualityLabel(settings.quality)})`,
    );
  };

  const handleClearCache = async () => {
    if (!courseContext.courseId) return;
    await sendCommand({ type: 'CLEAR_COMPLETED_CACHE', courseId: courseContext.courseId });
    toast.info('سابقه دانلودهای این دوره پاک شد');
  };

  const handleExportLinks = async (unitIds: number[], title: string) => {
    if (!courseContext.courseId || unitIds.length === 0) return;
    setExportModalTitle(title);
    setExportResult(null);
    setIsExportingLinks(true);
    setExportModalOpen(true);
    try {
      const res = (await sendCommand({
        type: 'EXPORT_DOWNLOAD_LINKS',
        payload: {
          courseId: courseContext.courseId,
          courseTitle: courseContext.title,
          unitIds,
          chapters: courseContext.chapters,
          quality: settings.quality,
          includeAttachments: settings.downloadAttachments,
        },
      })) as ExportLinksResult | undefined;
      setExportResult(res ?? { links: [], skippedUnitCount: unitIds.length, failedUnitCount: 0 });
    } catch {
      toast.error('خطا در دریافت لینک‌های دانلود');
      setExportModalOpen(false);
    } finally {
      setIsExportingLinks(false);
    }
  };

  const completedCount = Object.keys(activeSessionForThisCourse.completedUnitIds).length;

  return (
    <div dir="rtl" className="relative h-dvh flex flex-col overflow-hidden">
      <main className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3.5 p-3.5">
        <StatusHeader
          accessState={courseContext.accessState}
          onRefresh={() => void handleRefresh()}
          isRefreshing={isRefreshing}
        />

        <CourseSummaryCard
          context={courseContext}
          knownTotalBytes={knownCourseTotalBytes}
          isCalculatingSizes={isCourseCalculatingSizes}
          onRefresh={() => void handleRefresh()}
        />

        {courseContext.accessState === 'ready' && (
          <>
            <SettingsPanel
              disabled={activeSessionForThisCourse.isRunning}
              completedCount={completedCount}
              onClearCompletedCache={() => void handleClearCache()}
              onExercisesSettingChange={(checked) =>
                syncCategorySelection(isExerciseOrQuizUnit, checked)
              }
              onTextsAndAudioSettingChange={(checked) =>
                syncCategorySelection(isTextOrAudioUnit, checked)
              }
            />

            <ChapterList
              key={courseContext.courseId ?? 'none'}
              chapters={courseContext.chapters}
              selectedUnitIds={selectedUnitIds}
              queueItems={activeSessionForThisCourse.items}
              completedUnitIds={activeSessionForThisCourse.completedUnitIds}
              unitSizesBytes={activeSessionForThisCourse.unitSizesBytes}
              resolvedSizeUnitIds={activeSessionForThisCourse.resolvedSizeUnitIds}
              isCalculatingSizes={isCourseCalculatingSizes}
              isQueueLocked={activeSessionForThisCourse.isRunning}
              isExportingLinks={isExportingLinks}
              onToggleUnit={handleToggleUnit}
              onToggleChapter={handleToggleChapter}
              onSelectAll={handleSelectAll}
              onClearAll={handleClearAll}
              onChapterVisible={handleResolveUnitSizes}
              onRetryUnit={(unitId) => {
                if (!courseContext.courseId) return;
                void sendCommand({
                  type: 'RETRY_UNIT',
                  unitId,
                  payload: {
                    courseId: courseContext.courseId,
                    courseTitle: courseContext.title,
                    chapters: courseContext.chapters,
                    quality: settings.quality,
                    downloadCaptions: settings.downloadCaptions,
                    downloadAttachments: settings.downloadAttachments,
                    skipExisting: settings.skipExisting,
                    maxConcurrent: settings.maxConcurrent,
                  },
                });
              }}
              onExportSelectedLinks={(unitIds, label) => void handleExportLinks(unitIds, label)}
            />
          </>
        )}
      </main>

      {courseContext.accessState === 'ready' && (
        <QueueFooter
          canStart={courseContext.accessState === 'ready'}
          selectedCount={orderedSelectedIds.length}
          selectedKnownBytes={selectedKnownBytes}
          isCalculatingSelected={isSelectedCalculatingSizes}
          isCalculatingQueue={isQueueCalculatingSizes}
          session={activeSessionForThisCourse}
          onStart={() => void handleStart()}
          onPause={() => void sendCommand({ type: 'PAUSE_QUEUE' })}
          onResume={() => void sendCommand({ type: 'RESUME_QUEUE' })}
          onCancel={() => void sendCommand({ type: 'CANCEL_QUEUE' })}
          onRetryFailed={() => {
            if (!courseContext.courseId) return;
            void sendCommand({
              type: 'RETRY_FAILED',
              payload: {
                courseId: courseContext.courseId,
                courseTitle: courseContext.title,
                chapters: courseContext.chapters,
                quality: settings.quality,
                downloadCaptions: settings.downloadCaptions,
                downloadAttachments: settings.downloadAttachments,
                skipExisting: settings.skipExisting,
                maxConcurrent: settings.maxConcurrent,
              },
            });
          }}
        />
      )}

      <ExportLinksModal
        open={exportModalOpen}
        title={exportModalTitle}
        courseTitle={courseContext.title}
        isLoading={isExportingLinks}
        result={exportResult}
        onClose={() => setExportModalOpen(false)}
      />

      <Toaster />
    </div>
  );
}
