/* =============================================================================
 * mmo_lively.js — small touches of life in the painted world
 *  beams     soft shafts of light falling past the crowns of nearby trees (one draw)
 *  vines     strands hanging under the crowns beside the roads (one draw)
 *  wings     butterflies by day; a flock on the ground that takes off when you walk up to it (two draws)
 *  fish      a small shoal in the shallows; it scatters, and now and then one jumps (one draw)
 *  Everything belongs to a fixed spot in the world or follows the player, is local to this screen, has no
 *  collision and loads no files. High graphics: all of it. Medium: about half. Low, phones: nothing.
 *  Test: ?lively=0
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  if (!(window.CR_PAINT && CR_PAINT.on) || new URLSearchParams(location.search).get('lively') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype, SEA = -2, TAU = 6.2832;
  // per region: b shafts of light, v vines, f butterfly colours (n how many), w birds [body, wing], k fish colours
  const Z = {
    meadows:     { b: .55, v: .22, n: .30, f: [0xffffff, 0xffd84a, 0x7cc4ff, 0xff9a5c], w: [0xf6efe2, 0xb08a62], k: [0xff8a3c, 0xf4f0e6, 0x33485e] },
    whisperwood: { b: .85, v: .60, n: .34, f: [0x7fe3ff, 0xc9a2ff, 0xfff2a8, 0xffa8dc], w: [0x5a7ea8, 0x2f4870], k: [0x2f5a58, 0x8fd0b8, 0xe8b04a] },
    catacombs:   { b: .50, v: .40, n: .12, f: [0xe6ebe2, 0xb9c6c9], w: [0x33363d, 0x1f2227], k: [0x44545a, 0x8ea4a4] },
    badlands:    { b: .20, v: 0, n: .06, f: [0xffa23c, 0xffd27a], w: [0x5a3c2c, 0x35241d], k: [0xc87a3c, 0x6a4a38] },
    frostpeak:   { b: .55, v: 0, n: 0, f: [0xffffff], w: [0xffffff, 0xb8cde0], k: [0x7fa8c8, 0xd8e8f4] },
    breach:      { b: .30, v: 0, n: .12, f: [0xc79bff, 0x7fb4ff], w: [0x4a4470, 0x2c2850], k: [0x8a7cf0, 0x5fd0ff] },
    citadel:     { b: .30, v: 0, n: .10, f: [0xffc4ec, 0xc7a6ff], w: [0x3c3a50, 0x22212f], k: [0x9a86d8, 0xe0c8f0] }
  };
  const CAP = { beam: [0, 12, 28], vine: [0, 16, 36], fly: [0, 7, 16], bird: [0, 5, 9], fish: [0, 4, 8] };
  const hash = (x, z, k) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0];
  const U = { uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uKey: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uRho: { value: .004 }, uBeam: { value: new THREE.Color() } };
  const L = window.CR_LIVELY = { U, Z, stats: { ms: 0, beams: 0, vines: 0 } };

  // ---- light shafts: a sheet that always turns its face to you, standing on the line from crown to ground ----
  const BEAM_V = `
    uniform vec3 uSun; uniform float uT; attribute vec4 iA, iB; varying vec2 vQ; varying float vP, vK;
    void main() {
      vec3 D = normalize(vec3(uSun.x, max(uSun.y, .42), uSun.z)); vec2 h = normalize(D.xz + 1e-5);
      float H = iA.w * 5.0, run = H / D.y;
      vec3 foot = iA.xyz + vec3(-h.y, 0., h.x) * iB.x - vec3(D.x, 0., D.z) * run * iB.w;
      vec3 c = foot + D * run * 1.06 * position.y, eye = c - cameraPosition; float d = length(eye);
      c += normalize(cross(D, eye)) * position.x * iB.y * mix(1.25, .75, position.y);
      vQ = position.xy; vP = iB.z;
      float toward = max(dot(eye / d, D), 0.);
      vK = smoothstep(2.5, 8., d) * (1. - smoothstep(34., 50., d)) * mix(.55, 1.7, toward * toward) * (.72 + .28 * sin(uT * .35 + iB.z * 6.28));
      gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.);
    }`;
  const BEAM_F = `
    uniform vec3 uBeam; uniform float uT; varying vec2 vQ; varying float vP, vK;
    float h1(float n) { return fract(sin(n * 91.7) * 4375.5); }
    float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
    void main() {
      float e = 1. - vQ.x * vQ.x, s = n1(vQ.x * 3.1 + vP * 40. + uT * .10) * .6 + n1(vQ.x * 7.3 - vP * 23. - uT * .07) * .4;
      float a = e * e * smoothstep(.22, .82, s) * smoothstep(0., .16, vQ.y) * smoothstep(1., .50, vQ.y) * vK;
      gl_FragColor = vec4(uBeam * a, 1.);
    }`;

  // ---- everything that moves: birds and butterflies fold their wings, fish bend, vines sway ----
  const LIFE_V = `
    uniform float uT; attribute vec4 iP, iQ; attribute vec3 iC, aC; attribute float aW; varying vec3 vN, vC; varying float vD;
    void main() {                                       // iP place + heading · iQ pitch, wing angle, size, phase
      vec3 p = position, n = normal;
      #ifdef VINE
        float hang = -p.y; p.xz += vec2(sin(uT * 1.1 + iQ.w * 6.28 + p.y * .7), cos(uT * .8 + iQ.w * 9. + p.y * .6)) * .055 * hang * (.6 + .4 * sin(uT * .33 + iQ.w * 5.));
      #elif defined( FISH )
        float b = sin(uT * iQ.y + iQ.w * 6.28 + p.z * 7.); p.x += b * .10 * smoothstep(.12, -.42, p.z);
      #else
        float sg = sign(aW), wx = abs(p.x);
        if (aW != 0. && iQ.y > 2.) { p = vec3(sg * (.058 - .10 * wx), .046 - .05 * wx, p.z * .55 - wx * .60 + .03); n = vec3(sg * .75, .66, 0.); }   // folded along the back
        float a = iQ.y > 2. ? 0. : iQ.y * aW, ca = cos(a), sa = sin(a); if (aW != 0. && iQ.y <= 2.) { p = vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z); n = vec3(n.x * ca - n.y * sa, n.x * sa + n.y * ca, n.z); }
      #endif
      p *= iQ.z; float cp = cos(iQ.x), sp = sin(iQ.x), cy = cos(iP.w), sy = sin(iP.w);
      p = vec3(p.x, p.y * cp + p.z * sp, p.z * cp - p.y * sp); n = vec3(n.x, n.y * cp + n.z * sp, n.z * cp - n.y * sp);
      p = vec3(p.x * cy + p.z * sy, p.y, p.z * cy - p.x * sy); vN = vec3(n.x * cy + n.z * sy, n.y, n.z * cy - n.x * sy);
      vec4 v = viewMatrix * vec4(p + iP.xyz, 1.); vD = -v.z; vC = iC * aC; gl_Position = projectionMatrix * v;
    }`;
  const LIFE_F = `
    uniform vec3 uSun, uKey, uAmb, uFog; uniform float uRho; varying vec3 vN, vC; varying float vD;
    void main() {
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float l = dot(n, uSun); 
      #ifdef LEAFY
        l = l * .5 + .5;                                // light comes through leaves and wings
      #endif
      vec3 c = vC * (uKey * smoothstep(-.45, .40, l) + uAmb * (.95 + .2 * n.y));
      float f = uRho * vD; gl_FragColor = vec4(mix(uFog, c, exp(-f * f)), 1.);
    }`;
  const lifeMat = (defines) => new THREE.ShaderMaterial({ uniforms: U, defines, vertexShader: LIFE_V, fragmentShader: LIFE_F, side: THREE.DoubleSide });
  // triangles: [x,y,z ...9], wing weight, colour multiplier
  function model(tris) {
    const P = [], N = [], C = [], W = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const [q, w, col] of tris) {
      a.fromArray(q, 0); b.fromArray(q, 3).sub(a); c.fromArray(q, 6).sub(a); b.cross(c).normalize();
      for (let k = 0; k < 3; k++) { P.push(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]); N.push(b.x, b.y, b.z); const m = Array.isArray(col[0]) ? col[k] : col; C.push(m[0], m[1], m[2]); W.push(w); }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); return g;
  }
  // a closed body from rings of four points along z: [z, half width, half height, y]
  function hull(rings, top, low) {
    const T = [], P = rings.map(([z, w, h, y]) => [[0, y + h, z], [w, y, z], [0, y - h, z], [-w, y, z]]);
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < 4; k++) { const a = P[i][k], b = P[i][(k + 1) % 4], c = P[i + 1][(k + 1) % 4], d = P[i + 1][k], m = k === 0 || k === 3 ? top : low; T.push([[...a, ...c, ...b], 0, m], [[...a, ...d, ...c], 0, m]); }
    return T;
  }
  const two = (f) => [1, -1].flatMap((s) => f(s));
  const birdGeo = () => model([
    ...hull([[.215, .010, .010, .075], [.185, .036, .036, .080], [.140, .040, .040, .078], [.105, .034, .036, .050], [.050, .064, .062, .012], [-.07, .058, .054, 0], [-.18, .012, .010, .006]], [.92, .92, .94], [1.1, 1.08, 1.04]),
    [[0, .088, .21, .013, .070, .21, 0, .066, .270], 0, [1.1, .50, .10]], [[0, .088, .21, 0, .066, .270, -.013, .070, .21], 0, [1.1, .50, .10]],
    ...two((s) => [[[s * .038, .092, .186, s * .030, .100, .176, s * .036, .084, .172], 0, [.02, .02, .03]], [[s * .024, -.03, .0, s * .034, -.03, .0, s * .028, -.125, .045], 0, [1.0, .42, .20]], [[s * .028, -.125, .045, s * .010, -.128, .085, s * .046, -.128, .085], 0, [1.0, .42, .20]]]),
    [[-.03, .012, -.16, .03, .012, -.16, .055, .014, -.30], 0, [.55, .5, .5]], [[-.03, .012, -.16, .055, .014, -.30, -.055, .014, -.30], 0, [.55, .5, .5]],
    ...two((s) => [[[s * .03, .03, .08, s * .19, .036, .09, s * .03, .03, -.07], s * .7, [.8, .78, .76]], [[s * .19, .036, .09, s * .20, .034, -.05, s * .03, .03, -.07], s * .7, [.62, .6, .6]], [[s * .19, .036, .09, s * .37, .040, -.03, s * .20, .034, -.05], s, [.34, .32, .34]]])
  ]);
  const flyGeo = () => { const d = [.16, .10, .10], m = [1, 1, 1], q = [.8, .74, .7]; return model([
    ...hull([[.075, .002, .002, 0], [.03, .009, .009, 0], [-.07, .003, .003, 0]], [.12, .09, .08], [.12, .09, .08]),
    ...two((s) => [[[s * .005, 0, .03, s * .13, 0, .125, s * .155, 0, .055], s, [m, d, d]], [[s * .005, 0, .03, s * .155, 0, .055, s * .10, 0, .0], s, [m, d, m]], [[s * .005, 0, .03, s * .10, 0, 0, s * .005, 0, -.02], s, [m, m, q]], [[s * .005, 0, .0, s * .10, 0, -.02, s * .095, 0, -.10], s, [q, m, d]], [[s * .005, 0, .0, s * .095, 0, -.10, s * .03, 0, -.10], s, [q, d, m]]])
  ]); };
  const fishGeo = () => model([
    ...hull([[.27, .006, .010, 0], [.17, .040, .060, 0], [.02, .050, .078, 0], [-.16, .022, .034, 0], [-.24, .008, .018, 0]], [1, 1, 1], [1.25, 1.2, 1.15]),
    [[0, .01, -.22, 0, .085, -.36, 0, 0, -.31], 0, [.8, .8, .8]], [[0, -.01, -.22, 0, 0, -.31, 0, -.085, -.36], 0, [.8, .8, .8]], [[0, .06, .08, 0, .125, -.03, 0, .055, -.08], 0, [.7, .7, .7]]
  ]);
  function vineGeo() {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, T = [], N = 9;
    for (let v = 0; v < N; v++) {
      const a = (v / (N - 1) - .5) * 2.6 + (r() - .5) * .2, R = .95, x = Math.sin(a) * R, z = Math.cos(a) * R - R + (r() - .5) * .3, len = .9 + r() * 1.5, bark = [.30, .24, .14];
      T.push([[x - .009, 0, z, x + .009, 0, z, x, -len, z], 0, bark], [[x, 0, z - .009, x, 0, z + .009, x, -len, z], 0, bark]);
      for (let y = .10, k = 0; y < len; y += .075 + r() * .04, k++) {
        const b = k * 2.4 + r(), l = (.19 + .09 * r()) * (1.1 - .45 * y / len), w = l * .42, dx = Math.cos(b), dz = Math.sin(b), y0 = -y, g = .72 + .5 * r(), t = r() < .05 ? 1 : 0, base = [.20 * g, .44 * g, .09 * g], tip = [.50 * g, .82 * g, .17 * g];
        const A = [x, y0, z], M1 = [x + dx * l * .55 - dz * w, y0 - l * .30, z + dz * l * .55 + dx * w], M2 = [x + dx * l * .55 + dz * w, y0 - l * .30, z + dz * l * .55 - dx * w], E = [x + dx * l, y0 - l * .85, z + dz * l], f = [1.1, .62, .80];
        T.push([[...A, ...M1, ...E], 0, t ? f : [base, tip, tip]], [[...A, ...E, ...M2], 0, t ? f : [base, tip, base]]);
      }
    }
    return model(T);
  }

  function layer(scene, name, geo, mat, cap, attrs) {
    const A = {}; for (const [k, n] of attrs) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); A[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, A[k]); }
    const m = new THREE.Mesh(geo, mat); m.name = 'lively_' + name; m.frustumCulled = false; m.visible = false; m.castShadow = m.receiveShadow = false; scene.add(m);
    return { m, A, show(n) { geo.instanceCount = n; m.visible = n > 0; }, push() { for (const k in A) A[k].needsUpdate = true; } };
  }
  const LIFE = [['iP', 4], ['iQ', 4], ['iC', 3]], _c = new THREE.Color();
  const rgb = (A, i, hex, k) => { _c.setHex(hex).convertSRGBToLinear(); A.iC.setXYZ(i, _c.r * (k || 1), _c.g * (k || 1), _c.b * (k || 1)); };
  function init(g) {
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const ray = new THREE.ShaderMaterial({ uniforms: U, vertexShader: BEAM_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    const S = {
      beam: layer(g.scene, 'beams', quad, ray, CAP.beam[2], [['iA', 4], ['iB', 4]]), vine: layer(g.scene, 'vines', vineGeo(), lifeMat({ VINE: 1, LEAFY: 1 }), CAP.vine[2], LIFE),
      fly: layer(g.scene, 'butterflies', flyGeo(), lifeMat({ LEAFY: 1 }), CAP.fly[2], LIFE), bird: layer(g.scene, 'birds', birdGeo(), lifeMat({}), CAP.bird[2], LIFE), fish: layer(g.scene, 'fish', fishGeo(), lifeMat({ FISH: 1 }), CAP.fish[2], LIFE),
      x: 1e9, z: 1e9, q: -1, flies: [], flock: null, wait: 4, shoal: null, look: 0
    };
    S.beam.m.renderOrder = 4; return S;
  }

  // ---- what stands around the player ----
  const H = (g, x, z) => g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0;
  function trees(g, px, pz, R) {
    const W = g.worldGen, s = MMO.WORLD.chunk || MMO.WORLD.chunkSize || 64, out = [], add = (t, x, z, k) => { const d = Math.hypot(x - px, z - pz); if (d < R) out.push({ t, x, z, s: k, d }); };
    for (let cx = Math.floor((px - R) / s); cx <= Math.floor((px + R) / s); cx++) for (let cz = Math.floor((pz - R) / s); cz <= Math.floor((pz + R) / s); cz++) for (const p of W.chunk(cx, cz).props) if (p.t === 'oak' || p.t === 'pine' || p.t === 'snowpine') add(p.t, p.x, p.z, p.s);
    if (Math.hypot(px, pz) < R + 60) for (const d of g.townDecor || []) if (d && d.userData && /oak|pine/.test(d.userData.townDecorKey)) for (const q of d.userData.townDecorList) add(/oak/.test(d.userData.townDecorKey) ? 'oak' : 'pine', q.x, q.z, q.s);
    return out.sort((a, b) => a.d - b.d);
  }
  const zone = (g, x, z) => { const q = g.worldGen.zones[g.worldGen.zoneAt(x, z).i]; return q && Z[q.id]; };
  function place(g, S, t) {
    const P = g.player.pos, T = trees(g, P.x, P.z, 50); let n = 0, v = 0;
    for (const q of T) {
      const o = zone(g, q.x, q.z); if (!o) continue; const ix = Math.round(q.x * 8), iz = Math.round(q.z * 8), y = H(g, q.x, q.z);
      if (n < CAP.beam[t] && hash(ix, iz, 1) < o.b) for (let k = 0; k < 2 && n < CAP.beam[t]; k++) {
        const a = hash(ix, iz, 3 + k), b = hash(ix, iz, 6 + k); if (k && b < .45) break;
        S.beam.A.iA.setXYZW(n, q.x, y, q.z, q.s); S.beam.A.iB.setXYZW(n++, (k ? -1 : 1) * (.8 + 1.9 * a) * q.s, .55 + .95 * b, a, .55 + .4 * b);
      }
      if (q.t === 'oak' && v < CAP.vine[t] && hash(ix, iz, 11) < o.v) {
        const a0 = hash(ix, iz, 12) * TAU, k = 1 + (hash(ix, iz, 13) * 2 | 0);
        for (let i = 0; i < k && v < CAP.vine[t]; i++) { const a = a0 + i * 2.3, r = (1.5 + .9 * hash(ix, iz, 14 + i)) * q.s; S.vine.A.iP.setXYZW(v, q.x + Math.sin(a) * r, y + L.hang * q.s, q.z + Math.cos(a) * r, a); S.vine.A.iQ.setXYZW(v, 0, 0, .85 + .5 * hash(ix, iz, 17 + i), hash(ix, iz, 20 + i)); rgb(S.vine.A, v++, 0xffffff); }
      }
    }
    S.beam.show(L.stats.beams = n); S.vine.show(L.stats.vines = v); S.beam.push(); S.vine.push();
    // butterflies keep to their own patch of grass
    const C = 6.5, R = 3, cx = Math.round(P.x / C), cz = Math.round(P.z / C), old = new Map(S.flies.map((f) => [f.id, f])), W = g.worldGen; S.flies = [];
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const ix = cx + i, iz = cz + j, x = (ix + hash(ix, iz, 31) - .5) * C, z = (iz + hash(ix, iz, 32) - .5) * C, o = zone(g, x, z); if (!o || S.flies.length >= CAP.fly[t] || hash(ix, iz, 30) > o.n * (t > 1 ? 1 : .6)) continue;
      const id = ix + ':' + iz, y = H(g, x, z); if (y < SEA + .3 || W.roadDist(x, z) < 3) continue;
      S.flies.push(old.get(id) || { id, x, y, z, ph: hash(ix, iz, 33) * 40, c: o.f[hash(ix, iz, 34) * o.f.length | 0], s: .85 + .5 * hash(ix, iz, 35), k: 0 });
    }
    S.flies.forEach((f, i) => rgb(S.fly.A, i, f.c, 1.55)); S.fly.A.iC.needsUpdate = true;
  }

  // ---- butterflies ----
  function flies(g, S, dt, day) {
    const A = S.fly.A, t = U.uT.value, P = g.player.pos; let i = 0;
    for (const f of S.flies) {
      f.k += ((day > .35 ? 1 : 0) - f.k) * Math.min(1, dt * 1.5); const a = t * .42 + f.ph, dx = f.x - P.x, dz = f.z - P.z, shy = Math.max(0, 1 - Math.hypot(dx, dz) / 2.4);
      f.shy = (f.shy || 0) + (shy - (f.shy || 0)) * Math.min(1, dt * 3);
      const x = f.x + Math.sin(a) * 1.5 + Math.sin(a * 2.7 + 1) * .55, z = f.z + Math.cos(a * .8) * 1.5 + Math.sin(a * 2.1) * .5, y = f.y + .85 + Math.sin(a * 1.9) * .30 + Math.sin(t * 3.1 + f.ph) * .07 + f.shy * 1.2;
      const vx = Math.cos(a) * 1.5 + Math.cos(a * 2.7 + 1) * 1.5, vz = -Math.sin(a * .8) * 1.2 + Math.cos(a * 2.1) * 1.05, glide = Math.sin(a * 3.3) > .72;
      A.iP.setXYZW(i, x, y, z, Math.atan2(vx, vz)); A.iQ.setXYZW(i++, -.25, glide ? .55 : .35 + Math.sin(t * 17 + f.ph * 3) * .95, f.s * f.k * 1.15, f.ph);
    }
    S.fly.show(day > .02 || S.flies.some((f) => f.k > .05) ? i : 0); A.iP.needsUpdate = A.iQ.needsUpdate = true;
  }

  // ---- a flock on the ground ----
  function birds(g, S, dt, t) {
    const P = g.player.pos, F = S.flock, A = S.bird.A;
    if (!F) {
      if ((S.wait -= dt) > 0 || (g.nightFactor || 0) > .6) return;
      S.wait = 1.2;                                     // ahead of where you are going, on open dry ground
      const a = (g.player.yaw || 0) + rnd(-.9, .9), r = rnd(20, 34), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r, o = zone(g, x, z), y = H(g, x, z);
      if (!o || y < SEA + .5 || Math.hypot(x, z) < 30 || g.worldGen.campsNear(x, z, 12).length || Math.abs(H(g, x + 2, z) - y) > .7 || Math.abs(H(g, x, z + 2) - y) > .7) return;
      const n = CAP.bird[t] - (Math.random() * 3 | 0), B = [];
      for (let i = 0; i < n; i++) { const b = rnd(0, TAU), d = rnd(.4, 2.6), bx = x + Math.sin(b) * d, bz = z + Math.cos(b) * d; B.push({ x: bx, y: H(g, bx, bz) + .115, z: bz, yaw: rnd(0, TAU), ph: rnd(0, 9), s: rnd(.85, 1.1), go: 0, hop: rnd(1, 4), t: 0 }); rgb(A, i, i % 3 ? o.w[0] : o.w[1]); }
      A.iC.needsUpdate = true; S.flock = { x, z, B, up: false, t: 0 }; return;
    }
    const d = Math.hypot(P.x - F.x, P.z - F.z); F.t += dt;
    if (!F.up && (d < 9.5 || (g.screenShake > .25 && d < 22))) { F.up = true; F.t = 0; F.away = Math.atan2(F.x - P.x, F.z - P.z); for (const b of F.B) { b.wait = Math.hypot(b.x - P.x, b.z - P.z) * .035 + rnd(0, .28); b.dir = F.away + rnd(-.55, .55); b.vy = rnd(3.6, 5.2); b.v = rnd(5.5, 8); b.turn = rnd(-.35, .35); } }
    if (F.up ? F.t > 6.5 : d > 58) { S.flock = null; S.wait = F.up ? rnd(9, 22) : 1; S.bird.show(0); return; }
    F.B.forEach((b, i) => {
      let pitch = .30, wing = 3, size = b.s;
      if (F.up && F.t > b.wait) {
        const k = F.t - b.wait; b.t += dt; b.dir += b.turn * dt; b.yaw += Math.atan2(Math.sin(b.dir - b.yaw), Math.cos(b.dir - b.yaw)) * Math.min(1, dt * 7);
        const sp = b.v * Math.min(1, .25 + k * 1.2); b.x += Math.sin(b.yaw) * sp * dt; b.z += Math.cos(b.yaw) * sp * dt; b.y += b.vy * Math.max(.30, 1 - k * .16) * dt;
        pitch = .55 - Math.min(.4, k * .15); wing = .25 + Math.sin(k * (k < 1.4 ? 30 : 21) + b.ph) * (k > 2.6 && Math.sin(k * 2.2 + b.ph) > .45 ? .12 : .95); size *= 1 - Math.max(0, F.t - 5) / 1.5;
      } else {
        if ((b.hop -= dt) < 0) { b.hop = rnd(1.2, 4.5); b.peck = rnd(.5, 1.3); if (Math.random() < .5) b.yaw += rnd(-1.4, 1.4); }
        if (b.peck > 0) { b.peck -= dt; pitch = -.50 + Math.sin(b.peck * 16) * .22; }
        size = F.up ? size : size * Math.min(1, F.t * 1.5);
      }
      A.iP.setXYZW(i, b.x, b.y, b.z, b.yaw); A.iQ.setXYZW(i, pitch, wing, Math.max(0, size), b.ph);
    });
    S.bird.show(F.B.length); A.iP.needsUpdate = A.iQ.needsUpdate = true;
  }

  // ---- a shoal in the shallows ----
  function shoal(g, S, dt, t) {
    const P = g.player.pos, A = S.fish.A, F = S.shoal;
    if (!F) {
      if ((S.look -= dt) > 0) return; S.look = 1;
      for (let i = 0; i < 14; i++) {
        const a = rnd(0, TAU), r = rnd(6, 26), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r, y = H(g, x, z); if (y > SEA - .62 || y < SEA - 2.2) continue;
        const o = zone(g, x, z); if (!o || H(g, x + 2, z) > SEA - .5 || H(g, x - 2, z) > SEA - .5 || H(g, x, z + 2) > SEA - .5 || H(g, x, z - 2) > SEA - .5) continue;
        const B = []; for (let k = 0; k < CAP.fish[t]; k++) { B.push({ a: rnd(0, TAU), r: rnd(.5, 1.9), d: rnd(.16, .40), v: rnd(.35, .7), s: rnd(1, 1.7), ph: Math.random(), ox: 0, oz: 0, jump: -1 }); rgb(A, k, pick(o.k)); }
        A.iC.needsUpdate = true; S.shoal = { x, z, B, side: Math.random() < .5 ? 1 : -1, next: rnd(3, 8), k: 0 }; return;
      }
      return;
    }
    const d = Math.hypot(P.x - F.x, P.z - F.z); if (d > 42) { S.shoal = null; S.fish.show(0); return; }
    F.k = Math.min(1, F.k + dt); const fear = d < 5.5 ? 1 : 0; F.fear = (F.fear || 0) + (fear - (F.fear || 0)) * Math.min(1, dt * (fear ? 5 : .5));
    if ((F.next -= dt) < 0) { F.next = rnd(6, 15); if (!fear) pick(F.B).jump = 0; }
    F.B.forEach((b, i) => {
      const w = b.v * (1 + F.fear * 4); b.a += F.side * w * dt; const r = b.r + F.fear * 1.1 + Math.sin(U.uT.value * .5 + b.ph * 9) * .3; let x = F.x + Math.sin(b.a) * r, z = F.z + Math.cos(b.a) * r, y = SEA - b.d, pitch = 0, yaw = b.a + F.side * 1.5708;
      if (b.jump >= 0) { b.jump += dt / .85; const j = b.jump; y = SEA - b.d + Math.sin(j * Math.PI) * (.75 + b.d); pitch = Math.cos(j * Math.PI) * 1.0; if (j >= 1) b.jump = -1; }
      A.iP.setXYZW(i, x, y, z, yaw); A.iQ.setXYZW(i, pitch, 7 + F.fear * 12, b.s * F.k, b.ph);
    });
    S.fish.show(F.B.length); A.iP.needsUpdate = A.iQ.needsUpdate = true;
  }

  L.hang = 2.75;
  const _d = new THREE.Vector3(), upd = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = upd.apply(this, arguments);
    try {
      const t = window.CR_PBR ? CR_PBR.tier(this) : 0, P = this.player, on = t && P && this.isInWorld && this.worldGen && !(this.inCove && this.inCove()) && !this._ultraLow; let S = this._lively;
      if (!on) { if (S && S.q > 0) { S.q = 0; for (const k of ['beam', 'vine', 'fly', 'bird', 'fish']) S[k].show(0); S.flock = S.shoal = null; } return r; }
      const t0 = performance.now(); if (!S) S = this._lively = init(this);
      const s = this.sunLight, h = this.hemiLight, day = 1 - (this.nightFactor || 0); U.uT.value += Math.min(dt, .1);
      U.uSun.value.copy(s.position).sub(s.target.position).normalize(); U.uKey.value.copy(s.color).multiplyScalar(s.intensity * .32); U.uAmb.value.copy(h.color).multiplyScalar(h.intensity * .34); U.uFog.value.copy(this.scene.fog.color); U.uRho.value = this.scene.fog.density || 0;
      // Ease the shafts in with the existing forest blend. The taller crowns
      // raise the point of origin, while moonlit paths retain their old glow.
      const wood = this.groundUniforms?.uField?.value.y || 0;
      U.uBeam.value.copy(s.color).multiplyScalar(L.shine * (day > .5 ? 1 : .45) * (1 + .44 * wood * day));
      if (S.q !== t || Math.hypot(P.pos.x - S.x, P.pos.z - S.z) > 4) { S.q = t; S.x = P.pos.x; S.z = P.pos.z; place(this, S, t); }
      flies(this, S, dt, day); birds(this, S, dt, t); shoal(this, S, dt, t);
      L.stats.ms += (performance.now() - t0 - L.stats.ms) * .05;
    } catch (e) { if (!L.failed) { L.failed = String(e && e.stack || e); console.warn('[lively]', e); } }
    return r;
  };
  L.shine = .40;
})();
