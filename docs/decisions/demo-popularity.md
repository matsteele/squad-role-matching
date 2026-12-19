# demo-popularity: show what popularity did to a role's place

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

Popularity is one part of a role's score: how many other recruiters picked the role up in the last 60 days. It moves roles in the list, and the old card said only "N other recruiters in the last 60 days". A recruiter could not tell how much it mattered for a given role, and a recruiter with no history is ordered by it alone.

## What it is

Fit is the score minus the popularity part (after the recruiter's own signal weights). Each role has a rank by score and a rank by fit, both over all ranked roles in model order (pins ignored), fit ties keeping the score order. Places moved = fit rank minus rank; positive is up. `src/matching/popularity.ts` computes this and holds every sentence the page shows.

Where it shows:
- The card: a last fact in the strip, "Popularity", with a ring-and-line glyph (not a fit mark) and a value such as "10 recruiters, up 12 places". Its popover has the sentence and "N other recruiters picked it up in the last 60 days. That is what others did, not how well it fits you."
- The chart, only on the recommended sort and only when asked for: a hollow ring where fit alone would place the role, a dot where it is, and a thin line between them, in a 14px lane beside the stacks (vertical rail) or 8px under the axis (horizontal line).
- When and which role: nothing by default. It shows while the recruiter points at, keyboard-focuses or taps the Popularity fact on a card, for that role only, and goes when they leave. Pointing at a circle, a dot or the rest of a card does not show it (a dot's tooltip still has the sentence). Decider's call, 18 Dec 2026. Before this, one role was always marked (the one pointed at, else the listed role that moved most).
- What the two ends are is said in the fact's popover, which is open whenever the marker shows: a ring for "Fit alone" and a dot for "With popularity", or one line when they are nearly equal. Words on the chart were tried: at 232px and on phones they rarely fit clear of the circles, grips, bell and alert line.
- No history (all fits within 0.01): the Popularity fact shows one ring on the axis, "Same fit for every role"; the card says "sets the order". Popularity Off: no rings; the card says "not counted". Popularity "reverse": the sentences say "You put roles with fewer recruiters first."

## Why one role at a time

We tried two lines (fit and with popularity). At 232px the stacks already use the full width (ten circles in about 60px of axis), a second axis needs 60px more, and for a recruiter with no history it collapses to one point. We tried lines for several roles at once. For the three cards on screen the leads and tails cross the cluster and the alert line. One role, asked for, reads at this width, and every card says the same fact in words, so nothing depends on the chart, hover or colour.

## One scale

Dots and rings share one linear scale whose ends are the highest and lowest of score and fit, so a ring is never off the axis. Roles under the axis break keep their own zone and their ring sits in it. The break is drawn only when the weakest roles would otherwise squeeze the rest at the height available. That is decided with the ten strongest roles numbered, as the page first draws the chart, never from the window: a scale that changed with the window made a dragged handle jump. A drag also keeps the positions it started with.

## Places moved is a description

"Up 12 places" describes what the model did with the popularity part. It is not a claim that the role is better or worse for the recruiter, and not advice to act on it. It also says nothing about whether popularity helps; that is untested.

## Checked

Places against a separate computation from the raw `/api/rank` response, and counts against SQL on the interaction table, for four recruiters (one with no history) at Normal, More, Less and Off: no differences.
