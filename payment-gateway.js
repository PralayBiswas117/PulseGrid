// PULSEGRID — Razorpay-Style Payment Gateway Checkout (Test Mode / Simulated)
// Generates a unique UPI QR code (scannable SVG via qrcode-generator) and
// a unique hosted payment link (#/pay/<invoiceId>) for every invoice.
// NOTE: No real Razorpay charge occurs; live processing requires a real
// Razorpay merchant Key ID, server-side Order API, and webhook verification.

import { esc } from './data.js?v=38';
import { icon } from './ui-icons.js?v=38';

const BANKS = [
  { code: 'HDFC', name: 'HDFC Bank', short: 'HD', color: '#004c8f' },
  { code: 'ICIC', name: 'ICICI Bank', short: 'IC', color: '#b02a30' },
  { code: 'SBIN', name: 'State Bank of India', short: 'SB', color: '#1b4f9c' },
  { code: 'UTIB', name: 'Axis Bank', short: 'AX', color: '#861f41' },
  { code: 'KKBK', name: 'Kotak Mahindra', short: 'KM', color: '#ed1c24' },
  { code: 'YESB', name: 'Yes Bank', short: 'YB', color: '#00518f' },
];

const EXTRA_BANKS = [
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'IndusInd Bank',
  'IDFC FIRST Bank',
  'Federal Bank',
  'Union Bank of India',
];

const WALLETS = [
  { id: 'Paytm', name: 'Paytm Wallet', tag: 'Instant', color: '#00baf2' },
  { id: 'PhonePe', name: 'PhonePe Wallet', tag: 'Fast', color: '#5f259f' },
  { id: 'Amazon Pay', name: 'Amazon Pay', tag: 'Cashback', color: '#ff9900' },
  { id: 'MobiKwik', name: 'MobiKwik', tag: 'UPI + Wallet', color: '#1c77ff' },
];

function shortHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

export function buildPaymentMeta(inv, patient, nonce = 0, orderOverride = '') {
  const cleanInv = String(inv.id || 'INV').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const hash = shortHash(`${inv.id}|${inv.amount}|${inv.date}|${nonce}`);
  const orderId = (nonce === 0 && orderOverride) ? orderOverride : `order_PG${cleanInv.slice(-4)}${hash}`;
  const payRef = (nonce === 0 && orderOverride)
    ? orderOverride.replace(/^order_/i, '')
    : `PG${cleanInv.slice(-4)}${hash}`;
  const note = `${inv.id} ${inv.service || 'Hospital Bill'}`.slice(0, 32);
  const upiUri = `upi://pay?pa=pulsegrid.care@rzp&pn=PULSEGRID%20Hospital&am=${Number(inv.amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}&tr=${encodeURIComponent(payRef)}`;
  const origin = (window.location.origin && window.location.origin !== 'null') ? window.location.origin : '';
  const gatewayLink = `${origin}/#/pay/${encodeURIComponent(inv.id)}?order=${encodeURIComponent(orderId)}`;
  return {
    orderId,
    payRef,
    upiUri,
    gatewayLink,
    patientName: patient?.name || 'Patient',
    patientEmail: patient?.email || '',
    patientPhone: patient?.phone || '',
    merchantVpa: 'pulsegrid.care@rzp',
  };
}

export function renderQrSvg(text, cellSize = 4) {
  if (typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const svg = qr.createSvgTag({ cellSize, margin: 2, scalable: true });
      return svg.replace('<svg ', '<svg class="rzp-qr-svg" aria-label="Scannable UPI QR Code" ');
    } catch {
      // Fallback below
    }
  }
  // Minimal deterministic fallback grid if CDN is offline
  const n = 21;
  let rects = '';
  const h = shortHash(text);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const finder = (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
      const border = finder && (r === 0 || r === 6 || c === 0 || c === 6 || r === n - 1 || r === n - 7 || c === n - 1 || c === n - 7);
      const inner = finder && ((r >= 2 && r <= 4 && c >= 2 && c <= 4) || (r >= 2 && r <= 4 && c >= n - 5 && c <= n - 3) || (r >= n - 5 && r <= n - 3 && c >= 2 && c <= 4));
      const bit = ((r * 31 + c * 17 + h.charCodeAt((r + c) % h.length)) % 3) === 0;
      if (border || inner || (!finder && bit)) {
        rects += `<rect x="${c * 4 + 4}" y="${r * 4 + 4}" width="4" height="4" fill="#0f2544"/>`;
      }
    }
  }
  const size = n * 4 + 8;
  return `<svg class="rzp-qr-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Fallback Payment QR"><rect width="${size}" height="${size}" fill="#ffffff"/>${rects}</svg>`;
}

function detectCardNetwork(digits) {
  if (/^4/.test(digits)) return { label: 'Visa', color: '#1a1f71' };
  if (/^(5[1-5]|2[2-7])/.test(digits)) return { label: 'Mastercard', color: '#eb001b' };
  if (/^(60|65|81|82|508)/.test(digits)) return { label: 'RuPay', color: '#0b5cab' };
  if (/^3[47]/.test(digits)) return { label: 'Amex', color: '#006fcf' };
  return { label: 'Card', color: '#4b5d50' };
}

function formatCardNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

function renderCheckoutMarkup(inv, meta, state, { hosted = false } = {}) {
  const amountStr = Number(inv.amount).toLocaleString('en-IN');
  const mins = String(Math.floor(state.secondsLeft / 60)).padStart(2, '0');
  const secs = String(state.secondsLeft % 60).padStart(2, '0');
  const activeTab = state.tab;

  return `
    <div class="rzp-shell ${hosted ? 'is-hosted' : ''}">
      <div class="rzp-header">
        <div class="rzp-brand-row">
          <div class="rzp-logo-box">PG</div>
          <div>
            <div class="rzp-merchant">PULSEGRID Smart Hospital</div>
            <div class="rzp-order">Order #${esc(meta.orderId)} &bull; ${esc(inv.id)}</div>
          </div>
        </div>
        <div class="rzp-amount-col">
          <span class="rzp-test-badge">TEST MODE</span>
          <div class="rzp-amount">₹${amountStr}</div>
        </div>
      </div>

      <div class="rzp-subbar">
        <span class="rzp-service-txt" title="${esc(inv.service)}">${esc(inv.service)}</span>
        <span class="rzp-secure-txt">${icon('lock')} Razorpay-style Gateway</span>
      </div>

      ${state.phase === 'processing' ? `
        <div class="rzp-state-box">
          <div class="rzp-spinner" aria-hidden="true"></div>
          <h4>${esc(state.procTitle)}</h4>
          <p>${esc(state.procSub)}</p>
        </div>
      ` : state.phase === 'success' ? `
        <div class="rzp-state-box is-success">
          <div class="rzp-success-ring">${icon('check')}</div>
          <h4>Payment Successful (Test Mode)</h4>
          <p>Recorded ₹${amountStr} for invoice <strong>${esc(inv.id)}</strong></p>
          <div class="rzp-receipt-kv">
            <div><span>Transaction ID</span><strong>${esc(state.txnId)}</strong></div>
            <div><span>Order ID</span><strong>${esc(meta.orderId)}</strong></div>
            <div><span>Payment Mode</span><strong>${esc(state.paidMethod)}</strong></div>
            <div><span>Status</span><strong style="color:#26481a;">Paid</strong></div>
          </div>
          <div class="rzp-success-actions">
            ${state.onDownloadAvailable ? `<button type="button" class="btn btn-secondary btn-sm" id="rzp-dl-receipt">${icon('download')} Download Receipt</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" id="rzp-done-btn">${hosted ? 'Back to Payments' : 'Done'}</button>
          </div>
        </div>
      ` : `
        <div class="rzp-body">
          <aside class="rzp-methods" role="tablist" aria-label="Payment Methods">
            <button type="button" class="rzp-method-btn ${activeTab === 'upi' ? 'is-active' : ''}" role="tab" data-rzp-tab="upi">
              <span class="rzp-m-ic">UPI</span>
              <div><strong>UPI / QR</strong><small>GPay, PhonePe, Paytm</small></div>
            </button>
            <button type="button" class="rzp-method-btn ${activeTab === 'card' ? 'is-active' : ''}" role="tab" data-rzp-tab="card">
              <span class="rzp-m-ic">${icon('creditCard')}</span>
              <div><strong>Card</strong><small>Credit &amp; Debit</small></div>
            </button>
            <button type="button" class="rzp-method-btn ${activeTab === 'netbanking' ? 'is-active' : ''}" role="tab" data-rzp-tab="netbanking">
              <span class="rzp-m-ic">NB</span>
              <div><strong>Netbanking</strong><small>All Indian Banks</small></div>
            </button>
            <button type="button" class="rzp-method-btn ${activeTab === 'wallet' ? 'is-active' : ''}" role="tab" data-rzp-tab="wallet">
              <span class="rzp-m-ic">W</span>
              <div><strong>Wallets</strong><small>Paytm, Amazon Pay</small></div>
            </button>
          </aside>

          <section class="rzp-panel">
            ${state.error ? `<div class="rzp-err">${icon('alert')}<span>${esc(state.error)}</span></div>` : ''}

            ${activeTab === 'upi' ? `
              <div class="rzp-qr-grid">
                <div class="rzp-qr-card">
                  <div class="rzp-qr-frame">${renderQrSvg(meta.upiUri, 4)}</div>
                  <div class="rzp-qr-meta">
                    <span class="rzp-qr-timer">QR expires in <strong id="rzp-timer">${mins}:${secs}</strong></span>
                    <button type="button" class="link-btn" id="rzp-refresh-qr" style="font-size:0.73rem;">Refresh QR</button>
                  </div>
                  <div class="rzp-app-pills">
                    <span>GPay</span><span>PhonePe</span><span>Paytm</span><span>BHIM</span>
                  </div>
                </div>
                <div class="rzp-upi-side">
                  <div class="rzp-field">
                    <label for="rzp-upi-id">Pay via UPI ID</label>
                    <input id="rzp-upi-id" type="text" value="${esc(state.upiId)}" placeholder="yourname@okhdfcbank" />
                    <small class="rzp-hint">Merchant VPA: <code>${esc(meta.merchantVpa)}</code></small>
                  </div>
                  <div class="rzp-link-box">
                    <label>Unique Payment Link</label>
                    <div class="rzp-link-row">
                      <input type="text" readonly value="${esc(meta.gatewayLink)}" id="rzp-link-val" />
                      <button type="button" class="mini-btn" id="rzp-copy-link">Copy</button>
                    </div>
                    <div class="rzp-link-actions">
                      ${!hosted ? `<a class="link-btn" href="${esc(meta.gatewayLink)}" id="rzp-open-hosted" style="font-size:0.75rem;">Open Checkout Page &nearr;</a>` : `<span style="font-size:0.73rem;color:#4b5d50;">Hosted checkout active</span>`}
                      <button type="button" class="link-btn" id="rzp-mark-qr-paid" style="font-size:0.75rem;color:#0b5cab;">I scanned QR &rarr;</button>
                    </div>
                  </div>
                </div>
              </div>
            ` : activeTab === 'card' ? `
              <div class="rzp-card-form">
                <div class="rzp-card-top">
                  <span style="font-weight:700;font-size:0.84rem;color:#132219;">Enter Card Details</span>
                  <button type="button" class="link-btn" id="rzp-fill-card" style="font-size:0.74rem;">Fill Test Card</button>
                </div>
                <div class="rzp-field">
                  <label for="rzp-card-num">Card Number</label>
                  <div class="rzp-input-with-badge">
                    <input id="rzp-card-num" type="text" inputmode="numeric" maxlength="19" value="${esc(state.cardNum)}" placeholder="4111 1111 1111 1111" />
                    <span class="rzp-net-badge" id="rzp-card-net">${esc(detectCardNetwork(state.cardNum.replace(/\D/g, '')).label)}</span>
                  </div>
                </div>
                <div class="rzp-field">
                  <label for="rzp-card-name">Cardholder Name</label>
                  <input id="rzp-card-name" type="text" value="${esc(state.cardName)}" placeholder="Name on card" />
                </div>
                <div class="rzp-row-2">
                  <div class="rzp-field">
                    <label for="rzp-card-exp">Expiry (MM/YY)</label>
                    <input id="rzp-card-exp" type="text" inputmode="numeric" maxlength="5" value="${esc(state.cardExp)}" placeholder="12/28" />
                  </div>
                  <div class="rzp-field">
                    <label for="rzp-card-cvv">CVV</label>
                    <input id="rzp-card-cvv" type="password" inputmode="numeric" maxlength="4" value="${esc(state.cardCvv)}" placeholder="123" />
                  </div>
                </div>
              </div>
            ` : activeTab === 'netbanking' ? `
              <div>
                <div class="rzp-section-label">Popular Banks</div>
                <div class="rzp-bank-grid">
                  ${BANKS.map((b) => `
                    <button type="button" class="rzp-bank-tile ${state.bank === b.name ? 'is-selected' : ''}" data-rzp-bank="${esc(b.name)}">
                      <span class="rzp-bank-mon" style="background:${b.color};">${b.short}</span>
                      <span>${esc(b.name)}</span>
                    </button>
                  `).join('')}
                </div>
                <div class="rzp-field" style="margin-top:12px;">
                  <label for="rzp-bank-sel">Select Other Bank</label>
                  <select id="rzp-bank-sel">
                    <option value="">— Choose another bank —</option>
                    ${EXTRA_BANKS.map((name) => `<option value="${esc(name)}" ${state.bank === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
                  </select>
                </div>
              </div>
            ` : `
              <div>
                <div class="rzp-section-label">Select Mobile Wallet</div>
                <div class="rzp-wallet-grid">
                  ${WALLETS.map((w) => `
                    <button type="button" class="rzp-bank-tile ${state.wallet === w.id ? 'is-selected' : ''}" data-rzp-wallet="${esc(w.id)}">
                      <span class="rzp-bank-mon" style="background:${w.color};">${w.id[0]}</span>
                      <div><strong>${esc(w.name)}</strong><small style="display:block;color:#6d7f71;font-size:0.68rem;">${w.tag}</small></div>
                    </button>
                  `).join('')}
                </div>
              </div>
            `}
          </section>
        </div>

        <div class="rzp-footer">
          <div class="rzp-foot-note">Simulated checkout &bull; No real money charged.</div>
          <button type="button" class="rzp-pay-btn" id="rzp-pay-btn">
            Pay ₹${amountStr} securely
          </button>
        </div>
      `}
    </div>
  `;
}

function mountGatewayLogic(container, inv, patient, opts = {}) {
  const { hosted = false, orderOverride = '', toast, onSuccess, onDone, onDownload } = opts;
  const getMeta = () => buildPaymentMeta(inv, patient, state.nonce, orderOverride);
  const state = {
    tab: 'upi',
    nonce: 0,
    secondsLeft: 599,
    upiId: '',
    cardNum: '',
    cardName: patient?.name || '',
    cardExp: '',
    cardCvv: '',
    bank: 'HDFC Bank',
    wallet: 'Paytm',
    phase: 'input', // 'input' | 'processing' | 'success'
    procTitle: '',
    procSub: '',
    txnId: '',
    paidMethod: '',
    error: '',
    onDownloadAvailable: Boolean(onDownload),
  };

  let timerId = null;
  let disposed = false;

  const stopTimer = () => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    timerId = window.setInterval(() => {
      if (disposed || !document.body.contains(container)) {
        stopTimer();
        return;
      }
      state.secondsLeft = Math.max(0, state.secondsLeft - 1);
      const tEl = container.querySelector('#rzp-timer');
      if (tEl) {
        const m = String(Math.floor(state.secondsLeft / 60)).padStart(2, '0');
        const s = String(state.secondsLeft % 60).padStart(2, '0');
        tEl.textContent = `${m}:${s}`;
      }
    }, 1000);
  };

  const runPayment = (methodLabel, subText) => {
    state.error = '';
    state.phase = 'processing';
    state.procTitle = 'Connecting to Razorpay Test Gateway…';
    state.procSub = subText || `Authorizing ₹${Number(inv.amount).toLocaleString('en-IN')} via ${methodLabel}`;
    draw();

    window.setTimeout(() => {
      if (disposed) return;
      state.procTitle = 'Verifying payment signature…';
      state.procSub = `Order #${getMeta().orderId}`;
      draw();
    }, 650);

    window.setTimeout(() => {
      if (disposed) return;
      const txnId = `pay_PG${shortHash(`${inv.id}|${Date.now()}`)}${Math.floor(Math.random() * 89 + 10)}`;
      state.txnId = txnId;
      state.paidMethod = methodLabel;
      state.phase = 'success';
      stopTimer();
      onSuccess?.({ method: methodLabel, txnId, orderId: getMeta().orderId });
      draw();
    }, 1350);
  };

  const draw = () => {
    const meta = getMeta();
    container.innerHTML = renderCheckoutMarkup(inv, meta, state, { hosted });

    if (state.phase === 'success') {
      container.querySelector('#rzp-dl-receipt')?.addEventListener('click', () => onDownload?.(inv));
      container.querySelector('#rzp-done-btn')?.addEventListener('click', () => {
        disposed = true;
        stopTimer();
        onDone?.();
      });
      return;
    }
    if (state.phase === 'processing') return;

    container.querySelectorAll('[data-rzp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-rzp-tab');
        state.error = '';
        draw();
      });
    });

    container.querySelector('#rzp-refresh-qr')?.addEventListener('click', () => {
      state.nonce += 1;
      state.secondsLeft = 599;
      toast?.('Generated a fresh payment QR & order reference.', 'info');
      draw();
    });

    container.querySelector('#rzp-copy-link')?.addEventListener('click', async () => {
      const linkVal = meta.gatewayLink;
      try {
        await navigator.clipboard.writeText(linkVal);
        toast?.('Payment link copied to clipboard!', 'success');
      } catch {
        const inp = container.querySelector('#rzp-link-val');
        inp?.select();
        toast?.('Select & copy the link above.', 'info');
      }
    });

    container.querySelector('#rzp-open-hosted')?.addEventListener('click', (e) => {
      e.preventDefault();
      disposed = true;
      stopTimer();
      onDone?.(false);
      window.location.hash = `#/pay/${encodeURIComponent(inv.id)}?order=${encodeURIComponent(meta.orderId)}`;
    });

    container.querySelector('#rzp-upi-id')?.addEventListener('input', (e) => {
      state.upiId = e.target.value;
    });

    container.querySelector('#rzp-mark-qr-paid')?.addEventListener('click', () => {
      runPayment(`Razorpay • UPI QR (${meta.payRef})`, 'Confirming simulated UPI QR scan…');
    });

    container.querySelector('#rzp-fill-card')?.addEventListener('click', () => {
      state.cardNum = '4111 1111 1111 1111';
      state.cardName = patient?.name || 'Ananya Sharma';
      state.cardExp = '12/28';
      state.cardCvv = '123';
      state.error = '';
      draw();
    });

    container.querySelector('#rzp-card-num')?.addEventListener('input', (e) => {
      const formatted = formatCardNumber(e.target.value);
      state.cardNum = formatted;
      e.target.value = formatted;
      const net = detectCardNetwork(formatted.replace(/\D/g, ''));
      const nb = container.querySelector('#rzp-card-net');
      if (nb) {
        nb.textContent = net.label;
        nb.style.color = net.color;
      }
    });
    container.querySelector('#rzp-card-name')?.addEventListener('input', (e) => { state.cardName = e.target.value; });
    container.querySelector('#rzp-card-exp')?.addEventListener('input', (e) => {
      const f = formatExpiry(e.target.value);
      state.cardExp = f;
      e.target.value = f;
    });
    container.querySelector('#rzp-card-cvv')?.addEventListener('input', (e) => {
      state.cardCvv = e.target.value.replace(/\D/g, '').slice(0, 4);
      e.target.value = state.cardCvv;
    });

    container.querySelectorAll('[data-rzp-bank]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bank = btn.getAttribute('data-rzp-bank');
        state.error = '';
        draw();
      });
    });
    container.querySelector('#rzp-bank-sel')?.addEventListener('change', (e) => {
      if (e.target.value) {
        state.bank = e.target.value;
        state.error = '';
        draw();
      }
    });

    container.querySelectorAll('[data-rzp-wallet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wallet = btn.getAttribute('data-rzp-wallet');
        state.error = '';
        draw();
      });
    });

    container.querySelector('#rzp-pay-btn')?.addEventListener('click', () => {
      if (state.tab === 'upi') {
        const upi = state.upiId.trim();
        if (upi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upi)) {
          state.error = 'Enter a valid UPI ID (e.g., name@okhdfcbank) or click "I scanned QR".';
          draw();
          return;
        }
        const label = upi ? `Razorpay • UPI (${upi})` : `Razorpay • UPI QR (${meta.payRef})`;
        runPayment(label, upi ? `Sending collect request to ${upi}…` : 'Verifying UPI QR payment…');
        return;
      }
      if (state.tab === 'card') {
        const digits = state.cardNum.replace(/\D/g, '');
        if (digits.length < 12) {
          state.error = 'Enter a valid card number (or click "Fill Test Card").';
          draw();
          return;
        }
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(state.cardExp)) {
          state.error = 'Enter expiry as MM/YY.';
          draw();
          return;
        }
        if (state.cardCvv.length < 3) {
          state.error = 'Enter a valid 3 or 4 digit CVV.';
          draw();
          return;
        }
        const net = detectCardNetwork(digits).label;
        runPayment(`Razorpay • ${net} (•••• ${digits.slice(-4)})`, `Authenticating ${net} card with issuing bank…`);
        return;
      }
      if (state.tab === 'netbanking') {
        if (!state.bank) {
          state.error = 'Please choose your bank to proceed.';
          draw();
          return;
        }
        runPayment(`Razorpay • Netbanking (${state.bank})`, `Redirecting to ${state.bank} netbanking (simulated)…`);
        return;
      }
      runPayment(`Razorpay • ${state.wallet}`, `Authorizing ${state.wallet} balance (simulated)…`);
    });
  };

  draw();
  startTimer();
  return () => {
    disposed = true;
    stopTimer();
  };
}

export function openPaymentGatewayModal(inv, patient, openModal, closeModal, handlers) {
  const { toast, onSuccess, onDownload } = handlers;
  openModal(
    `Secure Checkout — ${inv.id}`,
    `<div id="rzp-modal-host"></div>`,
    (modalRoot) => {
      modalRoot.querySelector('.modal-card')?.classList.add('is-rzp-modal');
      const host = modalRoot.querySelector('#rzp-modal-host');
      const cleanup = mountGatewayLogic(host, inv, patient, {
        hosted: false,
        toast,
        onSuccess,
        onDownload,
        onDone: () => {
          cleanup();
          closeModal();
        },
      });
    }
  );
}

export function renderHostedPaymentPage(appEl, inv, patient, handlers) {
  const { orderOverride = '', toast, onSuccess, onBack, onDownload } = handlers;
  appEl.innerHTML = `
    <div class="rzp-hosted-page">
      <div class="rzp-hosted-topbar">
        <button type="button" class="btn btn-secondary btn-sm" id="rzp-hosted-back">${icon('arrowLeft')} Back to Payments</button>
        <span class="rzp-hosted-note">PULSEGRID Hosted Payment Link &bull; Test Mode</span>
      </div>
      <div id="rzp-hosted-host"></div>
    </div>
  `;
  appEl.querySelector('#rzp-hosted-back')?.addEventListener('click', () => onBack?.());
  const host = appEl.querySelector('#rzp-hosted-host');
  mountGatewayLogic(host, inv, patient, {
    hosted: true,
    orderOverride,
    toast,
    onSuccess,
    onDownload,
    onDone: () => onBack?.(),
  });
}
