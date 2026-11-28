import { toBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadResume } from '@/core/resume';

// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

// Content scripts live in the job site's origin and can't open the extension's
// IndexedDB, so they ask here for the resume.
chrome.runtime.onMessage.addListener((msg: Message, sender, sendResponse) => {
  if (msg.type !== 'GET_RESUME' || sender.id !== chrome.runtime.id) return false;
  loadResume()
    .then((r) =>
      sendResponse({
        type: 'RESUME',
        resume: r ? { name: r.name, type: r.type, base64: toBase64(r.data) } : null,
      } satisfies Message),
    )
    .catch(() => sendResponse({ type: 'RESUME', resume: null } satisfies Message));
  return true;
});
