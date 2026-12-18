# Changelog

## vNext (2026-12-18)
- 18-punktsplan genomförd: hälsostatus som standard + uptime-sparklines, fullständig permalänk, dubbelttrensning (319 borttagna, score 87,5) + granskningskö, bildproxy-fallback, logg-i18n/aria-labels, Overpass-spegelrotation, fler E2E-tester + Lighthouse-CI, täthetskarta/avståndsmätning/inbäddning, chunkad utforskare, SEO-sidor (6495) + sitemap, offline-förcache, DE/NO/FI-språk, GitHub-OAuth/molnsynk/delade samlingar/push-registrering i workern, källdashboard.

## vNext (2026-12-14)
- Ny kamerakälla: webbkameror.se (Next.js-folder-träd under /countries/sweden, koordinater från kamerasidornas GeoPosition) – 217 listade, 15 nya efter dedupe.
- i18n fullföljd: ~85 anropspunkter + 55 nya EN-nycklar, 26 HTML-attribut (data-i18n/-title), reversibelt SV↔EN-verifierat av E2E.
- Dubblettanalys: flaggade par 1764→1088 (riktning/bearing-veto, windy-id-namespace, samma-källa-URL-veto, stoppordet `webbkamera`, coverage 0.7); 25 exakta URL-dubbletter rensade ur data (webcams 2405→2380); qualityScore 79,6→83,4.
- Rapportfix: `dupeIssues` med egen cap (reporterings-trunkering 475/1764 borta).
- E2E: nytt test för SV→EN→SV-roundtrip.

## vNext (2026-12-13, stabilisering)
- E2E/CI verifierad lokalt: tvärplattforms-webServer (`py`/`python3`/`python`), html-reporter, Node 22 + `npm ci`.
- Buggfixar från E2E: dubblett-id `near-me` (kartknapp var död), `APP_VERSION`/whatsnew-scope, saknad `clear-broken-favs`-knapp.
- i18n: `t()`-interpolering `{n}`, reversibel `applyLang`, saknade `near.*`-nycklar, ~60 HTML-texter inkopplade.
- Datakvalitet: diakritik-foldning, riktningsveto, vaplan-placeholder-guard, klusterstraff (score 74,9→79,6).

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
