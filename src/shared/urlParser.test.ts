import { describe, expect, it } from 'vitest';
import {
  buildAttachmentPath,
  buildDownloadPath,
  buildMaktabUnitUrl,
  padIndex,
  parseCourseUrl,
  sanitizePathSegment,
  toAbsoluteMaktabUrl,
} from './urlParser';

describe('parseCourseUrl', () => {
  it('detects Persian /course/<slug>-mk<id>/ URLs', () => {
    const info = parseCourseUrl(
      'https://maktabkhooneh.org/course/%D8%A2%D9%85%D9%88%D8%B2%D8%B4-%D8%B2%D8%A8%D8%A7%D9%86-%D8%A2%D9%84%D9%85%D8%A7%D9%86%DB%8C-%D8%B3%D8%B7%D8%AD-%D9%85%D9%82%D8%AF%D9%85%D8%A7%D8%AA%DB%8C-a1-mk1224/',
    );
    expect(info.isCoursePage).toBe(true);
    expect(info.courseIdFromSlug).toBe(1224);
    expect(info.slug).toContain('a1-mk1224');
  });

  it('detects /lms/course/<slug>/unit/<id>/ URLs', () => {
    const info = parseCourseUrl('https://maktabkhooneh.org/lms/course/python-intro-mk901/unit/37993/');
    expect(info.isCoursePage).toBe(true);
    expect(info.courseIdFromSlug).toBe(901);
    expect(info.slug).toBe('python-intro-mk901');
  });

  it('rejects non-course URLs and other origins', () => {
    expect(parseCourseUrl('https://maktabkhooneh.org/dashboard/courses/').isCoursePage).toBe(false);
    expect(parseCourseUrl('https://maktabkhooneh.org/').isCoursePage).toBe(false);
    expect(parseCourseUrl('https://example.com/course/test-mk12/').isCoursePage).toBe(false);
    expect(parseCourseUrl('not-a-url').isCoursePage).toBe(false);
  });
});

describe('sanitizePathSegment & buildDownloadPath', () => {
  it('strips OS-illegal characters while keeping Persian characters', () => {
    expect(sanitizePathSegment('فصل اول: معرفی / شروع *؟')).toBe('فصل اول معرفی شروع ؟');
    expect(sanitizePathSegment('...   ', 'fallback')).toBe('fallback');
  });

  it('normalizes Persian ZWNJ, bidi format chars, and leading/trailing dots for Firefox', () => {
    expect(sanitizePathSegment('مکان\u200Cهای شهری')).toBe('مکان های شهری');
    expect(sanitizePathSegment('\u200F\u202Aخوراکی\u200Cها\u200E\uFEFF')).toBe('خوراکی ها');
    expect(sanitizePathSegment('..آرتیکل\u200Cهای ملکی- 1..')).toBe('آرتیکل های ملکی- 1');
  });

  it('pads indices and formats Course/Chapter/Lesson.mp4 paths', () => {
    expect(padIndex(1)).toBe('01');
    expect(padIndex(12)).toBe('12');
    expect(
      buildDownloadPath(
        'آموزش زبان آلمانی (A1)',
        1,
        'فصل اول: الفبا',
        3,
        'سلام/خداحافظی',
        'mp4',
      ),
    ).toBe('آموزش زبان آلمانی (A1)/01 - فصل اول الفبا/03 - سلام خداحافظی.mp4');
  });

  it('caps attachment filenames safely below 255 UTF-8 bytes and normalizes relative URLs', () => {
    const longPersian = 'آموزش کامل '.repeat(25);
    const path = buildAttachmentPath('دوره', 1, 'فصل اول', 2, longPersian, longPersian, 1, 'pdf');
    const filename = path.split('/').pop() ?? '';
    expect(new TextEncoder().encode(filename).byteLength).toBeLessThan(255);
    expect(filename.endsWith('.pdf')).toBe(true);

    expect(toAbsoluteMaktabUrl('/media/files/test.pdf')).toBe(
      'https://maktabkhooneh.org/media/files/test.pdf',
    );
    expect(toAbsoluteMaktabUrl('https://cdn.example.com/a.mp3')).toBe(
      'https://cdn.example.com/a.mp3',
    );
  });

  it('builds canonical Maktabkhooneh LMS unit URLs from course slug and unit id', () => {
    expect(buildMaktabUnitUrl('python-intro-mk901', 37993)).toBe(
      'https://maktabkhooneh.org/lms/course/python-intro-mk901/unit/37993/',
    );
    expect(buildMaktabUnitUrl('دوره-تست-mk12', 45)).toBe(
      'https://maktabkhooneh.org/lms/course/%D8%AF%D9%88%D8%B1%D9%87-%D8%AA%D8%B3%D8%AA-mk12/unit/45/',
    );
    expect(buildMaktabUnitUrl(null, 45)).toBeNull();
    expect(buildMaktabUnitUrl('python-intro-mk901', 0)).toBeNull();
  });
});
