import type { Ranker } from '../types';
import { seededHash } from '../eval/run';

/** Seeded sanity floor: deterministic pseudo-random score per (recruiter, role). */
export const randomRanker: Ranker = {
  name: 'random',
  async rank(recruiterId, ctx) {
    return ctx.candidateRoleIds.map((roleId) => ({
      roleId,
      score: seededHash('random:' + recruiterId, roleId),
      reasons: [],
    }));
  },
};
