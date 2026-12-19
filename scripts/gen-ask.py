#!/usr/bin/env python3
# Writes ask.html from assets/questions.json (its 51 questions, in order)
# and the Atlas parts. The head and the footer are the page's own, kept.
import json, re, html
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
old = open(R + 'ask.html', encoding='utf-8').read()
Q = json.load(open(R + 'assets/questions.json', encoding='utf-8'))['q']
N = len(Q)
esc = lambda s: html.escape(s, quote=True)
# the eight topics, by position in questions.json (the preview's grouping)
G = [('New to Islam', 0, 6, 'cover-story', '#2b5c9e'), ('The Qur\u2019an and Sunnah', 6, 11, 'cover-quran', '#0b5a63'),
     ('Prayer, fasting and Hajj', 11, 23, 'cover-worship', '#b4562a'), ('Halal, haram and daily life', 23, 31, 'cover-daily', '#2f7d4f'),
     ('Mercy, fate and du\u2019a', 31, 35, 'cover-house', '#b0503a'), ('Angels, jinn and the unseen', 35, 39, 'cover-belief', '#4a3c9a'),
     ('Death and the life to come', 39, 44, 'cover-children', '#1e74d6'), ('Prophets, schools and differences', 44, 51, 'cover-lookup', '#8b3a6f')]
assert G[-1][2] == N, N
CV = '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'
SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.3"/><path d="M15.4 15.4 20.5 20.5"/></svg>'
groups = []
for name, a, b, cover, col in G:
    lis = []
    for i in range(a, b):
        q = Q[i]
        lis.append('<li data-i="%d" data-cover="%s"%s><a class="ask-q" href="%s"><i class="x-dot" style="--c:%s"></i><span>%s</span>%s</a></li>'
                   % (i, cover, ' class="qx"' if i - a > 2 and b - a > 3 else '', esc(q['u']), col, esc(q['q']), CV))
    # a topic with more than three questions shows three and says "Show all n" (script)
    lis = [l.replace('<li data-i', '<li data-i', 1) for l in lis]
    groups.append('<section class="ask-g%s" data-n="%d">\n<div class="x-sect"><img class="x-sthumb" src="/assets/atlas/%s.webp" alt="" width="44" height="44" loading="lazy" decoding="async"/><div><h2 class="x-h2">%s</h2><small>%d questions</small></div></div>\n<ul class="x-list">%s</ul>\n</section>'
                  % ('' if b - a > 3 else ' open', b - a, cover, esc(name), b - a, '\n'.join(lis)))
# the default question of the day (the script replaces it by the date): the first with an answer
f = next(i for i, q in enumerate(Q) if q.get('m'))
fg = next(g for g in G if g[1] <= f < g[2])
feat = ('<article class="x-card ask-feat" data-feat><img class="x-media" src="/assets/atlas/%s.webp" alt="" width="900" height="900" decoding="async"/><div class="x-cb">'
        '<span class="x-kicker">Question of the day</span><h2 class="x-h2" data-feat-q>%s</h2><p class="x-body x-clamp2" data-feat-a>%s</p>'
        '<a class="x-btn" href="%s" data-feat-go>Read the answer <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.5l6.5 6.5-6.5 6.5"/></svg></a></div></article>'
        % (fg[3], esc(Q[f]['q']), esc(Q[f]['m']), esc(Q[f]['u'])))
head = old[:old.index('<link rel="icon" type="image/svg+xml"')]
head = head.replace('<meta name="theme-color" content="#04060F"/>', '<meta name="theme-color" content="#EDF5F5"/>')
head = head.replace('data-n2="night reveal top bar"', 'data-n2="top share bar"')
tail_head = '''<link rel="icon" type="image/svg+xml" href="/assets/brand/mark.svg"/>
<link rel="icon" href="/assets/brand/mark-32.png" sizes="32x32"/>
<link rel="apple-touch-icon" href="/assets/brand/mark-180.png"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=Amiri+Quran&family=DM+Sans:wght@400;500;600;700&family=Literata:opsz,wght@7..72,400;7..72,500;7..72,600&display=swap"/>
<link rel="stylesheet" href="/assets/noor2.css?v=17"/>
<link rel="stylesheet" href="/assets/noor-ask.css?v=4"/>
<link rel="stylesheet" href="/assets/atlas.css?v=17"/>
<script>document.documentElement.classList.add("ask-js")</script>
<script src="/assets/noor2.js?v=17" defer></script>
<script src="/noor-fx.js?v=17" defer></script>
<script src="/assets/noor-text.js?v=87" defer></script>
<script src="/assets/noor-search.js" defer></script>
<script src="/assets/noor-ask.js?v=4" defer></script>
</head>
<body class="atlas">
'''
rosette = re.search(r'<a class="n2-brand".*?</a>', open(R + 'index.html', encoding='utf-8').read(), re.S).group(0)
body = '''<header class="n2-top">
  %s
</header>

<main class="n2-main x-main" id="n2-content">
<!-- Every question the library can answer, and the field that answers the rest.
     The questions ship as links, grouped by topic: with no JavaScript this page
     is a plain index of %d questions and the rooms that answer them.
     assets/noor-ask.js turns each into an answer that opens in place, lifted
     verbatim out of its room by scripts/build-questions.py, and picks the
     question of the day from the date. Written by a generator from
     assets/questions.json, so the count and the list cannot drift. -->
<div class="ask-page" data-noor-ask-page>
<h1 class="x-display">Ask</h1>
<p class="x-body ask-sub">The whole religion in one library, free and complete, and every answer carries the source it came from. Ask in your own words.</p>
<p class="x-small ask-count">%d answers to the questions people ask most.</p>
<div class="ask-top" data-noor-ask>
<form class="x-search ask-field" role="search" action="/ask" method="get">
%s
<label class="notranslate" for="ask-in" hidden>Ask anything</label>
<input id="ask-in" name="q" type="search" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Ask anything, or type a word\u2026"/>
</form>
<p class="ask-sr notranslate" data-ask-live aria-live="polite" role="status"></p>
<ul class="ask-list" data-ask-list></ul>
</div>
<div class="ask-browse" data-ask-browse>
%s
<div class="x-chips ask-chips" data-ask-chips role="group" aria-label="Pick a starting point"></div>
<div class="ask-groups">
%s
</div>
<p class="ask-links"><a class="x-btn soft" href="/dictionary">All 523 words</a><a class="x-btn soft" href="/">The whole library</a></p>
</div>
</div>
</main>

<footer class="n2-foot">
<p data-i18n="footer.note">NOOR is free for everyone, forever. No ads, no trackers, no account.</p>
<p><a href="/feedback">A question that isn't here?</a> Tell us and it will be.</p>
</footer>
''' % (rosette, N, N, SEARCH, feat, '\n'.join(groups))
script = old[old.index('<script>\n/* Arriving with the question'):]
open(R + 'ask.html', 'w', encoding='utf-8').write(head + tail_head + body + '\n' + script)
print('ask.html', N, 'questions')
