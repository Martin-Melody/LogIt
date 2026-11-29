# Quality plan: eight journeys that must never break

Agreed 2026-11-29. The app had grown faster than its parts were joined up: 121 phone screens and 73 web
pages, 612 commits in 30 days (124 of them fixes), 20 bug-hunt rounds. Testing every combination is
impossible, so instead:

1. **Feature freeze** until the journeys below pass and have had a polish pass. Fixes only.
2. **Eight critical journeys**, each with a written "what good looks like".
3. **One end-to-end test per journey**, run through the real screens from a clean start (nothing seeded
   into storage), in CI. A red journey blocks the merge.
4. **Pairwise settings per journey** (kg/lb, coach or not, offline, new or experienced, gym set up or not):
   every *pair* of values is covered in ~20 runs instead of every combination. Most failures come from one
   setting or two settings together (NIST combinatorial-testing research).
5. **Concept audit** (`docs/concept-audit.md`): every idea that's built in more than one place, merged
   into one, so a fix lands once.
6. **Polish pass** journey by journey, from the screenshots each journey test saves.
7. **Hidden from testers:** community plugins (LogIt's own plugins stay).
8. **Testers in rounds of 5**: watch, fix, then the next 5.
9. **After the freeze:** bugs are fixed as they come in; one feature at a time, each naming the journey it
   touches and extending that journey's test.

`docs/user-flows.md` stays the full map. These eight are the part of it that has to be perfect.

## Works is not the same as easy

An end-to-end test proves a journey *can* be done. It says nothing about whether it's convoluted. Ease
gets measured four ways, from cheapest to most honest:

| Layer | What it catches | Who / when |
|---|---|---|
| **Effort count** | Every journey test records its *interaction cost* (NN/g): taps, fields typed, screens and sheets opened, choices made, scrolls needed to reach the next button, words on each screen, waits. Each journey has a budget in `tests/cuj/budgets.json`; a change that makes a journey cost more fails CI until the budget is raised on purpose, in the PR. | automatic, every PR |
| **Cognitive walkthrough** | At every step of a journey, four questions: will they *want* to do this step, will they *see* the control, will they *know* it does what they want, will they *see* it worked? A "no" is a finding, even when the test passes. | from each journey's screenshots, once per polish pass |
| **Fresh-eyes run** | Someone (or an agent) with no knowledge of the app gets only the goal ("log today's workout") and narrates where they hesitate, misread or go the wrong way. | once per polish pass |
| **Real people** | Testers in rounds of 5 do the journeys; after each one they answer the Single Ease Question (1–7, "how difficult or easy was this?"); anything 5 or under gets a "why?". Task success and time recorded. Average across products is about 5.5. | each tester round |

After launch the same journeys become funnels in the app's metrics: how many who start each one finish
it, and where they drop off.

## The journeys

| ID | Journey | Flows | Test |
|---|---|---|---|
| J1 | New lifter's first week, no account | F0.1, F1.1, F1.4 | `tests/cuj/j1-new-lifter.spec.ts` |
| J2 | Progress you can trust (estimates, PRs, re-plan) | F2.1, F2.3 | `tests/cuj/j2-progress.spec.ts` |
| J3 | Experienced lifter imports Strong/Hevy and trains a week | F0.3, F1.1 | `tests/cuj/j3-import.spec.ts` |
| J4 | Experienced lifter without an import (best lifts, own way) | F0.2, F1.1 | `tests/cuj/j4-experienced.spec.ts` |
| J5 | Usual machine taken / training at another gym | F2.1 | `tests/cuj/j5-machine-gym.spec.ts` |
| J6 | A day of food against targets | L6 nutrition | `tests/cuj/j6-food-day.spec.ts` |
| J7 | Client: coach's link → account → week 1 of the program | F0.6, F4.3 | `tests/cuj/j7-client.spec.ts` |
| J8 | Coach reviews a check-in and changes the program (web) | F5.5, F5.4 | `logit-web/tests/cuj/j8-coach.spec.ts` |

### What good looks like (draft, for Martin to correct)

Every journey also passes the eight "can't get stuck" checks in `docs/user-flows.md`, and the test fails
on any console error or any 4xx/5xx the app didn't ask for.

- **J1** Open the app → five questions or fewer → a plan that names this week's days → first workout
  shows warm-ups and a weight for every set without typing one → rest timer runs on its own → finish
  shows what you did → the next workout's weights come from what you just did. A week later Home says
  how the week went and what's next. No dead ends, no "kg" next to a bodyweight exercise, no empty card.
- **J2** After a few weeks: each lift's chart, best set and estimate agree with the sets logged; a PR
  shows once, on the right set; a short set re-plans the rest of the session and undo puts it back.
- **J3** Pick the export → see what was found (sessions, lifts, split) before saving → first workout's
  weights come from the import, not from zero.
- **J4** Type best lifts (kg or lb) → the plan's first weights are a sensible share of them → the first
  session confirms or corrects them without an extra screen.
- **J5** In a workout, swap to another machine or another gym → weights convert to that machine's
  steps → the history of the lift stays one history.
- **J6** Targets set → log breakfast from search, lunch from a saved meal, a snack by barcode or quick
  add → the day's totals and the targets agree on every screen that shows them.
- **J7** Coach's link → ask → offer → account → program arrives → week 1 Monday shows the coach's
  sessions with the coach's words, and nothing from the app's own plan competes with it.
- **J8** Check-in arrives → coach sees it next to weight, training and food → replies → changes next
  week's program → the client's phone shows the change on the next open.

## Status

| ID | Test written | Passing | Taps · fields · screens | Walkthrough | Polish pass | Last run |
|---|---|---|---|---|---|---|
| J1 | ✅ | ✅ | 160 · 9 · 6 | notes in report | – | 2026-11-29 |
| J2 | ✅ | ✅ | 48 · 3 · 6 | notes in report | – | 2026-11-29 |
| J3 | ✅ | ✅ | 79 · 0 · 4 | notes in report | – | 2026-11-29 |
| J4 | ✅ (lb) | ✅ | 56 · 11 · 5 | notes in report | – | 2026-11-29 |
| J5 | ❌ waits for switching machines mid-workout (`TODO.md`) | – | | – | – | |
| J6 | ✅ (no food search: phone-only DB) | ✅ | 46 · 13 · 6 | notes in report | – | 2026-11-29 |
| J7 | ✅ | ✅ | 50 · 6 · 6 | notes in report | – | 2026-11-29 |
| J8 | ✅ (web) | ✅ | 13 · 4 · 7 | notes in report | – | 2026-11-29 |

How to run them, and what makes one fail: `apps/clients/logit-frontend/tests/cuj/README.md`.

## Decisions waiting for Martin

1. **A workout before the first week** (onboarding's "Start now" on a Sunday): does it count, and does it move the
   plan on? Today Monday repeats it (Push / Upper A two days running) and Home counts it in one place and not
   another (concept audit #4).
2. **One first-time flow** for a lift never done: empty-bar card, "find your working weight" card or the Weight
   finder (concept audit #3). Includes: should "3+ left" move the next set up on a first workout, and what happens
   when a set is ticked with an empty weight box (today: 0 kg logged).
3. **Coach's numbers vs first-time help**: a client whose coach set every weight is still told "First time? Find
   your working weight" and offered that how-to.
4. **The training goal and the nutrition goal**: should "Lose fat" in onboarding fill in the nutrition goal, and
   how much of the goal screen should a first-timer see (concept audit #8)?
5. **How precise an estimate reads**: "≈34.75 kg", "84.5 kg for one rep" (concept audit #1).
6. **"lb" or "lbs"** everywhere.
7. **The effort question after every set** is half the taps of logging a workout (13 of ~35). Keep, fold, or
   ask once per exercise?
8. **The end of a coach's program** on the client's Home: what it should say.
