# demo-compare: one ranked list or two rankers side by side

State: replaced, 18 Dec 2026. Decider: Mat Steele. Raised 18 Dec 2026.

The side-by-side compare was removed. It helped check the ranker, but a recruiter has no use for a baseline. The app now opens on one list of recommendations with the facts behind each match, and the ranker comparison is in the test results under "How it performs". The record below is kept as it was.

## Context

The demo page ranks open roles for one recruiter. The eval compares four rankers (most popular, stated preferences, semantic only, full model) on recall@10 and NDCG@10. That table says which ranker wins on average. It does not show what the win looks like for a recruiter the viewer can judge from the evidence on screen: their preferences, the roles they worked and how those went.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. One list | Pick a ranker, see one ranked list | Simplest page; full width for each card on phone | Comparing two rankers means switching back and forth and remembering the first list |
| B. Side by side | Pick a primary ranker and an optional "compare with" ranker; two columns for the same recruiter, roles in both top 10s marked | The difference between rankers is visible for one recruiter; same list component rendered twice | Two rank calls per selection; two columns do not fit at 375 px; nothing to compare with only one ranker |
| C. Rank-change column | One list with each role's position under a second ranker | Compact | Hides the second ranker's reasons, which are the point |

## Choice

B. The eval table shows which ranker wins on average. The side-by-side shows what that difference looks like for one recruiter a viewer can judge.

How it is built:

- The two columns become tabs at phone width, so each list keeps the full 375 px.
- A role that appears in both top 10s carries a mark in each column. Roles without the mark are where the two rankers disagree, which is where to look.
- The "compare with" control renders only when `/api/rankers` returns two or more rankers. With one ranker the page is option A.
- Recruiter detail and both rank calls are fetched in parallel.

What would change it: if the rankers agree on most of the top 10 for most recruiters, the second column adds little and A is enough.
