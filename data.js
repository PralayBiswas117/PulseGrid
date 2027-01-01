// PULSEGRID Data Store & Supabase Backend Layer
// Real Supabase Auth + Postgres 17 (RLS-enforced) with local cache snapshot.

import {
  sbSignInWithPassword,
  sbSignUp,
  sbResendVerification,
  sbRecoverPassword,
  sbUpdatePassword,
  sbGetUser,
  sbRefreshSession,
  sbSignOut,
  sbGoogleOAuthUrl,
  sbBuildGoogleOAuthUrl,
  sbExchangeCodeForSession,
  getOAuthPkceVerifier,
  clearOAuthPkce,
  sbSelect,
  sbInsert,
  sbPatch,
  sbDelete,
  sbRpc,
} from './supabase-client.js?v=42';

const STORE_KEY = 'pulsegrid_demo_store_v2';
const SESSION_KEY = 'pulsegrid_sb_session_v1';

export const DEMO_ACCOUNTS = {
  patient: {
    role: 'patient',
    username: 'patient',
    email: 'ananya.sharma@pulsegrid.app',
    password: 'Pulse@123',
    profileId: 'PT-1042',
    name: 'Ananya Sharma',
    title: 'Patient Portal',
  },
  doctor: {
    role: 'doctor',
    username: 'doctor',
    email: 'dr.rajesh@pulsegrid.app',
    password: 'Doctor@123',
    profileId: 'DR-201',
    name: 'Dr. Rajesh Nair',
    title: 'Chief Cardiologist',
  },
  admin: {
    role: 'admin',
    username: 'admin',
    email: 'admin@pulsegrid.app',
    password: 'Admin@123',
    profileId: 'AD-001',
    name: 'Meera Kulkarni',
    title: 'Hospital Operations Director',
  },
};

export function getGoogleOAuthUrl() {
  return sbGoogleOAuthUrl(`${window.location.origin}/`);
}

export async function buildGoogleOAuthUrl() {
  return sbBuildGoogleOAuthUrl(`${window.location.origin}/`);
}

export async function completeOAuthFromCode(authCode, remember = true) {
  const verifier = getOAuthPkceVerifier();
  if (!verifier) {
    return { ok: false, error: 'Sign-in session expired or was started in another tab. Please click Continue with Google again.' };
  }
  const ex = await sbExchangeCodeForSession(authCode, verifier);
  if (!ex.ok || !ex.data?.access_token) {
    return { ok: false, error: ex.error || 'Could not complete Google sign-in.' };
  }
  return completeSessionFromTokens(
    ex.data.access_token,
    ex.data.refresh_token || null,
    Number(ex.data.expires_in || 3600),
    remember
  );
}

function safeAvatarUrl(raw) {
  const s = String(raw || '').trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
}

export const DEPARTMENTS = [
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'Emergency Medicine',
  'Pediatrics',
  'General Medicine',
];

function createSeedState() {
  return {
    patients: [
      {
        id: 'PT-1042',
        name: 'Ananya Sharma',
        age: 34,
        gender: 'Female',
        bloodGroup: 'O+',
        phone: '+91 98201 44120',
        email: 'ananya.sharma@demo.pulsegrid',
        department: 'Cardiology',
        doctorId: 'DR-201',
        condition: 'Arrhythmia Follow-up',
        priority: 'Normal',
        status: 'Outpatient',
        admittedAt: '2026-12-10',
        room: 'OPD-3',
        history: ['Mild palpitations (2024)', 'Annual ECG normal (2025)', 'Sinus tachycardia evaluation (2026)'],
        diagnosis: 'Benign paroxysmal atrial palpitations — stable under low-dose beta blocker.',
        treatmentNotes: 'Continue Metoprolol 25mg OD. Avoid excess caffeine. Repeat Holter monitor in 6 weeks.',
        vitals: { bp: '118/76', hr: '74 bpm', spo2: '99%', temp: '98.4 °F' },
      },
      {
        id: 'PT-1043',
        name: 'Vikram Deshmukh',
        age: 62,
        gender: 'Male',
        bloodGroup: 'A+',
        phone: '+91 98112 73904',
        email: 'vikram.d@demo.pulsegrid',
        department: 'Cardiology',
        doctorId: 'DR-201',
        condition: 'Acute Coronary Syndrome',
        priority: 'Critical',
        status: 'Admitted',
        admittedAt: '2026-12-26',
        room: 'ICU-02',
        history: ['Hypertension (8 yrs)', 'Type 2 Diabetes', 'Former smoker'],
        diagnosis: 'NSTEMI — awaiting post-stabilization coronary angiography.',
        treatmentNotes: 'Continuous telemetry, dual antiplatelet therapy, heparin infusion. Monitor troponin every 4 hrs.',
        vitals: { bp: '146/92', hr: '104 bpm', spo2: '94%', temp: '98.9 °F' },
      },
      {
        id: 'PT-1044',
        name: 'Riya Chatterjee',
        age: 28,
        gender: 'Female',
        bloodGroup: 'B+',
        phone: '+91 97445 61209',
        email: 'riya.c@demo.pulsegrid',
        department: 'Neurology',
        doctorId: 'DR-202',
        condition: 'Recurring Migraine with Aura',
        priority: 'Normal',
        status: 'Outpatient',
        admittedAt: '2026-12-18',
        room: 'OPD-7',
        history: ['Seasonal sinusitis', 'Visual aura episodes since 2023'],
        diagnosis: 'Classic migraine without structural abnormalities on MRI.',
        treatmentNotes: 'Sumatriptan 50mg PRN, sleep hygiene counseling, magnesium prophylaxis.',
        vitals: { bp: '114/72', hr: '70 bpm', spo2: '99%', temp: '98.2 °F' },
      },
      {
        id: 'PT-1045',
        name: 'Arjun Menon',
        age: 49,
        gender: 'Male',
        bloodGroup: 'AB-',
        phone: '+91 98950 22318',
        email: 'arjun.m@demo.pulsegrid',
        department: 'Emergency Medicine',
        doctorId: 'DR-204',
        condition: 'Polytrauma — Road Accident',
        priority: 'Critical',
        status: 'Admitted',
        admittedAt: '2026-12-27',
        room: 'ICU-05',
        history: ['No known chronic illness', 'Penicillin allergy'],
        diagnosis: 'Left femur fracture + mild rib contusion; hemodynamically monitored.',
        treatmentNotes: 'Orthopedic fixation scheduled. AB- blood units on standby due to low inventory.',
        vitals: { bp: '102/68', hr: '112 bpm', spo2: '95%', temp: '99.1 °F' },
      },
      {
        id: 'PT-1046',
        name: 'Kavita Joshi',
        age: 55,
        gender: 'Female',
        bloodGroup: 'O-',
        phone: '+91 98230 99014',
        email: 'kavita.j@demo.pulsegrid',
        department: 'Orthopedics',
        doctorId: 'DR-203',
        condition: 'Knee Osteoarthritis',
        priority: 'Medium',
        status: 'Admitted',
        admittedAt: '2026-12-24',
        room: 'WARD-4B',
        history: ['Hypothyroidism', 'Right meniscus tear (2022)'],
        diagnosis: 'Stage III bilateral osteoarthritis; total knee replacement planned.',
        treatmentNotes: 'Pre-op physiotherapy active. Anesthetic clearance granted.',
        vitals: { bp: '126/80', hr: '78 bpm', spo2: '98%', temp: '98.3 °F' },
      },
      {
        id: 'PT-1047',
        name: 'Kabir Verma',
        age: 9,
        gender: 'Male',
        bloodGroup: 'A-',
        phone: '+91 98765 11022',
        email: 'kabir.v@demo.pulsegrid',
        department: 'Pediatrics',
        doctorId: 'DR-205',
        condition: 'Acute Asthma Exacerbation',
        priority: 'High',
        status: 'Admitted',
        admittedAt: '2026-12-26',
        room: 'PED-03',
        history: ['Childhood allergic rhinitis'],
        diagnosis: 'Moderate bronchial spasm responding well to nebulization.',
        treatmentNotes: 'Salbutamol nebulization q6h, SpO2 target >= 96%.',
        vitals: { bp: '98/64', hr: '96 bpm', spo2: '96%', temp: '98.8 °F' },
      },
      {
        id: 'PT-1048',
        name: 'Sandeep Rao',
        age: 41,
        gender: 'Male',
        bloodGroup: 'B-',
        phone: '+91 98451 66780',
        email: 'sandeep.r@demo.pulsegrid',
        department: 'General Medicine',
        doctorId: 'DR-206',
        condition: 'Post-Viral Fatigue Check',
        priority: 'Normal',
        status: 'Discharged',
        admittedAt: '2026-12-12',
        room: '—',
        history: ['Dengue fever (recovered Dec 2026)'],
        diagnosis: 'Platelets normalized (210k); cleared for regular activity.',
        treatmentNotes: 'Hydration & multivitamins for 2 weeks.',
        vitals: { bp: '120/78', hr: '72 bpm', spo2: '99%', temp: '98.1 °F' },
      },
      {
        id: 'PT-1049',
        name: 'Neha Kulkarni',
        age: 67,
        gender: 'Female',
        bloodGroup: 'O+',
        phone: '+91 98221 55412',
        email: 'neha.k@demo.pulsegrid',
        department: 'Neurology',
        doctorId: 'DR-202',
        condition: 'Transient Ischemic Attack',
        priority: 'Critical',
        status: 'Admitted',
        admittedAt: '2026-12-27',
        room: 'ICU-01',
        history: ['Atrial fibrillation', 'Dyslipidemia'],
        diagnosis: 'Suspected TIA — CT angiography and neuro checks every 2 hrs.',
        treatmentNotes: 'BP control, anticoagulation review pending neurology board sign-off.',
        vitals: { bp: '154/88', hr: '92 bpm', spo2: '96%', temp: '98.5 °F' },
      },
    ],
    doctors: [
      { id: 'DR-201', name: 'Dr. Rajesh Nair', department: 'Cardiology', specialty: 'Interventional Cardiology', experience: '15 yrs', available: true, room: 'Suite 301', phone: 'Ext. 301', schedule: 'Mon–Sat • 09:00–17:00', nextSurgery: 'Angiography — PT-1043 (16:00)' },
      { id: 'DR-202', name: 'Dr. Priya Iyer', department: 'Neurology', specialty: 'Neuro-Critical Care', experience: '12 yrs', available: true, room: 'Suite 402', phone: 'Ext. 402', schedule: 'Mon–Fri • 10:00–18:00', nextSurgery: 'CT Review — PT-1049 (14:30)' },
      { id: 'DR-203', name: 'Dr. Aman Verma', department: 'Orthopedics', specialty: 'Joint Replacement', experience: '11 yrs', available: true, room: 'Suite 210', phone: 'Ext. 210', schedule: 'Tue–Sun • 08:30–16:30', nextSurgery: 'Femur Fixation — PT-1045 (17:30)' },
      { id: 'DR-204', name: 'Dr. Sneha Patel', department: 'Emergency Medicine', specialty: 'Trauma & Acute Care', experience: '9 yrs', available: true, room: 'ER-Bay 1', phone: 'Ext. 101', schedule: '24/7 Rotating Shift', nextSurgery: 'Trauma Standby' },
      { id: 'DR-205', name: 'Dr. Rohan Gupta', department: 'Pediatrics', specialty: 'Pediatric Pulmonology', experience: '10 yrs', available: false, room: 'Suite 108', phone: 'Ext. 108', schedule: 'Mon–Fri • 09:00–15:00', nextSurgery: 'None scheduled' },
      { id: 'DR-206', name: 'Dr. Kavya Menon', department: 'General Medicine', specialty: 'Internal Medicine', experience: '8 yrs', available: true, room: 'Suite 104', phone: 'Ext. 104', schedule: 'Mon–Sat • 09:30–17:30', nextSurgery: 'None scheduled' },
    ],
    appointments: [
      { id: 'AP-901', patientId: 'PT-1042', patientName: 'Ananya Sharma', doctorId: 'DR-201', doctorName: 'Dr. Rajesh Nair', department: 'Cardiology', date: '2026-12-28', time: '10:30 AM', reason: 'ECG & Rhythm Follow-up', status: 'Approved', waitMin: 12 },
      { id: 'AP-902', patientId: 'PT-1042', patientName: 'Ananya Sharma', doctorId: 'DR-206', doctorName: 'Dr. Kavya Menon', department: 'General Medicine', date: '2027-01-04', time: '04:00 PM', reason: 'Annual Wellness Review', status: 'Pending', waitMin: 18 },
      { id: 'AP-903', patientId: 'PT-1042', patientName: 'Ananya Sharma', doctorId: 'DR-201', doctorName: 'Dr. Rajesh Nair', department: 'Cardiology', date: '2026-12-10', time: '11:00 AM', reason: 'Initial Palpitations Consult', status: 'Completed', waitMin: 0 },
      { id: 'AP-904', patientId: 'PT-1044', patientName: 'Riya Chatterjee', doctorId: 'DR-202', doctorName: 'Dr. Priya Iyer', department: 'Neurology', date: '2026-12-27', time: '11:15 AM', reason: 'Migraine Prophylaxis Review', status: 'Approved', waitMin: 10 },
      { id: 'AP-905', patientId: 'PT-1043', patientName: 'Vikram Deshmukh', doctorId: 'DR-201', doctorName: 'Dr. Rajesh Nair', department: 'Cardiology', date: '2026-12-27', time: '02:00 PM', reason: 'Pre-Angiography Evaluation', status: 'Approved', waitMin: 5 },
      { id: 'AP-906', patientId: 'PT-1046', patientName: 'Kavita Joshi', doctorId: 'DR-203', doctorName: 'Dr. Aman Verma', department: 'Orthopedics', date: '2026-12-28', time: '09:30 AM', reason: 'Pre-Op Knee Assessment', status: 'Pending', waitMin: 22 },
      { id: 'AP-907', patientId: 'PT-1047', patientName: 'Kabir Verma', doctorId: 'DR-205', doctorName: 'Dr. Rohan Gupta', department: 'Pediatrics', date: '2026-12-27', time: '03:30 PM', reason: 'Respiratory Follow-up', status: 'Approved', waitMin: 14 },
    ],
    records: [
      { id: 'MR-501', patientId: 'PT-1042', date: '2026-12-10', type: 'Consultation', title: 'Cardiology Initial Evaluation', doctor: 'Dr. Rajesh Nair', summary: 'Normal sinus rhythm with occasional benign PACs. Recommended lifestyle adjustments.', status: 'Finalized' },
      { id: 'MR-502', patientId: 'PT-1042', date: '2026-12-10', type: 'Prescription', title: 'Metoprolol Succinate 25mg', doctor: 'Dr. Rajesh Nair', summary: '1 tablet once daily after breakfast for 30 days. Avoid abrupt cessation.', status: 'Active' },
      { id: 'MR-503', patientId: 'PT-1042', date: '2026-12-08', type: 'Lab Report', title: 'Complete Blood Count & Lipid Panel', doctor: 'PULSEGRID Lab', summary: 'Hb 13.1 g/dL • LDL 96 mg/dL • HDL 58 mg/dL • Thyroid TSH 2.1 mIU/L (all within normal range).', status: 'Verified' },
      { id: 'MR-504', patientId: 'PT-1042', date: '2026-11-22', type: 'Test Report', title: '12-Lead Resting ECG', doctor: 'Dr. Rajesh Nair', summary: 'HR 74 bpm, regular rhythm, no ST-T wave changes.', status: 'Verified' },
      { id: 'MR-505', patientId: 'PT-1042', date: '2026-09-14', type: 'Prescription', title: 'Vitamin D3 60,000 IU', doctor: 'Dr. Kavya Menon', summary: 'Once weekly for 8 weeks (completed course).', status: 'Completed' },
    ],
    invoices: [
      { id: 'INV-2026-412', patientId: 'PT-1042', date: '2026-12-10', service: 'Cardiology Consultation & ECG', amount: 1850, status: 'Paid', method: 'Demo UPI' },
      { id: 'INV-2026-419', patientId: 'PT-1042', date: '2026-12-08', service: 'CBC & Lipid Panel Diagnostics', amount: 1200, status: 'Paid', method: 'Demo Card' },
      { id: 'INV-2026-431', patientId: 'PT-1042', date: '2026-12-28', service: 'Scheduled Follow-Up Consultation', amount: 950, status: 'Pending', method: '—' },
    ],
    beds: [
      { ward: 'ICU Critical Care', total: 20, occupied: 17 },
      { ward: 'Emergency Bay', total: 18, occupied: 14 },
      { ward: 'General Ward', total: 80, occupied: 58 },
      { ward: 'Surgical Suite Recovery', total: 24, occupied: 16 },
      { ward: 'Pediatric Wing', total: 28, occupied: 19 },
    ],
    bloodInventory: [
      { group: 'O+', units: 34, minThreshold: 12 },
      { group: 'A+', units: 26, minThreshold: 10 },
      { group: 'B+', units: 29, minThreshold: 10 },
      { group: 'AB+', units: 14, minThreshold: 8 },
      { group: 'O-', units: 6, minThreshold: 10 },
      { group: 'A-', units: 9, minThreshold: 8 },
      { group: 'B-', units: 5, minThreshold: 8 },
      { group: 'AB-', units: 3, minThreshold: 6 },
    ],
    equipment: [
      { id: 'EQ-01', name: 'ICU Ventilators', total: 24, inUse: 18, maintenance: 1, minFree: 5 },
      { id: 'EQ-02', name: 'Cardiac Monitors', total: 42, inUse: 31, maintenance: 2, minFree: 8 },
      { id: 'EQ-03', name: 'Infusion Pumps', total: 60, inUse: 46, maintenance: 1, minFree: 10 },
      { id: 'EQ-04', name: 'Portable Defibrillators', total: 16, inUse: 13, maintenance: 0, minFree: 4 },
      { id: 'EQ-05', name: 'MRI Scanners (3T)', total: 4, inUse: 3, maintenance: 0, minFree: 1 },
      { id: 'EQ-06', name: 'Dialysis Units', total: 12, inUse: 9, maintenance: 1, minFree: 3 },
    ],
    ambulances: [
      { id: 'AMB-01', unit: 'ICU Mobile Alpha', driver: 'S. Nair', location: 'EAST', status: 'En Route', case: 'Cardiac Emergency', etaMin: 7, algorithm: 'astar' },
      { id: 'AMB-02', unit: 'Rapid Response 02', driver: 'K. Pawar', location: 'CENT', status: 'Available', case: 'Standby', etaMin: 6, algorithm: 'dijkstra' },
      { id: 'AMB-03', unit: 'Trauma Unit 03', driver: 'M. Khan', location: 'AIRP', status: 'En Route', case: 'Highway Trauma', etaMin: 11, algorithm: 'astar' },
      { id: 'AMB-04', unit: 'Pediatric Care 04', driver: 'R. Das', location: 'UNIV', status: 'Maintenance', case: 'Scheduled Check', etaMin: 0, algorithm: 'dijkstra' },
    ],
    doctorTimeline: [
      { id: 'TL-1', type: 'critical', title: 'Critical patient admitted — Arjun Menon (PT-1045)', time: '12 mins ago', detail: 'Polytrauma transferred to ICU-05; AB- blood reserved.' },
      { id: 'TL-2', type: 'teal', title: 'Surgery scheduled — Vikram Deshmukh (PT-1043)', time: '48 mins ago', detail: 'Coronary angiography booked for Suite 2 at 16:00.' },
      { id: 'TL-3', type: 'green', title: 'Prescription updated — Ananya Sharma (PT-1042)', time: '2 hrs ago', detail: 'Continued Metoprolol 25mg OD for 30 days.' },
      { id: 'TL-4', type: 'green', title: 'Consultation completed — Riya Chatterjee (PT-1044)', time: '4 hrs ago', detail: 'MRI reviewed normal; prophylaxis plan documented.' },
    ],
    systemActivity: [
      { id: 'SA-1', type: 'critical', title: 'Low blood stock alert: O-, B-, and AB- below threshold', time: '8 mins ago', detail: 'Automated inventory monitor triggered blood bank request.' },
      { id: 'SA-2', type: 'teal', title: 'AMB-01 dispatched via simulated A* corridor', time: '15 mins ago', detail: 'East Gate → Industrial Zone → PULSEGRID Hub.' },
      { id: 'SA-3', type: 'green', title: 'New admission registered — Neha Kulkarni (PT-1049)', time: '34 mins ago', detail: 'Assigned to Neurology • ICU-01 under Dr. Priya Iyer.' },
      { id: 'SA-4', type: 'amber', title: 'Equipment check scheduled — ICU Ventilator #14', time: '1 hr ago', detail: 'Moved to routine calibration; 5 units remain available.' },
      { id: 'SA-5', type: 'green', title: 'Appointment approved — Ananya Sharma (AP-901)', time: '2 hrs ago', detail: 'Cardiology OPD-3 with Dr. Rajesh Nair.' },
    ],
    notifications: [
      { id: 'NF-1', role: 'patient', type: 'info', text: 'Reminder: Cardiology follow-up with Dr. Rajesh Nair on 28 Dec at 10:30 AM.', time: '10 mins ago', read: false },
      { id: 'NF-2', role: 'patient', type: 'info', text: 'Prescription updated: Metoprolol Succinate 25mg is active for refill.', time: '2 hrs ago', read: false },
      { id: 'NF-3', role: 'patient', type: 'info', text: 'Hospital announcement: Smart Camera Entry Lane B is open for fast check-in.', time: '1 day ago', read: true },
      { id: 'NF-4', role: 'doctor', type: 'alert', text: 'Critical alert: Vikram Deshmukh (ICU-02) troponin recheck due now.', time: '5 mins ago', read: false },
      { id: 'NF-5', role: 'doctor', type: 'alert', text: 'Critical alert: Neha Kulkarni (ICU-01) admitted with suspected TIA.', time: '32 mins ago', read: false },
      { id: 'NF-6', role: 'doctor', type: 'info', text: 'Schedule update: Angiography Suite 2 cleared for 16:00 slot.', time: '1 hr ago', read: true },
      { id: 'NF-7', role: 'admin', type: 'alert', text: 'Low-stock warning: AB- (3 units), B- (5 units), O- (6 units).', time: '8 mins ago', read: false },
      { id: 'NF-8', role: 'admin', type: 'alert', text: 'Portable Defibrillators free stock dropped to 3 units.', time: '22 mins ago', read: false },
      { id: 'NF-9', role: 'admin', type: 'info', text: '2 pending appointment requests awaiting doctor/admin approval.', time: '45 mins ago', read: true },
    ],
  };
}

let stateCache = null;
let lastSyncedSnapshot = null;
let syncTimer = null;
let syncInFlight = false;
let syncPending = false;
let syncListeners = [];

export function onSyncStatus(fn) {
  syncListeners.push(fn);
}

function emitSync(status, message = '') {
  syncListeners.forEach((fn) => fn(status, message));
}

function formatRelTime(iso) {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mins ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hrs ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// Row mappers: Postgres snake_case <-> UI camelCase
const MAP = {
  doctors: {
    toUI: (r) => ({ id: r.id, name: r.name, department: r.department, specialty: r.specialty, experience: r.experience, available: r.available, room: r.room, phone: r.phone, schedule: r.schedule, nextSurgery: r.next_surgery }),
    toDB: (u) => ({ id: u.id, name: u.name, department: u.department, specialty: u.specialty, experience: u.experience, available: Boolean(u.available), room: u.room, phone: u.phone, schedule: u.schedule, next_surgery: u.nextSurgery || 'None scheduled' }),
    pk: 'id',
  },
  patients: {
    toUI: (r) => ({ id: r.id, name: r.name, age: r.age, gender: r.gender, bloodGroup: r.blood_group, phone: r.phone, email: r.email, department: r.department, doctorId: r.doctor_id, condition: r.condition, priority: r.priority, status: r.status, admittedAt: r.admitted_at, room: r.room, history: Array.isArray(r.history) ? r.history : [], diagnosis: r.diagnosis, treatmentNotes: r.treatment_notes, vitals: r.vitals || { bp: '120/80', hr: '76 bpm', spo2: '98%', temp: '98.4 °F' } }),
    toDB: (u) => ({ id: u.id, name: u.name, age: Number(u.age) || 30, gender: u.gender || 'Other', blood_group: u.bloodGroup || 'O+', phone: u.phone || '', email: u.email || '', department: u.department, doctor_id: u.doctorId || null, condition: u.condition, priority: u.priority || 'Normal', status: u.status || 'Outpatient', admitted_at: u.admittedAt || new Date().toISOString().slice(0, 10), room: u.room || 'OPD-1', history: Array.isArray(u.history) ? u.history : [], diagnosis: u.diagnosis || '', treatment_notes: u.treatmentNotes || '', vitals: u.vitals || { bp: '120/80', hr: '76 bpm', spo2: '98%', temp: '98.4 °F' } }),
    pk: 'id',
  },
  appointments: {
    toUI: (r) => ({ id: r.id, patientId: r.patient_id, patientName: r.patient_name, doctorId: r.doctor_id, doctorName: r.doctor_name, department: r.department, date: r.appt_date, time: r.appt_time, reason: r.reason, status: r.status, waitMin: r.wait_min }),
    toDB: (u) => ({ id: u.id, patient_id: u.patientId, patient_name: u.patientName, doctor_id: u.doctorId || null, doctor_name: u.doctorName, department: u.department, appt_date: u.date, appt_time: u.time, reason: u.reason, status: u.status, wait_min: Number(u.waitMin) || 0 }),
    pk: 'id',
  },
  records: {
    table: 'medical_records',
    toUI: (r) => ({ id: r.id, patientId: r.patient_id, date: r.record_date, type: r.record_type, title: r.title, doctor: r.doctor, summary: r.summary, status: r.status }),
    toDB: (u) => ({ id: u.id, patient_id: u.patientId, record_date: u.date, record_type: u.type, title: u.title, doctor: u.doctor, summary: u.summary, status: u.status }),
    pk: 'id',
  },
  invoices: {
    toUI: (r) => ({ id: r.id, patientId: r.patient_id, date: r.invoice_date, service: r.service, amount: Number(r.amount), status: r.status, method: r.method }),
    toDB: (u) => ({ id: u.id, patient_id: u.patientId, invoice_date: u.date, service: u.service, amount: Number(u.amount), status: u.status, method: u.method }),
    pk: 'id',
  },
  beds: {
    toUI: (r) => ({ id: r.id, ward: r.ward, total: r.total, occupied: r.occupied }),
    toDB: (u, idx) => ({ id: u.id || `BD-${idx + 1}`, ward: u.ward, total: Number(u.total), occupied: Number(u.occupied) }),
    pk: 'id',
  },
  bloodInventory: {
    table: 'blood_inventory',
    toUI: (r) => ({ group: r.blood_group, units: r.units, minThreshold: r.min_threshold }),
    toDB: (u) => ({ blood_group: u.group, units: Number(u.units), min_threshold: Number(u.minThreshold) }),
    pk: 'blood_group',
  },
  equipment: {
    toUI: (r) => ({ id: r.id, name: r.name, total: r.total, inUse: r.in_use, maintenance: r.maintenance, minFree: r.min_free }),
    toDB: (u) => ({ id: u.id, name: u.name, total: Number(u.total), in_use: Number(u.inUse), maintenance: Number(u.maintenance), min_free: Number(u.minFree) }),
    pk: 'id',
  },
  ambulances: {
    toUI: (r) => ({ id: r.id, unit: r.unit, driver: r.driver, location: r.location, status: r.status, case: r.case_label, etaMin: r.eta_min, algorithm: r.algorithm }),
    toDB: (u) => ({ id: u.id, unit: u.unit, driver: u.driver, location: u.location, status: u.status, case_label: u.case, eta_min: Number(u.etaMin) || 0, algorithm: u.algorithm || 'astar' }),
    pk: 'id',
  },
  notifications: {
    toUI: (r) => ({ id: r.id, role: r.role, type: r.notif_type, text: r.message, time: formatRelTime(r.created_at), read: r.is_read }),
    toDB: (u) => ({ id: u.id, role: u.role, notif_type: u.type || 'info', message: u.text, is_read: Boolean(u.read) }),
    pk: 'id',
  },
};

function takeSnapshot(state) {
  const snap = {};
  for (const [key, cfg] of Object.entries(MAP)) {
    const map = {};
    (state[key] || []).forEach((item, idx) => {
      const dbRow = cfg.toDB(item, idx);
      map[String(dbRow[cfg.pk])] = JSON.stringify(dbRow);
    });
    snap[key] = map;
  }
  const actMap = {};
  (state.doctorTimeline || []).forEach((item) => {
    actMap[item.id] = JSON.stringify({ id: item.id, scope: 'doctor', log_type: item.type || 'green', title: item.title, detail: item.detail || '' });
  });
  (state.systemActivity || []).forEach((item) => {
    actMap[item.id] = JSON.stringify({ id: item.id, scope: 'system', log_type: item.type || 'green', title: item.title, detail: item.detail || '' });
  });
  snap._activity = actMap;
  return snap;
}

const ROLE_WRITABLE_KEYS = {
  patient: ['appointments', 'invoices', 'notifications', '_activity'],
  doctor: ['doctors', 'patients', 'appointments', 'records', 'notifications', '_activity'],
  admin: ['doctors', 'patients', 'appointments', 'records', 'invoices', 'beds', 'bloodInventory', 'equipment', 'ambulances', 'notifications', '_activity'],
};

async function flushSupabaseDiff() {
  if (syncInFlight) {
    syncPending = true;
    return;
  }
  syncInFlight = true;
  let shouldRunAgain = false;

  try {
    const session = await ensureFreshSession();
    if (!session?.accessToken || !stateCache || !lastSyncedSnapshot) return;

    const current = takeSnapshot(stateCache);
    const allowed = new Set(ROLE_WRITABLE_KEYS[session.role] || []);
    const coreOps = [];
    const auditOps = [];

    // Phase 1: Core operational tables (INSERT new rows, PATCH changed rows, DELETE removed rows)
    // Phase 2: Non-blocking idempotent audit logs & cross-role notifications via SECURITY INVOKER RPCs
    for (const [key, cfg] of Object.entries(MAP)) {
      if (!allowed.has(key)) continue;
      const prevMap = lastSyncedSnapshot[key] || {};
      const currMap = current[key] || {};
      const table = cfg.table || key;
      const inserts = [];
      const patches = [];
      for (const [pkVal, json] of Object.entries(currMap)) {
        if (!(pkVal in prevMap)) {
          inserts.push(JSON.parse(json));
        } else if (prevMap[pkVal] !== json) {
          patches.push({ pkVal, row: JSON.parse(json) });
        }
      }
      const deletes = Object.keys(prevMap).filter((pkVal) => !(pkVal in currMap));

      if (key === 'notifications') {
        if (inserts.length) {
          auditOps.push({
            label: 'create_notification',
            commit: () => {
              lastSyncedSnapshot[key] = lastSyncedSnapshot[key] || {};
              inserts.forEach((row) => { lastSyncedSnapshot[key][String(row[cfg.pk])] = JSON.stringify(row); });
            },
            run: async () => {
              for (const row of inserts) {
                await sbRpc('create_notification', {
                  p_id: row.id,
                  p_role: row.role,
                  p_notif_type: row.notif_type || 'info',
                  p_message: row.message || '',
                  p_is_read: Boolean(row.is_read),
                }, session.accessToken);
              }
            },
          });
        }
      } else if (inserts.length) {
        coreOps.push({
          label: `insert ${table}`,
          rows: inserts,
          table,
          pk: cfg.pk,
          commit: () => {
            lastSyncedSnapshot[key] = lastSyncedSnapshot[key] || {};
            inserts.forEach((row) => { lastSyncedSnapshot[key][String(row[cfg.pk])] = JSON.stringify(row); });
          },
          run: () => sbInsert(table, inserts, session.accessToken),
        });
      }

      for (const { pkVal, row } of patches) {
        const patchBody = { ...row };
        delete patchBody[cfg.pk];
        coreOps.push({
          label: `update ${table}:${pkVal}`,
          commit: () => {
            lastSyncedSnapshot[key] = lastSyncedSnapshot[key] || {};
            lastSyncedSnapshot[key][pkVal] = JSON.stringify(row);
          },
          run: () => sbPatch(table, `${cfg.pk}=eq.${encodeURIComponent(pkVal)}`, patchBody, session.accessToken),
        });
      }

      if (deletes.length && (session.role === 'admin' && (key === 'patients' || key === 'appointments'))) {
        for (const pkVal of deletes) {
          coreOps.push({
            label: `delete ${table}:${pkVal}`,
            commit: () => {
              if (lastSyncedSnapshot[key]) delete lastSyncedSnapshot[key][pkVal];
            },
            run: () => sbDelete(table, `${cfg.pk}=eq.${encodeURIComponent(pkVal)}`, session.accessToken),
          });
        }
      }
    }

    // Activity logs run in isolated Phase 2 via idempotent log_activity RPC (zero unique_violation failures)
    if (allowed.has('_activity')) {
      const prevAct = lastSyncedSnapshot._activity || {};
      const currAct = current._activity || {};
      const newLogs = [];
      for (const [id, json] of Object.entries(currAct)) {
        if (!(id in prevAct)) newLogs.push(JSON.parse(json));
      }
      if (newLogs.length) {
        auditOps.push({
          label: 'log_activity',
          commit: () => {
            lastSyncedSnapshot._activity = lastSyncedSnapshot._activity || {};
            newLogs.forEach((row) => { lastSyncedSnapshot._activity[row.id] = JSON.stringify(row); });
          },
          run: async () => {
            for (const row of newLogs) {
              await sbRpc('log_activity', {
                p_id: row.id,
                p_scope: row.scope,
                p_log_type: row.log_type || 'green',
                p_title: row.title || '',
                p_detail: row.detail || '',
              }, session.accessToken);
            }
          },
        });
      }
    }

    if (!coreOps.length && !auditOps.length) return;

    emitSync('syncing');
    const coreFailures = [];
    for (const op of coreOps) {
      try {
        await op.run();
        op.commit?.();
      } catch (err) {
        const msg = String(err?.message || '');
        const isDup = msg.toLowerCase().includes('duplicate key') || msg.includes('23505');
        if (op.label.startsWith('insert ') && isDup && Array.isArray(op.rows)) {
          if (op.rows.length > 1) {
            for (const row of op.rows) {
              try {
                await sbInsert(op.table, [row], session.accessToken);
              } catch (rowErr) {
                const rMsg = String(rowErr?.message || '');
                if (!(rMsg.toLowerCase().includes('duplicate key') || rMsg.includes('23505'))) {
                  coreFailures.push(`${op.label}: ${rMsg || 'error'}`);
                }
              }
            }
          }
          op.commit?.();
          continue;
        }
        console.warn(`Supabase core sync failed [${op.label}]:`, err);
        coreFailures.push(`${op.label}: ${msg || 'error'}`);
      }
    }

    // Isolated Phase 2: audit logs / notifications NEVER fail already-succeeded core domain updates
    for (const op of auditOps) {
      try {
        await op.run();
        op.commit?.();
      } catch (err) {
        console.warn(`Non-blocking audit sync warning [${op.label}]:`, err);
      }
    }

    if (coreFailures.length) {
      emitSync('error', coreFailures[0]);
    } else if (!syncPending) {
      emitSync('live', 'Synced to Supabase');
    }
  } finally {
    syncInFlight = false;
    if (syncPending) {
      syncPending = false;
      shouldRunAgain = true;
    }
  }

  if (shouldRunAgain) {
    await flushSupabaseDiff();
  }
}

export async function hydrateFromSupabase(session) {
  if (!session?.accessToken) return false;
  emitSync('syncing');
  try {
    const token = session.accessToken;
    const role = session.role;
    const tasks = {
      doctors: sbSelect('doctors', 'select=*&order=id.asc', token),
      patients: sbSelect('patients', 'select=*&order=id.asc', token),
      appointments: sbSelect('appointments', 'select=*&order=appt_date.desc', token),
      records: sbSelect('medical_records', 'select=*&order=record_date.desc', token),
      invoices: sbSelect('invoices', 'select=*&order=invoice_date.desc', token),
      notifications: sbSelect('notifications', 'select=*&order=created_at.desc', token),
    };
    if (role === 'doctor' || role === 'admin') {
      tasks.beds = sbSelect('beds', 'select=*&order=id.asc', token);
      tasks.bloodInventory = sbSelect('blood_inventory', 'select=*&order=blood_group.asc', token);
      tasks.equipment = sbSelect('equipment', 'select=*&order=id.asc', token);
      tasks.ambulances = sbSelect('ambulances', 'select=*&order=id.asc', token);
      tasks.activity = sbSelect('activity_logs', 'select=*&order=created_at.desc&limit=30', token);
    }

    const keys = Object.keys(tasks);
    const values = await Promise.all(Object.values(tasks));
    const res = {};
    keys.forEach((k, i) => { res[k] = values[i]; });

    const next = createSeedState();
    Object.keys(MAP).forEach((k) => {
      if (Array.isArray(res[k])) {
        next[k] = res[k].map(MAP[k].toUI);
      } else {
        next[k] = [];
      }
    });
    if (Array.isArray(res.activity)) {
      next.doctorTimeline = res.activity.filter((a) => a.scope === 'doctor').map((a) => ({ id: a.id, type: a.log_type, title: a.title, detail: a.detail, time: formatRelTime(a.created_at) }));
      next.systemActivity = res.activity.filter((a) => a.scope === 'system').map((a) => ({ id: a.id, type: a.log_type, title: a.title, detail: a.detail, time: formatRelTime(a.created_at) }));
    }

    stateCache = next;
    lastSyncedSnapshot = takeSnapshot(stateCache);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(stateCache)); } catch { /* ignore */ }
    emitSync('live');
    return true;
  } catch (err) {
    console.warn('Supabase hydrate failed:', err);
    emitSync('error', err.message || 'Could not load Supabase data');
    return false;
  }
}

export function getState() {
  if (stateCache) return stateCache;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      stateCache = JSON.parse(raw);
      return stateCache;
    }
  } catch {
    // Fallback to seed state if storage unavailable
  }
  stateCache = createSeedState();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(stateCache)); } catch { /* ignore */ }
  return stateCache;
}

export function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(stateCache));
  } catch {
    // Ignore storage quota errors
  }
  const session = getSession();
  if (session?.accessToken && lastSyncedSnapshot) {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => { flushSupabaseDiff(); }, 250);
  }
}

export function resetDemoData() {
  stateCache = createSeedState();
  saveState();
  return stateCache;
}

export function uniqueId(prefix) {
  const rand = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  return `${prefix}-${rand}`;
}

export function addNotification(role, text, type = 'info') {
  const s = getState();
  s.notifications.unshift({
    id: uniqueId('NF'),
    role,
    type,
    text,
    time: 'Just now',
    read: false,
  });
  saveState();
}

export function addSystemActivity(title, detail, type = 'green') {
  const s = getState();
  s.systemActivity.unshift({
    id: uniqueId('SA'),
    type,
    title,
    detail,
    time: 'Just now',
  });
  if (s.systemActivity.length > 25) s.systemActivity.length = 25;
  saveState();
}

export function addDoctorActivity(title, detail, type = 'green') {
  const s = getState();
  s.doctorTimeline.unshift({
    id: uniqueId('TL'),
    type,
    title,
    detail,
    time: 'Just now',
  });
  if (s.doctorTimeline.length > 25) s.doctorTimeline.length = 25;
  saveState();
}

// =========================================================
// REAL SUPABASE AUTHENTICATION SERVICE
// =========================================================
export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storeSession(session, remember = true) {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage error
  }
}

export async function authenticate(expectedRole, identifier, password, remember = true) {
  const rawId = String(identifier || '').trim().toLowerCase();
  const pw = String(password || '');

  // Support short aliases ('patient', 'doctor', 'admin') mapped to real Supabase Auth emails
  const email = DEMO_ACCOUNTS[rawId]?.email || rawId;
  if (!email.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address (or "doctor", "admin", "patient").' };
  }

  const authRes = await sbSignInWithPassword(email, pw);
  if (!authRes.ok) {
    const code = String(authRes.code || '').toLowerCase();
    const rawMsg = String(authRes.error || '');
    if (code === 'email_not_confirmed' || rawMsg.toLowerCase().includes('email not confirmed')) {
      return {
        ok: false,
        code: 'email_not_confirmed',
        email,
        error: `Your email (${email}) is not confirmed yet. Open the verification link sent to your inbox (check Spam/Promotions), then sign in.`,
      };
    }
    if (code === 'invalid_credentials' || rawMsg.toLowerCase().includes('invalid login')) {
      return {
        ok: false,
        code: 'invalid_credentials',
        email,
        error: 'Invalid email or password. Double-check your email spelling and password, or use Forgot password.',
      };
    }
    return { ok: false, code, email, error: rawMsg };
  }

  const accessToken = authRes.data.access_token;
  const refreshToken = authRes.data.refresh_token;
  const uid = authRes.data.user?.id;

  // Read authoritative role from public.profiles (never trusts user_metadata!)
  let profile = null;
  try {
    const rows = await sbSelect('profiles', `select=id,role,full_name,email,profile_code,title&id=eq.${encodeURIComponent(uid)}`, accessToken);
    profile = rows[0] || null;
  } catch (err) {
    await sbSignOut(accessToken);
    return { ok: false, error: `Could not verify profile role: ${err.message}` };
  }

  if (!profile) {
    await sbSignOut(accessToken);
    return { ok: false, error: 'No PULSEGRID profile record found for this account.' };
  }

  if (expectedRole && profile.role !== expectedRole) {
    await sbSignOut(accessToken);
    return {
      ok: false,
      error: `This account is registered as ${profile.role.toUpperCase()}. Please switch to the ${profile.role.toUpperCase()} tab to sign in.`,
    };
  }

  const authUser = authRes.data.user || {};
  const meta = authUser.user_metadata || {};
  const appMeta = authUser.app_metadata || {};
  const session = {
    role: profile.role,
    userId: profile.id,
    profileId: profile.profile_code,
    name: profile.full_name,
    email: profile.email,
    title: profile.title,
    avatarUrl: safeAvatarUrl(meta.avatar_url || meta.picture),
    provider: String(appMeta.provider || 'email'),
    emailVerified: Boolean(authUser.email_confirmed_at || meta.email_verified),
    accessToken,
    refreshToken,
    expiresAt: Date.now() + ((authRes.data.expires_in || 3600) - 60) * 1000,
    loginAt: new Date().toISOString(),
    live: true,
  };
  storeSession(session, remember);
  await hydrateFromSupabase(session);
  return { ok: true, session };
}

export async function ensureFreshSession() {
  const session = getSession();
  if (!session) return null;
  if (!session.refreshToken || Date.now() < (session.expiresAt || 0)) {
    return session;
  }
  const ref = await sbRefreshSession(session.refreshToken);
  if (!ref.ok) {
    clearSession();
    return null;
  }
  const updated = {
    ...session,
    accessToken: ref.data.access_token,
    refreshToken: ref.data.refresh_token || session.refreshToken,
    expiresAt: Date.now() + ((ref.data.expires_in || 3600) - 60) * 1000,
  };
  storeSession(updated, Boolean(localStorage.getItem(SESSION_KEY)));
  return updated;
}

export async function registerAccount(role, fullName, email, password) {
  const targetRole = ['patient', 'doctor', 'admin'].includes(role) ? role : 'patient';
  const cleanName = String(fullName || '').trim() || String(email || '').split('@')[0] || 'User';
  const cleanEmail = String(email || '').trim().toLowerCase();
  const redirectTo = `${window.location.origin}/`;

  const res = await sbSignUp(cleanEmail, password, cleanName, redirectTo);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  // Supabase returns identities: [] when an email is already registered (enumeration protection)
  if (Array.isArray(res.data?.user?.identities) && res.data.user.identities.length === 0) {
    return {
      ok: false,
      error: 'An account with this email already exists. Please switch to Sign In instead.',
    };
  }

  // If Supabase returned an access_token immediately (mailer_autoconfirm is ON)
  if (res.data?.access_token && res.data?.user?.id) {
    try {
      await sbRpc('assign_initial_role', { p_role: targetRole }, res.data.access_token);
    } catch (err) {
      return { ok: false, error: `Account created, but role setup failed: ${err.message}` };
    }
    return completeSessionFromTokens(
      res.data.access_token,
      res.data.refresh_token,
      res.data.expires_in,
      true
    );
  }

  return {
    ok: true,
    verificationRequired: true,
    email: cleanEmail,
    user: res.data?.user || null,
  };
}

export async function registerPatient(fullName, email, password) {
  return registerAccount('patient', fullName, email, password);
}

export async function resendPatientVerification(email) {
  const redirectTo = `${window.location.origin}/`;
  return sbResendVerification(String(email || '').trim().toLowerCase(), redirectTo);
}

export async function sendPasswordReset(email) {
  const redirectTo = `${window.location.origin}/`;
  return sbRecoverPassword(String(email || '').trim().toLowerCase(), redirectTo);
}

export async function updatePasswordWithToken(accessToken, newPassword) {
  return sbUpdatePassword(accessToken, newPassword);
}

export async function completeSessionFromTokens(accessToken, refreshToken = null, expiresIn = 3600, remember = true) {
  const uRes = await sbGetUser(accessToken);
  if (!uRes.ok || !uRes.data?.id) {
    return { ok: false, error: uRes.error || 'Could not verify authenticated user.' };
  }
  const user = uRes.data;
  const uid = user.id;
  const meta = user.user_metadata || {};
  const appMeta = user.app_metadata || {};
  const provider = String(appMeta.provider || (Array.isArray(appMeta.providers) ? appMeta.providers[0] : 'email') || 'email');
  const avatarUrl = safeAvatarUrl(meta.avatar_url || meta.picture);
  const emailVerified = Boolean(user.email_confirmed_at || meta.email_verified);

  let profile = null;
  try {
    const rows = await sbSelect('profiles', `select=id,role,full_name,email,profile_code,title&id=eq.${encodeURIComponent(uid)}`, accessToken);
    profile = rows[0] || null;
  } catch (err) {
    return { ok: false, error: `Could not read profile: ${err.message}` };
  }
  if (!profile) {
    return { ok: false, error: 'Profile setup is still pending — please try signing in again.' };
  }

  const session = {
    role: profile.role,
    userId: profile.id,
    profileId: profile.profile_code,
    name: profile.full_name || meta.full_name || meta.name || String(user.email || '').split('@')[0] || 'User',
    email: profile.email || user.email || '',
    title: profile.title,
    avatarUrl,
    provider,
    emailVerified,
    accessToken,
    refreshToken,
    expiresAt: Date.now() + ((expiresIn || 3600) - 60) * 1000,
    loginAt: new Date().toISOString(),
    live: true,
  };
  storeSession(session, remember);
  await hydrateFromSupabase(session);
  return { ok: true, session };
}

export function clearSession() {
  const session = getSession();
  if (session?.accessToken) {
    sbSignOut(session.accessToken);
  }
  clearOAuthPkce();
  lastSyncedSnapshot = null;
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage error
  }
}

// =========================================================
// INLINE SVG CHART HELPERS (no external chart library needed)
// =========================================================
export function renderBarChartSvg(items, { height = 195, unit = '' } = {}) {
  const W = 520;
  const H = height;
  const padL = 36;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxVal = Math.max(1, ...items.map((d) => Math.max(d.value, d.total || 0)));
  const slot = innerW / Math.max(1, items.length);
  const barW = Math.min(44, slot * 0.56);

  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = padT + innerH - t * innerH;
    const val = Math.round(maxVal * t);
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e6eed9" stroke-width="1" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#6d7f71">${val}</text>
    `;
  }).join('');

  const bars = items.map((d, i) => {
    const x = padL + i * slot + (slot - barW) / 2;
    const hVal = (d.value / maxVal) * innerH;
    const y = padT + innerH - hVal;
    const bgBar = d.total
      ? `<rect x="${x}" y="${padT + innerH - (d.total / maxVal) * innerH}" width="${barW}" height="${(d.total / maxVal) * innerH}" rx="7" fill="#e9f2da" />`
      : '';
    return `
      <g>
        ${bgBar}
        <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(4, hVal)}" rx="7" fill="${d.color || '#5B8F43'}" />
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#132219">${d.value}${unit}</text>
        <text x="${x + barW / 2}" y="${H - 12}" text-anchor="middle" font-size="10" font-weight="600" fill="#4b5d50">${d.label}</text>
      </g>
    `;
  }).join('');

  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img">${grid}${bars}</svg>`;
}

export function renderDonutChartSvg(segments, centerLabel = '', centerSub = '') {
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  const r = 60;
  const cx = 84;
  const cy = 84;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const arcs = segments.map((seg) => {
    const len = (seg.value / total) * circ;
    const html = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="20" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" />`;
    offset += len;
    return html;
  }).join('');

  const legend = segments.map((seg) => `
    <div class="legend-row">
      <span class="legend-swatch" style="background:${seg.color}"></span>
      <span style="color:var(--ink-muted);font-weight:600">${seg.label}</span>
      <strong style="margin-left:auto;padding-left:10px">${seg.value}</strong>
    </div>
  `).join('');

  return `
    <div class="donut-wrap">
      <svg width="168" height="168" viewBox="0 0 168 168" role="img">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e9f2da" stroke-width="20" />
        ${arcs}
        <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="22" font-weight="800" fill="#132219">${centerLabel}</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#6d7f71">${centerSub}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>
  `;
}

export function renderTrendChartSvg(points, color = '#5B8F43') {
  const W = 500;
  const H = 165;
  const padL = 32;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const iw = W - padL - padR;
  const ih = H - padT - padB;
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const coords = points.map((p, i) => ({
    x: padL + (i / Math.max(1, points.length - 1)) * iw,
    y: padT + ih - (p.value / maxVal) * ih,
    ...p,
  }));
  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x} ${padT + ih} L ${coords[0].x} ${padT + ih} Z`;

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img">
      <line x1="${padL}" y1="${padT + ih}" x2="${W - padR}" y2="${padT + ih}" stroke="#dbe6cb" stroke-width="1.2" />
      <path d="${areaD}" fill="${color}" opacity="0.14" />
      <path d="${lineD}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      ${coords.map((c) => `
        <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="#fff" stroke="${color}" stroke-width="2.5" />
        <text x="${c.x}" y="${c.y - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#132219">${c.value}</text>
        <text x="${c.x}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="600" fill="#4b5d50">${c.label}</text>
      `).join('')}
    </svg>
  `;
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initials(name) {
  return String(name || 'PG')
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();
}
