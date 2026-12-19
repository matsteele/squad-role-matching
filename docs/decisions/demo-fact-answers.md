# demo-fact-answers: one plain question per match fact, answered Yes or No

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Each fact on a card (Similar work, Skills, Your record, Preferences, Company) opened a popover with "Right" and "Not right". Those looked like the skill chips and did not say what "right" meant, so an answer could not be read later.

## Choice

The popover asks one question about that fact, answered with "Yes" or "No" in a footer across its full width. Storage did not change: Yes saves a `fact` row with verdict `right`, No saves `not_right`. Pressing the chosen button again undoes the row. After an answer the popover says "Saved. This does not change your list." On the card, Yes shows nothing and No shows a small "Marked wrong".

| Fact | Question | Asked when |
|---|---|---|
| Similar work | Is this close to the work you do? | the fact names a past role |
| Skills | Do you recruit for these skills? | the role lists skills and there is history |
| Your record | Is this record correct? | there are submissions to compare |
| Preferences | Are these still your preferences? | the recruiter stated some |
| Company | Have you worked with this company? | the fact states past roles there; a company known only through a starred role asks nothing |

## Earlier answers

Answers stored before this change were given to a vaguer question ("Right" / "Not right" about the fact). They still show, Yes for `right` and No for `not_right`, but they do not mean the same as an answer to the question above, so they should not be pooled with new ones.

## Not used

The answers are stored and not used by the ranker, training or the eval.

## Untested

We have not shown that these answers carry information.
