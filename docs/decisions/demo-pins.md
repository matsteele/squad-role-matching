# demo-pins: a recruiter can pin location, work setup and kind of work

State: chosen, untested. Decider: the project owner. Raised 18 Dec 2026.

## Context

A recruiter interviewed about how they judge a candidate named location as the first filter. That is a statement about candidates, not about choosing a role, so we do not read it as proof that location should lead a role list. Pins are a way for a recruiter to state what matters for roles, in their own terms, on the list they are looking at. A stated preference in a profile is often old or broad ("USA" fits most open roles); a pin is what they want now.

## What a pin is

A recruiter pins values in three groups: location, work setup (Remote, Hybrid, In-person) and kind of work. Several values in one group mean any of them. Across groups a role must meet each pinned group.

- Pinned location and kind-of-work values replace the stated preferences of the same group as input to the model's `pref_location` and `pref_function`. Groups with no pin keep the stated ones. Work setup has no model feature.
- The model's weights do not change.
- Roles that meet every pinned group come first, in model order. The rest follow, in model order. Nothing is hidden.
- Each result says which pinned values it meets, misses, or has nothing listed for. A role with no location listed is unknown, not a match, and does not count as meeting the pins.
- A preference fact that rests on a pin reads as pinned ("Matches 2 of your 3 pins"), not as something the recruiter told Squad.

## Matching and values offered

Matching reuses `src/matching/baselines/prefsMap.ts`. Squad's own regions are too broad, so cities are added: New York, San Francisco, Boston, Madrid and a few others, matched by a short alias list (NYC / NY / New York, SF / Bay Area, and so on) checked by hand against the open roles. A city is offered when at least 3 open roles name it. The options endpoint gives each value with the number of that recruiter's open candidate roles it matches, their stated values first, and leaves out values that match none.

## How it works

Pins are stored as `pin` rows in `matching.recommendation_event` (`pin_group`, `pin_value`); unpinning is the existing `undo`. At rank time `/api/rank?feedback=1` reads the recruiter's current pins and passes them to the hybrid ranker as `RankContext.pins`, next to the starred roles. The ranker, the features, training and the eval never read the table. The shared cached feature context is not changed: pins build a per-call overlay for that one recruiter. Pins and starred roles work together. With no pins, order, scores and reasons are as before.

## Untested

We have not shown that this helps. It restates what the recruiter asked for, so a recruiter may like it without it picking better roles, and a pinned list could hide a role they would have wanted (nothing is removed, but a missed role drops).

## What would test it

Offer pins to recruiters for a few weeks. For each, compare the roles they submit to or save from a pinned list with the same recruiter's unpinned list: do those roles sit higher with pins, and how often do they pick a role that missed a pin? Ask also whether the pins they set match the location their earlier submissions suggest.
