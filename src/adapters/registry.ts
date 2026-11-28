import type { Adapter } from './types';
import { ashby } from './ashby';
import { avature } from './avature';
import { greenhouse } from './greenhouse';
import { icims } from './icims';
import { lever } from './lever';
import { workday } from './workday';

/** Order matters: the first match wins. The generic matcher is the fallback. */
export const adapters: Adapter[] = [greenhouse, workday, ashby, icims, lever, avature];

export function findAdapter(url: URL, dom: Document): Adapter | null {
  return adapters.find((a) => a.detect(url, dom)) ?? null;
}
