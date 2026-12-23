import { generic, setCorrections, type GenericField } from '@/adapters/generic';
import { findAdapter } from '@/adapters/registry';
import type { Adapter } from '@/adapters/types';
import { applicationId, companyFrom, loadApplications, type Application } from '@/applications/log';
import { watchSubmit } from '@/applications/watch';
import { findJob, jobIn } from '@/apply/job';
import { attachCoverLetter, findQuestions, insertAnswer } from '@/apply/questions';
import type { JobInfo } from '@/apply/types';
import { loadCorrections } from '@/core/corrections';
import { fromBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadProfile } from '@/core/storage';

const MARK = 'data-hiremehelper-unfilled';

// Injected on demand into other sites, where a second click would add a second copy.
const page = globalThis as { hireMeHelperLoaded?: boolean };
if (!page.hireMeHelperLoaded) {
  page.hireMeHelperLoaded = true;
  start();
}

/** Sites without an adapter get the generic one; the script only runs there when asked to. */
const adapterHere = (): Adapter => findAdapter(new URL(location.href), document) ?? generic;

function start() {
  chrome.runtime.onMessage.addListener(onMessage);
  watchSubmit(
    document,
    () => logIfApplication('submitted'),
    () => logIfApplication('filled', true),
  );
}

function onMessage(
  msg: Message,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean {
  const adapter = adapterHere();
  // With all_frames on, every frame hears the message. Only the frame holding the form
  // answers, so an embedded form's iframe wins over its host page.
  if (adapter.scanFields(document).length === 0) return false;

  if (msg.type === 'DETECT') {
    const found = {
      type: 'DETECT_RESULT' as const,
      adapter: adapter.name,
      fieldCount: adapter.scanFields(document).length,
      step: adapter.describePage?.(document) ?? null,
      multiStep: !!adapter.multiStep,
    };
    submittedBefore().then(
      (submitted) => sendResponse({ ...found, submitted } satisfies Message),
      () => sendResponse({ ...found, submitted: null } satisfies Message),
    );
    return true;
  }

  if (msg.type === 'GET_FIELDS') {
    if (adapter !== generic) return false;
    getFields().then(sendResponse, () => sendResponse(undefined));
    return true;
  }

  if (msg.type === 'FILL') {
    fill(adapter).then(sendResponse, (err) => {
      console.error('[HireMeHelper] fill failed', err);
      sendResponse(undefined);
    });
    return true; // async response
  }

  if (msg.type === 'GET_QUESTIONS') {
    getQuestions(adapter).then(sendResponse, (err) => {
      console.error('[HireMeHelper] reading questions failed', err);
      sendResponse(undefined);
    });
    return true;
  }

  if (msg.type === 'INSERT_ANSWER' || msg.type === 'ATTACH_COVER_LETTER') {
    insert(adapter, msg).then(sendResponse, (err) => {
      console.error('[HireMeHelper] insert failed', err);
      sendResponse(undefined);
    });
    return true;
  }
  return false;
}

async function getFields(): Promise<Message> {
  setCorrections(await loadCorrections(location.host));
  const fields = (generic.scanFields(document) as GenericField[])
    .filter((f) => f.kind !== 'file' && !f.userOnly && f.label)
    .map(({ label, key, guess }) => ({ label, key, guess }));
  return { type: 'FIELDS', host: location.host, fields };
}

// ---------------------------------------------------------------- application tracker

async function submittedBefore(): Promise<string | null> {
  const id = applicationId(location.href);
  const past = (await loadApplications()).find((a) => a.id === id);
  return past?.status === 'submitted' ? past.date : null;
}

/** What Fill found out about the job, ready for when Submit leaves no time to look. */
let known: { id: string; job: JobInfo } | null = null;

function logApplication(status: Application['status'], undo = false) {
  const id = applicationId(location.href);
  const adapter = adapterHere();
  const info = known?.id === id ? known.job : (jobIn(document) ?? { title: '', company: '' });
  const entry: Application = {
    id,
    url: location.href,
    site: adapter === generic ? location.hostname : adapter.name,
    title: info.title || (adapter.multiStep ? '' : headingOf(document)),
    company: info.company || companyFrom(location.href),
    status,
    date: new Date().toISOString(),
  };
  void chrome.runtime
    .sendMessage({ type: 'LOG_APPLICATION', entry, undo } satisfies Message)
    .catch(() => {}); // The extension was reloaded under this page.
}

const headingOf = (dom: Document) =>
  (dom.querySelector('h1')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);

/** Submit buttons exist on other pages too. Multi-step systems end on one without fields. */
function logIfApplication(status: Application['status'], undo = false) {
  const adapter = adapterHere();
  const id = applicationId(location.href);
  if (known?.id === id || adapter.multiStep || adapter.scanFields(document).length > 0)
    logApplication(status, undo);
}

let job: { url: string; info: Promise<JobInfo> } | null = null;

/** The panel asks again on every page change, so the job is looked up once per address. */
function jobHere(): Promise<JobInfo> {
  if (job?.url !== location.href) {
    job = { url: location.href, info: findJob(document, new URL(location.href)) };
  }
  return job.info;
}

async function getQuestions(adapter: Adapter): Promise<Message> {
  const url = location.href;
  // DOM elements can't travel in a message.
  const questions = findQuestions(adapter, document, await loadProfile()).map((q) => ({
    ...q,
    element: undefined,
  }));
  const info = questions.length ? await jobHere() : { title: '', company: '', description: '' };
  return { type: 'QUESTIONS', url, job: info, questions };
}

async function insert(
  adapter: Adapter,
  msg: Extract<Message, { type: 'INSERT_ANSWER' | 'ATTACH_COVER_LETTER' }>,
): Promise<Message> {
  if (msg.url !== location.href) return { type: 'INSERT_RESULT', result: 'gone' };
  const q = findQuestions(adapter, document, await loadProfile()).find((x) => x.id === msg.id);
  const result =
    msg.type === 'INSERT_ANSWER'
      ? insertAnswer(q, msg.text)
      : await attachCoverLetter(
          q,
          new File([fromBase64(msg.base64)], msg.name, { type: 'application/pdf' }),
        );
  if (q && result === 'ok') {
    const marked = q.element.closest<HTMLElement>(`[${MARK}]`);
    if (marked) {
      marked.style.outline = '';
      marked.removeAttribute(MARK);
    }
  }
  return { type: 'INSERT_RESULT', result };
}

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
  if (adapter === generic) setCorrections(await loadCorrections(location.host));
  const result = await adapter.fill(document, profile);
  if (result.filled > 0) {
    void jobHere().then((job) => {
      known = { id: applicationId(location.href), job };
      logApplication('filled');
    });
  }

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
