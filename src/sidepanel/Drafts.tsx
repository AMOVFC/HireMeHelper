import { useEffect, useRef, useState } from 'react';
import { countWords, gapsIn, overLimit } from '@/ai/checks';
import { draftAnswer, MAX_JOB } from '@/ai/draft';
import { loadAiSettings, type AiSettings } from '@/ai/settings';
import type { InsertResult } from '@/apply/questions';
import type { JobInfo, OpenQuestion } from '@/apply/types';
import { toBase64 } from '@/core/encoding';
import type { Message } from '@/core/messages';
import { loadProfile } from '@/core/storage';
import { sendToActiveTab } from './tab';

interface Draft {
  text: string;
  /** What the user asked for, e.g. "mention my robotics project". */
  note: string;
  message: string;
  inserted: boolean;
}

const EMPTY: Draft = { text: '', note: '', message: '', inserted: false };

type Page = Extract<Message, { type: 'QUESTIONS' }>;

const INSERT_PROBLEMS: Record<Exclude<InsertResult, 'ok'>, string> = {
  gone: 'That field isn’t on the page anymore. Go back to the page this was written for.',
  unconfirmed:
    'The page got the file but doesn’t show it. Check there, and attach the downloaded PDF yourself if it’s missing.',
  occupied: 'That box already has text. Clear it on the page first, then insert.',
};

/** Lists the page's open questions and drafts answers with the user's own Ollama. */
export function Drafts({ pageVersion }: { pageVersion: number }) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  // Kept by page address, so switching tabs doesn't lose drafts.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [jobText, setJobText] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let stale = false;
    void Promise.all([loadAiSettings(), sendToActiveTab({ type: 'GET_QUESTIONS' })]).then(
      ([s, res]) => {
        if (stale) return;
        setSettings(s);
        setPage(res?.type === 'QUESTIONS' ? res : null);
      },
    );
    return () => {
      stale = true;
    };
  }, [pageVersion]);

  // Turning AI on in the options page shows up here without reopening the panel.
  useEffect(() => {
    const reload = () => void loadAiSettings().then(setSettings);
    chrome.storage.local.onChanged.addListener(reload);
    return () => chrome.storage.local.onChanged.removeListener(reload);
  }, []);

  if (!page || !settings) return null;
  const keyOf = (q: OpenQuestion) => `${page.url} ${q.id}`;
  const questions = page.questions.filter((q) => !q.answered || drafts[keyOf(q)]);
  if (questions.length === 0) return null;

  const patch = (key: string, change: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [key]: { ...(all[key] ?? EMPTY), ...change } }));

  if (!settings.enabled) {
    return (
      <p className="hint">
        {questions.length === 1 ? 'One question needs' : `${questions.length} questions need`} a
        written answer. Turn on AI drafting in Edit profile to draft{' '}
        {questions.length === 1 ? 'it' : 'them'} with Ollama on this computer.
      </p>
    );
  }

  const job: JobInfo = { ...page.job, description: jobText[page.url] ?? page.job.description };

  async function write(q: OpenQuestion) {
    const key = keyOf(q);
    const previous = drafts[key]?.text ?? '';
    const controller = new AbortController();
    abort.current = controller;
    setWorking(key);
    patch(key, { message: 'Waiting for the model. The first draft can take a minute.' });
    try {
      const profile = await loadProfile();
      if (!profile.background.trim() && !profile.work.length) {
        patch(key, {
          message: 'Add work experience or background in Edit profile first, so drafts have facts.',
        });
        return;
      }
      const { text, truncated } = await draftAnswer({
        model: settings!.model,
        question: q,
        profile,
        job,
        note: drafts[key]?.note,
        previous,
        signal: controller.signal,
        onText: (t) => patch(key, { text: t, message: 'Writing…', inserted: false }),
      });
      patch(key, {
        text,
        message: truncated ? 'The model ran out of room, so the end may be missing.' : '',
        inserted: false,
      });
    } catch (e) {
      patch(key, {
        text: previous,
        message: controller.signal.aborted ? 'Stopped.' : (e as Error).message,
      });
    } finally {
      setWorking(null);
    }
  }

  async function insert(q: OpenQuestion) {
    const key = keyOf(q);
    const { url } = page!;
    const text = drafts[key]!.text;
    try {
      const res =
        q.target === 'file'
          ? await makePdf(text).then(async (file) =>
              sendToActiveTab({
                type: 'ATTACH_COVER_LETTER',
                url,
                id: q.id,
                name: file.name,
                base64: toBase64(await file.arrayBuffer()),
              }),
            )
          : await sendToActiveTab({ type: 'INSERT_ANSWER', url, id: q.id, text });
      const result = res?.type === 'INSERT_RESULT' ? res.result : 'gone';
      if (result === 'ok') {
        patch(key, {
          inserted: true,
          message: q.target === 'file' ? 'Attached. Check it on the page.' : 'Inserted.',
        });
      } else patch(key, { message: INSERT_PROBLEMS[result] });
    } catch (e) {
      patch(key, { message: (e as Error).message });
    }
  }

  async function download(q: OpenQuestion) {
    const key = keyOf(q);
    try {
      const file = await makePdf(drafts[key]!.text);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) {
      patch(key, { message: (e as Error).message });
    }
  }

  return (
    <section aria-label="Written answers">
      <h2>Written answers</h2>
      <p className="hint">
        Drafts can be wrong. Check every claim before you insert one. Pay, visa and similar legal
        questions are left to you.
      </p>
      <details open={!page.job.description}>
        <summary>
          {job.description
            ? `Job: ${job.title || 'description found'}`
            : 'Paste the job description'}
        </summary>
        <textarea
          aria-label="Job description"
          rows={8}
          placeholder="No description found on this page. Paste it here for better drafts."
          value={job.description}
          onChange={(e) => setJobText((all) => ({ ...all, [page.url]: e.target.value }))}
        />
        {job.description.length > MAX_JOB && (
          <p className="hint">
            Long description: only the first {MAX_JOB.toLocaleString()} characters are used.
          </p>
        )}
      </details>
      {questions.map((q) => {
        const key = keyOf(q);
        const draft = drafts[key] ?? EMPTY;
        const busy = working === key;
        const gaps = gapsIn(draft.text);
        const over = overLimit(draft.text, q.limits);
        return (
          <article className="draft" key={key}>
            <h3>
              {q.label}
              {q.required && ' *'}
              {q.target === 'file' && ' (attached as a PDF)'}
            </h3>
            {draft.text && (
              <>
                <textarea
                  aria-label={`Draft: ${q.label}`}
                  rows={q.type === 'coverLetter' ? 14 : 7}
                  value={draft.text}
                  readOnly={busy}
                  onChange={(e) =>
                    patch(key, { text: e.target.value, message: '', inserted: false })
                  }
                />
                <p className={over ? 'warning' : 'hint'}>
                  {over ? `Too long: ${over}.` : `${countWords(draft.text)} words`}
                </p>
                {gaps.length > 0 && !busy && (
                  <p className="warning">Fill in or remove before inserting: {gaps.join(' ')}</p>
                )}
              </>
            )}
            <input
              aria-label={`Note for the draft: ${q.label}`}
              placeholder="Optional: what to mention or change"
              value={draft.note}
              onChange={(e) => patch(key, { note: e.target.value })}
            />
            <div className="buttons">
              {busy ? (
                <button onClick={() => abort.current?.abort()}>Stop</button>
              ) : (
                <button onClick={() => void write(q)} disabled={working !== null}>
                  {draft.text ? 'Draft again' : 'Draft'}
                </button>
              )}
              {draft.text && !busy && (
                <button
                  className="primary"
                  disabled={gaps.length > 0 || draft.inserted}
                  onClick={() => void insert(q)}
                >
                  {q.target === 'file' ? 'Attach PDF' : 'Insert'}
                </button>
              )}
              {draft.text && !busy && q.target === 'file' && (
                <button onClick={() => void download(q)}>Download PDF</button>
              )}
            </div>
            {draft.message && <p role="status">{draft.message}</p>}
          </article>
        );
      })}
    </section>
  );
}

/** pdf-lib is large, so it loads only when a letter is made. */
async function makePdf(text: string): Promise<File> {
  const { letterPdf } = await import('@/ai/letterPdf');
  return letterPdf(text, await loadProfile());
}
