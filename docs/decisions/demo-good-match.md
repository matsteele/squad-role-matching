# demo-good-match: a recruiter's bookmark counts as their own history

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026, revised 18 Dec 2026 (one control). The file keeps its name so links to it hold.

## Context

The recommended screen lets a recruiter keep a role. The question was whether that should change their list, and what it should change.

## One control, not two

The card first had a star ("Save") and a "Good match" button. They asked the recruiter to choose between two near-identical acts, and nothing said which one the list would use. There is now one control, "Bookmark" / "Bookmarked". A new press stores a `save` row. Rows of kind `good_match` from before the change stay in the table and count the same: a role with a live row of either kind (or both) is one bookmark, and removing the bookmark undoes every live row for that role. Nothing was migrated.

## What counts

A bookmarked role is treated as part of the recruiter's own history, the way a save in Squad's data is: a strong interaction. So it feeds, for that recruiter only:

- similarity to past roles (the closest role and the profile vector),
- the skills they have worked,
- the companies they know,
- the model's own saved signal for that role (`saved_before`), as a save would set it. This is why the bookmarked role does not fall in the list. Its evidence text is "You bookmarked this", never "You saved this role". Squad's own saves, from its data, keep their own text.

The bookmarked role is never evidence for itself. If the closest role is one they bookmarked and not one they worked, the text says "You bookmarked this".

## What does not count

- Popularity, track record and the model's weights are unchanged. A bookmark is not a submission, so it says nothing about reaching the client.
- Another recruiter's list is never affected.
- The cart, "Not for me" and the answers to the fact questions are stored and not used.
- The eval, training and the other rankers never see feedback. Only the demo's `/api/rank?feedback=1` reads the stored bookmarks and passes them to the hybrid ranker as `RankContext.goodMatchRoleIds` (the name is older than the control). With none, the existing path runs and the order is identical to before.

## How it works

At rank time the route reads the recruiter's current bookmarks (undone ones removed). The hybrid ranker asks the shared feature context for a per-recruiter overlay: that recruiter's history plus the bookmarked roles, and a semantic index rebuilt for that one recruiter from the same role vectors. Nothing shared is changed or cached.

The list moves when the recruiter presses "Re-rank with my bookmarks". A pin or settings change also re-ranks with the stored bookmarks, so after one the button has nothing new to apply and stays disabled until a bookmark is added or removed. The button sits in the right-hand column under the cart; under 1200px the same content opens from "Cart (n)".

## Untested

We have not shown that this makes the ranking better. The bookmarked role is still never evidence for itself in similarity, skills or company. The eval cannot test it: it has no bookmarks.

## What would test it

Collect bookmarks from recruiters over a few weeks. Then, for each recruiter with some, rank before and after counting them and check whether the roles they go on to submit to or save rise. Compare with the same recruiters' shuffled bookmarks, as in [0305](0305-matcher-signal.md).
