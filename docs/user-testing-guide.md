# Testing LogIt with people, in rounds of 5

This is criterion 4 of the freeze (`docs/quality-plan.md`): every task done by all five, an average
ease score of 6 or more, and every score of 5 or under explained and fixed. After each round: fix,
then the next 5.

**Who (round 1):** five people who've never used LogIt and haven't watched it being built.
- Two who want to start training (persona P0 in `testing-personas.md`)
- Two gym regulars: one who uses Strong or Hevy, one who logs on paper or not at all
- One coach, ideally with a real client who'll join for the client half

**Build:** the Play internal test track, made from `main` after the stack is merged. The lab APK only
works on the home Wi-Fi or the VPN, so use it only for people testing at your place. Community plugins
are hidden from testers; LogIt's own plugins stay.

**Setup (30–45 min each, one at a time):** their own phone, fresh install, no account. Use the Android
screen recorder with the mic on, with their permission. Ideally a second person takes notes. For the coach: a
laptop for the web app, and their client's phone (or yours, as the client).

## What to say first
> "We're testing the app, not you. Nothing you do is wrong, and you can't hurt my feelings. Please think
> out loud: what you're looking for, what you expect, what's annoying. I won't help, because I won't be
> there when you use it for real. If you'd normally give up or delete it, just say so."

## After every task, one question
> "Overall, how difficult or easy was that? 1 is very difficult, 7 is very easy."

5 or under: "What made it harder?" Write their answer down word for word.

## Lifter tasks (situations, never instructions, never the button words)
| # | Say | Journey |
|---|---|---|
| 1 | "You found this in the app store. Have a look around for a few minutes and decide whether you'd keep it." Stop at 5 min: keep or delete, and why? | – |
| 2 | "Get yourself set up for training this week." (Strong/Hevy user: "…and bring your history with you.") | J1 / J3 / J4 |
| 3 | "You're at the gym now. Do today's workout." Ask for 2–3 exercises, one set short of the reps, and one weight with a half kilo (e.g. 62.5). | J1 |
| 4 | "The machine you need is taken." (during task 3) | J5 |
| 5 | "How much did you bench last time? Are you getting stronger?" | J2 |
| 6 | "Log what you had for lunch." | J6 |

## Coach tasks (laptop, plus the client's phone)
| # | Say | Journey |
|---|---|---|
| C1 | "Get set up to coach, and get your client in." | J9 / J7 |
| C2 | "Write them a program for the next four weeks." | J11 |
| C3 | (client fills in a check-in on the phone first) "Your client checked in. Deal with it." | J12 / J8 |
| C4 | "Give them calorie and protein targets, then see how they're doing." | J14 |
| C5 | "You're away next week." | J16 |

## While they work
- Don't help or explain. Questions get "What would you do?"
- Stay quiet through hesitation: the pauses are the data.
- Stuck over 2 minutes: help, and mark the task failed.

## Notes, one line per task

| Task | Done? (yes / with help / no) | Time | Ease 1–7 | Where they paused or went wrong | Their exact words |
|---|---|---|---|---|---|
| | | | | | |

Write what they did and said, not what it means ("tapped Profile looking for history", not
"navigation is confusing"). Exact quotes are gold.

## Debrief (5 min)
- How likely are you to keep using it, 1–10?
- What was confusing?
- What would make you delete it?
- One thing you'd change?
- Would you pay for this, and for what?

## Afterwards
- After each person: 10 minutes, write their top 3 problems.
- After all five: anything that tripped up 2+ people is fixed first; then by severity
  (blocked > slowed > annoyed). Send the notes and recordings to Claude: each problem becomes a row in
  `docs/bug-hunt-findings.md`, a fix, and a step in that journey's test.
- What testers ask for that isn't there goes in the ideas backlog, not into this round (feature freeze).
- Bonus: ask them to use it for a week; check in on day 3 and day 7 ("Did you open it? Why not?").
