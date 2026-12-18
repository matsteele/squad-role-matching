import type { Holdout } from './holdout';
import type { EvalRow } from './run';

const day = (d: Date) => d.toISOString().slice(0, 10);
const f = (x: number) => x.toFixed(3);

export function renderTable(title: string, h: Holdout, rows: EvalRow[]): string {
  let posExisting = 0, posNew = 0;
  for (const rec of h.recruiters.values())
    for (const id of rec.any) h.existingRoleIds.has(id) ? posExisting++ : posNew++;
  const nStrong = rows[0]?.nStrong ?? 0;
  const nAny = rows[0]?.nAny ?? 0;
  const head = [
    title,
    `asOf ${day(h.asOf)} | window [${day(h.asOf)}, ${day(h.end)}) | candidate roles ${h.candidateRoleIds.length}` +
      ` | recruiters strong ${nStrong}, any ${nAny} | any-positives existing ${posExisting} / new ${posNew}`,
  ];
  const cols = ['ranker', 'R@10 strong', 'NDCG@10 strong', 'R@10 any', 'NDCG@10 any', 'coverage', 'ms/rec'];
  const body = rows.map((r) => [
    r.name + (r.note ?? ''), f(r.recallStrong), f(r.ndcgStrong), f(r.recallAny), f(r.ndcgAny), f(r.coverage),
    r.msPerRecruiter.toFixed(1),
  ]);
  const widths = cols.map((c, i) => Math.max(c.length, ...body.map((b) => b[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join('  ');
  const dropped = rows.filter((r) => r.dropped > 0).map((r) => `${r.name}: ${r.dropped} ids outside the list dropped`);
  return [
    ...head,
    line(cols),
    widths.map((w) => '-'.repeat(w)).join('  '),
    ...body.map(line),
    ...(rows.some((r) => r.note) ? ['† leaky reference row (uses undated snapshot data), not a fair comparison.'] : []),
    'strong = DASHBOARD submits and saves; any = strong + untagged submits before 2026-01-27. AI_WORKFLOW excluded.',
    ...dropped,
  ].join('\n');
}
