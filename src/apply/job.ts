import type { JobInfo } from './types';

/**
 * Finds the job description. Most systems keep it off the form page but publish it as
 * schema.org JobPosting data on the posting page, on the same site (checked on live Lever,
 * Ashby and Workday pages, 2026-12-22). Greenhouse shows it above the form.
 */
export async function findJob(dom: Document, url: URL): Promise<JobInfo> {
  const posting = postingUrl(url);
  if (posting) {
    // Asked for first: on single-page sites this document may still describe another job.
    const page = await fetchPage(posting);
    const job = page && jobIn(page);
    if (job) return job;
  }
  return jobIn(dom) ?? { title: '', company: '', description: '' };
}

/** The posting page a form belongs to, or null when the form page is the posting. */
export function postingUrl(url: URL): string | null {
  const swap = (re: RegExp, to: string) =>
    re.test(url.pathname) ? url.origin + url.pathname.replace(re, to) : null;
  if (/^jobs\.(eu\.)?lever\.co$/.test(url.hostname)) return swap(/\/apply\/?$/, '');
  if (url.hostname === 'jobs.ashbyhq.com') return swap(/\/application\/?$/, '');
  if (/\.(myworkdayjobs|myworkdaysite)\.com$/.test(url.hostname))
    return swap(/\/apply(\/.*)?$/, '');
  if (/\.icims\.com$/.test(url.hostname)) {
    const job = swap(/^(\/jobs\/\d+\/[^/]+)\/.*$/, '$1/job');
    return job && `${job}?in_iframe=1`;
  }
  return null;
}

async function fetchPage(url: string): Promise<Document | null> {
  try {
    const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
    return res.ok ? new DOMParser().parseFromString(await res.text(), 'text/html') : null;
  } catch {
    return null; // The panel offers a box to paste the description into.
  }
}

export function jobIn(dom: Document): JobInfo | null {
  for (const script of dom.querySelectorAll('script[type="application/ld+json"]')) {
    const posting = jobPosting(script.textContent ?? '');
    if (posting) return posting;
  }
  const body = dom.querySelector(
    '.job__description, .iCIMS_JobContent, [data-qa="job-description"]',
  );
  if (!body) return null;
  const title = dom.querySelector('h1')?.textContent ?? '';
  return { title: oneLine(title), company: '', description: textOf(body) };
}

function jobPosting(json: string): JobInfo | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const items = Array.isArray(data)
    ? data
    : ((data as { '@graph'?: unknown[] })?.['@graph'] ?? [data]);
  const job = items.find(
    (i): i is Record<string, unknown> => (i as Record<string, unknown>)?.['@type'] === 'JobPosting',
  );
  if (!job) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    title: oneLine(str(job.title)),
    company: oneLine(str((job.hiringOrganization as { name?: unknown } | undefined)?.name)),
    description: htmlToText(str(job.description)),
  };
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export function htmlToText(html: string): string {
  const parse = (s: string) => new DOMParser().parseFromString(s, 'text/html').body;
  let body = parse(html);
  // Some sites escape the markup twice.
  if (/<\/?(p|div|li|ul|br|h\d|strong)\b/i.test(body.textContent ?? ''))
    body = parse(body.textContent!);
  return textOf(body);
}

const BLOCKS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'BR', 'H1', 'H2', 'H3', 'H4', 'H5', 'TR']);

/** Text with a line per block; innerText isn't available on parsed pages. */
function textOf(root: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) out += (node.textContent ?? '').replace(/\s+/g, ' ');
    if (!(node instanceof Element) || /^(SCRIPT|STYLE)$/.test(node.tagName)) return;
    const block = BLOCKS.has(node.tagName);
    if (block) out += '\n';
    if (node.tagName === 'LI') out += '- ';
    node.childNodes.forEach(walk);
    if (block) out += '\n';
  };
  walk(root);
  return out
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/^-\n+/gm, '- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
