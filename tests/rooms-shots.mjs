/* The rooms, looked at on a phone.
   Renders the day, a verse, a chapter and the Lights shelf through
   api/page.js with the Qur'an API and the manifest stubbed, opens each at an
   iPhone 13's size in headless Chromium (the shell's CSS and JS served from
   the working tree, the fonts left to their fallbacks), and checks what a
   test on the HTML cannot: that no text sits under the dock or the top line
   at rest, that nothing scrolls sideways, that no script throws, that no type
   in the room's own text renders under 12 px, that the buttons are 46 px
   tall, that the page is light, and that the last line clears the dock. Then
   the dock and the sheet, at a desk's width with a mouse: the dock's pill
   slides to the door, the right door lights for each family of room, a sheet
   rises and closes on a pull, and under prefers-reduced-motion nothing slides.
   Since 18 December 2026 (the Atlas design) the rooms have no marks at the
   right edge, no numbered eyebrows, no vignette, no shader, no progress
   hairline, no hiding top line and no leaning buttons; those checks were
   removed with them, and the list is in /root/audit/handoff/atlas-F-assertions.md.
   Writes a screenshot of each page to tests/shots (or NOOR_SHOTS) for a pair
   of eyes.

   Run:  node tests/rooms-shots.mjs */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL(".", import.meta.url).pathname, "..");
process.chdir(ROOT);
const OUT = process.env.NOOR_SHOTS || "tests/shots";
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  PASS " + m); } else { fail++; console.log("  FAIL " + m); } };

globalThis.fetch = async (url) => {
  url = String(url);
  const json = j => ({ ok: true, json: async () => j });
  if (url.includes("/reels/index.json")) return json({ n: 1, written: "2026-09-08", cards: [
    { id: "verse-94-5-6", kind: "verse", slot: "morning", hook: "Qur'an 94:5-6", caption: "94:5-6\n\nsabr", reciter: "Mishary Rashid Alafasy", cover: true, video: "https://example.org/verse-94-5-6.mp4" } ] });
  const m = url.match(/\/ayah\/(\d+):(\d+)\//);
  if (m) return json({ data: [
    { text: m[2] === "5" ? "فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا" : "إِنَّ مَعَ ٱلْعُسْرِ يُسْرًۭا", edition: { identifier: "quran-uthmani" }, surah: { number: 94, name: "سورة الشرح", englishName: "Ash-Sharh", englishNameTranslation: "The Relief", numberOfAyahs: 8, revelationType: "Meccan" } },
    { text: m[2] === "5" ? "For indeed, with hardship [will be] ease." : "Indeed, with hardship [will be] ease.", edition: { identifier: "en.sahih" } } ] });
  if (url.includes("/api/illuminations")) return json({ date: "2026-09-09", category: "Timbuktu", title: "He called his 1,600 books the smallest library in the family",
    story: "When a Moroccan army took Timbuktu, its scholars were arrested, and in 1593 Ahmad Baba was taken in chains across the Sahara to Marrakesh.", detail: "Ahmad Baba · Timbuktu and Marrakesh, 1593 CE", id: "ahmad-baba-library-1593", src: "" });
  return { ok: false, status: 404, json: async () => ({}) };
};
const { render } = await import("../api/page.js");

const PAGES = [
  ["today", "today", {}, "/today"],
  ["verse", "verse", { ref: "94-5-6" }, "/verse/94-5-6"],
  ["path", "path", { n: "2" }, "/path/2"],
  ["light", "light", { id: "battle-of-badr-624" }, "/light/battle-of-badr-624"],
  ["lights", "lights", {}, "/light"]
];
const MIME = { css: "text/css", js: "text/javascript", jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml", json: "application/json" };
const br = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const ctx = await br.newContext({ ...devices["iPhone 13"], locale: "en-GB" });
const html = {};
for (const [name, kind, q] of PAGES) html[name] = (await render(kind, q, "noorcodex.com")).html;
await ctx.route("**/*", route => {
  const u = new URL(route.request().url());
  if (u.hostname !== "noorcodex.com") return route.abort();
  const hit = PAGES.find(p => p[3] === u.pathname);
  if (hit) return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html[hit[0]] });
  const file = path.join(ROOT, u.pathname.slice(1));
  if (/^\/(assets|reels)\//.test(u.pathname) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return route.fulfill({ status: 200, contentType: MIME[u.pathname.split(".").pop()] || "application/octet-stream", body: fs.readFileSync(file) });
  }
  return route.fulfill({ status: 404, body: "" });
});

for (const [name, , , urlPath] of PAGES) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto("https://noorcodex.com" + urlPath, { waitUntil: "load" });
  await page.waitForTimeout(1400);
  const m = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const bar = document.querySelector(".n2-bar").getBoundingClientRect();
    const top = document.querySelector(".n2-top").getBoundingClientRect();
    const first = document.querySelector(".n2-main");
    const texts = [...first.querySelectorAll("p,h1,h2,a,button,span,b,small")].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height && r.top < vh);
    /* a first screen's text must not sit under the floating dock, unless it is
       a read taller than the viewport, in which case what is under the dock
       at rest is only what the next scroll brings up */
    const tall = first.getBoundingClientRect().height > vh;
    const underBar = tall ? 0 : texts.filter(r => r.bottom > bar.top && r.top < bar.bottom).length;
    const underTop = texts.filter(r => r.top < top.bottom - 8 && r.bottom > top.top).length;
    const small = [...first.querySelectorAll("*")].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).display !== "none")
      .map(e => parseFloat(getComputedStyle(e).fontSize)).filter(x => x < 12).length;
    const btns = [...first.querySelectorAll(".x-btn")].map(b => b.getBoundingClientRect().height);
    return { tall, vw, vh, sideways: document.documentElement.scrollWidth > vw + 1, underBar, underTop, small, btnMin: btns.length ? Math.min(...btns) : 999,
      barH: bar.height, live: document.documentElement.classList.contains("n2-live"),
      bg: getComputedStyle(document.body).backgroundColor, scheme: getComputedStyle(document.documentElement).colorScheme,
      head: !!first.querySelector(".x-head, .x-title"),
      lit: (document.querySelector(".n2-bar a.n2-on") || {}).textContent || "" };
  });
  console.log("\n=== " + urlPath + " at " + m.vw + "x" + m.vh + " ===");
  ok(errors.length === 0, "no script threw" + (errors.length ? " (" + errors[0] + ")" : ""));
  ok(m.live, "the shell's script ran");
  ok(!m.sideways, "nothing scrolls sideways");
  ok(m.underBar === 0, "no text of the first screen sits under the dock (" + m.underBar + (m.tall ? ", a screen taller than the viewport" : "") + ")");
  ok(m.underTop === 0, "no text of the first screen sits under the top line (" + m.underTop + ")");
  ok(m.small === 0, "no type in the room's own text renders under 12 px (" + m.small + ")");
  ok(Math.round(m.btnMin) >= 46, "the buttons are at least 46 px tall (" + (m.btnMin === 999 ? "none on this page" : Math.round(m.btnMin)) + ")");
  ok(m.head, "the room opens with an Atlas head (x-head or x-title)");
  ok(m.bg === "rgb(237, 245, 245)" && m.scheme === "light", "the ground is the Atlas ground, rgb(237, 245, 245), colour-scheme light (" + m.bg + ")");
  console.log("  note  dock " + Math.round(m.barH) + " px · lit: " + (m.lit || "no door"));
  await page.screenshot({ path: path.join(OUT, "rooms-" + name + ".png") });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(900);
  const tail = await page.evaluate(() => {
    const bar = document.querySelector(".n2-bar").getBoundingClientRect();
    const foot = document.querySelector(".n2-foot").getBoundingClientRect();
    return { footClear: foot.bottom <= bar.top + 1 };
  });
  ok(tail.footClear, "at the end of the page the last line clears the dock");
  await page.screenshot({ path: path.join(OUT, "rooms-" + name + "-end.png") });
  await page.close();
}
await ctx.close();

console.log("\n=== the physics, under a mouse ===");
for (const reduced of [false, true]) {
  const c2 = await br.newContext({ viewport: { width: 1100, height: 800 }, hasTouch: false, reducedMotion: reduced ? "reduce" : "no-preference" });
  await c2.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.hostname !== "noorcodex.com") return route.abort();
    const hit = PAGES.find(p => p[3] === u.pathname);
    if (hit) return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html[hit[0]] });
    const file = path.join(ROOT, u.pathname.slice(1));
    if (/^\/(assets|reels)\//.test(u.pathname) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ status: 200, contentType: MIME[u.pathname.split(".").pop()] || "application/octet-stream", body: fs.readFileSync(file) });
    return route.fulfill({ status: 404, body: "" });
  });
  const page = await c2.newPage();
  await page.goto("https://noorcodex.com/today", { waitUntil: "load" });
  await page.waitForTimeout(900);
  const tag = reduced ? " (reduced motion)" : "";
  if (!reduced) {
    const before = await page.evaluate(() => document.querySelector(".n2-pill-bg").style.transform);
    await page.evaluate(() => NOOR2.bar("/quran"));
    await page.waitForTimeout(50);
    const after = await page.evaluate(() => ({ t: document.querySelector(".n2-pill-bg").style.transform, on: document.querySelector(".n2-bar a.n2-on").textContent.trim(), ease: getComputedStyle(document.querySelector(".n2-pill-bg")).transitionTimingFunction }));
    ok(before !== after.t && after.on === "Qur'an" && /linear\(|cubic-bezier/.test(after.ease), "the dock's pill slides to the door on the ease (" + after.on + ")");
    const doors = await page.evaluate(() => ["/verse/2-255", "/surah/2", "/verses", "/path/3", "/path", "/stories", "/kids", "/ask", "/"].map(p => { NOOR2.bar(p); const on = document.querySelector(".n2-bar a.n2-on"); return on ? on.textContent.trim() : "-"; }));
    ok(doors.join(",") === "Qur'an,Qur'an,Qur'an,Path,Path,Kids,Kids,Ask,Home", "a verse, a surah and the shelf light Qur'an; a chapter and the Path light Path; stories and kids light Kids (" + doors.join(",") + ")");
    const none = await page.evaluate(() => ["/dictionary/salah", "/today", "/light", "/light/x"].map(p => { NOOR2.bar(p); const on = document.querySelector(".n2-bar a.n2-on"); return on ? on.textContent.trim() : "-"; }));
    ok(none.join(",") === "-,-,-,-", "a word, the day and a Light light no door (" + none.join(",") + ")");
    await page.evaluate(() => NOOR2.sheet("<p><b>A sheet.</b></p><p>Pulled shut below.</p>"));
    await page.waitForTimeout(800);
    const sheet = page.locator(".n2-sheet");
    const sb = await sheet.boundingBox();
    ok(!!sb && sb.y < 800 && await page.locator(".n2-handle").count() === 1, "a sheet rises with its handle");
    ok(await page.evaluate(() => getComputedStyle(document.querySelector(".n2-sheet")).transitionTimingFunction.startsWith("linear(") || /cubic-bezier/.test(getComputedStyle(document.querySelector(".n2-sheet")).transitionTimingFunction)), "and the sheet rose on the ease");
    await page.mouse.move(sb.x + sb.width / 2, sb.y + 8); await page.mouse.down();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + 60, { steps: 4 }); await page.mouse.move(sb.x + sb.width / 2, sb.y + 140, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    ok(await page.locator(".n2-sheet-wrap").count() === 0, "and a pull past 80 px closes it");
  } else {
    await page.evaluate(() => NOOR2.bar("/quran"));
    const ease = await page.evaluate(() => [".n2-pill-bg", ".n2-bar", ".n2-top", ".n2-btn", ".x-btn", ".n2-toast"].map(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).transitionDuration : "0s"; }));
    ok(ease.every(d => /^0s/.test(d)), "reduced motion: the pill jumps, nothing slides (" + ease.join(" ") + ")" + tag);
  }
  await page.close(); await c2.close();
}
await br.close();
console.log("\nscreenshots in " + path.resolve(OUT));
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
