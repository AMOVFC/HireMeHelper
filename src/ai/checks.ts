export interface Limits {
  words?: number;
  characters?: number;
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Gaps left for the user, such as "[ADD: team size]" or "[Company Name]". */
export function gapsIn(text: string): string[] {
  return text.match(/\[[^\]\n]{2,}\]/g) ?? [];
}

/** How far a text is over the question's limit, in words the user can read, or null. */
export function overLimit(text: string, limits: Limits): string | null {
  const words = countWords(text);
  if (limits.words && words > limits.words) return `${words} words; the limit is ${limits.words}`;
  if (limits.characters && text.length > limits.characters)
    return `${text.length} characters; the limit is ${limits.characters}`;
  return null;
}

/** Reads limits like "max 200 words", "100-150 words" or "up to 500 characters". */
export function limitsIn(text: string): Limits {
  const find = (unit: string): number | undefined => {
    const re = new RegExp(
      `(at least|minimum(?: of)?|min\\.?)?\\s*(?:\\d[\\d,]*\\s*(?:-|–|to)\\s*)?(\\d[\\d,]*)\\s*(?:${unit})`,
      'gi',
    );
    const found = [...text.matchAll(re)]
      .filter((m) => !m[1])
      .map((m) => Number(m[2]!.replace(/,/g, '')))
      .filter((n) => n >= 10);
    return found.length ? Math.max(...found) : undefined;
  };
  const words = find('words?\\b');
  const characters = find('char(?:acter)?s?\\b');
  return { ...(words && { words }), ...(characters && { characters }) };
}
