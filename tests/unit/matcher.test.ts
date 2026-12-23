import { describe, expect, it } from 'vitest';
import { matchLabel, normalize } from '@/matcher';

describe('normalize', () => {
  it('lowercases and strips required markers', () => {
    expect(normalize('  First Name * ')).toBe('first name');
  });
});

describe('matchLabel', () => {
  it.each([
    ['First Name', 'contact.firstName'],
    ['Surname*', 'legalName.last'],
    ['Email Address', 'contact.email'],
    ['LinkedIn Profile (optional)', 'contact.linkedin'],
  ])('maps %s', (label, key) => {
    expect(matchLabel(label)).toBe(key);
  });

  it('returns null for unknown labels', () => {
    expect(matchLabel('Why do you want to work here?')).toBeNull();
  });

  // Each of these once got a wrong answer.
  it.each([
    [
      'Are you authorized to work in the US without visa sponsorship?',
      'authorization.withoutSponsorship',
    ],
    [
      'Can you work in the US without sponsorship now or in the future?',
      'authorization.withoutSponsorship',
    ],
    ['I will not require sponsorship', 'authorization.withoutSponsorship'],
    [
      'Will you require sponsorship to be authorized to work in the US?',
      'authorization.needsSponsorship',
    ],
    ['Are you authorized to work in the US? If not, will you need sponsorship?', null],
    ['Are you legally authorized to work in Canada?', null],
    ['Will you require visa sponsorship to work in the United Kingdom?', null],
    ['Have you ever worked with Kubernetes?', null],
    ['Have you ever been employed by a competitor?', null],
    ['Have you ever worked for Acme?', 'misc.previouslyWorkedHere'],
    ['Do you require relocation assistance?', null],
    ['Are you willing to relocate?', 'logistics.willingToRelocate'],
    ['How did you learn to program?', null],
    ['How did you learn about this role?', 'misc.howDidYouHear'],
    ['Major accomplishments', null],
    ['Mobile development experience', null],
    ['Describe your experience with hybrid cloud', null],
    ['Do you need an accommodation for a disability?', null],
    ['Describe a race condition you fixed', null],
    ['Email a friend about this job', null],
    ['Are you at least 18 years of age?', 'misc.over18'],
    ['If yes, what kind of sponsorship?', null],
    ['Are you enrolled in a graduate program with a graduation date in 2027?', null],
    ['Please indicate your expected graduation year', 'education.gradYear'],
    ['Completion date of your highest degree (mm/yyyy)', null],
    ['Are you now or have you ever been employed by a company that audits us?', null],
    ['What is the soonest date you would be available to start?', 'misc.availableFrom'],
    ['What is your preferred first name?', 'contact.firstName'],
    ['Please list legal first and last name', 'name.legalFull'],
    ['Are you under 18 years of age?', null],
    ['Earliest start date?', 'misc.availableFrom'],
    ['Which state or province do you currently live in?', 'contact.state'],
    ['Where are you currently located?', null],
    ['Do you currently live in New York?', 'logistics.livesInJobCity'],
    ['Are you a former Acme employee?', 'misc.previouslyWorkedHere'],
    ['Are you a current or former government employee?', null],
    ['Current or most recent job title?', 'work.latestTitle'],
    ['Are you authorized to work in the locations you selected in your previous response?', null],
    ['School email', null],
    ['School address', null],
    ['Are you currently living outside the US?', null],
  ])('%s', (label, key) => {
    expect(matchLabel(label)).toBe(key);
  });
});
