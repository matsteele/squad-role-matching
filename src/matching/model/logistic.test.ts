import { describe, expect, it } from 'vitest';
import { contributions, fitLogistic, logit, predict } from './logistic';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

const TRUE = { b0: -0.5, b: [1.5, -2.0, 0.7] };
const SCALE = [1, 3, 0.5];
const SHIFT = [2, -4, 10];

function make(n: number, seed: number) {
  const r = rng(seed);
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = SCALE.map((s, j) => SHIFT[j] + s * gauss(r));
    let z = TRUE.b0;
    for (let j = 0; j < 3; j++) z += TRUE.b[j] * x[j];
    // true coefs are on the original scale; recentre so base rate is moderate
    z -= TRUE.b.reduce((a, c, j) => a + c * SHIFT[j], 0);
    X.push(x);
    y.push(r() < 1 / (1 + Math.exp(-z)) ? 1 : 0);
  }
  return { X, y };
}
const features = ['a', 'b', 'c'];

describe('fitLogistic', () => {
  const { X, y } = make(5000, 42);
  const m = fitLogistic(X, y, { features, l2: 1e-3 });

  it('recovers coefficients on the original scale', () => {
    for (let j = 0; j < 3; j++) {
      const orig = m.coef[j] / m.std[j];
      expect(Math.abs(orig - TRUE.b[j])).toBeLessThan(0.15 * Math.abs(TRUE.b[j]) + 0.05);
    }
  });

  it('is deterministic', () => {
    const m2 = fitLogistic(X, y, { features, l2: 1e-3 });
    expect(m2).toEqual(m);
  });

  it('contributions plus intercept equal the logit; predict is sigmoid', () => {
    for (const x of X.slice(0, 20)) {
      const c = contributions(m, x);
      expect(m.intercept + c.reduce((a, b) => a + b, 0)).toBeCloseTo(logit(m, x), 9);
      expect(predict(m, x)).toBeCloseTo(1 / (1 + Math.exp(-logit(m, x))), 9);
    }
  });

  it('gives a constant column coef 0', () => {
    const Xc = X.map((x) => [...x, 7]);
    const mc = fitLogistic(Xc, y, { features: [...features, 'k'], l2: 1e-3 });
    expect(mc.coef[3]).toBe(0);
    expect(mc.coef[0]).toBeCloseTo(m.coef[0], 4);
  });

  it('works on a column subset', () => {
    const ms = fitLogistic(X.map((x) => [x[0], x[1]]), y, { features: ['a', 'b'] });
    expect(ms.coef.length).toBe(2);
    expect(ms.coef[1]).toBeLessThan(0);
  });

  it('honours sampleWeight (weight 2 == duplicated rows; zero weight == dropped)', () => {
    const sub = make(800, 7);
    const dupX = [...sub.X, ...sub.X.slice(0, 400)];
    const dupY = [...sub.y, ...sub.y.slice(0, 400)];
    const a = fitLogistic(dupX, dupY, { features, l2: 0.5 });
    const w = sub.X.map((_, i) => (i < 400 ? 2 : 1));
    const b = fitLogistic(sub.X, sub.y, { features, l2: 0.5, sampleWeight: w });
    for (let j = 0; j < 3; j++) expect(b.coef[j]).toBeCloseTo(a.coef[j], 5);
    const w0 = sub.X.map((_, i) => (i < 400 ? 1 : 0));
    const c = fitLogistic(sub.X, sub.y, { features, l2: 0.5, sampleWeight: w0 });
    const d = fitLogistic(sub.X.slice(0, 400), sub.y.slice(0, 400), { features, l2: 0.5 });
    expect(c.intercept).toBeCloseTo(d.intercept, 5);
    expect(c.coef[1] / c.std[1]).toBeCloseTo(d.coef[1] / d.std[1], 5);
  });
});
