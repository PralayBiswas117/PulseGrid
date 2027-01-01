import {
  DEPARTMENTS,
  getState,
  saveState,
  resetDemoData,
  addNotification,
  addSystemActivity,
  esc,
} from './data.js?v=42';
import {
  ANALYTICS_PALETTE,
  renderSlimColumnChart,
  renderThinDonutChart,
  renderSparklineSvg,
  renderSegmentedBar,
} from './charts.js?v=42';
import { SIM_NODES, HOSPITAL_IDS, runPathfinding } from './pathfinding.js?v=42';
import {
  mountAmbulanceMap,
  destroyAmbulanceMap,
  setAmbulanceMapStyle,
  animateAmbulanceDispatch,
  searchLocations,
  getBrowserLocation,
  findNearestNode,
} from './ambulance-map.js?v=42';
import { icon } from './ui-icons.js?v=42';

export const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'patients', label: 'Patients', icon: 'users' },
  { id: 'doctors', label: 'Doctors', icon: 'stethoscope' },
  { id: 'resources', label: 'Resources', icon: 'bed' },
  { id: 'ambulances', label: 'Ambulances', icon: 'ambulance' },
  { id: 'appointments', label: 'Appointments', icon: 'calendar' },
  { id: 'activity', label: 'System Activity', icon: 'activity' },
];

export function renderAdminView(tab, session, ui) {
  const s = getState();
  const totalBeds = s.beds.reduce((a, b) => a + b.total, 0);
  const occupiedBeds = s.beds.reduce((a, b) => a + b.occupied, 0);
  const availBeds = totalBeds - occupiedBeds;
  const totalBlood = s.bloodInventory.reduce((a, b) => a + b.units, 0);
  const lowBlood = s.bloodInventory.filter((b) => b.units < b.minThreshold);
  const activeAmbs = s.ambulances.filter((a) => a.status === 'En Route').length;
  const emergencyCases = s.patients.filter((p) => p.priority === 'Critical' && p.status !== 'Discharged').length;

  if (tab === 'patients') {
    const q = (ui.search || '').toLowerCase();
    const filter = ui.filter || 'All';
    const filtered = s.patients.filter((p) => {
      const okQ = !q || `${p.name} ${p.id} ${p.department} ${p.condition}`.toLowerCase().includes(q);
      const okF = filter === 'All' || p.status === filter;
      return okQ && okF;
    });

    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Patient Management</h3>
            <p class="panel-sub">Add, edit, admit, or discharge demo patient records.</p>
          </div>
          <button class="btn btn-primary btn-sm" data-adm-add-pt>${icon('plus')} Add Patient</button>
        </div>
        <div class="toolbar">
          <div class="search-box">
            ${icon('search')}
            <input type="text" data-ui-search placeholder="Search patients..." value="${esc(ui.search || '')}" />
          </div>
          <select class="filter-select" data-ui-filter>
            ${['All', 'Admitted', 'Outpatient', 'Discharged'].map((st) => `<option ${filter === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Name</th><th>Dept</th><th>Room</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${filtered.map((p) => `
                <tr>
                  <td><strong>${esc(p.id)}</strong></td>
                  <td>${esc(p.name)}<div class="panel-sub">${p.age} yrs • ${esc(p.bloodGroup)}</div></td>
                  <td>${esc(p.department)}</td>
                  <td>${esc(p.room)}</td>
                  <td><span class="badge ${p.priority === 'Critical' ? 'badge-red' : (p.priority === 'High' ? 'badge-amber' : 'badge-green')}">${esc(p.priority)}</span></td>
                  <td><span class="badge ${p.status === 'Admitted' ? 'badge-teal' : (p.status === 'Discharged' ? 'badge-neutral' : 'badge-green')}">${esc(p.status)}</span></td>
                  <td>
                    <div class="row-actions">
                      <button class="mini-btn" data-adm-edit-pt="${esc(p.id)}">Edit</button>
                      <button class="mini-btn" data-adm-toggle-admit="${esc(p.id)}">${p.status === 'Admitted' ? 'Discharge' : 'Admit'}</button>
                      <button class="mini-btn is-danger" data-adm-del-pt="${esc(p.id)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'doctors') {
    const q = (ui.search || '').toLowerCase();
    const filtered = s.doctors.filter((d) => !q || `${d.name} ${d.department} ${d.specialty}`.toLowerCase().includes(q));
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Doctor Management</h3>
            <p class="panel-sub">Manage specialists, department assignments & availability.</p>
          </div>
          <button class="btn btn-primary btn-sm" data-adm-add-doc>${icon('plus')} Add Doctor</button>
        </div>
        <div class="toolbar">
          <div class="search-box">
            ${icon('search')}
            <input type="text" data-ui-search placeholder="Search doctors or departments..." value="${esc(ui.search || '')}" />
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Doctor</th><th>Department</th><th>Room & Schedule</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${filtered.map((d) => `
                <tr>
                  <td><strong>${esc(d.id)}</strong></td>
                  <td>${esc(d.name)}<div class="panel-sub">${esc(d.specialty)} • ${esc(d.experience)}</div></td>
                  <td>${esc(d.department)}</td>
                  <td>${esc(d.room)}<div class="panel-sub">${esc(d.schedule)}</div></td>
                  <td><span class="badge ${d.available ? 'badge-green' : 'badge-red'}">${d.available ? 'Available' : 'Unavailable'}</span></td>
                  <td>
                    <div class="row-actions">
                      <button class="mini-btn" data-adm-toggle-doc="${esc(d.id)}">${d.available ? 'Set Away' : 'Set Available'}</button>
                      <button class="mini-btn" data-adm-edit-doc="${esc(d.id)}">Edit</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'resources') {
    const lowEquip = s.equipment
      .map((eq) => ({ ...eq, free: Math.max(0, eq.total - eq.inUse - eq.maintenance) }))
      .filter((eq) => eq.free < eq.minFree);
    const highWards = s.beds.filter((b) => Math.round((b.occupied / Math.max(1, b.total)) * 100) >= 85);
    const totalAlerts = lowBlood.length + lowEquip.length + highWards.length;

    return `
      ${totalAlerts ? `
        <div class="ops-alert-bar" role="status" aria-live="polite">
          <div class="ops-alert-main">
            <span class="alert-blink-icon" aria-hidden="true">${icon('alert')}</span>
            <span class="ops-alert-title">Low Stock Warning (${totalAlerts})</span>
            <div class="ops-alert-chips">
              ${lowBlood.map((b) => `<span class="alert-chip">${esc(b.group)} &bull; ${b.units}u</span>`).join('')}
              ${lowEquip.map((eq) => `<span class="alert-chip">${esc(eq.name)} &bull; ${eq.free} free</span>`).join('')}
              ${highWards.map((w) => `<span class="alert-chip">${esc(w.ward)} &bull; ${Math.round((w.occupied / Math.max(1, w.total)) * 100)}% full</span>`).join('')}
            </div>
          </div>
          ${(lowBlood.length || lowEquip.length) ? `<button type="button" class="mini-btn is-primary" data-adm-restock-low>Restock Low</button>` : ''}
        </div>
      ` : `
        <div class="ops-alert-bar is-ok" role="status" aria-live="polite">
          <div class="ops-alert-main">
            <span class="alert-blink-icon" aria-hidden="true">${icon('check')}</span>
            <span class="ops-alert-title">All Resources Healthy</span>
            <span class="ops-alert-note">Blood groups, equipment, and ward occupancy are within safe thresholds.</span>
          </div>
        </div>
      `}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Bed Availability by Ward</h3>
            <p class="panel-sub">Total: ${totalBeds} • Occupied: ${occupiedBeds} • Available: ${availBeds} (demo inventory)</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Ward</th><th>Occupied</th><th>Available</th><th>Total</th><th>Utilization</th><th>Adjust</th></tr></thead>
            <tbody>
              ${s.beds.map((b, i) => {
                const pct = Math.round((b.occupied / Math.max(1, b.total)) * 100);
                return `
                  <tr>
                    <td><strong>${esc(b.ward)}</strong></td>
                    <td>${b.occupied}</td>
                    <td><strong>${b.total - b.occupied}</strong></td>
                    <td>${b.total}</td>
                    <td style="min-width:140px;">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <div class="bar-track" style="flex:1;"><div class="bar-fill ${pct >= 85 ? 'is-red' : (pct >= 70 ? 'is-amber' : '')}" style="width:${pct}%"></div></div>
                        <span style="font-size:0.75rem;font-weight:700;">${pct}%</span>
                      </div>
                    </td>
                    <td>
                      <div class="row-actions">
                        <button class="mini-btn" data-bed-delta="${i}:-1">− Occ</button>
                        <button class="mini-btn" data-bed-delta="${i}:1">+ Occ</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Blood Group Inventory</h3>
            <p class="panel-sub">Click +5 / −1 to update units in real time (demo data)</p>
          </div>
        </div>
        <div class="blood-grid">
          ${s.bloodInventory.map((b, i) => {
            const low = b.units < b.minThreshold;
            const pct = Math.min(100, Math.round((b.units / 40) * 100));
            return `
                  <div class="blood-card ${low ? 'is-low' : ''}">
                    <div class="blood-type">${esc(b.group)}</div>
                    <div class="blood-units">${b.units} units ${low ? '<span class="badge badge-red" style="font-size:0.58rem;padding:2px 6px;">Low</span>' : ''}</div>
                    <div class="bar-track" style="position:relative;margin-bottom:10px;overflow:visible;">
                      <div class="bar-fill ${low ? 'is-red' : ''}" style="width:${pct}%"></div>
                      <span class="bar-thr-mark" style="left:${Math.min(100, Math.round((b.minThreshold / 40) * 100))}%;" title="Min threshold: ${b.minThreshold}u"></span>
                    </div>
                    <div class="row-actions">
                      <button class="mini-btn" data-blood-delta="${i}:-1">−1</button>
                      <button class="mini-btn is-primary" data-blood-delta="${i}:5">+5</button>
                    </div>
                  </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Medical Equipment Tracking</h3>
            <p class="panel-sub">Stock, utilization & low-availability alerts</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Equipment</th><th>Total</th><th>In Use</th><th>Maint.</th><th>Available</th><th>Allocation</th><th>Adjust</th></tr></thead>
            <tbody>
              ${s.equipment.map((eq, i) => {
                const free = Math.max(0, eq.total - eq.inUse - eq.maintenance);
                const low = free < eq.minFree;
                return `
                  <tr>
                    <td class="vz-mono-cell">${esc(eq.id)}</td>
                    <td><strong>${esc(eq.name)}</strong></td>
                    <td class="vz-mono-cell">${eq.total}</td>
                    <td class="vz-mono-cell">${eq.inUse}</td>
                    <td class="vz-mono-cell">${eq.maintenance}</td>
                    <td><span class="badge ${low ? 'badge-red' : 'badge-green'}">${free} free${low ? ' (Low)' : ''}</span></td>
                    <td style="min-width:118px;">
                      ${renderSegmentedBar([
                        { label: 'In Use', value: eq.inUse, color: ANALYTICS_PALETTE.navy },
                        { label: 'Maint.', value: eq.maintenance, color: ANALYTICS_PALETTE.amber },
                        { label: 'Free', value: free, color: low ? ANALYTICS_PALETTE.crimson : ANALYTICS_PALETTE.lime },
                      ], { showLegend: false })}
                    </td>
                    <td>
                      <div class="row-actions">
                        <button class="mini-btn" data-eq-delta="${i}:-1">−1</button>
                        <button class="mini-btn is-primary" data-eq-delta="${i}:1">+1</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'ambulances') {
    const startNode = ui.routeStart || 'EAST';
    const customSource = ui.customSource || null;
    const destNode = ui.routeDest && HOSPITAL_IDS.includes(ui.routeDest) ? ui.routeDest : 'HOSP';
    const algo = ui.routeAlgo || 'astar';
    const mapStyle = ui.mapStyle || 'osm';
    const effectiveStart = customSource ? findNearestNode(customSource.lat, customSource.lng).id : startNode;
    const result = runPathfinding(effectiveStart, destNode, algo);
    const other = runPathfinding(effectiveStart, destNode, algo === 'astar' ? 'dijkstra' : 'astar');
    const destLabel = SIM_NODES[destNode]?.label || 'PULSEGRID Hub';
    const sourceDisplayVal = customSource ? customSource.label : (SIM_NODES[startNode]?.label || '');
    const sourceOptions = Object.values(SIM_NODES).filter((n) => n.id !== destNode);
    const hospitalOptions = HOSPITAL_IDS.map((id) => SIM_NODES[id]).filter((n) => n && n.id !== (customSource ? '' : startNode));
    const enRouteAmbs = s.ambulances.filter((a) => a.status === 'En Route');
    const standbyAmbs = s.ambulances.filter((a) => a.status === 'Available');
    const maintAmbs = s.ambulances.filter((a) => a.status === 'Maintenance');
    const lowFleet = standbyAmbs.length <= 1;

    return `
      ${(enRouteAmbs.length || lowFleet || maintAmbs.length) ? `
        <div class="ops-alert-bar ${lowFleet ? '' : 'is-amber'}" role="status" aria-live="polite">
          <div class="ops-alert-main">
            <span class="alert-blink-icon" aria-hidden="true">${icon('siren')}</span>
            <span class="ops-alert-title">${lowFleet ? 'Low Standby Fleet' : 'Active Fleet Alert'}</span>
            <div class="ops-alert-chips">
              ${enRouteAmbs.map((a) => `<span class="alert-chip">${esc(a.id)} &bull; En Route ~${a.etaMin}m</span>`).join('')}
              ${maintAmbs.map((a) => `<span class="alert-chip">${esc(a.id)} &bull; Maintenance</span>`).join('')}
              <span class="alert-chip">${standbyAmbs.length} Standby</span>
            </div>
          </div>
          <span class="ops-alert-note">Live Leaflet map &bull; OSRM street route</span>
        </div>
      ` : `
        <div class="ops-alert-bar is-ok" role="status" aria-live="polite">
          <div class="ops-alert-main">
            <span class="alert-blink-icon" aria-hidden="true">${icon('check')}</span>
            <span class="ops-alert-title">All Ambulances Ready</span>
            <span class="ops-alert-note">Live Leaflet map &bull; OSRM street route</span>
          </div>
        </div>
      `}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Real-Time Shortest-Route Simulator</h3>
            <p class="panel-sub">Select source &amp; destination hospital below (or click markers on the map) &bull; Bengaluru via OpenStreetMap &amp; OSRM</p>
          </div>
          <div class="row-actions" style="flex-wrap:wrap;">
            <button type="button" class="mini-btn ${algo === 'astar' ? 'is-primary' : ''}" data-adm-algo="astar">A* Pathfinding</button>
            <button type="button" class="mini-btn ${algo === 'dijkstra' ? 'is-primary' : ''}" data-adm-algo="dijkstra">Dijkstra's</button>
            <button type="button" class="btn btn-emergency btn-sm" id="adm-sim-dispatch">${icon('ambulance')} Simulate Dispatch</button>
          </div>
        </div>

        <div class="route-io-bar">
          <div class="route-io-field route-source-wrap">
            <span class="route-io-label">
              <i class="map-leg-dot" style="background:${customSource?.isLive ? '#1a73e8' : '#d4193c'};"></i>
              Source Location
              ${customSource?.isLive ? `<span class="badge badge-teal" style="font-size:0.62rem;padding:1px 6px;margin-left:4px;">Live GPS</span>` : ''}
            </span>
            <div class="source-search-box">
              <div class="source-input-group">
                <input type="text" class="filter-select source-search-input" id="adm-source-input" value="${esc(sourceDisplayVal)}" placeholder="Type address, area, or landmark…" autocomplete="off" />
                <button type="button" class="mini-btn is-live-btn" id="adm-locate-me" title="Use my live GPS location">Live GPS</button>
              </div>
              <div class="source-suggestions" id="adm-source-suggestions" style="display:none;"></div>
            </div>
            <select class="filter-select source-preset-select" id="adm-route-start" aria-label="Quick sector presets">
              <option value="" ${customSource ? 'selected' : ''}>Or pick a preset sector…</option>
              ${sourceOptions.map((n) => `<option value="${n.id}" ${!customSource && startNode === n.id ? 'selected' : ''}>${esc(n.label)}${n.type === 'hospital' ? ' (Hospital)' : ''}</option>`).join('')}
            </select>
          </div>
          <span class="route-io-arrow" aria-hidden="true">${icon('arrowRight')}</span>
          <label class="route-io-field">
            <span class="route-io-label"><i class="map-leg-dot" style="background:#5b8f43;"></i>Destination Hospital</span>
            <select class="filter-select" id="adm-route-dest">
              ${hospitalOptions.map((n) => `<option value="${n.id}" ${destNode === n.id ? 'selected' : ''}>${esc(n.label)}</option>`).join('')}
            </select>
          </label>
        </div>

        <div class="leaflet-stage-wrap">
          <div id="adm-leaflet-map" class="leaflet-route-map" aria-label="Real-time interactive hospital ambulance map"></div>
          <div class="map-style-bar" role="group" aria-label="Map style">
            <button type="button" class="mini-btn ${mapStyle === 'osm' ? 'is-primary' : ''}" data-map-style="osm">Street</button>
            <button type="button" class="mini-btn ${mapStyle === 'topo' ? 'is-primary' : ''}" data-map-style="topo">Topo</button>
            <button type="button" class="mini-btn ${mapStyle === 'satellite' ? 'is-primary' : ''}" data-map-style="satellite">Satellite</button>
          </div>
          <div class="map-legend-bar">
            <span><i class="map-leg-dot" style="background:#d4193c;"></i>Source / Route</span>
            <span><i class="map-leg-dot" style="background:#5b8f43;"></i>Destination Hospital</span>
            <span><i class="map-leg-dot" style="background:#e5f3d1;border:1.5px solid #5b8f43;"></i>Explored</span>
          </div>
        </div>
        <div class="route-summary-grid">
          <div class="route-stat"><small>Destination</small><strong style="font-size:0.9rem;">${esc(destLabel)}</strong></div>
          <div class="route-stat"><small>Road Distance</small><strong id="adm-stat-dist">${result.totalKm} km</strong></div>
          <div class="route-stat"><small>Driving ETA</small><strong id="adm-stat-eta">~${result.etaMin} mins</strong></div>
          <div class="route-stat"><small>Nodes Explored (${algo === 'astar' ? 'A*' : 'Dijkstra'})</small><strong id="adm-stat-nodes">${result.explored.length} (vs ${other.explored.length} ${algo === 'astar' ? 'Dijkstra' : 'A*'})</strong></div>
        </div>
        <div class="panel-sub" style="margin-top:10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span><strong>Path:</strong> <span id="adm-stat-path">${customSource ? `${esc(customSource.label)} → ${esc(destLabel)}` : result.path.map((id) => esc(SIM_NODES[id].label)).join(' → ')}</span></span>
          <span id="adm-stat-source">Graph estimate</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Fleet Status & Emergency Requests</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Unit</th><th>Driver</th><th>Sector</th><th>Case</th><th>ETA (Sim.)</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${s.ambulances.map((a) => `
                <tr>
                  <td><strong>${esc(a.id)}</strong></td>
                  <td>${esc(a.unit)}</td>
                  <td>${esc(a.driver)}</td>
                  <td>${esc(SIM_NODES[a.location]?.label || a.location)}</td>
                  <td>${esc(a.case)}</td>
                  <td>${a.status === 'En Route' ? `~${a.etaMin}m` : '—'}</td>
                  <td><span class="badge ${a.status === 'En Route' ? 'badge-red' : (a.status === 'Available' ? 'badge-green' : 'badge-amber')}">${esc(a.status)}</span></td>
                  <td>
                    <div class="row-actions">
                      <button class="mini-btn" data-amb-preview="${esc(a.location)}">Route</button>
                      <button class="mini-btn is-primary" data-amb-toggle="${esc(a.id)}">${a.status === 'En Route' ? 'Mark Returned' : 'Dispatch'}</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'appointments') {
    const filter = ui.filter || 'All';
    const filtered = s.appointments.filter((a) => filter === 'All' || a.status === filter);
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Appointment Management</h3>
            <p class="panel-sub">Approve, reject, or reassign doctors for hospital appointments.</p>
          </div>
          <select class="filter-select" data-ui-filter>
            ${['All', 'Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled'].map((st) => `<option ${filter === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Patient</th><th>Doctor</th><th>Dept</th><th>Date & Time</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${filtered.map((a) => `
                <tr>
                  <td><strong>${esc(a.id)}</strong></td>
                  <td>${esc(a.patientName)}</td>
                  <td>
                    <select class="filter-select" style="padding:4px 8px;font-size:0.78rem;" data-adm-assign-doc="${esc(a.id)}">
                      ${s.doctors.map((d) => `<option value="${esc(d.id)}" ${d.id === a.doctorId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                    </select>
                  </td>
                  <td>${esc(a.department)}</td>
                  <td>${esc(a.date)} • ${esc(a.time)}</td>
                  <td><span class="badge ${a.status === 'Approved' ? 'badge-green' : (a.status === 'Pending' ? 'badge-amber' : (a.status === 'Completed' ? 'badge-teal' : 'badge-red'))}">${esc(a.status)}</span></td>
                  <td>
                    <div class="row-actions">
                      ${a.status === 'Pending' ? `
                        <button class="mini-btn is-primary" data-adm-appt-status="${esc(a.id)}:Approved">Approve</button>
                        <button class="mini-btn is-danger" data-adm-appt-status="${esc(a.id)}:Rejected">Reject</button>
                      ` : `<span class="panel-sub">—</span>`}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'activity') {
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>System Activity Log</h3>
            <p class="panel-sub">Registrations, admissions, resource updates, emergency dispatches & staff events.</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-adm-reset-demo>${icon('refresh')} Reset Demo Data</button>
        </div>
        <div class="timeline">
          ${s.systemActivity.map((item) => `
            <div class="timeline-item">
              <span class="timeline-dot ${item.type === 'critical' ? 'is-red' : (item.type === 'teal' ? 'is-teal' : (item.type === 'amber' ? 'is-amber' : ''))}"></span>
              <div>
                <div class="timeline-title">${esc(item.title)}</div>
                <div class="panel-sub">${esc(item.detail)}</div>
                <div class="timeline-meta">${esc(item.time)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Overview
  return `
    <div class="welcome-banner is-admin">
      <div>
        <h2>Operations Control Panel</h2>
        <p>Signed in as <strong>${esc(session.name)}</strong> (${esc(session.title)}) • All metrics below are simulated demo data.</p>
      </div>
      <div class="row-actions">
        <button class="btn btn-secondary btn-sm" data-switch-tab="ambulances">${icon('route')} Route Simulator</button>
        <button class="btn btn-primary btn-sm" data-adm-add-pt>${icon('plus')} New Patient</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Total Patients</span><span class="kpi-icon">${icon('users')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${s.patients.length}</div>
          <span class="vz-delta is-teal">${Math.round((s.patients.filter((p) => p.status === 'Admitted').length / Math.max(1, s.patients.length)) * 100)}% adm.</span>
        </div>
        <div class="kpi-foot">${s.patients.filter((p) => p.status === 'Admitted').length} currently admitted</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Available Doctors</span><span class="kpi-icon is-teal">${icon('stethoscope')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${s.doctors.filter((d) => d.available).length} <span class="kpi-val-sub">/ ${s.doctors.length}</span></div>
          <span class="vz-delta">${Math.round((s.doctors.filter((d) => d.available).length / Math.max(1, s.doctors.length)) * 100)}% on</span>
        </div>
        ${renderSegmentedBar([
          { label: 'Available', value: s.doctors.filter((d) => d.available).length, color: ANALYTICS_PALETTE.cyan },
          { label: 'Away', value: s.doctors.filter((d) => !d.available).length, color: '#dce4d4' },
        ], { showLegend: false })}
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Bed Occupancy</span><span class="kpi-icon is-amber">${icon('bed')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${occupiedBeds} <span class="kpi-val-sub">/ ${totalBeds}</span></div>
          <span class="vz-delta ${Math.round((occupiedBeds / Math.max(1, totalBeds)) * 100) >= 85 ? 'is-red' : ''}">${Math.round((occupiedBeds / Math.max(1, totalBeds)) * 100)}%</span>
        </div>
        ${renderSegmentedBar([
          { label: 'Occupied', value: occupiedBeds, color: ANALYTICS_PALETTE.navy },
          { label: 'Free', value: availBeds, color: ANALYTICS_PALETTE.lime },
        ], { showLegend: false })}
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Blood Inventory</span><span class="kpi-icon is-red">${icon('droplet')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${totalBlood}</div>
          ${renderSparklineSvg(s.bloodInventory.map((b) => b.units), lowBlood.length ? ANALYTICS_PALETTE.crimson : ANALYTICS_PALETTE.lime)}
        </div>
        <div class="kpi-foot">${lowBlood.length ? `<span style="color:var(--emergency);">${lowBlood.length} group(s) below min.</span>` : 'All groups above min.'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Active Ambulances</span><span class="kpi-icon is-red">${icon('ambulance')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${activeAmbs} <span class="kpi-val-sub">/ ${s.ambulances.length}</span></div>
          <span class="vz-delta is-purple">${s.ambulances.filter((a) => a.status === 'Available').length} standby</span>
        </div>
        ${renderSegmentedBar([
          { label: 'En Route', value: activeAmbs, color: ANALYTICS_PALETTE.crimson },
          { label: 'Standby', value: s.ambulances.filter((a) => a.status === 'Available').length, color: ANALYTICS_PALETTE.lime },
          { label: 'Maint.', value: s.ambulances.filter((a) => a.status === 'Maintenance').length, color: ANALYTICS_PALETTE.amber },
        ], { showLegend: false })}
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Emergency Cases</span><span class="kpi-icon is-red">${icon('alert')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val" style="color:var(--emergency);">${emergencyCases}</div>
          <span class="vz-delta is-red">${Math.round((emergencyCases / Math.max(1, s.patients.filter((p) => p.status !== 'Discharged').length)) * 100)}% active</span>
        </div>
        <div class="kpi-foot">Active critical patients</div>
      </div>
    </div>

    <div class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Blood Stock by Group</h3>
            <p class="panel-sub">Dashed marker indicates minimum safe threshold &bull; Hover bar for detail</p>
          </div>
          <div class="vz-inline-key">
            <span><i class="vz-dot" style="background:${ANALYTICS_PALETTE.navy};"></i>Optimal</span>
            <span><i class="vz-dot" style="background:${ANALYTICS_PALETTE.crimson};"></i>Low</span>
          </div>
        </div>
        ${renderSlimColumnChart(s.bloodInventory.map((b) => ({
          label: b.group,
          value: b.units,
          threshold: b.minThreshold,
          color: b.units < b.minThreshold ? ANALYTICS_PALETTE.crimson : ANALYTICS_PALETTE.navy,
        })), { unit: ' u', thresholdLabel: 'Min' })}
      </div>
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Bed Occupancy</h3>
            <p class="panel-sub">Hospital-wide capacity split</p>
          </div>
        </div>
        ${renderThinDonutChart([
          { label: 'Occupied', value: occupiedBeds, color: ANALYTICS_PALETTE.navy, tipSub: `${occupiedBeds} of ${totalBeds} beds filled` },
          { label: 'Available', value: availBeds, color: ANALYTICS_PALETTE.lime, tipSub: `${availBeds} beds ready for admission` },
        ], `${Math.round((occupiedBeds / Math.max(1, totalBeds)) * 100)}%`, 'Occupied')}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3>Recent System Activity</h3>
        <button class="btn btn-ghost btn-sm" data-switch-tab="activity">View Full Log ${icon('arrowRight')}</button>
      </div>
      <div class="timeline">
        ${s.systemActivity.slice(0, 5).map((item) => `
          <div class="timeline-item">
            <span class="timeline-dot ${item.type === 'critical' ? 'is-red' : (item.type === 'teal' ? 'is-teal' : (item.type === 'amber' ? 'is-amber' : ''))}"></span>
            <div>
              <div class="timeline-title">${esc(item.title)}</div>
              <div class="timeline-meta">${esc(item.time)} • ${esc(item.detail)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function openPatientFormModal(existing, rerender, toast, openModal, closeModal) {
  const s = getState();
  const isEdit = Boolean(existing);
  const p = existing || {
    name: '', age: 35, gender: 'Female', bloodGroup: 'O+', phone: '', email: '',
    department: 'General Medicine', condition: '', priority: 'Normal', status: 'Admitted', room: 'WARD-2A',
  };
  const body = `
    <form id="adm-pt-form" class="form-grid">
      <div class="field"><label>Full Name</label><input name="name" value="${esc(p.name)}" required /></div>
      <div class="field"><label>Age</label><input name="age" type="number" min="0" max="120" value="${esc(p.age)}" required /></div>
      <div class="field"><label>Gender</label><select name="gender">${['Female', 'Male', 'Other'].map((g) => `<option ${p.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
      <div class="field"><label>Blood Group</label><select name="bloodGroup">${['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => `<option ${p.bloodGroup === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
      <div class="field"><label>Department</label><select name="department">${DEPARTMENTS.map((d) => `<option ${p.department === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="field"><label>Room / Ward</label><input name="room" value="${esc(p.room)}" /></div>
      <div class="field"><label>Priority</label><select name="priority">${['Normal', 'Medium', 'High', 'Critical'].map((pr) => `<option ${p.priority === pr ? 'selected' : ''}>${pr}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><select name="status">${['Admitted', 'Outpatient', 'Discharged'].map((st) => `<option ${p.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></div>
      <div class="field span-2"><label>Medical Condition</label><input name="condition" value="${esc(p.condition)}" required /></div>
      <div class="modal-foot span-2">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check')} ${isEdit ? 'Save Changes' : 'Register Patient'}</button>
      </div>
    </form>
  `;
  openModal(isEdit ? `Edit Patient — ${p.id}` : 'Register New Patient', body, (modal) => {
    modal.querySelector('#adm-pt-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name') || '').trim();
      const condition = String(fd.get('condition') || '').trim();
      if (!name || !condition) {
        toast('Name and medical condition are required.', 'error');
        return;
      }
      if (isEdit) {
        Object.assign(existing, {
          name,
          age: Number(fd.get('age')) || existing.age,
          gender: String(fd.get('gender')),
          bloodGroup: String(fd.get('bloodGroup')),
          department: String(fd.get('department')),
          room: String(fd.get('room') || '—'),
          priority: String(fd.get('priority')),
          status: String(fd.get('status')),
          condition,
        });
        addSystemActivity(`Patient updated — ${existing.name} (${existing.id})`, `${existing.department} • ${existing.status}`, 'teal');
        toast(`Updated ${existing.name}.`, 'success');
      } else {
        const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 90 + 10)}`.toUpperCase();
        const id = `PT-${suffix}`;
        s.patients.unshift({
          id,
          name,
          age: Number(fd.get('age')) || 30,
          gender: String(fd.get('gender')),
          bloodGroup: String(fd.get('bloodGroup')),
          phone: '+91 98000 00000',
          email: `${name.toLowerCase().replace(/\s+/g, '.')}@demo.pulsegrid`,
          department: String(fd.get('department')),
          doctorId: 'DR-201',
          condition,
          priority: String(fd.get('priority')),
          status: String(fd.get('status')),
          admittedAt: '2026-12-27',
          room: String(fd.get('room') || 'WARD-1A'),
          history: ['Registered via Admin Portal (Demo)'],
          diagnosis: condition,
          treatmentNotes: 'Initial evaluation pending.',
          vitals: { bp: '120/80', hr: '78 bpm', spo2: '98%', temp: '98.4 °F' },
        });
        addSystemActivity(`New patient registered — ${name} (${id})`, `${fd.get('department')} • ${fd.get('priority')}`, fd.get('priority') === 'Critical' ? 'critical' : 'green');
        toast(`Registered ${name} (${id}).`, 'success');
      }
      saveState();
      closeModal();
      rerender();
    });
  });
}

function openDoctorFormModal(existing, rerender, toast, openModal, closeModal) {
  const s = getState();
  const isEdit = Boolean(existing);
  const d = existing || { name: '', department: 'Cardiology', specialty: '', experience: '6 yrs', room: 'Suite 305', schedule: 'Mon–Fri • 09:00–17:00', available: true };
  const body = `
    <form id="adm-doc-form" class="form-grid">
      <div class="field"><label>Doctor Name</label><input name="name" value="${esc(d.name)}" placeholder="Dr. ..." required /></div>
      <div class="field"><label>Department</label><select name="department">${DEPARTMENTS.map((dep) => `<option ${d.department === dep ? 'selected' : ''}>${dep}</option>`).join('')}</select></div>
      <div class="field"><label>Specialty</label><input name="specialty" value="${esc(d.specialty)}" required /></div>
      <div class="field"><label>Experience</label><input name="experience" value="${esc(d.experience)}" /></div>
      <div class="field"><label>Room / Suite</label><input name="room" value="${esc(d.room)}" /></div>
      <div class="field"><label>Schedule</label><input name="schedule" value="${esc(d.schedule)}" /></div>
      <div class="modal-foot span-2">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check')} ${isEdit ? 'Update Doctor' : 'Add Doctor'}</button>
      </div>
    </form>
  `;
  openModal(isEdit ? `Edit Doctor — ${d.id}` : 'Add Doctor', body, (modal) => {
    modal.querySelector('#adm-doc-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name') || '').trim();
      const specialty = String(fd.get('specialty') || '').trim();
      if (!name || !specialty) {
        toast('Doctor name and specialty are required.', 'error');
        return;
      }
      if (isEdit) {
        Object.assign(existing, {
          name, specialty,
          department: String(fd.get('department')),
          experience: String(fd.get('experience')),
          room: String(fd.get('room')),
          schedule: String(fd.get('schedule')),
        });
        addSystemActivity(`Doctor profile updated — ${name}`, existing.department, 'teal');
        toast(`Updated ${name}.`, 'success');
      } else {
        const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 90 + 10)}`.toUpperCase();
        const id = `DR-${suffix}`;
        s.doctors.push({
          id, name, specialty,
          department: String(fd.get('department')),
          experience: String(fd.get('experience') || '5 yrs'),
          room: String(fd.get('room') || 'Suite 112'),
          schedule: String(fd.get('schedule') || 'Mon–Fri • 09:00–17:00'),
          phone: `Ext. ${200 + s.doctors.length}`,
          available: true,
          nextSurgery: 'None scheduled',
        });
        addSystemActivity(`Doctor added — ${name} (${id})`, String(fd.get('department')), 'green');
        toast(`Added ${name}.`, 'success');
      }
      saveState();
      closeModal();
      rerender();
    });
  });
}

export function bindAdminHandlers(root, session, ui, rerender, toast, openModal, closeModal) {
  root.querySelectorAll('[data-adm-add-pt]').forEach((btn) =>
    btn.addEventListener('click', () => openPatientFormModal(null, rerender, toast, openModal, closeModal))
  );
  root.querySelectorAll('[data-adm-edit-pt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pt = getState().patients.find((p) => p.id === btn.getAttribute('data-adm-edit-pt'));
      if (pt) openPatientFormModal(pt, rerender, toast, openModal, closeModal);
    });
  });
  root.querySelectorAll('[data-adm-toggle-admit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getState();
      const pt = s.patients.find((p) => p.id === btn.getAttribute('data-adm-toggle-admit'));
      if (!pt) return;
      pt.status = pt.status === 'Admitted' ? 'Discharged' : 'Admitted';
      addSystemActivity(`Patient ${pt.status.toLowerCase()} — ${pt.name} (${pt.id})`, pt.department, 'teal');
      saveState();
      toast(`${pt.name} marked ${pt.status}.`, 'success');
      rerender();
    });
  });
  root.querySelectorAll('[data-adm-del-pt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getState();
      const id = btn.getAttribute('data-adm-del-pt');
      const idx = s.patients.findIndex((p) => p.id === id);
      if (idx >= 0) {
        const [removed] = s.patients.splice(idx, 1);
        addSystemActivity(`Patient record removed — ${removed.name} (${id})`, 'Admin action', 'amber');
        saveState();
        toast(`Removed ${removed.name}.`, 'warning');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-adm-add-doc]').forEach((btn) =>
    btn.addEventListener('click', () => openDoctorFormModal(null, rerender, toast, openModal, closeModal))
  );
  root.querySelectorAll('[data-adm-edit-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const doc = getState().doctors.find((d) => d.id === btn.getAttribute('data-adm-edit-doc'));
      if (doc) openDoctorFormModal(doc, rerender, toast, openModal, closeModal);
    });
  });
  root.querySelectorAll('[data-adm-toggle-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const doc = getState().doctors.find((d) => d.id === btn.getAttribute('data-adm-toggle-doc'));
      if (doc) {
        doc.available = !doc.available;
        addSystemActivity(`Doctor availability updated — ${doc.name}`, doc.available ? 'Available' : 'Unavailable', 'teal');
        saveState();
        toast(`${doc.name} is now ${doc.available ? 'Available' : 'Unavailable'}.`, 'success');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-adm-restock-low]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getState();
      let restocked = 0;
      s.bloodInventory.forEach((b) => {
        if (b.units < b.minThreshold) {
          b.units = b.minThreshold + 6;
          restocked++;
        }
      });
      s.equipment.forEach((eq) => {
        const free = Math.max(0, eq.total - eq.inUse - eq.maintenance);
        if (free < eq.minFree) {
          eq.total += eq.minFree - free;
          restocked++;
        }
      });
      if (restocked > 0) {
        addSystemActivity(`Low stock replenished (${restocked} item(s))`, 'Blood & medical equipment restored above minimum thresholds.', 'green');
        saveState();
        toast(`Restocked ${restocked} low-stock item(s).`, 'success');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-bed-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [iStr, dStr] = btn.getAttribute('data-bed-delta').split(':');
      const s = getState();
      const bed = s.beds[Number(iStr)];
      if (!bed) return;
      bed.occupied = Math.max(0, Math.min(bed.total, bed.occupied + Number(dStr)));
      addSystemActivity(`Bed occupancy updated — ${bed.ward}`, `${bed.occupied}/${bed.total} occupied`, 'green');
      saveState();
      rerender();
    });
  });

  root.querySelectorAll('[data-blood-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [iStr, dStr] = btn.getAttribute('data-blood-delta').split(':');
      const s = getState();
      const b = s.bloodInventory[Number(iStr)];
      if (!b) return;
      b.units = Math.max(0, b.units + Number(dStr));
      addSystemActivity(`Blood stock updated — ${b.group}`, `${b.units} units in inventory`, b.units < b.minThreshold ? 'critical' : 'green');
      if (b.units < b.minThreshold) {
        addNotification('admin', `Low-stock alert: Blood group ${b.group} dropped to ${b.units} units.`, 'alert');
      }
      saveState();
      toast(`${b.group} stock: ${b.units} units.`, b.units < b.minThreshold ? 'warning' : 'success');
      rerender();
    });
  });

  root.querySelectorAll('[data-eq-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [iStr, dStr] = btn.getAttribute('data-eq-delta').split(':');
      const s = getState();
      const eq = s.equipment[Number(iStr)];
      if (!eq) return;
      eq.total = Math.max(eq.inUse + eq.maintenance, eq.total + Number(dStr));
      addSystemActivity(`Equipment stock updated — ${eq.name}`, `Total units: ${eq.total}`, 'teal');
      saveState();
      rerender();
    });
  });

  const mapEl = root.querySelector('#adm-leaflet-map');
  if (!mapEl) {
    destroyAmbulanceMap();
  } else {
    mountAmbulanceMap(mapEl, {
      startNode: ui.routeStart || 'EAST',
      customSource: ui.customSource || null,
      destNode: ui.routeDest || 'HOSP',
      algorithm: ui.routeAlgo || 'astar',
      mapStyle: ui.mapStyle || 'osm',
      ambulances: getState().ambulances,
      onSelectStart: (nodeId) => {
        ui.customSource = null;
        ui.routeStart = nodeId;
        rerender();
      },
      onSelectDest: (nodeId) => {
        ui.routeDest = nodeId;
        rerender();
      },
      onStatsUpdate: (stats) => {
        const dEl = root.querySelector('#adm-stat-dist');
        const eEl = root.querySelector('#adm-stat-eta');
        const nEl = root.querySelector('#adm-stat-nodes');
        const pEl = root.querySelector('#adm-stat-path');
        const sEl = root.querySelector('#adm-stat-source');
        if (dEl) dEl.textContent = `${stats.distanceKm} km`;
        if (eEl) eEl.textContent = `~${stats.etaMin} mins`;
        if (nEl) nEl.textContent = `${stats.explored} (vs ${stats.otherExplored} ${(ui.routeAlgo || 'astar') === 'astar' ? 'Dijkstra' : 'A*'})`;
        if (pEl) pEl.textContent = stats.pathLabels.join(' → ');
        if (sEl) sEl.textContent = stats.source === 'osrm' ? 'OSRM real road route' : 'Graph estimate (loading street route…)';
      },
    });
  }

  root.querySelectorAll('[data-map-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.mapStyle = btn.getAttribute('data-map-style');
      root.querySelectorAll('[data-map-style]').forEach((b) => b.classList.toggle('is-primary', b === btn));
      setAmbulanceMapStyle(ui.mapStyle);
    });
  });

  root.querySelector('#adm-sim-dispatch')?.addEventListener('click', () => {
    if (!mapEl) return;
    const destName = SIM_NODES[ui.routeDest || 'HOSP']?.label || 'PULSEGRID Hub';
    toast(`Dispatching ambulance to ${destName}…`, 'info');
    animateAmbulanceDispatch(mapEl, (remMin, arrived) => {
      const eEl = root.querySelector('#adm-stat-eta');
      if (eEl) eEl.textContent = arrived ? 'Arrived!' : `~${remMin} mins (en route)`;
      if (arrived) toast(`Ambulance arrived at ${destName}!`, 'success');
    });
  });

  // Live GPS button -> sets Source Location to real user coordinates + reverse-geocoded address
  root.querySelector('#adm-locate-me')?.addEventListener('click', () => {
    const btn = root.querySelector('#adm-locate-me');
    if (btn) { btn.disabled = true; btn.textContent = 'Locating…'; }
    getBrowserLocation((res) => {
      if (btn) { btn.disabled = false; btn.textContent = 'Live GPS'; }
      if (!res.ok) {
        toast(res.message, 'warning');
        return;
      }
      ui.customSource = { lat: res.lat, lng: res.lng, label: res.label, isLive: true };
      toast(`Source set to ${res.label}`, 'success');
      rerender();
    });
  });

  // Free-text Source Location geocoding search (OpenStreetMap Nominatim, zero API key)
  const srcInput = root.querySelector('#adm-source-input');
  const srcList = root.querySelector('#adm-source-suggestions');
  if (srcInput && srcList) {
    let searchTimer = null;
    srcInput.addEventListener('input', () => {
      window.clearTimeout(searchTimer);
      const q = srcInput.value.trim();
      if (q.length < 3) {
        srcList.style.display = 'none';
        srcList.innerHTML = '';
        return;
      }
      srcList.style.display = 'block';
      srcList.innerHTML = `<div class="src-sug-empty">Searching locations…</div>`;
      searchTimer = window.setTimeout(async () => {
        // Match built-in sectors first for instant hits
        const localHits = Object.values(SIM_NODES)
          .filter((n) => n.id !== (ui.routeDest || 'HOSP') && n.label.toLowerCase().includes(q.toLowerCase()))
          .slice(0, 2)
          .map((n) => ({ isNode: true, id: n.id, label: `${n.label} (Sector)` }));
        const geoHits = await searchLocations(q);
        if (srcInput.value.trim() !== q) return;
        const rows = [
          ...localHits.map((h) => `<button type="button" class="src-sug-item" data-pick-node="${esc(h.id)}">${esc(h.label)}</button>`),
          ...geoHits.map((g, i) => `<button type="button" class="src-sug-item" data-pick-geo="${i}">${esc(g.label)}</button>`),
        ];
        srcList.innerHTML = rows.length ? rows.join('') : `<div class="src-sug-empty">No matching places found.</div>`;
        srcList.querySelectorAll('[data-pick-node]').forEach((b) => {
          b.addEventListener('click', () => {
            ui.customSource = null;
            ui.routeStart = b.getAttribute('data-pick-node');
            rerender();
          });
        });
        srcList.querySelectorAll('[data-pick-geo]').forEach((b) => {
          b.addEventListener('click', () => {
            const picked = geoHits[Number(b.getAttribute('data-pick-geo'))];
            if (!picked) return;
            ui.customSource = { lat: picked.lat, lng: picked.lng, label: picked.label, isLive: false };
            toast(`Source set to ${picked.label}`, 'success');
            rerender();
          });
        });
      }, 420);
    });
    srcInput.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        window.clearTimeout(searchTimer);
        const q = srcInput.value.trim();
        if (q.length < 3) return;
        const localHit = Object.values(SIM_NODES).find(
          (n) => n.id !== (ui.routeDest || 'HOSP') && n.label.toLowerCase().includes(q.toLowerCase())
        );
        const geoHits = await searchLocations(q);
        if (geoHits[0]) {
          ui.customSource = { lat: geoHits[0].lat, lng: geoHits[0].lng, label: geoHits[0].label, isLive: false };
          toast(`Source set to ${geoHits[0].label}`, 'success');
          rerender();
        } else if (localHit) {
          ui.customSource = null;
          ui.routeStart = localHit.id;
          toast(`Source set to ${localHit.label}`, 'success');
          rerender();
        } else {
          toast('No matching location found. Try adding city name.', 'warning');
        }
      }
    });
    srcList.addEventListener('mousedown', (e) => {
      if (e.target.closest('.src-sug-item')) e.preventDefault();
    });
    srcInput.addEventListener('blur', () => {
      window.setTimeout(() => { srcList.style.display = 'none'; }, 180);
    });
  }

  const routeSel = root.querySelector('#adm-route-start');
  if (routeSel) {
    routeSel.addEventListener('change', (e) => {
      if (!e.target.value) return;
      ui.customSource = null;
      ui.routeStart = e.target.value;
      rerender();
    });
  }
  const destSel = root.querySelector('#adm-route-dest');
  if (destSel) {
    destSel.addEventListener('change', (e) => {
      ui.routeDest = e.target.value;
      rerender();
    });
  }
  root.querySelectorAll('[data-adm-algo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.routeAlgo = btn.getAttribute('data-adm-algo');
      rerender();
    });
  });
  root.querySelectorAll('[data-amb-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.customSource = null;
      ui.routeStart = btn.getAttribute('data-amb-preview');
      rerender();
    });
  });
  root.querySelectorAll('[data-amb-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getState();
      const amb = s.ambulances.find((a) => a.id === btn.getAttribute('data-amb-toggle'));
      if (!amb) return;
      if (amb.status === 'En Route') {
        amb.status = 'Available';
        amb.case = 'Standby';
      } else {
        amb.status = 'En Route';
        amb.case = 'Simulated Emergency Dispatch';
        amb.etaMin = runPathfinding(amb.location, 'HOSP', amb.algorithm || 'astar').etaMin;
      }
      addSystemActivity(`${amb.id} status changed to ${amb.status}`, `Simulated location: ${SIM_NODES[amb.location]?.label || amb.location}`, amb.status === 'En Route' ? 'critical' : 'green');
      saveState();
      toast(`${amb.id} is now ${amb.status}.`, 'success');
      rerender();
    });
  });

  root.querySelectorAll('[data-adm-appt-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, status] = btn.getAttribute('data-adm-appt-status').split(':');
      const s = getState();
      const appt = s.appointments.find((a) => a.id === id);
      if (appt) {
        appt.status = status;
        addNotification('patient', `Your appointment ${id} has been ${status.toLowerCase()}.`, status === 'Rejected' ? 'alert' : 'info');
        addSystemActivity(`Appointment ${status.toLowerCase()} — ${appt.patientName} (${id})`, appt.doctorName, status === 'Approved' ? 'green' : 'amber');
        saveState();
        toast(`Appointment ${id} ${status}.`, status === 'Approved' ? 'success' : 'warning');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-adm-assign-doc]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const id = sel.getAttribute('data-adm-assign-doc');
      const s = getState();
      const appt = s.appointments.find((a) => a.id === id);
      const doc = s.doctors.find((d) => d.id === e.target.value);
      if (appt && doc) {
        appt.doctorId = doc.id;
        appt.doctorName = doc.name;
        appt.department = doc.department;
        addSystemActivity(`Doctor reassigned — ${id}`, `${appt.patientName} → ${doc.name}`, 'teal');
        saveState();
        toast(`Assigned ${doc.name} to ${id}.`, 'success');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-adm-reset-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      resetDemoData();
      toast('Demo data reset to initial state.', 'success');
      rerender();
    });
  });
}
