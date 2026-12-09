#!/usr/bin/env python3
"""Validate SweMaps data files and write data/quality-report.json."""
from __future__ import annotations
import json, re, time, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "quality-report.json"

def load(p):
    try: return json.loads(p.read_text(encoding="utf-8"))
    except Exception as e: return {"__error__": str(e)}

def norm_name(v):
    return re.sub(r"[^a-z0-9]+", " ", str(v or "").lower()).strip()

def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2-lat1); dl = math.radians(lon2-lon1)
    a = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(a))

def main():
    issues = []
    stats = {"files": 0, "webcams": 0, "traffic": 0, "safety": 0, "badCoords": 0, "missingName": 0, "missingUrl": 0, "duplicateIds": 0, "duplicateCoords": 0, "suspiciousDupes": 0}
    seen_ids = set()
    seen_coord_name = set()
    seen_urls = {}
    items_for_dupe = []

    for p in sorted(DATA.glob("*.json")):
        if p.name in ("health.json","discovered-sources.json","quality-report.json","camera.schema.json","osm-huts.json"):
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
            if not str(name).strip(): stats["missingName"] += 1
            url = str(c.get("url") or c.get("PhotoUrl") or "").strip()
            if not url and not is_safety: stats["missingUrl"] += 1
            cid = str(c.get("id") or c.get("Id") or "").strip()
            if cid:
                if cid in seen_ids: stats["duplicateIds"] += 1
                else: seen_ids.add(cid)
            key = (round(latf,4), round(lonf,4), norm_name(name)[:30])
            if key in seen_coord_name: stats["duplicateCoords"] += 1
            else: seen_coord_name.add(key)
            if url:
                ukey = url.lower()
                if ukey in seen_urls:
                    issues.append({"file":p.name,"type":"duplicate_url","id":cid,"url":url[:120],"other":seen_urls[ukey]})
                else:
                    seen_urls[ukey] = cid
            items_for_dupe.append({"file":p.name,"id":cid,"name":str(name),"lat":latf,"lon":lonf,"url":url})

    # suspicious dupes: close distance + similar name
    buckets = {}
    for it in items_for_dupe:
        k = (round(it["lat"],2), round(it["lon"],2))
        buckets.setdefault(k, []).append(it)
    for group in buckets.values():
        if len(group) < 2: continue
        for i in range(len(group)):
            for j in range(i+1, len(group)):
                a,b = group[i], group[j]
                d = haversine_m(a["lat"],a["lon"],b["lat"],b["lon"])
                if d > 120: continue
                na, nb = norm_name(a["name"]), norm_name(b["name"])
                if not na or not nb: continue
                shared = set(na.split()) & set(nb.split())
                if len(shared) >= 2 or na[:18]==nb[:18]:
                    stats["suspiciousDupes"] += 1
                    if len(issues) < 500:
                        issues.append({"type":"suspicious_dupe","distanceM":int(d),"a":a["id"],"b":b["id"],"nameA":a["name"][:60],"nameB":b["name"][:60]})

    # quality score 0-100
    total = max(1, stats["webcams"]+stats["traffic"]+stats["safety"])
    penalty = (stats["badCoords"]*3 + stats["duplicateIds"]*2 + stats["duplicateCoords"] + stats["suspiciousDupes"]*0.5 + stats["missingName"]*0.2)
    score = max(0, round(100 - (penalty/total)*100, 1))

    report = {"generatedAt": int(time.time()), "qualityScore": score, "stats": stats, "issues": issues[:500], "issueCount": len(issues)}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"qualityScore": score, **stats}, ensure_ascii=False))
    print(f"Wrote {OUT} issues={len(issues)}")
    critical = stats["badCoords"] + sum(1 for i in issues if i.get("type")=="json_error")
    if critical > 0:
        raise SystemExit(f"Critical data issues: {critical}")

if __name__ == "__main__":
    main()
