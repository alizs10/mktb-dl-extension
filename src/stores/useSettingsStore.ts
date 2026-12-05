import { create } from 'zustand';
import browser from 'webextension-polyfill';
import { isValidQualityOption } from '@/shared/quality';
import type { DownloaderSettings, QualityOption, ThemeMode } from '@/shared/types';

export const SETTINGS_STORAGE_KEY = 'mktb_dl_settings_v2';

export const DEFAULT_SETTINGS: DownloaderSettings = {
  quality: '720p',
  downloadCaptions: true,
  downloadAttachments: true,
  includeExercises: true,
  includeTextsAndAudio: true,
  skipExisting: true,
  maxConcurrent: 3,
  theme: 'dark',
};

function applyTheme(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.setAttribute('data-accent', 'default');
}

interface SettingsStore {
  settings: DownloaderSettings;
  loaded: boolean;
  init: () => Promise<void>;
  setQuality: (quality: QualityOption) => Promise<void>;
  setDownloadCaptions: (downloadCaptions: boolean) => Promise<void>;
  setDownloadAttachments: (downloadAttachments: boolean) => Promise<void>;
  setIncludeExercises: (includeExercises: boolean) => Promise<void>;
  setIncludeTextsAndAudio: (includeTextsAndAudio: boolean) => Promise<void>;
  setSkipExisting: (skipExisting: boolean) => Promise<void>;
  setMaxConcurrent: (maxConcurrent: number) => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  init: async () => {
    try {
      const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
      const saved = (stored[SETTINGS_STORAGE_KEY] as Partial<DownloaderSettings>) ?? {};
      const merged: DownloaderSettings = {
        ...DEFAULT_SETTINGS,
        ...saved,
        quality: isValidQualityOption(saved.quality) ? saved.quality : DEFAULT_SETTINGS.quality,
        downloadCaptions:
          typeof saved.downloadCaptions === 'boolean'
            ? saved.downloadCaptions
            : DEFAULT_SETTINGS.downloadCaptions,
        downloadAttachments:
          typeof saved.downloadAttachments === 'boolean'
            ? saved.downloadAttachments
            : DEFAULT_SETTINGS.downloadAttachments,
        includeExercises:
          typeof saved.includeExercises === 'boolean'
            ? saved.includeExercises
            : DEFAULT_SETTINGS.includeExercises,
        includeTextsAndAudio:
          typeof saved.includeTextsAndAudio === 'boolean'
            ? saved.includeTextsAndAudio
            : DEFAULT_SETTINGS.includeTextsAndAudio,
        skipExisting:
          typeof saved.skipExisting === 'boolean'
            ? saved.skipExisting
            : DEFAULT_SETTINGS.skipExisting,
        maxConcurrent: Math.max(
          1,
          Math.min(10, Number(saved.maxConcurrent) || DEFAULT_SETTINGS.maxConcurrent),
        ),
      };
      applyTheme(merged.theme);
      set({ settings: merged, loaded: true });
    } catch {
      applyTheme(DEFAULT_SETTINGS.theme);
      set({ loaded: true });
    }
  },
  setQuality: async (quality) => {
    const next = { ...get().settings, quality };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setDownloadCaptions: async (downloadCaptions) => {
    const next = { ...get().settings, downloadCaptions };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setDownloadAttachments: async (downloadAttachments) => {
    const next = { ...get().settings, downloadAttachments };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setIncludeExercises: async (includeExercises) => {
    const next = { ...get().settings, includeExercises };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setIncludeTextsAndAudio: async (includeTextsAndAudio) => {
    const next = { ...get().settings, includeTextsAndAudio };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setSkipExisting: async (skipExisting) => {
    const next = { ...get().settings, skipExisting };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setMaxConcurrent: async (maxConcurrent) => {
    const clamped = Math.max(1, Math.min(10, Math.round(maxConcurrent)));
    const next = { ...get().settings, maxConcurrent: clamped };
    set({ settings: next });
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
  setTheme: async (theme) => {
    const next = { ...get().settings, theme };
    set({ settings: next });
    applyTheme(next.theme);
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  },
}));
