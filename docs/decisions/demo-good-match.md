# demo-good-match: a starred role counts as the recruiter's own history

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026, revised 18 Dec 2026 (one star). The file keeps its name so links to it hold.

## Context

The recommended screen lets a recruiter keep a role. The questions were how many controls that takes, and whether keeping a role should change their list.

## One star

A role card has two actions: a star and "Not for me". The star is the only way to keep a role. Starred roles are one list, newest first, in a column beside the cards (under 1200px it opens from a "Starred (n)" button). The list has no order of its own to set. Nothing is sent to Squad.

Two earlier designs were dropped on the way here: two near-identical keep buttons (nothing said which one the list would use), and then a second list of roles to work on, with its own order.

## Storage

The star is the `good_match` signal in `matching.recommendation_event`: starring adds a `good_match` row, and removing the star adds an `undo` row for every live row of that role. `save` rows, which an earlier control stored, count the same, so roles already marked stay starred. A role with both is listed once. Nothing was migrated. Rows of kinds that have since been removed stay in existing tables and are not read.

## What counts

A starred role is treated as part of the recruiter's own history, the way a save in Squad's data is: a strong interaction. So it feeds, for that recruiter only:

- similarity to past roles (the closest role and the profile vector),
- the skills they have worked,
- the companies they know,
- the model's own saved signal for that role (`saved_before`), as a save would set it. This is why the starred role does not fall in the list. Its evidence text is "You starred this", never "You saved this role". Squad's own saves, from its data, keep their own text.

The starred role is never evidence for itself. If the closest role is one they starred and not one they worked, the text says "You starred this".

## What does not count

- Popularity, track record and the model's weights are unchanged. A star is not a submission, so it says nothing about reaching the client.
- Another recruiter's list is never affected.
- "Not for me" and the answers to the fact questions are stored and not used.
- The eval, training and the other rankers never see feedback. Only the demo's `/api/rank?feedback=1` reads the stored stars and passes them to the hybrid ranker as `RankContext.goodMatchRoleIds`. With none, the existing path runs and the order is identical to before.

## How it works

At rank time the route reads the recruiter's current stars (undone ones removed). The hybrid ranker asks the shared feature context for a per-recruiter overlay: that recruiter's history plus the starred roles, and a semantic index rebuilt for that one recruiter from the same role vectors. Nothing shared is changed or cached.

The list moves when the recruiter presses "Re-rank with my starred roles". A pin or settings change also re-ranks with the stored stars, so after one the button has nothing new to apply and stays disabled until a role is starred or unstarred.

## Untested

We have not shown that this makes the ranking better. The starred role is still never evidence for itself in similarity, skills or company. The eval cannot test it: it has no stars.

## What would test it

Collect stars from recruiters over a few weeks. Then, for each recruiter with some, rank before and after counting them and check whether the roles they go on to submit to or save rise. Compare with the same recruiters' shuffled stars, as in [0305](0305-matcher-signal.md).
