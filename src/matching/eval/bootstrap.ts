// Percentile bootstrap over recruiters. Deterministic: the same input gives the same interval.

export interface Interval {
  mean: number;
  low: number;
  high: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 95% interval for the mean of one value per recruiter. Pass paired differences to compare two rankers. */
export function bootstrapMean(values: number[], resamples = 10000, seed = 1): Interval {
  const n = values.length;
  if (!n) return { mean: 0, low: 0, high: 0 };
  const rand = mulberry32(seed);
  const means = new Float64Array(resamples);
  for (let b = 0; b < resamples; b++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += values[Math.floor(rand() * n)];
    means[b] = s / n;
  }
  means.sort();
  return {
    mean: values.reduce((a, x) => a + x, 0) / n,
    low: means[Math.floor(0.025 * resamples)],
    high: means[Math.ceil(0.975 * resamples) - 1],
  };
}
