/** Messages between the side panel, background worker and content script. */
export type Message =
  | { type: 'DETECT' }
  | { type: 'FILL' }
  | { type: 'DETECT_RESULT'; adapter: string | null; fieldCount: number }
  | { type: 'FILL_RESULT'; filled: number; unfilled: number };
