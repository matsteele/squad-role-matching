import { sql } from '../src/matching/db';
import { discoverRankers } from '../src/matching/eval/discover';
import { loadHoldout } from '../src/matching/eval/holdout';
import { evaluate } from '../src/matching/eval/run';
import { buildReport } from '../src/matching/eval/report';
import { renderTable } from '../src/matching/eval/table';
import { writeFileSync } from 'node:fs';

/** Read by the demo's "How it performs" tab. Written with --json, never by hand. */
const REPORT_PATH = 'src/app/_data/eval-results.json';

async function main() {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1]?.split(',').filter(Boolean) : undefined;
  const existingOnly = args.includes('--existing-only');
  const json = args.includes('--json');
  if (json && only) throw new Error('--json needs every ranker; drop --only');

  const { rankers, leaky } = await discoverRankers(only);
  if (rankers.length === 0) {
    console.log('no rankers found');
    return;
  }
  // Headline first: roles that existed at asOf (contract). The all-roles table is mostly new roles.
  const variants = existingOnly ? [true] : [true, false];
  for (const eo of variants) {
    const h = await loadHoldout({ existingOnly: eo });
    const rows = await evaluate(rankers, h, 10, leaky);
    const title = eo ? 'HEADLINE: roles that existed at asOf (Role.createdAt < asOf)' : 'All roles live in the window (not headlined: mostly roles created after asOf)';
    console.log(renderTable(title, h, rows) + '\n');
    if (json && eo) {
      const report = await buildReport(h, rows);
      writeFileSync(REPORT_PATH, JSON.stringify(report, null, 1) + '\n');
      console.log(`wrote ${REPORT_PATH}`);
      for (const d of report.differences)
        console.log(`hybrid minus ${d.versus}, ${d.label}: ${d.mean.toFixed(3)} (95% ${d.low.toFixed(3)} to ${d.high.toFixed(3)}, n=${d.recruiters})`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
