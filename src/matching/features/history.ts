import { sql } from '../db';
import { loadHistoryBefore, type PairHistory } from '../eval/history';

export const LAG_DAYS = 60;
export const POP_WINDOW_DAYS = 60;

export interface Outcome {
  submitted: number;
  reached: number;
  interviewed: number;
}

export interface HistoryData {
  /** Interest history per recruiter (events before asOf). */
  interest: Map<string, PairHistory[]>;
  /** Lagged outcomes per recruiter per role (submissions before asOf - 60 days). */
  outcomes: Map<string, Map<string, Outcome>>;
  /** Global lagged reach-client rate; 0 when there are no lagged submissions. */
  globalRate: number;
  /** Distinct non-imported recruiters per role in the 60 days before the anchor. */
  popularity: Map<string, number>;
  /** First save time per recruiter per role (events before asOf). */
  saves: Map<string, Map<string, Date>>;
  /** Flat pair history, as the shared semantic index consumes it. */
  rows: PairHistory[];
}

export async function loadHistory(asOf: Date): Promise<HistoryData> {
  const rows = await loadHistoryBefore(asOf);
  const interest = new Map<string, PairHistory[]>();
  for (const r of rows) {
    let a = interest.get(r.recruiterId);
    if (!a) interest.set(r.recruiterId, (a = []));
    a.push(r);
  }

  const sRows = await sql<{ recruiter_id: string; role_id: string; at: Date }[]>`
    select recruiter_id, role_id, min(at) as at
    from matching.interaction_event
    where kind = 'save' and at < ${asOf}
      and role_id not in (select role_id from matching.excluded_role)
    group by recruiter_id, role_id`;
  const saves = new Map<string, Map<string, Date>>();
  for (const r of sRows) {
    let m = saves.get(r.recruiter_id);
    if (!m) saves.set(r.recruiter_id, (m = new Map()));
    m.set(String(r.role_id), r.at);
  }

  const oRows = await sql<{ recruiter_id: string; role_id: string; submitted: number; reached: number; interviewed: number }[]>`
    select recruiter_id, role_id,
           count(*)::int as submitted,
           (count(*) filter (where reached_client))::int as reached,
           (count(*) filter (where interviewed))::int as interviewed
    from matching.interaction_event
    where kind = 'submit' and at < ${asOf}::timestamptz - make_interval(days => ${LAG_DAYS})
      and role_id not in (select role_id from matching.excluded_role)
    group by recruiter_id, role_id`;
  const outcomes = new Map<string, Map<string, Outcome>>();
  let S = 0;
  let R = 0;
  for (const r of oRows) {
    let m = outcomes.get(r.recruiter_id);
    if (!m) outcomes.set(r.recruiter_id, (m = new Map()));
    m.set(r.role_id, { submitted: r.submitted, reached: r.reached, interviewed: r.interviewed });
    S += r.submitted;
    R += r.reached;
  }

  // Same definition as baselines/popularity.ts.
  const pRows = await sql<{ role_id: string; recent: number }[]>`
    with latest as (
      select least(${asOf}::timestamptz, coalesce(max(at), ${asOf}::timestamptz)) as anchor
      from matching.interaction_event where at < ${asOf}
    )
    select e.role_id,
           (count(distinct e.recruiter_id) filter (
              where not e.imported
                and e.at >= l.anchor - make_interval(days => ${POP_WINDOW_DAYS})
                and e.at < l.anchor))::int as recent
    from matching.interaction_event e, latest l
    where e.at < ${asOf}
      and e.role_id not in (select role_id from matching.excluded_role)
    group by e.role_id`;
  const popularity = new Map<string, number>();
  for (const r of pRows) {
    popularity.set(String(r.role_id), r.recent);
  }

  return { interest, outcomes, globalRate: S > 0 ? R / S : 0, popularity, saves, rows };
}
