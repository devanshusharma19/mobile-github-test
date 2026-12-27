/* Incredible India Travel Atlas — 8 States, Dynamic Themes, Real Road Routing (OSRM),
   Rotating Car/Bus, Road/Bus Itineraries, Veg/Non-Veg Food Stops, Hide Map Mode & PDF Export */

(function () {
  'use strict';

  const DEFAULT_STATE_ID = 'kerala';

  function resolveInitialStateId() {
    const hashId = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (hashId && INDIA_STATES[hashId]) return hashId;
    try {
      const saved = window.localStorage.getItem('indiaAtlasState');
      if (saved && INDIA_STATES[saved]) return saved;
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }
    return DEFAULT_STATE_ID;
  }

  const state = {
    activeStateId: resolveInitialStateId(),
    category: 'all',
    search: '',
    selectedId: null,
    tierFilter: 'all',
    modeFilter: 'all', // 'all' | 'road' | 'bus'
    foodPlaceFilter: 'all',
    stayTierFilter: 'all',
    stayPlaceFilter: 'all',
    activeItineraryId: null,
    activeDayIndex: -1,
    customRouteStops: [],
    mapHidden: false,
    layerIndex: 0,
    sheetMode: 'normal',
    isAnimating: false,
    animFrame: null,
    routeRequestSeq: 0,
  };

  function getCurrentState() {
    return INDIA_STATES[state.activeStateId] || INDIA_STATES[DEFAULT_STATE_ID];
  }

  let placesById = Object.fromEntries(getCurrentState().places.map((p) => [p.id, p]));
  const roadCache = new Map();

  // ---- Map Initialization ----
  const map = L.map('map', {
    center: [10.42, 76.28],
    zoom: 7,
    minZoom: 5,
    maxZoom: 16,
    zoomControl: false,
    scrollWheelZoom: true,
  });
  L.control.zoom({ position: 'bottomleft' }).addTo(map);

  const tileLayers = [
    {
      label: 'Map',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Tiles &copy; Esri &mdash; OpenStreetMap contributors', maxZoom: 18 }
      ),
    },
    {
      label: 'Satellite',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Tiles &copy; Esri', maxZoom: 18 }
      ),
    },
    {
      label: 'Street',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Tiles &copy; Esri', maxZoom: 18 }
      ),
    },
  ];
  tileLayers[0].layer.addTo(map);

  let stateBoundaryLayer = null;
  function renderStateBoundary(st) {
    if (stateBoundaryLayer) {
      map.removeLayer(stateBoundaryLayer);
      stateBoundaryLayer = null;
    }
    stateBoundaryLayer = L.polygon(st.boundary, {
      color: st.theme['--emerald-800'] || '#1b5e4a',
      weight: 2,
      opacity: 0.45,
      fillColor: st.theme['--emerald-600'] || '#2b7a60',
      fillOpacity: 0.06,
      dashArray: '5 6',
      interactive: false,
    }).addTo(map);
  }
  renderStateBoundary(getCurrentState());

  const markersLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  let vehicleMarker = null;

  // ---- DOM Refs ----
  const appShell = document.getElementById('appShell');
  const brandTitle = document.getElementById('brandTitle');
  const brandSubtitle = document.getElementById('brandSubtitle');
  const stateSelect = document.getElementById('stateSelect');
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  const foodHeroImg = document.getElementById('foodHeroImg');
  const foodHeroTitle = document.getElementById('foodHeroTitle');
  const foodHeroSub = document.getElementById('foodHeroSub');
  const toggleMapBtn = document.getElementById('toggleMapBtn');
  const toggleMapLabel = document.getElementById('toggleMapLabel');
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const categoryChips = document.getElementById('categoryChips');
  const placesList = document.getElementById('placesList');
  const placeCount = document.getElementById('placeCount');
  const tripCount = document.getElementById('tripCount');
  const itineraryFilters = document.getElementById('itineraryFilters');
  const modeChips = document.getElementById('modeChips');
  const durationChips = document.getElementById('durationChips');
  const itinerariesList = document.getElementById('itinerariesList');
  const activeItineraryBox = document.getElementById('activeItineraryBox');
  const foodPlaceFilter = document.getElementById('foodPlaceFilter');
  const foodList = document.getElementById('foodList');
  const stayHeroImg = document.getElementById('stayHeroImg');
  const stayHeroTitle = document.getElementById('stayHeroTitle');
  const stayHeroSub = document.getElementById('stayHeroSub');
  const stayTierChips = document.getElementById('stayTierChips');
  const stayPlaceFilter = document.getElementById('stayPlaceFilter');
  const staysList = document.getElementById('staysList');
  const detailContent = document.getElementById('detailContent');
  const routeFrom = document.getElementById('routeFrom');
  const routeTo = document.getElementById('routeTo');
  const swapRouteBtn = document.getElementById('swapRouteBtn');
  const plotCustomRouteBtn = document.getElementById('plotCustomRouteBtn');
  const clearRouteBtn = document.getElementById('clearRouteBtn');
  const fitAllBtn = document.getElementById('fitAllBtn');
  const layerToggleBtn = document.getElementById('layerToggleBtn');
  const layerLabel = document.getElementById('layerLabel');
  const routeBanner = document.getElementById('routeBanner');
  const routeBannerTitle = document.getElementById('routeBannerTitle');
  const routeDayLabel = document.getElementById('routeDayLabel');
  const routeModeBadge = document.getElementById('routeModeBadge');
  const routeDistance = document.getElementById('routeDistance');
  const routeTime = document.getElementById('routeTime');
  const routeStops = document.getElementById('routeStops');
  const dayNavControls = document.getElementById('dayNavControls');
  const prevDayBtn = document.getElementById('prevDayBtn');
  const allDaysBtn = document.getElementById('allDaysBtn');
  const nextDayBtn = document.getElementById('nextDayBtn');
  const playRouteBtn = document.getElementById('playRouteBtn');
  const openGmapsRoute = document.getElementById('openGmapsRoute');
  const closeRouteBanner = document.getElementById('closeRouteBanner');
  const sidePanel = document.getElementById('sidePanel');
  const sheetToggle = document.getElementById('sheetToggle');
  const panelScroll = document.getElementById('panelScroll');
  const mapLegend = document.getElementById('mapLegend');
  const printReport = document.getElementById('printReport');

  // ---- Utilities ----
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDuration(minutes) {
    const m = Math.round(minutes);
    if (m <= 0) return 'Local explore';
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    if (hrs === 0) return `${rem} min`;
    if (rem === 0) return `${hrs} hr`;
    return `${hrs}h ${rem}m`;
  }

  function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const s =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function estimateRoadStats(stops, travelMode = 'road') {
    if (stops.length < 2) return { km: 0, mins: 0, hoursText: 'Local explore' };
    let totalKm = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const straight = haversineKm(stops[i], stops[i + 1]);
      const hilly = stops[i].category === 'hills' || stops[i + 1].category === 'hills';
      totalKm += straight * (hilly ? 1.45 : 1.3);
    }
    const km = Math.round(totalKm);
    const avgKmh = travelMode === 'bus' ? 35 : 42;
    const mins = Math.round((km / avgKmh) * 60);
    return { km, mins, hoursText: formatDuration(mins) };
  }

  // Fallback smooth path if OSRM is unreachable
  function buildFallbackPath(stops, flipOffset = 0) {
    if (stops.length === 1) return [[stops[0].lat, stops[0].lng]];
    const pts = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      const steps = 18;
      const dx = b.lng - a.lng;
      const dy = b.lat - a.lat;
      const dist = Math.hypot(dx, dy);
      const curveOffset = Math.min(dist * 0.14, 0.12) * ((i + flipOffset) % 2 === 0 ? 1 : -1);
      const mx = (a.lng + b.lng) / 2 - (dy / (dist || 1)) * curveOffset;
      const my = (a.lat + b.lat) / 2 + (dx / (dist || 1)) * curveOffset;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        pts.push([
          (1 - t) * (1 - t) * a.lat + 2 * (1 - t) * t * my + t * t * b.lat,
          (1 - t) * (1 - t) * a.lng + 2 * (1 - t) * t * mx + t * t * b.lng,
        ]);
      }
    }
    const last = stops[stops.length - 1];
    pts.push([last.lat, last.lng]);
    return pts;
  }

  // Fetch REAL Kerala highway/ghat road coordinates via free OSRM routing API (cached)
  async function fetchRealRoadRoute(stops, flipOffset = 0) {
    if (stops.length < 2) {
      return { pts: [[stops[0].lat, stops[0].lng]], km: 0, mins: 0, isReal: false };
    }

    const cacheKey = stops.map((s) => s.id).join('->');
    if (roadCache.has(cacheKey)) {
      return roadCache.get(cacheKey);
    }

    const coords = stops.map((s) => `${s.lng},${s.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.code !== 'Ok' || !data.routes?.length) throw new Error('No route');

      const route = data.routes[0];
      const rawCoords = route.geometry.coordinates; // [lng, lat]
      // Lightly downsample huge tracks (>380 pts) while preserving every road bend
      const stride = rawCoords.length > 380 ? Math.ceil(rawCoords.length / 340) : 1;
      const pts = [];
      for (let i = 0; i < rawCoords.length; i += stride) {
        pts.push([rawCoords[i][1], rawCoords[i][0]]);
      }
      const last = rawCoords[rawCoords.length - 1];
      if (pts[pts.length - 1][0] !== last[1] || pts[pts.length - 1][1] !== last[0]) {
        pts.push([last[1], last[0]]);
      }

      const result = {
        pts,
        km: Math.round(route.distance / 1000),
        mins: Math.round((route.duration / 60) * 1.15), // realistic Kerala highway/ghat buffer
        isReal: true,
      };
      roadCache.set(cacheKey, result);
      return result;
    } catch (_) {
      clearTimeout(timeoutId);
      const est = estimateRoadStats(stops, 'road');
      return {
        pts: buildFallbackPath(stops, flipOffset),
        km: est.km,
        mins: est.mins,
        isReal: false,
      };
    }
  }

  // Compute compass bearing (degrees, 0 = North, 90 = East) so the vehicle points down the road
  function computeBearing(p1, p2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const toDeg = (r) => (r * 180) / Math.PI;
    const lat1 = toRad(p1[0]);
    const lat2 = toRad(p2[0]);
    const dLng = toRad(p2[1] - p1[1]);
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function lerpAngle(a, b, t) {
    const diff = ((b - a + 540) % 360) - 180;
    return a + diff * t;
  }

  // Directional top-down SVG Car & Bus icons facing North (0°) themed to active state
  function getVehicleSvg(mode) {
    const th = getCurrentState().theme;
    const dark = th['--emerald-950'] || '#0c2b22';
    const primary = th['--emerald-900'] || '#144536';
    const gold = th['--gold-500'] || '#f5b942';
    const goldLight = th['--gold-200'] || '#f2dfb7';

    if (mode === 'bus') {
      return `
        <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="10" y="3" width="16" height="30" rx="5" fill="${primary}" stroke="${goldLight}" stroke-width="2"/>
          <rect x="12" y="6" width="12" height="5" rx="2" fill="#8fd3c8"/>
          <rect x="13" y="13.5" width="10" height="5" rx="1.5" fill="${gold}" fill-opacity="0.95"/>
          <rect x="13" y="20.5" width="10" height="5" rx="1.5" fill="${gold}" fill-opacity="0.72"/>
          <rect x="12" y="27.5" width="12" height="3" rx="1" fill="#8fd3c8" fill-opacity="0.75"/>
          <circle cx="13" cy="3.5" r="1.4" fill="#fff7b2"/>
          <circle cx="23" cy="3.5" r="1.4" fill="#fff7b2"/>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M18 3C13.5 3 11 5.8 10.6 9.5L10 24.5C10 28.5 12.6 32.2 18 32.2C23.4 32.2 26 28.5 26 24.5L25.4 9.5C25 5.8 22.5 3 18 3Z" fill="${gold}" stroke="${dark}" stroke-width="2"/>
        <path d="M12.7 11.5C14.2 10.4 21.8 10.4 23.3 11.5L22.5 16.2H13.5L12.7 11.5Z" fill="${dark}"/>
        <rect x="13.4" y="17.2" width="9.2" height="6.8" rx="1.8" fill="${primary}"/>
        <path d="M13.5 25.2H22.5L21.9 28.4C20.2 29.2 15.8 29.2 14.1 28.4L13.5 25.2Z" fill="${dark}"/>
        <circle cx="13" cy="4.8" r="1.5" fill="#fffef0"/>
        <circle cx="23" cy="4.8" r="1.5" fill="#fffef0"/>
      </svg>`;
  }

  function buildGmapsRouteUrl(stops) {
    const st = getCurrentState();
    if (stops.length === 1) return buildGmapsSearchUrl(`${stops[0].name}, ${st.name}, India`);
    const origin = `${stops[0].lat},${stops[0].lng}`;
    const dest = `${stops[stops.length - 1].lat},${stops[stops.length - 1].lng}`;
    const mid = stops
      .slice(1, -1)
      .slice(0, 8)
      .map((s) => `${s.lat},${s.lng}`)
      .join('|');
    let url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`;
    if (mid) url += `&waypoints=${encodeURIComponent(mid)}`;
    return url;
  }

  function buildGmapsSearchUrl(query) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  function getUniqueStopsFromItinerary(itin) {
    const seen = new Set();
    const out = [];
    itin.days.forEach((d) => {
      d.stops.forEach((id) => {
        if (!seen.has(id) && placesById[id]) {
          seen.add(id);
          out.push(placesById[id]);
        }
      });
    });
    return out;
  }

  function getActiveItinerary() {
    const st = getCurrentState();
    return state.activeItineraryId
      ? st.itineraries.find((i) => i.id === state.activeItineraryId) || null
      : null;
  }

  function getActiveDisplayedStops() {
    const itin = getActiveItinerary();
    if (itin) {
      if (state.activeDayIndex >= 0 && itin.days[state.activeDayIndex]) {
        return itin.days[state.activeDayIndex].stops.map((id) => placesById[id]).filter(Boolean);
      }
      return getUniqueStopsFromItinerary(itin);
    }
    return state.customRouteStops;
  }

  function isMobile() {
    return window.innerWidth < 768;
  }

  function setSheetMode(mode) {
    if (!isMobile() || state.mapHidden) return;
    state.sheetMode = mode;
    sidePanel.classList.toggle('collapsed', mode === 'collapsed');
    sidePanel.classList.toggle('expanded', mode === 'expanded');
    sheetToggle.setAttribute('aria-expanded', mode !== 'collapsed' ? 'true' : 'false');
    setTimeout(() => map.invalidateSize(), 360);
  }

  function toggleMapVisibility(forceHidden) {
    const nextHidden = typeof forceHidden === 'boolean' ? forceHidden : !state.mapHidden;
    state.mapHidden = nextHidden;
    appShell.classList.toggle('map-hidden', nextHidden);
    toggleMapBtn.classList.toggle('active', nextHidden);
    toggleMapBtn.setAttribute('aria-pressed', nextHidden ? 'true' : 'false');
    toggleMapLabel.textContent = nextHidden ? 'Show Map' : 'Hide Map';
    toggleMapBtn.setAttribute(
      'aria-label',
      nextHidden ? 'Show map with default view' : 'Hide map to view itinerary only'
    );

    // Sync secondary hide/show button inside active itinerary header if present
    const innerBtn = document.getElementById('innerToggleMapBtn');
    if (innerBtn) {
      innerBtn.innerHTML = nextHidden ? '&#128506; Show Map' : '&#128196; Itinerary Only';
    }

    if (!nextHidden) {
      setTimeout(() => {
        map.invalidateSize();
        const stops = getActiveDisplayedStops();
        if (stops.length >= 2) {
          map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng])), {
            padding: isMobile() ? [48, 72] : [70, 74],
          });
        } else if (stops.length === 1) {
          map.setView([stops[0].lat, stops[0].lng], 10);
        } else {
          fitAllState();
        }
      }, 120);
    }
  }

  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab${tabName[0].toUpperCase()}${tabName.slice(1)}`);
    });
    panelScroll.scrollTop = 0;
  }

  // ---- Export Clean Print-Ready PDF ----
  function exportItineraryPdf(itin) {
    if (!itin) return;
    const st = getCurrentState();
    const allStops = getUniqueStopsFromItinerary(itin);
    const est = estimateRoadStats(allStops, itin.travelMode);
    const gmapsUrl = buildGmapsRouteUrl(allStops);
    const modeLabel =
      itin.travelMode === 'bus' ? `By Bus (${st.transitName} / Public Transit)` : 'Road Trip (Car / Self-Drive)';

    printReport.innerHTML = `
      <div class="pr-header">
        <div class="pr-kicker">${escapeHtml(st.name)} Travel Atlas &middot; Printable Itinerary</div>
        <h1>${escapeHtml(itin.title)}</h1>
        <div class="pr-meta">
          <span><strong>Duration:</strong> ${itin.daysCount} Days</span>
          <span><strong>Travel Mode:</strong> ${escapeHtml(modeLabel)}</span>
          <span><strong>Route:</strong> ${escapeHtml(itin.startEnd)}</span>
          <span><strong>Est. Distance:</strong> ~${est.km} km</span>
        </div>
      </div>

      <div class="pr-tip">
        <strong>${itin.travelMode === 'bus' ? 'Bus Travel Tip:' : 'Road Trip Tip:'}</strong>
        ${escapeHtml(itin.transportTip)}
      </div>

      ${itin.days
        .map((d, idx) => {
          const dStops = d.stops.map((id) => placesById[id]).filter(Boolean);
          const ds = estimateRoadStats(dStops, itin.travelMode);
          const col = DAY_COLORS[idx % DAY_COLORS.length];
          const fs = d.foodStop || st.foodStops[d.stops[d.stops.length - 1]];
          return `
            <div class="pr-day" style="border-left-color:${col}">
              <div class="pr-day-head">
                <h3>Day ${d.day}: ${escapeHtml(d.title)}</h3>
                <span class="pr-day-meta">${ds.km > 0 ? `~${ds.km} km &middot; ${ds.hoursText}` : 'Local explore'} &middot; Stay: ${escapeHtml(d.stay)}</span>
              </div>
              <div class="pr-schedule">
                <div><strong>Morning:</strong> ${escapeHtml(d.morning)}</div>
                <div><strong>Afternoon:</strong> ${escapeHtml(d.afternoon)}</div>
                <div><strong>Evening:</strong> ${escapeHtml(d.evening)}</div>
              </div>
              ${
                fs
                  ? `<div class="pr-food">
                       <strong>Food Stop (${escapeHtml(fs.stopAt)}):</strong><br/>
                       <strong>[VEG]</strong> ${escapeHtml(fs.veg)} &nbsp;&bull;&nbsp;
                       <strong>[NON-VEG]</strong> ${escapeHtml(fs.nonVeg)}
                     </div>`
                  : ''
              }
              <div class="pr-stay-tip"><strong>Stay Search:</strong> ${escapeHtml(d.stay)}, ${escapeHtml(st.name)} (check live prices &amp; reviews on Google Maps)</div>
            </div>
          `;
        })
        .join('')}

      <div class="pr-footer">
        <strong>Open Full Route in Google Maps:</strong> ${escapeHtml(gmapsUrl)}<br/>
        Generated with ${escapeHtml(st.name)} Travel Atlas &middot; https://devanshusharma19.github.io/mobile-github-test/#${st.id}
      </div>
    `;

    // Small delay guarantees fonts & layout apply before opening print/save-as-PDF dialog
    setTimeout(() => {
      window.print();
    }, 100);
  }

  // ---- Legend ----
  function renderLegend() {
    const itin = getActiveItinerary();
    if (itin && state.activeDayIndex === -1) {
      mapLegend.innerHTML = itin.days
        .map(
          (d, idx) => `
          <span class="legend-item">
            <span class="legend-dot" style="background:${DAY_COLORS[idx % DAY_COLORS.length]}"></span>
            <span>Day ${d.day}</span>
          </span>`
        )
        .join('');
      return;
    }

    const usedCats = new Set(getCurrentState().places.map((p) => p.category));
    mapLegend.innerHTML = Object.entries(CATEGORY_META)
      .filter(([key]) => key !== 'all' && usedCats.has(key))
      .map(
        ([, meta]) => `
        <span class="legend-item">
          <span class="legend-dot" style="background:${meta.color}"></span>
          <span>${meta.label}</span>
        </span>`
      )
      .join('');
  }

  // ---- Explore ----
  function renderCategoryChips() {
    const st = getCurrentState();
    const usedCats = new Set(st.places.map((p) => p.category));
    const entries = Object.entries(CATEGORY_META).filter(([key]) => key === 'all' || usedCats.has(key));

    categoryChips.innerHTML = entries
      .map(
        ([key, meta]) => `
        <button type="button" class="chip ${key === state.category ? 'active' : ''}" data-category="${key}">
          <span class="chip-dot" style="background:${meta.color}"></span>
          <span>${meta.short}</span>
        </button>`
      )
      .join('');

    categoryChips.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.category = chip.dataset.category;
        categoryChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        renderPlaces();
      });
    });
  }

  function getFilteredPlaces() {
    const st = getCurrentState();
    const q = state.search.trim().toLowerCase();
    return st.places.filter((place) => {
      if (state.category !== 'all' && place.category !== state.category) return false;
      if (!q) return true;
      const hay = [
        place.name,
        place.district,
        place.region,
        place.tagline,
        place.category,
        ...place.famousFor,
        ...(place.localDishes || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function createPinIcon(place, indexLabel, activeStops) {
    const color = CATEGORY_META[place.category]?.color || getCurrentState().theme['--emerald-800'] || '#1b5e4a';
    const isSelected = state.selectedId === place.id;
    const hasRoute = activeStops.length > 0;
    const routeIdx = activeStops.findIndex((s) => s.id === place.id);
    const inRoute = routeIdx !== -1;

    if (hasRoute && !inRoute && !isSelected) {
      return L.divIcon({
        className: 'kerala-pin',
        html: `<div class="pin-wrap muted" style="--pin-color:${color}"><span class="pin-dot"></span></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
        popupAnchor: [0, -8],
      });
    }

    const pinColor =
      inRoute && state.activeItineraryId && state.activeDayIndex >= 0
        ? DAY_COLORS[state.activeDayIndex % DAY_COLORS.length]
        : color;
    const label = inRoute ? routeIdx + 1 : indexLabel;

    return L.divIcon({
      className: 'kerala-pin',
      html: `
        <div class="pin-wrap ${isSelected ? 'selected' : ''} ${inRoute ? 'in-route' : ''}" style="--pin-color:${pinColor}">
          <span class="pin-pulse"></span>
          <div class="pin-core"><span>${label}</span></div>
        </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 30],
      popupAnchor: [0, -26],
    });
  }

  function renderMarkers(filtered) {
    markersLayer.clearLayers();
    const st = getCurrentState();
    const activeStops = getActiveDisplayedStops();
    const routeIds = new Set(activeStops.map((s) => s.id));
    const displayIds = new Set(filtered.map((p) => p.id));

    st.places.forEach((place, idx) => {
      if (!displayIds.has(place.id) && !routeIds.has(place.id)) return;
      const marker = L.marker([place.lat, place.lng], {
        icon: createPinIcon(place, idx + 1, activeStops),
        zIndexOffset: state.selectedId === place.id ? 600 : routeIds.has(place.id) ? 350 : 100,
      });

      const catLabel = CATEGORY_META[place.category]?.label || place.category;
      const topSpot = place.foodSpots?.[0];
      const foodHint = topSpot?.rating
        ? `<div style="font-size:0.7rem;color:#1a6d3c;font-weight:700;margin-bottom:6px;">&#9733; ${topSpot.rating} ${escapeHtml(topSpot.name)}</div>`
        : '';

      marker.bindPopup(`
        <div class="popup-card">
          <img src="${place.image}" alt="${escapeHtml(place.name)}" loading="lazy" />
          <div class="popup-body">
            <div class="popup-cat">${catLabel} &middot; ${place.district}</div>
            <h4>${escapeHtml(place.name)}</h4>
            <p>${escapeHtml(place.tagline)}</p>
            ${foodHint}
            <button type="button" class="popup-btn" data-open-detail="${place.id}">View Sights, Food &amp; Route</button>
          </div>
        </div>
      `);

      marker.on('click', () => selectPlace(place.id, { openTab: false, pan: true }));
      marker.on('popupopen', () => {
        const btn = document.querySelector(`[data-open-detail="${place.id}"]`);
        if (btn) {
          btn.addEventListener('click', () => {
            map.closePopup();
            selectPlace(place.id, { openTab: true, pan: false });
          });
        }
      });

      marker.addTo(markersLayer);
    });
  }

  function renderPlaces() {
    const filtered = getFilteredPlaces();
    placeCount.textContent = filtered.length;
    renderMarkers(filtered);

    if (filtered.length === 0) {
      const sample = getCurrentState().places[0]?.shortName || 'fort';
      placesList.innerHTML = `<div class="empty-state">No places matched &ldquo;${escapeHtml(state.search)}&rdquo;. Try searching ${escapeHtml(sample)}, food, or heritage.</div>`;
      return;
    }

    placesList.innerHTML = filtered
      .map((place, i) => {
        const meta = CATEGORY_META[place.category] || { color: '#1b5e4a', label: place.category };
        const selectedClass = state.selectedId === place.id ? 'selected' : '';
        const topSpot = place.foodSpots?.[0];
        const foodLine = topSpot?.rating
          ? `&#9733; ${topSpot.rating} &middot; ${escapeHtml(topSpot.name)}`
          : `Famous: ${escapeHtml(place.localDishes?.[0] || '')}`;

        return `
          <button
            type="button"
            class="place-card ${selectedClass}"
            data-id="${place.id}"
            style="animation-delay:${Math.min(i * 30, 280)}ms"
          >
            <div class="card-thumb">
              <img src="${place.image}" alt="${escapeHtml(place.name)}" loading="lazy" />
            </div>
            <div class="card-body">
              <div>
                <div class="card-top">
                  <span class="cat-badge" style="--badge-color:${meta.color}">${meta.label}</span>
                  <span class="card-region">${place.district}</span>
                </div>
                <div class="card-title">${escapeHtml(place.name)}</div>
                <div class="card-tagline">${escapeHtml(place.tagline)}</div>
              </div>
              <div class="card-food-hint">${foodLine}</div>
            </div>
          </button>
        `;
      })
      .join('');

    placesList.querySelectorAll('.place-card').forEach((card) => {
      card.addEventListener('click', () => selectPlace(card.dataset.id, { openTab: true, pan: true }));
    });
  }

  // ---- Food Tab ----
  function renderFoodCardHtml(place, spot, showPlaceLabel = true) {
    const gmapsUrl = buildGmapsSearchUrl(spot.query);
    const badgeHtml = spot.rating
      ? `<div>
           <span class="rating-badge">&#9733; ${spot.rating.toFixed(1)}</span>
           <div class="rating-sub">${escapeHtml(spot.reviews)} reviews</div>
         </div>`
      : `<div><span class="rating-badge live-only">Live Score</span></div>`;

    return `
      <div class="food-card">
        <div class="food-card-top">
          <div>
            ${showPlaceLabel ? `<div class="food-place-tag">${escapeHtml(place.shortName)} &middot; ${escapeHtml(place.district)}</div>` : ''}
            <h4>${escapeHtml(spot.name)}</h4>
          </div>
          ${badgeHtml}
        </div>
        <div class="food-dish">Try: ${escapeHtml(spot.dish)}</div>
        <p class="food-summary">${escapeHtml(spot.summary)}</p>
        <div class="food-actions">
          <span class="food-vibe">${escapeHtml(spot.vibe)}</span>
          <div class="food-links">
            ${showPlaceLabel ? `<button type="button" class="mini-link-btn" data-locate-place="${place.id}">Locate</button>` : ''}
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="mini-link-btn gmap">Reviews &#8599;</a>
          </div>
        </div>
      </div>
    `;
  }

  function renderFoodTab() {
    const st = getCurrentState();
    const selectedPlace = state.foodPlaceFilter;
    const rows = [];
    st.places.forEach((place) => {
      if (selectedPlace !== 'all' && place.id !== selectedPlace) return;
      (place.foodSpots || []).forEach((spot) => rows.push({ place, spot }));
    });
    if (selectedPlace === 'all') {
      rows.sort((a, b) => (b.spot.rating || 0) - (a.spot.rating || 0));
    }
    foodList.innerHTML = rows.map(({ place, spot }) => renderFoodCardHtml(place, spot, true)).join('');
    foodList.querySelectorAll('[data-locate-place]').forEach((btn) => {
      btn.addEventListener('click', () => selectPlace(btn.dataset.locatePlace, { openTab: true, pan: true }));
    });
  }

  // ---- Stays Tab & Destination Stay Helper ----
  function getStayGuideForState(stateId) {
    return typeof STATE_STAY_GUIDE !== 'undefined' ? STATE_STAY_GUIDE[stateId] || null : null;
  }

  function getStayAreaForPlace(stateId, place) {
    const sg = getStayGuideForState(stateId);
    return sg?.defaultAreas?.[place.id] || `Central ${place.shortName} & scenic approach roads`;
  }

  function getStaysForPlace(stateId, place, { includeFallback = true } = {}) {
    const sg = getStayGuideForState(stateId);
    const curated = sg?.places?.[place.id] || [];
    if (curated.length > 0 || !includeFallback) return curated;
    const stName = INDIA_STATES[stateId]?.name || '';
    const area = getStayAreaForPlace(stateId, place);
    return [
      {
        name: `Budget Hotels & Hostels in ${place.shortName}`,
        tier: 'budget',
        area,
        rating: null,
        reviews: null,
        note: 'Compare clean guesthouses, homestays & social hostels near key sights.',
        query: `best budget hotels hostels ${place.name} ${stName} India`,
      },
      {
        name: `Top Mid-Range & Boutique Stays`,
        tier: 'mid',
        area,
        rating: null,
        reviews: null,
        note: 'Browse highly rated family hotels, boutique stays & estate cottages.',
        query: `best boutique mid range hotels ${place.name} ${stName} India`,
      },
      {
        name: `Best Luxury & Heritage Resorts`,
        tier: 'luxury',
        area,
        rating: null,
        reviews: null,
        note: 'Explore standout 5-star retreats, heritage palaces & scenic resorts.',
        query: `best luxury resorts hotels ${place.name} ${stName} India`,
      },
    ];
  }

  function renderStayCardHtml(place, stay, showPlaceLabel = true) {
    const tierMeta = (typeof STAY_TIERS !== 'undefined' && STAY_TIERS[stay.tier]) || { short: stay.tier || 'Stay' };
    const gmapsUrl = buildGmapsSearchUrl(stay.query);
    const badgeHtml = stay.rating
      ? `<div>
           <span class="rating-badge">&#9733; ${stay.rating.toFixed(1)}</span>
           <div class="rating-sub">${escapeHtml(stay.reviews)} reviews</div>
         </div>`
      : `<div><span class="rating-badge live-only">Live Prices</span></div>`;

    return `
      <div class="stay-card">
        <div class="stay-card-top">
          <div>
            <div class="stay-meta-row">
              <span class="stay-tier-pill ${escapeHtml(stay.tier)}">${escapeHtml(tierMeta.short)}</span>
              ${showPlaceLabel ? `<span class="food-place-tag">${escapeHtml(place.shortName)} &middot; ${escapeHtml(place.district)}</span>` : ''}
            </div>
            <h4>${escapeHtml(stay.name)}</h4>
          </div>
          ${badgeHtml}
        </div>
        <div class="stay-area-tag">&#128205; Best Area: ${escapeHtml(stay.area)}</div>
        <p class="stay-note">${escapeHtml(stay.note)}</p>
        <div class="stay-actions">
          <span class="food-vibe">${stay.rating ? 'Verified Google snapshot' : 'Check current rates &amp; rooms'}</span>
          <div class="food-links">
            ${showPlaceLabel ? `<button type="button" class="mini-link-btn" data-stay-locate="${place.id}">Locate</button>` : ''}
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="mini-link-btn gmap">Hotels &#8599;</a>
          </div>
        </div>
      </div>
    `;
  }

  function renderStaysTab() {
    if (!staysList) return;
    const st = getCurrentState();
    const selectedPlace = state.stayPlaceFilter;
    const selectedTier = state.stayTierFilter;
    const rows = [];

    if (selectedPlace === 'all') {
      st.places.forEach((place) => {
        // Show verified named stays across the whole state first (keeps overview clean & scannable)
        getStaysForPlace(st.id, place, { includeFallback: false }).forEach((stay) => {
          if (selectedTier === 'all' || stay.tier === selectedTier) {
            rows.push({ place, stay });
          }
        });
      });
      rows.sort((a, b) => (b.stay.rating || 0) - (a.stay.rating || 0));
    } else {
      const place = placesById[selectedPlace];
      if (place) {
        getStaysForPlace(st.id, place, { includeFallback: true }).forEach((stay) => {
          if (selectedTier === 'all' || stay.tier === selectedTier) {
            rows.push({ place, stay });
          }
        });
      }
    }

    if (rows.length === 0) {
      staysList.innerHTML = `<div class="empty-state">No stays match that filter. Pick a specific destination or switch to <strong>All Tiers</strong>.</div>`;
      return;
    }

    const areaBanner =
      selectedPlace !== 'all' && placesById[selectedPlace]
        ? `<div class="stay-area-box"><strong>Best Area in ${escapeHtml(placesById[selectedPlace].shortName)}:</strong> ${escapeHtml(getStayAreaForPlace(st.id, placesById[selectedPlace]))}</div>`
        : '';

    staysList.innerHTML = areaBanner + rows.map(({ place, stay }) => renderStayCardHtml(place, stay, true)).join('');
    staysList.querySelectorAll('[data-stay-locate]').forEach((btn) => {
      btn.addEventListener('click', () => selectPlace(btn.dataset.stayLocate, { openTab: true, pan: true }));
    });
  }

  // ---- City Gallery, Lightbox, Expanded Sights & Choose-Places Checklist ----
  const CHOSEN_STORAGE_KEY = 'indiaAtlasChosenSights';
  let chosenSightsMap = {};
  try {
    chosenSightsMap = JSON.parse(window.localStorage.getItem(CHOSEN_STORAGE_KEY) || '{}') || {};
  } catch (_) {
    chosenSightsMap = {};
  }

  let activeLightboxItems = [];
  let activeLightboxIndex = 0;

  function saveChosenSights() {
    try {
      window.localStorage.setItem(CHOSEN_STORAGE_KEY, JSON.stringify(chosenSightsMap));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function getChosenKey(stateId, placeId) {
    return `${stateId}:${placeId}`;
  }

  function openLightbox(items, startIndex = 0) {
    const lb = document.getElementById('photoLightbox');
    if (!lb || !items || !items.length) return;
    activeLightboxItems = items;
    activeLightboxIndex = (startIndex + items.length) % items.length;
    updateLightboxView();
    lb.classList.remove('hidden');
  }

  function closeLightbox() {
    const lb = document.getElementById('photoLightbox');
    if (lb) lb.classList.add('hidden');
  }

  function updateLightboxView() {
    const imgEl = document.getElementById('lightboxImg');
    const capEl = document.getElementById('lightboxCaption');
    const cntEl = document.getElementById('lightboxCounter');
    const item = activeLightboxItems[activeLightboxIndex];
    if (!item || !imgEl) return;
    imgEl.src = item.src;
    imgEl.alt = item.caption || '';
    if (capEl) capEl.textContent = item.caption || '';
    if (cntEl) cntEl.textContent = `${activeLightboxIndex + 1} / ${activeLightboxItems.length}`;
  }

  function getCityEnrichment(st, place) {
    const rich = typeof CITY_SIGHTS_GUIDE !== 'undefined' ? CITY_SIGHTS_GUIDE[st.id]?.[place.id] : null;
    if (rich) return rich;

    // Smart regional fallback gallery & upgraded sight cards for smaller towns (never Kerala heritage.jpg outside Kerala)
    const sg = getStayGuideForState(st.id);
    const pool = [
      { src: place.image, caption: `${place.name} — ${place.tagline}` },
      { src: st.foodHero, caption: `Signature local cuisine across ${place.shortName}` },
      { src: sg?.heroImg || st.foodHero, caption: `Scenic landscapes around ${st.name}` },
      { src: place.category === 'beach' ? 'assets/beach.jpg' : place.category === 'hills' || place.category === 'mountain' ? 'assets/wayanad.jpg' : place.category === 'wildlife' ? 'assets/wildlife.jpg' : place.category === 'lake' ? 'assets/udaipur_lake.jpg' : place.category === 'waterfall' ? 'assets/waterfall.jpg' : place.category === 'desert' ? 'assets/desert_dunes.jpg' : st.foodHero, caption: `Explore ${place.region} around ${place.shortName}` },
    ];
    const seenSrc = new Set();
    const gallery = [];
    pool.forEach((p) => {
      if (p.src && !seenSrc.has(p.src) && (st.id === 'kerala' || p.src !== 'assets/heritage.jpg')) {
        seenSrc.add(p.src);
        gallery.push(p);
      }
    });
    const extraBackups = ['assets/wayanad.jpg', 'assets/beach.jpg', 'assets/udaipur_lake.jpg', 'assets/waterfall.jpg', 'assets/food_south.jpg'];
    for (const eb of extraBackups) {
      if (gallery.length >= 4) break;
      if (!seenSrc.has(eb)) {
        seenSrc.add(eb);
        gallery.push({ src: eb, caption: `Regional scenes near ${place.shortName}, ${st.name}` });
      }
    }

    const sights = (place.mustSee || []).map((s, idx) => ({
      title: s.title,
      type: idx === 0 ? 'Highlight' : CATEGORY_META[place.category]?.label || 'Sight',
      duration: '1–1.5 hrs',
      bestMoment: idx === 0 ? 'Morning' : idx === 1 ? 'Afternoon' : 'Sunset',
      image: gallery[idx % gallery.length].src,
      note: s.note,
      tip: `Tap Map ↗ for live opening hours, photos & directions from ${place.shortName}.`,
      query: `${s.title} ${place.name} ${st.name} India`,
    }));
    // Surface extra highlights from famousFor so users get more options to browse & choose
    (place.famousFor || []).slice(0, 2).forEach((fact, idx) => {
      sights.push({
        title: `Explore: ${fact.split('—')[0].trim().slice(0, 48)}`,
        type: 'Local Experience',
        duration: '45–60 min',
        bestMoment: 'Anytime',
        image: gallery[(idx + 2) % gallery.length].src,
        note: fact,
        tip: `Check nearby pins & reviews in ${place.shortName} on Google Maps.`,
        query: `${place.shortName} ${st.name} attractions`,
      });
    });

    return {
      gettingAround: `Local autos, cabs or ${st.transitName} buses connect central ${place.shortName} with nearby viewpoints.`,
      idealOrder: `Morning highlight → Local food stop → Afternoon explore → Golden-hour viewpoint`,
      insiderTips: [
        `Best season to visit ${place.shortName}: ${place.bestTime}.`,
        `Recommended stay duration: ${place.duration}.`,
      ],
      gallery,
      sights,
    };
  }

  function buildChosenMapsUrl(st, place, sights, chosenList) {
    if (!chosenList.length) return buildGmapsSearchUrl(`${place.name}, ${st.name}, India`);
    const picked = sights.filter((s) => chosenList.includes(s.title));
    if (picked.length === 1) return buildGmapsSearchUrl(picked[0].query);
    const origin = encodeURIComponent(`${picked[0].title}, ${place.name}, ${st.name}`);
    const dest = encodeURIComponent(`${picked[picked.length - 1].title}, ${place.name}, ${st.name}`);
    const mid = picked
      .slice(1, -1)
      .slice(0, 6)
      .map((s) => encodeURIComponent(`${s.title}, ${place.name}, ${st.name}`))
      .join('%7C');
    let url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`;
    if (mid) url += `&waypoints=${mid}`;
    return url;
  }

  // Wire global lightbox controls once
  const lbClose = document.getElementById('lightboxCloseBtn');
  const lbPrev = document.getElementById('lightboxPrevBtn');
  const lbNext = document.getElementById('lightboxNextBtn');
  const lbOverlay = document.getElementById('photoLightbox');
  if (lbClose) lbClose.addEventListener('click', closeLightbox);
  if (lbPrev) {
    lbPrev.addEventListener('click', () => {
      if (!activeLightboxItems.length) return;
      activeLightboxIndex = (activeLightboxIndex - 1 + activeLightboxItems.length) % activeLightboxItems.length;
      updateLightboxView();
    });
  }
  if (lbNext) {
    lbNext.addEventListener('click', () => {
      if (!activeLightboxItems.length) return;
      activeLightboxIndex = (activeLightboxIndex + 1) % activeLightboxItems.length;
      updateLightboxView();
    });
  }
  if (lbOverlay) {
    lbOverlay.addEventListener('click', (e) => {
      if (e.target === lbOverlay) closeLightbox();
    });
  }
  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('photoLightbox');
    if (!lb || lb.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft' && activeLightboxItems.length) {
      activeLightboxIndex = (activeLightboxIndex - 1 + activeLightboxItems.length) % activeLightboxItems.length;
      updateLightboxView();
    } else if (e.key === 'ArrowRight' && activeLightboxItems.length) {
      activeLightboxIndex = (activeLightboxIndex + 1) % activeLightboxItems.length;
      updateLightboxView();
    }
  });

  // ---- Detail Guide ----
  function renderDetail(place) {
    if (!place) return;
    const st = getCurrentState();
    const meta = CATEGORY_META[place.category] || { color: '#1b5e4a', label: place.category };
    const fs = st.foodStops[place.id];
    const stayArea = getStayAreaForPlace(st.id, place);
    const placeStays = getStaysForPlace(st.id, place, { includeFallback: true });
    const guide = getCityEnrichment(st, place);
    const gallery = guide.gallery;
    const sights = guide.sights;
    const chosenKey = getChosenKey(st.id, place.id);
    const chosenSet = new Set(chosenSightsMap[chosenKey] || []);
    let galleryIdx = 0;

    function updateChosenBar() {
      const bar = document.getElementById('chosenSightsBar');
      const link = document.getElementById('openChosenMapsBtn');
      const countEl = document.getElementById('chosenCountText');
      const chosenList = [...chosenSet];
      if (countEl) countEl.textContent = `${chosenList.length} of ${sights.length} places chosen`;
      if (link) {
        link.href = buildChosenMapsUrl(st, place, sights, chosenList);
        link.textContent = chosenList.length > 0 ? `Map Chosen (${chosenList.length}) ↗` : 'Map City ↗';
      }
      if (bar) bar.classList.toggle('has-selection', chosenList.length > 0);
    }

    detailContent.innerHTML = `
      <button type="button" class="back-link" id="backToExploreBtn">&#8592; Back to all places</button>

      <div class="detail-gallery">
        <div class="gallery-hero">
          <button type="button" class="gallery-main-btn" id="galleryMainBtn" aria-label="Open fullscreen photo preview">
            <img id="galleryMainImg" src="${gallery[0].src}" alt="${escapeHtml(gallery[0].caption || place.name)}" />
          </button>
          <div class="gallery-top-badges">
            <span class="detail-meta-pill" style="background:${meta.color};margin:0">${meta.label}</span>
            <span class="gallery-counter" id="galleryCounter">1 / ${gallery.length}</span>
          </div>
          ${
            gallery.length > 1
              ? `<button type="button" class="gallery-nav prev" id="galleryPrevBtn" aria-label="Previous photo">&#8249;</button>
                 <button type="button" class="gallery-nav next" id="galleryNextBtn" aria-label="Next photo">&#8250;</button>`
              : ''
          }
          <div class="gallery-overlay">
            <h2>${escapeHtml(place.name)}</h2>
            <div class="detail-location">${place.district} &middot; ${place.region}</div>
            <div class="gallery-caption" id="galleryCaption">${escapeHtml(gallery[0].caption)}</div>
          </div>
        </div>
        <div class="gallery-thumbs" role="list" aria-label="Place photos">
          ${gallery
            .map(
              (im, idx) => `
              <button
                type="button"
                class="gallery-thumb ${idx === 0 ? 'active' : ''}"
                data-gal-idx="${idx}"
                aria-label="View photo ${idx + 1}: ${escapeHtml(im.caption)}"
              >
                <img src="${im.src}" alt="${escapeHtml(im.caption)}" loading="lazy" />
              </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="detail-stats-grid">
        <div class="stat-box">
          <div class="stat-label">Best Time</div>
          <div class="stat-val">${place.bestTime}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Ideal Stay</div>
          <div class="stat-val">${place.duration}</div>
        </div>
      </div>

      <div class="detail-section">
        <h3>What You&apos;ll See &mdash; Places to Visit (${sights.length})</h3>
        <div class="chosen-sights-bar" id="chosenSightsBar">
          <span><strong id="chosenCountText">${chosenSet.size} of ${sights.length} places chosen</strong></span>
          <span class="chosen-actions">
            <button type="button" class="mini-link-btn" id="selectAllSightsBtn">Select All</button>
            <button type="button" class="mini-link-btn" id="clearSightsBtn">Clear</button>
            <a id="openChosenMapsBtn" href="${buildChosenMapsUrl(st, place, sights, [...chosenSet])}" target="_blank" rel="noopener noreferrer" class="mini-link-btn gmap">
              ${chosenSet.size > 0 ? `Map Chosen (${chosenSet.size}) &#8599;` : 'Map City &#8599;'}
            </a>
          </span>
        </div>
        <div class="sights-grid rich-sights">
          ${sights
            .map((s, i) => {
              const isChosen = chosenSet.has(s.title);
              return `
              <div class="sight-card rich-sight ${isChosen ? 'chosen' : ''}" data-sight-row="${i}">
                <button type="button" class="sight-photo-wrap" data-sight-preview="${i}" aria-label="Preview photo of ${escapeHtml(s.title)}">
                  <img src="${s.image}" alt="${escapeHtml(s.title)}" loading="lazy" />
                  <span class="sight-idx-pill">${i + 1}</span>
                </button>
                <div class="sight-content">
                  <div class="sight-badges">
                    <span class="sight-type-pill">${escapeHtml(s.type)}</span>
                    <span class="sight-time-pill">&#9201; ${escapeHtml(s.duration)} &middot; ${escapeHtml(s.bestMoment)}</span>
                  </div>
                  <div class="sight-title">${escapeHtml(s.title)}</div>
                  <div class="sight-note">${escapeHtml(s.note)}</div>
                  ${s.tip ? `<div class="sight-tip">&#128161; ${escapeHtml(s.tip)}</div>` : ''}
                  <div class="sight-footer-actions">
                    <button type="button" class="sight-pick-btn ${isChosen ? 'chosen' : ''}" data-sight-pick="${i}">
                      ${isChosen ? '&#10003; Chosen' : '+ Add to Plan'}
                    </button>
                    <a href="${buildGmapsSearchUrl(s.query)}" target="_blank" rel="noopener noreferrer" class="mini-link-btn">Map &#8599;</a>
                  </div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </div>

      <div class="detail-section">
        <h3>Local Planning &amp; Insider Tips</h3>
        <div class="city-plan-box">
          <div><strong>Getting Around:</strong> ${escapeHtml(guide.gettingAround)}</div>
          <div><strong>Ideal Order:</strong> ${escapeHtml(guide.idealOrder)}</div>
          ${
            guide.insiderTips?.length
              ? `<ul class="city-tips-list">${guide.insiderTips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`
              : ''
          }
          ${
            place.localDishes?.length
              ? `<div class="dish-pills">${place.localDishes.map((d) => `<span class="dish-pill">${escapeHtml(d)}</span>`).join('')}</div>`
              : ''
          }
        </div>
      </div>

      <div class="detail-section">
        <h3>About ${escapeHtml(place.name)}</h3>
        <p class="detail-about">${escapeHtml(place.about)}</p>
      </div>

      <div class="detail-section">
        <h3>Where to Stay</h3>
        <div class="stay-area-box"><strong>Best Area:</strong> ${escapeHtml(stayArea)}</div>
        <div class="stays-list">
          ${placeStays.map((stay) => renderStayCardHtml(place, stay, false)).join('')}
        </div>
      </div>

      <div class="detail-section">
        <h3>Veg &amp; Non-Veg Food Picks</h3>
        ${
          fs
            ? `<div class="veg-nonveg-box" style="margin-bottom:10px">
                 <div class="vnv-row"><span class="diet-mark veg"></span><div><span class="diet-label veg">Veg:</span> ${escapeHtml(fs.veg)}</div></div>
                 <div class="vnv-row"><span class="diet-mark nonveg"></span><div><span class="diet-label nonveg">Non-Veg:</span> ${escapeHtml(fs.nonVeg)}</div></div>
               </div>`
            : ''
        }
        <div class="food-list">
          ${(place.foodSpots || []).map((spot) => renderFoodCardHtml(place, spot, false)).join('')}
        </div>
      </div>

      <div class="detail-section">
        <h3>How to Reach</h3>
        <div class="reach-grid">
          <div class="reach-item"><div class="reach-icon">&#9992;</div><div><div class="reach-title">By Air</div><div class="reach-text">${escapeHtml(place.reach.air)}</div></div></div>
          <div class="reach-item"><div class="reach-icon">&#128642;</div><div><div class="reach-title">By Rail</div><div class="reach-text">${escapeHtml(place.reach.rail)}</div></div></div>
          <div class="reach-item"><div class="reach-icon">&#128663;</div><div><div class="reach-title">By Road</div><div class="reach-text">${escapeHtml(place.reach.road)}</div></div></div>
        </div>
      </div>

      <div class="detail-actions">
        <button type="button" class="primary-btn" id="routeFromHereBtn">Start Route Here</button>
        <button type="button" class="secondary-btn" id="routeToHereBtn">Route To Here</button>
        <a href="${buildGmapsSearchUrl(`${place.name}, ${st.name}, India`)}" target="_blank" rel="noopener noreferrer" class="secondary-btn span-2">
          Open Place &amp; Reviews on Google Maps &#8599;
        </a>
      </div>
    `;

    document.getElementById('backToExploreBtn').addEventListener('click', () => switchTab('explore'));

    // Gallery navigation
    function showGallerySlide(nextIdx) {
      galleryIdx = (nextIdx + gallery.length) % gallery.length;
      const mainImg = document.getElementById('galleryMainImg');
      const counterEl = document.getElementById('galleryCounter');
      const capEl = document.getElementById('galleryCaption');
      const im = gallery[galleryIdx];
      if (mainImg && im) {
        mainImg.src = im.src;
        mainImg.alt = im.caption || place.name;
      }
      if (counterEl) counterEl.textContent = `${galleryIdx + 1} / ${gallery.length}`;
      if (capEl && im) capEl.textContent = im.caption || '';
      detailContent.querySelectorAll('.gallery-thumb').forEach((btn, i) => {
        btn.classList.toggle('active', i === galleryIdx);
      });
    }

    const galPrev = document.getElementById('galleryPrevBtn');
    const galNext = document.getElementById('galleryNextBtn');
    const galMain = document.getElementById('galleryMainBtn');
    if (galPrev) galPrev.addEventListener('click', () => showGallerySlide(galleryIdx - 1));
    if (galNext) galNext.addEventListener('click', () => showGallerySlide(galleryIdx + 1));
    if (galMain) galMain.addEventListener('click', () => openLightbox(gallery, galleryIdx));
    detailContent.querySelectorAll('[data-gal-idx]').forEach((btn) => {
      btn.addEventListener('click', () => showGallerySlide(Number(btn.dataset.galIdx)));
    });

    // Sight thumbnail fullscreen preview
    const sightGalleryItems = sights.map((s) => ({ src: s.image, caption: `${s.title} — ${s.note}` }));
    detailContent.querySelectorAll('[data-sight-preview]').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(sightGalleryItems, Number(btn.dataset.sightPreview)));
    });

    // Interactive Choose-Places Checklist (persisted in localStorage)
    function syncSightRow(idx) {
      const s = sights[idx];
      const row = detailContent.querySelector(`[data-sight-row="${idx}"]`);
      const pickBtn = detailContent.querySelector(`[data-sight-pick="${idx}"]`);
      const isChosen = chosenSet.has(s.title);
      if (row) row.classList.toggle('chosen', isChosen);
      if (pickBtn) {
        pickBtn.classList.toggle('chosen', isChosen);
        pickBtn.innerHTML = isChosen ? '&#10003; Chosen' : '+ Add to Plan';
      }
    }

    detailContent.querySelectorAll('[data-sight-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.sightPick);
        const s = sights[idx];
        if (chosenSet.has(s.title)) chosenSet.delete(s.title);
        else chosenSet.add(s.title);
        chosenSightsMap[chosenKey] = [...chosenSet];
        saveChosenSights();
        syncSightRow(idx);
        updateChosenBar();
      });
    });

    const selectAllBtn = document.getElementById('selectAllSightsBtn');
    const clearSightsBtn = document.getElementById('clearSightsBtn');
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        sights.forEach((s, i) => {
          chosenSet.add(s.title);
          syncSightRow(i);
        });
        chosenSightsMap[chosenKey] = [...chosenSet];
        saveChosenSights();
        updateChosenBar();
      });
    }
    if (clearSightsBtn) {
      clearSightsBtn.addEventListener('click', () => {
        chosenSet.clear();
        sights.forEach((_, i) => syncSightRow(i));
        chosenSightsMap[chosenKey] = [];
        saveChosenSights();
        updateChosenBar();
      });
    }

    document.getElementById('routeFromHereBtn').addEventListener('click', () => {
      const other = st.places.find((p) => p.id !== place.id);
      routeFrom.value = place.id;
      if (routeTo.value === place.id && other) routeTo.value = other.id;
      plotCustomRoute();
      switchTab('routes');
    });
    document.getElementById('routeToHereBtn').addEventListener('click', () => {
      const other = st.places.find((p) => p.id !== place.id);
      routeTo.value = place.id;
      if (routeFrom.value === place.id && other) routeFrom.value = other.id;
      plotCustomRoute();
      switchTab('routes');
    });
  }

  // ---- Itineraries (Road Trips + Bus Routes) ----
  function renderItinerariesList() {
    if (state.activeItineraryId) {
      itinerariesList.classList.add('hidden');
      itineraryFilters.classList.add('hidden');
      activeItineraryBox.classList.remove('hidden');
      renderActiveItineraryBox();
      return;
    }

    activeItineraryBox.classList.add('hidden');
    itineraryFilters.classList.remove('hidden');
    itinerariesList.classList.remove('hidden');

    const st = getCurrentState();
    const filtered = st.itineraries.filter((it) => {
      const matchTier = state.tierFilter === 'all' || it.tier === state.tierFilter;
      const matchMode = state.modeFilter === 'all' || it.travelMode === state.modeFilter;
      return matchTier && matchMode;
    });

    tripCount.textContent = filtered.length;

    if (filtered.length === 0) {
      itinerariesList.innerHTML = `<div class="empty-state">No itineraries match that combination. Try switching to <strong>All Modes</strong> or <strong>All Days</strong>.</div>`;
      return;
    }

    itinerariesList.innerHTML = filtered
      .map((itin) => {
        const stops = getUniqueStopsFromItinerary(itin);
        const stats = estimateRoadStats(stops, itin.travelMode);
        const modeIcon = itin.travelMode === 'bus' ? '&#128652; By Bus' : '&#128663; Road Trip';
        return `
          <button type="button" class="itinerary-card" data-itin-id="${itin.id}">
            <div class="itin-head">
              <div class="itin-tags-left">
                <span class="mode-tag ${itin.travelMode}">${modeIcon}</span>
                <span class="route-badge">${escapeHtml(itin.badge)}</span>
              </div>
              <span class="days-badge">${itin.daysCount} Days</span>
            </div>
            <h3>${escapeHtml(itin.title)}</h3>
            <p>${escapeHtml(itin.description)}</p>
            <div class="itin-meta-line">
              <span>${escapeHtml(itin.startEnd)}</span>
              <span>&middot; ~${stats.km} km</span>
            </div>
          </button>
        `;
      })
      .join('');

    itinerariesList.querySelectorAll('.itinerary-card').forEach((card) => {
      card.addEventListener('click', () => openItinerary(card.dataset.itinId, -1));
    });
  }

  function renderActiveItineraryBox() {
    const itin = getActiveItinerary();
    if (!itin) return;

    const st = getCurrentState();
    const allStops = getUniqueStopsFromItinerary(itin);
    const totalStats = estimateRoadStats(allStops, itin.travelMode);
    const fullGmapsUrl = buildGmapsRouteUrl(allStops);
    const modeLabel =
      itin.travelMode === 'bus' ? `&#128652; By Bus (${escapeHtml(st.transitName)})` : '&#128663; Road Trip (Car)';

    activeItineraryBox.innerHTML = `
      <div class="active-itin-header">
        <div class="active-itin-top">
          <div class="itin-tags-left">
            <span class="mode-tag ${itin.travelMode}">${modeLabel}</span>
            <span class="route-badge">${itin.daysCount} Days &middot; ~${totalStats.km} km</span>
          </div>
          <button type="button" class="active-itin-back" id="backToTripsBtn">&larr; All Trips</button>
        </div>
        <h2>${escapeHtml(itin.title)}</h2>
        <div class="active-itin-sub">Real ${escapeHtml(st.name)} road routes animate below &middot; Tap any day to isolate it</div>

        <div class="itin-action-bar">
          <button type="button" class="itin-action-btn pdf-btn" id="exportPdfBtn">&#128196; Export PDF</button>
          <a href="${fullGmapsUrl}" target="_blank" rel="noopener noreferrer" class="itin-action-btn">
            Google Maps Route &#8599;
          </a>
          <button type="button" class="itin-action-btn" id="innerToggleMapBtn">
            ${state.mapHidden ? '&#128506; Show Map' : '&#128196; Itinerary Only'}
          </button>
        </div>
      </div>

      <div class="transport-tip-box ${itin.travelMode === 'bus' ? 'bus-tip' : ''}">
        <strong>${itin.travelMode === 'bus' ? '&#128652; Bus &amp; Transit Tip:' : '&#128663; Road Trip Tip:'}</strong>
        ${escapeHtml(itin.transportTip)}
      </div>

      <div class="day-chips">
        <button type="button" class="day-chip ${state.activeDayIndex === -1 ? 'active' : ''}" data-day-idx="-1">
          All ${itin.daysCount} Days
        </button>
        ${itin.days
          .map(
            (d, idx) => `
            <button type="button" class="day-chip ${state.activeDayIndex === idx ? 'active' : ''}" data-day-idx="${idx}">
              <span class="day-swatch" style="background:${DAY_COLORS[idx % DAY_COLORS.length]}"></span>
              Day ${d.day}
            </button>`
          )
          .join('')}
      </div>

      <div class="days-timeline">
        ${itin.days
          .map((d, idx) => {
            const stops = d.stops.map((id) => placesById[id]).filter(Boolean);
            const dStats = estimateRoadStats(stops, itin.travelMode);
            const color = DAY_COLORS[idx % DAY_COLORS.length];
            const isSelected = state.activeDayIndex === idx;
            if (state.activeDayIndex !== -1 && !isSelected) return '';

            const fs = d.foodStop || st.foodStops[d.stops[d.stops.length - 1]];
            return `
              <div class="day-card ${isSelected ? 'active' : ''}" data-day-card="${idx}" style="--day-color:${color}">
                <div class="day-card-head">
                  <span class="day-num-badge">Day ${d.day}</span>
                  <span class="day-km">${stops.length > 1 ? `~${dStats.km} km &middot; ${dStats.hoursText}` : 'Explore locally'}</span>
                </div>
                <h4>${escapeHtml(d.title)}</h4>
                <div class="day-thumb-strip">
                  ${stops
                    .map(
                      (s) => `
                      <div class="day-thumb-mini" title="${escapeHtml(s.name)}">
                        <img src="${s.image}" alt="${escapeHtml(s.name)}" loading="lazy" />
                      </div>`
                    )
                    .join('')}
                </div>
                <div class="day-schedule">
                  <div><strong>Morning:</strong> ${escapeHtml(d.morning)}</div>
                  <div><strong>Afternoon:</strong> ${escapeHtml(d.afternoon)}</div>
                  <div><strong>Evening:</strong> ${escapeHtml(d.evening)}</div>
                </div>
                ${
                  fs
                    ? `<div class="veg-nonveg-box">
                         <div class="vnv-head">
                           <span class="vnv-stop-title">&#127869; Food Stop: ${escapeHtml(fs.stopAt)}</span>
                           <a
                             href="${buildGmapsSearchUrl(fs.query)}"
                             target="_blank"
                             rel="noopener noreferrer"
                             class="mini-link-btn gmap"
                             data-stop-prop="true"
                           >Maps &#8599;</a>
                         </div>
                         <div class="vnv-row">
                           <span class="diet-mark veg" aria-hidden="true"></span>
                           <div><span class="diet-label veg">Veg:</span> ${escapeHtml(fs.veg)}</div>
                         </div>
                         <div class="vnv-row">
                           <span class="diet-mark nonveg" aria-hidden="true"></span>
                           <div><span class="diet-label nonveg">Non-Veg:</span> ${escapeHtml(fs.nonVeg)}</div>
                         </div>
                       </div>`
                    : ''
                }
                <div class="day-stay-line">
                  <span>&#127976; Stay: <strong>${escapeHtml(d.stay)}</strong></span>
                  <span class="day-stay-actions">
                    <a
                      href="${buildGmapsSearchUrl(`best hotels stays ${d.stay} ${st.name} India`)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="mini-link-btn gmap"
                      data-stop-prop="true"
                    >Stays &#8599;</a>
                    <a
                      href="${buildGmapsRouteUrl(stops)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="mini-link-btn"
                      data-stop-prop="true"
                    >Day Route &#8599;</a>
                  </span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    document.getElementById('backToTripsBtn').addEventListener('click', () => clearActiveRoute());
    document.getElementById('exportPdfBtn').addEventListener('click', () => exportItineraryPdf(itin));
    document.getElementById('innerToggleMapBtn').addEventListener('click', () => toggleMapVisibility());

    activeItineraryBox.querySelectorAll('[data-day-idx]').forEach((chip) => {
      chip.addEventListener('click', () => openItinerary(itin.id, Number(chip.dataset.dayIdx)));
    });

    activeItineraryBox.querySelectorAll('[data-stop-prop]').forEach((el) => {
      el.addEventListener('click', (e) => e.stopPropagation());
    });

    activeItineraryBox.querySelectorAll('[data-day-card]').forEach((card) => {
      card.addEventListener('click', () => {
        openItinerary(itin.id, Number(card.dataset.dayCard));
        if (isMobile() && !state.mapHidden) setSheetMode('collapsed');
      });
    });
  }

  // ---- Real-Road Vehicle Animation (Directional Rotating Car or Bus!) ----
  function stopRouteAnimation() {
    if (state.animFrame) {
      cancelAnimationFrame(state.animFrame);
      state.animFrame = null;
    }
    state.isAnimating = false;
    playRouteBtn.innerHTML = '&#9654; Play';
  }

  function startVehicleAnimation(roadPts, vehicleMode = 'road') {
    stopRouteAnimation();
    if (!roadPts || roadPts.length < 2) return;
    state.isAnimating = true;
    playRouteBtn.innerHTML = '&#10074;&#10074; Pause';

    const cumDist = [0];
    for (let i = 1; i < roadPts.length; i++) {
      cumDist.push(
        cumDist[i - 1] +
          haversineKm(
            { lat: roadPts[i - 1][0], lng: roadPts[i - 1][1] },
            { lat: roadPts[i][0], lng: roadPts[i][1] }
          )
      );
    }
    const totalDist = cumDist[cumDist.length - 1] || 1;
    const initBearing = computeBearing(roadPts[0], roadPts[1]);

    if (vehicleMarker) routeLayer.removeLayer(vehicleMarker);
    vehicleMarker = L.marker(roadPts[0], {
      icon: L.divIcon({
        className: 'vehicle-marker',
        html: `<div class="vehicle-rotator" id="activeVehicleRotator" style="transform:rotate(${initBearing.toFixed(1)}deg)">${getVehicleSvg(vehicleMode)}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      }),
      zIndexOffset: 1000,
    }).addTo(routeLayer);

    const durationMs = Math.max(5500, Math.min(18000, totalDist * 55));
    const startTime = performance.now();
    let currentBearing = initBearing;

    function step(now) {
      if (!state.isAnimating) return;
      const elapsed = now - startTime;
      const targetDist = ((elapsed % durationMs) / durationMs) * totalDist;

      let lo = 0;
      let hi = cumDist.length - 2;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cumDist[mid] <= targetDist) lo = mid;
        else hi = mid - 1;
      }

      const segLen = cumDist[lo + 1] - cumDist[lo] || 0.0001;
      const frac = Math.max(0, Math.min(1, (targetDist - cumDist[lo]) / segLen));
      const p1 = roadPts[lo];
      const p2 = roadPts[lo + 1];
      const lat = p1[0] + (p2[0] - p1[0]) * frac;
      const lng = p1[1] + (p2[1] - p1[1]) * frac;

      vehicleMarker.setLatLng([lat, lng]);

      const lookIdx = Math.min(lo + 2, roadPts.length - 1);
      const targetBearing = computeBearing(p1, roadPts[lookIdx]);
      currentBearing = lerpAngle(currentBearing, targetBearing, 0.22);
      const rotEl = document.getElementById('activeVehicleRotator');
      if (rotEl) {
        rotEl.style.transform = `rotate(${currentBearing.toFixed(1)}deg)`;
      }

      state.animFrame = requestAnimationFrame(step);
    }

    state.animFrame = requestAnimationFrame(step);
  }

  // ---- Open Multi-Day Itinerary With Real Road Routing ----
  async function openItinerary(itinId, dayIndex) {
    const st = getCurrentState();
    const itin = st.itineraries.find((i) => i.id === itinId);
    if (!itin) return;

    const reqId = ++state.routeRequestSeq;
    stopRouteAnimation();
    routeLayer.clearLayers();
    vehicleMarker = null;

    state.activeItineraryId = itin.id;
    state.activeDayIndex = dayIndex;
    state.customRouteStops = [];

    const vMode = itin.travelMode === 'bus' ? 'bus' : 'road';
    let focusStops = [];

    if (dayIndex === -1) {
      focusStops = getUniqueStopsFromItinerary(itin);
      routeBannerTitle.textContent = itin.title;
      routeDayLabel.textContent = `All ${itin.daysCount} Days`;
      routeDayLabel.classList.remove('hidden');
      routeStops.textContent = `${focusStops.length} places`;
    } else {
      const day = itin.days[dayIndex];
      focusStops = day.stops.map((id) => placesById[id]).filter(Boolean);
      routeBannerTitle.textContent = day.title;
      routeDayLabel.textContent = `Day ${day.day} / ${itin.daysCount}`;
      routeDayLabel.classList.remove('hidden');
      routeStops.textContent = `${focusStops.length} ${focusStops.length === 1 ? 'place' : 'places'}`;
    }

    routeModeBadge.innerHTML = vMode === 'bus' ? '&#128652; Bus Route' : '&#128663; Loading Road...';
    const est = estimateRoadStats(focusStops, vMode);
    routeDistance.textContent = est.km > 0 ? `~${est.km} km` : 'Local';
    routeTime.textContent = est.hoursText;

    dayNavControls.classList.remove('hidden');
    prevDayBtn.disabled = dayIndex <= -1;
    nextDayBtn.disabled = dayIndex >= itin.days.length - 1;
    allDaysBtn.disabled = dayIndex === -1;
    openGmapsRoute.href = buildGmapsRouteUrl(focusStops);
    routeBanner.classList.remove('hidden');

    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());
    panelScroll.scrollTop = 0;

    if (!state.mapHidden) {
      if (focusStops.length === 1) {
        map.flyTo([focusStops[0].lat, focusStops[0].lng], 10, { duration: 0.8 });
      } else if (focusStops.length >= 2) {
        map.flyToBounds(L.latLngBounds(focusStops.map((s) => [s.lat, s.lng])), {
          padding: isMobile() ? [48, 74] : [72, 76],
          duration: 0.85,
        });
      }
    }

    let fullAnimPts = [];
    let realKm = 0;
    let realMins = 0;
    let anyReal = false;
    const outlineCol = st.theme['--emerald-950'] || '#0c2b22';

    if (dayIndex === -1) {
      const legPromises = itin.days.map((d, idx) => {
        const stops = d.stops.map((id) => placesById[id]).filter(Boolean);
        if (stops.length < 2) return Promise.resolve(null);
        return fetchRealRoadRoute(stops, idx).then((res) => ({ idx, res }));
      });
      const legResults = await Promise.all(legPromises);
      if (reqId !== state.routeRequestSeq) return;

      legResults.forEach((item) => {
        if (!item) return;
        const { idx, res } = item;
        const col = DAY_COLORS[idx % DAY_COLORS.length];
        realKm += res.km;
        realMins += res.mins;
        if (res.isReal) anyReal = true;
        fullAnimPts = fullAnimPts.concat(res.pts);

        L.polyline(res.pts, { color: outlineCol, weight: 8, opacity: 0.16, lineCap: 'round', interactive: false }).addTo(routeLayer);
        L.polyline(res.pts, { color: col, weight: 4.2, opacity: 0.96, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(routeLayer);
      });
    } else if (focusStops.length >= 2) {
      const res = await fetchRealRoadRoute(focusStops, dayIndex);
      if (reqId !== state.routeRequestSeq) return;
      const col = DAY_COLORS[dayIndex % DAY_COLORS.length];
      realKm = res.km;
      realMins = res.mins;
      anyReal = res.isReal;
      fullAnimPts = res.pts;

      L.polyline(res.pts, { color: outlineCol, weight: 9, opacity: 0.2, lineCap: 'round', interactive: false }).addTo(routeLayer);
      L.polyline(res.pts, { color: col, weight: 4.5, opacity: 0.98, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(routeLayer);
    }

    if (realKm > 0) {
      const adjMins = vMode === 'bus' ? Math.round(realMins * 1.25) : realMins;
      routeDistance.textContent = `${realKm} km${anyReal ? ' road' : ' est.'}`;
      routeTime.textContent = formatDuration(adjMins);
    }
    routeModeBadge.innerHTML =
      vMode === 'bus'
        ? anyReal ? '&#128652; Bus Road' : '&#128652; Bus Est.'
        : anyReal ? '&#128663; Live Road' : '&#128663; Road Est.';

    playRouteBtn.classList.toggle('hidden', fullAnimPts.length < 2);
    playRouteBtn.onclick = () => {
      if (state.isAnimating) stopRouteAnimation();
      else startVehicleAnimation(fullAnimPts, vMode);
    };
    if (fullAnimPts.length >= 2 && !state.mapHidden) {
      startVehicleAnimation(fullAnimPts, vMode);
    }
  }

  function clearActiveRoute() {
    state.routeRequestSeq++;
    stopRouteAnimation();
    routeLayer.clearLayers();
    vehicleMarker = null;
    state.activeItineraryId = null;
    state.activeDayIndex = -1;
    state.customRouteStops = [];
    routeBanner.classList.add('hidden');
    dayNavControls.classList.add('hidden');
    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());
  }

  async function plotCustomRoute() {
    const st = getCurrentState();
    const from = placesById[routeFrom.value];
    const to = placesById[routeTo.value];
    if (!from || !to || from.id === to.id) return;

    if (state.mapHidden) toggleMapVisibility(false);

    const reqId = ++state.routeRequestSeq;
    stopRouteAnimation();
    routeLayer.clearLayers();
    vehicleMarker = null;
    state.activeItineraryId = null;
    state.activeDayIndex = -1;

    const north = from.lat >= to.lat ? from : to;
    const south = from.lat >= to.lat ? to : from;
    const stops = [from];
    const dist = haversineKm(from, to);

    if (dist > 140) {
      st.places
        .filter(
          (p) => p.id !== from.id && p.id !== to.id && p.lat < north.lat - 0.35 && p.lat > south.lat + 0.35
        )
        .sort(
          (a, b) =>
            Math.abs(haversineKm(from, a) + haversineKm(a, to) - dist) -
            Math.abs(haversineKm(from, b) + haversineKm(b, to) - dist)
        )
        .slice(0, dist > 260 ? 2 : 1)
        .sort((a, b) => (from.lat > to.lat ? b.lat - a.lat : a.lat - b.lat))
        .forEach((mid) => stops.push(mid));
    }
    stops.push(to);
    state.customRouteStops = stops;

    routeBannerTitle.textContent = `${from.shortName} → ${to.shortName}`;
    routeDayLabel.classList.add('hidden');
    dayNavControls.classList.add('hidden');
    routeModeBadge.innerHTML = '&#128663; Loading Road...';
    const est = estimateRoadStats(stops, 'road');
    routeDistance.textContent = `~${est.km} km`;
    routeTime.textContent = est.hoursText;
    routeStops.textContent = `${stops.length} stops`;
    openGmapsRoute.href = buildGmapsRouteUrl(stops);
    routeBanner.classList.remove('hidden');

    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());

    if (!state.mapHidden) {
      map.flyToBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng])), {
        padding: isMobile() ? [48, 74] : [64, 70],
        duration: 0.85,
      });
    }

    const res = await fetchRealRoadRoute(stops);
    if (reqId !== state.routeRequestSeq) return;

    L.polyline(res.pts, {
      color: st.theme['--emerald-900'] || '#144536',
      weight: 9,
      opacity: 0.2,
      lineCap: 'round',
      interactive: false,
    }).addTo(routeLayer);
    L.polyline(res.pts, {
      color: st.theme['--gold-500'] || '#c8923a',
      weight: 4.5,
      opacity: 0.98,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(routeLayer);

    routeDistance.textContent = `${res.km} km${res.isReal ? ' road' : ' est.'}`;
    routeTime.textContent = formatDuration(res.mins);
    routeModeBadge.innerHTML = res.isReal ? '&#128663; Live Road' : '&#128663; Road Est.';

    playRouteBtn.classList.remove('hidden');
    playRouteBtn.onclick = () => {
      if (state.isAnimating) stopRouteAnimation();
      else startVehicleAnimation(res.pts, 'road');
    };
    if (!state.mapHidden) {
      startVehicleAnimation(res.pts, 'road');
      if (isMobile()) setSheetMode('collapsed');
    }
  }

  function selectPlace(id, { openTab = true, pan = true } = {}) {
    const place = placesById[id];
    if (!place) return;
    state.selectedId = id;
    renderDetail(place);
    renderPlaces();
    if (openTab) {
      switchTab('detail');
      if (isMobile() && state.sheetMode === 'collapsed') setSheetMode('normal');
    }
    if (pan && !state.mapHidden) {
      map.flyTo([place.lat, place.lng], Math.max(map.getZoom(), 9), { duration: 0.85 });
    }
  }

  function populateDropdowns() {
    const st = getCurrentState();
    const opts = st.places
      .map((p) => `<option value="${p.id}">${p.shortName} (${p.district})</option>`)
      .join('');
    routeFrom.innerHTML = opts;
    routeTo.innerHTML = opts;
    routeFrom.value = placesById[st.defaultFromId] ? st.defaultFromId : st.places[0].id;
    routeTo.value = placesById[st.defaultToId]
      ? st.defaultToId
      : st.places[Math.min(1, st.places.length - 1)].id;

    foodPlaceFilter.innerHTML =
      `<option value="all">All ${escapeHtml(st.shortName)} — Top Rated First</option>` +
      st.places.map((p) => `<option value="${p.id}">${p.shortName} (${p.district})</option>`).join('');

    if (stayPlaceFilter) {
      stayPlaceFilter.innerHTML =
        `<option value="all">All ${escapeHtml(st.shortName)} — Verified Top Rated</option>` +
        st.places.map((p) => `<option value="${p.id}">${p.shortName} (${p.district})</option>`).join('');
    }
  }

  function fitAllState() {
    if (state.mapHidden) return;
    const st = getCurrentState();
    map.flyToBounds(L.latLngBounds(st.places.map((p) => [p.lat, p.lng])), {
      padding: [42, 42],
      duration: 0.85,
    });
  }

  function applyStateTheme(st) {
    const rootStyle = document.documentElement.style;
    Object.entries(st.theme).forEach(([key, value]) => {
      if (key.startsWith('--')) rootStyle.setProperty(key, value);
    });
    if (metaThemeColor && st.theme.metaThemeColor) {
      metaThemeColor.setAttribute('content', st.theme.metaThemeColor);
    }
    document.title = `${st.name} Travel Atlas — Incredible India Road Trips, Bus Itineraries, Food & Stays`;
    if (brandTitle) brandTitle.textContent = st.atlasTitle;
    if (brandSubtitle) brandSubtitle.textContent = st.subtitle;
    if (foodHeroImg) {
      foodHeroImg.src = st.foodHero;
      foodHeroImg.alt = st.foodHeroAlt || `${st.name} cuisine`;
    }
    if (foodHeroTitle) foodHeroTitle.textContent = st.foodHeroTitle;
    if (foodHeroSub) foodHeroSub.textContent = st.foodHeroSub;

    const sg = getStayGuideForState(st.id);
    if (sg) {
      if (stayHeroImg) {
        stayHeroImg.src = sg.heroImg;
        stayHeroImg.alt = `Scenic stay in ${st.name}`;
      }
      if (stayHeroTitle) stayHeroTitle.textContent = sg.heroTitle;
      if (stayHeroSub) stayHeroSub.textContent = sg.heroSub;
    }

    if (searchInput) searchInput.placeholder = st.searchPlaceholder;
    if (stateSelect) stateSelect.value = st.id;
  }

  function switchState(nextStateId, { updateHash = true, fly = true } = {}) {
    if (!INDIA_STATES[nextStateId]) return;
    state.activeStateId = nextStateId;
    const st = getCurrentState();
    placesById = Object.fromEntries(st.places.map((p) => [p.id, p]));

    // Reset filters & active route cleanly when changing state
    state.routeRequestSeq++;
    stopRouteAnimation();
    routeLayer.clearLayers();
    vehicleMarker = null;
    state.activeItineraryId = null;
    state.activeDayIndex = -1;
    state.customRouteStops = [];
    state.category = 'all';
    state.search = '';
    state.tierFilter = 'all';
    state.modeFilter = 'all';
    state.foodPlaceFilter = 'all';
    state.stayTierFilter = 'all';
    state.stayPlaceFilter = 'all';
    state.selectedId = null;

    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    routeBanner.classList.add('hidden');
    dayNavControls.classList.add('hidden');
    modeChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.mode === 'all'));
    durationChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.tier === 'all'));
    if (stayTierChips) {
      stayTierChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.stayTier === 'all'));
    }

    applyStateTheme(st);
    renderStateBoundary(st);
    populateDropdowns();
    renderCategoryChips();
    renderLegend();
    renderItinerariesList();
    renderFoodTab();
    renderStaysTab();
    renderDetail(placesById[st.defaultPlaceId] || st.places[0]);
    renderPlaces();

    try {
      window.localStorage.setItem('indiaAtlasState', st.id);
    } catch (_) {
      // Ignore storage errors
    }
    if (updateHash) {
      const targetHash = `#${st.id}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }

    panelScroll.scrollTop = 0;
    if (fly && !state.mapHidden) {
      setTimeout(() => fitAllState(), 80);
    }
  }

  // ---- Events ----
  if (stateSelect) {
    stateSelect.addEventListener('change', (e) => {
      switchState(e.target.value, { updateHash: true, fly: true });
    });
  }

  window.addEventListener('hashchange', () => {
    const hashId = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (hashId && INDIA_STATES[hashId] && hashId !== state.activeStateId) {
      switchState(hashId, { updateHash: false, fly: true });
    }
  });

  toggleMapBtn.addEventListener('click', () => toggleMapVisibility());

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      if (isMobile() && state.sheetMode === 'collapsed') setSheetMode('normal');
    });
  });

  modeChips.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.modeFilter = chip.dataset.mode;
      modeChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      renderItinerariesList();
    });
  });

  durationChips.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.tierFilter = chip.dataset.tier;
      durationChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      renderItinerariesList();
    });
  });

  foodPlaceFilter.addEventListener('change', (e) => {
    state.foodPlaceFilter = e.target.value;
    renderFoodTab();
  });

  if (stayTierChips) {
    stayTierChips.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.stayTierFilter = chip.dataset.stayTier;
        stayTierChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        renderStaysTab();
      });
    });
  }

  if (stayPlaceFilter) {
    stayPlaceFilter.addEventListener('change', (e) => {
      state.stayPlaceFilter = e.target.value;
      renderStaysTab();
    });
  }

  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    clearSearchBtn.classList.toggle('hidden', !state.search);
    renderPlaces();
  });

  clearSearchBtn.addEventListener('click', () => {
    state.search = '';
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    renderPlaces();
  });

  swapRouteBtn.addEventListener('click', () => {
    const tmp = routeFrom.value;
    routeFrom.value = routeTo.value;
    routeTo.value = tmp;
  });

  plotCustomRouteBtn.addEventListener('click', plotCustomRoute);
  clearRouteBtn.addEventListener('click', clearActiveRoute);
  closeRouteBanner.addEventListener('click', clearActiveRoute);
  fitAllBtn.addEventListener('click', fitAllState);

  prevDayBtn.addEventListener('click', () => {
    if (state.activeItineraryId && state.activeDayIndex > -1) {
      openItinerary(state.activeItineraryId, state.activeDayIndex - 1);
    }
  });
  nextDayBtn.addEventListener('click', () => {
    const itin = getActiveItinerary();
    if (itin && state.activeDayIndex < itin.days.length - 1) {
      openItinerary(itin.id, state.activeDayIndex + 1);
    }
  });
  allDaysBtn.addEventListener('click', () => {
    if (state.activeItineraryId) openItinerary(state.activeItineraryId, -1);
  });

  layerToggleBtn.addEventListener('click', () => {
    map.removeLayer(tileLayers[state.layerIndex].layer);
    state.layerIndex = (state.layerIndex + 1) % tileLayers.length;
    tileLayers[state.layerIndex].layer.addTo(map);
    layerLabel.textContent = tileLayers[state.layerIndex].label;
  });

  sheetToggle.addEventListener('click', () => {
    if (state.sheetMode === 'normal') setSheetMode('expanded');
    else if (state.sheetMode === 'expanded') setSheetMode('collapsed');
    else setSheetMode('normal');
  });

  window.addEventListener('resize', () => {
    if (!isMobile()) {
      sidePanel.classList.remove('collapsed', 'expanded');
    }
    if (!state.mapHidden) map.invalidateSize();
  });

  // ---- Boot ----
  switchState(state.activeStateId, { updateHash: false, fly: false });
  setTimeout(() => fitAllState(), 150);
})();
