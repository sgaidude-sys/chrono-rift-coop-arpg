/* =============================================================================
 * mmo_blurmoment.js — a soft far background for the big moments only (?blurmoment=0 = off)
 *
 *  WHEN   · the local hero's ultimate, while its low camera is up (triggerSuperCamera)
 *         · a boss entrance: the letterbox + title (epicBossIntro) or a story boss's own shot (_gateIntro)
 *         Eases in over .2 s, holds about two seconds, eases out over .35 s. A dodge ends it.
 *  WHAT   Only what lies BEHIND the fight. The hero, the foes, the boss and the ground around them are nearer than
 *         the start distance and are never touched, so nothing the player has to read goes soft.
 *  HOW    Half way through the scene's own drawing: after the solid world, before the see-through effects. The solid
 *         far world is softened at half size and laid back with the depth test, per edge sample, so hair and steel keep
 *         their smooth edge and no hero colour leaks into the blur. Spells, sparks and numbers are drawn after, sharp.
 *  COST   High graphics on a computer only. Otherwise: no shader, no target, no pass. On High the four shaders are
 *         linked and drawn once behind a loading screen; if that has not happened yet, the moment simply has no blur.
 *  window.CR_BLURMOMENT: stats, tuning T, play(kind, seconds, boss)
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE || !window.CR_POST) return;
  const Q = new URLSearchParams(location.search), mq = (s) => !!(window.matchMedia && window.matchMedia(s).matches);
  if (Q.get('blurmoment') === '0' || mq('(pointer: coarse)') || mq('(prefers-reduced-motion: reduce)') || (window.CR_WEAK && CR_WEAK.on)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const T = { in: .2, out: .35, ult: 1.9, boss: 2.3, story: 3.2, size: 8.5, fps: 45 };
  const stats = { warm: 0, moments: 0, frames: 0, skipped: 0, last: '' };

  const VERT = `precision highp float; in vec3 position; uniform float uZ; void main(){ gl_Position = vec4(position.xy, uZ, 1.0); }`;
  const HEAD = `precision highp float; precision highp int; precision highp sampler2D; out vec4 o;
    uniform vec4 uCam;                                                   // near, far, where the blur starts (m), strength 0..1
    float lin(float d){ return uCam.x * uCam.y / max(uCam.y - d * (uCam.y - uCam.x), 1e-4); }
    float soft(float z){ return clamp((1.0 - uCam.z / z) * 1.6, 0.0, 1.0); }`;
  // half size: the far part of each 2x2 block and how soft it should be (0 = nothing far here)
  const DOWN = `${HEAD} uniform sampler2D tC, tD;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy) * 2, hi = textureSize(tC, 0) - 1; vec4 s = vec4(0.0); float n = 0.0;
      for (int i = 0; i < 4; i++) {
        ivec2 q = min(p + ivec2(i & 1, i >> 1), hi); float c = soft(lin(texelFetch(tD, q, 0).x));
        if (c > 0.0) { s += vec4(clamp(texelFetch(tC, q, 0).rgb, vec3(0.0), vec3(6.0)), c); n += 1.0; }
      }
      o = n > 0.0 ? s / n : vec4(0.0);
    }`;
  // a round, even disc; near pixels weigh nothing, so there is no halo; sharper far things do not smear over softer ones
  const DISC = `${HEAD} uniform sampler2D tA; uniform float uR;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(tA, 0) - 1; vec4 m = texelFetch(tA, p, 0);
      float c = m.a > 0.0 ? m.a : 0.6, R = uR * uCam.w * c; vec3 s = m.rgb * step(1e-4, m.a); float w = step(1e-4, m.a);
      for (int i = 1; i < 30; i++) {
        float r = sqrt(float(i) / 29.0) * R, a = float(i) * 2.39996323;
        vec4 t = texelFetch(tA, clamp(p + ivec2(floor(vec2(cos(a), sin(a)) * r + 0.5)), ivec2(0), hi), 0);
        float k = step(1e-4, t.a) * (t.a >= c ? 1.0 : clamp(1.0 + (t.a * uR * uCam.w - r) * 0.7, 0.03, 1.0));
        s += t.rgb * k; w += k;
      }
      o = w > 0.0 ? vec4(s / w, 1.0) : vec4(0.0);
    }`;
  // full size, inside the scene's own multisampled target. The quad stands at the start distance: the depth test lets only
  // what is farther through, sample by sample. The farthest of five depths is used so an edge pixel's far samples go soft too.
  const LAY = `${HEAD} uniform sampler2D tB, tD; uniform vec2 uPx;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(tD, 0) - 1; float d = 0.0;
      for (int i = 0; i < 5; i++) { ivec2 q = i == 0 ? ivec2(0) : i < 3 ? ivec2(i * 2 - 3, 0) : ivec2(0, i * 2 - 7); d = max(d, texelFetch(tD, clamp(p + q, ivec2(0), hi), 0).x); }
      float a = smoothstep(0.0, 0.16, soft(lin(d)) * uCam.w);
      vec2 uv = gl_FragCoord.xy * uPx, h = uPx; vec4 s = vec4(0.0);
      s += texture(tB, uv + vec2(h.x, h.y)) + texture(tB, uv + vec2(-h.x, h.y)) + texture(tB, uv + vec2(h.x, -h.y)) + texture(tB, uv - h);
      if (a <= 0.0 || s.a < 0.01) discard;
      o = vec4(s.rgb / s.a, a);
    }`;

  // The spells darken what is drawn before them (mmo_slashfx.js 'Spell dim'), and near and far things now change places round it.
  // So it is drawn with the far world as always, taken back once that is soft, and drawn again in its own place among the near things.
  const BACK = `precision highp float; out vec4 o; uniform vec3 uTint; uniform float uK; uniform vec2 uPx;
    void main(){ vec2 v = gl_FragCoord.xy * uPx * 2.0 - 1.0; o = vec4(1.0 / max(mix(vec3(1.0), uTint * (1.08 - 0.28 * dot(v, v)), uK), vec3(0.05)), 1.0); }`;

  let K = null, M = null, warm = 0;                                       // kit, the running moment, 0 cold · 1 linking · 2 ready
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), nil = new THREE.Scene();
  nil.autoUpdate = false;
  const _p = new THREE.Vector3(), _d = new THREE.Vector3();

  const high = (g) => !!(g.composer && g.fxOn && g.composer.sceneTarget && !g._thinPost && window.CR_PBR && CR_PBR.tier(g) === 2 && g.gfxQuality !== 'medium');
  function smooth(g) {                                                    // is this computer keeping up?
    const P = g._perf, f = window.CR_FPS;
    return !(P && P.ema > 1 / T.fps) && !(f && f.now && f.now < T.fps);
  }

  function kit() {
    if (K) return K;
    const cam = { value: new THREE.Vector4(.1, 1000, 30, 0) }, tex = () => ({ value: null });
    const make = (frag, u, extra) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: '300 es', vertexShader: VERT, fragmentShader: frag, uniforms: Object.assign({ uCam: cam, uZ: { value: 0 } }, u), depthTest: false, depthWrite: false, fog: false, toneMapped: false, blending: THREE.NoBlending }, extra));
    const down = make(DOWN, { tC: tex(), tD: tex() }), disc = make(DISC, { tA: tex(), uR: { value: 4 } });
    const lay = make(LAY, { tB: tex(), tD: tex(), uPx: { value: new THREE.Vector2() } }, { depthTest: true, depthFunc: THREE.LessDepth, transparent: true, blending: THREE.NormalBlending });
    const back = make(BACK, { uTint: { value: new THREE.Color(1, 1, 1) }, uK: { value: 0 }, uPx: lay.uniforms.uPx }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    const mesh = (m) => { const o = new THREE.Mesh(tri, m); o.frustumCulled = o.matrixAutoUpdate = false; o._lkAt = -1e9; return o; };
    K = { cam, down, disc, lay, back, quad: mesh(down), veil: mesh(lay), undo: mesh(back), dim: null, a: null, b: null };
    K.veil.name = 'blurmoment'; K.veil.raycast = K.undo.raycast = () => {};
    K.veil.onBeforeRender = (r, scene, camera) => { if (K.game && camera === K.game.camera && r.getRenderTarget() === K.game.composer.sceneTarget) soften(K.game, r); else { K.cam.value.w = 0; } };
    return K;
  }
  function targets(w, h) {
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), t = (f) => new THREE.WebGLRenderTarget(hw, hh, { minFilter: f, magFilter: f, format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false });
    if (!K.a) { K.a = t(THREE.NearestFilter); K.b = t(THREE.LinearFilter); } else if (K.a.width !== hw || K.a.height !== hh) { K.a.setSize(hw, hh); K.b.setSize(hw, hh); }
  }
  function release() { M = null; if (K && K.a) { K.a.dispose(); K.b.dispose(); K.a = K.b = null; } }

  // called by three between the solid world and the see-through effects, with the scene's target bound
  function soften(g, r) {
    const S = g.composer.sceneTarget, C = g.camera, w = S.width, h = S.height, V = K.cam.value, auto = r.autoClear, info = r.info.autoReset, near = K.start, n = C.near, f = C.far;
    targets(w, h);
    V.set(n, f, near, K.k); r.autoClear = false; r.info.autoReset = false;
    r.render(nil, eye);                                                   // an empty drawing: three copies the smooth-edged picture and its depth into textures we can read
    K.down.uniforms.tC.value = S.texture; K.down.uniforms.tD.value = S.depthTexture;
    K.quad.material = K.down; r.setRenderTarget(K.a); r.render(K.quad, eye);
    K.disc.uniforms.tA.value = K.a.texture; K.disc.uniforms.uR.value = T.size * h / 720 / 2;
    K.quad.material = K.disc; r.setRenderTarget(K.b); r.render(K.quad, eye);
    r.setRenderTarget(S); r.autoClear = auto; r.info.autoReset = info;
    const L = K.lay.uniforms; L.tB.value = K.b.texture; L.tD.value = S.depthTexture; L.uPx.value.set(1 / w, 1 / h);
    L.uZ.value = (f + n) / (f - n) - 2 * f * n / ((f - n) * near);
  }

  // see-through things: those wholly behind the start line are drawn before the blur, everything else after it
  const cls = new Map(), WORLD = /sky|cloud|star|moon|water|sea|ocean|river|mist|haze|aurora|^hero_prints$|^react_cracks$/i;
  function kind(it, g) {
    const o = it.object; let c = cls.get(o); if (c !== undefined) return c;
    if (o === K.veil) c = 1;
    else if (o === K.undo) c = 1.5;
    else if (o === K.dim) c = 0;
    else {
      c = 2;
      const G = o.geometry;
      if (o === g.skyDome || o === g.propAO || o === g.charAO || WORLD.test(o.name)) c = 0;   // (AO: the soft shadows painted on the ground)
      else if (o.isSprite) c = depthOf(g, _p.setFromMatrixPosition(o.matrixWorld)) > K.start + 6 ? 0 : 2;
      else if (G && !o.isInstancedMesh && !G.isInstancedBufferGeometry && !o.frustumCulled) {   // a face plate, a ring: by where it stands (things kept at the world's origin stay sharp)
        _p.setFromMatrixPosition(o.matrixWorld); if (_p.lengthSq() > 1 && depthOf(g, _p) > K.start + 3) c = 0;
      } else if (G && !o.isInstancedMesh && !G.isInstancedBufferGeometry) {
        if (!G.boundingSphere) G.computeBoundingSphere();
        const R = G.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
        if (depthOf(g, _p.copy(G.boundingSphere.center).applyMatrix4(o.matrixWorld)) - R > K.start) c = 0;
        else if (o.renderOrder < 1 && _p.y < (g.terrainVisualHeight ? g.terrainVisualHeight(_p.x, _p.z) : 0) + .5) c = 0;   // the ring and arrow at the hero's feet: painted on the ground, so under the darkening too
      }
    }
    cls.set(o, c); return c;
  }
  const depthOf = (g, v) => (v.x - g.camera.position.x) * _d.x + (v.y - g.camera.position.y) * _d.y + (v.z - g.camera.position.z) * _d.z;
  const sorter = (g) => (a, b) => (kind(a, g) - kind(b, g)) || a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || b.z - a.z || a.id - b.id;

  // everything the picture is about, and a good stretch of ground behind it, stays sharp
  function startAt(g) {
    const p = g.player, lift = g._camTerrY || 0; g.camera.getWorldDirection(_d);
    const at = (e, up) => depthOf(g, _p.set(e.pos.x, (e.pos.y || 0) + lift + up, e.pos.z)), hero = at(p, 1.2);
    let s = hero + Math.max(2.5, Math.min(M.ult ? 17 : 11, hero * (M.ult ? 1.2 : .75)));   // an ultimate lands up to its full reach away
    for (const m of g.monsters || []) {
      if (!m || m.dead || Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) > (m === M.boss ? 60 : 22)) continue;
      const d = at(m, 1); if (d > 0) s = Math.max(s, d + (m.isBoss ? Math.max(5, (m.desiredHeight || 4) * 1.1) : 4));
    }
    return Math.min(s, hero + 46);
  }

  const envelope = (now) => {
    const e = (now - M.t0) / 1000, x = Math.min(1, e / T.in), a = x * x * (3 - 2 * x);
    const y = now > M.end ? Math.min(1, (now - M.end) / 1000 / T.out) : 0;
    return y >= 1 ? -1 : a * (1 - y * y * (3 - 2 * y));
  };

  function draw(g, orig, args) {
    const now = performance.now(), k = M.hold != null ? M.hold : envelope(now);
    if (k < 0 || !high(g) || !K || warm !== 2) { M = null; return orig.apply(g, args); }
    g.camera.updateMatrixWorld();
    const want = startAt(g), dt = Math.min(.1, (now - (M.now || now)) / 1000); M.now = now;
    M.start = M.start == null ? want : M.start + (want - M.start) * (1 - Math.exp(-dt * (want > M.start ? 14 : 4)));
    K.game = g; K.k = k; K.start = M.start; K.cam.value.w = 0; cls.clear();
    if (g._super) for (const c of g._super.cleaves || []) for (const o of [c.inkMesh, c.coreMesh, c.bkCleave && c.bkCleave.group]) if (o) o.traverse((x) => cls.set(x, 2));   // the Berserker's flying axe and fire wave outrun the start line: always sharp
    // contact shadows are worked out after this, from depth: let them fade where the picture is already soft, or they draw sharp specks on it
    const reach = g.aoPass && g.aoPass.worker && g.aoPass.worker.U.uRad.value, far = reach && reach.w;
    if (reach) reach.w += (Math.min(far, M.start * 1.45) - far) * k;
    const dim = g._slash && g._slash.dim;
    if (dim && !K.dim) { K.dim = new THREE.Mesh(dim.geometry, dim.material); K.dim.renderOrder = dim.renderOrder; K.dim.frustumCulled = K.dim.matrixAutoUpdate = false; K.dim.raycast = () => {}; K.back.uniforms.uTint = dim.material.uniforms.uTint; K.back.uniforms.uK = dim.material.uniforms.uK; }
    const dark = !!(dim && dim.visible); K.undo.visible = dark || !!M.warm; if (K.dim) K.dim.visible = dark;
    g.scene.add(K.veil, K.undo); if (K.dim) g.scene.add(K.dim);
    g.renderer.setTransparentSort(sorter(g));
    try { stats.frames++; return orig.apply(g, args); } finally { g.scene.remove(K.veil, K.undo); if (K.dim) g.scene.remove(K.dim); g.renderer.setTransparentSort(null); K.game = null; if (reach) reach.w = far; }
  }

  // behind a loading screen, High only: link without waiting for the driver, then one real, invisible drawing
  function prepare(g) {
    if (!(g._cvPending || document.body.classList.contains('cr-veiled')) || !high(g)) return false;
    const r = g.renderer, gl = r.getContext(), S = g.composer.sceneTarget;
    if (!warm) {
      kit(); targets(S.width, S.height); K.held = new Map();
      const was = r.getRenderTarget(), had = new Set(r.info.programs);
      try {
        for (const [rt, m] of [[K.a, K.down], [K.b, K.disc], [S, K.lay], [S, K.back]]) { r.setRenderTarget(rt); if (r.prelink) r.prelink(nil, eye, [{ material: m }], K.held); }
      } finally { r.setRenderTarget(was); }
      K.progs = r.info.programs.filter((p) => !had.has(p)); K.t = performance.now(); warm = 1; return false;
    }
    if (r.linkParallel && performance.now() - K.t < 6000 && K.progs.some((p) => !gl.getProgramParameter(p.program, 0x91B1))) return false;
    if (performance.now() - K.t < 120) return false;
    warm = 2; stats.warm = Math.round(performance.now()); M = { t0: 0, end: 0, hold: 0, warm: true };
    return true;
  }

  const frame = GP.renderFrame;
  GP.renderFrame = function () {
    if (M) return draw(this, frame, arguments);
    if (warm !== 2 && prepare(this)) { try { return draw(this, frame, arguments); } finally { M = null; } }
    return frame.apply(this, arguments);
  };

  function play(g, why, secs, boss) {
    if (warm !== 2 || !high(g) || !smooth(g) || g.cutsceneActive || g.isAnyModalOpen) { stats.skipped++; return false; }
    const now = performance.now(), end = now + secs * 1000;
    if (M && !M.warm && now < M.end) { M.end = Math.max(M.end, end); M.boss = boss || M.boss; M.ult = M.ult || why === 'ultimate'; }
    else M = { t0: now, end, boss: boss || null, ult: why === 'ultimate' };
    stats.moments++; stats.last = why; return true;
  }
  const stop = () => { if (M && M.hold == null) M.end = Math.min(M.end, performance.now()); };

  const wrap = (k, f) => { const o = GP[k]; if (typeof o === 'function') GP[k] = f(o); };
  wrap('triggerSuperCamera', (o) => function (pitch, zoom, secs) {
    const r = o.apply(this, arguments);
    if (this._superCamHold > 0) play(this, 'ultimate', Math.min(T.ult, Math.max(.6, secs - .3)));
    return r;
  });
  wrap('epicBossIntro', (o) => function (m) {
    const E = this._epic, was = E ? E.cineUntil : 0, r = o.apply(this, arguments);
    if (E && E.cineUntil > was) play(this, 'boss', T.boss, m);             // the intro really was shown
    return r;
  });
  wrap('dodgeRoll', (o) => function () { if (M) stop(); return o.apply(this, arguments); });
  let shown = false;
  wrap('updateMMOWorld', (o) => function () {
    const r = o.apply(this, arguments), s = !!this._gateIntro;
    if (s !== shown) { shown = s; if (s) play(this, 'story boss', T.story, (this.monsters || []).find((m) => m && !m.dead && (m._mqFung || m._wwGrim))); else stop(); }
    return r;
  });
  wrap('setGraphicsQuality', (o) => function () { const r = o.apply(this, arguments); if (K && !high(this)) release(); return r; });

  window.CR_BLURMOMENT = { T, stats, play: (why, s, m) => play(window.game, why || 'test', s || 2, m), stop, get now() { return M; }, set now(v) { M = v; }, get ready() { return warm === 2; }, get kit() { return K; } };
})();
