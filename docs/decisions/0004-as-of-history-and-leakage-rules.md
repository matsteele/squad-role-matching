# as-of-history-and-leakage-rules: what a ranker may know at asOf

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

A ranker called with `asOf` must use only what was known before that date. The dump makes this easy to break, because most of its columns are snapshots taken on 9 Mar 2026:

- `matching.interaction` holds all-time counts per pair. A pair first touched in December can reach a client in February, and the count shows it.
- `reached_client` and `interviewed` have no date. They are the state at the dump.
- Role columns such as `statusInternal` hold today's value.
- The priority list and stated preferences have no date column.
- `AI_WORKFLOW` applications and `INVITE_CANDIDATE` tasks (51,147 rows) are Squad's own matcher recommending a role to a recruiter.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Pair filter | Read `matching.interaction` where `first_at < asOf` | One table, one filter | Counts on those pairs still include later events and later outcomes |
| B. Event filter plus written rules | Aggregate `matching.interaction_event` where `at < asOf`; ban snapshot columns by name | History is exact; rules are short enough to check in review | Outcome features need a lag; rules rely on review, not on code |
| C. Date everything | Rebuild outcomes and role status as of `asOf` from `Update` | No rules needed | The data is not there: 45 of 2,249 pre-asOf reached-client submissions match a dated status event |

## Choice

B.

**History.** Rankers get history from `loadHistoryBefore(asOf)`, which aggregates `matching.interaction_event` where `at < asOf`. This is event level, stricter than filtering pairs on `first_at`. Rankers never read counts from `matching.interaction`.

**Outcomes.** `PairHistory` carries no outcome fields. An outcome feature may use only submissions at least 60 days before `asOf`, or is left out.

**Banned as features.** Role snapshot columns: `statusInternal`, `updatedAt`, `totalSharedWithClient`, `rejectionsLog`, `internalEvaluation`, `rolePriority`, `isAcceptingNewSubmissions`, `indepRecruiters`, and `createdAt`. Also `User.priorityOpportunities_fk_Role`. `RateAdjustment` only with `createdAt < asOf`.

**Undated snapshots.** The priority list (516 pairs, 111 recruiters, 77 roles) is a leak in the holdout. If it is run, it is a reference row marked † and kept out of the comparison. Preferences are also undated and are allowed: they are stated, not behaviour.

**Squad's matcher.** `AI_WORKFLOW` applications and `INVITE_CANDIDATE` tasks are never labels. A ranker that uses them as features before `asOf` must say so. At role level they only define the candidate set (decision 0003).

**Import day.** Events flagged `imported` count as interest and never as recency. Popularity's 60-day window skips them.

**Harness guards.** These are in code, in `src/matching/eval/run.ts`:

- The harness builds each recruiter's candidate list, so every ranker sees the same list, passed in seeded-hash order.
- Results are re-sorted by score. Ties break on a seeded hash of the role id, never on the order a ranker returned.
- A candidate the ranker omits ranks last. A returned role outside the list is dropped and counted.

## Why

- The pair filter looks correct and is not, which is the worst kind of leak. Event-level history costs one extra table.
- Dating outcomes from `Update` was the first plan. It fails for the history period: most status events are from January 2026 onward.
- A named list of banned columns is quick to check in a PR. The contract carries the same list for the other threads.
- The tie-break guard is cheap. Role ids are random UUIDs (correlation with creation order is -0.05), so it guards against less than feared, and it still stops a ranker gaining from incidental order.

## Residual risks, accepted

- The candidate set knows which roles are live in the window. Same for every ranker (decision 0003).
- A role with no history before `asOf` is recognisably new. The existing-only table shows results without those roles.
- Role text edited after `asOf` is read as it stands today.
- A preference may have been set after 1 Jan.
