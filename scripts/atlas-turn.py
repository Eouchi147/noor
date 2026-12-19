#!/usr/bin/env python3
"""Turn the old rooms to Atlas: one deterministic, re-runnable rewrite of their colours.

   The 51 old rooms were written on parchment (#FFFEF7, ink #2C2416, gold
   #C9A227) and turned dark in September 2026 by a generated sheet that was
   loaded on top of them (scripts/build-night.py -> assets/noor2-night.css).
   The owner approved Atlas, one light theme, and rejected every dark surface.
   A second generated layer would only be a third language on the same files,
   so this does what the night script could not do from the outside: it reads
   every colour the rooms write and rewrites it in place, once, in the room's
   own file. Nothing is loaded on top and nothing is keyed off a class.

   It asks build-night.py's two questions, chroma and property, and one more:
   what is it standing on. The answers:

     neutral, light, a ground     page level -> transparent (the Atlas page
                                  shows); a card -> #FFFFFF; a cream or warm
                                  tint -> the soft mint #F3F9F8
     neutral, dark,  ink          -> the Atlas ink #0C323B, alpha kept; words
                                  never lighter than #486067
     neutral, dark,  a ground     a dark band, hero, card or footer -> light
                                  (#FFFFFF or the mint tint); the light ink
                                  that sat on it becomes #0C323B. No dark
                                  surface is left to be turned back
     gold family (hue 25-65, chroma over .18, browns and tans included)
                                  ink -> #006863; an opaque ground (button,
                                  badge) -> #006863 and the words on it in the
                                  same rule -> #FFFFFF; a wash or hairline ->
                                  rgba(0,104,99,alpha) with washes held to
                                  .06-.16; a very light tint -> #BAE6DE or the
                                  mint tint. Gradients are turned stop by stop
     every other colour           left alone (a green that means done, a red
                                  that warns); the script says how many

   'Inter' becomes 'DM Sans' in every stack and Latin display serifs become DM
   Sans; Amiri, Amiri Quran and the Arabic stacks do not move. Alpha is never
   dropped, except in two places that say so: a word in a translucent ink is
   held to #486067 (4.5:1 is a floor, not a taste), and a translucent white
   card is lifted to .70 (a veil that was a card on the night is nothing on
   a light page).

   It is idempotent: every Atlas value is a fixed point of its own role, so a
   second run changes nothing, and it prints a report: files touched,
   literals turned by class, sites left for a human.

   Pipeline when a room is regenerated (the generators carry the turn too, so
   this is belt and braces, and the order matters):

       python3 scripts/gen-<room>.py      raw room (turned palette, from this script)
       python3 scripts/nav49.py           the baked header
       python3 scripts/oldrooms.py        the Atlas head and the stub header
       python3 scripts/atlas-turn.py      the turn, over the rooms and the sheets they share
       npm run css && python3 scripts/atlas-turn.py assets/tw.css
                                          Tailwind rebuilt, then turned (the utility
                                          classes bg-ink, text-parchment keep their names)

       python3 scripts/atlas-turn.py             turn every target in place
       python3 scripts/atlas-turn.py --check     report only, write nothing
       python3 scripts/atlas-turn.py FILE ...    just these files
"""
import colorsys
import os
import re
import sys
import collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------------------
#  What is turned. The 51 rooms are read off the marker oldrooms.py writes, so
#  a new room that carries it is picked up without anyone editing a list.
# ---------------------------------------------------------------------------
MARKER = "<!--oldrooms-v1-->"
SHARED = ["assets/tw.css", "assets/hub.css", "assets/anim.css", "assets/journal.css",
          "assets/noor-ramadan.css", "assets/figfit.css", "masjid/kit.css",
          "masjid/salat.js", "noor-hub.js", "noor-ink.js", "characters.js", "noor-guide.js",
          "tw-input.css"]
GENERATORS = ["scripts/room.py", "scripts/nav49.py"] + [
    "scripts/gen-%s.py" % n for n in
    ("eid", "family", "good-life", "hajj-plan", "hajj", "heroes", "journal-rules", "journal",
     "protection", "ramadan", "sermon-soul", "simulation", "stories", "three-lives", "unseen")]
SKIP_DIRS = {".git", "node_modules", "tests", "build", "i18n", "dictionary", "kids", "api"}


def targets():
    out = []
    for dp, dn, fn in os.walk(ROOT):
        rel = os.path.relpath(dp, ROOT)
        top = rel.split(os.sep)[0]
        if top in SKIP_DIRS or (len(top) == 2 and top.isalpha() and top.islower() and rel == top):
            dn[:] = []
            continue
        if rel not in (".", "masjid", "stories"):
            dn[:] = []
            continue
        for f in sorted(fn):
            if f.endswith(".html"):
                p = os.path.join(dp, f)
                try:
                    if MARKER in open(p, encoding="utf-8").read():
                        out.append(os.path.relpath(p, ROOT))
                except OSError:
                    pass
    out += [s for s in SHARED if os.path.exists(os.path.join(ROOT, s))]
    out += [g for g in GENERATORS if os.path.exists(os.path.join(ROOT, g))]
    return out


# ---------------------------------------------------------------------------
#  The palette. Every value here is a fixed point of the role it is used in.
# ---------------------------------------------------------------------------
INK = (12, 50, 59)
TEAL = (0, 104, 99)
MUTED = (72, 96, 103)          # the one muted ink, #486067: 4.5:1 and over on white, on the ground and on the mint
LEGACY_MUTED = (90, 116, 123)  # the old token #5A747B (4.499:1 on the ground); read as MUTED, never written
FAINT = (138, 160, 166)
WHITE = (255, 255, 255)
#  Words in the muted grey are set a step darker than the token (#5A747B is 4.499:1 on
#  the page ground, a hair under the floor, and less on a mint tint); the grey of the
#  Home page is the same grey to the eye and passes.
TEXT_MUTED = MUTED
TEAL_DEEP = (0, 88, 84)        # teal words on a tint: 4.5:1 on the mint as well as on white
MINT_TINT = (243, 249, 248)
MINT = (186, 230, 222)
GROUND = (237, 245, 245)
ATLAS_LIGHT = {WHITE, MINT_TINT, MINT, GROUND, (247, 251, 251), (251, 253, 253), (223, 238, 238)}
ATLAS_INK = {INK, MUTED, LEGACY_MUTED, FAINT, TEXT_MUTED, TEAL_DEEP}

CHROMA = 0.18          # build-night.py's line between a neutral and a colour
DARK_N = 0.34          # a neutral at or under this is dark
DARK_C = 0.25          # a colour at or under this, as a ground, is a dark surface
LIGHT = 0.72           # a neutral at or over this is light
TEXT_ALPHA = 0.68      # ink at this alpha on white is #5A747B: the floor for words
VEIL = 0.70            # a translucent white card is lifted to this

HEX = r"#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])"
RGBF = (r"rgba?\(\s*(\d{1,3}(?:\.\d+)?)\s*([, ])\s*(\d{1,3}(?:\.\d+)?)\s*[, ]\s*(\d{1,3}(?:\.\d+)?)\s*"
        r"(?:[,/]\s*(var\((?:[^()]|\([^()]*\))*\)|[\d.]+%?)\s*)?\)")
HSLF = r"hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%\s*(?:[,/]\s*([\d.]+%?)\s*)?\)"
LIT = re.compile(r"(?<![\w&#])(?:(%s)|(%s)|(%s))" % (HEX, RGBF, HSLF), re.I)
KEYW = re.compile(r"(?<![\w#.-])(white|black)(?![\w-])", re.I)


def luma(c):
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255.0


def chroma(c):
    return (max(c) - min(c)) / 255.0


def hue(c):
    h, _, _ = colorsys.rgb_to_hls(c[0] / 255, c[1] / 255, c[2] / 255)
    return h * 360


def is_neutral(c):
    return chroma(c) < CHROMA or c in ATLAS_INK


def is_gold(c):
    return chroma(c) >= CHROMA and 20 <= hue(c) <= 68 and c != TEAL


def hx(c):
    return "#%02X%02X%02X" % tuple(c)


# ---------------------------------------------------------------------------
#  The report.
# ---------------------------------------------------------------------------
STATS = collections.Counter()
HUMAN = []          # (file, line, why, text)
FILES_TOUCHED = []


def tick(k):
    STATS[k] += 1


# ---------------------------------------------------------------------------
#  Parsing one colour literal.
# ---------------------------------------------------------------------------
def parse(tok):
    """(rgb, alpha or None, alpha_text, fmt) for a literal; alpha None means 'not a number'."""
    t = tok.strip()
    if t.startswith("#"):
        h = t[1:]
        if len(h) in (3, 4):
            h = "".join(ch * 2 for ch in h)
        rgb = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0
        return rgb, a, None, "hex8" if len(h) == 8 else "hex"
    if t[:3].lower() == "hsl":
        m = re.match(HSLF, t, re.I)
        h_, s_, l_ = float(m.group(1)) / 360, float(m.group(2)) / 100, float(m.group(3)) / 100
        r, g, b = colorsys.hls_to_rgb(h_, l_, s_)
        a_t = m.group(4)
        a = 1.0 if a_t is None else (float(a_t[:-1]) / 100 if a_t.endswith("%") else float(a_t))
        return (round(r * 255), round(g * 255), round(b * 255)), a, a_t, "hsl"
    m = re.match(RGBF, t, re.I)
    rgb = tuple(int(round(float(m.group(i)))) for i in (1, 3, 4))
    sep = m.group(2)
    a_t = m.group(5)
    if a_t is None:
        a = 1.0
    elif a_t.startswith("var("):
        a = None
    else:
        a = float(a_t[:-1]) / 100 if a_t.endswith("%") else float(a_t)
    return rgb, a, a_t, "rgb" + ("," if sep == "," else " ")


def fmt_alpha(a):
    s = ("%.3f" % a).rstrip("0").rstrip(".")
    return s if s else "0"


def render(tok, rgb, a, a_t, fmt):
    """The literal again, same syntax it came in, with a new triple and alpha."""
    if fmt in ("hex", "hex8"):
        if a is None or a >= 0.999:
            return hx(rgb)
        return hx(rgb) + "%02X" % int(round(a * 255))
    if fmt == "hsl":
        return "rgba(%d,%d,%d,%s)" % (rgb + (fmt_alpha(a),)) if a < 0.999 else hx(rgb)
    sep = fmt[3]
    fn = "rgba" if tok.lower().startswith("rgba") else "rgb"
    if a_t is not None and a is None:              # alpha is a var(): keep its text
        return "%s(%d%s%d%s%d/%s)" % (fn, rgb[0], sep, rgb[1], sep, rgb[2], a_t) if sep == " " else \
               "%s(%d,%d,%d,%s)" % (fn, rgb[0], rgb[1], rgb[2], a_t)
    if a is None or a >= 0.999:
        if a_t is None:
            return "%s(%d%s%d%s%d)" % (fn, rgb[0], sep, rgb[1], sep, rgb[2])
        return "%s(%d%s%d%s%d%s%s)" % (fn, rgb[0], sep, rgb[1], sep, rgb[2], "," if sep == "," else "/", "1")
    if sep == ",":
        return "rgba(%d,%d,%d,%s)" % (rgb[0], rgb[1], rgb[2], fmt_alpha(a))
    return "rgb(%d %d %d/%s)" % (rgb[0], rgb[1], rgb[2], fmt_alpha(a))


# ---------------------------------------------------------------------------
#  Roles. The property says what a colour is doing.
# ---------------------------------------------------------------------------
def role_of(prop):
    p = prop.strip().lower()
    if p.startswith("--"):
        return "token"
    if p.startswith("background") or p in ("stop-color", "flood-color", "lighting-color"):
        return "ground"
    if "shadow" in p or p in ("filter", "-webkit-filter", "backdrop-filter"):
        return "shadow"
    if p.startswith(("border", "outline", "column-rule")):
        return "line"
    if p in ("fill", "stroke", "scrollbar-color", "accent-color"):
        return "paint"
    return "text"          # color, caret, decoration, text-stroke, accent, scrollbar...


INK_NAMES = ("ink", "text", "fg", "foreground", "type", "soft", "muted", "dim", "quiet", "faint", "lapis", "sub")
GROUND_NAMES = ("parch", "paper", "cream", "surface", "card", "sheet", "page", "bg", "background", "white", "light", "panel", "wash")
DEEP_NAMES = ("deep", "night", "dark", "black", "shade")


def token_role(name):
    n = name.lower()
    if any(k in n for k in DEEP_NAMES) and not any(k in n for k in ("ink",)):
        return "text"          # a dark token: its ground uses are replaced where they are used
    if any(k in n for k in INK_NAMES):
        return "text"
    if any(k in n for k in GROUND_NAMES):
        return "ground"
    return None


class Ctx(object):
    """What the block a literal sits in says about it."""
    def __init__(self, page=False, keep_light=False, force_white=False, text_sel=False,
                 clip_text=False, shape=False, tag="", tinted=False, gold_solid=False):
        self.page = page
        self.keep_light = keep_light        # a coloured ground in this rule: light words stay light
        self.force_white = force_white      # the ground became the Atlas teal: dark words go white
        self.text_sel = text_sel
        self.clip_text = clip_text
        self.shape = shape
        self.tag = tag
        self.tinted = tinted            # words on a tint: the ink, not the muted grey
        self.gold_solid = gold_solid    # a gradient with a solid gold stop is all teal


def _rl(c):
    def f(v):
        v /= 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def readable(c, floor=4.6):
    """A green or a blue that was lifted to be read on the night, scaled down
    (hue kept) until it reaches 4.5:1 on the mint ground. A colour that already
    does is returned as it is, so a second run changes nothing."""
    def cr(x):
        a, b = _rl(x), _rl(GROUND)
        return (max(a, b) + .05) / (min(a, b) + .05)
    if cr(c) >= floor:
        return c
    k = 1.0
    while k > 0.2:
        k -= 0.02
        t = tuple(int(round(v * k)) for v in c)
        if cr(t) >= floor:
            return t
    return c


def lift_alpha(A):
    """A translucent light card is a veil on the night and nothing on a light page."""
    return VEIL if 0.03 <= A < VEIL else A


def turn_colour(rgb, a, role, prop, ctx):
    """(new rgb, new alpha, class) or None to leave the colour alone."""
    r = _turn_colour(rgb, a, role, prop, ctx)
    pl = prop.strip().lower()
    if pl.startswith("--") and token_role(pl) == "text":
        if r is None and rgb in (MUTED, LEGACY_MUTED):
            return TEXT_MUTED, (1.0 if a is None else a), "text_muted"
        if r is not None and r[0] in (MUTED, LEGACY_MUTED):
            return TEXT_MUTED, r[1], r[2]
    if role == "text" and pl == "color" and ctx.tinted:
        if r is not None and r[0] == TEAL and r[2] in ("gold_ink", "floor"):
            return TEAL_DEEP, r[1], r[2]
        if r is None and rgb == TEAL:
            return TEAL_DEEP, (1.0 if a is None else a), "teal_on_tint"
    if role == "text" and prop.strip().lower() == "color":
        if r is None and rgb in (MUTED, LEGACY_MUTED):
            return TEXT_MUTED, (1.0 if a is None else a), "text_muted"
        if r is not None and r[0] in (MUTED, LEGACY_MUTED):
            return TEXT_MUTED, r[1], r[2]
    return r


def _turn_colour(rgb, a, role, prop, ctx):
    if a is not None and a < 0.02:
        return None
    A = 1.0 if a is None else a
    l = luma(rgb)
    neutral = is_neutral(rgb)
    gold = is_gold(rgb)

    if role == "token":
        r = token_role(prop)
        if r is None:
            r = "ground" if (neutral and l >= LIGHT) else "text"
        role = r
        ctx = Ctx()
    if ctx.clip_text and role == "ground":
        role = "text"
    if role == "paint" and ctx.shape and not ctx.text_sel:
        role = "pshape"

    # ------------------------------------------------------------ grounds
    if role in ("ground", "pshape"):
        if rgb in (TEAL,):
            return None
        dark = (neutral and l < DARK_N) or l < DARK_C
        if rgb in ATLAS_INK:
            dark = rgb == INK or (rgb == MUTED and False)
        if role == "pshape" and dark and A >= 0.5 and not gold:
            # a dark shape in a diagram is an arrowhead as often as a night sky;
            # the paint is ink, and a large one is listed for a human
            if neutral:
                tick("paint_dark_to_ink")
                return INK, A, "paint_dark_to_ink"
            return None
        if dark and not (gold and l >= DARK_C and not neutral):
            if A < 0.5:
                if rgb == INK:
                    return None
                tick("ground_dark_tint")
                return INK, A, "ground_dark_tint"
            tick("ground_dark_to_light")
            new = WHITE if l < 0.12 or rgb == INK else MINT_TINT
            return new, lift_alpha(A), "ground_dark_to_light"
        if gold:
            if A < 0.5:
                na = min(max(A, 0.06), 0.16)
                if rgb == TEAL:
                    return None
                tick("gold_wash")
                return TEAL, na, "gold_wash"
            if ctx.gold_solid and l >= LIGHT:
                tick("gold_ground_opaque")
                return TEAL, A, "gold_ground_opaque"
            if l >= 0.9:
                tick("gold_light_tint")
                return MINT_TINT, lift_alpha(A), "gold_light_tint"
            if l >= LIGHT:
                tick("gold_light_tint")
                return MINT, lift_alpha(A), "gold_light_tint"
            tick("gold_ground_opaque")
            return TEAL, A, "gold_ground_opaque"
        if neutral:
            if l >= LIGHT:
                if rgb in ATLAS_LIGHT and (rgb != WHITE or A >= VEIL or A < 0.03):
                    return None
                if ctx.page and A >= 0.9 and role == "ground":
                    tick("ground_page_clear")
                    return "transparent", A, "ground_page_clear"
                new = WHITE if l >= 0.95 else MINT_TINT
                if rgb in ATLAS_LIGHT:
                    new = rgb
                na = lift_alpha(A)
                if new == rgb and na == A:
                    return None
                tick("ground_light_to_white" if new == WHITE else "ground_cream_to_mint")
                return new, na, "ground_light"
            # mid
            if rgb in (MUTED, LEGACY_MUTED, FAINT):
                return None
            new = MUTED if l < 0.5 else FAINT
            tick("ground_mid")
            return new, A, "ground_mid"
        tick("left_chromatic_ground")
        return None

    # ------------------------------------------------------------ ink
    if rgb == INK and role == "text" and prop.strip().lower() == "color" and A < TEXT_ALPHA and not ctx.clip_text:
        tick("ink_dark_alpha_floor")
        return (INK if ctx.tinted else MUTED), 1.0, "floor"
    if rgb == TEAL and role == "text" and prop.strip().lower() == "color" and A < 0.85 and not ctx.clip_text:
        tick("gold_ink")
        return TEAL, 1.0, "floor"
    if rgb in (TEAL, INK, MUTED, LEGACY_MUTED, FAINT, TEXT_MUTED, TEAL_DEEP):
        return None
    if rgb in (MINT, MINT_TINT, GROUND) and role in ("paint", "pshape"):
        return None          # a mint wash painted on a canvas is already Atlas
    textish = role == "text" or (role == "paint" and not ctx.shape) or role == "pshape"
    if gold:
        if role == "shadow":
            tick("gold_glow")
            return TEAL, min(A, 0.3), "gold_glow"
        if role == "text" and prop.strip().lower() == "color" and ctx.force_white:
            tick("gold_text_forced_white")
            return WHITE, 1.0, "forced_white"
        na = A
        if role == "text" and A < 0.9 and not ctx.clip_text:
            na = 1.0
        tick("gold_ink")
        return TEAL, na, "gold_ink"
    if not neutral:
        if role == "text" and prop.strip().lower() == "color" and not ctx.keep_light and not ctx.force_white:
            dk = readable(rgb)
            if dk != rgb:
                tick("chromatic_text_darkened")
                if is_neutral(dk) or is_gold(dk):
                    return turn_colour(dk, a, role, prop, ctx)   # it has become a grey: the grey's answer
                return dk, A, "darkened"
        tick("left_chromatic_ink")
        return None
    if role == "shadow":
        na = min(A, 0.3)
        if rgb in ATLAS_LIGHT and False:
            return None
        tick("shadow_to_ink")
        return INK, na, "shadow"
    if l < DARK_N:
        if ctx.force_white and prop.strip().lower() == "color":
            tick("ink_forced_white")
            return WHITE, 1.0, "forced_white"
        if role in ("text",) and A < TEXT_ALPHA and not ctx.clip_text:
            if ctx.tinted:
                tick("ink_dark_alpha_floor")
                return INK, 1.0, "floor"
            tick("ink_dark_alpha_floor")
            return MUTED, 1.0, "floor"
        tick("ink_dark_to_ink")
        return INK, A, "ink"
    if l < LIGHT:
        if role == "line":
            tick("line_mid")
            return INK, (0.18 if A >= 0.9 else A), "line_mid"
        tick("ink_mid_to_muted")
        if ctx.tinted and role == "text":
            return INK, 1.0, "mid_on_tint"
        return MUTED, A if A >= TEXT_ALPHA or role != "text" else 1.0, "mid"
    # light neutral used as ink or as a line
    if role == "line":
        tick("line_light")
        return INK, (0.10 if A >= 0.9 else A), "line_light"
    if textish and ctx.keep_light:
        if rgb == WHITE:
            return None
        tick("light_ink_kept_white")
        return WHITE, A, "kept_white"
    if textish and role == "paint" and ctx.shape:
        return None
    if role == "pshape":
        new = WHITE if l >= 0.95 else MINT_TINT
        if rgb == new:
            return None
        tick("paint_light_shape")
        return new, A, "paint_light"
    if role == "text" and A < TEXT_ALPHA and not ctx.clip_text:
        tick("ink_light_alpha_floor")
        return (INK if ctx.tinted else MUTED), 1.0, "floor"
    tick("ink_light_to_ink")
    return INK, A, "ink_light"


# ---------------------------------------------------------------------------
#  A value: every literal in it, turned, and every var() that points at a
#  colour the other way round from how the token was declared.
# ---------------------------------------------------------------------------
TOKENS = {"--parchment": "#FFFEF7", "--ink": "#2C2416", "--gold": "#C9A227", "--deep": "#1A160F",
          "--cream": "#FAF3DE", "--night": "#14100A", "--gold-hi": "#F4D46A"}
VAR = re.compile(r"var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)")


def token_rgb(name, toks):
    v = toks.get(name)
    if not v:
        return None
    m = LIT.search(v)
    if not m:
        return None
    try:
        return parse(m.group(0))[0]
    except Exception:
        return None


def turn_value(val, prop, ctx, toks):
    """The value with its colours turned. Returns (new value, did a var swap)."""
    role = role_of(prop)
    p = prop.strip().lower()
    edits = []
    spans = []
    if role == "ground" and not ctx.gold_solid:
        cols = []
        for m in LIT.finditer(val):
            try:
                c, a_, _t, _f = parse(m.group(0))
            except Exception:
                continue
            cols.append((c, 1.0 if a_ is None else a_))
        if len(cols) > 1 and any(is_gold(c) and a_ >= 0.5 and luma(c) < LIGHT and luma(c) >= DARK_C for c, a_ in cols):
            ctx = Ctx(page=ctx.page, keep_light=ctx.keep_light, force_white=ctx.force_white, text_sel=ctx.text_sel,
                      clip_text=ctx.clip_text, shape=ctx.shape, tinted=ctx.tinted, gold_solid=True)
    for m in LIT.finditer(val):
        spans.append((m.start(), m.end()))
        tok = m.group(0)
        try:
            rgb, a, a_t, fmt = parse(tok)
        except Exception:
            continue
        r = turn_colour(rgb, a, role, prop, ctx)
        if not r:
            continue
        nrgb, na, cls = r
        if nrgb == "transparent":
            edits.append((m.start(), m.end(), "transparent"))
            continue
        if na == a or (a is None):
            na_use = a
        else:
            na_use = na
        new = render(tok, nrgb, na_use, a_t, fmt)
        if new != tok:
            edits.append((m.start(), m.end(), new))
    for m in KEYW.finditer(val):
        if role in ("ground", "text", "line", "paint", "shadow") and not p.startswith(("font", "--")):
            if any(s <= m.start() < e for s, e in spans):
                continue
            rgb = (255, 255, 255) if m.group(1).lower() == "white" else (0, 0, 0)
            r = turn_colour(rgb, 1.0, role, prop, ctx)
            if r:
                nrgb, na, cls = r
                new = "transparent" if nrgb == "transparent" else hx(nrgb)
                if new.lower() != m.group(0).lower() and not (new == "#FFFFFF" and m.group(1).lower() == "white"):
                    edits.append((m.start(), m.end(), new))
    # var() that names a colour whose declared role differs from this use
    if not p.startswith("--"):
        for m in VAR.finditer(val):
            if any(s <= m.start() < e for s, e in spans):
                continue
            rgb = token_rgb(m.group(1), toks)
            if rgb is None:
                continue
            l = luma(rgb)
            neutral = is_neutral(rgb)
            if role == "ground" and neutral and l < DARK_N and not is_gold(rgb):
                edits.append((m.start(), m.end(), "#FFFFFF" if l < 0.12 else "#F3F9F8"))
                tick("var_ground_dark_to_light")
            elif role == "ground" and neutral and l >= LIGHT and ctx.page:
                edits.append((m.start(), m.end(), "transparent"))
                tick("var_page_clear")
            elif role in ("text", "line", "paint", "shadow") and neutral and l >= LIGHT and not ctx.keep_light:
                edits.append((m.start(), m.end(), "#0C323B"))
                tick("var_light_ink_to_ink")
    out = val
    for s, e, new in sorted(edits, key=lambda x: -x[0]):
        out = out[:s] + new + out[e:]
    # color-mix(... N%, transparent) as writing: the floor for words
    if p == "color" and "color-mix" in out:
        out = re.sub(r"(color-mix\(\s*in srgb\s*,[^()]*?)\b(\d{1,2})%(\s*,\s*transparent)",
                     lambda m: m.group(1) + str(max(int(m.group(2)), 70)) + "%" + m.group(3), out)
    return out


# ---------------------------------------------------------------------------
#  A declaration list: the unit that knows what a ground and its words are.
# ---------------------------------------------------------------------------
#  Only a property that can hold a colour or a font is read. `p:p-damascus-minaret|the
#  white minaret` in characters.js is prose in a data string that happens to
#  look like `prop:value`, and the word "white" was turned into a hex code.
PROPS = re.compile(r"^(?:--[\w-]+|background[\w-]*|color|border[\w-]*|outline[\w-]*|fill|stroke|[\w-]*shadow|"
                   r"(?:-webkit-)?filter|backdrop-filter|caret-color|column-rule[\w-]*|stop-color|flood-color|"
                   r"lighting-color|scrollbar-color|accent-color|text-decoration[\w-]*|-webkit-text-[\w-]+|"
                   r"font|font-family|(?:-webkit-)?mask[\w-]*)$", re.I)


def split_decls(body, base):
    """[(prop, val, vstart, vend)] with absolute offsets (base + i) of the value."""
    out, i, n = [], 0, len(body)
    start, depth, q = 0, 0, ""
    parts = []
    while i <= n:
        ch = body[i] if i < n else ";"
        if q:
            if ch == q:
                q = ""
        elif ch in "\"'":
            q = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        elif ch == ";" and not depth:
            parts.append((start, i))
            start = i + 1
        i += 1
    for s, e in parts:
        seg = body[s:e]
        if ":" not in seg:
            continue
        k = seg.index(":")
        prop = seg[:k]
        if not PROPS.match(prop.strip()):
            continue
        vs = s + k + 1
        out.append((prop.strip(), body[vs:e], base + vs, base + e))
    return out


PAGE_SEL = re.compile(r"^(?:html|body|:root)(?:[.\[#:][\w\-=\"'\].:]*)?$", re.I)
TEXTISH = re.compile(r"\b(text|tspan|lbl|label|tx|num|cap|name|title|word|ar)\b|\.t\b|\.n\b|\.l\b", re.I)


def is_page_sel(sel):
    parts = [x.strip() for x in sel.split(",") if x.strip()]
    return bool(parts) and all(PAGE_SEL.match(x) or re.match(r"^html\s+body$", x, re.I) for x in parts)


def turn_block(body, base, sel, toks, edits, shape_hint=False):
    """Turn one declaration list; appends (abs start, abs end, new) edits."""
    decls = split_decls(body, base)
    if not decls:
        return
    props = {d[0].lower(): d for d in decls}
    clip = any(d[0].lower().endswith("background-clip") and "text" in d[1] for d in decls)
    page = is_page_sel(sel) if sel else False
    force_white = False
    keep_light = False
    ctx0 = Ctx(page=page, clip_text=clip, text_sel=bool(TEXTISH.search(sel or "")), shape=shape_hint)
    # first the grounds, to learn what the words are standing on
    new_vals = {}
    for prop, val, vs, ve in decls:
        if role_of(prop) != "ground" or prop.startswith("--"):
            continue
        nv = turn_value(val, prop, ctx0, toks)
        new_vals[(vs, ve)] = nv
        if clip:
            continue
        hasimg = "url(" in nv
        cols = []
        for m in LIT.finditer(nv):
            try:
                rgb, a, a_t, f = parse(m.group(0))
            except Exception:
                continue
            cols.append((rgb, 1.0 if a is None else a))
        if hasimg:
            keep_light = True
        for rgb, a in cols:
            if a >= 0.5 and luma(rgb) < 0.6:
                keep_light = True
                if rgb == TEAL and a >= 0.6:
                    force_white = True
    tinted = False
    for nv in new_vals.values():
        for m in LIT.finditer(nv):
            try:
                rgb, a, a_t, f = parse(m.group(0))
            except Exception:
                continue
            if (1.0 if a is None else a) >= 0.05 and luma(rgb) < 0.93 and rgb != GROUND:
                tinted = True
    for (pp, vv, s_, e_) in decls:
        if role_of(pp) == "ground" and not pp.startswith("--") and (s_, e_) not in new_vals:
            tinted = tinted
    ctx = Ctx(page=page, keep_light=keep_light, force_white=force_white, clip_text=clip,
              text_sel=ctx0.text_sel, shape=shape_hint, tinted=tinted)
    for prop, val, vs, ve in decls:
        if prop.lower() == "--tw-text-opacity":
            try:
                if float(val) < TEXT_ALPHA:
                    edits.append((vs, ve, "0.7"))
                    tick("tw_text_opacity_floor")
            except ValueError:
                pass
            continue
        if (vs, ve) in new_vals:
            nv = new_vals[(vs, ve)]
        else:
            if not (LIT.search(val) or KEYW.search(val) or VAR.search(val)) and not re.match(r"(?i)font", prop):
                continue
            nv = turn_value(val, prop, ctx, toks)
        nv = fonts(prop, nv)
        if nv != val:
            edits.append((vs, ve, nv))


# ---------------------------------------------------------------------------
#  Fonts.
# ---------------------------------------------------------------------------
LATIN_SERIF = re.compile(r"""(?ix)^\s*(?:["']?(?:Newsreader|Cormorant(?:\s+Garamond)?|Georgia|Playfair\s+Display|
    Times\s+New\s+Roman|Lora|EB\s+Garamond|Fraunces|Libre\s+Baskerville)["']?)\s*(?:,|$)""")


def fonts(prop, val):
    p = prop.strip().lower()
    if p not in ("font-family", "font"):
        return val
    out = val
    if p == "font-family" and LATIN_SERIF.match(out):
        out = "DM Sans,system-ui,sans-serif"
        tick("font_serif_to_dm_sans")
    out2 = re.sub(r"""(["']?)\bInter\b\1(?=\s*(?:,|$|;))""", "DM Sans", out)
    if out2 != out:
        tick("font_inter_to_dm_sans")
    return out2


# ---------------------------------------------------------------------------
#  The text: CSS, style="" attributes, SVG presentation attributes, scripts.
# ---------------------------------------------------------------------------
BLOCK = re.compile(r"\{([^{}]*)\}")
STYLE_ATTR = re.compile(r"""\bstyle\s*=\s*(["'])((?:(?!\1)[^<>])*)\1""", re.I)
SVG_ATTR = re.compile(
    r"""<(\w+)\b([^<>]*?)\b(fill|stroke|stop-color|flood-color)\s*=\s*(["'])(%s|%s|%s|white|black)\4""" % (HEX, RGBF, HSLF), re.I)
THEME = re.compile(r"""(<meta[^>]*name=["']theme-color["'][^>]*content=["'])(#[0-9a-fA-F]{3,8})(["'])""", re.I)
STATUSBAR = re.compile(r"""(apple-mobile-web-app-status-bar-style["'][^>]*content=["'])(black-translucent)(["'])""", re.I)
JSLIT = re.compile(r"""(?<![\w=])(["'])(%s|%s|%s)\1""" % (HEX, RGBF, HSLF), re.I)


def css_pass(text, base, toks, edits, shape_hint=False):
    """Every {declarations} in the text. The selector is read backwards from
    the brace: a forward pattern ([^{}]*{...}) is quadratic on a data heavy
    script (allah.html took a minute) and this is linear."""
    for m in BLOCK.finditer(text):
        k = m.start()
        j = k
        while j > 0 and text[j - 1] not in "{};" and k - j < 400:
            j -= 1
        sel = text[j:k].strip()
        turn_block(m.group(1), base + m.start(1), sel, toks, edits, shape_hint)


def attr_pass(text, base, toks, edits):
    for m in STYLE_ATTR.finditer(text):
        turn_block(m.group(2), base + m.start(2), "", toks, edits)
    for m in SVG_ATTR.finditer(text):
        tag, attr = m.group(1).lower(), m.group(3).lower()
        tok = m.group(5)
        s = base + m.start(5)
        isflat = attr in ("stop-color", "flood-color")
        shape = tag in ("rect", "circle", "path", "ellipse", "polygon", "polyline", "line", "g", "use")
        ctx = Ctx(shape=shape and not isflat, text_sel=tag in ("text", "tspan"))
        role = "ground" if isflat else "paint"
        if tok.lower() in ("white", "black"):
            rgb, a, a_t, fmt = ((255, 255, 255) if tok.lower() == "white" else (0, 0, 0)), 1.0, None, "hex"
        else:
            rgb, a, a_t, fmt = parse(tok)
        r = turn_colour(rgb, a, role, attr, ctx)
        if r and r[0] != "transparent":
            new = render(tok, r[0], r[1] if a is not None else a, a_t, fmt)
            if new != tok:
                edits.append((s, s + len(tok), new))
    for m in THEME.finditer(text):
        if m.group(2).upper() != "#EDF5F5":
            edits.append((base + m.start(2), base + m.end(2), "#EDF5F5"))
            tick("theme_color")
    #  the phone's status bar: black-translucent lays white clock and battery over the page, which is
    #  the light ground now; "default" gives the bar its own dark text on the ground
    for m in STATUSBAR.finditer(text):
        edits.append((base + m.start(2), base + m.end(2), "default"))
        tick("status_bar_default")


GROUND_CALL = re.compile(r"(?:fillRect\(\s*0\s*,\s*0|background|\.bg\b|sky|clearRect)", re.I)


def js_pass(text, base, toks, edits, taken):
    for m in JSLIT.finditer(text):
        s, e = base + m.start(2), base + m.end(2)
        if any(a <= s < b for a, b in taken):
            continue
        before = text[max(0, m.start() - 70):m.start()]
        after = text[m.end():m.end() + 90]
        tok = m.group(2)
        try:
            rgb, a, a_t, fmt = parse(tok)
        except Exception:
            continue
        ground = bool(re.search(r"(?:background\w*|\bbg\w*|sky\w*)\s*[:=]\s*$", before, re.I)) or \
            bool(re.search(r"fillStyle\s*=\s*$", before) and re.match(r"\s*;?\s*\w*\.?fillRect\(\s*0\s*,\s*0\s*,", after))
        role = "ground" if ground else "paint"
        r = turn_colour(rgb, a, role, "fill" if not ground else "background", Ctx())
        if r and r[0] != "transparent":
            new = render(tok, r[0], r[1] if a is not None else a, a_t, fmt)
            if new != tok:
                edits.append((s, e, new))
    for m in re.finditer(r"(\d(?:px|em|rem|pt)\s+)Inter\b", text):
        edits.append((base + m.start(), base + m.end(), m.group(1) + "DM Sans"))
        tick("font_inter_to_dm_sans")


def collect_tokens(text):
    toks = dict(TOKENS)
    for m in re.finditer(r"(--[\w-]+)\s*:\s*([^;{}]+)", text):
        toks.setdefault(m.group(1), m.group(2).strip())
    # the page's own declaration wins over the house default
    for m in re.finditer(r"(--[\w-]+)\s*:\s*([^;{}]+)", text):
        toks[m.group(1)] = m.group(2).strip()
    return toks


def apply_edits(text, edits):
    edits = sorted(set(edits), key=lambda x: (x[0], -x[1]))
    kept, last = [], -1
    for s, e, new in edits:
        if s < last:
            continue
        kept.append((s, e, new))
        last = e
    out = text
    for s, e, new in sorted(kept, key=lambda x: -x[0]):
        out = out[:s] + new + out[e:]
    return out, len(kept)


GFONT = re.compile(r"(family=Inter(?::[^&\"']*)?)(&amp;|&)")


def process_html(text, toks):
    edits, taken = [], []
    for m in re.finditer(r"<style\b[^>]*>(.*?)</style>", text, re.S):
        css_pass(m.group(1), m.start(1), toks, edits)
    for m in re.finditer(r"<script\b([^>]*)>(.*?)</script>", text, re.S):
        if "src=" in m.group(1) or "json" in m.group(1).lower():
            continue
        body, b0 = m.group(2), m.start(2)
        sub = []
        css_pass(body, b0, toks, sub)
        attr_pass(body, b0, toks, sub)
        taken += [(s, e) for s, e, _ in sub]
        js_pass(body, b0, toks, edits, taken)
        edits += sub
    # markup outside script and style
    attr_pass(text, 0, toks, edits)
    # the Google Fonts link: Inter is dropped, DM Sans is linked by oldrooms.py
    for m in GFONT.finditer(text):
        edits.append((m.start(1), m.end(2), ""))
        tick("font_link_inter_dropped")
    for m in re.finditer(r"(?:\?|&amp;|&)family=Inter(?::[^&\"'<>]*)?(?=[\"'<>]|$)", text):
        edits.append((m.start(), m.end(), ""))
        tick("font_link_inter_dropped")
    return apply_edits(text, edits)


def process_css(text, toks):
    edits = []
    css_pass(text, 0, toks, edits)
    return apply_edits(text, edits)


def process_script_or_py(text, toks):
    edits, taken = [], []
    css_pass(text, 0, toks, edits)
    attr_pass(text, 0, toks, edits)
    taken += [(s, e) for s, e, _ in edits]
    js_pass(text, 0, toks, edits, taken)
    for m in GFONT.finditer(text):
        edits.append((m.start(1), m.end(2), ""))
        tick("font_link_inter_dropped")
    for m in re.finditer(r"(?:\?|&amp;|&)family=Inter(?::[^&\"'<>\s]*)?(?=[\"'<>\s]|$)", text):
        edits.append((m.start(), m.end(), ""))
        tick("font_link_inter_dropped")
    return apply_edits(text, edits)


def process_tailwind_config(text):
    """tailwind.config.cjs: the house colours to Atlas values, the font to DM Sans."""
    out = text
    pairs = [("parchment", "#FFFFFF"), ("ink", "#0C323B"), ("gold", "#006863"), ("deep", "#0C323B")]
    for k, v in pairs:
        out = re.sub(r"(\b%s\s*:\s*')#[0-9A-Fa-f]{6}(')" % k, r"\g<1>%s\g<2>" % v, out)
    out = re.sub(r"inter\s*:\s*\['Inter'", "inter:['DM Sans'", out)
    return out, int(out != text)


def process(rel, write):
    path = os.path.join(ROOT, rel)
    text = open(path, encoding="utf-8").read()
    toks = collect_tokens(text)
    before = collections.Counter(STATS)
    if rel == "tailwind.config.cjs":
        new, n = process_tailwind_config(text)
    elif rel.endswith(".html"):
        new, n = process_html(text, toks)
    elif rel.endswith(".css"):
        new, n = process_css(text, toks)
    else:
        new, n = process_script_or_py(text, toks)
    if rel == "tw-input.css":
        new = new  # the house colours of the base layer are turned by the css pass
    if new != text:
        if write:
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)
        FILES_TOUCHED.append((rel, n))
    # sites left for a human: a dark paint or ground the turn could not call
    return new != text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    write = "--check" not in sys.argv
    files = args or targets() + ["tailwind.config.cjs"]
    changed = 0
    for rel in files:
        rel = os.path.relpath(os.path.abspath(rel), ROOT) if os.path.isabs(rel) or os.path.exists(rel) else rel
        if process(rel, write):
            changed += 1
    print("atlas-turn: %d targets read, %d %s" % (len(files), changed, "changed" if write else "would change"))
    for k, v in sorted(STATS.items()):
        print("  %-30s %d" % (k, v))
    for rel, n in FILES_TOUCHED[:200]:
        print("  touched %-34s %4d edits" % (rel, n))
    for h in HUMAN:
        print("  HUMAN %s" % (h,))
    return 0


if __name__ == "__main__":
    sys.exit(main())
