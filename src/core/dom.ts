import { bestOption } from './answers';

/**
 * Sets a value the way React expects: through the native setter, then input and change
 * events. Assigning `el.value` directly is ignored by React-controlled inputs.
 */
export function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export async function waitFor<T>(
  fn: () => T | null | undefined,
  timeoutMs: number,
  intervalMs = 50,
): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() >= end) return null;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

export interface ComboboxOptions {
  /** Type the answer to filter options (needed for long or remote lists like cities). */
  typeToSearch: boolean;
  timeoutMs: number;
}

/**
 * Picks an option in a react-select style combobox. Options are found by id
 * `react-select-<input id>-option-<n>`, which Greenhouse's job-boards forms use.
 *
 * Learned on live Greenhouse forms (2026-11-28): the menu only opens once a key-up or
 * mouse-up arrives, so every press sends key-down and key-up. Moving down with ArrowDown
 * is unreliable, so a match in first place is taken with Enter and any other with a click.
 */
export async function selectComboboxOption(
  input: HTMLInputElement,
  wanted: string,
  options: ComboboxOptions,
): Promise<boolean> {
  // Some forms swap a dropdown for a new copy when it is first touched (William Blair's
  // Degree, 2026-12-23), so a copy that has left the page is followed to its replacement.
  for (let tries = 0; ; tries++) {
    const current = liveCopy(input);
    if (await tryOption(current, wanted, options)) return true;
    if (current.isConnected || tries === 2) return false;
  }
}

/** The element itself, or the one that took its place (same id) if the page replaced it. */
export function liveCopy<T extends HTMLElement>(el: T): T {
  if (el.isConnected || !el.id) return el;
  return (el.ownerDocument.getElementById(el.id) as T | null) ?? el;
}

async function tryOption(
  input: HTMLInputElement,
  wanted: string,
  { typeToSearch, timeoutMs }: ComboboxOptions,
): Promise<boolean> {
  const doc = input.ownerDocument;
  const optionSelector = `[id^="react-select-${quoteAttr(input.id)}-option-"]`;

  input.focus();
  if (typeToSearch) {
    setInputValue(input, wanted);
    input.dispatchEvent(
      new KeyboardEvent('keyup', { key: wanted.slice(-1), bubbles: true, cancelable: true }),
    );
  } else {
    press(input, 'ArrowDown');
  }

  const options = await waitFor(() => {
    const found = [...doc.querySelectorAll<HTMLElement>(optionSelector)];
    return found.length > 0 || !input.isConnected ? found : null;
  }, timeoutMs);
  if (!options?.length) {
    if (typeToSearch) setInputValue(input, '');
    return false;
  }

  const index = bestOption(
    wanted,
    options.map((o) => o.textContent ?? ''),
  );
  const choice = options[index];
  if (!choice) {
    press(input, 'Escape');
    if (typeToSearch) setInputValue(input, '');
    return false;
  }

  // The first option has focus when the menu opens, so Enter takes it.
  // Any other option, or an Enter that didn't register, gets a full click.
  const settle = Math.max(Math.min(timeoutMs, 500), 50);
  if (index === 0) {
    press(input, 'Enter');
    if (await waitFor(() => !choice.isConnected, settle)) return true;
  }
  click(choice);
  if (await waitFor(() => !choice.isConnected, settle)) return true;

  press(input, 'Escape');
  return false;
}

function press(el: HTMLElement, key: string): void {
  for (const type of ['keydown', 'keyup']) {
    el.dispatchEvent(new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }));
  }
}

function click(el: HTMLElement): void {
  for (const type of ['mousedown', 'mouseup', 'click']) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }
}

/** Puts a file into a file input, the same way a drag-and-drop would. */
export function attachFile(input: HTMLInputElement, file: File): boolean {
  if (typeof DataTransfer === 'undefined') return false;
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return input.files?.length === 1;
}

/** Text of the label for a control: <label for>, aria-labelledby, then aria-label. */
export function labelFor(el: HTMLElement): string {
  const doc = el.ownerDocument;
  const byFor = el.id ? doc.querySelector(`label[for="${quoteAttr(el.id)}"]`) : null;
  const labelledBy = el.getAttribute('aria-labelledby');
  const byAria = labelledBy ? doc.getElementById(labelledBy.split(' ')[0] ?? '') : null;
  const text = byFor?.textContent ?? byAria?.textContent ?? el.getAttribute('aria-label') ?? '';
  return text.replace(/\*\s*$/, '').trim();
}

export function isRequired(el: HTMLElement): boolean {
  return el.getAttribute('aria-required') === 'true' || el.hasAttribute('required');
}

/** Escapes a value for use inside a double-quoted CSS attribute selector. */
function quoteAttr(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}
