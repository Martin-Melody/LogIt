// J15: trying coaching (docs/quality-plan.md; flow F5.0). Sam has Pro, trains, and wonders about coaching. Their
// phone and the web both lead to Try coaching any day; the sample clients answer like real ones; what Sam sets up
// while trying is still there after getting Studio, and real clients become possible.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, newName, setTier } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";
import { API } from "../../../logit-frontend/tests/cuj/support/journey";

test("J15 trying coaching", async ({ journey }) => {
  const { page, step, tap } = journey;
  const sam = newName("sam");
  const reg = await (await fetch(`${API}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: sam, email: `${sam}@journey.test`, password: "journey-pass-123", displayName: "Sam Pro" }),
  })).json();
  await fetch(`${API}/users/me`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.accessToken}` }, body: JSON.stringify({ onboardingCompleted: true }) });
  await setTier(sam, "Pro");

  // Sam's phone: Coaching says Studio, and offers to try it first, on the web, signed in.
  const phone = await journey.phone("Sam");
  await clientSignsIn(phone, sam);
  await closeTour(phone);
  await phone.page.goto("/clients");
  await expect(phone.page.getByText("Coach your own clients")).toBeVisible();
  await phone.step("coaching without Studio");
  const [web] = await Promise.all([phone.page.waitForEvent("popup"), phone.tap(phone.page.getByRole("button", { name: "Try it with sample clients" }))]);
  await web.waitForLoadState();
  expect(new URL(web.url()).pathname).toBe("/try-coaching");
  await expect(web.getByRole("heading", { name: "Try coaching" })).toBeVisible();
  // Signed in from the phone: no password asked, and the secret is gone from the address bar.
  await expect(web.getByRole("button", { name: "Add sample clients" })).toBeVisible();
  expect(new URL(web.url()).pathname).not.toBe("/login");
  expect(web.url()).not.toContain("#handoff");
  await web.close();

  // On the web, another day: the sidebar's Coach group has Try coaching.
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(sam);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await step("signed in");
  await tap(page.getByRole("link", { name: "Try coaching" }));
  await expect(page.getByText("Conor")).toBeVisible();
  await step("try coaching");
  await tap(page.getByRole("button", { name: "Add sample clients" }));
  await page.waitForURL(/\/coaching/);
  await expect(page.getByRole("heading", { name: "Today" }).first()).toBeVisible();
  await step("trying");

  // A program to start from, copied while trying.
  await tap(page.getByRole("link", { name: "Programs", exact: true }).first());
  await tap(page.getByRole("button", { name: "Start from a program" }));
  const picker = page.getByRole("dialog", { name: "Start from a program" });
  await tap(picker.getByRole("button", { name: /^Full-Body 3x\/week/ }));
  await tap(picker.getByRole("button", { name: "Copy to my programs" }));
  await expect(picker).toBeHidden();
  await step("program copied");

  // Conor, a sample client: his conversation works like a real one.
  await tap(page.getByRole("link", { name: /^Clients/ }).first());
  const conor = page.getByRole("row", { name: /^Conor Sample/ });
  await expect(conor).toBeVisible();
  await step("sample clients");
  // "1 new": he asked something before you arrived (round 28 samples).
  await tap(conor.getByRole("link", { name: /^(Open|\d+ new)$/ }).first());
  const box = page.getByRole("textbox", { name: "Message Conor" });
  await tap(box);
  await box.fill("How's the knee this week?");
  await box.press("Enter");
  await expect(page.getByText("How's the knee this week?").last()).toBeVisible();
  // A sample answers while LogIt is open, as a client would.
  await expect(page.getByText(/^Stairs are fine/).last()).toBeVisible({ timeout: 30_000 });
  await step("Conor answers");

  // Sam gets Studio (bought in the app; here the plan is set, as payments are a journey of their own).
  await setTier(sam, "Studio");
  await page.goto("/coaching/programs");
  await expect(page.getByRole("region", { name: "Your programs" })).toContainText("Full-Body 3x/week");
  await step("still there with Studio");
  await page.goto("/coaching");
  const checklist = page.getByRole("region", { name: "Set up coaching" });
  // The program copied while trying, and the weekly form the samples came with.
  await expect(checklist).toContainText("2 of 4 done");
  // Real clients now: an invite link of their own.
  await tap(checklist.getByRole("button", { name: "Make my link" }));
  await expect(checklist).toContainText(/\/c\/[A-Z0-9]{4}-[A-Z0-9]{4}/);
  await step("a real invite link");
});
