#!/usr/bin/env python3
"""Split camera data into data/lan/<id>.json by point-in-polygon."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
LAN_DIR = DATA / "lan"
LAN_DIR.mkdir(exist_ok=True)

LANS = [
    {"id":"skane","poly":[[56.55,12.45],[56.50,14.60],[55.95,14.55],[55.33,13.35],[55.38,12.65],[55.70,12.45]]},
    {"id":"blekinge","poly":[[56.50,14.40],[56.45,15.85],[56.05,16.00],[56.00,14.75],[56.15,14.45]]},
    {"id":"kronoberg","poly":[[57.25,13.30],[57.20,15.40],[56.45,15.85],[56.50,14.40],[56.70,13.70]]},
    {"id":"kalmar","poly":[[58.15,15.35],[57.95,17.20],[56.60,16.75],[56.45,15.85],[57.20,15.40],[57.35,15.35]]},
    {"id":"gotland","poly":[[58.00,18.00],[57.85,19.40],[56.90,19.30],[56.90,18.10],[57.50,18.00]]},
    {"id":"halland","poly":[[57.60,11.85],[57.55,13.35],[56.70,13.70],[56.50,12.45],[56.95,12.20]]},
    {"id":"jonkoping","poly":[[58.20,13.00],[58.15,15.35],[57.35,15.35],[57.20,13.30],[57.55,13.35],[57.70,13.00]]},
    {"id":"vastra_gotaland","poly":[[59.40,10.80],[59.35,14.70],[58.20,14.80],[58.15,15.35],[58.20,13.00],[57.70,13.00],[57.55,13.35],[57.60,11.85],[58.00,11.10],[58.90,11.10]]},
    {"id":"ostergotland","poly":[[59.05,14.70],[58.95,16.90],[58.15,17.20],[58.15,15.35],[58.20,14.80],[58.70,14.60]]},
    {"id":"sodermanland","poly":[[59.55,15.70],[59.45,17.70],[58.65,17.90],[58.95,16.90],[59.05,14.70],[59.35,14.70]]},
    {"id":"stockholm","poly":[[59.82,17.50],[60.10,18.50],[60.10,19.10],[59.20,19.00],[58.65,17.90],[59.45,17.70],[59.55,16.20]]},
    {"id":"uppsala","poly":[[60.60,17.30],[60.55,18.60],[60.10,19.10],[59.90,18.00],[59.70,17.60],[59.50,17.20],[59.75,16.90],[60.20,16.90],[60.50,17.10]]},
    {"id":"vastmanland","poly":[[60.30,15.40],[60.10,17.30],[59.85,17.30],[59.55,15.70],[59.70,15.40]]},
    {"id":"orebro","poly":[[60.30,14.20],[60.30,15.40],[59.70,15.40],[59.55,15.70],[59.35,14.70],[59.20,14.30],[59.60,14.20]]},
    {"id":"varmland","poly":[[61.10,11.60],[61.05,14.50],[60.30,14.20],[59.60,14.20],[59.20,14.30],[59.35,14.70],[59.40,10.80],[60.10,11.70]]},
    {"id":"dalarna","poly":[[62.30,12.10],[62.20,16.70],[60.70,16.70],[59.95,16.70],[60.10,17.30],[60.30,15.40],[60.30,14.20],[61.05,14.50],[61.10,11.60]]},
    {"id":"gavleborg","poly":[[62.40,15.40],[62.20,17.70],[60.55,18.60],[60.70,16.70],[62.20,16.70],[62.20,15.40]]},
    {"id":"vasternorrland","poly":[[64.00,14.80],[63.80,19.30],[62.20,19.10],[62.20,17.70],[62.40,15.40],[63.20,15.00]]},
    {"id":"jamtland","poly":[[65.15,11.90],[64.90,17.00],[64.00,14.80],[63.20,15.00],[62.40,15.40],[62.20,15.40],[62.30,12.10],[63.50,12.00]]},
    {"id":"vasterbotten","poly":[[66.35,14.30],[66.10,21.60],[64.20,21.80],[63.80,19.30],[64.00,14.80],[64.90,17.00],[65.15,15.00]]},
    {"id":"norrbotten","poly":[[69.10,17.80],[68.50,24.20],[65.70,24.20],[65.60,21.50],[66.10,21.60],[66.35,14.30],[67.90,16.00]]},
]

def pip(lat, lon, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        yi, xi = poly[i]; yj, xj = poly[j]
        intersect = ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi)
        if intersect:
            inside = not inside
        j = i
    return inside

def lan_for(lat, lon):
    for l in LANS:
        if pip(lat, lon, l["poly"]):
            return l["id"]
    return "other"

def load_json(p):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None

def main():
    traffic = load_json(DATA / "trafikverket-cameras.json") or []
    safety = load_json(DATA / "trafikverket-safety-cameras.json") or []

    webcams = []
    for p in DATA.glob("*.json"):
        if p.name in ("health.json", "discovered-sources.json", "quality-report.json", "camera.schema.json", "osm-huts.json", "trafikverket-cameras.json", "trafikverket-safety-cameras.json"):
            continue
        d = load_json(p)
        if isinstance(d, list):
            for c in d:
                if isinstance(c, dict) and c.get("lat") is not None:
                    webcams.append(c)

    buckets = {}
    for lid in [l["id"] for l in LANS] + ["other"]:
        buckets[lid] = {"traffic": [], "safety": [], "webcams": []}

    for c in traffic:
        # traffic has CountyNo; prefer it
        lid = None
        cno = c.get("CountyNo")
        if isinstance(cno, list) and cno:
            no = int(cno[0])
            mapping = {1:"stockholm",3:"uppsala",4:"sodermanland",5:"ostergotland",6:"jonkoping",7:"kronoberg",8:"kalmar",9:"gotland",10:"blekinge",12:"skane",13:"halland",14:"vastra_gotaland",17:"varmland",18:"orebro",19:"vastmanland",20:"dalarna",21:"gavleborg",22:"vasternorrland",23:"jamtland",24:"vasterbotten",25:"norrbotten"}
            lid = mapping.get(no)
        buckets[lid or "other"]["traffic"].append(c)

    for c in safety:
        lid = None
        cno = c.get("CountyNo")
        if isinstance(cno, list) and cno:
            no = int(cno[0])
            mapping = {1:"stockholm",3:"uppsala",4:"sodermanland",5:"ostergotland",6:"jonkoping",7:"kronoberg",8:"kalmar",9:"gotland",10:"blekinge",12:"skane",13:"halland",14:"vastra_gotaland",17:"varmland",18:"orebro",19:"vastmanland",20:"dalarna",21:"gavleborg",22:"vasternorrland",23:"jamtland",24:"vasterbotten",25:"norrbotten"}
            lid = mapping.get(no)
        buckets[lid or "other"]["safety"].append(c)

    seen_w = set()
    seen_r4 = {}
    for c in webcams:
        try:
            lat = float(c.get("lat")); lon = float(c.get("lon"))
        except Exception:
            continue
        name = str(c.get("name") or "").lower().strip()
        url = str(c.get("url") or "").lower().strip()
        cid = str(c.get("id") or "").lower()
        norm = re.sub(r'[^a-z0-9]+','',name)[:40]
        r4 = (round(lat,4), round(lon,4))
        key1 = (r4[0], r4[1], norm)
        key2 = ("url", url) if url else None
        if key1 in seen_w: continue
        if key2 and key2 in seen_w: continue
        # catch near-identical dupes (same r4, overlapping windy/source ids or names)
        prev = seen_r4.get(r4)
        if prev:
            prev_name, prev_id, prev_url = prev
            same_windy = ('1498769200' in cid and '1498769200' in prev_id) or ('1498769200' in url and '1498769200' in prev_url)
            name_overlap = len(set(norm[:20].split()) & set(prev_name[:20].split())) >= 2 if False else (norm[:15] == prev_name[:15] and norm[:15] != '')
            if same_windy or name_overlap:
                continue
        seen_w.add(key1)
        if key2: seen_w.add(key2)
        seen_r4[r4] = (norm, cid, url)
        buckets[lan_for(lat, lon)]["webcams"].append(c)

    for lid, b in buckets.items():
        (LAN_DIR / f"{lid}.json").write_text(json.dumps(b, ensure_ascii=False), encoding="utf-8")
        # alias
        if lid == "vastra_gotaland":
            (LAN_DIR / "vastra-gotaland.json").write_text(json.dumps(b, ensure_ascii=False), encoding="utf-8")
        print(lid, {k: len(v) for k, v in b.items()})

if __name__ == "__main__":
    main()
