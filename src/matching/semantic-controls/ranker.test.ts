import { describe, expect, it } from 'vitest';
import { rotateProfiles } from './ranker';

describe('rotateProfiles', () => {
  it('gives every recruiter someone else, each used once, whatever the input order', () => {
    const m = rotateProfiles(['c', 'a', 'b', 'a']);
    expect([...m.entries()].every(([k, v]) => k !== v)).toBe(true);
    expect([...m.values()].sort()).toEqual(['a', 'b', 'c']);
    expect(rotateProfiles(['a', 'b', 'c'])).toEqual(m);
  });
});
