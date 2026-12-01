# Testing with agent testers (before real people)

Round 22 (`docs/bug-hunt-findings.md`) showed that agents playing people who've never seen the app find real
bugs and friction fast: 43 findings in about an hour, including two that lose data (reps rewritten unseen, and
ticks lost on Android). This plan is for the rounds after it. Real testers (`docs/user-testing-guide.md`) come
after, and only people can say whether someone would keep the app, pay for it, or what a workout feels like.

## What agents are and aren't good for

| Good at | Not good at |
|---|---|
| Bugs, dead ends, things that do nothing when tapped | Whether a real person would keep it or pay |
| Words that mean nothing to a newcomer | Ease scores comparable to people's |
| What's missing for a task ("where are the starting weights?") | Skimming, boredom and giving up like people do (they're more patient) |
| The same task in many conditions, quickly | A tired body, one thumb, a bad gym signal (only partly simulated) |

## The rules (same as round 22, plus what it taught us)

- An agent sees only screenshots and can only tap, swipe, type, press Back, wait. No page text, no code, no docs.
  Afterwards, each agent's tool calls are checked from its transcript (only `ux` and reading screenshots).
- A persona, a goal per task ("you're at the gym, do today's workout"), never the button words.
- Glance first; read paragraphs only when stuck. Give up after 3 actions that get nowhere, or 25 per task.
- After each task: ease 1–7, and why when 5 or under. Every hesitation with its screenshot number.
- **Coming back later is a new agent.** A person opening the app on Thursday doesn't remember Monday's screens.
  Each visit is a fresh agent with only a short note of what that person would remember ("you started an app
  called LogIt on Monday, did a workout, it went OK").
- **Mid-workout, each set is a new agent** (round 22: this found the rep and tick bugs).
- Anything that looks wrong is checked by me before it's logged (round 22's "8 sets for 9" was a screenshot
  taken mid-animation).

## What the harness needs first

1. **A clock I move between visits** (never the agents). The browser's clock for web and browser phones;
   the emulator's date via adb. The local API stays on real time: what it stamps (a check-in's "sent at",
   a message's time) can read oddly, so the first thing round 23 does is a short probe of that, and if it's
   confusing, a Development-only clock offset on the API.
2. **Screenshots after things settle**: 1.5 s, not 0.9 s.
3. **Workouts on the emulator** where possible: the browser phones have no on-screen keyboard, and round 22's
   Android-only bug would have been missed in the browser. A second emulator (same system image) so a lifter
   and a client can both be on Android: notifications (rest alerts, reminders, check-in due) only exist there.
   Two more driver commands for it: `home` (the app goes to the background) and `notifications` (pull down the
   shade). Coach pushes need Firebase, which the local API doesn't have: those stay for real testers.
4. **Findings in one format** (who, task, screenshot, what they saw, what they expected) so rounds merge.
5. **A tool audit** after each agent, from its transcript.

## Rounds

### Round 23: the first month (time passing) — done 2026-12-01

Ran as planned with one emulator (the lab hadn't the memory for two): Aoife on Android, Tom in a browser, so
Tom's check-in reminder moves to round 25. Results and fixes: `docs/bug-hunt-findings.md`, round 23.

Round 22 only ever saw day one. Real testers will use the app for a week or more (the guide's day-3 and day-7
check-ins), and the journeys check these paths only with fixed dates and no human eye.

**Lifters** (Aoife on the emulator, Marcus in lb, Dev from Strong):

| Visit | Situation (what the agent is told) | Checks |
|---|---|---|
| Day 3 | "You're at the gym, second workout." | Weights went up sensibly? Does it remember last time? |
| Day 6 | "You skipped Wednesday. It's Friday." | The missed day moves (O8); nothing scolds |
| Week 2 | "New week. What are you doing this week?" | Week-done screen, week 2 plan, streak |
| Week 2 | "Your shifts changed: Tue, Thu, Sat from now on." | Changing days (round 22: 3 of 4 couldn't find it) |
| Day 20 | "You were sick for 10 days. Back at the gym." | Coming back after a break: weights, no guilt |
| Week 4 | "Are you getting stronger? Show a friend." | Progress, PRs, estimates after real history |
| Week 4–6 | The lighter week / the program's end, if their plan has one | What it says and why |

Woven into the same visits (Martin, 2026-12-01: nutrition, habits and goals, notifications are in):

| Visit | Situation | Checks |
|---|---|---|
| Day 1 | "You also want to lose a bit of fat. Set that up." (Aoife: "eat enough protein") | Targets, what they mean |
| Days 1, 4, 8, 15, 22 | "You weighed yourself this morning: 63.4 kg." | Weigh-ins, the trend, nothing alarming on one high day |
| Day 2 | "Log today's food: breakfast, lunch, dinner, a snack." One by barcode (typed), one a recipe of their own | Search, portions, repeat meals, a whole day |
| Week 1 | "Set yourself a goal: bench 60 kg by summer." / "Build a habit: 8,000 steps a day." | Goals, habits, streaks |
| Week 3 | "How are your goals and habits going?" | Progress on them after real days |
| Mid-workout | "You put the phone in your pocket during the rest." (Home button, then wait) | The rest alert arrives, opens the workout |
| A training morning | "It's 8:00. Anything from the app?" (notification shade) | Workout reminder; nothing on rest days |

**Coaching** (Niamh and Tom):

| Visit | Who | Situation | Checks |
|---|---|---|---|
| Sunday | Tom | "Your weekly check-in is due." | Fill it in: weight, photo, answers (C3 from round 22) |
| Monday | Niamh | "See how Tom's week went and reply." | Review, reply, change something in the program |
| Monday | Tom | "Did Niamh say anything?" | The reply and the change reach him |
| Week 2 | Niamh | "Tom has missed two sessions." | Does anything tell her? What can she do? |
| Week 4 | Both | The block ends | The end card, the next block (J13) |

### Round 24: other ways in

Starting points round 22 didn't touch (`docs/user-flows.md` A):

| Who | Start | Flow |
|---|---|---|
| A Hevy user | Hevy export | F0.3 |
| Someone who only wants to log, no plan | Skips the plan | F0.4, F1.2 (P5) |
| A lifter with 3 weeks solo who then gets a coach | Own split, no account / an account | F4.1, F4.2: whose plan wins |
| A client who pays first | Coach's Stripe link (test mode), app later | F0.6, F4.7 |
| A coach on the phone only | Never opens the web | F5.7 (J10) |
| A PT trying coaching | Sample clients, then Studio | J15 |
| Someone back on a new phone | Signs in, empty phone | F0.9 |
| A lifter on the web only | Never installs the app | S13 |
| Two friends (Jess gets Dev to join) | Invite link from a friend | Social: follow, see each other's workouts, cheer, message, a story, a group with a board |
| A coach's client who's also social | Coached, with friends | What friends see vs what the coach sees |

### Round 25: hard conditions

On the emulator: large text (font scale 1.3), a small screen (360 × 640), dark mode, no signal mid-workout
(airplane mode on between two sets, off before the end), and a tester whose first language isn't English.
Tasks: the guide's lifter tasks 2, 3 and 6.

### Round 26: a coach with five clients

Five clients in different states (new request, waiting for the program, training, late check-in, a payment that
fails in Stripe test mode); the coach's day on the web and on the phone; ending coaching with one.

### Round 27: re-test

Every task that scored 4 or under in any round, and every fix, with fresh agents. If this round finds nothing
that blocks or slows a task, the agent rounds are done.

## When to stop and go to people

When a round finds nothing that **blocks** or **slows** a task (only annoyances and wording), agents have done
their job. Everything found is triaged the same way: bugs I fix; design choices go to Martin in one batch;
feature asks wait for after the freeze.

## Not changed before testing

Round 22's five design calls (joining a coach from the web, coach starting weights, a "Set targets" button,
the client's accept step, tapping a day on the week strip) stay as they are until the agent rounds are done
(Martin, 2026-12-01). Testers will hit them again; that's expected, and they're not logged twice.

## Cost

Round 22: about 1.3M agent tokens and an hour, plus the fixing. Round 23 is the biggest (many short visits, and
nutrition, habits and notifications on top): about 2–3M. Round 24 with social about 2M, 25 and 26 about 1M each,
27 depends on how much needs re-testing. All of it comes out of the same Claude usage allowance, so each round
runs only when the last one's fixes are in.
