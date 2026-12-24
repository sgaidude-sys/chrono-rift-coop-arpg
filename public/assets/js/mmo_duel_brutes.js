/* =============================================================================
 * CHRONO-RIFT  -  DUELS: GRONK (Catacombs) AND WARCHIEF SKULLCRUSHER (Badlands)   (engine: mmo_duel.js)
 *
 * Both stand on the same humanoid skeleton, so they share one body: weapon aim, two-handed grip, a blade that
 * turns its edge into the swing. Golden glint = parry it. Red ground = get out, or jump.
 *
 * GRONK        SIGNATURE: he hurls his axe round the crypt. It fells the columns, which topple towards the hero one
 *              after another, and then it comes back through him. Strike or parry it and Gronk takes it instead.
 *              A column that lands on Gronk breaks his guard as well.
 * SKULLCRUSHER SIGNATURE: the maul splits the ground and stone fangs rip out of the sand. Then he lowers his horns
 *              and charges, three times. Stand behind a fang and he runs his horns into it.
 *  Tuning: window.CR_BRUTES.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_DUEL || !window.CR_DUEL.add) return;
  const { V, clamp, sm, wrap, dist, sfx, clearAt, twist, turnTo, at, active, wave, endMove, setWorld } = window.CR_DUEL.lib, GP = ChronoRiftCoOpGame.prototype;
  const T = { cols: 6, colAt: 11.4, colH: 6.3, cut: 3, regrow: 15, ring: 2.2, axeV: 17, axeBack: 34, swat: 4.6, swatFar: 10, fangGap: 2.55, fangs: 4, charge: 17.5, passes: 3 };
  const stats = { thrown: 0, returned: 0, felled: 0, crushed: 0, fangs: 0, charges: 0, gored: 0 };
  window.CR_BRUTES = { T, stats };
  const gyOf = (g, x, z) => g.terrainVisualHeight?.(x, z) || 0;
  const UP = V(0,1,0), _a = V(0,0,0), _b = V(0,0,0), _c = V(0,0,0), _d = V(0,0,0), _p = V(0,0,0), _s = V(0,0,0), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const shake = (g, v) => { g.screenShake = Math.max(g.screenShake || 0, v); };
  const rubble = (g, x, z, n, sp, col, y) => g.spawnDebrisBurst?.(x, z, n, sp, col, { rim: .12, spread: .7, startY: y || .4, spreadY: .6, up: 5, scale: .75, life: 1.4 });

  // ================================================================ stone
  const BARE = window.CR_BRUTES.BARE = {};                                // bosses that fight with their fists
  let kit = null;
  function stoneKit() {
    if (kit) return kit;
    let s = 41; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    const tex = (base, dark, light, strata) => {
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = base; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 90; i++) { const px = r() * 512, py = r() * 512, R = 20 + r() * 90, G = x.createRadialGradient(px, py, 0, px, py, R); G.addColorStop(0, r() > .5 ? dark : light); G.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = .22; x.fillStyle = G; x.fillRect(px - R, py - R, R * 2, R * 2); }
      x.globalAlpha = 1;
      if (strata) for (let y = 0; y < 512; y += 4 + r() * 13) { x.fillStyle = r() > .5 ? dark : light; x.globalAlpha = .1 + r() * .3; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 16; k++) x.lineTo(k * 32, y + Math.sin(k * .785 + y) * 3); for (let k = 16; k >= 0; k--) x.lineTo(k * 32, y + 2 + r() * 5 + Math.sin(k * .785 + y) * 3); x.fill(); }
      x.globalAlpha = 1;
      for (let i = 0; i < 26; i++) { let px = r() * 512, py = r() * 512; x.strokeStyle = 'rgba(18,16,14,.55)'; x.lineWidth = .6 + r() * 1.5; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 8; j++) { px += (r() - .5) * 46; py += (r() - .35) * 34; x.lineTo(px, py); } x.stroke(); }
      for (let i = 0; i < 5200; i++) { x.fillStyle = r() > .5 ? 'rgba(12,10,8,.16)' : 'rgba(255,248,230,.1)'; x.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
    };
    const mk = (map) => new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .045, roughness: .94, vertexColors: true });
    const build = (rows, seg, f, col) => {
      const pos = [], uv = [], C = [], idx = [];
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) { const a = j / seg * 6.283185, p = f(i / rows, a, i, j % seg); pos.push(p[0], p[1], p[2]); uv.push(j / seg * 3, p[3] ?? p[1] * .35); const q = col(i / rows, a, p); C.push(q[0], q[1], q[2]); }
      for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(idx); G.computeVertexNormals();
      const n = G.attributes.normal; for (let i = 0; i <= rows; i++) { const a = i * (seg + 1), b = a + seg; _a.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, _a.x, _a.y, _a.z); n.setXYZ(b, _a.x, _a.y, _a.z); }
      return G;
    };
    // a column in four drums: square plinth and torus, two fluted drums, a broken capital. Each is centred on its own middle.
    const H = [1.05, 2.0, 1.95, 1.3], drum = (n) => {
      const h = H[n], jag = Array.from({ length: 48 }, () => r()), chip = Array.from({ length: 5 }, () => [r() * 6.28, r() > .5 ? 0 : 1, .25 + r() * .5]);
      return build(22, 48, (u, a, i, j) => {
        const e = Math.min(u, 1 - u) * h, cap = u < .001 || u > .999; let y = (clamp((u - .045) / .91, 0, 1) - .5) * h, R;
        const sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), fl = .035 * Math.pow(Math.abs(Math.cos(a * 8)), .6), Y = y + h / 2;
        if (n === 0) R = Y < .42 ? .78 * Math.min(sq, 1.28) : Y < .7 ? .74 + .06 * Math.sin((Y - .42) / .28 * 3.14) : .6;
        else if (n === 3) R = Y < .35 ? .53 - fl : Y < .75 ? .55 + (Y - .35) * .42 : .72 * Math.min(sq, 1.25);
        else R = .6 - .02 * (n - 1) - fl;
        for (const c of chip) { const da = Math.abs(wrap(a - c[0])), dy = Math.abs(Y - c[1] * h); R -= .3 * c[2] * sm(1 - da / .55) * sm(1 - dy / .42); }
        if (e < .05) R -= .035 * (1 - e / .05); if (n === 3) y += u > .6 ? -(.55 * jag[(j / 6 | 0) * 6 % 48] * sm((u - .6) / .4)) : 0;
        if (u < .02 || u > .98) R *= .001; return [Math.cos(a) * R, y, Math.sin(a) * R, u < .06 || u > .94 ? .2 : Y * .35];
      }, (u, a, p) => { const w = .74 + .3 * clamp(p[1] + .5, 0, 1), m = clamp(Math.sin(a * 2 + n) * Math.sin(p[1] * 3 + n) - .25, 0, 1) * .5; return [w * (1 - .35 * m), w * (1 - .05 * m), w * (1 - .45 * m)]; });
    };
    // a fang of layered sandstone
    const fang = (n) => {
      // split slabs leaning on each other: flat broken faces, ledges where the layers sheared, a chisel edge on top
      const F = Array.from({ length: 7 }, (_, i) => ({ a: i / 7 * 6.283 + r() * .5, d: .62 + r() * .45, s: .5 + r() * .45, h: .55 + r() * .5 })), led = Array.from({ length: 9 }, () => r());
      return build(30, 42, (u, a) => {
        let R = 1.5; const y = u * 3.5 - .5;
        for (const f of F) { const c = Math.cos(a - f.a); if (c > .12) R = Math.min(R, f.d * (1.12 - u * f.s * 1.05) * (u > f.h ? .62 : 1) / c); }
        const L = Math.floor(u * 9 + .5 * Math.sin(a * 2 + n)); R *= .86 + .2 * led[clamp(L, 0, 8)]; R = Math.max(.04, R) * (1 + .035 * Math.sin(a * 11 + y * 6) + .03 * Math.sin(a * 5 - y * 9)); const k = u > .97 ? .15 : 1;
        return [Math.cos(a) * R * k + u * u * .8, y + .1 * Math.sin(a * 3 + n) * u, Math.sin(a) * R * k * .72, u * 1.6];
      }, (u, a) => { const w = .5 + .52 * Math.min(1, u * 1.7), b = .5 + .5 * Math.sin(u * 34 + Math.sin(a * 2) * 1.4); return [w * (.98 + .08 * b), w * (.93 + .08 * b), w * (.88 + .1 * b)]; });
    };
    return (kit = { stone: mk(tex('#7d8077', 'rgba(38,42,40,.9)', 'rgba(178,180,164,.9)')), sand: mk(tex('#8f7157', 'rgba(74,50,36,.9)', 'rgba(188,160,126,.9)', true)), drums: [0,1,2,3].map(drum), H, fangs: [0,1,2].map(fang) });
  }
  const linked = {};
  function warmFor(key) {
    return (g) => {
      if (linked[key] || !g.renderer) return; linked[key] = true;
      try { const K = stoneKit(), M = key === 'gronk' ? K.stone : K.sand, o = new THREE.Mesh(key === 'gronk' ? K.drums[1] : K.fangs[0], M); o.castShadow = o.receiveShadow = true; g.renderer.initTexture?.(M.map); g.renderer.prelink?.(g.scene, g.camera, [o, trailMesh()], new Map()); } catch (e) { /* compiled on first sight instead */ }
    };
  }
  const addMesh = (g, o) => { o.traverse((q) => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; q.frustumCulled = false; } }); o.userData.noTerrain = true; g.scene.add(o); return o; };
  const addOb = (g, x, z, r) => { const ob = { x: 1e6, z, r, _brute: true, _x: x }; (g.worldObstacles || (g.worldObstacles = [])).push(ob); g.obstacleGridDirty = true; return ob; };
  const block = (g, ob, on) => { const x = on ? ob._x : 1e6; if (ob.x !== x) { ob.x = x; g.obstacleGridDirty = true; } };
  // stone that stands between the camera and the hero sinks out of the picture
  function fold(g, L, dt) {
    const p = g.player, c = g.camera.position, vx = p.pos.x - c.x, vz = p.pos.z - c.z, vl = Math.hypot(vx, vz) || 1, rx = L.x - c.x, rz = L.z - c.z, al = (rx * vx + rz * vz) / vl;
    const hide = al > -2 && al < vl - 1 && Math.abs(rx * vz - rz * vx) / vl < 1.5; return sm(L.fold = clamp((L.fold || 0) + (hide ? 6 : -1.8) * dt, 0, 1));
  }
  function smack(g, m, D, dir) {
    if (m.dead) return; D.mv = null; D.st = 'stalk'; g.impactGround?.(m.pos, 3.2, 0xe0cfa8, 1, 2.6); shake(g, .65); g.triggerImpact?.(.9, .09); g.cameraKick?.(m.pos, 1.6); sfx(g, 'fs_impact_low', m.pos, .7, 1); sfx(g, 'rock_crumble', m.pos, .9, .7);
    m.posture = m._guard; g.staggerMob(m, 4.4, true); g.player.synergy = Math.min(100, (g.player.synergy || 0) + 10);
  }

  // ================================================================ the body
  const FIND_UE = { hips: 'pelvis', sp: ['spine_01','spine_02','spine_03'], neck: 'neck_01', head: 'Head', up: ['upperarm_l','upperarm_r'], lo: ['lowerarm_l','lowerarm_r'], hand: ['hand_l','hand_r'], th: ['thigh_l','thigh_r'], kn: ['calf_l','calf_r'], ft: ['foot_l','foot_r'] };
  const FIND_MX = { hips: 'mixamorigHips', sp: ['mixamorigSpine','mixamorigSpine1','mixamorigSpine2'], neck: 'mixamorigNeck', head: 'mixamorigHead', up: ['mixamorigLeftArm','mixamorigRightArm'], lo: ['mixamorigLeftForeArm','mixamorigRightForeArm'], hand: ['mixamorigLeftHand','mixamorigRightHand'], th: ['mixamorigLeftUpLeg','mixamorigRightUpLeg'], kn: ['mixamorigLeftLeg','mixamorigRightLeg'], ft: ['mixamorigLeftFoot','mixamorigRightFoot'] };
  function rigOf(m) {
    if (m._dr && m._dr.node === m.glbNode) return m._dr;
    const node = m.glbNode; if (!node) return null; const get = (n) => node.getObjectByName(n), mx = !!get('mixamorigHips'), FIND = mx ? FIND_MX : FIND_UE, R = { node, mx };
    for (const k in FIND) R[k] = Array.isArray(FIND[k]) ? FIND[k].map(get) : get(FIND[k]);
    R.touched = Object.keys(FIND).map((k) => R[k]).flat(); if (R.touched.some((b) => !b)) return null;
    R.q = R.touched.map((b) => b.quaternion.clone()); R.p = R.touched.map((b) => b.position.clone()); R.s = R.touched.map((b) => b.scale.clone()); R.saved = false; R.tip = V(0,0,0);
    let sk = null; node.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; }); node.updateMatrixWorld(true);
    const inv = (n) => sk.skeleton.boneInverses[sk.skeleton.bones.findIndex((b) => b.name === n)];
    // bind pose: how tall he is, and which way a weapon lies in his fist
    const y = V(0,0,0).setFromMatrixPosition(_m.copy(inv(mx ? 'mixamorigHead' : 'Head')).invert()).y, sc = node.getWorldScale(_s).y; R.k = y * sc / 4.4 || 1;
    R.arm = (at(R.up[1], _a).distanceTo(at(R.lo[1], _b)) + _b.distanceTo(at(R.hand[1], _c))) * .995; R.leg = (at(R.th[0], _a).distanceTo(at(R.kn[0], _b)) + _b.distanceTo(at(R.ft[0], _c))) * .995;
    R.axis = V(0,0,1).transformDirection(inv(mx ? 'mixamorigRightHand' : 'hand_r')); R.side = null; R.len = 2.5; R.roll = 0; R.trail = []; R.vel = V(0,0,0);
    return (m._dr = R);
  }
  // a weapon that hangs in the hand: its long axis, its edge and its reach
  function grip(m, R) {
    if (R.wpn !== undefined && (R.wpn === null || R.wpn.parent)) return R.wpn;
    if (!m.weaponId && !R.mx) return (R.wpn = null);
    let w = null; R.hand[1].traverse((o) => { if (!w && o.userData && o.userData.weaponId) w = o; }); if (!w) return undefined;
    R.hand[1].updateMatrixWorld(true); const I = _m.copy(R.hand[1].matrixWorld).invert().clone(), pts = [], v = V(0,0,0);
    w.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, M = I.clone().multiply(o.matrixWorld); for (let i = 0; i < P.count; i += Math.max(1, P.count / 300 | 0)) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone()); }); if (!pts.length) return undefined;
    const M = I.multiply(w.matrixWorld), ax = [V(1,0,0), V(0,1,0), V(0,0,1)].map((a) => { const d = a.transformDirection(M); let lo = 1e9, hi = -1e9; for (const p of pts) { const q = p.dot(d); lo = Math.min(lo, q); hi = Math.max(hi, q); } return { d, lo, hi, n: hi - lo }; }).sort((a, b) => b.n - a.n);
    R.axis = ax[0].d.clone().multiplyScalar(Math.abs(ax[0].hi) > Math.abs(ax[0].lo) ? 1 : -1); R.side = ax[1].d.clone(); R.len = Math.max(Math.abs(ax[0].hi), Math.abs(ax[0].lo)) * R.hand[1].getWorldScale(_s).y / R.k;
    return (R.wpn = w);
  }
  function limb(A, F, end, goal, reach) {
    at(A, _b); const d = goal.distanceTo(_b); if (d > reach) goal.sub(_b).multiplyScalar(reach / d).add(_b);
    for (let k = 0; k < 4; k++) for (const j of [F, A]) { at(j, _b); at(end, _a).sub(_b).normalize(); _c.copy(goal).sub(_b).normalize(); if (_a.dot(_c) > .99999) continue; turnTo(j, _a.clone(), _c.clone()); j.updateMatrixWorld(true); }
  }
  // Pose extras for these two: hat = weapon pitch (0 level, up is positive, past 1.57 it lies behind him), hatR = weapon yaw (to his left), tg = both hands on the shaft
  function pose(g, m, P, dt) {
    const R = rigOf(m); if (!R) return; window.CR_DUEL.lib.unpose(m); grip(m, R);
    for (let i = 0; i < R.touched.length; i++) { const b = R.touched[i]; R.q[i].copy(b.quaternion); R.p[i].copy(b.position); R.s[i].copy(b.scale); }
    R.saved = true;
    const root = m.meshRoot, k = R.k; root.updateMatrixWorld(true); root.matrixWorld.decompose(_p, _q1, _s);
    const q0 = _q1.clone(), x = V(1,0,0).applyQuaternion(q0), y = V(0,1,0).applyQuaternion(q0), z = V(0,0,1).applyQuaternion(q0), org = _p.clone();
    const D = m._duel, air = (D && D.y > .3) || (m.cc && m.cc.st), off = R.mx ? at(R.hips, V(0,0,0)).sub(org).setY(0).negate() : null; if (off) { setWorld(R.hips, at(R.hips, _a).add(off)); R.hips.updateMatrixWorld(true); }   // his clips stand a step to one side
    const feet = R.ft.map((f) => at(f, V(0,0,0)));
    at(R.hips, _a).addScaledVector(y, -clamp(P.sq, -.12, .6) * 1.75 * k).addScaledVector(z, -P.bend * .34 * k); _a.addScaledVector(y, -(m._sink || 0) * k); setWorld(R.hips, _a); R.hips.updateMatrixWorld(true);
    twist(R.hips, x, P.bend * .3); R.hips.updateMatrixWorld(true); twist(R.hips, y, P.turn * .32); R.hips.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) { const b = R.sp[i]; twist(b, x, P.bend * .23); b.updateMatrixWorld(true); twist(b, z, -P.lean * .33); b.updateMatrixWorld(true); twist(b, y, P.turn * .23); b.updateMatrixWorld(true); }
    twist(R.neck, x, P.nod * .5 - P.bend * .32); R.neck.updateMatrixWorld(true); twist(R.neck, y, -P.turn * .4); R.neck.updateMatrixWorld(true); twist(R.head, x, P.nod * .5 - P.bend * .22); R.head.updateMatrixWorld(true); twist(R.head, y, -P.turn * .35); R.head.updateMatrixWorld(true);
    if (!air && !(m._sink > .05)) for (let i = 0; i < 2; i++) limb(R.th[i], R.kn[i], R.ft[i], feet[i], R.leg);
    const reach = (i, to, w) => { at(R.hand[i], _d); limb(R.up[i], R.lo[i], R.hand[i], _d.clone().lerp(to, w), R.arm); };
    const w = clamp(P.hr[3], 0, 1); if (w > .01) reach(1, V(P.hr[0], P.hr[1], P.hr[2]).multiplyScalar(k).applyQuaternion(q0).add(org), w);
    const H = R.hand[1], bare = BARE[m.modelKey]; H.getWorldQuaternion(_q2); const dir = bare ? at(H, V(0,0,0)).sub(at(R.lo[1], _a)).normalize() : R.axis.clone().applyQuaternion(_q2), step = Math.max(dt, .004);
    if (w > .01 && !m._axeOut && !bare) {
      const cp = Math.cos(P.hat), want = V(Math.sin(P.hatR) * cp, Math.sin(P.hat), Math.cos(P.hatR) * cp).applyQuaternion(q0), go = dir.clone().lerp(want, w).normalize();
      if (go.lengthSq() > .5) { turnTo(H, dir.clone(), go); H.updateMatrixWorld(true); dir.copy(go); }
    }
    at(H, _a); const tip = _b.copy(_a).addScaledVector(dir, (bare ? .55 : R.len) * k); R.vel.copy(tip).sub(R.tip).divideScalar(step); const v = R.vel.length() > 80 ? 0 : R.vel.length(); R.tip.copy(tip);
    if (R.side && !m._axeOut && !bare) {                                     // the edge leads
      const s = R.side.clone().applyQuaternion(H.getWorldQuaternion(_q2)); s.addScaledVector(dir, -s.dot(dir)).normalize(); const u = R.vel.clone().addScaledVector(dir, -R.vel.dot(dir));
      if (v > 5 && u.lengthSq() > 4) { u.normalize(); let a = Math.atan2(_c.crossVectors(s, u).dot(dir), s.dot(u)); while (a - R.roll > 1.5708) a -= 3.14159; while (a - R.roll < -1.5708) a += 3.14159; R.roll += (a - R.roll) * (1 - Math.exp(-dt * 26)); }
      else R.roll *= Math.exp(-dt * 3);
      twist(H, dir, R.roll * w); H.updateMatrixWorld(true);
    }
    const two = clamp(P.tg, 0, 1); if (P.hl[3] > .01 && two < .99) reach(0, V(P.hl[0], P.hl[1], P.hl[2]).multiplyScalar(k).applyQuaternion(q0).add(org), clamp(P.hl[3], 0, 1) * (1 - two));
    if (two > .01) reach(0, at(H, V(0,0,0)).addScaledVector(dir, -.62 * k), two);
    trail(g, m, R, dir, v, k, dt);
  }

  // ---------------------------------------------------------------- the dust a heavy head drags behind it
  const TN = 20; let tm = null;
  function trailMesh() {
    if (tm) return tm;
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 9), 3)); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TN * 12), 4));
    const idx = []; for (let i = 0; i < TN - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } G.setIndex(idx);
    tm = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); tm.frustumCulled = false; tm.renderOrder = 6; tm.userData.noTerrain = true; tm.visible = false; return tm;
  }
  function trail(g, m, R, dir, v, k, dt) {
    const M = trailMesh(), L = R.trail; if (M.parent !== g.scene) g.scene.add(M);
    for (const q of L) q.life -= dt * 4.6; while (L.length && L[L.length - 1].life <= 0) L.pop();
    if (!m._axeOut) L.unshift({ a: R.tip.clone(), b: R.tip.clone().addScaledVector(dir, -.95 * k), life: 1, s: sm((v - 11) / 16) }); if (L.length > TN) L.length = TN;
    const P = M.geometry.attributes.position, C = M.geometry.attributes.color, n = L.length; let on = false;
    for (let i = 0; i < TN; i++) {
      const q = L[Math.min(i, n - 1)]; if (!q) break; const al = i < n ? q.s * q.life * q.life * .42 : 0; if (al > .01) on = true;
      P.setXYZ(i * 3, q.a.x, q.a.y, q.a.z); P.setXYZ(i * 3 + 1, q.a.x + (q.b.x - q.a.x) * .3, q.a.y + (q.b.y - q.a.y) * .3, q.a.z + (q.b.z - q.a.z) * .3); P.setXYZ(i * 3 + 2, q.b.x, q.b.y, q.b.z);
      C.setXYZW(i * 3, .95, .9, .8, 0); C.setXYZW(i * 3 + 1, .95, .9, .8, al); C.setXYZW(i * 3 + 2, .8, .74, .64, 0);
    }
    P.needsUpdate = C.needsUpdate = true; M.visible = on && m.meshRoot.visible;
  }

  // ================================================================ GRONK: the columns and the axe
  const COLX = (L, u) => ({ x: L.x + L.dir.x * u, z: L.z + L.dir.z * u });
  function raise(L, delay) { L.st = 'rise'; L.t = -delay; L.fold = 0; L.g.visible = false; L.g.rotation.set(0, L.a, 0); let y = 0; stoneKit().H.forEach((h, i) => { const q = L.g.children[i]; q.position.set(0, y + h / 2, 0); q.rotation.set(0, i * 1.3, 0); y += h - .02; }); }
  function growCols(g, m, D) {
    const K = stoneKit(); D.cols = [];
    for (let i = 0; i < T.cols; i++) for (let n = 0; n < 7; n++) {
      const a = .3 + i / T.cols * 6.2832 + (n % 2 ? 1 : -1) * n * .08, r = T.colAt - (n % 3) * .6, x = D.c.x + Math.cos(a) * r, z = D.c.z + Math.sin(a) * r; if (!clearAt(g, x, z, 1)) continue;
      const G = new THREE.Group(); K.drums.forEach((q) => G.add(new THREE.Mesh(q, K.stone))); addMesh(g, G); const L = { g: G, x, z, a, ob: addOb(g, x, z, .85), dir: V(0,0,0) }; raise(L, .12 + i * .13); D.cols.push(L); break;
    }
    sfx(g, 'rock_crumble', m.pos, .55, .8); shake(g, .45);
  }
  function cut(g, m, D, L) {
    const p = g.player, d = dist(p.pos, L) || 1; L.st = 'lean'; L.t = 0; L.dir.set((p.pos.x - L.x) / d, 0, (p.pos.z - L.z) / d); stats.felled++; block(g, L.ob, false);
    g.spawnBossTelegraph?.('line', { x: L.x, z: L.z, yaw: Math.atan2(L.dir.x, L.dir.z), width: 2.1, length: T.colH + .4 }, 1.18, 0xff4a3c, null);
    rubble(g, L.x, L.z, 10, 4, 0x3a3c37, 1.2); g.vfxSparks?.(V(L.x, gyOf(g, L.x, L.z) + 1.3, L.z), 14, { cols: [0xffe0a0, 0xffb060], speed: [3, 9], life: [.2, .5], grav: -9, width: .04 }); sfx(g, 'fs_impact_mid', L, .8, .8); sfx(g, 'rock_crumble', L, 1.1, .6);
  }
  const _ax = V(0,0,0);
  function tickCols(g, m, D, dt) {
    const p = g.player;
    for (const L of D.cols || []) {
      L.t += dt; const G = L.g, gy = gyOf(g, L.x, L.z);
      if (L.st === 'rise') {
        if (L.t < 0) continue; const u = clamp(L.t / 1.15, 0, 1), e = 1 - (1 - u) ** 3; if (!G.visible) { G.visible = true; g.spawnDustBillow?.(L.x, L.z, 4, 1.8); rubble(g, L.x, L.z, 8, 3, 0x3a3c37); if (!m.dead && dist(p.pos, L) < 1.6) g.bossHit(m, .4, 'Crush'); }
        G.position.set(L.x + Math.sin(L.t * 60) * .03 * (1 - u), gy - T.colH * (1 - e), L.z); if (u >= 1) { L.st = 'stand'; block(g, L.ob, true); }
      } else if (L.st === 'stand') G.position.set(L.x, gy - (T.colH + .3) * fold(g, L, dt), L.z);
      else if (L.st === 'lean') {
        const u = L.t / 1.18, ang = u < .5 ? .05 * sm(u * 2) + .012 * Math.sin(L.t * 50) * u : .05 + 1.52 * ((u - .5) * 2) ** 2.4; G.position.set(L.x, gy, L.z);
        _ax.set(L.dir.z, 0, -L.dir.x); G.quaternion.setFromAxisAngle(_ax, Math.min(1.5708, ang)).multiply(_q1.setFromAxisAngle(UP, L.a));
        if (u >= 1) {
          L.st = 'down'; L.t = 0; shake(g, .5); sfx(g, 'fs_impact_low', p.pos, .62, .85); sfx(g, 'rock_crumble', L, .7, .9);
          for (let i = 0; i < 5; i++) { const q = COLX(L, 1 + i * 1.25); g.spawnDustBillow?.(q.x, q.z, 2, 1.7); rubble(g, q.x, q.z, 5, 3, 0x3a3c37, .3); }
          const on = (e, w) => { const dx = e.x - L.x, dz = e.z - L.z, s = dx * L.dir.x + dz * L.dir.z; return s > -.3 && s < T.colH + .8 && Math.abs(dx * L.dir.z - dz * L.dir.x) < w; };
          if (!m.dead && !p.dead && p.pos.y < 1.6 && on(p.pos, 1.05)) g.bossHit(m, 1.1, 'Falling Stone');
          if (!m.dead && !m._open && D.y < 1 && on(m.pos, 1.6)) { stats.crushed++; smack(g, m, D); }
          // it comes apart where it lies
          G.updateMatrixWorld(true); L.bits = G.children.map((q, i) => ({ p: q.position.clone(), v: V((Math.random() - .5) * 1.2, .5 + i * .3, (Math.random() - .5) * 1.6), w: (Math.random() - .5) * 1.4, r: q.rotation.y }));
        }
      } else if (L.st === 'down') {
        const u = Math.min(1, L.t / .55), e = 1 - (1 - u) ** 2; G.children.forEach((q, i) => { const b = L.bits[i]; q.position.set(b.p.x + b.v.x * .22 * e, b.p.y + b.v.y * .3 * e, b.p.z + b.v.z * .35 * e); q.rotation.y = b.r + b.w * e; });
        G.position.y = gy + .42 + .3 * Math.sin(u * 3.14) * (1 - u) - 1.7 * sm((L.t - 4) / 1.6); if (L.t > 5.8) { L.st = 'gone'; L.t = 0; G.visible = false; }
      } else if (L.st === 'gone' && L.t > T.regrow && !D.over) raise(L, 0);
    }
    if (D.axe) tickAxe(g, m, D, dt);
  }
  function throwAxe(g, m, D) {
    const R = rigOf(m), w = R && grip(m, R); if (!w) return false; stats.thrown++; m._axeOut = true;
    w.updateMatrixWorld(true); const o = w.clone(true); o.traverse((q) => { if (q.isMesh) q.castShadow = true; q.frustumCulled = false; }); const holder = new THREE.Group(), inner = new THREE.Group(); holder.add(inner); inner.add(o); g.scene.add(holder); holder.userData.noTerrain = true;
    // laid flat, turning about its balance point
    w.matrixWorld.decompose(_p, _q1, _s); o.scale.copy(_s); R.hand[1].getWorldQuaternion(_q2); const a = R.axis.clone().applyQuaternion(_q2), s = R.side.clone().applyQuaternion(_q2); s.addScaledVector(a, -s.dot(a)).normalize(); const n = a.clone().cross(s);
    _m.makeBasis(a, s, n); const toFlat = new THREE.Quaternion().setFromRotationMatrix(_m).invert(), lay = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1,0,0), V(0,0,1), V(0,-1,0)));
    o.quaternion.copy(lay).multiply(toFlat).multiply(_q1); const off = _p.clone().sub(at(R.hand[1], _a)).applyQuaternion(toFlat).applyQuaternion(lay); o.position.copy(off).add(V(-R.len * R.k * .6, 0, 0));
    w.visible = false; const c = V(m.pos.x - D.c.x, 0, m.pos.z - D.c.z), a0 = Math.atan2(m.pos.z - D.c.z + Math.cos(m.yaw) * 9, m.pos.x - D.c.x + Math.sin(m.yaw) * 9);
    const stand = D.cols.filter((L) => L.st === 'stand').map((L) => ({ L, u: ((L.a - a0) % 6.2832 + 6.2832) % 6.2832 })).sort((p, q) => p.u - q.u), ev = Math.max(1, stand.length / T.cut);
    D.axe = { o: holder, w, st: 'out', t: 0, a0, u: 0, from: at(R.hand[1], V(0,0,0)), pos: at(R.hand[1], V(0,0,0)), v: V(0,0,0), spin: 0, prey: stand.filter((q, i) => Math.floor(i / ev) !== Math.floor((i - 1) / ev)).slice(0, T.cut), hit: false, wh: 0 };
    sfx(g, 'fs_swing_heavy', m.pos, .5, 1); if (!g._axeTold) { g._axeTold = true; g.showLootToast?.('Strike or parry the axe as it comes back'); }
    return true;
  }
  function catchAxe(g, m, D) { const A = D.axe; if (!A) return; A.o.parent?.remove(A.o); if (A.w) A.w.visible = true; m._axeOut = false; D.axe = null; const R = m._dr; if (R) R.trail.length = 0; }
  function swatAxe(g, m, D) {
    const A = D.axe; if (!A || A.st !== 'home' || A.tame) return; A.st = 'back'; A.t = 0; stats.returned++;
    g.impactGround?.(A.pos, 1.6, 0xffe2a8, 1, 1.4); g.vfxSparks?.(A.pos.clone(), 22, { cols: [0xfff0c8, 0xffb860], speed: [4, 12], life: [.2, .6], grav: -10, width: .045 }); g.cameraKick?.(A.pos, 1.8); g.triggerImpact?.(.7, .07); shake(g, .35); sfx(g, 'fs_impact_mid', A.pos, 1.3, 1);
  }
  function tickAxe(g, m, D, dt) {
    const A = D.axe, p = g.player; A.t += dt; const was = A.pos.clone();
    if (m.dead) { catchAxe(g, m, D); return; }
    if (D.mv?.id !== 'whirl' && A.st !== 'back' && !A.tame) { A.st = 'home'; A.tame = true; A.t = 0; }                   // his guard broke while it was out: it only comes back
    const ring = (a) => _a.set(D.c.x + Math.cos(a) * T.colAt, 0, D.c.z + Math.sin(a) * T.colAt);
    if (A.st === 'out') { const u = Math.min(1, A.t / .38); ring(A.a0); A.pos.lerpVectors(A.from, _a, u); A.pos.y = A.from.y + (gyOf(g, _a.x, _a.z) + 1.5 - A.from.y) * u; if (u >= 1) { A.st = 'ring'; A.t = 0; } }
    else if (A.st === 'ring') {
      A.u = A.t / T.ring * 6.2832; ring(A.a0 + A.u); A.pos.set(_a.x, gyOf(g, _a.x, _a.z) + 1.4 + .25 * Math.sin(A.t * 7), _a.z);
      while (A.prey.length && A.prey[0].u <= A.u) { const L = A.prey.shift().L; if (L.st === 'stand') cut(g, m, D, L); }
      if (A.u > 6.2832) { A.st = 'home'; A.t = 0; A.aim = p.pos.clone(); g.glintFlash?.(m); sfx(g, 'fs_swing_heavy', A.pos, .7, 1); A.v.set(p.pos.x - A.pos.x, 0, p.pos.z - A.pos.z).normalize(); }
    } else {
      const back = A.st === 'back', tx = back || A.tame || A.passed ? m.pos : p.pos, dx = tx.x - A.pos.x, dz = tx.z - A.pos.z, d = Math.hypot(dx, dz) || 1;
      if (back || A.tame || A.passed || A.t < .3) A.v.set(dx / d, 0, dz / d);
      A.pos.addScaledVector(A.v, (back ? T.axeBack : A.tame ? 26 : T.axeV) * dt); const gy = gyOf(g, A.pos.x, A.pos.z); A.pos.y += (gy + (dist(A.pos, m.pos) < 3 ? 2.1 : 1.35) - A.pos.y) * Math.min(1, dt * 8);
      if (back) { if (dist(A.pos, m.pos) < 1.8 || A.t > 1.5) { const ok = A.t <= 1.5; catchAxe(g, m, D); if (ok) smack(g, m, D); return; } }
      else {
        const dp = dist(A.pos, p.pos);
        if (!A.tame && !A.hit && !p.dead && p.pos.y < 2.4 && dp < (g._blocking ? 2.4 : 1.55)) {
          A.hit = true; const n = D.parried || 0, ev = p.dodgeTimer > 0; (m._meleeLabels = m._meleeLabels || new Set()).add('Lash'); g.bossHit(m, 1.3, 'Lash');
          if ((D.parried || 0) !== n) { A.hit = true; swatAxe(g, m, D); return; } if (!ev) g.cameraKick?.(A.pos, 1.3);
        }
        if (!A.passed && (A.hit && dp > 2 || (p.pos.x - A.pos.x) * A.v.x + (p.pos.z - A.pos.z) * A.v.z < -1.6 || A.t > 2)) A.passed = true;
        if ((A.passed || A.tame) && dist(A.pos, m.pos) < 1.9) { catchAxe(g, m, D); sfx(g, 'fs_impact_mid', m.pos, 1.2, .5); if (D.mv?.id === 'whirl') D.t = Math.max(D.t, 5.1); return; }
      }
    }
    A.spin += dt * (A.st === 'back' ? 30 : 21); A.o.position.copy(A.pos); A.o.rotation.set(.12 * Math.sin(A.t * 3), -A.spin, .16);
    if ((A.wh -= dt) < 0) { A.wh = .3; sfx(g, 'fs_swing_heavy', A.pos, 1.25, .5); }
    if ((A.puff = (A.puff || 0) - dt) < 0 && A.st === 'ring') { A.puff = .09; g.spawnDebrisBurst?.(A.pos.x, A.pos.z, 2, 1.2, 0x55564e, { rim: .2, spread: .4, startY: .1, spreadY: .2, up: 3, scale: .4, life: .7 }); }
  }

  // ================================================================ attacks shared by both   (metres from his feet, x to his left, for a five metre body)
  // straight at the hero, weapon trailing
  const rushTick = (from, to, v, hold) => function (g, m, D, mv, dt, t0, P) {
    const p = g.player, h = mv.hits[0], t = D.t; if (t0 < from - .28 && t >= from - .28) g.glintFlash?.(m);
    if (t < from || t > to) { if (t > to) h.done = true; return; }
    if (!mv.go) { mv.go = true; mv.dir = m.yaw; g.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.5); sfx(g, 'fs_swing_heavy', m.pos, .6, .8); }
    m.yaw = m.targetYaw = mv.dir; const s = v * (1 - sm((t - to + .22) / .22)); m.pos.x += Math.sin(mv.dir) * s * dt; m.pos.z += Math.cos(mv.dir) * s * dt; D.moving = true;
    if ((mv.puff = (mv.puff || 0) - dt) < 0) { mv.puff = .16; shake(g, .12); sfx(g, 'fs_impact_low', m.pos, 1.3, .3); g.spawnDebrisBurst?.(m.pos.x, m.pos.z, 4, 2, hold, { rim: .3, spread: .8, startY: .1, spreadY: .2, up: 4, scale: .5, life: .8 }); }
    if (!h.done && dist(p.pos, m.pos) < 3) h.t = Math.min(h.t, t);
  };
  const BACK = { hat: .6, hatR: -2.3 }, OVER = { hat: 2.35, hatR: 0, tg: 1 };
  const GRONK = {
    // right to left, left to right, over the top
    combo: {
      range: [0, 6], w: 3.2, lock: .42, dur: 2.75, lunge: [[.44, .64, 1.7], [.86, 1.06, 1.5], [1.52, 1.74, 1.3]],
      keys: [[0, {}], [.4, { turn: -1.05, lean: .12, bend: .08, sq: .16, hr: [-1.7, 3.0, -.5], hl: [.6, 2.8, 1.1], ...BACK }], [.52, { turn: -1.15, lean: .14, bend: .05, sq: .18, hr: [-1.7, 3.1, -.7], hl: [.6, 2.9, 1.1], hat: .65, hatR: -2.5 }],
        [.67, { turn: 1.0, lean: -.12, bend: .42, sq: .24, hr: [.8, 1.9, 1.6], hl: [1.6, 2.6, -.3], hat: -.12, hatR: 1.4 }, 'hit'], [.9, { turn: 1.2, lean: -.16, bend: .28, sq: .2, hr: [.9, 2.6, .9], hl: [1.7, 2.7, -.6], hat: .35, hatR: 2.4 }],
        [1.09, { turn: -.95, lean: .12, bend: .45, sq: .24, hr: [-1.7, 1.9, 1.2], hl: [.8, 2.5, 1.2], hat: -.12, hatR: -1.5 }, 'hit'], [1.4, { bend: -.3, sq: -.06, nod: -.2, hr: [-.35, 4.9, .1], ...OVER }], [1.58, { bend: -.42, sq: -.1, nod: -.25, hr: [-.35, 5.1, -.2], hat: 2.6, tg: 1 }],
        [1.74, { bend: .85, sq: .36, hr: [-.15, 1.5, 1.9], hat: -.5, tg: 1 }, 'hit'], [2.15, { bend: .8, sq: .34, hr: [-.15, 1.4, 1.8], hat: -.5, tg: 1 }], [2.75, {}]],
      hits: [{ t: .62, shape: 'arc', r: 5.4, arc: 2.6, mult: .75, parry: true, top: 2.5 }, { t: 1.04, shape: 'arc', r: 5.4, arc: 2.6, mult: .75, parry: true, top: 2.5 }, { t: 1.72, shape: 'circle', at: 3, r: 2.7, mult: 1, parry: true, top: 2.2 }], stuck: [1.8, 2.4]
    },
    // the axe goes through the flagstones and stays there
    chop: {
      range: [0, 6.4], w: 2.3, lock: .98, dur: 3.25, stuck: [1.24, 2.7], mark: { at: 3, r: 3.7, t: 1.18 }, lunge: [[.98, 1.16, 1.2]],
      keys: [[0, {}], [.5, { bend: -.28, sq: .1, hr: [-.4, 4.6, .3], ...OVER }], [1.0, { bend: -.5, sq: -.12, nod: -.3, hr: [-.35, 5.2, -.3], hat: 2.85, tg: 1 }], [1.17, { bend: 1.05, sq: .46, hr: [-.1, 1.05, 2.0], hat: -.75, tg: 1 }, 'hit'], [1.5, { bend: 1.0, sq: .44, hr: [-.1, 1.0, 1.95], hat: -.75, tg: 1 }],
        [1.8, { bend: .62, sq: .26, lean: .16, hr: [-.1, 1.35, 1.75], hat: -.7, tg: 1 }], [2.05, { bend: .95, sq: .4, hr: [-.1, 1.05, 1.95], hat: -.75, tg: 1 }], [2.35, { bend: .5, sq: .2, lean: -.18, nod: -.2, hr: [-.1, 1.4, 1.7], hat: -.68, tg: 1 }], [2.62, { bend: .9, sq: .4, hr: [-.1, 1.05, 1.9], hat: -.75, tg: 1 }], [2.8, { bend: -.35, sq: 0, hr: [-.6, 3.3, .9], hat: .9, tg: .6 }, 'out'], [3.25, {}]],
      hits: [{ t: 1.16, shape: 'circle', at: 3, r: 3.6, mult: 1.35, top: 1.4, quake: 1 }]
    },
    // round and round, drifting towards the hero, until he is dizzy
    spin: {
      range: [0, 9], w: 1.9, lock: .6, dur: 4.35, stuck: [2.75, 4.0],
      keys: [[0, {}], [.55, { turn: -1.2, sq: .28, bend: .2, hr: [-1.9, 2.6, -.7], hl: [1.2, 2.6, .9], hat: .05, hatR: -2.3 }], [.78, { turn: -1.25, sq: .3, bend: .2, hr: [-1.9, 2.6, -.8], hl: [1.2, 2.6, .9], hat: .05, hatR: -2.4 }], [.95, { sq: .2, bend: .22, lean: .14, hr: [-2.0, 2.4, .5], hl: [2.0, 2.7, .2], hat: -.04, hatR: -1.4 }], [2.6, { sq: .2, bend: .22, lean: .14, hr: [-2.0, 2.4, .5], hl: [2.0, 2.7, .2], hat: -.04, hatR: -1.4 }],
        [2.85, { sq: .3, bend: .5, lean: .3, hr: [-1.3, 1.6, 1.1], hl: [1.7, 1.8, .5], hat: -.8, hatR: -.3 }, 'out'], [3.2, { sq: .24, bend: .45, lean: -.3, nod: .3, hr: [-1.2, 1.5, 1.2], hl: [1.5, 2.0, .7], hat: -.85, hatR: 0 }], [3.6, { sq: .26, bend: .5, lean: .24, nod: .2, hr: [-1.2, 1.5, 1.2], hl: [1.6, 1.8, .7], hat: -.85, hatR: 0 }], [4.35, {}]],
      hits: [1.05, 1.58, 2.11].map((t) => ({ t, shape: 'circle', at: 0, r: 4.7, mult: .65, parry: true, top: 2.5 })),
      tick(g, m, D, mv, dt) {
        const p = g.player, t = D.t; if (t < .8 || t > 2.75) return; const w = 11.9 * (1 - sm((t - 2.45) / .3)); m.yaw = wrap(m.yaw + w * dt); m.targetYaw = m.yaw;
        const d = dist(p.pos, m.pos), s = t < 2.5 && d > 1.8 ? 5.4 * dt : 0; m.pos.x += (p.pos.x - m.pos.x) / (d || 1) * s; m.pos.z += (p.pos.z - m.pos.z) / (d || 1) * s;
        if ((mv.puff = (mv.puff || 0) - dt) < 0) { mv.puff = .13; g.spawnDustBillow?.(m.pos.x + (Math.random() - .5) * 3, m.pos.z + (Math.random() - .5) * 3, 1, 1.3); }
      }
    },
    rush: {
      range: [6, 40], w: 2.2, lock: .6, dur: 2.7, stuck: [1.7, 2.45],
      keys: [[0, {}], [.4, { bend: .45, sq: .32, turn: .5, nod: -.2, hr: [-1.6, 2.2, -.6], hl: [.4, 2.7, 1.3], hat: -.2, hatR: -2.6 }], [.62, { bend: .5, sq: .38, turn: .6, nod: -.25, hr: [-1.6, 2.2, -.8], hl: [.4, 2.8, 1.3], hat: -.2, hatR: -2.7 }], [.76, { bend: .6, sq: .12, turn: .5, nod: -.3, hr: [-1.6, 2.2, -.9], hl: [.4, 2.8, 1.3], hat: -.2, hatR: -2.7 }], [1.5, { bend: .6, sq: .12, turn: .5, nod: -.3, hr: [-1.6, 2.2, -.9], hl: [.4, 2.8, 1.3], hat: -.2, hatR: -2.7 }],
        [1.7, { bend: .1, sq: .34, lean: .2, turn: -.4, hr: [-1.6, 1.7, 1.0], hl: [1.8, 3.0, .3], hat: -.7, hatR: -.5 }], [2.2, { bend: .5, sq: .28, nod: .2, hr: [-1.2, 1.5, 1.3], hl: [1.0, 1.7, 1.2], hat: -.8 }], [2.7, {}]],
      hits: [{ t: 99, shape: 'circle', at: 1, r: 2.7, mult: 1.1, parry: true, top: 2.4, glint: true }], tick: rushTick(.64, 1.58, 14.5, 0x4c4e46)
    },
    pounce: { range: [6.5, 40], w: 1.8, leap: [{ from: .5, to: 1.3, high: 4.2, hero: true }], dur: 2.3, land: { r: 3.5, mult: 1.25, wave: 11 } },
    // the axe goes round the crypt
    whirl: {
      range: [0, 40], w: 0, lock: .95, dur: 7.4, stuck: [1.4, 7],
      can: (g, m, D) => !D.axe && (D.cols || []).filter((L) => L.st === 'stand').length >= 2 && !!grip(m, rigOf(m) || {}),
      keys: [[0, {}], [.6, { turn: -1.25, lean: .2, sq: .28, bend: .05, hr: [-1.8, 3.0, -.9], hl: [.9, 3.0, 1.3], hat: .3, hatR: -2.7 }], [.95, { turn: -1.4, lean: .24, sq: .32, bend: 0, hr: [-1.8, 3.1, -1.1], hl: [.9, 3.1, 1.3], hat: .3, hatR: -2.9 }], [1.12, { turn: 1.2, lean: -.2, sq: .26, bend: .5, hr: [.9, 2.4, 1.7], hl: [1.7, 2.6, -.5], hat: 0, hatR: 1.2 }, 'hit'],
        [1.5, { turn: .8, bend: .3, sq: .18, hr: [.4, 2.0, 1.4], hl: [1.5, 2.2, .2] }], [2.0, { bend: -.32, nod: -.4, sq: .05, hr: [-1.7, 4.0, .5], hl: [1.7, 4.0, .5] }], [3.4, { bend: -.28, nod: -.35, sq: .08, lean: .08, hr: [-1.6, 3.8, .7], hl: [1.6, 3.9, .7] }], [3.7, { bend: .1, turn: -.3, sq: .12, hr: [-1.0, 3.9, 1.4], hl: [1.2, 2.2, .9] }], [5.0, { bend: .1, turn: -.3, sq: .12, hr: [-1.0, 3.9, 1.4], hl: [1.2, 2.2, .9] }], [5.25, { bend: -.2, turn: -.9, lean: .16, sq: .22, hr: [-1.7, 3.2, -.5], hl: [.9, 2.8, 1.0], hat: .8, hatR: -2.2 }, 'out'], [5.8, {}], [7.4, {}]],
      hits: [],
      tick(g, m, D, mv, dt, t0) {
        const p = g.player, a = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw);
        if (t0 < 1.06 && D.t >= 1.06 && !throwAxe(g, m, D)) { endMove(g, m, .3); return; }
        if (D.t > 1.3) { m.yaw += clamp(a, -1.8 * dt, 1.8 * dt); m.targetYaw = m.yaw; }
        if (D.axe && D.axe.st !== 'home' && D.t > 3.6) D.t = 3.6; else if (D.axe && D.t > 5) D.t = 5;
        if (!D.axe && D.t > 5.8) endMove(g, m, .4);
      }
    }
  };
  const LEAP = { crouch: { sq: .42, bend: .45, hr: [-1.4, 1.6, -.4], hl: [1.3, 1.6, .3], hat: -.2, hatR: -2.6 }, rise: { sq: -.08, bend: -.2, hr: [-.4, 4.9, .2], hat: 2.2, tg: 1 }, fall: { sq: .1, bend: .15, hr: [-.35, 5.0, -.1], hat: 2.7, tg: 1 }, land: { sq: .5, bend: 1.0, hr: [-.1, 1.0, 1.9], hat: -.75, tg: 1 } };
  const POSES = {
    get roar() { const w = Math.sin(performance.now() * .012); return { bend: -.36, nod: -.5, sq: .06, lean: w * .05, hr: [-1.6, 4.3 + w * .15, .4], hl: [1.7, 3.9, .5], hat: 1.2, hatR: -.8 }; },
    plunge: { bend: 1.0, sq: .46, hr: [-.1, 1.0, 1.9], hat: -.75, tg: 1 },
    parried: { bend: -.45, nod: -.3, turn: -.5, lean: .2, sq: .12, hr: [-1.9, 4.2, -.5], hl: [1.7, 3.2, .2], hat: 1.3, hatR: -2.4 },
    down: { bend: -.1, hl: [2.0, 3.2, .3], hr: [-2.0, 3.1, .2], hat: 0, hatR: -1.5 }
  };
  const air = (s) => ({ bend: -.32 + .14 * Math.sin(s * 5), lean: .2 * Math.sin(s * 3.1), nod: -.3, hl: [1.8, 3.4 + .6 * Math.sin(s * 9), .6], hr: [-1.8, 3.3 + .6 * Math.cos(s * 8), .6], hat: .5 * Math.sin(s * 6), hatR: -1.2 });
  const reel = (s) => ({ bend: .5 + .1 * Math.sin(s * 2.3), sq: .24, lean: .2 * Math.sin(s * 1.9), turn: .14 * Math.sin(s * 1.3), nod: .4, hl: [1.0, 1.5, 1.1], hr: [-1.1, 1.4, 1.2], hat: -.85, hatR: -.2 });
  const clearAll = (g, D) => {
    if (D.axe) catchAxe(g, D.m, D); D.m._axeOut = false; for (const L of D.cols || []) L.g.parent?.remove(L.g); for (const F of D.fangs || []) F.mesh.parent?.remove(F.mesh); D.cols = []; D.fangs = [];
    if (tm) { tm.visible = false; tm.parent?.remove(tm); } if (g.worldObstacles) g.worldObstacles = g.worldObstacles.filter((o) => !o._brute); g.obstacleGridDirty = true;
  };
  window.CR_DUEL.add('monster_puglin_chieftain', { order: ['combo','chop','spin','rush','pounce'], moves: GRONK, leap: LEAP, poses: POSES, special: 'whirl', drop: .8, bodyR: .42, lair: true, arena: 13.6, tint: 0xb9bca8, dirt: 0x55564e, pose, air, reel, grow: growCols, warm: warmFor('gronk'), tick: tickCols, clear: clearAll });

  // ================================================================ SKULLCRUSHER: the fangs and the horns
  function addFang(g, D, x, z, delay, lead) {
    const K = stoneKit(), i = stats.fangs++, mesh = addMesh(g, new THREE.Mesh(K.fangs[i % 3], K.sand)), F = { mesh, x, z, t: -delay, st: 'rise', ob: addOb(g, x, z, .8), h: .78 + (i * 37 % 7) * .05, yaw: lead + (i * 53 % 9 - 4) * .12, hit: false }; mesh.visible = false; mesh.scale.setScalar(F.h); mesh.rotation.set(0, F.yaw - 1.5708, 0); (D.fangs = D.fangs || []).push(F); return F;
  }
  function shatter(g, F, hard) { if (F.st === 'dead') return; F.st = 'dead'; F.t = 0; F.mesh.visible = false; block(g, F.ob, false); rubble(g, F.x, F.z, hard ? 18 : 9, hard ? 6 : 3.4, 0x66482f, 1); g.spawnDustBillow?.(F.x, F.z, hard ? 5 : 2, 1.7); sfx(g, 'rock_crumble', F, hard ? .8 : 1.1, hard ? 1 : .5); if (hard) shake(g, .5); }
  function tickFangs(g, m, D, dt) {
    const p = g.player, busy = D.mv?.id === 'fangs';
    for (const F of D.fangs || []) {
      F.t += dt; const M = F.mesh, gy = gyOf(g, F.x, F.z);
      if (F.st === 'rise') {
        if (F.t < 0) continue; const u = clamp(F.t / .2, 0, 1), e = 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;
        if (!M.visible) { M.visible = true; g.spawnDustBillow?.(F.x, F.z, 2, 1.5); rubble(g, F.x, F.z, 6, 4, 0x5c4230); sfx(g, 'rock_crumble', F, 1.2, .5); shake(g, .2); if (!m.dead && !p.dead && p.pos.y < 1.8 && dist(p.pos, F) < 1.35 && !D.fangHit) { D.fangHit = true; g.bossHit(m, 1.15, 'Stone Fangs'); } }
        M.position.set(F.x, gy - 3.2 * F.h * (1 - e), F.z); if (u >= 1) { F.st = 'stand'; F.t = 0; block(g, F.ob, dist(p.pos, F) > 1.3); }
      } else if (F.st === 'stand') {
        if (F.ob.x > 9e5 && dist(p.pos, F) > 1.4) block(g, F.ob, true);
        const w = D.gored === F ? .05 * Math.sin(F.t * 23) * Math.max(0, Math.sin(F.t * 2.6)) : 0; M.rotation.z = w; M.position.set(F.x, gy - 3.4 * F.h * fold(g, F, dt), F.z);
        if (F.brief && F.t > .35 && D.gored !== F) { shatter(g, F, false); continue; }
        if (!busy && D.gored !== F && F.t > (F.keep || (F.keep = 1.2 + Math.random() * 1.2))) { F.st = 'sink'; F.t = 0; block(g, F.ob, false); g.spawnDustBillow?.(F.x, F.z, 1, 1.2); }
      } else if (F.st === 'sink') { M.position.y = gy - 3.6 * F.h * sm(F.t / .9); if (F.t > .95) { F.st = 'dead'; M.visible = false; } }
    }
    if (D.gored && (m.dead || m.cc?.st || !(m.staggerTimer > .05))) { shatter(g, D.gored, true); D.gored = null; }           // torn loose
    if (D.fangs?.length && D.fangs.every((F) => F.st === 'dead')) { for (const F of D.fangs) F.mesh.parent?.remove(F.mesh); D.fangs = []; g.worldObstacles = (g.worldObstacles || []).filter((o) => !o._brute); g.obstacleGridDirty = true; }
  }
  const SWING = { bend: .1, sq: .2 };
  const HORNS = { bend: 1.02, sq: .2, nod: .62, hr: [-1.7, 1.9, -.7], hl: [1.7, 1.9, -.7], hat: -.15, hatR: -2.8 };
  const SKULL = {
    // the maul in both hands, wide left, wide right, then down
    combo: {
      range: [0, 6.2], w: 3, lock: .5, dur: 3.15, lunge: [[.52, .74, 1.7], [1.1, 1.32, 1.5], [1.86, 2.08, 1.2]],
      keys: [[0, {}], [.46, { ...SWING, turn: -1.15, lean: .12, hr: [-1.4, 2.6, -.3], hat: .15, hatR: -2.4, tg: .85 }], [.6, { ...SWING, turn: -1.3, lean: .14, sq: .24, hr: [-1.4, 2.7, -.5], hat: .2, hatR: -2.6, tg: .85 }], [.78, { turn: 1.1, lean: -.14, bend: .4, sq: .28, hr: [.7, 2.0, 1.6], hat: -.1, hatR: 1.3, tg: .85 }, 'hit'], [1.1, { turn: 1.35, lean: -.16, bend: .2, sq: .22, hr: [1.0, 2.6, .7], hat: .25, hatR: 2.5, tg: .6 }],
        [1.34, { turn: -1.05, lean: .14, bend: .42, sq: .28, hr: [-1.5, 2.0, 1.3], hat: -.1, hatR: -1.4, tg: .85 }, 'hit'], [1.7, { bend: -.35, sq: -.06, nod: -.2, hr: [-.35, 4.9, 0], ...OVER }], [1.9, { bend: -.45, sq: -.1, nod: -.25, hr: [-.35, 5.1, -.3], hat: 2.7, tg: 1 }], [2.08, { bend: .95, sq: .42, hr: [-.1, 1.2, 1.9], hat: -.6, tg: 1 }, 'hit'], [2.55, { bend: .9, sq: .4, hr: [-.1, 1.15, 1.85], hat: -.6, tg: 1 }], [3.15, {}]],
      hits: [{ t: .72, shape: 'arc', r: 5.9, arc: 2.6, mult: .85, parry: true, top: 2.6 }, { t: 1.28, shape: 'arc', r: 5.9, arc: 2.6, mult: .85, parry: true, top: 2.6 }, { t: 2.06, shape: 'circle', at: 3.2, r: 2.9, mult: 1.1, parry: true, top: 2.2 }], stuck: [2.14, 2.8]
    },
    // the ground rolls away from the blow; the maul stays buried
    slam: {
      range: [0, 9], w: 2.3, lock: 1.08, dur: 3.5, stuck: [1.35, 2.95], mark: { at: 3.1, r: 3.6, t: 1.3 }, lunge: [[1.08, 1.28, 1.6]],
      keys: [[0, {}], [.55, { bend: -.3, sq: .12, hr: [-.4, 4.7, .3], ...OVER }], [1.1, { bend: -.55, sq: -.12, nod: -.35, hr: [-.35, 5.3, -.4], hat: 2.95, tg: 1 }], [1.28, { bend: 1.12, sq: .48, hr: [-.1, 1.0, 2.0], hat: -.72, tg: 1 }, 'hit'], [1.6, { bend: 1.08, sq: .46, hr: [-.1, .95, 1.95], hat: -.72, tg: 1 }],
        [1.95, { bend: .6, sq: .24, lean: .16, hr: [-.1, 1.35, 1.7], hat: -.66, tg: 1 }], [2.2, { bend: 1.0, sq: .42, hr: [-.1, 1.0, 1.95], hat: -.72, tg: 1 }], [2.55, { bend: .5, sq: .2, lean: -.18, nod: -.25, hr: [-.1, 1.4, 1.65], hat: -.64, tg: 1 }], [2.85, { bend: .95, sq: .4, hr: [-.1, 1.0, 1.9], hat: -.72, tg: 1 }], [3.05, { bend: -.35, hr: [-.6, 3.3, .8], hat: 1.0, tg: .7 }, 'out'], [3.5, {}]],
      hits: [{ t: 1.27, shape: 'circle', at: 3.1, r: 3.5, mult: 1.4, top: 1.4, quake: 1 }],
      onHit(g, m, D, mv, h) { wave(g, m, D, _d.set(m.pos.x + Math.sin(m.yaw) * h.at, 0, m.pos.z + Math.cos(m.yaw) * h.at), 11); }
    },
    // the skull helm, up from below
    gore: {
      range: [0, 4.4], w: 1.7, lock: .4, dur: 1.75, lunge: [[.42, .62, 2.2]],
      keys: [[0, {}], [.4, { bend: .85, sq: .34, nod: .5, hr: [-1.6, 1.8, -.6], hl: [1.6, 1.8, -.6], hat: -.2, hatR: -2.7 }], [.62, { bend: -.35, sq: -.08, nod: -.7, hr: [-1.7, 2.2, -.8], hl: [1.7, 2.2, -.8], hat: -.3, hatR: -2.7 }, 'hit'], [.95, { bend: -.4, sq: -.05, nod: -.6, hr: [-1.7, 2.3, -.7], hl: [1.7, 2.3, -.7], hat: -.3, hatR: -2.6 }], [1.75, {}]],
      hits: [{ t: .56, shape: 'arc', r: 4.1, arc: 1.9, mult: .95, parry: true, top: 2.8 }], stuck: [.75, 1.4]
    },
    bull: {
      range: [6, 40], w: 2.2, lock: .72, dur: 2.9, stuck: [1.85, 2.6],
      keys: [[0, {}], [.4, { ...HORNS, sq: .32 }], [.75, { ...HORNS, sq: .36, bend: 1.1 }], [.9, HORNS], [1.65, HORNS], [1.85, { bend: .1, sq: .36, lean: .2, nod: -.2, hr: [-1.6, 1.7, 1.0], hl: [1.8, 2.8, .3], hat: -.7, hatR: -.5 }], [2.3, { bend: .5, sq: .28, nod: .2, hr: [-1.2, 1.5, 1.3], hl: [1.0, 1.7, 1.2], hat: -.8 }], [2.9, {}]],
      hits: [{ t: 99, shape: 'circle', at: 1, r: 2.8, mult: 1.15, parry: true, top: 2.4, glint: true }], tick: rushTick(.78, 1.72, 15, 0x5c4230)
    },
    pounce: { range: [6.5, 40], w: 1.9, leap: [{ from: .55, to: 1.4, high: 4.6, hero: true }], dur: 2.45, land: { r: 3.7, mult: 1.3, wave: 11.5 } },
    fangs: {
      range: [0, 40], w: 0, lock: .75, dur: 99, stuck: [1.35, 2.2], can: (g, m, D) => !(D.fangs || []).length,
      keys: [[0, {}], [.55, { bend: -.3, sq: .1, hr: [-.4, 4.8, .2], ...OVER }], [1.05, { bend: -.55, sq: -.12, nod: -.35, hr: [-.35, 5.3, -.4], hat: 2.95, tg: 1 }], [1.22, { bend: 1.12, sq: .48, hr: [-.1, 1.0, 2.0], hat: -.72, tg: 1 }, 'hit'], [1.75, { bend: 1.0, sq: .44, hr: [-.1, 1.0, 1.95], hat: -.72, tg: 1 }], [2.1, { bend: -.1, hr: [-1.4, 2.6, .4], hl: [1.5, 2.6, .4], hat: .4, hatR: -2.2 }, 'out'], [2.45, { ...HORNS, sq: .3 }], [99, HORNS]],
      hits: [{ t: 1.2, shape: 'circle', at: 3.1, r: 2.6, mult: 1, top: 1.4, quake: 1 }],
      begin(g, m, D, mv) { D.fangHit = false; mv.pass = 0; mv.ct = -1; },
      tick(g, m, D, mv, dt, t0, P) {
        const p = g.player, t = D.t;
        if (t0 < .75 && t >= .75) { mv.dir = m.yaw; mv.rays = [0, .52, -.52]; for (const a of mv.rays) g.spawnBossTelegraph?.('line', { x: m.pos.x + Math.sin(mv.dir + a) * 2.4, z: m.pos.z + Math.cos(mv.dir + a) * 2.4, yaw: mv.dir + a, width: 2.2, length: T.fangGap * T.fangs + .8 }, .5, 0xff4a3c, null); }
        if (t0 < 1.2 && t >= 1.2) { g.cameraKick?.(m.pos, 2); shake(g, .6); for (const a of mv.rays) for (let i = 0; i < T.fangs; i++) { const r = 3.5 + i * T.fangGap, y = mv.dir + a, x = m.pos.x + Math.sin(y) * r, z = m.pos.z + Math.cos(y) * r; if (dist({ x, z }, D.c) < 16.5) { const F = addFang(g, D, x, z, .05 + r * .045, y); F.brief = !a; } } if (!g._hornTold) { g._hornTold = true; g.showLootToast?.('Keep a stone fang between you: let him charge into it'); } }
        if (t < 2.45) return;
        // three charges, each marked on the ground first
        if (mv.ct < 0) { mv.ct = 0; mv.go = false; mv.hit = false; mv.pass++; stats.charges++; }
        mv.ct += dt; const c = mv.ct, WAIT = .95 - .12 * D.phase, RUN = 1.15; P.nod += .12 * Math.sin(c * 9) * (c < WAIT ? 1 : 0);
        if (c < WAIT - .32) { const a = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw); m.yaw += clamp(a, -5 * dt, 5 * dt); m.targetYaw = m.yaw; if (Math.sin(c * 13) > .6 && !mv.paw) { mv.paw = true; g.spawnDustBillow?.(m.pos.x, m.pos.z, 1, 1.1); sfx(g, 'fs_impact_low', m.pos, 1.5, .3); } else if (Math.sin(c * 13) < 0) mv.paw = false; return; }
        if (!mv.go) { mv.go = true; mv.dir = m.yaw; g.spawnBossTelegraph?.('line', { x: m.pos.x, z: m.pos.z, yaw: mv.dir, width: 2.6, length: 15 }, .34, 0xff4a3c, null); }
        if (c < WAIT) return;
        const u = (c - WAIT) / RUN, v = T.charge * (u < .8 ? 1 : 1 - sm((u - .8) / .2)); m.yaw = m.targetYaw = mv.dir; const fx = Math.sin(mv.dir), fz = Math.cos(mv.dir); m.pos.x += fx * v * dt; m.pos.z += fz * v * dt; D.moving = true;
        if ((mv.puff = (mv.puff || 0) - dt) < 0) { mv.puff = .13; shake(g, .14); sfx(g, 'fs_impact_low', m.pos, 1.25, .35); g.spawnDustBillow?.(m.pos.x, m.pos.z, 1, 1.4); rubble(g, m.pos.x, m.pos.z, 3, 2, 0x5c4230, .1); }
        for (const F of D.fangs || []) if (F.st === 'stand') { const dx = F.x - m.pos.x, dz = F.z - m.pos.z, s = dx * fx + dz * fz; if (s > 0 && s < 2.5 && Math.abs(dx * fz - dz * fx) < 1.25) {        // horns first into the stone
          stats.gored++; F.fold = 0; D.gored = F; m.pos.x = F.x - fx * 2.15; m.pos.z = F.z - fz * 2.15; rubble(g, F.x, F.z, 14, 5, 0x66482f, 1.6); smack(g, m, D); return; } }
        if (!mv.hit && !p.dead && p.pos.y < 2.2 && dist(p.pos, { x: m.pos.x + fx, z: m.pos.z + fz }) < 2) { mv.hit = true; g.bossHit(m, 1.35, 'Bull Rush'); g.cameraKick?.(m.pos, 1.8); }
        if (u >= 1 || dist(m.pos, D.c) > 13.9 && u > .25) { if (mv.pass >= T.passes || !(D.fangs || []).some((F) => F.st === 'stand')) endMove(g, m, .9); else mv.ct = -1; }
      }
    }
  };
  let stuckHorns = false;
  const hornReel = (s) => stuckHorns ? { bend: 1.0 + .1 * Math.sin(s * 9) * Math.max(0, Math.sin(s * 2.6)), sq: .22, nod: .55, lean: .1 * Math.sin(s * 7), hl: [1.15, 2.0, 1.75], hr: [-1.15, 1.7, 1.2], hat: -.9, hatR: -.6 } : reel(s);
  window.CR_DUEL.add('qm/tm_warchief', { order: ['combo','slam','gore','bull','pounce'], moves: SKULL, leap: LEAP, poses: POSES, special: 'fangs', drop: .8, bodyR: .42, lair: true, arena: 14.5, tint: 0xe0b888, dirt: 0x6a4c34, pose, air, reel: hornReel, grow() {}, warm: warmFor('skull'), tick(g, m, D, dt) { stuckHorns = !!D.gored; tickFangs(g, m, D, dt); }, clear: clearAll });

  window.CR_BRUTES.lib = { gyOf, shake, rubble, addMesh, addOb, block, fold, smack, rigOf, pose, trailMesh, hideTrail() { if (tm) { tm.visible = false; tm.parent?.remove(tm); } }, rushTick, LEAP, POSES, air, reel };

  // the axe on its way back can be struck out of the air
  const useSkill = GP.useSkill;
  GP.useSkill = function (slot, ai, actor) {
    const p = this.player, c0 = p?.cooldowns?.[slot] || 0, r = useSkill.apply(this, arguments);
    if (ai || (actor && actor !== p) || !p || !((p.cooldowns?.[slot] || 0) > c0 + .01)) return r;
    for (const m of this.monsters) { const D = active(m), A = D && D.axe; if (!A || A.st !== 'home' || A.tame) continue; if (dist(A.pos, p.pos) < (/ranger|arcanist/.test(p.classId) ? T.swatFar : T.swat)) swatAxe(this, m, D); }
    return r;
  };
})();
