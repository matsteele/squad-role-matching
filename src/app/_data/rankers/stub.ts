import { sql } from '@/matching/db';
import type { RankContext, Ranker, Reason, RecruiterId, ScoredRole } from '@/matching/types';
import { findTerm, keywordInText, LOCATION_SYNONYMS, normaliseKeyword } from '@/matching/baselines/prefsMap';
import { isTechTitle } from '../config';

// Placeholder ranker until the real ones land. Each signal that fires is one Reason
// whose text is a fact from data. Respects asOf: only applications created before it.
// Provisional history rule: non-AI applications, soft-deleted rows included;
// reachedClient = any stageWithClient.

interface PrefRow {
  rolePreferences: string[] | null;
  locationPreference: string[] | null;
  otherPreferences: string[] | null;
}
interface WorkedRow {
  roleId: string;
  title: string;
  companyId: string | null;
  company: string | null;
  submitted: number;
  reached: number;
}
interface RoleRow {
  id: string;
  title: string | null;
  companyId: string | null;
  company: string | null;
  location: string | null;
  roleType: string | null;
  priority: string | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const round2 = (n: number) => Math.round(n * 100) / 100;
const PRIORITY_ORDER: Record<string, number> = { Critical: 0, High: 1, Medium: 2 };

export const stubPreferencesRanker: Ranker = {
  name: 'stub-preferences',

  async rank(recruiterId: RecruiterId, ctx: RankContext): Promise<ScoredRole[]> {
    const asOfIso = ctx.asOf.toISOString();
    const ids = ctx.candidateRoleIds;
    if (ids.length === 0) return [];

    // One query per concern, never per candidate role.
    const [prefRows, worked, roles] = await Promise.all([
      sql<PrefRow[]>`
        select "rolePreferences", "locationPreference", "otherPreferences" from "User" where id = ${recruiterId}`,
      sql<WorkedRow[]>`
        select ca."roleId" as "roleId", r.role as title, r."companyId" as "companyId", co.name as company,
               count(*)::int as submitted,
               (count(*) filter (where coalesce(ca."stageWithClient", '') <> ''))::int as reached
        from "CandidateApplication" ca
        join "Candidate" c on c.id = ca."candidateId"
        join "Role" r on r.id = ca."roleId"
        left join "Company" co on co.id = r."companyId"
        where c."userId" = ${recruiterId}
          and ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
          and ca."createdAt" < ${asOfIso}::timestamp
        group by ca."roleId", r.role, r."companyId", co.name`,
      sql<RoleRow[]>`
        select r.id, r.role as title, r."companyId" as "companyId", co.name as company,
               r."requiredLocation" as location, r."roleType" as "roleType", r."rolePriority" as priority
        from "Role" r left join "Company" co on co.id = r."companyId"
        where r.id in ${sql(ids)}`,
    ]);

    const allRoleIds = [...new Set([...ids, ...worked.map((w) => w.roleId)])];
    const skillRows = await sql<{ id: string; skill: string }[]>`
      select r.id, s.name as skill
      from "Role" r
      cross join lateral unnest(r."skills_fk_Skill") as sid
      join "Skill" s on s.id = sid
      where r.id in ${sql(allRoleIds)}`;
    const skillsByRole = new Map<string, string[]>();
    for (const row of skillRows) {
      const list = skillsByRole.get(row.id) ?? [];
      list.push(row.skill);
      skillsByRole.set(row.id, list);
    }

    // Preferences. Function values that are really locations (NYC, SF) count as locations.
    const prefs = prefRows[0];
    const roleTypes = prefs?.rolePreferences ?? [];
    const locationPrefs = [...(prefs?.locationPreference ?? [])];
    const functionPrefs: string[] = [];
    for (const f of prefs?.otherPreferences ?? []) {
      if (LOCATION_SYNONYMS[normaliseKeyword(f)]) locationPrefs.push(f);
      else functionPrefs.push(f);
    }
    const wantsTech = roleTypes.includes('Tech');
    const wantsNonTech = roleTypes.includes('Non-tech');

    // History aggregates.
    const companyHistory = new Map<string, { company: string; roles: number; submitted: number; reached: number }>();
    const pastSkillCount = new Map<string, number>();
    for (const w of worked) {
      if (w.companyId) {
        const c = companyHistory.get(w.companyId) ?? { company: w.company ?? 'this company', roles: 0, submitted: 0, reached: 0 };
        c.roles += 1;
        c.submitted += w.submitted;
        c.reached += w.reached;
        companyHistory.set(w.companyId, c);
      }
      for (const s of skillsByRole.get(w.roleId) ?? []) pastSkillCount.set(s, (pastSkillCount.get(s) ?? 0) + 1);
    }

    const scored = roles.map((role) => {
      const title = role.title ?? '';
      const skills = skillsByRole.get(role.id) ?? [];
      const reasons: Reason[] = [];

      // Function keywords in title or skills.
      const fnHits: string[] = [];
      const fnOn = new Set<string>();
      for (const kw of functionPrefs) {
        if (keywordInText(kw, title)) {
          fnHits.push(kw);
          fnOn.add('title');
        } else if (skills.some((s) => keywordInText(kw, s))) {
          fnHits.push(kw);
          fnOn.add('skills');
        }
      }
      if (fnHits.length > 0) {
        reasons.push({
          kind: 'preference',
          text: `Matches your functions preference: ${fnHits.join(', ')}`,
          contribution: 3 + Math.min(fnHits.length - 1, 2),
          evidence: { field: 'functions', values: fnHits, matchedOn: [...fnOn] },
        });
      }

      // Location via the synonym map; Remote also via roleType.
      const locHits: string[] = [];
      const isRemoteRole = /remote/i.test(role.roleType ?? '');
      for (const pref of locationPrefs) {
        const key = normaliseKeyword(pref);
        const terms = LOCATION_SYNONYMS[key] ?? [pref.toLowerCase()];
        const viaType = key === 'remote' && isRemoteRole;
        if (viaType || (role.location && findTerm(role.location, terms))) locHits.push(pref);
      }
      if (locHits.length > 0) {
        reasons.push({
          kind: 'preference',
          text: `Matches your location preference: ${locHits.join(', ')}`,
          contribution: 3,
          evidence: { field: 'locations', values: locHits, matchedOn: 'location', roleLocation: role.location, workArrangement: role.roleType },
        });
      }

      // Tech / non-tech (skipped when the recruiter picked both: no information).
      if (wantsTech !== wantsNonTech && title) {
        const tech = isTechTitle(title);
        if ((wantsTech && tech) || (wantsNonTech && !tech)) {
          const label = wantsTech ? 'Tech' : 'Non-tech';
          reasons.push({
            kind: 'preference',
            text: `Matches your role type preference: ${label}`,
            contribution: 1,
            evidence: { field: 'roleTypes', values: [label], matchedOn: 'title' },
          });
        }
      }

      // Company worked before, and track record there.
      const ch = role.companyId ? companyHistory.get(role.companyId) : undefined;
      if (ch) {
        reasons.push({
          kind: 'company',
          text: `You have worked ${plural(ch.roles, 'role', 'roles')} at ${ch.company} (${plural(ch.submitted, 'candidate', 'candidates')} submitted)`,
          contribution: 2 + 0.5 * Math.min(ch.roles, 4),
          evidence: { company: ch.company, companyId: role.companyId, pastRoles: ch.roles, submitted: ch.submitted },
        });
        if (ch.reached > 0) {
          reasons.push({
            kind: 'track_record',
            text: `${ch.reached} of your ${plural(ch.submitted, 'candidate', 'candidates')} for ${ch.company} roles reached the client`,
            contribution: 0.8 * Math.min(ch.reached, 5),
            evidence: { segment: ch.company, submitted: ch.submitted, reachedClient: ch.reached },
          });
        }
      }

      // Skill overlap with roles worked before asOf.
      const shared = skills.filter((s) => pastSkillCount.has(s));
      if (shared.length > 0) {
        const sorted = [...new Set(shared)].sort((a, b) => (pastSkillCount.get(b) ?? 0) - (pastSkillCount.get(a) ?? 0) || a.localeCompare(b));
        const named = sorted.slice(0, 3).join(', ');
        const more = sorted.length > 3 ? ` and ${sorted.length - 3} more` : '';
        reasons.push({
          kind: 'skill_overlap',
          text: `Shares ${plural(sorted.length, 'skill', 'skills')} with roles you worked: ${named}${more}`,
          contribution: 0.5 * Math.min(sorted.length, 8),
          evidence: { n: sorted.length, skills: sorted, rolesWorkedWithSkills: worked.length },
        });
      }

      // Priority: only Critical is informative (71 of 80 open roles are High).
      if (role.priority === 'Critical') {
        reasons.push({
          kind: 'priority',
          text: 'Marked Critical priority by Squad',
          contribution: 1,
          evidence: { priority: 'Critical' },
        });
      }

      const score = round2(reasons.reduce((sum, r) => sum + r.contribution, 0));
      return { roleId: role.id, score, reasons, priority: role.priority };
    });

    // Score desc; with equal scores (all of cold start) priority, then roleId for stability.
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        (PRIORITY_ORDER[a.priority ?? ''] ?? 3) - (PRIORITY_ORDER[b.priority ?? ''] ?? 3) ||
        a.roleId.localeCompare(b.roleId),
    );
    return scored.map(({ roleId, score, reasons }) => ({ roleId, score, reasons }));
  },
};
