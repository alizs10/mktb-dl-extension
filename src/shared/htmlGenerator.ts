import { toPersianDigits } from './formatters';
import type {
  ThemeMode,
  UnitDetailsResponse,
  UnitQuestionsResponse,
  UnitQuizQuestion,
  UnitResource,
} from './types';
import { getUnitTypeMeta } from './unitTypes';
import { buildMaktabUnitUrl, toAbsoluteMaktabUrl } from './urlParser';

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

function decodeBasicHtmlEntities(raw: string): string {
  return raw.replace(/&amp;/gi, '&');
}

function resolveRichAssetUrl(rawUrl: string): string {
  const trimmed = decodeBasicHtmlEntities(rawUrl).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `https://maktabkhooneh.org${trimmed}`;
  return trimmed;
}

function rewriteImgTagWithInlineImages(
  tag: string,
  attrs: string,
  inlineImages: Record<string, string>,
): string {
  const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  if (!srcMatch) return tag;
  const rawSrc = srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '';
  const decodedSrc = decodeBasicHtmlEntities(rawSrc);
  const resolved = toAbsoluteMaktabUrl(resolveRichAssetUrl(rawSrc));
  const dataUri = inlineImages[resolved] ?? inlineImages[decodedSrc] ?? inlineImages[rawSrc];
  if (!dataUri) return tag;

  let updatedAttrs = attrs.replace(
    /\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/i,
    `src="${escapeHtml(dataUri)}"`,
  );
  updatedAttrs = updatedAttrs.replace(
    /\s+(?:data-)?srcset\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi,
    '',
  );
  return `<img${updatedAttrs}>`;
}

/** Converts relative URLs in Maktabkhooneh HTML snippets into absolute URLs and removes scripts. */
export function sanitizeRichHtml(
  html: string | null | undefined,
  inlineImages?: Record<string, string>,
): string {
  if (typeof html !== 'string' || !html) return '';
  let cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\b(src|href)=("|')\/\//gi, '$1=$2https://')
    .replace(/\b(src|href)=("|')\/(?!\/)/gi, '$1=$2https://maktabkhooneh.org/');

  if (inlineImages && Object.keys(inlineImages).length > 0) {
    cleaned = cleaned.replace(/<img\b([^>]*)>/gi, (tag, attrs: string) =>
      rewriteImgTagWithInlineImages(tag, attrs, inlineImages),
    );
  }

  return cleaned;
}

/** Extracts unique HTTP(S) image URLs from a sanitized or raw HTML snippet. */
export function extractImageUrlsFromHtml(html: string | null | undefined): string[] {
  if (typeof html !== 'string' || !html) return [];
  const seen = new Set<string>();
  const imgTagRegex = /<img\b([^>]*)>/gi;

  for (const match of html.matchAll(imgTagRegex)) {
    const attrs = match[1] ?? '';
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const rawSrc = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
    if (!rawSrc || /^data:/i.test(rawSrc)) continue;
    const resolved = toAbsoluteMaktabUrl(resolveRichAssetUrl(rawSrc));
    try {
      const parsed = new URL(resolved);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        seen.add(parsed.toString());
      }
    } catch {
      // Ignore invalid image URLs
    }
  }

  return Array.from(seen);
}

/** Collects all unique image URLs across exam description, questions, choices, and explanations. */
export function extractQuizImageUrls(
  details: UnitDetailsResponse | null | undefined,
  questionsData: UnitQuestionsResponse | null | undefined,
): string[] {
  const seen = new Set<string>();
  const addFrom = (html: string | null | undefined) => {
    for (const url of extractImageUrlsFromHtml(html)) {
      seen.add(url);
    }
  };

  addFrom(details?.description);
  const rawQuestions = Array.isArray(questionsData?.questions) ? questionsData.questions : [];
  for (const q of rawQuestions) {
    addFrom(q.content);
    addFrom(q.answer?.explanation);
    if (Array.isArray(q.choices)) {
      for (const c of q.choices) {
        addFrom(c.content);
      }
    }
  }

  return Array.from(seen);
}

function getDirectionAttr(direction?: number): 'ltr' | 'rtl' | 'auto' {
  if (direction === 0) return 'ltr';
  if (direction === 1) return 'rtl';
  return 'auto';
}

function resolveInitialDarkClass(theme?: ThemeMode): string {
  return theme === 'light' ? '' : 'dark';
}

const AURE_TOKENS_AND_GLASS_CSS = `
  :root, :root[data-style="solid"] {
    --font-sans: "IRANSans", "Ubuntu", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

    --background: hsl(0 0% 83%);
    --foreground: hsl(0 0% 4%);
    --card: hsl(0 0% 77%);
    --card-foreground: hsl(0 0% 4%);
    --popover: hsl(0 0% 81%);
    --popover-foreground: hsl(0 0% 4%);
    --primary: hsl(248 80% 48.5%);
    --primary-foreground: hsl(0 0% 100%);
    --secondary: hsl(0 0% 90%);
    --secondary-foreground: hsl(0 0% 10%);
    --muted: hsl(0 0% 71%);
    --muted-foreground: hsl(0 0% 27%);
    --accent: hsl(0 0% 96%);
    --accent-foreground: hsl(0 0% 10%);
    --destructive: hsl(346.8 77.2% 49.8%);
    --destructive-foreground: hsl(0 0% 100%);
    --success: hsl(142 76% 30%);
    --success-foreground: hsl(0 0% 100%);
    --warning: hsl(37 92% 44%);
    --warning-foreground: hsl(0 0% 100%);
    --border: hsl(0 0% 64%);
    --input: hsl(0 0% 90%);
    --ring: var(--primary);

    --accent-cherry: hsl(354 82% 32%);
    --accent-tangerine: hsl(20 92% 26.5%);
    --accent-lime: hsl(98 80% 18%);
    --accent-ocean: hsl(217 92% 33.5%);
    --accent-orchid: hsl(315 82% 30%);
    --accent-golden: hsl(38 94% 20.5%);

    --glass-blur: 0px;
    --glass-blur-sm: 0px;
    --glass-backdrop-filter: none;
    --glass-backdrop-filter-sm: none;
    --glass-background: hsl(0 0% 77%);
    --glass-background-sm: hsl(0 0% 73%);
    --glass-border: rgba(255, 255, 255, 0.42);
    --glass-corner-tr: rgba(255, 255, 255, 1);
    --glass-corner-bl: rgba(255, 255, 255, 0.85);
    --glass-shadow: 0 6px 20px -4px rgba(15, 23, 42, 0.10), 0 0 0 1px rgba(15, 23, 42, 0.05);
    --glass-shadow-sm: 0 2px 8px -2px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0.05);

    --aure-mix-base: var(--glass-background-sm);
    --aure-ghost-mix-base: var(--card);
    --aure-inset-background: var(--glass-background-sm);
    --aure-overlay-background: var(--popover);
    --aure-thumb-background: hsl(0 0% 79%);

    --aure-btn-primary-hover: color-mix(in srgb, var(--primary) 28%, var(--glass-background-sm));
    --aure-btn-primary-active: color-mix(in srgb, var(--primary) 28%, var(--glass-background-sm));
    --aure-btn-primary-active-hover: color-mix(in srgb, var(--primary) 42%, var(--glass-background-sm));
    --aure-btn-success-hover: color-mix(in srgb, var(--success) 28%, var(--glass-background-sm));
    --aure-btn-destructive-hover: color-mix(in srgb, var(--destructive) 28%, var(--glass-background-sm));
    --aure-btn-muted: var(--muted);
    --aure-btn-muted-hover: hsl(0 0% 65%);
    --aure-btn-ghost-hover: hsl(0 0% 70%);

    --aure-badge-mix: 14%;
    --aure-badge-text-base: #000000;
    --aure-badge-text-mix: 64%;
    --aure-badge-secondary: hsl(0 0% 73%);
    --aure-badge-secondary-fg: color-mix(in srgb, var(--foreground) 80%, var(--card));
    --aure-badge-ghost: var(--muted);
    --aure-badge-ghost-fg: color-mix(in srgb, var(--foreground) 82%, var(--card));
    --aure-badge-dot-muted: var(--muted-foreground);

    --aure-progress-fill: color-mix(in srgb, var(--primary) 55%, var(--card));
    --aure-circular-track: color-mix(in srgb, var(--secondary-foreground) 26%, var(--card));
    --aure-modal-backdrop: rgba(0, 0, 0, 0.45);
    --aure-modal-backdrop-filter: none;

    --aure-button-radius: 9999px;
    --aure-button-height-xs: 1.5rem;
    --aure-button-height-sm: 2rem;
    --aure-button-height-md: 2.5rem;
    --aure-button-height-lg: 3rem;
    --aure-button-block-padding-xs: 2px;
    --aure-button-block-padding: 4px;
    --aure-button-gap-xs: 0.25rem;
    --aure-button-gap-sm: 0.375rem;
    --aure-button-gap-md: 0.5rem;
    --aure-button-gap-lg: 0.625rem;
    --aure-button-edge-xs: 0.625rem;
    --aure-button-edge-sm: 0.875rem;
    --aure-button-edge-md: 1.25rem;
    --aure-button-edge-lg: 1.75rem;
    --aure-button-icon-edge-xs: 0.375rem;
    --aure-button-icon-edge-sm: 0.625rem;
    --aure-button-icon-edge-md: 0.875rem;
    --aure-button-icon-edge-lg: 1.25rem;
    --aure-button-icon-container-xs: 1.125rem;
    --aure-button-icon-container-sm: 1.5rem;
    --aure-button-icon-container-md: 2rem;
    --aure-button-icon-container-lg: 2.5rem;
  }

  html.dark, html.dark[data-style="solid"] {
    --background: hsl(0 0% 4.5%);
    --foreground: hsl(0 0% 98%);
    --card: hsl(0 0% 11.5%);
    --card-foreground: hsl(0 0% 98%);
    --popover: hsl(0 0% 13.5%);
    --popover-foreground: hsl(0 0% 98%);
    --primary: hsl(244 90% 77%);
    --primary-foreground: hsl(0 0% 6%);
    --secondary: hsl(0 0% 16%);
    --secondary-foreground: hsl(0 0% 98%);
    --muted: hsl(0 0% 10%);
    --muted-foreground: hsl(0 0% 65%);
    --accent: hsl(0 0% 16%);
    --accent-foreground: hsl(0 0% 98%);
    --destructive: hsl(349.7 89.2% 60.2%);
    --destructive-foreground: hsl(0 0% 100%);
    --success: hsl(84 81% 44%);
    --success-foreground: hsl(0 0% 100%);
    --warning: hsl(42 91% 50%);
    --warning-foreground: hsl(0 0% 100%);
    --border: hsl(0 0% 24%);
    --input: hsl(0 0% 16%);
    --ring: var(--primary);

    --accent-cherry: hsl(0 86% 72%);
    --accent-tangerine: hsl(24 95% 65%);
    --accent-lime: hsl(84 78% 50%);
    --accent-ocean: hsl(215 94% 70%);
    --accent-orchid: hsl(315 86% 70%);
    --accent-golden: hsl(43 96% 56%);

    --glass-background: hsl(0 0% 11.5%);
    --glass-background-sm: hsl(0 0% 16%);
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-corner-tr: rgba(255, 255, 255, 0.42);
    --glass-corner-bl: rgba(255, 255, 255, 0.26);
    --glass-shadow: 0 8px 24px -4px rgba(0, 0, 0, 0.35);
    --glass-shadow-sm: 0 4px 12px -2px rgba(0, 0, 0, 0.25);

    --aure-mix-base: var(--glass-background-sm);
    --aure-ghost-mix-base: var(--card);
    --aure-inset-background: hsl(0 0% 16%);
    --aure-overlay-background: var(--popover);
    --aure-thumb-background: hsl(0 0% 19%);

    --aure-btn-primary-hover: color-mix(in srgb, var(--primary) 26%, var(--glass-background-sm));
    --aure-btn-primary-active: color-mix(in srgb, var(--primary) 26%, var(--glass-background-sm));
    --aure-btn-primary-active-hover: color-mix(in srgb, var(--primary) 38%, var(--glass-background-sm));
    --aure-btn-success-hover: color-mix(in srgb, var(--success) 26%, var(--glass-background-sm));
    --aure-btn-destructive-hover: color-mix(in srgb, var(--destructive) 26%, var(--glass-background-sm));
    --aure-btn-muted: var(--muted);
    --aure-btn-muted-hover: hsl(0 0% 20%);
    --aure-btn-ghost-hover: var(--secondary);

    --aure-badge-mix: 18%;
    --aure-badge-text-base: #ffffff;
    --aure-badge-text-mix: 75%;
    --aure-badge-secondary: var(--secondary);
    --aure-badge-secondary-fg: color-mix(in srgb, var(--foreground) 80%, var(--card));
    --aure-badge-ghost: var(--muted);
    --aure-badge-ghost-fg: color-mix(in srgb, var(--foreground) 84%, var(--card));
    --aure-badge-dot-muted: var(--muted-foreground);

    --aure-progress-fill: color-mix(in srgb, var(--primary) 65%, var(--card));
    --aure-circular-track: color-mix(in srgb, var(--secondary-foreground) 24%, var(--card));
    --aure-modal-backdrop: rgba(0, 0, 0, 0.55);
    --aure-modal-backdrop-filter: none;
  }

  *, *::before, *::after { box-sizing: border-box; }

  html {
    background: var(--background);
    color: var(--foreground);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  body {
    margin: 0;
    min-height: 100dvh;
    background: var(--background);
    color: var(--foreground);
    font-family: var(--font-sans);
    line-height: 1.7;
    overflow-x: hidden;
  }

  .glass {
    background-color: var(--glass-background);
    -webkit-backdrop-filter: var(--glass-backdrop-filter, none);
    backdrop-filter: var(--glass-backdrop-filter, none);
    box-shadow: var(--glass-shadow);
  }
  .glass:where(:not(.fixed, .absolute, .sticky)) {
    position: relative;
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
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }

  .glass-sm {
    background-color: var(--glass-background-sm);
    -webkit-backdrop-filter: var(--glass-backdrop-filter-sm, none);
    backdrop-filter: var(--glass-backdrop-filter-sm, none);
    box-shadow: var(--glass-shadow-sm);
  }
  .glass-sm:where(:not(.fixed, .absolute, .sticky)) {
    position: relative;
  }
  .glass-sm::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1px;
    background:
      radial-gradient(ellipse 70% 44% at 100% 0%, var(--glass-corner-tr) 0%, transparent 100%),
      radial-gradient(ellipse 70% 44% at 0% 100%, var(--glass-corner-bl) 0%, transparent 100%),
      var(--glass-border);
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }

  .content {
    font-size: 14px;
    line-height: 1.85;
    min-width: 0;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  @media (min-width: 640px) {
    .content { font-size: 15px; }
  }
  @media (min-width: 768px) {
    .content { font-size: 16px; }
  }
  .content > :first-child { margin-top: 0; }
  .content > :last-child { margin-bottom: 0; }
  .content img {
    max-width: 100%;
    height: auto !important;
    border-radius: 16px;
    display: block;
    margin-block: 10px;
    background-color: #ffffff;
  }
  .content a {
    color: var(--primary);
    text-underline-offset: 3px;
    word-break: break-word;
  }
  .content table {
    display: block;
    max-width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
    margin-block: 10px;
  }
  .content th, .content td {
    border: 1px solid var(--border);
    padding: 6px 10px;
  }
  .content pre, pre {
    direction: ltr;
    text-align: left;
    max-width: 100%;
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
`;

const AURE_COMMON_STYLES = `
  ${AURE_TOKENS_AND_GLASS_CSS}

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  [hidden] { display: none !important; }

  .tabular-nums { font-variant-numeric: tabular-nums; }
  .text-nowrap { white-space: nowrap; }
  .text-muted { color: var(--muted-foreground); }
  .text-primary { color: var(--primary); }
  .text-success { color: var(--success); }
  .text-destructive { color: var(--destructive); }
  .text-warning { color: var(--warning); }

  /* Aure Typography */
  .aure-typography {
    font-size: var(--size-base, 14px);
    line-height: 1.65;
    margin: 0;
  }
  @media (min-width: 640px) {
    .aure-typography { font-size: var(--size-sm, var(--size-base, 14px)); }
  }
  @media (min-width: 768px) {
    .aure-typography { font-size: var(--size-md, var(--size-sm, var(--size-base, 14px))); }
  }
  @media (min-width: 1024px) {
    .aure-typography { font-size: var(--size-lg, var(--size-md, var(--size-sm, var(--size-base, 14px)))); }
  }
  .aure-typography--xxs { --size-base: 10px; --size-sm: 11px; --size-md: 12px; }
  .aure-typography--xs { --size-base: 11px; --size-sm: 12px; --size-md: 14px; }
  .aure-typography--sm { --size-base: 12px; --size-sm: 14px; --size-md: 15px; --size-lg: 16px; }
  .aure-typography--md { --size-base: 13px; --size-sm: 15px; --size-md: 17px; --size-lg: 18px; }
  .aure-typography--lg { --size-base: 16px; --size-sm: 18px; --size-md: 21px; --size-lg: 24px; }
  .aure-typography--11 { --size-base: 11px; line-height: 1; }
  .aure-typography--12 { --size-base: 12px; line-height: 1; }
  .aure-typography--13 { --size-base: 13px; line-height: 1; }
  .aure-typography--normal { font-weight: 400; }
  .aure-typography--medium { font-weight: 500; }
  .aure-typography--semibold { font-weight: 600; }
  .aure-typography--bold { font-weight: 700; }
  .aure-truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Aure Button */
  .aure-button {
    --button-height: var(--aure-button-height-sm);
    --button-block-padding: var(--aure-button-block-padding);
    --button-gap: var(--aure-button-gap-sm);
    --edge: var(--aure-button-edge-sm);
    --edge-icon: var(--aure-button-icon-edge-sm);
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--button-gap);
    min-height: var(--button-height);
    padding-block: var(--button-block-padding);
    padding-inline: 0;
    border: 0;
    border-radius: var(--aure-button-radius);
    font-family: inherit;
    font-weight: 500;
    color: var(--foreground);
    text-decoration: none;
    cursor: pointer;
    user-select: none;
    flex-shrink: 0;
    transition: background-color 0.2s, box-shadow 0.2s, transform 0.2s, opacity 0.2s;
  }
  .aure-button:not(.aure-button--icon) > :first-child { margin-inline-start: var(--edge); }
  .aure-button:not(.aure-button--icon) > :last-child { margin-inline-end: var(--edge); }
  .aure-button:not(.aure-button--icon) > .aure-button__icon:first-child { margin-inline-start: var(--edge-icon); }
  .aure-button:not(.aure-button--icon) > .aure-button__icon:last-child { margin-inline-end: var(--edge-icon); }
  .aure-button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 60%, transparent), var(--glass-shadow-sm);
  }
  .aure-button:active { transform: scale(0.97); opacity: 0.85; }
  .aure-button__label { display: inline-flex; align-items: center; min-width: 0; }
  .aure-button__icon { display: inline-grid; place-items: center; flex: 0 0 auto; }
  .aure-button__icon svg { width: 1rem; height: 1rem; }

  .aure-button--xs {
    --button-height: var(--aure-button-height-xs);
    --button-block-padding: var(--aure-button-block-padding-xs);
    --button-gap: var(--aure-button-gap-xs);
    --edge: var(--aure-button-edge-xs);
    --edge-icon: var(--aure-button-icon-edge-xs);
  }
  .aure-button--xs .aure-button__icon svg { width: 0.85rem; height: 0.85rem; }
  .aure-button--sm {
    --button-height: var(--aure-button-height-sm);
    --button-gap: var(--aure-button-gap-sm);
    --edge: var(--aure-button-edge-sm);
    --edge-icon: var(--aure-button-icon-edge-sm);
  }
  .aure-button--md {
    --button-height: var(--aure-button-height-md);
    --button-gap: var(--aure-button-gap-md);
    --edge: var(--aure-button-edge-md);
    --edge-icon: var(--aure-button-icon-edge-md);
  }
  .aure-button--md .aure-button__icon svg { width: 1.15rem; height: 1.15rem; }
  .aure-button--icon {
    display: inline-grid;
    place-items: center;
    padding: 0;
    width: var(--button-height);
    height: var(--button-height);
    aspect-ratio: 1 / 1;
  }
  .aure-button--icon svg { width: 1.25rem; height: 1.25rem; }
  .aure-button--primary { background-color: var(--glass-background-sm); }
  .aure-button--primary:hover { background-color: var(--aure-btn-primary-hover); }
  .aure-button--primary-active { background-color: var(--aure-btn-primary-active); }
  .aure-button--primary-active:hover { background-color: var(--aure-btn-primary-active-hover); }
  .aure-button--muted { background-color: var(--aure-btn-muted); }
  .aure-button--muted:hover { background-color: var(--aure-btn-muted-hover); }
  .aure-button--destructive {
    background-color: color-mix(in srgb, var(--destructive) 18%, var(--glass-background-sm));
    color: var(--destructive);
  }
  .aure-button--destructive:hover { background-color: var(--aure-btn-destructive-hover); }
  .aure-button--ghost { background-color: transparent; box-shadow: none; }
  .aure-button--ghost:hover { background-color: var(--aure-btn-ghost-hover); }
  .aure-button--flex-1 { flex: 1 1 0%; min-width: 0; }

  /* Aure Badge */
  .aure-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    user-select: none;
    flex-shrink: 0;
    transition: color 0.15s, background-color 0.15s;
  }
  .aure-badge--sm { height: 20px; padding-inline: 8px; gap: 4px; }
  .aure-badge--md { height: 24px; padding-inline: 10px; gap: 6px; }
  .aure-badge--lg { height: 28px; padding-inline: 12px; gap: 6px; }
  .aure-badge__dot { width: 6px; height: 6px; border-radius: 9999px; flex-shrink: 0; }
  .aure-badge--default {
    --aure-badge-color: var(--primary);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--default .aure-badge__dot { background: var(--primary); }
  .aure-badge--golden {
    --aure-badge-color: var(--accent-golden);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--golden .aure-badge__dot { background: var(--accent-golden); }
  .aure-badge--ocean {
    --aure-badge-color: var(--accent-ocean);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--ocean .aure-badge__dot { background: var(--accent-ocean); }
  .aure-badge--tangerine {
    --aure-badge-color: var(--accent-tangerine);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--tangerine .aure-badge__dot { background: var(--accent-tangerine); }
  .aure-badge--cherry {
    --aure-badge-color: var(--accent-cherry);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--cherry .aure-badge__dot { background: var(--accent-cherry); }
  .aure-badge--orchid {
    --aure-badge-color: var(--accent-orchid);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--orchid .aure-badge__dot { background: var(--accent-orchid); }
  .aure-badge--lime {
    --aure-badge-color: var(--accent-lime);
    background-color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--aure-badge-color) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--lime .aure-badge__dot { background: var(--accent-lime); }
  .aure-badge--secondary {
    background-color: var(--aure-badge-secondary);
    color: var(--aure-badge-secondary-fg);
  }
  .aure-badge--secondary .aure-badge__dot { background: var(--aure-badge-dot-muted); }
  .aure-badge--ghost {
    background-color: var(--aure-badge-ghost);
    color: var(--aure-badge-ghost-fg);
    box-shadow: none;
  }
  .aure-badge--ghost::before { display: none; }
  .aure-badge--ghost .aure-badge__dot { background: var(--aure-badge-dot-muted); }
  .aure-badge--success {
    background-color: color-mix(in srgb, var(--success) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--success) 52%, black);
  }
  html.dark .aure-badge--success {
    color: color-mix(in srgb, var(--success) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--success .aure-badge__dot { background: var(--success); }
  .aure-badge--destructive {
    background-color: color-mix(in srgb, var(--destructive) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--destructive) 56%, black);
  }
  html.dark .aure-badge--destructive {
    color: color-mix(in srgb, var(--destructive) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--destructive .aure-badge__dot { background: var(--destructive); }
  .aure-badge--warning {
    background-color: color-mix(in srgb, var(--warning) var(--aure-badge-mix), var(--aure-mix-base));
    color: color-mix(in srgb, var(--warning) 50%, black);
  }
  html.dark .aure-badge--warning {
    color: color-mix(in srgb, var(--warning) var(--aure-badge-text-mix), var(--aure-badge-text-base));
  }
  .aure-badge--warning .aure-badge__dot { background: var(--warning); }

  /* Layout Shell (StatusHeader + Main + Cards + Attachments + Result) */
  .aure-container {
    width: 100%;
    max-width: 880px;
    margin: 0 auto;
  }
  .aure-fixed-header {
    position: fixed;
    inset-inline: 0;
    top: 0;
    z-index: 20;
    padding: 12px 12px 10px;
    background: linear-gradient(to bottom, var(--background) 62%, transparent);
    pointer-events: none;
  }
  .aure-fixed-header > .aure-container { pointer-events: auto; }
  .aure-header-bar {
    border-radius: 24px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .aure-header-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
  }
  .aure-header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .aure-label-desktop { display: none; }
  .aure-label-mobile { display: inline; }
  @media (min-width: 640px) {
    .aure-fixed-header { padding: 14px 20px 12px; }
    .aure-header-bar { padding: 12px 16px; }
    .aure-label-desktop { display: inline; }
    .aure-label-mobile { display: none; }
  }

  .aure-main {
    padding: 88px 12px 160px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  @media (min-width: 640px) {
    .aure-main {
      padding-inline: 20px;
      gap: 16px;
    }
  }
  .aure-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  @media (min-width: 640px) {
    .aure-stack { gap: 16px; }
  }

  .aure-card {
    border-radius: 24px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
    scroll-margin-top: 96px;
    scroll-margin-bottom: 140px;
  }
  @media (min-width: 640px) {
    .aure-card {
      padding: 20px 22px;
      gap: 16px;
    }
  }
  .aure-inset {
    border-radius: 16px;
    padding: 12px 14px;
    min-width: 0;
  }
  .aure-summary-rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .aure-summary-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .aure-breadcrumb {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .aure-info-row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .aure-info-row svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    margin-top: 3px;
    color: var(--primary);
  }
  .aure-exam-link-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .aure-exam-link-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .aure-exam-link-label svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    color: var(--primary);
  }

  /* Attachments */
  .aure-attachments {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .aure-attachment-item {
    border-radius: 16px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .aure-audio-player {
    width: 100%;
    max-width: 100%;
    height: 40px;
    display: block;
  }

  /* Aure Result Card */
  .aure-result {
    display: none;
    border-radius: 24px;
    padding: 22px 16px;
    text-align: center;
    scroll-margin-top: 96px;
    scroll-margin-bottom: 140px;
  }
  @media (min-width: 768px) {
    .aure-result { padding: 28px 24px; }
  }
  .aure-result.is-visible {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  .aure-result__icon {
    width: 48px;
    height: 48px;
    border-radius: 9999px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .aure-result__icon svg { width: 24px; height: 24px; }
  .aure-result__icon--default {
    background: var(--aure-inset-background);
    color: var(--primary);
  }
  .aure-result__icon--success {
    background: color-mix(in srgb, var(--success) 16%, transparent);
    color: var(--success);
  }
  .aure-result__icon--warning {
    background: color-mix(in srgb, var(--warning) 16%, transparent);
    color: var(--warning);
  }
  .aure-result__icon--error {
    background: color-mix(in srgb, var(--destructive) 16%, transparent);
    color: var(--destructive);
  }
  .aure-result-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
  }

  @media (max-height: 520px) {
    .aure-fixed-header { position: static; padding-inline: 12px; }
    .aure-main { padding-top: 8px !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    .aure-button { transition: none; }
  }
`;

const AURE_LESSON_STYLES = `
  ${AURE_COMMON_STYLES}
  .aure-main { padding-bottom: 40px; }
`;

const AURE_QUIZ_STYLES = `
  ${AURE_COMMON_STYLES}

  .aure-circular-wrap {
    position: relative;
    width: 104px;
    height: 104px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .aure-circular-svg { transform: rotate(-90deg); overflow: visible; }
  .aure-circular-center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }
  .aure-stats-grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  @media (min-width: 640px) {
    .aure-stats-grid {
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 10px;
    }
  }
  .aure-stat-cell {
    border-radius: 16px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  /* Question Cards & Aure Choice / Checkbox / TextInput / TextArea */
  .aure-question-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .aure-question-tags {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .aure-question-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .aure-copy-q-btn.is-copied {
    background-color: color-mix(in srgb, var(--success) 18%, var(--glass-background-sm));
    color: var(--success);
  }
  .q-status { display: none; }
  .q-status.is-visible { display: inline-flex; }

  .aure-choices {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .aure-choice {
    border-radius: 16px;
    padding: 12px 14px;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    cursor: pointer;
    min-width: 0;
    transition: background-color 0.16s, box-shadow 0.16s, transform 0.16s;
  }
  .aure-choice:hover:not(.is-correct):not(.is-wrong):not(.is-locked) { background-color: var(--aure-btn-primary-hover); }
  .aure-choice:active:not(.is-locked) { transform: scale(0.995); }
  .aure-choice.is-locked { cursor: default; }
  .aure-choice.is-selected {
    background-color: var(--aure-btn-primary-active);
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--primary) 65%, transparent), var(--glass-shadow-sm);
  }
  .aure-choice.is-correct {
    background-color: color-mix(in srgb, var(--success) 16%, var(--aure-mix-base));
    box-shadow: 0 0 0 1.5px var(--success), var(--glass-shadow-sm);
  }
  .aure-choice.is-wrong {
    background-color: color-mix(in srgb, var(--destructive) 16%, var(--aure-mix-base));
    box-shadow: 0 0 0 1.5px var(--destructive), var(--glass-shadow-sm);
  }

  @keyframes aure-checkbox-slide-in {
    from { transform: translateY(-16px); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
  }
  .aure-choice-control {
    width: 30px;
    height: 30px;
    border-radius: 9999px;
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    margin-top: 1px;
    overflow: hidden;
  }
  .aure-choice-control--checkbox { border-radius: 10px; }
  .aure-choice-control svg {
    width: 18px;
    height: 18px;
    animation: aure-checkbox-slide-in 0.14s linear forwards;
  }
  .aure-radio-dot {
    width: 10px;
    height: 10px;
    border-radius: 9999px;
    background: var(--primary);
    animation: aure-checkbox-slide-in 0.14s linear forwards;
  }
  .aure-choice-content {
    flex: 1 1 0%;
    min-width: 0;
    padding-top: 2px;
  }
  .aure-choice-content > p:first-child { margin-top: 0; }
  .aure-choice-content > p:last-child { margin-bottom: 0; }

  /* Aure TextInput & TextArea */
  .aure-blanks {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .aure-text-input-wrap {
    border-radius: 24px;
    overflow: hidden;
    transition: box-shadow 0.16s;
  }
  .aure-text-input-wrap:focus-within {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 60%, transparent), var(--glass-shadow-sm);
  }
  .aure-text-input {
    width: 100%;
    border: 0;
    background: transparent;
    padding: 10px 16px;
    color: var(--foreground);
    font-family: inherit;
    font-size: 13px;
    line-height: 1.6;
    outline: none;
  }
  @media (min-width: 640px) {
    .aure-text-input { font-size: 14px; padding: 11px 16px; }
  }
  @media (min-width: 1024px) {
    .aure-text-input { font-size: 15px; }
  }
  .aure-text-input::placeholder, .aure-textarea::placeholder {
    color: var(--muted-foreground);
  }
  .aure-text-input:disabled, .aure-textarea:disabled {
    opacity: 0.78;
    cursor: default;
  }
  .aure-textarea-wrap {
    border-radius: 24px;
    background-color: var(--aure-inset-background);
    overflow: hidden;
    transition: box-shadow 0.16s;
  }
  .aure-textarea-wrap:focus-within {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 60%, transparent), var(--glass-shadow);
  }
  .aure-textarea {
    display: block;
    width: 100%;
    border: 0;
    background: transparent;
    border-radius: 24px;
    padding: 12px 16px;
    color: var(--foreground);
    font-family: inherit;
    font-size: 13px;
    line-height: 1.7;
    resize: vertical;
    min-height: 82px;
    outline: none;
  }
  @media (min-width: 640px) {
    .aure-textarea { font-size: 14px; }
  }
  @media (min-width: 1024px) {
    .aure-textarea { font-size: 15px; }
  }

  .aure-expected-answer,
  .aure-explanation {
    display: none;
    border-radius: 16px;
    padding: 12px 14px;
  }
  .aure-expected-answer.is-visible,
  .aure-explanation.is-visible { display: block; }
  .aure-expected-answer {
    background-color: color-mix(in srgb, var(--success) 14%, var(--aure-mix-base));
  }
  .aure-explanation {
    background-color: color-mix(in srgb, var(--primary) 12%, var(--aure-mix-base));
  }
  .aure-feedback-heading {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 6px;
  }
  .aure-feedback-heading svg { width: 16px; height: 16px; flex-shrink: 0; }

  /* Fixed Bottom Bar (QueueFooter pattern + Aure ProgressBar) */
  .aure-fixed-footer {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    z-index: 20;
    padding: 10px 12px 12px;
    background: linear-gradient(to top, var(--background) 65%, transparent);
    pointer-events: none;
  }
  .aure-fixed-footer > .aure-container { pointer-events: auto; }
  @media (min-width: 640px) {
    .aure-fixed-footer { padding: 10px 20px 14px; }
  }
  .aure-footer-bar {
    border-radius: 24px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  @media (min-width: 640px) {
    .aure-footer-bar { padding: 14px 18px; gap: 12px; }
  }
  .aure-progress-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .aure-progress-meta-end {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .aure-footer-timer {
    display: none;
  }
  .aure-footer-timer.is-visible {
    display: inline-flex;
  }
  .aure-footer-timer__icon {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }
  .aure-footer-timer__icon svg {
    width: 13px;
    height: 13px;
  }

  /* Aure ProgressBar (size="md") */
  .aure-progress {
    position: relative;
    width: 100%;
    height: 2rem;
    display: flex;
    align-items: center;
  }
  .aure-progress__track {
    position: absolute !important;
    inset-inline: 0;
    height: 1rem;
    border-radius: 24px;
    background-color: var(--aure-inset-background);
    overflow: hidden;
  }
  .aure-progress__fill {
    position: absolute;
    inset-block: 0;
    left: 0;
    width: 0%;
    border-radius: 9999px;
    background: var(--aure-progress-fill);
    transition: width 0.35s ease-out;
  }
  .aure-progress__thumb-pos {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    pointer-events: none;
    z-index: 2;
    left: clamp(1.5rem, var(--pct, 0%), calc(100% - 1.5rem));
    transition: left 0.35s ease-out;
  }
  .aure-progress__thumb {
    width: 3rem;
    height: 2rem;
    border-radius: 9999px;
    background-color: var(--aure-thumb-background);
    display: flex;
    align-items: center;
    justify-content: center;
    transform: translateX(-50%);
  }

  .aure-footer-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .aure-footer-actions > .aure-button {
    flex: 1 1 auto;
    min-width: max-content;
  }
  @media (min-width: 640px) {
    .aure-footer-actions { flex-wrap: nowrap; }
    .aure-footer-actions > .aure-button:not(.aure-button--flex-1) {
      flex: 0 0 auto;
    }
    .aure-footer-actions > .aure-button--flex-1 {
      flex: 1 1 0%;
    }
  }

  /* Aure Modal Dialog (Dialog + ModalWrapper pattern) */
  .aure-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: none;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: var(--aure-modal-backdrop);
    -webkit-backdrop-filter: var(--aure-modal-backdrop-filter);
    backdrop-filter: var(--aure-modal-backdrop-filter);
  }
  .aure-modal-backdrop.is-open {
    display: flex;
  }
  .aure-modal-panel {
    width: 100%;
    max-width: 420px;
    max-height: 85vh;
    overflow-y: auto;
    border-radius: 24px;
    padding: 20px;
    background-color: var(--aure-overlay-background) !important;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
  }
  @media (min-width: 768px) {
    .aure-modal-panel { padding: 24px; }
  }
  .aure-modal-actions {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 4px;
  }
  .aure-modal-actions > .aure-button {
    flex: 1 1 auto;
    min-width: max-content;
  }

  @media (max-height: 520px) {
    .aure-fixed-footer { position: static; padding-inline: 12px; }
    .aure-main { padding-bottom: 16px !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    .aure-choice-control svg,
    .aure-radio-dot { animation: none; }
    .aure-choice,
    .aure-progress__fill,
    .aure-progress__thumb-pos { transition: none; }
  }
`;

const ICON_EXTERNAL_LINK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`;
const ICON_SUN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
const ICON_MOON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const ICON_X = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
const ICON_CHECK_CIRCLE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`;
const ICON_ROTATE_CCW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`;
const ICON_DOWNLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`;
const ICON_INFO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;
const ICON_CLOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
const ICON_BOOK_OPEN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>`;
const ICON_LIGHTBULB = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`;
const ICON_GLOBE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`;
const ICON_BELL_RING = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/></svg>`;
const ICON_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>`;
const ICON_ALERT_TRIANGLE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`;

function renderSystemThemeScript(theme?: ThemeMode): string {
  if (theme !== 'system') return '';
  return `<script>
    (function () {
      var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', dark);
    })();
  </script>`;
}

function resolveUnitPageUrl({
  explicitUrl,
  courseSlug,
  unitId,
  details,
}: {
  explicitUrl?: string | null;
  courseSlug?: string | null;
  unitId?: number;
  details: UnitDetailsResponse | null;
}): string | null {
  if (typeof explicitUrl === 'string' && explicitUrl.trim()) {
    return toAbsoluteMaktabUrl(explicitUrl);
  }
  return buildMaktabUnitUrl(courseSlug, unitId ?? details?.id);
}

function renderAureBadge({
  variant,
  label,
}: {
  variant: string;
  label: string;
}): string {
  return `<span class="glass-sm aure-badge aure-badge--md aure-badge--${escapeHtml(variant)}">
    <span class="aure-badge__dot"></span>
    <span class="aure-typography aure-typography--12 aure-typography--medium">${escapeHtml(label)}</span>
  </span>`;
}

function renderFixedHeader({
  headerId,
  badgeVariant,
  badgeLabel,
  unitTitle,
  unitUrl,
  unitLinkDesktopLabel,
  unitLinkTitle,
}: {
  headerId: string;
  badgeVariant: string;
  badgeLabel: string;
  unitTitle: string;
  unitUrl: string | null;
  unitLinkDesktopLabel: string;
  unitLinkTitle: string;
}): string {
  const headerLinkButton = unitUrl
    ? `<a href="${escapeHtml(unitUrl)}" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--sm aure-button--primary-active glass-sm" title="${escapeHtml(unitLinkTitle)}">
        <span class="aure-button__label">
          <span class="aure-typography aure-typography--xs aure-typography--medium aure-label-desktop">${escapeHtml(unitLinkDesktopLabel)}</span>
          <span class="aure-typography aure-typography--xs aure-typography--medium aure-label-mobile">سایت</span>
        </span>
        <span class="aure-button__icon">${ICON_EXTERNAL_LINK}</span>
      </a>`
    : '';

  return `<header id="${escapeHtml(headerId)}" class="aure-fixed-header">
    <div class="aure-container">
      <div class="glass aure-header-bar">
        <div class="aure-header-title-wrap">
          ${renderAureBadge({ variant: badgeVariant, label: badgeLabel })}
          <span class="aure-typography aure-typography--md aure-typography--bold aure-truncate" dir="auto">${escapeHtml(unitTitle)}</span>
        </div>
        <div class="aure-header-actions">
          ${headerLinkButton}
          <button type="button" id="theme-toggle-btn" class="aure-button aure-button--icon aure-button--md aure-button--ghost" aria-label="تغییر تم" title="تغییر تم">
            ${ICON_SUN}
          </button>
        </div>
      </div>
    </div>
  </header>`;
}

function renderUnitLinkBar({
  unitUrl,
  description,
  buttonLabel,
}: {
  unitUrl: string | null;
  description: string;
  buttonLabel: string;
}): string {
  if (!unitUrl) return '';
  return `<div class="glass-sm aure-inset aure-exam-link-bar">
    <div class="aure-exam-link-label">
      ${ICON_GLOBE}
      <span class="aure-typography aure-typography--sm aure-typography--medium">${escapeHtml(description)}</span>
    </div>
    <a href="${escapeHtml(unitUrl)}" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--sm aure-button--primary glass-sm">
      <span class="aure-button__label">
        <span class="aure-typography aure-typography--xs aure-typography--medium text-nowrap">${escapeHtml(buttonLabel)}</span>
      </span>
      <span class="aure-button__icon">${ICON_EXTERNAL_LINK}</span>
    </a>
  </div>`;
}

function renderAttachmentsSection(resources: UnitResource[], heading: string): string {
  if (resources.length === 0) return '';
  return `<section class="glass aure-card">
    <h2 class="aure-typography aure-typography--md aure-typography--semibold">${escapeHtml(heading)}</h2>
    <ul class="aure-attachments">
      ${resources
        .map((r, idx) => {
          const title = escapeHtml(r.display_title || r.title || `فایل ${toPersianDigits(idx + 1)}`);
          const ext = r.file_extension ? ` (.${escapeHtml(r.file_extension)})` : '';
          const size =
            r.size_mb && r.size_mb > 0
              ? ` — ${toPersianDigits(r.size_mb.toFixed(1))} مگابایت`
              : '';
          return `<li class="glass-sm aure-attachment-item">
            <span class="aure-typography aure-typography--sm aure-typography--medium">${title}${ext}${size}</span>
            <a href="${escapeHtml(r.download_url ?? '#')}" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--sm aure-button--primary glass-sm">
              <span class="aure-button__icon">${ICON_DOWNLOAD}</span>
              <span class="aure-button__label">
                <span class="aure-typography aure-typography--xs aure-typography--medium text-nowrap">دانلود فایل</span>
              </span>
            </a>
          </li>`;
        })
        .join('\n')}
    </ul>
  </section>`;
}

function renderLessonBootScript(): string {
  return `(function () {
    const ICON_SUN = ${JSON.stringify(ICON_SUN)};
    const ICON_MOON = ${JSON.stringify(ICON_MOON)};
    const themeBtn = document.getElementById('theme-toggle-btn');
    function syncThemeBtn() {
      if (!themeBtn) return;
      const isDark = document.documentElement.classList.contains('dark');
      themeBtn.innerHTML = isDark ? ICON_SUN : ICON_MOON;
      const label = isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک';
      themeBtn.setAttribute('aria-label', label);
      themeBtn.setAttribute('title', label);
    }
    syncThemeBtn();
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        document.documentElement.classList.toggle('dark');
        syncThemeBtn();
      });
    }

    const headerEl = document.getElementById('lesson-header');
    const mainEl = document.getElementById('lesson-main');
    function updateLayoutOffsets() {
      if (!mainEl) return;
      const top = headerEl ? headerEl.offsetHeight + 10 : 16;
      mainEl.style.paddingTop = top + 'px';
    }
    updateLayoutOffsets();
    window.addEventListener('resize', updateLayoutOffsets);
    if (typeof ResizeObserver === 'function' && headerEl) {
      new ResizeObserver(updateLayoutOffsets).observe(headerEl);
    }
  })();`;
}

export interface LessonHtmlParams {
  courseTitle: string;
  chapterTitle: string;
  unitTitle: string;
  unitType: number;
  unitId?: number;
  courseSlug?: string | null;
  unitUrl?: string | null;
  details: UnitDetailsResponse | null;
  resources?: UnitResource[];
  inlineImages?: Record<string, string>;
  fontFaceCss?: string;
  theme?: ThemeMode;
}

/** Generates a standalone HTML document for TextContent, Project, or OnlineProject units using the @aure/ui design system. */
export function generateLessonHtml({
  courseTitle,
  chapterTitle,
  unitTitle,
  unitType,
  unitId,
  courseSlug,
  unitUrl,
  details,
  resources = [],
  inlineImages,
  fontFaceCss = '',
  theme = 'dark',
}: LessonHtmlParams): string {
  const meta = getUnitTypeMeta(unitType);
  const descriptionHtml = sanitizeRichHtml(details?.description, inlineImages);
  const safeResources = Array.isArray(resources) ? resources : [];
  const downloadableResources = safeResources.filter(
    (r) => r && r.download_url && r.is_downloadable !== false,
  );
  const resolvedUnitUrl = resolveUnitPageUrl({ explicitUrl: unitUrl, courseSlug, unitId, details });
  const isProjectLike = meta.kind === 'project';
  const maxAttempts = details?.project?.max_submission_attempts;
  const remainingAttempts = details?.project?.remaining_submission_attempts;

  const summaryRows: Array<{ label: string; value: string }> = [];
  if (isProjectLike && typeof maxAttempts === 'number' && maxAttempts > 0) {
    summaryRows.push({
      label: 'حداکثر دفعات مجاز ارسال',
      value: `${toPersianDigits(maxAttempts)} بار`,
    });
  }
  if (isProjectLike && typeof remainingAttempts === 'number' && remainingAttempts >= 0) {
    summaryRows.push({
      label: 'دفعات باقی‌مانده ارسال',
      value: `${toPersianDigits(remainingAttempts)} بار`,
    });
  }
  if (downloadableResources.length > 0) {
    summaryRows.push({
      label: 'فایل‌های ضمیمه',
      value: `${toPersianDigits(downloadableResources.length)} فایل`,
    });
  }

  const summaryRowsHtml =
    summaryRows.length > 0
      ? `<div class="aure-summary-rows">
          ${summaryRows
            .map(
              (row) => `<div class="aure-summary-row">
                <span class="aure-typography aure-typography--sm text-muted">${escapeHtml(row.label)}</span>
                <span class="aure-typography aure-typography--sm aure-typography--medium tabular-nums">${escapeHtml(row.value)}</span>
              </div>`,
            )
            .join('\n')}
        </div>`
      : '';

  const unitLinkBar = renderUnitLinkBar({
    unitUrl: resolvedUnitUrl,
    description: isProjectLike
      ? 'انجام و ارسال تمرین در سایت مکتب‌خونه'
      : 'مشاهده و مطالعه این بخش در سایت مکتب‌خونه',
    buttonLabel: isProjectLike ? 'باز کردن صفحه تمرین' : 'باز کردن در سایت',
  });

  let contentSection = '';
  if (descriptionHtml) {
    contentSection = `<section class="glass aure-card">
      <div class="content" dir="auto">${descriptionHtml}</div>
    </section>`;
  } else if (downloadableResources.length === 0) {
    contentSection = `<section class="glass aure-result is-visible">
      <div class="aure-result__icon aure-result__icon--default">${ICON_BOOK_OPEN}</div>
      <div style="display:flex;flex-direction:column;gap:4px;max-width:460px;">
        <h2 class="aure-typography aure-typography--lg aure-typography--semibold">توضیح متنی برای این بخش ثبت نشده است</h2>
        <p class="aure-typography aure-typography--sm text-muted">
          ${
            resolvedUnitUrl
              ? 'در حال حاضر توضیح متنی یا فایلی برای نمایش آفلاین وجود ندارد. می‌توانید این بخش را در سایت مکتب‌خونه مشاهده کنید.'
              : 'محتوای متنی یا فایل ضمیمه‌ای برای این بخش ثبت نشده است.'
          }
        </p>
      </div>
      ${
        resolvedUnitUrl
          ? `<div class="aure-result-actions">
              <a href="${escapeHtml(resolvedUnitUrl)}" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--md aure-button--primary-active glass-sm">
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">مشاهده در مکتب‌خونه</span>
                </span>
                <span class="aure-button__icon">${ICON_EXTERNAL_LINK}</span>
              </a>
            </div>`
          : ''
      }
    </section>`;
  }

  const attachmentsSection = renderAttachmentsSection(
    downloadableResources,
    isProjectLike ? 'فایل‌های ضمیمه تمرین' : 'فایل‌های ضمیمه',
  );

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" data-style="solid" data-accent="default" class="${resolveInitialDarkClass(theme)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(unitTitle)} — ${escapeHtml(courseTitle)}</title>
  ${renderSystemThemeScript(theme)}
  <style>${fontFaceCss}\n${AURE_LESSON_STYLES}</style>
</head>
<body>
  ${renderFixedHeader({
    headerId: 'lesson-header',
    badgeVariant: meta.badgeVariant,
    badgeLabel: meta.label,
    unitTitle,
    unitUrl: resolvedUnitUrl,
    unitLinkDesktopLabel: 'مشاهده در مکتب‌خونه',
    unitLinkTitle: 'مشاهده این بخش در سایت مکتب‌خونه',
  })}

  <main id="lesson-main" class="aure-main">
    <div class="aure-container aure-stack">
      <section class="glass aure-card">
        <div class="aure-breadcrumb">
          ${renderAureBadge({ variant: meta.badgeVariant, label: meta.label })}
          <span class="aure-typography aure-typography--sm text-muted" dir="auto">${escapeHtml(courseTitle)} / ${escapeHtml(chapterTitle)}</span>
        </div>

        <h1 class="aure-typography aure-typography--lg aure-typography--bold" dir="auto">${escapeHtml(unitTitle)}</h1>

        ${summaryRowsHtml}

        ${
          !descriptionHtml && downloadableResources.length > 0
            ? `<div class="glass-sm aure-inset aure-info-row">
                ${ICON_INFO}
                <p class="aure-typography aure-typography--sm text-muted">توضیح متنی برای این بخش ثبت نشده است؛ فایل‌های ضمیمه را در بخش زیر دریافت کنید.</p>
              </div>`
            : ''
        }

        ${unitLinkBar}
      </section>

      ${contentSection}

      ${attachmentsSection}
    </div>
  </main>
  <script>${renderLessonBootScript()}</script>
</body>
</html>
`;
}

export interface QuizHtmlParams {
  courseTitle: string;
  chapterTitle: string;
  unitTitle: string;
  unitId?: number;
  courseSlug?: string | null;
  examUrl?: string | null;
  details: UnitDetailsResponse | null;
  questionsData: UnitQuestionsResponse | null;
  audioUrl?: string | null;
  inlineImages?: Record<string, string>;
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

function normalizeQuizQuestion(
  q: UnitQuizQuestion,
  index: number,
  inlineImages?: Record<string, string>,
): NormalizedQuizQuestion {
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
    contentHtml: sanitizeRichHtml(q.content, inlineImages),
    audioUrl: q.audio_url ?? null,
    numberOfBlanks: q.number_of_blanks ?? 1,
    choices: (Array.isArray(q.choices) ? q.choices : []).map((c) => ({
      id: String(c.id),
      contentHtml: sanitizeRichHtml(c.content, inlineImages),
    })),
    knownCorrectAnswer,
    explanationHtml: sanitizeRichHtml(q.answer?.explanation, inlineImages),
  };
}

/** Generates an interactive standalone HTML quiz test runner styled with the @aure/ui design system. */
export function generateQuizHtml({
  courseTitle,
  chapterTitle,
  unitTitle,
  unitId,
  courseSlug,
  examUrl,
  details,
  questionsData,
  audioUrl,
  inlineImages,
  fontFaceCss = '',
  theme = 'dark',
}: QuizHtmlParams): string {
  const rawQuestions = Array.isArray(questionsData?.questions) ? questionsData.questions : [];
  const questions = rawQuestions.map((q, index) => normalizeQuizQuestion(q, index, inlineImages));
  const knownKeyCount = questions.filter((q) => q.knownCorrectAnswer !== null).length;
  const hasAnyKnownKey = knownKeyCount > 0;
  const allHaveKnownKeys = questions.length > 0 && knownKeyCount === questions.length;
  const examMinutes = details?.quiz?.exam_time ? Math.round(details.quiz.exam_time / 60) : null;
  const descriptionHtml = sanitizeRichHtml(details?.description, inlineImages);
  const safeResources = Array.isArray(details?.resources) ? details.resources : [];
  const downloadableResources = safeResources.filter(
    (r) => r && r.download_url && r.is_downloadable !== false,
  );
  const resolvedExamUrl = resolveUnitPageUrl({
    explicitUrl: examUrl,
    courseSlug,
    unitId,
    details,
  });
  const quizMeta = {
    unitId: unitId ?? details?.id ?? 0,
    courseTitle,
    unitTitle,
    examUrl: resolvedExamUrl,
    examMinutes: examMinutes && examMinutes > 0 ? examMinutes : 0,
    hasAnyKnownKey,
    allHaveKnownKeys,
    knownKeyCount,
  };

  let studyGuideText = '';
  if (questions.length === 0) {
    studyGuideText =
      'سوالی برای نمایش آفلاین این آزمون وجود ندارد. می‌توانید آزمون را در سایت مکتب‌خونه بررسی یا انجام دهید.';
  } else if (allHaveKnownKeys) {
    studyGuideText =
      'پس از زدن دکمه «شروع آزمون»، سوالات نمایش داده می‌شوند و زمان‌سنج به‌صورت خودکار آغاز می‌گردد. پاسخ‌نامه برای بررسی نتیجه در دسترس است.';
  } else if (hasAnyKnownKey) {
    studyGuideText =
      'پس از زدن دکمه «شروع آزمون»، سوالات نمایش داده می‌شوند و زمان‌سنج به‌صورت خودکار آغاز می‌گردد. پاسخ‌نامه بخشی از سوالات برای بررسی در دسترس است.';
  } else {
    studyGuideText =
      'این فایل برای تمرین و مرور آفلاین سوالات آزمون آماده شده است. پس از شروع آزمون می‌توانید به سوالات پاسخ دهید و برای ثبت نمره نهایی به سایت مکتب‌خونه مراجعه کنید.';
  }

  const systemThemeScript = renderSystemThemeScript(theme);

  const summaryExamBar = renderUnitLinkBar({
    unitUrl: resolvedExamUrl,
    description: 'انجام آنلاین آزمون و ثبت نمره در سایت مکتب‌خونه',
    buttonLabel: 'باز کردن صفحه آزمون',
  });

  const attachmentsSection = renderAttachmentsSection(
    downloadableResources,
    'فایل‌های ضمیمه آزمون',
  );

  const emptyStateSection = `
    <section class="glass aure-result is-visible">
      <div class="aure-result__icon aure-result__icon--default">${ICON_BOOK_OPEN}</div>
      <div style="display:flex;flex-direction:column;gap:4px;max-width:460px;">
        <h2 class="aure-typography aure-typography--lg aure-typography--semibold">سوالی برای این آزمون ثبت نشده است</h2>
        <p class="aure-typography aure-typography--sm text-muted">
          ${
            resolvedExamUrl
              ? 'در حال حاضر سوالی برای نمایش آفلاین وجود ندارد. می‌توانید وارد صفحه آزمون در مکتب‌خونه شوید.'
              : 'در حال حاضر سوالی برای این آزمون ثبت نشده است.'
          }
        </p>
      </div>
      ${
        resolvedExamUrl
          ? `<div class="aure-result-actions">
              <a href="${escapeHtml(resolvedExamUrl)}" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--md aure-button--primary-active glass-sm">
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium">انجام آزمون در مکتب‌خونه</span>
                </span>
                <span class="aure-button__icon">${ICON_EXTERNAL_LINK}</span>
              </a>
            </div>`
          : ''
      }
    </section>
  `;

  const startScreenSection =
    questions.length > 0
      ? `<section id="start-screen" class="glass aure-result is-visible">
        <div class="aure-result__icon aure-result__icon--default">${ICON_PLAY}</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-width:480px;">
          <h2 class="aure-typography aure-typography--lg aure-typography--semibold">آماده شروع آزمون هستید؟</h2>
          <p class="aure-typography aure-typography--sm text-muted">
            ${
              examMinutes && examMinutes > 0
                ? `این آزمون شامل ${toPersianDigits(questions.length)} سوال و ${toPersianDigits(examMinutes)} دقیقه زمان است. با شروع آزمون، سوالات نمایش داده شده و شمارش معکوس به‌صورت خودکار آغاز می‌شود.`
                : `این آزمون شامل ${toPersianDigits(questions.length)} سوال بدون محدودیت زمانی است. با زدن دکمه زیر، سوالات نمایش داده می‌شوند.`
            }
          </p>
        </div>
        <div class="aure-result-actions">
          <button type="button" id="start-exam-btn" class="aure-button aure-button--md aure-button--primary-active glass-sm">
            <span class="aure-button__icon">${ICON_PLAY}</span>
            <span class="aure-button__label">
              <span class="aure-typography aure-typography--sm aure-typography--semibold text-nowrap">شروع آزمون</span>
            </span>
          </button>
        </div>
      </section>`
      : '';

  const footerSection =
    questions.length > 0
      ? `<footer id="quiz-footer" class="aure-fixed-footer" hidden>
        <div class="aure-container">
          <div class="glass aure-footer-bar">
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div class="aure-progress-meta">
                <span class="aure-typography aure-typography--xs aure-typography--medium text-muted">پیشرفت پاسخ‌گویی</span>
                <div class="aure-progress-meta-end">
                  ${
                    examMinutes && examMinutes > 0
                      ? `<span id="footer-timer" class="glass-sm aure-badge aure-badge--md aure-badge--ocean aure-footer-timer" role="timer" aria-label="زمان باقی‌مانده" title="زمان باقی‌مانده">
                          <span class="aure-footer-timer__icon">${ICON_CLOCK}</span>
                          <span id="footer-timer-label" class="aure-typography aure-typography--12 aure-typography--medium tabular-nums"></span>
                        </span>`
                      : ''
                  }
                  <span id="progress-count-label" class="aure-typography aure-typography--xs aure-typography--medium text-muted tabular-nums">
                    ${toPersianDigits(0)} از ${toPersianDigits(questions.length)} سوال
                  </span>
                </div>
              </div>
              <div dir="ltr" class="aure-progress">
                <div class="glass aure-progress__track">
                  <div id="progress-fill" class="aure-progress__fill" style="width: 0%;"></div>
                </div>
                <div id="progress-thumb-pos" class="aure-progress__thumb-pos" style="--pct: 0%;">
                  <div class="glass aure-progress__thumb">
                    <span id="progress-pct-label" class="aure-typography aure-typography--12 aure-typography--medium tabular-nums">۰٪</span>
                  </div>
                </div>
              </div>
            </div>

            <div id="footer-running-actions" class="aure-footer-actions">
              <button type="button" id="submit-btn" class="aure-button aure-button--md aure-button--primary-active aure-button--flex-1 glass-sm">
                <span class="aure-button__icon">${ICON_CHECK_CIRCLE}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">
                    ${hasAnyKnownKey ? 'ثبت نهایی و مشاهده نتیجه' : 'ثبت و پایان آزمون'}
                  </span>
                </span>
              </button>
              <button type="button" id="reset-btn" class="aure-button aure-button--md aure-button--muted">
                <span class="aure-button__icon">${ICON_ROTATE_CCW}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">بازنشانی آزمون</span>
                </span>
              </button>
            </div>

            <div id="footer-review-actions" class="aure-footer-actions" hidden>
              <button type="button" id="scroll-result-btn" class="aure-button aure-button--md aure-button--primary-active aure-button--flex-1 glass-sm">
                <span class="aure-button__icon">${ICON_CHECK_CIRCLE}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">مشاهده نتیجه در بالا</span>
                </span>
              </button>
              <button type="button" id="footer-reset-btn" class="aure-button aure-button--md aure-button--muted">
                <span class="aure-button__icon">${ICON_ROTATE_CCW}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">بازنشانی آزمون</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </footer>`
      : '';

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" data-style="solid" data-accent="default" class="${resolveInitialDarkClass(theme)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(unitTitle)} — ${escapeHtml(courseTitle)}</title>
  ${systemThemeScript}
  <style>${fontFaceCss}\n${AURE_QUIZ_STYLES}</style>
</head>
<body>
  ${renderFixedHeader({
    headerId: 'quiz-header',
    badgeVariant: 'golden',
    badgeLabel: 'آزمون',
    unitTitle,
    unitUrl: resolvedExamUrl,
    unitLinkDesktopLabel: 'انجام در مکتب‌خونه',
    unitLinkTitle: 'انجام آزمون در سایت مکتب‌خونه',
  })}

  <main id="quiz-main" class="aure-main">
    <div class="aure-container aure-stack">
      <section class="glass aure-card">
        <div class="aure-breadcrumb">
          ${renderAureBadge({ variant: 'golden', label: 'آزمون' })}
          <span class="aure-typography aure-typography--sm text-muted" dir="auto">${escapeHtml(courseTitle)} / ${escapeHtml(chapterTitle)}</span>
        </div>

        <h1 class="aure-typography aure-typography--lg aure-typography--bold" dir="auto">${escapeHtml(unitTitle)}</h1>

        <div class="aure-summary-rows">
          ${
            questions.length > 0
              ? `<div class="aure-summary-row">
                  <span class="aure-typography aure-typography--sm text-muted">وضعیت آزمون</span>
                  <span id="exam-status-badge" class="glass-sm aure-badge aure-badge--md aure-badge--secondary">
                    <span class="aure-badge__dot"></span>
                    <span id="exam-status-label" class="aure-typography aure-typography--12 aure-typography--medium">شروع نشده</span>
                  </span>
                </div>`
              : ''
          }
          <div class="aure-summary-row">
            <span class="aure-typography aure-typography--sm text-muted">تعداد سوالات</span>
            <span class="aure-typography aure-typography--sm aure-typography--medium tabular-nums">${toPersianDigits(questions.length)} سوال</span>
          </div>
          ${
            questions.length > 0
              ? `<div class="aure-summary-row">
                  <span class="aure-typography aure-typography--sm text-muted">مدت زمان آزمون</span>
                  <span class="aure-typography aure-typography--sm aure-typography--medium tabular-nums">
                    ${examMinutes && examMinutes > 0 ? `${toPersianDigits(examMinutes)} دقیقه` : 'بدون محدودیت زمانی'}
                  </span>
                </div>`
              : ''
          }
          ${
            hasAnyKnownKey && !allHaveKnownKeys
              ? `<div class="aure-summary-row">
                  <span class="aure-typography aure-typography--sm text-muted">سوالات دارای پاسخ‌نامه</span>
                  <span class="aure-typography aure-typography--sm aure-typography--medium tabular-nums">${toPersianDigits(knownKeyCount)} از ${toPersianDigits(questions.length)} سوال</span>
                </div>`
              : ''
          }
        </div>

        ${
          descriptionHtml
            ? `<div class="glass-sm aure-inset content" dir="auto">${descriptionHtml}</div>`
            : ''
        }

        ${
          audioUrl
            ? `<div id="quiz-audio-box" class="glass-sm aure-inset" style="display:flex;flex-direction:column;gap:8px;"${questions.length > 0 ? ' hidden' : ''}>
                <span class="aure-typography aure-typography--xs aure-typography--medium text-muted">فایل صوتی آزمون</span>
                <audio controls src="${escapeHtml(audioUrl)}" class="aure-audio-player"></audio>
              </div>`
            : ''
        }

        <div class="glass-sm aure-inset aure-info-row">
          ${ICON_INFO}
          <p class="aure-typography aure-typography--sm text-muted">${escapeHtml(studyGuideText)}</p>
        </div>

        ${summaryExamBar}
      </section>

      ${attachmentsSection}

      ${startScreenSection}

      <section id="result-banner" class="glass aure-result"></section>

      ${
        questions.length > 0
          ? '<div id="questions-root" class="aure-stack" hidden></div>'
          : emptyStateSection
      }
    </div>
  </main>

  ${footerSection}

  ${
    questions.length > 0 && examMinutes && examMinutes > 0
      ? `<div id="timer-alert-modal" class="aure-modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="timer-alert-title" aria-describedby="timer-alert-desc" hidden>
          <div class="glass aure-modal-panel">
            <div class="aure-result__icon aure-result__icon--warning">${ICON_BELL_RING}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <h2 id="timer-alert-title" class="aure-typography aure-typography--md aure-typography--bold">زمان آزمون به پایان رسید</h2>
              <p id="timer-alert-desc" class="aure-typography aure-typography--sm text-muted">
                مهلت زمان این آزمون تمام شد و پاسخ‌های شما تا این لحظه ثبت و بررسی گردید.
              </p>
            </div>
            <div class="aure-modal-actions">
              <button type="button" id="timer-alert-view-btn" class="aure-button aure-button--md aure-button--primary-active glass-sm">
                <span class="aure-button__icon">${ICON_CHECK_CIRCLE}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--semibold text-nowrap">مشاهده نتیجه</span>
                </span>
              </button>
              <button type="button" id="timer-alert-retry-btn" class="aure-button aure-button--md aure-button--muted">
                <span class="aure-button__icon">${ICON_ROTATE_CCW}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">شروع مجدد آزمون</span>
                </span>
              </button>
            </div>
          </div>
        </div>`
      : ''
  }

  ${
    questions.length > 0
      ? `<div id="confirm-reset-modal" class="aure-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-reset-title" aria-describedby="confirm-reset-desc" hidden>
          <div class="glass aure-modal-panel">
            <div class="aure-result__icon aure-result__icon--error">${ICON_ALERT_TRIANGLE}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <h2 id="confirm-reset-title" class="aure-typography aure-typography--md aure-typography--bold">بازنشانی آزمون</h2>
              <p id="confirm-reset-desc" class="aure-typography aure-typography--sm text-muted">
                با بازنشانی آزمون، تمام پاسخ‌های فعلی پاک شده و آزمون به وضعیت اولیه بازمی‌گردد.
              </p>
            </div>
            <div class="aure-modal-actions">
              <button type="button" id="confirm-reset-ok-btn" class="aure-button aure-button--md aure-button--destructive glass-sm">
                <span class="aure-button__icon">${ICON_ROTATE_CCW}</span>
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--semibold text-nowrap">بازنشانی و پاک کردن</span>
                </span>
              </button>
              <button type="button" id="confirm-reset-cancel-btn" class="aure-button aure-button--md aure-button--muted">
                <span class="aure-button__label">
                  <span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">ادامه آزمون</span>
                </span>
              </button>
            </div>
          </div>
        </div>`
      : ''
  }

  <script id="quiz-data" type="application/json">${escapeJsonForScript(questions)}</script>
  <script id="quiz-meta" type="application/json">${escapeJsonForScript(quizMeta)}</script>
  <script>
    (function () {
      const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
      function toFaDigits(value) {
        return String(value).replace(/\\d/g, function (d) { return PERSIAN_DIGITS[Number(d)] || d; });
      }

      const ICON_SUN = ${JSON.stringify(ICON_SUN)};
      const ICON_MOON = ${JSON.stringify(ICON_MOON)};
      const ICON_CHECK = ${JSON.stringify(ICON_CHECK)};
      const ICON_X = ${JSON.stringify(ICON_X)};
      const ICON_CHECK_CIRCLE = ${JSON.stringify(ICON_CHECK_CIRCLE)};
      const ICON_LIGHTBULB = ${JSON.stringify(ICON_LIGHTBULB)};
      const ICON_EXTERNAL_LINK = ${JSON.stringify(ICON_EXTERNAL_LINK)};
      const ICON_COPY = ${JSON.stringify(ICON_COPY)};
      const ICON_PLAY = ${JSON.stringify(ICON_PLAY)};
      const ICON_ROTATE_CCW = ${JSON.stringify(ICON_ROTATE_CCW)};

      // Theme toggle button matching Aure StatusHeader / ThemeToggle
      const themeBtn = document.getElementById('theme-toggle-btn');
      function syncThemeBtn() {
        if (!themeBtn) return;
        const isDark = document.documentElement.classList.contains('dark');
        themeBtn.innerHTML = isDark ? ICON_SUN : ICON_MOON;
        const label = isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک';
        themeBtn.setAttribute('aria-label', label);
        themeBtn.setAttribute('title', label);
      }
      syncThemeBtn();
      if (themeBtn) {
        themeBtn.addEventListener('click', function () {
          document.documentElement.classList.toggle('dark');
          syncThemeBtn();
        });
      }

      // Dynamic padding matching fixed Header & Footer (same pattern as App.tsx)
      const headerEl = document.getElementById('quiz-header');
      const footerEl = document.getElementById('quiz-footer');
      const mainEl = document.getElementById('quiz-main');
      function updateLayoutOffsets() {
        if (!mainEl) return;
        const top = headerEl ? headerEl.offsetHeight + 10 : 16;
        const footerVisible = Boolean(footerEl && !footerEl.hidden && footerEl.offsetHeight > 0);
        const bottom = footerVisible ? footerEl.offsetHeight + 14 : 28;
        mainEl.style.paddingTop = top + 'px';
        mainEl.style.paddingBottom = bottom + 'px';
      }
      updateLayoutOffsets();
      window.addEventListener('resize', updateLayoutOffsets);
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(updateLayoutOffsets);
        if (headerEl) ro.observe(headerEl);
        if (footerEl) ro.observe(footerEl);
      }

      const dataEl = document.getElementById('quiz-data');
      const metaEl = document.getElementById('quiz-meta');
      const questions = JSON.parse(dataEl ? dataEl.textContent : '[]');
      const meta = JSON.parse(metaEl ? metaEl.textContent : '{}');
      const root = document.getElementById('questions-root');
      const startScreen = document.getElementById('start-screen');
      const startExamBtn = document.getElementById('start-exam-btn');
      const resultBanner = document.getElementById('result-banner');
      const examStatusBadge = document.getElementById('exam-status-badge');
      const examStatusLabel = document.getElementById('exam-status-label');
      const quizAudioBox = document.getElementById('quiz-audio-box');
      const progressFill = document.getElementById('progress-fill');
      const progressThumbPos = document.getElementById('progress-thumb-pos');
      const progressPctLabel = document.getElementById('progress-pct-label');
      const progressCountLabel = document.getElementById('progress-count-label');
      const footerRunningActions = document.getElementById('footer-running-actions');
      const footerReviewActions = document.getElementById('footer-review-actions');
      const footerTimer = document.getElementById('footer-timer');
      const footerTimerLabel = document.getElementById('footer-timer-label');
      const timerAlertModal = document.getElementById('timer-alert-modal');
      const timerAlertViewBtn = document.getElementById('timer-alert-view-btn');
      const timerAlertRetryBtn = document.getElementById('timer-alert-retry-btn');
      const confirmResetModal = document.getElementById('confirm-reset-modal');
      const confirmResetOkBtn = document.getElementById('confirm-reset-ok-btn');
      const confirmResetCancelBtn = document.getElementById('confirm-reset-cancel-btn');
      const originalDocTitle = document.title;

      if (!root || questions.length === 0) return;

      const stateStorageKey = 'mktb_quiz_state_' + (meta.unitId || location.pathname || 'quiz');
      const legacyDraftKey = 'mktb_quiz_draft_' + (meta.unitId || location.pathname || 'quiz');

      let gameState = {
        phase: 'ready',
        answers: {},
        startedAtMs: 0,
        endsAtMs: 0,
        elapsedSeconds: 0,
        timeExpired: false,
      };
      let timerId = null;
      let audioCtx = null;

      function formatClock(secs) {
        const safeSecs = Math.max(0, Math.floor(secs));
        const h = Math.floor(safeSecs / 3600);
        const m = Math.floor((safeSecs % 3600) / 60);
        const s = safeSecs % 60;
        if (h > 0) {
          return toFaDigits(
            String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'),
          );
        }
        return toFaDigits(String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'));
      }

      function unlockAlertAudio() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!audioCtx) audioCtx = new Ctx();
          if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
            const res = audioCtx.resume();
            if (res && typeof res.catch === 'function') res.catch(function () {});
          }
        } catch (e) {
          // Ignore audio setup restrictions
        }
      }

      function playAlertChime() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          const ctx = audioCtx || new Ctx();
          audioCtx = ctx;
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            const res = ctx.resume();
            if (res && typeof res.catch === 'function') res.catch(function () {});
          }
          const now = ctx.currentTime;
          [0, 0.22].forEach(function (offset, idx) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(idx === 0 ? 587.33 : 880, now + offset);
            gain.gain.setValueAtTime(0.001, now + offset);
            gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + offset);
            osc.stop(now + offset + 0.22);
          });
        } catch (e) {
          // Ignore audio playback restrictions
        }
      }

      function loadGameState() {
        try {
          const raw = localStorage.getItem(stateStorageKey);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') return null;
          const phase = parsed.phase === 'running' || parsed.phase === 'review' ? parsed.phase : 'ready';
          return {
            phase: phase,
            answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
            startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : 0,
            endsAtMs: typeof parsed.endsAtMs === 'number' ? parsed.endsAtMs : 0,
            elapsedSeconds: typeof parsed.elapsedSeconds === 'number' ? Math.max(0, parsed.elapsedSeconds) : 0,
            timeExpired: Boolean(parsed.timeExpired),
          };
        } catch (e) {
          return null;
        }
      }

      function saveGameState() {
        try {
          if (gameState.phase === 'ready') {
            localStorage.removeItem(stateStorageKey);
            localStorage.removeItem(legacyDraftKey);
          } else {
            localStorage.setItem(stateStorageKey, JSON.stringify(gameState));
          }
        } catch (e) {
          // Ignore storage restrictions
        }
      }

      function stopTimerInterval() {
        if (timerId !== null) {
          clearInterval(timerId);
          timerId = null;
        }
      }

      function closeModal(modalEl) {
        if (!modalEl) return;
        if (modalEl === timerAlertModal) document.title = originalDocTitle;
        modalEl.classList.remove('is-open');
        modalEl.setAttribute('hidden', '');
      }

      function openModal(modalEl, focusEl) {
        if (!modalEl) return;
        modalEl.removeAttribute('hidden');
        modalEl.classList.add('is-open');
        if (focusEl && typeof focusEl.focus === 'function') focusEl.focus();
      }

      function openTimerAlert() {
        document.title = '⏰ پایان زمان — ' + originalDocTitle;
        playAlertChime();
        openModal(timerAlertModal, timerAlertViewBtn || timerAlertRetryBtn);
      }

      function syncFooterTimer() {
        if (!footerTimer || !footerTimerLabel) return;
        if (gameState.phase !== 'running' || meta.examMinutes <= 0 || gameState.endsAtMs <= 0) {
          footerTimer.classList.remove('is-visible');
          return;
        }
        const remaining = Math.max(0, Math.ceil((gameState.endsAtMs - Date.now()) / 1000));
        footerTimerLabel.textContent = formatClock(remaining);
        const urgencyClass =
          remaining <= 15
            ? 'aure-badge--destructive'
            : remaining <= 60
              ? 'aure-badge--warning'
              : 'aure-badge--ocean';
        footerTimer.className = 'glass-sm aure-badge aure-badge--md aure-footer-timer is-visible ' + urgencyClass;
      }

      function syncTimerTick() {
        if (gameState.phase !== 'running' || meta.examMinutes <= 0 || gameState.endsAtMs <= 0) return;
        const remaining = Math.max(0, Math.ceil((gameState.endsAtMs - Date.now()) / 1000));
        if (remaining === 0) {
          finishExam({ timeExpired: true, shouldScroll: false, showExpiredAlert: true });
          return;
        }
        syncFooterTimer();
      }

      function startTimerLoop() {
        stopTimerInterval();
        if (gameState.phase !== 'running' || meta.examMinutes <= 0 || gameState.endsAtMs <= 0) {
          syncFooterTimer();
          return;
        }
        syncFooterTimer();
        timerId = setInterval(syncTimerTick, 500);
      }

      function syncExamStatusBadge() {
        if (!examStatusBadge || !examStatusLabel) return;
        if (gameState.phase === 'running') {
          examStatusBadge.className = 'glass-sm aure-badge aure-badge--md aure-badge--ocean';
          examStatusLabel.textContent = 'در حال برگزاری';
        } else if (gameState.phase === 'review') {
          examStatusBadge.className =
            'glass-sm aure-badge aure-badge--md ' +
            (gameState.timeExpired ? 'aure-badge--warning' : 'aure-badge--success');
          examStatusLabel.textContent = gameState.timeExpired ? 'پایان مهلت (حالت مرور)' : 'پایان آزمون (حالت مرور)';
        } else {
          examStatusBadge.className = 'glass-sm aure-badge aure-badge--md aure-badge--secondary';
          examStatusLabel.textContent = 'شروع نشده';
        }
      }

      function hasQuestionChoices(q) {
        return Array.isArray(q.choices) && q.choices.length > 0;
      }

      function isMultiChoiceQuestion(q) {
        return q.type === 1 || (q.type !== 2 && hasQuestionChoices(q) && Array.isArray(q.knownCorrectAnswer));
      }

      function isChoiceQuestion(q) {
        return q.type === 1 || q.type === 2 || (q.type !== 3 && q.type !== 5 && hasQuestionChoices(q));
      }

      function getQuestionTypeLabel(q) {
        if (isMultiChoiceQuestion(q)) return 'چند انتخابی';
        if (isChoiceQuestion(q)) return 'تک‌انتخابی';
        if (q.type === 3) return 'جای خالی';
        return 'تشریحی';
      }

      function readQuestionAnswer(card, q) {
        if (isMultiChoiceQuestion(q)) {
          const checked = Array.from(card.querySelectorAll('input[type="checkbox"]:checked')).map(function (el) {
            return el.value;
          });
          return { hasAnswer: checked.length > 0, value: checked };
        }
        if (isChoiceQuestion(q)) {
          const checked = card.querySelector('input[type="radio"]:checked');
          return { hasAnswer: Boolean(checked), value: checked ? checked.value : null };
        }
        if (q.type === 3) {
          const vals = Array.from(card.querySelectorAll('input[data-blank-index]')).map(function (el) {
            return el.value.trim();
          });
          return { hasAnswer: vals.some(function (v) { return v.length > 0; }), value: vals };
        }
        const area = card.querySelector('textarea');
        const val = area ? area.value.trim() : '';
        return { hasAnswer: val.length > 0, value: val };
      }

      function syncChoiceVisuals(card, q) {
        if (!isChoiceQuestion(q)) return;
        const isMulti = isMultiChoiceQuestion(q);
        const labels = Array.from(card.querySelectorAll('.aure-choice'));
        for (const label of labels) {
          const input = label.querySelector('input');
          const indicator = label.querySelector('.aure-choice-control');
          const isChecked = Boolean(input && input.checked);
          label.classList.toggle('is-selected', isChecked);
          if (!indicator) continue;
          if (label.classList.contains('is-correct')) {
            indicator.innerHTML = ICON_CHECK;
            indicator.style.color = 'var(--success)';
          } else if (label.classList.contains('is-wrong')) {
            indicator.innerHTML = ICON_X;
            indicator.style.color = 'var(--destructive)';
          } else if (isChecked) {
            indicator.style.color = 'var(--primary)';
            indicator.innerHTML = isMulti ? ICON_CHECK : '<span class="aure-radio-dot"></span>';
          } else {
            indicator.innerHTML = '';
            indicator.style.color = '';
          }
        }
      }

      function countAnsweredInState() {
        let answered = 0;
        const answers = {};
        for (const q of questions) {
          const card = root.querySelector('[data-qid="' + q.id + '"]');
          if (!card) continue;
          const res = readQuestionAnswer(card, q);
          if (res.hasAnswer) {
            answered++;
            answers[q.id] = res.value;
          }
        }
        return { answered: answered, answers: answers };
      }

      function updateProgressAndState() {
        const snapshot = countAnsweredInState();
        gameState.answers = snapshot.answers;
        saveGameState();
        const pct = questions.length > 0 ? Math.round((snapshot.answered / questions.length) * 100) : 0;
        if (progressFill) progressFill.style.width = pct + '%';
        if (progressThumbPos) progressThumbPos.style.setProperty('--pct', pct + '%');
        if (progressPctLabel) progressPctLabel.textContent = toFaDigits(pct) + '٪';
        if (progressCountLabel) {
          progressCountLabel.textContent = toFaDigits(snapshot.answered) + ' از ' + toFaDigits(questions.length) + ' سوال';
        }
      }

      const BACKTICK = String.fromCharCode(96);
      const CODE_FENCE = BACKTICK + BACKTICK + BACKTICK;

      function htmlToFormattedText(html) {
        if (!html) return '';
        const container = document.createElement('div');
        container.innerHTML = html;

        function walk(node) {
          if (!node) return '';
          if (node.nodeType === 3) {
            return node.nodeValue || '';
          }
          if (node.nodeType !== 1) return '';
          const tag = node.tagName.toUpperCase();
          if (tag === 'BR') return '\\n';
          if (tag === 'IMG') {
            const alt = (node.getAttribute('alt') || '').trim();
            return alt ? '[تصویر: ' + alt + ']' : '[تصویر]';
          }
          if (tag === 'PRE') {
            const preText = (node.textContent || '').replace(/^\\n+|\\n+$/g, '');
            return '\\n' + CODE_FENCE + '\\n' + preText + '\\n' + CODE_FENCE + '\\n';
          }
          if (tag === 'CODE') {
            if (node.parentElement && node.parentElement.tagName.toUpperCase() === 'PRE') {
              return node.textContent || '';
            }
            const codeText = (node.textContent || '').trim();
            return codeText ? BACKTICK + codeText + BACKTICK : '';
          }
          const inner = Array.from(node.childNodes).map(walk).join('');
          if (tag === 'LI') {
            return '- ' + inner.trim() + '\\n';
          }
          if (tag === 'P' || tag === 'DIV' || tag === 'SECTION' || tag === 'UL' || tag === 'OL' || tag === 'TR' || /^H[1-6]$/.test(tag)) {
            return inner.trim() + '\\n';
          }
          if (tag === 'TD' || tag === 'TH') {
            return inner.trim() + ' | ';
          }
          return inner;
        }

        return walk(container)
          .replace(/[ \\t]+\\n/g, '\\n')
          .replace(/\\n{3,}/g, '\\n\\n')
          .trim();
      }

      function formatQuestionForAi(q) {
        const lines = [];
        const headerParts = [meta.courseTitle, meta.unitTitle].filter(Boolean);
        if (headerParts.length > 0) {
          lines.push('آزمون: ' + headerParts.join(' — '));
        }

        if (isMultiChoiceQuestion(q)) {
          lines.push('نوع سوال: چند انتخابی (ممکن است بیش از یک گزینه صحیح باشد)');
        } else if (isChoiceQuestion(q)) {
          lines.push('نوع سوال: تک‌انتخابی (فقط یک گزینه صحیح است)');
        } else if (q.type === 3) {
          const blanks = Math.max(1, q.numberOfBlanks || 1);
          lines.push('نوع سوال: جای خالی (' + toFaDigits(blanks) + ' جای خالی)');
        } else {
          lines.push('نوع سوال: تشریحی');
        }

        const qText = htmlToFormattedText(q.contentHtml);
        lines.push('');
        lines.push('سوال:');
        lines.push(qText || '(متن سوال ثبت نشده است)');

        if (isChoiceQuestion(q) && Array.isArray(q.choices) && q.choices.length > 0) {
          lines.push('');
          lines.push('گزینه‌ها:');
          q.choices.forEach(function (c, idx) {
            const cText = htmlToFormattedText(c.contentHtml);
            lines.push(String(idx + 1) + '. ' + (cText || '-'));
          });
        }

        lines.push('');
        if (isMultiChoiceQuestion(q)) {
          lines.push('لطفاً تمام گزینه‌های صحیح را همراه با توضیح کوتاه مشخص کن.');
        } else if (isChoiceQuestion(q)) {
          lines.push('لطفاً گزینه صحیح را همراه با توضیح کوتاه مشخص کن.');
        } else if (q.type === 3) {
          lines.push('لطفاً پاسخ دقیق جای خالی را همراه با توضیح کوتاه بنویس.');
        } else {
          lines.push('لطفاً پاسخ دقیق و کامل این سوال را بنویس.');
        }

        return lines.join('\\n');
      }

      function copyTextToClipboard(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(text).catch(function () {
            return fallbackExecCopy(text);
          });
        }
        return fallbackExecCopy(text);
      }

      function fallbackExecCopy(text) {
        return new Promise(function (resolve, reject) {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, ta.value.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            if (ok) resolve();
            else reject(new Error('copy_failed'));
          } catch (err) {
            reject(err);
          }
        });
      }

      function setStatusBadge(statusEl, variant, text) {
        statusEl.className = 'glass-sm aure-badge aure-badge--md q-status is-visible aure-badge--' + variant;
        statusEl.innerHTML =
          '<span class="aure-badge__dot"></span>' +
          '<span class="aure-typography aure-typography--12 aure-typography--medium">' + text + '</span>';
      }

      function renderQuestions(initialAnswers, isLocked) {
        root.innerHTML = '';
        const answers = initialAnswers || {};
        for (const q of questions) {
          const card = document.createElement('section');
          card.className = 'glass aure-card';
          card.dataset.qid = String(q.id);

          const header = document.createElement('div');
          header.className = 'aure-question-header';
          header.innerHTML =
            '<div class="aure-question-tags">' +
              '<span class="glass-sm aure-badge aure-badge--md aure-badge--secondary">' +
                '<span class="aure-typography aure-typography--12 aure-typography--medium tabular-nums">سوال ' + toFaDigits(q.order) + ' از ' + toFaDigits(questions.length) + '</span>' +
              '</span>' +
              '<span class="aure-badge aure-badge--sm aure-badge--ghost">' +
                '<span class="aure-typography aure-typography--11 aure-typography--medium">' + getQuestionTypeLabel(q) + '</span>' +
              '</span>' +
            '</div>' +
            '<div class="aure-question-header-actions">' +
              '<span class="q-status"></span>' +
              '<button type="button" class="aure-button aure-button--xs aure-button--primary glass-sm aure-copy-q-btn" aria-label="کپی سوال و گزینه‌ها" title="کپی سوال و گزینه‌ها برای هوش مصنوعی">' +
                '<span class="aure-button__icon">' + ICON_COPY + '</span>' +
                '<span class="aure-button__label">' +
                  '<span class="aure-typography aure-typography--xs aure-typography--medium text-nowrap">کپی سوال</span>' +
                '</span>' +
              '</button>' +
            '</div>';
          const copyBtn = header.querySelector('.aure-copy-q-btn');
          if (copyBtn) {
            let copyResetTimer = null;
            copyBtn.addEventListener('click', function () {
              const formatted = formatQuestionForAi(q);
              copyTextToClipboard(formatted).then(function () {
                const iconEl = copyBtn.querySelector('.aure-button__icon');
                const textEl = copyBtn.querySelector('.aure-typography');
                if (iconEl) iconEl.innerHTML = ICON_CHECK;
                if (textEl) textEl.textContent = 'کپی شد';
                copyBtn.classList.add('is-copied');
                if (copyResetTimer) clearTimeout(copyResetTimer);
                copyResetTimer = setTimeout(function () {
                  if (iconEl) iconEl.innerHTML = ICON_COPY;
                  if (textEl) textEl.textContent = 'کپی سوال';
                  copyBtn.classList.remove('is-copied');
                }, 1800);
              }).catch(function () {});
            });
          }
          card.appendChild(header);

          if (q.audioUrl) {
            const audioWrap = document.createElement('div');
            audioWrap.className = 'glass-sm aure-inset';
            const audio = document.createElement('audio');
            audio.controls = true;
            audio.src = q.audioUrl;
            audio.className = 'aure-audio-player';
            audioWrap.appendChild(audio);
            card.appendChild(audioWrap);
          }

          const body = document.createElement('div');
          body.className = 'content';
          body.dir = q.direction;
          body.innerHTML = q.contentHtml;
          card.appendChild(body);

          const savedVal = answers[q.id];

          if (isChoiceQuestion(q)) {
            const isMulti = isMultiChoiceQuestion(q);
            const inputType = isMulti ? 'checkbox' : 'radio';
            const list = document.createElement('div');
            list.className = 'aure-choices';
            list.dir = q.direction;
            const savedList = Array.isArray(savedVal) ? savedVal.map(String) : savedVal != null ? [String(savedVal)] : [];

            for (const c of q.choices) {
              const label = document.createElement('label');
              label.className = 'glass-sm aure-choice' + (isLocked ? ' is-locked' : '');
              label.dataset.cid = c.id;

              const input = document.createElement('input');
              input.type = inputType;
              input.name = 'q-' + q.id;
              input.value = c.id;
              input.className = 'sr-only';
              if (savedList.includes(c.id)) input.checked = true;
              if (isLocked) input.disabled = true;

              const control = document.createElement('span');
              control.className = 'glass-sm aure-choice-control' + (isMulti ? ' aure-choice-control--checkbox' : '');
              control.setAttribute('aria-hidden', 'true');

              const content = document.createElement('div');
              content.className = 'content aure-choice-content';
              content.innerHTML = c.contentHtml;

              label.appendChild(input);
              label.appendChild(control);
              label.appendChild(content);
              list.appendChild(label);

              input.addEventListener('change', function () {
                if (gameState.phase !== 'running') return;
                const labels = Array.from(card.querySelectorAll('.aure-choice'));
                labels.forEach(function (l) { l.classList.remove('is-correct', 'is-wrong'); });
                syncChoiceVisuals(card, q);
                updateProgressAndState();
              });
            }
            card.appendChild(list);
            syncChoiceVisuals(card, q);
          } else if (q.type === 3) {
            const blanksWrap = document.createElement('div');
            blanksWrap.className = 'aure-blanks';
            const count = Math.max(1, q.numberOfBlanks || 1);
            const savedBlanks = Array.isArray(savedVal) ? savedVal : [];
            for (let i = 0; i < count; i++) {
              const wrap = document.createElement('div');
              wrap.className = 'glass-sm aure-text-input-wrap';
              const input = document.createElement('input');
              input.type = 'text';
              input.className = 'aure-text-input';
              input.dir = q.direction;
              input.placeholder = count > 1
                ? 'پاسخ جای خالی ' + toFaDigits(i + 1) + '...'
                : 'پاسخ خود را بنویسید...';
              input.dataset.blankIndex = String(i);
              if (typeof savedBlanks[i] === 'string') input.value = savedBlanks[i];
              if (isLocked) input.disabled = true;
              input.addEventListener('input', function () {
                if (gameState.phase === 'running') updateProgressAndState();
              });
              wrap.appendChild(input);
              blanksWrap.appendChild(wrap);
            }
            card.appendChild(blanksWrap);
          } else {
            const wrap = document.createElement('div');
            wrap.className = 'glass aure-textarea-wrap';
            const area = document.createElement('textarea');
            area.rows = q.type === 5 ? 4 : 3;
            area.className = 'aure-textarea';
            area.dir = q.direction;
            area.placeholder = 'پاسخ خود را بنویسید...';
            if (typeof savedVal === 'string') area.value = savedVal;
            if (isLocked) area.disabled = true;
            area.addEventListener('input', function () {
              if (gameState.phase === 'running') updateProgressAndState();
            });
            wrap.appendChild(area);
            card.appendChild(wrap);
          }

          if (q.knownCorrectAnswer !== null && !isChoiceQuestion(q)) {
            const expectedBox = document.createElement('div');
            expectedBox.className = 'glass-sm aure-expected-answer';
            const answerDisplay = Array.isArray(q.knownCorrectAnswer)
              ? q.knownCorrectAnswer.join(' ، ')
              : String(q.knownCorrectAnswer);
            expectedBox.innerHTML =
              '<div class="aure-feedback-heading text-success">' +
                ICON_CHECK_CIRCLE +
                '<span class="aure-typography aure-typography--xs aure-typography--semibold">پاسخ صحیح</span>' +
              '</div>' +
              '<div class="content" dir="' + q.direction + '"></div>';
            expectedBox.querySelector('.content').textContent = answerDisplay;
            card.appendChild(expectedBox);
          }

          if (q.explanationHtml) {
            const exp = document.createElement('div');
            exp.className = 'glass-sm aure-explanation';
            exp.innerHTML =
              '<div class="aure-feedback-heading text-primary">' +
                ICON_LIGHTBULB +
                '<span class="aure-typography aure-typography--xs aure-typography--semibold">پاسخ تشریحی</span>' +
              '</div>' +
              '<div class="content" dir="' + q.direction + '">' + q.explanationHtml + '</div>';
            card.appendChild(exp);
          }

          root.appendChild(card);
        }
        updateProgressAndState();
      }

      function normalizeTextAnswer(val) {
        return String(val ?? '').trim().replace(/\\s+/g, ' ').toLowerCase();
      }

      function evaluateAndRenderReview(shouldScroll) {
        let answeredCount = 0;
        let blankCount = 0;
        let autoCorrectCount = 0;
        let autoIncorrectCount = 0;
        let practiceAnsweredCount = 0;

        for (const q of questions) {
          const card = root.querySelector('[data-qid="' + q.id + '"]');
          if (!card) continue;
          const statusEl = card.querySelector('.q-status');
          const expEl = card.querySelector('.aure-explanation');
          const expectedEl = card.querySelector('.aure-expected-answer');
          const labels = Array.from(card.querySelectorAll('.aure-choice'));
          labels.forEach(function (l) { l.classList.remove('is-correct', 'is-wrong'); });
          if (expectedEl) expectedEl.classList.remove('is-visible');

          const res = readQuestionAnswer(card, q);
          const hasAnswer = res.hasAnswer;
          const userVal = res.value;

          if (hasAnswer) answeredCount++;
          else blankCount++;

          if (expEl) expEl.classList.add('is-visible');

          if (!hasAnswer) {
            setStatusBadge(statusEl, 'secondary', 'بی‌پاسخ');
            syncChoiceVisuals(card, q);
            continue;
          }

          if (q.knownCorrectAnswer !== null) {
            let isCorrect = false;
            if (isMultiChoiceQuestion(q)) {
              const expectedArr = Array.isArray(q.knownCorrectAnswer)
                ? q.knownCorrectAnswer.map(String).sort()
                : [String(q.knownCorrectAnswer)];
              const userArr = Array.isArray(userVal) ? userVal.map(String).sort() : [];
              isCorrect = expectedArr.length === userArr.length && expectedArr.every(function (v, idx) { return v === userArr[idx]; });
            } else if (q.type === 3) {
              const userArr = Array.isArray(userVal) ? userVal.map(normalizeTextAnswer) : [normalizeTextAnswer(userVal)];
              const expectedArr = Array.isArray(q.knownCorrectAnswer)
                ? q.knownCorrectAnswer.map(normalizeTextAnswer)
                : [normalizeTextAnswer(q.knownCorrectAnswer)];
              isCorrect = expectedArr.length === userArr.length && expectedArr.every(function (v, idx) { return v === userArr[idx]; });
            } else if (isChoiceQuestion(q)) {
              isCorrect = String(userVal) === String(q.knownCorrectAnswer);
            } else {
              isCorrect = normalizeTextAnswer(userVal) === normalizeTextAnswer(q.knownCorrectAnswer);
            }

            if (isCorrect) {
              autoCorrectCount++;
              setStatusBadge(statusEl, 'success', 'پاسخ درست');
            } else {
              autoIncorrectCount++;
              setStatusBadge(statusEl, 'destructive', 'پاسخ نادرست');
              if (expectedEl) expectedEl.classList.add('is-visible');
            }

            if (isChoiceQuestion(q)) {
              const correctSet = new Set(
                Array.isArray(q.knownCorrectAnswer) ? q.knownCorrectAnswer.map(String) : [String(q.knownCorrectAnswer)],
              );
              const selectedSet = new Set(Array.isArray(userVal) ? userVal.map(String) : [String(userVal)]);
              for (const label of labels) {
                const cid = label.dataset.cid;
                if (correctSet.has(cid)) label.classList.add('is-correct');
                else if (selectedSet.has(cid)) label.classList.add('is-wrong');
              }
            }
          } else {
            practiceAnsweredCount++;
            setStatusBadge(statusEl, 'ocean', 'پاسخ ثبت شد');
          }

          syncChoiceVisuals(card, q);
        }

        renderResultBanner({
          answeredCount: answeredCount,
          blankCount: blankCount,
          autoCorrectCount: autoCorrectCount,
          autoIncorrectCount: autoIncorrectCount,
          practiceAnsweredCount: practiceAnsweredCount,
        }, shouldScroll);
      }

      function escapeAttr(value) {
        return String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
      }

      function renderResultBanner(stats, shouldScroll) {
        const hasKeys = Boolean(meta.hasAnyKnownKey && meta.knownKeyCount > 0);
        let visualHtml = '';
        let titleText = '';
        let subtitleText = '';

        if (hasKeys) {
          const pct = Math.round((stats.autoCorrectCount / meta.knownKeyCount) * 100);
          const radius = 46;
          const circumference = 2 * Math.PI * radius;
          const dash = Math.max(0, Math.min(circumference, (pct / 100) * circumference));
          const strokeColor =
            pct >= 70 ? 'var(--success)' : pct >= 40 ? 'var(--primary)' : 'var(--warning)';

          visualHtml =
            '<div class="aure-circular-wrap">' +
              '<svg width="104" height="104" viewBox="0 0 104 104" class="aure-circular-svg">' +
                '<circle cx="52" cy="52" r="46" fill="transparent" stroke="var(--aure-circular-track)" stroke-width="8"></circle>' +
                (pct > 0
                  ? '<circle cx="52" cy="52" r="46" fill="transparent" stroke="' + strokeColor + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(2) + ' ' + circumference.toFixed(2) + '"></circle>'
                  : '') +
              '</svg>' +
              '<div class="aure-circular-center">' +
                '<span class="aure-typography aure-typography--lg aure-typography--bold tabular-nums">' + toFaDigits(pct) + '٪</span>' +
              '</div>' +
            '</div>';
          titleText = gameState.timeExpired ? 'پایان مهلت و نتیجه آزمون' : 'نتیجه آزمون';
          subtitleText =
            toFaDigits(stats.autoCorrectCount) + ' پاسخ درست از ' + toFaDigits(meta.knownKeyCount) + ' سوال قابل تصحیح';
        } else {
          visualHtml =
            '<div class="aure-result__icon ' +
              (gameState.timeExpired ? 'aure-result__icon--warning' : 'aure-result__icon--default') + '">' +
              ICON_CHECK_CIRCLE +
            '</div>';
          titleText = gameState.timeExpired ? 'پایان مهلت و جمع‌بندی آزمون' : 'جمع‌بندی پاسخ‌های شما';
          subtitleText =
            'به ' + toFaDigits(stats.answeredCount) + ' از ' + toFaDigits(questions.length) + ' سوال پاسخ دادید.' +
            (meta.examUrl ? ' برای ثبت نهایی و دریافت نمره می‌توانید آزمون را در سایت مکتب‌خونه انجام دهید.' : '');
        }

        const cells = [
          { label: 'پاسخ داده‌شده', val: toFaDigits(stats.answeredCount), cls: '' },
          { label: 'بی‌پاسخ', val: toFaDigits(stats.blankCount), cls: 'text-muted' },
        ];
        if (hasKeys) {
          cells.push({ label: 'پاسخ درست', val: toFaDigits(stats.autoCorrectCount), cls: 'text-success' });
          cells.push({ label: 'پاسخ نادرست', val: toFaDigits(stats.autoIncorrectCount), cls: 'text-destructive' });
          if (stats.practiceAnsweredCount > 0) {
            cells.push({ label: 'ثبت‌شده برای مرور', val: toFaDigits(stats.practiceAnsweredCount), cls: 'text-primary' });
          }
        }
        if (gameState.elapsedSeconds > 0 || meta.examMinutes > 0) {
          cells.push({ label: 'زمان صرف‌شده', val: formatClock(gameState.elapsedSeconds), cls: 'text-muted' });
        }

        const statsGridHtml =
          '<div class="aure-stats-grid">' +
            cells.map(function (c) {
              return (
                '<div class="glass-sm aure-stat-cell">' +
                  '<span class="aure-typography aure-typography--xs text-muted">' + c.label + '</span>' +
                  '<span class="aure-typography aure-typography--md aure-typography--bold tabular-nums ' + c.cls + '">' + c.val + '</span>' +
                '</div>'
              );
            }).join('') +
          '</div>';

        const ctaHtml =
          '<div class="aure-result-actions">' +
            '<button type="button" id="banner-restart-btn" class="aure-button aure-button--md aure-button--primary-active glass-sm">' +
              '<span class="aure-button__icon">' + ICON_ROTATE_CCW + '</span>' +
              '<span class="aure-button__label">' +
                '<span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">شروع مجدد آزمون</span>' +
              '</span>' +
            '</button>' +
            (meta.examUrl
              ? '<a href="' + escapeAttr(meta.examUrl) + '" target="_blank" rel="noopener noreferrer" class="aure-button aure-button--md aure-button--primary glass-sm">' +
                  '<span class="aure-button__label">' +
                    '<span class="aure-typography aure-typography--sm aure-typography--medium text-nowrap">انجام آزمون در سایت مکتب‌خونه</span>' +
                  '</span>' +
                  '<span class="aure-button__icon">' + ICON_EXTERNAL_LINK + '</span>' +
                '</a>'
              : '') +
          '</div>';

        resultBanner.innerHTML =
          visualHtml +
          '<div style="display:flex;flex-direction:column;gap:4px;max-width:480px;">' +
            '<h2 class="aure-typography aure-typography--lg aure-typography--semibold">' + titleText + '</h2>' +
            '<p class="aure-typography aure-typography--sm text-muted">' + subtitleText + '</p>' +
          '</div>' +
          statsGridHtml +
          ctaHtml;

        const bannerRestartBtn = document.getElementById('banner-restart-btn');
        if (bannerRestartBtn) {
          bannerRestartBtn.addEventListener('click', startNewAttempt);
        }

        resultBanner.classList.add('is-visible');
        if (shouldScroll) {
          resultBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }

      function applyPhaseUi(options) {
        const opts = options || {};
        syncExamStatusBadge();

        if (gameState.phase === 'ready') {
          stopTimerInterval();
          closeModal(timerAlertModal);
          closeModal(confirmResetModal);
          if (startScreen) startScreen.hidden = false;
          if (quizAudioBox) quizAudioBox.hidden = true;
          if (footerEl) footerEl.hidden = true;
          root.hidden = true;
          root.innerHTML = '';
          resultBanner.classList.remove('is-visible');
          resultBanner.innerHTML = '';
          syncFooterTimer();
          updateLayoutOffsets();
          return;
        }

        if (startScreen) startScreen.hidden = true;
        if (quizAudioBox) quizAudioBox.hidden = false;
        if (footerEl) footerEl.hidden = false;
        root.hidden = false;

        if (gameState.phase === 'running') {
          if (footerRunningActions) footerRunningActions.hidden = false;
          if (footerReviewActions) footerReviewActions.hidden = true;
          resultBanner.classList.remove('is-visible');
          resultBanner.innerHTML = '';
          renderQuestions(gameState.answers, false);
          startTimerLoop();
          updateLayoutOffsets();
          if (opts.scrollTarget) {
            opts.scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        // 'review' phase
        stopTimerInterval();
        syncFooterTimer();
        if (footerRunningActions) footerRunningActions.hidden = true;
        if (footerReviewActions) footerReviewActions.hidden = false;
        renderQuestions(gameState.answers, true);
        evaluateAndRenderReview(Boolean(opts.shouldScroll));
        updateLayoutOffsets();
      }

      function startNewAttempt() {
        unlockAlertAudio();
        closeModal(timerAlertModal);
        closeModal(confirmResetModal);
        const now = Date.now();
        gameState = {
          phase: 'running',
          answers: {},
          startedAtMs: now,
          endsAtMs: meta.examMinutes > 0 ? now + meta.examMinutes * 60 * 1000 : 0,
          elapsedSeconds: 0,
          timeExpired: false,
        };
        saveGameState();
        applyPhaseUi({ scrollTarget: root });
      }

      function finishExam(options) {
        const opts = options || {};
        if (gameState.phase !== 'running') return;
        const snapshot = countAnsweredInState();
        const now = Date.now();
        let elapsed = gameState.startedAtMs > 0 ? Math.max(0, Math.round((now - gameState.startedAtMs) / 1000)) : 0;
        if (meta.examMinutes > 0) {
          const maxSecs = meta.examMinutes * 60;
          elapsed = opts.timeExpired ? maxSecs : Math.min(maxSecs, elapsed);
        }
        stopTimerInterval();
        gameState = {
          phase: 'review',
          answers: snapshot.answers,
          startedAtMs: gameState.startedAtMs,
          endsAtMs: 0,
          elapsedSeconds: elapsed,
          timeExpired: Boolean(opts.timeExpired),
        };
        saveGameState();
        applyPhaseUi({ shouldScroll: opts.shouldScroll !== false });
        if (opts.showExpiredAlert) {
          openTimerAlert();
        }
      }

      function resetExamToReady() {
        stopTimerInterval();
        closeModal(timerAlertModal);
        closeModal(confirmResetModal);
        gameState = {
          phase: 'ready',
          answers: {},
          startedAtMs: 0,
          endsAtMs: 0,
          elapsedSeconds: 0,
          timeExpired: false,
        };
        saveGameState();
        applyPhaseUi();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      function handleResetRequest() {
        if (gameState.phase === 'running') {
          const snapshot = countAnsweredInState();
          if (snapshot.answered > 0 && confirmResetModal) {
            openModal(confirmResetModal, confirmResetCancelBtn || confirmResetOkBtn);
            return;
          }
        }
        resetExamToReady();
      }

      const submitBtn = document.getElementById('submit-btn');
      const resetBtn = document.getElementById('reset-btn');
      const footerResetBtn = document.getElementById('footer-reset-btn');
      const scrollResultBtn = document.getElementById('scroll-result-btn');

      if (startExamBtn) startExamBtn.addEventListener('click', startNewAttempt);
      if (submitBtn) {
        submitBtn.addEventListener('click', function () {
          finishExam({ timeExpired: false, shouldScroll: true, showExpiredAlert: false });
        });
      }
      if (resetBtn) resetBtn.addEventListener('click', handleResetRequest);
      if (footerResetBtn) footerResetBtn.addEventListener('click', resetExamToReady);
      if (scrollResultBtn) {
        scrollResultBtn.addEventListener('click', function () {
          resultBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }

      if (timerAlertViewBtn) {
        timerAlertViewBtn.addEventListener('click', function () {
          closeModal(timerAlertModal);
          resultBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      if (timerAlertRetryBtn) {
        timerAlertRetryBtn.addEventListener('click', startNewAttempt);
      }
      if (confirmResetOkBtn) {
        confirmResetOkBtn.addEventListener('click', resetExamToReady);
      }
      if (confirmResetCancelBtn) {
        confirmResetCancelBtn.addEventListener('click', function () {
          closeModal(confirmResetModal);
        });
      }
      [timerAlertModal, confirmResetModal].forEach(function (modalEl) {
        if (!modalEl) return;
        modalEl.addEventListener('click', function (e) {
          if (e.target === modalEl) closeModal(modalEl);
        });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (timerAlertModal && timerAlertModal.classList.contains('is-open')) {
          closeModal(timerAlertModal);
        }
        if (confirmResetModal && confirmResetModal.classList.contains('is-open')) {
          closeModal(confirmResetModal);
        }
      });
      document.addEventListener('visibilitychange', function () {
        if (gameState.phase === 'running' && !document.hidden) syncTimerTick();
      });

      const restored = loadGameState();
      if (restored && restored.phase === 'running') {
        if (meta.examMinutes > 0 && restored.endsAtMs > 0 && Date.now() >= restored.endsAtMs) {
          gameState = {
            phase: 'review',
            answers: restored.answers,
            startedAtMs: restored.startedAtMs,
            endsAtMs: 0,
            elapsedSeconds: meta.examMinutes * 60,
            timeExpired: true,
          };
          saveGameState();
        } else {
          gameState = restored;
        }
      } else if (restored && restored.phase === 'review') {
        gameState = restored;
      }

      applyPhaseUi({ shouldScroll: false });
    })();
  </script>
</body>
</html>
`;
}
