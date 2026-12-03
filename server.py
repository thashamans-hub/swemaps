#!/usr/bin/env python3
"""Lokal server för SweMaps.

Serverar statiska filer och proxyar Trafikverket-anrop för att undvika CORS-problem.
Kör: python server.py
Öppna sedan: http://localhost:8000
"""

from __future__ import annotations

import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

HOST = "127.0.0.1"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8000
TRAFIKVERKET_URL = "https://api.trafikinfo.trafikverket.se/v2/data.json"
ROOT = Path(__file__).resolve().parent


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        sys.stdout.write("%s - %s\n" % (self.address_string(), fmt % args))

    def do_POST(self):
        if self.path.rstrip("/") == "/api/trafikverket":
            self.handle_trafikverket_proxy()
            return
        self.send_error(404, "Not Found")

    def do_GET(self):
        if self.path.startswith("/api/image-proxy"):
            self.handle_image_proxy()
            return
        return super().do_GET()

    def handle_image_proxy(self):
        from urllib.parse import urlparse, parse_qs
        qs = parse_qs(urlparse(self.path).query)
        url = (qs.get("url") or [""])[0].strip()
        if not (url.startswith("http://") or url.startswith("https://")):
            self.send_error(400, "Missing or invalid url")
            return
        try:
            req = Request(url, headers={"User-Agent":"SweMapsImageProxy/1.0","Accept":"image/*,*/*;q=0.8"})
            with urlopen(req, timeout=12) as resp:
                data = resp.read(5 * 1024 * 1024 + 1)
                if len(data) > 5 * 1024 * 1024:
                    self.send_error(413, "Image too large")
                    return
                ct = resp.headers.get("Content-Type", "application/octet-stream")
                status = resp.status
            self.send_response(status)
            self.send_header("Content-Type", ct)
            self.send_header("Cache-Control", "public, max-age=300, s-maxage=900")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except HTTPError as e:
            data = e.read() or str(e).encode("utf-8", errors="replace")
            self.send_response(e.code)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            payload = json.dumps({"error": str(e)}).encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)

    def handle_trafikverket_proxy(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(length) if length > 0 else b""
        try:
            req = Request(
                TRAFIKVERKET_URL,
                data=body,
                headers={
                    "Content-Type": self.headers.get("Content-Type", "application/json"),
                    "Accept": "application/json",
                    "User-Agent": "SweMaps/1.0",
                },
                method="POST",
            )
            with urlopen(req, timeout=60) as resp:
                data = resp.read()
                status = resp.status
                content_type = resp.headers.get("Content-Type", "application/json; charset=utf-8")
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
        except HTTPError as e:
            data = e.read() or str(e).encode("utf-8", errors="replace")
            self.send_response(e.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
        except URLError as e:
            payload = json.dumps({"error": f"Kunde inte nå Trafikverket: {e}"}).encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as e:  # noqa: BLE001
            payload = json.dumps({"error": str(e)}).encode("utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"SweMaps körs på http://{HOST}:{PORT}")
    print("Tryck Ctrl+C för att stoppa.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStoppar servern...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
