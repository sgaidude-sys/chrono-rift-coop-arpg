/* =============================================================================
 * Chrono-Rift  -  SMOOTH FIRST SIGHT
 *
 *  A monster, effect or prop that has never been on screen needs its shader linked and
 *  its textures sent to the GPU. three r128 does both inside the frame, which froze the
 *  game for 60-300 ms each time. The renderer (tools/build_three_prelink.js) can now let
 *  a new object wait a few frames instead; this file says when that is allowed: only for
 *  the live world's own camera, only while the player is actually playing. Loading
 *  screens, films, portraits and full-screen passes prepare everything up front as before.
 *  ?smooth=0 restores the old behaviour.   window.CR_SMOOTH shows the counters.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || new URLSearchParams(location.search).get('smooth') === '0') return;
  // Bone numbers arrive as small integers. D3D cannot read those as the float attribute r128
  // declares, so the driver rebuilt the vertex shader at the first draw of every rigged model
  // (about 70 ms each, on the GPU's main thread). As floats they match what was linked.
  const BG = THREE.BufferGeometry.prototype, set = BG.setAttribute, made = new WeakMap();
  BG.setAttribute = function (name, a) {
    if (name === 'skinIndex' && a && !((a.isInterleavedBufferAttribute ? a.data.array : a.array) instanceof Float32Array)) {
      let f = made.get(a);
      if (!f) {
        const n = a.count, k = a.itemSize, out = new Float32Array(n * k);
        if (!a.isInterleavedBufferAttribute) out.set(a.array.subarray(0, n * k));
        else for (let i = 0; i < n; i++) { const o = i * a.data.stride + a.offset; for (let j = 0; j < k; j++) out[i * k + j] = a.data.array[o + j]; }
        f = new THREE.BufferAttribute(out, k); f.name = a.name; made.set(a, f);
      }
      a = f;
    }
    return set.call(this, name, a);
  };
  const GP = ChronoRiftCoOpGame.prototype, S = window.CR_SMOOTH = { stats: null, live: false };
  function hook(g) {
    const r = g.renderer;
    if (!r || !r.linkReady || r._crSmooth) return;
    r._crSmooth = true; S.stats = r.linkStats;
    const draw = r.render;
    const wrapped = function (scene, camera) {
      const was = r.linkLater;
      r.linkLater = S.live && scene === g.scene && camera === g.camera;
      try { return draw.apply(this, arguments); } finally { r.linkLater = was; }
    };
    wrapped._crProfileWrapped = draw._crProfileWrapped;
    r.render = wrapped;
  }
  // The browser builds its own drawing programs the first time a glow, a gradient title or a masked
  // panel is painted (50-130 ms each, once per computer). Paint one of each under a loading screen.
  const LOOKS = ['text-shadow:0 1px 3px #000,0 1px 8px #000', 'text-shadow:0 0 18px #fc6,0 2px 4px #000', 'text-shadow:0 0 40px #8cf', 'filter:drop-shadow(0 2px 6px #000)', 'filter:brightness(1.4) saturate(1.2)', 'filter:grayscale(1)', 'filter:blur(6px)',
    'background:linear-gradient(90deg,transparent,#000a 20%,#000a 80%,transparent)', 'background:radial-gradient(circle,#fc6,transparent 70%)', 'background:linear-gradient(#ffe9b0,#c8923a);-webkit-background-clip:text;color:transparent',
    'background:conic-gradient(#fc6 40%,#0004 0);border-radius:50%', 'box-shadow:0 0 24px #fc6,inset 0 0 18px #000;border-radius:14px', 'border:1px solid #fc68;border-radius:9px;box-shadow:0 8px 30px #000a', 'backdrop-filter:blur(8px);background:#0008;border-radius:12px',
    '-webkit-mask:linear-gradient(90deg,transparent,#000 30%,transparent);background:#fc6', 'mix-blend-mode:screen;background:radial-gradient(circle,#fff,transparent)', 'opacity:.5;transform:rotate(3deg);background:#123;border-radius:6px', 'font-size:76px;letter-spacing:.2em;text-shadow:0 0 30px #fc6'];
  let warmed = false;
  function warmPage() {
    if (warmed || !document.body.classList.contains('cr-veiled')) return; warmed = true;
    const d = document.createElement('div'); d.id = 'cr-warm'; d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:1;opacity:.02;overflow:hidden;contain:strict';
    d.innerHTML = LOOKS.map((c, i) => `<div style="position:absolute;left:${(i % 6) * 16}vw;top:${Math.floor(i / 6) * 30}vh;width:15vw;height:20vh;font:700 22px serif;color:#fff;${c}">Rift</div><div style="position:absolute;will-change:transform;left:${(i % 6) * 16 + 4}vw;top:${Math.floor(i / 6) * 30 + 8}vh;width:9vw;height:12vh;font:500 15px sans-serif;color:#fff;transform:scale(${1 + i * .07});${c}">Signal</div>`).join('');
    document.body.appendChild(d); setTimeout(() => d.remove(), 900);
  }
  const orig = GP.renderFrame;
  GP.renderFrame = function () {
    hook(this); if (!warmed) warmPage();
    if (S.stats) { S.stats.frame++; S.stats.spent = 0; S.stats.made = 0; }
    // The sky and the ground never wait: a short stop is better than a black world.
    if (this.skyDome) this.skyDome._lkAt = -1e9;
    if (this.groundMesh) { this.groundMesh._lkAt = -1e9; for (const c of this.groundMesh.children) c._lkAt = -1e9; }
    S.live = !!(this.isInWorld && !document.body.classList.contains('cr-veiled') && !document.body.classList.contains('cr-title-on'));
    try { return orig.apply(this, arguments); } finally { S.live = false; }
  };
})();
