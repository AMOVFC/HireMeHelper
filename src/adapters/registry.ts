import type { Adapter } from './types';
import { greenhouse } from './greenhouse';
import { workday } from './workday';

/** Order matters: the first match wins. The generic matcher is the fallback. */
export const adapters: Adapter[] = [greenhouse, workday];

export function findAdapter(url: URL, dom: Document): Adapter | null {
  return adapters.find((a) => a.detect(url, dom)) ?? null;
}
