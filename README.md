# Squad role matching

Recommends open roles to each recruiter on Squad, with the reasons for each recommendation.
Built for the Squad Applied AI Engineering onsite.

- **Part 1:** a working recommender. Pick a recruiter, see ranked roles with explanations.
- **Part 2:** a design for the next version, in [`docs/next-version.md`](docs/next-version.md).

## Setup

1. Restore the Squad database (dump shared by Squad, not in this repo) into local Postgres 17:
   ```bash
   createdb squad
   psql squad -c 'CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE EXTENSION IF NOT EXISTS vector;'
   psql squad -f data/squad-dump-2026-03-09-140846.sql
   ```
2. `cp .env.example .env` and set `OPENAI_API_KEY`.
3. `npm install`
4. Build the derived tables in the `matching` schema. Squad's own tables are only read.
   ```bash
   psql squad -f db/interaction.sql     # who worked or saved which role, and when
   npm run embed                        # one vector per role, needs the OpenAI key
   psql squad -f db/model_weights.sql
   npm run train                        # fits and stores the hybrid's weights
   ```
5. `npm run dev` and open http://localhost:3000. `npm run eval` prints the offline results.

## Results

Recall@10 on picks made 1 Jan to 9 Mar 2026, for the 242 roles that existed at 1 Jan:

| Ranker | Strong picks (dashboard submissions, saves) | Any pick |
| --- | --- | --- |
| Hybrid | 0.202 | 0.270 |
| Most popular | 0.175 | 0.378 |
| Semantic only | 0.166 | 0.181 |
| Random | 0.081 | 0.108 |

The hybrid loses to popularity on "any" (95% interval for the gap: 0.011 to 0.208). On "strong" its lead is within chance: 0.026, from -0.085 to 0.138, over 39 recruiters. The full table, with new roles and controls, is in [`docs/design.md`](docs/design.md#evaluation).

## Layout

| Path | What it holds |
| --- | --- |
| `src/matching/` | The matching logic: filters, signals, scoring, explanations. No UI or framework code. |
| `src/app/` | The Next.js demo UI and its API routes. |
| `db/` | SQL for the derived tables, all in the `matching` schema. |
| `scripts/` | Offline jobs: embeddings, training, evaluation. |
| `docs/decisions/` | One short record per design decision, with the alternatives and why. |
| `docs/next-version.md` | Part 2 design document. |
