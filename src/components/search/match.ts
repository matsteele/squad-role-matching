import { CITY_ALIASES } from '@/matching/cities';

export interface SearchRole {
  roleId: string;
  internalId: string | null;
  title: string;
  company: string;
  location: string | null;
  skills: string[];
  /** The recruiter already works this role, so it is not on their list. */
  worked: boolean;
}

const isAlnum = (c: string) => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c.toLowerCase() !== c.toUpperCase();

/** True when `term` occurs in `text` at the start of a word. */
function atWordStart(text: string, term: string): boolean {
  let i = text.indexOf(term);
  while (i >= 0) {
    if (i === 0 || !isAlnum(text[i - 1])) return true;
    i = text.indexOf(term, i + 1);
  }
  return false;
}

/** True when `phrase` occurs in `text` as whole words. */
function wholeWords(text: string, phrase: string): boolean {
  let i = text.indexOf(phrase);
  while (i >= 0) {
    const end = i + phrase.length;
    if ((i === 0 || !isAlnum(text[i - 1])) && (end >= text.length || !isAlnum(text[end]))) return true;
    i = text.indexOf(phrase, i + 1);
  }
  return false;
}

function haystack(r: SearchRole): string {
  const loc = (r.location ?? '').toLowerCase();
  const extra: string[] = [];
  if (loc) {
    for (const terms of Object.values(CITY_ALIASES)) {
      if (terms.some((t) => wholeWords(loc, t))) extra.push(...terms);
    }
  }
  return [r.title, r.company, r.location ?? '', r.skills.join(' | '), r.internalId ?? '', extra.join(' | ')].join(' | ').toLowerCase();
}

/** The roles every term of the query starts a word in; null when the query is empty. */
export function searchRoles(roles: SearchRole[], query: string): SearchRole[] | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const terms = q.split(/[\s,]+/).map((t) => (t.startsWith('#') ? t.slice(1) : t)).filter(Boolean);
  if (terms.length === 0) return null;
  return roles.filter((r) => {
    const h = haystack(r);
    return terms.every((t) => atWordStart(h, t));
  });
}
