/* =============================================================================
 * CHRONO-RIFT  -  DUELS: FROSTMAW (Frostpeak) AND THE ASTRAL CYCLOPS (Astral Breach)   (engine: mmo_duel.js, body: mmo_duel_brutes.js)
 *
 * Both fight with their fists. Golden glint = parry it. Red ground = get out, or jump.
 *
 * FROSTMAW   SIGNATURE: he freezes the ground into a lake and hammers it. Every blow leaves cracked ice behind.
 *            Then he throws himself at the hero. He is heavy: if he comes down on cracked ice he goes through it, to the
 *            waist, and there he sits. His ice boulder can be parried straight back into his face.
 * CYCLOPS    SIGNATURE: he puts his fist through a rift, and it comes out of another one beside the hero. Parry it, or
 *            cut at the arm when it is spent, and he is dragged through the rift himself and into the air.
 *  Tuning: window.CR_RIFT.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_DUEL || !window.CR_BRUTES || !window.CR_BRUTES.lib) return;
  const { V, clamp, sm, wrap, dist, sfx, at, active, wave, endMove } = window.CR_DUEL.lib, { gyOf, shake, rubble, smack, rigOf, pose, trailMesh, hideTrail, rushTick, POSES, air, reel, BARE } = Object.assign({ BARE: window.CR_BRUTES.BARE }, window.CR_BRUTES.lib), GP = ChronoRiftCoOpGame.prototype;
  BARE['qm/tm_frostmaw'] = BARE['qm/tm_cyclops'] = true;
  const T = { lakeR: 13.4, crackR: 3.1, sink: 1.75, rock: .82, gateD: 4.7, reach: 5.1, punches: [4, 4, 5], fistHp: 3 };
  const stats = { lakes: 0, cracked: 0, sunk: 0, rocks: 0, returned: 0, punches: 0, dragged: 0, beams: 0 };
  window.CR_RIFT = { T, stats, slabs: (g, x, z, n, r, v) => slabs(g, FREE, x, z, n, r, v),
    // a frozen lake of its own: ice.crack(x, z, r), ice.hole(x, z, r)
    ice(g, c, R) {
      const U = { uT: { value: 0 }, uC: { value: new THREE.Vector4(c.x, c.z, R, 1) }, uCr: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uHole: { value: new THREE.Vector4(0, 0, 1, 0) } }, o = lakeMesh(g, c, R, U), Q = []; let n = 0, ht = 99;
      return { o, crack(x, z, r) { const i = n++ % 6; Q[i] = 0; U.uCr.value[i].set(x, z, r, .01); }, hole(x, z, r) { ht = 0; U.uHole.value.set(x, z, r, .01); this.crack(x, z, r * 1.7); },
        tick(dt) { U.uT.value += dt; ht += dt; const h = U.uHole.value; h.w = h.w > 0 ? Math.max(.005, Math.min(1, ht * 9) * (1 - Math.max(0, Math.min(1, (ht - 5) / 3)))) : 0; U.uCr.value.forEach((v, i) => { if (Q[i] == null) return; Q[i] += dt; v.w = Math.min(1, Q[i] * 7) * (1 - Math.max(0, Math.min(1, (Q[i] - 14) / 5))); }); if (FREE.bits.length) tickBits(g, FREE, dt); }, dispose() { o.parent?.remove(o); o.geometry.dispose(); U.mat.dispose(); } };
    } };
  const FREE = { bits: [] };
  const FROST = 0xd4ecf6, SNOW = 0xb4c6d2, RIFT = 0x9f90e0, DARK = 0x3b3650, _a = V(0,0,0), _b = V(0,0,0), _c = V(0,0,0), _q = new THREE.Quaternion(), NOISE = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }';
  const seed = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

  // ================================================================ fists: attacks both of them know
  const OV = (z, y) => ({ hr: [-.45, y, z], hl: [.45, y, z] });
  const HOOKS = (o = {}) => ({
    range: [0, 5.6], w: 3.1, lock: .44, dur: 2.85, lunge: [[.46, .66, 1.8], [.94, 1.14, 1.7], [1.66, 1.88, 1.4]],
    keys: [[0, {}], [.42, { turn: -1.0, lean: .16, bend: .1, sq: .2, hr: [-1.7, 2.7, -1.0], hl: [.7, 2.7, 1.2] }], [.54, { turn: -1.15, lean: .18, bend: .05, sq: .22, hr: [-1.7, 2.8, -1.3], hl: [.7, 2.8, 1.2] }],
      [.69, { turn: 1.0, lean: -.14, bend: .42, sq: .26, hr: [.9, 1.9, 2.1], hl: [1.6, 2.4, -.7] }, 'hit'], [.94, { turn: 1.2, lean: -.18, bend: .22, sq: .22, hr: [.7, 2.6, 1.2], hl: [1.8, 2.8, -1.2] }],
      [1.14, { turn: -1.0, lean: .14, bend: .44, sq: .26, hl: [-.9, 1.9, 2.1], hr: [-1.6, 2.4, -.7] }, 'hit'], [1.5, { bend: -.35, sq: -.05, nod: -.25, ...OV(.1, 4.9) }], [1.7, { bend: -.48, sq: -.1, nod: -.3, ...OV(-.3, 5.1) }],
      [1.87, { bend: .98, sq: .44, ...OV(2.0, .7) }, 'hit'], [2.3, { bend: .92, sq: .42, ...OV(1.9, .65) }], [2.85, {}]],
    hits: [{ t: .64, shape: 'arc', r: 5.0, arc: 2.6, mult: .8, parry: true, top: 2.6 }, { t: 1.09, shape: 'arc', r: 5.0, arc: 2.6, mult: .8, parry: true, top: 2.6 }, { t: 1.85, shape: 'circle', at: 2.4, r: 2.9, mult: 1.1, parry: true, top: 2.2 }], stuck: [1.95, 2.55], ...o
  });
  // both fists into the ground, where they stay
  const SLAM = (o = {}) => ({
    range: [0, 7], w: 2.2, lock: 1.02, dur: 3.4, stuck: [1.28, 2.85], mark: { at: 2.4, r: 3.8, t: 1.24 }, lunge: [[1.02, 1.22, 1.4]],
    keys: [[0, {}], [.5, { bend: -.3, sq: .12, hr: [-.9, 4.7, .3], hl: [.9, 4.7, .3] }], [1.05, { bend: -.6, sq: -.14, nod: -.35, hr: [-.6, 5.3, -.5], hl: [.6, 5.3, -.5] }], [1.22, { bend: 1.18, sq: .52, hr: [-.6, .25, 1.9], hl: [.6, .25, 1.9] }, 'hit'], [1.55, { bend: 1.12, sq: .5, hr: [-.6, .2, 1.85], hl: [.6, .2, 1.85] }],
      [1.9, { bend: .72, sq: .3, lean: .2, nod: -.2, hr: [-.6, .5, 1.8], hl: [.6, .2, 1.85] }], [2.2, { bend: 1.05, sq: .46, hr: [-.6, .2, 1.85], hl: [.6, .2, 1.85] }], [2.5, { bend: .66, sq: .26, lean: -.22, nod: -.25, hr: [-.6, .2, 1.85], hl: [.6, .5, 1.8] }], [2.76, { bend: 1.0, sq: .44, hr: [-.6, .2, 1.85], hl: [.6, .2, 1.85] }], [2.95, { bend: -.4, nod: -.3, hr: [-1.6, 3.2, .6], hl: [1.6, 3.2, .6] }, 'out'], [3.4, {}]],
    hits: [{ t: 1.21, shape: 'circle', at: 2.4, r: 3.7, mult: 1.4, top: 1.4, quake: 1 }], onHit(g, m, D, mv, h) { wave(g, m, D, _a.set(m.pos.x + Math.sin(m.yaw) * h.at, 0, m.pos.z + Math.cos(m.yaw) * h.at), 11); }, ...o
  });
  const RUN = { bend: .85, sq: .16, turn: .75, nod: -.35, hr: [-1.3, 2.3, .9], hl: [1.1, 2.2, -1.1] };
  const RUSH = (dirt, o = {}) => ({
    range: [6, 40], w: 2.2, lock: .64, dur: 2.75, stuck: [1.74, 2.5],
    keys: [[0, {}], [.4, { ...RUN, sq: .34, bend: .7 }], [.66, { ...RUN, sq: .4, bend: .9 }], [.8, RUN], [1.56, RUN], [1.76, { bend: .1, sq: .36, lean: .22, turn: -.3, hr: [-1.8, 2.0, .7], hl: [1.8, 2.8, .3] }], [2.25, { bend: .6, sq: .3, nod: .25, hr: [-1.0, 1.1, 1.3], hl: [1.0, 1.2, 1.2] }], [2.75, {}]],
    hits: [{ t: 99, shape: 'circle', at: 1, r: 2.8, mult: 1.15, parry: true, top: 2.4, glint: true }], tick: rushTick(.68, 1.62, 15, dirt), ...o
  });
  const LEAP = { crouch: { sq: .46, bend: .6, hr: [-1.4, .9, .5], hl: [1.4, .9, .5] }, rise: { sq: -.1, bend: -.25, hr: [-1.2, 5.0, .2], hl: [1.2, 5.0, .2] }, fall: { sq: .05, bend: .3, nod: .2, ...OV(-.1, 5.2) }, land: { sq: .56, bend: 1.15, ...OV(1.8, .25) } };
  const PO = Object.assign(Object.create(POSES), {
    plunge: { bend: 1.15, sq: .52, hr: [-.6, .2, 1.85], hl: [.6, .2, 1.85] }, parried: { bend: -.5, nod: -.35, turn: -.4, lean: .2, sq: .12, hr: [-2.0, 3.8, -.6], hl: [1.8, 3.4, -.2] }, down: { bend: -.1, hl: [2.0, 3.2, .3], hr: [-2.0, 3.1, .2] }
  });
  Object.defineProperty(PO, 'roar', { get() { const w = Math.sin(performance.now() * .013); return { bend: -.42, nod: -.55, sq: .08, lean: w * .06, hr: [-2.0, 3.6 + w * .2, .3], hl: [2.0, 3.6 - w * .2, .3] }; } });

  // ================================================================ FROSTMAW: the lake
  const LU = { uT: { value: 0 }, uC: { value: new THREE.Vector4(0, 0, 0, 1) }, uCr: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uHole: { value: new THREE.Vector4(0, 0, 1, 0) } };
  let rockMat = null, rockGeo = null;
  function lakeMat(U = LU) {
    if (U.mat) return U.mat; const m = U.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .16, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.noTerrain = true; m.customProgramCacheKey = () => 'cr-lake-1';
    m.onBeforeCompile = (sh) => {
      for (const k of ['uT', 'uC', 'uCr', 'uHole']) sh.uniforms[k] = U[k]; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT; uniform vec4 uC, uCr[6], uHole; float gCk, gHo;\n' + NOISE + `
        float cell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x), float(y)), o = c + vec2(h2(i + c), h2(i + c + 37.)) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }`)
        .replace('#include <color_fragment>', `
          vec2 p = vW.xz; vec3 vd = normalize(cameraPosition - vW); float d = length(p - uC.xy), nz = n2(p * .45), fz = n2(p * 7.); vec2 w = p + vec2(n2(p * .9), n2(p * .9 + 9.)) * .9;
          float a = smoothstep(uC.z, uC.z - 1.3, d + (n2(p * 1.4) - .5) * 1.8 + (fz - .5) * .5);
          float top = cell(w * .19), deep = cell((w - vd.xz / max(vd.y, .3) * .55) * .31 + 5.); float ln = smoothstep(.022, .004, top) * step(.42, n2(p * .31 + 3.)), dl = smoothstep(.09, .0, deep);
          vec3 ice = mix(vec3(.045, .125, .17), vec3(.17, .33, .40), nz); ice = mix(ice, vec3(.32, .50, .57), dl * .5); float fr = smoothstep(.5, .8, n2(p * .7 + 11.) * .7 + fz * .3); ice = mix(ice, vec3(.66, .78, .85), fr * .5); ice = mix(ice, vec3(.86, .94, .97), ln * .8);
          vec2 bb = fract(w * 1.3) - .5; ice += vec3(.35, .45, .5) * smoothstep(.16, .06, length(bb + (vec2(h2(floor(w * 1.3)), h2(floor(w * 1.3) + 5.)) - .5) * .6)) * step(.72, h2(floor(w * 1.3) + 2.)) * .5;
          gCk = 0.; for (int i = 0; i < 6; i++) { vec4 c = uCr[i]; if (c.w < .01) continue; vec2 q = p - c.xy; float r = length(q) / c.z, k = smoothstep(1.02, .7, r / max(.05, c.w)); float an = atan(q.y, q.x); float ray = abs(fract(an * 1.75 + (n2(q * 1.6 + c.xy) - .5) * .55) - .5) * r * 2.2, net = cell(q * .95 + c.xy); gCk = max(gCk, k * max(smoothstep(.10, .02, ray), smoothstep(.10, .015, net))); ice = mix(ice, vec3(.02, .075, .105), k * .62 * (1. - .4 * r)); }
          ice = mix(ice, vec3(.88, .96, 1.), gCk * .9);
          vec2 hq = p - uHole.xy; float hr = length(hq) + (n2(normalize(hq + .001) * 3.1 + uHole.xy) - .5) * 1.5 + (cell(p * 1.1) - .3) * .5; gHo = smoothstep(uHole.z * uHole.w, uHole.z * uHole.w - .12, hr) * step(.01, uHole.w); float rim = smoothstep(.3, .0, abs(hr - uHole.z * uHole.w)) * step(.01, uHole.w);
          ice = mix(ice, vec3(.010, .035, .05) + .03 * n2(p * 2. + uT), gHo); ice = mix(ice, vec3(.9, .97, 1.), rim * .85);
          ice += pow(1. - clamp(vd.y, 0., 1.), 3.) * vec3(.42, .56, .68) * .7 * (1. - fr); diffuseColor.rgb = ice; diffuseColor.a = a * uC.w * mix(.93, .98, max(gCk, gHo));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.14 + .5 * fr, .5, max(gCk, 0.)); if (gHo > .5) roughnessFactor = .08;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 q = vW.xz * mix(2.2, 1.2, gHo) + uT * .25 * gHo; vec2 e = vec2(n2(q + vec2(.2, 0.)) - n2(q - vec2(.2, 0.)), n2(q + vec2(0., .2)) - n2(q - vec2(0., .2))); normal = normalize(normal + (viewMatrix * vec4(e.x, 0., e.y, 0.)).xyz * (.16 + .5 * gCk + .5 * gHo)); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.10, .32, .42) * gCk * .55 * (1. - gHo);');
    };
    return m;
  }
  function lakeMesh(g, c, LR = T.lakeR, U = LU) {
    const pos = [0, 0, 0], idx = [], N = 72, M = Math.round(LR * 1.05), y0 = (x, z) => (g ? gyOf(g, c.x + x, c.z + z) : 0) + .07; pos[1] = y0(0, 0);
    for (let i = 1; i <= M; i++) for (let j = 0; j < N; j++) { const r = i / M * (LR + 1.6), a = j / N * 6.283185, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, y0(x, z), z); }
    for (let j = 0; j < N; j++) { idx.push(0, 1 + (j + 1) % N, 1 + j); for (let i = 0; i < M - 1; i++) { const a = 1 + i * N + j, b = 1 + i * N + (j + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals(); const o = new THREE.Mesh(G, lakeMat(U)); o.position.set(c.x, 0, c.z); o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = 1; o.userData.noTerrain = true; return o;
  }
  // broken ice: flat faces, white bruises, a little of its own light
  function iceKit() {
    if (rockMat) return; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }), r = seed(7); x.fillStyle = '#8fb6c8'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) { const px = r() * 256, py = r() * 256, R = 14 + r() * 60, G = x.createRadialGradient(px, py, 0, px, py, R); G.addColorStop(0, r() > .5 ? 'rgba(44,92,118,.4)' : 'rgba(236,248,252,.5)'); G.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = G; x.fillRect(px - R, py - R, R * 2, R * 2); }
    for (let i = 0; i < 34; i++) { let px = r() * 256, py = r() * 256; x.strokeStyle = 'rgba(240,250,255,' + (.25 + r() * .5) + ')'; x.lineWidth = .5 + r() * 1.3; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 5; j++) { px += (r() - .5) * 60; py += (r() - .5) * 60; x.lineTo(px, py); } x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding;
    rockMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: .03, roughness: .3, emissive: 0x1c4a5e, emissiveIntensity: .35, flatShading: true }); rockMat.userData.noTerrain = true;
    rockGeo = [0, 1, 2].map((k) => { const G = new THREE.IcosahedronGeometry(1, 2), P = G.attributes.position, U = G.attributes.uv, q = seed(11 + k * 5), cut = Array.from({ length: 11 }, () => { const n = V(q() - .5, q() - .5, q() - .5).normalize(); return [n, .55 + q() * .38]; }); for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i).normalize(); let R = 1.1; for (const [n, d] of cut) { const w = _a.dot(n); if (w > .05) R = Math.min(R, d / w); } _a.multiplyScalar(R); P.setXYZ(i, _a.x, _a.y, _a.z); U.setXY(i, _a.x * .5 + _a.z * .3, _a.y * .5 + _a.z * .2); } G.computeVertexNormals(); return G; });
  }
  // slabs thrown up where the ice gives way
  function slabs(g, D, x, z, n, r0, v) {
    iceKit(); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .5, o = new THREE.Mesh(rockGeo[i % 3], rockMat), s = .35 + Math.random() * .5; o.scale.set(s, s * .3, s * .85); o.castShadow = true; o.userData.noTerrain = true; o.position.set(x + Math.cos(a) * r0, gyOf(g, x, z) + .1, z + Math.sin(a) * r0); g.scene.add(o); (D.bits = D.bits || []).push({ o, v: V(Math.cos(a) * v * (.4 + Math.random() * .6), 3.5 + Math.random() * v, Math.sin(a) * v * (.4 + Math.random() * .6)), w: V(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), t: 0 }); }
  }
  function tickBits(g, D, dt) {
    for (const b of D.bits || []) { b.t += dt; const p = b.o.position, gy = gyOf(g, p.x, p.z) + .1; b.v.y -= 17 * dt; p.addScaledVector(b.v, dt); b.o.rotation.x += b.w.x * dt; b.o.rotation.y += b.w.y * dt; b.o.rotation.z += b.w.z * dt; if (p.y < gy) { p.y = gy; b.v.set(b.v.x * .4, Math.abs(b.v.y) * .25, b.v.z * .4); b.w.multiplyScalar(.45); } if (b.t > 2.4) p.y = gy - (b.t - 2.4) * .6; }
    if (D.bits && D.bits.some((b) => b.t > 3.3)) D.bits = D.bits.filter((b) => b.t <= 3.3 || (b.o.parent?.remove(b.o), false));
  }
  function crackAt(g, D, x, z, r) {
    const L = D.lake; if (!L) return; stats.cracked++; const i = L.n++ % 6; L.cr[i] = { x, z, r, w: 0 }; LU.uCr.value[i].set(x, z, r, 0); slabs(g, D, x, z, 5, r * .4, 2.5); g.vfxSparks?.(V(x, gyOf(g, x, z) + .3, z), 18, { cols: [0xf2fbff, 0xa8dcf0], speed: [2, 8], life: [.3, .9], grav: -9, width: .05 }); sfx(g, 'rock_crumble', { x, y: 0, z }, 1.5, .8); sfx(g, 'ice_freeze', { x, y: 0, z }, .8, .5);
  }
  function freeze(g, m, D) {
    if (D.lake) { D.lake.keep = 26; return; } stats.lakes++; const o = lakeMesh(g, D.c); g.scene.add(o); D.lake = { o, r: 0, a: 1, t: 0, keep: 26, cr: [], n: 0 }; LU.uC.value.set(D.c.x, D.c.z, 0, 1); for (const v of LU.uCr.value) v.w = 0; LU.uHole.value.set(0, 0, 1, 0);
    if (!g._lakeTold) { g._lakeTold = true; g.showLootToast?.('He is heavy. Stand by the cracked ice and let him jump'); }
  }
  function tickLake(g, m, D, dt) {
    tickBits(g, D, dt); tickRock(g, m, D, dt); const L = D.lake;
    // he sits in the hole until he is hit into the air, or drags himself out
    const want = D.hole && !m.dead && !(m.cc && m.cc.st) && m.staggerTimer > .3 ? T.sink : 0; m._sink = (m._sink || 0) + (want - (m._sink || 0)) * (1 - Math.exp(-dt * (want ? 16 : 11)));
    if (D.hole && !want && !D.out) { D.out = true; slabs(g, D, m.pos.x, m.pos.z, 7, 1.4, 5); g.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.7); sfx(g, 'ice_freeze', m.pos, .7, .8); }
    if (!L) return; L.t += dt; L.keep -= dt; LU.uT.value += dt; if (L.r < T.lakeR) { L.r = Math.min(T.lakeR, L.r + dt * 17); L.puff = (L.puff || 0) - dt; if (L.puff < 0) { L.puff = .05; for (let k = 0; k < 4; k++) { const a = Math.random() * 6.283; g.spawnDebrisBurst?.(D.c.x + Math.cos(a) * L.r, D.c.z + Math.sin(a) * L.r, 2, 1.2, SNOW, { rim: .5, spread: .4, startY: .1, spreadY: .2, up: 3.6, scale: .45, life: .7 }); } } }
    const quiet = m.dead || (L.keep < 0 && !D.hole && D.mv?.id !== 'lake'); if (quiet) L.a -= dt * .55; LU.uC.value.set(D.c.x, D.c.z, L.r, clamp(L.a, 0, 1));
    L.cr.forEach((c, i) => { c.w = Math.min(1, c.w + dt * 5); LU.uCr.value[i].w = c.w; }); const H = LU.uHole.value; H.w += ((D.hole ? 1 : 0) - H.w) * Math.min(1, dt * (D.hole ? 14 : 1.2)); if (D.hole) H.set(D.hole.x, D.hole.z, 2.05, H.w);
    if (D.out && D.hole && !(m.cc && m.cc.st) && !(m.staggerTimer > .05)) { D.hole = null; D.out = false; }
    if (L.a <= 0) { L.o.parent?.remove(L.o); L.o.geometry.dispose(); D.lake = null; }
  }
  // his landing: whole ice holds, cracked ice does not
  function lands(g, m, D) {
    const L = D.lake; if (!L) return false; const c = L.cr.find((q) => q && dist(q, m.pos) < q.r + .35); if (!c) { crackAt(g, D, m.pos.x, m.pos.z, T.crackR); return false; }
    stats.sunk++; m.pos.x += (c.x - m.pos.x) * .6; m.pos.z += (c.z - m.pos.z) * .6; D.y = 0; D.hole = { x: m.pos.x, z: m.pos.z }; D.out = false; smack(g, m, D); m._sink = .5; slabs(g, D, m.pos.x, m.pos.z, 12, 1.6, 7); g.vfxSparks?.(V(m.pos.x, gyOf(g, m.pos.x, m.pos.z) + .6, m.pos.z), 40, { cols: [0xf4fcff, 0x9fd4ea], speed: [3, 13], life: [.4, 1.2], grav: -12, width: .06 }); sfx(g, 'ice_freeze', m.pos, .55, 1); sfx(g, 'fs_impact_low', m.pos, .5, 1); L.cr = L.cr.map((q) => (q === c ? { ...q, r: .01, x: 1e5 } : q)); L.cr.forEach((q, i) => LU.uCr.value[i].set(q.x, q.z, q.r, q.w)); return true;
  }
  // the boulder
  function tickRock(g, m, D, dt) {
    const K = D.rock, p = g.player; if (!K) return; K.t += dt; const o = K.o; if (m.dead || (K.st === 'held' && D.mv?.id !== 'boulder')) { breakRock(g, D, .6); return; }
    if (K.st === 'held') { const R = rigOf(m); if (!R) return; at(R.hand[0], _a).add(at(R.hand[1], _b)).multiplyScalar(.5); _a.y += .55 * R.k; o.position.lerp(_a, K.t < .12 ? .3 : .8); o.scale.setScalar(1.15 * R.k * sm(K.t / .3)); o.rotation.y += dt * .4; return; }
    const u = K.t / K.dur; o.position.lerpVectors(K.a, K.b, u); o.position.y += 4 * K.high * u * (1 - u); o.rotation.x += dt * K.spin; o.rotation.z += dt * K.spin * .6;
    if ((K.puff = (K.puff || 0) - dt) < 0) { K.puff = .05; g.vfxSparks?.(o.position.clone(), 3, { cols: [0xeaf8ff, 0xb0dcee], speed: [.5, 2], life: [.3, .7], grav: -3, width: .05, jitter: .6 }); }
    if (u < 1) return;
    if (K.st === 'back') { breakRock(g, D, 1); stats.returned++; if (!m._open) smack(g, m, D); return; }
    const n = D.parried || 0, near = !p.dead && dist(p.pos, K.b) < 2.5 && p.pos.y < 2.2; (m._meleeLabels = m._meleeLabels || new Set()).add('Lash'); if (near) g.bossHit(m, 1.2, 'Lash');
    if ((D.parried || 0) !== n) { K.st = 'back'; K.t = 0; K.a.copy(o.position); K.b.set(m.pos.x, gyOf(g, m.pos.x, m.pos.z) + 3.6, m.pos.z); K.dur = .34; K.high = .4; K.spin = 22; g.vfxSparks?.(o.position.clone(), 20, { cols: [0xffffff, 0xffe0a0], speed: [4, 12], life: [.2, .6], grav: -10, width: .045 }); g.cameraKick?.(o.position, 1.8); g.triggerImpact?.(.7, .07); sfx(g, 'fs_impact_mid', o.position, .9, 1); return; }
    breakRock(g, D, 1); g.impactGround?.(K.b, 2.3, FROST, 1, 1.8); shake(g, .4); if (D.lake) crackAt(g, D, K.b.x, K.b.z, 2.4);
  }
  function breakRock(g, D, k) { const K = D.rock; if (!K) return; D.rock = null; const p = K.o.position; K.o.parent?.remove(K.o); slabs(g, D, p.x, p.z, 7, .5, 4 * k); for (const b of D.bits.slice(-7)) b.o.position.y = p.y; g.vfxSparks?.(p.clone(), 22, { cols: [0xf2fbff, 0xa8dcf0], speed: [2, 9], life: [.3, .8], grav: -9, width: .05 }); sfx(g, 'ice_freeze', p, .9, .8); sfx(g, 'rock_crumble', p, 1.3, .7); }

  const FROSTMAW = {
    combo: HOOKS(), slam: SLAM(), rush: RUSH(0xa9bcc9),
    // low, wide, knuckles through the snow
    sweep: {
      range: [0, 5.2], w: 2.1, lock: .56, dur: 1.95, stuck: [.95, 1.6], lunge: [[.56, .78, 1.6]],
      keys: [[0, {}], [.46, { turn: 1.25, lean: -.2, bend: .35, sq: .3, hr: [1.2, 1.7, -.3], hl: [1.7, 2.0, -.8] }], [.6, { turn: 1.4, lean: -.22, bend: .35, sq: .34, hr: [1.3, 1.7, -.6], hl: [1.7, 2.1, -1.0] }], [.8, { turn: -1.2, lean: .2, bend: .6, sq: .4, hr: [-2.1, .9, .9], hl: [1.2, 2.2, 1.0] }, 'hit'], [1.15, { turn: -1.4, lean: .24, bend: .4, sq: .3, hr: [-2.0, 1.6, -.6], hl: [1.0, 2.2, 1.1] }], [1.95, {}]],
      hits: [{ t: .73, shape: 'arc', r: 5.2, arc: 3.4, mult: .95, parry: true, top: 1.7 }], onHit(g, m) { for (let i = -2; i <= 2; i++) { const a = m.yaw + i * .42; g.spawnDebrisBurst?.(m.pos.x + Math.sin(a) * 4, m.pos.z + Math.cos(a) * 4, 5, 4, SNOW, { rim: .5, spread: .6, startY: .2, spreadY: .4, up: 4, scale: .55, life: .9 }); } }
    },
    boulder: {
      range: [6.5, 40], w: 2.6, lock: 1.22, dur: 2.5, stuck: [1.5, 2.2], can: (g, m, D) => !D.rock,
      keys: [[0, {}], [.4, { bend: 1.05, sq: .46, hr: [-.8, .4, 1.5], hl: [.8, .4, 1.5] }], [.62, { bend: 1.1, sq: .5, hr: [-.8, .3, 1.5], hl: [.8, .3, 1.5] }], [1.0, { bend: -.35, sq: .02, nod: -.2, hr: [-.8, 4.9, .1], hl: [.8, 4.9, .1] }], [1.24, { bend: -.55, sq: .1, nod: -.25, hr: [-.8, 4.8, -.6], hl: [.8, 4.8, -.6] }], [1.4, { bend: .6, sq: .2, hr: [-.6, 3.0, 2.2], hl: [.6, 3.0, 2.2] }, 'hit'], [1.8, { bend: .5, sq: .2, hr: [-.8, 1.6, 1.6], hl: [.8, 1.6, 1.6] }], [2.5, {}]], hits: [],
      begin(g, m, D) { if (D.rock) breakRock(g, D, .5); },
      tick(g, m, D, mv, dt, t0) {
        if (t0 < .55 && D.t >= .55) { iceKit(); stats.rocks++; const o = new THREE.Mesh(rockGeo[stats.rocks % 3], rockMat); o.castShadow = true; o.frustumCulled = false; o.userData.noTerrain = true; const f = 1.6 * (m.desiredHeight || 6) / 6; o.position.set(m.pos.x + Math.sin(m.yaw) * f, gyOf(g, m.pos.x, m.pos.z), m.pos.z + Math.cos(m.yaw) * f); o.scale.setScalar(.01); g.scene.add(o); D.rock = { o, st: 'held', t: 0 }; rubble(g, o.position.x, o.position.z, 10, 4, 0x8fb0c0); sfx(g, 'rock_crumble', m.pos, .8, .9); shake(g, .25); }
        if (t0 < 1.33 && D.t >= 1.33 && D.rock) { const K = D.rock, p = g.player.pos; K.st = 'fly'; K.t = 0; K.dur = T.rock; K.high = 1.7; K.spin = 7; K.a = K.o.position.clone(); K.b = V(p.x, 0, p.z); K.b.y = gyOf(g, p.x, p.z) + .9; g.spawnBossTelegraph?.('circle', { x: p.x, z: p.z, radius: 2.5 }, T.rock, 0xff4a3c, null); g.glintFlash?.(m); sfx(g, 'fs_swing_heavy', m.pos, .6, 1); }
      }
    },
    pounce: { range: [6.5, 40], w: 1.7, leap: [{ from: .5, to: 1.35, high: 4.4, hero: true }], dur: 2.4, land: { r: 3.6, mult: 1.3, wave: 11 } },
    // the lake: freeze, three blows after the hero, then the two leaps
    lake: {
      range: [0, 40], w: 0, lock: .95, dur: 99, stuck: [1.3, 2.0],
      keys: [[0, {}], [.55, { bend: -.35, sq: .1, hr: [-1.0, 4.8, .2], hl: [1.0, 4.8, .2] }], [1.0, { bend: -.6, sq: -.14, nod: -.4, hr: [-.6, 5.3, -.5], hl: [.6, 5.3, -.5] }], [1.16, { bend: 1.2, sq: .54, hr: [-.6, .2, 1.8], hl: [.6, .2, 1.8] }, 'hit'], [1.9, { bend: 1.05, sq: .48, hr: [-.6, .2, 1.8], hl: [.6, .2, 1.8] }], [2.2, { bend: .2, sq: .15 }], [99, { bend: .2, sq: .15 }]],
      hits: [{ t: 1.15, shape: 'circle', at: 1.8, r: 3.2, mult: 1.1, top: 1.4, quake: 1 }], begin(g, m, D, mv) { mv.n = 0; mv.c = 0; mv.leaps = 0; },
      tick(g, m, D, mv, dt, t0, P) {
        const p = g.player, t = D.t; if (t0 < 1.15 && t >= 1.15) freeze(g, m, D); if (t < 2.2) return; mv.c += dt;
        const turn = (k) => { const a = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw); m.yaw += clamp(a, -k * dt, k * dt); m.targetYaw = m.yaw; };
        if (mv.n < 3) {                                                  // the blow lands where the hero stands: the ice splits all the way out to it
          const s = mv.n % 2 ? 'hl' : 'hr', o = s === 'hl' ? 'hr' : 'hl', x = s === 'hl' ? 1 : -1, W = .78 - .06 * D.phase, u = mv.c;
          if (!mv.tgt) { mv.tgt = V(p.pos.x, 0, p.pos.z); const d = dist(mv.tgt, D.c), mx = T.lakeR - 1.5; if (d > mx) { mv.tgt.x = D.c.x + (mv.tgt.x - D.c.x) * mx / d; mv.tgt.z = D.c.z + (mv.tgt.z - D.c.z) * mx / d; } g.spawnBossTelegraph?.('circle', { x: mv.tgt.x, z: mv.tgt.z, radius: T.crackR }, W, 0xff4a3c, null); sfx(g, 'fs_swing_heavy', m.pos, .7, .6); }
          const up = sm(u / (W * .75)), dn = sm((u - W * .82) / (W * .18)); P.bend = -.35 * up * (1 - dn) + .95 * dn; P.sq = .42 * dn; P.turn = -x * .5 * up * (1 - 2 * dn); P[s][0] = x * .7; P[s][1] = 1.5 + 3.6 * up * (1 - dn) - 1.2 * dn; P[s][2] = -.3 * up + 2.2 * dn; P[s][3] = 1; P[o][0] = -x * 1.4; P[o][1] = 1.8; P[o][2] = .8; P[o][3] = 1; if (u < W * .8) turn(5);
          if (u >= W && !mv.done) { mv.done = true; shake(g, .5); g.cameraKick?.(m.pos, 1.4); g.impactGround?.(mv.tgt, T.crackR, FROST, 1, 1.6); crackAt(g, D, mv.tgt.x, mv.tgt.z, T.crackR); sfx(g, 'fs_impact_low', m.pos, .75, .9); if (!p.dead && p.pos.y < 1.3 && dist(p.pos, mv.tgt) < T.crackR - .2) g.bossHit(m, 1.05, 'Crush'); }
          if (u > W + .42) { mv.n++; mv.c = 0; mv.tgt = null; mv.done = false; } return;
        }
        const J = mv.j || (mv.j = { t: 0, st: 'crouch' }); J.t += dt; const C = .62, F = .92, set = (q) => { for (const f of ['bend','sq','nod','turn','lean']) P[f] = q[f] || 0; for (const h of ['hl','hr']) { const s = q[h]; for (let i = 0; i < 3; i++) P[h][i] = s ? s[i] : P[h][i]; P[h][3] = s ? 1 : 0; } };
        if (J.t < C) { set(LEAP.crouch); turn(5); return; }
        if (J.st === 'crouch') { J.st = 'fly'; J.a = m.pos.clone(); const d = dist(p.pos, D.c), mx = 12, k = d > mx ? mx / d : 1; J.b = V(D.c.x + (p.pos.x - D.c.x) * k, 0, D.c.z + (p.pos.z - D.c.z) * k); g.spawnBossTelegraph?.('circle', { x: J.b.x, z: J.b.z, radius: 3.5 }, F, 0xff4a3c, null); slabs(g, D, m.pos.x, m.pos.z, 4, 1, 2.5); sfx(g, 'fs_swing_heavy', m.pos, .55, 1); }
        const u = Math.min(1, (J.t - C) / F); if (J.st === 'fly') { m.pos.x = J.a.x + (J.b.x - J.a.x) * u; m.pos.z = J.a.z + (J.b.z - J.a.z) * u; D.y = 4 * 5.2 * u * (1 - u); set(u < .5 ? LEAP.rise : LEAP.fall); }
        if (u >= 1 && J.st === 'fly') { J.st = 'land'; J.at = J.t; D.y = 0; mv.leaps++; const hit = !p.dead && p.pos.y < 1.4 && dist(p.pos, m.pos) < 3.4; if (lands(g, m, D)) return; g.impactGround?.(m.pos, 3.5, FROST, 1, 3); shake(g, .6); g.cameraKick?.(m.pos, 1.8); sfx(g, 'fs_impact_low', m.pos, .65, 1); if (hit) g.bossHit(m, 1.3, 'Crush'); wave(g, m, D, _a.set(m.pos.x, 0, m.pos.z), 11); }
        if (J.st === 'land') { set(LEAP.land); if (J.t - J.at > .85) { if (mv.leaps >= 3) endMove(g, m, 1.1); else mv.j = null; } }
      }
    }
  };
  const sunkReel = (s) => (sunkNow ? { bend: .35 + .25 * Math.sin(s * 5), lean: .3 * Math.sin(s * 3.7), nod: -.2, sq: 0, hl: [1.6, 2.6 + .5 * Math.max(0, Math.sin(s * 5)), .9], hr: [-1.6, 2.6 + .5 * Math.max(0, -Math.sin(s * 5)), .9] } : { bend: .5 + .1 * Math.sin(s * 2.3), sq: .26, lean: .2 * Math.sin(s * 1.9), turn: .14 * Math.sin(s * 1.3), nod: .4, hl: [1.0, 1.0, 1.1], hr: [-1.0, .9, 1.2] }); let sunkNow = false;
  const linked = {};
  const warm = (k, make) => (g) => { if (linked[k] || !g.renderer) return; linked[k] = true; try { const L = make(g); L.push(trailMesh()); for (const o of L) if (o.material.map) g.renderer.initTexture?.(o.material.map); g.renderer.prelink?.(g.scene, g.camera, L, new Map()); } catch (e) { /* compiled on first sight instead */ } };
  window.CR_DUEL.add('qm/tm_frostmaw', { order: ['combo','slam','sweep','rush','boulder','pounce'], moves: FROSTMAW, leap: LEAP, poses: PO, special: 'lake', drop: .8, bodyR: .42, lair: true, arena: 13.6, tint: FROST, dirt: 0xa9bcc9, pose, air, reel: sunkReel, grow() {},
    warm: warm('frost', () => { iceKit(); const r = new THREE.Mesh(rockGeo[0], rockMat); r.castShadow = r.receiveShadow = true; return [r, lakeMesh(null, V(0, 0, 0))]; }),
    tick(g, m, D, dt) { sunkNow = !!D.hole && (m._sink || 0) > .3; tickLake(g, m, D, dt); },
    clear(g, D) { D.m._sink = 0; if (D.rock) { D.rock.o.parent?.remove(D.rock.o); D.rock = null; } for (const b of D.bits || []) b.o.parent?.remove(b.o); D.bits = []; if (D.lake) { D.lake.o.parent?.remove(D.lake.o); D.lake.o.geometry.dispose(); D.lake = null; } hideTrail(); } });

  // ================================================================ THE CYCLOPS: the rifts, the fist and the eye
  let gateMat = null, gateGeo = null; const GU = { uT: { value: 0 } };
  function gate() {                                                       // a hole into the night: torn edge, stars moving inside, no neon ring
    if (!gateMat) { gateMat = new THREE.ShaderMaterial({ uniforms: { uT: GU.uT, uO: { value: 0 }, uS: { value: 0 } }, transparent: true, side: THREE.DoubleSide, depthWrite: true,
      vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uT, uO, uS; varying vec2 vU; varying vec3 vW;' + NOISE + `
        void main(){ float r = length(vU), a = atan(vU.y, vU.x); vec2 c = vU / max(r, .001); float w = n2(c * 2.3 + uS + uT * .22) * .6 + n2(c * 6. - uT * .5 + uS) * .28 + n2(c * 15. + uT) * .12; float e = .8 + (w - .5) * .42; e *= uO; if (r > e + .10) discard;
          vec3 vd = normalize(vW - cameraPosition); float s = a + 1.7 / (r + .35) + uT * .5; vec2 q = vec2(cos(s), sin(s)) * r * 2.2; float cl = n2(q * 1.6 + uS) * .6 + n2(q * 3.7 + 4.) * .4; vec3 col = mix(vec3(.012, .010, .035), vec3(.13, .07, .30), smoothstep(.35, .85, cl)); col += vec3(.05, .20, .32) * smoothstep(.55, .95, n2(q * 2.4 + 20.)) * .8; col *= smoothstep(.0, .5, r / max(.01, e)) * .8 + .2;
          vec2 g = vU * 13. + vd.xy * 6.; vec2 id = floor(g); float st = step(.93, h2(id)) * smoothstep(.22, .0, length(fract(g) - .5)); col += vec3(.75, .85, 1.) * st;
          float rim = smoothstep(.13, .0, e - r); col += mix(vec3(.24, .16, .62), vec3(.75, .86, 1.), rim) * rim * rim * 1.15; float al = r < e ? 1. : smoothstep(.10, .0, r - e) * .55; gl_FragColor = vec4(col, al * smoothstep(0., .15, uO));
          #include <encodings_fragment>
        }` }); gateMat.userData.noTerrain = true; gateGeo = new THREE.CircleGeometry(1.15, 48); }
    const o = new THREE.Mesh(gateGeo, gateMat.clone()); o.material.uniforms.uT = GU.uT; o.material.uniforms.uS.value = Math.random() * 40; o.material.userData.noTerrain = true; o.userData.noTerrain = true; o.frustumCulled = false; o.renderOrder = 5; return o;
  }
  // his own right arm from the elbow down, lifted off the model, to come out of the far rift
  function arm(m) {
    if (m._armGeo && m._armGeo.node === m.glbNode) return m._armGeo; const R = rigOf(m); if (!R) return null; let sk = null; m.glbNode.traverse((o) => { if (o.isSkinnedMesh && (!sk || o.geometry.attributes.position.count > sk.geometry.attributes.position.count)) sk = o; }); if (!sk) return null; m.meshRoot.updateMatrixWorld(true); sk.skeleton.update();
    const B = sk.skeleton.bones, el = R.lo[1], in_ = new Set(); el.traverse((b) => { const i = B.indexOf(b); if (i >= 0) in_.add(i); }); const G = sk.geometry, A = G.attributes, si = A.skinIndex, sw = A.skinWeight, I = G.index, own = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (in_.has(si.array[v * si.itemSize + k])) s += sw.array[v * sw.itemSize + k]; const f = sw.normalized || sw.array instanceof Float32Array ? 1 : 1; return s / ((sw.array[v * 4] + sw.array[v * 4 + 1] + sw.array[v * 4 + 2] + sw.array[v * 4 + 3]) || 1) * f > .55; };
    const map = new Map(), P = [], N = [], U = [], ix = [], e = at(el, V(0,0,0)), h = at(R.hand[1], V(0,0,0)), len = e.distanceTo(h), z = h.clone().sub(e).normalize(), up = V(0,1,0).applyQuaternion(R.hand[1].getWorldQuaternion(_q)); up.addScaledVector(z, -up.dot(z)).normalize(); const F = new THREE.Matrix4().makeBasis(up.clone().cross(z), up, z).setPosition(e).invert(), nm = new THREE.Matrix4(), M = B.map((b, i) => nm.clone().multiplyMatrices(b.matrixWorld, sk.skeleton.boneInverses[i]));
    const put = (v) => { let k = map.get(v); if (k != null) return k; k = P.length / 3; map.set(v, k); _a.fromBufferAttribute(A.position, v); sk.boneTransform(v, _a); _a.applyMatrix4(sk.matrixWorld).applyMatrix4(F); P.push(_a.x, _a.y, _a.z); _b.fromBufferAttribute(A.normal, v).transformDirection(sk.bindMatrix).transformDirection(M[si.array[v * si.itemSize]]).transformDirection(F); N.push(_b.x, _b.y, _b.z); U.push(A.uv ? A.uv.getX(v) : 0, A.uv ? A.uv.getY(v) : 0); return k; };
    for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (own(a) && own(b) && own(c)) ix.push(put(a), put(b), put(c)); }
    const O = new THREE.BufferGeometry(); O.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); O.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); O.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); O.setIndex(ix); const S = Array.isArray(sk.material) ? sk.material[0] : sk.material;
    const mat = new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normalMap, roughness: S.roughness ?? .5, emissiveMap: S.emissiveMap, emissive: S.emissiveMap ? 0xffffff : 0x000000, emissiveIntensity: .9 }); mat.userData.noTerrain = true; return (m._armGeo = { node: m.glbNode, geo: O, mat, len });
  }
  const face = (o, x, y, z, yaw) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); };
  function openGates(g, m, D) { const n = gate(), f = gate(); g.scene.add(n, f); const A = arm(m), o = A && new THREE.Mesh(A.geo, A.mat); if (o) { o.castShadow = true; o.frustumCulled = false; o.userData.noTerrain = true; o.visible = false; g.scene.add(o); } D.gates = { n, f, arm: o, len: A ? A.len : 2, on: 0, fo: 0, ext: 0, t: 0, close: false }; g.vfxSparks?.(n.position, 6, { cols: [0xcfd8ff, 0x8f7ff0], speed: [1, 4], life: [.3, .7], width: .05 }); }
  function shutGates(D) { const G = D.gates; if (!G) return; for (const o of [G.n, G.f, G.arm]) o && o.parent?.remove(o); G.n.material.dispose(); G.f.material.dispose(); D.gates = null; const R = D.m._dr; D.m._fistIn = 0; if (R) R.hand[1].scale.setScalar(1); }
  function drag(g, m, D) {                                                // he comes out after his own fist
    const G = D.gates; if (!G || m.dead) return; stats.dragged++; const y = G.f.rotation.y, x = G.f.position.x + Math.sin(y) * 1.6, z = G.f.position.z + Math.cos(y) * 1.6; g.spawnDustBillow?.(m.pos.x, m.pos.z, 4, 1.8); m._fistIn = 0; G.ext = 0; if (G.arm) G.arm.visible = false; G.close = true; G.burst = 1;
    m.pos.x = x; m.pos.z = z; m.targetPos?.set(x, m.targetPos.y, z); m.yaw = m.targetYaw = y; if (m.meshRoot) { m.meshRoot.position.x = x; m.meshRoot.position.z = z; } if (!m._open) smack(g, m, D); g.vfxSparks?.(V(x, gyOf(g, x, z) + 2, z), 34, { cols: [0xe6ecff, 0x9d8cff, 0x6fc8ff], speed: [3, 12], life: [.3, .9], grav: -6, width: .055 }); g.ccApply?.(m, 'launch', { vy: 13 }, g.player); sfx(g, 'ice_freeze', m.pos, .5, .9);
  }
  function tickGates(g, m, D, dt) {
    GU.uT.value += dt; tickBeam(g, m, D, dt); const G = D.gates; if (!G) { if (m._fistIn) m._fistIn = 0; return; } G.t += dt; const k = (m.desiredHeight || 6) / 6; if (m.dead || (D.mv?.id !== 'gates' && !G.close)) { G.close = true; }
    G.on = clamp(G.on + dt * (G.close ? -3 : 3.4), 0, 1); G.fo = clamp(G.fo + dt * (G.close ? -2 : G.far ? 4.5 : -5), 0, 1); const s = 1.05 * k;
    if (!G.close || !G.nx) { const f = 2.15 * k; G.nx = m.pos.x + Math.sin(m.yaw) * f; G.nz = m.pos.z + Math.cos(m.yaw) * f; G.ny = m.yaw; } face(G.n, G.nx, gyOf(g, G.nx, G.nz) + 2.9 * k, G.nz, G.ny); G.n.scale.setScalar(s); G.n.material.uniforms.uO.value = sm(G.on); G.f.scale.setScalar(s * (1 + 1.1 * (G.burst || 0))); if (G.burst) G.burst = Math.max(0, G.burst - dt * 1.8); G.f.material.uniforms.uO.value = sm(G.fo);
    if (G.arm) { G.arm.visible = G.ext > .02 && G.fo > .2 && !G.close; if (G.arm.visible) { const y = G.f.rotation.y, L = G.len * 1.25, u = G.ext * T.reach - L * 1.55, p = G.f.position, sh = G.shake > 0 ? Math.sin(G.t * 70) * .09 * G.shake : 0; G.arm.position.set(p.x + Math.sin(y) * u + Math.cos(y) * sh, p.y - .1 * k + sh * .5, p.z + Math.cos(y) * u - Math.sin(y) * sh); G.arm.rotation.set(.04, y, 0); G.arm.scale.setScalar(1.25); } } G.shake = Math.max(0, (G.shake || 0) - dt * 3);
    if (G.close && G.on <= 0 && G.fo <= 0) shutGates(D);
  }
  function aimGate(g, m, D, G, n) {
    const p = g.player.pos, a0 = Math.atan2(m.pos.x - p.x, m.pos.z - p.z), a = a0 + (n % 2 ? 1 : -1) * (1.0 + Math.random() * 1.1); let x = p.x + Math.sin(a) * T.gateD, z = p.z + Math.cos(a) * T.gateD; const y = Math.atan2(p.x - x, p.z - z); face(G.f, x, gyOf(g, x, z) + 1.75, z, y); G.fo = 0; G.far = true; G.ext = 0; G.hitN = 0; G.f.material.uniforms.uS.value = Math.random() * 40;
    g.vfxSparks?.(G.f.position.clone(), 12, { cols: [0xdfe6ff, 0x8f7ff0], speed: [1, 5], life: [.25, .7], width: .045 }); sfx(g, 'summon', G.f.position, 1.3, .6);
  }
  function strikeArm(g, m, D, n = 1) { const G = D.gates; if (!G || G.close || G.ext < .5 || !G.spent) return false; G.hitN += n; G.shake = 1; const y = G.f.rotation.y, q = G.f.position.clone().add(V(Math.sin(y) * 2, 0, Math.cos(y) * 2)); g.vfxSparks?.(q, 16, { cols: [0xffffff, 0xb8b0ff], speed: [3, 9], life: [.2, .5], grav: -8, width: .045 }); g.triggerImpact?.(.45, .05); sfx(g, 'fs_impact_mid', q, 1.1, .9); g.addPosture?.(m, 8); if (D.gates === G && !G.close && (G.hitN >= T.fistHp || m._open)) drag(g, m, D); return true; }

  // ---- the eye: a thin line of light, and the ground it cuts
  let beamMat = null;
  function beamMesh() { if (!beamMat) { beamMat = new THREE.ShaderMaterial({ uniforms: { uT: GU.uT, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec3 n = normalize(normalMatrix * normal), v = normalize((modelViewMatrix * vec4(position, 1.)).xyz); vF = abs(dot(n, v)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uT, uA; varying vec2 vU; varying float vF;' + NOISE + 'void main(){ float n = n2(vec2(vU.y * 26. - uT * 30., vU.x * 5.)); float c = pow(vF, 2.2); vec3 col = mix(vec3(.10, .30, .85), vec3(.85, .97, 1.), pow(vF, 7.)) * (.65 + .5 * n); gl_FragColor = vec4(col * c * uA, 1.); }' }); beamMat.userData.noTerrain = true; } const G = new THREE.CylinderGeometry(.1, .17, 1, 12, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2), o = new THREE.Mesh(G, beamMat); o.userData.noTerrain = true; o.frustumCulled = false; o.renderOrder = 7; return o; }
  // the groove it leaves: melted stone that cools behind it
  const CN = 64;
  function groove(g, D, q) {
    let C = D.cut; if (!C) { const G = new THREE.BufferGeometry(), idx = []; G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CN * 9), 3)); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(CN * 12), 4)); for (let i = 0; i < CN - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } G.setIndex(idx);
      const o = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.frustumCulled = false; o.userData.noTerrain = true; o.renderOrder = 2; g.scene.add(o); C = D.cut = { o, L: [] }; }
    const l = C.L[0]; if (l && dist(l, q) < .28) return; C.L.unshift({ x: q.x, y: q.y + .03, z: q.z, t: 0, brk: !!(l && dist(l, q) > 2.5), w: .2 + Math.random() * .16 }); if (C.L.length > CN) C.L.length = CN;
  }
  function tickGroove(D, dt) {
    const C = D.cut; if (!C) return; for (const q of C.L) q.t += dt; while (C.L.length && C.L[C.L.length - 1].t > 4.5) C.L.pop(); const P = C.o.geometry.attributes.position, K = C.o.geometry.attributes.color, n = C.L.length; C.o.visible = n > 1; if (n < 2) return;
    for (let i = 0; i < CN; i++) { const q = C.L[Math.min(i, n - 1)], a = C.L[Math.max(0, Math.min(i, n - 1) - 1)], b = C.L[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, nx = -dz / d * q.w, nz = dx / d * q.w, h = Math.exp(-q.t * 1.5), al = i >= n || q.brk || a.brk && i ? 0 : 1 - sm((q.t - 3) / 1.5); P.setXYZ(i * 3, q.x + nx, q.y, q.z + nz); P.setXYZ(i * 3 + 1, q.x, q.y, q.z); P.setXYZ(i * 3 + 2, q.x - nx, q.y, q.z - nz); K.setXYZW(i * 3, .02, .02, .03, 0); K.setXYZW(i * 3 + 1, .05 + 1.3 * h, .04 + .75 * h * h + .1 * h, .05 + .5 * h * h * h, .9 * al); K.setXYZW(i * 3 + 2, .02, .02, .03, 0); }
    P.needsUpdate = K.needsUpdate = true;
  }
  function tickBeam(g, m, D, dt) { tickGroove(D, dt); const on = D.mv?.id === 'beam' && D.mv.live && !m.dead; if (!on) { if (D.beam && D.beam.visible) D.beam.visible = false; return; } }
  const eyeAt = (m, v) => { const R = rigOf(m); if (!R) return v.copy(m.pos).setY(4); at(R.head, v); R.head.getWorldQuaternion(_q); return v.addScaledVector(_c.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)), .5 * R.k).setY(v.y + .28 * R.k); };

  const G0 = { turn: .35, bend: .1, sq: .24, hl: [1.6, 2.2, .9] };
  const CYCLOPS = {
    combo: HOOKS({ w: 2.9 }), slam: SLAM(), rush: RUSH(0x4a4468),
    uppercut: {
      range: [0, 4.6], w: 2, lock: .46, dur: 1.85, stuck: [.85, 1.5], lunge: [[.46, .66, 2.0]],
      keys: [[0, {}], [.42, { turn: -.7, bend: .7, sq: .46, lean: .1, hr: [-1.4, .7, -.3], hl: [.9, 2.4, 1.2] }], [.68, { turn: .7, bend: -.35, sq: -.1, nod: -.3, hr: [-.1, 4.6, 1.6], hl: [1.6, 2.2, -.6] }, 'hit'], [1.0, { turn: .8, bend: -.4, sq: -.05, nod: -.3, hr: [0, 5.0, .9], hl: [1.6, 2.1, -.5] }], [1.85, {}]],
      hits: [{ t: .6, shape: 'arc', r: 4.3, arc: 1.7, mult: 1.05, parry: true, top: 3 }]
    },
    // a slow cut from one side to the other, low enough to jump, and it chases a little
    beam: {
      range: [4.5, 40], w: 2.7, lock: .85, dur: 3.35, stuck: [2.55, 3.15],
      keys: [[0, {}], [.4, { bend: -.3, nod: -.4, sq: .1, hr: [-1.8, 2.0, -.4], hl: [1.8, 2.0, -.4] }], [.85, { bend: .3, nod: .1, sq: .26, turn: -.35, hr: [-1.6, 1.4, -.5], hl: [1.6, 1.4, -.5] }], [2.45, { bend: .34, nod: .1, sq: .28, turn: .35, hr: [-1.6, 1.4, -.5], hl: [1.6, 1.4, -.5] }], [2.7, { bend: .55, nod: .5, sq: .3, hr: [-.9, 1.1, 1.0], hl: [.9, 1.1, 1.0] }], [3.35, {}]], hits: [],
      begin(g, m, D, mv) { mv.side = Math.random() < .5 ? -1 : 1; mv.last = null; mv.cd = 0; },
      tick(g, m, D, mv, dt, t0) {
        const p = g.player, t = D.t; if (t0 < .3 && t >= .3) { g.glintAt?.(m, .7, 0x9fd8ff, 1); sfx(g, 'fs_swing_heavy', m.pos, 1.6, .5); } mv.live = t > .95 && t < 2.5; if (!mv.live) return; if (!D.beam) { D.beam = beamMesh(); g.scene.add(D.beam); }
        if (mv.a == null) { stats.beams++; mv.r = clamp(dist(p.pos, m.pos), 5, 13); mv.a = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - mv.side * .95; }
        const u = (t - .95) / 1.55, w = 1.25 + .15 * D.phase; mv.a += mv.side * w * dt; mv.r += (clamp(dist(p.pos, m.pos), 4.5, 14) - mv.r) * Math.min(1, dt * 1.6); m.yaw = m.targetYaw = m.yaw + clamp(wrap(mv.a - m.yaw), -2.2 * dt, 2.2 * dt);
        const x = m.pos.x + Math.sin(mv.a) * mv.r, z = m.pos.z + Math.cos(mv.a) * mv.r, q = _b.set(x, gyOf(g, x, z) + .05, z), e = eyeAt(m, _a), L = e.distanceTo(q); D.beam.visible = true; D.beam.position.copy(e); D.beam.lookAt(q); D.beam.scale.set(1, 1, L); beamMat.uniforms.uA.value = sm(u * 8) * (1 - sm((u - .9) * 10)) * (.9 + .1 * Math.sin(t * 60));
        if ((mv.cd -= dt) < 0) { mv.cd = .045; g.vfxSparks?.(q.clone().setY(q.y + .1), 4, { cols: [0xe8f6ff, 0x86c4ff, 0xffd6a0], speed: [2, 8], life: [.2, .6], grav: -12, width: .04 }); g.spawnDebrisBurst?.(x, z, 1, 1.4, DARK, { rim: .3, spread: .2, startY: .05, spreadY: .1, up: 4, scale: .4, life: .7 }); shake(g, .1); } groove(g, D, q);
        if (!mv.hit && !p.dead && p.pos.y < 1.1) { const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz), da = wrap(Math.atan2(dx, dz) - mv.a); if (Math.abs(da) * d < .75 && d < mv.r + 1.1 && d > mv.r - 3) { mv.hit = true; g.bossHit(m, 1.15, 'Eye Beam'); } } else if (!mv.over && p.pos.y >= 1.1 && Math.abs(wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - mv.a)) < .08) { mv.over = true; g.onPerfectDodge?.(m); }
      }
    },
    pounce: { range: [6.5, 40], w: 1.6, leap: [{ from: .5, to: 1.32, high: 4.4, hero: true }], dur: 2.35, land: { r: 3.6, mult: 1.3, wave: 11.5 } },
    gates: {
      range: [0, 40], w: 0, lock: 0, dur: 99, stuck: [99, 99],
      keys: [[0, {}], [.5, { ...G0, turn: -.9, hr: [-1.4, 2.8, -.9], hl: [.8, 2.9, 1.5] }], [99, { ...G0, turn: -.9, hr: [-1.4, 2.8, -.9], hl: [1.5, 2.4, .9] }]], hits: [],
      begin(g, m, D, mv) { mv.n = 0; mv.c = -.65; if (D.gates) shutGates(D); openGates(g, m, D); sfx(g, 'summon', m.pos, .7, 1); if (!g._gateTold) { g._gateTold = true; g.showLootToast?.('Parry the fist, or strike the arm when it is spent'); } },
      tick(g, m, D, mv, dt, t0, P) {
        const G = D.gates, p = g.player, N = T.punches[D.phase]; if (!G || G.close) { if (!G) endMove(g, m, .8); return; } mv.c += dt; const c = mv.c, OPEN = .74 - .06 * D.phase, last = mv.n === N - 1, HOLD = last ? 2.3 : .42, BACK = .3;
        const a = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw); if (c < 0) { m.yaw += clamp(a, -2.4 * dt, 2.4 * dt); m.targetYaw = m.yaw; return; }
        if (!mv.aim) { mv.aim = true; mv.mark = false; mv.hit = false; mv.glint = false; G.spent = false; aimGate(g, m, D, G, mv.n); }
        if (c > .24 && !mv.mark) { mv.mark = true; const f = G.f, q = p.pos, y = Math.atan2(q.x - f.position.x, q.z - f.position.z); f.rotation.y = y; g.spawnBossTelegraph?.('line', { x: f.position.x, z: f.position.z, yaw: y, width: 1.9, length: T.reach + .6 }, OPEN - .24, 0xff4a3c, null); }
        if (c > OPEN - .3 && !mv.glint) { mv.glint = true; g.glintFlash?.(m); g.vfxSparks?.(G.f.position.clone(), 8, { cols: [0xffe9b0, 0xffffff], speed: [2, 6], life: [.15, .35], width: .05 }); }
        const w = clamp((c - OPEN + .1) / .16, 0, 1), out = clamp((c - OPEN - HOLD) / BACK, 0, 1), k = w * (1 - sm(out)); G.ext = k * k; m._fistIn = k > .45 ? 1 : 0; P.turn = -.9 + 1.7 * k; P.bend = .1 + .4 * k; P.lean = -.1 * k; P.hr[0] = -1.4 + 1.2 * k; P.hr[1] = 2.8; P.hr[2] = -.9 + 3.1 * k; P.hr[3] = 1;
        if (last && G.spent && out <= 0) { P.lean += .12 * Math.sin(c * 11); P.bend += .1 * Math.sin(c * 8); G.shake = Math.max(G.shake, .35); }
        if (c >= OPEN && !mv.hit) {
          mv.hit = true; stats.punches++; const f = G.f, y = f.rotation.y, dx = p.pos.x - f.position.x, dz = p.pos.z - f.position.z, s = dx * Math.sin(y) + dz * Math.cos(y), l = Math.abs(dx * Math.cos(y) - dz * Math.sin(y)), n = D.parried || 0; shake(g, .3); sfx(g, 'fs_swing_heavy', f.position, .7, 1); g.spawnDustBillow?.(f.position.x, f.position.z, 2, 1.2);
          if (!p.dead && s > -.4 && s < T.reach + .7 && l < 1.25 && p.pos.y < 2.9) { (m._meleeLabels = m._meleeLabels || new Set()).add('Lash'); g.bossHit(m, 1.05, 'Lash'); if ((D.parried || 0) !== n) { D.gates = G; drag(g, m, D); return; } } G.spent = true; if (last) { g.impactGround?.(_a.set(f.position.x + Math.sin(y) * T.reach, 0, f.position.z + Math.cos(y) * T.reach), 2, RIFT, 1, 1.4); sfx(g, 'fs_impact_low', f.position, .8, .8); }
        }
        if (c > OPEN + HOLD + BACK) { G.far = false; G.spent = false; mv.n++; mv.aim = false; mv.c = -.16; if (mv.n >= N) { G.close = true; endMove(g, m, .9); } }
      }
    }
  };
  // the hand that is through the rift is not on this side of it
  const posed = (g, m, P, dt) => { const R = m._dr; if (R && R.saved === false && R.fist) { R.hand[1].scale.copy(R.fist); R.fist = null; } pose(g, m, P, dt); const Q = m._dr; if (Q && m._fistIn) { Q.hand[1].scale.multiplyScalar(.02); Q.hand[1].updateMatrixWorld(true); } };
  window.CR_DUEL.add('qm/tm_cyclops', { order: ['combo','slam','uppercut','rush','beam','pounce'], moves: CYCLOPS, leap: LEAP, poses: PO, special: 'gates', drop: .8, bodyR: .42, lair: true, arena: 14, tint: RIFT, dirt: 0x4a4468, pose: posed, air, reel, grow() {},
    warm: (g) => { const m = g._duelNow && g._duelNow.m; warm('cyc', () => { const A = m && m.glbNode && arm(m), L = [gate(), beamMesh()]; if (A) { const o = new THREE.Mesh(A.geo, A.mat); o.castShadow = o.receiveShadow = true; L.push(o); } return L; })(g); }, tick: tickGates,
    clear(g, D) { shutGates(D); if (D.beam) { D.beam.parent?.remove(D.beam); D.beam.geometry.dispose(); D.beam = null; } if (D.cut) { D.cut.o.parent?.remove(D.cut.o); D.cut.o.geometry.dispose(); D.cut = null; } hideTrail(); } });

  // a spent arm can be cut, a boulder can be cut out of the air
  const useSkill = GP.useSkill;
  GP.useSkill = function (slot, ai, actor) {
    const p = this.player, c0 = p?.cooldowns?.[slot] || 0, r = useSkill.apply(this, arguments);
    if (ai || (actor && actor !== p) || !p || !((p.cooldowns?.[slot] || 0) > c0 + .01)) return r;
    for (const m of this.monsters) { const D = active(m), G = D && D.gates; if (!G || !G.spent || G.close) continue; const y = G.f.rotation.y, dx = p.pos.x - G.f.position.x, dz = p.pos.z - G.f.position.z, s = clamp(dx * Math.sin(y) + dz * Math.cos(y), 0, T.reach), d = Math.hypot(dx - Math.sin(y) * s, dz - Math.cos(y) * s); if (d < (/ranger|arcanist/.test(p.classId) ? 10 : 3.6)) setTimeout(() => strikeArm(this, m, D, slot === 1 ? 1 : 2), 140); }
    return r;
  };
})();
