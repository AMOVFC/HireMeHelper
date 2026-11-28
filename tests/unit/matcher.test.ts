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
    ['Surname*', 'contact.lastName'],
    ['Email Address', 'contact.email'],
    ['LinkedIn Profile (optional)', 'contact.linkedin'],
  ])('maps %s', (label, key) => {
    expect(matchLabel(label)).toBe(key);
  });

  it('returns null for unknown labels', () => {
    expect(matchLabel('Why do you want to work here?')).toBeNull();
  });
});
