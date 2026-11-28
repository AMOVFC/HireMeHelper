import { findAdapter } from '@/adapters/registry';
import { loadProfile } from '@/core/storage';
import type { Message } from '@/core/messages';

chrome.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
  const adapter = findAdapter(new URL(location.href), document);

  if (msg.type === 'DETECT') {
    const fieldCount = adapter?.scanFields(document).length ?? 0;
    sendResponse({ type: 'DETECT_RESULT', adapter: adapter?.name ?? null, fieldCount });
    return false;
  }

  if (msg.type === 'FILL' && adapter) {
    loadProfile()
      .then((profile) => adapter.fill(document, profile))
      .then((r) => {
        for (const f of r.unfilled) f.element.style.outline = '2px solid #e5484d';
        sendResponse({ type: 'FILL_RESULT', filled: r.filled, unfilled: r.unfilled.length });
      });
    return true; // async response
  }
  return false;
});
