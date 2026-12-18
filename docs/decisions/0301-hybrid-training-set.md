# hybrid-training-set: what the hybrid ranker learns from

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026 (career.41.3.3).

## Context

The hybrid ranker is a logistic model, so it needs rows of (recruiter, role, features, label) from before the holdout cutoff (1 Jan 2026). Two things make this easy to get wrong:

- If training rows are built differently from test rows (another candidate pool, another label), the model learns a task the eval does not ask.
- History is thin early on: 421 of 540 roles and most early submissions carry the 22 Sep 2025 import date.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. Pairs as rows, random negatives | Every worked pair is a positive; sample unworked roles as negatives | Simple, many rows | Negatives include roles that were not live then; the model learns "live or not" |
| B. Monthly snapshots through the eval's holdout builder | For asOf = 1 Oct, 1 Nov, 1 Dec 2025, call `loadHoldout({asOf, end: next month})`: each recruiter's candidate list and positives come from the same code as the test | Train and test are the same task by construction; full negatives (no sampling) | Fewer positives; Oct and Nov snapshots have thin history |
| C. Pairwise (learning to rank) | Train on positive-negative pairs within a list | Optimises ranking directly | More code; harder to read coefficients |

## Choice

B. Each snapshot's labels end where the next snapshot's history begins, and the last one ends at the holdout cutoff, so no training label falls in the test window. Label = the holdout's `any` set (dashboard submits, saves, and untagged submits). Each snapshot uses only roles that already existed at its date (`loadHoldout({ existingOnly: true })`), which matches the headline table. The full-data model for the demo adds Jan and Feb 2026 snapshots and is stored with cutoff 10 Mar 2026; the ranker picks the newest model whose cutoff is on or before `asOf`, so the holdout eval can never load it.

## Why

- Reusing `loadHoldout` makes train/test mismatch impossible rather than merely unlikely.
- At roughly 300 candidates per recruiter, full negatives fit in memory; sampling would add a knob with no benefit.
- Pairwise ranking is the upgrade path if the pointwise model plateaus.

## Accepted limits

- Existing roles only was adopted after a holdout score was seen. Training on every role live in the window taught the model that low popularity means interest and scored 0.000 on existing roles, so the change fixes a mismatch, but the holdout is no longer untouched by it.
- Track-record features need submissions at least 60 days old (decision 0004). Imported history is stamped 22 Sep 2025, so the Oct and Nov snapshots have almost no track record; the model learns that weight mostly from December.
