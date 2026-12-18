import { sql } from '../db';
import { loadHistoryBefore } from '../eval/history';
import { loadSemanticIndex } from '../semantic/index';
import type { Ranker, RecruiterId, RoleId } from '../types';

// Sanity floors for the semantic ranker, not product rankers. `npm run eval` discovers them; the demo must not
// register them. Semantic only shows personal fit to the extent that it beats both.

let jdLengths: Promise<Map<RoleId, number>> | null = null;
function loadJdLengths(): Promise<Map<RoleId, number>> {
  if (!jdLengths) {
    const p = sql<{ id: string; n: number }[]>`
      select id, coalesce(length("enhancedJd"), 0)::int as n from public."Role"`.then(
      (rows) => new Map(rows.map((r) => [String(r.id), r.n])),
    );
    p.catch(() => {
      if (jdLengths === p) jdLengths = null;
    });
    jdLengths = p;
  }
  return jdLengths;
}

/** Same list for everyone: longest description first. Uses nothing about the recruiter. */
export const jdLengthRanker: Ranker = {
  name: 'control-jd-length',
  async rank(_recruiterId, ctx) {
    const len = await loadJdLengths();
    return ctx.candidateRoleIds.map((roleId) => ({ roleId, score: len.get(roleId) ?? 0, reasons: [] }));
  },
};

/** Each recruiter mapped to another recruiter's id: sort, then rotate by `shift`. */
export function rotateProfiles(ids: RecruiterId[], shift = 1): Map<RecruiterId, RecruiterId> {
  const sorted = [...new Set(ids)].sort();
  return new Map(sorted.map((id, i) => [id, sorted[(i + shift) % sorted.length]]));
}

/** The semantic score computed from someone else's history. Recruiters with no history still get 0. */
export function createShuffledProfileRanker(shift = 1, name = 'control-shuffled-profile'): Ranker {
  const swaps = new Map<number, Promise<Map<RecruiterId, RecruiterId>>>();
  const swapFor = (asOf: Date) => {
    const key = asOf.getTime();
    let p = swaps.get(key);
    if (!p) {
      p = loadHistoryBefore(asOf).then((h) => rotateProfiles(h.map((x) => x.recruiterId), shift));
      p.catch(() => swaps.delete(key));
      swaps.set(key, p);
    }
    return p;
  };
  return {
    name,
    async rank(recruiterId, ctx) {
      const [index, swap] = await Promise.all([loadSemanticIndex(ctx.asOf), swapFor(ctx.asOf)]);
      const other = swap.get(recruiterId);
      return ctx.candidateRoleIds.map((roleId) => ({
        roleId,
        score: other ? (index.features(other, roleId).centroidSim ?? -1) : 0,
        reasons: [],
      }));
    },
  };
}

export const rankers: Ranker[] = [jdLengthRanker, createShuffledProfileRanker()];
