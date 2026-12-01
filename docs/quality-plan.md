# Quality plan: the journeys that must never break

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

## When the freeze ends

The freeze ends when all four are true, checked in this order:

1. **Every journey passes everywhere**: all sixteen in CI, under all six settings mixes, with no `test.fail`
   marks left.
2. **The concept audit is closed**: each idea in `docs/concept-audit.md` has one owner, and a guard test where a
   grep can catch a copy (like `units.guard.test.ts`).
3. **The polish pass is clean**: each journey's screenshots walked through with the four questions, and every
   "no" fixed; one fresh-eyes run per journey with nothing new.
4. **Five testers say so**: each journey done by all five, average Single Ease Question 6 or more, nothing 5 or
   under left unexplained and unfixed.

**Where it stands (30 Nov, night):**
1. Sixteen journeys (J1–J16), all in CI, all passing in all six mixes locally, no `test.fail` left. ✅
   (CI runs the default mix; the mixes run locally before each batch.)
2. Concept audit: #1–#10 and coaching C1–C8 closed (#10 and C8 decided; guards: units, planText, one Needs you,
   checkinLine, programLine). ✅
3. Polish pass: logged items fixed in two batches; screenshot walkthrough of the new coach screens done (two blank
   switches fixed). Fresh-eyes run over all sixteen journeys on 1 Dec found 8 more (21.90–21.97), all fixed. The
   criterion says "a run with nothing new", so one more clean pass is needed before 3 is done. ◐
4. Testers: not started. The brief is `docs/user-testing-guide.md` (tasks mapped to journeys, ease score after each).
   Next, once 3 is done and the stack is merged (testers need the Play internal build).

Then features come back, one at a time, each naming the journey it touches. A new journey is added when a
feature makes one (it ships with its test), or when testers or the app's metrics show people walking a path
that isn't one of the eight. Not every screen gets a journey: every screen *working* is the job of the screen
tests, tap-target and "can't get stuck" checks; the journeys are the paths that have to feel right.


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
| J9 | A coach's first client: Studio sign-up → invite link → offer → first program (web; client on phone) | F5.1–F5.3, F0.6 | `logit-web/tests/cuj/j9-first-client.spec.ts` |
| J10 | A coach's day on the phone: Needs you, review, reply, nudge | F5.5 (phone) | `tests/cuj/j10-coach-phone.spec.ts` |
| J11 | Build a program from scratch (web) and the client's weeks follow it (phone) | F5.4, F4.3 | `logit-web/tests/cuj/j11-program-builder.spec.ts` |
| J12 | The check-in loop: client fills it on the phone, coach reviews, client sees the reply | F4.4, F5.5 | `tests/cuj/j12-checkin-loop.spec.ts` |
| J13 | A block ends: client's end card, coach's "finished", next block arrives | F5.4, decision 8 | `logit-web/tests/cuj/j13-next-block.spec.ts` |
| J14 | Nutrition coaching: coach sets targets or a meal plan, client logs, coach sees adherence | F5.6, L6 | `logit-web/tests/cuj/j14-nutrition-coaching.spec.ts` |
| J15 | Trying coaching: a Pro user with sample clients, then Studio | F5.0 | `logit-web/tests/cuj/j15-try-coaching.spec.ts` |
| J16 | A client pauses or leaves: both sides, and what the client keeps | F4.6 | `tests/cuj/j16-pause-leave.spec.ts` |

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
- **Every coach journey ends on the client's phone** (Martin, 2026-11-30): what the coach did has to reach the
  client as the right words, numbers and units in the right place, not just exist on the server
  (`journey.phone(who)` opens the client's phone in the same test).
- **J9** A coach signs up for Studio, fills in their profile and makes an invite link without help; a client opens
  it, asks, gets an offer, says yes; the coach sends a program and the client's phone has it on the next open.
- **J10** On the phone the coach sees what needs them first, can review a check-in and reply without the web, see a
  client's week, and nudge a late check-in; nothing on the phone contradicts the web.
- **J11** A multi-week program with a progression rule and a find-your-weights week is built on the web; every
  week's numbers on the client's phone are the ones the builder showed.
- **J12** The client fills the check-in on the phone (weight in their unit, photos optional), the coach sees it
  next to their numbers, replies, and the client sees the reply where they sent it.
- **J13** The block ends; the client's Home says so and offers something to do; the coach is told and plans the
  next block from what happened; the client's phone moves to it without a gap or a repeat.
- **J14** The coach sets targets (or a meal plan); the client's Nutrition shows them as the coach's; the client logs
  a day; the coach sees how close they got, in both apps.
- **J15** A Pro user tries coaching with sample clients, every sample screen behaves like a real client's, and going
  to Studio keeps what they set up.
- **J16** A client pauses (or leaves) from the phone; the coach sees it at once; the client keeps their workouts,
  history and a copy of the program; coming back works.

## Status

| ID | Test written | Passing | Taps · fields · screens | Walkthrough | Polish pass | Last run |
|---|---|---|---|---|---|---|
| J1 | ✅ | ✅ | 160 · 9 · 6 | notes in report | – | 2026-11-29 |
| J2 | ✅ | ✅ | 48 · 3 · 6 | notes in report | – | 2026-11-29 |
| J3 | ✅ | ✅ | 79 · 0 · 4 | notes in report | – | 2026-11-29 |
| J4 | ✅ (lb) | ✅ | 56 · 11 · 5 | notes in report | – | 2026-11-29 |
| J5 | ✅ | ✅ | 141 · 12 · 7 | notes in report | – | 2026-11-30 |
| J6 | ✅ (no food search: phone-only DB) | ✅ | 46 · 13 · 6 | notes in report | – | 2026-11-29 |
| J7 | ✅ | ✅ | 50 · 6 · 6 | notes in report | – | 2026-11-29 |
| J8 | ✅ (web) | ✅ | 13 · 4 · 7 | notes in report | – | 2026-11-29 |
| J9 | ✅ (web + client's phone) | ✅ 7/7 | 29 · 3 · 9 | 21.52–21.55, 21.60–21.65 fixed | – | 2026-11-30 |
| J10 | ✅ (coach's phone + 2 clients' phones) | ✅ 7/7 | 18 · 4 · 7 | 21.56–21.59, 21.62 fixed | – | 2026-11-30 |
| J11 | ✅ (web + client's phone, 4 weeks) | ✅ 7/7 | 34 · 6 · 4 | 21.66 fixed; 21.67–21.69 polish | – | 2026-11-30 |
| J12 | ✅ (client's phone in lb + web in kg) | ✅ 7/7 | 6 · 3 · 4 | 21.70, 21.71 fixed | – | 2026-11-30 |
| J13 | ✅ (client's phone + web) | ✅ 7/7 | 5 · 2 · 5 | 21.72, 21.73 fixed; 21.74, 21.75 open | – | 2026-11-30 |
| J14 | ✅ (web + client's phone) | ✅ 7/7 | 17 · 6 · 7 | 21.76 fixed; 21.77 polish | – | 2026-11-30 |
| J16 | ✅ (web + 2 clients' phones) | ✅ 7/7 | 16 · 3 · 6 | 21.78–21.80 fixed; 21.81 open | – | 2026-11-30 |
| J15 | ✅ (web + phone hand-off) | ✅ 7/7 | 12 · 3 · 7 | 21.82, 21.83 fixed | – | 2026-11-30 |

**Pairwise settings (2026-11-30):** `CUJ_PAIRWISE=1` runs every journey under six mixes (small screen, dark,
Los Angeles time, en-US, server unreachable during workouts; `tests/cuj/support/mixes.ts`) that cover every pair
of those settings. Phone: J1–J7 plus J1-lb and J3-lb, 63 of 63 as expected; web: J8 on a small laptop, 7 of 7.
Account, coach, gym set up and new/experienced are covered by which journey it is.

**Known failures** (marked `test.fail`, so CI stays green and flags the day they start passing): J1-lb, the
empty bar reads 44 lb (21.46, decision #2); J3-lb, an lb import shows kg until the lifter finds Settings (21.48).

How to run them, and what makes one fail: `apps/clients/logit-frontend/tests/cuj/README.md`.

## Decisions (Martin, 2026-11-30)

1. ✅ **A workout before the first week counts, and the plan moves on.** The app never plans the workout just
   done again: weekdays say *when*, the split's order says *what* (Push on Sunday → Pull on Monday). "This
   week" is Monday–Sunday on every screen.
2. ✅ **One first-time flow: the Weight finder, everywhere.** First set at a safe start (empty bar, lightest
   machine or dumbbell step); the effort answer moves the next set (3+ left → up a step, 2 → stay, 0–1 → that's
   the working weight). The empty-bar card and "Find your working weight" card go. Ticking a set with an
   empty weight box asks for the weight instead of logging 0 kg (bodyweight exercises excepted).
3. ✅ **The coach's numbers win.** A weight set by the coach means no first-time card or how-to; a blank one
   gets the Weight finder.
4. ✅ **The onboarding goal fills in the nutrition goal** (Lose fat → lose, Build muscle → gain slowly, else
   maintain; changeable). First nutrition set-up asks only goal, sex (nothing preselected), birth date,
   height and weight (a field on that screen). Formula, trend window, max adjustment and calorie override go
   under "Advanced". Labels capitalised.
5. ✅ **Estimates are rounded to the plate step and say "about"** ("about 85 kg"); logged weights show as
   logged. One formatter (concept audit #1).
6. ✅ **"lb" on screen everywhere**; the stored setting can stay `lbs`.
7. ✅ **The effort question once per exercise, after its last set**, except during the Weight finder (every
   set, it moves the next one). Short sets already re-plan. The progression algorithm gets less effort data:
   needs its own tests.
8. ✅ **The end of a coach's program**: Home shows "<program> is done" with sessions and best lifts, "<coach>
   will send what's next" + Message, and "Repeat last week" / "Train on your own". The coach gets "<client>
   finished <program>" under Needs you.
