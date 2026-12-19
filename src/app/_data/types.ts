// Response shapes for the demo UI's API routes. The seam between the data layer
// (src/app/_data, src/app/api) and the page (src/app/page.tsx, src/components).
import type { EvalReport } from '@/matching/eval/report';
import type { ChoiceKey, Choices, Verdicts } from '@/matching/choices';
import type { SignalWeights } from '@/matching/signalWeights';
import type { GroupSignal, Pin, PinGroup, PinStatus, Reason, RoleSignals } from '@/matching/types';

export type { GroupSignal, Pin, PinGroup, PinStatus, Reason, RoleSignals };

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
  /** Role.companyId. */
  companyId: string | null;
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
  /** Hybrid ranker with choices only: whether this role matches each consideration in use. */
  verdicts?: Verdicts;
}

export interface RankResponse {
  ranker: string;
  asOf: string;
  /** Number of candidate roles ranked. */
  candidates: number;
  /** Roles the recruiter bookmarked that this ranking counted as history (hybrid ranker only, when asked). */
  goodMatchRoleIds?: string[];
  /** The choices this ranking applied (hybrid ranker only, when asked with feedback=1 and the recruiter has any). */
  choices?: Choices;
  /** The recruiter's own signal weights this ranking applied (hybrid ranker only, when asked with feedback=1 and some are set). */
  signalWeights?: SignalWeights;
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

export interface PinOption {
  /** What is stored and shown, e.g. 'New York', 'Hybrid', 'Backend'. */
  value: string;
  /** This recruiter's open candidate roles the value matches. Always above zero. */
  count: number;
  /** One of the recruiter's own stated preferences (listed first). */
  stated: boolean;
}

export interface PinOptionsResponse {
  recruiterId: string;
  /** Open candidate roles the counts are out of. */
  candidates: number;
  groups: Record<PinGroup, PinOption[]>;
}

export interface ChoiceOptionsResponse {
  recruiterId: string;
  /** Open candidate roles the counts are out of. */
  candidates: number;
  /** Location, work setup, kind of work and skills: values with the number of candidate roles each matches. */
  groups: Record<'location' | 'setup' | 'function' | 'skills', PinOption[]>;
  /** Candidate roles that list nothing for the consideration (their verdict is unknown). */
  missing: Record<ChoiceKey, number>;
  /** Lowest and highest known top pay a year, USD; null when no candidate role lists one. */
  pay: { min: number; max: number } | null;
  /** Candidate roles whose pay text names equity or tokens. */
  equity: number;
  /** Candidate roles added within 7, 14 and 30 days of the as-of date. */
  newer: Record<7 | 14 | 30, number>;
}
