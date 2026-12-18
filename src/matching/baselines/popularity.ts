import type { Ranker } from '../types';

/** STUB: another builder replaces the body. Scores 0 for every candidate. */
export const popularityRanker: Ranker = {
  name: 'popularity',
  async rank(_recruiterId, ctx) {
    return ctx.candidateRoleIds.map((roleId) => ({ roleId, score: 0, reasons: [] }));
  },
};
