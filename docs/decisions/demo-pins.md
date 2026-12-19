# demo-pins: weight factors and filters

State: chosen, untested. Decider: the project owner. Raised 18 Dec 2026, changed the same day: weight factors and filters replace pins.

## Context

A recruiter interviewed about how they judge a candidate named location as the first filter. That is a statement about candidates, not about choosing a role, so we do not read it as proof that location should lead a role list. A stated preference in a profile is often old or broad ("USA" fits most open roles). These controls let a recruiter say what they want now, on the list they are looking at.

The first version had pins: roles that met every pin came first as a block. The order then no longer followed the score, so the list and the chart disagreed.

## Options

| Option | For | Against |
|---|---|---|
| Pins: matching roles first, as a block | Easy to explain | Order, score and chart disagree; a weak match that meets the pins passes every strong one |
| Filters only | Familiar | Hides roles a recruiter may have wanted, and roles that do not list the fact |
| Retrain with the choices as features | One model | No data on these choices to train with |
| One dropdown per consideration, with a switch between adding weight and hiding | Compact | A consideration can do only one of the two; the switch is easy to miss |
| Two rows: filters hide, weight factors add to the score | Order, score and chart agree; each row does one thing; a consideration can be in both | Two rows of controls; the amount is chosen by hand |

## Choice

Seven considerations: location, work setup, kind of work, pay (a minimum), skills, equity and added recently. Several values in one consideration mean any of them. They appear in two places, and the same consideration can be in both (filter on USA, add weight to New York):

- **Filters**, in the row above the whole list. Roles that do not match leave the cards and the chart. This happens after scoring, so scores and place numbers do not change. A role that does not list the fact is hidden, and the dropdown says how many that is. Filters work with every sort.
- **Weight factors**, under the sort and above the first card. A matching role gets a fixed amount added to its score, and nothing is hidden. The amount is 0.5 ("some") or 1.0 ("a lot"). The median spread (standard deviation) of one recruiter's scores is 0.52, so "some" moves a role by about one such step. The row shows only with the recommended order, because weights do not change the other orders.

In the code and the stored rows the two layers are `only` and `prefer`.

The added amount is its own part of the score, next to the signal groups. The model's weights do not change, and the stated preferences stay an input to the model. With nothing set, order and scores are the model's own.

## The facts behind it

- Location, work setup and kind of work use `src/matching/baselines/prefsMap.ts`, plus a short list of city names checked by hand against the open roles.
- Pay is the top of the listed range, in US dollars. Of the 74 open roles, 71 have a stored number. Two of those were stored in euros without conversion, so they count as not listed (`src/matching/pay.ts`). A role listed as "$120–300k across L1–L4" counts as $300k.
- Equity is read from the pay text. A role that offers equity and does not say so there counts as not offering it.

## How it works

The choices are one `choices` row in `matching.recommendation_event` (jsonb; the latest row wins, null means none). Pins stored earlier read as weight factors until a recruiter saves a choice. `rankFor` (`src/app/_data/rank.ts`) works out which choices each role meets and passes the amounts to the hybrid ranker as `RankContext.added`. The ranker, training and the eval never read the table.

## Untested

We have not shown that this helps. A weight factor restates what the recruiter asked for, so they may like the list without picking better roles. The amounts are chosen, not fitted. The offline test results do not cover lists with weight factors.

## What would test it

Offer the controls to recruiters for a few weeks. Compare the roles they submit to or save from a list with weight factors against the same recruiter's plain list: do those roles sit higher, and how often do they pick a role that matches none of them? For filters, count how often they widen one again and then pick a role it had hidden.
