import { sql } from '@/matching/db';
import type { Choices } from '@/matching/choices';
import { isDefault, parseWeights, type SignalWeights } from '@/matching/signalWeights';
import type { Pin, PinGroup } from '@/matching/types';
import { CHOICE_KEYS, fromPins, noChoices, parseChoices, type Choice, type ChoiceKey } from '@/matching/choices';

/** One text for settings that have the same effect (order of values does not matter): alerts sharing it share one ranking. */
export const settingsKey = (a: { choices: Choices | null; weights: SignalWeights | null }) =>
  JSON.stringify([
    (['prefer', 'only'] as const).map((l) => CHOICE_KEYS.filter((k) => a.choices?.[l]?.[k]).map((k) => {
      const x = a.choices![l]![k]!;
      return [k, l === 'prefer' ? (x.amount ?? 'some') : '', [...(x.values ?? [])].sort(), x.min ?? 0, x.days ?? 0];
    })),
    Object.entries(a.weights ?? {}).filter(([, v]) => v !== 'normal').sort(),
  ]);

/** Rows stored before the two layers: each consideration held its own `layer`. They are read as weight factors (prefer) or filters (only). */
function readChoices(raw: unknown): Choices | null {
  const c = parseChoices(raw);
  if (c && !noChoices(c)) return c;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Choices = {};
  for (const [k, v] of Object.entries(raw as Record<string, { layer?: string }>)) {
    if (!v || typeof v !== 'object' || !(v.layer === 'prefer' || v.layer === 'only')) continue;
    const { layer, ...rest } = v as { layer: 'prefer' | 'only' } & Record<string, unknown>;
    (out[layer] ??= {})[k as ChoiceKey] = rest as Choice;
  }
  const again = parseChoices(out);
  return again && !noChoices(again) ? again : null;
}

/** One alert a recruiter has set and not removed. */
export interface StoredAlert {
  /** The row's id: what an undo points at. */
  id: number;
  no: number;
  level: number;
  choices: Choices | null;
  weights: SignalWeights | null;
}

/** The choices in use just before row `beforeId` was written: the latest `choices` row before it (not undone), or, when none was ever stored, the pin rows that were live then (read as weight factors). */
async function choicesBefore(recruiterId: string, beforeId: number): Promise<Choices | null> {
  const rows = await sql<{ choices: unknown }[]>`
    select e.choices from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'choices' and e.id < ${beforeId}
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id and u.id < ${beforeId})
    order by e.id desc limit 1`;
  if (rows.length) return readChoices(rows[0].choices);
  const pins = await pinsBefore(recruiterId, beforeId);
  return pins.length ? fromPins(pins) : null;
}

/** Pin rows that were live just before row `beforeId` was written: undone only counts when the undo came first. Oldest first, no repeats. */
async function pinsBefore(recruiterId: string, beforeId: number): Promise<Pin[]> {
  const rows = await sql<{ pin_group: PinGroup; pin_value: string }[]>`
    select e.pin_group, e.pin_value from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'pin' and e.id < ${beforeId} and e.pin_group is not null and e.pin_value is not null
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id and u.id < ${beforeId})
    order by e.id`;
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(`${r.pin_group}:${r.pin_value}`) && seen.add(`${r.pin_group}:${r.pin_value}`)).map((r) => ({ group: r.pin_group, value: r.pin_value }));
}

async function weightsBefore(recruiterId: string, beforeId: number): Promise<SignalWeights | null> {
  const rows = await sql<{ weights: unknown }[]>`
    select e.weights from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'weights' and e.id < ${beforeId} order by e.id desc limit 1`;
  const w = rows.length ? parseWeights(rows[0].weights) : null;
  return w && !isDefault(w) ? w : null;
}

/** The latest alert_level row of the recruiter (older rows are never read again), undone or not. */
async function latestLegacy(recruiterId: string) {
  const [row] = await sql<{ id: string; level: number | null; undone: boolean }[]>`
    select e.id, e.level, exists (select 1 from matching.recommendation_event u where u.undoes = e.id) as undone
    from matching.recommendation_event e where e.recruiter_id = ${recruiterId} and e.kind = 'alert_level' order by e.id desc limit 1`;
  return row ? { id: Number(row.id), level: row.level, undone: row.undone } : null;
}

/**
 * The alerts set and not removed, oldest first: the `alert` rows, and the older `alert_level` row when it is the latest, not undone and has
 * a level. That one is alert 1, with the choices (the latest `choices` row, else the pin rows) and weights that were live when it was stored.
 */
export async function storedAlerts(recruiterId: string): Promise<StoredAlert[]> {
  const rows = await sql<{ id: string; level: number; alert_no: number; choices: unknown; weights: unknown }[]>`
    select e.id, e.level, e.alert_no, e.choices, e.weights from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'alert'
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)
    order by e.id`;
  const out: StoredAlert[] = [];
  const legacy = await latestLegacy(recruiterId);
  if (legacy && !legacy.undone && legacy.level !== null) {
    out.push({ id: legacy.id, no: 1, level: legacy.level, choices: await choicesBefore(recruiterId, legacy.id), weights: await weightsBefore(recruiterId, legacy.id) });
  }
  for (const r of rows) {
    const w = parseWeights(r.weights);
    out.push({ id: Number(r.id), no: r.alert_no, level: r.level, choices: readChoices(r.choices), weights: w && !isDefault(w) ? w : null });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** The number a new alert gets: the highest ever for the recruiter plus one. An older alert_level row with a level counts as number 1. */
export async function nextAlertNo(tx: typeof sql, recruiterId: string): Promise<number> {
  const [{ top }] = await tx<{ top: number }[]>`select coalesce(max(alert_no), 0) as top from matching.recommendation_event where recruiter_id = ${recruiterId} and kind = 'alert'`;
  const [leg] = await tx<{ level: number | null }[]>`
    select level from matching.recommendation_event where recruiter_id = ${recruiterId} and kind = 'alert_level' order by id desc limit 1`;
  return Math.max(top, leg && leg.level !== null ? 1 : 0) + 1;
}

/** The older alert_level row that may be replaced: it must still be the latest one, not undone, with a level. */
export async function replaceableLegacy(tx: typeof sql, recruiterId: string, id: number): Promise<boolean> {
  const [r] = await tx<{ id: string; level: number | null; undone: boolean }[]>`
    select e.id, e.level, exists (select 1 from matching.recommendation_event u where u.undoes = e.id) as undone
    from matching.recommendation_event e where e.recruiter_id = ${recruiterId} and e.kind = 'alert_level' order by e.id desc limit 1`;
  return !!r && Number(r.id) === id && !r.undone && r.level !== null;
}
