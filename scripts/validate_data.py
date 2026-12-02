#!/usr/bin/env python3
"""Validate SweMaps data files and write data/quality-report.json."""
from __future__ import annotations
import json, re, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "quality-report.json"

def load(p):
    try: return json.loads(p.read_text(encoding="utf-8"))
    except Exception as e: return {"__error__": str(e)}

def norm_name(v):
    return re.sub(r"[^a-z0-9]+", " ", str(v or "").lower()).strip()

def main():
    issues = []
    stats = {"files": 0, "webcams": 0, "traffic": 0, "safety": 0, "badCoords": 0, "missingName": 0, "missingUrl": 0, "duplicateIds": 0, "duplicateCoords": 0}
    seen_ids = set()
    seen_coord_name = set()

    for p in sorted(DATA.glob("*.json")):
        if p.name in ("health.json","discovered-sources.json","quality-report.json","camera.schema.json"):
            continue
        d = load(p)
        stats["files"] += 1
        if isinstance(d, dict) and "__error__" in d:
            issues.append({"file": p.name, "type":"json_error", "detail": d["__error__"]})
            continue
        items = d if isinstance(d, list) else []
        if isinstance(d, dict):
            for k in ("cameras","Camera","TrafficSafetyCamera"):
                if isinstance(d.get(k), list): items = d[k]; break
        is_traffic = "trafikverket-cameras" in p.name
        is_safety = "trafikverket-safety-cameras" in p.name
        for c in items:
            if not isinstance(c, dict): continue
            if is_traffic: stats["traffic"] += 1
            elif is_safety: stats["safety"] += 1
            else: stats["webcams"] += 1
            # coords
            lat = c.get("lat"); lon = c.get("lon")
            if lat is None or lon is None:
                w = c.get("Geometry",{}).get("WGS84")
                m = re.search(r"POINT\s*\(([-\d.]+)\s+([-\d.]+)\)", str(w or ""), re.I)
                if m: lon, lat = float(m.group(1)), float(m.group(2))
            try:
                latf, lonf = float(lat), float(lon)
                if not (55 <= latf <= 70 and 10 <= lonf <= 25):
                    stats["badCoords"] += 1
                    issues.append({"file":p.name,"type":"bad_coords","id":c.get("id") or c.get("Id"),"lat":latf,"lon":lonf})
            except Exception:
                stats["badCoords"] += 1
                issues.append({"file":p.name,"type":"missing_coords","id":c.get("id") or c.get("Id")})
                continue
            name = c.get("name") or c.get("Name") or ""
            if not str(name).strip():
                stats["missingName"] += 1
            url = c.get("url") or c.get("PhotoUrl") or ""
            if not str(url).strip() and not is_safety:
                stats["missingUrl"] += 1
            cid = str(c.get("id") or c.get("Id") or "").strip()
            if cid:
                if cid in seen_ids:
                    stats["duplicateIds"] += 1
                else:
                    seen_ids.add(cid)
            key = (round(latf,4), round(lonf,4), norm_name(name)[:30])
            if key in seen_coord_name:
                stats["duplicateCoords"] += 1
            else:
                seen_coord_name.add(key)

    report = {"generatedAt": int(time.time()), "stats": stats, "issues": issues[:500], "issueCount": len(issues)}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False))
    print(f"Wrote {OUT} issues={len(issues)}")

if __name__ == "__main__":
    main()
