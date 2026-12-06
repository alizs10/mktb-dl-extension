import type { UnitDetailsResponse } from './types';
import { resolveFileExtension, UNIT_TYPE } from './unitTypes';
import { toAbsoluteMaktabUrl } from './urlParser';

const DOWNLOADABLE_LINK_EXT_RE =
  /\.(pdf|zip|rar|7z|tar|gz|docx?|pptx?|xlsx?|csv|txt|ipynb|py|mp3|mp4)(?:$|[?#])/i;

export interface ExtractedUnitFile {
  url: string;
  title: string;
  extension: string;
  sizeMb?: number;
}

/** Extracts downloadable files from both structured `resources` and direct links in `description` HTML. */
export function extractUnitFiles(details: UnitDetailsResponse | null | undefined): ExtractedUnitFile[] {
  if (!details) return [];

  const seenUrls = new Set<string>();
  const files: ExtractedUnitFile[] = [];

  const addFile = (rawUrl: string | undefined | null, title: string, ext?: string, sizeMb?: number) => {
    if (!rawUrl) return;
    const absUrl = toAbsoluteMaktabUrl(rawUrl);
    if (!absUrl || seenUrls.has(absUrl)) return;
    seenUrls.add(absUrl);
    files.push({
      url: absUrl,
      title: title.trim() || `فایل ${files.length + 1}`,
      extension: resolveFileExtension(ext, absUrl, 'bin'),
      sizeMb,
    });
  };

  const resources = Array.isArray(details.resources) ? details.resources : [];
  resources.forEach((res, idx) => {
    if (!res || res.is_downloadable === false || !res.download_url) return;
    addFile(
      res.download_url,
      res.display_title || res.title || `ضمیمه ${idx + 1}`,
      res.file_extension,
      res.size_mb,
    );
  });

  if (typeof details.description === 'string' && details.description) {
    const tagPatterns = [
      /<a\b[^>]*\bhref=(["'])([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi,
      /<(?:iframe|embed)\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>/gi,
      /<object\b[^>]*\bdata=(["'])([^"']+)\1[^>]*>/gi,
    ];

    for (const pattern of tagPatterns) {
      for (const match of details.description.matchAll(pattern)) {
        const rawHref = match[2];
        if (!rawHref || !DOWNLOADABLE_LINK_EXT_RE.test(rawHref)) continue;
        const innerText = (match[3] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        addFile(rawHref, innerText || `فایل ${files.length + 1}`);
      }
    }
  }

  return files;
}

/** Checks if `description` HTML contains meaningful instructional prose beyond just file links. */
export function hasMeaningfulLessonText(description: string | null | undefined): boolean {
  if (typeof description !== 'string' || !description.trim()) return false;
  if (/<pre\b|<img\b/i.test(description)) return true;

  const withoutLinks = description
    .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return withoutLinks.length >= 25;
}

/**
 * Determines whether a non-video/audio/quiz unit should save an HTML page.
 * For text units (`UNIT_TYPE.TEXT`) that already contain downloadable files,
 * only the file(s) should be downloaded without generating an HTML wrapper.
 */
export function shouldSaveLessonHtml(
  unitType: number,
  description: string | null | undefined,
  extractedFilesCount: number,
): boolean {
  if (extractedFilesCount === 0) return true;
  if (unitType === UNIT_TYPE.TEXT) return false;
  return hasMeaningfulLessonText(description);
}
