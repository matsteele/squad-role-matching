// Whether a role is in a place a location rule names. Pure: no database import, so client code may import it (through pins.ts).
import { LOCATION_SYNONYMS, findTerm, normaliseKeyword, type LocationRule } from '../baselines/prefsMap';
import type { RoleInfo } from './roles';

export function locationMatch(rule: LocationRule, a: RoleInfo): boolean {
  if (rule.remote) return a.remote;
  if (rule.terms) return !!(a.requiredLocation && findTerm(a.requiredLocation, rule.terms));
  if (rule.countries.some((c) => a.countries.has(c)) || rule.continents.some((c) => a.continents.has(c))) return true;
  const terms = LOCATION_SYNONYMS[normaliseKeyword(rule.label)];
  return !!(terms && a.requiredLocation && findTerm(a.requiredLocation, terms));
}
