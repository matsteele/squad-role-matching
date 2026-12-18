# embeddings-recruiter-profile: how a recruiter is represented for semantic similarity

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Decision [0001](0001-ranker-approach.md) compares a role against the roles a recruiter worked, not against their profile text. That needs a rule for turning past roles into a recruiter representation, and a rule for scoring a candidate role against it.

History comes from `loadHistoryBefore(asOf)`: events in `matching.interaction_event` with `at < asOf` (decision [0004](0004-as-of-history-and-leakage-rules.md)). 86 recruiters have history before 2026, with a median of 59 roles. 29 of the 61 headline test recruiters have none.

## Options: the profile

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Grade-weighted mean | Normalized weighted mean of past role vectors. Strong (dashboard submission or save) 2, weak (untagged application) 1 | One query; same grades as the interest label (decision [0002](0002-interest-label-grades.md)) | Says nothing about how the submission went |
| B. Outcome weights | Interview > reached client > submitted > saved | Leans the profile toward roles that went well | Outcome flags are dump-time and undated, so they would carry test-period results into the profile |
| C. Outcome bonus with a 60-day lag | A plus a bonus for outcomes on submissions at least 60 days before `asOf` | Leak-free outcomes | A second query; profiles shift between training cutoffs for reasons unrelated to taste |
| D. Embed free-text preferences | A vector from what the recruiter wrote | Works with no history | 25 of 196 recruiters have any text, and none of it describes a kind of role |

## Options: the semantic-only score

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| Centroid | Cosine between the role and the recruiter vector | Stable; one number per recruiter | A recruiter with two specialties averages to neither |
| Nearest | Highest cosine to any single past role | Handles several specialties; gives the reason directly | One odd past role can drive a match |
| Blend | Mean of the two | A middle ground | A third row to explain with no evidence yet |

## Choice

Profile: A. B is rejected. C and D are deferred.

Score: centroid and nearest are both registered as rankers (`semantic`, `semantic-nearest`). The eval decides the default. Blend is not registered.

**Self-match.** The candidate role is excluded from its own match. It is removed from the past-role set and from the centroid for that call.

**Reason.** The reason names the nearest past role with facts known at `asOf` only: "Similar to *{title}* at {company} (similarity 0.81), which you submitted to" or "which you saved".

**No history.** A recruiter with no past roles gets score 0 for every candidate and no reasons.

**Shared with the hybrid.** The index takes an optional weight function, so the hybrid can use the same profile with its own weights.

## Why

- Outcome weights look like a better profile and are a leak. A pair first touched in December can reach a client in February, and the flag shows it.
- The lagged bonus is leak-free but costs a query and a judgment call on weights. The hybrid learns outcome weights from data, which is the better place for them.
- Some test positives are roles saved before the holdout (41 when this was decided, 6 with Squad's own roles excluded). Without the exclusion each would score 1.0 against itself, which is a "you saved this" signal, not similarity.
- A reason that says "where you reached the client" would state an undated fact. "Submitted to" and "saved" are dated events before `asOf`.
- Semantic-only is not a cold-start answer. For 29 of 61 headline recruiters (30 of 102 on all roles) it has nothing to say, and the harness's tie-break orders their list. The hybrid's preference features cover those recruiters.
- Registering both scores costs one line and lets the eval choose.

## Eval result (18 Dec 2026, corrected)

Semantic similarity is one input to the hybrid, not a ranker to ship alone. On the headline table it loses to popularity on "any" and is level with it on "strong".

R@10 on the holdout (1 Jan to 9 Mar 2026), Squad's own roles excluded, `npm run eval`:

| Ranker | Headline strong | Headline any | All roles strong | All roles any |
| --- | --- | --- | --- | --- |
| popularity | 0.175 | 0.378 | 0.074 | 0.115 |
| random | 0.081 | 0.108 | 0.041 | 0.058 |
| semantic | 0.166 | 0.181 | 0.118 | 0.133 |
| semantic-nearest | 0.101 | 0.181 | 0.055 | 0.045 |
| control: longest description first | 0.158 | 0.176 | 0.082 | 0.254 |
| control: shuffled profiles, mean of 10 (range) | 0.138 (0.101 to 0.172) | 0.147 (0.116 to 0.196) | 0.092 (0.072 to 0.114) | 0.085 (0.076 to 0.102) |

Headline = 242 roles that existed at 1 Jan, 61 recruiters (39 with a strong label). All roles = 295 roles, 102 recruiters (66 strong). `npm run eval` prints one of the ten shuffles.

**What the controls say**

- On the headline table semantic falls inside the shuffled range. Giving a recruiter someone else's history does about as well, so this table does not show personal fit.
- On the all-roles table semantic beats all ten shuffles on both labels. For the 72 recruiters with history it scores 0.175 any, against 0.107 for shuffles and 0.068 for popularity. That is where the personal signal shows: new roles, known recruiters.
- Description length alone matches semantic on the headline table and beats every ranker here on all roles, any label. Part of any content score may be "this role is fully written up". Compare every content-based ranker with this row.

**Correction.** The first version of this record reported 0.334 any against popularity's 0.142. That was an artefact of Squad's own roles: 41 of 102 recruiters had only those roles as positives, and they made up 68 of semantic's 94 top-10 hits. The review found no leak of later events into history.

**Centering.** Raw vectors score 0.066 any on the headline table, below random. Subtracting the mean role vector and renormalizing (`centerVectors`, on by default in `loadSemanticIndex`) gives 0.181. Centering was chosen after looking at this holdout, so the gain is optimistic until checked on another window.

**Company repeat.** 24 of 26 semantic hits on the headline table are at a company the recruiter had worked before. The role text names the company, so semantic overlaps with the hybrid's company feature.

## Follow-ups

- Outcome bonus with a 60-day lag (option C), if the hybrid shows outcomes carry signal.
- Preference-text vectors for recruiters with no history (option D).
- Recency decay on past roles. None in this version.
- Center on the mean of roles in recruiters' history instead of all 540. It scored higher on this holdout, so it needs a validation window before it is adopted.
- Control for description length before crediting content similarity.
