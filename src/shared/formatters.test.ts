import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDurationFa,
  formatRemainingTimeFa,
  formatSpeed,
  toPersianDigits,
} from './formatters';

describe('Persian formatters', () => {
  it('converts ASCII digits to Persian digits', () => {
    expect(toPersianDigits('1234567890')).toBe('۱۲۳۴۵۶۷۸۹۰');
  });

  it('formats byte sizes and speeds cleanly', () => {
    expect(formatBytes(0)).toBe('۰ بایت');
    expect(formatBytes(512 * 1024)).toBe('۵۱۲ کیلوبایت');
    expect(formatBytes(42.5 * 1024 * 1024)).toBe('۴۲.۵ مگابایت');
    expect(formatSpeed(2.5 * 1024 * 1024)).toBe('۲.۵۰ مگابایت/ثانیه');
  });

  it('formats durations in mm:ss Persian digits', () => {
    expect(formatDurationFa(125)).toBe('۰۲:۰۵');
    expect(formatDurationFa(0)).toBe('');
  });

  it('formats remaining download time in Persian', () => {
    expect(formatRemainingTimeFa(0)).toBe('');
    expect(formatRemainingTimeFa(45)).toBe('۴۵ ثانیه');
    expect(formatRemainingTimeFa(150)).toBe('۲ دقیقه و ۳۰ ثانیه');
    expect(formatRemainingTimeFa(900)).toBe('۱۵ دقیقه');
    expect(formatRemainingTimeFa(5400)).toBe('۱ ساعت و ۳۰ دقیقه');
  });
});
