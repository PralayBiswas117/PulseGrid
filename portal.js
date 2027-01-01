import {
  DEMO_ACCOUNTS,
  getState,
  saveState,
  getSession,
  authenticate,
  registerAccount,
  resendPatientVerification,
  sendPasswordReset,
  updatePasswordWithToken,
  completeSessionFromTokens,
  ensureFreshSession,
  hydrateFromSupabase,
  onSyncStatus,
  getGoogleOAuthUrl,
  buildGoogleOAuthUrl,
  completeOAuthFromCode,
  clearSession,
  esc,
  initials,
} from './data.js?v=42';
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
} from './supabase-client.js?v=42';
import {
  checkEmailSyntaxAndPolicy,
  verifyEmailDomainRealtime,
  evaluatePasswordStrength,
} from './email-verify.js?v=42';
import { runPathfinding, renderRouteMapSvg } from './pathfinding.js?v=42';
import { icon, brandLogo } from './ui-icons.js?v=42';
import { PATIENT_TABS, renderPatientView, bindPatientHandlers, downloadInvoiceReceipt } from './patient-view.js?v=42';
import { renderHostedPaymentPage } from './payment-gateway.js?v=42';
import { addNotification, addSystemActivity } from './data.js?v=42';
import { initChartTooltips } from './charts.js?v=42';
import { DOCTOR_TABS, renderDoctorView, bindDoctorHandlers } from './doctor-view.js?v=42';
import { ADMIN_TABS, renderAdminView, bindAdminHandlers } from './admin-view.js?v=42';

// =========================================================
// UI STATE
// =========================================================
const ui = {
  selectedRole: null,
  patientAuthMode: 'signin', // 'signin' | 'signup' | 'verify'
  pendingVerifyEmail: '',
  lastEmailInput: '',
  loginErrorCode: '',
  resendCooldown: 0,
  emailCheck: { status: 'empty', message: '' },
  showPassword: false,
  loginError: '',
  loginLoading: false,
  tab: 'overview',
  search: '',
  filter: 'All',
  bookDept: 'Cardiology',
  routeStart: 'EAST',
  routeAlgo: 'astar',
  miniAlgo: 'astar',
  notifOpen: false,
  sidebarOpen: false,
};

let emailVerifyTimer = null;
let googleEnabledCache = null;
let resendInterval = null;

function startResendCooldown(seconds = 60) {
  window.clearInterval(resendInterval);
  ui.resendCooldown = seconds;
  const updateBtns = () => {
    document.querySelectorAll('[data-resend-btn]').forEach((b) => {
      if (ui.resendCooldown > 0) {
        b.disabled = true;
        b.textContent = `Resend in ${ui.resendCooldown}s`;
      } else {
        b.disabled = false;
        b.innerHTML = `${icon('refresh')} Resend verification email`;
      }
    });
  };
  updateBtns();
  resendInterval = window.setInterval(() => {
    ui.resendCooldown = Math.max(0, ui.resendCooldown - 1);
    updateBtns();
    if (ui.resendCooldown === 0) window.clearInterval(resendInterval);
  }, 1000);
}

async function isGoogleProviderEnabled() {
  if (googleEnabledCache !== null) return googleEnabledCache;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    });
    if (!res.ok) return false;
    const data = await res.json();
    googleEnabledCache = Boolean(data?.external?.google);
    return googleEnabledCache;
  } catch {
    return false;
  }
}

const ROLE_CONFIG = {
  patient: {
    label: 'Patient',
    title: 'Patient Module',
    btnText: 'Patient Login',
    desc: 'Manage appointments, medical records, prescriptions, and payments.',
    iconName: 'user',
    tabs: PATIENT_TABS,
    render: renderPatientView,
    bind: bindPatientHandlers,
    chipClass: '',
    navClass: '',
    avatarClass: '',
  },
  doctor: {
    label: 'Doctor',
    title: 'Doctor Module',
    btnText: 'Doctor Login',
    desc: 'Manage patient records, consultations, schedules, and critical cases.',
    iconName: 'stethoscope',
    tabs: DOCTOR_TABS,
    render: renderDoctorView,
    bind: bindDoctorHandlers,
    chipClass: 'is-doctor',
    navClass: 'role-doctor',
    avatarClass: 'is-doctor',
  },
  admin: {
    label: 'Admin',
    title: 'Admin Module',
    btnText: 'Admin Login',
    desc: 'Manage hospital resources, staff, patients, and overall operations.',
    iconName: 'shield',
    tabs: ADMIN_TABS,
    render: renderAdminView,
    bind: bindAdminHandlers,
    chipClass: 'is-admin',
    navClass: 'role-admin',
    avatarClass: 'is-admin',
  },
};

// =========================================================
// TOAST & MODAL HELPERS
// =========================================================
function toast(message, kind = 'info') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast is-${kind}`;
  const ic = kind === 'success' ? 'check' : (kind === 'error' ? 'alert' : 'info');
  el.innerHTML = `${icon(ic)}<span>${esc(message)}</span>`;
  stack.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    window.setTimeout(() => el.remove(), 260);
  }, 3400);
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

function openModal(title, bodyHtml, onMount) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-card">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button type="button" class="icon-btn" data-close-modal aria-label="Close modal">${icon('x')}</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
      </div>
    </div>
  `;
  root.querySelector('.modal-backdrop').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop')) closeModal();
  });
  root.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  if (onMount) onMount(root);
}

// =========================================================
// SMOOTH SCROLLING, HEADER, HUD, STORY REVEALS
// =========================================================
function smoothScrollTo(selector) {
  const el = document.querySelector(selector);
  if (!el) return;
  document.getElementById('mobile-drawer')?.classList.remove('is-open');
  document.getElementById('mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setupLandingInteractions() {
  document.querySelectorAll('[data-scroll-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const target = el.getAttribute('data-scroll-to');
      if (target) {
        e.preventDefault();
        if (target === '#login-portal') {
          const session = getSession();
          if (session && el.id === 'header-access-btn') {
            navigateTo(`#/${session.role}/overview`);
            return;
          }
        }
        smoothScrollTo(target);
      }
    });
  });

  const menuBtn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // Reveal story sections smoothly as user scrolls
  const sections = Array.from(document.querySelectorAll('.story-section'));
  const navLinks = Array.from(document.querySelectorAll('.site-nav a'));
  const hud = document.getElementById('scroll-hud');
  const hudStep = document.getElementById('scroll-hud-step');
  const hudFill = document.getElementById('scroll-hud-fill');
  const hudLabel = document.getElementById('scroll-hud-label');
  const header = document.getElementById('site-header');
  const portalSec = document.getElementById('login-portal');

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          const step = entry.target.getAttribute('data-step');
          const label = entry.target.getAttribute('data-label');
          if (step && hudStep) hudStep.textContent = `0${step} / 07`;
          if (label && hudLabel) hudLabel.textContent = label;
          const id = entry.target.id;
          navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`));
        }
      });
    },
    { threshold: 0.25 }
  );
  sections.forEach((sec) => observer.observe(sec));

  function updateChrome(progress) {
    if (hudFill) hudFill.style.width = `${Math.round(progress * 100)}%`;
    const introSec = document.getElementById('sec-hero');
    const inIntro = introSec ? introSec.getBoundingClientRect().bottom > window.innerHeight * 0.35 : false;
    const inPortal = portalSec ? portalSec.getBoundingClientRect().top < window.innerHeight * 0.6 : false;
    if (hud) hud.classList.toggle('is-hidden', inIntro || inPortal);
    if (header) header.classList.toggle('is-solid', inPortal);
  }

  let latestProgress = 0;
  window.addEventListener('pulsegrid:progress', (e) => {
    latestProgress = e.detail.progress;
    updateChrome(latestProgress);
  });
  window.addEventListener('scroll', () => updateChrome(latestProgress), { passive: true });
  updateChrome(0);

  renderMiniRouteWidget();
}

function renderMiniRouteWidget() {
  const host = document.getElementById('mini-route-widget');
  if (!host) return;
  const result = runPathfinding('EAST', 'HOSP', ui.miniAlgo);
  host.innerHTML = `
    <div class="mini-route-controls">
      <div class="mini-algo-tabs" role="tablist">
        <button type="button" class="mini-algo-btn ${ui.miniAlgo === 'astar' ? 'is-active' : ''}" data-mini-algo="astar">A* Pathfinding</button>
        <button type="button" class="mini-algo-btn ${ui.miniAlgo === 'dijkstra' ? 'is-active' : ''}" data-mini-algo="dijkstra">Dijkstra's</button>
      </div>
      <div class="mini-route-stats">East Gate → Hub: <strong>${result.totalKm} km</strong> • ~${result.etaMin}m • ${result.explored.length} nodes</div>
    </div>
    ${renderRouteMapSvg(result, { compact: true })}
  `;
  host.querySelectorAll('[data-mini-algo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.miniAlgo = btn.getAttribute('data-mini-algo');
      renderMiniRouteWidget();
    });
  });
}

// =========================================================
// INTERACTIVE SPLIT LOGIN PORTAL (MATCHING MOCKUP)
// =========================================================
function renderPortal() {
  const root = document.getElementById('portal-root');
  if (!root) return;
  const session = getSession();
  const activeRole = (ui.selectedRole && ROLE_CONFIG[ui.selectedRole]) ? ui.selectedRole : 'doctor';
  ui.selectedRole = activeRole;
  const cfg = ROLE_CONFIG[activeRole];
  const demo = DEMO_ACCOUNTS[activeRole];

  // Ensure bottom sweeping wave ribbon exists once inside #login-portal
  const portalSection = document.getElementById('login-portal');
  if (portalSection && !portalSection.querySelector('.portal-wave-bg')) {
    const wave = document.createElement('div');
    wave.className = 'portal-wave-bg';
    wave.setAttribute('aria-hidden', 'true');
    wave.innerHTML = `
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
        <path d="M0,78 C240,120 520,24 880,68 C1140,98 1310,60 1440,38 L1440,120 L0,120 Z" fill="#639848" opacity="0.92"/>
        <path d="M0,96 C320,124 660,54 1020,86 C1220,104 1360,82 1440,66 L1440,120 L0,120 Z" fill="#467332" opacity="0.95"/>
        <path d="M1010,120 C1160,96 1315,74 1440,42 L1440,120 Z" fill="#D4193C"/>
      </svg>
    `;
    portalSection.appendChild(wave);
  }

  const pulseCrossSvg = (cls = 'portal-brand-cross') => `
    <svg class="${cls}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="14" y="2" width="12" height="36" rx="3.5" fill="#52843A"/>
      <rect x="2" y="14" width="36" height="12" rx="3.5" fill="#52843A"/>
      <path d="M3 20h7.5l2.6-6.8L18 27.2l3.4-10.4 2.5 3.2H37" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M18 27.2l3.4-10.4 2.5 3.2H37" stroke="#D4193C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  root.innerHTML = `
    <div class="portal-top-pills">
      <span class="portal-status-pill">${icon('bot')} AI Assisted Care <span class="portal-status-dot"></span></span>
      <span class="portal-status-pill">${icon('network')} Connected Care Network <span class="portal-status-dot"></span></span>
    </div>

    ${session ? `
      <div class="form-alert is-success" style="max-width:680px;margin:0 0 18px;justify-content:space-between;flex-wrap:wrap;">
        <span>${icon('check')} Active demo session: <strong>${esc(session.name)}</strong> (${esc(session.role.toUpperCase())})</span>
        <button type="button" class="btn btn-primary btn-sm" id="resume-session-btn">Resume Dashboard</button>
      </div>
    ` : ''}

    <div class="portal-split">
      <!-- Left Showcase Panel -->
      <div class="portal-showcase">
        <div class="portal-brand-lockup">
          ${pulseCrossSvg('portal-brand-cross')}
          <span class="portal-brand-divider" aria-hidden="true"></span>
          <div>
            <div class="portal-brand-word"><span class="w-green">PULSE</span><span class="w-red">GRID</span></div>
            <div class="portal-brand-sub">Smart Healthcare Ecosystem</div>
          </div>
        </div>

        <h2 class="portal-headline">
          Smarter Healthcare.<br />
          Healthier <em class="typo-italic accent-red">Tomorrow.</em>
        </h2>
        <div class="portal-subline">Powered by AI. Built for Better Care.</div>

        <div class="portal-visual-stage">
          <img class="portal-scene-img" src="./assets/login-hospital-scene.jpg?v=11" alt="PULSEGRID Smart Hospital and Emergency Ambulance" />

          <div class="float-chip chip-bed" aria-hidden="true">
            ${icon('bed')}
            <span>Bed<br/>Management</span>
          </div>

          <div class="float-chip chip-diag" aria-hidden="true">
            ${icon('stethoscope')}
            <span>Smart<br/>Diagnostics</span>
          </div>

          <div class="float-chip chip-monitor" aria-hidden="true">
            <span>Real-Time<br/>Monitoring</span>
            <svg viewBox="0 0 64 22" fill="none">
              <path d="M2 12h14l4-8 6 16 5-12 4 4h11l4-7 4 11 4-4h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>

          <div class="float-cross-orb" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect x="9" y="2" width="6" height="20" rx="1.8" fill="#4f9d3a"/>
              <rect x="2" y="9" width="20" height="6" rx="1.8" fill="#4f9d3a"/>
            </svg>
          </div>

          <div class="float-chip chip-resource" aria-hidden="true">
            ${icon('droplet')}
            <span>Resource<br/>Tracking</span>
          </div>
        </div>

        <div class="portal-trust-strip">
          <span class="trust-item">${icon('shieldCheck')} Secure &amp; Compliant</span>
          <span class="trust-sep" aria-hidden="true"></span>
          <span class="trust-item">${icon('bolt')} Faster Response</span>
          <span class="trust-sep" aria-hidden="true"></span>
          <span class="trust-item">${icon('heart')} Better Patient Care</span>
        </div>
      </div>

      <!-- Right Frosted Glass Login Card -->
      <div class="portal-login-card" role="region" aria-label="Sign in to PULSEGRID">
        <div class="login-card-top">
          <div class="login-logo-tile">${pulseCrossSvg('')}</div>
          <svg class="login-ecg-decor" viewBox="0 0 220 44" fill="none" aria-hidden="true">
            <path d="M0 26h78l8-9 9 20 11-31 11 26 7-6h96" stroke="#5b8f43" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
          </svg>
        </div>

        <h2>${ui.patientAuthMode === 'signup' ? `Create ${cfg.label} account` : (ui.patientAuthMode === 'verify' ? 'Verify your email' : 'Welcome back')}</h2>
        <p class="portal-login-sub">${ui.patientAuthMode === 'signup' ? `Register as a PULSEGRID ${cfg.label} (real email checked live)` : (ui.patientAuthMode === 'verify' ? `Activate your new ${cfg.label.toLowerCase()} account` : 'Sign in to your healthcare workspace')}</p>

        <div class="role-segmented" role="tablist" aria-label="Select Role">
          ${['doctor', 'admin', 'patient'].map((r) => {
            const rc = ROLE_CONFIG[r];
            return `
              <button type="button" class="role-seg-btn ${r === activeRole ? 'is-active' : ''}" role="tab" aria-selected="${r === activeRole}" data-seg-role="${r}">
                ${icon(rc.iconName)}
                <span>${rc.label}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${ui.patientAuthMode !== 'verify' ? `
          <div class="auth-mode-switch">
            ${ui.patientAuthMode === 'signin'
              ? `<span>New ${cfg.label.toLowerCase()}?</span><button type="button" class="auth-mode-link" data-pt-mode="signup">Create account</button>`
              : `<span>Already registered?</span><button type="button" class="auth-mode-link" data-pt-mode="signin">Sign in</button>`}
          </div>
        ` : ''}

        ${ui.loginError ? `
          <div class="form-alert is-error" style="margin-bottom:10px;padding:9px 12px;font-size:0.78rem;flex-wrap:wrap;">
            ${icon('alert')}
            <span style="flex:1;min-width:180px;">${esc(ui.loginError)}</span>
            ${ui.lastEmailInput && ui.lastEmailInput.includes('@') ? `
              <button type="button" class="link-btn" id="inline-resend-btn" data-resend-btn style="font-size:0.74rem;color:var(--emergency-dark);white-space:nowrap;">
                ${ui.resendCooldown > 0 ? `Resend in ${ui.resendCooldown}s` : 'Resend verification'}
              </button>
            ` : ''}
          </div>
        ` : ''}

        ${ui.patientAuthMode === 'verify' ? `
          <div class="verify-box">
            <div class="verify-icon">${icon('mail')}</div>
            <h3>Check your inbox</h3>
            <p>We sent a real verification link via Supabase Auth to <strong>${esc(ui.pendingVerifyEmail)}</strong>. Open the email (also check <strong>Spam / Promotions</strong>) and click the link to activate your account.</p>
          </div>
          <button type="button" class="portal-submit-btn" id="resend-verify-btn" data-resend-btn style="margin-bottom:8px;" ${ui.resendCooldown > 0 ? 'disabled' : ''}>
            ${ui.resendCooldown > 0 ? `Resend in ${ui.resendCooldown}s` : `${icon('refresh')} Resend verification email`}
          </button>
          <button type="button" class="google-sso-btn" data-pt-mode="signin" style="margin-bottom:6px;">
            ${icon('arrowLeft')} I've verified — Back to Sign in
          </button>
        ` : ui.patientAuthMode === 'signup' ? `
          <form id="portal-signup-form" novalidate>
            <div class="pill-field">
              <div class="pill-input-wrap">
                <span class="lead-icon">${icon('mail')}</span>
                <input id="su-email" name="email" type="email" autocomplete="email" placeholder="Email Address (checked live)" aria-label="Email Address" required />
              </div>
              <div class="email-status" id="su-email-status"></div>
            </div>

            <div class="pill-field">
              <div class="pill-input-wrap">
                <span class="lead-icon">${icon('lock')}</span>
                <input id="su-pw" name="password" type="${ui.showPassword ? 'text' : 'password'}" autocomplete="new-password" placeholder="Create Password (min. 8 chars)" aria-label="Password" required />
                <button type="button" class="pw-toggle" id="toggle-pw-btn" aria-label="${ui.showPassword ? 'Hide password' : 'Show password'}">
                  ${icon(ui.showPassword ? 'eyeOff' : 'eye')}
                </button>
              </div>
              <div class="pw-strength" id="su-pw-strength" style="display:none;">
                <div class="pw-strength-track"><div class="pw-strength-fill" id="su-pw-bar"></div></div>
                <span id="su-pw-label"></span>
              </div>
              <div class="field-error" id="err-su-pw" style="padding-left:14px;"></div>
            </div>

            <div class="pill-field">
              <div class="pill-input-wrap">
                <span class="lead-icon">${icon('lock')}</span>
                <input id="su-pw2" name="confirmPassword" type="${ui.showPassword ? 'text' : 'password'}" autocomplete="new-password" placeholder="Confirm Password" aria-label="Confirm Password" required />
              </div>
              <div class="field-error" id="err-su-pw2" style="padding-left:14px;"></div>
            </div>

            <button type="submit" class="portal-submit-btn" id="signup-submit-btn">
              ${icon('check')} Create account
            </button>
          </form>
        ` : `
        <form id="portal-login-form" novalidate>
          <div class="pill-field">
            <div class="pill-input-wrap">
              <span class="lead-icon">${icon('mail')}</span>
              <input id="login-id" name="identifier" type="text" autocomplete="username" value="${esc(ui.lastEmailInput)}" placeholder="Email Address" aria-label="Email Address or Username" required />
            </div>
            <div class="field-error" id="err-login-id" style="padding-left:14px;"></div>
          </div>

          <div class="pill-field">
            <div class="pill-input-wrap">
              <span class="lead-icon">${icon('lock')}</span>
              <input id="login-pw" name="password" type="${ui.showPassword ? 'text' : 'password'}" autocomplete="current-password" placeholder="Password" aria-label="Password" required />
              <button type="button" class="pw-toggle" id="toggle-pw-btn" aria-label="${ui.showPassword ? 'Hide password' : 'Show password'}">
                ${icon(ui.showPassword ? 'eyeOff' : 'eye')}
              </button>
            </div>
            <div class="field-error" id="err-login-pw" style="padding-left:14px;"></div>
          </div>

          <div class="portal-demo-inline">
            <span>Demo: <code>${esc(demo.username)}</code> / <code>${esc(demo.password)}</code></span>
            <button type="button" class="link-btn" id="fill-demo-btn" style="font-size:0.74rem;">Fill</button>
          </div>

          <div class="portal-login-options">
            <label class="checkbox-label">
              <input type="checkbox" id="login-remember" checked />
              Remember me
            </label>
            <button type="button" class="link-btn" id="forgot-pw-btn">Forgot password?</button>
          </div>

          <button type="submit" class="portal-submit-btn" id="login-submit-btn">
            ${ui.loginLoading ? 'Signing in...' : `${icon('logIn')} Sign in securely`}
          </button>
        </form>
        `}

        <div class="sso-divider">or</div>

        <button type="button" class="google-sso-btn" data-sso="Google" aria-label="Continue with Google">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.9v2.7A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.3 13.8a6 6 0 0 1 0-3.7V7.4H2.9a10 10 0 0 0 0 9.1l3.4-2.7z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A10 10 0 0 0 2.9 7.4l3.4 2.7C7.1 7.8 9.4 6 12 6z"/></svg>
          <span>Continue with Google</span>
        </button>

        <div style="text-align:center;">
          <button type="button" class="emergency-access-btn" id="emergency-access-btn">
            ${icon('siren')} Emergency Access ${icon('chevronRight')}
          </button>
        </div>

        <div class="portal-card-foot">
          ${icon('lock')} Secure access &bull; Authentication and Email Verification
        </div>
      </div>
    </div>
  `;

  root.querySelector('#resume-session-btn')?.addEventListener('click', () => {
    navigateTo(`#/${session.role}/overview`);
  });

  root.querySelectorAll('[data-seg-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.selectedRole = btn.getAttribute('data-seg-role');
      ui.patientAuthMode = 'signin';
      ui.emailCheck = { status: 'empty', message: '' };
      ui.loginError = '';
      ui.showPassword = false;
      renderPortal();
    });
  });

  root.querySelectorAll('[data-pt-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.patientAuthMode = btn.getAttribute('data-pt-mode');
      ui.emailCheck = { status: 'empty', message: '' };
      ui.loginError = '';
      renderPortal();
    });
  });

  const handleResend = async (targetEmail) => {
    const clean = String(targetEmail || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      toast('Enter a valid email address first.', 'error');
      return;
    }
    if (ui.resendCooldown > 0) return;
    const res = await resendPatientVerification(clean);
    if (res.ok) {
      startResendCooldown(60);
      toast(`Verification email sent to ${clean}. Check Inbox & Spam.`, 'success');
    } else if (res.status === 429) {
      startResendCooldown(60);
      toast('Please wait a minute before requesting another email.', 'warning');
    } else {
      toast(res.error || 'Could not resend email.', 'error');
    }
  };

  root.querySelector('#resend-verify-btn')?.addEventListener('click', () => handleResend(ui.pendingVerifyEmail));
  root.querySelector('#inline-resend-btn')?.addEventListener('click', () => handleResend(ui.lastEmailInput));

  // Real-time Patient Sign-Up Form with live DNS MX email verification
  const suForm = root.querySelector('#portal-signup-form');
  if (suForm) {
    const suEmail = suForm.querySelector('#su-email');
    const suStatus = suForm.querySelector('#su-email-status');
    const suPw = suForm.querySelector('#su-pw');
    const suPw2 = suForm.querySelector('#su-pw2');
    const pwBarWrap = suForm.querySelector('#su-pw-strength');
    const pwBar = suForm.querySelector('#su-pw-bar');
    const pwLabel = suForm.querySelector('#su-pw-label');

    const renderEmailStatus = (chk) => {
      ui.emailCheck = chk;
      if (!suStatus) return;
      if (chk.status === 'empty') {
        suStatus.className = 'email-status';
        suStatus.innerHTML = '';
        return;
      }
      if (chk.status === 'checking') {
        suStatus.className = 'email-status is-checking';
        suStatus.innerHTML = `<span>Checking real-time mail server (MX)…</span>`;
        return;
      }
      if (chk.status === 'typo' && chk.suggestion) {
        suStatus.className = 'email-status is-typo';
        suStatus.innerHTML = `${icon('alert')}<span>Did you mean <button type="button" id="apply-email-typo">${esc(chk.suggestion)}</button>?</span>`;
        suStatus.querySelector('#apply-email-typo')?.addEventListener('click', () => {
          suEmail.value = chk.suggestion;
          triggerEmailCheck(true);
        });
        return;
      }
      const ic = chk.status === 'valid' ? 'check' : 'alert';
      suStatus.className = `email-status is-${chk.status}`;
      suStatus.innerHTML = `${icon(ic)}<span>${esc(chk.message)}</span>`;
    };

    const triggerEmailCheck = (immediate = false) => {
      window.clearTimeout(emailVerifyTimer);
      const val = suEmail.value.trim();
      const quick = checkEmailSyntaxAndPolicy(val);
      if (quick.status !== 'syntax_ok') {
        renderEmailStatus(quick);
        return;
      }
      renderEmailStatus({ status: 'checking', message: '' });
      const run = async () => {
        const res = await verifyEmailDomainRealtime(val);
        if (suEmail.value.trim().toLowerCase() === val.toLowerCase()) {
          renderEmailStatus(res);
        }
      };
      if (immediate) run();
      else emailVerifyTimer = window.setTimeout(run, 380);
    };

    suEmail.addEventListener('input', () => triggerEmailCheck(false));
    suEmail.addEventListener('blur', () => triggerEmailCheck(true));

    suPw.addEventListener('input', () => {
      if (!suPw.value) {
        pwBarWrap.style.display = 'none';
        return;
      }
      const st = evaluatePasswordStrength(suPw.value);
      pwBarWrap.style.display = 'flex';
      pwBar.style.width = `${Math.max(15, st.score * 25)}%`;
      pwBar.style.background = st.color;
      pwLabel.textContent = st.label;
      pwLabel.style.color = st.color;
    });

    suForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = suEmail.value.trim().toLowerCase();
      const fullName = email.split('@')[0] || 'Patient';
      const pw = suPw.value;
      const pw2 = suPw2.value;

      suForm.querySelector('#err-su-pw').textContent = '';
      suForm.querySelector('#err-su-pw2').textContent = '';
      let valid = true;

      // Real-time email existence/MX check before saving to Supabase
      renderEmailStatus({ status: 'checking', message: '' });
      const emailChk = await verifyEmailDomainRealtime(email);
      renderEmailStatus(emailChk);
      if (emailChk.status === 'empty' || emailChk.status === 'invalid' || emailChk.status === 'disposable' || emailChk.status === 'typo') {
        valid = false;
      }

      if (pw.length < 8) {
        suForm.querySelector('#err-su-pw').textContent = 'Password must be at least 8 characters.';
        valid = false;
      }
      if (pw !== pw2) {
        suForm.querySelector('#err-su-pw2').textContent = 'Passwords do not match.';
        valid = false;
      }
      if (!valid) return;

      const btn = suForm.querySelector('#signup-submit-btn');
      btn.disabled = true;
      btn.textContent = `Creating ${cfg.label} account...`;

      const res = await registerAccount(activeRole, fullName, email, pw);
      if (!res.ok) {
        ui.loginError = res.error;
        btn.disabled = false;
        btn.innerHTML = `${icon('check')} Create account`;
        renderPortal();
        return;
      }

      ui.loginError = '';
      ui.lastEmailInput = email;
      if (res.verificationRequired) {
        ui.patientAuthMode = 'signin';
        ui.loginError = `Account saved in Supabase (${email}). Turn OFF "Confirm email" in Supabase Dashboard → Authentication → Providers → Email to allow instant sign-in without email links.`;
        toast('Account created successfully!', 'success');
        renderPortal();
        return;
      }

      toast(`${cfg.label} account created! Signed in as ${res.session.email}.`, 'success');
      navigateTo(`#/${res.session.role}/overview`);
    });
  }

  root.querySelector('#fill-demo-btn')?.addEventListener('click', () => {
    root.querySelector('#login-id').value = demo.email;
    root.querySelector('#login-pw').value = demo.password;
    root.querySelector('#err-login-id').textContent = '';
    root.querySelector('#err-login-pw').textContent = '';
    ui.loginError = '';
  });

  root.querySelector('#toggle-pw-btn')?.addEventListener('click', () => {
    const pwInput = root.querySelector('#login-pw') || root.querySelector('#su-pw');
    const pw2Input = root.querySelector('#su-pw2');
    ui.showPassword = !ui.showPassword;
    if (pwInput) pwInput.type = ui.showPassword ? 'text' : 'password';
    if (pw2Input) pw2Input.type = ui.showPassword ? 'text' : 'password';
    const btn = root.querySelector('#toggle-pw-btn');
    btn.setAttribute('aria-label', ui.showPassword ? 'Hide password' : 'Show password');
    btn.innerHTML = icon(ui.showPassword ? 'eyeOff' : 'eye');
  });

  root.querySelector('#forgot-pw-btn')?.addEventListener('click', () => {
    openModal(
      'Reset Password',
      `
        <p style="font-size:0.88rem;color:var(--ink-muted);margin-bottom:12px;">
          Enter your registered email address to receive a real password reset link from Supabase Auth:
        </p>
        <form id="recover-pw-form" style="margin-bottom:14px;">
          <div class="field">
            <label for="rec-email">Email Address</label>
            <input id="rec-email" type="email" value="${esc(ui.lastEmailInput)}" placeholder="you@gmail.com" required />
          </div>
          <button type="submit" class="btn btn-primary" id="rec-submit-btn" style="width:100%;">${icon('mail')} Send Reset Link</button>
        </form>
        <div style="border-top:1px solid var(--border);padding-top:12px;">
          <p style="font-size:0.78rem;color:var(--ink-subtle);margin-bottom:8px;">Built-in ${cfg.label} demo account:</p>
          <div class="kv-grid">
            <div class="kv-item"><small>Email / Alias</small><strong>${esc(demo.email)}</strong></div>
            <div class="kv-item"><small>Password</small><strong>${esc(demo.password)}</strong></div>
          </div>
        </div>
      `,
      (modal) => {
        modal.querySelector('#recover-pw-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const email = modal.querySelector('#rec-email').value.trim().toLowerCase();
          const btn = modal.querySelector('#rec-submit-btn');
          btn.disabled = true;
          btn.textContent = 'Sending reset link...';
          const res = await sendPasswordReset(email);
          btn.disabled = false;
          btn.innerHTML = `${icon('mail')} Send Reset Link`;
          if (res.ok) {
            closeModal();
            toast(`Password reset link sent to ${email} (check Inbox & Spam).`, 'success');
          } else {
            toast(res.error || 'Could not send reset email.', 'error');
          }
        });
      }
    );
  });

  root.querySelectorAll('[data-sso]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-loading');
      const labelSpan = btn.querySelector('span');
      if (labelSpan) labelSpan.textContent = 'Connecting to Google…';

      const enabled = await isGoogleProviderEnabled();
      if (!enabled) {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        btn.innerHTML = originalHtml;
        openModal(
          'Google Sign-In Setup Required',
          `
            <p style="font-size:0.9rem;color:var(--ink-muted);margin-bottom:12px;">
              Google OAuth is currently turned <strong>OFF</strong> in authentication settings. To enable <strong>Continue with Google</strong>:
            </p>
            <ol style="font-size:0.86rem;color:var(--ink);padding-left:20px;line-height:1.7;margin-bottom:14px;">
              <li>Open <strong>Authentication &rarr; Providers &rarr; Google</strong> in your backend dashboard.</li>
              <li>Toggle Google ON and add your Google OAuth Client ID &amp; Secret.</li>
              <li>Under <strong>URL Configuration</strong>, allow redirect URL <code>${esc(window.location.origin)}/</code>.</li>
            </ol>
            <p style="font-size:0.82rem;color:var(--ink-subtle);">Until then, use <strong>Create account</strong> or email/password sign-in above.</p>
            <div class="modal-foot">
              <button type="button" class="btn btn-primary" data-close-modal>Got It</button>
            </div>
          `
        );
        return;
      }

      try {
        const oauthUrl = await buildGoogleOAuthUrl();
        // Preflight redirect check so users never land on a raw JSON 400 page if OAuth secret is missing
        let missingSecret = false;
        let preflightErr = '';
        try {
          const probe = await fetch(oauthUrl, { method: 'GET', redirect: 'manual' });
          if (probe.status === 400) {
            const pData = await probe.json().catch(() => null);
            preflightErr = pData?.msg || pData?.error_description || '';
            missingSecret = /missing oauth secret|unsupported provider|provider is not enabled/i.test(preflightErr);
          }
        } catch {
          // If browser blocks manual-redirect probe, fall through to normal OAuth redirect
        }
        if (missingSecret) {
          btn.disabled = false;
          btn.classList.remove('is-loading');
          btn.innerHTML = originalHtml;
          openModal(
            'Google OAuth Credentials Missing',
            `
              <p style="font-size:0.9rem;color:var(--ink-muted);margin-bottom:12px;">
                Google is toggled ON, but Supabase reported: <strong>${esc(preflightErr || 'missing OAuth secret')}</strong>.
              </p>
              <ol style="font-size:0.85rem;color:var(--ink);padding-left:20px;line-height:1.7;margin-bottom:14px;">
                <li>In <strong>Google Cloud Console &rarr; APIs &amp; Services &rarr; Credentials</strong>, create an <strong>OAuth 2.0 Client ID (Web application)</strong>.</li>
                <li>Add Authorized Redirect URI:<br/><code>${esc(SUPABASE_URL)}/auth/v1/callback</code></li>
                <li>Paste the <strong>Client ID</strong> and <strong>Client Secret</strong> into <strong>Supabase Dashboard &rarr; Authentication &rarr; Providers &rarr; Google</strong> and click <strong>Save</strong>.</li>
                <li>Under <strong>URL Configuration</strong>, add Site URL <code>https://pulse-grid-eight.vercel.app</code> and Redirect URLs:<br/><code>https://pulse-grid-eight.vercel.app/</code><br/><code>http://127.0.0.1:4173/</code></li>
              </ol>
              <div class="modal-foot">
                <button type="button" class="btn btn-primary" data-close-modal>Got It</button>
              </div>
            `
          );
          return;
        }
        toast('Redirecting to Google sign-in...', 'info');
        window.location.assign(oauthUrl);
      } catch {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        btn.innerHTML = originalHtml;
        toast('Could not start Google sign-in. Please try again.', 'error');
      }
    });
  });

  root.querySelector('#emergency-access-btn')?.addEventListener('click', () => {
    const simRoute = runPathfinding('EAST', 'HOSP', 'astar');
    openModal(
      'Emergency Rapid Access (Simulated)',
      `
        <div class="form-alert is-error" style="margin-bottom:14px;">
          ${icon('siren')}
          <span>Demo Emergency Dispatch — live GPS and hospital alert feeds are not connected.</span>
        </div>
        ${renderRouteMapSvg(simRoute, { activeAmbulances: getState().ambulances })}
        <div class="route-summary-grid" style="margin-bottom:16px;">
          <div class="route-stat"><small>Active Unit</small><strong>AMB-01</strong></div>
          <div class="route-stat"><small>Fastest Route (A*)</small><strong>${simRoute.totalKm} km</strong></div>
          <div class="route-stat"><small>Simulated ETA</small><strong>~${simRoute.etaMin} mins</strong></div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" data-close-modal>Close</button>
          <button type="button" class="btn btn-emergency" id="em-demo-enter">${icon('siren')} Open Doctor Critical Care</button>
        </div>
      `,
      (modal) => {
        modal.querySelector('#em-demo-enter')?.addEventListener('click', async () => {
          const btn = modal.querySelector('#em-demo-enter');
          btn.disabled = true;
          btn.textContent = 'Signing in...';
          const res = await authenticate('doctor', DEMO_ACCOUNTS.doctor.email, DEMO_ACCOUNTS.doctor.password, false);
          if (res.ok) {
            closeModal();
            toast('Signed into Doctor Critical Care.', 'warning');
            navigateTo('#/doctor/critical');
          } else {
            btn.disabled = false;
            toast(res.error || 'Could not enter emergency mode.', 'error');
          }
        });
      }
    );
  });

  root.querySelector('#portal-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idVal = root.querySelector('#login-id').value.trim().toLowerCase();
    ui.lastEmailInput = idVal;
    const pwVal = root.querySelector('#login-pw').value;
    const remember = root.querySelector('#login-remember').checked;

    let valid = true;
    root.querySelector('#err-login-id').textContent = '';
    root.querySelector('#err-login-pw').textContent = '';
    if (!idVal) {
      root.querySelector('#err-login-id').textContent = 'Please enter your email or username.';
      valid = false;
    }
    if (!pwVal || pwVal.length < 4) {
      root.querySelector('#err-login-pw').textContent = 'Please enter a valid password (min. 4 characters).';
      valid = false;
    }
    if (!valid) return;

    ui.loginLoading = true;
    const btn = root.querySelector('#login-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Signing in...';

    const res = await authenticate(activeRole, idVal, pwVal, remember);
    ui.loginLoading = false;
    if (!res.ok) {
      ui.loginError = res.error;
      ui.loginErrorCode = res.code || '';
      renderPortal();
      return;
    }
    ui.loginError = '';
    ui.loginErrorCode = '';
    ui.tab = 'overview';
    ui.search = '';
    ui.filter = 'All';
    toast(`Signed in as ${res.session.name} (${cfg.label}).`, 'success');
    navigateTo(`#/${activeRole}/overview`);
  });
}

// =========================================================
// DASHBOARD SHELL & ROLE-GUARDED RENDERING
// =========================================================
function renderDashboard(session) {
  const app = document.getElementById('dashboard-app');
  if (!app) return;
  const cfg = ROLE_CONFIG[session.role];
  const validTab = cfg.tabs.find((t) => t.id === ui.tab) ? ui.tab : 'overview';
  ui.tab = validTab;
  const activeTabObj = cfg.tabs.find((t) => t.id === validTab);

  const s = getState();
  const roleNotifs = s.notifications.filter((n) => n.role === session.role);
  const unreadCount = roleNotifs.filter((n) => !n.read).length;

  app.innerHTML = `
    <div class="dash-shell">
      <div class="sidebar-backdrop ${ui.sidebarOpen ? 'is-open' : ''}" id="sidebar-backdrop"></div>
      <aside class="dash-sidebar ${ui.sidebarOpen ? 'is-open' : ''}" aria-label="Dashboard Navigation">
        <div class="dash-brand">
          ${brandLogo('brand-logo-svg')}
          <div>
            <div class="dash-brand-name">PULSE<span style="color:var(--primary)">GRID</span></div>
            <span class="dash-role-chip ${cfg.chipClass}">${cfg.label}</span>
          </div>
        </div>

        <nav class="dash-nav">
          ${cfg.tabs.map((t) => `
            <button type="button" class="dash-nav-btn ${t.id === validTab ? `is-active ${cfg.navClass}` : ''}" data-dash-tab="${t.id}">
              ${icon(t.icon)}
              <span>${esc(t.label)}</span>
              ${t.id === 'notifications' && unreadCount > 0 ? `<span class="dash-nav-badge">${unreadCount}</span>` : ''}
              ${t.id === 'critical' && session.role === 'doctor' ? `<span class="dash-nav-badge">${s.patients.filter((p) => p.priority === 'Critical').length}</span>` : ''}
            </button>
          `).join('')}
        </nav>

        <div class="dash-sidebar-footer">
          <div class="dash-user-card">
            <div class="avatar ${cfg.avatarClass}">
              ${session.avatarUrl
                ? `<img src="${esc(session.avatarUrl)}" alt="${esc(session.name)}" referrerpolicy="no-referrer" onerror="this.remove();this.parentElement.textContent='${esc(initials(session.name))}';" />`
                : esc(initials(session.name))}
            </div>
            <div class="dash-user-meta">
              <div class="dash-user-name">${esc(session.name)}</div>
              <div class="dash-user-sub">${esc(session.email)}</div>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="dash-back-site">${icon('arrowLeft')} Back to Website</button>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-logout-btn" style="color:var(--emergency);">${icon('logout')} Log Out</button>
        </div>
      </aside>

      <div class="dash-main">
        <header class="dash-topbar">
          <div class="dash-topbar-left">
            <button type="button" class="sidebar-toggle" id="sidebar-toggle" aria-label="Toggle sidebar">${icon('menu')}</button>
            <h1 class="dash-page-title">${esc(activeTabObj?.label || 'Dashboard')}</h1>
          </div>
          <div class="dash-topbar-right">
            <button type="button" class="icon-btn" id="notif-toggle-btn" aria-label="Notifications">
              ${icon('bell')}
              ${unreadCount > 0 ? `<span class="notif-count">${unreadCount}</span>` : ''}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="topbar-logout-btn">${icon('logout')} Logout</button>
            ${ui.notifOpen ? `
              <div class="notif-popover" role="region" aria-label="Notifications Panel">
                <div class="notif-pop-head">
                  <span>Notifications (${unreadCount} unread)</span>
                  <button type="button" class="link-btn" data-mark-all-read="${session.role}">Mark all read</button>
                </div>
                <div class="notif-pop-list">
                  ${roleNotifs.length ? roleNotifs.slice(0, 8).map((n) => `
                    <div class="notif-item ${n.read ? '' : 'is-unread'} ${n.type === 'alert' ? 'is-alert' : ''}">
                      <span class="notif-dot"></span>
                      <div>
                        <div>${esc(n.text)}</div>
                        <div class="notif-item-time">${esc(n.time)}</div>
                      </div>
                    </div>
                  `).join('') : `<div class="empty-state">No notifications yet.</div>`}
                </div>
              </div>
            ` : ''}
          </div>
        </header>

        <main class="dash-content" id="dash-content">
          ${cfg.render(validTab, session, ui)}
        </main>
      </div>
    </div>
  `;

  // Bind shell events
  app.querySelector('#sidebar-toggle')?.addEventListener('click', () => {
    ui.sidebarOpen = !ui.sidebarOpen;
    renderDashboard(session);
  });
  app.querySelector('#sidebar-backdrop')?.addEventListener('click', () => {
    ui.sidebarOpen = false;
    renderDashboard(session);
  });

  app.querySelectorAll('[data-dash-tab], [data-switch-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-dash-tab') || btn.getAttribute('data-switch-tab');
      ui.search = '';
      ui.filter = 'All';
      ui.sidebarOpen = false;
      ui.notifOpen = false;
      navigateTo(`#/${session.role}/${nextTab}`);
    });
  });

  app.querySelector('#notif-toggle-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ui.notifOpen = !ui.notifOpen;
    renderDashboard(session);
  });

  app.querySelectorAll('[data-mark-all-read]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = btn.getAttribute('data-mark-all-read');
      getState().notifications.forEach((n) => {
        if (n.role === role) n.read = true;
      });
      saveState();
      toast('All notifications marked as read.', 'success');
      renderDashboard(session);
    });
  });

  const doLogout = () => {
    clearSession();
    ui.notifOpen = false;
    ui.sidebarOpen = false;
    ui.selectedRole = null;
    ui.loginError = '';
    toast('You have been logged out.', 'info');
    navigateTo('#/login');
  };
  app.querySelector('#dash-logout-btn')?.addEventListener('click', doLogout);
  app.querySelector('#topbar-logout-btn')?.addEventListener('click', doLogout);

  app.querySelector('#dash-back-site')?.addEventListener('click', () => {
    ui.notifOpen = false;
    ui.sidebarOpen = false;
    navigateTo('#/');
  });

  // Search / filter preserving focus & cursor position
  const searchInput = app.querySelector('[data-ui-search]');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      ui.search = e.target.value;
      renderDashboard(session);
      const nextInput = document.querySelector('[data-ui-search]');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });
  }
  const filterSelect = app.querySelector('[data-ui-filter]');
  if (filterSelect) {
    filterSelect.addEventListener('change', (e) => {
      ui.filter = e.target.value;
      renderDashboard(session);
    });
  }

  // Role-specific handlers
  const contentRoot = app.querySelector('#dash-content');
  cfg.bind(contentRoot, session, ui, () => renderDashboard(session), toast, openModal, closeModal);
}

// =========================================================
// STRICT ROLE-GUARDED HASH ROUTER
// =========================================================
function navigateTo(hash) {
  if (window.location.hash === hash) {
    handleRoute();
  } else {
    window.location.hash = hash;
  }
}

function handleRoute() {
  const hash = window.location.hash || '';
  const payMatch = hash.match(/^#\/pay\/([^?]+)/i);
  const match = hash.match(/^#\/(patient|doctor|admin)(?:\/([a-z]+))?$/i);
  const session = getSession();

  // Standalone Razorpay-style hosted payment link route (#/pay/<invoiceId>)
  if (payMatch) {
    const invId = decodeURIComponent(payMatch[1]);
    const qs = hash.includes('?') ? new URLSearchParams(hash.split('?')[1]) : null;
    const orderOverride = qs?.get('order') || '';
    const s = getState();
    const inv = s.invoices.find((i) => i.id === invId);
    const app = document.getElementById('dashboard-app');
    if (!app) return;
    if (!session) {
      document.body.classList.remove('mode-dashboard');
      ui.selectedRole = 'patient';
      ui.loginError = `Please sign in as a Patient to pay invoice ${invId}.`;
      stripAuthParamsFromUrl('#/login');
      renderPortal();
      toast('Sign in required to open payment gateway.', 'warning');
      window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
      return;
    }
    if (!inv) {
      document.body.classList.add('mode-dashboard');
      app.innerHTML = `
        <div class="rzp-hosted-page">
          <div class="panel" style="max-width:520px;margin:60px auto;text-align:center;">
            <h3>Invoice Not Found</h3>
            <p class="panel-sub" style="margin:8px 0 18px;">Invoice <strong>${esc(invId)}</strong> could not be located in your billing history.</p>
            <button type="button" class="btn btn-primary" id="rzp-missing-back">Back to Payments</button>
          </div>
        </div>
      `;
      app.querySelector('#rzp-missing-back')?.addEventListener('click', () => navigateTo(`#/${session.role}/payments`));
      return;
    }
    const patient = s.patients.find((p) => p.id === inv.patientId) || s.patients[0];
    document.body.classList.add('mode-dashboard');
    renderHostedPaymentPage(app, inv, patient, {
      orderOverride,
      toast,
      onSuccess: ({ method, txnId, orderId }) => {
        inv.status = 'Paid';
        inv.method = method;
        inv._lastTxnId = txnId;
        inv._lastOrderId = orderId;
        addNotification('patient', `Payment completed for invoice ${inv.id} (₹${inv.amount.toLocaleString('en-IN')}) via ${method}. Ref: ${txnId}`);
        addSystemActivity(`Invoice paid — ${patient?.name || 'Patient'} (${inv.id})`, `${method} • ${txnId}`, 'green');
        saveState();
        toast(`Payment successful for ${inv.id}.`, 'success');
      },
      onDownload: (paidInv) => downloadInvoiceReceipt(paidInv, patient, toast, {
        txnId: paidInv._lastTxnId,
        orderId: paidInv._lastOrderId,
      }),
      onBack: () => navigateTo(`#/${session.role}/payments`),
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  // Update header button label when returning to landing page
  const headerBtn = document.getElementById('header-access-btn');
  if (headerBtn) {
    headerBtn.textContent = session ? `Open ${ROLE_CONFIG[session.role].label} Portal` : 'Access Dashboard';
  }

  if (match) {
    const requestedRole = match[1].toLowerCase();
    const requestedTab = (match[2] || 'overview').toLowerCase();

    if (!session) {
      // Not authenticated → block dashboard, rewrite URL to #/login, pre-select requested role
      document.body.classList.remove('mode-dashboard');
      ui.selectedRole = requestedRole;
      ui.loginError = `Please sign in to access the ${requestedRole.toUpperCase()} dashboard.`;
      stripAuthParamsFromUrl('#/login');
      renderPortal();
      toast(`Sign in required for ${requestedRole.toUpperCase()} dashboard.`, 'warning');
      window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
      return;
    }

    if (session.role !== requestedRole) {
      // Role isolation guard: prevent switching URL to another role's dashboard
      toast(`Access denied: signed in as ${session.role.toUpperCase()}. Redirected back.`, 'error');
      navigateTo(`#/${session.role}/overview`);
      return;
    }

    document.body.classList.add('mode-dashboard');
    ui.tab = requestedTab;
    renderDashboard(session);
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  // Landing page mode
  document.body.classList.remove('mode-dashboard');
  renderPortal();
  window.dispatchEvent(new Event('pulsegrid:refresh-canvas'));

  if (hash === '#/login') {
    window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
  }
}

// =========================================================
// BOOT
// =========================================================
getState();
initChartTooltips();
setupLandingInteractions();
window.addEventListener('hashchange', handleRoute);
onSyncStatus((status, msg) => {
  if (status === 'error' && msg) toast(`Database sync issue: ${msg}`, 'error');
});
document.addEventListener('click', (e) => {
  if (ui.notifOpen && !e.target.closest('.dash-topbar-right')) {
    ui.notifOpen = false;
    const session = getSession();
    if (session && document.body.classList.contains('mode-dashboard')) {
      renderDashboard(session);
    }
  }
});
// Handle OAuth (PKCE ?code=... or implicit #access_token=...), email verification, and password recovery callbacks
function stripAuthParamsFromUrl(targetHash = '#/login') {
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${targetHash}`);
  } catch {
    window.location.hash = targetHash;
  }
}

async function handleAuthCallbackHash() {
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hasCode = searchParams.has('code');
  const hasSearchErr = searchParams.has('error') || searchParams.has('error_description');
  const hasHashToken = hash.includes('access_token=');
  const hasHashErr = hash.includes('error=') || hash.includes('error_description=');

  if (!hasCode && !hasSearchErr && !hasHashToken && !hasHashErr) {
    return false;
  }

  // 1. Check OAuth cancellation / error in either query string or hash fragment
  let errCode = searchParams.get('error') || '';
  let errDesc = searchParams.get('error_description') || '';
  if (!errCode && !errDesc && hasHashErr) {
    const rawErrFrag = hash.slice(hash.lastIndexOf('#') + 1).replace(/^\//, '');
    const ep = new URLSearchParams(rawErrFrag.includes('?') ? rawErrFrag.split('?').pop() : rawErrFrag);
    errCode = ep.get('error') || '';
    errDesc = ep.get('error_description') || '';
  }
  if ((errCode || errDesc) && !hasHashToken && !hasCode) {
    stripAuthParamsFromUrl('#/login');
    const cancelled = errCode === 'access_denied' || /cancel|denied/i.test(errDesc);
    ui.selectedRole = ui.selectedRole || 'patient';
    ui.loginError = cancelled
      ? 'Google sign-in was cancelled. You can try again anytime.'
      : (errDesc || errCode).replace(/\+/g, ' ');
    toast(cancelled ? 'Google sign-in was cancelled.' : ui.loginError, cancelled ? 'warning' : 'error');
    handleRoute();
    window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
    return true;
  }

  // 2. OAuth 2.0 PKCE callback (?code=...)
  if (hasCode) {
    const authCode = searchParams.get('code');
    stripAuthParamsFromUrl('#/login');
    toast('Completing Google sign-in…', 'info');
    const res = await completeOAuthFromCode(authCode, true);
    if (res.ok) {
      const label = ROLE_CONFIG[res.session.role]?.label || res.session.role;
      toast(`Signed in as ${res.session.name} (${label}).`, 'success');
      navigateTo(`#/${res.session.role}/overview`);
      return true;
    }
    ui.selectedRole = 'patient';
    ui.loginError = res.error || 'Could not complete Google sign-in.';
    toast(ui.loginError, 'error');
    handleRoute();
    window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
    return true;
  }

  // 3. Implicit fragment tokens (#access_token=... — supports OAuth fallback, email verification & recovery)
  const rawFrag = hash.slice(hash.lastIndexOf('#') + 1).replace(/^\//, '');
  const params = new URLSearchParams(rawFrag.includes('?') ? rawFrag.split('?').pop() : rawFrag);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const expiresIn = Number(params.get('expires_in') || 3600);
  const type = params.get('type') || '';
  if (!accessToken) return false;

  if (type === 'recovery') {
    stripAuthParamsFromUrl('#/login');
    handleRoute();
    openModal(
      'Set a New Password',
      `
        <form id="set-new-pw-form">
          <div class="field">
            <label for="new-pw-1">New Password (min. 8 characters)</label>
            <input id="new-pw-1" type="password" required minlength="8" />
          </div>
          <div class="field">
            <label for="new-pw-2">Confirm New Password</label>
            <input id="new-pw-2" type="password" required minlength="8" />
          </div>
          <div class="modal-foot">
            <button type="submit" class="btn btn-primary" id="save-new-pw-btn">${icon('check')} Update Password &amp; Sign In</button>
          </div>
        </form>
      `,
      (modal) => {
        modal.querySelector('#set-new-pw-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const p1 = modal.querySelector('#new-pw-1').value;
          const p2 = modal.querySelector('#new-pw-2').value;
          if (p1.length < 8 || p1 !== p2) {
            toast('Passwords must match and be at least 8 characters.', 'error');
            return;
          }
          const btn = modal.querySelector('#save-new-pw-btn');
          btn.disabled = true;
          const uRes = await updatePasswordWithToken(accessToken, p1);
          if (!uRes.ok) {
            btn.disabled = false;
            toast(uRes.error || 'Could not update password.', 'error');
            return;
          }
          const res = await completeSessionFromTokens(accessToken, refreshToken, expiresIn, true);
          closeModal();
          if (res.ok) {
            toast('Password updated! Signed in.', 'success');
            navigateTo(`#/${res.session.role}/overview`);
          } else {
            navigateTo('#/login');
          }
        });
      }
    );
    return true;
  }

  stripAuthParamsFromUrl('#/login');
  const res = await completeSessionFromTokens(accessToken, refreshToken, expiresIn, true);
  if (res.ok) {
    const label = ROLE_CONFIG[res.session.role]?.label || res.session.role;
    const msg = res.session.provider === 'google'
      ? `Signed in as ${res.session.name} (${label}).`
      : `Email verified! Signed in as ${res.session.name}.`;
    toast(msg, 'success');
    navigateTo(`#/${res.session.role}/overview`);
    return true;
  }
  ui.selectedRole = 'patient';
  ui.loginError = res.error || 'Could not complete sign-in.';
  toast(ui.loginError, 'error');
  handleRoute();
  window.setTimeout(() => smoothScrollTo('#login-portal'), 60);
  return true;
}

handleAuthCallbackHash().then((handled) => {
  if (!handled) {
    handleRoute();
    const hadSession = Boolean(getSession());
    ensureFreshSession().then(async (session) => {
      if (!session && hadSession) {
        toast('Your session expired. Please sign in again.', 'warning');
        navigateTo('#/login');
        return;
      }
      if (session?.accessToken) {
        const ok = await hydrateFromSupabase(session);
        if (ok && document.body.classList.contains('mode-dashboard')) {
          renderDashboard(session);
        }
      }
    });
  }
});
