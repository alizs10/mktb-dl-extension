import { describe, expect, it } from 'vitest';
import { pickDirectMp4Url, selectVideoQuality } from './quality';
import type { UnitVideoUrlResponse } from './types';

describe('video quality selection and fallback', () => {
  const sampleWith1080: UnitVideoUrlResponse = {
    qualities: [
      { quality: '360p', resolution: 360, download_url: 'https://cdn.example.com/360.mp4' },
      { quality: '720p', resolution: 720, download_url: 'https://cdn.example.com/720.mp4' },
      { quality: '1080p', resolution: 1080, download_url: 'https://cdn.example.com/1080.mp4' },
      { quality: '480p', resolution: 480, download_url: 'https://cdn.example.com/480.mp4' },
    ],
  };

  const sampleWithout1080: UnitVideoUrlResponse = {
    qualities: [
      { quality: '480p', resolution: '480p', download_url: 'https://cdn.example.com/480.mp4' },
      { quality: '720p', resolution: '1280x720', download_url: 'https://cdn.example.com/720.mp4' },
    ],
  };

  it('picks exact requested quality when available (including 1080p)', () => {
    expect(pickDirectMp4Url(sampleWith1080, '1080p')).toBe('https://cdn.example.com/1080.mp4');
    expect(pickDirectMp4Url(sampleWith1080, '720p')).toBe('https://cdn.example.com/720.mp4');
    expect(pickDirectMp4Url(sampleWith1080, '480p')).toBe('https://cdn.example.com/480.mp4');
    expect(pickDirectMp4Url(sampleWith1080, '360p')).toBe('https://cdn.example.com/360.mp4');
  });

  it('picks highest and lowest available qualities', () => {
    expect(pickDirectMp4Url(sampleWith1080, 'highest')).toBe('https://cdn.example.com/1080.mp4');
    expect(pickDirectMp4Url(sampleWith1080, 'lowest')).toBe('https://cdn.example.com/360.mp4');
    expect(pickDirectMp4Url(sampleWithout1080, 'highest')).toBe('https://cdn.example.com/720.mp4');
    expect(pickDirectMp4Url(sampleWithout1080, 'lowest')).toBe('https://cdn.example.com/480.mp4');
  });

  it('falls back to the next available high quality when requested quality is unavailable', () => {
    expect(pickDirectMp4Url(sampleWithout1080, '1080p')).toBe('https://cdn.example.com/720.mp4');
    // When requested is lower than all available, picks lowest available rather than jumping to max
    expect(pickDirectMp4Url(sampleWithout1080, '360p')).toBe('https://cdn.example.com/480.mp4');
  });

  it('handles legacy hq/lq labels and empty/missing download_url entries', () => {
    const legacy: UnitVideoUrlResponse = {
      qualities: [
        { quality: 'lq', download_url: 'https://cdn.example.com/lq.mp4' },
        { quality: 'hq', download_url: 'https://cdn.example.com/hq.mp4' },
        { quality: '1080p', download_url: '' },
      ],
    };
    expect(selectVideoQuality(legacy, 'highest')?.download_url).toBe('https://cdn.example.com/hq.mp4');
    expect(selectVideoQuality(legacy, '1080p')?.download_url).toBe('https://cdn.example.com/hq.mp4');
    expect(selectVideoQuality(legacy, 'lowest')?.download_url).toBe('https://cdn.example.com/lq.mp4');
    expect(pickDirectMp4Url({ qualities: [] }, '720p')).toBeNull();
  });
});
