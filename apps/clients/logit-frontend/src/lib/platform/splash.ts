import { Capacitor } from "@capacitor/core";

// LogIt's own splash (#splash in src/app.html) and its script's two calls.
declare global {
  interface Window {
    logitSplash?: { go(): void; ready(gone?: () => void): void };
  }
}

/**
 * Hands over from Android's splash to the app's own: Android's shows the name alone, the app's
 * draws the same name in the same spot and drops the plates in above it while the app loads.
 * Call once the local database is open: on a first launch that takes a few seconds, and the
 * animation would slow it down, so Android's still splash covers it. Later launches start the
 * animation from app.html as soon as the page loads, and this only hides an already-hidden splash.
 */
export function startWebSplash(): void {
  if (typeof window === "undefined" || !Capacitor.isNativePlatform()) return;
  // From the next launch on, app.html starts the animation straight away (no-op if it already has).
  try {
    localStorage.setItem("logit.splashEarly", "1");
  } catch {
    /* storage unavailable: keep starting here */
  }
  window.logitSplash?.go();
  void import("@capacitor/splash-screen")
    .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 150 }))
    .catch(() => {}); // plugin not present / already hidden
  // Launcher black behind the status bar while the splash is up; nativeShell.ts sets the app's after.
  void import("@capacitor/status-bar")
    .then(({ StatusBar, Style }) =>
      Promise.all([StatusBar.setStyle({ style: Style.Dark }), StatusBar.setBackgroundColor({ color: "#0E0E10" })]),
    )
    .catch(() => {}); // plugin not present
}

/**
 * The app has drawn: the blue plate spins down flat and the splash fades into the app (straight
 * away in a browser, with reduced motion, or if startup failed before startWebSplash). Resolves
 * once it's gone. Safe to call more than once.
 */
export function finishWebSplash(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.logitSplash) return resolve();
    window.logitSplash.ready(resolve);
  });
}
