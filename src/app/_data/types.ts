// Response shapes for the demo UI's API routes. The seam between the data layer
// (src/app/_data, src/app/api) and the page (src/app/page.tsx, src/components).
import type { EvalReport } from '@/matching/eval/report';
import type { GroupSignal, Reason, RoleSignals } from '@/matching/types';

export type { GroupSignal, Reason, RoleSignals };

export interface RecruiterPreferences {
  /** User.rolePreferences, e.g. Tech, Non-tech. */
  roleTypes: string[];
  /** User.locationPreference, e.g. USA, Europe, Remote. */
  locations: string[];
  /** User.otherPreferences, e.g. Backend, Web3. */
  functions: string[];
  /** User.recruiterPreference free text. */
  freeText: string | null;
}

export interface RecruiterSummary {
  id: string;
  name: string;
  /** Distinct roles the recruiter submitted to (AI workflow excluded), before asOf. */
  historyRoles: number;
  savedRoles: number;
  preferences: RecruiterPreferences;
}

export interface PastRole {
  roleId: string;
  title: string;
  company: string;
  /** ISO date of first submission (worked) or save (saved). */
  at: string;
  submitted?: number;
  reachedClient?: number;
  interviewed?: number;
}

export interface RecruiterDetail extends RecruiterSummary {
  /** Point in time the history is cut at (ISO date). */
  asOf: string;
  /** Most recent first, at most 20. */
  worked: PastRole[];
  /** Most recent first, at most 20. */
  saved: PastRole[];
}

export interface RoleCard {
  roleId: string;
  title: string;
  company: string;
  /** Role.comp free text. */
  compText: string | null;
  /** Role.maxCompensation parsed to a number, USD. */
  maxComp: number | null;
  /** Role.requiredLocation. */
  location: string | null;
  /** Role.roleType: Remote, Hybrid, In-person, or a comma list. */
  workArrangement: string | null;
  /** Role.rolePriority. */
  priority: string | null;
  savedByRecruiter: boolean;
  /** Role.createdAt as an ISO string in UTC, e.g. 2026-02-14T09:30:00.000Z. */
  postedAt: string;
}

export interface RankedRole extends RoleCard {
  rank: number;
  score: number;
  /** Top three by contribution. */
  reasons: Reason[];
  /** Hybrid ranker only: per feature group contribution, percentile within the candidate list, availability, raw values, evidence. */
  signals?: RoleSignals;
}

export interface RankResponse {
  ranker: string;
  asOf: string;
  /** Number of candidate roles ranked. */
  candidates: number;
  /** Roles the recruiter marked a good match that this ranking counted as history (hybrid ranker only, when asked). */
  goodMatchRoleIds?: string[];
  results: RankedRole[];
  ms: number;
}

/** Body of every non-2xx API response. Unknown ranker -> 400, unknown recruiter -> 404. */
export interface ApiError {
  error: string;
}

export interface PerformanceResponse {
  /** One eval run on the headline table (see src/matching/eval/report.ts). */
  report: EvalReport;
  /** recruiterId -> name. An id with no row is absent: show a fallback. */
  recruiters: Record<string, string>;
  /** roleId -> title and company. An id with no row is absent: show a fallback. */
  roles: Record<string, { title: string; company: string }>;
}
