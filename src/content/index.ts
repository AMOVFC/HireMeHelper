import { findAdapter } from '@/adapters/registry';
import type { Adapter } from '@/adapters/types';
import { fromBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadProfile } from '@/core/storage';

const MARK = 'data-hiremehelper-unfilled';

chrome.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
  const adapter = findAdapter(new URL(location.href), document);
  // With all_frames on, every frame hears the message. Only the frame holding the form
  // answers, so an embedded form's iframe wins over its host page.
  if (!adapter || adapter.scanFields(document).length === 0) return false;

  if (msg.type === 'DETECT') {
    sendResponse({
      type: 'DETECT_RESULT',
      adapter: adapter.name,
      fieldCount: adapter.scanFields(document).length,
      step: adapter.describePage?.(document) ?? null,
      multiStep: !!adapter.multiStep,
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

/** Fetches the stored resume from the background worker and hands it to the adapter. */
async function attachStoredResume(adapter: Adapter): Promise<boolean> {
  const res = (await chrome.runtime.sendMessage({ type: 'GET_RESUME' } satisfies Message)) as
    Message | undefined;
  if (res?.type !== 'RESUME' || !res.resume) return false;
  const { name, type, base64 } = res.resume;
  return adapter.attachResume(document, new File([fromBase64(base64)], name, { type }));
}

async function fill(adapter: Adapter): Promise<Message> {
  for (const el of document.querySelectorAll<HTMLElement>(`[${MARK}]`)) {
    el.style.outline = '';
    el.removeAttribute(MARK);
  }
  const base = {
    type: 'FILL_RESULT' as const,
    adapter: adapter.name,
    step: adapter.describePage?.(document) ?? null,
    multiStep: !!adapter.multiStep,
  };
  const hasUpload = !!document.querySelector('input[type="file"]');

  // Sites where uploading the resume reloads the page: upload first, fill on the next click.
  if (adapter.resumeFirst === 'reload' && hasUpload && !adapter.hasResume?.(document)) {
    if (await attachStoredResume(adapter)) {
      return {
        ...base,
        filled: 0,
        unfilled: 0,
        resumeAttached: true,
        notice:
          'Resume uploaded. This site reloads the page with it; when it’s back, click Fill again to fill the rest.',
      };
    }
  }

  // Sites that read the resume and pre-fill from it: upload (the adapter waits for the
  // site to finish), then fill only what's still empty.
  let resumeAttached: boolean | null = null;
  if (adapter.resumeFirst === 'inline' && hasUpload) {
    resumeAttached = await attachStoredResume(adapter);
  }

  const profile = await loadProfile();
  const result = await adapter.fill(document, profile);

  // null: this page has no upload field (e.g. most Workday steps), so there's nothing to report.
  if (hasUpload && resumeAttached === null) {
    resumeAttached =
      adapter.resumeFirst === 'reload'
        ? (adapter.hasResume?.(document) ?? false)
        : await attachStoredResume(adapter);
  }

  for (const f of result.unfilled) {
    const target =
      f.element.closest<HTMLElement>(
        '.select__control, [data-automation-id^="formField-"], .iCIMS_TableRow, .application-question',
      ) ?? f.element;
    target.style.outline = '2px solid #e5484d';
    target.setAttribute(MARK, '');
  }

  return {
    ...base,
    filled: result.filled,
    unfilled: result.unfilled.length,
    resumeAttached,
    noAnswer: [...new Set(result.noAnswer ?? [])],
  };
}
