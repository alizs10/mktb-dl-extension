import { describe, expect, it } from 'vitest';
import { generateLessonHtml, generateQuizHtml, sanitizeRichHtml } from './htmlGenerator';
import { UNIT_TYPE } from './unitTypes';

describe('htmlGenerator', () => {
  it('sanitizes scripts and makes relative asset links absolute', () => {
    const cleaned = sanitizeRichHtml(
      '<p>متن</p><script>alert(1)</script><img src="/media/test.png" /><a href="/files/doc.pdf">PDF</a>',
    );
    expect(cleaned).not.toContain('<script>');
    expect(cleaned).toContain('src="https://maktabkhooneh.org/media/test.png"');
    expect(cleaned).toContain('href="https://maktabkhooneh.org/files/doc.pdf"');
  });

  it('generates standalone HTML document for project/text lessons with resources', () => {
    const html = generateLessonHtml({
      courseTitle: 'دوره Rust',
      chapterTitle: 'فصل اول',
      unitTitle: 'تمرین عملی ۱',
      unitType: UNIT_TYPE.PROJECT,
      details: {
        id: 10,
        title: 'تمرین عملی ۱',
        description: '<p>شرح تمرین</p>',
      },
      resources: [
        {
          id: 1,
          display_title: 'فایل راهنما',
          file_extension: 'pdf',
          size_mb: 1.5,
          download_url: 'https://cdn.example.com/guide.pdf',
          is_downloadable: true,
        },
      ],
    });

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('IRANSans');
    expect(html).toContain('class="glass"');
    expect(html).toContain('تمرین عملی ۱');
    expect(html).toContain('شرح تمرین');
    expect(html).toContain('فایل راهنما');
    expect(html).toContain('https://cdn.example.com/guide.pdf');
  });

  it('supports light theme and custom embedded @font-face CSS', () => {
    const html = generateLessonHtml({
      courseTitle: 'دوره تست',
      chapterTitle: 'فصل ۱',
      unitTitle: 'درس ۱',
      unitType: UNIT_TYPE.TEXT,
      details: { id: 11, title: 'درس ۱', description: '<p>سلام</p>' },
      fontFaceCss: '@font-face { font-family: "IRANSans"; src: url("data:font/woff2;base64,AAA"); }',
      theme: 'light',
    });

    expect(html).toContain('<html lang="fa" dir="rtl" class="">');
    expect(html).toContain('@font-face { font-family: "IRANSans"');
  });

  it('generates interactive quiz HTML embedding available verified answers without exposing unverified guesses', () => {
    const html = generateQuizHtml({
      courseTitle: 'دوره تست',
      chapterTitle: 'فصل اول',
      unitTitle: 'آزمون پایان فصل',
      details: {
        id: 20,
        title: 'آزمون پایان فصل',
        quiz: { exam_time: 600 },
      },
      questionsData: {
        questions: [
          {
            id: 101,
            order: 1,
            type: 2,
            direction: 0,
            content: '<p>What is 2+2?</p>',
            choices: [
              { id: 1, content: '3' },
              { id: 2, content: '4' },
            ],
            answer: { user_answer: 2, is_correct: true, explanation: '2+2=4' },
          },
          {
            id: 102,
            order: 2,
            type: 2,
            direction: 1,
            content: '<p>سوال جدید بدون پاسخ ثبت‌شده</p>',
            choices: [
              { id: 3, content: 'الف' },
              { id: 4, content: 'ب' },
            ],
            answer: null,
          },
        ],
      },
    });

    expect(html).toContain('آزمون پایان فصل');
    expect(html).toContain('What is 2+2?');
    expect(html).toContain('"knownCorrectAnswer":"2"');
    expect(html).toContain('"knownCorrectAnswer":null');
    expect(html).toContain('ثبت و مشاهده نتیجه');
  });
});
