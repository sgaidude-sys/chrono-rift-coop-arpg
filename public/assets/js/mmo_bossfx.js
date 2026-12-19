/* =============================================================================
 * Chrono-Rift — giant-boss VFX (prototype) + the VFX lab (?vfxlab)
 *
 *  Boss moves are timelines: a ground warning that fills up, a wind-up, the impact and the
 *  aftermath. They are built from the skill-VFX kit (mmo_skillvfx.js: flash, shock, sparks,
 *  ground lights, camera kick) plus three boss-scale pieces made here:
 *    • warning decal  — red line / circle on the ground that fills toward the moment of impact
 *    • fire sheet     — a flame curtain + burning ground strip whose front sweeps along a line
 *    • scorch         — charred strip with glowing cracks that cools over a few seconds
 *  Everything is pooled, follows the terrain, and has a lighter phone tier (fewer embers,
 *  one ground light, no shockwave).
 *
 *  First move: Ignaroth's DIVE BURN. The real fight would call bfxDiveBurn(from, dir, opts)
 *  from the boss AI on every client (the host sends "move + start point + direction"), so the
 *  effect never has to be synced frame by frame.
 *
 *  ?vfxlab adds a small panel: play once / loop, warning time, length, speed and Full / Phone
 *  quality. The line is laid across the screen through the hero, so you can practise the dodge.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const LAB = new URLSearchParams(location.search).has('vfxlab');
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }';
  const TU = window.TERRAIN_UNIFORMS || {};
  const NOISE = `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < FBM_N; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

  // phones / low quality: the noise in the fire and scorch shaders runs 2 octaves instead of 4 (half the
  // per-pixel work on the biggest transparent surfaces); decided once, so each shader compiles once
  const LITE = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
  function mat(vs, fs, uniforms, key, opts) {
    const m = new THREE.ShaderMaterial({
      defines: { FBM_N: LITE ? 2 : 4 },
      uniforms: Object.assign({}, TU, uniforms), vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: opts && opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    m.userData.noTerrain = true;                          // these shaders sit on the terrain themselves
    m.customProgramCacheKey = () => 'cr-bossfx-' + key + (LITE ? '-lite' : '');
    return m;
  }

  // ---- ground decals (warning + scorch): unit strip, x -0.5..0.5 across, z 0..1 along ----
  const DECAL_V = `
    ${TERR}
    uniform float uLift;
    varying vec2 vL; varying vec2 vW;
    void main() {
      vL = vec2(position.x, position.z);
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += terrainHeightAt(w.xz) + uLift;               // warnings ride above the grass tips, scorch hugs the ground
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // uShape 0 = line, 1 = circle (vL in -0.5..0.5 both axes, radius 0.5)
  const WARN_F = `
    uniform float uFill; uniform float uAlpha; uniform float uTime; uniform float uShape; uniform vec2 uSize; uniform vec3 uColor;
    varying vec2 vL;
    void main() {
      float edge, front, grain = 0.0;
      if (uShape < 0.5) {
        vec2 m = vec2((.5-abs(vL.x))*uSize.x,min(vL.y,1.0-vL.y)*uSize.y);
        edge = 1.0-smoothstep(.055,.19,min(m.x,m.y));
        front = (uFill-vL.y)*uSize.y;
        // Broken ember seams point down the flight path. Keep the hero visible.
        float phase = vL.y*uSize.y*.38 + abs(vL.x)*uSize.x*.31 - uTime*1.26;
        float seam = abs(fract(phase)-.5);
        grain = (1.0-smoothstep(.024,.071,seam)) * smoothstep(.04,.35,abs(vL.x));
      } else {
        float r = length(vL)*2.0;
        if (r > 1.0) discard;
        edge = 1.0-smoothstep(.055,.19,(1.0-r)*uSize.x*.5);
        front = (uFill-r)*uSize.x*.5;
      }
      float crest = 1.0-smoothstep(.05,.36,abs(front));
      float hot = smoothstep(.74,1.0,uFill);
      float heat = smoothstep(-.04,.10,front);
      float a = min(.97,.24+.17*heat+.13*hot+.72*edge+.28*grain+.58*crest);
      vec3 c = uColor*(.68+.36*heat+.23*hot) + vec3(1.,.55,.17)*(.47*grain+.93*edge+1.24*crest);
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(a * uAlpha, 0.0, 1.0));
    }`;
  const SCORCH_F = `
    ${NOISE}
    uniform float uAge; uniform float uAlpha; uniform vec2 uSize; uniform float uSeed;
    varying vec2 vL; varying vec2 vW;
    void main() {
      float across = abs(vL.x) * 2.0;
      float n = fbm(vW * 0.35 + uSeed);
      float shape = smoothstep(1.0, 0.55, across + (n - 0.5) * 0.7) * smoothstep(0.0, 0.04, vL.y) * smoothstep(1.0, 0.96, vL.y);
      if (shape < 0.01) discard;
      float cracks = smoothstep(0.035, 0.0, abs(fbm(vW * 0.9 + uSeed * 3.0) - 0.5));
      float heat = exp(-uAge * 0.52);                       // the glow cools first, the char stays
      vec3 glow = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.82, 0.34), cracks) * (cracks * 1.9 + 0.3) * heat;
      vec3 c = vec3(0.07, 0.04, 0.03) + glow;
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(shape * uAlpha * (0.88 + 0.12 * heat), 0.0, 1.0));
    }`;

  // ---- fire sheet: vertical curtain (aG = 0) + burning ground strip (aG = 1) ----
  const FIRE_V = `
    ${TERR}
    uniform float uTime; uniform float uH;
    attribute vec2 aUV; attribute float aG;
    varying vec2 vUV; varying float vG; varying vec2 vW;
    void main() {
      vUV = aUV; vG = aG;
      vec3 p = position;
      // the curtain sways and licks upward
      float sway = sin(aUV.x * 23.0 + uTime * 5.0) * 0.35 + sin(aUV.x * 61.0 - uTime * 8.0) * 0.15;
      p.x += sway * aUV.y * (1.0 - aG) * 0.08;
      vec4 w = modelMatrix * vec4(p, 1.0);
      w.y += terrainHeightAt(w.xz) + aG * 0.12;
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // solid flame tongues (normal blending): additive fire washes out on bright daytime grass
  const FIRE_F = `
    ${NOISE}
    uniform float uTime; uniform float uFront; uniform float uFade; uniform float uLen; uniform float uSeed; uniform float uBoost;
    varying vec2 vUV; varying float vG; varying vec2 vW;
    void main() {
      float u = vUV.x;
      if (u > uFront) discard;
      float behind = (uFront - u) * uLen;                 // metres behind the advancing front
      float fresh = exp(-behind * 0.05);
      float heat, a;
      if (vG < 0.5) {
        float v = vUV.y;
        float n = fbm(vec2(u * uLen * 0.55 + uSeed, v * 2.6 - uTime * 3.4));
        float n2 = vn(vec2(u * uLen * 1.7 + uSeed * 2.0, v * 5.0 - uTime * 6.0));
        float tall = 0.35 + 0.6 * fresh;                  // tallest right behind the front, sinking as it burns
        float body = tall - v + (n - 0.5) * 0.75 + (n2 - 0.5) * 0.2;
        a = smoothstep(0.0, 0.12, body) * smoothstep(0.0, 0.05, v);
        heat = clamp(body * 2.2, 0.0, 1.0);
      } else {
        float across = abs(vUV.y - 0.5) * 2.0;
        float n = fbm(vW * 0.6 + vec2(0.0, -uTime * 1.6) + uSeed);
        float body = 1.0 - across + (n - 0.5) * 0.9;
        a = smoothstep(0.1, 0.4, body) * 0.85;
        heat = clamp(body * 0.9, 0.0, 1.0) * (0.6 + 0.4 * n);
      }
      a *= smoothstep(0.0, 0.015, u) * uFade;
      heat = clamp(heat + smoothstep(2.5, 0.0, behind) * 0.5 * uBoost, 0.0, 1.0);   // hotter lip at the front
      if (a < 0.02) discard;
      vec3 c = mix(vec3(0.55, 0.05, 0.02), vec3(1.0, 0.36, 0.05), smoothstep(0.0, 0.55, heat));
      c = mix(c, vec3(1.25, 0.95, 0.5), smoothstep(0.55, 1.0, heat));       // yellow-white core just catches the bloom
      gl_FragColor = vec4(c, a);
    }`;

  function stripGeo(segs) {                               // flat strip in xz: x -0.5..0.5, z 0..1
    const g = new THREE.PlaneGeometry(1, 1, 4, segs);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5);
    return g;
  }
  function fireGeo(segs) {
    const P = [], UV = [], G = [], I = [];
    const add = (x, y, z, u, v, g) => { P.push(x, y, z); UV.push(u, v); G.push(g); return P.length / 3 - 1; };
    // curtain: x = 0, y 0..1, z 0..1 (2 rows)
    const rows = 3, base0 = 0;
    for (let i = 0; i <= segs; i++) for (let r = 0; r <= rows; r++) add(0, r / rows, i / segs, i / segs, r / rows, 0);
    for (let i = 0; i < segs; i++) for (let r = 0; r < rows; r++) {
      const a = base0 + i * (rows + 1) + r, b = a + rows + 1;
      I.push(a, b, a + 1, a + 1, b, b + 1);
    }
    // ground strip: y = 0, x -0.5..0.5 (stored in position.x, height handled in the shader)
    const base1 = P.length / 3;
    for (let i = 0; i <= segs; i++) for (let k = 0; k <= 2; k++) add(k / 2 - 0.5, 0, i / segs, i / segs, k / 2, 1);
    for (let i = 0; i < segs; i++) for (let k = 0; k < 2; k++) {
      const a = base1 + i * 3 + k, b = a + 3;
      I.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 1));
    g.setIndex(I);
    return g;
  }
  // one mesh: scale.y = curtain height, scale.x = ground strip width (the curtain sits at x = 0)

  // stand-in dragon (until the Tripo model is ready): body, neck, head, two wings, tail
  function proxyWyrm() {
    const g = new THREE.Group();
    const M = new THREE.MeshStandardMaterial({ color: 0x3a140b, roughness: 0.75, emissive: 0xff4a12, emissiveIntensity: 0.05 });
    const W = new THREE.MeshStandardMaterial({ color: 0x4e1a0e, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xff3a10, emissiveIntensity: 0.04 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), M); body.scale.set(2.2, 1.8, 5); g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 4.5, 10), M); neck.rotation.x = Math.PI / 2 - 0.5; neck.position.set(0, 1.4, 5.6); g.add(neck);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), M); head.rotation.x = Math.PI / 2; head.position.set(0, 2.4, 8.6); g.add(head);
    const jaw = new THREE.Object3D(); jaw.position.set(0, 2.2, 10.2); g.add(jaw); g.userData.jaw = jaw;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.9, 9, 8), M); tail.rotation.x = -Math.PI / 2; tail.position.set(0, -0.2, -9); g.add(tail);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, -2.5, 10.5, 0.6, -4, 10.5, 0.6, -4, 7, 0.2, 1.5, 0, 0, 2], 3));
    wingGeo.computeVertexNormals();
    const wl = new THREE.Mesh(wingGeo, W); wl.position.set(1.2, 0.8, 0.5);
    const wr = new THREE.Mesh(wingGeo, W); wr.scale.x = -1; wr.position.set(-1.2, 0.8, 0.5);
    g.add(wl, wr); g.userData.wings = [wl, wr];
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    g.visible = false;
    return g;
  }

  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const orig = { updateMMOWorld: GP.updateMMOWorld, initMMOWorld: GP.initMMOWorld };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.apply(this, arguments);
      try { this.initBossFx(); } catch (e) { console.warn('[BossFX] init failed', e); }
    },

    initBossFx() {
      if (this._bfx) return;
      const S = this.scene;
      const B = this._bfx = { t: 0, warns: [], scorches: [], fires: [], moves: [], wyrm: null };
      const line = stripGeo(48), disc = new THREE.PlaneGeometry(1, 1, 24, 24); disc.rotateX(-Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const u = { uFill: { value: 0 }, uAlpha: { value: 0 }, uTime: { value: 0 }, uShape: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color(0xff2414) }, uLift: { value: 0.55 } };
        const m = new THREE.Mesh(line, mat(DECAL_V, WARN_F, u, 'warn'));
        m.frustumCulled = false; m.visible = false; m.renderOrder = 11; S.add(m);
        B.warns.push({ m, line, disc, t: 0, dur: 1, hold: 0 });
      }
      for (let i = 0; i < 3; i++) {
        const u = { uAge: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uSeed: { value: 0 }, uLift: { value: 0.42 } };
        const m = new THREE.Mesh(line, mat(DECAL_V, SCORCH_F, u, 'scorch'));
        m.frustumCulled = false; m.visible = false; m.renderOrder = 10; S.add(m);
        B.scorches.push({ m, t: 0, life: 7 });
      }
      const fg = fireGeo(64);
      for (let i = 0; i < 2; i++) {
        const u = { uTime: { value: 0 }, uFront: { value: 0 }, uFade: { value: 1 }, uLen: { value: 30 }, uSeed: { value: 0 }, uH: { value: 5 }, uBoost: { value: 1 } };
        const m = new THREE.Mesh(fg, mat(FIRE_V, FIRE_F, u, 'fire'));
        m.frustumCulled = false; m.visible = false; m.renderOrder = 14; S.add(m);
        B.fires.push({ m, t: 0, sweep: 1, linger: 1.2, fade: 0.6 });
      }
      if (LAB) { B.wyrm = proxyWyrm(); S.add(B.wyrm); this.buildVfxLab(); }
      // 3) compile the three boss shaders now (behind the loading screen), not at the first Dive Burn:
      // on a phone a first-use compile is a visible freeze in the middle of the fight
      this._bfxWarm = setTimeout(() => this.bfxPrewarm(), 1200);
    },

    bfxPrewarm() {
      const B = this._bfx, r = this.renderer;
      if (!B || !r || B.warmed) return;
      // a new player is on the hero picker: compiling now would freeze the cards for a moment (a second or
      // more on phones). Wait for the tap: "Entering Ashenvale…" is a wait for the hero model anyway
      if (window.CR_PICKING && !window.CR_PICK_CLS && window.CR_PICKED && !B.warmWait) {
        B.warmWait = true;
        window.CR_PICKED.then(() => setTimeout(() => this.bfxPrewarm(), 60));
        return;
      }
      B.warmed = true;
      // The pending Cove pass collects these materials with the real lights.
      // A competing empty-scene compile forces three unnecessary driver waits.
      if (!this._cvPending) try {
        const tmp = new THREE.Scene();
        [B.warns[0].m, B.scorches[0].m, B.fires[0].m].forEach((src) => { const mm = new THREE.Mesh(src.geometry, src.material); mm.frustumCulled = false; tmp.add(mm); });
        const t0 = performance.now();
        if (r.compileAsync) r.compileAsync(tmp, this.camera).catch(() => {}); else r.compile(tmp, this.camera);
        B.warmMs = Math.round(performance.now() - t0);
      } catch (e) { /* compiles on first use instead */ }
      // the game's own effects (sparks, slashes, shockwaves, explosions) are compiled from the title screen,
      // which the portal opening skips: compile them here too, still behind the loading screen
      try { if (this.prewarmShaders && !this._prewarmed) this.prewarmShaders(); } catch (e) { /* first use instead */ }
    },

    bfxLite() { return this._bfxLite != null ? this._bfxLite : (isTouch || this.gfxQuality === 'low' || !!this._ultraLow); },

    // ground warning: shape 'line' (from, dir, len, width) or 'circle' (center, radius); fills over dur
    bfxWarn(shape, pos, dir, len, width, dur) {
      const B = this._bfx; if (!B) return null;
      const w = B.warns.find((x) => !x.m.visible) || B.warns[0];
      const u = w.m.material.uniforms;
      if (shape === 'circle') {
        w.m.geometry = w.disc; w.m.position.set(pos.x, 0, pos.z); w.m.rotation.set(0, 0, 0);
        w.m.scale.set(len * 2, 1, len * 2); u.uShape.value = 1; u.uSize.value.set(len * 2, len * 2);
      } else {
        w.m.geometry = w.line; w.m.position.set(pos.x, 0, pos.z); w.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
        w.m.scale.set(width, 1, len); u.uShape.value = 0; u.uSize.value.set(width, len);
      }
      w.t = 0; w.dur = dur; w.hold = 0.15; w.m.visible = true; u.uFill.value = 0; u.uAlpha.value = 0;
      return w;
    },

    bfxScorch(from, dir, len, width) {
      const B = this._bfx; if (!B) return;
      const s = B.scorches.find((x) => !x.m.visible) || B.scorches.reduce((a, b) => (a.t > b.t ? a : b));
      s.m.position.set(from.x, 0, from.z); s.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); s.m.scale.set(width, 1, len);
      const u = s.m.material.uniforms; u.uSize.value.set(width, len); u.uSeed.value = Math.random() * 50; u.uAge.value = 0; u.uAlpha.value = 1;
      s.t = 0; s.m.visible = true;
    },

    bfxFire(from, dir, len, width, height, sweep) {
      const B = this._bfx; if (!B) return null;
      const f = B.fires.find((x) => !x.m.visible) || B.fires[0];
      f.m.position.set(from.x, 0, from.z); f.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); f.m.scale.set(width, height, len);
      const u = f.m.material.uniforms; u.uLen.value = len; u.uH.value = height; u.uFront.value = 0; u.uFade.value = 1; u.uSeed.value = Math.random() * 40;
      u.uBoost.value = this.bfxLite() ? 0.6 : 1;
      f.t = 0; f.sweep = sweep; f.m.visible = true;
      return f;
    },

    // ---- Ignaroth: DIVE BURN ----
    // from: where the fire line starts (ground), dir: unit vector along the line.
    // opts: warn (s), len (m), width (m), speed (1 = normal), onPass(u, point) called as the front moves
    bfxDiveBurn(from, dir, opts = {}) {
      const B = this._bfx; if (!B) return;
      const sp = opts.speed || 1, warn = (opts.warn || 1.5) / sp, len = opts.len || 36, width = opts.width || 7, sweep = 0.9 / sp;
      const lite = this.bfxLite(), self = this;
      const at = (u) => _a.set(from.x + dir.x * len * u, 0, from.z + dir.z * len * u);
      this.bfxWarn('line', from, dir, len, width, warn);
      const mv = { t: 0, warn, sweep, len, from: from.clone(), dir: dir.clone(), lite, fired: false, ended: false, nextEmb: 0, onPass: opts.onPass, lastU: 0, ev: [], proxy: !!opts.proxy };
      const later = (at, fn) => mv.ev.push({ at, fn });           // beats run on the move's own clock
      B.moves.push(mv);
      // wind-up: embers gather in the jaws, the ground under the line start glows
      later(Math.max(0, warn - 0.45), () => {
        const j = self.bfxJaw(); if (j) self.vfxSparks(j, lite ? 10 : 26, { cols: [0xffd27a, 0xff7a2a], speed: [2, 5], life: [0.3, 0.5], width: 0.12, drag: 4, grav: -1.5 });
        if (self.vfxLight) self.vfxLight(from, 14, 0xff5a1a, 1.2, 0.8, 2.5);
      });
      // impact at the start of the line
      later(warn, () => {
        mv.fired = true;
        self.bfxFire(from, dir, len, width, opts.height || 5, sweep);
        self.bfxScorch(from, dir, len, width * 0.95);
        if (self.vfxFlash) self.vfxFlash(_b.set(from.x, 2.5, from.z), 6, 0xff6a1a, 0xffd890, 0.3);
        if (!lite && self.vfxShock) self.vfxShock(_b.set(from.x, 0.2, from.z), width * 1.3, 2.2, 0xff6a2a, 0xffe2a0, { dur: 0.5 });
        if (self.cameraKick) self.cameraKick(from, 3.2);
        self.screenShake = Math.max(self.screenShake || 0, lite ? 0.25 : 0.4);
      });
    },
    bfxJaw() {
      const W = this._bfx && this._bfx.wyrm; if (!W || !W.visible) return null;
      W.updateMatrixWorld(true);
      return W.userData.jaw.getWorldPosition(new THREE.Vector3());
    },

    updateGiantFx(dt) {
      const B = this._bfx; if (!B) return;
      B.t += dt; const T = B.t;
      B.warns.forEach((w) => {
        if (!w.m.visible) return;
        w.t += dt; const u = w.m.material.uniforms; u.uTime.value = T;
        const k = Math.min(1, w.t / w.dur);
        u.uFill.value = k; u.uAlpha.value = Math.min(1, w.t * 5);
        if (k >= 1) { w.hold -= dt; u.uAlpha.value = Math.max(0, w.hold / 0.15); if (w.hold <= 0) w.m.visible = false; }
      });
      B.scorches.forEach((s) => {
        if (!s.m.visible) return;
        s.t += dt; const u = s.m.material.uniforms; u.uAge.value = s.t;
        u.uAlpha.value = s.t < s.life - 1.5 ? 1 : Math.max(0, (s.life - s.t) / 1.5);
        if (s.t >= s.life) s.m.visible = false;
      });
      B.fires.forEach((f) => {
        if (!f.m.visible) return;
        f.t += dt; const u = f.m.material.uniforms; u.uTime.value = T;
        const k = f.t / f.sweep;
        u.uFront.value = Math.min(1, 1 - Math.pow(1 - Math.min(1, k), 1.6));
        const after = f.t - f.sweep;
        u.uFade.value = after < f.linger ? 1 : Math.max(0, 1 - (after - f.linger) / f.fade);
        if (after > f.linger + f.fade) f.m.visible = false;
      });
      // moves: embers + lights along the front, the stand-in wyrm flies the dive
      const W = B.wyrm; let wyrmUsed = false;
      for (let i = B.moves.length - 1; i >= 0; i--) {
        const mv = B.moves[i]; mv.t += dt;
        for (let k = mv.ev.length - 1; k >= 0; k--) if (mv.t >= mv.ev[k].at) { const e = mv.ev.splice(k, 1)[0]; try { e.fn(); } catch (err) { console.warn('[BossFX] beat', err); } }
        const tf = mv.t - mv.warn;                                     // time since impact
        if (mv.fired && tf <= mv.sweep) {
          const u = Math.min(1, 1 - Math.pow(1 - Math.min(1, tf / mv.sweep), 1.6));
          const p = _a.set(mv.from.x + mv.dir.x * mv.len * u, 0.3, mv.from.z + mv.dir.z * mv.len * u);
          mv.nextEmb -= dt;
          if (mv.nextEmb <= 0) {
            mv.nextEmb = mv.lite ? 0.12 : 0.06;
            this.vfxSparks(p, mv.lite ? 5 : 12, { cols: [0xffd27a, 0xff8a2a, 0xff4a1a], speed: [3, 9], life: [0.6, 1.3], width: 0.08, drag: 2.2, grav: -2.5, upBias: 1.2, jitter: 2.5 });
            if (!mv.lite && this.vfxShock && Math.random() < 0.38) this.vfxShock(p, 4.2, 1.4, 0xff6a1a, 0xffd27a, { r0: 0.4, dur: 0.34 });
            if (!mv.lite || Math.random() < 0.3) this.vfxLight(p, 12, 0xff5a1a, 0.9, 0.5, 2.2);
          }
          if (mv.onPass) mv.onPass(mv.lastU, u, mv);
          mv.lastU = u;
        }
        // the wyrm: high and behind -> dives to the line start at impact -> skims the line -> climbs away
        if (W && !wyrmUsed && mv.proxy) {
          const tot = mv.warn + mv.sweep + 1.6;
          if (mv.t < tot) {
            wyrmUsed = true; W.visible = true;
            let u, h;
            if (tf < 0) { const k = 1 + tf / mv.warn; u = -0.9 + 0.9 * k * k; h = 28 - 18 * k * k; }
            else if (tf < mv.sweep) { u = tf / mv.sweep; h = 10 + Math.sin(u * Math.PI) * 0.8; }
            else { const k = (tf - mv.sweep) / 1.6; u = 1 + k * 0.9; h = 10 + 22 * k * k; }
            W.position.set(mv.from.x + mv.dir.x * mv.len * u - mv.dir.x * 10, h, mv.from.z + mv.dir.z * mv.len * u - mv.dir.z * 10);
            W.rotation.set(tf < 0 ? 0.35 : (tf < mv.sweep ? 0.05 : -0.5), Math.atan2(mv.dir.x, mv.dir.z), 0);
            const flap = tf < 0 ? 0.55 : (tf < mv.sweep ? 0.1 + Math.sin(T * 9) * 0.08 : Math.sin(T * 7) * 0.6);
            W.userData.wings[0].rotation.z = flap; W.userData.wings[1].rotation.z = -flap;
          }
        }
        if (mv.t > mv.warn + mv.sweep + 2.5) B.moves.splice(i, 1);
      }
      if (W && !wyrmUsed) W.visible = false;
      if (this._lab) this.updateVfxLab(dt);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateGiantFx(dt); } catch (e) { console.warn('[BossFX] update', e); }
    },

    // =========================================================================
    // VFX lab (?vfxlab)
    // =========================================================================
    buildVfxLab() {
      if (document.getElementById('cr-vfxlab')) return;
      const L = this._lab = { loop: true, warn: 1.5, len: 36, speed: 1, quality: 'auto', wait: 1.2, stat: { hit: 0, dodge: 0 } };
      const st = document.createElement('style');
      st.textContent = `#cr-vfxlab{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;background:rgba(14,11,6,.94);border:1px solid #c9a452;border-radius:2px;
        padding:10px 12px;color:#f5f2eb;font:600 12px/1.3 'Plus Jakarta Sans',Inter,sans-serif;display:grid;gap:8px;width:min(94vw,560px)}
        #cr-vfxlab .r{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
        #cr-vfxlab h6{margin:0;font:600 11px 'Cinzel',serif;letter-spacing:.2em;color:#ebd396}
        #cr-vfxlab label{display:flex;gap:6px;align-items:center;flex:1 1 140px}
        #cr-vfxlab input[type=range]{flex:1;min-width:60px;accent-color:#e8c26a}
        #cr-vfxlab button{all:unset;cursor:pointer;padding:6px 11px;border-radius:2px;border:1px solid rgba(154,164,184,.3);background:linear-gradient(180deg,rgba(28,33,46,.92),rgba(13,16,24,.96));color:#e6e1d6;font-weight:600}
        #cr-vfxlab button.on{background:linear-gradient(180deg,#3c2e16,#1c1509);color:#f5e2ae;border-color:rgba(212,175,55,.78)}
        #cr-vfxlab .v{min-width:34px;text-align:right;color:#ffe7a3;font-variant-numeric:tabular-nums}
        #cr-vfxlab .s{color:#a39f94;font-weight:600}
        @media (max-height:500px){#cr-vfxlab{top:calc(6px + env(safe-area-inset-top,0px));bottom:auto;width:min(62vw,470px);padding:6px 9px;gap:4px;font-size:10.5px}
          #cr-vfxlab button{padding:3px 8px}#cr-vfxlab label{flex:1 1 110px}}`;
      document.head.appendChild(st);
      const p = document.createElement('div'); p.id = 'cr-vfxlab';
      p.innerHTML = `<div class="r" style="justify-content:space-between"><h6>VFX LAB · BOSS OVERHAUL</h6><span class="s" id="vl-stat">dodged 0 · burned 0</span></div>
        <div class="r"><button type="button" id="vl-play">Play once</button><button type="button" id="vl-loop" class="on">⟳ Loop</button>
        <button type="button" id="vl-q-auto" class="on">Auto</button><button type="button" id="vl-q-full">Full</button><button type="button" id="vl-q-phone">Phone</button></div>
        <div class="r"><button type="button" id="vl-sh-meteors">Meteors</button><button type="button" id="vl-sh-donut">Donut</button><button type="button" id="vl-sh-rings">Rings</button><button type="button" id="vl-sh-cleave">Cleave</button><button type="button" id="vl-sh-lava">Lava / Frost</button><button type="button" id="vl-sh-malakor">Malakor Titan</button></div>
        <div class="r"><label>Warning <input type="range" id="vl-warn" min="0.8" max="2.5" step="0.1" value="1.5"><span class="v" id="vl-warn-v">1.5s</span></label>
        <label>Length <input type="range" id="vl-len" min="20" max="50" step="2" value="36"><span class="v" id="vl-len-v">36m</span></label>
        <label>Speed <input type="range" id="vl-speed" min="0.3" max="1.5" step="0.1" value="1"><span class="v" id="vl-speed-v">1.0×</span></label></div>`;
      ['pointerdown', 'touchstart', 'mousedown', 'keydown'].forEach((ev) => p.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      document.body.appendChild(p);
      const $ = (id) => p.querySelector('#' + id);
      $('vl-play').addEventListener('click', () => { L.loop = false; $('vl-loop').classList.remove('on'); this.labPlay(); });
      $('vl-loop').addEventListener('click', () => { L.loop = !L.loop; $('vl-loop').classList.toggle('on', L.loop); L.wait = 0.3; });
      const stopLoop = () => { L.loop = false; $('vl-loop').classList.remove('on'); };
      $('vl-sh-meteors').addEventListener('click', () => { stopLoop(); this.labShowcase('meteors'); });
      $('vl-sh-donut').addEventListener('click', () => { stopLoop(); this.labShowcase('donut'); });
      $('vl-sh-rings').addEventListener('click', () => { stopLoop(); this.labShowcase('rings'); });
      $('vl-sh-cleave').addEventListener('click', () => { stopLoop(); this.labShowcase('cleave'); });
      $('vl-sh-lava').addEventListener('click', () => { stopLoop(); this.labShowcase('lava'); });
      $('vl-sh-malakor').addEventListener('click', () => { stopLoop(); this.labShowcase('malakor'); });
      const q = (k) => { L.quality = k; ['auto', 'full', 'phone'].forEach((n) => $('vl-q-' + n).classList.toggle('on', n === k)); this._bfxLite = k === 'auto' ? null : k === 'phone'; };
      ['auto', 'full', 'phone'].forEach((n) => $('vl-q-' + n).addEventListener('click', () => q(n)));
      const sl = (id, key, fmt) => $(id).addEventListener('input', (e) => { L[key] = +e.target.value; $(id + '-v').textContent = fmt(L[key]); });
      sl('vl-warn', 'warn', (v) => v.toFixed(1) + 's'); sl('vl-len', 'len', (v) => v + 'm'); sl('vl-speed', 'speed', (v) => v.toFixed(1) + '×');
    },

    labShowcase(kind) {
      if (!this.player || !this.runBossAbility) return;
      const hp = this.player.pos;
      const yaw = this.player.yaw || 0;
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const bPos = new THREE.Vector3(hp.x + fwd.x * 5.5, 0, hp.z + fwd.z * 5.5);
      const mock = (typeKey, name) => ({
        id: 'vfxlab_' + typeKey, typeKey, name, level: 28, dmg: 0, desiredHeight: 6,
        yaw: Math.atan2(hp.x - bPos.x, hp.z - bPos.z), targetYaw: 0,
        pos: bPos.clone(), dead: false, meshRoot: null, enraged: false,
        bossDef: { type: typeKey, names: {} }
      });
      if (kind === 'meteors') {
        const pts = [];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          pts.push([hp.x + Math.cos(a) * 5.2, hp.z + Math.sin(a) * 5.2]);
        }
        this.runBossAbility(mock('ember_wyrm', 'Ignaroth'), 'meteors', { pts });
      } else if (kind === 'donut') {
        const m = mock('leviathan', 'Abyssal Leviathan');
        m.pos.set(hp.x, 0, hp.z);
        this.runBossAbility(m, 'nova', {});
      } else if (kind === 'rings') {
        this.runBossAbility(mock('storm_sovereign', 'Hywirl'), 'quake', {});
      } else if (kind === 'cleave') {
        this.runBossAbility(mock('malakor', 'MALAKOR'), 'cleave', { yaw: Math.atan2(hp.x - bPos.x, hp.z - bPos.z) });
      } else if (kind === 'lava') {
        const lx = hp.x + fwd.x * 4.5, lz = hp.z + fwd.z * 4.5;
        if (this.foeFirePatch) this.foeFirePatch({ dmg: 0, level: 1 }, lx, lz, 3.6, 5.0);
        if (this.vfxShock) this.vfxShock(new THREE.Vector3(lx, 0, lz), 4.0, 2.2, 0xff5a1a, 0xffd56b, { r0: 0.4, dur: 0.48 });
        if (this.spawnBossTelegraph) {
          this.spawnBossTelegraph('line', { x: hp.x - fwd.z * 6, z: hp.z + fwd.x * 6, yaw: yaw + Math.PI * 0.5, width: 2.6, length: 12 }, 1.2, 0xff9a3c, () => {});
        }
      } else if (kind === 'malakor') {
        const m = mock('malakor', 'MALAKOR');
        m.pos.set(hp.x + fwd.x * 7, 0, hp.z + fwd.z * 7);
        if (this.playMalakorTitanVfx) this.playMalakorTitanVfx(m);
      }
    },

    // lay the line across the screen, through the hero, so it has to be dodged
    labPlay() {
      const L = this._lab; if (!L || !this.player || !this.camera) return;
      const cam = this.camera; cam.updateMatrixWorld();
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();
      if (Math.random() < 0.5) right.negate();
      const hp = this.player.pos, from = new THREE.Vector3(hp.x - right.x * L.len * 0.5, 0, hp.z - right.z * L.len * 0.5);
      const width = 7, me = this;
      let inside0 = null, judged = false;
      this.bfxDiveBurn(from, right, {
        warn: L.warn, len: L.len, width, speed: L.speed, proxy: true,
        onPass(u0, u1) {
          if (judged) return;
          const px = me.player.pos.x - from.x, pz = me.player.pos.z - from.z;
          const along = (px * right.x + pz * right.z) / L.len, across = Math.abs(px * right.z - pz * right.x);
          if (inside0 === null) inside0 = true;
          if (along >= u0 - 0.02 && along <= u1 + 0.02) {
            judged = true;
            const burned = across < width / 2 + 0.4;
            L.stat[burned ? 'hit' : 'dodge']++;
            const s = document.getElementById('vl-stat'); if (s) s.textContent = `dodged ${L.stat.dodge} · burned ${L.stat.hit}`;
            if (me.spawnFloatingText) me.spawnFloatingText(me.player.pos.clone().setY(2.6), burned ? 'BURNED' : 'DODGED!', burned ? '#ff5b3b' : '#7dffb0', burned ? 26 : 30);
          }
        }
      });
      L.wait = L.warn / L.speed + 0.9 / L.speed + 2.4;
    },

    updateVfxLab(dt) {
      const L = this._lab; if (!L || !this.isInWorld) return;
      L.wait -= dt;
      if (L.loop && L.wait <= 0) this.labPlay();
    }
  });
})();
