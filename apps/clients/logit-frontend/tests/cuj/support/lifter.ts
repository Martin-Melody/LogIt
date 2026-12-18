// What a lifter does on the screens, shared by the lifter journeys.
import { expect, test, type Page } from "@playwright/test";

type J = { page: Page; tap: (l: ReturnType<Page["locator"]>) => Promise<void> };

/** The phone's clock, in the phone's own time zone. Timers still run; only the date and time are pinned. */
export async function at(page: Page, localIso: string) {
  // Read in the page, so "18:00" is 18:00 where the phone is (the pairwise mixes change its time zone).
  await page.clock.setFixedTime(await page.evaluate((iso) => new Date(iso).getTime(), localIso));
}

/**
 * Closes a guided-tour bubble (a new user reads it, then closes it). Tours open about a second after
 * their screen, so this waits that long for one before carrying on.
 */
export async function closeTour({ page, tap }: J, waitMs = 1500) {
  const close = page.getByRole("dialog").getByRole("button", { name: "Close" }).first();
  // (A Playwright timeout of 0 means "no timeout", so 0 here is a plain look.)
  const showing = waitMs > 0 ? await close.waitFor({ state: "visible", timeout: waitMs }).then(() => true, () => false) : await close.isVisible();
  if (showing) await tap(close);
}

/**
 * After a Start button on Home: Today's plan, then Start workout (Martin wants to look first, 2026-12-08).
 * A day with nothing planned to show (a first workout) goes straight in.
 */
export async function throughPlan({ page, tap }: J) {
  await page.waitForURL(/\/session\/(plan|current)/);
  const start = page.getByRole("button", { name: "Start workout" });
  await Promise.race([page.waitForURL(/\/session\/current/), expect(start).toBeEnabled({ timeout: 15_000 })]);
  if (!/\/session\/current/.test(page.url())) await tap(start);
  await expect(page).toHaveURL(/\/session\/current/);
}

/**
 * `weights`: what the lifter types where nothing is planned, by exercise ("*" for any other).
 * Does every planned set the way a lifter would: keeps the planned weight and reps, types a weight only
 * where nothing is planned (dumbbells on a first workout), answers the effort question, then Finish.
 */
export async function doWorkout(j: J, opts: { weights?: Record<string, number>; effort?: string } = {}) {
  const { page, tap } = j;
  await expect(page).toHaveURL(/\/session\/current/);
  for (let guard = 0; guard < 80; guard++) {
    await closeTour(j, 0);
    const tick = page.getByRole("button", { name: "Mark complete" }).first();
    if (!(await tick.isVisible().catch(() => false))) {
      const expand = page.getByRole("button", { name: "Expand exercise" }).first();
      if (await expand.isVisible().catch(() => false)) {
        await tap(expand);
        continue;
      }
      break;
    }
    const row = page.locator("[data-no-tab-swipe][role=group]").filter({ has: tick }).first();
    const weight = row.getByRole("textbox", { name: /weight/ });
    if ((await weight.count()) && !(await weight.inputValue()) && !(await weight.getAttribute("placeholder"))) {
      const exercise = await tick.evaluate((el) => {
        const all = [...document.querySelectorAll('button[aria-label$=" — open details"]')];
        const before = all.filter((b) => b.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
        return before.at(-1)?.getAttribute("aria-label")?.replace(" — open details", "") ?? "";
      });
      const kg = opts.weights?.[exercise] ?? opts.weights?.["*"];
      if (kg === undefined) throw new Error(`No weight planned for ${exercise} and the journey doesn't say what the lifter would type`);
      await tap(weight);
      await weight.fill(String(kg));
    }
    await tap(tick);
    const effort = page.getByRole("group", { name: /how many more could you have done/ }).last();
    const answer = opts.effort ?? "2";
    // The question ignores taps in its first 400 ms (a mis-tap guard, round 27): read it first, as a person does.
    if (await effort.isVisible().catch(() => false)) await page.waitForTimeout(450), await tap(effort.getByRole("button").filter({ hasText: new RegExp(`^${answer.replace("+", "\\+")}$`) }));
  }
  await tap(page.getByRole("button", { name: "Finish workout" }));
}

/** The unit a new phone starts in: lb under a US locale (the settings mixes), else kg. */
export function phoneUnit(): "kg" | "lb" {
  const locale = String(test.info().project.use.locale ?? "en-IE");
  return /-(US|LR|MM)$/i.test(locale) ? "lb" : "kg";
}

/** Any "<number> kg" on screen: an lb lifter should never see one. */
export async function kgOnScreen(page: Page) {
  const text = await page.locator("body").innerText();
  return text.match(/\d\s?kg\b/g) ?? [];
}

/** An lb lifter switches units the only way the app offers: More › Settings › Units & equipment. */
export async function switchToLb({ page, tap }: J) {
  await tap(page.getByRole("link", { name: "More", exact: true }).or(page.getByRole("button", { name: "More", exact: true })).first());
  await tap(page.getByRole("link", { name: /^Settings/ }).or(page.getByRole("button", { name: /^Settings/ })).first());
  await tap(page.getByRole("link", { name: /^Units & equipment/ }).or(page.getByRole("button", { name: /^Units & equipment/ })).first());
  await tap(page.getByRole("button", { name: "lb", exact: true }).first());
  await expect(page.getByRole("button", { name: "lb", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
}
