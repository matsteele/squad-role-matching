import { sql } from '../db';
import {
  LOCATION_SYNONYMS,
  findTerm,
  normaliseKeyword,
  functionMatches,
  isEngineeringTitle,
  lookupFunctionRule,
  lookupLocationRule,
  techPreferenceKinds,
  type FunctionRule,
  type LocationRule,
} from '../baselines/prefsMap';

// Never read: rolePriority, statusInternal, createdAt, updatedAt, totalSharedWithClient.

export interface RoleInfo {
  id: string;
  title: string;
  companyId: string | null;
  company: string;
  skillIds: string[];
  skillNames: Map<string, string>;
  maxComp: number | null;
  /** Text used for TF-IDF. */
  text: string;
  /** title + skill names, for function-preference matching. */
  haystack: string;
  countries: Set<string>;
  continents: Set<string>;
  remote: boolean;
  engineering: boolean;
  requiredLocation: string;
  /** Work setups the role lists (Remote, Hybrid, In-person), from Role.roleType, or RoleLocation.workArrangement when the role lists none. Empty = not listed. */
  setups: Set<string>;
}

export interface UserPrefs {
  locationRules: LocationRule[];
  functionRules: FunctionRule[];
  tech: boolean;
  nonTech: boolean;
}

export interface RoleData {
  roles: Map<string, RoleInfo>;
  prefs: Map<string, UserPrefs>;
  /** matching.excluded_role (Squad's own roles): they get no evidence. */
  squadRoleIds: Set<string>;
}

function setupsOf(roleType: string | null): Set<string> {
  const out = new Set<string>();
  const t = roleType ?? '';
  if (/remote/i.test(t)) out.add('Remote');
  if (/hybrid/i.test(t)) out.add('Hybrid');
  if (/in[- ]?person|on[- ]?site/i.test(t)) out.add('In-person');
  return out;
}

export function parseComp(s: string | null): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[,$\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function loadRoleData(): Promise<RoleData> {
  const skillRows = await sql<{ id: string; name: string | null }[]>`select id, name from "Skill"`;
  const skillName = new Map(skillRows.map((s) => [s.id, s.name ?? '']));

  const roleRows = await sql<
    { id: string; role: string | null; companyId: string | null; company: string | null; skills: string[] | null; maxComp: string | null; roleType: string | null; requiredLocation: string | null; jd: string | null }[]
  >`select r.id, r.role, r."companyId", c.name as company, r."skills_fk_Skill" as skills,
           r."maxCompensation" as "maxComp", r."roleType", r."requiredLocation",
           left(r."enhancedJd", 2000) as jd
    from "Role" r left join "Company" c on c.id = r."companyId"`;
  const roles = new Map<string, RoleInfo>();
  for (const r of roleRows) {
    const title = r.role ?? '';
    const skillIds = (r.skills ?? []).filter((id) => skillName.has(id));
    const names = new Map(skillIds.map((id) => [id, skillName.get(id)!]));
    const skillText = [...names.values()].join(' ');
    roles.set(r.id, {
      id: r.id,
      title,
      companyId: r.companyId,
      company: r.company ?? '',
      skillIds,
      skillNames: names,
      maxComp: parseComp(r.maxComp),
      text: `${title} ${skillText} ${r.jd ?? ''}`,
      haystack: `${title} ${skillText}`,
      countries: new Set(),
      continents: new Set(),
      remote: /remote/i.test(r.roleType ?? ''),
      engineering: isEngineeringTitle(title),
      requiredLocation: r.requiredLocation ?? '',
      setups: setupsOf(r.roleType),
    });
  }

  const locRows = await sql<
    { roleId: string; countryCode: string | null; continent: string | null; workArrangement: string; remoteScope: string; eligibleCountries: string[] | null }[]
  >`select rl."roleId", l."countryCode", l.continent, rl."workArrangement"::text as "workArrangement",
      rl."remoteScope"::text as "remoteScope", rl."eligibleCountries"
    from "RoleLocation" rl left join "Location" l on l.id = rl."locationId"`;
  for (const l of locRows) {
    const a = roles.get(l.roleId);
    if (!a) continue;
    if (l.countryCode) a.countries.add(l.countryCode);
    if (l.continent) a.continents.add(l.continent);
    for (const c of l.eligibleCountries ?? []) a.countries.add(c);
    if (l.workArrangement === 'REMOTE' || l.remoteScope === 'WORLDWIDE') a.remote = true;
    // The role's own listing wins: location rows call some in-person roles remote, and the card shows the listing.
    if (l.workArrangement === 'REMOTE' && a.setups.size === 0) a.setups.add('Remote');
  }

  const userRows = await sql<
    { id: string; locationPreference: string[] | null; otherPreferences: string[] | null; rolePreferences: string[] | null }[]
  >`select id, "locationPreference", "otherPreferences", "rolePreferences" from "User"`;
  const prefs = new Map<string, UserPrefs>();
  for (const u of userRows) {
    const other = u.otherPreferences ?? [];
    const locWords = [...(u.locationPreference ?? []), ...other.filter((w) => lookupLocationRule(w))];
    const fnWords = other.filter((w) => !lookupLocationRule(w));
    const tech = techPreferenceKinds(u.rolePreferences ?? []);
    prefs.set(u.id, {
      locationRules: locWords.map((w) => lookupLocationRule(w)).filter((r): r is LocationRule => !!r),
      functionRules: fnWords.map((w) => lookupFunctionRule(w)).filter((r): r is FunctionRule => !!r),
      tech: tech.tech,
      nonTech: tech.nonTech,
    });
  }
  const ex = await sql<{ role_id: string }[]>`select role_id from matching.excluded_role`;
  return { roles, prefs, squadRoleIds: new Set(ex.map((e) => String(e.role_id))) };
}

export function locationMatch(rule: LocationRule, a: RoleInfo): boolean {
  if (rule.remote) return a.remote;
  if (rule.terms) return !!(a.requiredLocation && findTerm(a.requiredLocation, rule.terms));
  if (rule.countries.some((c) => a.countries.has(c)) || rule.continents.some((c) => a.continents.has(c))) return true;
  const terms = LOCATION_SYNONYMS[normaliseKeyword(rule.label)];
  return !!(terms && a.requiredLocation && findTerm(a.requiredLocation, terms));
}

export { functionMatches };
