import { sql } from '../db';
import type { Ranker } from '../types';

const WINDOW_DAYS = 60;

interface Counts {
  recent: number;
  allTime: number;
}

// One query per asOf, memoized as a Promise. Nothing runs at import time.
const cache = new Map<string, Promise<Map<string, Counts>>>();

function load(asOf: Date): Promise<Map<string, Counts>> {
  const key = asOf.toISOString();
  let p = cache.get(key);
  if (!p) {
    p = sql<{ role_id: string; recent: number; all_time: number }[]>`
      with latest as (
        select least(${asOf}::timestamptz, coalesce(max(at), ${asOf}::timestamptz)) as anchor
        from matching.interaction_event
        where at < ${asOf}
      )
      select e.role_id,
             (count(distinct e.recruiter_id) filter (
                where not e.imported
                  and e.at >= l.anchor - make_interval(days => ${WINDOW_DAYS})
                  and e.at < l.anchor))::int as recent,
             count(distinct e.recruiter_id)::int as all_time
      from matching.interaction_event e, latest l
      where e.at < ${asOf}
      group by e.role_id`.then((rows) => {
      const m = new Map<string, Counts>();
      for (const r of rows) m.set(String(r.role_id), { recent: r.recent, allTime: r.all_time });
      return m;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Popularity: distinct recruiters on a role in the last 60 days, all-time count as a sub-1 tie-break. */
export const popularityRanker: Ranker = {
  name: 'popularity',
  async rank(_recruiterId, ctx) {
    const counts = await load(ctx.asOf);
    return ctx.candidateRoleIds.map((roleId) => {
      const c = counts.get(String(roleId));
      if (!c || (c.recent === 0 && c.allTime === 0)) return { roleId, score: 0, reasons: [] };
      return {
        roleId,
        score: c.recent + c.allTime / 1000,
        reasons: [
          {
            kind: 'popularity' as const,
            text: `Picked up by ${c.recent} recruiter${c.recent === 1 ? '' : 's'} in the last ${WINDOW_DAYS} days (${c.allTime} all time)`,
            contribution: 1,
            evidence: { recent: c.recent, allTime: c.allTime, windowDays: WINDOW_DAYS },
          },
        ],
      };
    });
  },
};
