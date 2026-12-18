# demo-good-match: a recruiter's "Good match" counts as their own history

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

The recommended screen lets a recruiter say a role is a good match. The question was whether that should change their list, and what it should change.

## What counts

A role the recruiter marks "Good match" is treated as part of their own history, the way a save in Squad's data is: a strong interaction. So it feeds three things for that recruiter only:

- similarity to past roles (the closest role and the profile vector),
- the skills they have worked,
- the companies they know,
- the model's own saved signal for that role (`saved_before`), as a save would set it. This is why the marked role does not fall in the list. Its evidence text is "You marked this a good match", never "You saved this role".

The marked role is never evidence for itself. If the closest role is one they marked and not one they worked, the text says "You marked this a good match".

## What does not count

- Popularity, track record and the model's weights are unchanged. A good match is not a submission, so it says nothing about reaching the client.
- Another recruiter's list is never affected.
- "Not for me", Right / Not right and "Still right?" are stored and not used.
- The eval, training and the other rankers never see feedback. Only the demo's `/api/rank?feedback=1` reads the stored good matches and passes them to the hybrid ranker as `RankContext.goodMatchRoleIds`. With none, the existing path runs and the order is identical to before.

## How it works

At rank time the route reads the recruiter's current good matches (undone ones removed). The hybrid ranker asks the shared feature context for a per-recruiter overlay: that recruiter's history plus the marked roles, and a semantic index rebuilt for that one recruiter from the same role vectors. Nothing shared is changed or cached. The list moves only when the recruiter presses "Update my list".

## Untested

We have not shown that this makes the ranking better. The marked role is still never evidence for itself in similarity, skills or company. The eval cannot test it: it has no good matches.

## What would test it

Collect good matches from recruiters over a few weeks. Then, for each recruiter with some, rank before and after counting them and check whether the roles they go on to submit to or save rise. Compare with the same recruiters' shuffled good matches, as in [0305](0305-matcher-signal.md).
