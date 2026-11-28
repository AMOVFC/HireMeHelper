/** Messages between the side panel, background worker and content script. */
export type Message =
  | { type: 'DETECT' }
  | { type: 'FILL' }
  | { type: 'GET_RESUME' }
  | {
      type: 'DETECT_RESULT';
      adapter: string | null;
      fieldCount: number;
      step: string | null;
      multiStep: boolean;
    }
  | {
      type: 'FILL_RESULT';
      adapter: string;
      step: string | null;
      multiStep: boolean;
      filled: number;
      unfilled: number;
      /** null when this page has no resume upload (e.g. other Workday steps). */
      resumeAttached: boolean | null;
      /** Something the user must do next, shown instead of the usual summary. */
      notice?: string;
      /** Fields on the page the profile has no answer for. */
      noAnswer?: string[];
    }
  | { type: 'RESUME'; resume: { name: string; type: string; base64: string } | null };
