import type { ProfileKey } from '@/core/profile';

/** Label synonyms for the generic field matcher (Phase 4). */
export const SYNONYMS: Partial<Record<ProfileKey, string[]>> = {
  'contact.firstName': ['first name', 'given name', 'forename'],
  'contact.lastName': ['last name', 'surname', 'family name'],
  'contact.email': ['email', 'e-mail', 'email address'],
  'contact.phone': ['phone', 'mobile', 'telephone', 'phone number'],
  'contact.city': ['city', 'location', 'current location'],
  'contact.linkedin': ['linkedin', 'linkedin profile', 'linkedin url'],
  'contact.github': ['github', 'github url'],
  'contact.website': ['website', 'portfolio', 'personal site'],
};
