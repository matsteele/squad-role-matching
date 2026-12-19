# Part 1 design: recruiter-to-role matching

Status: built, 18 Dec 2026. Decider: Mat Steele. Decisions live in [`decisions/`](decisions/README.md).

## Organizing concept

A recruiter's history is their profile. Describe each role by its content, describe each recruiter by the roles they have worked and how those went, then rank open roles by two predictions: will this recruiter pick the role up, and will they do well on it. Content (text embeddings, skills, location) is what lets the model score a role nobody has touched yet.

## Requirements

| Id | Requirement |
| --- | --- |
| FR1 | Select a recruiter and see open roles ranked for them. |
| FR2 | Each recommended role shows the reasons it ranked, drawn from data (a past role it resembles, a stated preference it meets, the recruiter's track record on similar roles). |
| FR3 | Rank new roles with no recruiter activity, and recruiters with little history (fall back to stated preferences). |
| NFR1 | Measured offline: a time-based holdout with recall@10 and NDCG@10, compared with simple baselines. |
| NFR2 | No invented reasons. An LLM may phrase an explanation but never supplies a fact or a score. This version uses none. |
| NFR3 | Ranking one recruiter takes under a second (74 open roles, precomputed embeddings). Measured: 20 to 39 ms per recruiter in the eval. |
| NFR4 | Built and demoable within the onsite day. |

## What the data holds

Counts from the 9 Mar 2026 dump, restored locally. The interest counts come from `matching.interaction`, which leaves out Squad's own 6 roles.

| Quantity | Value | Why it matters |
| --- | --- | --- |
| Recruiters | 196; 82 state any preference, 67 a role type | Stated preferences cover fewer than half. None of the 25 free-text entries describes a kind of role. |
| Recruiter and role pairs with recruiter interest | 7,359 across 116 recruiters; median 44 roles each | The interest label: dashboard submissions, saves, and untagged applications before 27 Jan 2026. |
| Strong pairs (dashboard submissions and saves) | 649 across 81 recruiters | The label nobody can argue with, and too few to train on alone. |
| Pairs that reached the client, and an interview | 1,320 and 465 | The performance signal. The flags are undated. |
| Saved roles | 386 saves by 63 recruiters; 199 were also worked | Half of saves never turn into a submission. |
| Applications Squad's AI workflow created for recruiters' candidates | 49,005 | Not a recruiter choice. Left out of the label. |
| Untagged applications since 27 Jan 2026 | 7,043; 62% not started, 6.6% reached the client | They behave like matcher output, so they are left out too. |
| First application dated 22 Sep 2025 | About half of pairs | The import day. Order and recency before it are lost. |
| Roles | 540 total, 80 open (`statusInternal = Matchmaking`), 74 shown | Four open roles are Squad's own and two are placeholders. `isAcceptingNewSubmissions` is true on 539 of 540, so it cannot be the open filter. |
| Role content | 537 of 540 embedded; 395 with skills, 436 with a description | Enough text to represent nearly every role. |
| Candidate skills | 5,180 of 5,302 candidates (`allSkillsStructured`; `allSkills` holds 10) | Not used in Part 1. Matching a recruiter's candidates to roles was tested and not kept ([0304](decisions/0304-signal-tests.md)). |

## Decisions

| Id | Decision | State |
| --- | --- | --- |
| [ranker-approach](decisions/0001-ranker-approach.md) | Supervised ranker over interpretable features, with semantic similarity as one feature | Chosen |
| [interest-label](decisions/0002-interest-label-grades.md) | Strong = dashboard submission or save; weak = untagged application before 27 Jan 2026; the rest excluded | Chosen |
| [holdout](decisions/0003-holdout-and-candidate-set.md) | History before 1 Jan 2026, test to 9 Mar; headline on roles that existed at 1 Jan | Chosen |
| squad-roles | Squad's own 6 roles are never candidates, labels or history | Chosen |
| performance | The shipped ranking uses interest alone; blending in expected performance is measured in 0303 | Chosen |
| open-role-filter | Open = `statusInternal = 'Matchmaking'` | Chosen |
| explanation-source | Reasons are template sentences built from each feature's contribution to the score and the facts behind it. No language model is used ([demo-reasons](decisions/demo-reasons.md)) | Chosen |
| embedding-store | OpenAI `text-embedding-3-small` vectors in pgvector, in a separate `matching` schema. Comp, location and priority are [left out of the text](decisions/embeddings-role-text.md) | Chosen |
| data-access | Plain SQL through `postgres`, no ORM introspection of the 27-table schema | Chosen |

## Pipeline

1. **Embed** each role once: title, company, role type, skills, requirements, description. Store in `matching.role_embedding`.
2. **Profile** each recruiter as the mean of the roles they worked or saved, strong picks counted twice.
3. **Filter** to open roles the recruiter has not submitted to. Saved roles stay, marked (in the demo, a recruiter's own bookmarks count the same way).
4. **Score** each pair on similarity to the profile and to the nearest past role, skill overlap, company worked before, track record on similar roles, stated preferences and recent popularity.
5. **Rank** with a logistic model trained on October to December 2025. Expected performance can be blended in but is off by default.
6. **Explain** with up to three of the largest feature contributions, each naming a fact: "Similar to Product Marketing Manager at Cosmos Labs, where 1 of your 6 submissions reached the client".

## Evaluation

History before 1 Jan 2026, test on 1 Jan to 9 Mar. For each recruiter, rank the roles available and check which ones they went on to work. Recall@10, `npm run eval`:

| Ranker | Purpose | Existing roles (242), strong | Existing, any | All roles (295), strong | All, any |
| --- | --- | --- | --- | --- | --- |
| Hybrid | The shipped ranker | 0.202 | 0.270 | 0.148 | 0.160 |
| Semantic only | The "semantic match" option on its own | 0.166 | 0.181 | 0.118 | 0.133 |
| Most popular | Floor | 0.175 | 0.378 | 0.074 | 0.115 |
| Stated preferences | What Squad could ship with no history | 0.042 | 0.032 | 0.049 | 0.034 |
| Random (one seeded order; the average order scores 0.049 / 0.056 and 0.045 / 0.049) | Chance | 0.081 | 0.108 | 0.041 | 0.058 |
| Longest description first | Control | 0.158 | 0.176 | 0.082 | 0.254 |

- On "any" for existing roles, popularity beats the hybrid by 0.108 (95% interval 0.011 to 0.208, paired bootstrap over 61 recruiters).
- On "strong" the two cannot be told apart: hybrid minus popularity is 0.026 (-0.085 to 0.138, 39 recruiters). The same holds for hybrid against semantic only, on both labels.
- The hybrid beats random on both labels.
- For all roles it beats popularity, and loses on "any" to a control that only sorts by description length. These numbers do not show that it is better on new roles.
- Stated preferences do no better than chance on existing roles.
- Some choices (dropping comp, centering the vectors, training on existing roles) were made after seeing holdout scores, so the hybrid's and semantic's numbers are optimistic until checked on a later window.

Details and the ablation: [0303](decisions/0303-hybrid-results-and-ablation.md).

### What past picks cannot show

On weekly lists (six weeks from 26 January, 52 recruiters, strong picks), newest first scores 0.555, popular in the last 14 days 0.502 and the hybrid 0.299. Newest first minus hybrid is 0.256 (0.096 to 0.412). In the one screenshot we have, Squad's page is sorted newest first, so past picks cannot separate "new" from "at the top". This does not show that sorting by fit is worse or better.

The hybrid does better with a recruiter's own profile than with other recruiters' profiles: 0.295 against 0.206, a gap of 0.089 (0.006 to 0.179). That is a small sign of something personal. Preferences are undated, so some may have been filled in after the picks. Details: [0306](decisions/0306-page-order.md).

## Recruiter call

Held on 18 Dec 2026. What it settled and what is still open: [next-version.md](next-version.md#what-the-call-settled-and-what-it-did-not). Nothing in Part 1 changed because of it.

## Not checked

- Any window other than December 2025 and January to March 2026.
- Whether newest first or fit is the better order. Past picks cannot say ([0306](decisions/0306-page-order.md)).
- Why description length predicts picks on new roles. Fully written roles may simply be the ones Squad promotes.
- Whether recruiters agree with the reasons shown. The recruiter call did not cover it.
