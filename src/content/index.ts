import { findAdapter } from '@/adapters/registry';
import type { Adapter } from '@/adapters/types';
import { fromBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadProfile } from '@/core/storage';

const MARK = 'data-hiremehelper-unfilled';

chrome.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
  const adapter = findAdapter(new URL(location.href), document);
  // With all_frames on, every frame hears the message. Only the frame holding the form
  // answers, so an embedded Greenhouse iframe wins over its host page.
  if (!adapter || adapter.scanFields(document).length === 0) return false;

  if (msg.type === 'DETECT') {
    sendResponse({
      type: 'DETECT_RESULT',
      adapter: adapter.name,
      fieldCount: adapter.scanFields(document).length,
      step: adapter.describePage?.(document) ?? null,
    } satisfies Message);
    return false;
  }

  if (msg.type === 'FILL') {
    fill(adapter).then(sendResponse, (err) => {
      console.error('[HireMeHelper] fill failed', err);
      sendResponse(undefined);
    });
    return true; // async response
  }
  return false;
});

async function fill(adapter: Adapter): Promise<Message> {
  for (const el of document.querySelectorAll<HTMLElement>(`[${MARK}]`)) {
    el.style.outline = '';
    el.removeAttribute(MARK);
  }

  const profile = await loadProfile();
  const result = await adapter.fill(document, profile);

  // null: this page has no upload field (e.g. most Workday steps), so there's nothing to report.
  let resumeAttached: boolean | null = null;
  if (document.querySelector('input[type="file"]')) {
    resumeAttached = false;
    const res = (await chrome.runtime.sendMessage({ type: 'GET_RESUME' } satisfies Message)) as
      Message | undefined;
    if (res?.type === 'RESUME' && res.resume) {
      const { name, type, base64 } = res.resume;
      resumeAttached = await adapter.attachResume(
        document,
        new File([fromBase64(base64)], name, { type }),
      );
    }
  }

  for (const f of result.unfilled) {
    const target =
      f.element.closest<HTMLElement>('.select__control, [data-automation-id^="formField-"]') ??
      f.element;
    target.style.outline = '2px solid #e5484d';
    target.setAttribute(MARK, '');
  }

  return {
    type: 'FILL_RESULT',
    adapter: adapter.name,
    step: adapter.describePage?.(document) ?? null,
    filled: result.filled,
    unfilled: result.unfilled.length,
    resumeAttached,
  };
}
