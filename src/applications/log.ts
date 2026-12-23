/** The user's own list of applications. Lives in chrome.storage.local and nowhere else. */
export interface Application {
  /** Address of the posting without tracking parameters: one entry per job. */
  id: string;
  url: string;
  site: string;
  title: string;
  company: string;
  /** 'filled': the extension filled it. 'submitted': the user pressed Submit. */
  status: 'filled' | 'submitted';
  /** ISO time of the status. */
  date: string;
}

const KEY = 'applications';

export async function loadApplications(): Promise<Application[]> {
  const stored = (await chrome.storage.local.get(KEY))[KEY];
  return Array.isArray(stored) ? (stored as Application[]) : [];
}

export async function saveApplications(list: Application[]): Promise<void> {
  await chrome.storage.local.set({ [KEY]: list });
}

let queue: Promise<unknown> = Promise.resolve();

/** Adds or updates one entry. Runs in the background worker, one at a time. */
export function logApplication(entry: Application, undo = false): Promise<void> {
  const run = queue.then(async () =>
    saveApplications(merge(await loadApplications(), entry, undo)),
  );
  queue = run.catch(() => undefined);
  return run;
}

/** `undo`: the site rejected the submission, so it goes back to 'filled'. */
export function merge(list: Application[], entry: Application, undo = false): Application[] {
  const old = list.find((a) => a.id === entry.id);
  if (!old) return [entry, ...list];
  // Filling again (to look, or on a later step) doesn't undo a submission.
  const keepStatus = !undo && old.status === 'submitted' && entry.status === 'filled';
  const next: Application = {
    ...entry,
    title: entry.title || old.title,
    company: entry.company || old.company,
    ...(keepStatus ? { status: old.status, date: old.date } : {}),
  };
  return list.map((a) => (a === old ? next : a));
}

/** Parameters that say where a visitor came from, not which job this is. */
const TRACKING =
  /^(utm_.*|gh_src|lever-.*|source|src|ref|referrer|fbclid|gclid|mc_.*|trk|iis|iisn|jobboardsource|mobile|width|height|bga|needsredirect|jan1offset|jun1offset|in_iframe|hashed|validitytoken|t)$/i;

/** One id per job: the application's steps and its posting share it. */
export function applicationId(address: string): string {
  const url = new URL(address);
  let path = url.pathname.replace(/\/+$/, '');
  if (/(^|\.)(lever\.co|ashbyhq\.com)$/.test(url.hostname))
    path = path.replace(/\/(apply|application)$/, '');
  if (/\.(myworkdayjobs|myworkdaysite)\.com$/.test(url.hostname))
    path = path.replace(/\/apply(\/.*)?$/, '');
  if (/\.icims\.com$/.test(url.hostname)) path = path.replace(/^(\/jobs\/\d+)\/.*$/, '$1');
  const params = [...url.searchParams].filter(([k]) => !TRACKING.test(k)).sort();
  const query = params.length ? `?${new URLSearchParams(params)}` : '';
  return url.origin + path + query;
}

/** A company name from the address, for pages that don't state one. */
export function companyFrom(address: string): string {
  const url = new URL(address);
  const first = decodeURIComponent(url.pathname.split('/')[1] ?? '');
  const sub = url.hostname.split('.')[0]!;
  if (/greenhouse\.io$/.test(url.hostname))
    return first === 'embed' ? (url.searchParams.get('for') ?? '') : first;
  if (/(lever\.co|ashbyhq\.com)$/.test(url.hostname)) return first;
  if (/icims\.com$/.test(url.hostname)) return sub.replace(/^[a-z]*careers?-|^jobs-/, '');
  if (/(myworkdayjobs|avature)\.\w+$/.test(url.hostname)) return sub;
  if (/myworkdaysite\.com$/.test(url.hostname))
    return /\/recruiting\/([^/]+)/.exec(url.pathname)?.[1] ?? '';
  return url.hostname.replace(/^(www|careers?|jobs|apply)\./, '');
}

export function toCsv(list: Application[]): string {
  const cell = (v: string) => {
    // A leading = + - @ would run as a formula in a spreadsheet.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = list.map((a) => [localDate(a.date), a.status, a.title, a.company, a.site, a.url]);
  return [['Date', 'Status', 'Job', 'Company', 'Site', 'Link'], ...rows]
    .map((r) => r.map(cell).join(','))
    .join('\r\n');
}

/** The user's calendar day, not UTC's: an evening application isn't tomorrow's. */
export function localDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
