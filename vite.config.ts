import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { getManifest, type TargetBrowser } from './manifest.config.ts';

export default defineConfig(() => {
  const target: TargetBrowser =
    process.env.TARGET_BROWSER === 'firefox' ? 'firefox' : 'chrome';

  const manifestPlugin = (targetBrowser: TargetBrowser): Plugin => ({
    name: 'vite-plugin-extension-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(getManifest(targetBrowser), null, 2) + '\n',
      });
    },
  });

  const input: Record<string, string> =
    target === 'chrome'
      ? {
          sidepanel: 'sidepanel.html',
          background: 'src/background/index.ts',
          offscreen: 'offscreen.html',
        }
      : {
          sidepanel: 'sidepanel.html',
        };

  return {
    plugins: [react(), tailwindcss(), manifestPlugin(target)],
    define: {
      'import.meta.env.VITE_TARGET_BROWSER': JSON.stringify(target),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      outDir: process.env.OUT_DIR || `dist/${target}`,
      emptyOutDir: true,
      modulePreload: false,
      rollupOptions: {
        input,
        output: {
          entryFileNames: (chunk) => {
            if (chunk.name === 'background') return 'background.js';
            return 'assets/[name].js';
          },
        },
      },
    },
  };
});
