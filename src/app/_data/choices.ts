import { sql } from '@/matching/db';
import { AS_OF } from './config';
import { canonicalPin, pinOptions, roles } from './pins';
import { pinsFor } from './feedback';
import { candidateRoleIds, openRoleIds } from './roles';
import type { ChoiceOptionsResponse, PinOption } from './types';
import { CHOICE_KEYS, fromPins, noChoices, parseChoices, type Choice, type ChoiceKey, type ChoiceSet, type Choices } from '@/matching/choices';
import { payOf } from '@/matching/pay';
import type { ChoiceFacts } from '@/matching/verdicts';

const DAY = 86_400_000;
/** A skill is offered only when at least this many of the recruiter's open candidate roles list it. */
const MIN_SKILL_ROLES = 2;

// Equity reads only the pay text (Role.comp): a role that offers equity but does not say so there counts as not offering it.
const EQUITY = /\b(equity|tokens?|stock|rsus?|shares|ownership)\b/i;

interface PayRow { id: string; comp: string | null; maxComp: string | null; addedAt: string }

// Open roles do not change within a process (a static snapshot), so their facts are built once.
let factsCache: Promise<Map<string, ChoiceFacts>> | undefined;
function allFacts(): Promise<Map<string, ChoiceFacts>> {
  return (factsCache ??= (async () => {
    const [rd, ids] = await Promise.all([roles(), openRoleIds()]);
    const rows = ids.length
      ? await sql<PayRow[]>`
          select r.id, r.comp, r."maxCompensation" as "maxComp", to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "addedAt"
          from "Role" r where r.id in ${sql(ids)}`
      : [];
    const out = new Map<string, ChoiceFacts>();
    for (const r of rows) {
      const info = rd.roles.get(r.id);
      if (!info) continue;
      const comp = r.comp?.trim() || null;
      out.set(r.id, { info, skills: [...info.skillNames.values()].filter(Boolean), pay: payOf(comp, r.maxComp), equity: comp ? EQUITY.test(comp) : null, addedAt: r.addedAt });
    }
    return out;
  })().catch((e) => { factsCache = undefined; throw e; }));
}

/** Facts for the roles named (open roles only; others are left out). */
export async function factsFor(roleIds: string[]): Promise<Map<string, ChoiceFacts>> {
  const all = await allFacts();
  const out = new Map<string, ChoiceFacts>();
  for (const id of roleIds) { const f = all.get(id); if (f) out.set(id, f); }
  return out;
}

/**
 * The recruiter's choices: the latest `choices` row (a stored null means none). Only when no `choices` row was ever stored are
 * the live pin rows read, as Prefer. Null when nothing is chosen.
 */
export async function choicesFor(recruiterId: string): Promise<Choices | null> {
  const rows = await sql<{ choices: unknown }[]>`
    select e.choices from matching.recommendation_event e
    where e.recruiter_id = ${recruiterId} and e.kind = 'choices'
    order by e.id desc limit 1`;
  const c = rows.length ? parseChoices(rows[0].choices) : fromPins(await pinsFor(recruiterId));
  return noChoices(c) ? null : c;
}

/** Canonical form of the choices for this recruiter, or null when any value means nothing (the route answers 400). */
export async function canonicalChoices(recruiterId: string, choices: Choices): Promise<Choices | null> {
  let skillNames: Map<string, string> | undefined;
  const one = async (k: ChoiceKey, c: Choice): Promise<Choice | null> => {
    if (k === 'location' || k === 'setup' || k === 'function') {
      const values: string[] = [];
      for (const v of c.values ?? []) {
        const cv = await canonicalPin(recruiterId, k, v);
        if (!cv) return null;
        if (!values.includes(cv)) values.push(cv);
      }
      return { ...c, values };
    }
    if (k === 'skills') {
      if (!skillNames) {
        skillNames = new Map();
        for (const f of (await allFacts()).values()) for (const s of f.skills) if (!skillNames.has(s.toLowerCase())) skillNames.set(s.toLowerCase(), s);
      }
      const values: string[] = [];
      for (const v of c.values ?? []) {
        const cv = skillNames.get(v.trim().toLowerCase());
        if (!cv) return null;
        if (!values.includes(cv)) values.push(cv);
      }
      return { ...c, values };
    }
    return c;
  };
  const out: Choices = {};
  for (const layer of ['prefer', 'only'] as const) {
    const set = choices[layer];
    if (!set) continue;
    const next: ChoiceSet = {};
    for (const k of CHOICE_KEYS) {
      const c = set[k];
      if (!c) continue;
      const cc = await one(k, c);
      if (!cc) return null;
      next[k] = cc;
    }
    out[layer] = next;
  }
  return out;
}

/** Skill names on roles the recruiter worked or submitted to before the as-of date. */
async function statedSkills(recruiterId: string): Promise<Set<string>> {
  const [rd, rows] = await Promise.all([
    roles(),
    sql<{ id: string }[]>`
      select distinct ca."roleId" as id from "CandidateApplication" ca
      join "Candidate" c on c.id = ca."candidateId"
      where c."userId" = ${recruiterId} and ca."applicationOrigin" is distinct from 'AI_WORKFLOW'
        and ca."createdAt" < ${AS_OF.toISOString()}::timestamp`,
  ]);
  const out = new Set<string>();
  for (const r of rows) for (const n of rd.roles.get(r.id)?.skillNames.values() ?? []) if (n) out.add(n.toLowerCase());
  return out;
}

/** What the dropdowns offer: values per list with match counts, how many roles list nothing for each consideration, the pay range. Null for an unknown recruiter. */
export async function choiceOptions(recruiterId: string): Promise<ChoiceOptionsResponse | null> {
  const base = await pinOptions(recruiterId);
  if (!base) return null;
  const [ids, facts, stated] = await Promise.all([candidateRoleIds(recruiterId, AS_OF), allFacts(), statedSkills(recruiterId)]);
  const cands = ids.map((id) => facts.get(id)).filter((f): f is ChoiceFacts => !!f);

  const counts = new Map<string, { name: string; n: number }>();
  for (const f of cands) {
    for (const s of new Set(f.skills.map((x) => x.toLowerCase()))) {
      const e = counts.get(s) ?? { name: f.skills.find((x) => x.toLowerCase() === s)!, n: 0 };
      e.n++;
      counts.set(s, e);
    }
  }
  const skills: PinOption[] = [...counts.entries()]
    .filter(([, e]) => e.n >= MIN_SKILL_ROLES)
    .map(([key, e]) => ({ value: e.name, count: e.n, stated: stated.has(key) }))
    .sort((a, b) => Number(b.stated) - Number(a.stated) || b.count - a.count || a.value.localeCompare(b.value));

  const missing: Record<ChoiceKey, number> = { location: 0, setup: 0, function: 0, skills: 0, pay: 0, equity: 0, newer: 0 };
  let equity = 0;
  const newer = { 7: 0, 14: 0, 30: 0 };
  const pays: number[] = [];
  for (const f of cands) {
    const i = f.info;
    if (!i.requiredLocation && !i.countries.size && !i.continents.size && !i.remote) missing.location++;
    if (!i.setups.size) missing.setup++;
    if (!f.skills.length) missing.skills++;
    if (f.pay === null) missing.pay++; else pays.push(f.pay);
    if (f.equity === null) missing.equity++; else if (f.equity) equity++;
    for (const d of [7, 14, 30] as const) if (Date.parse(f.addedAt) >= AS_OF.getTime() - d * DAY) newer[d]++;
  }
  return {
    recruiterId,
    candidates: base.candidates,
    groups: { ...base.groups, skills },
    missing,
    pay: pays.length ? { min: Math.min(...pays), max: Math.max(...pays) } : null,
    equity,
    newer,
  };
}
