/* SweMaps - Sveriges kameror på en karta
 * Trafikkameror: Trafikverket Open API (kräver gratis API-nyckel)
 * Webbkameror: OpenStreetMap via Overpass API
 */
(() => {
  'use strict';
  window.addEventListener('error', (e) => { try { const el=document.getElementById('status'); if(el){ const d=document.createElement('div'); d.className='status-entry error'; d.textContent='JS-fel: '+(e.message||e.error||'okänt'); el.prepend(d);} } catch(_){} });
  window.addEventListener('unhandledrejection', (e) => { try { const el=document.getElementById('status'); if(el){ const d=document.createElement('div'); d.className='status-entry error'; d.textContent='Promise-fel: '+(e.reason?.message||e.reason||'okänt'); el.prepend(d);} } catch(_){} });

  // Image fallback: on a failed hotlink, retry once through an image proxy
  // (user-configured prefix or wsrv.nl), then show the no-image placeholder.
  window.swemapsImgFallback = function (img) {
    try {
      if (!img || !img.src) return;
      if (img.dataset.proxyTried !== '1' && /^https?:/i.test(img.src)) {
        img.dataset.proxyTried = '1';
        const base = (localStorage.getItem(STORAGE_KEY_PROXY) || '').trim() || 'https://wsrv.nl/?url=';
        img.src = base.includes('{url}') ? base.replace('{url}', encodeURIComponent(img.src)) : base + encodeURIComponent(img.src);
        return;
      }
      const div = document.createElement('div');
      div.className = 'no-img';
      div.textContent = (window.SweMaps && window.SweMaps.t) ? window.SweMaps.t('popup.imgLoadFail', 'Kunde inte ladda bild') : 'Kunde inte ladda bild';
      img.replaceWith(div);
    } catch (_) {
      try { img.style.display = 'none'; } catch (__) {}
    }
  };

  const STORAGE_KEY = 'swemaps.trafikverket.key';
  const STORAGE_KEY_WINDY = 'swemaps.windy.key';
  const STORAGE_KEY_PROXY = 'swemaps.img.proxy';
  const TRAFIKVERKET_DIRECT_URL = 'https://api.trafikinfo.trafikverket.se/v2/data.json';
  const TRAFIKVERKET_PROXY_URL = '/api/trafikverket';
  const STATIC_TRAFFIC_URL = './data/trafikverket-cameras.json';
  const STATIC_SAFETY_URL = './data/trafikverket-safety-cameras.json';
  const STATIC_WEBCAM_URL = './data/osm-webcams.json';
  const OVERPASS_URLS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  const WINDY_WEBCAMS_URL = 'https://api.windy.com/webcams/api/v3/webcams';
const HUTS_URL = './data/osm-huts.json';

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
    windyKey: document.getElementById('windy-key'),
    imgProxy: document.getElementById('img-proxy'),
    saveWindyKey: document.getElementById('save-windy-key'),
    clearWindyKey: document.getElementById('clear-windy-key'),
    search: document.getElementById('search'),
    onlyActive: document.getElementById('only-active'),
    hideBroken: document.getElementById('hide-broken'),
    onlyImage: document.getElementById('only-image'),
    onlyFavs: document.getElementById('only-favs'),
    sourceFilter: document.getElementById('source-filter'),
    categoryFilter: document.getElementById('category-filter'),
    favList: document.getElementById('fav-list'),
    favAlerts: document.getElementById('fav-alerts'),
    clearBrokenFavs: document.getElementById('clear-broken-favs'),
    appVersion: document.getElementById('app-version'),
    shareLink: document.getElementById('share-link'),
    themeToggle: document.getElementById('theme-toggle'),
    statsToggle: document.getElementById('stats-toggle'),
    statsPanel: document.getElementById('stats-panel'),
    statsContent: document.getElementById('stats-content'),
    recentList: document.getElementById('recent-list'),
    clearFavs: document.getElementById('clear-favs'),
    clearRecents: document.getElementById('clear-recents'),
    offlineFavs: document.getElementById('offline-favs'),
    workerUrl: document.getElementById('worker-url'),
    ghLogin: document.getElementById('gh-login'),
    syncUpload: document.getElementById('sync-upload'),
    syncDownload: document.getElementById('sync-download'),
    syncStatus: document.getElementById('sync-status'),
    collectionShare: document.getElementById('collection-share'),
    collectionOpen: document.getElementById('collection-open'),
    lanList: document.getElementById('lan-list'),
    lanAll: document.getElementById('lan-all'),
    lanNone: document.getElementById('lan-none'),
    lanBanner: document.getElementById('lan-banner'),
    openMulti: document.getElementById('open-multi'),
    clearMulti: document.getElementById('clear-multi'),
    multiCount: document.getElementById('multi-count'),
    multiView: document.getElementById('multi-view'),
    multiGrid: document.getElementById('multi-grid'),
    multiSub: document.getElementById('multi-sub'),
    multiRefreshAll: document.getElementById('multi-refresh-all'),
    multiFullscreen: document.getElementById('multi-fullscreen'),
    multiClose: document.getElementById('multi-close'),
    globalSearch: document.getElementById('global-search'),
    searchMeta: document.getElementById('search-meta'),
    randomCam: document.getElementById('random-cam'),
    shortcutsBtn: document.getElementById('shortcuts-btn'),
    shortcutsModal: document.getElementById('shortcuts-modal'),
    langToggle: document.getElementById('lang-toggle'),
    nearMe: document.getElementById('near-me'),
    radiusFilter: document.getElementById('radius-filter'),
    whatsNewModal: document.getElementById('whatsnew-modal'),
    whatsNewClose: document.getElementById('whatsnew-close'),
    shortcutsClose: document.getElementById('shortcuts-close'),
    resetFilters: document.getElementById('reset-filters'),
    hudTraffic: document.getElementById('hud-traffic'),
    hudSafety: document.getElementById('hud-safety'),
    hudWebcam: document.getElementById('hud-webcam'),
    hudTotal: document.getElementById('hud-total'),
    toast: document.getElementById('toast'),
    imgViewer: document.getElementById('img-viewer'),
    exportFavs: document.getElementById('export-favs'),
    importFavs: document.getElementById('import-favs'),
    importFavsBtn: document.getElementById('import-favs-btn'),
    onboardingModal: document.getElementById('onboarding-modal'),
    onboardingClose: document.getElementById('onboarding-close'),
    explorer: document.getElementById('explorer'),
    explorerToggle: document.getElementById('explorer-toggle'),
    explorerClose: document.getElementById('explorer-close'),
    explorerList: document.getElementById('explorer-list'),
    explorerMeta: document.getElementById('explorer-meta'),
    explorerSort: document.getElementById('explorer-sort'),
    basemapSelect: document.getElementById('basemap-select'),
    livePulse: document.getElementById('live-pulse'),
    livePulseInterval: document.getElementById('live-pulse-interval'),
    livePulseStatus: document.getElementById('live-pulse-status'),
    notifyPerm: document.getElementById('notify-perm'),
    refreshVisible: document.getElementById('refresh-visible'),
    watchFavs: document.getElementById('watch-favs'),
    toggleHuts: document.getElementById('toggle-huts'),
    countHuts: document.getElementById('count-huts'),
    hutsStatus: document.getElementById('huts-status'),
    hudHuts: document.getElementById('hud-huts'),
    hudHutsPill: document.getElementById('hud-huts-pill'),
    heatmapToggle: document.getElementById('heatmap-toggle'),
    measureToggle: document.getElementById('measure-toggle'),
    embedBtn: document.getElementById('embed-btn'),
  };

  const state = {
    traffic: [],
    safety: [],
    webcams: [],
    windyWebcams: [],
    search: '',
    onlyActive: true,
    hideBroken: localStorage.getItem('swemaps.hideBroken') !== '0',
    onlyImage: false,
    onlyFavs: false,
    sourceFilter: '',
    categoryFilter: '',
    health: {},
    healthHistory: {},
    dark: false,
    favorites: [],
    recents: [],
    multi: [],
    selectedLans: new Set(['skane']),
    loadedLanChunks: new Set(),
    mapStyle: localStorage.getItem('swemaps.mapStyle') || 'auto',
    livePulse: false,
    livePulseMs: Number(localStorage.getItem('swemaps.livePulseMs') || 30000),
    livePulseTimer: null,
    livePulseLast: 0,
    lang: localStorage.getItem('swemaps.lang') || 'sv',
    userPos: null,
    radiusKm: Number(localStorage.getItem('swemaps.radiusKm') || 0),
    watchFavs: localStorage.getItem('swemaps.watchFavs') === '1',
    huts: [],
    hutsOn: localStorage.getItem('swemaps.huts') !== '0',
    hutsLoaded: false,
    hutsLoading: false,
  };


  // --- i18n (SV/EN) ---
  const I18N = {
    en: {
      'brand.tag':'Sweden\'s cameras on the map','toolbar.share':'Share','toolbar.theme.dark':'Dark mode','toolbar.theme.light':'Light mode',
      'toolbar.stats':'Stats','toolbar.random':'Random','toolbar.shortcuts':'?','toolbar.lang':'SV',
      'search.label':'Search camera/place','search.placeholder':'Search name, road, place...',
      'lan.title':'Counties','lan.desc':'<strong>Skåne is shown first</strong> for faster startup. Click one or more counties, or choose "All counties".',
      'lan.all':'Show all counties','lan.none':'Only Skåne',
      'cams.title':'Free cameras (image/live)','cams.traffic':'Traffic cameras (Trafikverket, built-in)','cams.webcam':'Public webcams (OSM/WorldCam)',
      'safety.title':'No live image (optional)','safety.desc':'Speed camera locations - no live images in source.','safety.toggle':'Traffic safety cameras',
      'api.title':'Requires API key (optional)','api.desc':'Free cameras work without keys. Add keys only for extra live data.',
      'api.tv':'Trafikverket API key','api.saveFetch':'Save & fetch','api.clear':'Clear',
      'api.windy':'Windy Webcams API key','api.getKey':'Get key:','filter.title':'Filters','filter.search':'Search name/place',
      'filter.active':'Show only active traffic cameras','filter.proxy':'Image proxy prefix (optional)','filter.broken':'Hide cameras that do not respond (health check)',
      'filter.image':'Only cameras with image URL','filter.favs':'Only favorites','filter.source':'Source','filter.allSources':'All sources',
      'filter.category':'Category','filter.allCats':'All categories','filter.reset':'Reset filters','multi.clear':'Clear',
      'fav.title':'Favorites','fav.export':'Export','fav.import':'Import','fav.clear':'Clear','fav.none':'No favorites yet. Open a camera and click "☆ Favorite".',
      'recent.title':'Recently viewed','recent.clear':'Clear','recent.none':'No viewed cameras yet.',
      'live.title':'Live Pulse','live.desc':'Auto-refresh visible camera images and monitor in real time.','live.toggle':'Live Pulse (auto-refresh)',
      'live.interval':'Interval','live.notify':'Enable notifications','live.refresh':'Refresh view','live.off':'Off','live.watchFavs':'Watch favorites (notify on issues)','popup.fav':'☆ Favorite','popup.multi':'Add to multi view','popup.copyLink':'Copy link','popup.report':'Report issue','popup.copyCoord':'Copy coordinate','popup.gmaps':'Google Maps','popup.website':'Website','popup.refresh':'Refresh image','popup.open':'Open','popup.safetyNoImg':'Speed camera location - no live image in source.','popup.broken':'Not responding (health check)','popup.responds':'Responding','msg.copiedCoords':'Coordinates copied.','msg.copiedLink':'Camera link copied.','msg.copyFail':'Could not copy link.','msg.refreshed':'Refreshed camera images.','fav.clearBroken':'Clear broken','msg.noBrokenFavs':'No broken favorites.','msg.removedBrokenFavs':'Removed {n} broken favorite(s).','popup.fullscreen':'Fullscreen','popup.active':'Active','popup.inactive':'Inactive','popup.direction':'Direction','popup.noImage':'No image available','popup.updated':'Update',
      'multi.title':'Multi view','multi.desc':'Add cameras from the map to watch several at once.','multi.open':'Open multi view','multi.none':'0 cameras selected',
      'status.title':'Status','near.title':'Near me','near.btn':'Near me','near.radius':'Radius','near.off':'Off','near.km':'km','near.unsupported':'Geolocation is not supported.','near.locating':'Getting your position...','near.ok':'Showing cameras near you.','near.fail':'Could not get position.','near.noRadius':'No radius','near.youAreHere':'You are here','huts.title':'Outdoors (OSM)','huts.desc':'Cabins & wind shelters across Sweden. Loads only when you enable the layer.','huts.toggle':'Cabins & wind shelters','huts.loading':'Loading...','huts.loadFail':'Could not load','hud.traffic':'traffic','hud.safety':'safety','hud.webcam':'web','hud.huts':'cabins','hud.inView':'in view','category.road':'Road/traffic','category.harbor':'Harbor/marina','category.ski':'Ski/mountain','category.city':'City/square','category.nature':'Nature/weather','category.other':'Other','common.close':'Close','common.unknown':'Unknown','common.camera':'Camera','fav.desc':'Save cameras you want to find quickly.','api.tvPlaceholder':'Paste your key','api.windyPlaceholder':'Paste your Windy key','filter.searchPlaceholder':'e.g. Stockholm, E4, Gothenburg','filter.proxyPlaceholder':'e.g. https://wsrv.nl/?url=','map.menu':'☰ Menu','map.explore':'🧭 Explore','explorer.title':'Explore in view','explorer.empty':'No cameras in current view.','explorer.sortDistance':'Nearest centre','explorer.sortName':'Name','explorer.sortStable':'Most stable','shortcuts.title':'Keyboard shortcuts','shortcuts.focusSearch':'Focus search','shortcuts.theme':'Toggle dark/light mode','shortcuts.share':'Copy shareable link','shortcuts.random':'Random camera in view','shortcuts.filter':'Show/hide filter panel (mobile: menu)','shortcuts.help':'Show this help','shortcuts.closeDialogs':'Close dialogs/multi view','onboarding.start':'Get started','onboarding.desc':'Fast map of Swedish traffic and webcams.','stats.total':'Total','stats.selectedCounties':'Selected counties','stats.allCounties':'All','health.ok':'OK','health.down':'Down','health.unstable':'Unstable','live.onStatus':'On · every {s}s','overlay.loadingCameras':'Loading cameras...','multi.count':'{n} cameras','multi.remove':'Remove','popup.noPreview':'No preview available','popup.imgLoadFail':'Could not load image','viewer.enhance':'Enhance image','viewer.normalImage':'Normal image','fav.alertProblems':'{n} watched favorite(s) have problems.','status.version':'Version {version}','search.metaCount':'{n} cameras in view',"whatsnew.title":"What's new",'stats.traffic':'Traffic','stats.safety':'Safety','stats.web':'Web','stats.favorites':'Favorites','onboarding.shortcutSearch':'Search cameras and places','onboarding.shortcutRandom':'Random camera in view','onboarding.shortcutTheme':'Toggle dark/light mode','onboarding.shortcutShare':'Share current view','onboarding.tipSkane':'Tip: Skåne loads first for a fast start. Choose counties or “Show all counties” for more.','onboarding.title':'Welcome to SweMaps','map.styleLabel':'Map style','lan.bannerOnlySkane':'Showing only Skåne – click to show all counties','multi.refreshAll':'Refresh all','viewer.openSource':'Open source','viewer.reset':'Reset','footer.attribution':'Map data © OpenStreetMap contributors. Traffic cameras © Trafikverket. Webcams from OpenStreetMap tags.',
      'msg.randomNone':'No cameras in view to pick.','msg.randomOk':'Picked a random camera in view.','msg.filtersReset':'Filters reset.','msg.copyLinkPrompt':'Copy the link:','msg.copyCoordsPrompt':'Copy coordinates:','msg.newVersion':'New version available – reload the page.',
      'live.notifyUnsupported':'Notifications are not supported in this browser.','live.notifyGranted':'Notifications enabled.','live.notifyDenied':'Notification permission denied or dismissed.','live.lastAgo':' · last {ago}s ago',
      'fav.exported':'Favorites exported.','fav.imported':'Favorites imported.','fav.importFail':'Import failed.','fav.removeAria':'Remove favorite',
      'toolbar.theme.darkOn':'Dark mode on','toolbar.theme.lightOn':'Light mode on','toolbar.shareTitle':'Copy link (S)','toolbar.themeTitle':'Toggle theme (T)','toolbar.randomTitle':'Random camera (R)','toolbar.shortcutsTitle':'Keyboard shortcuts (?)','toolbar.langTitle':'Switch language (SV/EN)',
      'cams.kindSafety':'Traffic safety camera','cams.kindWebcam':'Webcam','cams.trafficShort':'Traffic camera',
      'popup.county':'County:','popup.checkedAt':'Checked:','popup.sources':'Sources:','popup.noUrl':'No URL','popup.stillImage':'Still image','popup.embed':'Embed/stream',
      'multi.empty':'No cameras selected yet. Click a camera on the map and choose "Add to multi view".','multi.countSelected':'{n} cameras selected',
      'huts.feeMaybe':'May require a fee','huts.feeFree':'Free of charge','huts.inDb':'{n} in database',
      'explorer.meta':'{n} cameras in view','explorer.metaMore':'(showing {shown})','explorer.kindTraffic':'Traffic camera','explorer.kindSafety':'Traffic safety','explorer.kindWebcam':'Webcam',
      'search.metaFor':'for "{q}"','search.metaBrokenHidden':'broken hidden','search.metaImageOnly':'image only','search.metaFavsOnly':'favorites',
      'viewer.imgLoadFail':'Could not load the image. Try refreshing or open the source.','viewer.meta':'Shown: {time} | Scroll to zoom, drag to pan',
      'overlay.loadingMap':'Loading map…','map.styleAuto':'Map: Auto','map.styleLight':'Map: Light','map.styleDark':'Map: Dark','map.styleSatellite':'Map: Satellite',
      'whatsnew.item1':'SV/EN language switcher','whatsnew.item2':'Near me + radius filter (saved in the link)','whatsnew.item3':'Live Pulse + watch favorites','whatsnew.item4':'Better health badges, performance and CI/E2E','aria.sidebar':'Sidebar','aria.showMenu':'Show menu','aria.explorer':'Explorer','aria.map':'Map with cameras','aria.explorerPanel':'Camera explorer','aria.sort':'Sorting','fav.offline':'Offline','fav.offlineSaved':'Saved {n} items for offline.','fav.offlineUnavailable':'Offline cache needs the app to run as an installed PWA.','map.heatUnavailable':'The heat map could not be loaded.','map.measureHint':'Click the map to measure distance.','map.embedPrompt':'Copy the embed code:','sync.login':'Sign in with GitHub','sync.upload':'Save to cloud','sync.download':'Load from cloud','sync.share':'Share collection','sync.open':'Open collection','sync.loggedOut':'Not signed in','sync.loggedIn':'Signed in as {user}','sync.done':'Signed in. Favorites can now sync.','sync.noWorker':'Enter the worker URL first.','sync.fail':'Cloud sync failed.','sync.needLogin':'Sign in first.','sync.uploaded':'Favorites saved to the cloud.','sync.downloaded':'Fetched {n} favorites.','sync.shareCode':'Share this code:','sync.openCode':'Enter collection code:'
    },
    de: {
      'toolbar.share':'Teilen','toolbar.theme.dark':'Dunkler Modus','toolbar.theme.light':'Heller Modus','toolbar.stats':'Statistik','toolbar.random':'Zufällig',
      'search.label':'Kamera/Ort suchen','search.placeholder':'Name, Straße, Ort suchen...',
      'filter.title':'Filter','filter.allSources':'Alle Quellen','filter.allCats':'Alle Kategorien','filter.reset':'Filter zurücksetzen','filter.broken':'Kameras ausblenden, die nicht antworten','filter.favs':'Nur Favoriten',
      'fav.title':'Favoriten','fav.none':'Noch keine Favoriten.','fav.export':'Exportieren','fav.import':'Importieren','fav.clear':'Leeren',
      'recent.title':'Zuletzt gesehen','recent.clear':'Leeren',
      'live.title':'Live-Puls','live.off':'Aus','live.toggle':'Live-Puls (Auto-Aktualisierung)',
      'near.btn':'In meiner Nähe','near.title':'In meiner Nähe','near.radius':'Radius',
      'multi.title':'Multiansicht','multi.remove':'Entfernen',
      'common.close':'Schließen','common.camera':'Kamera','common.unknown':'Unbekannt',
      'health.ok':'OK','health.down':'Ausgefallen','health.unstable':'Instabil',
      'hud.traffic':'Verkehr','hud.safety':'Sicherheit','hud.webcam':'Web','hud.huts':'Hütten','hud.inView':'in Ansicht',
      'map.menu':'☰ Menü','map.explore':'🧭 Erkunden','map.styleLabel':'Kartenstil',
      'explorer.title':'In der Ansicht erkunden','explorer.empty':'Keine Kameras in der aktuellen Ansicht.',
      'popup.fav':'☆ Favorit','popup.multi':'Zur Multiansicht','popup.copyLink':'Link kopieren','popup.website':'Webseite','popup.fullscreen':'Vollbild','popup.direction':'Richtung','popup.noImage':'Kein Bild verfügbar',
      'stats.total':'Gesamt','stats.selectedCounties':'Ausgewählte Provinzen',
      'lan.title':'Provinzen','lan.all':'Alle Provinzen anzeigen',
      'onboarding.start':'Loslegen','onboarding.title':'Willkommen bei SweMaps',
      'shortcuts.title':'Tastenkürzel','whatsnew.title':'Was ist neu',
      'category.road':'Straße/Verkehr','category.harbor':'Hafen','category.ski':'Skipiste','category.city':'Stadt','category.nature':'Natur','category.other':'Andere'
    },
    no: {
      'toolbar.share':'Del','toolbar.theme.dark':'Mørk modus','toolbar.theme.light':'Lys modus','toolbar.stats':'Statistikk','toolbar.random':'Tilfeldig',
      'search.label':'Søk kamera/sted','search.placeholder':'Søk navn, vei, sted...',
      'filter.title':'Filtre','filter.allSources':'Alle kilder','filter.allCats':'Alle kategorier','filter.reset':'Tilbakestill filtre','filter.broken':'Skjul kameraer som ikke svarer','filter.favs':'Bare favoritter',
      'fav.title':'Favoritter','fav.none':'Ingen favoritter ennå.','fav.export':'Eksporter','fav.import':'Importer','fav.clear':'Tøm',
      'recent.title':'Nylig vist','recent.clear':'Tøm',
      'live.title':'Live-puls','live.off':'Av','live.toggle':'Live-puls (auto-oppdatering)',
      'near.btn':'Nær meg','near.title':'Nær meg','near.radius':'Radius',
      'multi.title':'Multi-visning','multi.remove':'Fjern',
      'common.close':'Lukk','common.camera':'Kamera','common.unknown':'Ukjent',
      'health.ok':'OK','health.down':'Nede','health.unstable':'Ustabil',
      'hud.traffic':'trafikk','hud.safety':'sikkerhet','hud.webcam':'web','hud.huts':'hytter','hud.inView':'i visning',
      'map.menu':'☰ Meny','map.explore':'🧭 Utforsk','map.styleLabel':'Kartstil',
      'explorer.title':'Utforsk i visningen','explorer.empty':'Ingen kameraer i gjeldende visning.',
      'popup.fav':'☆ Favoritt','popup.multi':'Legg til i multi-visning','popup.copyLink':'Kopier lenke','popup.website':'Nettsted','popup.fullscreen':'Fullskjerm','popup.direction':'Retning','popup.noImage':'Ingen bilde tilgjengelig',
      'stats.total':'Totalt','stats.selectedCounties':'Valgte fylker',
      'lan.title':'Fylker','lan.all':'Vis alle fylker',
      'onboarding.start':'Kom i gang','onboarding.title':'Velkommen til SweMaps',
      'shortcuts.title':'Hurtigtaster','whatsnew.title':'Hva er nytt',
      'category.road':'Vei/trafikk','category.harbor':'Havn','category.ski':'Ski/fjell','category.city':'By','category.nature':'Natur','category.other':'Annet'
    },
    fi: {
      'toolbar.share':'Jaa','toolbar.theme.dark':'Tumma tila','toolbar.theme.light':'Vaalea tila','toolbar.stats':'Tilastot','toolbar.random':'Satunnainen',
      'search.label':'Hae kameraa/paikkaa','search.placeholder':'Hae nimeä, tietä, paikkaa...',
      'filter.title':'Suodattimet','filter.allSources':'Kaikki lähteet','filter.allCats':'Kaikki luokat','filter.reset':'Nollaa suodattimet','filter.broken':'Piilota kamerat, jotka eivät vastaa','filter.favs':'Vain suosikit',
      'fav.title':'Suosikit','fav.none':'Ei suosikkeja vielä.','fav.export':'Vie','fav.import':'Tuo','fav.clear':'Tyhjennä',
      'recent.title':'Äskettäin katsotut','recent.clear':'Tyhjennä',
      'live.title':'Live-pulssi','live.off':'Pois','live.toggle':'Live-pulssi (automaattinen päivitys)',
      'near.btn':'Lähelläni','near.title':'Lähelläni','near.radius':'Säde',
      'multi.title':'Moninäkymä','multi.remove':'Poista',
      'common.close':'Sulje','common.camera':'Kamera','common.unknown':'Tuntematon',
      'health.ok':'OK','health.down':'Alhaalla','health.unstable':'Epävakaa',
      'hud.traffic':'liikenne','hud.safety':'turvallisuus','hud.webcam':'verkko','hud.huts':'majat','hud.inView':'näkymässä',
      'map.menu':'☰ Valikko','map.explore':'🧭 Tutki','map.styleLabel':'Karttatyyli',
      'explorer.title':'Tutki näkymässä','explorer.empty':'Ei kameroita nykyisessä näkymässä.',
      'popup.fav':'☆ Suosikki','popup.multi':'Lisää moninäkymään','popup.copyLink':'Kopioi linkki','popup.website':'Verkkosivusto','popup.fullscreen':'Koko näyttö','popup.direction':'Suunta','popup.noImage':'Kuvaa ei saatavilla',
      'stats.total':'Yhteensä','stats.selectedCounties':'Valitut maakunnat',
      'lan.title':'Maakunnat','lan.all':'Näytä kaikki maakunnat',
      'onboarding.start':'Aloita','onboarding.title':'Tervetuloa SweMapsiin',
      'shortcuts.title':'Pikanäppäimet','whatsnew.title':'Mitä uutta',
      'category.road':'Tie/liikenne','category.harbor':'Satama','category.ski':'Laskettelu/tunturi','category.city':'Kaupunki','category.nature':'Luonto','category.other':'Muu'
    }
  };
  function t(key, fallback='', vars) {
    const lang = state.lang || 'sv';
    let out = lang === 'sv' ? fallback : ((I18N[lang] && I18N[lang][key]) || (I18N.en && I18N.en[key]) || fallback);
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  }
  function applyLang() {
    const lang = state.lang || 'sv';
    document.documentElement.lang = lang;
    const dict = I18N[lang] || {};
    document.querySelectorAll('[data-i18n]').forEach(el => {
      // Capture original (Swedish) markup once so toggling back restores it,
      // even for elements without an explicit data-i18n-sv attribute.
      if (el.dataset.i18nOrig == null) el.dataset.i18nOrig = el.innerHTML;
      const k = el.getAttribute('data-i18n');
      const v = lang === 'sv' ? (el.getAttribute('data-i18n-sv') ?? el.dataset.i18nOrig) : (dict[k] ?? (I18N.en && I18N.en[k]));
      if (v != null) el.innerHTML = v;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      if (el.dataset.i18nPhOrig == null) el.dataset.i18nPhOrig = el.getAttribute('placeholder') || '';
      const k = el.getAttribute('data-i18n-placeholder');
      const v = lang === 'sv' ? (el.getAttribute('data-i18n-sv-placeholder') ?? el.dataset.i18nPhOrig) : (dict[k] ?? (I18N.en && I18N.en[k]));
      if (v != null) el.setAttribute('placeholder', v);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      if (el.dataset.i18nTitleOrig == null) el.dataset.i18nTitleOrig = el.getAttribute('title') || '';
      const k = el.getAttribute('data-i18n-title');
      const v = lang === 'sv' ? (el.getAttribute('data-i18n-sv-title') ?? el.dataset.i18nTitleOrig) : (dict[k] ?? (I18N.en && I18N.en[k]));
      if (v != null) el.setAttribute('title', v);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
      if (el.dataset.i18nAriaOrig == null) el.dataset.i18nAriaOrig = el.getAttribute('aria-label') || '';
      const k = el.getAttribute('data-i18n-aria-label');
      const v = lang === 'sv' ? el.dataset.i18nAriaOrig : (dict[k] ?? (I18N.en && I18N.en[k]));
      if (v != null) el.setAttribute('aria-label', v);
    });
    if (els.langToggle) els.langToggle.textContent = ({ sv:'EN', en:'DE', de:'NO', no:'FI', fi:'SV' })[lang] || 'EN';
    if (els.themeToggle) els.themeToggle.textContent = state.dark ? t('toolbar.theme.light','Ljust läge') : t('toolbar.theme.dark','Mörkt läge');
    // Dynamic counters/labels are set from JS (they carry {n} or state);
    // refresh them so a language switch does not leave stale text behind.
    updateMultiMeta();
    updateFsEnhance();
  }
  // --- Utilities ---
  // English renderings of status-log messages (the log() call sites stay
  // Swedish; matching is by regex so interpolated values are preserved).
  const LOG_EN = [
    [/^"(.+)" finns redan i multivisning\.$/, '"$1" is already in multi view.'],
    [/^Lade till "(.+)" i multivisning\.$/, 'Added "$1" to multi view.'],
    [/^Genvägar: \/ sök, T mörkt läge, S dela länk, Esc stäng$/, 'Shortcuts: / search, T dark mode, S share link, Esc close'],
    [/^Laddade (\d+) trafikkameror \((\d+) visas med aktuellt filter\)\.$/, 'Loaded $1 traffic cameras ($2 shown with current filter).'],
    [/^Laddade (\d+) trafiksäkerhetskameror \((\d+) visas\)\.$/, 'Loaded $1 traffic safety cameras ($2 shown).'],
    [/^Laddade (\d+) stugor\/vindskydd \(OSM\)\.$/, 'Loaded $1 cabins/shelters (OSM).'],
    [/^Kunde inte ladda stugor\/vindskydd: (.+)$/, 'Could not load cabins/shelters: $1'],
    [/^Laddade (\d+) inbyggda webbkameror \((\d+) visas\)\.$/, 'Loaded $1 built-in webcams ($2 shown).'],
    [/^Hämtar publika webbkameror från OpenStreetMap \(Overpass\)\.\.\.$/, 'Fetching public webcams from OpenStreetMap (Overpass)...'],
    [/^Hämtade (\d+) webbkameror från OpenStreetMap live \((\d+) totalt, (\d+) visas\)\.$/, 'Fetched $1 webcams from OpenStreetMap live ($2 total, $3 shown).'],
    [/^Inga webbkameror hämtades från Overpass\.$/, 'No webcams fetched from Overpass.'],
    [/^Kunde inte hämta OSM-webbkameror: (.+?)\. Du kan försöka igen senare\.$/, 'Could not fetch OSM webcams: $1. Try again later.'],
    [/^Live-uppdatering av OSM-webbkameror misslyckades: (.+?)\. Visar inbyggda webbkameror\.$/, 'Live OSM webcam update failed: $1. Showing built-in webcams.'],
    [/^Hämtar webbkameror från Windy\.\.\.$/, 'Fetching webcams from Windy...'],
    [/^Hämtade (\d+) webbkameror från Windy \((\d+) visas med aktuellt filter\)\.$/, 'Fetched $1 webcams from Windy ($2 shown with current filter).'],
    [/^Kunde inte hämta Windy-webbkameror: (.+)$/, 'Could not fetch Windy webcams: $1'],
    [/^Laddade hälsodata för (\d+) kameror \((\d+) svarar\)\.$/, 'Loaded health data for $1 cameras ($2 responding).'],
    [/^Inga kameror i vy att slumpa\.$/, 'No cameras in view to shuffle.'],
    [/^Kunde inte fokusera karta: (.+)$/, 'Could not focus map: $1'],
    [/^Trafikverket-nyckel rensad\.$/, 'Trafikverket key cleared.'],
    [/^Windy-nyckel rensad\.$/, 'Windy key cleared.'],
    [/^Kunde inte importera favoriter: (.+)$/, 'Could not import favorites: $1'],
    [/^Länk kopierad till urklipp\.$/, 'Link copied to clipboard.'],
    [/^Multivisningen rensades\.$/, 'Multi view cleared.'],
    [/^Uppdaterade alla kameror i multivisning\.$/, 'Refreshed all cameras in multi view.'],
    [/^Geolokalisering stöds inte i din webbläsare\.$/, 'Geolocation is not supported in your browser.'],
    [/^Hämtar din position\.\.\.$/, 'Getting your position...'],
    [/^Visar kameror nära din position\.$/, 'Showing cameras near your position.'],
    [/^Kunde inte hämta position: (.+)$/, 'Could not get position: $1'],
    [/^Ingen Trafikverket-nyckel sparad\..*$/, 'No Trafikverket key saved. Showing built-in cameras if available, otherwise add a free key for live data.'],
    [/^Fokuserar kamera: (.+)$/, 'Focusing camera: $1'],
    [/^Kameralänk hittades men saknar position: (.+)$/, 'Camera link found but has no position: $1'],
    [/^Kameralänk hittades inte: (.+)$/, 'Camera link not found: $1'],
    [/^Klar\. Skåne visas först.*$/, 'Ready. Skåne is shown first - click a county to load more cameras.'],
  ];
  function translateLog(message) {
    if ((state.lang || 'sv') !== 'en') return message;
    for (const [re, en] of LOG_EN) { if (re.test(String(message))) return String(message).replace(re, en); }
    return message;
  }
  function log(message, type = 'info') {
    message = translateLog(message);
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

  let toastTimer = null;
  function showToast(msg, ms = 2200) {
    const t = els.toast;
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.remove('show'); }, ms);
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

  const _wgsMemo = new Map();
  function parseWGS84(wgs84) {
    if (!wgs84 || typeof wgs84 !== 'string') return null;
    if (_wgsMemo.has(wgs84)) return _wgsMemo.get(wgs84);
    const m = wgs84.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (!m) { _wgsMemo.set(wgs84, null); return null; }
    const lon = Number(m[1]);
    const lat = Number(m[2]);
    const out = (Number.isFinite(lat) && Number.isFinite(lon)) ? { lat, lon } : null;
    if (_wgsMemo.size > 5000) _wgsMemo.clear();
    _wgsMemo.set(wgs84, out);
    return out;
  }

  function normalizeText(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  // --- Counties (län) ---
  const LANS = [
    { id:'skane', name:'Skåne', poly:[[56.55,12.45],[56.50,14.60],[55.95,14.55],[55.33,13.35],[55.38,12.65],[55.70,12.45]] },
    { id:'blekinge', name:'Blekinge', poly:[[56.50,14.40],[56.45,15.85],[56.05,16.00],[56.00,14.75],[56.15,14.45]] },
    { id:'kronoberg', name:'Kronoberg', poly:[[57.25,13.30],[57.20,15.40],[56.45,15.85],[56.50,14.40],[56.70,13.70]] },
    { id:'kalmar', name:'Kalmar', poly:[[58.15,15.35],[57.95,17.20],[56.60,16.75],[56.45,15.85],[57.20,15.40],[57.35,15.35]] },
    { id:'gotland', name:'Gotland', poly:[[58.00,18.00],[57.85,19.40],[56.90,19.30],[56.90,18.10],[57.50,18.00]] },
    { id:'halland', name:'Halland', poly:[[57.60,11.85],[57.55,13.35],[56.70,13.70],[56.50,12.45],[56.95,12.20]] },
    { id:'jonkoping', name:'Jönköping', poly:[[58.20,13.00],[58.15,15.35],[57.35,15.35],[57.20,13.30],[57.55,13.35],[57.70,13.00]] },
    { id:'vastra_gotaland', name:'Västra Götaland', poly:[[59.40,10.80],[59.35,14.70],[58.20,14.80],[58.15,15.35],[58.20,13.00],[57.70,13.00],[57.55,13.35],[57.60,11.85],[58.00,11.10],[58.90,11.10]] },
    { id:'ostergotland', name:'Östergötland', poly:[[59.05,14.70],[58.95,16.90],[58.15,17.20],[58.15,15.35],[58.20,14.80],[58.70,14.60]] },
    { id:'sodermanland', name:'Södermanland', poly:[[59.55,15.70],[59.45,17.70],[58.65,17.90],[58.95,16.90],[59.05,14.70],[59.35,14.70]] },
    { id:'stockholm', name:'Stockholm', poly:[[59.82,17.50],[60.10,18.50],[60.10,19.10],[59.20,19.00],[58.65,17.90],[59.45,17.70],[59.55,16.20]] },
    { id:'uppsala', name:'Uppsala', poly:[[60.60,17.30],[60.55,18.60],[60.10,19.10],[59.90,18.00],[59.70,17.60],[59.50,17.20],[59.75,16.90],[60.20,16.90],[60.50,17.10]] },
    { id:'vastmanland', name:'Västmanland', poly:[[60.30,15.40],[60.10,17.30],[59.85,17.30],[59.55,15.70],[59.70,15.40]] },
    { id:'orebro', name:'Örebro', poly:[[60.30,14.20],[60.30,15.40],[59.70,15.40],[59.55,15.70],[59.35,14.70],[59.20,14.30],[59.60,14.20]] },
    { id:'varmland', name:'Värmland', poly:[[61.10,11.60],[61.05,14.50],[60.30,14.20],[59.60,14.20],[59.20,14.30],[59.35,14.70],[59.40,10.80],[60.10,11.70]] },
    { id:'dalarna', name:'Dalarna', poly:[[62.30,12.10],[62.20,16.70],[60.70,16.70],[59.95,16.70],[60.10,17.30],[60.30,15.40],[60.30,14.20],[61.05,14.50],[61.10,11.60]] },
    { id:'gavleborg', name:'Gävleborg', poly:[[62.40,15.40],[62.20,17.70],[60.55,18.60],[60.70,16.70],[62.20,16.70],[62.20,15.40]] },
    { id:'vasternorrland', name:'Västernorrland', poly:[[64.00,14.80],[63.80,19.30],[62.20,19.10],[62.20,17.70],[62.40,15.40],[63.20,15.00]] },
    { id:'jamtland', name:'Jämtland', poly:[[65.15,11.90],[64.90,17.00],[64.00,14.80],[63.20,15.00],[62.40,15.40],[62.20,15.40],[62.30,12.10],[63.50,12.00]] },
    { id:'vasterbotten', name:'Västerbotten', poly:[[66.35,14.30],[66.10,21.60],[64.20,21.80],[63.80,19.30],[64.00,14.80],[64.90,17.00],[65.15,15.00]] },
    { id:'norrbotten', name:'Norrbotten', poly:[[69.10,17.80],[68.50,24.20],[65.70,24.20],[65.60,21.50],[66.10,21.60],[66.35,14.30],[67.90,16.00]] },
  ];

  function pointInPoly(lat, lon, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function countyForLatLon(lat, lon) {
    for (const lan of LANS) {
      if (pointInPoly(lat, lon, lan.poly)) return lan.id;
    }
    // fallback nearest bbox center
    let best = 'okant', bestD = Infinity;
    for (const lan of LANS) {
      const cLat = lan.poly.reduce((s,p)=>s+p[0],0)/lan.poly.length;
      const cLon = lan.poly.reduce((s,p)=>s+p[1],0)/lan.poly.length;
      const d = (lat-cLat)*(lat-cLat) + (lon-cLon)*(lon-cLon);
      if (d < bestD) { bestD = d; best = lan.id; }
    }
    return best;
  }

  function camLan(cam) {
    if (cam._lan) return cam._lan;
    const lat = cam.lat ?? parseWGS84(cam.Geometry?.WGS84)?.lat;
    const lon = cam.lon ?? parseWGS84(cam.Geometry?.WGS84)?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'okant';
    cam._lan = countyForLatLon(lat, lon);
    return cam._lan;
  }

  function camLatLon(cam) {
    if (Number.isFinite(cam.lat) && Number.isFinite(cam.lon)) return {lat: cam.lat, lon: cam.lon};
    return parseWGS84(cam.Geometry?.WGS84);
  }

  function lanSelected(cam) {
    if (state.selectedLans.size === 0) return false;
    if (state.selectedLans.has('__all__')) return true;
    return state.selectedLans.has(camLan(cam));
  }

  let _lanCountsKey = '';
  let _lanCounts = null;
  function updateLanCounts() {
    const key = `${state.traffic.length}|${state.safety.length}|${state.webcams.length}|${state.windyWebcams.length}`;
    if (key === _lanCountsKey && _lanCounts) return _lanCounts;
    const counts = {};
    for (const l of LANS) counts[l.id] = 0;
    counts.okant = 0;
    const countCam = (cam) => { const id = camLan(cam); counts[id] = (counts[id]||0)+1; };
    state.traffic.forEach(countCam);
    state.safety.forEach(countCam);
    state.webcams.forEach(countCam);
    state.windyWebcams.forEach(countCam);
    _lanCountsKey = key;
    _lanCounts = counts;
    return counts;
  }

  function renderLanButtons() {
    if (!els.lanList) return;
    const counts = updateLanCounts();
    els.lanList.innerHTML = LANS.map(l => {
      const active = state.selectedLans.has('__all__') || state.selectedLans.has(l.id);
      const c = counts[l.id] || 0;
      return `<button class="lan-btn ${active ? 'active' : ''}" data-lan="${l.id}">${escapeHtml(l.name)}<span class="lan-count">${c}</span></button>`;
    }).join('');
    if (els.lanBanner) {
      const onlySkane = state.selectedLans.size === 1 && state.selectedLans.has('skane');
      els.lanBanner.classList.toggle('hidden', !onlySkane);
    }
  }

  // --- Map ---
  const map = L.map('map', { preferCanvas: true, zoomControl: true, maxZoom: 19 }).setView([62.95, 16.5], 5);
  const lightTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsgivare'
  });
  const darkTiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20, subdomains: 'abcd', attribution: '&copy; OpenStreetMap &copy; CARTO'
  });
  const satelliteTiles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19, attribution: 'Tiles &copy; Esri'
  });
  let activeBaseLayer = null;
  function getDesiredBaseLayer() {
    const mode = state.mapStyle || 'auto';
    if (mode === 'light') return lightTiles;
    if (mode === 'dark') return darkTiles;
    if (mode === 'satellite') return satelliteTiles;
    return state.dark ? darkTiles : lightTiles;
  }
  function applyBaseLayer() {
    const next = getDesiredBaseLayer();
    if (activeBaseLayer === next) return;
    if (activeBaseLayer) map.removeLayer(activeBaseLayer);
    next.addTo(map);
    next.bringToBack();
    activeBaseLayer = next;
  }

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
  const hutCluster = makeCluster('hut-cluster');
  trafficCluster.addTo(map);
  safetyCluster.addTo(map);
  webcamCluster.addTo(map);

  function icon(color, stroke, glow) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="44" viewBox="0 0 32 44">
      <defs><filter id="g${stroke.replace('#','')}" x="-50%" y="-20%" width="200%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="${glow}" flood-opacity="0.55"/></filter></defs>
      <path filter="url(#g${stroke.replace('#','')})" fill="${color}" stroke="${stroke}" stroke-width="1.5" d="M16 2C8.8 2 3 7.8 3 15c0 9.8 11.5 24.8 12 25.4a1.3 1.3 0 0 0 2 0C17.5 39.8 29 24.8 29 15 29 7.8 23.2 2 16 2z"/>
      <circle cx="16" cy="14.5" r="5.8" fill="rgba(255,255,255,0.95)"/>
      <circle cx="16" cy="14.5" r="2.8" fill="${stroke}" opacity="0.9"/>
    </svg>`;
    return L.divIcon({ className: 'cam-marker', html: svg, iconSize: [32, 44], iconAnchor: [16, 42], popupAnchor: [0, -36] });
  }

  const trafficIcon = icon('#ff5a4f', '#c63a31', '#ff5a4f');
  const safetyIcon = icon('#ffb020', '#c07a00', '#ffb020');
  const webcamIcon = icon('#2fd0c4', '#17968d', '#2fd0c4');
  const hutIcon = L.divIcon({
    className: 'hut-marker',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24"><path fill="#a1887f" stroke="#4e342e" stroke-width="1.3" stroke-linejoin="round" d="M12 2.5 1.8 10.7h2.4v9.8h6.2v-6.1h3.2v6.1h6.2v-9.8h2.4z"/><path fill="#4e342e" d="M10.4 14.4h3.2v6.1h-3.2z"/></svg>`,
    iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -10]
  });
  function streetViewUrl(lat, lon) { return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`; }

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
    const name = escapeHtml(cam.name || t('common.camera','Kamera'));
    if (!safeUrl) return `<div class="no-img">${t('popup.noPreview','Ingen förhandsvisning tillgänglig')}</div>`;
    if (cam.kind === 'traffic' || isImageUrl(safeUrl)) {
      const cls = large ? 'cam-img cam-img-large' : 'cam-img';
      return `<img class="${cls}" src="${escapeHtml(safeUrl)}" alt="${name}" loading="lazy" decoding="async" onerror="swemapsImgFallback(this)">`;
    }
    return `<div class="cam-embed-wrap"><iframe class="cam-embed" src="${escapeHtml(safeUrl)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="${name}"></iframe></div>`;
  }

  function updateMultiMeta() {
    const n = state.multi.length;
    if (els.multiCount) els.multiCount.textContent = t('multi.countSelected','{n} kameror valda',{n});
    if (els.multiSub) els.multiSub.textContent = t('multi.count','{n} kameror',{n});
  }

  function renderMulti() {
    updateMultiMeta();
    if (!els.multiGrid) return;
    if (!state.multi.length) {
      els.multiGrid.innerHTML = `<div class="muted">${t('multi.empty','Inga kameror valda ännu. Klicka på en kamera i kartan och välj "Lägg till i multivisning".')}</div>`;
      return;
    }
    els.multiGrid.innerHTML = state.multi.map((cam) => {
      const key = escapeHtml(camKey(cam));
      const name = escapeHtml(cam.name || t('common.camera','Kamera'));
      const meta = escapeHtml([cam.kindLabel, cam.location].filter(Boolean).join(' · '));
      const mKind = (cam.kind === 'traffic' || isImageUrl(cam.url || '')) ? 'image' : 'iframe';
      return `<article class="multi-card" data-key="${key}">
        <div class="multi-card-media" data-src="${escapeHtml(cam.url || '')}" data-kind="${mKind}" data-title="${name}">${mediaHtml(cam, false)}</div>
        <div class="multi-card-body">
          <h3 class="multi-card-title">${name}</h3>
          <div class="multi-card-meta">${meta}</div>
          <div class="multi-card-actions">
            <button class="btn small" data-action="refresh" data-key="${key}">${t('popup.updated','Uppdatera')}</button>
            <button class="btn small" data-action="fullscreen" data-key="${key}">${t('popup.fullscreen','Helskärm')}</button>
            <button class="btn small danger" data-action="remove" data-key="${key}">${t('multi.remove','Ta bort')}</button>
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

  function applyImgProxy(url) {
    const p = (els.imgProxy?.value || localStorage.getItem(STORAGE_KEY_PROXY) || '').trim();
    if (!p || !/^https?:\/\//i.test(url || '')) return url;
    if (url.startsWith(p)) return url;
    return p + encodeURIComponent(url);
  }
  function withFreshSrc(url) {
    if (!/^https?:\/\//i.test(url || '')) return url;
    try {
      const u = new URL(url);
      u.searchParams.set('_cb', Date.now().toString());
      return applyImgProxy(u.toString());
    } catch (_) {
      return applyImgProxy(withCacheBust(url));
    }
  }

  function rebuildMedia(container) {
    const src = container?.getAttribute('data-src') || '';
    const kind = container?.getAttribute('data-kind') || 'image';
    const title = container?.getAttribute('data-title') || t('common.camera','Kamera');
    if (!src) return false;
    if (kind === 'iframe') {
      container.innerHTML = `<div class="cam-embed-wrap"><iframe class="cam-embed" src="${escapeHtml(withFreshSrc(src))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="${escapeHtml(title)}"></iframe></div>`;
      return true;
    }
    container.innerHTML = `<img class="cam-img cam-img-large" src="${escapeHtml(withFreshSrc(src))}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" onerror="swemapsImgFallback(this)">`;
    return true;
  }

  function refreshMediaElement(container) {
    if (!container) return;
    if (container.getAttribute('data-src')) {
      rebuildMedia(container);
      return;
    }
    const img = container.querySelector('img');
    if (img) {
      const base = img.getAttribute('data-src') || img.currentSrc || img.src;
      img.src = '';
      img.src = withFreshSrc(base);
      return;
    }
    const iframe = container.querySelector('iframe');
    if (iframe) {
      const base = iframe.getAttribute('data-src') || iframe.src;
      iframe.src = withFreshSrc(base);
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

  function updateFsEnhance() {
    const btn = document.getElementById('fs-enhance');
    if (!btn) return;
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    const img = fs?.matches?.('img') ? fs : fs?.querySelector?.('img');
    if (img && fs) {
      if (btn.parentElement !== fs) fs.appendChild(btn);
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
      if (btn.parentElement !== document.body) document.body.appendChild(btn);
    }
    btn.textContent = img?.classList.contains('enhanced') ? t('viewer.normalImage','Normal bild') : t('viewer.enhance','Förbättra bild');
  }

  // --- Image viewer ---
  const imgViewer = document.getElementById('img-viewer');
  const imgViewerImg = document.getElementById('img-viewer-img');
  const imgViewerTitle = document.getElementById('img-viewer-title');
  const imgViewerMeta = document.getElementById('img-viewer-meta');
  const imgViewerOpen = document.getElementById('img-viewer-open');
  const imgViewerStage = document.getElementById('img-viewer-stage');
  const iv = { scale: 1, x: 0, y: 0, drag:false, sx:0, sy:0, ox:0, oy:0 };
  function applyIv() { if (imgViewerImg) imgViewerImg.style.transform = `translate(${iv.x}px,${iv.y}px) scale(${iv.scale})`; }
  function openImageViewer(src, title, openUrl) {
    if (!imgViewer || !imgViewerImg) return;
    iv.scale = 1; iv.x = 0; iv.y = 0; applyIv();
    imgViewerImg.onerror = () => { imgViewerMeta.textContent = t('viewer.imgLoadFail','Kunde inte ladda bilden. Försök uppdatera eller öppna källan.'); };
    imgViewerImg.src = src || '';
    imgViewerImg.alt = title || t('common.camera','Kamera');
    imgViewerTitle.textContent = title || t('common.camera','Kamera');
    imgViewerMeta.textContent = t('viewer.meta','Visad: {time} | Scrolla för zoom, dra för att panorera',{time:new Date().toLocaleString('sv-SE')});
    if (imgViewerOpen) { imgViewerOpen.href = openUrl || src || '#'; imgViewerOpen.style.display = (openUrl||src) ? '' : 'none'; }
    imgViewer.classList.remove('hidden');
    imgViewer.setAttribute('aria-hidden','false');
  }
  function closeImageViewer() { imgViewer?.classList.add('hidden'); imgViewer?.setAttribute('aria-hidden','true'); }
  document.getElementById('img-viewer-close')?.addEventListener('click', closeImageViewer);
  document.getElementById('img-viewer-reset')?.addEventListener('click', () => { iv.scale=1; iv.x=0; iv.y=0; applyIv(); });
  imgViewer?.addEventListener('click', (e) => { if (e.target === imgViewer) closeImageViewer(); });
  imgViewerStage?.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaY < 0 ? 1.1 : 0.9; iv.scale = Math.min(8, Math.max(1, iv.scale * d)); if (iv.scale===1){iv.x=0;iv.y=0;} applyIv(); }, {passive:false});
  imgViewerStage?.addEventListener('pointerdown', (e) => { if (iv.scale<=1) return; iv.drag=true; iv.sx=e.clientX; iv.sy=e.clientY; iv.ox=iv.x; iv.oy=iv.y; imgViewerStage.classList.add('dragging'); imgViewerStage.setPointerCapture(e.pointerId); });
  imgViewerStage?.addEventListener('pointermove', (e) => { if (!iv.drag) return; iv.x = iv.ox + (e.clientX-iv.sx); iv.y = iv.oy + (e.clientY-iv.sy); applyIv(); });
  imgViewerStage?.addEventListener('pointerup', () => { iv.drag=false; imgViewerStage.classList.remove('dragging'); });
  imgViewerStage?.addEventListener('pointercancel', () => { iv.drag=false; imgViewerStage.classList.remove('dragging'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !imgViewer?.classList.contains('hidden')) { closeImageViewer(); return; }
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); els.search?.focus(); }
    if (e.key.toLowerCase() === 't') { applyTheme(!state.dark); }
    if (e.key.toLowerCase() === 's') { els.shareLink?.click(); }
    if (e.key === '?') { log('Genvägar: / sök, T mörkt läge, S dela länk, Esc stäng', 'info'); }
  });

  document.addEventListener('fullscreenchange', updateFsEnhance);
  document.addEventListener('webkitfullscreenchange', updateFsEnhance);
  document.getElementById('fs-enhance')?.addEventListener('click', () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    const img = fs?.matches?.('img') ? fs : fs?.querySelector?.('img');
    if (!img) return;
    img.classList.toggle('enhanced');
    updateFsEnhance();
  });

  window.SweMaps = {
    // Exposed so the inline service-worker toast in index.html can translate.
    t,
    debugFocus(lat,lon,kind,id){ focusCamPos(lat,lon,kind,id); },
    addToMultiById(id, kind) {
      let cam = null;
      if (kind === 'traffic') {
        const c = state.traffic.find(x => String(x.Id) === String(id));
        if (c) cam = { id: c.Id, kind:'traffic', kindLabel:'Trafikkamera', name: c.Name || c.Id, url: c.PhotoUrl || '', location: c.Location || '', lat: null, lon: null };
      } else if (kind === 'safety') {
        const c = state.safety.find(x => String(x.Id) === String(id));
        if (c) cam = { id: c.Id, kind:'safety', kindLabel:'Trafiksäkerhetskamera', name: c.Name || c.Id, url: '', location: '', lat: null, lon: null };
      } else if (kind === 'webcam') {
        const c = state.webcams.find(x => String(x.id) === String(id)) || state.windyWebcams.find(x => String(x.id) === String(id));
        if (c) cam = { id: c.id, kind:'webcam', kindLabel:'Webbkamera', name: c.name, url: c.url || '', location: c.operator || '', lat: c.lat, lon: c.lon };
      }
      if (cam) addToMulti(cam);
    },
    refreshPopupImage(btn) {
      const popup = btn.closest('.leaflet-popup-content');
      if (!popup) return;
      const target = popup.querySelector('[data-src]') || popup;
      refreshMediaElement(target);
    },
    popupFullscreen(btn) {
      const popup = btn.closest('.leaflet-popup-content');
      const media = popup?.querySelector('.cam-media, .cam-img, .cam-embed-wrap, .cam-embed');
      if (!media) return;
      const img = media.matches('img') ? media : media.querySelector('img');
      if (img) { openImageViewer(img.currentSrc || img.src, media.getAttribute('data-title') || img.alt || t('common.camera','Kamera'), media.getAttribute('data-src') || img.src); return; }
      fullscreenElement(media.tagName === 'IFRAME' ? media.parentElement : media);
    },
    async copyCoords(lat, lon) {
      const txt = `${lat}, ${lon}`;
      try { await navigator.clipboard.writeText(txt); log(t('msg.copiedCoords','Koordinater kopierade.'), 'ok'); showToast(t('msg.copiedCoords','Koordinater kopierade.')); }
      catch (_) { prompt(t('msg.copyCoordsPrompt','Kopiera koordinater:'), txt); }
    },
    async copyCamLink(kind, id) {
      try {
        const u = new URL(location.href);
        u.searchParams.set('cam', `${kind}:${id}`);
        await navigator.clipboard.writeText(u.toString());
        log(t('msg.copiedLink','Kameralänk kopierad.'), 'ok'); showToast(t('msg.copiedLink','Kameralänk kopierad.'));
      } catch (_) { showToast(t('msg.copyFail','Kunde inte kopiera länk.')); }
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
    const dir = cam.Direction != null ? `${t('popup.direction','Riktning')}: ${escapeHtml(cam.Direction)}°` : '';
    const loc = escapeHtml(cam.Location || '');
    const active = cam.Active ? t('popup.active','Aktiv') : t('popup.inactive','Inaktiv');
    const time = cam.PhotoTime ? new Date(cam.PhotoTime).toLocaleString('sv-SE') : '';
    const photo = cam.PhotoUrl ? String(cam.PhotoUrl) : '';
    const safePhoto = photo.startsWith('http://') || photo.startsWith('https://') ? photo : '';
    const health = camHealthLabel(cam) + healthSparkline(cam);
    const metaParts = [active, loc, dir, time, health].filter(Boolean);
    const img = safePhoto
      ? `<img class="cam-img cam-img-large" src="${escapeHtml(safePhoto)}" alt="${name}" loading="lazy" decoding="async" onerror="swemapsImgFallback(this)">`
      : `<div class="no-img">${t('popup.noImage','Ingen bild tillgänglig')}</div>`;
    const mediaWrap = `<div class="cam-media" data-src="${escapeHtml(safePhoto)}" data-kind="image" data-title="${name}">${img}</div>`;
    const id = escapeHtml(String(cam.Id || ''));
    const pos = parseWGS84(cam.Geometry?.WGS84);
    const gmaps = pos ? `https://www.google.com/maps?q=${encodeURIComponent(pos.lat+','+pos.lon)}` : '';
    const coordsBtn = pos ? `<button class="cam-btn" onclick="SweMaps.copyCoords(${pos.lat},${pos.lon})">${t('popup.copyCoord','Kopiera koordinat')}</button><a class="cam-btn" href="${gmaps}" target="_blank" rel="noopener">${t('popup.gmaps','Google Maps')}</a><a class="cam-btn" href="${streetViewUrl(pos.lat,pos.lon)}" target="_blank" rel="noopener">Street View</a>` : '';
    return `<div class="cam-popup cam-popup-large">
      ${mediaWrap}
      <div class="cam-body">
        <div class="cam-kind traffic">${t('cams.trafficShort','Trafikkamera')}</div>
        <h3>${name}</h3>
        ${desc ? `<p>${desc}</p>` : ''}
        ${metaParts.length ? `<div class="meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.refreshPopupImage(this)">${t('popup.updated','Uppdatera')}</button>
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">${t('popup.fullscreen','Helskärm')}</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','traffic')">${t('popup.multi','Lägg till i multivisning')}</button>
          <button class="cam-btn" data-fav-toggle="traffic:${id}" data-fav-name="${name}">${t('popup.fav','☆ Favorit')}</button>
          ${coordsBtn}
          <button class="cam-btn" onclick="SweMaps.copyCamLink('traffic','${id}')">${t('popup.copyLink','Kopiera länk')}</button>
          <a class="cam-btn" href="${escapeHtml(reportCamUrl({id:cam.Id,name:cam.Name,kind:'traffic',url:safePhoto,lat:pos?.lat,lon:pos?.lon,website:''}))}" target="_blank" rel="noopener">${t('popup.report','Rapportera fel')}</a>
        </div>
      </div>
    </div>`;
  }

  function renderTraffic() {
    trafficCluster.clearLayers();
    viewBoundsBegin();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of state.traffic) {
      if (cam.Deleted) continue;
      if (state.onlyActive && !cam.Active) continue;
      const pos = parseWGS84(cam.Geometry?.WGS84);
      if (!pos) continue;
      if (!lanSelected(cam)) continue;
      if (!withinRadius(pos.lat, pos.lon)) continue;
      if (state.hideBroken && camIsBroken(cam)) continue;
      if (!inViewCached(pos.lat, pos.lon)) continue;
      if (state.onlyFavs && !isFav({kind:'traffic', id:cam.Id, name:cam.Name})) continue;
      const hay = camHay(cam);
      if (q && !hay.includes(q)) continue;
      const marker = L.marker([pos.lat, pos.lon], { icon: trafficIcon, title: cam.Name || cam.Id || 'Trafikkamera' });
      marker.bindPopup(() => trafficPopup(cam), { maxWidth: 560, minWidth: 320 });
      trafficCluster.addLayer(marker);
      shown++;
    }
    els.countTraffic.textContent = String(shown);
    return shown;
  }

  function safetyPopup(cam) {
    const name = escapeHtml(cam.Name || cam.Id || 'Trafiksäkerhetskamera');
    const bearing = cam.Bearing != null ? `${t('popup.direction','Riktning')}: ${escapeHtml(cam.Bearing)}°` : '';
    const county = Array.isArray(cam.CountyNo) && cam.CountyNo.length ? `${t('popup.county','Län:')} ${cam.CountyNo.map(escapeHtml).join(', ')}` : '';
    const meta = [county, bearing].filter(Boolean).join(' · ');
    const id = escapeHtml(String(cam.Id || ''));
    const pos = parseWGS84(cam.Geometry?.WGS84);
    const gmaps = pos ? `https://www.google.com/maps?q=${encodeURIComponent(pos.lat+','+pos.lon)}` : '';
    const coordsBtn = pos ? `<button class="cam-btn" onclick="SweMaps.copyCoords(${pos.lat},${pos.lon})">${t('popup.copyCoord','Kopiera koordinat')}</button><a class="cam-btn" href="${gmaps}" target="_blank" rel="noopener">${t('popup.gmaps','Google Maps')}</a><a class="cam-btn" href="${streetViewUrl(pos.lat,pos.lon)}" target="_blank" rel="noopener">Street View</a>` : '';
    return `<div class="cam-popup cam-popup-large">
      <div class="no-img">${t('popup.safetyNoImg','Ingen livebild tillgänglig (hastighetskamera)')}</div>
      <div class="cam-body">
        <div class="cam-kind traffic" style="color:#92400e">${t('cams.kindSafety','Trafiksäkerhetskamera')}</div>
        <h3>${name}</h3>
        ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">${t('popup.fullscreen','Helskärm')}</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','safety')">${t('popup.multi','Lägg till i multivisning')}</button>
          <button class="cam-btn" data-fav-toggle="safety:${id}" data-fav-name="${name}">${t('popup.fav','☆ Favorit')}</button>
          ${coordsBtn}
          <button class="cam-btn" onclick="SweMaps.copyCamLink('safety','${id}')">${t('popup.copyLink','Kopiera länk')}</button>
          <a class="cam-btn" href="${escapeHtml(reportCamUrl({id:cam.Id,name:cam.Name,kind:'safety',url:'',lat:pos?.lat,lon:pos?.lon,website:''}))}" target="_blank" rel="noopener">${t('popup.report','Rapportera fel')}</a>
        </div>
      </div>
    </div>`;
  }

  function renderSafety() {
    safetyCluster.clearLayers();
    viewBoundsBegin();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of state.safety) {
      if (cam.Deleted) continue;
      const pos = parseWGS84(cam.Geometry?.WGS84);
      if (!pos) continue;
      if (!lanSelected(cam)) continue;
      if (!withinRadius(pos.lat, pos.lon)) continue;
      if (state.hideBroken && camIsBroken(cam)) continue;
      if (!inViewCached(pos.lat, pos.lon)) continue;
      if (state.onlyFavs && !isFav({kind:'safety', id:cam.Id, name:cam.Name})) continue;
      const hay = camHay(cam, Array.isArray(cam.CountyNo) ? cam.CountyNo.join(' ') : '');
      if (q && !hay.includes(q)) continue;
      const marker = L.marker([pos.lat, pos.lon], { icon: safetyIcon, title: cam.Name || cam.Id || 'Trafiksäkerhetskamera' });
      marker.bindPopup(() => safetyPopup(cam), { maxWidth: 560, minWidth: 320 });
      safetyCluster.addLayer(marker);
      shown++;
    }
    els.countSafety.textContent = String(shown);
    return shown;
  }

  async function ensureLanData(lanIds) {
    const ids = (Array.isArray(lanIds) ? lanIds : [lanIds]);
    const want = (ids.includes('all') || ids.includes('__all__')) ? [...LANS.map(l=>l.id), 'other'] : [...ids];
    const toLoad = want.filter(id => !state.loadedLanChunks.has(id));
    if (!toLoad.length) return;
    const seenTraffic = new Set(state.traffic.map(c => String(c.Id || '')));
    const seenSafety = new Set(state.safety.map(c => String(c.Id || '')));
    const seenWebcam = new Set(state.webcams.map(c => String(c.url||'').toLowerCase()+'|'+Number(c.lat).toFixed(4)+','+Number(c.lon).toFixed(4)));
    await Promise.all(toLoad.map(async (id) => {
      try {
        const chunkId = id.replace(/_/g, '-');
        const res = await fetch(`./data/lan/${chunkId}.json`);
        if (!res.ok) return;
        const d = await res.json();
        if (Array.isArray(d.traffic)) {
          for (const c of d.traffic) { const k=String(c.Id||''); if (k && seenTraffic.has(k)) continue; if (k) seenTraffic.add(k); state.traffic.push(c); }
        }
        if (Array.isArray(d.safety)) {
          for (const c of d.safety) { const k=String(c.Id||''); if (k && seenSafety.has(k)) continue; if (k) seenSafety.add(k); state.safety.push(c); }
        }
        if (Array.isArray(d.webcams)) {
          for (const c of d.webcams) {
            const lat=Number(c.lat), lon=Number(c.lon);
            if (!Number.isFinite(lat)||!Number.isFinite(lon)) continue;
            const k = String(c.url||'').toLowerCase()+'|'+lat.toFixed(4)+','+lon.toFixed(4);
            if (seenWebcam.has(k)) continue; seenWebcam.add(k);
            state.webcams.push(normalizeWebcam(c));
          }
        }
        state.loadedLanChunks.add(id);
      } catch (_) {}
    }));
  }

  async function loadStaticTraffic() {
    try {
      const ids = state.selectedLans.has('all') ? ['all'] : [...state.selectedLans];
      await ensureLanData(ids);
      if (!state.traffic.length) {
        // fallback to full file
        const res = await fetch(STATIC_TRAFFIC_URL, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const cams = Array.isArray(data) ? data : (data.cameras || data.Camera || []);
          if (Array.isArray(cams)) state.traffic = cams;
        }
      }
      const shown = renderTraffic();
      renderLanButtons();
      log(`Laddade ${state.traffic.length} trafikkameror (${shown} visas med aktuellt filter).`, state.traffic.length ? 'ok' : 'error');
      if (shown > 0) fitToVisible();
      return state.traffic.length > 0;
    } catch (_) { return false; }
  }

  async function loadStaticSafety() {
    try {
      const ids = state.selectedLans.has('all') ? ['all'] : [...state.selectedLans];
      await ensureLanData(ids);
      if (!state.safety.length) {
        const res = await fetch(STATIC_SAFETY_URL, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const cams = Array.isArray(data) ? data : (data.cameras || data.TrafficSafetyCamera || []);
          if (Array.isArray(cams)) state.safety = cams;
        }
      }
      const shown = renderSafety();
      renderLanButtons();
      log(`Laddade ${state.safety.length} trafiksäkerhetskameror (${shown} visas).`, state.safety.length ? 'ok' : 'error');
      return state.safety.length > 0;
    } catch (_) { return false; }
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
    const body = buildOverpassQuery();
    let res = null, lastErr = null;
    for (const u of OVERPASS_URLS) {
      try {
        const r = await fetch(u, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body
        });
        if (r.ok) { res = r; break; }
        lastErr = new Error(`Overpass HTTP ${r.status}`);
      } catch (e) { lastErr = e; }
    }
    if (!res) throw lastErr || new Error('Overpass unavailable');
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
      const key = `${lat.toFixed(5)},${lon.toFixed(5)}|${String(url || '')}|${String(name || '')}`.toLowerCase();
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

  function normalizeWebcam(cam) {
    const c = { ...cam };
    c.type = c.type || 'webcam';
    c.kind = c.kind || 'webcam';
    c.source = c.source || camSources(c).join(', ');
    c.status = c.status || camStatusLabel(c);
    const h = state.health[camHealthId(c)];
    c.lastSeen = h?.checkedAt ? new Date(h.checkedAt * 1000).toISOString() : (c.lastSeen || null);
    c.refreshInterval = c.refreshInterval || (isImageUrl(String(c.url||'')) ? 60 : null);
    return c;
  }

  function reportCamUrl(cam) {
    const name = String(cam.name||cam.Name||'').slice(0,120);
    const id = String(cam.id||cam.Id||'');
    const url = String(cam.url||cam.PhotoUrl||'');
    const coords = (cam.lat!=null && cam.lon!=null) ? `${cam.lat},${cam.lon}` : '';
    const title = `[Kamera]: ${name || id || 'okänd'}`.slice(0,120);
    const params = new URLSearchParams({ template: 'camera-report.yml', title, camera_id: id, name, url, coords });
    return `https://github.com/thashamans-hub/swemaps/issues/new?${params.toString()}`;
  }

  function camStatusLabel(cam) {
    if (cam.kind === 'traffic') return cam.Active === false ? t('popup.inactive','Inaktiv') : t('cams.trafficShort','Trafikkamera');
    if (cam.kind === 'safety') return t('cams.kindSafety','Trafiksäkerhetskamera');
    const u = String(cam.url || '');
    if (!u) return t('popup.noUrl','Ingen URL');
    if (isImageUrl(u)) return t('popup.stillImage','Stillbild');
    return t('popup.embed','Embed/ström');
  }

  function webcamPopup(cam) {
    const name = escapeHtml(cam.name);
    const desc = escapeHtml(cam.description);
    const op = escapeHtml(cam.operator);
    const rawUrl = cam.url || '';
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const safeWebsite = (cam.website && /^https?:\/\//i.test(cam.website) && cam.website !== rawUrl) ? cam.website : '';
    const health = camHealthLabel(cam) + healthSparkline(cam);
    const h = state.health[camHealthId(cam)];
    const checked = h?.checkedAt ? new Date(h.checkedAt * 1000).toLocaleString('sv-SE') : '';
    const status = camStatusLabel(cam);
    const meta = [op, status, health, checked ? `${t('popup.checkedAt','Kontrollerad:')} ${checked}` : ''].filter(Boolean).join(' · ');
    const sources = Array.isArray(cam.sources) ? cam.sources.filter(s => s && s.label) : [];
    const sourcesHtml = sources.length ? `<div class="meta">${t('popup.sources','Källor:')} ${sources.map(s => escapeHtml(s.label)).filter((v,i,a)=>a.indexOf(v)===i).join(', ')}</div>` : '';
    const id = escapeHtml(String(cam.id || ''));
    const reportUrl = escapeHtml(reportCamUrl(cam));

    let media = `<div class="no-img">${t('popup.noPreview','Ingen förhandsvisning tillgänglig')}</div>`;
    let mediaKind = 'image';
    if (safeUrl) {
      if (isImageUrl(safeUrl) || cam.kind === 'traffic') {
        mediaKind = 'image';
        media = `<img class="cam-img cam-img-large" src="${escapeHtml(safeUrl)}" alt="${name}" loading="lazy" decoding="async" onerror="swemapsImgFallback(this)">`;
      } else {
        mediaKind = 'iframe';
        media = `<div class="cam-embed-wrap"><iframe class="cam-embed" src="${escapeHtml(safeUrl)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="${name}"></iframe></div>`;
      }
    }

    return `<div class="cam-popup cam-popup-large">
      <div class="cam-media" data-src="${escapeHtml(safeUrl)}" data-kind="${mediaKind}" data-title="${name}">${media}</div>
      <div class="cam-body">
        <div class="cam-kind webcam">${t('cams.kindWebcam','Webbkamera')}</div>
        <h3>${name}</h3>
        ${desc ? `<p>${desc}</p>` : ''}
        ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}
        ${sourcesHtml}
        <div class="popup-tools">
          <button class="cam-btn" onclick="SweMaps.refreshPopupImage(this)">${t('popup.updated','Uppdatera')}</button>
          <button class="cam-btn" onclick="SweMaps.popupFullscreen(this)">${t('popup.fullscreen','Helskärm')}</button>
          <button class="cam-btn" onclick="SweMaps.addToMultiById('${id}','webcam')">${t('popup.multi','Lägg till i multivisning')}</button>
          <button class="cam-btn" data-fav-toggle="webcam:${id}" data-fav-name="${name}">${t('popup.fav','☆ Favorit')}</button>
          <button class="cam-btn" onclick="SweMaps.copyCoords(${Number(cam.lat)},${Number(cam.lon)})">${t('popup.copyCoord','Kopiera koordinat')}</button>
          <a class="cam-btn" href="https://www.google.com/maps?q=${encodeURIComponent(cam.lat+','+cam.lon)}" target="_blank" rel="noopener">${t('popup.gmaps','Google Maps')}</a><a class="cam-btn" href="${streetViewUrl(Number(cam.lat),Number(cam.lon))}" target="_blank" rel="noopener">Street View</a>
          <button class="cam-btn" onclick="SweMaps.copyCamLink('webcam','${id}')">${t('popup.copyLink','Kopiera länk')}</button>
          <a class="cam-btn" href="${reportUrl}" target="_blank" rel="noopener">${t('popup.report','Rapportera fel')}</a>
        </div>
        ${safeWebsite ? `<div class="cam-actions"><a class="cam-link external" href="${escapeHtml(safeWebsite)}" target="_blank" rel="noopener">${t('popup.website','Webbplats')}</a></div>` : ''}
      </div>
    </div>`;
  }

  function camSources(cam) {
    let v = _sourcesCache.get(cam);
    if (v) return v;
    if (Array.isArray(cam.sources) && cam.sources.length) v = cam.sources.map(s => String(s.label || '').trim()).filter(Boolean);
    else {
      const fallback = String(cam.description || cam.operator || cam.source || '').replace(/^Källa:\s*/i, '').trim();
      v = fallback ? [fallback] : [];
    }
    _sourcesCache.set(cam, v);
    return v;
  }
  function camCategory(cam) {
    const hit = _categoryCache.get(cam);
    if (hit) return hit;
    const h = normalizeText([cam.name, cam.description, cam.operator, cam.url, cam.website, ...(camSources(cam)||[])].join(' '));
    let out = 'other';
    if (/(trafik|vag|road|e\d+|motorway|tunnel|bro\b)/.test(h)) out = 'road';
    else if (/(hamn|marina|port|bat|farja|fjord)/.test(h)) out = 'harbor';
    else if (/(skid|slalom|lift|fjall|backe|pist|snow)/.test(h)) out = 'ski';
    else if (/(torg|centrum|stad|city|square)/.test(h)) out = 'city';
    else if (/(natur|vader|weather|fjall|hav|kust|strand|skog|alv)/.test(h)) out = 'nature';
    _categoryCache.set(cam, out);
    return out;
  }
  let _srcOptionsKey = '';
  function populateSourceFilter() {
    if (!els.sourceFilter) return;
    const current = els.sourceFilter.value || state.sourceFilter || '';
    const all = [...state.webcams, ...state.windyWebcams];
    const key = `${all.length}|${all[0]?.id || ''}|${all[all.length-1]?.id || ''}`;
    if (key !== _srcOptionsKey) {
      const vals = new Set();
      for (const cam of all) for (const src of camSources(cam)) vals.add(src);
      els.sourceFilter.innerHTML = [`<option value="">${escapeHtml(t('filter.allSources','Alla källor'))}</option>`].concat([...vals].sort((a,b)=>a.localeCompare(b,'sv')).map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)).join('');
      _srcOptionsKey = key;
    }
    if (current && [...els.sourceFilter.options].some(o => o.value === current)) { els.sourceFilter.value = current; state.sourceFilter = current; }
    else { els.sourceFilter.value = ''; state.sourceFilter = ''; }
  }

  function inView(lat, lon, pad = 0.25) {
    try { return map.getBounds().pad(pad).contains([lat, lon]); } catch (_) { return true; }
  }
  // Per-render viewport bounds (avoids recomputing map bounds for every camera).
  let _viewBounds = null;
  let _viewBoundsKey = '';
  function viewBoundsBegin() {
    try {
      const c = map.getCenter(), z = map.getZoom(), sz = map.getSize();
      const key = `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${z},${sz.x}x${sz.y}`;
      if (_viewBounds && key === _viewBoundsKey) return;
      _viewBounds = map.getBounds().pad(0.25);
      _viewBoundsKey = key;
    } catch (_) { _viewBounds = null; }
  }
  function inViewCached(lat, lon) { return _viewBounds ? _viewBounds.contains([lat, lon]) : true; }
  // Memo caches for pure per-camera computations.
  const _hayCache = new WeakMap();
  const _sourcesCache = new WeakMap();
  const _categoryCache = new WeakMap();
  const _wgsCache = new Map();
  function camHay(cam, extra) {
    let v = _hayCache.get(cam);
    if (v == null) {
      v = normalizeText([cam.Name, cam.name, cam.Description, cam.description, cam.Location, cam.location, cam.operator, cam.url, cam.website, cam.Id, cam.id].filter(Boolean).join(' '));
      _hayCache.set(cam, v);
    }
    return extra ? v + ' ' + extra : v;
  }

  function renderWebcams() {
    webcamCluster.clearLayers();
    viewBoundsBegin();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const cam of [...state.webcams, ...state.windyWebcams]) {
      if (!lanSelected(cam)) continue;
      if (state.hideBroken && camIsBroken(cam)) continue;
      if (state.onlyImage && !isImageUrl(String(cam.url || ''))) continue;
      if (state.sourceFilter) {
        const srcs = camSources(cam);
        if (!srcs.includes(state.sourceFilter)) continue;
      }
      if (state.categoryFilter && camCategory(cam) !== state.categoryFilter) continue;
      if (state.onlyFavs && !isFav(cam)) continue;
      const hay = camHay(cam, camSources(cam).join(' '));
      if (q && !hay.includes(q)) continue;
      if (!inViewCached(cam.lat, cam.lon)) continue;
      const marker = L.marker([cam.lat, cam.lon], { icon: webcamIcon, title: cam.name });
      marker.bindPopup(() => webcamPopup(cam), { maxWidth: 560, minWidth: 320 });
      webcamCluster.addLayer(marker);
      shown++;
    }
    els.countWebcam.textContent = String(shown);
    return shown;
  }

  // --- Outdoors: huts & shelters (OSM, whole Sweden) ---
  function hutPopup(h) {
    const name = escapeHtml(h.name || h.type || 'Vindskydd');
    const typeLabel = escapeHtml(h.type || 'Skydd');
    const desc = h.description ? `<p>${escapeHtml(h.description)}</p>` : '';
    const op = h.operator ? `<div class="meta">${escapeHtml(h.operator)}</div>` : '';
    const fee = h.fee === 'yes' ? `<div class="meta" style="color:#b45309">${t('huts.feeMaybe','Kan kräva avgift')}</div>` : (h.fee === 'no' ? `<div class="meta">${t('huts.feeFree','Avgiftsfri')}</div>` : '');
    const site = h.website && /^https?:/i.test(h.website) ? `<a class="cam-btn" href="${escapeHtml(h.website)}" target="_blank" rel="noopener">${t('popup.website','Webbplats')}</a>` : '';
    const osm = h.osmUrl ? `<a class="cam-btn" href="${escapeHtml(h.osmUrl)}" target="_blank" rel="noopener">OpenStreetMap</a>` : '';
    return `<div class="cam-popup hut-popup">
      <div class="cam-body">
        <div class="cam-kind hut">${typeLabel}</div>
        <h3>${name}</h3>
        ${desc}${op}${fee}
        <div class="meta">${Number(h.lat).toFixed(5)}, ${Number(h.lon).toFixed(5)}</div>
        <div class="popup-tools">
          <a class="cam-btn" href="${streetViewUrl(Number(h.lat), Number(h.lon))}" target="_blank" rel="noopener">Street View</a>
          <a class="cam-btn" href="https://www.google.com/maps?q=${encodeURIComponent(h.lat+','+h.lon)}" target="_blank" rel="noopener">Google Maps</a>
          <button class="cam-btn" onclick="SweMaps.copyCoords(${Number(h.lat)},${Number(h.lon)})">${t('popup.copyCoord','Kopiera koordinat')}</button>
          ${site}${osm}
        </div>
      </div>
    </div>`;
  }
  function updateHutsStatus(msg) {
    if (els.hutsStatus) els.hutsStatus.textContent = msg;
  }
  async function loadHuts() {
    if (state.hutsLoaded || state.hutsLoading) return state.hutsLoaded;
    state.hutsLoading = true;
    updateHutsStatus(t('huts.loading','Laddar...'));
    try {
      const res = await fetch(HUTS_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      state.huts = Array.isArray(d) ? d : [];
      state.hutsLoaded = true;
      log(`Laddade ${state.huts.length} stugor/vindskydd (OSM).`, 'ok');
      updateHutsStatus(t('huts.inDb','{n} i databasen',{n:state.huts.length}));
      return true;
    } catch (e) {
      log('Kunde inte ladda stugor/vindskydd: ' + e.message, 'error');
      updateHutsStatus(t('huts.loadFail','Kunde inte laddas'));
      return false;
    } finally { state.hutsLoading = false; }
  }
  let _hutBuildKey = '';
  function hutMatches(h, q) {
    if (!withinRadius(h.lat, h.lon)) return false;
    if (q) {
      const hay = normalizeText([h.name, h.type, h.description, h.operator].filter(Boolean).join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  }
  function updateHutCount() {
    viewBoundsBegin();
    const q = normalizeText(state.search);
    let shown = 0;
    for (const h of state.huts) if (inViewCached(h.lat, h.lon) && hutMatches(h, q)) shown++;
    if (els.countHuts) els.countHuts.textContent = String(shown);
    if (els.hudHuts) els.hudHuts.textContent = String(shown);
    return shown;
  }
  function renderHuts() {
    if (!state.hutsOn) {
      hutCluster.clearLayers(); _hutBuildKey = '';
      if (els.countHuts) els.countHuts.textContent = '0';
      if (els.hudHuts) els.hudHuts.textContent = '0';
      return 0;
    }
    const q = normalizeText(state.search);
    const key = `${q}|${state.radiusKm}|${state.userPos ? state.userPos.lat.toFixed(3)+','+state.userPos.lon.toFixed(3) : ''}`;
    if (key !== _hutBuildKey) {
      hutCluster.clearLayers();
      const markers = [];
      for (const h of state.huts) {
        if (!hutMatches(h, q)) continue;
        const marker = L.marker([h.lat, h.lon], { icon: hutIcon, title: h.name || h.type || 'Vindskydd' });
        marker.bindPopup(() => hutPopup(h), { maxWidth: 420, minWidth: 240 });
        markers.push(marker);
      }
      hutCluster.addLayers(markers);
      _hutBuildKey = key;
    }
    return updateHutCount();
  }

  async function setHutsEnabled(on) {
    state.hutsOn = !!on;
    localStorage.setItem('swemaps.huts', state.hutsOn ? '1' : '0');
    if (els.toggleHuts) els.toggleHuts.checked = state.hutsOn;
    els.hudHutsPill?.classList.toggle('hidden', !state.hutsOn);
    if (state.hutsOn) {
      await loadHuts();
      hutCluster.addTo(map);
      renderHuts();
      if (!state.hutsLoaded) updateHutsStatus(t('huts.loadFail','Kunde inte laddas'));
    } else {
      try { map.removeLayer(hutCluster); } catch (_) {}
      if (els.countHuts) els.countHuts.textContent = '0';
      if (els.hudHuts) els.hudHuts.textContent = '0';
      updateHutsStatus(t('live.off','Av'));
    }
    schedulePermalink();
  }
  els.toggleHuts?.addEventListener('change', () => setHutsEnabled(!!els.toggleHuts.checked));
  let _hutZoom = null;
  map.on('zoomend', () => {
    const z = map.getZoom();
    const crossed = _hutZoom !== null && Math.abs(z - _hutZoom) >= 1;
    _hutZoom = z;
    if (crossed && state.hutsOn && state.hutsLoaded) { _hutBuildKey = ''; setTimeout(renderHuts, 80); }
  });

  async function loadStaticWebcams() {
    try {
      const ids = state.selectedLans.has('all') ? ['all'] : [...state.selectedLans];
      await ensureLanData(ids);
      if (!state.webcams.length) {
        // fallback to legacy source files
        const files = [STATIC_WEBCAM_URL, './data/worldcam-webcams.json', './data/webcamtaxi-webcams.json', './data/webcamcollections-webcams.json', './data/opencctv-se-webcams.json', './data/worldcamio-webcams.json', './data/livecamsmap-webcams.json', './data/vaplan-webcams.json', './data/manual-webcams.json', './data/windy-se-webcams.json'];
        const all = [];
        for (const url of files) {
          try { const res = await fetch(url, { cache: 'no-store' }); if (!res.ok) continue; const data = await res.json(); const cams = Array.isArray(data) ? data : (data.cameras || []); if (Array.isArray(cams)) all.push(...cams); } catch (_) {}
        }
        const byKey = new Map(); const byUrl = new Map(); const merged = [];
        const normName = (v) => normalizeText(v).replace(/[^a-z0-9]+/g, ' ').trim();
        for (const cam of all) {
          const lat = Number(cam.lat), lon = Number(cam.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const name = String(cam.name || '').trim();
          const url = String(cam.url || '').trim();
          const key = `${lat.toFixed(4)},${lon.toFixed(4)}|${normName(name).slice(0,40)}`;
          const urlKey = url.toLowerCase();
          let srcLabel = String(cam.description || cam.operator || cam.source || '').replace(/^Källa:\s*/i, '').trim();
          if (!srcLabel && url) { try { srcLabel = new URL(url).hostname || t('common.unknown','Okänd'); } catch (_) { srcLabel = t('common.unknown','Okänd'); } }
          if (!srcLabel) srcLabel = t('common.unknown','Okänd');
          const existing = byKey.get(key) || (urlKey ? byUrl.get(urlKey) : undefined);
          if (existing) {
            existing.sources = existing.sources || [];
            const src = { label: srcLabel, url, website: cam.website || '' };
            if (!existing.sources.some(s => s.label === src.label && s.url === src.url)) existing.sources.push(src);
            if (!existing.url && url) { existing.url = url; byUrl.set(urlKey, existing); }
            continue;
          }
          const item = { ...cam, lat, lon, name, url, sources: [{ label: srcLabel, url, website: cam.website || '' }] };
          byKey.set(key, item); if (urlKey) byUrl.set(urlKey, item); merged.push(item);
        }
        state.webcams = merged.map(normalizeWebcam);
      }
      populateSourceFilter();
      const shown = renderWebcams();
      renderLanButtons();
      log(`Laddade ${state.webcams.length} inbyggda webbkameror (${shown} visas).`, state.webcams.length ? 'ok' : 'error');
      return state.webcams.length > 0;
    } catch (_) { return false; }
  }

  async function loadWebcams() {
    log('Hämtar publika webbkameror från OpenStreetMap (Overpass)...');
    try {
      const cams = await fetchWebcams();
      if (Array.isArray(cams) && cams.length > 0) {
        // merge with existing static cams
        const normName = (v) => normalizeText(v).replace(/[^a-z0-9]+/g, ' ').trim();
        const byKey = new Map();
        const merged = [];
        for (const c of [...state.webcams, ...cams]) {
          const lat = Number(c.lat), lon = Number(c.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const name = String(c.name||'').trim();
          const url = String(c.url||'').trim();
          const key = `${lat.toFixed(4)},${lon.toFixed(4)}|${normName(name).slice(0,40)}`;
          const urlKey = url.toLowerCase();
          let srcLabel = String(c.description||c.operator||c.source||'').replace(/^Källa:\s*/i,'').trim();
          if (!srcLabel && url) { try { srcLabel = new URL(url).hostname || t('common.unknown','Okänd'); } catch(_) { srcLabel=t('common.unknown','Okänd'); } }
          if (!srcLabel) srcLabel = t('common.unknown','Okänd');
          const existing = byKey.get(key) || merged.find(m => urlKey && String(m.url||'').toLowerCase() === urlKey);
          if (existing) {
            existing.sources = existing.sources || [];
            const src = { label: srcLabel, url, website: c.website||'' };
            if (!existing.sources.some(s => s.label===src.label && s.url===src.url)) existing.sources.push(src);
            if (!existing.url && url) existing.url = url;
            continue;
          }
          const item = { ...c, lat, lon, name, url, sources: Array.isArray(c.sources)&&c.sources.length ? c.sources : [{label:srcLabel,url,website:c.website||''}] };
          byKey.set(key, item); merged.push(item);
        }
        state.webcams = merged.map(normalizeWebcam);
        populateSourceFilter();
        const shown = renderWebcams();
        renderLanButtons();
        log(`Hämtade ${cams.length} webbkameror från OpenStreetMap live (${merged.length} totalt, ${shown} visas).`, 'ok');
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

  // --- Windy webcams (optional API key) ---
  function normalizeWindyCam(w) {
    const loc = w.location || w;
    const lat = Number(loc.latitude ?? loc.lat);
    const lon = Number(loc.longitude ?? loc.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const id = w.webcamId ?? w.id ?? `${lat},${lon}`;
    const title = w.title || w.name || `Windy webcam ${id}`;
    const images = w.images || {};
    const cur = images.current || images.daylight || {};
    const preview = cur.preview || cur.thumbnail || cur.icon || w.thumbnail || w.preview || '';
    const player = w.player || {};
    const live = player.live || player.day?.embed || player.day || '';
    const detail = w.urls?.detail || w.url?.detail || w.detail || '';
    const url = (typeof live === 'string' ? live : live?.embed || live?.link || '') || preview || detail || '';
    const city = loc.city || loc.region || '';
    return {
      id: `windy/${id}`,
      lat, lon,
      name: String(title),
      url: String(url || ''),
      description: [city, 'Källa: Windy'].filter(Boolean).join(' · '),
      operator: 'Windy',
      website: String(detail || ''),
      source: 'windy'
    };
  }

  async function fetchWindyWebcams(apiKey) {
    const cams = [];
    let offset = 0;
    const limit = 50;
    let total = Infinity;
    while (offset < total && offset < 1000) {
      const u = `${WINDY_WEBCAMS_URL}?lang=en&limit=${limit}&offset=${offset}&countries=SE`;
      const res = await fetch(u, { headers: { 'x-windy-api-key': apiKey, 'Accept': 'application/json' } });
      if (!res.ok) {
        const text = await res.text().catch(()=>'');
        throw new Error(`Windy HTTP ${res.status}: ${text.slice(0,160)}`);
      }
      const data = await res.json();
      const list = Array.isArray(data.webcams) ? data.webcams : Array.isArray(data.result?.webcams) ? data.result.webcams : Array.isArray(data) ? data : [];
      total = Number(data.total ?? data.result?.total ?? list.length);
      for (const w of list) {
        const cam = normalizeWindyCam(w);
        if (cam) cams.push(cam);
      }
      if (!list.length) break;
      offset += list.length;
      if (list.length < limit) break;
    }
    // dedupe
    const seen = new Set();
    return cams.filter(c => {
      const k = `${c.lat.toFixed(5)},${c.lon.toFixed(5)}|${c.name.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  async function loadWindyWebcams() {
    const key = els.windyKey?.value.trim();
    if (!key) {
      if (state.windyWebcams.length) { state.windyWebcams = []; populateSourceFilter(); renderWebcams(); renderLanButtons(); }
      return;
    }
    log('Hämtar webbkameror från Windy...');
    try {
      const cams = await fetchWindyWebcams(key);
      state.windyWebcams = cams.map(normalizeWebcam);
      populateSourceFilter();
      const shown = renderWebcams();
      renderLanButtons();
      log(`Hämtade ${cams.length} webbkameror från Windy (${shown} visas med aktuellt filter).`, cams.length ? 'ok' : 'error');
      if (shown > 0) fitToVisible();
    } catch (err) {
      console.error(err);
      state.windyWebcams = [];
      renderWebcams();
      renderLanButtons();
      log(`Kunde inte hämta Windy-webbkameror: ${err.message || err}`, 'error');
    }
  }

  // --- Health ---
  function camHealthId(cam) { return String(cam.id || cam.Id || ''); }
  function camIsBroken(cam) {
    const h = state.health[camHealthId(cam)];
    return !!(h && h.ok === false);
  }
  function distKm(aLat,aLon,bLat,bLon) {
    const R=6371, toRad=x=>x*Math.PI/180;
    const dLat=toRad(bLat-aLat), dLon=toRad(bLon-aLon);
    const s1=Math.sin(dLat/2), s2=Math.sin(dLon/2);
    const a=s1*s1+Math.cos(toRad(aLat))*Math.cos(toRad(bLat))*s2*s2;
    return 2*R*Math.asin(Math.min(1,Math.sqrt(a)));
  }
  function withinRadius(lat, lon) {
    if (!state.radiusKm || state.radiusKm <= 0 || !state.userPos) return true;
    if (lat == null || lon == null) return false;
    return distKm(state.userPos.lat, state.userPos.lon, lat, lon) <= state.radiusKm;
  }
  function healthSparkline(cam) {
    const hist = state.healthHistory && state.healthHistory[camHealthId(cam)];
    if (!hist || typeof hist !== 'string') return '';
    const dots = [...hist].slice(-14).map(ch => `<i class="hs-dot ${ch === 'o' ? 'ok' : ch === 'x' ? 'bad' : 'na'}"></i>`).join('');
    const okN = [...hist].slice(-14).filter(ch => ch === 'o').length;
    return `<span class="health-spark" title="${okN}/${Math.min(14, hist.length)} OK senaste dagarna">${dots}</span>`;
  }
  function camHealthLabel(cam) {
    const h = state.health[camHealthId(cam)];
    if (!h) return '';
    if (h.stability === 'down') return t('health.down','Nere');
    if (h.stability === 'unstable') return t('health.unstable','Instabil');
    return h.ok ? t('health.ok','Svarar') : t('popup.broken','Svarar ej');
  }
  function checkFavoriteAlerts() {
    const broken = [];
    for (const f of state.favorites) {
      const id = f.id || (f.key||'').split(':').slice(1).join(':');
      const h = state.health[id];
      if (h && h.ok === false) broken.push({...f, _id:id});
    }
    if (els.favAlerts) {
      if (!broken.length) { els.favAlerts.innerHTML = ''; }
      else {
        els.favAlerts.innerHTML = `<div style="padding:8px 10px;border-radius:10px;background:rgba(255,90,79,0.08);border:1px solid rgba(255,90,79,0.15);color:#b33a31">${escapeHtml(t('fav.alertProblems', `${broken.length} bevakad favorit har problem.`, { n: broken.length }))}</div>`;
      }
    }
    if (!state.watchFavs || !broken.length) return;
    const alertMsg = t('fav.alertProblems', `${broken.length} bevakad favorit har problem.`, { n: broken.length });
    showToast(alertMsg, 4500);
    if ('Notification' in window && Notification.permission==='granted') { try{ new Notification('SweMaps',{body:alertMsg}); }catch(_){ } }
  }
  async function loadHealth() {
    try {
      const res = await fetch('./data/health.json', { cache: 'no-store' });
      if (!res.ok) return false;
      const d = await res.json();
      state.health = (d && d.cams && typeof d.cams === 'object') ? d.cams : {};
      const ok = Object.values(state.health).filter(x => x && x.ok).length;
      log(`Laddade hälsodata för ${Object.keys(state.health).length} kameror (${ok} svarar).`, 'ok');
      checkFavoriteAlerts();
      // Uptime history (written daily by health_check.py) for popup sparklines.
      try {
        const hres = await fetch('./data/health-history.json', { cache: 'no-store' });
        if (hres.ok) {
          const hd = await hres.json();
          state.healthHistory = (hd && hd.cams && typeof hd.cams === 'object') ? hd.cams : {};
        }
      } catch (_) {}
      return true;
    } catch (_) {
      return false;
    }
  }

  // --- Favorites / recents ---
  const FAV_KEY = 'swemaps.favs.v1';
  const RECENT_KEY = 'swemaps.recent.v1';
  let _favSet = new Set();
  function rebuildFavSet() { _favSet = new Set(state.favorites.map(f => f.key)); }
  function loadFavs() { try { state.favorites = JSON.parse(localStorage.getItem(FAV_KEY) || '[]') || []; } catch(_) { state.favorites=[]; } rebuildFavSet(); }
  function saveFavs() { localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites.slice(0,200))); rebuildFavSet(); }
  function loadRecents() { try { state.recents = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') || []; } catch(_) { state.recents=[]; } }
  function saveRecents() { localStorage.setItem(RECENT_KEY, JSON.stringify(state.recents.slice(0,20))); }
  function favId(cam) { return `${cam.kind||'cam'}:${cam.id || cam.Id || cam.name}`; }
  function isFav(cam) { return _favSet.has(favId(cam)); }
  function toggleFav(cam) {
    const key=favId(cam);
    const i=state.favorites.findIndex(f=>f.key===key);
    if (i>=0) state.favorites.splice(i,1);
    else state.favorites.unshift({key, kind:cam.kind, id:String(cam.id||cam.Id||''), name:cam.name||cam.Name||'Kamera', lat:cam.lat??null, lon:cam.lon??null, url:cam.url||cam.PhotoUrl||''});
    saveFavs(); renderFavs();
  }
  function addRecent(cam) {
    const key=favId(cam);
    state.recents = [{key, kind:cam.kind, id:String(cam.id||cam.Id||''), name:cam.name||cam.Name||'Kamera'}].concat(state.recents.filter(r=>r.key!==key)).slice(0,15);
    saveRecents(); renderRecents();
  }
  function renderFavs() {
    if (!els.favList) return;
    if (!state.favorites.length) { els.favList.innerHTML=escapeHtml(t('fav.none','Inga favoriter ännu.')); return; }
    // Dynamic content: drop data-i18n so applyLang does not wipe the list.
    els.favList.removeAttribute('data-i18n');
    els.favList.innerHTML = state.favorites.slice(0,30).map(f=>`<div class="fav-item"><button data-fav-open="${escapeHtml(f.key)}">${escapeHtml(f.name)}</button><button class="fav-remove" data-fav-remove="${escapeHtml(f.key)}" aria-label="${escapeHtml(t('fav.removeAria','Ta bort favorit'))}">×</button></div>`).join('');
  }
  function renderRecents() {
    if (!els.recentList) return;
    if (!state.recents.length) { els.recentList.innerHTML=escapeHtml(t('recent.none','Inga visade kameror ännu.')); return; }
    // Dynamic content: drop data-i18n so applyLang does not wipe the list.
    els.recentList.removeAttribute('data-i18n');
    els.recentList.innerHTML = state.recents.slice(0,15).map(f=>`<div class="fav-item"><button data-fav-open="${escapeHtml(f.key)}">${escapeHtml(f.name)}</button></div>`).join('');
  }
  function focusCamByKey(key) {
    const [kind,id] = String(key).split(':');
    const all = [...state.traffic.map(c=>({kind:'traffic',id:String(c.Id),lat:parseWGS84(c.Geometry?.WGS84)?.lat,lon:parseWGS84(c.Geometry?.WGS84)?.lon,name:c.Name})),
      ...state.safety.map(c=>({kind:'safety',id:String(c.Id),lat:parseWGS84(c.Geometry?.WGS84)?.lat,lon:parseWGS84(c.Geometry?.WGS84)?.lon,name:c.Name})),
      ...state.webcams.map(c=>({kind:'webcam',id:String(c.id),lat:c.lat,lon:c.lon,name:c.name})),
      ...state.windyWebcams.map(c=>({kind:'webcam',id:String(c.id),lat:c.lat,lon:c.lon,name:c.name}))];
    const cam = all.find(c=>`${c.kind}:${c.id}`===key);
    if (!cam || !Number.isFinite(cam.lat) || !Number.isFinite(cam.lon)) return;
    map.setView([cam.lat, cam.lon], Math.max(map.getZoom(), 14));
  }

  // --- View helpers ---
  function getVisibleCameras() {
    const q = normalizeText(state.search);
    const out = [];
    const push = (cam, kind) => {
      const pos = kind === 'webcam' ? {lat: cam.lat, lon: cam.lon} : parseWGS84(cam.Geometry?.WGS84);
      if (!pos) return;
      if (!lanSelected(cam)) return;
      if (state.hideBroken && camIsBroken(cam)) return;
      if (!inView(pos.lat, pos.lon)) return;
      if (state.onlyFavs && !isFav({kind, id: cam.id || cam.Id, name: cam.name || cam.Name})) return;
      if (kind === 'traffic') {
        if (cam.Deleted) return;
        if (state.onlyActive && !cam.Active) return;
        const hay = camHay(cam);
        if (q && !hay.includes(q)) return;
      } else if (kind === 'safety') {
        if (cam.Deleted) return;
        const hay = normalizeText([cam.Name, cam.Id].filter(Boolean).join(' '));
        if (q && !hay.includes(q)) return;
      } else {
        if (state.onlyImage && !isImageUrl(String(cam.url || ''))) return;
        if (state.sourceFilter && !camSources(cam).includes(state.sourceFilter)) return;
        if (state.categoryFilter && camCategory(cam) !== state.categoryFilter) return;
        const hay = camHay(cam, camSources(cam).join(' '));
        if (q && !hay.includes(q)) return;
      }
      out.push({kind, cam, pos});
    };
    for (const c of state.traffic) push(c,'traffic');
    for (const c of state.safety) push(c,'safety');
    for (const c of [...state.webcams, ...state.windyWebcams]) push(c,'webcam');
    return out;
  }
  function randomVisibleCamera() {
    const cams = getVisibleCameras();
    if (!cams.length) { showToast(t('msg.randomNone','Inga kameror i vy att slumpa.')); log('Inga kameror i vy att slumpa.', 'info'); return; }
    const pick = cams[Math.floor(Math.random() * cams.length)];
    map.setView([pick.pos.lat, pick.pos.lon], Math.max(map.getZoom(), 13), { animate: true });
    setTimeout(() => {
      // find and open marker popup
      const layers = pick.kind === 'traffic' ? trafficCluster.getLayers() : pick.kind === 'safety' ? safetyCluster.getLayers() : webcamCluster.getLayers();
      let best = null, bestD = Infinity;
      for (const l of layers) {
        const ll = l.getLatLng?.(); if (!ll) continue;
        const d = Math.abs(ll.lat - pick.pos.lat) + Math.abs(ll.lng - pick.pos.lon);
        if (d < bestD) { bestD = d; best = l; }
      }
      if (best) { (pick.kind === 'traffic' ? trafficCluster : pick.kind === 'safety' ? safetyCluster : webcamCluster).zoomToShowLayer(best, () => best.openPopup()); }
    }, 350);
    showToast(t('msg.randomOk','Slumpade en kamera i vy.'));
  }
  function resetFilters() {
    state.search = ''; state.onlyImage = false; state.onlyFavs = false; state.hideBroken = true; state.sourceFilter = ''; state.categoryFilter = '';
    if (els.search) els.search.value = '';
    if (els.globalSearch) els.globalSearch.value = '';
    if (els.onlyImage) els.onlyImage.checked = false;
    if (els.onlyFavs) els.onlyFavs.checked = false;
    if (els.hideBroken) els.hideBroken.checked = true;
    if (els.sourceFilter) els.sourceFilter.value = '';
    if (els.categoryFilter) els.categoryFilter.value = '';
    rerenderAll();
    showToast(t('msg.filtersReset','Filter återställda.'));
  }

  function camStability(cam) {
    const h = state.health[camHealthId(cam)];
    if (!h) return -1;
    if (h.ok) return 1000 - Math.min(999, Number(h.failCount||0)*100) - Math.min(99, Number(h.ms||0)/100);
    return -100 - Number(h.failCount||0);
  }
  let _explorerAll = [], _explorerShown = 0;
  const EXPLORER_CHUNK = 60;
  function explorerItemHtml(c) {
    const h = state.health[camHealthId(c.cam)];
    const stab = h ? (h.stability || (h.ok ? 'stable':'down')) : '';
    const label = stab === 'down' ? t('health.down','Nere') : stab === 'unstable' ? t('health.unstable','Instabil') : t('health.ok','OK');
    const badge = h ? `<span class="explorer-badge${h.ok && stab!=='unstable' ? '' : ' bad'}">${label}</span>` : '';
    const meta = c.kind === 'traffic' ? t('explorer.kindTraffic','Trafikkamera') : c.kind === 'safety' ? t('explorer.kindSafety','Trafiksäkerhet') : t('explorer.kindWebcam','Webbkamera');
    const dist = c.d < 1000 ? `${Math.round(c.d)} m` : `${(c.d/1000).toFixed(1)} km`;
    return `<button type="button" class="explorer-item" data-kind="${c.kind}" data-lat="${c.pos.lat}" data-lon="${c.pos.lon}" data-id="${escapeHtml(String(c.cam.id||c.cam.Id||''))}">
      <span class="explorer-dot ${c.kind}"></span>
      <div><h3>${escapeHtml(c.name)}</h3><p>${meta} · ${dist}</p></div>
      ${badge}
    </button>`;
  }
  function appendExplorerChunk() {
    if (!els.explorerList || _explorerShown >= _explorerAll.length) return;
    const next = _explorerAll.slice(_explorerShown, _explorerShown + EXPLORER_CHUNK);
    _explorerShown += next.length;
    els.explorerList.insertAdjacentHTML('beforeend', next.map(explorerItemHtml).join(''));
    if (els.explorerMeta) {
      els.explorerMeta.textContent = t('explorer.meta','{n} kameror i vy',{n:_explorerAll.length})
        + (_explorerAll.length > _explorerShown ? ` ${t('explorer.metaMore','(visar {shown})',{shown:_explorerShown})}` : '');
    }
  }
  function renderExplorer() {
    if (!els.explorerList || !els.explorer) return;
    const cams = getVisibleCameras();
    const center = map.getCenter();
    const sort = els.explorerSort?.value || 'distance';
    const scored = cams.map(c => {
      const name = c.cam.name || c.cam.Name || c.cam.id || c.cam.Id || t('common.camera','Kamera');
      const d = center.distanceTo([c.pos.lat, c.pos.lon]);
      const stable = camStability(c.cam);
      return { ...c, name, d, stable };
    });
    if (sort === 'name') scored.sort((a,b)=>a.name.localeCompare(b.name,'sv'));
    else if (sort === 'stable') scored.sort((a,b)=>b.stable - a.stable || a.d - b.d);
    else scored.sort((a,b)=>a.d - b.d);
    _explorerAll = scored;
    _explorerShown = 0;
    els.explorerList.innerHTML = '';
    if (!scored.length) {
      els.explorerList.innerHTML = `<div class="muted small" style="padding:8px">${t('explorer.empty','Inga kameror i aktuell vy.')}</div>`;
      if (els.explorerMeta) els.explorerMeta.textContent = t('explorer.meta','{n} kameror i vy',{n:0});
      return;
    }
    appendExplorerChunk();
  }
  els.explorerList?.addEventListener('scroll', () => {
    const el = els.explorerList;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) appendExplorerChunk();
  }, { passive: true });

  // --- Heatmap ---
  let heatLayer = null;
  function toggleHeatmap() {
    if (heatLayer) { map.removeLayer(heatLayer); heatLayer = null; els.heatmapToggle?.classList.remove('active'); return; }
    if (typeof L.heatLayer !== 'function') { showToast(t('map.heatUnavailable','Täthetskartan kunde inte laddas.')); return; }
    const pts = getVisibleCameras().map(c => [c.pos.lat, c.pos.lon, 0.6]);
    if (!pts.length) { showToast(t('explorer.empty','Inga kameror i aktuell vy.')); return; }
    heatLayer = L.heatLayer(pts, { radius: 18, blur: 22, maxZoom: 13, minOpacity: 0.25 }).addTo(map);
    els.heatmapToggle?.classList.add('active');
  }
  els.heatmapToggle?.addEventListener('click', toggleHeatmap);

  // --- Distance measure ---
  let measureOn = false, measurePts = [], measureLine = null, measureDots = [], measureTip = null;
  function measureClear() {
    if (measureLine) map.removeLayer(measureLine);
    measureDots.forEach(m => map.removeLayer(m));
    if (measureTip) map.removeLayer(measureTip);
    measureLine = null; measureDots = []; measureTip = null; measurePts = [];
  }
  function measureUpdate() {
    if (measureLine) map.removeLayer(measureLine);
    measureLine = measurePts.length > 1 ? L.polyline(measurePts, { color: '#2fbf71', dashArray: '6 6', weight: 3 }).addTo(map) : null;
    if (measureTip) map.removeLayer(measureTip);
    if (measurePts.length > 1) {
      let m = 0;
      for (let i = 1; i < measurePts.length; i++) m += measurePts[i-1].distanceTo(measurePts[i]);
      const txt = m < 1000 ? `${Math.round(m)} m` : `${(m/1000).toFixed(2)} km`;
      measureTip = L.tooltip({ permanent: true, className: 'measure-tip', direction: 'top' }).setLatLng(measurePts[measurePts.length-1]).setContent(txt).addTo(map);
    }
  }
  map.on('click', (e) => {
    if (!measureOn) return;
    measurePts.push(e.latlng);
    measureDots.push(L.circleMarker(e.latlng, { radius: 5, color: '#2fbf71', fillOpacity: 1 }).addTo(map));
    measureUpdate();
  });
  els.measureToggle?.addEventListener('click', () => {
    measureOn = !measureOn;
    els.measureToggle.classList.toggle('active', measureOn);
    if (!measureOn) measureClear();
    else showToast(t('map.measureHint','Klicka på kartan för att mäta avstånd.'));
  });

  // --- Embed widget ---
  els.embedBtn?.addEventListener('click', () => {
    const c = map.getCenter();
    const base = `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;
    const src = `${base}embed.html?lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&z=${map.getZoom()}`;
    const code = `<iframe src="${src}" width="640" height="480" style="border:0;border-radius:12px" loading="lazy" title="SweMaps"></iframe>`;
    prompt(t('map.embedPrompt','Kopiera inbäddningskoden:'), code);
  });
  function focusCamPos(lat, lon, kind, id) {
    try { map.setView([lat, lon], Math.max(map.getZoom(), 14), { animate: false }); } catch(e) { log('Kunde inte fokusera karta: '+e.message,'error'); }
    setTimeout(() => {
      rerenderAll();
      const cluster = kind === 'traffic' ? trafficCluster : kind === 'safety' ? safetyCluster : webcamCluster;
      let best = null, bestD = Infinity;
      for (const l of cluster.getLayers()) {
        const ll = l.getLatLng?.(); if (!ll) continue;
        const d = Math.abs(ll.lat-lat)+Math.abs(ll.lng-lon);
        if (d < bestD) { bestD=d; best=l; }
      }
      if (best) cluster.zoomToShowLayer(best, () => best.openPopup());
    }, 450);
  }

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

  els.saveWindyKey?.addEventListener('click', async () => {
    const key = els.windyKey.value.trim();
    if (key) localStorage.setItem(STORAGE_KEY_WINDY, key);
    else localStorage.removeItem(STORAGE_KEY_WINDY);
    await loadWindyWebcams();
  });
  els.imgProxy?.addEventListener('change', () => {
    const v = els.imgProxy.value.trim();
    if (v) localStorage.setItem(STORAGE_KEY_PROXY, v); else localStorage.removeItem(STORAGE_KEY_PROXY);
    rerenderAll();
  });

  els.clearWindyKey?.addEventListener('click', () => {
    if (els.windyKey) els.windyKey.value = '';
    localStorage.removeItem(STORAGE_KEY_WINDY);
    state.windyWebcams = [];
    renderWebcams();
    renderLanButtons();
    log('Windy-nyckel rensad.', 'info');
  });

  els.toggleTraffic.addEventListener('change', () => { updateLayerVisibility(); renderTraffic(); });
  els.toggleSafety.addEventListener('change', () => { updateLayerVisibility(); renderSafety(); });
  els.toggleWebcam.addEventListener('change', () => { updateLayerVisibility(); renderWebcams(); });
  els.onlyActive.addEventListener('change', () => { state.onlyActive = els.onlyActive.checked; renderTraffic(); });
  els.hideBroken?.addEventListener('change', () => { state.hideBroken = !!els.hideBroken.checked; localStorage.setItem('swemaps.hideBroken', state.hideBroken ? '1' : '0'); rerenderAll(); });
  els.onlyImage?.addEventListener('change', () => { state.onlyImage = !!els.onlyImage.checked; renderWebcams(); renderLanButtons(); });
  els.onlyFavs?.addEventListener('change', () => { state.onlyFavs = !!els.onlyFavs.checked; rerenderAll(); });
  els.sourceFilter?.addEventListener('change', () => { state.sourceFilter = els.sourceFilter.value || ''; renderWebcams(); renderLanButtons(); updateHud(Number(els.countTraffic.textContent||0), Number(els.countSafety.textContent||0), Number(els.countWebcam.textContent||0)); updateSearchMeta(Number(els.countTraffic.textContent||0)+Number(els.countSafety.textContent||0)+Number(els.countWebcam.textContent||0)); schedulePermalink(); });
  els.categoryFilter?.addEventListener('change', () => { state.categoryFilter = els.categoryFilter.value || ''; renderWebcams(); renderLanButtons(); updateHud(Number(els.countTraffic.textContent||0), Number(els.countSafety.textContent||0), Number(els.countWebcam.textContent||0)); updateSearchMeta(Number(els.countTraffic.textContent||0)+Number(els.countSafety.textContent||0)+Number(els.countWebcam.textContent||0)); schedulePermalink(); });
  els.radiusFilter?.addEventListener('change', () => {
    state.radiusKm = Number(els.radiusFilter.value || 0);
    localStorage.setItem('swemaps.radiusKm', String(state.radiusKm));
    if (state.radiusKm > 0 && !state.userPos) { els.nearMe?.click(); return; }
    rerenderAll();
  });
  els.nearMe?.addEventListener('click', () => {
    if (!navigator.geolocation) { showToast(t('near.unsupported','Geolokalisering st\u00f6ds inte.')); return; }
    showToast(t('near.locating','H\u00e4mtar din position...'));
    navigator.geolocation.getCurrentPosition((pos) => {
      state.userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      if (!state.radiusKm || state.radiusKm <= 0) { state.radiusKm = 25; if (els.radiusFilter) els.radiusFilter.value = '25'; localStorage.setItem('swemaps.radiusKm','25'); }
      rerenderAll();
      try { map.setView([state.userPos.lat, state.userPos.lon], 11, { animate: true }); } catch(_) {}
      showToast(t('near.ok','Visar kameror n\u00e4ra dig.'));
    }, () => showToast(t('near.fail','Kunde inte h\u00e4mta position.')), { enableHighAccuracy: true, timeout: 10000 });
  });
  if (els.radiusFilter) els.radiusFilter.value = String(state.radiusKm || 0);

  // Theme
  function applyTheme(dark) {
    state.dark = !!dark;
    document.body.classList.toggle('dark', state.dark);
    if (els.themeToggle) els.themeToggle.textContent = state.dark ? t('toolbar.theme.light','Ljust läge') : t('toolbar.theme.dark','Mörkt läge');
    localStorage.setItem('swemaps.theme', state.dark ? 'dark' : 'light');
    try { applyBaseLayer(); } catch(_) {}
  }
  applyTheme(localStorage.getItem('swemaps.theme') === 'dark');
  els.themeToggle?.addEventListener('click', () => applyTheme(!state.dark));
  els.langToggle?.addEventListener('click', () => {
    const order = ['sv','en','de','no','fi'];
    state.lang = order[(order.indexOf(state.lang) + 1) % order.length];
    localStorage.setItem('swemaps.lang', state.lang);
    applyLang();
  });
  const APP_VERSION = '2026.12.04-mega';
  if (els.appVersion) els.appVersion.textContent = t('status.version', `Version ${APP_VERSION}`, { version: APP_VERSION });
  const wnKey = 'swemaps.whatsnew.' + APP_VERSION;
  if (!localStorage.getItem(wnKey) && els.whatsNewModal) {
    els.whatsNewModal.classList.remove('hidden');
    els.whatsNewModal.setAttribute('aria-hidden','false');
    const closeWN = () => { els.whatsNewModal.classList.add('hidden'); els.whatsNewModal.setAttribute('aria-hidden','true'); localStorage.setItem(wnKey,'1'); };
    els.whatsNewClose?.addEventListener('click', closeWN, { once: true });
    els.whatsNewModal.addEventListener('click', (e) => { if (e.target === els.whatsNewModal) closeWN(); }, { once: true });
  }
  applyLang();

  // New UI handlers
  els.randomCam?.addEventListener('click', randomVisibleCamera);
  els.resetFilters?.addEventListener('click', resetFilters);

  // Explorer
  els.explorerToggle?.addEventListener('click', () => {
    if (!els.explorer) return;
    const open = els.explorer.classList.contains('hidden');
    els.explorer.classList.toggle('hidden', !open);
    if (open) renderExplorer();
  });
  els.explorerClose?.addEventListener('click', () => els.explorer?.classList.add('hidden'));
  els.explorerSort?.addEventListener('change', () => renderExplorer());
  els.explorerList?.addEventListener('click', (e) => {
    const btn = e.target.closest('.explorer-item');
    if (!btn) return;
    const lat = Number(btn.dataset.lat), lon = Number(btn.dataset.lon);
    const kind = btn.dataset.kind, id = btn.dataset.id;
    if (Number.isFinite(lat) && Number.isFinite(lon)) focusCamPos(lat, lon, kind, id);
  });

  // Basemap
  els.basemapSelect?.addEventListener('change', () => {
    state.mapStyle = els.basemapSelect.value || 'auto';
    localStorage.setItem('swemaps.mapStyle', state.mapStyle);
    applyBaseLayer();
  });

  // Live Pulse
  function updateLivePulseStatus(msg) {
    if (!els.livePulseStatus) return;
    const panel = els.livePulse?.closest('.panel');
    if (panel) panel.classList.toggle('live-active', !!state.livePulse);
    if (msg) { els.livePulseStatus.textContent = msg; return; }
    if (!state.livePulse) { els.livePulseStatus.textContent = t('live.off','Av'); return; }
    const s = Math.round(state.livePulseMs/1000);
    const ago = state.livePulseLast ? Math.max(0, Math.round((Date.now()-state.livePulseLast)/1000)) : null;
    els.livePulseStatus.textContent = t('live.onStatus', `På · var ${s}s`, { s }) + (ago!=null ? t('live.lastAgo',' · senast {ago}s sedan',{ago}) : '');
  }
  function refreshVisibleCameraImages() {
    const imgs = document.querySelectorAll('.leaflet-popup-content .cam-img, #multi-grid .cam-img, .cam-media img.cam-img');
    let n = 0;
    imgs.forEach(img => {
      const src = img.getAttribute('src') || '';
      if (!/^https?:\/\//i.test(src)) return;
      img.src = withFreshSrc(src);
      n++;
    });
    state.livePulseLast = Date.now();
    updateLivePulseStatus();
    if (n) showToast(t('msg.refreshed',`Uppdaterade ${n} kamerabilder.`));
    return n;
  }
  function stopLivePulse() {
    state.livePulse = false;
    if (state.livePulseTimer) { clearInterval(state.livePulseTimer); state.livePulseTimer = null; }
    if (els.livePulse) els.livePulse.checked = false;
    updateLivePulseStatus();
  }
  function startLivePulse() {
    state.livePulse = true;
    if (els.livePulse) els.livePulse.checked = true;
    if (state.livePulseTimer) clearInterval(state.livePulseTimer);
    state.livePulseTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      refreshVisibleCameraImages();
    }, state.livePulseMs);
    updateLivePulseStatus();
  }
  els.livePulse?.addEventListener('change', () => {
    if (els.livePulse.checked) startLivePulse(); else stopLivePulse();
  });
  els.livePulseInterval?.addEventListener('change', () => {
    state.livePulseMs = Number(els.livePulseInterval.value || 30000);
    localStorage.setItem('swemaps.livePulseMs', String(state.livePulseMs));
    if (state.livePulse) startLivePulse(); else updateLivePulseStatus();
  });
  els.refreshVisible?.addEventListener('click', () => { refreshVisibleCameraImages(); });
  els.notifyPerm?.addEventListener('click', async () => {
    if (!('Notification' in window)) { showToast(t('live.notifyUnsupported','Notiser stöds inte i denna webbläsare.')); return; }
    const perm = await Notification.requestPermission();
    showToast(perm === 'granted' ? t('live.notifyGranted','Notiser aktiverade.') : t('live.notifyDenied','Notisbehörighet nekades eller avvisades.'));
    if (perm === 'granted') setupPush();
  });
  els.watchFavs?.addEventListener('change', () => {
    state.watchFavs = !!els.watchFavs.checked;
    localStorage.setItem('swemaps.watchFavs', state.watchFavs ? '1':'0');
    if (state.watchFavs) checkFavoriteAlerts();
    setupBackgroundWatch(state.watchFavs);
  });
  if (els.watchFavs) els.watchFavs.checked = !!state.watchFavs;

  // --- Cloud sync / shared collections (Cloudflare worker) ---
  const SYNC_TOKEN_KEY = 'swemaps.sync.token';
  const SYNC_USER_KEY = 'swemaps.sync.user';
  const WORKER_KEY = 'swemaps.worker';
  let syncToken = localStorage.getItem(SYNC_TOKEN_KEY) || '';
  let syncUser = localStorage.getItem(SYNC_USER_KEY) || '';
  function workerBase() {
    return (els.workerUrl?.value || localStorage.getItem(WORKER_KEY) || '').trim().replace(/\/+$/, '');
  }
  function renderSyncStatus() {
    if (!els.syncStatus) return;
    els.syncStatus.textContent = syncToken
      ? t('sync.loggedIn', `Inloggad som ${syncUser || 'GitHub'}`, { user: syncUser || 'GitHub' })
      : t('sync.loggedOut', 'Ej inloggad');
  }
  // OAuth callback lands with #sync=<token>&user=<login>
  try {
    const hp = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (hp.get('sync')) {
      syncToken = hp.get('sync');
      syncUser = hp.get('user') || '';
      localStorage.setItem(SYNC_TOKEN_KEY, syncToken);
      localStorage.setItem(SYNC_USER_KEY, syncUser);
      history.replaceState(null, '', location.pathname + location.search);
      showToast(t('sync.done', 'Inloggad. Favoriter kan nu synkas.'));
    }
  } catch (_) {}
  if (els.workerUrl) els.workerUrl.value = localStorage.getItem(WORKER_KEY) || '';
  els.workerUrl?.addEventListener('change', () => localStorage.setItem(WORKER_KEY, els.workerUrl.value.trim()));
  renderSyncStatus();

  function mergeFavorites(list) {
    let added = 0;
    for (const f of list || []) {
      if (!f || !f.key) continue;
      if (!state.favorites.some(x => x.key === f.key)) { state.favorites.push(f); added++; }
    }
    saveFavs(); renderFavs(); checkFavoriteAlerts();
    return added;
  }
  async function syncCall(path, opts = {}) {
    const base = workerBase();
    if (!base) { showToast(t('sync.noWorker', 'Ange worker-URL först.')); return null; }
    try {
      const res = await fetch(base + path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...(syncToken ? { Authorization: `Bearer ${syncToken}` } : {}), ...(opts.headers || {}) }
      });
      if (!res.ok) { showToast(t('sync.fail', 'Molnsynken misslyckades.') + ` (${res.status})`); return null; }
      return res.json().catch(() => ({}));
    } catch (e) {
      showToast(t('sync.fail', 'Molnsynken misslyckades.'));
      return null;
    }
  }
  els.ghLogin?.addEventListener('click', () => {
    const base = workerBase();
    if (!base) { showToast(t('sync.noWorker', 'Ange worker-URL först.')); return; }
    window.open(base + '/auth/github', '_blank', 'noopener');
  });
  els.syncUpload?.addEventListener('click', async () => {
    if (!syncToken) { showToast(t('sync.needLogin', 'Logga in först.')); return; }
    const r = await syncCall('/api/favorites', { method: 'PUT', body: JSON.stringify({ favorites: state.favorites }) });
    if (r) showToast(t('sync.uploaded', 'Favoriter sparade i molnet.'));
  });
  els.syncDownload?.addEventListener('click', async () => {
    if (!syncToken) { showToast(t('sync.needLogin', 'Logga in först.')); return; }
    const r = await syncCall('/api/favorites');
    if (r && Array.isArray(r.favorites)) showToast(t('sync.downloaded', 'Hämtade {n} favoriter.', { n: mergeFavorites(r.favorites) }));
  });
  els.collectionShare?.addEventListener('click', async () => {
    if (!state.favorites.length) { showToast(t('fav.none', 'Inga favoriter ännu.')); return; }
    const r = await syncCall('/api/collections', { method: 'POST', body: JSON.stringify({ name: 'SweMaps-samling', cams: state.favorites }) });
    if (r && r.id) prompt(t('sync.shareCode', 'Dela denna kod:'), r.id);
  });
  els.collectionOpen?.addEventListener('click', async () => {
    const id = prompt(t('sync.openCode', 'Ange samlingskod:'));
    if (!id) return;
    const r = await syncCall('/api/collections?id=' + encodeURIComponent(id.trim()));
    if (r && Array.isArray(r.cams)) showToast(t('sync.downloaded', 'Hämtade {n} favoriter.', { n: mergeFavorites(r.cams) }));
  });

  // Background health watch: let the service worker check favorites periodically.
  async function setupBackgroundWatch(on) {
    try {
      const reg = await navigator.serviceWorker?.ready;
      if (!reg) return;
      reg.active?.postMessage({ type: 'set-watch-favs', favs: state.favorites.map(f => ({ id: String(f.id || (f.key || '').split(':').slice(1).join(':')), name: f.name || '' })) });
      if ('periodicSync' in reg) {
        try {
          if (on) await reg.periodicSync.register('swemaps-health', { minInterval: 6 * 60 * 60 * 1000 });
          else await reg.periodicSync.unregister('swemaps-health');
        } catch (_) {}
      }
    } catch (_) {}
  }
  async function setupPush() {
    try {
      const vapid = document.querySelector('meta[name="swemaps-vapid"]')?.content;
      if (!vapid || !workerBase() || !('PushManager' in window)) return;
      const reg = await navigator.serviceWorker?.ready;
      if (!reg) return;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(vapid.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0)) });
      const favIds = state.favorites.map(f => String(f.id || (f.key || '').split(':').slice(1).join(':')));
      await fetch(workerBase() + '/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...sub.toJSON(), favIds }) });
    } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.livePulse) updateLivePulseStatus(); });
  function openShortcuts(open) {
    if (!els.shortcutsModal) return;
    els.shortcutsModal.classList.toggle('hidden', !open);
    els.shortcutsModal.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  els.shortcutsBtn?.addEventListener('click', () => openShortcuts(true));
  els.shortcutsClose?.addEventListener('click', () => openShortcuts(false));
  els.shortcutsModal?.addEventListener('click', (e) => { if (e.target === els.shortcutsModal) openShortcuts(false); });

  // Favorites export/import
  els.exportFavs?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.favorites, null, 2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'swemaps-favoriter.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(t('fav.exported','Favoriter exporterade.'));
  });
  els.importFavsBtn?.addEventListener('click', () => els.importFavs?.click());
  els.importFavs?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data)) throw new Error('Ogiltigt format');
      const byKey = new Map(state.favorites.map(x => [x.key, x]));
      for (const it of data) { if (it && it.key) byKey.set(it.key, it); }
      state.favorites = [...byKey.values()].slice(0, 500);
      saveFavs(); renderFavs(); rerenderAll();
      showToast(t('fav.imported','Favoriter importerade.'));
    } catch (err) { log('Kunde inte importera favoriter: ' + err.message, 'error'); showToast(t('fav.importFail','Import misslyckades.')); }
    e.target.value = '';
  });

  // Onboarding
  function openOnboarding(open) {
    if (!els.onboardingModal) return;
    els.onboardingModal.classList.toggle('hidden', !open);
    els.onboardingModal.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  els.onboardingClose?.addEventListener('click', () => { localStorage.setItem('swemaps.onboarded','1'); openOnboarding(false); });
  els.onboardingModal?.addEventListener('click', (e) => { if (e.target === els.onboardingModal) { localStorage.setItem('swemaps.onboarded','1'); openOnboarding(false); } });
  if (!localStorage.getItem('swemaps.onboarded')) { setTimeout(() => openOnboarding(true), 600); }

  document.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    const sidebarEl = document.getElementById('sidebar');
    const backdropEl = document.getElementById('sidebar-backdrop');
    const drawerOpen = !!sidebarEl?.classList.contains('open');
    const setDrawerSafe = (open) => { sidebarEl?.classList.toggle('open', !!open); backdropEl?.classList.toggle('open', !!open); };
    if (e.key === 'Escape') {
      if (els.whatsNewModal && !els.whatsNewModal.classList.contains('hidden')) { els.whatsNewModal.classList.add('hidden'); els.whatsNewModal.setAttribute('aria-hidden','true'); localStorage.setItem('swemaps.whatsnew.'+APP_VERSION,'1'); return; }
      if (els.onboardingModal && !els.onboardingModal.classList.contains('hidden')) { localStorage.setItem('swemaps.onboarded','1'); els.onboardingModal.classList.add('hidden'); return; }
      if (els.shortcutsModal && !els.shortcutsModal.classList.contains('hidden')) { openShortcuts(false); return; }
      const iv = document.getElementById('img-viewer'); if (iv && !iv.classList.contains('hidden')) { closeImageViewer(); return; }
      if (els.multiView && !els.multiView.classList.contains('hidden')) { els.multiView.classList.add('hidden'); closeFullscreen(); return; }
      if (drawerOpen) { setDrawerSafe(false); return; }
    }
    if (typing) return;
    const k = e.key.toLowerCase();
    if (k === '/') { e.preventDefault(); (els.globalSearch || els.search)?.focus(); }
    else if (k === 't') { applyTheme(!state.dark); showToast(state.dark ? t('toolbar.theme.darkOn','Mörkt läge på') : t('toolbar.theme.lightOn','Ljust läge på')); }
    else if (k === 's') { e.preventDefault(); els.shareLink?.click(); }
    else if (k === 'r') { randomVisibleCamera(); }
    else if (k === 'f') { if (window.innerWidth <= 900) setDrawerSafe(!drawerOpen); else (els.globalSearch||els.search)?.focus(); }
    else if (k === '?') { openShortcuts(els.shortcutsModal?.classList.contains('hidden')); }
  });

  // Share
  els.shareLink?.addEventListener('click', async () => {
    writePermalink();
    const url = location.href;
    try { await navigator.clipboard.writeText(url); log('Länk kopierad till urklipp.', 'ok'); showToast(t('msg.copiedLink','Länk kopierad!')); }
    catch (_) { prompt(t('msg.copyLinkPrompt','Kopiera länken:'), url); }
  });

  // Stats
  function renderStats() {
    if (!els.statsContent) return;
    const allWeb = [...state.webcams, ...state.windyWebcams];
    const total = state.traffic.length + state.safety.length + allWeb.length;
    const favs = state.favorites.length;
    const okCount = Object.values(state.health || {}).filter(v => v && v.ok).length;
    const down = Object.values(state.health || {}).filter(v => v && v.ok === false).length;
    const unstable = Object.values(state.health || {}).filter(v => v && v.ok && v.stability === 'unstable').length;
    const byLan = state.selectedLans.has('__all__') ? t('stats.allCounties','Alla') : [...state.selectedLans].length;
    els.statsContent.innerHTML = [
      [t('stats.total','Totalt'), total], [t('stats.traffic','Trafik'), state.traffic.length], [t('stats.safety','Säkerhet'), state.safety.length], [t('stats.web','Webb'), allWeb.length],
      [t('stats.favorites','Favoriter'), favs], [t('popup.responds','Svarar'), okCount], [t('health.unstable','Instabil'), unstable], [t('health.down','Nere'), down], [t('stats.selectedCounties','Valda län'), byLan]
    ].map(([k,v]) => `<div class="stat-card"><strong>${escapeHtml(String(v))}</strong><span>${escapeHtml(k)}</span></div>`).join('');
  }
  els.statsToggle?.addEventListener('click', () => {
    els.statsPanel?.classList.toggle('hidden');
    if (!els.statsPanel?.classList.contains('hidden')) renderStats();
  });

  function setSearch(val) {
    state.search = val || '';
    if (els.search && els.search.value !== state.search) els.search.value = state.search;
    if (els.globalSearch && els.globalSearch.value !== state.search) els.globalSearch.value = state.search;
    renderTraffic(); renderSafety(); renderWebcams();
    const t = Number(els.countTraffic.textContent||0), sc = Number(els.countSafety.textContent||0), w = Number(els.countWebcam.textContent||0);
    updateHud(t,sc,w); updateSearchMeta(t+sc+w); schedulePermalink();
  }
  els.search.addEventListener('input', debounce((e) => setSearch(e.target.value || ''), 200));
  els.globalSearch?.addEventListener('input', debounce((e) => setSearch(e.target.value || ''), 200));

  // --- County events ---
  function updateHud(tCount, sCount, wCount) {
    const t = tCount ?? 0, s = sCount ?? 0, w = wCount ?? 0;
    if (els.hudTraffic) els.hudTraffic.textContent = String(t);
    if (els.hudSafety) els.hudSafety.textContent = String(s);
    if (els.hudWebcam) els.hudWebcam.textContent = String(w);
    if (els.hudTotal) els.hudTotal.textContent = String(t + s + w);
  }
  function updateSearchMeta(totalShown) {
    if (!els.searchMeta) return;
    const q = (state.search || '').trim();
    const parts = [];
    parts.push(`<strong>${escapeHtml(t('search.metaCount','{n} kameror i vy',{n:totalShown}))}</strong>`);
    if (q) parts.push(t('search.metaFor','för "{q}"',{q:`<strong>${escapeHtml(q)}</strong>`}));
    if (state.hideBroken) parts.push(t('search.metaBrokenHidden','trasiga dolda'));
    if (state.onlyImage) parts.push(t('search.metaImageOnly','bara bild'));
    if (state.onlyFavs) parts.push(t('search.metaFavsOnly','favoriter'));
    els.searchMeta.innerHTML = parts.join(' · ');
  }
  function rerenderAll() {
    renderLanButtons();
    if (state.hutsOn && state.hutsLoaded) renderHuts();
    const t = renderTraffic();
    const s = renderSafety();
    const w = renderWebcams();
    const total = (t||0)+(s||0)+(w||0);
    updateHud(t,s,w);
    updateSearchMeta(total);
    if (!els.explorer?.classList.contains('hidden')) renderExplorer();
    schedulePermalink();
    if (els.statsPanel && !els.statsPanel.classList.contains('hidden')) renderStats();
  }
  async function selectLansAndLoad(next) {
    state.selectedLans = next;
    const ids = next.has('__all__') ? ['all'] : [...next];
    await ensureLanData(ids);
    rerenderAll();
  }
  els.lanAll?.addEventListener('click', async () => { await selectLansAndLoad(new Set(['__all__'])); fitToVisible(); });
  els.lanNone?.addEventListener('click', async () => { await selectLansAndLoad(new Set(['skane'])); fitToVisible(); });
  els.lanList?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.lan-btn');
    if (!btn) return;
    const lan = btn.getAttribute('data-lan');
    let next = state.selectedLans.has('__all__') ? new Set(LANS.map(l => l.id)) : new Set(state.selectedLans);
    if (next.has(lan)) next.delete(lan); else next.add(lan);
    if (next.size === 0) next = new Set(['skane']);
    if (next.size === LANS.length) next = new Set(['__all__']);
    await selectLansAndLoad(next);
  });
  els.lanBanner?.addEventListener('click', async () => { await selectLansAndLoad(new Set(['__all__'])); fitToVisible(); });

  // --- Favorites events ---
  els.clearFavs?.addEventListener('click', () => { state.favorites=[]; saveFavs(); renderFavs(); checkFavoriteAlerts(); });
  els.clearRecents?.addEventListener('click', () => { state.recents=[]; saveRecents(); renderRecents(); });

  // Offline pre-cache: favorite images + selected county chunks via the service worker.
  function cacheForOffline(urls) {
    const ctrl = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!ctrl) { showToast(t('fav.offlineUnavailable','Offline-cache kräver att appen körs som installerad PWA.')); return false; }
    ctrl.postMessage({ type: 'cache-urls', urls: [...new Set(urls.filter(Boolean))] });
    return true;
  }
  els.offlineFavs?.addEventListener('click', () => {
    const urls = state.favorites.map(f => f.url).filter(Boolean);
    const lans = [...state.selectedLans].filter(l => l !== 'all');
    if (!lans.length) urls.push('./data/trafikverket-cameras.json', './data/osm-webcams.json');
    else for (const l of lans) urls.push(`./data/lan/${l}.json`);
    if (cacheForOffline(urls)) showToast(t('fav.offlineSaved','Sparade {n} objekt för offline.', { n: urls.length }));
  });
  els.clearBrokenFavs?.addEventListener('click', () => {
    const before = state.favorites.length;
    state.favorites = state.favorites.filter(f => {
      const id = f.id || (f.key||'').split(':').slice(1).join(':');
      const h = state.health[id];
      return !(h && h.ok === false);
    });
    const removed = before - state.favorites.length;
    saveFavs(); renderFavs(); checkFavoriteAlerts();
    showToast(removed ? t('msg.removedBrokenFavs','Tog bort {n} trasig(a) favorit(er).',{n:removed}) : t('msg.noBrokenFavs','Inga trasiga favoriter.'));
  });
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-fav-open]');
    if (open) { focusCamByKey(open.getAttribute('data-fav-open')); return; }
    const rem = e.target.closest('[data-fav-remove]');
    if (rem) { const k=rem.getAttribute('data-fav-remove'); state.favorites=state.favorites.filter(f=>f.key!==k); saveFavs(); renderFavs(); return; }
    const tog = e.target.closest('[data-fav-toggle]');
    if (tog) {
      const key=tog.getAttribute('data-fav-toggle');
      const name=tog.getAttribute('data-fav-name') || t('common.camera','Kamera');
      const kind=key.split(':')[0]; const id=key.split(':').slice(1).join(':');
      toggleFav({kind,id,name});
      tog.textContent = isFav({kind,id,name}) ? '★ Favorit' : '☆ Favorit';
    }
  });
  map.on('popupopen', (e) => {
    const el = e.popup?.getElement();
    if (el && !el.querySelector('.swemaps-popup-close')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swemaps-popup-close';
      btn.setAttribute('aria-label', t('common.close', 'Close'));
      btn.textContent = '✕';
      btn.addEventListener('click', () => e.popup && e.popup.close());
      el.appendChild(btn);
    }
    const tog = el?.querySelector('[data-fav-toggle]');
    if (tog) {
      const key=tog.getAttribute('data-fav-toggle'); const kind=key.split(':')[0]; const id=key.split(':').slice(1).join(':');
      const name=tog.getAttribute('data-fav-name')||t('common.camera','Kamera');
      addRecent({kind,id,name});
      tog.textContent = isFav({kind,id,name}) ? '★ Favorit' : '☆ Favorit';
    }
  });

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

  // --- Mobile drawer / near me ---
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const menuToggle = document.getElementById('menu-toggle');
  function setDrawer(open) {
    sidebar?.classList.toggle('open', !!open);
    sidebarBackdrop?.classList.toggle('open', !!open);
  }
  menuToggle?.addEventListener('click', () => setDrawer(!sidebar?.classList.contains('open')));
  sidebarBackdrop?.addEventListener('click', () => setDrawer(false));
  map.on('click', () => { if (window.innerWidth <= 900) setDrawer(false); });

  // Map "Nära mig" button delegates to the sidebar handler (sets userPos +
  // radius and re-renders). Previously both buttons shared id="near-me", so
  // getElementById only ever wired the sidebar button.
  document.getElementById('near-me-map')?.addEventListener('click', () => {
    if (els.nearMe) { els.nearMe.click(); return; }
    if (!navigator.geolocation) { log('Geolokalisering stöds inte i din webbläsare.', 'error'); return; }
    log('Hämtar din position...', 'info');
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      map.setView([latitude, longitude], 12);
      L.circleMarker([latitude, longitude], { radius: 8, color: '#1f6feb', fillColor: '#4ea1ff', fillOpacity: 0.9 }).addTo(map).bindPopup(t('near.youAreHere','Du är här')).openPopup();
      log('Visar kameror nära din position.', 'ok');
    }, (err) => {
      log(`Kunde inte hämta position: ${err.message || err}`, 'error');
    }, { enableHighAccuracy: true, timeout: 10000 });
  });

  // --- Init ---
  function readPermalink() {
    try {
      const p = new URLSearchParams(location.search);
      const lat = Number(p.get('lat')), lon = Number(p.get('lon')), z = Number(p.get('z'));
      if (Number.isFinite(lat) && Number.isFinite(lon)) state._initView = { lat, lon, z: Number.isFinite(z) ? z : 10 };
      const lan = p.get('lan');
      if (lan) {
        if (lan === 'all') state.selectedLans = new Set(['all']);
        else state.selectedLans = new Set(lan.split(',').map(s=>s.trim()).filter(Boolean));
      }
      const q = p.get('q'); if (q) { state.search = q; if (els.search) els.search.value = q; if (els.globalSearch) els.globalSearch.value = q; }
      if (p.get('img') === '1') { state.onlyImage = true; if (els.onlyImage) els.onlyImage.checked = true; }
      if (p.get('favs') === '1') { state.onlyFavs = true; if (els.onlyFavs) els.onlyFavs.checked = true; }
      if (p.get('broken') === '1') { state.hideBroken = true; if (els.hideBroken) els.hideBroken.checked = true; }
      else if (p.get('broken') === '0') { state.hideBroken = false; if (els.hideBroken) els.hideBroken.checked = false; }
      const src = p.get('src'); if (src) { state.sourceFilter = src; }
      const cat = p.get('cat'); if (cat) { state.categoryFilter = cat; if (els.categoryFilter) els.categoryFilter.value = cat; }
      const r = Number(p.get('r')); if (Number.isFinite(r) && r > 0) { state.radiusKm = r; if (els.radiusFilter) els.radiusFilter.value = String(r); }
      if (p.get('huts') === '1') state.hutsOn = true;
      else if (p.get('huts') === '0') state.hutsOn = false;
      const cam = p.get('cam'); if (cam) state.focusCam = cam;
      const lang = p.get('lang'); if (['sv','en','de','no','fi'].includes(lang)) { state.lang = lang; applyLang(); }
      const layers = p.get('layers');
      if (layers && els.toggleTraffic && els.toggleSafety && els.toggleWebcam) {
        els.toggleTraffic.checked = layers.includes('t');
        els.toggleSafety.checked = layers.includes('s');
        els.toggleWebcam.checked = layers.includes('w');
      }
      const st = p.get('style');
      if (st) { state.mapStyle = st; if (els.basemapSelect) els.basemapSelect.value = st; try { applyBaseLayer(); } catch (_) {} }
    } catch (_) {}
  }
  let _plinkTimer = null;
  function writePermalink() {
    try {
      const c = map.getCenter();
      const p = new URLSearchParams();
      p.set('lat', c.lat.toFixed(5));
      p.set('lon', c.lng.toFixed(5));
      p.set('z', String(map.getZoom()));
      p.set('lan', state.selectedLans.has('all') ? 'all' : [...state.selectedLans].join(','));
      if (state.search) p.set('q', state.search);
      if (state.onlyImage) p.set('img', '1');
      if (state.onlyFavs) p.set('favs', '1');
      if (state.hideBroken) p.set('broken', '1');
      if (state.sourceFilter) p.set('src', state.sourceFilter);
      if (state.categoryFilter) p.set('cat', state.categoryFilter);
      if (state.radiusKm > 0) p.set('r', String(state.radiusKm));
      if (!state.hutsOn) p.set('huts', '0');
      if (state.lang !== 'sv') p.set('lang', state.lang);
      if (els.toggleTraffic && els.toggleSafety && els.toggleWebcam) {
        p.set('layers', (els.toggleTraffic.checked ? 't' : '') + (els.toggleSafety.checked ? 's' : '') + (els.toggleWebcam.checked ? 'w' : ''));
      }
      if (state.mapStyle && state.mapStyle !== 'auto') p.set('style', state.mapStyle);
      const url = `${location.pathname}?${p.toString()}`;
      history.replaceState(null, '', url);
    } catch (_) {}
  }
  function schedulePermalink() { clearTimeout(schedulePermalink._t); schedulePermalink._t = setTimeout(writePermalink, 400); }
  map.on('moveend', () => { clearTimeout(schedulePermalink._rt); schedulePermalink._rt = setTimeout(rerenderAll, 150); });

  async function init() {
    setOverlay(true, t('overlay.loadingCameras','Laddar kameror...'));
    const saved = localStorage.getItem(STORAGE_KEY);
    const savedWindy = localStorage.getItem(STORAGE_KEY_WINDY);
    const savedProxy = localStorage.getItem(STORAGE_KEY_PROXY);
    if (saved) els.apiKey.value = saved;
    if (savedWindy && els.windyKey) els.windyKey.value = savedWindy;
    if (savedProxy && els.imgProxy) els.imgProxy.value = savedProxy;

    readPermalink();
    if (els.hideBroken) els.hideBroken.checked = state.hideBroken;
    loadFavs(); loadRecents(); renderFavs(); renderRecents();
    updateLayerVisibility();
    if (els.basemapSelect) els.basemapSelect.value = state.mapStyle || 'auto';
    if (els.livePulseInterval) els.livePulseInterval.value = String(state.livePulseMs || 30000);
    updateLivePulseStatus();
    if (els.toggleHuts) els.toggleHuts.checked = !!state.hutsOn;
    if (state.hutsOn) {
      els.hudHutsPill?.classList.remove('hidden');
      const bootHuts = () => { loadHuts().then(renderHuts); hutCluster.addTo(map); };
      if ('requestIdleCallback' in window) requestIdleCallback(bootHuts, { timeout: 3000 });
      else setTimeout(bootHuts, 900);
    }

    const tasks = [loadWebcams(), loadStaticWebcams(), loadStaticTraffic(), loadStaticSafety(), loadHealth()];
    if (saved) tasks.push(loadTraffic());
    if (savedWindy) tasks.push(loadWindyWebcams());
    if (!saved) {
      log('Ingen Trafikverket-nyckel sparad. Visar inbyggda kameror om de finns, annars lägg in en gratis nyckel för live-data.', 'info');
    }

    await Promise.allSettled(tasks);
    rerenderAll();
    if (state._initView) map.setView([state._initView.lat, state._initView.lon], state._initView.z);
    if (state.sourceFilter && els.sourceFilter) { els.sourceFilter.value = state.sourceFilter; renderWebcams(); renderLanButtons(); }
        setOverlay(false);
    writePermalink();
    if (state.focusCam) {
      const [kind, ...rest] = String(state.focusCam).split(':');
      const id = rest.join(':');
      let target = null;
      if (kind === 'traffic') target = state.traffic.find(c => String(c.Id) === id);
      else if (kind === 'safety') target = state.safety.find(c => String(c.Id) === id);
      else if (kind === 'webcam') target = state.webcams.find(c => String(c.id) === id) || state.windyWebcams.find(c => String(c.id) === id);
      if (target) {
        const pos = kind === 'webcam' ? {lat: target.lat, lon: target.lon} : parseWGS84(target.Geometry?.WGS84);
        if (pos) {
          log(`Fokuserar kamera: ${id}`, 'info');
          setTimeout(() => focusCamPos(pos.lat, pos.lon, kind, id), 600);
        } else log(`Kameralänk hittades men saknar position: ${id}`, 'error');
      } else {
        log(`Kameralänk hittades inte: ${state.focusCam}`, 'error');
      }
    }
    log('Klar. Skåne visas först - klicka på län för att ladda fler kameror.', 'ok');
  }

  init();
})();
