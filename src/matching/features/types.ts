// Interface between the features and the model.
// Everything here is computed from data known before asOf (docs/decisions/0004).

import type { Pin, PinStatus, Reason } from '../types';

/** Feature groups. Each group becomes at most one Reason and one ablation row. */
export type FeatureGroup = 'semantic' | 'skills' | 'company' | 'track_record' | 'preferences' | 'popularity' | 'comp' | 'saved';

/** Feature order is the column order of the design matrix. Append only. */
export const FEATURES = [
  'sem_profile', // centred cosine to the recruiter's grade-weighted mean past-role vector (shared semantic index)
  'sem_nearest', // max centred cosine to any single past role (shared semantic index)
  'skill_overlap', // share of the role's skills the recruiter has worked before
  'company_worked', // log1p(count of past roles at this company)
  'track_similar', // smoothed reach-client rate on the nearest lagged past roles
  'track_n', // log1p(lagged submissions behind track_similar); 0 means no track record yet
  'pref_type', // Tech / Non-tech preference matches the role (0 when no preference)
  'pref_location', // a stated location matches the role (0 when no preference)
  'pref_function', // count of stated function keywords matched in title + skills
  'has_prefs', // recruiter stated any preference
  'popularity', // log1p(distinct recruiters on the role in the 60 days before asOf, import day excluded)
  'comp', // log(maxCompensation), centred; 0 when missing
  'comp_missing',
  'sem_missing', // 1 when the shared semantic index has no centroid or nearest for the pair (sem_* are then 0)
  'saved_before', // 1 when the recruiter saved this role before asOf
] as const;
export type FeatureName = (typeof FEATURES)[number];

export const FEATURE_GROUP: Record<FeatureName, FeatureGroup> = {
  sem_profile: 'semantic',
  sem_nearest: 'semantic',
  skill_overlap: 'skills',
  company_worked: 'company',
  track_similar: 'track_record',
  track_n: 'track_record',
  pref_type: 'preferences',
  pref_location: 'preferences',
  pref_function: 'preferences',
  has_prefs: 'preferences',
  popularity: 'popularity',
  comp: 'comp',
  comp_missing: 'comp',
  sem_missing: 'semantic',
  saved_before: 'saved',
};

/** Facts behind each group's reason text. Keys are free-form but must be facts from the data. */
export type GroupEvidence = Partial<Record<FeatureGroup, Record<string, unknown>>>;

export interface PairFeatures {
  roleId: string;
  /** Values in FEATURES order. */
  x: number[];
  evidence: GroupEvidence;
  /** Whether each group had data for this pair (false: the value is a default, not a finding). Absent = unknown. */
  available?: Partial<Record<FeatureGroup, boolean>>;
  /** Extra facts per group for UIs (not used by reasons). */
  detail?: Partial<Record<FeatureGroup, Record<string, unknown>>>;
}

/** Everything precomputed for one asOf; built once and reused across recruiters. */
export interface FeatureContext {
  asOf: Date;
  /** Features for one recruiter over candidate roles, in the order given. */
  featuresFor(recruiterId: string, roleIds: string[]): PairFeatures[];
  /**
   * A context for one recruiter where the given roles count as part of their own history (a strong interaction, like a save).
   * Built per call from this context; it changes nothing shared and never affects another recruiter.
   * Popularity, track record and saved_before are unchanged.
   */
  withGoodMatches?(recruiterId: string, roleIds: string[]): FeatureContext;
  /**
   * A context for one recruiter where pinned location and function values replace their stated ones as input to the
   * preference features. Built per call; changes nothing shared. Composes with withGoodMatches (call it on that result).
   */
  withPins?(recruiterId: string, pins: Pin[]): FeatureContext;
  /** Which pins each role meets (the roles the caller names; unknown roles are skipped). */
  pinStatus?(recruiterId: string, roleIds: string[], pins: Pin[]): Map<string, PinStatus & { meetsPins: boolean }>;
}

/** Turns per-group contributions (log-odds above the average role) and evidence into reasons, top 3, positive only. */
export type ReasonBuilder = (contrib: Partial<Record<FeatureGroup, number>>, evidence: GroupEvidence) => Reason[];
