// Static entry point for the demo UI (which must not import eval/discover.ts).
export { popularityRanker, popularityRanker as popular } from './popularity';
export { preferencesRanker, preferencesRanker as preferences } from './preferences';
export { randomRanker } from './random';
export { rankers } from './ranker';
export * from './prefsMap';
