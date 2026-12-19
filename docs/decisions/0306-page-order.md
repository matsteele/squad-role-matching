# page-order: can past picks show which order is better?

State: run, they cannot. The shipped model stays. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

The one screenshot we have of Squad's roles page is sorted "Role ID, Latest First". Role ID order matches creation order in 99.7% of role pairs, so on that page "new" and "at the top" are the same thing. Nothing records what a recruiter was shown. The screenshot is one person's view today. It does not prove the default order in January to March.

## Results

Recall@10 on strong picks (dashboard submissions and saves), 52 recruiters, six weekly lists from 26 January 2026. Brackets hold 95% intervals, paired by recruiter.

| Weekly lists, 175 picks | Recall@10 | Newest first minus it |
| --- | --- | --- |
| Newest first | 0.555 | |
| Popular in the last 14 days | 0.502 | 0.054 (-0.077 to 0.184) |
| Hybrid | 0.299 | 0.256 (0.096 to 0.412) |

| Same lists, first-ever picks only, 165 picks | Recall@10 | Own minus it |
| --- | --- | --- |
| Hybrid with the recruiter's own profile | 0.295 | |
| Hybrid with other recruiters' profiles, mean of 10 | 0.206 | 0.089 (0.006 to 0.179) |

## What it means

- **Newest first predicts picks better than the hybrid.** It does not follow that newest first is the better order. Recruiters may have picked what the page put at the top.
- **It does not show that sorting by fit is worse or better.** Only a test that controls what recruiters see can.
- **There is a small sign of something personal.** The page order is the same for both profiles, so it does not explain that gap on its own. A profile is stated preferences plus past roles. The preferences are undated, so some may have been filled in after the picks.

## Choice

Keep the model as it is, say plainly what past picks cannot show, and settle the question with random slots ([next-version, section 7](../next-version.md#7-how-squad-would-know-it-works)).

## Limits

- Exploratory: this period was already used for several other tests.
- The lists are rebuilt from activity, because the data has no history of which roles were open. They are longer than the page a recruiter saw.
- 95 of the 175 picks were outside the newest ten roles.

Reproduce: `npx tsx scripts/page-order-tests.ts`. It needs the embeddings and writes nothing to the database.
