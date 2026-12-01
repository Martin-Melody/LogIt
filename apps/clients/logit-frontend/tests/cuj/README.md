# Critical user journeys

The eight journeys in `docs/quality-plan.md`, run through the real screens from a clean phone (nothing seeded
into storage). J8 is on the web dashboard (`apps/clients/logit-web/tests/cuj`) and shares this harness.

```
./scripts/journey-apis.sh                                       # from the repo root: the "cloud" API on :5219
VITE_API_URL=http://127.0.0.1:5219 npm run build                # this app, against it
npx playwright test -c playwright.cuj.config.ts                 # J1–J7
cd ../logit-web && VITE_API_URL=http://127.0.0.1:5219 npm run build && npx playwright test -c playwright.cuj.config.ts   # J8
```

CI runs both as the **Critical journeys** job and keeps the screenshots.

## What a journey checks

`support/journey.ts` gives each test a `journey` with `step(name)`, `tap(locator)`, `allowFailures(...)` and
`noAccount(...)`. Every journey fails on:

- a console error or a failed request (4xx/5xx, or no answer) the journey didn't say to expect;
- any call to the LogIt server in a journey without an account (`journey.noAccount()`);
- costing the user more than its budget in `budgets.json`: taps, fields typed, characters, screens, sheets,
  scrolls to reach the next control, and the most words on one screen. Exact numbers, except scrolls (+2) and
  words (+10). **A change that makes a journey cost more must raise the budget in the same PR and say why.**

Each `step()` saves a screenshot to `test-results/cuj/<journey>/NN-<step>.png` and the costs to `effort.json`.
Those screenshots are what the cognitive walkthrough and the polish pass read.

## Settings mixes

`CUJ_PAIRWISE=1` adds six Playwright projects (`support/mixes.ts`): every pair of small screen, dark, Los Angeles
time, en-US and an unreachable server during workouts appears in one of them. Budgets are only checked on the
default project. Any request to getlogit.app fails a journey: build with `VITE_API_URL` first.

## Writing one

- Do what a person would do, on screen. Set up *other* people (a coach, a client) on the server
  (`support/coach.ts`), never the person whose journey it is.
- Pin the clock with `at(page, "2026-11-30T18:00:00")`; timers still run.
- Tours open about a second after their screen. A first-timer sees them: wait for the tour, then `closeTour`.
- Assert what "good" looks like (`docs/quality-plan.md`), not just that a button exists: the numbers a lifter
  would check against their own notes, the words on the screen, no kg for an lb lifter.

## Not covered here

The bundled food database and barcode scanning (phone-only), real purchases, push notifications, and the
native Android shell.
