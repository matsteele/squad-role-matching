# ranker-registration: how a ranker gets into the eval table

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Four threads build in parallel: eval and baselines, embeddings and semantic, features and model, and the demo UI. Each produces one or more rankers, and all of them have to appear in one table from `npm run eval`.

Two constraints shaped the choice. The eval branch runs before the other threads' directories exist. And any file that every thread edits is a merge conflict on a day with no time for one.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Central registry | One file in `src/matching/eval/` imports every ranker | About 5 lines; fully static | Every thread edits the same file; an import of a directory that does not exist yet breaks eval |
| B. Module paths on the CLI | `npm run eval -- --rankers path/a.ts,path/b.ts` | No shared file | The full table depends on someone typing the right list; easy to compare against a partial set |
| C. Discovery by convention | The harness finds `src/matching/<dir>/ranker.ts` and imports what is there | A thread adds its own file and nothing else; works with any subset of threads merged | About 20 lines; a dynamic import the UI cannot use |

## Choice

C.

**The convention.** Each thread exports `export const rankers: Ranker[]` from `src/matching/<its-dir>/ranker.ts`. It may also export `leaky: string[]`, the names of rankers that use information from after `asOf`. Those print with a † and stay out of the comparison.

**The harness.** `src/matching/eval/discover.ts` lists the directories under `src/matching/` that hold a `ranker.ts`, sorts them, and imports each one.

- Each import has its own try/catch. A module that fails prints `skipped <dir>: <message>` and the rest still run.
- Directories are sorted, so the table order is the same on every run.

**The rule for threads.** A `ranker.ts` file does no work at import. Data loads inside `rank`, memoized per `asOf`.

**Flags.**

- `--only a,b` runs the named rankers.
- `--existing-only` prints only the table for roles that existed at `asOf`.

**The demo.** The UI never imports `discover.ts`. It imports named rankers statically from `src/matching/baselines/index.ts`, which also exports the preference synonym map.

## Why

- Nobody edits eval files, so threads cannot conflict there. The registry's only advantage was size, and the difference is about 15 lines.
- Discovery runs with whatever is merged. The baselines table worked before the semantic and model directories existed.
- The per-module try/catch came from the plan review: without it, one module that throws at import, for example on a missing API key, stops eval for everyone.
- "No work at import" keeps `--only` fast and keeps a slow ranker from costing the others.
- The leaky list lives with the ranker that needs it, so marking a ranker as a reference row is also not an eval edit.
- The demo is static because the Next.js bundler cannot follow an import whose path is a variable. The eval and the demo still run the same ranker code.

## Costs accepted

- A ranker file that is misnamed or exports the wrong shape is skipped with a message, not a build error. Read the lines above the table.
- Ranker names must be unique across threads, since `--only` and the leaky list match on name.
