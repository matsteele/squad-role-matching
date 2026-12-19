import { AS_OF } from './config';
import { getRecruiter } from './recruiters';
import { candidateRoleIds, openRoleIds } from './roles';
import type { PinGroup, PinOption, PinOptionsResponse } from './types';
import { FUNCTION_RULES } from '@/matching/baselines/prefsMap';
import { loadRoleData, type RoleData } from '@/matching/features/roles';
import {
  CITY_ALIASES, REGION_WORDS, SETUPS, canonicalFunctionWord, canonicalLocation, canonicalSetup, resolvePin,
} from '@/matching/pins';

// Role data is a static snapshot; load it once per server process.
let roleData: Promise<RoleData> | undefined;
export const roles = () => (roleData ??= loadRoleData().catch((e) => { roleData = undefined; throw e; }));

/** A city is offered only when at least this many open roles name it (any recruiter's); below this it is not a useful filter. */
const MIN_CITY_ROLES = 3;

/** Values per group with how many of the recruiter's open candidate roles each matches; their stated values first. Null for an unknown recruiter. */
export async function pinOptions(recruiterId: string): Promise<PinOptionsResponse | null> {
  const recruiter = await getRecruiter(recruiterId);
  if (!recruiter) return null;
  const [rd, ids, open] = await Promise.all([roles(), candidateRoleIds(recruiterId, AS_OF), openRoleIds()]);
  const cands = ids.map((id) => rd.roles.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const statedFns = rd.prefs.get(recruiterId)?.functionRules ?? [];
  const count = (group: PinGroup, value: string) => {
    const rp = resolvePin({ group, value }, statedFns);
    return rp ? cands.filter((r) => rp.test(r) === 'met').length : 0;
  };

  const stated: Record<PinGroup, Set<string>> = { location: new Set(), setup: new Set(), function: new Set() };
  // Squad keeps location-like words in both lists, so each word is sorted by what it means.
  for (const w of [...recruiter.preferences.locations, ...recruiter.preferences.functions]) {
    const setup = canonicalSetup(w);
    const loc = canonicalLocation(w);
    if (setup) stated.setup.add(setup);
    else if (loc) stated.location.add(loc.value);
    else if (recruiter.preferences.functions.includes(w)) {
      const fn = canonicalFunctionWord(w);
      if (fn) stated.function.add(fn.value);
    }
  }

  const build = (group: PinGroup, values: string[], minCount = 1): PinOption[] => {
    const all = new Set([...stated[group], ...values]);
    return [...all]
      .map((value) => ({ value, count: count(group, value), stated: stated[group].has(value) }))
      .filter((o) => o.count >= (stated[group].has(o.value) ? 1 : minCount))
      .sort((a, b) => Number(b.stated) - Number(a.stated) || b.count - a.count || a.value.localeCompare(b.value));
  };

  const openRoles = open.map((id) => rd.roles.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const cities = Object.keys(CITY_ALIASES).filter((c) => {
    const rp = resolvePin({ group: 'location', value: c });
    return !!rp && openRoles.filter((r) => rp.test(r) === 'met').length >= MIN_CITY_ROLES;
  });
  return {
    recruiterId,
    candidates: cands.length,
    groups: {
      location: build('location', [...REGION_WORDS, ...cities]),
      setup: build('setup', [...SETUPS]),
      function: build('function', Object.values(FUNCTION_RULES).map((r) => r.label)),
    },
  };
}

/** Canonical form of a pin value for this recruiter, or null when it means nothing (the route answers 400). */
export async function canonicalPin(recruiterId: string, group: PinGroup, value: string): Promise<string | null> {
  const rd = await roles();
  return resolvePin({ group, value }, rd.prefs.get(recruiterId)?.functionRules ?? [])?.value ?? null;
}
