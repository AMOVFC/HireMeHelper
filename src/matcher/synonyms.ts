import type { ProfileKey } from '@/core/profile';

/** Short labels, matched exactly or as a prefix after normalizing. */
export const SYNONYMS: Partial<Record<ProfileKey, string[]>> = {
  // Plain "first/last name" gets the name the user goes by; legal wording gets the legal name.
  'contact.firstName': ['first name', 'preferred first name', 'forename'],
  'contact.lastName': ['last name', 'preferred last name'],
  'legalName.first': [
    'legal first name',
    'legal given name',
    'given name',
    'given names',
    'first names',
  ],
  'legalName.middle': ['middle name', 'middle names', 'legal middle name'],
  'legalName.last': [
    'legal last name',
    'legal surname',
    'legal family name',
    'surname',
    'surnames',
    'family name',
    'family names',
    'last names',
  ],
  'contact.email': ['email', 'e-mail', 'email address'],
  'contact.phone': ['phone', 'mobile', 'telephone', 'phone number'],
  'contact.city': ['city', 'location', 'current location', 'location city'],
  'contact.addressLine1': ['address line 1', 'street address', 'address 1', 'address'],
  'contact.postalCode': ['postal code', 'zip code', 'zip', 'postcode', 'zip postal code'],
  'contact.phoneType': ['phone device type', 'phone type', 'device type'],
  'contact.country': ['country', 'country of residence'],
  'contact.linkedin': ['linkedin', 'linkedin profile', 'linkedin url'],
  'contact.github': ['github', 'github url', 'github profile'],
  'contact.website': ['website', 'portfolio', 'personal site', 'personal website'],
  'education.school': ['school', 'university', 'college'],
  'education.degree': ['degree'],
  'education.major': ['major', 'discipline', 'field of study', 'area of study'],
  'education.gpa': ['gpa', 'current gpa', 'cumulative gpa', 'grade point average'],
  'work.currentCompany': ['current company', 'current employer', 'current organization'],
};

/** Longer questions, matched by pattern on the normalized label. Order matters. */
export const QUESTION_PATTERNS: Array<[RegExp, ProfileKey]> = [
  [/^(state|province|region|state province|state or province|state region)$/, 'contact.state'],
  // "Home …" address fields (Avature).
  [/^home country$/, 'contact.country'],
  [/^home (state|province|region)/, 'contact.state'],
  [/^home city$/, 'contact.city'],
  [/\b(zip|postal) ?code\b/, 'contact.postalCode'],
  // Source questions often list "LinkedIn" as an example, so they're checked first.
  [/how did you (hear|learn|find)/, 'misc.howDidYouHear'],
  [
    /(previously|ever|formerly) (been )?(worked|employed)|former employee/,
    'misc.previouslyWorkedHere',
  ],
  [/sponsor/, 'authorization.needsSponsorship'],
  [/(legally )?authori[sz]ed to work/, 'authorization.authorizedToWork'],
  // Relocation, living there already, and on-site work are three different answers.
  // "Willing to relocate to work on-site" is about relocating, so it's checked first.
  [/relocat/, 'logistics.willingToRelocate'],
  // Commuting depends on where you live, not on being willing to work on-site, so it is
  // answered like "do you live there": Yes only when the question names your city.
  [
    /\b(currently|already)\b.*\b(live|living|reside|residing|based|located)\b|\bdo you live in\b|commut/,
    'logistics.livesInJobCity',
  ],
  [/on.?site|in.?office|in.?person|hybrid|days a week in/, 'logistics.onsiteOk'],
  [/hispanic|latin[oax]/, 'eeo.hispanic'],
  [/\brace\b|ethnicity/, 'eeo.race'],
  [/veteran/, 'eeo.veteran'],
  [/disabilit/, 'eeo.disability'],
  [/\bgender\b/, 'eeo.gender'],
  // Longer phrasings of profile fields, as custom questions word them.
  [/\blinkedin\b/, 'contact.linkedin'],
  [/\bgithub\b/, 'contact.github'],
  [/\bportfolio\b|personal (web)?site/, 'contact.website'],
  [/\bgpa\b|grade point/, 'education.gpa'],
  [/(expected )?graduation (year|date)|when (do|will) you graduate/, 'education.gradYear'],
  [
    /program type|degree (type|level)|level of (study|education)|highest degree|degree (are you )?(pursuing|seeking)/,
    'education.degree',
  ],
  [
    /(which|what) (university|college|school)|(university|college|school) (do|did) you (currently )?attend/,
    'education.school',
  ],
  [/\b(your|intended|declared) major\b|^major\b|field of study|area of study/, 'education.major'],
  // Full names, matched exactly ("Name pronunciation" must not match "name").
  [/^(full )?legal name$|^legal (full )?name$|^full name \(?as it appears/, 'name.legalFull'],
  [/^preferred (full name|first (&|and) last name)$/, 'name.preferredFull'],
  [/^preferred (first )?name$/, 'contact.firstName'],
  [/^(full )?name$|^your (full )?name$/, 'name.preferredFull'],
];
