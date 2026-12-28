/* =============================================================================
 * CHRONO-RIFT  -  MALAKOR  (the last fight)      engines: mmo_duel.js (the knight), mmo_titans.js (the titan)
 *
 * THE KNIGHT is a duel between equals: a sword string, a thrust, an overhead cut that sticks in the floor.
 *   STEP       he leaves an echo of himself where he stood, cuts at your side, and then the echo comes through too.
 *   SIGNATURE  THE HOURS: he drives his sword into the middle of the great clock and its hands begin to turn. Jump
 *              them as they pass and keep hitting him. Break his guard and the clock stops.
 * THE TITAN rises out of the clock at a third of his health.
 *   CLEAVE     a blade buried in the floor. Strike it until he cannot pull it out, or press Alt and run up the arm to
 *              the hourglass in his chest.
 *   SCISSORS   both blades, low: jump, and jump again.     HAND   the great hand sweeps the whole floor: jump.
 *   STOMP      the pedestal drops: jump the wave.          EPOCHS the clock's own wheels come down.
 *  Tuning: CR_MALAKOR.T, CR_MALAKOR.K
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_TITAN || !window.CR_DUEL || !window.CR_BRUTES || !window.CR_BRUTES.lib) return;
  const { V, clamp, sm, wrap, dist, lerp, sfx, ground, shake, say, mark, burst, glint, open, openTick, phaseUp, strike, measure, bind, axes, finish } = CR_TITAN.lib;
  const GP = ChronoRiftCoOpGame.prototype, DL = window.CR_DUEL.lib, BL = window.CR_BRUTES.lib, UP = V(0, 1, 0);
  const K = { hourT: 9.2, minute: 1.75, hour: -.8, len: 13 };
  const T = {
    room: 11, speed: 2.7, turn: .9, stand: 9.5, reach: 11.6, cut: 5, stuck: 3.4, sag: 10, eyeH: 5.0, eyeT: 7,
    openMax: 17, roam: 2.8, headTop: 5.4, headK: 9, bodyK: 4, headFar: .62, slam: .03, death: 10.4,
    cam: { zoom: 16.5, pitch: .27, fov: 60 }, camOpen: { zoom: 13, pitch: .22, fov: 56 }, camWide: { zoom: 20, pitch: .4, fov: 60 }, camEye: { zoom: 11.5, pitch: .2, fov: 56 }
  };
  const stats = { hours: 0, jumped: 0, steps: 0, cleaves: 0, trapped: 0, climbs: 0, hands: 0, stomps: 0 }; window.CR_MALAKOR = { T, K, stats };
  const SAND = [0xffd98a, 0xb58cff, 0xfff4d8], _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _p = V(0, 0, 0), _s = V(1, 1, 1), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  const rnd = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

  // ================================================================ the great clock: floor, hands, falling wheels
  function face() {
    const N = 2048, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, A = mk(), B = mk(), x = A.getContext('2d', { willReadFrequently: true }), h = B.getContext('2d', { willReadFrequently: true }), r = rnd(77), C = N / 2, R = C * .985;
    x.fillStyle = '#3d3a47'; x.fillRect(0, 0, N, N); h.fillStyle = '#9a9a9a'; h.fillRect(0, 0, N, N);
    const rings = [0, .13, .3, .47, .64, .8, .93, 1], seg = [1, 12, 12, 24, 24, 36, 48];
    // dark marble, every slab cut from a different block
    for (let i = 0; i < 7; i++) for (let j = 0; j < seg[i]; j++) {
      const a0 = j / seg[i] * 6.2832 + (i % 2 ? .13 : 0), a1 = a0 + 6.2832 / seg[i], v = r(), light = i === 5 ? 14 : 0; for (const q of [x, h]) { q.save(); q.beginPath(); q.arc(C, C, R * rings[i + 1], a0, a1); q.arc(C, C, Math.max(.1, R * rings[i]), a1, a0, true); q.closePath(); }
      x.fillStyle = `rgb(${50 + v * 26 + light | 0},${48 + v * 24 + light | 0},${60 + v * 28 + light | 0})`; x.fill(); x.clip(); h.fillStyle = `rgb(${148 + v * 14 | 0},${148 + v * 14 | 0},${148 + v * 14 | 0})`; h.fill();
      const am = (a0 + a1) / 2, rm = R * (rings[i] + rings[i + 1]) / 2, px = C + Math.cos(am) * rm, py = C + Math.sin(am) * rm, sp = R * .3;
      for (let k = 0; k < 7; k++) { let vx = px + (r() - .5) * sp * 2, vy = py + (r() - .5) * sp * 2, d = r() * 6.28; x.strokeStyle = r() > .4 ? `rgba(168,160,190,${.05 + r() * .16})` : 'rgba(18,16,26,.35)'; x.lineWidth = .8 + r() * 3; x.beginPath(); x.moveTo(vx, vy); for (let n = 0; n < 12; n++) { d += (r() - .5) * .9; vx += Math.cos(d) * 26; vy += Math.sin(d) * 26; x.lineTo(vx, vy); } x.stroke(); }
      x.restore(); h.restore(); for (const [q, s, w] of [[x, 'rgba(12,10,18,.95)', 5], [h, '#2a2a2a', 7]]) { q.strokeStyle = s; q.lineWidth = w; q.beginPath(); q.arc(C, C, R * rings[i + 1], a0, a1); q.stroke(); q.beginPath(); q.moveTo(C + Math.cos(a0) * R * rings[i], C + Math.sin(a0) * R * rings[i]); q.lineTo(C + Math.cos(a0) * R * rings[i + 1], C + Math.sin(a0) * R * rings[i + 1]); q.stroke(); }
    }
    // brass let into the stone, worn where it has been walked on
    const brass = (f) => { x.save(); x.shadowColor = 'rgba(8,6,10,.9)'; x.shadowBlur = 7; x.strokeStyle = x.fillStyle = '#7d6740'; f(x); x.restore(); x.strokeStyle = x.fillStyle = 'rgba(206,184,140,.28)'; x.save(); x.translate(-2, -2); f(x); x.restore(); h.strokeStyle = h.fillStyle = '#d8d8d8'; f(h); };
    brass((q) => { for (const [k, w] of [[.13, 12], [.64, 13], [.8, 9], [.93, 15]]) { q.lineWidth = w; q.beginPath(); q.arc(C, C, R * k, 0, 6.2832); q.stroke(); } for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, b = i % 5 === 0; q.lineWidth = b ? 13 : 5; q.beginPath(); q.moveTo(C + Math.cos(a) * R * .8, C + Math.sin(a) * R * .8); q.lineTo(C + Math.cos(a) * R * (b ? .838 : .822), C + Math.sin(a) * R * (b ? .838 : .822)); q.stroke(); } for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; q.beginPath(); q.moveTo(C + Math.cos(a) * R * .47, C + Math.sin(a) * R * .47); q.lineTo(C + Math.cos(a + .05) * R * .22, C + Math.sin(a + .05) * R * .22); q.lineTo(C + Math.cos(a) * R * .15, C + Math.sin(a) * R * .15); q.lineTo(C + Math.cos(a - .05) * R * .22, C + Math.sin(a - .05) * R * .22); q.closePath(); q.fill(); } });
    const NUM = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']; brass((q) => { q.font = `600 ${N * .058 | 0}px Georgia, serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; NUM.forEach((s, i) => { const a = i / 12 * 6.2832 - 1.5708; q.save(); q.translate(C + Math.cos(a) * R * .72, C + Math.sin(a) * R * .72); q.rotate(a + 1.5708); q.fillText(s, 0, 0); q.restore(); }); });
    for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R, s = 20 + r() * 110, gx = C + Math.cos(a) * d, gy = C + Math.sin(a) * d, G = x.createRadialGradient(gx, gy, 0, gx, gy, s); G.addColorStop(0, `rgba(${r() > .5 ? '20,17,28' : '120,108,140'},${.05 + r() * .16})`); G.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = G; x.fillRect(Math.floor(gx - s) - 1, Math.floor(gy - s) - 1, Math.ceil(s * 2) + 3, Math.ceil(s * 2) + 3); }   // its own square only: 260 fills of the whole floor held the page for 3.6 s
    for (let i = 0; i < 16; i++) { let a = r() * 6.28, px = C + Math.cos(a) * R * (.2 + r() * .8), py = C + Math.sin(a) * R * (.2 + r() * .8); x.strokeStyle = 'rgba(8,7,12,.85)'; h.strokeStyle = '#1c1c1c'; const pts = [[px, py]]; a = r() * 6.28; for (let k = 0; k < 9; k++) { a += (r() - .5) * 1.1; px += Math.cos(a) * 34; py += Math.sin(a) * 34; pts.push([px, py]); } for (const q of [x, h]) { q.lineWidth = 1.5 + r() * 3; q.beginPath(); pts.forEach((p, n) => n ? q.lineTo(...p) : q.moveTo(...p)); q.stroke(); } }
    // the rim is broken: whole slabs are gone
    x.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 48; j++) { const a0 = j / 48 * 6.2832 + .0, k = r(), d = k < .3 ? .8 + r() * .1 : k < .55 ? .94 : 1.1; if (d > 1) continue; x.beginPath(); x.arc(C, C, R * 1.1, a0, a0 + .131); x.arc(C, C, R * d, a0 + .131 - .02 * r(), a0 + .02 * r(), true); x.closePath(); x.fill(); } x.beginPath(); x.rect(0, 0, N, N); x.arc(C, C, R, 0, 6.2832, true); x.fill('evenodd'); x.globalCompositeOperation = 'source-over';
    const tx = (c, s) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (s) t.encoding = THREE.sRGBEncoding; return t; }; return { map: tx(A, true), bump: tx(B) };
  }
  function floor(g, c, R) {
    const nr = 44, na = 96, P = [], U = [], I = []; for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const a = j / na * 6.2832, d = i / nr * R, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; P.push(x, ground(g, x, z) + .05, z); U.push(.5 + Math.cos(a) * d / R * .5, .5 - Math.sin(a) * d / R * .5); }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I); G.computeVertexNormals();
    const t = face(), M = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: .09, roughness: .62, metalness: .08, alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); M.userData.noTerrain = true;
    const o = new THREE.Mesh(G, M); o.userData.noTerrain = true; o.receiveShadow = true; o.renderOrder = -1; g.scene.add(o); return { o, dispose() { g.scene.remove(o); G.dispose(); M.dispose(); t.map.dispose(); t.bump.dispose(); } };
  }
  function handGeo(w) {                                               // a wrought clock hand, one metre of length = one unit
    const s = new THREE.Shape(); s.moveTo(-w * .5, 0); s.lineTo(-w * .34, .3); s.quadraticCurveTo(-w * .3, .5, -w * .95, .58); s.quadraticCurveTo(-w * 1.05, .68, -w * .3, .74); s.lineTo(0, 1); s.lineTo(w * .3, .74); s.quadraticCurveTo(w * 1.05, .68, w * .95, .58); s.quadraticCurveTo(w * .3, .5, w * .34, .3); s.lineTo(w * .5, 0); s.closePath();
    const e = new THREE.Path(); e.moveTo(0, .585); e.quadraticCurveTo(-w * .62, .62, 0, .705); e.quadraticCurveTo(w * .62, .62, 0, .585); s.holes.push(e); const G = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelThickness: .008, bevelSize: .006, bevelSegments: 2, curveSegments: 14 }); G.rotateX(Math.PI / 2); G.computeVertexNormals(); return G;   // lies flat, points along +z
  }
  function buildHands(g, c) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b2833, roughness: .42, metalness: .6 }), brass = new THREE.MeshStandardMaterial({ color: 0x8a6226, roughness: .3, metalness: .7, emissive: 0x3a2206, emissiveIntensity: .5 }); mat.userData.noTerrain = brass.userData.noTerrain = true; const L = [[K.len, .085], [K.len * .72, .13]].map(([len, w]) => { const o = new THREE.Mesh(handGeo(w), mat); o.userData.noTerrain = true; o.castShadow = o.receiveShadow = true; const n = new THREE.Mesh(handGeo(w * .62), brass); n.userData.noTerrain = true; n.frustumCulled = false; n.receiveShadow = true; n.scale.set(1, .5, .93); n.position.set(0, .012, .025); o.add(n); o.frustumCulled = false; o.visible = false; g.scene.add(o); return { o, len, ang: 0, w: 0, k: 0, on: false, was: 0 }; });
    const gy = ground(g, c.x, c.z), hub = new THREE.Mesh(new THREE.CylinderGeometry(.42, .62, .34, 20), brass); hub.userData.noTerrain = true; hub.castShadow = true; hub.visible = false; hub.position.set(c.x, gy + .42, c.z); g.scene.add(hub); return { L, mat, dispose() { g.scene.remove(hub); hub.geometry.dispose(); for (const h of L) { g.scene.remove(h.o); h.o.geometry.dispose(); h.o.children[0].geometry.dispose(); } mat.dispose(); brass.dispose(); },
      show(i, ang, w, len) { const h = L[i]; h.on = true; h.ang = h.was = ang; h.w = w; h.len = len || h.len; h.turned = 0; }, hide() { for (const h of L) h.on = false; },
      tick(g, dt, hit) {
        hub.visible = L[0].k > .9;
        for (const h of L) {
          h.k = clamp(h.k + (h.on ? dt * 1.6 : -dt * 2.6), 0, 1); h.o.visible = h.k > .01; if (!h.o.visible) continue; if (h.on && h.k >= 1) { h.was = h.ang; h.ang += h.w * dt; h.turned += Math.abs(h.w * dt); }
          const ex = c.x + Math.sin(h.ang) * h.len, ez = c.z + Math.cos(h.ang) * h.len, ey = ground(g, ex, ez), up = .42 - 1.1 * (1 - sm(h.k)); h.o.position.set(c.x, gy + up, c.z); h.o.rotation.set(-Math.atan2(ey - gy, h.len), h.ang, 0, 'YXZ'); h.o.scale.set(h.len, h.len * .85, h.len);
          if (!h.on || h.k < 1) continue; const p = g.player, d = dist(p.pos, c); if ((h.puff = (h.puff || 0) - dt) < 0) { h.puff = .05; const r = h.len * (.3 + Math.random() * .7); g.vfxSparks?.(V(c.x + Math.sin(h.ang) * r, .2, c.z + Math.cos(h.ang) * r), 2, { cols: SAND, speed: [1, 4.5], life: [.15, .45], grav: -8, width: .035 }); }
          const e0 = wrap(Math.atan2(p.pos.x - c.x, p.pos.z - c.z) - h.was), e1 = wrap(Math.atan2(p.pos.x - c.x, p.pos.z - c.z) - h.ang); if (d > 1.3 && d < h.len + .4 && Math.abs(e0) < 1 && e0 * e1 <= 0) hit(h, p.pos.y < .75);
        }
      } };
  }

  // ================================================================ an echo: his own body, held still in one moment
  let ghostMat = null;
  function ghostMaterial() {
    return ghostMat || (ghostMat = new THREE.ShaderMaterial({ skinning: true, transparent: true, depthWrite: true, uniforms: { uO: { value: 0 }, uY: { value: 0 }, uT: { value: 0 } },
      vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nuniform float uY; varying vec3 vN, vE, vW;\nvoid main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 w = modelMatrix * vec4(transformed, 1.); w.y += uY; vW = w.xyz; vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * objectNormal); vec4 e = viewMatrix * w; vE = e.xyz; gl_Position = projectionMatrix * e; }',
      fragmentShader: 'uniform float uO, uT; varying vec3 vN, vE, vW;\nfloat h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }\nvoid main(){ float f = pow(1. - abs(dot(normalize(vE), normalize(vN))), 2.2), q = n(vW * vec3(2.6, 1.6, 2.6) - vec3(0., uT * 1.6, 0.)) * .65 + n(vW * 8.) * .35; if (q > uO * 1.25) discard; vec3 c = mix(vec3(.05, .035, .12), vec3(.62, .50, .98), f); c += vec3(1., .82, .5) * smoothstep(.10, .0, uO * 1.25 - q) * .8 * step(uO, .95); gl_FragColor = vec4(c, .34 + .6 * f);\n#include <encodings_fragment>\n}' }));
  }
  function echo(g, m, life) {
    const L = [], y = ground(g, m.pos.x, m.pos.z), G = { L, t: 0, life, dx: 0, dz: 0, x: m.pos.x, z: m.pos.z, set(x, z) { for (const q of L) { q.o.position.x += x - this.x; q.o.position.z += z - this.z; } this.x = x; this.z = z; } }, root = new THREE.Group(); G.root = root; root.matrixAutoUpdate = true; g.scene.add(root); root.userData.noTerrain = true;
    m.glbNode.traverse((s) => {
      if (!s.isMesh || !s.visible) return; const M = ghostMaterial().clone(); M.uniforms.uY.value = y; M.userData.noTerrain = true; let o;
      if (s.isSkinnedMesh) { const S = s.skeleton, k = new THREE.Skeleton(S.bones, S.boneInverses); s.updateMatrixWorld(true); k.update(); const inv = s.matrixWorld.clone(); k.boneMatrices = Float32Array.from(k.boneMatrices); if (k.computeBoneTexture) k.computeBoneTexture(); k.update = () => {}; o = new THREE.SkinnedMesh(s.geometry, M); o.bind(k, s.bindMatrix.clone()); o.bindMode = 'detached'; o.bindMatrixInverse.identity(); G.sk = k; }
      else { M.skinning = false; o = new THREE.Mesh(s.geometry, M); const p = V(0, 0, 0), q = new THREE.Quaternion(), c = V(1, 1, 1); s.matrixWorld.decompose(p, q, c); o.position.copy(p); o.quaternion.copy(q); o.scale.copy(c); }
      o.frustumCulled = false; o.userData.noTerrain = true; o.renderOrder = 4; root.add(o); L.push({ o, M });
    }); G.dispose = () => { g.scene.remove(root); for (const q of L) q.M.dispose(); G.sk?.boneTexture?.dispose?.(); }; return G;
  }
  function tickEchoes(g, D, dt) { const E = D.echo; if (!E) return; for (let i = E.length - 1; i >= 0; i--) { const G = E[i]; G.t += dt; const o = Math.min(1, G.t * 9 + .4) * (1 - sm((G.t - G.life + .45) / .45)); for (const q of G.L) { q.M.uniforms.uO.value = o; q.M.uniforms.uT.value = G.t; } if (G.t > G.life) { G.dispose(); E.splice(i, 1); } } }

  // ================================================================ THE KNIGHT   (metres from his feet, x to his left, for a five metre body)
  const arena = () => (TITAN && TITAN.built) || null, OVER = { hat: 2.3, hatR: 0, tg: 1 }, GUARD = { hr: [-.7, 2.5, 1.2], hat: .9, hatR: .5 };
  const cutFx = (g, m, a) => { g.vfxSparks?.(V(m.pos.x + Math.sin(m.yaw + a) * 3, .3, m.pos.z + Math.cos(m.yaw + a) * 3), 7, { cols: SAND, speed: [2, 7], life: [.15, .4], grav: -10, width: .035 }); };
  const KNIGHT = {
    // four cuts; the last one waits
    string: {
      range: [0, 5.8], w: 3.2, lock: .34, dur: 3.05, stuck: [2.2, 2.8], lunge: [[.34, .5, 1.6], [.72, .9, 1.4], [1.1, 1.28, 1.3], [1.92, 2.1, 2.2]],
      keys: [[0, {}], [.32, { turn: -1.0, lean: .12, bend: .1, sq: .16, hr: [-1.7, 2.8, -.5], hl: [.7, 2.6, 1.0], hat: .5, hatR: -2.3 }], [.5, { turn: .95, lean: -.12, bend: .38, sq: .22, hr: [.9, 1.9, 1.7], hl: [1.5, 2.4, -.5], hat: -.1, hatR: 1.4 }, 'hit'], [.7, { turn: 1.15, lean: -.14, bend: .25, sq: .2, hr: [1.0, 2.7, .7], hl: [1.6, 2.5, -.7], hat: .5, hatR: 2.3 }],
        [.88, { turn: -.9, lean: .12, bend: .4, sq: .24, hr: [-1.7, 1.7, 1.2], hl: [.9, 2.4, 1.1], hat: -.15, hatR: -1.5 }, 'hit'], [1.08, { turn: -.7, bend: .5, sq: .34, hr: [-1.4, 1.1, .2], hl: [.8, 2.2, 1.0], hat: -.9, hatR: -.9 }], [1.27, { turn: .4, bend: -.2, sq: -.04, hr: [.2, 4.6, 1.3], hl: [1.5, 2.2, -.4], hat: 1.4, hatR: .3 }, 'hit'],
        [1.55, { bend: -.35, sq: .05, nod: -.15, hr: [-.35, 4.9, -.1], ...OVER }], [1.92, { bend: -.46, sq: .02, nod: -.2, hr: [-.35, 5.1, -.3], hat: 2.6, tg: 1 }], [2.09, { bend: .85, sq: .36, hr: [-.15, 1.3, 1.9], hat: -.5, tg: 1 }, 'hit'], [2.6, { bend: .75, sq: .32, hr: [-.15, 1.3, 1.8], hat: -.5, tg: 1 }], [3.05, {}]],
      hits: [{ t: .46, shape: 'arc', r: 5.2, arc: 2.6, mult: .7, parry: true, top: 2.5 }, { t: .84, shape: 'arc', r: 5.2, arc: 2.6, mult: .7, parry: true, top: 2.5 }, { t: 1.22, shape: 'arc', r: 5, arc: 1.7, mult: .75, parry: true, top: 4 }, { t: 2.07, shape: 'circle', at: 3, r: 2.7, mult: 1.1, parry: true, top: 2.2 }], onHit: (g, m) => cutFx(g, m, 0)
    },
    // low, and gone: the point first, the length of the hall
    thrust: {
      range: [5, 40], w: 2.5, lock: .6, dur: 2.3, stuck: [1.35, 2.05],
      keys: [[0, {}], [.36, { turn: -1.05, bend: .45, sq: .36, hr: [-1.5, 2.5, -1.2], hl: [.8, 2.3, 1.5], hat: .05, hatR: 0 }], [.62, { turn: -1.15, bend: .5, sq: .42, hr: [-1.5, 2.5, -1.4], hl: [.8, 2.3, 1.6], hat: .05, hatR: 0 }], [.74, { turn: .9, bend: .7, sq: .4, hr: [-.2, 2.3, 2.6], hl: [1.5, 2.2, -1.3], hat: 0, hatR: 0 }, 'hit'], [1.3, { turn: .95, bend: .72, sq: .42, hr: [-.2, 2.2, 2.6], hl: [1.5, 2.2, -1.3], hat: 0, hatR: 0 }], [1.6, { turn: .5, bend: .6, sq: .4, hr: [-.6, 1.8, 2.0], hl: [1.4, 1.8, -.8], hat: -.3, hatR: -.2 }], [2.3, {}]],
      hits: [{ t: 99, shape: 'arc', r: 5.2, arc: 1.1, mult: 1.2, parry: true, top: 2.4, glint: true }], tick: BL.rushTick(.64, 1.28, 21, 0x5e586e)
    },
    // through the marble, and it stays there
    chop: {
      range: [0, 6.2], w: 2.1, lock: .9, dur: 3.05, stuck: [1.12, 2.5], mark: { at: 3, r: 3.6, t: 1.06 }, lunge: [[.9, 1.05, 1.4]],
      keys: [[0, {}], [.45, { bend: -.28, sq: .1, hr: [-.4, 4.6, .3], ...OVER }], [.9, { bend: -.5, sq: -.12, nod: -.3, hr: [-.35, 5.2, -.3], hat: 2.8, tg: 1 }], [1.05, { bend: 1.05, sq: .46, hr: [-.1, 1.05, 2.0], hat: -.8, tg: 1 }, 'hit'], [1.5, { bend: 1.0, sq: .44, hr: [-.1, 1.0, 1.95], hat: -.8, tg: 1 }], [1.8, { bend: .6, sq: .26, lean: .14, hr: [-.1, 1.3, 1.75], hat: -.74, tg: 1 }], [2.1, { bend: .95, sq: .4, hr: [-.1, 1.05, 1.95], hat: -.8, tg: 1 }], [2.5, { bend: -.3, sq: 0, hr: [-.6, 3.3, .9], hat: .9, tg: .6 }, 'out'], [3.05, {}]],
      hits: [{ t: 1.05, shape: 'circle', at: 3, r: 3.5, mult: 1.35, top: 1.4, quake: 1 }], onHit(g, m) { const f = V(Math.sin(m.yaw), 0, Math.cos(m.yaw)); g.spawnGroundGouge?.(V(m.pos.x + f.x * 2.4, 0, m.pos.z + f.z * 2.4), { dir: f, width: 2, length: 5.5, color: 0xa884ff, surface: 1, dur: 3 }); }
    },
    // he is beside you before the echo has faded; then the echo arrives
    step: {
      range: [3, 40], w: 2.6, lock: 0, dur: 2.5, stuck: [1.65, 2.3],
      keys: [[0, {}], [.28, { turn: -.9, bend: .3, sq: .3, hr: [-1.5, 2.5, -.9], hl: [.8, 2.4, 1.2], hat: .2, hatR: -1.6 }], [.78, { turn: -1.1, lean: .12, bend: .15, sq: .22, hr: [-1.7, 2.7, -.7], hl: [.7, 2.6, 1.1], hat: .45, hatR: -2.4 }], [.95, { turn: 1.0, lean: -.12, bend: .4, sq: .24, hr: [.9, 1.9, 1.7], hl: [1.5, 2.4, -.5], hat: -.1, hatR: 1.5 }, 'hit'], [1.5, { turn: 1.1, bend: .3, sq: .24, hr: [1.0, 2.0, 1.2], hl: [1.5, 2.4, -.6], hat: -.2, hatR: 1.9 }], [2.5, {}]],
      hits: [{ t: .92, shape: 'arc', r: 5.2, arc: 2.6, mult: .85, parry: true, top: 2.6 }],
      tick(g, m, D, mv, dt, t0) {
        const p = g.player, t = D.t; D.echo = D.echo || []; if (t0 < .3 && t >= .3) {
          stats.steps++; mv.e = echo(g, m, 1.75); D.echo.push(mv.e); mv.from = V(m.pos.x, 0, m.pos.z); m._gone = true; sfx(g, 'summon', 1.5, .5); g.vfxSparks?.(V(m.pos.x, 2.4, m.pos.z), 26, { cols: SAND, speed: [1, 5], life: [.3, .9], grav: 1, drag: 2, width: .04, jitter: 1.4 });
          const a = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z) + (Math.random() < .5 ? 1 : -1) * (1.5 + Math.random() * .7), r = 3.7; let x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r; const d = Math.hypot(x - D.c.x, z - D.c.z); if (d > 13) { x = D.c.x + (x - D.c.x) * 13 / d; z = D.c.z + (z - D.c.z) * 13 / d; } mv.to = [x, z];
        }
        if (t0 < .52 && t >= .52) { m.pos.x = mv.to[0]; m.pos.z = mv.to[1]; m.targetPos?.set(m.pos.x, m.targetPos.y, m.pos.z); if (m.meshRoot) { m.meshRoot.position.x = m.pos.x; m.meshRoot.position.z = m.pos.z; } m._gone = false; m.yaw = m.targetYaw = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z); g.spawnDustBillow?.(m.pos.x, m.pos.z, 2, 1.1); sfx(g, 'fs_swing_heavy', 1.4, .7); g.vfxSparks?.(V(m.pos.x, 2.4, m.pos.z), 16, { cols: SAND, speed: [2, 7], life: [.2, .5], width: .04 }); }
        if (t > .52 && t < .8) { const a = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw); m.yaw += clamp(a, -4 * dt, 4 * dt); m.targetYaw = m.yaw; }
        const E = mv.e, A = 1.52; if (!E) return; if (t0 < 1.02 && t >= 1.02) { const dx = p.pos.x - mv.from.x, dz = p.pos.z - mv.from.z, l = Math.hypot(dx, dz) || 1; mv.dir = { x: dx / l, z: dz / l }; mv.len = l + 5; g.spawnBossTelegraph?.('line', { x: mv.from.x, z: mv.from.z, yaw: Math.atan2(dx, dz), width: 2.2, length: mv.len }, A - 1.02, 0xff4a3c, null); g.glintAt?.({ pos: mv.from, plateY: 4, desiredHeight: 4, isBoss: true }, .5, 0xffe2a0, 1.1); }
        if (mv.dir && t > A - .1) { const u = clamp((t - A + .1) / .26, 0, 1), s = u * mv.len; E.set(mv.from.x + mv.dir.x * s, mv.from.z + mv.dir.z * s); const dx = p.pos.x - mv.from.x, dz = p.pos.z - mv.from.z, al = dx * mv.dir.x + dz * mv.dir.z; if (!mv.done2 && s >= al - 1.6) { mv.done2 = true; sfx(g, 'fs_swing_heavy', .9, .9); if (!p.dead && Math.abs(dx * mv.dir.z - dz * mv.dir.x) < 1.15 && p.pos.y < 2.4) { (m._meleeLabels = m._meleeLabels || new Set()).add('Lash'); g.bossHit(m, .8, 'Lash'); } } }
      }
    },
    // the hours
    hours: {
      range: [0, 40], w: 0, lock: 0, dur: 99, stuck: [1.2, 90], can: (g) => !!arena(),
      keys: [[0, {}], [.3, { sq: .3, bend: .3, hr: [-.4, 3, 1], tg: 1, hat: .5 }], [.8, { bend: -.35, sq: -.05, nod: -.2, hr: [0, 5.0, .9], tg: 1, hat: -1.45 }], [1.05, { bend: .55, sq: .5, nod: .3, hr: [0, 2.0, 1.25], tg: 1, hat: -1.5 }, 'hit'], [99, { bend: .55, sq: .5, nod: .3, hr: [0, 2.0, 1.25], tg: 1, hat: -1.5 }]],
      hits: [{ t: 1.05, shape: 'circle', at: 0, r: 3.6, mult: 1, top: 1.4, quake: 1 }], begin(g, m, D, mv) { const c = arena().c; if (dist(m.pos, c) > 1.5) { D.echo = D.echo || []; D.echo.push(echo(g, m, .8)); m.pos.x = c.x; m.pos.z = c.z; if (m.meshRoot) { m.meshRoot.position.x = c.x; m.meshRoot.position.z = c.z; } sfx(g, 'summon', 1.2, .6); } if (!g._hourTold) { g._hourTold = true; g.showLootToast?.('Jump the hands · keep hitting him to stop the clock'); } },
      tick(g, m, D, mv, dt, t0) {
        const A = arena(), t = D.t; if (!A) { endMove(g, m, .5); return; } if (t0 < 1.05 && t >= 1.05) { stats.hours++; const a = Math.atan2(g.player.pos.x - A.c.x, g.player.pos.z - A.c.z); A.hands.show(0, a + 2.4, K.minute * (1 + .12 * D.phase)); A.hands.show(1, a - 1.2, K.hour); D.hours = true; sfx(g, 'mecha_impact', .55, 1); g.epicCallout?.('THE HOURS', '#ffe2a8'); shake(g, .6); burst(g, TITAN, m.pos.x, m.pos.z, 1); }
        if (t > 1.05 && (mv.tk = (mv.tk || 0) - dt) < 0) { mv.tk = .5; sfx(g, 'sfx_impact', 2.1, .22); }
        if (t > K.hourT) { A.hands.hide(); D.hours = false; DL.wave(g, m, D, _a.set(m.pos.x, 0, m.pos.z), 12); g.impactGround?.(m.pos, 4, 0xffdf9c, 1, 3); shake(g, .6); sfx(g, 'fs_impact_low', .6, 1); endMove(g, m, 1.2); }
      }
    }
  };
  const endMove = DL.endMove, KPOSE = Object.assign(Object.create(BL.POSES), { parried: { bend: -.5, nod: -.3, turn: -.4, lean: .2, sq: .12, hr: [-2.0, 3.8, -.6], hl: [1.8, 3.2, -.2], hat: 1.5, hatR: -1.6 } });
  function knightPose(g, m, P, dt) {
    if (m._tiSkin !== m.glbNode) finish(m, { deep: 0x57505e, rim: 0xffd9a0, scale: 5, bump: .8, contrast: 1.15, rough: -.04, mix: .7, rimK: .2, sat: .45 }); const w = m.glbNode.getObjectByName('crKnightSword'); if (w && !w._mk) { w._mk = true; w.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.metalness = .35; o.material.roughness = .3; o.material.color.setHex(0xd8d2e6); o.castShadow = true; } }); } m.meshRoot.visible = !m._gone; if (!m._gone) BL.pose(g, m, P, dt);
  }
  window.CR_DUEL.add('giant/malakor_knight', { order: ['string','thrust','chop','step'], moves: KNIGHT, leap: BL.LEAP, poses: KPOSE, special: 'hours', drop: .8, bodyR: .4, lair: true, arena: 14, tint: 0xd9c08a, dirt: 0x5e586e, pose: knightPose, air: BL.air, reel: BL.reel, grow() {},
    warm(g) { try { const m = g._duelNow && g._duelNow.m; if (!m || !m.glbNode) return; const G = echo(g, m, 1); g.renderer.prelink?.(g.scene, g.camera, G.L.map((q) => q.o).concat(BL.trailMesh()), new Map()); G.dispose(); } catch (e) { /* compiled on first sight instead */ } },
    tick(g, m, D, dt) { tickEchoes(g, D, dt); if (m._gone && D.mv?.id !== 'step') m._gone = false; if (D.hours && D.mv?.id !== 'hours') { D.hours = false; arena()?.hands.hide(); } D.handHit = m; },
    clear(g, D) { D.m._gone = false; for (const G of D.echo || []) G.dispose(); D.echo = []; arena()?.hands.hide(); BL.hideTrail(); } });

  // ================================================================ THE TITAN: the body
  const SIDE = ['L', 'R'];
  function rig(g, m, F) {
    if (F.ready) return true; if (!m.glbNode || !m.meshRoot) return false; m.meshRoot.scale.setScalar(1); m.meshRoot.updateMatrixWorld(true); const names = { Base: 'Spine0', Spine0: 'Spine1', Spine1: 'Head', Head: [0, 1, .01] }; for (const s of SIDE) { names['Shoulder' + s] = 'UpperArm' + s; names['UpperArm' + s] = 'ForeArm' + s; names['ForeArm' + s] = 'Blade' + s; names['Blade' + s] = [s === 'L' ? .11 : -.11, -.2, .25]; }
    const W = F.W = measure(m, names); if (!W) return false; const k = 13 / .75; F.off = V(W.b.Base.at.x, 0, W.b.Base.at.z);
    F.arm = SIDE.map((s, i) => { const x = i ? -1 : 1, q = ['UpperArm' + s, 'ForeArm' + s, 'Blade' + s].map((n) => { const o = W.b[n]; return o; }), dir = [V(0, 0, 0).subVectors(q[1].at, q[0].at).normalize(), V(0, 0, 0).subVectors(q[2].at, q[1].at).normalize(), V(x * .11, -.2, .25).normalize()];
      q.forEach((o, n) => { o.d = dir[n]; o.rq = axes(dir[n], UP, new THREE.Quaternion()).multiply(o.fix); }); return { x, s, q, L: [q[1].at.distanceTo(q[0].at), q[2].at.distanceTo(q[1].at), .338 * k * .97], tip: V(x * 5.6, 1.6, 4.6), dir: dir[2].clone(), wt: V(x * 5.6, 1.6, 4.6), wd: dir[2].clone(), rate: 4, el: V(0, 0, 0), wr: V(0, 0, 0), tw: V(0, 0, 0), st: 'rest', hits: 0 }; });
    F.body = V(m.pos.x, 0, m.pos.z); F.yaw = Math.atan2(g.player.pos.x - m.pos.x, g.player.pos.z - m.pos.z); F.y = F.wy = -14; F.pit = F.wp = 0; F.rol = F.wr = 0; F.tw = F.wt = 0; F.nod = F.wn = 0; F.k = 4; F.v = 0; F.clock = 0; F.gone = 0; F.flail = 0; F.chest = V(0, 6, 0);
    finish(m, { deep: 0x6a5a55, rim: 0xffd9a0, scale: 9, bump: 1.1, contrast: 1.18, rough: -.02, mix: .6, rimK: .2, sat: .66 });
    m.meshRoot.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = true; for (const M of [].concat(o.material)) if (M.emissive) { M.emissive.setHex(M.emissiveMap ? 0xffffff : 0x000000); M.emissiveIntensity = M.emissiveMap ? .8 : 0; } }); F.ready = true; return true;
  }
  const loc = (F, x, z, out, y = 0) => { const s = Math.sin(F.yaw), c = Math.cos(F.yaw); return out.set(F.body.x + x * c + z * s, y, F.body.z - x * s + z * c); };
  const setQ = (b, q) => { b.parent.matrixWorld.decompose(_p, _q3, _s); b.quaternion.copy(_q3.invert().multiply(q)); b.updateMatrixWorld(true); };
  const at = (b, v) => v.setFromMatrixPosition(b.matrixWorld);
  function pose(g, m, F, dt) {
    const W = F.W, k = 1 - Math.exp(-dt * F.k), M = m.meshRoot; for (const [a, b] of [['y', 'wy'], ['pit', 'wp'], ['rol', 'wr'], ['tw', 'wt'], ['nod', 'wn']]) F[a] = lerp(F[a], F[b], k); bind(W); const br = Math.sin(F.clock * 1.3) * .012;
    M.rotation.set(0, F.yaw, 0); M.position.set(F.body.x - F.off.x * Math.cos(F.yaw) - F.off.z * Math.sin(F.yaw), F.y - F.gone, F.body.z + F.off.x * Math.sin(F.yaw) - F.off.z * Math.cos(F.yaw)); M.updateMatrixWorld(true);
    const X = V(Math.cos(F.yaw), 0, -Math.sin(F.yaw)), Z = V(Math.sin(F.yaw), 0, Math.cos(F.yaw)), tw = (n, p, t, r) => { const b = W.b[n].b; DL.twist(b, UP, t); b.updateMatrixWorld(true); DL.twist(b, X, p); b.updateMatrixWorld(true); DL.twist(b, Z, r); b.updateMatrixWorld(true); }, lk = F.flail * Math.sin(F.clock * 33) * .02;
    tw('Base', F.pit * .12, 0, F.rol * .4); tw('Spine0', F.pit * .46 + lk, F.tw * .5, F.rol * .3); tw('Spine1', F.pit * .42 + br, F.tw * .5, F.rol * .3); tw('Head', -F.pit * .5 + F.nod, -F.tw * .5, 0); const qy = _q2.setFromAxisAngle(UP, F.yaw).clone();
    for (const A of F.arm) {
      const e = 1 - Math.exp(-dt * A.rate); A.tip.lerp(A.wt, e); A.dir.lerp(A.wd, e); if (A.dir.lengthSq() < .01) A.dir.copy(A.wd); const d = _c.copy(A.dir).normalize(), tip = loc(F, A.tip.x, A.tip.z, A.tw, A.tip.y - F.gone), S = at(A.q[0].b, V(0, 0, 0)), dw = V(d.x * Math.cos(F.yaw) + d.z * Math.sin(F.yaw), d.y, -d.x * Math.sin(F.yaw) + d.z * Math.cos(F.yaw)), wr = A.wr.copy(tip).addScaledVector(dw, -A.L[2]);
      const v = V(0, 0, 0).subVectors(wr, S), mx = (A.L[0] + A.L[1]) * .985; let l = v.length(); if (l > mx) { v.multiplyScalar(mx / l); l = mx; } else if (l < 1.2) { v.setLength(1.2); l = 1.2; } wr.copy(S).add(v); dw.subVectors(tip, wr).normalize(); v.divideScalar(l);
      const ca = clamp((A.L[0] ** 2 + l * l - A.L[1] ** 2) / (2 * A.L[0] * l), -1, 1), pole = _d.copy(X).multiplyScalar(A.x).addScaledVector(Z, -.35).addScaledVector(UP, A.high ? .1 : .35); pole.addScaledVector(v, -pole.dot(v)).normalize(); A.el.copy(S).addScaledVector(v, A.L[0] * ca).addScaledVector(pole, A.L[0] * Math.sqrt(1 - ca * ca));
      const to = [V(0, 0, 0).subVectors(A.el, S).normalize(), V(0, 0, 0).subVectors(wr, A.el).normalize(), dw]; A.q.forEach((o, i) => { const b0 = _a.copy(o.d).applyQuaternion(qy); _q.setFromUnitVectors(b0, to[i]).multiply(qy).multiply(o.rq); setQ(o.b, _q.clone()); });
    }
    at(W.b.Spine1.b, F.chest).add(at(W.b.Head.b, _a)).multiplyScalar(.5).addScaledVector(Z, 1.6); F.eye.copy(F.chest); F.eye.y += ground(g, F.chest.x, F.chest.z);
  }

  // ================================================================ the fight
  const facing = (g, F) => Math.atan2(g.player.pos.x - F.body.x, g.player.pos.z - F.body.z), turnTo = (g, F, dt, w) => { const e = wrap(facing(g, F) - F.yaw); F.yaw += clamp(e, -w * dt, w * dt); return Math.abs(e); };
  function stance(F, y = 0, p = 0, k = 4, t = 0, n = 0) { F.wy = y; F.wp = p; F.wr = 0; F.wt = t; F.wn = n; F.k = k; }
  function arms(F, k = 1, rate = 4) { for (const A of F.arm) if (A.st === 'rest') { const s = Math.sin(F.clock * 1.1 + A.x) * .35; A.high = false; A.wt.set(A.x * (5.4 + s * .4), 1.5 + s, 4.4 * k); A.wd.set(A.x * .22, -.5, .82).normalize(); A.rate = rate; } }
  const rest = (F) => { for (const A of F.arm) { A.st = 'rest'; A.hits = 0; } };
  function glide(g, F, dt, v) {                                       // the pedestal grinds over the marble
    F.v = lerp(F.v, v, Math.min(1, dt * 1.6)); const c = F.arena() ? F.arena().c : F.body, s = F.v * dt, x = F.body.x + Math.sin(F.yaw) * s, z = F.body.z + Math.cos(F.yaw) * s, d = Math.hypot(x - c.x, z - c.z), mx = T.room; F.body.x = d > mx ? c.x + (x - c.x) * mx / d : x; F.body.z = d > mx ? c.z + (z - c.z) * mx / d : z;
    if (Math.abs(F.v) > .7 && (F.gr = (F.gr || 0) - dt) < 0) { F.gr = .13; const a = Math.random() * 6.28; g.spawnDebrisBurst?.(F.body.x + Math.sin(a) * 3.6, F.body.z + Math.cos(a) * 3.6, 2, 2, TITAN.dirt, { up: 2.4, scale: .24, spread: .5, startY: .05, life: .7 }); if (Math.random() < .3) g.spawnDustBillow?.(F.body.x + Math.sin(a) * 3.4, F.body.z + Math.cos(a) * 3.4, 1, 1); if (Math.random() < .25) sfx(g, 'rock_crumble', .55, .25); }
  }
  function flung(g, F, A, x, y, z, d, rate) { A.wt.set(x, y, z); A.wd.copy(d).normalize(); A.rate = rate; }
  const S = {
    wait(g, m, F, dt) { F.view = null; if (F.y > -1) stance(F, 0, .04, 2); rest(F); arms(F); glide(g, F, dt, 0); },
    // he comes up through the clock
    roar(g, m, F, dt) {
      const born = !F.born; if (!F.a) { F.a = 1; F.v = 0; F.view = T.camWide; rest(F); if (born) { F.y = -14; sfx(g, 'rock_crumble', .45, 1); sfx(g, 'dragon_growl', .45, .9); } else { sfx(g, 'dragon_roar_fierce', .5, .9); } }
      if (born) {
        const u = clamp((F.t - .5) / 2.3, 0, 1); F.k = 60; F.wy = -14 * (1 - sm(u)); F.wp = .5 * (1 - u); for (const A of F.arm) { A.high = true; flung(g, F, A, A.x * 3.4, 15, 1.5, _a.set(A.x * .15, .96, .1), 5); }
        if ((F.puff = (F.puff || 0) - dt) < 0 && u < 1) { F.puff = .11; const a = Math.random() * 6.28, r = 3 + Math.random() * 1.4; burst(g, TITAN, F.body.x + Math.sin(a) * r, F.body.z + Math.cos(a) * r, .6); shake(g, .3); g.vfxSparks?.(V(F.body.x + Math.sin(a) * r, .3, F.body.z + Math.cos(a) * r), 6, { cols: SAND, dir: V(0, 1, 0), cone: .35, speed: [4, 12], life: [.5, 1.1], width: .05, grav: -7 }); }
        if (F.t > 2.9 && F.a === 1) { F.a = 2; for (const A of F.arm) flung(g, F, A, A.x * 5.8, .3, 6, _a.set(A.x * .1, -.8, .6), 22); F.k = 14; F.wp = .3; } if (F.t > 3.1 && F.a === 2) { F.a = 3; shake(g, .9); sfx(g, 'fs_impact_low', .5, 1); sfx(g, 'dragon_roar_fierce', .45, 1); g.fovPunch?.(6); for (const A of F.arm) burst(g, TITAN, A.tw.x, A.tw.z, 1.2); g.epicCallout?.('THE CHRONO TITAN', '#ffe2a8'); } if (F.t > 4.1) { F.born = true; rest(F); F.go('stalk'); } return;
      }
      const k = sm(F.t / .5) * (1 - sm((F.t - 1.5) / .4)); stance(F, 0, -.32 * k, 6, 0, -.3 * k); for (const A of F.arm) { A.high = true; flung(g, F, A, A.x * lerp(5.4, 7.5, k), lerp(1.6, 12, k), lerp(4.4, .5, k), _a.set(A.x * lerp(.22, .5, k), lerp(-.5, .85, k), lerp(.82, .1, k)), 6); } turnTo(g, F, dt, 1); if (F.t > .55 && F.a === 1) { F.a = 2; shake(g, .7); g.fovPunch?.(5); } if (F.t > 2) { rest(F); F.go('stalk'); }
    },
    stalk(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.view = null; rest(F); } const e = turnTo(g, F, dt, T.turn), d = dist(g.player.pos, F.body); stance(F, 0, .08 + Math.abs(F.v) * .03, 3.4, .06 * Math.sin(F.clock * .9)); arms(F); glide(g, F, dt, d > T.stand ? T.speed : d < 5.6 ? -1.5 : 0);
      if (phaseUp(g, m, F)) { F.go('roar'); return; } if (F.t > [1.25, 1, .75][F.ph] && e < .5 && d < T.reach + 2 || F.t > 4.5) F.next();
    },
    // ---- one blade, straight down
    cleave(g, m, F, dt) {
      const p = g.player, up = [1.05, .95, .86][F.ph], hit = up + .13, twin = F.twin; F.v = 0;
      if (!F.a) { F.a = 1; F.view = null; F.gl = false; F.line = null; rest(F); stats.cleaves++; const s = Math.sin(facing(g, F) - F.yaw) >= 0 ? 0 : 1; F.A = F.arm[twin ? twin - 1 : s]; F.A.st = 'cut'; say(g, m, 'Epoch Cleave', 'Dodge, then strike the buried blade · Alt: run up the arm', hit); sfx(g, 'dragon_growl', .6, .7); sfx(g, 'mecha_impact', .5, .4); }
      const A = F.A; arms(F, .8); if (F.t < up * .62) turnTo(g, F, dt, 1.3);
      if (!F.line && F.t >= up * .55) { const y = facing(g, F), r = clamp(dist(p.pos, F.body) + .8, 7, 10.6); F.line = { yaw: y, r }; g.spawnBossTelegraph?.('line', { x: F.body.x + Math.sin(y) * 3, z: F.body.z + Math.cos(y) * 3, yaw: y, width: 2.8, length: r - 1.4 }, hit - F.t, 0xff3b2c, null); }
      if (F.a === 1) {
        if (F.t < up) { const k = sm(F.t / (up * .7)); stance(F, 0, -.22 * k, 6, -A.x * .25 * k, -.1 * k); A.high = true; flung(g, F, A, A.x * lerp(4.4, 2.6, k), lerp(4, 15.6, k), lerp(4, -2.6, k), _a.set(A.x * -.05, lerp(-.2, .82, k), lerp(.6, -.52, k)), 7); }
        else { const L = F.line, a = wrap(L.yaw - F.yaw); stance(F, -.4, .82, 24, A.x * .3); A.high = false; flung(g, F, A, Math.sin(a) * L.r, -.9, Math.cos(a) * L.r, _a.set(Math.sin(a) * .42 - A.x * .06, -.8, Math.cos(a) * .42), 30); }
        if (!F.gl && hit - F.t < .34) { F.gl = true; glint(g, A.tw); }
        if (F.t >= hit) {
          F.a = 2; F.b = 0; A.st = 'stuck'; A.hits = 0; const L = F.line, x = Math.sin(L.yaw), z = Math.cos(L.yaw); for (let s = 4; s <= L.r; s += 3) burst(g, TITAN, F.body.x + x * s, F.body.z + z * s, s > L.r - 3 ? 1.2 : .5); g.spawnGroundGouge?.(V(F.body.x + x * 4, 0, F.body.z + z * 4), { dir: V(x, 0, z), width: 2.8, length: L.r - 3, color: 0xa884ff, surface: 1, dur: 3.8 });
          const dx = p.pos.x - F.body.x, dz = p.pos.z - F.body.z, al = dx * x + dz * z; strike(g, m, F, al > 0 && al < L.r + 1.2 && Math.abs(dx * z - dz * x) < 1.6 && p.pos.y < 2.4, 2, 'Epoch Cleave'); shake(g, .7);
          if (g.audio?.buffers?.p6_epoch) sfx(g, 'p6_epoch', 1, .87);
          else { sfx(g, 'fs_impact_low', .62, 1); sfx(g, 'rock_crumble', .8, .7); }
          g.cameraKick?.(A.tw, 3);
        }
      } else {
        F.b += dt; const pull = F.b > .7 ? Math.max(0, Math.sin(F.b * 5.2)) : 0; stance(F, -.4 + pull * .12, .82 - pull * .12, 9, A.x * (.3 - pull * .1)); F.wr = Math.sin(F.b * 21) * .02 * pull; if (F.ride) { ride(g, m, F, dt); return; } if (A.hits >= T.cut) { stats.trapped++; F.twin = 0; F.go('trap'); return; }
        if (F.b > T.stuck) { A.st = 'rest'; const q = A.tw; burst(g, TITAN, q.x, q.z, .8); sfx(g, 'rock_crumble', 1, .6); if (F.ph > 1 && !twin) { F.twin = F.arm.indexOf(A) ? 1 : 2; F.go('cleave'); } else { F.twin = 0; F.go('stalk'); } }
      }
    },
    // ---- the blade will not come out: he falls on his own arms
    trap(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.view = null; F.v = 0; sfx(g, 'dragon_roar_fierce', .48, 1); sfx(g, 'mecha_impact', .5, 1); g.epicCallout?.('HE CANNOT PULL FREE', '#ffe2a8'); g.triggerImpact?.(.8, .08); g.vfxSparks?.(F.A.tw.clone().setY(1), 30, { cols: SAND, speed: [4, 13], life: [.3, .8], grav: -9, width: .05 }); const B = F.arm[1 - F.arm.indexOf(F.A)]; B.st = 'prop'; flung(g, F, B, B.x * 5, -.7, 5.4, _a.set(B.x * .1, -.85, .45), 16); }
      const k = clamp(F.t / .7, 0, 1); F.k = 30; F.wy = -1.3 * k * k; F.wp = .82 + .32 * k * k; F.wt = 0; F.wn = .1; F.wr = Math.sin(F.t * 15) * .05 * (1 - k); if (k >= 1) { const h = loc(F, 0, 6.2, V(0, 0, 0)); burst(g, TITAN, h.x, h.z, 1.5); shake(g, .9); g.cameraKick?.(h, 3.4); sfx(g, 'fs_impact_low', .52, 1); open(g, m, F, h, T.sag, 'trap'); }
    },
    open(g, m, F, dt) {
      if (F.ride) { ride(g, m, F, dt); return; } F.view = F.hang ? T.camEye : null; const over = openTick(g, m, F, dt), y = F.hang ? 0 : F.air, w = F.t < .5 || y ? 0 : Math.max(0, Math.sin(F.t * 4.4)) * .06; F.k = y ? 11 : 6; F.wy = -1.3 + y * .12; F.wp = F.hang ? .86 : 1.14 - y * .07 - w; F.wn = -.2 - y * .05; F.wr = Math.sin(F.clock * 7) * (y || F.hang ? .05 : .012); if (F.hang && F.t - F.hangT > T.eyeT) { F.hang = 0; F.openT = F.max; if (m._head.cc) m._head.cc.vy = -2; } if (over) { F.hang = 0; F.go('recover'); }
    },
    recover(g, m, F, dt) { if (!F.a) { F.a = 1; F.view = null; F.flail = 0; sfx(g, 'dragon_growl', .5, 1); sfx(g, 'rock_crumble', .7, .8); for (const A of F.arm) { burst(g, TITAN, A.tw.x, A.tw.z, .7); A.st = 'rest'; A.hits = 0; } } stance(F, 0, -.12 * sm(F.t / .7), 4); arms(F, 1, 5); F.wr = Math.sin(F.t * 15) * .04 * (1 - sm(F.t)); if (F.t > 1.15) F.go('stalk'); },
    // ---- both blades low, one after the other
    scissors(g, m, F, dt) {
      const p = g.player.pos, wind = [1, .92, .85][F.ph], run = .62, gap = .5; F.v = 0; F.view = T.camWide; if (!F.a) { F.a = 1; rest(F); for (const A of F.arm) A.st = 'cut'; F.sg = Math.random() < .5 ? 0 : 1; F.was = [null, null]; F.stk = [false, false]; say(g, m, 'Pendulum', 'Jump each blade', wind + .25); sfx(g, 'dragon_growl', .65, .8); g.spawnBossTelegraph?.('circle', { x: F.body.x, z: F.body.z, radius: T.reach - .6 }, wind, 0xff3b2c, null); } if (F.t < wind * .7) turnTo(g, F, dt, 1);
      let tw = 0; for (let n = 0; n < 2; n++) { const A = F.arm[n ? 1 - F.sg : F.sg], t = F.t - wind - n * gap, u = clamp(t / run, 0, 1), e = u * u * (3 - 2 * u), a = A.x * lerp(1.95, -1.35, e), r = lerp(8.6, 10.6, Math.sin(Math.min(1, u) * Math.PI)); A.high = false;
        if (t < 0) { flung(g, F, A, Math.sin(A.x * 1.95) * 8.8, 1.9, Math.cos(1.95) * 8.8, _a.set(A.x * .8, -.16, -.45), 6); if (!n) tw += A.x * .5; } else if (t < run + .1) { flung(g, F, A, Math.sin(a) * r, .75, Math.cos(a) * r, _a.set(Math.sin(a), -.16, Math.cos(a)), 32); tw += -A.x * lerp(-.5, .6, e); if (F.was[n] === null) { F.was[n] = a; sfx(g, 'fs_swing_heavy', .55 + n * .1, 1); shake(g, .3); }
          if ((F.puff = (F.puff || 0) - dt) < 0) { F.puff = .025; g.spawnDebrisBurst?.(A.tw.x, A.tw.z, 2, 4, TITAN.dirt, { up: 4, scale: .3, spread: .6, startY: .1, life: .8 }); g.vfxSparks?.(V(A.tw.x, .15, A.tw.z), 3, { cols: SAND, speed: [2, 8], life: [.15, .4], grav: -9, width: .035 }); }
          const d = dist(p, F.body), o = wrap(Math.atan2(p.x - F.body.x, p.z - F.body.z) - F.yaw), lo = Math.min(F.was[n], a) - .08, hi = Math.max(F.was[n], a) + .08; F.was[n] = a; if (!F.stk[n] && d < 11.2 && d > 3 && o > lo && o < hi && p.y < .9) { F.stk[n] = true; F.struck = false; strike(g, m, F, true, 1.35, 'Pendulum'); } } else flung(g, F, A, A.x * -2.5, 2.6, 6.5, _a.set(-A.x * .8, -.1, .5), 7); }
      stance(F, -.3, F.t < wind ? .1 : .66, 13, tw); if (F.t > wind + gap + run + .35) { rest(F); F.go('stalk'); }
    },
    // ---- the hand of the clock
    hand(g, m, F, dt) {
      const A = F.arena(); F.v = 0; F.view = T.camWide; if (!A) { F.go('stalk'); return; } if (!F.a) { F.a = 1; rest(F); say(g, m, 'The Last Hour', 'Jump the hand', 1.6); sfx(g, 'summon', .6, .8); stats.hands++; }
      const k = sm(F.t / .7) * (1 - sm((F.t - 5.2) / .5)); stance(F, 0, -.1 * k, 5, .1 * Math.sin(F.t * 2), -.2 * k); arms(F); const B = F.arm[0]; B.st = 'cut'; B.high = true; flung(g, F, B, 2.4, lerp(3, 16.4, k), lerp(4, .6, k), _a.set(-.05, lerp(-.3, .98, k), lerp(.7, .15, k)), 7);
      if (F.t > .8 && F.a === 1) { F.a = 2; const a = Math.atan2(g.player.pos.x - A.c.x, g.player.pos.z - A.c.z), s = Math.random() < .5 ? 1 : -1; A.hands.show(0, a - s * 2.6, s * (2.0 + .25 * F.ph), 24); if (F.ph) A.hands.show(1, a + s * 2.2, -s * 1.15, 19); shake(g, .5); sfx(g, 'mecha_impact', .5, 1); } if (F.t > .9 && (F.tk = (F.tk || 0) - dt) < 0) { F.tk = .5; sfx(g, 'sfx_impact', 2, .25); } if (F.t > 5.6 && F.a === 2) { F.a = 3; A.hands.hide(); rest(F); } if (F.t > 6) F.go('stalk');
    },
    // ---- the whole weight of him
    stomp(g, m, F, dt) {
      const p = g.player, W = .9, each = 1.25, n = 1 + F.ph, i = Math.floor(F.t / each), t = F.t - i * each; F.v = 0; F.view = T.camWide; arms(F, 1, 7); if (!F.a) { F.a = 1; F.n = -1; F.rg = []; rest(F); say(g, m, 'Throne Crush', 'Jump the wave', W); sfx(g, 'dragon_growl', .5, .9); }
      if (i < n) { if (t < W) { const k = sm(t / (W * .8)); stance(F, 2.4 * k, -.16 * k, 9); } else if (F.n < i) { F.n = i; stats.stomps++; stance(F, -.25, .3, 26); F.rg.push({ c: V(F.body.x, 0, F.body.z), r: 3.4, hit: false }); burst(g, TITAN, F.body.x, F.body.z, 1.5); shake(g, .75); g.cameraKick?.(F.body, 3.2); sfx(g, 'fs_impact_low', .55, 1); g.vfxGroundRing?.(V(F.body.x, 0, F.body.z), 3.4, 22, 0xd8b878, 0xfff1d4, 1.25); g.spawnGroundGouge?.(V(F.body.x, 0, F.body.z), { radial: true, width: 13, length: 13, color: 0xa884ff, surface: 1, dur: 3.2 }); } } else stance(F, 0, .05, 4);
      for (const R of F.rg || []) { R.r += dt * 15; if (R.r > 22) continue; if (Math.random() < dt * 40) for (let q = 0; q < 5; q++) { const a = Math.random() * 6.283; g.spawnDebrisBurst?.(R.c.x + Math.sin(a) * R.r, R.c.z + Math.cos(a) * R.r, 1, 2, TITAN.dirt, { up: 4.4, scale: .3, spread: .5, startY: .1, life: .7 }); } if (!R.hit && Math.abs(dist(p.pos, R.c) - R.r) < 1.1 && p.pos.y < .7) { R.hit = true; F.struck = false; strike(g, m, F, true, 1.35, 'Throne Crush'); } } if (F.t > n * each + 1) F.go('stalk');
    },
    // ---- the wheels
    epochs(g, m, F, dt) {
      const p = g.player.pos, n = 6 + F.ph * 3, A = F.arena(); F.v = 0; turnTo(g, F, dt, .8); if (!F.a) { F.a = 1; F.n = 0; rest(F); say(g, m, 'Falling Epochs', 'Keep moving', 1); sfx(g, 'summon', .5, .9); } const k = sm(F.t / .6) * (1 - sm((F.t - .8 - n * .27) / .5)); stance(F, 0, -.3 * k, 5, 0, -.35 * k); for (const B of F.arm) { B.st = 'cut'; B.high = true; flung(g, F, B, B.x * lerp(5, 6.8, k), lerp(2, 13.5, k), lerp(4, .4, k), _a.set(B.x * .4, lerp(-.4, .9, k), lerp(.7, .1, k)), 6); }
      if (F.t > .8 + F.n * .27 && F.n < n) { const i = F.n++, v = g.player.vel || { x: 0, z: 0 }, a = Math.random() * 6.28, r = i % 2 ? 2.5 + Math.random() * 6 : 0; A?.drop(m, F, V(p.x + (v.x || 0) * .6 + Math.sin(a) * r, 0, p.z + (v.z || 0) * .6 + Math.cos(a) * r)); } if (F.t > .8 + n * .27 + 1) { rest(F); F.go('stalk'); }
    }
  };
  // up the back of the buried blade to the hourglass
  function ride(g, m, F, dt) {
    const p = g.player, R = F.ride, A = F.A, H = m._head; R.t += dt; const u = clamp(R.t / 1.05, 0, 1), e = sm(u); F.view = T.camEye; const P = [V(R.x, 0, R.z), A.wr.clone().lerp(A.tw, .5), A.wr.clone(), A.el.clone(), loc(F, A.x * .6, 6.4, V(0, 0, 0), T.eyeH + .5)]; P[1].y += .5; P[2].y += .6; P[3].y += .4; P[3].y = Math.min(P[3].y, T.eyeH + 2.4); const w = e * 4, i = Math.min(3, Math.floor(w)); p.pos.lerpVectors(P[i], P[i + 1], w - i); p.vy = 0; p.grounded = false; p.yaw = Math.atan2(F.body.x - p.pos.x, F.body.z - p.pos.z); if (H) { loc(F, 0, 5.2, H.pos); H.pos.y = 0; H.cc = null; }
    if ((R.s = (R.s || 0) - dt) < 0) { R.s = .13; sfx(g, 'fs_impact_low', 1.9, .25); g.vfxSparks?.(V(p.pos.x, p.pos.y + .05, p.pos.z), 5, { cols: SAND, speed: [1, 5], life: [.15, .4], grav: -8, width: .035 }); }
    if (u >= 1) { F.ride = null; const h = loc(F, 0, 5.0, V(0, 0, 0)); if (F.st !== 'open') { const B = F.arm[1 - F.arm.indexOf(A)]; B.st = 'prop'; flung(g, F, B, B.x * 5.6, -.6, 4.6, _a.set(B.x * .1, -.85, .45), 14); open(g, m, F, h, T.sag, 'climb', T.eyeH); } F.home.copy(h); H.pos.set(h.x, 0, h.z); g.ccApply(H, 'launch', { vy: 9 }, p); if (H.cc) { H.cc.y = T.eyeH; H.cc.vy = 0; } F.hang = T.eyeH; F.hangT = F.t; p.vy = 1.5; F.flail = 1; sfx(g, 'dragon_roar_fierce', .6, .8); g.epicCallout?.('THE HOURGLASS', '#ffe2a8'); }
  }

  const TITAN = CR_TITAN.add({
    zone: 'citadel', slot: 'boss', when: (m) => m.modelKey === 'giant/malakor_titan', T, S, dirt: 0x5e586e, rock: 0x46414f, light: 0xffdf9c, rig, pose, PH: [.66, .33],
    ORDER: [['cleave','scissors','cleave','stomp'], ['cleave','hand','scissors','cleave','epochs','stomp'], ['cleave','epochs','scissors','hand','cleave','stomp']],
    start(g, m) { g.audio?.prepareSfx?.('duels'); m.cc = null; m.staggerTimer = 0; m.posture = 0; m._gone = false; if (m.hover) m.hover = 0; },
    step(g, m, F, dt) { F.clock += dt; m.pos.set(F.body.x, 0, F.body.z); m.yaw = F.yaw; },
    target(g, m, F) { if (F.st === 'cleave' && F.a === 2) return _b.copy(F.A.tw).lerp(F.A.wr, .22); const p = g.player.pos, d = dist(p, F.body) || 1; return _b.set(F.body.x + (p.x - F.body.x) / d * 3.4, 0, F.body.z + (p.z - F.body.z) / d * 3.4); },
    solid(g, m, F) { const p = g.player; if (p.pos.y > 3 || F.ride) return; const d = dist(p.pos, F.body), r = F.st === 'roar' && !F.born ? 6 : F.st === 'open' || F.st === 'trap' ? 4.6 : 4; if (d < r && d > .01) { p.pos.x += (p.pos.x - F.body.x) / d * (r - d) * .5; p.pos.z += (p.pos.z - F.body.z) / d * (r - d) * .5; } },
    onHit(g, m, F, n, heavy) { if (F.st === 'cleave' && F.a === 2 && !F.ride) { F.A.hits += heavy ? 1.7 : 1; const q = m._head.pos; g.vfxSparks?.(V(q.x, 1, q.z), 9, { cols: SAND, speed: [3, 10], life: [.15, .5], grav: -11, width: .04 }); } return 1; },
    onParry(g, m, F) { if (F.st !== 'cleave' || F.a !== 1 || !F.line) return false; F.struck = true; const A = F.A; A.tip.copy(A.wt); A.st = 'stuck'; F.a = 2; F.b = 0; A.hits = T.cut; return true; },
    onDown(g, m, F) { F.flail = 1; }, canClimb(g, m, F) { const p = g.player.pos; if (F.ride || F.hang) return false; return F.st === 'cleave' && F.a === 2 && F.b > .2 && dist(p, F.A.tw) < 4.2 || F.st === 'open' && F.t > .3 && F.A && (dist(p, F.home) < 5 || dist(p, F.A.tw) < 4); }, climb(g, m, F) { const p = g.player.pos; stats.climbs++; F.ride = { t: 0, x: p.x, z: p.z }; },
    stop(g, m, F) { F.view = null; F.ride = null; F.hang = 0; F.flail = 0; F.twin = 0; F.arena()?.hands.hide(); if (F.arm) rest(F); },
    // the sand runs out
    dying(g, m, F, dt, t) {
      F.clock += dt; F.v = 0; if (!F.fell) { F.fell = 1; F.ride = null; F.view = T.camWide; F.arena()?.hands.hide(); rest(F); sfx(g, 'dragon_roar_fierce', .42, 1); g.vfxSparks?.(F.chest.clone(), 60, { cols: SAND, speed: [3, 14], life: [.5, 1.6], grav: -6, width: .06 }); }
      const up = sm(t / .8) * (1 - sm((t - 1.9) / .7)), dn = sm((t - 1.9) / 1.1); F.k = 6; F.wy = -1.6 * dn; F.wp = -.4 * up + 1.25 * dn; F.wn = -.5 * up + .5 * dn; F.wt = .25 * up; F.wr = .12 * dn; F.flail = up;
      for (const A of F.arm) { A.high = up > .5; if (dn < .15) flung(g, F, A, A.x * lerp(5.4, 3.2, up), lerp(1.6, 9.5, up), lerp(4.4, 4.6, up), _a.set(-A.x * .75 * up, .1, .6), 5); else flung(g, F, A, A.x * 6.4, -.2, 5.6, _a.set(A.x * .35, -.42, .84), 5); }
      if (t > 1 && t < 4.6 && (F.sand = (F.sand || 0) - dt) < 0) { F.sand = .035; g.vfxSparks?.(F.chest, 3, { cols: SAND, dir: V(Math.sin(F.yaw) * .5, -1, Math.cos(F.yaw) * .5), cone: .25, speed: [1, 4], life: [.7, 1.4], grav: -9, width: .05 }); } if (t > 2.75 && F.fell === 1) { F.fell = 2; loc(F, 0, 5.5, _a); burst(g, TITAN, _a.x, _a.z, 1.8); shake(g, 1); sfx(g, 'fs_impact_low', .45, 1); sfx(g, 'rock_crumble', .5, 1); }
      const k = sm((t - 5.4) / 4.4); F.gone = 12.5 * k; if (k > 0 && k < .95 && (F.puff = (F.puff || 0) - dt) < 0) { F.puff = .1; const a = Math.random() * 6.28, r = 2 + Math.random() * 6; g.vfxSparks?.(V(F.body.x + Math.cos(a) * r, .4, F.body.z + Math.sin(a) * r), 6, { cols: SAND, dir: V(0, 1, 0), cone: .4, speed: [2, 6], life: [.8, 1.8], width: .05, grav: -1, drag: .5 }); g.spawnDustBillow?.(F.body.x + Math.cos(a) * r, F.body.z + Math.sin(a) * r, 1, 1.4); if (Math.random() < .3) shake(g, .2); }
    },
    build(g, c) {
      const F = floor(g, c, 25.5), A = { c, floor: F, hands: buildHands(g, c), G: [] }, P = window.CR_RUINS && CR_RUINS.piece, im = P ? P(g, 'gear0', 0x7c6236, 12) : null, M = new THREE.Matrix4(); M.makeScale(0, 0, 0); if (im) { for (let i = 0; i < 12; i++) im.setMatrixAt(i, M); g.scene.add(im); } A.im = im; for (let i = 0; i < 12; i++) A.G.push({ i, t: -1 });
      A.drop = (m, F, to) => { const q = A.G.find((x) => x.t < 0); if (!q) return; Object.assign(q, { t: 0, to, m, F, hit: false, a: Math.random() * 6.28, lx: (Math.random() - .5) * .9, lz: (Math.random() - .5) * .9 }); mark(g, to.x, to.z, 2.4, 1.05); }; return A;
    },
    unbuild(g, A) { A.floor.dispose(); A.hands.dispose(); if (A.im) { g.scene.remove(A.im); A.im.dispose?.(); } },
    arenaTick(g, A, dt) {
      A.hands.tick(g, dt, (h, low) => { const m = g.monsters.find((q) => !q.dead && (q._ti && q._ti.D === TITAN || q._duel && q.modelKey === 'giant/malakor_knight')); if (!m || g.player.dead) return; if (low) g.bossHit(m, .9, 'Clock Hand'); else { stats.jumped++; if (m._duel) g.onPerfectDodge?.(m); } });
      if (!A.im) return; let any = false; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
      for (const q of A.G) { if (q.t < 0) continue; any = true; q.t += dt; const u = q.t / 1.05, gy = ground(g, q.to.x, q.to.z), end = u > 1 ? sm((q.t - 2.6) / .8) : 0; if (u >= 1 && !q.hit) { q.hit = true; burst(g, TITAN, q.to.x, q.to.z, .8); shake(g, .35); sfx(g, 'mecha_impact', .7 + Math.random() * .3, .6); sfx(g, 'fs_impact_low', .9, .6); g.vfxSparks?.(V(q.to.x, .4, q.to.z), 18, { cols: SAND, speed: [3, 11], life: [.2, .6], grav: -10, width: .045 }); q.F.struck = false; if (!q.m.dead) strike(g, q.m, q.F, dist(g.player.pos, q.to) < 2.4 && g.player.pos.y < 2.6, 1.2, 'Falling Epochs'); }
        const y = u < 1 ? 26 * (1 - u * u) : -end * 3; E.set(q.lx + (u < 1 ? u * 2 : 2), q.a + (u < 1 ? q.t * 3 : 3.15), q.lz); M.compose(V(q.to.x, gy + y - .3, q.to.z), Q.setFromEuler(E), V(.8, .8, .8)); if (end >= 1) { M.makeScale(0, 0, 0); q.t = -1; } A.im.setMatrixAt(q.i, M); } if (any) A.im.instanceMatrix.needsUpdate = true;
    }
  });

  // the change of form belongs to the ground he comes out of, not to a light show
  if (GP.playMalakorTitanVfx && TITAN) { const old = GP.playMalakorTitanVfx; GP.playMalakorTitanVfx = function (m) { if (!CR_TITAN.lib.solo(this)) return old.apply(this, arguments); this.slowMo?.(.3, .9); this.triggerImpact?.(1, .1); shake(this, .8); const x = m.pos.x, z = m.pos.z; burst(this, TITAN, x, z, 1.4); this.vfxSparks?.(V(x, 2.6, z), 70, { cols: SAND, speed: [3, 13], life: [.5, 1.6], grav: -4, drag: 1.2, width: .055, jitter: 1.2 }); sfx(this, 'mecha_impact', .45, 1); sfx(this, 'fs_impact_low', .5, 1); this.spawnGroundGouge?.(V(x, 0, z), { radial: true, width: 15, length: 15, color: 0xa884ff, surface: 1, dur: 5 }); }; }
})();
