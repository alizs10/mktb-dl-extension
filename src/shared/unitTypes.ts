import type { BadgeVariant } from '@aure/ui';
import type { DownloaderSettings } from './types';

export const UNIT_TYPE = {
  VIDEO: 1,
  AUDIO: 2,
  QUIZ: 3,
  PROJECT: 4,
  TEXT: 5,
  ONLINE_PROJECT: 6,
} as const;

export type UnitKind = 'video' | 'audio' | 'quiz' | 'project' | 'text' | 'other';

export interface UnitTypeMeta {
  kind: UnitKind;
  label: string;
  badgeVariant: BadgeVariant;
  primaryExtension: string;
}

/** Maps a Maktabkhooneh numeric unit type to display metadata and file extension. */
export function getUnitTypeMeta(type: number, typeDisplay?: string): UnitTypeMeta {
  switch (type) {
    case UNIT_TYPE.VIDEO:
      return {
        kind: 'video',
        label: 'ویدیو',
        badgeVariant: 'ocean',
        primaryExtension: 'mp4',
      };
    case UNIT_TYPE.AUDIO:
      return {
        kind: 'audio',
        label: 'صوت',
        badgeVariant: 'orchid',
        primaryExtension: 'mp3',
      };
    case UNIT_TYPE.QUIZ:
      return {
        kind: 'quiz',
        label: 'آزمون',
        badgeVariant: 'golden',
        primaryExtension: 'html',
      };
    case UNIT_TYPE.PROJECT:
      return {
        kind: 'project',
        label: 'تمرین',
        badgeVariant: 'tangerine',
        primaryExtension: 'html',
      };
    case UNIT_TYPE.TEXT:
      return {
        kind: 'text',
        label: 'متنی',
        badgeVariant: 'secondary',
        primaryExtension: 'html',
      };
    case UNIT_TYPE.ONLINE_PROJECT:
      return {
        kind: 'project',
        label: 'پروژه آنلاین',
        badgeVariant: 'cherry',
        primaryExtension: 'html',
      };
    default:
      return {
        kind: 'other',
        label: typeDisplay?.trim() || 'محتوا',
        badgeVariant: 'ghost',
        primaryExtension: 'html',
      };
  }
}

export function isVideoUnit(type: number): boolean {
  return type === UNIT_TYPE.VIDEO;
}

export function isExerciseOrQuizUnit(type: number): boolean {
  return type === UNIT_TYPE.QUIZ || type === UNIT_TYPE.PROJECT || type === UNIT_TYPE.ONLINE_PROJECT;
}

export function isTextOrAudioUnit(type: number): boolean {
  return type === UNIT_TYPE.AUDIO || type === UNIT_TYPE.TEXT;
}

/** Checks whether a unit should be auto-selected under current content-type toggles. */
export function isUnitIncludedBySettings(
  type: number,
  settings: Pick<DownloaderSettings, 'includeExercises' | 'includeTextsAndAudio'>,
): boolean {
  if (isVideoUnit(type)) return true;
  if (isExerciseOrQuizUnit(type)) return settings.includeExercises;
  if (isTextOrAudioUnit(type)) return settings.includeTextsAndAudio;
  return true;
}

/** Summarizes unit counts per category in a chapter or course for UI labels. */
export function summarizeChapterUnits(units: ReadonlyArray<{ type: number }>): string {
  const counts = {
    video: 0,
    audio: 0,
    quiz: 0,
    project: 0,
    text: 0,
    other: 0,
  };

  for (const unit of units) {
    const { kind } = getUnitTypeMeta(unit.type);
    counts[kind] += 1;
  }

  const parts: string[] = [];
  if (counts.video > 0) parts.push(`${counts.video} ویدیو`);
  if (counts.audio > 0) parts.push(`${counts.audio} صوت`);
  if (counts.quiz > 0) parts.push(`${counts.quiz} آزمون`);
  if (counts.project > 0) parts.push(`${counts.project} تمرین`);
  if (counts.text > 0) parts.push(`${counts.text} متنی`);
  if (counts.other > 0) parts.push(`${counts.other} مورد`);

  return parts.join(' • ');
}

/** Derives a safe file extension from an API resource or download URL. */
export function resolveFileExtension(
  explicitExt?: string | null,
  url?: string | null,
  fallback = 'bin',
): string {
  const raw = explicitExt?.replace(/^\./, '').trim().toLowerCase();
  if (raw && /^[a-z0-9]{1,10}$/i.test(raw)) {
    return raw;
  }

  if (url) {
    try {
      const parsed = new URL(url, 'https://maktabkhooneh.org');
      const lastSeg = parsed.pathname.split('/').pop() ?? '';
      const dotIdx = lastSeg.lastIndexOf('.');
      if (dotIdx > 0 && dotIdx < lastSeg.length - 1) {
        const ext = lastSeg.slice(dotIdx + 1).toLowerCase();
        if (/^[a-z0-9]{1,10}$/i.test(ext)) {
          return ext;
        }
      }
    } catch {
      // Ignore invalid URLs
    }
  }

  return fallback;
}
