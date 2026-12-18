// Shared constants for the demo UI's data layer.

/** "Today" for ranking. Squad's data ends 9 Mar 2026. */
export const AS_OF = new Date('2026-03-10');
export const AS_OF_ISO = '2026-03-10';

// TEMPORARY: delete and import from src/matching/baselines/prefsMap.ts once the eval PR merges into career.41.3-matching
// (block: LOCATION_SYNONYMS, normaliseKeyword, escapeRegex, keywordInText, findTerm; swap = one import change)
/**
 * Location preference -> terms looked for in Role.requiredLocation (whole-word,
 * case-insensitive). Keys are normalised preference values (see normaliseKeyword).
 * "Remote" is also matched against Role.roleType (see stub.ts).
 */
export const LOCATION_SYNONYMS: Record<string, string[]> = {
  usa: [
    'us', 'usa', 'united states', 'nyc', 'ny', 'new york', 'sf', 'san francisco', 'bay area',
    'boston', 'seattle', 'americas', 'north america', 'east coast', 'west coast',
  ],
  us: [
    'us', 'usa', 'united states', 'nyc', 'ny', 'new york', 'sf', 'san francisco', 'bay area',
    'boston', 'seattle', 'americas', 'north america', 'east coast', 'west coast',
  ],
  europe: ['europe', 'eu', 'emea', 'cet', 'madrid', 'london', 'berlin', 'paris'],
  latam: ['latam', 'south america', 'americas', 'mexico', 'argentina', 'brazil'],
  canada: ['canada', 'north america', 'americas'],
  argentina: ['argentina', 'latam', 'south america', 'americas'],
  apac: ['apac', 'asia', 'singapore', 'taiwan', 'india', 'australia'],
  asia: ['asia', 'apac', 'singapore', 'taiwan', 'india'],
  australia: ['australia', 'apac'],
  mena: ['mena', 'dubai', 'emea'],
  global: ['global', 'anywhere', 'worldwide'],
  remote: ['remote', 'anywhere', 'global'],
  nyc: ['nyc', 'ny', 'new york'],
  newyork: ['nyc', 'ny', 'new york'],
  sf: ['sf', 'san francisco', 'bay area'],
  sanfrancisco: ['sf', 'san francisco', 'bay area'],
  westcoast: ['west coast', 'sf', 'san francisco', 'bay area', 'seattle'],
  uswestcoast: ['west coast', 'sf', 'san francisco', 'bay area', 'seattle'],
};

/** Lowercase and strip everything except letters and digits ("Full-Stack" -> "fullstack"). */
export function normaliseKeyword(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Does the keyword appear in `text`? Both sides are normalised, so "Full-Stack"
 * matches "Full Stack" and "Fullstack". Short keywords (under 6 characters after
 * normalising) must equal a whole word or two adjacent words joined, so "Rust"
 * does not match "Trustpilot"; longer ones match as a substring.
 */
export function keywordInText(keyword: string, text: string): boolean {
  const k = normaliseKeyword(keyword);
  if (!k) return false;
  const t = normaliseKeyword(text);
  if (k.length >= 6) return t.includes(k);
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    if (words[i] === k) return true;
    if (i + 1 < words.length && words[i] + words[i + 1] === k) return true;
  }
  return false;
}

/** Whole-word, case-insensitive search for any of the terms. Returns the first term found. */
export function findTerm(text: string, terms: string[]): string | null {
  for (const term of terms) {
    const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}([^a-z0-9]|$)`, 'i');
    if (re.test(text)) return term;
  }
  return null;
}

// END TEMPORARY block

/** Role has no tech field, so a title regex stands in (50 of 80 open roles are tech). */
export const TECH_TITLE_RE =
  /(engineer|developer|\bsre\b|devops|scientist|\bdata\b|security|protocol|smart contract|\bcto\b|\bmts\b|quant)/i;

export function isTechTitle(title: string): boolean {
  return TECH_TITLE_RE.test(title);
}

/** Provisional history rule (until matching.interaction lands): non-AI applications, soft-deleted included. */
export const REACHED_CLIENT_SQL = `coalesce(ca."stageWithClient", '') <> ''`;
export const INTERVIEWED_SQL = `ca."stageWithClient" ~* '(stage|final call|negotiation|placed|interview|reference)'`;
