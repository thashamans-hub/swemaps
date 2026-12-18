#!/usr/bin/env python3
"""Build data/source-stats.json: per-source camera counts, health and categories.

Usage:
  py scripts/build_source_stats.py
"""
from __future__ import annotations
import json, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "source-stats.json"
SKIP = {"health.json", "health-history.json", "discovered-sources.json", "quality-report.json",
        "camera.schema.json", "osm-huts.json", "dupe-review.json", "source-stats.json"}

def main():
    health = {}
    hp = DATA / "health.json"
    if hp.exists():
        try: health = json.loads(hp.read_text(encoding="utf-8")).get("cams", {})
        except Exception: pass

    sources = []
    for p in sorted(DATA.glob("*.json")):
        if p.name in SKIP: continue
        try: d = json.loads(p.read_text(encoding="utf-8"))
        except Exception: continue
        items = d if isinstance(d, list) else []
        if isinstance(d, dict):
            for k in ("cameras", "Camera", "TrafficSafetyCamera"):
                if isinstance(d.get(k), list): items = d[k]; break
        items = [c for c in items if isinstance(c, dict)]
        if not items: continue
        with_url = sum(1 for c in items if c.get("url") or c.get("PhotoUrl"))
        checked = ok = 0
        cats = {}
        for c in items:
            cid = str(c.get("id") or c.get("Id") or "")
            h = health.get(cid)
            if h: checked += 1; ok += 1 if h.get("ok") else 0
            cat = c.get("category") or "other"
            cats[cat] = cats.get(cat, 0) + 1
        sources.append({
            "file": p.name, "count": len(items), "withUrl": with_url,
            "healthChecked": checked, "ok": ok,
            "okPct": round(100 * ok / checked, 1) if checked else None,
            "categories": dict(sorted(cats.items(), key=lambda kv: -kv[1])),
        })
    sources.sort(key=lambda s: -s["count"])
    out = {"generatedAt": int(time.time()), "total": sum(s["count"] for s in sources), "sources": sources}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT} ({len(sources)} sources, {out['total']} cameras)")

if __name__ == "__main__":
    main()
