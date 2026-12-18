import { NextResponse } from 'next/server';
import { sql } from '@/matching/db';
import type { ApiError } from '@/app/_data/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface BrowseRow {
  roleId: string;
  internalId: string | null;
  company: string;
  title: string;
  location: string | null;
  workArrangement: string | null;
  comp: string | null;
  skills: string[];
}
export interface BrowseResponse {
  activeRoles: number;
  companies: number;
  /** The recruiter's own candidates in the database, when a recruiter is given. */
  myCandidates: number | null;
  rows: BrowseRow[];
}

// Same open-role rule as src/app/_data/roles.ts openRoleIds.
const OPEN = sql`r."statusInternal" = 'Matchmaking' and r."deletedAt" is null
  and coalesce(r.role, '') not in ('', 'Open')
  and r.id not in (select role_id from matching.excluded_role)`;

export async function GET(req: Request) {
  const recruiter = new URL(req.url).searchParams.get('recruiter');
  try {
    const [[counts], rows, cand] = await Promise.all([
      sql<{ n: number; c: number }[]>`select count(*)::int as n, count(distinct r."companyId")::int as c from "Role" r where ${OPEN}`,
      sql<{ id: string; internalId: string | null; company: string | null; role: string | null; location: string | null; roleType: string | null; comp: string | null; skills: string[] | null }[]>`
        select r.id, r."internalId"::text as "internalId", co.name as company, r.role, r."requiredLocation" as location, r."roleType", r.comp,
               (select coalesce(array_agg(s.name order by s.name), '{}') from "Skill" s where s.id = any(r."skills_fk_Skill")) as skills
        from "Role" r left join "Company" co on co.id = r."companyId"
        where ${OPEN}
        order by r."createdAt" desc nulls last, r.id
        limit 10`,
      recruiter
        ? sql<{ n: number }[]>`select count(*)::int as n from "Candidate" where "userId" = ${recruiter} and "deletedAt" is null`
        : Promise.resolve(null),
    ]);
    const body: BrowseResponse = {
      activeRoles: counts.n,
      companies: counts.c,
      myCandidates: cand ? cand[0].n : null,
      rows: rows.map((r) => ({
        roleId: r.id,
        internalId: r.internalId,
        company: r.company ?? '(unknown company)',
        title: r.role ?? '(untitled role)',
        location: r.location?.trim() || null,
        workArrangement: r.roleType?.trim() || null,
        comp: r.comp?.trim() || null,
        skills: r.skills ?? [],
      })),
    };
    return NextResponse.json(body);
  } catch (e) {
    return NextResponse.json<ApiError>({ error: e instanceof Error ? e.message : 'Could not load roles' }, { status: 500 });
  }
}
