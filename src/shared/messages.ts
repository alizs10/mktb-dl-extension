import type { CourseContext, DownloadSessionState, QualityOption } from './types';

export interface StartQueuePayload {
  courseId: number;
  courseSlug?: string | null;
  courseTitle: string;
  unitIds: number[];
  chapters: CourseContext['chapters'];
  quality: QualityOption;
  downloadCaptions: boolean;
  downloadAttachments: boolean;
  skipExisting: boolean;
  maxConcurrent: number;
}

export type BackgroundCommand =
  | { type: 'GET_STATE' }
  | { type: 'REFRESH_ACTIVE_TAB' }
  | { type: 'START_QUEUE'; payload: StartQueuePayload }
  | { type: 'PAUSE_QUEUE' }
  | { type: 'RESUME_QUEUE' }
  | { type: 'CANCEL_QUEUE' }
  | { type: 'RETRY_FAILED'; payload: Omit<StartQueuePayload, 'unitIds'> }
  | { type: 'RETRY_UNIT'; unitId: number; payload: Omit<StartQueuePayload, 'unitIds'> }
  | { type: 'CLEAR_COMPLETED_CACHE'; courseId: number }
  | {
      type: 'RESOLVE_UNIT_SIZES';
      courseId: number;
      unitIds: number[];
      quality: QualityOption;
    };

export type BackgroundEvent = {
  type: 'STATE_SYNC';
  courseContext: CourseContext;
  session: DownloadSessionState;
};
