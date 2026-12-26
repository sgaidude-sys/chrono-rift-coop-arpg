/* =============================================================================
 * CHRONO-RIFT  -  DUEL: AZHAZEL, THE AZURE TYRANT (Infernal Rift)   (engine: mmo_duel.js, body: mmo_duel_brutes.js)
 *
 * A greatsword as long as he is tall. Golden glint = parry it. Red ground = get out, or jump.
 *
 * SIGNATURE: he drives the sword into the ground and leaves it there. Walls of azure fire run out from it and cut the
 *            arena into slices, and he hunts the hero from the air. Jump the walls, or dodge through them. The fire is
 *            fed by the sword: strike it until it gives, and the Tyrant falls out of the sky with his guard broken.
 *  Tuning: window.CR_AZHAZEL.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_DUEL || !window.CR_BRUTES || !window.CR_BRUTES.lib) return;
  const { V, clamp, sm, wrap, dist, sfx, active, wave, endMove } = window.CR_DUEL.lib, { gyOf, shake, rubble, smack, rigOf, pose, trailMesh, hideTrail, rushTick, POSES, air, reel } = window.CR_BRUTES.lib, GP = ChronoRiftCoOpGame.prototype;
  const KEY = 'qm/tm_azhazel', T = { rays: [5, 5, 6], reach: 15.5, swordHp: 9, dives: [3, 3, 4], diveR: 3.3, wall: .62, wallTop: 1.35 }, stats = { rifts: 0, broken: 0, dives: 0, swordHits: 0, burns: 0, scars: 0 };
  window.CR_AZHAZEL = { T, stats };
  const FIRE = [0xf2fbff, 0x9fdcff, 0x3f8dff], BLUE = 0x6fb8ff, ASH = 0x2c2624, _a = V(0,0,0), _b = V(0,0,0), UT = { value: 0 };
  const NOISE = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); } float fb(vec2 p){ return n2(p) * .55 + n2(p * 2.1 + 7.) * .3 + n2(p * 4.3 + 3.) * .15; }';

  // ================================================================ azure fire: a crack in the ground and the flames that stand in it
  let fireMat = null, crackMat = null, quad = null;
  function mats() {
    if (fireMat) return;
    const U = () => ({ uT: UT, uR: { value: 0 }, uO: { value: 1 } });
    fireMat = new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 iP; attribute vec2 iS; uniform float uR, uO; varying vec2 vU; varying float vS, vG; void main(){ vU = vec2(position.x * 2., position.y); vS = iS.y; float g = smoothstep(0., 1.8, uR - iP.w); vG = g * uO; vec3 rt = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec3 p = iP.xyz + rt * position.x * 2.3 * iS.x * (.6 + .4 * vG) + vec3(0., position.y * 2.9 * iS.x * vG * (1. + .5 * smoothstep(1.8, 0., uR - iP.w)) - .3, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: 'uniform float uT; varying vec2 vU; varying float vS, vG;' + NOISE + 'void main(){ float y = vU.y, t = uT + vS * 9.; float n = fb(vec2(vU.x * 1.5 + vS * 31., y * 2.1 - t * 1.75)), k = fb(vec2(vU.x * 3.6 - vS * 11., y * 3.8 - t * 2.9)); float x = vU.x + (n - .5) * 1.25 * y; float w = .78 * pow(1. - y, .8) + .02; float d = abs(x) / w + (k - .45) * 1.5 * (.25 + y); float a = smoothstep(1., .45, d) * smoothstep(1., .72, y + (n - .5) * .5) * smoothstep(.02, .2, y + (k - .5) * .12) * min(1., vG * 1.4); float h = clamp((1. - d) * (1.15 - y) * 1.35, 0., 1.); vec3 c = mix(vec3(.015, .06, .34), vec3(.05, .34, .95), smoothstep(0., .4, h)); c = mix(c, vec3(.42, .80, 1.), smoothstep(.42, .95, h)); c = mix(c, vec3(.86, .96, 1.), smoothstep(.86, 1.15, h)); gl_FragColor = vec4(c * a, a * .5); }' });
    crackMat = new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'attribute vec2 iR; varying vec2 vU; varying float vR; void main(){ vU = uv; vR = iR.x; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uT, uR, uO; varying vec2 vU; varying float vR;' + NOISE + 'void main(){ float g = smoothstep(0., .8, uR - vR); float x = (vU.x - .5) * 3.4 + (n2(vec2(vR * 1.7, vU.y)) - .5) * .7 + (n2(vec2(vR * 5.3, 4.)) - .5) * .28; float wd = .1 + .16 * n2(vec2(vR * 2.3, 9.)); float core = smoothstep(wd, wd * .2, abs(x)), glow = exp(-abs(x) * 2.6), fl = .75 + .4 * n2(vec2(vR * 1.2 - uT * 2., uT)); float ed = smoothstep(1.7, .9, abs(x)); float char_ = smoothstep(1.05, .2, abs(x) + (n2(vec2(vR * 3., x * 4.)) - .5) * .7); vec3 c = vec3(.04, .24, .8) * glow * .5 * fl * uO + mix(vec3(.12, .5, 1.), vec3(.85, .97, 1.), core) * core * fl * (uO * .95 + .05); float a = char_ * .72 + core * .3; gl_FragColor = vec4(c * ed, a * ed) * g * smoothstep(0., .15, uO + .15 * step(.01, uO)); }' });
    fireMat.userData.noTerrain = crackMat.userData.noTerrain = true; quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, .5, 0);
  }
  function rift(g, x, z, angles, r0, r1, speed, life) {
    mats(); const pos = [], uv = [], ir = [], ix = [], P = [], S = [], n = Math.ceil((r1 - r0) / .78), seg = Math.ceil((r1 - r0) / .6);
    for (const a of angles) {
      const s = Math.sin(a), c = Math.cos(a), base = pos.length / 3;
      for (let i = 0; i <= seg; i++) { const r = r0 + (r1 - r0) * i / seg, w = 1.7; for (const e of [-1, 0, 1]) { const px = x + s * r + c * w * e, pz = z + c * r - s * w * e; pos.push(px, gyOf(g, px, pz) + .05, pz); uv.push(e * .5 + .5, a); ir.push(r, a); } }
      for (let i = 0; i < seg; i++) for (let j = 0; j < 2; j++) { const q = base + i * 3 + j; ix.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
      for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * (i + .5) / n, jx = (Math.random() - .5) * .34, px = x + s * r + c * jx, pz = z + c * r - s * jx; P.push(px, gyOf(g, px, pz), pz, r); S.push((.62 + Math.random() * .42) * (1 - .3 * sm((r - r1 + 2.5) / 2.5)), Math.random()); }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('iR', new THREE.Float32BufferAttribute(ir, 2)); G.setIndex(ix);
    const F = new THREE.InstancedBufferGeometry(); F.index = quad.index; F.setAttribute('position', quad.attributes.position); F.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); F.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(S), 2)); F.instanceCount = P.length / 4;
    const mk = (geo, m, o) => { const q = new THREE.Mesh(geo, m.clone()); q.material.uniforms.uT = UT; q.material.userData.noTerrain = true; q.frustumCulled = false; q.userData.noTerrain = true; q.renderOrder = o; g.scene.add(q); return q; };
    return { x, z, angles, r0, r1, speed, life, t: 0, r: 0, on: 1, cd: 0, crack: mk(G, crackMat, 2), fire: mk(F, fireMat, 7) };
  }
  function drop(R) { for (const o of [R.crack, R.fire]) { o.parent?.remove(o); o.geometry.dispose(); o.material.dispose(); } }
  function tickRift(g, m, D, R, dt) {
    R.t += dt; R.cd -= dt; R.r = Math.min(R.r1 + 2.2, R.r + R.speed * dt); if (R.life && R.t > R.life) R.out = true; if (R.out) R.on = Math.max(0, R.on - dt * (R.fast ? 3.2 : 1.5));
    for (const o of [R.crack, R.fire]) { o.material.uniforms.uR.value = R.r; o.material.uniforms.uO.value = R.on; } if (R.out && R.on <= 0) R.dead = (R.dead || 0) + dt; if (R.dead > .5) return false;
    const p = g.player, dx = p.pos.x - R.x, dz = p.pos.z - R.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    if ((R.em = (R.em || 0) - dt) < 0 && R.on > .5) { R.em = .07; const b = R.angles[Math.random() * R.angles.length | 0], r = R.r0 + Math.random() * (Math.min(R.r, R.r1) - R.r0); if (r > R.r0) g.vfxSparks?.(_a.set(R.x + Math.sin(b) * r, gyOf(g, R.x + Math.sin(b) * r, R.z + Math.cos(b) * r) + .5, R.z + Math.cos(b) * r).clone(), 2, { cols: FIRE, speed: [1, 3], life: [.5, 1.3], grav: 3, width: .035 }); }
    if (R.on > .6 && !m.dead && !p.dead && d > R.r0 - .3 && d < Math.min(R.r, R.r1) && R.cd <= 0) for (const b of R.angles) {
      const w = wrap(a - b); if (Math.abs(w) > 1 || Math.abs(Math.sin(w)) * d > T.wall) continue;
      if (p.pos.y > T.wallTop) { if (!R.over) { R.over = 1; } continue; }
      R.cd = .8; const h = p.hp; g.bossHit(m, .55, 'Azure Fire'); if (p.hp < h) { stats.burns++; g.vfxSparks?.(V(p.pos.x, gyOf(g, p.pos.x, p.pos.z) + 1, p.pos.z), 14, { cols: FIRE, speed: [2, 6], life: [.3, .8], grav: 2, width: .04 }); sfx(g, 'fire_sizzle', p.pos, 1.1, .8); } break;
    }
    return true;
  }

  // ================================================================ the sword, in his fist or in the ground
  function split(m) {                                                     // one skin holds the body and the blade: which triangles are which
    if (m._sw && m._sw.node === m.glbNode) return m._sw; let sk = null; m.glbNode?.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; }); if (!sk) return null;
    const G0 = sk.geometry; if (G0.userData.sword) return (m._sw = Object.assign({ node: m.glbNode, sk }, G0.userData.sword));
    const A = G0.attributes, P = A.position, I = G0.index, n = P.count, up = new Int32Array(n), f = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), H = V(0,0,0);
    { const i = sk.skeleton.bones.findIndex((b) => b.name === 'hand_r'), M = new THREE.Matrix4().copy(sk.skeleton.boneInverses[i]).invert(); H.setFromMatrixPosition(M).applyMatrix4(new THREE.Matrix4().copy(sk.bindMatrix).invert()); }
    for (let i = 0; i < n; i++) { up[i] = i; const k = Math.round(P.getX(i) * 2e3) + ',' + Math.round(P.getY(i) * 2e3) + ',' + Math.round(P.getZ(i) * 2e3), q = seen.get(k); if (q === undefined) seen.set(k, i); else up[i] = f(q); }
    for (let i = 0; i < I.count; i += 3) { const a = f(I.getX(i)), b = f(I.getX(i + 1)), c = f(I.getX(i + 2)); up[b] = a; up[f(c)] = a; }
    const C = new Map(); for (let i = 0; i < n; i++) { const r = f(i); let c = C.get(r); if (!c) C.set(r, c = { n: 0, x: 0, y: 0, z: 0 }); c.n++; c.x += P.getX(i) - H.x; c.y += P.getY(i) - H.y; c.z = Math.max(c.z, Math.abs(P.getZ(i) - H.z)); }
    const own = (i) => { const c = C.get(f(i)); return c.z > .2 && Math.abs(c.x / c.n) < .17 && Math.abs(c.y / c.n) < .28; }, body = [], bl = [];
    for (let i = 0; i < I.count; i += 3) { const q = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; (own(q[0]) ? bl : body).push(...q); }
    const bare = new THREE.BufferGeometry(); for (const k in A) bare.setAttribute(k, A[k]); bare.setIndex(body); bare.boundingSphere = G0.boundingSphere; bare.boundingBox = G0.boundingBox;
    const map = new Map(), p = [], nn = [], u = [], ix = []; let len = 0;
    for (const i of bl) { let k = map.get(i); if (k === undefined) { map.set(i, k = p.length / 3); p.push(P.getX(i) - H.x, -(P.getZ(i) - H.z), P.getY(i) - H.y); len = Math.max(len, P.getZ(i) - H.z); nn.push(A.normal.getX(i), -A.normal.getZ(i), A.normal.getY(i)); u.push(A.uv ? A.uv.getX(i) : 0, A.uv ? A.uv.getY(i) : 0); } ix.push(k); }
    const O = new THREE.BufferGeometry(); O.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); O.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); O.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); O.setIndex(ix);
    const S = Array.isArray(sk.material) ? sk.material[0] : sk.material, mat = new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normalMap, roughness: S.roughness ?? .5, emissiveMap: S.emissiveMap, emissive: S.emissiveMap ? 0xffffff : 0, emissiveIntensity: .9 }); mat.userData.noTerrain = true;
    G0.userData.sword = { full: G0, bare, geo: O, mat, len, tris: bl.length / 3 }; return (m._sw = Object.assign({ node: m.glbNode, sk }, G0.userData.sword));
  }
  function plant(g, m, D) {
    const S = split(m); if (!S) return false; S.sk.geometry = S.bare; m._axeOut = true; const o = new THREE.Mesh(S.geo, S.mat), sc = m.glbNode.getWorldScale(_a).x; o.scale.setScalar(sc); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.userData.noTerrain = true;
    const x = m.pos.x + Math.sin(m.yaw) * 2.2, z = m.pos.z + Math.cos(m.yaw) * 2.2; o.position.set(x, gyOf(g, x, z) + S.len * sc * .74, z); o.rotation.set(.1, m.yaw + .5, .07); g.scene.add(o); D.sword = { o, x, z, hp: T.swordHp, y0: o.position.y, sh: 0, t: 0 }; return true;
  }
  function regain(g, m, D) { const s = D.sword; if (s) { s.o.parent?.remove(s.o); D.sword = null; } if (m._sw && m._axeOut) { m._sw.sk.geometry = m._sw.full; } m._axeOut = false; if (m._dr) m._dr.trail.length = 0; }
  function strikeSword(g, m, D, n) {
    const s = D.sword; if (!s || s.broke || m.dead) return; stats.swordHits++; s.hp -= n; s.sh = 1; const q = V(s.x, gyOf(g, s.x, s.z) + 1.5, s.z);
    g.vfxSparks?.(q, 20, { cols: FIRE.concat(0xffe6b0), speed: [3, 11], life: [.2, .6], grav: -9, width: .045 }); g.triggerImpact?.(.5, .05); g.cameraKick?.(q, .8); sfx(g, 'fs_impact_mid', q, 1.35, 1); if (s.hp > 0) return;
    s.broke = true; stats.broken++; if (D.rift) { D.rift.out = true; D.rift.fast = true; } g.impactGround?.(V(s.x, 0, s.z), 4, BLUE, 1, 3); g.vfxSparks?.(q, 60, { cols: FIRE, speed: [4, 16], life: [.4, 1.2], grav: -5, width: .055 }); shake(g, .7);
    if (g.audio?.buffers?.p6_azure_break) sfx(g, 'p6_azure_break', q, 1, .78);
    else { sfx(g, 'ice_freeze', q, .6, 1); sfx(g, 'sfx_impact', q, .8, 1); }
    if (!m._open) smack(g, m, D); D.y = Math.min(D.y, 6);
  }
  function tickAll(g, m, D, dt) {
    UT.value += dt; if (m.glbNode && m._tiSkin !== m.glbNode) window.CR_TITAN?.lib.finish(m, { deep: 0x575c68, rim: 0xa8d4ff, scale: 4, bump: .22, contrast: .95, rough: 0, mix: .3, rimK: .06, sat: .62 }); const S = split(m), R = m._dr; if (R && !R.az && S) { R.az = true; R.len = S.len * m.glbNode.getWorldScale(_a).x / R.k; }
    if (D.rift && !tickRift(g, m, D, D.rift, dt)) { drop(D.rift); D.rift = null; }
    for (let i = (D.scars || []).length - 1; i >= 0; i--) if (!tickRift(g, m, D, D.scars[i], dt)) { drop(D.scars[i]); D.scars.splice(i, 1); }
    const s = D.sword; if (!s) return; s.t += dt; s.sh = Math.max(0, s.sh - dt * 4); s.o.position.x = s.x + Math.sin(s.t * 80) * .07 * s.sh; s.o.position.z = s.z + Math.cos(s.t * 71) * .07 * s.sh; s.o.material.emissiveIntensity = .9 + .5 * Math.sin(s.t * 5) ** 2 + 2 * s.sh;
    if ((s.em = (s.em || 0) - dt) < 0 && !s.broke) { s.em = .12; g.vfxSparks?.(V(s.x + (Math.random() - .5) * .8, gyOf(g, s.x, s.z) + .4 + Math.random() * 2, s.z + (Math.random() - .5) * .8), 2, { cols: FIRE, speed: [.5, 2], life: [.5, 1.1], grav: 3, width: .035 }); }
    if (m.dead) { if (D.rift) D.rift.out = true; return; }
    if (D.mv?.id !== 'rift') { if (D.rift) D.rift.out = true; if (!m._open) { sfx(g, 'summon', m.pos, .8, .6); g.vfxSparks?.(m.pos.clone().setY(gyOf(g, m.pos.x, m.pos.z) + 2.5), 20, { cols: FIRE, speed: [2, 6], life: [.3, .8], width: .045 }); regain(g, m, D); } }
  }

  // ================================================================ attacks
  const DU = window.CR_DUEL.DUELS || {}, SK = DU['qm/tm_warchief']?.moves || {}, GR = DU['monster_puglin_chieftain']?.moves || {}, OVER = { hat: 2.35, hatR: 0, tg: 1 };
  const arcs = (d, r) => Object.assign({}, d, { hits: d.hits.map((h) => h.shape === 'arc' ? Object.assign({}, h, { r }) : Object.assign({}, h, { at: 4, r: 3.1 })) });
  const put = (P, o) => { for (const k in P) if (typeof P[k] === 'number') P[k] = o[k] || 0; for (const h of ['hl','hr']) { const q = o[h]; if (q) { P[h][0] = q[0]; P[h][1] = q[1]; P[h][2] = q[2]; P[h][3] = 1; } else P[h][3] = 0; } };
  const HOVER = (s) => ({ bend: .12 + .05 * Math.sin(s * 5), nod: .35, sq: -.1, lean: .05 * Math.sin(s * 3), hl: [2.1, 3.7 + .25 * Math.sin(s * 6), .5], hr: [-2.1, 3.7 + .25 * Math.sin(s * 6 + .6), .5] });
  const DIVE = { bend: .95, nod: -.4, sq: -.1, hl: [.8, 1.2, 2.4], hr: [-.8, 1.2, 2.4] }, CLAW = { bend: 1.12, sq: .54, nod: -.3, hl: [1.0, .3, 1.9], hr: [-1.0, .3, 1.9] };
  const MOVES = {
    combo: arcs(SK.combo, 6.7), spin: arcs(GR.spin, 5.6),
    // the blade comes down and the ground burns ahead of it
    cleave: {
      range: [0, 11], w: 2.5, lock: 1.0, dur: 3.4, stuck: [1.32, 2.85], mark: { at: 3.8, r: 3, t: 1.24 }, lunge: [[1.0, 1.2, 1.4]],
      keys: [[0, {}], [.5, { bend: -.3, sq: .1, hr: [-.4, 4.7, .3], ...OVER }], [1.04, { bend: -.55, sq: -.12, nod: -.35, hr: [-.35, 5.3, -.4], hat: 2.9, tg: 1 }], [1.22, { bend: 1.05, sq: .46, hr: [-.1, 1.1, 2.0], hat: -.42, tg: 1 }, 'hit'], [1.6, { bend: 1.0, sq: .44, hr: [-.1, 1.05, 1.95], hat: -.42, tg: 1 }],
        [1.95, { bend: .6, sq: .24, lean: .16, hr: [-.1, 1.4, 1.7], hat: -.36, tg: 1 }], [2.2, { bend: .95, sq: .42, hr: [-.1, 1.05, 1.95], hat: -.42, tg: 1 }], [2.5, { bend: .5, sq: .2, lean: -.18, nod: -.25, hr: [-.1, 1.45, 1.65], hat: -.34, tg: 1 }], [2.8, { bend: .9, sq: .4, hr: [-.1, 1.05, 1.9], hat: -.42, tg: 1 }], [3.0, { bend: -.35, hr: [-.6, 3.3, .8], hat: 1.0, tg: .7 }, 'out'], [3.4, {}]],
      hits: [{ t: 1.21, shape: 'circle', at: 3.8, r: 2.9, mult: 1.35, top: 1.4, quake: 1 }],
      tick(g, m, D, mv, dt, t0) { if (t0 < .72 && D.t >= .72) g.spawnBossTelegraph?.('line', { x: m.pos.x + Math.sin(m.yaw) * 3, z: m.pos.z + Math.cos(m.yaw) * 3, yaw: m.yaw, width: 1.6, length: 13 }, .52, 0xff4a3c, null); },
      onHit(g, m, D) { stats.scars++; const n = D.phase > 1 ? [-.62, 0, .62] : [0]; (D.scars = D.scars || []).push(rift(g, m.pos.x + Math.sin(m.yaw) * 1.4, m.pos.z + Math.cos(m.yaw) * 1.4, n.map((a) => m.yaw + a), 2, 15, 34, 2.6));
        if (g.audio?.buffers?.p6_azure_scar) sfx(g, 'p6_azure_scar', m.pos, 1, .61);
        else sfx(g, 'fire_whoosh', m.pos, .8, 1);
      }
    },
    // straight through the hero
    thrust: {
      range: [3, 11], w: 2.4, lock: .56, dur: 2.0, stuck: [.95, 1.7], lunge: [[.6, .8, 5.2]],
      keys: [[0, {}], [.42, { turn: -1.1, bend: .22, sq: .32, lean: .08, hr: [-1.5, 2.6, -1.2], hl: [.8, 2.9, 1.5], hat: .02, hatR: .35 }], [.6, { turn: -1.25, bend: .2, sq: .38, lean: .1, hr: [-1.5, 2.7, -1.5], hl: [.8, 3.0, 1.6], hat: .02, hatR: .4 }], [.76, { turn: .95, bend: .55, sq: .34, hr: [-.1, 2.5, 2.7], hl: [1.7, 2.3, -.9], hat: -.05, hatR: 0 }, 'hit'], [1.15, { turn: .95, bend: .58, sq: .36, hr: [-.1, 2.4, 2.65], hl: [1.7, 2.2, -.9], hat: -.07, hatR: 0 }], [1.45, { turn: .4, bend: .35, sq: .22, hr: [-.8, 2.0, 1.4], hl: [1.4, 1.9, .2], hat: -.5 }], [2.0, {}]],
      hits: [{ t: .74, shape: 'arc', r: 7.2, arc: .62, mult: 1.1, parry: true, top: 2.8 }]
    },
    // wings folded, sword trailing, and the cut comes up out of the run
    rush: Object.assign({}, GR.rush, { w: 2.3, tick: rushTick(.64, 1.58, 17, 0x5a3a2c), hits: [{ t: 99, shape: 'circle', at: 1, r: 3, mult: 1.1, parry: true, top: 2.6, glint: true }] }),
    pounce: { range: [6, 40], w: 2, leap: [{ from: .5, to: 1.3, high: 6, hero: true }], dur: 2.35, land: { r: 3.7, mult: 1.3, wave: 11.5 } },
    rift: {
      range: [0, 40], w: 0, lock: 0, dur: 99, stuck: [99, 99], keys: [[0, {}], [99, {}]], hits: [], can: (g, m, D) => !D.sword && !!split(m),
      begin(g, m, D, mv) { mv.st = 'up'; mv.c = 0; mv.n = 0; const d = dist(m.pos, D.c), k = d > 3 ? 3 / d : 1; mv.x0 = m.pos.x; mv.z0 = m.pos.z; mv.x1 = D.c.x + (m.pos.x - D.c.x) * k; mv.z1 = D.c.z + (m.pos.z - D.c.z) * k; if (!g._swordTold) { g._swordTold = true; g.showLootToast?.('His sword feeds the fire. Strike it down'); } },
      tick(g, m, D, mv, dt, t0, P) {
        const p = g.player, was = mv.c, c = mv.c += dt, to = (st) => { mv.st = st; mv.c = 0; }, look = (x, z, k) => { m.yaw += clamp(wrap(Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw), -k * dt, k * dt); m.targetYaw = m.yaw; };
        if (mv.st === 'up') {                                              // up, and down again on the point of the sword
          if (c < .34) { put(P, { sq: .42, bend: .4, hr: [-1.0, 2.6, .4], hat: .9, tg: .6 }); look(p.pos.x, p.pos.z, 3); return; }
          const u = clamp((c - .34) / .92, 0, 1); if (was < .34) { sfx(g, 'fs_dragon_wings', m.pos, .9, .9); g.spawnDustBillow?.(m.pos.x, m.pos.z, 4, 1.8); g.spawnBossTelegraph?.('circle', { x: mv.x1, z: mv.z1, radius: 4.2 }, .92, 0xff4a3c, null); }
          const e = sm(Math.min(1, u * 1.35)); m.pos.x = mv.x0 + (mv.x1 - mv.x0) * e; m.pos.z = mv.z0 + (mv.z1 - mv.z0) * e; D.y = u < .72 ? 7.5 * Math.sin(u / .72 * 1.5708) : 7.5 * (1 - ((u - .72) / .28) ** 1.6); put(P, u < .72 ? { bend: -.3, nod: .2, hr: [-.35, 4.9, .3], hat: -1.45, tg: 1 } : { bend: .35, sq: .1, hr: [-.3, 3.9, 1.2], hat: -1.5, tg: 1 });
          if (u < .72) look(p.pos.x, p.pos.z, 3); if (u < 1) return;
          D.y = 0; to('stand'); stats.rifts++; const s0 = plant(g, m, D), S = D.sword || { x: m.pos.x, z: m.pos.z }; if (!s0) { endMove(g, m, .4); return; }
          const n = T.rays[D.phase], a0 = Math.atan2(p.pos.x - S.x, p.pos.z - S.z) + Math.PI / n; if (D.rift) drop(D.rift); D.rift = rift(g, S.x, S.z, Array.from({ length: n }, (_, i) => a0 + i / n * 6.28318), 1.5, T.reach, 17, 0);
          if (!p.dead && dist(p.pos, m.pos) < 4.2 && p.pos.y < 1.6) g.bossHit(m, 1.2, 'Crush'); wave(g, m, D, _b.set(S.x, 0, S.z), 11); g.impactGround?.(V(S.x, 0, S.z), 4, BLUE, 1, 3); shake(g, .75); g.cameraKick?.(m.pos, 2); sfx(g, 'fs_impact_low', m.pos, .6, 1); sfx(g, 'fire_whoosh', m.pos, .6, 1); rubble(g, S.x, S.z, 16, 6, ASH, .5); { const q = dist(p.pos, S) || 1; if (q < 7) D.push = { x: (p.pos.x - S.x) / q, z: (p.pos.z - S.z) / q, v: 19 }; } return;
        }
        const s = D.sword; if (!s) { endMove(g, m, .4); return; }
        if (mv.st === 'stand') { put(P, c < .45 ? { bend: 1.0, sq: .44, hr: [-.35, 2.6, 2.1], hl: [.35, 2.7, 2.1] } : { bend: -.35, nod: -.45, sq: .3 * sm((c - .8) * 4), hl: [2.1, 3.6, .3], hr: [-2.1, 3.6, .3] }); if (c > 1.15) to('fly'); return; }
        if (mv.st === 'fly') {                                             // he climbs, finds the hero, and hangs there a moment
          const last = mv.n >= T.dives[D.phase], tx = last ? s.x - Math.sin(m.yaw) * 2.2 : p.pos.x, tz = last ? s.z - Math.cos(m.yaw) * 2.2 : p.pos.z; if (was === 0 || !mv.fl) { mv.fl = true; mv.tg = false; sfx(g, 'fs_dragon_wings', m.pos, 1, .9); g.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.6); }
          const up = 1 - Math.exp(-dt * 5.5); D.y += (5.6 - D.y) * up; put(P, HOVER(D.t)); if (!last) look(p.pos.x, p.pos.z, 6);
          if (!mv.tg) { const d = Math.hypot(tx - m.pos.x, tz - m.pos.z) || 1, v = Math.min(d, 13 * dt); if (d > .3) { m.pos.x += (tx - m.pos.x) / d * v; m.pos.z += (tz - m.pos.z) / d * v; } if (c > .55 && (d < 4.5 || c > 1.3)) { mv.tg = true; mv.tc = c; const r = Math.min(1, 14 / Math.max(.1, dist({ x: tx, z: tz }, D.c))); mv.x1 = last ? tx : D.c.x + (tx - D.c.x) * r; mv.z1 = last ? tz : D.c.z + (tz - D.c.z) * r; if (!last) { g.spawnBossTelegraph?.('circle', { x: mv.x1, z: mv.z1, radius: T.diveR }, .8 - .08 * D.phase, 0xff4a3c, null); g.glintAt?.(m, .8, 0x9fd8ff, 1); } } return; }
          if (c - mv.tc > .5 - .08 * D.phase) { mv.x0 = m.pos.x; mv.z0 = m.pos.z; mv.y0 = D.y; mv.last = last; to('dive'); sfx(g, 'fs_swing_heavy', m.pos, .6, 1); } return;
        }
        if (mv.st === 'dive') {
          const u = Math.min(1, c / .3), e = u * u; m.pos.x = mv.x0 + (mv.x1 - mv.x0) * u; m.pos.z = mv.z0 + (mv.z1 - mv.z0) * u; D.y = mv.y0 * (1 - e); put(P, mv.last ? HOVER(D.t) : DIVE); if (u < 1) return;
          D.y = 0; mv.fl = false; if (mv.last) { to('take'); return; } mv.n++; stats.dives++; to('claw'); const q = V(m.pos.x, 0, m.pos.z); g.impactGround?.(q, T.diveR, BLUE, 1, 2.6); g.spawnDustBillow?.(q.x, q.z, 4, 1.8); shake(g, .5); g.cameraKick?.(q, 1.4); sfx(g, 'fs_impact_low', q, .75, .9); rubble(g, q.x, q.z, 9, 4, ASH);
          if (!p.dead && dist(p.pos, q) < T.diveR && p.pos.y < 1.7) g.bossHit(m, 1.15, 'Crush'); else if (dist(p.pos, q) < T.diveR + 2) g.onPerfectDodge?.(m); return;
        }
        if (mv.st === 'claw') { put(P, c < .8 ? CLAW : { bend: .4, sq: .4, hl: [1.4, 1.6, .5], hr: [-1.4, 1.6, .5] }); if (c > 1.0) to('fly'); return; }
        if (mv.st === 'take') { look(s.x, s.z, 8); put(P, c < .5 ? { bend: .5, sq: .2, hr: [-.3, 3.4, 2.1], hl: [.3, 3.2, 2.1] } : { bend: -.3, nod: -.2, hr: [-.8, 4.4, .6], hat: 1.2 }); if (c > .5 && !mv.got) { mv.got = true; if (D.rift) D.rift.out = true; regain(g, m, D); sfx(g, 'fs_swing_heavy', m.pos, .7, 1); shake(g, .3); } if (mv.got && !D.sword && c > 1.1) endMove(g, m, .5); }
      }
    }
  };
  // `take` hands the sword back before the move ends: the guard at the top of the tick must not end it early
  { const t = MOVES.rift.tick; MOVES.rift.tick = function (g, m, D, mv, dt, t0, P) { if (mv.got) { mv.c += dt; put(P, { bend: -.3, nod: -.2, hr: [-.8, 4.4, .6], hat: 1.2 }); if (mv.c > 1.1) endMove(g, m, .5); return; } t(g, m, D, mv, dt, t0, P); }; }
  const LEAP = { crouch: { sq: .44, bend: .5, hr: [-1.4, 1.7, -.4], hl: [1.3, 1.6, .3], hat: -.1, hatR: -2.6 }, rise: { sq: -.08, bend: -.25, hr: [-.4, 4.9, .2], hat: 2.2, tg: 1 }, fall: { sq: .1, bend: .2, hr: [-.35, 5.0, -.1], hat: 2.7, tg: 1 }, land: { sq: .5, bend: 1.0, hr: [-.1, 1.1, 1.9], hat: -.45, tg: 1 } };
  const PO = Object.assign(Object.create(POSES), { plunge: { bend: 1.0, sq: .46, hr: [-.1, 1.1, 1.9], hat: -.45, tg: 1 } });
  let linked = false;
  function warm(g) {
    if (linked || !g.renderer) return; linked = true;
    try { mats(); const m = g._duelNow && g._duelNow.m, S = m && m.glbNode && split(m), L = [trailMesh()], R = rift(g, 0, 0, [0], 1, 3, 1, 1); R.crack.parent?.remove(R.crack); R.fire.parent?.remove(R.fire); L.push(R.crack, R.fire); if (S) { const o = new THREE.Mesh(S.geo, S.mat); o.castShadow = o.receiveShadow = true; L.push(o); } g.renderer.prelink?.(g.scene, g.camera, L, new Map()); } catch (e) { /* compiled on first sight instead */ }
  }
  window.CR_DUEL.add(KEY, { order: ['combo','cleave','thrust','spin','rush','pounce'], moves: MOVES, leap: LEAP, poses: PO, special: 'rift', drop: .8, bodyR: .42, lair: true, arena: 15, tint: BLUE, dirt: 0x5a3a2c, pose, air, reel, grow() {}, warm, tick: tickAll,
    clear(g, D) { regain(g, D.m, D); if (D.rift) { drop(D.rift); D.rift = null; } for (const R of D.scars || []) drop(R); D.scars = []; hideTrail(); } });

  const useSkill = GP.useSkill;
  GP.useSkill = function (slot, ai, actor) {
    const p = this.player, c0 = p?.cooldowns?.[slot] || 0, r = useSkill.apply(this, arguments);
    if (ai || (actor && actor !== p) || !p || !((p.cooldowns?.[slot] || 0) > c0 + .01)) return r;
    for (const m of this.monsters) { const D = active(m), s = D && D.sword; if (!s || s.broke || dist(p.pos, s) > (/ranger|arcanist/.test(p.classId) ? 11 : 3.9)) continue; setTimeout(() => strikeSword(this, m, D, slot === 1 ? 1 : 2), 150); }
    return r;
  };
})();
