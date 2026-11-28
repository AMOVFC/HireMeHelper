import type { ProfileKey } from '@/core/profile';
import { SYNONYMS } from './synonyms';

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[*:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Exact synonym match for now. Fuzzy matching and per-site corrections land in Phase 4. */
export function matchLabel(label: string): ProfileKey | null {
  const n = normalize(label);
  for (const [key, words] of Object.entries(SYNONYMS) as [ProfileKey, string[]][]) {
    if (words.some((w) => n === w || n.startsWith(`${w} `))) return key;
  }
  return null;
}
