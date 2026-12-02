/* SweMaps - Sveriges kameror på en karta
 * Trafikkameror: Trafikverket Open API (kräver gratis API-nyckel)
 * Webbkameror: OpenStreetMap via Overpass API
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'swemaps.trafikverket.key';
  const TRAFIKVERKET_DIRECT_URL = 'https://api.trafikinfo.trafikverket.se/v2/data.json';
  const TRAFIKVERKET_PROXY_URL = '/api/trafikverket';
  const STATIC_TRAFFIC_URL = './data/trafikverket-cameras.json';
  const STATIC_SAFETY_URL = './data/trafikverket-safety-cameras.json';
  const STATIC_WEBCAM_URL = './data/osm-webcams.json';
  const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

  function getTrafikverketUrls() {
    const urls = [];
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      urls.push(TRAFIKVERKET_PROXY_URL); // lokal proxy via server.py
      urls.push('/.netlify/functions/trafikverket'); // Netlify function
      urls.push('/api/trafikverket'); // generell proxy-path
    }
    // Unika URL:er
    return [...new Set(urls)];
  }

  const els = {
    mapOverlay: document.getElementById('map-overlay'),
    overlayText: document.getElementById('overlay-text'),
    status: document.getElementById('status'),
    toggleTraffic: document.getElementById('toggle-traffic'),
    toggleSafety: document.getElementById('toggle-safety'),
    toggleWebcam: document.getElementById('toggle-webcam'),
    countTraffic: document.getElementById('count-traffic'),
    countSafety: document.getElementById('count-safety'),
    countWebcam: document.getElementById('count-webcam'),
    apiKey: document.getElementById('api-key'),
    saveKey: document.getElementById('save-key'),
    clearKey: document.getElementById('clear-key'),
    search: document.getElementById('search'),
    onlyActive: document.getElementById('only-active'),
    openMulti: document.getElementById('open-multi'),
    clearMulti: document.getElementById('clear-multi'),
    multiCount: document.getElementById('multi-count'),
    multiView: document.getElementById('multi-view'),
    multiGrid: document.getElementById('multi-grid'),
    multiSub: document.getElementById('multi-sub'),
    multiRefreshAll: document.getElementById('multi-refresh-all'),
    multiFullscreen: document.getElementById('multi-fullscreen'),
    multiClose: document.getElementById('multi-close'),
  };

  const state = {
    traffic: [],
    safety: [],
    webcams: [],
    search: '',
    onlyActive: true,
    multi: [],
  };

  // --- Utilities ---
  function log(message, type = 'info') {
    const entry = document.createElement('div');
    entry.className = `status-entry ${type}`.trim();
    const time = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const t = document.createElement('span');
    t.className = 'status-time';
    t.textContent = time;
    entry.appendChild(t);
    entry.appendChild(document.createTextNode(message));
    els.status.prepend(entry);
  }

  function setOverlay(show, text) {
    if (text) els.overlayText.textContent = text;
    els.mapOverlay.classList.toggle('hidden', !show);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseWGS84(wgs84) {
    if (!wgs84 || typeof wgs84 !== 'string') return null;
    const m = wgs84.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (!m) return null;
    const lon = Number(m[1]);
    const lat = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < 55 || lat > 70 || lon < 10 || lon > 25) {
      // Still allow but it's outside typical Sweden bbox; keep it.
    }
    return { lat, lon };
  }

  function normalizeText(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  // --- Map ---
  const map = L.map('map', { preferCanvas: true }).setView([62.95, 16.5], 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsgivare'
  }).addTo(map);

  function makeCluster(className) {
    return L.markerClusterGroup({
      chunkedLoading: true,
      chunkInterval: 150,
      maxClusterRadius: 48,
      spiderfyOnMaxZoom: true,
      disableClusteringAtZoom: 15,
      iconCreateFunction(cluster) {
        const childCount = cluster.getChildCount();
        let size = 'small';
        if (childCount >= 100) size = 'large';
        else if (childCount >= 20) size = 'medium';
        return new L.DivIcon({
          html: `<div><span>${childCount}</span></div>`,
          className: `marker-cluster marker-cluster-${size} ${className}`,
          iconSize: new L.Point(40, 40)
        });
      }
    });
  }

  const trafficCluster = makeCluster('traffic-cluster');
  const safetyCluster = makeCluster('safety-cluster');
  const webcamCluster = makeCluster('webcam-cluster');
  trafficCluster.addTo(map);
  safetyCluster.addTo(map);
  webcamCluster.addTo(map);

  function icon(color, stroke) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40"><path fill="${color}" stroke="${stroke}" stroke-width="1.5" d="M14 1C7.1 1 1.5 6.6 1.5 13.5c0 9.4 11.1 24 11.6 24.6a1.2 1.2 0 0 0 1.8 0c.5-.6 11.6-15.2 11.6-24.6C26.5 6.6 20.9 1 14 1z"/><circle cx="14" cy="13" r="5.2" fill="rgba(255,255,255,0.92)"/></svg>`;
    return L.divIcon({
      className: '',
      html: svg,
      iconSize: [28, 40],
      iconAnchor: [14, 39],
      popupAnchor: [0, -34]
    });
  }

  const trafficIcon = icon('#d94f3d', '#9e3325');
  const safetyIcon = icon('#d97706', '#92400e');
  const webcamIcon = icon('#1f7a8c', '#145766');

  // --- Multi-view / fullscreen / refresh ---
  function camKey(cam) {
    return String(cam.id || `${cam.kind}:${cam.lat},${cam.lon}:${cam.name}`);
  }

  function withCacheBust(url) {
    if (!/^https?:\/\//i.test(url || '')) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}_cb=${Date.now()}`;
  }

  function mediaHtml(cam, large = false) {
    const url = cam.url || '';
    const safeUrl = /^https?:\/\//i.test(url) ? url : '';
    const name = escapeHtml(cam.name || 'Kamera');
    if (!safeUrl) return `<div class="no-img">Ingen förhandsvisning tillgänglig</div>`;
    if (cam.kind === 'traffic' || isImageUrl(safeUrl)) {
      const cls = large ? 'cam-img cam-img-large' : 'cam-img';
      return `<img class="${cls}" src="${escapeHtml(safeUrl)}" alt="${name}" loading="lazy" onerror="this.outerHTML='<div class=\\'no-img\\'>Kunde inte ladda bild</div>'">`;
    }
    return `<div class="cam-embed-wrap"><iframe class="cam-embed" src="${escapeHtml(safeUrl)}" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="${name}"></iframe></div>`;
  }

  function updateMultiMeta() {
    const n = state.multi.length;
    if (els.multiCount) els.multiCount.textContent = `${n} kameror valda`;
    if (els.multiSub) els.multiSub.textContent = `${n} kameror`;
  }

  function renderMulti() {
    updateMultiMeta();
    if (!els.multiGrid) return;
    if (!state.multi.length) {
      els.multiGrid.innerHTML = `<div class="muted">Inga kameror valda ännu. Klicka på en kamera i kartan och välj "Lägg till i multivisning".</div>`;
      return;
    }
    els.multiGrid.innerHTML = state.multi.map((cam) => {
      const key = escapeHtml(camKey(cam));
      const name = escapeHtml(cam.name || 'Kamera');
      const meta = escapeHtml([cam.kindLabel, cam.location].filter(Boolean).join(' · '));
      return `<article class="multi-card" data-key="${key}">
        <div class="multi-card-media">${mediaHtml(cam, false)}</div>
        <div class="multi-card-body">
          <h3 class="multi-card-title">${name}</h3>
          <div class="multi-card-meta">${meta}</div>
          <div class="multi-card-actions">
            <button class="btn small" data-action="refresh" data-key="${key}">Uppdatera</button>
            <button class="btn small" data-action="fullscreen" data-key="${key}">Helskärm</button>
            <button class="btn small danger" data-action="remove" data-key="${key}">Ta bort</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }

  function addToMulti(cam) {
    const key = camKey(cam);
    if (state.multi.some(c => camKey(c) === key)) {
      log(`"${cam.name || 'Kamera'}" finns redan i multivisning.`, 'info');
      els.multiView?.classList.remove('hidden');
      return;
    }
    state.multi.push({ ...cam });
    renderMulti();
    els.multiView?.classList.remove('hidden');
    log(`Lade till "${cam.name || 'Kamera'}" i multivisning.`, 'ok');
  }

  function removeFromMulti(key) {
    state.multi = state.multi.filter(c => camKey(c) !== key);
    renderMulti();
  }

  function refreshMediaElement(container) {
    if (!container) return;
    const img = container.querySelector('img');
    if (img) {
      img.src = withCacheBust(img.src);
      return;
    }
    const iframe = container.querySelector('iframe');
    if (iframe) {
      iframe.src = withCacheBust(iframe.src);
    }
  }

  function refreshMultiByKey(key) {
    const card = els.multiGrid?.querySelector(`.multi-card[data-key="${CSS.escape(key)}"]`);
    if (card) refreshMediaElement(card.querySelector('.multi-card-media'));
  }

  function fullscreenElement(el) {
    if (!el) return;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (req) req.call(el);
  }

  function closeFullscreen() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if (exit && (document.fullscreenElement || document.webkitFullscreenElement)) exit.call(document);
  }

  window.SweMaps = {
    addToMultiById(id, kind) {
      let cam = null;
      if (kind === 'traffic') {
        const c = state.traffic.find(x => String(x.Id) === String(id));
        if (c) cam = { id: c.Id, kind:'traffic', kindLabel:'Trafikkamera', name: c.Name || c.Id, url: c.PhotoUrl || '', location: c.Location || '', lat: null, lon: null };
      } else if (kind === 'safety') {
        const c = state.safety.find(x => String(x.Id) === String(id));
        if (c) cam = { id: c.Id, kind:'safety', kindLabel:'Trafiksäkerhetskamera', name: c.Name || c.Id, url: '', location: '', lat: null, lon: null };
      } else if (kind === 'webcam') {
        const c = state.webcams.find(x => String(x.id) === String(id));
        if (c) cam = { id: c.id, kind:'webcam', kindLabel:'Webbkamera', name: c.name, url: c.url || '', location: c.operator || '', lat: c.lat, lon: c.lon };
      }
      if (cam) addToMulti(cam);
    },
    refreshPopupImage(btn) {
      const popup = btn.closest('.leaflet-popup-content');
      if (popup) refreshMediaElement(popup);
    },
    popupFullscreen(btn) {
      const popup = btn.closest('.leaflet-popup-content');
      const media = popup?.querySelector('.cam-img, .cam-embed-wrap, .cam-embed');
      if (media) fullscreenElement(media.tagName === 'IFRAME' ? media.parentElement : media);
    }
  };

  // --- Traffic cameras (Trafikverket) ---
  function buildTrafikverketRequest(apiKey) {
    return {
      REQUEST: {
        LOGIN: { authenticationkey: apiKey },
        QUERY: [{
          OBJECTTYPE: 'Camera',
          SCHEMAVERSION: '1',
          INCLUDE: [
            'Id', 'Name', 'Description', 'Type', 'Active', 'Deleted',
            'Geometry.WGS84', 'PhotoUrl', 'PhotoTime', 'Direction',
            'HasFullSizePhoto', 'Location', 'Bearing', 'CameraGroup'
          ]
        }]
      }
    };
  }

  async function fetchTrafficCameras(apiKey) {
    const body = buildTrafikverketRequest(apiKey);
    const urls = getTrafikverketUrls();
    let lastErr = null;

    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const text = await res.text().catch(() => '');
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) { /* non-JSON */ }

        if (!res.ok) {
          const msg = data?.RESPONSE?.RESULT?.[0]?.ERROR?.MESSAGE || data?.error || text.slice(0, 160) || `${res.status} ${res.statusText}`;
          throw new Error(`HTTP ${res.status}: ${msg}`);
        }

        const result = data?.RESPONSE?.RESULT?.[0];
        if (result?.ERROR) {
          const err = result.ERROR;
          const msg = Array.isArray(err) ? err.map(e => e.MESSAGE || JSON.stringify(e)).join('; ') : (err.MESSAGE || JSON.stringify(err));
          throw new Error(msg);
        }

        const cameras = result?.Camera || [];
        return Array.isArray(cameras) ? cameras : [cameras];
      } catch (err) {
        lastErr = err;
        const msg = String(err && err.message ? err.message : err);
        // Om lokal proxy inte finns, prova direkt-URL.
        if (url === TRAFIKVERKET_PROXY_URL && /404|Failed to fetch|NetworkError/i.test(msg)) {
          continue;
        }
        // Vid CORS/nätfel på direkt-URL finns inget mer att prova.
        throw err;
      }
    }

    throw lastErr || new Error('Okänt fel vid hämtning av trafikkameror.');
  }

  function trafficPopup(cam) {
    const name = escapeHtml(cam.Name || cam.Id || 'Trafikkamera');
    const desc = escapeHtml(cam.Description || '');
    const dir = cam.Direction != null ? `Riktning: ${escapeHtml(cam.Direction)}°` : '';
    const loc = escapeHtml(cam.Location || '');
    const active = cam.Active ? 'Aktiv' : 'Inaktiv';
    const time = cam.PhotoTime ? new Date(cam.PhotoTime).toLocaleString('sv-SE') : '';
    const photo = cam.PhotoUrl ? String(cam.PhotoUrl) : '';
    const safePhoto = photo.startsWith('http://') || photo.startsWith('https://') ? photo : '';
    const metaParts = [active, loc, dir, time].filter(Boolean);
    const img = safePhoto
      ? `<img class="cam-img cam-img-large" src="${escapeHtml(safePhoto)}" alt="${name}" loading="lazy" onerror="this.outerHTML='<div class=\\'no-img\\'>Bild kunde inte laddas</div>'">`
      : `<div class="no-img">Ingen bild tillgänglig</div>`;
    const id = escapeHtml(String(cam.Id || ''));
    return `<div class="cam-popup cam-popup-large">
      ${img}
      <div class="cam-body">
        <div class="cam-kind traffic">Trafikkamera</div>
        <h3>${name}</h3>
        ${desc ? `<p>${desc}</p>` : ''}
        ${metaParts.length ? `<div class="meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.refreshPopupImage(this)">Uppdatera</button>
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">Helskärm</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','traffic')">Lägg till i multivisning</button>
        </div>
      </div>
    </div>`;
  }

  function renderTraffic() {
    trafficCluster.clearLayers();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of state.traffic) {
      if (cam.Deleted) continue;
      if (state.onlyActive && !cam.Active) continue;
      const pos = parseWGS84(cam.Geometry?.WGS84);
      if (!pos) continue;
      const hay = normalizeText([cam.Name, cam.Description, cam.Location, cam.Id].filter(Boolean).join(' '));
      if (q && !hay.includes(q)) continue;
      const marker = L.marker([pos.lat, pos.lon], { icon: trafficIcon, title: cam.Name || cam.Id || 'Trafikkamera' });
      marker.bindPopup(() => trafficPopup(cam), { maxWidth: 560, minWidth: 320 });
      trafficCluster.addLayer(marker);
      shown++;
    }
    els.countTraffic.textContent = String(shown);
    return shown;
  }

  async function loadStaticTraffic() {
    try {
      const res = await fetch(STATIC_TRAFFIC_URL, { cache: 'no-store' });
      if (!res.ok) return false;
      const data = await res.json();
      const cams = Array.isArray(data) ? data : (data.cameras || data.Camera || []);
      if (!Array.isArray(cams) || cams.length === 0) return false;
      state.traffic = cams;
      const shown = renderTraffic();
      log(`Laddade ${cams.length} inbyggda trafikkameror (${shown} visas med aktuellt filter).`, 'ok');
      if (shown > 0) fitToVisible();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadTraffic() {
    const key = els.apiKey.value.trim();
    if (!key) {
      if (state.traffic.length > 0) {
        log('Visar inbyggda trafikkameror. Lägg in API-nyckel för att hämta live-data.', 'info');
        return;
      }
      state.traffic = [];
      renderTraffic();
      log('Ingen Trafikverket-nyckel angiven. Lägg in en nyckel för att visa trafikkameror.', 'error');
      return;
    }
    log('Hämtar trafikkameror från Trafikverket...');
    try {
      const cams = await fetchTrafficCameras(key);
      state.traffic = cams;
      const shown = renderTraffic();
      log(`Hämtade ${cams.length} trafikkameror från Trafikverket (${shown} visas med aktuellt filter).`, 'ok');
      if (shown > 0) fitToVisible();
    } catch (err) {
      console.error(err);
      if (state.traffic.length === 0) renderTraffic();
      const msg = String(err && err.message ? err.message : err);
      if (/Failed to fetch|NetworkError|Load failed|CORS/i.test(msg)) {
        log('Kunde inte hämta Trafikverket-data direkt från webbläsaren (CORS/nätverk). Starta appen via start.bat/server.py eller kör från en lokal server.', 'error');
      } else {
        log(`Fel vid hämtning från Trafikverket: ${msg}`, 'error');
      }
    }
  }

  // --- Traffic safety cameras (Trafikverket) ---
  function safetyPopup(cam) {
    const name = escapeHtml(cam.Name || cam.Id || 'Trafiksäkerhetskamera');
    const bearing = cam.Bearing != null ? `Riktning: ${escapeHtml(cam.Bearing)}°` : '';
    const county = Array.isArray(cam.CountyNo) && cam.CountyNo.length ? `Län: ${cam.CountyNo.map(escapeHtml).join(', ')}` : '';
    const meta = [county, bearing].filter(Boolean).join(' · ');
    const id = escapeHtml(String(cam.Id || ''));
    return `<div class="cam-popup cam-popup-large">
      <div class="no-img">Ingen livebild tillgänglig (hastighetskamera)</div>
      <div class="cam-body">
        <div class="cam-kind traffic" style="color:#92400e">Trafiksäkerhetskamera</div>
        <h3>${name}</h3>
        ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">Helskärm</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','safety')">Lägg till i multivisning</button>
        </div>
      </div>
    </div>`;
  }

  function renderSafety() {
    safetyCluster.clearLayers();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of state.safety) {
      if (cam.Deleted) continue;
      const pos = parseWGS84(cam.Geometry?.WGS84);
      if (!pos) continue;
      const hay = normalizeText([cam.Name, cam.Id, ...(Array.isArray(cam.CountyNo) ? cam.CountyNo : [])].filter(Boolean).join(' '));
      if (q && !hay.includes(q)) continue;
      const marker = L.marker([pos.lat, pos.lon], { icon: safetyIcon, title: cam.Name || cam.Id || 'Trafiksäkerhetskamera' });
      marker.bindPopup(() => safetyPopup(cam), { maxWidth: 560, minWidth: 320 });
      safetyCluster.addLayer(marker);
      shown++;
    }
    els.countSafety.textContent = String(shown);
    return shown;
  }

  async function loadStaticSafety() {
    try {
      const res = await fetch(STATIC_SAFETY_URL, { cache: 'no-store' });
      if (!res.ok) return false;
      const data = await res.json();
      const cams = Array.isArray(data) ? data : (data.cameras || data.TrafficSafetyCamera || []);
      if (!Array.isArray(cams) || cams.length === 0) return false;
      state.safety = cams;
      const shown = renderSafety();
      log(`Laddade ${cams.length} trafiksäkerhetskameror (${shown} visas).`, 'ok');
      return true;
    } catch (_) {
      return false;
    }
  }

  // --- Webcams (OSM / Overpass) ---
  function buildOverpassQuery() {
    return `[out:json][timeout:120];
area["ISO3166-1"="SE"][admin_level=2]->.se;
(
  nwr["man_made"="webcam"](area.se);
  nwr["contact:webcam"](area.se);
  nwr["webcam"](area.se);
  nwr["url:webcam"](area.se);
);
out center tags;`;
  }

  function pickWebcamUrl(tags) {
    const keys = ['contact:webcam', 'webcam', 'url:webcam', 'camera:url', 'url', 'website', 'contact:website'];
    for (const k of keys) {
      const v = tags[k];
      if (typeof v === 'string' && /^https?:\/\//i.test(v)) return v;
    }
    for (const v of Object.values(tags)) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v) && /webcam|kamera|camera/i.test(v)) return v;
    }
    return '';
  }

  async function fetchWebcams() {
    const res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: buildOverpassQuery()
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    const data = await res.json();
    const elements = Array.isArray(data.elements) ? data.elements : [];
    const seen = new Set();
    const cams = [];
    for (const el of elements) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const tags = el.tags || {};
      const url = pickWebcamUrl(tags);
      const name = tags.name || tags['camera:name'] || tags.ref || tags.operator || 'Publik webbkamera';
      const key = `${lat.toFixed(5)},${lon.toFixed(5)}|${url}|${name}`.toLower();
      if (seen.has(key)) continue;
      seen.add(key);
      cams.push({
        id: `${el.type}/${el.id}`,
        lat, lon,
        name,
        url,
        description: tags.description || tags.note || '',
        operator: tags.operator || '',
        website: /^https?:\/\//i.test(tags.website || '') ? tags.website : '',
        tags
      });
    }
    return cams;
  }

  function isImageUrl(url) {
    return /\.(jpg|jpeg|png|gif|webp|bmp)(\?|#|$)/i.test(url || '');
  }

  function webcamPopup(cam) {
    const name = escapeHtml(cam.name);
    const desc = escapeHtml(cam.description);
    const op = escapeHtml(cam.operator);
    const rawUrl = cam.url || '';
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const safeWebsite = (cam.website && /^https?:\/\//i.test(cam.website) && cam.website !== rawUrl) ? cam.website : '';
    const meta = [op].filter(Boolean).join(' · ');
    const id = escapeHtml(String(cam.id || ''));

    let media = `<div class="no-img">Ingen förhandsvisning tillgänglig</div>`;
    if (safeUrl) {
      if (isImageUrl(safeUrl)) {
        media = `<img class="cam-img cam-img-large" src="${escapeHtml(safeUrl)}" alt="${name}" loading="lazy" onerror="this.outerHTML='<div class=\\'no-img\\'>Kunde inte ladda bild</div>'">`;
      } else {
        media = `<div class="cam-embed-wrap"><iframe class="cam-embed" src="${escapeHtml(safeUrl)}" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="${name}"></iframe></div>`;
      }
    }

    return `<div class="cam-popup cam-popup-large">
      ${media}
      <div class="cam-body">
        <div class="cam-kind webcam">Webbkamera</div>
        <h3>${name}</h3>
        ${desc ? `<p>${desc}</p>` : ''}
        ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.refreshPopupImage(this)">Uppdatera</button>
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">Helskärm</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','webcam')">Lägg till i multivisning</button>
        </div>
        ${safeWebsite ? `<div class="cam-actions"><a class="cam-link external" href="${escapeHtml(safeWebsite)}" target="_blank" rel="noopener">Webbplats</a></div>` : ''}
      </div>
    </div>`;
  }

  function renderWebcams() {
    webcamCluster.clearLayers();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of state.webcams) {
      const hay = normalizeText([cam.name, cam.description, cam.operator, cam.url, cam.id].filter(Boolean).join(' '));
      if (q && !hay.includes(q)) continue;
      const marker = L.marker([cam.lat, cam.lon], { icon: webcamIcon, title: cam.name });
      marker.bindPopup(() => webcamPopup(cam), { maxWidth: 560, minWidth: 320 });
      webcamCluster.addLayer(marker);
      shown++;
    }
    els.countWebcam.textContent = String(shown);
    return shown;
  }

  async function loadStaticWebcams() {
    const files = [STATIC_WEBCAM_URL, './data/worldcam-webcams.json', './data/webcamtaxi-webcams.json', './data/webcamcollections-webcams.json', './data/opencctv-se-webcams.json'];
    const all = [];
    for (const url of files) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const data = await res.json();
        const cams = Array.isArray(data) ? data : (data.cameras || []);
        if (Array.isArray(cams)) all.push(...cams);
      } catch (_) { /* ignore */ }
    }
    if (!all.length) return false;
    // dedupe
    const seen = new Set();
    const merged = [];
    for (const cam of all) {
      const lat = Number(cam.lat);
      const lon = Number(cam.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const key = `${lat.toFixed(5)},${lon.toFixed(5)}|${String(cam.url||'').toLowerCase()}|${String(cam.name||'').toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(cam);
    }
    state.webcams = merged;
    const shown = renderWebcams();
    log(`Laddade ${merged.length} inbyggda webbkameror (${shown} visas).`, 'ok');
    return true;
  }

  async function loadWebcams() {
    log('Hämtar publika webbkameror från OpenStreetMap (Overpass)...');
    try {
      const cams = await fetchWebcams();
      if (Array.isArray(cams) && cams.length > 0) {
        state.webcams = cams;
        const shown = renderWebcams();
        log(`Hämtade ${cams.length} webbkameror från OpenStreetMap live (${shown} visas).`, 'ok');
      } else if (state.webcams.length === 0) {
        renderWebcams();
        log('Inga webbkameror hämtades från Overpass.', 'error');
      }
    } catch (err) {
      console.error(err);
      if (state.webcams.length === 0) {
        renderWebcams();
        log(`Kunde inte hämta OSM-webbkameror: ${err.message || err}. Du kan försöka igen senare.`, 'error');
      } else {
        log(`Live-uppdatering av OSM-webbkameror misslyckades: ${err.message || err}. Visar inbyggda webbkameror.`, 'error');
      }
    }
  }

  // --- View helpers ---
  function fitToVisible() {
    const layers = [];
    if (els.toggleTraffic.checked) trafficCluster.eachLayer(l => layers.push(l));
    if (els.toggleSafety.checked) safetyCluster.eachLayer(l => layers.push(l));
    if (els.toggleWebcam.checked) webcamCluster.eachLayer(l => layers.push(l));
    if (!layers.length) return;
    const group = L.featureGroup(layers);
    const bounds = group.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.08), { maxZoom: 12 });
  }

  function updateLayerVisibility() {
    if (els.toggleTraffic.checked) map.addLayer(trafficCluster); else map.removeLayer(trafficCluster);
    if (els.toggleSafety.checked) map.addLayer(safetyCluster); else map.removeLayer(safetyCluster);
    if (els.toggleWebcam.checked) map.addLayer(webcamCluster); else map.removeLayer(webcamCluster);
  }

  // --- Events ---
  els.saveKey.addEventListener('click', async () => {
    const key = els.apiKey.value.trim();
    if (key) localStorage.setItem(STORAGE_KEY, key);
    else localStorage.removeItem(STORAGE_KEY);
    await loadTraffic();
  });

  els.clearKey.addEventListener('click', () => {
    els.apiKey.value = '';
    localStorage.removeItem(STORAGE_KEY);
    state.traffic = [];
    renderTraffic();
    log('Trafikverket-nyckel rensad.', 'info');
  });

  els.toggleTraffic.addEventListener('change', () => { updateLayerVisibility(); renderTraffic(); });
  els.toggleSafety.addEventListener('change', () => { updateLayerVisibility(); renderSafety(); });
  els.toggleWebcam.addEventListener('change', () => { updateLayerVisibility(); renderWebcams(); });
  els.onlyActive.addEventListener('change', () => { state.onlyActive = els.onlyActive.checked; renderTraffic(); });

  els.search.addEventListener('input', debounce((e) => {
    state.search = e.target.value || '';
    renderTraffic();
    renderSafety();
    renderWebcams();
  }, 200));

  // --- Multi-view events ---
  els.openMulti?.addEventListener('click', () => { els.multiView.classList.remove('hidden'); renderMulti(); });
  els.multiClose?.addEventListener('click', () => { els.multiView.classList.add('hidden'); closeFullscreen(); });
  els.clearMulti?.addEventListener('click', () => { state.multi = []; renderMulti(); log('Multivisningen rensades.', 'info'); });
  els.multiRefreshAll?.addEventListener('click', () => {
    els.multiGrid?.querySelectorAll('.multi-card-media').forEach(refreshMediaElement);
    log('Uppdaterade alla kameror i multivisning.', 'ok');
  });
  els.multiFullscreen?.addEventListener('click', () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) closeFullscreen();
    else fullscreenElement(els.multiView);
  });
  els.multiGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const key = btn.getAttribute('data-key');
    const action = btn.getAttribute('data-action');
    if (action === 'remove') removeFromMulti(key);
    if (action === 'refresh') refreshMultiByKey(key);
    if (action === 'fullscreen') {
      const card = btn.closest('.multi-card');
      fullscreenElement(card?.querySelector('.multi-card-media'));
    }
  });

  // --- Init ---
  async function init() {
    setOverlay(true, 'Laddar kameror...');
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) els.apiKey.value = saved;

    updateLayerVisibility();

    const tasks = [loadWebcams(), loadStaticWebcams(), loadStaticTraffic(), loadStaticSafety()];
    if (saved) tasks.push(loadTraffic());
    else {
      log('Ingen Trafikverket-nyckel sparad. Visar inbyggda kameror om de finns, annars lägg in en gratis nyckel för live-data.', 'info');
    }

    await Promise.allSettled(tasks);
    setOverlay(false);
    log('Klar. Använd lagren, sökfältet och kartan för att utforska kameror.', 'ok');
  }

  init();
})();
