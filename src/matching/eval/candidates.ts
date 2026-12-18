import { sql } from '../db';

/**
 * Roles with Squad-side activity in [asOf, end): an AI_WORKFLOW application or a ROLE_LIFECYCLE update.
 * A "live in window" proxy; uses no recruiter labels. Excludes matching.excluded_role (Squad's own roles). existingOnly keeps roles created before asOf.
 */
export async function holdoutCandidateRoleIds(
  asOf: Date,
  end: Date,
  opts: { existingOnly?: boolean } = {},
): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    select r.id from "Role" r
    where (
      exists (select 1 from "CandidateApplication" a
              where a."roleId" = r.id and a."applicationOrigin" = 'AI_WORKFLOW'
                and a."createdAt" >= ${asOf} and a."createdAt" < ${end})
      or exists (select 1 from "Update" u
              where u."roleId" = r.id and u.type = 'ROLE_LIFECYCLE'
                and u."createdAt" >= ${asOf} and u."createdAt" < ${end})
    )
    and r.id not in (select role_id from matching.excluded_role)
    ${opts.existingOnly ? sql`and r."createdAt" < ${asOf}` : sql``}
    order by r.id`;
  return rows.map((r) => r.id);
}

/** Roles open today (demo): statusInternal = 'Matchmaking'. */
export async function openRoleIdsNow(): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    select id from "Role" where "statusInternal" = 'Matchmaking'
      and id not in (select role_id from matching.excluded_role) order by id`;
  return rows.map((r) => r.id);
}
