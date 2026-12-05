import type { QualityOption, UnitVideoQuality, UnitVideoUrlResponse } from './types';

export const QUALITY_OPTIONS: ReadonlyArray<{ label: string; value: QualityOption }> = [
  { label: 'بالاترین کیفیت موجود', value: 'highest' },
  { label: '۱۰۸۰p (Full HD)', value: '1080p' },
  { label: '۷۲۰p (HD)', value: '720p' },
  { label: '۴۸۰p (کیفیت خوب)', value: '480p' },
  { label: '۳۶۰p (کم‌حجم)', value: '360p' },
  { label: 'پایین‌ترین کیفیت موجود', value: 'lowest' },
];

const VALID_QUALITIES = new Set<string>(QUALITY_OPTIONS.map((opt) => opt.value));

export function isValidQualityOption(value: unknown): value is QualityOption {
  return typeof value === 'string' && VALID_QUALITIES.has(value);
}

export function getQualityLabel(quality: QualityOption): string {
  return QUALITY_OPTIONS.find((opt) => opt.value === quality)?.label ?? quality;
}

const TARGET_HEIGHT: Record<Exclude<QualityOption, 'highest' | 'lowest'>, number> = {
  '1080p': 1080,
  '720p': 720,
  '480p': 480,
  '360p': 360,
};

/** Extracts numeric vertical resolution (e.g. 1080, 720, 480) for sorting & matching. */
export function parseQualityResolution(item: UnitVideoQuality): number {
  if (typeof item.resolution === 'number' && Number.isFinite(item.resolution) && item.resolution > 0) {
    return item.resolution;
  }

  if (typeof item.resolution === 'string') {
    const dimMatch = item.resolution.match(/(\d+)\s*[xX×]\s*(\d+)/);
    if (dimMatch?.[2]) return Number.parseInt(dimMatch[2], 10);
    const numMatch = item.resolution.match(/(\d{3,4})/);
    if (numMatch?.[1]) return Number.parseInt(numMatch[1], 10);
  }

  const q = item.quality?.trim().toLowerCase() ?? '';
  const qMatch = q.match(/(\d{3,4})/);
  if (qMatch?.[1]) return Number.parseInt(qMatch[1], 10);
  if (q === 'hq') return 720;
  if (q === 'lq') return 480;

  return 0;
}

/**
 * Selects the best matching video quality entry.
 * - 'highest': highest available resolution
 * - 'lowest': lowest available resolution
 * - specific (e.g. '1080p'): exact match if present, otherwise next highest available
 *   quality <= target (e.g. 1080p -> 720p -> 480p), or lowest available above target.
 */
export function selectVideoQuality(
  videoData: UnitVideoUrlResponse | null | undefined,
  desired: QualityOption,
): UnitVideoQuality | null {
  const candidates = (videoData?.qualities ?? []).filter((q) => Boolean(q.download_url?.trim()));
  if (candidates.length === 0) return null;

  const ranked = candidates
    .map((item) => ({ item, res: parseQualityResolution(item) }))
    .sort((a, b) => {
      if (b.res !== a.res) return b.res - a.res;
      return (b.item.bitrate_kbps ?? 0) - (a.item.bitrate_kbps ?? 0);
    });

  if (desired === 'highest') {
    return ranked[0].item;
  }
  if (desired === 'lowest') {
    return ranked[ranked.length - 1].item;
  }

  const desiredLower = desired.toLowerCase();
  const targetRes = TARGET_HEIGHT[desired];

  const exact = ranked.find(
    (entry) =>
      entry.item.quality?.trim().toLowerCase() === desiredLower || entry.res === targetRes,
  );
  if (exact) return exact.item;

  // Next available high quality <= target resolution (since ranked is descending)
  const nextLowerOrEqual = ranked.find((entry) => entry.res > 0 && entry.res <= targetRes);
  if (nextLowerOrEqual) return nextLowerOrEqual.item;

  // All available qualities exceed target (e.g. requested 360p, only 720p/1080p exist): pick lowest available
  return ranked[ranked.length - 1].item;
}

export function pickDirectMp4Url(
  videoData: UnitVideoUrlResponse | null | undefined,
  desired: QualityOption,
): string | null {
  return selectVideoQuality(videoData, desired)?.download_url ?? null;
}
