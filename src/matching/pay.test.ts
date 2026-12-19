import { describe, expect, it } from 'vitest';
import { payOf } from './pay';

describe('payOf', () => {
  it.each([
    ['EUR 40-60k (flexible) + up to 30% bonus', 60000, null],
    ['EUR90-110k + 1-1.5% equity', 110000, null],
    ['EUR 60-80k + equity', 93000, 93000],
    ['CAD $120,000 - $140,000.', 100700, 100700],
    ['NT$3M–3.5M TWD total annual compensation (approx. $92K–$108K USD)', 108000, 108000],
    ['Base salary to be determined', null, null],
    ['$150k - $200k', '200000', 200000],
  ])('%s with %s', (comp, max, want) => {
    expect(payOf(comp, max)).toBe(want);
  });
});
