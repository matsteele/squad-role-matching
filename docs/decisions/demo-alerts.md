# demo-alerts: a bell that replays which roles would have raised an alert

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026, revised 18 Dec 2026 (several alerts, drafted then set).

## Context

A recruiter cannot watch the list all day. The question was whether the screen can show, without sending anything, how often a chosen line on the score scale would have interrupted them, and let them keep more than one such line.

## What an alert is

An open role on the recruiter's list, posted from 8 Feb to 9 Mar (the 30 days before the demo's "now", 10 March), whose score is above the alert's line. A role counts for an alert only if it passes the alert's own filters; weight factors only change scores and never hide a role. Nothing is sent: the bell replays what would have happened.

## Draft, then set

The line on the chart is a draft: dashed, with an outlined bell as its handle. Nothing is stored while it is dragged. There is no text block above the chart: the words and buttons are in a popup on the bell. The popup opens on hover, keyboard focus, click, tap, Enter or Space; a drag closes it, and a press that moves under 4 pixels is a click that leaves the line where it is. It says "Alert me above this line" (or "Editing Alert 2"), how many open roles are above the line and about how often it would fire, then the buttons: "Set alert" (or "Save"), "Cancel" (only when there is something to go back to) and "Use the suggested level" (only off the suggested level, last, so it never moves the other buttons). Escape closes a popup that is open; with none open it puts away a draft that can be put away. With no alert set a draft always sits at the suggested level. With some set there is none until "New alert".

A set alert is a thin quiet line with a small filled bell in the gutter. Its bell opens the same kind of popup: the alert's name, how many roles are above its line and how often it fires, then Edit, Remove and New alert. Only one popup is open at a time. Edit turns the alert back into a draft at its level with Save and Cancel. Edit and New alert (from a bell or from the bell window) bring the list back to the recommended sort, the only sort the level line is drawn on, and focus the handle. Bells of alerts with close levels are spread along the gutter and away from the draft's handle; each line stays at its true level.

The level is a score on the ranker's own scale. It is never shown as a number or a percentage. The suggested level: walk the list from the highest score down, keep the longest top whose alerts never pass 3 in any rolling 7 days, cut between two different scores, midway.

## Each alert keeps its own settings

An alert keeps the level, the choices (filters and weight factors) and the signal weights it was set with, and is always evaluated with those, whatever the recruiter's current ones are. Filters change which roles count at all; weight factors and an Off signal change the scores, and neither can be recovered from the scores the browser holds. So the server evaluates: `GET /api/alerts` ranks the list once per distinct settings with `rankFor`, the same function `/api/rank` uses, with the recruiter's current bookmarks. An alert looks only at the roles that pass its own filters (`passes(verdicts, choices)`): "9 of 28 open roles are above it" is over those roles, and a role fires when it is above the level, passes the filters and was posted in the 30 days. Weight factors never hide anything, so the count line says nothing about them.

The draft uses the same roles as the chart (the roles the filters now on screen leave in). A set alert does not depend on the filters on screen: a role it fires for shows in the bell's window even when the list hides it, and opening it goes through the page's `goTo`, which shows hidden roles. A set alert's line is drawn only when its choices (both layers) and weights equal the ones the shown ranking used. "Use these settings" and Edit store the alert's choices the way the filters do (a `choices` row) and its weights, then re-rank once. Changing choices or weights, or the recruiter, ends an edit.

The words for an alert's settings: each choice as the filters write it, then the signal weights, for example "Location: only New York. Work setup: Remote. Popularity off.", or "All roles, the model's own weights." If an alert has filters and no role posted in the 30 days passes them, the window says "No role posted in these 30 days matches your filters."

The bell's window lists the alerts, then the replay: each role once, naming every alert that fired for it. The bell's count and the New tags come only from set alerts; a role that fits two alerts counts once.

## Storage

Kind `alert` in `matching.recommendation_event`: `level`, `choices` (jsonb in the shared two-layer shape of `src/matching/choices.ts`: `prefer` for weight factors, `only` for filters), `weights`, and `alert_no` given by the server (the highest ever for the recruiter plus one; an edit keeps its number). Saving an edit is one request with `replaces`, and the route writes the undo row and the new row in one transaction. Remove is an undo. Older `alert_level` rows are no longer written. The latest one, if not undone and with a level, counts as alert 1 with the choices and weights that were live when it was stored (worked out by row id: the latest `choices` row before it, else the pin rows live then). The ranker, training and the eval never read any of it.

## Options considered

- One level per recruiter, stored the moment the line is dragged: simplest, but a drag changes what is stored, and one line cannot say "strict for in-person, loose for the rest".
- Evaluate every alert in the browser from the shown scores: cheap, but wrong once filters, weight factors or an Off signal differ from the alert's.
- Drafted then set alerts, each with its own settings, evaluated on the server: chosen.
- A percentage or a number on screen: left out. The score is not a probability and would read as one.

## Limits

Scores are those of 10 March for every role, not the score on the day it was posted. A role that scored low then and high now would have raised an alert it never would have. The recruiter is told this in the window. Alerts are ranked again by the server each time the list is.

## Untested

We have not shown that these alerts are the ones a recruiter would want, or that the suggested level is a good default. Nothing here claims the ranking improves from an alert.

## What would test it

Let a few recruiters use it for a few weeks with real sending off, and record which alerts they open and which roles they go on to submit to or save, against the same recruiters' roles chosen at random from the same weeks.
