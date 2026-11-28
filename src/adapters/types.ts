import type { Profile, ProfileKey } from '@/core/profile';

export interface ScannedField {
  element: HTMLElement;
  label: string;
  /** Profile key this field maps to, or null if unknown. */
  key: ProfileKey | null;
  required: boolean;
}

export interface FillResult {
  filled: number;
  /** Fields that could not be answered. These get a red outline for the user. */
  unfilled: ScannedField[];
}

/**
 * One module per applicant tracking system. Adapters fill the form and stop:
 * they never click Submit.
 */
export interface Adapter {
  name: string;
  detect(url: URL, dom: Document): boolean;
  scanFields(dom: Document): ScannedField[];
  fill(dom: Document, profile: Profile): Promise<FillResult>;
  attachResume(dom: Document, file: File): Promise<boolean>;
}
