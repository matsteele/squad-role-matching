// What a recruiter asks for, per consideration, in one of two layers.
// prefer: roles that match get a fixed amount added to their score; the others stay where the model put them.
// only:   roles that do not match are left out of the list after scoring; scores and place numbers never change.
// Pure: callers load the facts and pass them in at rank time. Training and the eval never see these.
import { resolvePin } from './pins';
import type { FunctionRule } from './baselines/prefsMap';
import type { RoleInfo } from './features/roles';

export type ChoiceKey = 'location' | 'setup' | 'function' | 'skills' | 'pay' | 'equity' | 'newer';
export type Layer = 'prefer' | 'only';
export type Amount = 'some' | 'lot';
export interface Choice {
  layer: Layer;
  /** location, setup, function, skills: any of these values matches. Canonical values, in the order chosen. */
  values?: string[];
  /** pay: at least this much a year, USD. */
  min?: number;
  /** newer: added within this many days. */
  days?: number;
  /** How much a match adds under prefer. Kept while the layer is only. Absent = some. */
  amount?: Amount;
}
/** A key left out is not in use. */
export type Choices = Partial<Record<ChoiceKey, Choice>>;

export const CHOICE_KEYS: ChoiceKey[] = ['location', 'setup', 'function', 'skills', 'pay', 'equity', 'newer'];
export const LIST_KEYS: ChoiceKey[] = ['location', 'setup', 'function', 'skills'];
export const CHOICE_LABEL: Record<ChoiceKey, string> = {
  location: 'Location', setup: 'Work setup', function: 'Kind of work', skills: 'Skills', pay: 'Pay', equity: 'Equity', newer: 'Added recently',
};
export const AMOUNT_LABEL: Record<Amount, string> = { some: 'Some', lot: 'A lot' };
export const DAY_STEPS = [7, 14, 30] as const;

/**
 * What a match adds to the score. The median spread of one recruiter's scores (standard deviation, 185 lists of 30 roles or more,
 * ranked as of 10 March 2026) is 0.52, so "some" moves a role by about one such step and "a lot" by two. Chosen, not fitted.
 */
export const ADD: Record<Amount, number> = { some: 0.5, lot: 1 };

/** match: meets the choice. miss: does not. unknown: the role does not list the fact. */
export type Verdict = 'match' | 'miss' | 'unknown';
export type Verdicts = Partial<Record<ChoiceKey, Verdict>>;

export interface ChoiceFacts {
  info: RoleInfo;
  /** Skill names the role lists. */
  skills: string[];
  /** Role.maxCompensation as a number, or null when none is listed. */
  pay: number | null;
  /** Role.comp names equity or tokens. null: no pay text at all. */
  equity: boolean | null;
  /** Role.createdAt, ISO in UTC. */
  addedAt: string;
}

const DAY = 86_400_000;

export function verdictsFor(f: ChoiceFacts, c: Choices, asOf: Date, statedFunctions: FunctionRule[] = []): Verdicts {
  const out: Verdicts = {};
  for (const k of ['location', 'setup', 'function'] as const) {
    const vs = c[k]?.values;
    if (!vs?.length) continue;
    const t = vs.map((value) => resolvePin({ group: k, value }, statedFunctions)?.test(f.info) ?? 'missed');
    out[k] = t.includes('met') ? 'match' : t.includes('unknown') ? 'unknown' : 'miss';
  }
  if (c.skills?.values?.length) {
    const have = new Set(f.skills.map((s) => s.toLowerCase()));
    out.skills = !have.size ? 'unknown' : c.skills.values.some((s) => have.has(s.toLowerCase())) ? 'match' : 'miss';
  }
  if (c.pay) out.pay = f.pay === null ? 'unknown' : f.pay >= (c.pay.min ?? 0) ? 'match' : 'miss';
  if (c.equity) out.equity = f.equity === null ? 'unknown' : f.equity ? 'match' : 'miss';
  if (c.newer) out.newer = Date.parse(f.addedAt) >= asOf.getTime() - (c.newer.days ?? 30) * DAY ? 'match' : 'miss';
  return out;
}

/** The amounts added to one role's score, by consideration. Only prefer adds, and only on a match. */
export function addedFor(v: Verdicts, c: Choices): Partial<Record<ChoiceKey, number>> {
  const out: Partial<Record<ChoiceKey, number>> = {};
  for (const k of CHOICE_KEYS) if (c[k]?.layer === 'prefer') out[k] = v[k] === 'match' ? ADD[c[k]!.amount ?? 'some'] : 0;
  return out;
}

/** True when the role stays in the list: it matches every consideration set to only. A missing fact does not match. */
export const passes = (v: Verdicts | undefined, c: Choices): boolean => CHOICE_KEYS.every((k) => c[k]?.layer !== 'only' || v?.[k] === 'match');

/** Validate input of unknown shape into one canonical form. null = invalid. Values are checked for shape only; the route makes them canonical. */
export function parseChoices(x: unknown): Choices | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const out: Choices = {};
  for (const [key, raw] of Object.entries(x as Record<string, unknown>)) {
    const k = key as ChoiceKey;
    if (!CHOICE_KEYS.includes(k) || !raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (r.layer !== 'prefer' && r.layer !== 'only') return null;
    const c: Choice = { layer: r.layer };
    if (r.amount !== undefined) { if (r.amount !== 'some' && r.amount !== 'lot') return null; if (r.amount === 'lot') c.amount = 'lot'; }
    if (LIST_KEYS.includes(k)) {
      if (!Array.isArray(r.values) || r.values.length > 50 || r.values.some((v) => typeof v !== 'string' || !v || v.length > 100)) return null;
      const values = [...new Set(r.values as string[])];
      if (!values.length) continue; // nothing chosen: not in use
      c.values = values;
    }
    if (k === 'pay') { if (typeof r.min !== 'number' || !Number.isFinite(r.min) || r.min <= 0) return null; c.min = r.min; }
    if (k === 'newer') { if (!(DAY_STEPS as readonly unknown[]).includes(r.days)) return null; c.days = r.days as number; }
    out[k] = c;
  }
  return out;
}

export const noChoices = (c: Choices | null | undefined): boolean => !c || CHOICE_KEYS.every((k) => !c[k]);

/** Same effect on the list: key and value order do not matter, and the kept amount does not count under only. */
export function sameChoices(a: Choices | null | undefined, b: Choices | null | undefined): boolean {
  const form = (c: Choices | null | undefined) => JSON.stringify(CHOICE_KEYS.filter((k) => c?.[k]).map((k) => {
    const x = c![k]!;
    return [k, x.layer, x.layer === 'prefer' ? (x.amount ?? 'some') : '', [...(x.values ?? [])].sort(), x.min ?? 0, x.days ?? 0];
  }));
  return form(a) === form(b);
}

const money = (n: number) => (n % 1000 === 0 ? `$${n / 1000}k` : `$${n.toLocaleString('en-US')}`);

/** The value in words: "New York +2", "$150k or more", "last 14 days", "offered". `all` names every value. */
export function choiceValue(k: ChoiceKey, c: Choice, all = false): string {
  if (c.values) return all ? c.values.join(' or ') : `${c.values[0]}${c.values.length > 1 ? ` +${c.values.length - 1}` : ''}`;
  if (k === 'pay') return `${money(c.min ?? 0)} or more`;
  if (k === 'newer') return `last ${c.days ?? 30} days`;
  return 'offered';
}

/** "Location: prefers New York +2", "Location: only New York". */
export const choiceText = (k: ChoiceKey, c: Choice, all = false) => `${CHOICE_LABEL[k]}: ${c.layer === 'only' ? 'only' : 'prefers'} ${choiceValue(k, c, all)}`;

/** Pins stored by earlier versions, read as Prefer. */
export function fromPins(pins: { group: 'location' | 'setup' | 'function'; value: string }[]): Choices {
  const out: Choices = {};
  for (const p of pins) (out[p.group] ??= { layer: 'prefer', values: [] }).values!.push(p.value);
  return out;
}
