export type TargetBrowser = 'chrome' | 'firefox';

export type ThemeMode = 'light' | 'dark' | 'system';

export type QualityOption = 'highest' | '1080p' | '720p' | '480p' | '360p' | 'lowest';

export interface DownloaderSettings {
  quality: QualityOption;
  downloadCaptions: boolean;
  downloadAttachments: boolean;
  includeExercises: boolean;
  includeTextsAndAudio: boolean;
  skipExisting: boolean;
  maxConcurrent: number;
  theme: ThemeMode;
}

export type AccessState =
  | 'idle'
  | 'not-course-page'
  | 'checking'
  | 'unauthenticated'
  | 'no-access'
  | 'ready'
  | 'error';

export interface CourseUnit {
  id: number;
  title: string;
  slug: string;
  type: number;
  typeDisplay: string;
  order: number;
  effortSeconds: number;
  viewAccess: boolean;
}

export interface CourseChapter {
  id: number;
  slug: string;
  title: string;
  order: number;
  units: CourseUnit[];
}

export interface CourseContext {
  tabId: number | null;
  url: string;
  slug: string | null;
  courseId: number | null;
  title: string;
  userName: string | null;
  accessState: AccessState;
  statusMessage: string;
  chapters: CourseChapter[];
}

export type QueueItemStatus =
  | 'idle'
  | 'pending'
  | 'fetching'
  | 'downloading'
  | 'completed'
  | 'skipped'
  | 'failed';

export interface QueueItemState {
  unitId: number;
  chapterId: number;
  chapterOrder: number;
  chapterTitle: string;
  unitOrder: number;
  unitTitle: string;
  unitType: number;
  status: QueueItemStatus;
  progressPct: number;
  bytesReceived: number;
  totalBytes: number;
  targetPath: string;
  error?: string;
}

export interface DownloadSessionState {
  courseId: number | null;
  courseTitle: string;
  isRunning: boolean;
  isPaused: boolean;
  isCalculatingSizes: boolean;
  activeUnitIds: number[];
  items: Record<number, QueueItemState>;
  completedUnitIds: Record<number, boolean>;
  unitSizesBytes: Record<number, number>;
  resolvedSizeUnitIds: Record<number, boolean>;
  speedBytesPerSec: number;
}

export interface CoursePageInfo {
  isCoursePage: boolean;
  slug: string | null;
  courseIdFromSlug: number | null;
}

export interface UnitVideoQuality {
  id?: number;
  quality: string;
  resolution?: string | number;
  bitrate_kbps?: number;
  size_mb?: number;
  download_url: string;
  display_name?: string;
}

export interface UnitVideoUrlResponse {
  file_id?: string | number;
  duration?: number;
  has_caption?: boolean;
  qualities?: UnitVideoQuality[];
}

export interface UnitAudioUrlResponse {
  url?: string;
  download_url?: string;
  audio_url?: string;
  duration?: number;
}

export interface UnitResource {
  id?: number;
  display_title?: string;
  title?: string;
  size_mb?: number;
  file_extension?: string;
  download_url?: string;
  is_downloadable?: boolean;
}

export interface UnitQuizChoice {
  id: number | string;
  content: string;
}

export interface UnitQuizAnswer {
  user_answer?: unknown;
  is_correct?: boolean;
  explanation?: string | null;
}

export interface UnitQuizQuestion {
  id: number;
  order?: number;
  type: number;
  direction?: number;
  content: string;
  audio_url?: string | null;
  number_of_blanks?: number;
  choices?: UnitQuizChoice[];
  answer?: UnitQuizAnswer | null;
}

export interface UnitQuestionsResponse {
  questions?: UnitQuizQuestion[];
  summary?: {
    correctly?: number;
    incorrectly?: number;
    not_answered?: number;
  };
}

export interface UnitDetailsResponse {
  id: number;
  title: string;
  type?: number;
  description?: string | null;
  file_id?: string | number | null;
  has_caption?: boolean;
  caption_file?: string | null;
  resources?: UnitResource[];
  quiz?: {
    exam_time?: number;
    score?: number | null;
    max_submission_attempts?: number;
    attempts_used?: number;
  } | null;
  project?: {
    max_submission_attempts?: number;
    remaining_submission_attempts?: number;
    submissions?: unknown[];
  } | null;
}

export interface ExportedDownloadLink {
  unitId: number;
  unitTitle: string;
  chapterTitle: string;
  kind: 'video' | 'audio' | 'attachment';
  label: string;
  filename: string;
  url: string;
}

export interface ExportLinksResult {
  links: ExportedDownloadLink[];
  skippedUnitCount: number;
  failedUnitCount: number;
}
