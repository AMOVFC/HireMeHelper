import type { ProfileKey } from '@/core/profile';
import { QUESTION_PATTERNS, SYNONYMS } from './synonyms';

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[*:()?.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Maps a field label to a profile key: short labels by synonym, then full questions
 * (work authorization, sponsorship) by pattern. Fuzzy matching and per-site corrections
 * land in Phase 4.
 */
export function matchLabel(label: string): ProfileKey | null {
  const n = normalize(label);
  for (const [key, words] of Object.entries(SYNONYMS) as [ProfileKey, string[]][]) {
    if (words.some((w) => n === w || n.startsWith(`${w} `))) return key;
  }
  for (const [pattern, key] of QUESTION_PATTERNS) {
    if (pattern.test(n)) return key;
  }
  return null;
}
