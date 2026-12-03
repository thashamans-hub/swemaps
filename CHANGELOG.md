# Changelog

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
