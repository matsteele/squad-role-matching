# embeddings-recruiter-profile: how a recruiter is represented for semantic similarity

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Decision [0001](0001-ranker-approach.md) compares a role against the roles a recruiter worked, not against their profile text. That needs a rule for turning past roles into a recruiter representation, and a rule for scoring a candidate role against it.

History comes from `loadHistoryBefore(asOf)`: events in `matching.interaction_event` with `at < asOf` (decision [0004](0004-as-of-history-and-leakage-rules.md)). 86 recruiters have history before 2026, with a median of 58 roles. 37 of the 111 test recruiters have none.

## Options: the profile

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Grade-weighted mean | Normalized weighted mean of past role vectors. Strong (dashboard submission or save) 2, weak (untagged application) 1 | One query; same grades as the interest label (decision [0002](0002-interest-label-grades.md)) | Says nothing about how the submission went |
| B. Outcome weights | Interview > reached client > submitted > saved | Leans the profile toward roles that went well | Outcome flags are dump-time and undated, so they would carry test-period results into the profile |
| C. Outcome bonus with a 60-day lag | A plus a bonus for outcomes on submissions at least 60 days before `asOf` | Leak-free outcomes | A second query; profiles shift between training cutoffs for reasons unrelated to taste |
| D. Embed free-text preferences | A vector from what the recruiter wrote | Works with no history | 25 of 196 recruiters have any text |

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
- 41 test positives are roles saved before the holdout. Without the exclusion each would score 1.0 against itself, which is a "you saved this" signal, not similarity.
- A reason that says "where you reached the client" would state an undated fact. "Submitted to" and "saved" are dated events before `asOf`.
- Semantic-only is not a cold-start answer. For 37 of 111 test recruiters it has nothing to say, and the harness's tie-break orders their list. The hybrid's preference features cover those recruiters.
- Registering both scores costs one line and lets the eval choose.

## Eval result (18 Dec 2026, holdout from 1 Jan 2026)

Raw embeddings did not work. `semantic` (centroid) scored below random on the 245 existing roles (R@10 any 0.029 vs 0.067). Every role embedding shares a large common component. A recruiter with broad history gets a centroid near the corpus mean, so the score rewards generic roles. The fix is to subtract the mean role vector and renormalize before scoring (`centerVectors`, on by default in `loadSemanticIndex`).

| Ranker | R@10 strong, 299 roles | R@10 any, 299 roles | R@10 strong, 245 existing | R@10 any, 245 existing |
| --- | --- | --- | --- | --- |
| popularity | 0.052 | 0.095 | 0.080 | 0.142 |
| random | 0.045 | 0.062 | 0.075 | 0.067 |
| semantic, raw vectors | 0.068 | 0.043 | 0.034 | 0.029 |
| semantic, centered (registered) | 0.105 | 0.131 | 0.277 | 0.334 |
| semantic-nearest, centered | 0.042 | 0.039 | 0.056 | 0.067 |

Recruiters with pre-asOf history only (74 and 67): centered centroid R@10 any 0.183 on 299 roles and 0.48 on 245 existing roles, against popularity's 0.062 and 0.120. Recruiters with no history (37) score 0 throughout, as designed.

Centroid beats nearest. With a median of 58 past roles, almost every candidate has some close past role, so the maximum flattens out. The centroid captures what a recruiter works on.

Checks on a result this large. The centering mean taken only over the 484 roles created before `asOf` scores higher (0.632 strong on existing roles, recruiters with history), so the mean is not the leak. History comes from `loadHistoryBefore(asOf)` (strict `<`). A candidate role is excluded from its own profile. About a third of test positives are at a company the recruiter worked before, so company repeat is part of the signal but not all of it. The residual risk is role text read as of the dump ([0004](0004-as-of-history-and-leakage-rules.md)). Flagged for review in the PR.

## Follow-ups

- Outcome bonus with a 60-day lag (option C), if the hybrid shows outcomes carry signal.
- Preference-text vectors for recruiters with no history (option D).
- Recency decay on past roles. None in this version.
- Report semantic metrics split by recruiters with and without history.
