import { sql } from '@/matching/db';
import { AS_OF_ISO } from './config';
import type { PastRole, RecruiterDetail, RecruiterPreferences, RecruiterSummary } from './types';

// Provisional history rule (until matching.interaction lands): non-AI applications,
// soft-deleted rows included, createdAt < asOf. Recruiter = Candidate.userId.

interface UserRow {
  id: string;
  name: string | null;
  rolePreferences: string[] | null;
  locationPreference: string[] | null;
  otherPreferences: string[] | null;
  recruiterPreference: string | null;
}

function preferencesOf(u: UserRow): RecruiterPreferences {
  const free = u.recruiterPreference?.trim();
  return {
    roleTypes: u.rolePreferences ?? [],
    locations: u.locationPreference ?? [],
    functions: u.otherPreferences ?? [],
    freeText: free ? free : null,
  };
}

function summaryOf(u: UserRow, historyRoles: number, savedRoles: number): RecruiterSummary {
  return {
    id: u.id,
    name: u.name ?? '(unnamed)',
    historyRoles,
    savedRoles,
    preferences: preferencesOf(u),
  };
}

export async function listRecruiters(): Promise<RecruiterSummary[]> {
  const [users, history, saved] = await Promise.all([
    sql<UserRow[]>`
      select u.id, u.name, u."rolePreferences", u."locationPreference", u."otherPreferences", u."recruiterPreference"
      from "User" u
      where u."userType" = 'RECRUITER' and u."deletedAt" is null`,
    sql<{ uid: string; n: number }[]>`
      select c."userId" as uid, count(distinct ca."roleId")::int as n
      from "CandidateApplication" ca
      join "Candidate" c on c.id = ca."candidateId"
      where ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
        and ca."createdAt" < ${AS_OF_ISO}::timestamp
      group by 1`,
    sql<{ uid: string; n: number }[]>`
      select "userId" as uid, count(*)::int as n from "SavedRole"
      where "savedAt" < ${AS_OF_ISO}::timestamp group by 1`,
  ]);
  const h = new Map(history.map((r) => [r.uid, r.n]));
  const s = new Map(saved.map((r) => [r.uid, r.n]));
  return users
    .map((u) => summaryOf(u, h.get(u.id) ?? 0, s.get(u.id) ?? 0))
    .sort((a, b) => b.historyRoles - a.historyRoles || a.name.localeCompare(b.name));
}

interface PastRow {
  roleId: string;
  title: string | null;
  company: string | null;
  at: Date;
  submitted?: number;
  reachedClient?: number;
  interviewed?: number;
}

export async function getRecruiter(id: string): Promise<RecruiterDetail | null> {
  const users = await sql<UserRow[]>`
    select u.id, u.name, u."rolePreferences", u."locationPreference", u."otherPreferences", u."recruiterPreference"
    from "User" u
    where u.id = ${id} and u."userType" = 'RECRUITER' and u."deletedAt" is null`;
  if (users.length === 0) return null;

  const [workedRows, historyCount, savedRows, savedCount] = await Promise.all([
    sql<PastRow[]>`
      select ca."roleId" as "roleId", r.role as title, co.name as company,
             min(ca."createdAt") as at,
             count(*)::int as submitted,
             (count(*) filter (where coalesce(ca."stageWithClient", '') <> ''))::int as "reachedClient",
             (count(*) filter (where ca."stageWithClient" ~* '(stage|final call|negotiation|placed|interview|reference)'))::int as interviewed
      from "CandidateApplication" ca
      join "Candidate" c on c.id = ca."candidateId"
      join "Role" r on r.id = ca."roleId"
      left join "Company" co on co.id = r."companyId"
      where c."userId" = ${id}
        and ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
        and ca."createdAt" < ${AS_OF_ISO}::timestamp
      group by ca."roleId", r.role, co.name
      order by min(ca."createdAt") desc
      limit 20`,
    sql<{ n: number }[]>`
      select count(distinct ca."roleId")::int as n
      from "CandidateApplication" ca join "Candidate" c on c.id = ca."candidateId"
      where c."userId" = ${id}
        and ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
        and ca."createdAt" < ${AS_OF_ISO}::timestamp`,
    sql<PastRow[]>`
      select sr."roleId" as "roleId", r.role as title, co.name as company, sr."savedAt" as at
      from "SavedRole" sr
      join "Role" r on r.id = sr."roleId"
      left join "Company" co on co.id = r."companyId"
      where sr."userId" = ${id} and sr."savedAt" < ${AS_OF_ISO}::timestamp
      order by sr."savedAt" desc
      limit 20`,
    sql<{ n: number }[]>`
      select count(*)::int as n from "SavedRole"
      where "userId" = ${id} and "savedAt" < ${AS_OF_ISO}::timestamp`,
  ]);

  const toPast = (r: PastRow, withCounts: boolean): PastRole => ({
    roleId: r.roleId,
    title: r.title ?? '(untitled role)',
    company: r.company ?? '(unknown company)',
    at: new Date(r.at).toISOString().slice(0, 10),
    ...(withCounts
      ? { submitted: r.submitted, reachedClient: r.reachedClient, interviewed: r.interviewed }
      : {}),
  });

  return {
    ...summaryOf(users[0], historyCount[0]?.n ?? 0, savedCount[0]?.n ?? 0),
    asOf: AS_OF_ISO,
    worked: workedRows.map((r) => toPast(r, true)),
    saved: savedRows.map((r) => toPast(r, false)),
  };
}
