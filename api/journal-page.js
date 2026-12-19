// One journal entry, rendered on the server.
//
// The index at /journal fetches its list in the browser, which is fine for a
// shelf. An individual entry must not: it needs a real title, a real
// description and real words in the HTML the moment a crawler or a messaging
// app asks for it, or the journal is invisible to search and looks empty when
// anyone shares a link. So this route builds the page whole, from the store,
// on request, and Vercel caches it at the edge for a minute.
//
// Reached through a rewrite in vercel.json: /journal/<slug> lands here.
import { kv, kvReady } from "./_kv.js";
import { render } from "./journal.js";

const SITE = "https://noorcodex.com";

const esc = s => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const slugify = s => String(s || "").toLowerCase()
  .replace(/[‘’']/g, "").replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "").slice(0, 70);

/* The masthead's mark, the same one the library draws everywhere (api/page.js). */
const ROSETTE = '<svg viewBox="0 0 28 28" width="36" height="36" aria-hidden="true"><polygon points="14,1.8 15.97,6.66 20.1,3.43 19.37,8.63 24.57,7.9 21.34,12.03 26.2,14 21.34,15.97 24.57,20.1 19.37,19.37 20.1,24.57 15.97,21.34 14,26.2 12.03,21.34 7.9,24.57 8.63,19.37 3.43,20.1 6.66,15.97 1.8,14 6.66,12.03 3.43,7.9 8.63,8.63 7.9,3.43 12.03,6.66" fill="#d8f1ec" stroke="#006863" stroke-width="1.3" stroke-linejoin="round"/><circle cx="14" cy="14" r="6.3" fill="none" stroke="#006863" stroke-width=".9"/><polygon points="14,9.6 14.8,12.06 17.11,10.89 15.94,13.2 18.4,14 15.94,14.8 17.11,17.11 14.8,15.94 14,18.4 13.2,15.94 10.89,17.11 12.06,14.8 9.6,14 12.06,13.2 10.89,10.89 13.2,12.06" fill="#006863"/></svg>';

/* December 2026, Atlas: a journal entry is a public page like any other, so it
   wears the shell: the masthead (the brand, and the language and menu doors
   that noor-fx.js adds), the dock, the Atlas page ground. The look of the entry
   itself lives in assets/journal.css (the vocabulary of the notebook) and in
   assets/atlas.css under body.jpub (what turns it into an Atlas card). What
   this used to carry here, a parchment ground, a gold mark and gold links in a
   <style> block, is gone; nothing on the page is a colour of its own now. */
function page({ title, desc, canonical, body, status }) {
  return `<!DOCTYPE html>
<html lang="en" data-n2="">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<meta name="theme-color" content="#EDF5F5"/>
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"/>
<link rel="canonical" href="${esc(canonical)}"/>
<meta property="og:type" content="article"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(desc)}"/>
<meta property="og:url" content="${esc(canonical)}"/>
<meta property="og:site_name" content="NOOR Codex of Light"/>
<meta name="twitter:card" content="summary_large_image"/>
<link rel="icon" href="/assets/icon-192.png"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=DM+Sans:wght@400;500;600;700&family=Literata:opsz,wght@7..72,400;7..72,500;7..72,600&display=swap"/>
<link rel="stylesheet" href="/assets/noor2.css?v=18"/>
<link rel="stylesheet" href="/assets/journal.css?v=90"/>
<link rel="stylesheet" href="/assets/atlas.css?v=18"/>
<script src="/assets/noor2.js?v=18" defer></script>
<script src="/noor-fx.js?v=18" defer></script>
</head>
<body class="atlas jpub">
<header class="n2-top">
<a class="n2-brand" href="/">${ROSETTE}<span class="n2-bt"><b>NOOR</b><span class="n2-en">Codex of Light</span></span></a>
</header>
<div class="jwrap">
<div class="jtop">
  <a class="jto" href="/journal">The Journal</a>
</div>
${body}
<footer class="n2-foot jfooter">
  <p><a href="/journal">All entries</a> &middot; <a href="/">The Codex</a> &middot;
     <a href="/journal-rules">How replies are handled</a> &middot; <a href="/donate">Keep it lit</a></p>
  <p class="jfnote">Opinion, offered openly. The teaching rooms of the Codex carry their evidence; this one carries a name.</p>
</footer>
</div>
</body>
</html>`;
}

function notFound(res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(404).send(page({
    title: "That entry is not here · The Guardian's Journal",
    desc: "This journal entry could not be found.",
    canonical: SITE + "/journal",
    body: `<div class="jhead"><p class="jorn">The Guardian&rsquo;s Journal</p>
<h1>That entry is not here</h1>
<p class="jsub">It may have been renamed, or it may never have existed. The shelf itself is one step away.</p>
<p class="jgo"><a href="/journal">Open the journal &rarr;</a></p></div>`
  }));
}

export default async function handler(req, res) {
  const slug = slugify((req.query && req.query.slug) || "");
  if (!slug || !kvReady()) return notFound(res);

  let entry = null, comments = [], repliesOpen = true;
  try {
    const id = (await kv([["GET", "nj:slug:" + slug]]))[0];
    if (!id) return notFound(res);
    const raw = (await kv([["GET", "nj:e:" + id]]))[0];
    if (!raw) return notFound(res);
    entry = JSON.parse(raw);
    if (entry.status !== "published") return notFound(res);
    const rows = (await kv([["LRANGE", "nj:c:" + id, "0", "400"]]))[0] || [];
    /* only what a person approved, and in the order the section earns:
       substance first, then what readers thought, then the clock */
    comments = rows.map(r => { try { return JSON.parse(r); } catch { return null; } })
      .filter(Boolean).filter(c => c.state === "approved")
      .sort((a, b) => (b.rank || 0) - (a.rank || 0) || (b.votes || 0) - (a.votes || 0) ||
                      String(b.at).localeCompare(String(a.at)));
    /* the section's own switches: the journal can be closed without touching
       the Codex, and replies can be closed without hiding the writing */
    const set = (await kv([["GET", "nb:settings"]]))[0];
    if (set) {
      try {
        const o = JSON.parse(set);
        if (o["journal.on"] === false) return notFound(res);
        if (o["journal.replies"] === false) { comments = []; repliesOpen = false; }
      } catch {}
    }
  } catch { return notFound(res); }

  const when = (() => {
    try { return new Date(entry.at).toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" }); }
    catch { return String(entry.at || "").slice(0, 10); }
  })();
  const mins = Math.max(1, Math.round((entry.words || 0) / 220));
  const desc = entry.dek || String(entry.body || "").replace(/\s+/g, " ").slice(0, 180);

  const commentHtml = comments.length
    ? comments.map(c => `<div class="jc"><p class="jw"><b>${esc(c.name)}</b> &middot; ${esc(String(c.at || "").slice(0, 10))}` +
        (c.rank >= 7 ? ` &middot; <span class="jworth">worth reading</span>` : "") +
        `</p><p>${esc(c.body)}</p>` +
        `<p class="jw jvote"><button class="jup" data-cid="${esc(c.cid)}" type="button" aria-label="This reply helped">&#9650; <span>${c.votes || 0}</span></button></p></div>`).join("")
    : `<p class="jsay jnone">No replies yet. Yours would be the first.</p>`;

  const jsonld = {
    "@context": "https://schema.org", "@type": "BlogPosting",
    headline: entry.title, description: desc,
    datePublished: entry.at, dateModified: entry.edited || entry.at,
    url: SITE + "/journal/" + entry.slug,
    isPartOf: { "@type": "Blog", name: "The Guardian's Journal", url: SITE + "/journal" },
    publisher: { "@type": "Organization", name: "NOOR Codex of Light", url: SITE }
  };

  const body = `
<div class="jback"><a href="/journal">&larr; All entries</a></div>
<article class="jpage">
  <p class="jmeta">${esc(when)} &middot; ${mins} min</p>
  <h1>${esc(entry.title)}</h1>
  ${entry.dek ? `<p class="jdek">${esc(entry.dek)}</p>` : ""}
  <p class="jsealrow">
    <span class="jseal"><i aria-hidden="true">&#1606;</i><span>One reader&rsquo;s opinion, not a ruling</span></span>
  </p>
  <div class="jbody">${render(entry.body)}</div>
  <p class="jend" aria-hidden="true">&#10022;</p>
</article>

<section class="jtalk">
  <h2>Replies</h2>
  ${!repliesOpen ? `<p class="jnote">Replies are closed on the journal at the moment. The writing stays where it is.</p>` : `
  <p class="jnote">This journal exists to be corrected. If you know the material properly and I have got something wrong, say so plainly and bring the reference: that is the most useful thing anyone can do here. Disagreement is never refused for being disagreement. Every reply is read by a person before it appears, which takes a little time, and an address is required so that I can tell you when I answer. Your address is never shown, never sold, and never given to anyone. <a href="/journal-rules">The full rules &rarr;</a></p>
  <form class="jform" id="jf">
    <input id="jn" maxlength="40" placeholder="Your name, or leave it blank" autocomplete="off"/>
    <input id="je" type="email" maxlength="120" placeholder="Your email, never shown to anyone" autocomplete="email" required/>
    <textarea id="jb" maxlength="4000" placeholder="Say what you think. If I am wrong, name the error and bring the evidence." required></textarea>
    <div class="jrow">
      <button class="jsend" type="submit">Send the reply</button>
      <span class="jsay" id="js"></span>
    </div>
  </form>
  <div class="jcs" id="jcs">${commentHtml}</div>`}
</section>

<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<script>
${!repliesOpen ? "" : `(function(){
  var SLUG=${JSON.stringify(entry.slug)};
  var f=document.getElementById("jf"), n=document.getElementById("jn"), em=document.getElementById("je"),
      b=document.getElementById("jb"), s=document.getElementById("js"), box=document.getElementById("jcs");
  /* a vote lifts a reply; there is deliberately no way to bury one */
  document.addEventListener("click", function(ev){
    var u = ev.target.closest && ev.target.closest(".jup");
    if(!u) return;
    u.disabled = true;
    fetch("/api/journal",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"vote",slug:SLUG,cid:u.dataset.cid})})
      .then(function(r){return r.json()})
      .then(function(j){ if(j&&j.ok&&j.votes!==undefined){ u.querySelector("span").textContent=j.votes; } })
      .catch(function(){ u.disabled=false; });
  });
  function esc(x){return String(x==null?"":x).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  f.addEventListener("submit", function(ev){
    ev.preventDefault();
    var text=(b.value||"").trim();
    if(text.length<2){ s.textContent="Write a little more first."; return; }
    if(!/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test((em.value||"").trim())){ s.textContent="An address is needed so I can tell you when I answer. It is never shown."; return; }
    var btn=f.querySelector("button"); btn.disabled=true; s.textContent="Sending\\u2026";
    fetch("/api/journal",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"comment",slug:SLUG,name:n.value,email:em.value,body:text})})
      .then(function(r){return r.json()})
      .then(function(j){
        btn.disabled=false;
        if(!j||!j.ok){
          s.textContent = (j&&j.reason==="email") ? "That address does not look right."
            : (j&&j.reason==="closed") ? "Replies are closed on this journal at the moment."
            : "That did not go through. Try again in a moment.";
          return;
        }
        b.value="";
        s.textContent="Received. I read every reply myself before it appears, so give it a little time. If you have corrected me, you will hear back at that address.";
      })
      .catch(function(){ btn.disabled=false; s.textContent="No connection just now."; });
  });
})();`}
</script>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=600");
  return res.status(200).send(page({
    title: entry.title + " · The Guardian's Journal",
    desc, canonical: SITE + "/journal/" + entry.slug, body
  }));
}
