# Decision register

| Id | Decision | State |
| --- | --- | --- |
| [ranker-approach](0001-ranker-approach.md) | Hybrid supervised ranker with semantic similarity as a feature | Recommended, open |

Defaults recorded in [`../design.md`](../design.md#decisions) until each needs its own record.
| [demo-compare](demo-compare.md) | Demo centers on a side-by-side compare of two rankers | Default, Mat to confirm |
| [demo-candidates](demo-candidates.md) | Rank open roles minus those already submitted to; saved roles stay, marked | Default, Mat to confirm |
| [demo-reasons](demo-reasons.md) | Each reason names a concrete fact from the data | Default |
| 0002 interest-label-grades | Graded interest label: strong, weak, excluded | Eval thread, Mat to confirm |
| 0003 holdout-and-candidate-set | Time split and which roles count as open at test time | Eval thread, Mat to confirm |
| 0004 as-of-history-and-leakage-rules | Event-level as-of rule; banned snapshot columns | Eval thread |
| 0005 ranker-registration | Rankers export from `src/matching/<dir>/ranker.ts` | Eval thread |
