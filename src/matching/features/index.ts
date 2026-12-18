import type { FeatureContext } from './types';
import { loadHistory } from './history';
import { loadRoleData } from './roles';
import { tfidfVectors } from './vectors';
import { createContext } from './compute';
import { buildSemanticIndex, loadSemanticIndex, type SemanticIndex } from '../semantic';

export { buildReasons } from './reasons';

export type VectorSource = 'shared-index' | 'tfidf';

export interface FeatureContextInfo extends FeatureContext {
  vectorSource: VectorSource;
}

const cache = new Map<string, Promise<FeatureContextInfo>>();
let warned = false;

/** One context per asOf: loads history, roles and the shared semantic index once; featuresFor is then pure in-memory. */
export function buildFeatureContext(asOf: Date): Promise<FeatureContextInfo> {
  const key = asOf.toISOString();
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const [rd, hist] = await Promise.all([loadRoleData(), loadHistory(asOf)]);
      let sx: SemanticIndex;
      let source: VectorSource = 'shared-index';
      try {
        sx = await loadSemanticIndex(asOf);
      } catch (e) {
        if (!warned) {
          warned = true;
          console.warn(`shared semantic index unavailable (${(e as Error).message}); falling back to TF-IDF`);
        }
        sx = buildSemanticIndex(asOf, hist.rows, tfidfVectors(rd.roles), { center: true });
        source = 'tfidf';
      }
      return { ...createContext(asOf, rd, hist, sx), vectorSource: source };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
