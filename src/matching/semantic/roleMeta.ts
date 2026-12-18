import { sql } from '../db';
import type { RoleId } from '../types';

export interface RoleMeta {
  title: string;
  company: string | null;
}

let cached: Promise<Map<RoleId, RoleMeta>> | null = null;

/** Title and company for every role. One query, cached per process; nothing runs at import. */
export function loadRoleMeta(): Promise<Map<RoleId, RoleMeta>> {
  if (!cached) {
    const p = sql<{ id: string; role: string | null; name: string | null }[]>`
      select r.id, r.role, c.name
      from public."Role" r left join public."Company" c on c.id = r."companyId"`.then((rows) => {
      const m = new Map<RoleId, RoleMeta>();
      for (const r of rows) m.set(String(r.id), { title: r.role ?? 'an untitled role', company: r.name ?? null });
      return m;
    });
    p.catch(() => {
      if (cached === p) cached = null;
    });
    cached = p;
  }
  return cached;
}
