/* Kerala Travel Atlas — Interactive Map, Multi-Day Itineraries & Local Food Guide */

(function () {
  'use strict';

  const state = {
    category: 'all',
    search: '',
    selectedId: null,
    tierFilter: 'all',
    foodPlaceFilter: 'all',
    activeItineraryId: null,
    activeDayIndex: -1, // -1 means "All Days" of active itinerary
    customRouteStops: [],
    activeRouteTitle: '',
    layerIndex: 0,
    sheetMode: 'normal',
    isAnimating: false,
    animFrame: null,
  };

  const placesById = Object.fromEntries(KERALA_PLACES.map((p) => [p.id, p]));

  // ---- Map Initialization ----
  const map = L.map('map', {
    center: [10.42, 76.28],
    zoom: 7,
    minZoom: 6,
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

  L.polygon(KERALA_BOUNDARY, {
    color: '#1b5e4a',
    weight: 2,
    opacity: 0.42,
    fillColor: '#2b7a60',
    fillOpacity: 0.07,
    dashArray: '5 6',
    interactive: false,
  }).addTo(map);

  const markersLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  let travelerMarker = null;

  // ---- DOM Refs ----
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const categoryChips = document.getElementById('categoryChips');
  const placesList = document.getElementById('placesList');
  const placeCount = document.getElementById('placeCount');
  const tripCount = document.getElementById('tripCount');
  const durationChips = document.getElementById('durationChips');
  const itinerariesList = document.getElementById('itinerariesList');
  const activeItineraryBox = document.getElementById('activeItineraryBox');
  const foodPlaceFilter = document.getElementById('foodPlaceFilter');
  const foodList = document.getElementById('foodList');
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

  // ---- Utilities ----
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  function estimateRoadStats(stops) {
    if (stops.length < 2) return { km: 0, hoursText: 'Local explore' };
    let totalKm = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const straight = haversineKm(stops[i], stops[i + 1]);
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

  function buildSmoothPath(stops, flipOffset = 0) {
    if (stops.length === 1) return [[stops[0].lat, stops[0].lng]];
    const pts = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      const steps = 18;
      const dx = b.lng - a.lng;
      const dy = b.lat - a.lat;
      const dist = Math.hypot(dx, dy);
      const curveOffset = Math.min(dist * 0.14, 0.13) * ((i + flipOffset) % 2 === 0 ? 1 : -1);
      const mx = (a.lng + b.lng) / 2 - (dy / (dist || 1)) * curveOffset;
      const my = (a.lat + b.lat) / 2 + (dx / (dist || 1)) * curveOffset;

      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const lat = (1 - t) * (1 - t) * a.lat + 2 * (1 - t) * t * my + t * t * b.lat;
        const lng = (1 - t) * (1 - t) * a.lng + 2 * (1 - t) * t * mx + t * t * b.lng;
        pts.push([lat, lng]);
      }
    }
    const last = stops[stops.length - 1];
    pts.push([last.lat, last.lng]);
    return pts;
  }

  function buildGmapsRouteUrl(stops) {
    if (stops.length === 1) return buildGmapsSearchUrl(`${stops[0].name}, Kerala, India`);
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

  function getActiveDisplayedStops() {
    if (state.activeItineraryId) {
      const itin = ITINERARIES.find((i) => i.id === state.activeItineraryId);
      if (itin) {
        if (state.activeDayIndex >= 0 && itin.days[state.activeDayIndex]) {
          return itin.days[state.activeDayIndex].stops.map((id) => placesById[id]).filter(Boolean);
        }
        return getUniqueStopsFromItinerary(itin);
      }
    }
    return state.customRouteStops;
  }

  function isMobile() {
    return window.innerWidth < 768;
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

  // ---- Legend ----
  function renderLegend() {
    const itin = state.activeItineraryId
      ? ITINERARIES.find((i) => i.id === state.activeItineraryId)
      : null;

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
  }

  // ---- Explore ----
  function renderCategoryChips() {
    categoryChips.innerHTML = Object.entries(CATEGORY_META)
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
    const q = state.search.trim().toLowerCase();
    return KERALA_PLACES.filter((place) => {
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
    const color = CATEGORY_META[place.category]?.color || '#1b5e4a';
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
    const activeStops = getActiveDisplayedStops();
    const routeIds = new Set(activeStops.map((s) => s.id));
    const displayIds = new Set(filtered.map((p) => p.id));

    KERALA_PLACES.forEach((place, idx) => {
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
      placesList.innerHTML = `<div class="empty-state">No places matched &ldquo;${escapeHtml(state.search)}&rdquo;. Try searching Munnar, biryani, or beach.</div>`;
      return;
    }

    placesList.innerHTML = filtered
      .map((place, i) => {
        const meta = CATEGORY_META[place.category];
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

  // ---- Food Card Builder ----
  function renderFoodCardHtml(place, spot, showPlaceLabel = true) {
    const gmapsUrl = buildGmapsSearchUrl(spot.query);
    const badgeHtml = spot.rating
      ? `<div>
           <span class="rating-badge">&#9733; ${spot.rating.toFixed(1)}</span>
           <div class="rating-sub">${escapeHtml(spot.reviews)} reviews</div>
         </div>`
      : `<div>
           <span class="rating-badge live-only">Live Score</span>
         </div>`;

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
            ${
              showPlaceLabel
                ? `<button type="button" class="mini-link-btn" data-locate-place="${place.id}">Locate</button>`
                : ''
            }
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="mini-link-btn gmap">
              Reviews &#8599;
            </a>
          </div>
        </div>
      </div>
    `;
  }

  function renderFoodTab() {
    const selectedPlace = state.foodPlaceFilter;
    const rows = [];

    KERALA_PLACES.forEach((place) => {
      if (selectedPlace !== 'all' && place.id !== selectedPlace) return;
      (place.foodSpots || []).forEach((spot) => {
        rows.push({ place, spot });
      });
    });

    // Sort rated spots highest first when viewing all Kerala
    if (selectedPlace === 'all') {
      rows.sort((a, b) => (b.spot.rating || 0) - (a.spot.rating || 0));
    }

    foodList.innerHTML = rows.map(({ place, spot }) => renderFoodCardHtml(place, spot, true)).join('');

    foodList.querySelectorAll('[data-locate-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectPlace(btn.dataset.locatePlace, { openTab: true, pan: true });
      });
    });
  }

  // ---- Detail Guide ----
  function renderDetail(place) {
    if (!place) return;
    const meta = CATEGORY_META[place.category];

    detailContent.innerHTML = `
      <button type="button" class="back-link" id="backToExploreBtn">&#8592; Back to all places</button>

      <div class="detail-hero">
        <img src="${place.image}" alt="${escapeHtml(place.name)}" />
        <div class="detail-hero-overlay">
          <span class="detail-meta-pill" style="background:${meta.color}">${meta.label}</span>
          <h2>${escapeHtml(place.name)}</h2>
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
        <h3>What You&apos;ll See</h3>
        <div class="sights-grid">
          ${(place.mustSee || [])
            .map(
              (s, i) => `
              <div class="sight-card">
                <div class="sight-num">${i + 1}</div>
                <div>
                  <div class="sight-title">${escapeHtml(s.title)}</div>
                  <div class="sight-note">${escapeHtml(s.note)}</div>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="detail-section">
        <h3>About ${escapeHtml(place.name)}</h3>
        <p class="detail-about">${escapeHtml(place.about)}</p>
      </div>

      <div class="detail-section">
        <h3>Best Local Food &amp; Google Ratings</h3>
        <div class="dish-pills">
          ${(place.localDishes || []).map((d) => `<span class="dish-pill">${escapeHtml(d)}</span>`).join('')}
        </div>
        <div class="food-list">
          ${(place.foodSpots || []).map((spot) => renderFoodCardHtml(place, spot, false)).join('')}
        </div>
      </div>

      <div class="detail-section">
        <h3>How to Reach</h3>
        <div class="reach-grid">
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#9992;</div>
            <div>
              <div class="reach-title">By Air</div>
              <div class="reach-text">${escapeHtml(place.reach.air)}</div>
            </div>
          </div>
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#128642;</div>
            <div>
              <div class="reach-title">By Rail</div>
              <div class="reach-text">${escapeHtml(place.reach.rail)}</div>
            </div>
          </div>
          <div class="reach-item">
            <div class="reach-icon" aria-hidden="true">&#128663;</div>
            <div>
              <div class="reach-title">By Road</div>
              <div class="reach-text">${escapeHtml(place.reach.road)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-actions">
        <button type="button" class="primary-btn" id="routeFromHereBtn">Start Route Here</button>
        <button type="button" class="secondary-btn" id="routeToHereBtn">Route To Here</button>
        <a
          href="${buildGmapsSearchUrl(`${place.name}, Kerala, India`)}"
          target="_blank"
          rel="noopener noreferrer"
          class="secondary-btn span-2"
        >
          Open Place &amp; Reviews on Google Maps &#8599;
        </a>
      </div>
    `;

    document.getElementById('backToExploreBtn').addEventListener('click', () => switchTab('explore'));
    document.getElementById('routeFromHereBtn').addEventListener('click', () => {
      routeFrom.value = place.id;
      if (routeTo.value === place.id) routeTo.value = place.id === 'alleppey' ? 'munnar' : 'alleppey';
      plotCustomRoute();
      switchTab('routes');
    });
    document.getElementById('routeToHereBtn').addEventListener('click', () => {
      routeTo.value = place.id;
      if (routeFrom.value === place.id) routeFrom.value = place.id === 'fort-kochi' ? 'kovalam' : 'fort-kochi';
      plotCustomRoute();
      switchTab('routes');
    });
  }

  // ---- Itineraries (Multi-Day + Day-by-Day Route Coloring) ----
  function renderItinerariesList() {
    if (state.activeItineraryId) {
      itinerariesList.classList.add('hidden');
      durationChips.classList.add('hidden');
      activeItineraryBox.classList.remove('hidden');
      renderActiveItineraryBox();
      return;
    }

    activeItineraryBox.classList.add('hidden');
    durationChips.classList.remove('hidden');
    itinerariesList.classList.remove('hidden');

    const filtered = ITINERARIES.filter(
      (it) => state.tierFilter === 'all' || it.tier === state.tierFilter
    );

    itinerariesList.innerHTML = filtered
      .map((itin) => {
        const stops = getUniqueStopsFromItinerary(itin);
        const stats = estimateRoadStats(stops);
        return `
          <button type="button" class="itinerary-card" data-itin-id="${itin.id}">
            <div class="itin-head">
              <span class="route-badge">${escapeHtml(itin.badge)}</span>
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
      card.addEventListener('click', () => {
        openItinerary(card.dataset.itinId, -1);
      });
    });
  }

  function renderActiveItineraryBox() {
    const itin = ITINERARIES.find((i) => i.id === state.activeItineraryId);
    if (!itin) return;

    const allStops = getUniqueStopsFromItinerary(itin);
    const totalStats = estimateRoadStats(allStops);

    activeItineraryBox.innerHTML = `
      <div class="active-itin-header">
        <div class="active-itin-top">
          <span class="route-badge">${itin.daysCount} Days &middot; ~${totalStats.km} km</span>
          <button type="button" class="active-itin-back" id="backToTripsBtn">&larr; All Trips</button>
        </div>
        <h2>${escapeHtml(itin.title)}</h2>
        <div class="active-itin-sub">Tap any Day below to isolate its map route &amp; stops</div>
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
            const dStats = estimateRoadStats(stops);
            const color = DAY_COLORS[idx % DAY_COLORS.length];
            const isSelected = state.activeDayIndex === idx;
            const visible = state.activeDayIndex === -1 || isSelected;
            if (!visible) return '';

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
                <div class="day-footer">
                  <span>&#127976; Stay: <strong>${escapeHtml(d.stay)}</strong></span>
                  <span class="day-food-tag">&#127869; ${escapeHtml(d.foodPick)}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    document.getElementById('backToTripsBtn').addEventListener('click', () => {
      clearActiveRoute();
    });

    activeItineraryBox.querySelectorAll('[data-day-idx]').forEach((chip) => {
      chip.addEventListener('click', () => {
        openItinerary(itin.id, Number(chip.dataset.dayIdx));
      });
    });

    activeItineraryBox.querySelectorAll('[data-day-card]').forEach((card) => {
      card.addEventListener('click', () => {
        openItinerary(itin.id, Number(card.dataset.dayCard));
        if (isMobile()) setSheetMode('collapsed');
      });
    });
  }

  // ---- Route Drawing & Animation ----
  function stopRouteAnimation() {
    if (state.animFrame) {
      cancelAnimationFrame(state.animFrame);
      state.animFrame = null;
    }
    state.isAnimating = false;
    playRouteBtn.innerHTML = '&#9654; Play';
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

    const durationMs = Math.max(3600, Math.min(9500, smoothPts.length * 40));
    const startTime = performance.now();

    function step(now) {
      if (!state.isAnimating) return;
      const elapsed = now - startTime;
      const progress = (elapsed % durationMs) / durationMs;
      const exactIdx = progress * (smoothPts.length - 1);
      const i = Math.floor(exactIdx);
      const next = Math.min(i + 1, smoothPts.length - 1);
      const frac = exactIdx - i;

      travelerMarker.setLatLng([
        smoothPts[i][0] + (smoothPts[next][0] - smoothPts[i][0]) * frac,
        smoothPts[i][1] + (smoothPts[next][1] - smoothPts[i][1]) * frac,
      ]);
      state.animFrame = requestAnimationFrame(step);
    }

    state.animFrame = requestAnimationFrame(step);
  }

  function openItinerary(itinId, dayIndex) {
    const itin = ITINERARIES.find((i) => i.id === itinId);
    if (!itin) return;

    stopRouteAnimation();
    routeLayer.clearLayers();
    travelerMarker = null;

    state.activeItineraryId = itin.id;
    state.activeDayIndex = dayIndex;
    state.customRouteStops = [];

    let animPts = [];
    let focusStops = [];

    if (dayIndex === -1) {
      // Draw each day's route leg in its own vivid color!
      focusStops = getUniqueStopsFromItinerary(itin);
      itin.days.forEach((d, idx) => {
        const stops = d.stops.map((id) => placesById[id]).filter(Boolean);
        if (stops.length < 2) return;
        const pts = buildSmoothPath(stops, idx);
        animPts = animPts.concat(pts);
        const col = DAY_COLORS[idx % DAY_COLORS.length];

        L.polyline(pts, {
          color: '#0c2b22',
          weight: 8,
          opacity: 0.14,
          lineCap: 'round',
          interactive: false,
        }).addTo(routeLayer);

        L.polyline(pts, {
          color: col,
          weight: 4,
          opacity: 0.95,
          lineCap: 'round',
          className: 'animated-route-line',
          interactive: false,
        }).addTo(routeLayer);
      });

      const stats = estimateRoadStats(focusStops);
      routeBannerTitle.textContent = itin.title;
      routeDayLabel.textContent = `All ${itin.daysCount} Days`;
      routeDayLabel.classList.remove('hidden');
      routeDistance.textContent = `~${stats.km} km`;
      routeTime.textContent = `~${stats.hoursText}`;
      routeStops.textContent = `${focusStops.length} places`;
    } else {
      const day = itin.days[dayIndex];
      focusStops = day.stops.map((id) => placesById[id]).filter(Boolean);
      const col = DAY_COLORS[dayIndex % DAY_COLORS.length];

      if (focusStops.length >= 2) {
        animPts = buildSmoothPath(focusStops, dayIndex);
        L.polyline(animPts, {
          color: '#0c2b22',
          weight: 9,
          opacity: 0.2,
          lineCap: 'round',
          interactive: false,
        }).addTo(routeLayer);
        L.polyline(animPts, {
          color: col,
          weight: 4.5,
          opacity: 0.98,
          lineCap: 'round',
          className: 'animated-route-line',
          interactive: false,
        }).addTo(routeLayer);
      }

      const stats = estimateRoadStats(focusStops);
      routeBannerTitle.textContent = day.title;
      routeDayLabel.textContent = `Day ${day.day} / ${itin.daysCount}`;
      routeDayLabel.classList.remove('hidden');
      routeDistance.textContent = stats.km > 0 ? `~${stats.km} km` : 'Local';
      routeTime.textContent = stats.hoursText;
      routeStops.textContent = `${focusStops.length} ${focusStops.length === 1 ? 'place' : 'places'}`;
    }

    dayNavControls.classList.remove('hidden');
    prevDayBtn.disabled = dayIndex <= -1;
    nextDayBtn.disabled = dayIndex >= itin.days.length - 1;
    allDaysBtn.disabled = dayIndex === -1;
    openGmapsRoute.href = buildGmapsRouteUrl(focusStops);
    routeBanner.classList.remove('hidden');

    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());

    if (focusStops.length === 1) {
      map.flyTo([focusStops[0].lat, focusStops[0].lng], 10, { duration: 0.9 });
    } else if (focusStops.length >= 2) {
      const bounds = L.latLngBounds(focusStops.map((s) => [s.lat, s.lng]));
      map.flyToBounds(bounds, { padding: isMobile() ? [48, 72] : [70, 74], duration: 0.95 });
    }

    playRouteBtn.classList.toggle('hidden', animPts.length < 2);
    playRouteBtn.onclick = () => {
      if (state.isAnimating) stopRouteAnimation();
      else startRouteAnimation(animPts);
    };
    if (animPts.length >= 2) {
      setTimeout(() => startRouteAnimation(animPts), 500);
    }
  }

  function clearActiveRoute() {
    stopRouteAnimation();
    routeLayer.clearLayers();
    travelerMarker = null;
    state.activeItineraryId = null;
    state.activeDayIndex = -1;
    state.customRouteStops = [];
    routeBanner.classList.add('hidden');
    dayNavControls.classList.add('hidden');
    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());
  }

  function plotCustomRoute() {
    const from = placesById[routeFrom.value];
    const to = placesById[routeTo.value];
    if (!from || !to || from.id === to.id) return;

    stopRouteAnimation();
    routeLayer.clearLayers();
    travelerMarker = null;
    state.activeItineraryId = null;
    state.activeDayIndex = -1;

    const north = from.lat >= to.lat ? from : to;
    const south = from.lat >= to.lat ? to : from;
    const stops = [from];
    const dist = haversineKm(from, to);

    if (dist > 140) {
      KERALA_PLACES.filter(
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

    const pts = buildSmoothPath(stops);
    L.polyline(pts, { color: '#144536', weight: 9, opacity: 0.2, lineCap: 'round', interactive: false }).addTo(routeLayer);
    L.polyline(pts, { color: '#c8923a', weight: 4, opacity: 0.96, lineCap: 'round', className: 'animated-route-line', interactive: false }).addTo(routeLayer);

    const stats = estimateRoadStats(stops);
    routeBannerTitle.textContent = `${from.shortName} → ${to.shortName}`;
    routeDayLabel.classList.add('hidden');
    dayNavControls.classList.add('hidden');
    routeDistance.textContent = `~${stats.km} km`;
    routeTime.textContent = `~${stats.hoursText}`;
    routeStops.textContent = `${stops.length} stops`;
    openGmapsRoute.href = buildGmapsRouteUrl(stops);
    playRouteBtn.classList.remove('hidden');
    routeBanner.classList.remove('hidden');

    renderItinerariesList();
    renderLegend();
    renderMarkers(getFilteredPlaces());

    map.flyToBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng])), {
      padding: isMobile() ? [48, 72] : [64, 68],
      duration: 0.95,
    });

    playRouteBtn.onclick = () => {
      if (state.isAnimating) stopRouteAnimation();
      else startRouteAnimation(pts);
    };
    setTimeout(() => startRouteAnimation(pts), 500);
    if (isMobile()) setSheetMode('collapsed');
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

    if (pan) {
      map.flyTo([place.lat, place.lng], Math.max(map.getZoom(), 9), { duration: 0.85 });
    }
  }

  function populateDropdowns() {
    const opts = KERALA_PLACES.map(
      (p) => `<option value="${p.id}">${p.shortName} (${p.district})</option>`
    ).join('');
    routeFrom.innerHTML = opts;
    routeTo.innerHTML = opts;
    routeFrom.value = 'fort-kochi';
    routeTo.value = 'alleppey';

    foodPlaceFilter.innerHTML =
      `<option value="all">All Kerala — Top Rated First</option>` +
      KERALA_PLACES.map((p) => `<option value="${p.id}">${p.shortName} (${p.district})</option>`).join('');
  }

  function fitAllKerala() {
    map.flyToBounds(L.latLngBounds(KERALA_PLACES.map((p) => [p.lat, p.lng])), {
      padding: [42, 42],
      duration: 0.85,
    });
  }

  // ---- Events ----
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      if (isMobile() && state.sheetMode === 'collapsed') setSheetMode('normal');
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

  prevDayBtn.addEventListener('click', () => {
    if (state.activeItineraryId && state.activeDayIndex > -1) {
      openItinerary(state.activeItineraryId, state.activeDayIndex - 1);
    }
  });
  nextDayBtn.addEventListener('click', () => {
    const itin = ITINERARIES.find((i) => i.id === state.activeItineraryId);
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
    map.invalidateSize();
  });

  // ---- Boot ----
  tripCount.textContent = ITINERARIES.length;
  populateDropdowns();
  renderCategoryChips();
  renderLegend();
  renderItinerariesList();
  renderFoodTab();
  renderDetail(placesById['alleppey']);
  renderPlaces();

  setTimeout(() => fitAllKerala(), 150);
})();
