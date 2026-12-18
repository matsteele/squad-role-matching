# hybrid-results-and-ablation: how the hybrid ranker does, and why

State: results. Raised 18 Dec 2026, rewritten after the leakage review.

## Headline (242 roles that existed at 1 Jan; Squad's own roles excluded)

R@10 / NDCG@10 on the holdout (1 Jan to 9 Mar 2026), `npm run eval`.

| Ranker | Strong (dashboard submits, saves) | Any |
| --- | --- | --- |
| **Hybrid (shipped)** | **0.202 / 0.131** | **0.270 / 0.181** |
| Semantic-only | 0.166 / 0.083 | 0.181 / 0.119 |
| Popularity | 0.175 / 0.102 | 0.378 / 0.274 |
| Random (one seeded order; the average order scores 0.049 and 0.056) | 0.081 / 0.039 | 0.108 / 0.059 |
| Control: longest description first | 0.158 / 0.093 | 0.176 / 0.116 |

**Plainly:** the hybrid **loses to popularity on "any"**. Its leads over popularity on "strong" and over semantic-only on both labels are within chance. It beats random on both.

Hybrid minus the other ranker, mean and 95% interval, paired bootstrap over recruiters (`npm run eval -- --existing-only --json`):

| Against | Strong (39 recruiters) | Any (61 recruiters) |
| --- | --- | --- |
| Popularity | 0.026 (-0.085 to 0.138) | **-0.108 (-0.208 to -0.011)** |
| Semantic-only | 0.036 (-0.097 to 0.163) | 0.089 (-0.010 to 0.188) |
| Longest description first | 0.044 (-0.094 to 0.181) | 0.094 (-0.002 to 0.191) |
| Random | **0.121 (0.014 to 0.232)** | **0.162 (0.068 to 0.257)** |

Stated preferences move the hybrid's scores most (37% of the spread across the tested lists), although ranking on preferences alone does no better than random.

On the all-roles table (295 roles, 483 of 742 positives on roles created after 1 Jan) it beats popularity, 0.148 strong and 0.160 any against 0.074 and 0.115. Ranking by description length alone scores 0.082 strong and 0.254 any there, so the hybrid does not lead that table on "any", and the table is not evidence of personal fit. Description text is as of the dump, so longer text may simply mark roles that became active in the test window.

## What changed since the first version

- The first headline (0.521) was invalid. Three of Squad's own roles, created 29 to 31 Dec and picked by 40 to 74 recruiters each, carried it through two "freshness" features (`role_new`, `role_reach`); on the all-roles table `role_new` flagged roles that only appear inside the test window. Squad's roles are now excluded everywhere (`matching.excluded_role`) and both features are gone.
- Semantic features come from the shared index (`src/matching/semantic`), which mean-centres role vectors. `sem_profile` is now the largest fit coefficient.
- Training snapshots use existing roles only (`loadHoldout({ existingOnly: true })`), matching the headline table. Training on all window roles gave popularity a negative weight and scored 0.000 on existing roles.
- Comp is dropped from the shipped model, partly because `comp_missing` may track role age and current status. Its effect on the holdout had already been seen when that was decided: 0.226 any with comp, 0.270 without. The December check is mixed: dropping comp helps on existing roles (0.383 to 0.478) and hurts on all roles (0.314 to 0.251). Read 0.270 as slightly optimistic.

## Check without the holdout (train Oct and Nov 2025, test Dec 2025; `npm run train -- --validate`)

| Ranker | Existing roles, R@10 any | All roles, R@10 any |
| --- | --- | --- |
| Hybrid (shipped, no comp) | 0.478 | 0.251 |
| Hybrid with comp | 0.383 | 0.314 |
| Popularity | 0.309 | 0.112 |
| Random | 0.234 | 0.248 |

In December the hybrid beats popularity on existing roles. It does not hold up in January to March.

## Why popularity wins the headline

- Popularity's 60-day window skips import-day events, so in the Oct and Nov training snapshots it is nearly empty and the model cannot learn its weight (coefficient +0.07). Removing it still costs the most on the headline table, so the signal is real; the training data just cannot see it.
- Fit features (skills, company, preferences) are learned on few, import-dated recruiters. In the ablation, removing them raises holdout recall, a sign they do not transfer; that was read off the holdout, so it is not acted on.
- `saved_before` has no weight; it only supplies a reason. Track record adds little (60-day outcome lag on import-dated history).
- Blending in expected performance (β = 0.5, 1) changes little on existing roles and costs recall on all roles.

## Next, if there were another day

1. Train on later snapshots (Dec 2025 onwards, with a later holdout) so popularity has real history to learn from.
2. Tune feature groups on a validation month, then run the holdout once.
3. Consider popularity × fit: rank the popular roles by fit, rather than learning one weight for both.

Reproduce with `npm run train -- --ablation` and `npm run train -- --validate`.
