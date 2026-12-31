(() => {
  'use strict';

  const FRAME_COUNT = 450;
  const FRAME_DIR = './frames';
  const FRAME_VERSION = '3';
  const CONCURRENCY = 8;
  const SMOOTHING = 0.22;
  const PIXEL_RATIO_CAP = 2;

  const canvas = document.getElementById('scene');
  const runwayEl = document.getElementById('scroll-runway');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const frames = new Array(FRAME_COUNT).fill(null);
  const loaded = new Uint8Array(FRAME_COUNT);
  const loading = new Uint8Array(FRAME_COUNT);
  const loadQueue = [];
  let activeLoads = 0;

  let targetFrame = 0;
  let currentFrame = 0;
  let lastDrawnIndex = -1;
  let rafId = null;

  let viewWidth = 0;
  let viewHeight = 0;
  let dpr = 1;

  function frameSrc(index) {
    const num = String(index + 1).padStart(5, '0');
    return `${FRAME_DIR}/frame_${num}.jpg?v=${FRAME_VERSION}`;
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_CAP);
    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;

    canvas.width = Math.max(1, Math.round(viewWidth * dpr));
    canvas.height = Math.max(1, Math.round(viewHeight * dpr));
    canvas.style.width = `${viewWidth}px`;
    canvas.style.height = `${viewHeight}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (lastDrawnIndex >= 0) {
      drawImageCover(frames[lastDrawnIndex]);
    } else {
      const idx = findNearestLoaded(Math.round(currentFrame));
      if (idx >= 0) {
        drawImageCover(frames[idx]);
        lastDrawnIndex = idx;
      }
    }
  }

  function drawImageCover(img) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;

    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const scale = Math.max(viewWidth / imgW, viewHeight / imgH);

    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const offsetX = (viewWidth - drawW) * 0.5;
    const offsetY = (viewHeight - drawH) * 0.5;

    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  function findNearestLoaded(index) {
    if (loaded[index]) return index;
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const back = index - offset;
      if (back >= 0 && loaded[back]) return back;
      const fwd = index + offset;
      if (fwd < FRAME_COUNT && loaded[fwd]) return fwd;
    }
    return -1;
  }

  function renderFrame(index) {
    const clamped = Math.max(0, Math.min(FRAME_COUNT - 1, index));
    if (!loaded[clamped]) {
      prioritizeFrame(clamped);
    }
    const drawIdx = findNearestLoaded(clamped);
    if (drawIdx >= 0 && drawIdx !== lastDrawnIndex) {
      drawImageCover(frames[drawIdx]);
      lastDrawnIndex = drawIdx;
    }
  }

  function getScrollProgress() {
    if (!runwayEl) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    }
    const rect = runwayEl.getBoundingClientRect();
    const maxScroll = Math.max(1, runwayEl.offsetHeight - window.innerHeight);
    return Math.max(0, Math.min(1, -rect.top / maxScroll));
  }

  function emitProgress(progress) {
    window.dispatchEvent(new CustomEvent('pulsegrid:progress', { detail: { progress } }));
  }

  function updateTargetFromScroll() {
    const progress = getScrollProgress();
    emitProgress(progress);
    targetFrame = progress * (FRAME_COUNT - 1);
    if (prefersReducedMotion) {
      currentFrame = targetFrame;
      renderFrame(Math.round(currentFrame));
      return;
    }
    ensureLoop();
  }

  function tick() {
    const diff = targetFrame - currentFrame;
    if (Math.abs(diff) < 0.04) {
      currentFrame = targetFrame;
      renderFrame(Math.round(currentFrame));
      rafId = null;
      return;
    }

    currentFrame += diff * SMOOTHING;
    renderFrame(Math.round(currentFrame));
    rafId = window.requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function prioritizeFrame(index) {
    if (index < 0 || index >= FRAME_COUNT || loaded[index] || loading[index]) return;
    const pos = loadQueue.indexOf(index);
    if (pos > 0) {
      loadQueue.splice(pos, 1);
      loadQueue.unshift(index);
    } else if (pos === -1) {
      loadQueue.unshift(index);
    }
    pumpQueue();
  }

  function buildInitialQueue() {
    const seen = new Uint8Array(FRAME_COUNT);
    const push = (i) => {
      if (i >= 0 && i < FRAME_COUNT && !seen[i]) {
        seen[i] = 1;
        loadQueue.push(i);
      }
    };

    push(0);
    push(FRAME_COUNT - 1);
    for (let i = 0; i < FRAME_COUNT; i += 15) push(i);
    for (let i = 0; i < FRAME_COUNT; i += 5) push(i);
    for (let i = 0; i < FRAME_COUNT; i++) push(i);
  }

  function loadFrame(index) {
    if (loaded[index] || loading[index]) return;
    loading[index] = 1;
    activeLoads++;

    const img = new Image();
    img.decoding = 'async';
    img.src = frameSrc(index);

    const finish = (ok) => {
      loading[index] = 0;
      activeLoads--;
      if (ok) {
        frames[index] = img;
        loaded[index] = 1;
        const desired = Math.round(currentFrame);
        if (
          lastDrawnIndex === -1 ||
          index === desired ||
          Math.abs(index - desired) < Math.abs(lastDrawnIndex - desired)
        ) {
          renderFrame(desired);
        }
      }
      pumpQueue();
    };

    img.addEventListener('load', () => finish(true), { once: true });
    img.addEventListener('error', () => finish(false), { once: true });
  }

  function pumpQueue() {
    while (activeLoads < CONCURRENCY && loadQueue.length > 0) {
      const next = loadQueue.shift();
      if (!loaded[next] && !loading[next]) {
        loadFrame(next);
      }
    }
  }

  function init() {
    resizeCanvas();
    targetFrame = getScrollProgress() * (FRAME_COUNT - 1);
    currentFrame = targetFrame;

    buildInitialQueue();
    prioritizeFrame(Math.round(currentFrame));
    pumpQueue();
    emitProgress(getScrollProgress());

    window.addEventListener('scroll', updateTargetFromScroll, { passive: true });
    window.addEventListener('resize', () => {
      resizeCanvas();
      updateTargetFromScroll();
    }, { passive: true });
    window.addEventListener('pulsegrid:refresh-canvas', () => {
      resizeCanvas();
      updateTargetFromScroll();
    });
  }

  init();
})();
