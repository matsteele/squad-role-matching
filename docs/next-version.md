# Next version: role search that learns

Updated after a 30-minute call on 18 Dec 2026 (section 9). Items marked **[open]** were not settled by it.

## 1. The idea

The limit today is the record, not the model. Squad's data shows what recruiters worked, never what they saw and passed on. So role search becomes the instrument: each surface logs what it showed and asks why a role was passed. Squad's page keeps its current order. The model gets a short section of older roles, where random slots can show whether it helps.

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
| Hybrid loses to popularity on "any", leads on "strong" | 0.270 against 0.378, a real gap; 0.202 against 0.175, within chance (39 recruiters) | The model has not earned the page order. |
| On weekly lists, newest first predicts strong picks better than the hybrid | 0.555 against 0.299, gap 0.256 (0.096 to 0.412), 52 recruiters ([0306](decisions/0306-page-order.md)) | In the one screenshot we have, Squad's page is sorted newest first. Past picks cannot separate "new" from "at the top", so this does not say which order is better. Only random slots can. |
| The model does better with a recruiter's own profile than with someone else's | 0.295 against 0.206, gap 0.089 (0.006 to 0.179), 52 recruiters | A small sign of something personal. Enough for a trial, not for the whole page. |
| Description length beats every ranker on all roles, "any" | 0.254 against hybrid 0.160 | Controls join the offline check. |
| Another recruiter's history does about as well on existing roles | Semantic 0.166 / 0.181, shuffles 0.138 / 0.147 | Similarity beats shuffled profiles only where new roles are included. Proposal C tests it. |
| No table records a role view | 28 public tables | Log exposure first. |

## 3. Requirements

- **FR1** Log every role shown, with surface, position and ranker version.
- **FR2** A recruiter can pass on a role with a reason.
- **FR3** The roles page carries a short recommended section with reasons.
- **FR4** Each role card shows how recently the client moved and how many recruiters are active.
- **FR5** A new role goes first to the recruiters it fits.
- **FR6** A role card names the recruiter's own candidates who fit it, once candidate fit passes a repeat test (proposal B).
- **NFR1** No ranker changes the page order without winning the random-slot trial in section 7.
- **NFR2** Features use only events dated before the ranking time.
- **NFR3** A recruiter never sees how a candidate did through another recruiter. The call described this as a legal restriction.

## 4. Role-search proposals

**A. "For you" list with pass and reason.**
- Sees: a short recommended section beside the page's own order, made of roles outside its first ten, with reasons, Save and Pass. Pass asks why: wrong kind of role, pay, client, crowded, no candidates. Each card shows days since the client last moved a candidate and recruiters active in the last 14 days.
- Why: asked what put them off a role, the person on the call described candidates instead. Passes are the only way to learn it. They also said Squad already tells recruiters which clients are responsive, so that fact belongs on the card.
- Uses today: popularity, the hybrid's fit score, saves, submissions (median 11.5 recruiters per open role), 2,143 dated client-stage changes in `Update`.
- New: impressions, positions, passes.
- Smallest: the page order unchanged; each slot in the section filled at random from the model or from what was popular in the last 14 days; client pace on the card; logging on.
- Drop if: recruiters would start fewer than 3 of 10 (assumption). **[open]**

**B. Candidates you already have for this role. Tested once, not ready.**
- Result: as a ranking signal it helped in December and fell to chance in January to March ([0304](decisions/0304-signal-tests.md)). It is retested on logged data before anything is shown.
- Sees: on each role card, up to three of the recruiter's own candidates who fit, and why: location, function, skills.
- Why: the call described Squad as the place recruiters store candidates, and a new role as the moment they think of someone they know. Location came first, as a hard filter.
- Uses today: candidate location (5,258 of 5,302), skills (5,180) and resume text (5,227).
- New: titles, seniority, tenure and past companies read from the resume text. Seniority is filled for only 212 candidates.
- Smallest: repeat the same test (country match, then skill overlap, no resume parsing) on months with logged impressions.
- Different from Squad's AI matching, which starts from a candidate or a new role. This ranks roles for one recruiter and uses the candidate as the reason.
- Drop if: the repeat also shows no gain. A second risk is in the data: in 754 of 957 dashboard submissions the recruiter already held candidates added more than 30 days before, and only 19 used one.

**C. New-role alert to the best-fit recruiters.**
- Sees: one message per new role, with the reason, to ten recruiters, at most 3 a week (assumption). Once B passes its test, the message names the candidate who fits.
- Why: the call named a role opening as the moment a recruiter thinks of someone.
- Uses today: role embeddings, recruiter history, `Notification` (36 new-roles digests, no recipient id).
- Sent by: email, plus a `Notification` row so it also shows in the app. 178 of 196 recruiters have an email on file. Slack can follow: no recruiter has a `slackUserId`, and 7 Slack sends are recorded, all from September 2025. Whether Squad already emails recruiters is not visible in the dump. **[open]**
- New: an email sender if Squad has none, a recipient on each alert, and delivery, open and pass per alert.
- Smallest: recruiters with history only, run as the test in section 7.
- Drop if: alerted recruiters pick the role up no more often than held-out ones.

Rejected: market facts as a proposal of its own (Squad already shares client pace, so it is a line on A's card); a three-question intake (stated preferences do no better than random on existing roles); capped assignment (needs crowding evidence first).

## 5. Signals to add

Ranked by value against effort.

1. **Impressions with position.** New client event.
2. **Pass with reason.** New, proposal A.
3. **"My roles" adds.** A recruiter putting a role on their own list is the plainest interest signal. The dump has only `SavedRole` and the undated `User.priorityOpportunities_fk_Role`, so log each add with a date. How a role gets onto that page: **[open]**
4. **Candidate fit.** Whether the recruiter holds a candidate who matches on location and skills. In the data today, and no gain in the first test ([0304](decisions/0304-signal-tests.md)). Squad's own AI match and fit score for the pair were also tested: too few picks to tell ([0305](decisions/0305-matcher-signal.md)).
5. **Dated outcomes.** `Update` stage changes, as on proposal A's card. A view. Removes the 60-day lag rule in [0004](decisions/0004-as-of-history-and-leakage-rules.md).
6. **Recruiters active per role.** `CandidateApplication`.
7. **Role open and close history.** `Update` has 327 lifecycle events without the new status.
8. **Client pace.** Days between client stages, from 5.
9. **Fee.** Squad's contracts (assumed); `RateAdjustment` covers 40 recruiters.

### Suggested changes to Squad's data

Gaps found while building Part 1, in the order they block the proposals.

| Suggestion | Gap today | Unblocks |
| --- | --- | --- |
| Log each role shown, with its position | Nothing records what a recruiter saw, so "not interested" and "never saw it" look the same | Learning, and every online test |
| Tag the origin of every submission | Since 27 Jan 2026, 7,043 of 21,092 have no origin, and most look like AI matcher output | A clean interest label |
| Require an email, and ask for a missing one at next sign-in | 18 of 196 recruiters have none, 5 of them active since 1 Dec 2025 | Proposal C |
| Let recruiters set how often they are alerted, and turn alerts off | No alert setting in the dump | Proposal C |
| Prompt for preferences, and ask again when picks stop matching them | 56 of 113 recruiters active since 1 Dec 2025 state any | Recruiters with little history |
| Ask for cities or time zones, and for remote, hybrid or on-site | Location answers are broad: 53 of the 69 recruiters who state one say "USA", which matches 71 of the 80 open roles | A location signal that separates roles |
| Repair the company description | 18 of 155 companies have an overview; `Company.about` holds an error record for most | Cleaner role text |

## 6. How the system learns

```mermaid
flowchart LR
  serve[Serve] --> log[Log]
  log --> label[Label]
  label --> train[Train]
  train --> gate[Offline check]
  gate --> serve
```

- **Labels:** positive is a submission, save or "My roles" add after an impression; negative is a pass or 7 days of no action (assumption).
- **Cadence:** retrain weekly; serve a retrained model only if it passes the offline check in section 7. February 2026 averaged 110 new strong picks a week.
- **Page order and fit:** the page keeps Squad's order. Fit and 14-day popularity compete for the slots in the recommended section. New roles have no popularity, and the page already shows them first.
- **Position bias and exploration:** position is a training feature, fixed at serving. Slots in the recommended section are filled at random from two sources (section 7).
- **Cold start:** 81 of 196 recruiters have never submitted. Their section is filled from popularity.
- **Crowding:** the active-recruiter count is shown and is a feature; direction not assumed. **[open]**

## 7. How Squad would know it works

**Offline check.** Rolling monthly cutoffs, paired bootstrap over recruiters, against popularity, newest first, the length control and shuffled profiles. It catches a broken or weaker model before recruiters see it. It informs and does not decide: the picks it scores were made on Squad's own page, so it favors whatever that page put first.

**Online.** A user split has little power. Of about 117 active recruiters, 60 made a strong pick in the four weeks from 2 Feb 2026. With 58 per arm, that share must rise from 51% to about 75% to be detected (80% power, 5% two-sided). Random slots make each recruiter their own control.

- **Is the model better than popularity?** Each slot is filled at random from one or the other, so position cannot favor either. A pick is credited to the source that placed the role. 85 credited picks detect a 65/35 split (sign test; picks assumed independent), so 100 leaves a little room.
- **Does the alert work?** Per new role, alert a random 10 of the 20 best-fit recruiters. 53 new roles in 68 days gives about 440 recruiter-role pairs in four weeks.
- **Does the list help?** Staggered rollout in three random weekly cohorts. Directional only.

**Primary metric:** credited picks: a first dashboard submission to a role within 7 days of seeing it. **[open]**

**Guardrails:** reach-client rate of those submissions (12.4% of 957 dashboard submissions today, not counting "Application Received"), share marked Duplicate, median days from role creation to first client stage (14.7 today).

**Stopping rule:** stop at 100 credited picks or 12 weeks, whichever is first. Keep the model if the recruiter-level bootstrap interval for its share is above 50%. Otherwise stop building it, and keep the log, the pass reasons and the facts on the card. Stop early only if a guardrail worsens two weeks running (assumption). The pace is a risk: recruiters made 95 strong picks outside the newest ten roles in six weeks, so about half of 12 weeks' worth would have to come through this section.

## 8. Build order

Days are estimates.

1. **Days 1 to 2:** event log and dated-outcome view. Done when a day of traffic replays who saw which role.
2. **Days 2 to 3:** rolling eval with controls and bootstrap. Done when the offline check prints intervals for three cutoffs.
3. **Days 3 to 5:** list with reasons and Pass; client pace on the card. Done when Squad staff can view it as any recruiter.
4. **Days 5 to 6:** candidate fit added to the rolling eval, so it is retested as logged data arrives. Done when it has a row in the offline check.
5. **Days 6 to 7:** random slots. Done when each impression carries its source and position.
6. **Days 7 to 9:** new-role alert with holdout. Done when one new role alerts 10 of 20, logged.
7. **Days 9 to 10:** staggered rollout, metric report, weekly retrain. Done when the first cohort is live.

## 9. Decisions

Default, then what would reverse it.

- **Base order:** Squad's current page order, with the model in a short section of older roles. There is no evidence for or against changing the page. Reversed if the model's slots clearly win.
- **Surface:** roles-page list, then alerts. A proposal; Part 1 is only the recommender.
- **Save:** strong today ([0002](decisions/0002-interest-label-grades.md)). Next, its weight is learned once impressions exist, because only 199 of 386 saves were worked. Reversed if saves turn out to be casual. **[open]**
- **Performance label:** reached client, dated. Reversed if roles die after reaching the client. **[open]**
- **Untagged applications:** weak label. Reversed if recruiters own matches made for them.
- **Crowding:** shown, direction learned. Capped if recruiters avoid busy roles. **[open]**
- **Candidate fit:** left out, because the first test did not hold up. Reversed if a repeat on logged data shows a gain.
- **Location:** a hard filter between a candidate and a role, a soft input for a recruiter's own preference. Reversed if passes say otherwise.

### What the call settled, and what it did not

One person, answering as a recruiter who hires software engineers. Their answers are a reason to test a signal, not to set a weight.

| Heard | Data | Effect |
| --- | --- | --- |
| Location is the first filter on a candidate, then function, titles, seniority, target companies and tenure | Agrees on location: on 11 New York office roles, at least 152 of 195 dashboard submissions were for someone in the area | Location is the filter in proposal B |
| A new role makes them think of someone they know | Cannot say: 892 of 957 dashboard submissions used a candidate added within 7 days, but they may have known that person longer | Tested the same day: no gain that holds up. Proposal B waits for logged data |
| Squad's AI already matches candidates to new roles | It does: 13,092 matches since 27 Jan 2026, 14 past "Application Received" with the client, against 119 of 957 dashboard submissions. A match is a suggestion, so the two are not like for like | Rank roles for the recruiter; do not rebuild the matcher |
| Squad already shares which clients are responsive | Partly recorded: 31 of 80 open roles had a client decision recorded in the last 30 days of data, nearly all rejections | A line on the card, not a proposal |
| A recruiter cannot add their own view of a candidate to a match | Not recorded | Not proposed. Worth a question to Squad |

Still open: why a recruiter passes on a role, what a save means, how a role gets onto "My roles", whether a busy role attracts or repels, and whether the ten picks look right to someone who does this work.

## 10. Not checked

- Whether `Update` stage events are complete; the 14.7-day median rests on them.
- Whether reach-client rate falls as recruiters join a role.
- Whether older candidates in Squad are still available, which decides how much proposal B can do.
- Whether Squad can log impressions, send Slack messages (`slackUserId` is empty in the dump) or supply a role-level fee.
