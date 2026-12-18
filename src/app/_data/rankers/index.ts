import type { Ranker } from '@/matching/types';
import type { RankerInfo } from '../types';
import { popularityRanker, preferencesRanker } from '@/matching/baselines';
import { stubPreferencesRanker } from './stub';

// Rankers are called only through this registry, by name.
// When the sibling threads merge into career.41.3-matching, import and register them here:
//   import { popular, preferences } from '@/matching/baselines';   // eval thread
//   import { semantic } from '@/matching/semantic';                // embeddings thread
//   import { hybrid } from '@/matching/model';                     // features-model thread
// and retire 'stub-preferences' once `preferences` lands.

interface Entry {
  ranker: Ranker;
  label: string;
  stub: boolean;
}

const REGISTRY: Entry[] = [
  { ranker: stubPreferencesRanker, label: 'Stub: preferences + history', stub: true },
  { ranker: preferencesRanker, label: 'Baseline: stated preferences', stub: false },
  { ranker: popularityRanker, label: 'Baseline: most popular', stub: false },
];

export function getRanker(name: string): Ranker | null {
  return REGISTRY.find((e) => e.ranker.name === name)?.ranker ?? null;
}

export function listRankers(): RankerInfo[] {
  return REGISTRY.map((e) => ({ name: e.ranker.name, label: e.label, stub: e.stub }));
}

export const DEFAULT_RANKER = REGISTRY[0].ranker.name;
