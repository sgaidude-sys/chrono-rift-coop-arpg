/* =============================================================================
 * mmo_worldvfx.js — believable world effects: smoke, dust, soot, embers, fire, portals, air
 *
 *  Epic by weight, not by glow. Every effect that is not a heroine's own goes through two pooled draws:
 *   • MATTER   one instanced batch of lit puffs, embers and flying grit. Puffs carry a small relief, so the
 *              sun and sky shade their billows; they roll out fast, slow down, drift with the wind and thin
 *              out. Hot ones start as fire (black-body colours) and cool to soot. All motion runs on the GPU.
 *   • FLAMES   one instanced batch for every torch, brazier and campfire near the hero (it was one draw and
 *              one material per flame). Upright tongues that tear off at the tip.
 *  Puffs never cover the hero: one that drifts between the camera and the hero goes nearly clear.
 *
 *  Follows CR_PBR.on / CR_PBR.tier(game): fewer particles on medium, today's effects on low, phones and ?pbr=0.
 *  window.CR_WORLDFX = { puff, dust, slam, fireball, plume, splash, stats }
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined' || !K || !K.on) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }', TU = window.TERRAIN_UNIFORMS || {};
  const rnd = (a, b) => a + Math.random() * (b - a), TAU = 6.2831853;

  // ================================================================ textures, made once at load
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const vnoise = (u, v, f, s) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => hash((m + f) % f, (n + f) % f, s);
    return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
  };
  const dataTex = (d, n, wrap) => {
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  };
  const NN = 128; let F1 = null;                                            // tileable cloud noise, also the source for the puffs
  function noiseTex() {
    const d = new Uint8Array(NN * NN * 4); F1 = new Float32Array(NN * NN);
    for (let y = 0, k = 0; y < NN; y++) for (let x = 0; x < NN; x++, k++) {
      const u = x / NN, v = y / NN, a = vnoise(u, v, 4, 1) * .5 + vnoise(u, v, 8, 2) * .27 + vnoise(u, v, 16, 3) * .15 + vnoise(u, v, 32, 4) * .08;
      const b = vnoise(u, v, 6, 5) * .52 + vnoise(u, v, 12, 6) * .28 + vnoise(u, v, 24, 7) * .2;
      F1[k] = a; d[k * 4] = a * 255; d[k * 4 + 1] = b * 255; d[k * 4 + 2] = Math.abs(a - .5) * 510; d[k * 4 + 3] = vnoise(u, v, 32, 9) * 255;
    }
    return dataTex(d, NN, true);
  }
  // four billows, 128 px each: thickness, the slope of its surface (x, y), and how it is eaten away
  function puffTex() {
    const T = 128, N = 256, d = new Uint8Array(N * N * 4), H = new Float32Array(T * T);
    const fb = (x, y) => F1[((y | 0) & 127) * NN + ((x | 0) & 127)];
    for (let q = 0; q < 4; q++) {
      const B = []; for (let i = 0; i < 15; i++) { const a = hash(i, q, 11) * TAU, r = Math.sqrt(hash(i, q, 12)) * .50; B.push([Math.cos(a) * r, Math.sin(a) * r * .92, .20 + .20 * hash(i, q, 13)]); } B.push([0, 0, .46]);
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const n = fb(x + q * 37, y + q * 61) - .5, n2 = fb(x * 2 + 19 * q, y * 2 + 7) - .5, u = (x + .5) / T * 2 - 1 + n * .22, v = (y + .5) / T * 2 - 1 + n2 * .16; let h = 0;
        for (const b of B) { const e = b[2] * b[2] - (u - b[0]) * (u - b[0]) - (v - b[1]) * (v - b[1]); if (e > 0) h = Math.max(h, Math.sqrt(e) * (1 + .25 * b[2])); else if (e > -.05) h = Math.max(h, (e + .05) * .4); }
        H[y * T + x] = h * (1 + n2 * .5);
      }
      const ox = (q & 1) * T, oy = (q >> 1) * T;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const at = (a, b) => H[Math.min(T - 1, Math.max(0, b)) * T + Math.min(T - 1, Math.max(0, a))], h = at(x, y);
        const sx = (at(x - 2, y) - at(x + 2, y)) * 5.4, sy = (at(x, y - 2) - at(x, y + 2)) * 5.4, l = Math.sqrt(sx * sx + sy * sy + 1);
        const rx = (x + .5) / T * 2 - 1, ry = (y + .5) / T * 2 - 1, edge = Math.min(1, Math.max(0, (1 - Math.sqrt(rx * rx + ry * ry)) * 4)), k = ((oy + y) * N + ox + x) * 4;
        const a = Math.min(1, h * 2.1) * edge; d[k] = a * 255; d[k + 1] = (sx / l * .5 + .5) * 255; d[k + 2] = (sy / l * .5 + .5) * 255; d[k + 3] = Math.min(1, .25 + .55 * fb(x * 1.5 + 9 * q, y * 1.5) + .35 * h) * 255;
      }
    }
    return dataTex(d, N, false);
  }

  // ================================================================ matter: puffs, embers, grit
  const MAX = 720, ST = 24;                                                 // 24 floats per particle, a ring buffer
  const M_V = `
    ${TERR}
    uniform float uTime; uniform vec4 uHero; uniform vec2 uWind;
    attribute vec4 aP; attribute vec4 aV; attribute vec4 aC; attribute vec4 aS; attribute vec4 aF; attribute vec4 aE;
    varying vec4 vUvS; varying vec4 vCol; varying vec4 vEmi; varying vec4 vMix; varying vec3 vHero;
    void main() {
      float age = uTime - aP.w, k = age / max(aV.w, .001);
      vUvS = vec4(0.); vCol = vec4(0.); vEmi = vec4(0.); vMix = vec4(0.); vHero = vec3(0.);
      if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      float dr = max(aF.x, .05), run = (1. - exp(-dr * age)) / dr, kind = aS.w;
      vec3 p = aP.xyz + aV.xyz * run;
      p.xz += uWind * aF.z * (age - run);                                    // it slows down, then the wind has it
      p.y += (aF.y < 0. ? -aF.y * (age - run) / dr : -.5 * aF.y * age * age); // below zero: warm air rises; above: it falls
      float turn = aS.z * 6.2831853;
      if (kind < .5) { p.x += sin(age * .9 + turn) * .16 * k * aS.y; p.z += cos(age * .8 + turn * 2.) * .16 * k * aS.y; }
      float gone = 1.;
      if (kind > 1.5) { gone = 1. - smoothstep(.72, 1., k); p.y = max(p.y, .03); }
      float lift = p.y; vec4 w = vec4(p, 1.); w.y += terrainHeightAt(p.xz);
      vec4 mv = viewMatrix * w;
      float size = mix(aS.x, aS.y, kind < .5 ? pow(k, .48) : k);
      vec2 c = position.xy * 2.;
      vec2 off;
      if (kind < .5) {
        float a = turn + (aS.z - .5) * age * .42, ca = cos(a), sa = sin(a);
        off = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) * size;
        vMix = vec4(ca, sa, k, kind);
      } else {
        vec3 v = aV.xyz * exp(-dr * age); v.y += aF.y < 0. ? -aF.y * run : -aF.y * age; v.xz += uWind * aF.z;
        vec2 dv = (viewMatrix * vec4(v, 0.)).xy; float l = length(dv); dv = l > .001 ? dv / l : vec2(0., 1.);
        if (kind > 1.5) { float a = turn + age * (3. + 9. * aS.z); dv = vec2(cos(a), sin(a)); l = 0.; }
        off = dv * c.y * size * (1. + min(l * .16, 3.)) + vec2(-dv.y, dv.x) * c.x * size;
        vMix = vec4(1., 0., k, kind);
      }
      float up = viewMatrix[1].y;                                            // how much of the card's height is height in the world
      vEmi = vec4(aE.rgb, aC.a);
      vCol = vec4(aC.rgb, aF.w * gone * smoothstep(1.2, 4.2, -mv.z));
      vUvS = vec4(c * .5 + .5, floor(fract(aS.z * 7.31) * 4.), lift + off.y * up);
      mv.xy += off;
      float z = max(-mv.z, .1); vHero = vec3(mv.xy * (uHero.z / z) - uHero.xy, step(z, uHero.z - .4) * uHero.w);
      gl_Position = projectionMatrix * mv;
    }`;
  const FIRE = `
    vec3 burn(float t) {                                                     // cooling iron: dull red, orange, pale straw; never white
      vec3 c = mix(vec3(.10, .006, .001), vec3(.95, .13, .012), smoothstep(.05, .42, t));
      c = mix(c, vec3(1.75, .56, .07), smoothstep(.36, .72, t));
      return mix(c, vec3(2.15, 1.34, .50), smoothstep(.70, 1.05, t));
    }`;
  const M_F = `
    uniform sampler2D uPuff; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uUpV; uniform vec3 uKey; uniform vec3 uSky; uniform vec3 uGnd; uniform float uTime;
    varying vec4 vUvS; varying vec4 vCol; varying vec4 vEmi; varying vec4 vMix; varying vec3 vHero;
    ${FIRE}
    void main() {
      float k = vMix.z, kind = vMix.w; vec2 uv = vUvS.xy;
      float clear = 1. - vHero.z * .86 * (1. - smoothstep(.7, 2.3, length(vHero.xy * vec2(1., .8))));   // see the hero through it
      if (kind > .5) {
        vec2 q = abs(uv * 2. - 1.); float a;
        if (kind > 1.5) {                                                    // a chip of the ground, tumbling
          a = step(q.x * .8 + q.y * .9, .74) * vCol.a; if (a < .01) discard;
          gl_FragColor = vec4(vCol.rgb * (uSky * .8 + uKey * (.35 + .5 * uv.y)) * a, a);
        } else {
          a = max(0., 1. - dot(q, q)); a *= a * (1. - k * k) * vCol.a; if (a < .004) discard;
          float t = vEmi.a * (1. - .55 * k) * (.82 + .18 * sin(uTime * 17. + vUvS.z * 9. + k * 40.));
          vec3 e = dot(vEmi.rgb, vec3(1.)) > 0. ? vEmi.rgb * (1. + 1.3 * t) : burn(t) * 1.35;
          gl_FragColor = vec4(e * a, a * .25);
        }
      } else {
        vec2 tile = vec2(mod(vUvS.z, 2.), floor(vUvS.z * .5)) * .5;
        vec4 s = texture2D(uPuff, tile + clamp(uv, .012, .988) * .5);
        vec2 n1 = texture2D(uNoise, uv * .55 + vec2(vUvS.z * .23, vUvS.z * .4 - k * .22)).rg;
        float body = smoothstep(0., .50 + .55 * k, s.r) * smoothstep(.0, .34, s.a * .62 + n1.x * .75 - k * .72 - .06);                  // thins from the hollows out
        float soft = clamp(vUvS.w * 1.7 + .10, 0., 1.);                                                  // melts into the ground, no cut line
        float a = body * soft * clear * vCol.a * smoothstep(0., .07, k) * (1. - smoothstep(.55, 1., k));
        if (a < .004) discard;
        vec2 g = s.gb * 2. - 1. + (n1.yx - .5) * .5;
        vec3 n = vec3(g.x * vMix.x - g.y * vMix.y, g.x * vMix.y + g.y * vMix.x, 0.); n.z = sqrt(max(.08, 1. - dot(n.xy, n.xy)));
        float sun = clamp(dot(n, uSunV) * .62 + .38, 0., 1.), up = clamp(dot(n, uUpV) * .5 + .5, 0., 1.);
        vec3 c = vCol.rgb * (uKey * sun * (1. - .35 * s.r * (1. - sun)) + mix(uGnd, uSky, up));
        vec3 e = vec3(0.); float hot = vEmi.a * exp(-k * 5.2);
        if (hot > .02) {                                                     // the fire sits in the folds and cools from the skin in
          float t = hot * (.42 + .95 * n1.x + .35 * s.a) - .10 * (1. - s.r);
          float lit = smoothstep(.10, .42, t);
          e = dot(vEmi.rgb, vec3(1.)) > 0. ? vEmi.rgb * t * 1.25 : burn(t); e *= lit; c *= 1. - .7 * lit;
          c += (dot(vEmi.rgb, vec3(1.)) > 0. ? vEmi.rgb * .10 : vec3(.22, .055, .012)) * hot;            // and lights its own smoke
        }
        gl_FragColor = vec4((min(c, vec3(1.1)) + min(e, vec3(2.2))) * a, a);
      }
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;

  // ================================================================ flames: torches, braziers, campfires
  const FMAX = 40;
  const F_V = `
    ${TERR}
    attribute vec4 aP; attribute vec4 aS; attribute vec4 aC;
    varying vec2 vUv; varying vec4 vS; varying vec4 vC;
    void main() {
      vUv = vec2(position.x * 2., position.y + .5); vS = aS; vC = aC;
      vec4 w = vec4(aP.xyz, 1.); w.y += terrainHeightAt(w.xz);
      vec3 rt = vec3(viewMatrix[0].x, 0., viewMatrix[2].x); rt /= max(length(rt), .001);
      vec3 fw = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
      vec3 up = normalize(vec3(0., 1., 0.) + vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y) * .45);
      w.xyz += rt * position.x * aS.x + up * (position.y + .40) * aS.y + fw * .06;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const F_F = `
    uniform float uTime; uniform sampler2D uNoise; uniform float uNight;
    varying vec2 vUv; varying vec4 vS; varying vec4 vC;
    ${FIRE}
    void main() {
      float x = vUv.x * 1.75, y = vUv.y * 1.12 - .10, t = uTime * vS.w, ph = vS.z;
      float n1 = texture2D(uNoise, vec2(x * .16 + ph, y * .30 - t * .62)).r, n2 = texture2D(uNoise, vec2(x * .34 - ph * 1.7, y * .62 - t * 1.06)).g, n3 = texture2D(uNoise, vec2(x * .8 + ph, y * 1.3 - t * 1.9)).a;
      float yy = max(y, 0.);
      x += (n1 - .5) * 1.25 * yy + (n2 - .5) * .6 * yy + sin(t * 1.3 + ph * 40.) * .07 * yy;
      float w = .50 * pow(yy + .015, .30) * pow(max(0., 1. - yy * .98), .82) + .02;
      float f = 1. - abs(x) / w;                                             // 1 on the axis, 0 at the skin
      f += (n1 * .55 + n2 * .75 + n3 * .30 - .78) * (.5 + 2.6 * yy) - yy * .30;
      float a = smoothstep(.02, .42, f) * smoothstep(-.02, .10, y) * (1. - smoothstep(.80, 1., yy));
      float heat = clamp(f * .80 + .50 - yy * .56, 0., 1.05) * mix(.62, 1., smoothstep(.0, .22, y));
      vec3 c = burn(heat);
      if (vC.a > .5) { float l = heat * heat; c = vC.rgb * (.35 + 1.25 * heat) + vec3(.55) * l * l; }     // spirit fire keeps its own colour
      vec2 h = vec2(vUv.x, (vUv.y - .36) * 1.15); float halo = max(0., 1. - dot(h, h)); halo *= halo * halo * (.05 + .13 * uNight);
      vec3 hc = vC.a > .5 ? vC.rgb : vec3(1., .42, .10);
      gl_FragColor = vec4(c * a + hc * halo * (.88 + .24 * n1), a * .55);
      if (gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < .004) discard;
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;

  const premul = (m) => { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true; return m; };
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };

  const S_late = [], S_built = [];
  let G = null, S = null;                                                   // the game and the shared state
  const stats = { puffs: 0, dropped: 0 };
  const _v = new THREE.Vector3(), _q = new THREE.Vector3(), _c = new THREE.Color();

  function build(g) {
    if (S || !g.scene) return;
    G = g; const noise = noiseOnce(), puff = puffTex();
    const U = { uTime: { value: 1 }, uHero: { value: new THREE.Vector4(0, 0, 10, 0) }, uWind: { value: new THREE.Vector2(.9, .4) }, uPuff: { value: puff }, uNoise: { value: noise }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uUpV: { value: new THREE.Vector3(0, 1, 0) },
      uKey: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(.4, .4, .4) }, uGnd: { value: new THREE.Color(.2, .2, .2) }, uNight: { value: 0 } };
    const geo = quad(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * ST), ST, 1); buf.setUsage(THREE.DynamicDrawUsage); buf.updateRange = { offset: 0, count: -1 };
    ['aP', 'aV', 'aC', 'aS', 'aF', 'aE'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    geo.instanceCount = 1; buf.array[3] = -1e6;
    const mat = premul(new THREE.ShaderMaterial({ uniforms: Object.assign({}, TU, U), vertexShader: M_V, fragmentShader: M_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mat.userData.noTerrain = true; mat.customProgramCacheKey = () => 'cr-matter-1';
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'world-matter'; mesh.frustumCulled = false; mesh.renderOrder = 13; mesh.userData.noTerrain = true;
    const fg = quad(), fp = new THREE.InstancedBufferAttribute(new Float32Array(FMAX * 4), 4), fs = new THREE.InstancedBufferAttribute(new Float32Array(FMAX * 4), 4), fc = new THREE.InstancedBufferAttribute(new Float32Array(FMAX * 4), 4);
    fg.setAttribute('aP', fp); fg.setAttribute('aS', fs); fg.setAttribute('aC', fc); for (const a of [fp, fs, fc]) a.setUsage(THREE.DynamicDrawUsage); fg.instanceCount = 0;
    const fm = premul(new THREE.ShaderMaterial({ uniforms: Object.assign({}, TU, U), vertexShader: F_V, fragmentShader: F_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    fm.userData.noTerrain = true; fm.customProgramCacheKey = () => 'cr-flames-1';
    const flames = new THREE.Mesh(fg, fm); flames.name = 'world-flames'; flames.frustumCulled = false; flames.renderOrder = 8; flames.userData.noTerrain = true;
    g.scene.add(mesh, flames);
    S = { U, geo, buf, A: buf.array, mesh, flames, fp, fs, fc, head: 0, count: 0, until: 0, lo: MAX, hi: 0, busy: 0, t: 1, warm: 0, tier: K.tier(g), noise, scan: 0, list: [], windT: 0 };
    for (const f of S_built) f(g);
    try { g.renderer.initTexture?.(noise); g.renderer.initTexture?.(puff); } catch (e) { /* first draw then */ }
  }

  // one particle. kind 0 puff · 1 ember · 2 chip. heat 0..1 (fire that cools), er/eg/eb: glow colour of cold magic, 0 = real fire
  function put(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, heat, drag, fall, wind, alpha, kind, delay, er, eg, eb) {
    if (!S) return;
    const i = S.head, k = i * ST, A = S.A; S.head = (i + 1) % MAX; S.count = Math.min(MAX, Math.max(S.count, i + 1));
    const born = S.t + (delay || 0);
    A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = born; A[k + 4] = vx; A[k + 5] = vy; A[k + 6] = vz; A[k + 7] = life; A[k + 8] = r; A[k + 9] = g; A[k + 10] = b; A[k + 11] = heat;
    A[k + 12] = s0; A[k + 13] = s1; A[k + 14] = Math.random(); A[k + 15] = kind || 0; A[k + 16] = drag; A[k + 17] = fall; A[k + 18] = wind; A[k + 19] = alpha; A[k + 20] = er || 0; A[k + 21] = eg || 0; A[k + 22] = eb || 0; A[k + 23] = 0;
    S.until = Math.max(S.until, born + life); if (i < S.lo) S.lo = i; if (i + 1 > S.hi) S.hi = i + 1; stats.puffs++; if (!kind) S.busy++;
  }
  const few = (n) => Math.max(1, Math.round(n * (S.tier === 2 ? 1 : .5) * (S.busy < 140 ? 1 : S.busy < 260 ? .6 : .3)));   // many blows at once share the budget

  // ---- what the ground gives off, by place (linear albedo)
  const SOIL = { meadows: [.40, .36, .29], whisperwood: [.30, .28, .23], badlands: [.52, .38, .25], frostpeak: [.74, .80, .88], catacombs: [.31, .31, .32], breach: [.22, .22, .32], infernal: [.17, .15, .15], citadel: [.31, .30, .35], cove: [.54, .45, .33] };
  function soil(g, x, z) { try { if (g.inCove && g.inCove()) return SOIL.cove; const w = g.worldGen; return SOIL[w.zones[w.zoneAt(x, z).i].id] || SOIL.meadows; } catch (e) { return SOIL.meadows; } }

  // ---- the recipes. y is the height above the ground
  function dust(x, z, n, scale, c) {                                        // a footfall or a scuff: low, rolls outward, hangs a moment
    if (!S) return; c = c || soil(G, x, z); n = Math.min(10, few(Math.max(2, Math.round(n * 1.5))));
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = rnd(1.4, 4.4) * Math.sqrt(scale), r = rnd(.2, .9) * scale, l = rnd(1.5, 3.1) + scale * .3, s = rnd(.8, 1.35);
      put(x + Math.cos(a) * r, rnd(.15, .4) * scale, z + Math.sin(a) * r, Math.cos(a) * sp, rnd(.2, 1), Math.sin(a) * sp, l, .42 * scale * s, 1.3 * scale * s, c[0], c[1], c[2], 0, 2.4, -.05, .7, rnd(.32, .50), 0); }
  }
  function chips(x, z, n, v, r, c) { n = few(n); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random(), sp = v * rnd(.35, 1); put(x + Math.cos(a) * r * u, .1, z + Math.sin(a) * r * u, Math.cos(a) * sp * .7, v * rnd(.5, 1.25), Math.sin(a) * sp * .7, rnd(.9, 1.7), rnd(.02, .075), .05, c[0] * .5, c[1] * .5, c[2] * .5, 0, .25, 13, .1, 1, 2); } }
  // something very heavy comes down: a skirt of dust races along the ground, earth is thrown up, a thin haze stays
  function slam(x, z, r, o) {
    if (!S) return; o = o || {}; const c = o.dust || soil(G, x, z), f = o.force || 1, n = few(Math.round(10 + r * 1.4));
    for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * TAU, sp = r * rnd(1.5, 2.5) * f, s = r * rnd(.28, .46); put(x + Math.cos(a) * r * .45, s * .35, z + Math.sin(a) * r * .45, Math.cos(a) * sp, rnd(.1, .7), Math.sin(a) * sp, rnd(1.7, 3), s * .45, s * 1.25, c[0], c[1], c[2], 0, 3.1, -.10, .6, rnd(.36, .54), 0); }
    for (let i = 0, m = few(5); i < m; i++) { const a = Math.random() * TAU, s = r * rnd(.26, .40); put(x + Math.cos(a) * r * .3, .3, z + Math.sin(a) * r * .3, Math.cos(a) * r * .4, r * rnd(.7, 1.3) * f, Math.sin(a) * r * .4, rnd(1.8, 2.9), s * .5, s * 1.5, c[0] * .85, c[1] * .85, c[2] * .85, 0, 2.3, .35, .7, rnd(.32, .46), 0, .03); }
    for (let i = 0, m = few(3); i < m; i++) { const a = Math.random() * TAU; put(x + Math.cos(a) * r * .5, r * .18, z + Math.sin(a) * r * .5, Math.cos(a) * .5, .15, Math.sin(a) * .5, rnd(4.6, 6.6), r * .28, r * .62, c[0], c[1], c[2], 0, 1, -.03, .75, .13, 0, .45); }
    if (o.chips !== false) chips(x, z, 16, 5.4 * Math.min(1.7, .6 + r * .11), r * .45, c);
  }
  // fire with a body: it billows out hot, folds under, and leaves as soot
  function fireball(x, y, z, r, o) {
    if (!S) return; o = o || {}; const e = o.glow, er = e ? e[0] : 0, eg = e ? e[1] : 0, eb = e ? e[2] : 0, c = o.smoke || [.075, .068, .064], h = o.heat || 1;
    for (let i = 0, n = few(11); i < n; i++) { const a = (i + Math.random()) / n * TAU, el = rnd(.05, .95), sp = r * rnd(.9, 1.9), s = r * rnd(.42, .60); put(x + Math.cos(a) * r * .15, y + s * .3, z + Math.sin(a) * r * .15, Math.cos(a) * sp * (1 - el * .4), sp * el * .8, Math.sin(a) * sp * (1 - el * .4), rnd(1.1, 1.9), s * .42, s * 1.3, c[0], c[1], c[2], h * rnd(.85, 1.15), 3.6, -1.5, .6, rnd(.72, .9), 0, i * .008, er, eg, eb); }
    for (let i = 0, n = few(5); i < n; i++) { const s = r * rnd(.46, .66); put(x + rnd(-.3, .3) * r, y + r * .3, z + rnd(-.3, .3) * r, rnd(-.4, .4), r * rnd(.8, 1.3), rnd(-.4, .4), rnd(2.4, 3.8), s * .5, s * 1.7, c[0] * .8, c[1] * .8, c[2] * .8, h * .35, 1.5, -.7, 1, rnd(.42, .60), 0, .16 + i * .07, er, eg, eb); }
    embers(x, y + .3, z, o.embers || 14, r * 2.6, r * .3, e);
  }
  function embers(x, y, z, n, v, spread, e) { if (!S) return; n = few(n); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = v * rnd(.2, 1); put(x + rnd(-1, 1) * spread, y, z + rnd(-1, 1) * spread, Math.cos(a) * sp, v * rnd(.3, 1.1), Math.sin(a) * sp, rnd(.8, 2.4), rnd(.032, .068), .014, 0, 0, 0, rnd(.7, 1.05), 1.9, rnd(-.5, 1.4), 1.1, 1, 1, Math.random() * .12, e ? e[0] : 0, e ? e[1] : 0, e ? e[2] : 0); } }
  // one step of a trail or a jet: dir and speed are optional
  function plume(x, y, z, r, o) {
    if (!S) return; o = o || {}; const c = o.smoke || [.075, .068, .064], e = o.glow; put(x + rnd(-.25, .25) * r, y + rnd(-.2, .2) * r, z + rnd(-.25, .25) * r, (o.vx || 0) + rnd(-.5, .5), (o.vy || 0) + rnd(-.1, .5), (o.vz || 0) + rnd(-.5, .5), (o.life || 1.6) * rnd(.8, 1.25), r * .42, r * rnd(1.1, 1.6), c[0], c[1], c[2], o.heat || 0, o.drag || 2.2, o.fall == null ? -.8 : o.fall, .8, (o.alpha || .5) * rnd(.8, 1.1), 0, o.delay || 0, e ? e[0] : 0, e ? e[1] : 0, e ? e[2] : 0);
  }
  const splash = (x, z, r, c) => { if (!S) return; for (let i = 0, n = few(7); i < n; i++) { const a = Math.random() * TAU, s = r * rnd(.2, .36); put(x + Math.cos(a) * r * .3, .2, z + Math.sin(a) * r * .3, Math.cos(a) * r * .8, r * rnd(1.2, 2.2), Math.sin(a) * r * .8, rnd(.8, 1.4), s * .5, s * 1.3, ...(c || [.62, .70, .76]), 0, 1.5, 5, .4, rnd(.28, .42), 0); } };

  window.CR_WORLDFX = { put, dust, slam, fireball, embers, plume, splash, chips, soil: (x, z) => soil(G, x, z), stats, get live() { return !!S && S.tier > 0; } };
  const live = (g) => !!S && S.tier > 0 && !g._ultraLow;
  const tierNow = (g) => g._ultraLow ? 0 : window.CR_WORLDFX.force ?? K.tier(g);                          // force: old next to new in tests

  // ================================================================ every frame
  function lightNow(g) {                                                    // the scene's own sun and sky, so dust at dusk is dusk-coloured
    const U = S.U, sun = g.sunLight, hemi = g.hemiLight, cam = g.camera;
    if (sun) { _v.copy(sun.position); if (sun.target) _v.sub(sun.target.position); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); U.uSunV.value.copy(_v.normalize()).transformDirection(cam.matrixWorldInverse); const k = Math.min(3, sun.intensity) * .52; U.uKey.value.copy(sun.color).multiplyScalar(k); }
    U.uUpV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse);
    if (hemi) { const k = Math.min(1.6, hemi.intensity) * .52; U.uSky.value.copy(hemi.color).multiplyScalar(k); U.uGnd.value.copy(hemi.groundColor).multiplyScalar(k * .8); }
    U.uNight.value = g.skyUniforms?.uNight?.value || 0;
  }
  const WARM = 0, SPIRIT = 1;
  function flameScan(g) {                                                   // which torches are near: twice a second
    const L = S.list, c = g.player.pos, all = g.flameGlowSprites || []; L.length = 0;
    const on = S.tier > 0;
    for (const f of all) {
      const o = f.mesh || f.sprite; if (!o) continue;
      if (!f.isShaderFlame) continue;
      const mask = on ? 0 : 1; if (o.layers.mask !== mask) o.layers.mask = mask;                          // the old card stays as the anchor, unseen
      if (!on || !o.visible || !o.parent || o.position.y < -40) continue;
      const d = (o.position.x - c.x) ** 2 + (o.position.z - c.z) ** 2; if (d > 8100) continue; f._d = d; L.push(f);
    }
    L.sort((a, b) => a._d - b._d); if (L.length > FMAX) L.length = FMAX;
    const P = S.fp.array, Z = S.fs.array, C = S.fc.array;
    L.forEach((f, i) => { const o = f.mesh, h = f.baseScale; const k = i * 4, w = h * 1.75, tall = h * 1.22; P[k] = o.position.x; P[k + 1] = f.baseY - h * .34; P[k + 2] = o.position.z; P[k + 3] = 0; Z[k] = w; Z[k + 1] = tall; Z[k + 2] = (f.phase * .618 + i * .13) % 1; Z[k + 3] = 1.15 / Math.sqrt(Math.max(.4, h)); C[k] = C[k + 1] = C[k + 2] = 0; C[k + 3] = WARM; });
    const G0 = g._dpCh, u = G0 && G0.userData;                              // the Rift Depths' braziers burn in the same draw
    if (u && u.fAt && u.flames) {
      u.flames.layers.mask = on ? 0 : 1;
      if (on && G0.visible && G0.parent && (G0.position.x - c.x) ** 2 + (G0.position.z - c.z) ** 2 < 4900) for (let j = 0; j < u.fAt.length && L.length < FMAX; j++) {
        const f = u.fAt[j]; if (u.off >= 0 && Math.abs(((f[2] - (u.off + 6.5) * 10) % 360 + 540) % 360 - 180) < 62) continue; const F = f.wv || (f.wv = { mesh: { position: new THREE.Vector3() }, baseScale: 1.7, phase: j * 1.9, dp: u }), i = L.length, k = i * 4; F.mesh.position.set(G0.position.x + f[0], 0, G0.position.z + f[1]); F.baseY = 2.55; F._d = 400; L.push(F);
        P[k] = F.mesh.position.x; P[k + 1] = 2.0; P[k + 2] = F.mesh.position.z; Z[k] = 2.5; Z[k + 1] = 2.3 * (1 + .45 * (u.lift || 0)); Z[k + 2] = j * .37 % 1; Z[k + 3] = .85; const col = u.flameMat.color; C[k] = col.r; C[k + 1] = col.g; C[k + 2] = col.b; C[k + 3] = col.b > col.r * .75 ? SPIRIT : WARM;
      }
    }
    S.fp.needsUpdate = S.fs.needsUpdate = S.fc.needsUpdate = true; S.flames.geometry.instanceCount = L.length; S.flames.visible = L.length > 0 || S.warm < 90;
  }
  function flameLife(g, dt) {                                               // the nearest fires throw a spark now and then, and a big one smokes
    for (let i = 0, n = Math.min(6, S.list.length); i < n; i++) { const f = S.list[i], o = f.mesh, h = f.baseScale; if (f._d > 900) break;
      if (Math.random() < dt * 1.5 * Math.min(2, h)) put(o.position.x + rnd(-.12, .12) * h, f.baseY + h * .35, o.position.z + rnd(-.12, .12) * h, rnd(-.25, .25), rnd(.8, 1.7), rnd(-.25, .25), rnd(1, 2.2), rnd(.010, .020), .006, 0, 0, 0, rnd(.75, 1), .7, -.5, .7, 1, 1);
      if (h > 1.25 && Math.random() < dt * 1.3) put(o.position.x, f.baseY + h * .8, o.position.z, rnd(-.1, .1), .9, rnd(-.1, .1), rnd(2.2, 3.4), h * .13, h * .55, .10, .095, .09, 0, .5, -.25, .8, .15, 0); }
  }
  // Ignaroth's lane: soot rolls off the edges of the fire, and the burnt strip smokes until it is cold
  // his breath: balls of fire race down the jet, cool, and roll away as black smoke
  function breathSmoke(g, dt) {
    const B = g._slState && g._slState.breath; if (!B || !B.grp.visible) return; const al = B.bodyMat.uniforms.uAlpha.value; if (al < .25) return;
    const L = B.bodyMat.uniforms.uLen.value, o = B.grp.position; B.grp.getWorldDirection(_v); B._em = (B._em || 0) + dt * (S.tier === 2 ? 54 : 24) * al;
    while (B._em > 1) { B._em--; const t = Math.pow(Math.random(), .7), x = o.x + _v.x * L * t, z = o.z + _v.z * L * t, y = o.y + _v.y * L * t - (g.terrainVisualHeight?.(x, z) || 0), r = .55 + 1.15 * t; if (y < .1) continue;
      plume(x, y + r * .4, z, r, { vx: _v.x * 11, vy: _v.y * 8 + 1.6, vz: _v.z * 11, heat: rnd(.45, .95), life: 1.25, alpha: .42 + .2 * t, drag: 2.4, fall: -1.6 }); if (Math.random() < .5) put(x, y, z, _v.x * 9 + rnd(-2, 2), rnd(.5, 4), _v.z * 9 + rnd(-2, 2), rnd(.7, 1.8), rnd(.02, .045), .01, 0, 0, 0, rnd(.75, 1), 1.6, rnd(-.6, 1), 1, 1, 1); }
  }
  function laneFire(g, dt) {
    const B = g._bfx; if (!B) return;
    for (const f of B.fires) { if (!f.m.visible) continue; const u = f.m.material.uniforms, len = u.uLen.value, w = u.uWidth.value, y = f.m.rotation.y, dx = Math.sin(y), dz = Math.cos(y), fr = u.uFront.value, fade = u.uFade.value;
      f._em = (f._em || 0) + dt * (f.t < f.sweep ? 46 : 20) * (S.tier === 2 ? 1 : .5) * fade;
      while (f._em > 1) { f._em--; const s = f.t < f.sweep && Math.random() < .5 ? fr - Math.random() * .08 : Math.random() * fr, q = (Math.random() < .5 ? -1 : 1) * rnd(.15, .5) * w, x = f.m.position.x + dx * len * s + dz * q, z = f.m.position.z + dz * len * s - dx * q;
        plume(x, rnd(1.4, 3.2), z, rnd(1.1, 1.9), { vx: dx * 3, vz: dz * 3, vy: rnd(2.2, 4.4), heat: rnd(.2, .75), life: 2.3, alpha: .62, drag: 1.1 });
        if (Math.random() < .55) embers(x, rnd(.3, 1.4), z, 1, 4.5, .5); } }
    for (const s of B.scorches) { if (!s.m.visible || s.t > s.life - 1) continue; const m = s.m; s._em = (s._em || 0) + dt * 5 * (S.tier === 2 ? 1 : .5); while (s._em > 1) { s._em--; const y = m.rotation.y, a = Math.random() * m.scale.z * m.material.uniforms.uFront.value, q = rnd(-.38, .38) * m.scale.x; plume(m.position.x + Math.sin(y) * a + Math.cos(y) * q, .15, m.position.z + Math.cos(y) * a - Math.sin(y) * q, rnd(.45, .9), { vy: .7, life: 2.8, alpha: .2, smoke: [.12, .115, .11], fall: -.35, drag: .8 }); } }
  }

  function tick(g, dt) {
    if (!S) return; S.tier = tierNow(g); S.t += dt; const U = S.U; U.uTime.value = S.t;
    S.busy = Math.max(0, S.busy - 90 * dt); S.scan -= dt; if (S.scan <= 0) { S.scan = .5; flameScan(g); }
    S.windT += dt; const a = .42 + .5 * Math.sin(S.windT * .021), w = .85 + .35 * Math.sin(S.windT * .19); U.uWind.value.set(Math.cos(a) * w, Math.sin(a) * w);
    if (S.tier) { flameLife(g, dt); laneFire(g, dt); breathSmoke(g, dt); }
    for (const f of S_late) f(g, dt);
  }
  function beforeDraw(g) {                                                  // after the camera has moved
    if (!S || !g.camera) return; const cam = g.camera, P = g.player; cam.updateMatrixWorld();
    lightNow(g); if (S.warm < 1000) S.warm++;
    if (P && P.pos) { _v.set(P.pos.x, (g.terrainVisualHeight?.(P.pos.x, P.pos.z) || 0) + (P.pos.y || 0) + 1.05, P.pos.z).applyMatrix4(cam.matrixWorldInverse); S.U.uHero.value.set(_v.x, _v.y, Math.max(.1, -_v.z), P.dead ? 0 : 1); }
    if (S.hi > S.lo) { const R = S.buf.updateRange, end = R.count > 0 ? Math.max(R.offset + R.count, S.hi * ST) : S.hi * ST, st = R.count > 0 ? Math.min(R.offset, S.lo * ST) : S.lo * ST; R.offset = st; R.count = end - st; S.buf.needsUpdate = true; S.lo = MAX; S.hi = 0; }
    S.geo.instanceCount = Math.max(1, S.count); S.mesh.visible = S.warm < 90 || S.t < S.until;            // drawn once behind the loading screen, then only when alive
    if (S.t > S.until + .1) { S.head = 0; S.count = 0; }
  }

  const wrap = (n, f) => { const o = GP[n]; if (typeof o === 'function') GP[n] = f(o); };
  wrap('initMMOWorld', (o) => function () { const r = o.apply(this, arguments); try { build(this); } catch (e) { console.warn('[worldvfx]', e); } return r; });
  wrap('updateMMOWorld', (o) => function (dt) { const r = o.apply(this, arguments); try { if (!S) build(this); tick(this, Math.min(.1, dt || .016)); } catch (e) { if (!stats.err) { stats.err = String(e && e.stack || e); console.warn('[worldvfx]', e); } } return r; });
  wrap('renderFrame', (o) => function () { try { beforeDraw(this); } catch (e) { stats.err = stats.err || String(e && e.stack || e); } return o.apply(this, arguments); });

  // ================================================================ the game's own effect calls, given weight
  wrap('spawnDustBillow', (o) => function (x, z, n, s) { if (!live(this)) return o.apply(this, arguments); n = n || 2; s = s || 1.4; if (n >= 4 && s >= 1.7) slam(x, z, Math.min(6.5, s * 2.1), { chips: false, force: .9 }); else dust(x, z, n, s); });
  // giant blows (heroes' small hits stay as they are)
  wrap('impactGround', (o) => function (pos, r, color, surface, dur) { const x = o.apply(this, arguments); if (pos && live(this) && r >= 3.3) slam(pos.x, pos.z, r, { force: .9 }); return x; });

  // what each boss's power is made of
  const COLD = { yeti_brute: 1, storm_sovereign: 1 }, VOID = { cyclops: 1, leviathan: 1, malakor: 1 }, BLUE = { azure_hellion: 1 }, HOT = { ember_wyrm: 1, big_monkroose: 1, puglin_chief: 1, skullcrusher: 1 };
  const keyOf = (m) => (m && (m.typeKey || (m.bossDef && m.bossDef.type))) || '';
  function strike(g, m, shape, o) {                                         // the moment a warning on the ground comes true
    const k = keyOf(m), big = m && m.isWorldBoss ? 1.15 : 1;
    if (shape === 'circle') { slam(o.x, o.z, o.radius, { force: big }); if (HOT[k] && o.radius < 6) fireball(o.x, .4, o.z, o.radius * .62); else if (BLUE[k]) fireball(o.x, .4, o.z, o.radius * .6, { glow: [.16, .55, 1.6], smoke: [.08, .09, .12] }); else if (VOID[k]) fireball(o.x, .4, o.z, o.radius * .55, { glow: [.55, .22, 1.2], smoke: [.06, .05, .085], heat: .8 }); else if (COLD[k]) splash(o.x, o.z, o.radius * .8, [.74, .82, .90]);
      if (k === 'storm_sovereign' && o.radius < 6 && g.spawnLightningArc) { const gy = g.terrainVisualHeight?.(o.x, o.z) || 0; g.spawnLightningArc(_q.set(o.x - 2.5, gy + 17, o.z - 2), _v.set(o.x, gy + .1, o.z), 0xbfe4ff, { width: .30, dur: .34, ay: 0, by: 0 }); } }
    else if (shape === 'cone') { g.worldReact?.(_q.set(o.x + Math.sin(o.yaw) * o.radius * .55, 0, o.z + Math.cos(o.yaw) * o.radius * .55), { r: o.radius * .5, force: .5, kind: 'cut', dir: { x: Math.sin(o.yaw), z: Math.cos(o.yaw) } }); const n = few(9), c = soil(g, o.x, o.z); for (let i = 0; i < n; i++) { const a = o.yaw + (i / (n - 1 || 1) - .5) * o.arc, r = o.radius * rnd(.45, .8), s = o.radius * rnd(.12, .2); put(o.x + Math.sin(a) * r, .2, o.z + Math.cos(a) * r, Math.sin(a) * 5, rnd(.3, 1), Math.cos(a) * 5, rnd(1.2, 2.2), s * .5, s * 1.5, c[0], c[1], c[2], 0, 3, -.05, .7, rnd(.24, .4), 0, i * .018); } chips(o.x + Math.sin(o.yaw) * o.radius * .55, o.z + Math.cos(o.yaw) * o.radius * .55, 9, 5, o.radius * .3, c); }
    else if (shape === 'line') { const n = few(Math.round(o.length * .8)); for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n, s = (o.width || 2) * rnd(.22, .4); put(o.x + Math.sin(o.yaw) * o.length * u, .25, o.z + Math.cos(o.yaw) * o.length * u, rnd(-1.6, 1.6), rnd(.4, 1.3), rnd(-1.6, 1.6), rnd(1.5, 2.6), s * .6, s * 1.6, ...soil(g, o.x, o.z), 0, 2, -.08, .8, rnd(.26, .42), 0, u * .34); } slam(o.x + Math.sin(o.yaw) * (o.length - 2), o.z + Math.cos(o.yaw) * (o.length - 2), Math.max(3, (o.width || 2) * 1.1)); }
    else if (shape === 'donut') { g.worldReact?.(_q.set(o.x, 0, o.z), { r: o.radius, force: .7, kind: COLD[k] ? 'frost' : HOT[k] ? 'fire' : 'arcane' }); const n = few(30), wide = Math.min(o.radius - o.inner, 13), hot = HOT[k], glow = VOID[k] ? [.5, .2, 1.15] : BLUE[k] ? [.16, .55, 1.6] : null, c = soil(g, o.x, o.z); for (let i = 0; i < n; i++) { const a = (i + Math.random() * .6) / n * TAU, u = Math.sqrt(Math.random()), r = o.inner + .6 + wide * u, s = rnd(1, 1.9); put(o.x + Math.cos(a) * r, .3, o.z + Math.sin(a) * r, Math.cos(a) * 3.4, rnd(1.2, 3.4), Math.sin(a) * 3.4, rnd(1.4, 2.6), s * .5, s * 1.4, ...(hot || glow ? [.08, .07, .075] : c), hot ? .95 : glow ? .8 : 0, 2.6, -.5, .7, rnd(.40, .6), 0, u * .22, ...(glow || [0, 0, 0])); } }
  }
  wrap('runBossAbility', (o) => function (m, key) {
    if (!live(this)) return o.apply(this, arguments);
    const was = this._wvBoss; this._wvBoss = m; try { return o.apply(this, arguments); } finally { this._wvBoss = was; }
  });
  wrap('spawnBossTelegraph', (o) => function (shape, a, d, color, done) {
    const m = this._wvBoss; if (!m || !done || !live(this) || a.spores || shape === 'rays') return o.apply(this, arguments);
    const g = this; return o.call(this, shape, a, d, color, function () { g._wvHit = m; try { done(); } finally { g._wvHit = null; } strike(g, m, shape, a); });
  });
  // on that contact the old light columns and the cartoon burst give way to the smoke and fire above
  for (const n of ['vfxPillar', 'spawnShockPillars']) wrap(n, (o) => function () { return this._wvHit && live(this) ? undefined : o.apply(this, arguments); });
  wrap('vfxRune', (o) => function () { return this._wvHit && live(this) ? undefined : o.apply(this, arguments); });
  wrap('vfxFlash', (o) => function (p, size, ...a) { return o.call(this, p, this._wvHit && live(this) ? size * .5 : size, ...a); });
  wrap('vfxSparks', (o) => function (p, n, ...a) { return o.call(this, p, this._wvHit && live(this) ? Math.ceil(n * .45) : n, ...a); });
  wrap('spawnVFXFlipbook', (o) => function (k) { return this._wvHit && k === 'explosion' && live(this) ? undefined : o.apply(this, arguments); });
  wrap('sporeBloom', (o) => function (pos, r, T, stomp) { const x = o.apply(this, arguments); if (pos && live(this)) for (let i = 0, n = few(stomp ? 10 : 6); i < n; i++) { const a = Math.random() * TAU, s = r * rnd(.2, .34); put(pos.x + Math.cos(a) * r * .4, .3, pos.z + Math.sin(a) * r * .4, Math.cos(a) * r * .7, rnd(.5, 1.6), Math.sin(a) * r * .7, rnd(2.2, 3.8), s * .4, s * 1.4, .34, .42, .20, 0, 2, -.12, .7, rnd(.22, .36), 0); } return x; });

  // rocks from the sky drag their smoke behind them
  wrap('updateBossFx', (o) => function (dt) {
    if (live(this) && this.bossFx) for (const f of this.bossFx) {
      if (f.kind === 'meteor' && f.mesh && f.mesh.visible) { const p = f.mesh.position, k = Math.min(1, (f.t + dt) / f.dur), e = k * k, gy = this.terrainVisualHeight?.(p.x, p.z) || 0, big = f.mesh.scale.x, nx = f.start.x + (f.target.x - f.start.x) * e, ny = f.start.y + (f.target.y - f.start.y) * e, nz = f.start.z + (f.target.z - f.start.z) * e;
        const d = Math.hypot(nx - p.x, ny - p.y, nz - p.z), n = few(Math.max(1, Math.round(d / (.62 * big)))); f.sparkT = Math.max(f.sparkT, .05); void gy;
        for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n; plume(p.x + (nx - p.x) * u, p.y + (ny - p.y) * u, p.z + (nz - p.z) * u, big * 1.35, { heat: rnd(.75, 1.05), life: 1.5, alpha: .6, vy: 1, drag: 1.5, delay: dt * u }); } }
      else if (f.kind === 'ring' && f.mesh && f.delay <= 0) { f._em = (f._em || 0) + dt * (S.tier === 2 ? 60 : 30); const c = f._soil || (f._soil = soil(this, f.x, f.z)); while (f._em > 1) { f._em--; const a = Math.random() * TAU; put(f.x + Math.cos(a) * f.r, .25, f.z + Math.sin(a) * f.r, Math.cos(a) * f.speed * .4, rnd(.6, 1.6), Math.sin(a) * f.speed * .4, rnd(1, 1.9), .28, rnd(.8, 1.2), c[0], c[1], c[2], 0, 2.2, 0, .7, rnd(.22, .38), 0); } }
    }
    return o.apply(this, arguments);
  });
  wrap('onBossPhase', (o) => function (m) { const r = o.apply(this, arguments); if (m && m.pos && live(this)) slam(m.pos.x, m.pos.z, 5 + (m.desiredHeight || 4) * .35, { force: 1.2 }); return r; });

  // the fallen: a body meets the ground
  wrap('spawnDeathShatter', (o) => function (m) { const r = o.apply(this, arguments); if (m && m.pos && live(this)) { const h = Math.min(3.4, m.desiredHeight || 1.6); dust(m.pos.x, m.pos.z, 2, .55 + h * .3); if (/ember|lava|flame|inferno|imp|hellion/.test(keyOf(m) + (m.name || '').toLowerCase())) { embers(m.pos.x, h * .4, m.pos.z, 10, 2.6, h * .3); plume(m.pos.x, h * .3, m.pos.z, h * .5, { heat: .5, vy: 1.4 }); } } return r; });
  // ================================================================ rifts: a hole, not a disc
  // Four sheets of cloud hang at different depths behind the opening and slide against each other as the camera
  // moves; the near ones are dark against the light at the far end. The edge is a hair of light that frays.
  const RIFT_IN = `
    uniform sampler2D uNoise;
    vec2 crSpin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
    vec4 crRift(vec2 p, vec2 par, float R, float t, vec3 cA, vec3 cB, vec3 cG) {
      float n0 = texture2D(uNoise, p * .24 + vec2(t * .023, -t * .017)).r - .5, n1 = texture2D(uNoise, p * .85 - vec2(t * .05, t * .033)).g - .5;
      float e = R - length(p) + (n0 * .11 + n1 * .07) * smoothstep(0., .5, R);
      vec2 f = p - par * 1.9; float fl = dot(f, f);
      vec3 col = cA * .03 + mix(cA, cB, .55) * (1.05 * exp(-fl * 3.4)) + cG * (1.1 * exp(-fl * 20.));          // a light a long way off
      vec2 sc = (p - par * 2.3) * 13.; vec2 si = floor(sc); float sh = fract(sin(dot(si, vec2(12.99, 78.23))) * 43758.5453); vec2 sp = fract(sc) - .5 - (vec2(fract(sh * 91.7), fract(sh * 37.3)) - .5) * .6;
      col += vec3(.75, .85, 1.) * step(.80, sh) * (1. - smoothstep(.0, .11, length(sp))) * (.45 + .4 * sin(t * (1. + 2. * sh) + sh * 40.));
      for (int i = 3; i >= 0; i--) {
        float z = float(i), d = .16 + z * .42; vec2 q = (p - par * d) * (1. + z * .36); float l = length(q);
        q = crSpin(q, 1.7 / (l + .5) + t * (.13 + .05 * z));
        vec2 s = vec2(texture2D(uNoise, q * (.24 + .03 * z) + z * .37).r, texture2D(uNoise, q * .66 - z * .21 + t * .012).g);
        float n = s.x * .68 + s.y * .32, v = smoothstep(.47, .70, n + .10 * (l - .5) + z * .015), rim = smoothstep(.45, .52, n) * (1. - smoothstep(.52, .62, n));
        vec3 body = cA * (.07 + .15 * z) + cB * (.045 * z);
        col = mix(col, body, v * (.80 - .12 * z)) + mix(cA, cB, .5 + .5 * s.y) * rim * (.22 + .10 * z) * exp(-l * .8);
      }
      float fray = smoothstep(.30, .72, texture2D(uNoise, p * .5 + vec2(-t * .11, t * .08)).r), run = texture2D(uNoise, p * 1.3 + vec2(t * .21, -t * .16)).b;
      float line = 1. - smoothstep(0., .010 + .020 * fray, abs(e)), hot = line * (.35 + 1.1 * fray);
      col += mix(cB, cG, run) * (hot * 1.05) + cB * (exp(-max(e, 0.) * 13.) * (.16 + .22 * fray));
      float a = smoothstep(-.012, .012, e), out1 = exp(min(e, 0.) * 21.) * (.10 + .20 * fray) * (1. - a);
      out1 *= 1. - smoothstep(.92, 1., length(p));
      return vec4(min(mix(col, mix(cB, cG, run * .6) * .9, step(a, .001)), vec3(2.2)), max(a, out1));
    }`;
  function portalMat(o) {                                                   // takes over the uniforms its caller animates
    const u = o.uniforms || {};
    u.uTime = u.uTime || { value: 0 }; u.uAlpha = u.uAlpha || { value: 1 }; u.uArrival = u.uArrival || { value: -1 }; u.uNoise = { value: noiseOnce() };
    u.uColA = u.uColA || { value: new THREE.Color(o.a || 0x4b1fa8) }; u.uColB = u.uColB || { value: new THREE.Color(o.b || 0x38d8ff) }; u.uColG = u.uColG || { value: new THREE.Color(o.g || 0xffd269) };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        #include <common>
        varying vec2 vP; varying vec2 vPar;
        void main() {
          vP = uv * 2. - 1.;
          vec3 transformed = position;
          #include <project_vertex>
          vec3 V = -mvPosition.xyz, X = (modelViewMatrix * vec4(1., 0., 0., 0.)).xyz, Y = (modelViewMatrix * vec4(0., 1., 0., 0.)).xyz; X /= max(length(X), 1e-4); Y /= max(length(Y), 1e-4);
          vec3 N = cross(X, Y); vPar = vec2(dot(V, X), dot(V, Y)) / max(abs(dot(V, N)), .45 * length(V) + 1e-3);
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uAlpha; uniform float uArrival; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColG;
        varying vec2 vP; varying vec2 vPar;
        ${RIFT_IN}
        void main() {
          if (dot(vP, vP) > 1.) discard;
          float R = uArrival < 0. ? .95 : .03 + .92 * smoothstep(0., .5, uArrival);
          vec4 c = crRift(vP, vPar, R, uTime + max(uArrival, 0.) * 1.6, uColA, uColB, uColG);
          if (uArrival >= 0.) c.rgb += uColG * (.5 * exp(-8. * abs(uArrival - .5)) * exp(-3. * dot(vP, vP)));       // first light through the opening
          c.a *= uAlpha; if (c.a < .004) discard;
          gl_FragColor = c;
        }` });
    m.customProgramCacheKey = () => 'cr-portal-1'; return m;
  }
  let _noise = null; const noiseOnce = () => _noise || (_noise = noiseTex());
  window.CR_PORTAL = { mat: portalMat, glsl: RIFT_IN, noise: noiseOnce };

  wrap('initPortalVortexAndAtmosphere', (o) => function () {
    const r = o.apply(this, arguments);
    try {
      const G1 = this.portalVortexGroup, disc = G1 && G1.children[0], ring = G1 && G1.children[1];
      if (disc) disc.material = portalMat({ uniforms: Object.assign({}, this.portalVortexUniforms), a: 0x3a1c9c, b: 0x4fc8ff, g: 0xffcf80 });
      if (ring) { const m = ring.material; m.fragmentShader = m.fragmentShader.replace(/gl_FragColor = [^;]+;/, 'float wake = .30 + .70 * smoothstep(.1, 1., sin(ang * 3. - uTime * .9) * .5 + .5); gl_FragColor = vec4(min(col * .62, vec3(1.2)), clamp((inner * .30 + arc * .28) * wake, 0.0, 0.8));'); m.needsUpdate = true; }
    } catch (e) { stats.err = String(e); }
    return r;
  });
  // loose dust and light are drawn into an open rift
  function drawIn(x, y, z, R, nx, nz, dt, c, rate) {
    if (Math.random() > dt * (rate || 9) * (S.tier === 2 ? 1 : .5)) return;
    const a = Math.random() * TAU, q = R * rnd(1.5, 2.6), px = Math.cos(a) * q, py = Math.sin(a) * q * .8, f = (Math.random() < .5 ? -1 : 1) * rnd(.3, 1.6), l = rnd(1.1, 1.9), X = x + nz * px + nx * f, Y = y + py, Z = z - nx * px + nz * f;
    if (Y < .1) return;
    put(X, Y, Z, (x - X) / l * 1.05 + nz * py * .35, (y - Y) / l * 1.05, (z - Z) / l * 1.05 - nx * py * .35, l * .86, rnd(.012, .028), .008, 0, 0, 0, .7, .06, 0, 0, .9, 1, 0, c[0], c[1], c[2]);
  }
  function riftLife(g, dt) {
    const P = g.player.pos, V = g.portalVortexGroup; if (V && V.visible && (V.position.x - P.x) ** 2 + (V.position.z - P.z) ** 2 < 1600) drawIn(V.position.x, V.position.y, V.position.z, 1.3, Math.sin(V.rotation.y), Math.cos(V.rotation.y), dt, [.32, .55, 1.1], 8);
    const D = g._dpCh, u = D && D.userData; if (u && u.exitPortal) {
      if (!u.wv) { u.wv = 1; const old = u.exitPortal.material; u.exitPortal.material = portalMat({ a: 0x4a2a78, b: 0xffb060, g: 0xffe0a0 }); u.wvU = u.exitPortal.material.uniforms; u.exitPad.material.color.multiplyScalar(.6); old.dispose(); }
      u.wvU.uTime.value = S.t; const E = u.exitPortal.position, x = D.position.x + E.x, z = D.position.z + E.z; if (D.visible && (x - P.x) ** 2 + (z - P.z) ** 2 < 900) drawIn(x, E.y, z, 1.9, 0, 1, dt, [1.1, .62, .22], 7);
    }
    // burning ground left by elites: low smoke and sparks
    if (g._foeFires) for (const f of g._foeFires) { if (f.t < .5) continue; const n = dt * (S.tier === 2 ? 7 : 3); if (Math.random() < n) { const a = Math.random() * TAU, r = f.r * Math.sqrt(Math.random()) * .8; plume(f.x + Math.cos(a) * r, .2, f.z + Math.sin(a) * r, rnd(.5, .8), { heat: rnd(.5, .85), vy: 1.1, life: 1.3, alpha: .38 }); } if (Math.random() < n) embers(f.x, .2, f.z, 1, 2, f.r * .6); }
  }

  // ================================================================ torchlight on the ground, sparks, chimney smoke, dust in the sun
  // light multiplies the ground it falls on, so the stones and grass show in it (it was a glowing sheet over them)
  function poolLook(m) {
    m.fragmentShader = m.fragmentShader.replace(/gl_FragColor = [^;]+;/, `float lit = pow(max(0., 1. - d * d), 2.4) + .55 * pow(max(0., 1. - d), 3.); gl_FragColor = vec4(vCol * (lit * flick * mix(.10, vPhase < 0. ? 2.6 : 2.1, uNight)), 1.);`);
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.OneFactor; m.customProgramCacheKey = () => 'cr-pool-1'; m.needsUpdate = true;
  }
  function atmoLook(m) {
    m.uniforms = Object.assign({}, m.uniforms, { uNoise: { value: noiseOnce() }, uKey: S.U.uKey, uSky: S.U.uSky }); premul(m);
    m.fragmentShader = `
      varying float vAlpha; varying vec3 vCol; varying float vKind; uniform sampler2D uNoise; uniform vec3 uKey; uniform vec3 uSky; uniform float uTime;
      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.; float d = length(uv); if (d > 1. || vAlpha < .01) discard;
        if (vKind < .5) { float n = texture2D(uNoise, gl_PointCoord * .42 + vec2(fract(vAlpha * 3.7), uTime * .02)).r; float a = smoothstep(.95, .15, d + (n - .5) * 1.3) * vAlpha * 1.35;
          gl_FragColor = vec4(vec3(.34, .33, .32) * (uSky + uKey * (.55 - .35 * uv.y)) * a, a); }
        else if (vKind < 2.5) { float a = (pow(1. - d, 5.) * 1.3 + .10 * pow(1. - d, 1.6)) * vAlpha; gl_FragColor = vec4(vCol * a, 0.); }
        else { float a = pow(max(0., 1. - d * 1.7), 1.2) * vAlpha; vec3 c = mix(vec3(1.1, .20, .02), vec3(1.8, .80, .16), smoothstep(.35, .9, vAlpha)); gl_FragColor = vec4(c * a, 0.); }
        if (gl_FragColor.a + gl_FragColor.r + gl_FragColor.g < .004) discard;
      }`;
    m.customProgramCacheKey = () => 'cr-atmo-1'; m.needsUpdate = true;
  }
  function hook(g, key, look) { if (g[key]) { try { look(g[key]); } catch (e) { stats.err = String(e); } return; } let v; Object.defineProperty(g, key, { configurable: true, get: () => v, set: (m) => { v = m; if (m) try { look(m); } catch (e) { stats.err = String(e); } } }); }

  const MOTE_V = `
    ${TERR}
    uniform float uTime; uniform vec3 uCtr; uniform vec2 uWind; uniform vec3 uSunV; uniform float uNight; uniform float uPx;
    varying float vA;
    void main() {
      vec3 h = fract(position * vec3(.731, .377, .619) + position.zxy * vec3(.113, .271, .097)); const float B = 30.;
      vec2 xz = mod(h.xz * B + uWind * uTime * (.12 + .16 * h.y) - uCtr.xz, B) - .5 * B;
      vec3 p = vec3(xz.x + uCtr.x + sin(uTime * .31 + h.y * 40.) * .5, .25 + 5.5 * h.y * h.y + sin(uTime * .23 + h.x * 30.) * .3, xz.y + uCtr.z + cos(uTime * .27 + h.x * 50.) * .5);
      p.y += terrainHeightAt(p.xz); vec4 mv = viewMatrix * vec4(p, 1.); float z = max(-mv.z, .1), fwd = max(0., dot(mv.xyz / max(length(mv.xyz), 1e-3), uSunV));
      vA = (.10 + .9 * pow(fwd, 4.)) * (1. - uNight * .92) * smoothstep(15., 9., length(xz)) * smoothstep(1.5, 5., z) * (.4 + .6 * abs(sin(uTime * (.4 + h.z) + h.x * 60.)));
      gl_PointSize = clamp((26. + 26. * h.z) / z * uPx, 1.2, 4.); gl_Position = projectionMatrix * mv;
    }`;
  const MOTE_F = `varying float vA; uniform vec3 uKey; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = max(0., 1. - dot(q, q)) * vA; if (a < .004) discard; gl_FragColor = vec4(uKey * vec3(1., .93, .80) * a * .55, a * .2); }`;
  function motes(g) {                                                       // the coloured glitter over the plaza becomes dust in the light, on the same draw
    const E = g.envParticles; if (!E) return; const on = S.tier > 0;
    if (!S.mote) { S.mote = premul(new THREE.ShaderMaterial({ uniforms: Object.assign({}, TU, { uTime: S.U.uTime, uCtr: { value: new THREE.Vector3() }, uWind: S.U.uWind, uSunV: S.U.uSunV, uNight: S.U.uNight, uKey: S.U.uKey, uPx: { value: Math.min(2, window.devicePixelRatio || 1) * 1.6 } }), vertexShader: MOTE_V, fragmentShader: MOTE_F, transparent: true, depthWrite: false })); S.mote.userData.noTerrain = true; S.mote.customProgramCacheKey = () => 'cr-mote-1'; S.moteOld = E.material; S.base = g._emberBase; E.frustumCulled = false; }
    const want = on ? S.mote : S.moteOld; if (E.material !== want) { E.material = want; g._emberBase = on ? null : S.base; }
    if (on) S.mote.uniforms.uCtr.value.copy(g.player.pos);
  }

  // loot: a soft shaft of light with dust turning in it, in the item's colour
  const SHAFT = `
    uniform vec3 uColor; uniform vec3 uAccent; uniform float uT; uniform float uA; uniform float uTier; uniform sampler2D uNoise;
    varying vec2 vUv;
    void main() {
      float y = vUv.y, fall = pow(max(0., 1. - y), 1.7) * smoothstep(0., .05, y);
      float s = texture2D(uNoise, vec2(vUv.x * 2., y * .10 - uT * .045)).r, s2 = texture2D(uNoise, vec2(vUv.x * 5. + .3, y * .22 - uT * .09)).g;
      float body = fall * (.30 + 1.15 * smoothstep(.30, .78, s * .65 + s2 * .35));
      vec2 q = vec2(vUv.x * 22., y * 26. - uT * 1.5); vec2 i = floor(q); float h = fract(sin(dot(i, vec2(41.3, 289.1))) * 43758.5453); float mote = step(.93, h) * (1. - smoothstep(.05, .34, length(fract(q) - .5))) * fall;
      float base = pow(max(0., 1. - y), 9.) * (.42 + .18 * uTier);
      gl_FragColor = vec4((uColor * body * (.74 + .18 * uTier) + mix(uColor, uAccent, .4) * base + uAccent * mote * (.55 + .5 * uTier)) * uA, 1.);
    }`;
  wrap('makeLootMaterial', (o) => function (sigil) { const m = o.apply(this, arguments); if (!sigil) { m.fragmentShader = SHAFT; m.uniforms.uNoise = { value: noiseOnce() }; m.customProgramCacheKey = () => 'cr-loot-shaft-1'; } return m; });

  // a falling rock is a dark stone with fire in its cracks, brightest on the side that meets the air
  const ROCK = `
    uniform float uTime; uniform vec3 uColor; uniform vec3 uCore; uniform sampler2D uNoise;
    varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
    void main() {
      vec3 n = vN / max(length(vN), 1e-4), v = vV / max(length(vV), 1e-4); vec2 q = vLocal.xy * .35 + vLocal.z * .21;
      float a = texture2D(uNoise, q).b, b = texture2D(uNoise, q * 2.7 + .3).b, crack = (1. - smoothstep(.03, .20, a)) * .8 + (1. - smoothstep(.02, .14, b)) * .5;
      float front = clamp(.5 - n.y * .8, 0., 1.), rim = pow(1. - min(1., abs(dot(n, v))), 2.5);
      vec3 c = vec3(.055, .045, .042) * (.6 + .6 * n.y) + uColor * (crack * (.5 + 1.1 * front) + rim * front * .7) + uCore * (crack * crack * front * .8);
      gl_FragColor = vec4(min(c, vec3(2.4)), 1.);
    }`;
  wrap('spawnBossMeteor', (o) => function () { const r = o.apply(this, arguments), f = this.bossFx && this.bossFx[this.bossFx.length - 1]; if (f && f.kind === 'meteor' && f.mat && f.t === 0) { f.mat.fragmentShader = ROCK; f.mat.uniforms.uNoise = { value: noiseOnce() }; if (f.theme && f.theme.main === 0x38c8ff && live(this)) { f.mesh.visible = false; f.sparkT = 9; } } /* lightning has no rock in it */ return r; });
  // the storm's-eye blast: a front of torn light that races outward along the ground and is gone, not a lit floor
  const RACE = `
    uniform float uT; uniform float uInner; uniform vec3 uColor; uniform vec3 uAccent; uniform sampler2D uNoise;
    varying vec2 vL;
    void main() {
      float r = length(vL); if (r > 1. || r < uInner * .94) discard;
      float go = 1. - pow(1. - min(1., uT * 1.9), 2.2), f = mix(uInner, .97, go), d = f - r;                 // behind the front: positive
      vec2 dir = vL / max(r, 1e-3); float n = texture2D(uNoise, vL * 2.6 - dir * uT * .5).r, m = texture2D(uNoise, vL * 6.5 - dir * uT * 1.1).b, w = d + (n - .5) * .09;
      float front = smoothstep(-.012, .004, w) * exp(-max(w, 0.) * 26.), wake = smoothstep(0., .03, w) * exp(-max(w, 0.) * 4.6);
      float veins = pow(max(0., 1. - m * 1.5), 3.), edge = 1. - smoothstep(.93, 1., r), rim = 1. - smoothstep(0., .012, abs(r - uInner));
      float fade = 1. - smoothstep(.45, 1., uT);
      float e = (front * (.55 + .6 * n) + wake * (.06 + .62 * veins)) * edge * fade + rim * .35 * (1. - smoothstep(.1, .6, uT));
      gl_FragColor = vec4(min(mix(uColor, uAccent, clamp(front * .8 + veins * .3, 0., 1.)) * e * 1.15, vec3(1.5)), clamp(e, 0., 1.));
    }`;
  wrap('spawnBossDonutBlast', (o) => function () { const r = o.apply(this, arguments), f = this.bossFx && this.bossFx[this.bossFx.length - 1]; if (f && f.kind === 'donutBlast' && f.t === 0) { f.mat.fragmentShader = RACE; f.mat.uniforms.uNoise = { value: noiseOnce() }; } return r; });
  // shaders first needed in the middle of a fight are linked behind the loading screen instead
  function keepers(g) {
    const got = [], stub = { scene: { add: (m) => got.push(m) }, bossFx: [], _foeFires: [], _ultraLow: false, gfxQuality: 'low' }, at = new THREE.Vector3();
    for (const f of [() => GP.spawnBossDonutBlast.call(stub, at, 1, 2), () => GP.spawnBossMeteor.call(stub, at, 2, 1), () => GP.foeFirePatch.call(stub, {}, 0, 0, 1, 1)]) try { f(); } catch (e) { /* first sight then */ }
    S.keep = got.filter((m) => m && m.isMesh); for (const m of S.keep) { m.frustumCulled = false; m.scale.setScalar(1e-4); if (g.player && g.player.pos) m.position.copy(g.player.pos); g.scene.add(m); }
  }
  S_late.push((g, dt) => { if (S.keep && S.warm >= 90 && S.keep[0] && S.keep[0].parent) for (const m of S.keep) g.scene.remove(m);
    if (S.tier) riftLife(g, dt); motes(g); });
  S_built.push((g) => { hook(g, '_archPoolMat', poolLook); hook(g, '_archAtmoMat', atmoLook); motes(g); });
  S_built.push(keepers);
})();
