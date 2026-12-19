/* NOOR · the home page, in the Atlas design.
   ------------------------------------------------------------------
   The home page was the night of the reels (an arrival of seven screens: the
   question, the verse of 2:186 with three Names, Today's light, one verse,
   the library folded, Two Lives, the line of truth). On 18 December 2026 the
   owner chose the Atlas design and Home became the library: the heading
   "The library", a Today chip, one search field, eight painted tiles with the
   Path's banner between the rows, and a short footer. The seven screens left
   Home; their content lives at /ask, /today and /mizan. This file holds the
   new Home to the same standard the old one held, in three parts.

   THE WIRING. What the old page wired and other rooms still lean on is still
   there: the search (the field is a form that goes to /ask with no script,
   and noor-ask.js turns it into live search), the menu door that opens the
   map of the house, the language layer with its hreflang doors, the beacon
   and the service worker (noor-fx.js), the dials, the Path's ?node= and
   #node- deep links, the structured data, the meta tags and the canonical.
   Every room in assets/menu-index.json is a real link on the page, in the
   section the menu puts it in, and every internal link resolves to a file or
   a rewrite.

   THE PROMISE. Pinch zoom is allowed, nothing hurries anyone, no counters and
   no autoplay, and no dark surface and no gold: the page is light all the
   way down. The count a tile states is the count of the rooms its pop up
   lists, and the counts add up to the total the page states.

   THE SHAPE. Eight painted tiles (two columns on a phone, four from 900 px),
   each a link to its own list further down the page, so the page works with
   no script at all; with the script a tile opens a pop up card that grows
   from it: art, title, count, the rooms as rows. Escape, the round close
   button and a tap outside close it, focus goes in and comes back to the
   tile, and Tab stays inside. The dock is five doors, Home, Ask, Qur'an,
   Path, Kids, with Home lit, and never covers the last line.

   Static checks need nothing. The browser checks serve the repository on
   :8766 themselves (python3 -m http.server) unless NOOR_BASE names a server,
   and write screenshots to $NOOR_SHOTS (default tests/.shots/home).

   Run:  node tests/home2.mjs
*/
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const count = (s, re) => (s.match(re) || []).length;
const MENU = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/menu-index.json'), 'utf8'));
const SECS = ['qur', 'bel', 'wor', 'sto', 'day', 'look', 'kid', 'house'];
/* the rooms each section's list holds, read from the page: [href, title] */
const listOf = id => { const m = html.match(new RegExp('<div class="hm-sec" id="hm-' + id + '"[\\s\\S]*?<\\/ul>')); return m ? [...m[0].matchAll(/<a class="x-row" href="([^"]+)"><span class="x-rt"><b>([^<]+)<\/b>/g)].map(x => [x[1], x[2].replace(/&amp;/g, '&').replace(/&#39;/g, "'")]) : []; };
const tileCount = id => { const m = html.match(new RegExp('data-sec="' + id + '"><img[^>]*><span class="lbl"><b>[^<]*<\\/b><small>(\\d+) rooms?<\\/small>')); return m ? +m[1] : -1; };
const headCount = id => { const m = html.match(new RegExp('<div class="hm-sec" id="hm-' + id + '"[^>]*>\\s*<div class="x-sect"><div><h2 class="x-h2">[^<]*<\\/h2><small>(\\d+) rooms?<\\/small>')); return m ? +m[1] : -1; };

console.log('\n=== 1. the file parses ===');
{
  ok(/^<!DOCTYPE html>/i.test(html), 'opens with a doctype');
  ok(/<html lang="en"[^>]*data-n2="[^"]*"/.test(html) && !/data-n2="[^"]*night/.test(html), 'the html element carries lang and the shell\'s data-n2, and the data-n2 names no night');
  ok(/<\/html>\s*$/.test(html), 'closes the html element');
  /* every container tag opened is closed; the file has no self-closing containers */
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of ['html', 'head', 'body', 'header', 'main', 'footer', 'nav', 'div', 'ul', 'li', 'p', 'a', 'h1', 'h2', 'span', 'b', 'small', 'button', 'svg', 'form', 'label'])
    ok(count(body, new RegExp('<' + tag + '(?=[\\s>])', 'g')) === count(body, new RegExp('</' + tag + '>', 'g')), 'every <' + tag + '> is closed');
  ok(count(html, /<script[\s>]/g) === count(html, /<\/script>/g), 'every script is closed');
  ok(count(html, /<style[\s>]/g) === count(html, /<\/style>/g), 'every style is closed');
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let parses = inline.length > 0; for (const code of inline) { try { new Function(code); } catch (e) { parses = false; console.log('     ' + e.message); } }
  ok(parses, 'the inline scripts are valid JavaScript (' + inline.length + ')');
  const css = (html.match(/<style>([\s\S]*?)<\/style>/g) || []).join('');
  ok(count(css, /\{/g) === count(css, /\}/g), 'the inline styles have balanced braces');
  const size = Buffer.byteLength(html);
  ok(size < 50 * 1024, 'the page is under 50 KB (' + size + ' bytes)');
}

console.log('\n=== 2. the shell and the wiring ===');
{
  const need = {
    'the shell\'s stylesheet, with a version tail': /<link[^>]+href="\/assets\/noor2\.css\?v=\d+"/,
    'the shell\'s script, with a version tail': /<script[^>]+src="\/assets\/noor2\.js\?v=\d+"[^>]*defer/,
    'the Atlas parts (atlas.css), with a version tail': /<link[^>]+href="\/assets\/atlas\.css\?v=\d+"/,
    'the search overlay styles (noor-rtl.css)': /href="\/assets\/noor-rtl\.css/,
    'the search (noor-search.js)': /src="\/assets\/noor-search\.js/,
    'the language prose layer (noor-text.js)': /src="\/assets\/noor-text\.js/,
    'the beacon, the service worker and NOOR_I18N (noor-fx.js)': /src="\/noor-fx\.js(\?v=\d+)?"/,
    'the Path index (nodes-index.js)': /src="\/nodes-index\.js/,
    'the dials, with the #noor-notice machinery': /src="\/assets\/noor-dials\.js/,
    'the corrections layer': /src="\/assets\/noor-overrides\.js/,
    'the canonical': /<link rel="canonical" href="https:\/\/noorcodex\.com\/"\/>/,
    'the web manifest': /<link rel="manifest" href="\/manifest\.webmanifest"\/>/,
    'the icons': /mark\.svg[\s\S]*mark-64\.png[\s\S]*mark-180\.png/,
    'the description': /<meta name="description" content="NOOR · Codex of Light\./,
    'og:title, og:image, og:type': /og:title[\s\S]*og:image" content="https:\/\/noorcodex\.com\/assets\/brand\/og\.png"[\s\S]*/,
    'twitter:card': /<meta name="twitter:card" content="summary_large_image"\/>/,
    'theme-color, the light ground': /<meta name="theme-color" content="#EDF5F5"\/>/,
    'the site verifications': /p:domain_verify[\s\S]*google-site-verification/,
    'the chapter fetch': /"\/node\/" \+ n \+ "\.json"/,
    'the ?node= and #node- deep links': /sp\.get\("node"\)[\s\S]*#node-\(\\d\+\)/,
    'the #search arrival': /location\.hash === "#search"/,
    'the language pill NOOR_I18N syncs (#lang-cur)': /id="lang-cur"/,
    'the language door sets the house language': /NOOR_I18N\.setLang\(b\.getAttribute\("data-setlang"\)\)/,
    'the asking field\'s own block (noor-ask.css)': /href="\/assets\/noor-ask\.css/,
    'the asking field, and the script that upgrades it (noor-ask.js)': /src="\/assets\/noor-ask\.js[^>]*defer[\s\S]*<div class="hm-ask" data-noor-ask>/,
    'the menu door, which opens the map of the house': /data-nm-open/,
    'the share buttons use the shell': /data-n2-share=/
  };
  for (const k of Object.keys(need)) ok(need[k].test(html), k + ' is wired');
  ok(fs.existsSync(path.join(ROOT, 'assets/noor2.css')) && fs.existsSync(path.join(ROOT, 'assets/noor2.js')) && fs.existsSync(path.join(ROOT, 'assets/atlas.css')), 'the shell files exist');
  ok(!/data-n2="[^"]*\bhome\b/.test(html), 'the home-screen offer is not raised on the library page');
  ok(!/noor2-night|noor2-legible|n2-night/.test(html), 'the page names no night sheet and no night class');
}

console.log('\n=== 3. the promises ===');
{
  const vp = (html.match(/<meta name="viewport" content="([^"]*)"/) || [])[1] || '';
  ok(vp && !/user-scalable\s*=\s*no/i.test(vp) && !/maximum-scale/i.test(vp), 'pinch zoom is allowed (' + vp + ')');
  ok(/viewport-fit=cover/.test(vp), 'the viewport reaches the safe area');
  const kept = ['en', 'x-default', 'ar', 'fr', 'es', 'de', 'ru', 'tr', 'ur', 'hi', 'bn', 'id', 'fa', 'prs', 'pa'];
  const have = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="https:\/\/noorcodex\.com\/([a-z-]*)"\/>/g)].map(m => [m[1], m[2]]);
  ok(have.map(h => h[0]).sort().join(',') === kept.slice().sort().join(','), 'the hreflang list is exactly the kept set (' + have.length + ')');
  ok(have.every(h => h[0] === 'en' || h[0] === 'x-default' ? h[1] === '' : h[1] === h[0]), 'every hreflang points at its own door');
  for (const d of ['ha', 'ja', 'ko', 'ku', 'so', 'sw', 'zh', 'ps']) ok(!new RegExp('hreflang="' + d + '"').test(html), 'hreflang ' + d + ' is dropped');
  /* The old page carried one door of giving in its body, in the "No catch / Free means free" block. Atlas keeps
     that block, in the same words, as one white card after the library and before the footer, with the one pill
     to /donate: one link to the door of giving on the page, never two, and it stays in the menu index too. */
  ok(count(html, /href="\/donate"/g) === 1, 'the door of giving is one link on the page (' + count(html, /href="\/donate"/g) + ')');
  ok(MENU.sections.some(s => s.items.some(i => i.u === '/donate')), 'and it stays in the menu index, so the map of the house opens it');
  {
    const card = (html.match(/<section class="x-card hm-free" id="free"[\s\S]*?<\/section>/) || [''])[0];
    const words = card.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
    ok(card && count(html, /id="free"/g) === 1, 'the No catch card is on the page once, as one Atlas content card');
    ok(html.indexOf('id="free"') > html.indexOf('id="rooms"') && html.indexOf('id="free"') < html.indexOf('<footer class="n2-foot hm-foot">'), 'after the library and before the footer');
    for (const w of ['No catch', 'Free means free', 'Ads|None', 'Account|None needed', 'Paywall|None', 'Tracking|None: visits counted in aggregate, cookie-free',
                     'The library|All of it, on this site', 'For how long|As long as it can be paid for', 'How it is paid for',
                     'One person builds this library and pays for it alone, with very little means, to share Islam. It will stay open for as long as that can be afforded, and God willing that will be a long time. Nothing here is asked for. The door of giving is open for whoever wishes to help it last; nothing is expected.',
                     'Open the door of giving'])
      ok(words.includes(w), 'the card carries its words: ' + w.slice(0, 60));
    ok(/<a class="x-btn" href="\/donate">Open the door of giving/.test(card) && count(card, /<a /g) === 1, 'and one pill button, "Open the door of giving", to /donate');
    ok(!/<img|<picture|<canvas/.test(card), 'no picture on it');
  }
  for (const w of ['only today', 'hurry', 'limited', 'urgent', 'last chance', 'countdown', 'don\'t miss', 'act now'])
    ok(!new RegExp(w, 'i').test(html), 'no "' + w + '"');
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  ok(!/!/.test(visible), 'no exclamation mark anywhere on the page');
  ok(!/user-scalable/.test(html), 'user-scalable is not set at all');
  for (const bad of ['hero-stats', 'mo-count', 'h2mq', 'marquee', 'countUp', 'codex-count', 'n2-glow'])
    ok(!html.includes(bad), 'no ' + bad + ' (no counters, no marquee, nothing glowing of itself)');
  ok(!/autoplay/.test(html), 'no auto-playing video');
  ok(!/#C9A227|#E9C86A|233,\s*200,\s*106|#0A1024|#04060F|#FFFEF7|color-scheme:\s*dark/i.test(html), 'no gold, no night blue and no parchment in the page');
  ok(/<title>NOOR · Learn Islam, from the sources<\/title>/.test(html), 'the title names the subject, for everyone who sees it before the page');
  ok(/<meta property="og:title" content="NOOR · Learn Islam, from the sources"\/>/.test(html), 'and a shared link carries the same');
  /* the head of the page */
  ok(count(html, /<h1[\s>]/g) === 1 && /<h1 class="x-display">The library<\/h1>/.test(html), 'one h1, "The library"');
  ok(/<a class="x-today" href="\/today">/.test(html), 'a Today chip goes to /today');
  ok(count(html, /<form class="ask-field" role="search" action="\/ask" method="get">/g) === 1 && /<input id="ask-in" name="q" type="search"/.test(html) && /<label class="notranslate" for="ask-in" hidden>Ask anything<\/label>/.test(html),
    'the one search field is a real form with a named input and a label: without a script it is a GET to /ask');
  ok(count(html, /<form/g) === 1, 'it is the only form on the page');
  /* the old arrival's pieces are gone from Home */
  for (const gone of ['id="ayah"', 'id="today"', 'id="verse"', 'class="ask-q"', 'n2-idea', 'hm-names', 'hm-mz-sea'])
    ok(!html.includes(gone), 'the old arrival\'s ' + gone + ' has left Home (its content lives at /ask, /today and /mizan)');
  ok(count(html, /<p class="x-body hm-sub">/g) === 1, 'the line under the heading is one short line, not a paragraph of prose');
  /* the footer: the free line, the language choices, the Busier.ca link */
  ok(/<footer class="n2-foot hm-foot">\s*<p>NOOR Codex of Light · free, no ads, no account<\/p>/.test(html), 'the footer opens with the free, no ads, no account line');
  ok(/<nav aria-label="Languages" class="hm-langs" id="langs"/.test(html) && /<a href="https:\/\/busier\.ca">Website by Busier\.ca<\/a>/.test(html), 'then the language choices (#langs) and the "Website by Busier.ca" link');
  ok(/<nav aria-label="Languages"[^>]*>[\s\S]*?<\/nav>\s*<p data-i18n="footer\.note">Qur'an · authentic Hadith · classical sirah<\/p>/.test(html), 'the footer has the languages nav and then the note line (the Atlas order; the social row is drawn by noor-fx.js)');
  for (const h of ['/school', '/journal', '/feedback', '/legal']) ok(new RegExp('<footer[\\s\\S]*href="' + h + '"').test(html), 'the footer links ' + h);
  {
    /* every door the house has, and no door that is not a page */
    const doors = [...html.matchAll(/<nav aria-label="Languages"[^>]*>([\s\S]*?)<\/nav>/g)][0][1];
    const codes = [...doors.matchAll(/href="\/([a-z]{2,3})"/g)].map(m => m[1]);
    const packs = fs.readdirSync(path.join(ROOT, 'i18n')).filter(f => /^[a-z]{2,3}\.json$/.test(f) && f !== 'en.json').map(f => f.replace('.json', ''));
    const unreachable = packs.filter(c => !codes.includes(c));
    ok(!unreachable.length, 'every language the house speaks has a door on the page' + (unreachable.length ? ' (unreachable: ' + unreachable.join(', ') + ')' : ' (' + codes.length + ')'));
    ok(codes.every(c => fs.existsSync(path.join(ROOT, c, 'index.html'))), 'and every door is a page that exists');
  }
}

console.log('\n=== 4. the structured data ===');
{
  const ld = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  let j = null; try { j = JSON.parse(ld); } catch (e) {}
  ok(j && Array.isArray(j['@graph']), 'the JSON-LD parses');
  const types = j ? j['@graph'].map(x => x['@type']) : [];
  ok(types.includes('Organization') && types.includes('WebSite'), 'it carries the Organization and the WebSite');
  const org = j && j['@graph'].find(x => x['@type'] === 'Organization');
  ok(org && org.sameAs && org.sameAs.length === 6, 'the Organization names its six doors');
}

console.log('\n=== 5. the library is the whole house, and every door is real ===');
{
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const rewrites = (vercel.rewrites || []).map(r => new RegExp('^' + r.source.replace(/:[a-z]+/g, '[^/]+') + '$'));
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]).filter(h => /^[\/#]/.test(h) && !/^\/\//.test(h));
  const missing = [];
  for (const h of new Set(hrefs)) {
    if (h.startsWith('#')) { if (!ids.has(h.slice(1))) missing.push(h); continue; }
    const p = h.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
    if (p === '/') continue;
    const rel = p.slice(1);
    const found = fs.existsSync(path.join(ROOT, rel)) || fs.existsSync(path.join(ROOT, rel + '.html')) || fs.existsSync(path.join(ROOT, rel, 'index.html'))
      || rewrites.some(re => re.test(p));
    if (!found) missing.push(h);
  }
  ok(!missing.length, 'every internal href resolves to a file or a rewrite' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ' (' + new Set(hrefs).size + ' checked)'));
  for (const id of ['library', 'rooms', 'timeline', 'mizan', 'langs', 'ask-in']) ok(ids.has(id), '#' + id + ' is on the page');
  /* eight tiles, in the menu's own order, and a list for each */
  ok(JSON.stringify(SECS.map(id => count(html, new RegExp('<a class="cv" href="#hm-' + id + '" data-sec="' + id + '">', 'g')))) === '[1,1,1,1,1,1,1,1]', 'eight painted tiles, one for each section, each a link to its own list (no script needed)');
  ok(MENU.sections.length === 8 && SECS.every((id, i) => new RegExp('<div class="hm-sec" id="hm-' + id + '"[\\s\\S]*?<h2 class="x-h2">' + MENU.sections[i].n.replace(/'/g, "(?:'|&#39;)") + '<\\/h2>').test(html)), 'the sections are the menu\'s eight, in its order, under its names');
  /* the menu's rooms are the page's, section by section (the page may carry
     more, never fewer, and never a different place) */
  const links = new Set([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]));
  let rooms = 0; const lost = [], misplaced = [];
  MENU.sections.forEach((s, i) => {
    const mine = listOf(SECS[i]).map(x => x[0]);
    for (const it of s.items) {
      if (it.u === '/donate') continue;                     /* the door of giving is the menu's own */
      rooms++;
      const u = it.u === '/#timeline' ? '/path' : it.u;
      if (!links.has(u)) lost.push(it.u); else if (!mine.includes(u) && !(it.u === '/#timeline' && mine.includes('/path'))) misplaced.push(it.u + ' not under ' + s.n);
    }
  });
  ok(!lost.length && !misplaced.length, 'every room of the menu index is a door on the page, in its own section' + (lost.length || misplaced.length ? ' (' + lost.concat(misplaced).join(', ') + ')' : ' (' + rooms + ')'));
  /* the numbers a tile, its pop up and the page state must agree */
  const rows = SECS.map(id => listOf(id).length), tiles = SECS.map(tileCount), heads = SECS.map(headCount);
  const total = +(html.match(/<p class="x-body hm-sub">(\d+) rooms · 8 sections/) || [0, -1])[1];
  ok(heads.join(' ') === rows.join(' '), 'each section\'s own count is the number of rooms its list holds (' + heads.join(' ') + ' for ' + rows.join(' ') + ')');
  ok(total === rows.reduce((a, b) => a + b, 0), 'the page states ' + total + ' rooms and its lists hold ' + rows.reduce((a, b) => a + b, 0));
  ok(tiles.join(' ') === rows.join(' '), 'each tile states the count of the rooms its pop up lists (tiles ' + tiles.join(' ') + ' for lists ' + rows.join(' ') + ')');
  ok(tiles.reduce((a, b) => a + b, 0) === total, 'and the tiles add up to the total the page states (' + tiles.reduce((a, b) => a + b, 0) + ' of ' + total + ')');
  ok(/<a class="pbanner" href="\/path" aria-label="Path of Creation, 71 chapters in 7 periods">/.test(html) && /71 chapters · 7 periods/.test(html), 'the Path banner is a link to /path, "71 chapters, 7 periods"');
  ok(html.indexOf('class="pbanner"') > html.indexOf('data-sec="bel"') && html.indexOf('class="pbanner"') < html.indexOf('data-sec="wor"'), 'and it stands between rows of tiles, never inside a row');
  const imgs = [...html.matchAll(/<img class="(?:cv-art|pano)" src="([^"]+)"/g)].map(m => m[1]);
  ok(imgs.length === 9 && imgs.every(s => /^\/assets\/atlas\/[a-z-]+\.webp$/.test(s) && fs.existsSync(path.join(ROOT, s))), 'every picture is a painted image from /assets/atlas (' + imgs.length + ', all present)');
  ok(!/<canvas|<svg[^>]*class="(?:scene|sky)|id="n2-gl"/.test(html), 'no canvas and no drawn scene: code draws interface only');
  const src = fs.readFileSync(path.join(ROOT, 'nodes-index.js'), 'utf8');
  const NODES = JSON.parse(src.match(/const\s+NODES\s*=\s*(\[[\s\S]*?\]);/)[1]);
  ok(NODES.length === 71 && /71 chapters/.test(html), 'the Path counts ' + NODES.length + ' chapters in the library');
  ok(!/<section[^>]*id="(lib-[a-z]+)"/.test(html), 'no screen for a single group: they are rows of the library');
  /* the footer's doors are the house's one list */
  const fx = fs.readFileSync(path.join(ROOT, 'noor-fx.js'), 'utf8');
  const social = [...fx.matchAll(/href: "(https:[^"]+)"/g)].map(m => m[1]);
  ok(social.length === 6 && !social.some(u => links.has(u)) && !/noor-social/.test(html), 'the page carries none of the six doors of NOOR_SOCIAL itself: noor-fx.js draws the row');
}

/* ------------------------------------------------------------------------
   the browser: the page on a phone and a laptop
------------------------------------------------------------------------ */
console.log('\n=== 6. in a browser ===');
let server = null;
const PORT = 8766;
const listening = p => new Promise(r => { const s = net.createConnection(p, '127.0.0.1'); s.once('connect', () => { s.end(); r(true); }); s.once('error', () => r(false)); });
let BASE = process.env.NOOR_BASE || '';
if (!BASE) {
  if (!(await listening(PORT))) {
    server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await listening(PORT)); i++) await new Promise(r => setTimeout(r, 150));
  }
  BASE = 'http://127.0.0.1:' + PORT;
}
const SHOTS = process.env.NOOR_SHOTS || path.join(ROOT, 'tests', '.shots', 'home');
fs.mkdirSync(SHOTS, { recursive: true });
let chromium = null;
try { ({ chromium } = await import('playwright')); } catch (e) { console.log('  playwright is not installed; the browser checks are skipped'); }
if (chromium) {
  const br = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  const errors = [];
  const newPage = async (vp, mobile, opts = {}) => {
    const pg = await br.newPage(Object.assign({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 }, opts));
    pg.on('pageerror', e => errors.push(String(e.message || e)));
    return pg;
  };
  const settle = pg => pg.waitForTimeout(1500);
  const ALLROOMS = MENU.sections.reduce((n, s) => n + s.items.length, 0);

  /* --- the phone --- */
  {
    const pg = await newPage({ width: 390, height: 844 }, true);
    await pg.goto(BASE + '/', { waitUntil: 'load' }); await settle(pg);
    const st = await pg.evaluate(() => {
      const bx = e => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right, w: r.width, h: r.height }; };
      const tiles = [...document.querySelectorAll('.hm-grid a.cv')].map(bx), banner = bx(document.querySelector('.hm-grid .pbanner'));
      const foot = document.querySelector('footer');
      const lasts = [...document.querySelectorAll('footer p')].map(bx);
      return {
        h1: document.querySelector('h1').textContent, h1font: getComputedStyle(document.querySelector('h1')).fontFamily, h1size: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
        today: (document.querySelector('.x-today') || {}).getAttribute('href'), fields: document.querySelectorAll('.ask-field').length,
        fieldBg: getComputedStyle(document.querySelector('.ask-field')).backgroundColor, fieldH: bx(document.querySelector('.ask-field')).h,
        cols: new Set(tiles.map(t => Math.round(t.left))).size, tiles: tiles.length, tileW: tiles.map(t => Math.round(t.w)),
        bannerFull: banner.w > tiles[0].w * 1.8 && banner.left <= tiles[0].left + 1, bannerBetween: banner.top > tiles[1].bottom - 1 && banner.bottom < tiles[2].top + 1,
        allHidden: getComputedStyle(document.querySelector('.hm-all')).display === 'none',
        dock: [...document.querySelectorAll('.n2-bar a')].map(a => ({ t: a.textContent.trim(), href: a.getAttribute('href'), on: a.classList.contains('n2-on'), cur: a.getAttribute('aria-current') })),
        dockBox: bx(document.querySelector('.n2-bar')), docH: document.documentElement.scrollHeight, lastBottom: Math.max(...lasts.map(l => l.bottom)),
        bodyBg: getComputedStyle(document.documentElement).backgroundColor, scheme: getComputedStyle(document.documentElement).colorScheme,
        brand: !!document.querySelector('.n2-top .n2-brand'), langPill: !!document.querySelector('.n2-top #lang-btn'), menuBtn: !!document.querySelector('.n2-top [data-nm-open]'),
        wide: document.documentElement.scrollWidth <= window.innerWidth + 1, title: document.title,
        social: document.querySelectorAll('[data-noor-social]').length, socialFoot: !!document.querySelector('[data-noor-social]') && !!document.querySelector('[data-noor-social]').closest('footer'),
        minFont: Math.min(...[...document.querySelectorAll('main *')].filter(e => e.innerText && e.children.length === 0).map(e => parseFloat(getComputedStyle(e).fontSize)))
      };
    });
    ok(st.h1 === 'The library' && /DM Sans/.test(st.h1font) && st.h1size >= 32, 'the heading is "The library", in DM Sans at display size (' + st.h1size + ' px)');
    ok(st.today === '/today', 'the Today chip goes to /today');
    ok(st.fields === 1 && /255, 255, 255/.test(st.fieldBg) && st.fieldH >= 48, 'one white search field, a thumb tall (' + Math.round(st.fieldH) + ' px)');
    ok(st.tiles === 8 && st.cols === 2, 'eight tiles in two columns on a phone (' + st.tiles + ' tiles, ' + st.cols + ' columns)');
    ok(st.bannerFull && st.bannerBetween, 'the Path banner is full width, between two rows of tiles');
    ok(st.allHidden, 'with the script the lists below are folded into the pop ups (the page does not say everything twice)');
    ok(st.dock.map(d => d.t).join(',') === 'Home,Ask,Qur\'an,Path,Kids' && st.dock.map(d => d.href).join(' ') === '/ /ask /quran /path /kids', 'the dock is five doors: Home, Ask, Qur\'an, Path, Kids');
    ok(st.dock.filter(d => d.on).map(d => d.t).join() === 'Home' && st.dock[0].cur === 'page', 'Home is the lit door, and says so to a screen reader (aria-current)');
    ok(st.docH - st.lastBottom >= 84, 'the dock never covers the last line (the footer ends ' + Math.round(st.docH - st.lastBottom) + ' px above the end of the page)');
    ok(st.bodyBg === 'rgb(237, 245, 245)', 'the page stands on the light ground #EDF5F5 (' + st.bodyBg + ')');
    ok(st.scheme === 'light', 'color-scheme is light');
    ok(st.brand && st.langPill && st.menuBtn, 'the masthead has the brand at the left, the language pill and the menu button at the right, and nothing else');
    ok(st.wide, 'the page does not scroll sideways on a phone');
    ok(st.minFont >= 12, 'no type under 12 px on a phone (' + st.minFont + ')');
    ok(st.social === 1 && st.socialFoot, 'noor-fx.js drew the row of six doors once, inside the footer');
    await pg.screenshot({ path: path.join(SHOTS, 'phone-1-library.png') });

    /* the pop up: from each of the eight tiles, the list equals the count the page states for that section */
    const want = SECS.map(listOf), stated = SECS.map(headCount);
    const modes = ['Escape', 'close', 'outside'];
    for (let i = 0; i < 8; i++) {
      const sel = '.hm-grid a.cv[data-sec="' + SECS[i] + '"]';
      await pg.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await pg.waitForTimeout(250);
      await pg.click(sel); await pg.waitForTimeout(600);
      const o = await pg.evaluate(() => {
        const c = document.querySelector('.pop-card'); if (!c) return { open: false };
        const x = document.querySelector('.pp-x').getBoundingClientRect(), r = c.getBoundingClientRect();
        return { open: true, role: c.getAttribute('role'), modal: c.getAttribute('aria-modal'), label: c.getAttribute('aria-label'), title: c.querySelector('.pp-t b').textContent, small: c.querySelector('.pp-t small').textContent,
          art: (c.querySelector('.pp-img') || {}).getAttribute('src'), hrefs: [...c.querySelectorAll('.x-row')].map(a => a.getAttribute('href')), rowH: Math.min(...[...c.querySelectorAll('.x-row')].map(a => a.getBoundingClientRect().height)),
          x: [x.width, x.height], focus: document.activeElement.className, inside: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, locked: document.documentElement.classList.contains('hm-popped'),
          img: !!c.querySelector('img') && c.querySelector('img').naturalWidth > 0, glassOnList: getComputedStyle(c.querySelector('.pp-body')).backdropFilter };
      });
      const name = SECS[i];
      ok(o.open && o.role === 'dialog' && o.modal === 'true', 'the ' + name + ' tile opens a pop up that is a modal dialog');
      ok(o.open && o.hrefs.length === want[i].length && o.hrefs.join(' ') === want[i].map(x => x[0]).join(' '), name + ': the pop up lists the rooms of its section, in order (' + (o.hrefs || []).length + ' of ' + want[i].length + ')');
      ok(o.open && o.small === stated[i] + ' rooms' && o.hrefs.length === stated[i], name + ': the count it states (' + (o.small) + ') is the number of rooms it lists (' + (o.hrefs || []).length + ')');
      ok(o.open && /^\/assets\/atlas\/cover-[a-z]+\.webp$/.test(o.art) && o.img, name + ': art on top, the painted cover (' + o.art + ')');
      ok(o.open && o.x[0] === 36 && o.x[1] === 36 && o.focus === 'pp-x', name + ': a round 36 px close button, and focus goes into the card');
      ok(o.open && o.rowH >= 44 && o.inside && o.locked, name + ': rows are a thumb tall (' + Math.round(o.rowH) + ' px), the card fits the screen, the page behind is locked');
      /* Tab stays inside */
      await pg.keyboard.press('Tab'); await pg.keyboard.press('Tab');
      ok(await pg.evaluate(() => !!document.activeElement.closest('.pop-card')), name + ': Tab stays inside the card');
      await pg.keyboard.press('Shift+Tab');
      const mode = modes[i % 3];
      if (mode === 'Escape') await pg.keyboard.press('Escape');
      else if (mode === 'close') await pg.click('.pp-x');
      else await pg.mouse.click(195, 8);
      await pg.waitForTimeout(500);
      const c = await pg.evaluate(s => ({ open: !!document.querySelector('.pop-card'), focusOnTile: document.activeElement === document.querySelector(s), locked: document.documentElement.classList.contains('hm-popped'), exp: document.querySelector(s).getAttribute('aria-expanded') }), sel);
      ok(!c.open && !c.locked && c.exp === null, name + ': ' + (mode === 'Escape' ? 'Escape' : mode === 'close' ? 'the close button' : 'a tap outside') + ' closes it and unlocks the page');
      ok(c.focusOnTile, name + ': focus comes back to the tile');
    }
    /* all three ways on one tile, so each way is proved on the same card */
    for (const mode of modes) {
      await pg.click('.hm-grid a.cv[data-sec="qur"]'); await pg.waitForTimeout(500);
      if (mode === 'Escape') await pg.keyboard.press('Escape'); else if (mode === 'close') await pg.click('.pp-x'); else await pg.mouse.click(195, 8);
      await pg.waitForTimeout(450);
      ok(await pg.evaluate(() => !document.querySelector('.pop-card')), 'the first tile closes on ' + (mode === 'outside' ? 'a tap outside' : mode));
    }
    await pg.click('.hm-grid a.cv[data-sec="qur"]'); await pg.waitForTimeout(600);
    await pg.screenshot({ path: path.join(SHOTS, 'phone-2-popup.png') });
    /* a room in the card goes to its room */
    const first = await pg.evaluate(() => document.querySelector('.pop-card .x-row').getAttribute('href'));
    ok(first === '/quran', 'the first room of the first card is the Mushaf, at ' + first);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);

    /* search: two letters and the whole library answers in the field's own list */
    await pg.fill('#ask-in', 'zakat'); await pg.waitForTimeout(1600);
    const found = await pg.evaluate(() => ({ rows: document.querySelectorAll('.ask-list a.ask-r').length, live: (document.querySelector('[data-ask-live]') || {}).textContent || '' }));
    ok(found.rows > 4 && /^\d+ results? for zakat$/.test(found.live), 'typing "zakat" fills the list under the field with results, and the live line counts them (' + found.rows + ': ' + found.live + ')');
    await pg.screenshot({ path: path.join(SHOTS, 'phone-3-results.png') });
    await pg.fill('#ask-in', ''); await pg.waitForTimeout(900);
    ok(await pg.evaluate(() => document.querySelectorAll('.ask-list > li').length === 0), 'clearing the field clears the list');

    /* the map of the house, from the masthead's menu button */
    await pg.click('.n2-top [data-nm-open]'); await pg.waitForTimeout(900);
    ok(await pg.evaluate(() => !!document.querySelector('.nmr.on')), 'the menu button opens the map of the house');
    ok(await pg.evaluate(n => document.querySelectorAll('.nmr .nmr-r').length === n, ALLROOMS), 'and it is the whole library: ' + ALLROOMS + ' rooms, as the menu index counts them');
    ok(await pg.evaluate(() => !document.getElementById('nd')), 'and the dial it replaced is gone');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    /* the language door */
    await pg.click('#lang-btn'); await pg.waitForTimeout(900);
    const langs = await pg.evaluate(() => document.querySelectorAll('.n2-sheet [data-setlang]').length);
    ok(langs === 14, 'the language door offers the fourteen marked languages (' + langs + ')');
    await pg.click('.n2-sheet [data-setlang="ar"]'); await pg.waitForTimeout(1500);
    const rtl = await pg.evaluate(() => [document.documentElement.dir, document.documentElement.lang, document.querySelector('#lang-cur').textContent]);
    ok(rtl[0] === 'rtl' && rtl[1] === 'ar' && rtl[2] === 'AR', 'choosing Arabic turns the page (' + rtl.join(' · ') + ')');
    await pg.screenshot({ path: path.join(SHOTS, 'phone-4-arabic.png') });
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'and it still does not scroll sideways');
    await pg.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await pg.close();
  }
  /* --- the page without its script: the tiles are links to the lists --- */
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const pg = await ctx.newPage();
    await pg.goto(BASE + '/', { waitUntil: 'load' });
    const ns = await pg.evaluate(() => ({ all: getComputedStyle(document.querySelector('.hm-all')).display, tiles: [...document.querySelectorAll('.hm-grid a.cv')].map(a => a.getAttribute('href')),
      rows: document.querySelectorAll('.hm-all .x-row').length, vis: [...document.querySelectorAll('.hm-all .x-row')].every(a => a.getBoundingClientRect().height > 0) }));
    ok(ns.all !== 'none' && ns.rows === SECS.reduce((n, id) => n + listOf(id).length, 0) && ns.vis, 'with no script every room is listed and visible on the page (' + ns.rows + ' rows)');
    ok(ns.tiles.join(' ') === SECS.map(id => '#hm-' + id).join(' '), 'and each tile is a link to the list of its own section');
    await ctx.close();
  }
  /* --- reduced motion: the pop up opens with nothing moving --- */
  {
    const pg = await newPage({ width: 390, height: 844 }, true, { reducedMotion: 'reduce' });
    await pg.goto(BASE + '/', { waitUntil: 'load' }); await settle(pg);
    await pg.click('.hm-grid a.cv[data-sec="bel"]'); await pg.waitForTimeout(100);
    const anim = await pg.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length);
    ok(anim === 0, 'under reduced motion the pop up opens with no animation running (' + anim + ')');
    await pg.keyboard.press('Escape'); await pg.close();
  }
  /* --- ?node=2 opens the chapter, #node-2 too, ?lang= is honoured --- */
  {
    const pg = await newPage({ width: 390, height: 844 }, true);
    await pg.goto(BASE + '/?node=2', { waitUntil: 'load' }); await pg.waitForTimeout(1800);
    const sh = await pg.evaluate(() => { const s = document.querySelector('.n2-sheet-wrap.n2-show .n2-sheet'); return s ? s.textContent : ''; });
    ok(/chapter 2 of 71/.test(sh) && /Adam from Clay/.test(sh) && /Read the chapter/.test(sh), '?node=2 opens the chapter in a sheet');
    ok(/Pride refused the command/.test(sh), 'with its first lesson from /node/2.json');
    await pg.goto(BASE + '/#node-71', { waitUntil: 'load' }); await pg.waitForTimeout(1800);
    ok(await pg.evaluate(() => /chapter 71 of 71/.test((document.querySelector('.n2-sheet-wrap.n2-show .n2-sheet') || {}).textContent || '')), '#node-71 opens the last chapter');
    /* /mizan, the door 126 links in 57 files point at, is the room itself: nine measurements */
    await pg.goto('about:blank'); await pg.goto(BASE + '/mizan.html', { waitUntil: 'load' });  /* python's http.server has no cleanUrls; Vercel serves this as /mizan */ await pg.waitForTimeout(1200);
    await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); } });
    await pg.waitForFunction(() => {
      const n = [...document.querySelectorAll('[data-mcount]')];
      return n.length > 0 && n.every(e => e.textContent.replace(/[^\d]/g, '') === e.getAttribute('data-mcount'));
    }, { timeout: 8000 }).catch(() => {});
    await pg.waitForTimeout(300);
    const room = await pg.evaluate(() => ({
      cards: document.querySelectorAll('#mizan .mz-card').length,
      hidden: [...document.querySelectorAll('#mizan .mz-card')].filter(c => +getComputedStyle(c).opacity < .9).length,
      counters: [...document.querySelectorAll('[data-mcount]')].map(e => e.textContent.replace(/[^\d]/g, '')),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    }));
    ok(room.cards === 9 && room.hidden === 0, 'all nine measurements are there and every one of them is revealed (' + room.cards + ', ' + room.hidden + ' still dark)');
    ok(room.counters.join(' ') === '70 50000 83 700' && !room.overflow, 'the four counters have counted (' + room.counters.join(' ') + ') and nothing scrolls sideways');
    /* /#timeline, the menu's door to the Path, opens the Story's card, which holds the Path's row */
    await pg.goto('about:blank'); await pg.goto(BASE + '/#timeline', { waitUntil: 'load' }); await pg.waitForTimeout(1800);
    ok(await pg.evaluate(() => { const c = document.querySelector('.pop-card'); return !!c && /The Story/.test(c.getAttribute('aria-label')) && !!c.querySelector('a[href="/path"]'); }), '/#timeline opens the Story\'s card, with the Path in it');
    await pg.goto(BASE + '/?lang=fr', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    ok(await pg.evaluate(() => document.documentElement.lang === 'fr'), '?lang=fr is honoured by the language layer');
    await pg.goto(BASE + '/?q=zakat', { waitUntil: 'load' }); await pg.waitForTimeout(2200);
    ok(await pg.evaluate(() => document.getElementById('ask-in').value === 'zakat' && document.querySelectorAll('.ask-list a.ask-r').length > 0), '/?q=zakat lands in the field with the answer already drawn');
    await pg.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await pg.close();
  }
  /* --- the laptop --- */
  {
    const pg = await newPage({ width: 1280, height: 800 }, false);
    await pg.goto(BASE + '/', { waitUntil: 'load' }); await settle(pg);
    const dk = await pg.evaluate(() => {
      const tiles = [...document.querySelectorAll('.hm-grid a.cv')].map(a => a.getBoundingClientRect()), main = document.querySelector('main').getBoundingClientRect(), g = document.querySelector('.hm-grid').getBoundingClientRect(), dock = document.querySelector('.n2-bar').getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth <= innerWidth + 1, cols: new Set(tiles.map(t => Math.round(t.left))).size, gridW: Math.round(g.width), centred: Math.abs((g.left + g.right) / 2 - innerWidth / 2) < 2,
        dockCentred: Math.abs((dock.left + dock.right) / 2 - innerWidth / 2) < 2, dockW: Math.round(dock.width), dockFloats: dock.bottom < innerHeight && innerHeight - dock.bottom >= 8, dockH: Math.round(dock.height) };
    });
    ok(dk.wide, 'the page does not scroll sideways on a laptop');
    ok(dk.cols === 4, 'the grid has four columns from 900 px (' + dk.cols + ')');
    ok(dk.gridW <= 1120 && dk.centred, 'the content column is at most 1120 px and centred (' + dk.gridW + ' px)');
    ok(dk.dockCentred && dk.dockW < 700 && dk.dockFloats, 'the dock stays a centred floating pill at desktop widths (' + dk.dockW + ' x ' + dk.dockH + ')');
    await pg.screenshot({ path: path.join(SHOTS, 'desk-1-library.png') });
    await pg.click('.hm-grid a.cv[data-sec="sto"]'); await pg.waitForTimeout(700);
    const pop = await pg.evaluate(() => { const r = document.querySelector('.pop-card').getBoundingClientRect(); return { w: r.width, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, rows: document.querySelectorAll('.pop-card .x-row').length }; });
    ok(pop.inside && pop.w <= 640 && pop.rows === listOf('sto').length, 'on a laptop the pop up is a card of its own, inside the screen (' + Math.round(pop.w) + ' px wide)');
    await pg.screenshot({ path: path.join(SHOTS, 'desk-2-popup.png') });
    await pg.keyboard.press('Escape'); await pg.close();
  }
  ok(!errors.length, 'no script error in any page' + (errors.length ? ' (' + errors.slice(0, 3).join(' | ') + ')' : ''));
  await br.close();
  console.log('  screenshots in ' + SHOTS);
}
if (server) server.kill();

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
