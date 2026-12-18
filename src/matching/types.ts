// Shared contract between the threads (eval, embeddings, features-model, demo UI).
// Change it only through the tower session; see docs/contract.md.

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

export interface ScoredRole {
  roleId: RoleId;
  score: number;
  reasons: Reason[];
}

export interface RankContext {
  /** Point in time to rank at. Rankers may only use interactions with first_at < asOf. */
  asOf: Date;
  /** Roles eligible to recommend at asOf. */
  candidateRoleIds: RoleId[];
}

export interface Ranker {
  name: string;
  rank(recruiterId: RecruiterId, ctx: RankContext): Promise<ScoredRole[]>;
}
