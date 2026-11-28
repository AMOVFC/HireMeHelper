import type { Adapter } from '../types';

// Phase 2 (Dec 8 to 21): real implementation plus fixture tests.
export const greenhouse: Adapter = {
  name: 'greenhouse',
  detect(url) {
    return /(^|\.)greenhouse\.io$/.test(url.hostname);
  },
  scanFields() {
    return [];
  },
  async fill() {
    return { filled: 0, unfilled: [] };
  },
  async attachResume() {
    return false;
  },
};
