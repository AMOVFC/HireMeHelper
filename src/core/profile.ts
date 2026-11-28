/** The user's profile. Lives only in chrome.storage.local and never leaves the device. */
export interface Profile {
  version: 1;
  contact: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    city: string;
    linkedin: string;
    github: string;
    website: string;
  };
  education: Array<{
    school: string;
    degree: string;
    major: string;
    gradYear: string;
    gpa?: string;
  }>;
  work: Array<{ company: string; title: string; start: string; end: string; summary?: string }>;
  authorization: {
    authorizedToWork: boolean | null;
    needsSponsorship: boolean | null;
  };
  /** EEO answers default to "decline" (roadmap principle). */
  eeo: {
    gender: string;
    race: string;
    veteran: string;
    disability: string;
  };
  /** Saved answers to repeated questions, keyed by a normalized question. */
  savedAnswers: Record<string, string>;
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
      city: '',
      linkedin: '',
      github: '',
      website: '',
    },
    education: [],
    work: [],
    authorization: { authorizedToWork: null, needsSponsorship: null },
    eeo: { gender: DECLINE, race: DECLINE, veteran: DECLINE, disability: DECLINE },
    savedAnswers: {},
  };
}

/** Flat keys the field matcher and adapters map form fields onto. */
export type ProfileKey =
  | `contact.${keyof Profile['contact']}`
  | `authorization.${keyof Profile['authorization']}`
  | `eeo.${keyof Profile['eeo']}`;
