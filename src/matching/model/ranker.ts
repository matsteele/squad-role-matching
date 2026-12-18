import type { Ranker } from '../types';
import { createHybridRanker } from './hybrid';

// Discovered by src/matching/eval/discover.ts and imported by the demo registry.
// No work at import: weights load inside rank, picked by asOf (latest train_cutoff <= asOf).
export const hybridRanker: Ranker = createHybridRanker();

export const rankers: Ranker[] = [hybridRanker];
