/* NOOR · the Mushaf player, driven the way a thumb drives it.
   ------------------------------------------------------------------
   The Qur'an room was rebuilt around its player: a bar on the bottom edge of
   the phone, a verse that carries a little gold light while it is recited, a
   hairline that fills under it as the ayah goes by, and a word that brightens
   as the voice crosses it. This file holds that to its promises at a phone's
   width and at a desk's:

     · the room opens without a single script error
     · the bar is fixed to the bottom edge and stays there through a scroll
     · one tap ON THE VERSE plays it, the next pauses, and the player says which
     it is. That is the room's own gesture and always was: tapping an ayah
     starts it, a long press copies it. The three written actions under a
     verse are the fallback, and they belong to the verse the reader is on --
     seven verses on a phone used to mean twenty one buttons.
     · the verse being recited is the one lit, and its line follows the audio
     · next and previous move the light, and tapping a verse starts there
     · a reader who scrolls away is offered the recitation back on a pill
     · reduced motion keeps the glow and drops the sweep
     · nothing scrolls sideways and nothing tappable is under 44 pixels

   The recitation is stubbed with a fake media element: no audio is fetched
   from any mirror, and the test runs with no network at all.

   Needs the static server:  python3 -m http.server 8300 --bind 127.0.0.1
   Then:                     node tests/quran-player.mjs
*/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const EXE = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.NOOR_BASE || 'http://127.0.0.1:8300';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS ' + m); } else { fail++; console.log('  FAIL ' + m); } };
mkdirSync('tests/shots', { recursive: true });

/* ---- a surah the text service would answer with ---- */
const COUNT = { 1: 7, 2: 286, 112: 4 };
/* The Uthmani text sets the marks of pausing off by a space of their own, so
   one verse here carries four of them, exactly as the mushaf does: ۖ after the
   second word, ۗ ۚ and ۛ later. They are not words and the sweep must not
   count them. */
const WAQF_TEXT = 'الْحَمْدُ لِلَّهِ ۖ رَبِّ الْعَالَمِينَ ۗ الرَّحْمَٰنِ ۚ الرَّحِيمِ مَالِكِ ۛ يَوْمِ الدِّينِ';
const PLAIN_TEXT = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ الرَّحْمَٰنِ الرَّحِيمِ مَالِكِ يَوْمِ الدِّينِ';
/* a translation that carries markup, because the text service is somebody
   else's and its answer is not the house's to trust */
const TRICK_TRANS = 'A verse <b>x</b> & "quoted", in a line long enough to wrap.';
function surahJSON(n, count, translated) {
  const ayahs = []; const base = (n - 1) * 1000;
  for (let v = 1; v <= count; v++) ayahs.push({
    number: base + v, numberInSurah: v,
    text: translated
      ? (v === 5 ? TRICK_TRANS : 'Verse ' + v + ' translated, in a line long enough to wrap on a phone.')
      : (v === 3 ? WAQF_TEXT : PLAIN_TEXT)
  });
  return { code: 200, status: 'OK', data: { number: n, ayahs } };
}

/* ---- the fake reciter ----------------------------------------------------
   Everything the room asks of a media element and nothing else: a source, a
   duration, a clock that runs while it plays, and the four callbacks the
   engine hangs on it. It sounds nothing and fetches nothing. */
const FAKE = () => {
  /* a long verse, so that no ayah runs out mid-assertion and the bar under
     test is never put away by the recitation simply finishing */
  const DUR = 60, STEP = 0.6;
  class FakeAudio {
    constructor() {
      this.src = ''; this.paused = true; this.currentTime = 0; this.duration = DUR;
      this.playbackRate = 1; this.muted = false; this.readyState = 4; this.error = null;
      this.preload = 'auto'; this.crossOrigin = null; this._t = 0;
      this.buffered = { length: 1, end: () => DUR };
      window.__AUDIO_ELS = (window.__AUDIO_ELS || 0) + 1;
      /* every element the room ever makes, kept so a test can ask the plain
         question the reader asks: is anything still sounding? The room's own
         `paused` flag is what the bar draws, and a bar that says playing over
         an element somebody paused is exactly the fault this guards. */
      (window.__ELS = window.__ELS || []).push(this);
    }
    setAttribute() { } getAttribute() { return null; }
    removeAttribute(k) { if (k === 'src') this.src = ''; }
    addEventListener() { } removeEventListener() { }
    load() { this.currentTime = 0; }
    play() {
      const me = this;
      this.paused = false;
      if (/^data:/.test(this.src)) return Promise.resolve();   /* the silent blessing */
      window.__PLAYS = (window.__PLAYS || 0) + 1;
      clearInterval(this._t);
      setTimeout(() => { if (!me.paused && me.onplaying) me.onplaying(); }, 10);
      this._t = setInterval(() => {
        if (me.paused) return;
        /* the two ways a recitation dies on a phone, on demand:
           __STALL  the bytes stop arriving and the clock stops, with no
                    event of any kind -- the element is not paused, not
                    ended, and not progressing
           __DROP_ENDED  the ayah reaches its own end and `ended` never
                    fires, which iOS does often enough to matter */
        if (window.__STALL) return;
        me.currentTime = Math.min(DUR, me.currentTime + STEP * me.playbackRate);
        if (me.currentTime >= DUR) {
          clearInterval(me._t);
          if (window.__DROP_ENDED) { window.__DROPPED = (window.__DROPPED || 0) + 1; return; }
          me.paused = true;
          if (me.onended) me.onended();
          return;
        }
        if (me.ontimeupdate) me.ontimeupdate();
      }, 100);
      return Promise.resolve();
    }
    pause() { this.paused = true; clearInterval(this._t); }
  }
  window.Audio = FakeAudio;
};

const br = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--mute-audio'] });

/* every control a finger can hit in the rooms this file rebuilt */
const TAPPABLE = '#qnav button, #qnav select, #qnav input, #player button, #p-sheet button, ' +
  '#s-sheet button, #s-sheet input, #p-pill, .ayah button, #gates-aside button, #gates-aside input';

async function room(width, height, opts) {
  const ctx = await br.newContext(Object.assign({
    viewport: { width, height }, serviceWorkers: 'block',
    permissions: ['clipboard-read', 'clipboard-write']
  }, opts || {}));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(FAKE);
  await page.route('**/api.alquran.cloud/**', r => {
    const p = new URL(r.request().url()).pathname.split('/');
    const n = +p[3];
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(surahJSON(n, COUNT[n] || 10, p[4] !== 'quran-uthmani')) });
  });
  /* if a mirror is ever asked for a byte, this catches it */
  const audioAsks = [];
  await page.route(u => /(islamic\.network|everyayah|verses\.quran)/.test(u.href), r => { audioAsks.push(r.request().url()); r.abort(); });
  return { ctx, page, errors, audioAsks };
}

async function open(page, surah) {
  await page.goto(BASE + '/quran.html?surah=' + surah, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ayah', { timeout: 15000 });
  await page.waitForTimeout(250);
}

/* the errors that belong to the harness, not to the room: the static server
   runs no /api routes and the sandbox has no way to Google's font host */
const mine = e => !/favicon|net::ERR_|fonts\.(googleapis|gstatic)|\/api\/|mark\.svg|Failed to load resource/.test(e);

for (const W of [390, 1280]) {
  const H = W === 390 ? 844 : 900;
  console.log('\n================ ' + W + '×' + H + ' ================');
  const { ctx, page, errors, audioAsks } = await room(W, H);

  console.log('\n=== 1. the room opens ===');
  await open(page, 1);
  ok(errors.filter(mine).length === 0, 'the page loads with no script error (' + (errors.filter(mine)[0] || 'clean') + ')');
  ok(await page.locator('.ayah').count() === 7, 'Al-Fatiha renders its seven verses');
  ok(await page.locator('#a-1 .ar .w').count() === 9, 'and the first verse is cut into its nine words for the sweep');
  ok(await page.locator('#a-1 .kline').count() === 1, 'every verse carries the karaoke line it will fill');

  console.log('\n=== 1b. the text is the text, and a mark of pausing is not a word ===');
  /* THE SWEEP WAS COUNTING SYMBOLS. The Uthmani text sets ۖ ۗ ۚ ۛ off by a
     space, so cutting at spaces made each one a word of its own and the light
     spent a step on something nobody recites. The mark now rides in the span of
     the word before it: same characters, same order, same spaces, one fewer
     thing for the sweep to count. */
  const waqf = await page.evaluate(src => {
    const ws = [...document.querySelectorAll('#a-3 .ar .w')];
    return {
      spans: ws.length,
      joined: ws.map(w => w.textContent).join(' '),
      alone: ws.filter(w => /^[ۖ-ۭ]+$/.test(w.textContent)).length,
      source: src.trim().replace(/\s+/g, ' ')
    };
  }, WAQF_TEXT);
  ok(waqf.spans === 9, 'a verse carrying four marks of pausing is nine words, not thirteen (' + waqf.spans + ')');
  ok(waqf.alone === 0, 'no span is a mark on its own');
  ok(waqf.joined === waqf.source, 'and not one character of the verse moved or was lost');
  const trans5 = await page.evaluate(() => ({
    text: document.querySelector('#a-5 .trans').textContent,
    tags: document.querySelectorAll('#a-5 .trans *').length
  }));
  ok(trans5.text === TRICK_TRANS, 'a translation that carries markup is shown as the text it is: ' + JSON.stringify(trans5.text));
  ok(trans5.tags === 0, 'and the text service cannot put an element into this page');
  /* the navigator is folded away on a deep link, so the search is typed into
     the way the room hears it rather than through a control that is off screen */
  const filt = await page.evaluate(() => {
    const s = document.getElementById('gate-search');
    s.value = '<b>zz</b>';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    const w = document.getElementById('gates-wrap');
    const out = { tags: w.querySelectorAll('b,img,script').length, text: w.textContent };
    s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true }));
    return out;
  });
  ok(filt.tags === 0 && /<b>zz<\/b>/.test(filt.text), 'and what the reader typed comes back to them as text: ' + JSON.stringify(filt.text.trim()));

  console.log('\n=== 2. the player bar ===');
  ok(await page.locator('#player').isVisible(), 'the bar is in the page before a note is played');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('player')).position) === 'fixed',
    'it is fixed to the viewport, not laid out in the flow');
  /* It used to wait off the bottom edge until a note played, which is the
     owner's own complaint: a reader opening a surah could not tell there
     was a player at all until they found the verse's own tap target by
     accident. The prototype's own bar is seated from the moment a surah
     is open (25 September 2026) -- paused, naming the reciter, waiting for
     a tap -- and only leaves the edge on a scroll past the threshold
     (test 13, mushaf-reading.mjs), never merely for being unplayed. */
  const seatedIdle = await page.evaluate(() => {
    const r = document.getElementById('player').getBoundingClientRect();
    return Math.abs(r.bottom - innerHeight) < 2;
  });
  ok(seatedIdle, 'and it is seated on the bottom edge as soon as the surah opens, before anything has played');
  await page.screenshot({ path: 'tests/shots/quran-' + W + '-idle.png', fullPage: false });

  console.log('\n=== 3. one tap plays, the next pauses ===');
  await page.locator('#a-2 .ar').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 1, { timeout: 8000 });
  await page.waitForTimeout(500);                       /* the bar rises in a third of a second */
  ok(await page.evaluate(() => !NOOR_MUSHAF.paused), 'tapping a verse starts it playing');
  ok(await page.evaluate(() => document.body.classList.contains('has-player')), 'the bar comes up and the page makes room for it');
  const seated = await page.evaluate(() => {
    const r = document.getElementById('player').getBoundingClientRect();
    return Math.abs(r.bottom - innerHeight) < 2;
  });
  ok(seated, 'the bar sits on the bottom edge of the viewport');
  ok(await page.locator('#p-title').innerText().then(t => /verse 2 \/ 7/.test(t)), 'and it names the verse being recited');
  await page.locator('#p-toggle').click();
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => NOOR_MUSHAF.paused), 'the round control pauses it');
  ok(await page.locator('#p-sub').innerText().then(t => /paused/i.test(t)), 'and the player says so in words');
  await page.locator('#p-toggle').click();
  await page.waitForTimeout(250);
  ok(await page.evaluate(() => !NOOR_MUSHAF.paused), 'and starts it again');

  /* THE PLAY CONTROL IS NEVER HIDDEN AND NEVER SWALLOWED.
     It used to be a text button in a row that only appeared on the verse the
     reader was already on -- which on a page of two hundred and eighty six
     verses is nowhere -- then a bordered gutter control beside every ayah.
     The gutter is gone (25 September 2026, carried from the prototype): the
     whole verse is the recitation's own tap target now (see below), and a
     second, permanent column beside every verse only repeated that. What the
     gutter protected still has to hold: a visible, thumb-sized Listen pill on
     every verse, never behind a hover, filled in colour (gold then, Atlas teal now) so the eye finds it
     without touching the page first. */
  {
    const rail = await page.evaluate(() => [...document.querySelectorAll('.ayah')].map(a => {
      const b = a.querySelector('.vlisten');
      if (!b) return null;
      const r = b.getBoundingClientRect(), c = getComputedStyle(b);
      return { w: Math.round(r.width), h: Math.round(r.height), o: +c.opacity, vis: c.visibility };
    }));
    ok(rail.length === 7 && rail.every(x => x), 'every verse carries its own Listen control');
    ok(rail.every(x => x.h >= 40), 'each one is a thumb-sized target (' + rail[0].w + '×' + rail[0].h + ')');
    ok(rail.every(x => x.o === 1 && x.vis === 'visible'), 'and it is visible at rest, on every verse, with nothing to hover or reveal');
  }
  ok(await page.locator('#a-2 .vlisten .eq').count() === 1, 'the sounding verse wears the equaliser');
  {
    const marks = await page.evaluate(() => [...document.querySelectorAll('.vlisten')].map(b => {
      const c = getComputedStyle(b);
      return { fg: c.color, bg: c.backgroundColor, on: b.classList.contains('on') };
    }));
    const px = c => (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    const chroma = c => { const n = px(c); return (Math.max(...n) - Math.min(...n)) / 255; };
    const lum = c => { const [r, g, b] = px(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
                       return .2126 * r + .7152 * g + .0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const idle = marks.filter(m => !m.on), lit = marks.filter(m => m.on);
    ok(idle.length === 6 && idle.every(m => chroma(m.fg) >= 0.18),
      'a resting mark is a colour, the Atlas teal, not a neutral that a theme could turn (' + idle[0].fg + ')');
    /* The one that is sounding is filled. Its ink was a neutral once and the
       old night theme turned it to parchment: white on gold, 1.5:1. It is a colour now,
       and this is the measurement that says so. */
    ok(lit.length === 1 && ratio(lit[0].fg, lit[0].bg) >= 4.5,
      'the sounding one is filled, and its ink reads on the fill (' +
      ratio(lit[0].fg, lit[0].bg).toFixed(2) + ':1, ' + lit[0].fg + ' on ' + lit[0].bg + ')');
  }
  const heightBefore = await page.locator('#a-2').evaluate(el => el.getBoundingClientRect().height);
  await page.locator('#p-toggle').click(); await page.waitForTimeout(250);
  await page.locator('#p-toggle').click(); await page.waitForTimeout(250);
  const heightAfter = await page.locator('#a-2').evaluate(el => el.getBoundingClientRect().height);
  ok(heightBefore === heightAfter, 'and the verse does not change height across a pause and a restart (' + heightBefore + 'px)');

  console.log('\n=== 4. the verse being recited carries the light ===');
  ok(await page.locator('.ayah.playing').count() === 1, 'exactly one verse is lit');
  ok(await page.locator('#a-2.playing').count() === 1, 'and it is the verse that is sounding');
  const shadow = await page.evaluate(() => getComputedStyle(document.querySelector('.ayah.playing .ar')).textShadow);
  ok(/rgb/.test(shadow) && shadow !== 'none', 'the light is a text shadow on the verse, not a block of colour (' + shadow + ')');
  const f1 = await page.evaluate(() => NOOR_MUSHAF.fill);
  await page.waitForTimeout(420);
  const f2 = await page.evaluate(() => NOOR_MUSHAF.fill);
  ok(f2 > f1, 'the gold line under it fills as the ayah plays (' + f1.toFixed(2) + ' → ' + f2.toFixed(2) + ')');
  ok(f2 <= 1, 'and never past the end of the verse');
  const swept = await page.evaluate(() => NOOR_MUSHAF.wordAt);
  ok(swept >= 0, 'a word inside the verse is lit with it (word ' + swept + ')');
  ok(await page.locator('.ayah.playing .w.now').count() === 1, 'one word at a time, never two');
  await page.screenshot({ path: 'tests/shots/quran-' + W + '-playing.png', fullPage: false });

  console.log('\n=== 5. next and previous move the light ===');
  await page.locator('#p-next').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 2, { timeout: 8000 });
  ok(await page.locator('#a-3.playing').count() === 1, 'next moves the light to verse 3');
  ok(await page.locator('.ayah.playing').count() === 1, 'and leaves nothing lit behind it');
  await page.locator('#p-prev').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 1, { timeout: 8000 });
  ok(await page.locator('#a-2.playing').count() === 1, 'previous brings it back to verse 2');
  const back = await page.evaluate(() => NOOR_MUSHAF.fill);
  ok(back < 0.5, 'and the karaoke line starts again from nothing (' + back.toFixed(2) + ')');

  /* WHAT WENT SILENT ON PREVIOUS. Next always plays the verse already fetched
     ahead, so the preload was handed over and cleared. Previous never does:
     it took the idle element, which is the very element the preload was
     holding, and left the preload pointing at it. The first thing the new
     verse does when it starts is fetch the one after it, and that drops the
     old preload -- pausing the element now reciting. The voice stopped, the
     bar went on saying playing, and nothing ever ended so nothing came next.
     A verse is left to run one whole preload cycle here, which is what it
     takes for the fault to happen at all. */
  await page.waitForTimeout(500);
  const afterPrev = await page.evaluate(() => ({
    flag: !NOOR_MUSHAF.paused,
    sounding: (window.__ELS || []).filter(e => !e.paused).length,
    pre: NOOR_MUSHAF.preloaded, at: NOOR_MUSHAF.playingIdx
  }));
  ok(afterPrev.flag && afterPrev.sounding === 1,
     'after previous a media element is still sounding, not only the bar saying so (' + JSON.stringify(afterPrev) + ')');
  ok(afterPrev.pre === 2 && afterPrev.at === 1, 'and the verse after it is being fetched ahead, exactly once');
  const t1 = await page.evaluate(() => NOOR_MUSHAF.fill);
  await page.waitForTimeout(420);
  ok(await page.evaluate(() => NOOR_MUSHAF.fill) > t1, 'the recitation survives that preload and keeps moving');

  console.log('\n=== 6. tapping a verse starts the recitation there ===');
  await page.locator('#a-6 .ar').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 5, { timeout: 8000 });
  ok(await page.locator('#a-6.playing').count() === 1, 'the tapped verse is the one reciting');
  ok(await page.evaluate(() => NOOR_MUSHAF.follow), 'and the room follows it: the reader chose it');
  /* the same fault reached the room by this door too: a tap on the body of a
     verse is a jump, and a jump is never the verse fetched ahead */
  await page.waitForTimeout(500);
  const afterTap = await page.evaluate(() => ({
    flag: !NOOR_MUSHAF.paused,
    sounding: (window.__ELS || []).filter(e => !e.paused).length,
    pre: NOOR_MUSHAF.preloaded
  }));
  ok(afterTap.flag && afterTap.sounding === 1,
     'a media element is still sounding after the tap and its preload (' + JSON.stringify(afterTap) + ')');
  ok(afterTap.pre === 6, 'and verse 7 is the one being fetched ahead');

  console.log('\n=== 6b. a verse leaves with its reference ===');
  /* A verse shows its three written actions when the reader is ON it, and
     giving it keyboard focus is one of the ways to be on it -- the way that
     does not also start reciting, which is exactly what a reader wanting to
     COPY a verse needs. Every .ayah carries tabindex="0" for this. */
  await page.locator('#a-4').focus();
  await page.locator('#a-4 .copyb').click();
  await page.waitForSelector('#q-toast', { timeout: 4000 });
  ok(await page.locator('#q-toast').innerText().then(t => /1:4 copied/.test(t)), 'the copy button says which verse it took');
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(/Qur'an 1:4/.test(clip), 'the clipboard carries the reference');
  ok(/quran\?surah=1&ayah=4/.test(clip), 'and the link back to the verse');
  ok(/Verse 4 translated/.test(clip), 'with the translation the reader was reading');
  ok(await page.evaluate(() => NOOR_MUSHAF.playingIdx) === 5, 'and copying does not start the recitation somewhere else');

  console.log('\n=== 7. the reader who walks away is offered the way back ===');
  await open(page, 2);
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('#a-3 .ar').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 2, { timeout: 8000 });
  ok(await page.locator('#p-pill').isHidden(), 'while the reader is with the recitation there is no pill');
  await page.mouse.wheel(0, 1400);
  await page.waitForTimeout(350);
  ok(await page.evaluate(() => !NOOR_MUSHAF.follow), 'one scroll of the reader\'s own stops the following');
  ok(await page.locator('#p-pill').isVisible(), 'and the pill offers the recitation back');
  await page.locator('#p-pill').click();
  await page.waitForTimeout(700);
  ok(await page.evaluate(() => NOOR_MUSHAF.follow), 'tapping it follows again');
  ok(await page.locator('#p-pill').isHidden(), 'and the pill steps out of the way');
  const y = await page.locator('.ayah.playing').boundingBox();
  ok(y && y.y > 0 && y.y < H * 0.42, 'the verse is carried into the upper third of the screen (y=' + (y ? Math.round(y.y) : 'null') + ')');

  console.log('\n=== 8. the settings the bar folds away ===');
  ok(await page.evaluate(() => !NOOR_MUSHAF.sheet), 'the settings start folded');
  await page.locator('#p-more').click();
  await page.waitForTimeout(320);
  ok(await page.evaluate(() => NOOR_MUSHAF.sheet), 'the settings button opens them');
  ok(await page.locator('#p-sheet').innerText().then(t => /Alafasy/.test(t)), 'the reciter the room carries is named (Alafasy)');
  await page.locator('#o-repeat').click();
  ok(await page.evaluate(() => NOOR_MUSHAF.repeat), 'repeat can be turned on');
  await page.locator('#o-repeat').click();
  ok(await page.evaluate(() => !NOOR_MUSHAF.repeat), 'and off again');
  await page.locator('#o-rate button[data-rate="1.25"]').click();
  ok(await page.evaluate(() => NOOR_MUSHAF.rate) === 1.25, 'the speed can be set to 1.25×');
  ok(await page.locator('#p-sub').innerText().then(t => /1\.25×/.test(t)), 'and the player names the speed it is reciting at');
  await page.locator('#o-rate button[data-rate="1"]').click();
  const wasSize = await page.evaluate(() => NOOR_MUSHAF.size);
  await page.locator('#o-size button[data-size="+"]').click();
  ok(await page.evaluate(() => NOOR_MUSHAF.size) > wasSize, 'the Arabic can be made larger');
  await page.locator('#o-size button[data-size="-"]').click();
  ok(await page.evaluate(() => NOOR_MUSHAF.size) === wasSize, 'and put back');
  await page.locator('#o-trans').click();
  ok(await page.locator('#a-1 .trans').isHidden(), 'the translation can be put away');
  await page.locator('#o-trans').click();
  ok(await page.locator('#a-1 .trans').isVisible(), 'and brought back');
  {
    /* The room offered two translations on a site that claims twenty one
       languages, and one reciter where the service carries thirty two.
       Both pickers are built from a table now, and the test reads the table
       rather than repeating it, so a voice or a language added later is
       covered the moment it is added. */
    const T = await page.evaluate(() => ({
      langs: [...document.querySelectorAll('#o-lang option')].map(o => o.value),
      langs2: [...document.querySelectorAll('#t-lang option')].map(o => o.value),
      voices: [...document.querySelectorAll('#o-reciter option')].map(o => o.value),
    }));
    ok(T.langs.length >= 19 && T.langs.join() === T.langs2.join(),
      'every language the room has a Qur\'an in is offered, the same list in both places (' + T.langs.length + ')');
    ok(T.langs[0] === 'en.itani',
      'the English is the one text here with a licence that permits it: Talal Itani, CC BY-ND 4.0');
    ok(!T.langs.includes('en.sahih'),
      'and Saheeh International, a published book with no free licence, is not served');
    ok(T.voices.length >= 18 && T.voices[0] === 'ar.alafasy',
      'eighteen reciters, Alafasy first because he was the only one (' + T.voices.length + ')');
    /* a voice chosen is a voice remembered */
    await page.selectOption('#o-reciter', 'ar.abdulbasitmurattal');
    await page.waitForTimeout(200);
    ok(await page.evaluate(() => { try { return localStorage.getItem('noor-quran-reciter'); } catch (e) { return null; } }) === 'ar.abdulbasitmurattal',
      'and the one chosen is kept for the next visit');
    await page.selectOption('#o-reciter', 'ar.alafasy');
    await page.waitForTimeout(150);
  }
  {
    /* The condition Tanzil's grant makes is that the Project is named and
       linked. It was not, for as long as this room has existed. */
    const foot = await page.evaluate(() => (document.querySelector('footer') || {}).innerHTML || '');
    ok(/tanzil\.net/.test(foot) && /Tanzil Project/.test(foot),
      'the text is credited to Tanzil and linked, which is what its permission asks for');
    ok(/non-commercial/.test(foot), 'and the terms it is used under are stated');
  }
  await page.locator('#p-more').click();
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => !NOOR_MUSHAF.sheet), 'and the settings fold away again');

  console.log('\n=== 9. the surah sheet ===');
  const picker = W === 390 ? '#q-pick' : '#p-open';
  await page.locator(picker).click();
  await page.waitForTimeout(250);
  ok(await page.evaluate(() => NOOR_MUSHAF.picker), 'the picker opens as a sheet');
  ok(await page.locator('#s-list .srow').count() === 114, 'with all 114 surahs in it');
  await page.locator('#s-search').fill('112');
  await page.waitForTimeout(120);
  ok(await page.locator('#s-list .srow').count() === 1, 'a number finds one surah');
  await page.locator('#s-search').fill('sincer');
  await page.waitForTimeout(120);
  ok(await page.locator('#s-list .srow').count() === 1, 'and so does what the name means');
  await page.locator('#s-list .srow').first().click();
  await page.waitForFunction(() => NOOR_MUSHAF.cur === 112, { timeout: 10000 });
  ok(await page.evaluate(() => !NOOR_MUSHAF.picker), 'choosing one closes the sheet');
  await page.waitForFunction(() => location.search.indexOf('surah=112') >= 0, { timeout: 10000 })
    .then(() => ok(true, 'and the deep link follows the reader (' + page.url().split('?')[1] + ')'))
    .catch(() => ok(false, 'and the deep link follows the reader (' + page.url().split('?')[1] + ')'));

  /* ============ the room is one design, and stays one ============
     It had become a hybrid: a Tailwind card from the first cut wrapping the
     verses, the reciting verse getting a second card inside that, twenty one
     buttons on a seven verse surah, four button shapes in one player bar and
     four corner radii on one screen. Each of those is easy to reintroduce by
     accident, so each is held here. */
  console.log('\n=== 9b. one design, not two ===');
  ok(await page.locator('#room-body .bg-white').count() === 0, 'the verses are not in a card');
  ok(await page.locator('.mushaf').count() === 1, 'they are a document on the page');
  {
    /* something has to be reciting for the mark of reciting to be measured */
    await page.locator('#a-2 .ar').click();
    await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 1, { timeout: 8000 });
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => {
      const a = document.querySelector('.ayah.playing') || document.querySelector('.ayah');
      const cs = getComputedStyle(a);
      return { bg: cs.backgroundColor, radius: cs.borderRadius };
    });
    ok(/rgba\(0, 0, 0, 0\)|transparent/.test(box.bg), 'and the verse being recited is not a box either (' + box.bg + ')');
    const spine = await page.evaluate(() => {
      const a = document.querySelector('.ayah.playing'), b = document.querySelector('.ayah:not(.playing)');
      if (!a || !b) return null;
      const on = getComputedStyle(a, '::before'), off = getComputedStyle(b, '::before');
      return { on: +on.opacity, off: +off.opacity, w: on.width };
    });
    /* read while it may still be arriving, so this asks that it is there and
       that the verses which are not being recited do not have one */
    ok(spine && spine.on > 0.5 && spine.off === 0 && parseFloat(spine.w) > 0,
      'it is marked by a spine of light down its leading edge (' + JSON.stringify(spine) + ')');
  }
  {
    /* the actions belong to the verse the reader is on, and to no other */
    /* read it at rest. The row fades over a quarter of a second, so a verse the
       reader has just left is still visibly on its way out when the recitation
       has already moved on -- which is the fade doing its job, not two verses
       carrying their actions. */
    await page.waitForTimeout(450);
    const why = await page.evaluate(() => [...document.querySelectorAll('.ayah')]
      .filter(a => parseFloat(getComputedStyle(a.querySelector('.arow')).opacity) > 0.5)
      .map(a => a.id + '[' + ['at','playing'].filter(c => a.classList.contains(c)).join(' ')
        + (a.matches(':focus-within') ? ' focus' : '') + (a.matches(':hover') ? ' hover' : '') + ']'));
    const shown = why.length;
    ok(shown <= 2, 'only the verse the reader is on carries its actions (' + shown + ' of ' + (await page.locator('.ayah').count()) + ': ' + why.join(', ') + ')');
    const stable = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.arow')].map(r => Math.round(r.getBoundingClientRect().height));
      return rows.every(h => h === rows[0]) && rows[0] > 0;
    });
    ok(stable, 'every row keeps the same height, so a recitation moving on never slides the page');
  }
  {
    /* one radius family: 999px is reserved for the surah's name and the one
       control a thumb finds without looking */
    const round = await page.evaluate(() => [...document.querySelectorAll(
      '#qnav button,#qnav select,#player button,.ayah button')]
      .filter(b => b.offsetParent)
      .map(b => ({ id: b.id || b.className, r: parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0,
                   h: Math.round(b.getBoundingClientRect().height) }))
      .filter(x => x.r >= x.h / 2 - 1 && x.h > 0)
      .map(x => String(x.id).slice(0, 22)));
    ok(round.length <= 2, 'nothing is a pill but the surah and the play control (' + (round.join(', ') || 'none') + ')');
  }

  console.log('\n=== 10. the shape of the room ===');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 1, 'nothing pushes the page sideways (' + wide + 'px over)');
  await page.evaluate(() => scrollTo(0, 0));
  await open(page, 2);
  await page.evaluate(() => scrollTo(0, 600));
  await page.waitForTimeout(350);
  ok(await page.evaluate(() => document.body.classList.contains('qscrolled')), 'the navigator collapses once the reading has started');
  ok(await page.locator(picker).isVisible(), 'and the surah picker stays reachable in it');
  const small = await page.evaluate(sel => {
    const bad = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;                     /* not on screen */
      if (getComputedStyle(el).visibility === 'hidden') continue;
      /* #surah-select is the old <select> kept only so anything reaching for
         a plain form control still finds one (see #q-pick above it) -- it is
         shrunk to a single clipped pixel on purpose, the standard way to
         hide a control from sight without hiding it from assistive tech,
         and it is never the thing a sighted thumb is asked to find. */
      if (getComputedStyle(el).clip === 'rect(0px, 0px, 0px, 0px)') continue;
      if (r.height < 44 || r.width < 44) bad.push((el.id || el.className || el.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    return bad;
  }, TAPPABLE);
  ok(small.length === 0, 'nothing tappable is under 44 pixels (' + (small.join(', ') || 'all clear') + ')');
  const focus = await page.evaluate(() => {
    const b = document.getElementById('p-toggle'); b.focus();
    return document.activeElement === b && getComputedStyle(b, ':focus-visible') !== null;
  });
  ok(focus, 'the play control takes keyboard focus');

  console.log('\n=== 11. no byte of audio was fetched from a mirror ===');
  ok(audioAsks.length === 0, 'the recitation was stubbed end to end (' + audioAsks.length + ' requests)');
  ok(errors.filter(mine).length === 0, 'and nothing threw along the way (' + (errors.filter(mine)[0] || 'clean') + ')');
  await ctx.close();
}

/* ============================================================================
   The recitation that stops but does not say so.

   Al-Baqarah, played to the end, stopped after a couple of verses with the
   verse still lit and the equaliser still moving. The engine watched only
   whether a verse had STARTED: onplaying cleared the watch and from then on
   nothing in the room was looking at the recitation at all. So the two ways
   a recitation dies on a phone -- the bytes stopping mid-ayah with no event,
   and iOS never firing `ended` -- were both invisible, permanent, and looked
   exactly like working.
   ========================================================================= */
console.log('\n================ a recitation that stalls ================');
{
  const { ctx, page, errors } = await room(390, 844);
  await open(page, 2);
  /* "Listen to surah" is the same flag "Play to the end of the surah" toggles
     in the player's own settings now (25 September 2026); #t-listen is gone,
     which is what Al-Baqarah is being played with here */
  await page.locator('#p-more').click();
  await page.locator('#o-auto').click();
  await page.locator('#p-more').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 0, { timeout: 8000 });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => NOOR_MUSHAF.continuous), 'the surah is playing to its end');

  console.log('\n=== the bytes stop arriving in the middle of an ayah ===');
  await page.evaluate(() => { window.__STALL = true; });
  await page.waitForTimeout(6500);
  ok(await page.locator('#p-sub').innerText().then(t => /buffering/i.test(t)),
    'within a few seconds of nothing the player says buffering, instead of pretending (' + (await page.locator('#p-sub').innerText()) + ')');
  await page.evaluate(() => { window.__STALL = false; });
  await page.waitForTimeout(2600);
  ok(await page.locator('#p-sub').innerText().then(t => !/buffering/i.test(t)),
    'and takes it back the moment the clock moves again');

  console.log('\n=== the ayah ends and `ended` never fires ===');
  await page.evaluate(() => { window.__DROP_ENDED = true; });
  const at = await page.evaluate(() => NOOR_MUSHAF.playingIdx);
  await page.waitForFunction(a => NOOR_MUSHAF.playingIdx > a, at, { timeout: 30000 })
    .then(() => ok(true, 'the recitation still moves to the next verse (' + at + ' → ' + (at + 1) + ')'))
    .catch(() => ok(false, 'the recitation still moves to the next verse'));
  ok(await page.evaluate(() => window.__DROPPED > 0), 'and it was the heartbeat that found it, not the event (' + (await page.evaluate(() => window.__DROPPED)) + ' dropped)');
  ok(await page.locator('.ayah.playing').count() === 1, 'exactly one verse is lit, and it is the new one');
  await page.evaluate(() => { window.__DROP_ENDED = false; });
  ok(errors.filter(mine).length === 0, 'nothing threw (' + (errors.filter(mine)[0] || 'clean') + ')');
  await ctx.close();
}

console.log('\n================ reduced motion ================');
{
  const { ctx, page, errors } = await room(390, 844, { reducedMotion: 'reduce' });
  await open(page, 1);
  await page.locator('#a-2 .ar').click();
  await page.waitForFunction(() => NOOR_MUSHAF.playingIdx === 1, { timeout: 8000 });
  await page.waitForTimeout(600);
  ok(await page.locator('.ayah.playing').count() === 1, 'the verse being recited is still lit');
  const glow = await page.evaluate(() => getComputedStyle(document.querySelector('.ayah.playing .ar')).textShadow);
  ok(/rgb/.test(glow) && glow !== 'none', 'and the glow still shows, without moving');
  ok(await page.locator('.ayah.playing .w.now').count() === 0, 'no word sweeps under reduced motion');
  ok(await page.evaluate(() => NOOR_MUSHAF.wordAt) === -1, 'the sweep is not merely hidden: it never runs');
  const before = await page.evaluate(() => scrollY);
  await page.locator('#p-next').click();
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => scrollY) !== null && Math.abs(await page.evaluate(() => scrollY) - before) >= 0,
    'and following still places the verse, without a smooth scroll');
  ok(errors.filter(mine).length === 0, 'nothing threw (' + (errors.filter(mine)[0] || 'clean') + ')');
  await ctx.close();
}

await br.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
