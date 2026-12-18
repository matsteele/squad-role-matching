# Shared contract

Four threads build in parallel against this. A change to anything here goes through the tower session first, because the other threads depend on it.

## Code

- `src/matching/types.ts`: `Ranker`, `RankContext`, `ScoredRole`, `Reason`. Every ranker (baselines, semantic-only, hybrid) implements `Ranker`; the eval harness and the demo UI call only `Ranker.rank`.
- `src/matching/db.ts`: the one Postgres client (`sql`, the `postgres` package).
- No leakage: a ranker called with `asOf` uses only interactions whose `first_at < asOf`.

## Data

Squad's tables in `public` are read-only. Derived tables live in schema `matching`, each created by an idempotent SQL file in `db/` owned by one thread.

| Table | Owner | Columns |
| --- | --- | --- |
| `matching.interaction` | eval | `recruiter_id`, `role_id`, `first_at`, `saved` bool, `submitted` int (recruiter submissions, AI workflow excluded), `reached_client` int, `interviewed` int. One row per recruiter and role. |
| `matching.role_embedding` | embeddings | `role_id`, `model`, `text_hash`, `embedding vector(1536)`, `embedded_at`. |
| `matching.model_weights` | features-model | Fitted coefficients with the training cutoff and eval scores. |

## Defaults (any thread may propose a change to the tower)

- Interest label: `saved` or `submitted > 0`. Performance label: `reached_client / submitted`, smoothed.
- Holdout: train on `first_at < 2026-01-01`, test on 2026-01-01 to 2026-03-09.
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
