// Pins: values a recruiter fixes for one request (location, work setup, kind of work).
// Matching reuses src/matching/baselines/prefsMap.ts; the only addition is a short city alias list for cities,
// because Squad's own regions are too broad ("USA" fits most open roles).
// Framework-free and database-free: callers pass pins in, nothing here reads feedback.

import {
  FUNCTION_RULES,
  FUNCTION_SYNONYMS,
  functionMatches,
  lookupFunctionRule,
  lookupLocationRule,
  type FunctionRule,
  type LocationRule,
} from './baselines/prefsMap';
import { locationMatch, type RoleInfo, type UserPrefs } from './features/roles';
import type { Pin, PinGroup, PinStatus } from './types';

export const PIN_GROUPS: PinGroup[] = ['location', 'setup', 'function'];
export const SETUPS = ['Remote', 'Hybrid', 'In-person'] as const;

/** City label -> whole-word terms looked for in Role.requiredLocation. Checked by hand against the open roles' location text. */
export const CITY_ALIASES: Record<string, string[]> = {
  'New York': ['new york', 'new york city', 'nyc', 'ny'],
  'San Francisco': ['san francisco', 'sf', 'sf bay area', 'bay area'],
  Boston: ['boston'],
  Madrid: ['madrid'],
  London: ['london'],
  Singapore: ['singapore'],
  Seattle: ['seattle'],
  Paris: ['paris'],
};

/** Broad regions offered besides cities (labels of LOCATION_RULES entries). */
export const REGION_WORDS = ['USA', 'Canada', 'Europe', 'Latam', 'Asia', 'MENA', 'Australia', 'Argentina'];

export type Verdict = 'met' | 'missed' | 'unknown';

export interface ResolvedPin {
  group: PinGroup;
  /** Canonical value (what is stored and shown). */
  value: string;
  /** Rule behind a location pin, as the preference features take it. */
  locationRule?: LocationRule;
  functionRule?: FunctionRule;
  test(role: RoleInfo): Verdict;
}

const lc = (s: string) => s.trim().toLowerCase();

export function canonicalLocation(word: string): { value: string; rule: LocationRule } | null {
  const w = lc(word);
  for (const [city, terms] of Object.entries(CITY_ALIASES)) {
    if (lc(city) === w || terms.includes(w)) return { value: city, rule: { countries: [], continents: [], remote: false, label: city, terms } };
  }
  const rule = lookupLocationRule(word);
  return rule ? { value: rule.label, rule } : null;
}

export function canonicalFunction(word: string, extra: FunctionRule[] = []): { value: string; rule: FunctionRule } | null {
  const w = lc(word);
  const own = extra.find((r) => lc(r.label) === w);
  if (own) return { value: own.label, rule: own };
  const key = Object.keys(FUNCTION_RULES).find((k) => lc(FUNCTION_RULES[k].label) === w) ?? FUNCTION_SYNONYMS[w];
  if (key) return { value: FUNCTION_RULES[key].label, rule: FUNCTION_RULES[key] };
  return null;
}

export function canonicalFunctionWord(word: string): { value: string; rule: FunctionRule } | null {
  const rule = lookupFunctionRule(word);
  return rule ? { value: rule.label, rule } : null;
}

export function canonicalSetup(word: string): string | null {
  const w = lc(word).replace(/[^a-z]/g, '');
  if (w === 'remote') return 'Remote';
  if (w === 'hybrid') return 'Hybrid';
  if (w === 'inperson' || w === 'onsite') return 'In-person';
  return null;
}

/** Null when the value means nothing for the group. `statedFunctions`: the recruiter's own function rules (literal words are valid pins for them). */
export function resolvePin(pin: Pin, statedFunctions: FunctionRule[] = []): ResolvedPin | null {
  if (pin.group === 'location') {
    const c = canonicalLocation(pin.value);
    if (!c) return null;
    const { rule } = c;
    return {
      group: 'location', value: c.value, locationRule: rule,
      test(role) {
        if (locationMatch(rule, role)) return 'met';
        const listed = rule.terms ? !!role.requiredLocation : !!(role.requiredLocation || role.countries.size || role.continents.size || role.remote);
        return listed ? 'missed' : 'unknown';
      },
    };
  }
  if (pin.group === 'setup') {
    const v = canonicalSetup(pin.value);
    if (!v) return null;
    return { group: 'setup', value: v, test: (role) => (role.setups.has(v) ? 'met' : role.setups.size ? 'missed' : 'unknown') };
  }
  if (pin.group === 'function') {
    const c = canonicalFunction(pin.value, statedFunctions);
    if (!c) return null;
    return { group: 'function', value: c.value, functionRule: c.rule, test: (role) => (functionMatches(c.rule, role.haystack) ? 'met' : 'missed') };
  }
  return null;
}

export function resolvePins(pins: Pin[], statedFunctions: FunctionRule[] = []): ResolvedPin[] {
  const seen = new Set<string>();
  const out: ResolvedPin[] = [];
  for (const p of pins) {
    const r = resolvePin(p, statedFunctions);
    if (!r || seen.has(`${r.group}:${r.value}`)) continue;
    seen.add(`${r.group}:${r.value}`);
    out.push(r);
  }
  return out;
}

/** Any of a group's values meets it; a role meets the pins when every pinned group is met. */
export function pinStatusOf(role: RoleInfo, pins: ResolvedPin[]): PinStatus & { meetsPins: boolean; groupsMet: number; groups: number } {
  const met: string[] = [], missed: string[] = [], unknown: string[] = [];
  let groupsMet = 0, groups = 0;
  for (const g of PIN_GROUPS) {
    const ps = pins.filter((p) => p.group === g);
    if (!ps.length) continue;
    groups++;
    const v = ps.map((p) => [p, p.test(role)] as const);
    const hit = v.filter(([, t]) => t === 'met');
    if (hit.length) {
      groupsMet++;
      met.push(...hit.map(([p]) => p.value));
    } else if (v.some(([, t]) => t === 'unknown')) unknown.push(...ps.map((p) => p.value));
    else missed.push(...ps.map((p) => p.value));
  }
  return { met, missed, unknown, meetsPins: groups > 0 && groupsMet === groups, groupsMet, groups };
}

/** Stated preferences with pinned location and function values taking the place of the stated ones of the same group. Setup has no model feature. */
export function overridePrefs(base: UserPrefs | undefined, pins: ResolvedPin[]): UserPrefs {
  const loc = pins.filter((p) => p.locationRule).map((p) => p.locationRule!);
  const fn = pins.filter((p) => p.functionRule).map((p) => p.functionRule!);
  return {
    locationRules: loc.length ? loc : (base?.locationRules ?? []),
    functionRules: fn.length ? fn : (base?.functionRules ?? []),
    tech: base?.tech ?? false,
    nonTech: base?.nonTech ?? false,
  };
}
