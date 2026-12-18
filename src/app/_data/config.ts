// Shared constants for the demo UI's data layer.

/** "Today" for ranking. Squad's data ends 9 Mar 2026. */
export const AS_OF = new Date('2026-03-10');
export const AS_OF_ISO = '2026-03-10';

// Location and function matching lives in src/matching/baselines/prefsMap.ts (shared with the eval baselines).

/** Role has no tech field, so a title regex stands in (50 of 80 open roles are tech). */
export const TECH_TITLE_RE =
  /(engineer|developer|\bsre\b|devops|scientist|\bdata\b|security|protocol|smart contract|\bcto\b|\bmts\b|quant)/i;

export function isTechTitle(title: string): boolean {
  return TECH_TITLE_RE.test(title);
}

/** Provisional history rule (until matching.interaction lands): non-AI applications, soft-deleted included. */
export const REACHED_CLIENT_SQL = `coalesce(ca."stageWithClient", '') <> ''`;
export const INTERVIEWED_SQL = `ca."stageWithClient" ~* '(stage|final call|negotiation|placed|interview|reference)'`;
