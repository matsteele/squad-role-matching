# demo-alerts: a bell that replays which roles would have raised an alert

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

A recruiter cannot watch the list all day. The question was whether the screen can show, without sending anything, how often a chosen line on the score scale would have interrupted them.

## What an alert is

An open role on the recruiter's list, posted from 8 Feb to 9 Mar (the 30 days before the demo's "now", 10 March), whose score is above the recruiter's line. When pins are set, the role must also meet them. Nothing is sent: the bell replays what would have happened.

## The level

The level is a score on the ranker's own scale. It is never shown as a number or a percentage. Until the recruiter sets one, the suggested level applies: walk the list from the highest score down, keep the longest top whose alerts never pass 3 in any rolling 7 days, and cut between two different scores, midway. If the whole list fits, the line goes below the lowest score. If not even the first score fits, it goes above the highest.

The chosen level is stored as an `alert_level` row in `matching.recommendation_event`; the latest row wins. A null level means "back to the suggested level". The ranker, training and the eval never read it.

## Options considered

- A fixed number of alerts a week: simple, but says nothing about how the roles score, and moves with the posting rate.
- A level the recruiter sets as a score: chosen. It keeps the ranker's own scale and the cap on interruptions is a default, not a limit.
- A percentage or a number on screen: left out. The score is not a probability and would read as one.

## Limits

Scores are those of 10 March for every role, not the score on the day it was posted. A role that scored low then and high now would have raised an alert it never would have. The recruiter is told this in the window.

## Untested

We have not shown that these alerts are the ones a recruiter would want, or that the suggested level is a good default. Nothing here claims the ranking improves from the level.

## What would test it

Let a few recruiters use it for a few weeks with real sending off, and record which alerts they open and which roles they go on to submit to or save, against the same recruiters' roles chosen at random from the same weeks.
