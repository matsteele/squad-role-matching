import { sql } from '../db';
import type { RoleInfo } from './roles';

export type VectorSource = 'embedding' | 'tfidf';

/** Pairwise cosine between all roles, precomputed once. */
export interface RoleSimilarity {
  source: VectorSource;
  ids: string[];
  index: Map<string, number>;
  n: number;
  sim: Float32Array; // n*n
}

const STOP = new Set(
  'the and for with you your our are will was were this that from have has not but all can who what their they them its into out about more other than then also any per via etc'.split(' '),
);

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#]+/g) ?? []).filter((t) => t.length >= 2 && !STOP.has(t));
}

function tfidf(ids: string[], roles: Map<string, RoleInfo>): { idx: Int32Array; val: Float32Array }[] {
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

function parseVec(s: string): Float32Array {
  const a = s.replace(/^\[|\]$/g, '').split(',');
  const v = new Float32Array(a.length);
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    v[i] = Number(a[i]);
    n += v[i] * v[i];
  }
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}

async function loadEmbeddings(): Promise<Map<string, Float32Array> | null> {
  const [{ reg }] = await sql<{ reg: string | null }[]>`select to_regclass('matching.role_embedding')::text as reg`;
  if (!reg) return null;
  const rows = await sql<{ role_id: string; model: string; embedding: string }[]>`
    select role_id, model, embedding::text as embedding from matching.role_embedding`;
  if (rows.length === 0) return null;
  const models = [...new Set(rows.map((r) => r.model))];
  const model = models.includes('text-embedding-3-small') ? 'text-embedding-3-small' : models[0];
  const m = new Map<string, Float32Array>();
  for (const r of rows) if (r.model === model) m.set(r.role_id, parseVec(r.embedding));
  return m;
}

export async function buildSimilarity(roles: Map<string, RoleInfo>): Promise<RoleSimilarity> {
  const ids = [...roles.keys()].sort();
  const n = ids.length;
  const sim = new Float32Array(n * n);
  const emb = process.env.FEATURES_VECTORS === 'tfidf' ? null : await loadEmbeddings();
  const covered = emb ? ids.filter((id) => emb.has(id)).length : 0;

  if (emb && covered >= 0.9 * n) {
    // Roles without an embedding get a zero vector (similarity 0).
    const dim = [...emb.values()][0].length;
    const zero = new Float32Array(dim);
    const vs = ids.map((id) => emb.get(id) ?? zero);
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) {
        let d = 0;
        const a = vs[i], b = vs[j];
        for (let k = 0; k < dim; k++) d += a[k] * b[k];
        sim[i * n + j] = sim[j * n + i] = d;
      }
    return { source: 'embedding', ids, index: new Map(ids.map((id, i) => [id, i])), n, sim };
  }

  const vs = tfidf(ids, roles);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      const a = vs[i], b = vs[j];
      let p = 0, q = 0, d = 0;
      while (p < a.idx.length && q < b.idx.length) {
        if (a.idx[p] === b.idx[q]) d += a.val[p++] * b.val[q++];
        else if (a.idx[p] < b.idx[q]) p++;
        else q++;
      }
      sim[i * n + j] = sim[j * n + i] = d;
    }
  return { source: 'tfidf', ids, index: new Map(ids.map((id, i) => [id, i])), n, sim };
}
