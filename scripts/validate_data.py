#!/usr/bin/env python3
"""Validate SweMaps data files and write data/quality-report.json."""
from __future__ import annotations
import json, re, time, math, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "quality-report.json"

def load(p):
    try: return json.loads(p.read_text(encoding="utf-8"))
    except Exception as e: return {"__error__": str(e)}

def norm_name(v):
    # Fold diacritics (å→a, ä→a, ö→o) instead of deleting the chars, so
    # "Växjö" becomes "vaxjo" (one token) rather than "v xj".
    s = unicodedata.normalize("NFKD", str(v or "").lower())
    s = s.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

STOP_TOKENS = {"vaplan", "live", "webcam", "webbkamera", "kamera", "camera", "sverige", "sweden", "timelapse", "district", "the"}
OPPOSITES = [
    ("norr", "soder"), ("norra", "sodra"), ("norrut", "soderut"),
    ("nordost", "sydvast"), ("nordvast", "sydost"),
    ("ost", "vast"), ("ostra", "vastra"),
    ("north", "south"), ("east", "west"),
    ("northeast", "southwest"), ("northwest", "southeast"),
    ("osterut", "vasterut"), ("norrgaende", "sodergaende"),
    ("ostgaende", "vastgaende"), ("ostergaende", "vastergaende"),
    ("sydgaende", "nordgaende"),
]

def windy_num(cid):
    """Extract the embedded windy camera id, if any (windy/NNN, wcio/windy:NNN,
    oc/windy-NNN, lcm/...-NNN). Different windy ids = different cameras."""
    m = re.search(r"windy[-:/](\d{5,})", str(cid or ""))
    if m: return m.group(1)
    m = re.search(r"^lcm/.+-(\d{5,})$", str(cid or ""))
    return m.group(1) if m else ""

def bearing_diff(b1, b2):
    try:
        x, y = float(b1) % 360, float(b2) % 360
        d = abs(x - y)
        return min(d, 360 - d)
    except (TypeError, ValueError):
        return None

def source_num(cid):
    m = re.search(r"(\d{5,})$", str(cid or ""))
    return m.group(1) if m else ""

def is_vaplan_placeholder(a, b):
    if not (str(a.get("id", "")).startswith("vaplan/") and str(b.get("id", "")).startswith("vaplan/")):
        return False
    if not a.get("url") or not b.get("url") or a["url"].lower() == b["url"].lower():
        return False
    ta = set(norm_name(a["name"]).split()) - {"vaplan"}
    tb = set(norm_name(b["name"]).split()) - {"vaplan"}
    return bool(ta) and ta == tb

def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2-lat1); dl = math.radians(lon2-lon1)
    a = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(a))

def main():
    issues = []
    stats = {"files": 0, "webcams": 0, "traffic": 0, "safety": 0, "badCoords": 0, "missingName": 0, "missingUrl": 0, "duplicateIds": 0, "duplicateCoords": 0, "suspiciousDupes": 0, "placeholderCoords": 0, "dupeClusters": 0}
    seen_ids = set()
    seen_coord_name = {}
    dupcoord_pairs = []
    seen_urls = {}
    items_for_dupe = []

    for p in sorted(DATA.glob("*.json")):
        if p.name in ("health.json","health-history.json","discovered-sources.json","quality-report.json","camera.schema.json","osm-huts.json"):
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
            if key in seen_coord_name:
                stats["duplicateCoords"] += 1
                if seen_coord_name[key] and cid:
                    dupcoord_pairs.append((seen_coord_name[key], cid))
            else: seen_coord_name[key] = cid
            if url:
                ukey = url.lower()
                if ukey in seen_urls:
                    issues.append({"file":p.name,"type":"duplicate_url","id":cid,"url":url[:120],"other":seen_urls[ukey]})
                else:
                    seen_urls[ukey] = cid
            bearing = c.get("Bearing") if c.get("Bearing") is not None else c.get("Direction")
            items_for_dupe.append({"file":p.name,"id":cid,"name":str(name),"lat":latf,"lon":lonf,"url":url,"bearing":bearing})

    # Suspicious dupes: close distance + similar name. Direction tokens are
    # discriminating (norrut vs soderut = different cameras on the same mast),
    # so opposite directions veto a match unless a hard id match says otherwise.
    # Vaplan entries share a city-centroid coordinate with distinct URLs and
    # are reported separately as placeholderCoords instead of dupes.
    buckets = {}
    for it in items_for_dupe:
        k = (round(it["lat"],2), round(it["lon"],2))
        buckets.setdefault(k, []).append(it)
    flagged_pairs = []
    dupe_issues = []
    for group in buckets.values():
        if len(group) < 2: continue
        for i in range(len(group)):
            for j in range(i+1, len(group)):
                a,b = group[i], group[j]
                d = haversine_m(a["lat"],a["lon"],b["lat"],b["lon"])
                if d > 120: continue
                if is_vaplan_placeholder(a, b):
                    stats["placeholderCoords"] += 1
                    continue
                na, nb = norm_name(a["name"]), norm_name(b["name"])
                if not na or not nb: continue
                ta, tb = set(na.split()), set(nb.split())
                shared = ta & tb
                sa, sb = source_num(a["id"]), source_num(b["id"])
                hard = bool(sa) and sa == sb
                # Same file + both have URLs + different URLs = distinct feeds
                # (same-name cameras on one mast, or generic "Webbkamera" tags).
                if a["file"] == b["file"] and a["url"] and b["url"] and a["url"].lower() != b["url"].lower():
                    continue
                # Safety vs traffic product lines are different camera networks.
                af_safety = "safety" in a["file"]; bf_safety = "safety" in b["file"]
                if af_safety != bf_safety and not hard:
                    continue
                # Opposite headings on the same mast = different cameras.
                bd = bearing_diff(a.get("bearing"), b.get("bearing"))
                if bd is not None and bd > 45 and not hard:
                    continue
                # Same name but different embedded windy ids = different cameras.
                wa, wb = windy_num(a["id"]), windy_num(b["id"])
                if wa and wb and wa != wb and not hard:
                    continue
                veto = any((x in ta and y in tb) or (y in ta and x in tb) for x, y in OPPOSITES)
                if veto and not hard: continue
                rare_shared = {t for t in shared if len(t) >= 3 and t not in STOP_TOKENS}
                union_t = ta | tb
                jaccard = (len(shared) / len(union_t)) if union_t else 0
                coverage = (len(shared) / min(len(ta), len(tb))) if ta and tb else 0
                similar = bool(rare_shared) and jaccard >= 0.34 and coverage >= 0.7
                if d > 50 and not hard and na != nb: similar = False
                same_url = bool(a["url"]) and a["url"].lower() == b["url"].lower()
                if hard or same_url or similar:
                    stats["suspiciousDupes"] += 1
                    flagged_pairs.append((a["id"], b["id"]))
                    if len(dupe_issues) < 2000:
                        dupe_issues.append({"type":"suspicious_dupe","distanceM":int(d),"a":a["id"],"b":b["id"],"nameA":a["name"][:60],"nameB":b["name"][:60]})

    # Cluster-based penalty: count extra ids per cluster, not pairs, and do
    # not double-penalize pairs that are both duplicateCoords and suspicious.
    parent = {}
    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    def union(x, y):
        rx, ry = find(x), find(y)
        if rx != ry: parent[ry] = rx
    for x, y in flagged_pairs + dupcoord_pairs:
        if x and y and x != y: union(x, y)
    clusters = {}
    for x in list(parent.keys()):
        clusters.setdefault(find(x), set()).add(x)
    dupe_extra = sum(len(v) - 1 for v in clusters.values() if len(v) > 1)
    stats["dupeClusters"] = sum(1 for v in clusters.values() if len(v) > 1)

    # quality score 0-100
    total = max(1, stats["webcams"]+stats["traffic"]+stats["safety"])
    penalty = (stats["badCoords"]*3 + stats["duplicateIds"]*2 + dupe_extra + stats["missingName"]*0.2)
    score = max(0, round(100 - (penalty/total)*100, 1))

    report = {"generatedAt": int(time.time()), "qualityScore": score, "stats": stats, "issues": issues[:500], "issueCount": len(issues), "dupeIssues": dupe_issues, "dupeIssueCount": len(dupe_issues)}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"qualityScore": score, **stats}, ensure_ascii=False))
    print(f"Wrote {OUT} issues={len(issues)}")
    critical = stats["badCoords"] + sum(1 for i in issues if i.get("type")=="json_error")
    if critical > 0:
        raise SystemExit(f"Critical data issues: {critical}")

if __name__ == "__main__":
    main()
