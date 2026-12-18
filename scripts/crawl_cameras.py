#!/usr/bin/env python3
"""Crawl free/public Sweden webcam sources and merge into data/*.json.
Usage:
  python scripts/crawl_cameras.py          # crawl and write
  python scripts/crawl_cameras.py --dry-run
"""
from __future__ import annotations
import argparse, json, os, re, ssl, time, urllib.parse, urllib.request, concurrent.futures
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CTX = ssl._create_unverified_context()
UA = {"User-Agent": "SweMapsCrawler/1.0 (+https://github.com/thashamans-hub/swemaps)"}

def get_json(url, headers=None, timeout=30):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        return json.loads(r.read().decode("utf-8", "replace"))

def get_text(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        return r.read().decode("utf-8", "replace")

def norm(s): return re.sub(r"[^a-z0-9]+", "", str(s or "").lower())

def load_existing():
    cams = []
    for p in DATA.glob("*.json"):
        if p.name in ("health.json", "health-history.json", "discovered-sources.json", "quality-report.json", "camera.schema.json", "osm-huts.json"):
            continue
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(d, list): cams.extend(d)
            elif isinstance(d, dict):
                for k in ("cameras","Camera","TrafficSafetyCamera"):
                    if isinstance(d.get(k), list): cams.extend(d[k])
        except Exception:
            pass
    return cams

def dedupe_keys(cams):
    seen = set()
    for c in cams:
        lat, lon = c.get("lat"), c.get("lon")
        if lat is None or lon is None:
            pos = c.get("Geometry",{}).get("WGS84")
            m = re.search(r"POINT\s*\(([-\d.]+)\s+([-\d.]+)\)", str(pos or ""), re.I)
            if m: lon, lat = float(m.group(1)), float(m.group(2))
        try: lat, lon = float(lat), float(lon)
        except Exception: continue
        seen.add((round(lat,3), round(lon,3), norm(c.get("name") or c.get("Name"))[:30]))
        seen.add((round(lat,4), round(lon,4)))
        url = str(c.get("url") or c.get("PhotoUrl") or "").lower().strip()
        if url: seen.add(("url", url))
    return seen

def in_se(lat, lon): return 55 <= lat <= 70 and 10 <= lon <= 25

def add_cam(out, seen, cam):
    lat, lon = cam.get("lat"), cam.get("lon")
    try: lat, lon = float(lat), float(lon)
    except Exception: return False
    if not in_se(lat, lon): return False
    name = str(cam.get("name") or "").strip()
    k1 = (round(lat,3), round(lon,3), norm(name)[:30])
    k2 = (round(lat,4), round(lon,4))
    url = str(cam.get("url") or "").lower().strip()
    if k1 in seen or k2 in seen: return False
    if url and ("url", url) in seen: return False
    seen.add(k1); seen.add(k2)
    if url: seen.add(("url", url))
    out.append(cam)
    return True

def crawl_worldcamio(seen):
    print("[worldcam.io] crawling...")
    queries = ["Sweden","Sverige","Stockholm","Göteborg","Malmö","Uppsala","Umeå","Kiruna","Örebro","Luleå"]
    ids = set()
    items = []
    for q in queries:
        cursor = None
        while True:
            url = f"https://worldcam.io/api/cameras?q={urllib.parse.quote(q)}&limit=100"
            if cursor: url += "&cursor=" + urllib.parse.quote(str(cursor))
            try:
                d = get_json(url)
            except Exception as e:
                print("  err", q, e); break
            batch = d.get("items", [])
            for it in batch:
                iid = it.get("id")
                if iid in ids: continue
                ids.add(iid)
                coords = (it.get("location") or {}).get("coordinates") or []
                if len(coords) < 2: continue
                lon, lat = float(coords[0]), float(coords[1])
                if not in_se(lat, lon): continue
                cid = str(iid)
                enc = urllib.parse.quote(cid, safe="")
                items.append({
                    "id": "wcio/" + cid.replace(" ","_"),
                    "lat": lat, "lon": lon,
                    "name": str(it.get("name") or cid),
                    "url": f"https://worldcam.io/api/cameras/{enc}/preview",
                    "description": "Källa: WorldCam.io",
                    "operator": str(it.get("source") or ""),
                    "website": f"https://worldcam.io/cameras/{enc}",
                })
            cursor = d.get("next_cursor")
            if not cursor or not batch: break
            time.sleep(0.1)
    out = []
    for c in items: add_cam(out, seen, c)
    print(f"  found {len(items)} in SE, {len(out)} new")
    return out

def crawl_livecamsmap(seen):
    print("[livecamsmap] crawling sitemap...")
    try:
        idx = get_text("https://livecamsmap.com/sitemap.xml")
    except Exception as e:
        print("  err", e); return []
    sms = re.findall(r"<loc>(.*?webcams-\d+\.xml)</loc>", idx)
    urls = []
    for sm in sms:
        try:
            xml = get_text(sm)
            urls.extend(re.findall(r"<loc>(https://livecamsmap\.com/webcam/sweden/[^<]+)</loc>", xml))
        except Exception:
            pass
    print(f"  {len(urls)} sweden urls")

    def fetch(u):
        try:
            html = get_text(u)
            latm = re.search(r'"latitude"\s*:\s*"?([0-9.\-]+)"?', html)
            lonm = re.search(r'"longitude"\s*:\s*"?([0-9.\-]+)"?', html)
            if not latm or not lonm: return None
            lat, lon = float(latm.group(1)), float(lonm.group(1))
            if not in_se(lat, lon): return None
            tm = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.I|re.S)
            name = re.sub("<[^>]+>","",tm.group(1)).strip() if tm else u.rsplit("/",1)[-1]
            og = re.search(r'og:image"\s+content="([^"]+)"', html)
            return {"id":"lcm/"+u.rstrip("/").split("/")[-1], "lat":lat, "lon":lon, "name":name, "url":og.group(1) if og else "", "description":"Källa: LiveCamsMap", "operator":"", "website":u}
        except Exception:
            return None
    out = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        for r in ex.map(fetch, urls):
            if r: add_cam(out, seen, r)
    print(f"  {len(out)} new")
    return out

def crawl_opencctv(seen):
    print("[opencctv] crawling...")
    items = []
    page = 1
    while True:
        try:
            d = get_json(f"https://opencctv.org/api/cameras/list?country=SE&page={page}")
        except Exception as e:
            print("  err", e); break
        cams = d.get("data") or d.get("cameras") or d.get("items") or []
        if not cams: break
        for c in cams:
            lat, lon = c.get("lat"), c.get("lon")
            try: lat, lon = float(lat), float(lon)
            except Exception: continue
            if not in_se(lat, lon): continue
            if str(c.get("source","")).lower() == "trafikverket": continue
            cid = str(c.get("id") or "")
            url = str(c.get("url") or c.get("feed_url") or "")
            website = str(c.get("website") or "")
            if not cid or (not url and not website): continue
            desc = str(c.get("desc") or c.get("description") or "")
            if c.get("city") and str(c["city"]) not in desc:
                desc = (desc + " " if desc else "") + f"Stad: {c['city']}"
            desc = (desc.strip() + " Källa: OpenCCTV").strip()
            items.append({"id":"oc/"+cid.replace(" ","_"), "lat":lat, "lon":lon, "name":str(c.get("name") or cid), "url":url, "description":desc, "operator":str(c.get("source") or ""), "website":website, "category":c.get("category") or ""})
        if not d.get("next_page_url") and len(cams) < 50: break
        page += 1
        time.sleep(0.2)
        if page > 80: break
    out = []
    for c in items: add_cam(out, seen, c)
    print(f"  found {len(items)}, {len(out)} new")
    return out

def crawl_webbkameror(seen):
    """webbkameror.se (Next.js): folder tree under /countries/sweden, camera
    entries in the Apollo state, coordinates on each camera page (GeoPosition)."""
    print("[webbkameror.se] crawling...")
    base = "https://www.webbkameror.se"
    def apollo(u):
        m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', get_text(u), re.S)
        return json.loads(m.group(1))["props"]["pageProps"].get("initialApolloState") or {} if m else {}
    try:
        root = get_text(base + "/countries/sweden")
    except Exception as e:
        print("  err", e); return []
    folders = sorted(set(re.findall(r'href="(/countries/sweden/[^"]*)"', root)))
    cams = {}
    def list_folder(path):
        out = {}
        try: aps = apollo(base + path)
        except Exception: return out
        for k, v in aps.items():
            if not k.startswith("MediaBlurb:"): continue
            url = v.get("url") or ""
            if not url.startswith("/countries/sweden"): continue
            if v.get("countryCode") not in (None, "SE"): continue
            if v.get("isFolder"):
                if url not in folders and url not in visited: folders.append(url)
            elif v.get("imageUrl") or v.get("mediaType") == "WEBCAM":
                out[url] = v
        return out
    # BFS: child folders found while listing must be visited too (batched).
    visited = set()
    while folders:
        batch = folders[:20]; folders = folders[20:]
        batch = [p for p in batch if p not in visited]
        if not batch: continue
        visited.update(batch)
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
            for out in ex.map(list_folder, batch):
                cams.update(out)
    def fetch(path):
        try: html = get_text(base + path)
        except Exception: return None
        m = re.search(r'"GeoPosition","lat":([0-9.\-]+),"long":([0-9.\-]+)', html)
        if not m: return None
        lat, lon = float(m.group(1)), float(m.group(2))
        if not in_se(lat, lon): return None
        meta = cams[path]
        slug = path.rsplit("/", 1)[-1]
        return {"id": "wk/" + slug, "lat": lat, "lon": lon,
                "name": str(meta.get("title") or slug), "url": str(meta.get("imageUrl") or ""),
                "description": "Källa: Webbkameror.se", "operator": "", "website": base + path}
    out = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        for r in ex.map(fetch, list(cams)):
            if r: add_cam(out, seen, r)
    print(f"  {len(cams)} listed, {len(out)} new")
    return out

OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

def crawl_osm_webcams(seen):
    """Refresh OSM webcam-tagged objects via Overpass, rotating mirrors."""
    print("[osm] crawling webcam tags via Overpass...")
    q = """
[out:json][timeout:180];
(
  nwr["contact:webcam"](55.0,10.0,70.0,25.0);
  nwr["camera:type"="webcam"](55.0,10.0,70.0,25.0);
);
out center tags;
"""
    data = urllib.parse.urlencode({"data": q}).encode()
    res = None
    for m in OVERPASS_MIRRORS:
        try:
            req = urllib.request.Request(m, data=data, headers={**UA, "Content-Type": "application/x-www-form-urlencoded", "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=240, context=CTX) as r:
                res = json.loads(r.read().decode("utf-8", "replace"))
            print("  mirror ok:", m.split("/")[2])
            break
        except Exception as e:
            print("  mirror failed:", m.split("/")[2], str(e)[:80])
    if not res:
        print("  all mirrors failed")
        return []
    out = []
    for e in res.get("elements", []):
        lat = e.get("lat") or (e.get("center") or {}).get("lat")
        lon = e.get("lon") or (e.get("center") or {}).get("lon")
        if lat is None or lon is None: continue
        tg = e.get("tags") or {}
        url = tg.get("contact:webcam") or tg.get("image") or ""
        add_cam(out, seen, {"id": f"osm/{e['type']}/{e['id']}", "lat": lat, "lon": lon,
                            "name": tg.get("name") or tg.get("operator") or "Webbkamera",
                            "url": url, "description": "Källa: OpenStreetMap",
                            "operator": tg.get("operator") or "", "website": tg.get("website") or ""})
    print(f"  {len(out)} new")
    return out

def discover_sources():
    """Best-effort search for new Sweden webcam sources. Writes review queue."""
    print("[discover] Searching public sources for Sweden webcam candidates...")
    queries = [
        "Sweden public webcams JSON API",
        "svenska webbkameror öppet API lista",
        "Sweden live traffic webcams geojson",
        "webcam directory Sweden coordinates dataset",
        "kommun webbkameror sverige live",
        "hamn webbkameror sverige",
        "skidort webbkamera sverige",
    ]
    found = set()

    # DuckDuckGo HTML (no key, best-effort)
    for q in queries:
        try:
            url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote(q)
            html = get_text(url)
            for m2 in re.findall(r'href="([^"]+)"', html):
                if m2.startswith("//duckduckgo.com/l/?uddg="):
                    m2 = urllib.parse.unquote(m2.split("uddg=",1)[1].split("&",1)[0])
                if not m2.startswith("http"): continue
                low = m2.lower()
                if any(x in low for x in ["webcam","kamera","camera","trafikverket","opendata","geojson","livecam"]):
                    if any(x in low for x in ["google.","youtube.","facebook.","instagram.","tiktok."]): continue
                    found.add(m2.split("#")[0])
        except Exception as e:
            print("  ddg err", e)
        time.sleep(0.4)

    # Reddit JSON
    for q in ["sweden webcams list", "swedish traffic cameras api", "webbkamera sverige lista"]:
        try:
            url = "https://www.reddit.com/search.json?q=" + urllib.parse.quote(q) + "&limit=20"
            d = get_json(url, headers={"Accept":"application/json"})
            for child in (d.get("data",{}).get("children") or []):
                data = child.get("data",{})
                u = data.get("url_overridden_by_dest") or data.get("url") or ""
                text = (data.get("selftext") or "") + " " + (data.get("title") or "")
                for m2 in re.findall(r'https?://[^\s\)\]]+', text + " " + u):
                    m2 = m2.rstrip(".,;:!?\"')")
                    if any(x in m2.lower() for x in ["webcam","camera","geojson","opendata"]):
                        found.add(m2)
        except Exception as e:
            print("  reddit err", e)
        time.sleep(0.4)

    # GitHub repo search
    for q in ["sweden webcams", "swedish traffic cameras", "webcam sweden geojson"]:
        try:
            url = "https://api.github.com/search/repositories?q=" + urllib.parse.quote(q) + "&per_page=10"
            d = get_json(url, headers={"Accept":"application/vnd.github+json"})
            for item in d.get("items", []) or []:
                if item.get("html_url"): found.add(item["html_url"])
                if item.get("homepage"): found.add(item["homepage"])
        except Exception as e:
            print("  github err", e)
        time.sleep(0.4)

    probes = [
        "https://www.skistar.com/sv/vara-skidorter/are/vader-och-backar/webbkameror-i-are/",
        "https://www.vaplan.com/",
        "https://www.trafiken.nu/",
        "https://visitsweden.com/",
        "https://www.webbkameror.se/",
    ]
    for u in probes: found.add(u)

    out_path = ROOT / "data" / "discovered-sources.json"
    prev = {}
    if out_path.exists():
        try: prev = json.loads(out_path.read_text(encoding="utf-8"))
        except Exception: pass
    prev_items = prev.get("items") or []
    prev_by_url = {it.get("url"): it for it in prev_items if isinstance(it, dict) and it.get("url")}
    # also accept old candidates list
    for u in prev.get("candidates") or []:
        if isinstance(u, str) and u not in prev_by_url:
            prev_by_url[u] = {"url": u, "status":"review", "notes":"legacy"}

    items = []
    for u in sorted(found):
        old = prev_by_url.get(u, {})
        items.append({
            "url": u,
            "status": old.get("status","review"),
            "notes": old.get("notes",""),
            "firstSeenAt": old.get("firstSeenAt", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())),
            "lastSeenAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        })
    out = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "count": len(items), "items": items}
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[discover] Wrote {out_path} ({len(items)} candidates)")
    return items

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--discover", action="store_true", help="Search Google/DDG, GitHub, Reddit and known sources for new camera source candidates")
    args = ap.parse_args()

    if args.discover:
        discover_sources()
        return

    existing = load_existing()
    seen = dedupe_keys(existing)
    print(f"Existing records: {len(existing)}, dedupe keys: {len(seen)}")

    new_wcio = crawl_worldcamio(seen)
    new_lcm = crawl_livecamsmap(seen)
    new_oc = crawl_opencctv(seen)
    new_wk = crawl_webbkameror(seen)
    new_osm = crawl_osm_webcams(seen)

    summary = {"worldcamio": len(new_wcio), "livecamsmap": len(new_lcm), "opencctv": len(new_oc), "webbkameror": len(new_wk), "osm": len(new_osm)}
    print("New cameras:", summary)
    if args.dry_run:
        print("Dry run - no files written.")
        return

    def merge_file(name, new_items):
        if not new_items: return
        p = DATA / name
        cur = []
        if p.exists():
            try:
                d = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(d, list): cur = d
            except Exception: pass
        cur.extend(new_items)
        p.write_text(json.dumps(cur, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Wrote {p} (+{len(new_items)}, total {len(cur)})")

    merge_file("worldcamio-webcams.json", new_wcio)
    merge_file("livecamsmap-webcams.json", new_lcm)
    merge_file("opencctv-se-webcams.json", new_oc)
    merge_file("webbkameror-se-webcams.json", new_wk)
    merge_file("osm-webcams.json", new_osm)

if __name__ == "__main__":
    main()
