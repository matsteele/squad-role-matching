// Alerts: which roles would have raised an alert at a chosen level. Pure TypeScript; nothing is ever sent.
// A role is above a level when its score is greater than it. Dates are ISO strings in UTC, never local time.
// Type only: choices.ts reaches the database, and this file also runs in the browser.
import type { Choices } from './choices';
import type { Pin, PinGroup } from './types';
import { WEIGHT_GROUPS, type SignalWeights, type WeightGroup } from './signalWeights';

export interface AlertRole {
  roleId: string;
  score: number;
  /** ISO string in UTC, e.g. 2026-02-14T09:30:00.000Z. */
  postedAt: string;
  /** Set only when an Only show choice is in use: the role passes every one of them. */
  passes?: boolean;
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

/** Roles above the level, posted in the 30 days before asOf, passing the Only show choices when `filtered`. Newest first. */
export function alertsAt<T extends AlertRole>(roles: T[], level: number, asOfIso: string, filtered: boolean): T[] {
  const from = windowStart(asOfIso), to = asOfStr(asOfIso);
  return roles.filter((r) => r.score > level && inWindow(r, from, to) && (!filtered || r.passes === true)).sort(newestFirst);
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
export function suggestedLevel(roles: AlertRole[], asOfIso: string, filtered: boolean): number {
  if (roles.length === 0) return 0;
  const { hi, lo, range } = scoreRange(roles);
  const scores = distinct(roles);
  // A line just under score k keeps scores 0..k above it. Alerts only grow with k, so the first failure ends the walk.
  const under = (k: number) => (k + 1 < scores.length ? (scores[k] + scores[k + 1]) / 2 : lo - range);
  const fits = (k: number) => busiestWeek(alertsAt(roles, under(k), asOfIso, filtered)) <= MAX_PER_WEEK;
  let k = -1;
  while (k + 1 < scores.length && fits(k + 1)) k++;
  if (k === scores.length - 1) return lo - range;
  if (k < 0) return hi + range;
  return under(k);
}

/** Roles above the level, whatever their date. */
export const aboveCount = (roles: AlertRole[], level: number) => roles.filter((r) => r.score > level).length;

/** The level that puts the top n scores above it. With ties, the nearest cut between two different scores. */
export function levelForScores(scores: number[], n: number): number {
  if (scores.length === 0) return 0;
  const s = [...scores].sort((a, b) => b - a);
  const hi = s[0], lo = s[s.length - 1], range = hi - lo || 1;
  if (n <= 0) return hi + range;
  if (n >= s.length) return lo - range;
  const cuts = [0, ...s.slice(1).map((v, i) => (s[i] > v ? i + 1 : -1)).filter((c) => c > 0), s.length];
  const best = cuts.reduce((a, c) => (Math.abs(c - n) < Math.abs(a - n) ? c : a));
  if (best === 0) return hi + range;
  if (best === s.length) return lo - range;
  return (s[best - 1] + s[best]) / 2;
}

/** The level that puts the top n roles above it. */
export const levelForCount = (roles: AlertRole[], n: number) => levelForScores(roles.map((r) => r.score), n);

/** One line on how often alerts would have come. */
export function rateText(alerts: AlertRole[]): string {
  if (alerts.length === 0) return `None in these ${WINDOW_DAYS} days`;
  const perWeek = alerts.length / WEEKS;
  if (perWeek < 0.75) return 'Less than 1 a week at this level';
  const n = Math.round(perWeek);
  const busy = busiestWeek(alerts);
  return `About ${n} a week at this level${busy > n ? `, ${busy} in the busiest week` : ''}`;
}

// ---- Several alerts: each keeps the level, pins and signal weights it was set with. ----

export interface AlertSettings { choices: Choices | null; weights: SignalWeights | null }

const CHOICE_WORDS: Record<string, string> = { location: 'Location', setup: 'Work setup', function: 'Kind of work' };
const choiceKeys = (c: Choices | null | undefined) => Object.keys(c ?? {}).filter((k) => (c as Record<string, unknown>)[k]).sort();
export const noChoices = (c: Choices | null | undefined) => choiceKeys(c).length === 0;

/** Choices as the pins of an earlier version: each group's values read as Prefer. */
export function fromPins(pins: { group: PinGroup; value: string }[]): Choices {
  const out: Choices = {};
  for (const p of pins) (out[p.group] ??= { layer: 'prefer', values: [] }).values!.push(p.value);
  return out;
}

/** Same effect on the list: key and value order do not matter, and a kept amount does not count under only. */
export function sameChoices(a: Choices | null | undefined, b: Choices | null | undefined): boolean {
  const form = (c: Choices | null | undefined) => JSON.stringify(choiceKeys(c).map((k) => {
    const x = (c as Record<string, NonNullable<Choices[keyof Choices]>>)[k];
    return [k, x.layer, x.layer === 'prefer' ? (x.amount ?? 'some') : '', [...(x.values ?? [])].sort(), x.min ?? 0, x.days ?? 0];
  }));
  return form(a) === form(b);
}

const weightKey = (w: SignalWeights | null | undefined) => WEIGHT_GROUPS.filter((g) => (w?.[g] ?? 'normal') !== 'normal').map((g) => `${g}=${w![g]}`).join('|');

/** Same list and scores: choices have the same effect (order of values does not matter) and the weights agree (default weights equal none). */
export const sameSettings = (a: AlertSettings, b: AlertSettings) => sameChoices(a.choices, b.choices) && weightKey(a.weights) === weightKey(b.weights);

/** "Work setup: prefers In-person. Popularity off." or "All roles, the model's own weights." `labelOf` gives a signal group its name on screen. */
export function settingsWords(s: AlertSettings, labelOf: (g: WeightGroup) => string): string {
  const c = s.choices as Record<string, { layer: string; values?: string[] }> | null;
  const parts = noChoices(s.choices) ? ['All roles'] : choiceKeys(s.choices).map((k) => `${CHOICE_WORDS[k] ?? k}: ${c![k].layer === 'only' ? 'only' : 'prefers'} ${(c![k].values ?? []).join(' or ')}`);
  const w = WEIGHT_GROUPS.filter((g) => (s.weights?.[g] ?? 'normal') !== 'normal').map((g) => `${labelOf(g)} ${s.weights![g]}`);
  const lead = parts.join('. ');
  if (w.length) return `${lead}. ${w.join(', ')}.`;
  return lead === 'All roles' ? "All roles, the model's own weights." : `${lead}. The model's own weights.`;
}

/** "9 of 70 open roles are above it." and, with pins, ", 5 meet your pins" (`whose`: your / its). */
export function aboveWords(above: number, total: number, meeting: number | null, whose = 'your'): string {
  return `${above} of ${total} open ${total === 1 ? 'role is' : 'roles are'} above it${meeting === null ? '' : `, ${meeting} meet ${whose} pins`}.`;
}

/** "Alert 1", "Alert 1 and Alert 2", "Alert 1, Alert 2 and Alert 3". */
export function alertNames(nos: number[]): string {
  const n = [...nos].sort((a, b) => a - b).map((x) => `Alert ${x}`);
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/** What the server says about one alert, with its own settings. */
export interface FiredRole { roleId: string; title: string; company: string; postedAt: string; score: number; facts: string[] }
export interface AlertEvaluation {
  id: number;
  no: number;
  level: number;
  choices: Choices | null;
  weights: SignalWeights | null;
  /** Open roles above the level, whatever their date. */
  above: number;
  total: number;
  /** Of those above, how many meet the pins (equals `above` with none). */
  aboveMeeting: number;
  rate: string;
  fired: FiredRole[];
}
export interface AlertsResponse { recruiterId: string; asOf: string; alerts: AlertEvaluation[] }

export interface PastAlert extends FiredRole { nos: number[] }

/** The replay across alerts: each role once, newest first, naming every alert that fired for it. The role's text comes from the lowest-numbered alert. */
export function mergePast(alerts: AlertEvaluation[]): PastAlert[] {
  const by = new Map<string, PastAlert>();
  for (const a of [...alerts].sort((x, y) => x.no - y.no)) {
    for (const r of a.fired) {
      const have = by.get(r.roleId);
      if (have) have.nos.push(a.no);
      else by.set(r.roleId, { ...r, nos: [a.no] });
    }
  }
  return [...by.values()].sort((a, b) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : b.score - a.score || (a.roleId < b.roleId ? -1 : 1)));
}

/** Up to two strongest facts. Reasons hold only what raises the score, so a role with none still says how many recruiters picked it up. */
export function factsOf(r: { reasons: { text: string }[]; signals?: { popularity?: { evidence?: { recent?: unknown } } } }): string[] {
  const facts = r.reasons.slice(0, 2).map((x) => x.text);
  if (facts.length) return facts;
  const n = r.signals?.popularity?.evidence?.recent;
  if (typeof n !== 'number') return [];
  return [n === 0 ? 'No recruiter has picked this up in the last 60 days' : `Picked up by ${n} ${n === 1 ? 'recruiter' : 'recruiters'} in the last 60 days`];
}

/** Spread sorted places so neighbours are `gap` apart, each moving as little as it can, inside [lo, hi]. */
function relax(pos: number[], gap: number, lo: number, hi: number): number[] {
  const p = pos.map((x) => Math.min(hi, Math.max(lo, x)));
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let k = 1; k < p.length; k++) {
      const d = p[k] - p[k - 1];
      if (d >= gap - 1e-6) continue;
      const push = (gap - d) / 2;
      let na = p[k - 1] - push, nb = p[k] + push;
      if (na < lo) { nb += lo - na; na = lo; }
      if (nb > hi) { na -= nb - hi; nb = hi; }
      na = Math.max(lo, na);
      p[k - 1] = na; p[k] = nb; moved = true;
    }
    if (!moved) break;
  }
  return p;
}

/**
 * Where to put bells that sit on lines at `pos` (distance along the axis): each gets `gap` of its own inside [lo, hi],
 * and none lies on the `blocked` stretch (the draft's handle and button). The lines themselves stay at their true place.
 * Result is in the order of the input.
 */
export function spreadBells(pos: number[], gap: number, lo: number, hi: number, blocked: [number, number] | null = null): number[] {
  const idx = pos.map((_, i) => i).sort((a, b) => pos[a] - pos[b] || a - b);
  const out = new Array<number>(pos.length);
  if (!blocked) {
    relax(idx.map((i) => pos[i]), gap, lo, hi).forEach((v, k) => { out[idx[k]] = v; });
    return out;
  }
  const h = gap / 2;
  const top = blocked[0] - h, bottom = blocked[1] + h; // free centres: [lo, top] and [bottom, hi]
  const cap = (a: number, b: number) => (b < a ? 0 : Math.floor((b - a) / gap) + 1);
  const mid = (blocked[0] + blocked[1]) / 2;
  let above = idx.filter((i) => pos[i] < mid), below = idx.filter((i) => pos[i] >= mid);
  const capA = cap(lo, top), capB = cap(bottom, hi);
  while (above.length > capA && below.length < capB) below = [above.pop()!, ...below];
  while (below.length > capB && above.length < capA) above = [...above, below.shift()!];
  relax(above.map((i) => pos[i]), gap, lo, Math.max(lo, top)).forEach((v, k) => { out[above[k]] = v; });
  relax(below.map((i) => pos[i]), gap, Math.min(hi, bottom), hi).forEach((v, k) => { out[below[k]] = v; });
  return out;
}

/** The pins in a recruiter's choices, for the ranker. While pins are live only Prefer on location, setup and kind of work exist. */
export function choicesToPins(c: Choices | null | undefined): Pin[] {
  const out: Pin[] = [];
  for (const g of ['location', 'setup', 'function'] as PinGroup[]) for (const value of c?.[g]?.values ?? []) out.push({ group: g, value });
  return out;
}
