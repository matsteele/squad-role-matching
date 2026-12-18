import { sql } from '../db';
import type { RoleId } from '../types';

export const EMBEDDING_MODEL = 'text-embedding-3-small';

export interface EmbeddingRow {
  roleId: RoleId;
  model: string;
  textHash: string;
  embedding: number[];
}

export async function loadStoredHashes(model: string): Promise<Map<RoleId, string>> {
  const rows = await sql<{ role_id: string; text_hash: string }[]>`
    select role_id, text_hash from matching.role_embedding where model = ${model}`;
  return new Map(rows.map((r) => [r.role_id, r.text_hash]));
}

export async function upsertEmbeddings(rows: EmbeddingRow[]): Promise<void> {
  if (rows.length === 0) return;
  await sql.begin(async (tx) => {
    for (const r of rows) {
      const literal = `[${r.embedding.join(',')}]`;
      await tx`
        insert into matching.role_embedding (role_id, model, text_hash, embedding)
        values (${r.roleId}, ${r.model}, ${r.textHash}, ${literal}::vector)
        on conflict (role_id, model) do update
          set text_hash = excluded.text_hash,
              embedding = excluded.embedding,
              embedded_at = now()`;
    }
  });
  cache.clear(); // stored vectors changed
}

const cache = new Map<string, Promise<Map<RoleId, Float32Array>>>();

/** Unit-normalized vectors for every embedded role. One query, cached per model per process. */
export function loadRoleVectors(model: string = EMBEDDING_MODEL): Promise<Map<RoleId, Float32Array>> {
  let p = cache.get(model);
  if (!p) {
    p = fetchVectors(model);
    p.catch(() => cache.delete(model));
    cache.set(model, p);
  }
  return p;
}

async function fetchVectors(model: string): Promise<Map<RoleId, Float32Array>> {
  const rows = await sql<{ role_id: string; embedding: string }[]>`
    select role_id, embedding::text as embedding from matching.role_embedding where model = ${model}`;
  const out = new Map<RoleId, Float32Array>();
  for (const r of rows) {
    const v = Float32Array.from(r.embedding.slice(1, -1).split(','), Number);
    let norm = 0;
    for (let i = 0; i < v.length; i++) norm += v[i] * v[i];
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < v.length; i++) v[i] /= norm;
    out.set(r.role_id, v);
  }
  return out;
}
