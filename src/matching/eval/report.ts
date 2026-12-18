// Everything the demo's "How it performs" tab shows, from one eval run on the headline table.
// Holds ids only: names and titles are looked up in the database when the page is served.

import { buildFeatureContext } from '../features';
import { FEATURE_GROUP, FEATURES, type FeatureGroup, type FeatureName } from '../features/types';
import { centreOnList, MODEL_NAME, selectColumns } from '../model/hybrid';
import { contributions } from '../model/logistic';
import { loadLatestModel } from '../model/weights';
import { bootstrapMean, type Interval } from './bootstrap';
import type { Holdout } from './holdout';
import type { EvalRow } from './run';

const K = 10;
const SHOWN = ['hybrid', 'popularity', 'semantic', 'control-jd-length', 'random'];

type Label = 'strong' | 'any';

export interface EvalReport {
  setup: {
    asOf: string;
    /** Exclusive end of the test window. */
    end: string;
    /** Training cutoff of the model that was tested. Never after asOf. */
    modelCutoff: string;
    roles: number;
    recruitersStrong: number;
    recruitersAny: number;
    k: number;
  };
  rankers: { name: string; strong: Interval; any: Interval }[];
  /** Hybrid minus the other ranker, paired by recruiter. */
  differences: (Interval & { versus: string; label: Label; recruiters: number })[];
  weights: {
    group: FeatureGroup;
    /** Share of the total spread in scores this group causes across the tested lists (sums to 1). */
    share: number;
    features: { name: string; coef: number }[];
  }[];
  recruiters: {
    recruiterId: string;
    candidates: number;
    hits: number;
    recallAny: number;
    top: string[];
    /** Roles the recruiter went on to pick, with the hybrid's rank for each. */
    picks: { roleId: string; strong: boolean; rank: number }[];
  }[];
  /** Chosen by rule: the most picks in the top 10, and the most picks with none in it. */
  examples: { good: string; bad: string };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const recall = (r: EvalRow['perRecruiter'][number], l: Label) => (l === 'strong' ? r.recallStrong : r.recallAny);

export async function buildReport(h: Holdout, rows: EvalRow[]): Promise<EvalReport> {
  const byName = new Map(rows.map((r) => [r.name, r]));
  const shown = SHOWN.map((n) => {
    const r = byName.get(n);
    if (!r) throw new Error(`ranker '${n}' is missing from the eval`);
    return r;
  });
  const hybrid = shown[0];
  const values = (r: EvalRow, l: Label) => r.perRecruiter.map((x) => recall(x, l)).filter((v): v is number => v !== null);

  const differences: EvalReport['differences'] = [];
  for (const other of shown.slice(1)) {
    const theirs = new Map(other.perRecruiter.map((x) => [x.recruiterId, x]));
    for (const label of ['strong', 'any'] as const) {
      const d: number[] = [];
      for (const mine of hybrid.perRecruiter) {
        const a = recall(mine, label);
        const b = recall(theirs.get(mine.recruiterId)!, label);
        if (a !== null && b !== null) d.push(a - b);
      }
      differences.push({ versus: other.name, label, recruiters: d.length, ...bootstrapMean(d) });
    }
  }

  const stored = await loadLatestModel(MODEL_NAME, h.asOf);
  if (!stored) throw new Error('no holdout model; run npm run train');
  if (stored.trainCutoff > h.asOf) throw new Error('the tested model was trained past asOf');

  const recruiters = hybrid.perRecruiter.map((r) => {
    const rec = h.recruiters.get(r.recruiterId)!;
    const picks = [...rec.any]
      .map((roleId) => ({ roleId, strong: rec.strong.has(roleId), rank: r.ranked.indexOf(roleId) + 1 }))
      .sort((a, b) => a.rank - b.rank);
    return {
      recruiterId: r.recruiterId,
      candidates: r.ranked.length,
      hits: picks.filter((p) => p.rank <= K).length,
      recallAny: r.recallAny ?? 0,
      top: r.ranked.slice(0, K),
      picks,
    };
  });
  const id = (a: { recruiterId: string }, b: { recruiterId: string }) => a.recruiterId.localeCompare(b.recruiterId);
  const good = [...recruiters].sort((a, b) => b.hits - a.hits || b.recallAny - a.recallAny || id(a, b))[0];
  const bad = recruiters.filter((r) => r.hits === 0).sort((a, b) => b.picks.length - a.picks.length || id(a, b))[0];

  return {
    setup: {
      asOf: iso(h.asOf),
      end: iso(h.end),
      modelCutoff: iso(stored.trainCutoff),
      roles: h.candidateRoleIds.length,
      recruitersStrong: hybrid.nStrong,
      recruitersAny: hybrid.nAny,
      k: K,
    },
    rankers: shown.map((r) => ({
      name: r.name,
      strong: bootstrapMean(values(r, 'strong')),
      any: bootstrapMean(values(r, 'any')),
    })),
    differences,
    weights: await groupWeights(h, hybrid, stored.model),
    recruiters,
    examples: { good: good.recruiterId, bad: bad.recruiterId },
  };
}

/** How much each feature group moves scores: the standard deviation of its contribution across the tested lists. */
async function groupWeights(
  h: Holdout,
  hybrid: EvalRow,
  model: NonNullable<Awaited<ReturnType<typeof loadLatestModel>>>['model'],
): Promise<EvalReport['weights']> {
  const ctx = await buildFeatureContext(h.asOf);
  const groupOf = (f: string) => FEATURE_GROUP[f as FeatureName];
  const groups = [...new Set(model.features.map(groupOf))];
  const samples = new Map<FeatureGroup, number[]>(groups.map((g) => [g, []]));
  for (const { recruiterId } of hybrid.perRecruiter) {
    const list = h.recruiters.get(recruiterId)!.candidates;
    for (const x of centreOnList(ctx.featuresFor(recruiterId, list).map((p) => p.x))) {
      const c = contributions(model, selectColumns(model, x));
      for (const g of groups) samples.get(g)!.push(c.reduce((s, v, i) => (groupOf(model.features[i]) === g ? s + v : s), 0));
    }
  }
  const spread = (xs: number[]) => {
    const m = xs.reduce((a, x) => a + x, 0) / xs.length;
    return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
  };
  const sds = groups.map((g) => ({ g, sd: spread(samples.get(g)!) }));
  const total = sds.reduce((a, x) => a + x.sd, 0);
  return sds
    .map(({ g, sd }) => ({
      group: g,
      share: sd / total,
      features: FEATURES.filter((f) => groupOf(f) === g && model.features.includes(f)).map((f) => ({
        name: f,
        coef: model.coef[model.features.indexOf(f)],
      })),
    }))
    .sort((a, b) => b.share - a.share);
}
