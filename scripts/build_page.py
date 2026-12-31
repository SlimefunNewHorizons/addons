#!/usr/bin/env python3
"""Generate the public site in docs/ from site/*.html, addons.json and the snapshots in data/."""
import datetime, html, json, pathlib, re, shutil

root = pathlib.Path(__file__).resolve().parent.parent
load = lambda p: json.loads((root / p).read_text(encoding="utf-8"))
esc = lambda s: html.escape(str(s or ""), quote=True)
data, mirror, licenses, boot = load("addons.json"), load("data/mirror.json"), load("data/licenses.json"), load("data/clean-boot.json")
by_name = {k.lower(): k for k in mirror}
results = {k.lower(): v for k, v in boot["results"].items()}
SITE = load("data/site.json")["url"]
PACK = "https://pack.drakescraft.cl"
MC = data["minecraft"]
PLUGIN_SITES = {"Vault": "https://www.spigotmc.org/resources/vault.34315/", "LuckPerms": "https://luckperms.net/download", "PlaceholderAPI": "https://www.spigotmc.org/resources/placeholderapi.6245/",
                "ProtocolLib": "https://github.com/dmulloy2/ProtocolLib/releases", "WorldGuard": "https://enginehub.org/worldguard", "WorldEdit": "https://enginehub.org/worldedit"}
EXTERNAL_CLASSES = {"net/milkbowl/vault": "Vault", "net/luckperms": "LuckPerms"}
COLORS = {"Machines & Energy": "#e0823d", "Utilities & Tweaks": "#8fa3ad", "Drakes Suite": "#c9a227", "Storage & Logistics": "#b07a3a", "Farming, Food & Nature": "#6fae48",
          "Magic & Alchemy": "#a463c9", "Combat & Warfare": "#cf4b45", "Libraries & Core": "#4f93c4", "Multiverse (by Chagui68)": "#2fa39a", "Server plugins": "#6f7fd0"}

items = []
for a in data["addons"]:
    if a["name"].lower() in by_name and not licenses.get(a["repo"], {}).get("archived"):
        # Generated placeholder descriptions repeat the name and category; keep only the useful part.
        m = re.match(re.escape(a["name"]) + r": (.+) addon for Slimefun 6 on Minecraft", a["description"])
        text = (m[1][0].upper() + m[1][1:]) if m else a["description"].rstrip("!.")
        items.append({"name": a["name"], "key": by_name[a["name"].lower()], "repo": a["repo"], "category": a["category"], "text": text + ".", "author": a["author"]})
total = len(items)
for n, (cat, text, author) in load("data/extra.json").items():
    assert licenses[mirror[n]["repo"]]["license"], f"{n} has no declared license"
    items.append({"name": n.replace("Slimefun6", "Slimefun 6"), "key": n, "repo": mirror[n]["repo"], "category": cat, "text": text, "author": author})
items.sort(key=lambda a: a["name"].lower())
pages_by_plugin = {a["key"].lower(): a for a in items} | {"slimefun": next(a for a in items if a["key"] == "Slimefun6")}
slug = lambda a: re.sub(r"[^a-z0-9]+", "-", a["key"].lower()).strip("-")
file_url = lambda b: PACK + esc(b["url"])

def state(a):
    r = results.get(a["key"].lower())
    if a["key"] == "Slimefun6":
        return "ok", "Starts on a clean server"
    if not r:
        return "", "Not tested on a clean server"
    errors = "\n".join(r.get("errors", []))
    outside = r.get("external") or [n for c, n in EXTERNAL_CLASSES.items() if c in errors]
    if outside:
        return "", "Also needs " + " and ".join(outside)
    if r["ok"]:
        return "ok", "Starts on its own"
    return "warn", "Fails on a clean server"

def cube(cat, color=""):
    k = color or COLORS[cat]
    return (f'<svg class="cube" viewBox="0 0 36 40" aria-hidden="true"><path fill="{k}" d="M18 0l18 10v20L18 40 0 30V10z"/><path fill="#fff" opacity=".38" d="M18 0l18 10-18 10L0 10z"/>'
            '<path opacity=".3" d="M36 10v20L18 40V20z"/><path fill="#fff" opacity=".45" d="M18 5l9 5-9 5-9-5z"/><path opacity=".28" d="M4 17l5 3v5l-5-3zM9 25l5 3v5l-5-3z"/></svg>')

def needs(a, base=""):
    out = []
    for d in dict.fromkeys(mirror[a["key"]]["depend"] + (results.get(a["key"].lower(), {}).get("external") or [])):
        if d != "Slimefun" or base:
            hit = pages_by_plugin.get(d.lower())
            out.append(f'<a href="{base}addon/{slug(hit)}.html">{esc(hit["name"])}</a>' if hit else f'<a href="{PLUGIN_SITES[d]}">{esc(d)}</a>' if d in PLUGIN_SITES else esc(d))
    return ", ".join(out)

def credit(a):
    return f'By {esc(a["author"])}' if a["author"] else "Author listed in the source"

def license_of(a):
    return esc(licenses.get(a["repo"], {}).get("license") or "Own terms, see source")

def fmt_size(n):
    return f"{n / 1024:.1f} KB" if n < 1048576 else f"{n / 1048576:.2f} MB"

def card(a):
    (cls, text), need, b = state(a), needs(a), mirror[a["key"]]["builds"][0]
    q = esc(" ".join((a["name"], a["text"], a["author"] or "", a["category"])).lower())
    return (f'<article class="card panel" data-q="{q}" data-c="{esc(a["category"])}" data-s="{int(cls == "ok")}"><div class="name">{cube(a["category"])}<h3><a href="addon/{slug(a)}.html">{esc(a["name"])}</a></h3></div>'
            f'<p>{esc(a["text"])}</p><div class="state {cls}">{esc(text)}</div><div class="meta">{credit(a)}<br>License: {license_of(a)}' + (f"<br>Needs: {need}" if need else "") + '</div>'
            f'<div class="links"><a href="{file_url(b)}" aria-label="Download {esc(a["name"])} {esc(b["version"])}">Download</a><a href="addon/{slug(a)}.html">Versions</a><a href="https://github.com/SlimefunNewHorizons/{esc(a["repo"])}">GitHub</a></div></article>')

def change(b, repo):
    commit = f'<br><a href="{repo}/commit/{esc(b["commit"])}">Commit {esc(b["commit"][:7])}</a>' if re.fullmatch(r"[0-9a-f]{7,40}", b["commit"] or "") else ""
    return (esc(b["note"]) or "No notes for this file") + commit

def build_row(a, x, repo):
    ref_parts = [f'build #{x["id"]}' if x.get("id") else "", esc(x["channel"]) if x.get("channel") else ""]
    ref = " · ".join(p for p in ref_parts if p)
    ref_html = f' <span class="meta">({ref})</span>' if ref else ""
    sha_html = f'<br><span class="meta">SHA-256: <code title="{esc(x["sha256"])}">{esc(x["sha256"][:12])}</code></span>' if x.get("sha256") else ""
    return f'<tr><td>{esc(x["version"])}{ref_html}<br><span class="meta">{x["date"]}</span></td><td>{change(x, repo)}{sha_html}</td><td><a href="{file_url(x)}" aria-label="Download {esc(a["name"])} {esc(x["version"])} ({x["date"]})">Download</a><br><span class="meta">{fmt_size(x["size"])}</span></td></tr>'

def detail(a):
    m, (cls, text) = mirror[a["key"]], state(a)
    b, repo, errors = m["builds"][0], "https://github.com/SlimefunNewHorizons/" + esc(a["repo"]), results.get(a["key"].lower(), {}).get("errors", [])
    warning = ""
    if cls == "warn":
        err_html = f'<p><code>{esc(errors[-1])}</code></p>' if errors else ""
        warning = f'<div class="note" role="alert"><p><b>Warning: this addon failed our clean server test on {boot["date"]}.</b> It may work next to other plugins that carry the missing part. The log said:</p>{err_html}</div>'
    elif cls == "" and text == "Not tested on a clean server":
        warning = '<div class="note" role="note"><p><b>Untested on a clean server.</b> This addon has not been verified in our automated clean-server startup test yet. Back up your server before installing it.</p></div>'
    rows = "".join(build_row(a, x, repo) for x in m["builds"])
    facts = [("Works with", f"Minecraft {MC}, Java {b['java']} or newer"), ("Needs", needs(a, "../") or "Nothing else"), ("Clean server test", f'<span class="{cls}">{esc(text)}</span>'),
             ("Author", esc(a["author"]) or "See the source"), ("License", license_of(a))]
    if m["commands"]:
        facts.append(("Commands", " ".join(f"<code>/{esc(c)}</code>" for c in m["commands"][:12])))
    links = f'<a href="{repo}">Source code</a>' + f'<a href="../report.html#addon={slug(a)}">Report a bug</a>' + (f'<a href="https://slimefunnewhorizons.github.io/{esc(a["repo"])}/">Its own website</a>' if licenses.get(a["repo"], {}).get("site") else "")
    return (f'<div class="top"><p><a href="../addons.html">All addons</a></p><div class="title">{cube(a["category"])}<h1>{esc(a["name"])}</h1></div><p style="font-size:1.15rem;margin-top:16px">{esc(a["text"])}</p>'
            f'{warning}<div class="btns"><a class="btn" href="{file_url(b)}" aria-label="Download {esc(a["name"])} {esc(b["version"])}">Download {fmt_size(b["size"])}</a><a class="btn alt" href="../islands.html#{slug(a)}">Visit its island</a></div><div class="split"><div><h2>Versions</h2><div class="scroll"><table><thead><tr><th>Version</th><th>What changed</th><th>File</th></tr></thead><tbody>{rows}</tbody></table></div>'
            f'<p class="meta" style="margin-top:14px">SHA-256 of the newest file: <code>{b["sha256"]}</code></p></div>'
            f'<aside class="panel"><dl>{"".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in facts)}</dl><div class="links" style="margin-top:14px">{links}</div></aside></div>{in_addon(a)}{latest(a)}</div>')

# ---- item list, how to play and textures (docs/wiki comes from build_items.py) ----
wiki, tex, blocks = load("docs/wiki/index.json"), load("data/textures.json"), load("data/multiblocks.json")
item_at = {i: k for k, i in enumerate(wiki["id"])}
anchor = lambda n: re.sub(r"[^a-z]+", "-", n.lower())
def pic(t, base=""):
    return f'<i class="ic" style="background-image:url({base}wiki/{t >> 8}.webp);background-position:{(t & 15) / .15:.3f}% {(t >> 4 & 15) / .15:.3f}%"></i>'
def pick(i, base=""):
    k = item_at[i]
    return f'<a class="pick" href="{base}items.html#{esc(i)}">{pic(wiki["t"][k], base)}{esc(wiki["n"][k])}</a>'
def in_addon(a):
    """A sample of the addon's items, spread over its categories, with real pictures first."""
    w = next((w for w in wiki["A"] if w["p"] == slug(a)), None)
    if not w:
        return ""
    mine = range(w["f"], w["f"] + w["k"])
    turn, order = {}, []
    for k in sorted(mine, key=lambda k: wiki["o"][k] == "0"):
        turn[wiki["c"][k]] = turn.get(wiki["c"][k], 0) + 1
        order.append((wiki["o"][k] == "0", turn[wiki["c"][k]], k))
    seen, some = set(), []
    for _, _, k in sorted(order):
        if wiki["t"][k] not in seen and len(some) < 18:
            seen.add(wiki["t"][k]); some.append(k)
    return (f'<section><h2>Items in this addon</h2><p>{w["k"]:,} {"item" if w["k"] == 1 else "items"} with recipes and uses. Pick one to open it.</p><div class="picks">{"".join(pick(wiki["id"][k], "../") for k in some)}</div>'
            f'<div class="btns"><a class="btn" href="../items.html?addon={w["s"]}">{"See it in the item list" if w["k"] == 1 else "See all " + format(w["k"], ",")}</a></div></section>')
made = {m: sum(1 for a in wiki["A"] for row in load(f"docs/wiki/d/{a['s']}.json") if row[0] == k) for k, m in enumerate(wiki["M"]) if m in {b["n"] for b in blocks}}
def build(b):
    layers = [[b["k"].get(c, "") for c in row] for row in b["p"] if row.strip(".")]
    on = b["click"].split(",")[0]
    rows = "".join("<li>" + ", ".join(f'<span class="click">{esc(n)}</span>' if n == on else esc(n) for n in row if n) + "</li>" for row in layers)
    count = f'<div class="meta">Makes {made[b["n"]]:,} items in our list</div>' if made.get(b["n"], 0) > 1 else ""
    return (f'<article class="card panel" id="{anchor(b["n"])}"><div class="pic"><img src="wiki/build/{anchor(b["n"])}.webp" alt="{esc(b["n"])} built from blocks" loading="lazy"></div><h3>{esc(b["n"])}</h3><p>{esc(b["use"])}</p>'
            f'<ul class="rows" aria-label="Blocks, top to bottom">{rows}</ul><div class="meta">Right-click: <b class="click">{esc(b["click"])}</b></div>{count}</article>')
PATH = [("Resources", "Dust, ingots and alloys", "STEEL_INGOT"), ("Armor and tools", "Better gear and special pickaxes", "EXPLOSIVE_PICKAXE"), ("Talismans and magic", "Passive effects and staffs", "STAFF_WIND"), ("Technical parts", "Motors, magnets and circuits", "ELECTRIC_MOTOR"),
        ("GPS", "Transmitters, geo resources, teleporters", "GPS_CONTROL_PANEL"), ("Androids", "Robots that mine, farm and fish", "PROGRAMMABLE_ANDROID"), ("Electricity", "Generators and automatic machines", "ENERGY_REGULATOR"), ("Cargo", "Move items between machines", "CARGO_MANAGER")]
def wall():
    seen, out = set(), []
    for step in (37, 41, 53, 29, 31):
        for k in range(0, len(wiki["id"]), step):
            t = wiki["t"][k]
            if wiki["o"][k] == "1" and t >> 8 in (0, 2, 7, 12) and t not in seen:
                seen.add(t); out.append(pic(t))
            if len(out) == 54: return "".join(out)
    return "".join(out)
link = lambda n, u: f'<a href="{esc(u.strip())}">{esc(n)}</a>' if u.strip().startswith("https://") else f"<span>{esc(n)}</span>"
pct = lambda n: f'{n / tex["items"] * 100:.0f}'

# ---- commits and branches (data/activity.json comes from refresh_activity.py) ----
act = load("data/activity.json")
GH = "https://github.com/SlimefunNewHorizons/"
KINDS = {"feat": ("New", "new"), "fix": ("Fix", "fix"), "perf": ("Faster", "new")}
by_repo = {}
for a in items: by_repo.setdefault(a["repo"].lower(), a)
def date(t, year=False):
    d = datetime.date.fromisoformat(t[:10])
    return f"{d.day} {d:%B}" + (f" {d.year}" if year else "")
def commit_row(c, repo="", base=""):
    head = re.sub(r"\s*\[skip ci\]", "", c["msg"], flags=re.I)
    m = re.match(r"([a-zA-Z]+)(?:\([^)]*\))?!?:\s*(.+)$", head)
    kind = KINDS.get(m[1].lower()) if m else ("Change", "")
    upkeep = not kind or c["by"].endswith("[bot]") or head.lower().startswith("merge ")
    text = m[2][0].upper() + m[2][1:] if m else head
    where = f'<a href="?project={esc(repo)}">{esc(repo)}</a>, ' if repo and not base else ""
    return upkeep, (f'<article class="commit" data-id="{c["id"]}" data-up="{int(upkeep)}" data-p="{esc(repo)}" data-a="{esc(c["by"])}"><b class="kind {"" if upkeep else kind[1]}">{"Upkeep" if upkeep else kind[0]}</b><div><a class="msg" href="{GH}{esc(repo)}/commit/{c["id"]}">{esc(text)}</a>'
                    f'<span class="meta">{where}{esc(c["in"])}, by {esc(c["by"])}</span></div><time class="meta" datetime="{c["at"]}">{date(c["at"]) if base else c["at"][11:16] + " UTC"}</time></article>')
def branches(r, some=8):
    return '<div class="tags">' + "".join(f'<a class="tag{" main" if b["n"] == r["main"] else ""}" href="{GH}{esc(r["name"])}/tree/{esc(b["n"])}">{esc(b["n"])}</a>' for b in r["branches"][:some]) + (f'<a class="tag" href="{GH}{esc(r["name"])}/branches">{r["total"] - min(some, len(r["branches"]))} more</a>' if r["total"] > min(some, len(r["branches"])) else "") + "</div>"
tracked = [r for r in act["repos"] if r["name"] != ".github"]
def real(r):
    return next((c for c in r["commits"] if not commit_row(c)[0]), None)
hot = sorted((r for r in tracked if real(r)), key=lambda r: real(r)["at"], reverse=True)[:12]
def act_card(r):
    a, c = by_repo.get(r["name"].lower()), real(r)
    title = f'<a href="addon/{slug(a)}.html">{esc(a["name"])}</a>' if a else f'<a href="{GH}{esc(r["name"])}">{esc(r["name"])}</a>'
    text = re.sub(r"^[a-zA-Z]+(\([^)]*\))?!?:\s*|\s*\[skip ci\]", "", c["msg"], flags=re.I)
    rel = f'<br>Latest release: {esc(r["release"]["tag"])}, {date(r["release"]["at"], True)}' if r["release"] else ""
    return (f'<article class="card panel"><div class="name">{cube(a["category"]) if a else cube(None, "#5f9b3d")}<h3>{title}</h3></div><p>{esc(text[0].upper() + text[1:])}</p><div class="meta">{date(c["at"])}, by {esc(c["by"])}{rel}</div>{branches(r, 3)}'
            f'<div class="links"><a href="?project={esc(r["name"])}">All commits</a><a href="{GH}{esc(r["name"])}">GitHub</a></div></article>')
def act_log():
    days = {}
    for r in tracked:
        for c in r["commits"]: days.setdefault(c["at"][:10], []).append((c["at"], commit_row(c, r["name"])[1]))
    return "".join(f'<div><h3>{date(d, True)}</h3>{"".join(x for _, x in sorted(l, key=lambda t: t[0], reverse=True))}</div>' for d, l in sorted(days.items(), reverse=True))
def latest(a):
    r = next((r for r in tracked if r["name"].lower() == a["repo"].lower()), None)
    if not r or not r["commits"]:
        return ""
    rows = "".join(commit_row(c, r["name"], "../")[1] for c in r["commits"][:5])
    return f'<section><h2>Latest commits</h2><p>Work on the source code. It may not be in a download yet.</p>{rows}<div style="margin-top:14px">{branches(r)}</div><p style="margin-top:14px"><a href="../updates.html?project={esc(r["name"])}">Follow this project</a></p></section>'

# ---- islands: one per addon (scenes in docs/static/world-scenes.js, icons from build_islands.py) ----
isle = load("data/islands.json")
of_page = {w["p"]: w for w in wiki["A"] if w.get("p")}
def isle_text(a):
    w = of_page.get(slug(a))
    if a["text"].rstrip(".").lower() != a["category"].lower().replace("&", "and"):
        return a["text"]
    names = [x[1] for x in isle["items"].get(w["s"], [])[:3]] if w else []
    if len(names) < 2:
        return a["text"]
    return f"Adds {w['k']:,} items, such as " + ", ".join(names[:-1]) + " and " + names[-1] + "."
isles = [{"s": slug(a), "n": a["name"], "c": a["category"], "t": isle_text(a), "a": a["author"] or "", "k": of_page[slug(a)]["k"] if slug(a) in of_page else 0, "w": of_page[slug(a)]["s"] if slug(a) in of_page else "", "i": isle["items"].get(of_page[slug(a)]["s"], []) if slug(a) in of_page else []} for a in items]
drawn = set(re.findall(r"^    '?([a-z0-9-]+)'?: \['", (root / "docs/static/world-scenes.js").read_text(encoding="utf-8"), re.M))
for a in items:
    if slug(a) not in drawn: print("no island scene for", slug(a))
(root / "docs/islands.json").write_text(json.dumps({"rows": isle["rows"], "islands": isles}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
reportoptions = "".join(f'<optgroup label="{esc(c)}">' + "".join(f'<option value="{slug(a)}">{esc(a["name"])}</option>' for a in items if a["category"] == c) + "</optgroup>" for c in dict.fromkeys(a["category"] for a in items))
islelist = "".join(f'<h3 style="margin:22px 0 10px">{esc(c)}</h3><div class="tags">' + "".join(f'<a class="tag" href="#{slug(a)}">{esc(a["name"])}</a>' for a in items if a["category"] == c) + "</div>" for c in dict.fromkeys(a["category"] for a in items))

starter = load("data/starter.json")
bad = [n for n in starter if n != "Slimefun6" and not results.get(n.lower(), {}).get("ok")]
assert not bad, f"starter addons must pass the clean start test: {bad}"
slot = lambda url, name, text: f'<a class="slot" href="{url}"><b>{name}</b>{text}</a>'
nice = lambda n: re.sub(r"(?<=[a-z])(?=[A-Z])", "<wbr>", n.replace("Slimefun6", "Slimefun 6"))
bench = (slot("https://adoptium.net/temurin/releases/?version=25", "Java 25", "runs it") + slot(f"https://api.purpurmc.org/v2/purpur/{MC}/latest/download", "Purpur", f"server {MC}")
         + "".join(slot(f"addon/{slug(pages_by_plugin[n.lower()])}.html", nice(n), esc(t[0])) for n, t in starter.items()))
states = [state(a) for a in items if a["key"].lower() in results]
ok, outside = sum(c == "ok" for c, _ in states), sum(c == "" for c, _ in states)
dc = load("data/drakescraft.json")
tile = lambda name, text, url="", color="#6fae48": (f'<article class="card panel"><div class="name">{cube(None, color)}<h3>' + (f'<a href="{url}">{esc(name)}</a>' if url else esc(name)) + f'</h3></div><p>{esc(text)}</p></article>')
values = {
    "modes": "".join(tile(n, x, color=c) for (n, x), c in zip(dc["modes"], ["#86dc55", "#8a6a48", "#6fb7e8", "#c9a227", "#6fae48", "#cf6b45"])),
    "pages": "".join(tile(n, x, u, "#4f93c4") for n, x, u in dc["pages"]),
    "repos": "".join(tile(n, x, "https://github.com/SlimefunNewHorizons/" + n, "#8fa3ad") for n, x in dc["repos"]),
    "mc": MC, "total": str(total), "all": str(len(items)), "tested": str(len(states)), "ok": str(ok), "outside": str(outside), "bad": str(len(states) - ok - outside), "pct": f"{ok / len(states) * 100:.0f}",
    "builds": str(sum(len(mirror[a["key"]]["builds"]) for a in items)), "testdate": boot["date"], "bench": bench,
    "starter": "".join(f'<tr><td><b>{n.replace("Slimefun6", "Slimefun 6")}</b></td><td>{esc(t[1])}</td><td><a href="{file_url(mirror[by_name[n.lower()]]["builds"][0])}" aria-label="Download {esc(n.replace("Slimefun6", "Slimefun 6"))} {esc(mirror[by_name[n.lower()]]["builds"][0]["version"])}">Download</a></td></tr>' for n, t in starter.items()),
    "options": "".join(f"<option>{esc(c)}</option>" for c in sorted({a["category"] for a in items})), "cards": "".join(map(card, items)),
    "reportoptions": reportoptions, "islecount": str(len(items)), "islelist": islelist,
    "actrepos": str(len(tracked)), "actiso": act["checked"], "actchecked": date(act["checked"], True) + " at " + act["checked"][11:16] + " UTC", "actcards": "".join(map(act_card, hot)), "actlog": act_log(),
    "actoptions": "".join(f"<option>{esc(r['name'])}</option>" for r in sorted(tracked, key=lambda r: r["name"].lower()) if r["commits"]), "actauthors": "".join(f"<option>{esc(n)}</option>" for n in sorted({c["by"] for r in tracked for c in r["commits"]}, key=str.lower)),
    "actbranches": str(sum(len(r["branches"]) for r in tracked)), "acttable": "".join(f'<tr><td><a href="{GH}{esc(r["name"])}">{esc(r["name"])}</a></td><td>{branches(r)}</td><td>{esc(r["release"]["tag"]) + "<br><span class=meta>" + date(r["release"]["at"], True) + "</span>" if r["release"] else "None"}</td></tr>' for r in sorted(tracked, key=lambda r: r["name"].lower())),
    "itemcount": f'{tex["items"]:,}', "itemaddons": str(sum(a["n"] != "Slimefun" for a in wiki["A"])), "itemdate": wiki["gen"], "chests": f'{tex["all"] - tex["items"] + 32:,}', "builds": "".join(map(build, blocks)),
    "dustpicks": "".join(map(pick, ("IRON_DUST", "GOLD_DUST", "COPPER_DUST", "TIN_DUST", "ZINC_DUST", "ALUMINUM_DUST", "MAGNESIUM_DUST", "LEAD_DUST", "SILVER_DUST", "SIFTED_ORE", "GOLD_PAN"))),
    "path": "".join(f'<a href="items.html#{i}">{pic(wiki["t"][item_at[i]])}<div><b>{esc(n)}</b><span>{esc(x)}</span></div></a>' for n, x, i in PATH), "wall": wall(), "door1": "".join(pic(wiki["t"][item_at[i]]) for i in ("ELECTRIC_MOTOR", "GILDED_IRON", "POWER_CRYSTAL", "HEATING_COIL")), "door3": "".join(pic(wiki["t"][item_at[i]]) for i in ("STAFF_WIND", "ANCIENT_RUNE_FIRE", "EXPLOSIVE_PICKAXE", "REINFORCED_ALLOY_INGOT")),
    "packurl": tex["pack"]["url"], "packver": tex["pack"]["version"], "packmb": f'{tex["pack"]["size"] / 1048576:.1f}', "packsha": tex["pack"]["sha1"], "packids": f'{tex["pack"]["ids"]:,}', "packmodels": f'{tex["pack"]["models"]:,}', "packtextures": f'{tex["pack"]["textures"]:,}',
    "covered": f'{tex["covered"]:,}', "pubpct": pct(tex["by_pack"]["texture"]), "srvpct": pct(tex["by_pack"]["server"]), "credits": "".join(link(n, u) for n, u in ({"DrakesCraft": "https://github.com/SlimefunNewHorizons/drakescraft-texture-pack"} | tex["pack"]["credits"] | load("data/wiki-sources.json")["moved_credits"]).items()),
    "coverage": "".join(f'<tr><td><a href="items.html?addon={a["s"]}">{esc(a["n"])}</a></td><td>{a["items"]}</td><td>{a["texture"]}</td><td>{a["texture"] + a["server"]}</td></tr>' for a in tex["addons"]),
}
fill = lambda p: re.sub(r"\{\{(\w+)\}\}", lambda m: values[m[1]], (root / f"site/{p}.html").read_text(encoding="utf-8"))
TODAY = max(b["date"] for m in mirror.values() for b in m["builds"])
nav = {"index": "Home", "guide": "Guide", "addons": "Addons", "islands": "Islands", "items": "Items", "learn": "How to play", "textures": "Textures", "updates": "Updates", "report": "Report a bug", "drakescraft": "DrakesCraft"}
urls = []

JACK = {"@type": "Person", "@id": SITE + "#jackstar", "name": "JackStar6677-1", "url": "https://github.com/JackStar6677-1"}
ORG = {"@type": "Organization", "@id": SITE + "#org", "name": "DrakesCraft Labs", "url": "https://web.drakescraft.cl/", "sameAs": ["https://github.com/SlimefunNewHorizons", "https://discord.gg/rv3vtXZTk7", "https://discord.gg/BfV4ve3ZNY"], "founder": JACK, "sponsor": {"@id": JACK["@id"]}}

def crumbs(*steps):
    return {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": SITE + u} for i, (n, u) in enumerate((("Home", ""),) + steps, 1)]}

def software(a):
    b = mirror[a["key"]]["builds"][0]
    out = {"@type": "SoftwareApplication", "name": a["name"], "description": a["text"], "applicationCategory": "GameApplication", "applicationSubCategory": "Minecraft server plugin", "operatingSystem": f"Minecraft {MC}, Java {b['java']} or newer",
           "softwareVersion": b["version"], "datePublished": b["date"], "downloadUrl": PACK + b["url"], "fileSize": f"{b['size'] // 1024} KB", "url": f"{SITE}addon/{slug(a)}.html", "isAccessibleForFree": True,
           "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "publisher": {"@id": SITE + "#org"}}
    if a["author"]:
        out["author"] = [{"@type": "Person", "name": n.strip()} for n in a["author"].split(",")]
    lic = licenses.get(a["repo"], {}).get("license")
    if lic:
        out["license"] = f"https://spdx.org/licenses/{lic}.html"
    return out

def write(path, title, desc, body, base="", active="", graph=(), changed=None):
    url = SITE + ("" if path == "index.html" else path)
    if path != "404.html":
        urls.append((url, changed or TODAY))
    ld = json.dumps({"@context": "https://schema.org", "@graph": [ORG, *graph]}, ensure_ascii=False).replace("<", "\\u003c")
    menu = "".join(f'<a href="{base}{p}.html"{" aria-current=page" if p == active else ""}>{t}</a>' for p, t in nav.items())
    scene = f'<script type="module" src="{base}static/scene.js"></script>' if active == "index" else ""
    out = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(desc)}"><meta name="theme-color" content="#0a1811"><link rel="canonical" href="{url}">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Slimefun 6"><meta property="og:image" content="{SITE}static/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="manifest" href="{base}site.webmanifest"><link rel="alternate" type="text/plain" title="Summary for AI agents" href="{base}llms.txt"><script type="application/ld+json">{ld}</script>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Cpath fill='%2386dc55' d='M0 0h8v8H0z'/%3E%3Cpath fill='%2317301f' d='M1 2h2v2H1zM5 2h2v2H5zM4 5h1v1H4z'/%3E%3C/svg%3E">
<link rel="stylesheet" href="{base}static/site.css"></head><body><canvas id="grid" aria-hidden="true"></canvas><a class="skip" href="#main">Skip to content</a>
<header><div class="wrap"><a class="brand" href="{base}index.html"><i></i>Slimefun 6</a><nav aria-label="Main">{menu}<a href="{base}index.html#discord">Discord</a><button id="sound" type="button">Sound on</button></nav></div></header>
<main id="main" class="wrap">{body}</main>
<footer><div class="wrap"><div class="credits">
<div class="who"><a href="https://github.com/JackStar6677-1"><img src="{base}static/jackstar.webp" alt="JackStar6677-1 on GitHub" width="56" height="56" loading="lazy"></a><p><b>Sponsored by <a href="https://github.com/JackStar6677-1">JackStar6677-1</a></b><br>Founder and maintainer</p></div>
<div class="who"><a href="https://web.drakescraft.cl/"><img src="{base}static/drakescraft.webp" alt="DrakesCraft website" width="56" height="56" loading="lazy"></a><p><b>Built around <a href="https://web.drakescraft.cl/">DrakesCraft</a></b><br>The server that uses this set daily</p></div>
<div class="who"><i class="star" aria-hidden="true"></i><p><b>Runs on Star</b><br>The server that builds and serves the plugin files</p></div></div>
<p class="links"><a href="https://github.com/JackStar6677-1">JackStar6677-1 on GitHub</a><a href="https://github.com/SlimefunNewHorizons">SlimefunNewHorizons on GitHub</a><a href="https://discord.gg/BfV4ve3ZNY">Slimefun: New Horizons Discord (help and addons)</a><a href="https://discord.gg/rv3vtXZTk7">DrakesCraft Discord (our server)</a><a href="https://web.drakescraft.cl/index-en.html">DrakesCraft website</a><a href="https://github.com/SlimefunNewHorizons/Slimefun6">Slimefun 6 source</a><a href="https://maven.drakescraft.cl">Maven for developers</a></p>
<p>Independent community project by DrakesCraft Labs, not affiliated with Mojang or the original Slimefun team. Addons keep their original authors and licenses. Wrong credit? <a href="https://github.com/SlimefunNewHorizons/addons/issues">Tell us</a> and we will fix it. Found a bug? <a href="{base}report.html">Report an addon bug</a> or <a href="{base}report.html?kind=web">Report a bug on this page</a>.</p></div></footer><script defer src="{base}static/site.js"></script>{scene}</body></html>
"""
    (root / "docs" / path).write_text(out, encoding="utf-8", newline="\n")

shutil.rmtree(root / "docs/addon", ignore_errors=True)
(root / "docs/addon").mkdir()
write("index.html", "Slimefun server files and addons for Minecraft " + MC, f"Download Slimefun 6 and {total} addons for Minecraft {MC}, with a guide to build your own server. No client mods needed.", fill("index"), active="index",
      graph=[{"@type": "WebSite", "name": "Slimefun 6", "url": SITE, "inLanguage": "en", "publisher": {"@id": SITE + "#org"}}])
write("guide.html", "How to make a Slimefun server", f"Set up a Slimefun server on Minecraft {MC}: Java 25, Purpur, Slimefun 6, first addons, backups and common errors.", fill("guide"), active="guide", graph=[crumbs(("Build a server", "guide.html"))])
write("addons.html", f"{total} Slimefun addons for Minecraft {MC}", "Slimefun addon catalog with downloads, version history, authors, licenses, dependencies and clean server test results.", fill("addons"), active="addons",
      graph=[crumbs(("Addons", "addons.html")), {"@type": "ItemList", "name": "Slimefun addons", "numberOfItems": len(items), "itemListElement": [{"@type": "ListItem", "position": i, "name": a["name"], "url": f"{SITE}addon/{slug(a)}.html"} for i, a in enumerate(items, 1)]}])
write("drakescraft.html", "DrakesCraft, a Slimefun server for Java and Bedrock", "Join mc.drakescraft.cl: six game modes, Slimefun with over 100 addons, Java and Bedrock together. Guides, Discord and source code.", fill("drakescraft"), active="drakescraft",
      graph=[crumbs(("DrakesCraft", "drakescraft.html")), {"@type": "GameServer", "name": "DrakesCraft", "url": "https://web.drakescraft.cl/", "game": {"@type": "VideoGame", "name": "Minecraft"}, "description": "Minecraft survival server for Java and Bedrock with Slimefun and six game modes. Address: mc.drakescraft.cl"}])
write("items.html", "Slimefun items and recipes", f'Search {tex["items"]:,} Slimefun items from {len(wiki["A"]) - 1} addons: recipe, machine, research cost and what each item is used for.', fill("items"), active="items", graph=[crumbs(("Items", "items.html"))], changed=wiki["gen"])
write("learn.html", "How to play Slimefun: first machines, dust and power", "Slimefun for beginners: how to build each multiblock machine, get your first metal dust, use the Output Chest and fix a machine that stops.", fill("learn"), active="learn", graph=[crumbs(("How to play", "learn.html"))])
write("islands.html", "Slimefun addon islands: a 3D map of every addon", f"Fly over {len(items)} floating islands, one for each Slimefun addon, with real items, scenes and links to download them.", fill("islands"), active="islands", graph=[crumbs(("Islands", "islands.html"))])
write("report.html", "Report a Slimefun bug", f"Report a bug in Slimefun 6 or one of its {total} addons with photos, a video or a log, and follow it with a private link. No account needed.", fill("report"), active="report", graph=[crumbs(("Report a bug", "report.html"))])
write("updates.html", "Slimefun 6 and addons: latest commits and branches", f"Follow the development of Slimefun 6, Networks V6, MultiverseNets and {len(tracked)} projects: recent commits, active branches and releases.", fill("updates"), active="updates", graph=[crumbs(("Updates", "updates.html"))], changed=act["checked"][:10])
write("textures.html", "Slimefun texture pack for Minecraft 1.21.5 to " + MC, f'Free Slimefun resource pack with {tex["pack"]["ids"]:,} items and addons covered. Download, install on your server, coverage by addon and artist credits.', fill("textures"), active="textures",
      graph=[crumbs(("Textures", "textures.html")), {"@type": "SoftwareApplication", "name": "Slimefun Texture, Drake edition", "applicationCategory": "GameApplication", "operatingSystem": f"Minecraft Java 1.21.5 to {MC}", "softwareVersion": tex["pack"]["version"], "downloadUrl": tex["pack"]["url"], "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}])
write("404.html", "Page not found", "This page does not exist.", f'<div class="top"><h1>Nothing here</h1><p>That page does not exist or has moved.</p><div class="btns"><a class="btn" href="{SITE}addons.html">Browse addons</a><a class="btn alt" href="{SITE}">Go home</a></div></div>', SITE)
for a in items:
    write(f"addon/{slug(a)}.html", f'{a["name"]} for Minecraft {MC}: download and versions', f'{a["text"]} Download {a["name"]} for Minecraft {MC}, with version history, dependencies and license.', detail(a), "../", "addons", [crumbs(("Addons", "addons.html"), (a["name"], f"addon/{slug(a)}.html")), software(a)], mirror[a["key"]]["builds"][0]["date"])
def put(path, text):
    (root / "docs" / path).write_text(text, encoding="utf-8", newline="\n")

put("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{u}</loc><lastmod>{d}</lastmod></url>\n" for u, d in urls) + "</urlset>\n")
bots = ("Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "GPTBot", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "*")
put("robots.txt", "".join(f"User-agent: {b}\n" for b in bots) + f"Allow: /\n\nSitemap: {SITE}sitemap.xml\n# Summary for AI agents: {SITE}llms.txt\n# Whole catalog as JSON: {SITE}catalog.json\n")
put("site.webmanifest", json.dumps({"name": "Slimefun 6 server files and addons", "short_name": "Slimefun 6", "start_url": "./index.html", "scope": "./", "display": "browser", "background_color": "#10241a", "theme_color": "#0a1811",
    "icons": [{"src": "static/icon.svg", "sizes": "any", "type": "image/svg+xml"}]}, indent=1) + "\n")
put("catalog.json", json.dumps({"minecraft": MC, "tested": boot["date"], "addons": [{"name": a["name"], "category": a["category"], "description": a["text"], "author": a["author"] or None, "license": licenses.get(a["repo"], {}).get("license") or None,
    "page": f"{SITE}addon/{slug(a)}.html", "source": "https://github.com/SlimefunNewHorizons/" + a["repo"], "needs": mirror[a["key"]]["depend"], "clean_server_test": state(a)[1], "latest": {**mirror[a["key"]]["builds"][0], "url": PACK + mirror[a["key"]]["builds"][0]["url"]}} for a in items]}, indent=1, ensure_ascii=False) + "\n")
groups = "".join(f"\n### {c}\n\n" + "".join(f"- [{a['name']}]({SITE}addon/{slug(a)}.html): {a['text']} {state(a)[1]}.\n" for a in items if a["category"] == c) for c in sorted({a["category"] for a in items}))
put("llms.txt", f"""# Slimefun 6

> Server files, {total} addons and a setup guide for running a Slimefun server on Minecraft {MC}. Slimefun is a server plugin, so players join with the normal game and install nothing.

- Server software: Purpur {MC} with Java 25. Use {MC}, not the newest Purpur release.
- Slimefun 6 is an independent continuation of Slimefun 4 by DrakesCraft Labs, under GPL-3.0. It is not affiliated with the original team.
- Tested on {boot["date"]}: {ok} of {len(states)} addons start on a clean server, {outside} need a common plugin such as Vault or LuckPerms, {len(states) - ok - outside} fail. This checks startup only.
- Each addon keeps its original author and license.
- Sponsored and maintained by [JackStar6677-1](https://github.com/JackStar6677-1), built around the DrakesCraft server. Star, the project server, builds and serves the plugin files.

## Main pages

- [Build a server]({SITE}guide.html): step by step from an empty folder, with backups and common errors.
- [Addon catalog]({SITE}addons.html): search, downloads, versions, licenses.
- [Items and recipes]({SITE}items.html): {tex["items"]:,} items with recipe, machine, research and uses. Data: {SITE}wiki/index.json (names and icons) and {SITE}wiki/d/<addon>.json (recipes). Link to one item with items.html#ITEM_ID.
- [How to play]({SITE}learn.html): first machines, metal dust, Output Chest, power problems.
- [Textures]({SITE}textures.html): the resource pack, how to install it and who made the art.
- [Islands]({SITE}islands.html): interactive 3D map with one island per addon.
- [Report a bug]({SITE}report.html): form with photos, video and logs, plus the public list of accepted reports.
- [Updates]({SITE}updates.html): recent commits, active branches and releases of every public project.
- [Catalog as JSON]({SITE}catalog.json): every addon with its latest file, SHA-256, dependencies and test result.
- [DrakesCraft]({SITE}drakescraft.html): the Java and Bedrock server that runs this set, at mc.drakescraft.cl.
- [Slimefun 6 source](https://github.com/SlimefunNewHorizons/Slimefun6)
- [Slimefun: New Horizons Discord](https://discord.gg/BfV4ve3ZNY): help with Slimefun, addons, servers and development, in English and Spanish.
- [DrakesCraft Discord](https://discord.gg/rv3vtXZTk7): community of the DrakesCraft server.

## Addons
{groups}""")
print("addons", total, "pages", len(urls), "tested", len(states), "ok", ok, "need other plugins", outside)
