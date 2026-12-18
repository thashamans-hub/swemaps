# SweMaps

SweMaps är en snabb, statisk kartapp för svenska kameror – byggd för att hitta, filtrera och visa trafik- och webbkameror direkt på karta.

**Live:** https://thashamans-hub.github.io/swemaps/  
**Repo:** https://github.com/thashamans-hub/swemaps

## Funktioner

- **Kamerakällor**: Trafikverket trafikkameror, Trafikverket trafiksäkerhetskameror (utan livebild), OSM-webbkameror (live Overpass), samt inbyggda källor: WorldCam, Webcamtaxi, WebcamCollections, OpenCCTV, WorldCam.io, LiveCamsMap, Vaplan, Windy (inbyggd SE-lista), samt manuellt kuraterade kameror.
- **Län-chunks & prestanda**: data laddas per län/chunk, rendering filtreras på aktuell kartvy (bbox) för snabbare upplevelse.
- **Skåne först**: snabb start med Skåne, välj län/alla län via top-panel.
- **Epic UI**: glassmorphism, HUD med live-antal i vy, mörkt läge, basemap-väljare (Auto/Ljus/Mörk/Satellit), responsiv mobil-drawer, SV/EN-språkväxlare.
- **Sök & filter**: global sök, sök i filterpanel, bara aktiva trafikkameror, dölj trasiga (hälsokoll), bara bild-URL, bara favoriter, källa, kategori, Nära mig-radie, återställ filter.
- **Favoriter & senast visade**: sparas lokalt i webbläsaren, med export/import (JSON).
- **Kameravisning**: popup i karta, uppdatera bild, helskärm/bildvisare med zoom/pan/tidsstämpel, lägg till i multivisning, kopiera koordinat/kameralänk, Google Maps, rapportera fel.
- **Live Pulse**: auto-uppdatera synliga kamerabilder med valbart intervall, manuell uppdatering av vy, bevaka favoriter och valfri webbläsarnotis.
- **Friluftsliv (OSM)**: stugor & vindskydd i hela Sverige som eget lager (på som standard, laddas lazy efter start, kan stängas av).
- **Google Street View**: öppna gatu-vy direkt från kamera- och stugpopups.
- **Multivisning**: se flera kameror samtidigt.
- **Slumpa kamera**: hoppa till en slumpad kamera i aktuell vy.
- **Utforska i vy**: sidopanel med kameror i aktuell karta, sortering (närmast/namn/stabilast) och snabbfokus.
- **Delning**: permalänk kopierar aktuell vy/filter/län.
- **PWA**: manifest + service worker för installering/offline-shell.
- **Onboarding & A11y**: första-besök-guide, fokusmarkering, reduced-motion, dialog-ARIA.
- **Tangentbordsgenvägar**: `/` sök, `T` tema, `S` dela, `R` slumpa, `F` meny/fokus, `?` hjälp, `Esc` stäng.
- **Valfria nycklar**: Trafikverket API-nyckel och Windy Webcams API-nyckel.
- **Valfri bildproxy**: eget proxy-prefix för CORS/cache (t.ex. `https://wsrv.nl/?url=`).

## Nytt (senaste versionen)

- **5 språk**: SV/EN/DE/NO/FI med automatisk fallback till engelska för ej översatta nycklar.
- **Hälsostatus på som standard** + uptime-sparkline per kamera i popupen (från `data/health-history.json`).
- **Fullständig permalänk**: vy, lager, kategori, källa, radie, stugor, språk, kartstil och fokuserad kamera.
- **Kartverktyg**: täthetskarta (heatmap), avståndsmätning och inbäddningskod.
- **Inbäddning**: `embed.html` – fristående widget för iframe på andra sajter.
- **Offline**: favoritbilder och valda län kan förcachas via service workern.
- **Molnsynk**: GitHub-OAuth och synkade favoriter via Cloudflare-workern; delade samlingar med kod.
- **Bakgrundsbevakning**: periodisk hälsokontroll av favoriter i service workern + push-registrering.
- **Datakvalitet**: automatisk dubblettrensning (`scripts/dedupe_cameras.py`) och granskningskö i `data/dupe-review.json`.
- **Källdashboard**: `dashboard.html` med kameror/hälsa per källa (`data/source-stats.json`).
- **SEO**: statiska kamerasidor i `kamera/`, `sitemap.xml` och `robots.txt`.
- **Fler tester**: E2E för stugor, permalänk och utforskaren; axe-core-tillgänglighetstest i CI.

## Kör lokalt (Windows)

```bat
start.bat
```

eller:

```bash
py server.py
```

Öppna sedan `http://127.0.0.1:8000/`.

> Direktöppning av `index.html` kan ge CORS-problem för vissa live-API:er. Lokal server rekommenderas.

## Tester

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

## Scripts

```bash
# Hitta nya kameror
py scripts/crawl_cameras.py
py scripts/crawl_cameras.py --dry-run
py scripts/crawl_cameras.py --discover

# Bygg om län-chunks efter dataändring
py scripts/split_by_lan.py

# Hälsokontroll (skriver data/health.json)
py scripts/health_check.py
py scripts/health_check.py --limit 200 --timeout 8
```

## GitHub Actions

- `.github/workflows/health-check.yml` - daglig hälsokontroll, uppdaterar `data/health.json`.
- `.github/workflows/crawl-cameras.yml` - veckovis crawl + rebuild av län-chunks.

## Deploy

### GitHub Pages
Statisk hosting. Funkar bra för inbyggd data, län-chunks, OSM live (om CORS/Overpass tillåter) och valfria klientnycklar.

### Netlify / Vercel
Har proxy-endpoints för Trafikverket (`netlify/functions/trafikverket.mjs`, `api/trafikverket.mjs`).

## Projektstruktur

```text
app.js                      # Kartlogik, filter, rendering, UI
index.html                  # UI
style.css                   # Styling + dark mode
sw.js                       # Service worker
manifest.webmanifest        # PWA manifest
server.py                   # Lokal server + Trafikverket-proxy
scripts/
  crawl_cameras.py          # Crawler/discovery
  split_by_lan.py           # Bygger data/lan/*.json
  health_check.py           # Hälsokontroll (+ uptime-historik)
  dedupe_cameras.py         # Rensar bekräftade dubbletter + granskningskö
  build_seo_pages.py        # Statiska kamerasidor + sitemap
  build_source_stats.py     # data/source-stats.json till dashboard
data/
  *.json                    # Källdata
  lan/*.json                # Per-län chunks
kamera/*.html               # SEO-sidor per kamera
embed.html                  # Inbäddningsbar widget
dashboard.html              # Källdashboard
.github/workflows/          # Automation
```

## Statiska källor

- `data/osm-webcams.json` - OSM-webbkameror (Overpass-extrakt) som statisk fallback.
- `data/windy-se-webcams.json` - inbyggd Windy/Webcams.travel-SE-lista.
- `data/osm-huts.json` - stugor & vindskydd (OSM/Overpass), eget lager.

## Manuella källor

- `data/manual-webcams.json` - kuraterade kameror som mergas in i län-chunks via `py scripts/split_by_lan.py`.



## Kvalitet & automation

- `py scripts/validate_data.py` - validerar data och skriver `data/quality-report.json`.
- `py scripts/health_check.py` - rikare hälsokoll (status, latens, failCount, lastOkAt).
- `data/camera.schema.json` - enkel JSON-schema för webbkameraobjekt.
- `.github/workflows/ci.yml` - py_compile, node --check, datavalidering.
- `.github/ISSUE_TEMPLATE/camera-report.yml` - kamerarapportmall; popup-länken förifyller fält.

## Backend-light (valfritt)

- `cloudflare/worker.js` - Cloudflare Worker för image-proxy, GitHub-OAuth, favoritsync och delade samlingar.
  - KV-bindning: `FAVS`
  - Secrets/vars: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `APP_URL`
  - Endpoints: `/auth/github`, `/auth/github/callback`, `/api/favorites` (GET/PUT), `/api/collections` (POST/GET), `/api/push/subscribe`
  - Appen ansluter via fältet "Worker-URL" i favoritpanelen.

## Bildproxy (CORS/cache)

- Lokal: `server.py` har `/api/image-proxy?url=...`
- Netlify: `netlify/functions/image-proxy.mjs`
- Vercel: `api/image-proxy.mjs`

Sätt proxy-prefix i UI (t.ex. `/api/image-proxy?url=`) för bättre bildkompatibilitet.
## Datakällor & ansvar

- Trafikverket: officiellt öppet API/data (med nyckel för live).
- OpenStreetMap/Overpass: community-data, kan vara ofullständig/tillfällig.
- Tredjepartskameror: tillgänglighet, licens och bildinnehåll styrs av respektive källa.
- Trafiksäkerhetskameror visar **inte** livebild.

## Licens / notis

Kartan och kod i detta repo är för SweMaps-projektet. Externa datakällor har egna villkor/licenser. Verifiera alltid källa innan återanvändning.
