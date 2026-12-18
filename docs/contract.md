# Shared contract

Four threads build in parallel against this. A change to anything here goes through the tower session first, because the other threads depend on it.

## Code

- `src/matching/types.ts`: `Ranker`, `RankContext`, `ScoredRole`, `Reason`. Every ranker (baselines, semantic-only, hybrid) implements `Ranker`; the eval harness and the demo UI call only `Ranker.rank`.
- `src/matching/db.ts`: the one Postgres client (`sql`, the `postgres` package).
- No leakage: a ranker called with `asOf` uses only events with `at < asOf` (`matching.interaction_event`).
- Outcome flags (`reached_client`, `interviewed`) are as of the dump, not dated. Outcome features use only submissions at least 60 days before `asOf`, or are left out.
- Off limits as features: role snapshot columns (`statusInternal`, `updatedAt`, `totalSharedWithClient`, `rolePriority`, `createdAt`) and `User.priorityOpportunities_fk_Role`. `RateAdjustment` only with `createdAt < asOf`.
- Registration: each thread exports `export const rankers: Ranker[]` (optional `leaky: string[]`) from `src/matching/<its-dir>/ranker.ts`, doing no work at import. `npm run eval` discovers them; the demo registry imports the same files.

## Data

Squad's tables in `public` are read-only. Derived tables live in schema `matching`, each created by an idempotent SQL file in `db/` owned by one thread.

| Table | Owner | Columns |
| --- | --- | --- |
| `matching.interaction` | eval | `recruiter_id`, `role_id`, `first_at`, `saved` bool, `submitted_dashboard` int, `submitted_untagged` int, `grade` (strong, weak), `imported` bool (first date is the 22 Sep 2025 import day), `reached_client` int, `interviewed` int. One row per recruiter and role. |
| `matching.interaction_event` | eval | One row per submit or save event, with its time and origin. Rankers read history from here. |
| `matching.role_embedding` | embeddings | `role_id`, `model`, `text_hash`, `embedding vector(1536)`, `embedded_at`. |
| `matching.model_weights` | features-model | Fitted coefficients with the training cutoff and eval scores. |

## Defaults (any thread may propose a change to the tower)

- Interest label (graded, pending Mat): strong = dashboard submissions and saves; weak = untagged applications created before 27 Jan 2026; excluded = AI workflow and untagged after 27 Jan. Eval prints both "strong" and "any" columns. Performance label: reached client or interview, smoothed.
- Squad's own roles (Company name starting "Squad", 6 roles) are excluded from candidates, labels and history. Three created 29 to 31 Dec 2025 drew 40 to 74 recruiters each in January (Squad hiring through its own network), which no ranker should learn from.
- Headline eval table: roles that existed at `asOf` (Squad's roles removed). The all-roles table is reported but not headlined; any claim about new roles needs a rolling `asOf`.
- `deletedAt` is ignored: the 13 and 15 Jan 2026 deletions are a bulk archive, not withdrawals.
- Holdout: history before 2026-01-01, test on 2026-01-01 to 2026-03-09. Candidate roles at test time = roles with Squad-side activity in the window (299); a second table uses only roles that existed at 1 Jan (245). Per recruiter, roles already submitted to before `asOf` are dropped; saved-only roles stay.
- Open roles today: `statusInternal = 'Matchmaking'`.
- Embedding model: `text-embedding-3-small` (1536 dimensions).
- Metrics: recall@10 and NDCG@10 per recruiter, averaged over recruiters with at least one test interaction.

## Ownership of files

| Thread | Owns |
| --- | --- |
| eval | `src/matching/eval/`, `src/matching/baselines/`, `scripts/eval.ts`, `db/interaction.sql` |
| embeddings | `src/matching/embeddings/`, `src/matching/semantic/`, `scripts/embed.ts`, `db/role_embedding.sql` |
| features-model | `src/matching/features/`, `src/matching/model/`, `scripts/train.ts`, `db/model_weights.sql` |
| demo UI | `src/app/`, `src/components/`, `src/matching/explain/` |

Shared files (`package.json`, `types.ts`, `db.ts`, this file, `docs/design.md`) change only through the tower. A thread that needs a new dependency asks the tower.
