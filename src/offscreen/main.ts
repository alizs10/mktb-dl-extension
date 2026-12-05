interface OffscreenMessage {
  target?: string;
  type?: string;
  content?: string;
  mimeType?: string;
  url?: string;
}

chrome.runtime.onMessage.addListener((rawMessage: unknown, _sender, sendResponse) => {
  const msg = rawMessage as OffscreenMessage | undefined;
  if (!msg || msg.target !== 'offscreen') return false;

  if (msg.type === 'CREATE_BLOB_URL' && typeof msg.content === 'string') {
    const mime = msg.mimeType || 'text/html';
    const blob = new Blob([msg.content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    sendResponse({ url });
    return false;
  }

  if (msg.type === 'REVOKE_BLOB_URL' && typeof msg.url === 'string') {
    try {
      URL.revokeObjectURL(msg.url);
    } catch {
      // Ignore revoke errors
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
