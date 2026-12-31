// Live Interactive Leaflet Map + OSRM Street-Snapped Ambulance Route Simulator
// Uses CartoDB Voyager / OpenStreetMap street tiles (no API key needed).
// Note: Ambulance positions & dispatch animation are simulated on a real city map.

import { SIM_NODES, SIM_EDGES, runPathfinding } from './pathfinding.js?v=38';

// Real Bengaluru Central street coordinates mapped to sectors & hospitals
export const NODE_COORDS = {
  HOSP: { lat: 12.9738, lng: 77.6194, area: 'MG Road / Trinity' },
  MANP: { lat: 12.9592, lng: 77.6480, area: 'HAL Old Airport Rd' },
  APOL: { lat: 12.9050, lng: 77.5968, area: 'Bannerghatta Rd / Jayanagar' },
  FORT: { lat: 12.9896, lng: 77.5946, area: 'Cunningham Rd / Shivajinagar' },
  STJN: { lat: 12.9299, lng: 77.6203, area: 'Koramangala 100ft Rd' },
  CENT: { lat: 12.9784, lng: 77.5726, area: 'Majestic / City Railway' },
  TECH: { lat: 12.9850, lng: 77.6612, area: 'CV Raman Nagar Tech Park' },
  NRTH: { lat: 13.0210, lng: 77.5970, area: 'Hebbal / Mekhri Circle' },
  HARB: { lat: 12.9569, lng: 77.7011, area: 'Marathahalli Bridge' },
  CIVC: { lat: 12.9797, lng: 77.5912, area: 'Vidhana Soudha' },
  EAST: { lat: 12.9719, lng: 77.6412, area: 'Indiranagar 100ft Rd' },
  MALL: { lat: 12.9345, lng: 77.6101, area: 'Koramangala' },
  UNIV: { lat: 13.0160, lng: 77.5656, area: 'IISc / Malleswaram' },
  OLDT: { lat: 12.9279, lng: 77.5838, area: 'Jayanagar 4th Block' },
  AIRP: { lat: 12.9585, lng: 77.6685, area: 'HAL Old Airport Rd' },
  INDZ: { lat: 12.9609, lng: 77.6387, area: 'Domlur' },
};

const TILE_LAYERS = {
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap contributors',
  },
  topo: {
    url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap &copy; OpenTopoMap',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: 'Tiles &copy; Esri',
  },
};

const routeCache = new Map();
let activeMap = null;
let activeContainer = null;
let tileLayerRef = null;
let dispatchRaf = null;
let movingAmbMarker = null;
let userLocMarker = null;

export function destroyAmbulanceMap() {
  if (dispatchRaf) {
    cancelAnimationFrame(dispatchRaf);
    dispatchRaf = null;
  }
  if (activeMap) {
    try { activeMap.remove(); } catch { /* ignore */ }
    activeMap = null;
    activeContainer = null;
    tileLayerRef = null;
    movingAmbMarker = null;
    userLocMarker = null;
  }
}

export function findNearestNode(lat, lng) {
  let bestId = 'HOSP';
  let bestDist = Infinity;
  for (const [id, c] of Object.entries(NODE_COORDS)) {
    const dLat = (lat - c.lat) * 111.32;
    const dLng = (lng - c.lng) * 111.32 * Math.cos((lat * Math.PI) / 180);
    const d = Math.hypot(dLat, dLng);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return { id: bestId, distKm: +bestDist.toFixed(1) };
}

export async function searchLocations(query) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'en' },
    });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const list = await res.json();
    return (Array.isArray(list) ? list : []).map((item) => ({
      label: item.display_name.split(',').slice(0, 3).join(',').trim(),
      fullLabel: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    }));
  } catch {
    window.clearTimeout(timer);
    return [];
  }
}

export async function reverseGeocode(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'en' },
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.display_name) return null;
    return data.display_name.split(',').slice(0, 3).join(',').trim();
  } catch {
    window.clearTimeout(timer);
    return null;
  }
}

async function fetchOsrmGeometryFromCoords(latlngPoints, cacheKey) {
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey);
  const coords = latlngPoints.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;
    const result = {
      latlngs: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      distanceKm: +(route.distance / 1000).toFixed(1),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      source: 'osrm',
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    window.clearTimeout(timer);
    return null;
  }
}

async function fetchOsrmGeometry(pathIds) {
  const pts = pathIds.map((id) => NODE_COORDS[id]).filter(Boolean).map((c) => [c.lat, c.lng]);
  return fetchOsrmGeometryFromCoords(pts, pathIds.join('>'));
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeDivIcon(html, size = [32, 32], anchor = [16, 16]) {
  return window.L.divIcon({
    className: 'pg-map-divicon',
    html,
    iconSize: size,
    iconAnchor: anchor,
  });
}

function buildStraightLatLngs(pathIds) {
  return pathIds.map((id) => [NODE_COORDS[id].lat, NODE_COORDS[id].lng]);
}

function computeCumDistances(latlngs) {
  const cum = [0];
  let total = 0;
  for (let i = 1; i < latlngs.length; i++) {
    const [la1, ln1] = latlngs[i - 1];
    const [la2, ln2] = latlngs[i];
    const dLat = (la2 - la1) * 111.32;
    const dLng = (ln2 - ln1) * 111.32 * Math.cos(((la1 + la2) * Math.PI) / 360);
    total += Math.hypot(dLat, dLng);
    cum.push(total);
  }
  return { cum, total: Math.max(0.01, total) };
}

export async function mountAmbulanceMap(container, opts) {
  const {
    startNode = 'EAST',
    customSource = null,
    destNode = 'HOSP',
    algorithm = 'astar',
    mapStyle = 'osm',
    ambulances = [],
    onSelectStart,
    onSelectDest,
    onStatsUpdate,
  } = opts;

  if (!container) return;
  if (!window.L) {
    container.innerHTML = `
      <div class="map-fallback-msg">
        <strong>Leaflet map library unavailable (offline mode).</strong>
        <span>Check your internet connection to load OpenStreetMap tiles.</span>
      </div>
    `;
    return;
  }

  // Always rebuild cleanly if container element changed (after tab/DOM rerender)
  if (activeMap && activeContainer !== container) {
    destroyAmbulanceMap();
  }

  if (dispatchRaf) {
    cancelAnimationFrame(dispatchRaf);
    dispatchRaf = null;
  }

  const L = window.L;
  if (!activeMap) {
    activeMap = L.map(container, {
      center: [12.9716, 77.6194],
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    activeContainer = container;
    const cfg = TILE_LAYERS[mapStyle] || TILE_LAYERS.osm;
    tileLayerRef = L.tileLayer(cfg.url, {
      attribution: cfg.attr,
      maxZoom: 19,
    }).addTo(activeMap);
  }

  // Remove old overlay layers cleanly while keeping base tile layer
  activeMap.eachLayer((layer) => {
    if (layer !== tileLayerRef && layer !== userLocMarker) {
      activeMap.removeLayer(layer);
    }
  });
  movingAmbMarker = null;

  // Run genuine A* or Dijkstra from selected source (or nearest graph sector for custom/live location)
  const effectiveStartNode = customSource ? findNearestNode(customSource.lat, customSource.lng).id : startNode;
  const algoResult = runPathfinding(effectiveStartNode, destNode, algorithm);
  const otherAlgo = algorithm === 'astar' ? 'dijkstra' : 'astar';
  const otherResult = runPathfinding(effectiveStartNode, destNode, otherAlgo);
  const onPathSet = new Set(algoResult.path);
  const exploredSet = new Set(algoResult.explored);

  // Draw subtle background graph edges (road network topology)
  SIM_EDGES.forEach(([u, v, , traffic]) => {
    const cu = NODE_COORDS[u];
    const cv = NODE_COORDS[v];
    if (!cu || !cv) return;
    L.polyline([[cu.lat, cu.lng], [cv.lat, cv.lng]], {
      color: traffic >= 1.2 ? '#d99824' : '#7a976e',
      weight: 2,
      opacity: 0.32,
      dashArray: '4 6',
    }).addTo(activeMap);
  });

  // Immediately draw fast fallback corridor while OSRM street geometry loads
  const destCoord = NODE_COORDS[destNode] || NODE_COORDS.HOSP;
  const straightCoords = customSource
    ? [[customSource.lat, customSource.lng], [destCoord.lat, destCoord.lng]]
    : buildStraightLatLngs(algoResult.path);
  const activeGlow = L.polyline(straightCoords, {
    color: '#D4193C',
    weight: 10,
    opacity: 0.18,
    lineCap: 'round',
    lineJoin: 'round',
  }).addTo(activeMap);
  const activeLine = L.polyline(straightCoords, {
    color: '#D4193C',
    weight: 4.5,
    opacity: 0.95,
    lineCap: 'round',
    lineJoin: 'round',
    dashArray: '8 5',
  }).addTo(activeMap);

  // Place custom typed / live GPS source marker if active
  if (customSource) {
    const safeLabel = escHtml(customSource.label);
    const markerHtml = customSource.isLive
      ? `<div class="pg-marker-live-src" title="${safeLabel}"><span></span></div>`
      : `<div class="pg-marker-start" title="${safeLabel}"><span></span></div>`;
    L.marker([customSource.lat, customSource.lng], {
      icon: makeDivIcon(markerHtml, [26, 26], [13, 13]),
      zIndexOffset: 960,
    })
      .addTo(activeMap)
      .bindTooltip(safeLabel, { direction: 'top', offset: [0, -12], className: 'pg-tooltip' })
      .bindPopup(`<div class="pg-popup"><strong>${customSource.isLive ? 'Live Source Location' : 'Custom Source Location'}</strong><div>${safeLabel}</div><div style="font-size:0.7rem;margin-top:3px;">${customSource.lat.toFixed(4)}, ${customSource.lng.toFixed(4)}</div></div>`);
  }

  // Place clickable sector & hospital markers
  Object.values(SIM_NODES).forEach((node) => {
    const c = NODE_COORDS[node.id];
    if (!c) return;
    const isHospital = node.type === 'hospital';
    const isDest = node.id === destNode;
    const isStart = !customSource && node.id === startNode;
    const isOn = onPathSet.has(node.id);
    const isExp = exploredSet.has(node.id);

    let html = '';
    if (isDest) {
      html = `<div class="pg-marker-hub" title="Destination: ${node.label}"><span>+</span></div>`;
    } else if (isHospital) {
      html = `<div class="pg-marker-hosp-alt" title="Hospital: ${node.label}"><span>+</span></div>`;
    } else if (isStart) {
      html = `<div class="pg-marker-start" title="Source: ${node.label}"><span></span></div>`;
    } else if (isOn) {
      html = `<div class="pg-marker-path" title="${node.label}"></div>`;
    } else if (isExp) {
      html = `<div class="pg-marker-explored" title="${node.label} (explored)"></div>`;
    } else {
      html = `<div class="pg-marker-idle" title="${node.label}"></div>`;
    }

    const sz = isDest ? [34, 34] : (isHospital ? [24, 24] : (isStart ? [24, 24] : [16, 16]));
    const marker = L.marker([c.lat, c.lng], {
      icon: makeDivIcon(html, sz, [sz[0] / 2, sz[1] / 2]),
      zIndexOffset: isDest ? 920 : (isStart ? 820 : (isHospital ? 600 : 300)),
    }).addTo(activeMap);

    const popupBody = `
      <div class="pg-popup">
        <strong>${node.label}</strong>
        <div>${c.area}</div>
        ${isDest
          ? `<span class="pg-pop-tag is-green">Destination Hospital</span>`
          : isHospital
            ? `<span class="pg-pop-tag is-green">Click to set as Destination Hospital</span>`
            : `<span class="pg-pop-tag">${isStart ? 'Selected Source Location' : 'Click to set as Source Location'}</span>`}
      </div>
    `;
    marker.bindTooltip(node.label, { direction: 'top', offset: [0, isDest ? -14 : -9], className: 'pg-tooltip' });
    marker.bindPopup(popupBody);
    if (isHospital && !isDest && onSelectDest) {
      marker.on('click', () => onSelectDest(node.id));
    } else if (!isHospital && !isStart && onSelectStart) {
      marker.on('click', () => onSelectStart(node.id));
    }
  });

  // Place simulated fleet ambulance markers
  ambulances.forEach((amb) => {
    const c = NODE_COORDS[amb.location];
    if (!c) return;
    const cls = amb.status === 'En Route' ? 'is-enroute' : (amb.status === 'Available' ? 'is-ready' : 'is-maint');
    const ambIcon = makeDivIcon(
      `<div class="pg-amb-pin ${cls}"><span>${amb.id.replace('AMB-', 'A')}</span></div>`,
      [28, 28],
      [14, 14]
    );
    const m = L.marker([c.lat + 0.0028, c.lng + 0.0028], {
      icon: ambIcon,
      zIndexOffset: 750,
    }).addTo(activeMap);
    m.bindPopup(`
      <div class="pg-popup">
        <strong>${amb.id} — ${amb.unit}</strong>
        <div>Driver: ${amb.driver} &bull; ${amb.status}</div>
        <div>${amb.case}${amb.status === 'En Route' ? ` (~${amb.etaMin}m)` : ''}</div>
      </div>
    `);
  });

  // Fit bounds smoothly around active corridor
  activeMap.fitBounds(L.latLngBounds(straightCoords).pad(0.28), { animate: false });
  window.setTimeout(() => { activeMap?.invalidateSize(); }, 80);

  const pathLabels = customSource
    ? [customSource.label, SIM_NODES[destNode]?.label || 'Hospital']
    : algoResult.path.map((id) => SIM_NODES[id].label);

  // Initial stats (straight graph estimate before OSRM refines it)
  if (onStatsUpdate) {
    onStatsUpdate({
      distanceKm: algoResult.totalKm,
      etaMin: algoResult.etaMin,
      explored: algoResult.explored.length,
      otherExplored: otherResult.explored.length,
      pathLabels,
      source: 'graph',
    });
  }

  // Upgrade active corridor to REAL street-snapped geometry via OSRM
  const osrm = customSource
    ? await fetchOsrmGeometryFromCoords(
        [[customSource.lat, customSource.lng], [destCoord.lat, destCoord.lng]],
        `custom:${customSource.lat.toFixed(4)},${customSource.lng.toFixed(4)}>${destNode}`
      )
    : await fetchOsrmGeometry(algoResult.path);
  if (!activeMap || activeContainer !== container) return;

  const finalLatLngs = osrm ? osrm.latlngs : straightCoords;
  if (osrm) {
    activeGlow.setLatLngs(finalLatLngs);
    activeLine.setLatLngs(finalLatLngs);
    activeLine.setStyle({ dashArray: null });
    activeMap.fitBounds(L.latLngBounds(finalLatLngs).pad(0.24), { animate: true, duration: 0.45 });
    if (onStatsUpdate) {
      onStatsUpdate({
        distanceKm: osrm.distanceKm,
        etaMin: osrm.durationMin,
        explored: algoResult.explored.length,
        otherExplored: otherResult.explored.length,
        pathLabels,
        source: 'osrm',
      });
    }
  }

  // Store latest route polyline for live animated dispatch simulation
  container._pgRoute = {
    latlngs: finalLatLngs,
    etaMin: osrm ? osrm.durationMin : algoResult.etaMin,
  };
}

export function setAmbulanceMapStyle(styleKey) {
  if (!activeMap || !window.L) return;
  const cfg = TILE_LAYERS[styleKey] || TILE_LAYERS.osm;
  if (tileLayerRef) activeMap.removeLayer(tileLayerRef);
  tileLayerRef = window.L.tileLayer(cfg.url, { attribution: cfg.attr, maxZoom: 19 }).addTo(activeMap);
  tileLayerRef.bringToBack();
}

export function animateAmbulanceDispatch(container, onTick) {
  if (!activeMap || !window.L || !container?._pgRoute?.latlngs?.length) return;
  const L = window.L;
  const { latlngs, etaMin } = container._pgRoute;
  const { cum, total } = computeCumDistances(latlngs);

  if (dispatchRaf) cancelAnimationFrame(dispatchRaf);
  if (movingAmbMarker) activeMap.removeLayer(movingAmbMarker);

  movingAmbMarker = L.marker(latlngs[0], {
    icon: makeDivIcon(`<div class="pg-amb-live"><span>🚑</span></div>`, [34, 34], [17, 17]),
    zIndexOffset: 1000,
  }).addTo(activeMap);

  const durationMs = 7500;
  const t0 = performance.now();

  const step = (now) => {
    const p = Math.min(1, (now - t0) / durationMs);
    const targetDist = p * total;
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < targetDist) idx++;
    const segLen = Math.max(0.0001, cum[idx + 1] - cum[idx]);
    const frac = (targetDist - cum[idx]) / segLen;
    const lat = latlngs[idx][0] + (latlngs[idx + 1][0] - latlngs[idx][0]) * frac;
    const lng = latlngs[idx][1] + (latlngs[idx + 1][1] - latlngs[idx][1]) * frac;

    movingAmbMarker?.setLatLng([lat, lng]);
    const remMin = Math.max(0, +(etaMin * (1 - p)).toFixed(1));
    if (onTick) onTick(p >= 1 ? 0 : remMin, p >= 1);

    if (p < 1) {
      dispatchRaf = requestAnimationFrame(step);
    } else {
      dispatchRaf = null;
    }
  };
  dispatchRaf = requestAnimationFrame(step);
}

export function getBrowserLocation(onResult) {
  if (!navigator.geolocation) {
    onResult?.({ ok: false, message: 'Geolocation is not supported in this browser.' });
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      const addr = await reverseGeocode(latitude, longitude);
      onResult?.({
        ok: true,
        lat: latitude,
        lng: longitude,
        label: addr ? `Live: ${addr}` : `Live GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
      });
    },
    (err) => {
      const msg = err?.code === 1
        ? 'Location permission denied — type any location or choose a sector instead.'
        : 'Could not detect live location right now — try typing your address.';
      onResult?.({ ok: false, message: msg });
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
}
