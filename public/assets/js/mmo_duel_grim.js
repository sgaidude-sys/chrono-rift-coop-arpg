/* =============================================================================
 * CHRONO-RIFT  -  DUEL: GRIMTOOTH, THE MONKROOSE KING  (engine: mmo_duel.js)
 *
 * A brawler. Three-hit fist combos and a galloping rush (golden glint: parry), a pounce and a two-fisted
 * pound that sinks into the soil and holds him there (red ground: get out).
 * SIGNATURE: broken tree trunks spear down out of the canopy. He tears one out, swings it twice and hurls it.
 * Strike or parry the flying trunk and it goes back into his face: guard gone.
 *  Tuning: window.CR_GRIM.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_DUEL || !window.CR_DUEL.add) return;
  const { V, clamp, sm, dist, sfx, clearAt, twist, turnTo, at, active } = window.CR_DUEL.lib, GP = ChronoRiftCoOpGame.prototype;
  const T = { logs: 6, logAt: 9.6, len: 4.6, fly: 17, back: 34, swat: 5.6, swatFar: 11, regrow: 16, dash: 9.5 };
  const stats = { returned: 0, thrown: 0, bonks: 0 };
  window.CR_GRIM = { T, stats, kit: () => logKit() };

  // ================================================================ a broken trunk
  let kit = null;
  function logKit() {
    if (kit) return kit;
    let s = 77; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#6a5642'; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 230; i++) {                                     // plates of bark between dark, wandering cracks
      let px = r() * 512, py = r() * 1024; const n = 5 + r() * 10, dark = r() > .4;
      x.strokeStyle = dark ? `rgba(28,20,14,${.35 + r() * .45})` : `rgba(160,136,106,${.12 + r() * .2})`; x.lineWidth = dark ? 2 + r() * 5 : 3 + r() * 7;
      for (const o of [-512, 0, 512]) { let q = px, w = py; const k = s; x.beginPath(); x.moveTo(q + o, w); for (let j = 0; j < n; j++) { q += (r() - .5) * 16; w += 14 + r() * 22; x.lineTo(q + o, w); } x.stroke(); if (o < 512) s = k; }
    }
    for (let i = 0; i < 5000; i++) { x.fillStyle = r() > .5 ? 'rgba(20,14,8,.13)' : 'rgba(190,170,130,.08)'; x.fillRect(r() * 512, r() * 1024, 1 + r() * 2, 3 + r() * 12); }
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.encoding = THREE.sRGBEncoding; map.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .05, roughness: .95, vertexColors: true });
    const geo = [1, 2, 3].map((n) => {
      s = n * 991; const seg = 40, rows = 16, pos = [], uv = [], col = [], idx = [], ph = [r() * 6, r() * 6, r() * 6, r() * 6], jag = Array.from({ length: seg }, () => r());
      const add = (a, y, R, v, C) => { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); uv.push(a / 6.2832 * 2, v); col.push(...C); };
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
        const u = i / rows, a = j / seg * 6.2832, foot = Math.max(0, 1 - u * 5), R = (.46 - .1 * u) * (1 + .07 * Math.sin(a * 3 + ph[0] + u * 2) + .05 * Math.sin(a * 7 + ph[1]) + .03 * Math.sin(a * 13 + u * 9)) + foot * foot * .32 * (.55 + .45 * Math.sin(a * 5 + ph[2]));
        const y = u * T.len - .7 * (1 - u) + (i === rows ? -.15 + jag[j % seg] * .75 : i === rows - 1 ? jag[j % seg] * .2 : 0);
        const moss = clamp(Math.sin(a + ph[3]) * .9 + .3 * Math.sin(u * 14 + a * 4) - .15, 0, 1) * .75, low = .62 + .38 * Math.min(1, u * 4);
        add(a, y, R, u * 1.4, [low * (1 - .42 * moss), low * (1 + .06 * moss), low * (1 - .55 * moss)]);
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      // the break: pale splintered heartwood, sunk inside the bark
      const b0 = pos.length / 3; for (let j = 0; j <= seg; j++) add(j / seg * 6.2832, T.len - .1 + jag[j % seg] * .7, .345, .1, [1.75, 1.5, 1.12]);
      const c0 = pos.length / 3; for (let j = 0; j <= seg; j++) add(j / seg * 6.2832, T.len - .35 + jag[(j * 7) % seg] * .9, .17, .3, [1.95, 1.66, 1.2]);
      const e0 = pos.length / 3; add(0, T.len - .1, 0, .4, [1.8, 1.5, 1.1]);
      for (let j = 0; j < seg; j++) { idx.push(b0 + j, c0 + j, b0 + j + 1, b0 + j + 1, c0 + j, c0 + j + 1, c0 + j, e0, c0 + j + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setIndex(idx); G.computeVertexNormals();
      return G;
    });
    return (kit = { mat, geo });
  }
  let warmed = false;
  function warm(g) {
    if (warmed || !g.renderer) return; warmed = true;
    try { const K = logKit(), o = new THREE.Mesh(K.geo[0], K.mat); o.castShadow = o.receiveShadow = true; g.renderer.initTexture?.(K.mat.map); g.renderer.prelink?.(g.scene, g.camera, [o], new Map()); } catch (e) { /* compiled on first sight instead */ }
  }
  const gyOf = (g, x, z) => g.terrainVisualHeight?.(x, z) || 0;
  const chips = (g, p, n, sp) => { g.spawnDebrisBurst?.(p.x, p.z, n, sp, 0x5a4632, { rim: .5, spread: .6, startY: Math.max(.2, p.y || .6), spreadY: .8, up: 5, scale: .7, life: 1.4 }); g.vfxSparks?.(V(p.x, gyOf(g, p.x, p.z) + (p.y || 1), p.z), 12, { cols: [0xd9b98a, 0x9c7a50], speed: [2, 7], life: [.3, .9], grav: -9, width: .06, jitter: .6 }); };

  // states: fall -> stand -> held -> fly -> gone (-> fall again later)
  function plant(g, D, L, delay) {
    L.st = 'fall'; L.t = -delay; L.y = 24; L.mesh.visible = false; L.tilt = V(Math.sin(L.a * 3) * .16, 0, Math.cos(L.a * 5) * .16); L.warned = false;
  }
  function grow(g, m, D) {
    const K = logKit(); D.logs = [];
    for (let i = 0; i < T.logs; i++) {
      for (let k = 0; k < 7; k++) {
        const a = .5 + i / T.logs * 6.2832 + (k % 2 ? 1 : -1) * k * .09, R = T.logAt - (k % 3) * .7, x = D.c.x + Math.cos(a) * R, z = D.c.z + Math.sin(a) * R; if (!clearAt(g, x, z, 1)) continue;
        const mesh = new THREE.Mesh(K.geo[i % 3], K.mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noTerrain = true; g.scene.add(mesh);
        const ob = { x: 1e6, z, r: .5, _duelLog: true }; (g.worldObstacles || (g.worldObstacles = [])).push(ob); g.obstacleGridDirty = true;
        const L = { mesh, ob, x, z, a, sh: 0 }; plant(g, D, L, .15 + i * .14); D.logs.push(L); break;
      }
    }
    sfx(g, 'rock_crumble', m.pos, .6, .6); g.screenShake = Math.max(g.screenShake || 0, .4);
  }
  function gone(g, D, L, hard) {
    const p = L.mesh.position; chips(g, { x: p.x, y: Math.max(.5, p.y - gyOf(g, p.x, p.z)), z: p.z }, hard ? 16 : 10, hard ? 5 : 3); g.spawnDustBillow?.(p.x, p.z, 3, 1.4);
    sfx(g, 'rock_crumble', p, 1.25, .7); L.st = 'gone'; L.t = 0; L.mesh.visible = false; L.ob.x = 1e6; g.obstacleGridDirty = true; if (D.held === L) D.held = null; if (D.fly === L) D.fly = null;
  }
  const _u = V(0,0,0), _v = V(0,0,0), UP = V(0,1,0), _q = new THREE.Quaternion();
  function tickLogs(g, m, D, dt) {
    const p = g.player;
    for (const L of D.logs || []) {
      L.t += dt; const M = L.mesh;
      if (L.st === 'fall') {
        if (L.t < 0) continue;
        if (!L.warned) { L.warned = true; g.spawnBossTelegraph?.('circle', { x: L.x, z: L.z, radius: 1.5 }, .75, 0xff4a3c, null); }
        const u = L.t / .75; if (u < .45) continue;
        const k = clamp((u - .45) / .55, 0, 1); M.visible = true; L.y = 26 * (1 - k); M.position.set(L.x, gyOf(g, L.x, L.z) + L.y, L.z); M.rotation.set(L.tilt.x, L.a * 2, L.tilt.z);
        if (k >= 1) {
          L.st = 'stand'; L.t = 0; L.sh = .5; L.ob.x = L.x; g.obstacleGridDirty = true;
          g.spawnDustBillow?.(L.x, L.z, 4, 1.6); chips(g, { x: L.x, y: .3, z: L.z }, 8, 3); sfx(g, 'fs_impact_low', L.mesh.position, .8 + Math.random() * .2, .6); g.screenShake = Math.max(g.screenShake || 0, .25);
          if (!m.dead && dist(p.pos, L) < 1.6 && p.pos.y < 3) g.bossHit(m, .6, 'Falling Timber');
        }
      } else if (L.st === 'stand') {
        L.sh = Math.max(0, L.sh - dt * .9); const w = L.sh * L.sh * .22; M.rotation.set(L.tilt.x + Math.sin(L.t * 34) * w, L.a * 2, L.tilt.z + Math.cos(L.t * 29) * w);
        // one that stands between the camera and the hero sinks out of the picture
        const c = g.camera.position, vx = p.pos.x - c.x, vz = p.pos.z - c.z, vl = Math.hypot(vx, vz) || 1, rx = L.x - c.x, rz = L.z - c.z, al = (rx * vx + rz * vz) / vl, hide = al > -2 && al < vl - .9 && Math.abs(rx * vz - rz * vx) / vl < 1.3;
        L.fold = clamp((L.fold || 0) + (hide ? 6 : -1.8) * dt, 0, 1); M.position.y = gyOf(g, L.x, L.z) - (T.len + .4) * sm(L.fold);
      } else if (L.st === 'fly') {
        M.position.addScaledVector(L.v, dt); L.spin += dt * (L.back ? 17 : 9.5); M.quaternion.copy(L.q0).premultiply(_q.setFromAxisAngle(L.axis, L.spin));
        // the mesh turns about its middle
        _u.set(0, T.len * .5, 0).applyQuaternion(M.quaternion); L.mid.addScaledVector(L.v, dt); M.position.copy(L.mid).sub(_u);
        const gy = gyOf(g, L.mid.x, L.mid.z);
        if (L.back) { if (dist(L.mid, m.pos) < 1.9 || L.t > 1.4) { const ok = L.t <= 1.4; gone(g, D, L, true); if (ok) smack(g, m, D); } continue; }
        if (g._blocking && dist(L.mid, p.pos) < 2.6 || !L.hit && dist(L.mid, p.pos) < 1.7) {
          if (!L.hit && p.pos.y < 2.6) {
            L.hit = true; const was = D.parried || 0; (m._meleeLabels = m._meleeLabels || new Set()).add('Lash');
            const evading = p.dodgeTimer > 0; g.bossHit(m, 1.25, 'Lash');
            if ((D.parried || 0) !== was) { sendBack(g, m, D, L); continue; }
            if (!evading) { g.cameraKick?.(m.pos, 1.4); gone(g, D, L, true); continue; }
          }
        }
        L.mid.y = gy + 1.35; if (L.t > 1.5 || dist(L.mid, D.c) > 19) gone(g, D, L, true);
      } else if (L.st === 'gone' && L.t > T.regrow && !D.over) plant(g, D, L, 0);
    }
    if (D.held && !(D.mv && D.mv.id === 'club')) gone(g, D, D.held, true);          // interrupted: it breaks in his hands
  }
  function throwLog(g, m, D) {
    const L = D.held; if (!L) return; D.held = null; D.fly = L; stats.thrown++;
    const p = g.player, d = dist(p.pos, m.pos) || 1; L.st = 'fly'; L.t = 0; L.hit = false; L.back = false; L.spin = 0;
    L.mid = V(0, T.len * .5, 0).applyQuaternion(L.mesh.quaternion).add(L.mesh.position); L.mid.y = gyOf(g, m.pos.x, m.pos.z) + 1.6;
    const f = _v.set(p.pos.x - m.pos.x, 0, p.pos.z - m.pos.z).divideScalar(d); L.v = f.clone().multiplyScalar(T.fly); L.axis = V(f.z, 0, -f.x); L.q0 = L.mesh.quaternion.clone();
    g.glintFlash?.(m); sfx(g, 'fs_swing_heavy', m.pos, .55, 1);
    if (!g._logTold) { g._logTold = true; g.showLootToast?.('Strike or parry the flying trunk to send it back'); }
  }
  function sendBack(g, m, D, L) {
    if (L.st !== 'fly' || L.back) return; L.back = true; L.t = 0; stats.returned++;
    _v.set(m.pos.x - L.mid.x, 0, m.pos.z - L.mid.z).normalize(); L.v.copy(_v).multiplyScalar(T.back); L.axis.set(_v.z, 0, -_v.x); L.q0.copy(L.mesh.quaternion); L.spin = 0;
    g.impactGround?.(L.mid, 1.6, 0xffe2a8, 1, 1.6); chips(g, { x: L.mid.x, y: 1.4, z: L.mid.z }, 6, 4); g.cameraKick?.(L.mid, 1.8); g.triggerImpact?.(.7, .07); g.screenShake = Math.max(g.screenShake || 0, .35); sfx(g, 'fs_impact_mid', L.mid, 1.15, 1);
  }
  function smack(g, m, D) {
    if (m.dead) return; D.mv = null; D.st = 'stalk'; g.impactGround?.(m.pos, 3, 0xffdca0, 1, 2.4); g.screenShake = Math.max(g.screenShake || 0, .6); g.triggerImpact?.(.9, .09); sfx(g, 'fs_impact_low', m.pos, .7, 1);
    m.posture = m._guard; g.staggerMob(m, 4.4, true); g.player.synergy = Math.min(100, (g.player.synergy || 0) + 10);
  }

  // ================================================================ skeleton (mixamo rig)
  const N = (n) => 'mixamorig' + n;
  function rigOf(m) {
    if (m._dr && m._dr.node === m.glbNode) return m._dr;
    const node = m.glbNode; if (!node) return null; const get = (n) => node.getObjectByName(N(n));
    const R = { node, hips: get('Hips'), sp: ['Spine','Spine1','Spine2'].map(get), neck: get('Neck'), head: get('Head'), sh: ['LeftShoulder','RightShoulder'].map(get), up: ['LeftArm','RightArm'].map(get), lo: ['LeftForeArm','RightForeArm'].map(get), hand: ['LeftHand','RightHand'].map(get),
      th: ['LeftUpLeg','RightUpLeg'].map(get), kn: ['LeftLeg','RightLeg'].map(get), ft: ['LeftFoot','RightFoot'].map(get) };
    R.touched = Object.values(R).filter((v) => v !== node).flat(); if (R.touched.some((b) => !b)) return null;
    R.q = R.touched.map((b) => b.quaternion.clone()); R.p = R.touched.map((b) => b.position.clone()); R.s = R.touched.map((b) => b.scale.clone()); R.saved = false; R.tip = V(0,0,0);
    return (m._dr = R);
  }
  const _a = V(0,0,0), _b = V(0,0,0), _c = V(0,0,0), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = V(0,0,0), _p = V(0,0,0);
  // two bones to a point; the middle joint keeps the side it is on
  function limb(A, F, end, goal, reach) {
    at(A, _b); const d = goal.distanceTo(_b); if (d > reach) goal.sub(_b).multiplyScalar(reach / d).add(_b);
    for (let k = 0; k < 4; k++) for (const j of [F, A]) {
      at(j, _b); at(end, _a).sub(_b).normalize(); _c.copy(goal).sub(_b).normalize(); if (_a.dot(_c) > .99999) continue;
      turnTo(j, _a.clone(), _c.clone()); j.updateMatrixWorld(true);
    }
  }
  function pose(g, m, P, dt) {
    const R = rigOf(m); if (!R) return; window.CR_DUEL.lib.unpose(m);
    for (let i = 0; i < R.touched.length; i++) { const b = R.touched[i]; R.q[i].copy(b.quaternion); R.p[i].copy(b.position); R.s[i].copy(b.scale); }
    R.saved = true;
    const root = m.meshRoot, k = m.desiredHeight / 5; root.updateMatrixWorld(true); root.matrixWorld.decompose(_p, _q1, _s);
    const q0 = _q1.clone(), x = V(1,0,0).applyQuaternion(q0), y = V(0,1,0).applyQuaternion(q0), z = V(0,0,1).applyQuaternion(q0), org = _p.clone();
    const D = m._duel, air = (D && D.y > .3) || (m.cc && m.cc.st), feet = R.ft.map((f) => at(f, V(0,0,0)));
    // hips drop and lean, the feet stay where the clip put them
    const drop = clamp(P.sq, -.25, .6) * 1.7 * k; at(R.hips, _a).addScaledVector(y, -drop).addScaledVector(z, -P.bend * .38 * k); window.CR_DUEL.lib.setWorld(R.hips, _a); R.hips.updateMatrixWorld(true);
    twist(R.hips, x, P.bend * .3); R.hips.updateMatrixWorld(true); twist(R.hips, y, P.turn * .3); R.hips.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) { const b = R.sp[i]; twist(b, x, P.bend * .22); b.updateMatrixWorld(true); twist(b, z, -P.lean * .33); b.updateMatrixWorld(true); twist(b, y, P.turn * .23); b.updateMatrixWorld(true); }
    // he keeps his eyes on the hero while the body works
    twist(R.neck, x, P.nod * .5 - P.bend * .4); twist(R.neck, y, -P.turn * .4); R.neck.updateMatrixWorld(true); twist(R.head, x, P.nod * .5 - P.bend * .3); twist(R.head, y, -P.turn * .3); R.head.updateMatrixWorld(true);
    if (!air) for (let i = 0; i < 2; i++) limb(R.th[i], R.kn[i], R.ft[i], feet[i], 2.25 * k);
    for (let i = 0; i < 2; i++) {
      const to = i ? P.hr : P.hl; if (!(to[3] > .01)) continue;
      at(R.hand[i], _c); _a.set(to[0], to[1], to[2]).multiplyScalar(k).applyQuaternion(q0).add(org); limb(R.up[i], R.lo[i], R.hand[i], _c.clone().lerp(_a, to[3]), 2.85 * k);
    }
    at(R.hand[1], R.tip);
    // the trunk lies through both fists: left hand at the root end, right hand up the shaft
    const L = D && D.held;
    if (L) {
      at(R.hand[0], _a); at(R.hand[1], _b); _c.copy(_b).sub(_a); if (_c.lengthSq() < .04) _c.copy(y); _c.normalize();
      L.dir = L.dir || V(0,1,0); L.dir.lerp(_c, 1 - Math.exp(-dt * 24)).normalize();
      _q2.setFromUnitVectors(UP, L.dir); const w = sm((D.t - .55) / .4);
      if (w >= 1) { L.mesh.quaternion.copy(_q2); L.mesh.position.copy(_a).addScaledVector(L.dir, -.75); }
      else { L.mesh.quaternion.slerp(_q2, w); L.mesh.position.lerp(_a.addScaledVector(L.dir, -.75), w); }
    }
  }

  // ================================================================ the attacks   (hands in metres from his feet, x to his left, for a five metre body)
  const GUARD = { bend: .18, sq: .1, hl: [1.0, 2.7, 1.5], hr: [-1.0, 2.7, 1.5] };
  const MOVES = {
    // right hook, left hook, both fists overhead
    combo: {
      range: [0, 5.6], w: 3.2, lock: .42, dur: 2.65, lunge: [[.42, .6, 1.5], [.86, 1.04, 1.5], [1.5, 1.72, 1.4]],
      keys: [[0, {}], [.4, { turn: -1.0, lean: .16, bend: .1, sq: .14, hr: [-2.1, 3.1, -.9], hl: [.6, 2.9, 1.5] }], [.5, { turn: -1.1, lean: .18, bend: .08, sq: .15, hr: [-2.1, 3.2, -1.1], hl: [.6, 2.9, 1.5] }],
        [.64, { turn: .95, lean: -.12, bend: .5, sq: .2, hr: [.7, 1.9, 2.7], hl: [1.5, 2.5, .2] }, 'hit'], [.86, { turn: 1.1, lean: -.18, bend: .36, sq: .18, hr: [.7, 2.1, 2.2], hl: [2.1, 3.1, -.9] }],
        [1.08, { turn: -.95, lean: .12, bend: .5, sq: .2, hl: [-.7, 1.9, 2.7], hr: [-1.5, 2.5, .2] }, 'hit'], [1.36, { bend: -.38, sq: -.1, nod: -.2, hl: [.45, 5.3, -.5], hr: [-.45, 5.3, -.5] }], [1.56, { bend: -.46, sq: -.14, nod: -.25, hl: [.45, 5.5, -.8], hr: [-.45, 5.5, -.8] }],
        [1.74, { bend: .95, sq: .3, hl: [.4, .9, 2.8], hr: [-.4, .9, 2.8] }, 'hit'], [2.1, { bend: .85, sq: .26, hl: [.6, .8, 2.6], hr: [-.6, .8, 2.6] }], [2.65, {}]],
      hits: [{ t: .6, shape: 'arc', r: 5.1, arc: 2.3, mult: .7, parry: true, top: 2.6 }, { t: 1.04, shape: 'arc', r: 5.1, arc: 2.3, mult: .7, parry: true, top: 2.6 }, { t: 1.71, shape: 'circle', at: 2.7, r: 2.7, mult: 1, parry: true, top: 2.2 }],
      stuck: [1.8, 2.3]
    },
    // both fists go into the soil up to the wrists
    pound: {
      range: [0, 6], w: 2.3, lock: .95, dur: 3.15, stuck: [1.22, 2.6], mark: { at: 2.4, r: 3.9, t: 1.16 },
      keys: [[0, {}], [.5, { bend: -.3, sq: -.1, hl: [1.3, 5.2, -.2], hr: [-1.3, 5.2, -.2], nod: -.3 }], [.98, { bend: -.55, sq: -.18, nod: -.35, hl: [.8, 5.7, -.9], hr: [-.8, 5.7, -.9] }],
        [1.16, { bend: 1.15, sq: .42, hl: [.75, .1, 2.5], hr: [-.75, .1, 2.5] }, 'hit'], [1.5, { bend: 1.1, sq: .4, hl: [.75, 0, 2.5], hr: [-.75, 0, 2.5] }],
        [1.8, { bend: .8, sq: .2, lean: .14, nod: -.2, hl: [.75, .05, 2.5], hr: [-.75, 0, 2.5] }], [2.05, { bend: 1.05, sq: .34, hl: [.75, 0, 2.5], hr: [-.75, 0, 2.5] }], [2.35, { bend: .76, sq: .16, lean: -.16, nod: -.3, hl: [.75, 0, 2.5], hr: [-.75, .05, 2.5] }],
        [2.6, { bend: 1.0, sq: .3, hl: [.75, .1, 2.5], hr: [-.75, .1, 2.5] }], [2.78, { bend: -.3, sq: -.05, hl: [1.2, 3.4, 1.2], hr: [-1.2, 3.4, 1.2] }, 'out'], [3.15, {}]],
      hits: [{ t: 1.16, shape: 'circle', at: 2.4, r: 3.8, mult: 1.35, top: 1.4, quake: 1 }]
    },
    // on all fours, straight through
    rush: {
      range: [5.5, 40], w: 2.4, lock: .62, dur: 2.75, stuck: [1.7, 2.5],
      keys: [[0, {}], [.4, { bend: .7, sq: .34, nod: -.2, hl: [1.2, .35, 1.7], hr: [-1.2, .35, 1.7] }], [.66, { bend: .85, sq: .42, nod: -.3, hl: [1.2, .3, 1.5], hr: [-1.2, .3, 1.5] }], [.8, { bend: .8, sq: .1, nod: -.3 }], [1.6, { bend: .8, sq: .1, nod: -.3 }],
        [1.78, { bend: .3, sq: .36, lean: .2, hl: [1.7, .5, 1.1], hr: [-1.5, .4, 1.6] }], [2.3, { bend: .55, sq: .3, nod: .2, hl: [1.1, .7, 1.6], hr: [-1.1, .5, 1.7] }], [2.75, {}]],
      hits: [{ t: 99, shape: 'circle', at: 1, r: 2.7, mult: 1.1, parry: true, top: 2.4, glint: true }],
      tick(g, m, D, mv, dt, t0, P) {
        const p = g.player, h = mv.hits[0], t = D.t;
        if (t0 < .38 && t >= .38) g.glintFlash?.(m);
        if (t < .66 || t > 1.62) { if (t > 1.62 && !h.done) h.done = true; return; }
        if (!mv.go) { mv.go = true; mv.dir = m.yaw; g.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.5); sfx(g, 'fs_swing_heavy', m.pos, .6, .8); }
        m.yaw = m.targetYaw = mv.dir; const v = 14.5 * (1 - sm((t - 1.4) / .22)); m.pos.x += Math.sin(mv.dir) * v * dt; m.pos.z += Math.cos(mv.dir) * v * dt;
        // galloping: fists and feet strike in turn
        const w = t * 15, a = Math.max(0, Math.sin(w)), b = Math.max(0, Math.sin(w + 1.1)); P.hl[0] = 1.1; P.hl[1] = .3 + a * 1.1; P.hl[2] = 1.7 + Math.cos(w) * 1.1; P.hr[0] = -1.1; P.hr[1] = .3 + b * 1.1; P.hr[2] = 1.7 + Math.cos(w + 1.1) * 1.1; P.hl[3] = P.hr[3] = 1; P.bend += Math.sin(w) * .16;
        if ((mv.puff = (mv.puff || 0) - dt) < 0) { mv.puff = .12; g.spawnDebrisBurst?.(m.pos.x, m.pos.z, 4, 2, 0x4c4028, { rim: .3, spread: .8, startY: .1, spreadY: .2, up: 4, scale: .5, life: .8 }); }
        if (!h.done && dist(p.pos, m.pos) < 3.2) h.t = Math.min(h.t, t);
        for (const L of D.logs || []) if (L.st === 'stand' && dist(L, m.pos) < 1.7) { gone(g, D, L, true); stats.bonks++; D.t = 1.63; h.done = true; g.screenShake = Math.max(g.screenShake || 0, .5); sfx(g, 'fs_impact_low', m.pos, .8, .9); g.addPosture?.(m, 60); return; }
      }
    },
    pounce: { range: [6.5, 40], w: 2, leap: [{ from: .5, to: 1.3, high: 4.4, hero: true }], dur: 2.3, land: { r: 3.4, mult: 1.2, wave: 11 } },
    // the trunk: tear it out, two swings, then it flies
    club: {
      range: [0, 40], w: 0, lock: 0, dur: 5,
      can: (g, m, D) => !D.fly && (D.logs || []).some((L) => L.st === 'stand'),
      keys: [[0, { bend: .3 }], [.35, { bend: .6, sq: .26, hl: [.35, 1.0, 1.9], hr: [-.3, 2.1, 1.9] }], [.62, { bend: .35, sq: .3, lean: .12, hl: [.35, 1.1, 1.8], hr: [-.3, 2.2, 1.8] }], [.8, { bend: .55, sq: .34, lean: -.12, hl: [.35, 1.0, 1.9], hr: [-.3, 2.1, 1.9] }],
        [1.05, { bend: -.3, sq: -.1, nod: -.25, hl: [.3, 3.2, 1.4], hr: [-.4, 4.3, 1.2] }, 'out'], [1.5, { turn: -1.05, bend: .05, sq: .12, hl: [-.7, 2.6, 1.3], hr: [-1.9, 3.1, .5] }], [1.72, { turn: -1.2, bend: .05, sq: .14, hl: [-.7, 2.6, 1.2], hr: [-1.9, 3.2, .3] }],
        [1.92, { turn: 1.1, bend: .5, sq: .26, hl: [1.0, 1.9, 1.6], hr: [1.9, 1.8, 2.3] }, 'hit'], [2.3, { turn: 1.25, bend: .2, sq: .16, hl: [.9, 2.5, 1.1], hr: [2.0, 3.0, .4] }], [2.42, { turn: 1.3, bend: .2, sq: .16, hl: [.9, 2.5, 1.0], hr: [2.0, 3.1, .3] }],
        [2.62, { turn: -1.1, bend: .5, sq: .26, hl: [-1.0, 1.9, 1.6], hr: [-1.9, 1.8, 2.3] }, 'hit'], [3.0, { turn: -.5, bend: -.2, sq: 0, hl: [-.2, 4.2, .6], hr: [-.5, 5.2, -.3] }], [3.35, { turn: -.35, bend: -.55, sq: -.12, nod: -.3, hl: [-.1, 4.8, -.1], hr: [-.4, 5.4, -1.2] }],
        [3.52, { bend: .85, sq: .2, hl: [.2, 2.6, 2.6], hr: [-.4, 2.4, 2.9] }, 'hit'], [4.1, { bend: .5, sq: .18, hl: [.6, 1.6, 2.0], hr: [-.6, 1.5, 2.0] }], [5, GUARD]],
      hits: [{ t: 1.86, shape: 'arc', r: 6.7, arc: 2.9, mult: .95, parry: true, top: 2.7 }, { t: 2.56, shape: 'arc', r: 6.7, arc: 2.9, mult: .95, parry: true, top: 2.7 }],
      lunge: [[1.74, 1.9, 1.6], [2.42, 2.6, 1.6]],
      begin(g, m, D, mv) { const p = g.player; mv.log = D.logs.filter((L) => L.st === 'stand').sort((a, b) => dist(a, m.pos) * 1.3 + dist(a, p.pos) - dist(b, m.pos) * 1.3 - dist(b, p.pos))[0]; mv.w = 0; },
      tick(g, m, D, mv, dt, t0) {
        const L = mv.log, p = g.player;
        if (!mv.got) {                                                          // over to the trunk first
          D.t = 0; mv.w += dt; const d = dist(L, m.pos);
          if (L.st !== 'stand' || mv.w > 3) { window.CR_DUEL.lib.endMove(g, m, .2); return; }
          m.yaw = m.targetYaw = Math.atan2(L.x - m.pos.x, L.z - m.pos.z);
          if (d > 2.1) { const s = Math.min(T.dash * dt, d - 2.05); m.pos.x += Math.sin(m.yaw) * s; m.pos.z += Math.cos(m.yaw) * s; D.moving = true; return; }
          mv.got = true; mv.hits.forEach((h) => { h.done = false; h.glint = false; }); return;
        }
        const face = (k) => { const w = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw, a = Math.atan2(Math.sin(w), Math.cos(w)); m.yaw += clamp(a, -k * dt, k * dt); m.targetYaw = m.yaw; };
        if (D.t < .9) L.sh = Math.max(L.sh, .42 * sm((D.t - .3) * 3));
        if (t0 < .9 && D.t >= .9) { L.st = 'held'; L.ob.x = 1e6; g.obstacleGridDirty = true; D.held = L; L.dir = V(0,1,0); g.spawnDustBillow?.(L.x, L.z, 4, 1.6); chips(g, { x: L.x, y: .2, z: L.z }, 14, 4); sfx(g, 'rock_crumble', m.pos, .7, 1); g.screenShake = Math.max(g.screenShake || 0, .35); }
        if (D.t > 1 && D.t < 1.7) face(5.5); else if (D.t > 1.95 && D.t < 2.4) face(3); else if (D.t > 2.65 && D.t < 3.4) face(6);
        // he closes in between the swings
        if (D.t > 1.05 && D.t < 1.7 || D.t > 2 && D.t < 2.4) { const d = dist(p.pos, m.pos); if (d > 4.6) { m.pos.x += Math.sin(m.yaw) * 5.5 * dt; m.pos.z += Math.cos(m.yaw) * 5.5 * dt; } }
        if (t0 < 3.46 && D.t >= 3.46) throwLog(g, m, D);
      }
    }
  };
  const LEAP = { crouch: { sq: .42, bend: .5, hl: [1.3, .6, .9], hr: [-1.3, .6, .9] }, rise: { sq: -.1, bend: .1, hl: [1.5, 5.0, .8], hr: [-1.5, 5.0, .8] }, fall: { bend: .35, hl: [.8, 5.2, 1.4], hr: [-.8, 5.2, 1.4] }, land: { sq: .5, bend: .9, hl: [1.2, .2, 2.2], hr: [-1.2, .2, 2.2] } };
  const POSES = {
    get roar() { const w = performance.now() * .016, a = Math.max(0, Math.sin(w)), b = Math.max(0, -Math.sin(w)); return { bend: -.3, nod: -.45, sq: .06, lean: Math.sin(w) * .06, hl: [.55 + a * .9, 3.4 + a * .3, 1.0 + a * .9], hr: [-.55 - b * .9, 3.4 + b * .3, 1.0 + b * .9] }; },     // beats his chest
    plunge: { bend: 1.1, sq: .42, hl: [.9, .1, 2.4], hr: [-.9, .1, 2.4] },
    parried: { bend: -.45, nod: -.3, turn: .35, lean: -.2, sq: .1, hl: [2.0, 4.6, .1], hr: [-2.1, 4.2, -.3] },
    down: { bend: -.1, hl: [2.3, 3.2, .3], hr: [-2.3, 3.1, .2] }
  };
  window.CR_DUEL.add('qm/tm_monkroose', {
    order: ['combo','pound','rush','pounce'], moves: MOVES, leap: LEAP, poses: POSES, special: 'club', drop: .8, bodyR: .4, arena: 13.5, pose, grow, warm,
    air: (s) => ({ bend: -.35 + .14 * Math.sin(s * 5), lean: .22 * Math.sin(s * 3.1), nod: -.3, hl: [2.0, 3.6 + .7 * Math.sin(s * 9), .7], hr: [-2.0, 3.6 + .7 * Math.cos(s * 8), .7] }),
    reel: (s) => ({ bend: .55 + .1 * Math.sin(s * 2.3), sq: .24, lean: .2 * Math.sin(s * 1.9), turn: .14 * Math.sin(s * 1.3), nod: .4, hl: [1.2, 1.0, 1.3], hr: [-1.2, .8, 1.4] }),
    busy: (g, m) => !!(m._wwGrim && (g._ww?.shot || m.stunTimer > 0)),
    tick: tickLogs,
    clear(g, D) { for (const L of D.logs || []) L.mesh.parent?.remove(L.mesh); D.logs = []; D.held = D.fly = null; if (g.worldObstacles) g.worldObstacles = g.worldObstacles.filter((o) => !o._duelLog); g.obstacleGridDirty = true; }
  });

  const useSkill = GP.useSkill;
  GP.useSkill = function (slot, ai, actor) {
    const p = this.player, c0 = p?.cooldowns?.[slot] || 0, r = useSkill.apply(this, arguments);
    if (ai || (actor && actor !== p) || !p || !((p.cooldowns?.[slot] || 0) > c0 + .01)) return r;
    for (const m of this.monsters) { const D = active(m), L = D && D.fly; if (!L || L.back) continue; if (dist(L.mid, p.pos) < (/ranger|arcanist/.test(p.classId) ? T.swatFar : T.swat)) sendBack(this, m, D, L); }
    return r;
  };
})();
