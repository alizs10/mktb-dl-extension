import { defineConfig, type UserConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export function getFirefoxBackgroundConfig(): UserConfig {
  return {
    define: {
      'import.meta.env.VITE_TARGET_BROWSER': JSON.stringify('firefox'),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    publicDir: false,
    build: {
      outDir: process.env.OUT_DIR || 'dist/firefox',
      emptyOutDir: false,
      lib: {
        entry: fileURLToPath(new URL('./src/background/index.ts', import.meta.url)),
        name: 'MktbDlBackground',
        formats: ['iife'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  };
}

export default defineConfig(getFirefoxBackgroundConfig());
