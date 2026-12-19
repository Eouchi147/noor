/* NOOR · the Atlas, held as a whole.
   ------------------------------------------------------------------
   On 18 December 2026 the owner chose the Atlas design and asked for the whole
   site to be redone in it. The page-by-page suites (home2, rooms, dictionary2,
   skin, menu, ask, e2e ...) hold each page to its own particulars. This file
   holds what is true of the whole house at once, so a page nobody opened
   cannot quietly drift back:

     THE FILES   no page links the night (noor2-night.css, noor2-legible.css) or
                 carries an n2-night class; the cache busters agree
                 (scripts/check-versions.py); the old rooms' colour turn is
                 finished and a second run changes nothing (atlas-turn --check).
     THE DOCK    five doors, Home, Ask, Qur'an, Path, Kids, in that order, on a
                 sample of every family of page, with the right one lit (the
                 encyclopedia, the Lights and the people are no door and light
                 none), floating a hand above the bottom edge, and never over
                 the page's last line.
     THE GROUND  no dark surface: on a sample of pages no opaque painted
                 background darker than a quarter luminance covers more than
                 three percent of the first three screens.
     THE ARC     the Salah sun arc on /pillars runs alone: no control of any kind
                 inside it, five prayers in their order, the sun moves of itself
                 and stands still under reduced motion.
     THE HELPER  the masjid session helper reaches a plan from its first screen,
                 with no error, from a phone.

   Needs a server with clean URLs for the last two sections' neighbours; the
   file serves the repository itself (python3 -m http.server) unless NOOR_BASE
   names one, and uses ".html" addresses, which both kinds of server answer.

   Run:  node tests/atlas.mjs */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };

/* ------------------------------------------------------------ the files */
console.log('\n=== 1. the files ===');
{
  const SKIP = new Set(['node_modules', '.git', 'tests', 'tools', 'build', 'node', '.build-src', '.github']);
  const pages = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name) || (d === '.' && /^admin/.test(e.name))) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'admin') walk(p); } else if (e.name.endsWith('.html')) pages.push(p); } };
  walk('.');
  const night = pages.filter(f => /noor2-night\.css|noor2-legible\.css/.test(fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')));
  ok(pages.length > 600 && night.length === 0, 'no page of the ' + pages.length + ' links the night sheet or the dark legibility floor' + (night.length ? ' → ' + night.slice(0, 4).join(', ') : ''));
  const nclass = pages.filter(f => /<html[^>]*class="[^"]*n2-night/.test(fs.readFileSync(f, 'utf8')));
  ok(nclass.length === 0, 'and none sets n2-night on its html element' + (nclass.length ? ' → ' + nclass.slice(0, 4).join(', ') : ''));
  const loads = ['noor-fx.js', 'assets/noor2.js', 'api/page.js', 'sw.js'].filter(f => /noor2-night\.css|noor2-legible\.css/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
  ok(loads.length === 0, 'nor does the house layer, the shell script, the room renderer or the service worker name it in code (' + (loads.join(', ') || 'none') + ')');
  const cv = spawnSync('python3', ['scripts/check-versions.py'], { encoding: 'utf8' });
  ok(cv.status === 0, 'scripts/check-versions.py passes: ' + (cv.stdout || '').trim().split('\n').pop());
  const at = spawnSync('python3', ['scripts/atlas-turn.py', '--check'], { encoding: 'utf8' });
  ok(at.status === 0 && /atlas-turn: \d+ targets read, 0 would change/.test(at.stdout || ''), 'scripts/atlas-turn.py is idempotent: a second run would change nothing (' + ((at.stdout || '').split('\n')[0]) + ')');
  const pk = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  ok(/atlas-turn\.py assets\/tw\.css/.test(pk.scripts.css), 'npm run css ends with atlas-turn, so a rebuilt tw.css is turned again');
}

/* ------------------------------------------------------------ the browser */
let server = null;
const PORT = 8767;
const listening = p => new Promise(r => { const s = net.createConnection(p, '127.0.0.1'); s.once('connect', () => { s.end(); r(true); }); s.once('error', () => r(false)); });
let BASE = process.env.NOOR_BASE || '';
if (!BASE) {
  if (!(await listening(PORT))) {
    server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await listening(PORT)); i++) await new Promise(r => setTimeout(r, 150));
  }
  BASE = 'http://127.0.0.1:' + PORT;
}
let chromium = null;
try { ({ chromium } = await import('playwright')); } catch (e) { console.log('  playwright is not installed; the browser checks are skipped'); }
if (chromium) {
  const br = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  const errors = [];
  const open = async (url, opts = {}) => {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, opts));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errors.push(url + ': ' + e.message));
    await pg.goto(BASE + url, { waitUntil: 'load' });
    await pg.waitForSelector('.n2-bar', { timeout: 8000 }).catch(() => {});
    await pg.waitForTimeout(1400);
    return { ctx, pg };
  };

  console.log('\n=== 2. the dock, on every family of page ===');
  const FAMILIES = [
    ['Home', '/index.html', 'Home'], ['Ask', '/ask.html', 'Ask'], ['the Mushaf', '/quran.html', "Qur'an"],
    ['the Little Codex', '/kids.html', 'Kids'], ['a kids\' game', '/kids/echo.html', 'Kids'],
    ['the Hall of Stories', '/stories/index.html', 'Kids'],
    ['a prophets room', '/prophets.html', ''], ['the encyclopedia', '/dictionary.html', ''], ['a word', '/dictionary/salah.html', ''],
    ['the masjid room', '/masjid/index.html', '']
  ];
  for (const [name, url, lit] of FAMILIES) {
    const { ctx, pg } = await open(url);
    const d = await pg.evaluate(() => {
      const nav = document.querySelector('.n2-bar'), r = nav && nav.getBoundingClientRect();
      const foot = [...document.querySelectorAll('main *')].map(e => e.getBoundingClientRect()).filter(b => b.height > 0).reduce((a, b) => Math.max(a, b.bottom + scrollY), 0);
      return { n: document.querySelectorAll('.n2-bar').length, doors: nav ? [...nav.querySelectorAll('a')].map(a => a.textContent.trim()) : [], hrefs: nav ? [...nav.querySelectorAll('a')].map(a => a.getAttribute('href')) : [],
        on: nav ? [...nav.querySelectorAll('a.n2-on')].map(a => a.textContent.trim()) : [], cur: nav ? [...nav.querySelectorAll('a[aria-current]')].length : 0,
        gap: r ? innerHeight - r.bottom : -1, h: r ? r.height : 0, w: r ? r.width : 0, docH: document.documentElement.scrollHeight, foot,
        pad: parseFloat(getComputedStyle(document.body).paddingBottom) };
    });
    ok(d.n === 1 && d.doors.join(',') === "Home,Ask,Qur'an,Path,Kids" && d.hrefs.join(' ') === '/ /ask /quran /path /kids', name + ': one dock, five doors in order Home, Ask, Qur\'an, Path, Kids');
    ok(d.on.join() === lit && d.cur === (lit ? 1 : 0), name + ': ' + (lit ? lit + ' is the lit door' : 'no door is lit (it belongs to none)') + ' (' + (d.on.join() || 'none') + ')');
    ok(d.gap >= 8 && d.gap <= 28 && d.h >= 56 && d.h <= 80, name + ': the dock floats ' + Math.round(d.gap) + ' px above the edge, ' + Math.round(d.h) + ' px tall');
    ok(d.pad >= d.h + d.gap - 2 || d.docH - d.foot >= d.h + d.gap, name + ': room is kept for it, so it never covers the last line (' + Math.round(d.pad) + ' px padding)');
    await ctx.close();
  }
  { /* at a desktop width it stays a centred floating pill */
    const { ctx, pg } = await open('/index.html', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
    const d = await pg.evaluate(() => { const r = document.querySelector('.n2-bar').getBoundingClientRect(); return { c: Math.abs((r.left + r.right) / 2 - innerWidth / 2), w: r.width, gap: innerHeight - r.bottom }; });
    ok(d.c < 2 && d.w < 700 && d.gap >= 8, 'at 1280 the dock is a centred floating pill (' + Math.round(d.w) + ' px wide)');
    await ctx.close();
  }

  console.log('\n=== 3. no dark surface ===');
  const DARKS = ['/index.html', '/ask.html', '/quran.html', '/kids.html', '/prophets.html', '/allah.html', '/dictionary.html', '/dictionary/salah.html', '/mizan.html',
    '/pillars.html', '/masjid/helper.html', '/madrasa.html', '/stories/index.html', '/hajj.html', '/ramadan.html', '/soul.html', '/legal.html', '/404.html'];
  for (const url of DARKS) {
    const { ctx, pg } = await open(url);
    const d = await pg.evaluate(() => {
      const H = innerHeight * 3, W = innerWidth; let dark = 0; const who = [];
      for (const e of document.querySelectorAll('body *')) {
        const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') continue;
        const c = (s.backgroundColor.match(/[\d.]+/g) || []).map(Number); if (c.length < 3 || (c.length > 3 && c[3] < .98)) continue;
        const y = (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) / 255; if (y >= .25) continue;
        const r = e.getBoundingClientRect(), top = Math.max(0, r.top + scrollY), bot = Math.min(H, r.bottom + scrollY), w = Math.min(W, r.right) - Math.max(0, r.left);
        if (bot > top && w > 0 && r.height > 24) { dark += (bot - top) * w; who.push((e.id ? '#' + e.id : e.className || e.tagName).toString().slice(0, 30)); }
      }
      return { share: dark / (H * W), who: who.slice(0, 3), scheme: getComputedStyle(document.documentElement).colorScheme };
    });
    ok(d.share < .03 && d.scheme === 'light', url + ': ' + (d.share * 100).toFixed(1) + '% of the first three screens is a dark surface, colour-scheme ' + d.scheme + (d.share >= .03 ? ' (' + d.who.join(', ') + ')' : ''));
    await ctx.close();
  }

  console.log('\n=== 4. the Salah arc runs alone ===');
  {
    const { ctx, pg } = await open('/pillars.html#salah');
    const a = await pg.evaluate(() => {
      const arc = document.getElementById('salarc');
      const pills = [...arc.querySelectorAll('.sal-pill')].map(p => p.textContent.trim());
      const ctl = arc.querySelectorAll('button,input,select,textarea,a[href],[role="button"],[role="slider"],[tabindex],[contenteditable]').length;
      return { pills, ctl, imgs: arc.querySelectorAll('img.sk').length, sky: [...arc.querySelectorAll('img.sk')].map(i => i.getAttribute('src')), canvas: arc.querySelectorAll('canvas').length, label: (document.getElementById('sal-k') || {}).textContent };
    });
    ok(a.pills.join(',') === 'Fajr,Dhuhr,Asr,Maghrib,Isha', 'five prayers in their order: ' + a.pills.join(', '));
    ok(a.ctl === 0, 'no control of any kind inside the arc: no play, no pause, no slider (' + a.ctl + ')');
    ok(a.imgs === 5 && a.sky.every(s => /^\/assets\/atlas\/sky-(dawn|noon|late|set|night)\.webp$/.test(s)) && a.canvas === 0, 'its sky is the five painted images, drawn by no canvas');
    const sun = () => pg.evaluate(() => { const s = document.getElementById('sal-sun'); return s.style.left + '|' + s.style.top + '|' + document.getElementById('sal-n').textContent; });
    await pg.evaluate(() => document.getElementById('salarc').scrollIntoView({ block: 'center' }));
    const t0 = await sun(); await pg.waitForTimeout(2200); const t1 = await sun();
    ok(t0 !== t1, 'the sun moves of itself (' + t0 + ' then ' + t1 + ')');
    await ctx.close();
    const r = await open('/pillars.html#salah', { reducedMotion: 'reduce' });
    await r.pg.evaluate(() => document.getElementById('salarc').scrollIntoView({ block: 'center' }));
    const s0 = await r.pg.evaluate(() => document.getElementById('sal-sun').style.left); await r.pg.waitForTimeout(2200);
    const s1 = await r.pg.evaluate(() => document.getElementById('sal-sun').style.left);
    ok(s0 === s1, 'under reduced motion the sun stands still (' + s0 + ')');
    await r.ctx.close();
  }

  console.log('\n=== 5. the masjid session helper reaches a plan ===');
  {
    const { ctx, pg } = await open('/masjid/helper.html');
    let steps = 0, plan = false;
    for (; steps < 8 && !plan; steps++) {
      plan = await pg.evaluate(() => !!document.querySelector('.plan-h'));
      if (plan) break;
      const next = pg.locator('#hp-bar [data-act="mnext"]');
      if (!(await next.count())) break;
      await next.click(); await pg.waitForTimeout(450);
    }
    const r = await pg.evaluate(() => ({ plan: !!document.querySelector('.plan-h'), blocks: document.querySelectorAll('.blk').length, wide: document.documentElement.scrollWidth <= innerWidth + 1,
      sum: (document.querySelector('[data-tot]') || {}).textContent }));
    ok(r.plan && r.blocks >= 4, 'from its first screen five taps of "Next" reach "Your plan" with ' + r.blocks + ' blocks, in ' + steps + ' steps');
    ok(r.wide, 'and nothing scrolls sideways at 390');
    /* the helper has its own bottom bar of actions and no dock: two floating bars stacked is on the owner's list of things never to ship. A question for the Director whether the dock should still reach it. */
    ok(await pg.evaluate(() => document.querySelectorAll('.n2-bar').length === 0 && !!document.getElementById('hp-bar') && document.getElementById('hp-bar').children.length > 0), 'its own action bar stands in the dock\'s place, so two floating bars are never stacked');
    await ctx.close();
  }
  ok(errors.length === 0, 'no script error on any page above' + (errors.length ? ' → ' + errors.slice(0, 3).join(' | ') : ''));
  await br.close();
}
if (server) server.kill();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
