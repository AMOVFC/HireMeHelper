import type { Profile, ProfileKey } from '@/core/profile';

export type FieldKind =
  | 'text'
  | 'textarea'
  /** react-select style combobox (Greenhouse). */
  | 'combobox'
  /** Button that opens a listbox (Workday). */
  | 'dropdown'
  /** Search-and-pick input with chips (Workday "prompt"). */
  | 'prompt'
  | 'radio'
  /** A pair of Yes/No buttons (Ashby). */
  | 'yesno'
  | 'checkbox'
  | 'date'
  | 'file';

export interface ScannedField {
  /** The field's main control, or its wrapper for radio groups and dates. */
  element: HTMLElement;
  kind: FieldKind;
  label: string;
  /** Profile key this field maps to, or null (then saved answers are tried by label). */
  key: ProfileKey | null;
  required: boolean;
  /** Consents and passwords: never answered for the user, only outlined when required. */
  userOnly?: boolean;
  /** Answered from the profile's work or education entries, so never drafted by AI. */
  noDraft?: boolean;
}

export interface FillResult {
  filled: number;
  /** Required fields that could not be answered. These get a red outline for the user. */
  unfilled: ScannedField[];
  /** Labels of fields that map to a profile field the profile leaves empty. */
  noAnswer?: string[];
}

export interface FillOptions {
  /** How long to wait for a dropdown's options to appear. */
  comboboxTimeoutMs?: number;
  /** Pause before checking that the answers are still there. */
  settleMs?: number;
}

/**
 * One module per applicant tracking system. Adapters fill the form and stop:
 * they never click Submit.
 */
export interface Adapter {
  name: string;
  detect(url: URL, dom: Document): boolean;
  scanFields(dom: Document): ScannedField[];
  fill(dom: Document, profile: Profile, options?: FillOptions): Promise<FillResult>;
  attachResume(dom: Document, file: File): Promise<boolean>;
  /** For multi-step forms: the step on screen, such as "My Experience". */
  describePage?(dom: Document): string | null;
  /** The user moves through steps themselves and clicks Fill on each one. */
  multiStep?: boolean;
  /**
   * The resume goes in before anything is typed:
   * - 'reload': uploading reloads the page and wipes typed answers (iCIMS). The first Fill
   *   uploads it; the next one fills.
   * - 'inline': the site reads the resume and pre-fills fields (Lever). Upload, wait for the
   *   site to finish, then fill what's still empty, in the same Fill.
   */
  resumeFirst?: 'reload' | 'inline';
  /** For resumeFirst adapters: whether this page already holds a resume. */
  hasResume?(dom: Document): boolean;
}
