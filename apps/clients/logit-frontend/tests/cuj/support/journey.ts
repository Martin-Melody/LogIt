// Critical user journeys (docs/quality-plan.md): one test per journey, through the real screens from a
// clean start. Besides "does it work", every journey records what it costs the user (taps, fields typed,
// screens, sheets, scrolls to reach the next control, words on screen), saves a screenshot per step for the
// cognitive walkthrough, and fails on console errors or 4xx/5xx the app didn't expect.
import { test as base, devices, expect, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export type Effort = {
  taps: number;
  fields: number;
  chars: number;
  screens: number;
  sheets: number;
  scrolls: number;
  /** Most words on any one step's screen. */
  maxWords: number;
  steps: { name: string; url: string; words: number; taps: number }[];
};

type Journey = {
  page: Page;
  /** A named step: screenshot + words on screen, and the effort since the previous step. */
  step: (name: string) => Promise<void>;
  /** Tap something; counts a scroll when it wasn't on screen yet (the user had to look for it). */
  tap: (target: Locator) => Promise<void>;
  /** Responses the journey expects to fail (e.g. a 401 before signing in), as URL substrings. */
  allowFailures: (...urlParts: string[]) => void;
  /** No account in this journey: any call to the LogIt server is a failure (except the URL parts given). */
  noAccount: (...allowedUrlParts: string[]) => void;
  effort: () => Promise<Effort>;
  /**
   * Someone else's phone in the same journey (a coach's client): the phone app on a Pixel 5, Irish settings.
   * Fails the journey on the same errors; screenshots go next to the journey's, named after `who`. Its taps
   * aren't part of this journey's budget: it's the other person's effort (their own journeys budget it).
   */
  phone: (who: string, opts?: { locale?: string }) => Promise<OtherPhone>;
};

export type OtherPhone = { page: Page; step: (name: string) => Promise<void>; tap: (target: Locator) => Promise<void> };

/** The phone app's preview server (a web journey starts it too: playwright.cuj.config.ts in logit-web). */
const PHONE_URL = process.env.CUJ_PHONE_URL ?? "http://localhost:5193";

const OUT = path.resolve("test-results/cuj");
/** The LogIt server the app was built against (VITE_API_URL; the journey APIs' "cloud" in CI). */
export const API = process.env.JOURNEY_CLOUD_URL ?? "http://127.0.0.1:5219";

// Counted in the page so every real interaction counts, not only those made through helpers.
function countInPage() {
  const w = window as unknown as { __cuj: { taps: number; fields: Set<unknown> | number; chars: number; sheets: number } };
  const c = { taps: 0, fields: new Set<EventTarget>(), chars: 0, sheets: 0 };
  w.__cuj = c as never;
  // Taps on a guided tour don't count: whether one shows depends on timing (it waits until you're not busy).
  document.addEventListener("click", (e) => { if (!(e.target as Element | null)?.closest?.(".driver-popover")) c.taps++; }, true);
  document.addEventListener(
    "input",
    (e) => {
      if (!e.target) return;
      c.fields.add(e.target);
      const data = (e as InputEvent).data;
      c.chars += data ? data.length : 1;
    },
    true,
  );
  const seen = new WeakSet<Element>();
  new MutationObserver(() => {
    for (const d of document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) {
      // Guided tours aren't sheets the user opened, and when they show depends on timing.
      if (d.closest(".driver-popover")) continue;
      // The More menu is navigation, not a sheet of its own to deal with (it became a labelled dialog for screen readers).
      if (d.getAttribute("aria-label") === "More") continue;
      if (!seen.has(d)) {
        seen.add(d);
        c.sheets++;
      }
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["role"] });
}

/** Fails the journey on console errors, failed requests and 4xx/5xx the journey didn't allow. */
function guard(page: Page, errors: string[], allowed: string[]) {
  page.on("console", (m) => {
    // "Failed to load resource" repeats a failed request, which is reported below with its URL.
    const t = m.text();
    if (m.type() === "error" && !t.startsWith("Failed to load resource") && !allowed.some((a) => t.includes(a))) errors.push(`console: ${t}`);
  });
  page.on("requestfailed", (r) => {
    // Cancelled because the page moved on (a navigation), not a failure.
    if (r.failure()?.errorText === "net::ERR_ABORTED") return;
    // The pairwise "offline" mix cuts the server off on purpose (below).
    if (r.failure()?.errorText === "net::ERR_INTERNET_DISCONNECTED") return;
    if (r.failure()?.errorText === "net::ERR_BLOCKED_BY_CLIENT") return;
    if (!allowed.some((a) => r.url().includes(a))) errors.push(`failed ${r.method()} ${r.url()} (${r.failure()?.errorText})`);
  });
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 400 && !allowed.some((a) => r.url().includes(a))) errors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
}

export const test = base.extend<{ journey: Journey }>({
  journey: async ({ page, browser }, use, info) => {
    const errors: string[] = [];
    const allowed: string[] = [];
    guard(page, errors, allowed);
    const others: Awaited<ReturnType<Browser["newContext"]>>[] = [];
    let serverOff: string[] | null = null;
    page.on("request", (r) => {
      if (serverOff && r.url().startsWith(API) && !serverOff.some((a) => r.url().includes(a))) errors.push(`no account, but called ${r.method()} ${r.url()}`);
    });

    // Totals carried across full page loads (the in-page counters reset on a reload).
    const carried = { taps: 0, fields: 0, chars: 0, sheets: 0 };
    const urls: string[] = [];
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) urls.push(f.url());
    });
    await page.addInitScript(countInPage);

    // Never production: a build made without VITE_API_URL talks to getlogit.app, and a journey would sign up
    // real accounts there. Blocked before it leaves the browser, and the journey fails.
    const noProduction = (p: Page) =>
      p.route(/^https?:\/\/([^/]+\.)?getlogit\.app\//, (r) => {
        errors.push(`called production: ${r.request().method()} ${r.request().url()} (build with VITE_API_URL=${API})`);
        return r.abort("blockedbyclient");
      });
    await noProduction(page);

    // Pairwise "offline" mix: the LogIt server can't be reached while a workout is open.
    const variant = info.project.name === "default" ? null : info.project.name;
    if (info.project.metadata?.offline) {
      let inWorkout = false;
      page.on("framenavigated", (f) => {
        if (f === page.mainFrame()) inWorkout = new URL(f.url()).pathname.startsWith("/session");
      });
      await page.route((u) => u.href.startsWith(API), (r) => (inWorkout ? r.abort("internetdisconnected") : r.fallback()));
    }

    const read = async () => {
      const c = await page
        .evaluate(() => {
          const x = (window as unknown as { __cuj?: { taps: number; fields: Set<unknown>; chars: number; sheets: number } }).__cuj;
          return x ? { taps: x.taps, fields: x.fields.size, chars: x.chars, sheets: x.sheets } : { taps: 0, fields: 0, chars: 0, sheets: 0 };
        })
        .catch(() => ({ taps: 0, fields: 0, chars: 0, sheets: 0 }));
      return c;
    };
    let lastPageCounts = { taps: 0, fields: 0, chars: 0, sheets: 0 };
    const snapshot = async () => {
      const now = await read();
      // A reload resets the page counters: anything lower than last time means a fresh page.
      if (now.taps < lastPageCounts.taps || now.sheets < lastPageCounts.sheets) {
        for (const k of Object.keys(carried) as (keyof typeof carried)[]) carried[k] += lastPageCounts[k];
      }
      lastPageCounts = now;
      return {
        taps: carried.taps + now.taps,
        fields: carried.fields + now.fields,
        chars: carried.chars + now.chars,
        sheets: carried.sheets + now.sheets,
      };
    };

    let scrolls = 0;
    let n = 0;
    let lastTaps = 0;
    const steps: Effort["steps"] = [];
    const dir = path.join(OUT, variant ? `${slug(info.title)}--${variant}` : slug(info.title));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });

    const journey: Journey = {
      page,
      async step(name) {
        await page.waitForLoadState("networkidle").catch(() => {});
        // Screens slide in: wait for the motion to end so the screenshot shows what the lifter reads.
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
        const totals = await snapshot();
        // What's readable: a dialog that covers the whole screen hides the page behind it (the New food editor
        // over a list of online search results counted 300 words nobody can see).
        const words = await page.evaluate(() => {
          // Only what a sighted person reads: screen-reader-only text and live announcer regions aren't counted.
          const hide = document.createElement("style");
          hide.textContent = ".sr-only, [aria-live] { display: none !important }";
          document.head.append(hide);
          try {
          const full = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].filter((d) => {
            const r = d.getBoundingClientRect();
            return r.width >= innerWidth && r.height >= innerHeight;
          }).pop();
          return ((full ?? document.body).innerText.match(/\S+/g) ?? []).length;
          } finally { hide.remove(); }
        });
        if (process.env.AXE_JS) {
          // Local accessibility sweep (not in CI): axe on every journey step, results appended as JSON lines.
          await page.addScriptTag({ path: process.env.AXE_JS });
          const v = await page.evaluate(async () => (await (window as any).axe.run(document, { resultTypes: ["violations"] })).violations.map((x: any) => ({ id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.slice(0, 4).map((n: any) => ({ html: n.html.slice(0, 220), why: (n.failureSummary ?? "").slice(0, 200) })), count: x.nodes.length })));
          fs.appendFileSync(process.env.AXE_OUT!, JSON.stringify({ test: info.title, step: name, url: new URL(page.url()).pathname, v }) + "\n");
        }
        if (process.env.CUJ_DUMP) fs.writeFileSync(path.join(dir, `${String(steps.length + 1).padStart(2, "0")}-text.txt`), await page.evaluate(() => document.body.innerText));
        const file = path.join(dir, `${String(++n).padStart(2, "0")}-${slug(name)}.png`);
        await page.screenshot({ path: file });
        await info.attach(name, { path: file, contentType: "image/png" });
        steps.push({ name, url: new URL(page.url()).pathname, words, taps: totals.taps - lastTaps });
        lastTaps = totals.taps;
      },
      async tap(target) {
        if (others.length) await page.bringToFront();
        await target.waitFor({ state: "visible" });
        const offScreen = await target.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom > window.innerHeight || r.top < 0;
        });
        if (offScreen) scrolls++;
        await snapshot();
        await target.click();
      },
      allowFailures(...parts) {
        allowed.push(...parts);
      },
      noAccount(...parts) {
        serverOff = parts;
        allowed.push(API);
      },
      async phone(who, opts = {}) {
        // Irish unless the journey says otherwise ("en-US": a phone that starts in lb).
        const ctx = await browser.newContext({ ...devices["Pixel 5"], baseURL: PHONE_URL, locale: opts.locale ?? "en-IE" });
        others.push(ctx);
        const p = await ctx.newPage();
        guard(p, errors, allowed);
        await noProduction(p);
        let k = 0;
        return {
          page: p,
          // Front first: a page in the background gets no animation frames, and a click waits for two to
          // see that the target has stopped moving (it never does, on a busy machine).
          // A first-run tour can open late, over what they tap next; the client closes it, as a person would
          // (tours aren't what a coach journey is about).
          tap: async (target) => {
            await p.bringToFront();
            await target.waitFor({ state: "visible" });
            const tour = p.locator(".driver-popover").getByRole("button", { name: "Close" });
            if (await tour.isVisible()) {
              await tour.click();
              // That was what they meant to tap (closeTour).
              if (!(await target.isVisible())) return;
            }
            await target.click();
          },
          async step(name) {
            await p.waitForLoadState("networkidle").catch(() => {});
            // As the main page's steps: after the motion, so the picture is what they read.
            await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
            const file = path.join(dir, `${String(++n).padStart(2, "0")}-${slug(who)}-${String(++k).padStart(2, "0")}-${slug(name)}.png`);
            await p.screenshot({ path: file });
            await info.attach(`${who}: ${name}`, { path: file, contentType: "image/png" });
          },
        };
      },
      async effort() {
        const t = await snapshot();
        const screens = new Set(urls.map((u) => new URL(u).pathname)).size;
        return { ...t, screens, scrolls, maxWords: Math.max(0, ...steps.map((s) => s.words)), steps };
      },
    };

    await use(journey);
    for (const c of others) await c.close();

    const e = await journey.effort();
    fs.writeFileSync(path.join(dir, "effort.json"), JSON.stringify(e, null, 2));
    await info.attach("effort", { body: JSON.stringify(e, null, 2), contentType: "application/json" });
    // Budgets are for the usual phone; a small screen scrolls more by design.
    if (!variant) checkBudget(info, e);
    expect(errors, "console errors and failed requests during the journey").toEqual([]);
  },
});

/**
 * Fails a journey that costs more than its budget (tests/cuj/budgets.json). Raise a budget on purpose, in the PR.
 * Every number is exact except two, whose slack is written into budgets.json itself: scrolls (+3 over the
 * measured count: whether the next button is on screen depends on the rest bar sliding in, and on how fast the
 * machine is) and maxWords (+10: dates and times change the wording a little).
 */
function checkBudget(info: TestInfo, e: Effort) {
  const file = path.resolve("tests/cuj/budgets.json");
  const budgets = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, Partial<Record<keyof Effort, number>>>;
  const id = info.title.split(" ")[0];
  const b = budgets[id];
  if (!b) throw new Error(`No budget for ${id} in tests/cuj/budgets.json. This run cost: ${JSON.stringify({ ...e, steps: undefined })}`);
  for (const [k, max] of Object.entries(b)) {
    const v = e[k as keyof Effort] as number;
    expect(v, `${id} ${k}: ${v} is over the budget of ${max}. Make it easier, or raise the budget in the PR and say why.`).toBeLessThanOrEqual(max!);
  }
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export { expect };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * A date as the browser sees it (its own time zone), so journeys don't hard-code the week they were written.
 * `short`/`long` are regex sources for "7 Dec"/"Dec 7" and "7 December"/"December 7", either order.
 * "next monday" follows the coach's next-block rule: the Monday after today, a week on if today is Monday.
 */
export async function dayIn(page: Page, which: "today" | "next monday") {
  const { day, month, weekday, iso } = await page.evaluate((w) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    if (w === "next monday") d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
    const p = (n: number) => String(n).padStart(2, "0");
    return { day: d.getDate(), month: d.getMonth(), weekday: d.getDay(), iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` };
  }, which);
  const long = MONTHS[month]!, short = long.slice(0, 3), wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday]!;
  // \s, not a space: date formatting can put a non-breaking space between day and month.
  const either = (a: string | number, b: string | number) => `(${a}\\s${b}|${b}\\s${a})`;
  return { iso, day, month: short, short: either(day, short), long: either(day, long), weekdayDay: either(wd, day) };
}
