#!/usr/bin/env python3
"""Check webcam image URLs and write data/health.json.
Usage:
  py scripts/health_check.py
  py scripts/health_check.py --limit 200
  py scripts/health_check.py --timeout 8
"""
from __future__ import annotations
import argparse, json, ssl, time, urllib.request, concurrent.futures
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "health.json"
CTX = ssl._create_unverified_context()
UA = {"User-Agent": "SweMapsHealthCheck/1.0"}
PREV = {}
TIMEOUT = 8

def is_image_like(url: str) -> bool:
    u = (url or "").lower()
    return u.startswith("http://") or u.startswith("https://")

def load_cams():
    cams = []
    for p in DATA.glob("*.json"):
        if p.name in ("health.json", "health-history.json", "discovered-sources.json", "quality-report.json", "camera.schema.json", "osm-huts.json"):
            continue
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        items = d if isinstance(d, list) else []
        if isinstance(d, dict):
            for k in ("cameras","Camera","TrafficSafetyCamera"):
                if isinstance(d.get(k), list):
                    items = d[k]; break
        for c in items:
            if not isinstance(c, dict): continue
            cid = c.get("id") or c.get("Id")
            url = c.get("url") or c.get("PhotoUrl") or ""
            if not cid or not is_image_like(str(url)): continue
            cams.append({"id": str(cid), "url": str(url)})
    # dedupe by id
    seen=set(); out=[]
    for c in cams:
        if c["id"] in seen: continue
        seen.add(c["id"]); out.append(c)
    return out

def check_one(cam):
    url = cam["url"]
    t0 = time.time()
    status = 0
    ok = False
    err = ""
    ct = ""
    try:
        req = urllib.request.Request(url, headers=UA, method="HEAD")
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=CTX) as r:
            status = getattr(r, "status", 200)
            ct = (r.headers.get("Content-Type") or "").lower()
            ok = 200 <= status < 400
    except Exception:
        try:
            req = urllib.request.Request(url, headers={**UA, "Range":"bytes=0-1024"})
            with urllib.request.urlopen(req, timeout=TIMEOUT, context=CTX) as r:
                status = getattr(r, "status", 200)
                ct = (r.headers.get("Content-Type") or "").lower()
                ok = 200 <= status < 400
        except Exception as e2:
            err = str(e2)[:160]
            ok = False
    ms = int((time.time()-t0)*1000)
    prev = PREV.get(cam["id"], {}) if isinstance(PREV, dict) else {}
    fail_count = int(prev.get("failCount") or 0)
    if ok:
        fail_count = 0
        last_ok = int(time.time())
    else:
        fail_count += 1
        last_ok = prev.get("lastOkAt")
    stability = "stable" if ok and fail_count == 0 else ("down" if fail_count >= 3 else ("unstable" if not ok else "stable"))
    return cam["id"], {"ok": ok, "status": status, "ms": ms, "checkedAt": int(time.time()), "lastOkAt": last_ok, "failCount": fail_count, "stability": stability, "contentType": ct[:80], "err": err}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--timeout", type=int, default=8)
    ap.add_argument("--workers", type=int, default=20)
    args = ap.parse_args()
    global TIMEOUT, PREV
    TIMEOUT = args.timeout

    cams = load_cams()
    if args.limit: cams = cams[:args.limit]
    print(f"Checking {len(cams)} cameras...")

    global PREV
    PREV = {}
    if OUT.exists():
        try: PREV = json.loads(OUT.read_text(encoding="utf-8")).get("cams", {})
        except Exception: pass

    results = dict(PREV)
    done = 0
    okc = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for cid, info in ex.map(check_one, cams):
            results[cid] = info
            done += 1
            if info["ok"]: okc += 1
            if done % 200 == 0:
                print(f"{done}/{len(cams)} ok={okc}")

    out = {"generatedAt": int(time.time()), "total": len(results), "ok": sum(1 for v in results.values() if v.get("ok")), "cams": results}
    OUT.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUT} ok={out['ok']}/{out['total']}")

    # Rolling uptime history (o = ok, x = fail) for popup sparklines.
    HIST = DATA / "health-history.json"
    try:
        prev_hist = json.loads(HIST.read_text(encoding="utf-8")).get("cams", {}) if HIST.exists() else {}
    except Exception:
        prev_hist = {}
    hist = {}
    for cid, info in results.items():
        old = str(prev_hist.get(cid) or "")
        hist[cid] = (old + ("o" if info.get("ok") else "x"))[-14:]
    HIST.write_text(json.dumps({"generatedAt": int(time.time()), "cams": hist}, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {HIST} ({len(hist)} cams)")

if __name__ == "__main__":
    main()
