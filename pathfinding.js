// Simulated Smart Hospital Road Network — Genuine Dijkstra & A* Pathfinding
// Clearly demo/simulated data (no live GPS or external map API connected).

export const SIM_NODES = {
  HOSP: { id: 'HOSP', label: 'PULSEGRID Hub', x: 300, y: 150, type: 'hospital' },
  MANP: { id: 'MANP', label: 'Manipal Hospital', x: 425, y: 196, type: 'hospital' },
  APOL: { id: 'APOL', label: 'Apollo Hospital', x: 225, y: 288, type: 'hospital' },
  FORT: { id: 'FORT', label: 'Fortis Hospital', x: 235, y: 112, type: 'hospital' },
  STJN: { id: 'STJN', label: "St. John's Hospital", x: 325, y: 266, type: 'hospital' },
  CENT: { id: 'CENT', label: 'Central Station', x: 180, y: 95 },
  TECH: { id: 'TECH', label: 'Tech Park', x: 430, y: 78 },
  NRTH: { id: 'NRTH', label: 'North Avenue', x: 295, y: 46 },
  HARB: { id: 'HARB', label: 'Harbor Bridge', x: 525, y: 165 },
  CIVC: { id: 'CIVC', label: 'Civic Center', x: 120, y: 188 },
  EAST: { id: 'EAST', label: 'East Gate', x: 455, y: 235 },
  MALL: { id: 'MALL', label: 'South Mall', x: 270, y: 258 },
  UNIV: { id: 'UNIV', label: 'University', x: 75, y: 80 },
  OLDT: { id: 'OLDT', label: 'Old Town', x: 175, y: 268 },
  AIRP: { id: 'AIRP', label: 'Airport Rd', x: 540, y: 68 },
  INDZ: { id: 'INDZ', label: 'Industrial Zone', x: 382, y: 182 },
};

export const HOSPITAL_IDS = Object.values(SIM_NODES)
  .filter((n) => n.type === 'hospital')
  .map((n) => n.id);

// Undirected road segments [u, v, distanceKm, trafficFactor]
export const SIM_EDGES = [
  ['UNIV', 'CENT', 2.4, 1.0],
  ['UNIV', 'CIVC', 2.9, 1.1],
  ['CENT', 'NRTH', 2.5, 1.0],
  ['CENT', 'HOSP', 3.1, 1.15],
  ['CENT', 'FORT', 2.1, 1.05],
  ['CENT', 'CIVC', 2.2, 1.2],
  ['NRTH', 'TECH', 2.8, 1.0],
  ['NRTH', 'FORT', 2.4, 1.05],
  ['NRTH', 'HOSP', 2.6, 1.05],
  ['FORT', 'HOSP', 2.2, 1.0],
  ['FORT', 'CIVC', 1.9, 1.05],
  ['TECH', 'AIRP', 2.4, 1.0],
  ['TECH', 'HARB', 2.9, 1.15],
  ['TECH', 'HOSP', 3.0, 1.2],
  ['TECH', 'INDZ', 2.3, 1.0],
  ['AIRP', 'HARB', 2.7, 1.05],
  ['AIRP', 'MANP', 2.3, 1.0],
  ['HOSP', 'INDZ', 1.8, 1.0],
  ['HOSP', 'MALL', 2.7, 1.25],
  ['HOSP', 'CIVC', 3.6, 1.1],
  ['MANP', 'INDZ', 1.5, 1.0],
  ['MANP', 'EAST', 1.8, 1.05],
  ['MANP', 'AIRP', 2.3, 1.0],
  ['CIVC', 'OLDT', 2.3, 1.0],
  ['OLDT', 'MALL', 2.2, 1.1],
  ['OLDT', 'APOL', 2.4, 1.0],
  ['APOL', 'MALL', 2.6, 1.05],
  ['APOL', 'STJN', 2.9, 1.1],
  ['STJN', 'MALL', 1.4, 1.0],
  ['STJN', 'INDZ', 2.6, 1.05],
  ['STJN', 'EAST', 3.4, 1.1],
  ['MALL', 'INDZ', 2.5, 1.05],
  ['MALL', 'EAST', 3.8, 1.0],
  ['INDZ', 'EAST', 2.0, 1.0],
  ['EAST', 'HARB', 2.3, 1.15],
];

function buildAdjacency() {
  const adj = {};
  Object.keys(SIM_NODES).forEach((k) => { adj[k] = []; });
  for (const [u, v, km, traffic] of SIM_EDGES) {
    const cost = +(km * traffic).toFixed(2);
    adj[u].push({ to: v, km, traffic, cost });
    adj[v].push({ to: u, km, traffic, cost });
  }
  return adj;
}

const ADJ = buildAdjacency();

function heuristic(a, b) {
  const na = SIM_NODES[a];
  const nb = SIM_NODES[b];
  // Scale pixel distance to rough km lower-bound (admissible heuristic)
  const dx = na.x - nb.x;
  const dy = na.y - nb.y;
  return Math.hypot(dx, dy) / 55;
}

export function runPathfinding(startId, goalId = 'HOSP', algorithm = 'astar') {
  const open = new Set([startId]);
  const cameFrom = {};
  const gScore = {};
  const fScore = {};
  const explored = [];

  Object.keys(SIM_NODES).forEach((k) => {
    gScore[k] = Infinity;
    fScore[k] = Infinity;
  });
  gScore[startId] = 0;
  fScore[startId] = algorithm === 'astar' ? heuristic(startId, goalId) : 0;

  while (open.size > 0) {
    let current = null;
    let bestF = Infinity;
    for (const node of open) {
      if (fScore[node] < bestF) {
        bestF = fScore[node];
        current = node;
      }
    }
    if (!current) break;
    open.delete(current);
    explored.push(current);

    if (current === goalId) {
      const path = [current];
      while (cameFrom[current]) {
        current = cameFrom[current];
        path.unshift(current);
      }
      let totalKm = 0;
      for (let i = 0; i < path.length - 1; i++) {
        const edge = ADJ[path[i]].find((e) => e.to === path[i + 1]);
        if (edge) totalKm += edge.km;
      }
      const weightedCost = gScore[goalId];
      // Simulate ambulance avg speed ~42 km/h in urban emergency corridor
      const etaMin = Math.max(2, Math.round((weightedCost / 42) * 60 + 1));
      return {
        algorithm,
        path,
        explored,
        totalKm: +totalKm.toFixed(1),
        weightedCost: +weightedCost.toFixed(2),
        etaMin,
      };
    }

    for (const edge of ADJ[current]) {
      const tentativeG = gScore[current] + edge.cost;
      if (tentativeG < gScore[edge.to]) {
        cameFrom[edge.to] = current;
        gScore[edge.to] = tentativeG;
        fScore[edge.to] = tentativeG + (algorithm === 'astar' ? heuristic(edge.to, goalId) : 0);
        open.add(edge.to);
      }
    }
  }

  return { algorithm, path: [startId], explored, totalKm: 0, weightedCost: 0, etaMin: 0 };
}

export function renderRouteMapSvg(result, { compact = false, activeAmbulances = [] } = {}) {
  const pathPairs = new Set();
  for (let i = 0; i < result.path.length - 1; i++) {
    const a = result.path[i];
    const b = result.path[i + 1];
    pathPairs.add(`${a}-${b}`);
    pathPairs.add(`${b}-${a}`);
  }
  const onPath = new Set(result.path);
  const exploredSet = new Set(result.explored);

  const edgesSvg = SIM_EDGES.map(([u, v, km, traffic]) => {
    const nu = SIM_NODES[u];
    const nv = SIM_NODES[v];
    const active = pathPairs.has(`${u}-${v}`);
    const stroke = active ? (compact ? '#ff4d6d' : '#D4193C') : (compact ? (traffic >= 1.2 ? 'rgba(255,209,102,0.55)' : 'rgba(243,251,230,0.22)') : (traffic >= 1.2 ? '#d9a441' : '#c6d5b4'));
    const sw = active ? (compact ? 4 : 4.5) : 2;
    const midX = (nu.x + nv.x) / 2;
    const midY = (nu.y + nv.y) / 2;
    return `
      <line x1="${nu.x}" y1="${nu.y}" x2="${nv.x}" y2="${nv.y}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" ${active ? 'stroke-dasharray="9 4"' : ''} opacity="${active ? 1 : 0.82}" />
      ${!compact ? `<text x="${midX}" y="${midY - 5}" text-anchor="middle" font-size="9" fill="${active ? '#9f122c' : '#657567'}" font-weight="${active ? 700 : 500}">${km}km</text>` : ''}
    `;
  }).join('');

  const nodesSvg = Object.values(SIM_NODES).map((n) => {
    const isHosp = n.id === 'HOSP';
    const isStart = n.id === result.path[0];
    const isOn = onPath.has(n.id);
    const isExp = exploredSet.has(n.id);
    const fill = isHosp ? (compact ? '#76d156' : '#5B8F43') : (isStart ? (compact ? '#ff4d6d' : '#D4193C') : (compact ? (isExp ? 'rgba(155,224,119,0.28)' : 'rgba(255,255,255,0.12)') : (isOn ? '#fff' : (isExp ? '#eef6e1' : '#fff'))));
    const stroke = isHosp ? (compact ? '#d8f7c6' : '#3d632b') : (isStart ? (compact ? '#ffd0d8' : '#9f122c') : (compact ? (isOn ? '#ff6b86' : (isExp ? '#9be077' : 'rgba(243,251,230,0.4)')) : (isOn ? '#D4193C' : (isExp ? '#5B8F43' : '#96a88a'))));
    const r = isHosp || isStart ? (compact ? 8 : 9.5) : (compact ? 5.5 : 6.5);
    const ambHere = activeAmbulances.filter((a) => a.location === n.id);
    const txtFill = compact ? (isHosp ? '#b9f29d' : (isStart ? '#ff99ac' : 'rgba(243,251,230,0.8)')) : (isHosp ? '#2f531f' : (isStart ? '#a8142f' : '#2a3a2d'));
    return `
      <g>
        <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
        ${ambHere.length > 0 && !compact ? `<circle cx="${n.x}" cy="${n.y}" r="14" fill="none" stroke="#D4193C" stroke-width="1.6" opacity="0.5" />` : ''}
        <text x="${n.x}" y="${n.y + (n.y < 60 ? 18 : (n.y > 245 ? 19 : -12))}" text-anchor="middle" font-size="${compact ? 8.5 : 10}" font-weight="${isHosp || isStart ? 800 : 600}" fill="${txtFill}">${compact ? (isHosp ? 'PULSEGRID' : (isStart ? n.label : n.id)) : n.label}</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="${compact ? 'mini-route-svg' : 'route-map-svg'}" viewBox="0 0 600 305" role="img" aria-label="Simulated hospital ambulance routing network">
      <defs>
        <pattern id="simGrid-${compact ? 'c' : 'f'}" width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M 30 0 L 0 0 0 30" fill="none" stroke="${compact ? 'rgba(243,251,230,0.06)' : 'rgba(91,143,67,0.08)'}" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="600" height="305" fill="url(#simGrid-${compact ? 'c' : 'f'})" />
      ${edgesSvg}
      ${nodesSvg}
    </svg>
  `;
}
