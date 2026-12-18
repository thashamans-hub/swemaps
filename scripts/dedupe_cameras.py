#!/usr/bin/env python3
"""Remove confirmed duplicate cameras and write a review queue.

Confirmed dupes: same image URL, same embedded Windy camera id, or same
numeric source id with an identical normalized name. The first occurrence
in priority order is kept. Remaining suspicious pairs from the quality
report go to data/dupe-review.json for manual review.

Usage:
  py scripts/dedupe_cameras.py --dry-run
  py scripts/dedupe_cameras.py
"""
from __future__ import annotations
import argparse, json, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SKIP = {"health.json", "health-history.json", "discovered-sources.json", "quality-report.json",
        "camera.schema.json", "osm-huts.json", "dupe-review.json"}
PRIORITY = ["manual-webcams.json", "trafikverket-cameras.json", "trafikverket-safety-cameras.json",
            "osm-webcams.json", "windy-se-webcams.json", "webbkameror-se-webcams.json",
            "webcamcollections-webcams.json", "webcamtaxi-webcams.json", "worldcam-webcams.json",
            "worldcamio-webcams.json", "livecamsmap-webcams.json", "opencctv-se-webcams.json",
            "vaplan-webcams.json"]

def norm_name(v):
    s = unicodedata.normalize("NFKD", str(v or "").lower()).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def windy_num(cid):
    m = re.search(r"windy[-:/](\d{5,})", str(cid or ""))
    if m: return m.group(1)
    m = re.search(r"^lcm/.+-(\d{5,})$", str(cid or ""))
    return m.group(1) if m else ""

def source_num(cid):
    m = re.search(r"(\d{5,})$", str(cid or ""))
    return m.group(1) if m else ""

def load_items(p):
    d = json.loads(p.read_text(encoding="utf-8"))
    if isinstance(d, list):
        return d, None
    for k in ("cameras", "Camera", "TrafficSafetyCamera"):
        if isinstance(d.get(k), list):
            return d[k], k
    return [], None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    files = [p for p in sorted(DATA.glob("*.json")) if p.name not in SKIP]
    files.sort(key=lambda p: (PRIORITY.index(p.name) if p.name in PRIORITY else len(PRIORITY), p.name))

    seen_url, seen_windy, seen_hard = {}, {}, {}
    removed = []
    keep_ids = set()
    plans = []
    for p in files:
        items, key = load_items(p)
        keep = []
        for c in items:
            if not isinstance(c, dict):
                keep.append(c); continue
            cid = str(c.get("id") or c.get("Id") or "").strip()
            name = c.get("name") or c.get("Name") or ""
            url = str(c.get("url") or c.get("PhotoUrl") or "").strip().lower()
            wid = windy_num(cid)
            snum = source_num(cid)
            hkey = (snum, norm_name(name)) if snum and norm_name(name) else None
            dup_of = None
            if url and url in seen_url: dup_of = seen_url[url]
            elif wid and wid in seen_windy: dup_of = seen_windy[wid]
            elif hkey and hkey in seen_hard: dup_of = seen_hard[hkey]
            if dup_of:
                removed.append({"id": cid, "file": p.name, "dupOf": dup_of})
                continue
            if url: seen_url[url] = cid
            if wid: seen_windy[wid] = cid
            if hkey: seen_hard[hkey] = cid
            if cid: keep_ids.add(cid)
            keep.append(c)
        if len(keep) != len(items):
            plans.append((p, items, keep, key))

    print(f"Removed {len(removed)} duplicate camera entries across {len(plans)} files")
    for r in removed[:30]:
        print(f"  - {r['id']} ({r['file']}) dup of {r['dupOf']}")

    # Review queue: suspicious pairs still present in the data.
    review = []
    qp = DATA / "quality-report.json"
    if qp.exists():
        try:
            q = json.loads(qp.read_text(encoding="utf-8"))
            for it in q.get("dupeIssues") or []:
                a, b = str(it.get("a") or ""), str(it.get("b") or "")
                if a in keep_ids and b in keep_ids:
                    review.append({"a": a, "b": b, "distanceM": it.get("distanceM"),
                                   "nameA": it.get("nameA"), "nameB": it.get("nameB"), "status": "review"})
        except Exception as e:
            print("quality-report read failed:", e)
    print(f"Review queue: {len(review)} pairs still present")

    if args.dry_run:
        print("Dry run - no files written.")
        return
    for p, items, keep, key in plans:
        d = json.loads(p.read_text(encoding="utf-8"))
        if isinstance(d, list): d = keep
        else: d[key] = keep
        p.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATA / "dupe-review.json").write_text(
        json.dumps({"generatedAt": None, "count": len(review), "items": review}, ensure_ascii=False, indent=2),
        encoding="utf-8")
    print(f"Wrote {DATA / 'dupe-review.json'}")

if __name__ == "__main__":
    main()
