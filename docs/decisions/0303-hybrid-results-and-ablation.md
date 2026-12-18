# hybrid-results-and-ablation: what the hybrid ranker's signal is

State: results, open for Mat. Raised 18 Dec 2026 (career.41.3.3).

## Context

The hybrid logistic ranker (decisions 0301, 0302) is trained on Oct, Nov and Dec 2025 snapshots and tested on 1 Jan to 9 Mar 2026 through `npm run eval`. Reproduce the ablation with `npm run train -- --ablation`.

## Two fixes found while measuring

1. **Centre features on each recruiter's list.** The first fit pooled raw features across recruiters and learned between-recruiter differences: `sem_profile` separated picks well within a recruiter (AUC 0.65 to 0.78) yet took a negative coefficient. Subtracting the list mean from every feature, in training and at rank time, fixed the signs. R@10 any on all roles went from 0.064 to 0.139.
2. **Tell new roles from unpopular ones.** Most positives are roles nobody had worked yet, and those always had popularity 0, so the model learned "unpopular is good". Two features fix this, both from events before `asOf`: `role_new` (no recruiter has touched the role) and `role_reach` (distinct recruiters ever). R@10 any went from 0.139 to 0.290.

## Results (R@10 / NDCG@10, "any" label; "strong" in the eval output)

| Ranker | All 299 live roles | 245 roles that existed at 1 Jan |
| --- | --- | --- |
| **Hybrid, full** | **0.290 / 0.221** | **0.521 / 0.385** |
| minus semantic | 0.306 / 0.266 | 0.508 / 0.467 |
| minus track record | 0.295 / 0.221 | 0.533 / 0.359 |
| minus preferences | 0.280 / 0.216 | 0.539 / 0.389 |
| minus skills + company | 0.234 / 0.165 | 0.523 / 0.369 |
| minus comp | 0.251 / 0.177 | 0.467 / 0.329 |
| minus popularity group (recent, reach, new) | 0.138 / 0.106 | 0.118 / 0.058 |
| minus freshness (`role_new`, `role_reach`) | 0.139 / 0.110 | 0.082 / 0.045 |
| freshness only | 0.126 / 0.084 | 0.509 / 0.307 |
| semantic features only | 0.043 / 0.035 | 0.038 / 0.019 |
| Hybrid, β = 0.5 (performance blended in) | 0.253 / 0.188 | 0.399 / 0.292 |
| Hybrid, β = 1 | 0.212 / 0.163 | 0.315 / 0.235 |
| Popularity baseline | 0.095 / 0.088 | 0.142 / 0.118 |
| Preferences baseline | 0.033 / 0.031 | 0.040 / 0.030 |
| Random | 0.062 / 0.047 | 0.067 / 0.044 |

## What it says

- The hybrid beats every baseline and the semantic-only model on both tables. The embeddings thread's own semantic-only ranker had not merged at the time of writing; "semantic features only" is the same embeddings put through this model.
- **Freshness carries most of the lift.** Recruiters pick roles few others have worked. On existing roles, freshness alone reaches 0.509 of the full model's 0.521. Content and fit add on top for new roles (all-roles table: 0.126 alone, 0.290 combined).
- **Semantic similarity is weak on its own here** (below random at the top of the list), and removing it slightly raises recall while lowering the NDCG of strong labels. Track record adds little because of the 60-day outcome lag and import-dated history. Skills and company matter most among the fit features.
- **Blending in expected performance costs interest recall** (β = 1 loses about a quarter). That is the price of ranking for "will do well", which this eval does not reward.

## Check without the holdout

The two fixes above were chosen after seeing holdout numbers, so the design was re-checked on data the holdout never touches: train on Oct and Nov 2025, test on Dec 2025 (`npm run train -- --validate`). R@10 any:

| Ranker | All 115 live roles | 89 existing roles |
| --- | --- | --- |
| Hybrid, full | 0.550 | 0.478 |
| minus freshness | 0.521 | 0.464 |
| minus semantic | 0.547 | 0.345 |
| minus comp | 0.501 | 0.502 |
| Popularity | 0.111 | 0.309 |
| Random | 0.230 | 0.230 |

The hybrid beats both baselines in December as well. Freshness helps less there and semantic similarity helps more, so the holdout's freshness effect is real but probably inflated. `comp` is mixed (it helps on all roles and hurts a little on existing ones). It stays for now: the plan reviewer noted that `comp_missing` may track role age and current status, and dropping it is the conservative option. No significance test was run; the December pool is small (58 to 81 recruiters).

## Caveats Mat should weigh

- **Freshness may be partly Squad's own matcher.** New roles get pushed to recruiters by the AI workflow, and the "any" label includes untagged submissions before 27 Jan, which may be AI-driven. The strong-label column (dashboard submits and saves only) shows the same pattern (0.498 against popularity's 0.080 on existing roles), so the effect is not only that.
- **Candidate-set interaction.** A role counts as a candidate because it is live in the test window. A role with low reach that is live in the window was probably just opened, so the eval may overstate freshness compared with serving today's 80 open roles.
- `maxCompensation` is a snapshot column (today's value), kept by default; `comp_missing` is a strong negative (roles without a comp figure get fewer picks).

## Choice

Ship the full model for the demo with β = 0. Present freshness as the main finding, with the semantic and fit features as the reason layer that explains *which* fresh roles suit a recruiter.
