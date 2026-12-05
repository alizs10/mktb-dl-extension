import browser from 'webextension-polyfill';
import { isChrome, isFirefox } from '@/lib/browser';
import type { BackgroundCommand } from '@/shared/messages';
import { DownloadManager } from './downloadManager';

const manager = new DownloadManager();

if (isChrome && typeof chrome !== 'undefined' && chrome.sidePanel?.setPanelBehavior) {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

if (isFirefox) {
  const nativeBrowser = (
    globalThis as unknown as {
      browser?: {
        action?: { onClicked?: { addListener: (cb: () => void) => void } };
        browserAction?: { onClicked?: { addListener: (cb: () => void) => void } };
        sidebarAction?: {
          toggle?: () => Promise<void>;
          open?: () => Promise<void>;
        };
      };
    }
  ).browser;

  const toggleSidebar = () => {
    const sidebar = nativeBrowser?.sidebarAction;
    if (!sidebar) return;
    if (typeof sidebar.toggle === 'function') {
      void sidebar.toggle();
    } else {
      void sidebar.open?.();
    }
  };

  nativeBrowser?.browserAction?.onClicked?.addListener(toggleSidebar);
  nativeBrowser?.action?.onClicked?.addListener(toggleSidebar);
}

async function syncActiveTab() {
  try {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab?.url) {
      await manager.refreshForTab(tab.id ?? null, tab.url);
    }
  } catch {
    // Ignore tab query errors
  }
}

browser.tabs.onActivated.addListener(() => {
  void syncActiveTab();
});

browser.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
    void manager.refreshForTab(tab.id ?? null, tab.url ?? '');
  }
});

browser.runtime.onConnect.addListener((port) => {
  if (port.name === 'sidepanel') {
    manager.attachPort(port);
    void syncActiveTab();
  }
});

browser.runtime.onMessage.addListener((rawMessage: unknown) => {
  const msg = rawMessage as BackgroundCommand | undefined;
  if (!msg || typeof msg !== 'object') return undefined;

  switch (msg.type) {
    case 'GET_STATE':
      return Promise.resolve(manager.getState());
    case 'REFRESH_ACTIVE_TAB':
      return syncActiveTab().then(() => manager.getState());
    case 'START_QUEUE':
      return manager.startQueue(msg.payload).then(() => ({ ok: true }));
    case 'PAUSE_QUEUE':
      return manager.pauseQueue().then(() => ({ ok: true }));
    case 'RESUME_QUEUE':
      return manager.resumeQueue().then(() => ({ ok: true }));
    case 'CANCEL_QUEUE':
      return manager.cancelQueue().then(() => ({ ok: true }));
    case 'RETRY_FAILED':
      return manager.retryFailed(msg.payload).then(() => ({ ok: true }));
    case 'RETRY_UNIT':
      return manager.retryUnit(msg.unitId, msg.payload).then(() => ({ ok: true }));
    case 'CLEAR_COMPLETED_CACHE':
      return manager.clearCompletedCache(msg.courseId).then(() => ({ ok: true }));
    case 'RESOLVE_UNIT_SIZES':
      return manager.resolveUnitSizes(msg.courseId, msg.unitIds, msg.quality).then(() => ({ ok: true }));
    case 'EXPORT_DOWNLOAD_LINKS':
      return manager.exportDownloadLinks(msg.payload);
    default:
      return undefined;
  }
});
