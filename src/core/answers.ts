import { DECLINE, type Profile, type ProfileKey } from './profile';
import { normalize } from '@/matcher';

const yesNo = (b: boolean | null) => (b === null ? null : b ? 'Yes' : 'No');

/** The profile's main answer for a key, or null if it has none. */
export function valueFor(key: ProfileKey, profile: Profile, label = ''): string | null {
  const [group, field] = key.split('.') as [string, string];
  let value: string | null | undefined;
  if (key === 'logistics.livesInJobCity') {
    // "Do you currently live in New York?": yes only when the question names your city.
    // Otherwise leave it for the user rather than guess "No" (NYC vs New York, etc.).
    const city = normalize(profile.contact.city);
    value = city && normalize(label).includes(city) ? 'Yes' : null;
  } else if (group === 'education') {
    value = profile.education[0]?.[field as 'school' | 'degree' | 'major'];
  } else if (group === 'authorization') {
    value = yesNo(profile.authorization[field as keyof Profile['authorization']]);
  } else if (group === 'logistics') {
    value = yesNo(profile.logistics[field as keyof Profile['logistics']]);
  } else {
    value = (profile[group as 'contact' | 'eeo'] as Record<string, string>)[field];
  }
  return value && value.trim() !== '' ? value : null;
}

/**
 * Every answer to try for a field, in order: the main answer, then its fallbacks
 * (for dropdowns that don't list the main one).
 */
export function candidatesFor(key: ProfileKey, profile: Profile, label = ''): string[] {
  const main = valueFor(key, profile, label);
  const rest = (profile.fallbacks[key] ?? []).filter((s) => s.trim() !== '');
  return [...new Set([...(main ? [main] : []), ...rest])];
}

/** Looks up a saved answer whose question matches this label. */
export function savedAnswerFor(label: string, profile: Profile): string | null {
  const wanted = normalize(label);
  for (const [question, answer] of Object.entries(profile.savedAnswers)) {
    if (normalize(question) === wanted && answer.trim() !== '') return answer;
  }
  return null;
}

const DECLINE_PATTERN =
  /decline|don.?t wish|do not wish|prefer not|not to (answer|say|disclose)|not want to (answer|say)/i;

/**
 * Picks the option that best matches the wanted answer. "Decline to self-identify" matches
 * whatever wording the form uses for declining. Returns the index, or -1 if nothing fits.
 */
export function bestOption(wanted: string, options: string[]): number {
  if (wanted === DECLINE) return options.findIndex((o) => DECLINE_PATTERN.test(o));
  const w = normalize(wanted);
  const norm = options.map(normalize);
  const exact = norm.indexOf(w);
  if (exact >= 0) return exact;
  const starts = norm.findIndex((o) => o.startsWith(`${w} `));
  if (starts >= 0) return starts;
  // Short answers like "Yes" or "No" must not match "Not ..." by substring.
  if (w.length <= 3) return -1;
  return norm.findIndex((o) => o.includes(w) || w.includes(o));
}
