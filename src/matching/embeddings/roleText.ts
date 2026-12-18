import { createHash } from 'node:crypto';
import { sql } from '../db';
import type { RoleId } from '../types';

/** Bump when the text layout in buildRoleText changes; it re-embeds every role. */
export const TEXT_VERSION = 1;

const COMPANY_BLURB_CHARS = 400;
const DESCRIPTION_MAX_CHARS = 12000;

export interface RoleSource {
  roleId: RoleId;
  title: string | null;
  companyName: string | null;
  companySegment: string | null;
  companyOverview: string | null;
  companyAbout: string | null;
  roleType: string | null;
  skills: string[];
  keyIndicators: string[];
  requirements: string | null;
  enhancedJd: string | null;
}

const clean = (s: string | null | undefined): string => (s ?? '').trim();

/** Pure: same row in, same text out. Labelled lines, empty parts skipped. */
export function buildRoleText(row: RoleSource): string {
  const parts: string[] = [];
  const add = (label: string, value: string) => {
    if (value) parts.push(`${label}: ${value}`);
  };

  add('Title', clean(row.title));

  const blurb = (clean(row.companyOverview) || clean(row.companyAbout)).slice(0, COMPANY_BLURB_CHARS).trim();
  const company = [clean(row.companyName), clean(row.companySegment), blurb].filter(Boolean).join(' | ');
  add('Company', company);

  add('Role type', clean(row.roleType));

  const skills = [...new Set(row.skills.map(clean).filter(Boolean))].sort();
  add('Skills', skills.join(', '));

  add('Key indicators', row.keyIndicators.map(clean).filter(Boolean).join('; '));
  add('Requirements', clean(row.requirements));
  add('Description', clean(row.enhancedJd).slice(0, DESCRIPTION_MAX_CHARS).trim());

  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function textHash(model: string, text: string): string {
  return createHash('sha256').update(`${model}\n${TEXT_VERSION}\n${text}`).digest('hex');
}

/** One query over all roles. deletedAt is ignored per the contract: the Jan 2026 deletions are a bulk archive, and archived roles are still history. */
export async function loadRoleSources(): Promise<RoleSource[]> {
  const rows = await sql<
    {
      roleId: string;
      title: string | null;
      companyName: string | null;
      companySegment: string | null;
      companyOverview: string | null;
      companyAbout: string | null;
      roleType: string | null;
      skills: string[] | null;
      keyIndicators: string[] | null;
      requirements: string | null;
      enhancedJd: string | null;
    }[]
  >`
    select
      r.id as "roleId",
      r."role" as "title",
      c.name as "companyName",
      c.segment as "companySegment",
      c."companyOverview" as "companyOverview",
      c.about as "companyAbout",
      r."roleType" as "roleType",
      coalesce(
        (select array_agg(s.name) from unnest(r."skills_fk_Skill") as sid(id)
           join public."Skill" s on s.id = sid.id where s.name is not null),
        '{}') as "skills",
      r."keyIndicators" as "keyIndicators",
      r."requirementsStructured" as "requirements",
      r."enhancedJd" as "enhancedJd"
    from public."Role" r
    left join public."Company" c on c.id = r."companyId"
    order by r.id
  `;
  return rows.map((r) => ({
    ...r,
    skills: r.skills ?? [],
    keyIndicators: r.keyIndicators ?? [],
  }));
}
