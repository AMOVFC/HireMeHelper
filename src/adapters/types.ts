import type { Profile, ProfileKey } from '@/core/profile';

export type FieldKind = 'text' | 'textarea' | 'combobox' | 'file';

export interface ScannedField {
  element: HTMLInputElement | HTMLTextAreaElement;
  kind: FieldKind;
  label: string;
  /** Profile key this field maps to, or null (then saved answers are tried by label). */
  key: ProfileKey | null;
  required: boolean;
}

export interface FillResult {
  filled: number;
  /** Required fields that could not be answered. These get a red outline for the user. */
  unfilled: ScannedField[];
}

export interface FillOptions {
  /** How long to wait for a dropdown's options to appear. */
  comboboxTimeoutMs?: number;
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
}
