// Draws the /labs sharing image (1200x630) from the map on the built page, so it always matches the
// records in src/data/showcase. Run after a build, with the site being served:
//   node scripts/labs/share-image.mjs http://127.0.0.1:4391
import { chromium } from "playwright";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:4321";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await page.route("**/*.js", (r) => r.abort()); // keep the still map; the live one would replace it
await page.goto(`${base}/labs/`);
await page.evaluate(() => {
  const map = document.querySelector("[data-map-still]").outerHTML;
  // Laid over the page, because the page carries the font styles.
  document.body.insertAdjacentHTML("beforeend", `
    <div style="position:fixed;inset:0;z-index:99;background:#F7F6F4;overflow:hidden;color:#17161A">
        <div style="position:absolute;left:440px;top:18px;width:750px">${map}</div>
      <div style="position:absolute;left:52px;top:52px;font:800 26px 'Archivo Variable'">Red Oak Labs</div>
      <div style="position:absolute;left:48px;bottom:52px;width:390px;font:900 66px/0.98 'Archivo Variable';letter-spacing:-0.03em">More than a website.</div>
    </div>`);
  [...document.querySelectorAll("[data-map-still]")].at(-1).setAttribute("style", "display:block;width:100%;height:auto");
});
await page.evaluate(() => Promise.all(["800 26px 'Archivo Variable'", "900 66px 'Archivo Variable'", "400 14px 'Inter Variable'"].map((f) => document.fonts.load(f, "Red Oak"))));
await page.waitForTimeout(400);
await sharp(await page.screenshot()).resize(1200, 630).png({ palette: true, quality: 90 }).toFile("public/assets/labs/og.png");
await browser.close();
console.log("Wrote public/assets/labs/og.png");
