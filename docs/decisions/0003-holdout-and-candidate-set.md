# holdout-and-candidate-set: what the offline eval ranks and how it scores

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

The eval hides the future and asks each ranker to predict it. That needs a cut date, a set of roles to rank, a rule for what counts as a hit, and a metric.

The hard part is the role set. The dump has no history of role status. `Role.statusInternal` is today's value, and `Update` cannot rebuild it: status changes carry no from and to values, and 239 of the 299 candidate roles have no status event before 1 Jan 2026. So "roles open on 1 Jan" cannot be read from the data.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Matchmaking today | Roles with `statusInternal = 'Matchmaking'`: 80 roles | Same rule as the demo | Uses today's status; misses every role that closed since |
| B. Any activity in the window | Roles with any activity in the window, recruiter activity included: 342 roles | Covers everything | Partly defined by the labels it is scored on |
| C. Squad-side activity in the window | Roles with an `AI_WORKFLOW` application or a `ROLE_LIFECYCLE` update: 299 roles | Uses no recruiter labels; one list for every ranker | A "live in window" proxy: it knows a role will be live |
| D. Rebuild status from `Update` | Replay status events to 1 Jan | The true answer, if the data allowed it | Too sparse: 1,557 lifecycle events on about 166 roles |

## Choice

**Cut and window.** `asOf` is 1 Jan 2026. The test window runs from 1 Jan to 9 Mar 2026, the end of the dump. One ranking per recruiter.

**Candidate roles.** Option C: 299 roles (295 once Squad's own roles are excluded; see Results). At plan time it covered all 884 test pairs. The `AI_WORKFLOW` rule alone gives 288 roles; `Task` was dropped because it adds none.

**Per recruiter.** Remove roles the recruiter submitted to before `asOf`. Roles only saved before `asOf` stay in. This is the rule in `demo-candidates`, so demo and eval rank the same kind of list.

**Positives.** A role is a hit if the recruiter has an event on it in the window and it is in their list. Two label sets, from decision 0002: strong and any.

**Second table.** The same eval on the 245 roles that existed at `asOf` (`Role.createdAt < asOf`). Of the any-positives, 402 are on existing roles and 492 on roles created in the window.

**Metrics.** Recall@10, capped: hits divided by the smaller of 10 and the recruiter's positives, so a perfect ranker scores 1. NDCG@10 with binary gains. Both are averaged over recruiters with at least one positive in that label set. A seeded random ranker is the floor.

## Results so far

From `npm run eval` after excluding Squad's own roles (baselines only; semantic and hybrid results are in 0303). The existing-roles table is the headline.

| Table | Ranker | R@10 strong | NDCG@10 strong | R@10 any | NDCG@10 any | Coverage |
| --- | --- | --- | --- | --- | --- | --- |
| Existing 242 roles (headline) | popularity | 0.175 | 0.102 | 0.378 | 0.274 | 1.000 |
| Existing 242 roles (headline) | preferences | 0.042 | 0.033 | 0.032 | 0.025 | 0.557 |
| Existing 242 roles (headline) | random | 0.081 | 0.039 | 0.108 | 0.059 | 1.000 |
| All 295 roles | popularity | 0.074 | 0.049 | 0.115 | 0.102 | 1.000 |
| All 295 roles | preferences | 0.049 | 0.034 | 0.034 | 0.029 | 0.539 |
| All 295 roles | random | 0.041 | 0.031 | 0.058 | 0.044 | 1.000 |

Recruiters scored: 39 strong and 61 any on existing roles; 66 and 102 on all roles. Random is one seed, so read it as a floor with noise. Coverage is the share of scored recruiters the ranker separates at all: about half have a stated preference.

Squad's own roles are excluded (18 Dec 2026, after a leakage review). Six roles belong to Squad itself. Three of them (Product Engineer, Applied AI Engineer, Strategy and Ops) were created 29 to 31 Dec 2025 and drew 74, 45 and 40 recruiters in January: Squad hiring through its own network, not role fit. Before the exclusion, 41 of 102 recruiters had only these roles as positives. `db/interaction.sql` writes them to `matching.excluded_role`, and they are dropped from labels, history and every candidate set. The existing-roles table becomes the headline; claims about new roles need a rolling asOf.

## Why

- C is the only option that is both free of labels and complete. A depends on today, B on the answer, D on data that is not there.
- The proxy leaks one thing: that a role will be live in the window. Every ranker gets the same list, so the comparison holds. Absolute recall is higher than a 1 Jan deployment would see, and the write-up says so.
- More than half the positives are on roles born after `asOf` (54 roles). A ranker cannot be stopped from noticing that a role has no history, so the all-roles table is mostly a cold-start test. The existing-only table shows the other case.
- Stripping submitted roles avoids repeat hits. About half of saves never become a submission, so a save is not a reason to remove a role.
- Capped recall is needed because one recruiter has 42 positives.

## What could change

1. **Headline table.** The existing-roles table (242 roles once Squad's own are out) is the headline. The all-roles table stays as a secondary view.
2. **The proxy.** "Squad-side activity in the window" stands in for roles open at test time. A dated history of when roles opened and closed would replace it.
