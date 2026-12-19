// What a recruiter asks for, per consideration, in two layers that may both be set for the same consideration.
// prefer (the page says "weight factor"): roles that match get a fixed amount added to their score; the others stay where the model put them.
// only (the page says "filter"): roles that do not match are left out of the list after scoring; scores and place numbers never change.
// Pure and safe to import from client code (no database import, directly or not). Facts and verdicts: verdicts.ts.
// Callers load the facts and pass them in at rank time. Training and the eval never see these.

export type ChoiceKey = 'location' | 'setup' | 'function' | 'skills' | 'pay' | 'equity' | 'newer';
export type Layer = 'prefer' | 'only';
export type Amount = 'some' | 'lot';
export interface Choice {
  /** location, setup, function, skills: any of these values matches. Canonical values, in the order chosen. */
  values?: string[];
  /** pay: at least this much a year, USD. */
  min?: number;
  /** newer: added within this many days. */
  days?: number;
  /** How much a match adds. Weight factor (prefer) only. Absent = some. */
  amount?: Amount;
}
/** A key left out is not in use. */
export type ChoiceSet = Partial<Record<ChoiceKey, Choice>>;
/** A layer left out or empty is not in use. */
export interface Choices { prefer?: ChoiceSet; only?: ChoiceSet }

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
export type VerdictSet = Partial<Record<ChoiceKey, Verdict>>;
export interface Verdicts { prefer?: VerdictSet; only?: VerdictSet }

/** The amounts added to one role's score, by consideration: from the weight factors (prefer), on a match only. */
export function addedFor(v: Verdicts, c: Choices): Partial<Record<ChoiceKey, number>> {
  const out: Partial<Record<ChoiceKey, number>> = {};
  for (const k of CHOICE_KEYS) {
    const x = c.prefer?.[k];
    if (x) out[k] = v.prefer?.[k] === 'match' ? ADD[x.amount ?? 'some'] : 0;
  }
  return out;
}

/** True when the role stays in the list: it matches every filter (only). A missing fact does not match. */
export const passes = (v: Verdicts | undefined, c: Choices): boolean => CHOICE_KEYS.every((k) => !c.only?.[k] || v?.only?.[k] === 'match');

const LAYERS: Layer[] = ['prefer', 'only'];

/** Validate input of unknown shape into one canonical form. null = invalid. Values are checked for shape only; the route makes them canonical. */
export function parseChoices(x: unknown): Choices | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const out: Choices = {};
  for (const [layerKey, rawSet] of Object.entries(x as Record<string, unknown>)) {
    const layer = layerKey as Layer;
    if (!LAYERS.includes(layer) || !rawSet || typeof rawSet !== 'object' || Array.isArray(rawSet)) return null;
    const set: ChoiceSet = {};
    for (const [key, raw] of Object.entries(rawSet as Record<string, unknown>)) {
      const k = key as ChoiceKey;
      if (!CHOICE_KEYS.includes(k) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
      const r = raw as Record<string, unknown>;
      const c: Choice = {};
      if (r.amount !== undefined) { if (r.amount !== 'some' && r.amount !== 'lot') return null; if (r.amount === 'lot' && layer === 'prefer') c.amount = 'lot'; }
      if (LIST_KEYS.includes(k)) {
        if (!Array.isArray(r.values) || r.values.length > 50 || r.values.some((v) => typeof v !== 'string' || !v || v.length > 100)) return null;
        const values = [...new Set(r.values as string[])];
        if (!values.length) continue; // nothing chosen: not in use
        c.values = values;
      }
      if (k === 'pay') { if (typeof r.min !== 'number' || !Number.isFinite(r.min) || r.min <= 0) return null; c.min = r.min; }
      if (k === 'newer') { if (!(DAY_STEPS as readonly unknown[]).includes(r.days)) return null; c.days = r.days as number; }
      set[k] = c;
    }
    if (CHOICE_KEYS.some((k) => set[k])) out[layer] = set;
  }
  return out;
}

export const noChoices = (c: Choices | null | undefined): boolean => !c || LAYERS.every((l) => CHOICE_KEYS.every((k) => !c[l]?.[k]));

/** Same effect on the list: key and value order do not matter, and the amount counts under prefer. */
export function sameChoices(a: Choices | null | undefined, b: Choices | null | undefined): boolean {
  const form = (c: Choices | null | undefined) => JSON.stringify(LAYERS.map((l) => CHOICE_KEYS.filter((k) => c?.[l]?.[k]).map((k) => {
    const x = c![l]![k]!;
    return [k, l === 'prefer' ? (x.amount ?? 'some') : '', [...(x.values ?? [])].sort(), x.min ?? 0, x.days ?? 0];
  })));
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

/** "Location: only New York" for a filter; "Location: New York" for a weight factor (the component draws the plus sign). */
export const choiceText = (k: ChoiceKey, c: Choice, layer: Layer, all = false) => `${CHOICE_LABEL[k]}: ${layer === 'only' ? 'only ' : ''}${choiceValue(k, c, all)}`;

/** Pins stored by earlier versions, read as weight factors (prefer). */
export function fromPins(pins: { group: 'location' | 'setup' | 'function'; value: string }[]): Choices {
  const prefer: ChoiceSet = {};
  for (const p of pins) (prefer[p.group] ??= { values: [] }).values!.push(p.value);
  return Object.keys(prefer).length ? { prefer } : {};
}
