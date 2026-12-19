"""The loading screen's first-paint shell: writes src/ui/loading-shell.html (the source: markup + CSS, with placeholders)
into index.html, demos/loading.html and v2/index.html (Velia v2's front door) between the lk-load markers, with the brand SVGs and the 48 px stills inlined.

  python3 -I tools/loading_shell.py            # write both pages
  python3 -I tools/loading_shell.py --check    # fail if either page is stale

Placeholders: __LL_MARK__ (brand/lucidlake/lucidlake-mark-plush.svg in currentColor: the byline's logo),
__LL_LOCKUP__ (brand/lucidlake/lucidlake-lockup-plush.svg: the studio card's fallback until G1 loads),
__VELIA_WORD__ (brand/velia-word-plush.svg, the hero wordmark; the page re-sets its stroke finer),
__AUTO__ (data-auto on index.html, nothing on the demo), __TOKENS__ (src/ui/tokens.css, the design tokens, inline so the
first paint has them), __CRUISE_MODES__ (the ?mode= values whose card is Cruise's:
the ids and aliases of src/modes/rows.js's rows with card 'cruise': the mode registry's pure half),
__V2_OUT_CSS__ (v2/index.html only: the card's way out on a mode tap, V2_OUT_CSS below; the line is dropped on v1's pages).
"""
import re
import sys
from html import escape as html_escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src/ui/loading-shell.html"
import json
_WI = json.loads((ROOT / "src/waters/index.json").read_text())
_VI = json.loads((ROOT / "src/vessels/index.json").read_text())
LAKE = json.loads((ROOT / "src/waters" / next(w["file"] for w in _WI["waters"] if w["id"] == _WI["default"])).read_text())   # the default lake's descriptor: place, coordinates, chart (src/waters/)
VESSEL = json.loads((ROOT / "src/vessels" / next(v["file"] for v in _VI["vessels"] if v["id"] == _VI["default"])).read_text())   # the default boat's plate (src/vessels/)
TAGLINE = LAKE["hero"]   # the hero line under the title: edit it in the lake descriptor (src/waters/) (also the og/meta description)
WHAT = LAKE["what"]   # the plain line under the hero line: what Velia is (a draft for the owner)
TITLE = LAKE["title"]   # <title> and og/twitter title
DESC = LAKE["description"]   # the page's meta description
SIM = LAKE.get("sim", "")   # the sim line under the wordmark (v2: the card and the loading brand block)
SHARE_TITLE = "Velia: Lake Tahoe Sim" if SIM else "Velia"   # og / twitter title (the link preview shows the name)
SHARE_DESC = TAGLINE + " " + WHAT   # og / twitter description: the hero line and the plain line
# the share card (og:image, twitter:image and the alt), 1200 x 630 under brand/social/. To switch the card, change SHARE_IMAGE to another
# key and run this tool; v2/vite.config.js already copies both files. A new file name skips the edge cache a replaced file keeps
SHARE_CARDS = {
    "velia-share.jpg": "Emerald Bay on Lake Tahoe at sunrise, seen from a pine-covered overlook: the sun glitters on blue water, Fannette Island sits in the middle and a few sailboats lie at anchor.",
    "velia-share-2.jpg": "Velia: Lake Tahoe Sim. Emerald Bay on Lake Tahoe from a pine-covered ridge: Fannette Island in blue water under soft clouds, a sailboat small on the bay, and the words The real Lake Tahoe, in your browser.",
    "velia-share-3.jpg": "Velia: Lake Tahoe Sim. Emerald Bay on Lake Tahoe from the forested slope above: deep blue water, Fannette Island, a few sailboats and the open lake under summer clouds, with the words The real Lake Tahoe, in your browser.",
}
SHARE_IMAGE = "velia-share-3.jpg"
SHARE_URL = "https://velia.lucidlakelabs.com/brand/social/" + SHARE_IMAGE
BYLINE = "By Lucid Lake Studio."
COURSE = (tuple(LAKE["chart"]["course"]["from"]), tuple(LAKE["chart"]["course"]["to"]))   # the pencilled course in the map box
MPU = LAKE["chart"]["metresPerUnit"]


def sub1(text, old, new, where, regex=False, flags=0):
    """Replace the one match of old in text (a literal, or a pattern with regex=True; new may then use groups or be a function).
    Exits naming where and the count unless there is exactly one match, so a moved anchor fails the build instead of doing nothing."""
    pat = old if regex else re.escape(old)
    n = len(re.findall(pat, text, flags))
    if n != 1:
        sys.exit(f"loading_shell: {where}: {n} matches, want 1, for {old[:100]!r}")
    return re.sub(pat, new, text, count=1, flags=flags) if regex else text.replace(old, new, 1)


def dm(deg, pos, neg):
    """38.954 -> 38 deg 57 min N (degrees and whole minutes)"""
    a = abs(deg); d = int(a); m = round((a - d) * 60)
    if m == 60: d, m = d + 1, 0
    return f"{d}\u00b0{m:02d}\u2032 {pos if deg >= 0 else neg}"


def voyage_subs():
    """The voyage bar (src/ui/voyageBar.js, the one source): its CSS and its SVG, read from the module's two template strings."""
    js = (ROOT / "src/ui/voyageBar.js").read_text()

    def grab(pat, what, flags=0):
        m = re.search(pat, js, flags)
        if not m:
            sys.exit(f"loading_shell: src/ui/voyageBar.js has no {what} (want: {pat})")
        return m.group(1)
    css = grab(r"export const VOYAGE_CSS = `(.*?)`;", "VOYAGE_CSS template string", re.S)
    expr = grab(r"export const VOYAGE_SVG = (.*?);\n", "VOYAGE_SVG expression", re.S)
    expr = re.sub(r"^\s*//.*$", "", expr, flags=re.M)   # the comments between the parts
    const = lambda name: grab(r"export const " + name + r" = `([^`]*)`;", name + " template string (VOYAGE_SVG names it)")   # a shared glyph (SLOOP_INK, TESSIE_INK)
    svg = "".join(t if t or not n else const(n) for t, n in re.findall(r"`([^`]*)`|\b([A-Z][A-Z_]+)\b", expr))
    return {"__VOYAGE_CSS__": css, "__VOYAGE_SVG__": svg}


def boat_line(v):
    """The card's one summary line names the boat short: "Halcyon · 28 ft" (src/ui/home.js boatLine)."""
    m = re.match(r"([\d.]+)-ft", v["short"])
    return f'{v["name"]} \u00b7 {m.group(1)} ft' if m else v["name"]


def still_places(L):
    """One caption per loading still, as JSON for data-places: { id: [name, coords] }, from the descriptor's stillRows (each row's own
    name and camera lat/lon, the geo line's two lines; a row with load: false is a Photobook print only and has none). v2/ui/loadStills.js and the first paint's caption script read it."""
    out = {}
    for e in L["stillRows"]:
        if e.get("load") is False:
            continue
        out[e["id"]] = [f'{e["name"]} \u00b7 {L["region"]}', f'{dm(e["lat"], "N", "S")} {dm(e["lon"], "E", "W")}']
    return html_escape(json.dumps(out, ensure_ascii=True, separators=(",", ":")), quote=True)


def lake_subs():
    L, c = LAKE, LAKE["chart"]
    return {
        "__PLACE__": f'{L["place"]} \u00b7 {L["region"]}'.upper(),
        "__WATERS_V__": f'{L["place"]} \u00b7 {L["region"]}',
        "__VESSEL_V__": boat_line(VESSEL),
        "__WHAT__": WHAT,
        "__PLABEL_NAME__": f'{L["place"]} \u00b7 {L["region"]}',
        "__PLABEL_PLACES__": still_places(L),
        "__PLABEL_COORDS__": f'{dm(L["lat"], "N", "S")} {dm(L["lon"], "E", "W")}',
        "__BOX_W__": str(c["box"][0]), "__BOX_H__": str(c["box"][1]), "__ASPECT__": f'{c["box"][1] / c["box"][0]:.3f}',
        "__DEST_NAME__": c["destination"]["name"],
        # the name sits left of the waypoint (anchor end): a phone's card crops the chart's right side (2026-10-30)
        "__DEST_X__": str(c["destination"]["at"][0] - 12), "__DEST_Y__": str(c["destination"]["at"][1] + 4),
    }
PAGES = {ROOT / "index.html": "data-auto", ROOT / "demos/loading.html": "", ROOT / "v2/index.html": ""}   # v2: no data-auto (v2/ui/loading.js installs it: the same gate, no v1 boat prefetch)


def inline_svg(p):
    s = p.read_text().strip()
    return re.sub(r' (width|height)="[^"]*"', "", s.replace(' xmlns="http://www.w3.org/2000/svg"', ""), count=2)


def rose():
    """The compass rose: true north up, degree ticks every 5 degrees, a four-point star with the eight points half-shaded."""
    from math import sin, cos, radians
    pt = lambda a, r: (r * sin(radians(a)), -r * cos(radians(a)))
    f = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")
    xy = lambda p_: f(p_[0]) + " " + f(p_[1])
    ticks = ""
    for a in range(0, 360, 5):
        r0 = 34 if a % 90 == 0 else 36 if a % 30 == 0 else 38 if a % 10 == 0 else 40
        ticks += "M" + xy(pt(a, r0)) + "L" + xy(pt(a, 44))
    star_l, star_r, star_o = "", "", ""
    for a, r, w in [(0, 32, 5.5), (90, 32, 5.5), (180, 32, 5.5), (270, 32, 5.5), (45, 20, 3.4), (135, 20, 3.4), (225, 20, 3.4), (315, 20, 3.4)]:
        tip, l, rr = pt(a, r), pt(a - 90, w), pt(a + 90, w)
        star_l += "M0 0L" + xy(l) + "L" + xy(tip) + "Z"     # the shaded half
        star_r += "M0 0L" + xy(rr) + "L" + xy(tip) + "Z"    # the open half
    return ('<svg class="lk-rose" viewBox="-52 -58 104 110" aria-hidden="true"><g transform="rotate(' + str(LAKE["chart"]["northDeg"]) + ')"><circle class="d" r="50"/>'
            '<g fill="none" stroke="var(--navy)" stroke-linejoin="round"><circle r="44" stroke-width="1.1"/><circle r="40.5" stroke-width=".6"/>'
            '<path d="' + ticks + '" stroke-width=".8"/><path d="' + star_r + '" stroke-width=".9"/></g>'
            '<path d="' + star_l + '" fill="var(--navy)"/><circle r="2" fill="var(--paper)" stroke="var(--navy)" stroke-width=".8"/>'
            '<path d="M0 -48.5L-2.6 -53.5H2.6Z" fill="var(--navy)"/><text x="0" y="-57" text-anchor="middle" font-size="9" font-weight="400" fill="var(--navy)" style="font-family:var(--lk-font);letter-spacing:0">N</text></g></svg>')


def course():
    from math import atan2, degrees, hypot
    (sx, sy), (ex, ey) = COURSE
    dx, dy = ex - sx, ey - sy
    brg = degrees(atan2(dx, -dy)) % 360
    metres = round(hypot(dx, dy) * MPU / 10) * 10   # the chart_bay.mjs scale: 2.4 m per unit
    return {"__COURSE_S__": f"{sx} {sy}", "__COURSE_E__": f"{ex} {ey}", "__COURSE_SX__": str(sx), "__COURSE_SY__": str(sy),
            "__COURSE_DX__": str(dx), "__COURSE_DY__": str(dy), "__COURSE_EX__": str(ex), "__COURSE_EY__": str(ey), "__COURSE_MX__": f"{(sx + ex) / 2:g}", "__COURSE_MY__": f"{(sy + ey) / 2:g}",
            "__COURSE_ANG__": f"{degrees(atan2(dy, dx)):.1f}", "__COURSE_NOTE__": f"{brg:03.0f}° T · {metres} m"}


def news_dates(path, name):
    block = (ROOT / path).read_text().split(f"export const {name} = [", 1)[1].split("\n];", 1)[0]
    return re.findall(r"date: '(\d{4}-\d{2}-\d{2})'", block)


def news_line(v2=False):
    """The card foot's ("Version 0.N", "6 November") (src/ui/news.js CARD_VERSION_LINE): N counts the release dates in NEWS.
    v2's page (v2/index.html) reads v2's list: NEWS_V2 (v2/ui/news.js) on top of v1's NEWS (V2_NEWS.cardLine)."""
    dates = (news_dates("v2/ui/news.js", "NEWS_V2") if v2 else []) + news_dates("src/ui/news.js", "NEWS")
    months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    y, m, d = (int(x) for x in dates[0].split("-"))
    return f"Version 0.{len(set(dates))}", f"{d} {months[m - 1]}"


def support_subs(v2=False):
    """Support Velia on the card's foot: the link, the label, the line and the cup, from src/ui/support.js (one source)."""
    src = (ROOT / "src/ui/support.js").read_text()
    get = lambda k: re.search(k + r": '([^']*)'", src).group(1)
    return {"__SUP_URL__": get("url"), "__SUP_LABEL__": get("label"), "__SUP_LINE__": get("cardLine"),
            "__CUP__": re.search(r"export const CUP_ICON = '([^']*)'", src).group(1), "__CARD_VER__": news_line(v2)[0], "__CARD_DATE__": news_line(v2)[1]}


def mode_rows():
    """The mode registry's rows (its pure half, src/modes/rows.js, one row per line): [(id, [aliases], card)]."""
    src = (ROOT / "src/modes/rows.js").read_text()
    block = src.split("export const MODE_NAMES = [", 1)[1].split("\n];", 1)[0]
    rows = []
    for line in block.splitlines():
        m = re.search(r"\bid: '([\w-]+)'", line)
        if not m:
            continue
        aliases = re.findall(r"'([^']*)'", re.search(r"aliases: \[([^\]]*)\]", line).group(1))
        rows.append((m.group(1), aliases, re.search(r"card: '(\w+)'", line).group(1)))
    if not rows:
        sys.exit("src/modes/rows.js: no mode rows")
    cards = {c for _, _, c in rows}
    if not cards <= {"sail", "cruise"}:
        sys.exit(f"src/modes/rows.js: card(s) {sorted(cards - {'sail', 'cruise'})}: the first paint knows sail and cruise only (src/ui/loading-shell.html)")
    return rows


def mode_subs():
    return {"__CRUISE_MODES__": "|".join(n for i, a, c in mode_rows() if c == "cruise" for n in [i, *a])}


# v2 only (owner 2026-11-16: "the menu card flashes again, then it enters"): home -> out swapped lk-cardin for the base lk-sheet,
# which restarted at opacity 0 and rose back over the lake. A card on screen fades from full; a card that was away stays hidden
# (v2/ui/menuCard.js sets data-out-from=card); v2/tests/pages/homeEntry.page.mjs records it frame by frame.
V2_STILL_CAP_CSS = """    #lk-load[data-state=company]:not([data-pin]) .lk-plabel{opacity:1!important;transition:opacity .6s ease}   /* v2 has no reel, so no film caption: the loading still names its place here (v2/ui/loadStills.js sets the words with the still); v1's film captions keep the base rule */"""
V2_OUT_CSS = """    #lk-load[data-state=out] .lk-card{animation:none}   /* a mode tap on the first card: home → out used to swap lk-cardin for the base lk-sheet, which restarted at opacity 0 and rose back to 1 over the lake (the card flashed again; owner 2026-11-16). A card that was away (a tap while loading) stays away */
    #lk-load[data-state=out][data-out-from=card]:not([data-strip=on]) .lk-card{animation:lk-cardout .7s var(--lk-ease) both}   /* the card on screen fades away, from full, never back up (v2/ui/menuCard.js sets data-out-from) */
    @keyframes lk-cardout{from{opacity:var(--lk-out-op,1)}to{opacity:0}}   /* from what the last frame showed (menuCard.js --lk-out-op): a card still sliding in never jumps to full */"""


# v2 only (owner 2026-11-18, the desktop card top to bottom): VELIA; "By Lucid Lake Studio" (the old hero line is gone; "Free · no
# sign-up" left the card on 2026-11-24); the mini chart with the birthplace pins, larger, in the card's own gap (v2/ui/birthplaceCard.js mounts it into the sheet);
# the voyage line as the chart's caption; the mode row (the primary: one tall segmented pill, the lit cell filled); CHART LOG KEYS SETUP
# (secondary: quiet text); the foot. The sheet is a column the height of the card; the links and the foot stay at its bottom (--lh).
# Every rule is for a card that is not the phone's (:root[data-f-phone-card=on], v2/ui/phoneCard.js: untouched), a card showing its
# own face (no page open, not the fail state). Radii and hairlines are the round family's; gold only for lit.
_D = ":root:not([data-f-phone-card=on]) #lk-load:not([data-pg]):not([data-state=fail])"
# the loading brand block's sim line (2026-12-02): VELIA, then LAKE TAHOE SIM in the wordmark's face, tracked caps, then the hero; v2's block starts early
V2_BRAND_CSS = """    .lk-bsim{margin:.9vh 0 0 .2em;font:var(--lk-brand) clamp(13px,2.1vh,26px)/1 var(--lk-font);letter-spacing:.32em;text-transform:uppercase;color:var(--lk-ink);text-shadow:var(--sub);
      opacity:0;transform:translateY(8px);animation:lk-filmin .9s var(--lk-ease) .85s both}   /* in the block's stagger: after VELIA, before the hero */
    @media (prefers-reduced-motion:reduce){.lk-bsim{transform:none;animation-name:lk-in}}
    .lk-bword{animation-delay:.6s}.lk-bslogan{animation-delay:1.1s}.lk-bby{animation-delay:1.5s}   /* v2: the block starts at 0.6 s (was 2.4 s), so the hero line is read before the menu card arrives (about 2.6 s on a desk); the hero is whole at 2.0 s */"""
# v2 only: the menu card on the sunlit chart's paper (sand), its controls by one rule: primary amber, secondary the paper with a navy hairline
V2_SAND_CSS = """    /* the menu card in the sunlit chart's colours (the in-game bar and its menus keep the navy): the chart's warm neutral as paper
       (#E4DAC6), navy ink (#1C2340), the binnacle amber (#F7C060) for what is primary or chosen. The card's own inks are variables, so
       they are reset on the card: the text, its lines, the panel, the ink on a filled button; the brand cream and amber are reset inside
       the card too (the panel's own rules draw in them). One rule for its controls: primary (the go button, the phone's SAIL) an amber
       fill with navy ink; a chosen part one small amber mark (the panel's own rules: ui/chart/panelPlan.js); secondary the paper and navy ink. A navy hairline and soft shadow where the
       paper meets the map; the art inked navy, faint */
    html:root #lk-load .lk-card{--navy:#1c2340;--navy2:#2c3a6a;--paper:#e4dac6;--ink3:28 35 64;--pan:228 218 198;--tint:204 194 176;--onink:#efe6d2;--sail:#fffaf0;--brass:#7f5a14;
      --lk-cream:28 35 64;--lk-amber:247 192 96;--lk-ink:rgb(28 35 64 / .96);--lk-ink-soft:rgb(28 35 64 / .86);--lk-ink-faint:rgb(28 35 64 / .82);--lk-rest:rgb(28 35 64 / .78);--lk-hair:rgb(28 35 64 / .5);
      --lk-glass:rgb(228 218 198 / .9);--lk-glass-dense:rgb(228 218 198 / .96);--lk-glass-edge:rgb(28 35 64 / .3);--lk-shade:60 48 28;background:#e4dac6;color:#1c2340}
    /* The chart cover. One masthead for both layouts, scoped away from the inner pages. */
    html:root #lk-load:not([data-pg]) .lk-card{--mast:86px;--gilt:#dec38d;--ivory:#f4eedf;
      background:linear-gradient(115deg,#233750,#101c30) 0 0 / 100% var(--mast) no-repeat,
        linear-gradient(to bottom,var(--gilt) calc(var(--mast) + 1px),transparent calc(var(--mast) + 1px)),
        linear-gradient(110deg,#f4eedf,#e9dfcb)}
    html:root #lk-load:not([data-pg]) .lk-card .lk-word{color:var(--ivory)}
    html:root #lk-load:not([data-pg]) .lk-card .lk-hero{color:var(--gilt)}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load:not([data-pg]) .lk-card{border-right:1px solid rgb(28 35 64 / .48);box-shadow:4px 0 18px rgb(28 35 64 / .25)}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load:not([data-pg]) .lk-card::after{filter:invert(1);mix-blend-mode:darken}
    html:root[data-f-phone-card=on] #lk-load:not([data-pg]) .lk-card{--mast:60px}
    html:root #lk-load:not([data-pg]) .lk-card :is(.lk-pmore,.lk-x){background:#233750;border-color:rgb(244 238 223 / .45);color:var(--ivory)}
    html:root #lk-load:not([data-pg]) .lk-card :is(.lk-pmore,.lk-x):is(:hover,:focus-visible,[aria-expanded=true]){background:#354c67;border-color:var(--gilt);outline-color:var(--ivory)}
    html:root #lk-load:not([data-pg]) .lk-card .lk-go,html:root[data-f-phone-card=on] #lk-load:not([data-pg]) .lk-card .lk-pick[data-mode=sail]{box-shadow:inset 0 1px rgb(255 255 255 / .45),inset 0 0 0 1px rgb(99 63 9 / .32),0 2px 4px rgb(28 35 64 / .1)}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load:not([data-pg]) .lk-card .lk-links .lk-link.lk-go{background:rgb(247 192 96)!important;color:#1c2340!important}   /* the go word (Set sail, Dive in, Resume …): primary */
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load:not([data-pg]) .lk-card .lk-links .lk-link.lk-go:hover,html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load[data-kbd]:not([data-pg]) .lk-card .lk-links .lk-link.lk-go:focus-visible{background:rgb(236 174 66)!important}   /* data-kbd sits on #lk-load (panelPlan.js), so its navy focus fill is beaten here, not left navy with navy ink */
    html:root[data-f-phone-card=on] #lk-load .lk-card .lk-pick[data-mode=sail],html:root[data-f-phone-card=on] #lk-load .lk-card .lk-pick[data-mode=sail][aria-checked=true]{background:rgb(247 192 96);color:#1c2340;border:1px solid rgb(28 35 64 / .55)}   /* the phone's SAIL: primary */
    /* the idle attract (45 s untouched: the world plays Cruise behind the card): the card stays and is the regular card, with its go button, so one tap starts; a press wakes the card (src/ui/home.js) */
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load[data-state=attract]:not([data-pg]) .lk-card{pointer-events:auto}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load[data-state=attract]:not([data-pg]) .lk-card .lk-link.lk-go{opacity:1;visibility:visible;pointer-events:auto}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load[data-state=attract] .lk-invite{display:none}
    html:root:not([data-map-card=box],[data-f-phone-card=on]) #lk-load[data-state=attract] .lk-status{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip:rect(0 0 0 0)}
    html:root #lk-load .lk-card > .lkc-fact{color:#1c2340;opacity:.9;text-shadow:none}   /* the phone card's lake fact: navy on the paper, no glow */
    html:root[data-f-phone-card=on] #lk-load .lk-osm{color:rgb(28 35 64 / .82);text-shadow:none}   /* the map's credit sits on the card's paper */
    html:root[data-f-phone-card=on] #lk-load .lk-card .lk-pick[aria-checked=true]:not([data-mode=sail]){color:#1c2340}
    html:root[data-f-phone-card=on] #lk-load .lk-card .lk-pick[aria-checked=true]:not([data-mode=sail])::before{content:'';display:block;position:static;flex:none;width:6px;height:6px;margin-right:7px;border-radius:50%;background:rgb(247 192 96);box-shadow:0 0 0 1px rgb(28 35 64 / .55)}   /* a lit mode: the chart's amber pip */"""
V2_CARD_CSS = """    /* the desktop card, top to bottom (owner 2026-11-18) */
    __D__ .lk-sheet{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;box-sizing:border-box;max-width:none;padding:1.5em 1.9em calc(var(--lhd,7.6em) + .85em);pointer-events:none}
    __D__:not([data-state=out]) .lk-sheet .lk-sum,__D__:not([data-state=out]) .lk-sheet .lk-pick{pointer-events:auto}   /* gone out, the card takes no tap */
    __D__ .lk-plan{display:contents}
    __D__ .lk-word{order:1;flex:none;font-size:2.7em}
    __D__ .lk-by{order:2;flex:none;margin:.75em 0 0;gap:.7em;white-space:nowrap}
    __D__ .lk-row.lk-sum{order:4;flex:none;align-self:stretch;width:auto;max-width:none;margin:.15em 0 0;padding:.5em .6em;justify-content:center;gap:0;border-radius:10px;font-size:max(1.08em,16px);color:var(--navy2)}
    __D__ .lk-row.lk-sum .v,__D__ .lk-row.lk-sum .dot,__D__ .lk-row.lk-sum .b{opacity:1;text-shadow:none}
    __D__ .lk-row.lk-sum .dot{opacity:.7}
    __D__ .lk-row.lk-sum .p{text-decoration:underline;text-decoration-color:rgb(var(--ink3) / .5);text-decoration-thickness:1px;text-underline-offset:.26em}
    __D__ .lk-row.lk-sum .ch{font-size:1.6em;margin-left:.3em;opacity:1;align-self:center;line-height:.7}
    __D__ .lk-row.lk-sum:hover,__D__ .lk-row.lk-sum:focus-visible{background:rgb(var(--ink3) / .14)}
    __D__ .lk-row.lk-sum:focus-visible{outline:2px solid var(--navy);outline-offset:1px}
    __D__ .lk-row.plan{order:5;flex:none;margin-top:.5em}
    __D__ .lk-status,__D__ .lk-fail{order:9}
        /* the mode row, the primary: one segmented control, tall cells, the lit cell filled (cream, navy text) */
    __D__ .lk-row .v.picks{border:1px solid rgb(var(--ink3) / .72);border-radius:999px;background:rgb(var(--pan) / .97)}
    __D__ .lk-card .lk-pick{height:46px;min-height:46px;font-size:max(1.08em,16px);letter-spacing:.06em}
    __D__ .lk-card .lk-pick + .lk-sep + .lk-pick{border-left:1px solid rgb(var(--ink3) / .38)}
    __D__ .lk-card .lk-pick[aria-checked=true]{background:var(--navy);color:var(--paper);border-color:var(--navy);font-weight:var(--lk-medium);text-shadow:none}
    __D__ .lk-card .lk-pick:hover:not([aria-checked=true]):not([disabled]){background:rgb(var(--ink3) / .12)}
    __D__ .lk-card .lk-pick:focus-visible{outline:2px solid var(--navy);outline-offset:-5px}
    __D__ .lk-card .lk-pick[aria-checked=true]:focus-visible{outline:0}
    /* the extras, secondary: CHART LOG KEYS SETUP as quiet tracked text between hairline ticks, no pills */
    __D__ .lk-links{gap:0}
    __D__ .lk-card .lk-link{position:relative;border:0;border-radius:8px;background:none;font-size:max(.96em,15px);letter-spacing:.16em;opacity:.84}
    __D__ .lk-card .lk-link + .lk-link{border-left:0;padding-left:.62em}
    __D__ .lk-card .lk-link + .lk-link::before{content:'';position:absolute;left:0;top:28%;bottom:28%;width:1px;background:rgb(var(--ink3) / .34)}
    __D__ .lk-card .lk-link:hover,__D__ .lk-card .lk-link:focus-visible{opacity:1;background:rgb(var(--ink3) / .1);border:0}
    __D__ .lk-card .lk-link:focus-visible{outline:2px solid var(--navy);outline-offset:-2px}
    /* the foot, one row (owner 2026-11-18): Support Velia left (a thin gold outline pill, 28 px, no fill, a 14 px cup; gold only here), "v0.7 · About ›"
       grouped right, nothing between; no coffee line and no date */
    __D__ .lk-foot{display:flex;align-items:center;justify-content:space-between;margin:.25em -.4em 0;padding:.35em .5em .05em;background:none}
    __D__ .lk-supl,__D__ .lk-ver .lk-date{display:none}
    __D__ .lk-sup{grid-area:auto;height:28px;min-height:28px;padding:0 .8em 0 .55em;gap:.4em;font-size:max(.96em,15px);letter-spacing:.03em;background:none;border:1px solid var(--brass)}
    __D__ .lk-sup .lk-cup{width:14px;height:14px}
    __D__ .lk-sup:hover,__D__ .lk-sup:focus-visible{background:color-mix(in srgb,var(--brass) 14%,transparent);border-color:color-mix(in srgb,var(--brass) 70%,#fff)}
    /* the right group "GitHub · v0.8 · About ›": the source link (the GitHub mark and its word, v2/ui/source.js) opens it; one dot between neighbours;
       28 px like its neighbours, a 44 px hit */
    __D__ .lk-foot .lk-gh{position:relative;order:0;margin:0 0 0 auto;height:28px;padding:0 .3em;font-size:max(.96em,15px);letter-spacing:.06em;opacity:.84}
    __D__ .lk-foot .lk-gh::after{content:'';position:absolute;inset:-8px 0}
    __D__ .lk-ver{order:1;grid-area:auto;display:flex;align-items:center;height:28px;margin:0;padding:0;font-size:0;opacity:.62;line-height:1}
    __D__ .lk-ver::after{content:attr(data-short);font-size:13px;letter-spacing:.04em}
    __D__ .lk-ver::before,__D__ .lk-card .lk-news::before{content:'\\00b7';font-size:16px;line-height:1;opacity:.75;margin:0 .45em}
    __D__ .lk-card .lk-news{order:2;grid-area:auto;justify-self:auto;display:flex;flex-direction:row;align-items:center;height:28px;min-height:28px;margin:0;padding:0 .3em 0 0;opacity:.84}
    __D__ .lk-card .lk-news .t{font-size:max(.96em,15px);letter-spacing:.06em}""".replace("__D__", _D)


# v2 only: the source link in the card's foot (v2/ui/source.js), where v1 has the language chip (v2 has no chip). Its base look is the
# foot's: the cream ink, the UI face, a faint wash on hover, a 2 px focus ring; the layouts place it (the desktop card above, the panel in
# v2/ui/chart/panelPlan.js, the phone's ⋯ list in v2/ui/phoneCard.js; the touch grid before the panel mounts: its third line).
V2_GH_CSS = """    /* the source link (v2/ui/source.js): the GitHub mark and its word, in the foot beside Support Velia */
    .lk-gh{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:.45em;color:var(--navy);font-family:var(--lk-ui,var(--lk-font));font-size:max(.84em,13px);letter-spacing:.04em;white-space:nowrap;border-radius:.25em;transition:background-color .2s,opacity .2s}
    .lk-gh .lk-ghm{display:block;flex:none;width:1em;height:1em;fill:currentColor}
    .lk-gh:hover,.lk-gh:focus-visible{background:rgb(var(--ink3) / .14);opacity:1}
    .lk-gh:focus-visible{outline:2px solid var(--navy);outline-offset:2px}
    #lk-load[data-pg] .lk-gh{display:none}
    @media (pointer:coarse){.lk-gh{min-height:44px}}
    #lk-load .lk-foot .lk-gh{grid-row:3;grid-column:1 / -1;justify-self:start;padding:0 .35em}"""


def source_link():
    """The card's source link (v2 only): v2/ui/source.js's address, label, word and mark."""
    src = (ROOT / "v2/ui/source.js").read_text()
    get = lambda k: re.search(k + r": '([^']*)'", src).group(1)
    mark = re.search(r"export const GH_MARK = '([^']*)'", src).group(1)
    return (f'<a class="lk-gh" href="{get("url")}" target="_blank" rel="noopener" aria-label="{get("label")}">'
            f'<svg class="lk-ghm" viewBox="0 0 24 24" aria-hidden="true">{mark}</svg><span>{get("word")}</span></a>')


V2_NIGHT_NOTE = """    /* night (owner, 2026-11-19: "I'm not a big fan of this colour; the default navy and white is enough"): the DOM keeps the day's navy
       and cream at every hour, so no page, sheet, menu or bar turns red. Only the in-world instruments keep the real-boat night red:
       the 3D cockpit's dials and plates (src/boat/nightLight.js, read from data-lk-theme by the station) and the autopilot keys' own
       rules (v2/ui/autopilot.js). src/ui/theme.js still sets data-lk-theme=night on <html> for those. */
"""


def v2_navy_tokens(tokens):
    """v2's copy of src/ui/tokens.css: the night token block (red cream, amber, navy, glass) is replaced by a note; v1 keeps it."""
    a = tokens.index("    /* night: real captains turn the instruments red")
    b = tokens.index("    /* the glass plates:", a)
    out = tokens[:a] + V2_NIGHT_NOTE + tokens[b:]
    return out.replace("After sunset the whole set shifts to a night-red palette (src/ui/theme.js sets data-lk-theme on <html>).",
                       "At night the DOM keeps the same navy and cream (owner, 2026-11-19); only the 3D instruments go red (src/ui/theme.js sets data-lk-theme on <html>).")


# v2 only: site data blocked (a browser set to block cookies and site data) makes every read of localStorage and sessionStorage
# throw, and the start stopped on the first reader. The head's script, before every module, puts a store held in memory in their
# place (choices last this page only; v2/tests/blocked-storage.test.mjs)
V2_STILL_SIZES = "(max-width:640px),(max-aspect-ratio:4/5) 420px, max(100vw, 177.8vh)"
# v2's first paint (v2/ui/loadStills.js pickStill is the same rule; v2/tests/load-stills.test.mjs runs this script against it): the
# still a load shows. A load that carries a start (velia.pickOnLoad in sessionStorage, or ?birth= in the address) shows that start's
# signature; the first load of a browser session (velia.stillsSession.v1 absent) a random still of the device's set; a later plain
# load the saved birthplace's signature. ?still=<id> wins; an automated browser keeps the glass boat (?still=pick runs the rule).
STILL_ROWS = [r for r in LAKE["stillRows"] if r.get("load") is not False]   # load: false is a Photobook print only, out of the turn
STILL_IDS = tuple(r["id"] for r in STILL_ROWS)   # the ids in v2/ui/loadStills.js LOAD_STILLS (a test checks they match)
STILL_SIG = {r["start"]: r["id"] for r in STILL_ROWS if r.get("signature")}   # start id -> its signature still
STILL_PHONE = tuple(r["id"] for r in STILL_ROWS if r.get("phone"))
STILL_ALIAS = {"lakeside": "harbour", "tessie": "fannette", "vikingsholm": "fannette", "lake": "sand-harbor", "incline": "zephyr-cove", "zephyr-deep": "zephyr-cove"}   # v2/sim/birthplace.js BIRTH_ALIAS (a test checks)
_STILL_JS = """      var S = 'glassboat', W = 'first', R = __STILL_R__;
      try {
        var ua = navigator.userAgent || '', sc = window.screen || {}, cn = navigator.connection || {}, co = false, qd = '';
        try { co = matchMedia('(pointer:coarse)').matches; } catch (e) { /* no matchMedia */ }
        try { qd = decodeURIComponent(q); } catch (e) { qd = q; }
        var ph = /iPhone|iPod|Android.+Mobile|Mobile Safari|Windows Phone/i.test(ua) || ((navigator.maxTouchPoints > 0 || co) && Math.min(sc.width || 9999, sc.height || 9999) < 500) || /[?&]profile=[^&]*form:phone/.test(qd);
        var ok = ph ? R.ph : R.ids;
        if (ph && (cn.saveData || /(^|-)2g$|^3g$/.test(cn.effectiveType || ''))) ok = ['glassboat'];
        var P = null, SS = null, KEY = 'velia.stillsSession.v1', seen = false, saved = '';
        try { SS = sessionStorage; P = JSON.parse(SS.getItem('velia.pickOnLoad') || 'null'); seen = !!SS.getItem(KEY); } catch (e) { /* blocked: every plain load is a first one */ }
        try { saved = (JSON.parse(localStorage.getItem('lakeshore.settings.v1') || 'null') || {}).birthplace || ''; } catch (e) { /* none */ }
        var bm = /[?&]birth=([^&#]*)/.exec(qd), carried = (P && P.pick) || (bm ? bm[1] : '');
        var om = /[?&]still=([^&#]*)/.exec(qd), ov = om ? om[1] : '';
        var sig = function (start, as) {
          if (as === 'tessie') return ok.indexOf('tessie') >= 0 ? 'tessie' : 'glassboat';
          var id = R.sig[R.al[start] || start];
          return id && ok.indexOf(id) >= 0 ? id : 'glassboat';
        };
        if (ov && ov !== 'pick' && R.ids.indexOf(ov) >= 0) { S = ov; W = 'override'; }
        else if (navigator.webdriver && ov !== 'pick') { W = 'auto'; }
        else {
          if (carried || (P && P.as === 'tessie')) { S = sig(carried, P && P.as); W = 'start'; }
          else if (!seen) { S = ok[Math.floor(Math.random() * ok.length)]; W = 'first'; }
          else { S = sig(saved || R.first); W = 'later'; }
          try { SS.setItem(KEY, '1'); } catch (e) { /* blocked */ }
        }
      } catch (e) { /* no pick: the glass boat */ }
      H.dataset.still = S; H.dataset.stillWhy = W;
      try {   // the one preload (a stub document in the tests has none)
        var P2 = '/brand/stills/load-' + S + '-', K = document.createElement('link');
        K.rel = 'preload'; K.as = 'image'; K.href = P2 + '1920.webp'; K.setAttribute('fetchpriority', 'high');
        K.setAttribute('imagesrcset', P2 + '960.webp 960w, ' + P2 + '1280.webp 1280w, ' + P2 + '1920.webp 1920w'); K.setAttribute('imagesizes', '__SIZES__');
        document.head.appendChild(K);
      } catch (e) { /* no preload: the img below still loads it */ }
"""
V2_STILL_JS = _STILL_JS.replace("__SIZES__", V2_STILL_SIZES).replace("__STILL_R__", json.dumps({"ids": list(STILL_IDS), "ph": list(STILL_PHONE), "sig": STILL_SIG, "al": STILL_ALIAS, "first": "fannette"}, separators=(",", ":")))
# the caption: the picked still's geo line, printed with the first paint (an inline script right after the caption's element)
V2_PLABEL_JS = '<script>(function () { try { var l = document.currentScript.previousElementSibling, p = JSON.parse(l.dataset.places)[document.documentElement.dataset.still]; if (p) { l.querySelector("b").textContent = p[0]; l.querySelector("span").textContent = p[1]; } } catch (e) { /* the default caption stays */ } })();</script>'
V2_STILL_IMG = ('<img class="lk-still" alt="" width="1920" height="1080" decoding="async" fetchpriority="high" sizes="' + V2_STILL_SIZES + '" onload="this.classList.add(\'on\')" />'
  '<script>(function () { var i = document.currentScript.previousElementSibling, P = "/brand/stills/load-" + (document.documentElement.dataset.still || "glassboat") + "-"; i.srcset = P + "960.webp 960w, " + P + "1280.webp 1280w, " + P + "1920.webp 1920w"; i.src = P + "1920.webp"; })();</script>')
V2_STORAGE_JS = """      // site data blocked (a browser set to block cookies and site data): reading localStorage or sessionStorage throws, and every
      // later reader would stop the start. A store held in memory stands in, so choices last this page only
      ['localStorage', 'sessionStorage'].forEach(function (k) {
        try { if (window[k]) return; } catch (e) { /* blocked: the stand-in below */ }
        var m = new Map();
        var s = { getItem: function (n) { n = String(n); return m.has(n) ? m.get(n) : null; }, setItem: function (n, v) { m.set(String(n), String(v)); },
          removeItem: function (n) { m.delete(String(n)); }, clear: function () { m.clear(); }, key: function (i) { return Array.from(m.keys())[i] ?? null; } };
        Object.defineProperty(s, 'length', { get: function () { return m.size; } });
        try { Object.defineProperty(window, k, { value: s, configurable: true }); } catch (e) { return; /* not replaceable: as before */ }
        (window.__veliaMemStore = window.__veliaMemStore || {})[k] = true;   // a reload empties it (v2/main.js reloadForPick: the pick rides in the address)
      });
"""


# v2's first paint is the sand panel card itself (the card the page's modules leave on screen), so a page whose modules are late,
# blocked or broken never shows an older card. The panel's rules and the ledger's rows come from their modules (one source each):
# v2/ui/chart/panelCss.js (PANEL_CSS, BOX_CSS), v2/ui/chart/panelPlan.js (PLAN_CSS, ledgerHtml), v2/ui/chart/panelPlates.js (PLATES_CSS)
# (the starts' tiles are drawn once the page knows them). The modules skip their own <style> when the page has it.
V2_CARD_JS = """
const [cs, pp, pl] = await Promise.all(['./v2/ui/chart/panelCss.js', './v2/ui/chart/panelPlan.js', './v2/ui/chart/panelPlates.js'].map((f) => import(f)));
process.stdout.write(JSON.stringify({ map: cs.PANEL_CSS + '\\n' + cs.BOX_CSS, plan: pp.PLAN_CSS + '\\n' + pl.PLATES_CSS, ledger: pp.ledgerHtml({ cond: V2_COND }), go: 'Set sail' }));
"""
V2_COND = "Time · weather · wind"   # the conditions row's words until the page reads the hour, the sky and the wind (panelPlan.js paint)


def v2_card():
    import subprocess
    out = subprocess.run(["node", "--input-type=module", "-e", V2_CARD_JS.replace("V2_COND", json.dumps(V2_COND))], cwd=ROOT, capture_output=True, text=True)
    if out.returncode:
        sys.exit("loading_shell: the panel's modules did not load in node:\n" + out.stderr)
    return json.loads(out.stdout)


# a page that cannot run the game's modules: JavaScript off (<noscript>), or a code chunk that failed to load (v2/engine/chunkRecover.js
# showLoadFailed sets data-load-failed). Either way the card stands on its own, the film and the bar away, its controls dimmed (they need
# the modules), and one line says what to do. __F__: the root's selector, specific enough to beat the company state's hidden card.
V2_FAILED_CSS = """    #lk-load .lk-failed{display:none;margin:4px 0 0;font:400 15px/1.35 var(--lk-ui,var(--lk-font));color:var(--navy);pointer-events:auto}
    #lk-load .lk-failed button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:36px;margin-left:.5em;padding:0 .9em;border:1px solid rgb(28 35 64 / .55);border-radius:999px;background:rgb(247 192 96);color:#1c2340;font:500 15px/1 var(--lk-ui,var(--lk-font));letter-spacing:.04em}
    #lk-load .lk-failed button:focus-visible{outline:2px solid #1c2340;outline-offset:2px}
"""
V2_STANDALONE_CSS = """    __F__ :is(.lk-film,.lk-prog,.lk-company,.lk-corner,.lk-tab,.lk-strip,.lk-veil,.lk-plabel,.lk-invite){display:none!important}
    __F__ :is(.lk-card,.lk-sheet > *,.lk-links,.lk-plan,.lk-status){opacity:1!important;animation:none!important;visibility:visible!important}
    __F__ .lk-card{transform:none!important;pointer-events:auto!important}
    __F__ :is(.lk-ledger > *,.lk-row.plan,.lk-links > .lk-link){opacity:.5!important;pointer-events:none!important}   /* the ledger itself is display:contents: its rows dim */
    __F__ .lk-card .lk-links .lk-link.lk-go{visibility:visible!important;opacity:.5!important}   /* above the panel's own go rule */
    __F__ .lk-failed:not([hidden]){display:block}
    __F__ .lk-foot{--xg:14px}   /* the dividers mid-gap (panelPlan.js fitArt measures it on a live page) */"""


def v2_first_paint(head, body):
    """v2's shell: the old card's art, sketched chart and parchment fallback out; the panel's rules, its ledger and its words in."""
    c = v2_card()
    # the markup: no engraved art (the parchment and the navy N3), no sketched course chart, no light; the ledger before the mode pill;
    # the pill as the panel reads it (Just sail first; panelPlan.js PILL_WORDS); the go button's word
    for pat in (r'      <img class="lk-art-n"[^\n]*\n', r'      <img class="lk-art"[^\n]*\n', r'      <svg class="lk-map".*?</svg>\n', r'      <i class="lk-light"></i>\n'):
        body = sub1(body, pat, "", "v2 first paint: an old card part", regex=True, flags=re.S)
    picks = ('<button class="lk-pick" type="button" role="radio" data-mode="cruise" aria-checked="false">Cruise</button><i class="lk-sep" aria-hidden="true">·</i>'
             '<button class="lk-pick" type="button" role="radio" data-mode="sail" aria-checked="true">Sail</button><i class="lk-sep" aria-hidden="true">·</i>')
    body = sub1(body, picks, '<button class="lk-pick" type="button" role="radio" data-mode="sail" aria-checked="true">Just sail</button>'
                        '<button class="lk-pick" type="button" role="radio" data-mode="cruise" aria-checked="false">Cruise</button><i class="lk-sep" aria-hidden="true">·</i><i class="lk-sep" aria-hidden="true">·</i>', "v2 first paint: the mode picks")
    body = sub1(body, '          <div class="lk-row plan">', '          ' + c["ledger"] + '\n          <div class="lk-row plan">', "v2 first paint: the ledger")
    body = sub1(body, '<button class="lk-link lk-go" type="button" title="enter the mode picked"><span class="pq">ENTER</span></button>',
                        f'<button class="lk-link lk-go" type="button" aria-label="{c["go"]}"><span class="pq">{c["go"]}</span></button>', "v2 first paint: the go button")
    # the foot's short version (v0.9; the desktop card's ::after reads data-short, as birthplaceCard.js sets it)
    body = sub1(body, r'<button class="lk-ver" type="button" data-go="news" data-from="home">Version ([\d.]+)',
                lambda m: f'<button class="lk-ver" type="button" data-go="news" data-from="home" data-short="v{m.group(1)}" aria-label="What\u2019s new in v{m.group(1)}">Version {m.group(1)}', "v2 first paint: the version button", regex=True)
    body = sub1(body, '          <p class="lk-invite"', '          <p class="lk-failed" hidden></p>\n          <noscript><p class="lk-failed">Velia needs JavaScript. Turn it on, then reload.</p></noscript>\n          <p class="lk-invite"', "v2 first paint: the failed line")
    # the head: no ?card=parchment; the card's base without the old art's blurred placeholder; the old card's rules out
    head = sub1(head, r"      if \(/\[\?&\]card=parchment\\b/\.test\(q\)\)[^\n]*\n", "", "v2 first paint: ?card=parchment", regex=True)
    head = sub1(head, r'background:var\(--paper\) url\("data:image/webp;base64,[^"]*"\) 0 0/cover;[^\n]*\n', "background:var(--paper);\n", "v2 first paint: the card's blurred base", regex=True)
    head = strip_old_card_css(head)
    head = sub1(head, "  <!-- lk-load:head:end -->",
                        f'  <style id="lk-mapscreen-css">\n{c["map"]}\n  </style>\n  <style id="lk-panelplan-css">\n{c["plan"]}\n  </style>\n'
                        '  <style>\n' + V2_FAILED_CSS + V2_STANDALONE_CSS.replace("__F__", ":root:not(.lk-nol) #lk-load[data-load-failed]") + '\n  </style>\n'
                        '  <noscript><style>\n' + V2_STANDALONE_CSS.replace("__F__", ":root:not(.lk-nol) #lk-load[data-state]") + '\n  </style></noscript>\n'
                        "  <!-- lk-load:head:end -->", "v2 first paint: the head's end")
    return head, body


OLD_CARD = re.compile(r"\.lk-(?:art|art-n|light|map|course|course-g|wake|wk|dep|wp|wp2|bearing|sloop|rose)(?![\w-])")


def strip_old_card_css(head):
    """The shared shell's rules for the old card's parts, out of v2's copy: a one-line rule loses each selector that names one of them
    (the rule goes when none is left), and html:not([data-card=parchment]) reads html:root (the same specificity, no fallback)."""
    head = head.replace("html:not([data-card=parchment])", "html:root")
    out = []
    for line in head.split("\n"):
        m = re.match(r"^(\s*)([^{}@/\s][^{}]*)\{([^{}]*)\}(\s*(?:/\*.*\*/)?\s*)$", line)
        if m and OLD_CARD.search(m.group(2)):
            sels = [x for x in split_sel(m.group(2)) if not OLD_CARD.search(x)]
            if not sels:
                continue
            line = f"{m.group(1)}{','.join(sels)}{{{m.group(3)}}}{m.group(4)}"
        elif OLD_CARD.search(line) and not line.lstrip().startswith("/*"):
            if re.match(r"^\s*\.lk-(?:map|rose|sloop) [^{]*\{[^}]*\}", line):
                continue
        out.append(line)
    return "\n".join(out)


def split_sel(sel):
    """a selector list split at its top-level commas (not those inside :is(), :not() or attribute values)"""
    parts, depth, cur = [], 0, ""
    for ch in sel:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur); cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [x for x in (y.strip() for y in parts) if x]


def render(auto, v2=False):
    head, body = SRC.read_text().split("<!-- ==== body ==== -->\n")
    sub = {
        "__LL_LOCKUP__": inline_svg(ROOT / "brand/lucidlake/lucidlake-lockup-plush.svg"),
        "__LL_MARK__": inline_svg(ROOT / "brand/lucidlake/lucidlake-mark-plush.svg").replace("#F6F1E7", "currentColor").replace("<svg ", '<svg class="lk-mk" aria-hidden="true" ', 1).replace('id="mp"', 'id="lk-mp"').replace("#mp", "#lk-mp"),
        "__VELIA_WORD__": inline_svg(ROOT / "brand/velia-word-plush.svg").replace("<svg ", '<svg aria-hidden="true" ', 1),
        "__AUTO__": auto,
        "__ROSE__": rose(),
        "__TAGLINE__": TAGLINE,
        "__CHART_BAY__": "\n".join("        " + l for l in (ROOT / "brand/chart-bay.svg").read_text().strip().split("\n")[1:]),
        **course(),
        **lake_subs(),
        **support_subs(v2),
        **mode_subs(),
        **voyage_subs(),
        "__TOKENS__": "\n".join("    " + l if l else l for l in (ROOT / "src/ui/tokens.css").read_text().rstrip("\n").split("\n")),
    }
    if v2:   # v2 only (owner 2026-11-17): the row reads CHART LOG KEYS SETUP; the foot's right link is About, not What's new (it stays in the Help nav and About)
        # 2026-11-18: Log reads Logbook (a voyage logbook, not a programmer's log); the desktop panel's row is SETUP · KEYS · PHOTOBOOK · LOGBOOK
        # (CHART and PHOTOBOOK are hidden by CSS where they do not belong: v2/ui/menuCard.js, v2/ui/chart/panelPlan.js, v2/ui/phoneCard.js)
        body = sub1(body, '<button class="lk-link" type="button" data-go="logbook">Log</button>', '<button class="lk-link" type="button" data-go="chart">Chart</button><button class="lk-link" type="button" data-go="logbook">Logbook</button><button class="lk-link lk-pb" type="button" data-go="photobook">Photobook</button>', "v2 nav: Chart, Logbook and Photobook")   # Photobook sits after Logbook in the source (the phone's list); the panel orders its own row
        body = sub1(body, '<button class="lk-link" type="button" data-go="about">About</button>', "", "v2 nav: About out")
        body = sub1(body, r'<button class="lk-news" type="button" data-go="news" data-from="home" aria-label="[^"]*"><span class="t">What’s new ', '<button class="lk-news" type="button" data-go="about" data-from="home" aria-label="About"><span class="t">About ', "v2 foot: About link", regex=True)
    if v2:   # v2 only (owner 2026-11-18): no hero line on the card (owner 2026-11-24: no "Free · no sign-up" on it either)
        body = sub1(body, '        <p class="lk-sub">__TAGLINE__ <span class="lk-free">__WHAT__</span></p>\n', "", "v2 card: the hero line out")
        body = sub1(body, '<p class="lk-by">__LL_MARK__<span>by Lucid Lake Studio</span></p>', '<p class="lk-hero"><span class="hs1">{_H1}</span><svg class="hw" viewBox="0 0 150 9" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5 C8 0 16 0 24 4.5 S40 9 48 4.5 S64 0 72 4.5 S88 9 96 4.5 S112 0 120 4.5 S136 8 146 3.5 c3 -1.5 5 0 3 2"/></svg><span class="hs2">{_H2}</span></p>\n        <p class="lk-by">__LL_MARK__<span>by Lucid Lake Studio</span></p>', "v2 card: the hero")   # owner 2026-11-19 (header A; owner 2026-11-19: the old slogan, the descriptor's tagline, replaces "Sail a real lake in your browser." on the panel): the panel shows VELIA and the hero line; the studio line stays in the markup (About reads its mark) and is hidden on the panel (v2/ui/chart/panelPlan.js). "Free · no sign-up" left the card (owner, 2026-11-24); the meta description and the share tags keep it
        if SIM:   # the card's top is VELIA and the sim line only (owner, 2026-12-02): no script hero and no wave on the card; the loading screen, the share card and the site keep the hero
            body = sub1(body, r'<span class="hs1">\{_H1\}</span><svg class="hw".*?</svg>', "", "v2 card: the script hero out", regex=True, flags=re.S)
            body = sub1(body, "{_H2}", SIM, "v2 card: the sim line")
        else:   # the slogan's two sentences: a script line and a small-caps line (owner 2026-11-19, pick A)
            _t = TAGLINE.split(". ", 1); body = sub1(body, "{_H1}", _t[0] + ("." if len(_t) > 1 else ""), "v2 card: the script line")
            body = sub1(body, "{_H2}", _t[1] if len(_t) > 1 else "", "v2 card: the small-caps line")
        body = sub1(body, '<div class="lk-bword">Velia</div>', '<div class="lk-bword">Velia</div><p class="lk-bsim">' + SIM + '</p>', "v2 loading brand: the sim line") if SIM else body   # the loading brand block: VELIA, the sim line, then the hero
        body = sub1(body, r'      <div class="lk-lang" inert>\n.*?\n      </div>\n', "", "v2 card: the language chip out", regex=True, flags=re.S)   # no language chip on v2's card: the source link takes its place in the foot
        body = sub1(body, '</small></div>\n        <small class="lk-ver">', '</small></div>\n        ' + source_link() + '\n        <small class="lk-ver">', "v2 foot: the source link")
        body = sub1(body, r'<small class="lk-ver">(.*?)</small>', r'<button class="lk-ver" type="button" data-go="news" data-from="home">\1</button>', "v2 foot: the version button", regex=True, flags=re.S)   # owner 2026-11-19: the version is a button too (it opens What's new); birthplaceCard.js names it "What's new in v0.7"
    if v2:   # v2 only (owner 2026-11-19: "the default navy and white is enough"): pages and menus stay navy and cream at night; v1's tokens.css and shell keep the night red
        sub["__TOKENS__"] = v2_navy_tokens(sub["__TOKENS__"])
        head = sub1(head, r"    /\* night \(src/ui/theme\.js\): the lit parchment[^\n]*\n    :root\[data-lk-theme=night\] #lk-load\[data-state=menu\]:not\(\[data-pg\]\) \.lk-card\{filter:[^\n]*\n", "", "v2 head: the card's night sepia", regex=True)   # the card's night sepia
    if v2:   # v2 installs no "Best on a desktop browser" note (the iPad is the game; a phone has its own line on its card): its foot rules go. v1's pages keep them (src/ui/desktopNote.js)
        head = sub1(head, '; a phone\'s first visit adds "Best on a desktop browser · Why?" as its last caption */', ' */', "v2 head: the foot's note comment")
        head = sub1(head, r"    #lk-load \.lk-links \.lk-best\{[^\n]*\n    #lk-load \.lk-links \.lk-best \.lk-why\{[^\n]*\n    #lk-load \.lk-links \.lk-best \.lk-why::after\{[^\n]*\n", "", "v2 head: the note's rules", regex=True)
        head = sub1(head, "#lk-load .lk-ver,#lk-load .lk-links .lk-best{display:none}", "#lk-load .lk-ver{display:none}", "v2 head: the note's phone rule")
    if v2: head = sub1(head, "      var q = location.search, H = document.documentElement;\n", V2_STORAGE_JS + "      var q = location.search, H = document.documentElement;\n", "v2 head: the storage script")
    if v2:   # the still: picked per visit (V2_STILL_JS), so the static golden preload and img source go
        head = sub1(head, "      var q = location.search, H = document.documentElement;\n", "      var q = location.search, H = document.documentElement;\n" + V2_STILL_JS, "v2 head: the still script")
        head = sub1(head, r'  <link rel="preload" as="image" href="/brand/stills/reel-golden-1920\.webp"[^\n]*\n', "", "v2 head: the golden preload", regex=True)
        body = sub1(body, r'<img class="lk-still"[^>]*/>', lambda m: V2_STILL_IMG, "v2 card: the still img", regex=True)
        body = sub1(body, r'(<div class="lk-plabel"[^\n]*</div>)', lambda m: m.group(1) + V2_PLABEL_JS, "v2 card: the still's caption", regex=True)
    head = sub1(head, "__V2_OUT_CSS__\n", V2_OUT_CSS + "\n" + V2_STILL_CAP_CSS + "\n" + V2_CARD_CSS + "\n" + V2_GH_CSS + "\n" + V2_BRAND_CSS + "\n" + V2_SAND_CSS + "\n" if v2 else "", "the __V2_OUT_CSS__ line")
    if v2:   # the language chip's rules (the shared shell's) leave v2's page with the chip
        head = "\n".join(l for l in head.split("\n") if "lk-lang" not in l and "/* the language (owner" not in l and "/* the language: text only" not in l)   # a whole line: v1's pages keep no blank line
    for k, v in sub.items():
        head, body = head.replace(k, v), body.replace(k, v)
    if v2:
        head, body = v2_first_paint(head, body)
    return head.rstrip("\n"), body.rstrip("\n").replace(" >\n", ">\n")


def splice(text, head, body):
    text = re.sub(r"  <!-- lk-load:head .*?<!-- lk-load:head:end -->", lambda m: head, text, count=1, flags=re.S)
    desc = DESC
    text = re.sub(r"<title>[^<]*</title>", lambda m: f"<title>{TITLE}</title>", text, count=1)
    text = re.sub(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")', lambda m: m.group(1) + SHARE_TITLE + m.group(2), text)
    text = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + desc + m.group(2), text)
    text = re.sub(r'(<meta (?:property="og:description"|name="twitter:description") content=")[^"]*(")', lambda m: m.group(1) + SHARE_DESC + m.group(2), text)
    text = re.sub(r'(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*(")', lambda m: m.group(1) + SHARE_URL + m.group(2), text)
    text = re.sub(r'(<meta property="og:image:alt" content=")[^"]*(")', lambda m: m.group(1) + SHARE_CARDS[SHARE_IMAGE] + m.group(2), text)
    return re.sub(r"  <!-- lk-load:body -->.*?<!-- lk-load:body:end -->", lambda m: body, text, count=1, flags=re.S)


def main():
    check = "--check" in sys.argv
    stale = []
    for page, auto in PAGES.items():
        head, body = render(auto, v2=page == ROOT / "v2/index.html")
        old = page.read_text()
        if "lk-load:head" not in old or "lk-load:body" not in old:
            sys.exit(f"{page}: no lk-load markers")
        new = splice(old, head, body)
        if new != old:
            if check:
                stale.append(str(page.relative_to(ROOT)))   # v2/index.html, not a second "index.html"
            else:
                page.write_text(new)
    if check and stale:
        sys.exit("stale: " + ", ".join(stale))
    print("loading shell current" if check else "loading shell written")


if __name__ == "__main__":
    main()
