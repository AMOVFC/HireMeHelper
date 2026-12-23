import type { ProfileKey } from '@/core/profile';
import { matchLabel, normalize } from './index';
import { SYNONYMS } from './synonyms';

/** Everything a page says about a field on a site we have no adapter for. */
export interface FieldClues {
  label: string;
  placeholder?: string;
  /** The input's name and id, such as "candidate[first_name]". */
  name?: string;
  id?: string;
  autocomplete?: string;
  /** Heading or legend of the group the field sits in. */
  section?: string;
}

/** The HTML standard's own names for these fields. */
const AUTOCOMPLETE: Record<string, ProfileKey> = {
  name: 'name.preferredFull',
  'given-name': 'contact.firstName',
  'additional-name': 'legalName.middle',
  'family-name': 'contact.lastName',
  email: 'contact.email',
  tel: 'contact.phone',
  'tel-national': 'contact.phone',
  'street-address': 'contact.addressLine1',
  'address-line1': 'contact.addressLine1',
  'address-level2': 'contact.city',
  'address-level1': 'contact.state',
  'postal-code': 'contact.postalCode',
  country: 'contact.country',
  'country-name': 'contact.country',
};

/** Wordings too loose for the adapters, where a wrong guess is likelier than a missed one. */
const EXTRA: Partial<Record<ProfileKey, string[]>> = {
  'contact.firstName': ['fname', 'first'],
  'contact.lastName': ['lname', 'last'],
  'contact.phone': ['cell', 'cell phone', 'contact number', 'telephone number', 'mobile phone'],
  'contact.city': ['town', 'city town'],
  'contact.state': ['state', 'province', 'region', 'state province', 'state region'],
  'contact.addressLine1': ['street', 'home address', 'mailing address'],
  'contact.postalCode': ['postal', 'post code', 'zip code postal code'],
  'contact.linkedin': ['linked in'],
  'name.preferredFull': ['name', 'full name', 'first and last name'],
};

/** Another person's or organization's details: never the applicant's own. */
const SOMEONE_ELSE =
  /\b(emergency|references?|referr\w*|referee|managers?|supervisors?|recruiters?|friends?|spouse|partner|parents?|guardian|relatives?|employers?|company|organi[sz]ation|previous|former|billing|school|university|college|hiring)\b/;

const NOISE = new Set(
  'your please enter the a my applicant applicants candidate candidates primary current confirm verify reenter re repeat retype required optional valid provide type best personal'.split(
    ' ',
  ),
);
const ATTRIBUTE_NOISE = new Set(
  'job application app form field fields input txt text user data profile info contact details question value'.split(
    ' ',
  ),
);

const isPersonal = (key: ProfileKey) => /^(contact|legalName|name)\./.test(key);

/**
 * Maps a field on an unknown site to a profile key. The label decides; the field's
 * autocomplete, name and placeholder only help where the label is missing or a short word.
 */
export function matchField(clues: FieldClues): ProfileKey | null {
  const label = normalize(clues.label);
  const section = normalize(clues.section ?? '');
  const theirs = SOMEONE_ELSE.test(label) || SOMEONE_ELSE.test(section);
  const mine = (key: ProfileKey | null) => (key && theirs && isPersonal(key) ? null : key);

  const exact = matchLabel(clues.label);
  if (exact) return SOMEONE_ELSE.test(section) ? mine(exact) : exact;
  if (label) {
    const close = fuzzy(label, NOISE);
    if (close) return mine(close);
    // A real question: its wording has been read and says nothing we know.
    if (label.split(' ').length > 4) return null;
  }
  const auto = clues.autocomplete?.toLowerCase().trim().split(/\s+/).pop() ?? '';
  if (AUTOCOMPLETE[auto]) return mine(AUTOCOMPLETE[auto]);
  if (label) return null;

  const fromPlaceholder = clues.placeholder
    ? (matchLabel(clues.placeholder) ?? fuzzy(normalize(clues.placeholder), NOISE))
    : null;
  if (fromPlaceholder) return mine(fromPlaceholder);
  for (const attribute of [clues.name, clues.id]) {
    const text = splitWords(attribute ?? '');
    if (!text || SOMEONE_ELSE.test(text)) continue;
    const key = fuzzy(text, new Set([...NOISE, ...ATTRIBUTE_NOISE]));
    if (key) return mine(key);
  }
  return null;
}

/** "candidate[firstName]" → "candidate first name". */
export function splitWords(attribute: string): string {
  return attribute
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z\d]+/g, ' ')
    .toLowerCase()
    .trim();
}

function fuzzy(text: string, noise: Set<string>): ProfileKey | null {
  const words = text.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !noise.has(w));
  if (words.length === 0 || words.length > 4) return null;
  const joined = words.join(' ');
  const exact = matchLabel(joined);
  if (exact) return exact;
  let typo: ProfileKey | null = null;
  for (const source of [SYNONYMS, EXTRA]) {
    for (const [key, phrases] of Object.entries(source) as Array<[ProfileKey, string[]]>) {
      for (const phrase of phrases) {
        const compact = phrase.replace(/[^a-z\d]/g, '');
        if (compact === words.join('')) return key;
        if (!typo && nearly(words, phrase.split(' '))) typo = key;
      }
    }
  }
  return typo;
}

/** Same words, allowing one slip in each word long enough to still be recognizable. */
function nearly(a: string[], b: string[]): boolean {
  return (
    a.length === b.length &&
    a.every((w, i) => w === b[i] || (Math.min(w.length, b[i]!.length) >= 6 && oneSlip(w, b[i]!)))
  );
}

/** One letter added, missing, changed, or swapped with its neighbor. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === `${b}s` || b === `${a}s`) return false; // "Locations" asks about several
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (s: string, from: number) => s.slice(from);
  return (
    rest(a, i + 1) === rest(b, i + 1) ||
    rest(a, i + 1) === rest(b, i) ||
    rest(a, i) === rest(b, i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2))
  );
}
