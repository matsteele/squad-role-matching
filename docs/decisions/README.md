# Decision register

| Id | Decision | State |
| --- | --- | --- |
| [0001 ranker-approach](0001-ranker-approach.md) | Hybrid supervised ranker with semantic similarity as a feature | Chosen |
| [0002 interest-label-grades](0002-interest-label-grades.md) | Graded interest label: strong, weak, excluded | Chosen |
| [0003 holdout-and-candidate-set](0003-holdout-and-candidate-set.md) | Time split and which roles count as open at test time | Chosen |
| [0004 as-of-history-and-leakage-rules](0004-as-of-history-and-leakage-rules.md) | Event-level as-of rule; banned snapshot columns | Chosen |
| [0005 ranker-registration](0005-ranker-registration.md) | Rankers export from `src/matching/<dir>/ranker.ts` | Chosen |
| [0301 hybrid-training-set](0301-hybrid-training-set.md) | Train on monthly snapshots built by the eval's own holdout code, existing roles only | Chosen |
| [0302 logistic-model-and-reasons](0302-logistic-model-and-reasons.md) | Logistic regression; reasons are the largest feature contributions | Chosen |
| [0303 hybrid-results-and-ablation](0303-hybrid-results-and-ablation.md) | How the hybrid does against the baselines and controls | Results |
| [0304 signal-tests](0304-signal-tests.md) | Cleaner role text and candidate fit, tested against the shipped hybrid | Nothing adopted |
| [0305 matcher-signal](0305-matcher-signal.md) | Squad's AI matches as a ranking signal, tested against the shipped hybrid | Cannot tell, nothing adopted |
| [0306 page-order](0306-page-order.md) | Newest first against the hybrid on weekly lists, and own profile against others' | Past picks cannot tell; the model stays |
| [embeddings-role-text](embeddings-role-text.md) | One vector per role; comp, location and priority left out of the text | Chosen |
| [embeddings-recruiter-profile](embeddings-recruiter-profile.md) | A recruiter is the grade-weighted mean of their past roles | Chosen |
| [demo-compare](demo-compare.md) | Demo centers on a side-by-side compare of two rankers | Replaced: one list with match facts |
| [demo-candidates](demo-candidates.md) | Rank open roles minus those already submitted to; saved roles stay, marked | Chosen |
| [demo-good-match](demo-good-match.md) | A bookmarked role counts as the recruiter's own history | Chosen, untested |
| [demo-alerts](demo-alerts.md) | Alerts are drafted then set, each keeps its own level, filters, weight factors and weights; a bell replays which roles they would have raised | Chosen, untested |
| [demo-pins](demo-pins.md) | Weight factors add to the score of matching roles; filters hide the others | Chosen, untested |
| [demo-settings](demo-settings.md) | A recruiter sets how much each signal counts for their own list (off, less, normal, more) | Chosen, untested |
| [demo-reasons](demo-reasons.md) | Each reason names a concrete fact from the data | Chosen |
| [demo-fact-answers](demo-fact-answers.md) | One plain question per match fact, answered Yes or No | Chosen, untested |
| [demo-popularity](demo-popularity.md) | What popularity did to a role's place, one role at a time on the chart and in words on every card | Chosen, untested |
| [demo-sort](demo-sort.md) | Sorts never change scores; Company size* replaces Company A to Z with invented, labelled numbers | Chosen, untested |

Other defaults are listed in [`../design.md`](../design.md#decisions) until each needs its own record.
