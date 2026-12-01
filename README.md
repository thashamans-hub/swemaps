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

## Filer

- `index.html` – appens gränssnitt
- `style.css` – styling
- `app.js` – kartlogik, datainhämtning och filter
- `server.py` – lokal statisk server + Trafikverket-proxy
- `start.bat` – enkel start på Windows
- `README.md` – den här guiden
