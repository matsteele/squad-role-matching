# demo-candidates: which roles are candidates to recommend

State: chosen, Mat to confirm. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

A ranker scores a candidate set, and that set has to be the same in the demo and in the eval or the two disagree. The design's pipeline (step 3) says to filter out roles the recruiter already worked or saved. The data questions that for saves: of 386 saves, 199 were also worked and 187 never turned into a submission. 222 of the 386 saves are on roles open today.

`asOf` is 10 Mar 2026, the day after the dump ends.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. All open roles | Every role with `statusInternal = 'Matchmaking'` at `asOf` | Nothing to explain | Recommends roles the recruiter is already working |
| B. Open minus submitted and saved | The design's rule | Every recommendation is new to the recruiter | Drops roles the recruiter showed interest in and has not acted on; hides whether the ranker agrees with the recruiter |
| C. Open minus submitted, saves kept and marked | Remove roles the recruiter submitted to; a saved role stays and shows "you saved this" | A saved role near the top is a visible check on the ranker; no role is removed on a weak signal | A recruiter may see a role they saved and decided against |

## Choice

C. Candidates are open roles (`statusInternal = 'Matchmaking'`) at `asOf`, minus roles the recruiter already submitted to. Saved roles that were not worked stay in, marked.

Why: about half of saves (187 of 386) never turn into a submission, so a save is a weak signal and not a reason to remove a role. Keeping saves in shows whether the ranker agrees with the recruiter.

Rules that go with it:

- "Already submitted" means a non-AI application (`applicationOrigin` is not `AI_WORKFLOW`) created before `asOf`, including soft-deleted rows. 45,551 of 60,910 non-AI applications were bulk-deleted on 13 to 15 Jan 2026 and 2,149 of those carry a client stage, so they are real history. This rule is provisional until the eval thread's `matching.interaction` table lands.
- The two open roles titled `Open` with no location are left out, so the pool starts at 78.
- Resulting pool per recruiter: 25 at the smallest, 77 at the median.

The eval thread adopted the same rule, so demo and eval rank the same set.

This departs from step 3 of `docs/design.md`, which is why it needs Mat's confirmation. If he prefers B, it is one filter in the candidate query and the same change in the eval.
