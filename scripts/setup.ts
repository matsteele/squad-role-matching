// One-command setup. Safe to re-run: finished steps are skipped or rebuilt in place.
//   npm run setup -- path/to/squad-dump.sql   create the database, restore the dump, build everything
//   npm run setup                             use the database in DATABASE_URL, which already holds Squad's tables
//
// Squad's tables in `public` are only read. Everything this writes goes in the `matching` schema.

import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from 'dotenv';
import postgres from 'postgres';

const REQUIRED_TABLES = ['User', 'Role', 'Company', 'Candidate', 'CandidateApplication', 'SavedRole'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]', ''];

/** A problem the reader can fix. Printed without a stack trace. */
class SetupError extends Error {}

const step = (s: string) => console.log(`\n${s}`);
const info = (s: string) => console.log(`  ${s}`);

const args = process.argv.slice(2);
const allowRemote = args.includes('--allow-remote');
const dump = args.find((a) => !a.startsWith('--'));

function connect(url: string) {
  // One connection, because the files in db/ open their own transactions.
  return postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 10 });
}

type Db = ReturnType<typeof connect>;

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new SetupError(`Node 22.12 or later is needed. This is ${process.versions.node}.`);
  }
  info(`Node ${process.versions.node}`);
}

function readEnv(): URL {
  if (!existsSync('.env')) {
    copyFileSync('.env.example', '.env');
    info('created .env from .env.example');
  }
  config({ quiet: true });
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new SetupError('DATABASE_URL is empty. Set it in .env, for example postgresql://localhost:5432/squad');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SetupError('DATABASE_URL in .env is not a valid URL. Example: postgresql://localhost:5432/squad');
  }
  if (!LOCAL_HOSTS.includes(url.hostname) && !allowRemote) {
    throw new SetupError(
      `DATABASE_URL points at ${url.hostname}, which is not this machine.\n` +
        '  Setup adds a `matching` schema (and the vector extension) to that database. If that is what you want,\n' +
        '  run it again with --allow-remote. Otherwise point DATABASE_URL at a local copy.',
    );
  }
  return url;
}

const dbName = (url: URL) => decodeURIComponent(url.pathname.slice(1));

/** Opens the database, creating it first when there is a dump to fill it with. */
async function openDatabase(url: URL): Promise<Db> {
  let db = connect(url.href);
  try {
    await db`select 1`;
    return db;
  } catch (e) {
    await db.end({ timeout: 1 });
    const err = e as { code?: string; message: string };
    if (err.code === 'ECONNREFUSED' || err.code === 'CONNECT_TIMEOUT') {
      throw new SetupError(`No Postgres answers at ${url.hostname}:${url.port || 5432}. Start it, or fix DATABASE_URL in .env.`);
    }
    if (err.code !== '3D000') throw new SetupError(`Could not connect to Postgres: ${err.message}`);
    if (!dump) throw new SetupError(`Database "${dbName(url)}" does not exist. Pass the dump to create it: npm run setup -- path/to/dump.sql`);
  }
  const admin = new URL(url.href);
  admin.pathname = '/postgres';
  const a = connect(admin.href);
  try {
    await a`create database ${a(dbName(url))}`;
  } finally {
    await a.end({ timeout: 1 });
  }
  info(`created database "${dbName(url)}"`);
  db = connect(url.href);
  return db;
}

async function missingTables(db: Db): Promise<string[]> {
  const rows = await db<{ t: string }[]>`
    select table_name as t from information_schema.tables
    where table_schema = 'public' and table_name = any(${REQUIRED_TABLES}::text[])`;
  return REQUIRED_TABLES.filter((t) => !rows.some((r) => r.t === t));
}

async function ensureExtension(db: Db, name: string) {
  const [on] = await db`select 1 from pg_extension where extname = ${name}`;
  if (on) return;
  const [available] = await db`select 1 from pg_available_extensions where name = ${name}`;
  if (!available) {
    throw new SetupError(
      name === 'vector'
        ? 'The pgvector extension is not installed for this Postgres. macOS: brew install pgvector. Others: https://github.com/pgvector/pgvector#installation'
        : `The ${name} extension is not installed for this Postgres. It ships in the postgresql-contrib package.`,
    );
  }
  await db`create extension ${db(name)}`;
  info(`enabled extension ${name}`);
}

async function restore(db: Db, url: URL, file: string) {
  if (spawnSync('psql', ['--version']).status !== 0) {
    throw new SetupError('psql is needed to restore the dump and is not on your PATH. Install the Postgres 17 client tools.');
  }
  const [{ v }] = await db<{ v: number }[]>`select current_setting('server_version_num')::int as v`;
  if (v < 170000) throw new SetupError(`The dump comes from Postgres 17 and this server is ${Math.floor(v / 10000)}. Use a Postgres 17 server.`);
  await ensureExtension(db, 'pg_trgm'); // the dump's Location indexes use it

  info(`restoring ${file} (${Math.round(statSync(file).size / 1e6)} MB)`);
  const psql = spawn('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-d', url.href], {
    stdio: ['pipe', 'ignore', 'pipe'],
  });
  let stderr = '';
  psql.stderr.on('data', (d) => (stderr += d));
  const closed = new Promise<number | null>((ok, fail) => psql.on('close', ok).on('error', fail));

  // The dump creates `public`, which every new database already has. That line is near the top.
  let first = true;
  const keepPublic = new Transform({
    transform(chunk, _enc, cb) {
      if (!first) return cb(null, chunk);
      first = false;
      cb(null, Buffer.from(chunk.toString('latin1').replace('\nCREATE SCHEMA public;', '\nCREATE SCHEMA IF NOT EXISTS public;'), 'latin1'));
    },
  });
  // If psql stops early the pipe breaks; its own message below says why.
  await pipeline(createReadStream(file), keepPublic, psql.stdin).catch(() => {});
  if ((await closed) !== 0) {
    const hint = stderr.includes('\\restrict') ? '\n  Your psql is too old for this dump. Update the Postgres 17 client tools to 17.6 or later.' : '';
    throw new SetupError(`The restore failed and was rolled back.\n  ${stderr.trim().split('\n').slice(0, 5).join('\n  ')}${hint}`);
  }
}

const runSql = (db: Db, file: string) => db.unsafe(readFileSync(file, 'utf8')).simple();

/** Runs one of the project's own scripts, with its output shown. */
function runScript(file: string) {
  const tsx = createRequire(resolve('package.json')).resolve('tsx/cli');
  const r = spawnSync(process.execPath, [tsx, file], { stdio: 'inherit' });
  if (r.status !== 0) throw new SetupError(`${file} failed. The error is above. Fix it and run npm run setup again.`);
}

async function storedVectors(db: Db): Promise<number | null> {
  const [{ t }] = await db<{ t: string | null }[]>`select to_regclass('matching.role_embedding')::text as t`;
  if (!t) return null;
  const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from matching.role_embedding`;
  return n;
}

async function main() {
  step('1. Checking prerequisites');
  checkNode();
  if (dump && !existsSync(dump)) throw new SetupError(`No file at ${resolve(dump)}`);
  const url = readEnv();
  const db = await openDatabase(url);
  try {
    info(`database "${dbName(url)}" on ${url.hostname || 'localhost'}`);
    await ensureExtension(db, 'vector');

    step("2. Squad's tables");
    const missing = await missingTables(db);
    if (missing.length === 0) {
      info(dump ? 'already there, so the dump was not restored again' : 'found');
    } else if (missing.length < REQUIRED_TABLES.length) {
      throw new SetupError(`This database has some of Squad's tables but not: ${missing.join(', ')}. Use an empty database or a full copy.`);
    } else if (!dump) {
      throw new SetupError(`Database "${dbName(url)}" has none of Squad's tables. Pass the dump: npm run setup -- path/to/dump.sql`);
    } else {
      await restore(db, url, resolve(dump));
      info('restored');
    }

    step('3. Derived tables (matching schema)');
    // role_embedding.sql is left to scripts/embed.ts: step 4 depends on whether that table exists.
    const files = readdirSync('db').filter((f) => f.endsWith('.sql') && f !== 'role_embedding.sql').sort();
    for (const f of files) await runSql(db, `db/${f}`);
    const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from matching.interaction`;
    info(`${files.join(', ')}: ${n} recruiter and role pairs`);

    step('4. Role embeddings');
    const hasKey = !!process.env.OPENAI_API_KEY;
    const vectors = await storedVectors(db);
    if (hasKey) {
      runScript('scripts/embed.ts');
    } else if (vectors) {
      info(`no OPENAI_API_KEY; using the ${vectors} vectors already stored`);
    } else {
      // An empty table would read as "no role has content". Without the table, the hybrid compares roles by word overlap.
      if (vectors === 0) await db`drop table matching.role_embedding`;
      info('skipped: OPENAI_API_KEY is empty. The hybrid compares roles by word overlap (TF-IDF) instead,');
      info('so its scores will differ from the README, and npm run eval needs --only hybrid,popularity,random.');
      info('To add embeddings later, set the key in .env and run npm run setup again.');
    }

    step('5. Training the hybrid ranker');
    runScript('scripts/train.ts');

    step('Done. Start the app with: npm run dev');
  } finally {
    await db.end({ timeout: 1 });
  }
}

main().catch((e) => {
  console.error(e instanceof SetupError ? `\nSetup stopped: ${e.message}` : e);
  process.exit(1);
});
