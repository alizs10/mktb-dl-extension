import { describe, expect, it } from 'vitest';
import {
  extractQuizImageUrls,
  generateLessonHtml,
  generateQuizHtml,
  sanitizeRichHtml,
} from './htmlGenerator';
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

  it('generates standalone HTML document matching @aure/ui design system for project/text/online-project units', () => {
    const html = generateLessonHtml({
      courseTitle: 'دوره Rust',
      chapterTitle: 'فصل اول',
      unitTitle: 'تمرین عملی ۱',
      unitType: UNIT_TYPE.PROJECT,
      unitId: 10,
      courseSlug: 'rust-course-mk1',
      details: {
        id: 10,
        title: 'تمرین عملی ۱',
        description: '<p>شرح تمرین</p><img src="/media/diagram.png" />',
        project: {
          max_submission_attempts: 3,
          remaining_submission_attempts: 2,
        },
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
      inlineImages: {
        'https://maktabkhooneh.org/media/diagram.png': 'data:image/png;base64,LESSON_IMG',
      },
    });

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('data-style="solid" data-accent="default"');
    expect(html).toContain('IRANSans');
    expect(html).toContain('aure-badge--tangerine');
    expect(html).toContain('aure-fixed-header');
    expect(html).toContain('aure-typography');
    expect(html).toContain('aure-button');
    expect(html).toContain('تمرین عملی ۱');
    expect(html).toContain('شرح تمرین');
    expect(html).toContain('data:image/png;base64,LESSON_IMG');
    expect(html).toContain('فایل راهنما');
    expect(html).toContain('https://cdn.example.com/guide.pdf');
    expect(html).toContain('https://maktabkhooneh.org/lms/course/rust-course-mk1/unit/10/');
    expect(html).toContain('حداکثر دفعات مجاز ارسال');

    const scriptMatches = Array.from(
      html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi),
    );
    expect(scriptMatches.length).toBeGreaterThan(0);
    for (const match of scriptMatches) {
      expect(() => new Function(match[1])).not.toThrow();
    }

    const onlineProjectHtml = generateLessonHtml({
      courseTitle: 'دوره React',
      chapterTitle: 'فصل سوم',
      unitTitle: 'پروژه پایانی',
      unitType: UNIT_TYPE.ONLINE_PROJECT,
      unitId: 55,
      courseSlug: 'react-mk2',
      details: { id: 55, title: 'پروژه پایانی', description: null },
      resources: [],
    });

    expect(onlineProjectHtml).toContain('aure-badge--cherry');
    expect(onlineProjectHtml).toContain('پروژه آنلاین');
    expect(onlineProjectHtml).toContain('https://maktabkhooneh.org/lms/course/react-mk2/unit/55/');
    expect(onlineProjectHtml).toContain('توضیح متنی برای این بخش ثبت نشده است');
  });

  it('supports light and system themes with custom embedded @font-face CSS in lesson HTML', () => {
    const lightHtml = generateLessonHtml({
      courseTitle: 'دوره تست',
      chapterTitle: 'فصل ۱',
      unitTitle: 'درس ۱',
      unitType: UNIT_TYPE.TEXT,
      details: { id: 11, title: 'درس ۱', description: '<p>سلام</p>' },
      fontFaceCss: '@font-face { font-family: "IRANSans"; src: url("data:font/woff2;base64,AAA"); }',
      theme: 'light',
    });

    expect(lightHtml).toContain('<html lang="fa" dir="rtl" data-style="solid" data-accent="default" class="">');
    expect(lightHtml).toContain('aure-badge--secondary');
    expect(lightHtml).toContain('@font-face { font-family: "IRANSans"');

    const systemHtml = generateLessonHtml({
      courseTitle: 'دوره تست',
      chapterTitle: 'فصل ۱',
      unitTitle: 'درس ۲',
      unitType: UNIT_TYPE.TEXT,
      details: { id: 12, title: 'درس ۲', description: '<p>محتوا</p>' },
      theme: 'system',
    });
    expect(systemHtml).toContain('prefers-color-scheme: dark');
  });

  it('generates interactive quiz HTML embedding available verified answers without exposing unverified guesses', () => {
    const html = generateQuizHtml({
      courseTitle: 'دوره تست',
      chapterTitle: 'فصل اول',
      unitTitle: 'آزمون پایان فصل',
      unitId: 20,
      courseSlug: 'test-course-mk5',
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

    expect(html).toContain('data-style="solid" data-accent="default"');
    expect(html).toContain('آزمون پایان فصل');
    expect(html).toContain('What is 2+2?');
    expect(html).toContain('"knownCorrectAnswer":"2"');
    expect(html).toContain('"knownCorrectAnswer":null');
    expect(html).toContain('شروع آزمون');
    expect(html).toContain('ثبت نهایی و مشاهده نتیجه');
    expect(html).toContain('https://maktabkhooneh.org/lms/course/test-course-mk5/unit/20/');
    expect(html).toContain('aure-button');
    expect(html).toContain('aure-progress');
    expect(html).toContain('aure-typography');
    expect(html).not.toContain('سرور مکتب‌خونه');
    expect(html).not.toContain('کلید سرور');
    expect(html).not.toContain('کلید موجود');
  });

  it('uses natural user-facing copy and embeds exam link when no answer keys or questions exist', () => {
    const noKeysHtml = generateQuizHtml({
      courseTitle: 'دوره پایتون',
      chapterTitle: 'فصل اول',
      unitTitle: 'آزمون اول',
      unitId: 501,
      courseSlug: 'python-mk10',
      details: { id: 501, title: 'آزمون اول' },
      questionsData: {
        questions: [
          {
            id: 1,
            order: 1,
            type: 2,
            content: '<p>کدام گزینه درست است؟</p>',
            choices: [{ id: 10, content: 'گزینه ۱' }],
            answer: null,
          },
        ],
      },
    });

    expect(noKeysHtml).toContain('https://maktabkhooneh.org/lms/course/python-mk10/unit/501/');
    expect(noKeysHtml).toContain('شروع آزمون');
    expect(noKeysHtml).toContain('ثبت و پایان آزمون');
    expect(noKeysHtml).toContain('تمرین و مرور آفلاین');
    expect(noKeysHtml).not.toContain('سرور');
    expect(noKeysHtml).not.toContain('ارسال نمی‌کند');
    expect(noKeysHtml).not.toContain('کلید سرور');

    const emptyHtml = generateQuizHtml({
      courseTitle: 'دوره پایتون',
      chapterTitle: 'فصل اول',
      unitTitle: 'آزمون خالی',
      examUrl: 'https://maktabkhooneh.org/lms/course/python-mk10/unit/502/',
      details: { id: 502, title: 'آزمون خالی', quiz: { exam_time: 300 } },
      questionsData: { questions: [] },
    });

    expect(emptyHtml).toContain('سوالی برای این آزمون ثبت نشده است');
    expect(emptyHtml).toContain('https://maktabkhooneh.org/lms/course/python-mk10/unit/502/');
    expect(emptyHtml).toContain('انجام آزمون در مکتب‌خونه');
    expect(emptyHtml).not.toContain('id="start-screen"');
    expect(emptyHtml).not.toContain('id="quiz-footer"');
  });

  it('produces valid inline JavaScript and renders attachments and all question types cleanly', () => {
    const html = generateQuizHtml({
      courseTitle: 'دوره جامع',
      chapterTitle: 'فصل دوم',
      unitTitle: 'آزمون میان‌ترم',
      unitId: 90,
      courseSlug: 'full-course-mk9',
      details: {
        id: 90,
        title: 'آزمون میان‌ترم',
        description: '<p>توضیحات آزمون</p>',
        quiz: { exam_time: 1200 },
        resources: [
          {
            id: 1,
            display_title: 'برگه فرمول',
            file_extension: 'pdf',
            size_mb: 2.3,
            download_url: 'https://cdn.example.com/formulas.pdf',
            is_downloadable: true,
          },
        ],
      },
      questionsData: {
        questions: [
          {
            id: 1,
            order: 1,
            type: 1,
            content: '<p>کدام موارد درست هستند؟</p>',
            choices: [
              { id: 11, content: 'گزینه الف' },
              { id: 12, content: 'گزینه ب' },
            ],
            answer: { user_answer: [11, 12], is_correct: true },
          },
          {
            id: 2,
            order: 2,
            type: 3,
            number_of_blanks: 2,
            content: '<p>جای خالی را پر کنید</p>',
            answer: null,
          },
          {
            id: 3,
            order: 3,
            type: 5,
            content: '<p>توضیح دهید</p>',
            answer: null,
          },
        ],
      },
    });

    const scriptMatches = Array.from(
      html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi),
    );
    const executableScripts = scriptMatches
      .filter((m) => !/type="application\/json"/i.test(m[0]))
      .map((m) => m[1]);

    expect(executableScripts.length).toBeGreaterThan(0);
    for (const code of executableScripts) {
      expect(() => new Function(code)).not.toThrow();
    }
    expect(html).toContain('برگه فرمول');
    expect(html).toContain('https://cdn.example.com/formulas.pdf');
    expect(html).toContain('id="start-screen"');
    expect(html).toContain('id="start-exam-btn"');
    expect(html).toContain('<div id="questions-root" class="aure-stack" hidden>');
    expect(html).toContain('<footer id="quiz-footer" class="aure-fixed-footer" hidden>');
    expect(html).toContain('id="footer-timer"');
    expect(html).toContain('id="timer-alert-modal"');
    expect(html).toContain('id="confirm-reset-modal"');
    expect(html).toContain('زمان آزمون به پایان رسید');
    expect(html).toContain('.text-nowrap { white-space: nowrap; }');
    expect(html).toContain('aure-typography--semibold text-nowrap');
    expect(html).toContain('aure-typography--medium text-nowrap');
    expect(html).not.toContain('id="timer-toggle-btn"');
    expect(html).toContain('startNewAttempt');
    expect(html).toContain('finishExam');
    expect(html).toContain('resetExamToReady');
    expect(html).toContain('aure-copy-q-btn');
    expect(html).toContain('کپی سوال');
    expect(html).toContain('formatQuestionForAi');
  });

  it('extracts and inlines images across description, questions, choices, and explanations while normalizing protocol-relative URLs', () => {
    const cleaned = sanitizeRichHtml(
      '<p>شکل:</p><img src="//cdn.maktabkhooneh.org/a.png" /><img src="/media/q.png?w=400&amp;q=80" srcset="/media/q.png 1x" />',
      {
        'https://maktabkhooneh.org/media/q.png?w=400&q=80': 'data:image/png;base64,INLINE_Q',
      },
    );
    expect(cleaned).toContain('src="https://cdn.maktabkhooneh.org/a.png"');
    expect(cleaned).toContain('src="data:image/png;base64,INLINE_Q"');
    expect(cleaned).not.toContain('srcset=');

    const details = {
      id: 77,
      title: 'آزمون تصویری',
      description: '<p><img src="/media/desc.png" /><img src="data:image/png;base64,SKIP" /></p>',
    };
    const questionsData = {
      questions: [
        {
          id: 1,
          type: 1,
          content: '<p><img src="/media/q1.png" /></p>',
          choices: [
            { id: 10, content: '<img src="https://maktabkhooneh.org/media/c1.jpg" />' },
            { id: 11, content: '<img src="//cdn.maktabkhooneh.org/c2.webp" />' },
          ],
          answer: {
            user_answer: [10, 11],
            is_correct: true,
            explanation: '<p><img src="/media/q1.png" /><img src="/media/exp.png" /></p>',
          },
        },
      ],
    };

    const extracted = extractQuizImageUrls(details, questionsData);
    expect(extracted).toEqual([
      'https://maktabkhooneh.org/media/desc.png',
      'https://maktabkhooneh.org/media/q1.png',
      'https://maktabkhooneh.org/media/exp.png',
      'https://maktabkhooneh.org/media/c1.jpg',
      'https://cdn.maktabkhooneh.org/c2.webp',
    ]);

    const html = generateQuizHtml({
      courseTitle: 'دوره گرافیک',
      chapterTitle: 'فصل اول',
      unitTitle: 'آزمون تصویری',
      details,
      questionsData,
      inlineImages: {
        'https://maktabkhooneh.org/media/q1.png': 'data:image/png;base64,Q1_DATA',
        'https://cdn.maktabkhooneh.org/c2.webp': 'data:image/webp;base64,C2_DATA',
      },
    });

    expect(html).toContain('data:image/png;base64,Q1_DATA');
    expect(html).toContain('data:image/webp;base64,C2_DATA');
    expect(html).toContain('["10","11"]');
  });
});
