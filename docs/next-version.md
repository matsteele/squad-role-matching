# Next version: role search that learns

Items marked **[recruiter call]** wait on a call that has not happened.

## 1. The idea

The limit today is the record, not the model. Squad's data shows what recruiters worked, never what they saw and passed on. So role search becomes the instrument: each surface logs what it showed and asks why a role was passed. A ranker ships only after it beats popularity and the controls.

## 2. What Part 1 taught us

Recall@10, strong / any, holdout 1 Jan to 9 Mar 2026, Squad's own roles excluded. Source: `npm run eval`.

| Ranker | 242 roles that existed at 1 Jan | All 295 roles |
| --- | --- | --- |
| Hybrid | 0.202 / 0.270 | 0.148 / 0.160 |
| Popularity | 0.175 / 0.378 | 0.074 / 0.115 |
| Semantic only | 0.166 / 0.181 | 0.118 / 0.133 |
| Control: longest description first | 0.158 / 0.176 | 0.082 / 0.254 |
| Control: shuffled profiles, mean of 10 | 0.138 / 0.147 | 0.092 / 0.085 |
| Random | 0.081 / 0.108 | 0.041 / 0.058 |
| Stated preferences | 0.042 / 0.032 | 0.049 / 0.034 |

| Finding | Number | What it changes |
| --- | --- | --- |
| Hybrid loses to popularity on "any", leads on "strong" | 0.270 against 0.378; 0.202 against 0.175, 39 recruiters, significance untested | Popularity is the base. Fit reorders it. |
| Description length beats every ranker on all roles, "any" | 0.254 against hybrid 0.160 | Controls join the gate. |
| Another recruiter's history does about as well on existing roles | Semantic 0.166 / 0.181, shuffles 0.138 / 0.147 | Fit shows only where new roles are included (proposal C). |
| No table records a role view | 28 public tables | Log exposure first. |

## 3. Requirements

- **FR1** Log every role shown, with surface, position and ranker version.
- **FR2** A recruiter can pass on a role with a reason.
- **FR3** The roles page opens with a short ranked list with reasons.
- **FR4** Each role card shows facts about the role's market.
- **FR5** A new role goes first to the recruiters it fits.
- **NFR1** No ranker ships without passing the offline gate.
- **NFR2** Features use only events dated before the ranking time.
- **NFR3** At most 3 alerts a week per recruiter (assumption).

## 4. Role-search proposals

**A. "For you" list with pass and reason.**
- Sees: ten roles above the full list with reasons, Save and Pass. Pass asks why: wrong kind of role, pay, client, crowded, no candidates.
- Uses today: popularity, the hybrid's fit score, saves.
- New: impressions, positions, passes.
- Smallest: popularity order, fit as tie-break, logging on.
- Drop if: recruiters would start fewer than 3 of 10. **[recruiter call]**

**B. Market facts on every card, sortable.**
- Sees: recruiters active in the last 14 days, days since the client last moved a candidate, the fee.
- Uses today: submissions (median 11.5 recruiters per open role, maximum 75); 2,143 dated client-stage changes in `Update`.
- New: fee per role.
- Smallest: the two facts that exist today.
- Drop if: passes never cite crowding or client. **[recruiter call]**

**C. New-role alert to the best-fit recruiters.**
- Sees: one message per new role, with the reason, to ten recruiters.
- Uses today: role embeddings, recruiter history, `Notification` (36 new-roles digests, no recipient id).
- New: delivery, open and pass per alert.
- Smallest: recruiters with history only.
- Drop if: alerted recruiters pick the role up no more often than held-out ones. **[recruiter call]**

Rejected: search from a recruiter's own candidates (892 of 957 dashboard submissions used a candidate added within 7 days); a three-question intake (stated preferences rank below random); capped assignment (needs crowding evidence first).

## 5. Signals to add

Ranked by value against effort.

1. **Impressions with position.** New client event.
2. **Pass with reason.** New, proposal A.
3. **"My roles" adds.** A recruiter putting a role on their own list is the plainest interest signal. The dump has only `SavedRole` and the undated `User.priorityOpportunities_fk_Role`, so log each add with a date. How a role gets onto that page: **[recruiter call]**
4. **Dated outcomes.** `Update` stage changes, as in proposal B. A view. Removes the 60-day lag rule in [0004](decisions/0004-as-of-history-and-leakage-rules.md).
5. **Recruiters active per role.** `CandidateApplication`.
6. **Role open and close history.** `Update` has 327 lifecycle events without the new status; log from and to.
7. **Client pace.** Days between client stages, from 4.
8. **Fee.** Squad's contracts (assumed); `RateAdjustment` covers 40 recruiters.
9. **Search and filter use.** New; `SavedFilterView` has 0 rows.

## 6. How the system learns

```mermaid
flowchart LR
  serve[Serve list and alerts] --> log[Log shown, passed, saved, submitted]
  log --> label[Label with dated outcomes]
  label --> train[Train weekly]
  train --> gate[Offline gate]
  gate --> serve
```

- **Labels:** positive is a submission, save or "My roles" add after an impression; negative is a pass, or no action in 7 days (assumption).
- **Cadence:** retrain weekly; serve only on a gate pass. February 2026 averaged 110 new strong picks a week.
- **Popularity and fit:** popularity is the base score. Fit's weight grows with the recruiter's strong picks. New roles have no popularity, so fit ranks them, checked against description length.
- **Position bias:** position is a training feature, fixed at serving.
- **Exploration:** 2 of 10 slots are drawn at random from ranks 11 to 30.
- **Cold start:** 81 of 196 recruiters have never submitted. They get popularity.
- **Crowding:** the active-recruiter count is shown and is a feature; direction not assumed. **[recruiter call]**

## 7. How Squad would know it works

**Offline gate.** Rolling monthly cutoffs, paired bootstrap over recruiters. A ranker passes when it beats popularity, the length control and shuffled profiles on existing and new roles, with intervals that exclude zero. Otherwise popularity serves.

**Online.** A user split has little power. Of about 117 active recruiters, 60 made a strong pick in the four weeks from 2 Feb 2026. With 58 per arm, that share would need to rise from 51% to about 75% to be detected (80% power, 5% two-sided). Interleaving makes each recruiter their own control.

- **Is ranker B better than A?** Team-draft interleaving: a pick is credited to the ranker that placed the role. Those four weeks held 342 strong picks. 194 credited picks detect a 60/40 split and 85 detect 65/35 (sign test; picks assumed independent).
- **Does the alert work?** Per new role, alert a random 10 of the 20 best-fit recruiters. 53 new roles in 68 days gives about 440 recruiter-role pairs in four weeks.
- **Does the list help?** Staggered rollout in three random weekly cohorts. Directional only.

**Primary metric:** credited picks: a first dashboard submission to a role within 7 days of seeing it. **[recruiter call]**

**Guardrails:** reach-client rate of those submissions (53.5% of 957 dashboard submissions today), share marked Duplicate, median days from role creation to first client stage (14.7 today).

**Stopping rule:** stop at 200 credited picks or four weeks, whichever is first. Ship B if the recruiter-level bootstrap interval for its share excludes 50%. Otherwise keep the simpler ranker. Stop early only if a guardrail worsens two weeks running (assumption).

## 8. Build order

Days are estimates.

1. **Days 1 to 2:** event log and dated-outcome view. Done when one day of traffic replays who saw which role, where.
2. **Days 2 to 3:** rolling eval with controls and bootstrap. Done when the gate table prints with intervals for three cutoffs.
3. **Days 3 to 5:** list with reasons and Pass; card facts. Done when Squad staff can view it as any recruiter.
4. **Days 5 to 6:** interleaving and exploration slots. Done when each impression carries ranker credit.
5. **Days 6 to 8:** new-role alert with holdout. Done when one new role alerts 10 of 20, logged.
6. **Days 8 to 10:** staggered rollout, metric report, weekly retrain. Done when the first cohort is live and the report runs unattended.

## 9. Decisions

| Decision | Default | Reversed by |
| --- | --- | --- |
| Base ranking | Popularity, fit as reorder | A ranker passing the gate |
| Surface | Roles-page list, then alerts | Recruiters start from messages **[recruiter call]** |
| Staff priority list (519 pairs, 112 recruiters) | Shown beside the list, never a feature | Staff picks are trusted more **[recruiter call]** |
| Save | Strong today ([0002](decisions/0002-interest-label-grades.md)). Next: its weight is learned once impressions exist, because only 199 of 386 saves were worked | Saves are casual bookmarks **[recruiter call]** |
| Performance label | Reached client, dated | Roles die after reaching the client **[recruiter call]** |
| Untagged applications | Weak label | Recruiters own matches made for them **[recruiter call]** |
| Crowding | Shown, direction learned | Recruiters avoid busy roles; then cap **[recruiter call]** |
| Fee | Shown when supplied | Pay never drives a pass **[recruiter call]** |

### Depends on the recruiter call

Every row marked above, plus: proposal A (list size, pass reasons), B (which facts lead the card), C (whether a push is acted on); the "My roles" signal; the primary metric; candidate search, which returns if recruiters start from candidates they already have.

## 10. Not checked

- Significance of any Part 1 difference.
- Whether `Update` stage events are complete; the 14.7-day median rests on them.
- Whether reach-client rate falls as recruiters join a role.
- Whether Squad can log impressions, send Slack messages (`slackUserId` is empty in the dump) or supply a role-level fee.
