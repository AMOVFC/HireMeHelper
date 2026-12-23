import contentScript from '@/content/injected.ts?script&iife';
import { logApplication } from '@/applications/log';
import { toBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadResume } from '@/core/resume';

// Clicking the toolbar icon opens the side panel. It is opened from here rather than by
// Chrome (openPanelOnActionClick), because only a click that reaches the extension grants
// activeTab, which is what lets it fill a site it has no standing permission for.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(console.error);

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  // Before any await: Chrome only opens the panel while it is handling the click.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
  void inject(tab.id);
});

/** Puts the filler into the page. Pages it already runs in ignore the second copy. */
async function inject(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: [contentScript],
    });
  } catch {
    return false; // Not granted here, or a page no extension may touch.
  }
  // The panel may have looked before the script was in.
  await chrome.runtime.sendMessage({ type: 'PAGE_READY' } satisfies Message).catch(() => {});
  return true;
}

chrome.runtime.onMessage.addListener((msg: Message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;

  // Content scripts live in the job site's origin and can't open the extension's
  // IndexedDB, so they ask here for the resume.
  if (msg.type === 'GET_RESUME') {
    loadResume()
      .then((r) =>
        sendResponse({
          type: 'RESUME',
          resume: r ? { name: r.name, type: r.type, base64: toBase64(r.data) } : null,
        } satisfies Message),
      )
      .catch(() => sendResponse({ type: 'RESUME', resume: null } satisfies Message));
    return true;
  }

  if (msg.type === 'INJECT') {
    void inject(msg.tabId).then((ok) => sendResponse(ok));
    return true;
  }

  // Written here because the page may be gone a moment after Submit.
  if (msg.type === 'LOG_APPLICATION') {
    logApplication(msg.entry, msg.undo).then(
      () => sendResponse(true),
      () => sendResponse(false),
    );
    return true;
  }
  return false;
});
