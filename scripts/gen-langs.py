#!/usr/bin/env python3
# NOOR · gen-langs.py · the twenty one language front doors, in Atlas
# ---------------------------------------------------------------------------
# December 2026. Until now these pages (ar/index.html ... zh/index.html) had no
# generator: each was a hand kept file of about 6.5 KB, authored on the night
# (dark hero, gold) and carrying its own <style>. This writes them from one
# template in the Atlas system: the masthead, one content card (a painted
# picture, the name, the title, the page's own words) and the rooms as one white
# list, the give button, the language row as the footer, and the dock, which
# assets/noor2.js draws.
#
# The words are not written here. They live in i18n/landing-pages.json, one
# record per language, harvested once from the pages at commit 9bae95e (the
# state before this batch) by `python3 scripts/gen-langs.py --harvest DIR`,
# where DIR holds <code>/index.html in the old shape. Not one word was
# retranslated: harvest copies the text of each element as it stood, and the
# check at the end of a run (--check) compares the visible words of every page
# with the record.
#
#   python3 scripts/gen-langs.py            write the 21 pages
#   python3 scripts/gen-langs.py --check    write nothing; exit 1 if a page on disk differs
#   python3 scripts/gen-langs.py --harvest DIR   rebuild i18n/landing-pages.json from old pages
#
# What broke before: the old pages loaded no shell sheet, so the masthead never
# appeared on them (noor-fx.js only draws one for a room with #site-header) and
# the dock arrived late and unstyled; the language row sat unstyled on parchment.
# ---------------------------------------------------------------------------
import html, json, os, re, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/"
DATA = R + "i18n/landing-pages.json"
V = "18"          # noor2.css / noor2.js, the shell's number (api/page.js V)
AV = "18"         # atlas.css
ARAB = {"ar", "fa", "prs", "ps", "ur", "pa"}   # languages written in the Arabic script
CJK = {"zh", "ja", "ko"}

def esc(s):
    return html.escape(s, quote=False)

def attr(s):
    return html.escape(s, quote=True)

# ---------------------------------------------------------------- harvest
def between(src, a, b):
    i = src.index(a) + len(a)
    return src[i:src.index(b, i)]

def harvest(folder):
    out = {}
    for code in sorted(os.listdir(folder)):
        p = os.path.join(folder, code, "index.html")
        if not os.path.isfile(p):
            continue
        s = open(p, encoding="utf-8").read()
        un = html.unescape
        rec = {
            "lang": code,
            "dir": re.search(r'<html lang="[^"]+" dir="(\w+)"', s).group(1),
            "title": un(re.search(r"<title>(.*?)</title>", s).group(1)),
            "desc": un(re.search(r'<meta name="description" content="(.*?)"/>', s).group(1)),
            "ogtitle": un(re.search(r'<meta property="og:title" content="(.*?)"/>', s).group(1)),
            "ogdesc": un(re.search(r'<meta property="og:description" content="(.*?)"/>', s).group(1)),
            "canonical": re.search(r'<link rel="canonical" href="(.*?)"/>', s).group(1),
            "alternates": re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/>', s),
            "statusbar": "apple-mobile-web-app-status-bar-style" in s,
            "word": un(re.search(r'<div class="ar" translate="no">(.*?)</div>', s).group(1)),
            "h1": un(re.search(r"<h1>(.*?)</h1>", s).group(1)),
            "sub": un(re.search(r'<div class="hero">.*?<p>(.*?)</p>\s*</div>', s, re.S).group(1)),
            "paras": [un(x) for x in re.findall(r"<p>(.*?)</p>", between(s, "<main>", '<div class="rooms">'))],
            "rooms": [[a, un(t), "give" in c] for (a, c, t) in re.findall(r'<a href="([^"]+)"(?: class="([^"]*)")?>(.*?)</a>', between(s, '<div class="rooms">', "</main>"))],
            "langs": re.search(r'<div class="langs">(.*?)</div>\s*</body>', s, re.S).group(1),
        }
        out[code] = rec
    json.dump(out, open(DATA, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(DATA, "a").write("\n")
    print("harvested", len(out), "pages ->", DATA)

# ---------------------------------------------------------------- the page
def brand():
    s = open(R + "index.html", encoding="utf-8").read()
    return re.search(r'<a class="n2-brand".*?</a>', s, re.S).group(0)

def page(rec, BRAND):
    c = rec["lang"]
    arab = c in ARAB
    cls = "atlas lg" + (" lg-arab" if arab else "") + (" lg-cjk" if c in CJK else "")
    # the name above the title: the Arabic word is Arabic; 光 and 빛 are the page's own word in its own script
    wl = "ar" if re.search(r"[\u0600-\u06FF]", rec["word"]) else c
    alts = "\n".join('<link rel="alternate" hreflang="%s" href="%s"/>' % (a, h) for a, h in rec["alternates"])
    sb = '<meta name="apple-mobile-web-app-status-bar-style" content="default"/>\n' if rec["statusbar"] else ""
    rows = []
    give = ""
    for href, text, is_give in rec["rooms"]:
        if is_give:
            give = '<a class="x-btn wide lg-give" href="%s">%s</a>' % (attr(href), esc(text))
        else:
            rows.append('<li><a class="x-row" href="%s"><span class="x-rt"><b>%s</b></span><i class="x-end" aria-hidden="true"></i></a></li>' % (attr(href), esc(text)))
    paras = "\n".join('<p class="x-p">%s</p>' % esc(p) for p in rec["paras"])
    # 19 December 2026 (batch H): the door's old tagline and its sentence about
    # who carries the house made two claims the owner has said are untrue (a
    # promise of no end, and that the readers' gifts carry the house). Until a true
    # translation exists those sentences are the corrected English, marked
    # lang="en" dir="ltr" so a right to left page sets them cleanly on the left
    # and a screen reader switches voice. sub_en and paras_en in the record
    # say which lines are English; the rest stay in the page's own language.
    paras += "".join('\n<p class="x-p" lang="en" dir="ltr">%s</p>' % esc(p) for p in rec.get("paras_en", []))
    sub_att = ' lang="en" dir="ltr"' if rec.get("sub_en") else ""
    return f'''<!DOCTYPE html>
<html lang="{c}" dir="{rec["dir"]}" data-n2="">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"/>
<meta name="theme-color" content="#EDF5F5"/>
<link rel="icon" type="image/svg+xml" href="/assets/brand/mark.svg"/>
<link rel="apple-touch-icon" href="/assets/brand/mark-180.png"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="mobile-web-app-capable" content="yes"/>
{sb}<meta name="apple-mobile-web-app-title" content="NOOR"/>
<title>{esc(rec["title"])}</title>
<meta name="description" content="{attr(rec["desc"])}"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="NOOR · Codex of Light"/>
<meta property="og:title" content="{attr(rec["ogtitle"])}"/>
<meta property="og:description" content="{attr(rec["ogdesc"])}"/>
<meta property="og:image" content="https://noorcodex.com/assets/brand/og.png"/>
<meta name="twitter:card" content="summary_large_image"/>
<link rel="canonical" href="{rec["canonical"]}"/>
{alts}
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=DM+Sans:wght@400;500;600;700&display=swap"/>
<link rel="stylesheet" href="/assets/noor2.css?v={V}"/>
<link rel="stylesheet" href="/assets/atlas.css?v={AV}"/>
<script src="/assets/noor2.js?v={V}" defer></script>
<script src="/noor-fx.js?v=18" defer></script>
<link rel="stylesheet" href="/assets/noor-ramadan.css?v=2"/>
<script src="/assets/noor-hijri.js?v=1" defer></script>
<script src="/assets/noor-ramadan.js?v=1" defer></script>
<script src="/assets/noor-overrides.js?v=1" defer></script>
<script src="/assets/noor-text.js?v=87" defer></script>
<link rel="stylesheet" href="/assets/noor-rtl.css?v=77"/>
<script src="/assets/noor-search.js?v=79" defer></script>
<script src="/sponsor.js?v=86" defer></script>
<script src="/assets/noor-anime.js?v=1" defer></script>
</head>
<body class="{cls}">
<header class="n2-top">
{BRAND}
</header>
<main class="n2-main x-main" id="n2-content" tabindex="-1">
<div class="x-col">
<article class="x-card lg-card">
<img class="x-media lg-pic" src="/assets/atlas/path-panorama.webp" alt="" width="1536" height="1024" decoding="async"/>
<div class="x-cb">
<p class="lg-name" lang="{wl}" translate="no">{esc(rec["word"])}</p>
<h1 class="x-title">{esc(rec["h1"])}</h1>
<p class="x-body lg-sub"{sub_att}>{esc(rec["sub"])}</p>
{paras}
</div>
</article>
<ul class="x-list lg-rooms">
{chr(10).join(rows)}
</ul>
{give}
</div>
</main>
<footer class="n2-foot hm-foot lg-foot">
<nav aria-label="Languages" class="hm-langs langs lg-langs">{rec["langs"]}</nav>
</footer>
</body>
</html>
'''

def main():
    a = sys.argv[1:]
    if a[:1] == ["--harvest"]:
        return harvest(a[1])
    data = json.load(open(DATA, encoding="utf-8"))
    B = brand()
    bad = 0
    for code, rec in data.items():
        out = page(rec, B)
        p = R + code + "/index.html"
        if a[:1] == ["--check"]:
            if not os.path.isfile(p) or open(p, encoding="utf-8").read() != out:
                print("differs:", p); bad += 1
        else:
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, "w", encoding="utf-8").write(out)
    print(("checked " if a[:1] == ["--check"] else "wrote ") + str(len(data)) + " pages" + (", %d differ" % bad if bad else ""))
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
