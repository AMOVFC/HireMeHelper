/**
 * Notices when the user presses Submit, to log the application. It only listens: the
 * extension never presses the button and never delays or blocks it.
 */
const SUBMIT = /^(submit|send)( (my|your|this|the))?( (job )?application)?( now)?$/i;
/** Only the final button when it belongs to the form itself; elsewhere it opens the form. */
const APPLY = /^(apply|apply now|complete application|finish application)$/i;

export function submitButton(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const button = target.closest<HTMLElement>('button, input[type="submit"], [role="button"], a');
  if (!button) return null;
  const text = ((button as HTMLInputElement).value || button.textContent || '')
    .replace(/[^\p{L}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (SUBMIT.test(text)) return button;
  const form = button.closest('form');
  return APPLY.test(text) && form && form.querySelectorAll('input:not([type="hidden"])').length >= 3
    ? button
    : null;
}

/** Whether the browser itself would stop this submission over an empty or invalid field. */
export function isBlocked(button: HTMLElement): boolean {
  const form = button.closest('form');
  return !!form && !form.noValidate && form.querySelector(':invalid') !== null;
}

/**
 * Calls `onSubmit` when the user submits, then `onRejected` if the page answers with field
 * errors instead of accepting it.
 */
export function watchSubmit(
  doc: Document,
  onSubmit: () => void,
  onRejected: () => void,
  settleMs = 2500,
): void {
  doc.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted) return; // a script's click, not the user's
      const button = submitButton(e.composedPath()[0] ?? e.target);
      if (!button || (button as HTMLButtonElement).disabled || isBlocked(button)) return;
      const url = doc.location.href;
      onSubmit();
      setTimeout(() => {
        const errors = doc.querySelector('[aria-invalid="true"]');
        if (errors && button.isConnected && doc.location.href === url) onRejected();
      }, settleMs);
    },
    true,
  );
}
