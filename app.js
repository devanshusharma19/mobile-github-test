/* Kerala Travel Atlas — Interactive Map, Filtering & Animated Routing */

(function () {
  'use strict';

  // ---- State ----
  const state = {
    category: 'all',
    search: '',
    selectedId: null,
    activeRouteId: null,
    activeRouteStops: [], // array of place objects
    activeRouteTitle: '',
    layerIndex: 0,
    sheetMode: 'normal', // 'collapsed' | 'normal' | 'expanded'
    isAnimating: false,
    animFrame: null,
  };

  const placesById = Object.fromEntries(KERALA_PLACES.map((p) => [p.id, p]));

  // ---- Map Initialization ----
  const KERALA_CENTER = [10.42, 76.28];
  const map = L.map('map', {
    center: KERALA_CENTER,
    zoom: 7,
    minZoom: 6,
    maxZoom: 16,
    zoomControl: true,
    scrollWheelZoom: true,
  });

  // Free public tile layers (no API key needed)
  const tileLayers = [
    {
      label: 'Map',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri &mdash; OpenStreetMap contributors',
          maxZoom: 18,
        }
      ),
    },
    {
      label: 'Satellite',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 18,
        }
      ),
    },
    {
      label: 'Street',
      layer: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 18,
        }
      ),
    },
  ];

  tileLayers[0].layer.addTo(map);

  // Subtle Kerala state highlight polygon
  L.polygon(KERALA_BOUNDARY, {
    color: '#1b5e4a',
    weight: 2,
    opacity: 0.45,
    fillColor: '#2b7a60',
    fillOpacity: 0.08,
    dashArray: '5 6',
    interactive: false,
  }).addTo(map);

  // Feature groups for markers & active route layers
  const markersLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const markersById = {};
  let travelerMarker = null;

  // ---- DOM Elements ----
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const categoryChips = document.getElementById('categoryChips');
  const placesList = document.getElementById('placesList');
  const placeCount = document.getElementById('placeCount');
  const curatedRoutesList = document.getElementById('curatedRoutesList');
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
  const routeDistance = document.getElementById('routeDistance');
  const routeTime = document.getElementById('routeTime');
  const routeStops = document.getElementById('routeStops');
  const playRouteBtn = document.getElementById('playRouteBtn');
  const openGmapsRoute = document.getElementById('openGmapsRoute');
  const closeRouteBanner = document.getElementById('closeRouteBanner');
  const sidePanel = document.getElementById('sidePanel');
  const sheetToggle = document.getElementById('sheetToggle');
  const panelScroll = document.getElementById('panelScroll');
  const mapLegend = document.getElementById('mapLegend');

  // ---- Utilities ----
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

  function estimateRoadStats(stops) {
    if (stops.length < 2) return { km: 0, hoursText: '0 min' };
    let totalKm = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const straight = haversineKm(stops[i], stops[i + 1]);
      // Slightly higher winding factor if either stop is a hill station
      const hilly = stops[i].category === 'hills' || stops[i + 1].category === 'hills';
      totalKm += straight * (hilly ? 1.45 : 1.3);
    }
    const km = Math.round(totalKm);
    const totalMinutes = Math.round((km / 42) * 60);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const hoursText = hrs === 0 ? `${mins} min` : mins === 0 ? `${hrs} hr` : `${hrs}h ${mins}m`;
    return { km, hoursText };
  }

  // Create gently curved intermediate points between stops for a sleek map arc
  function buildSmoothPath(stops) {
    const pts = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      const steps = 18;
      const dx = b.lng - a.lng;
      const dy = b.lat - a.lat;
      const dist = Math.hypot(dx, dy);
      const curveOffset = Math.min(dist * 0.14, 0.14) * (i % 2 === 0 ? 1 : -1);
      const mx = (a.lng + b.lng) / 2 - (dy / (dist || 1)) * curveOffset;
      const my = (a.lat + b.lat) / 2 + (dx / (dist || 1)) * curveOffset;

      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const lat = (1 - t) * (1 - t) * a.lat + 2 * (1 - t) * t * my + t * t * b.lat;
        const lng = (1 - t) * (1 - t) * a.lng + 2 * (1 - t) * t * mx + t * t * b.lng;
        pts.push([lat, lng]);
      }
    }
    if (stops.length > 0) {
      const last = stops[stops.length - 1];
      pts.push([last.lat, last.lng]);
    }
    return pts;
  }

  function buildGoogleMapsRouteUrl(stops) {
    if (stops.length < 2) return '#';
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

  function buildGoogleMapsPlaceUrl(place) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${place.name}, Kerala, India`
    )}`;
  }

  function isMobile() {
    return window.innerWidth < 900;
  }

  function setSheetMode(mode) {
    if (!isMobile()) return;
    state.sheetMode = mode;
    sidePanel.classList.toggle('collapsed', mode === 'collapsed');
    sidePanel.classList.toggle('expanded', mode === 'expanded');
    sheetToggle.setAttribute('aria-expanded', mode !== 'collapsed' ? 'true' : 'false');
    setTimeout(() => map.invalidateSize(), 360);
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

  // ---- Render Helpers ----
  function renderChipsAndLegend() {
    categoryChips.innerHTML = Object.entries(CATEGORY_META)
      .map(
        ([key, meta]) => `
        <button type="button" class="chip ${key === state.category ? 'active' : ''}" data-category="${key}">
          <span class="chip-dot" style="background:${meta.color}"></span>
          <span>${meta.short}</span>
        </button>`
      )
      .join('');

    mapLegend.innerHTML = Object.entries(CATEGORY_META)
      .filter(([key]) => key !== 'all')
      .map(
        ([, meta]) => `
        <span class="legend-item">
          <span class="legend-dot" style="background:${meta.color}"></span>
          <span>${meta.label}</span>
        </span>`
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
    const q = state.search.trim().toLowerCase();
    return KERALA_PLACES.filter((place) => {
      const matchCat = state.category === 'all' || place.category === state.category;
      if (!matchCat) return false;
      if (!q) return true;
      const haystack = [
        place.name,
        place.district,
        place.region,
        place.tagline,
        place.category,
        ...place.famousFor,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function createPinIcon(place, indexLabel) {
    const color = CATEGORY_META[place.category]?.color || '#1b5e4a';
    const isSelected = state.selectedId === place.id;
    const hasRoute = state.activeRouteStops.length > 0;
    const routeIdx = state.activeRouteStops.findIndex((s) => s.id === place.id);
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

    const label = inRoute ? routeIdx + 1 : indexLabel;
    return L.divIcon({
      className: 'kerala-pin',
      html: `
        <div class="pin-wrap ${isSelected ? 'selected' : ''} ${inRoute ? 'in-route' : ''}" style="--pin-color:${color}">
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
    Object.keys(markersById).forEach((k) => delete markersById[k]);

    // Always show stops that are part of an active route so route context stays intact
    const routeIds = new Set(state.activeRouteStops.map((s) => s.id));
    const displaySet = new Set(filtered.map((p) => p.id));

    KERALA_PLACES.forEach((place, idx) => {
      if (!displaySet.has(place.id) && !routeIds.has(place.id)) return;
      const marker = L.marker([place.lat, place.lng], {
        icon: createPinIcon(place, idx + 1),
        zIndexOffset: state.selectedId === place.id ? 600 : routeIds.has(place.id) ? 300 : 100,
      });

      const catLabel = CATEGORY_META[place.category]?.label || place.category;
      marker.bindPopup(`
        <div class="popup-card">
          <img src="${place.image}" alt="${place.name}" loading="lazy" />
          <div class="popup-body">
            <div class="popup-cat">${catLabel} &middot; ${place.district}</div>
            <h4>${place.name}</h4>
            <p>${place.tagline}</p>
            <button type="button" class="popup-btn" data-open-detail="${place.id}">Explore Guide &amp; How to Reach</button>
          </div>
        </div>
      `);

      marker.on('click', () => {
        selectPlace(place.id, { openTab: false, pan: true });
      });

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
      markersById[place.id] = marker;
    });
  }

  function renderPlaces() {
    const filtered = getFilteredPlaces();
    placeCount.textContent = filtered.length;
    renderMarkers(filtered);

    if (filtered.length === 0) {
      const safeQ = state.search
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
      placesList.innerHTML = `<div class="empty-state">No places matched &ldquo;${safeQ}&rdquo;. Try searching Munnar, Alleppey, or beach.</div>`;
      return;
    }

    placesList.innerHTML = filtered
      .map((place, i) => {
        const meta = CATEGORY_META[place.category];
        const selectedClass = state.selectedId === place.id ? 'selected' : '';
        return `
          <button
            type="button"
            class="place-card ${selectedClass}"
            data-id="${place.id}"
            style="animation-delay:${Math.min(i * 35, 320)}ms"
          >
            <div class="card-thumb">
              <img src="${place.image}" alt="${place.name}" loading="lazy" />
            </div>
            <div class="card-body">
              <div>
                <div class="card-top">
                  <span class="cat-badge" style="--badge-color:${meta.color}">${meta.label}</span>
                  <span class="card-region">${place.district}</span>
                </div>
                <div class="card-title">${place.name}</div>
                <div class="card-tagline">${place.tagline}</div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    placesList.querySelectorAll('.place-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectPlace(card.dataset.id, { openTab: true, pan: true });
      });
    });
  }

  function renderDetail(place) {
    if (!place) {
      detailContent.innerHTML = `
        <div class="empty-state">
          <p>Tap any pin on the map or pick a destination in <strong>Explore</strong> to view what it&apos;s famous for, best time to visit, and how to reach.</p>
        </div>`;
      return;
    }

    const meta = CATEGORY_META[place.category];
    detailContent.innerHTML = `
      <button type="button" class="back-link" id="backToExploreBtn">&#8592; Back to all places</button>

      <div class="detail-hero">
        <img src="${place.image}" alt="${place.name}" />
        <div class="detail-hero-overlay">
          <span class="detail-meta-pill" style="background:${meta.color}">${meta.label}</span>
          <h2>${place.name}</h2>
          <div class="detail-location">${place.district} &middot; ${place.region}</div>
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
        <h3>About ${place.name}</h3>
        <p class="detail-about">${place.about}</p>
      </div>

      <div class="detail-section">
        <h3>What It&apos;s Famous For</h3>
        <ul class="famous-list">
          ${place.famousFor.map((item) => `<li>${item}</li>`).join('')}
        </ul>
      </div>

      <div class="detail-section">
        <h3>How to Reach</h3>
        <div class="reach-grid">
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#9992;</div>
            <div>
              <div class="reach-title">By Air</div>
              <div class="reach-text">${place.reach.air}</div>
            </div>
          </div>
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#128642;</div>
            <div>
              <div class="reach-title">By Rail</div>
              <div class="reach-text">${place.reach.rail}</div>
            </div>
          </div>
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#128663;</div>
            <div>
              <div class="reach-title">By Road</div>
              <div class="reach-text">${place.reach.road}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-actions">
        <button type="button" class="primary-btn" id="routeFromHereBtn">Start Route Here</button>
        <button type="button" class="secondary-btn" id="routeToHereBtn">Route To Here</button>
        <a
          href="${buildGoogleMapsPlaceUrl(place)}"
          target="_blank"
          rel="noopener noreferrer"
          class="secondary-btn span-2"
        >
          Open in Google Maps &#8599;
        </a>
      </div>
    `;

    document.getElementById('backToExploreBtn').addEventListener('click', () => switchTab('explore'));
    document.getElementById('routeFromHereBtn').addEventListener('click', () => {
      routeFrom.value = place.id;
      if (routeTo.value === place.id) {
        routeTo.value = place.id === 'alleppey' ? 'munnar' : 'alleppey';
      }
      plotCustomRoute();
      switchTab('routes');
    });
    document.getElementById('routeToHereBtn').addEventListener('click', () => {
      routeTo.value = place.id;
      if (routeFrom.value === place.id) {
        routeFrom.value = place.id === 'fort-kochi' ? 'kovalam' : 'fort-kochi';
      }
      plotCustomRoute();
      switchTab('routes');
    });
  }

  function populateRouteDropdowns() {
    const optionsHtml = KERALA_PLACES.map(
      (p) => `<option value="${p.id}">${p.name} (${p.district})</option>`
    ).join('');
    routeFrom.innerHTML = optionsHtml;
    routeTo.innerHTML = optionsHtml;
    routeFrom.value = 'fort-kochi';
    routeTo.value = 'alleppey';
  }

  const SHORT_NAMES = {
    bekal: 'Bekal',
    kannur: 'Kannur',
    wayanad: 'Wayanad',
    kozhikode: 'Kozhikode',
    athirappilly: 'Athirappilly',
    'fort-kochi': 'Fort Kochi',
    munnar: 'Munnar',
    thekkady: 'Thekkady',
    vagamon: 'Vagamon',
    kumarakom: 'Kumarakom',
    alleppey: 'Alleppey',
    ashtamudi: 'Ashtamudi',
    jatayu: 'Jatayu',
    varkala: 'Varkala',
    trivandrum: 'Trivandrum',
    kovalam: 'Kovalam',
  };

  function renderCuratedRoutes() {
    curatedRoutesList.innerHTML = CURATED_ROUTES.map((route) => {
      const stops = route.stops.map((id) => placesById[id]).filter(Boolean);
      const stats = estimateRoadStats(stops);
      const stopLabels = stops
        .slice(0, 5)
        .map((s) => SHORT_NAMES[s.id] || s.name)
        .join(' <span class="stop-arrow">&rarr;</span> ');
      const extra = stops.length > 5 ? ` <span class="stop-arrow">+${stops.length - 5} more</span>` : '';
      return `
        <button
          type="button"
          class="route-card ${state.activeRouteId === route.id ? 'active' : ''}"
          data-route-id="${route.id}"
        >
          <div class="route-card-head">
            <span class="route-badge">${route.badge}</span>
            <span class="route-days">${route.duration} &middot; ~${stats.km} km</span>
          </div>
          <h3>${route.name}</h3>
          <p>${route.description}</p>
          <div class="route-stops-preview">${stopLabels}${extra}</div>
        </button>
      `;
    }).join('');

    curatedRoutesList.querySelectorAll('.route-card').forEach((card) => {
      card.addEventListener('click', () => {
        const route = CURATED_ROUTES.find((r) => r.id === card.dataset.routeId);
        if (route) activateRoute(route.id, route.name, route.stops.map((id) => placesById[id]));
      });
    });
  }

  // ---- Selection & Routing Actions ----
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

    if (pan) {
      const targetZoom = Math.max(map.getZoom(), 9);
      map.flyTo([place.lat, place.lng], targetZoom, { duration: 0.9, easeLinearity: 0.25 });
    }
  }

  function stopRouteAnimation() {
    if (state.animFrame) {
      cancelAnimationFrame(state.animFrame);
      state.animFrame = null;
    }
    state.isAnimating = false;
    playRouteBtn.innerHTML = '&#9654; Play';
  }

  function clearActiveRoute() {
    stopRouteAnimation();
    routeLayer.clearLayers();
    travelerMarker = null;
    state.activeRouteId = null;
    state.activeRouteStops = [];
    state.activeRouteTitle = '';
    routeBanner.classList.add('hidden');
    renderCuratedRoutes();
    renderMarkers(getFilteredPlaces());
  }

  function startRouteAnimation(smoothPts) {
    stopRouteAnimation();
    if (!smoothPts || smoothPts.length < 2) return;
    state.isAnimating = true;
    playRouteBtn.innerHTML = '&#10074;&#10074; Pause';

    if (!travelerMarker) {
      travelerMarker = L.marker(smoothPts[0], {
        icon: L.divIcon({
          className: 'traveler-marker',
          html: '<div class="traveler-dot"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        zIndexOffset: 1000,
      }).addTo(routeLayer);
    }

    const durationMs = Math.max(3800, Math.min(9000, smoothPts.length * 42));
    const startTime = performance.now();

    function step(now) {
      if (!state.isAnimating) return;
      const elapsed = now - startTime;
      const progress = (elapsed % durationMs) / durationMs;
      const exactIdx = progress * (smoothPts.length - 1);
      const i = Math.floor(exactIdx);
      const next = Math.min(i + 1, smoothPts.length - 1);
      const frac = exactIdx - i;

      const lat = smoothPts[i][0] + (smoothPts[next][0] - smoothPts[i][0]) * frac;
      const lng = smoothPts[i][1] + (smoothPts[next][1] - smoothPts[i][1]) * frac;
      travelerMarker.setLatLng([lat, lng]);

      state.animFrame = requestAnimationFrame(step);
    }

    state.animFrame = requestAnimationFrame(step);
  }

  function activateRoute(routeId, title, stops) {
    if (!stops || stops.length < 2) return;
    stopRouteAnimation();
    routeLayer.clearLayers();
    travelerMarker = null;

    state.activeRouteId = routeId;
    state.activeRouteStops = stops;
    state.activeRouteTitle = title;

    const smoothPts = buildSmoothPath(stops);

    // Subtle soft glow under route line
    L.polyline(smoothPts, {
      color: '#144536',
      weight: 9,
      opacity: 0.22,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(routeLayer);

    // Main animated flowing dashed route line
    L.polyline(smoothPts, {
      color: '#c8923a',
      weight: 4,
      opacity: 0.96,
      lineCap: 'round',
      lineJoin: 'round',
      className: 'animated-route-line',
      interactive: false,
    }).addTo(routeLayer);

    const stats = estimateRoadStats(stops);
    routeBannerTitle.textContent = title;
    routeDistance.textContent = `~${stats.km} km road`;
    routeTime.textContent = `~${stats.hoursText} drive`;
    routeStops.textContent = `${stops.length} stops`;
    openGmapsRoute.href = buildGoogleMapsRouteUrl(stops);
    routeBanner.classList.remove('hidden');

    renderCuratedRoutes();
    renderMarkers(getFilteredPlaces());

    const bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lng]));
    map.flyToBounds(bounds, { padding: isMobile() ? [48, 60] : [64, 64], duration: 1.0 });

    // Store path for replay button
    playRouteBtn.onclick = () => {
      if (state.isAnimating) {
        stopRouteAnimation();
      } else {
        startRouteAnimation(smoothPts);
      }
    };

    // Auto-start traveler dot animation smoothly
    setTimeout(() => startRouteAnimation(smoothPts), 600);

    if (isMobile()) setSheetMode('collapsed');
  }

  function plotCustomRoute() {
    const from = placesById[routeFrom.value];
    const to = placesById[routeTo.value];
    if (!from || !to) return;
    if (from.id === to.id) {
      routeBannerTitle.textContent = 'Pick two different places';
      routeDistance.textContent = '0 km';
      routeTime.textContent = 'Same location';
      routeStops.textContent = '1 stop';
      routeBanner.classList.remove('hidden');
      return;
    }

    // Automatically add scenic midpoints if traveling far north-to-south
    const north = from.lat >= to.lat ? from : to;
    const south = from.lat >= to.lat ? to : from;
    const stops = [from];
    const dist = haversineKm(from, to);

    if (dist > 140) {
      const candidates = KERALA_PLACES.filter(
        (p) =>
          p.id !== from.id &&
          p.id !== to.id &&
          p.lat < north.lat - 0.35 &&
          p.lat > south.lat + 0.35
      );
      // Pick up to 2 iconic stops near the route corridor
      candidates
        .sort((a, b) => {
          const da = Math.abs(haversineKm(from, a) + haversineKm(a, to) - dist);
          const db = Math.abs(haversineKm(from, b) + haversineKm(b, to) - dist);
          return da - db;
        })
        .slice(0, dist > 260 ? 2 : 1)
        .sort((a, b) => (from.lat > to.lat ? b.lat - a.lat : a.lat - b.lat))
        .forEach((mid) => stops.push(mid));
    }

    stops.push(to);
    activateRoute('custom', `${from.name} → ${to.name}`, stops);
  }

  function fitAllKerala() {
    const bounds = L.latLngBounds(KERALA_PLACES.map((p) => [p.lat, p.lng]));
    map.flyToBounds(bounds, { padding: [44, 44], duration: 0.9 });
  }

  // ---- Event Listeners ----
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      if (isMobile() && state.sheetMode === 'collapsed') setSheetMode('normal');
    });
  });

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
  fitAllBtn.addEventListener('click', fitAllKerala);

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
    map.invalidateSize();
  });

  // ---- Boot ----
  renderChipsAndLegend();
  populateRouteDropdowns();
  renderCuratedRoutes();
  renderDetail(placesById['alleppey']);
  renderPlaces();

  // Gently frame Kerala once loaded, and preview the Classic South route subtly if desktop
  setTimeout(() => {
    fitAllKerala();
  }, 150);
})();
