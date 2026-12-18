import { sql } from '@/matching/db';
import type { RoleCard } from './types';

// Open = statusInternal 'Matchmaking' (Squad's dump is a snapshot, so this is the
// status at dump time whatever asOf is). Roles titled 'Open' are placeholders with no
// location, so they are excluded. Squad's own roles (matching.excluded_role) are never
// candidates: see docs/contract.md.

export async function openRoleIds(_asOf?: Date): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    select id from "Role"
    where "statusInternal" = 'Matchmaking' and "deletedAt" is null
      and coalesce(role, '') not in ('', 'Open')
      and id not in (select role_id from matching.excluded_role)
    order by id`;
  return rows.map((r) => r.id);
}

/**
 * Roles the ranker may recommend: open, minus roles the recruiter already submitted
 * to before asOf (non-AI, soft-deleted rows included). Saved-but-not-worked roles stay in.
 */
export async function candidateRoleIds(recruiterId: string, asOf: Date): Promise<string[]> {
  const iso = asOf.toISOString();
  const rows = await sql<{ id: string }[]>`
    select r.id from "Role" r
    where r."statusInternal" = 'Matchmaking' and r."deletedAt" is null
      and coalesce(r.role, '') not in ('', 'Open')
      and r.id not in (select role_id from matching.excluded_role)
      and not exists (
        select 1 from "CandidateApplication" ca
        join "Candidate" c on c.id = ca."candidateId"
        where ca."roleId" = r.id and c."userId" = ${recruiterId}
          and ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
          and ca."createdAt" < ${iso}::timestamp)
    order by r.id`;
  return rows.map((r) => r.id);
}

interface CardRow {
  roleId: string;
  title: string | null;
  company: string | null;
  comp: string | null;
  maxComp: string | null;
  location: string | null;
  roleType: string | null;
  priority: string | null;
  saved: boolean;
  postedAt: string;
}

function parseMax(s: string | null): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** One query for all cards. Returns a Map so callers keep their own order. */
export async function roleCards(roleIds: string[], recruiterId: string): Promise<Map<string, RoleCard>> {
  const out = new Map<string, RoleCard>();
  if (roleIds.length === 0) return out;
  const rows = await sql<CardRow[]>`
    select r.id as "roleId", r.role as title, co.name as company, r.comp,
           r."maxCompensation" as "maxComp", r."requiredLocation" as location,
           r."roleType", r."rolePriority" as priority,
           to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "postedAt",
           exists (select 1 from "SavedRole" sr where sr."roleId" = r.id and sr."userId" = ${recruiterId}) as saved
    from "Role" r left join "Company" co on co.id = r."companyId"
    where r.id in ${sql(roleIds)}`;
  for (const r of rows) {
    out.set(r.roleId, {
      roleId: r.roleId,
      title: r.title ?? '(untitled role)',
      company: r.company ?? '(unknown company)',
      compText: r.comp?.trim() || null,
      maxComp: parseMax(r.maxComp),
      location: r.location?.trim() || null,
      workArrangement: r.roleType?.trim() || null,
      priority: r.priority?.trim() || null,
      savedByRecruiter: r.saved,
      postedAt: r.postedAt,
    });
  }
  return out;
}
