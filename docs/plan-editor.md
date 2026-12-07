# One plan editor: splits, blocks and programs

Approved by Martin on 7 Dec 2026, after the program replication test. In that test, 10 real programs were entered into the coach builder and only 1 fitted as written. The mock-ups are on the "One plan editor" design canvas.

## What we're building

- **One model.** A split is a plan with one week that repeats. Adding weeks to it makes a block. A coach's program is a plan with an owner and clients. A season is blocks in order towards a date. Today these are `WorkoutSplit`, `Mesocycle` (with its `BlockCell` overrides) and `CoachProgram`, three shapes of the same thing.
- **One table editor**, used on the web and the phone, by lifters and coaches:
  - Each exercise is a row and each week is a column.
  - A cell holds that week's sets, typed the way coaches write them (`3x5+ @75%`, `5@65%, 5@75%, 5+@85%`). The parser is `packages/core/src/domain/planCell.ts`.
  - The cell shows exactly what you'd type.
- **Colours keep the app's existing meaning:**
  - **Blue:** planned by a rule, and it moves when the rule changes.
  - **Black ✎:** typed, and it stays put. This replaces the blocks grid's blue edge.
  - **Blue edge with the old number struck through:** re-planned after a workout.
  - **Dashed "≈":** an estimate that changes after every workout.
- **Progressions fill cells instead of hiding them.** There is one rule for the plan, and any row can have its own: same every week, add weight, reps then weight, the 5/3/1 wave, LogIt Adaptive or a plugin. Rep range and effort come from the cell.
- **Per set** (type, reps, load, RPE, rest, tempo) opens from a cell. It replaces the exercise card form.

## Decisions

1. **"%" means % of their max**, the one expected max LogIt already keeps. Training max is a plan setting ("Work from 90% of their max"), and choosing the 5/3/1 wave turns it on.
2. **A bare `@8` is 8 kg.** Effort needs `RPE` (`@RPE8`, `rpe 8`).
3. **Existing data moves over automatically:**
   - Each `ProgramSet` becomes cell sets, a split becomes a one-week plan, and a block becomes weeks on its plan.
   - The card editor, "See every week" and the blocks grid are removed.
   - Rehearse the migration on a copy of the prod database first.
   - The server keeps accepting the old split shape from older apps for a while, or we require an update.
4. **Coaches on the phone get full cell editing**, one week at a time. Bulk work (paste, multi-select, Fill across rows) is web-first.
5. **A client controls what their coach can do with their own plans:** Nothing, See them, See them and suggest changes (**the default**), or Change them.
   - Changes carry the coach's name, and the client can undo them.
   - A suggestion shows the client's number next to the coach's, with Use / Not this one.
   - The coach's own programs are always the coach's to change.
6. **A coach's program still takes the lead (decision D2)**, but now sits in the client's season as a block instead of hiding the client's own plans.

## Build order

0. **Merge the training-blocks stack (#224–231)** and `fix/program-input`, so the migration converts blocks once and nothing is reworked twice.
1. **Core.** Done.
   - `CoachProgram` is the plan model. New fields: `schedule` (on weekdays, or in order), `repeats`, `workFromPct` (training max), rest days, "same day as the day before", empty-bar starts and a group's lead-in.
   - `plan.ts` holds `splitToPlan(split, block?)`. It keeps the split's day and exercise ids, so logged workouts and a block's typed numbers still match. A block's weeks, week types and typed numbers become the plan's weeks and pinned cells. Going back with `programWeekToSplit` gives the same split.
   - `inOrderNext` picks the next day after the last one done, whatever the calendar says. `programToday` uses it for in-order programs, so A/B and GZCLP rotate instead of restarting each calendar week.
   - % loads and the 5/3/1 wave work from `workFromPct`.
   - Still in `Mesocycle`: a block's running state (start, pause, season, week plans, moved sets). It points at its plan with `plan.kind = "program"`; only the table moves into the plan.
2. **Storage: convert when the editor opens.** Decided 7 Dec. With no real users yet, the risk of moving data wasn't the issue; the deciding factor was the amount of phone code that reads splits directly.
   - Splits, blocks and coach programs stay stored as they are.
   - The editor converts to a plan when it opens (`splitToPlan`) and back when it saves.
   - Older apps keep syncing, and a coach reads a client's own plans from the sync that already exists.
   - What a split can't hold yet (per-set cells: `5@65%, 5+@85%`, RPE, a row's own rule) is added to it as optional fields when the lifter's table needs them. Older apps ignore those fields and read `targets`.
   - Moving everything to one store stays possible later, because the converter is exact both ways.
3. **Web table.** One component for Coaching › Programs, Me › Plan and a client's Plan tab:
   - typing in cells, with what the cell reads as and errors under the cell
   - Per set, Fill the weeks, the right-click menu and keys
   - paste from a sheet, and New program asking only for a name
4. **Progressions in the table:**
   - done / next / ≈ estimate cells
   - the rule popover
   - re-plan reasons
   - typing over one week (for this client or everyone on the plan)
   - plugin stages
5. **Phone:**
   - the plan screen with weeks, and "+ Week" (replaces "Run as a block")
   - a day for one week, the cell sheet with its key row, the Fill sheet
   - in order with "Next"
   - who set each number
6. **Coach access:**
   - the client setting under More › My coach
   - the coach's Plan tab on a client, showing their season and own plans
   - suggestions in the client's inbox
7. **Remove the old editors.** Then re-enter the same 10 programs as the acceptance test. The 5/3/1 target is under 100 fields; today it takes 952. Then a real PT builds one of their own programs.

Steps 1–7 are built (7 Dec 2026). The acceptance test found 6 of 10 programs fit as written (5/3/1: 83 fields, about 13 minutes); the scorecard is in the replication test doc.

## Round 2: every kind of set, group and session

The re-run left four gaps: rest-pause and drop sets need Per set for every cell, a weekday program can't repeat its weeks, and cardio, mobility and timed circuits still use the old cards. Mock-ups approved 7 Dec (canvas rows ST, RW and TF).

### Decisions

1. **Type the short form, show words.** `4x12 RP` shows as "4 × 12, then 1 rest-pause". Clients read the words.
2. **Which sets a mark applies to.** `RP`, `+2 drops` and `myo` apply to the last set of their group, like `+`. `F`, `/side`, `@2rir` and `@-10%` apply to every set.
3. **`@-10%` is off the cell's first set** (top set and back-offs). **RIR is stored as RPE** (2 RIR = RPE 8), so progression and history read one number.
4. **Groups look like the workout's groups:** a grey header and a grey rule, no colour of their own. Set types use the existing `SET_TYPE_META` badges.
5. **In a group, a member's sets are its rounds.** `0:60, 0:45, 0:30, 0:15` gives each round its own time; `21, 15, 9` steps the reps.
6. **Repeat weeks: "After the last week"** ends the plan or starts again (a number of times, or until they stop). Each time round: the same numbers, the max they work from goes up by a step per lift (upper body +2.5 kg, lower body +5 kg by default), or LogIt Adaptive from the `+` sets. Optional deload or test week between rounds. A coach's program repeats a number of times by default; a lifter's own plan until they stop. Typing over a repeated week asks once: only this round, or this week in every round. The word is "round".
7. **Cardio cells list pieces:** `8x500m /3:30`, `3000m, 2500m, 2000m`, `@2:05/500m`, `@zone2`, `@hr140-150`. Rest that grows with the piece is typed per piece.
8. **Mobility cells are strength cells:** `2x10/side`, `0:30-2:00/side`, `5min`.
9. **Timed groups:** the group header holds how it runs (rounds, every minute, as many rounds as possible, for time, intervals) and its score. EMOM stops being plugin-only. Progression and history read the score.
10. **A missing exercise or drill can be made from Add**, and it goes into the coach's library.

### Build order

8. **Kinds of set.** The cell parser and the words a cell shows; the How to write a cell panel; Per set's new types and settings (drops, rest-pause mini-sets, myo-reps, clusters); the phone's chips; the workout screen for rest-pause and drops.
9. **Groups in the table.** Supersets, giant sets and circuits as bracketed rows; right-click to group; a round per set.
10. **Repeat weeks.** After the last week (web and phone), greyed rounds that fold, the typed-over choice, Home's "round 2 of 4".
11. **Cardio and mobility in cells,** and making a missing exercise or drill from Add. The client's piece and hold screens.
12. **Timed groups.** The header dialog, the client's EMOM, AMRAP, For time and interval clocks, and scores.
13. **Re-run the 10 programs.** Target: 9 of 10 as written.

Steps 8–13 are built (7 Dec 2026). The re-run: 10 of 10 as written, every cell checked (5/3/1 for Beginners 47
fields, about 6 minutes; Shortcut to Size without Per set). Not built: a deload or test week between rounds, a rest
countdown between cardio pieces, a beep each minute of an EMOM, and progression reading a timed group's score.
