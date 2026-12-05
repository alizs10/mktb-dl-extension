import { describe, expect, it } from 'vitest';
import { hasCourseViewAccess } from './maktabApi';

describe('hasCourseViewAccess', () => {
  it('returns true when enrolled with access_level >= 45 or Continue CTA', () => {
    expect(
      hasCourseViewAccess({
        enrollment: { access_level: 45 },
        actions: { call_to_action: 'Continue' },
      }),
    ).toBe(true);

    expect(
      hasCourseViewAccess({
        enrollment: { access_level: 50 },
        actions: { call_to_action: 'Other' },
      }),
    ).toBe(true);
  });

  it('returns false when unenrolled (BusinessEnroll / low access_level) or null', () => {
    expect(
      hasCourseViewAccess({
        enrollment: { access_level: 10 },
        actions: { call_to_action: 'BusinessEnroll' },
      }),
    ).toBe(false);

    expect(hasCourseViewAccess(null)).toBe(false);
  });
});
