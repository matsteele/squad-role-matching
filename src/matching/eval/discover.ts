import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Ranker } from '../types';

/** Convention discovery: src/matching/<dir>/ranker.ts exports `rankers: Ranker[]` and optional `leaky: string[]`. */
export async function discoverRankers(only?: string[]): Promise<{ rankers: Ranker[]; leaky: string[] }> {
  const root = join(process.cwd(), 'src', 'matching');
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'ranker.ts')))
    .map((d) => d.name)
    .sort();
  const rankers: Ranker[] = [];
  const leaky: string[] = [];
  for (const dir of dirs) {
    try {
      const mod = await import(pathToFileURL(join(root, dir, 'ranker.ts')).href);
      if (!Array.isArray(mod.rankers)) throw new Error('no `rankers` array export');
      rankers.push(...(mod.rankers as Ranker[]));
      if (Array.isArray(mod.leaky)) leaky.push(...(mod.leaky as string[]));
    } catch (e) {
      console.log(`skipped ${dir}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const picked = only && only.length ? rankers.filter((r) => only.includes(r.name)) : rankers;
  return { rankers: picked, leaky };
}
