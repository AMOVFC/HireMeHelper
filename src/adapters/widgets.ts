/**
 * Drivers for form controls shared by adapters. The dropdown, prompt and date helpers
 * follow Workday's quirks as open-source Workday fillers verified them on live tenants in
 * Oct–Nov 2026 (see docs/adapters/workday.md); text, radio and checkbox helpers are generic.
 */
import { bestOption } from '@/core/answers';
import { setInputValue, waitFor } from '@/core/dom';

export interface WidgetOptions {
  timeoutMs: number;
}

/** Text or textarea: native setter, input/change, then blur so Workday commits it. */
export function setText(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.focus();
  setInputValue(el, value);
  el.blur();
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

/** A Workday dropdown shows "Select One" (or nothing) until something is picked. */
export function dropdownHasValue(button: HTMLElement): boolean {
  const text = (button.textContent ?? '').trim();
  return text !== '' && !/^select one$/i.test(text);
}

/**
 * Dropdown: a button with aria-haspopup=listbox. Clicking it opens the listbox named by
 * aria-controls; its options are li[role=option], filled in a moment later.
 * Tries each candidate in order and clicks the first that fits.
 */
export async function selectDropdown(
  button: HTMLElement,
  candidates: string[],
  { timeoutMs }: WidgetOptions,
): Promise<boolean> {
  const doc = button.ownerDocument;
  // Some tenants' buttons don't name their list (aria-controls), and the page also holds
  // listboxes of picked chips (selectedItemList). On a live NVIDIA form the Degree button
  // read the Field of Study chips as its options. So only a list that opens now counts.
  const isChipList = (el: Element) => el.getAttribute('data-automation-id') === 'selectedItemList';
  const before = new Set(doc.querySelectorAll('[role="listbox"]'));
  button.click();
  const options = await waitFor(() => {
    const id = button.getAttribute('aria-controls');
    const named = id ? doc.getElementById(id) : null;
    const opened = [...doc.querySelectorAll('[role="listbox"]')].filter(
      (l) => !before.has(l) && !isChipList(l),
    );
    const root = named ?? opened[opened.length - 1] ?? null;
    const found = root ? [...root.querySelectorAll<HTMLElement>('[role="option"]')] : [];
    return found.length > 0 ? found : null;
  }, timeoutMs);
  if (!options) return false;

  const texts = options.map((o) => o.textContent ?? '');
  for (const answer of candidates) {
    const i = bestOption(answer, texts);
    const option = options[i];
    if (option) {
      option.click();
      return true;
    }
  }
  // Nothing fits: close the list without choosing.
  button.click();
  return false;
}

/**
 * Workday checks keyCode on Enter, and `new KeyboardEvent` leaves keyCode at 0,
 * so it is forced here.
 */
function pressEnter(el: HTMLElement): void {
  for (const type of ['keydown', 'keyup']) {
    const ev = new KeyboardEvent(type, {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(ev, 'keyCode', { get: () => 13 });
    Object.defineProperty(ev, 'which', { get: () => 13 });
    el.dispatchEvent(ev);
  }
}

/** Chips already picked in a prompt field. */
export function promptChips(wrapper: HTMLElement): string[] {
  return [...wrapper.querySelectorAll('[data-automation-id="selectedItem"]')].map((c) =>
    (c.textContent ?? '').trim(),
  );
}

/**
 * Prompt (search-and-pick): type, press Enter, and pick from the results
 * ([data-automation-id=promptOption]). Results can be categories: clicking one shows its
 * children, so a second pick is made among them. Ignores results that are already chips.
 */
export async function selectPrompt(
  wrapper: HTMLElement,
  input: HTMLInputElement,
  candidates: string[],
  { timeoutMs }: WidgetOptions,
): Promise<boolean> {
  const doc = input.ownerDocument;
  const before = promptChips(wrapper).length;
  // Picked chips use the same promptOption markup as search results (seen on a live NVIDIA
  // form, where "United States of America (+1)" in Country Phone Code was taken for a result
  // of "How did you hear"). Only rows in the open list count.
  const results = (): HTMLElement[] | null => {
    const chips = new Set(promptChips(wrapper));
    const popup = [
      ...doc.querySelectorAll<HTMLElement>(
        '[data-automation-id="activeListContainer"] [data-automation-id="promptOption"]',
      ),
    ];
    const rows = popup.length
      ? popup
      : [...doc.querySelectorAll<HTMLElement>('[data-automation-id="promptOption"]')].filter(
          (o) =>
            !o.closest(
              '[data-automation-id="selectedItem"], [data-automation-id="selectedItemList"]',
            ),
        );
    const found = rows.filter((o) => !chips.has((o.textContent ?? '').trim()));
    return found.length > 0 ? found : null;
  };

  for (const answer of candidates) {
    input.focus();
    setInputValue(input, answer);
    pressEnter(input);
    let options: HTMLElement[] | null = await waitFor(results, timeoutMs);
    if (!options) continue;

    // Up to two levels: a category, then the item inside it.
    for (let depth = 0; depth < 2 && options; depth++) {
      const texts = options.map((o) => o.textContent ?? '');
      // The only result after a search is the one Workday matched, even if worded differently.
      const i = options.length === 1 ? 0 : bestOption(answer, texts);
      const option: HTMLElement | undefined = options[i];
      if (!option) break;
      const clicked: string | null = option.textContent;
      option.click();
      const chosen = await waitFor(() => promptChips(wrapper).length > before, 400);
      if (chosen) return true;
      // Not chosen yet: it was a category. Wait for its children.
      options = await waitFor((): HTMLElement[] | null => {
        const next = results();
        return next && next[0]?.textContent !== clicked ? next : null;
      }, timeoutMs);
    }
  }
  setInputValue(input, '');
  return false;
}

/**
 * Radio group, or a group of checkboxes used as one choice (Workday's disability form):
 * click the option whose label best matches.
 */
export function selectRadio(wrapper: HTMLElement, candidates: string[]): boolean {
  const radios = [
    ...wrapper.querySelectorAll<HTMLInputElement>('input[type="radio"], input[type="checkbox"]'),
  ];
  const labels = radios.map((r) => radioLabel(r));
  for (const answer of candidates) {
    const radio = radios[bestOption(answer, labels)];
    if (radio) {
      if (!radio.checked) radio.click();
      return true;
    }
  }
  return false;
}

function radioLabel(radio: HTMLInputElement): string {
  const doc = radio.ownerDocument;
  const label = radio.id ? doc.querySelector(`label[for="${radio.id}"]`) : null;
  const text = label?.textContent ?? radio.closest('label')?.textContent ?? '';
  if (text.trim()) return text;
  // Workday's Yes/No radios carry "true"/"false" values.
  return radio.value === 'true' ? 'Yes' : radio.value === 'false' ? 'No' : radio.value;
}

export function setCheckbox(box: HTMLInputElement, checked: boolean): void {
  if (box.checked !== checked) box.click();
}

export interface DateParts {
  year: number;
  month?: number;
  day?: number;
}

/**
 * Parses the date formats people write: "2025-06", "2025/06", "06/2025", "6-2025",
 * "June 2025", "Jun, 2025", "2025". Returns null for blanks and words like "Present".
 */
export function parseDate(text: string | undefined): DateParts | null {
  const t = (text ?? '').trim();
  if (!t) return null;
  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
  ];
  const ok = (year: number, month?: number, day?: number): DateParts | null =>
    month !== undefined && (month < 1 || month > 12)
      ? null
      : { year, ...(month !== undefined ? { month } : {}), ...(day !== undefined ? { day } : {}) };
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(t);
  if (m) return ok(+m[1]!, +m[2]!, m[3] ? +m[3] : undefined);
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(t);
  if (m) return ok(+m[2]!, +m[1]!);
  m = /^([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(t);
  if (m) {
    const month = months.indexOf(m[1]!.toLowerCase()) + 1;
    if (month > 0) return ok(+m[2]!, month);
  }
  m = /^(\d{4})$/.exec(t);
  if (m) return ok(+m[1]!);
  return null;
}

/** Types digits one key at a time, with keyCode set (Workday's spinbuttons read keys). */
function typeDigits(input: HTMLInputElement, digits: string): void {
  input.focus();
  for (const ch of digits) {
    const code = 48 + Number(ch);
    for (const type of ['keydown', 'keypress', 'keyup']) {
      const ev = new KeyboardEvent(type, {
        key: ch,
        code: `Digit${ch}`,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(ev, 'keyCode', { get: () => code });
      Object.defineProperty(ev, 'which', { get: () => code });
      input.dispatchEvent(ev);
    }
  }
  input.blur();
}

/**
 * Date sections: Year first, then month and day, each re-queried, because setting the
 * year re-renders the section and wipes a month set before it. Bare numbers ("6", not "06").
 * Workday states the result in a hidden "current value is 1/2025" note; if it still shows
 * the placeholder, the digits are typed key by key instead. Returns false when the field
 * needs a month the date doesn't have, or the value didn't take.
 */
export async function setDate(wrapper: HTMLElement, date: DateParts): Promise<boolean> {
  const part = (name: string) =>
    wrapper.querySelector<HTMLInputElement>(
      `input[data-automation-id$="dateSection${name}-input"]`,
    );
  const pause = () => new Promise((r) => setTimeout(r, 50));
  if (!part('Year')) return false;
  if (part('Month') && date.month === undefined) return false;
  if (part('Day') && date.day === undefined) return false;

  const steps: Array<[string, number | undefined]> = [
    ['Year', date.year],
    ['Month', date.month],
    ['Day', date.day],
  ];
  for (const [name, value] of steps) {
    const input = part(name);
    if (!input || value === undefined) continue;
    setText(input, String(value));
    await pause();
  }

  const note = () =>
    [...wrapper.querySelectorAll('[id^="helpText-"]')].find((n) =>
      /current value is/i.test(n.textContent ?? ''),
    );
  const took = () => {
    const n = note();
    if (n) return !/\b(MM|DD|YYYY)\b/.test(n.textContent ?? '');
    return steps.every(
      ([name, v]) => v === undefined || !part(name) || part(name)!.value.trim() !== '',
    );
  };
  if (took()) return true;

  for (const [name, value] of steps) {
    const input = part(name);
    if (!input || value === undefined) continue;
    typeDigits(input, String(value));
    await pause();
  }
  return took();
}

export function dateHasValue(wrapper: HTMLElement): boolean {
  const year = wrapper.querySelector<HTMLInputElement>(
    'input[data-automation-id$="dateSectionYear-input"]',
  );
  return !!year?.value.trim();
}
