/* NOOR · the dock speaks one language, and the language panel stays off it.
   ------------------------------------------------------------------
   On 19 December 2026 the dock of five doors (Home, Ask, Qur'an, Path, Kids) was found mixed on eleven language
   doors: de, es, ha, ja, ko, ku, ps, ru, so, sw, zh showed some labels in the language and "Ask", "Path" or
   "Kids" in English, because those packs (i18n/text/<code>.json) translate some of the five words and not all.
   The rule (assets/noor-text.js, dockWhole): a language whose pack holds all five words gets them all; any other
   language shows all five in English. Nothing is translated here that a pack does not already hold.

   This reads the packs for the truth (node, no browser needed for that half), then opens every language door
   in a browser and holds the dock to it: each dock is wholly the language's five words or wholly English.

   The second half holds the language panel (the chooser noor-fx.js opens) clear of the dock: it overlapped it by
   68 px on every page but Home until one rule in assets/noor2.css lifted it.

   Needs a server: NOOR_BASE (default http://127.0.0.1:8231) and, for the second half, CHROMIUM_PATH.
   Run:  node tests/dock.mjs */
import fs from 'fs';
import { chromium } from 'playwright';

const BASE = process.env.NOOR_BASE || 'http://127.0.0.1:8231';
const EXE = process.env.CHROMIUM_PATH || undefined;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };

function fnv(s, h) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) & 0xFFFF; h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const key = s => ('0000000' + fnv(s, 0x811C9DC5).toString(16)).slice(-8) + ('0000000' + fnv(s, 0x7B5C1A9F).toString(16)).slice(-8);
const EN = ['Home', 'Ask', "Qur'an", 'Path', 'Kids'];
const LANGS = ['ar', 'bn', 'de', 'es', 'fa', 'fr', 'ha', 'hi', 'id', 'ja', 'ko', 'ku', 'pa', 'prs', 'ps', 'ru', 'so', 'sw', 'tr', 'ur', 'zh'];

console.log('=== which languages hold all five words ===');
const whole = {}, packs = {};
for (const l of LANGS) {
  const s = JSON.parse(fs.readFileSync('i18n/text/' + l + '.json', 'utf8')).s || {};
  packs[l] = EN.map(w => s[key(w)]);
  whole[l] = packs[l].every(x => x !== undefined);
}
const partial = LANGS.filter(l => !whole[l]);
console.log('       all five: ' + LANGS.filter(l => whole[l]).join(' '));
console.log('       English dock (some words missing): ' + partial.join(' '));
ok(partial.join(' ') === 'de es ha ja ko ku ps ru so sw zh', 'the eleven languages the audit found mixed are exactly the ones whose packs lack a word');

console.log('\n=== the dock on every language door ===');
const br = await chromium.launch(EXE ? { executablePath: EXE, args: ['--no-sandbox'] } : {});
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
for (const l of LANGS) {
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/' + l + '/', { waitUntil: 'load' });
  await pg.waitForTimeout(2200);
  const got = await pg.$$eval('.n2-bar .n2-dl', e => e.map(x => x.textContent.trim()));
  const want = whole[l] ? packs[l] : EN;
  ok(got.length === 5 && got.join('|') === want.join('|'), '/' + l + '/ dock: ' + got.join(' · ') + (whole[l] ? '  (its own five)' : '  (English, all five)'));
  await pg.close();
}

console.log('\n=== the language panel clears the dock (one rule in noor2.css, every page that has a dock) ===');
const ctx2 = await br.newContext({ viewport: { width: 390, height: 844 } });
for (const u of ['/', '/ask', '/kids', '/path/1', '/verse/2-186', '/ar/', '/dictionary/abu-bakr', '/prophets']) {
  const pg = await ctx2.newPage();
  await pg.goto(BASE + u, { waitUntil: 'load' });
  await pg.waitForTimeout(1800);
  await pg.evaluate(() => window.NOOR_LANG && window.NOOR_LANG.choose());
  await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => { const h = document.getElementById('noor-translate-hint'), b = document.querySelector('.n2-bar'); return h && b ? { hb: Math.round(h.getBoundingClientRect().bottom), bt: Math.round(b.getBoundingClientRect().top) } : null; });
  ok(r && r.hb <= r.bt, u + ': the panel ends at ' + (r && r.hb) + ', the dock starts at ' + (r && r.bt));
  await pg.close();
}
await br.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
