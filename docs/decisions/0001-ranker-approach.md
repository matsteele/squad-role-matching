# ranker-approach: semantic match or a prediction model

State: built, Mat to confirm. Decider: Mat Steele. Raised 18 Dec 2026.

Two counts below were corrected after this was written. The 9,041 pairs include matcher output; the graded label has 7,359 pairs (decision [0002](0002-interest-label-grades.md)). None of the 25 free-text preferences describes a kind of role: 23 are blank lines. The eval has since run: see [0303](0303-hybrid-results-and-ablation.md).

## Context

The brief asks for roles a recruiter "would be interested in and perform well on." That is two targets. It also asks for "new roles," so the ranker must score roles with no history.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Semantic match | Embed recruiter and role text, rank by cosine similarity | New roles; no training; easy to demo | Ignores performance; recruiter text is thin (25 of 196 have free-text preferences); no way to tune or measure what matters |
| B. Prediction model on interactions | Collaborative filtering or a model trained on recruiter-role pairs alone | Uses the 9,041 worked pairs | New roles have no interactions, which is the exact use case; explanations are weak |
| C. Hybrid | Supervised ranker whose features include semantic similarity to the recruiter's own history, plus preferences, skills and track record | Both targets; new roles through content; each feature is a readable reason; weights are learned and measured | More moving parts; needs a label definition and an eval harness |

## Recommendation

C. The data decides it: 9,041 recruiter-worked pairs (median 56 per recruiter) is enough to learn weights, and 80 open roles that are mostly new is a content problem. Semantic similarity becomes one feature, computed against the roles a recruiter actually worked rather than their profile text. Start with logistic regression: on this data size it is hard to beat, and its coefficients give the explanations directly.

The eval table settles it in the demo: semantic-only against the full model on the same holdout.
