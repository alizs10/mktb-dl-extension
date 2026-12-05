import { build as viteBuild, defineConfig, type Plugin, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getManifest, type TargetBrowser } from './manifest.config.ts';
import { getFirefoxBackgroundConfig } from './vite.config.firefox-bg.ts';

function collectWatchFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectWatchFiles(fullPath));
    } else if (entry.isFile() && !entry.name.includes('.test.')) {
      files.push(fullPath);
    }
  }
  return files;
}

export default defineConfig(({ mode }) => {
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

  const firefoxBackgroundPlugin = (): Plugin => ({
    name: 'vite-plugin-firefox-background',
    buildStart() {
      if (!this.meta.watchMode) return;
      const rootDir = fileURLToPath(new URL('.', import.meta.url));
      for (const relDir of ['src/background', 'src/api', 'src/shared', 'src/lib']) {
        for (const file of collectWatchFiles(path.join(rootDir, relDir))) {
          this.addWatchFile(file);
        }
      }
    },
    async closeBundle(error?: Error) {
      if (error) return;
      await viteBuild({
        ...getFirefoxBackgroundConfig(),
        configFile: false,
        mode,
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

  const plugins: PluginOption[] = [react(), tailwindcss(), manifestPlugin(target)];
  if (target === 'firefox') {
    plugins.push(firefoxBackgroundPlugin());
  }

  return {
    plugins,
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
