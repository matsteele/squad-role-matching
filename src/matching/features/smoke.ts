import { sql } from '../db';
import { loadHoldout } from '../eval/holdout';
import { FEATURES } from './types';
import { buildFeatureContext } from './index';

async function main() {
const t0 = Date.now();
const ctx = await buildFeatureContext(new Date('2026-01-01T00:00:00Z'));
console.log(`context built in ${Date.now() - t0} ms; vector source: ${ctx.vectorSource}`);
const h = await loadHoldout();
console.log(`holdout: ${h.recruiters.size} recruiters, ${h.candidateRoleIds.length} candidate roles`);

const sums = FEATURES.map(() => ({ s: 0, s2: 0, nz: 0 }));
let rows = 0;
const t1 = Date.now();
const per: number[] = [];
let sample: { rid: string; res: ReturnType<typeof ctx.featuresFor> } | null = null;
for (const [rid, rec] of h.recruiters) {
  const a = Date.now();
  const res = ctx.featuresFor(rid, rec.candidates);
  per.push(Date.now() - a);
  if (!sample || res.some((r) => r.evidence.semantic) && !sample.res.some((r) => r.evidence.semantic)) sample = { rid, res };
  for (const r of res) {
    rows++;
    r.x.forEach((v, i) => { sums[i].s += v; sums[i].s2 += v * v; if (v !== 0) sums[i].nz++; });
  }
}
console.log(`features for ${rows} pairs in ${Date.now() - t1} ms; per-recruiter max ${Math.max(...per)} ms, median ${per.sort((a, b) => a - b)[per.length >> 1]} ms`);
console.log('feature'.padEnd(15), 'mean'.padStart(8), 'std'.padStart(8), 'nonzero'.padStart(8));
FEATURES.forEach((f, i) => {
  const m = sums[i].s / rows;
  const sd = Math.sqrt(Math.max(sums[i].s2 / rows - m * m, 0));
  console.log(f.padEnd(15), m.toFixed(3).padStart(8), sd.toFixed(3).padStart(8), (sums[i].nz / rows).toFixed(3).padStart(8));
});
if (sample) {
  const top = [...sample.res].sort((a, b) => b.x[0] + b.x[1] - a.x[0] - a.x[1]).slice(0, 3);
  console.log(`\nrecruiter ${sample.rid}: top 3 by semantic`);
  for (const r of top) console.log(r.roleId, JSON.stringify(Object.fromEntries(FEATURES.map((f, i) => [f, +r.x[i].toFixed(3)]))), '\n  evidence:', JSON.stringify(r.evidence));
}
}
main().finally(() => sql.end());
