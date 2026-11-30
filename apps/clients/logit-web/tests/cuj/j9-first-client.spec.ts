// J9: a coach's first client, on the web (docs/quality-plan.md; flows F5.1–F5.3). A new Studio coach sets up from
// the "Set up coaching" checklist (profile, invite link, a program, a check-in form), answers the first request
// with an offer, and sends the program. The client's side (asking, taking the spot) is done on the server: their
// phone is J7.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientAsks, clientProgram, clientTakesOffer, createStudioAccount } from "../../../logit-frontend/tests/cuj/support/coach";

test("J9 a coach's first client", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createStudioAccount("Pat Coach");

  await page.goto("/login");
  await tap(page.getByRole("textbox", { name: "Username or email" }));
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await tap(page.getByRole("textbox", { name: "Password" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await step("signed in");
  await tap(page.getByRole("tab", { name: /^Coaching/ }));
  const checklist = page.getByRole("region", { name: "Set up coaching" });
  await expect(checklist).toContainText("0 of 4 done");
  await step("set up coaching");

  // 1. The profile: a headline and who it suits; it saves as they type.
  await tap(checklist.getByRole("link", { name: "Write it" }));
  await tap(page.getByRole("textbox", { name: "Headline" }));
  await page.getByRole("textbox", { name: "Headline" }).fill("Strength coaching for desk workers");
  await tap(page.getByRole("group", { name: "Good fit for" }).getByRole("button", { name: "Strength" }));
  await tap(page.getByRole("group", { name: "Good fit for" }).getByRole("button", { name: "Desk workers" }));
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText("Strength coaching for desk workers");
  await step("profile");

  // 2. The invite link.
  await tap(page.getByRole("link", { name: "Today" }));
  await tap(checklist.getByRole("button", { name: "Make my link" }));
  await expect(checklist).toContainText(/\/c\/[A-Z0-9]{4}-[A-Z0-9]{4}/);
  const code = (await checklist.innerText()).match(/\/c\/([A-Z0-9]{4}-[A-Z0-9]{4})/)![1]!;
  await step("invite link");

  // 3. A program to start from: LogIt's full-body one, copied to theirs.
  await tap(checklist.getByRole("link", { name: "Browse programs" }));
  const picker = page.getByRole("dialog", { name: "Start from a program" });
  await tap(picker.getByRole("button", { name: /^Full-Body 3x\/week/ }));
  await step("pick a program");
  await tap(picker.getByRole("button", { name: "Copy to my programs" }));
  await expect(picker).toBeHidden();
  await step("program copied");

  // 4. A check-in form: LogIt's weekly one.
  await tap(page.getByRole("link", { name: "Today" }));
  await tap(checklist.getByRole("link", { name: "Make a form" }));
  await expect(page.getByRole("tab", { name: "Forms" })).toHaveAttribute("aria-selected", "true");
  await tap(page.getByRole("button", { name: "New form" }));
  await tap(page.getByRole("menuitem", { name: "Weekly check-in" }));
  await expect(page.getByText("Saved")).toBeVisible();
  await step("check-in form");
  await tap(page.getByRole("link", { name: "Today" }));
  await expect(checklist).toContainText("4 of 4 done");
  await step("set up done");

  // Ava finds the link and asks.
  const ava = await clientAsks(code, "Ava Client");
  // Pat looks at Today again (no reload): the request is there.
  await tap(page.getByRole("link", { name: /^Today/ }));
  await expect(page.getByText("Ava Client asked you to coach them")).toBeVisible();
  await step("a request");
  await tap(page.getByRole("link", { name: "Answer" }));
  const request = page.getByRole("article", { name: "Ava Client's request" });
  await expect(request.getByRole("region", { name: "Ava's answers" })).toContainText("Get strong for my first meet");
  await step("request");
  await tap(request.getByRole("button", { name: "Offer a spot" }));
  const offer = page.getByRole("dialog", { name: "Offer Ava a spot" });
  await tap(offer.getByRole("button", { name: "Send offer" }));
  await expect(offer).toBeHidden();
  await step("offer sent");

  // Ava takes it; Pat sends the program.
  await clientTakesOffer(ava);
  await tap(page.getByRole("link", { name: /^Clients/ }));
  // A new client shows without reloading the page.
  await expect(page.getByRole("tab", { name: /^Clients 1/ })).toBeVisible({ timeout: 20_000 });
  // Taking the spot is a step, not a message from Ava.
  await expect(page.getByText("Ava Client messaged you")).toHaveCount(0);
  await tap(page.getByRole("tab", { name: /^Clients/ }));
  await tap(page.getByRole("row", { name: /^Ava Client/ }).getByRole("link", { name: /^Ava Client/ }));
  await step("Ava's page");
  await tap(page.getByRole("button", { name: "Assign program" }));
  await step("assign");
  const give = page.getByRole("dialog", { name: "Give Ava a program" });
  await expect(give.getByRole("button", { name: "Program" })).toContainText("Full-Body 3x/week");
  await tap(give.getByRole("button", { name: "Next: check it fits" }));
  await step("check it fits");
  await expect(give.getByRole("row", { name: /^Squat/ })).toContainText("First set finds it");
  await tap(give.getByRole("button", { name: "Assign" }));
  await expect(give).toBeHidden();
  await expect(page.getByRole("main").last()).toContainText("Full-Body 3x/week");
  await step("program sent");

  // What Ava's phone downloads on its next sync: Pat's copy, with Pat's days.
  const programs = await clientProgram(ava);
  expect(programs.map((p) => p.name)).toContain("Full-Body 3x/week");
});
