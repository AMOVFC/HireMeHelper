import { DECLINE, type Profile, type ProfileKey } from './profile';
import { normalize } from '@/matcher';

const yesNo = (b: boolean | null) => (b === null ? null : b ? 'Yes' : 'No');

/** The profile's main answer for a key, or null if it has none. */
export function valueFor(key: ProfileKey, profile: Profile, label = ''): string | null {
  const [group, field] = key.split('.') as [string, string];
  let value: string | null | undefined;
  if (group === 'legalName' || group === 'name') {
    value = nameValue(key, profile);
  } else if (key === 'logistics.livesInJobCity') {
    // "Do you currently live in New York?": yes only when the question names your city.
    // Otherwise leave it for the user rather than guess "No" (NYC vs New York, etc.).
    const city = normalize(profile.contact.city);
    value = city && normalize(label).includes(city) ? 'Yes' : null;
  } else if (key === 'work.currentCompany') {
    value = profile.work.find((w) => !w.end.trim() || /present|current|now/i.test(w.end))?.company;
  } else if (group === 'education') {
    value = profile.education[0]?.[field as 'school' | 'degree' | 'major' | 'gpa' | 'gradYear'];
  } else if (group === 'authorization') {
    value = yesNo(profile.authorization[field as keyof Profile['authorization']]);
  } else if (group === 'logistics') {
    value = yesNo(profile.logistics[field as keyof Profile['logistics']]);
  } else if (key === 'misc.previouslyWorkedHere') {
    value = yesNo(profile.misc.previouslyWorkedHere);
  } else if (key === 'misc.howDidYouHear') {
    value = profile.misc.howDidYouHear;
  } else {
    value = (profile[group as 'contact' | 'eeo'] as Record<string, string>)[field];
  }
  return value && value.trim() !== '' ? value : null;
}

/** Legal name parts fall back to the preferred name when left blank. */
function nameValue(key: ProfileKey, p: Profile): string {
  const legal = legalNameOf(p);
  switch (key) {
    case 'legalName.first':
      return legal.first;
    case 'legalName.middle':
      return legal.middle;
    case 'legalName.last':
      return legal.last;
    case 'name.legalFull':
      return [legal.first, legal.middle, legal.last].filter(Boolean).join(' ');
    case 'name.preferredFull':
      return [p.contact.firstName, p.contact.lastName].filter((s) => s.trim()).join(' ');
    default:
      return '';
  }
}

export function legalNameOf(p: Profile): { first: string; middle: string; last: string } {
  const l = p.legalName ?? { first: '', middle: '', last: '' };
  return {
    first: l.first.trim() || p.contact.firstName.trim(),
    middle: l.middle.trim(),
    last: l.last.trim() || p.contact.lastName.trim(),
  };
}

/**
 * True when the user goes by a name other than their legal one. A middle name alone
 * doesn't count: "John Paul Smith" going by "John Smith" has no preferred name.
 */
export function hasPreferredName(p: Profile): boolean {
  const legal = legalNameOf(p);
  const norm = (s: string) => s.trim().toLowerCase();
  return (
    norm(legal.first) !== norm(p.contact.firstName) || norm(legal.last) !== norm(p.contact.lastName)
  );
}

/**
 * Other wordings forms use for common answers, tried after the user's own fallbacks.
 * Keys are normalized answers.
 */
const ANSWER_SYNONYMS: Record<string, string[]> = {
  'united states': ['United States of America', 'USA', 'US'],
  usa: ['United States of America', 'United States'],
  mobile: ['Cellular', 'Cell', 'Mobile Phone', 'Home Cellular', 'Personal Mobile'],
  cell: ['Mobile', 'Cellular', 'Home Cellular'],
  'bachelors degree': ['Bachelors', 'Bachelor', "Bachelor's", 'Bachelor of Science', 'BS'],
  'bachelor of science': ["Bachelor's Degree", 'Bachelors', 'BS'],
  'masters degree': ['Masters', 'Master', "Master's", 'Master of Science', 'MS'],
  'master of science': ["Master's Degree", 'Masters', 'MS'],
};

/**
 * Every answer to try for a field, in order: the main answer, the user's fallbacks
 * (for dropdowns that don't list the main one), then built-in synonyms.
 */
export function candidatesFor(key: ProfileKey, profile: Profile, label = ''): string[] {
  const main = valueFor(key, profile, label);
  return withFallbacks(main, profile.fallbacks[key]);
}

/** The main answer, then the given fallbacks, then built-in synonyms, without duplicates. */
export function withFallbacks(main: string | null | undefined, fallbacks: string[] = []): string[] {
  const list = [...(main && main.trim() ? [main] : []), ...fallbacks.filter((s) => s.trim())];
  const synonyms = list.flatMap((a) => ANSWER_SYNONYMS[normalize(a)] ?? []);
  const seen = new Set<string>();
  return [...list, ...synonyms].filter((a) => {
    const n = normalize(a);
    if (seen.has(n)) return false;
    seen.add(n);
    return true;
  });
}

/**
 * Looks up a saved answer for this question. An exact match (ignoring case and
 * punctuation) wins; otherwise a saved question that contains the label, or is contained
 * in it, counts, so "Are you 18 or older?" also answers "Are you 18 or older? *Required".
 */
export function savedAnswerFor(label: string, profile: Profile): string | null {
  const wanted = normalize(label);
  if (!wanted) return null;
  const entries = Object.entries(profile.savedAnswers).filter(([q, a]) => q.trim() && a.trim());
  const exact = entries.find(([q]) => normalize(q) === wanted);
  if (exact) return exact[1];
  const loose = entries.find(([q]) => {
    const n = normalize(q);
    const shorter = Math.min(n.length, wanted.length);
    return shorter >= 15 && (wanted.includes(n) || n.includes(wanted));
  });
  return loose?.[1] ?? null;
}

const DECLINE_PATTERN =
  /decline|don.?t wish|do not wish|prefer not|not to (answer|say|disclose)|not want to (answer|say)|not declared|choose not to/i;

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
