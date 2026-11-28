/** Messages between the side panel, background worker and content script. */
export type Message =
  | { type: 'DETECT' }
  | { type: 'FILL' }
  | { type: 'GET_RESUME' }
  | { type: 'DETECT_RESULT'; adapter: string | null; fieldCount: number }
  | {
      type: 'FILL_RESULT';
      adapter: string;
      filled: number;
      unfilled: number;
      resumeAttached: boolean;
    }
  | { type: 'RESUME'; resume: { name: string; type: string; base64: string } | null };
