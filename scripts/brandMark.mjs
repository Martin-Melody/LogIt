// The LogIt mark: three weight plates stacked slightly off-centre in a 3/4 view, the top one in
// Plan Blue with the bar hole. This file is the one source for every app icon, splash image,
// notification icon and favicon in this repo; don't hand-edit the PNGs it makes.
//
// Two cuts of it:
// - MAIN, the mark itself (app icon, splash, store, website).
// - SMALL, fatter plates with a bigger step and hole, for 32 px and below (favicon, notification icon).
// And two treatments:
// - colour: the plates shaded in LogIt's greys, the top one blue;
// - one colour: depth from cuts between the plates instead of shades (Android's themed icon and
//   notification icon, single-ink printing).
//
// The same numbers are in packages/ui/src/Logo.svelte (on screen) and src/app.html (the app's
// own splash): change all three together.
//
// Used by apps/clients/logit-frontend/scripts/gen-app-assets.mjs (app icons, splash, notification
// icon) and scripts/gen-favicons.mjs (every web app's favicon).
import sharp from "sharp";

export const BG = "#0e0e10"; // launcher black; also res/values/ic_launcher_background.xml
const MID = "#5a6068", MUTED = "#8f959e", LIGHT = "#b4bac3", CHALK = "#e1e5eb";
export const PLAN_BLUE = "#00bcff"; // theme.css --info (dark)
const PLAN_BLUE_DARK = "#0090c8";
export { CHALK };

/** Plates bottom to top as [cx, cy] of the top face, in a 256 box centred on (128, 128). */
export const MAIN = { plates: [[119, 153], [137, 117], [121, 81]], rx: 80, ry: 25.6, th: 22, hole: [16, 5.12] };
export const SMALL = { plates: [[114, 156], [142, 113], [118, 70]], rx: 84, ry: 28, th: 30, hole: [22, 7.5] };
/** [top face, side] per plate, bottom to top. */
export const ON_DARK = [[MUTED, MID], [LIGHT, MUTED], [PLAN_BLUE, PLAN_BLUE_DARK]];

/** "LogIt" in Inter Bold at 34 px (letter-spacing -0.025em), as outlines, its own box at 0,0. */
export const WORDMARK = {
  w: 77.32,
  h: 32.07,
  d: "M15.74 24.74L0 24.74L0 0L5.06 0L5.06 20.54L15.74 20.54L15.74 24.74ZM26.56 25.10L26.56 25.10Q23.77 25.10 21.73 23.90Q19.69 22.69 18.58 20.54Q17.48 18.39 17.48 15.54L17.48 15.54Q17.48 12.65 18.58 10.50Q19.69 8.35 21.73 7.15Q23.77 5.94 26.56 5.94L26.56 5.94Q29.36 5.94 31.40 7.15Q33.43 8.35 34.54 10.50Q35.64 12.65 35.64 15.54L35.64 15.54Q35.64 18.39 34.54 20.54Q33.43 22.69 31.40 23.90Q29.36 25.10 26.56 25.10ZM26.56 21.18L26.56 21.18Q27.89 21.18 28.78 20.44Q29.68 19.71 30.13 18.42Q30.58 17.13 30.58 15.52L30.58 15.52Q30.58 13.88 30.13 12.60Q29.68 11.32 28.78 10.59Q27.89 9.86 26.56 9.86L26.56 9.86Q25.23 9.86 24.34 10.59Q23.45 11.32 23.01 12.60Q22.56 13.88 22.56 15.52L22.56 15.52Q22.56 17.13 23.01 18.42Q23.45 19.71 24.34 20.44Q25.23 21.18 26.56 21.18ZM46.51 32.07L46.51 32.07Q44.19 32.07 42.46 31.48Q40.73 30.90 39.65 29.87Q38.58 28.84 38.16 27.53L38.16 27.53L42.44 26.33Q42.68 26.84 43.17 27.33Q43.66 27.82 44.47 28.14Q45.28 28.46 46.48 28.46L46.48 28.46Q48.39 28.46 49.47 27.58Q50.56 26.71 50.56 24.87L50.56 24.87L50.56 21.45L50.18 21.45Q49.85 22.20 49.22 22.89Q48.59 23.59 47.57 24.03Q46.54 24.47 45.03 24.47L45.03 24.47Q42.94 24.47 41.23 23.49Q39.52 22.51 38.50 20.50Q37.48 18.49 37.48 15.42L37.48 15.42Q37.48 12.29 38.52 10.18Q39.55 8.07 41.27 7.01Q42.99 5.94 45.05 5.94L45.05 5.94Q46.61 5.94 47.67 6.47Q48.74 6.99 49.39 7.78Q50.05 8.57 50.38 9.30L50.38 9.30L50.59 9.30L50.59 6.18L55.49 6.18L55.49 24.59Q55.49 27.09 54.34 28.75Q53.18 30.41 51.16 31.24Q49.13 32.07 46.51 32.07ZM46.59 20.69L46.59 20.69Q47.87 20.69 48.76 20.05Q49.65 19.42 50.11 18.24Q50.58 17.05 50.58 15.39L50.58 15.39Q50.58 13.75 50.11 12.52Q49.65 11.29 48.76 10.61Q47.87 9.93 46.59 9.93L46.59 9.93Q45.28 9.93 44.39 10.63Q43.51 11.34 43.05 12.57Q42.59 13.80 42.59 15.39L42.59 15.39Q42.59 17.02 43.05 18.20Q43.51 19.39 44.40 20.04Q45.30 20.69 46.59 20.69ZM59.01 0L64.07 0L64.07 24.74L59.01 24.74L59.01 0ZM65.80 6.18L76.80 6.18L76.80 9.98L65.80 9.98L65.80 6.18ZM68.35 19.74L68.35 1.76L73.33 1.76L73.33 19.31Q73.33 20.19 73.72 20.61Q74.11 21.03 75.03 21.03L75.03 21.03Q75.31 21.03 75.82 20.96Q76.34 20.88 76.60 20.82L76.60 20.82L77.32 24.55Q76.49 24.80 75.66 24.90Q74.84 25 74.10 25L74.10 25Q71.31 25 69.83 23.64Q68.35 22.28 68.35 19.74L68.35 19.74Z",
};

/** Tight boxes round each cut, for lockups and small icons. */
export const TIGHT = "36 52 184 152";
export const TIGHT_SMALL = "26 38 204 180";
/** Android draws 72 of an adaptive icon's 108 dp; in the 256 box that's this middle square. */
const VISIBLE = "42.67 42.67 170.67 170.67";
/** The mark's scale in the 108 dp icon so every corner stays inside the 66 dp safe circle. */
const SAFE = 0.74;

const side = ([cx, cy], g) => `M${cx - g.rx} ${cy}V${cy + g.th}A${g.rx} ${g.ry} 0 0 0 ${cx + g.rx} ${cy + g.th}V${cy}Z`;
const outline = ([cx, cy], g) =>
  `M${cx - g.rx} ${cy}A${g.rx} ${g.ry} 0 0 1 ${cx + g.rx} ${cy}V${cy + g.th}A${g.rx} ${g.ry} 0 0 1 ${cx - g.rx} ${cy + g.th}Z`;
/** The front edge of the top face, stopping short of the sides so it doesn't nick the outline. */
function faceLine([cx, cy], g) {
  const a = (22 * Math.PI) / 180, dx = g.rx * Math.cos(a), y = cy + g.ry * Math.sin(a);
  return `M${(cx - dx).toFixed(2)} ${y.toFixed(2)}A${g.rx} ${g.ry} 0 0 0 ${(cx + dx).toFixed(2)} ${y.toFixed(2)}`;
}

export function colourBody(g = MAIN, colours = ON_DARK) {
  const plates = g.plates
    .map((p, i) => `<path d="${side(p, g)}" fill="${colours[i][1]}"/><ellipse cx="${p[0]}" cy="${p[1]}" rx="${g.rx}" ry="${g.ry}" fill="${colours[i][0]}"/>`)
    .join("");
  const [cx, cy] = g.plates.at(-1);
  return `${plates}<ellipse cx="${cx}" cy="${cy}" rx="${g.hole[0]}" ry="${g.hole[1]}" fill="${BG}"/>`;
}

/** One colour: cuts round each upper plate and through the hole are real gaps (transparent). */
export function monoBody(ink, g = MAIN) {
  const small = g === SMALL, gap = small ? 11 : 8;
  const parts = g.plates.map((p, i) =>
    (i ? `<path d="${outline(p, g)}" fill="none" stroke="#000" stroke-width="${2 * gap}" stroke-linejoin="round"/>` : "") +
    `<path d="${outline(p, g)}" fill="#fff"/>` +
    (!small && i === g.plates.length - 1 ? `<path d="${faceLine(p, g)}" fill="none" stroke="#000" stroke-width="${gap}" stroke-linecap="round"/>` : ""),
  );
  const [cx, cy] = g.plates.at(-1);
  parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${g.hole[0] + gap / 2}" ry="${g.hole[1] + gap / 3}" fill="#000"/>`);
  return `<mask id="cut" maskUnits="userSpaceOnUse" x="-64" y="-64" width="384" height="384"><rect x="-64" y="-64" width="384" height="384" fill="#000"/>${parts.join("")}</mask><rect width="256" height="256" fill="${ink}" mask="url(#cut)"/>`;
}

const scaled = (body, s) => `<g transform="translate(${128 * (1 - s)} ${128 * (1 - s)}) scale(${s})">${body}</g>`;
const svg = (size, viewBox, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}">${body}</svg>`;
export const render = (s) => sharp(Buffer.from(s)).png().toBuffer();

/** Adaptive icon foreground: the full 108 dp canvas, transparent round the mark. */
export const launcherForeground = (size) => render(svg(size, "0 0 256 256", scaled(colourBody(), SAFE)));
/** Android 13+ themed icon: white one-colour cut on the full 108 dp canvas (the system tints it). */
export const launcherMonochrome = (size) => render(svg(size, "0 0 256 256", scaled(monoBody("#fff"), SAFE)));
/** Full-bleed icon (legacy launcher icons, Play Store): the mark on launcher black. */
export const iconOnBlack = (size, s = SAFE) => render(svg(size, VISIBLE, `<rect x="0" y="0" width="256" height="256" fill="${BG}"/>${scaled(colourBody(), s)}`));
/** Status-bar icon: white small cut inside a 24 dp box with 2 dp of padding. */
export const notificationIcon = (size) => render(svg(size, "5.6 5.6 244.8 244.8", monoBody("#fff", SMALL)));
/** Browser tab: the small cut on its own black tile so it shows on light and dark tab bars. */
export const faviconSvg = (size) => svg(size, "0 0 256 256", `<rect width="256" height="256" rx="56" fill="${BG}"/>${scaled(colourBody(SMALL), 0.82)}`);
/** The mark alone on a transparent ground, cropped tight, `width` px wide (feature graphic, og image). */
export const markTight = (width) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round((width * 152) / 184)}" viewBox="${TIGHT}">${colourBody()}</svg>`;

/** Android 11 and older splash: the name alone, centred, `wordPx` wide on a `size` square of launcher black. */
export function wordSplash(size, wordPx) {
  const s = wordPx / WORDMARK.w;
  const x = (size - wordPx) / 2, y = (size - WORDMARK.h * s) / 2;
  return render(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${BG}"/><path transform="translate(${x} ${y}) scale(${s})" d="${WORDMARK.d}" fill="${CHALK}"/></svg>`,
  );
}

export const backgroundFill = (size) => sharp({ create: { width: size, height: size, channels: 4, background: BG } }).png().toBuffer();
