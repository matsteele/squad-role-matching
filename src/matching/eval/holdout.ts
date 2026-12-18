import { sql } from '../db';
import { holdoutCandidateRoleIds } from './candidates';

export interface Holdout {
  asOf: Date;
  end: Date;
  existingOnly: boolean;
  candidateRoleIds: string[];
  /** Candidate roles that existed (Role.createdAt < asOf). */
  existingRoleIds: Set<string>;
  recruiters: Map<string, { candidates: string[]; strong: Set<string>; any: Set<string> }>;
}

export const DEFAULT_AS_OF = new Date('2026-01-01T00:00:00Z');
export const DEFAULT_END = new Date('2026-03-10T00:00:00Z'); // exclusive

export async function loadHoldout(
  o: { asOf?: Date; end?: Date; existingOnly?: boolean } = {},
): Promise<Holdout> {
  const asOf = o.asOf ?? DEFAULT_AS_OF;
  const end = o.end ?? DEFAULT_END;
  const existingOnly = !!o.existingOnly;
  const candidateRoleIds = await holdoutCandidateRoleIds(asOf, end, { existingOnly });
  const candSet = new Set(candidateRoleIds);
  const existingRows = await sql<{ id: string }[]>`
    select id from "Role" where id in ${sql(candidateRoleIds)} and "createdAt" < ${asOf}`;
  const existingRoleIds = new Set(existingRows.map((r) => r.id));

  // Roles each recruiter SUBMITTED to before asOf (saved-only roles stay in the list).
  const submittedBefore = await sql<{ recruiter_id: string; role_id: string }[]>`
    select distinct recruiter_id, role_id from matching.interaction_event
    where kind = 'submit' and at < ${asOf}`;
  const touched = new Map<string, Set<string>>();
  for (const r of submittedBefore) {
    if (!touched.has(r.recruiter_id)) touched.set(r.recruiter_id, new Set());
    touched.get(r.recruiter_id)!.add(r.role_id);
  }

  const events = await sql<{ recruiter_id: string; role_id: string; grade: string }[]>`
    select recruiter_id, role_id, grade from matching.interaction_event
    where at >= ${asOf} and at < ${end}`;

  const recruiters = new Map<string, { candidates: string[]; strong: Set<string>; any: Set<string> }>();
  for (const e of events) {
    if (!candSet.has(e.role_id)) continue;
    if (touched.get(e.recruiter_id)?.has(e.role_id)) continue; // not in this recruiter's list
    let rec = recruiters.get(e.recruiter_id);
    if (!rec) {
      const t = touched.get(e.recruiter_id);
      rec = {
        candidates: t ? candidateRoleIds.filter((id) => !t.has(id)) : candidateRoleIds.slice(),
        strong: new Set(),
        any: new Set(),
      };
      recruiters.set(e.recruiter_id, rec);
    }
    rec.any.add(e.role_id);
    if (e.grade === 'strong') rec.strong.add(e.role_id);
  }
  return { asOf, end, existingOnly, candidateRoleIds, existingRoleIds, recruiters };
}
