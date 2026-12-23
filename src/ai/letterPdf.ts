import { PDFDocument, StandardFonts, type PDFFont } from 'pdf-lib';
import type { Profile } from '@/core/profile';
import { fullName } from './draft';

const SIZE = 11;
const LINE = 15;
const MARGIN = 72;
const PAGE: [number, number] = [612, 792]; // US Letter

/** Lays the letter out as a plain one-column PDF with the applicant's details on top. */
export async function letterPdf(text: string, profile: Profile, date = new Date()): Promise<File> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const name = fullName(profile);
  const { email, phone, linkedin } = profile.contact;
  const contact = [email, phone, linkedin].filter((s) => s.trim()).join('  |  ');
  const day = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const all = clean([name, contact, day, text].join('\n'));
  const missing = unsupported(all, font);
  if (missing.length) {
    throw new Error(
      `The PDF font has no ${missing.join(' ')}. Replace ${missing.length === 1 ? 'it' : 'them'}, or attach your own file.`,
    );
  }

  let page = pdf.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  const write = (line: string, f: PDFFont, size: number, gap: number) => {
    if (y < MARGIN) {
      page = pdf.addPage(PAGE);
      y = PAGE[1] - MARGIN;
    }
    if (line) page.drawText(line, { x: MARGIN, y, size, font: f });
    y -= gap;
  };
  const block = (s: string, f = font, size = SIZE, gap = LINE) => {
    for (const row of clean(s).split('\n'))
      for (const line of wrap(row, f, size, PAGE[0] - 2 * MARGIN)) write(line, f, size, gap);
  };

  if (name) block(name, bold, 15, 18);
  if (contact) block(contact, font, 10, LINE);
  y -= 10;
  block(day);
  y -= 10;
  block(text);

  pdf.setTitle(name ? `Cover letter - ${name}` : 'Cover letter');
  const bytes = await pdf.save();
  const fileName = `${[...name.split(/\s+/), 'Cover', 'Letter'].filter(Boolean).join('_')}.pdf`;
  return new File([new Uint8Array(bytes)], fileName, { type: 'application/pdf' });
}

function clean(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u2010\u2011]/g, '-');
}

/** The built-in PDF fonts cover Western European characters only. */
function unsupported(text: string, font: PDFFont): string[] {
  const known = new Set(font.getCharacterSet());
  return [...new Set(text)].filter((c) => c !== '\n' && !known.has(c.codePointAt(0)!));
}

function wrap(row: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of row.split(/ +/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}
