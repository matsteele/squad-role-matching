# demo-sort: sorts that never touch the score

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

The list is in model order. Recruiters also want to see it by date, pay, how crowded a role is, or how big the company is. The owner of the demo asked for company size to replace Company A to Z. Squad's data has no company size: there is no size column, and the segment field is empty for every company.

## Options

1. Leave the sort out until Squad has a size field.
2. Add a size estimate from outside data. Rejected: it would put guesses about real companies on the page.
3. Show invented, labelled example numbers so the demo can show what the sort would do.

## Choice

Option 3. The sorts offered are Recommended (or Popular with other recruiters when there is no history), Newest, Highest pay, Fewest recruiters on it, and Company size*.

- A sort only reorders the list. It never changes a score, a rank, a weight or a filter, and it is not stored as a preference. A new recruiter starts on the recommended order.
- Shown rows record the sort they were shown in (`sort` on `matching.recommendation_event`), with the place in that order. Rows with the old `company` sort stay valid.
- The role chart follows the sort: its axis is the sorted value (for Company size, "People*", larger at the top, roles with no size last).
- Company size uses `src/app/_data/example-company-size.ts`: one invented head count per company with an open role, written as literals. Only `sort.ts` reads it. The model, settings, filters, weight factors, alerts, the eval and `/api/rank` do not.
- While the sort is on, a line under the sort control says the numbers are examples and not real company sizes, and each card says "about N people*". On every other sort nothing about size shows.

## Why

The data cannot answer "how big is this company", so any number shown is made up. Saying so plainly on the page, and keeping the numbers out of everything that scores, lets the demo show the idea without a claim about real companies or about the ranking.

## Later

A real size field would replace the file. Size could then be tried as a model signal and checked against the offline eval (`npm run eval`). Nothing here claims that it would help ranking, and this sort does not change ranking.
