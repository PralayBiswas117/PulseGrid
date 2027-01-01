import {
  DEPARTMENTS,
  getState,
  saveState,
  addNotification,
  addSystemActivity,
  esc,
  initials,
} from './data.js?v=42';
import {
  ANALYTICS_PALETTE,
  renderThinLineChart,
  renderSparklineSvg,
  renderSegmentedBar,
} from './charts.js?v=42';
import { icon } from './ui-icons.js?v=42';
import { openPaymentGatewayModal } from './payment-gateway.js?v=42';

export function downloadInvoiceReceipt(inv, patient, toast, extra = {}) {
  if (!inv) return;
  const text = [
    '=========================================',
    'PULSEGRID — SMART HOSPITAL (TEST RECEIPT)',
    '=========================================',
    `Invoice ID : ${inv.id}`,
    `Date       : ${inv.date}`,
    `Patient    : ${patient?.name || 'Patient'} (${patient?.id || '—'})`,
    `Service    : ${inv.service}`,
    `Amount     : INR ${Number(inv.amount).toFixed(2)}`,
    `Status     : ${inv.status}`,
    `Method     : ${inv.method}`,
    extra.txnId ? `Txn ID     : ${extra.txnId}` : null,
    extra.orderId ? `Order ID   : ${extra.orderId}` : null,
    '-----------------------------------------',
    'NOTE: Simulated test gateway receipt.',
    'Not a real charge or tax invoice.',
    '=========================================',
  ].filter(Boolean).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${inv.id}-pulsegrid-receipt.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast?.(`Downloaded ${inv.id}.`, 'success');
}

export const PATIENT_TABS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'appointments', label: 'My Appointments', icon: 'calendar' },
  { id: 'records', label: 'Medical Records', icon: 'fileText' },
  { id: 'payments', label: 'Payments', icon: 'creditCard' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
];

function badgeForStatus(status) {
  const map = {
    Approved: 'badge-green',
    Confirmed: 'badge-green',
    Completed: 'badge-teal',
    Pending: 'badge-amber',
    Cancelled: 'badge-red',
    Rejected: 'badge-red',
    Paid: 'badge-green',
    Active: 'badge-green',
    Verified: 'badge-teal',
    Finalized: 'badge-neutral',
  };
  return `<span class="badge ${map[status] || 'badge-neutral'}">${esc(status)}</span>`;
}

function resolvePatient(s, session) {
  return s.patients.find((p) => p.id === session.profileId) || s.patients[0] || {
    id: session.profileId || 'PT-NEW',
    name: session.name || 'Patient',
    age: 30,
    gender: 'Other',
    bloodGroup: 'O+',
    phone: '',
    email: session.email || '',
    department: 'General Medicine',
    condition: 'Initial Registration',
    priority: 'Normal',
    status: 'Outpatient',
    room: 'OPD-1',
    history: ['Registered via Patient Portal'],
    diagnosis: 'Pending initial evaluation',
    treatmentNotes: 'No active treatment notes yet.',
    vitals: { bp: '120/80', hr: '74 bpm', spo2: '99%', temp: '98.4 °F' },
  };
}

export function renderPatientView(tab, session, ui) {
  const s = getState();
  const patient = resolvePatient(s, session);
  const myAppts = s.appointments.filter((a) => a.patientId === patient.id);
  const upcoming = myAppts.filter((a) => a.status === 'Approved' || a.status === 'Pending');
  const nextAppt = upcoming[0];
  const myRecords = s.records.filter((r) => r.patientId === patient.id);
  const myInvoices = s.invoices.filter((inv) => inv.patientId === patient.id);
  const myNotifs = s.notifications.filter((n) => n.role === 'patient');
  const pendingDue = myInvoices.filter((i) => i.status === 'Pending').reduce((sum, i) => sum + i.amount, 0);

  if (tab === 'appointments') {
    const q = (ui.search || '').toLowerCase();
    const filter = ui.filter || 'All';
    const filtered = myAppts.filter((a) => {
      const okQ = !q || `${a.doctorName} ${a.department} ${a.reason} ${a.id}`.toLowerCase().includes(q);
      const okF = filter === 'All' || a.status === filter;
      return okQ && okF;
    });

    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Book an Appointment</h3>
            <p class="panel-sub">Demo scheduling — updates instantly inside this browser session.</p>
          </div>
        </div>
        <form id="pt-book-form" class="form-grid" novalidate>
          <div class="field">
            <label for="pt-dept">Department</label>
            <select id="pt-dept" name="department" required>
              ${DEPARTMENTS.map((d) => `<option value="${esc(d)}" ${ui.bookDept === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="pt-doc">Available Doctor</label>
            <select id="pt-doc" name="doctorId" required>
              ${s.doctors
                .filter((d) => !ui.bookDept || d.department === ui.bookDept)
                .map((d) => `<option value="${esc(d.id)}" ${!d.available ? 'disabled' : ''}>${esc(d.name)} — ${esc(d.department)}${d.available ? '' : ' (Unavailable)'}</option>`)
                .join('') || s.doctors.filter((d) => d.available).map((d) => `<option value="${esc(d.id)}">${esc(d.name)} — ${esc(d.department)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="pt-date">Preferred Date</label>
            <input id="pt-date" name="date" type="date" value="2026-12-30" required />
          </div>
          <div class="field">
            <label for="pt-time">Preferred Time</label>
            <select id="pt-time" name="time" required>
              <option>09:30 AM</option>
              <option>10:30 AM</option>
              <option>12:00 PM</option>
              <option>02:30 PM</option>
              <option>04:00 PM</option>
            </select>
          </div>
          <div class="field span-2">
            <label for="pt-reason">Reason for Visit</label>
            <input id="pt-reason" name="reason" type="text" placeholder="e.g., Routine check-up, ECG review, follow-up consultation" required />
          </div>
          <div class="span-2" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${icon('plus')} Request Appointment</button>
          </div>
        </form>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Appointment History</h3>
            <p class="panel-sub">${filtered.length} appointment(s) found</p>
          </div>
        </div>
        <div class="toolbar">
          <div class="search-box">
            ${icon('search')}
            <input type="text" data-ui-search placeholder="Search doctor, department, or reason..." value="${esc(ui.search || '')}" />
          </div>
          <select class="filter-select" data-ui-filter>
            ${['All', 'Approved', 'Pending', 'Completed', 'Cancelled'].map((st) => `<option ${filter === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
        ${filtered.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>ID</th><th>Doctor</th><th>Department</th><th>Date & Time</th><th>Est. Wait</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${filtered.map((a) => `
                  <tr>
                    <td><strong>${esc(a.id)}</strong></td>
                    <td>${esc(a.doctorName)}</td>
                    <td>${esc(a.department)}</td>
                    <td>${esc(a.date)} • ${esc(a.time)}</td>
                    <td>${a.status === 'Approved' || a.status === 'Pending' ? `${a.waitMin} min` : '—'}</td>
                    <td>${badgeForStatus(a.status)}</td>
                    <td>
                      ${(a.status === 'Approved' || a.status === 'Pending')
                        ? `<button class="mini-btn is-danger" data-pt-cancel="${esc(a.id)}">Cancel</button>`
                        : `<span class="panel-sub">—</span>`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No matching appointments found.</div>`}
      </div>
    `;
  }

  if (tab === 'records') {
    const q = (ui.search || '').toLowerCase();
    const filter = ui.filter || 'All';
    const filtered = myRecords.filter((r) => {
      const okQ = !q || `${r.title} ${r.doctor} ${r.summary}`.toLowerCase().includes(q);
      const okF = filter === 'All' || r.type === filter;
      return okQ && okF;
    });

    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Medical Profile & History</h3>
            <p class="panel-sub">Demo Electronic Health Record for ${esc(patient.name)} (${esc(patient.id)})</p>
          </div>
        </div>
        <div class="kv-grid" style="margin-bottom:14px;">
          <div class="kv-item"><small>Current Diagnosis</small><strong>${esc(patient.diagnosis)}</strong></div>
          <div class="kv-item"><small>Treatment Plan</small><strong>${esc(patient.treatmentNotes)}</strong></div>
          <div class="kv-item"><small>Blood Group & Vitals</small><strong>${esc(patient.bloodGroup)} • BP ${esc(patient.vitals.bp)} • HR ${esc(patient.vitals.hr)} • SpO₂ ${esc(patient.vitals.spo2)}</strong></div>
          <div class="kv-item"><small>Recorded History</small><strong>${esc(patient.history.join(' • '))}</strong></div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Prescriptions, Lab & Consultation Records</h3>
            <p class="panel-sub">Filtered results (${filtered.length})</p>
          </div>
        </div>
        <div class="toolbar">
          <div class="search-box">
            ${icon('search')}
            <input type="text" data-ui-search placeholder="Search prescriptions, tests, or doctors..." value="${esc(ui.search || '')}" />
          </div>
          <select class="filter-select" data-ui-filter>
            ${['All', 'Consultation', 'Prescription', 'Lab Report', 'Test Report'].map((t) => `<option ${filter === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        ${filtered.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Doctor / Source</th><th>Summary</th><th>Status</th></tr></thead>
              <tbody>
                ${filtered.map((r) => `
                  <tr>
                    <td>${esc(r.date)}</td>
                    <td><span class="badge badge-neutral">${esc(r.type)}</span></td>
                    <td><strong>${esc(r.title)}</strong></td>
                    <td>${esc(r.doctor)}</td>
                    <td>${esc(r.summary)}</td>
                    <td>${badgeForStatus(r.status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No medical records match your filter.</div>`}
      </div>
    `;
  }

  if (tab === 'payments') {
    const paidSum = myInvoices.filter((i) => i.status === 'Paid').reduce((a, b) => a + b.amount, 0);
    const totalBilled = paidSum + pendingDue;
    const paidPct = totalBilled > 0 ? Math.round((paidSum / totalBilled) * 100) : 100;
    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Total Paid</span><span class="kpi-icon">${icon('creditCard')}</span></div>
          <div class="kpi-val-row">
            <div class="kpi-val">₹${paidSum.toLocaleString('en-IN')}</div>
            <span class="vz-delta">${paidPct}% settled</span>
          </div>
          <div class="kpi-foot">${myInvoices.filter((i) => i.status === 'Paid').length} completed invoice(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Pending Charges</span><span class="kpi-icon is-amber">${icon('clock')}</span></div>
          <div class="kpi-val-row">
            <div class="kpi-val">₹${pendingDue.toLocaleString('en-IN')}</div>
            <span class="vz-delta ${pendingDue > 0 ? 'is-amber' : ''}">${pendingDue > 0 ? 'Due' : 'Clear'}</span>
          </div>
          <div class="kpi-foot">Simulated billing — no real charge</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Settlement Progress</span><span class="kpi-icon is-teal">${icon('check')}</span></div>
          <div class="kpi-val-row">
            <div class="kpi-val">${paidPct}%</div>
            <span class="vz-delta is-teal">${myInvoices.length} total</span>
          </div>
          ${renderSegmentedBar([
            { label: 'Paid', value: paidSum, color: ANALYTICS_PALETTE.lime },
            { label: 'Pending', value: pendingDue, color: ANALYTICS_PALETTE.amber },
          ])}
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Consultation Charges & Invoice History</h3>
            <p class="panel-sub">Demo billing portal — invoices download as printable text receipts.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Invoice ID</th><th>Date</th><th>Service</th><th>Amount</th><th>Method</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${myInvoices.map((inv) => `
                <tr>
                  <td><strong>${esc(inv.id)}</strong></td>
                  <td>${esc(inv.date)}</td>
                  <td>${esc(inv.service)}</td>
                  <td><strong>₹${inv.amount.toLocaleString('en-IN')}</strong></td>
                  <td>${esc(inv.method)}</td>
                  <td>${badgeForStatus(inv.status)}</td>
                  <td>
                    <div class="row-actions">
                      ${inv.status === 'Pending' ? `
                        <button class="mini-btn is-primary" data-pt-pay="${esc(inv.id)}">Pay Now</button>
                        <button class="mini-btn" data-pt-paylink="${esc(inv.id)}" title="Open unique Razorpay-style payment link">Link &nearr;</button>
                      ` : ''}
                      <button class="mini-btn" data-pt-download="${esc(inv.id)}">${icon('download')} Invoice</button>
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

  if (tab === 'notifications') {
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Notifications & Hospital Updates</h3>
            <p class="panel-sub">${myNotifs.filter((n) => !n.read).length} unread alert(s)</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-mark-all-read="patient">${icon('check')} Mark All Read</button>
        </div>
        ${myNotifs.length ? `
          <div class="timeline">
            ${myNotifs.map((n) => `
              <div class="timeline-item">
                <span class="timeline-dot ${n.read ? '' : 'is-amber'}"></span>
                <div>
                  <div class="timeline-title">${esc(n.text)}</div>
                  <div class="timeline-meta">${esc(n.time)} ${n.read ? '• Read' : '• Unread'}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="empty-state">You're all caught up.</div>`}
      </div>
    `;
  }

  // Overview
  return `
    <div class="welcome-banner">
      <div class="profile-banner">
        <div class="profile-avatar-lg">
          ${session.avatarUrl
            ? `<img src="${esc(session.avatarUrl)}" alt="${esc(patient.name)}" referrerpolicy="no-referrer" onerror="this.remove();this.parentElement.textContent='${esc(initials(patient.name))}';" />`
            : esc(initials(patient.name))}
        </div>
        <div>
          <h2>Welcome back, ${esc(patient.name)}</h2>
          <p>${esc(patient.id)} • ${esc(patient.age)} yrs • Blood Group <strong>${esc(patient.bloodGroup)}</strong> • Primary Dept: ${esc(patient.department)}${session.emailVerified ? ' • <span style="color:var(--primary-dark);font-weight:600;">Verified Email</span>' : ''}</p>
        </div>
      </div>
      <button class="btn btn-primary" data-switch-tab="appointments">${icon('plus')} Book Appointment</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Upcoming Visits</span><span class="kpi-icon">${icon('calendar')}</span></div>
        <div class="kpi-val">${upcoming.length}</div>
        <div class="kpi-foot">${nextAppt ? `${nextAppt.date} • ${nextAppt.time}` : 'No upcoming visit'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Appointment Status</span><span class="kpi-icon is-teal">${icon('check')}</span></div>
        <div class="kpi-val" style="font-size:1.35rem;">${nextAppt ? esc(nextAppt.status) : 'Idle'}</div>
        <div class="kpi-foot">${nextAppt ? esc(nextAppt.doctorName) : 'Book a consultation'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Est. Waiting Time</span><span class="kpi-icon is-amber">${icon('clock')}</span></div>
        <div class="kpi-val">${nextAppt ? `${nextAppt.waitMin}m` : '—'}</div>
        <div class="kpi-foot">Simulated queue estimate</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Pending Balance</span><span class="kpi-icon is-red">${icon('creditCard')}</span></div>
        <div class="kpi-val">₹${pendingDue.toLocaleString('en-IN')}</div>
        <div class="kpi-foot">${myRecords.length} records in vault</div>
      </div>
    </div>

    <div class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Upcoming Appointments</h3>
            <p class="panel-sub">Next scheduled visits & estimated wait</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-switch-tab="appointments">View All ${icon('arrowRight')}</button>
        </div>
        ${upcoming.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Doctor</th><th>Department</th><th>Date & Time</th><th>Status</th></tr></thead>
              <tbody>
                ${upcoming.slice(0, 4).map((a) => `
                  <tr>
                    <td><strong>${esc(a.doctorName)}</strong></td>
                    <td>${esc(a.department)}</td>
                    <td>${esc(a.date)} • ${esc(a.time)}</td>
                    <td>${badgeForStatus(a.status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No upcoming appointments scheduled.</div>`}
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Resting Heart Rate</h3>
            <p class="panel-sub">6-month telemetry trend (bpm)</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            ${renderSparklineSvg([78, 76, 75, 77, 73, 74], ANALYTICS_PALETTE.cyan, { width: 58, height: 20 })}
            <span class="vz-delta is-teal">−4 vs Jul</span>
          </div>
        </div>
        ${renderThinLineChart([
          { label: 'Jul', value: 78 },
          { label: 'Aug', value: 76 },
          { label: 'Sep', value: 75 },
          { label: 'Oct', value: 77 },
          { label: 'Nov', value: 73 },
          { label: 'Dec', value: 74 },
        ], { color: ANALYTICS_PALETTE.cyan, unit: ' bpm' })}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Recent Activity</h3></div>
      <div class="timeline">
        ${myNotifs.slice(0, 4).map((n) => `
          <div class="timeline-item">
            <span class="timeline-dot"></span>
            <div>
              <div class="timeline-title">${esc(n.text)}</div>
              <div class="timeline-meta">${esc(n.time)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function bindPatientHandlers(root, session, ui, rerender, toast, openModal, closeModal) {
  const deptSel = root.querySelector('#pt-dept');
  if (deptSel) {
    deptSel.addEventListener('change', (e) => {
      ui.bookDept = e.target.value;
      rerender();
    });
  }

  const bookForm = root.querySelector('#pt-book-form');
  if (bookForm) {
    bookForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(bookForm);
      const department = String(fd.get('department') || '').trim();
      const doctorId = String(fd.get('doctorId') || '').trim();
      const date = String(fd.get('date') || '').trim();
      const time = String(fd.get('time') || '').trim();
      const reason = String(fd.get('reason') || '').trim();
      if (!department || !doctorId || !date || !time || !reason) {
        toast('Please fill in all appointment fields.', 'error');
        return;
      }
      const s = getState();
      const patient = resolvePatient(s, session);
      const doctor = s.doctors.find((d) => d.id === doctorId);
      const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 90 + 10)}`.toUpperCase();
      const id = `AP-${suffix}`;
      s.appointments.unshift({
        id,
        patientId: patient.id,
        patientName: patient.name,
        doctorId,
        doctorName: doctor ? doctor.name : 'Assigned Doctor',
        department,
        date,
        time,
        reason,
        status: 'Pending',
        waitMin: 15,
      });
      s.invoices.unshift({
        id: `INV-${suffix}`,
        patientId: patient.id,
        date,
        service: `${department} Consultation (${id})`,
        amount: 950,
        status: 'Pending',
        method: '—',
      });
      addNotification('patient', `Appointment ${id} requested with ${doctor?.name || department} for ${date} at ${time}.`);
      addNotification('admin', `New appointment request ${id} from ${patient.name} awaits approval.`);
      addSystemActivity(`Appointment requested — ${patient.name} (${id})`, `${department} • ${date} ${time}`, 'green');
      saveState();
      toast(`Appointment ${id} submitted!`, 'success');
      rerender();
    });
  }

  root.querySelectorAll('[data-pt-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-cancel');
      const s = getState();
      const appt = s.appointments.find((a) => a.id === id);
      if (appt) {
        appt.status = 'Cancelled';
        appt.waitMin = 0;
        addNotification('patient', `Appointment ${id} with ${appt.doctorName} was cancelled.`);
        addSystemActivity(`Appointment cancelled — ${appt.patientName} (${id})`, appt.department, 'amber');
        saveState();
        toast(`Appointment ${id} cancelled.`, 'warning');
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-pt-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-pay');
      const s = getState();
      const inv = s.invoices.find((i) => i.id === id);
      const patient = resolvePatient(s, session);
      if (!inv) return;
      openPaymentGatewayModal(inv, patient, openModal, closeModal, {
        toast,
        onSuccess: ({ method, txnId, orderId }) => {
          inv.status = 'Paid';
          inv.method = method;
          inv._lastTxnId = txnId;
          inv._lastOrderId = orderId;
          addNotification('patient', `Payment completed for invoice ${id} (₹${inv.amount.toLocaleString('en-IN')}) via ${method}. Ref: ${txnId}`);
          addSystemActivity(`Invoice paid — ${patient.name} (${id})`, `${method} • ${txnId}`, 'green');
          saveState();
          toast(`Payment successful for ${id} (${txnId}).`, 'success');
          rerender();
        },
        onDownload: (paidInv) => downloadInvoiceReceipt(paidInv, patient, toast, {
          txnId: paidInv._lastTxnId,
          orderId: paidInv._lastOrderId,
        }),
      });
    });
  });

  root.querySelectorAll('[data-pt-paylink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-paylink');
      window.location.hash = `#/pay/${encodeURIComponent(id)}`;
    });
  });

  root.querySelectorAll('[data-pt-download]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-download');
      const s = getState();
      const inv = s.invoices.find((i) => i.id === id);
      const patient = resolvePatient(s, session);
      downloadInvoiceReceipt(inv, patient, toast, {
        txnId: inv?._lastTxnId,
        orderId: inv?._lastOrderId,
      });
    });
  });
}
