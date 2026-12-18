# signal-tests: do cleaner role text or candidate fit improve the hybrid?

State: run, nothing adopted. The shipped model stays. Decider: Mat Steele. Raised 18 Dec 2026, after the recruiter call.

## Result

**Neither change is a clear win, so the model did not change.** Removing the error text makes almost no difference. Candidate fit helped in December and did not hold up in January to March.

Recall@10, January to March, 242 existing roles, 39 recruiters with strong picks and 61 with any. Differences are against the shipped model, with a 95% interval.

| Variant | Strong | Any | Difference, strong | Difference, any |
| --- | --- | --- | --- | --- |
| Shipped | 0.202 | 0.270 | | |
| 1a. Error text removed | 0.202 | 0.278 | 0.000 (0.000 to 0.000) | 0.008 (0.000 to 0.025) |
| 1b. Company removed | 0.202 | 0.249 | 0.000 (0.000 to 0.000) | -0.021 (-0.046 to -0.002) |
| 2. Candidate fit | 0.158 | 0.203 | -0.044 (-0.138 to 0.046) | -0.067 (-0.139 to 0.000) |
| 1b and 2 together | 0.158 | 0.199 | -0.044 (-0.138 to 0.046) | -0.071 (-0.141 to -0.003) |
| Candidate fit on its own | 0.044 | 0.050 | | |
| Average random order | 0.049 | 0.056 | | |

December check, 88 existing roles, 8 recruiters with strong picks and 58 with any:

| Variant | Strong | Any | Difference, strong | Difference, any |
| --- | --- | --- | --- | --- |
| Shipped | 0.420 | 0.478 | | |
| 1a. Error text removed | 0.420 | 0.481 | 0.000 (0.000 to 0.000) | 0.002 (-0.008 to 0.014) |
| 1b. Company removed | 0.483 | 0.437 | 0.063 (0.000 to 0.188) | -0.041 (-0.099 to 0.004) |
| 2. Candidate fit | 0.608 | 0.556 | 0.188 (0.000 to 0.438) | 0.077 (0.002 to 0.155) |
| 1b and 2 together | 0.733 | 0.549 | 0.313 (0.063 to 0.625) | 0.071 (-0.019 to 0.162) |

Candidate fit against its shuffled version, strong: December 0.241 (0.034 to 0.494), January to March 0.017 (-0.064 to 0.108). In December it mattered whose candidates they were. In the test window that cannot be shown.

On all 295 roles no variant beats the shipped model on strong, and the only interval that touches a gain is both changes together on any: 0.032 (0.000 to 0.066).

## What it means

- **The error text is a data fault, not a ranking problem.** Fix it when role text is next rebuilt. The company's name and description help slightly on any, so they stay.
- **Candidate fit is not ready to rank or to explain a role.** In January to March it ranks no better than chance on its own.
- **December alone would have misled us.** It had 8 recruiters with strong picks.

## Why candidate fit did not hold up (looked at after the scores)

The cause is not known. Two explanations were checked and neither fits.

- **Copying Squad's matcher.** The December gain would then sit only on picks where the candidate was already on file. It appears on both kinds (0.562 on file, 0.470 added that day), and both fall to chance in January to March (0.011 and 0.046).
- **Roles without skills.** Every pick in both windows is on a role that lists skills.

The test window is also a harder list: 242 roles against 88, and only 76 appear in both.

## Next

Repeat the candidate-fit test once Squad logs what recruiters were shown and passed on, over several months.

Reproduce: `npx tsx scripts/signal-tests.ts`, and `--why` for the follow-up. Neither writes to the database. New role vectors are cached in `data/`, which is not committed.

## Context

Two weaknesses could be tested with data Squad already has.

- **Role text.** 447 of 537 role vectors were built from text that includes an error message stored in Squad's company overview field.
- **Candidate fit.** The person on the recruiter call said a new role makes them think of someone they know. The model does not look at a recruiter's own candidates.

## What is tested

Each variant retrains the shipped model (same features, snapshots and regularization) and changes one thing.

| Variant | Change |
| --- | --- |
| Shipped | None. Must reproduce 0.202 / 0.270 |
| 1a. Error text removed | Company overview skipped when it is an error message |
| 1b. Company removed | No company name, segment or overview in the role text |
| 2. Candidate fit | Two added signals: the best skill match among the recruiter's candidates who fit the role's country, and how many of them have at least half of the role's skills |
| 2, shuffled | The same, with each recruiter given another recruiter's candidates. 10 shuffles |
| 1b and 2 together | Both changes |

Candidates count only if they were added to Squad before the ranking date. Location is compared by country, not city. A candidate whose country cannot be read from the text does not count as a fit.

## Rules, written before any score was seen

- Trained on October to December 2025 and tested on 1 January to 9 March 2026, on roles that existed at 1 January. Trained on October and November and tested on December as a second check.
- **A clear win:** recall@10 beats the shipped model with a 95% interval that excludes zero (paired bootstrap over recruiters) in the January to March test, and is not lower in December.
- **Role text** may win on strong or on any.
- **Candidate fit** may win on strong only. About 73% of the untagged December submissions were for candidates added more than a day before, which is also how Squad's matcher behaves, so a gain on "any" could be the matcher's own pattern.
- Candidate fit must also beat its shuffled version. Otherwise it only says that some roles are easy to fill.
- No variant is tuned after the scores are seen. The demo and its stored weights do not change in this test.

## Limits known in advance

- The January to March window has already been used to judge earlier choices.
- It holds 39 recruiters with strong picks and 61 with any, so only large gains can show.
- Candidate skills and locations are read as they stood on 9 March 2026.
