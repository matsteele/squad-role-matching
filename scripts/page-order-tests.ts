// Two checks on what past picks can and cannot show. Reads only; prints two tables.
//   npx tsx scripts/page-order-tests.ts
// Write-up: docs/decisions/0306-page-order.md
//
// 1. Weekly lists. Every Monday from 26 Jan to 2 Mar 2026, rank the roles each recruiter could pick and see how many of
//    that week's strong picks land in the top ten: newest first, popular in the last 14 days, and the hybrid.
// 2. Own profile or someone else's. Rank the same list once with the recruiter's own profile and once with each of 10
//    other recruiters' profiles. First-ever picks only: roles the recruiter touched before that week are left out.
//
// The hybrid uses the weights trained on activity before 1 Jan 2026. Intervals are a paired bootstrap over recruiters.

import { sql } from '../src/matching/db';
import { bootstrapMean } from '../src/matching/eval/bootstrap';
import { loadHoldout } from '../src/matching/eval/holdout';
import { recallAtK } from '../src/matching/eval/metrics';
import { seededHash } from '../src/matching/eval/run';
import { hybridRanker } from '../src/matching/model/ranker';

const DAY = 864e5;
const FIRST_WEEK = Date.parse('2026-01-26');
const END = Date.parse('2026-03-10');
const WEEKS = 6;
const K = 10;
const OTHERS = 10;

interface Event { recruiter: string; role: string; strong: boolean; imported: boolean; at: number }
type Scores = Map<string, Record<string, number>[]>; // recruiter -> one row per week

const key = (recruiter: string, role: string) => `${recruiter}|${role}`;

/** Highest first; ties broken by a fixed hash, never by input order. */
function orderBy(ids: string[], score: (id: string) => number): string[] {
  return [...ids].sort((a, b) => score(b) - score(a) || seededHash('x', a) - seededHash('x', b));
}

async function rankAs(recruiter: string, asOf: Date, ids: string[]): Promise<string[]> {
  const score = new Map((await hybridRanker.rank(recruiter, { asOf, candidateRoleIds: ids })).map((s) => [s.roleId, s.score]));
  return orderBy(ids, (id) => score.get(id) ?? -Infinity);
}

function add(scores: Scores, recruiter: string, row: Record<string, number>) {
  scores.set(recruiter, [...(scores.get(recruiter) ?? []), row]);
}

/** Average each recruiter over their weeks, then over recruiters; differences are paired by recruiter. */
function report(title: string, scores: Scores, base: string, picks: number) {
  const recruiters = [...scores.keys()].sort();
  const per = (name: string) => recruiters.map((r) => {
    const rows = scores.get(r)!;
    return rows.reduce((a, x) => a + x[name], 0) / rows.length;
  });
  const show = (xs: number[]) => {
    const b = bootstrapMean(xs);
    return `${b.mean.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)})`;
  };
  const baseline = per(base);
  console.log(`\n${title}: ${recruiters.length} recruiters, ${picks} picks. Recall@${K}, 95% interval.`);
  for (const name of Object.keys(scores.get(recruiters[0])![0])) {
    const xs = per(name);
    console.log(`  ${name.padEnd(22)} ${show(xs)}${name === base ? '' : `   ${base} minus this: ${show(xs.map((x, i) => baseline[i] - x))}`}`);
  }
}

async function main() {
  const events = (await sql<{ r: string; o: string; strong: boolean; imported: boolean; t: number }[]>`
    select recruiter_id as r, role_id as o, grade = 'strong' as strong, imported, extract(epoch from at)::float8 * 1000 as t
    from matching.interaction_event`).map((e): Event => ({ recruiter: e.r, role: e.o, strong: e.strong, imported: e.imported, at: e.t }));
  const created = new Map((await sql<{ id: string; t: number }[]>`
    select id, extract(epoch from "createdAt")::float8 * 1000 as t from "Role"`).map((r) => [r.id, r.t]));
  const [{ agree }] = await sql<{ agree: number }[]>`
    with r as (select "internalId" as i, "createdAt" as c from "Role" where "internalId" is not null and "createdAt"::date > '2025-09-22')
    select round(100.0 * avg((a.c <= b.c)::int), 1)::float8 as agree from r a join r b on a.i < b.i`;

  const firstTouch = new Map<string, number>();
  for (const e of events) {
    const k = key(e.recruiter, e.role);
    firstTouch.set(k, Math.min(firstTouch.get(k) ?? Infinity, e.at));
  }
  const active = [...new Set(events.filter((e) => e.strong && !e.imported && e.at >= FIRST_WEEK).map((e) => e.recruiter))].sort();

  const weekly: Scores = new Map();
  const profile: Scores = new Map();
  let weeklyPicks = 0;
  let firstPicks = 0;
  let olderPicks = 0; // weekly picks on roles outside that week's newest ten

  for (let w = 0; w < WEEKS; w++) {
    const t = FIRST_WEEK + w * 7 * DAY;
    const asOf = new Date(t);
    const holdout = await loadHoldout({ asOf, end: new Date(END), existingOnly: true });

    const newestTen = new Set(orderBy(holdout.candidateRoleIds, (id) => created.get(id)!).slice(0, 10));
    const popular = new Map<string, Set<string>>();
    for (const e of events) {
      if (e.imported || e.at >= t || e.at < t - 14 * DAY) continue;
      popular.set(e.role, (popular.get(e.role) ?? new Set()).add(e.recruiter));
    }
    const picks = new Map<string, Set<string>>();
    for (const e of events) {
      if (!e.strong || e.imported || e.at < t || e.at >= t + 7 * DAY) continue;
      if (!holdout.recruiters.get(e.recruiter)?.candidates.includes(e.role)) continue;
      picks.set(e.recruiter, (picks.get(e.recruiter) ?? new Set()).add(e.role));
    }

    for (const [recruiter, picked] of picks) {
      const list = holdout.recruiters.get(recruiter)!.candidates;
      weeklyPicks += picked.size;
      olderPicks += [...picked].filter((id) => !newestTen.has(id)).length;
      add(weekly, recruiter, {
        'newest first': recallAtK(orderBy(list, (id) => created.get(id)!), picked, K),
        'popular, last 14 days': recallAtK(orderBy(list, (id) => popular.get(id)?.size ?? 0), picked, K),
        hybrid: recallAtK(await rankAs(recruiter, asOf, list), picked, K),
      });

      const untouched = (id: string) => (firstTouch.get(key(recruiter, id)) ?? Infinity) >= t;
      const first = new Set([...picked].filter(untouched));
      if (!first.size) continue;
      firstPicks += first.size;
      const fresh = list.filter(untouched);
      const others = orderBy(active.filter((r) => r !== recruiter), (r) => -seededHash(`o${t}${recruiter}`, r)).slice(0, OTHERS);
      let sum = 0;
      for (const o of others) sum += recallAtK(await rankAs(o, asOf, fresh), first, K);
      add(profile, recruiter, {
        'own profile': recallAtK(await rankAs(recruiter, asOf, fresh), first, K),
        "others' profiles": sum / others.length,
      });
    }
  }

  console.log(`Role ID order matches creation order in ${agree}% of role pairs.`);
  report('1. Weekly lists', weekly, 'newest first', weeklyPicks);
  console.log(`  ${olderPicks} of the ${weeklyPicks} picks were outside the newest ten roles.`);
  report("2. Own profile or someone else's", profile, 'own profile', firstPicks);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
