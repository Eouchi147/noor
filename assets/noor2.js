/* NOOR · noor2.js · the shell's script, in the Atlas light.
   The shell is the page's masthead, its dock, its sheets and its share. This
   file draws the dock (five doors: Home, Ask, Qur'an at the centre, Path,
   Kids; outline at rest, solid when lit, a lens sliding under the lit door),
   reveals each .n2-idea as it enters (a short fade, no blur), offers the home
   screen once after the second visit, shares through the phone's own sheet or
   the clipboard, and draws a sheet that rises, takes focus, keeps Tab inside
   and is pulled shut. The night of the reels is gone: no shader, no glow, no
   vignette, no marks at the edge. Everything is off under reduced motion.
   No dependency, no build. Runs by itself when <html> or <body> carries
   data-n2 (empty: everything; or the parts wanted). NOOR2.inject() dresses a
   page that is not in the shell (the older rooms, via noor-fx.js): the dock,
   the share in the footer, the home-screen offer, and the classes
   noor2-skin.css dresses by (n2-skin; n2-bar-away while a player or sheet of
   its own holds the bottom edge). window.NOOR2 = { night, reveal, share, bar,
   sheet, homePrompt, hideNotice, toast, dots, inject }; night and dots are
   kept as no-ops so a caller written for the old shell does not throw. */
(function () {
  "use strict";
  var doc = document, W = window;
  var reduce = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function q(s, r) { return (r || doc).querySelector(s); }
  function all(s, r) { return [].slice.call((r || doc).querySelectorAll(s)); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function night() { return null; }
  function dots() { return null; }

  /* the arrivals */
  function reveal(root) {
    var ideas = all(".n2-idea", root);
    if (!ideas.length) return;
    if (!("IntersectionObserver" in W)) { ideas.forEach(function (s) { s.classList.add("n2-in"); }); return; }
    /* A THRESHOLD IS A FRACTION OF THE SECTION, NOT OF THE SCREEN.
       At 0.18 a section must show a fifth of ITSELF before it arrives. The
       encyclopedia's rooms are six thousand pixels tall, so a fifth of one is
       eleven hundred pixels, which no screen can ever show: they never
       arrived, and 523 words sat under the search bar at opacity zero. What
       the rule meant is "a fifth of a screenful", and for anything shorter
       than the screen that is the number it always was. */
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var t = e.target;
        if (t.classList.contains("n2-in")) return;
        if (e.isIntersecting && e.intersectionRect.height >=
            Math.min(e.boundingClientRect.height, W.innerHeight) * 0.18) {
          t.classList.add("n2-in"); io.unobserve(t);
        }
      });
    }, { threshold: [0, 0.02, 0.06, 0.18] });
    ideas.forEach(function (s) { io.observe(s); });
  }

  /* the sweep, once a frame while the page scrolls: a screen the observer
     was never given a chance to fire for is the one thing a reader can see,
     so anything a fifth in view is shown. */
  var ticking = false;
  function onRead() {
    ticking = false;
    var vh = W.innerHeight, ideas = all(".n2-idea");
    for (var si = 0; si < ideas.length; si++) {
      var s2 = ideas[si];
      if (s2.classList.contains("n2-in")) continue;
      var r2 = s2.getBoundingClientRect();
      if (Math.min(r2.bottom, vh) - Math.max(r2.top, 0) >= Math.min(r2.height, vh) * 0.18) s2.classList.add("n2-in");
    }
  }
  function topLine() {
    W.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onRead); } }, { passive: true });
    W.addEventListener("resize", onRead);
    onRead();
  }

  /* the share */
  var toastEl, toastT;
  function toast(m) {
    if (!toastEl) { toastEl = el("div", "n2-toast"); toastEl.setAttribute("role", "status"); doc.body.appendChild(toastEl); }
    toastEl.textContent = m; toastEl.classList.add("n2-show");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("n2-show"); }, 1600);
  }
  function share(d) {
    d = d || {};
    var data = { title: d.title || doc.title, text: d.text || "", url: d.url || location.href };
    if (d.files && d.files.length && navigator.canShare && navigator.canShare({ files: d.files })) data.files = d.files;
    if (navigator.share) return navigator.share(data).catch(function () {});
    var line = [data.text, data.url].filter(Boolean).join(" · ");
    if (navigator.clipboard) return navigator.clipboard.writeText(line).then(function () { toast("Copied"); }, function () { toast("Could not copy"); });
    toast("Sharing is not available here");
    return Promise.resolve();
  }
  function wireShare() {
    if (doc.n2share) return; doc.n2share = 1;
    doc.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-n2-share]"); if (!b) return;
      e.preventDefault();
      share({ title: b.getAttribute("data-n2-title") || doc.title, text: b.getAttribute("data-n2-share") || "", url: b.getAttribute("data-n2-url") || location.href });
    });
  }

  /* the dock: five doors in this order, the same on every page. Home is the
     library; Ask answers in the Codex's own words; the Qur'an is the Mushaf,
     in the centre; the Path is the Story in order; Kids is the Little Codex.
     The icons are drawn on a 24 grid with 1.6 px strokes: an outline at rest,
     a solid shape when the door is lit, so the lit door is told by shape as
     well as by colour. */
  var DK = {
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
  function dic(n) {
    return '<svg class="dic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="o" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      DK[n].o + '</g><g class="f" fill="currentColor">' + DK[n].f + "</g></svg>";
  }
  var LINKS = [["Home", "/", "home"], ["Ask", "/ask", "ask"], ["Qur'an", "/quran", "quran"], ["Path", "/path", "path"], ["Kids", "/kids", "kids"]];
  /* which door a page lights: a verse or a surah lights Qur'an, a chapter of
     the Path lights Path (by prefix), the Kids' pages and the Hall of Stories
     light Kids, and the front page lights Home */
  var ALIAS = { "/index": "/", "/verse": "/quran", "/verses": "/quran", "/surah": "/quran", "/stories": "/kids" };
  /* two links first in the page, shown only while focused: to the content and
     to the bar, which is last in the document and from a keyboard came after
     every link on the page (Tab 70 on the home, 551 on the dictionary) */
  function skips() {
    var box = q(".n2-skips"), main = q(".n2-main") || q("main"), nav = q(".n2-bar");
    if (!box) {
      if (!main) return;
      if (!main.id) main.id = "n2-content";
      if (nav && !nav.id) nav.id = "n2-rooms";
      box = el("div", "n2-skips", '<a class="n2-skip" href="#' + main.id + '">Skip to the content</a>' + (nav ? '<a class="n2-skip" href="#' + nav.id + '">Skip to the rooms</a>' : ""));
      doc.body.insertBefore(box, doc.body.firstChild);
    }
    if (box.n2wired) return; box.n2wired = 1;
    box.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a"), t = a && q(a.getAttribute("href"));
      if (!t) return;
      e.preventDefault(); if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); t.scrollIntoView({ block: "start" });
    });
  }
  function bar(active) {
    var nav = q(".n2-bar"), fresh = !nav;
    /* a page that ships its own bar (api/page.js, the 523 word pages) has
       the old five doors written in it; the dock is redrawn over them so the
       house has one */
    if (fresh || !nav.hasAttribute("data-dock")) {
      if (fresh) { nav = el("nav", "n2-bar"); nav.setAttribute("aria-label", "Rooms"); }
      nav.setAttribute("data-dock", "5");
      nav.innerHTML = '<i class="n2-pill-bg" aria-hidden="true"></i>' + LINKS.map(function (l) {
        return '<a href="' + l[1] + '"><span class="n2-di">' + dic(l[2]) + '</span><span class="n2-dl">' + l[0] + "</span></a>";
      }).join("");
      if (fresh) doc.body.appendChild(nav);
    }
    var here = String(active || location.pathname).replace(/\.html$/, "").replace(/\/+$/, "") || "/";
    Object.keys(ALIAS).forEach(function (k) { if (here === k || here.indexOf(k + "/") === 0) here = ALIAS[k]; });
    var hit = null;
    all("a", nav).forEach(function (a) {
      var p = a.getAttribute("href").replace(/\/+$/, "") || "/";
      if (!hit && (p === here || (p !== "/" && here.indexOf(p + "/") === 0))) hit = a;
    });
    all("a", nav).forEach(function (a) {
      a.classList.toggle("n2-on", a === hit);
      if (a === hit) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    var pb = q(".n2-pill-bg", nav);
    function lens() {
      var on = q(".n2-on", nav);
      if (!on) { pb.classList.remove("n2-show"); return; }
      var r = on.getBoundingClientRect(), n = nav.getBoundingClientRect();
      pb.style.width = r.width + "px"; pb.style.height = r.height + "px";
      pb.style.transform = "translate(" + (r.left - n.left - 1) + "px," + (r.top - n.top - 1) + "px)";
      pb.classList.add("n2-show");
    }
    lens();
    if (!nav.n2wired) {
      nav.n2wired = 1; W.addEventListener("resize", lens);
      skips();
    }
    return nav;
  }

  /* a sheet: rises on the spring; closes on a tap outside, its close button, a
     pull past 80 px, or Escape (it says role="dialog", and one that will not
     answer Escape traps a keyboard); the marks step aside while it is open.
     It says aria-modal, so it is one: named by its first eyebrow or bold line,
     focus goes in on open, Tab stays inside, focus returns to the opener. */
  function sheet(html) {
    var wrap = el("div", "n2-sheet-wrap", '<div class="n2-sheet" role="dialog" aria-modal="true" tabindex="-1"><i class="n2-handle"></i>' + html + "</div>");
    var box = q(".n2-sheet", wrap), y0 = null, dy = 0, raf = 0, from = doc.activeElement;
    var name = q(".n2-eyebrow,b,h2,h3", box); if (name) box.setAttribute("aria-label", name.textContent.trim().slice(0, 80));
    doc.body.appendChild(wrap);
    function ctl() { return all("a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex='-1'])", box).filter(function (e) { return e.offsetParent !== null; }); }
    function keys(e) {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      var f = ctl(), a = doc.activeElement;
      if (!f.length) { e.preventDefault(); box.focus(); return; }
      if (e.shiftKey && (a === f[0] || a === box || !box.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (a === f[f.length - 1] || !box.contains(a))) { e.preventDefault(); f[0].focus(); }
    }
    function open() { requestAnimationFrame(function () { wrap.classList.add("n2-show"); }); doc.documentElement.classList.add("n2-sheet-open"); doc.addEventListener("keydown", keys);
      setTimeout(function () { if (wrap.parentNode) (ctl()[0] || box).focus({ preventScroll: true }); }, 30); }
    function close() { doc.removeEventListener("keydown", keys); wrap.classList.remove("n2-show"); doc.documentElement.classList.remove("n2-sheet-open"); setTimeout(function () { wrap.remove(); }, reduce ? 0 : 500);
      if (from && from.focus && doc.contains(from) && from !== doc.body) { try { from.focus({ preventScroll: true }); } catch (e) {} } }
    wrap.addEventListener("click", function (e) { if (e.target === wrap || (e.target.closest && e.target.closest("[data-n2-close]"))) close(); });
    box.addEventListener("pointerdown", function (e) { if (e.target.closest("a,button,input")) return; y0 = e.clientY; box.classList.add("n2-drag"); box.setPointerCapture(e.pointerId); });
    box.addEventListener("pointermove", function (e) {
      if (y0 === null || raf) return;
      raf = requestAnimationFrame(function () { raf = 0; dy = Math.max(0, e.clientY - y0); box.style.transform = "translateY(" + dy + "px)"; });
    });
    var end = function () { if (y0 === null) return; y0 = null; box.classList.remove("n2-drag"); box.style.transform = ""; if (dy > 80) close(); dy = 0; };
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    open();
    return { open: open, close: close, el: box };
  }

  /* the home screen, once */
  var deferredInstall = null;
  W.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; });
  function homePrompt() {
    if (store("n2-home") === "done") return;
    if (W.matchMedia && W.matchMedia("(display-mode: standalone)").matches) return;
    if (navigator.standalone) return;
    var n = parseInt(store("n2-visits") || "0", 10) + 1; store("n2-visits", String(n));
    if (n < 2) return;
    var ua = navigator.userAgent || "";
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var android = /Android/.test(ua);
    if (!ios && !android) return;
    setTimeout(function () {
      if (android && !deferredInstall) return;
      var how = ios ? "Tap <b>Share</b> in Safari, then <b>Add to Home Screen</b>." : "The library opens like an app, offline as well.";
      var sh = sheet('<p><b>Add NOOR to the home screen.</b></p><p>' + how + '</p><div class="n2-row">' +
        (android ? '<button class="n2-btn n2-gold n2-glow" type="button" data-n2-install>Add</button>' : "") +
        '<button class="n2-btn" type="button" data-n2-close>Not now</button></div>');
      store("n2-home", "done");
      var ib = q("[data-n2-install]", sh.el);
      if (ib) ib.addEventListener("click", function () { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } sh.close(); });
    }, 2500);
  }

  function hideNotice() { var n = q("#noor-notice"); if (n && n.parentNode) n.parentNode.removeChild(n); }

  /* the skin: a wide fixed thing of the page's own at the bottom edge (a
     player) sends the bar away while it shows; a small one is lifted */
  function inject() {
    var H = doc.documentElement, B = doc.body;
    if (!B || H.hasAttribute("data-n2") || B.hasAttribute("data-n2") || H.classList.contains("n2-skin")) return;
    H.style.setProperty("--n2-skin-pad", getComputedStyle(B).paddingBottom || "0px");
    H.classList.add("n2-skin");
    var nav = bar(); wireShare();
    var foot = q("footer");
    if (foot && !q("[data-n2-share]", foot)) {
      var row = el("div", "n2-row n2-skin-share");
      var btn = el("button", "n2-btn", 'Share <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>');
      btn.type = "button"; btn.setAttribute("data-n2-share", doc.title); row.appendChild(btn);
      var soc = q("[data-noor-social]", foot); if (soc) foot.insertBefore(row, soc); else foot.appendChild(row);
    }
    homePrompt(); hideNotice();
    var cand = [], scanned = 0, raf = 0;
    function scan() { scanned = Date.now(); cand = all("body *").filter(function (e) { return getComputedStyle(e).position === "fixed"; }); }
    function check() {
      raf = 0;
      var vh = W.innerHeight, vw = W.innerWidth, barH = (nav.offsetHeight || 70) + 14, away = false;
      cand.forEach(function (e) {
        if (e === nav || e.n2lift || (e.closest && e.closest(".n2-bar,.n2-toast,.n2-sheet-wrap,#noor-translate-hint"))) return;
        var cs = getComputedStyle(e), r = e.getBoundingClientRect();
        if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.05 || cs.pointerEvents === "none" || +cs.zIndex < 0 || r.height < 1 || r.top >= vh - 1 || r.bottom <= vh - barH) return;
        if (r.width >= vw * 0.8 && r.height >= 40) away = true;
        else if (r.top > vh * 0.5 && r.width < vw * 0.5) { e.n2lift = 1; e.style.setProperty("bottom", Math.round(vh - r.bottom + barH) + "px", "important"); }
      });
      nav.classList.toggle("n2-away", away); H.classList.toggle("n2-bar-away", away);
    }
    function ask() { if (!raf) raf = requestAnimationFrame(check); }
    scan(); check();
    W.addEventListener("resize", ask); doc.addEventListener("transitionend", ask, true);
    try {
      new MutationObserver(function (ms) {
        if (ms.some(function (m) { return m.type === "childList"; }) && Date.now() - scanned > 500) scan();
        ask(); setTimeout(ask, 450);
      }).observe(B, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    } catch (e) { setInterval(function () { scan(); check(); }, 1500); }
    return nav;
  }

  W.NOOR2 = { night: night, reveal: reveal, share: share, bar: bar, sheet: sheet, homePrompt: homePrompt, hideNotice: hideNotice, toast: toast, dots: dots, inject: inject };

  /* the run */
  function boot() {
    var root = doc.documentElement.hasAttribute("data-n2") ? doc.documentElement : (doc.body && doc.body.hasAttribute("data-n2") ? doc.body : null);
    if (!root) return;
    var want = (root.getAttribute("data-n2") || "").trim().split(/\s+/).filter(Boolean);
    var has = function (k) { return !want.length || want.indexOf(k) >= 0; };
    doc.documentElement.classList.add("n2-live");
    if (has("reveal")) reveal();
    if (has("top")) topLine();
    if (has("share")) wireShare();
    if (has("bar")) bar();
    if (has("home")) homePrompt();
    hideNotice();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot); else boot();
})();
