import { emptyProfile, type Profile } from './profile';

const PROFILE_KEY = 'profile';

export async function loadProfile(): Promise<Profile> {
  const result = await chrome.storage.local.get(PROFILE_KEY);
  return (result[PROFILE_KEY] as Profile | undefined) ?? emptyProfile();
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
  return { ...emptyProfile(), ...parsed } as Profile;
}

// The resume PDF goes in IndexedDB (chrome.storage has size limits).
// Implemented in Phase 2, see docs/ROADMAP.md.
