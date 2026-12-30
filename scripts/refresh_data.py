#!/usr/bin/env python3
"""Refresh data/mirror.json (builds portal) and data/licenses.json (GitHub). Needs an authenticated gh for licenses."""
import json, pathlib, subprocess, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

root = pathlib.Path(__file__).resolve().parent.parent
API = "https://pack.drakescraft.cl/builds/api/"

def get(path):
    req = urllib.request.Request(API + path, headers={"User-Agent": "addons-site/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=60))["data"]

def save(name, value):
    (root / "data" / name).write_text(json.dumps(value, indent=1, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

def entry(p):
    meta = p.get("pluginMeta") or {}
    builds = [b for b in get("builds/" + urllib.parse.quote(p["name"])) if b["abiGatePassed"]]
    if not builds:
        return None
    skip = {"description", "usage", "permission", "aliases", "permission-message"}
    return p["name"], {"repo": p["repo"].split("/")[-1], "summary": p["summary"] or "", "authors": meta.get("authors") or [],
        "depend": meta.get("depend") or [], "softdepend": meta.get("softdepend") or [],
        "commands": [c["name"] for c in p.get("commands") or [] if c["name"] not in skip],
        "builds": [{"id": b["buildId"], "version": b["pluginVersion"], "java": b["maxClassMajor"] - 44, "channel": b["channel"], "date": b["releaseTime"][:10],
                    "size": b["sizeBytes"], "sha256": b["checksum"], "commit": b["commit"], "note": (b["commitMessage"] or "").split("\n")[0][:140], "url": b["fileDownloadUrl"]} for b in builds[:8]]}

with ThreadPoolExecutor(4) as pool:
    mirror = dict(filter(None, pool.map(entry, get("projects"))))
out = subprocess.run(["gh", "api", "--paginate", "orgs/SlimefunNewHorizons/repos?type=public&per_page=100", "--jq",
    '.[]|[.name,(.license.spdx_id//""),(.archived|tostring),(.has_issues|tostring),(.has_pages|tostring)]|@tsv'], capture_output=True, text=True, check=True).stdout
licenses = {n: {"license": "" if l == "NOASSERTION" else l, "archived": a == "true", "issues": i == "true", **({"site": True} if s == "true" and n not in ("addons", "maven-repo") else {})}
            for n, l, a, i, s in (r.split("\t") for r in out.splitlines())}
assert len(mirror) > 50 and len(licenses) > 50, "suspiciously small answer, keeping the previous data"
save("mirror.json", mirror)
save("licenses.json", licenses)
print("mirror", len(mirror), "repos", len(licenses))
