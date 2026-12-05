import { describe, expect, it } from 'vitest';
import {
  getUnitTypeMeta,
  isUnitIncludedBySettings,
  resolveFileExtension,
  summarizeChapterUnits,
  UNIT_TYPE,
} from './unitTypes';

describe('unitTypes helpers', () => {
  it('maps unit type IDs to readable Persian labels and primary extensions', () => {
    expect(getUnitTypeMeta(UNIT_TYPE.VIDEO)).toMatchObject({ label: 'ویدیو', primaryExtension: 'mp4' });
    expect(getUnitTypeMeta(UNIT_TYPE.AUDIO)).toMatchObject({ label: 'صوت', primaryExtension: 'mp3' });
    expect(getUnitTypeMeta(UNIT_TYPE.QUIZ)).toMatchObject({ label: 'آزمون', primaryExtension: 'html' });
    expect(getUnitTypeMeta(UNIT_TYPE.PROJECT)).toMatchObject({ label: 'تمرین', primaryExtension: 'html' });
    expect(getUnitTypeMeta(UNIT_TYPE.TEXT)).toMatchObject({ label: 'متنی', primaryExtension: 'html' });
    expect(getUnitTypeMeta(UNIT_TYPE.ONLINE_PROJECT)).toMatchObject({
      label: 'پروژه آنلاین',
      primaryExtension: 'html',
    });
  });

  it('filters unit auto-selection by settings toggles', () => {
    expect(
      isUnitIncludedBySettings(UNIT_TYPE.VIDEO, {
        includeExercises: false,
        includeTextsAndAudio: false,
      }),
    ).toBe(true);
    expect(
      isUnitIncludedBySettings(UNIT_TYPE.QUIZ, {
        includeExercises: false,
        includeTextsAndAudio: true,
      }),
    ).toBe(false);
    expect(
      isUnitIncludedBySettings(UNIT_TYPE.PROJECT, {
        includeExercises: true,
        includeTextsAndAudio: false,
      }),
    ).toBe(true);
    expect(
      isUnitIncludedBySettings(UNIT_TYPE.TEXT, {
        includeExercises: true,
        includeTextsAndAudio: false,
      }),
    ).toBe(false);
    expect(
      isUnitIncludedBySettings(UNIT_TYPE.AUDIO, {
        includeExercises: false,
        includeTextsAndAudio: true,
      }),
    ).toBe(true);
  });

  it('summarizes mixed chapter units cleanly', () => {
    const summary = summarizeChapterUnits([
      { type: UNIT_TYPE.VIDEO },
      { type: UNIT_TYPE.VIDEO },
      { type: UNIT_TYPE.QUIZ },
      { type: UNIT_TYPE.PROJECT },
      { type: UNIT_TYPE.TEXT },
    ]);
    expect(summary).toBe('2 ویدیو • 1 آزمون • 1 تمرین • 1 متنی');
  });

  it('resolves file extensions from explicit values or fallback URLs', () => {
    expect(resolveFileExtension('.PDF', undefined)).toBe('pdf');
    expect(resolveFileExtension('', 'https://cdn.example.com/files/notes.zip?token=1')).toBe('zip');
    expect(resolveFileExtension(null, 'https://cdn.example.com/noext', 'bin')).toBe('bin');
  });
});
