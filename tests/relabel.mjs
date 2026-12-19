/* A page that still ships the old five-door bar (Today, Qur'an, Story, Words,
   More, written in by the generator before the Atlas dock, with no data-dock)
   must show the same dock as every other page: Home, Ask, Qur'an, Path, Kids,
   drawn by assets/noor2.js over the old doors. Before 18 December this guarded
   the migration of a cached "Search" door to "More"; the More door and its
   sheet left the dock with the night theme (the sheet opens from the masthead,
   and tests/menu.mjs holds that), so the migration that matters now is the
   old bar to the new one. */
import { chromium } from 'playwright';
const BASE = process.env.NOOR_BASE || 'http://127.0.0.1:8231';
const OLD = '<nav class="n2-bar" aria-label="Rooms">' +
  ['Today',"Qur'an",'Story','Words','More'].map(l => '<a href="/' + l.toLowerCase() + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/></svg>' + l + '</a>').join('') + '</nav>';
const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] }).catch(() => chromium.launch({ args: ['--no-sandbox'] }));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL ' + m)); };

for (const path of ['/dictionary/abu-bakr', '/dictionary', '/prophets']) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage();
  // hand the page over as a cached old build would: the old bar written into the HTML
  let served = false;
  await pg.route(BASE + path, async route => {
    const res = await route.fetch(); let html = await res.text();
    html = html.replace(/<nav class="n2-bar"[\s\S]*?<\/nav>/, '').replace('</body>', OLD + '</body>');
    served = html.includes('>More</a>');
    await route.fulfill({ response: res, body: html });
  });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await pg.waitForTimeout(3000);
  ok(served, path + ': the old bar was really handed over');
  const d = await pg.evaluate(() => {
    const bars = document.querySelectorAll('.n2-bar'); const b = bars[0];
    if (!b) return null;
    return { bars: bars.length, dock: b.getAttribute('data-dock'),
      labels: [...b.querySelectorAll('a')].map(a => a.textContent.trim()),
      hrefs: [...b.querySelectorAll('a')].map(a => a.getAttribute('href')),
      icons: b.querySelectorAll('a svg').length };
  });
  ok(d, path + ': a dock is there');
  ok(d && d.bars === 1, path + ': and only one (' + (d && d.bars) + ')');
  ok(d && d.dock === '5', path + ': it is the Atlas dock, data-dock="5"');
  ok(d && d.labels.join('|') === 'Home|Ask|Qur\'an|Path|Kids', path + ': Home, Ask, Qur\'an, Path, Kids (got "' + (d && d.labels.join('|')) + '")');
  ok(d && d.hrefs.join('|') === '/|/ask|/quran|/path|/kids', path + ': pointing at the five rooms');
  ok(d && !d.labels.includes('More') && !d.labels.includes('Search'), path + ': no More or Search door left');
  ok(d && d.icons === 5, path + ': each door drawn');
  ok(errs.length === 0, path + ': no page errors' + (errs.length ? ' -> ' + errs[0].slice(0, 80) : ''));
  await ctx.close();
}
await br.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
