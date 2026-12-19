import { sql } from '@/matching/db';
import type { Pin, PinGroup } from '@/matching/types';
import { isDefault, parseWeights, type SignalWeights } from '@/matching/signalWeights';

/**
 * Roles this recruiter currently has bookmarked: `save` rows, and `good_match` rows from before the single Bookmark control (undone ones removed). A role with both is listed once.
 * Read by the API route and passed to the ranker as an explicit input; the ranker, the eval and training never read feedback.
 */
export async function goodMatchRoleIds(recruiterId: string): Promise<string[]> {
  const rows = await sql<{ role_id: string }[]>`
    select distinct e.role_id
    from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind in ('save', 'good_match') and e.role_id is not null
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)`;
  return rows.map((r) => r.role_id);
}

/**
 * Values this recruiter currently pins (undone ones removed), oldest first.
 * Read by the API route and passed to the ranker as an explicit input; the ranker, the eval and training never read feedback.
 */
export async function pinsFor(recruiterId: string): Promise<Pin[]> {
  const rows = await sql<{ pin_group: PinGroup; pin_value: string }[]>`
    select e.pin_group, e.pin_value
    from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'pin' and e.pin_group is not null and e.pin_value is not null
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)
    order by e.id`;
  const seen = new Set<string>();
  const out: Pin[] = [];
  for (const r of rows) {
    const k = `${r.pin_group}:${r.pin_value}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ group: r.pin_group, value: r.pin_value });
  }
  return out;
}

/**
 * The recruiter's own signal weights: the latest weights row, or null when none is set (the model's own weights).
 * Read by the API route and passed to the ranker as an explicit input; the ranker, the eval and training never read feedback.
 */
export async function signalWeightsFor(recruiterId: string): Promise<SignalWeights | null> {
  const rows = await sql<{ weights: unknown }[]>`
    select e.weights from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'weights'
    order by e.id desc limit 1`;
  const w = rows.length ? parseWeights(rows[0].weights) : null;
  return w && !isDefault(w) ? w : null;
}
