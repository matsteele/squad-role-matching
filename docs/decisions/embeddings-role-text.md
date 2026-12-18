# embeddings-role-text: what text represents a role, and how it is embedded and stored

State: chosen, Mat to confirm what the text leaves out. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Semantic similarity needs one comparable representation per role. The dump has 540 roles with uneven content: a description on 436, structured requirements on 319, skills on 395, a role type on 80. 63 roles have only a title, company, comp and location. The longest role text is about 3k tokens, so no role needs chunking.

The hybrid model already has structured features for comp, location and preference match.

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. One vector of role content | Title, company, role type, skills, key indicators, requirements, description | One feature for the model; no chunking; reasons stay simple | Title and description are blended; boilerplate in a description can dilute the title |
| B. One vector per field | Separate vectors for title, skills, description | The hybrid could weight title against description | Three times the features on a small model; more fitting risk; more to explain |
| C. Add comp and location to the text | Same as A plus pay and place | "Remote US $200k" similarity | Double-counts the hybrid's structured features; "similar" starts to mean "similarly paid" |

## Choice

A.

**Text.** Labelled lines in a fixed order, empty parts skipped: title; company name, segment and the first 400 characters of its overview; role type; skill names, sorted; key indicators; requirements; description, capped at 12,000 characters. Comp, location and priority are left out.

**Model.** `text-embedding-3-small`, 1536 dimensions, as the contract sets.

**Storage.** `matching.role_embedding`, one row per role and model, in pgvector so the UI or ad hoc SQL can query it.

**Search.** Exact, in memory, with no pgvector index. The ranker loads all vectors once, normalizes them and takes dot products in TypeScript.

**Re-runs.** Each row stores `sha256(model + text version + text)`. A run builds every role's text, compares hashes and embeds only missing or changed roles. Bumping the text version re-embeds everything. Requests go in batches of 100, written batch by batch, so a failed run keeps its progress.

**Roles with no content.** 3 of 540 roles have no title and no content. They get no vector. The semantic ranker puts them last for a recruiter with history.

## Why

- Comp, location and priority belong to the hybrid as structured features. Embedding them would count them twice.
- 540 short documents fit one vector each. Per-field vectors are a follow-up only if the eval shows the blend hurts.
- 540 x 1536 floats is 3.3 MB. One recruiter costs about 4k dot products (80 candidates against about 56 past roles). HNSW or IVFFlat trade exactness for speed that is not needed here, and add a build step.
- If search ever gets slow, the fix is a precomputed 540 x 540 similarity matrix, not an approximate index.
- A generic vector for an empty role would look somewhat similar to every role. No vector is the honest answer.
- Two patterns carried over from earlier embedding work: hash the embedded text to skip unchanged items, and batch requests. Chunking did not carry over at this size.

## Results

| Check | Result |
| --- | --- |
| Roles embedded | 537 of 540 |
| Second run | 0 embedded |
| One stored hash tampered | exactly 1 re-embedded |
| Cost of a full run | about $0.02 (about 0.65M tokens) |

## Residual risks, accepted

- Role text is read as it stood in the 9 Mar 2026 dump. A role edited after `asOf` is embedded with its later text. Decision [0004](0004-as-of-history-and-leakage-rules.md) accepts this for every ranker.
- Descriptions often repeat comp and location in their header line. Stripping it reliably was not worth the time.

## Follow-ups

- A title-only vector, if the eval shows description boilerplate dilutes the match.
