import type {
  CourseChapter,
  CourseContext,
  UnitAudioUrlResponse,
  UnitDetailsResponse,
  UnitQuestionsResponse,
  UnitVideoUrlResponse,
} from '@/shared/types';
import { getUnitTypeMeta } from '@/shared/unitTypes';
import { parseCourseUrl, toAbsoluteMaktabUrl } from '@/shared/urlParser';

const BASE_URL = 'https://maktabkhooneh.org';

interface CoreDataResponse {
  auth?: {
    details?: {
      is_authenticated?: boolean;
      user_id?: number;
    };
  };
  profile?: {
    details?: {
      user?: {
        full_name?: string;
        first_name?: string;
        last_name?: string;
      };
    };
  };
}

interface CourseActionsResponse {
  enrollment?: {
    access_level?: number;
  };
  actions?: {
    call_to_action?: string;
    call_to_action_text?: string;
  };
}

interface CourseOutlineResponse {
  id?: number;
  title?: string;
  chapters?: Array<{
    id: number;
    slug?: string;
    title: string;
    order?: number;
    units?: Array<{
      id: number;
      title: string;
      slug?: string;
      type: number;
      type_display?: string;
      order?: number;
      student_effort_seconds?: number;
      view_access?: boolean;
    }>;
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson<T>(
  url: string,
  retries = 2,
): Promise<{ status: number; data: T | null }> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });

      if (response.ok) {
        const data = (await response.json()) as T;
        return { status: response.status, data };
      }

      if ((response.status === 429 || response.status >= 500) && attempt < retries) {
        await sleep(700 * (attempt + 1));
        continue;
      }

      return { status: response.status, data: null };
    } catch {
      if (attempt < retries) {
        await sleep(700 * (attempt + 1));
        continue;
      }
      return { status: 0, data: null };
    }
  }

  return { status: 0, data: null };
}

/** Evaluates whether the course actions payload grants full viewing access. */
export function hasCourseViewAccess(actions: CourseActionsResponse | null): boolean {
  if (!actions) return false;
  const accessLevel = actions.enrollment?.access_level ?? 0;
  const cta = actions.actions?.call_to_action ?? '';
  return accessLevel >= 45 || cta === 'Continue';
}

/** Resolves course numeric ID from slug or fallback course metadata/HTML. */
async function resolveCourseId(slug: string, idFromSlug: number | null): Promise<number | null> {
  if (idFromSlug !== null) return idFromSlug;

  const encodedSlug = encodeURIComponent(slug);
  const apiRes = await fetchJson<{ id?: number }>(`${BASE_URL}/api/v1/courses/${encodedSlug}/`);
  if (apiRes.data?.id) return apiRes.data.id;

  try {
    const htmlRes = await fetch(`${BASE_URL}/course/${encodedSlug}/`, { credentials: 'include' });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const match = html.match(/course_ids=(\d+)|excluded-courses\/(\d+)/);
      const found = match?.[1] ?? match?.[2];
      if (found) return Number.parseInt(found, 10);
    }
  } catch {
    // Ignore HTML fallback failures
  }

  return null;
}

/** Inspects auth status, course directory presence, enrollment access, and syllabus. */
export async function inspectCourseContext(tabId: number | null, url: string): Promise<CourseContext> {
  const parsed = parseCourseUrl(url);
  if (!parsed.isCoursePage || !parsed.slug) {
    return {
      tabId,
      url,
      slug: null,
      courseId: null,
      title: '',
      userName: null,
      accessState: 'not-course-page',
      statusMessage: 'برای شروع، وارد صفحه یکی از دوره‌های مکتب‌خونه (/course/...) شوید.',
      chapters: [],
    };
  }

  const coreRes = await fetchJson<CoreDataResponse>(`${BASE_URL}/api/v1/general/core-data/?profile=1`);
  if (!coreRes.data) {
    return {
      tabId,
      url,
      slug: parsed.slug,
      courseId: parsed.courseIdFromSlug,
      title: '',
      userName: null,
      accessState: 'error',
      statusMessage: 'خطا در ارتباط با سرور مکتب‌خونه. اتصال اینترنت خود را بررسی کنید.',
      chapters: [],
    };
  }

  const isAuthenticated = coreRes.data.auth?.details?.is_authenticated === true;
  const userName = coreRes.data.profile?.details?.user?.full_name ?? null;

  if (!isAuthenticated) {
    return {
      tabId,
      url,
      slug: parsed.slug,
      courseId: parsed.courseIdFromSlug,
      title: '',
      userName: null,
      accessState: 'unauthenticated',
      statusMessage: 'شما وارد حساب کاربری مکتب‌خونه نشده‌اید. ابتدا وارد حساب خود شوید.',
      chapters: [],
    };
  }

  const encodedSlug = encodeURIComponent(parsed.slug);
  const actionsRes = await fetchJson<CourseActionsResponse>(
    `${BASE_URL}/api/v1/courses/${encodedSlug}/actions/`,
  );

  if (!hasCourseViewAccess(actionsRes.data)) {
    return {
      tabId,
      url,
      slug: parsed.slug,
      courseId: parsed.courseIdFromSlug,
      title: '',
      userName,
      accessState: 'no-access',
      statusMessage: 'شما وارد حساب شده‌اید اما دسترسی مشاهده کامل این دوره را ندارید.',
      chapters: [],
    };
  }

  const courseId = await resolveCourseId(parsed.slug, parsed.courseIdFromSlug);
  if (!courseId) {
    return {
      tabId,
      url,
      slug: parsed.slug,
      courseId: null,
      title: '',
      userName,
      accessState: 'error',
      statusMessage: 'شناسه دوره از آدرس صفحه قابل تشخیص نبود.',
      chapters: [],
    };
  }

  const outlineRes = await fetchJson<CourseOutlineResponse>(
    `${BASE_URL}/api/v1/lms/courses/${courseId}/outline/`,
  );

  if (!outlineRes.data || !Array.isArray(outlineRes.data.chapters)) {
    return {
      tabId,
      url,
      slug: parsed.slug,
      courseId,
      title: '',
      userName,
      accessState: 'no-access',
      statusMessage: 'سرفصل‌های این دوره برای حساب کاربری شما در دسترس نیست.',
      chapters: [],
    };
  }

  const chapters: CourseChapter[] = outlineRes.data.chapters
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((ch, chIdx) => {
      const units = (ch.units ?? [])
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((u, uIdx) => ({
          id: u.id,
          title: u.title,
          slug: u.slug ?? '',
          type: u.type,
          typeDisplay: u.type_display ?? getUnitTypeMeta(u.type).label,
          order: uIdx + 1,
          effortSeconds: u.student_effort_seconds ?? 0,
          viewAccess: u.view_access !== false,
        }));

      return {
        id: ch.id,
        slug: ch.slug ?? '',
        title: ch.title,
        order: chIdx + 1,
        units,
      };
    })
    .filter((ch) => ch.units.length > 0);

  return {
    tabId,
    url,
    slug: parsed.slug,
    courseId,
    title: outlineRes.data.title ?? parsed.slug,
    userName,
    accessState: 'ready',
    statusMessage: 'احراز هویت و دسترسی دوره تایید شد.',
    chapters,
  };
}

export async function fetchUnitVideoUrls(unitId: number): Promise<UnitVideoUrlResponse | null> {
  const res = await fetchJson<UnitVideoUrlResponse>(
    `${BASE_URL}/api/v1/lms/units/${unitId}/video_url/`,
    3,
  );
  return res.data;
}

export interface ApiFetchResult<T> {
  status: number;
  data: T | null;
}

export async function fetchUnitDetails(unitId: number): Promise<UnitDetailsResponse | null> {
  const res = await fetchJson<UnitDetailsResponse>(`${BASE_URL}/api/v1/lms/units/${unitId}/`, 2);
  return res.data;
}

export async function fetchUnitDetailsWithStatus(
  unitId: number,
): Promise<ApiFetchResult<UnitDetailsResponse>> {
  return fetchJson<UnitDetailsResponse>(`${BASE_URL}/api/v1/lms/units/${unitId}/`, 2);
}

export async function fetchUnitAudioUrl(unitId: number): Promise<UnitAudioUrlResponse | null> {
  const res = await fetchJson<UnitAudioUrlResponse>(
    `${BASE_URL}/api/v1/lms/units/${unitId}/audio_url/`,
    2,
  );
  return res.data;
}

export async function fetchUnitAudioUrlWithStatus(
  unitId: number,
): Promise<ApiFetchResult<UnitAudioUrlResponse>> {
  return fetchJson<UnitAudioUrlResponse>(`${BASE_URL}/api/v1/lms/units/${unitId}/audio_url/`, 2);
}

export function pickAudioDownloadUrl(audioData: UnitAudioUrlResponse | null | undefined): string | null {
  const raw = audioData?.url || audioData?.download_url || audioData?.audio_url;
  if (!raw) return null;
  return toAbsoluteMaktabUrl(raw);
}

export async function fetchUnitQuestions(unitId: number): Promise<UnitQuestionsResponse | null> {
  const res = await fetchJson<UnitQuestionsResponse>(
    `${BASE_URL}/api/v1/lms/units/${unitId}/questions/`,
    2,
  );
  return res.data;
}

export async function fetchUnitQuestionsWithStatus(
  unitId: number,
): Promise<ApiFetchResult<UnitQuestionsResponse>> {
  return fetchJson<UnitQuestionsResponse>(`${BASE_URL}/api/v1/lms/units/${unitId}/questions/`, 2);
}

/** Probes remote MP4 size in bytes via HEAD (fallback Range GET). */
export async function probeVideoFileSize(url: string): Promise<number | null> {
  try {
    const headRes = await fetch(url, { method: 'HEAD' });
    if (headRes.ok) {
      const len = headRes.headers.get('content-length');
      if (len) {
        const bytes = Number.parseInt(len, 10);
        if (Number.isFinite(bytes) && bytes > 0) return bytes;
      }
    }
  } catch {
    // Fall back to byte-range probe
  }

  try {
    const rangeRes = await fetch(url, { headers: { Range: 'bytes=0-0' } });
    const contentRange = rangeRes.headers.get('content-range');
    await rangeRes.body?.cancel();
    if (contentRange) {
      const match = contentRange.match(/\/(\d+)$/);
      if (match?.[1]) {
        const bytes = Number.parseInt(match[1], 10);
        if (Number.isFinite(bytes) && bytes > 0) return bytes;
      }
    }
  } catch {
    // Ignore probe errors
  }

  return null;
}
