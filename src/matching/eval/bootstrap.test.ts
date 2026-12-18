import { describe, expect, it } from 'vitest';
import { bootstrapMean } from './bootstrap';

describe('bootstrapMean', () => {
  it('is deterministic and brackets the mean', () => {
    const v = [0, 0.1, 0.2, 0.4, 1, 0, 0.3];
    const a = bootstrapMean(v);
    expect(a).toEqual(bootstrapMean(v));
    expect(a.mean).toBeCloseTo(2 / 7);
    expect(a.low).toBeLessThan(a.mean);
    expect(a.high).toBeGreaterThan(a.mean);
  });
  it('has no width when every recruiter has the same value', () => {
    expect(bootstrapMean([0.5, 0.5, 0.5])).toEqual({ mean: 0.5, low: 0.5, high: 0.5 });
  });
  it('covers zero for symmetric differences', () => {
    const r = bootstrapMean([0.2, -0.2, 0.1, -0.1, 0.3, -0.3]);
    expect(r.low).toBeLessThan(0);
    expect(r.high).toBeGreaterThan(0);
  });
});
