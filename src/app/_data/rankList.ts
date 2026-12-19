import { AS_OF } from './config';
import { goodMatchRoleIds, pinsFor, signalWeightsFor } from './feedback';
import { candidateRoleIds } from './roles';
import type { Ranker, ScoredRole } from '@/matching/types';
import type { Pin } from './types';
import type { SignalWeights } from '@/matching/signalWeights';

export interface RankedList {
  candidateIds: string[];
  good: string[];
  pins: Pin[];
  signalWeights: SignalWeights | null;
  /** In list order, cut to the limit. */
  top: ScoredRole[];
}

/**
 * The one way a list is ranked: /api/rank and /api/alerts both come through here, so an alert is ranked exactly as the page ranks.
 * `feedback` counts the recruiter's own good matches (bookmarks). Pins and weights come from the store unless given
 * (an alert gives its own). When the pins give way to the new choices, only the inside of this function changes.
 */
export async function rankWith(
  ranker: Ranker, recruiterId: string,
  o: { feedback: boolean; limit: number; pins?: Pin[]; signalWeights?: SignalWeights | null; candidateIds?: string[]; good?: string[] },
): Promise<RankedList> {
  const candidateIds = o.candidateIds ?? await candidateRoleIds(recruiterId, AS_OF);
  const good = o.good ?? (o.feedback ? await goodMatchRoleIds(recruiterId) : []);
  const pins = o.pins ?? (o.feedback ? await pinsFor(recruiterId) : []);
  const signalWeights = o.signalWeights !== undefined ? o.signalWeights : o.feedback ? await signalWeightsFor(recruiterId) : null;
  const scored = await ranker.rank(recruiterId, {
    asOf: AS_OF, candidateRoleIds: candidateIds,
    ...(good.length ? { goodMatchRoleIds: good } : {}), ...(pins.length ? { pins } : {}),
    ...(signalWeights ? { signalWeights } : {}),
  });
  // The Ranker contract does not promise an order, so sort here, as the eval harness does.
  // Roles meeting every pinned group come first (meetsPins is only set when pins were applied), each part in model order.
  const top = [...scored].sort((a, b) => Number(b.meetsPins === true) - Number(a.meetsPins === true) || b.score - a.score).slice(0, o.limit);
  return { candidateIds, good, pins, signalWeights, top };
}
