#!/usr/bin/env python3
"""Cache busters: one number per file, the same on every page and every generator.

   A page asks for /assets/atlas.css?v=18 and a service worker keeps what it was
   given under that exact address. When one page asks for ?v=15 and another ?v=16
   the same file is fetched and kept twice, and a visitor can be handed the new
   stylesheet with the old script. This prints every asset that is asked for with
   more than one ?v= across the public pages and the generators that write them,
   and exits non zero if there is any. It also checks the shell's number, which
   lives in constants (api/page.js, noor-fx.js and the generators), against the
   one on the pages, and that every address sw.js precaches is asked for by that
   exact address somewhere (a precache entry no page asks for is a wasted fetch).

   Usage: python3 scripts/check-versions.py"""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ("tests/", "tools/", "build/", "node/", "node_modules/", ".build-src/", "i18n/", ".github/")


def files():
    out = subprocess.check_output(["git", "ls-files"], cwd=ROOT).decode().split("\n")
    for f in out:
        if not f or f.startswith(SKIP) or os.path.basename(f).startswith("admin"):
            continue
        if f.endswith((".html", ".py", ".js", ".mjs")) and f != "sw.js":
            yield f


def main():
    ask = {}                                   # asset -> {version: [files]}
    for f in files():
        try:
            t = open(os.path.join(ROOT, f), encoding="utf8").read()
        except Exception:
            continue
        for m in re.finditer(r'([A-Za-z0-9_./-]+\.(?:css|js))\?v=(\d+)', t):
            a = m.group(1).lstrip("/")
            if a.startswith("assets/") or "/" not in a:
                ask.setdefault(a.split("/")[-1] if False else a, {}).setdefault(m.group(2), []).append(f)
    bad = 0
    for a in sorted(ask):
        vs = ask[a]
        if len(vs) > 1:
            bad += 1
            print("MORE THAN ONE ?v=  %s  %s" % (a, "  ".join("v=%s x%d" % (v, len(fs)) for v, fs in sorted(vs.items()))))
            for v, fs in sorted(vs.items()):
                print("    v=%s e.g. %s" % (v, ", ".join(sorted(set(fs))[:3])))
    # the shell's number, in the places that hold it as a constant
    consts = {}
    for f, pat in (("api/page.js", r'const V = "(\d+)"'), ("noor-fx.js", r'var V = "(\d+)"'),
                   ("scripts/gen-langs.py", r'\nV = "(\d+)"'), ("scripts/gen-langs.py", r'\nAV = "(\d+)"'),
                   ("scripts/gen-dictionary.py", r'\nV = "(\d+)"'), ("scripts/oldrooms.py", r'\nV = "(\d+)"'),
                   ("scripts/room.py", r'\nV = "(\d+)"')):
        m = re.search(pat, open(os.path.join(ROOT, f), encoding="utf8").read())
        consts[f + " " + pat.split(" ")[0].strip("\\n")] = m.group(1) if m else None
    shell = set(consts.values())
    page_v = set(ask.get("assets/noor2.css", {}).keys())
    if len(shell) != 1 or None in shell or page_v != shell:
        bad += 1
        print("THE SHELL NUMBER DISAGREES  constants=%s  noor2.css on pages=%s" % (consts, sorted(page_v)))
    # atlas.css and atlas-rooms.css have a number of their own (AV), written by api/page.js, gen-langs.py,
    # gen-dictionary.py and oldrooms.py; it must be the one the pages ask for
    av = {}
    for f, pat in (("api/page.js", r'const AV = "(\d+)"'), ("scripts/gen-langs.py", r'\nAV = "(\d+)"'),
                   ("scripts/gen-dictionary.py", r'\nAV = "(\d+)"'), ("scripts/oldrooms.py", r'\nAV = "(\d+)"')):
        m = re.search(pat, open(os.path.join(ROOT, f), encoding="utf8").read())
        av[f] = m.group(1) if m else None
    atlas_pages = set(ask.get("assets/atlas.css", {}).keys()) | set(ask.get("assets/atlas-rooms.css", {}).keys()) | set(ask.get("assets/atlas-legible.css", {}).keys())
    if len(set(av.values())) != 1 or None in av.values() or atlas_pages != set(av.values()):
        bad += 1
        print("THE ATLAS NUMBER DISAGREES  constants=%s  atlas sheets on pages=%s" % (av, sorted(atlas_pages)))
    # the precache list: each ?v= entry must be an address some page asks for
    sw = open(os.path.join(ROOT, "sw.js"), encoding="utf8").read()
    for u in re.findall(r'"(/[^"]+\?v=\d+)"', sw):
        a, v = u.lstrip("/").split("?v=")
        if v not in ask.get(a, {}):
            bad += 1
            print("sw.js PRECACHES %s but no page asks for that version (%s)" % (u, sorted(ask.get(a, {}))))
    print("%d assets asked for with a ?v=, %d problems" % (len(ask), bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
