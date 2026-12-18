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
  /** Distinct recruiters per role at any time before asOf (import day included). */
  reach: Map<string, number>;
}

export async function loadHistory(asOf: Date): Promise<HistoryData> {
  const rows = await loadHistoryBefore(asOf);
  const interest = new Map<string, PairHistory[]>();
  for (const r of rows) {
    let a = interest.get(r.recruiterId);
    if (!a) interest.set(r.recruiterId, (a = []));
    a.push(r);
  }

  const oRows = await sql<{ recruiter_id: string; role_id: string; submitted: number; reached: number; interviewed: number }[]>`
    select recruiter_id, role_id,
           count(*)::int as submitted,
           (count(*) filter (where reached_client))::int as reached,
           (count(*) filter (where interviewed))::int as interviewed
    from matching.interaction_event
    where kind = 'submit' and at < ${asOf}::timestamptz - make_interval(days => ${LAG_DAYS})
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
  const pRows = await sql<{ role_id: string; recent: number; all_time: number }[]>`
    with latest as (
      select least(${asOf}::timestamptz, coalesce(max(at), ${asOf}::timestamptz)) as anchor
      from matching.interaction_event where at < ${asOf}
    )
    select e.role_id,
           (count(distinct e.recruiter_id) filter (
              where not e.imported
                and e.at >= l.anchor - make_interval(days => ${POP_WINDOW_DAYS})
                and e.at < l.anchor))::int as recent,
           count(distinct e.recruiter_id)::int as all_time
    from matching.interaction_event e, latest l
    where e.at < ${asOf}
    group by e.role_id`;
  const popularity = new Map<string, number>();
  const reach = new Map<string, number>();
  for (const r of pRows) {
    popularity.set(String(r.role_id), r.recent);
    reach.set(String(r.role_id), r.all_time);
  }

  return { interest, outcomes, globalRate: S > 0 ? R / S : 0, popularity, reach };
}
