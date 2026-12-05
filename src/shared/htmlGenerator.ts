import type {
  ThemeMode,
  UnitDetailsResponse,
  UnitQuestionsResponse,
  UnitQuizQuestion,
  UnitResource,
} from './types';
import { getUnitTypeMeta } from './unitTypes';

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

/** Converts relative URLs in Maktabkhooneh HTML snippets into absolute URLs and removes scripts. */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (typeof html !== 'string' || !html) return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\b(src|href)=("|')\/(?!\/)/gi, '$1=$2https://maktabkhooneh.org/');
}

function getDirectionAttr(direction?: number): 'ltr' | 'rtl' | 'auto' {
  if (direction === 0) return 'ltr';
  if (direction === 1) return 'rtl';
  return 'auto';
}

function resolveInitialDarkClass(theme?: ThemeMode): string {
  return theme === 'light' ? '' : 'dark';
}

const AURE_SHARED_STYLES = `
  :root {
    --font-sans: "IRANSans", "Ubuntu", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --background: hsl(0 0% 88%);
    --foreground: hsl(0 0% 4%);
    --muted-foreground: hsl(0 0% 27%);
    --primary: hsl(248 78% 52%);
    --primary-soft: hsla(248, 78%, 52%, 0.12);
    --primary-foreground: hsl(0 0% 100%);
    --secondary: hsl(0 0% 90%);
    --success: hsl(142 72% 40%);
    --success-soft: hsla(142, 72%, 40%, 0.12);
    --destructive: hsl(346.8 77.2% 49.8%);
    --destructive-soft: hsla(346.8, 77.2%, 49.8%, 0.12);
    --warning: hsl(37 92% 44%);
    --warning-soft: hsla(37, 92%, 44%, 0.14);
    --border: rgba(15, 23, 42, 0.12);
    --glass-bg: rgba(255, 255, 255, 0.78);
    --glass-border: rgba(255, 255, 255, 0.45);
    --glass-corner-tr: rgba(255, 255, 255, 1);
    --glass-corner-bl: rgba(255, 255, 255, 0.85);
    --glass-shadow: 0 6px 20px -4px rgba(15, 23, 42, 0.10), 0 0 0 1px rgba(15, 23, 42, 0.05);
  }
  html.dark {
    --background: hsl(0 0% 4.5%);
    --foreground: hsl(0 0% 98%);
    --muted-foreground: hsl(0 0% 65%);
    --primary: hsl(244 88% 74%);
    --primary-soft: hsla(244, 88%, 74%, 0.15);
    --primary-foreground: hsl(0 0% 6%);
    --secondary: hsl(0 0% 16%);
    --success: hsl(84 81% 44%);
    --success-soft: hsla(84, 81%, 44%, 0.14);
    --destructive: hsl(349.7 89.2% 60.2%);
    --destructive-soft: hsla(349.7, 89.2%, 60.2%, 0.14);
    --warning: hsl(42 91% 50%);
    --warning-soft: hsla(42, 91%, 50%, 0.14);
    --border: rgba(255, 255, 255, 0.12);
    --glass-bg: rgba(22, 22, 26, 0.78);
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-corner-tr: rgba(255, 255, 255, 0.40);
    --glass-corner-bl: rgba(255, 255, 255, 0.24);
    --glass-shadow: 0 8px 24px -4px rgba(0, 0, 0, 0.45);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    padding: 24px 16px 64px;
    background: var(--background);
    background-image:
      radial-gradient(circle at 85% 10%, var(--primary-soft), transparent 36%),
      radial-gradient(circle at 12% 85%, hsla(215, 92%, 60%, 0.10), transparent 36%);
    color: var(--foreground);
    font-family: var(--font-sans);
    line-height: 1.8;
    -webkit-font-smoothing: antialiased;
  }
  .container { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
  .glass {
    position: relative;
    background: var(--glass-bg);
    -webkit-backdrop-filter: blur(12px);
    backdrop-filter: blur(12px);
    box-shadow: var(--glass-shadow);
    border-radius: 24px;
    padding: 20px 22px;
  }
  .glass::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1px;
    background:
      radial-gradient(ellipse 66% 40% at 100% 0%, var(--glass-corner-tr) 0%, transparent 100%),
      radial-gradient(ellipse 66% 40% at 0% 100%, var(--glass-corner-bl) 0%, transparent 100%),
      var(--glass-border);
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
  .header-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    color: var(--muted-foreground);
    font-size: 13px;
    margin-bottom: 6px;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 11px;
    border-radius: 9999px;
    font-size: 12px;
    font-weight: 600;
    background: var(--primary-soft);
    color: var(--primary);
  }
  h1 { margin: 6px 0 0; font-size: 20px; font-weight: 700; line-height: 1.5; }
  h2 { margin: 0 0 12px; font-size: 16px; font-weight: 700; }
  .theme-btn {
    border: 1px solid var(--border);
    background: var(--secondary);
    color: var(--foreground);
    border-radius: 9999px;
    padding: 6px 12px;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  .theme-btn:hover { opacity: 0.88; }
  .content { font-size: 15px; }
  .content img { max-width: 100%; height: auto; border-radius: 14px; }
  .content a { color: var(--primary); }
  .content pre, pre {
    direction: ltr;
    text-align: left;
    overflow-x: auto;
    background: hsl(222 47% 11%);
    color: hsl(210 40% 96%);
    padding: 14px 16px;
    border-radius: 16px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 13px;
    line-height: 1.6;
  }
  .content code {
    background: var(--secondary);
    padding: 2px 6px;
    border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.9em;
  }
  .content pre code { background: transparent; padding: 0; color: inherit; }
  .resources { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
  .resources li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: 16px;
    font-size: 14px;
  }
  .resources a { color: var(--primary); text-decoration: none; font-weight: 600; }
  .resources a:hover { text-decoration: underline; }
`;

const THEME_TOGGLE_SCRIPT = `
  (function () {
    const btn = document.getElementById('theme-toggle-btn');
    if (!btn) return;
    function syncLabel() {
      btn.textContent = document.documentElement.classList.contains('dark') ? 'حالت روشن' : 'حالت تاریک';
    }
    syncLabel();
    btn.addEventListener('click', function () {
      document.documentElement.classList.toggle('dark');
      syncLabel();
    });
  })();
`;

export interface LessonHtmlParams {
  courseTitle: string;
  chapterTitle: string;
  unitTitle: string;
  unitType: number;
  details: UnitDetailsResponse | null;
  resources?: UnitResource[];
  fontFaceCss?: string;
  theme?: ThemeMode;
}

/** Generates a standalone HTML document for TextContent, Project, or OnlineProject units. */
export function generateLessonHtml({
  courseTitle,
  chapterTitle,
  unitTitle,
  unitType,
  details,
  resources = [],
  fontFaceCss = '',
  theme = 'dark',
}: LessonHtmlParams): string {
  const meta = getUnitTypeMeta(unitType);
  const descriptionHtml = sanitizeRichHtml(details?.description);
  const safeResources = Array.isArray(resources) ? resources : [];
  const downloadableResources = safeResources.filter(
    (r) => r && r.download_url && r.is_downloadable !== false,
  );

  const resourcesSection =
    downloadableResources.length > 0
      ? `
    <section class="glass">
      <h2>فایل‌های ضمیمه</h2>
      <ul class="resources">
        ${downloadableResources
          .map((res, idx) => {
            const title = escapeHtml(res.display_title || res.title || `فایل ${idx + 1}`);
            const ext = res.file_extension ? ` (.${escapeHtml(res.file_extension)})` : '';
            const size =
              res.size_mb && res.size_mb > 0 ? ` — ${res.size_mb.toFixed(1)} MB` : '';
            const href = escapeHtml(res.download_url ?? '#');
            return `<li><span>${title}${ext}${size}</span><a href="${href}" target="_blank" rel="noopener noreferrer">لینک دانلود</a></li>`;
          })
          .join('\n')}
      </ul>
    </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" class="${resolveInitialDarkClass(theme)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(unitTitle)} — ${escapeHtml(courseTitle)}</title>
  <style>${fontFaceCss}\n${AURE_SHARED_STYLES}</style>
</head>
<body>
  <main class="container">
    <header class="glass">
      <div class="header-row">
        <div>
          <div class="meta">
            <span class="badge">${escapeHtml(meta.label)}</span>
            <span>${escapeHtml(courseTitle)} / ${escapeHtml(chapterTitle)}</span>
          </div>
          <h1>${escapeHtml(unitTitle)}</h1>
        </div>
        <button type="button" id="theme-toggle-btn" class="theme-btn">حالت روشن</button>
      </div>
    </header>

    <section class="glass content">
      ${
        descriptionHtml ||
        '<p style="color: var(--muted-foreground); margin: 0;">توضیح متنی برای این بخش ثبت نشده است.</p>'
      }
    </section>

    ${resourcesSection}
  </main>
  <script>${THEME_TOGGLE_SCRIPT}</script>
</body>
</html>
`;
}

export interface QuizHtmlParams {
  courseTitle: string;
  chapterTitle: string;
  unitTitle: string;
  details: UnitDetailsResponse | null;
  questionsData: UnitQuestionsResponse | null;
  audioUrl?: string | null;
  fontFaceCss?: string;
  theme?: ThemeMode;
}

interface NormalizedQuizQuestion {
  id: number;
  order: number;
  type: number;
  direction: 'ltr' | 'rtl' | 'auto';
  contentHtml: string;
  audioUrl: string | null;
  numberOfBlanks: number;
  choices: Array<{ id: string; contentHtml: string }>;
  knownCorrectAnswer: string | string[] | null;
  explanationHtml: string;
}

function normalizeQuizQuestion(q: UnitQuizQuestion, index: number): NormalizedQuizQuestion {
  let knownCorrectAnswer: string | string[] | null = null;
  if (q.answer?.is_correct === true && q.answer.user_answer !== undefined && q.answer.user_answer !== null) {
    if (Array.isArray(q.answer.user_answer)) {
      knownCorrectAnswer = q.answer.user_answer.map((v) => String(v));
    } else {
      knownCorrectAnswer = String(q.answer.user_answer);
    }
  }

  return {
    id: q.id,
    order: q.order ?? index + 1,
    type: q.type,
    direction: getDirectionAttr(q.direction),
    contentHtml: sanitizeRichHtml(q.content),
    audioUrl: q.audio_url ?? null,
    numberOfBlanks: q.number_of_blanks ?? 1,
    choices: (Array.isArray(q.choices) ? q.choices : []).map((c) => ({
      id: String(c.id),
      contentHtml: sanitizeRichHtml(c.content),
    })),
    knownCorrectAnswer,
    explanationHtml: sanitizeRichHtml(q.answer?.explanation),
  };
}

/** Generates an interactive standalone HTML quiz/exercise test runner styled with the Aure UI glass system. */
export function generateQuizHtml({
  courseTitle,
  chapterTitle,
  unitTitle,
  details,
  questionsData,
  audioUrl,
  fontFaceCss = '',
  theme = 'dark',
}: QuizHtmlParams): string {
  const rawQuestions = Array.isArray(questionsData?.questions) ? questionsData.questions : [];
  const questions = rawQuestions.map(normalizeQuizQuestion);
  const hasAnyKnownKey = questions.some((q) => q.knownCorrectAnswer !== null);
  const examMinutes = details?.quiz?.exam_time ? Math.round(details.quiz.exam_time / 60) : null;
  const descriptionHtml = sanitizeRichHtml(details?.description);
  const safeResources = Array.isArray(details?.resources) ? details.resources : [];
  const downloadableResources = safeResources.filter(
    (r) => r && r.download_url && r.is_downloadable !== false,
  );

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" class="${resolveInitialDarkClass(theme)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(unitTitle)} — ${escapeHtml(courseTitle)}</title>
  <style>
    ${fontFaceCss}
    ${AURE_SHARED_STYLES}
    .notice {
      background: var(--warning-soft);
      border: 1px solid hsla(37, 92%, 44%, 0.3);
      color: var(--warning);
      border-radius: 18px;
      padding: 12px 16px;
      font-size: 13px;
      font-weight: 500;
    }
    .question-card { display: flex; flex-direction: column; gap: 14px; }
    .question-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .q-title { font-weight: 700; font-size: 13px; color: var(--muted-foreground); }
    .q-status { font-size: 12px; font-weight: 600; padding: 3px 11px; border-radius: 9999px; display: none; }
    .q-status.correct { display: inline-block; background: var(--success-soft); color: var(--success); }
    .q-status.incorrect { display: inline-block; background: var(--destructive-soft); color: var(--destructive); }
    .q-status.unknown { display: inline-block; background: var(--warning-soft); color: var(--warning); }
    .q-status.blank { display: inline-block; background: var(--secondary); color: var(--muted-foreground); }
    .choices { display: flex; flex-direction: column; gap: 8px; }
    .choice-label {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 11px 14px;
      border: 1px solid var(--border);
      border-radius: 16px;
      cursor: pointer;
      transition: border-color 0.15s, background-color 0.15s;
    }
    .choice-label:hover { border-color: var(--primary); background: var(--primary-soft); }
    .choice-label.is-correct { border-color: var(--success); background: var(--success-soft); }
    .choice-label.is-wrong { border-color: var(--destructive); background: var(--destructive-soft); }
    .choice-label input { margin-top: 6px; accent-color: var(--primary); }
    .text-answer {
      width: 100%;
      padding: 10px 14px;
      border: 1px solid var(--border);
      background: var(--secondary);
      color: var(--foreground);
      border-radius: 14px;
      font: inherit;
      margin-top: 6px;
    }
    .explanation {
      display: none;
      padding: 12px 14px;
      border-radius: 16px;
      background: var(--primary-soft);
      font-size: 14px;
    }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn {
      border: 0;
      border-radius: 9999px;
      padding: 10px 22px;
      font: inherit;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-primary { background: var(--primary); color: var(--primary-foreground); }
    .btn-secondary { background: var(--secondary); color: var(--foreground); border: 1px solid var(--border); }
    .result-banner { display: none; }
    .result-grid { display: flex; gap: 16px; flex-wrap: wrap; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body>
  <main class="container">
    <header class="glass">
      <div class="header-row">
        <div>
          <div class="meta">
            <span class="badge">آزمون</span>
            <span>${escapeHtml(courseTitle)} / ${escapeHtml(chapterTitle)}</span>
            ${examMinutes && examMinutes > 0 ? `<span>• زمان پیشنهادی: ${examMinutes} دقیقه</span>` : ''}
          </div>
          <h1>${escapeHtml(unitTitle)}</h1>
        </div>
        <button type="button" id="theme-toggle-btn" class="theme-btn">حالت روشن</button>
      </div>
      ${descriptionHtml ? `<div class="content" style="margin-top: 12px;">${descriptionHtml}</div>` : ''}
      ${audioUrl ? `<audio controls src="${escapeHtml(audioUrl)}" style="width: 100%; margin-top: 12px;"></audio>` : ''}
    </header>

    <div class="notice">
      ${
        hasAnyKnownKey
          ? 'کلید سوالاتِ قبلاً صحیح‌پاسخ‌داده‌شده در مکتب‌خونه برای تصحیح خودکار همراه این فایل ذخیره شده است. برای سایر سوالاتی که هنوز کلید پاسخ آنها از سرور مکتب‌خونه دریافت نشده، فقط پاسخ انتخابی شما ثبت و نمایش داده می‌شود.'
          : 'سرور مکتب‌خونه کلید پاسخ صحیح آزمون‌ها را قبل از پاسخ‌دهی صحیح ارسال نمی‌کند؛ بنابراین می‌توانید به صورت آفلاین در این صفحه به سوالات پاسخ دهید و وضعیت پاسخ‌دهی خود را بررسی کنید.'
      }
    </div>

    ${
      downloadableResources.length > 0
        ? `<section class="glass"><h2>فایل‌های ضمیمه آزمون</h2><ul class="resources">${downloadableResources
            .map(
              (r, idx) =>
                `<li><span>${escapeHtml(r.display_title || r.title || `فایل ${idx + 1}`)}</span><a href="${escapeHtml(r.download_url ?? '#')}" target="_blank" rel="noopener noreferrer">لینک دانلود</a></li>`,
            )
            .join('')}</ul></section>`
        : ''
    }

    <section id="result-banner" class="glass result-banner"></section>
    <div id="questions-root" class="container" style="padding: 0;"></div>

    ${
      questions.length > 0
        ? `<div class="actions">
      <button type="button" id="submit-btn" class="btn btn-primary">ثبت و مشاهده نتیجه</button>
      <button type="button" id="reset-btn" class="btn btn-secondary">پاک کردن پاسخ‌ها</button>
    </div>`
        : '<section class="glass"><p style="margin:0;color:var(--muted-foreground);">سوالی برای این آزمون ثبت نشده است.</p></section>'
    }
  </main>

  <script id="quiz-data" type="application/json">${escapeJsonForScript(questions)}</script>
  <script>
    ${THEME_TOGGLE_SCRIPT}
    (function () {
      const dataEl = document.getElementById('quiz-data');
      const questions = JSON.parse(dataEl ? dataEl.textContent : '[]');
      const root = document.getElementById('questions-root');
      const resultBanner = document.getElementById('result-banner');

      function renderQuestions() {
        root.innerHTML = '';
        for (const q of questions) {
          const card = document.createElement('section');
          card.className = 'glass question-card';
          card.dataset.qid = String(q.id);

          const header = document.createElement('div');
          header.className = 'question-header';
          header.innerHTML = '<span class="q-title">سوال ' + q.order + ' از ' + questions.length + '</span><span class="q-status"></span>';
          card.appendChild(header);

          if (q.audioUrl) {
            const audio = document.createElement('audio');
            audio.controls = true;
            audio.src = q.audioUrl;
            audio.style.width = '100%';
            card.appendChild(audio);
          }

          const body = document.createElement('div');
          body.className = 'content';
          body.dir = q.direction;
          body.innerHTML = q.contentHtml;
          card.appendChild(body);

          if (q.type === 1 || q.type === 2) {
            const inputType = q.type === 1 ? 'checkbox' : 'radio';
            const list = document.createElement('div');
            list.className = 'choices';
            list.dir = q.direction;
            for (const c of q.choices) {
              const label = document.createElement('label');
              label.className = 'choice-label';
              label.dataset.cid = c.id;
              const input = document.createElement('input');
              input.type = inputType;
              input.name = 'q-' + q.id;
              input.value = c.id;
              const span = document.createElement('div');
              span.className = 'content';
              span.innerHTML = c.contentHtml;
              label.appendChild(input);
              label.appendChild(span);
              list.appendChild(label);
            }
            card.appendChild(list);
          } else if (q.type === 3) {
            const count = Math.max(1, q.numberOfBlanks || 1);
            for (let i = 0; i < count; i++) {
              const input = document.createElement('input');
              input.type = 'text';
              input.className = 'text-answer';
              input.dir = q.direction;
              input.placeholder = 'جای خالی ' + (i + 1) + '...';
              input.dataset.blankIndex = String(i);
              card.appendChild(input);
            }
          } else {
            const area = document.createElement('textarea');
            area.rows = q.type === 5 ? 4 : 2;
            area.className = 'text-answer';
            area.dir = q.direction;
            area.placeholder = 'پاسخ خود را بنویسید...';
            card.appendChild(area);
          }

          if (q.explanationHtml) {
            const exp = document.createElement('div');
            exp.className = 'explanation';
            exp.innerHTML = '<strong>توضیحات:</strong><div>' + q.explanationHtml + '</div>';
            card.appendChild(exp);
          }

          root.appendChild(card);
        }
      }

      function evaluate() {
        let answeredCount = 0;
        let blankCount = 0;
        let autoCorrectCount = 0;
        let autoIncorrectCount = 0;
        let manualReviewCount = 0;

        for (const q of questions) {
          const card = root.querySelector('[data-qid="' + q.id + '"]');
          if (!card) continue;
          const statusEl = card.querySelector('.q-status');
          const expEl = card.querySelector('.explanation');
          const labels = Array.from(card.querySelectorAll('.choice-label'));
          labels.forEach((l) => l.classList.remove('is-correct', 'is-wrong'));

          let userVal = null;
          let hasAnswer = false;
          if (q.type === 1) {
            const checked = Array.from(card.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
            hasAnswer = checked.length > 0;
            userVal = checked;
          } else if (q.type === 2) {
            const checked = card.querySelector('input[type="radio"]:checked');
            hasAnswer = Boolean(checked);
            userVal = checked ? checked.value : null;
          } else if (q.type === 3) {
            const vals = Array.from(card.querySelectorAll('input[data-blank-index]')).map((el) => el.value.trim());
            hasAnswer = vals.some((v) => v.length > 0);
            userVal = vals;
          } else {
            const area = card.querySelector('.text-answer');
            const val = area ? area.value.trim() : '';
            hasAnswer = val.length > 0;
            userVal = val;
          }

          if (hasAnswer) answeredCount++;
          else blankCount++;

          if (expEl) expEl.style.display = 'block';

          if (!hasAnswer) {
            statusEl.textContent = 'بی‌پاسخ';
            statusEl.className = 'q-status blank';
            continue;
          }

          if (q.knownCorrectAnswer !== null) {
            let isCorrect = false;
            if (Array.isArray(q.knownCorrectAnswer) && Array.isArray(userVal)) {
              const a = [...q.knownCorrectAnswer].sort();
              const b = [...userVal].sort();
              isCorrect = a.length === b.length && a.every((v, idx) => v === b[idx]);
            } else {
              isCorrect = String(userVal) === String(q.knownCorrectAnswer);
            }

            if (isCorrect) {
              autoCorrectCount++;
              statusEl.textContent = 'پاسخ درست';
              statusEl.className = 'q-status correct';
            } else {
              autoIncorrectCount++;
              statusEl.textContent = 'پاسخ نادرست';
              statusEl.className = 'q-status incorrect';
            }

            const correctSet = new Set(
              Array.isArray(q.knownCorrectAnswer) ? q.knownCorrectAnswer : [q.knownCorrectAnswer],
            );
            const selectedSet = new Set(Array.isArray(userVal) ? userVal : [userVal]);
            for (const label of labels) {
              const cid = label.dataset.cid;
              if (correctSet.has(cid)) label.classList.add('is-correct');
              else if (selectedSet.has(cid)) label.classList.add('is-wrong');
            }
          } else {
            manualReviewCount++;
            statusEl.textContent = 'ثبت شد (بدون کلید سرور)';
            statusEl.className = 'q-status unknown';
          }
        }

        const items = [
          '<span>پاسخ داده شده: ' + answeredCount + '</span>',
          '<span>بی‌پاسخ: ' + blankCount + '</span>',
        ];
        if (autoCorrectCount > 0 || autoIncorrectCount > 0) {
          items.push('<span style="color:var(--success)">درست (کلید موجود): ' + autoCorrectCount + '</span>');
          items.push('<span style="color:var(--destructive)">نادرست: ' + autoIncorrectCount + '</span>');
        }
        if (manualReviewCount > 0) {
          items.push('<span style="color:var(--warning)">نیاز به بررسی دستی: ' + manualReviewCount + '</span>');
        }
        resultBanner.innerHTML = '<div class="result-grid">' + items.join('') + '</div>';
        resultBanner.style.display = 'block';
        resultBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      renderQuestions();

      const submitBtn = document.getElementById('submit-btn');
      const resetBtn = document.getElementById('reset-btn');
      if (submitBtn) submitBtn.addEventListener('click', evaluate);
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          resultBanner.style.display = 'none';
          renderQuestions();
        });
      }
    })();
  </script>
</body>
</html>
`;
}
