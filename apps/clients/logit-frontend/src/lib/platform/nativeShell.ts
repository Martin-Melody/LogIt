import { Capacitor, registerPlugin } from "@capacitor/core";

const AppSettings = registerPlugin<{ setWindowBackground(o: { color: string }): Promise<void> }>("AppSettings");

let didSetup = false;

/**
 * Native-only shell wiring: dismiss the splash screen once the web layer is up,
 * keep the status bar styled to match the current theme, and make the Android
 * hardware back button behave (navigate back, exit at the root).
 *
 * Safe to call on web — it no-ops. Called from appInit() once the app's splash is gone.
 */
export async function setupNativeShell(): Promise<void> {
  if (didSetup) return;
  didSetup = true;

  if (!Capacitor.isNativePlatform()) return;

  await Promise.allSettled([syncStatusBar(), hideSplash(), wireBackButton(), wireAppLinks()]);
}

async function hideSplash(): Promise<void> {
  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    // Normally already hidden by startWebSplash (lib/platform/splash.ts) at the start of startup;
    // this is the backstop if that didn't run.
    await SplashScreen.hide({ fadeOutDuration: 150 });
  } catch {
    // plugin not present / already hidden
  }
}

async function syncStatusBar(): Promise<void> {
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");

    const apply = async (dark: boolean) => {
      // Style.Dark = light text (for dark backgrounds), Style.Light = dark text.
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
      if (Capacitor.getPlatform() === "android") {
        // Dark value is --background from layout.css (oklch 0.145 0.01 260).
        await StatusBar.setBackgroundColor({ color: dark ? "#080A0E" : "#FFFFFF" });
        // Behind the navigation bar too (it was launcher black for the splash, MainActivity).
        await AppSettings.setWindowBackground({ color: dark ? "#080A0E" : "#FFFFFF" }).catch(() => {});
      }
    };

    const isDark = () => document.documentElement.classList.contains("dark");
    await apply(isDark());

    // mode-watcher toggles `.dark` on <html>; follow it.
    const observer = new MutationObserver(() => void apply(isDark()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
  } catch {
    // plugin not present
  }
}

async function wireBackButton(): Promise<void> {
  try {
    const { App } = await import("@capacitor/app");
    const { handleBack } = await import("$lib/components/sheet/sheet");
    const { takeEdgeSwipe, watchEdgeSwipes } = await import("$lib/platform/edgeSwipe");
    watchEdgeSwipes();
    await App.addListener("backButton", ({ canGoBack }) => {
      // A swipe on a set row that started at the screen edge, which Android read as back.
      if (takeEdgeSwipe()) return;
      // An open sheet or dialog closes first, newest first; then the previous screen.
      if (handleBack()) return;
      if (canGoBack) {
        window.history.back();
      } else {
        void App.exitApp();
      }
    });
  } catch {
    // plugin not present
  }
}

/** Where a link that opened the app should go, or null to ignore it. */
export function routeForAppLink(url: string): string | null {
  // A shared algorithm: logit://a?c=logit-alg1:… or https://getlogit.app/a#logit-alg1:…
  const code = url.match(/logit-alg1:[A-Za-z0-9_-]+/)?.[0];
  if (code) return `/settings/progression?algorithmCode=${encodeURIComponent(code)}`;
  // A friend's invite: logit://f?c=logit-fr1:… or https://getlogit.app/f#logit-fr1:…
  const invite = url.match(/logit-fr1:[a-z0-9]+(?::[A-Za-z0-9_-]+)?/)?.[0];
  if (invite) return `/social/invite?c=${encodeURIComponent(invite)}`;
  // A group's link: logit://g?c=logit-gr1:… or https://getlogit.app/g#logit-gr1:…
  const group = url.match(/logit-gr1:[a-z0-9]+(?::[A-Za-z0-9_-]+)?/)?.[0];
  if (group) return `/groups/join?c=${encodeURIComponent(group)}`;
  // A coach's link opened in the app (mock-up C2): logit://c/<code> from the web page's QR or "Open in LogIt",
  // or the web address itself. The coach-code screen takes it from there, workouts and plan untouched.
  const coach = url.match(/^(?:logit:\/\/c\/|https:\/\/app\.getlogit\.app\/c\/)([A-Za-z0-9-]{4,})\/?(?:[?#].*)?$/);
  if (coach) return `/onboarding/coach?code=${encodeURIComponent(coach[1]!.toUpperCase())}`;
  // A profile or post on the web (canvas W1–W3): https://getlogit.app/@ava[/p/<id>], or the
  // website's "Open in LogIt" (logit://u/ava[/p/<id>]).
  const web = url.match(/^(?:https:\/\/getlogit\.app\/@|logit:\/\/u\/)([A-Za-z0-9_.-]+)(?:\/p\/([0-9a-f-]{36}))?\/?(?:[?#].*)?$/);
  if (web) return web[2] ? `/social/post/${web[2]}` : `/social/${encodeURIComponent(web[1].toLowerCase())}`;
  // A forum post or a tag on the web (canvas F4): getlogit.app/forum/<slug>-<id8>, getlogit.app/t/<tag>.
  // The thread screen looks a web address up by its slug.
  const page = url.match(/^https:\/\/getlogit\.app\/(forum|t)\/([^/?#]+)\/?(?:[?#].*)?$/);
  if (page) return page[1] === "forum" ? `/social/forum/${page[2]}` : `/social/tag/${page[2]}`;
  return null;
}

async function wireAppLinks(): Promise<void> {
  try {
    const { App } = await import("@capacitor/app");
    const { goto } = await import("$app/navigation");
    const open = (url: string | undefined) => {
      const route = url ? routeForAppLink(url) : null;
      if (route) void goto(route);
    };
    open((await App.getLaunchUrl())?.url);
    await App.addListener("appUrlOpen", ({ url }) => open(url));
    // A CSV shared from another app opens the import screen (before onboarding is done, the
    // launch redirect keeps the welcome screen and the file waits for it).
    const { onFileShared } = await import("./sharedFile");
    onFileShared(() => void goto(`/settings/import?shared=${Date.now()}`));
  } catch {
    // plugin not present
  }
}
