# User flows

Where people start, every path from there, who gets told what along the way, and what a coach can
do on the phone vs the web. `docs/testing-personas.md` says **who** the users are; this says
**where they start and where they can go**, and keeps the score.

Features were built on top of each other, so a mistake early in a flow carries all the way up.
That's why flows are in layers and each one names what it depends on: test bottom-up, and when a
lower flow changes, recheck everything that lists it.

## Rules

- **Every PR that adds or changes a screen, a step or a notification names the flow IDs it touches
  and updates their rows here.** A new screen with no row isn't finished.
- A new kind of user or way in gets a start row (S or C) before its flows are built.
- **A new coach setting gets an R row (table E): what it changes on the client's phone.** One that
  touches the workout also gets a test in `coachSettingsReach.test.ts`. Saved but unused isn't finished.
- Status cells: `✅` checked and fine · `❌` broken (link the finding in `docs/bug-hunt-findings.md`) ·
  `–` not checked yet. Record the date and the commit in **Last checked**.
- Not every start × flow pairing gets tested. Each flow row lists the starts that matter for it.

## Can't get stuck (check on every screen of a flow)

1. **Back** goes to the previous screen or sheet, never somewhere surprising; the system back does the same.
2. **Cancel / close / swipe a sheet down** works and leaves nothing half-saved.
3. **App killed or closed halfway** (incl. onboarding): reopening lands somewhere sensible, nothing lost or doubled.
4. **Offline / flaky network**: says so, keeps what it can, recovers when back online.
5. **Empty**: no data, no plan, no coach, no clients. Says what to do next, with a button.
6. **Not allowed** (plan-gated, not your client, read-only after a downgrade): says why and offers the honest next step.
7. **Wrong order**: a deep link, push or email opened before the thing it points at exists (no app, signed out, other account).
8. **Two devices**: what one does shows up right on the other.

"Exits" in the flow tables means these eight were walked.

## A. Where people start

### Lifters

| | Arrives as | Already true | Personas |
|---|---|---|---|
| S1 | New, no gym experience | nothing (experience `new` → days → plan) | P0, P1 |
| S2 | New, under 2 years | may know best lifts, may bring history | P2 |
| S3 | New, 2+ years | best lifts, picks how weights are set (5/3/1, Adaptive…) | P3 |
| S4 | New, competes | as S3, plus DOTS / total goals | P4 |
| S5 | New, brings a Strong or Hevy export | months of history, split found in it | P3, P4 |
| S6 | New, here for a coach: code / QR / link on the phone | coach's program, no own plan | P10 |
| S7 | New, here for a coach: `/c/[code]` on the web first, app later (maybe paid first) | package and maybe a payment before any app | P11 |
| S8 | A few weeks of sessions, **no account**, then finds a coach | data only on the phone, own split | T4 |
| S9 | A few weeks of sessions, Free/Pro account, then finds a coach | synced data, own split | T4, P11 |
| S10 | Just tracks, skips the plan | no plan, suggestions off | P5 |
| S11 | Returning: new phone, or signs back in | data on the server, empty phone | P7 |
| S12 | Self-hosted server | everything unlocked | P13 |
| S13 | Web only, never installs the app | dashboard first | P2, P4 |
| S14 | Second person on the same phone | another account or offline profile already there | P13 |
| S15 | Shared link / share-to-LogIt / push opened on a fresh install | the thing it points at, but no app state | P0 |

### Coaches

| | Arrives as | Already true | Personas |
|---|---|---|---|
| C1 | New, "I coach people" on the phone, trains too | Studio (or trial), own plan as well | P8 |
| C2 | New, "I coach people", doesn't train | Studio, no plan | P9 |
| C3 | Lifter with weeks of data who starts coaching | Pro → Studio, own history | T6 |
| C4 | Signs up on the web dashboard first | no phone yet | P8 |
| C5 | Phone only, never opens the web | everything has to be possible, or clearly pointed to the web | (new) |
| C6 | Self-hosted server | Studio features unlocked, no Stripe | P13 |
| C7 | Studio → Pro with clients attached | clients read-only | P9 |

## B. Flows

Layers: **L0** arrival · **L1** first workout and first week · **L2** everyday training ·
**L3** account, sync, plan changes · **L4** being coached · **L5** coaching · **L6** everything else.
Notification IDs (N…) point to table C.

### L0 Arrival

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F0.1 | Install → welcome → goal → experience → days → plan | S1–S4 | – | N30 priming | – | – | – | |
| F0.2 | Best lifts (lb / kg) and style | S2–S4 | F0.1 | | – | – | – | |
| F0.3 | Import Strong / Hevy during onboarding, split found | S5 | F0.1 | | – | – | – | |
| F0.4 | Skip the plan, just track | S10 | F0.1 | | – | – | – | |
| F0.5 | "I have a coach" → account → code / QR → what they may see → connect → "Pat is your coach" (where My coach is) | S6 | F3.1 | N1, N2 | – | – | – | 2026-12-02: every way into coaching (code, invite, ask, offer) ends on /my-coach?joined=1 |
| F0.6 | `/c/[code]` on the web → ask / accept offer → pay → get the app → sign in | S7 | F3.1 | N3–N8, E1 | – | – | – | |
| F0.7 | "I coach people" → what a coach's day is → account → Studio → "I train too" on/off | C1, C2 | F3.1 | | – | – | – | |
| F0.8 | Coach signs up on the web dashboard | C4 | F3.1 | | – | – | – | |
| F0.9 | Sign in on a new phone, or a second account on this phone | S11, S14 | F3.1 | | – | – | – | |
| F0.10 | Self-hosted server picked at sign-up | S12, C6 | – | | – | – | – | |
| F0.11 | Link or push opened on a fresh install | S15 | – | | – | – | – | |

### L1 First workout and first week

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F1.1 | First workout from the plan: warm-ups, sets, rest, finish | S1–S5 | F0.1–F0.3 | N31 rest alert | – | – | – | |
| F1.2 | Unplanned first workout | S10 | F0.4 | N31 | – | – | – | |
| F1.3 | First workout from a coach's program | S6, S7 | F0.5, F0.6 | N31 | – | – | – | |
| F1.4 | Week done screen, the plan for week 2 | S1–S5 | F1.1 | N30 reminders | – | – | – | |
| F1.5 | Missed day in week 1 | S1–S6 | F1.1 / F1.3 | N30 | – | – | – | |

### L2 Everyday training

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F2.1 | Normal day: open → workout → re-plan / swap / undo → finish | all lifters | F1.* | N31, N20 cheers | – | – | – | |
| F2.2 | Change days or split, switch to a built-in program | S1–S5, S8, S9 | F2.1 | | – | – | – | |
| F2.3 | Progress, PRs, insights, goals, streak | all lifters | F2.1 | | – | – | – | |
| F2.4 | A break (pause), coming back | all lifters | F2.1 | N30 | – | – | – | |

### L3 Account, sync, plan changes

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F3.1 | Make an account (incl. from an offline profile with data) | S1–S10 | – | none (no sign-up email) | – | – | – | |
| F3.2 | Free → Pro trial → paid / expired → Free | S1–S5, S9 | F3.1 | | – | – | – | |
| F3.3 | Two devices in sync | S9, S11, S13 | F3.1 | | – | – | – | |
| F3.4 | Forgot password, sign out, delete account | all | F3.1 | E3 | – | – | – | |
| F3.5 | Move server | S12 | F3.1 | | – | – | – | |

### L4 Being coached

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F4.1 | Lifter with history finds a coach: **no account** → account → connect; whose plan wins, what the coach sees | S8 | F3.1, F0.5 | N1, N2 | – | – | – | |
| F4.2 | Same with an account and a running split | S9 | F0.5 | N1, N2 | – | – | – | |
| F4.3 | Coach sends a program → client starts it → trains it | S6–S9 | F4.1/F4.2 | N9 | ✅ | ✅ | – | 2026-11-28 (d887590e, round 20) |
| F4.4 | Check-in due → fill in (photos, weight) → coach reviews → reply | S6–S9 | F4.3 | N10, N11 | ✅ | ❌ 20.14 | – | 2026-11-28 (d887590e, round 20) |
| F4.5 | Nutrition plan and assigned habits arrive | S6–S9 | F4.3 | N12, N13 | ✅ | ✅ | – | 2026-11-28 (d887590e, round 20), habit only; meal plan not checked |
| F4.6 | Messages both ways, reactions | S6–S9 | F0.5 | N14, N15 | ✅ | ✅ | – | 2026-11-28 (d887590e, round 20) |
| F4.7 | Paid package: paid → failed → coach's rule → `/pay/fix` → fixed / stops | S7, S9 | F0.6 | N16, E4, E5 | – | – | – | |
| F4.8 | Coach pauses, goes quiet, changes the package | S6–S9 | F4.3 | N17 | – | – | – | |
| F4.9 | Client leaves the coach / coach ends it: what stays, way to a new coach | S6–S9 | F4.3 | E6 | – | – | – | |
| F4.10 | Switches to another coach | S6–S9 | F4.9 | N1–N8 | – | – | – | |

### L5 Coaching

| ID | Flow | Starts | Depends on | Notifications | Works | UI | Exits | Last checked |
|---|---|---|---|---|---|---|---|---|
| F5.1 | First day: sample clients, invite the first client (link / username) | C1–C6 | F0.7 / F0.8 | N1 | ✅ | ❌ 20.16 | – | 2026-11-28 (d887590e, round 20), username invite only |
| F5.2 | Links: free / paid elsewhere / Stripe, with questions | C1–C4 | F5.1 | | – | – | – | |
| F5.3 | A request arrives → offer / waiting list / not a fit → client takes the spot | C1–C6 | F5.2 | N3–N8, N18, E1 | – | – | – | |
| F5.4 | Build a program (library, blocks, weeks) → send → client starts | C1–C6 | F5.3 | N9 | ✅ | ✅ | – | 2026-11-28 (d887590e, round 20), program saved through the API, not clicked in the builder |
| F5.5 | Check-in forms → review → reply; month reports | C1–C6 | F5.4 | N10, N11, N19 | ✅ | ✅ | – | 2026-11-28 (d887590e, round 20) |
| F5.6 | Nutrition plan, habits, swap rules, charts for a client | C1–C4, C6 | F5.3 | N12, N13 | – | – | – | |
| F5.7 | A day on the phone only: needs you → reply → quick check-in → "plan it on the web" | C5 | F5.3 | N14, N18 | ✅ | ✅ | ✅ Edit on the web | 2026-11-28 (69525817): Coaching tab, Home Needs you, client page and program view against web-built data |
| F5.8 | Program ends → plan the next block | C1–C6 | F5.4 | | – | – | – | |
| F5.9 | Payments: Stripe Connect set-up, a client's payment fails, coach's rule | C1, C2, C4 | F5.2 | N16, E4, E5 | – | – | – | |
| F5.10 | Coach trains as well: own plan and clients side by side | C1, C3 | F5.1, F2.1 | | – | – | – | |
| F5.11 | Studio → Pro with clients (read-only), and back | C7 | F5.3 | | – | – | – | |
| F5.12 | Ending coaching with a client | C1–C6 | F5.3 | E6 | – | – | – | |

### L6 Everything else

Nutrition, habits, social, friends, groups, events, plugins, music, mobility. Their journeys are in
`docs/testing-social.md` and `docs/testing-friends.md`. Add a row here when one of them becomes a
step inside a flow above (e.g. the nutrition prompt after workout 2).

## C. Notifications

What gets sent, to whom, how and when, read from the API on main fb017a2f (`PushDispatcher`,
`NotificationType`, the email senders) on 2026-11-28. **Push** goes to anyone with a phone signed in
(FCM), **Inbox** is the bell in the app, **Email** only where it says. Pushes respect Pause all, the
per-type switches and quiet mode; reading the thing in the app first drops the push.

| ID | When | Who gets it | Push | Inbox | Email | Notes |
|---|---|---|---|---|---|---|
| N1 | Coach invites a client by username | client | at once | ✅ | – | `CoachInvite` |
| N2 | Client accepts a coach's invite | coach | at once ("accepted your coaching invite") | ✅ | – | `CoachJoined`; declining tells nobody (on purpose: Instagram doesn't either) |
| N3 | Client asks to be coached (link / code) | coach | at once ("asked you to coach them") | ✅ | – | `CoachRequest`; the coach's auto reply still goes to the client as a message |
| N4 | Coach makes an offer / changes it / withdraws it | client | at once ("offered you a spot"…) | – | E1 if no app yet | |
| N5 | Coach puts them on the waiting list | client | at once | – | E1 if no app yet | |
| N6 | Coach says not a fit / reopens | client | at once ("answered your request") | – | E1 if no app yet | |
| N7 | Client takes the spot | coach | at once ("took the spot") | – | – | |
| N8 | Client withdraws their request | coach | at once | – | – | |
| N9 | Coach sends / updates a program | client | at once | ✅ | – | `CoachProgram`; check an edit doesn't push every save |
| N10 | Check-in due | client | phone-local, 9:00 the day before it closes | – | – | `checkinReminders.ts`; only with notifications already allowed and the Coaching switch on; tap opens Check-ins |
| N11 | Client sends a check-in | coach | gathered like likes (at most one per 4 h: "2 check-ins") | ✅ | – | `CoachCheckin`; once per check-in, not on later edits or drafts |
| N12 | Coach sends a nutrition plan | client | at once | ✅ | – | `CoachMealPlan` |
| N13 | Coach gives a habit | client | at once ("gave you a habit") | ✅ | – | `CoachHabit`; on assigning, not on every edit |
| N14 | Coach message | client | at once ("sent you a message", never the words) | – | – | sample clients never push |
| N15 | Client message, reaction | coach | at once | – | – | reactions pushed since #142 |
| N16 | Stripe payment fails | client, coach | client: at once | client ✅ | E4 client, E5 coach | `CoachPaymentFailed` |
| N17 | Pause / resume / end / stopping / package change, refund (either side) | the other person | at once, as a message, said in words ("paused coaching", "suggested a different package"…) | – | E6 on end | |
| N18 | Offer ran out | coach | ❓ | – | – | shows in "Needs you" → Decide |
| N19 | Coach sends a month report | client | at once ("sent you your November") | – | – | |
| N20 | Cheer mid-workout | lifter | only while training | ✅ | – | |
| N21 | Likes, comments, follows, mentions, reposts | the person | bundled, at most one per 4 h | ✅ | – | |
| N22 | Group notes, requests, events (new / changed / cancelled / reminder), reports, post replies | members / organisers / mods | per settings | ✅ | – | see `docs/testing-friends.md` |
| N23 | Direct message | recipient | at once, unless it lands in requests | – | – | Instagram rule |
| N30 | Workout reminder | lifter | phone-local | – | – | `workoutReminders.ts`, never through the server |
| N31 | Rest over | lifter | phone-local | – | – | `restTimerService.ts`, exact-alarm prompt |

| ID | Email | To | When |
|---|---|---|---|
| E1 | Coach answered your request | client with no app yet | per unread run; stop link |
| E2 | Plugin review result | plugin owner | admin approves / rejects |
| E3 | Reset password | account | forgot password |
| E4 | Payment failed, fix it | client | Stripe failure |
| E5 | A client's payment failed | coach | Stripe failure |
| E6 | Coaching ended | the other person | client leaves / coach ends |

❓ rows are what the code didn't answer; settle each one as **sent** or **deliberately not sent**
(with the reason) when its flow is checked. N2, N3, N10, N11, N13 and N17 were settled on 2026-11-28.

## D. Coaching: phone vs web

What a coach can do where. Updated 2026-11-28 on feat/coaching-notifications (c9beacde…69525817):
the Coaching tab, Home's Needs you card, the client page and the read-only program view.
**Phone** means the coach's own phone app (the Coaching tab on the bar for Studio). **"Points to web"** means the
phone says so and links there, rather than leaving the coach with nothing.

| Job | Phone | Web | Points to web? | Notes for later |
|---|---|---|---|---|
| See what needs me today | ✅ Needs you on Home and the Coaching tab: Reply · Check-ins · Decide | ✅ Today | – | |
| Reply to messages, react | ✅ | ✅ | – | |
| Look at a check-in, mark it reviewed | ✅ quick sheet | ✅ full | – | |
| Answer a request: offer / waiting list / not a fit | ✅ as a conversation | ✅ | | check making an offer with a price on the phone |
| Invite a client | ✅ Invite a client sheet: your links, QR (full screen too), share/copy, username, sent invites | ✅ | – | 2026-12-02 overhaul (canvas Hb4rzcNx34mo6QmE5WHNTu) |
| Make / edit links, packages, questions | ⚠️ links yes (same options as the web); packages, questions no | ✅ | ✅ packages: "Open payments on the web" | |
| Stripe set-up, payments | ❌ | ✅ | ❓ | likely stays web-only (Stripe onboarding) |
| See the client list | ✅ with where each is (program week, sessions this week) | ✅ roster with state | – | |
| See a client's workouts, progress, nutrition, habits | ✅ this week vs plan, last workout vs plan, weight, food days, habits | ✅ | ✅ Edit on the web | progress charts and food detail stay web-only |
| Build a program | read-only: any week, stretches, plan beside done | ✅ builder | ✅ Edit on the web | old phone editor retired |
| Plan the next block | ❌ | ✅ | ✅ "Plan it on the web" | |
| Check-in forms | ⚠️ basic | ✅ | – | |
| Nutrition plan, habits, swap rules, charts | ❌ | ✅ | ❓ | |
| Exercise library, sharing | ❌ | ✅ | ❓ | |
| Month reports | ❓ | ✅ | ❓ | |
| Sample clients / practice | ❌ | ✅ | ❓ | |
| Pause, end date, end coaching with a client | ❓ | ✅ | ❓ | |
| Own training | ✅ | ✅ | – | |
| Find coaching at all | ✅ Coaching tab (takes Social's place once) + Home card; tabs Clients / My coach (your own coach) | ✅ in the sidebar | – | |

Mock-ups for the coach's phone (Coaching tab + Home card, a client, their program read-only) and the client's My coach: https://claude.ai/artifact/Hcxuoq7HVwYWYvbBywFsRj (2026-11-28, waiting for Martin's OK).

`❓` = to check when F5.7 is walked. Every `❌` without "points to web" is a place a phone-only
coach (C5) gets stuck, so each one is either a phone feature to plan or a "do this on the web"
button to add.

## E. Coach settings → the client's phone

Everything a coach sets on the web has to change what the client gets on their phone; a setting
that's only saved tells the coach something that isn't true. One row per setting. **Test** is
where it's proven: `coachSettingsReach.test.ts` (core) builds the workout exactly as the phone
does (`programWeekSession`, called by `startSessionFromProgramDay`). A new coach setting gets a
row here and, if it touches the workout, a test there.

### The workout (program builder)

| ID | Setting | On the client's phone | Test | Status |
|---|---|---|---|---|
| R1 | Sets, reps, weight, rest | The workout's sets and rest timer | R1 | ✅ |
| R2 | Load as % of max | Weight from their estimate | R2 | ✅ fixed 2026-11-28 (was 0 kg in a program that doesn't progress) |
| R3 | Linear rule, step | Weight goes up each week | R3 | ✅ |
| R4 | Adaptive rule, reps in reserve | Weight from their estimate | R4 | ✅ |
| R5 | Deload week | Half the sets, same weight, progression pauses | R5 | ✅ |
| R6 | Deload with nothing to plan from | Still half the sets | R6 | ✅ fixed 2026-11-28 |
| R7 | Intro / heavy / own week types | Load and reps change | R7 | ✅ |
| R8 | Test week | Last set is "as many as you can" | R8 | ✅ fixed 2026-11-28 (the "+" was dropped) |
| R9 | Phases (stretches) | Each phase starts its own progression | R9 | ✅ |
| R10 | Find your weights / Find your max | The lift runs as the Weight / Max finder | R10 | ✅ (round 20 on the phone) |
| R10b | What the finder found, before the coach checks it | Plans the next weeks | R10b | ✅ fixed 2026-11-28 (the estimate ignored the finder's sets, 20.25) |
| R11 | Coach checks the found weights | They plan the weeks after | R11 | ✅ |
| R12 | An exercise's numbers for some weeks | Those weeks' sets | R12 | ✅ |
| R13 | An exercise for some weeks only | Only in those weeks | R13 | ✅ |
| R14 | Warm-ups on / off | Planned in or left out | R14 | ✅ |
| R15 | Supersets, rests in them | Grouped, with the rests | R15 | ✅ |
| R16 | Circuit, add a round | Rounds go up every two weeks | R16 | ✅ |
| R17 | Mobility sets, hold goal, progression | The drill's sets and goal | R17 | ✅ |
| R18 | Cardio time, distance, intervals, effort | "Planned: …" on the block | R18 | ✅ |
| R19 | A block newer than their app | Left out, "Update LogIt" on the day | R19 | ✅ (unit only, 20.22) |
| R20 | A plugin's rule | The plugin's numbers | R20 | ✅ |
| R21 | Note on an exercise, drill or activity | The coach's line under its name | R21 | ✅ 2026-11-28 |
| R22 | Target RPE on a set | In the plan strip, or "@8" under each set | R22 | ✅ 2026-11-28 |
| R23 | Tempo on a set | In the plan strip | R23 | ✅ 2026-11-28 |
| R24 | Mobility drill for minutes | One timed set with the hold timer, "Planned: 5 min" | R24 | ✅ 2026-11-28 |
| R25 | Left / right apart on a weighted exercise | **Nowhere** (one set) | todo | ❌ the workout can't log it for weights yet |
| R26 | Approved swaps per exercise | First in the swap sheet | – | wired, walked in round 20 |
| R27 | Swap rule (may they swap at all) | Swap sheet allows / asks / blocks | – | wired, not walked |
| R28 | What happens at the top of the stack | Harder exercise / slower / ask / pin | – | wired, not walked |
| R29 | How-tos and when to show them | Before the first session, on the exercise | – | wired, not walked |
| R30 | Start date or "when they tap Start" | Home and the program page | – | wired, walked in round 20 (manual only) |
| R31 | The plan's numbers on Home | Next day card and Progression card show what the workout will start with | programTargets.test | ✅ 2026-11-28 (20.20, 20.26) |

### Everything else

| ID | Setting | On the client's phone | Status |
|---|---|---|---|
| R40 | Meal plan: targets, meals, swaps | Nutrition › Plan | wired, not walked (A4) |
| R41 | Meal plan: training / rest day types, weekdays | The day's targets follow the day | wired, not walked |
| R42 | Meal plan: adaptive calories | Targets move with their weight trend | wired, not walked |
| R43 | Meal plan end date / replaced | Old plan stops on that day | wired, not walked |
| R44 | Habits: cadence, target | Habits page, Home | ✅ round 20 |
| R45 | Check-in form, cadence | Due on Home, reminder the day before | ✅ round 20 + reminder 2026-11-28 |
| R46 | Check-in bodyweight question | Also logs that day's weigh-in | ✅ fixed 2026-11-28 (20.19) |
| R47 | Pause, end date, end coaching | What stays, what stops | not walked (F4.8, F4.9) |
| R48 | Sharing asked for (what the coach sees) | Asked at connect, changeable | not walked (F0.5) |

## F. Runs

| Date | Commit | What was checked | Findings |
|---|---|---|---|
| 2026-11-28 | d887590e | F4.3–F4.6, F5.1, F5.4, F5.5 with a six-week program using every builder feature; notifications N2, N3, N11, N13 end to end | round 20 in docs/bug-hunt-findings.md |
| 2026-11-29 | quality/journeys | Critical journeys J1–J4, J6–J8 as tests (F0.1–F0.3, F0.5, F1.1, F1.4, F2.1, F2.3, F4.3, F5.4, F5.5); J5 waits for machine switching | `docs/quality-plan.md`, `docs/concept-audit.md` |
