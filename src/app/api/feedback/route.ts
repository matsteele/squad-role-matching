import { NextResponse } from 'next/server';
import { sql } from '@/matching/db';
import { getRecruiter } from '@/app/_data/recruiters';
import type { ApiError } from '@/app/_data/types';
import { canonicalPin } from '@/app/_data/pins';
import { pinsFor } from '@/app/_data/feedback';
import { nextAlertNo, replaceableLegacy, storedAlerts } from '@/app/_data/alertStore';
import { CHOICE_KEYS, parseChoices, type Choices } from '@/matching/choices';
import { SORT_KEYS } from '@/components/recommended/sort';
import { isDefault, parseWeights, type SignalWeights } from '@/matching/signalWeights';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Append-only validation signals. alert_level rows are no longer written (they are still read: see storedAlerts). Only good_match, pin and weights are read for ranking (by /api/rank, passed to the hybrid ranker); the rest is stored.
const KINDS = ['shown', 'save', 'pass', 'fact', 'undo', 'good_match', 'pin', 'alert',
  'weights', 'cart', 'cart_order'] as const;
const PIN_GROUPS = ['location', 'setup', 'function'] as const;
const REASONS = ['wrong_kind', 'pay', 'client', 'crowded', 'no_candidates'] as const;
const GROUPS = ['semantic', 'skills', 'company', 'track_record', 'preferences', 'popularity', 'comp', 'saved'] as const;
const VERDICTS = ['right', 'not_right'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FeedbackEvent {
  id: number;
  at: string;
  listId: string;
  roleId: string | null;
  kind: (typeof KINDS)[number];
  position: number | null;
  reason: string | null;
  factGroup: string | null;
  verdict: string | null;
  /** alert only: the score the alert line sits at. */
  level: number | null;
  /** alert only: its number ("Alert 2"), what it asked for, and the signal weights it was set with (weights: null = the model's own). */
  alertNo?: number | null;
  choices?: Choices | null;
  /** Pin rows only. */
  pinGroup?: string | null;
  pinValue?: string | null;
  /** weights rows only: step per signal group; null = the model's own weights. */
  weights?: SignalWeights | null;
  /** cart_order only: the cart's roles in the recruiter's order. */
  roleIds?: string[] | null;
}

class Bad extends Error {}
const err = (error: string, status: number) => NextResponse.json<ApiError>({ error }, { status });

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], what: string): T => {
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) throw new Bad(`Invalid ${what}`);
  return v as T;
};
const str = (v: unknown, what: string) => {
  if (typeof v !== 'string' || !v || v.length > 100) throw new Bad(`Invalid ${what}`);
  return v;
};
const pos = (v: unknown) => {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 1000) throw new Bad('Invalid position');
  return v;
};

interface Row {
  listId: string; roleId: string | null; kind: (typeof KINDS)[number]; position: number | null; ranker: string | null;
  asOf: string | null; reason: string | null; factGroup: string | null; verdict: string | null; undoes: number | null; level: number | null;
  pinGroup: (typeof PIN_GROUPS)[number] | null; pinValue: string | null; roleIds: string[] | null;
  weights: SignalWeights | null; choices: Choices | null;
  sort: (typeof SORT_KEYS)[number] | null;
}

function parseOne(b: Record<string, unknown>, kind: (typeof KINDS)[number], listId: string): Row {
  const row: Row = { listId, roleId: null, kind, position: pos(b.position), ranker: null, asOf: null, reason: null, factGroup: null, verdict: null, undoes: null, level: null, pinGroup: null, pinValue: null, roleIds: null,
    weights: null, choices: null, sort: null };
  if (b.ranker !== undefined && b.ranker !== null) row.ranker = str(b.ranker, 'ranker');
  if (b.asOf !== undefined && b.asOf !== null) {
    if (typeof b.asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(b.asOf)) throw new Bad('Invalid asOf');
    row.asOf = b.asOf.slice(0, 10);
  }
  if (kind === 'shown' && b.sort !== undefined && b.sort !== null) row.sort = oneOf(b.sort, SORT_KEYS, 'sort');
  if (kind === 'alert') {
    if (typeof b.level !== 'number' || !Number.isFinite(b.level)) throw new Bad('Invalid level');
    row.level = b.level;
    if (b.choices !== null && b.choices !== undefined) {
      const c = parseChoices(b.choices);
      if (!c) throw new Bad('Invalid choices');
      row.choices = c;
    }
    if (b.replaces !== undefined && (typeof b.replaces !== 'number' || !Number.isInteger(b.replaces) || b.replaces < 1)) throw new Bad('Invalid replaces');
  }
  if (kind === 'weights' || kind === 'alert') {
    // null (or all normal) = back to the model's own weights.
    if (b.weights !== null && b.weights !== undefined) {
      const w = parseWeights(b.weights);
      if (!w) throw new Bad('Invalid weights');
      row.weights = isDefault(w) ? null : w;
    }
  }
  if (kind !== 'undo' && kind !== 'pin' && kind !== 'alert' && kind !== 'weights' && kind !== 'cart_order') row.roleId = str(b.roleId, 'roleId');
  if (kind === 'pin') {
    row.pinGroup = oneOf(b.pinGroup, PIN_GROUPS, 'pinGroup');
    row.pinValue = str(b.pinValue, 'pinValue');
  }
  if (kind === 'cart_order') {
    if (!Array.isArray(b.roleIds) || b.roleIds.length > 100) throw new Bad('Invalid roleIds');
    row.roleIds = [...new Set(b.roleIds.map((x) => str(x, 'roleIds')))];
  }
  if (kind === 'pass') row.reason = oneOf(b.reason, REASONS, 'reason');
  if (kind === 'fact') {
    row.factGroup = oneOf(b.factGroup, GROUPS, 'factGroup');
    row.verdict = oneOf(b.verdict, VERDICTS, 'verdict');
  }
  if (kind === 'undo') {
    if (typeof b.undoes !== 'number' || !Number.isInteger(b.undoes) || b.undoes < 1) throw new Bad('Invalid undoes');
    row.undoes = b.undoes;
  }
  return row;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err('Body must be JSON', 400);
  }
  try {
    if (!body || typeof body !== 'object') throw new Bad('Body must be an object');
    const b = body as Record<string, unknown>;
    const recruiterId = str(b.recruiterId, 'recruiterId');
    const kind = oneOf(b.kind, KINDS, 'kind');
    if (typeof b.listId !== 'string' || !UUID.test(b.listId)) throw new Bad('Invalid listId');
    const listId = b.listId;

    let rows: Row[];
    if (kind === 'shown') {
      if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 100) throw new Bad('shown needs items (1 to 100)');
      rows = b.items.map((it) => {
        if (!it || typeof it !== 'object') throw new Bad('Invalid item');
        const o = it as Record<string, unknown>;
        return parseOne({ ...o, ranker: o.ranker ?? b.ranker, asOf: o.asOf ?? b.asOf, sort: o.sort ?? b.sort }, 'shown', listId);
      });
    } else {
      rows = [parseOne(b, kind, listId)];
    }

    if (!(await getRecruiter(recruiterId))) return err(`Unknown recruiter: ${recruiterId}`, 404);
    const roleIds = [...new Set(rows.flatMap((r) => [r.roleId, ...(r.roleIds ?? [])]).filter((x): x is string => !!x))];
    if (roleIds.length) {
      const found = await sql<{ id: string }[]>`select id from "Role" where id in ${sql(roleIds)}`;
      const have = new Set(found.map((f) => f.id));
      const missing = roleIds.find((id) => !have.has(id));
      if (missing) throw new Bad(`Unknown role: ${missing}`);
    }
    let existingPin: number | null = null;
    if (kind === 'pin') {
      // The value must mean something for the group (a bad value is a 400); it is stored in its canonical form.
      const r = rows[0];
      const value = await canonicalPin(recruiterId, r.pinGroup!, r.pinValue!);
      if (!value) throw new Bad('Invalid pinValue');
      r.pinValue = value;
      // Pinning what is already pinned changes nothing: answer with the row that holds it.
      if ((await pinsFor(recruiterId)).some((p) => p.group === r.pinGroup && p.value === value)) {
        const [e] = await sql<{ id: string }[]>`
          select e.id from matching.recommendation_event e
          where e.recruiter_id = ${recruiterId} and e.kind = 'pin' and e.pin_group = ${r.pinGroup} and e.pin_value = ${value}
            and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)
          order by e.id desc limit 1`;
        existingPin = Number(e.id);
      }
    }
    // Adding what is already in the cart changes nothing: answer with the row that holds it.
    if (kind === 'cart') {
      const [e] = await sql<{ id: string }[]>`
        select e.id from matching.recommendation_event e
        where e.recruiter_id = ${recruiterId} and e.kind = 'cart' and e.role_id = ${rows[0].roleId}
          and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)
        order by e.id limit 1`;
      if (e) existingPin = Number(e.id);
    }
    if (existingPin !== null) return NextResponse.json({ id: existingPin });
    const undoes = rows[0].undoes;
    if (undoes !== null) {
      const t = await sql`select 1 from matching.recommendation_event where id = ${undoes} and recruiter_id = ${recruiterId} and kind <> 'undo' and kind <> 'shown'`;
      if (t.length === 0) throw new Bad('Nothing to undo');
    }

    if (kind === 'alert') {
      // The values of a list choice must mean something (a bad one is a 400); they are stored in their canonical form.
      const r = rows[0];
      if (r.choices) {
        const out: Choices = {};
        for (const k of CHOICE_KEYS) {
          const c = r.choices[k];
          if (!c) continue;
          if (k === 'location' || k === 'setup' || k === 'function') {
            const vals: string[] = [];
            for (const v of c.values ?? []) {
              const cv = await canonicalPin(recruiterId, k, v);
              if (!cv) throw new Bad('Invalid choices');
              if (!vals.includes(cv)) vals.push(cv);
            }
            out[k] = { ...c, values: vals };
          } else out[k] = c;
        }
        r.choices = Object.keys(out).length ? out : null;
      }
      const replaces = typeof b.replaces === 'number' ? b.replaces : null;
      // One transaction: the number, the undo row of the alert an edit replaces, and the new row. The lock keeps two saves from sharing a number.
      const done = await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext(${`alert:${recruiterId}`}))`;
        let no: number;
        if (replaces !== null) {
          const [old] = await tx<{ kind: string; alert_no: number | null }[]>`
            select e.kind, e.alert_no from matching.recommendation_event e
            where e.id = ${replaces} and e.recruiter_id = ${recruiterId} and e.kind in ('alert', 'alert_level')
              and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)`;
          if (!old || (old.kind === 'alert_level' && !(await replaceableLegacy(tx as never, recruiterId, replaces)))) throw new Bad('Nothing to replace');
          no = old.kind === 'alert' ? old.alert_no! : 1;
          await tx`insert into matching.recommendation_event (list_id, recruiter_id, kind, undoes) values (${r.listId}, ${recruiterId}, 'undo', ${replaces})`;
        } else no = await nextAlertNo(tx as never, recruiterId);
        const [{ id }] = await tx<{ id: string }[]>`
          insert into matching.recommendation_event (list_id, recruiter_id, kind, ranker, as_of, level, choices, weights, alert_no)
          values (${r.listId}, ${recruiterId}, 'alert', ${r.ranker}, ${r.asOf}, ${r.level}, ${r.choices ? tx.json(r.choices as never) : null}, ${r.weights ? tx.json(r.weights as never) : null}, ${no})
          returning id`;
        return { id: Number(id), alertNo: no };
      });
      return NextResponse.json(done);
    }

    const ids: number[] = [];
    await sql.begin(async (tx) => {
      for (const r of rows) {
        const [{ id }] = await tx<{ id: string }[]>`
          insert into matching.recommendation_event
            (list_id, recruiter_id, role_id, kind, position, ranker, as_of, reason, fact_group, verdict, undoes, level, pin_group, pin_value,
             weights, role_ids, sort)
          values (${r.listId}, ${recruiterId}, ${r.roleId}, ${r.kind}, ${r.position}, ${r.ranker}, ${r.asOf}, ${r.reason}, ${r.factGroup}, ${r.verdict}, ${r.undoes}, ${r.level}, ${r.pinGroup}, ${r.pinValue},
             ${r.weights ? sql.json(r.weights as never) : null}, ${r.roleIds}, ${r.sort})
          returning id`;
        ids.push(Number(id));
      }
    });
    return NextResponse.json(kind === 'shown' ? { id: ids[0], ids } : { id: ids[0] });
  } catch (e) {
    if (e instanceof Bad) return err(e.message, 400);
    throw e;
  }
}

/** Current signals for a recruiter: everything except impressions, undo rows, and the events an undo reversed. Alerts come from storedAlerts. Of weights and cart_order rows only the latest. */
export async function GET(req: Request) {
  const recruiterId = new URL(req.url).searchParams.get('recruiter');
  if (!recruiterId) return err('Missing query parameter: recruiter', 400);
  const rows = await sql<
    { id: string; at: Date; list_id: string; role_id: string | null; kind: FeedbackEvent['kind']; position: number | null; reason: string | null; fact_group: string | null; verdict: string | null; level: number | null; pin_group: string | null; pin_value: string | null;
      weights: SignalWeights | null; role_ids: string[] | null }[]
  >`
    select e.id, e.at, e.list_id, e.role_id, e.kind, e.position, e.reason, e.fact_group, e.verdict, e.level, e.pin_group, e.pin_value,
      e.weights, e.role_ids
    from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId}
      and e.kind not in ('shown', 'undo', 'alert', 'alert_level')
      and not exists (select 1 from matching.recommendation_event u where u.undoes = e.id)
      and (e.kind <> 'weights' or e.id = (select max(a.id) from matching.recommendation_event a where a.recruiter_id = e.recruiter_id and a.kind = 'weights'))
      and (e.kind <> 'cart_order' or e.id = (select max(a.id) from matching.recommendation_event a where a.recruiter_id = e.recruiter_id and a.kind = 'cart_order'))
    order by e.id`;
  const events: FeedbackEvent[] = rows.map((r) => ({
    id: Number(r.id), at: r.at.toISOString(), listId: r.list_id, roleId: r.role_id, kind: r.kind,
    position: r.position, reason: r.reason, factGroup: r.fact_group, verdict: r.verdict, level: r.level, pinGroup: r.pin_group, pinValue: r.pin_value, roleIds: r.role_ids,
    ...(r.kind === 'weights' ? { weights: r.weights } : {}),
  }));
  const alerts: FeedbackEvent[] = (await storedAlerts(recruiterId)).map((a) => ({
    id: a.id, at: '', listId: '', roleId: null, kind: 'alert', position: null, reason: null, factGroup: null, verdict: null,
    level: a.level, alertNo: a.no, choices: a.choices, weights: a.weights,
  }));
  return NextResponse.json({ events: [...events, ...alerts].sort((x, y) => x.id - y.id) });
}
