// PULSEGRID — Enterprise Healthcare Analytics Visualization System
// Pure precision SVG charts with custom interactive tooltips, subtle mount
// animations, tabular DM Mono numerals, and Clash Display / DM Sans hierarchy.
// Zero external dependencies; responds strictly to passed real/state datasets.

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const ANALYTICS_PALETTE = {
  navy: '#132638',
  cyan: '#128291',
  purple: '#6b5ca5',
  lime: '#5b8f43',
  amber: '#c47b10',
  crimson: '#c81e3e',
  grid: '#e6ecdf',
  track: '#edf2e6',
  muted: '#5f7068',
};

/**
 * Slim vertical column chart with optional per-item threshold marker & tooltip.
 * Ideal for discrete groups (e.g., blood groups vs minimum stock threshold).
 */
export function renderSlimColumnChart(items, { height = 210, unit = '', thresholdLabel = 'Min' } = {}) {
  if (!items || !items.length) {
    return `<div class="empty-state">No data available.</div>`;
  }
  const W = 540;
  const H = height;
  const padL = 34;
  const padR = 12;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxVal = Math.max(
    1,
    ...items.map((d) => Math.max(Number(d.value) || 0, Number(d.threshold) || 0, Number(d.total) || 0))
  );
  // Round ceiling to a clean multiple for readable gridlines
  const niceMax = Math.ceil(maxVal / 5) * 5 || 5;
  const ticks = [0, 0.5, 1];
  const slot = innerW / items.length;
  const barW = Math.min(20, Math.max(10, slot * 0.34));

  const grid = ticks.map((t) => {
    const y = padT + innerH - t * innerH;
    const val = Math.round(niceMax * t);
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"
            stroke="${t === 0 ? '#cdd7c6' : ANALYTICS_PALETTE.grid}"
            stroke-width="${t === 0 ? '1' : '0.9'}"
            ${t > 0 ? 'stroke-dasharray="3 4"' : ''} />
      <text x="${padL - 9}" y="${y + 3}" text-anchor="end" class="vz-axis-label">${val}</text>
    `;
  }).join('');

  const bars = items.map((d, i) => {
    const val = Math.max(0, Number(d.value) || 0);
    const cx = padL + i * slot + slot / 2;
    const x = cx - barW / 2;
    const hVal = (val / niceMax) * innerH;
    const y = padT + innerH - hVal;
    const color = d.color || ANALYTICS_PALETTE.navy;
    const hasThr = typeof d.threshold === 'number' && d.threshold > 0;
    const thrY = hasThr ? padT + innerH - (d.threshold / niceMax) * innerH : 0;
    const isLow = hasThr && val < d.threshold;
    const tipTitle = d.tipTitle || d.label;
    const tipVal = `${val}${unit}`;
    const tipSub = d.tipSub || (hasThr ? `${thresholdLabel}: ${d.threshold}${unit}${isLow ? ' · Below threshold' : ' · Optimal'}` : '');

    return `
      <g class="vz-bar-group" tabindex="0"
         data-chart-tip="${escAttr(tipTitle)}"
         data-chart-val="${escAttr(tipVal)}"
         data-chart-sub="${escAttr(tipSub)}"
         data-chart-color="${escAttr(color)}">
        <rect x="${padL + i * slot + 2}" y="${padT}" width="${slot - 4}" height="${innerH + 22}" fill="transparent" />
        <rect x="${x}" y="${padT}" width="${barW}" height="${innerH}" rx="2" fill="${ANALYTICS_PALETTE.track}" />
        <rect class="vz-col-rect" x="${x}" y="${y}" width="${barW}" height="${Math.max(val > 0 ? 3 : 0, hVal)}" rx="2"
              fill="${color}" style="animation-delay:${i * 40}ms;transform-origin:${cx}px ${padT + innerH}px;" />
        ${hasThr ? `
          <line x1="${x - 5}" y1="${thrY}" x2="${x + barW + 5}" y2="${thrY}"
                stroke="${ANALYTICS_PALETTE.navy}" stroke-width="1.4" stroke-dasharray="2 2" opacity="0.65" />
        ` : ''}
        <text x="${cx}" y="${Math.max(padT + 9, y - 6)}" text-anchor="middle"
              class="vz-val-label ${isLow ? 'is-low' : ''}">${val}</text>
        <text x="${cx}" y="${H - 12}" text-anchor="middle" class="vz-cat-label">${escAttr(d.label)}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="vz-wrap">
      <svg class="vz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Column analytics chart">
        ${grid}
        ${bars}
      </svg>
    </div>
  `;
}

/**
 * Sophisticated horizontal bar chart for categorical comparisons.
 * Slim precision tracks, tabular counts, share %, hover highlight & tooltips.
 */
export function renderHorizontalBarChart(items, { unit = '', showShare = true } = {}) {
  if (!items || !items.length) {
    return `<div class="empty-state">No data available.</div>`;
  }
  const total = Math.max(1, items.reduce((sum, d) => sum + Math.max(0, Number(d.value) || 0), 0));
  const maxVal = Math.max(1, ...items.map((d) => Math.max(0, Number(d.value) || 0)));

  return `
    <div class="vz-hbar-list" role="list">
      ${items.map((d, i) => {
        const val = Math.max(0, Number(d.value) || 0);
        const pctOfMax = (val / maxVal) * 100;
        const sharePct = Math.round((val / total) * 100);
        const color = d.color || ANALYTICS_PALETTE.navy;
        const sub = d.tipSub || `${sharePct}% of total (${total})`;
        return `
          <div class="vz-hbar-row" role="listitem" tabindex="0"
               data-chart-tip="${escAttr(d.label)}"
               data-chart-val="${escAttr(`${val}${unit}`)}"
               data-chart-sub="${escAttr(sub)}"
               data-chart-color="${escAttr(color)}">
            <div class="vz-hbar-meta">
              <span class="vz-hbar-label">
                <i class="vz-dot" style="background:${color};"></i>
                ${escAttr(d.label)}
              </span>
              <span class="vz-hbar-nums">
                <strong>${val}${unit}</strong>
                ${showShare ? `<span class="vz-hbar-share">${sharePct}%</span>` : ''}
              </span>
            </div>
            <div class="vz-hbar-track">
              <div class="vz-hbar-fill" style="width:${pctOfMax}%;background:${color};animation-delay:${i * 55}ms;"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/**
 * Refined thin-stroke donut chart with central Clash Display KPI and crisp legend.
 */
export function renderThinDonutChart(segments, centerLabel = '', centerSub = '', { size = 152, stroke = 10 } = {}) {
  const total = Math.max(1, segments.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0));
  const r = (size - stroke - 8) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;
  const gap = segments.length > 1 ? 3 : 0;
  let offset = 0;

  const arcs = segments.map((seg, i) => {
    const val = Math.max(0, Number(seg.value) || 0);
    const share = Math.round((val / total) * 100);
    const rawLen = (val / total) * circ;
    const len = Math.max(0, rawLen - gap);
    const color = seg.color || ANALYTICS_PALETTE.navy;
    const html = `
      <circle class="vz-donut-seg" cx="${cx}" cy="${cy}" r="${r}"
              fill="none" stroke="${color}" stroke-width="${stroke}"
              stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}"
              stroke-dashoffset="${(-offset).toFixed(2)}"
              transform="rotate(-90 ${cx} ${cy})"
              tabindex="0"
              data-chart-tip="${escAttr(seg.label)}"
              data-chart-val="${escAttr(`${val} (${share}%)`)}"
              data-chart-sub="${escAttr(seg.tipSub || `Share of ${total} total`)}"
              data-chart-color="${escAttr(color)}"
              style="animation-delay:${i * 70}ms;" />
    `;
    offset += rawLen;
    return html;
  }).join('');

  const legend = segments.map((seg) => {
    const val = Math.max(0, Number(seg.value) || 0);
    const share = Math.round((val / total) * 100);
    return `
      <div class="vz-donut-leg-row" tabindex="0"
           data-chart-tip="${escAttr(seg.label)}"
           data-chart-val="${escAttr(`${val} (${share}%)`)}"
           data-chart-sub="${escAttr(seg.tipSub || `Share of ${total} total`)}"
           data-chart-color="${escAttr(seg.color || ANALYTICS_PALETTE.navy)}">
        <span class="vz-leg-swatch" style="background:${seg.color || ANALYTICS_PALETTE.navy};"></span>
        <span class="vz-leg-label">${escAttr(seg.label)}</span>
        <span class="vz-leg-val">${val}</span>
        <span class="vz-leg-pct">${share}%</span>
      </div>
    `;
  }).join('');

  return `
    <div class="vz-donut-wrap">
      <div class="vz-donut-stage" style="width:${size}px;height:${size}px;">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escAttr(centerSub || 'Distribution chart')}">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ANALYTICS_PALETTE.track}" stroke-width="${stroke}" />
          ${arcs}
        </svg>
        <div class="vz-donut-center">
          <div class="vz-donut-kpi">${escAttr(centerLabel)}</div>
          <div class="vz-donut-sub">${escAttr(centerSub)}</div>
        </div>
      </div>
      <div class="vz-donut-legend">${legend}</div>
    </div>
  `;
}

/**
 * Clean thin-stroke line chart with minimal gridlines, restrained area wash,
 * and interactive hover points displaying delta vs prior reading.
 */
export function renderThinLineChart(points, { color = ANALYTICS_PALETTE.cyan, unit = '', height = 188 } = {}) {
  if (!points || points.length < 2) {
    return `<div class="empty-state">Not enough data points.</div>`;
  }
  const W = 500;
  const H = height;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const iw = W - padL - padR;
  const ih = H - padT - padB;
  const vals = points.map((p) => Number(p.value) || 0);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(4, rawMax - rawMin);
  const yMin = Math.floor(rawMin - span * 0.35);
  const yMax = Math.ceil(rawMax + span * 0.3);
  const yRange = Math.max(1, yMax - yMin);
  const gradId = `vzGrad_${Math.abs(Math.round(rawMax * 17 + rawMin * 31))}`;

  const coords = points.map((p, i) => {
    const val = Number(p.value) || 0;
    const prev = i > 0 ? Number(points[i - 1].value) || 0 : null;
    const delta = prev !== null ? val - prev : null;
    return {
      x: padL + (i / Math.max(1, points.length - 1)) * iw,
      y: padT + ih - ((val - yMin) / yRange) * ih,
      val,
      delta,
      label: p.label,
    };
  });

  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + ih).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + ih).toFixed(1)} Z`;

  const yTicks = [0, 0.5, 1].map((t) => {
    const y = padT + ih - t * ih;
    const v = Math.round(yMin + t * yRange);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"
            stroke="${t === 0 ? '#cdd7c6' : ANALYTICS_PALETTE.grid}"
            stroke-width="${t === 0 ? '1' : '0.85'}"
            ${t > 0 ? 'stroke-dasharray="3 4"' : ''} />
      <text x="${padL - 9}" y="${(y + 3).toFixed(1)}" text-anchor="end" class="vz-axis-label">${v}</text>
    `;
  }).join('');

  const ptsMarkup = coords.map((c) => {
    const deltaTxt = c.delta === null
      ? 'Baseline reading'
      : (c.delta === 0 ? 'No change vs prior' : `${c.delta > 0 ? '+' : ''}${c.delta}${unit} vs prior`);
    return `
      <g class="vz-line-pt" tabindex="0"
         data-chart-tip="${escAttr(c.label)}"
         data-chart-val="${escAttr(`${c.val}${unit}`)}"
         data-chart-sub="${escAttr(deltaTxt)}"
         data-chart-color="${escAttr(color)}">
        <line class="vz-crosshair" x1="${c.x.toFixed(1)}" y1="${padT}" x2="${c.x.toFixed(1)}" y2="${padT + ih}" />
        <circle class="vz-pt-hit" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="16" fill="transparent" />
        <circle class="vz-pt-ring" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.6" fill="#ffffff" stroke="${color}" stroke-width="1.8" />
        <text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="vz-cat-label">${escAttr(c.label)}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="vz-wrap">
      <svg class="vz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend line chart">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.14" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${yTicks}
        <path d="${areaD}" fill="url(#${gradId})" />
        <path class="vz-line-stroke" d="${lineD}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
        ${ptsMarkup}
      </svg>
    </div>
  `;
}

/**
 * Compact inline sparkline for KPI cards (only when real numeric series exist).
 */
export function renderSparklineSvg(values, color = ANALYTICS_PALETTE.cyan, { width = 76, height = 24 } = {}) {
  if (!values || values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const pad = 3;
  const iw = width - pad * 2;
  const ih = height - pad * 2;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * iw;
    const y = pad + ih - ((v - min) / range) * ih;
    return [x, y];
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return `
    <svg class="vz-spark" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.2" fill="${color}" />
    </svg>
  `;
}

/**
 * Compact segmented progress bar for clean percentage distributions.
 */
export function renderSegmentedBar(segments, { showLegend = true } = {}) {
  const total = Math.max(1, segments.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0));
  const bar = segments.map((seg) => {
    const val = Math.max(0, Number(seg.value) || 0);
    if (!val) return '';
    const pct = (val / total) * 100;
    const share = Math.round(pct);
    return `<span class="vz-seg-part" style="width:${pct.toFixed(2)}%;background:${seg.color};"
                  tabindex="0"
                  data-chart-tip="${escAttr(seg.label)}"
                  data-chart-val="${escAttr(`${val} (${share}%)`)}"
                  data-chart-sub="${escAttr(seg.tipSub || `of ${total} total`)}"
                  data-chart-color="${escAttr(seg.color)}"></span>`;
  }).join('');

  const legend = showLegend ? `
    <div class="vz-seg-legend">
      ${segments.map((seg) => {
        const val = Math.max(0, Number(seg.value) || 0);
        const share = Math.round((val / total) * 100);
        return `
          <span class="vz-seg-leg-item">
            <i class="vz-dot" style="background:${seg.color};"></i>
            ${escAttr(seg.label)} <strong>${share}%</strong>
          </span>
        `;
      }).join('')}
    </div>
  ` : '';

  return `<div class="vz-seg-wrap"><div class="vz-seg-track">${bar}</div>${legend}</div>`;
}

/**
 * Single delegated floating tooltip controller for all [data-chart-tip] elements.
 */
let tooltipEl = null;
let boundOnce = false;

export function initChartTooltips() {
  if (boundOnce) return;
  boundOnce = true;

  tooltipEl = document.createElement('div');
  tooltipEl.className = 'vz-tooltip';
  tooltipEl.setAttribute('role', 'tooltip');
  tooltipEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tooltipEl);

  const show = (target, clientX, clientY) => {
    const title = target.getAttribute('data-chart-tip');
    if (!title) return;
    const val = target.getAttribute('data-chart-val') || '';
    const sub = target.getAttribute('data-chart-sub') || '';
    const color = target.getAttribute('data-chart-color') || ANALYTICS_PALETTE.lime;
    tooltipEl.innerHTML = `
      <div class="vz-tip-head"><i class="vz-dot" style="background:${escAttr(color)};"></i><span>${escAttr(title)}</span></div>
      ${val ? `<div class="vz-tip-val">${escAttr(val)}</div>` : ''}
      ${sub ? `<div class="vz-tip-sub">${escAttr(sub)}</div>` : ''}
    `;
    tooltipEl.classList.add('is-open');
    tooltipEl.setAttribute('aria-hidden', 'false');

    const pad = 12;
    const rect = tooltipEl.getBoundingClientRect();
    let x = clientX + 14;
    let y = clientY - rect.height - 12;
    if (x + rect.width > window.innerWidth - pad) x = clientX - rect.width - 14;
    if (y < pad) y = clientY + 16;
    tooltipEl.style.transform = `translate3d(${Math.max(pad, x)}px, ${Math.max(pad, y)}px, 0)`;
  };

  const hide = () => {
    tooltipEl?.classList.remove('is-open');
    tooltipEl?.setAttribute('aria-hidden', 'true');
  };

  document.addEventListener('pointermove', (e) => {
    const target = e.target.closest?.('[data-chart-tip]');
    if (!target) {
      hide();
      return;
    }
    show(target, e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('focusin', (e) => {
    const target = e.target.closest?.('[data-chart-tip]');
    if (!target) return;
    const r = target.getBoundingClientRect();
    show(target, r.left + r.width / 2, r.top);
  });

  document.addEventListener('focusout', (e) => {
    if (e.target.closest?.('[data-chart-tip]')) hide();
  });

  window.addEventListener('scroll', hide, { passive: true });
}
