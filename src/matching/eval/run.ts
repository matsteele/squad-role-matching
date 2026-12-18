import type { Ranker } from '../types';
import type { Holdout } from './holdout';
import { ndcgAtK, recallAtK } from './metrics';

export interface EvalRow {
  name: string;
  recallStrong: number;
  ndcgStrong: number;
  recallAny: number;
  ndcgAny: number;
  nStrong: number;
  nAny: number;
  coverage: number;
  msPerRecruiter: number;
  dropped: number;
  note?: string;
  perRecruiter: RecruiterResult[];
}

export interface RecruiterResult {
  recruiterId: string;
  /** null when the recruiter has no strong picks in the window. */
  recallStrong: number | null;
  recallAny: number | null;
  /** The recruiter's full candidate list, best first. */
  ranked: string[];
}

/** Deterministic seeded hash (FNV-1a) in [0, 1). Used for tie-breaks and the random baseline. */
export function seededHash(seed: string, id: string): number {
  let h = 2166136261;
  const s = seed + '|' + id;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const TIE_SEED = 'eval-tiebreak';
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export async function evaluate(rankers: Ranker[], h: Holdout, k = 10, leaky: string[] = []): Promise<EvalRow[]> {
  const rows: EvalRow[] = [];
  for (const ranker of rankers) {
    const rs: number[] = [], ns: number[] = [], ra: number[] = [], na: number[] = [];
    let covered = 0, scored = 0, dropped = 0;
    const perRecruiter: RecruiterResult[] = [];
    const t0 = Date.now();
    for (const [rid, rec] of h.recruiters) {
      if (rec.strong.size === 0 && rec.any.size === 0) continue;
      scored++;
      const ordered = rec.candidates.slice().sort((a, b) => seededHash('cand', a) - seededHash('cand', b));
      const out = await ranker.rank(rid, { asOf: h.asOf, candidateRoleIds: ordered });
      const allowed = new Set(rec.candidates);
      const score = new Map<string, number>();
      for (const s of out) {
        if (!allowed.has(s.roleId)) { dropped++; continue; }
        score.set(s.roleId, s.score);
      }
      const ranked = rec.candidates
        .map((id) => ({ id, s: score.get(id) ?? -Infinity, t: seededHash(TIE_SEED, id) }))
        .sort((a, b) => (a.s === b.s ? a.t - b.t : a.s > b.s ? -1 : 1))
        .map((x) => x.id);
      const vals = [...score.values()];
      if (vals.some((v) => v !== vals[0])) covered++;
      if (rec.strong.size) {
        rs.push(recallAtK(ranked, rec.strong, k));
        ns.push(ndcgAtK(ranked, rec.strong, k));
      }
      if (rec.any.size) {
        ra.push(recallAtK(ranked, rec.any, k));
        na.push(ndcgAtK(ranked, rec.any, k));
      }
      perRecruiter.push({
        recruiterId: rid,
        recallStrong: rec.strong.size ? rs[rs.length - 1] : null,
        recallAny: rec.any.size ? ra[ra.length - 1] : null,
        ranked,
      });
    }
    rows.push({
      name: ranker.name,
      recallStrong: mean(rs),
      ndcgStrong: mean(ns),
      recallAny: mean(ra),
      ndcgAny: mean(na),
      nStrong: rs.length,
      nAny: ra.length,
      coverage: scored ? covered / scored : 0,
      msPerRecruiter: scored ? (Date.now() - t0) / scored : 0,
      dropped,
      note: leaky.includes(ranker.name) ? '†' : undefined,
      perRecruiter,
    });
  }
  return rows;
}
