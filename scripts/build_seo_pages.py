#!/usr/bin/env python3
"""Generate static per-camera SEO pages (kamera/<slug>.html), sitemap.xml and robots.txt.

Usage:
  py scripts/build_seo_pages.py
  py scripts/build_seo_pages.py --limit 100
"""
from __future__ import annotations
import argparse, html, json, re, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = ROOT / "kamera"
BASE = "https://thashamans-hub.github.io/swemaps"
SKIP = {"health.json", "health-history.json", "discovered-sources.json", "quality-report.json",
        "camera.schema.json", "osm-huts.json", "dupe-review.json"}

def slug(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")
    return s or "kamera"

def load_all():
    cams = []
    for p in sorted(DATA.glob("*.json")):
        if p.name in SKIP: continue
        try: d = json.loads(p.read_text(encoding="utf-8"))
        except Exception: continue
        items = d if isinstance(d, list) else []
        if isinstance(d, dict):
            for k in ("cameras", "Camera", "TrafficSafetyCamera"):
                if isinstance(d.get(k), list): items = d[k]; break
        for c in items:
            if isinstance(c, dict): cams.append(c)
    return cams

def coords(c):
    lat, lon = c.get("lat"), c.get("lon")
    if lat is None:
        m = re.search(r"POINT\s*\(([-\d.]+)\s+([-\d.]+)\)", str((c.get("Geometry") or {}).get("WGS84") or ""), re.I)
        if m: lon, lat = float(m.group(1)), float(m.group(2))
    try: return float(lat), float(lon)
    except Exception: return None, None

PAGE = """<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} – SweMaps</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{app}">
<meta property="og:title" content="{title} – SweMaps">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{img}">
<style>body{{font-family:system-ui,sans-serif;margin:0;background:#0b1210;color:#e8efe9}}main{{max-width:640px;margin:0 auto;padding:32px 20px}}img{{max-width:100%;border-radius:12px}}a{{color:#6fe3a1}}.muted{{opacity:.7;font-size:14px}}</style>
</head>
<body><main>
<p><a href="{base}/">← SweMaps</a></p>
<h1>{title}</h1>
<p class="muted">{kind} · {lat}, {lon}</p>
{media}
<p><a href="{app}">Öppna i SweMaps-kartan →</a></p>
<p class="muted">SweMaps samlar svenska trafik- och webbkameror på en karta.</p>
</main></body></html>
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    cams = load_all()
    if args.limit: cams = cams[:args.limit]
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir()
    used = set()
    urls = []
    n = 0
    for c in cams:
        cid = str(c.get("id") or c.get("Id") or "").strip()
        lat, lon = coords(c)
        if not cid or lat is None: continue
        name = str(c.get("name") or c.get("Name") or cid)[:80]
        s = slug(cid)
        base = s
        i = 2
        while s in used:
            s = f"{base}-{i}"; i += 1
        used.add(s)
        url = c.get("url") or c.get("PhotoUrl") or ""
        kind = "Trafikkamera" if "trafikverket-cameras" in cid or c.get("PhotoUrl") else "Webbkamera"
        app = f"{BASE}/?cam={html.escape(cid, quote=True)}"
        media = f'<img src="{html.escape(str(url), quote=True)}" alt="{html.escape(name, quote=True)}" loading="lazy">' if url else ""
        desc = f"{name}: {kind.lower()} i Sverige vid {lat:.4f}, {lon:.4f}. Se den på SweMaps-kartan."
        (OUT / f"{s}.html").write_text(PAGE.format(
            title=html.escape(name), desc=html.escape(desc), img=html.escape(str(url), quote=True),
            app=app, base=BASE, kind=kind, lat=f"{lat:.5f}", lon=f"{lon:.5f}", media=media), encoding="utf-8")
        urls.append(f"{BASE}/kamera/{s}.html")
        n += 1
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(f"  <url><loc>{u}</loc></url>" for u in urls) + "\n</urlset>\n", encoding="utf-8")
    (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n", encoding="utf-8")
    print(f"Wrote {n} camera pages, sitemap.xml ({len(urls)} urls) and robots.txt")

if __name__ == "__main__":
    main()
