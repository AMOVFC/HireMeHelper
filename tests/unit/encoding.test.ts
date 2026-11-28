import { describe, expect, it } from 'vitest';
import { fromBase64, toBase64 } from '@/core/encoding';

describe('base64 encoding', () => {
  it('round-trips binary data larger than one chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 31) % 256);
    expect(fromBase64(toBase64(bytes.buffer))).toEqual(bytes);
  });
});
