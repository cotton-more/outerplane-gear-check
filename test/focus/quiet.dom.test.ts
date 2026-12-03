// @vitest-environment jsdom
// The silenced advice keys in localStorage: a malformed value reads as an empty set, the keys round-trip.
import { beforeEach, describe, expect, it } from 'vitest';
import { QUIET_KEY, readQuiet, writeQuiet } from '@/features/focus/advice';
import { storage } from '@/shared/storage';

beforeEach(() => localStorage.clear());

describe('readQuiet / writeQuiet', () => {
  it('nothing stored, junk or not an array — an empty set; non-strings are dropped', () => {
    expect(readQuiet().size).toBe(0);
    localStorage.setItem(storage.key(QUIET_KEY), '{not json');
    expect(readQuiet().size).toBe(0);
    localStorage.setItem(storage.key(QUIET_KEY), '{"a":1}');
    expect(readQuiet().size).toBe(0);
    localStorage.setItem(storage.key(QUIET_KEY), '["a",3,null,"b"]');
    expect([...readQuiet()]).toEqual(['a', 'b']);
  });

  it('round trip keeps the keys in order', () => {
    writeQuiet(new Set(['weak:h1:D|0', 'raised:h2:B>A@2026-11-18']));
    expect([...readQuiet()]).toEqual(['weak:h1:D|0', 'raised:h2:B>A@2026-11-18']);
  });
});
