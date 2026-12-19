// Popularity as a description of the model: where each role would sit on fit alone, and how far popularity moved it.
// Pure: callers pass the ranked roles in. Nothing here reads the database or the feedback, and none of it is advice.

export interface PopInput {
  roleId: string;
  /** Score as served, after the recruiter's signal weights. */
  score: number;
  /** The popularity group's contribution to that score, after the same weights. */
  contribution: number;
  /** Other recruiters who picked the role up in the window. */
  recent: number;
  windowDays?: number;
}

export interface PopRole {
  roleId: string;
  score: number;
  fit: number;
  /** Place by score, over every open role, in model order (pins ignored). */
  rank: number;
  /** Place by fit alone, ties keeping the score order. */
  fitRank: number;
  /** fitRank - rank: positive = popularity moved the role up. */
  places: number;
  /** Popularity's own part of the score points the other way from the move. */
  against: boolean;
  recent: number;
  windowDays: number;
}

/** on: fit and popularity differ; flat: no history, fit is the same for every role; off: the recruiter turned popularity off. */
export type PopMode = 'on' | 'flat' | 'off';

export interface PopResult {
  mode: PopMode;
  /** The recruiter put roles with fewer recruiters first (the factor on popularity is negative). */
  reverse: boolean;
  roles: Map<string, PopRole>;
  /** flat only: the one fit value every role shares. */
  flatFit: number | null;
}

/** Fits closer than this count as the same fit for every role. */
const FLAT = 0.01;
/** A part this small does not count as pointing either way. */
const NEAR_ZERO = 1e-3;
const TIE = 1e-9;

export function computePopularity(inputs: PopInput[], off: boolean, reverse = false): PopResult {
  const roles = new Map<string, PopRole>();
  if (inputs.length === 0) return { mode: off ? 'off' : 'on', reverse, roles, flatFit: null };
  const byScore = inputs.map((r, i) => ({ r, i })).sort((a, b) => b.r.score - a.r.score || a.i - b.i);
  const fitOf = (r: PopInput) => (off ? r.score : r.score - r.contribution);
  const rank = new Map(byScore.map((x, k) => [x.r.roleId, k + 1]));
  const fits = inputs.map(fitOf);
  const flat = !off && Math.max(...fits) - Math.min(...fits) < FLAT;
  const byFit = [...byScore].sort((a, b) => {
    const d = fitOf(b.r) - fitOf(a.r);
    return Math.abs(d) > TIE ? d : rank.get(a.r.roleId)! - rank.get(b.r.roleId)!;
  });
  const fitRank = new Map(byFit.map((x, k) => [x.r.roleId, k + 1]));
  for (const r of inputs) {
    const rk = rank.get(r.roleId)!;
    const places = off || flat ? 0 : fitRank.get(r.roleId)! - rk;
    const own = Math.abs(r.contribution) < NEAR_ZERO ? 0 : Math.sign(r.contribution);
    roles.set(r.roleId, {
      roleId: r.roleId, score: r.score, fit: fitOf(r), rank: rk, fitRank: fitRank.get(r.roleId)!, places,
      against: places !== 0 && own !== 0 && own !== Math.sign(places), recent: r.recent, windowDays: r.windowDays ?? 60,
    });
  }
  const mean = fits.reduce((a, b) => a + b, 0) / fits.length;
  return { mode: off ? 'off' : flat ? 'flat' : 'on', reverse, roles, flatFit: flat ? mean : null };
}

const places = (n: number) => (n === 1 ? '1 place' : `${n} places`);
const recruiters = (n: number) => (n === 1 ? '1 recruiter' : `${n} recruiters`);

/** The value in the card's Popularity fact. */
export function cardValue(r: PopRole, mode: PopMode): string {
  const head = recruiters(r.recent);
  if (mode === 'off') return `${head}, not counted`;
  if (mode === 'flat') return `${head}, sets the order`;
  if (r.places === 0) return `${head}, same place`;
  return `${head}, ${r.places > 0 ? 'up' : 'down'} ${places(Math.abs(r.places))}`;
}

/** What popularity did to this role: the card popover, the dot popover and the dot's label. */
export function sentence(r: PopRole, res: PopResult): string {
  if (res.mode === 'off') return 'Popularity is off in your settings, so it does not move this role.';
  if (res.mode === 'flat') return 'No history yet, so fit is the same for every role. Popularity alone sets this place.';
  if (res.reverse) {
    const lead = 'You put roles with fewer recruiters first.';
    return r.places === 0 ? `${lead} That did not change this role's place.` : `${lead} That moved this ${r.places > 0 ? 'up' : 'down'} ${places(Math.abs(r.places))}.`;
  }
  if (r.places === 0) return "Popularity did not change this role's place.";
  const up = r.places > 0;
  const base = `Popularity moved this ${up ? 'up' : 'down'} ${places(Math.abs(r.places))}`;
  return r.against ? `${base}, because roles near it ${up ? 'lost' : 'gained'} more.` : `${base}.`;
}

/** Second line, always: what the count is and is not. */
export function otherLine(r: PopRole): string {
  if (r.recent === 0) return `No other recruiter picked it up in the last ${r.windowDays} days.`;
  return `${r.recent} other ${r.recent === 1 ? 'recruiter' : 'recruiters'} picked it up in the last ${r.windowDays} days. That is what others did, not how well it fits you.`;
}

/** What the ring and the line on the chart show: for screen readers, since nothing sits under the chart. */
export function chartLine(res: PopResult): string {
  if (res.mode === 'off') return 'Popularity is off: the dots are placed by fit alone.';
  if (res.mode === 'flat') return 'No history yet: fit is the same for every role (the ring on the axis).';
  return `A ring marks where fit alone would place one role, with a line to its place${res.reverse ? ' with your roles with fewer recruiters first' : ' with popularity'}. It shows the role you point at or focus, else the listed role that moved most.`;
}

/** The listed role with the largest move (earliest place on a tie), or null when no listed role moved. `listedInOrder` is in list order. */
export function largestMove(res: PopResult, listedInOrder: string[]): string | null {
  if (res.mode !== 'on') return null;
  let best: string | null = null;
  let bestN = 0;
  for (const id of listedInOrder) {
    const n = Math.abs(res.roles.get(id)?.places ?? 0);
    if (n > bestN) { best = id; bestN = n; }
  }
  return best;
}
