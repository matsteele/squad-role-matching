// Hybrid ranker: logistic model over interpretable features (career.41.3.3).
// Score = log P(interest) + beta * ln(expected reach-client rate on similar roles).
// beta = 0 ranks by interest alone; the recruiter's own rate is a constant per list, so it drops out.

import { buildFeatureContext, buildReasons } from '../features';
import { FEATURES, FEATURE_GROUP, type FeatureGroup, type FeatureName } from '../features/types';
import type { Ranker, ScoredRole } from '../types';
import { contributions, logit, type LogisticModel } from './logistic';
import { loadLatestModel } from './weights';

export const MODEL_NAME = 'hybrid';

export interface HybridOptions {
  /** Ranker name in the eval table. */
  name?: string;
  /** Row name in matching.model_weights. */
  modelName?: string;
  /** Use this model instead of loading one (training and ablation). */
  model?: LogisticModel;
  /** Weight on expected performance. */
  beta?: number;
}

const COL = new Map<string, number>(FEATURES.map((f, i) => [f, i]));
const TRACK = COL.get('track_similar')!;

/** Pick the model's columns out of a full FEATURES-order vector. */
export function selectColumns(model: LogisticModel, x: number[]): number[] {
  return model.features.map((f) => x[COL.get(f)!]);
}

export function createHybridRanker(opts: HybridOptions = {}): Ranker {
  const modelName = opts.modelName ?? MODEL_NAME;
  const beta = opts.beta ?? 0;
  const models = new Map<string, Promise<LogisticModel>>();

  function modelFor(asOf: Date): Promise<LogisticModel> {
    if (opts.model) return Promise.resolve(opts.model);
    const key = asOf.toISOString();
    let p = models.get(key);
    if (!p) {
      p = loadLatestModel(modelName, asOf).then((r) => {
        if (!r) throw new Error(`no '${modelName}' weights trained with cutoff <= ${key}; run npm run train`);
        return r.model;
      });
      p.catch(() => models.delete(key));
      models.set(key, p);
    }
    return p;
  }

  return {
    name: opts.name ?? (beta ? `hybrid (beta ${beta})` : 'hybrid'),
    async rank(recruiterId, ctx) {
      const [model, fctx] = await Promise.all([modelFor(ctx.asOf), buildFeatureContext(ctx.asOf)]);
      const rows = fctx.featuresFor(recruiterId, ctx.candidateRoleIds);
      const out: ScoredRole[] = rows.map((r) => {
        const xs = selectColumns(model, r.x);
        const z = logit(model, xs);
        const logP = -Math.log1p(Math.exp(-z));
        const score = beta ? logP + beta * Math.log(Math.max(r.x[TRACK], 1e-4)) : z;
        const c = contributions(model, xs);
        const byGroup: Partial<Record<FeatureGroup, number>> = {};
        model.features.forEach((f, i) => {
          const g = FEATURE_GROUP[f as FeatureName];
          byGroup[g] = (byGroup[g] ?? 0) + c[i];
        });
        return { roleId: r.roleId, score, reasons: buildReasons(byGroup, r.evidence) };
      });
      return out.sort((a, b) => b.score - a.score);
    },
  };
}
