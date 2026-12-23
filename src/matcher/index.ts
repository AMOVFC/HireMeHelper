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

const set = (words: string) => new Set(words.split(' '));

/** Words that may follow a short label without changing what it asks for. */
const QUALIFIERS = set(
  'a an the s es of or and your this if any applicable available optional required please enter name number no preferred current e g eg ie include including with',
);
const CONTACT_QUALIFIERS = set(
  'phone telephone home mobile cell cellular primary personal contact area code address line 1 street city state province region country town postal zip residence type id',
);
const EDUCATION_QUALIFIERS = set(
  'type level obtained earned attended attending institution university college school degree field study area subject concentration specialization discipline major cumulative overall scale out gpa 0 1 4 5 10',
);

/** Profile links are asked for in many ways, and always mean the link. */
const LINK_KEYS = new Set<ProfileKey>(['contact.linkedin', 'contact.github', 'contact.website']);

const PROSE =
  /^(please )?(describe|explain|tell|share|why|elaborate|summarize|give|provide an example)\b/;

/**
 * Maps a field label to a profile key: short labels by synonym, then full questions
 * (work authorization, sponsorship) by pattern. A wrong answer is worse than a blank one,
 * so anything that might mean something else returns null and is left to the user.
 */
export function matchLabel(label: string): ProfileKey | null {
  const n = normalize(label);
  for (const [key, words] of Object.entries(SYNONYMS) as [ProfileKey, string[]][]) {
    if (words.some((w) => n === w || (n.startsWith(`${w} `) && onlyQualifies(key, n, w))))
      return key;
  }
  // "If yes, what kind?" depends on an answer this function doesn't know.
  if (
    /^if (yes|so|no)\b.*\b(what|which|who|when|where|why|how|explain|describe|provide|list|specify)\b/.test(
      n,
    )
  )
    return null;
  if (n.includes('sponsor') || /authori[sz]ed to work/.test(n)) return workPermission(n);
  if (PROSE.test(n) && !/\b(linkedin|github|portfolio)\b/.test(n)) return null;
  // A notice that mentions many things ("we collect race, gender…") asks none of them.
  const notice = n.length > 220;
  for (const [pattern, key] of QUESTION_PATTERNS) {
    if (notice && /^(eeo|education)\./.test(key)) continue;
    if (pattern.test(n)) return key;
  }
  return null;
}

/** "Phone number" is a phone; "Phone screen availability" isn't. */
function onlyQualifies(key: ProfileKey, label: string, start: string): boolean {
  if (LINK_KEYS.has(key)) return !/\b(experience|years|describe|skills?)\b/.test(label);
  const rest = label.slice(start.length).split(/[^a-z0-9]+/);
  if (rest.includes('s') && !key.startsWith('legalName.')) return false; // "Location(s)"
  const extra = key.startsWith('education.') ? EDUCATION_QUALIFIERS : CONTACT_QUALIFIERS;
  return rest.every((w) => !w || QUALIFIERS.has(w) || extra.has(w));
}

/** Places other than the US: the profile only says whether the user may work in the US. */
const ELSEWHERE =
  /\b(canada|mexico|brazil|uk|united kingdom|britain|england|scotland|ireland|europe|european|eu|eea|schengen|germany|france|spain|portugal|italy|netherlands|belgium|switzerland|austria|poland|romania|sweden|norway|denmark|finland|israel|uae|dubai|india|china|hong kong|taiwan|japan|korea|singapore|philippines|australia|new zealand|south africa)\b/;

/**
 * Work authorization and sponsorship questions often mention both, and "authorized without
 * sponsorship" wants the opposite answer to "will you need sponsorship".
 */
function workPermission(n: string): ProfileKey | null {
  if (ELSEWHERE.test(n) || /\byou selected\b|previous (response|question)/.test(n)) return null;
  const authorized = n.search(/authori[sz]ed to work/);
  const sponsor = n.indexOf('sponsor');
  if (sponsor < 0) return 'authorization.authorizedToWork';
  if (
    /\b(without|not (now )?(or in the future )?(require|need)|dont (require|need)|no need for)\b.*sponsor/.test(
      n,
    )
  )
    return 'authorization.withoutSponsorship';
  // "Are you authorized to work? If not, do you need sponsorship?" has no single answer.
  if (authorized >= 0 && authorized < sponsor) return null;
  if (
    /\b(require|requires|need|needs|requiring|needing|want|sponsorship (now|required|needed))\b/.test(
      n,
    )
  )
    return 'authorization.needsSponsorship';
  return /^(visa |work |employment )*sponsorship( status)?$/.test(n)
    ? 'authorization.needsSponsorship'
    : null;
}
