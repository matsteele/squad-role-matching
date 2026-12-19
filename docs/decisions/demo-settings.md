# demo-settings: a recruiter sets how much each signal counts

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

A list is ranked by one model. A recruiter who sees why a role ranks where it does may want a signal to count more or less for their own list: "I care about skills, not what is popular". Pins (see [demo-pins](demo-pins.md)) let them state facts they need; this lets them state how much each kind of evidence should matter.

## What it is

Six groups can be set: similar work (`semantic`), skills, your record (`track_record`), preferences, company and popularity. Each has a step that multiplies the group's contribution to the score:

| Step | Factor | Offered for |
|---|---|---|
| Off | 0 | every group |
| Less | 0.5 | all but company |
| Normal | 1 | every group (the default, not stored) |
| More | 2 | all but company |
| Favor | -1 | company only |
| Reverse | -1 | popularity only |

The `saved` and `comp` groups are never adjusted.

Popularity on Off gives the order by fit alone, so there is no separate switch for it. Reverse puts roles that fewer recruiters are on first.

## The Company finding

In the model served today, roles at companies a recruiter has already worked with score slightly lower. The `company_worked` coefficient is negative (-0.129 per standard deviation), and on all 192 recruiters the company part of the score never rises with the number of past roles at the company (112 recruiters have candidate roles at companies they know; for none of them does a role at a known company have a higher company part than a role at an unknown one). "More" would push known companies further down, so Company offers Off, Normal and Favor only. Favor reverses the sign. The panel says: on Normal, companies you know count slightly against a role. We have not looked into why the model learned this; it is a fact about the served model, not a claim about recruiters.

## How it works

The score is the intercept plus the sum of the group contributions. At rank time each group's contribution is multiplied by its factor before the sum, and the intercept is unchanged. Reasons, each group's `contribution`, the percentiles of contributions and the order use the adjusted values, so the score is still exactly the intercept plus the parts shown. A group set to Off gives no reason. The facts behind the marks (`fact` values) do not change. It works together with starred roles and pins (pinned roles still come first).

Weights are stored as `weights` rows in `matching.recommendation_event` (jsonb `weights`, no role). The latest row wins; `null` means the model's own weights, and an all-normal choice is stored as null. At rank time `/api/rank?feedback=1` reads the latest row and passes it to the hybrid ranker as `RankContext.signalWeights`, next to starred roles and pins, and returns `signalWeights` in the response when some are set. The stored model weights, training and the eval are untouched and never read the table. With nothing set, order and scores are identical to before.

## Alerts

An alert level is a score. A changed weight moves scores, so a role can cross a level the recruiter set earlier. The level stays where the recruiter put it; the alerts window and its count follow the adjusted scores at once.

## Untested

This does not retrain the model, and we have not tested whether a recruiter's own weights pick better roles. A recruiter may like a list that reflects their view without it surfacing better ones, and turning a signal off removes information the model found useful.

## What would test it

Offer the settings to recruiters for a few weeks. For each who changes a signal, compare the roles they submit to or save from the adjusted list with where those roles sat in their unadjusted list, and how often they reset to the model's own weights.

## Where it sits on the page

One button, "Matching Model Settings", at the right end of the pin row. It turns purple and reads "Matching Model Settings (2 changed)" when a signal differs from Normal. It opens one panel: a popover about 560px wide from 600px, a full-screen sheet with "Done" below. The panel has two parts with jump links at the top: Settings (the same three pin lists, shared with the row, then the signal rows and the reset) and How it performs (the former About drawer, moved here; the old button and drawer are gone). The results are fetched when the panel first opens. `?tab=performance` opens it at the second part. A note beside the numbers says they are for the model as it ships, not for a recruiter's own settings, pins or starred roles.

A change saves in order (one request at a time) and re-ranks at once; a newer rank request replaces an older one. What a signal can still do is decided from the data (`weighable` in `signalWeights.ts`): a signal whose contribution is the same for every role while its step is not Off is disabled, and when no fit signal has anything to weigh, Popularity cannot be Off. A signal that is Off can always be turned back on. The heading line that named what the list is ordered by was removed, so no line can name a signal that is off.
