// Synonym map from recruiters' stated preferences to role attributes.
// Framework-free: the eval baseline and the demo UI both import it.

export interface LocationRule {
  /** Location.countryCode values (and RoleLocation.eligibleCountries entries) that satisfy the word. */
  countries: string[];
  /** Location.continent values that satisfy the word. */
  continents: string[];
  /** True when the word means "remote / anywhere" (matched on workArrangement, remoteScope, roleType). */
  remote: boolean;
  /** Label shown in reasons. */
  label: string;
  /** Pins only: whole-word terms looked for in Role.requiredLocation (a city and its aliases). */
  terms?: string[];
}

const MENA = ['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IL', 'EG', 'MA', 'TN', 'DZ', 'LY', 'IQ', 'IR', 'SY', 'YE', 'PS', 'TR'];
const CENTRAL_AMERICA = ['MX', 'GT', 'BZ', 'HN', 'SV', 'NI', 'CR', 'PA'];
const US_WEST_COAST_WORDS = ['usa', 'us', 'united states', 'west coast', 'us west coast', 'nyc', 'new york', 'sf', 'san francisco', 'bay area'];

const US: LocationRule = { countries: ['US'], continents: [], remote: false, label: 'USA' };

/** Keys are lowercase, trimmed. Covers values in User.locationPreference and location-like otherPreferences. */
export const LOCATION_RULES: Record<string, LocationRule> = {
  ...Object.fromEntries(US_WEST_COAST_WORDS.map((w) => [w, US])),
  canada: { countries: ['CA'], continents: [], remote: false, label: 'Canada' },
  argentina: { countries: ['AR'], continents: [], remote: false, label: 'Argentina' },
  australia: { countries: ['AU'], continents: [], remote: false, label: 'Australia' },
  europe: { countries: [], continents: ['Europe'], remote: false, label: 'Europe' },
  latam: { countries: CENTRAL_AMERICA, continents: ['South America'], remote: false, label: 'Latam' },
  asia: { countries: [], continents: ['Asia', 'Oceania'], remote: false, label: 'Asia' },
  apac: { countries: [], continents: ['Asia', 'Oceania'], remote: false, label: 'APAC' },
  mena: { countries: MENA, continents: [], remote: false, label: 'MENA' },
  remote: { countries: [], continents: [], remote: true, label: 'Remote' },
  global: { countries: [], continents: [], remote: true, label: 'Global' },
};

export function lookupLocationRule(word: string): LocationRule | undefined {
  return LOCATION_RULES[word.trim().toLowerCase()];
}

export interface FunctionRule {
  label: string;
  /** Regex sources (case-insensitive) tested against role title plus skill names. */
  patterns: string[];
}

const fr = (label: string, ...patterns: string[]): FunctionRule => ({ label, patterns });

/** Canonical function keyword -> rule. */
export const FUNCTION_RULES: Record<string, FunctionRule> = {
  backend: fr('Backend', '\\bback[- ]?end\\b', '\\bserver[- ]side\\b', '\\bgolang\\b', '\\bnode(\\.?js)?\\b'),
  frontend: fr('Frontend', '\\bfront[- ]?end\\b', '\\breact\\b', '\\bvue\\b', '\\bangular\\b'),
  fullstack: fr('Full-Stack', '\\bfull[- ]?stack\\b'),
  ai: fr('AI', '\\bai\\b', '\\bml\\b', '\\bllms?\\b', 'machine learning', 'artificial intelligence', 'deep learning', '\\bnlp\\b'),
  web3: fr('Web3', 'web3', 'blockchain', 'crypto', '\\bdefi\\b', 'solidity', 'smart contract', '\\bsolana\\b', 'ethereum', '\\bprotocol\\b'),
  devops: fr('DevOps', 'devops', '\\bsre\\b', 'site reliability', 'infrastructure', 'platform engineer', 'kubernetes', '\\bcloud\\b'),
  product: fr('Product', '\\bproduct\\b'),
  engineering: fr('Engineering', '\\bengineer', '\\bdeveloper\\b', '\\bsoftware\\b', '\\bprogrammer\\b'),
  data: fr('Data', '\\bdata\\b', '\\banalytics?\\b'),
  security: fr('Security', 'security', 'cryptograph'),
  mobile: fr('Mobile', '\\bmobile\\b', '\\bios\\b', '\\bandroid\\b', 'react native', '\\bswift\\b', '\\bkotlin\\b'),
  sales: fr('Sales', '\\bsales\\b', 'account executive', 'business development', '\\bbdr\\b', '\\bsdr\\b'),
  marketing: fr('Marketing', 'marketing', '\\bgrowth\\b', 'content', '\\bseo\\b', 'brand'),
  design: fr('Design', '\\bdesign', '\\bux\\b', '\\bui\\b'),
  gtm: fr('GTM', '\\bgtm\\b', 'go[- ]to[- ]market', '\\bsales\\b', 'marketing', '\\bgrowth\\b', 'business development'),
  legal: fr('Legal / Compliance', '\\blegal\\b', 'compliance', 'counsel'),
  devrel: fr('DevRel', 'devrel', 'developer relations', 'developer advocate'),
  rust: fr('Rust', '\\brust\\b'),
  cpp: fr('C++', 'c\\+\\+'),
};

/** Lowercase user word -> canonical key in FUNCTION_RULES. Unknown words fall back to a literal match. */
export const FUNCTION_SYNONYMS: Record<string, string> = {
  backend: 'backend', 'back-end': 'backend', 'back end': 'backend',
  frontend: 'frontend', 'front-end': 'frontend', 'front end': 'frontend', javascript: 'frontend', typescript: 'frontend',
  'full-stack': 'fullstack', fullstack: 'fullstack', 'full stack': 'fullstack',
  ai: 'ai', ml: 'ai', llm: 'ai', 'machine learning': 'ai',
  web3: 'web3', blockchain: 'web3', 'blockchain engineer': 'web3', crypto: 'web3', defi: 'web3', solidity: 'web3',
  'smart contract': 'web3', solana: 'web3', ethereum: 'web3', 'protocol engineers': 'web3', cryptography: 'security',
  devops: 'devops', sre: 'devops',
  product: 'product', 'technical product manager': 'product',
  engineering: 'engineering', 'software engineering': 'engineering',
  'data engineering': 'data', 'data science': 'data',
  security: 'security', mobile: 'mobile', sales: 'sales', marketing: 'marketing', growth: 'marketing',
  design: 'design', gtm: 'gtm', 'legal / compliance': 'legal', devrel: 'devrel', rust: 'rust', 'c++': 'cpp',
};

/** Words in otherPreferences that are neither functions nor locations (or are negations): ignored. */
export const IGNORED_FUNCTION_WORDS = new Set(['non-web3', 'general', 'fintech', 'c-suite', 'research', 'distributed systems']);

export function lookupFunctionRule(word: string): FunctionRule | undefined {
  const w = word.trim().toLowerCase();
  if (!w || IGNORED_FUNCTION_WORDS.has(w) || LOCATION_RULES[w]) return undefined;
  const key = FUNCTION_SYNONYMS[w];
  if (key) return FUNCTION_RULES[key];
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { label: word.trim(), patterns: [`\\b${escaped}\\b`] };
}

export function functionMatches(rule: FunctionRule, haystack: string): boolean {
  return rule.patterns.some((p) => new RegExp(p, 'i').test(haystack));
}

/** rolePreferences "Tech" / "Non-tech" are matched against the role title. */
export const ENGINEERING_TITLE_RE =
  /\b(engineer|engineering|developer|software|devops|sre|architect|programmer|cto|data scientist|machine learning|ml|ai|backend|back-end|frontend|front-end|full[- ]?stack|security|cryptograph|protocol|smart contract|blockchain|researcher)\b/i;

export function isEngineeringTitle(title: string): boolean {
  return ENGINEERING_TITLE_RE.test(title);
}

export function techPreferenceKinds(prefs: string[]): { tech: boolean; nonTech: boolean } {
  const l = prefs.map((p) => p.trim().toLowerCase());
  return { tech: l.includes('tech'), nonTech: l.includes('non-tech') };
}

// ---- Moved from src/app/_data/config.ts (same names, signatures, behaviour) ----
/**
 * Location preference -> terms looked for in Role.requiredLocation (whole-word,
 * case-insensitive). Keys are normalised preference values (see normaliseKeyword).
 * "Remote" is also matched against Role.roleType.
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
