import { describe, expect, it } from 'vitest';
import type { PairHistory } from '../eval/history';
import { buildSemanticIndex, defaultWeightOf, GRADE_WEIGHT } from './index';

const unit = (...v: number[]) => {
  const n = Math.hypot(...v);
  return Float32Array.from(v.map((x) => x / n));
};
const h = (roleId: string, strong: boolean, extra: Partial<PairHistory> = {}): PairHistory => ({
  recruiterId: 'r1', roleId, firstAt: new Date('2025-12-01'), saved: false, submitted: 1, strong, imported: false, ...extra,
});
const asOf = new Date('2026-01-01');
const vectors = new Map([
  ['a', unit(1, 0, 0)],
  ['b', unit(0, 1, 0)],
  ['c', unit(1, 1, 0)],
  ['d', unit(0, 0, 1)],
]);

describe('weights', () => {
  it('strong 2, weak 1', () => {
    expect(GRADE_WEIGHT).toEqual({ strong: 2, weak: 1 });
    expect(defaultWeightOf(h('a', true))).toBe(2);
    expect(defaultWeightOf(h('a', false))).toBe(1);
  });
  it('custom weightOf is used', () => {
    const idx = buildSemanticIndex(asOf, [h('a', true)], vectors, { weightOf: () => 7 });
    expect(idx.pastRoles('r1')[0].weight).toBe(7);
  });
});

describe('features', () => {
  const idx = buildSemanticIndex(asOf, [h('a', true), h('b', false)], vectors);
  it('centroid is the normalized weighted mean', () => {
    const v = idx.recruiterVector('r1')!;
    const n = Math.hypot(2, 1);
    expect(v[0]).toBeCloseTo(2 / n);
    expect(v[1]).toBeCloseTo(1 / n);
    const f = idx.features('r1', 'c');
    const expected = (2 / n) * Math.SQRT1_2 + (1 / n) * Math.SQRT1_2;
    expect(f.centroidSim).toBeCloseTo(expected);
    expect(f.nPastRoles).toBe(2);
  });
  it('nearest picks the closest past role', () => {
    const near = idx.features('r1', 'd');
    expect(near.nearestSim).toBeCloseTo(0);
    const f = buildSemanticIndex(asOf, [h('a', true), h('d', false)], new Map([...vectors, ['e', unit(0.1, 0, 1)]])).features('r1', 'e');
    expect(f.nearestRoleId).toBe('d');
    expect(idx.similarPastRoles('r1', 'c', 1)[0].similarity).toBeCloseTo(Math.SQRT1_2);
  });
  it('excludes the candidate itself', () => {
    const f = idx.features('r1', 'a');
    expect(f.nearestRoleId).toBe('b');
    expect(f.nearestSim).toBeCloseTo(0);
    expect(f.centroidSim).toBeCloseTo(0); // centroid is just b
    expect(idx.similarPastRoles('r1', 'a').map((s) => s.roleId)).toEqual(['b']);
  });
  it('single past role equal to candidate gives nulls', () => {
    const one = buildSemanticIndex(asOf, [h('a', true)], vectors).features('r1', 'a');
    expect(one.centroidSim).toBeNull();
    expect(one.nearestSim).toBeNull();
    expect(one.nearestRoleId).toBeNull();
  });
  it('cold start recruiter has nulls and no vector', () => {
    const f = idx.features('nobody', 'a');
    expect(f).toEqual({ centroidSim: null, nearestSim: null, nearestRoleId: null, nPastRoles: 0 });
    expect(idx.recruiterVector('nobody')).toBeNull();
  });
  it('candidate without a vector is null, not NaN; past roles without vectors are ignored', () => {
    const f = idx.features('r1', 'zzz');
    expect(f.centroidSim).toBeNull();
    expect(f.nearestSim).toBeNull();
    const withMissing = buildSemanticIndex(asOf, [h('a', true), h('nov', true)], vectors);
    expect(withMissing.pastRoles('r1')).toHaveLength(2);
    expect(withMissing.features('r1', 'c').nPastRoles).toBe(1);
  });
});

describe('centerVectors', () => {
  it('returns unit vectors and caches per input map', async () => {
    const { centerVectors } = await import('./index');
    const m = new Map<string, Float32Array>([
      ['a', Float32Array.from([1, 0, 0])],
      ['b', Float32Array.from([0, 1, 0])],
      ['c', Float32Array.from([0.6, 0.8, 0])],
    ]);
    const c = centerVectors(m);
    for (const v of c.values()) {
      expect(Math.hypot(...v)).toBeCloseTo(1, 5);
    }
    expect(centerVectors(m)).toBe(c);
    expect(c.size).toBe(3);
  });
});
