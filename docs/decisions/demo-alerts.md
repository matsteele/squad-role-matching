# demo-alerts: a bell that replays which roles would have raised an alert

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026, revised 18 Dec 2026 (several alerts, drafted then set).

## Context

A recruiter cannot watch the list all day. The question was whether the screen can show, without sending anything, how often a chosen line on the score scale would have interrupted them, and let them keep more than one such line.

## What an alert is

An open role on the recruiter's list, posted from 8 Feb to 9 Mar (the 30 days before the demo's "now", 10 March), whose score is above the alert's line. When the alert has weight factors, the role must also match them. Nothing is sent: the bell replays what would have happened.

## Draft, then set

The line on the chart is a draft: dashed, with an outlined bell as its handle. Nothing is stored while it is dragged. There is no text block above the chart: the words and buttons are in a popup on the bell. The popup opens on hover, keyboard focus, click, tap, Enter or Space; a drag closes it, and a press that moves under 4 pixels is a click that leaves the line where it is. It says "Alert me above this line" (or "Editing Alert 2"), how many open roles are above the line and about how often it would fire, then the buttons: "Set alert" (or "Save"), "Cancel" (only when there is something to go back to) and "Use the suggested level" (only off the suggested level, last, so it never moves the other buttons). Escape closes a popup that is open; with none open it puts away a draft that can be put away. With no alert set a draft always sits at the suggested level. With some set there is none until "New alert".

A set alert is a thin quiet line with a small filled bell in the gutter. Its bell opens the same kind of popup: the alert's name, how many roles are above its line and how often it fires, then Edit, Remove and New alert. Only one popup is open at a time. Edit turns the alert back into a draft at its level with Save and Cancel. Edit and New alert (from a bell or from the bell window) bring the list back to the recommended sort, the only sort the level line is drawn on, and focus the handle. Bells of alerts with close levels are spread along the gutter and away from the draft's handle; each line stays at its true level.

The level is a score on the ranker's own scale. It is never shown as a number or a percentage. The suggested level: walk the list from the highest score down, keep the longest top whose alerts never pass 3 in any rolling 7 days, cut between two different scores, midway.

## Each alert keeps its own settings

An alert keeps the level, the weight factors and the signal weights it was set with, and is always evaluated with those, whatever the recruiter's current ones are. Weight factors change both who qualifies and the scores, and an Off signal cannot be recovered from adjusted scores in the browser, so the server evaluates: `GET /api/alerts` ranks the list once per distinct weight factors and signal weights, by the same function `/api/rank` uses, with the recruiter's current bookmarks. The line is drawn only when its weight factors and weights equal the ones the shown ranking used. "Use these settings" sets the recruiter's weight factors and weights to an alert's, with one re-rank. Changing weight factors or weights, or the recruiter, ends an edit.

The bell's window lists the alerts, then the replay: each role once, naming every alert that fired for it. The bell's count and the New tags come only from set alerts; a role that fits two alerts counts once.

## Storage

Kind `alert` in `matching.recommendation_event`: `level`, `choices` (jsonb in the shared two-layer shape, `src/matching/choices.ts`; while only the old controls are live, they are read as weight factors), `weights`, and `alert_no` given by the server (the highest ever for the recruiter plus one; an edit keeps its number). Saving an edit is one request with `replaces`, and the route writes the undo row and the new row in one transaction. Remove is an undo. Older `alert_level` rows are no longer written. The latest one, if not undone and with a level, counts as alert 1 with the weight factors and weights that were live when it was stored (worked out by row id). The ranker, training and the eval never read any of it.

## Options considered

- One level per recruiter, stored the moment the line is dragged: simplest, but a drag changes what is stored, and one line cannot say "strict for in-person, loose for the rest".
- Evaluate every alert in the browser from the shown scores: cheap, but wrong once weight factors or an Off signal differ from the alert's.
- Drafted then set alerts, each with its own settings, evaluated on the server: chosen.
- A percentage or a number on screen: left out. The score is not a probability and would read as one.

## Limits

Scores are those of 10 March for every role, not the score on the day it was posted. A role that scored low then and high now would have raised an alert it never would have. The recruiter is told this in the window. Alerts are ranked again by the server each time the list is.

## Untested

We have not shown that these alerts are the ones a recruiter would want, or that the suggested level is a good default. Nothing here claims the ranking improves from an alert.

## What would test it

Let a few recruiters use it for a few weeks with real sending off, and record which alerts they open and which roles they go on to submit to or save, against the same recruiters' roles chosen at random from the same weeks.
