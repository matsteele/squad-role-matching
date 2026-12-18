import type { Ranker } from '../types';
import { popularityRanker } from './popularity';
import { preferencesRanker } from './preferences';
import { randomRanker } from './random';

// Discovered by src/matching/eval/discover.ts. No work at import time.
export const rankers: Ranker[] = [popularityRanker, preferencesRanker, randomRanker];
