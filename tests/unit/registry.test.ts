import { describe, expect, it } from 'vitest';
import { findAdapter } from '@/adapters/registry';

describe('findAdapter', () => {
  it('detects Greenhouse boards', () => {
    const a = findAdapter(new URL('https://job-boards.greenhouse.io/acme/jobs/123'), document);
    expect(a?.name).toBe('greenhouse');
  });

  it('returns null on unsupported sites', () => {
    expect(findAdapter(new URL('https://example.com/careers'), document)).toBeNull();
  });
});
