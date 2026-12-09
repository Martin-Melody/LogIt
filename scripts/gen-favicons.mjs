// Writes the LogIt mark (scripts/brandMark.mjs) out as every web app's favicon.png, and as
// scripts/brand-mark.png for anything that wants a ready-made raster. Don't hand-edit these,
// re-run this instead.
//
//   node scripts/gen-favicons.mjs
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { faviconSvg, render } from "./brandMark.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

// Tabs show favicons at 16–32 px: the small cut on its own black tile, so it shows on any tab bar.
const png = await render(faviconSvg(512));

const targets = [
  "scripts/brand-mark.png",
  "apps/clients/logit-frontend/src/lib/assets/favicon.png",
  "apps/clients/logit-web/static/favicon.png",
  "apps/clients/website/static/favicon.png",
];

for (const t of targets) {
  await writeFile(join(root, t), png);
  console.log("wrote", t);
}
