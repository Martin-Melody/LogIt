// J9: a coach's first client, on the web (docs/quality-plan.md; flows F5.1–F5.3). A new Studio coach sets up from
// the "Set up coaching" checklist (profile, invite link, a program, a check-in form), answers the first request
// with an offer, and sends the program. Ava does her side on her own phone: the code, Pat's questions, taking the
// spot, and the program on her Home.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { askCoachOnPhone, clientTakesOfferAs, createStudioAccount, newName } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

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

  // Ava gets the code from Pat and asks on her phone.
  // Her phone is a Free account in a browser, which the server treats as the web: sync answers 403 (as in J7).
  journey.allowFailures("/sync/");
  const ava = await journey.phone("Ava");
  const avaName = newName("ava");
  await askCoachOnPhone(ava, code, avaName);
  // Pat looks at Today again (no reload): the request is there.
  await tap(page.getByRole("link", { name: /^Today/ }));
  await expect(page.getByText(`${avaName} asked you to coach them`)).toBeVisible();
  await step("a request");
  await tap(page.getByRole("link", { name: "Answer" }));
  const request = page.getByRole("article", { name: `${avaName}'s request` });
  await expect(request.getByRole("region", { name: `${avaName}'s answers` })).toContainText("Get strong for my first meet");
  await step("request");
  await tap(request.getByRole("button", { name: "Offer a spot" }));
  const offer = page.getByRole("dialog", { name: `Offer ${avaName} a spot` });
  await tap(offer.getByRole("button", { name: "Send offer" }));
  await expect(offer).toBeHidden();
  await step("offer sent");

  // Ava's phone: the offer is under Messages › Requests (21.60: nothing on Home or in Notifications says so yet).
  await ava.page.goto("/");
  await closeTour(ava);
  await ava.tap(ava.page.getByRole("link", { name: "Messages" }));
  await ava.tap(ava.page.getByRole("link", { name: /^Requests/ }));
  await ava.tap(ava.page.getByRole("link", { name: /Pat Coach Offer to look at/ }));
  await expect(ava.page.getByText("Pat offered you a spot")).toBeVisible();
  await ava.step("Pat's offer");
  // "Take the spot" opens the website to take it there (canvas K13; 21.61 asks whether a free offer should be
  // taken in the app). Until that's decided, the server takes it as the website would.
  await expect(ava.page.getByRole("link", { name: "Take the spot" })).toHaveAttribute("href", /\/take\//);
  await clientTakesOfferAs(avaName);

  // Pat sends the program.
  await tap(page.getByRole("link", { name: /^Clients/ }));
  // A new client shows without reloading the page.
  await expect(page.getByRole("tab", { name: /^Clients 1/ })).toBeVisible({ timeout: 20_000 });
  // Taking the spot is a step, not a message from Ava.
  await expect(page.getByText(`${avaName} messaged you`)).toHaveCount(0);
  await tap(page.getByRole("tab", { name: /^Clients/ }));
  await tap(page.getByRole("row", { name: new RegExp(`^${avaName}`) }).getByRole("link", { name: new RegExp(`^${avaName}`) }));
  await step("Ava's page");
  await tap(page.getByRole("button", { name: "Assign program" }));
  await step("assign");
  const give = page.getByRole("dialog", { name: /^Give .* a program$/ });
  await expect(give.getByRole("button", { name: "Program" })).toContainText("Full-Body 3x/week");
  await tap(give.getByRole("button", { name: "Next: check it fits" }));
  await step("check it fits");
  await expect(give.getByRole("row", { name: /^Squat/ })).toContainText("First set finds it");
  await tap(give.getByRole("button", { name: "Assign" }));
  await expect(give).toBeHidden();
  await expect(page.getByRole("main").last()).toContainText("Full-Body 3x/week");
  await step("program sent");

  // Ava opens her phone again: Pat's program is her Home.
  await ava.page.goto("/");
  await closeTour(ava);
  await expect(ava.page.getByText("Full-Body 3x/week").first()).toBeVisible({ timeout: 15_000 });
  await expect(ava.page.getByText(/From Pat Coach/)).toBeVisible();
  await expect(ava.page.getByRole("button", { name: "Start the program" })).toBeVisible();
  await ava.step("Pat's program");
});
