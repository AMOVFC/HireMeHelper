/** Messages between the side panel, background worker and content script. */
export type Message =
  | { type: 'DETECT' }
  | { type: 'FILL' }
  | { type: 'GET_RESUME' }
  | { type: 'DETECT_RESULT'; adapter: string | null; fieldCount: number; step: string | null }
  | {
      type: 'FILL_RESULT';
      adapter: string;
      step: string | null;
      filled: number;
      unfilled: number;
      /** null when this page has no resume upload (e.g. other Workday steps). */
      resumeAttached: boolean | null;
    }
  | { type: 'RESUME'; resume: { name: string; type: string; base64: string } | null };
