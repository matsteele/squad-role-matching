import { sql } from '@/matching/db';

/**
 * Roles this recruiter currently marks a good match (undone ones removed).
 * Read by the API route and passed to the ranker as an explicit input; the ranker, the eval and training never read feedback.
 */
export async function goodMatchRoleIds(recruiterId: string): Promise<string[]> {
  const rows = await sql<{ role_id: string }[]>`
    select distinct e.role_id
    from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'good_match' and e.role_id is not null
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)`;
  return rows.map((r) => r.role_id);
}
