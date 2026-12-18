# matcher-signal: do Squad's AI matches help rank roles for a recruiter?

State: run, cannot tell. Nothing adopted; the shipped model stays. Decider: Mat Steele. Raised 18 Dec 2026.

## Result

**Cannot tell, for both tests.** The differences lean positive on existing roles, but too few picks had a match beforehand to separate that from chance. Nothing was added to the model.

Recall@10 on strong picks, roles that existed at the ranking date. Differences have 95% intervals.

| | Test 1: the link | Test 2: link and fit score |
| --- | --- | --- |
| Tested on | 1 January to 9 March, 242 roles | 15 February to 9 March, 226 roles |
| Recruiters, strong picks | 39, 114 | 29, 50 |
| Comparison model | 0.202 | 0.203 |
| With matches | 0.228 | 0.313 |
| Shuffled matches, mean of 10 | 0.204 | 0.209 |
| Matches alone, no model | 0.128 | 0.417 |
| Chance | 0.048 | 0.059 |
| With matches minus comparison | 0.026 (0.000 to 0.077) | 0.111 (-0.026 to 0.259) |
| With matches minus shuffled | 0.023 (-0.019 to 0.086) | 0.104 (-0.030 to 0.246) |
| Recruiters better, worse than comparison | 1, 0 | 6, 2 |

The comparison model is the shipped one in test 1, and the same model retrained on 1 to 14 February in test 2. December check for test 1: 0.420 with and without matches, on 8 recruiters.

On all roles, including new ones, the lean goes the other way: test 1 0.148 to 0.147 (66 recruiters), test 2 0.243 to 0.188 (42 recruiters, difference -0.055, -0.168 to 0.053).

## What it means

- **Test 1 rests on one recruiter.** Only 7 of 114 picks had a match before the window.
- **Test 2 is the one worth repeating.** Sorting by matches alone scored 0.417 on existing roles, above the model. That comparison was not in the rules, has no interval, covers 29 recruiters, and reverses on all roles (0.177 against 0.243). It is a reason to test again, not a result.
- **Matches stay out of the label.** A match is Squad's suggestion, not a recruiter's choice.
- Whether recruiters were shown these matches is not recorded. If they were, a pick after a match could be the match working as a prompt, not a sign of interest.

## Next

Repeat test 2 when there are several months of fit scores, with a log of which matches each recruiter saw.

Reproduce: `npx tsx scripts/matcher-tests.ts`. It writes nothing to the database.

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
