/** The user's profile. Lives only in chrome.storage.local and never leaves the device. */
export interface Profile {
  version: 1;
  contact: {
    /** Preferred first name: the name the user goes by. */
    firstName: string;
    /** Preferred last name. */
    lastName: string;
    email: string;
    phone: string;
    /** Phone type as forms ask it: Mobile, Home, Work. */
    phoneType: string;
    addressLine1: string;
    city: string;
    /** State, province or region. */
    state: string;
    postalCode: string;
    country: string;
    linkedin: string;
    github: string;
    website: string;
  };
  /**
   * Legal name, for fields that ask for it (Workday's Legal Name, "Legal first name",
   * "Surname", signatures). Each part may hold several words: given names "Andre Miguel",
   * surnames "Oliu Vakil Fernandes Cardoso". Blank parts fall back to the preferred name.
   */
  legalName: {
    first: string;
    middle: string;
    last: string;
  };
  education: Education[];
  work: Work[];
  authorization: {
    authorizedToWork: boolean | null;
    needsSponsorship: boolean | null;
  };
  /**
   * Relocation and on-site questions mean different things, so they get separate answers.
   * Whether you already live in the job's city is worked out per job from contact.city.
   */
  logistics: {
    willingToRelocate: boolean | null;
    onsiteOk: boolean | null;
  };
  /** Questions most applications ask once. */
  misc: {
    /** "How did you hear about us?" */
    howDidYouHear: string;
    /** "Have you previously worked for <company>?" */
    previouslyWorkedHere: boolean | null;
    /** "Are you at least 18 years old?" */
    over18: boolean | null;
    /** "When can you start?", as the user would write it: "June 1, 2027". */
    availableFrom: string;
  };
  /**
   * Answers to try, in order, when a dropdown doesn't list the main one.
   * Example: education.major → ["Computer Science", "Engineering"].
   */
  fallbacks: Partial<Record<ProfileKey, string[]>>;
  /** EEO answers default to "decline" (roadmap principle). */
  eeo: {
    gender: string;
    hispanic: string;
    race: string;
    veteran: string;
    disability: string;
  };
  /** Resume text, projects and stories in the user's words: what AI drafts are based on. */
  background: string;
  /** Saved answers to repeated questions: question text as the user wrote it, then the answer. */
  savedAnswers: Record<string, string>;
}

export interface Education {
  school: string;
  degree: string;
  major: string;
  /** When study started: "2021" or "2021-09". */
  start?: string;
  /** Graduation, actual or expected: "2025" or "2025-05". */
  gradYear: string;
  gpa?: string;
}

export interface Work {
  company: string;
  title: string;
  start: string;
  end: string;
  summary?: string;
}

export const DECLINE = 'Decline to self-identify';

export function emptyProfile(): Profile {
  return {
    version: 1,
    contact: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      phoneType: 'Mobile',
      addressLine1: '',
      city: '',
      state: '',
      postalCode: '',
      country: '',
      linkedin: '',
      github: '',
      website: '',
    },
    legalName: { first: '', middle: '', last: '' },
    education: [],
    work: [],
    authorization: { authorizedToWork: null, needsSponsorship: null },
    logistics: { willingToRelocate: null, onsiteOk: null },
    misc: { howDidYouHear: '', previouslyWorkedHere: null, over18: null, availableFrom: '' },
    fallbacks: {},
    eeo: {
      gender: DECLINE,
      hispanic: DECLINE,
      race: DECLINE,
      veteran: DECLINE,
      disability: DECLINE,
    },
    background: '',
    savedAnswers: {},
  };
}

/** Keys the field matcher and adapters map form fields onto. */
export type ProfileKey =
  | `contact.${keyof Profile['contact']}`
  | `legalName.${keyof Profile['legalName']}`
  /** Full names: legal (given, middle, surnames) and preferred (first last). */
  | 'name.legalFull'
  | 'name.preferredFull'
  | `authorization.${keyof Profile['authorization']}`
  | `logistics.${keyof Profile['logistics']}`
  | 'logistics.livesInJobCity'
  /** "Can you work here without sponsorship?": the opposite question to needsSponsorship. */
  | 'authorization.withoutSponsorship'
  | `misc.${keyof Profile['misc']}`
  | `eeo.${keyof Profile['eeo']}`
  | 'education.school'
  | 'education.degree'
  | 'education.major'
  | 'education.gpa'
  | 'education.gradYear'
  /** Parts of the education dates, for forms that ask for them one by one. */
  | 'education.startYear'
  | 'education.startMonth'
  | 'education.endYear'
  | 'education.endMonth'
  /** The company of the profile's current job (no end date, or "Present"). */
  | 'work.currentCompany'
  | 'work.currentTitle'
  /** "Current or most recent": the current job, or else the first one listed. */
  | 'work.latestCompany'
  | 'work.latestTitle';
