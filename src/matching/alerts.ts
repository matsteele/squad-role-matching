// Alerts: which roles would have raised an alert at a chosen level. Pure TypeScript; nothing is ever sent.
// A role is above a level when its score is greater than it. Dates are ISO strings in UTC, never local time.

export interface AlertRole {
  roleId: string;
  score: number;
  /** ISO string in UTC, e.g. 2026-02-14T09:30:00.000Z. */
  postedAt: string;
  /** Set only when pins are set: the role meets them. */
  meetsPins?: boolean;
}

export const WINDOW_DAYS = 30;
export const MAX_PER_WEEK = 3;
const DAY = 86_400_000;
const WEEKS = WINDOW_DAYS / 7;

/** The window start as an ISO string: WINDOW_DAYS before asOf (a date or date-time in UTC). */
const windowStart = (asOfIso: string) => new Date(Date.parse(asOfIso) - WINDOW_DAYS * DAY).toISOString();
const asOfStr = (asOfIso: string) => new Date(Date.parse(asOfIso)).toISOString();

const inWindow = (r: AlertRole, from: string, to: string) => r.postedAt >= from && r.postedAt < to;
const newestFirst = (a: AlertRole, b: AlertRole) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : b.score - a.score || (a.roleId < b.roleId ? -1 : 1));

/** Roles above the level, posted in the 30 days before asOf, meeting the pins when `pinned`. Newest first. */
export function alertsAt<T extends AlertRole>(roles: T[], level: number, asOfIso: string, pinned: boolean): T[] {
  const from = windowStart(asOfIso), to = asOfStr(asOfIso);
  return roles.filter((r) => r.score > level && inWindow(r, from, to) && (!pinned || r.meetsPins === true)).sort(newestFirst);
}

/** Most alerts in any rolling 7 days. */
export function busiestWeek(alerts: AlertRole[]): number {
  const t = alerts.map((a) => Date.parse(a.postedAt)).sort((a, b) => a - b);
  let best = 0, j = 0;
  for (let i = 0; i < t.length; i++) {
    while (t[i] - t[j] >= 7 * DAY) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
}

const scoreRange = (roles: AlertRole[]) => {
  const s = roles.map((r) => r.score);
  const hi = Math.max(...s), lo = Math.min(...s);
  return { hi, lo, range: hi - lo || 1 };
};

/** Distinct scores, highest first. */
const distinct = (roles: AlertRole[]) => [...new Set(roles.map((r) => r.score))].sort((a, b) => b - a);

/**
 * The longest top of the list, cut only between two different scores, whose alerts never exceed MAX_PER_WEEK in any 7 days.
 * Midway between the last score in and the first out. Whole list fits: below the lowest score. Not even the first score fits: above the highest.
 */
export function suggestedLevel(roles: AlertRole[], asOfIso: string, pinned: boolean): number {
  if (roles.length === 0) return 0;
  const { hi, lo, range } = scoreRange(roles);
  const scores = distinct(roles);
  // A line just under score k keeps scores 0..k above it. Alerts only grow with k, so the first failure ends the walk.
  const under = (k: number) => (k + 1 < scores.length ? (scores[k] + scores[k + 1]) / 2 : lo - range);
  const fits = (k: number) => busiestWeek(alertsAt(roles, under(k), asOfIso, pinned)) <= MAX_PER_WEEK;
  let k = -1;
  while (k + 1 < scores.length && fits(k + 1)) k++;
  if (k === scores.length - 1) return lo - range;
  if (k < 0) return hi + range;
  return under(k);
}

/** Roles above the level, whatever their date. */
export const aboveCount = (roles: AlertRole[], level: number) => roles.filter((r) => r.score > level).length;

/** The level that puts the top n roles above it. With ties, the nearest cut between two different scores. */
export function levelForCount(roles: AlertRole[], n: number): number {
  if (roles.length === 0) return 0;
  const { hi, lo, range } = scoreRange(roles);
  const s = roles.map((r) => r.score).sort((a, b) => b - a);
  if (n <= 0) return hi + range;
  if (n >= s.length) return lo - range;
  const cuts = [0, ...s.slice(1).map((v, i) => (s[i] > v ? i + 1 : -1)).filter((c) => c > 0), s.length];
  const best = cuts.reduce((a, c) => (Math.abs(c - n) < Math.abs(a - n) ? c : a));
  if (best === 0) return hi + range;
  if (best === s.length) return lo - range;
  return (s[best - 1] + s[best]) / 2;
}

/** One line on how often alerts would have come. */
export function rateText(alerts: AlertRole[]): string {
  if (alerts.length === 0) return `None in these ${WINDOW_DAYS} days`;
  const perWeek = alerts.length / WEEKS;
  if (perWeek < 0.75) return 'Less than 1 a week at this level';
  const n = Math.round(perWeek);
  const busy = busiestWeek(alerts);
  return `About ${n} a week at this level${busy > n ? `, ${busy} in the busiest week` : ''}`;
}
