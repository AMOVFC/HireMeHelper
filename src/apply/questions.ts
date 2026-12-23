import type { Adapter, ScannedField } from '@/adapters/types';
import { setText } from '@/adapters/widgets';
import { limitsIn, type Limits } from '@/ai/checks';
import { savedAnswerFor } from '@/core/answers';
import { attachFile, isRequired, labelFor, waitFor } from '@/core/dom';
import type { Profile } from '@/core/profile';
import type { OpenQuestion } from './types';

const COVER_LETTER = /cover[\s_-]*letter|motivation(al)? letter/i;
const RESUME = /resume|résumé|\bcv\b/i;

/** Legal, pay and demographic questions: an invented answer could do real harm. */
const USER_ONLY =
  /sponsor|\bvisa\b|authori[sz]ed to work|work authori[sz]|citizen|immigration|salary|compensation|\bpay\b|wage|gender|\bsex\b|\brace\b(?! condition)|ethnic|veteran|disabilit|accommodat|religio|sexual orientation|pronoun|criminal|convict|felony|clearance|date of birth|\bage\b|social security|non-?compete|signature/i;

/** Single-line boxes are mostly names and links; only these openings ask for prose. */
const ASKS_FOR_PROSE =
  /^(please\s+)?(why|describe|explain|tell us|tell me|share|summari[sz]e|in (a|one|two|\d)|what (interests|excites|attracts|motivates|draws|makes|is your experience|are you)|how (would|do|have|has) you)\b/i;

const CONTAINER =
  '[data-field-path], .application-question, .application-additional, .field-wrapper, [data-automation-id^="formField-"], .iCIMS_TableRow, .fieldSpec';

type TextControl = HTMLInputElement | HTMLTextAreaElement;

export interface FoundQuestion extends OpenQuestion {
  element: TextControl;
}

/** Open questions on the page, in form order, then an upload-only cover letter. */
export function findQuestions(adapter: Adapter, dom: Document, profile: Profile): FoundQuestion[] {
  const found: FoundQuestion[] = [];
  for (const field of adapter.scanFields(dom)) {
    const q = textQuestion(field, profile);
    if (q) found.push(q);
  }
  const upload = coverLetterInput(dom);
  if (upload) {
    found.push({
      id: idOf(upload, 'cover letter'),
      type: 'coverLetter',
      target: 'file',
      label: 'Cover letter',
      hint: '',
      required:
        isRequired(upload) ||
        upload.closest('[role="group"]')?.getAttribute('aria-required') === 'true',
      answered: (upload.files?.length ?? 0) > 0,
      limits: {},
      element: upload,
    });
  }
  return found;
}

function textQuestion(field: ScannedField, profile: Profile): FoundQuestion | null {
  if (field.noDraft || field.key || (field.kind !== 'textarea' && field.kind !== 'text'))
    return null;
  const element = field.element as TextControl;
  const hint = hintFor(element, field.label);
  const letter = COVER_LETTER.test(`${field.label} ${hint}`);
  if (!letter) {
    if (!field.label || USER_ONLY.test(field.label)) return null;
    if (field.kind === 'text' && !ASKS_FOR_PROSE.test(field.label)) return null;
    if (savedAnswerFor(field.label, profile) !== null) return null;
  }
  return {
    id: idOf(element, field.label),
    type: letter ? 'coverLetter' : 'short',
    target: 'text',
    label: field.label || 'Cover letter',
    hint,
    required: field.required,
    answered: element.value.trim() !== '',
    limits: limitsFor(element, `${field.label} ${hint}`),
    element,
  };
}

function idOf(el: HTMLElement, label: string): string {
  return `${el.id || el.getAttribute('name') || ''}|${label}`;
}

function limitsFor(el: TextControl, text: string): Limits {
  const limits = limitsIn(text);
  // maxLength is -1 when the page sets none.
  if (el.maxLength > 0) limits.characters = Math.min(el.maxLength, limits.characters ?? Infinity);
  return limits;
}

function hintFor(el: TextControl, label: string): string {
  const around = el.closest(CONTAINER)?.textContent ?? '';
  const text = `${around.replace(label, ' ')} ${el.placeholder.replace(/^type here\W*$/i, '')}`
    .replace(/\s+/g, ' ')
    .replace(/^[\s*✱]+/, '')
    .trim();
  return text.length <= 600 ? text : '';
}

/** The cover letter upload, never the resume one. */
export function coverLetterInput(dom: Document): HTMLInputElement | null {
  for (const input of dom.querySelectorAll<HTMLInputElement>('input[type="file"]')) {
    const own = `${input.id} ${input.name}`;
    if (RESUME.test(own)) continue;
    if (COVER_LETTER.test(own)) return input;
    const group = input.closest('[role="group"][aria-labelledby]');
    const label = [
      labelFor(input),
      group && dom.getElementById(group.getAttribute('aria-labelledby')!)?.textContent,
      input
        .closest(CONTAINER)
        ?.querySelector('.ashby-application-form-question-title, .application-label, legend, label')
        ?.textContent,
    ].join(' ');
    if (COVER_LETTER.test(label) && !RESUME.test(label)) return input;
  }
  return null;
}

export type InsertResult = 'ok' | 'gone' | 'occupied' | 'unconfirmed';

/** Texts this page got from a draft, so a newer draft may replace them. */
const inserted = new WeakMap<Element, string>();

/** Puts a draft in its field. Text the user typed there is never replaced. */
export function insertAnswer(q: FoundQuestion | undefined, text: string): InsertResult {
  if (!q || q.target !== 'text') return 'gone';
  const current = q.element.value;
  if (current.trim() && inserted.get(q.element) !== current) return 'occupied';
  setText(q.element, text);
  inserted.set(q.element, q.element.value);
  return 'ok';
}

/**
 * Attaches the letter, then looks for it on the page: Greenhouse uploads the file at once and
 * empties the input, so a failed upload would otherwise go unnoticed.
 */
export async function attachCoverLetter(
  q: FoundQuestion | undefined,
  file: File,
  timeoutMs = 6000,
): Promise<InsertResult> {
  if (!q || q.target !== 'file') return 'gone';
  const input = q.element as HTMLInputElement;
  const doc = input.ownerDocument;
  if (!attachFile(input, file)) return 'gone';
  await new Promise((r) => setTimeout(r, Math.min(300, timeoutMs)));
  const shown = await waitFor(
    () =>
      (input.isConnected && input.files?.[0]?.name === file.name) ||
      (doc.body.textContent ?? '').includes(file.name),
    timeoutMs,
  );
  return shown ? 'ok' : 'unconfirmed';
}
