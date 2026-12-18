// Hybrid ranker: logistic model over interpretable features.
// Score = log P(interest) + beta * ln(expected reach-client rate on similar roles).
// beta = 0 ranks by interest alone; the recruiter's own rate is a constant per list, so it drops out.

import { buildFeatureContext, buildReasons } from '../features';
import { FEATURES, FEATURE_GROUP, type FeatureGroup, type FeatureName } from '../features/types';
import type { GroupSignal, Ranker, RoleSignals, ScoredRole } from '../types';
import { FACTOR, isDefault, type WeightGroup } from '../signalWeights';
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

/**
 * Centre every feature on the recruiter's own candidate list (x minus the list mean).
 * A pooled logistic fit on raw values learns differences between recruiters (how broad a history is),
 * which cannot change the order within one list; centring makes it learn which role a recruiter picks.
 * Training and ranking both call this, so the model sees the same transform.
 */
export function centreOnList(xs: number[][]): number[][] {
  if (!xs.length) return xs;
  const k = xs[0].length;
  const mean = new Array(k).fill(0);
  for (const x of xs) for (let i = 0; i < k; i++) mean[i] += x[i] / xs.length;
  return xs.map((x) => x.map((v, i) => v - mean[i]));
}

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
      const good = ctx.goodMatchRoleIds ?? [];
      const withGood = good.length && fctx.withGoodMatches ? fctx.withGoodMatches(recruiterId, good) : fctx;
      const pins = ctx.pins ?? [];
      const use = pins.length && withGood.withPins ? withGood.withPins(recruiterId, pins) : withGood;
      const pinStatus = pins.length && use.pinStatus ? use.pinStatus(recruiterId, ctx.candidateRoleIds, pins) : null;
      const sw = isDefault(ctx.signalWeights) ? null : ctx.signalWeights!;
      const rows = use.featuresFor(recruiterId, ctx.candidateRoleIds);
      const centred = centreOnList(rows.map((r) => r.x));
      const FACT_GROUPS: FeatureGroup[] = ['semantic', 'skills', 'company', 'track_record', 'preferences'];
      const groupsInModel = [...new Set([...model.features.map((f) => FEATURE_GROUP[f as FeatureName]), ...FACT_GROUPS])];
      const factOf = (r: (typeof rows)[number], g: FeatureGroup): number | null => {
        if (r.available?.[g] === false) return null;
        const col = (f: FeatureName) => r.x[FEATURES.indexOf(f)];
        switch (g) {
          case 'semantic': return col('sem_nearest');
          case 'skills': return col('skill_overlap');
          case 'company': return col('company_worked');
          case 'track_record': return col('track_similar');
          case 'preferences': return ((r.detail?.preferences?.matched as unknown[] | undefined) ?? []).length;
          default: return null;
        }
      };
      const byGroups: Partial<Record<FeatureGroup, number>>[] = [];
      const out: ScoredRole[] = rows.map((r, j) => {
        const xs = selectColumns(model, centred[j]);
        const z = logit(model, xs);
        const c = contributions(model, xs);
        const byGroup: Partial<Record<FeatureGroup, number>> = {};
        model.features.forEach((f, i) => {
          const g = FEATURE_GROUP[f as FeatureName];
          byGroup[g] = (byGroup[g] ?? 0) + c[i];
        });
        // The recruiter's own weights: each group's contribution times its factor; saved and comp are never adjusted.
        // The score is then the intercept plus the adjusted contributions. Without weights this block is skipped.
        let zz = z;
        if (sw) {
          for (const g of Object.keys(byGroup) as FeatureGroup[]) {
            const step = sw[g as WeightGroup];
            if (step) byGroup[g] = byGroup[g]! * FACTOR[step];
          }
          zz = model.intercept;
          for (const g of Object.keys(byGroup) as FeatureGroup[]) zz += byGroup[g]!;
        }
        const logP = -Math.log1p(Math.exp(-zz));
        const score = beta ? logP + beta * Math.log(Math.max(r.x[TRACK], 1e-4)) : zz;
        byGroups.push(byGroup);
        const st = pinStatus?.get(r.roleId);
        return {
          roleId: r.roleId, score, reasons: buildReasons(byGroup, r.evidence),
          ...(st ? { pins: { met: st.met, missed: st.missed, unknown: st.unknown }, meetsPins: st.meetsPins } : {}),
        };
      });
      // Signals: percentile of each group's contribution over the whole candidate list (before any limit).
      const n = rows.length;
      for (const g of groupsInModel) {
        const all = byGroups.map((b) => b[g] ?? 0);
        const sorted = [...all].sort((a, b) => a - b);
        const lowerCount = (v: number) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo; };
        const upperCount = (v: number) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= v) lo = m + 1; else hi = m; } return lo; };
        const vals = FACT_GROUPS.includes(g) ? rows.map((rr) => factOf(rr, g)).filter((x): x is number => x !== null) : [];
        rows.forEach((r, j) => {
          const v = all[j];
          const lower = lowerCount(v);
          const ties = upperCount(v) - lower - 1; // others tied with this role
          const percentile = n > 1 ? ((lower + ties / 2) / (n - 1)) * 100 : 50;
          const values: Record<string, number> = {};
          FEATURES.forEach((f, i) => { if (FEATURE_GROUP[f] === g) values[f] = r.x[i]; });
          let fact: GroupSignal['fact'];
          if (FACT_GROUPS.includes(g)) {
            const fv = factOf(r, g);
            if (fv === null) fact = { value: null, percentile: null };
            else {
              const lo = vals.filter((x) => x < fv).length;
              const ties = vals.filter((x) => x === fv).length - 1;
              fact = { value: fv, percentile: vals.length > 1 ? ((lo + ties / 2) / (vals.length - 1)) * 100 : 50 };
            }
          }
          const sig: GroupSignal = { contribution: v, percentile, available: r.available?.[g] ?? true, values };
          if (r.evidence[g]) sig.evidence = r.evidence[g];
          if (fact) sig.fact = fact;
          if (r.detail?.[g]) sig.detail = r.detail[g];
          (out[j].signals ??= {} as RoleSignals)[g] = sig;
        });
      }
      // Roles meeting every pinned group first, each part in model order. Nothing is hidden.
      return out.sort((a, b) => Number(b.meetsPins === true) - Number(a.meetsPins === true) || b.score - a.score);
    },
  };
}
