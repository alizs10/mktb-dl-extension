import { describe, expect, it } from 'vitest';
import { extractUnitFiles, hasMeaningfulLessonText, shouldSaveLessonHtml } from './unitResources';
import { UNIT_TYPE } from './unitTypes';

describe('unitResources', () => {
  it('extracts files from structured resources and PDF links embedded in description HTML', () => {
    const files = extractUnitFiles({
      id: 1,
      title: 'جزوه',
      description: '<p><a href="/media/notes/chapter1.pdf">دانلود جزوه فصل ۱</a></p>',
      resources: [
        {
          id: 2,
          display_title: 'اسلاید',
          file_extension: 'pdf',
          download_url: 'https://cdn.example.com/slides.pdf',
          is_downloadable: true,
        },
        {
          id: 3,
          display_title: 'تکراری',
          file_extension: 'pdf',
          download_url: 'https://maktabkhooneh.org/media/notes/chapter1.pdf',
          is_downloadable: true,
        },
      ],
    });

    expect(files).toHaveLength(2);
    expect(files[0]).toMatchObject({
      url: 'https://cdn.example.com/slides.pdf',
      extension: 'pdf',
      title: 'اسلاید',
    });
    expect(files[1]).toMatchObject({
      url: 'https://maktabkhooneh.org/media/notes/chapter1.pdf',
      extension: 'pdf',
    });
  });

  it('detects link-only wrapper descriptions vs real instructional text', () => {
    expect(
      hasMeaningfulLessonText('<p><a href="https://cdn.example.com/a.pdf">دانلود فایل PDF</a></p>'),
    ).toBe(false);
    expect(
      hasMeaningfulLessonText('<p>در این تمرین باید برنامه ای بنویسید که اعداد اول را تا ۱۰۰ چاپ کند.</p>'),
    ).toBe(true);
    expect(hasMeaningfulLessonText('<pre>fn main() {}</pre>')).toBe(true);
  });

  it('skips HTML for TEXT units that have downloadable files even with surrounding description text', () => {
    const descWithProseAndLink =
      '<p>برای مطالعه جزوه این بخش فایل زیر را دانلود کنید:</p><p><a href="https://cdn.example.com/notes.pdf">دانلود</a></p>';

    expect(shouldSaveLessonHtml(UNIT_TYPE.TEXT, descWithProseAndLink, 1)).toBe(false);
    expect(shouldSaveLessonHtml(UNIT_TYPE.TEXT, descWithProseAndLink, 2)).toBe(false);
    expect(shouldSaveLessonHtml(UNIT_TYPE.TEXT, '<p>متن آموزشی بدون فایل</p>', 0)).toBe(true);
    expect(shouldSaveLessonHtml(UNIT_TYPE.PROJECT, descWithProseAndLink, 1)).toBe(true);
  });
});
