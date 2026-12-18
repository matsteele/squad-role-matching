# interest-label-grades: which interactions count as recruiter interest

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

The contract's first label was "any application that is not `AI_WORKFLOW`". Three facts in the data break it.

**Untagged applications turn into matcher output.** Squad started tagging `applicationOrigin` on 27 Jan 2026. Applications with a NULL origin created since then do not behave like recruiter submissions:

| Since 27 Jan 2026 | Rows | "Not yet started" | Any client stage |
| --- | --- | --- | --- |
| NULL origin | 7,043 | 62.3% | 6.6% |
| DASHBOARD | 957 | 1.7% | 53.5% (12.4% without "Application Received", which the label does not count) |

Week by week, the change comes on 9 Feb, not 27 Jan:

| Week of | NULL rows | NULL not started | NULL reached client | DASHBOARD reached client |
| --- | --- | --- | --- | --- |
| 19 Jan | 1,859 | 3.0% | 3.6% | n/a |
| 26 Jan | 695 | 2.3% | 26.4% | 34.1% |
| 2 Feb | 695 | 20.9% | 12.8% | 21.4% |
| 9 Feb | 1,609 | 68.4% | 8.0% | 23.1% |
| 23 Feb | 2,586 | 74.4% | 2.0% | 21.6% |

In March only 19 NULL rows remain, because `AI_WORKFLOW` tagging takes over. NULL rows before 27 Jan look like screened recruiter submissions: mostly "Removed (Not fully fit)" and "Duplicate", almost no "Not yet started".

**`deletedAt` is a bulk archive.** Every deletion falls on two days: 3,488 on 13 Jan 2026 and 78,053 on 15 Jan. They cover about 91% of rows created before 13 Jan, across every role status, and include 1,242 "Submitted, awaiting feedback" rows and 34 placements.

**22 Sep 2025 is the import day.** 38,292 applications carry that `createdAt`, and 3,851 of the 7,513 labelled pairs have their first event then. `statusUpdatedAt` cannot stand in for it: 6,473 rows created after the import have a `statusUpdatedAt` earlier than their `createdAt`.

## Options

Pair counts are recruiter and role pairs, with history before 1 Jan 2026 and the test window after it.

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| (a) All non-AI | The contract label. 8,598 pairs: 6,537 history, 2,057 test, 112 test recruiters | Most data; no rule to explain | The test set is mostly matcher output from February, so a ranker is rewarded for copying Squad's matcher |
| (b) Drop NULL "Not yet started" | 7,636 pairs: 6,520 history, 1,112 test, 110 recruiters | One filter | Filters on a status that changes after the fact; keeps the 6.6% of matcher rows that reached a client |
| (c) Graded | Strong, weak and excluded, set by origin and date. 7,513 pairs: 6,625 history, 884 test (396 strong), 111 recruiters (81 strong) | Clean test labels; history kept; the headline stays a reporting choice | Two columns to explain; the cutoff date is a judgement |
| (d) Strong only everywhere | DASHBOARD submissions and saves, in history too | Simplest label to defend | DASHBOARD starts in January 2026, so history before 1 Jan would be saves only |

For reference, also dropping deleted rows leaves 3,218 pairs and 1,994 in history.

## Choice

(c), with the eval reporting both a "strong" and an "any" column.

- **Strong:** DASHBOARD submissions and saves.
- **Weak:** NULL-origin applications created before 27 Jan 2026.
- **Excluded:** `AI_WORKFLOW`, and NULL-origin applications created on or after 27 Jan 2026.
- `deletedAt` is ignored.
- Import-day dates are kept, with an `imported` flag. Recency logic skips flagged events.

The result is `matching.interaction`: 7,513 pairs over 123 recruiters, of which 1,349 reached a client and 486 reached an interview.

## Why

- It removes the rows the data shows are the matcher's, so the test does not reward copying it.
- It keeps 6,625 pairs of history. Treating the archive as withdrawals would cut history to about 2.0k pairs and erase real outcomes, and it would not change test rows created after 15 Jan.
- Dropping import-day rows would lose half the history. The flag keeps them as interest and stops them acting as dates.
- The cutoff is conservative: the weekly table says NULL rows from 27 Jan to 9 Feb are probably real submissions, and we leave them out.

## What could change

1. **Headline column.** The eval prints both, and results are quoted for both. Strong only is clean and thin: 81 recruiters, median 3 positives each. Any (strong plus weak) has 111 recruiters and a median of 6, and includes untagged rows from before tracking.
2. **NULL cutoff.** 27 Jan is the cautious date. The matcher pattern starts on 9 Feb, and moving the cutoff there adds about two weeks of probable real submissions as weak positives. It is one date in `db/interaction.sql`.
