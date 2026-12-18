# Squad role matching

Recommends open roles to each recruiter on Squad and says why each one was picked. Built in a day for the Squad Applied AI Engineering onsite, 18 Dec 2026.

![The app: a chart that places every open role by match, and role cards with the facts behind each one. Names are replaced.](docs/images/recommended.png)

## Quick start

You need:

- **Node 22.12** or later
- **Postgres 17**, running, with [pgvector](https://github.com/pgvector/pgvector#installation) (on a Mac: `brew install postgresql@17 pgvector`), and `psql` on your PATH
- **The Squad dump** from 9 March 2026 (`squad-dump-2026-03-09-140846.sql`). It is not in this repo because it holds real people's data.
- **An OpenAI API key.** Optional, see [below](#without-an-openai-key).

```bash
npm install
cp .env.example .env      # then set OPENAI_API_KEY, and a user and password in DATABASE_URL if yours needs them
npm run setup -- path/to/squad-dump-2026-03-09-140846.sql
npm run dev               # http://localhost:3000
```

Setup checks the prerequisites and says what is missing. Then it creates the `squad` database, restores the dump, builds the derived tables, embeds the roles and trains the ranker. It took under a minute on an M-series MacBook. You can run it again at any time: it does not restore twice, and it embeds only roles whose text changed.

### Using a database you already have

If the dump is already restored somewhere, set `DATABASE_URL` to that database and run `npm run setup` with no path. `psql` is not needed.

- Setup only reads Squad's tables. It writes to a new schema called `matching`, and enables the `vector` extension if it is off. To undo it: `DROP SCHEMA matching CASCADE`.
- The database user needs write access, for setup and for the app: the app saves bookmarks, settings and feedback to `matching`. A read-only user is not enough.
- It stops if the host is not your own machine, unless you add `--allow-remote`. Use a copy, not production.
- The app ranks as of 10 March 2026, the day after the dump. On newer data it still runs, but it ignores activity after that date.

### Without an OpenAI key

The app still runs. The hybrid ranker compares roles by shared words (TF-IDF) instead of embeddings, so its order and scores differ from the results below. `npm run eval` needs the embeddings, so run `npm run eval -- --only hybrid,popularity,random` instead. To add embeddings later, set the key in `.env`, run `npm run setup` again and restart the app.

With a key, setup sends the text of 537 roles (title, company, skills, requirements, description) to OpenAI's `text-embedding-3-small`. No candidate or recruiter data is sent. That is about 470,000 tokens, roughly one US cent, and took about 10 seconds.

## What to look at

1. **The app (Part 1).** It opens on Squad's Browse Roles page for one recruiter, with every open role ranked for them.
   - **The match chart** on the left places every open role by the model's score, strongest at the top. Drag its window to choose which roles are listed; it opens on the top five.
   - **Role cards** show the facts behind each match: similar work, skills, track record, preferences and company. Hover, tap or tab to a fact to see the evidence and answer a yes or no question about it. The answer is stored and does not change the list.
   - **"Add to cart"** collects the roles a recruiter plans to work on, in their own order. It does not affect the ranking, and nothing is submitted.
   - **"Bookmark"** a role, then press "Re-rank with my bookmarks" to count it as part of this recruiter's history.
   - **"Not for me"** takes a reason. It is stored and not used for ranking.
   - **Alerts:** drag the dashed line on the chart and press "Set alert". You can keep several, and each keeps the filters and settings it was set with. The bell shows the alerts this recruiter would have had from 8 February to 9 March 2026, replayed from real posting dates with the score on 10 March. Nothing is sent.
   - **Search and filters** sit above the cards: location, work setup, kind of work, skills, pay, equity and recently added roles. Each filter has a switch. "Prefer" scores matching roles higher and keeps the rest. "Only show" hides roles that do not match and leaves the scores alone.
   - **"Matching Model Settings"** sets how much each signal in the model counts, and how strongly each "Prefer" filter counts. Those preferences are the recruiter's choice and not part of the model. "Back to the model's own weights" resets it. Its second part, "How it performs", shows the test results for the model as it ships. They do not cover a recruiter's own settings.

   The account menu at the top right switches recruiter. The rest of the top bar is a static frame.

   Bookmarks, filters and settings change one recruiter's list only. Nothing a recruiter does here reaches training, the offline test or the stored model weights. We have not tested whether any of it leads to better picks.
2. **[The next version (Part 2)](docs/next-version.md).** What to build next, what data Squad would need to log, and how to tell whether it works.
3. **[The design](docs/design.md).** What the data holds, the pipeline and the full evaluation.
4. **[Decision records](docs/decisions/README.md).** One short record per choice, with the alternatives. It includes ideas that were tested and not adopted.

## Results

The test: learn from activity before 1 January 2026, then rank the 242 roles that existed that day and check which ones each recruiter picked up by 9 March. Recall@10 is the share of those picks that appear in the top ten.

| Ranker | Strong picks (dashboard submissions and saves, 39 recruiters) | Any pick (61 recruiters) |
| --- | --- | --- |
| Hybrid (the default) | 0.202 | 0.270 |
| Most popular | 0.175 | **0.378** |
| Semantic only | 0.166 | 0.181 |
| Random, average order | 0.049 | 0.056 |

- **On any pick, popularity beats the hybrid.** The gap is 0.108 (95% interval 0.011 to 0.208).
- **On strong picks, the difference is too close to call.** The hybrid is ahead by 0.026, but the interval runs from -0.085 to 0.138.
- The hybrid beats random on both.

**What past picks cannot show.** On weekly lists (six weeks from 26 January, 52 recruiters, strong picks), listing the newest roles first scores 0.555 and the hybrid 0.299. But in the one screenshot we have, Squad's roles page is sorted newest first, so recruiters may have picked what was at the top. This does not show that sorting by fit is worse or better. There is a small sign of something personal: the hybrid scores 0.295 with a recruiter's own profile and 0.206 with someone else's (gap 0.089, 0.006 to 0.179). See [0306](docs/decisions/0306-page-order.md).

![From "How it performs" in the app: recall for each ranker, with intervals](docs/images/performance.png)

`npm run eval` prints these numbers from your database. Its random row, like the one in the chart, is a single seeded order that happens to score above average (0.081 and 0.108). The table with new roles and controls is in [the design](docs/design.md#evaluation).

## Layout

| Path | What it holds |
| --- | --- |
| `src/matching/` | Matching logic: filters, signals, scoring, reasons. No UI or framework code. |
| `src/app/`, `src/components/` | The Next.js app and its API routes. |
| `db/` | SQL for the derived tables, all in the `matching` schema. |
| `scripts/` | Setup, embeddings, training, evaluation. |
| `docs/` | Design, Part 2 and decision records. |

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `No Postgres answers at localhost:5432` | Start Postgres, or fix the host and port in `DATABASE_URL`. |
| `Could not connect to Postgres: role "..." does not exist`, or a password error | Put your user and password in `DATABASE_URL`: `postgresql://user:password@localhost:5432/squad` |
| `The pgvector extension is not installed` | Install pgvector for the same Postgres version that is running, then run setup again. |
| `The restore failed and was rolled back` | Nothing was left behind. Fix the error it prints and run setup again. |
| `Your psql is too old for this dump` | Use the `psql` from Postgres 17.6 or later. |
| The embed step fails with a 401 or 429 | Check the OpenAI key and its quota. You can also clear the key and run setup again to go without it. |
| The app still shows old rankings after setup | Restart `npm run dev`. It keeps the model and vectors in memory. |
| An error about a missing column after you pull new code | Run `npm run setup` again. It updates the tables and keeps what is stored. |
| Port 3000 is taken | `npm run dev -- -p 3001` |
