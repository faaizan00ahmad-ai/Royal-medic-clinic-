// Builds the app icon and splash images (assets/) from the site's shield logo (src/app/icon.svg).
// `npm run assets` then turns them into every Android size with @capacitor/assets.
import sharp from "sharp";
import { readFileSync, mkdirSync } from "node:fs";

const navy = "#17335b";
const shield = readFileSync(new URL("../../src/app/icon.svg", import.meta.url));
mkdirSync(new URL("../assets/", import.meta.url), { recursive: true });
const out = (f) => new URL(`../assets/${f}`, import.meta.url).pathname;

const logo = async (h) => sharp(shield, { density: 600 }).resize({ height: h }).png().toBuffer();
const canvas = (size, bg) => sharp({ create: { width: size, height: size, channels: 4, background: bg } });

// Full icon (legacy launchers): shield on navy.
await canvas(1024, navy)
  .composite([{ input: await logo(700) }])
  .png()
  .toFile(out("icon-only.png"));
// Adaptive icon: shield in the safe zone on a transparent foreground, navy background.
await canvas(1024, { r: 0, g: 0, b: 0, alpha: 0 })
  .composite([{ input: await logo(560) }])
  .png()
  .toFile(out("icon-foreground.png"));
await canvas(1024, navy).png().toFile(out("icon-background.png"));
// Splash: shield in the middle of a navy screen.
for (const f of ["splash.png", "splash-dark.png"])
  await canvas(2732, navy)
    .composite([{ input: await logo(640) }])
    .png()
    .toFile(out(f));
console.log("assets ready");
