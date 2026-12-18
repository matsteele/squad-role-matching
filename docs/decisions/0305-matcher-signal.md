# matcher-signal: do Squad's AI matches help rank roles for a recruiter?

State: rules set, not run. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Squad's AI matcher writes a row in `CandidateApplication` (`applicationOrigin = AI_WORKFLOW`) when it links a candidate to a role. Those 53,182 rows are not a recruiter's choice, so they stay out of the label. They could still be a signal: the matcher linked one of this recruiter's candidates to this role, and sometimes scored the fit.

## What the data allows, counted before any score

| | Strong picks | Recruiters | Picks with a matcher row before the window | Picks with a fit score before it |
| --- | --- | --- | --- | --- |
| December | 21 | 8 | 2 | 0 |
| 1 January to 9 March | 114 | 39 | 7 | 0 |
| 1 to 14 February | 72 | 24 | 11 | 10 |
| 15 to 28 February | 42 | 25 | 18 | 18 |
| 1 to 9 March | 9 | 8 | 2 | 2 |

- 17,375 of the 48,977 rows that count here carry the import date, 22 September 2025. They existed by then, so they can be used as "before the ranking date". Nothing here uses how recent a match is.
- Fit scores start on 20 January 2026, so the October to December training months have none.

## What is tested

Each variant retrains the same model on the same rows and adds signals. Only matcher rows dated before the ranking date count. A fit score is dated by when it was made.

**Test 1, the link.** Trained on October to December, tested on 1 January to 9 March, with December as a second check, as in [0304](0304-signal-tests.md). Added signals: whether the matcher linked any of the recruiter's candidates to the role, and how many.

**Test 2, the fit score.** Trained on 1 to 14 February, tested on 15 February to 9 March. March alone has 9 strong picks, too few to test on. Added signals: the link signals, plus the best fit score. The comparison is the same model retrained on those two weeks without them.

Both tests include a shuffled version, where each recruiter gets another recruiter's matches. 10 shuffles.

## Rules, written before any score was seen

- Judged on strong picks only, recall@10, on roles that existed at the ranking date.
- **A clear win:** beats the comparison model and the shuffled version, both with 95% intervals that exclude zero (paired bootstrap over recruiters). Test 1 must also not be lower in December.
- **No gain:** not a win, and the upper end of the interval against the comparison model is below 0.05.
- **Cannot tell:** anything else.
- No variant is tuned after the scores are seen. The shipped model, its weights and the demo do not change.
