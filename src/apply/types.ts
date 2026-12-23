import type { Limits } from '@/ai/checks';

/** A question on the page that needs writing rather than a stored answer. */
export interface OpenQuestion {
  /** Finds the same field again when a draft is inserted. */
  id: string;
  type: 'short' | 'coverLetter';
  /** 'file': the form only takes an upload, so the text is attached as a PDF. */
  target: 'text' | 'file';
  label: string;
  /** Help text shown with the question. */
  hint: string;
  required: boolean;
  answered: boolean;
  limits: Limits;
}

export interface JobInfo {
  title: string;
  company: string;
  description: string;
}
