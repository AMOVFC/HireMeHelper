import { emptyProfile, type Profile } from './profile';

const PROFILE_KEY = 'profile';

export async function loadProfile(): Promise<Profile> {
  const result = await chrome.storage.local.get(PROFILE_KEY);
  const stored = result[PROFILE_KEY] as Partial<Profile> | undefined;
  return stored ? mergeProfile(stored) : emptyProfile();
}

export async function saveProfile(profile: Profile): Promise<void> {
  await chrome.storage.local.set({ [PROFILE_KEY]: profile });
}

export function exportProfile(profile: Profile): string {
  return JSON.stringify(profile, null, 2);
}

export function importProfile(json: string): Profile {
  const parsed = JSON.parse(json) as Partial<Profile>;
  if (parsed.version !== 1) throw new Error('Unsupported profile version');
  return mergeProfile(parsed);
}

/** Fills in fields added since the profile was saved, so older exports still load. */
function mergeProfile(p: Partial<Profile>): Profile {
  const base = emptyProfile();
  return {
    ...base,
    ...p,
    version: 1,
    contact: { ...base.contact, ...p.contact },
    legalName: { ...base.legalName, ...p.legalName },
    authorization: { ...base.authorization, ...p.authorization },
    logistics: { ...base.logistics, ...p.logistics },
    misc: { ...base.misc, ...p.misc },
    fallbacks: p.fallbacks ?? {},
    eeo: { ...base.eeo, ...p.eeo },
    education: p.education ?? [],
    work: p.work ?? [],
    savedAnswers: p.savedAnswers ?? {},
  };
}
