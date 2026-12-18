/** recall@k = hits in top k / min(|pos|, k). Returns 0 when there are no positives. */
export function recallAtK(ranked: string[], pos: Set<string>, k = 10): number {
  if (pos.size === 0) return 0;
  let hits = 0;
  for (const id of ranked.slice(0, k)) if (pos.has(id)) hits++;
  return hits / Math.min(pos.size, k);
}

/** NDCG@k with binary gains; ideal DCG over min(|pos|, k) hits. */
export function ndcgAtK(ranked: string[], pos: Set<string>, k = 10): number {
  if (pos.size === 0) return 0;
  let dcg = 0;
  ranked.slice(0, k).forEach((id, i) => {
    if (pos.has(id)) dcg += 1 / Math.log2(i + 2);
  });
  let idcg = 0;
  for (let i = 0; i < Math.min(pos.size, k); i++) idcg += 1 / Math.log2(i + 2);
  return dcg / idcg;
}
