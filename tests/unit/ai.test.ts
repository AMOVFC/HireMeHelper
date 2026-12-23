import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { gapsIn, limitsIn, overLimit } from '@/ai/checks';
import { applicantFacts, asLetter, buildMessages, draftAnswer } from '@/ai/draft';
import { letterPdf } from '@/ai/letterPdf';
import { chat, listModels } from '@/ai/ollama';
import type { OpenQuestion } from '@/apply/types';
import { emptyProfile } from '@/core/profile';

const job = { title: 'Engineer', company: 'Northwind', description: 'Kubernetes services.' };
const question = (over: Partial<OpenQuestion> = {}): OpenQuestion => ({
  id: 'q',
  type: 'short',
  target: 'text',
  label: 'Why us?',
  hint: '',
  required: true,
  answered: false,
  limits: {},
  ...over,
});

function profile() {
  const p = emptyProfile();
  p.contact = { ...p.contact, firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' };
  p.contact.phone = '555-0100';
  p.work = [
    { company: 'Acme', title: 'Intern', start: '2026-06', end: '2026-08', summary: 'APIs' },
  ];
  p.background = 'Built a chess engine.';
  p.savedAnswers = { 'Salary?': '100k' };
  return p;
}

/** An Ollama reply, cut into chunks at awkward places. */
function stream(lines: object[], chunk = 7): Response {
  const bytes = new TextEncoder().encode(lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += chunk) c.enqueue(bytes.slice(i, i + chunk));
        c.close();
      },
    }),
  );
}
const say = (content: string, done_reason = 'stop') =>
  stream([{ message: { content } }, { message: { content: '' }, done: true, done_reason }]);

afterEach(() => vi.unstubAllGlobals());

describe('limits and gaps', () => {
  it.each([
    ['Max 200 words', { words: 200 }],
    ['Answer in 100-150 words.', { words: 150 }],
    ['100 to 1,500 characters', { characters: 1500 }],
    ['At least 50 words', {}],
    ['at least 50 words, at most 300 words', { words: 300 }],
    ['In a few words', {}],
    ['Do you have 5 years of experience?', {}],
  ])('reads %s', (text, limits) => expect(limitsIn(text)).toEqual(limits));

  it('finds gaps and overruns', () => {
    expect(gapsIn('I led [ADD: team size] people at [Company Name].')).toEqual([
      '[ADD: team size]',
      '[Company Name]',
    ]);
    expect(gapsIn('Nothing missing')).toEqual([]);
    expect(overLimit('one two three', { words: 2 })).toMatch('3 words; the limit is 2');
    expect(overLimit('one two', { words: 2 })).toBeNull();
    expect(overLimit('abcdef', { characters: 5 })).toMatch('6 characters');
  });
});

describe('prompt', () => {
  it('leaves out contact details, EEO and saved answers', () => {
    const sent = JSON.stringify(buildMessages(question(), profile(), job));
    expect(sent).toContain('Built a chess engine.');
    expect(sent).toContain('Intern at Acme');
    expect(sent).not.toMatch(/ada@example|555-0100|100k|Decline/);
    expect(applicantFacts(emptyProfile())).toBe('');
  });

  it('applies a note to the draft on screen', () => {
    const m = buildMessages(question(), profile(), job, 'mention chess', 'Old draft');
    expect(m.map((x) => x.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(m[3]!.content).toContain('mention chess');
  });

  it('wraps letters once, even if the model adds its own greeting', () => {
    const wrapped = 'Dear Hiring Team,\n\nBody one.\n\nBody two.\n\nSincerely,\nAda Lovelace';
    expect(asLetter('Body one.\n\nBody two.', 'Ada Lovelace')).toBe(wrapped);
    expect(
      asLetter('Dear Northwind,\n\nBody one.\n\nBody two.\n\nBest regards,\nAda', 'Ada Lovelace'),
    ).toBe(wrapped);
    expect(asLetter('Best, I like Go.\nReally.', '')).toContain('Best, I like Go.\nReally.');
  });
});

describe('Ollama client', () => {
  it('joins a chunked stream, including split characters', async () => {
    vi.stubGlobal('fetch', async () =>
      stream([
        { message: { content: '<think>hm</think>Caf' } },
        { message: { content: 'é ☕' } },
        { message: { content: '' }, done: true, done_reason: 'stop' },
      ]),
    );
    const seen: string[] = [];
    const r = await chat({ model: 'm', messages: [], maxTokens: 9, onText: (t) => seen.push(t) });
    expect(r).toEqual({ text: 'Café ☕', truncated: false });
    expect(seen[0]).toBe('Caf');
  });

  it('reports each way it can fail', async () => {
    const run = () => chat({ model: 'm', messages: [], maxTokens: 9 });
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(run()).rejects.toMatchObject({ problem: 'not-running' });
    vi.stubGlobal('fetch', async () => new Response('', { status: 403 }));
    await expect(run()).rejects.toMatchObject({ problem: 'blocked' });
    vi.stubGlobal('fetch', async () => Response.json({ error: 'no such model' }, { status: 404 }));
    await expect(run()).rejects.toThrow('no such model');
    vi.stubGlobal('fetch', async () => stream([{ message: { content: 'half' } }]));
    await expect(run()).rejects.toThrow('before the draft was finished');
    vi.stubGlobal('fetch', async () => stream([{ error: 'out of memory' }]));
    await expect(run()).rejects.toThrow('out of memory');
  });

  it('notices a block that only POST requests hit', async () => {
    vi.stubGlobal('fetch', async (_: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? new Response('', { status: 403 })
        : Response.json({ models: [{ name: 'a', capabilities: ['completion'] }] }),
    );
    await expect(listModels()).rejects.toMatchObject({ problem: 'blocked' });
  });

  it('asks once for a shorter answer', async () => {
    const replies = ['one two three four five six seven eight nine ten eleven', 'one two'];
    const fetch = vi.fn(async () => say(replies.shift()!));
    vi.stubGlobal('fetch', fetch);
    const q = question({ limits: { words: 10 } });
    const r = await draftAnswer({ model: 'm', question: q, profile: profile(), job });
    expect(r.text).toBe('one two');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('cover letter PDF', () => {
  it('names the file and flows onto more pages', async () => {
    const file = await letterPdf(`It’s “fine” — naïve.\n\n${'word '.repeat(1500)}`, profile());
    expect(file.name).toBe('Ada_Lovelace_Cover_Letter.pdf');
    const pdf = await PDFDocument.load(await file.arrayBuffer());
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });

  it('says which characters it cannot print', async () => {
    await expect(letterPdf('Hello 你', profile())).rejects.toThrow('你');
  });
});
