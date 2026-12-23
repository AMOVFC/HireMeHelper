import type { FillResult, ScannedField } from './types';

/** One pass over the fields, with the ones it answered or found answered. */
export interface Pass<F extends ScannedField> extends FillResult {
  done: F[];
}

const idOf = (f: ScannedField) =>
  `${f.element.id || f.element.getAttribute('name') || ''}|${f.label}`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Fills, then looks again. Pages that are still starting up rebuild their form and drop what
 * was typed (seen on live Greenhouse forms embedded in company sites, 2026-12-23: ten fields
 * reported filled, none on screen). Wiped answers are filled again, and only answers that are
 * still there at the end are counted.
 */
export async function fillUntilItStays<F extends ScannedField>(
  scan: () => F[],
  fill: (fields: F[]) => Promise<Pass<F>>,
  isEmpty: (field: F) => boolean,
  pauseMs = 400,
): Promise<FillResult> {
  const first = await fill(scan());
  const done = new Set(first.done.map(idOf));
  const lost = () => scan().filter((f) => done.has(idOf(f)) && isEmpty(f));

  const recovered = new Set<string>();
  for (let round = 0; round <= 4; round++) {
    await wait(pauseMs);
    const again = lost();
    if (again.length === 0 || round === 4) break; // the last round only looks
    // The page wasn't ready, so what failed the first time gets another try too.
    const failed = new Set(round === 0 ? first.unfilled.map(idOf) : []);
    const retry = await fill(
      scan()
        .filter((f) => failed.has(idOf(f)))
        .concat(again),
    );
    for (const f of retry.done) if (failed.has(idOf(f))) recovered.add(idOf(f));
  }

  const gone = lost();
  const open = new Set([...first.unfilled, ...gone.filter((f) => f.required)].map(idOf));
  return {
    filled: first.filled + recovered.size - gone.length,
    // From a fresh scan: a rebuilt form has new elements to outline.
    unfilled: scan().filter((f) => open.has(idOf(f)) && isEmpty(f)),
    noAnswer: first.noAnswer,
  };
}
