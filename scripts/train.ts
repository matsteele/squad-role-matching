// Train the hybrid ranker (career.41.3.3).
//   npm run train                       fit the holdout model (cutoff 2026-01-01) and the full-data model, save both
//   npm run train -- --ablation [--out f.md]   retrain on feature subsets, evaluate each on the holdout
//   npm run train -- --validate          train on Oct-Nov 2025, test on Dec 2025 (no holdout)
//
// Training snapshots use the eval harness's own holdout builder, so candidate pools and labels are built
// exactly as at test time: per recruiter, roles live in [asOf, end) minus roles they submitted to before asOf;
// positives are the roles they went on to work (strong or weak) in the window.

import { writeFileSync } from 'node:fs';
import { sql } from '../src/matching/db';
import { discoverRankers } from '../src/matching/eval/discover';
import { loadHoldout, type Holdout } from '../src/matching/eval/holdout';
import { evaluate, type EvalRow } from '../src/matching/eval/run';
import { renderTable } from '../src/matching/eval/table';
import { buildFeatureContext } from '../src/matching/features';
import { FEATURES, FEATURE_GROUP, type FeatureGroup } from '../src/matching/features/types';
import { centreOnList, createHybridRanker, MODEL_NAME } from '../src/matching/model/hybrid';
import { fitLogistic, type LogisticModel } from '../src/matching/model/logistic';
import { saveModel } from '../src/matching/model/weights';
import type { Ranker } from '../src/matching/types';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const HOLDOUT_CUTOFF = d('2026-01-01');
const FULL_CUTOFF = d('2026-03-10');
const HOLDOUT_SNAPSHOTS: [Date, Date][] = [
  [d('2025-10-01'), d('2025-11-01')],
  [d('2025-11-01'), d('2025-12-01')],
  [d('2025-12-01'), d('2026-01-01')],
];
const FULL_SNAPSHOTS: [Date, Date][] = [
  ...HOLDOUT_SNAPSHOTS,
  [d('2026-01-01'), d('2026-02-01')],
  [d('2026-02-01'), d('2026-03-10')],
];
const L2 = 1.0;

interface Dataset {
  X: number[][];
  y: number[];
  snapshots: { asOf: string; recruiters: number; rows: number; positives: number }[];
}

async function buildDataset(snaps: [Date, Date][]): Promise<Dataset> {
  const X: number[][] = [];
  const y: number[] = [];
  const snapshots: Dataset['snapshots'] = [];
  for (const [asOf, end] of snaps) {
    const h = await loadHoldout({ asOf, end, existingOnly: true });
    const f = await buildFeatureContext(asOf);
    let rows = 0, pos = 0, recs = 0;
    for (const [rid, rec] of h.recruiters) {
      if (rec.any.size === 0) continue;
      recs++;
      const feats = f.featuresFor(rid, rec.candidates);
      const centred = centreOnList(feats.map((r) => r.x));
      for (const [j, r] of feats.entries()) {
        const label = rec.any.has(r.roleId) ? 1 : 0;
        X.push(centred[j]);
        y.push(label);
        rows++;
        pos += label;
      }
    }
    snapshots.push({ asOf: asOf.toISOString().slice(0, 10), recruiters: recs, rows, positives: pos });
  }
  return { X, y, snapshots };
}

function fitOn(ds: Dataset, features: readonly string[]): LogisticModel {
  const idx = features.map((f) => FEATURES.indexOf(f as (typeof FEATURES)[number]));
  const X = ds.X.map((row) => idx.map((i) => row[i]));
  return fitLogistic(X, ds.y, { features: [...features], l2: L2 });
}

function describe(m: LogisticModel): string {
  return m.features
    .map((f, i) => `  ${f.padEnd(16)} ${m.coef[i] >= 0 ? '+' : ''}${m.coef[i].toFixed(3)}`)
    .join('\n') + `\n  ${'intercept'.padEnd(16)} ${m.intercept.toFixed(3)}`;
}

const withoutGroups = (...gs: FeatureGroup[]) => FEATURES.filter((f) => !gs.includes(FEATURE_GROUP[f]));
const onlyGroups = (...gs: FeatureGroup[]) => FEATURES.filter((f) => gs.includes(FEATURE_GROUP[f]));

// Shipped feature set: everything except comp. Dropped on the December validation (train Oct-Nov, test Dec 2025:
// R@10 any on existing roles 0.478 without comp vs 0.383 with it), not on the holdout, and because comp_missing
// may track role age and current status (plan review). See docs/decisions/0303.
const SHIPPED = withoutGroups('comp');

function evalSummary(rows: EvalRow[]) {
  return rows.map((r) => ({ name: r.name, recallAny: r.recallAny, ndcgAny: r.ndcgAny, recallStrong: r.recallStrong, ndcgStrong: r.ndcgStrong }));
}

async function train() {
  const ds = await buildDataset(HOLDOUT_SNAPSHOTS);
  console.log('training snapshots', ds.snapshots);
  const model = fitOn(ds, SHIPPED);
  console.log(`holdout model (cutoff ${HOLDOUT_CUTOFF.toISOString().slice(0, 10)})\n${describe(model)}`);

  const h = await loadHoldout();
  const rows = await evaluate([createHybridRanker({ model })], h);
  console.log(renderTable('Hybrid on the holdout', h, rows));
  await saveModel(MODEL_NAME, HOLDOUT_CUTOFF, model, { snapshots: ds.snapshots, holdout: evalSummary(rows) });

  // Full-data model for the demo (ranks today's open roles). Saved after the holdout model.
  const full = await buildDataset(FULL_SNAPSHOTS);
  const fullModel = fitOn(full, SHIPPED);
  console.log(`full model (cutoff ${FULL_CUTOFF.toISOString().slice(0, 10)})\n${describe(fullModel)}`);
  await saveModel(MODEL_NAME, FULL_CUTOFF, fullModel, { snapshots: full.snapshots });
}

async function ablation(out?: string) {
  const ds = await buildDataset(HOLDOUT_SNAPSHOTS);
  const variants: [string, readonly string[]][] = [
    ['hybrid: full', SHIPPED],
    ['plus comp', FEATURES],
    ['minus semantic', withoutGroups('semantic')],
    ['minus track record', withoutGroups('track_record')],
    ['minus preferences', withoutGroups('preferences')],
    ['minus skills + company', withoutGroups('skills', 'company')],
    ['minus popularity', withoutGroups('popularity')],
    ['minus saved_before', FEATURES.filter((f) => f !== 'saved_before')],
    ['semantic features only', onlyGroups('semantic')],
  ];
  const models = new Map<string, LogisticModel>();
  const rankers: Ranker[] = [];
  for (const [name, feats] of variants) {
    const m = fitOn(ds, feats);
    models.set(name, m);
    rankers.push(createHybridRanker({ name, model: m }));
  }
  const full = models.get('hybrid: full')!;
  rankers.push(createHybridRanker({ name: 'hybrid: full, beta 0.5', model: full, beta: 0.5 }));
  rankers.push(createHybridRanker({ name: 'hybrid: full, beta 1', model: full, beta: 1 }));

  // Other threads' rankers (baselines, semantic-only) for reference, if merged.
  const { rankers: others, leaky } = await discoverRankers();
  const refs = others.filter((r) => !r.name.startsWith('hybrid'));

  const sections: string[] = [];
  for (const existingOnly of [false, true]) {
    const h: Holdout = await loadHoldout({ existingOnly });
    const rows = await evaluate([...rankers, ...refs], h, 10, leaky);
    const title = existingOnly ? 'Ablation: roles that existed at asOf' : 'Ablation: all roles live in the window';
    sections.push(renderTable(title, h, rows));
  }
  const coefs = `Full model coefficients (standardized features, L2 ${L2})\n${describe(full)}`;
  const text = [`Training snapshots: ${JSON.stringify(ds.snapshots)}`, ...sections, coefs].join('\n\n');
  console.log(text);
  if (out) writeFileSync(out, '```\n' + text + '\n```\n');
}

// Validation without the holdout: train on Oct and Nov 2025, test on December 2025.
// Used to confirm design choices (list centring, comp) were not tuned on the holdout.
async function validate() {
  const ds = await buildDataset(HOLDOUT_SNAPSHOTS.slice(0, 2));
  const variants: [string, readonly string[]][] = [
    ['hybrid: full', SHIPPED],
    ['plus comp', FEATURES],
    ['minus semantic', withoutGroups('semantic')],
  ];
  const rankers: Ranker[] = variants.map(([name, feats]) => createHybridRanker({ name, model: fitOn(ds, feats) }));
  const { rankers: others } = await discoverRankers(['popularity', 'random']);
  for (const existingOnly of [false, true]) {
    const h = await loadHoldout({ asOf: d('2025-12-01'), end: d('2026-01-01'), existingOnly });
    const rows = await evaluate([...rankers, ...others], h);
    console.log(renderTable(`Validation (train Oct-Nov, test Dec 2025)${existingOnly ? ': existing roles' : ''}`, h, rows) + '\n');
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--validate')) {
    await validate();
  } else if (args.includes('--ablation')) {
    const i = args.indexOf('--out');
    await ablation(i >= 0 ? args[i + 1] : undefined);
  } else {
    await train();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
