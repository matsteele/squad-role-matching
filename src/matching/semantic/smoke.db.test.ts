import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '../db';
import { loadRoleVectors } from '../embeddings/store';
import { loadSemanticIndex } from './index';
import { semanticRanker } from './ranker';

describe.skipIf(process.env.DB_TESTS !== '1')('semantic index on the real db', () => {
  afterAll(async () => {
    await sql.end({ timeout: 5 });
  });
  it('matches a hand query and ranks 540 roles under 1s', async () => {
    const asOf = new Date('2026-01-01');
    const [{ recruiter_id }] = await sql<{ recruiter_id: string }[]>`
      select recruiter_id from matching.interaction_event where at < ${asOf}
      group by recruiter_id order by count(distinct role_id) desc limit 1`;
    const index = await loadSemanticIndex(asOf);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(distinct role_id)::int as n from matching.interaction_event
      where recruiter_id = ${recruiter_id} and at < ${asOf}`;
    // pastRoles keeps every past role, including the few with no vector.
    expect(index.pastRoles(recruiter_id).length).toBe(n);
    const vectors = await loadRoleVectors();
    const withVec = index.pastRoles(recruiter_id).filter((p) => vectors.has(p.roleId)).length;
    const probe = [...vectors.keys()][0];
    expect(index.features(recruiter_id, probe).nPastRoles).toBe(withVec);

    const ids = (await sql<{ id: string }[]>`select id from public."Role"`).map((r) => r.id);
    const t0 = performance.now();
    const out = await semanticRanker.rank(recruiter_id, { asOf, candidateRoleIds: ids });
    const ms = performance.now() - t0;
    console.log(`semantic rank: ${ids.length} roles in ${ms.toFixed(1)} ms (recruiter ${recruiter_id}, ${n} past roles)`);
    expect(out).toHaveLength(ids.length);
    expect(ms).toBeLessThan(1000);
  });
});
