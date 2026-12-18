import { describe, expect, it } from 'vitest';
import type { PairHistory } from '../eval/history';
import { buildSemanticIndex } from './index';
import { createSemanticRanker } from './ranker';

const unit = (...v: number[]) => {
  const n = Math.hypot(...v);
  return Float32Array.from(v.map((x) => x / n));
};
const asOf = new Date('2026-01-01');
const hist = (roleId: string, saved: boolean, submitted: number): PairHistory => ({
  recruiterId: 'r1', roleId, firstAt: new Date('2025-12-01'), saved, submitted, strong: true, imported: false,
});
const vectors = new Map([
  ['a', unit(1, 0, 0)],
  ['b', unit(0, 1, 0)],
  ['x', unit(1, 0.1, 0)],
  ['y', unit(0, 1, 0.2)],
  ['z', unit(0, 0, 1)],
]);
const meta = new Map([
  ['a', { title: 'Backend Eng', company: 'Acme' }],
  ['b', { title: 'Designer', company: null }],
]);
const make = (history: PairHistory[], mode?: 'centroid' | 'nearest' | 'blend') =>
  createSemanticRanker({
    mode,
    loaders: { index: async () => buildSemanticIndex(asOf, history, vectors), meta: async () => meta },
  });

describe('semantic ranker', () => {
  it('sorts by score, stable on ties, with saved/submitted wording', async () => {
    const r = make([hist('a', true, 0), hist('b', false, 2)]);
    const out = await r.rank('r1', { asOf, candidateRoleIds: ['z', 'y', 'x', 'nov'] });
    expect(out.map((s) => s.roleId).slice(0, 2)).toEqual(['x', 'y']);
    for (let i = 1; i < out.length; i++) expect(out[i - 1].score).toBeGreaterThanOrEqual(out[i].score);
    const x = out.find((s) => s.roleId === 'x')!;
    expect(x.reasons[0].text).toMatch(/^Similar to Backend Eng at Acme \(similarity \d\.\d\d\), which you saved$/);
    const y = out.find((s) => s.roleId === 'y')!;
    expect(y.reasons[0].text).toMatch(/^Similar to Designer \(similarity \d\.\d\d\), which you submitted to$/);
    expect(y.reasons[0].kind).toBe('similar_past_role');
    expect(out.find((s) => s.roleId === 'nov')!.score).toBe(-1); // no vector ranks last for a recruiter with history
  });
  it('cold start: zeros and no reasons', async () => {
    const out = await make([]).rank('r1', { asOf, candidateRoleIds: ['x', 'y'] });
    expect(out.map((s) => s.score)).toEqual([0, 0]);
    expect(out.every((s) => s.reasons.length === 0)).toBe(true);
    expect(out.map((s) => s.roleId)).toEqual(['x', 'y']);
  });
  it('missing vector scores -1 (last), not NaN', async () => {
    const out = await make([hist('a', true, 0)], 'blend').rank('r1', { asOf, candidateRoleIds: ['nov'] });
    expect(out[0].score).toBe(-1);
    expect(Number.isNaN(out[0].score)).toBe(false);
  });
});
