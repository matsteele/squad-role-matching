import type { RoleInfo } from './roles';

const STOP = new Set(
  'the and for with you your our are will was were this that from have has not but all can who what their they them its into out about more other than then also any per via etc'.split(' '),
);

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#]+/g) ?? []).filter((t) => t.length >= 2 && !STOP.has(t));
}

function tfidfSparse(ids: string[], roles: Map<string, RoleInfo>): { idx: Int32Array; val: Float32Array }[] {
  const docs = ids.map((id) => {
    const tf = new Map<string, number>();
    for (const t of tokens(roles.get(id)!.text)) tf.set(t, (tf.get(t) ?? 0) + 1);
    return tf;
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const vocab = new Map<string, number>();
  for (const t of [...df.keys()].sort()) vocab.set(t, vocab.size);
  const N = ids.length;
  return docs.map((d) => {
    const entries = [...d.entries()]
      .map(([t, c]) => [vocab.get(t)!, (1 + Math.log(c)) * Math.log((1 + N) / (1 + df.get(t)!) + 1)] as const)
      .sort((a, b) => a[0] - b[0]);
    let norm = 0;
    for (const [, v] of entries) norm += v * v;
    norm = Math.sqrt(norm) || 1;
    return { idx: Int32Array.from(entries.map((e) => e[0])), val: Float32Array.from(entries.map((e) => e[1] / norm)) };
  });
}

/** Dense TF-IDF role vectors (unit length): the fallback when the shared embedding index cannot load. */
export function tfidfVectors(roles: Map<string, RoleInfo>): Map<string, Float32Array> {
  const ids = [...roles.keys()].sort();
  const sparse = tfidfSparse(ids, roles);
  let dim = 0;
  for (const s of sparse) if (s.idx.length) dim = Math.max(dim, s.idx[s.idx.length - 1] + 1);
  const out = new Map<string, Float32Array>();
  ids.forEach((id, i) => {
    const v = new Float32Array(dim);
    const s = sparse[i];
    for (let k = 0; k < s.idx.length; k++) v[s.idx[k]] = s.val[k];
    out.set(id, v);
  });
  return out;
}
