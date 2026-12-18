import { sql } from '../db';
import type { RankContext, Ranker, Reason, ScoredRole } from '../types';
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
} from './prefsMap';

const W_LOCATION = 1;
const W_FUNCTION = 1;
const W_TECH = 0.5;

interface UserPrefs {
  locationWords: string[];
  functionWords: string[];
  rolePrefs: string[];
}

interface RoleAttrs {
  title: string;
  haystack: string; // title + skill names
  countries: Set<string>;
  continents: Set<string>;
  remote: boolean;
  engineering: boolean;
  requiredLocation: string;
}

interface Data {
  users: Map<string, UserPrefs>;
  roles: Map<string, RoleAttrs>;
}

let dataPromise: Promise<Data> | null = null;

function load(): Promise<Data> {
  if (!dataPromise) dataPromise = loadData();
  return dataPromise;
}

async function loadData(): Promise<Data> {
  const userRows = await sql<
    { id: string; locationPreference: string[] | null; otherPreferences: string[] | null; rolePreferences: string[] | null }[]
  >`select id, "locationPreference", "otherPreferences", "rolePreferences" from "User"`;
  const users = new Map<string, UserPrefs>();
  for (const u of userRows) {
    const other = u.otherPreferences ?? [];
    // otherPreferences mixes in location words (NYC, sf, US West Coast); route them by lookup.
    const locFromOther = other.filter((w) => lookupLocationRule(w));
    users.set(u.id, {
      locationWords: [...(u.locationPreference ?? []), ...locFromOther],
      functionWords: other.filter((w) => !lookupLocationRule(w)),
      rolePrefs: u.rolePreferences ?? [],
    });
  }

  const roleRows = await sql<{ id: string; role: string | null; roleType: string | null; requiredLocation: string | null; skills: string | null }[]>`
    select r.id, r.role, r."roleType", r."requiredLocation",
      (select string_agg(s.name, ' ') from "Skill" s where s.id = any(r."skills_fk_Skill")) as skills
    from "Role" r`;
  const roles = new Map<string, RoleAttrs>();
  for (const r of roleRows) {
    const title = r.role ?? '';
    roles.set(r.id, {
      title,
      haystack: `${title} ${r.skills ?? ''}`,
      countries: new Set(),
      continents: new Set(),
      remote: /remote/i.test(r.roleType ?? ''),
      engineering: isEngineeringTitle(title),
      requiredLocation: r.requiredLocation ?? '',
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
  }
  return { users, roles };
}

function locationMatch(rule: LocationRule, a: RoleAttrs): boolean {
  if (rule.remote) return a.remote;
  if (rule.countries.some((c) => a.countries.has(c)) || rule.continents.some((c) => a.continents.has(c))) return true;
  // Fallback: free-text requiredLocation, whole-word synonyms (never for Remote).
  const terms = LOCATION_SYNONYMS[normaliseKeyword(rule.label)];
  return !!(terms && a.requiredLocation && findTerm(a.requiredLocation, terms));
}

/** Small deterministic tie-break in [0, 1e-6), so equal-score roles keep a stable order. */
function tieBreak(roleId: string): number {
  let h = 0;
  for (let i = 0; i < roleId.length; i++) h = (h * 31 + roleId.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1e9;
}

export const preferencesRanker: Ranker = {
  name: 'preferences',
  async rank(recruiterId: string, ctx: RankContext): Promise<ScoredRole[]> {
    const { users, roles } = await load();
    const prefs = users.get(recruiterId);

    const locRules = (prefs?.locationWords ?? [])
      .map((w) => lookupLocationRule(w))
      .filter((r): r is LocationRule => !!r);
    const fnRules = (prefs?.functionWords ?? [])
      .map((w) => lookupFunctionRule(w))
      .filter((r): r is FunctionRule => !!r);
    const tech = techPreferenceKinds(prefs?.rolePrefs ?? []);
    const hasTech = tech.tech || tech.nonTech;
    const hasAny = locRules.length > 0 || fnRules.length > 0 || hasTech;

    return ctx.candidateRoleIds.map((roleId): ScoredRole => {
      const a = roles.get(roleId);
      if (!a || !hasAny) return { roleId, score: 0, reasons: [] };

      const parts: { kind: Reason['kind']; text: string; weight: number; matched: string[] }[] = [];

      const locHit = [...new Set(locRules.filter((r) => locationMatch(r, a)).map((r) => r.label))];
      if (locHit.length) {
        parts.push({ kind: 'preference', text: `Matches your preference: ${locHit.join(', ')}`, weight: W_LOCATION, matched: locHit });
      }
      const fnHit = [...new Set(fnRules.filter((r) => functionMatches(r, a.haystack)).map((r) => r.label))];
      if (fnHit.length) {
        parts.push({ kind: 'preference', text: `Matches your focus: ${fnHit.join(', ')}`, weight: W_FUNCTION, matched: fnHit });
      }
      if (hasTech && ((tech.tech && a.engineering) || (tech.nonTech && !a.engineering))) {
        const label = a.engineering ? 'Tech' : 'Non-tech';
        parts.push({ kind: 'preference', text: `Matches your preference: ${label} roles`, weight: W_TECH, matched: [label] });
      }

      const total = parts.reduce((s, p) => s + p.weight, 0);
      if (total === 0) return { roleId, score: 0, reasons: [] };
      return {
        roleId,
        score: total + tieBreak(roleId),
        reasons: parts.map((p) => ({
          kind: p.kind,
          text: p.text,
          contribution: p.weight / total,
          evidence: { matched: p.matched },
        })),
      };
    });
  },
};
