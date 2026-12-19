// Types shared by the rankers, the eval and the demo.
// See docs/contract.md before changing it.

import type { ChoiceKey } from './choices';
import type { SignalWeights } from './signalWeights';

export type RecruiterId = string;
export type RoleId = string;

export type ReasonKind =
  | 'similar_past_role'
  | 'semantic'
  | 'preference'
  | 'skill_overlap'
  | 'company'
  | 'track_record'
  | 'priority'
  | 'popularity';

export interface Reason {
  kind: ReasonKind;
  /** Plain sentence shown in the UI, built from facts, never invented. */
  text: string;
  /** This feature's share of the score, for ordering reasons. */
  contribution: number;
  /** The facts behind the text (role ids, counts, preference values). */
  evidence?: Record<string, unknown>;
}

/** Per-feature-group detail behind a hybrid score, for UIs that show how good a match is. */
export interface GroupSignal {
  /** Log-odds this group adds to the score; can be negative. */
  contribution: number;
  /** 0 to 100: share of the other roles in the recruiter's candidate list with a strictly lower contribution, plus half of ties. */
  percentile: number;
  /** False when the recruiter or the role has no data for this group. */
  available: boolean;
  /** Raw, uncentred feature values of the group, by feature name. */
  values: Record<string, number>;
  /** Facts behind the group (same object the reasons carry), when there are any. */
  evidence?: Record<string, unknown>;
  /**
   * The raw fact behind a mark, so a mark never disagrees with the evidence beside it.
   * value: sem_nearest | skill_overlap | track_similar | stated preferences matched | company_worked; null = no data.
   * percentile: 0 to 100 among the roles in this list that have data for the group (strictly lower plus half of ties, others only); null when value is null.
   */
  fact?: { value: number | null; percentile: number | null };
  /** Extra facts for the evidence text (all matched and unmatched skills, stated preferences, past roles at the company). */
  detail?: Record<string, unknown>;
}
export type RoleSignals = Partial<Record<'semantic' | 'skills' | 'company' | 'track_record' | 'preferences' | 'popularity' | 'comp' | 'saved', GroupSignal>> & { [k: `choice_${string}`]: GroupSignal | undefined };

export type PinGroup = 'location' | 'setup' | 'function';
/** One value a recruiter pinned (stored by earlier versions; read as Prefer by choices.ts `fromPins`). Several values in a group mean any of them; a role must meet every pinned group. */
export interface Pin {
  group: PinGroup;
  value: string;
}
/** Per role: pinned values met, missed (role has the fact and it differs) and unknown (role lists nothing for the group). Values of a group that is met are never listed as missed. */
export interface PinStatus {
  met: string[];
  missed: string[];
  unknown: string[];
}

export interface ScoredRole {
  roleId: RoleId;
  score: number;
  reasons: Reason[];
  /** Hybrid ranker only. Additive; does not affect score, order or reasons. */
  signals?: RoleSignals;
}

export interface RankContext {
  /** Point in time to rank at. Rankers may only use interactions with first_at < asOf. */
  asOf: Date;
  /** Roles eligible to recommend at asOf. */
  candidateRoleIds: RoleId[];
  /**
   * Roles this recruiter bookmarked (old "good match" rows count too). Passed in by the caller (the demo's API route); rankers never read
   * feedback themselves, and the eval and training never set it.
   */
  goodMatchRoleIds?: RoleId[];
  /**
   * What the recruiter's Prefer choices add to each role's score, by consideration. Passed in by the caller (the demo's API route); rankers never read
   * them from the database, and the eval and training never set it. The score stays the intercept plus the contributions plus these amounts, which
   * come back in `signals` as `choice_<key>`. Absent or empty: unchanged.
   */
  added?: Map<RoleId, Partial<Record<ChoiceKey, number>>>;
  /**
   * The recruiter's own multipliers on each group's contribution. Passed in by the caller (the demo's API route); rankers never read
   * them from the database, and the eval and training never set it. Hybrid ranker only. The score stays the intercept plus the
   * (adjusted) contributions; reasons, signals and order use the adjusted values. Facts do not change. Absent or all normal: unchanged.
   */
  signalWeights?: SignalWeights;
}

export interface Ranker {
  name: string;
  rank(recruiterId: RecruiterId, ctx: RankContext): Promise<ScoredRole[]>;
}
