// Offline test: do Squad's AI matches (AI_WORKFLOW rows) help rank roles for a recruiter?
// Rules and results: docs/decisions/0305-matcher-signal.md. Writes nothing to the database.
//   npx tsx scripts/matcher-tests.ts [--json out.json]

import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { sql } from '../src/matching/db';
import { loadRoleVectors } from '../src/matching/embeddings/store';
import { bootstrapMean } from '../src/matching/eval/bootstrap';
import { loadHoldout, type Holdout } from '../src/matching/eval/holdout';
import { evaluate, seededHash, type EvalRow } from '../src/matching/eval/run';
import { createContext } from '../src/matching/features/compute';
import { loadHistory } from '../src/matching/features/history';
import { loadRoleData } from '../src/matching/features/roles';
import { FEATURES, FEATURE_GROUP, type FeatureContext } from '../src/matching/features/types';
import { centreOnList } from '../src/matching/model/hybrid';
import { fitLogistic, logit, type LogisticModel } from '../src/matching/model/logistic';
import { buildSemanticIndex } from '../src/matching/semantic';
import type { Ranker } from '../src/matching/types';

type Window = [Date, Date];
type Signal = (recruiterId: string, roleId: string, asOf: Date) => number[];
interface Spec {
  name: string;
  columns: string[];
  signal?: Signal;
}

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const OCT: Window = [d('2025-10-01'), d('2025-11-01')];
const NOV: Window = [d('2025-11-01'), d('2025-12-01')];
const DEC: Window = [d('2025-12-01'), d('2026-01-01')];
const JAN_MAR: Window = [d('2026-01-01'), d('2026-03-10')];
const FEB_A: Window = [d('2026-02-01'), d('2026-02-15')];
const FEB_B: Window = [d('2026-02-15'), d('2026-03-10')];
const SHUFFLES = 10;
const BASE = FEATURES.filter((f) => FEATURE_GROUP[f] !== 'comp'); // the shipped feature set
const BASE_IDX = BASE.map((f) => FEATURES.indexOf(f));
const LINK = ['ai_linked', 'ai_count'];

async function loadMatches(): Promise<{ link: Signal; score: Signal }> {
  const rows = await sql<{ rid: string; role: string; cid: string; at: Date; scored: Date | null; score: number | null }[]>`
    select c."userId" as rid, a."roleId" as role, a."candidateId" as cid, a."createdAt" as at,
           a."evaluationTimestamp" as scored, a."summaryScoreNumeric" as score
    from "CandidateApplication" a
    join "Candidate" c on c.id = a."candidateId"
    join "User" u on u.id = c."userId" and u."userType" = 'RECRUITER'
    where a."applicationOrigin" = 'AI_WORKFLOW'`;
  const byPair = new Map<string, (typeof rows)[number][]>();
  for (const r of rows) {
    const k = `${r.rid}|${r.role}`;
    if (!byPair.has(k)) byPair.set(k, []);
    byPair.get(k)!.push(r);
  }
  const link: Signal = (rid, role, asOf) => {
    const n = new Set((byPair.get(`${rid}|${role}`) ?? []).filter((r) => r.at < asOf).map((r) => r.cid)).size;
    return [n ? 1 : 0, Math.log1p(n)];
  };
  const score: Signal = (rid, role, asOf) => {
    const s = (byPair.get(`${rid}|${role}`) ?? []).filter((r) => r.at < asOf && r.scored && r.scored < asOf && r.score !== null).map((r) => r.score! / 100);
    return [...link(rid, role, asOf), s.length ? Math.max(...s) : 0];
  };
  return { link, score };
}

/** Each recruiter gets the matches of the next recruiter in a seeded order, so nobody keeps their own. */
function shuffle(signal: Signal, n: number, recruiters: string[]): Signal {
  const order = recruiters.slice().sort((a, b) => seededHash(`shuffle-${n}`, a) - seededHash(`shuffle-${n}`, b));
  const next = new Map(order.map((r, i) => [r, order[(i + 1) % order.length]]));
  return (rid, role, asOf) => signal(next.get(rid)!, role, asOf);
}

async function main() {
  const [{ ro }] = await sql<{ ro: string }[]>`select current_setting('default_transaction_read_only') as ro`;
  console.log(`read-only connection: ${ro}`);
  const [rd, vectors, matches] = await Promise.all([loadRoleData(), loadRoleVectors(), loadMatches()]);

  const contexts = new Map<number, FeatureContext>();
  await Promise.all(
    [OCT, NOV, DEC, JAN_MAR, FEB_A, FEB_B].map(async ([asOf]) => {
      const hist = await loadHistory(asOf);
      contexts.set(asOf.getTime(), createContext(asOf, rd, hist, buildSemanticIndex(asOf, hist.rows, vectors, { center: true })));
    }),
  );
  const rowsFor = (s: Spec, rid: string, roleIds: string[], asOf: Date) =>
    centreOnList(
      contexts.get(asOf.getTime())!.featuresFor(rid, roleIds).map((r) => [...BASE_IDX.map((i) => r.x[i]), ...(s.signal ? s.signal(rid, r.roleId, asOf) : [])]),
    );
  const fitModel = (s: Spec, train: Holdout[]): LogisticModel => {
    const X: number[][] = [], y: number[] = [];
    for (const h of train)
      for (const [rid, rec] of h.recruiters)
        rowsFor(s, rid, rec.candidates, h.asOf).forEach((x, j) => {
          X.push(x);
          y.push(rec.any.has(rec.candidates[j]) ? 1 : 0);
        });
    return fitLogistic(X, y, { features: [...BASE, ...s.columns], l2: 1.0 });
  };
  const rankerOf = (s: Spec, m: LogisticModel): Ranker => ({
    name: s.name,
    async rank(rid, ctx) {
      const X = rowsFor(s, rid, ctx.candidateRoleIds, ctx.asOf);
      return ctx.candidateRoleIds.map((roleId, i) => ({ roleId, score: logit(m, X[i]), reasons: [] }));
    },
  });

  const report: Record<string, unknown> = {};
  const runs: [string, Window[], Window, 'link' | 'score'][] = [
    ['Test 1, December check', [OCT, NOV], DEC, 'link'],
    ['Test 1, January to March', [OCT, NOV, DEC], JAN_MAR, 'link'],
    ['Test 2, 15 February to 9 March', [FEB_A], FEB_B, 'score'],
  ];
  for (const [label, trainW, [asOf, end], kind] of runs) {
    const load = (w: Window, existingOnly: boolean) => loadHoldout({ asOf: w[0], end: w[1], existingOnly });
    const [train, tests] = await Promise.all([Promise.all(trainW.map((w) => load(w, true))), Promise.all([load([asOf, end], true), load([asOf, end], false)])]);
    const people = [...new Set([...train, ...tests].flatMap((h) => [...h.recruiters.keys()]))];
    const columns = kind === 'link' ? LINK : [...LINK, 'ai_best_score'];
    const signal = matches[kind];
    const specs: Spec[] = [
      { name: 'comparison', columns: [] },
      ...(kind === 'score' ? [{ name: 'link only added', columns: LINK, signal: matches.link }] : []),
      { name: 'with matches', columns, signal },
      ...Array.from({ length: SHUFFLES }, (_, n) => ({ name: `shuffled ${n}`, columns, signal: shuffle(signal, n, people) })),
    ];
    const models = specs.map((s) => fitModel(s, train));
    const alone: Ranker = {
      name: 'matches alone',
      async rank(rid, ctx) {
        return ctx.candidateRoleIds.map((roleId) => {
          const v = signal(rid, roleId, ctx.asOf);
          return { roleId, score: (v[2] ?? 0) * 100 + v[1], reasons: [] };
        });
      },
    };
    for (const h of tests) {
      const rows = await evaluate([...specs.map((s, i) => rankerOf(s, models[i])), alone], h);
      const title = `${label}, ${h.existingOnly ? 'existing' : 'all'} roles (${h.candidateRoleIds.length})`;
      report[title] = summarise(title, rows, h);
    }
    const m = models[specs.findIndex((s) => s.name === 'with matches')];
    const weights = Object.fromEntries(columns.map((c) => [c, +m.coef[m.features.indexOf(c)].toFixed(3)]));
    console.log(`${label}, weights of the added signals`, weights, '\n');
    report[`${label}, weights`] = weights;
  }
  const i = process.argv.indexOf('--json');
  if (i >= 0) writeFileSync(process.argv[i + 1], JSON.stringify(report, null, 1));
}

function summarise(title: string, rows: EvalRow[], h: Holdout) {
  const f = (x: number) => x.toFixed(3);
  const recs = [...h.recruiters.values()].filter((r) => r.strong.size);
  const chance = recs.reduce((s, r) => s + Math.min(1, 10 / r.candidates.length), 0) / recs.length;
  const by = new Map(rows.map((r) => [r.name, r]));
  const shuffles = rows.filter((r) => r.name.startsWith('shuffled'));
  const shuffled = shuffles.reduce((s, r) => s + r.recallStrong, 0) / shuffles.length;
  const out: Record<string, unknown> = { strongRecruiters: recs.length, strongPicks: recs.reduce((s, r) => s + r.strong.size, 0), chance, shuffled };
  console.log(`== ${title}. ${recs.length} recruiters, ${out.strongPicks} strong picks, chance ${f(chance)}`);
  for (const r of rows.filter((x) => !shuffles.includes(x))) {
    out[r.name] = { strong: r.recallStrong, any: r.recallAny };
    console.log(`  ${r.name.padEnd(18)} strong ${f(r.recallStrong)}  any ${f(r.recallAny)}`);
  }
  console.log(`  ${'shuffled, mean'.padEnd(18)} strong ${f(shuffled)}`);
  const own = by.get('with matches')!;
  for (const [name, others] of [['comparison', [by.get('comparison')!]], ['shuffled', shuffles]] as [string, EvalRow[]][]) {
    const maps = others.map((r) => new Map(r.perRecruiter.map((p) => [p.recruiterId, p.recallStrong])));
    const v = own.perRecruiter.filter((p) => p.recallStrong !== null).map((p) => p.recallStrong! - maps.reduce((s, m) => s + m.get(p.recruiterId)!, 0) / maps.length);
    const i = bootstrapMean(v);
    out[`with matches minus ${name}, strong`] = i;
    console.log(`  with matches minus ${name}: ${f(i.mean)} (${f(i.low)} to ${f(i.high)}); ${v.filter((x) => x > 1e-9).length} recruiters better, ${v.filter((x) => x < -1e-9).length} worse`);
  }
  return out;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
