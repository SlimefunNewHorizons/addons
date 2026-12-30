#!/usr/bin/env python3
"""Refresh data/activity.json: recent commits and active branches of the public repositories. Needs an authenticated gh."""
import datetime, json, pathlib, subprocess

root = pathlib.Path(__file__).resolve().parent.parent
now = datetime.datetime.now(datetime.timezone.utc)
ago = lambda days: (now - datetime.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
DAYS, ACTIVE = 30, 60   # commits shown; branches that count as active
COMMIT = "oid committedDate message author{name user{login}}"
QUERY = """query($after:String){organization(login:"SlimefunNewHorizons"){repositories(first:12,after:$after,privacy:PUBLIC,isArchived:false,orderBy:{field:PUSHED_AT,direction:DESC}){
pageInfo{hasNextPage endCursor} nodes{name pushedAt defaultBranchRef{name} releases(first:1){nodes{tagName publishedAt isDraft}}
refs(refPrefix:"refs/heads/",first:100){totalCount nodes{name target{... on Commit{committedDate history(first:25,since:"%s"){nodes{%s}}}}}}}}}}""" % (ago(DAYS), COMMIT)

repos, after = [], None
while True:
    cmd = ["gh", "api", "graphql", "-f", "query=" + QUERY] + (["-f", "after=" + after] if after else [])
    page = json.loads(subprocess.run(cmd, capture_output=True, encoding="utf-8", check=True).stdout)["data"]["organization"]["repositories"]
    for r in page["nodes"]:
        if r["pushedAt"] < ago(ACTIVE) or not r["defaultBranchRef"]:
            continue
        main, seen, commits = r["defaultBranchRef"]["name"], set(), []
        refs = sorted((b for b in r["refs"]["nodes"] if b["target"].get("committedDate")), key=lambda b: (b["name"] != main, b["target"]["committedDate"] < ago(ACTIVE), b["name"]))
        for b in refs:   # the default branch first, so a merged commit is listed there and not twice
            for c in b["target"]["history"]["nodes"]:
                if c["oid"] not in seen:
                    seen.add(c["oid"])
                    commits.append({"id": c["oid"][:10], "at": c["committedDate"], "msg": c["message"].split("\n")[0][:200], "by": (c["author"]["user"] or {}).get("login") or c["author"]["name"], "in": b["name"]})
        live = sorted((b for b in refs if b["name"] == main or b["target"]["committedDate"] >= ago(ACTIVE)), key=lambda b: b["target"]["committedDate"], reverse=True)
        rel = next((x for x in r["releases"]["nodes"] if not x["isDraft"]), None)
        repos.append({"name": r["name"], "main": main, "branches": [{"n": b["name"], "at": b["target"]["committedDate"]} for b in live[:8]], "total": r["refs"]["totalCount"],
                      "release": rel and {"tag": rel["tagName"], "at": rel["publishedAt"]}, "commits": sorted(commits, key=lambda c: c["at"], reverse=True)[:30]})
    if not page["pageInfo"]["hasNextPage"] or page["nodes"][-1]["pushedAt"] < ago(ACTIVE):
        break
    after = page["pageInfo"]["endCursor"]
assert len(repos) > 5, "suspiciously small answer, keeping the previous data"
(root / "data/activity.json").write_text(json.dumps({"checked": now.strftime("%Y-%m-%dT%H:%MZ"), "days": DAYS, "repos": repos}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
print("repos", len(repos), "commits", sum(len(r["commits"]) for r in repos))
