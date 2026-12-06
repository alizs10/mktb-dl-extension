import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export type TargetBrowser = 'chrome' | 'firefox';

export function getManifest(target: TargetBrowser) {
  const manifestBasePath = fileURLToPath(new URL('./manifest.base.json', import.meta.url));
  const base = JSON.parse(fs.readFileSync(manifestBasePath, 'utf8'));

  if (target === 'chrome') {
    return {
      ...base,
      manifest_version: 3,
      permissions: Array.from(new Set([...(base.permissions || []), 'sidePanel', 'offscreen'])),
      side_panel: {
        default_path: 'sidepanel.html',
      },
      background: {
        service_worker: 'background.js',
        type: 'module',
      },
    };
  }

  return {
    manifest_version: 2,
    name: base.name,
    version: base.version,
    description: base.description,
    permissions: Array.from(
      new Set([...(base.permissions || []), ...(base.host_permissions || [])]),
    ),
    browser_action: base.action,
    sidebar_action: {
      default_panel: 'sidepanel.html',
      default_title: 'Aure Maktabkhooneh Downloader',
      default_icon: {
        '16': 'icon-16.png',
        '32': 'icon-32.png',
      },
      open_at_install: false,
    },
    icons: base.icons,
    background: {
      scripts: ['background.js'],
    },
    browser_specific_settings: {
      gecko: {
        id: 'mktb-dl@auredev.ir',
        strict_min_version: '115.0',
      },
    },
  };
}
