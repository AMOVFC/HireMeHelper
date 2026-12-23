import { describe, expect, it } from 'vitest';
import { bestOption, candidatesFor, savedAnswerFor, valueFor } from '@/core/answers';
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

describe('answers that must not flip', () => {
  it('does not stretch a saved answer over a question that changes its meaning', () => {
    const p = emptyProfile();
    p.savedAnswers = { 'Are you able to work in the US?': 'Yes' };
    expect(savedAnswerFor('Are you able to work in the US? (required)', p)).toBe('Yes');
    expect(savedAnswerFor('Are you able to work in the US without sponsorship?', p)).toBeNull();
  });

  it.each([
    ['Asian', ['Black', 'Caucasian', 'East Asian'], 2],
    ['Male', ['Cisgender Female', 'Cisgender Male'], 1],
    ['White', ['', 'Caucasian / White (not Hispanic)'], 1],
    ['I am not a protected veteran', ['Protected veteran', 'I am a veteran'], -1],
    ['BS Computer Science', ['Science', 'Computer Science'], 1],
    ['No, I do not have a disability', ['Yes', 'No'], 1],
  ])('%s', (wanted, options, index) => {
    expect(bestOption(wanted, options)).toBe(index);
  });

  it('answers "without sponsorship" from both authorization answers', () => {
    const p = emptyProfile();
    const answer = () => valueFor('authorization.withoutSponsorship', p);
    p.authorization = { authorizedToWork: true, needsSponsorship: false };
    expect(answer()).toBe('Yes');
    p.authorization.needsSponsorship = true;
    expect(answer()).toBe('No');
    p.authorization.needsSponsorship = null;
    expect(answer()).toBeNull();
  });
});

describe('two options that both say yes', () => {
  it('leaves the choice to the user', () => {
    const options = ['Yes - I live within commuting distance', 'Yes - I would relocate', 'No'];
    expect(bestOption('Yes', options)).toBe(-1);
    expect(bestOption('No', options)).toBe(2);
    expect(bestOption('Yes', ['Yes, I am authorized', 'No'])).toBe(0);
  });
});

describe('graduation dates', () => {
  it('does not match a term on the year alone', () => {
    const terms = ['December 2026/January 2027', 'Fall 2027'];
    expect(bestOption('2027', terms)).toBe(-1);
    expect(bestOption('2027', terms.slice(0, 1))).toBe(-1);
    expect(bestOption('2027', ['2026', '2027 or 2028'])).toBe(1);
  });

  it('knows May is the spring term', () => {
    const p = emptyProfile();
    p.education = [{ school: '', degree: '', major: '', start: '', gradYear: '2027-05', gpa: '' }];
    expect(candidatesFor('education.gradYear', p)).toEqual(['May 2027', 'Spring 2027', '2027']);
  });
});
