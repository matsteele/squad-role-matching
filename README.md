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
3. `npm install`, then `npm run dev` and open http://localhost:3000.

## Layout

| Path | What it holds |
| --- | --- |
| `src/matching/` | The matching logic: filters, signals, scoring, explanations. No UI or framework code. |
| `src/app/` | The Next.js demo UI and its API routes. |
| `scripts/` | Offline jobs: embeddings backfill, evaluation. |
| `docs/decisions/` | One short record per design decision, with the alternatives and why. |
| `docs/next-version.md` | Part 2 design document. |
