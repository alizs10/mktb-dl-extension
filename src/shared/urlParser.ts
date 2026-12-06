import type { CoursePageInfo } from './types';

const COURSE_PATH_REGEX = /^\/(?:lms\/)?course\/([^/?#]+)/i;
const MK_ID_REGEX = /-mk(\d+)$/i;
const MAKTAB_BASE_URL = 'https://maktabkhooneh.org';

/** Resolves relative Maktabkhooneh asset/API URLs to absolute HTTPS URLs. */
export function toAbsoluteMaktabUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    return new URL(trimmed, MAKTAB_BASE_URL).toString();
  } catch {
    return trimmed;
  }
}

/** Builds the canonical Maktabkhooneh LMS URL for a specific course unit/exam. */
export function buildMaktabUnitUrl(
  courseSlug: string | null | undefined,
  unitId: number | null | undefined,
): string | null {
  const cleanSlug = typeof courseSlug === 'string' ? courseSlug.trim() : '';
  if (!cleanSlug || typeof unitId !== 'number' || !Number.isFinite(unitId) || unitId <= 0) {
    return null;
  }
  let decoded = cleanSlug;
  try {
    decoded = decodeURIComponent(cleanSlug);
  } catch {
    // Keep raw slug if not valid percent-encoding
  }
  return `${MAKTAB_BASE_URL}/lms/course/${encodeURIComponent(decoded)}/unit/${Math.trunc(unitId)}/`;
}

/** Checks if a browser tab URL is inside a Maktabkhooneh course directory. */
export function parseCourseUrl(rawUrl: string): CoursePageInfo {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'maktabkhooneh.org' && parsed.hostname !== 'www.maktabkhooneh.org') {
      return { isCoursePage: false, slug: null, courseIdFromSlug: null };
    }

    const match = parsed.pathname.match(COURSE_PATH_REGEX);
    if (!match || !match[1]) {
      return { isCoursePage: false, slug: null, courseIdFromSlug: null };
    }

    const decodedSlug = decodeURIComponent(match[1]);
    const idMatch = decodedSlug.match(MK_ID_REGEX);
    const courseIdFromSlug = idMatch ? Number.parseInt(idMatch[1], 10) : null;

    return {
      isCoursePage: true,
      slug: decodedSlug,
      courseIdFromSlug: Number.isFinite(courseIdFromSlug) ? courseIdFromSlug : null,
    };
  } catch {
    return { isCoursePage: false, slug: null, courseIdFromSlug: null };
  }
}

/** Truncates a string so its UTF-8 encoding does not exceed maxBytes (POSIX 255-byte filename safety). */
function truncateToUtf8Bytes(input: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(input).byteLength <= maxBytes) return input;

  let result = '';
  let bytesUsed = 0;
  for (const ch of input) {
    const chBytes = encoder.encode(ch).byteLength;
    if (bytesUsed + chBytes > maxBytes) break;
    result += ch;
    bytesUsed += chBytes;
  }
  return result;
}

/** Sanitizes a single folder or file name segment across Linux, macOS, Windows, and Firefox. */
export function sanitizePathSegment(
  name: string,
  fallback = 'untitled',
  maxUtf8Bytes = 150,
): string {
  const normalized = String(name ?? '')
    // Replace Persian ZWNJ (نیم‌فاصله) with a regular space so words stay readable and Firefox-safe
    .replace(/\u200C/g, ' ')
    // Strip all remaining Unicode format & control characters (bidi marks, ZWSP, BOM, ALM, etc.)
    .replace(/[\p{Cf}\p{Cc}]/gu, '')
    // Replace forbidden filesystem characters
    .replace(/[<>:"/\\|?*]/g, ' ')
    // Normalize any non-ASCII whitespace (e.g., NBSP) and collapse spaces
    .replace(/\s+/g, ' ')
    // Collapse consecutive dots to prevent traversal or invalid components
    .replace(/\.{2,}/g, '.')
    // Trim leading/trailing dots and spaces (strictly rejected by Firefox DownloadPaths)
    .replace(/^[.\s]+|[.\s]+$/g, '');

  if (!normalized) return fallback;
  const bounded = truncateToUtf8Bytes(normalized.slice(0, 120), maxUtf8Bytes)
    .replace(/^[.\s]+|[.\s]+$/g, '');
  return bounded || fallback;
}

/** Pads an index to at least 2 digits for clean lexicographical folder/file sorting. */
export function padIndex(index: number): string {
  return String(Math.max(1, index)).padStart(2, '0');
}

/** Builds a relative path inside the browser's Downloads directory: Course/Chapter/Video.ext */
export function buildDownloadPath(
  courseTitle: string,
  chapterOrder: number,
  chapterTitle: string,
  unitOrder: number,
  unitTitle: string,
  extension: string,
): string {
  const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  const courseDir = sanitizePathSegment(courseTitle, 'Maktabkhooneh Course', 140);
  const chapterDir = `${padIndex(chapterOrder)} - ${sanitizePathSegment(chapterTitle, 'Chapter', 140)}`;
  const fileName = `${padIndex(unitOrder)} - ${sanitizePathSegment(unitTitle, 'Lesson', 180)}.${cleanExt}`;
  return `${courseDir}/${chapterDir}/${fileName}`;
}

/** Builds a relative path for a unit's attached resource file inside the chapter directory. */
export function buildAttachmentPath(
  courseTitle: string,
  chapterOrder: number,
  chapterTitle: string,
  unitOrder: number,
  unitTitle: string,
  attachmentTitle: string,
  attachmentIndex: number,
  extension: string,
): string {
  const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const courseDir = sanitizePathSegment(courseTitle, 'Maktabkhooneh Course', 140);
  const chapterDir = `${padIndex(chapterOrder)} - ${sanitizePathSegment(chapterTitle, 'Chapter', 140)}`;
  const safeUnit = sanitizePathSegment(unitTitle, 'Lesson', 85);
  const safeAttachment = sanitizePathSegment(attachmentTitle, `Attachment ${attachmentIndex}`, 90);
  const fileName = `${padIndex(unitOrder)} - ${safeUnit} - ${padIndex(attachmentIndex)} - ${safeAttachment}.${cleanExt}`;
  return `${courseDir}/${chapterDir}/${fileName}`;
}
