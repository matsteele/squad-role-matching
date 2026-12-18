import { sql } from '@/matching/db';
import type { PerformanceResponse } from './types';
import results from './eval-results.json';

export type { PerformanceResponse };

const report = results as unknown as PerformanceResponse['report'];

// Names for the ids in the eval report. Historical, so soft-deleted rows are included.
export async function getPerformance(): Promise<PerformanceResponse> {
  const recruiterIds = report.recruiters.map((r) => r.recruiterId);
  const roleIds = [...new Set(report.recruiters.flatMap((r) => [...r.top, ...r.picks.map((p) => p.roleId)]))];

  const [users, roles] = await Promise.all([
    sql<{ id: string; name: string | null }[]>`
      select id, name from "User" where id = any(${recruiterIds}::text[])`,
    sql<{ id: string; title: string | null; company: string | null }[]>`
      select r.id, r.role as title, co.name as company
      from "Role" r left join "Company" co on co.id = r."companyId"
      where r.id = any(${roleIds}::text[])`,
  ]);

  const recruiterNames: PerformanceResponse['recruiters'] = {};
  for (const u of users) if (u.name) recruiterNames[u.id] = u.name;
  const roleNames: PerformanceResponse['roles'] = {};
  for (const r of roles) roleNames[r.id] = { title: r.title ?? '(untitled role)', company: r.company ?? '(unknown company)' };

  return { report, recruiters: recruiterNames, roles: roleNames };
}
