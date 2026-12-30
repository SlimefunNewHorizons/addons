#!/usr/bin/env python3
"""Pick up to five items per addon from docs/wiki and write their icons for the islands page. Run after build_items.py. Needs Pillow."""
import json, pathlib, re
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
W = json.loads((root / "docs/wiki/index.json").read_text(encoding="utf-8"))
sheets, SIZE, COLS, out, cells = {}, 32, 20, {}, []

def icon(t):
    if t >> 8 not in sheets: sheets[t >> 8] = Image.open(root / f"docs/wiki/{t >> 8}.webp").convert("RGBA")
    s = sheets[t >> 8]
    n = s.width // 16
    return s.crop(((t & 15) * n, (t >> 4 & 15) * n, (t & 15) * n + n, (t >> 4 & 15) * n + n)).resize((SIZE, SIZE), Image.NEAREST)

def score(i):   # colourful, well filled icons read better at a distance
    im = icon(W["t"][i]); raw = im.tobytes(); px = [q for q in zip(*[iter(raw)] * 4) if q[3] > 128]
    if len(px) < 200: return -1
    return min(len({(r >> 5, g >> 5, b >> 5) for r, g, b, _ in px}), 24) + sum(max(p[:3]) - min(p[:3]) for p in px) / len(px) / 12

for a in W["A"]:
    ids, best = range(a["f"], a["f"] + a["k"]), []
    step = max(1, len(ids) // 60)
    for i in ids[::step]:
        best.append((score(i), i))
    chosen, icons, words = [], set(), set()
    for strict in (True, False):
        for s, i in sorted(best, reverse=True):
            word = re.sub(r"\W+$|\s+[IVX\d]+$", "", W["n"][i]).split()[-1].lower()
            if len(chosen) < 5 and s >= 0 and W["t"][i] not in icons and not (strict and word in words) and len(W["n"][i]) < 34:
                chosen.append(i); icons.add(W["t"][i]); words.add(word)
    row = []
    for i in chosen:
        row.append([W["id"][i], W["n"][i], len(cells)]); cells.append(icon(W["t"][i]))
    out[a["s"]] = row
atlas = Image.new("RGBA", (COLS * SIZE, -(-len(cells) // COLS) * SIZE))
for n, im in enumerate(cells): atlas.paste(im, (n % COLS * SIZE, n // COLS * SIZE))
atlas.save(root / "docs/static/islands.webp", lossless=True, method=6)
(root / "data/islands.json").write_text(json.dumps({"rows": atlas.height // SIZE, "items": out}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")
print("addons", len(out), "icons", len(cells), atlas.size)
