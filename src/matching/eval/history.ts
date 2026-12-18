import { sql } from '../db';

/** Pair-level history from events strictly before asOf. No outcome fields: dump-time outcome flags leak. */
export interface PairHistory {
  recruiterId: string;
  roleId: string;
  firstAt: Date;
  saved: boolean;
  submitted: number;
  strong: boolean;
  imported: boolean;
}

export async function loadHistoryBefore(asOf: Date): Promise<PairHistory[]> {
  const rows = await sql<
    { recruiter_id: string; role_id: string; first_at: Date; saved: boolean; submitted: number; strong: boolean; imported: boolean }[]
  >`
    select recruiter_id, role_id,
           min(at) as first_at,
           bool_or(kind = 'save') as saved,
           (count(*) filter (where kind = 'submit'))::int as submitted,
           bool_or(grade = 'strong') as strong,
           (min(at)::date = date '2025-09-22') as imported
    from matching.interaction_event
    where at < ${asOf}
    group by recruiter_id, role_id`;
  return rows.map((r) => ({
    recruiterId: r.recruiter_id,
    roleId: r.role_id,
    firstAt: r.first_at,
    saved: r.saved,
    submitted: r.submitted,
    strong: r.strong,
    imported: r.imported,
  }));
}
