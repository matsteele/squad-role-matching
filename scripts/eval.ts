import { sql } from '../src/matching/db';
import { discoverRankers } from '../src/matching/eval/discover';
import { loadHoldout } from '../src/matching/eval/holdout';
import { evaluate } from '../src/matching/eval/run';
import { renderTable } from '../src/matching/eval/table';

async function main() {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1]?.split(',').filter(Boolean) : undefined;
  const existingOnly = args.includes('--existing-only');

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
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
