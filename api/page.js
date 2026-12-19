// The rooms, rendered on the server: one Light, one verse, one surah, one
// chapter of the Path, and the day, each as a whole page in the second cut's
// shell, with the shelves that list them.
//
// Why this exists. The library's material lived behind scripts: a Light was a
// tile the home page fetched, a chapter was a JSON file the Path opened in
// place, a verse was a reel with nowhere to land. None of it had an address a
// crawler could read, a messaging app could preview, or a reader could keep.
// This route gives each of them one, built whole from the library's own files
// on request and cached at the edge for a day.
//
// Every fact on these pages comes from the files beside this one (lights/,
// node/, study/, nodes-index.js, the dictionary index, the reels manifest,
// the reels' Qur'an table) or from api.alquran.cloud (the Uthmani text and
// Saheeh International, cached in memory and in the store for thirty days).
// Nothing is written here.
//
// Reached through rewrites in vercel.json:
//   /light/<id>   ?kind=light&id=      /light    ?kind=lights  (/lights is
//   taken by the lights/ folder on the filesystem, so the shelf is singular)
//   /path/<n>     ?kind=path&n=        /path     ?kind=paths
//   /verse/<ref>  ?kind=verse&ref=     /verses   ?kind=verses
//   /surah/<n>    ?kind=surah&n=       /today    ?kind=today[&date=]
//   /prophet/<id>    ?kind=prophet&id=      (prophets-data.js, 25)
//   /companion/<id>  ?kind=companion&id=    (characters.js, the companions)
//   /character/<id>  ?kind=character&id=    (characters.js, the angels, jinn,
//                                            animals and end time figures)
//   /place/<id>      ?kind=place&id=        (places.js, 34)
//   /name/<n>        ?kind=name&n=          (allah.html's NAMES, the 99)
// The loaders are exported so api/sitemap.js lists the same rooms.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { kv, kvReady } from "./_kv.js";
import { pickWord, pickChapter } from "./_schedule.js";
import { scoreLights, hijriOf, hijriName } from "./_lights.js";
import { manifestHost } from "./_reels.js";

const SITE = "https://noorcodex.com";
const OG_DEFAULT = SITE + "/assets/brand/og.png";
const AV = "18";                                /* atlas.css and atlas-rooms.css (check-versions.py holds it equal to the pages) */
const V = "18";                                 /* the shell's cache-buster (noor2.css, noor2.js, atlas.css); batch C raised it from 14 to 15, the cache alignment to 16 */
const CACHE = "public, s-maxage=86400, stale-while-revalidate=604800";
const API = "https://api.alquran.cloud/v1";
const MANIFEST_URL = SITE + "/reels/index.json";
const TTL = "2592000";                           /* thirty days, in seconds */

/* ---------------------------------------------------------------------------
   the files, read once per instance
--------------------------------------------------------------------------- */
const ROOT = process.cwd();
const fileOf = rel => path.join(ROOT, rel);
const readText = rel => { try { return fs.readFileSync(fileOf(rel), "utf8"); } catch { return null; } };
const readJSON = rel => { const t = readText(rel); if (t == null) return null; try { return JSON.parse(t); } catch { return null; } };
const memo = new Map();
const once = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };

export const lights = () => once("lights", () => { const j = readJSON("lights/all.json"); return (j && Array.isArray(j.lights)) ? j.lights : []; });
export const lightById = id => lights().find(L => L.id === id) || null;
export const dictionary = () => once("dict", () => { const j = readJSON("assets/dict-index.json"); return (j && j.words && typeof j.words === "object") ? j.words : {}; });
const menuIndex = () => once("menu", () => readJSON("assets/menu-index.json") || { words: [], path: [] });
/* i18n/en.json is a pack of five shelves -- ui, nodes, characters, places,
   words -- and the hand-written chrome keys live on the ui shelf. This read
   the whole pack and looked the keys up on the outside of it, so every
   lookup missed: /path has been heading its seven sections "bidaya",
   "qisas", "jahiliyyah" since the pack was reshaped, and every chapter page
   has been saying "chapter 55 of 71 - nihaya". Seven names and seven
   descriptions, translated into twenty-one languages, went nowhere. */
const labels = () => once("labels", () => (readJSON("i18n/en.json") || {}).ui || {});
/* nodes-index.js is a script: `const NODES=[...]`; the array literal is sliced out */
export const chapters = () => once("nodes", () => {
  const s = readText("nodes-index.js") || "";
  const m = s.match(/const\s+NODES\s*=\s*(\[[\s\S]*?\]);/);
  if (!m) return [];
  try { return JSON.parse(m[1]); } catch { return []; }
});
export const chapter = n => (n >= 1 && n <= 71 && Number.isInteger(n)) ? once("node:" + n, () => readJSON("node/" + n + ".json")) : null;
export const study = n => (n >= 1 && n <= 114 && Number.isInteger(n)) ? once("study:" + n, () => readJSON("study/" + n + ".json")) : null;
/* the reels' own Qur'an table: surah names and the Uthmani text, as the API
   served them, kept beside the renderer so a page never has to guess a name */
const quranTable = () => once("quran", () => readJSON("tools/reels/quran-uthmani.json") || { surahs: {}, verses: {} });
export const surahRow = n => (quranTable().surahs || {})[String(n)] || null;
const shelfRefs = () => once("shelf", () => (readText("tools/reels/verses.txt") || "").split("\n")
  .map(l => l.split("#")[0].trim()).filter(l => /^\d{1,3}:\d{1,3}(-\d{1,3})?$/.test(l)));
/* the shelf's own English, one file, for every one of its 600 verses:
   tools/reels/verses.json, the master table verses.txt's own header
   comment says the reel captions' meaning is drawn from (Saheeh
   International, keyed "surah:ayah", one entry per verse). api/_package.js
   reads this as its fallback when a verse has no locally written note
   (verse/<s>.json), so a shelf verse's Content Factory draft never falls
   back to Arabic alone while its own reel already carries the meaning. */
const shelfVerses = () => once("shelfVerses", () => readJSON("tools/reels/verses.json") || { edition: "", verses: {} });
export const shelfVerseMeaning = (s, a) => (shelfVerses().verses || {})[s + ":" + a] || null;
export const shelfVerseEdition = () => shelfVerses().edition || "";

/* The people, the places and the Names. prophets-data.js, characters.js and
   places.js are page scripts, object literals rather than JSON
   (window.NOOR_PROPHETS = [...]; const CHARACTERS = {...}), so each is run
   once in an empty sandbox with nothing in it but a window object, and the
   literal is what comes out; a file that will not run costs its family of
   rooms and never an error. allah.html keeps the 99 Names as `const NAMES =
   [...]`, written as JSON, and is read the way tools/reels/library.py reads
   it: the literal between "const NAMES" and the line that closes it. */
const scriptObject = (rel, name) => once("js:" + rel, () => {
  const s = readText(rel);
  if (!s) return null;
  try {
    const ctx = { window: {} };
    vm.runInNewContext(s + "\n;__n2 = (typeof " + name + ' !== "undefined") ? ' + name + " : window." + name + ";", ctx, { timeout: 3000 });
    return ctx.__n2 || null;
  } catch { return null; }
});
export const prophets = () => once("prophets", () => { const w = scriptObject("prophets-data.js", "NOOR_PROPHETS"); return Array.isArray(w) ? w.filter(p => p && p.id && p.en) : []; });
export const prophetById = id => prophets().find(p => p.id === id) || null;
/* the hubs' own order of their sections, which is the order of the rooms */
const CHAR_GROUPS = ["companions", "angels", "jinn", "animals", "endtime"];
const PLACE_GROUPS = ["sanctuaries", "mountains", "cities", "waters", "endtimes"];
const grouped = (rel, name, groups) => once("list:" + rel, () => {
  const o = scriptObject(rel, name);
  return (o && typeof o === "object") ? groups.flatMap(g => (Array.isArray(o[g]) ? o[g] : []).filter(e => e && e.id && e.titleEn).map(e => ({ ...e, group: g }))) : [];
});
export const characters = () => grouped("characters.js", "CHARACTERS", CHAR_GROUPS);
export const places = () => grouped("places.js", "PLACES", PLACE_GROUPS);
export const characterById = id => characters().find(c => c.id === id) || null;
export const placeById = id => places().find(p => p.id === id) || null;
/* a companion's room is /companion/<id>; an angel's, a jinn's, an animal's or
   an end time figure's is /character/<id>: one family, two doors */
export const characterRoom = c => (c.group === "companions" ? "/companion/" : "/character/") + c.id;
export const names = () => once("names", () => {
  const s = readText("allah.html") || "";
  const i = s.indexOf("const NAMES");
  const j = i < 0 ? -1 : s.indexOf("\n];", i);
  if (j < 0) return [];
  try { const rows = JSON.parse(s.slice(s.indexOf("[", i), j + 2)); return Array.isArray(rows) ? rows.filter(r => Array.isArray(r) && r.length >= 3) : []; } catch { return []; }
});
/* the n-th Name (1 to 99) as a record: [ar, translit, meaning, [root, gloss,
   essay, ref, verse_ar, verse_en, fromList, practice]] */
export const nameRow = n => {
  const r = names()[n - 1];
  if (!r) return null;
  const x = Array.isArray(r[3]) ? r[3] : [];
  return { n, ar: r[0], translit: r[1], meaning: r[2], root: x[0] || "", gloss: x[1] || "", essay: x[2] || "", ref: x[3] || "", verseAr: x[4] || "", verseEn: x[5] || "", fromList: !!x[6], practice: x[7] || "" };
};
/* what the Content Graph ties each of these rooms to (assets/entity-graph.json,
   derived from the audit's graph at confidence 0.8 and above): the Lights that
   name it, the chapters, its word, the words that name it, people, places */
const entityGraph = () => once("egraph", () => { const j = readJSON("assets/entity-graph.json"); return (j && typeof j === "object") ? j : {}; });
/* exported for api/_package.js: the content factory's "related rooms" for a
   prophet, a companion, a character, a place or a Name reads the same edges
   this room's own "Read beside it" section does, rather than opening
   entity-graph.json a second time or walking the source files again */
export const edgesOf = key => { const e = entityGraph()[key]; return (e && typeof e === "object") ? e : {}; };

/* the manifest of rendered reels: on disk when the shelf's pull request has
   landed, else fetched from the site; absent, the shelf is the reference list */
let MAN = { at: 0, rows: null, ok: false, written: "" };
export async function manifest() {
  const now = Date.now();
  /* a manifest that was read is good for six hours; a failed fetch is tried
     again after ten minutes rather than remembered all day */
  if (MAN.rows && now - MAN.at < (MAN.ok ? 6 * 3600e3 : 600e3)) return MAN.rows;
  const local = readJSON("reels/index.json");
  if (local && Array.isArray(local.cards)) { MAN = { at: now, rows: local.cards, ok: true, written: local.written || "" }; return MAN.rows; }
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(MANIFEST_URL, { signal: ctrl.signal }); clearTimeout(t);
    if (!r.ok) throw new Error("http " + r.status);
    const j = await r.json();
    MAN = { at: now, rows: Array.isArray(j.cards) ? j.cards : [], ok: true, written: j.written || "" };
  } catch { MAN = { at: now, rows: MAN.rows || [], ok: false, written: MAN.written }; }
  return MAN.rows;
}
export async function verseRows() {
  const rows = (await manifest()).filter(r => r && r.kind === "verse" && parseRef(refOfRow(r)));
  if (rows.length) return rows.map(r => ({ ...r, ref: refOfRow(r) }));
  return shelfRefs().map(ref => ({ id: "verse-" + ref.replace(":", "-"), kind: "verse", ref, shelf: true }));
}
const refOfRow = r => String(r.id || "").replace(/^verse-/, "").replace(/^(\d+)-/, "$1:");

/* ---------------------------------------------------------------------------
   the Qur'an API, remembered here and in the store
--------------------------------------------------------------------------- */
const apiMemo = new Map();
async function remembered(key, fetcher) {
  if (apiMemo.has(key)) return apiMemo.get(key);
  if (kvReady()) {
    try { const hit = (await kv([["GET", key]]))[0]; if (hit) { const v = JSON.parse(hit); apiMemo.set(key, v); return v; } } catch {}
  }
  const v = await fetcher();
  if (v) {
    apiMemo.set(key, v);
    if (kvReady()) kv([["SET", key, JSON.stringify(v)], ["EXPIRE", key, TTL]]).catch(() => {});
  }
  return v;
}
async function getJSON(url) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
  try { const r = await fetch(url, { signal: ctrl.signal }); if (!r.ok) return null; return await r.json(); }
  catch { return null; } finally { clearTimeout(t); }
}
const surahShape = s => s ? { number: s.number, name: s.name, englishName: s.englishName,
  englishNameTranslation: s.englishNameTranslation, numberOfAyahs: s.numberOfAyahs, revelationType: s.revelationType } : null;
export async function ayah(s, a) {
  return remembered("n2:ayah:" + s + ":" + a, async () => {
    const j = await getJSON(API + "/ayah/" + s + ":" + a + "/editions/quran-uthmani,en.sahih");
    const d = j && Array.isArray(j.data) ? j.data : null;
    if (!d || d.length < 2) return null;
    const ar = d.find(x => x.edition && x.edition.identifier === "quran-uthmani") || d[0];
    const en = d.find(x => x.edition && x.edition.identifier === "en.sahih") || d[1];
    if (!ar.text || !en.text) return null;
    return { ar: ar.text, en: en.text, surah: surahShape(ar.surah || en.surah) };
  });
}
/* THE ARABIC NEVER WAITS ON A STRANGER (audit seo-008).
   A verse room fetched both its Arabic and its English from api.alquran.cloud
   while the reader waited, and when that service was slow the page printed
   "the text of this verse is on the Mushaf" and was cached at the edge for a
   whole day as a success. The Uthmani text of all 6,236 verses has always
   been beside this file, in the reels' own table; it is read from there now,
   so the Arabic is on the page whatever any other service is doing. Only the
   English still comes from outside, and a page that is missing it says so to
   the cache (see versePage) instead of pretending to be whole. */
export const localArabic = (s, a) => (quranTable().verses || {})[s + ":" + a] || "";
/* the written notes the library already owns for 1,280 verses: the sense of
   the verse in a few sentences and its words one by one, from verse/<s>.json */
export const verseNotes = (s, a) => { const j = once("vn:" + s, () => readJSON("verse/" + s + ".json")); return (j && j.v && j.v[String(a)]) || null; };
export async function verseText(s, a, askEnglish = true) {
  const ar = localArabic(s, a);
  const t = askEnglish ? await ayah(s, a) : null;
  if (t) return { ar: ar || t.ar, en: t.en, surah: t.surah };
  return ar ? { ar, en: "", surah: null } : null;
}
export async function surahMeta(n) {
  return remembered("n2:surah:" + n, async () => {
    const j = await getJSON(API + "/surah/" + n);
    return surahShape(j && j.data);
  });
}

/* ---------------------------------------------------------------------------
   small tools
--------------------------------------------------------------------------- */
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const attr = esc;
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’'ʻʼ`]/g, "").replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
const paras = (text, cls = "x-p") => String(text || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p class="${cls}">${p}</p>`).join("\n");
/* the Path's own cross links: {{n:2|Adam}} is a chapter, {{c:id|Iblis}} a
   character, {{p:id|Makkah}} a place, {{w:id|the shahada}} a du'a of the
   Words page. A chapter, a companion and a place all carry them; each one
   that has a room of its own is a link to it, and one that has none is its
   label alone. */
const tokenHref = (typ, id) => {
  if (typ === "n") return "/path/" + id;
  if (typ === "c") { const c = characterById(id); return c ? characterRoom(c) : ""; }
  if (typ === "p") return placeById(id) ? "/place/" + id : "";
  if (typ === "w") return "/words?open=" + encodeURIComponent(id);
  return "";
};
const unmark = s => esc(s).replace(/\{\{([a-z]+):([^|{}]+)\|([^{}]*)\}\}/g, (m, typ, id, label) => { const h = tokenHref(typ, id); return h ? `<a href="${attr(h)}">${label}</a>` : label; });
/* the same cross links, unwound to plain text (no anchor, no escaping) for a
   description or a share line, which read as text and never as markup */
const plainMark = s => String(s || "").replace(/\{\{[a-z]+:[^|{}]+\|([^{}]*)\}\}/g, "$1");
/* Audit seo-007: eleven chapters' summary line alone (the sentence a chapter
   opens on) reads under 50 characters, since it was written as a hook for the
   page's own h1, not as a search description. Nothing here is written new:
   the summary is followed by whole sentences of the chapter's own details
   (its cross links unwound to their plain label) until the description reads
   like one, capped where clip() already caps every other room's. */
/* a plain sentence, folded for comparison only: no leading article, no
   punctuation, one space between words, so "The books fly." and "Books
   fly." (node 69) read as the one sentence they are */
const normSent = s => String(s || "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
/* a unit that opens on a lower-case letter (once its own leading quote mark
   or comma is looked past) is not a sentence: it is the back half of one
   the split above cut in two, or, in node 69, an aside repeated mid-run
   ("do you recognize this? do you recognize this?"), and reads as a
   non-sequitur on its own */
const startsSentence = u => { const m = String(u || "").match(/[A-Za-z]/); return !m || m[0] === m[0].toUpperCase(); };
const chapterDesc = N => {
  let s = String(N.summary || "").replace(/\s+/g, " ").trim();
  if (s.length < 50 && N.details) {
    const rest = plainMark(N.details).replace(/\s+/g, " ").trim();
    const raw = rest.match(/[^.!?]+[.!?]+/g) || [rest];
    /* [^.!?]+[.!?]+ splits on every sentence-ending mark, including one that
       falls inside a quotation (node 8, Qur'an 11:44's disembarkation order
       runs three sentences deep before the closing mark), so a quote that
       opens here is folded back together with however many of the following
       fragments it takes to close, never left to end mid-thought. A quote
       that never closes before the details run out stays merged into one
       long, honestly unbalanced unit, which the odd-quote-count check below
       then simply never selects: a stray mark two paragraphs later is never
       mistaken for its close. */
    const units = [];
    for (let i = 0; i < raw.length;) {
      let unit = raw[i].trim(), j = i;
      while ((unit.match(/"/g) || []).length % 2 === 1 && j + 1 < raw.length) { j++; unit += " " + raw[j].trim(); }
      units.push(unit);
      i = j + 1;
    }
    let cur = s, safe = s;
    for (const unit of units) {
      if (!unit || (unit.match(/"/g) || []).length % 2 === 1 || !startsSentence(unit)) continue;
      const ns = normSent(unit), nCur = normSent(cur);
      if (ns && nCur && (nCur.includes(ns) || ns.includes(nCur))) continue;
      const joined = cur ? cur + " " + unit : unit;
      if (joined.length > 158) continue;
      cur = joined;
      safe = cur;
      if (safe.length >= 50) break;
    }
    s = safe;
  }
  return clip(s || N.details, 158);
};
/* The house prints no em dash and no en dash. The 99 Names in allah.html
   carry 179 em dashes, written as the page was written (the content audit's
   content-006 asks for them to go); until the data is corrected the room
   prints what scripts/i18n.py prints for the translation packs, a comma, and
   a colon where the dash introduces a root's gloss ("rahim: the womb"). */
const dedash = (s, colon) => String(s || "").replace(/\s*[\u2014\u2013]\s*/g, colon ? ": " : ", ");
/* a reference as the data writes it (2:31, 4:157-158) opens its verse room
   when it parses as one, else the Mushaf at its first verse */
const refHref = ref => { const r = parseRef(ref); if (r) return "/verse/" + r.id; const m = String(ref || "").match(/^(\d{1,3}):(\d{1,3})/); return m ? "/quran?surah=" + m[1] + "&ayah=" + m[2] : "/quran"; };
const ordinal = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
/* the icons the pages draw, on the 24 grid with the 1.7 stroke the Atlas
   parts use; the chevron at the end of a row is drawn by atlas.css (.x-end) */
const SVG = {
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.5l6.5 6.5-6.5 6.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.8 5.5 8.3 12l6.5 6.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l11-7z"/></svg>'
};
/* THE ATLAS PARTS, as strings (assets/atlas.css draws them). Every page of
   this file is built from the same few: a page head (xhead), a section head
   (xsect), a white grouped list of rows (xlist, xrow), a content card (the
   markup is written where it is used) and the pill buttons (go, shareBtn).
   Before batch C each page was a column of n2- paragraphs; two pages never
   agreed on a heading size. */
const xhead = (kicker, title, back, right, o = {}) => {
  const t = o.tag || "h1";
  return `<div class="x-head${o.wrap ? " x-wrap" : ""}"><a class="x-round" href="${attr(back || "/")}" aria-label="Back">${SVG.back}</a><div class="x-ht">${kicker ? `<span class="x-kicker">${kicker}</span>` : ""}<${t} class="x-title">${title}</${t}></div>${right || ""}</div>`;
};
const xsect = (title, small) => `<div class="x-sect"><div><h2 class="x-h2">${title}</h2>${small ? `<small>${small}</small>` : ""}</div></div>`;
const xrow = (href, o) => `<a class="x-row" href="${attr(href)}">${o.lead != null ? `<span class="x-lead${String(o.lead).length > 3 ? " w" : ""}">${o.lead}</span>` : ""}<span class="x-rt">${o.tag ? `<span class="x-tag">${o.tag}</span>` : ""}<b>${o.b}</b>${o.small ? `<small>${o.small}</small>` : ""}</span>${o.ar ? `<span class="x-arv" lang="ar" translate="no">${esc(o.ar)}</span>` : ""}<span class="x-end" aria-hidden="true"></span></a>`;
const xlist = (rows, cls) => rows.length ? `<ul class="x-list${cls ? " " + cls : ""}">${rows.map(r => `<li>${r}</li>`).join("")}</ul>` : "";
const shareBtn = (text, url) => `<button class="x-btn soft" type="button" data-n2-share="${attr(text)}" data-n2-url="${attr(url)}">Share ${SVG.share}</button>`;
/* the same share as a round glass control, for the head of a reader */
const shareRound = (text, url) => `<button class="x-round" type="button" data-n2-share="${attr(text)}" data-n2-url="${attr(url)}" aria-label="Share">${SVG.share}</button>`;
/* a pill button: teal when it is the thing to press, soft otherwise */
const go = (href, label, primary) => `<a class="x-btn${primary ? "" : " soft"}" href="${attr(href)}">${esc(label)}${primary ? " " + SVG.right : ""}</a>`;
/* a fact, a measure or a step that is not a link: a quiet row of the same list */
const xstat = (label, value) => `<div class="x-row x-static"><span class="x-rt"><small class="x-lab">${label}</small><b>${value}</b></span></div>`;
const xnote = (b, p) => `<div class="x-row x-static"><span class="x-rt"><b>${b}</b>${p ? `<span class="x-body">${p}</span>` : ""}</span></div>`;
const acts = (...btns) => `<div class="x-acts">${btns.filter(Boolean).join("")}</div>`;

/* the key phrase, set in gold: a number with the word after it, else a name
   of two or more capitalised words not opening the line, else the last two
   words. The title itself is never changed, only lit. */
export function keyPhrase(title) {
  const t = String(title || "").trim();
  const wrap = (a, b) => esc(t.slice(0, a)) + '<span class="n2-g">' + esc(t.slice(a, b)) + "</span>" + esc(t.slice(b));
  let m = t.match(/\d[\d,.]*(?:\s+[A-Za-z'’-]+)?/);
  if (m) return wrap(m.index, m.index + m[0].length);
  m = t.match(/(?:^|\s)([A-Z][\w'’-]*(?:\s+(?:ibn|bin|al|of)\s+)?(?:\s+[A-Z][\w'’-]*)+)/);
  if (m && m.index > 0) { const a = m.index + m[0].length - m[1].length; return wrap(a, a + m[1].length); }
  const ws = t.split(/\s+/);
  if (ws.length < 3) return esc(t);
  const a = t.length - ws.slice(-2).join(" ").length;
  return wrap(a, t.length);
}

/* a chapter's title lights what follows its colon, the Path's own habit:
   "Adam from Clay: Ruh Breathed" */
const chapterHook = t => String(t || "").includes(":")
  ? esc(t.split(":")[0]) + ': <span class="n2-g">' + esc(t.split(":").slice(1).join(":").trim()) + "</span>"
  : keyPhrase(t);

/* a citation names a collection and a number ("Bukhari 1834", "Tirmidhi 3925,
   sahih", "Abu Dawud 1522 - Nasa'i (sahih)") and was being read as the
   dictionary's own words: /place/p-makkah quoted "the best of Allah's earth"
   (Tirmidhi 3925, sahih) and grew a "Sahih" word that had nothing to do with
   the room. Stripped before matching: a collection name with its number, a
   bare collection name next to a grading note, a grading word alone in
   parentheses, "Sahih al-Bukhari"/"Sahih Muslim" named outright (always the
   book, never the abstract grade), and a verse reference. */
const CITE_COLLECTIONS = "bukhari|muslim|tirmidhi|abu dawud|nasa['’]?i|ibn majah|ahmad|muwatta|tabarani|sahihayn";
const CITE_GRADES = "sahih|hasan|da['’]?if|gharib|mutawatir|munkar";
const CITATIONS = new RegExp(
  "\\(\\s*(?:al-)?(?:" + CITE_COLLECTIONS + ")\\b[^()]*\\)" +
  "|\\b(?:al-)?(?:" + CITE_COLLECTIONS + ")\\b\\.?\\s*\\d+[a-z]?" +
  "|\\b(?:al-)?(?:" + CITE_COLLECTIONS + ")\\b\\s*\\([^()]*\\)" +
  "|\\bSahih\\s+(?:al-)?(?:Bukhari|Muslim)\\b" +
  "|\\(\\s*(?:graded\\s+)?(?:" + CITE_GRADES + ")(?:\\s*[\\/,]\\s*(?:" + CITE_GRADES + "))*\\s*\\)" +
  "|\\b\\d{1,3}:\\d{1,3}(?:-\\d{1,3})?\\b"
, "gi");
const stripCitations = s => String(s || "").replace(CITATIONS, " ");
const wordTok = s => String(s || "").match(/[A-Za-z0-9؀-ۿ']+/g) || [];
/* ibn/bin/bint/abu/umm are kinship words: nothing else in the library's
   prose is built that way, so they are always a name signal. "al-" is not:
   it is the ordinary Arabic article, and al-Masjid al-Haram is a place, not
   a person, even though "Haram" is also the dictionary's word for
   forbidden. So "al-" only reads as a name when what follows is a given
   name the graph already knows, from the prophets and the characters. */
const NAME_BEFORE = new Set(["ibn", "bin", "bint", "abu", "umm"]);
const NAME_AFTER = new Set(["ibn", "bin", "bint"]);
const TECH_CATS = new Set(["Hadith", "Law and life"]);
/* the prophets and the companions carry real given names (Hasan, Yunus);
   the angels, jinn, animals and end time figures more often carry a
   descriptive epithet with an ordinary noun inside it (Hamalat al-Arsh,
   Bearers of the Throne), so only the first two groups feed this set --
   else "al-Arsh" in that very title would teach the guard that Arsh is a
   given name and cost the room its own best word, the Throne. */
let GIVEN_NAMES = null;
function givenNames() {
  if (!GIVEN_NAMES) {
    GIVEN_NAMES = new Set();
    const skip = new Set(["al", "ibn", "bin", "bint", "abu", "umm", "the", "and", "of"]);
    for (const p of prophets()) for (const t of fold(p.en).split(" ")) if (t.length >= 3 && !skip.has(t)) GIVEN_NAMES.add(t);
    for (const c of characters()) if (c.group === "companions") for (const t of fold(c.titleEn).split(" ")) if (t.length >= 3 && !skip.has(t)) GIVEN_NAMES.add(t);
  }
  return GIVEN_NAMES;
}
/* assets/person-words.json (scripts/graph/derive_person_words.py, run by
   scripts/graph/run.sh from scripts/graph/same-as.json's own curated word:
   pairs; same-as.json itself never deploys, .vercelignore's /scripts/, so
   this small derived file is what the live site actually reads): a
   dictionary word same-as.json already says IS a companion, a place or a
   figure written twice (word:khadijah is companion:c-khadijah). The name
   guard below exists to stop a technical term from being misread as a
   person's name; it must not then strip the very word that names that
   person, or every Light that ever wrote "Khadijah bint Khuwaylid" or
   "Fatimah bint Muhammad" lost her own word the moment her father's name
   followed. */
let PERSON_WORDS = null;
function personWords() {
  if (!PERSON_WORDS) {
    const j = readJSON("assets/person-words.json");
    PERSON_WORDS = new Set(Array.isArray(j && j.words) ? j.words : []);
  }
  return PERSON_WORDS;
}
/* "X of Y", capitalised mid sentence, usually names a person's title (Aziz
   of Egypt) -- unless Y is a collection's own compiler (Sunan of Abu Dawud,
   Muwatta of Malik), which names a book the same way "Sahih al-Bukhari"
   does, so the rule below leaves it alone. */
const BOOK_AUTHOR_WORDS = new Set(fold(CITE_COLLECTIONS.replace(/[|']/g, " ")).split(" ").filter(w => w.length >= 3));
/* true when every sighting of a key in a room's own words reads as someone's
   name rather than the term the dictionary defines: preceded by ibn/bint/
   abu/umm, followed by ibn/bin/bint, preceded by al- when the key itself is
   a given name the graph already knows ("al-Hasan ibn Ali" is a man, not
   the hadith grade "Hasan"; "al-Masjid al-Haram" stays a place, since no
   one in the library is named Haram), or, for a technical word such as a
   hadith grade or a fiqh term, a capitalised title read mid sentence as
   "X of Y" ("Aziz of Egypt" is Yusuf's minister, not the rare hadith the
   dictionary defines; "Sunan of Abu Dawud" is spared, see above). A key
   that also stands free of a name anywhere in the text is kept:
   bukhari-sahih-870 still shows "Sahih" for "his Sahih contains roughly
   7,275 reports", which is the term itself, not a name. */
function everyOccurrenceIsAName(keyWords, rawWords, foldWords, technical) {
  let seen = 0, named = 0;
  for (let i = 0; i + keyWords.length <= foldWords.length; i++) {
    let ok = true;
    for (let j = 0; j < keyWords.length; j++) if (foldWords[i + j] !== keyWords[j]) { ok = false; break; }
    if (!ok) continue;
    seen++;
    const end = i + keyWords.length - 1, before = rawWords[i - 1], after = rawWords[end + 1];
    let isName = (before && NAME_BEFORE.has(fold(before))) || (after && NAME_AFTER.has(fold(after)));
    if (!isName && before && fold(before) === "al" && givenNames().has(keyWords.join(" "))) isName = true;
    if (!isName && technical && i > 0 && /^[A-Z]/.test(rawWords[i]) && after && after.toLowerCase() === "of"
      && rawWords[end + 2] && /^[A-Z]/.test(rawWords[end + 2]) && !BOOK_AUTHOR_WORDS.has(fold(rawWords[end + 2]))) isName = true;
    if (isName) named++;
  }
  return seen > 0 && named === seen;
}
/* the dictionary words a text mentions, by term or id, whole words only.
   `self`, given only by an entity room (besideEntity), is the room's own
   name and the dictionary id the graph's curated same-as already says is
   the same record (assets/entity-graph.json's `word`): the room never
   calls its own name a related word unless the dictionary entry really is
   that entity, the way place:p-makkah's own word "makkah" is. A refuter's
   review found the first cut of this too wide: p-badr's own title is "The
   Wells of Badr", and it lost the dictionary's own word for the battle,
   Badr, along with Mount Uhud losing Uhud, Mina losing Jamarat, the
   Prophet's Mosque losing Rawdah, Iblis losing his other name Shaytan, and
   Hamalat al-Arsh losing the Throne it carries -- six rooms where the
   entity's title names the very thing the word defines, not a look-alike
   sharing its spelling. The guard now fires only when the shared token is
   either a technical word (a hadith grade, a fiqh term: Al-Aziz on the
   Names page is not the rare hadith Aziz) or a given name the prophets or
   companions actually carry (Umm Ayman's own name, Barakah, is not the
   dictionary's word for a blessing, even though nothing else marks it as
   a name in her own account). */
const APOS = /['\u2018\u2019\u02BC\u02BB\u02BF\u02BE`]/;
const aposNorm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/['\u2018\u2019\u02BC\u02BB\u02BF\u02BE`]/g, "'").toLowerCase();
/* true only when the text writes this word with an apostrophe, and never in
   the term's own place: "Mu'tah" against the term "Mut'ah". A text that
   writes the word bare ("Quran", "dua") is not a clash and still matches. */
function aposClash(term, text) {
  const words = aposNorm(term).replace(/[^a-z' ]+/g, " ").trim().split(/\s+/).filter(w => w.includes("'"));
  if (!words.length) return false;
  const toks = aposNorm(text).split(/[^a-z']+/).filter(Boolean);
  for (const w of words) {
    const bare = w.replace(/'/g, "");
    const seen = toks.filter(t => t.replace(/'/g, "") === bare);
    if (!seen.length) continue;
    const withApos = seen.filter(t => t.includes("'"));
    if (withApos.length === seen.length && !withApos.some(t => t.replace(/^'+|'+$/g, "") === w.replace(/^'+|'+$/g, ""))) return true;
  }
  return false;
}
export function relatedWords(text, limit = 6, self) {
  const D = dictionary();
  const cleaned = stripCitations(text);
  const hay = " " + fold(cleaned) + " ";
  const rawWords = wordTok(cleaned), foldWords = rawWords.map(fold);
  const selfTokens = self && self.name ? fold(self.name).split(" ") : [];
  const selfSame = (self && self.same) || "";
  const out = [];
  for (const id of Object.keys(D)) {
    const e = D[id];
    const keys = [fold(e.t), fold(id.replace(/-/g, " "))].filter(k => k.length >= 3);
    const hit = keys.find(k => hay.includes(" " + k + " "));
    if (!hit) continue;
    /* AN APOSTROPHE IS PART OF THE WORD. fold() drops it, so Mu'tah (the
       battle, 8 AH) and Mut'ah (the fiqh term) fold to the same "mutah", and
       the companions who fell at Mu'tah were shown the marriage term beside
       them. A term written with an apostrophe (or a hamza or ayn mark) is
       matched only where the text writes that same letter at the same place. */
    if (APOS.test(e.t) && aposClash(e.t, cleaned)) continue;
    if (!personWords().has(id) && everyOccurrenceIsAName(hit.split(" "), rawWords, foldWords, TECH_CATS.has(e.cat))) continue;
    if (selfTokens.length && id !== selfSame && selfTokens.includes(fold(e.t))
      && (TECH_CATS.has(e.cat) || givenNames().has(fold(e.t)))) continue;
    out.push({ id, ...e });
  }
  /* the longer term is the more particular one: Badr before Qur'an */
  return out.sort((a, b) => fold(b.t).length - fold(a.t).length).slice(0, limit);
}
/* a Light's group is its first tag (early-islam, west-africa), which is a
   subject; `c` is the card's own eyebrow, a person or a place, and grouping
   by it made a shelf of one card per group. The companions' cards open with
   the companion's own name as a tag (bilal, zayd), which would do the same,
   so the group is the first tag that at least one other card shares, then
   the first tag, then the kind. */
let TAGN = null;
const tagCount = t => { if (!TAGN) { TAGN = new Map(); for (const L of lights()) for (const x of L.tags || []) TAGN.set(x, (TAGN.get(x) || 0) + 1); } return TAGN.get(t) || 0; };
export const groupOf = L => { const t = L.tags || []; return t.find(x => tagCount(x) > 1) || t[0] || L.k || "light"; };
export const groupLabel = g => String(g).split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
const yearOf = L => (L.w && Number.isFinite(L.w.y)) ? L.w.y : Infinity;
/* the Lights beside one: a shared tag first (the group's own tag weighs
   most), then the same eyebrow */
export function relatedLights(L, limit = 4) {
  const tags = new Set(L.tags || []);
  return lights().filter(x => x.id !== L.id)
    .map(x => ({ x, s: (x.tags || []).filter(t => tags.has(t)).length * 2 + (groupOf(x) === groupOf(L) ? 2 : 0) + (x.c === L.c ? 1 : 0) }))
    .filter(o => o.s > 0).sort((a, b) => b.s - a.s || yearOf(a.x) - yearOf(b.x)).slice(0, limit).map(o => o.x);
}
export function parseRef(ref) {
  const m = String(ref || "").trim().match(/^(\d{1,3})[:\-.](\d{1,3})(?:-(\d{1,3}))?$/);
  if (!m) return null;
  const s = +m[1], a = +m[2], b = m[3] ? +m[3] : a;
  if (s < 1 || s > 114 || a < 1 || b < a || b - a > 20) return null;
  const row = surahRow(s);
  if (row && b > row.count) return null;
  return { s, a, b, id: s + "-" + a + (b > a ? "-" + b : ""), label: s + ":" + a + (b > a ? "-" + b : "") };
}
const isoDate = d => d.toISOString().slice(0, 10);
const longDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(",", "");
const shortDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
const PERIOD_ORDER = ["bidaya", "qisas", "jahiliyyah", "seerah", "khulafa", "umam", "nihaya"];
const periodName = p => labels()["period." + p] || p;
const periodDesc = p => labels()["period." + p + ".desc"] || "";
/* the words a text names, as one white list: its Arabic at the end of the row */
const wordList = (ws, title) => ws.length ? xsect(title) + xlist(ws.map(w => xrow("/dictionary/" + w.id, { b: esc(w.t), small: esc(w.cat || ""), ar: w.a }))) : "";
/* related Lights, as rows: the title, then its place and date */
const lightList = (ls, title) => ls.length ? xsect(title) + xlist(ls.map(L => xrow("/light/" + L.id, { b: esc(L.t), small: esc(L.d || L.c) }))) : "";
const jsonld = objs => `<script type="application/ld+json">${JSON.stringify(objs).replace(/</g, "\\u003c")}</script>`;
const crumbs = list => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: list.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + url })) });
/* before and after: two white cards side by side (the preview's x-pn) */
const walk = (prev, next) => (prev || next) ? `<div class="x-pn">` +
  (prev ? `<a class="x-card" href="${attr(prev[0])}"><small>${esc(prev[2] || "Before")}</small><b>${esc(prev[1])}</b></a>` : "<span></span>") +
  (next ? `<a class="x-card nx" href="${attr(next[0])}"><small>${esc(next[2] || "After")}</small><b>${esc(next[1])}</b></a>` : "") + "</div>" : "";

/* ---------------------------------------------------------------------------
   the shell
--------------------------------------------------------------------------- */
/* THE DOCK: five doors, the same five assets/noor2.js draws (Home, Ask,
   Qur'an at the centre, Path, Kids), written here with the very same markup,
   icons and classes, so a page that is served whole shows the dock before any
   script runs and noor2.js finds data-dock and only lights the door and slides
   the lens. Before batch C this file wrote its own five (Today, Qur'an, Story,
   Words, More) and noor2.js drew the real ones over them a moment after load:
   the dock jumped on every room. The icon shapes are copied from noor2.js (DK):
   an outline at rest, a solid shape when the door is lit. */
const DK = {
  home: { o: '<path d="M4.25 10.6 12 4.2l7.75 6.4v8.15c0 .97-.78 1.75-1.75 1.75h-3.5v-4.6a2.5 2.5 0 0 0-5 0v4.6H6c-.97 0-1.75-.78-1.75-1.75Z"/>',
    f: '<path d="M11.36 3.42a1 1 0 0 1 1.28 0l7.75 6.4c.23.19.36.47.36.77v8.16A2.75 2.75 0 0 1 18 21.5h-3.5a1 1 0 0 1-1-1v-4.35a1.5 1.5 0 0 0-3 0v4.35a1 1 0 0 1-1 1H6a2.75 2.75 0 0 1-2.75-2.75v-8.16c0-.3.13-.58.36-.77Z"/>' },
  ask: { o: '<path d="M12 4C7.3 4 3.75 7.15 3.75 11c0 2 1 3.8 2.6 5.05L5.6 19.6l3.9-1.85c.8.2 1.63.3 2.5.3 4.7 0 8.25-3.15 8.25-7.05S16.7 4 12 4Z"/><path d="M12 7.6c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8Z" fill="currentColor" stroke-width="1"/>',
    f: '<path d="M12 3.25c-5.05 0-9 3.45-9 7.75 0 2.12.97 4.04 2.55 5.43l-.68 3a.75.75 0 0 0 1.05.85l3.68-1.75c.77.17 1.57.27 2.4.27 5.05 0 9-3.45 9-7.8s-3.95-7.75-9-7.75Z"/><path d="M12 7.6c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8Z" fill="#fff"/>' },
  quran: { o: '<path d="M12 6.9C10.1 5.5 7.3 5 4 5.35v10.9c3.3-.35 6.1.15 8 1.55 1.9-1.4 4.7-1.9 8-1.55V5.35C16.7 5 13.9 5.5 12 6.9Z"/><path d="M12 6.9v10.9"/><path d="M7.5 21.25 12 18l4.5 3.25"/>',
    f: '<path d="M11.25 6.5v10.6c-1.95-1.15-4.55-1.55-7.35-1.3a.9.9 0 0 1-.98-.9V5.4c0-.46.35-.85.8-.9 2.95-.3 5.6.1 7.53 1.99Zm1.5 0c1.93-1.9 4.58-2.3 7.53-2a.9.9 0 0 1 .8.9v9.5c0 .53-.45.95-.98.9-2.8-.25-5.4.15-7.35 1.3Z"/><path d="M7.5 21.25 12 18l4.5 3.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' },
  path: { o: '<circle cx="6" cy="18" r="2.25"/><path d="M8.25 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h5.75"/><path d="M18 3.2l2.3 2.8L18 8.8 15.7 6Z"/>',
    f: '<circle cx="6" cy="18" r="2.6" fill="currentColor"/><path d="M8.6 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h5.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M18 2.6l2.8 3.4L18 9.4 15.2 6Z" fill="currentColor"/>' },
  kids: { o: '<path d="M12 2.9 18.2 9 12 16.6 5.8 9Z"/><path d="M12 16.6c-.9 1.4.9 2.2 0 3.6-.6.9-.2 1.4.4 1.6"/><path d="M12 18.1l-1.5-.8v1.6ZM12 18.1l1.5-.8v1.6ZM12.3 20.5l-1.3-.7v1.4ZM12.3 20.5l1.3-.7v1.4Z"/>',
    f: '<path d="M12.6 2.3 18.9 8.5a.75.75 0 0 1 .05 1L12.6 17.2a.75.75 0 0 1-1.2 0L5.05 9.5a.75.75 0 0 1 .05-1L11.4 2.3a.86.86 0 0 1 1.2 0Z"/><path d="M12 16.6c-.9 1.4.9 2.2 0 3.6-.6.9-.2 1.4.4 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12 18.1l-1.5-.8v1.6ZM12 18.1l1.5-.8v1.6ZM12.3 20.5l-1.3-.7v1.4ZM12.3 20.5l1.3-.7v1.4Z"/>' }
};
const dic = n => '<svg class="dic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="o" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + DK[n].o + '</g><g class="f" fill="currentColor">' + DK[n].f + "</g></svg>";
const DOCK = [["Home", "/", "home"], ["Ask", "/ask", "ask"], ["Qur'an", "/quran", "quran"], ["Path", "/path", "path"], ["Kids", "/kids", "kids"]];
/* which door a page lights, by the rule noor2.js bar() uses: a verse or a
   surah lights Qur'an, a chapter of the Path lights Path (by prefix), the
   others light none (the Lights, the day, the people, the places, the Names) */
const DOCK_ALIAS = { "/verse": "/quran", "/verses": "/quran", "/surah": "/quran" };
const dockHere = pth => {
  let here = String(pth || "").split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  for (const k of Object.keys(DOCK_ALIAS)) if (here === k || here.indexOf(k + "/") === 0) here = DOCK_ALIAS[k];
  const hit = DOCK.find(l => { const p = l[1].replace(/\/+$/, "") || "/"; return p === here || (p !== "/" && here.indexOf(p + "/") === 0); });
  return hit ? hit[1] : "";
};
/* Audit seo-006: the old suffix, " · NOOR Codex of Light" (22 characters),
   pushed 406 room titles past the 60 characters a result cuts at. The audit
   itself found the sentence titles are the best hooks on the site, so the
   fix is the suffix alone, never the sentence in front of it: a title is
   never trimmed anywhere, room or static page, since a cut sentence can
   assert the opposite of what it said whole. */
const TITLE_SUFFIX = " · NOOR";
/* the house's mark in the masthead: the same rosette the Home page draws */
const ROSETTE = '<svg viewBox="0 0 28 28" width="36" height="36" aria-hidden="true"><polygon points="14,1.8 15.97,6.66 20.1,3.43 19.37,8.63 24.57,7.9 21.34,12.03 26.2,14 21.34,15.97 24.57,20.1 19.37,19.37 20.1,24.57 15.97,21.34 14,26.2 12.03,21.34 7.9,24.57 8.63,19.37 3.43,20.1 6.66,15.97 1.8,14 6.66,12.03 3.43,7.9 8.63,8.63 7.9,3.43 12.03,6.66" fill="#d8f1ec" stroke="#006863" stroke-width="1.3" stroke-linejoin="round"/><circle cx="14" cy="14" r="6.3" fill="none" stroke="#006863" stroke-width=".9"/><polygon points="14,9.6 14.8,12.06 17.11,10.89 15.94,13.2 18.4,14 15.94,14.8 17.11,17.11 14.8,15.94 14,18.4 13.2,15.94 10.89,17.11 12.06,14.8 9.6,14 12.06,13.2 10.89,10.89 13.2,12.06" fill="#006863"/></svg>';
export function shell(o) {
  const title = String(o.title || "") + TITLE_SUFFIX;
  const pageUrl = SITE + o.path;
  /* Audit seo-026: a dated /today?date= page renders the same Light as its
     own room, /light/<id>, so it is a near-duplicate of one; o.canonical, set
     only by the dated day page, points a search engine straight at the room
     that owns the content, while og:url below still names the address the
     reader is actually on, for a share to land where it was opened. */
  const canonical = o.canonical || pageUrl;
  /* The masthead is the Home page's: the mark and "Codex of Light" at the
     start. Its right hand (the language pill and the menu) is added by
     noor-fx.js to any masthead that has none, exactly as on Home, so the
     house has one of each. /noor-fx.js is the house layer: the language door,
     the beacon, the service worker, the social row, the quiet guide's
     provider and Friday's card. */
  const lit = dockHere(o.path);
  const dock = DOCK.map(l => `<a href="${l[1]}"${l[1] === lit ? ' class="n2-on" aria-current="page"' : ""}><span class="n2-di">${dic(l[2])}</span><span class="n2-dl">${l[0]}</span></a>`).join("");
  const ld = [crumbs([["NOOR Codex of Light", "/"], ...(o.crumbs || [])]), ...(o.ld || [])];
  /* The two skip links are first in the body, off screen until focused: the
     dock is last in the document, so from a keyboard it came after every link
     on the page. assets/noor2.js draws the same two on every other page. */
  return `<!DOCTYPE html>
<html lang="en" data-n2="${attr(o.mode || "")}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>${esc(title)}</title>
<meta name="description" content="${attr(o.desc)}"/>
<link rel="canonical" href="${attr(canonical)}"/>
${o.noindex ? '<meta name="robots" content="noindex"/>' : ""}<meta name="theme-color" content="#EDF5F5"/>
<meta property="og:type" content="${attr(o.ogType || "article")}"/>
<meta property="og:site_name" content="NOOR Codex of Light"/>
<meta property="og:title" content="${attr(o.title)}"/>
<meta property="og:description" content="${attr(o.desc)}"/>
<meta property="og:url" content="${attr(pageUrl)}"/>
<meta property="og:image" content="${attr(o.image || OG_DEFAULT)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${attr(o.title)}"/>
<meta name="twitter:description" content="${attr(o.desc)}"/>
<meta name="twitter:image" content="${attr(o.image || OG_DEFAULT)}"/>
<link rel="icon" href="/assets/brand/mark-32.png" sizes="32x32"/>
<link rel="apple-touch-icon" href="/assets/brand/mark-180.png"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=Amiri+Quran&family=DM+Sans:wght@400;500;600;700&family=Literata:opsz,wght@7..72,400;7..72,500;7..72,600&display=swap"/>
<link rel="stylesheet" href="/assets/noor2.css?v=${V}"/>
<link rel="stylesheet" href="/assets/atlas.css?v=${AV}"/>
<script src="/assets/noor2.js?v=${V}" defer></script>
<script src="/noor-fx.js?v=${V}" defer></script>
${jsonld(ld)}
</head>
<body class="atlas">
<div class="n2-skips"><a class="n2-skip" href="#n2-content">Skip to the content</a><a class="n2-skip" href="#n2-rooms">Skip to the rooms</a></div>
<header class="n2-top">
  <a class="n2-brand" href="/">${ROSETTE}<span class="n2-bt"><b>NOOR</b><span class="n2-en">Codex of Light</span></span></a>
</header>
<main class="n2-main x-main" id="n2-content" tabindex="-1">
${o.body}
</main>
<footer class="n2-foot">NOOR Codex of Light · free, no ads, no account · <a href="/">the library</a> · <a href="/legal">legal</a></footer>
<nav class="n2-bar" id="n2-rooms" aria-label="Rooms" tabindex="-1" data-dock="5"><i class="n2-pill-bg" aria-hidden="true"></i>${dock}</nav>
${o.tail || ""}
</body>
</html>`;
}
/* the library's six main rooms, as one white list (the 404 and the day's page
   close on it) */
const ROOMS = () => xlist([
  xrow("/quran", { b: "The Mushaf", small: "114 surahs, recited" }),
  xrow("/path", { b: "The Path", small: (chapters().length || 71) + " chapters, in order" }),
  xrow("/dictionary", { b: "The Words", small: (Object.keys(dictionary()).length || 523) + " explained" }),
  xrow("/allah", { b: "The Names", small: "the ninety-nine" }),
  xrow("/light", { b: "The Lights", small: (lights().length || 350) + " true things" }),
  xrow("/kids", { b: "Little Codex", small: "for children" })
]);

function notFound(what) {
  return { status: 404, html: shell({
    title: "Not found", path: "/404", desc: "There is no room at this address.", noindex: true, ogType: "website", mode: "",
    body: `<div class="x-col">${xhead("404 · " + esc(what || "no such room"), "There is no room at this address", "/", "", { wrap: 1 })}
<p class="x-body">The address may have changed, or the page it named was never made. The library's rooms are below, and under the thumb.</p>
${ROOMS()}</div>` }) };
}

/* ---------------------------------------------------------------------------
   one Light
--------------------------------------------------------------------------- */
async function lightPage(id, host) {
  const L = lightById(String(id || ""));
  if (!L) return notFound("Light");
  const url = "/light/" + L.id;
  /* the day's light lights Today in the bar, and then the page turns over
     at midnight UTC with the day; any other Light lights no door */
  const today = isoDate(new Date());
  const card = await dayLight(host, today, today);
  const isToday = !!(card && card.id === L.id);
  const words = relatedWords(L.t + " " + L.s);
  const more = relatedLights(L);
  /* The first screen of every room arrives already there (n2-in), the way
     the home and the shelves ship theirs: noor2.css holds a screen's children
     at opacity 0 until noor2.js marks it arrived, and on these rooms that
     was 1.3 s of blank night before the first words on a desktop served from
     the same box that paints the home at 144 ms. The screens below still
     arrive as the reader reaches them. */
  /* a Light is one card: its kicker, its title, its story, its date and its
     source; what sits beside it follows under one quiet kicker */
  const body = `<div class="x-col">
${xhead(esc(L.c || "Light") + " · a Light", esc(L.t), "/light", "", { wrap: 1 })}
<article class="x-card"><div class="x-cb x-prose">
${paras(esc(L.s))}
${L.d ? `<p class="x-small">${esc(L.d)}</p>` : ""}
${L.src ? `<p class="x-small">Source · ${esc(L.src)}</p>` : ""}
${acts(go("#beside", "Read beside it", true), shareBtn(L.t + " · NOOR Codex of Light", SITE + url))}
</div></article>
<div class="x-beside" id="beside"><span class="x-kicker">Read beside it</span>
${wordList(words, "The words")}
${lightList(more, "More Lights")}
${acts(go("/light", "All " + lights().length + " Lights"), go("/today", "Today's light"))}
</div></div>`;
  const html = shell({
    title: L.t, path: url, desc: clip(L.s, 158), crumbs: [["The Lights", "/light"], [L.t, url]],
    ld: [{ "@context": "https://schema.org", "@type": "Article", headline: L.t, description: clip(L.s, 200), articleSection: L.c || "",
      url: SITE + url, mainEntityOfPage: SITE + url, image: OG_DEFAULT, inLanguage: "en",
      author: { "@type": "Organization", name: "NOOR Codex of Light", url: SITE },
      publisher: { "@type": "Organization", name: "NOOR Codex of Light", url: SITE, logo: { "@type": "ImageObject", url: SITE + "/assets/brand/mark-512.png" } },
      keywords: (L.tags || []).join(", ") }],
    body });
  return { status: 200, html, cache: isToday ? untilMidnight() : undefined };
}
function lightsIndex() {
  const groups = new Map();
  for (const L of lights()) { const k = groupOf(L); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(L); }
  for (const list of groups.values()) list.sort((a, b) => yearOf(a) - yearOf(b));
  const keys = [...groups.keys()].sort((a, b) => groups.get(b).length - groups.get(a).length || a.localeCompare(b));
  const body = `<div class="x-wide">
${xhead("The Lights · " + lights().length + " true things", "Things that happened, one at a time", "/", "", { wrap: 1 })}
<div class="x-col"><p class="x-body">${lights().length} Lights of history and science, each with its date, and its source where the card names one, in ${keys.length} subjects, the largest first.</p>
${acts(go("/today", "Today's light", true))}</div>
<div class="x-groups">` + keys.map(k => `<section class="x-group" id="${attr(fold(k).replace(/\s+/g, "-"))}">
${xsect(esc(groupLabel(k)), groups.get(k).length + (groups.get(k).length === 1 ? " Light" : " Lights"))}
${xlist(groups.get(k).map(L => xrow("/light/" + L.id, { b: esc(L.t), small: esc(L.d || "") })))}
</section>`).join("\n") + `</div></div>`;
  return { status: 200, html: shell({ title: "The Lights", path: "/light", desc: lights().length + " Lights of history and science, each with its date, and its source where the card names one.",
    ogType: "website", crumbs: [["The Lights", "/light"]],
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "The Lights", url: SITE + "/light", numberOfItems: lights().length }], body }) };
}

/* ---------------------------------------------------------------------------
   one chapter of the Path
--------------------------------------------------------------------------- */
/* The Path's pictures are the manuscript plates the room already uses as
   its backgrounds. All fifty-nine were looked at before this page shipped:
   landscapes, plates, silhouettes without a face. One shows a prophet's face
   in profile and is held back here, by the house rule, whatever the room
   does with it. */
const HELD_BACK = new Set(["assets/manuscripts/adam.jpg"]);
/* Nineteen chapters of Al-Nihaya were written with three fields no page has
   ever drawn: where the chapter falls in the order of the Hour, the events
   it contains in the order they come, and -- on the three that describe a
   trial a person can actually be caught in -- what shields you from it.
   A hundred and eighteen sourced events, sitting in node/53..71.json since
   they were written, read by nothing.

   They are drawn here because this is the chapter's own room. The order of
   the Hour is the one place on the site where sequence is the content: a
   reader who wants to know whether the Sun rising in the west comes before
   or after the Dajjal is asking exactly what these fields answer, and the
   answer was already written. */
/* where a chapter of Al-Nihaya falls in the order of the Hour: two facts and
   a note, as rows of one white list */
const seqBand = q => (q && (q.phase || q.position || q.note)) ? xsect("Where it falls") +
  xlist([q.phase ? xstat("Phase", esc(q.phase)) : "", q.position ? xstat("Position", esc(q.position)) : ""].filter(Boolean)) +
  (q.note ? `<p class="x-body x-gap">${esc(q.note)}</p>` : "") : "";
/* The label is the event; the line under it is where it is written. Nothing
   is invented here: every detail line in the data already carries its own
   source, so the spine is the data and not a gloss on it. The spine itself
   (n2-tl) is the shell's, drawn in teal and mint, inside one white card. */
const timeline = rows => (rows && rows.length) ? xsect("The order of events") + `<div class="x-card"><div class="x-cb"><ol class="n2-tl">${rows.map(r =>
  `<li><b>${esc(r.label || "")}</b>${r.detail ? `<small>${esc(r.detail)}</small>` : ""}</li>`).join("")}</ol></div></div>` : "";
const shield = rows => (rows && rows.length) ? xsect("The shield") + xlist(rows.map(r => xnote(esc(r), ""))) : "";
/* the people a chapter's own text links ({{c:id|name}}): once each, in the
   order they appear, as rows that open their rooms */
const peopleIn = text => {
  const seen = new Set(), out = [];
  for (const m of String(text || "").matchAll(/\{\{c:([^|{}]+)\|/g)) {
    if (seen.has(m[1])) continue; seen.add(m[1]);
    const c = characterById(m[1]);
    if (c) out.push(c);
  }
  return out;
};
function chapterPage(nRaw) {
  const n = Number(nRaw);
  const N = chapter(n);
  if (!N) return notFound("chapter");
  const list = chapters();
  const prev = list.find(c => c.id === n - 1), next = list.find(c => c.id === n + 1);
  const url = "/path/" + n;
  const img = (N.image && /^assets\/[\w./-]+\.(jpg|jpeg|png|webp)$/.test(N.image) && !HELD_BACK.has(N.image) && fs.existsSync(fileOf(N.image))) ? "/" + N.image : "";
  const words = relatedWords(N.titleEn + " " + N.summary + " " + (N.lessons || []).join(" "));
  const conns = (N.connections || []).map(i => list.find(c => c.id === i)).filter(Boolean);
  const people = peopleIn(N.details);
  /* the card's picture is the painted image of the chapter's period (one of
     seven, assets/atlas/period-1..7.webp); the manuscript plate stays the
     share image */
  const pi = PERIOD_ORDER.indexOf(N.period) + 1;
  const mins = Math.max(1, Math.round(plainMark(N.details || "").split(/\s+/).filter(Boolean).length / 220));
  const body = `<div class="x-col">
${xhead("Chapter " + n + " of " + list.length, esc(periodName(N.period)), "/path", shareRound(N.titleEn + " · The Path of Creation, chapter " + n + " · NOOR", SITE + url), { tag: "p" })}
<header class="x-card x-rh">${pi ? `<img class="x-media" src="/assets/atlas/period-${pi}.webp" alt="" width="640" height="640" decoding="async"/>` : ""}<div class="x-cb">
<span class="x-kicker">${pi ? "Period " + pi + " · " : ""}${esc(periodName(N.period))}</span>
${N.titleAr ? `<p class="x-ar-title" lang="ar" translate="no">${esc(N.titleAr)}</p>` : ""}
<h1 class="x-title">${esc(N.titleEn)}</h1>
<p class="x-body">${esc(N.summary || "")}</p>
<small class="x-small">About ${mins} min read</small>
</div></header>
${seqBand(N.sequence)}
<article class="x-read" id="story" lang="en"${guideKeys().has("n:" + n) ? ` data-guide="n:${n}"` : ""}>
${paras(unmark(N.details || ""))}
</article>
<div class="x-after">
${(N.quran || []).length ? xsect("Qur’anic evidence") + xlist(N.quran.map(q => {
  const r = parseRef(q.ref);
  const inner = `<span class="x-kicker">Qur'an ${esc(q.ref)}</span>${q.ar ? `<span class="x-vr" lang="ar" translate="no">${esc(q.ar)}</span>` : ""}<span class="x-ven">${esc(q.en || "")}</span>`;
  return r ? `<a class="x-verse" href="/verse/${r.id}">${inner}</a>` : `<div class="x-verse">${inner}</div>`;
})) : ""}
${(N.hadith || []).length ? xsect("The narrations") + xlist(N.hadith.map(h =>
  `<div class="x-verse"><span class="x-ven x-ink">${esc(h.text)}</span>${h.source ? `<span class="x-src">${esc(h.source)}</span>` : ""}</div>`)) : ""}
${timeline(N.timeline)}${shield(N.protection)}
${(N.lessons || []).length ? xsect("What it teaches") + xlist(N.lessons.map(l => xnote(esc(l), ""))) : ""}
${(N.facts || []).length ? xsect("The facts") + xlist(N.facts.map(f => xstat(esc(f.label), esc(f.value)))) : ""}
${people.length ? xsect("People in this chapter") + xlist(people.map(c => xrow(characterRoom(c), { b: esc(c.titleEn), small: esc(c.role || ""), ar: c.titleAr }))) : ""}
${wordList(words, "The words")}
${conns.length ? xsect("Connected chapters") + xlist(conns.map(c => xrow("/path/" + c.id, { lead: c.id, b: esc(c.titleEn), ar: c.titleAr }))) : ""}
${walk(prev && ["/path/" + prev.id, prev.titleEn, "Previous"], next && ["/path/" + next.id, next.titleEn, "Next"])}
</div></div>`;
  return { status: 200, html: shell({
    title: N.titleEn + " · The Path, chapter " + n, path: url, desc: chapterDesc(N),
    crumbs: [["The Path of Creation", "/path"], [N.titleEn, url]],
    image: img ? SITE + img : "",
    ld: [{ "@context": "https://schema.org", "@type": "Article", headline: N.titleEn, alternativeHeadline: N.titleAr || undefined, description: clip(N.summary, 200),
      url: SITE + url, mainEntityOfPage: SITE + url, image: img ? SITE + img : OG_DEFAULT, inLanguage: "en", position: n,
      isPartOf: { "@type": "CreativeWorkSeries", name: "The Path of Creation", url: SITE + "/path" },
      author: { "@type": "Organization", name: "NOOR Codex of Light", url: SITE },
      publisher: { "@type": "Organization", name: "NOOR Codex of Light", url: SITE, logo: { "@type": "ImageObject", url: SITE + "/assets/brand/mark-512.png" } } }],
    body }) };
}
/* The quiet guide. noor-guide.js has answered from the sources on the thirty
   chapters that carry a curated topic -- the Dajjal, the grave, the trials,
   Harut and Marut -- since it was written, and its two scripts came off the
   site the day the home was rebuilt. This is the chapter's own room, the
   fullest telling of it and what search sends a reader to, so it is the first
   place the pill belongs.

   The room says nothing but which topic its story wants; noor-fx.js, which is
   on every page already, fetches the 61KB of answers and hangs the pill. One
   mechanism for the arrival and the rooms both, and the room ships no script
   of its own. The keys are read here so a chapter with no topic asks for
   nothing at all -- which is why noor-guide-data.js is in this function's
   includeFiles, and why losing it costs a missing pill and never an error. */
let GUIDE_KEYS = null;
function guideKeys() {
  if (GUIDE_KEYS) return GUIDE_KEYS;
  GUIDE_KEYS = new Set();
  try {
    const src = fs.readFileSync(fileOf("noor-guide-data.js"), "utf8");
    for (const m of src.matchAll(/"(n:\d+|c:[a-z0-9-]+)"\s*:/g)) GUIDE_KEYS.add(m[1]);
  } catch { /* no data file, no pill: attach() would be a no-op anyway */ }
  return GUIDE_KEYS;
}
/* the Path: its panorama and its one line, the seven periods as a rail of
   cards, then every chapter, a period at a time (a native disclosure, so it
   opens with no script and a rail card's #link opens its own period) */
function pathIndex() {
  const list = chapters();
  const periods = PERIOD_ORDER.filter(p => list.some(c => c.period === p));
  const cnt = p => list.filter(c => c.period === p).length;
  const body = `<div class="x-wide">
${xhead(list.length + " chapters · " + periods.length + " periods", "Path of Creation", "/")}
<div class="x-col x-lead-card"><div class="x-card"><img class="x-media" src="/assets/atlas/path-panorama.webp" alt="" width="1536" height="1024" decoding="async"/><div class="x-cb">
<p class="x-body">From Kun Fayakun to the Hour, in ${list.length} chapters, each with its verses, its narrations and its facts.</p>
<a class="x-btn" href="/path/1">Start at chapter 1 ${SVG.right}</a>
</div></div></div>
${xsect("The seven periods", "Each period is a book")}
<div class="x-rail">${periods.map(p => `<a class="x-card" href="#bk-${p}"><img class="x-media x-sq" src="/assets/atlas/period-${PERIOD_ORDER.indexOf(p) + 1}.webp" alt="" width="640" height="640" decoding="async" loading="lazy"/><span class="x-cb"><span class="x-kicker">Period ${PERIOD_ORDER.indexOf(p) + 1}</span><b class="x-h3">${esc(periodName(p))}</b><small class="x-small">${cnt(p)} chapters</small></span></a>`).join("")}</div>
<div class="x-col">
${xsect("All chapters", "Open a period to see its chapters")}
<ul class="x-list">${periods.map(p => `<li><details class="x-book" id="bk-${p}"><summary class="x-row"><img class="x-lead" src="/assets/atlas/period-${PERIOD_ORDER.indexOf(p) + 1}.webp" alt="" width="44" height="44" decoding="async" loading="lazy"/><span class="x-rt"><b>${esc(periodName(p))}</b><small>Period ${PERIOD_ORDER.indexOf(p) + 1} · ${cnt(p)} chapters</small></span><span class="x-end" aria-hidden="true"></span></summary>
<div class="bk-c">${periodDesc(p) ? `<p class="x-small x-pdesc">${esc(periodDesc(p))}</p>` : ""}${list.filter(c => c.period === p).map(c => xrow("/path/" + c.id, { lead: c.id, b: esc(c.titleEn), small: c.metric ? esc(c.metric) : "", ar: c.titleAr })).join("")}</div></details></li>`).join("")}</ul>
</div></div>`;
  const tail = `<script>(function(){function o(){var h=location.hash.slice(1),d=h&&document.getElementById(h);if(d&&d.tagName==="DETAILS"){d.open=true;d.scrollIntoView({block:"start"});}}addEventListener("hashchange",o);o();})();</script>`;
  return { status: 200, html: shell({ title: "The Path of Creation", path: "/path", desc: "The story of Islam told in order, from Kun Fayakun to the Hour, in " + list.length + " chapters.",
    ogType: "website", crumbs: [["The Path of Creation", "/path"]], tail,
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "The Path of Creation", url: SITE + "/path", numberOfItems: list.length }], body }) };
}

/* ---------------------------------------------------------------------------
   one verse, with its reel
--------------------------------------------------------------------------- */
async function versePage(refRaw) {
  const ref = parseRef(refRaw);
  if (!ref) return notFound("verse");
  const url = "/verse/" + ref.id;
  const rows = await manifest();
  const row = rows.find(r => r && r.kind === "verse" && refOfRow(r) === ref.s + ":" + ref.a + (ref.b > ref.a ? "-" + ref.b : "")) || null;
  const isUrl = v => typeof v === "string" && /^https:\/\//.test(v);
  const video = row ? (isUrl(row.video) ? row.video : "/reels/" + row.id + ".mp4") : "";
  const cover = row ? (isUrl(row.cover) ? row.cover : (row.cover ? "/reels/" + row.id + "-cover.jpg" : "")) : "";
  const texts = [];
  /* once the English fails for one verse of a range, it is not asked for the
     rest: the service is down or slow, and waiting on it once per verse
     turned a 21 verse range into two minutes of nothing for the reader */
  let askEnglish = true;
  for (let a = ref.a; a <= ref.b; a++) {
    const t = await verseText(ref.s, a, askEnglish);
    if (!t) { texts.length = 0; break; }
    if (!t.en) askEnglish = false;
    texts.push(t);
  }
  /* the English came back for every verse, or the page is not whole */
  const whole = texts.length > 0 && texts.every(t => t.en);
  /* the surah's name always comes from the reels' own uthmani table, never
     the live API's englishName: the API and the table spell 63 of the 109
     surahs with shelf verses differently, and a room, a caption and a
     sitemap must all print the same one (content-009) */
  const name = (surahRow(ref.s) || {}).translit || "";
  const mushaf = "/quran?surah=" + ref.s + "&ayah=" + ref.a;
  const english = whole ? texts.map(t => t.en).join(" ") : "";
  const reciter = row && row.reciter ? String(row.reciter) : "";
  const shareText = "Qur'an " + ref.label + (english ? ": " + clip(english, 200) : "") + " · NOOR Codex of Light";
  /* the reel is one card under the text: a reader who arrived from the reel
     wants the words first, and a phone cannot hold both */
  const reel = row ? `<section id="reel">
${xsect("The reel", reciter ? "recited by " + esc(reciter) : "")}
<div class="n2-reel" id="reelbox">
<video playsinline preload="none"${cover ? ` poster="${attr(cover)}"` : ""} src="${attr(video)}" aria-label="The reel for Qur'an ${attr(ref.label)}"></video>
<button class="n2-play" type="button" aria-label="Play the reel"><span>${SVG.play}</span></button>
</div>
<p class="x-small">The recitation alone, nothing under it</p>
</section>` : "";
  const textBlock = texts.length
    ? `<p class="x-quran" lang="ar" translate="no">${texts.map(t => esc(t.ar)).join(" ")}</p>
${whole ? `<p class="x-meaning">${texts.map(t => `<span class="n2-s">${esc(t.en)}</span>`).join("")}</p>
<p class="x-small">Saheeh International</p>` : `<p class="x-p">Its meaning in English is a moment away on the <a href="${attr(mushaf)}">Mushaf</a>.</p>`}`
    : `<span class="x-kicker">Qur'an ${esc(ref.label)}${name ? " · " + esc(name) : ""}</span>
<p class="x-p">The text of this verse, in the Uthmani script with its meaning, is on the Mushaf.</p>
${reciter ? `<p class="x-small">Recited by ${esc(reciter)}</p>` : ""}`;
  /* WHAT IT SAYS, BEFORE ANYTHING ELSE ASKS. Where the library has already
     written a verse's sense and its words one by one (1,280 verses), the room
     now shows them under the text: the plain answer to "what does this verse
     mean", in the house's own checked words, with nothing generated. For a
     range, the first verse carries the sense. */
  const vn = verseNotes(ref.s, ref.a);
  const gloss = vn && Array.isArray(vn.words) && vn.words.length && ref.a === ref.b
    ? `<span class="x-kicker x-gap">Word by word</span><p class="x-p x-gloss">${vn.words.map(w => `<span lang="ar" translate="no">${esc(w.a)}</span> <small>${esc(w.t || "")}</small> ${esc(w.g || "")}`).join(" · ")}</p>` : "";
  const sense = vn && vn.sense ? `<section id="sense"><div class="x-card"><div class="x-cb x-prose">
<span class="x-kicker">What it says${ref.b > ref.a ? ` · verse ${ref.a}` : ""}</span>
<p class="x-p">${esc(vn.sense)}</p>
${gloss}
</div></div></section>` : "";
  const words = relatedWords((row && row.caption ? row.caption : "") + " " + english + " " + (vn && vn.sense ? vn.sense : ""));
  const others = (await verseRows()).filter(r => r.ref && r.ref.split(":")[0] === String(ref.s) && r.id !== "verse-" + ref.id).slice(0, 8);
  const body = `<div class="x-col">
${xhead(name ? esc(name) : "The Qur'an", "Qur'an " + esc(ref.label), "/verses")}
<article class="x-card"><div class="x-cb x-prose">
${textBlock}
${acts(row ? go("#reel", "The reel", true) : "", go(mushaf, "The Mushaf", !row), shareBtn(shareText, SITE + url))}
</div></article>
${sense}
${reel}
<div class="x-beside" id="beside"><span class="x-kicker">Read beside it</span>
${wordList(words, "The words")}
${others.length ? xsect("More of " + esc(name || "the surah") + " on the shelf") + xlist(others.map(r => xrow("/verse/" + r.ref.replace(":", "-"), { lead: esc(r.ref), b: esc(r.hook && r.hook !== r.ref ? r.hook : "Qur'an " + r.ref) }))) : ""}
${acts(go("/surah/" + ref.s, "Surah " + (name || ref.s)), go(mushaf, "The Mushaf"), go("/verses", "Every verse on the shelf"))}
</div></div>`;
  const tail = row ? `<script>(function(){var r=document.getElementById("reelbox"),v=r&&r.querySelector("video"),b=r&&r.querySelector(".n2-play");if(!v||!b)return;
b.addEventListener("click",function(){v.setAttribute("controls","");v.play().then(function(){r.classList.add("n2-playing")}).catch(function(){})});
v.addEventListener("pause",function(){r.classList.remove("n2-playing")});v.addEventListener("play",function(){r.classList.add("n2-playing")});})();</script>` : "";
  return { status: 200, html: shell({
    title: "Qur'an " + ref.label + (name ? ", " + name : ""), path: url,
    desc: english ? clip(english, 158) : (vn && vn.sense ? clip(vn.sense, 158) : "Qur'an " + ref.label + (name ? ", Surah " + name : "") + ": the Arabic, its meaning and its recitation."),
    crumbs: [["The verses", "/verses"], ["Qur'an " + ref.label, url]],
    image: cover && isUrl(cover) ? cover : (cover ? SITE + cover : ""),
    ld: [{ "@context": "https://schema.org", "@type": "CreativeWork", name: "Qur'an " + ref.label + (name ? " · " + name : ""), url: SITE + url,
      description: english ? clip(english, 200) : undefined, inLanguage: ["ar", "en"],
      isPartOf: { "@type": "Book", name: name ? "Surah " + name : "The Qur'an", url: SITE + "/surah/" + ref.s },
      ...(row ? { video: { "@type": "VideoObject", name: "Qur'an " + ref.label, description: english ? clip(english, 200) : "A verse of the Qur'an, recited.",
        contentUrl: isUrl(video) ? video : SITE + video, thumbnailUrl: cover ? (isUrl(cover) ? cover : SITE + cover) : OG_DEFAULT, uploadDate: MAN.written || undefined } } : {}) }],
    body, tail }), cache: whole ? undefined : "public, s-maxage=600, stale-while-revalidate=3600" };
}
async function versesIndex() {
  const rows = await verseRows();
  const groups = new Map();
  for (const r of rows) { const s = +r.ref.split(":")[0]; if (!groups.has(s)) groups.set(s, []); groups.get(s).push(r); }
  const keys = [...groups.keys()].sort((a, b) => a - b);
  const fromShelf = rows.length && rows[0].shelf;
  const body = `<div class="x-wide">
${xhead("One verse · " + rows.length + " on the shelf", "One verse, one thought", "/quran", "", { wrap: 1 })}
<div class="x-col"><p class="x-body">${rows.length} verses${fromShelf ? " chosen for the shelf" : ", each with its reel, its recitation and its meaning"}, grouped by surah.</p>
${acts(go("/quran", "The whole Mushaf", true))}</div>
<div class="x-groups">` + keys.map(s => { const sr = surahRow(s); return `<section class="x-group" id="s${s}">
${xsect(`<a class="x-sa" href="/surah/${s}">${sr ? esc(sr.translit) : "Surah " + s}</a>`, "Surah " + s)}
${xlist(groups.get(s).map(r => xrow("/verse/" + r.ref.replace(":", "-"), { lead: esc(r.ref), b: esc(r.hook && r.hook !== r.ref ? r.hook : "Qur'an " + r.ref) })))}
</section>`; }).join("\n") + `</div></div>`;
  return { status: 200, html: shell({ title: "The verses", path: "/verses", desc: rows.length + " verses of the Qur'an on the shelf, each with its recitation and its meaning, grouped by surah.",
    ogType: "website", crumbs: [["The verses", "/verses"]],
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "The verses", url: SITE + "/verses", numberOfItems: rows.length }], body }) };
}

/* ---------------------------------------------------------------------------
   one surah
--------------------------------------------------------------------------- */
/* study/1..114.json were each written with four fields the surah page has
   never drawn: movements (the surah cut into its passages, 511 of them,
   each with its verse range), passages (432 verses worth knowing, each with
   why), virtue (what is said about reciting it, with its source AND a
   grading of that source), and connections (229 links between surahs, each
   with the reason they travel together). Two hundred and eighty-three
   kilobytes of written, sourced study, on every one of the hundred and
   fourteen surah pages, read by nothing.

   The grading is the reason virtue is drawn at all. Fifty-six surahs are
   marked "none" and say so plainly -- no authentic report establishes a
   merit for reciting this one -- and twenty-two are marked "debated" and
   name the dispute. A library that prints the famous virtue of every surah
   without saying which are established is doing the reader harm; this data
   was written not to. The badge is the house's own, the one the parchment
   rooms have worn since the first cut, in the shell's dialect. */
const EV = { sunnah: ["n2-ev-sunnah", "Sunnah-confirmed", "established by authentic hadith"],
             debated: ["n2-ev-debated", "Scholars differ", "the gradings are not settled"],
             none: ["n2-ev-none", "No virtue report", "no authentic report establishes a merit for reciting it"] };
const evBadge = level => { const e = EV[level]; return e ? `<span class="n2-ev ${e[0]}" role="img" aria-label="${attr(e[1] + ": " + e[2])}">${esc(e[1])}</span>` : ""; };
/* A movement is a range of the surah, so it opens the Mushaf at its first
   verse rather than telling the reader to go and find it. */
const movements = (rows, n) => (rows && rows.length) ? xsect("How it moves") + xlist(rows.map(m => {
  const start = String(m.range || "").match(/\d+/);
  const href = start ? "/quran?surah=" + n + "&ayah=" + start[0] : "/quran?surah=" + n;
  return xrow(href, { lead: esc(m.range || ""), b: esc(m.h || ""), small: m.note ? esc(m.note) : "" });
})) : "";
const passages = (rows, n) => (rows && rows.length) ? xsect("Verses worth knowing") + xlist(rows.map(v => {
  const r = parseRef(v.ref);
  const href = r ? "/verse/" + r.id : "/quran?surah=" + n;
  return xrow(href, { lead: esc(v.ref || ""), b: esc(v.why || "") });
}), "x-notes") : "";
/* On the fifty-six surahs with no established virtue, src is the sentence
   "no authentic virtue report" -- which is what the badge already says. A
   source line is printed only when it cites something: a book and a number. */
const cites = src => /\d/.test(String(src || ""));
const virtue = v => (v && v.text) ? xsect("On reciting it") + `<div class="x-card"><div class="x-cb x-prose">
<p class="x-p">${esc(v.text)}</p>
<p class="x-small">${evBadge(v.level)}${cites(v.src) ? esc(v.src) : ""}</p></div></div>` : "";
async function surahPage(nRaw) {
  const n = Number(nRaw);
  if (!(Number.isInteger(n) && n >= 1 && n <= 114)) return notFound("surah");
  const url = "/surah/" + n;
  const api = await surahMeta(n);
  const row = surahRow(n);
  /* the name is always the reels' own uthmani table, never the live API's
     englishName (content-009); the API still supplies the meaning, the
     ayah count and the place of revelation, none of which the table has */
  const name = (row && row.translit) || ("Surah " + n);
  const ar = (api && api.name) || (row && row.name) || "";
  const meaning = api && api.englishNameTranslation || "";
  const count = (api && api.numberOfAyahs) || (row && row.count) || 0;
  const place = (api && api.revelationType) || (row && row.type) || "";
  const placeName = /mecc|makk/i.test(place) ? "Makkah" : (/medin|madin/i.test(place) ? "Madinah" : place);
  const S = study(n) || {};
  const verses = (await verseRows()).filter(r => +r.ref.split(":")[0] === n);
  const prevRow = n > 1 ? surahRow(n - 1) : null, nextRow = n < 114 ? surahRow(n + 1) : null;
  const card = s => `<div class="x-card"><div class="x-cb x-prose">${s}</div></div>`;
  const body = `<div class="x-col">
${xhead("Surah " + n + " of 114" + (placeName ? " · " + esc(placeName) : ""), esc(name), "/quran")}
<article class="x-card"><div class="x-cb">
${ar ? `<p class="x-ar-title" lang="ar" translate="no">${esc(ar)}</p>` : ""}
${meaning ? `<p class="x-h3">${esc(meaning)}</p>` : ""}
<p class="x-body">${count ? count + " verses" : ""}${count && placeName ? " · " : ""}${placeName ? "revealed in " + esc(placeName) : ""}</p>
${acts(go("/quran?surah=" + n, "Read and listen", true), shareBtn("Surah " + name + (meaning ? " (" + meaning + ")" : "") + " · NOOR Codex of Light", SITE + url))}
</div></article>
${(S.context || []).length ? xsect("The context") + card(S.context.map(p => `<p class="x-p">${esc(p)}</p>`).join("")) : ""}
${S.name_story ? xsect("The name") + card(paras(esc(S.name_story))) : ""}
${movements(S.movements, n)}
${(S.themes || []).length ? xsect("The themes") + xlist(S.themes.map(t => xnote(esc(t.t), esc(t.d)))) : ""}
${(S.heart || []).length ? xsect("The heart of it") + card(S.heart.map(p => `<p class="x-p">${esc(p)}</p>`).join("")) : ""}
${passages(S.passages, n)}
${virtue(S.virtue)}
<div class="x-beside" id="beside"><span class="x-kicker">Read beside it</span>
${verses.length ? xsect("On the shelf") + xlist(verses.map(r => xrow("/verse/" + r.ref.replace(":", "-"), { lead: esc(r.ref), b: esc(r.hook && r.hook !== r.ref ? r.hook : "Qur'an " + r.ref) }))) : ""}
${(S.connections || []).length ? xsect("Surahs it travels with") + xlist(S.connections.map(c => {
  const to = surahRow(+c.to);
  return to ? xrow("/surah/" + +c.to, { lead: +c.to, b: esc(to.translit), small: c.why ? esc(c.why) : "", ar: to.name }) : "";
}).filter(Boolean)) : ""}
${walk(prevRow && ["/surah/" + (n - 1), prevRow.translit, "Surah " + (n - 1)], nextRow && ["/surah/" + (n + 1), nextRow.translit, "Surah " + (n + 1)])}
${acts(go("/quran?surah=" + n, "The Mushaf"), go("/verses", "Every verse on the shelf"))}
</div></div>`;
  const desc = clip((count ? count + " verses" : "") + (placeName ? ", revealed in " + placeName + ". " : ". ") + ((S.context || [])[0] || S.name_story || ""), 158);
  return { status: 200, html: shell({
    title: "Surah " + name + " (" + n + ")", path: url, desc, crumbs: [["The Mushaf", "/quran"], ["Surah " + name, url]],
    ld: [{ "@context": "https://schema.org", "@type": "Chapter", name: "Surah " + name, alternateName: ar || undefined, position: n, url: SITE + url,
      description: desc, inLanguage: ["ar", "en"], publisher: PUBLISHER,
      isPartOf: { "@type": "Book", name: "The Qur'an", inLanguage: "ar", url: SITE + "/quran" } }],
    body }) };
}

/* ---------------------------------------------------------------------------
   the day: the same light the home page shows, then the day's word and chapter
--------------------------------------------------------------------------- */
async function dayLight(host, date, today) {
  /* the home page's own answer first: the record of what shone that day,
     already chosen and audited, cached at the edge. The host is pinned the
     way the reels pin theirs (noorcodex.com and its own previews), never a
     header a client can write. */
  const j = await getJSON("https://" + manifestHost(host) + "/api/illuminations?kind=light" + (date === today ? "" : "&date=" + date));
  if (j && j.title) return j;
  /* the picker's arithmetic on the library file, without the store's memory:
     the same score, so on most days the same card; never nothing */
  const ranked = scoreLights(lights(), date, [], []);
  const top = ranked[0] && ranked[0].L;
  if (!top) return null;
  return { date, category: top.c, title: top.t, story: top.s, detail: top.d, id: top.id, src: top.src || "", source: "library" };
}
const untilMidnight = () => {
  const now = Date.now(), midnight = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1);
  return "public, max-age=0, s-maxage=" + Math.max(60, Math.floor((midnight - now) / 1000));
};
async function todayPage(dateRaw, host) {
  const today = isoDate(new Date());
  let date = String(dateRaw || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = today;
  const age = Math.floor((Date.parse(today) - Date.parse(date)) / 86400000);
  if (!(age >= 0 && age <= 30)) date = today;
  const isToday = date === today;
  const card = await dayLight(host, date, today);
  const h = hijriOf(date);
  const menu = menuIndex();
  const w = pickWord(menu.words || [], date);
  const entry = w && dictionary()[w.i] ? { id: w.i, ...dictionary()[w.i] } : null;
  const c = pickChapter(menu.path || [], date);
  const node = c && c.i != null ? chapter(Number(c.i)) : null;
  const url = "/today" + (isToday ? "" : "?date=" + date);
  /* today's page turns over at midnight UTC, so the edge may keep it only
     until then; a dated page is a record and keeps for a day */
  const cache = isToday ? untilMidnight() : CACHE;
  const shift = k => { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return isoDate(d); };
  const prev = age < 30 ? ["/today?date=" + shift(-1), longDate(shift(-1)), "The day before"] : null;
  const next = age > 0 ? [(age === 1 ? "/today" : "/today?date=" + shift(1)), longDate(shift(1)), "The day after"] : null;
  /* mission: the door of the week (LANTERN.md section 8), on today's own page
     only, one quiet row above the rooms, never on a dated day's record. Drawn
     in the browser, exactly like the arrival's (review of 6 October 2026):
     this page is kept at the edge until midnight, so a door read into its
     HTML lagged a new door by up to a day and outlived its Undo. The empty
     box is filled by assets/noor-dials.js from the settings answer
     (api/_public.js, lantern.door, kept 30 seconds at the edge), and stays
     hidden when that answer has no door. */
  const doorRow = isToday ? `<div data-noor-door="row" hidden></div>\n` : "";
  const pi = node ? PERIOD_ORDER.indexOf(node.period) + 1 : 0;
  const body = `<div class="x-col">
${card ? xhead((isToday ? "Today's light" : "The light of the day") + " · " + esc(shortDate(date)), esc(card.title), "/", "", { wrap: 1 })
  : xhead((isToday ? "Today's light" : "The light of the day") + " · " + esc(shortDate(date)), "The lantern is resting", "/", "", { wrap: 1 })}
${card ? `<article class="x-card"><div class="x-cb x-prose">
${paras(esc(card.story))}
${card.detail ? `<p class="x-small">${esc(card.detail)}</p>` : ""}
${card.src ? `<p class="x-small">Source · ${esc(card.src)}</p>` : ""}
<p class="x-small">${esc(longDate(date))} · ${h.d} ${esc(hijriName(h.m))} ${h.y} AH</p>
${acts(card.id && lightById(card.id) ? go("/light/" + card.id, "The whole Light", true) : go("/light", "The Lights", true), shareBtn(card.title + " · NOOR Codex of Light", SITE + (card.id && lightById(card.id) ? "/light/" + card.id : "/today")))}
</div></article>`
  : `<article class="x-card"><div class="x-cb x-prose"><p class="x-p">The day's Light could not be read just now. The rest of the library is open.</p>${acts(go("/light", "The Lights", true))}</div></article>`}
${entry ? `<article class="x-card x-gap"><div class="x-cb">
<span class="x-kicker">The word · ${esc(entry.cat || "")}</span>
<p class="x-wordar" lang="ar" translate="no">${esc(entry.a)}</p>
<h2 class="x-h2">${esc(entry.t)}</h2>
<p class="x-meaning">${esc(entry.s)}</p>
${entry.l ? `<p class="x-body">${esc(clip(entry.l, 420))}</p>` : ""}
${acts(go("/dictionary/" + entry.id, "The whole entry", true), shareBtn(entry.t + ", " + entry.a + ": " + entry.s + " · NOOR Codex of Light", SITE + "/dictionary/" + entry.id))}
</div></article>` : ""}
${node ? `<article class="x-card x-gap">${pi ? `<img class="x-media" src="/assets/atlas/period-${pi}.webp" alt="" width="640" height="640" decoding="async" loading="lazy"/>` : ""}<div class="x-cb">
<span class="x-kicker">The Path · chapter ${node.id} of ${chapters().length}</span>
${node.titleAr ? `<p class="x-ar-title" lang="ar" translate="no">${esc(node.titleAr)}</p>` : ""}
<h2 class="x-h2">${esc(node.titleEn)}</h2>
<p class="x-body">${esc(node.summary || "")}</p>
${(node.lessons || []).length ? `<p class="x-small">${esc(node.lessons[0])}</p>` : ""}
${acts(go("/path/" + node.id, "Read the chapter", true))}
</div></article>` : ""}
${xsect("The whole library, free", "No ads, no account, no tracking. Every room on the phone, under the thumb.")}
${doorRow}${ROOMS()}
${walk(prev, next)}
</div>`;
  /* Audit seo-026: a dated day (not /today itself) shows the same Light as
     /light/<id>; its canonical points there rather than at itself, so the
     two are not near-duplicates competing in the index. /today, the day's
     own address, keeps its own canonical, since nothing else answers it. */
  const canonical = (!isToday && card && card.id && lightById(card.id)) ? SITE + "/light/" + card.id : undefined;
  return { status: 200, html: shell({
    title: isToday ? "Today's light" : "The light of " + longDate(date), path: url, ogType: "website", canonical,
    desc: card ? clip(card.title + ". " + card.story, 158) : "One Light, one word and one chapter of the Path, every day.",
    crumbs: [["Today", "/today"]],
    ld: [{ "@context": "https://schema.org", "@type": "WebPage", name: "Today's light", url: SITE + url, datePublished: date,
      description: card ? clip(card.story, 200) : undefined, inLanguage: "en" }],
    /* the dials script draws the door (and applies the public dials) */
    tail: isToday ? `<script src="/assets/noor-dials.js?v=112" defer></script>` : "",
    body }), cache };
}

/* ---------------------------------------------------------------------------
   the prophets, the companions and the other characters, the places, the Names
--------------------------------------------------------------------------- */
/* About 46,000 sourced words sat in three script files and one page and
   showed only in a modal on tap: no title, no address, no preview, no
   structured data, nothing a crawler could read or a reader could keep.
   These rooms are those files, whole, in the shell: the concise answer
   first, the Arabic, the account, the facts, the Qur'an and the narrations
   with their sources as the data carries them, then what the library ties
   the entity to. No room carries a picture of a person; the share image is
   the house's own og.png. */
const PUBLISHER = { "@type": "Organization", name: "NOOR Codex of Light", url: SITE, logo: { "@type": "ImageObject", url: SITE + "/assets/brand/mark-512.png" } };
/* facts, as rows of one white list: the label small and teal, the value under it */
const factsList = rows => (rows && rows.length) ? xlist(rows.filter(f => f && f.label != null && f.value != null).map(f => xstat(esc(f.label), esc(f.value)))) : "";
/* a spine of steps in one white card (the shell's n2-tl, teal and mint) */
const tlCard = items => `<div class="x-card"><div class="x-cb"><ol class="n2-tl">${items.join("")}</ol></div></div>`;
const quranBlock = rows => (rows && rows.length) ? xsect("The Qur'an on it") + xlist(rows.filter(q => q && q.ref).map(q =>
  `<a class="x-verse" href="${attr(refHref(q.ref))}"><span class="x-kicker">Qur'an ${esc(q.ref)}</span>${q.ar ? `<span class="x-vr" lang="ar" translate="no">${esc(q.ar)}</span>` : ""}${q.en ? `<span class="x-ven">${esc(q.en)}</span>` : ""}${q.note ? `<span class="x-ven">${esc(q.note)}</span>` : ""}</a>`)) : "";
const hadithBlock = rows => (rows && rows.length) ? xsect("The narrations") + xlist(rows.filter(Boolean).map(h =>
  `<div class="x-verse"><span class="x-ven x-ink">${esc(typeof h === "string" ? h : h.text)}</span>${(h.source || h.src) ? `<span class="x-src">${esc(h.source || h.src)}</span>` : ""}</div>`)) : "";
/* a person or a place of the graph as a row: its room, its name, its Arabic */
function entityRef(key) {
  const [fam, id] = String(key || "").split(":");
  if (fam === "prophet") { const p = prophetById(id); return p && { href: "/prophet/" + p.id, t: p.en, ar: p.ar || "", s: p.epithet || "" }; }
  if (fam === "companion" || fam === "character") { const c = characterById(id); return c && { href: characterRoom(c), t: c.titleEn, ar: c.titleAr || "", s: c.role || "" }; }
  if (fam === "place") { const p = placeById(id); return p && { href: "/place/" + p.id, t: p.titleEn, ar: p.titleAr || "", s: p.role || "" }; }
  return null;
}
const refList = (rows, title) => rows.length ? xsect(title) + xlist(rows.map(r => xrow(r.href, { b: esc(r.t), small: r.s ? esc(r.s) : "", ar: r.ar }))) : "";
const chapterList = (ns, title) => { const rows = ns.map(n => chapters().find(c => c.id === n)).filter(Boolean); return rows.length ? xsect(title) + xlist(rows.map(c =>
  xrow("/path/" + c.id, { lead: c.id, b: esc(c.titleEn), ar: c.titleAr }))) : ""; };
/* the room's own name, for relatedWords()'s self guard: a prophet, a
   companion, a character, a place or one of the Names, by the same key
   besideEntity is called with */
function selfNameOf(key) {
  const [fam, id] = String(key || "").split(":");
  if (fam === "prophet") return (prophetById(id) || {}).en || "";
  if (fam === "companion" || fam === "character") return (characterById(id) || {}).titleEn || "";
  if (fam === "place") return (placeById(id) || {}).titleEn || "";
  if (fam === "name") { const n = nameRow(Number(id)); return n ? n.translit : ""; }
  return "";
}
/* "Read beside it" for one of these rooms: the word for the same entity
   first, then the words its own text names, then the words that name it;
   the Lights that name it; the chapters; the people and places named either
   way; the stories written from a Name. All of it from the graph's edges,
   except the words the text names, which relatedWords() reads as every
   room does, told never to call the room's own name a related word unless
   the dictionary entry really is this entity (E.word, the graph's curated
   same-as). */
function besideEntity(key, text, extra) {
  const E = edgesOf(key), D = dictionary();
  const word = id => (id && D[id]) ? { id, ...D[id] } : null;
  const seen = new Set(), words = [];
  const self = { name: selfNameOf(key), same: E.word || "" };
  for (const w of [word(E.word), ...relatedWords(text, 6, self), ...(Array.isArray(E.words) ? E.words : []).map(word)]) if (w && !seen.has(w.id)) { seen.add(w.id); words.push(w); }
  const lightsL = (Array.isArray(E.lights) ? E.lights : []).map(lightById).filter(Boolean).slice(0, 8);
  const people = (Array.isArray(E.people) ? E.people : []).map(entityRef).filter(Boolean);
  const placesL = (Array.isArray(E.places) ? E.places : []).map(id => entityRef("place:" + id)).filter(Boolean);
  /* the eight stories are static pages, not in this function's bundle, so
     their existence cannot be asked of the disk here: the graph's ids were
     read from stories/ itself and are trusted as read */
  const stories = (Array.isArray(E.stories) ? E.stories : []).filter(s => /^[a-z0-9-]+$/.test(s));
  return `<div class="x-beside" id="beside"><span class="x-kicker">Read beside it</span>
${wordList(words.slice(0, 8), "The words")}
${lightList(lightsL, "Lights that name it")}
${chapterList(Array.isArray(E.chapters) ? E.chapters : [], "On the Path")}
${refList(people, "People beside it")}
${refList(placesL, "Places")}
${stories.length ? xsect("A story") + xlist(stories.map(s => xrow("/stories/" + s, { b: esc(s.charAt(0).toUpperCase() + s.slice(1)), small: "one of the eight stories of the Names" }))) : ""}
${typeof E.unseen === "string" && /^\/unseen#[\w-]+$/.test(E.unseen) ? xsect("The Unseen") + xlist([xrow(E.unseen, { b: "The same figure on the Unseen page" })]) : ""}
${extra || ""}
</div>`;
}

function prophetPage(idRaw) {
  const list = prophets();
  const i = list.findIndex(p => p.id === String(idRaw || ""));
  const P = i >= 0 ? list[i] : null;
  if (!P) return notFound("prophet");
  const url = "/prophet/" + P.id;
  const prev = list[i - 1], next = list[i + 1];
  const story = Array.isArray(P.story) ? P.story.filter(t => typeof t === "string") : [];
  const text = [P.en, P.epithet, P.blurb, ...story].join(" ");
  const facts = [P.era && { label: "Era", value: P.era }, P.place && { label: "Place", value: P.place },
    Number.isFinite(P.mentions) && { label: "Named in the Qur'an", value: P.mentions + " times" + (P.id === "muhammad" ? ", once as Ahmad" : "") }].filter(Boolean);
  const split = P.split && P.split.a && P.split.b ? [{ label: P.split.a.label, value: P.split.a.years + " years" }, { label: P.split.b.label, value: P.split.b.years + " years" }] : [];
  const body = `<div class="x-col">
${xhead("A prophet · link " + (i + 1) + " of " + list.length + " in the chain", esc(P.en), "/prophets")}
<article class="x-card"><div class="x-cb">
${P.ar ? `<p class="x-ar-title" lang="ar" translate="no">${esc(P.ar)}</p>` : ""}
<p class="x-meaning">${esc(P.epithet || "")}${P.azm ? (P.epithet ? " · " : "") + "one of the five of firm resolve" : ""}</p>
${P.blurb ? `<p class="x-body">${esc(P.blurb)}</p>` : ""}
${acts(go("#story", "The story", true), shareBtn(P.en + ", " + (P.epithet || "a prophet") + " · NOOR Codex of Light", SITE + url))}
</div></article>
${facts.length ? `<div class="x-gap">${factsList(facts)}</div>` : ""}
${xsect("The story")}<div class="x-card" id="story"><div class="x-cb x-prose">
${story.map(t => `<p class="x-p">${esc(t)}</p>`).join("\n")}
</div></div>
${split.length ? xsect("Twenty-three years, two cities") + factsList(split) : ""}
${Array.isArray(P.seerah) && P.seerah.length ? xsect("The Seerah at a glance") + tlCard(P.seerah.map(e => `<li><b>${esc(e.t)}</b>${e.y ? `<small>${esc(e.y)}</small>` : ""}</li>`)) : ""}
${quranBlock(Array.isArray(P.verses) ? P.verses : [])}
${hadithBlock(Array.isArray(P.hadith) ? P.hadith : [])}
${Array.isArray(P.figures) && P.figures.length ? xsect("In numbers") + factsList(P.figures) : ""}
${Array.isArray(P.journey) && P.journey.length ? xsect("The journey") + tlCard(P.journey.map(s => `<li><b>${esc(s)}</b></li>`)) : ""}
${besideEntity("prophet:" + P.id, text,
  walk(prev && ["/prophet/" + prev.id, prev.en, "Link " + i], next && ["/prophet/" + next.id, next.en, "Link " + (i + 2)]) +
  acts(go("/prophets#" + P.id, "On the chain of " + list.length), P.id === "muhammad" ? go("/muhammad", "The Seerah, at length") : "", go("/path", "The Path")))}
</div>`;
  return { status: 200, html: shell({
    title: P.en + " · " + (P.epithet || "a prophet"), path: url, desc: clip(P.blurb || story[0] || P.epithet, 158),
    crumbs: [["The Prophets", "/prophets"], [P.en, url]],
    ld: [{ "@context": "https://schema.org", "@type": "Person", name: P.en, alternateName: P.ar || undefined, description: clip(P.blurb || story[0], 200),
      url: SITE + url, mainEntityOfPage: SITE + url, subjectOf: { "@type": "Article", headline: P.en + " · " + (P.epithet || ""), url: SITE + url, inLanguage: "en", publisher: PUBLISHER } }],
    body }) };
}

/* a companion, or one of the other characters: the same file, the same room */
function characterPage(idRaw, family) {
  const C = characterById(String(idRaw || ""));
  if (!C || (family === "companion") !== (C.group === "companions")) return notFound(family);
  const group = characters().filter(x => x.group === C.group);
  const i = group.findIndex(x => x.id === C.id);
  const hub = C.group === "companions" ? "/companions" : "/characters";
  return entityRoom({ url: characterRoom(C), hub, hubLabel: C.group === "companions" ? "The Companions" : "The Characters",
    key: (C.group === "companions" ? "companion:" : "character:") + C.id, E: C, label: labels()["chars." + C.group] || groupLabel(C.group),
    i, n: group.length, prev: group[i - 1], next: group[i + 1], type: C.group === "companions" ? "Person" : "Thing",
    roomOf: characterRoom, pill: [hub, C.group === "companions" ? "All companions" : "All characters"] });
}
function placePage(idRaw) {
  const P = placeById(String(idRaw || ""));
  if (!P) return notFound("place");
  const group = places().filter(x => x.group === P.group);
  const i = group.findIndex(x => x.id === P.id);
  return entityRoom({ url: "/place/" + P.id, hub: "/places", hubLabel: "The Places", key: "place:" + P.id, E: P, label: labels()["places." + P.group] || groupLabel(P.group),
    i, n: group.length, prev: group[i - 1], next: group[i + 1], type: "Place", roomOf: x => "/place/" + x.id, pill: ["/places", "All places"] });
}
/* the room a companion, a character and a place share: titleEn, titleAr,
   role, summary, details with the Path's tokens, facts, quran, hadith */
function entityRoom(o) {
  const E = o.E, url = o.url;
  const text = [E.titleEn, E.role, E.summary, String(E.details || "").replace(/\{\{[a-z]+:[^|{}]+\|([^{}]*)\}\}/g, "$1")].join(" ");
  const body = `<div class="x-col">
${xhead(esc(o.label) + (E.role ? " · " + esc(E.role) : ""), esc(E.titleEn), o.hub, "", { wrap: 1 })}
<article class="x-card"><div class="x-cb">
${E.titleAr ? `<p class="x-ar-title" lang="ar" translate="no">${esc(E.titleAr)}</p>` : ""}
<p class="x-meaning">${esc(E.summary || "")}</p>
${acts(go("#account", "The whole account", true), shareBtn(E.titleEn + (E.summary ? ": " + clip(E.summary, 160) : "") + " · NOOR Codex of Light", SITE + url))}
</div></article>
${xsect("The account")}<div class="x-card" id="account"><div class="x-cb x-prose">
${paras(unmark(E.details || E.summary || ""))}
</div></div>
${Array.isArray(E.facts) && E.facts.length ? xsect("The facts") + factsList(E.facts) : ""}
${quranBlock(Array.isArray(E.quran) ? E.quran : [])}
${hadithBlock(Array.isArray(E.hadith) ? E.hadith : [])}
${besideEntity(o.key, text,
  walk(o.prev && [o.roomOf(o.prev), o.prev.titleEn], o.next && [o.roomOf(o.next), o.next.titleEn]) +
  acts(go(o.hub + "?open=" + encodeURIComponent(E.id), "On the " + o.hubLabel.replace(/^The /, "") + " page"), go("/path", "The Path")))}
</div>`;
  return { status: 200, html: shell({
    title: E.titleEn, path: url, desc: clip(E.summary || E.role, 158),
    crumbs: [[o.hubLabel, o.hub], [E.titleEn, url]],
    ld: [{ "@context": "https://schema.org", "@type": o.type, name: E.titleEn, alternateName: E.titleAr || undefined, description: clip(E.summary, 200),
      url: SITE + url, mainEntityOfPage: SITE + url, subjectOf: { "@type": "Article", headline: E.titleEn + (E.role ? " · " + E.role : ""), url: SITE + url, inLanguage: "en", publisher: PUBLISHER } }],
    body }) };
}

/* one of the 99 Names, by its number: the page addresses them /allah#n */
function namePage(nRaw) {
  const n = Number(nRaw);
  const N = (Number.isInteger(n) && n >= 1) ? nameRow(n) : null;
  if (!N) return notFound("Name");
  const url = "/name/" + n, count = names().length;
  const prev = n > 1 ? nameRow(n - 1) : null, next = n < count ? nameRow(n + 1) : null;
  const essay = dedash(N.essay), gloss = dedash(N.gloss, true), practice = dedash(N.practice);
  const head = String(N.meaning || "").split(/[,;]/)[0].trim();
  /* the verse's own note, in the page's words: whether the Name is in the
     Qur'an as written, or comes from the enumeration with the verse that
     carries its meaning */
  const where = N.fromList ? "from the enumeration · the verse carries the meaning" : "this Name is in the Qur’an";
  const body = `<div class="x-col">
${xhead("The Ninety-Nine Names · the " + ordinal(n) + " name", esc(N.translit), "/allah")}
<article class="x-card"><div class="x-cb">
<p class="x-wordar" lang="ar" translate="no">${esc(N.ar)}</p>
<p class="x-meaning">${esc(N.meaning)}</p>
${acts(go("#essay", "The essay", true), shareBtn(N.translit + ", " + N.ar + ": " + N.meaning + " · NOOR Codex of Light", SITE + url))}
</div></article>
${N.root ? `<div class="x-gap">${xlist([xstat("The root", `<span class="x-arv" lang="ar" translate="no">${esc(N.root)}</span>`), gloss ? xstat("From the root", esc(gloss)) : ""].filter(Boolean))}</div>` : ""}
${essay ? xsect("The essay") + `<div class="x-card" id="essay"><div class="x-cb x-prose">${paras(esc(essay))}</div></div>` : ""}
${N.ref ? xsect("In the Qur'an") + xlist([`<a class="x-verse" href="${attr(refHref(N.ref))}"><span class="x-kicker">Qur'an ${esc(N.ref)}</span>${N.verseAr ? `<span class="x-vr" lang="ar" translate="no">${esc(N.verseAr)}</span>` : ""}${N.verseEn ? `<span class="x-ven">${esc(N.verseEn)}</span>` : ""}<span class="x-src">${esc(where)}</span></a>`]) : ""}
${practice ? xsect("What it asks of you") + `<div class="x-card"><div class="x-cb x-prose"><p class="x-p">${esc(practice)}</p></div></div>` : ""}
${besideEntity("name:" + n, [N.translit, N.meaning, essay].join(" "),
  walk(prev && ["/name/" + (n - 1), prev.translit, "Name " + (n - 1)], next && ["/name/" + (n + 1), next.translit, "Name " + (n + 1)]) +
  acts(go("/allah#" + n, "All " + count + " Names")))}
</div>`;
  return { status: 200, html: shell({
    title: N.translit + (head ? ", " + head : ""), path: url, desc: clip(N.meaning + ". " + essay, 158),
    crumbs: [["The Ninety-Nine Names", "/allah"], [N.translit, url]],
    ld: [{ "@context": "https://schema.org", "@type": "DefinedTerm", name: N.translit, alternateName: N.ar, description: clip(N.meaning + (gloss ? ". " + gloss : ""), 200),
      termCode: String(n), url: SITE + url, inLanguage: ["ar", "en"],
      inDefinedTermSet: { "@type": "DefinedTermSet", name: "The Ninety-Nine Names of Allah", url: SITE + "/allah" } }],
    body }) };
}

/* ---------------------------------------------------------------------------
   the handler
--------------------------------------------------------------------------- */
export async function render(kind, q = {}, host = "") {
  switch (kind) {
    case "light": return lightPage(q.id, host);
    case "lights": return lightsIndex();
    case "path": return chapterPage(q.n);
    case "paths": return pathIndex();
    case "verse": return versePage(q.ref);
    case "verses": return versesIndex();
    case "surah": return surahPage(q.n);
    case "today": return todayPage(q.date, host);
    case "prophet": return prophetPage(q.id);
    case "companion": return characterPage(q.id, "companion");
    case "character": return characterPage(q.id, "character");
    case "place": return placePage(q.id);
    case "name": return namePage(q.n);
    default: return notFound("kind");
  }
}
export default async function handler(req, res) {
  const q = req.query || {};
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || process.env.VERCEL_URL || "").split(",")[0].trim();
  let out;
  try { out = await render(String(q.kind || ""), q, host); }
  catch (e) { out = notFound("error"); console.error("page.js", String(q.kind || ""), e && e.stack || e); }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", out.status === 200 ? (out.cache || CACHE) : "public, s-maxage=600, stale-while-revalidate=3600");
  res.status(out.status).end(out.html);
}
