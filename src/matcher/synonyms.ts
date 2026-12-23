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
  'education.startYear': ['start date year', 'start year'],
  'education.startMonth': ['start date month', 'start month'],
  'education.endYear': ['end date year', 'end year', 'graduation year'],
  'education.endMonth': ['end date month', 'end month', 'graduation month'],
  'work.currentCompany': ['current company', 'current employer', 'current organization'],
  'work.currentTitle': ['current title', 'current job title', 'current position', 'current role'],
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
  [
    /how did you (first )?(hear\b|(learn|find out) (about|of)\b|find (out |this|us|our|the (job|role|position)))/,
    'misc.howDidYouHear',
  ],
  [
    /^(?!.*\b(company that|companies that|competitor|government|federal|agency|auditor|family|relative)).*((previously|ever|formerly) (been )?(worked|employed) (for|at|by|with us|here|in this)\b|(previously|ever|formerly) been employed with\b|\bformer\b.*\bemployee\b)/,
    'misc.previouslyWorkedHere',
  ],
  // Relocation, living there already, and on-site work are three different answers.
  // "Willing to relocate to work on-site" is about relocating, so it's checked first.
  [
    /^(?!.*\b(assistance|package|support|reimburse\w*|stipend|allowance)\b).*relocat/,
    'logistics.willingToRelocate',
  ],
  // Commuting depends on where you live, not on being willing to work on-site, so it is
  // answered like "do you live there": Yes only when the question names your city.
  [
    /^(?!.*\b(outside|abroad|which|where|what|select|indicate)\b).*(\b(currently|already)\b.*\b(live|living|reside|residing|based|located)\b|\bdo you live in\b|commut)/,
    'logistics.livesInJobCity',
  ],
  [
    /^(?!.*\b(experience|years|interview|prefer\w*|which|what|how)\b).*(on.?site|in.?office|in.?person|\bhybrid\b|days a week in)/,
    'logistics.onsiteOk',
  ],
  [/hispanic|latin[oax]/, 'eeo.hispanic'],
  [
    /\brace\b(?! condition)|ethnicity|\b(racial|ethnic)\b.*\b(background|identity|group)/,
    'eeo.race',
  ],
  [/veteran/, 'eeo.veteran'],
  [/^(?!.*accommodat).*(disabilit|identify as disabled)/, 'eeo.disability'],
  [/\bgender\b/, 'eeo.gender'],
  [
    /^(?!.*\bunder 18\b).*(\b18\b.*\b(years|yrs|older|over|age)\b|\b(over|at least|age|age of) 18\b)/,
    'misc.over18',
  ],
  [
    /^((earliest|desired|target|preferred|anticipated|available|possible) )+start date( available)?$|^date available|soonest (date )?.*\bstart\b|^(date )?available to start|earliest (possible |available )?(start|date)|when (can|could|would) you (be able to |be available to )?start|(target|earliest|desired|preferred) start date/,
    'misc.availableFrom',
  ],
  // "Which state do you live in?" wants the place, not a yes or no.
  [
    /^(please )?(which|what|select|indicate|in what|in which|enter).*\b(country)\b.*\b(reside|live|living|located|based)\b/,
    'contact.country',
  ],
  [
    /^(which|what|in what|in which) (us )?(state|province)\b.*\b(reside|live|living|located|based)\b/,
    'contact.state',
  ],
  [
    /^(which|what|in what|in which) city\b(?!.*state).*\b(reside|live|living|located|based)\b/,
    'contact.city',
  ],
  [
    /current or (most recent|previous|last) (employer|company)|most recent (employer|company)$/,
    'work.latestCompany',
  ],
  [
    /current or (most recent|previous|last) (job )?(title|position|role)|most recent (job )?title$/,
    'work.latestTitle',
  ],
  // Longer phrasings of profile fields, as custom questions word them.
  [/\blinkedin\b/, 'contact.linkedin'],
  [/\bgithub\b/, 'contact.github'],
  [/\bportfolio\b|personal (web)?site/, 'contact.website'],
  [/\bgpa\b|grade point/, 'education.gpa'],
  [
    /^(?!(are|have|do|will|did) you\b).*graduation (year|date)|when (do|will) you graduate/,
    'education.gradYear',
  ],
  [
    /^(?!.*\b(date|when|year)\b).*(program type|degree (type|level)|level of (study|education)|highest degree|degree (are you )?(pursuing|seeking))/,
    'education.degree',
  ],
  [
    /(which|what) (university|college|school)|(university|college|school) (do|did) you (currently )?attend/,
    'education.school',
  ],
  [
    /\b(your|intended|declared) major\b|^major (and|or)\b|^.{0,40}(field|area) of study/,
    'education.major',
  ],
  // Full names, matched exactly ("Name pronunciation" must not match "name").
  [/^(full )?legal name$|^legal (full )?name$|^full name \(?as it appears/, 'name.legalFull'],
  [/^preferred (full name|first (&|and) last name)$/, 'name.preferredFull'],
  [/^preferred (first )?name$/, 'contact.firstName'],
  [/^(full )?name$|^your (full )?name$/, 'name.preferredFull'],
  [/^(please (list|enter|provide) )?(your )?legal first and last name$/, 'name.legalFull'],
  [/^what is your preferred (first )?name$/, 'contact.firstName'],
];
