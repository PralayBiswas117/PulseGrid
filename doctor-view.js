import {
  getState,
  saveState,
  addNotification,
  addDoctorActivity,
  addSystemActivity,
  esc,
  initials,
} from './data.js?v=42';
import {
  ANALYTICS_PALETTE,
  renderHorizontalBarChart,
  renderSegmentedBar,
} from './charts.js?v=42';
import { icon } from './ui-icons.js?v=42';

export const DOCTOR_TABS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'patients', label: 'Patients', icon: 'users' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar' },
  { id: 'critical', label: 'Critical Care', icon: 'heart' },
  { id: 'activity', label: 'Activity Timeline', icon: 'activity' },
];

function priorityBadge(p) {
  const map = { Critical: 'badge-red', High: 'badge-amber', Medium: 'badge-teal', Normal: 'badge-green' };
  return `<span class="badge ${map[p] || 'badge-neutral'}">${esc(p)}</span>`;
}

export function renderDoctorView(tab, session, ui) {
  const s = getState();
  const doc = s.doctors.find((d) => d.id === session.profileId) || s.doctors[0];
  const criticalPts = s.patients.filter((p) => p.priority === 'Critical');
  const todayAppts = s.appointments.filter((a) => a.doctorId === doc.id || a.date === '2026-12-27');

  if (tab === 'patients') {
    const q = (ui.search || '').toLowerCase();
    const filter = ui.filter || 'All';
    const filtered = s.patients.filter((p) => {
      const okQ = !q || `${p.name} ${p.id} ${p.condition} ${p.department}`.toLowerCase().includes(q);
      const okF = filter === 'All' || p.priority === filter;
      return okQ && okF;
    });

    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Patient Management</h3>
            <p class="panel-sub">Click any patient to inspect full records, diagnosis, prescriptions & treatment notes (demo data).</p>
          </div>
        </div>
        <div class="toolbar">
          <div class="search-box">
            ${icon('search')}
            <input type="text" data-ui-search placeholder="Search patient name, ID, department, or condition..." value="${esc(ui.search || '')}" />
          </div>
          <select class="filter-select" data-ui-filter>
            ${['All', 'Critical', 'High', 'Medium', 'Normal'].map((pr) => `<option ${filter === pr ? 'selected' : ''}>${pr}</option>`).join('')}
          </select>
        </div>
        ${filtered.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Patient</th><th>ID</th><th>Age</th><th>Department</th><th>Condition</th><th>Priority</th><th>Action</th></tr></thead>
              <tbody>
                ${filtered.map((p) => `
                  <tr>
                    <td><strong>${esc(p.name)}</strong><div class="panel-sub">${esc(p.room)}</div></td>
                    <td>${esc(p.id)}</td>
                    <td>${p.age}</td>
                    <td>${esc(p.department)}</td>
                    <td>${esc(p.condition)}</td>
                    <td>${priorityBadge(p.priority)}</td>
                    <td><button class="mini-btn is-primary" data-doc-open-pt="${esc(p.id)}">View / Update</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No patients match your search criteria.</div>`}
      </div>
    `;
  }

  if (tab === 'schedule') {
    const surgeries = s.doctors.filter((d) => d.nextSurgery && d.nextSurgery !== 'None scheduled');
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Availability & Duty Schedule</h3>
            <p class="panel-sub">${esc(doc.schedule)} • ${esc(doc.room)}</p>
          </div>
          <button class="status-toggle ${doc.available ? '' : 'is-off'}" data-doc-toggle-avail>
            <span class="status-dot"></span> ${doc.available ? 'Available for Consults' : 'Unavailable / In Surgery'}
          </button>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Consultations & Appointments</h3></div>
          <div class="table-wrap">
            <table class="data-table" style="min-width:480px;">
              <thead><tr><th>Patient</th><th>Date & Time</th><th>Status</th><th>Update</th></tr></thead>
              <tbody>
                ${todayAppts.map((a) => `
                  <tr>
                    <td><strong>${esc(a.patientName)}</strong><div class="panel-sub">${esc(a.reason)}</div></td>
                    <td>${esc(a.date)} • ${esc(a.time)}</td>
                    <td><span class="badge ${a.status === 'Completed' ? 'badge-teal' : (a.status === 'Approved' ? 'badge-green' : 'badge-amber')}">${esc(a.status)}</span></td>
                    <td>
                      ${a.status !== 'Completed' && a.status !== 'Cancelled'
                        ? `<button class="mini-btn is-primary" data-doc-complete-appt="${esc(a.id)}">Complete</button>`
                        : `<span class="panel-sub">—</span>`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Surgery & Procedure Schedule</h3></div>
          <div class="timeline">
            ${surgeries.map((d) => `
              <div class="timeline-item">
                <span class="timeline-dot is-teal"></span>
                <div>
                  <div class="timeline-title">${esc(d.nextSurgery)}</div>
                  <div class="timeline-meta">${esc(d.name)} • ${esc(d.department)} (${esc(d.room)})</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (tab === 'critical') {
    return `
      <div class="panel" style="border-color:rgba(212,25,60,0.28);">
        <div class="panel-head">
          <div>
            <h3 style="color:var(--emergency);">Critical Patient Monitoring (${criticalPts.length})</h3>
            <p class="panel-sub">High-priority cases requiring continuous observation (simulated demo vitals)</p>
          </div>
          <span class="eyebrow is-emergency"><span class="eyebrow-dot"></span> Emergency Watch</span>
        </div>
        ${criticalPts.length ? `
          <div class="grid-2">
            ${criticalPts.map((p) => `
              <div class="kpi-card" style="border-color:rgba(212,25,60,0.28);background:#fff9fa;">
                <div class="kpi-top">
                  <div>
                    <strong style="font-size:1.05rem;">${esc(p.name)}</strong>
                    <div class="panel-sub">${esc(p.id)} • ${esc(p.room)} • Blood ${esc(p.bloodGroup)}</div>
                  </div>
                  ${priorityBadge(p.priority)}
                </div>
                <div style="font-size:0.86rem;font-weight:600;color:var(--ink);">${esc(p.condition)}</div>
                <div class="kv-grid" style="grid-template-columns:repeat(4,1fr);gap:6px;">
                  <div class="kv-item" style="padding:7px;"><small>BP</small><strong style="font-size:0.78rem;">${esc(p.vitals.bp)}</strong></div>
                  <div class="kv-item" style="padding:7px;"><small>HR</small><strong style="font-size:0.78rem;">${esc(p.vitals.hr)}</strong></div>
                  <div class="kv-item" style="padding:7px;"><small>SpO₂</small><strong style="font-size:0.78rem;">${esc(p.vitals.spo2)}</strong></div>
                  <div class="kv-item" style="padding:7px;"><small>Temp</small><strong style="font-size:0.78rem;">${esc(p.vitals.temp)}</strong></div>
                </div>
                <div style="font-size:0.8rem;color:var(--ink-muted);">${esc(p.treatmentNotes)}</div>
                <div style="display:flex;gap:8px;">
                  <button class="mini-btn is-primary" data-doc-open-pt="${esc(p.id)}">Update Treatment</button>
                  <button class="mini-btn" data-doc-stabilize="${esc(p.id)}">Mark Stabilized</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="empty-state">No critical patients currently flagged.</div>`}
      </div>
    `;
  }

  if (tab === 'activity') {
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Clinical Activity Timeline</h3>
            <p class="panel-sub">Live demo log of consultations, surgeries, critical alerts & prescriptions</p>
          </div>
        </div>
        <div class="timeline">
          ${s.doctorTimeline.map((item) => `
            <div class="timeline-item">
              <span class="timeline-dot ${item.type === 'critical' ? 'is-red' : (item.type === 'teal' ? 'is-teal' : '')}"></span>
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
    <div class="welcome-banner is-doctor">
      <div class="profile-banner">
        <div class="profile-avatar-lg" style="background:linear-gradient(135deg,var(--teal),#135e59);">${esc(initials(doc.name))}</div>
        <div>
          <h2>Good day, ${esc(doc.name)}</h2>
          <p>${esc(doc.specialty)} • ${esc(doc.department)} • ${esc(doc.room)}</p>
        </div>
      </div>
      <button class="status-toggle ${doc.available ? '' : 'is-off'}" data-doc-toggle-avail>
        <span class="status-dot"></span> ${doc.available ? 'Available' : 'Unavailable'}
      </button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Today's Appointments</span><span class="kpi-icon is-teal">${icon('calendar')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${todayAppts.length}</div>
          <span class="vz-delta is-teal">${Math.round((todayAppts.filter((a) => a.status === 'Approved').length / Math.max(1, todayAppts.length)) * 100)}% ready</span>
        </div>
        ${renderSegmentedBar([
          { label: 'Approved', value: todayAppts.filter((a) => a.status === 'Approved').length, color: ANALYTICS_PALETTE.cyan },
          { label: 'Pending', value: todayAppts.filter((a) => a.status === 'Pending').length, color: ANALYTICS_PALETTE.amber },
          { label: 'Done', value: todayAppts.filter((a) => a.status === 'Completed').length, color: ANALYTICS_PALETTE.lime },
        ], { showLegend: false })}
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Assigned Patients</span><span class="kpi-icon">${icon('users')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val">${s.patients.filter((p) => p.status !== 'Discharged').length}</div>
          <span class="vz-delta">${s.patients.filter((p) => p.status === 'Admitted').length} admitted</span>
        </div>
        <div class="kpi-foot">${s.patients.filter((p) => p.status === 'Discharged').length} discharged in log</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Critical Alerts</span><span class="kpi-icon is-red">${icon('alert')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val" style="color:var(--emergency);">${criticalPts.length}</div>
          <span class="vz-delta is-red">${Math.round((criticalPts.length / Math.max(1, s.patients.filter((p) => p.status !== 'Discharged').length)) * 100)}% share</span>
        </div>
        <div class="kpi-foot">Requires continuous telemetry</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Next Procedure</span><span class="kpi-icon is-amber">${icon('clock')}</span></div>
        <div class="kpi-val-row">
          <div class="kpi-val" style="font-size:1.5rem;">16:00</div>
          <span class="vz-delta is-purple">Scheduled</span>
        </div>
        <div class="kpi-foot">${esc(doc.nextSurgery)}</div>
      </div>
    </div>

    <div class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Patient Load by Priority</h3>
            <p class="panel-sub">Active &amp; tracked caseload distribution</p>
          </div>
        </div>
        ${renderHorizontalBarChart([
          { label: 'Critical', value: s.patients.filter((p) => p.priority === 'Critical').length, color: ANALYTICS_PALETTE.crimson },
          { label: 'High', value: s.patients.filter((p) => p.priority === 'High').length, color: ANALYTICS_PALETTE.amber },
          { label: 'Medium', value: s.patients.filter((p) => p.priority === 'Medium').length, color: ANALYTICS_PALETTE.purple },
          { label: 'Normal', value: s.patients.filter((p) => p.priority === 'Normal').length, color: ANALYTICS_PALETTE.cyan },
        ], { unit: ' pts' })}
        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);">
          ${renderSegmentedBar([
            { label: 'Critical', value: s.patients.filter((p) => p.priority === 'Critical').length, color: ANALYTICS_PALETTE.crimson },
            { label: 'High', value: s.patients.filter((p) => p.priority === 'High').length, color: ANALYTICS_PALETTE.amber },
            { label: 'Medium', value: s.patients.filter((p) => p.priority === 'Medium').length, color: ANALYTICS_PALETTE.purple },
            { label: 'Normal', value: s.patients.filter((p) => p.priority === 'Normal').length, color: ANALYTICS_PALETTE.cyan },
          ])}
        </div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h3>Recent Activity</h3>
          <button class="btn btn-ghost btn-sm" data-switch-tab="activity">All ${icon('arrowRight')}</button>
        </div>
        <div class="timeline">
          ${s.doctorTimeline.slice(0, 4).map((item) => `
            <div class="timeline-item">
              <span class="timeline-dot ${item.type === 'critical' ? 'is-red' : (item.type === 'teal' ? 'is-teal' : '')}"></span>
              <div>
                <div class="timeline-title">${esc(item.title)}</div>
                <div class="timeline-meta">${esc(item.time)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

export function bindDoctorHandlers(root, session, ui, rerender, toast, openModal, closeModal) {
  root.querySelectorAll('[data-doc-toggle-avail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getState();
      const doc = s.doctors.find((d) => d.id === session.profileId) || s.doctors[0];
      doc.available = !doc.available;
      addDoctorActivity(`Availability changed — ${doc.name}`, doc.available ? 'Now Available for consultations' : 'Set to Unavailable / In Surgery', 'teal');
      saveState();
      toast(`Status updated to ${doc.available ? 'Available' : 'Unavailable'}.`, 'success');
      rerender();
    });
  });

  root.querySelectorAll('[data-doc-complete-appt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-doc-complete-appt');
      const s = getState();
      const appt = s.appointments.find((a) => a.id === id);
      if (appt) {
        appt.status = 'Completed';
        appt.waitMin = 0;
        addDoctorActivity(`Consultation completed — ${appt.patientName}`, `${appt.department} • ${appt.reason}`, 'green');
        addNotification('patient', `Your consultation (${id}) with ${appt.doctorName} is marked completed.`);
        saveState();
        toast(`Appointment ${id} marked completed.`, 'success');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-doc-stabilize]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-doc-stabilize');
      const s = getState();
      const pt = s.patients.find((p) => p.id === id);
      if (pt) {
        pt.priority = 'High';
        addDoctorActivity(`Critical patient stabilized — ${pt.name} (${pt.id})`, 'Downgraded from Critical to High monitoring.', 'teal');
        addSystemActivity(`Priority updated — ${pt.name}`, 'Critical → High', 'teal');
        saveState();
        toast(`${pt.name} moved to High priority monitoring.`, 'success');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-doc-open-pt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-doc-open-pt');
      const s = getState();
      const pt = s.patients.find((p) => p.id === id);
      if (!pt) return;
      const body = `
        <div class="kv-grid" style="margin-bottom:16px;">
          <div class="kv-item"><small>Patient ID</small><strong>${esc(pt.id)}</strong></div>
          <div class="kv-item"><small>Age / Gender / Blood</small><strong>${pt.age} / ${esc(pt.gender)} / ${esc(pt.bloodGroup)}</strong></div>
          <div class="kv-item"><small>Department / Room</small><strong>${esc(pt.department)} • ${esc(pt.room)}</strong></div>
          <div class="kv-item"><small>Medical History</small><strong>${esc(pt.history.join(', '))}</strong></div>
        </div>
        <form id="doc-pt-edit-form">
          <div class="field">
            <label for="d-priority">Priority Status</label>
            <select id="d-priority" name="priority">
              ${['Critical', 'High', 'Medium', 'Normal'].map((pr) => `<option ${pt.priority === pr ? 'selected' : ''}>${pr}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="d-diag">Diagnosis</label>
            <textarea id="d-diag" name="diagnosis" rows="2">${esc(pt.diagnosis)}</textarea>
          </div>
          <div class="field">
            <label for="d-notes">Treatment Notes & Prescriptions</label>
            <textarea id="d-notes" name="treatmentNotes" rows="3">${esc(pt.treatmentNotes)}</textarea>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal>Close</button>
            <button type="submit" class="btn btn-primary">${icon('check')} Save Clinical Update</button>
          </div>
        </form>
      `;
      openModal(`Patient Details — ${pt.name}`, body, (modal) => {
        const form = modal.querySelector('#doc-pt-edit-form');
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          pt.priority = String(fd.get('priority') || pt.priority);
          pt.diagnosis = String(fd.get('diagnosis') || '').trim();
          pt.treatmentNotes = String(fd.get('treatmentNotes') || '').trim();
          addDoctorActivity(`Prescription/notes updated — ${pt.name} (${pt.id})`, `Priority: ${pt.priority}`, pt.priority === 'Critical' ? 'critical' : 'green');
          if (pt.id === 'PT-1042') {
            addNotification('patient', `Dr. update: Your treatment notes were updated by ${session.name}.`);
          }
          saveState();
          closeModal();
          toast(`Updated clinical record for ${pt.name}.`, 'success');
          rerender();
        });
      });
    });
  });
}
