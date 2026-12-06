import browser from 'webextension-polyfill';
import {
  fetchUnitAudioUrl,
  fetchUnitAudioUrlWithStatus,
  fetchUnitDetails,
  fetchUnitDetailsWithStatus,
  fetchUnitQuestionsWithStatus,
  fetchUnitVideoUrls,
  inspectCourseContext,
  pickAudioDownloadUrl,
  probeVideoFileSize,
} from '@/api/maktabApi';
import {
  extractImageUrlsFromHtml,
  extractQuizImageUrls,
  generateLessonHtml,
  generateQuizHtml,
} from '@/shared/htmlGenerator';
import type { BackgroundEvent, StartQueuePayload } from '@/shared/messages';
import { isValidQualityOption, pickDirectMp4Url, selectVideoQuality } from '@/shared/quality';
import type {
  CourseContext,
  DownloadSessionState,
  QualityOption,
  QueueItemState,
  ThemeMode,
  UnitDetailsResponse,
} from '@/shared/types';
import { getUnitTypeMeta, resolveFileExtension, UNIT_TYPE } from '@/shared/unitTypes';
import { extractUnitFiles, shouldSaveLessonHtml } from '@/shared/unitResources';
import {
  buildAttachmentPath,
  buildDownloadPath,
  buildMaktabUnitUrl,
  toAbsoluteMaktabUrl,
} from '@/shared/urlParser';

const COMPLETED_CACHE_PREFIX = 'mktb_dl_completed_';
const SIZE_CACHE_PREFIX = 'mktb_dl_sizes_';
const SETTINGS_STORAGE_KEY = 'mktb_dl_settings_v2';

const INITIAL_CONTEXT: CourseContext = {
  tabId: null,
  url: '',
  slug: null,
  courseId: null,
  title: '',
  userName: null,
  accessState: 'idle',
  statusMessage: 'برای شروع، وارد صفحه یکی از دوره‌های مکتب‌خونه شوید.',
  chapters: [],
};

const INITIAL_SESSION: DownloadSessionState = {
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
  averageSpeedBytesPerSec: 0,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_INLINED_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_INLINED_IMAGES_BYTES = 25 * 1024 * 1024;
const IMAGE_INLINE_TIMEOUT_MS = 8000;

const IMAGE_EXT_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

function encodeBytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function encodeUtf8Base64(text: string): string {
  return encodeBytesToBase64(new TextEncoder().encode(text));
}

function resolveImageMimeType(contentTypeHeader: string | null, imageUrl: string): string | null {
  const mime = contentTypeHeader?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (mime.startsWith('image/')) return mime;
  if (mime && mime !== 'application/octet-stream' && mime !== 'binary/octet-stream') {
    return null;
  }

  try {
    const pathname = new URL(imageUrl).pathname.toLowerCase();
    const ext = pathname.split('.').pop() ?? '';
    return IMAGE_EXT_MIME_MAP[ext] ?? null;
  } catch {
    return null;
  }
}

function isMaktabHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'maktabkhooneh.org' || host.endsWith('.maktabkhooneh.org');
  } catch {
    return false;
  }
}

interface ChromeOffscreenGlobal {
  runtime?: {
    getURL?: (path: string) => string;
    getContexts?: (filter: { contextTypes?: string[]; documentUrls?: string[] }) => Promise<unknown[]>;
    sendMessage?: (msg: unknown) => Promise<{ url?: string } | undefined>;
  };
  offscreen?: {
    createDocument: (opts: {
      url: string;
      reasons: string[];
      justification: string;
    }) => Promise<void>;
  };
}

let offscreenCreating: Promise<void> | null = null;

async function ensureChromeOffscreenDocument(): Promise<ChromeOffscreenGlobal | null> {
  const chromeGlobal = (globalThis as unknown as { chrome?: ChromeOffscreenGlobal }).chrome;
  if (!chromeGlobal?.offscreen?.createDocument || !chromeGlobal.runtime?.getURL) {
    return null;
  }

  const offscreenUrl = chromeGlobal.runtime.getURL('offscreen.html');
  if (chromeGlobal.runtime.getContexts) {
    const existing = await chromeGlobal.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [offscreenUrl],
    });
    if (existing.length > 0) return chromeGlobal;
  }

  if (offscreenCreating) {
    await offscreenCreating;
    return chromeGlobal;
  }

  offscreenCreating = chromeGlobal.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Create blob object URLs for generated lesson, quiz, and caption files',
    })
    .finally(() => {
      offscreenCreating = null;
    });

  await offscreenCreating;
  return chromeGlobal;
}

export class DownloadManager {
  private courseContext: CourseContext = INITIAL_CONTEXT;
  private session: DownloadSessionState = INITIAL_SESSION;
  private ports = new Set<browser.Runtime.Port>();
  private queueOrder: number[] = [];
  private activePayload: StartQueuePayload | null = null;
  private activeDownloadIds = new Map<number, number>(); // unitId -> browser downloadId
  private loopRunning = false;
  private sizeResolveGeneration = 0;
  private activeSizeResolveGen: number | null = null;
  private sizeResolveCourseId: number | null = null;
  private sizeResolveQuality: QualityOption = '720p';
  private pendingSizeUnitIds = new Set<number>();
  private lastSampleTime = 0;
  private lastSampleBytes = 0;
  private activeDownloadMs = 0;
  private speedSamplerTimer: ReturnType<typeof setInterval> | null = null;

  attachPort(port: browser.Runtime.Port) {
    this.ports.add(port);
    port.onDisconnect.addListener(() => {
      this.ports.delete(port);
    });
    this.broadcastState();
  }

  getState() {
    return {
      courseContext: this.courseContext,
      session: this.session,
    };
  }

  private broadcastState() {
    const event: BackgroundEvent = {
      type: 'STATE_SYNC',
      courseContext: this.courseContext,
      session: this.session,
    };
    for (const port of this.ports) {
      try {
        port.postMessage(event);
      } catch {
        this.ports.delete(port);
      }
    }
  }

  private async loadCompletedCache(courseId: number): Promise<Record<number, boolean>> {
    const key = `${COMPLETED_CACHE_PREFIX}${courseId}`;
    const stored = await browser.storage.local.get(key);
    return (stored[key] as Record<number, boolean>) ?? {};
  }

  private async markUnitCompletedInCache(courseId: number, unitId: number) {
    const key = `${COMPLETED_CACHE_PREFIX}${courseId}`;
    const current = await this.loadCompletedCache(courseId);
    const updated = { ...current, [unitId]: true };
    await browser.storage.local.set({ [key]: updated });
    if (this.session.courseId === courseId) {
      this.session = { ...this.session, completedUnitIds: updated };
    }
  }

  private async loadSizesCache(courseId: number, quality: QualityOption): Promise<Record<number, number>> {
    const key = `${SIZE_CACHE_PREFIX}${courseId}_${quality}`;
    const stored = await browser.storage.local.get(key);
    return (stored[key] as Record<number, number>) ?? {};
  }

  private resolveUnitCourseSlug(payload: StartQueuePayload): string | null {
    return (
      payload.courseSlug ??
      (this.courseContext.courseId === payload.courseId ? this.courseContext.slug : null)
    );
  }

  private async inlineHtmlImages(urls: string[]): Promise<Record<string, string>> {
    if (urls.length === 0) return {};

    const result: Record<string, string> = {};
    let totalBytes = 0;
    let cursor = 0;
    const workerCount = Math.min(4, urls.length);

    const worker = async () => {
      while (cursor < urls.length) {
        if (this.session.isPaused || !this.session.isRunning) return;
        if (totalBytes >= MAX_TOTAL_INLINED_IMAGES_BYTES) return;

        const url = urls[cursor++];
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timeoutId = controller
          ? setTimeout(() => controller.abort(), IMAGE_INLINE_TIMEOUT_MS)
          : null;

        try {
          const res = await fetch(url, {
            credentials: isMaktabHost(url) ? 'include' : 'omit',
            signal: controller?.signal,
          });
          if (!res.ok) continue;

          const declaredLength = Number.parseInt(res.headers.get('content-length') ?? '', 10);
          if (Number.isFinite(declaredLength) && declaredLength > MAX_INLINED_IMAGE_BYTES) {
            await res.body?.cancel();
            continue;
          }

          const mime = resolveImageMimeType(res.headers.get('content-type'), url);
          if (!mime) {
            await res.body?.cancel();
            continue;
          }

          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.byteLength === 0 || bytes.byteLength > MAX_INLINED_IMAGE_BYTES) continue;
          if (totalBytes + bytes.byteLength > MAX_TOTAL_INLINED_IMAGES_BYTES) continue;

          totalBytes += bytes.byteLength;
          result[url] = `data:${mime};base64,${encodeBytesToBase64(bytes)}`;
        } catch {
          // Keep original URL fallback if image fetch fails or times out
        } finally {
          if (timeoutId !== null) clearTimeout(timeoutId);
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    return result;
  }

  private async loadSavedTheme(): Promise<ThemeMode> {
    try {
      const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
      const saved = stored[SETTINGS_STORAGE_KEY] as { theme?: unknown } | undefined;
      if (saved?.theme === 'light' || saved?.theme === 'dark' || saved?.theme === 'system') {
        return saved.theme;
      }
    } catch {
      // Ignore storage read errors
    }
    return 'dark';
  }

  private embeddedFontCssCache: string | null = null;

  private async getEmbeddedFontCss(): Promise<string> {
    if (this.embeddedFontCssCache !== null) return this.embeddedFontCssCache;

    const specs = [
      { family: 'IRANSans', weight: 400, path: 'fonts/iransans/IRANSans-Regular.woff2' },
      { family: 'IRANSans', weight: 500, path: 'fonts/iransans/IRANSans-Medium.woff2' },
      { family: 'IRANSans', weight: 700, path: 'fonts/iransans/IRANSans-Bold.woff2' },
      { family: 'Ubuntu', weight: 400, path: 'fonts/Ubuntu-Regular.woff2' },
      { family: 'Ubuntu', weight: 500, path: 'fonts/Ubuntu-Medium.woff2' },
      { family: 'Ubuntu', weight: 700, path: 'fonts/Ubuntu-Bold.woff2' },
    ];

    const rules = await Promise.all(
      specs.map(async (spec) => {
        try {
          const url = browser.runtime.getURL(spec.path);
          const res = await fetch(url);
          if (!res.ok) return '';
          const buf = new Uint8Array(await res.arrayBuffer());
          const b64 = encodeBytesToBase64(buf);
          return `@font-face { font-family: "${spec.family}"; src: url("data:font/woff2;base64,${b64}") format("woff2"); font-weight: ${spec.weight}; font-style: normal; font-display: swap; }`;
        } catch {
          return '';
        }
      }),
    );

    this.embeddedFontCssCache = rules.filter(Boolean).join('\n');
    return this.embeddedFontCssCache;
  }

  private async loadSavedQuality(): Promise<QualityOption> {
    try {
      const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
      const saved = stored[SETTINGS_STORAGE_KEY] as { quality?: unknown } | undefined;
      if (isValidQualityOption(saved?.quality)) {
        return saved.quality;
      }
    } catch {
      // Ignore storage read errors
    }
    return '720p';
  }

  private async saveUnitSizeToCache(
    courseId: number,
    quality: QualityOption,
    unitId: number,
    bytes: number,
  ) {
    if (bytes <= 0) return;
    const key = `${SIZE_CACHE_PREFIX}${courseId}_${quality}`;
    const current = await this.loadSizesCache(courseId, quality);
    if (current[unitId] !== bytes) {
      const updated = { ...current, [unitId]: bytes };
      await browser.storage.local.set({ [key]: updated });
    }
    if (this.session.courseId === courseId && this.sizeResolveQuality === quality) {
      this.session = {
        ...this.session,
        unitSizesBytes: { ...this.session.unitSizesBytes, [unitId]: bytes },
        resolvedSizeUnitIds: { ...this.session.resolvedSizeUnitIds, [unitId]: true },
      };
    }
  }

  async clearCompletedCache(courseId: number) {
    const key = `${COMPLETED_CACHE_PREFIX}${courseId}`;
    await browser.storage.local.remove(key);
    if (this.session.courseId === courseId) {
      let nextItems = this.session.items;
      if (!this.session.isRunning) {
        nextItems = {};
        for (const [idStr, item] of Object.entries(this.session.items)) {
          if (item.status !== 'completed' && item.status !== 'skipped') {
            nextItems[Number(idStr)] = item;
          }
        }
        this.queueOrder = this.queueOrder.filter((id) => id in nextItems);
      }
      this.session = {
        ...this.session,
        completedUnitIds: {},
        items: nextItems,
      };
      this.broadcastState();
    }
  }

  async refreshForTab(tabId: number | null, url: string) {
    this.courseContext = {
      ...this.courseContext,
      tabId,
      url,
      accessState: 'checking',
      statusMessage: 'در حال بررسی ورود و دسترسی دوره در مکتب‌خونه...',
    };
    this.broadcastState();

    const inspected = await inspectCourseContext(tabId, url);
    this.courseContext = inspected;

    if (inspected.courseId && !this.session.isRunning && this.session.courseId !== inspected.courseId) {
      const savedQuality = await this.loadSavedQuality();
      const [completedUnitIds, unitSizesBytes] = await Promise.all([
        this.loadCompletedCache(inspected.courseId),
        this.loadSizesCache(inspected.courseId, savedQuality),
      ]);
      this.sizeResolveGeneration++;
      this.sizeResolveCourseId = inspected.courseId;
      this.sizeResolveQuality = savedQuality;
      this.pendingSizeUnitIds.clear();
      const resolvedSizeUnitIds: Record<number, boolean> = {};
      for (const idStr of Object.keys(unitSizesBytes)) {
        resolvedSizeUnitIds[Number(idStr)] = true;
      }
      this.session = {
        ...INITIAL_SESSION,
        courseId: inspected.courseId,
        courseTitle: inspected.title,
        completedUnitIds,
        unitSizesBytes,
        resolvedSizeUnitIds,
      };
    } else if (inspected.courseId && this.session.courseId === inspected.courseId) {
      const completedUnitIds = await this.loadCompletedCache(inspected.courseId);
      this.session = { ...this.session, completedUnitIds };
    }

    this.broadcastState();
  }

  async resolveUnitSizes(courseId: number, unitIds: number[], quality: QualityOption) {
    if (this.session.courseId !== courseId && this.courseContext.courseId !== courseId) return;

    const qualityOrCourseChanged =
      this.sizeResolveQuality !== quality || this.sizeResolveCourseId !== courseId;

    if (qualityOrCourseChanged) {
      this.sizeResolveGeneration++;
      this.sizeResolveCourseId = courseId;
      this.sizeResolveQuality = quality;
      this.pendingSizeUnitIds.clear();
    }

    const gen = this.sizeResolveGeneration;
    const cached = await this.loadSizesCache(courseId, quality);
    if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) return;

    const cachedResolved: Record<number, boolean> = {};
    for (const idStr of Object.keys(cached)) {
      cachedResolved[Number(idStr)] = true;
    }

    const nextUnitSizesBytes = qualityOrCourseChanged
      ? cached
      : { ...cached, ...this.session.unitSizesBytes };
    const nextResolvedMap = qualityOrCourseChanged
      ? cachedResolved
      : { ...cachedResolved, ...this.session.resolvedSizeUnitIds };

    for (const id of unitIds) {
      if (!nextResolvedMap[id] && !nextUnitSizesBytes[id]) {
        this.pendingSizeUnitIds.add(id);
      }
    }

    const hasPending = this.pendingSizeUnitIds.size > 0;
    this.session = {
      ...this.session,
      unitSizesBytes: nextUnitSizesBytes,
      resolvedSizeUnitIds: nextResolvedMap,
      isCalculatingSizes: hasPending,
    };
    this.broadcastState();

    if (!hasPending || this.activeSizeResolveGen === gen) return;
    this.activeSizeResolveGen = gen;

    try {
      const runSizeWorker = async () => {
        while (this.pendingSizeUnitIds.size > 0) {
          if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) {
            return;
          }
          const next = this.pendingSizeUnitIds.values().next().value as number | undefined;
          if (next === undefined) return;
          this.pendingSizeUnitIds.delete(next);

          try {
            const unitType = this.findUnitType(next);
            let bytes: number | null = null;

            if (unitType === UNIT_TYPE.VIDEO) {
              const videoData = await fetchUnitVideoUrls(next);
              if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) {
                return;
              }
              const selected = selectVideoQuality(videoData, quality);
              bytes = selected?.download_url ? await probeVideoFileSize(selected.download_url) : null;
              if ((!bytes || bytes <= 0) && selected?.size_mb && selected.size_mb > 0) {
                bytes = Math.round(selected.size_mb * 1024 * 1024);
              }
            } else if (unitType === UNIT_TYPE.AUDIO) {
              const audioData = await fetchUnitAudioUrl(next);
              if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) {
                return;
              }
              const audioUrl = pickAudioDownloadUrl(audioData);
              if (audioUrl) {
                bytes = await probeVideoFileSize(audioUrl);
              }
            } else {
              const details = await fetchUnitDetails(next);
              if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) {
                return;
              }
              const files = extractUnitFiles(details);
              let sumBytes = 0;
              for (const file of files) {
                if (file.sizeMb && file.sizeMb > 0) {
                  sumBytes += Math.round(file.sizeMb * 1024 * 1024);
                } else {
                  const probed = await probeVideoFileSize(file.url);
                  if (probed && probed > 0) sumBytes += probed;
                }
              }
              if (sumBytes > 0) bytes = sumBytes;
            }

            if (gen !== this.sizeResolveGeneration || this.courseContext.courseId !== courseId) {
              return;
            }
            if (bytes && bytes > 0) {
              await this.saveUnitSizeToCache(courseId, quality, next, bytes);
            }
          } catch {
            // Ignore probe failure for individual unit
          } finally {
            if (gen === this.sizeResolveGeneration && this.session.courseId === courseId) {
              this.session = {
                ...this.session,
                resolvedSizeUnitIds: { ...this.session.resolvedSizeUnitIds, [next]: true },
              };
              this.broadcastState();
            }
          }
        }
      };

      const workerCount = Math.min(4, this.pendingSizeUnitIds.size);
      await Promise.all(Array.from({ length: workerCount }, () => runSizeWorker()));
    } finally {
      if (this.activeSizeResolveGen === gen) {
        this.activeSizeResolveGen = null;
      }
      if (gen === this.sizeResolveGeneration && this.session.courseId === courseId) {
        this.session = {
          ...this.session,
          isCalculatingSizes: this.pendingSizeUnitIds.size > 0,
        };
        this.broadcastState();
      }
    }
  }

  private findUnitType(unitId: number): number {
    for (const ch of this.courseContext.chapters) {
      const found = ch.units.find((u) => u.id === unitId);
      if (found) return found.type;
    }
    return UNIT_TYPE.VIDEO;
  }

  async startQueue(payload: StartQueuePayload) {
    const [completedUnitIds, cachedSizes] = await Promise.all([
      this.loadCompletedCache(payload.courseId),
      this.loadSizesCache(payload.courseId, payload.quality),
    ]);

    const unitLookup = new Map<
      number,
      {
        chapterId: number;
        chapterOrder: number;
        chapterTitle: string;
        unitOrder: number;
        unitTitle: string;
        unitType: number;
      }
    >();

    for (const ch of payload.chapters) {
      for (const u of ch.units) {
        unitLookup.set(u.id, {
          chapterId: ch.id,
          chapterOrder: ch.order,
          chapterTitle: ch.title,
          unitOrder: u.order,
          unitTitle: u.title,
          unitType: u.type,
        });
      }
    }

    const items: Record<number, QueueItemState> = {};
    const orderedIds: number[] = [];

    for (const unitId of payload.unitIds) {
      const meta = unitLookup.get(unitId);
      if (!meta) continue;
      const ext = getUnitTypeMeta(meta.unitType).primaryExtension;
      const targetPath = buildDownloadPath(
        payload.courseTitle,
        meta.chapterOrder,
        meta.chapterTitle,
        meta.unitOrder,
        meta.unitTitle,
        ext,
      );
      const knownTotal = cachedSizes[unitId] ?? this.session.unitSizesBytes[unitId] ?? 0;
      items[unitId] = {
        unitId,
        ...meta,
        status: 'pending',
        progressPct: 0,
        bytesReceived: 0,
        totalBytes: knownTotal,
        targetPath,
      };
      orderedIds.push(unitId);
    }

    const sameQuality = this.sizeResolveQuality === payload.quality && this.sizeResolveCourseId === payload.courseId;
    const mergedSizes = sameQuality ? { ...cachedSizes, ...this.session.unitSizesBytes } : cachedSizes;
    const resolvedSizeUnitIds: Record<number, boolean> = sameQuality
      ? { ...this.session.resolvedSizeUnitIds }
      : {};
    for (const idStr of Object.keys(mergedSizes)) {
      resolvedSizeUnitIds[Number(idStr)] = true;
    }

    this.activePayload = {
      ...payload,
      maxConcurrent: Math.max(1, Math.min(10, Math.round(payload.maxConcurrent || 1))),
    };
    this.queueOrder = orderedIds;
    this.activeDownloadMs = 0;
    this.session = {
      courseId: payload.courseId,
      courseTitle: payload.courseTitle,
      isRunning: orderedIds.length > 0,
      isPaused: false,
      isCalculatingSizes: sameQuality ? this.session.isCalculatingSizes : false,
      activeUnitIds: [],
      items,
      completedUnitIds,
      unitSizesBytes: mergedSizes,
      resolvedSizeUnitIds,
      speedBytesPerSec: 0,
      averageSpeedBytesPerSec: 0,
    };
    this.broadcastState();

    if (orderedIds.length > 0 && !this.loopRunning) {
      void this.processQueueLoop();
    }
  }

  async retryFailed(payload: Omit<StartQueuePayload, 'unitIds'>) {
    const failedIds = this.queueOrder.filter((id) => this.session.items[id]?.status === 'failed');
    if (failedIds.length === 0) return;

    this.activePayload = {
      ...payload,
      maxConcurrent: Math.max(1, Math.min(10, Math.round(payload.maxConcurrent || 1))),
      unitIds: this.queueOrder,
    };
    const nextItems = { ...this.session.items };
    for (const id of failedIds) {
      nextItems[id] = {
        ...nextItems[id],
        status: 'pending',
        progressPct: 0,
        bytesReceived: 0,
        error: undefined,
      };
    }

    this.session = {
      ...this.session,
      isRunning: true,
      isPaused: false,
      items: nextItems,
      speedBytesPerSec: 0,
    };
    this.broadcastState();

    if (!this.loopRunning) {
      void this.processQueueLoop();
    }
  }

  async retryUnit(unitId: number, payload: Omit<StartQueuePayload, 'unitIds'>) {
    const existing = this.session.items[unitId];
    if (!existing) return;

    if (!this.queueOrder.includes(unitId)) {
      this.queueOrder.push(unitId);
    }

    this.activePayload = {
      ...payload,
      maxConcurrent: Math.max(1, Math.min(10, Math.round(payload.maxConcurrent || 1))),
      unitIds: this.queueOrder,
    };

    this.session = {
      ...this.session,
      isRunning: true,
      isPaused: false,
      items: {
        ...this.session.items,
        [unitId]: {
          ...existing,
          status: 'pending',
          progressPct: 0,
          bytesReceived: 0,
          error: undefined,
        },
      },
    };
    this.broadcastState();

    if (!this.loopRunning) {
      void this.processQueueLoop();
    }
  }

  async pauseQueue() {
    if (!this.session.isRunning) return;
    this.session = { ...this.session, isPaused: true };
    await this.abortAllActiveTransfers(true);
    this.broadcastState();
  }

  async resumeQueue() {
    if (!this.session.isPaused || !this.activePayload) return;
    this.session = { ...this.session, isPaused: false, isRunning: true };
    this.broadcastState();
    if (!this.loopRunning) {
      void this.processQueueLoop();
    }
  }

  async cancelQueue() {
    this.session = {
      ...this.session,
      isRunning: false,
      isPaused: false,
    };
    await this.abortAllActiveTransfers(false);
    this.queueOrder = [];
    this.activePayload = null;
    this.activeDownloadMs = 0;
    this.lastSampleTime = 0;
    this.lastSampleBytes = 0;
    this.session = {
      ...this.session,
      isRunning: false,
      isPaused: false,
      activeUnitIds: [],
      items: {},
      speedBytesPerSec: 0,
      averageSpeedBytesPerSec: 0,
    };
    this.broadcastState();
  }

  private async cleanupIncompleteDownload(downloadId: number): Promise<void> {
    try {
      await browser.downloads.cancel(downloadId);
    } catch {
      // Ignore if already canceled or completed
    }
    try {
      await browser.downloads.erase({ id: downloadId });
    } catch {
      // Ignore erase failures
    }
  }

  private async abortAllActiveTransfers(revertToPending: boolean) {
    this.stopSpeedSampler();
    const entries = Array.from(this.activeDownloadIds.entries());
    this.activeDownloadIds.clear();

    await Promise.allSettled(
      entries.map(([, downloadId]) => this.cleanupIncompleteDownload(downloadId)),
    );

    if (revertToPending) {
      const nextItems = { ...this.session.items };
      for (const [unitId] of entries) {
        if (nextItems[unitId] && nextItems[unitId].status !== 'completed') {
          nextItems[unitId] = {
            ...nextItems[unitId],
            status: 'pending',
            progressPct: 0,
            bytesReceived: 0,
          };
        }
      }
      for (const unitId of this.session.activeUnitIds) {
        if (nextItems[unitId] && nextItems[unitId].status === 'fetching') {
          nextItems[unitId] = {
            ...nextItems[unitId],
            status: 'pending',
            progressPct: 0,
            bytesReceived: 0,
          };
        }
      }
      this.session = { ...this.session, activeUnitIds: [], items: nextItems };
    }
  }

  private updateItem(unitId: number, patch: Partial<QueueItemState>) {
    const existing = this.session.items[unitId];
    if (!existing) return;
    this.session = {
      ...this.session,
      items: {
        ...this.session.items,
        [unitId]: { ...existing, ...patch },
      },
    };
    this.broadcastState();
  }

  private setActiveUnit(unitId: number, active: boolean) {
    const set = new Set(this.session.activeUnitIds);
    if (active) set.add(unitId);
    else set.delete(unitId);
    this.session = { ...this.session, activeUnitIds: Array.from(set) };
  }

  private async shouldSkipUnit(unitId: number, targetPath: string): Promise<boolean> {
    if (this.session.completedUnitIds[unitId]) {
      return true;
    }
    try {
      const fileName = targetPath.split('/').pop() ?? '';
      if (!fileName) return false;
      const matches = await browser.downloads.search({
        state: 'complete',
        exists: true,
        query: [fileName],
      });
      return matches.some(
        (item) => item.fileSize > 0 && item.filename.replace(/\\/g, '/').endsWith(targetPath),
      );
    } catch {
      return false;
    }
  }

  private startSpeedSampler() {
    if (this.speedSamplerTimer !== null) return;
    this.lastSampleTime = Date.now();
    this.lastSampleBytes = this.computeTotalReceivedBytes();

    this.speedSamplerTimer = setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - this.lastSampleTime;
      const elapsedSec = elapsedMs / 1000;
      if (elapsedSec <= 0.1) return;

      this.activeDownloadMs += elapsedMs;
      const currentBytes = this.computeTotalReceivedBytes();
      const deltaBytes = Math.max(0, currentBytes - this.lastSampleBytes);
      const instantSpeed = deltaBytes / elapsedSec;

      const smoothed =
        this.session.speedBytesPerSec > 0
          ? instantSpeed * 0.45 + this.session.speedBytesPerSec * 0.55
          : instantSpeed;
      const averageSpeedBytesPerSec =
        this.activeDownloadMs > 0 ? Math.round((currentBytes / this.activeDownloadMs) * 1000) : 0;

      this.lastSampleTime = now;
      this.lastSampleBytes = currentBytes;

      this.session = {
        ...this.session,
        speedBytesPerSec: Math.round(smoothed),
        averageSpeedBytesPerSec,
      };
      this.broadcastState();
    }, 650);
  }

  private stopSpeedSampler() {
    if (this.speedSamplerTimer !== null) {
      clearInterval(this.speedSamplerTimer);
      this.speedSamplerTimer = null;
      const now = Date.now();
      if (this.lastSampleTime > 0) {
        this.activeDownloadMs += Math.max(0, now - this.lastSampleTime);
        this.lastSampleTime = now;
      }
      const totalBytes = this.computeTotalReceivedBytes();
      const averageSpeedBytesPerSec =
        this.activeDownloadMs > 0 ? Math.round((totalBytes / this.activeDownloadMs) * 1000) : 0;
      this.session = {
        ...this.session,
        averageSpeedBytesPerSec,
      };
    }
  }

  private computeTotalReceivedBytes(): number {
    let total = 0;
    for (const item of Object.values(this.session.items)) {
      if (item.status === 'downloading' || item.status === 'completed') {
        total += item.bytesReceived || 0;
      }
    }
    return total;
  }

  /** Race-free browser.downloads.download + completion/progress awaiter. */
  private async executeAndAwaitDownload(
    options: browser.Downloads.DownloadOptionsType,
    unitId: number,
    trackProgress: boolean,
    courseId: number,
    quality: QualityOption,
  ): Promise<void> {
    let downloadId: number | null = null;
    const bufferedEvents: browser.Downloads.OnChangedDownloadDeltaType[] = [];

    return new Promise((resolve, reject) => {
      let settled = false;
      let pollTimer: ReturnType<typeof setInterval> | null = null;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        if (pollTimer !== null) clearInterval(pollTimer);
        browser.downloads.onChanged.removeListener(onChanged);
        const currentId = downloadId;
        if (currentId !== null && this.activeDownloadIds.get(unitId) === currentId) {
          this.activeDownloadIds.delete(unitId);
        }
        if (err) {
          if (currentId !== null) {
            void this.cleanupIncompleteDownload(currentId).finally(() => reject(err));
          } else {
            reject(err);
          }
        } else {
          resolve();
        }
      };

      const handleDelta = (delta: browser.Downloads.OnChangedDownloadDeltaType) => {
        if (downloadId === null || delta.id !== downloadId || !delta.state?.current) return;
        if (delta.state.current === 'complete') {
          finish();
        } else if (delta.state.current === 'interrupted') {
          finish(new Error(delta.error?.current || 'دانلود متوقف شد'));
        }
      };

      const onChanged = (delta: browser.Downloads.OnChangedDownloadDeltaType) => {
        if (downloadId === null) {
          bufferedEvents.push(delta);
          return;
        }
        handleDelta(delta);
      };

      browser.downloads.onChanged.addListener(onChanged);

      pollTimer = setInterval(async () => {
        if (downloadId === null || settled) return;
        try {
          const [dl] = await browser.downloads.search({ id: downloadId });
          if (!dl) return;

          if (trackProgress) {
            const total = dl.totalBytes > 0 ? dl.totalBytes : this.session.items[unitId]?.totalBytes || 0;
            const received = dl.bytesReceived > 0 ? dl.bytesReceived : 0;
            const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;

            if (dl.totalBytes > 0) {
              void this.saveUnitSizeToCache(courseId, quality, unitId, dl.totalBytes);
            }

            this.updateItem(unitId, {
              progressPct: pct,
              bytesReceived: received,
              totalBytes: total,
            });
          }

          if (dl.state === 'complete') {
            finish();
          } else if (dl.state === 'interrupted') {
            finish(new Error(dl.error || 'دانلود متوقف شد'));
          }
        } catch {
          // Ignore transient poll search error
        }
      }, 500);

      browser.downloads
        .download(options)
        .then((id) => {
          downloadId = id;
          this.activeDownloadIds.set(unitId, id);
          for (const ev of bufferedEvents) {
            handleDelta(ev);
          }
          bufferedEvents.length = 0;
        })
        .catch((err) => {
          finish(err instanceof Error ? err : new Error('شروع دانلود ناموفق بود'));
        });
    });
  }

  private async downloadTextFile(
    content: string,
    mimeType: string,
    filename: string,
    unitId: number,
    courseId: number,
    quality: QualityOption,
  ): Promise<number> {
    const byteLength = new TextEncoder().encode(content).byteLength;
    let downloadUrl: string | null = null;
    let revokeFn: (() => void) | null = null;

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
      const blobUrl = URL.createObjectURL(blob);
      downloadUrl = blobUrl;
      revokeFn = () => {
        setTimeout(() => {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // Ignore revoke error
          }
        }, 5000);
      };
    } else {
      try {
        const chromeGlobal = await ensureChromeOffscreenDocument();
        const res = await chromeGlobal?.runtime?.sendMessage?.({
          target: 'offscreen',
          type: 'CREATE_BLOB_URL',
          content,
          mimeType,
        });
        if (res?.url) {
          const blobUrl = res.url;
          downloadUrl = blobUrl;
          revokeFn = () => {
            setTimeout(() => {
              void chromeGlobal?.runtime
                ?.sendMessage?.({ target: 'offscreen', type: 'REVOKE_BLOB_URL', url: blobUrl })
                ?.catch(() => {});
            }, 5000);
          };
        }
      } catch {
        // Fall through to base64 data URL fallback
      }
    }

    if (!downloadUrl) {
      downloadUrl = `data:${mimeType};charset=utf-8;base64,${encodeUtf8Base64(content)}`;
    }

    try {
      await this.executeAndAwaitDownload(
        {
          url: downloadUrl,
          filename,
          conflictAction: 'overwrite',
          saveAs: false,
        },
        unitId,
        false,
        courseId,
        quality,
      );
      return byteLength;
    } finally {
      revokeFn?.();
    }
  }

  private async downloadCaptionIfAvailable(
    details: UnitDetailsResponse | null,
    courseTitle: string,
    item: QueueItemState,
    courseId: number,
    quality: QualityOption,
  ): Promise<void> {
    if (!details?.has_caption || !details.caption_file) return;

    const captionUrl = toAbsoluteMaktabUrl(details.caption_file);
    const captionRes = await fetch(captionUrl, { credentials: 'include' });
    if (!captionRes.ok) return;

    const text = await captionRes.text();
    if (!text.trim()) return;

    const isVtt = text.trimStart().startsWith('WEBVTT');
    const ext = isVtt ? 'vtt' : 'srt';
    const captionPath = buildDownloadPath(
      courseTitle,
      item.chapterOrder,
      item.chapterTitle,
      item.unitOrder,
      item.unitTitle,
      ext,
    );

    await this.downloadTextFile(text, `text/${ext}`, captionPath, item.unitId, courseId, quality);
  }

  private async downloadUnitResources(
    details: UnitDetailsResponse | null,
    payload: StartQueuePayload,
    item: QueueItemState,
    forceDownload = false,
  ): Promise<number> {
    if (!forceDownload && !payload.downloadAttachments) return 0;

    const files = extractUnitFiles(details);
    if (files.length === 0) return 0;

    let totalResourceBytes = 0;
    for (let i = 0; i < files.length; i++) {
      if (this.session.isPaused || !this.session.isRunning) break;
      const file = files[i];

      const targetPath = buildAttachmentPath(
        payload.courseTitle,
        item.chapterOrder,
        item.chapterTitle,
        item.unitOrder,
        item.unitTitle,
        file.title,
        i + 1,
        file.extension,
      );

      await this.executeAndAwaitDownload(
        {
          url: file.url,
          filename: targetPath,
          conflictAction: 'overwrite',
          saveAs: false,
        },
        item.unitId,
        false,
        payload.courseId,
        payload.quality,
      );

      if (file.sizeMb && file.sizeMb > 0) {
        totalResourceBytes += Math.round(file.sizeMb * 1024 * 1024);
      }
    }

    return totalResourceBytes;
  }

  private async performUnitDownload(
    unitId: number,
    currentItem: QueueItemState,
    payload: StartQueuePayload,
  ): Promise<number> {
    if (currentItem.unitType === UNIT_TYPE.VIDEO) {
      const videoData = await fetchUnitVideoUrls(unitId);
      if (this.session.isPaused || !this.session.isRunning) return 0;
      if (!videoData) {
        throw new Error('لینک ویدیو از سرور دریافت نشد');
      }

      const downloadUrl = pickDirectMp4Url(videoData, payload.quality);
      if (!downloadUrl) {
        throw new Error('فایل MP4 قابل دانلود برای این جلسه یافت نشد');
      }

      let knownTotal = this.session.items[unitId]?.totalBytes || 0;
      if (knownTotal <= 0) {
        const probed = await probeVideoFileSize(downloadUrl);
        if (probed && probed > 0) {
          knownTotal = probed;
          await this.saveUnitSizeToCache(payload.courseId, payload.quality, unitId, probed);
        }
      }

      if (this.session.isPaused || !this.session.isRunning) return 0;

      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 0,
        bytesReceived: 0,
        totalBytes: knownTotal,
      });

      await this.executeAndAwaitDownload(
        {
          url: downloadUrl,
          filename: currentItem.targetPath,
          conflictAction: 'overwrite',
          saveAs: false,
        },
        unitId,
        true,
        payload.courseId,
        payload.quality,
      );

      if (this.session.isPaused || !this.session.isRunning) return 0;

      if (payload.downloadCaptions || payload.downloadAttachments) {
        const details = await fetchUnitDetails(unitId);
        if (payload.downloadCaptions) {
          await this.downloadCaptionIfAvailable(
            details,
            payload.courseTitle,
            currentItem,
            payload.courseId,
            payload.quality,
          );
        }
        await this.downloadUnitResources(details, payload, currentItem);
      }

      return knownTotal;
    }

    if (currentItem.unitType === UNIT_TYPE.AUDIO) {
      const [audioRes, detailsRes] = await Promise.all([
        fetchUnitAudioUrlWithStatus(unitId),
        payload.downloadAttachments ? fetchUnitDetailsWithStatus(unitId) : Promise.resolve(null),
      ]);
      if (this.session.isPaused || !this.session.isRunning) return 0;
      const audioUrl = pickAudioDownloadUrl(audioRes.data);
      if (!audioUrl) {
        throw new Error(
          `لینک فایل صوتی از سرور دریافت نشد (کد ${audioRes.status || 'شبکه'})`,
        );
      }

      const ext = resolveFileExtension(null, audioUrl, 'mp3');
      const targetPath = buildDownloadPath(
        payload.courseTitle,
        currentItem.chapterOrder,
        currentItem.chapterTitle,
        currentItem.unitOrder,
        currentItem.unitTitle,
        ext,
      );

      let knownTotal = this.session.items[unitId]?.totalBytes || 0;
      if (knownTotal <= 0) {
        const probed = await probeVideoFileSize(audioUrl);
        if (probed && probed > 0) {
          knownTotal = probed;
          await this.saveUnitSizeToCache(payload.courseId, payload.quality, unitId, probed);
        }
      }

      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 0,
        bytesReceived: 0,
        totalBytes: knownTotal,
        targetPath,
      });

      await this.executeAndAwaitDownload(
        {
          url: audioUrl,
          filename: targetPath,
          conflictAction: 'overwrite',
          saveAs: false,
        },
        unitId,
        true,
        payload.courseId,
        payload.quality,
      );

      if (!this.session.isPaused && this.session.isRunning && detailsRes?.data) {
        await this.downloadUnitResources(detailsRes.data, payload, currentItem);
      }

      return knownTotal;
    }

    if (currentItem.unitType === UNIT_TYPE.QUIZ) {
      const [detailsRes, questionsRes] = await Promise.all([
        fetchUnitDetailsWithStatus(unitId),
        fetchUnitQuestionsWithStatus(unitId),
      ]);
      if (this.session.isPaused || !this.session.isRunning) return 0;

      if (!detailsRes.data && !questionsRes.data) {
        throw new Error(
          `خطا در دریافت اطلاعات آزمون (جزئیات: ${detailsRes.status || 'شبکه'}، سوالات: ${questionsRes.status || 'شبکه'})`,
        );
      }

      let quizAudioUrl: string | null = null;
      if (detailsRes.data?.file_id) {
        const audioData = await fetchUnitAudioUrl(unitId);
        quizAudioUrl = pickAudioDownloadUrl(audioData);
      }

      const quizImageUrls = extractQuizImageUrls(detailsRes.data, questionsRes.data);
      const [fontFaceCss, theme, inlineImages] = await Promise.all([
        this.getEmbeddedFontCss(),
        this.loadSavedTheme(),
        this.inlineHtmlImages(quizImageUrls),
      ]);

      const courseSlug = this.resolveUnitCourseSlug(payload);
      const examUrl = buildMaktabUnitUrl(courseSlug, unitId);

      const html = generateQuizHtml({
        courseTitle: payload.courseTitle,
        chapterTitle: currentItem.chapterTitle,
        unitTitle: currentItem.unitTitle,
        unitId,
        courseSlug,
        examUrl,
        details: detailsRes.data,
        questionsData: questionsRes.data,
        audioUrl: quizAudioUrl,
        inlineImages,
        fontFaceCss,
        theme,
      });

      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 40,
      });

      const htmlBytes = await this.downloadTextFile(
        html,
        'text/html',
        currentItem.targetPath,
        unitId,
        payload.courseId,
        payload.quality,
      );
      const resourceBytes = await this.downloadUnitResources(detailsRes.data, payload, currentItem);
      return htmlBytes + resourceBytes;
    }

    const detailsRes = await fetchUnitDetailsWithStatus(unitId);
    if (this.session.isPaused || !this.session.isRunning) return 0;
    if (!detailsRes.data) {
      throw new Error(`دریافت محتوای جلسه ناموفق بود (کد ${detailsRes.status || 'شبکه'})`);
    }

    const extractedFiles = extractUnitFiles(detailsRes.data);
    const shouldSaveHtml = shouldSaveLessonHtml(
      currentItem.unitType,
      detailsRes.data.description,
      extractedFiles.length,
    );

    // If the lesson/PDF page only wraps a direct file link (e.g. a PDF), download the file directly without a wrapper HTML.
    if (!shouldSaveHtml && extractedFiles.length === 1) {
      const primaryFile = extractedFiles[0];
      const directPath = buildDownloadPath(
        payload.courseTitle,
        currentItem.chapterOrder,
        currentItem.chapterTitle,
        currentItem.unitOrder,
        currentItem.unitTitle,
        primaryFile.extension,
      );

      let knownTotal =
        this.session.items[unitId]?.totalBytes ||
        (primaryFile.sizeMb ? Math.round(primaryFile.sizeMb * 1024 * 1024) : 0);
      if (knownTotal <= 0) {
        const probed = await probeVideoFileSize(primaryFile.url);
        if (probed && probed > 0) {
          knownTotal = probed;
          await this.saveUnitSizeToCache(payload.courseId, payload.quality, unitId, probed);
        }
      }

      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 0,
        bytesReceived: 0,
        totalBytes: knownTotal,
        targetPath: directPath,
      });

      await this.executeAndAwaitDownload(
        {
          url: primaryFile.url,
          filename: directPath,
          conflictAction: 'overwrite',
          saveAs: false,
        },
        unitId,
        true,
        payload.courseId,
        payload.quality,
      );

      return this.session.items[unitId]?.totalBytes || knownTotal;
    }

    let totalBytes = 0;
    if (shouldSaveHtml) {
      const lessonImageUrls = extractImageUrlsFromHtml(detailsRes.data.description);
      const [fontFaceCss, theme, inlineImages] = await Promise.all([
        this.getEmbeddedFontCss(),
        this.loadSavedTheme(),
        this.inlineHtmlImages(lessonImageUrls),
      ]);

      const courseSlug = this.resolveUnitCourseSlug(payload);
      const unitUrl = buildMaktabUnitUrl(courseSlug, unitId);

      const html = generateLessonHtml({
        courseTitle: payload.courseTitle,
        chapterTitle: currentItem.chapterTitle,
        unitTitle: currentItem.unitTitle,
        unitType: currentItem.unitType,
        unitId,
        courseSlug,
        unitUrl,
        details: detailsRes.data,
        resources: detailsRes.data.resources,
        inlineImages,
        fontFaceCss,
        theme,
      });

      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 40,
      });

      totalBytes += await this.downloadTextFile(
        html,
        'text/html',
        currentItem.targetPath,
        unitId,
        payload.courseId,
        payload.quality,
      );
    } else {
      this.updateItem(unitId, {
        status: 'downloading',
        progressPct: 20,
      });
    }

    totalBytes += await this.downloadUnitResources(
      detailsRes.data,
      payload,
      currentItem,
      extractedFiles.length > 0,
    );
    return totalBytes;
  }

  private async downloadSingleUnit(unitId: number, payload: StartQueuePayload): Promise<void> {
    const maxAttempts = 3;
    let lastError = 'خطا در دانلود';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (this.session.isPaused || !this.session.isRunning) return;

      try {
        this.updateItem(unitId, { status: 'fetching', progressPct: 0, error: undefined });
        const currentItem = this.session.items[unitId];
        if (!currentItem) return;

        const knownTotal = await this.performUnitDownload(unitId, currentItem, payload);
        if (this.session.isPaused || !this.session.isRunning) return;

        const finalBytes =
          this.session.items[unitId]?.totalBytes ||
          this.session.items[unitId]?.bytesReceived ||
          knownTotal;

        await this.markUnitCompletedInCache(payload.courseId, unitId);
        this.updateItem(unitId, {
          status: 'completed',
          progressPct: 100,
          bytesReceived: finalBytes,
          totalBytes: finalBytes,
          error: undefined,
        });
        return;
      } catch (err) {
        if (this.session.isPaused || !this.session.isRunning) {
          this.updateItem(unitId, { status: 'pending', progressPct: 0, bytesReceived: 0 });
          return;
        }
        lastError = err instanceof Error ? err.message : 'دانلود ناموفق بود';
        if (attempt < maxAttempts) {
          await sleep(900 * attempt);
        }
      }
    }

    this.updateItem(unitId, {
      status: 'failed',
      error: lastError,
    });
  }

  private async processQueueLoop() {
    this.loopRunning = true;
    this.startSpeedSampler();

    try {
      const payload = this.activePayload;
      if (!payload) return;

      const claimNextPendingUnit = (): number | null => {
        if (this.session.isPaused || !this.session.isRunning) return null;
        for (const id of this.queueOrder) {
          const item = this.session.items[id];
          if (item?.status === 'pending') {
            this.setActiveUnit(id, true);
            this.updateItem(id, { status: 'fetching', progressPct: 0 });
            return id;
          }
        }
        return null;
      };

      const workerCount = Math.max(1, Math.min(10, payload.maxConcurrent));

      const runWorker = async () => {
        while (this.session.isRunning && !this.session.isPaused) {
          const nextId = claimNextPendingUnit();
          if (nextId === null) break;

          try {
            const item = this.session.items[nextId];
            if (!item) continue;

            if (payload.skipExisting && (await this.shouldSkipUnit(nextId, item.targetPath))) {
              const knownTotal = item.totalBytes || this.session.unitSizesBytes[nextId] || 0;
              this.updateItem(nextId, {
                status: 'skipped',
                progressPct: 100,
                bytesReceived: knownTotal,
                totalBytes: knownTotal,
              });
              continue;
            }

            await this.downloadSingleUnit(nextId, payload);
          } finally {
            this.setActiveUnit(nextId, false);
            this.broadcastState();
          }
        }
      };

      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    } finally {
      this.stopSpeedSampler();
      this.loopRunning = false;
      if (!this.session.isPaused) {
        this.session = {
          ...this.session,
          isRunning: false,
          activeUnitIds: [],
          speedBytesPerSec: 0,
        };
      }
      this.broadcastState();
    }
  }
}
