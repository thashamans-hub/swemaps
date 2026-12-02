# SweMaps

SweMaps är en enkel kartapp som samlar svenska kameror på en karta:

- **Trafikkameror** från Trafikverkets öppna API.
- **Publika webbkameror** från OpenStreetMap (Overpass API).

Allt ligger i den här mappen och kan köras lokalt.

## Så använder du appen

### Rekommenderat (Windows)
1. Dubbelklicka på `start.bat`.
2. Appen öppnas på `http://127.0.0.1:8000/`.
3. Lägg in din Trafikverket API-nyckel i sidopanelen och klicka **Spara & hämta**.

`start.bat` startar en liten lokal Python-server (`server.py`). Servern behövs för att webbläsaren ska kunna hämta Trafikverkets API utan CORS-problem.

### Alternativ
- Kör manuellt: `py server.py` eller `python server.py`
- Öppna sedan `http://127.0.0.1:8000/`

Du kan också öppna `index.html` direkt, men då kan Trafikverkets API blockeras av webbläsarens CORS-regler. OSM-webbkameror kan fortfarande fungera.

## Trafikverket API-nyckel (gratis)

1. Gå till https://developer.trafikinfo.trafikverket.se/
2. Skapa konto och skapa en API-nyckel.
3. Klistra in nyckeln i SweMaps.

Nyckeln sparas lokalt i din webbläsare (`localStorage`) på datorn.

## Datakällor och begränsningar

- **Trafikkameror**: Hämtas live från Trafikverkets API när du anger nyckel. Appen visar de kameror som API:t returnerar.
- **Webbkameror**: Hämtas från OpenStreetMap-taggar (`man_made=webcam`, `webcam`, `contact:webcam`) i Sverige. Detta täcker publika webbkameror som finns i OSM, inte nödvändigtvis alla webbkameror som finns på internet.
- Kartunderlag: © OpenStreetMap-bidragsgivare.
- Vissa kamerabilder/länkar kan vara tillfälligt otillgängliga beroende på källa.

## Publicera gratis (så den ligger kvar)

### Alternativ A – Netlify (rekommenderas)
Fungerar bra eftersom projektet inkluderar en Netlify-funktion som proxyar Trafikverket-API:t (undviker CORS).

1. Skapa ett konto på https://app.netlify.com/ (gratis).
2. Gå till **Add new site** > **Deploy manually** (eller "Drag and drop").
3. Dra in hela mappen `Swemaps`.
4. Netlify ger dig en publik URL som t.ex. `https://ditt-namn.netlify.app`.

Du kan också koppla en GitHub-repo för automatiska uppdateringar.

### Alternativ B – GitHub Pages (gratis, väldigt beständigt)
1. Skapa ett nytt repo på GitHub och pusha innehållet i `Swemaps`.
2. I GitHub: **Settings > Pages > Deploy from branch**.
3. Välj branch `main` och rotmapp `/`.

Obs: GitHub Pages är statisk hosting och har ingen inbyggd proxy. OSM-webbkameror fungerar, men Trafikverkets API kan blockeras av CORS i webbläsaren. För Trafikverkets lager är Netlify-alternativet bättre.

### Alternativ C – Vercel
Projektet innehåller även `api/trafikverket.mjs` för Vercel-kompatibel proxy. Importera repot/mappen i Vercel och deploya.

## Hitta nya kameror (crawler)

Kör den inbyggda crawlern för att leta nya gratiskameror och merga in dem i `data/`:

```bash
py scripts/crawl_cameras.py
# eller testa utan att skriva filer:
py scripts/crawl_cameras.py --dry-run
# sök efter nya källor (DuckDuckGo/Google-liknande sök, GitHub, Reddit m.fl.)
py scripts/crawl_cameras.py --discover
```

Crawlern hämtar från kända gratiskällor (t.ex. WorldCam.io, LiveCamsMap, OpenCCTV), dedupar mot befintliga JSON-filer och skriver bara nya kameror. `--discover` gör en best-effort-sökning efter nya kandidat-källor och sparar dem i `data/discovered-sources.json` för granskning.

Efter nya kameror, bygg om län-chunks:

```bash
py scripts/split_by_lan.py
```

GitHub Actions finns för schemalagd hälsokontroll (`.github/workflows/health-check.yml`) och crawl (`.github/workflows/crawl-cameras.yml`).

## Filer

- `index.html` – appens gränssnitt
- `style.css` – styling
- `app.js` – kartlogik, datainhämtning och filter
- `server.py` – lokal statisk server + Trafikverket-proxy
- `start.bat` – enkel start på Windows
- `scripts/crawl_cameras.py` – crawler för att hitta nya gratiskameror
- `netlify.toml` + `netlify/functions/trafikverket.mjs` – Netlify-proxy
- `api/trafikverket.mjs` – Vercel-proxy
- `README.md` – den här guiden
