import { bestOption, candidatesFor, savedAnswerFor } from '@/core/answers';
import type { SiteCorrections } from '@/core/corrections';
import { attachFile, setInputValue, waitFor } from '@/core/dom';
import { DECLINE, type Profile, type ProfileKey } from '@/core/profile';
import { parseDate } from '@/core/dates';
import { normalize } from '@/matcher';
import { matchField } from '@/matcher/field';
import { hasSelection } from '../fill';
import { fillUntilItStays, type Pass } from '../settle';
import type { Adapter, FieldKind, FillOptions, ScannedField } from '../types';
import { selectRadio, setText } from '../widgets';

/**
 * Any other site. Fields are found by standard HTML (labels, ARIA, native controls), also
 * inside open shadow roots, and matched by their wording. It only runs on pages where the
 * user clicked the toolbar icon, and only claims pages that look like an application.
 */

const CONSENT =
  /\bterms\b|\bagree|consent|acknowledge|certify|attest|i confirm|privacy (policy|notice|statement)/i;
const OPT_IN =
  /\bsms\b|text message|opt.?in|newsletter|job alert|talent (community|network)|marketing/i;
const NOT_A_QUESTION = /captcha|honeypot|\bhp_|_gotcha|csrf|\bq\b|search|keyword/i;
const PLACEHOLDER =
  /^\s*[-–—]*\s*((please\s+)?(select|choose|pick)\b|(no answer|none selected|not selected)\s*[-–—]*\s*$)|^[\s\-–—.]*$/i;
const RESUME = /resume|résumé|\bcv\b|curriculum/i;
const NOT_RESUME = /cover|photo|picture|avatar|transcript|portfolio|certificat|letter/i;
const REPEATED = /preferred|legal|confirm|verify|re-?enter|repeat|retype/i;

/** Application forms embedded from a system that has its own adapter: that frame does the work. */
const EMBEDDED =
  'iframe[src*=".greenhouse.io/"], iframe[src*="jobs.lever.co/"], iframe[src*="jobs.ashbyhq.com/"], iframe[src*=".icims.com/"], iframe[src*=".avature.net/"], iframe[src*=".myworkdayjobs.com/"]';

type Root = Document | ShadowRoot;

export interface GenericField extends ScannedField {
  /** What the matcher chose on its own, before the user's correction. */
  guess: ProfileKey | null;
}

let corrections: SiteCorrections = {};

/** Scanning is synchronous, so the content script loads the site's corrections beforehand. */
export function setCorrections(next: SiteCorrections): void {
  corrections = next;
}

/** What each field got from us, so a corrected match can replace it. */
const ours = new WeakMap<Element, { key: ProfileKey | null; value: string; previous: string }>();

export const generic: Adapter = {
  name: 'generic',

  detect() {
    return true;
  },

  scanFields(dom) {
    if (dom.querySelector(EMBEDDED)) return [];
    const fields = scan(dom);
    // A login, search or newsletter box is not an application.
    const known = new Set(fields.map((f) => f.guess).filter(Boolean));
    const hasResume = fields.some((f) => f.kind === 'file');
    return known.size >= 3 || (hasResume && known.size >= 1) ? fields : [];
  },

  fill(dom, profile, options) {
    return fillUntilItStays(
      () => this.scanFields(dom) as GenericField[],
      (fields) => fillForm(fields, profile, options),
      (f) => !valueOf(f),
      options?.settleMs,
    );
  },

  async attachResume(dom, file) {
    const input = resumeInput(dom);
    if (!input) return false;
    if (input.files?.length) return true;
    return attachFile(input, file);
  },
};

// ---------------------------------------------------------------------------- scanning

function rootsOf(dom: Document): Root[] {
  const roots: Root[] = [dom];
  for (let i = 0; i < roots.length; i++) {
    for (const el of roots[i]!.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  return roots;
}

function scan(dom: Document): GenericField[] {
  const fields: GenericField[] = [];
  const seenKeys = new Set<ProfileKey>();
  for (const root of rootsOf(dom)) {
    const groups = new Set<string>();
    for (const el of root.querySelectorAll<HTMLElement>('input, select, textarea')) {
      const input = el as HTMLInputElement;
      const kind = kindOf(el);
      if (!kind || input.disabled || input.readOnly || isElsewhere(el)) continue;
      if (NOT_A_QUESTION.test(`${el.id} ${input.name}`)) continue;

      if (kind === 'file') {
        if (isResume(input)) fields.push(field(input, 'file', labelOf(input), null));
        continue;
      }
      if (kind === 'radio') {
        const group = groupOf(input);
        const id = input.name || `${groups.size}:${labelOf(input)}`;
        if (groups.has(id) || !(isShown(input) || group.some(isShown))) continue;
        groups.add(id);
        const choice = choiceField(group);
        if (choice) fields.push(choice);
        continue;
      }
      if (!isShown(el)) continue;

      const label = labelOf(el);
      if (OPT_IN.test(label)) continue;
      const guess = matchField({
        label,
        placeholder: input.placeholder,
        name: input.name,
        id: el.id,
        autocomplete: el.getAttribute('autocomplete') ?? '',
        section: sectionOf(el),
      });
      const f = field(el, kind, label || input.placeholder || input.name || el.id, guess);
      f.userOnly = input.type === 'password';
      // The same detail asked for twice is usually someone else's, unless it says "confirm".
      if (guess && /^(contact|name|legalName)\./.test(guess)) {
        if (seenKeys.has(guess) && !REPEATED.test(label)) f.guess = null;
        seenKeys.add(guess);
      }
      f.key = corrected(f.label, f.guess);
      fields.push(f);
    }
  }
  return fields;
}

function corrected(label: string, guess: ProfileKey | null): ProfileKey | null {
  const fix = corrections[normalize(label)];
  return fix === undefined ? guess : fix || null;
}

function field(
  el: HTMLElement,
  kind: FieldKind,
  label: string,
  guess: ProfileKey | null,
): GenericField {
  const raw = rawLabelOf(el);
  return {
    element: el,
    kind,
    label,
    guess,
    key: corrected(label, guess),
    required:
      el.hasAttribute('required') ||
      el.getAttribute('aria-required') === 'true' ||
      /\*\s*$|\(required\)/i.test(raw.trim()),
  };
}

function kindOf(el: HTMLElement): FieldKind | null {
  if (el instanceof HTMLSelectElement) return 'dropdown';
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  const type = (el as HTMLInputElement).type;
  if (type === 'file') return 'file';
  if (type === 'radio' || type === 'checkbox') return 'radio';
  if (type === 'date' || type === 'month') return 'date';
  if (!['text', 'email', 'tel', 'number', 'url', 'password', ''].includes(type)) return null;
  const role = el.getAttribute('role');
  return role === 'combobox' || el.getAttribute('aria-autocomplete') === 'list'
    ? 'combobox'
    : 'text';
}

/** Site search, navigation and footer sign-ups share the page with the form. */
function isElsewhere(el: Element): boolean {
  return !!el.closest('[role="search"], nav, footer, [aria-hidden="true"], [hidden]');
}

function isShown(el: HTMLElement): boolean {
  return el.checkVisibility?.({ visibilityProperty: true }) ?? true;
}

/** Radios or checkboxes that make up one question. */
function groupOf(input: HTMLInputElement): HTMLInputElement[] {
  if (!input.name) return [input];
  const root = input.getRootNode() as Root;
  return [
    ...root.querySelectorAll<HTMLInputElement>(
      `input[type="${input.type}"][name="${quoteAttr(input.name)}"]`,
    ),
  ].filter((i) => i.form === input.form);
}

function choiceField(group: HTMLInputElement[]): GenericField | null {
  const first = group[0]!;
  let box: HTMLElement = first.parentElement ?? first;
  while (!group.every((i) => box.contains(i)) && box.parentElement) box = box.parentElement;
  const single = group.length === 1;
  const set = first.closest<HTMLElement>('fieldset, [role="radiogroup"], [role="group"]');
  const owns = set && [...set.querySelectorAll('input')].every((i) => group.includes(i));
  // One box is its own question; several share the text around them.
  const question = owns
    ? named(set) || textBefore(box, group)
    : single
      ? ''
      : textBefore(box, group);
  const label = question || labelOf(first);
  const all = `${question} ${single ? labelOf(first) : ''}`;
  if (!label || OPT_IN.test(all)) return null;
  const guess = matchField({ label, section: sectionOf(set ?? box) });
  const f = field(owns ? set : box, 'radio', clean(label), guess);
  f.required =
    f.required ||
    group.some((i) => i.required || i.getAttribute('aria-required') === 'true') ||
    /\*\s*$/.test(label.trim());
  f.userOnly = single && CONSENT.test(all);
  return f;
}

function named(el: HTMLElement): string {
  const legend = el.querySelector('legend')?.textContent?.trim();
  return legend || referenced(el) || el.getAttribute('aria-label') || '';
}

function referenced(el: HTMLElement): string {
  const root = el.getRootNode() as Root;
  return (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? ownText(root.getElementById(id)) : ''))
    .join(' ')
    .trim();
}

function rawLabelOf(el: HTMLElement): string {
  const root = el.getRootNode() as Root;
  const byFor = el.id ? root.querySelector(`label[for="${quoteAttr(el.id)}"]`) : null;
  const text =
    ownText(byFor) ||
    referenced(el) ||
    el.getAttribute('aria-label')?.trim() ||
    ownText(el.closest('label'));
  if (text) return text;
  // Inside a web component, the label is often an attribute of its host element.
  const host = root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
  const onHost = host?.getAttribute('label') || (host && rawLabelOf(host));
  return onHost || textBefore(el, [el]);
}

function labelOf(el: HTMLElement): string {
  return clean(rawLabelOf(el));
}

function clean(label: string): string {
  return label
    .replace(/\u00a0/g, ' ')
    .replace(/[*✱]|\((required|optional)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[:\s]+$/, '');
}

/** Label text without the options of a <select> it wraps. */
function ownText(label: Element | null): string {
  if (!label) return '';
  const copy = label.cloneNode(true) as Element;
  copy.querySelectorAll('select, textarea, script, style').forEach((e) => e.remove());
  return copy.textContent?.trim() ?? '';
}

/** The nearest text above the control, as long as no other field sits in between. */
function textBefore(el: HTMLElement, own: HTMLElement[]): string {
  let node: HTMLElement | null = el;
  for (let up = 0; node && up < 4; up++) {
    for (let prev = node.previousSibling; prev; prev = prev.previousSibling) {
      if (prev instanceof Element) {
        if (/^(SCRIPT|STYLE)$/.test(prev.tagName)) continue;
        if (prev.matches('input:not([type="hidden"]), select, textarea')) return '';
        const inner = prev.querySelector('input:not([type="hidden"]), select, textarea');
        if (inner) return '';
      }
      const text = prev.textContent?.trim() ?? '';
      if (text) return text.length <= 300 ? text : '';
    }
    node = node.parentElement;
    const others = node?.querySelectorAll('input:not([type="hidden"]), select, textarea') ?? [];
    if ([...others].some((o) => !own.includes(o as HTMLElement))) return '';
  }
  return '';
}

/** Heading of the block a field is in, such as "Emergency contact". */
function sectionOf(el: HTMLElement): string {
  const legend = el.closest('fieldset')?.querySelector(':scope > legend')?.textContent ?? '';
  const block = el.closest('section, [role="group"]');
  const heading = block ? named(block as HTMLElement) || headingIn(block) : '';
  return `${legend} ${heading}`.trim().slice(0, 120);
}

const headingIn = (block: Element) => block.querySelector('h2, h3, h4, h5')?.textContent ?? '';

function isResume(input: HTMLInputElement): boolean {
  const own = `${input.id} ${input.name} ${labelOf(input)}`;
  if (RESUME.test(own)) return !/cover/i.test(own);
  if (NOT_RESUME.test(own)) return false;
  // Styled upload buttons: the words sit in the block around the hidden input.
  let node = input.parentElement;
  for (let up = 0; node && up < 4; up++, node = node.parentElement) {
    if (node.querySelectorAll('input[type="file"]').length > 1) return false;
    const text = node.textContent ?? '';
    if (text.length > 400) return false;
    if (NOT_RESUME.test(text)) return false;
    if (RESUME.test(text)) return true;
  }
  return false;
}

function resumeInput(dom: Document): HTMLInputElement | null {
  for (const root of rootsOf(dom))
    for (const input of root.querySelectorAll<HTMLInputElement>('input[type="file"]'))
      if (!input.disabled && isResume(input)) return input;
  return null;
}

/** For a double-quoted attribute selector. */
function quoteAttr(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

// ----------------------------------------------------------------------------- filling

function valueOf(f: GenericField): string {
  const el = f.element;
  if (f.kind === 'radio') return el.querySelector('input:checked') ? 'checked' : '';
  if (el instanceof HTMLSelectElement)
    return PLACEHOLDER.test(el.selectedOptions[0]?.textContent ?? '') || el.value === ''
      ? ''
      : el.value;
  // react-select shows the choice next to the input and leaves the input empty.
  if (hasSelection(el)) return 'chosen';
  return (el as HTMLInputElement).value.trim();
}

/** Clears an answer of ours that belonged to a match the user has since corrected. */
function takeBack(f: GenericField): void {
  const mine = ours.get(f.element);
  if (!mine || mine.key === f.key || valueOf(f) !== mine.value || f.kind === 'radio') return;
  if (mine.value === 'chosen') return; // no reliable way to empty these
  if (f.element instanceof HTMLSelectElement) setSelect(f.element, mine.previous);
  else setText(f.element as HTMLInputElement, mine.previous);
  ours.delete(f.element);
}

function setSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

async function fillForm(
  fields: GenericField[],
  profile: Profile,
  { comboboxTimeoutMs = 1500 }: FillOptions = {},
): Promise<Pass<GenericField>> {
  const done: GenericField[] = [];
  const unfilled: ScannedField[] = [];
  const noAnswer: string[] = [];
  for (const f of fields) {
    if (f.kind === 'file' || !f.element.isConnected) continue;
    takeBack(f);
    if (valueOf(f)) {
      done.push(f);
      continue;
    }
    let ok = false;
    if (!f.userOnly) {
      const answers = answersFor(f, profile);
      if (!answers.length && f.key) noAnswer.push(f.label);
      const previous = (f.element as HTMLInputElement).value ?? '';
      ok = answers.length > 0 && (await fillOne(f, answers, comboboxTimeoutMs));
      if (ok) ours.set(f.element, { key: f.key, value: valueOf(f), previous });
    }
    if (ok) done.push(f);
    else if (f.required) unfilled.push(f);
  }
  return { filled: done.length, done, unfilled, noAnswer };
}

function answersFor(f: GenericField, profile: Profile): string[] {
  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return fromProfile;
  if (corrections[normalize(f.label)] === '') return [];
  const saved = savedAnswerFor(f.label, profile);
  return saved ? [saved] : [];
}

async function fillOne(f: GenericField, answers: string[], timeoutMs: number): Promise<boolean> {
  switch (f.kind) {
    case 'dropdown': {
      const select = f.element as HTMLSelectElement;
      const texts = [...select.options].map((o) =>
        PLACEHOLDER.test(o.textContent ?? '') ? '' : (o.textContent ?? ''),
      );
      for (const a of answers) {
        const option = select.options[bestOption(a, texts)];
        if (!option) continue;
        setSelect(select, option.value);
        return true;
      }
      return false;
    }
    case 'radio': {
      const boxes = f.element.querySelectorAll<HTMLInputElement>('input');
      if (boxes.length > 1) return selectRadio(f.element, answers);
      // A lone box: tick it for yes. Unticked already means no.
      if (/^yes$/i.test(answers[0]!)) boxes[0]?.click();
      return /^(yes|no)$/i.test(answers[0]!);
    }
    case 'date': {
      const d = parseDate(answers[0]);
      const pad = (n: number) => String(n).padStart(2, '0');
      if (!d?.month) return false;
      const month = `${d.year}-${pad(d.month)}`;
      const isMonth = (f.element as HTMLInputElement).type === 'month';
      if (!isMonth && !d.day) return false; // don't invent a day
      setText(f.element as HTMLInputElement, isMonth ? month : `${month}-${pad(d.day!)}`);
      return true;
    }
    case 'combobox':
      return selectFromList(f.element as HTMLInputElement, answers, timeoutMs);
    default: {
      const input = f.element as HTMLInputElement;
      const max = input.maxLength;
      if (max > 0 && answers[0]!.length > max) return false;
      setText(input, answers[0]!);
      return input.value !== '';
    }
  }
}

/**
 * ARIA combobox: opens the list and clicks the option that fits. It types to search only if
 * the open list doesn't have it, because some lists pick whatever is nearest to the text
 * (Netflix's turned "Decline" into "No", 2026-12-23).
 */
async function selectFromList(
  input: HTMLInputElement,
  answers: string[],
  timeoutMs: number,
): Promise<boolean> {
  const root = input.getRootNode() as Root;
  const before = new Set(root.querySelectorAll('[role="option"]'));
  // Older react-select versions give their options an id but no role.
  const reactSelect = /(^| )(react-select-\S+)-placeholder/.exec(
    input.getAttribute('aria-describedby') ?? '',
  )?.[2];

  const optionsNow = (): HTMLElement[] => {
    if (reactSelect) {
      const own = `[id^="${reactSelect.replace(/["\\]/g, '\\$&')}-option-"]`;
      return [...root.querySelectorAll<HTMLElement>(own)];
    }
    const id = input.getAttribute('aria-controls') ?? input.getAttribute('aria-owns');
    const list = id ? root.getElementById(id) : null;
    return [...(list ?? root).querySelectorAll<HTMLElement>('[role="option"]')].filter(
      (o) => isShown(o) && (list || !before.has(o)),
    );
  };
  const find = (answer: string) => {
    const options = optionsNow();
    const texts = options.map((o) => o.textContent ?? '');
    return options[bestOption(answer, texts)] ?? null;
  };
  const take = async (pick: HTMLElement) => {
    const text = pick.textContent ?? '';
    for (const type of ['mousedown', 'mouseup', 'click'])
      pick.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
    // A list that stays open didn't take the click.
    const closed = () => !pick.isConnected || !isShown(pick) || hasSelection(input);
    if (!(await waitFor(closed, 500))) return false;
    // Whatever the box says now must be the option that was clicked.
    const shown = normalize(input.value);
    const chosen = normalize(text);
    // By whole words: "No" is not part of "Prefer not to say".
    return !shown || ` ${chosen} `.includes(` ${shown} `) || ` ${shown} `.includes(` ${chosen} `);
  };

  input.focus();
  input.click();
  await waitFor(() => optionsNow().length > 0 || null, Math.min(timeoutMs, 250));
  if (optionsNow().length === 0) {
    for (const type of ['keydown', 'keyup'])
      input.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'ArrowDown',
          code: 'ArrowDown',
          bubbles: true,
          cancelable: true,
        }),
      );
    await waitFor(() => optionsNow().length > 0 || null, Math.min(timeoutMs, 400));
  }
  for (const answer of answers) {
    const pick = find(answer);
    if (pick && (await take(pick))) return true;
  }

  const searchable = !input.readOnly && input.getAttribute('aria-readonly') !== 'true';
  // "Decline" is this extension's own wording, so there is nothing to search for.
  for (const answer of searchable ? answers.filter((a) => a !== DECLINE) : []) {
    setInputValue(input, answer);
    input.dispatchEvent(new KeyboardEvent('keyup', { key: answer.slice(-1), bubbles: true }));
    const pick = await waitFor(() => find(answer), timeoutMs);
    if (pick && (await take(pick))) return true;
  }
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
  );
  if (input.value) setInputValue(input, '');
  input.blur();
  return false;
}
