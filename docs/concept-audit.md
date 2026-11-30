# Concept audit (2026-11-29)

Step 5 of `docs/quality-plan.md`. Why fixes keep causing new problems: several ideas in LogIt are built in
more than one place, each copy a little different. A fix lands in one copy; the screen next to it still shows
the other. This lists each such idea, where its copies are, what the journey tests caught because of it, and
the one place it should live. Ordered by how often a lifter meets it.

Rule from here on: **one owner per idea.** A screen asks the owner; it doesn't work the answer out again.

## 1. Showing a weight

**Done (2026-11-30):** `units.ts` prints every weight: `formatWeight`, `formatEstimate` ("about 85 kg", to the
plate step), `formatWeightChange`, `formatRate`, `formatBodyweight`, `weightUnitLabel` ("lb", never "lbs").
Core text helpers take the reader's unit; the web reads it from `lib/weightUnit.svelte.ts`. A test
(`domain/units.guard.test.ts`) fails on any new hand-built "kg"/"lbs". Not caught by it: a raw `{unit}` in
markup, which prints the stored "lbs".

**Owner today:** `core/domain/units.ts` (`formatWeight`, `formatLoad`, `roundDisplayWeight`). **Bypassed by 95
lines** that build the text by hand with "kg" on the end (30 in web features, 12 in progression analytics,
5 in the progression algorithms, the rest spread over goals, coach cards, insights, nutrition, social cards,
settings, check-ins). Each progression algorithm had its own `fmtKg`.

**Caught:**
- J4 (lb): Home's Progression card said "3×4 @ 79.37866474995592kg"; Adaptive's reasons said "+2.27 kg" and
  "Your strength estimate is up to 93 kg" to an lb lifter; bench planned at 171 / 165.5 lb (plans rounded to
  2.5 kg, then shown in lb). Fixed on this branch: widget target, Adaptive and Linear wording, 5 lb steps.
- J2: one estimate shown three ways on neighbouring screens: "Last PR 84.6 kg", "Estimated max 84.5 kg",
  "145.8kg" in the Progress list, "≈34.75 kg 1RM" on the finish screen, "85 / 123 / 146" on the import summary.
  The first three fixed on this branch.
- Units are called "lb" in onboarding and "lbs" on every weight box.

**Fix:** only `units.ts` prints a weight. Core functions that return text either take the unit or return
numbers for the screen to format. Then a CI check (a grep for `}kg` / `} kg` outside `units.ts`, like the docs
consistency test) stops new ones. The remaining 90-odd lines are mechanical: about a day. Decide once how
precise an *estimate* is shown (0.25 kg reads as false precision: "≈34.75 kg"); suggested: estimates to
0.5 kg / 1 lb, loads to the plate step.

## 2. "How strong is this lifter now?"

**Done (2026-11-30):** the lifter sees one estimate, Adaptive's `strengthEstimate` (recent sessions, reps left counted): Today's plan, the Why sheet and the exercise page ("Strength estimate") agree. The import chart says "best each month". Coach programs keep their 12-week `estimatesFrom` for percentages (a coach-side choice, said in its doc comment).

**Copies:** `estimated1RM` (Epley, shared, good) is the formula. The *window* differs per screen:
- Adaptive's `strengthEstimate`: best set of the last 4 sessions / 42 days (`adaptiveProgression.ts`).
- Progress / exercise page: best e1RM ever (`getExerciseProgressStory` series max).
- Coach programs: `estimatesFrom` (`programPlan.ts`), `relatedLifts.ts`, `startingPoint.ts`, `phaseHandoff.ts`.
- Import summary: best per calendar month (`summariseHistory`), so "Bench 73 to 85 kg, +12" when the first
  session was 70 kg (+15).

**Caught:** J2's import summary doesn't match the file at first glance; "Today's plan" says "From your strength
estimate of 27 kg" while the exercise page says something else. Both are right by their own window; nothing
tells the lifter which one they're reading.

**Fix:** one `currentStrength(history)` in core with the window written down; every screen that says
"estimate" uses it, and "best ever" is labelled as best ever. Small once decided.

## 3. A lift done for the first time

**Copies (3):** the beginner's "Start with the empty bar: 20 kg … put 2.5 kg on each side" card, the "First
time? Find your working weight" card (both in `StrengthBlock.svelte`), and the Weight finder block in coach
programs (`app.getlogit.weight-finder`).

**Caught:** J1, one beginner, one week: Squat on day A gets the empty-bar card with a weight; Deadlift on day B
gets the other card and no weight at all. The empty-bar card also promises "put 2.5 kg on each side if easy",
then the app ignores the "3+ left" answer it just asked for (re-plan only reacts to reps, 2+ over the aim), and
the card folds away after the first tick.

**Fix:** one first-time flow (the Weight finder is the most complete: it actually moves the weight). Plain
lifters get it too, without the coach wrapping. Needs a mock-up.

## 4. "This week"

**Done (2026-11-30):** decision 1 in `planWeek` (the split carries on after a workout before the week; weeks are Monday to Sunday), and a plan started Friday to Sunday calls those days a "Head start", so Home never shows two different "week one"s.

**Copies:** `weekPlan.ts` (`planWeek`), `weeklyStreak.ts`, `boardWeek.ts`, `programToday.ts`, plus local
calculations in `first-workout/+page.svelte` (`weekStart()`), `SessionCalendar.svelte` (`mondayOf`),
`week-done`, `TodayWidget`, `StreakCard`, `GoalsWidget`, `sessions/+page.svelte`.

**Caught:**
- J1: Sunday Home says "Week one · 1 of 1"; Monday says "Week one · 0 of 3". The first-workout screen says
  "Workout 1 of 1 this week. Your first full week starts Monday."
- J3/J4: a workout done before the first week (Sunday) doesn't move the plan on: Monday is Push / Upper A
  again, two days running. Home also says "This week · 4 of 3".
- J1: week-done and the "workouts on this phone" sheet counted before the last workout was saved
  ("0 days a week", "2 workouts" after three). Fixed on this branch with one saved-workout signal instead of
  each page polling.

**Fix:** `planWeek` is the owner; Home, streak, week-done and first-workout read it. **Decision for Martin:**
does a workout before the first week count, and does it move the plan on?

## 5. The next workout's numbers

**Done (2026-11-30):** one formatter, core `planText` ("20 kg × 10 / 9 / 8"; runs joined by " · "), used by Home, Today's plan, Up next, the summary's "next time" and the progression widget. Logged sets keep their own wording ("Last time 72.5 kg × 5, 5, 5"). Screens with plans gained 12–23 words (budgets raised, on purpose).

**Copies:** one plan (`planSplitDay`), shown by four formatters: Home's Today card (`formatPrescription`, top
set only: "20 kg × 10"), Today's plan ("20 kg × 10 / 9 / 8"), Up next in the workout ("20 × 8, 8, 8"), the
Progression card ("3×10 @ 20kg"), and the first-workout screen ("Next time, Squat 20 kg × 10").

**Fix:** one formatter in `planFormat.ts`, one wording. Small.

## 6. A record

**Done (2026-11-30):** the story's record line is a lift that happened ("Heaviest 75 kg"), named by kind (`recordKind`); an estimate is never called a PR.

**Copies:** `getPersonalRecords` (phone), the finish screen's `recapPrs`, `prNotifications`, profile
`progressStats`, the import summary's PR count (e1RM PRs: "34 PRs found"), the story's "Last PR" (the best of
whichever chart is selected, an estimate by default).

**Caught:** J2: Tricep Pushdown, only ever done at 25 kg × 12, shows "Last PR 35 kg": an estimate labelled as
a lift. The finish screen calls the same kind of thing "Weight PR".

**Fix:** name the kinds (heaviest weight, most reps at a weight, best estimate) in one core function; every
screen says which kind.

## 7. Guided tours

**Done (2026-11-29):** `autoTour` skips while the lifter is tapping or a dialog, menu or sheet is open (bug hunt 21.6); tour taps aren't counted in the journeys.

**Copies:** each screen starts its own tour on a timer (about 0.9 s after the screen).

**Caught:** J1: tick a set within that second and the workout tour opens on top of the effort question,
spotlighting a row that moved. J2/J6: the Home tour opens over the More menu, after "I'll start later", and is
still there the next day; after the first workout it covers the "you did it" moment.

**Fix:** one rule in the tour code: start when the screen has settled and nothing else (sheet, menu, dialog) is
open; never on top of a celebration screen. Small.

## 8. Goals

**Done (2026-11-30):** decision 4: the onboarding goal fills the nutrition goal; first set-up asks only what it needs, today's weight included; the rest is under Advanced.

**Copies:** the training goal from onboarding (`setTrainingGoal`: "Lose fat, keep my strength") and the
nutrition goal (`/nutrition/goal`: lose / maintain / gain) don't know about each other.

**Caught:** J6: after choosing "Lose fat" in onboarding, Nutrition says "Set a goal", the goal screen defaults
to "maintain" and "male", needs "a recent weight" but has no field for it, and shows "Mifflin–St Jeor",
"Trend window 28 days" and "Max adjustment 35 %" on first set-up.

**Fix:** the onboarding goal fills in the nutrition goal; first set-up asks only what it needs (including the
weight), the algorithm settings move behind "Adjust". Needs a mock-up.

## 9. Which machine

**Done (2026-11-30):** it was built (machine picker, places); a machine picked in a workout is for today only (21.36). J5 tests it.

Not a duplicate but a known gap that J5 needs: the machine is chosen per set (`EditSetDialog`), the plan uses
the machine of the most recent set, and "my usual one is taken" has no flow (`TODO.md`, agreed first version
2026-11-12, not built). J5 waits on it.

## 10. Talking to the server without an account

**Decided 30 Nov (Martin away, my call): kept; the privacy policy summary now says so (21.28):** whether food search may ask the LogIt server and Open Food Facts for someone without an account, and the privacy policy saying so.

**Caught:** J1: every workout asked the server for social settings with no account (the share sheet is
mounted in every workout). Fixed on this branch. Food search sends the query to the LogIt server
and Open Food Facts for someone who chose no account: decided 30 Nov to keep it, and the privacy policy's
summary and no-account section now say so (21.28).

## Fixed on this branch

| Finding | Commit |
|---|---|
| After-workout screens counted before the workout was saved | `556047f4` |
| No-account workouts called the server | `556047f4` |
| Strong's Duration (0m) and "Bent Over Row" not recognised | `4a03d7bf` |
| One estimate, three roundings on the exercise page / Progress | `61f4e401` |
| lb: 171 / 165.5 lb plans, kg in reasons, "79.37866474995592kg" | `90072355` |
| Phone `/my-coach` missing from the guide (CI) | `960ce8b6` |

## Coaching (30 Nov, after J9–J16)

The coach journeys kept finding one pattern: the phone and the web each worked a coaching idea out on their own,
and the two copies drifted. Checked by searching both apps for the same wording built in more than one place.

| # | Concept | Where it was built | Drift found | Now |
|---|---|---|---|---|
| C1 | Needs you (what needs the coach) | web Today; phone Coaching; phone Home | phone missed late check-ins, finished programs, weights/maxes found; three wordings | one list and its words in core `coachOverview.ts` (21.56, 21.57) |
| C2 | The client's check-in line | phone Check-ins; web My coach › Check-ins | web said "1 questions"; both rounded lateness up (21.70) | core `checkinLine` |
| C3 | A client's program in one line | web Clients list, client page, hover card | "· week" vs ", week"; "starts" with and without a comma; "not started" vs "not started yet" | core `programLine` |
| C4 | Prices in the client's app | offer card, take button, ask sheet, invite card | four places showed prices against decision 8 (21.63) | no price on any client screen |
| C5 | When something a coach sends shows | phone Home | program, check-in form and new coach only after a reload (21.62, 21.65, 21.71) | Home reloads after every sync and when programs change |
| C6 | Lateness of a check-in | phone, web (client), web (coach) | rounded up from the due hour | calendar days, in `checkinLine` / `daysBetween` |
| C7 | Pause wording | phone Coaching; web My coach | none (same facts, same date format) | left as is |
| C8 | What a client keeps when coaching ends | client's Stop (phone) vs coach's End coaching (web) and its email | phone: "their program … leaves your app"; web and email: "They keep their program" (untrue: the phone dropped it) | the program they were on is kept as their own plan either way (21.79) |
