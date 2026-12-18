import { describe, expect, it } from 'vitest';
import { ndcgAtK, recallAtK } from './metrics';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`);

describe('recallAtK', () => {
  it('perfect = 1', () => expect(recallAtK(['a', 'b', 'x'], new Set(['a', 'b']))).toBe(1));
  it('no hits = 0', () => expect(recallAtK(['x', 'y'], new Set(['a']))).toBe(0));
  it('half the positives', () => expect(recallAtK(['a', 'x', 'y'], new Set(['a', 'b']))).toBe(0.5));
  it('denominator capped at k with many positives', () => {
    const pos = new Set(ids(25));
    expect(recallAtK(ids(25), pos, 10)).toBe(1);
  });
  it('ignores hits below k', () => expect(recallAtK([...ids(10).map((i) => 'n' + i), 'a'], new Set(['a']))).toBe(0));
  it('empty positives = 0', () => expect(recallAtK(['a'], new Set())).toBe(0));
});

describe('ndcgAtK', () => {
  it('perfect = 1', () => expect(ndcgAtK(['a', 'b', 'x'], new Set(['a', 'b']))).toBeCloseTo(1));
  it('no hits = 0', () => expect(ndcgAtK(['x'], new Set(['a']))).toBe(0));
  it('single hit at rank 3 = 1/log2(4) = 0.5', () =>
    expect(ndcgAtK(['x', 'y', 'a'], new Set(['a']))).toBeCloseTo(0.5));
  it('two positives, hits at rank 1 and 3', () => {
    const dcg = 1 + 0.5;
    const idcg = 1 + 1 / Math.log2(3);
    expect(ndcgAtK(['a', 'x', 'b'], new Set(['a', 'b']))).toBeCloseTo(dcg / idcg);
  });
  it('IDCG over min(|pos|,k): 25 positives, top 10 all hits = 1', () =>
    expect(ndcgAtK(ids(25), new Set(ids(25)), 10)).toBeCloseTo(1));
});
