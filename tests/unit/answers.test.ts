import { describe, expect, it } from 'vitest';
import { candidatesFor, valueFor } from '@/core/answers';
import { emptyProfile } from '@/core/profile';
import { matchLabel } from '@/matcher';

describe('fallback answers', () => {
  it('tries the main answer, then the fallbacks in order, without duplicates', () => {
    const p = emptyProfile();
    p.education = [
      { school: 'NYU', degree: 'BS', major: 'Software Engineering', gradYear: '2027' },
    ];
    p.fallbacks['education.major'] = ['Computer Science', 'Software Engineering', 'Engineering'];
    expect(candidatesFor('education.major', p)).toEqual([
      'Software Engineering',
      'Computer Science',
      'Engineering',
    ]);
  });

  it('uses fallbacks alone when there is no main answer', () => {
    const p = emptyProfile();
    p.fallbacks['education.degree'] = ["Bachelor's Degree", 'Bachelor of Science'];
    expect(candidatesFor('education.degree', p)).toEqual([
      "Bachelor's Degree",
      'Bachelor of Science',
    ]);
  });
});

describe('relocation vs on-site vs already living there', () => {
  it.each([
    ['Are you willing to relocate?', 'logistics.willingToRelocate'],
    [
      'Would you be willing to relocate to work on-site in New York?',
      'logistics.willingToRelocate',
    ],
    ['Do you currently live in the New York City area?', 'logistics.livesInJobCity'],
    ['Are you already based in New York?', 'logistics.livesInJobCity'],
    ['Are you able to work on-site 3 days a week?', 'logistics.onsiteOk'],
    ['This role is in-office. Are you comfortable with that?', 'logistics.onsiteOk'],
    ['Can you commute to our Chicago office?', 'logistics.onsiteOk'],
  ])('%s', (label, key) => {
    expect(matchLabel(label)).toBe(key);
  });

  it('answers "already live there" only when the question names your city', () => {
    const p = emptyProfile();
    p.contact.city = 'New York';
    const key = 'logistics.livesInJobCity';
    expect(valueFor(key, p, 'Do you currently live in the New York City area?')).toBe('Yes');
    expect(valueFor(key, p, 'Do you currently live in Chicago?')).toBeNull();
  });

  it('keeps relocation and on-site answers separate', () => {
    const p = emptyProfile();
    p.logistics = { willingToRelocate: false, onsiteOk: true };
    expect(valueFor('logistics.willingToRelocate', p)).toBe('No');
    expect(valueFor('logistics.onsiteOk', p)).toBe('Yes');
  });
});
