# demo-reasons: where reasons come from and how they show

State: chosen. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

FR2 asks that each recommended role show why it ranked, drawn from data. NFR2 says no invented reasons: an LLM may phrase an explanation but never supplies a fact or a score. The plan first said "three reasons each." The review checked that against the 192 active recruiters and found it out of reach for most of them.

| Recruiter evidence | Recruiters |
| --- | --- |
| History and preferences | 68 |
| History only | 47 |
| Preferences only | 28 |
| Neither | 49 |

## Options

| Option | What it is | Makes cheap | Makes costly |
| --- | --- | --- | --- |
| A. LLM writes the reasons | Pass recruiter and role to a model, show its sentence | Fluent text | Facts cannot be traced; breaks NFR2; adds latency and a key to the demo |
| B. Ranker returns reasons built from facts | Each signal that fires yields a `Reason`: template text naming the fact, a contribution to the score, and evidence | Every sentence traces to rows; the same reasons serve the eval and the UI | Template wording is plain; each ranker has to write its own reasons |
| C. B plus an LLM rewrite | An LLM rephrases B's text from the evidence only | Reads better | A second thing to verify; not needed to judge the ranking |

## Choice

B for v1. Each ranker returns `Reason`s built from facts (role titles, company names, counts, skill names, never ids), each with its contribution. The UI shows up to three per role, ordered by contribution and never padded, with the evidence on expand. C is an optional later slice, off by default: the LLM may rephrase and may not add a fact.

Two findings shaped this:

- **Cold start.** 49 of 192 recruiters have no history and no stated preferences. For them only role priority can fire, and priority is High on 71 of 80 open roles. The list is ordered by priority only and the page says so: "No history or stated preferences: this list is ordered by role priority only." A priority reason shows for Critical roles only (7 of 80).
- **Location.** Recruiters state regions (USA: 53 recruiters) and roles hold free text (`NYC`, `Boston or San Francisco`). Matching "USA" by substring hits 0 of 80 open roles. A synonym map (us, nyc, new york, sf, boston and so on) hits 68. Europe goes from 13 to 16 and Latam from 4 to 12. The map is one shared constant, owned by the eval thread, so the preferences baseline and the demo agree.

Fewer than three reasons is information, not a gap: it tells the viewer how much evidence the ranking rests on.
