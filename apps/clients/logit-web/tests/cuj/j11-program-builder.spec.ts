// J11: a program built from scratch on the web, and the client's weeks follow it on her phone (docs/quality-plan.md;
// flows F5.4, F4.3). Pat builds four weeks: week 1 finds Ava's weights, weeks 2–4 add 2.5 kg a week. Ava trains
// on her phone; every week's numbers are the ones the program says, from what she found.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientProgram, clientSignsIn, coachedClient, createCoach } from "../../../logit-frontend/tests/cuj/support/coach";
import { at, closeTour, doWorkout } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J11 a program built on the web, followed on the phone", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");

  // Pat builds and assigns the Friday before Ava's first week. Pinned, like every later step: at the real
  // time, the copy was newer than Pat's check on 4 Dec, so from that morning the check was dropped.
  await at(page, "2026-11-27T09:00:00");
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await tap(page.getByRole("link", { name: "Programs", exact: true }).first());

  // New program asks for a name (board Web-New); how the weeks run is set in the builder: 4 weeks, linear,
  // and week 1 finds the weights.
  await tap(page.getByRole("button", { name: "New program" }));
  const setup = page.getByRole("dialog", { name: "New program" });
  await tap(setup.getByRole("textbox", { name: "Name", exact: true }));
  await setup.getByRole("textbox", { name: "Name", exact: true }).fill("Strength 4");
  await tap(setup.getByRole("button", { name: "Create" }));
  await tap(page.getByRole("button", { name: "Change" }).first());
  const how = page.getByRole("dialog", { name: "How the weights move up" });
  await tap(how.getByRole("radio", { name: /^Linear Progression/ }));
  await tap(how.getByRole("button", { name: "Use Linear Progression" }));
  await tap(page.getByRole("button", { name: /^Settings for Weeks 1–4/ }));
  const weeks = page.getByRole("dialog", { name: /^Weeks/ });
  await tap(weeks.getByRole("button", { name: "To week" }));
  await tap(page.getByRole("option", { name: "1", exact: true }));
  await tap(weeks.getByRole("radio", { name: /^Find your weights/ }));
  await tap(weeks.getByRole("button", { name: "Save" }));
  await expect(page.getByRole("list", { name: "Weeks" })).toContainText("Weeks 2–4");
  await step("how the weeks run");

  // Day 1, Mondays: squat 3 × 5 and bench 3 × 8, in the plan table (docs/plan-editor.md).
  await tap(page.getByRole("button", { name: "Weekday for Day 1" }));
  await tap(page.getByRole("option", { name: "Mon", exact: true }));
  await tap(page.getByRole("button", { name: "Add to Day 1" }));
  const add = page.getByRole("dialog", { name: "Add to Day 1" });
  await tap(add.getByRole("textbox", { name: "Search" }));
  await add.getByRole("textbox", { name: "Search" }).fill("squat");
  await tap(add.getByRole("checkbox", { name: "Pick Squat", exact: true }));
  await add.getByRole("textbox", { name: "Search" }).fill("bench press");
  await tap(add.getByRole("checkbox", { name: "Pick Bench Press", exact: true }));
  await step("pick exercises");
  await tap(add.getByRole("button", { name: "Add 2" }));
  // Week 1 is the plan the other weeks follow: the squat's cell, typed like a coach writes it.
  // A click opens its box: Sets, Reps, kg, for just this week or from here on (round 30).
  await tap(page.getByRole("button", { name: /^Squat, week 1: 3 × 8/ }));
  const cell = page.getByRole("dialog", { name: "Squat, week 1" });
  await cell.getByRole("textbox", { name: "Reps" }).fill("5");
  await tap(cell.getByRole("button", { name: "Save" }));
  await expect(page.getByRole("button", { name: "Squat, week 3: 3 × 5" })).toBeVisible();
  await step("day 1");

  // Every week's numbers, for an example lifter.
  await tap(page.getByRole("button", { name: "Show" }));
  await tap(page.getByRole("option", { name: /^An example lifter/ }));
  await expect(page.getByRole("button", { name: "Squat, week 1: 3 sets, find your weights week" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Squat, week 2: ≈ 80 × 5" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Squat, week 3: ≈ 82.5 × 5" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bench Press, week 4: ≈ 65 × 8" })).toBeVisible();
  await step("every week");
  await tap(page.getByRole("button", { name: "Assign…" }));
  await step("assign");
  const assign = page.getByRole("dialog", { name: "Assign Strength 4" });
  await tap(assign.getByRole("button", { name: "Add a client" }));
  await tap(page.getByRole("option", { name: "Ava Client" }));
  await tap(assign.getByRole("button", { name: "Next: check it fits" }));
  await expect(assign.getByRole("row", { name: /^Squat/ })).toContainText("Found in week 1");
  await step("check it fits");
  await tap(assign.getByRole("button", { name: "Assign" }));
  await expect(assign).toBeHidden();
  // Ava's copy is the program as Pat left it, squat at 5 reps (21.66: Assign copied the last save).
  const copy = (await clientProgram(ava))[0]!;
  expect(copy.weeks.map((w) => w.days[0]!.blocks[0]!.sets.map((x) => (x as { reps?: number }).reps).join(","))).toEqual(["5,5,5", "5,5,5", "5,5,5", "5,5,5"]);
  await step("assigned");

  // Ava's phone, Monday evening: the program, then week 1 finds her weights.
  journey.allowFailures("/sync/");
  // Ava's phone lives next week (a fake clock); the server's clock doesn't, so this week's board score for
  // "next week" is turned away. Not something a real phone does.
  journey.allowFailures("/boards/me");
  const phone = await journey.phone("Ava");
  await at(phone.page, "2026-11-30T18:00:00");
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  await expect(phone.page.getByText("Strength 4").first()).toBeVisible({ timeout: 15_000 });
  await expect(phone.page.getByText("From Pat Coach · 4 weeks")).toBeVisible();
  await phone.step("home");
  await phone.tap(phone.page.getByRole("button", { name: "Start the program" }));
  // Its first day (round 30 call A): today.
  await phone.tap(phone.page.getByRole("radio", { name: "Today" }));
  await phone.tap(phone.page.getByRole("button", { name: "Start today" }));
  await expect(phone.page.getByText("Find your weights").first()).toBeVisible();
  await phone.step("week 1");
  await phone.tap(phone.page.getByRole("button", { name: /^Start Day 1/ }));
  await expect(phone.page.getByText("Weight finder").first()).toBeVisible();
  // The weight finder: jumps up until the reps get hard. Squat 40, 60, 80 kg; bench 30, 45, 55 kg.
  async function find(jumps: [number, string][]) {
    for (const [kg, left] of jumps) {
      // A jump that's done stops being a field: the next one is always the first left.
      const w = phone.page.getByRole("textbox", { name: "Weight" }).first();
      await phone.tap(w);
      await w.fill(String(kg));
      await phone.tap(phone.page.getByRole("group", { name: "How many more could you have done?" }).first().getByRole("button", { name: left, exact: true }));
      await phone.tap(phone.page.getByRole("button", { name: "Done" }).first());
    }
  }
  await find([[40, "4+"], [60, "3"], [80, "1"]]);
  await find([[30, "4+"], [45, "2"], [55, "1"]]);
  await phone.step("weights found");
  await phone.tap(phone.page.getByRole("button", { name: "Finish workout" }));
  await phone.tap(phone.page.getByRole("button", { name: "Save workout" }));
  await expect(phone.page.getByText("Day 1 done").first()).toBeVisible();
  // Pat, on Friday: Today says Ava found her weights.
  await at(page, "2026-12-04T09:00:00");
  await page.goto("/coaching");
  await expect(page.getByText("Ava Client is finding their weights")).toBeVisible();
  await step("finding their weights");
  await tap(page.getByRole("button", { name: "Check them" }));
  const check = page.getByRole("dialog", { name: "Ava's weights" });
  await expect(check.getByRole("row", { name: /^Squat/ })).toContainText("80 kg × 6 @ 9");
  await expect(check.getByRole("textbox", { name: "Squat estimated max" })).toHaveValue("96");
  await expect(check.getByRole("textbox", { name: "Bench Press estimated max" })).toHaveValue("66");
  // What week 2 plans from them, as Ava's phone will (21.67).
  await expect(check.getByRole("row", { name: /^Squat/ })).toContainText("77.5 kg × 5 / 5 / 5");
  await expect(check.getByRole("row", { name: /^Bench Press/ })).toContainText("50 kg × 8 / 8 / 8");
  await step("Ava's weights");
  // Pat knows Ava's squat is better than one finder session says.
  await tap(check.getByRole("textbox", { name: "Squat estimated max" }));
  await check.getByRole("textbox", { name: "Squat estimated max" }).fill("100");
  await expect(check.getByRole("row", { name: /^Squat/ })).toContainText("80 kg × 5 / 5 / 5");
  await tap(check.getByRole("button", { name: "Looks right" }));
  await expect(check).toBeHidden();
  await step("checked");
  // Weeks 2–4: Pat's numbers, 2.5 kg a week, as the builder showed (from Pat's 100 kg for squat).
  const plan = [
    ["2026-12-07T18:00:00", "80 kg × 5", "50 kg × 8"],
    ["2026-12-14T18:00:00", "82.5 kg × 5", "52.5 kg × 8"],
    ["2026-12-21T18:00:00", "85 kg × 5", "55 kg × 8"],
  ] as const;
  for (const [week, [when, sq, bp]] of plan.entries()) {
    await at(phone.page, when);
    await phone.page.goto("/");
    await closeTour(phone);
    await expect(phone.page.getByText(`week ${week + 2} of 4`).first()).toBeVisible({ timeout: 15_000 });
    const home = phone.page.getByRole("main");
    await expect(home).toContainText(new RegExp(`Squat\\s*${sq.replace(".", "\\.")}`));
    await expect(home).toContainText(new RegExp(`Bench Press\\s*${bp.replace(".", "\\.")}`));
    await phone.step(`week ${week + 2}`);
    if (week === 2) break;
    await phone.tap(phone.page.getByRole("button", { name: /^Start Day 1/ }));
    await doWorkout(phone, { effort: "2" });
    await phone.tap(phone.page.getByRole("button", { name: "Save workout" }));
  }
});
