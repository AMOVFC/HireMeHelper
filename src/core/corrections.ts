import { normalize } from '@/matcher';
import type { ProfileKey } from './profile';

/**
 * The user's fixes for fields matched wrongly on sites without an adapter:
 * site → question → profile key, or '' for "leave this one to me".
 */
type Stored = Record<string, SiteCorrections>;
export type SiteCorrections = Record<string, ProfileKey | ''>;

const KEY = 'corrections';

async function loadAll(): Promise<Stored> {
  return ((await chrome.storage.local.get(KEY))[KEY] as Stored | undefined) ?? {};
}

export async function loadCorrections(host: string): Promise<SiteCorrections> {
  return (await loadAll())[host] ?? {};
}

/** `undefined` forgets the correction, so the built-in match applies again. */
export async function saveCorrection(
  host: string,
  label: string,
  key: ProfileKey | '' | undefined,
): Promise<void> {
  const all = await loadAll();
  const site = { ...all[host] };
  if (key === undefined) delete site[normalize(label)];
  else site[normalize(label)] = key;
  if (Object.keys(site).length) all[host] = site;
  else delete all[host];
  await chrome.storage.local.set({ [KEY]: all });
}
