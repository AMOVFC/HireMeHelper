import { describe, expect, it } from 'vitest';
import { DECLINE, emptyProfile } from '@/core/profile';
import { exportProfile, importProfile } from '@/core/storage';

describe('profile', () => {
  it('defaults EEO answers to decline', () => {
    const p = emptyProfile();
    expect(Object.values(p.eeo).every((v) => v === DECLINE)).toBe(true);
  });

  it('round-trips through JSON export and import', () => {
    const p = emptyProfile();
    p.contact.email = 'test@example.com';
    expect(importProfile(exportProfile(p))).toEqual(p);
  });

  it('rejects unknown versions', () => {
    expect(() => importProfile('{"version":2}')).toThrow();
  });
});
