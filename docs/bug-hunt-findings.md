# Bug-hunt findings

Running log of what the persona bug hunts found (see `docs/testing-personas.md`), how each was fixed
and how the fix was checked. Every round drives the real app in a phone-sized browser against a
local API, with a faked clock where days need to pass. Each fix gets a test that failed before it.

Status: **fixed** (merged or committed), **open** (known, not fixed), **needs a decision** (a visible
or product change waiting on Martin; mock-up first).

## Round 1 — P1 newcomer, first week (2026-11-21, PR #104, merged 2026-11-22)

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 1.1 | Web app never set the default progression algorithm | Beginners and under-2-year lifters got blank sets; onboarding best lifts ignored | Web seeds the default algorithm like a new phone profile | fixed (005691e) |
| 1.2 | "82,5" typed in the weight box | Logged 825 kg | Comma decimals accepted; weight ≥3× plan/other sets/last time warns with **Make it X** | fixed (139ea52) |
| 1.3 | Correcting a new exercise's first set | Later sets kept the plan made from the typo | Correcting it re-plans the sets it planned | fixed (139ea52) |
| 1.4 | App reloaded mid-workout | Lost which exercise you were on | The in-progress exercise opens again | fixed |
| 1.5 | Discard dialog | Said "14 logged sets" with none ticked | Counts ticked sets only | fixed |
| 1.6 | Recap line | "56m ·5" | "56m · 5 exercises" | fixed |
| 1.7 | Best lift with a weight and no reps | Dropped | Counts as a 1-rep max | fixed (ebb6857) |
| 1.8 | Signing in on a second browser | Sent through onboarding again | Web reads/writes the server's onboarding flag | fixed (ebb6857) |
| 1.9 | Quick Start while a workout runs | "Start new" only reopened the workout | Shows only Continue | fixed (61fb823) |
| 1.10 | Today's plan during that day's workout | Said "Done" | Says "In progress" | fixed (61fb823) |
| 1.11 | Saturday sign-up, 3 a week | Asked for "all 3" in 2 days | "0 of 2 done. Your first full week starts Monday." | fixed (61fb823) |
| 1.12 | Device without the saved plan start | "Monday's workout moved" to someone who joined today | Falls back to the split's creation date | fixed (61fb823) |
| 1.13 | Second device during a workout | Shows the day as "Done" | — the running workout doesn't sync | open |
| 1.14 | Typo in the very first set of a never-done exercise | No warning | — nothing to compare with | open |
| 1.15 | Home showed "Start Upper" and "Start Day 4 — Lower" at once; plan preview −0.5 kg vs workout +2 kg for the same sets | Confusing | — left for later on Martin's say | fixed (38e5ec7) |

## Round 2 — P1 28 days, P3/P4 imports (2026-11-21, PR #105, merged 2026-11-22)

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 2.1 | Beginner doing every planned set with "2 left" for 4 weeks | Same weights for 28 days | "Reps left" count toward the strength estimate (max 3) | fixed (cc0697e) |
| 2.2 | Light dumbbells (10 → 12.5 kg is +25%) | Plan stuck until the next dumbbell fit | Reps go past the range until the next weight fits | fixed (cc0697e) |
| 2.3 | Lift reaching the estimate's rep cap | Sat at 12.5 × 15 for good | Steps up instead | fixed (7a66a11) |
| 2.4 | Back-off sets after a step up | 15 / 12.5 / 10 | From the estimate: 15 / 12.5 / 12.5 | fixed (7a66a11) |
| 2.5 | Off-grid dumbbell (4 kg) | Next weight 6.5 kg | Keeps 4 kg; next is 5 kg | fixed (cc0697e) |
| 2.6 | Hevy-style export | Refused ("needs a date column") | Reads `start_time`, month names, end time | fixed (8df3726) |
| 2.7 | Strong export, unused columns written as 0 | 60 s plank imported as 0 reps | Zero-filled columns ignored | fixed (a196806) |
| 2.8 | History screen | Listed most-logged lifts above a squat+bench+deadlift total | Lists the big three | fixed (a196806) |
| 2.9 | Week-1 summary | Opened before the last workout saved ("2 of 2" after three) | Waits for that workout | fixed (993cdbc) |

After 2.1–2.5, the same 28 days: goblet squat 12.5 → 17.5 kg, DB bench and shoulder press 10 → 12.5 kg,
row 12.5 → 15 kg, isolation lifts add reps then weight. Imports were tested with files in the
documented layouts, not real exports (waiting on Martin's).

## Crash reporting (2026-11-22, branch feat/crash-reports, 2940e04)

Not a bug hunt, but the thing that lets testers' crashes reach us. Test builds (every Play track but
production) send each crash automatically, also without an account; production builds don't.
See the commit for details.

## Round 3 — P0 app-store shopper, days 1–2 (2026-11-22, branch feat/crash-reports, b8ce02e)

Fresh install, beginner, "Stay fit", "Just starting", 3 days, full gym; empty bar for the barbell
lifts, light dumbbells; no "reps left" answers (as a hurried beginner would).

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 3.1 | Day-2 plan after 3 × 8 × 20 kg | 8 × 20, then **8 × 17.5, 8 × 17.5** under a "Same weight" badge; lateral raise 10 × 4 then **10 × 1.5 kg**, curl 10 × 6 then **10 × 3.5 kg** | A later set is never planned lighter than the same set last time when that set made the range's fewest reps | fixed (b8ce02e) |
| 3.2 | Home Progression card | "Lateral Raise 3×10" for a 2-set exercise (every lift showed the default 3 sets) | Outside a workout, plan as many working sets as last time | fixed (b8ce02e) |
| 3.3 | First-workout screen on a Sunday | "Workout 1 of 3 this week" with no days left | Counts only what fits: "1 of 1 this week. Your first full week starts Monday" | fixed (b8ce02e) |
| 3.4 | Typing the first weight | A "+ Warm-up ramp" row appeared above the sets and moved the tick from under the finger (mis-tap) | Row always there, greyed until a weight; the tick moves 0 px | fixed (b8ce02e) |
| 3.5 | Workout 2 | Opened with every exercise collapsed | A new workout's first exercise opens | fixed (b8ce02e) |
| 3.6 | App name | "Logit" in 19 places, "LogIt" elsewhere | All visible text says LogIt | fixed (b8ce02e) |
| 3.7 | Goal choices | No option for someone just starting; "Stay fit — keep what you've built" assumes they've built something | — | fixed (a435928) |
| 3.8 | Days a week | "4 days — The sweet spot" above "Not sure? Start with 3" for a beginner | — | fixed (a435928) |
| 3.9 | Starting weight | "Pick a weight you could lift about 12 times" means nothing to someone who never squatted; no "start with the empty bar (20 kg)" | — (beginner day-one mockups) | fixed (a435928) |
| 3.10 | How to | Three text cues, no picture | — (beginner day-one mockups) | needs a decision |
| 3.11 | Tours | Workout tour covers the first-time hint; step 1 packs four instructions; Home tour is 7 steps with "split" jargon | — | fixed (a435928) |
| 3.12 | Empty reps box | Logs the bottom of the range (8) silently; a beginner who did 12 never learns to change it | — | fixed (a435928) |
| 3.13 | Workout summary | "Squat 3 sets · 480 kg" and "Volume (kg) 1,640" after an empty-bar workout | — | fixed (a435928) |
| 3.14 | Home after workout 1 | "0-week streak"; "Start Day 1 — Full Body A" right after doing it, and A again tomorrow | — (related to 1.15) | fixed (38e5ec7) |
| 3.15 | Plan card | "A set goes up at 8 reps" beside a plan that didn't go up after 8 | — | needs a decision |
| 3.16 | "Other plans", "Why?" | Text links, not buttons | — | needs a decision |

Good for P0: clear welcome with one main action, a workout in under a minute, a gentle "Save to a
free account / Not now" after workout 1, and no paywall or price anywhere.

## Round 4 — P8 coach, P9 coach who stops, P10 client with a free invite (2026-11-22, ef7a132)

Coach "dana_coach" (phone: "I coach people", "I train too", Studio given by the admin console) and
client "sam_client" (phone: "I have a coach", the coach's link code), side by side; hosted-mode API.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 4.1 | Coach on the phone never sees requests from her link or code | Client stuck on "Waiting for them to accept", coach's page still "Invite your first client"; nobody could finish connecting without the web dashboard | Phone Coaching page lists "Wants you as their coach" with Accept / Decline | fixed (ef7a132) |
| 4.2 | No way to Clients from the app's menus | A Studio coach landed on the lifter's Home; Clients only under Settings › Coaching | "Clients" in More for coaches (Studio or self-hosted), first in the list | fixed (ef7a132) |
| 4.3 | "See the Studio plan" during onboarding | Sent the coach back to "What do you want from training?" | The plans page is let through during onboarding | fixed (ef7a132) |
| 4.4 | Client's Coaching page | Showed "Coach your own clients — Studio is bought in the LogIt Android app" to someone who just said they have a coach | Hidden for clients (coached, asking, or invited) | fixed (ef7a132) |
| 4.5 | Invite card wording | "…and you're connected", but the coach has to accept | "They open your link and choose what you can see. You accept them here." | fixed (ef7a132) |
| 4.6 | Share message, algorithm authors, diagnostics header | "Train with me on Logit", "logit" | LogIt | fixed (ef7a132) |
| 4.7 | Coach intro | Studio is only mentioned after the account is made ("Coaching clients is the Studio plan") | — | fixed (ab4e654) |
| 4.8 | Sign-up screen for a coach | "Back up your training, train with friends, get coached." | — | fixed (ab4e654) |
| 4.9 | Free account in a browser | 18 refused sync requests on every sync (web backup is Pro); nothing on screen | — (Android sends the device id, so not on phones) | fixed (8082c54) |
| 4.10 | Buying Studio | Only in the Android app through Play; after buying, nothing brings the coach back to coaching setup | — test on the emulator with Play test cards | open |
| 4.11 | Home Progression card for a new user | "Finish a session and pick an algorithm in Settings to see targets here" though the default algorithm is set | — | fixed (e145971) |
| 4.12 | Coach's program with no load, client types set 1 and ticks the rest | Sets 2–3 saved as **0 kg** (10×12, 8×0, 8×0); volume and next plans built on it | A set ticked with no weight and none planned carries the set before it (added/assisted weight too) | fixed (ef7a132) |
| 4.13 | Web dashboard "Me" for a Studio coach | "Welcome to Pro, dana_coach" | "Welcome to the dashboard" | fixed (ef7a132) |
| 4.14 | Web dashboard text | "Open Logit", "Get Logit on your phone", … | LogIt | fixed (ef7a132) |
| 4.15 | Coach's program on the client's Home | Even after Start program, Home says "No exercises planned"; Quick start only offers a blank workout; the program lives in More › Splits | — (Home doesn't know coach programs; design) | fixed (4927772) |
| 4.16 | Splits tour for a coached client | "Tap New to build a training split" next to the coach's program | — | needs a decision |
| 4.17 | Bodyweight push-ups after 10/8/8 | Next plan "3 × 5 @ 2.5 kg" (big-lift range 5–8, so extra reps become added weight) | — (progression design: reps first, then a harder variation?) | fixed (e145971) |
| 4.18 | Program day with no name | "Day 1 — Day 1" | — | fixed (ab4e654) |
| 4.19 | Coach edits an assigned program | Reaches the client's phone only on its next sync (by design: "It reaches their phone on its next sync") | — | ok |
| 4.20 | Client stops coaching | "Their program, check-ins and habits leave your app" — but they stayed, even after sync and reload (the phone only pulled changes, and nothing is sent when coaching ends) | Coach program / check-in / habit / nutrition pulls fetch the whole small list and drop what's no longer assigned; also covers the coach removing a client | fixed (ef7a132) |
| 4.21 | Coach's web Today with no clients | "Sample clients are already in" when there are none | Said only when samples exist | fixed (ef7a132) |
| 4.22 | Coach drops from Studio with a client (P9) | Decision 2026-11-11 was "relationships stay, read-only"; in fact the server locks every coaching screen: web shows the raw "This feature requires a Studio-tier account or higher.", the phone hides the client and shows the Studio offer | — needs the server's coaching reads opened for a coach with real clients, and editing turned off in the dashboard (sizeable) | open (important) |
| 4.23 | Client's coach content | Check-ins are only reachable through More › Splits › From your coach (like the program, 4.15) | — | fixed (4927772) |
| 4.24 | Messages, check-in answers, coach seeing the client's workout, program edits with "Also update" | Worked both ways (messages ~3 s; edits on the next sync) | — | ok |

## Round 5 — P12 social and notifications (2026-11-22, 3d4716f; plan: docs/testing-social.md)

Ava (Pro), Ben, Cara (private) and Dev side by side on phones; hosted-mode API.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 5.1 | Notifications page left open (Martin: "notifications not coming through") | New likes and comments never appeared until you left and came back (the list loaded once) | The page reloads its list when the unread count goes up, and marks them read | fixed (3d4716f) |
| 5.2 | Unread badge | Took up to a minute to show a like | Checks every 20 s (and still when the app comes back to the front) | fixed (3d4716f) |
| 5.3 | Follow status (Martin) | Nothing ever said someone follows you: their profile and your suggestions showed a plain "Follow" | "Follows you" and "Follow back" on profiles (phone and web) and in search | fixed (3d4716f) |
| 5.4 | Followers / following lists | Every person came back as "not followed" by you (the server never looked) | Lists carry your real status and whether they follow you | fixed (3d4716f) |
| 5.5 | Search for a private account you already asked | Showed "Follow" again | Shows "Requested" | fixed (3d4716f) |
| 5.6 | Sign-up through the API (and the app's form, which doesn't check) | Accepted "ava ava" (a space) and an empty display name; spaces break @mentions and profile links | Server: usernames 3–30 letters, digits or underscores; an empty display name becomes the username | fixed (3d4716f) |
| 5.7 | Suggestions | The admin account shows in "People you might know" | — | fixed (7da5378) |
| 5.8 | Push notifications | None: a like is only seen after opening LogIt | — (Martin wants push; FCM) | open |
| 5.9 | Follow, request, accept, like, comment, mention | Each notified the right person once, opened the right place | — | ok |
| 5.10 | Comment menu (press and hold) and every sheet or dialog opened from a page | Drawn under the bottom bar: "Delete comment" hidden, "Edit comment" half covered (the page was its own layer all the time, for the page-change animation) | The page is named for the animation only while it runs | fixed (3d4716f) |
| 5.11 | Blocking | The blocked person could still comment and like; their earlier comments, likes and notifications stayed (blocks only hid profiles and posts) | A block counts both ways wherever "can see" is checked; blocking removes their likes and comments on your posts and the notifications between you (as on Instagram) | fixed (3d4716f) |
| 5.12 | Your own post | You can only report a comment on it, not remove it | — | fixed (7da5378) |
| 5.13 | Reported post deleted by the admin | Others see "This post isn't available" with a "Try again" button that can't help; the admin's Delete has no confirmation | — | fixed (7da5378) |
| 5.14 | Photo posts | Don't exist (text plus an attached workout, PR, split, …), but the Play data-safety notes say "photos in posts" | — | on hold: photos may come to posts and messages (Martin, 2026-11-23) |
| 5.15 | Session ends while the app is open | Every request is refused (401) every minute and nothing on screen changes until a restart | — | open |
| 5.16 | Replies, editing, reposts, quotes, report → admin delete, account deletion, Discover | Worked: right notifications, counts after reload, everything of a deleted account gone | — | ok |
| 5.17 | The 2026-09-04 phone findings | Pull to refresh wired, badge now live (5.1/5.2), Sync now hidden where it can't work, the misleading dot gone, Coaching label clear | — | ok |
| 5.18 | "People you might know" | Someone who follows you showed a plain "Follow" there too | "Follow back" (requested accounts are left out of suggestions, as they should be) | fixed (3d4716f) |

## Round 6 — P11 coach payments with Stripe (test mode), T7 package change (2026-11-22, 9c26b01)

Stripe sandbox ("LogIt sandbox"), the Stripe CLI forwarding Connect events to a local hosted API,
coach Dana (web dashboard) and client Sam (web pay page + phone). Stripe's own onboarding asks for
an hCaptcha, which isn't solved by automation: Dana was linked to a sandbox account that finished
onboarding on 2026-11-16.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 6.1 | Stripe sends invoice.paid and checkout.session.completed within a second, and the client's return to the link page confirms the same checkout | Two of the three requests failed on a unique key (the relationship, the receipt) and answered 500; Stripe retried, so it came right, but it's a crash on the money path | The paying and invoice-paid handlers run once more after a duplicate-key clash and take the "already done" path | fixed (9c26b01) |
| 6.2 | Coach's Today page | "Needs you: Nothing waiting" while Payments says "Sam's payment didn't go through… Needs you" | — | fixed (533903f) |
| 6.3 | Client after a failed card | Only My coach says so (and the email); Home and notifications say nothing | — | fixed (5ec0028) |
| 6.4 | Subscription cancelled before its paid-up date (coach cancels in Stripe) | Coaching pauses 7 days from now although the client paid to 22 Dec | — (should it count from the paid-up date? depends on refunds) | fixed (5ec0028) |
| 6.5 | Package, invite link with a price, pay page, Stripe Checkout (4242), webhooks, receipts, declined card (both sides told, rule date shown), the fix link → Stripe's card page, paying again, "Stop paying at the end of the month" (Stripe agrees), the plan ending, switching to paid elsewhere | Worked | — | ok |

## Round 7 — P2/P6 one account on two phones and the web (2026-11-22, fc13828)

Pro account "Kai" signed in on phone A, phone B and the web dashboard; hosted-mode API; "Sync now"
between steps.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 7.1 | A set corrected on phone B (4 → 6 reps) | Never reached phone A or the web, and was then overwritten on the server: "Sync now" on A re-sends every session and the server kept the latest push, and a pull skipped any session the phone already had. Edits to past workouts were lost between devices | Sessions carry when they last changed (finishing, editing, merging stamp it); the server keeps the newer copy (a push with no time, from an older app, still wins); a pull takes a newer copy of a session it already has | fixed (fc13828) |
| 7.2 | Session name | Both phones call it "Push" (from the muscles), the web "Bench Press" (from the exercises) | — | fixed (533903f) |
| 7.3 | New workout, habit created and ticked on the other phone, kg → lb, deleting a workout | Reached the other phone and the web | — | ok |

## Round 8 — P7 life happens (2026-11-22, e23faf8)

"Lee" onboards on Monday 2 Nov (fake clock, Dublin), trains Mon and Wed, then: a 3-week break, new
training days, a late workout in Dublin opened in Tokyo, an account, a new phone, deleting the
account with a second phone still signed in.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 8.1 | Delete account: the password box | Placeholder only, no label: a screen reader announces an unnamed field | Labelled | fixed (e23faf8) |
| 8.2 | Second phone still signed in to a deleted account | Says "Backed up · synced just now" after a sync that can't have worked, until a restart; then "Not signed in", local copy kept | — (same gap as 5.15: the app doesn't notice a session ending while open) | open |
| 8.3 | Week strip chips | "Fu A", "Fu B", "Fu C" for Full Body A/B/C | — | fixed (ab4e654) |
| 8.4 | Move to another server | Only in the Android app; not testable in a browser | — test in the emulator round | open |
| 8.5 | 3 weeks off; new days (Mon/Wed/Fri → Tue/Thu/Sat); a 23:30 Dublin workout opened in Tokyo; making an account keeps offline training; a new phone gets plan, workouts and progression back; deleting the account removes it and its data from the server and that phone | Worked: no guilt after the break, the estimate 5% lower after 3+ weeks so the plan holds rather than rises, the week strip follows the new days, the Tokyo week counts the workout once ("today, done"), the app shows the server's username rule | — | ok |

## Round 9 — P5 just tracks, offline; backup and restore; T3 (2026-11-22, d454de3)

"Tom", 2+ years, no account and no network (every request off the phone refused), suggestions
off, unplanned workouts, a custom exercise, then a backup file restored on a new phone.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 9.1 | New phone, no account: onboarding's "Import my history" with a LogIt backup file | "This file doesn't look like a workout log": the only import on the way in refused LogIt's own backup | A LogIt backup chosen there is restored whole (workouts, plan, settings, own exercises) and onboarding ends on Home | fixed (d454de3) |
| 9.2 | Right after a restore | Home showed no plan and old data until the app restarted; Settings said "You may need to reload the app" (the Android app has no reload) | Both restore paths start the app again on the restored data | fixed (d454de3) |
| 9.3 | Workout tour | "Tap a set's number for its options" — a set's number only moves it now; options are behind a swipe | "Swipe a set left to edit or delete it, and hold its number to move it." | fixed (d454de3) |
| 9.4 | Import screen | "Strong and Hevy are next", though both import already | "Export files from Strong and Hevy go straight in, and so does a LogIt backup file." | fixed (d454de3) |
| 9.5 | Welcome screen | No "restore a backup" for someone without an account (only "Get started" / "I already have an account"); 9.1 covers it for experienced lifters only | — | fixed (ab4e654) |
| 9.6 | Exercise card | Header "Last time 20 × 12" (kg × reps), set rows "12 × 20" (reps × kg) | — | fixed (fae2566) |
| 9.7 | Workout summary for bodyweight PR | "Pull-Up · 10 reps @ 0 kg · ≈0 kg 1RM" | — | fixed (fae2566) |
| 9.8 | Home after unplanned workouts | "Monday's workout moved to today · Start Full Body A", Quick start "Start Day 3 — Full Body C" and Today "Rest day" at once | — (same family as 1.15) | fixed (38e5ec7) |
| 9.9 | Offline onboarding and logging, a new exercise, suggestions off (kept through the restore), the backup's contents, T3: suggestions on after unplanned weeks plan from that history (+2.5 kg, "aim 7, 6, 5") | Worked | — | ok |

## Round 10 — T1, T2, T4, T6: users who change over time (2026-11-22)

T2 as a simulation of LogIt Adaptive over 26 weeks (a lifter whose real strength grows fast, then
slowly, then stops; three kinds of lifter: ticks the plan and never answers "reps left", answers,
goes to failure). T1 in the app: a P0 shopper (Stay fit, just starting, full gym) signs up on a
Thursday and trains Mon/Wed/Fri for three weeks without ever answering "reps left". T4: "Lou"
(Pro) trains on her own plan, is invited by coach "Dana", trains Dana's program, stops coaching.
T6: "Ray" (Pro) trains, gets Studio, coaches Lou, on the phone and the web dashboard.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 10.1 | T2: someone who ticks every set as planned and never answers "How many more could you have done?" | The same weight for good: squat 20 kg × 8 for 26 weeks while their real 1-rep max went 40 → 57 kg (the plan assumed every set was to failure) | A set ticked just as planned last time, with no answer, counts as 1 rep left (last time only, so a missed session plans from what was done). "Why?" says "20 × 8 as planned (counted as 1 more in the tank)" | fixed |
| 10.2 | T2: once strength stops growing | The plan keeps asking for about a rep more than they make (it plans from the best of the last 4 sessions), with no deload and nothing saying they've stalled; rep ranges stay the beginner defaults for good | — (deloads / "you've stalled" are a product feature) | fixed (e145971) |
| 10.3 | T1: sign-up on a Thursday, plan Mon/Wed/Fri | Home: "1 of 3 done. Finish all 3 for your first week on the streak" (Thu, Fri and Sat in a row); first-workout screen "Workout 1 of 3"; on Saturday "Wednesday's workout moved to today", a day before they joined. A Tuesday start on Mon/Tue/Thu/Fri was asked for 4 days in a row | The first week asks only for workouts that land today or on the plan's own days ("1 of 2 done. Your first full week starts Monday"); a workout whose day came before the plan started is never called moved | fixed |
| 10.4 | T4: an account that never finished setup signs in from the welcome screen | Lands back on the same welcome screen ("Get started / I already have an account") | Signing in from there carries on at "What do you want from training?" | fixed |
| 10.5 | T4: coach invites someone by username | Nothing tells them: no notification, the invite only shows on Settings › Coaching | Notification "Dana wants to coach you", opening the Coaching page (web: My coach) | fixed |
| 10.6 | T4: coach assigns a program | Nothing tells the client it came; it's only in More › Splits | Notification "Dana sent you a program", opening Splits (web: My coach); once per assignment, not per edit | fixed |
| 10.7 | T4: a client who had her own plan | Home keeps her own plan (first-week card, "Start Day 3 — Full Body C"); the coach's program is never offered there (4.15 from a solo lifter's side) | — | fixed (4927772) |
| 10.8 | T4: right after stopping coaching | The Coaching page shows only "Coach your own clients — Studio is bought in the LogIt Android app"; no way to find or join another coach there | — | fixed (533903f) |
| 10.9 | T1: three weeks after the fix, account prompts, food card, streak, PRs | Plans move (squat 20 × 8 → 20 × 12 → 22.5 × 8, pulldown 25 → 27.5 kg); two gentle "Save to a free account" prompts (after workouts 1 and 2); the food card can be dismissed; streak counts whole weeks only; PR notifications right | — | ok |
| 10.10 | T4: Dana's program day, stopping, the server | Program workout planned and logged (Squat 4 × 5 @ 50); Lou's own plan follows it (shared lift history); stopping removes the program, keeps her plan active and all three workouts (the program one named "Heavy · Dana's 4-week strength"); Dana gets 404 for her data and an empty roster | — | ok |
| 10.11 | T6: a lifter given Studio | More gets Clients, Messages, Library; Coaching says "Invite your first client"; web "Welcome to Studio"; his own plan, sessions and progress stay apart from the coaching space; Lou listed with "Own plan" | — | ok |

Not checked this round: how the app performs with months of real history on screen (Progress,
Insights) — T2 was simulated in the progression engine only.

From round 11 on (Martin, 2026-11-22): test first, fix later. Findings are logged with a size —
**easy** (small, clear fix), **bigger** (real work), **decision** (needs Martin) — and fixed after
all rounds, once the decisions are made.

## Round 11 — P14 operator, P13 self-hoster (2026-11-22)

Admin "r10admin" (a Free account) on the hosted API with a reported post, a crash and a sent log;
then a fresh self-hosted, invite-only server: "Sam" sets it up from the dashboard with the admin
key and invites "Kim", who joins from a fresh phone.

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 11.1 | Admin with a Free account signs in to the dashboard | Lands on "Your training starts on your phone / What Pro adds"; nothing links to the admin console (only typing /admin) | easy | fixed (533903f) |
| 11.2 | Dashboard sign-up opened while the server is still starting (right after `docker compose up`) | The page asks the server once; when that fails it never asks again: no admin-key field on a fresh server, and after a try it says "invite-only, enter the invite code" — the admin key is refused there. A reload fixes it | easy | fixed (533903f) |
| 11.3 | Dashboard sign-up hint | "Letters, numbers, dots and underscores", but dots are refused ("3–30 letters, numbers or underscores", 5.6); the phone's hint is right | easy | fixed (533903f) |
| 11.4 | Admin's invite message | "Go to Settings › Account, tap 'Connect to a different server'": a fresh install can't reach Settings and no such button exists; the way is "I already have an account" › Server › My own server | easy | fixed (533903f) |
| 11.5 | Self-hosted wording | Dashboard sidebar says "Free · Account" for everyone on a self-hosted server; phone Settings "manage clients on a Studio plan" and "Scan the code on app.getlogit.app" (should be this server's dashboard) | easy | fixed (533903f) |
| 11.6 | Self-hosted dashboard login | "Compare plans" links to getlogit.app pricing, which don't apply there | easy | fixed (533903f) |
| 11.7 | Admin: people, temporary password (old one refused, new one works), sign-out, plan given by hand, reports, diagnostics, subscriptions, growth, server page, invites (made, sent, used, shown as used); self-hosted setup with the admin key, server picker ("Invite-only" shown), invite sign-up, "Own server · Everything included", sync and dashboard without Pro | Worked | — | ok |
| 11.8 | Two people on one phone (Accounts on this phone) | Android only (the web build sends you to Settings) | — | to the emulator round |

## Round 12 — T5 Free → Pro → Free (2026-11-22)

"Fay" on two phones (browsers sending a phone id like the Android app) and the web dashboard;
plans given and taken away by the admin.

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 12.1 | Free, signs in on a second phone | The free backup moves to that phone. The first phone says so in Settings only ("Your free backup is on another phone…"); Home says nothing, and workouts logged there from then on are on that phone only | decision (where to tell them) | fixed (850aa5f) |
| 12.2 | The phone that lost the free backup | Sends all 18 sync requests on every sync and every one is refused (36 per "Sync now") | easy (stop after "backup on another phone" until sign-in or Pro) | fixed (8082c54) |
| 12.3 | Second phone signs in on the day the plan was made (a Sunday) | "Full Body B and Full Body C won't fit this week. Next week starts fresh." about days before she joined (the plan's start date isn't on that phone) | easy (leave out pre-start workouts) | fixed (8082c54) |
| 12.4 | Pro → Free with two phones | The phone that signed in last keeps the backup, not the one she trains on | decision | fixed (850aa5f) |
| 12.5 | Pro given: both phones sync, a workout on A reaches B and the web; Pro taken away: data kept on the server and both phones, web dashboard drops to the upgrade page honestly | Worked | — | ok |

## Round 13 — P6 uses everything (2026-11-22)

"Kim" on the self-hosted server (everything included): every feature screen walked for errors and
accessibility, then nutrition (goal, search, log, weight), a habit, a lift goal, a plugin pack,
an unplanned workout with a run and push-ups, all checked again on the web dashboard.

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 13.1 | Run distance "3" (box says "km / m") | Saved as **3 m**; only "3.0" means km, and "5,2" becomes 5 m | easy | fixed (c8a069a) |
| 13.2 | Run duration | The box opens the number keypad, which on Android has no ":"; a plain number counts as seconds, so "20" is 20 seconds and "2000" is 33:20 | easy (plain number = minutes, 4 digits = mm:ss) | fixed (c8a069a) |
| 13.3 | Adding an exercise or a cardio block during a workout | It arrives collapsed ("Push-Up 0 of 3"; "Running" with nothing to fill in): one more tap before anything can be logged, and a cardio block also needs "+ Add first interval" | easy | fixed (fae2566) |
| 13.4 | Bodyweight exercise, first time | "First time? Pick a weight you could lift about 8 times" for push-ups | easy | fixed (fae2566) |
| 13.5 | Home › Recent sessions | "Top: Push-Up 15×0" (bodyweight shown as 0; same family as 9.7) | easy | fixed (fae2566) |
| 13.6 | Nutrition with height saved but no birth date | "Add height & birth date" | easy | fixed (a579c56) |
| 13.7 | Fields with no label for screen readers | Nutrition goal (trend window, max adjustment), Settings (rest timer seconds ×3), New goal (exercise), Browse plugins (search), Clients (username), run Duration/Distance (placeholder only) | easy | fixed (a579c56) |
| 13.8 | Profile | An icon button (chevron) with no name; "Sign out" 28 px tall | easy | fixed (a579c56) |
| 13.9 | Browse plugins | "turn them on" and "import page" are 16 px text inside a sentence, not buttons (against "actions are buttons") | easy | fixed (a579c56) |
| 13.10 | Chips and segment buttons on most screens (Insights ranges, Exercises tabs, Settings units/theme, Social tabs, nutrition goal, Home "Edit split" 28 px) | 28–37 px tall, under the 44 px touch size | decision (design system) | fixed (1f35733) |
| 13.11 | Sample plugins | "by Logit Samples" (should be LogIt) | easy | fixed (a579c56) |
| 13.13 | Mobility drill, first time | "Last → next: 20s L · 20s R" when there is no last time; its two "±kg" boxes have no labels; the drill also arrives collapsed (13.3) | easy | fixed (fae2566) |
| 13.12 | Every feature screen (31) loads with no errors; nutrition goal → 2,070 kcal, food search (through the server, nothing sent elsewhere from the phone), 50 g oats logged, weight, habit, lift goal with projection, plugin pack install asks first; food, weight, habit and goal all on the web dashboard | Worked | — | ok |

Supersets: round 14. Not covered: music bar (Android, needs a music app), sounds.

## Round 14 — P3 experienced lifter (2026-11-22)

"Pat", 2+ years, self-hosted server: best lifts, Train your way, warm-up ramp, a superset, a
rotation split.

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 14.1 | Warm-up ramp added | Working sets are numbered 5, 6, 7 after four warm-ups (W W W W 5 6 7), while the plan above says sets 1–3 | easy | fixed (fae2566) |
| 14.2 | Superset of Bench (with warm-ups) and Barbell Row | Warm-ups count as superset rounds: round 1 pairs the 20 kg × 10 warm-up with the row's first working set; "Round 1 of 7", "0 of 10" | bigger | open |
| 14.3 | Day one from best lifts (bench 100 × 5) | Plans 100 × 5, 100 × 4, 100 × 3: the best recent 5-rep set as set one, every set to failure in the first workout | decision | fixed (e145971) |
| 14.4 | Home for a rotation split | "Day 1 — Upper A · Scheduled" (nothing is scheduled in a rotation) | easy | fixed (fae2566) |
| 14.5 | Home Progression card after best lifts | "Finish a session and pick an algorithm in Settings" (same as 4.11) | decision (with 4.11) | fixed (e145971) |
| 14.6 | Best lifts (live max estimate), Train your way (Adaptive / 5/3/1 / Linear / Build my own), warm-up ramp weights (20 × 10, 40 × 5, 60 × 3, 80 × 2 before 100), superset/circuit sheet, switching a split to "In order" | Worked | — | ok |

## Round 15 — conditions: dark mode, large text, server unreachable (2026-11-22)

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 15.1 | Server unreachable, a weight just logged | Settings says "Backed up · synced just now" and there's no Sync now; the change reached the server only once it was back (it did) — same gap as 5.15/8.2: the status shows the last good sync, not that changes are waiting | easy (say "1 change waiting" / "Can't reach the server") | fixed (8082c54) |
| 15.2 | Dark mode (Home, Nutrition, Sessions, Settings), text at 130 % (Home, Nutrition), food search with the server unreachable (results still come), weight logged offline reaching the server later | Worked: readable, nothing cut off or overflowing | — | ok |

## Round 16 — T2 in the app: two years of history (2026-11-22)

A phone with no account restores a generated backup of 312 workouts (2 years, 5 exercises × 4
sets) from onboarding's Import my history, offline. Timed on a desktop browser (a phone is slower).

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 16.1 | Web app storage | Everything lives in localStorage: 312 workouts take 1 MB of the ~5 MB browsers allow, so a web-only lifter fills it after roughly 1,500 workouts (fewer with notes or more sets) and saving would start failing. The Android app uses SQLite and isn't affected | bigger (IndexedDB for the web) / decision (is the web app a real place to train?) | fixed (91d0cda) |
| 16.2 | Progress screen with 2 years | Longest main-thread block 0.3 s on a desktop CPU (could be ~1 s on a mid phone); other screens 0.05–0.23 s | — (watch on the emulator) | open |
| 16.3 | Restore (≈6 s), Home, Sessions ("104-week streak"), Progress, Insights ("1 moving, 6 stuck"), weekly sets, an exercise ("Plateaued: no new best in 55 sessions"), Profile: each 1.2–2.2 s to content | Worked | — | ok |

## Round 17 — Android emulator (2026-11-22)

A test build (crash reports on) on the lab emulator (Android 16), against a local hosted server and
a local self-hosted one; driven over the WebView's DevTools connection and real screen taps.

| # | Found | What it did to the user | Size | Status |
|---|---|---|---|---|
| 17.1 | Rest alerts with the app in the background | No "Rest complete" notification after 100 s: notification permission was never asked (Lou signed in instead of going through the reminders step), and the app only asks when it schedules the alert, which happens as it goes to the background, where Android can't show the question. Anyone who didn't allow notifications earlier never gets rest alerts | easy (ask at the first rest, in the foreground, like the exact-alarm question) | fixed (c8a069a) |
| 17.2 | Accounts on this phone | Every account shows "No name yet @lou_r10", though the server has her name (Lou) | easy | fixed (533903f) |
| 17.3 | After moving to her own server | "Your Pro plan is still running… Cancel it in Google Play" for a Pro plan the admin gave her (nothing to cancel there) | easy | fixed (533903f) |
| 17.4 | Lou's first sign-in on the phone | Home showed only Quick start and Goals (no plan, no workouts, no "Getting your training…" note) until the app was reloaded; Fay's sign-in later showed the loading note and filled in by itself. Seen once | — (watch) | open |
| 17.5 | Share a Strong CSV into LogIt | "LogIt couldn't read that file", but the test shared it from the shell, which can't grant file access the way a Files app does | — (check on a real phone) | not tested |
| 17.6 | Signing in pulls plan and workouts into the phone's database; a second account added and switched to (no password, data kept apart); Move to another server (checks the address, sees "Invite only", asks for the code, copies 4 workouts, the split, nutrition, habits, settings; the server has them); crash reports from a test build arrive anonymously within a second with the log before them, and stay off on a self-hosted server | Worked | — | ok |

Not testable here: Play Billing purchases (no Play on the emulator image), push notifications (not
built), the music bar (needs a music app), sounds.

## Round 18 — coaching overhaul: P8, P9, P10 and the walkthroughs (2026-11-27)

Run on the local stack against the coaching overhaul branches (#143–#184): P8 (coach who trains,
Studio, with sample clients) and P10 (client on a free invite, phone) through the new pages:
Messages inbox and saved replies, Today and Your month with Edit cards, check-in review, a client's
Overview cards and + Card, sending a month, Coaching › Plugins with a card pack and the climbing
plugins, and the coach's phone. P9 (coach who stops: Studio → Pro with real clients attached).
Then every web walkthrough chapter (Pro and Studio) end to end.

| # | Found | Fix |
|---|---|---|
| 18.1 | The phone's pulls saved the time *after* each request as their next `since`, so anything the server saved during a request was skipped for good (Dara's phone never got a check-in reply or her month) | Pulls save the time from before asking (#179) |
| 18.2 | The phone only mirrored programs and check-in forms written *on the phone*: a coach working on the web saw "isn't on a program from you" there | Read from the server (#180) |
| 18.3 | "This block" never enabled: `programStatus` leaves `startsAtMs` null while a program runs | Block start = end less its weeks (#177) |
| 18.4 | Your month cards re-fetched in a loop: sample activity (every few seconds) cleared the month cache | The server's month never counts samples; it isn't cleared (#178) |
| 18.5 | A check-in reply from the review screen got a 404 and the check-in stayed open: a new parameter's default shadowed `selected` | Renamed (#183) |
| 18.6 | P9: a coach on Pro with real clients saw "This feature requires a Studio-tier account or higher." on every coaching page | A "Coaching needs Studio" page: clients stay connected and keep what they were given, nothing deleted, Back to Studio (#184) |
| 18.7 | Studio walkthrough failed at its start: the Practice dialog was renamed in #144 but the test still looked for the old name | Test updated (#184) |
| 18.8 | "Give it to a client" pointed at Assign…, which only exists inside an open program; the pop-up covered the list so a person couldn't open one | The first program is marked too; opening it moves the mark to Assign… (#184) |
| 18.9 | "Who uses what" stayed on the open program: a route without a query matches any query | Step route `?tab=programs` takes them back to the list (#184) |
| 18.10 | "Exercise swaps" pointed at Programs, but the swap rule moved to Programs › Rules | Route `?tab=rules` (#184) |
| 18.11 | Install dialog said a card pack "goes on your phone and here"; the phone doesn't run card packs | Says Today and Your month on the web (#181) |
| 18.12 | Coaching › Plugins left widgets to Me, but a widget is what goes on a client's page (W9/W11) | Listed as "Client cards" (#182) |

Not fixed, need server state: Mark unread, Pin and Mute for conversations; React and Delete on a
coach's message; "Save as a saved reply" from a message. P11 (paid package) wasn't rerun: payments
didn't change in this overhaul's last phases.

## Round 19 — a new client and a new coach, end to end (2026-11-28, fix/new-user-flows)

Nina, a brand-new user, opens Pat's invite link, asks on the web, signs in on the phone, takes the
spot, gets a program and starts week 1. Pat answers on the web. Local API, phone-sized browser.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 19.1 | Assign dialog with a long program name (Martin) | The dialog widened and its right side was cut off | Selects truncate with … everywhere | fixed (2d8ce4e1) |
| 19.2 | Fit check asked "Start straight away / Find your weights first" for a program that already opens with Find your weights (Martin) | Asked twice; "Start straight away" meaningless for a client with no history | Reads the program's first stretch: shows it, no question; with nothing known, the choice says the first set finds each weight | fixed (2d8ce4e1) |
| 19.3 | Start-up form block showed a bare "No" (from "Chest pain or dizziness…") | Looked like a worry with no question | Answers show their question; No/None aren't shown | fixed (2d8ce4e1) |
| 19.4 | Weekly check-in asked on the day a client joins (Martin) | Asked to check in on a week that hadn't happened | Home asks in the last 2 days of a week (3 of a fortnight, 5 of a month); late and drafts straight away | fixed (2d8ce4e1) |
| 19.5 | Program assigned, waiting for Start | Home said "No plan yet. Pick a plan"; the program sat in Splits under "No splits yet" | Home leads with it: Start the program (or when it starts) | fixed (982172ff) |
| 19.6 | Coached, nothing sent yet | "No plan yet… Pick a plan" | "Pat is putting your program together…", no Pick a plan | fixed (982172ff) |
| 19.7 | Start tab with a coach's program running (Martin: the onboarding split stays active) | Started an empty workout, or the split's day | Starts the coach's day; My own plan and Empty workout under it | fixed (982172ff) |
| 19.8 | Find your weights week on the phone | Plain lifts: no registry lists LogIt's Weight finder (production's is empty), and phases from before 6.10 named no block | Old phases mean the Weight finder; the app ships it as a fallback | fixed (982172ff) |
| 19.9 | Signing in with an offer waiting | Generic "What do you want from training?" | — Home/onboarding should open on "Pat offered you a spot" | needs a decision |
| 19.10 | "I have a coach" | Asks for a code that people who asked through a link never got; with the code it says "Your request is with Pat" though Pat had offered | — find their open request/offer from the account; say "Pat offered you a spot" | needs a decision |
| 19.11 | Take the spot (no payment) on the phone | Leaves the app for the web, signs in again (dev build points at production) | — take a free spot in the app; web only for paying | needs a decision |
| 19.12 | Starting point and fit check | Ignore what the client wrote when asking (under a year, sore left knee, 3 days) | — read the ask answers too | open |
| 19.13 | Client page Training tab | "No program from you" twice | — | open |
| 19.14 | Today card in a Find your weights week | Lists "Squat 3 × 5" though the Weight finder runs | — | open |
| 19.15 | Weight finder for a beginner | Titled "Weight finder" not the lift; Up next shows "Weight finder" for every lift; "kg" twice; no starting weight | Named by the lift ("Bench Press · Weight finder"), see 20.4; "kg" twice and no starting weight still open | partly fixed |
| 19.16 | Home order in week 1 | Nine how-tos above Start, pushing it down | — | needs a decision |
| 19.17 | Widgets, This week, streak schedule, profile "current split" | Still read the onboarding split while a coach's program runs | — follow D2 everywhere, or keep them on the own split | needs a decision |
| 19.18 | Coach Today "Your invite link" | Shows 127.0.0.1:4180/c/FC7K-CXME while Invite links shows getlogit.app/@pat?l=FC7KCXME | — one form | open |

## Round 20 — coaching and the app, end to end (2026-11-28, feat/coaching-notifications)

`docs/user-flows.md` F0.5, F4.3–F4.6, F5.3–F5.5: Sam (Studio, web) invites Ava (phone) by username, builds a
six-week program with every builder feature (Find your weights, a Build stretch on Adaptive, a deload week,
Find your max, a superset, a circuit, cardio, mobility, an exercise only in weeks 3–6, a coach's how-to),
Ava starts it and logs week 1 day 1, Sam sends a check-in and a habit, Ava answers, Sam reviews and replies.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 20.1 | Coach never told: invite accepted, someone asked to be coached, check-in sent | Coach found out only by looking | Pushes + Inbox (`CoachJoined`, `CoachRequest`, `CoachCheckin`, check-ins gathered at most one push per 4 h) | fixed (ca4faaa5) |
| 20.2 | Client never told: habit given, check-in due | Missed habits and check-ins | `CoachHabit` push; phone reminder 9:00 the day before a check-in closes | fixed (ca4faaa5) |
| 20.3 | Pause, end, package change, refund pushes | All said "sent you a message" | Each says what happened | fixed (ca4faaa5) |
| 20.4 | Weight finder rows | Six rows called "Weight finder" in a Find your weights week | Named by the lift | fixed (25424a4e) |
| 20.5 | Weight finder's Lift field | Browser `<datalist>`: Android draws its own drop-down (PRODUCT.md 7), and every finder loaded the whole exercise list | The app's exercise sheet | fixed (25424a4e) |
| 20.6 | Client's program page | Every week looked like week 1: Romanian Deadlift in week 1 though it starts week 3; no Find your weights / Deload / Find your max; superset not marked | Week shows its stretch, only that week's exercises and numbers, A1/A2 | fixed (25424a4e) |
| 20.7 | Client's program page, Start on week 6 | Ran this week's version of the day | Start only on this week's days | fixed (25424a4e) |
| 20.8 | Coach's mobility hold goal (2 × 30 s) | Client saw "First time: aim 20 s" with 20 s placeholders | "Planned: 30 s a set", 30 s placeholders | fixed (25424a4e) |
| 20.9 | Coach web, client's This week | "Upper · Done · 0 of 12 sets", session volume 0.0 t after 14 sets (finder jumps not counted) | Counted through `loggedExercises`; planned sets are this week's | fixed (25424a4e) |
| 20.10 | Web check-ins: Send and mark reviewed on the last one | TypeError in the week panel | Panel ignores a load that finishes after its client has gone | fixed (d887590e) |
| 20.11 | Phone Messages for a client | 403 on `/coach/requests` every open | Only a coach's account asks | fixed (d887590e) |
| 20.12 | Coach Today in the last finder week | "found their weights · is done" after one of two days | "is finding their weights · ends this week" | fixed (d887590e) |
| 20.13 | Tapping any phone notification | Always opened the workout | Opens where it points (check-in reminder → Check-ins) | fixed (ca4faaa5) |
| 20.14 | Client's way to Check-ins | Only More › Splits › From your coach, or Home in the last 2 days | — covered by the coaching entry mock-ups (client "My coach") | needs a decision |
| 20.15 | Client Coaching page after accepting | "My coach: Sam" and nothing about what comes next | — same mock-ups | needs a decision |
| 20.16 | Pending coach invite | Only the Inbox bell; nothing on Home | — same mock-ups | needs a decision |
| 20.17 | Web: sending a check-in from a client's page | Lands on the form editor, not back on the client | — | open |
| 20.18 | Web layout | `/coach/roster` asked before sign-in is restored: one 401 per load | — harmless | open |
| 20.19 | Check-in's Bodyweight answer | Coach's week panel says "No weigh-ins" for the same week | A sent check-in's bodyweight logs that day's weigh-in, phone and web (`checkinBodyweightKg`) | fixed |
| 20.20 | Home Progression card for a coached client | Bench "3×6 @ 60kg" (own engine) while the coach's plan is 3 × 8 | Progression card follows the running coach program ("Next time, from Sam's program", `programNextTargets`); no switch yet for a client who also runs their own split | fixed |
| 20.21 | Plugin text fields | Still a browser `<datalist>` for earlier values | — same fix as 20.5 when a plugin needs it | open |
| 20.22 | Old app (1.0.3) with circuits / mobility / cardio | Not run on a device this round | `canRunBlock` + `UPDATE_LINE` unit-tested in programV2.test.ts | open |
| 20.23 | Bodyweight exercise from a coach (measure "Reps", e.g. Push Up) | Workout still shows a kg column and "First time? Find your working weight" | — | open |
| 20.24 | Coach's drill "for 5 min" | The app's own mobility hints ("Backing off after two misses", Keep it the same) show beside the coach's plan | — | open |
| 20.25 | Week after Find your weights | No estimate from the Weight finder's jumps until the coach checks them: the next week started at 0 kg | `estimatesFrom` reads plugin-block sets (`loggedExercises`) | fixed |
| 20.26 | Home's next day for a coached client | Showed what the coach typed in week 1, not the week's planned numbers | `weekTargets` (same plan as the workout) | fixed |

## Round 21 — the critical journeys (2026-11-29, quality/journeys)

`docs/quality-plan.md`: J1–J4, J6–J8 written as tests that go through the real screens from a clean phone, each
read step by step from its screenshots (cognitive walkthrough: would a newcomer want this step, see the control,
know what it does, see that it worked?). Ideas built in more than one place are in `docs/concept-audit.md`.

| # | Found | What it did to the user | Fix | Status |
|---|---|---|---|---|
| 21.1 | J1 last workout of the week, J1 workout 3 | Week done said "You're someone who trains 0 days a week", the save sheet "2 workouts on this phone only" after three: the screens opened before the workout was saved | One saved-workout signal the after-workout screens wait on (`afterWorkout.ts`), instead of each page polling | fixed (556047f4) |
| 21.2 | J1 every workout, no account | Asked the server for social settings (share sheet mounted in every workout) | Only when the sheet is open and signed in | fixed (556047f4) |
| 21.3 | J3 Strong import | Imported workouts showed "0m"; "Bent Over Row (Barbell)" not recognised | Read Strong's "Duration" ("1h 7m"); "bent over row" = row | fixed (4a03d7bf) |
| 21.4 | J2 exercise page | "Last PR 84.6 kg" next to "Estimated max 84.5 kg"; Progress list "145.8kg" | One formatter, the lifter's unit | fixed (61f4e401) |
| 21.5 | J4 in lb | Bench planned at 171 / 165.5 lb, dumbbells 22 / 16.5 lb; reasons "+2.27 kg", "estimate of 93 kg"; Home "3×4 @ 79.37866474995592kg" | 5 lb steps for lb lifters; Adaptive, Linear and the Progression card in the lifter's unit | fixed (90072355) |
| 21.6 | J1, J7 workout; J2, J6 Home | Tours open ~1 s after the screen: over the effort question (spotlight on a row that moved), over the More menu, over sheets | A tour that starts by itself skips if the lifter tapped since the screen opened or a sheet/menu/dialog is open | fixed (1b3fee3f) |
| 21.7 | J6 log screen, day list | "400 kcal · P 30· 1,282 kcal left"; a quick add read "Quick add Quick add · 13:00" | Text fixes | fixed |
| 21.8 | CI on feat/coaching-notifications | Guide consistency test failed: phone `/my-coach` in no feature | Listed under Having a coach | fixed (960ce8b6) |
| 21.9 | J1 first workout | Card says "if easy, put 2.5 kg on each side"; "3+ left" answered; set 2 stays 20 kg and the card folds away | One first-time flow (decision 2): 3+ left moves the next sets up a step, and the workout says so | fixed |
| 21.10 | J1 day B | Deadlift (first time) gets a different first-time card from Squat on day A, and no weight | Decision 2: one first-time flow for every lift | fixed |
| 21.11 | J1 dumbbells | Ticking a set with an empty weight box logs 0 kg without asking | Ticking with no weight asks for it (decision 2) | fixed |
| 21.12 | J1, J3, J4 | A workout before the first week doesn't move the plan on: Monday repeats it; "Week one · 1 of 1" Sunday, "0 of 3" Monday; "This week · 4 of 3" | Decision 1: the split carries on after a workout before the week (Monday is the next day, Sunday's "tomorrow" too); weeks are Monday–Sunday, so Sunday's workout belongs to the week before | fixed |
| 21.13 | J1 | Home "Squat 20 kg × 10", Today's plan "20 kg × 10 / 9 / 8", Up next "20 × 8, 8, 8", card "3×10 @ 20kg" | One plan wording everywhere (core planText, concept audit #5) | fixed |
| 21.14 | J1 | Today's plan screen appeared from the second workout on: the list Home just showed, one more tap | Decided (my call, as recommended): every Start button that already shows the day goes straight into the workout ("Starting…"); the plan screen stays for looking at a plan first. **Reversed 2026-12-08 (Martin): Home's Start opens Today's plan again, Start workout goes in** | reversed |
| 21.15 | J1 | "From your strength estimate of 27 kg" to someone on their second workout | "Planned from your last workout" for the first few workouts | fixed |
| 21.16 | J1 plan screen | Chip "About 45 min", card "about 40 min"; "Other plans" is a text link; day grid reads "M A T W B T F C S S" to a screen reader | One time (the chip), Other plans is a button, the day grid reads "Monday: Full Body A" | fixed |
| 21.17 | J1 workout | Reps placeholder "8–12" clipped at Pixel 5 width | Long reps placeholders are a size smaller | fixed |
| 21.18 | J1 finish | "Next time 20 kg × 10 same" while reps go 8 → 10 | "same weight" (the reps can still change) | fixed |
| 21.19 | J1 | Effort question after every set = 13 of ~35 taps for a workout | Decision 7: once per exercise (every set the first time) | fixed |
| 21.20 | J1 next Monday | 8 notifications on the bell for an account-less lifter | A workout's records and next weights are kept in the inbox as read (the finish screen showed them); the bell counts news | fixed |
| 21.21 | J2 import summary | "Bench 73 to 85 kg, +12": best of October to best of November; the first session was 70 kg | The chart says "best each month" | fixed |
| 21.22 | J2 Progress | Tricep Pushdown "Last PR 35 kg": an estimate labelled as a lift that never happened | The record line is the heaviest real lift, named so (concept audit #6) | fixed |
| 21.23 | J2 finish | Rest timer still counting on the summary; "≈34.75 kg 1RM" | The workout dock (and its rest timer) isn't drawn under the finish summary | fixed |
| 21.24 | J4 plan screen | Best lifts typed, but the plan showed only sets × reps | Each line with a typed lift says what it starts from ("from your 275 lb × 5"). Not a guessed first weight: that needs the full planner and could contradict the workout | fixed |
| 21.25 | J4 | "lb" in onboarding, "(lbs)" on every weight box | Decision 6: "lb" everywhere | fixed |
| 21.26 | Hand-built "kg" text | 95 lines print weights without `units.ts`; each wrong for lb (goals, coach cards, insights, profile PRs, coach targets on Home…) | Concept audit #1: units.ts prints every weight; a guard test catches new ones | fixed |
| 21.27 | J6 | "Lose fat" in onboarding; Nutrition still says "Set a goal"; the goal screen defaults to maintain and male, shows Mifflin–St Jeor / trend window / max adjustment, needs a weight it has no field for | Decision 4: the onboarding goal fills the nutrition goal; slim first set-up | fixed |
| 21.28 | J6 | Food search for an account-less lifter goes to the LogIt server and Open Food Facts, while the privacy policy's summary said "Nothing is sent anywhere in that mode" | Decided (Martin away, my call): keep the search (finding food is core; only the words are sent, which the Third parties section already said); the summary and "Using LogIt without an account" now say so too | fixed |
| 21.29 | J7 | Coach set every weight; the workout still says "First time? Find your working weight", Home offers that how-to | The coach's numbers win (decision 3): no first-time card on a coach-set lift, no working-weight how-to when week 1 has every weight | fixed |
| 21.30 | J7 | "Before your first session" still on Home after both sessions (by design the how-tos stay all of week 1) | Titled "How-tos for your first week" once a session is done | fixed |
| 21.31 | J7 | End of a one-week program: "Upper done · week 1 of 1" and "Empty workout", nothing about what's next | Decision 8: the program-end card on Home (what's next, or the package ended) and "finished" in the coach's Needs you | fixed |
| 21.32 | J8 web | A Studio coach signed in to "Me" (their own empty training) with "Coaching · 2" in a tab | Decided (Martin away, my call, as recommended): a Studio coach lands on Coaching after signing in (password or QR). "My coach" stays in the sidebar: it is also where a coach who is coached, or asking to be, finds their coach | fixed |
| 21.33 | J8 web | Reloading /coaching: one 401 from `/coach/roster` (same as 20.18); in-app navigation doesn't | The web's Studio check runs once the session is loaded; requests also wait for init. J8 reloads to check | fixed |
| 21.35 | J7 on CI | The workout was saved after the next screen opened: closing the app (or reloading) in that moment left it "Workout in progress", unsaved | Save first, then leave; the summary stays up while saving | fixed |
| 21.34 | J5 | ~~Switching machines mid-workout isn't built~~: it is (machine picker, places, "Where are you today?"); the `TODO.md` item was stale | J5 written | not a bug |
| 21.36 | J5 | Machine taken: after switching to the backup machine, the next workout at the same gym plans on the backup (Lat pulldown 2, 63 kg), and the picker says "Next time at My gym it starts there". The 2026-11-12 agreement was "today only; plan with the default machine". Two decisions disagree | Today only (Martin, 2026-11-30): the pick, or a machine added in the workout, is kept on the sets; the usual one stays usual | fixed |
| 21.37 | J5 | One place only: no way to say "I'm somewhere else today" in a workout. "Somewhere else" and "Not at My gym today?" only show with two or more places, so a lifter at a hotel has to find Settings › Places first | "Not at My gym today?" with one place too; "Somewhere else" is in it | fixed |
| 21.38 | J5 | Adding a second place defaults to "Home" with the home-rack template (adjustable dumbbells to 24 kg) even when it's named "Hotel gym" | A name with "gym" in it makes the place a gym, until the kind is picked by hand | fixed |
| 21.39 | J5, J3 | An import keeps the weights but not the reps: 3×10 pulldowns become 3×6 at +5 kg, 3×12 pushdowns 3×8, 3×8 overhead press 3×6, with nothing saying the rep range changed | Onboarding's import sets each lift's rep range from its last six weeks (usual reps to two more) | fixed |
| 21.40 | J5 | The "why this weight" chip disagrees with the numbers: Deadlift "Same weight" planned 127.5 × 6 after 125 × 5; Lat Pulldown "+2.5 kg" planned 63 after 60 / 58.5; "+5 kg" stays after the sets move to 58.5 | The chip is worded from the sets on screen when the live suggestion planned something else | fixed |
| 21.41 | J5 | "Which machine?" lists the machine just used for a set as "not used yet" | "Which machine?" counts sets done on it today | fixed |
| 21.42 | J5 | After "Make it", the new place's page opens scrolled down (its name and first section off-screen) | Forward navigation starts at the top of the page (the app scrolls in <main>) | fixed |
| 21.43 | Pairwise (all mixes) | Exercise page "Up 2.5kg from last session": built by hand in `basicAnalytics.ts`, no space, always kg (concept audit #1, one of the 95) | Weight formatter (concept audit #1) | fixed |
| 21.44 | Pairwise (all mixes) | Exercise chart tooltip reads "Value 72.5" (no unit, generic label) | The tooltip names the metric and its unit; weight charts in the lifter's unit (phone and web) | fixed |
| 21.45 | J1-lb | Onboarding for a new lifter never asks kg or lb, and the default is kg whatever the phone's region: an American beginner finds Settings › Units & equipment on their own | A new phone starts in its region's units: lb and inches under a US locale, kg and cm elsewhere | fixed |
| 21.46 | J1-lb | lb lifter, empty bar: "Start with the empty bar: 44 lbs", sets at 44. The starter plan saves the bar as 20 kg when it's made (`starterPlan.ts` EMPTY_BAR_KG), and switching to lb doesn't change the bar (the 45 lb preset is a separate control lower on the Units page) | The starter plan marks the empty bar; the workout uses the lifter's own bar, and an untouched kg bar becomes the 45 lb one when they switch | fixed |
| 21.47 | J1-lb | lb numbers not rounded for reading: Recent sessions "Top: Squat 44.1 lbs × 8", "From your strength estimate of 61.5 lbs" | Weight formatter: logged weights rounded to the unit, estimates to the plate step (decision 5) | fixed |
| 21.48 | J3-lb | Import: the lifter says the Strong file is in lb, the weights convert right, then the summary and everything after shows kg ("352 kg", "74 to 85 kg"): the file's unit doesn't become the lifter's unit (same root as 21.45) | Onboarding's import makes the file's unit the lifter's | fixed |
| 21.50 | Weight formatter work | Phone check-in form: the weight box says "kg" for everyone, so an lb client typed kilograms | Shown and typed in the client's unit, stored in kg | fixed |
| 21.51 | J6 (en-IE) | Date fields (phone and web) always took month first: an Irish lifter typing 15/04/1996 got 5 April | The field follows the device's locale | fixed |
| 21.52 | J9 | Web Clients page didn't show a client who had just taken the spot until a reload (going to Clients from the request kept the old list) | Clients reloads on every visit and when the tab comes back | fixed |
| 21.53 | J9 | Web coaching Today: a new request didn't show in Needs you without a reload | Same: reload on visit and tab focus | fixed |
| 21.54 | J9 | "Make a form" on the Set up coaching checklist opened Check-ins › To review ("All caught up"), not Forms | Opens Forms | fixed |
| 21.55 | J9 | The automatic "Ava took the spot" step counted as "Ava Client messaged you · 1 unread" on the coach's Clients page | Only what the client wrote counts as a message | fixed |
| 21.56 | J10 | The coach's phone had its own, older copy of Needs you: no late check-ins (so no Nudge), no "finished its program", no "found their weights / maxes". The web showed 3 items, the phone 2 | One list in core (`domain/coachOverview.ts`: client summary, Needs you and its words), used by the web's Today and both phone screens; the phone's Nudge opens the conversation with the reminder written | fixed |
| 21.57 | J10 | Phone Home's Needs you card had a third wording ("Ava wrote", "Ava's offer ran out" with no detail) | Uses the shared words | fixed |
| 21.58 | J10 | A conversation opened from Needs you said "Message Conversation…" in the box | Uses the client's name once loaded | fixed |
| 21.59 | J10 | Coach's phone: "Strength block 1 · 1 weeks"; program page "The 1 weeks" | "1 week", "The week" | fixed |
| 21.60 | J9 (client's phone) | A coach offers a spot: the client's app says nothing. No Home card, no notification in the app, no badge on Messages; the offer is under Messages › Requests › Sent. (A push is sent, so a real phone with push on gets one.) | Home card "Pat offered you a spot · Look at it" until answered; a notification in the app (no second push); Messages counts it and the Requests row says "1 offer"; a reminder the day before the hold ends (hourly sweep, once). Approved on the canvas 30 Nov | fixed |
| 21.61 | J9 (client's phone) | "Take the spot" opens the website even for a free offer (canvas K13), where the client signs in again | A free offer is taken in the app (sheet: what the coach sees, the agreement if any); a paid one opens the website already signed in (one-time hand-off, 2 min, secret after "#"). Approved on the canvas 30 Nov | fixed |
| 21.62 | J10 (client's phone) | Right after signing in, the client's Home said "Pat is putting your program together" though Pat had sent it; it showed after a reload | The program pull refreshes the programs list and Home reloads when it changes | fixed |
| 21.63 | J9 (21.61 work) | The client's app showed prices, against decision "the app never shows a price or a pay button": "Take the spot and pay €80", the offer card's price, the ask sheet's packages, the invite card in chats | No price on the client's screens ("Paid on the website"); the coach's own screens keep them | fixed |
| 21.64 | J9 (21.60 work) | Tapping the push for an offer opened the plain conversation, which has no Take the spot | A step push for a request carries request=1; the app opens the request | fixed |
| 21.65 | J9 (21.61 work) | After taking a spot, Home said "No plan yet… pick a plan" (didn't know the new coach) | The coach list refreshes on taking: "Pat Coach is putting your program together" | fixed |
| 21.66 | J11 | Builder: change squat to 5 reps, press Assign within 0.7 s (before the autosave): the client got the program as last saved, 3 × 8. The builder showed 80 × 5 | Assign saves what's waiting first | fixed |
| 21.67 | J11 | Coach's "Ava's weights" check said "Week 2 plans from these" but showed only estimated maxes, not the week-2 numbers Ava would get | A "Week 2" column worked out as the phone does, following the coach's edits ("77.5 kg × 5 / 5 / 5", then 80 after raising the max) | fixed |
| 21.68 | J11 | Builder: "Progression for every exercise · Fixed" at the top while the weeks list said weeks 2–4 are Linear | "Progression · By stretch, below" when stretches set every week; "Progression for the other weeks" when some are left | fixed |
| 21.69 | J11 (client's phone) | Each weight-finder jump said "kg" twice (label and unit), and a pounds user would see "kg" next to "lb"; Home's coach-program lines said "80 kg × 5" while the own plan beside them said "60 kg × 5 / 5 / 5" (concept #5). The finder's 6 reps a jump is by design (it estimates; it isn't the program's sets) | Finder fields labelled "Weight" (the unit follows the reader); coach-program lines use the one plan wording | fixed |
| 21.70 | J12 (client's phone) | A check-in sent on the day it was due said "Sent Mon, Nov 30 · 1 day late" (rounded up from the due hour); same on the web's My coach › Check-ins | Calendar days: sent on the due day isn't late | fixed |
| 21.71 | J12 (client's phone) | Right after signing in, Home showed no check-in though one was late; it appeared after a reload (same as 21.62, for forms) | Home reloads its coaching parts after every sync | fixed |
| 21.72 | J13 | Coach's Today: "Ava finished Strength block 1 · Plan what's next", and the page it opened said "Ava isn't on a program from you, so there's nothing to follow on from" | Next block plans from the block that just ended when nothing is running | fixed |
| 21.73 | J13 (client's phone) | Ava carried on with the ended block as her own plan (decision 8); once Pat set up the next block for Monday, her Home dropped her own plan's workout for the rest of the week ("starts Monday" and Empty workout only): a gap | A scheduled coach block with an own plan meanwhile: Home keeps the own plan, with "Pat Coach's Strength block 1 starts Monday, 7 Dec · See it" above it | fixed |
| 21.74 | J13 (client's phone) | After keeping a 2-day coach block as her own plan, the week strip said "This week · 0 of 3" (the default goal) | Keeping a coach's program as your plan sets the weekly goal to its days, as a starter plan does | fixed |
| 21.75 | J13 | "Run it again" kept the same name ("Strength block 1"), so the client couldn't tell the old block from the new | The next block counts up: "Strength block 2" ("Hypertrophy" → "Hypertrophy 2") | fixed |
| 21.76 | J14 (client's phone) | Coach's targets left carbs and fat to the client ("Theirs") and she had none: Nutrition said "Carbs 0/0 · 0 g left", which reads as "eat no carbs" | A macro with no target shows what was eaten and "No target" | fixed |
| 21.77 | J14 | Coach's client Nutrition: "Last 7 days" looked like a table but wasn't one, every day's button was just "Comment", protein said "48 g" where calories say "650 of 2,100". (The Give dialog does keep its name: that was a snapshot quirk.) | A real table to screen readers, "Comment on Mon 30", "48 of 160 g" | fixed |
| 21.78 | J16 | A client stopped coaching and the coach was never told in the app: Clients dropped to 0, the conversation disappeared, Today said nothing | A notification and a Needs you item "Ava Client stopped coaching" (web and phone) until Got it; GET /coach/left | fixed |
| 21.79 | J16 | Stopping coaching: the program the client was following vanished ("No plan yet"). Ending coaching (by the coach): the dialog and the email say "Your program, meal plan and history stay", but the phone dropped the program too | Stopping offers "Keep Strength block 1 as your own plan" (on); when coaching ends, the phone keeps the program it was on as the client's own plan, once, without pushing aside a plan of their own | fixed |
| 21.80 | J9 (busy machine) | A page change slower than the browser allows aborted its view transition, and the unhandled rejection was reported as a crash | Aborted transitions are ignored (no animation, nothing broke) | fixed |
| 21.81 | J16 | After a client leaves, their conversation is gone for the coach too. Keep it read-only (canvas)? | Decided (Martin away, my call): no. The client is told the coach "stops seeing your data"; keeping the chat would break that | decided: kept hidden |
| 21.82 | J15 | A Pro or Free account couldn't try coaching after its first day: the only "Try it with sample clients" was on /upgrade, which sends a Pro account back to the dashboard; the phone only said Studio is bought in the Android app | Try coaching in the web sidebar's Coach group and on Account › Plan (one /try-coaching page); the phone's Coaching card opens it on the web, signed in | fixed |
| 21.83 | J15 | Trying coaching, Today and Messages asked for payments and requests, which come with Studio: the server answered 403 each time | Not asked while trying | fixed |
| 21.84 | J16 (CI) | The new /coach/left changed the Studio-locked endpoints without updating docs/generated/tier-gates.json (caught by TierGateSnapshotTests) | Snapshot updated; the full API suite runs before every API commit | fixed |
| 21.85 | Polish (21.67) | Coach's weights check: the max field and top set were in kg whatever the coach's unit | In the coach's unit, converted to kg when saved | fixed |
| 21.86 | Polish (units sweep) | A weight answer in a check-in on the web, and the PR box when posting on the phone, said "kg" to everyone | In the reader's unit, kept in kg; the units guard now also catches "kg" written into markup | fixed |
| 21.87 | J16 (client's phone) | A coach's pause showed only on the client's Coaching tab, not Home | "Pat Coach paused coaching until Mon 7 Dec. Your program keeps going; check-ins pause." on Home | fixed |
| 21.88 | Screenshot walkthrough | Two switches had no words beside them (their label is only read out): "Keep … as your own plan" when stopping coaching, and the coach's swap sheet "Tell Ava: I've swapped …" | Words shown next to the switch | fixed |
| 21.89 | Phone e2e (local) | sessions.spec "resumes an in-progress session" sometimes stayed on the workout after Back (about 1 run in 25 under load). Real bug: Back pressed in the ~30 ms while the page cross-fade starts is lost; SvelteKit 2 still draws the page being left, under the address Back went to, so the app shows the workout at /sessions until another tap | Root layout: after every navigation, if the address and the drawn page differ, draw the address's page (goto with replaceState). 80/80 under load after, vs 2–3 in 60 before; turning the cross-fade off also made it 60/60, which is how it was found | fixed |
| 21.90 | J1 walkthrough | "First time: start light" card had a How to button next to the header's How to; the card's opened "Finding your working weight", not the exercise | The card's button is named "Finding your weight" (still "How to" on an empty-bar start, where the header hides its own) | fixed |
| 21.91 | J1 walkthrough | Home's next-step card ("Eating enough protein?") had its action as bold text, not a button | Outline button, like the other cards | fixed |
| 21.92 | J7 walkthrough | "Before your first session" was a bordered card inside Home's Today card | A section with a divider inside Today | fixed |
| 21.93 | J12 walkthrough | Check-in review's week panel: lifts and 7-day weight were bare kg numbers (wrong for an lb coach), and one weigh-in showed "±0.0" | In the coach's unit ("72.6 kg", "80 kg × 5"); the weekly change shows only with two weigh-ins, as "+0.3 kg a week" or "no change" | fixed |
| 21.94 | CI, 1 Dec 00:00 | Coach journeys hard-coded the week they were written ("Week of Nov 23", "until Mon, 7 Dec", "since 30 Nov", "Mon 30", a fixed next Monday) and the weekday ("Start Lower", Squat on Home), so CI failed the moment the date moved on | `dayIn(page, "today" \| "next monday")` in the journey support computes dates in the browser's own time zone; Home checks accept the program's numbers on whichever day is next (`WEEK_ONE_NUMBERS`). Lesson: journeys on the real clock never name a date | fixed |
| 21.95 | Web journeys (local, all mixes) | J12 sometimes failed on "72.6 kg" on the review: since 21.93 the weigh-in shows in her answers AND in "Ava's week" once her phone has synced it, so the text matched twice when the sync won the race (the screen was right) | The check takes the first of the two | fixed |
| 21.96 | J16 walkthrough | "Ava Client stopped coaching" sat under "Decide · 1" on Needs you, though the only action is Got it | Its own group, "Good to know", after the others | fixed |
| 21.97 | J10 walkthrough | The coach's phone named the latest check-in by weekday only ("Weekly check-in · Tue"), even for one sent today or weeks ago | Shared `when()`: "today", "yesterday", "Thu", "2 Nov" | fixed |
| 21.98 | CI E2E, fffe241d | nutrition-item-detail "Food not found for an unknown id" hung twice: an unknown food id was looked up on world.openfoodfacts.org even when it isn't a barcode, so the test (and the app, for any missing custom food or recipe) waited on an outside site | Open Food Facts is asked only for barcodes (all digits); unit test in openFoodFactsRepo.test.ts | fixed |
| 21.49 | J7 on CI | Client's Home: "From Your coach · 1 week" when the program synced before the coach list; it stayed until something else changed (the name was worked out from a cache Svelte can't watch) | The coach cache is reactive: a screen updates when a sync writes it | fixed |

## Round 22 — agent testers (2026-12-01, quality/journeys)

The tester guide's tasks (docs/user-testing-guide.md), done by agents playing five people who'd never seen the app:
Aoife (beginner, Android emulator), Jess (nurse, new to lifting), Marcus (US, lb, paper logger), Dev (Strong user,
his real export), and Niamh (coach, laptop) with Tom (her client, phone). They saw only screenshots and could only
tap, swipe, type and press Back. Dev's workout was played by a fresh agent per set, out of breath, with no memory.
Screenshots and logs: scratchpad `ux/` (not kept). Ease is the agent's 1–7, not comparable to people's.

| Task | Aoife | Jess | Marcus | Dev | | Coach task | Niamh | Tom |
|---|---|---|---|---|---|---|---|---|
| 1 Look around | 6 | 6 | 6 | 6 | | C1 Get Tom in | 6 → 5 | 5 (join), 7 (accept) |
| 2 Set up the week | 6 | 4 | 4 | 5 | | C2 Program + check-in | 4 | 6 (find it) |
| 3 Today's workout | 4 | 4 | 6 | 6–7 per set; 3 on the heavier set | | C4 Targets, eating | 4 | 4 (log lunch) |
| 4 Machine taken | 4 | 5 | 6 | 6 | | C5 Away a week | 6 | – |
| 5 Bench last time | 6 | 5 | 5 | 5 | | Keep using (1–10) | 7 | – |
| 6 Log lunch | 5 | 6 | 6 | 5 | | Pay | €30–40/month | – |
| Keep using (1–10) | 7 | 6 | 7 | 7 | | | | |

C3 (review a check-in) wasn't run: Tom's first check-in is due Sunday. J12 covers it.

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| A1 | Dev, Marcus, Jess | Typing the weight you did, then ticking, logged the reps for that weight (8 → 7, 5 → 4, 8 → 10): the reps box changed only when the weight box was left, which was the tick itself | The reps hint follows the weight as it's typed; a tick that logs reps for a changed weight always says so ("Logged 85 kg × 7, the reps for that weight. Did more or fewer?" · Change) | fixed |
| A2 | Dev | After a Strong import (Push/Legs/Pull, Mon/Wed/Fri), onboarding said "Start Push now", Home said Legs; after doing Legs on Tuesday, Home still said "Legs, next tomorrow" | An imported weekday split moves the week on like a starter plan (setMovesMissed + plan start) | fixed |
| A3 | Jess | "Set 2 was 2 reps short, so set 3 is heavier" after a lighter set: the direction was taken from the first plan, not the one it replaced | A short re-plan only ever says "lighter"; a set done lighter than planned says "was lighter than planned" | fixed |
| A4 | Aoife (Android) | After typing a number, the first tap on the tick only closed the keyboard: every set row was disabled while a change saved, and on the phone the weight's save started on the tick's own touch, so the click never came | Set rows stay usable while a change saves (changes queue in currentSession.mutate). Reproduced on the emulator with an event log | fixed |
| A5 | Jess, Aoife | Moving an exercise later blanked its kg boxes ("re-planned lighter" with no weight): a lift with no history has a plan with no weight | replanForOrder never swaps a weight for none; core test | fixed |
| A6 | Aoife | "Start with the empty bar: 20.5 kg" while the boxes said 20: a US phone's default bar is 45 lb, and the unit became kg without the bar following | The default bar follows the weight unit however it changes | fixed |
| A7 | Marcus, Jess, Aoife, Dev | Tapping a day on Home's week strip does nothing (they expected that day's workout, or to move it) | – | open: needs a mock-up |
| A8 | Dev | Muscle focus "sets logged this week" lit up with 0 workouts this week (after the import) | – | open |
| A9 | Dev | Squat "Same weight · a set goes up at 5 reps" after 105 × 5 × 3 in Strong; after 5, 5, 4 "next time 105 × 6 / 6 / 6" | – | open |
| A10 | Marcus | Bench estimate "about 180 lb for one rep" after he entered 185 × 5 (onboarding had said about 215) | – | open |
| A11 | Marcus, Jess | Training days only asked after the first workout ("When will you train?"); its "at 4:30" can't be tapped | – | open |
| A12 | Marcus | Home's Progression rows can't be tapped | – | open |
| A13 | Marcus, Aoife | The rest bar says the plan's next weight after a different weight was typed ("Rest, then 135 lb × 5" after 140) and once named the wrong exercise | – | open |
| A14 | Marcus, Jess | "3+ left" on the last set didn't change next time ("same weight"); Jess's "Finding your weight" says 4+, the card says 3+ | – | open |
| A15 | Marcus | Lifts he didn't enter start very light for a 20-year lifter (deadlift 130 lb, press 50 lb) | – | open |
| A16 | Aoife, Jess | Tours on almost every screen (Home, Library, workout, Splits…) | – | open |
| A17 | all lifters | Words they didn't know: Splits, "8@7", PRs, DOTS, Tag training block, In order/By weekday, Bayesian Cable Curl; "Build muscle" → "Bigger" put Aoife off | – | open: wording pass |
| A18 | Jess, Aoife, Marcus | "First up" shows only Squat for a second before the rest of the list | – | open |
| A19 | Jess, Aoife | The "Exercises reordered · Undo" toast covers the sheet's Done | – | open |
| A20 | Aoife | ⋯ on the exercise being done did nothing twice (Android) | Probably A4 (it was disabled while a save ran) | check |
| A21 | Aoife | The keyboard covered "That's my plan" on the training-time step; Allow for rest alerts opened Android's Alarms settings with no word why | – | open |
| A22 | Dev | Strong user's import card leads with "From a spreadsheet · Get the template"; "18 · 19 Oct" reads as a date | – | open |
| A23 | Dev | Progress › Exercises opens on Tricep Pushdown; tapping a lift changes a card that's off screen | – | open |
| A24 | Dev | Quick add doesn't take the words already typed in search | – | open |
| A25 | all | Food search: "coke zero" → cakes, "coke can" → nothing, no plain coffee/latte, US brands first, a 1 kcal sandwich | – | open: food data |
| A26 | Dev | Lucozade: 135 g salt (Open Food Facts has it wrong; under the 100 g sanity limit) | – | data |
| A27 | Jess, Aoife | How-to is text only; both would pay for videos | – | tester ask (after the freeze) |
| A28 | Dev, Jess, Aoife | No "do this later" when a machine is taken (they used swap or reorder; both worked) | – | tester ask |
| A29 | all lifters | Finish screen "8 sets" for 9 | Not a bug: the count-up hadn't finished when the screenshot was taken | not a bug |
| C1 | Tom | Joining from Niamh's link on the web, then signing into the app: the app asked his goal again and wanted a coach's code no message gave him (he guessed it from the link) | – | open: biggest coaching finding |
| C2 | Tom | The join page on a phone says "scan with your phone's camera" (a QR code) | – | open |
| C3 | Niamh | Today didn't show Tom's request; she found it under Clients | – | open |
| C4 | Niamh | No "start now" for someone she already said yes to in person: request → offer → accept | – | open: decision |
| C5 | Niamh | After assigning, Tom's page still said "No program from you" above the assigned program | The training card reloads when a program is assigned below it | fixed |
| C6 | Niamh | Assign greyed out with no reason (Tom hadn't taken the spot) | Assign always works; with no clients it says why, with a Clients button | fixed |
| C7 | Niamh | The assign dialog's start date couldn't be changed: the date field sat inside the radio's label, so a click focused the radio | Field outside the label; touching it picks "On a date". Same fix in the meal time dialog | fixed |
| C8 | Niamh | No way to give a known client starting weights (wrote them in notes and a message); Tom only found them in the message | – | open: decision |
| C9 | Niamh | No timed exercises (plank 30 s refused); plank defaults to 3 × 8, +2.5 kg; the squat's example note is a bench cue | – | open |
| C10 | Niamh | After a bad value in reps, clicking Rest put her typing back in reps: reportValidity pulled focus back | The message shows without taking focus (toast when the box was left) | fixed |
| C11 | Niamh | Targets only by making an empty "meal plan"; the Targets card has no button | – | open: decision |
| C12 | Niamh | Away is only findable by search; nothing shows it's set | – | open |
| C13 | Tom | His chat with Niamh lost the earlier messages after he joined; the bell stayed on 2 after reading; Social red dot | – | open |
| C14 | Niamh | The requests view said 0 active / offer open after Tom took the spot, until she switched tabs | – | open |

## Round 23 — agent testers, the first month (2026-12-01, quality/journeys)

Day 1 = Mon 7 Dec, to Mon 4 Jan. 23 visits, each a fresh agent with only a short note of what that person
would remember, the phone's clock moved between visits (`docs/agent-testing.md`). Aoife on the Android emulator
(rest alerts and reminders real), Marcus (US, lb, garage gym), Dev (Strong), Tom (coached) on browser phones,
Niamh on a laptop. Tool audit: 1,784 calls, none outside the rules. Clock artefacts (server-stamped times: message
and review dates, the sign-in QR expiring, coach "sessions in the last 7 days" counted on the server) are left out.

| Keep using (1–10), a month in | Aoife 6 · Marcus 5 · Dev (Strong) 7, "would switch once the rotation bug's fixed" · Tom 7 · Niamh 6 (move her other 11 clients), €30–40/month |
|---|---|

Lowest-scoring tasks: Marcus's weight goal 2–3 (three visits), "am I stronger?" 2–3 (Marcus, Dev, Aoife), changing
training days 3, kit he doesn't have 2, Dev's day of food 3, Tom finding Niamh's reply 3, Niamh's Saturday check 3.

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| B1 | Tom | A coach's set with no weight: typing one hid the first-time card under the tick being tapped, the rows jumped, the tap missed (every exercise); the card said "8 slow reps" against the coach's 5 | Coach weights judged when the exercise shows; the card asks for the coach's reps | fixed |
| B2 | Tom, Niamh | Check-ins "Late" on the day they're due: a coach's "first one Sunday" was due at midnight going into Sunday | `anchorForFirstDue`; forms show the day they're due | fixed |
| B3 | Tom | Weight screen's Log button off a phone's edge | Own row; Enter logs; "Logged 82.0 kg" | fixed |
| B4 | Niamh | "Days a week · 0.3" in a client's first week; "Full Body AMon" (Svelte trims a span's leading space; inbox too) | Since the first workout; margin, not a space | fixed |
| B5 | Marcus | "From your overhead press 52.163122549971035 × 5" | Formatted in their unit | fixed |
| B6 | Dev, Marcus | 105 → 97.5 shown as −8.5 | Differences from the shown estimates | fixed |
| B7 | Marcus | Places in kg for an lb lifter (bar 20, kg plates → later planned 44/33/11 lb plates); "Home rack" turned on a pull-up bar it didn't mention | Bar and plates in their unit; presets too; hint says pull-up bar | fixed |
| B8 | Marcus | A set done with no weight couldn't be logged ("What weight did you use?" refused 0) | Tick again to log it | fixed |
| B9 | Marcus, Tom | "Change" on the logged-reps message did nothing visible | Goes to the reps box | fixed |
| B10 | Aoife | Recipe "Makes" 41 (the cursor landed before the 1); per serving updated only on leaving | Select on tap, update as typed | fixed |
| B11 | Marcus | Weigh-in dates "2026-12-15"; short goal charts "Dec Dec Dec"; "lbs" and "lb" | Day names; days on short charts; lb | fixed |
| B12 | Marcus | Weight trend 211.5 after 212, 209, 207 weeks apart: each weigh-in moved it a day's worth | Weighted by the days since the last | fixed |
| B13 | Dev, Tom, Aoife | Muscle focus "this week" lit up on Monday before any workout (it's 7 days) | Says "last 7 days" | fixed |
| B14 | Tom | Removing an exercise re-planned the coach's next one to the app's numbers (3 × 10 → 22.5 × 5) | Coach exercises aren't re-planned for their place | fixed |
| B15 | Tom, Aoife | The finish screen's "next time" (app's plan) disagreed with Home (coach's program) | Not shown on a coach's workout | fixed |
| B16 | Tom, Niamh | Kept as a plan / copied as the next block, a lift replaced from week 2 came back beside its replacement (barbell squats in the comeback week with a sore knee) | The program as it ran (`asItEnded`, `dayForWeek`) | fixed |
| B17 | Niamh | "How your block went" sent "Squat: 58.5 kg → –" on every line | Lifts with both ends only | fixed |
| B18 | Dev, Aoife | A rest started after the workout's last set | None after the last | fixed |
| B19 | Aoife | "Full Body B today" still in the shade during Full Body B; "Full Body C today", then the app opened on A | Shown reminders cleared when the workout opens; moving plans don't name a workout | fixed |
| B20 | Tom | The chat opened on the oldest message; "Message Niamh" was words | Newest in view; a button | fixed |
| B21 | Niamh | Past days not trained said "Planned" | "Not done" | fixed |
| B22 | Niamh | "Replace from week…" opened on week 4 in week 2 | The client's current week | fixed |
| B23 | all | Tours on almost every screen (7 for Dev on day 1) | – | open (with A16) |
| B24 | Marcus, Jess-like | Taps that do nothing: week strip days, "and 2 more", Records rows, Progression rows, the Weight row, a session row on the coach page | – | open: decide tappable or not (with A7) |
| B25 | Aoife | First launch: "initSqlite timed out after 10000ms" (emulator) | – | open: check on a slow real phone |
| B26 | Aoife | Rows jump after each set (effort row, banners, cards fold), so taps land on the wrong set | – | open |
| B27 | Aoife | Answering "how many more" on the last set folds the exercise before a rep can be fixed | – | open |
| B28 | Tom | First-time card says "3 or more and the next set goes up", but a coach's set with no weight stays empty | – | open |
| B29 | Aoife | Banana row kept "1 cup mashed" after picking "1 medium"; Recent empty after 4 added; barcode scanner never ready on the emulator | – | open (scanner: check on a phone) |
| B30 | Marcus | Swap suggestions and the plan ignore the place's kit; "Change the plan too" changes one day | – | open: decision (with A15) |
| B31 | Aoife | Insights "0.2 training days a week" after a break (over 8 weeks) | – | open |
| B32 | Dev | A failed 87.5 × 3 is the bench "best set" / record over 85 × 7; three different bench numbers on three screens | – | open: decision (what "best" means) |
| B33 | Niamh | "Check-in 1 day late" when three were missed; check-ins list shows only the last | – | open |

**Martin's calls** (with round 22's five, which stay as they are until the agent rounds are done):
1. **The app deciding reps** (5 testers in two rounds, again in round 23 for Marcus and Aoife): a tick logs the plan's reps; a changed weight's reps are a hint, never logged unasked.
2. **"A set goes up at 5 reps"** doesn't describe LogIt Adaptive (it raises the plan when you beat the reps, often reps before weight).
3. **Coming back after a break** (Dev, Marcus, Aoife, Tom): the same or heavier weights after three weeks off; nothing says welcome back. A lighter first session, one weight for all sets.
4. **Goals**: an 80 × 5 bench goal "reached" the day it was set (the estimate says so); a weight goal with no "by spring" date and no "on track: yes/no".
5. **Coach "Needs you" doesn't flag a client going quiet** (missed sessions, no food, no reply) — Niamh: "that's my whole job".
6. **"Set up the next block" messages the client before the coach has seen or changed anything.**
7. **No "log a past workout"** (Aoife trained without the app); no weekly recap (Dev, Aoife); no "Missed" for a skipped day on the client's side.
8. **Weigh-ins live under Nutrition** (Marcus, Tom): the goal page and Profile can't log one.
9. **Kit**: places don't change the plan or the swap list (Marcus spent 26 actions telling it he has no dumbbells).
10. **Food data**: no plain foods (egg, banana, latte, coffee with milk), US brands first, serving units (1 Weetabix = 2 biscuits).

**Calls implemented (Martin, 2026-12-01: "I like your recommendations, implement those, including the missed runs"):**
1. A tick logs the plan's reps; a changed weight no longer changes them (the scaled hint and its message are gone).
2. LogIt Adaptive's goal says "Beat these reps and your plan goes up" (aim + 1 under the hood); Linear keeps "A set goes up at N".
3. Back after 14+ days off a lift: about 10% lighter, one weight on every set, "Welcome back: a lighter start" on the
   exercise, in its Why sheet and on Home; the next few sessions plan from the comeback, not from before the break.
4. A lift goal at or under where you are says so, with "Aim for X". (A goal "reached" the day it was set was a real
   set: Dev lifted 80 × 7 that evening.)
5. Coach Needs you: "<client> hasn't trained in N days" (running program, sharing workouts, not paused, 7+ days), Nudge.
6. Next block: the "how your block went" message is shown and editable before it's sent.
7. "Log a past workout" on Sessions (opens the editor; an empty one is deleted on Cancel); "Last week: 2 of 3
   workouts" on Home's This week, Monday and Tuesday.
8. "Log today's weight" on the weight goal page and on Profile's body stats.
9. Swap suggestions leave out what the place can't do (`placeCanDo`: bar, dumbbells, cable, machines, pull-up bar…).
10. Food data: mostly a test-build artefact (the phone app's bundled food database isn't in test builds); the web app
    really has none, so web-only users see only Open Food Facts. Left as is.

**The missed visits (Ciara, new to the gym again, browser phone, 7, 12 and 28 Dec):** setup 7; day 1 workout 4; the
missed Wednesday and Friday moved to Saturday ("clever"); back after the flu 5 — the welcome-back session landed.
Found: "beat its aim by 4 reps" for a heavier set (now "was heavier than planned"); fewer reps at the same weight called
"lighter" (now "aims for fewer reps"); next time 20-rep curls at 2.5 kg (Adaptive adds reps until the next dumbbell
isn't a 100% jump: a design choice, open); "Week one · 2 of 2" with another workout planned tomorrow (open); a tick
logging the bottom of an 8–12 range when she did 10 (call 1 logs the plan; a range has no single number: open).

## Round 24 — agent testers, other ways in and social (2026-12-01, quality/journeys)

Róisín (Hevy, 4 days), Paddy (log only), Sam (solo three weeks, then Niamh's client), Orla (coach, phone only), Kev
(PT trying coaching, web), Tom on a new phone, Gráinne (web only), Saoirse and Liam (friends). 12 visits; tool audit with
round 23: 37 agents, 2,821 calls, none outside the rules.

**Production touched once (my harness, fixed):** "Help and docs" in the web app opens getlogit.app/docs; from there Kev
followed "Sign in" to app.getlogit.app and pressed Continue with the test username kev_pt4511, so production got one
sign-in lookup for a username that doesn't exist there. No password, nothing created. The driver now blocks
getlogit.app, logit.ie and the lab (melodyresidence.org) with a "not available in this test" page.

| Tester | Keep using (1–10) | In their words |
|---|---|---|
| Róisín (Hevy) | 7 | Import and split detection beat Hevy; would switch once unticked warm-ups stop counting |
| Liam / Saoirse (social) | – / – | Following is one tap; a friend's workouts are nowhere to be seen |
| Sam (solo → coached) | – | Joining from the web never mentions the app he has; nothing says what happens to his plan |
| Kev (trying coaching) | trial, not pay yet | Sample clients in two clicks; the check-in screen "sold me"; day one empty |
| Paddy (log only) | 4 | No "I've my own routine, just let me log" |
| Orla (coach, phone only) | 3 | Told twice to use a computer; no sample clients or programs on the phone |
| Gráinne (web only) | 2 | After sign-up, everything leads to installing the phone app |

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| D1 | Róisín | Four warm-ups nobody ticked were logged and counted (sets, volume, the log) | Warm-up sets are planned until ticked; unticked ones drop at the finish | fixed |
| D2 | Róisín, Sam, Paddy | A card folding a moment after the last answer moved the page under the next tap (the 3 s wait tried in round 23 made it worse) | Folds straight away again; a tap reopens it | fixed |
| D3 | Orla | "Set up my coaching" with "I train too" went to the goal question with no word of coaching (read as a loop) | "Coaching is set up. Now your own training", with Skip to clients | fixed |
| D4 | Orla | "Share link" showed "Failed to execute 'writeText' on 'Clipboard'…" and never the link | The link is always shown; copy failure says to press and hold | fixed |
| D5 | Kev | A client's program header "@sample.conor.a2d767d52b62's copy" | The client's name | fixed |
| D6 | Orla | Split editor reps: typing "10" kept "1" (focus lost after each key) | Saved when the field is left, not on every key (each save redrew the row) | fixed |
| D7 | Paddy | Search "chest press machine" doesn't find "Machine Chest Press"; the search box keeps "row" after a pick ("rowleg press") | – | open |
| D8 | Róisín | Import summary still says "1 not recognised" after matching it | – | open |
| D9 | Tom (new phone) | Tours and "Before your first session" again for a returning user on a new phone; the coach chat titled "Conversation" ("Conversation offered you a spot") | – | open |
| D10 | Sam | "Not backed up yet" right after signing in | – | open |
| D11 | Kev | Practice: Today empty on day one; Niamh (sample) promised but invite links need Studio; LogIt's programs not offered when giving a sample client a program; "Get Studio" goes to the Pro dashboard | – | open: needs a Studio page (mock-up) |
| D12 | Liam | Messages has no "new message"; "New group" only behind an icon on Messages | – | open |

**Martin's calls from round 24:**
1. **Web only** (Gráinne 2/10): after sign-up the web is an install page; no logging or plan on the web, Pro bought only in the Android app; nothing for iPhone. The sample cards there look clickable and aren't.
2. **Coach on the phone only** (Orla 3/10): no programs, sample clients or walkthroughs on the phone; she paid and was told twice to use a computer.
3. **Just logging** (Paddy 4/10): no "I've my own routine" start; the plan, "start light" cards, predicted reps and "That's my plan" all push a plan.
4. **New accounts are public and on Google by default** (Sam, signing up only to ask a coach).
5. **A friend's workouts** (Liam): following someone shows nothing unless they post; the group says members never see workouts, so "who trains most" isn't there.
6. **Joining a coach when you already have the app** (Sam, and round 22's Tom): the web page doesn't know about the app; an account with a username you didn't pick; nothing says what happens to your own plan or what the coach will see before you accept.

Artefacts left out: server-stamped times ("Request sent 27 days ago", "1 Dec 14:34", "5 of 1" sessions), Tom's new phone set
to 7 Dec while his data ran to January (my mistake: future dates, empty Home, streak 0), Back in a browser phone not going
through the app's Android Back (the More sheet), the local server's "make this account the admin" card.

**CI flakes seen on 2026-12-01 (watch):** J11 once copied the program before the last reps edit was saved ("8,8,8" for
"5,5,5", the 21.66 race; passed on rerun and locally); J5's busiest workout screen counted 208 words on two CI runs
against 165 locally (a ~40-word line that shows only sometimes; passed on the next run).

## Round 26 — a coach with four clients (2026-12-01, quality/journeys)

Niamh (coach since round 22) with Tom (training, missed check-ins, says he'll stop at the end of the month), Ciarán
(training, a check-in to review and a knee question), Aoife (said yes to, nothing sent yet) and Sam (a request from round
24). Three visits: Wed 6 Jan morning on the laptop, the same lunchtime on her phone (first time on the phone), Mon 1 Feb
ending Tom's coaching. A client paying through Stripe test mode was left out: the local API has no Stripe Connect.

| Visit | Score | In her words |
|---|---|---|
| Morning, laptop | keep paying 6/10 | Check-in reply and assigning with a find-your-weights week "feel made for coaches"; a quit message left the list when read |
| Lunch, phone | coach from the phone 6/10 | Needs you, messages and the program swap work; the program page is read-only |
| Ending Tom | ending 6, afterwards 3 | Easy to end; then Tom is gone everywhere, chat included |

| # | Visit | Finding | Fix | Status |
|---|---|---|---|---|
| E1 | morning | Tom's "I'm going to stop" message left Needs you as soon as it was opened, unanswered | A message stays until the coach replies ("Not answered yet") | fixed |
| E2 | morning | "Missed 3 check-ins" stayed after Niamh messaged Tom | Missed-check-in and gone-quiet items clear once the coach has written since (roster sends lastCoachMessageMs) | fixed |
| E3 | morning | Your month "Paid to you" and "Clients" stayed grey boxes when loading failed | "Couldn't load this month. Try again later." | fixed |
| E4 | morning | Giving a client a program listed only her own programs; the setup card promised LogIt's (Kev in round 24 too) | "Start from one of LogIt's programs" button in the dialog | fixed |
| E5 | morning | End dialog "Can't coach Tom for now?" (he was leaving) and "Their plan stops now. They keep their program" | "Pause or end coaching with Tom"; "Coaching stops today. They keep…" | fixed |
| E6 | phone | After "Coaching is set up", the goal screen still offered "I coach people / I have a coach" | Hidden on that screen | fixed |
| E7 | phone | Set-up progress bar 4 → 7 → 6 segments (Liam in round 24 too) | One bar that fills | fixed |
| E8 | phone | Swap in a client's program: "box squat" showed nothing, not even "no results" | Says there's no such exercise; words match in any order | fixed |
| E9 | end | "Check-ins answered 1 of 5 · you replied to all" | "Check-ins sent in 1 of 5 · you replied to every one" | fixed |
| E10 | morning, phone | Check-in bodyweight (84.2 kg) next to "Weight, 7-day avg: No weigh-ins" | The phone already logs a check-in's weight as a weigh-in; I sent Ciarán's check-in straight to the server | artefact |
| E11 | phone | On a new phone, chats pulled from the server look unread in Messages while Needs you says nothing | The server has it read (at its real-time clock, before the message's moved-clock date) | artefact |
| E12 | morning | Clients: "Late 1 day" for someone Today says missed 7 in a row | "Missed 7 in a row" there too | fixed |

**Martin's calls from round 26:**
1. **Ending on a date.** Tom asked to stop "after this month"; ending is now-only for the coach (a date only exists when the client pays monthly through Stripe). Recommend: "End on" with a date, and Today reminds the coach the week before.
2. **After coaching ends, the coach loses everything:** the client leaves Clients, the chat (with her goodbye in it) disappears, search finds nothing, and last month's numbers drop their sessions. Recommend: a "Past clients" tab with the chat kept read-only and a "Invite back" button; month numbers frozen once the month is over.
3. ~~**After coaching ends, a Free client loses their server copy:**~~ **Withdrawn (my harness):** the browser "phones" send no device id, so a Free account can't use its one-phone backup there. A real phone sends one and signing in moves the backup to it, so Tom would get his workouts and program back. Same cause behind Sam's "Not backed up yet" (D10) and part of Tom's empty new phone in round 24. Original text: Tom (Free) signing in on a new phone got no workouts and no program (sync is Pro, or coached). The end dialog says he keeps his history: true on the old phone only. Recommend: on ending, the client's synced data becomes their free backup (the one-phone backup Free already has).
4. **Program editing on the phone** (also round 24's call 2): the client's program page is read-only; the swap is only reachable from the chat.

Artefacts left out (server clock is real time, 1 Dec; browsers were on 6 Jan / 1 Feb): Sam's offer "ran out" straight away
both times (expiry stamped by the server), "client since December 2026", "1mo ago" notifications, "4 of 3" and
"5 of 1" sessions in the last 7 days (the server counts all of Tom's future-dated workouts), January "hasn't happened yet",
Ciarán's "program not started" and squat/goblet mismatch (my seeded workouts were copies of Tom's), the old block summary
with "→ –" (sent in round 23, before that fix), the local server's admin card.

**Seen while taking mock-up screenshots (2026-12-01, dark mode, 390 px wide):**

| # | Finding | Status |
|---|---|---|
| S1 | Splits header title cut to "S…" by Browse programs + New | Button says "Programs" | fixed |
| S2 | Browse programs: "5×5 Strength · 3x/week … · 2 days/week" | "2 different workouts" | fixed |
| S3 | Library search box shows two clear buttons (the browser's and ours) | The browser's is hidden | fixed |
| S4 | Library search "squat": plain "Squat" listed last, after Belt/Bulgarian/Front/Goblet… | Exact name, then names starting with it | fixed |
| S5 | Squat chart x-axis shows "8 Dec" twice | With 4 or fewer workouts the ticks are their dates | fixed |
| S6 | Setup "Start fresh" is a text link, not a button | Outlined like its neighbours | fixed |
| S7 | Up next shows "3 sets × 3 reps" for a 3–6 range (Home says "3–6 reps") | The folded line keeps the range | fixed |
| E2 (round 26) | "Any message since" clearing a missed check-in also cleared it when the coach answered something else (J10 caught it) | replaced by "Mark as done" in the item's ⋯ menu |

**Fixed 2026-12-01 evening (approved list, no mock-ups needed):** one rep number in the box with the range under the
Reps heading; flat reps until a lifter's drop is known; light-dumbbell reps capped at the range + 3; Clients says
"Missed N in a row"; a finished month's wins are kept (this browser); Mark as done on Needs you; J11's Assign uses the
program just saved. J5 once failed on "Unexpected duplicate view-transition-name: bottom-nav" (passed twice after): watch.

## Round 27 — fresh eyes over all sixteen journeys (2026-12-02, release/closed-test)

One agent tester per journey, each given a person and a goal only (screenshots in, taps out; the round 22–26 driver),
against main (bf71cef6) on a local hosted-mode API. Real clock (Wed 2 Dec, ~09:00), so nothing here comes from a moved
clock; the coaches and clients around each journey were made on the server (`r27/seed.mts`), and Niamh's "yes" in J7
came from a script a minute after the request. Settings mixes: J3, J6, J10, J16 dark; J4 en-US Chicago in lb; J14's
client en-US New York; J5 on a 360 × 740 phone; J11 dark laptop.

| Journey | Ease (per task) | Keep using | In their words |
|---|---|---|---|
| J1 new lifter | 6 · 5 · 3 | 7 | "It's already got my week wrong: it wants me in tomorrow when I can't go" |
| J2 progress | 6 · 5 · 5 | 8 | Numbers agree everywhere; the corrected short set didn't undo itself |
| J3 import | 5 · 7 · 6 | 7 | Import and weights right; can't find how to add a fourth day |
| J4 experienced, lb | 6 · 5 · 6 | 7 | Bench planned 155 × 4/3/3 from 185 × 5; Thursday workout on a Mon/Wed/Fri plan |
| J5 machine / gym | 6 · 3 · 3 | 5 | "A pulldown set saved as an assisted pull-up, and next time's plan built on it" |
| J6 food day | 4 · 3 · 5 | 5 | Totals agree everywhere; food is hard to find for a food-first user |
| J7 client | 6 · 3 · 4 | 6 | "A notification leading to an empty page and Home saying I had no plan" |
| J8 coach review (web) | 7 · 6 · 5 | 7 | Review screen great; nothing says the change reached Tom |
| J9 first client | 6 · 6 · 5 · 4 | 8 / 7 | Set-up checklist and request → offer → spot "felt professional"; Jack's program opened empty |
| J10 coach's phone | 6 · 4 · 7 · 4 | 7 | Check-in and the client's question are apart, nearly gave the wrong advice |
| J11 program builder | 5 · 6 · 3 | 6 | "I set Linear. Why does it keep saying Fixed?" |
| J12 check-in loop | 6 · 6 · 5 | 7 / 8 | Reviewed check-in shows an empty reply box; no badge for the coach's reply |
| J13 next block | 5 · 5 · 4 | 6 / 7 | The new block took minutes to reach the phone; the notification opened the old one |
| J14 nutrition coaching | 6 · 4 · 6 | 7 / 5 | The coach's plan screen on the phone has no way to log food |
| J15 trying coaching | 6 · 5 · 4 | 7 | Studio is clear; whether it replaces Pro isn't |
| J16 pause / leave | 2 · 6 · 5 · 6 | 5 / 7 | No way for a client to pause (by design, canvas E1); ending is clear |

**Fixed on release/closed-test (logic only, no screens changed):**

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| F1 | J1, J4, J5 | Mon/Wed/Fri joined on a Wednesday, Full Body A done: B tomorrow (Thursday), C Friday; Mon/Tue/Thu/Fri joined Wednesday showed Saturday too; "1 of 2" next to three planned days | The week the plan starts in lays its workouts on today and the lifter's own days after it, in order; what doesn't fit isn't asked for (`planWeek`, first week only; later weeks keep O8's moves) | fixed |
| F2 | J2, J3 | After an import the last screen said "Start Legs now" (Wednesday's day) while Home said Push (the split's order after Pull) | Onboarding starts what Home would: `getSplitPlan(split).startNext` | fixed |
| F3 | J2 | A short set (3 of 5) made set 3 lighter; fixing it back to 5 left set 3 lighter, with "Set 3 is lighter." and no reason | A ticked set changed back to within 2 reps of its aim puts the sets it re-planned back, unless an earlier set is still short (`replanAfterSet`) | fixed |
| F4 | J5 | Swapping after one set ("the set done stays as Lat Pulldown") moved the done set to Assisted Pull-Up; next time's pull-up plan came from the pulldown's 35 kg; "Just today" dropped Lat Pulldown from next time | `swapRestOfExercise`: done sets stay on their exercise, the new one gets its own block right after, planned like an added exercise. The past-workout editor keeps the old rename (that one is fixing a mislabel) | fixed |
| F5 | J7, J13 | "<coach> sent you a program" opened Splits before the program had synced ("No splits yet", or only the finished block) | Coach program, meal plan and habit notifications sync before opening | fixed |
| F6 | J12, J13 | No badge on Messages for an unread coach reply (coach messages only arrive with a sync) | The minute check and coming back to the app pull new coach messages first | fixed |
| F7 | J12, J13, J16 | The empty password box showed "••••••••" ("is it already filled in?") | Placeholder removed on the phone's sign-in | fixed |
| F8 | J15 | Assign › "Start from one of LogIt's programs" copied the program but forgot the client | The client goes along (`?assign=`) and the Assign dialog opens again for them | fixed |

**Built to the approved mock-ups (canvas "LogIt round 27 screen fixes", Martin 2 Dec "looks great"):**

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| F9 | J6 | Barcode: "Type the barcode instead" with nowhere to type | A barcode box and Look it up when the camera fails or is refused | fixed |
| F10 | J12 | A reviewed check-in showed an empty reply box and "Send reply" | The reply sent (matched by its check-in) with Open it, Add to the reply and Move back to review; one toast "Reply sent to Luke…" | fixed |
| F11 | J14 | The coach's plan on the phone had no way to log food | Log food (button and ⋮); Grocery list only when the plan has meals | fixed |
| F12 | J1, J4, J5 | "I'll train … at 9:00" looked like a tappable box | Plain sentence; no time when there's no reminder | fixed |
| F13 | J10 | No "Nudged"; names and rows didn't open the client; lines cut off | Rows (Home and Coaching) and the chat header name open the client; "Nudged" with when, after a nudge in the last three days; lines wrap | fixed |
| F14 | J16 | "Stop coaching" / "Keep" | "Stop coaching with Dara?" heading and Cancel | fixed |
| F15 | J10 | The check-in sheet didn't show the client's unanswered question | "<name> also asked you" above the answers, phone and web | fixed |
| F16 | J7, J9, J13 | "Day 1 — Day 1", no weekday, "From your coach", no look without starting | "Mon · Lower", the coach's name, tapping a day opens what's planned with Start this session | fixed |

**Fixed in a second pass (2 Dec, logic and wording only):**

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| F18 | J4 | Bench from 185 × 5 planned 155 × 4, 155 × 3, 150 × 3 (falling reps on a new account) | Adaptive plans no per-set drop until the lifter's own is known; the 1 Dec "flat reps" rule only ran when every set had the same weight, and a set falling under the range had already been made lighter | fixed |
| F19 | J11 | "Fixed" next to a Linear progression; a plank "+2.5 kg each week"; Change exercise kept the old note and reps | The program's own rule is left out where every week has a stretch with its own (`usesProgramRule`); holds and carries never get load from a rule; plank, dead hang, wall sit, hollow hold and L-sit start as holds (3 × 0:30); changing an exercise drops its note and, if it's another kind, starts from that kind's sets | fixed |
| F20 | J11 | "Am I showing up? No workouts in this range" over an 11-of-12 yellow bar | No week strip when there are no workouts | fixed |
| F21 | J12 | Coach's "The week ahead" kept "1 check-in due" after it was sent; next week's showed as just "Wed" | Periods already sent aren't due; a day a week out shows its date ("Wed 9"). "Nothing due" with sessions ahead is by design (the card is check-ins, program ends and payments) | fixed |
| F22 | J6 | Chart x-axis "30 Nov, 30 Nov, 30 Nov, 30 Nov, 1 Dec"; Recent "Nothing logged yet" after four foods | Four or fewer points: ticks on them, no repeated labels (phone and web); the food lists reload when the search is cleared or the tab changes | fixed |
| F23 | J5 | The effort question slides in where the next tick was: two mis-taps logged "0 left" | Taps in its first 400 ms are ignored (no visual change). Tests that answer it wait 450 ms first | fixed |
| F25 | J16 | After stopping coaching, Home said "Strength block 1, From Your coach" | Stopping pulls the coach's programs straight away, so their copy leaves now | fixed |
| F27 | J9 | The phone asks for "your coach's code"; the coach only ever sees a link | The field takes a pasted link too (`/c/9ZQ6-QPAY` or `?l=9ZQ6QPAY`) and says "The letters and numbers at the end of your coach's link, or paste the whole link." | fixed |
| F28 | J9 | The client's program opened as one empty day | The program page pulls the coach's latest when it opens | fixed |
| F29 | J9 | "If jack_lee pays a little after…" with no payment | "says yes a little after" when there's no payment | fixed |

**Decided and fixed before the merge (Martin: "let's do these before we merge"):**

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| F17 | J1 | Bench next time 20 kg × 7/7/7 after 5, 5, 3 (Weight finder, "3+ left" on the first sets, empty bar) | At the weight done last time, the first set aims at most one rep past the best set there ("beat these reps" is a rep a session); 20 × 6/6/6. A weight that goes up isn't held back | fixed |
| F24 | J15 | One client's sessions read 2, 1 and "3 of 3" on three screens | Each says its window: the rolling server count reads "Last 7 days" (Today card, Messages panel, command search, the coach's phone); the check-in panel names its 7 days ("25 Nov – 2 Dec, up to the check-in"); "This week" stays Monday to Sunday (decision 1) | fixed |
| F26 | J14 | + on a serving went 1 → 1.5 (a tester logged 1.5 slices meaning 2) | Whole servings from 1 (1 → 2 → 3), quarters below it (0.5 → 0.75 → 1, and − from 1 goes to 0.75) | fixed |

**16+ at sign-up (approved 2 Dec):** built on the phone's sign-up, the web sign-up, the coach's link page and asking a
coach with a new account; terms and privacy say 16 and over; J7's tap budget 40 → 41 for the tick.

**Not app problems (my harness):** no workouts or weigh-ins behind the seeded check-ins (J8, J10: "0 sessions", "No
weigh-ins" next to a check-in weight); seeded programs have no exercise ids (J8's blank "Exercise" row); forms anchored
on a Wednesday ("Week of 25 Nov", "Late · Wednesday", Dev "2 days late" on day one); browser phones have no reminders
(J1/J4/J5's time line has its field on a real phone), no camera (J6) and no bundled food database (J6/J14 search);
"Opens localhost:4320" (J16); the "make this account the admin" card (J15); a coach's own program existing only as the
client's copy (J16: Dara's programs empty after Ella left); persona times vs the real 09:00 clock.

Tool audit: 16 agents, 1,202 calls; three flagged, all harmless (two `echo` lines setting a variable, one `type` with a newline in it). Nothing outside the ux command and its screenshots.

**After the fixes:** all sixteen journeys pass (18 runs with J1-lb and J3-lb), core 1,366 tests, phone 246, both apps
type-check clean.

**Release smoke test, 1.0.5 (versionCode 6, main bf71cef6, pointed at api.getlogit.app), emulator, fresh install:**
onboarding → Full Body A → effort "3+" raised sets 2 and 3 → rest alert "Rest complete" in the background (inexact
without Alarms & reminders, within Android's one-minute window) → "Save to a free account" → smoketest105 created on
production, "Free · Backed up just now" → account deleted (sign-in now 401). One finding:

| # | Finding | Fix | Status |
|---|---|---|---|
| S1 | "That's my plan" with reminders on, and again "Create account", opened Android's Alarms & reminders page with no word of why | Workout reminders don't ask for exact alarms (`isExactNotification: false`; the plugin's default opened the page on every schedule). The rest alert already did this (20 Nov) | fixed |

Also seen on the release build, already in the list above: Home's "Full Body B, Next · tomorrow" on a Mon/Wed/Fri
plan (F1, not in 1.0.5).

## Round 28 — a coach's first time on the web, every guide (2026-12-02, release/closed-test)

Martin asked for it: one agent as Rachel, a PT new to LogIt, makes her account on the web (Studio "bought on her phone"
by a script a minute later; no Stripe), then goes through every walkthrough in the Guide with the sample clients. The
first run stopped at an empty Guide (H1); after the fix a second run did all 18 chapters (Studio 10, Pro 8). Would pay:
5/10 ("the coaching core is solid and fast to learn"; payments, the sync error and thin samples held it back).

| Guide | Done | Ease | Alone next week |
|---|---|---|---|
| Get asked to coach | yes | 5 | yes |
| Your clients and sharing | yes | 6 | yes |
| Build a program | struggled | 3 | probably |
| Give it to a client | yes | 6 | yes |
| Check-ins | yes | 5 | probably |
| Messages | yes | 6 | yes |
| Habits and macro targets | yes | 5 | yes |
| Exercise swaps | yes | 5 | probably |
| Your Today page | yes | 6 | yes |
| Getting paid | read | 2 | no |
| Pro: dashboard / sessions / plan / habits and goals / insights / social / plugins / having a coach | yes (goal step skipped) | 4 / 3 / 4 / 2 / 5 / 5 / 4 / 6 | – |

**Fixed:**

| # | Finding | Fix | Status |
|---|---|---|---|
| H1 | Trying coaching before Studio (Free or Pro): the Guide had no chapters | Trying coaching gets the coaching walkthrough; an empty Guide says why | fixed |
| H2 | Builder search "push up" found nothing (and "dumbbell curl" missed Incline Dumbbell Curl, J11) | Words in any order, hyphens as spaces, like the phone | fixed |
| H3 | Push-Up got a Load box and "+2.5 kg" | Bodyweight library exercises start as reps (3 × 10); a rule never adds load to reps, holds or distance | fixed |
| H4 | Build a program: Next on step 2 ended the chapter (step 3 waited for a "saved" signal the edits had already sent) | Step 3 is a look; it also says how to add and rename days | fixed |
| H5 | Guide text didn't match the screen: ⋯ on the client page (it's on the Clients list), "Edit the original and Save" (no Save), "pick one of your forms and how often" (the first send doesn't ask) | Text matches what's there | fixed |
| H6 | "Type one if you know it" with no box (a find-your-weights week first) | Says the week finds them | fixed |
| H7 | Goal preview "…yet.Log…" | Space kept | fixed |
| H8 | "Set up coaching · 0 of 4 done" over five rows | "· payments optional" | fixed |
| H9 | Monthly note placeholder mentioned a knee (read as Dara's) | Neutral example | fixed |

**Not app problems (my harness):** the localhost invite link and "make this account the admin" box (a local server),
"Payments aren't switched on for this server" (no Stripe on it), docs and pricing pages blocked, a new tab the driver
couldn't leave (closetab added).

**Then (Martin: "do it in whatever order you think is best… bring them all up to the complexity Conor is going to be
brought to"):**

| # | Finding | Fix | Status |
|---|---|---|---|
| H10 | Sample clients too thin: Conor "your client for 4 weeks" with no past check-ins, messages or program, two alternating food days, a flat weight, the knee only in a check-in, canned replies ("no knee pain at all" a minute after you asked); Niamh's one-line request and instant 0-volume workout; Dara's mismatched counts; nothing missed, late or ending, so Needs you and The week ahead stayed empty | All three start with a real few weeks (`sampleStory`): Conor a block from you in week 3 with workouts against it, a week of varied food with times, a falling weight, two reviewed check-ins with your replies, yesterday's waiting and a question; Dara a block ending this week, workouts and check-ins only, a missed check-in and a question; Niamh three weeks of her own training and food, full intake answers, a first program workout with weights a minute after she starts. Replies answer what you asked. Server: "client since" and past review times for samples only | fixed |
| H11 | Guides missing for: what the client sees, giving a meal plan, check-in days and missed ones, being paid without Stripe | Four chapters, each a how-to on its docs page (22 web chapters now) | fixed |
| H12 | A coach who starts on the web can't set a goal or a weekly target ("Your profile hasn't synced from the app yet") | Those merged fields go into a placeholder profile dated 0, which the phone's own profile still beats when it syncs | fixed |
| H13 | Pro chapters on an account with no training: "This part of the page isn't showing right now" | Each such step says what makes it appear ("shows once you've logged a workout"; "make a split first") | fixed |
| H14 | The guide pop-up covered what it described; the Insights lift picker opened under the dimming; the Pause pill sat on Skip | With no room beside the target, the corner that covers least of it; dimming under menus; pop-ups clear of the pill | fixed |
| H15 | Conor's page showed "Next time" bench 75 × 8 after he did 80 × 8: it read week 1's typed weight, not the plan from what he'd done | "Next time" uses the program planner with his estimates, as his phone does | fixed |
| H16 | Sample usernames looked like codes | `conor.sample.<your username>` | fixed |
| H17 | Every sample sat on one 4-week block with no phases, the library held only their copies, nothing archived | Your library gets the templates the samples came from: Upper / Lower strength (6 weeks: a week finding weights, Linear, a lighter week 6), Beginner full body (for Niamh), Back to training, and an archived Summer at home. Conor is in week 4 of his copy: week 1 logged as climbing sets with how hard each felt, the found weights checked by you in week 2, and leg press for squats from week 4 for his knee (the template keeps squats). Dara is in the last week of hers | fixed |
| H19 | Check-ins chapter: "Send a form" sent Conor a second weekly check-in (the samples come with one), then the editor step had no page; his table then showed Bodyweight twice | The step opens the form he gets (Change for Conor only), which the editor's opening completes; questions worded the same share one column |  fixed |
| H20 | What your client sees: the forms step pointed at the Check-ins tab without asking you to open it | It waits for you to choose Check-ins | fixed |
| H18 | New accounts start private on Social, so a coach can't be found | "Let people find you" on the coaching profile (mock-up approved 2 Dec): one switch makes the account public and on getlogit.app (own servers: public only); off puts it back to private. The private default stays | fixed |

**Still open:** the "Next time" weights on a coach's Linear program read from week 1's typed weight (Conor's page: "Next
time 75 × 8" after 80 × 8); sample usernames read like codes (`@sample.niamh.78527a7a0bbc`); the coach's own Social
account starts private (approved default, but a coach may want to be found).

## Round 29 — agent testers on lighter blocks, deload weeks and the training-blocks mock-ups (2026-12-04)

Two parts. **A:** agents using what's built (main f7b06f1a plus PR #224, phase 1 of training blocks) on a local
hosted-mode API, screenshots in and taps out: Tom (coached client, Free, 4 weeks into a 6-week program with a
deload in week 5), his coach Niamh (web) and Aoife (Pro, her own 3-day split, 3 weeks of history). The clock
moved per visit (Sat 5 Dec → Mon 7 Dec deload → Mon 14 Dec), each visit a fresh agent. **B:** five agents shown the
training-blocks mock-ups as app screens (results in the plan doc's "Agent testers on the mock-ups").

| Who | Ease per task |
|---|---|
| Tom v1 (goal, sets this week, Monday) | 6 · 4 · 4 |
| Niamh v1 (Tom's RDLs lighter, what he'll see) | 3 · 2 |
| Aoife v1 (pressing lighter for 2 weeks, workout) | 3 · 5 |
| Tom v2 (deload week, workout, sets) | 4 · 4 · 3 |
| Aoife v2 (bad day, ask less, finish early) | 6 · 5 · 5 · 6 |
| Tom v3 (back to normal, squats, goal) | 5 · 3 · 2 |

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| 29.1 | Tom | Finishing a coach's program day early saved the unticked RDL sets as done (60 × 8, never ticked), with a PR; the finish screen said they were left out | Program-day sets come filled in (no target), so `dropUnloggedPlannedSets` kept them; in a program workout an unticked working set is dropped | fixed (fix/round-29) |
| 29.2 | Tom | Home said "70% of 45 kg" for his RDL; the workout planned 45 kg, not lighter | `lightenProgramDay` applies lighter blocks when a program day starts | fixed |
| 29.3 | Tom, Aoife | "Next time" (finish screen, Home's Progression card) ignored lighter blocks: "Overhead Press 40 kg +12.5" mid shoulder block | Both say "70% of …" while a block is on | fixed |
| 29.4 | Tom, Niamh | A number the coach typed into the deload week brought back all 3 sets ("half the sets" said otherwise) | Typed cells keep the week's set count | fixed |
| 29.5 | Tom | The program page listed 3 × 5 under "Deload · half the sets" | Week type applied to the listed set count | fixed |
| 29.6 | Tom | In the deload week every lift said "Beat these reps and your plan goes up" | No progress goal in a week that pauses; says "Deload week: easier on purpose" | fixed |
| 29.7 | Aoife, Tom | A two-week lighter block read "Week 1 of 3" | `blockWeeks` counts the end day once | fixed |
| 29.8 | Aoife | Start in the "See every set" sheet only closed the sheet | The day was read after closing cleared it | fixed |
| 29.9 | Aoife | Back on an exercise's ⋯ menu left the whole workout | Dropdown menus register with the back stack | fixed |
| 29.10 | (me) | Setting an active split never reached the server until something else changed the profile | `setActiveSplit` pushes the profile | fixed |
| 29.11 | Aoife, Niamh | "Lighter for a while" is hard to find: on the phone only in one exercise's settings and the "See every set" sheet (Settings search for "lighter"/"injury" finds nothing; Progress's "Injured or away?" doesn't lead there); on the web at the bottom of the client's Training tab, not on the program or exercise ⋯ menus | Settings › Workout › Lighter for a while (and Settings search: lighter, injury, sore…), a Lighter button by "Injured or away?", and "Lighten some lifts…" on the web program's ⋯ menu | fixed |
| 29.12 | Niamh | No preview of the client's next workout on the web; "See every week" doesn't show a lighter block's share | – | for Martin |
| 29.13 | Tom | The "Why?" sheet in a program workout explains the progression's own plan ("Why 60 × 6?") while the set is the coach's (45 × 8) | In a coach's workout the card says "Niamh's plan" instead of the app's own Why | fixed |
| 29.14 | Tom, Niamh | Streak and "this week" use 3 days for a coached client whose program has 2: no streak after 4 full weeks | The weekly target follows a coach's program days, once per program (as onboarding does for a starter plan) | fixed |
| 29.15 | Tom | Sets this week showed Triceps 0 after a week with bench press (Bench lists triceps) | – | to investigate |
| 29.16 | Aoife | On a lighter day the effort question never comes (by design: lighter sets don't count), but nothing says so | The Today's effort note says a lighter day won't ask how hard its sets were | fixed |
| 29.17 | Tom | A coach's lighter block opens in a sheet that looks editable ("Ask them to change or end it" above live-looking fields) | A coach's block shows dimmed, not as live fields | fixed |
| 29.18 | Niamh | A week-6 number she typed in "See every week" came back reverted | – | to reproduce |
| 29.19 | Tom, Aoife | An "Invite a friend" sheet right after saving a workout | As designed (canvas T3): offered once, after the first workout; each test visit was a fresh phone | kept |
| 29.20 | Aoife | Default end of a lighter block is 4 weeks out | Two weeks by default, phone and web | fixed |

Artefacts, not logged: Aoife's 35 kg overhead press history and the 40 × 5 plans (my seed, no rep ranges); "since
4 Dec" / "19h ago" (server real time); Tom's goal vanishing (he's Free, profile sync is Pro, and restarting the
driver was a new phone); a frozen workout timer (my first clock); the coach's lighter tag not reaching Tom's phone
until I cleared its pull mark (the phone asks "since" by its moved clock, the server stamps real time; a phone
clock running fast could do the same for a few minutes in real life, worth a look).

### Round 29 re-test (2026-12-04, #224 + #225 built together)

Fresh agents, the same people and tasks, after the fixes and Martin's go-ahead on my suggestions.

| Who, task | Before | After |
|---|---|---|
| Niamh: Tom's RDLs lighter | 3 | 6 (first re-test 1: the ⋯ menu landed on Overview; fixed) |
| Niamh: what Tom gets Monday | 2 | 2 (needs the next-workout view, mock-up B62) |
| Aoife: pressing lighter / workout | 3 · 5 | 5 · 5 |
| Tom: deload week (what's different · workout · sets) | 4 · 4 · 3 | 5 · 6 · 4 |
| Tom: after the deload (weights · finish early · goal) | 5 · 3 · 2 | 5 · 6 · 5 |

Confirmed in the app: the active split reaches the server; a program day's deload halves a typed lift's sets;
the lighter share reaches the workout (40 kg) and builds back (85% in week 6); unticked sets are left out on
finishing early; the week after a deload plans from week 4 (70 kg); the goal says "Left out 1 deload week".

Fixed during the re-test: "Lighten some lifts…" opens on the Training tab; its button says Lighten (was "Tag
it"); the week picker doesn't repeat itself; Home's next-time numbers say "· week 6" when they're next week's;
the streak follows a coach's days from the program's start; a coach's lighter block has no × on its lifts; a
deload week's workout says "lighter on purpose" (was "−1,078 kg" in warning colour, on #224); exercise search
puts the exact name first; the goal form's hint sits under the fields.

Still open: a coach can't see the client's next workout (B62, needs approval); Sets this week scores a coached
client against the general aims, not the coach's plan; the finish screen's estimate (82.5) and the goal's (85)
differ; Back in the browser harness isn't Android's back, so 29.9 needs checking on a phone.

### Round 29 boards, re-shown to fresh testers (2026-12-06, after the round-3 board fixes)

The same five people and tasks as board round 3, fresh agents, on the fixed boards (canvas v84).

| Who | Round 3 | Re-run |
|---|---|---|
| Dev (easier week · week 5 · run again · what changes sets) | 6 · 6 · 7 · 5 | task 4: 5 |
| Jess (easier week · hurt wrist) | 5 · 5 | task 2: 5 |
| Ciara (plan to the meet · own week · meet week) | 6 · 4 · 3 | 6 · 5 · 5 |
| Ronan (next block · season length · what worked) | 3 · 6 · 4 | 5 · 4 · 5 |
| Niamh (Tom's phone · what Tom gets) | 6 · 5 | 6 · 5 |

Most of what's left is numbers and dates that disagree between mock boards (Ronan's season dates against his
Overview, Dev's block called Build on one board and Strength on another). The built app computes them from one
source, so those don't carry over. What did apply to the built app, fixed on #231:

- Own week (Ciara): "Same" beside a "−2" stepper read as a contradiction; a line now says what they make
  together ("The planned sets, then 2 fewer on each lift").
- Lighter for a while (Niamh): "building back to 100% by 19 Dec" while week 6 shows 85%; now "full weight after 19 Dec".
- After a coach's program (Niamh): "Carry on … as your own plan" didn't say who sets the weights; it does now.
- Web blocks (Ronan): "Best block per week, all lifts" didn't say how; it now gives the kilos per training week
  and that one lift can have done better elsewhere.
- Week plan (Dev): the Turn off toast used a third name ("Week changes"); it uses the setting's name.

Still open, design calls: the injury sheet leads with "left out of charts" while Jess wanted it lighter (the
lighter option is the secondary button); the web charts have no y-axis (Ronan); the web season page is only
reached from the block card on Plan (Ronan didn't find it); "Time for a workout" doesn't say what it does to sets (Dev).

## Round 30 — everything since round 29, agent testers on main 8644e90b (2026-12-16)

What merged after round 29 and no tester had touched: training blocks phases 2–6 and seasons (#227–#231), the plan
table (#232, #233), gym notes (#234, #235, #243, #244 superset prompt), the logo and splash (#236), the weight screen
(#237), the fatigue share (#238), the exercise list release (#239, #242) and kept-loaded data (#240, #241). Same
harness as round 29 (screenshots in, taps out, a fresh agent per visit, the clock moved by me between visits) against a
hosted-mode local API. Also the six settings mixes of the critical journeys (CI runs only the default).

People: Dev (first-timer, no account), Marcus (5 years, lb, en-US, New York, dark), Ciara (Pro powerlifter, meet
14 March, a 4-week 5/3/1-style program on paper → web plan table → phone), coach Pat (Studio, web: a 6-week program
with a drop set, a superset, a timed finisher and bike cardio) and his client Sam (Free, phone).

### Wave 1 (Wed 16 Dec): Dev, Marcus, Ciara, Pat

| Who | Ease per task |
|---|---|
| Dev (set up · first workout · next time) | 6 · 4 · 5 |
| Marcus (set up with an account · weigh-in · workout · units) | 6 · 4 · 6 · – |
| Ciara (set up · meet date · what Pro gives) | 5 · 3 · 3 |

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| 30.1 | Dev | Back from the first workout landed on the welcome screen; "Get started" again replaced the workout in progress (3 squat sets gone). Real on Android too: onboarding stays in history, and the welcome screen never sent someone already set up away | The onboarding screen sends a finished user home (replace, not push) | fixed |
| 30.2 | Ciara, Marcus | Onboarding's progress bar went backwards after "how long have you lifted" (2 of 4 → 3 of 8) | Out of 6 until the path is known: never shrinks | fixed |
| 30.3 | Dev | Next time planned a 5.5 kg dumbbell (8 kg typed, 2.5 steps: start minus a step) | Lighter sets step down the grid from the next weight below (the 10 Dec fix covered only the share path) | fixed |
| 30.4 | Marcus | Incline dumbbells planned 20 lb from a 225 × 5 bench and a 135 × 5 press | Incline reads from the flat bench (near movement, caution 0.7 not 0.55): about 37 lb | fixed |
| 30.5 | Marcus | "Just today" swap to chin-ups: Next time listed Chin-Up, not Lat Pulldown | Next time lists only lifts in the split day | fixed |
| 30.6 | Marcus | kg in an lb account: "swing by a kilo", "like bench 100 kg", Linear "goes up 2.5 kg" | Follow the unit | fixed |
| 30.7 | Ciara | "about 125 kg max" for a 1-rep best she lifted | A single isn't "about" | fixed |
| 30.8 | Dev | The working-weight help said "4 or more? Go up" while the workout goes up on 3+ | Help says 3 or more | fixed |
| 30.9 | Ciara | Insights: "Not on pace for any goal yet" for a goal set five minutes ago | "Too early to tell" unless a goal has stalled | fixed |
| 30.10 | Ciara, Dev | Back with a menu or sheet open left the screen behind it | Harness: its back was the browser's history, not Android's (which closes the sheet first). The driver now closes an open dialog/menu first | harness |
| 30.11 | Marcus | "Not backed up yet" after making a Free account | Harness: browser phones send no device id, so Free backup can't run there (round 22 note); to check on the emulator | to check |
| 30.12 | Ciara | "I compete · powerlifting" gave Upper/Lower with curls on Mon/Tue/Thu/Fri; no powerlifting plan, no "I'll add my own program later"; "Build my own" ends onboarding in an empty split editor | – | for Martin |
| 30.13 | Ciara, Dev | The plan screen's days can't be changed (tapping does nothing); Dev: today Wednesday shows B on the week row but "First up: Full Body A" | – | for Martin |
| 30.14 | Ciara | No meet or competition date (seasons exist but she didn't find them; "Run as a block" takes weeks, not an end date) | – | for Martin |
| 30.15 | Ciara, Marcus | Best lifts typed in onboarding don't count anywhere you'd look: a squat goal says "No sessions yet / Now –"; Marcus's Bench page shows 175 × 7 as his best, not 225 × 5 | – | for Martin |
| 30.16 | Ciara | Goal "Total" is workouts or tonnage; a powerlifter reads total as squat + bench + deadlift | – | for Martin |
| 30.17 | Ciara | Nothing says what Pro adds; Account says "given to you" (my admin-set tier: an artefact) | – | for Martin |
| 30.18 | Marcus | Home "block · week 1 of 6 · 0 of 3 done" (he picked 4 days and "deload when I need it"); Progress says 0 of 4. Week one counts what fits (by design) but the block prefix hides "Week one"; "of 6" for a when-needed block | – | for Martin |
| 30.19 | Marcus | Body weight only under Nutrition (More and Progress have none) | – | for Martin |
| 30.20 | Dev | No weight at all for dumbbell lifts on day one ("start light") | Known (Weight finder decision); logged again | kept |
| 30.21 | Dev | Effort question not asked on the row's last set | Effort is asked once per exercise (decision 3) | kept |
| 30.22 | Pat | "+ Stretch" from the weeks list opened behind it, blurred and unusable (twice) | The weeks list is declared before the stretch dialog, so a stretch opens on top | fixed |
| 30.23 | Pat | Shrinking "Weeks 1–6" to 1–5 (to make room for a deload) and Save did nothing, no message | Saving the program's own progression with nothing set is a no-op: Save is off and a line says what to pick instead | fixed |
| 30.24 | Pat | The day's ⋯ was off the right edge once the week columns were wide; he found Duplicate day only by right-clicking | The ⋯ sits beside the exercise count | fixed |
| 30.25 | Pat | A timed plank carried "Linear, +2.5 kg" | Timed lifts without their own rule say "Timed" | fixed |
| 30.26 | Pat | Payments › Packages › "New package" did nothing (payments off on the server) | No button while payments are off; the page already says why | fixed |
| 30.27 | Pat | Invite link card: "max 1 people" | "max 1 person" | fixed |
| 30.28 | Pat | The note's example "Pause 1 second on the chest" showed under the plank and the RDL | Placeholder "A cue or anything they should know" | fixed |
| 30.29 | Sam | Pat's invite link opened his profile with only Follow (no coaching section filled in yet), so it led nowhere | An active link shows "Pat sent you a link to be coached" with Ask to be coached, coaching section or not | fixed |
| 30.30 | Pat | No drop set in the plan table (wrote it in the note) | It exists ("3x8-10 @ 20kg +1 drop", in the table's ? help); he never found it | for Martin (findability) |
| 30.31 | Pat | One day can't be on two weekdays (A on Mon and Fri): duplicating it makes two Day A's that don't share progress | – | for Martin |
| 30.32 | Pat | An invite can't carry a program and start date; "Assign…" only explains that programs go to clients. Sam's Monday depends on Pat remembering to offer a spot, Sam accepting, then Pat assigning | – | for Martin |
| 30.33 | Pat | "Invite someone you know" needs a username a new client doesn't have | – | for Martin |
| 30.34 | Pat | The superset box takes reps or time but not weights (added after in the table); "20 min easy" for the bike is refused and the word "easy" can't go anywhere | – | for Martin |
| 30.35 | Pat | Week 6 deload cells still read "3 × …" under "What you typed" (the halving happens when the week is played) | – | for Martin |
| 30.36 | Pat | "Lying leg curl" found nothing next to Leg Curl | Lying, seated and standing are optional words in the web search, like equipment | fixed |
| 30.37 | Pat | +2.5 kg steps on a 6 kg dumbbell lateral raise; no obvious per-lift step | – | to check |
| 30.38 | Sam | After asking Pat on the website, the app's "I have a coach" asked for a coach's code he didn't have; he gave up and took the app's own Full Body plan | Signed in with a request out: the screen shows it ("You've asked Pat…", Open the conversation, A different coach) | fixed |
| 30.39 | Sam | "Scan with your phone's camera to install LogIt" with a QR, on his phone | On a touch screen: no QR, "Install LogIt from Google Play" | fixed |
| 30.40 | Sam | The day sheet from the week strip didn't close on Back or Escape in the harness | Custom sheets close on Android back (their own stack) but not Escape: Escape now closes the newest one | fixed |
| 30.41 | Sam | A client who already paid Pat in person reads "Ask", "offer of a spot", "waiting list", "only pay if you take a spot" | Same root as 30.32 (an invite for someone already signed up) | for Martin |
| 30.42 | Sam | Home says nothing about the request to Pat (found it under Messages › Requests › Sent) | – | for Martin |
| 30.43 | Sam | No way to see next Monday from Home (the week strip is this week; swiping it changes tab) | – | for Martin |
| 30.44 | Sam | Home "Full Body A" today (Wed) while the split lists Wed = B; "Week one · 0 of 2" vs Goals "0/3" | Same as 30.13 / 30.18 | for Martin |
| 30.45 | Marcus | The story card after saving: "Squat 113.39809249993702 kg × 6" for 250 lb | Record cards are written in kg; their title now shows the reader's unit, rounded (phone story/message/share cards, web chat) | fixed |
| 30.46 | Marcus | The guessed weigh-in (198.4) edited instead of replaced: the caret landed mid-number, "8.4", "197.88." | A guess is selected on focus, so typing replaces it | fixed |
| 30.47 | Marcus | Nutrition's weight card "-0.28 / wk" vs the weight page "−0.3 lb a week" | The card uses the shared rate formatter | fixed |
| 30.48 | Marcus | The lift's Why sheet: a green "Based on plenty of sessions" over "You've logged this 1 time"; "Excluded for regime change" | High confidence reads "Sure about this" (it's sure the lift is new); the key reads "Sessions left out after a rep range change" | fixed |
| 30.49 | Dev, Marcus | "You had 3 or more left, so set 3 goes up" still shown after answering 2 on set 2 | Says which set: "Set 1 had 3 or more left…" | fixed |
| 30.50 | Dev | Two splits named "Full Body" with the same days | From 30.1: "Get started" again saved the plan a second time (fixed there) | fixed |
| 30.51 | Marcus | Target weight only under Nutrition › Set a goal › Advanced, after sex, birth date and height; no goal on the weight page; protein in g/kg and height in inches for an lb lifter | – | for Martin |
| 30.52 | Marcus | Squat's strength estimate "about 310 lb" and 250 × 6 a "New record" when he'd entered 315 × 5 (same root as 30.15) | – | for Martin |
| 30.53 | Marcus | Starting weights light from his best lifts: RDL 180 from a 405 × 3 deadlift, leg press 180 from a 315 squat | By design (first set checks it; machines most cautious); next time went 200 / 195 | kept |
| 30.54 | Dev | The built-in Sled Push is cardio (minutes, km): no weight, and km for a 20 m push | – | for Martin (library) |
| 30.55 | Dev | While a rest runs it takes Add to workout's place: he had to skip the rest to add an exercise | As designed (WorkoutDock) | for Martin |
| 30.56 | Dev | Changing training days applies at once; no "from next week" | – | for Martin |
| 30.57 | Dev | "Finish setting it up" (muscles, equipment) popped up mid-workout for his own exercise | – | for Martin |
| 30.58 | Dev | Tapping an exercise name on Today's plan does nothing; tapping a future day in the Sessions calendar does nothing | – | small |
| 30.59 | Jess (Android) | Rest alert: tapped Allow on "Get a notification when your rest ends?" but no Android question came; in her pocket no alert arrived | The toast lasted 12 s and had gone before she tapped (her two screenshots are 12 s apart). The question now stays until answered (Allow / Not now). Also, booking the alert as the app went to the background asked for the permission there: Android blocked it (logcat "Background activity launch blocked") and the question could pop up later; on Android it only checks now | fixed |
| 30.60 | Jess (Android) | Home's tour came back after the app restarted (4 tours in her visit) | The tour store read its state at import, before the active account was known, so nothing was seen; it now reloads when the account is known. The gym-bag kit had the same bug | fixed |
| 30.61 | Jess (Android) | "4-12" in a kg box after the keypad's minus; it saved as 0 | A plain weight box keeps only digits and one separator as you type | fixed |
| 30.62 | Jess | Rest bar "Bench Press · × 8" with no weight | "8 reps" when there's no weight yet | fixed |
| 30.63 | Ciara | Home's "Something else" for her own plan: "Your coach's program carries on…", "If you share workouts with your coach…", "ends on Invalid Date"; the Progression card "from your coach's program" | Own plans say "Your plan"; a plan that repeats doesn't print an end date (it was MAX_SAFE_INTEGER) | fixed |
| 30.64 | Ciara | A plan can only start today (web "Start today"); her Monday squat day was offered on Wednesday (programs offer the first day not done this program week, D2) | – | for Martin |
| 30.65 | Jess | Nothing says the phone is offline mid-workout (logging worked and synced later) | – | for Martin |
| 30.66 | Jess | The rest panel vanishes at zero and Add to workout takes its place: her "+15" tap opened Add | – | for Martin (with 30.55) |
| 30.67 | Jess | The account card is titled "Share this with friends" (followers) when she wanted a backup; "Pro adds sync between phones" left her unsure a free account survives a new phone | – | for Martin (wording) |
| 30.68 | Jess | With large text: exercise names cut off by the How to button ("Bench Pre…"), Home's lines ("Overhead Pre…") | Text does scale (root 20.8 px at 1.3) | for Martin (layout) |
| 30.69 | Ciara | Web: the add-exercise dialog jumps as results change; table columns change width as cells are edited; "Round 2 on" pushes Rest off the right; the bike cell opened empty with "Not this week" | – | to look at |
| 30.70 | Ciara | Web: a box offering to make her account the server's admin (a fresh local server with no admin; a self-hosted first sign-in) | Harness: the test server had no admin | harness |
| 30.71 | Pat | Set up coaching left "Your invite link" unticked after Sam used it | It ticked only for an active link; a one-person link that's been used isn't. Any link made counts now | fixed |
| 30.72 | Pat | Sam came in as a request: Pat offers a spot, Sam takes it in the app, only then can a program be assigned; no program on the offer; "Sam starts on" doesn't say whether it's the program or the coaching | Same root as 30.32 | for Martin |
| 30.73 | Pat | Messages › Sam's chat opened Clients › Requests, with the reply box below the fold | A request's conversation lives on the request | small |
| 30.74 | Pat | "Offer sent Wed, 16 Dec" while the page said Friday | Harness: the server stamps real time, the browser's clock was moved | harness |

### Wave 3 (Fri 18 – Tue 22 Dec): Pat accepts and assigns, Sam takes the spot, Ciara's Monday + meet, Dev's new days, Marcus week 2, Jess on Android

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| 30.75 | Dev | Next time planned a 5.5 kg curl again: the cap for a set that fell short also stepped down from 8 kg by 2.5 | That cap steps down the grid too (test with his numbers: 8 × 8, 8 × 6) | fixed |
| 30.76 | Ciara | After her own program's squat day, Next time said 100 × 6/6/6 while week 2 says 3 × 3 @ 105 | No app Next time after any program workout (it was skipped only for a coach's) | fixed |
| 30.77 | Jess, Dev | Next time / the exercise card said 3 sets for a lift planned at 2 (and for one left out when finishing early) | Lifts with no working sets today are left out; the card says the workout's own set count | fixed |
| 30.78 | Jess | Home's Progression: "70% of 3 sets × 8–12 reps" (no weight yet) | A percentage only in front of a weight (Home card and finish screen) | fixed |
| 30.79 | Jess | The day sheet: "Your last workout went well, so it goes up" for a bench planned at 70% for her shoulder; "Today's effort" for Monday | It says "70% while it's lighter"; "Effort that day" for another day | fixed |
| 30.80 | Jess | After adding Overhead Press to the lighter lifts, the box still held its name and offered 'Add "Overhead Press"' | Every exercise search: no "Add …" right after a pick; lists that collect lifts empty the box | fixed |
| 30.81 | Pat | Viewing Sam's training: "Welcome to the dashboard, Pat" | The welcome card isn't shown while viewing a client | fixed |
| 30.82 | Marcus | After dismissing the story sheet, taps stopped working: the address changed (/sessions/…) but the screen stayed on Home, More didn't open | Traced: the view transition runs, but the page change never completes (Svelte stopped updating, likely an uncaught error earlier). Not reproduced by the same steps on a copy of his phone. The driver now logs every page error per person | to reproduce |
| 30.83 | Jess | "Build back up" went from on to off between two screenshots while she added lifts (nothing tapped near it) | – | to reproduce |
| 30.84 | Pat | "Replace from week 3" on Friday's copy of Day A saved nothing, no message | The table row's menu opened the dialog for the selected day (Monday), where that block isn't: Replace from week, Only in some weeks and the week swap now select the row's day first (found in the stored program: Friday's Box Squat still ran weeks 1–6) | fixed |
| 30.85 | Pat | Viewing Sam: "This week" says "Pick an active split in the app" though Pat's program is assigned (the next-workout card is on the client's Training tab) | – | to look at |
| 30.86 | Ciara | Splits "+ New" made an empty "New Split" and set it Active at once; the block planner then offered it | – | to look at |
| 30.87 | Ciara | Season planner (Progress › Blocks › Plan a season) found only after ~20 taps; "to a meet" has no meet option; how a season changes her own program's weeks isn't said | Same as 30.14 | for Martin |
| 30.88 | Dev | Progress after week 1: every new lift's trend line points down ("New, not enough sessions"); estimates "about 30" vs 30.75 on the same page; Summary week "5 records" vs December "0 records"; record names lowercase | – | to look at |
| 30.89 | Dev | No share for a workout or its PRs from the session page (only the story sheet after saving) | – | for Martin |
| 30.90 | Dev | Sessions shows "6@9" | – | small (jargon) |
| 30.91 | Marcus | Finish screen 22 sets and volume with the 2 warm-ups, while the workout said 20 of 20 | Sets count working sets like the header; volume counts warm-ups everywhere in the app (a call to make once) | fixed (sets) · for Martin (volume) |
| 30.92 | Marcus | The effort row slides in under the next set: a quick tap answered "0" instead of ticking set 3, with no way to change the answer | – | for Martin |
| 30.93 | Marcus | Missed Friday: nothing says what happened to it; week 2 starts again at Upper A | Decision 1 (order moves on); nothing says so | for Martin |
| 30.94 | Sam | "Pat offered you a spot"; Pat's message on the offer isn't in the normal chat with Pat; My coach has no "waiting for a program" line; "since 16 Dec" (server time) | – | for Martin |
| 30.95 | Jess | Typing "32.5" on Android gave "32." | Harness: the type command adds a space and a backspace; the new weight filter removed the space, so backspace took the 5. The wrapper no longer does that | harness |
| 30.96 | Jess | Rest alert in the pocket: arrived on time, tapping it opened the workout (permission granted) | – | works |

### Wave 4 (Mon 21 Dec – Mon 11 Jan)

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| 30.97 | Sam | The app opened on his chat with Pat (the last screen); the chat's back arrow went to a blank white page with no way back | `back()` asked `history.length`, which counts what came before the app (a restored tab's blank page; a notification opening a screen first). The layout now notes each history entry the app shows (SvelteKit's index, per tab) and `back()` goes back only to one of those, else to the fallback; six screens that called `history.back()` directly use it too | fixed |
| 30.98 | Dev | Progress › Exercises: every new lift's line went steeply down (30.83 → 30.75 kg drawn top to bottom); the list said "30.75kg" next to "about 30 kg" | The sparkline's height is at least 10% of the value, so flat reads flat; estimates in the list are rounded like everywhere else | fixed |
| 30.99 | Ciara | Her own program's deload week: the squat card said "Beat these reps and your plan goes up" | Own programs are treated like a coach's in the workout: the card says "Your plan", the app doesn't re-plan their numbers, empty sets fill after the first like a coach's | fixed |
| 30.100 | Ciara | Back after 3 weeks, leg press (no weight in her program): "Welcome back: a lighter start", Why says 142.5 × 6 "10% lighter", the boxes 140 × 10 from last time, and the lift page "about 172.5 kg max" vs "195 kg estimate" | – | to look at |
| 30.101 | Ciara | Typing 130 in set 1 left sets 2–3 at the grey 140 from last time | In a program, a weight typed for a lift with no planned weight goes to the later sets that have none | fixed |
| 30.102 | Ciara | Season after a 3-week gap: Build "3 weeks · done" with nothing logged; the block pages count 0 done for workouts she saved (the blocks run on the empty split from 30.86, not her program); no "I missed weeks, shift it" (only End the season) | – | for Martin |
| 30.103 | Ciara | The program page opens on week 1, not the week she's in; tapping Home's "Your plan · …" line does nothing; "Invite a friend" sheet after saving | – | small |
| 30.104 | Marcus | Posting: "You're not signed in, or your session has ended"; stories "Couldn't add it"; Messages "Couldn't load" | Harness: I copied his phone (sign-in included) to probe 30.82; the copy refreshed the token and the server ended his. 401s start at that screenshot. Not an app bug, but a real phone's backup restored onto a second phone would do the same, and nothing on Home said he was signed out | harness (note) |
| 30.105 | Marcus | "Sure about this" still sits over "a trend needs 3 sessions" | No confidence badge on "new" or "detraining" (facts, not estimates) | fixed |
| 30.106 | Marcus | Different maxes for one lift by screen: squat finish screen 310, Progress card 310, list 308.5; bench session 216, Progress 230 | The list number is now rounded (30.98); a session's own estimate vs the lift's best are different things with the same label | to look at |
| 30.107 | Marcus | "Is 180 lb the most this machine goes?" asked about the weight he used last time | – | to look at (wording) |
| 30.108 | Marcus | The whole est. 1RM chart shaded "Your block … Shaded: deload weeks" though he's in week 2 of 6 | The note showed for any block behind the chart; it shows only when a deload week is shaded (the "shading" he saw was the chart's own fill) | fixed |
| 30.109 | Dev | Next time deadlift 45 × 7, 5, 7 after 45 × 6, 45 × 4, 42.5 × 5 | After capped sets, a later set at the same weight never asks more reps than the one before (guard + test; his exact numbers come from more inputs than the algorithm test has, not reproduced) | fixed (guard) |
| 30.110 | Dev | No way to skip one day or say "only 2 days next week" (Christmas): he switched his split to In order, and Home then said "Full Body C · tomorrow" | – | for Martin |
| 30.111 | Dev | Progress › Summary's 7-day weight average stayed 71.2 after logging 71.5 (the weight page said 71.3); Profile's weight isn't tappable | – | to look at |
| 30.112 | Jess, Orla (Android) | Back on the workout screen did nothing at all | Found on the emulator: the dialog wrapper registered with the back stack when it mounted, open or not; a closed dialog anywhere on a screen took Android's back and did nothing (its Close button wasn't there). It registers only while open, and the back stack skips anything no longer on the page (unit test) | fixed |
| 30.113 | Sam | Plank (a hold): ticking a set with the planned 30 s saved "–"; the folded line said "3 × 42 s" for 42 s, –, 30 s; the program page "Plank · 3 × 1"; the finish screen counted 16 sets against the header's 19 | A ticked hold with nothing typed takes its planned time; the folded line shows each set when they differ; the program page uses the shared summary (its own copy ignored holds and wrote 10-12 with a hyphen); the finish screen counts mobility sets | fixed |
| 30.114 | Sam | After Pat's workout the inbox said "Romanian Deadlift +7.5 kg next time" (the app's plan, not Pat's) | No app "next time" notices after a program's workout | fixed |
| 30.115 | Sam, Orla, Marcus | The "how many more could you have done?" row slides in where the next tap lands: three testers answered "0" by mistake (Marcus 30.92) | – | for Martin (strong signal) |
| 30.116 | Sam | Home "Day B — Next" without the day; no way to log a coach's drop set (the note only); the bike line has no time | – | for Martin |
| 30.117 | Orla | Rest alert: the question stayed until she answered, Android's own question followed, the alert came with the phone down and opened the workout | Confirms 30.59 | works |
| 30.118 | Orla | The rest notification doesn't say what's next; no countdown while the phone is down | – | for Martin |
| 30.119 | Orla | "about 30 kg max" on the finish screen put her off ("a test I didn't do"); "Don't lose today's progress — save to a free account" worried her about losing the workout | – | for Martin (wording) |
| 30.120 | Ciara (web) | Progress › View details on Squat: "Exercise not found." | The web's exercise lookup only had the account's own exercises; the built-in library fallback (which only Insights had) moved into getWebDeps for every screen | fixed |
| 30.121 | Ciara (web) | The Why dialog's "after arep range change" and "Based on plenty of sessions" (the web has its own copy) | Key renamed (no lone capital letter); web badge as the phone's | fixed |
| 30.122 | Ciara (web) | Squat max by page: Progress "about 120", its chart ends near 88, Sessions 117.5 and 82.5, season "81.5 by the day"; "Down 30 kg from last session" for her planned 70 kg week | – | to look at (with 30.106) |
| 30.123 | Ciara (web) | Insights: "0.3 training days a week", "0 of 3 weeks on target" over 13 tiles, Overview "2 workouts" vs Insights "1 so far", "Between 1 and 1 working sets"; Progress › Blocks: empty table under "Best block per week, all lifts: Build" | "About 1" when the range ends match; the rest to look at | part fixed |
| 30.124 | Ciara (web) | The season hangs off the empty "New Split" (Active) while her program runs separately: two "active" plans and nothing says which the phone follows; "8 weeks to go" for 9 | Root: 30.86 (fixed: a new split no longer takes over) | for Martin |
| 30.125 | Liam | Following Ciara showed only three records and a split name: no workouts to see or cheer, nothing saying whether they're private | – | for Martin |
| 30.126 | Liam | "Your account is public… on the web and Google" | Harness: this server runs with Social:NewAccountsPrivate=false (the journey tests need it); real servers default private | harness |
| 30.127 | Liam | The post's "Change" (privacy) went to Settings and the draft was gone when he came back | The draft is kept for the tab until it's posted | fixed |
| 30.128 | Liam | After turning off "On the web and Google", the composer still said "here and on the web" | The note follows the web setting ("anyone on LogIt") | fixed |
| 30.129 | Liam | "Suggested posts below." with nothing below | Only said when there are some | fixed |
| 30.130 | Liam | Right after Follow, the search row still said "0 followers"; no recent searches or people-you-follow list in search; the bottom bar's Sessions became Social after making an account, unannounced | – | small / for Martin |
| 30.131 | Aoife | Food: unrounded serving "236.58799999999997g"; switching milk to ml reset it to 1 ml; pasted recipe rows "tap one to change" did nothing; a recipe portion read "100 g"; a quick add read "0 g"; an earlier search's products sat on top of the next ("protein bar" → oat products); "Whole foods" found no oats or banana | Servings rounded at display (`servingText`); the unit switch keeps the amount (grams read before the unit changes); the food picker was behind the paste screen (same layer, earlier in the page); a never-weighed recipe says "1 serving", no notional 100 g; quick adds say "Quick add"; cached and online products ranked together; "Whole foods" hidden where there's no bundled database (the browser test phones: real phones have it, with oats and banana). Tests in portion, cachingFoodDbRepo, foodSearch | fixed |
| 30.132 | Aoife | Bad food data: a Tesco chicken salad with 0 g protein, a protein bar whose macros make 232 kcal against its 170, "Onion · Vigo · 286 kcal" | Open Food Facts content, not the app | data |
| 30.133 | Aoife | Food isn't on Home or the bottom bar (More › Nutrition); the barcode wasn't found and the manual entry asks for per-100 g values; no swipe to delete a food; copies of a meal have the original times and no "copied" message | – | for Martin |
| 30.134 | Pat | "Sam's next workout" read "Tue, 22 Dec · Day B" for Wednesday's Day B, and left out the bike | A day set on a weekday is dated that weekday's next date; cardio has a row (tests) | fixed |
| 30.135 | Pat | The forms list said "Every Tuesday" after he sent the check-in for Sundays (the form's own day: the day it was made, set nowhere) | "Weekly · Sundays", from the days it was sent for | fixed |
| 30.136 | Pat | Friday's copy of Day A showed week 1 lifts "done" before Friday | The table's done marks matched any day of the week by name; now that row's own day | fixed |
| 30.137 | Pat | No planned-vs-done view of a client's session; the session row opens nothing; "Back to mine" lands on his own Sessions; Starting point "about 20 kg" leg press next to a plan of 100 kg; Today's badge kept 1 after replying; Overview "1 of 1 sessions" | – | for Martin / to look at |
| 30.138 | Pat | Fixed progression: typing a weight changes one week; no "same for the rest"; the Linear tag isn't clickable | – | for Martin |
| 30.139 | Sam | Check-in: on Home at the top, quick to fill and send (6) | – | works |
| 30.140 | Sam | Sunday: Home "Day B · Today" (not a training day) while the program lists Monday as Day A; nothing says what tomorrow is or that Wednesday was missed | Programs offer the first day not done this program week (D2); seen from a client this reads as wrong | for Martin (strong: Ciara, Sam, Pat all hit it) |
| 30.141 | Sam | The phone's program page never marks a day done (Monday's Day A, done on the 21st) | Not built on the phone (the coach's web has it) | for Martin |
| 30.142 | Sam | Check-in 1–10 scales don't say which end is good; after sending, the page doesn't show what was sent; a message stayed "sending…" 5–8 s with no sent/read mark | – | small / for Martin |

### Round 30 — calls for Martin (grouped, with my recommendation)

| # | Call | Findings | Recommendation |
|---|---|---|---|
| A | **What's today and what's next.** Plans pinned to weekdays meet "the order moves on" (decision 1, D2): testers saw Day B "Today" on a Sunday, A on a Wednesday whose slot is B, nothing about a missed day, no way to see next week or skip one day | 30.13, 30.43, 30.44, 30.56, 30.64, 30.93, 30.110, 30.116, 30.140 (Ciara, Dev, Sam, Marcus, Jess, Pat) | Keep the order moving, but say it: Home's card names the day ("Day B · was Wed, do it today") and the next one with its date; the week strip swipes to next week; a day's sheet gets "Skip this day" and "Move to…" (this week only); day changes ask "from now or next week"; plans and programs take a start date |
| B | **An invite that carries a program.** A coach who already knows the client has to wait for a request, offer a spot, wait for it to be taken, then assign | 30.32, 30.33, 30.41, 30.42, 30.72, 30.94 (Pat, Sam) | Links can carry a program and a start date; someone joining through such a link is coached at once ("Pat has added you", no "ask/spot/waiting list"); Home shows "Waiting for Pat" while a request is out |
| C | **Best lifts from onboarding count.** Typed 225 × 5 is ignored by records, estimates and goals (250 × 6 "New record" for a 315 squatter) | 30.15, 30.52 | Typed bests are "Before LogIt" entries: they seed the estimate, goals' "Now", and records compare against them (shown with a "before LogIt" tag) |
| D | **Body weight's home.** Three testers dug through Nutrition for it; goal weight is under Advanced after sex/birth/height | 30.19, 30.51, Dev | Weight on Progress (Summary) and Profile, tappable; goal weight on the weight page itself |
| E | **The effort row under the next set.** Three testers answered "0" by mistake when it slid in where their tap landed | 30.92, 30.115 | Ask inside the ticked set's own row (no layout shift), and let a tap on a set change its answer |
| F | **Powerlifters and meets.** "I compete · powerlifting" gives Upper/Lower with curls; no "I'll add my own program later"; meet dates hide under Progress › Blocks; a season hangs off a split, not a program; no "I missed weeks" | 30.12, 30.14, 30.16, 30.87, 30.102, 30.124 (Ciara) | A powerlifting starter (SBD days) and "I have my own program" in onboarding; "Training for a meet" on Goals/Plan making a season to that date; a season can follow a program; "Shift by N weeks" after a gap; "Total" goal can mean S+B+D |
| G | **Rest panel and Add to workout.** The rest takes Add's place, and at zero Add jumps under the thumb | 30.55, 30.66 | Keep a small Add beside the rest panel; no swap at zero (the panel fades, Add was already there) |
| H | **Friends' workouts.** Following Ciara showed nothing to cheer; no share for a finished workout except the story sheet | 30.89, 30.125 | Un-park "friends' workouts" (round 23 parked it): workouts appear to followers per privacy; Share on the session page |
| I | **Large text.** Names cut off ("Bench Pre…", "Overhea…") | 30.68 | Names wrap to two lines on workout cards and Home |
| J | **Coach web power tools.** No planned-vs-done session view; Fixed progression edits one week; a day can't be on two weekdays; superset box has no weights; deload cells show 3 ×; drop sets hard to find | 30.30, 30.31, 30.34, 30.35, 30.137, 30.138 (Pat) | Session view "planned / done" (click the row); "Same for the rest of the weeks"; days on several weekdays sharing one progression; weights in the superset box; deload cells show the halved count |
| K | **Wording batch** | 30.16, 30.17, 30.67, 30.119, 30.142 | "What Pro adds" on Account; the account card leads with "Back up your workouts"; "about 30 kg max" → "Strength estimate about 30 kg"; the free-account prompt doesn't say "lose"; check-in scales get end labels |
| L | **Smaller product calls** | 30.18, 30.54, 30.57, 30.65, 30.91 (volume), 30.118, 30.133, 30.141 | Block prefix keeps "Week one"; Sled Push as weight + distance; no "Finish setting it up" mid-workout; a small offline dot in the workout; volume without warm-ups everywhere; rest notification names the next set; food as an optional bottom-bar tab; done ticks on the phone's program page |
| 30.143 | Pat | Reading Sam's check-in and his message, replying from the check-in (7) | – | works |
| 30.144 | Pat | "Sam's next workout" left out the plank (a hold becomes a mobility block in the workout) | Holds and drills listed too | fixed |
| 30.145 | Pat | Repeating week 1 after Christmas: no "repeat a week" or "push back a week"; he found it by changing the start date, which also hid Monday's done marks and brought week 1's 6 kg back (his 5 kg edit was on weeks 2–6) with no word | Same as call A (and F: "shift by N weeks") | for Martin |
| 30.146 | Pat | Check-in header "Week of 21 Dec" vs side panel "20 Dec – 27 Dec"; Overview "check-ins this week 0" under the card showing yesterday's; "Sam is 2 weeks into" in week 2 | – | small |

### Wave 6 (re-tests with fresh testers, Pat's check-in review)

| # | Who | Finding | Fix | Status |
|---|---|---|---|---|
| 30.147 | Kev (fresh) | Back right after the workout opened went Home with the workout kept (30.1 holds), but Home's tour started over the running workout | A tour that starts by itself waits until no workout is running | fixed |
| 30.148 | Kev, Dev | In a superset, after a bench set the rest bar said "Rest, then Bench Press" when the row was next | The alternation logic looks right; the state that produced it isn't known | to reproduce |
| 30.149 | Kev, Dev | Next time "same weight" next to a lighter last set (22.5 after 25); a 5 kg lateral raise's last set halved to 2.5 | – | to look at |
| 30.150 | Orla (Android) | Back from the workout went Home with the bar to return; Back on a ⋯ menu closed only the menu; no tour came back after reopening the app | Confirms 30.60 and 30.112 on Android | works |
| 30.151 | Orla | Opened Saturday to "Workout in progress · 71:51:10", an empty workout from Wednesday; she had to find Discard before starting | Harness: I started that empty workout through DevTools while checking 30.112. Still worth a call: an empty workout left for hours could close itself | for Martin |
| 30.152 | Orla | The number keypad covered the set row; a tap meant for reps added "10" to the weight: "4010" with no warning she saw | (the 3× typo toast may have been under the keypad) | to look at |
| 30.153 | Rory (fresh) | Replace from week: worked on the right day (30.84 holds); the dialog started on the last week; the new lift took the old one's 80 kg though the dialog says it starts from the client's estimate | Starts on the middle week (floor); a replacing lift's sets carry no weight (test) | fixed |
| 30.154 | Rory | No way to open or preview his own invite link as a client sees it; the link written two ways (checklist /c/CODE vs Invite links @name?l=CODE); Guide "0 of 22" next to the checklist's "2 of 4"; a duplicated day is set to the same weekday | – | for Martin / small |
| 30.155 | Kev | Onboarding fix reworked after the e2e suite: going home only when Back lands on onboarding (an invite or a group link still opens the welcome screen to sign in), and Start never replaces a workout in progress | – | fixed |
| 30.156 | Tyler (fresh, lb) | Everything in lb (only protein in g/kg); bench 205 and OHP 120 from his bests (cautious, fine) | Confirms 30.6 | works |
| 30.157 | Tyler | "Save and share" → the post sheet → its privacy "Change": the workout was left unsaved and running ("Push · 3:52 Resume") | "Save and share" saves when the sheet closes too, not only when a post goes up | fixed |
| 30.158 | Tyler | Incline dumbbells 35 lb from a 275 × 3 bench (20 lb before 30.4) | Near movements use the same caution as the same movement (0.85): about 42 lb, the first set checks it | fixed |
| 30.159 | Tyler | Body weight goal still needs sex, birth date and height first, target under Advanced; "Save goal" then shows a reset "New goal" screen; Pull/Legs days differ between Home and the split; "Deload when I need it" shows "block · week 1 of 6" | Calls D, A and 30.18 | for Martin |

### Round 30 — calls A–L built (2026-12-17, test/round-30)

Martin approved every call and the mock-ups (16 Dec), keeping the effort question as reps left (3+ / 2 / 1 / 0). Eight builders worked in parallel on branches r30/a, b, cd, eg, f, h, j, kl, merged into test/round-30. After the merge: core and phone unit tests, both type checks and the full API suite (465) pass; both DbContexts have no pending model changes. Builders' notes follow.

#### Call A — What's today and what's next (branch r30/a)

##### Core (packages/core)
- `SplitDay.weekMoves?: { week: <Monday iso>; to: weekday | null }[]` — one week's move (`to` a weekday) or skip
  (`to` null). Rides on the split, so it syncs like the rest of the split (split dataJson blob; sqlite keeps it in
  the day's schedule_json). No new store, no API change.
- `weekPlan.ts`: `weekdayInWeek(day, monday)`; `planWeek` applies that week's moves/skips, lists `skipped`, and lays
  the week out in weekday order (fixes a split whose days aren't listed in weekday order: Monday's workout was laid
  on Saturday — likely 30.159 "Pull/Legs differ between Home and the split"); `planNextWeek` (next week carries on
  from this week's last workout only once this week is over, decision 1; nothing in it is "today").
- `splitSchedule.ts`: `moveDayInWeek(split, dayId, monday, to)`; `setDayWeekday(..., fromNextWeekOf)` (A3: this
  week keeps the old weekday via a move; a day new to the week is skipped this week); `daysOnDate` uses
  `planNextWeek` and that week's moves, so Home's card, strip and the split agree; `duplicateDay` gives the copy the
  next free weekday (30.154).
- `programToday.ts`: `weekStartMs` on ProgramToday; `programDayDate(fromMs, day, now)` → its date on its weekday and
  whether that's gone by (program "Missed · was Wed", and "Next · <date>" always).
- Tests: `weekMoves.test.ts` (missed day, skip, skip is one week only, move within the week + card follows, moved day
  not "missed", move dropped when back on its weekday / old weeks pruned, out-of-order days, change from next week,
  day new to the week from next week, change this week, next week both ways, a move next week on the card's next
  date, duplicate takes a free weekday); `programToday.test.ts` (missed program day, day ahead, start date in the
  future → nothing on Home until then, week 1 day 1 on the day). Core suite green.

##### Phone
- A1 Home (`TodayWidget.svelte`): week strip shows day letters; "Next week" button + sideways swipe
  (`data-no-tab-swipe`) to next week, "This week" back with the date range; a missed workout the plan moved to
  today gets the "Missed · Day C was Friday" box with Do it today / Skip it (Skip = skip this week, Undo toast); the
  strip marks the missed day amber on its own date and today's card shows the day as if skipped until they choose
  (board: Rest day + Next/Then). "Next"/"Then" rows with dates; "Usually Monday. The days keep their order." when a
  workout isn't on its own weekday (carry-on, first week) — 30.13/30.44/30.159 "say it".
  Program card: "Missed · Day B was Wednesday. It's still next" and "Next · <date>" always (30.140, 30.116).
- A2 (`WeekDaySheet.svelte`): "Move to another day" (free days still ahead that week) and "Skip this day" (the week
  keeps its shape), this week or next only; a skipped day's sheet says so with "Put it back"; next week's sheet says
  "next week" and "Weights are a guess until the workouts before it are done". "Start it now instead" = the
  existing "Do it today instead".
- A3 (`routes/splits/[id]`): picking a new weekday for a day of the active split asks "When should Day C on Saturday
  start?" This week / Next week with a preview of the coming days ("New" tag), only when the two differ. The weekday
  overview shows this week as Home has it, with a line naming days not on their own weekday (30.159).
- A4 (`lib/features/plans/StartPlanSheet.svelte`): First day Today / next Monday / Pick a date (DateField), "Your
  days", "Week 1 runs …", "Until then Home keeps your current split"; used by own plans (programs/own/[id]), a
  coach's program on Home and programs/[id]. `startAssignedProgram(id, startMs)`.
- Onboarding (30.13): "Usually Monday. Your first workout is the first day, whenever you start…" under First up.

##### Web
- `StartPlanDialog.svelte` on plan/plans (own plans: was "Start today") and plan/programs (a coach's program).

##### Changed from the boards / not built
- A1's missed box sits inside the Today card (between strip and today), not a third card: the app's Today is one card.
- A3 board draws a "Training days" chip row that adds a new Day D; the split screen has a weekday picker per day, so
  the This week / Next week sheet opens from that picker instead.
- A4 "Your days" is shown as text (Mon, Wed, Fri), not toggle chips: a coach's program's days are the coach's, and
  own plans set weekdays per day in the plan.
- Program days get "Missed · was Wed" and dates, but no Skip/Move (a program's state is the coach's copy; no
  per-week override store there yet).
- Not built: making onboarding's day row editable (30.13 first half); an own plan with a future start isn't named
  on Home until it starts (the plan page says "Starts Mon 21 Dec").
- Known limit: moving a day in a week that "carries on" (a workout last Sunday rotated the week) can land oddly,
  because carry-on re-deals the weekdays by position.
- Two workouts on one weekday still show as one per day in the strip (planWeek has one slot per date; pre-existing).

##### Bug found on the way
- `WeekDaySheet`: `changes` was a `$derived` that called `changesFor`, which writes the dayChanges store
  (Svelte state_unsafe_mutation): tapping a strip day whose changes weren't loaded yet (next week's, and any day the
  card hadn't shown) threw and the sheet never opened. Now loaded in an `$effect`.

#### Round 30 call B (branch r30/b): notes for docs/bug-hunt-findings.md

Commits: 2a1a2519 feat(api) (API + migrations + tests), 8202a25d feat(coaching) (web, phone, core). See later commits for fixes.

##### API (services/api)
- CoachInviteLink: JoinStraightAway, ProgramId (a coach template ProgramId), ProgramStart ("join"|"monday"|"date"), ProgramStartsOn. Migration InviteLinkProgram (SQLite + Postgres).
- POST/PUT /coach/links take joinStraightAway, programId, programStart, programStartsOn. On PUT, null = unchanged (older apps), programId "" = take it off. Program must be the coach's own library template; "date" needs a date not in the past.
- GET /coach/links/code/{code}: joinStraightAway (only for a free link) + program {name, weeks, start, startsOn}.
- POST /coach/links/code/{code}/request on a join-straight-away free active link (relationship none/requested/invited, coach not full): Active at once (JoinAsync): no request/offer left, "joined" message to the coach + CoachJoined notification, the coach's Start auto message, other coaches end (SwitchCoachesAsync), forms start (CoachForms.StartAsync), program copy (CoachForms.StartLinkProgramAsync). Body takes timeZone (IANA) so week 1 is local midnight; fallback = push settings zone, else UTC.
- Payment stays first: paid link still 402; a client with an open paid offer gets 402 instead of joining free. Full coach: falls back to the normal request/waiting list.
- The link's program is also assigned when coaching starts any other way through the link: coach accepts the request, an offer is taken, a paid checkout is fulfilled (not again on re-paying after a pause), coach invites someone who asked.
- Bug fixed on the way: inviting someone who'd asked left RequestStage "asked" on an active relationship; now cleared.
- Tests: InviteLinkJoinTests (8: join + program + date in Dublin time + no request left; approve-later path assigns on accept; paid link 402; open paid offer 402; edit keeps/clears; start-day theory incl. Auckland/Monday), CoachPaymentTests.Paying_through_a_link_with_a_program_gives_them_the_program_once.

##### Web (B1, 30.33, 30.154)
- Clients: "Invite someone you know" -> "Invite a client" opening InviteLinkDialog (Program / They start / Join straight away / link + Copy link + QR, "See it as they do", "Invite by username instead" -> the old dialog). The link is created on first Copy/QR/preview; the same choices reuse the same link (no package, no limit, no end).
- LinkProgramFields.svelte shared with New link / Edit link. "Pay and start straight away" switch merged into "Join straight away": with a package it pays first.
- One link form everywhere: core linkUrl() = `${webOrigin}/c/CODE` (used by Invite links, checklist, phone InviteSheet). Old @name?l=CODE links still work on the website.
- /c/[code]: join panel "Join Pat" with program line + sharing + "This ends coaching with X"; signed-out join links get the sign-up form ("Make a free LogIt account to join Pat"); ?preview=1 on your own link renders the visitor view with a banner and sends nothing; own-link view has "See it as they do". Invite links rows: "See it as they do", "Joins straight away" badge, program in the line. QR text "Scan to be coached by Pat".

##### Phone (B2, B3, 30.41, 30.42, 30.94)
- onboarding/coach (deep links /c/CODE land here): join links say "You're Pat's client as soon as you join: no questions, no waiting. Strength base · 8 weeks, week 1 starts Mon 21 Dec." button "Join Pat" -> /my-coach?joined=1.
- Home CoachStatusCard: B2 "You're coached by Pat" while the coach's program hasn't started (or no program yet, first 14 days); B3 "Waiting for Pat" while a request is out (asked or waiting list; open offers keep OfferCard), Message + Cancel request (confirm).
- My coach: "Your program" row shows the program waiting to start (Week 1 starts …) or "Waiting for Pat to send your program".
- core: linkProgramStartMs() (+ test), mirrors the server's rule for display.

##### Changed from the board / not built
- B1 URL shows getlogit.app/c/pat/strength-base; links are codes (app.getlogit.app/c/K7M2-Q9XH). No slugs.
- B2 second card (Today "Free day … First workout Day 1 Mon 21 Dec") not touched: TodayWidget already says when a coach's program starts, and call A owns Today.
- "The Monday after" on a Monday = that day.
- Phone coach LinkSheet (coach side on the phone) still has the old Pay and start switch; editing from it leaves program/join as they are.
- Preview of an ask link shows the questions as a signed-in visitor (no account fields), so nothing can be created by accident.
- Server-made program copies don't get the coach's how-tos until the coach next changes a how-to (shortcut comment in CoachForms).
- "since 16 Dec (server time)" part of 30.94 not looked at.

##### Later fix (47d0085e)
- Program picker full width; a Join straight away link counts "N joined" on Invite links, not "asked".

##### Tests run
- API full suite: 458 tests. The first run under heavy load (load average ~160-240) had 61 failures, all HttpClient timeouts or inotify limits; those 61 then passed on a rerun (61/61). New tests: InviteLinkJoinTests 8/8, plus the CoachPaymentTests link-program test.
- core vitest: coachRequest.test.ts 7/7.
- svelte-check: logit-web 0 errors, 0 warnings; logit-frontend 0 errors (19 warnings, none from these changes).
- impeccable detect: only 13px font-size advisories, the size the codebase uses everywhere.
- Screenshots in this folder: B1-web-invite-dialog(.png, -phone-width, -qr), B1-web-links, B154-web-link-preview, B154-web-own-link, B2-home-sam, B2-mycoach-sam, B2-phone-join-screen, B2-web-join-page, B3-home-aoife, B3-cancel-confirm. Taken on vite dev servers; production builds timed out under the load.

#### Round 30, calls C and D (branch r30/cd)

##### C: best lifts from onboarding count (30.15, 30.52; boards C-now, C1-records)

Built. One source of truth in core: the typed best (ExerciseProgressionSettings.startingLift, saved by
onboarding) becomes a "Before LogIt" history entry (sessionId STARTING_LIFT_SESSION_ID, `isBeforeLogIt`).

- `getExerciseHistory(…, { beforeLogIt: true })` adds it at the time it was typed (needs deps.progressionRepo).
- `getExerciseStats`: best set / heaviest / estimate count it; new fields `beforeLogIt`, `bestSetBeforeLogIt`,
  `strongestSetBeforeLogIt`, `estimateBeforeLogIt`, `strongestInLogIt`. totalSessions/lastPerformed = logged only.
- Records: `getSessionPRs` (finish screen "New record") compares against it via stats; `historyPRs(sessions, before)`,
  `blockRecords(…, before)`, `recordDates(history, before)` take the typed bests as the ones to beat. Wired into:
  phone session history + block review; web Sessions, Overview records, social share picks, block review;
  Progress story's record line ("Heaviest 142.5 kg · before LogIt") phone + web; muscle-group insights.
- Estimate: counts it like a session, so it holds until 4 logged sessions / 6 weeks pass (the existing estimate
  window), then logged sets take over. Matches the board's "Your sets here will take over as you log them".
- Goals: `liftGoalSeries` takes it as a point and holds it for the next three sessions within six weeks (same
  window), so "Now" is ~365 after a lighter first session (board). A typed best that already meets the goal
  marks it reached. Phone goalProgress + GoalEditor's "You're at…" hint, web goalsData.
- Web: `createRemoteProgressionRepo(clientId)` now reads your own exercise settings (sync pull); a coach viewing a
  client gets none (not shared). `loadStartingLifts()` in web deps.
- Exercise page (phone ExerciseView, web exercises/[id]): Best set / Heaviest with a "Before LogIt" badge, "Best
  set in LogIt 250 × 6 · Tue", strength estimate, and the footnote "You told us 315 × 5 when you joined."

Changed from the board:
- Footnote said "Change it in Profile, Best lifts" — no such screen exists. Instead a "Change" button opens a sheet
  in place (weight × reps, Save, Remove it) writing the same settings row onboarding writes (so the planner
  follows). Web shows the footnote without a button ("change it in the app, on this exercise").
- Kept the exercise page's existing dl layout (Best set / Heaviest / Best set in LogIt / Strength estimate / Done)
  rather than the board's separate cards; the board's Goal card isn't on the exercise page today (left out).
- The planner itself is unchanged: after the first logged session it still plans from logged sets only (the typed
  lift stands in only until then). The shown estimate now holds the typed best for the window; the Adaptive plan
  doesn't. Worth a follow-up call if Martin wants the plan to hold it too.
- Not touched: the public profile "Personal records" widget (getPersonalRecords, heaviest logged set) — typed bests
  are self-reported, so not shown publicly.

Tests: getExerciseStats.test (4 new), getSessionPRs.test (1), sessionHistory.test historyPRs (1),
goals.test liftGoalSeries (1), getExerciseProgressStory.test recordDates (1). Core suite green.

##### D: body weight's home (30.19, 30.51, 30.159; boards D-now, D1-summary, D2-weight)

Built.
- Core `nutrition/goalWeight.ts`: `withGoalWeight(goal, targetKg, { currentKg, byIso, todayIso })` (direction from
  today's weight, pace from the date clamped 0.1–1 kg/wk losing, 0.5 gaining, else the pace already set, else
  0.5/0.25), `goalWeightByIso`. Making a goal needs no sex/birth/height. New `NutritionGoal.sexUnset` flag on a goal
  made this way, so the nutrition goal page shows sex unpicked (phone keeps Save disabled until picked, as for a new
  goal; web shows none picked). Tests: goalWeight.test (5).
- Phone `GoalWeightSheet` (goal weight + optional "By" date, pace line, Save / Remove) used by: weight page (D2
  "Goal weight" section with Change, "85 kg by 1 Mar · 3.4 kg to go", progress bar, "About 0.3 kg a week to get
  there; you're losing 0.15. Nutrition targets follow this goal."), New goal › Bodyweight (sheet in place, then
  `/progress/goals/bodyweight` with replaceState — fixes 30.159's reset "New goal" screen), and the bodyweight
  goal page ("Change goal" opens the sheet; it used to go to the nutrition goal form).
- Phone `WeightTile` (Body weight, trend, sparkline, "−1.2 lb this month · goal 187 lb"; "Add your weight" when
  empty) at the top of Progress › Summary and on Profile (own profile only, signed in or not; never public).
- Web weight page: Goal weight card (goal, By date, Save/Remove, pace line), goal line on the chart.

Changed from the board:
- D1 shows the tile full width above the Week/Month/Block switch (the app's Summary has no "Workouts" tile next to
  it, and the existing Body card stays for measurements/photos). "this month" = calendar month.
- D2: the page keeps its Dec layout (weigh-in at the top, "Trend" rather than "This week's average"); the goal card
  sits under the trend. The nutrition goal page still has Target weight under Advanced (same field).
- Web Progress has no Summary tab, so no web tile.

##### Commits (r30/cd)
- b51f91b4 feat(records): best lifts typed at setup count as "Before LogIt" (call C)
- 1fee50a4 feat(weight): body weight on Progress and Profile, goal weight on the weight page (call D)

##### Checks
- core vitest: full suite green except units.guard, which timed out once under load and passes alone.
- svelte-check: phone 0 errors, web 0 errors.
- Phone e2e weight.spec + nutrition-smoke.spec against my build on :4303: 21 passed (nutrition-smoke's
  `heading "Weight"` made exact: "Goal weight" is a heading now).
- Screenshots (412×915, lb, no account): shots/ in this folder — c-finish (no record for the lighter bench),
  c1-bench, c1-squat-untouched, c1-change-sheet, d1-summary-empty, d1-summary, d1-profile, d2-weight-no-goal,
  d2-goal-sheet, d2-weight-goal, d-newgoal-sheet, d-goal-page (New goal > Bodyweight lands here), d-nutrition-goal
  (sex unpicked after a goal weight made the goal). Web pages type-checked only, not screenshotted.

#### Round 30 build: calls E and G + extras (branch r30/eg)

##### E — effort question inside the ticked set (30.92, 30.115; board E1) — commit 392834fc
- `EffortPrompt.svelte`: "Reps left?" + the house segmented control (3+ 2 1 0, answers unchanged), picked answer
  shown (aria-pressed). Group's accessible name still contains "how many more could you have done" (journeys use it).
  The 400 ms mis-tap guard is kept.
- Opens under the ticked set's row (`setExtras`, now wrapped in `[data-set-extras]`). New `holdInPlace.ts`: on
  every tick the page scrolls by however much that set's question opens (and the previous one folds), so the
  NEXT set's tick stays exactly where it was (measured: 175 px before / during / after). Limit: at the very top
  of the page with something above folding (the first-time card) there's nothing to scroll, rows can still move.
- Stays (answered or not) until the next tick anywhere in the workout (new `lastTick` store in `stage.ts`;
  superset/circuit rows tick through the same StrengthBlock path, so they share it). The old "goes when the
  rest ends" timer is gone.
- Folds into a "2 left" tag (tagClass neutral = board's tag-plain) in the tick column, as the board draws it.
  Tapping the tag, or the set number, reopens it with the answer picked; the tick shows again there (un-tick
  is tag → tick). Unanswered sets keep their tick; the old 9 px "2 left" under the set number stays for sets
  that can't be rated here (warm-ups, drops, lighter sets, the session editor).
- Changed from the board: an exercise that folds when done ("Fold exercises you're not on", default on) still
  closes the question when its last set is answered (it was waiting for it; nothing below in it to tap).
- Re-answering doesn't step the first-time plan up twice (steps only when the answer newly says 3+).
  Going from 3+ back to 2 doesn't undo the step: "Keep the plan" on the re-plan line does that.
- Tests: new e2e in `tests/effort-question-setting.spec.ts` (next tick doesn't move, answer shown, tag,
  reopen + change); updated `tests/progression.spec.ts` (question stays when exercises don't fold).
  Ran: effort-question-setting, live-replan, progression "bodyweight loads" against a local build: pass.

##### G — Add stays beside the rest (30.55, 30.66; board G1) — commit 7e50cfcb
- `WorkoutDock.svelte`: once a rest runs, the rest panel (Next: <exercise>, set N / clock / −15 +15) sits
  beside a small Add (same button, same test id, aria-label "Add to workout"); no rest → the full-width Add.
  At 0:00 it reads "Rest done" (−15/+15 disabled, bar full) and stays until the next tick (`lastTick`).
  A rest that was cleared before its end (by a tick) just goes.
- Changed from the board: the exercise isn't shortened ("Incline") — no short-name helper exists, so the full
  name truncates and ", set N" never does. Music button kept at the end of the row when music is available.
- Skip is gone (the board has no Skip; ticking the next set ends a rest, −15 to zero does too).
  `tests/session-flow.spec.ts` now uses the timer role and an `endRest` helper (−15 until "Rest done").
- New e2e: Add doesn't move when the rest hits zero; Rest done until the next tick.

##### Extras (30.148 in 7e50cfcb; 30.149 = e84231ef; 30.152 = e4487d76)
- 30.148 (superset "Rest, then Bench Press" with Row next): reproduced by reading the code. With a 0 rest
  between members, ticking Bench during Row's round rest left Row's rest running, and its next-set line
  (computed from Row's set) said Bench. Fix: any tick ends other running rests (StrengthBlock). New e2e.
- 30.149: (a) the 5 kg → 2.5 halving was ALSO in the live re-plan (`replanAfterSet` in core workout.ts: a set
  more than 2 reps short with weight that rounds back stepped down one load step = half a small dumbbell).
  Same rule as 298339ac's planner fix: a step down that's more than a fifth lighter keeps the weight with
  fewer reps. Unit test added; one old test (10 → 7.5 after a second short set) now expects 10 kg, fewer reps.
  298339ac covered only the next-time planner. (b) Next time "same weight" beside "25, 25, 22.5": the recap now
  compares the plan's heaviest set and says "same weight" only when every planned set is at it.
- 30.152 (keypad covered the set row → "4010"): Android uses adjustNothing, so the webview never shrinks for the
  keypad. The workout now pads its bottom by the keypad height while it's up and scrolls the focused box above
  it. The typo toast is top-center, so not hidden under the keypad; it shows on change (blur). Not testable on
  desktop Chromium (no keypad); needs a phone check.

##### Tests run
- packages/core `npx vitest run src/domain/`: 964 passed.
- logit-frontend `npx vitest run`: 265 passed. `npx svelte-check`: 0 errors.
- Playwright against a local build (VITE_API_URL=127.0.0.1:5304, preview :4304, scratch config pw.config.ts):
  effort-question-setting (all), live-replan (all), progression "bodyweight loads", session-flow rest/superset/
  circuit/round/Add tests: all pass. "circuit countdown" timed out at 30 s under load ~260 and passed alone
  with a 120 s timeout (42 s); it doesn't touch the changed code.
- Screenshots (412×915, light + dark): effort-*.png, rest-*.png, hold-1.png in this folder.

#### Call F: powerlifters and meets (branch r30/f)

##### F1 onboarding (30.12)
- "I compete": the days step becomes "How do you want to train?": Powerlifting (Suggested) / Upper / Lower / My own
  program, weekday chips (Mon..Sun, default Mon Wed Fri), "Got a meet coming up? Add the date" (DateField, min 3 weeks).
- Powerlifting = new core starter `powerlifting` (packages/core/src/domain/starterPlan.ts, next to the other starters):
  3 days Squat & bench / Deadlift & bench / Squat & deadlift (each lift 2x); 4 days SB / Deadlift & press / Bench & squat
  / Deadlift & bench; 5+ add Upper days; 2 = first two. Accessories: row, face pull, pulldown, triceps, OHP, leg press,
  plank. No curls anywhere. Competition lifts always 3-6 reps whatever the goal.
- Plans (any kind) now land on the picked weekdays, one plan day per day (3 days of Upper / Lower = Upper A, Lower A, Upper B).
- My own program: an empty own plan ("My program", a day per picked weekday, weekday schedule, 4 weeks) and onboarding
  ends on its editor (/programs/own/[id]) to type in or import. Never the empty split (old "Build my own" stays for non-competitors).
- A meet date makes a season to it (on the new split, or the new program) and skips "Train in blocks?".
- Files: routes/onboarding/+page.svelte, lib/features/plans/ownPlans.ts (newOwnPlan takes weekdays).

##### F2 training for a meet (30.14, 30.16, 30.87, 30.124)
- MeetSheet (lib/features/blocks/MeetSheet.svelte): meet day + weeks away, Total (squat/bench/deadlift, optional) with
  "now about X" from the estimates, "Your season follows ...: N weeks build, ..., a light meet week", Set the meet ->
  season page. If a season is already on, it offers to open it instead.
- Reached from: Goals › New goal (row above the editor), the Splits page (shown to people who said "I compete", or the
  running season's link for anyone with one), Progress › Blocks (next to Plan a season, which no longer needs a split).
- A season now follows the program running (own or coach's, via coachedToday), else the active split, else nothing
  (whatever's logged). Program seasons: the program's weeks run as written; the season sets the dates (said in the sheet
  and on the season page). Block pages count that program's workouts (blockReview, was 0: 30.102).
- Season page says what it follows (30.124) and shows the Total goal.
- Goal editor "Total" chip renamed "Count" (it's a running count of workouts/kg; Total now means S+B+D on the meet).
- Season aim `{ kind: "meet", total? }` (JSON blob in the synced block; no API change). Season name "Meet on 14 Mar".

##### F3 shift the season (30.102, 30.145 shift part)
- core shiftSeason(v, by, "keep" | "move"): back N weeks so the missed week starts this Monday. Keep: weeks come off
  the part you're back in, then later Build/Strength, Peak last (never under 2), meet week stays. Move: everything from
  there on moves later, the meet date too. Parts before stay; the weeks off sit as a gap, and seasonView counts weeks
  from the parts so they don't count. refitSeason leaves done/running parts in place (so web drag after a shift doesn't
  collapse the gap).
- Phone: Welcome back card on the season page (weeks off tag, "carried on without you: week 7 of 12", Shift my season /
  Carry on from week 7) after 10+ days without a workout; ShiftSeasonSheet (stepper, Keep / Move cards with what each
  does, Shift by N weeks); also in the season page's menu.
- Web season page: "Shift the season…" dialog with the same two choices (undo works), and the meet's total.

##### Changed from the board
- F3's card is on the season page, not Home: the brief says not to touch the Home today card (call A owns it). Home's
  season line already links to the season page. Once A lands, the card can move to Home (BlockHome) as drawn.
- F2 on Goals is a row above the goal editor rather than a list of goal kinds (the editor uses kind chips).
- BlockHome's season line for a meet reads the date ("Sat 13 Mar in 12 weeks"), not "Meet in…" (BlockHome is in the today card).

##### Also fixed
- DateField with no value anchored to 1995 even with a min date in the future: now starts from the min date.
- Season error copy no longer says a split is needed.

##### Commits (r30/f)
- 4f601587 feat(core): powerlifting starter, meet seasons on a program, shift a season after weeks off
- ac34bf80 fix(core): powerlifting starter keeps rows and presses as accessories
- 332ecab2 feat(phone): powerlifting onboarding, training for a meet, shift the season
- 882e709a feat(web): shift a season and show the meet total on the season page

##### Tests
- packages/core: season.test.ts (+7: season on a program / none, total + big-three names + planner input, shift keep
  (board case: week 7 of 12 -> week 5, Build 8 -> 6, meet date kept), shift move, back into a done part, no room /
  past the start, refit after a shift keeps the gap; passes in Europe/Dublin, UTC, New York), starterPlan.test.ts (+2),
  blockReview.test.ts (+1 program workouts). Full core suite: 1555 pass; 2 unrelated tests flaked under load
  (savedReplies, sameEveryTime) and pass on their own.
- svelte-check: phone 0 errors, web 0 errors. impeccable detect: only 13px font-size advisories (the app's usual size).
- Not run: tests/onboarding.spec.ts (its webServer rebuilds build/ against production; my change only branches for
  "I compete", which no spec seeds).

##### Screenshots (shots/)
f1-how-to-train, f1-days-and-meet, f1-plan, f1-train-your-way (step 10 skipped with a meet), f1-own-program(-after),
f2-splits-season-link, f2-new-goal, f2-meet-sheet, f2-season-page-onboarding, f2-season-page-total, f3-welcome-back,
f3-shift-keep, f3-shift-move, f3-after-shift, web-season, web-shift, web-after-shift.

##### Left / for later
- Web has no "Training for a meet" create flow (it had no season creation before either); web season page gains Shift + total.
- Web /plan page only links seasons on the open split; a program season is reached from its URL / the phone.
- My own program: lands on the editor (type it in); import isn't wired from there.
- BlockHome (Home today card) duplicates the big-three name matching for openers; could use core bigThreeNames once A lands.

#### Call H — friends' workouts and sharing a workout (30.89, 30.125)

##### H1 (30.125): a friend's workouts
Built:
- API: `User.ShowWorkouts` (Followers = default, Everyone, OnlyMe; Strava's activity privacy) always inside the
  account's privacy (`Privacy.CanSeeWorkoutsAsync`): Followers / any private account → accepted followers only;
  Everyone on a public account → anyone signed in; Only me → nobody; never across a block; sample clients never.
- `GET /users/{username}/workouts?before=` (summary only: name or plan day, end time, duration, per lift working
  sets + heaviest set; never notes/effort/places; unfinished sessions left out), `POST /workouts/{id}/cheer`
  (one per person per workout, respects "Cheers and replies", new `WorkoutCheers` table, new
  `NotificationType.WorkoutCheer` "cheered your workout", bundled with likes in push). Cheer count only to the owner.
- `ProfileDto.CanSeeWorkouts`; feed `GET /posts/feed` returns `workouts` from the same stretch of time (people you
  follow who haven't chosen Only me), slotted in by time like forum cards.
- Settings: `showWorkouts` in social settings. Migration `FriendsWorkouts` (SQLite + Postgres).
- Phone: profile gets a **Workouts** tab (Posts | Workouts | Forum | Training) when allowed; cards with Cheer /
  Comment (board H1); your own shows cheer counts and a "Who sees your workouts" button. Feed shows
  "Workout · Ciara finished a workout · 2h" items. Settings › Privacy › "Workouts, story and training now" gets
  "Who sees your workouts" (RadioGroup). Inbox: "cheered your workout".
- Web: same Workouts tab on /social/[username], same feed items, "Who sees your workouts" in the Privacy card,
  notification text. Shared card `packages/ui/src/FriendWorkout.svelte` used by both.

Changed from the board:
- Board tabs "Workouts | Records": kept the existing tabs and added Workouts beside them (Records stay in Training).
- "New record" tag on a workout card not built: the server doesn't know records (they're worked out on the phone).
- Comment = a message to the owner with the workout card above it (Instagram's reply to a story), not public
  comments under the workout: comments only exist on posts, and this reuses messages (requests, blocks, DM controls).
- Default "Followers": existing accounts' workouts now show to their (accepted, if private) followers. Martin can flip
  the default to Only me by changing the enum's 0 value if he wants opt-in.
- Workouts come from the server backup, so they show only for accounts whose phone backs up (Pro, or Free's one phone).

##### H2 (30.89): Share on the session page
- The header Share button (now shown signed out too) opens one sheet "Share this workout": Post to friends (your
  feed) → the existing post sheet; Add to your story (24 hours) → the existing story sheet with this workout's
  records and the whole workout; Send in a message → new `SendCardSheet` (people you chat with or follow, Send →
  the workout card); Share to other apps → native share / navigator.share / copy.
- Group invite's people list extracted into `PeoplePicker.svelte`, used by both.
- Changed: "Share card to other apps · image" shares text (title, lifts, records): the app has no image renderer
  for cards; adding one is a separate job. The Finish screen's own flow was left as it is.

##### Tests
- API: FriendsWorkoutsTests (7): follower summary + no note + feed, default followers-only/unfollowed/signed out,
  Everyone on public vs private (request, then accepted), Only me, unfollow + block, cheer once/notification/setting,
  summary edge cases.
- core: socialFeed (workouts slotted in), workoutsApi (workoutLine).
- svelte-check phone + web: 0 errors.
- Fixed on the way: push summaries counted story cheers as "coaching updates" (now cheers); the feed's empty
  state counted posts only (now counts workouts too).
- Full API suite on this overloaded machine (load 80–170, 8 cores, other builders): 411/456 then 426/456 pass;
  every failure is an HttpClient 100 s timeout (TaskCanceledException), none an assertion. Those classes re-run
  serially (every class that ever timed out, 232 tests in two batches, MaxParallelThreads=1): all pass.
- Screenshots (412×915, local API 5306, phone preview 4306): h1-profile-workouts.png, h1-comment-sheet.png,
  h1-after-cheer.png, h1-feed.png, h1-own-workouts.png, h-settings.png, h2-share-sheet.png, h2-send-message.png.

##### Commits (branch r30/h)
- feat(social): friends' workouts on the API, with a cheer
- feat(social): friends' workouts on profiles and in the feed; Share on a finished workout
- fix(social): the feed isn't "empty" when it only has friends' workouts

#### Call J — Coach web power tools (branch r30/j)

##### J2 plan table (30.138, 30.31, 30.34, 30.35, 30.30, 30.145)
- **Cell popover** (PlanTable.svelte, shadcn-svelte Popover added at `apps/clients/logit-web/src/lib/components/ui/popover`):
  click a lift's cell → "Squat · week 3": Sets / Reps / kg (a cell with %, RPE, drops or sets that differ gets its
  text instead, with "Reads as …"), "Just week 3 | Weeks 3–8", a line saying what "Weeks 3–8" does on this row
  (Linear: "keeps the +2.5 kg a week from here on"; Fixed: "uses these numbers every week from here on"; and
  "It replaces what's typed in the weeks after" when it will), Save and Per set…. Enter on a focused cell still
  types inline (Tab to the next week) for keyboard use; right-click menu unchanged.
  - Changed from the board: default is **Just week N** (the board showed Weeks 3–8 on). Defaulting to "from here
    on" would silently overwrite later typed weeks; one tap switches.
  - Core: `typeCell(…, unit, to)` / `setCellSets(…, to)` keep numbers for weeks N..to. Linear's step now counts from
    the first week of its own numbers (`programPlan.planExercise`), so 110 typed in week 3 plans 110, 112.5, … —
    before, typed later-week weights got k steps added on top (week 3 typed 110 planned 115). This also changes the
    phone (same core), which is the point: what the coach sees is what the client gets.
- **Typed view shows what runs** (`planTable.runSets`): deload/other week types show their set count ("2 × 5", not
  "3 × 5") and a Linear row shows its stepped weight each week (100, 102.5, 105 …) like the board.
- **Week header ⋯** (right-click / ⋯ / "." and ⌘K "Week 3: …"): Repeat this week (`programBuilder.repeatWeek`:
  copy becomes week N+1, later weeks, typed weeks, exercise week ranges, cardio/drill weekly cells, phases and week
  types move back one; the copy is marked `ProgramWeek.again` so the progression holds for it: Linear plans the same
  weight again, then carries on. Not a week type on purpose: a pausing type reads as a deload and its workouts would
  drop out of progression history. Header shows a "Repeat" tag. Old phone builds ignore `again` and would plan one
  step heavier for that week), Copy to week… (`copyWeekTo`, small dialog with the house Select; numbers only, week type
  stays), Make it a light week / Make it a normal week (existing `setWeekType` with WEEK_TYPES.deload).
  Shown only where the table can add weeks (not a block on a split) and not read-only.
  - ⌘K: new `commands.page` list in commands.svelte.ts, rendered by CommandLayer as "On this page"; PlanTable fills it.
- **One day on several weekdays** (30.31): `ProgramDay.sameAs`. The builder mirrors the day into it (blocks under
  their own ids `<id>_<twin-suffix>`, name, groups) on every change (`mirrorTwins` at the end of `applyTemplate`), a
  twin whose day is removed goes with it. In the table: the day's weekday select, then a select + × per extra
  weekday, a dashed "+ Day" button, and "same day, twice a week". Day ⋯ also has "Also on another weekday".
  Weekday changes re-place the day in week order (`setDayWeekday`) so the phone's "first not done" stays in order.
  - **Phone**: no phone code changed. A twin is a plain day with its own weekday and id to any app (old builds
    too): own done mark (Mon done doesn't tick Thu — tested via programToday), same numbers (one progression:
    linear is per week, adaptive per exercise name, byWeeks mirrored). Repeat week is plain weeks too.
  - PlanTable's "done" (client copy) counts workouts from the day's other weekdays.
- **Duplicated day weekday** (30.154): duplicate now takes the next free weekday (or none).
- **Superset weights** (30.34): group dialog has a kg column per exercise (`GroupDraft.members[].weight`); empty
  leaves what's there. Table rows already show weights once set. "20 min easy" on the bike not addressed.
- **Deload cells** (30.35): see runSets above.
- **Drop sets** (30.30): footer hint now reads "Type like 3x8-12, 3x5+ @75%, 5@65%, 3x10 +1 drop" (smallest change).
- **Linear tag clickable** (30.138): the progression tag under a lift's name is a button opening its progression.

##### J1 planned vs done (30.137)
- New page `routes/clients/[id]/sessions/[sessionId]`: title + date, Comment (opens Messages with a draft naming the
  workout), Edit next week (their program copy), "Week N of <program> · 52 min", table Exercise / Planned / Done /
  How it went (core `comparePlan` + new `planRowWords`: As planned, Set 4 short, 1 set not done, 5 kg lighter, Beat
  the plan, Swapped, Skipped, Added), reps left on the last set ("Last set: 1 rep left"), their note.
  - Changed from the board: the board's header said `effort "Hard"`; effort stays reps left (standing rule).
  - Workouts without a plan show what was done with "No plan".
- Training tab: a session row (and its name) opens it; the old fold-open is gone. "This week" Done rows on the
  program card open it too.
- "Back to mine" (30.137) now says "Back to Sam's page" and returns to their Training tab.

##### Small ones
- 30.146: check-in side panel dates are the 7 days ("21 Dec – 27 Dec"); Overview "Check-ins 0 · last one Sun 27 Dec"
  when none this week; Assign dialog "is in week 2 of …" (was "2 weeks into").
- 30.154: sidebar Guide badge hidden until a chapter is done (no "0 of 22" beside Get set up's "2 of 4").

##### Not done
- 30.137 rest: Starting point "about 20 kg" vs plan, Today badge after reply, Overview "1 of 1 sessions" — not looked at.
- 30.34 "20 min easy" for cardio.
- Card (days) view of the builder doesn't show the extra weekdays (table does).

##### Tests
- core: planTools.test.ts (new: from-here-on Linear/Fixed, runSets, repeat week, copy week, twins, programToday with a
  twin, free weekday), groupDraft.test.ts (weights), sessionHistory.test.ts (planRowWords), coachCards.test.ts.
- e2e specs touched: tests/cuj/j8-coach.spec.ts (Enter to type inline), tests/cuj/j11-program-builder.spec.ts (popover).

##### Checked in the browser (API :5307, web preview :4407, sample client Conor)
- Screens: j1-session.png, j1-session-phone.png, j2-twin.png (Mon + Tue tags, Linear steps in typed view, deload
  "2 × 8"), j2-popover.png, j2-week-menu.png, j2-cmdk.png, j2-after-repeat.png, training.png (in this folder).
- verify.mjs: popover is role=dialog named "Bench Press, week 3"; kg 90 + "Weeks 3–6" → 90, 92.5, 95, deload 2 × 95;
  Repeat week 2 → 7 weeks, week 3 = 75 like week 2 (tag "Repeat"), week 4 = the typed 90.
- Session row and the program card's "Done · 12 of 12 sets" both open the planned-vs-done page.
- Not run: e2e cuj specs j8/j11 (edited; need the CI-mode build and self-hosted API, ~15 min builds under the load
  today). j11 now uses the popover (dialog "Squat, week 1", Reps, Save); j8 presses Enter on the cell to type inline.

#### Round 30, calls K and L (rest of them): builder notes (branch r30/kl)

Already built before this branch (commit 298339ac): backup card, "strength estimate about", wrapping names,
volume without warm-ups, rest notification names the next set, "Finish setting it up" after the sets,
no "of 6" on a when-needed block, "left this week", small dumbbells, empty workouts close after 12 h,
and the free-account prompt without "lose" ("Keep today's progress on any phone"; nothing else says "lose").

##### X1 · check-in scales get end labels (30.142)
- core `CheckinQuestion.scaleLowLabel/scaleHighLabel` + `scaleEnds()` (default "Low"/"High"); question packs
  read them (`questionPack.ts`); ready-made "Energy (1–10)" = Very low / Very high; climbing template's Finger pain
  = None / Stop climbing (was in help text). Website docs (coaching packs) mention the two fields.
- Phone form (`routes/checkins/[scheduleId]`): "1 · Very badly … 10 · Really well" under the numbers.
- Web: `QuestionField.svelte` (client form + coach preview) shows the same line; `FormEditor.svelte` has
  "1 means" / "10 means" fields for a scale question (kept when changing the answer type to scale).
- Not done: the phone's small coach form editor (clients/[id]/checkins) doesn't edit the labels (it doesn't edit
  help text either); its scales show Low/High.
- Tests: Checkin.test.ts (scaleEnds). Screenshot checkin-0-form.png.

##### X2 · What Pro adds (30.17)
- `PlanCard.svelte` (Settings › Account): "WHAT PRO ADDS" list in the upgrade page's words (phone, tablet and
  computer in sync; the web dashboard at app.getlogit.app; every lift's trend; plan your week on a big screen),
  then "Free includes Social, getting coached, and backup of one phone." (Free) or "If Pro ends, you keep
  everything you logged…" (Pro). Hidden for Studio and self-hosted.
- The free card's own text drops its "Pro adds sync…" sentence on the phone (the list says it); web unchanged.
- Changed from the board: no "Given to you by Pat while Pat coaches you": coaches can't give Pro (no such
  entitlement on the server); an admin grant still says "This plan was given to you".

##### X3 · Sled Push as weight + distance (30.54)
- Cardio activities get a third measure "weight-distance" (`CardioMeasure`, `cardioMeasureOf()` reads stored
  values safely); `CardioInterval.weightKg?` (optional, so every logged interval stays as it was; the server
  stores block data as JSON, no API change).
- Sled Push is weight-distance; added Yoke Carry (weight-distance). Farmer's Carry stays a strength lift
  (weight × reps): moving it would split its history.
- `CardioBlock.svelte`: a weighted activity (library says so, or an interval already has a weight) shows the
  lift grammar: # (drag) | Last ("80 × 20 m", last finished workout's same set) | kg | m | tick | ⋯.
  Planned numbers in blue = last done set above, else last time's same set; the tick copies them in. Time is
  optional under the set's ⋯ (Time / Remove this set).
- Own activities: "Measured by" gets "Weight, distance" (phone add dialog, new item sheet, item page, web
  library panel). Labels shortened to "Time, distance" / "Time" / "Weight, distance" to fit three segments.
- Session detail shows "90 kg × 20 m · …" for a weighted block.
- Tests: core cardioWeighted.test.ts (measure, last intervals). Screenshots sled-*.png.

##### X4 · Nutrition as an optional bar tab (30.133)
- `NavOfferCard.svelte` on Nutrition: after food logged 5 days running (today or up to yesterday), asked once:
  "You've logged food N days running", pick the tab it replaces (every bar tab but Home), Add to the bar /
  Not now. `navConfig.placeInBar()` puts Nutrition in that slot and the old tab at the top of More. Start stays
  in the middle; swipe order follows the bar (tabSwipe reads the bar).
- Settings › Appearance › "Customise navigation" renamed "Bottom bar" (page title too; its first card is now
  "On the bar"); settings search + tab-nav.spec + website docs updated.
- Changed from the board: the replaced tab goes to More, not Profile (the real bar has More; Profile doesn't
  list tabs). The board's bar (Home, Progress, Start, Social, Profile) isn't the app's (Home, Social, Start,
  Profile, More), so the choice is "every bar tab but Home" (default Social | Profile).
- Tests: navOffer.test.ts (days running). Screenshots nutrition-*.png.

##### 30.18 · block prefix keeps "Week one"
- `TodayWidget.svelte` one line: in the plan's first week and the block's week 1, the prefix says
  "<block> · Week one · …" instead of "week 1 of 6", so Week one's "only what fits" count is explained.

##### 30.65 · offline dot in the workout
- `CurrentSessionHeader.svelte`: signed in and the server unreachable → "· ● Offline" (amber dot) on the
  header's time line, title "Saved on this phone. It syncs when you're back online." The header checks the
  connection itself every 30 s (Home's polling stops when Home closes). Kept apart from the effort row/rest panel.

##### 30.141 · done ticks on the phone's program page
- core `programDaysDone(program, sessions)`: finished workouts from the program, keyed "week:dayId" by the
  program week they were started in (current time round only for repeating programs).
- `routes/programs/[id]`: "✓ Done" (green) beside a done day. Tests: CoachProgram.test.ts. Screenshot program-0-ticks.png.

##### Not built
- 30.16 ("Total" goal) is in call F (powerlifters) too; left to that builder.

#### Follow-ups after the merge (17 Dec)

Found by the suites on the merged branch: a stretch rest nudged to 0 restarted at 60 s (fixed); in a short workout the page cannot scroll to hold the next tick still, so the reps-left answers stop short of the tick column; J3 false "Missed · Legs was Monday" after a workout done a day early (fixed, carry-on weeks put days on their own weekdays); journey budgets raised for the start-day sheet (J7, J11) and Home next days (J1); the journey word count skips pages hidden behind a full-screen dialog (J6).

#### Round 30 follow-ups, phone side (branch r30/a2)

##### 1. Welcome back on Home (F3) — built, 341bc2bc
- New `lib/features/blocks/SeasonWelcomeBack.svelte`: the card ("N weeks off · Welcome back", Shift my season /
  Carry on from week N), the 10+ days rule, the Carry on memory and the ShiftSeasonSheet, moved out of the season
  page. Used by the season page (its menu opens the same sheet through `bind:shifting`) and by `BlockHome` under
  Home's season line.
- Home's season line for a meet: "Meet in 12 weeks" (was "Sat 13 Mar in 12 weeks").
- Home's grey "Welcome back. It's been 2 weeks, so today starts about 10% lighter" drops its "Welcome back." when a
  season is on (the card above says it).
- Changed from the board: the board's Home copy is "Your plan carried on without you"; one component, so it keeps
  the season page's "Your season carried on without you".
- Not changed: the card (like the season line) isn't shown while a coach's program leads Home.

##### 2. Moving a day in a week that carries on — fixed, d6b0f911 + 0ca7f2dc
- d6b0f911: `planWeek` carried the week on AFTER applying the lifter's move/skip, so moving B (shown Monday) to
  Tuesday left B on Monday and put C on Tuesday; skipping B pulled C to Monday. Now: the week's shape is carried on
  first, the move/skip is laid over the week as shown. `weekMoves` entries get an optional `own: true` (set by
  "change the weekday from next week", A3: the weekday the day keeps this week is part of the shape). Same JSON
  blob, no API change. `moveDayInWeek` no longer drops a move onto the day's usual weekday (in a carried week that
  is a real move); `skipped[].weekday` is where the day was shown, so "Put it back" returns it there.
- 0ca7f2dc (coordinator's J3 case): Push Mon / Legs Wed / Pull Fri, Push done Sunday. Carry-on dealt Legs to
  Monday, so Wednesday said "Missed · Legs was Monday" and offered Pull. Now a day whose dealt slot went by is due
  on its own weekday while that's still to come, and a day pushed off its dealt slot sits on its own weekday when
  that's ahead. Wednesday: Legs (nothing missed), Pull Friday, Push Saturday. Monday still offers Legs (decision 1:
  not Push again). "Missed" names the day's own weekday.
- Known limit (shortcut comment in splitSchedule.ts): one weekMoves entry per day per week, so moving a day whose
  weekday was changed "from next week" forgets the kept weekday; only visible if that week also carries on.
- Tests: weekMoves.test.ts +9 (5 carry-on move/skip cases, 3 J3 cases; 3 of the first group fail without the fix).

##### 3. Onboarding's day row is editable — built, 1dbd3c01
- The plan step's M–S row is now seven buttons (aria-pressed, "Tuesday: rest"): tap to train on a day or not, on
  every path. The plan keeps its days in turn on the days picked (F's rule: buildStarterPlan `weekdays`). At least
  two days (toast otherwise). Hint under the row: "Tap a day to change which days you train."
- Picking a day count again, or another plan from "Other plans", goes back to that plan's own days (a competitor's
  picked days stay, they chose them a step earlier).
- Changed from "reuse the chips": the row itself is the control (no second Mon–Sun chip row on the same screen).

##### 4. An own plan with a future start is named on Home — built, ec0a3114
- `TodayWidget.loadCoached`: when no program runs and no coach's program waits, an own plan with a start date
  ahead becomes `waiting` (own). With a split: the "Strength base starts Monday, 21 Dec · See it" row above the
  Today card; without one, it leads the card ("Your plan · 8 weeks · starts …", See the plan). See it opens
  /programs/own/[id].

##### 5. A coach's program: Skip / Move a day for one week — NOT built (needs a decision and a new store)
What's there: a client's copy of a coach's program is the coach's row (`CoachProgram.DataJson`, overwritten by
every coach edit). The only client-owned state is one column, `StartedAtMs`, written once by
`POST /coach/programs/assigned/{id}/start`. Done-marks aren't stored: they're the client's sessions
(`source.kind = "program"`). So there is nowhere client-side to put a per-week move or skip; it can't ride on the
split's `weekMoves` pattern.
What building it takes: a client-owned column on the assignment (e.g. `ClientWeekChangesJson`, [{ week, dayId, to
| null }]) + an endpoint the client writes + two migrations (SQLite, Postgres) + the phone's assigned-program
store + `programToday`/`programDayDate` reading it + the day sheet rows + the coach's web client view + the
tier-gate snapshot.
Decisions needed first:
- May a client skip a coach's day at all? Options: (a) always; (b) only when the coach allows it (a program or
  client setting on the web, default on); (c) move yes, skip no (skip = message the coach).
- What a skip means for the coach's numbers: a skipped day counts as missed in adherence ("2 of 3"), or the week
  becomes "2 of 2 · 1 skipped"?
- Does the coach get told (notification / Today feed row "Sam skipped Day B this week"), or only see it on the
  client's page?
- In-order programs: there is no weekday to move to; is "skip" there "go on to the next day" (the day is never
  done), or not offered?
- Cheaper first step if wanted: Move/Skip for the lifter's OWN plans only (their own row, so it can store
  `weekMoves` the way a split does; no decision needed), and for a coach's program a "Can't make it? Tell Pat"
  button that opens the chat.

##### 6. Progress › Summary shows weight once — built, 2b6d6257
- `ProgressSummary.svelte` gives the Body card no weights (the tile on top has them); the card is left out when it
  then has no measurements or photos. `bodyCard` in core is unchanged, so the coach's Overview still shows weight.
- Lost on this screen: the period's change ("82 → 81" for a month); the tile shows the trend and this month's change.

##### 7. The planner and typed best lifts — built, 259a0a67
- `getSuggestion` passes the typed best to the algorithm as `beforeLogIt` once the exercise has logged sessions;
  LogIt Adaptive counts it in its strength estimate only (`withBeforeLogIt`), so the window is strengthEstimate's
  own: the newest four sessions within six weeks, the same as the exercise page. "Last time", set counts, learned
  rep drops and the break rule still read logged sets only. Not counted across a break (3 weeks).
- Kept: the first session is planned 10% under the typed lift; the first set still checks the weight (live re-plan);
  sets that fell short last time are still capped.
- "Why?" says "from 150 × 5 (the best lift you entered; your own sets take over as you log them)".
- Not changed: recipes/waves (their training max is their own state once set), Linear, plugins (they get
  `input.beforeLogIt` and may read it).
- Worth knowing: session 2 can now step up from "90% of typed" to "typed" even after a hard first session, because
  that's what the shown estimate says. If that's too eager, the place to soften it is the estimate itself (both
  screens), not the planner.
- Tests: getSuggestion.test.ts +3 (holds after the first session, gone after four sessions, gone after six weeks).

##### Checks
- packages/core vitest: 208 files, 1631 passed. Phone vitest: 266 passed. Phone svelte-check: 0 errors.
- impeccable detect on the changed files: only the app's usual advisories (none new from these edits).
- Screenshots (412×915, dark, no account, vite dev on :4301) in shots/: 1-home-meet-line, 1-home-welcome-back,
  1-home-shift-sheet, 1-home-carried-on, 3-onboarding-row, 3-onboarding-row-tue-not-mon, 4-start-sheet,
  4-home-own-plan-starts, 6-progress-summary.
- Seen once, not reproduced: a "Cannot access 'profile' before initialization" page error on the dev server
  between onboarding and Progress (dev-mode module order; a second run was clean).
- Commit trailers say Claude Fable 5.2 (the session's attribution rule), not the brief's Opus 5.5.

##### Journeys (after 0ca7f2dc; build with VITE_API_URL=127.0.0.1:5219, my own preview on :4301 because :5193 was in use)
- J3 kg and J3-lb: pass.
- J1 and J1-lb: fail only on the words budget (maxWords 285 over 258, measured on Home), which the coordinator is
  raising on test/round-30; no other failure in them. The onboarding hint from item 3 adds 9 words to the plan step.
- J10 ran by accident (the "j1" filter matches it) and failed on its hard-coded phone URL :5193, which my run
  didn't serve; not a product failure.

#### Round 30 follow-up: coaching-side leftovers (branch r30/j2)

Commits: ce23e4fb, 362984bb (API), 78f9684c, 4d812fcd, fed59511, 50450f2b, 4c5ff34f, 24805391. Commit trailer is
"Claude Fable 5.2" (the session's attribution rule), not the brief's "Opus 5.5".

##### 1 · Phone link screen (78f9684c) — built
- `LinkSheet.svelte`: Program (house Select, the coach's library programs from the server), They start (chips: The day
  they join / The Monday after / A date + DateField), Join straight away (Switch; with a package it pays first, needs
  payments). Same words and save rules as the web's LinkDialog. "Pay and start" switch gone.
- `InviteSheet.svelte` link line: "Joins straight away · No package · Strength base · …".
- Checked: edit on the phone saved programStart "monday" and kept program + join (read back over the API).

##### 2 · Server-made program copies get the coach's how-tos (ce23e4fb) — built
- `CoachForms.StartLinkProgramAsync` adds the coach's own how-tos for the copy's strength lifts (core howTosForProgram's rule).
- Left (shortcut comment): how-tos from the coach's installed how-to packs. Only the web can read a pack's file, so
  those still reach the copy on the coach's next how-to change.
- Test: InviteLinkJoinTests.A_program_from_a_link_comes_with_the_coachs_how_tos_for_its_lifts.

##### 3 · 30.94 "since 16 Dec" (362984bb) — built
- Cause: SQLite hands times back with no kind, so the API sent them without "Z" and apps read UTC as local time.
  Postgres (prod) already sends the Z, so this was a lab / self-hosted bug only.
- Fix at the root: `UtcDateTimeConverter` on the API's JSON options; every time goes out as UTC. Test: Times_go_out_marked_as_utc.
- Day-only values (a link's programStartsOn) are read by their first 10 characters in core, as on prod.

##### 4 · Call J leftovers — built
- fed59511: Overview Training card counts "This week" against the whole week's plan ("2 of 3", was pro-rated: "1 of 1"
  on a Tuesday; month/block stay pro-rated). Today's sidebar badge re-counts after a reply (MessageThread). Starting
  point: each lift says "Your plan starts at 100 kg", amber + "above this guess" / "above their estimated max" when so.
- 50450f2b: cardio cells take easy / steady / hard ("20 min easy", "30:00 @hard"); new `CardioTarget.feel`, shown as the
  word on the phone (old builds leave it out). Hints: web WritingPanel example, phone CellSheet "Easy" chip.
- 4c5ff34f: builder day view: day list says "Mon + Tue · 2 blocks"; under the weekday chips "Also on [Tue ×] [+ Day]
  same day, twice a week" (add/remove; the table still changes a twin's weekday).
- Not looked at: the superset box itself (30.34 first half was done in call J).

##### 5 · Phone form editor scale labels (4d812fcd) — built, but the screen can't be reached
- "1 means" / "10 means" under a scale question, saved on blur.
- Found: nothing in the phone app links to `/clients/[id]/checkins/[scheduleId]` and nothing puts a coach's forms in
  the phone's authored-check-in store, so this editor is dead code today (screenshot made by putting a form in
  localStorage by hand). Either give it an entry point or delete the route.

##### 6 · Web "Training for a meet" (24805391) — built
- `features/blocks/MeetDialog.svelte`, opened from Plan (header) and Habits & goals (header). Phone's fields and words:
  meet day + weeks, total (S/B/D, optional, placeholders from estimates, "now about"), what the season follows, Set the
  meet → /plan/season/[id]. Same core planSeason; a season already on offers "Open the season".
- Web DateField with only a min date started in 1995; now starts from the min.
- Not done: no ⌘K entry / right-click for it.

##### 7 · Repeated week on released builds — not built
- Released builds count every non-deload week as a progression step (`++k` in planExercise). Nothing they understand
  holds the count for one week without side effects: a pausing week type reads as a deload (bottom-of-range reps,
  drops out of history); taking the lift out of the week removes it; a new phase restarts the progression.
- Writing the numbers into the copy (pinned sets) fixes only that week: old builds then jump two steps in the week
  after, and stay one step ahead. Fixing that means pinning every later week too, which replaces the rule with typed
  numbers (and can't be done for rules that plan from the lifter's estimate: Adaptive, wave, own, plugin).
- So `again` stays; old builds plan one step heavier from the repeated week on until they update.

##### Tests
- API full suite: 467 passed. core vitest: 1620 passed. svelte-check: web 0 errors, phone 0 errors (25 old warnings).
- impeccable detect: only the codebase-wide font-size advisories.
- Screens (dev servers, API :5307): 1-phone-*.png, 2-phone-home-sam.png, 3-phone-my-coach-since.png,
  4-web-*.png, 5-phone-form-editor.png, 6-web-*.png in this folder.
- Not run: Playwright e2e/cuj suites; production builds (dev servers used).

#### Wave 7: fresh testers on the merged build (17 Dec) and their fixes

Four testers (cheap models): Nina (first week, two missed days), Tom (powerlifter, meet), Mia + Ciara (friends), Pat + Sam (program link). Fix notes follow; every suite green after the merges (core, phone unit, type checks, API, phone e2e 279, walkthroughs 3, journeys 10 + 9).

##### r30/skip notes
Job 1 skip/move coach program day: server column ClientWeekMovesJson + PUT moves endpoint + 2 migrations; core programWeekMoves.ts; programToday skipped/absWeek; phone Home (TodayWidget dayChange/skippedDays snippets), sync (pull/outbox/pushProgramMoves); coach web TrainingProgramCard shows Skipped / moved to. Screenshots: 2-move.png, 3-skipped.png here.
Not built: coach notification, move/skip next week, day sheet (coach programs have no week strip), lifter-web "My coach" view of moves.
Job 2: deleted /clients/[id]/checkins/[scheduleId] route, save/delete usecases, e2e spec, features.ts phone entry. Left: authoredCheckinRepo, pushCheckinSchedule + outbox type (sync still pushes listForPush).

##### r30/week: Home's week, one source (Nina's findings on call A)

###### The rule (decided here, every Home surface shows it)
- `homeWeek(split, sessions, todayIso, planStartIso)` in `packages/core/src/domain/splitSchedule.ts` is the one answer to
  "what's on which date" this week and next. Home's strip (both weeks), Missed box, Today card (today / Next / Then)
  and the day sheet (it gets the strip's slot and week) all read it.
- A workout missed this week is asked about one at a time, oldest first (Missed box: Do it today / Skip it).
- Until it's answered it is left out, as if skipped: today is what today would be without it (never another missed
  workout moved onto today), and next week is shown as it will be. So with B and C missed on Saturday: Missed B, today
  "Rest day", Next "Full Body B · Monday (usually Wednesday, the days keep their order)", Then C Wed; next week's strip
  B Mon, C Wed, A Fri. Skipping B (then C) changes nothing else; that's the "order moves on" rule made visible.
- Next week = as it will be once the rest of this week is done (planNextWeek now adds this week's remaining slots as
  if done before carrying on). Before, it was "each day on its own weekday" until the week ended and then flipped to
  the carried-on order (a week ending on A showed A Mon until Sunday, then B Mon).
- Do it today: the missed one is done today, the rest moves along one day, next week starts with A as normal.
- "Week one · N of M": a missed one not answered yet still counts in M (1 of 3 → Skip B → 1 of 2 → Skip C → 1 of 1).

###### Nina's 4 points
1. Two answers for today: fixed. Missed box asks B; today's card is Rest day (not "C · Friday's workout moved to today").
   After Skip, the box asks C.
2. Missed box hidden while looking at next week.
3. Card Next/Then and strip from the same slots; after moving next week's B to Thursday: strip C Wed, B Thu, A Fri;
   card Next C Wednesday, Then B Thu 31 Dec.
4. Next week's header: "Next week · 28 Dec – 3 Jan" on the left (like "Week one · 1 of 3"), "‹ This week" button on the
   right where "Next week ›" sits.

###### Files
- packages/core/src/domain/splitSchedule.ts: `homeWeek` + `HomeWeek` (new).
- packages/core/src/domain/weekPlan.ts: `planNextWeek` carries on as if this week's remaining workouts are done.
- packages/core/src/domain/homeWeek.test.ts (new): invariant test (card today/Next/Then == strip, today never a
  moved/missed workout, and planSplit on the split as Home reads it agrees) over: Nina step by step (missed B+C, skip
  B, skip C, move next week's B to Thu, Do it today), 2-day split, 4-day split, done a day early, a skip, Sunday
  carry-on, a week ending on A.
- apps/clients/logit-frontend/src/lib/features/home/TodayWidget.svelte: reads homeWeek for weekday splits (falls back
  to getSplitPlan for rotation splits / no weekdays yet); missed list (rings on every missed day in the strip); box
  keyed per missed workout; box hidden on next week; header. weekPlanLine no longer used on Home (today is never a
  moved workout there now); ThisWeekWidget still uses it.

###### Not changed / left
- getSplitPlan (centre Start button, widgets) still plans the split as it is: on Nina's Saturday Start would offer B
  (= "Do it today"). Home's card and that agree on Nina's case; on a case like "A missed Monday, today Tuesday" the
  card says B today (with Missed A) while centre Start starts A. Left alone (outside Home).
- getSplitPlan only moves missed workouts for onboarding plans (movesMissed flag); Home now always does for weekday
  splits, as Home's strip already did.

###### Tests
- core: 1641 passed. phone unit: 266 passed. svelte-check: 0 errors, 25 warnings (same as before).
- UI walk-through at 412×915 with a shifted clock (onboarding on Mon 21 Dec, A done, then Sat 26): shots/01–10.

###### Follow-up: Start and every other caller read the same weeks (after merging test/round-30)
- core `daysOnDate` (behind planSplit / splitTimeline = getSplitPlan, getNextDay, centre Start, IdleStart, widgets,
  onboarding "Start <day> now", pregenerate) now takes this week and next from `homeWeek`. So Start offers the card's
  workout: today's, else on a rest/done day the card's Next (unchanged rule, now the same workout). "Do it today" still
  starts the missed one (it picks the day by hand).
  - A missed Monday, today Tuesday: card "Lower A · Today" under "Missed Upper A"; Start = Lower A.
  - Superseded test updated: weekPlan.test "a missed Tuesday puts Lower A on Wednesday's card" → now Wednesday is a
    rest day with the Missed box, Start = Upper B (the card's Next).
- phone `progressOf`: every weekday split gets the week (was only onboarding plans, the movesMissed flag), so splits
  set up by hand plan like Home. New splitRotation.test case (fails on the old code).
- `startPlannedWorkout` refreshes the recent workouts first (Start no longer depends on Home having loaded them).
- Split detail page ("Pull is on Tuesday", the this-week/next-week preview when changing a weekday) and the optional
  "This week" Home widget read homeWeek too.
- Invariant test now also checks: Start's workout (planSplit on the split as it is) == card's today workout, or the
  card's Next on a rest/done day; splitTimeline's coming days == the strip. New cases: A missed Monday/today Tuesday,
  a split set up by hand (out of weekday order, a Sunday day).
- programWeekMoves / programToday: 13 tests pass (they don't use planNextWeek).
- UI: "Do it today" walked at 412×915: shots2/01 (Missed B), 02 (centre Start on Saturday → "Start Full Body B", the
  card's Next), 03 (Do it today → Today's plan: Full Body B), 05 (B done, Next C tomorrow, Then A Mon 28), 06 (next
  week A/B/C).
- Seen, not changed: "Week one · 2 of 2" right after Do it today while C is still tomorrow (first-week count only
  counts workouts on their own days; was the same before).

##### r30/tom notes
Commits (branch r30/tom): weeks-to-meet (core weeksToMeet), shift always findable + injury sheet button, meet total on season page (phone + web), own Records count typed lifts (Records widget + profile Training tab; public push unchanged), goal date blank stays blank (NutritionGoal.targetDateIso), typed lift cap in Adaptive (0.9 factor + 10%/session while estimate rests on typed).
Item 7 not reproducible in code: streak Pause opens an inline picker, the only sheet that pre-selects a lift is the exercise page's own Mark an injury sheet (by design).
Shots in ./shots (l01 season page, m01-m03 shift/total, p02 injury sheet, q01 shift from injury, r01 records, s02 goal weight).

##### r30/soc follow-up (fresh testers)
1. Follow refreshes feed + all cards: new shared store lib/stores/followStatus.svelte.ts (by username); PostCard and PeopleStrip both use it and call onfollow -> social page load("refresh"). Verified: Following feed filled, 0 Follow buttons left (shots/1-*).
2. Privacy row shows Your followers / Everyone / Only you; workouts section note says it covers profile + friends' feeds, not posts you share. shots/2-*.
3. Share sheet row "Post to your feed", subtitle "your followers" (private) / "anyone" (public) from getSettings. Not screenshotted (needs a local finished workout); svelte-check only.
4. Post payload built by core workoutPostBlocks (strength + cardio incl. weight x distance, workout name); opened view shows name and top sets. Unit test in packages/core messageCard.test.ts. Old posts (no top/name) fall back to set counts. Server FriendWorkout summary still strength-only (not changed).
5. Tour: ends on overlayOpen, on a dialog/menu appearing (not its own popover, which has role=dialog), or on a route change. Verified with driver replay: ends on navigation and on an injected dialog.
6. Verified: followed friend's workout shows on profile Workouts tab (tab is the 2nd of Posts/Workouts/Forum, easy to find) with Cheer + Comment, and in Following feed; with showWorkouts OnlyMe it is gone from the follower's feed. API tests already cover profile + feed.
7. PlanTable popover: Sets box takes 3x5 @60kg (applyShorthand on blur and on Save), fills Sets/Reps/kg. Verified: cell shows 3 × 5 @ 60 kg.
8. Invite/Link dialogs: min-w-0 on the content column (grid child grew to the Select's nowrap width). Measured: without fix scrollWidth 907 vs 520/358, with fix equal. Fix is inside commit 3683276b (swept in by git add -A).
9. Not a bug: by-week view (kgMode) uses programPlan.cellText which shows the set count only when it differs from the row's usual count ("62.5 × 6 · 2 sets"). The "what you typed" view shows full text. Left alone.

#### Wave 8: re-testers on the fixed build (17–18 Dec) and their fixes

Nora (missed days again), Tess (powerlifter again), Aoife + Emma (friends' workouts tab), Pat + Sean (program link joined in the phone app, skip a coach's day). Fix notes follow. After the merges: core, phone unit, type checks, API, web walkthroughs and web journeys green; phone e2e and journeys green after two fixes (the weigh-in tap guard swallowed taps in the page's first 600 ms; J2 follows the shared strength estimate).

##### Home week, second pass (r30/week2)

####### Not changed / left
- getSplitPlan (centre Start button, widgets) still plans the split as it is: on Nina's Saturday Start would offer B
  (= "Do it today"). Home's card and that agree on Nina's case; on a case like "A missed Monday, today Tuesday" the
  card says B today (with Missed A) while centre Start starts A. Left alone (outside Home).
- getSplitPlan only moves missed workouts for onboarding plans (movesMissed flag); Home now always does for weekday
  splits, as Home's strip already did.

####### Tests
- core: 1641 passed. phone unit: 266 passed. svelte-check: 0 errors, 25 warnings (same as before).
- UI walk-through at 412×915 with a shifted clock (onboarding on Mon 21 Dec, A done, then Sat 26): shots/01–10.

####### Follow-up: Start and every other caller read the same weeks (after merging test/round-30)
- core `daysOnDate` (behind planSplit / splitTimeline = getSplitPlan, getNextDay, centre Start, IdleStart, widgets,
  onboarding "Start <day> now", pregenerate) now takes this week and next from `homeWeek`. So Start offers the card's
  workout: today's, else on a rest/done day the card's Next (unchanged rule, now the same workout). "Do it today" still
  starts the missed one (it picks the day by hand).
  - A missed Monday, today Tuesday: card "Lower A · Today" under "Missed Upper A"; Start = Lower A.
  - Superseded test updated: weekPlan.test "a missed Tuesday puts Lower A on Wednesday's card" → now Wednesday is a
    rest day with the Missed box, Start = Upper B (the card's Next).
- phone `progressOf`: every weekday split gets the week (was only onboarding plans, the movesMissed flag), so splits
  set up by hand plan like Home. New splitRotation.test case (fails on the old code).
- `startPlannedWorkout` refreshes the recent workouts first (Start no longer depends on Home having loaded them).
- Split detail page ("Pull is on Tuesday", the this-week/next-week preview when changing a weekday) and the optional
  "This week" Home widget read homeWeek too.
- Invariant test now also checks: Start's workout (planSplit on the split as it is) == card's today workout, or the
  card's Next on a rest/done day; splitTimeline's coming days == the strip. New cases: A missed Monday/today Tuesday,
  a split set up by hand (out of weekday order, a Sunday day).
- programWeekMoves / programToday: 13 tests pass (they don't use planNextWeek).
- UI: "Do it today" walked at 412×915: shots2/01 (Missed B), 02 (centre Start on Saturday → "Start Full Body B", the
  card's Next), 03 (Do it today → Today's plan: Full Body B), 05 (B done, Next C tomorrow, Then A Mon 28), 06 (next
  week A/B/C).
- Seen, not changed: "Week one · 2 of 2" right after Do it today while C is still tomorrow (first-week count only
  counts workouts on their own days; was the same before).

####### Wave 3 (Nora's six), branch r30/week2 in ~/Projects/logit-r30-week2
Rule for the week rollover (6), in core carryOn (weekPlan.ts), so every surface gets it:
- A week opens with the workout after the last one done in the 7 days before it (the split's order moves on). This
  generalises the old rule (only "don't repeat the one just done"; otherwise O8 "next week starts clean"). A full week
  (… C done) still starts with A; B done Saturday and C left undone Sunday → the new week is C, A, B on Mon/Wed/Fri.
  A workout skipped this week also opens next week (same rule).
- A move made on next week against the plan that assumed C done is kept on the same workout: C moved to Tuesday stays
  on Tuesday (now as the week's first), A and B keep their days (Wed, Fri). Nothing is dropped.
- Home says it once, under this week's strip, until it's done: "Full Body C carried over from last week, so this week
  starts with it." (WeekPlan.carriedOver: the head of the carried-on week not done last week, when the plan ran all
  of last week.)
- Leftover line (ThisWeekWidget) now just "X won't fit this week." ("Next week starts fresh" was no longer true).
Other points:
1. Count "N of M": M = homeWeek.of = done + still due (today/planned) + missed not answered yet, every week
   (Nina Sat 1 of 3 → Do it today 2 of 3; Skip both → 1 of 1). Block header variant now "N of M done".
2. Next week shown: the card area lists next week's workouts in order with dates (buttons opening the day sheet), from
   the same nextWeek; today's card and the Missed box are hidden meanwhile.
3. Missed box with more than one: second line "Full Body C (Friday) comes after it."
4. "Usually Wednesday. The days keep their order." → "Moved along from Wednesday."; a move by the lifter → "Moved from
   Friday." (dropped "this week": it showed on next week's rows too).
5. Day sheet for any day that isn't today (this week or next): "Start it now" (was "Do it today instead").
Tests: homeWeek.test.ts adds the Nora sequence (Sat 2 of 3 + next week with C moved to Tue; Tue: no Missed, C today,
carried over, A Wed, B Fri; without the move C Mon; a full week carries nothing) and the count invariant (of ≥ done).
Updated to the new rule: weekPlan.test "a week opens with the workout after the last one done", weekMoves.test
(next-week move test given a finished week), homeWeek.test "a day skipped this week opens next week".
UI walk: shots3/01–07.

r30/coach2: items 1-7, see final report. Live script: live.mjs, shots in shots/

##### r30/soc2 follow-up fixes (worktree logit-r30-soc2)

1. Weighted cardio (Sled Push 40 kg x 20 m) counted/shown everywhere. Core `isLoadedInterval` (workout.ts); server
   `WorkoutEndpoints.Summarise` carries weighted cardio blocks (`ExerciseDto.DistanceM`); `workoutLine`/`workoutCardJson`
   (workoutsApi.ts); `workoutCard(s, unit)` = `workoutPostBlocks` (message cards, "2 exercises", `top` text, `cardExerciseText`);
   sessions history `setCount`; WorkoutRecapScreen sets + "What you did" rows; CardioBlock folded row.
   kg lifted unchanged (distance never added).
2. Feed dedupe: post payload carries `sessionId`; `WorkoutDto.SessionId` (= ClientId); `withForumCards` drops the automatic
   item when a post by the same person shares it (older posts: same person + same duration).
3. Only me: server already left it out of every feed load (test extended). Real cause: a feed left open never reloaded.
   Social page reloads on return to the app after 2 min (visibilitychange) besides pull / re-entering the tab.
4. `setFollowing()` in stores/followStatus.svelte.ts: PostCard, PeopleStrip, UserSearchSheet, ProfileView all use it; it bumps
   `followChanges`; the feed reloads and PeopleStrip reloads (unless it made the change itself). Web app follow buttons untouched.
5. `autoTitle` stamped into the synced session JSON (syncDtos.sessionDto, from `sessionTitle`); server name = name ?? plan day ?? autoTitle.
   Limit: uses built-in muscle map and no split inference, so a custom-exercise-only workout may still read "Workout"; older
   synced rows get it the next time they're pushed.
6. Not changed: the friend card isn't a button, shows no chevron/hover, and the summary has nothing more than the card shows.
7. Notification.SessionId (+ migration CheerNamesTheWorkout, SQLite + Postgres); inbox (phone + web) and push say
   "cheered your Push workout from Thursday" (`cheeredText` / `PushDispatcher.CheeredWorkout`; push day is UTC).
8. `weeksAway(days)` in mesocycle.ts (nearest week, min 1) used by Welcome back card, TodayWidget line (one-line edit, other
   builders own that file), Shift sheet default (via the card). Not checked in the UI (needs a running season + clock).
9. Finish screen estimate = `getExerciseStats().currentEstimateKg` with today's workout added (same as exercise page). Hidden until loaded.
10. `PersonalRecord.beforeLogIt`; own Records card shows a "Before LogIt" Badge (never sent to others). coachCards stat label
    "Records" -> "New records" (also on coach web cards).
11. Weight page: Today block min-height = form height, `openSheet` ignores taps within 600 ms of Log.
12. MeetTotalFields: placeholder is the unit; "now about N" under each lift.

Tests: core 1661 pass, phone 273 pass, API full suite (see report), svelte-check phone + web 0 errors.
Screenshots: this folder (A*, B*, C*, D*, W*, R1, M2).

### After wave 8: decisions taken (17 Dec)

- **Friends' workouts for existing accounts:** the FriendsWorkouts migration now sets every account that already exists to "only you". Nobody who signed up earlier chose to show workouts. New accounts keep "your followers".
- **Skip on the rest panel:** left off, as on board G1. At phone width there is no room beside −15 / +15 / Add / music without shrinking the clock; ticking the next set ends the rest.
- **main merged in** (PR #246, share-gap re-plan) so the phone test build has it. Full suites were green on the commit before the merge; after it only core, phone unit tests and the type check were re-run.

### Martin's phone test, 17 Dec: two workouts on one day

- **Bug:** a plan with two workouts on Monday showed one of them on Sunday, with "Moved along from…" lines, and putting it back did nothing. Cause: round 30 moved hand-built weekday plans onto `planWeek`, which held one workout per date, so seven workouts spread over seven days. The saved plan was right all along.
- **Fix:** a date can hold several workouts (`WeekSlot.others`, `slotEntries`, `workoutSlots` in `weekPlan.ts`). Workouts planned for the same weekday stay together; the week count, Missed box, day sheet ("Also this day"), next week list and the plan page all read every workout of a day. Tests: `twoOnOneDay.test.ts`, `tests/home-two-on-a-day.spec.ts`.
- **Week strip:** the three-letter workout names in the circles are gone (no name fits a 40 px circle). A circle shows a number only when the day has more than one workout left.
- **Block line:** "Martin PPL Block · week 2 of 6" has its own row; the name cuts off with …, the week and the streak never wrap. Next / Then rows cut the workout name, never the date.
- **Rule from Martin:** every displayed text is checked with a short, an average and a long value. The new e2e spec runs all three.
- Full suites green (core, phone unit, both type checks, API, phone e2e 282, web e2e 3, journeys 10 + 9).

### Weekdays win (Martin, 17 Dec, after the phone build): call A's carry-over undone

- **What he saw:** Friday rest, Mobility on Saturday and Sunday, Friday's Push gone, "Mobility carried over from last week", while the plan's rows said otherwise. Cause: call A's rule "a missed workout opens the next week and the order moves on". Last Saturday's Mobility wasn't done, so all seven workouts were dealt one weekday along, and the last fell off the week. My first fix was tested only with a fully done week, so it missed this. It is now tested with his real weeks.
- **Decision (Martin):** on a "By weekday" plan every workout stays on its own weekday, every week. "In order" plans keep rolling on.
  - A new week starts on the plan's weekdays whatever was or wasn't done before it. Nothing is carried over (`carriedOver` and its Home line are gone).
  - A workout from a day gone by is asked about in the Missed box ("Do it today" / "Skip it") even when today is already trained; before, it was put on tomorrow and pushed the rest along. Done today it is an extra: today's own workout is still today's.
  - Missed box copy: "Do it today as an extra, or skip it. Your other days stay where they are."
  - Kept from decision 1: a workout done before a plan's first week counts, so week one carries on after it (plan made Sunday, A done Sunday: Monday is B). From the second full week the weekdays win.
- Tests: 23 core tests that held the old rule rewritten (`homeWeek.test.ts`, `weekMoves.test.ts`, `weekPlan.test.ts`), new cases from his data in `twoOnOneDay.test.ts`, e2e "a missed workout leaves every other workout on its own weekday".
- Known wart, left for Martin: a new lifter who trains on sign-up day (A on Sunday) gets B, C, A in week one, then A again on the next Monday. Cleaner would be counting Sunday's A as Monday's done early (week one = B, C on their own days). Journey J1 now expects A on the second Monday.
- Run for this change (suites it can reach): core 1671, phone unit 273, phone type check, phone e2e 283, phone journeys 10. API and coach web not run (untouched).

## Martin's gym notes, 18 Dec (1.0.20): dips and JM Press

| # | What he saw | Cause | Fix |
|---|---|---|---|
| G18.1 | Dips planned BW+25 × 5, BW+10 × 5, BW+5 × 6, 7, 7: fewer reps first, and nothing like his strength (he did BW+25 × 9). | Weights on top of bodyweight were handed to Linear Progression ("the simple way"), which moves each set on its own from last time. | LogIt Adaptive now plans them from the whole load (bodyweight + added) when a bodyweight is known and weight has been added or taken off. His real history plans BW+22.5 × 8, then 15 × 5, 7.5 × 5, 5 × 5, 5 × 5; after today, BW+27.5 × 8. |
| G18.2 | BW+25 × 9 where × 5 was planned changed nothing for the sets after it. | The live re-plan skipped every bodyweight lift. | `replanAfterSet` and `shortBy` take the bodyweight the plan counted (`ProgressionOutput.bodyKg`). |
| G18.3 | JM Press done second instead of third: "Set 1 was 2 reps short". | Not a bug in the message. The order re-plan only changes a plan once the lift has been done first three times and later three times; JM Press has never been first, so its plan is the same anywhere. Next plan is 50 × 8, no penalty. | None. Left as is: one workout isn't enough to learn from. |

Known limits (marked `shortcut:` in the code): all of bodyweight counts, so push-ups with a plate are overestimated; one bodyweight for every session in the history. Push-ups and pull-ups with nothing ever added still add reps first.

## Round 31 — hard conditions, re-test of round 30, thin personas, concept audit 2 (2026-12-18, test/round-31)

Agent testers on cheaper models against main 6983c407 (harness as round 30). Status column is filled in as fixes land.

### Dara: new lifter, small phone (360 × 640)

| # | What | Status |
|---|---|---|
| 31.1 | Plan preview after setup: "Start Full Body A now" is below the fold on a small screen; looked like there was no button | fixed (8e4bb288): the start button is pinned to the bottom of the screen |
| 31.2 | Home next-workout card breaks a name mid-word ("Overhea d Press") | fixed (5ca18dc2): the plan drops under the name |
| 31.3 | First workout done on a Friday, Home says "Full Body B · Next · Monday · Moved along from Wednesday": nothing was planned for Wednesday | fixed (5ca18dc2): the line reads "Next in your plan (normally Wednesday)." |
| 31.4 | After-workout "Next time Squat 25 kg × 9/9 · 22.5 kg × 8" after doing 8, 8, 7: unclear | kept: each set carries its own weight on; the first-workout "Next time" now plans three sets like every other screen (afbdb4ca) |
| 31.5 | Food search "apple": pouches, pie and soda before a plain apple | open: check on a phone (the browser harness may not use the bundled food list) |
| 31.6 | Food search "added" bar covers the last results; after-workout note field half hidden above Save | fixed (da450266): the list clears the bar; the note field scrolls into view when focused (not reproduced) |

### Nina: a missed day, a skipped day and a moved day (re-test of round 30 call A)

Missed card, Skip it, Move to another day, the moved workout on Saturday and the new week were all right and clear (ease 6–7).

| # | What | Status |
|---|---|---|
| 31.7 | First time on a lift the weight box is empty; ticking the set only shows a toast "What weight did you use?" and doesn't take you to the box | open |
| 31.8 | Sessions calendar and last week's list show nothing for a skipped or moved day | open (feature ask) |
| 31.9 | "Week one · 1 of 3" quietly becomes "1 of 2" after a skip | open (wording) |
| 31.10 | The week strip's days open a sheet with Move, but nothing hints they can be tapped | fixed with 31.40 |

### Marta: phone set to Polish, English as a second language

All three tasks done (ease 6, 5, 5). The app is English only; that stays until there are translations.

| # | What | Status |
|---|---|---|
| 31.11 | Dates come out in the phone's language inside English sentences ("Then Full Body C śr., 23 gru", "grudzień 2026") | fixed (5ca18dc2): a phone in another language gets English dates, day first |
| 31.12 | A comma typed in a weight (22,5) is taken, and shown with a dot | kept: English app, English numbers |
| 31.13 | Food results show "100.0g", "4.0g", "8 ONZ (227 g)" next to "100 g" | fixed: "100 g", "8 oz" |
| 31.14 | + on a food result adds 100 g at once; no way to say how much before it's added | open |
| 31.15 | "Next time: 27.5 kg × 4 / 4 / 4" after doing 3, 2, 3 (same as 31.4) | kept (see 31.4) |
| 31.16 | "Moved along from Wednesday" on Home after a first workout on a Friday (second tester, same as 31.3) | fixed with 31.3 |
| 31.17 | Hard words for a non-native reader: show you the ropes, keeps up with you, the big three, Pick up where you left off, All in, Head start, Moved along, Reps left?, Warm-up ramp, something to beat, Train anyway, macro, P / C / F, sat fat | Martin's call (wording list) |

### Kev: dark mode, signal lost mid-workout (signed in, Pro)

Nothing broke without signal: sets, finishing, saving, history and the numbers were all right; nothing doubled when signal came back.

| # | What | Status |
|---|---|---|
| 31.18 | Best lift bench 70 kg × 5 typed at setup; first workout plans 57.5 kg × 5 with only "From your best lift" as the reason | kept, explained: the reason now reads "Your best lift was 70 kg × 5, so this first session is lighter. It goes up from what you do today." (afbdb4ca) |
| 31.19 | Offline: a small dot and "Offline" in the workout header only; the finish screens never say "saved on your phone" and nothing says "backed up" when signal returns; the Home dot (red/green) has no word | fixed (aff9f0f2): "Saved on this phone. It backs up when you're online." on the finish screen; the Home dot has a word when it isn't green |
| 31.20 | History: "Plan 3 × 3–6 · 40 kg heavier" on a lift done for the first time (heavier than what?) | fixed (5ca18dc2) |
| 31.21 | Dark mode: calendar day numbers, input placeholders and small grey captions are faint (readable, low contrast) | open |

### Tom: powerlifter, meet in 10 weeks (re-test of round 30 call F)

Setup with best lifts and a meet date worked (ease 6); the meet page's dates and blocks were right. He gave up on finding his total (ease 2).

| # | What | Status |
|---|---|---|
| 31.22 | One squat, three maxes: "about 197.5 kg max" at setup and on the finish screen, "Your strength estimate is 177.5 kg" in Why, "now about 164" in Set your total | fixed (e0d39848): one estimate everywhere, 197.5 for that squat; the Why sheet no longer shows the first-session discount as the estimate |
| 31.23 | Plan preview says squat "3 × 3–6", bench "3 × 3–6"; the workout gives 3 × 5 and 4 × 4 | fixed (afbdb4ca): the preview says "starts lighter than your 180 kg × 3"; 3 × 5 and 4 × 4 are inside the plan's ranges |
| 31.24 | Overhead Press planned at 30 kg × 9 for someone who typed bench 120 × 3 | fixed (afbdb4ca): the guess from a related lift isn't discounted twice (30 × 9 → 32.5 × 10); the first set's answer moves it from there |
| 31.25 | Meet page shows no total now and none for the day until each lift is done twice, though three bests were typed | fixed (e0d39848): typed bests count, so the meet shows a total straight after setup |
| 31.26 | "I compete" never asks body weight or class | open |
| 31.27 | Week view is dots plus the next two workouts; no whole week with weights | open (feature ask) |

### Mia and Ciara: two friends, follow, share a workout, cheer and comment (re-test of round 30 call H)

Follow, follow back, the workout in Ciara's feed (name, sets × reps, weight, no notes), Cheer, Comment and the reply all worked (ease 5–6).

| # | What | Status |
|---|---|---|
| 31.28 | Ciara's own workouts showed to followers with no acceptance step | harness artefact: test servers make new accounts public (`Social__NewAccountsPrivate=false`); a real new account is private, so "Your followers" means people she accepted |
| 31.29 | The workouts choice is the row "Workouts, story and training now" under the heading "Who can reach you": sounds like messages | fixed: "Who sees your workouts and story" under "Who can see and reach you" |
| 31.30 | Follow turns to Following with no word on what the other person can now see | open |
| 31.31 | A cheer arrives in the bell, a comment in Messages; nothing links them | kept: comments are private messages by design (round 30, call H) |
| 31.32 | "Save workout" and "Save and share" on the finish screen: the difference isn't said | open |

### Eoin: weighted dips and pull-ups at 78 kg (re-test of the 18 Dec gym-note fix)

Logging shows "BW+20" clearly; Progress counts the whole load (dips est. 1RM 121 kg, volume 1.7 t) and next time is +1 rep at the same added weight, no jump.

| # | What | Status |
|---|---|---|
| 31.33 | Outside the log the "BW+" goes: "Next time, Dips 20 kg × 7", Home "Top: Dips 20 kg × 6", Records "Dips 20 kg × 6" | fixed (8e0d9b34): one formatter, "BW+20 kg × 7" on Next time, Home, Records, posts, the web lists |
| 31.34 | Best lifts at setup: only the four barbell lifts are offered; typing "Weighted Dip" makes a second exercise beside Dips, read as a 20 kg total ("about 25 kg max"), and it shows twice in Records | fixed (09bbe975): typing "dip" or "pull up" picks the library lift, the field says "added kg", the max is from the whole load |
| 31.35 | Bench from 90 × 5: the plan preview says 70 kg × 7, Home later says 72.5 kg × 6 (with 31.23: the preview and the plan disagree) | fixed (afbdb4ca): a call without the day's targets planned one set from the typed best (75 × 4 against 72.5 × 6); all screens now agree |
| 31.36 | Assisted Pull-Up: the weight box is a plain "kg"; nothing says the number is help | fixed (0ec1801e): the box reads "BW−" |
| 31.37 | Finish screen lists the exercises not done as "0 sets" under "What you did" | fixed (dd8ab736) |
| 31.38 | Body weight is asked only when the first bodyweight lift is added, not at setup | kept: asked when it's needed |

### Pat (coach, web) and Sam (new client, phone): an invite link that carries a program (re-test of round 30 call B)

Building the program, the link, joining, "What Pat can see" and the first workout matched on both sides (ease 5–6). Skipping a day failed.

| # | What | Status |
|---|---|---|
| 31.39 | Sam joins Pat on the web page, then signs in on the app: the app runs the whole "What do you want from training?" setup, offers its own plan and leaves a second, active split; Pat's program shows only after "I'll start later" | fixed: signing in with a coach already joined goes to My coach, no setup, no second plan |
| 31.40 | Sam couldn't find how to skip the next day on Pat's program (Home card, Start, the program page, the workout menu, My coach). Skip exists behind a tap on the week strip's day (also 31.10) | fixed (a5203346): "Can't make it?" on the Home card opens the day sheet; a coach's program shows Skip and Move on the card when the day is due |
| 31.41 | Finish screen says "Sets 6" after 3 sets | fixed: a hold that wasn't done was counted |
| 31.42 | Pat's web: "Day 2 Wed — Not done" on the day Sam joined (week 1 starts the day you join) | fixed by concept audit 2, finding 3 (the card follows the program's own week start) — re-check |
| 31.43 | Plank: Pat wrote "3 × 30 s"; Pat's day page says "3 rounds", Sam's phone calls it "Mobility", the plan table "Timed" | fixed (382c8844): holds read "3 × 30 s" everywhere through one formatter |
| 31.44 | "Beat the plan" on a first session: 10 kg against a plan with no weight | fixed with 31.20 |
| 31.45 | After joining on the web page: "Install LogIt from Google Play" for someone who has the app; no "Open the app" | fixed (ee7f569b): "Open the app" above the store link |
| 31.46 | Program builder: "Add day" is at the bottom, copies are named "Day 1 (copy)", the invite link only shows after Copy, "They start" defaults to the Monday after | open (Martin's call on the default) |
| 31.47 | Web sign-up from a coach's link has Name, Email, Password; the name became the username | open |

### Orla: only wants a notebook (persona P5, no plan, no account)

Logging from an empty workout, a custom exercise, editing history, a past workout and the backup file all worked. Getting there without a plan didn't (ease 2).

| # | What | Status |
|---|---|---|
| 31.48 | No "I just want to log": six questions, then a plan; "I'll start later" still leaves Full Body on Home; after the first empty workout "When will you train? · That's my plan" | Martin's call: the "just let me log" start was parked on 1 Dec until real testers; two agent rounds have now hit it (24, 31) |
| 31.49 | In an empty workout the app still runs "First time: start light", fills reps she didn't type and re-plans set 3 to 122.5 kg | part of 31.48 |
| 31.50 | Settings › Progression › "Disable suggestions": nothing says they're off afterwards | fixed (dd5cbbd8): a toast and "Suggestions are off" on the page; found by searching "suggestions" or "just log" |
| 31.51 | A past workout gets a made-up name ("Push") and a made-up hour ("1h 0m"); an empty workout was named "Full body" | open |
| 31.52 | Backup is the last of 20+ Settings rows | kept |

### Finn: three weeks away, new days, a new program, a new phone, then deletes the account (persona P7)

The welcome back ("It's been 3 weeks, so today starts about 10% lighter") read as friendly, the weights after the break were sensible, and everything arrived on the new phone (ease 6).

| # | What | Status |
|---|---|---|
| 31.53 | Changing training days took 9+ taps (More › Splits › the split › By weekday); the Profile Training tab's plan doesn't open anything; no "training days" anywhere | fixed (dd5cbbd8): the Profile plan opens the split; "Training days" in Settings › Training and in search |
| 31.54 | Programs › 5×5 Strength › "Just follow it" seemed to do nothing; "Start as a block" worked | fixed (aca1b372): it only hid the card; now it makes the program the plan and says so |
| 31.55 | Switching to a program: nothing says the old plan is kept or what happens to history; the new plan is "In order" and ignores his Tue/Sat days | fixed (aca1b372): both buttons say "Your previous plan is kept in Splits. Your history is untouched."; the days question stays open |
| 31.56 | Block dates differ between the two phones | harness artefact (the new phone was on the real date, three weeks earlier) |
| 31.57 | Account deleted on the new phone: the old phone carries on as if signed in; Profile says "User not found.", workouts would save to nowhere | fixed (a1336f54): the phone checks at start, signs out, keeps what's on it and says "This account was deleted. What's on this phone stays here." |
| 31.58 | After deleting the account the app drops to the welcome screen without saying it's deleted | fixed (a1336f54) |
| 31.59 | Back after three weeks: "Welcome back" and, right under it, an orange "Missed: Full Body A was Monday" | fixed (8540c0b8): no Missed card after 14 days away |
| 31.60 | "Add to your story?" after a new user's second workout | kept |

### Grace (coach, web) and Noel: changing a client's package (transition T7)

Pausing for a week away worked and both sides agreed (ease 6). Everything about packages was blocked (ease 1).

| # | What | Status |
|---|---|---|
| 31.61 | With Stripe not switched on (production today), a coach can't make any package: Payments › Packages says only "Payments aren't switched on for this server yet", so there's no free or paid-directly offer, the invite's package list has only "None", and Clients › ⋯ › "Change package…" answers "Make a package in Payments first" | fixed: with payments off, Payments is the paid-elsewhere list only and Change package says why it can't; packages without card payments are Martin's call |
| 31.62 | Payments' subtitle says "Clients pay you directly through your Stripe account" to a coach who wants bank transfer; "paid elsewhere" is only under Payments › Clients › Manage | fixed with 31.61 |
| 31.63 | "Switch to paid elsewhere…" in the menu, "Mark paid" on the button; the table shows no price or package, only "Paid up to" | open (with 31.61) |
| 31.64 | Noel joined on the web page, then had to type the coach's code again in the app (same as 31.39) | fixed with 31.39 |
| 31.65 | My coach didn't show the pause until Noel left the screen and came back | open |

### Brad: US phone, pounds only (re-test of the lb work)

No kilograms, centimetres or comma decimals anywhere; every planned barbell weight loads with 45 lb plates and bar (ease 5–6).

| # | What | Status |
|---|---|---|
| 31.66 | Meal times are 24-hour on a US phone ("Time eaten 05 : 26", "· 05:25") | open |
| 31.67 | Bench max "about 265 lb" at setup, "about 230 lb Est. 1RM" on Progress | fixed by concept audit 2, finding 2 (tested on the build before it) — re-check |
| 31.68 | "4 ONZ (113 g)", "84.0g" in food results | fixed (31.13) |
| 31.69 | British spellings on a US phone: Favourites, fibre, salt | kept: one English for now |
| 31.70 | "Train in blocks?": Skip only answered at the right edge of the header | open |

### Concept audit, second pass (the full write-up with file:line is in the PR description's source, `docs/concept-audit.md` has the first pass)

Ten ideas built in more than one place since 1 December, each now with one home in `packages/core`.

| # | Idea | Where it disagreed | Status |
|---|---|---|---|
| CA2.1 | A set's load on a bodyweight lift | Web volume was weight × reps: 3 × 10 pull-ups at 80 kg = 0 t on the web, 2.4 t on the phone; assisted dips went negative; the group board skipped bodyweight | fixed (a9e0e0b3): the web calls core `getSessionVolumeKg` |
| CA2.2 | How strong a lifter is on a lift now | Five formulas: 123.3 / 116.7 / 117.5 for the same bench; goals capped reps at 12, the plan at 15 | fixed (e0d39848): `setStrengthKg`, `liftStrengthNow`, `bigThreeNow` in core |
| CA2.3 | A client's week as the coach sees it | Phone coach screen used the wrong week in round 2 of a repeating program and ignored skips; web assumed a Monday week; "next workout" ignored a move | fixed (dc33d9f9): both read `programToday` |
| CA2.4 | A record on an assisted lift | More assistance showed as "Weight PR" with confetti everywhere but Progress | fixed (03f3bf59, dd4b8f9d): one `isBetterSet` |
| CA2.5 | Week numbers across a clock change | `floor` on milliseconds: one week behind from the last Sunday of March to the block's end | fixed (c2bf0819): `weekIndex`, `addWeeks` on calendar days |
| CA2.6 | Rest between sets | Three resolvers, a 120 s label fallback, and "off" lost on reload | fixed (bd232cb8): `restForSet`; off is stored as 0 |
| CA2.7 | Body weight when there's no weigh-in | Seven places ignored a profile weight in lb | fixed (65956055): `bodyweightKgNow` |
| CA2.8 | Workout reminders | A frozen weekly copy of the plan: "Pull today" on a moved, skipped or already-done day | fixed (1a55c62d): dated reminders from `homeWeek`, re-made when the plan, a move or a workout changes; not yet tried on a phone |
| CA2.9 | Reps left from a half RPE | "2 left" / "1.5 left" / "2 reps left" by screen | fixed (c8c73107): `effortLabel` in core |
| CA2.10 | A weigh-in on the web | One decimal (82.4) against the phone's 82.35 | fixed (b1dfb28e) |

### Screen reader sweep (axe on every step of the ten phone journeys, 127 screens)

| # | What | Status |
|---|---|---|
| A11Y.1 | Workout set rows had `role="row"` with no table around them and no cells: a screen reader gets broken table semantics on every set | fixed (5ca18dc2): `role="group"` |
| A11Y.2 | "Last time" on a set, and the muscle map's shapes, carried labels a screen reader ignores | fixed (5ca18dc2) |
| A11Y.3 | Show/hide password had no name | fixed (5ca18dc2) |
| A11Y.4 | Low contrast: toast text, the "Same weight" badge, the macro colours on the food log | open |
| A11Y.5 | Onboarding screens have no main landmark or level-one heading | open |
| A11Y.6 | Not done: TalkBack on a phone (axe checks markup, not what it's like to use) | open |

To run it again: `AXE_JS=<path to axe.min.js> AXE_OUT=<file> npx playwright test -c playwright.cuj.config.ts --project=default` in the phone app.

### Security read of the API (390 routes, static read, then fixes with tests)

| # | Severity | What | Status |
|---|---|---|---|
| S.1 | high | `/billing/webhook` checked Stripe's signature against an empty secret when none is set (production's state): a forged event put any account on Studio. Confirmed by a test. Production checked 18 Dec: no sign it was used | fixed (f9f8408c), hotfix PR #248 |
| S.2 | high | The coach-payments webhook trusted client and sharing ids in checkout metadata: a coach with a Stripe account could make anyone their client with full sharing | fixed (b8aa46b7): signed metadata. Coach payments aren't on in production |
| S.3 | medium | Followers, following, posts and comments readable with no sign-in, ignoring "on the web" | fixed (d51b8aad) |
| S.4 | medium | A blocked person could still repost, re-invite as a coach, or rejoin by link | fixed (2b21255f) |
| S.5 | medium | A client could accept an invite past an open paid offer; a back-dated message could trigger a "coach is quiet" refund | fixed (ff20be2b, then reworked): messages keep the date they were written; the quiet clock starts no earlier than when the server got the message |
| S.6 | medium | No request size limits, no length caps, images decoded before their size was checked | fixed (13a7fe8d) |
| S.7 | medium | Crash-report limit keyed on a header the sender chooses | fixed (45493868) |
| S.8 | low | No password minimum on the server; no limit on forgot/reset password | fixed (8788e9ea): 8 characters, 5 resets per 10 minutes |
| S.9 | medium | A muted or removed group member can leave and rejoin; every member sees the invite code | fixed (9d2bcf2f): removal and mute write a GroupBan row that Leave keeps, checked by join, ask and forum posts; the invite code goes to organisers, moderators and Open groups only |
| S.10 | medium | A Free account gets every Pro sync route by sending any `X-Logit-Device` header | kept as it was for the backup: it is the account owner reaching their own data past their own plan, and nothing a phone sends can't be copied by its owner. Two fixes were built and backed out (32.9). Fixed (8638507d): a downgraded coach reads nothing via ?clientId= |
| S.11 | medium | Deleting an account doesn't cancel its own Play or Stripe subscription; `PlanSuggestion` rows stay | fixed (658aad51): Stripe plan cancelled on delete (failure logged), plan suggestions and stale ids removed in one transaction; Play shown in the dialogs |
| S.12 | low | A deleted plugin's id and version can be published again with other code | fixed (d7190b5f): RetiredPlugin keeps the id with its owner and highest version; bundles send nosniff |
| S.13 | low | The admin key path still exists in code. Production has no `ADMIN_KEY` set (checked 18 Dec) | fixed (0c191449): the key is off unless Deployment:SelfHosted, or Development/the test host |
| S.14 | kept | Reusing a rotated refresh token is refused but doesn't sign the session out: on gym Wi-Fi that's a lost reply far more often than a stolen token (and Martin's rule: sessions end only on a password reset) | kept |

### Sinead: Android emulator, text size 1.3, airplane mode mid-workout (round 25's hard conditions, on the fixed build)

Signed in, trained through a lost signal, came back from the home screen to a running workout, and the history matched what she typed. "Saved on this phone. It backs up when you're online." showed on the finish screen. Back never skipped or closed the app (ease 5–6).

| # | What | Status |
|---|---|---|
| 31.71 | Rest bar: "Next: S…, set 3", the exercise name cut to a letter | fixed (a0f2dd52): the −15/+15 buttons wrap before the name loses room |
| 31.72 | "How to" squeezes the exercise title; a wrapped title is cut off under the header | fixed (a0f2dd52) |
| 31.73 | Home: "Train anyway" and "Empty workout" wrap to two lines and are clipped behind the bottom bar | fixed (da450266): buttons grow with their text and the page scrolls clear of the bottom bar |
| 31.74 | The rest-alert permission box covers the workout title and Finish | fixed (a0f2dd52): the prompt sits at the bottom above the rest bar; not yet seen on a phone |
| 31.75 | "Offline" appears a set late, and stays on Home after the signal is back until something is tapped | fixed (2227d66b): re-checks when the signal returns and when the app comes back; not yet seen on a phone |
| 31.76 | Session page: "01:50 PM – 01:52 PM" wraps with "PM" alone on a line | fixed (da450266) |
| 31.77 | Food search: the "2 added to Lunch" bar covers a result (third tester: 31.6) | fixed (da450266) |

### Re-test on the fixed build (three fresh testers)

| Who | What held | What didn't |
|---|---|---|
| Ruth and Cian (coach link with a program) | After joining on the web, signing in goes to "Ruth is your coach" and Home: no setup questions, no second plan, no code (31.39). Finish screen: "3 Sets", the plank "wasn't done, so it's left out" (31.41). Plank reads "3 × 30 s" on both sides (31.43). Payments is one clear page (31.61) | Skip or Move for the next day was still only on the card the day it's due: now "Can't make it?" on the next-day card opens them (31.40, fixed after this re-test, checked on the test phone). "Change package…" was still in Payments › Manage: hidden while payments are off |
| Tom (powerlifter) | 197.5 at setup, on the finish screen, on the exercise page and in the meet's hints (198 / 132 / 235, total 564.5); the preview no longer names a weight the workout contradicts | The Why sheet's big tile still showed the discounted 177.5 (178.2 under "Show the numbers"): fixed after this re-test. The hints rounded to whole kilos didn't add up to the total: they now show the same half kilos. Overhead press guessed at 35 kg × 7 for a 120 kg bencher: still cautious by design, the first set's answer moves it |
| Eoin (weighted dips) | "BW+20 kg" on the finish screen, Next time, Home, the session page, Records and the exercise page; dips and pull-ups once each in Records; typing "dip" finds Dips and the box says "added" | Typing the whole of "weighted dip" in the best-lifts search offers only a new exercise; the "added" label goes once a number is typed; Assisted Pull-Up shows "BW−20" but never the word assistance; Progress shows "Est. 1RM 117.5 kg" beside "+20 kg" without saying it includes body weight; the Sessions list counts exercises that weren't done |

| # | What | Status |
|---|---|---|
| 31.78 | Best lifts: "weighted dip" typed in full finds nothing; the "added" label disappears after typing | fixed (8e4bb288): "weighted dip" offers Dips; the box keeps "kg added" |
| 31.79 | Assisted lifts never say "assistance" in words | fixed (a0f2dd52): the column reads "kg assistance" |
| 31.80 | Progress: totals that include body weight aren't labelled; the exercise card's "Est. 1RM" is that workout's number, the page's "Strength estimate" is the lifter's now | open (labels) |
| 31.81 | Sessions list: "7 exercises" for a workout where 2 were done | fixed (01fca896): only exercises with a logged set are counted and named |
| 31.82 | Coach web: "Done · 3 of 6 sets" for a workout ended early | fixed (e4275efc): "Ended early · 3 of 6 sets" on the coach's web and phone |
| 31.83 | Web join page, step 3 "Pick your training days" when the coach already set them | fixed (c4815349): "Start week 1" when the program has its days |

## Round 32 (18 Dec 2026): the five open calls from round 31

Martin's call: "we can go with your suggestions here". Mock-ups (9 boards: just log JL1–JL5, packages PK1–PK4) approved before building.

| # | What | Status |
|---|---|---|
| 32.1 | "Just let me log" (31.48, parked 1 Dec): a lifter who wants a notebook was pushed through plans and suggested weights | built: "Just log my workouts" on the welcome screen and one "Plan my weights" switch in Settings (`planningOn()` in core). With it off a workout keeps empty boxes, asks nothing, finishes straight Home; Home says "Ready when you are" and offers suggestions once, after ten workouts |
| 32.2 | Packages without card payments (31.61): with Stripe off a coach couldn't offer anything | built: a package is Free or "pay me directly" (with a note on how); the coach marks a client paid; Payments shows Packages and who has paid without Stripe. The phone answers the offer and shows Paid to / Due, but no price or how-to-pay text (Play payments policy): that is on the web |
| 32.3 | S.9–S.13 | fixed, see the round 31 security table. S.10 for the Free backup was backed out (32.9) |
| 32.4 | Hard words (31.17) | fixed (589eb77c): plainer words in setup, Home, the finish screen, nutrition targets and the reps-left question |
| 32.5 | 12-hour times on US phones (31.66) | fixed (53d428cc): `formatClock` follows the phone's own convention |
| 32.6 | Low-contrast greys (A11Y.4–6) | fixed (6c023703): toasts, macro labels, tags and placeholders pass in both themes |
| 32.7 | Screen-reader pass (a tester given only the accessibility tree, not the pixels): no screen titles, sheets that didn't take focus, changes nothing announced, tables and headings read as loose text | fixed (6aa82545 … 33895594): every screen has a title, one polite announcer, sheets and dialogs take focus and give it back, setup says what is picked, the workout announces a set done / next weights / rest ending, meals and Home cards are headings, a past workout's sets are a table |

### Found by the full suites after merging the six pieces

| # | What | Status |
|---|---|---|
| 32.8 | The Home tour had become a modal with the page behind it inert, so the control each step points at couldn't be used (9 phone journeys and J9 failed) | fixed (4cce5c0b): a labelled, non-modal dialog; sheets stay modal |
| 32.9 | S.10's first fix tied a Free backup to the signed-in session: a token refresh, signing out and in, or the same phone reading its backup lost it. The second (a key the server gives the phone) raced: an updated phone sends several sync requests at once, each could be given a different key, and the phone would be told its backup is on another phone | both backed out: the backup rule is main's again (the phone's id). No migration for it |
| 32.10 | S.10's coach rule shut out a Free coach trying coaching with their own sample clients (403 on reviews) | fixed (1759dfcc): `CoachAccess.ActiveRelationship` uses the same rule as `RequireCoaching` |
| 32.11 | Journey word budgets counted screen-reader-only text; the More menu counted as an opened sheet | fixed in the journey counter (4cce5c0b): it counts what a sighted person reads. No budget was raised |
| 32.12 | Nutrition: with the longer "Set a goal…" copy, Dinner sits under the bottom bar on a small phone until scrolled | test scrolls first (813134f9); the layout itself is as before |

### Fresh testers on the built branch (three, on sonnet)

Nora (12 years of paper notebooks): "I told it I just want to log and it left me alone." No question, suggested weight or plan in two workouts; what she typed is what was saved. Pat and Orla (coach on the web, client on the phone): a pay-me-directly and a free package made, offered by username, taken, marked paid, and "Paid" shown on both sides. Bea (screen reader, outline only): account, workout, finish, Settings and a food added, every task done; sets done and food added were announced.

| # | What | Status |
|---|---|---|
| 32.13 | Just logging: the exercise folds shut each time its last set is ticked, so adding one more set means opening it again (Nora, Bea); "That was the last one" is announced too early | fixed: with planning off the last exercise stays open until another is added |
| 32.14 | A client with an account who taps "I have a coach" in setup is asked for a code, though the coach invited them by username | fixed: the screen shows "{coach} wants to coach you" and goes to the invite |
| 32.15 | "Paid to 19 Jan 2027" reads like money paid to someone | fixed: "Paid until 19 Jan 2027" on both sides |
| 32.16 | Coach setup: Payments "Only if clients pay you through LogIt… Stripe" hides that packages live there; the invite dialog says the card is "in their messages" | fixed (wording) |
| 32.17 | Orla's phone shows no price and no bank details | kept: prices stay off the phone; "See the details" opens the website (the tester's tool can't follow a new tab) |
| 32.18 | A direct-pay client is "Due" the day they join; marking paid can't take a date or amount | open |
| 32.19 | A workout across midnight is Friday on its own page and Saturday on Home | open |
| 32.20 | Just logging: "Today's effort 100%" still in the workout menu; "First time" and "Last time" notes; Home row names only the top lift | open (small) |
| 32.21 | Screen reader: nothing says an account was made or a workout saved; "Free · Not backed up yet" right after signing up; a dialog opening isn't announced (focus does move); an "alert Reordering" region on Nutrition | open |
| 32.22 | "Just log my workouts" skips making an account; both testers found it only under Profile | open (by design: an account is optional) |

### Decisions made (Martin can overrule)

- Prices stay off the phone for coach packages.
- "Plan my weights" off is the existing progression setting, not a second mode; turning it off and on puts the algorithm back to the default.
- A downgraded coach keeps the relationship but reads nothing.
- The admin key works only on self-hosted servers and in development; production has no first-admin route by key (deploy/production/README.md).
- Refresh-token reuse still only refuses (S.14).

### Left open

- An exercise with its own algorithm still gets suggestions with planning off.
- No list of banned group members for organisers (un-ban is by username).
- S.10 for the Free backup (see above): closing it properly means the server counting devices, not trusting a header.
- Sessions calendar: future days are disabled buttons.
- 31.5 (food ranking on a phone), 31.80 (labels).
- Not done on a real phone: TalkBack by hand, reminders, deleted-account sign-out, the rest-alert prompt.
