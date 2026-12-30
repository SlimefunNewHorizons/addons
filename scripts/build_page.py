#!/usr/bin/env python3
"""Generate the public site in docs/ from site/*.html, addons.json and the snapshots in data/."""
import html, json, pathlib, re, shutil

root = pathlib.Path(__file__).resolve().parent.parent
load = lambda p: json.loads((root / p).read_text(encoding="utf-8"))
esc = lambda s: html.escape(str(s or ""), quote=True)
data, mirror, licenses, boot = load("addons.json"), load("data/mirror.json"), load("data/licenses.json"), load("data/clean-boot.json")
by_name = {k.lower(): k for k in mirror}
results = {k.lower(): v for k, v in boot["results"].items()}
SITE = "https://sf.drakescraft.cl/"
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

def card(a):
    (cls, text), need = state(a), needs(a)
    q = esc(" ".join((a["name"], a["text"], a["author"] or "", a["category"])).lower())
    return (f'<article class="card panel" data-q="{q}" data-c="{esc(a["category"])}" data-s="{int(cls == "ok")}"><div class="name">{cube(a["category"])}<h3><a href="addon/{slug(a)}.html">{esc(a["name"])}</a></h3></div>'
            f'<p>{esc(a["text"])}</p><div class="state {cls}">{esc(text)}</div><div class="meta">{credit(a)}<br>License: {license_of(a)}' + (f"<br>Needs: {need}" if need else "") + '</div>'
            f'<div class="links"><a href="{file_url(mirror[a["key"]]["builds"][0])}">Download</a><a href="addon/{slug(a)}.html">Versions</a><a href="https://github.com/SlimefunNewHorizons/{esc(a["repo"])}">GitHub</a></div></article>')

def change(b, repo):
    commit = f'<br><a href="{repo}/commit/{esc(b["commit"])}">Commit {esc(b["commit"][:7])}</a>' if re.fullmatch(r"[0-9a-f]{7,40}", b["commit"] or "") else ""
    return (esc(b["note"]) or "No notes for this file") + commit

def detail(a):
    m, (cls, text) = mirror[a["key"]], state(a)
    b, repo, errors = m["builds"][0], "https://github.com/SlimefunNewHorizons/" + esc(a["repo"]), results.get(a["key"].lower(), {}).get("errors", [])
    warning = ""
    if cls == "warn":
        warning = f'<div class="note"><p><b>This file failed our clean server test on {boot["date"]}.</b> It may work next to other plugins that carry the missing part. The log said:</p><p><code>{esc(errors[-1])}</code></p></div>'
    rows = "".join(f'<tr><td>{esc(x["version"])}<br><span class="meta">{x["date"]}</span></td><td>{change(x, repo)}</td><td><a href="{file_url(x)}">Download</a><br><span class="meta">{x["size"] / 1048576:.1f} MB</span></td></tr>' for x in m["builds"])
    facts = [("Works with", f"Minecraft {MC}, Java {b['java']} or newer"), ("Needs", needs(a, "../") or "Nothing else"), ("Clean server test", f'<span class="{cls}">{esc(text)}</span>'),
             ("Author", esc(a["author"]) or "See the source"), ("License", license_of(a))]
    if m["commands"]:
        facts.append(("Commands", " ".join(f"<code>/{esc(c)}</code>" for c in m["commands"][:12])))
    links = f'<a href="{repo}">Source code</a>' + (f'<a href="{repo}/issues">Report a bug</a>' if licenses.get(a["repo"], {}).get("issues") else "")
    return (f'<div class="top"><p><a href="../addons.html">All addons</a></p><div class="title">{cube(a["category"])}<h1>{esc(a["name"])}</h1></div><p style="font-size:1.15rem;margin-top:16px">{esc(a["text"])}</p>'
            f'<div class="btns"><a class="btn" href="{file_url(b)}">Download {b["size"] / 1048576:.1f} MB</a></div>{warning}<div class="split"><div><h2>Versions</h2><div class="scroll"><table><thead><tr><th>Version</th><th>What changed</th><th>File</th></tr></thead><tbody>{rows}</tbody></table></div>'
            f'<p class="meta" style="margin-top:14px">SHA-256 of the newest file: <code>{b["sha256"]}</code></p></div>'
            f'<aside class="panel"><dl>{"".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in facts)}</dl><div class="links" style="margin-top:14px">{links}</div></aside></div></div>')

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
    "starter": "".join(f'<tr><td><b>{n.replace("Slimefun6", "Slimefun 6")}</b></td><td>{esc(t[1])}</td><td><a href="{file_url(mirror[by_name[n.lower()]]["builds"][0])}">Download</a></td></tr>' for n, t in starter.items()),
    "options": "".join(f"<option>{esc(c)}</option>" for c in sorted({a["category"] for a in items})), "cards": "".join(map(card, items)),
}
fill = lambda p: re.sub(r"\{\{(\w+)\}\}", lambda m: values[m[1]], (root / f"site/{p}.html").read_text(encoding="utf-8"))
nav = {"index": "Home", "guide": "Build a server", "addons": "Addons", "drakescraft": "DrakesCraft"}
urls = []

def write(path, title, desc, body, base="", active=""):
    url = SITE + ("" if path == "index.html" else path)
    urls.append(url)
    menu = "".join(f'<a href="{base}{p}.html"{" aria-current=page" if p == active else ""}>{t}</a>' for p, t in nav.items())
    scene = f'<script type="module" src="{base}static/scene.js"></script>' if active == "index" else ""
    out = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(desc)}"><meta name="theme-color" content="#0a1811"><link rel="canonical" href="{url}">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{url}"><meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Cpath fill='%2386dc55' d='M0 0h8v8H0z'/%3E%3Cpath fill='%2317301f' d='M1 2h2v2H1zM5 2h2v2H5zM4 5h1v1H4z'/%3E%3C/svg%3E">
<link rel="stylesheet" href="{base}static/site.css"></head><body><canvas id="grid" aria-hidden="true"></canvas>
<header><div class="wrap"><a class="brand" href="{base}index.html"><i></i>Slimefun 6</a><nav aria-label="Main">{menu}<a href="https://discord.gg/rv3vtXZTk7">Discord</a><button id="sound" type="button">Sound on</button></nav></div></header>
<main class="wrap">{body}</main>
<footer><div class="wrap"><p>Independent community project, not affiliated with Mojang or the original Slimefun team. Made by <a href="https://github.com/SlimefunNewHorizons">DrakesCraft Labs</a>.</p>
<p class="links"><a href="https://web.drakescraft.cl/index-en.html">DrakesCraft website</a><a href="https://discord.gg/rv3vtXZTk7">Discord</a><a href="https://github.com/SlimefunNewHorizons">GitHub</a><a href="https://github.com/SlimefunNewHorizons/Slimefun6">Slimefun 6 source</a><a href="https://maven.drakescraft.cl">Maven for developers</a></p>
<p>Wrong credit or license? <a href="https://github.com/SlimefunNewHorizons/addons/issues">Tell us</a> and we will fix it.</p></div></footer><script src="{base}static/site.js"></script>{scene}</body></html>
"""
    (root / "docs" / path).write_text(out, encoding="utf-8", newline="\n")

shutil.rmtree(root / "docs/addon", ignore_errors=True)
(root / "docs/addon").mkdir()
write("index.html", "Slimefun server files and addons for Minecraft " + MC, f"Download Slimefun 6 and {total} addons for Minecraft {MC}, with a guide to build your own server. No client mods needed.", fill("index"), active="index")
write("guide.html", "How to make a Slimefun server", f"Set up a Slimefun server on Minecraft {MC}: Java 25, Purpur, Slimefun 6, first addons, backups and common errors.", fill("guide"), active="guide")
write("addons.html", f"{total} Slimefun addons for Minecraft {MC}", "Slimefun addon catalog with downloads, version history, authors, licenses, dependencies and clean server test results.", fill("addons"), active="addons")
write("drakescraft.html", "DrakesCraft, a Slimefun server for Java and Bedrock", "Join mc.drakescraft.cl: six game modes, Slimefun with over 100 addons, Java and Bedrock together. Guides, Discord and source code.", fill("drakescraft"), active="drakescraft")
for a in items:
    write(f"addon/{slug(a)}.html", f'{a["name"]} for Minecraft {MC}: download and versions', f'{a["text"]} Download {a["name"]} for Minecraft {MC}, with version history, dependencies and license.', detail(a), "../", "addons")
(root / "docs/sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>\n", encoding="utf-8", newline="\n")
(root / "docs/robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8", newline="\n")
print("addons", total, "pages", len(urls), "tested", len(states), "ok", ok, "need other plugins", outside)
