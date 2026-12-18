import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from '../src/matching/db';
import { buildRoleText, loadRoleSources, textHash } from '../src/matching/embeddings/roleText';
import { embedTexts } from '../src/matching/embeddings/openai';
import { EMBEDDING_MODEL, loadStoredHashes, upsertEmbeddings } from '../src/matching/embeddings/store';

const BATCH = 100;
const dryRun = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');

async function main() {
  await sql.unsafe(
    'set client_min_messages = warning;\n' + readFileSync(join(process.cwd(), 'db/role_embedding.sql'), 'utf8'),
  );

  const sources = await loadRoleSources();
  const items = sources.map((s) => {
    const text = buildRoleText(s);
    return { roleId: s.roleId, text, hash: textHash(EMBEDDING_MODEL, text) };
  });
  const stored = await loadStoredHashes(EMBEDDING_MODEL);
  const todo = force ? items : items.filter((i) => stored.get(i.roleId) !== i.hash);

  if (dryRun) {
    console.log(`total roles: ${items.length}`);
    console.log(`to embed: ${todo.length}`);
    const sample = todo[0] ?? items[0];
    if (sample) console.log(`--- sample text (role ${sample.roleId}) ---\n${sample.text}`);
    return;
  }

  let done = 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const run = async () => {
      const vectors = await embedTexts(batch.map((b) => b.text), EMBEDDING_MODEL);
      await upsertEmbeddings(
        batch.map((b, k) => ({ roleId: b.roleId, model: EMBEDDING_MODEL, textHash: b.hash, embedding: vectors[k] })),
      );
    };
    try {
      await run();
    } catch (err) {
      console.error(`batch at ${i} failed, retrying once:`, err instanceof Error ? err.message : err);
      await run();
    }
    done += batch.length;
    console.log(`  ${done}/${todo.length}`);
  }
  console.log(`embedded ${done} of ${items.length} (skipped ${items.length - done} unchanged)`);
}

main()
  .then(async () => {
    await sql.end();
  })
  .catch(async (err) => {
    console.error(err);
    await sql.end({ timeout: 1 }).catch(() => {});
    process.exit(1);
  });
