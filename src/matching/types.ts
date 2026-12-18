// Types shared by the rankers, the eval and the demo.
// See docs/contract.md before changing it.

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
export type RoleSignals = Partial<Record<'semantic' | 'skills' | 'company' | 'track_record' | 'preferences' | 'popularity' | 'comp' | 'saved', GroupSignal>>;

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
   * Roles this recruiter marked a good match. Passed in by the caller (the demo's API route); rankers never read
   * feedback themselves, and the eval and training never set it.
   */
  goodMatchRoleIds?: RoleId[];
}

export interface Ranker {
  name: string;
  rank(recruiterId: RecruiterId, ctx: RankContext): Promise<ScoredRole[]>;
}
