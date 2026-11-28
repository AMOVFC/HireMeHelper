import { describe, expect, it } from 'vitest';
import { candidatesFor, savedAnswerFor, valueFor } from '@/core/answers';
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
    const list = candidatesFor('education.degree', p);
    expect(list.slice(0, 2)).toEqual(["Bachelor's Degree", 'Bachelor of Science']);
    // Built-in synonyms come last, so forms that say "Bachelors" still match.
    expect(list).toContain('Bachelors');
  });
});

describe('saved answers', () => {
  it('match exactly, or when one question contains the other', () => {
    const p = emptyProfile();
    p.savedAnswers = { 'Are you at least 18 years of age?': 'Yes', 'Start date?': 'June' };
    expect(savedAnswerFor('ARE YOU AT LEAST 18 YEARS OF AGE', p)).toBe('Yes');
    expect(savedAnswerFor('Are you at least 18 years of age? (required)', p)).toBe('Yes');
    // Short questions only match exactly, so "Start date?" doesn't answer everything.
    expect(savedAnswerFor('Start date of your most recent role?', p)).toBeNull();
  });
});

describe('answer synonyms', () => {
  it('adds the wordings forms use, after the user’s own answers', () => {
    const p = emptyProfile();
    expect(candidatesFor('contact.phoneType', p)).toEqual([
      'Mobile',
      'Cellular',
      'Cell',
      'Mobile Phone',
      'Home Cellular',
      'Personal Mobile',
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
    // Commuting depends on where you live (seen live on Lever: "within commuting distance
    // to our Wilmington, DE office?"), so it's answered only when the city is yours.
    ['Can you commute to our Chicago office?', 'logistics.livesInJobCity'],
    ['Are you within commuting distance to our Wilmington, DE office?', 'logistics.livesInJobCity'],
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
