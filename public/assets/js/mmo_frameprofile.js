/* Lightweight, opt-in frame diagnostics. Press P while playing to start/stop. */
(function () {
  'use strict';

  if (window.CRFrameProfile) return;

  const WINDOW = 180;
  const REPORT_EVERY_MS = 30000;
  const OVERLAY_REFRESH_MS = 250;
  const keys = [
    'frameIntervalMs', 'cpuFrameMs', 'heapDeltaBytes', 'renderCalls', 'triangles',
    'physicsMs', 'collisionMs', 'aiMs', 'entityMs', 'raycastMs', 'uiMs'
  ];
  const samples = Object.create(null);
  const runMax = Object.create(null);
  keys.forEach((key) => { samples[key] = new Float64Array(WINDOW); runMax[key] = NaN; });

  let active = false;
  let frameOpen = false;
  let frameSuppressed = false;
  let frameStart = 0;
  let previousFrameStart = 0;
  let runStart = 0;
  let nextReportAt = REPORT_EVERY_MS;
  let lastHeapBytes = NaN;
  let ringCursor = 0;
  let ringCount = 0;
  let frameNumber = 0;
  let maxHeapRiseBytes = NaN;
  let maxHeapDropBytes = NaN;
  let overlayLastAt = 0;
  let entityStart = 0;
  let collisionStart = 0;
  let raycastDepth = 0;
  let suppressSamplesUntil = 0;
  let reportScheduled = false;
  const queuedReportReasons = [];
  let renderedCalls = 0;
  let renderedTriangles = 0;
  let hasRendered = false;
  const pending = { physicsMs: 0, collisionMs: 0, aiMs: 0, entityMs: 0, raycastMs: 0, uiMs: 0 };
  const current = { physicsMs: 0, collisionMs: 0, aiMs: 0, entityMs: 0, raycastMs: 0, uiMs: 0 };

  function heapBytes() {
    const memory = window.performance && window.performance.memory;
    return memory && Number.isFinite(memory.usedJSHeapSize) ? memory.usedJSHeapSize : NaN;
  }

  function addTime(key, value) {
    if (!Number.isFinite(value)) return;
    if (frameOpen) current[key] += value;
    else if (!frameSuppressed) pending[key] += value;
  }

  function record(key, value) {
    samples[key][ringCursor] = value;
    if (Number.isFinite(value) && (!Number.isFinite(runMax[key]) || value > runMax[key])) runMax[key] = value;
  }

  function rolling(key) {
    let sum = 0, n = 0;
    const start = (ringCursor - ringCount + WINDOW) % WINDOW;
    for (let i = 0; i < ringCount; i++) {
      const value = samples[key][(start + i) % WINDOW];
      if (Number.isFinite(value)) { sum += value; n++; }
    }
    return n ? sum / n : NaN;
  }

  function fmt(value, digits) {
    return Number.isFinite(value) ? value.toFixed(digits === undefined ? 2 : digits) : 'n/a';
  }

  function createOverlay() {
    const node = document.createElement('aside');
    node.id = 'cr-frame-profile';
    node.setAttribute('aria-live', 'off');
    node.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483647;display:none;pointer-events:none;max-width:min(390px,calc(100vw - 16px));padding:10px 12px;border:1px solid rgba(194,166,111,.72);border-radius:5px;background:rgba(7,12,20,.91);box-shadow:0 6px 24px rgba(0,0,0,.48);color:#e8dfca;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-wrap;text-shadow:none;';
    document.body.appendChild(node);
    return node;
  }

  let overlay = null;
  function updateOverlay(now) {
    if (!active || now - overlayLastAt < OVERLAY_REFRESH_MS) return;
    overlayLastAt = now;
    if (!overlay && document.body) overlay = createOverlay();
    if (!overlay) return;
    const heap = rolling('heapDeltaBytes');
    const memoryText = Number.isFinite(heap) ? `${fmt(heap / 1048576, 3)} MB/frame Δ` : 'heap n/a';
    overlay.textContent = [
      'CHRONO-RIFT · FRAME PROFILE  (P to stop)',
      `Frame interval   ${fmt(rolling('frameIntervalMs'))} ms avg / ${fmt(runMax.frameIntervalMs)} max`,
      `JS CPU cost      ${fmt(rolling('cpuFrameMs'))} ms avg / ${fmt(runMax.cpuFrameMs)} max`,
      `JS heap          ${memoryText}`,
      `Render           ${fmt(rolling('renderCalls'), 1)} calls · ${fmt(rolling('triangles'), 0)} tris avg`,
      `Physics / player ${fmt(rolling('physicsMs'))} ms · collision ${fmt(rolling('collisionMs'))} ms`,
      `AI methods       ${fmt(rolling('aiMs'))} ms · entities ${fmt(rolling('entityMs'))} ms`,
      `Raycast / DOM    ${fmt(rolling('raycastMs'))} ms / ${fmt(rolling('uiMs'))} ms`,
      'Averages use the last 180 sampled frames.'
    ].join('\n');
  }

  function makeReport() {
    const heapMean = rolling('heapDeltaBytes');
    let maxHeapRise = NaN, maxHeapDrop = NaN, absSum = 0, absN = 0;
    const start = (ringCursor - ringCount + WINDOW) % WINDOW;
    for (let i = 0; i < ringCount; i++) {
      const value = samples.heapDeltaBytes[(start + i) % WINDOW];
      if (!Number.isFinite(value)) continue;
      absSum += Math.abs(value); absN++;
      if (value > 0 && (!Number.isFinite(maxHeapRise) || value > maxHeapRise)) maxHeapRise = value;
      if (value < 0 && (!Number.isFinite(maxHeapDrop) || value < maxHeapDrop)) maxHeapDrop = value;
    }
    const metrics = {
      frameIntervalMs: { rollingAvgMs: rolling('frameIntervalMs'), worstSinceStartMs: runMax.frameIntervalMs },
      cpuFrameMs: { rollingAvgMs: rolling('cpuFrameMs'), worstSinceStartMs: runMax.cpuFrameMs },
      jsHeapDelta: {
        supported: Number.isFinite(heapMean),
        rollingAvgDeltaMB: Number.isFinite(heapMean) ? heapMean / 1048576 : null,
        rollingAvgAbsoluteDeltaMB: absN ? absSum / absN / 1048576 : null,
        largestRiseSinceStartMB: Number.isFinite(maxHeapRiseBytes) ? maxHeapRiseBytes / 1048576 : null,
        largestDropSinceStartMB: Number.isFinite(maxHeapDropBytes) ? maxHeapDropBytes / 1048576 : null,
        largestRiseInRollingWindowMB: Number.isFinite(maxHeapRise) ? maxHeapRise / 1048576 : null,
        largestDropInRollingWindowMB: Number.isFinite(maxHeapDrop) ? maxHeapDrop / 1048576 : null
      },
      drawCalls: { rollingAvgPerFrame: rolling('renderCalls'), worstSinceStartPerFrame: runMax.renderCalls },
      triangles: { rollingAvgPerFrame: rolling('triangles'), worstSinceStartPerFrame: runMax.triangles },
      physicsUpdatePlayerMs: { rollingAvgMs: rolling('physicsMs'), worstSinceStartMs: runMax.physicsMs },
      collisionAndSeparationMs: { rollingAvgMs: rolling('collisionMs'), worstSinceStartMs: runMax.collisionMs },
      aiMethodsMs: { rollingAvgMs: rolling('aiMs'), worstSinceStartMs: runMax.aiMs },
      entityUpdateInclusiveMs: { rollingAvgMs: rolling('entityMs'), worstSinceStartMs: runMax.entityMs },
      raycastingMs: { rollingAvgMs: rolling('raycastMs'), worstSinceStartMs: runMax.raycastMs },
      domUiUpdateMs: { rollingAvgMs: rolling('uiMs'), worstSinceStartMs: runMax.uiMs }
    };
    return {
      label: 'Chrono-Rift frame profile',
      elapsedSeconds: (performance.now() - runStart) / 1000,
      sampledFrames: frameNumber,
      rollingWindowFrames: ringCount,
      rollingWindowSecondsAtCurrentRate: ringCount && Number.isFinite(rolling('frameIntervalMs'))
        ? (ringCount * rolling('frameIntervalMs')) / 1000 : null,
      heapSource: Number.isFinite(heapMean) ? 'performance.memory.usedJSHeapSize (Chromium)' : 'unsupported in this browser',
      renderStats: 'renderer.info.render sampled after each WebGLRenderer.render call; frame values sum multiple renders',
      metrics
    };
  }

  function logReport(reason) {
    const report = makeReport();
    report.reason = reason;
    // One JSON line is easy to copy from DevTools and avoids a large console.table pause.
    console.log('[Chrono-Rift profiler] REPORT ' + JSON.stringify(report));
  }

  function scheduleReport(reason) {
    queuedReportReasons.push(reason);
    if (reportScheduled) return;
    reportScheduled = true;
    // Keep console serialization/logging out of the frame being measured.
    suppressSamplesUntil = performance.now() + 120;
    window.setTimeout(() => {
      reportScheduled = false;
      const reasons = queuedReportReasons.splice(0, queuedReportReasons.length);
      logReport(reasons.join(' + '));
    }, 0);
  }

  function resetRun() {
    ringCursor = 0; ringCount = 0; frameNumber = 0;
    maxHeapRiseBytes = NaN; maxHeapDropBytes = NaN;
    keys.forEach((key) => { samples[key].fill(NaN); runMax[key] = NaN; });
    Object.keys(pending).forEach((key) => { pending[key] = 0; current[key] = 0; });
    frameSuppressed = false;
    lastHeapBytes = heapBytes();
    previousFrameStart = 0;
    nextReportAt = REPORT_EVERY_MS;
    runStart = performance.now();
  }

  function beginFrame() {
    if (!active) return;
    const now = performance.now();
    frameSuppressed = false;
    if (now < suppressSamplesUntil) { previousFrameStart = 0; frameSuppressed = true; return; }
    suppressSamplesUntil = 0;
    frameOpen = true;
    frameStart = now;
    entityStart = 0; collisionStart = 0;
    renderedCalls = 0; renderedTriangles = 0; hasRendered = false;
    current.physicsMs = pending.physicsMs; pending.physicsMs = 0;
    current.collisionMs = pending.collisionMs; pending.collisionMs = 0;
    current.aiMs = pending.aiMs; pending.aiMs = 0;
    current.entityMs = pending.entityMs; pending.entityMs = 0;
    current.raycastMs = pending.raycastMs; pending.raycastMs = 0;
    current.uiMs = pending.uiMs; pending.uiMs = 0;
    record('frameIntervalMs', previousFrameStart ? now - previousFrameStart : NaN);
    previousFrameStart = now;
    const heap = heapBytes();
    const heapDelta = Number.isFinite(heap) && Number.isFinite(lastHeapBytes) ? heap - lastHeapBytes : NaN;
    record('heapDeltaBytes', heapDelta);
    if (heapDelta > 0 && (!Number.isFinite(maxHeapRiseBytes) || heapDelta > maxHeapRiseBytes)) maxHeapRiseBytes = heapDelta;
    if (heapDelta < 0 && (!Number.isFinite(maxHeapDropBytes) || heapDelta < maxHeapDropBytes)) maxHeapDropBytes = heapDelta;
    lastHeapBytes = heap;
  }

  function endFrame() {
    if (!active || !frameOpen) return;
    const now = performance.now();
    if (entityStart) current.entityMs += now - entityStart;
    if (collisionStart) current.collisionMs += now - collisionStart;
    entityStart = 0; collisionStart = 0;
    record('cpuFrameMs', now - frameStart);
    record('physicsMs', current.physicsMs);
    record('collisionMs', current.collisionMs);
    record('aiMs', current.aiMs);
    record('entityMs', current.entityMs);
    record('raycastMs', current.raycastMs);
    record('uiMs', current.uiMs);
    record('renderCalls', hasRendered ? renderedCalls : NaN);
    record('triangles', hasRendered ? renderedTriangles : NaN);
    ringCursor = (ringCursor + 1) % WINDOW;
    ringCount = Math.min(WINDOW, ringCount + 1);
    frameNumber++;
    frameOpen = false;
    updateOverlay(now);
    const elapsed = now - runStart;
    if (elapsed >= nextReportAt) {
      nextReportAt += REPORT_EVERY_MS;
      scheduleReport('30-second interval');
    }
  }

  function timedMethod(proto, methodName, metricKey) {
    if (!proto || typeof proto[methodName] !== 'function' || proto[methodName]._crProfileWrapped) return;
    const original = proto[methodName];
    const wrapped = function () {
      if (!active) return original.apply(this, arguments);
      const started = performance.now();
      try { return original.apply(this, arguments); }
      finally { addTime(metricKey, performance.now() - started); }
    };
    wrapped._crProfileWrapped = true;
    proto[methodName] = wrapped;
  }

  function wrapRaycast(proto, methodName) {
    if (!proto || typeof proto[methodName] !== 'function' || proto[methodName]._crProfileWrapped) return;
    const original = proto[methodName];
    const wrapped = function () {
      if (!active) return original.apply(this, arguments);
      const outer = raycastDepth === 0;
      const started = outer ? performance.now() : 0;
      raycastDepth++;
      try { return original.apply(this, arguments); }
      finally {
        raycastDepth--;
        if (outer) addTime('raycastMs', performance.now() - started);
      }
    };
    wrapped._crProfileWrapped = true;
    proto[methodName] = wrapped;
  }

  function wrapRendererInstance(renderer) {
    if (!renderer || typeof renderer.render !== 'function' || renderer.render._crProfileWrapped) return;
    const originalRender = renderer.render;
    const wrappedRender = function () {
      if (!active) return originalRender.apply(this, arguments);
      try { return originalRender.apply(this, arguments); }
      finally {
        if (frameOpen && this.info && this.info.render) {
          renderedCalls += this.info.render.calls || 0;
          renderedTriangles += this.info.render.triangles || 0;
          hasRendered = true;
        }
      }
    };
    wrappedRender._crProfileWrapped = true;
    renderer.render = wrappedRender;
  }

  const api = {
    beginEntityPhase() {
      if (active && frameOpen) entityStart = performance.now();
    },
    endEntityPhase() {
      if (active && frameOpen && entityStart) {
        current.entityMs += performance.now() - entityStart;
        entityStart = 0;
      }
    },
    beginCollisionPhase() {
      if (active && frameOpen) collisionStart = performance.now();
    },
    endCollisionPhase() {
      if (active && frameOpen && collisionStart) {
        current.collisionMs += performance.now() - collisionStart;
        collisionStart = 0;
      }
    },
    toggle() {
      if (active) {
        active = false;
        if (overlay) overlay.style.display = 'none';
        scheduleReport('stopped by P key');
        console.info('[Chrono-Rift profiler] stopped. Final report is being written to the console.');
        return;
      }
      resetRun();
      active = true;
      if (!overlay && document.body) overlay = createOverlay();
      if (overlay) overlay.style.display = 'block';
      console.info('[Chrono-Rift profiler] started. Rolling average uses up to the last 180 frames; a report logs every 30 seconds.');
    },
    get active() { return active; }
  };
  window.CRFrameProfile = api;

  function installHooks() {
    if (typeof ChronoRiftCoOpGame !== 'undefined' && ChronoRiftCoOpGame.prototype) {
      const gp = ChronoRiftCoOpGame.prototype;
      if (typeof gp.initThreeScene === 'function' && !gp.initThreeScene._crProfileWrapped) {
        const originalInitThreeScene = gp.initThreeScene;
        const wrappedInitThreeScene = function () {
          try { return originalInitThreeScene.apply(this, arguments); }
          finally { wrapRendererInstance(this.renderer); }
        };
        wrappedInitThreeScene._crProfileWrapped = true;
        gp.initThreeScene = wrappedInitThreeScene;
      }
      timedMethod(gp, 'updatePlayer', 'physicsMs');
      timedMethod(gp, 'resolveObstacleCollisions', 'collisionMs');
      timedMethod(gp, 'updateAICompanions', 'aiMs');
      timedMethod(gp, 'updateMonsters', 'aiMs');
      timedMethod(gp, 'updateHUDAndMinimap', 'uiMs');
      timedMethod(gp, 'updateAAAUI', 'uiMs');
      timedMethod(gp, 'updateStoryTrackerUI', 'uiMs');
      if (typeof gp.animate === 'function' && !gp.animate._crProfileWrapped) {
        const originalAnimate = gp.animate;
        const wrappedAnimate = function () {
          if (!active) return originalAnimate.apply(this, arguments);
          beginFrame();
          try { return originalAnimate.apply(this, arguments); }
          finally { endFrame(); }
        };
        wrappedAnimate._crProfileWrapped = true;
        gp.animate = wrappedAnimate;
      }
    } else {
      console.warn('[Chrono-Rift profiler] Game class was not found; frame and game-method hooks are unavailable.');
    }

    if (window.THREE && THREE.Raycaster) {
      wrapRaycast(THREE.Raycaster.prototype, 'intersectObjects');
      wrapRaycast(THREE.Raycaster.prototype, 'intersectObject');
    }
    if (window.THREE && THREE.Ray) wrapRaycast(THREE.Ray.prototype, 'intersectPlane');
  }

  installHooks();

  window.addEventListener('keydown', (event) => {
    if ((event.key !== 'p' && event.key !== 'P') || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    api.toggle();
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (active && document.hidden) {
      // Background-tab suspension would dominate RAF interval statistics; keep the run
      // active but reset the interval baseline when frames resume.
      previousFrameStart = 0;
    }
  });
})();
