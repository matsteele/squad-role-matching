# signal-tests: do cleaner role text or candidate fit improve the hybrid?

State: rules set, not run. Decider: Mat Steele. Raised 18 Dec 2026, after the recruiter call.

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
