#!/usr/bin/env python3
"""Build docs/wiki/ (item index, recipes and icon sheets) and data/textures.json.

Item data comes from the DrakesCraft wiki export, a dump of the running server. Icons come from our two resource packs;
items without a picture get an original stand-in from stand_ins.py. Needs Pillow and numpy.
Usage: build_items.py [cache folder]
"""
import collections, concurrent.futures, hashlib, json, pathlib, re, shutil, sys, tempfile, urllib.request
import numpy as np
from PIL import Image
from icon_renderer import Pack, Renderer, index, S
from stand_ins import stand_in, structure

root = pathlib.Path(__file__).resolve().parent.parent
cfg = json.loads((root / "data/wiki-sources.json").read_text(encoding="utf-8"))
cache = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(tempfile.mkdtemp())
out, SHEET = root / "docs/wiki", 16

def fetch(url, name):
    f = cache / name
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "addons-site/1.0"}), timeout=180).read())
    return f

# ---- items ----
meta = json.loads(fetch(cfg["wiki"] + "meta.json", "meta.json").read_text(encoding="utf-8"))
parts = [(a["s"], n) for a in meta["A"] for n in range(a["sh"])]
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    files = list(pool.map(lambda p: fetch(f"{cfg['wiki']}a/{p[0]}-{p[1]}.json", f"a/{p[0]}-{p[1]}.json"), parts))
raw = {}
for (addon, _), f in zip(parts, files):
    for it in json.loads(f.read_text(encoding="utf-8"))["items"]:
        raw[it["i"]] = {"c": -1, **it, "a": addon}
# ColoredEnderChests registers 8,192 colour combinations of two chests. Keep the 32 with three equal colours.
def keep(i):
    m = re.fullmatch(r"COLORED_ENDER_CHEST_(?:BIG|SMALL)_(\d+)_(\d+)_(\d+)", i)
    return not m or len(set(m.groups())) == 1
order = {a["s"]: k for k, a in enumerate(sorted(meta["A"], key=lambda a: (a["n"] != "Slimefun", a["n"].lower())))}
ids = sorted((i for i in raw if keep(i)), key=lambda i: (order[raw[i]["a"]], raw[i]["c"] < 0, raw[i]["c"], raw[i]["n"].lower(), i))
at = {i: k for k, i in enumerate(ids)}
assert len(ids) > 10000, "suspiciously few items"

WOOL = "White Orange Magenta Light_Blue Yellow Lime Pink Gray Light_Gray Cyan Purple Blue Brown Green Red Black".split()
def name(i):
    m = re.fullmatch(r"COLORED_ENDER_CHEST_(BIG|SMALL)_(\d+)_.*", i)
    return f"{WOOL[int(m[2])].replace('_', ' ')} Ender Chest ({m[1].title()})" if m else raw[i]["n"].strip()

MACHINE = {"no recipe": "No recipe", "found: null": "Found in the world", "found: geo_miner": "Found with the GEO Miner", "found: mob_drop": "Dropped by mobs", "rtg": "RTG", "l_d_c": "Liquid Distillation Column", "shaped": "Crafting table", "crafting_table": "Crafting table",
           "shapeless": "Crafting table (any order)", "mob": "Dropped by mobs", "mob_drop_recipe": "Dropped by mobs", "vanilla_block_drop": "Dropped by blocks", "block_drop": "Dropped by blocks", "world_gen": "Found in the world", "from_chicken": "Laid by a genetic chicken", "break": "Break the block", "kill": "Dropped by mobs",
           "raw resource": "Raw resource", "organic food": "Organic food", "alien_drop": "Dropped by aliens", "bee_product": "Made by bees", "multi_stove": "Multi Stove",
           "dummy-smeltery": "SlimeTinker smeltery", "dummy-smeltery-alloy": "SlimeTinker smeltery (alloy)", "dummy-smeltery-molten": "SlimeTinker smeltery (melting)", "dummy-table": "SlimeTinker table", "dummy-workbench": "SlimeTinker workbench", "tinkers-workbench": "SlimeTinker workbench",
           "supreme_multiblock_core_key": "Core Fabricator", "supreme_multiblock_gear_key": "Gear Fabricator", "supreme_multiblock_magical_key": "Magical Fabricator"}
def machine(m):
    if m in MACHINE: return MACHINE[m]
    if x := re.fullmatch(r"(\d+) x (\w+)", m): return f"Made from {x[1]} {pretty(x[2])}"
    return pretty(re.sub(r"^(dummy|fn|em|sbee|omc|supreme_multiblock)[_-]|_(recipe_type|type|recipe|key|mock)$", "", re.sub(r"_type$", "", m)))
pretty = lambda s: " ".join(w[0].upper() + w[1:].lower() for w in re.split(r"[_\-\s]+", s) if w)

# ---- icons ----
packs = []
for p in cfg["packs"]:
    pack = Pack(fetch(p["url"], p["file"]), p["overlays"]); packs.append((p["id"], Renderer(pack), *index(pack)))
sheets, slots, drawn, source = [], {}, {}, collections.Counter()
def add(im):
    a = np.asarray(im); im = Image.fromarray(np.where(a[..., 3:] > 0, a, 0).astype("uint8"))   # same picture, same bytes
    b = im.tobytes()
    if b not in slots:
        k = slots[b] = len(slots)
        if k % SHEET ** 2 == 0: sheets.append(Image.new("RGBA", (S * SHEET, S * SHEET)))
        sheets[-1].paste(im, (k % SHEET * S, k // SHEET % SHEET * S))
    return slots[b]
def icon(i):
    for by_name in (False, True):
        for pid, r, by_id, names in packs:
            src = names.get(raw[i]["n"].strip(), [None])[0] if by_name else by_id.get(i)
            refs = tuple(r.flat(src[1])) if src else ()
            if not refs: continue
            if (pid, refs) not in drawn: drawn[pid, refs] = r.icon(refs)
            if drawn[pid, refs] is not None: return drawn[pid, refs], pid
    return stand_in(name(i)), ""
own, icons = {}, []
for i in ids:
    im, own[i] = icon(i); icons.append(add(im)); source[own[i]] += 1
mats, mat_at = [], {}
def mat(m):
    if m not in mat_at:
        mat_at[m] = len(mats); mats.append([pretty(m), add(stand_in(pretty(m), True))])
    return mat_at[m]

# ---- recipes: an ingredient is an item number, a vanilla material as -1-n, or [either, amount]; 0-based, null = empty slot ----
used, machines, cats, grid = collections.defaultdict(list), {}, {}, {}
for i in ids:
    r = raw[i].get("r") or []
    cells = []
    for s in r:
        ref = None if not s else at.get(s["s"]) if "s" in s else -1 - mat(s["m"])
        if ref is not None and ref >= 0 and at[i] not in used[ref][-1:]: used[ref].append(at[i])
        cells.append(ref if ref is None or s.get("a", 1) == 1 else [ref, s["a"]])
    if cells and len(cells) != 9:   # big machines: a list with totals reads better than a wall of slots
        total = collections.Counter()
        for c in cells:
            if c is not None: total[c[0] if isinstance(c, list) else c] += c[1] if isinstance(c, list) else 1
        cells = {"list": [[k, n] for k, n in total.items()]}
    grid[i] = cells if isinstance(cells, dict) or any(c is not None for c in cells) else 0
num = lambda table, key: table.setdefault(key, len(table))
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
mirror = json.loads((root / "data/mirror.json").read_text(encoding="utf-8"))
pages = {norm(k): re.sub(r"[^a-z0-9]+", "-", k.lower()).strip("-") for k in mirror}
addons = sorted(meta["A"], key=lambda a: order[a["s"]])
rows = collections.defaultdict(list)
for i in ids:
    it = raw[i]
    rows[it["a"]].append([num(machines, machine(it["m"])), it.get("o", 1), it.get("l", ""), it.get("rs", ""), it.get("rc", 0), grid[i], sorted(set(used.get(at[i], ())))])
first, A = 0, []
for a in addons:
    n = len(rows[a["s"]])
    A.append({"s": a["s"], "n": "Drakes Nanotech" if a["n"].startswith("Drakes Nano") else a["n"], "k": n, "f": first, "d": re.sub(r"[;,.] the live list has no categories", "", a["d"][1]), "p": "slimefun6" if a["n"] == "Slimefun" else cfg["pages"].get(a["n"], pages.get(norm(a["n"]), "")),
              "t": sum(own[i] != "" for i in ids[first:first + n])}); first += n
by_name = {}
for i in ids: by_name.setdefault(name(i).lower(), at[i])
shutil.rmtree(out, ignore_errors=True); (out / "d").mkdir(parents=True)
dump = lambda p, v: (out / p).write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
cat = [num(cats, meta["C"][raw[i]["c"]][1] if raw[i]["c"] >= 0 else "Not listed in the guide book") for i in ids]
dump("index.json", {"gen": meta["gen"], "A": A, "C": list(cats), "M": list(machines), "ML": [by_name.get(m.lower(), -1) for m in machines], "V": mats, "id": ids, "n": [name(i) for i in ids], "c": cat, "t": icons, "o": "".join("01"[own[i] != ""] for i in ids)})
for a in A: dump(f"d/{a['s']}.json", rows[a["s"]])
for k, s in enumerate(sheets): s.save(out / f"{k}.webp", lossless=True, method=4)
(out / "build").mkdir()
for b in json.loads((root / "data/multiblocks.json").read_text(encoding="utf-8")): structure(b["p"], b["k"]).save(out / f"build/{re.sub(r'[^a-z]+', '-', b['n'].lower())}.webp", quality=90, method=6)

# ---- texture page figures ----
z = packs[0][1].p.z; files = z.namelist(); blob = (cache / cfg["packs"][0]["file"]).read_bytes()
pack = {"url": cfg["packs"][0]["url"], "version": re.search(r"/v([\d.]+)/", cfg["packs"][0]["url"])[1], "size": len(blob), "sha1": hashlib.sha1(blob).hexdigest(), "sha256": hashlib.sha256(blob).hexdigest(),
        "definitions": len({f.split("/items/")[1] for f in files if "assets/minecraft/items/" in f and f.endswith(".json")}), "models": sum("/models/" in f and f.endswith(".json") for f in files), "textures": sum("/textures/" in f and f.endswith(".png") for f in files),
        "ids": len(packs[0][2]), "credits": json.loads(z.read("pack.mcmeta"))["Credits"]}
tex = {"pack": pack, "items": len(ids), "all": len(raw), "covered": sum(source[p] for p in ("texture", "server")), "by_pack": {k or "stand_in": v for k, v in source.items()}, "date": meta["gen"], "sheets": len(sheets),
       "addons": [{"n": a["n"], "s": a["s"], "p": a["p"], "items": a["k"], **{p: sum(own[i] == p for i in ids[a["f"]:a["f"] + a["k"]]) for p in ("texture", "server")}} for a in A]}
(root / "data/textures.json").write_text(json.dumps(tex, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
print("items", len(ids), "icons", len(slots), "sheets", len(sheets), dict(source), "materials", len(mats), "MB", round(sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6, 1))
