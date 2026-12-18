# logistic-model-and-reasons: model family and where reasons come from

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026 (career.41.3.3).

## Context

The ranker must explain each result with facts (FR2, NFR2) and be built today. About 60k training rows and 13 features.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Logistic regression | Standardized features, L2, Newton solver in plain TypeScript | Coefficients read as "what matters"; per-result contributions are exact; no dependency | Misses interactions between features |
| B. Gradient-boosted trees | LightGBM or similar | Interactions, non-linear effects | A Python or native dependency; reasons need SHAP; harder to defend in a demo |

## Choice

A. A result's reasons are its largest positive feature contributions: coefficient × (value − training mean) ÷ training std, the log-odds this feature adds over an average role. Features sum into groups (semantic, skills, company, track record, preferences, popularity), each group becomes at most one reason, and the top three positive groups are shown. The text is a template over facts carried with the features (a past role's title and company, overlapping skill names, matched preferences, counts). No model writes the facts.

Expected performance enters through `track_similar` (smoothed reach-client rate on the recruiter's most similar past roles). The ranking score is log P(interest) + β · ln(track_similar). β = 0 is the headline (the eval measures interest); β = 0.5 and 1 are in the ablation to show the trade-off.

## When boosting would be justified

If a boosted model beats the logistic one by more than about 2 points of NDCG@10 on the holdout, and reasons can still be derived (SHAP values per group). Not built today.

## Why

- With this many rows and features, logistic regression is hard to beat, and its contributions are the explanation rather than an approximation of it.
- Plain TypeScript keeps the eval script and the UI on the same code with no new dependency.
