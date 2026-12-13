# Changelog

## vNext (2026-12-13)
- Fler kameror: +91 Windy, +7 OSM-webbkameror, +7 WebcamCollections, +6 LiveCamsMap.
- Stugor/vindskydd: lagret på som standard med lazy laddning (kan stängas av, sparas i permalänk).
- Datauppdatering via Overpass-mirror (maps.mail.ru) när overpass-api.de inte svarar.

## vNext (2026-12-04)
- Friluftsliv-lager: 9699 stugor & vindskydd från OSM i hela Sverige (laddas på begäran, eget kluster/ikon/popup).
- Google Street View-länk i kamera- och stugpopups.
- Prestanda: memoizer (WGS84, söksträng, källor, kategori), en bounds-beräkning per render, Set-baserade favoriter/län-räkning, HTTP-cache för län-chunks.

## vNext (2026-12-03)
- SV/EN språkväxlare (i18n-infrastruktur + data-i18n för huvud-UI).
- Nära mig + radiefilter, sparas i permalänk.
- Live Pulse: auto-refresh, bevaka favoriter-notis, visuell aktiv-status.
- Kameravisning: kopiera kameralänk, bättre popup/polish.
- Datakvalitet: `validate_data.py` med qualityScore/suspicious dupes; `health_check.py` stability.
- Crawler: discover review queue (`items` med status), fler sökfrågor/källkandidater.
- CI: Playwright E2E smoke + artifacts; SW stale-while-revalidate för `data/`.
- Backend-light scaffold: Cloudflare Worker-exempel för image proxy.
- Release: changelog + release workflow (zip artifact).
