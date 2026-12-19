import { AS_OF } from './config';
import { DEFAULT_RANKER, getRanker } from './rankers';
import { factsFor } from './choices';
import { roles } from './pins';
import { candidateRoleIds } from './roles';
import { addedFor, noChoices, type ChoiceKey, type Choices, type Verdicts } from '@/matching/choices';
import { verdictsFor } from '@/matching/verdicts';
import type { SignalWeights } from '@/matching/signalWeights';
import type { Ranker, Reason, RoleSignals } from '@/matching/types';

export interface RankedEntry {
  roleId: string;
  /** Place in the whole candidate list, from 1. */
  rank: number;
  score: number;
  /** Top three by contribution. */
  reasons: Reason[];
  signals?: RoleSignals;
  /** Only for the considerations in use. */
  verdicts?: Verdicts;
}

/**
 * The recruiter's full candidate list in score order. Hides nothing: Only show is applied by the caller with `passes`, so place numbers never change.
 * `choices`: Prefer adds to the score through the ranker; Only show and Prefer both give verdicts. Without choices nothing is passed to the ranker.
 * `bookmarks`: roles marked a good match, counted as history. `weights`: the recruiter's own signal weights.
 */
export async function rankFor(
  recruiterId: string,
  opts: { choices: Choices | null; weights: SignalWeights | null; bookmarks: string[] },
  ranker: Ranker = getRanker(DEFAULT_RANKER)!,
): Promise<{ candidates: number; roles: RankedEntry[] }> {
  const candidateIds = await candidateRoleIds(recruiterId, AS_OF);
  const choices = noChoices(opts.choices) ? null : opts.choices!;
  const verdicts = new Map<string, Verdicts>();
  const added = new Map<string, Partial<Record<ChoiceKey, number>>>();
  if (choices) {
    const [facts, rd] = await Promise.all([factsFor(candidateIds), roles()]);
    const stated = rd.prefs.get(recruiterId)?.functionRules ?? [];
    for (const [id, f] of facts) {
      const v = verdictsFor(f, choices, AS_OF, stated);
      verdicts.set(id, v);
      const a = addedFor(v, choices);
      if (Object.keys(a).length) added.set(id, a);
    }
  }
  const scored = await ranker.rank(recruiterId, {
    asOf: AS_OF, candidateRoleIds: candidateIds,
    ...(opts.bookmarks.length ? { goodMatchRoleIds: opts.bookmarks } : {}),
    ...(added.size ? { added } : {}),
    ...(opts.weights ? { signalWeights: opts.weights } : {}),
  });
  // The Ranker contract does not promise an order, so sort here, as the eval harness does.
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  return {
    candidates: candidateIds.length,
    roles: sorted.map((s, i) => {
      const v = verdicts.get(s.roleId);
      return {
        roleId: s.roleId, rank: i + 1, score: s.score,
        reasons: [...s.reasons].sort((a, b) => b.contribution - a.contribution).slice(0, 3),
        ...(s.signals ? { signals: s.signals } : {}),
        ...(v ? { verdicts: v } : {}),
      };
    }),
  };
}
