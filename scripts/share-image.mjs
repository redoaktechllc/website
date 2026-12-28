// Draws the default sharing image (1200x630), the picture Facebook, LinkedIn and texts show for a link.
// It borrows the logo, headline and prompt example from the homepage, so it matches the site.
//   node scripts/share-image.mjs https://www.redoakllc.tech
// After changing the picture, raise the ?v= number on shareImage in src/lib/site.ts so apps fetch it again.
import { chromium } from "playwright";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:4321";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
await page.goto(base, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const headline = document.querySelector("h1").textContent.trim();
  // The example card: the nearest rounded, white box around its title.
  let card = [...document.querySelectorAll("main *")].find((e) => e.children.length === 0 && e.textContent.trim() === "Watch a prompt get better");
  while (card && !(getComputedStyle(card).backgroundColor === "rgb(255, 255, 255)" && parseFloat(getComputedStyle(card).borderRadius) > 8)) card = card.parentElement;
  if (!card) throw new Error("Prompt example not found on the homepage");
  document.body.insertAdjacentHTML("beforeend", `
    <div id="share" style="position:fixed;inset:0;z-index:9999;overflow:hidden;color:#17161A;background:#F7F6F4;
      background-image:linear-gradient(#17161a0a 1px,transparent 1px),linear-gradient(90deg,#17161a0a 1px,transparent 1px);background-size:40px 40px">
      <div style="position:absolute;inset:0 0 auto;height:96px;background:#161419">
        <img src="/assets/logo-wordmark.png" style="position:absolute;left:56px;top:30px;height:36px;width:auto;max-width:none">
      </div>
      <h2 style="position:absolute;left:54px;top:146px;width:600px;margin:0;font:900 68px/1 'Archivo Variable';letter-spacing:-0.035em">${headline}</h2>
      <div style="position:absolute;left:56px;bottom:44px;font:600 25px 'Inter Variable';color:#C10E2B">One-on-one AI coaching, in plain English.</div>
      <div id="share-card" style="position:absolute;left:684px;top:132px;width:464px"></div>
    </div>`);
  const copy = card.cloneNode(true);
  copy.style.cssText += ";width:464px;max-width:none;margin:0;opacity:1;transform:none";
  document.querySelector("#share-card").append(copy);
});
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
await sharp(await page.screenshot()).resize(1200, 630).png({ palette: true, quality: 90 }).toFile("public/assets/og.png");
await browser.close();
console.log("Wrote public/assets/og.png");
