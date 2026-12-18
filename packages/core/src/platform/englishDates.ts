/** The app's words are English, so its dates are too: a phone set to Polish wrote "Then Full Body C śr., 23 gru"
 * (round 31, Marta). English-language phones keep their own region's formats.
 * shortcut: sets the default locale of Date/Intl date formatting in one place instead of at ~150 call sites, remove when the app is translated. */
export function useEnglishDates(tag: string = globalThis.navigator?.languages?.[0] ?? globalThis.navigator?.language ?? "en-IE"): void {
  if (/^en\b/i.test(tag)) return;
  const fallback = "en-GB"; // day first, 24-hour: what most non-English regions expect
  for (const m of ["toLocaleDateString", "toLocaleTimeString", "toLocaleString"] as const) {
    const orig = Date.prototype[m];
    Date.prototype[m] = function (this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return orig.call(this, locales ?? fallback, options);
    };
  }
  Intl.DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
    construct: (t, [l, o]) => new t(l ?? fallback, o),
    apply: (t, _this, [l, o]) => t(l ?? fallback, o),
  });
}
