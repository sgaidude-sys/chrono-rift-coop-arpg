/* =============================================================================
 * CHRONO-RIFT  -  THE WORLD ANSWERS
 *
 * game.worldReact(pos, { r, force 0..1, kind, dir, half })
 *   kind: slam · cut · blast · fire · frost · arcane · storm · step      dir + half: a line instead of a round hit
 * Everything heavy in the game ends up here, mostly by wrapping what already existed (impactGround, craters,
 * shocks, dust, boss breath, trunks). It never touches damage, collisions, timing, sound or the camera.
 *
 *  waves    the last 8 events, one uniform array: grass, trees, bushes, stones and water read it in their own shaders
 *  map      a small top-down picture round the hero: flattened, scorched, frosted, cut. Heals by itself
 *  cracks   one instanced decal: real branching cracks with depth, plates, thrown soil, by surface
 *  slabs    one instanced mesh: pieces of the ground that heave up along a crack
 *  bits     one instanced mesh, moved on the GPU: chips, clods, bark, leaves, drops
 * Off with ?pbr=0, on phones and on Low. Counters: window.CR_REACT
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype, K = window.CR_PBR, TU = window.TERRAIN_UNIFORMS, SC = THREE.ShaderChunk;
  GP.worldReact = function () {};
  if (!K || !K.on || !TU || !window.injectTerrain || new URLSearchParams(location.search).get('react') === '0') return;
  const stats = window.CR_REACT = { events: 0, merged: 0, cracks: 0, slabs: 0, bits: 0, mapDraws: 0, ms: 0, grass: false, water: false, last: null };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, R = Math.random, tier = (g) => K.tier(g);

  // ================================================================ shared numbers
  const NE = 8, MAPM = 60, MAPN = 192;
  const U = {
    uRxN: { value: 0 }, uRxA: { value: Array.from({ length: NE }, () => new THREE.Vector4(0, 0, 0, 1)) }, uRxB: { value: Array.from({ length: NE }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uRxMap: { value: null }, uRxC: { value: new THREE.Vector4(0, 0, 1 / MAPM, 0) }, uRxTime: { value: 0 }
  };
  Object.assign(TU, { uRxN: U.uRxN, uRxA: U.uRxA, uRxB: U.uRxB });

  // A = x, z, age, reach · B = force, half length, direction. The front runs out at 24 m a second.
  const WAVE = `
    uniform int uRxN; uniform vec4 uRxA[${NE}]; uniform vec4 uRxB[${NE}];
    // xy: which way and how hard (swings back and dies out) · z: how shaken · w: hop height
    vec4 rxWave(vec2 p) {
      vec4 o = vec4(0.0);
      for (int i = 0; i < ${NE}; i++) {
        if (i >= uRxN) break;
        vec4 A = uRxA[i], B = uRxB[i]; vec2 d = p - A.xy; d -= B.zw * clamp(dot(d, B.zw), -B.y, B.y); float l = length(d);
        if (l < A.w) {
          float s = A.z - l / 24.0;
          if (s > 0.0) {
            float k = B.x * (1.0 - l / A.w), e = min(1.0, s * 16.0) * exp(-s * 2.6), T = 0.16 + 0.42 * k, h = clamp(s / T, 0.0, 1.0), h2 = clamp((s - T) / (T * 0.5), 0.0, 1.0);
            o.xy += d / max(l, 0.05) * k * e * cos(s * 8.5); o.z = max(o.z, k * e); o.w = max(o.w, k * (h * (1.0 - h) * 2.2 + h2 * (1.0 - h2) * 0.4));
          }
        }
      }
      return o;
    }`;
  // Every instanced thing the ground carries can answer; only materials given a uRxK do (see classify).
  SC.logdepthbuf_pars_vertex += `
#if defined( USE_INSTANCING ) && defined( TERRAIN_DISPLACE )
  uniform vec4 uRxK;      // sway at 4 m up, shiver, hop, how much size holds it still
  ${WAVE}
  vec3 rxMove(mat4 m, vec3 at) {
    vec4 w = rxWave(m[3].xz); if (w.z <= 0.0001 && w.w <= 0.0) return vec3(0.0);
    float size = length(m[1].xyz), y = max(at.y - m[3].y, 0.0), hold = 1.0 / (1.0 + uRxK.w * size), b = min(pow(y * 0.25, 1.4), 2.2);
    float q = uRxA[0].z * 41.0 + y * 2.3 + m[3].x;
    return vec3(w.xy * uRxK.x * b * hold, 0.0).xzy + vec3(sin(q), sin(q * 1.3 + at.x * 3.0) * 0.5, cos(q * 0.9)) * w.z * uRxK.y * min(1.0, y * 0.3) * hold
      + vec3(w.x * uRxK.z * 0.5, w.w * uRxK.z / (1.0 + size * 2.0), w.y * uRxK.z * 0.5);
  }
#endif`;
  SC.project_vertex = SC.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', `mvPosition = instanceMatrix * mvPosition;
	#ifdef TERRAIN_DISPLACE
	if ( uRxN > 0 && uRxK.x + uRxK.z > 0.0 ) mvPosition.xyz += rxMove( instanceMatrix, mvPosition.xyz );
	#endif`);
  const CLASS = { tree: [1.15, .075, 0, .22], bush: [1.5, .05, 0, .1], small: [2.4, .03, 0, .1], loose: [0, 0, 1, 0] };
  function classify(mat) {
    if (mat.userData && mat.userData.rxK) return mat.userData.rxK;
    let k = ''; try { k = mat.customProgramCacheKey ? String(mat.customProgramCacheKey()).slice(0, 60) : ''; } catch (e) { /* plain */ }
    if (/^cr-foliage/.test(k) || /^envmodel\d+-tree/.test(k)) return CLASS.tree;
    if (/^envmodel\d+-bush/.test(k)) return CLASS.bush;
    if (/^envmodel\d+-cap/.test(k)) return CLASS.small;
    return null;
  }
  const inject0 = window.injectTerrain, hook = (sh, mat) => { if (mat && sh.uniforms && !sh.uniforms.uRxK && sh.vertexShader && sh.vertexShader.indexOf('TERRAIN_DISPLACE') >= 0) { const c = classify(mat); if (c) sh.uniforms.uRxK = { value: new THREE.Vector4(...c) }; } };
  window.injectTerrain = function (sh, mat) { inject0(sh, mat); hook(sh, mat); };
  const OBC = THREE.Material.prototype.onBeforeCompile;
  THREE.Material.prototype.onBeforeCompile = function (sh, r) { OBC.call(this, sh, r); hook(sh, this); };

  // ================================================================ grass and water: patched before their first draw
  const MAPGL = `
    uniform sampler2D uRxMap; uniform vec4 uRxC;
    vec4 rxMark(vec2 p) { vec2 q = (p - uRxC.xy) * uRxC.z + 0.5; if (uRxC.w < 0.5 || q.x < 0.01 || q.y < 0.01 || q.x > 0.99 || q.y > 0.99) return vec4(0.0); return texture2D(uRxMap, q); }`;
  function patchGrass(g) {
    const M = g.grassMesh && g.grassMesh.material; if (!M || M._rx) return; M._rx = true; const prev = M.onBeforeCompile;
    M.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      const a = 'vec3 world = vec3(w.x + p.x', b = 'vec3 nrm = normalize(tn + vec3(0.0, 0.7, 0.0));'; let v = sh.vertexShader; if (v.indexOf(a) < 0 || v.indexOf(b) < 0) return;
      Object.assign(sh.uniforms, U); stats.grass = true;
      v = v.replace(/void main\(\)\s*\{/, WAVE + MAPGL + '\nvoid main() {').replace(a, `
      vec4 rxM = vec4(0.0);
      if (uRxC.w > 0.5) {
        rxM = rxMark(w);
        if (rxM.r > 0.01) {            // lying down, away from where it was hit
          vec2 dn = vec2(rxMark(w + vec2(0.7, 0.0)).r, rxMark(w + vec2(0.0, 0.7)).r) - rxM.r; float dq = length(dn); dn = dq > 0.004 ? -dn / dq : vec2(c, s);
          float lay = smoothstep(0.0, 1.0, rxM.r * (0.75 + 0.5 * rnd)); p.xz += dn * lay * p.y * 0.85; p.y *= 1.0 - 0.88 * lay;
        }
        if (rxM.a > 0.02) p.y = mix(p.y, min(p.y, 0.10 + 0.10 * rnd2), rxM.a);
        p.y *= 1.0 - 0.45 * rxM.g;
      }
      if (uRxN > 0) { vec4 rw = rxWave(w); float ry = p.y; p.xz += rw.xy * aH * (0.35 + ry) * 1.5; p.y -= min(ry * 0.8, dot(rw.xy, rw.xy) * aH * ry * 0.8); p.xz += vec2(sin(uTime * 37.0 + rnd * 20.0), cos(uTime * 33.0 + rnd * 9.0)) * rw.z * 0.05 * aH; }
      ` + a).replace(b, `
      if (uRxC.w > 0.5) { albedo = mix(albedo, vec3(0.020, 0.016, 0.013), clamp(rxM.g * 1.25, 0.0, 1.0)); albedo = mix(albedo, vec3(0.62, 0.72, 0.82) * uAlbedoScale, rxM.b * (0.35 + 0.6 * aH)); }
      ` + b);
      sh.vertexShader = v;
    };
    const key = M.customProgramCacheKey.bind(M); M.customProgramCacheKey = () => key() + '|rx1'; M.needsUpdate = true;
  }
  function patchWater(g) {
    const M = g.waterMesh && g.waterMesh.material; if (!M || M._rx) return; M._rx = true; const prev = M.onBeforeCompile;
    M.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      const a = 'vec3 N = normalize(vec3(-g.x, 1.0, -g.y));'; let f = sh.fragmentShader; if (f.indexOf(a) < 0) return; sh.uniforms.uRxN = U.uRxN; sh.uniforms.uRxA = U.uRxA; sh.uniforms.uRxB = U.uRxB; stats.water = true;
      f = f.replace(/void main\(\)\s*\{/, `uniform int uRxN; uniform vec4 uRxA[${NE}]; uniform vec4 uRxB[${NE}];\nvoid main() {`).replace(a, `
      for (int i = 0; i < ${NE}; i++) {                 // rings from whatever struck near or in it
        if (i >= uRxN) break; vec4 A = uRxA[i], B = uRxB[i]; vec2 d = p - A.xy; d -= B.zw * clamp(dot(d, B.zw), -B.y, B.y); float l = length(d), s = A.z - l / 5.5;
        if (s > 0.0 && l < A.w) g += d / max(l, 0.05) * sin(s * 13.0) * exp(-s * 1.7) * min(1.0, s * 8.0) * B.x * (1.0 - l / A.w) * 0.55;
      }
      ` + a);
      sh.fragmentShader = f;
    };
    const key = M.customProgramCacheKey.bind(M); M.customProgramCacheKey = () => key() + '|rx1'; M.needsUpdate = true;
  }
  for (const [n, f] of [['initFoliage', patchGrass], ['initWaterAndAtmosphere', patchWater]]) { const o = GP[n]; if (o) GP[n] = function () { const r = o.apply(this, arguments); try { f(this); } catch (e) { console.warn('[React]', e); } return r; }; }

  // ================================================================ baked once: branching cracks and broken plates
  const CN = 384, BAND = .16, AR = 3;            // cells 0,1 round · 2,3 a long fissure, three times as long as wide
  function rngOf(s) { return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; }
  function bakeCracks() {
    const W = CN * 2, D = new Uint8Array(W * W * 4), dist = new Float32Array(CN * CN);
    for (let c = 0; c < 4; c++) {
      const r = rngOf(4001 + c * 77), S = [], line = c > 1, ay = line ? AR : 1; dist.fill(9);   // units: half the width of the patch
      const walk = (x, y, a, len, w, t0, dep, lim) => {
        const n = Math.max(2, Math.round(len / .075)); let t = t0; const a0 = a;
        for (let i = 0; i < n; i++) {
          a = a0 + (a - a0) * .55 + (r() - .5) * 1.15; const st = len / n * (.7 + .6 * r()), X = x + Math.cos(a) * st, Y = y + Math.sin(a) * st, u = i / n, w0 = w * (1 - u * .82), w1 = w * (1 - (i + 1) / n * .82), q = Math.hypot(X, Y / ay), t1 = line ? Math.abs(Y) / ay * .8 + Math.abs(X) * .25 : q * .9;
          if (Math.abs(X) > .97 || Math.abs(Y) > ay * .97) return; S.push([x, y, X, Y, w0, w1, t, t1]); x = X; y = Y; t = t1;
          if (dep < 3 && r() < (dep ? .2 : .34) * lim) walk(x, y, a + (r() < .5 ? -1 : 1) * (.5 + r() * .75), len * (.22 + r() * .33), w1 * .62, t, dep + 1, lim);
        }
      };
      if (line) { for (const s of [-1, 1]) { walk((r() - .5) * .04, 0, s * Math.PI / 2, AR * .94, 1, 0, 0, 1.1); } for (let i = 0; i < 7; i++) { const s = r() < .5 ? -1 : 1, y = (r() * 2 - 1) * AR * .62; walk(s * .05, y, (s < 0 ? Math.PI : 0) + (r() - .5) * 1.1, .5 + r() * .35, .5, Math.abs(y) / AR * .8, 1, 1); } }
      else { const n = 7 + c, o = r() * 6; for (let i = 0; i < n; i++) walk(Math.cos(o + i / n * 6.283) * .05, Math.sin(o + i / n * 6.283) * .05, o + i / n * 6.283 + (r() - .5) * .5, .55 + r() * .38, .75 + r() * .25, 0, 0, 1); }
      const ox = (c % 2) * CN, oy = (c >> 1) * CN, hx = CN / 2, hy = CN / 2 / ay;
      for (const [x, y, X, Y, w0, w1, t0, t1] of S) {
        const i0 = Math.max(0, Math.floor((Math.min(x, X) - BAND + 1) * hx)), i1 = Math.min(CN - 1, Math.ceil((Math.max(x, X) + BAND + 1) * hx)), j0 = Math.max(0, Math.floor((Math.min(y, Y) - BAND + ay) * hy)), j1 = Math.min(CN - 1, Math.ceil((Math.max(y, Y) + BAND + ay) * hy)), dx = X - x, dy = Y - y, L = dx * dx + dy * dy || 1e-6;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const px = (i + .5) / hx - 1 - x, py = (j + .5) / hy - ay - y, u = clamp((px * dx + py * dy) / L, 0, 1), d = Math.hypot(px - dx * u, py - dy * u), w = w0 + (w1 - w0) * u, k = j * CN + i, e = d - w * .03;
          if (d < BAND && e < dist[k]) { dist[k] = e; const o = ((j + oy) * W + i + ox) * 4; D[o] = (1 - d / BAND) * 255; D[o + 1] = (t0 + (t1 - t0) * u) * 255; D[o + 2] = w * 255; D[o + 3] = 255; }
        }
      }
    }
    const t = new THREE.DataTexture(D, W, W, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  function bakePlates() {                          // r: how far from a joint · gb: which way the plate leans · a: grain
    const N = 256, F = 7, D = new Uint8Array(N * N * 4), h = (x, y, s) => { let v = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; v = Math.imul(v ^ v >>> 13, 1274126177); return ((v ^ v >>> 16) >>> 0) / 4294967296; };
    const no = (x, y, f, s) => { x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j), q = (m, n) => h((m + f) % f, (n + f) % f, s); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, x = u * F + (no(u, v, 24, 5) - .5) * .28, y = v * F + (no(u, v, 24, 6) - .5) * .28, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9, p = 0, q = 0;
      for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const P = (cx + m + F) % F, Q = (cy + n + F) % F, ex = cx + m + .12 + .76 * h(P, Q, 1) - x, ey = cy + n + .12 + .76 * h(P, Q, 2) - y, d = Math.sqrt(ex * ex + ey * ey); if (d < a) { b = a; a = d; p = P; q = Q; } else if (d < b) b = d; }
      const o = (j * N + i) * 4; D[o] = Math.min(1, (b - a) * 1.5) * 255; D[o + 1] = h(p, q, 3) * 255; D[o + 2] = h(p, q, 4) * 255; D[o + 3] = clamp(.5 * no(u, v, 16, 7) + .3 * no(u, v, 40, 8) + .2 * h(i, j, 9), 0, 1) * 255;
    }
    const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  // ================================================================ what the ground is made of
  // deep: down in the crack · soil: what is thrown out · top: a lifted piece seen from above · [soil cover, crack width m, plates, bowl, glow] · chips
  const SURF = [
    { id: 'soil', deep: [.016, .012, .009], soil: [.108, .080, .054], top: [.070, .092, .034], p: [.95, .115, .30, .30, 0], chip: [[.105, .078, .052], [.070, .052, .036], [.075, .095, .036]], slab: .8 },
    { id: 'stone', deep: [.018, .016, .015], soil: [.250, .225, .190], top: [.300, .275, .235], p: [.30, .075, 1, .22, 0], chip: [[.33, .30, .26], [.25, .23, .20], [.40, .37, .32]], slab: 1 },
    { id: 'sand', deep: [.110, .070, .036], soil: [.285, .195, .108], top: [.32, .225, .13], p: [1.30, .010, .04, 1, 0], chip: [[.33, .235, .14], [.26, .18, .10]], slab: 0 },
    { id: 'snow', deep: [.130, .185, .290], soil: [.330, .385, .465], top: [.40, .45, .52], p: [1.30, .018, .20, 1, 0], chip: [[.46, .51, .58], [.38, .44, .54]], slab: .35 },
    { id: 'ice', deep: [.400, .520, .620], soil: [.420, .520, .600], top: [.22, .34, .43], p: [.12, .034, .75, 0, 0], chip: [[.40, .52, .62], [.28, .42, .53]], slab: .55 },
    { id: 'lava', deep: [.030, .012, .008], soil: [.060, .050, .048], top: [.085, .072, .070], p: [.40, .100, 1, .22, 1], chip: [[.07, .06, .058], [.11, .09, .085], [.05, .042, .042]], slab: 1 },
    { id: 'slate', deep: [.012, .012, .020], soil: [.110, .108, .150], top: [.15, .148, .21], p: [.30, .080, 1, .15, 0], chip: [[.15, .148, .21], [.10, .10, .15]], slab: 1 }
  ];
  const SI = {}; SURF.forEach((s, i) => { SI[s.id] = i; });
  function surfaceAt(g, x, z) {
    if (g.inCove && g.inCove()) return SI.sand;
    if (Math.abs(x) < 23 && z > -9 && z < 30 || Math.abs(x) < 4.5 && z > -16 && z < 40) return SI.stone;
    const H = g.groundUniforms && g.groundUniforms.uHamlets; if (H) for (const h of H.value) if (Math.hypot(x - h.x, z - h.y) < h.z + .5) return SI.stone;
    const W = g.worldGen, zn = W && W.zones[W.zoneAt(x, z).i], id = zn ? zn.id : 'meadows', road = W && W.roadDist ? W.roadDist(x, z) : 99, y = g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0;
    if (y < (g.waterLevel ?? -2) + .7) return SI.sand;
    if (id === 'frostpeak') return g._duelNow && g._duelNow.D && g._duelNow.D.lake ? SI.ice : SI.snow;
    if (id === 'infernal') return SI.lava; if (id === 'breach') return SI.slate; if (id === 'badlands') return SI.sand; if (id === 'citadel' || id === 'catacombs') return SI.stone;
    if (road < 3.5 && x * x + z * z < 170 * 170) return SI.stone; return SI.soil;
  }

  // ================================================================ cracks: one draw for all of them
  const ND = 14, NS = 96, NB = 420, V3 = THREE.Vector3;
  function buildDecals(g, tex, plates) {
    const P = new THREE.PlaneGeometry(2, 2, 22, 22); P.rotateX(-Math.PI / 2); const G = new THREE.InstancedBufferGeometry(); G.index = P.index; G.setAttribute('position', P.attributes.position); G.setAttribute('normal', P.attributes.normal);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, a); return a; };
    const A = at('rxA'), B = at('rxB'), C = at('rxI'), E = at('rxE'); G.instanceCount = 0;
    const M = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); M.envMapIntensity = .8;
    const pal = { deep: [], soil: [], top: [], p: [] }; for (const s of SURF) { pal.deep.push(new V3(...s.deep)); pal.soil.push(new V3(...s.soil)); pal.top.push(new V3(...s.top)); pal.p.push(new THREE.Vector4(...s.p)); }
    M.onBeforeCompile = function (sh) {
      window.injectTerrain(sh, this); sh.uniforms.rxCrk = { value: tex }; sh.uniforms.rxPl = { value: plates }; const n = SURF.length;
      Object.assign(sh.uniforms, { rxDeep: { value: pal.deep }, rxSoil: { value: pal.soil }, rxTop: { value: pal.top }, rxPar: { value: pal.p } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 rxA, rxB, rxI, rxE; uniform vec3 rxDeep[${n}], rxSoil[${n}], rxTop[${n}]; uniform vec4 rxPar[${n}];
        varying vec2 rxP, rxW; varying vec3 rxN, rxV, rxCd, rxCs, rxCt; varying vec4 rxD, rxJ, rxQ; varying float rxGlow;`)
        .replace('#include <beginnormal_vertex>', `int si = int(rxE.x + 0.5); vec2 rxXZ = rxA.xy + rxA.zw * position.z * rxB.y + vec2(rxA.w, -rxA.z) * position.x * rxB.x;
        vec3 objectNormal = vec3(0.0, 1.0, 0.0); if (uTerrAltOn < 0.5 && uTerrOn > 0.5) { vec4 tsm = terrSample(rxXZ); objectNormal = normalize(vec3(tsm.g, 1.0, tsm.b)); } rxN = objectNormal;`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(rxXZ.x, 0.035, rxXZ.y); if (rxI.y <= 0.0) transformed.y = -900.0;
        rxP = position.xz; rxW = rxXZ - floor(rxA.xy); rxD = vec4(rxB.xy, rxA.zw); rxJ = rxI; rxQ = rxPar[si]; rxQ.w = rxPar[si].w; rxCd = rxDeep[si]; rxCs = rxSoil[si]; rxCt = rxTop[si]; rxGlow = si == ${SI.lava} ? 1.0 : 0.0;
        rxV = vec3(rxXZ.x, terrainHeightAt(rxXZ), rxXZ.y) - cameraPosition;`)
        .replace('#include <clipping_planes_vertex>', '#include <clipping_planes_vertex>\nrxP.y = position.z; vRxCell = vec2(mod(rxB.z, 2.0), floor(rxB.z * 0.5));').replace('void main()', 'varying vec2 vRxCell;\nvoid main()');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D rxCrk, rxPl; varying vec2 rxP, rxW, vRxCell; varying vec3 rxN, rxV, rxCd, rxCs, rxCt; varying vec4 rxD, rxJ, rxQ; varying float rxGlow;
        vec3 rxWN, rxEm; float rxHole;
        vec4 rxT(vec2 q) { return texture2D(rxCrk, (clamp(q * 0.5 + 0.5, 0.004, 0.996) + vRxCell) * 0.5); }`)
        .replace('#include <map_fragment>', `
        // rxJ: how far it has run · how open it still is · heat · force      rxD: half width, half length, direction
        float unit = rxD.x, F = rxJ.w, grow = rxJ.x, open = rxJ.y; vec2 H = rxD.xy, dirL = rxD.zw, dirW = vec2(dirL.y, -dirL.x);
        bool lng = vRxCell.y > 0.5; float ay = H.y / H.x;
        vec4 g1 = texture2D(rxPl, rxW * 0.31), g2 = texture2D(rxPl, rxW * 1.13 + 0.37);
        vec4 t = rxT(rxP);
        // how near the middle of it all: 1 in the heart, 0 at the edge
        vec2 rm = lng ? vec2(rxP.x, max(0.0, abs(rxP.y) - 0.62) / 0.38) : rxP; float rr = length(rm), away = rr + (g1.a - 0.5) * 0.34 + (g2.a - 0.5) * 0.16;
        float ran = 1.0 - smoothstep(grow - 0.12, grow, lng ? abs(rxP.y) * 0.8 + abs(rxP.x) * 0.25 : rr * 0.9);
        float heart = (1.0 - smoothstep(0.10, 0.92, away)) * ran;
        // the crack itself
        float born = 1.0 - smoothstep(grow - 0.1, grow, t.g), wide = rxQ.y * (0.55 + 0.75 * F) * t.b * born * open * (1.0 - smoothstep(0.80, 1.0, rr)) * (0.75 + 0.5 * g1.a);
        float d = (1.0 - t.r) * ${BAND.toFixed(3)} * unit + (g2.a - 0.5) * 0.045, aa = fwidth(rxW.x) + fwidth(rxW.y) + 0.004;
        float crack = wide > 0.004 && t.r > 0.0 ? 1.0 - smoothstep(wide - aa * 0.6, wide + aa * 0.6, d) : 0.0;
        // finer breaks between the plates
        float jw = (0.10 + 0.10 * F) * smoothstep(0.18, 0.8, heart) * open * min(1.0, rxQ.z * 1.3), joint = jw > 0.004 ? (1.0 - smoothstep(jw * 0.5, jw * 0.5 + 0.05, g1.r)) * smoothstep(0.0, 0.05, jw) : 0.0;
        // look down into it: where the ray meets the bottom decides whether this is floor or wall
        vec3 E = normalize(rxV); vec2 off = E.xz / max(-E.y, 0.22) * min(0.5, wide * 2.6), ol = vec2(dot(off, dirW), dot(off, dirL)) / H;
        float d2 = (1.0 - rxT(rxP + ol).r) * ${BAND.toFixed(3)} * unit, wall = smoothstep(wide * 0.35, wide * 0.95, d2);
        // soil thrown up and lying about
        float heap = rxQ.x * (0.35 + 0.65 * F) * (heart * 0.95 + 0.35 * (1.0 - smoothstep(wide, wide * 3.2 + 0.12, d)) * ran) * smoothstep(0.0, 0.55, open), loose = smoothstep(0.42, 0.66, heap + (g2.a - 0.5) * 0.85 + (g1.a - 0.5) * 0.55);
        // slopes in metres per metre
        vec2 gc = vec2(rxT(rxP + vec2(0.012, 0.0)).r - rxT(rxP - vec2(0.012, 0.0)).r, (rxT(rxP + vec2(0.0, 0.012 / ay)).r - rxT(rxP - vec2(0.0, 0.012 / ay)).r)) / 0.024 * ${BAND.toFixed(3)};
        float lip = (1.0 - smoothstep(wide, wide * 2.4 + 0.10, d)) * smoothstep(0.004, 0.05, wide) * (1.0 - crack);
        vec2 sl = gc * (lip * 0.75 - crack * 1.6);
        vec2 rd = rr > 0.02 ? (lng ? vec2(sign(rxP.x) * step(abs(rxP.x), 1.0), 0.0) : rxP / rr) : vec2(0.0); float br = clamp(rr + (g1.a - 0.5) * 0.12, 0.0, 1.0);
        sl += rd * rxQ.w * (0.9 + 0.9 * F) * open * ran * (smoothstep(0.05, 0.4, br) * (1.0 - smoothstep(0.50, 0.66, br)) - 0.9 * smoothstep(0.62, 0.76, br) * (1.0 - smoothstep(0.80, 0.98, br)));
        vec2 sw = dirW * sl.x + dirL * sl.y;
        sw += (g1.gb - 0.5) * rxQ.z * (0.55 + 0.6 * F) * smoothstep(0.08, 0.55, heart) * open * (1.0 - crack);
        sw += (vec2(texture2D(rxPl, rxW * 1.13 + vec2(0.385, 0.37)).a, texture2D(rxPl, rxW * 1.13 + vec2(0.37, 0.385)).a) - g2.a) * -3.2 * (loose * (0.5 + 0.5 * min(1.0, rxQ.x)) + crack * 0.6);
        vec3 N0 = normalize(rxN); rxWN = normalize(N0 - vec3(sw.x, 0.0, sw.y));
        vec3 wallC = mix(rxCs, rxCt, 0.35) * (0.30 + 0.45 * g2.a) * (1.0 - 0.35 * loose);
        vec3 inC = mix(rxCd, wallC, wall * 0.85), soilC = rxCs * (0.55 + 0.9 * g2.a) * (0.85 + 0.3 * g1.a);
        // ground that is still whole keeps its own colour; only the light on it changes
        float rel = 0.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 Lw = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz); rel = max(dot(rxWN, Lw), 0.0) - max(dot(N0, Lw), 0.0);
        #endif
        float lit = clamp(abs(rel) * (rel < 0.0 ? 1.5 : 0.75), 0.0, 0.62) * smoothstep(0.0, 0.25, heart + lip);
        float ao = (1.0 - smoothstep(wide * 0.8, wide * 2.2 + 0.05, d)) * smoothstep(0.004, 0.04, wide) * 0.42;
        vec3 litC = rel < 0.0 ? rxCd * 0.6 : rxCt * 1.25; litC = mix(litC, rxCd * 0.5, ao / max(ao + lit, 0.001)); lit = max(lit, ao);
        float jc = joint * (1.0 - crack) * 0.85, cov = max(max(crack, jc), loose * 0.96);
        vec3 covC = mix(mix(soilC, rxCd * 1.1, jc), inC, crack);
        float alpha = cov + (1.0 - cov) * lit; diffuseColor.rgb = mix(litC, covC, cov / max(alpha, 0.001));
        float soot = clamp(rxJ.z, 0.0, 1.0) * heart; diffuseColor.rgb *= 1.0 - 0.72 * soot; alpha = max(alpha, soot * 0.55 * smoothstep(0.25, 0.7, heart + g2.a * 0.4));
        diffuseColor.a = alpha * smoothstep(0.0, 0.12, open) * (1.0 - smoothstep(0.90, 1.0, max(abs(rxP.x), abs(rxP.y))));
        if (diffuseColor.a < 0.012) discard;
        rxHole = crack;
        float hot = rxJ.z * max(crack * (1.0 - wall * 0.7), jc * 0.25 * rxGlow) * (0.55 + 0.9 * g1.a); rxEm = vec3(1.0, 0.21, 0.028) * hot * hot * 2.6;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(rxWN, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rxEm;')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.0 - 0.7 * rxHole; reflectedLight.indirectSpecular *= 1.0 - rxHole;');
      // the maths above needs the lights before the lighting chunk declares them
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n');
    };
    M.customProgramCacheKey = () => 'cr-react-crack1';
    const m = new THREE.Mesh(G, M); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.renderOrder = 1; m.name = 'react_cracks'; g.scene.add(m);
    return { m, G, A, B, C, E, L: Array.from({ length: ND }, () => ({ on: false, age: 0, dur: 1, heat: 0, cool: 1, x: 0, z: 0, r: 0 })) };
  }

  // ================================================================ slabs
  function buildSlabs(g) {
    const n = 7, pos = [], nor = [], top = [], r = rngOf(9), ring = [], G = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const a = (i + (r() - .5) * .6) / n * 6.283, q = .40 + r() * .22; ring.push([Math.cos(a) * q, Math.sin(a) * q, .17 + r() * .05]); }
    const tri = (a, b, c, t) => { const u = new V3().subVectors(b, a), v = new V3().subVectors(c, a), k = u.cross(v).normalize(); for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(k.x, k.y, k.z); top.push(t); } };
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], A = new V3(a[0] * .9, a[2], a[1] * .9), B = new V3(b[0] * .9, b[2], b[1] * .9), A1 = new V3(a[0], a[2] - .07, a[1]), B1 = new V3(b[0], b[2] - .07, b[1]), A2 = new V3(a[0] * .72, -.32, a[1] * .72), B2 = new V3(b[0] * .72, -.32, b[1] * .72);
      tri(new V3(0, .2, 0), B, A, 1); tri(A, B, B1, .75); tri(A, B1, A1, .75); tri(A1, B1, B2, 0); tri(A1, B2, A2, 0);
    }
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('rxTop', new THREE.Float32BufferAttribute(top, 1));
    const side = new THREE.InstancedBufferAttribute(new Float32Array(NS * 3), 3); side.setUsage(THREE.DynamicDrawUsage); G.setAttribute('rxSide', side);
    const M = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .94, metalness: 0 }); M.envMapIntensity = .8;
    M.onBeforeCompile = function (sh) {
      window.injectTerrain(sh, this);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rxTop; attribute vec3 rxSide; varying vec4 rxS; varying vec3 rxO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrxS = vec4(rxSide, rxTop); rxO = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + instanceMatrix[3].xyz * 0.37;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 rxS; varying vec3 rxO; float rxh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float rxn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rxh(i), rxh(i + vec3(1,0,0)), f.x), mix(rxh(i + vec3(0,1,0)), rxh(i + vec3(1,1,0)), f.x), f.y), mix(mix(rxh(i + vec3(0,0,1)), rxh(i + vec3(1,0,1)), f.x), mix(rxh(i + vec3(0,1,1)), rxh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float rxg = rxn(rxO * 7.0) * 0.55 + rxn(rxO * 21.0) * 0.45; diffuseColor.rgb = mix(rxS.rgb, diffuseColor.rgb, smoothstep(0.35, 0.75, rxS.a + (rxg - 0.5) * 0.7)) * (0.55 + 0.9 * rxg);`);
    };
    M.customProgramCacheKey = () => 'cr-react-slab1';
    const m = new THREE.InstancedMesh(G, M, NS); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'react_slabs'; m.count = 0; g.scene.add(m);
    const z = new THREE.Matrix4().makeScale(0, 0, 0); z.elements[13] = -900; for (let i = 0; i < NS; i++) m.setMatrixAt(i, z);
    return { m, side, head: 0, live: 0, L: Array.from({ length: NS }, () => ({ on: false, age: 0, dur: 1, wait: 0, x: 0, z: 0, up: 0, rest: false, ax: 0, az: 0, tilt: 0, yaw: 0, sx: 1, sy: 1, sz: 1 })) };
  }

  // ================================================================ bits: thrown once, then the graphics card does the rest
  function buildBits(g) {
    const O = new THREE.OctahedronGeometry(.5, 0), G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', O.attributes.position); G.setAttribute('normal', O.attributes.normal);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, a); return a; };
    const P = at('rxP0'), V = at('rxV0'), S = at('rxS0'), C = at('rxC0'); for (let i = 0; i < NB; i++) { P.array[i * 4 + 3] = -99; V.array[i * 4 + 3] = .1; } G.instanceCount = NB;
    const M = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, metalness: 0, flatShading: true }); M.envMapIntensity = .8;
    M.onBeforeCompile = function (sh) {
      window.injectTerrain(sh, this); sh.uniforms.uRxTime = U.uRxTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 rxP0, rxV0, rxS0, rxC0; uniform float uRxTime; varying vec3 rxCol;
        mat3 rxTurn(vec3 a) { vec3 s = sin(a), c = cos(a); return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y); }`)
        .replace('#include <beginnormal_vertex>', `
        float ag = uRxTime - rxP0.w, life = rxV0.w, fl = step(0.5, rxS0.w), G9 = 17.0, sd = rxC0.w * 6.2832;
        float lnd = (rxV0.y + sqrt(max(0.0, rxV0.y * rxV0.y + 2.0 * G9 * rxP0.y))) / G9, tb = min(ag, lnd);
        float dr = (1.0 - exp(-2.4 * ag)) / 2.4, fall = 1.15 + 0.5 * rxC0.w;          // leaves drift
        vec3 mid = mix(rxP0.xyz + rxV0.xyz * tb - vec3(0.0, 0.5 * G9 * tb * tb, 0.0), rxP0.xyz + rxV0.xyz * dr + vec3(sin(ag * 2.3 + sd) * 0.35, -fall * ag, cos(ag * 1.9 + sd) * 0.35) * min(1.0, ag * 2.0), fl);
        mid.y = max(mid.y, 0.02 + 0.3 * rxS0.y); float still = fl > 0.5 ? step(mid.y, 0.03 + 0.3 * rxS0.y) : 0.0;
        vec3 an = mix(vec3(sd * 3.0, sd * 5.0, sd * 7.0) + vec3(5.0 + sd, 3.0, 7.0 - sd) * tb, vec3(sin(ag * 3.1 + sd) * 0.9, sd + ag * 1.3, cos(ag * 2.6 + sd) * 0.9) * (1.0 - still * 0.85), fl);
        mat3 T3 = rxTurn(an); vec3 objectNormal = T3 * (normal / max(rxS0.xyz, vec3(0.05)));`)
        .replace('#include <begin_vertex>', `float ex = ag < 0.0 || ag > life ? 0.0 : 1.0 - smoothstep(life * 0.8, life, ag); vec3 transformed = ex <= 0.0 ? vec3(0.0, -900.0, 0.0) : T3 * (position * rxS0.xyz * ex) + mid; rxCol = rxC0.rgb;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 rxCol;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= rxCol;');
    };
    M.customProgramCacheKey = () => 'cr-react-bit1';
    const m = new THREE.Mesh(G, M); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = 'react_bits'; g.scene.add(m);
    return { m, P, V, S, C, head: 0, until: 0, dirty: false };
  }
  // x, y (above the ground), z, velocity, size, life, leaf?, colour
  function bit(X, x, y, z, vx, vy, vz, sx, sy, sz, life, leaf, c) {
    const B = X.bits, i = B.head * 4, k = .75 + R() * .5; B.head = (B.head + 1) % NB; B.P.array.set([x, y, z, X.t], i); B.V.array.set([vx, vy, vz, life], i); B.S.array.set([sx, sy, sz, leaf ? 1 : 0], i); B.C.array.set([c[0] * k, c[1] * k, c[2] * k, R()], i);
    B.until = Math.max(B.until, X.t + life); B.dirty = true; stats.bits++;
  }

  // ================================================================ birds: a few leave the crowns, and that is that for a while
  const NF = 9;
  function buildBirds(g) {
    const G = new THREE.InstancedBufferGeometry(), p = [], w = [], T = (a, b, c, k) => { p.push(...a, ...b, ...c); w.push(...k); };
    T([0, 0, .20], [.045, 0, -.02], [-.045, 0, -.02], [0, 0, 0]); T([.045, 0, -.02], [.05, .005, -.22], [-.05, .005, -.22], [0, 0, 0]); T([.045, 0, -.02], [-.05, .005, -.22], [-.045, 0, -.02], [0, 0, 0]);
    for (const s of [1, -1]) { T([s * .03, 0, .09], [s * .24, 0, .06], [s * .03, 0, -.07], [0, 1, 0]); T([s * .24, 0, .06], [s * .46, 0, -.08], [s * .03, 0, -.07], [1, 2, 0]); }
    G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('rxWing', new THREE.Float32BufferAttribute(w, 1));
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(NF * 4), 4); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, a); return a; }, A = at('rxF0'), B = at('rxF1'); G.instanceCount = NF; for (let i = 0; i < NF; i++) A.array[i * 4 + 3] = -99;
    const M = new THREE.MeshBasicMaterial({ color: 0x15130f, side: THREE.DoubleSide }); M.onBeforeCompile = function (sh) {
      window.injectTerrain(sh, this); sh.uniforms.uRxTime = U.uRxTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rxWing; attribute vec4 rxF0, rxF1; uniform float uRxTime;').replace('#include <begin_vertex>', `
        float ag = uRxTime - rxF0.w, on = ag > 0.0 && ag < 8.0 ? min(1.0, ag * 8.0) * (1.0 - smoothstep(6.5, 8.0, ag)) : 0.0, sd = rxF1.w, tu = rxF1.x + sin(ag * 0.7 + sd * 6.0) * 0.35; vec2 fw = vec2(sin(tu), cos(tu));
        float fp = sin(ag * (19.0 + sd * 5.0) + sd * 30.0) * mix(1.0, 0.45, smoothstep(2.0, 5.0, ag)); vec3 q = position; q.y += abs(q.x) * (fp * 0.95 + 0.15) * step(0.5, rxWing) + (rxWing > 1.5 ? fp * 0.10 : 0.0); q *= 1.05 + 0.3 * sd;
        float run = rxF1.y * (ag - (1.0 - exp(-ag * 1.6)) * 0.5); vec3 transformed = on <= 0.0 ? vec3(0.0, -900.0, 0.0) : rxF0.xyz + vec3(fw.x * run, rxF1.z * (1.0 - exp(-ag * 0.55)) * 3.0 + sin(ag * 3.0 + sd * 9.0) * 0.12, fw.y * run) + (vec3(fw.y, 0.0, -fw.x) * q.x + vec3(fw.x, 0.25, fw.y) * q.z + vec3(0.0, q.y, 0.0)) * on;`);
    }; M.customProgramCacheKey = () => 'cr-react-bird1';
    const m = new THREE.Mesh(G, M); m.frustumCulled = false; m.name = 'react_birds'; g.scene.add(m); return { m, A, B, next: 0, until: 0 };
  }
  function flush(g, X, q) {
    const F = X.birds, PI = g.propInst; if (X.t < F.next || !PI) return; let n = 0;
    for (const key in PI) {
      const I = PI[key]; if (!I || !I.isInstancedMesh || !I.count || n >= NF) continue; const c = I.material && classify([].concat(I.material)[0]); if (c !== CLASS.tree) continue; const E = I.instanceMatrix.array;
      for (let i = 0; i < I.count && n < NF; i++) { const o = i * 16, x = E[o + 12], z = E[o + 14], d = Math.hypot(x - q.x, z - q.z); if (d < 5 || d > 30) continue; const H = Math.hypot(E[o + 4], E[o + 5], E[o + 6]), a = Math.atan2(x - q.x, z - q.z); for (let j = 0; j < 3 && n < NF; j++, n++) { F.A.array.set([x + (R() - .5) * 2, 4.2 * clamp(H, .6, 1.8) + R(), z + (R() - .5) * 2, X.t + d / 24 + R() * .5], n * 4); F.B.array.set([a + (R() - .5) * 1.3, 5 + R() * 2.5, 2 + R() * 1.6, R()], n * 4); } }
    }
    if (!n) return; for (let i = n; i < NF; i++) F.A.array[i * 4 + 3] = -99; F.A.needsUpdate = F.B.needsUpdate = true; F.next = X.t + 50; F.until = X.t + 10;
  }

  // ================================================================ the map: marks that heal, drawn from above
  const NM = 40;
  function buildMap() {
    const rt = new THREE.WebGLRenderTarget(MAPN, MAPN, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    const P = new THREE.PlaneGeometry(2, 2), G = new THREE.InstancedBufferGeometry(); G.index = P.index; G.setAttribute('position', P.attributes.position);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(NM * 4), 4); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, a); return a; };
    const A = at('mA'), B = at('mB'), C = at('mC'); G.instanceCount = 0;
    const M = new THREE.ShaderMaterial({ uniforms: { uC: U.uRxC }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 mA, mB, mC; uniform vec4 uC; varying vec2 q; varying vec4 c; varying vec3 h; void main() { vec2 s = vec2(mB.y, mB.y + mB.x), d = mB.zw; q = position.xy * s; h = vec3(mB.y, mB.x, mA.z); c = mC; vec2 w = mA.xy + d * q.y + vec2(d.y, -d.x) * q.x; vec2 u = (w - uC.xy) * uC.z * 2.0; gl_Position = vec4(u, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 q; varying vec4 c; varying vec3 h; void main() { float l = length(vec2(q.x, max(0.0, abs(q.y) - h.y))) / max(h.x, 0.01), a = atan(q.x, q.y + 0.0001); l += (sin(a * 5.0 + h.z) + sin(a * 11.0 - h.z * 2.0) * 0.6) * 0.045; gl_FragColor = c * vec4(1.0 - smoothstep(0.45, 1.0, l), 1.0 - smoothstep(0.35, 0.95, l), 1.0 - smoothstep(0.4, 1.0, l), 1.0 - smoothstep(0.80, 0.92, l)); }' });
    const s = new THREE.Scene(), m = new THREE.Mesh(G, M); m.frustumCulled = false; s.add(m); s.autoUpdate = false; U.uRxMap.value = rt.texture;
    return { rt, G, A, B, C, s, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), n: 0, wait: 0, fresh: 0, L: Array.from({ length: NM }, () => ({ on: false, age: 0, x: 0, z: 0, r: 0, half: 0, dx: 0, dz: 1, k: [0, 0, 0, 0] })) };
  }
  const HEAL = [11, 34, 13, 45], HOLD = [2.2, 10, 4, 20];       // seconds: flattened, scorched, frosted, cut
  function mark(X, x, z, r, half, dx, dz, f, sc, fr, cu) {
    const A = X.map; let q = null, old = -1; for (const s of A.L) { if (!s.on) { q = s; break; } if (s.age > old) { old = s.age; q = s; } }
    q.on = true; q.age = 0; q.x = x; q.z = z; q.r = r; q.half = half; q.dx = dx; q.dz = dz; q.k[0] = f; q.k[1] = sc; q.k[2] = fr; q.k[3] = cu; A.wait = 0; A.fresh = .45;
  }
  const _cc = new THREE.Color();
  function drawMap(g, X, dt) {
    const A = X.map; let n = 0; for (const s of A.L) if (s.on) { s.age += dt; n++; } if (!n) { if (U.uRxC.value.w) U.uRxC.value.w = 0; return; }
    const P = g.player.pos, c = U.uRxC.value; if (Math.hypot(P.x - c.x, P.z - c.y) > 8 || !c.w) A.wait = 0; A.fresh -= dt; A.wait -= dt; if (A.wait > 0 && A.fresh <= 0) return; A.wait = .22;
    const st = MAPM / MAPN; c.set(Math.round(P.x / st) * st, Math.round(P.z / st) * st, 1 / MAPM, 1); let i = 0;
    for (const s of A.L) {
      if (!s.on) continue; let live = 0; const o = i * 4, run = Math.min(1, .25 + s.age * 7);
      for (let k = 0; k < 4; k++) { const e = s.k[k] * (1 - sm((s.age - HOLD[k]) / HEAL[k])) * Math.min(1, s.age * (k ? 6 : 14) + .1); A.C.array[o + k] = e; live = Math.max(live, e); }
      if (live < .01) { s.on = false; continue; } if (Math.hypot(s.x - c.x, s.z - c.y) - s.half - s.r > MAPM * .7) continue;
      A.A.array[o] = s.x; A.A.array[o + 1] = s.z; A.A.array[o + 2] = s.x * 3.1 + s.z; A.B.array[o] = s.half * run; A.B.array[o + 1] = s.r * run; A.B.array[o + 2] = s.dx; A.B.array[o + 3] = s.dz; i++;
    }
    A.G.instanceCount = i; for (const a of [A.A, A.B, A.C]) { a.updateRange.count = Math.max(1, i) * 4; a.needsUpdate = true; }
    const r = g.renderer, rt = r.getRenderTarget(), al = r.getClearAlpha(), ac = r.autoClear; r.getClearColor(_cc); r.setRenderTarget(A.rt); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.autoClear = false;
    try { if (i) r.render(A.s, A.cam); } finally { r.autoClear = ac; r.setRenderTarget(rt); r.setClearColor(_cc, al); } stats.mapDraws++;
  }

  // ================================================================ events
  const NQ = 24, EV = () => ({ x: 0, z: 0, y: 0, r: 0, f: 0, kind: 'slam', half: 0, dx: 0, dz: 1, line: false, wave: false, bark: 0, t: -9, age: 99, reach: 1, own: false });
  function kindOf(hex, d) { const r = hex >> 16 & 255, g = hex >> 8 & 255, b = hex & 255; if (r > 200 && g < 150 && b < 110) return 'fire'; if (b > 200 && r < 190 && g > 170) return 'frost'; if (b > 200 && g < 150) return 'arcane'; return d || 'slam'; }
  const _p = new V3();
  GP.worldReact = function (pos, o) {
    const X = this._rx; if (!X || !pos || !X.tier || !(pos.x === pos.x) || X.busy) return; o = o || {}; const f = clamp(o.force ?? .5, 0, 1), P = this.player && this.player.pos; if (f < .05 || !P || Math.hypot(pos.x - P.x, pos.z - P.z) > 70) return;
    const r = Math.max(.4, o.r || 3), line = !!(o.dir && o.half > 0); stats.events++;
    // the same blow told twice (a crater, its dust and its shock ring) is one event
    for (let i = 0; i < X.qn; i++) { const q = X.q[i]; if (Math.hypot(q.x - pos.x, q.z - pos.z) < Math.max(1.8, Math.min(q.r, r) * .8) + (line ? o.half * .4 : 0) + q.half * .4 && !(q.line && line && Math.abs(q.dx * o.dir.x + q.dz * o.dir.z) < .5 * Math.hypot(o.dir.x, o.dir.z))) { stats.merged++; if (f > q.f && !o.wave || line && !q.line) { if (line || !q.line) { q.x = pos.x; q.z = pos.z; q.r = r; } if (line) put(q, o); if (o.kind) q.kind = o.kind; } q.f = Math.max(q.f, f); q.wave = q.wave && !!o.wave; q.bark = Math.max(q.bark, o.bark || 0); q.own = q.own || !!o.own; return; } }
    if (X.qn >= NQ) return; const q = X.q[X.qn++]; q.x = pos.x; q.z = pos.z; q.y = pos.y || 0; q.r = r; q.f = f; q.kind = o.kind || 'slam'; q.wave = !!o.wave; q.bark = o.bark || 0; q.own = !!o.own; q.line = false; q.half = 0; q.dx = 0; q.dz = 1; if (line) put(q, o);
  };
  function put(q, o) { const l = Math.hypot(o.dir.x, o.dir.z) || 1; q.line = true; q.half = o.half; q.dx = o.dir.x / l; q.dz = o.dir.z / l; }
  function wave(X, q, reach, f) {
    let e = null; const cap = X.tier > 1 ? NE : 4; for (let i = 0; i < cap; i++) { const s = X.ev[i]; if (s.age > 3.4) { e = s; break; } } if (!e) { let w = 9; for (let i = 0; i < cap; i++) { const s = X.ev[i], k = s.f * Math.exp(-s.age); if (k < w) { w = k; e = s; } } if (w > f) return; }
    e.x = q.x; e.z = q.z; e.half = q.half; e.dx = q.dx; e.dz = q.dz; e.f = f; e.age = 0; e.reach = reach;
  }
  function fire(g, X, q) {
    // a second blow on the same spot a moment later only shakes it again
    let again = false; for (const s of X.last) if (X.t - s.t < .2 && Math.hypot(s.x - q.x, s.z - q.z) < Math.max(1.6, s.r * .6) && !q.line) { if (q.f <= s.f * 1.15) { stats.merged++; return; } again = s.f >= .35; }
    const L = X.last[X.li = (X.li + 1) % X.last.length]; L.t = X.t; L.x = q.x; L.z = q.z; L.r = q.r; L.f = q.f;
    const hi = X.tier > 1, f = q.f, gy = g.terrainVisualHeight ? g.terrainVisualHeight(q.x, q.z) : 0, wl = (g.waterLevel ?? -99), wet = !(g.inCove && g.inCove()) && gy < wl - .08, s = surfaceAt(g, q.x, q.z), T = SURF[s];
    wave(X, q, 2.5 + 12 * f + q.r * .55, f * (q.kind === 'step' ? .7 : 1)); stats.last = { x: q.x, z: q.z, f, r: q.r, kind: q.kind, s: T.id, line: q.line };
    if (wet) { const n = Math.round((hi ? 26 : 12) * f); for (let i = 0; i < n; i++) { const a = R() * 6.283, v = 1 + R() * 3.4 * f; bit(X, q.x + Math.cos(a) * q.r * .3, .1, q.z + Math.sin(a) * q.r * .3, Math.cos(a) * v, 3 + R() * 6 * f, Math.sin(a) * v, .05 + R() * .05, .07 + R() * .1, .05, .9, false, [.55, .72, .78]); } return; }
    const fi = q.kind === 'fire', fr = q.kind === 'frost', cut = q.kind === 'cut', bl = q.kind === 'blast' || q.kind === 'storm';
    if (f >= .14) mark(X, q.x, q.z, q.r * (q.line ? 1.45 : 1.15), q.half, q.dx, q.dz, cut ? .35 : Math.min(1, .25 + f * 1.1) * (fi ? .5 : 1), fi ? .95 : bl ? .45 * f : 0, fr ? 1 : 0, cut ? 1 : 0);
    if (f >= .45) { leaves(g, X, q, hi ? 1 : .4); if (hi && f >= .6) flush(g, X, q); }
    if (q.wave || again || f < .35 || q.kind === 'step') return;
    crack(g, X, q, s); throwUp(g, X, q, s, hi); if (T.slab && f >= .5) heave(g, X, q, s, hi);
    if (g.flameGlowSprites && f >= .45) for (const w of g.flameGlowSprites) { const p = (w.mesh || w.sprite || w).position; if (!p || Math.hypot(p.x - q.x, p.z - q.z) > 5 + 10 * f) continue; if (w._rxB == null) { w._rxB = w.baseScale; X.fl.push(w); } w._rxT = X.t; w._rxF = f; }
    if (q.bark) splinters(X, q, q.bark * (hi ? 1 : .5));
  }
  function crack(g, X, q, s) {
    const D = X.dec, f = q.f; let d = null, w = -1; const cap = X.tier > 1 ? ND : 7; for (let i = 0; i < cap; i++) { const e = D.L[i]; if (!e.on) { d = e; break; } const k = e.age / e.dur; if (k > w) { w = k; d = e; } }
    const i = D.L.indexOf(d), o = i * 4, a = R() * 6.283, dx = q.line ? q.dx : Math.sin(a), dz = q.line ? q.dz : Math.cos(a), hot = s === SI.lava ? 1 : q.kind === 'fire' ? .55 : 0, W = q.line ? Math.max(1.5, q.half / AR) : q.r * 1.28;
    d.on = true; d.age = 0; d.dur = (X.tier > 1 ? 11 : 7) + 8 * f; d.heat = hot; d.cool = s === SI.lava ? .5 : 1.1; d.f = f; d.line = q.line; d.i = i; stats.cracks++;
    D.A.array.set([q.x, q.z, dx, dz], o); D.B.array.set([W, q.line ? Math.max(q.half, W) : W, (q.line ? 2 : 0) + (R() < .5 ? 1 : 0), 0], o); D.C.array.set([0, 1, hot, f], o); D.E.array[o] = s; D.dirty = true;
  }
  function throwUp(g, X, q, s, hi) {
    const T = SURF[s], n = Math.round((hi ? 34 : 14) * q.f * (q.line ? 1.5 : 1)), powder = s === SI.sand || s === SI.snow;
    for (let i = 0; i < n; i++) {
      const c = T.chip[(R() * T.chip.length) | 0], a = R() * 6.283, sd = R() < .5 ? -1 : 1, v = (1.2 + R() * 3.4) * (.5 + q.f), u = (R() * 2 - 1) * q.half, x0 = q.line ? q.x + q.dx * u + q.dz * sd * .35 : q.x + Math.cos(a) * q.r * (.2 + .5 * R()), z0 = q.line ? q.z + q.dz * u - q.dx * sd * .35 : q.z + Math.sin(a) * q.r * (.2 + .5 * R());
      const vx = q.line ? q.dz * sd * v + q.dx * (R() - .3) * 2 : Math.cos(a) * v, vz = q.line ? -q.dx * sd * v + q.dz * (R() - .3) * 2 : Math.sin(a) * v, k = (powder ? .05 : .06) + Math.pow(R(), 3) * (powder ? .10 : .20) * (.5 + q.f);
      bit(X, x0, .1, z0, vx, 2.4 + R() * 5.2 * (.35 + q.f), vz, k * (.8 + R() * .8), k * (.6 + R() * .5), k * (.8 + R() * .8), 2.2 + R() * 3.5, false, c);
    }
  }
  function splinters(X, q, k) {
    const n = Math.round(34 * k), B = [[.105, .070, .045], [.075, .050, .032], [.42, .31, .19], [.34, .24, .14]];
    for (let i = 0; i < n; i++) { const a = R() * 6.283, u = (R() * 2 - 1) * q.half * .8, v = 1.5 + R() * 4, big = R() < .3, pale = R() < .45; bit(X, q.x + q.dx * u + (R() - .5) * .6, .3 + R() * 1.1, q.z + q.dz * u + (R() - .5) * .6, Math.cos(a) * v + q.dx * 1.5, 2.5 + R() * 5.5, Math.sin(a) * v + q.dz * 1.5, .03 + R() * .05, .03 + R() * .03, big ? .45 + R() * .5 : .14 + R() * .25, 4 + R() * 4, false, B[pale ? 2 + (R() * 2 | 0) : R() * 2 | 0]); }
  }
  // leaves come off the trees the wave reaches
  const LEAF = [[.16, .24, .055], [.22, .26, .06], [.30, .24, .07], [.11, .18, .05]];
  function leaves(g, X, q, k) {
    const reach = 5 + 9 * q.f; let left = Math.round(46 * k * q.f); const PI = g.propInst; if (!PI) return;
    for (const key in PI) {
      if (left <= 0) return; const I = PI[key]; if (!I || !I.isInstancedMesh || !/oak|tree|maple|birch|bush|willow|elm|beech|ash/i.test(key)) continue; const c = I.material && classify([].concat(I.material)[0]); if (!c) continue; const E = I.instanceMatrix.array, bush = c === CLASS.bush;
      for (let i = 0; i < I.count && left > 0; i++) {
        const o = i * 16, x = E[o + 12], z = E[o + 14], d = Math.hypot(x - q.x, z - q.z) - q.half * .6; if (d > reach) continue; const H = Math.hypot(E[o + 4], E[o + 5], E[o + 6]), n = Math.min(left, 2 + Math.round((bush ? 4 : 11) * k * (1 - d / reach))); left -= n;
        for (let j = 0; j < n; j++) { const a = R() * 6.283, rr = (bush ? .5 : 1.7) * Math.sqrt(R()) * Math.min(2, H); bit(X, x + Math.cos(a) * rr, (bush ? .7 : 2.6 + R() * 2.6) * clamp(H, .5, 2), z + Math.sin(a) * rr, (R() - .5) * 1.6, .4 + R(), (R() - .5) * 1.6, .10 + R() * .05, .012, .15 + R() * .07, 4.5 + R() * 3, true, LEAF[R() * 4 | 0]); }
      }
    }
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new V3(), _ax = new V3(), _c = new THREE.Color(), UP = new V3(0, 1, 0);
  function heave(g, X, q, s, hi) {
    const S = X.slab, T = SURF[s], n = Math.min(26, Math.round((hi ? 1 : .5) * T.slab * (q.line ? 5 + q.half * 3.2 * q.f : 4 + q.r * 2.1 * q.f)));
    for (let i = 0; i < n; i++) {
      const k = S.head; S.head = (S.head + 1) % NS; const e = S.L[k]; let x, z, nx, nz, far;
      if (q.line) { const u = (R() * 2 - 1) * .86, sd = i % 2 ? 1 : -1, off = .30 + R() * .42; nx = q.dz * sd; nz = -q.dx * sd; x = q.x + q.dx * u * q.half + nx * off; z = q.z + q.dz * u * q.half + nz * off; far = Math.abs(u) * q.half; }
      else { const a = (i + R() * .8) / n * 6.283, r = q.r * (.28 + .5 * Math.sqrt(R())); nx = Math.cos(a); nz = Math.sin(a); x = q.x + nx * r; z = q.z + nz * r; far = r; }
      const big = (.38 + .62 * R() * R() + .25 * q.f) * (q.line ? .95 : clamp(q.r / 3.2, .65, 1.5));
      e.on = true; e.rest = false; e.age = 0; e.wait = far / 34; e.dur = (hi ? 9 : 6) + 6 * q.f + R() * 3; e.x = x; e.z = z; e.ax = nz; e.az = -nx; e.tilt = (.20 + R() * .42) * (.55 + .6 * q.f); e.yaw = R() * 6.283; e.sx = big * (.8 + R() * .5); e.sz = big * (.7 + R() * .5); e.sy = big * (.65 + R() * .45); e.up = .02 + .09 * R() * q.f * (q.line ? 1.4 : 1);
      const v = .8 + R() * .4; S.m.setColorAt(k, _c.setRGB(T.top[0] * v, T.top[1] * v, T.top[2] * v)); S.side.setXYZ(k, T.soil[0] * v * 1.15, T.soil[1] * v * 1.15, T.soil[2] * v * 1.15); stats.slabs++;
    }
    S.m.instanceColor.needsUpdate = S.side.needsUpdate = true;
  }

  // ================================================================ every frame
  function tick(g, X, dt) {
    X.t += dt; U.uRxTime.value = X.t;
    if (X.warm > 0 && --X.warm === 0) { X.dec.G.instanceCount = 0; X.dec.m.visible = X.slab.m.visible = X.bits.m.visible = X.birds.m.visible = false; }
    X.busy = true; for (let i = 0; i < X.qn; i++) fire(g, X, X.q[i]); X.qn = 0; X.busy = false;
    let n = 0; for (let i = 0; i < NE; i++) { const e = X.ev[i]; if (e.age > 3.4) continue; e.age += dt; U.uRxA.value[n].set(e.x, e.z, e.age, e.reach); U.uRxB.value[n].set(e.f, e.half, e.dx, e.dz); n++; } U.uRxN.value = n;
    drawMap(g, X, dt);
    const D = X.dec; let top = 0; for (let i = 0; i < ND; i++) {
      const d = D.L[i]; if (!d.on) continue; d.age += dt; const o = i * 4, u = d.age / d.dur; if (u >= 1) { d.on = false; D.C.array[o + 1] = 0; D.dirty = true; continue; } top = i + 1;
      // out in a tenth of a second (a long fissure takes a little longer), a breath of settling, then it fills in from the ends
      const run = 1.15 * (1 - Math.pow(1 - Math.min(1, d.age / (d.line ? .16 : .11)), 2)), open = (1 - .10 * sm(d.age / 1.4)) * (1 - sm((u - .5) / .5)); D.C.array[o] = run; D.C.array[o + 1] = Math.max(.0005, open); D.C.array[o + 2] = d.heat * Math.exp(-d.age * d.cool); D.dirty = true;
    }
    if (X.warm <= 0) { D.G.instanceCount = top; D.m.visible = top > 0; } if (D.dirty) { D.dirty = false; for (const a of [D.A, D.B, D.C, D.E]) a.needsUpdate = true; }
    const S = X.slab; let live = 0, moved = false; for (let k = 0; k < NS; k++) {
      const e = S.L[k]; if (!e.on) continue; live = k + 1; e.age += dt; const a = e.age - e.wait, end = e.age - (e.dur - 3); if (e.rest && end < 0) continue; moved = true;
      if (end >= 3) { e.on = false; _m.makeScale(0, 0, 0); _m.elements[13] = -900; S.m.setMatrixAt(k, _m); continue; }
      const t = clamp(a / .13, 0, 1), over = a > .13 ? Math.exp(-(a - .13) * 9) * Math.cos((a - .13) * 16) * .35 : 0, h = t * t * (3 - 2 * t) * (1 + over), sink = sm(end / 3); if (a > .9) e.rest = true;
      _q.setFromAxisAngle(UP, e.yaw); _q2.setFromAxisAngle(_ax.set(e.ax, 0, e.az), e.tilt * h * (1 - .8 * sink)); _q.premultiply(_q2); _s.set(e.sx, e.sy, e.sz); _p.set(e.x, (-.20 * e.sy) * (1 - h) + (e.up - .10 * e.sy) * h - .3 * e.sy * sink, e.z); S.m.setMatrixAt(k, _m.compose(_p, _q, _s));
    }
    if (X.warm <= 0) { S.m.count = live; S.m.visible = live > 0; } if (moved) S.m.instanceMatrix.needsUpdate = true;
    const B = X.bits; if (B.dirty) { B.dirty = false; for (const a of [B.P, B.V, B.S, B.C]) a.needsUpdate = true; } if (X.warm <= 0) { B.m.visible = X.t < B.until; X.birds.m.visible = X.t < X.birds.until; }
    for (let i = X.fl.length - 1; i >= 0; i--) { const w = X.fl[i], a = X.t - w._rxT, k = Math.exp(-a * 2.4) * w._rxF; w.baseScale = w._rxB * (1 - k * (.5 + .3 * Math.sin(a * 27))); if (a > 2) { w.baseScale = w._rxB; w._rxB = null; X.fl.splice(i, 1); } }
    trunks(g, X, dt); feet(g, X, dt);
  }
  function hush(X) { X.qn = 0; U.uRxN.value = 0; U.uRxC.value.w = 0; X.dec.m.visible = X.slab.m.visible = X.bits.m.visible = X.birds.m.visible = false; X.birds.until = X.bits.until = 0; for (const e of X.ev) e.age = 99; for (const d of X.dec.L) d.on = false; for (const s of X.slab.L) s.on = false; for (const s of X.map.L) s.on = false; }

  // ---- broken trunks (Grimtooth's club, Thornback's falling timber): read where the wood is, answer where it lands
  const _a = new V3(), _b = new V3(), _d = new V3();
  function trunks(g, X, dt) {
    const near = g.monsters; if (!near) return; X.look = (X.look || 0) - dt; if (X.look < 0) { X.look = .5; X.wood.length = 0; for (const m of near) if (m._duel && m._duel.logs || m._tb && m._tb.logs) X.wood.push(m); }
    for (const m of X.wood) {
      const G = m._duel && m._duel.logs, Tb = m._tb && m._tb.logs;
      if (G) {
        const mv = m._duel.mv; if (mv && mv.id === 'club') for (const at of [1.86, 2.56]) if (m._duel.t >= at && (m._rxT || 0) < at && m._duel.t - at < .2) g.worldReact(_a.set(m.pos.x + Math.sin(m.yaw) * 3, 0, m.pos.z + Math.cos(m.yaw) * 3), { r: 4.4, force: .34, wave: true, kind: 'step' }); m._rxT = mv && mv.id === 'club' ? m._duel.t : 0;
        for (const L of G) wood(g, L, L.st, L.mesh, 4.6, 1);
      }
      if (Tb) for (const L of Tb) { const st = L.st ? 'stand' : 'fall'; wood(g, L, st, L.M, 4.6, 1.25); }
    }
  }
  function wood(g, L, st, M, len, sc) {
    const was = L._rx; L._rx = st; const p = M.position;
    if (st === 'stand' && was === 'fall') g.worldReact(p, { r: 2.3 * sc, force: .72, bark: .7 });
    else if (st === 'held' && was === 'stand') g.worldReact(p, { r: 1.7, force: .55, bark: .4 });
    else if (st === 'gone' && (was === 'fly' || was === 'held') && L._rxD) {
      // it breaks along its length: the ground splits the way the trunk was lying
      const d = L._rxD, c = L._rxAt; g.worldReact(_a.set(c.x + d.x * 1.2, 0, c.z + d.z * 1.2), { r: 1.7, half: 4.6, dir: d, force: 1, bark: 1.6, own: true }); L._rxD = null; L._rxDust = 1; rollDust(g, _a, d, 4.2);
    }
    if (st !== 'fly' && st !== 'held') return;
    // either end touching the ground on its way round
    _d.set(0, 1, 0).applyQuaternion(M.quaternion); const gy = (x, z) => g.terrainVisualHeight ? g.terrainVisualHeight(x, z) || 0 : 0; _b.copy(p).addScaledVector(_d, len); const lo = Math.min(p.y - gy(p.x, p.z), _b.y - gy(_b.x, _b.z)), end = p.y - gy(p.x, p.z) < _b.y - gy(_b.x, _b.z) ? p : _b;
    const D = L._rxD || (L._rxD = new V3()), C = L._rxAt || (L._rxAt = new V3()); C.copy(p).addScaledVector(_d, len * .5);
    if (st === 'fly' && L.v) { D.copy(L.v).setY(0); if (D.lengthSq() < .01) D.set(0, 0, 1); D.normalize(); } else { D.set(_d.x, 0, _d.z); if (D.lengthSq() < .02) D.set(0, 0, 1); D.normalize(); }
    const down = lo < .30; if (down && !L._rxDn) g.worldReact(end, st === 'fly' ? { r: 1.1, half: 1.9, dir: D, force: .62, bark: .5 } : { r: 1.6, force: .42, bark: .2 }); L._rxDn = down;
  }
  function rollDust(g, c, d, half) { const X = g._rx; if (!X) return; X.busy = true; try { for (const u of [-.75, 0, .75]) for (const s of [-1, 1]) dust0.call(g, c.x + d.x * u * half + d.z * s * 1.1, c.z + d.z * u * half - d.x * s * 1.1, 1, X.tier > 1 ? 1.9 : 1.3); } finally { X.busy = false; } }

  // ---- Thornback's charge leaves torn prints; the hero's own landings stir the grass
  function feet(g, X, dt) {
    for (const m of X.big) { const F = m._tb; if (!F || m.dead) continue; const v = (F.st === 'rush' || F.st === 'skid') && F.v > 5 ? F.v : 0; if (!v) { m._rxRun = 0; continue; } m._rxRun = (m._rxRun || 0) - v * dt; if (m._rxRun <= 0) { m._rxRun = 4.6; m._rxSd = -(m._rxSd || 1); const s = Math.sin(m.yaw), c = Math.cos(m.yaw); g.worldReact(_a.set(m.pos.x + s * 2 + c * 1.9 * m._rxSd, 0, m.pos.z + c * 2 - s * 1.9 * m._rxSd), { r: 1.7, force: .5 }); } }
    if ((X.scan = (X.scan || 0) - dt) < 0) { X.scan = .5; X.big.length = 0; for (const m of g.monsters || []) if (m._tb) X.big.push(m); }
    const p = g.player; if (!p) return; const y = p.pos.y; if (y > .05) X.high = Math.max(X.high, y); else if (X.high > .7) { g.worldReact(p.pos, { r: 1.2 + X.high * .15, force: clamp(.10 + X.high * .035, .1, .3), wave: true, kind: 'step' }); X.high = 0; } else X.high = 0;
  }

  // ================================================================ what already existed, now with an answer
  const wrap = (n, f) => { const o = GP[n]; if (typeof o !== 'function') return; GP[n] = function () { return f.call(this, o, arguments); }; };
  const on = (g) => { const X = g._rx; return X && X.tier && !X.busy ? X : null; };
  const dust0 = GP.spawnDustBillow || function () {};
  wrap('spawnDebrisBurst', function (o, a) { const X = this._rx; if (X && X.mute) return; return o.apply(this, a); });
  wrap('impactGround', function (o, a) { const X = on(this); if (X) X.mute = true; let r; try { r = o.apply(this, a); } finally { if (X) X.mute = false; } if (X && a[0]) this.worldReact(a[0], { r: a[1] || 3, force: clamp(.30 + (a[1] || 3) * .105, .4, 1), kind: kindOf(a[2] || 0) }); return r; });
  wrap('spawnGroundGouge', function (o, a) {
    const q = a[1] || {}, X = on(this); if (!X || !a[0]) return o.apply(this, a);
    if (!q.radial) { this.worldReact(a[0], { r: (q.width || 4.8) * .75, half: (q.length || 30) * .48, dir: { x: Math.sin(q.yaw || 0), z: Math.cos(q.yaw || 0) }, force: .8, kind: 'cut', wave: true }); return o.apply(this, a); }
    this.worldReact(a[0], { r: (q.width || 5) * .46, force: clamp(.30 + (q.width || 5) * .05, .4, 1), kind: q.pull ? 'arcane' : kindOf(q.color || 0), wave: !!q.pull }); if (q.pull) return o.apply(this, a);     // the black hole keeps its own
  });
  wrap('spawnDustBillow', function (o, a) { if (on(this)) this.worldReact(_p.set(a[0], 0, a[1]), { r: 1 + (a[3] || 1.4) * .6, force: Math.min(.32, .05 + (a[2] || 1) * (a[3] || 1.4) * .03), wave: true }); return o.apply(this, a); });
  wrap('cameraKick', function (o, a) { if (on(this) && a[0]) this.worldReact(a[0], { r: 2, force: Math.min(.34, (a[1] || 0) * .11), wave: true }); return o.apply(this, a); });
  wrap('vfxShock', function (o, a) {
    const [p, r1, h, col, , q] = a; if (on(this) && p && !(q && q.axis) && p.y < 1.2) { const hard = r1 >= 4 && h >= 1.4 && ((q && q.dur) || .45) <= .5; this.worldReact(p, { r: hard ? r1 * .42 : r1 * .4, force: hard ? clamp(.36 + r1 * .02, .4, .6) : Math.min(.3, r1 * .032), kind: hard ? kindOf(col || 0) : 'slam', wave: !hard }); }
    return o.apply(this, a);
  });
  wrap('spawnCelExplosion', function (o, a) { const q = a[1] || {}; if (on(this) && a[0]) this.worldReact(a[0], { r: (q.radius || 8.5) * .55, force: clamp(.35 + (q.radius || 8.5) * .05, .4, .95), kind: q.midCol && kindOf(q.midCol) !== 'fire' ? 'blast' : 'fire' }); return o.apply(this, a); });
  // breath: the ground under it burns, a few metres at a time as the fire walks out
  wrap('bfxScorch', function (o, a) { const X = on(this), [f, d, len, w, sweep] = a; if (X && f && d) { const l = Math.hypot(d.x, d.z) || 1, dir = { x: d.x / l, z: d.z / l }, n = Math.max(1, Math.round(len / 5)), g = this; for (let i = 0; i < n; i++) X.later.push({ t: X.t + (sweep || .3) * (i + .5) / n, x: f.x + dir.x * len * (i + .5) / n, z: f.z + dir.z * len * (i + .5) / n, o: { r: w * .5, half: len / n * .6, dir, force: .34, kind: 'fire', wave: true } }); if (X.later.length > 40) X.later.splice(0, X.later.length - 40); } return o.apply(this, a); });

  // ================================================================ start, stop, follow the graphics setting
  function start(g) {
    const t0 = performance.now(), tex = bakeCracks(), pl = bakePlates(); const X = { t: 0, tier: 0, qn: 0, q: Array.from({ length: NQ }, EV), ev: Array.from({ length: NE }, EV), last: Array.from({ length: 10 }, EV), li: 0, later: [], fl: [], mute: false, wood: [], big: [], high: 0, busy: false, warm: 90 };
    X.dec = buildDecals(g, tex, pl); X.slab = buildSlabs(g); X.bits = buildBits(g); X.birds = buildBirds(g); X.map = buildMap(); X.dec.G.instanceCount = 1; X.slab.m.count = 1; g._rx = X; stats.bake = +(performance.now() - t0).toFixed(1);
    const r = g.renderer, rt = r.getRenderTarget(); try { X.map.G.instanceCount = 1; r.setRenderTarget(X.map.rt); r.clear(); r.render(X.map.s, X.map.cam); r.clear(); r.initTexture && (r.initTexture(tex), r.initTexture(pl)); } finally { r.setRenderTarget(rt); } return X;
  }
  const init = GP.initMMOWorld; GP.initMMOWorld = function () { const r = init.apply(this, arguments); try { patchGrass(this); patchWater(this); if (!this._rx && this.renderer && this.scene) start(this); } catch (e) { stats.failed = String(e); console.warn('[React]', e); } return r; };
  const upd = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = upd.apply(this, arguments), X = this._rx; if (!X || stats.failed) return r;
    try {
      const t0 = performance.now(), T = this.player ? tier(this) : 0; if (T !== X.tier) { if (!T) hush(X); X.tier = T; }
      const S = this._gsc; if (S && !S._rx) { S._rx = true; for (const k in S.m) S.m[k].material.userData.rxK = CLASS.loose; }
      if (T) { for (let i = X.later.length - 1; i >= 0; i--) { const q = X.later[i]; if (X.t >= q.t) { X.later.splice(i, 1); this.worldReact(q, q.o); } } tick(this, X, Math.min(dt || 0, .1)); }
      stats.ms += (performance.now() - t0 - stats.ms) * .05;
    } catch (e) { stats.failed = String(e && e.stack || e); console.warn('[React]', e); hush(X); X.tier = 0; }
    return r;
  };
})();
