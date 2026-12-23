export interface DateParts {
  year: number;
  month?: number;
  day?: number;
}

/**
 * Parses the date formats people write: "2025-06", "2025/06", "06/2025", "6-2025",
 * "June 2025", "Jun, 2025", "2025". Returns null for blanks and words like "Present".
 */
export function parseDate(text: string | undefined): DateParts | null {
  const t = (text ?? '').trim();
  if (!t) return null;
  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
  ];
  const ok = (year: number, month?: number, day?: number): DateParts | null =>
    month !== undefined && (month < 1 || month > 12)
      ? null
      : { year, ...(month !== undefined ? { month } : {}), ...(day !== undefined ? { day } : {}) };
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(t);
  if (m) return ok(+m[1]!, +m[2]!, m[3] ? +m[3] : undefined);
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(t);
  if (m) return ok(+m[2]!, +m[1]!);
  m = /^([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(t);
  if (m) {
    const month = months.indexOf(m[1]!.toLowerCase()) + 1;
    if (month > 0) return ok(+m[2]!, month);
  }
  m = /^(\d{4})$/.exec(t);
  if (m) return ok(+m[1]!);
  return null;
}
