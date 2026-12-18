import type { Ranker } from '../types';
import { popularityRanker } from './popularity';
import { randomRanker } from './random';

export const rankers: Ranker[] = [popularityRanker, randomRanker];
