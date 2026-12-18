import type { FeatureContext } from './types';
import { loadHistory } from './history';
import { loadRoleData } from './roles';
import { buildSimilarity, type VectorSource } from './vectors';
import { createContext } from './compute';

export { buildReasons } from './reasons';
export type { VectorSource };

export interface FeatureContextInfo extends FeatureContext {
  vectorSource: VectorSource;
}

const cache = new Map<string, Promise<FeatureContextInfo>>();

/** One context per asOf: loads history, roles and vectors once; featuresFor is then pure in-memory. */
export function buildFeatureContext(asOf: Date): Promise<FeatureContextInfo> {
  const key = asOf.toISOString();
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const [rd, hist] = await Promise.all([loadRoleData(), loadHistory(asOf)]);
      const vs = await buildSimilarity(rd.roles);
      return { ...createContext(asOf, rd, hist, vs), vectorSource: vs.source };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
