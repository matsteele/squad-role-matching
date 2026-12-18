# Part 1 design: recruiter-to-role matching

Status: draft, 18 Dec 2026. Decider: Mat Steele. Decisions live in [`decisions/`](decisions/README.md).

## Organizing concept

A recruiter's history is their profile. Describe each role by its content, describe each recruiter by the roles they have worked and how those went, then rank open roles by two predictions: will this recruiter pick the role up, and will they do well on it. Content (text embeddings, skills, location) is what lets the model score a role nobody has touched yet.

## Requirements

| Id | Requirement |
| --- | --- |
| FR1 | Select a recruiter and see open roles ranked for them. |
| FR2 | Each recommended role shows the reasons it ranked, drawn from data (a past role it resembles, a stated preference it meets, the recruiter's track record on similar roles). |
| FR3 | Rank new roles with no recruiter activity, and recruiters with little history (fall back to stated preferences). |
| NFR1 | Measured offline: a time-based holdout with recall@10 and NDCG@10, compared with simple baselines. |
| NFR2 | No invented reasons. An LLM may phrase an explanation but never supplies a fact or a score. |
| NFR3 | Ranking one recruiter takes under a second (80 open roles, precomputed embeddings). |
| NFR4 | Built and demoable within the onsite day. |

## What the data holds

Counts from the 9 Mar 2026 dump, restored locally.

| Quantity | Value | Why it matters |
| --- | --- | --- |
| Recruiters | 196 (67 with role preferences, 25 with free-text preference) | Stated preferences cover a third of recruiters. |
| Saved roles | 386 saves by 63 recruiters | Too few to train on alone. |
| Recruiter-to-role pairs with a recruiter submission | 9,041 across 117 recruiters; median 56 roles each | The real interest signal: what recruiters chose to work. |
| Applications created by Squad's AI workflow | 49,005 | Not a recruiter choice. Excluded from interest labels. |
| Recruiter submissions reaching the client | 3,866 of 60,870 (6.4%); 991 reached interviews | The performance signal, by recruiter and role type. |
| Roles | 540 total, 80 open (`statusInternal = Matchmaking`) | `isAcceptingNewSubmissions` is true on 539 of 540, so it cannot be the open filter. |
| Role content | 395 with skills, 436 with an enhanced JD | Enough text to embed nearly every role. |
| Candidate skills | 10 of 5,302 candidates | A "bench fit" signal from candidate skills is not available today. |
| Saved and also worked | 199 of 386 saves | Half of saves never turn into a submission: a save is a weak signal. |

## Decisions

| Id | Decision | State |
| --- | --- | --- |
| [ranker-approach](decisions/0001-ranker-approach.md) | Supervised ranker over interpretable features, with semantic similarity as one feature | Recommended, open |
| interest-label | Interest = recruiter submitted a candidate (not AI workflow) or saved the role | Default |
| open-role-filter | Open = `statusInternal = 'Matchmaking'` | Default |
| explanation-source | Reasons come from each feature's contribution to the score; an LLM only rewrites them in plain sentences | Default |
| embedding-store | OpenAI `text-embedding-3-small` vectors in pgvector, in a separate `matching` schema | Default |
| data-access | Plain SQL through `postgres`, no ORM introspection of the 27-table schema | Default |

## Pipeline

1. **Embed** each role once: title, company, skills, requirements, JD summary. Store in `matching.role_embedding`.
2. **Profile** each recruiter: the roles they worked, weighted by outcome (interview > reached client > submitted > saved), their stated preferences, and their reach-client rate.
3. **Filter** open roles: Matchmaking, not already worked or saved, location compatible with stated preferences when there are any.
4. **Score** each pair on features: similarity to the recruiter's weighted history, similarity to their nearest past role, skill overlap, preference match, company worked before, their smoothed success rate on the nearest similar roles, role priority.
5. **Rank** by a logistic model trained on the interest label, multiplied by the expected performance from the recruiter's success rate on similar roles.
6. **Explain** with the top three feature contributions, naming the concrete fact (for example "similar to Senior Backend at Circle, where 2 of your 3 candidates reached interviews").

## Evaluation

Train on activity before 1 Jan 2026 and test on January to March. For each recruiter, rank the roles open at the time and check which ones they went on to work.

| Ranker | Purpose |
| --- | --- |
| Most popular open roles | Floor |
| Stated preferences only | What Squad could ship with no history |
| Semantic similarity only | The "semantic match" option on its own |
| Full model | The recommendation |

## Questions for the recruiter call

1. When you open the role list, what makes you pick a role in the first few seconds: fee, company, location, priority, or the candidates you already know?
2. Do you specialize by function, seniority or region, or follow whatever pays or is urgent?
3. Why do you save a role and then never submit to it? Half of saves end that way.
4. How much does your existing network decide what you take on?
5. Does a Critical priority or a bonus change what you work on?
6. What does a bad recommendation cost you: a wasted minute, or a wasted week of sourcing?

## Not checked

- Whether applications with no `applicationOrigin` (53,000 rows, mostly before tracking began) are all recruiter submissions. Assumed yes.
- The `Task`, `Update` and `RateAdjustment` tables. Not read yet; fee and activity signals may be there.
