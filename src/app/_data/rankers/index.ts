import type { Ranker } from '@/matching/types';
import type { RankerInfo } from '../types';
import { popularityRanker, preferencesRanker } from '@/matching/baselines';
import { hybridRanker } from '@/matching/model/ranker';
import { semanticRanker } from '@/matching/semantic/ranker';

// Rankers are called only through this registry, by name. The first entry is the default.

interface Entry {
  ranker: Ranker;
  label: string;
}

const REGISTRY: Entry[] = [
  { ranker: hybridRanker, label: 'Hybrid' },
  { ranker: semanticRanker, label: 'Semantic only' },
  { ranker: popularityRanker, label: 'Baseline: most popular' },
  { ranker: preferencesRanker, label: 'Baseline: stated preferences' },
];

export function getRanker(name: string): Ranker | null {
  return REGISTRY.find((e) => e.ranker.name === name)?.ranker ?? null;
}

export function listRankers(): RankerInfo[] {
  return REGISTRY.map((e) => ({ name: e.ranker.name, label: e.label }));
}

export const DEFAULT_RANKER = REGISTRY[0].ranker.name;
