/* =============================================================================
 * CHRONO-RIFT  -  THE ABYSSAL LEVIATHAN  (Infernal Expanse's world boss)
 *
 * It cannot bring its head down to you, so you bring it down: every arm it throws sticks in the ground. Cut enough of
 * them and there is nothing left to hold the body up.
 *
 *  - LASH   one arm along a marked line. Dodge it (or parry it: that arm is done at once) and hit it while it is stuck.
 *  - REEL   three arms at once in the last phase.
 *  - SAG    the body comes down on its cut arms. Fight the face from the ground, or press Alt by the limp arm, run up it
 *           and stay in the air at eye level.
 *  - DRAG   an arm swept low across the whole front: jump it.      - DRUM  it rears and drops: jump the wave.
 *  - SPIT   abyss globs on marked circles.                         - CAGE  crystal shuts round you: leave before it bursts.
 * It walks: eight planted feet, never more than three in the air.   Tuning: CR_LEVIATHAN.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_TITAN) return;
  const { V, clamp, sm, wrap, dist, lerp, sfx, ground, shake, say, mark, burst, glint, open, openTick, phaseUp, strike, measure, bind, point, axes, finish, limb, spikes } = CR_TITAN.lib;
  const T = {
    room: 27, stand: 12, speed: 2.6, turn: .85, reach: 13.2, cut: 4, need: [2, 2, 3], stuck: 3.7, sag: 10, eyeH: 4.3, eyeT: 7,
    openMax: 17, roam: 2.8, headTop: 5.2, headK: 9, bodyK: 4, headFar: .62, slam: .03, death: 9.6,
    cam: { zoom: 16.5, pitch: .3, fov: 58 }, camOpen: { zoom: 13, pitch: .24, fov: 55 }, camWide: { zoom: 20, pitch: .42, fov: 58 }, camEye: { zoom: 11, pitch: .2, fov: 56 }
  };
  const stats = { lashes: 0, cuts: 0, sags: 0, climbs: 0, drums: 0, cages: 0 }; window.CR_LEVIATHAN = { T, stats };
  const N = 8, UP = V(0, 1, 0), ICH = [0xb47bff, 0x6a2bd0, 0xe8d0ff], _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(1, 1, 1), _m = new THREE.Matrix4(), _p = V(0, 0, 0);

  // ================================================================ the body
  function rig(g, m, F) {
    if (F.ready) return true; if (!m.glbNode || !m.meshRoot) return false; const names = { Body: [0, 0, 1] };
    for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) names['T' + i + '_' + j] = 'T' + i + '_' + (j + 1); names['T' + i + '_3'] = [0, 0, 1]; }
    m.meshRoot.updateMatrixWorld(true); const W = F.W = measure(m, names); if (!W) return false; const root = W.all.find((b) => b.name === 'Root'); if (!root) return false; F.root = root; root.updateMatrixWorld(true);
    // the last joint points on the way the one before it did
    F.arm = []; for (let i = 0; i < N; i++) {
      const q = [0, 1, 2, 3].map((j) => W.b['T' + i + '_' + j]), d = V(0, 0, 0).subVectors(q[3].at, q[2].at).normalize(), rq = q[3].fix, was = axes(V(0, 0, 1), UP, new THREE.Quaternion()).multiply(rq); q[3].fix = axes(d, UP, new THREE.Quaternion()).invert().multiply(was);
      const out = V(q[3].at.x, 0, q[3].at.z).normalize(), tip = q[3].at.clone().addScaledVector(d, 2.6); tip.y = .5; F.arm.push({ i, at: q[0].at.clone(), j1: q[1].at.clone(), loose: 0, P2: [0, 1, 2, 3].map(() => V(0, 0, 0)), L: [0, q[0].len, q[1].len, q[2].len, 2.6], out, ang: Math.atan2(out.x, out.z), rest: tip, tip: V(0, 0, 0), want: V(0, 0, 0), from: V(0, 0, 0), st: 'plant', t: 0, cut: false, stub: 1, hits: 0, rate: 9, pts: [0, 1, 2, 3, 4].map(() => V(0, 0, 0)), lift: 0 });
    }
    F.body = V(m.pos.x, 0, m.pos.z); F.yaw = m.yaw || 0; F.y = 0; F.wy = 0; F.pit = 0; F.wp = 0; F.rol = 0; F.wr = 0; F.k = 4; F.clock = 0; F.gone = 0; F.v = 0; F.cuts = 0; F.flail = 0;
    for (const A of F.arm) { place(F, A, A.tip); A.want.copy(A.tip); }
    finish(m, { deep: 0x3b3350, rim: 0x9a86d8, scale: 7, bump: .9, contrast: 1.2, rough: -.22, mix: .75, rimK: .2, sat: .66 }); m.meshRoot.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } }); F.ready = true; return true;
  }
  const loc = (F, x, z, out, y = 0) => { const s = Math.sin(F.yaw), c = Math.cos(F.yaw); return out.set(F.body.x + x * c + z * s, y, F.body.z - x * s + z * c); };
  const place = (F, A, out) => loc(F, A.rest.x * .86, A.rest.z * .86, out, .45);
  function pose(g, m, F, dt) {
    const W = F.W, k = 1 - Math.exp(-dt * F.k); F.y = lerp(F.y, F.wy, k); F.pit = lerp(F.pit, F.wp, k); F.rol = lerp(F.rol, F.wr, k); bind(W);
    const M = m.meshRoot; M.rotation.set(0, 0, 0); M.position.set(F.body.x, 0, F.body.z); M.updateMatrixWorld(true); const R = F.root, br = Math.sin(F.clock * 1.4) * .14, lk = Math.max(0, Math.sin(F.clock * 37)) * F.flail * .03;
    // the whole trunk leans about the ground under it
    _q.setFromEuler(_e.set(F.pit + lk, F.yaw, F.rol, 'YXZ')); R.updateMatrix(); _m.multiplyMatrices(R.parent.matrixWorld, R.matrix); const T0 = new THREE.Matrix4().makeTranslation(-F.body.x, 0, -F.body.z), A1 = new THREE.Matrix4().compose(_a.set(F.body.x, F.y + br - F.gone, F.body.z), _q, _s.set(1, 1, 1)); _m.premultiply(T0).premultiply(A1);
    new THREE.Matrix4().copy(R.parent.matrixWorld).invert().multiply(_m).decompose(R.position, R.quaternion, R.scale); R.updateMatrixWorld(true);
    for (const A of F.arm) {
      const a = _a.copy(A.at).applyMatrix4(A1), tip = _b.copy(A.tip); tip.y -= F.gone; const free = A.st !== 'plant' && A.st !== 'stuck', q = clamp((tip.y - 2) / 6, 0, 1);
      const o = loc(F, A.out.x, A.out.z, _c).sub(F.body).normalize(), da = V(o.x * .9 + (tip.x - a.x) * .04, lerp(-.75, .85, q) + (A.cut ? -.15 : 0), o.z * .9 + (tip.z - a.z) * .04).normalize(), dd = free ? V(-o.x * lerp(.7, -.2, q), lerp(.35, .55, q), -o.z * lerp(.7, -.2, q)) : V(-o.x * .75, A.cut ? .12 : .5, -o.z * .75); if (A.aim) dd.copy(A.aim).multiplyScalar(-.9).setY(.35);
      limb(A.pts, A.L, a, da, tip, dd.normalize()); // planted, the shoulder keeps the shape it was sculpted in: only a thrown arm bends there
      A.loose = lerp(A.loose, free && A.i !== 1 && A.i !== 2 && A.i !== 3 ? 1 : 0, 1 - Math.exp(-dt * 9)); if (A.loose < .99) { const j1 = _p2.copy(A.j1).applyMatrix4(A1); da.subVectors(j1, a).normalize(); if (j1.y < 2) da.set(o.x, .1, o.z); else da.y -= .3; tip.copy(A.tip); tip.y -= F.gone; limb(A.P2, A.L2 || (A.L2 = [0, A.L[2], A.L[3], A.L[4]]), j1, da.normalize(), tip, dd); for (let j = 1; j < 5; j++) A.pts[j].lerp(A.P2[j - 1], 1 - A.loose); } if (A.cut || free) for (let j = 2; j < 5; j++) A.pts[j].y += Math.sin(F.clock * (A.cut ? 9 : 4) + j * 1.3 + A.i) * (A.cut ? .12 * F.flail : .18) * (j - 1); for (let j = 1; j < 5; j++) A.pts[j].y = Math.max(A.pts[j].y, .42 - F.gone);
      for (let j = 0; j < 4; j++) point(W, 'T' + A.i + '_' + j, _p2.subVectors(A.pts[j + 1], A.pts[j]).normalize(), UP); A.stub = lerp(A.stub, A.cut ? .05 : 1, 1 - Math.exp(-dt * (A.cut ? 26 : 2.2))); const b3 = W.b['T' + A.i + '_3'].b; b3.scale.multiplyScalar(A.stub); b3.updateMatrix(); b3.matrixWorld.multiplyMatrices(b3.parent.matrixWorld, b3.matrix);
    }
    eye(F, _a); F.eye.copy(_a); F.eye.y += ground(g, _a.x, _a.z);
  }
  const _p2 = V(0, 0, 0), eye = (F, out) => { const z = 4.6, y = 6.2, c = Math.cos(F.pit), s = Math.sin(F.pit); return loc(F, 0, z * c + y * s, out, F.y + y * c - z * s); };

  // ================================================================ walking
  function walk(g, F, dt, turn, v) {
    const e = wrap(turn - F.yaw); F.yaw += clamp(e, -T.turn * dt, T.turn * dt); F.v = lerp(F.v, v, Math.min(1, dt * 2)); const c = F.arena() ? F.arena().c : F.body, s = F.v * dt, x = F.body.x + Math.sin(F.yaw) * s, z = F.body.z + Math.cos(F.yaw) * s, d = Math.hypot(x - c.x, z - c.z), mx = 10; F.body.x = d > mx ? c.x + (x - c.x) * mx / d : x; F.body.z = d > mx ? c.z + (z - c.z) * mx / d : z;
  }
  function feet(g, F, dt) {
    let up = F.arm.filter((A) => A.st === 'step').length;
    for (const A of F.arm) {
      A.t += dt;
      if (A.st === 'plant' && !A.cut) { place(F, A, _a); if (up < 3 && Math.hypot(_a.x - A.tip.x, _a.z - A.tip.z) > 2.2 && !F.arm.some((B) => B.st === 'step' && (Math.abs(B.i - A.i) === 1 || Math.abs(B.i - A.i) === 7))) { up++; A.st = 'step'; A.t = 0; A.from.copy(A.tip); A.want.copy(_a); const f = F.v * .3; A.want.x += Math.sin(F.yaw) * f; A.want.z += Math.cos(F.yaw) * f; } }
      else if (A.st === 'step') { const u = clamp(A.t / .5, 0, 1); A.tip.lerpVectors(A.from, A.want, sm(u)); A.tip.y = .45 + Math.sin(u * Math.PI) * 2.2; if (u >= 1) { A.st = 'plant'; if (F.v > 1 || Math.random() < .3) g.spawnDustBillow?.(A.tip.x, A.tip.z, 1, .9); if (Math.random() < .4) sfx(g, 'fs_impact_low', 1.5 + Math.random() * .3, .2); } }
      else if (A.st === 'go') A.tip.lerp(A.want, 1 - Math.exp(-dt * A.rate));
      else if (A.cut) { A.tip.lerp(_b.copy(A.want).setY(.4), 1 - Math.exp(-dt * 6)); }
    }
  }
  const release = (A) => { if (A.st === 'plant') return; A.st = 'step'; A.t = 0; A.from.copy(A.tip); A.aim = null; };
  const home = (F, A) => { place(F, A, A.want); release(A); };
  function face(g, F) { return Math.atan2(g.player.pos.x - F.body.x, g.player.pos.z - F.body.z); }
  function stance(F, y = 0, p = 0, k = 4) { F.wy = y; F.wp = p; F.wr = 0; F.k = k; }
  const pick = (F, a, skip = []) => { let b = null, bd = 9; for (const A of F.arm) { if (A.cut || skip.includes(A)) continue; const d = Math.abs(wrap(F.yaw + A.ang - a)); if (d < bd) { bd = d; b = A; } } return b; };
  function cut(g, m, F, A, clean) {
    if (A.cut) return; A.cut = true; A.st = 'plant'; A.aim = null; F.cuts++; F.flail = 1; stats.cuts++; const q = A.tip; g.vfxSparks?.(V(q.x, 1, q.z), 44, { cols: ICH, speed: [4, 15], life: [.3, 1], width: .07, grav: 14, jitter: .8 }); g.spawnDebrisBurst?.(q.x, q.z, 16, 9, 0x3d2358, { up: 8, scale: .55, spread: 1.4, startY: .5, life: 1.8 }); g.spawnGroundGouge?.(V(q.x, 0, q.z), { radial: true, width: 5, length: 5, color: 0x8a4dff, surface: 1, dur: 5 });
    sfx(g, 'goo_death', .7, 1); sfx(g, 'mecha_impact', .6, .5); shake(g, .6); g.cameraKick?.(q, 3); g.triggerImpact?.(.7, .07); g.epicCallout?.(clean ? 'ARM TAKEN' : 'ARM CUT', '#d9b8ff'); A.want.set(lerp(q.x, F.body.x, .22), .4, lerp(q.z, F.body.z, .22));
  }
  const S = {
    wait(g, m, F, dt) { F.view = null; stance(F, 0, 0, 2); const c = F.arena() ? F.arena().c : F.body; walk(g, F, dt, F.clock * .12, dist(F.body, c) > 3 ? 1 : .6); for (const A of F.arm) if (A.st === 'stuck' || A.st === 'go') home(F, A); },
    roar(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.view = T.camWide; sfx(g, 'dragon_roar_fierce', .62, 1); F.v = 0; } const k = sm(F.t / .5) * (1 - sm((F.t - 1.6) / .4)); stance(F, 1.6 * k, -.3 * k, 6); F.yaw += clamp(wrap(face(g, F) - F.yaw), -dt, dt); if (F.t > .6 && F.a === 1) { F.a = 2; shake(g, .7); g.fovPunch?.(5); for (const i of [6, 7, 5]) { const A = F.arm[i]; if (!A.cut) { A.st = 'go'; A.rate = 7; loc(F, A.out.x * 8, A.out.z * 8, A.want, 9.5); } } } if (F.t > 1.6 && F.a === 2) { F.a = 3; F.arm.forEach((A) => home(F, A)); } if (F.t > 2) F.go('stalk');
    },
    stalk(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.view = null; for (const A of F.arm) if (A.st === 'stuck' || A.st === 'go') home(F, A); } const p = g.player.pos, d = dist(p, F.body), a = face(g, F); stance(F, Math.abs(F.v) * .06, .04, 4); walk(g, F, dt, a, d > T.stand ? T.speed : d < 8 ? -1.6 : 0);
      if (phaseUp(g, m, F)) { F.go('roar'); return; } if (F.t > [1.2, .95, .7][F.ph] && Math.abs(wrap(a - F.yaw)) < .5 && d < T.reach + 3 || F.t > 4.5) F.next();
    },
    // ---- the lash (and its triple form)
    lash(g, m, F, dt) {
      const p = g.player, up = [1, .9, .82][F.ph], hit = up + .14, n = F.many || 1;
      if (!F.a) { F.a = 1; F.U = []; F.gl = false; F.view = null; stats.lashes++; say(g, m, n > 1 ? 'Abyssal Reel' : 'Abyssal Lash', n > 1 ? 'Find the gap between the arms' : 'Dodge, then cut the stuck arm', hit); sfx(g, 'dragon_growl', .7, .8); for (let i = 0; i < n; i++) { const A = pick(F, face(g, F), F.U.map((q) => q.A)); if (A) F.U.push({ A, off: n > 1 ? (i ? (i % 2 ? .5 : -.5) : 0) : 0 }); } if (!F.U.length) { F.go('stalk'); return; } }
      F.v = 0; const wind = F.t < up; if (F.t < up * .6) F.yaw += clamp(wrap(face(g, F) - F.yaw), -dt * .9, dt * .9); stance(F, wind ? .7 : -.5, wind ? -.12 : .14, 7);
      for (const u of F.U) {
        const A = u.A; if (A.cut) continue; if (!u.line && F.t >= up * .55) { loc(F, A.at.x, A.at.z, _a); const y = Math.atan2(p.pos.x - _a.x, p.pos.z - _a.z) + u.off, r = clamp(Math.hypot(p.pos.x - _a.x, p.pos.z - _a.z) + 1.5, 8.2, 11); u.line = { x: _a.x, z: _a.z, yaw: y, r }; g.spawnBossTelegraph?.('line', { x: _a.x + Math.sin(y) * 2, z: _a.z + Math.cos(y) * 2, yaw: y, width: 2.6, length: r - 1 }, hit - F.t, 0xff3b2c, null); }
        if (wind) { const L = u.line, y = L ? L.yaw : F.yaw + A.ang * .4, k = sm(F.t / (up * .6)); A.st = 'go'; A.rate = 8; loc(F, A.at.x, A.at.z, _a); A.want.set(_a.x + Math.sin(y) * (5 - 3 * k), 5 + 6.5 * k, _a.z + Math.cos(y) * (5 - 3 * k)); A.aim = null; }
        else if (F.a === 1 && u.line) { const L = u.line; A.rate = 30; A.want.set(L.x + Math.sin(L.yaw) * L.r, .45, L.z + Math.cos(L.yaw) * L.r); A.aim = V(Math.sin(L.yaw), 0, Math.cos(L.yaw)); }
      }
      if (!F.gl && hit - F.t < .34) { F.gl = true; glint(g, F.U[0].A.pts[4]); }
      if (F.a === 1 && F.t >= hit) {
        F.a = 2; F.b = 0; for (const u of F.U) { const A = u.A, L = u.line; if (!L || A.cut) continue; A.tip.copy(A.want); A.st = 'stuck'; A.hits = 0; for (let s = 3; s < L.r; s += 3.4) burst(g, D, L.x + Math.sin(L.yaw) * s, L.z + Math.cos(L.yaw) * s, .5); g.spawnGroundGouge?.(V(L.x + Math.sin(L.yaw) * 3, 0, L.z + Math.cos(L.yaw) * 3), { dir: V(Math.sin(L.yaw), 0, Math.cos(L.yaw)), width: 2.6, length: L.r - 2, color: 0xff6a2a, surface: 1, dur: 3.6 }); const dx = p.pos.x - L.x, dz = p.pos.z - L.z, al = dx * Math.sin(L.yaw) + dz * Math.cos(L.yaw), ac = Math.abs(dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)); strike(g, m, F, al > 0 && al < L.r + 1 && ac < 1.5 && p.pos.y < 1.8, 1.9, 'Abyssal Lash'); }
        shake(g, .6); sfx(g, 'fs_impact_low', .7, 1); g.cameraKick?.(F.U[0].A.tip, 2.6);
      }
      if (F.a === 2) { F.b += dt; for (const u of F.U) { const A = u.A; if (A.st === 'stuck' && !A.cut) A.tip.y = .45 + Math.max(0, Math.sin(F.b * 11)) * .1 * (F.b > .5 ? 1 : 0); } if (F.cuts >= T.need[F.ph]) { F.go('sag'); return; } const left = F.U.some((u) => !u.A.cut); if (F.b > T.stuck + (n > 1 ? .8 : 0) || !left && F.b > .5) { F.many = 0; for (const u of F.U) if (!u.A.cut) home(F, u.A); F.go('stalk'); } }
    },
    reel(g, m, F) { F.many = 3; F.go('lash'); },
    // ---- nothing left to stand on
    sag(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.many = 0; stats.sags++; sfx(g, 'dragon_roar_fierce', .55, .9); F.v = 0; for (const A of F.arm) if (A.st === 'go' || A.st === 'stuck') home(F, A); g.epicCallout?.('IT CANNOT STAND', '#d9b8ff'); } F.view = null; const k = clamp(F.t / .75, 0, 1); F.k = 40; F.wy = -3.7 * k * k; F.wp = .2 * k * k; F.wr = Math.sin(F.t * 14) * .05 * (1 - k); F.yaw += clamp(wrap(face(g, F) - F.yaw), -dt * .7, dt * .7);
      if (k >= 1) { eye(F, _a); const h = loc(F, 0, 9.4, V(0, 0, 0)); burst(g, D, h.x, h.z, 1.5); for (const s of [-1, 1]) { loc(F, 5 * s, 5, _b); burst(g, D, _b.x, _b.z, 1); } shake(g, .9); g.cameraKick?.(h, 3.6); sfx(g, 'fs_impact_low', .55, 1); g.spawnGroundGouge?.(h, { radial: true, width: 12, length: 12, color: 0x8a4dff, surface: 1, dur: 5 }); F.ride = null; open(g, m, F, h, T.sag, 'sag'); if (!g._levTold) { g._levTold = true; g.showLootToast?.('Alt by its face: climb and fight at eye level'); } }
    },
    open(g, m, F, dt) {
      if (F.ride) { ride(g, m, F, dt); return; } F.view = F.hang ? T.camEye : null; const over = openTick(g, m, F, dt), y = F.hang ? 0 : F.air, w = F.t < .6 || y ? 0 : Math.max(0, Math.sin(F.t * 4)) * .25; F.k = y ? 11 : 6; F.wy = -3.7 + y * .5 + w; F.wp = .2 - y * .07 - w * .06; F.wr = Math.sin(F.clock * 6) * (y ? .05 : .015); if (F.hang && F.t - F.hangT > T.eyeT) { F.hang = 0; F.openT = F.max; if (m._head.cc) m._head.cc.vy = -2; } if (over) { F.hang = 0; F.go('recover'); }
    },
    recover(g, m, F, dt) { if (!F.a) { F.a = 1; F.view = null; F.cuts = 0; F.flail = 0; sfx(g, 'dragon_growl', .6, 1); const p = g.player, a = face(g, F); if (dist(p.pos, F.body) < 12) { g.vfxGroundRing?.(V(F.body.x, 0, F.body.z), 5, 13, 0x9a6cff, 0xe8d8ff, .5); } for (const A of F.arm) if (A.cut) { A.cut = false; place(F, A, A.want); A.st = 'step'; A.t = 0; A.from.copy(A.tip); } } stance(F, .5 * sm(F.t / .8), -.06, 3.4); F.wr = Math.sin(F.t * 17) * .06 * (1 - sm(F.t / .8)); if (F.t > 1.1) F.go('stalk'); },
    // ---- the drag: one arm round the whole front, low
    drag(g, m, F, dt) {
      const p = g.player.pos, wind = .95, run = 1.05; F.v = 0; F.view = T.camWide;
      if (!F.a) { F.a = 1; F.sg = Math.random() < .5 ? 1 : -1; F.A = F.arm[F.sg > 0 ? 7 : 5]; if (F.A.cut) { F.sg = -F.sg; F.A = F.arm[F.sg > 0 ? 7 : 5]; } if (F.A.cut) { F.go('drum'); return; } say(g, m, 'Undertow', 'Jump the arm', wind + .4); sfx(g, 'dragon_growl', .75, .8); g.spawnBossTelegraph?.('circle', { x: F.body.x, z: F.body.z, radius: T.reach }, wind, 0xff3b2c, null); }
      const A = F.A, u = clamp((F.t - wind) / run, 0, 1), e = u * u * (3 - 2 * u), a = F.sg * lerp(1.75, -1.55, e); A.st = 'go'; loc(F, 0, 0, _a);
      if (F.t < wind) { A.rate = 6; stance(F, .3, -.05, 5); F.wr = -F.sg * .1; const y = F.yaw + F.sg * 1.75; A.want.set(_a.x + Math.sin(y) * 11, 2.2, _a.z + Math.cos(y) * 11); return; }
      A.rate = 26; F.wr = F.sg * .12; const y = F.yaw + a; A.want.set(_a.x + Math.sin(y) * 12.4, .5, _a.z + Math.cos(y) * 12.4); A.aim = null; if (F.a === 1) { F.a = 2; sfx(g, 'fs_swing_heavy', .5, 1); shake(g, .35); F.was = a; }
      if ((F.puff = (F.puff || 0) - dt) < 0 && u < 1) { F.puff = .03; const q = A.pts[3 + (Math.random() * 2 | 0)]; g.spawnDebrisBurst?.(q.x, q.z, 3, 4, 0x2e2628, { up: 4.5, scale: .4, spread: .7, startY: .1, life: .9 }); if (Math.random() < .3) g.spawnDustBillow?.(q.x, q.z, 1, 1.2); }
      const d = dist(p, F.body), off = wrap(Math.atan2(p.x - F.body.x, p.z - F.body.z) - F.yaw), lo = Math.min(F.was, a) - .1, hi = Math.max(F.was, a) + .1; F.was = a; if (u < 1 && d < 13 && d > 4 && off > lo && off < hi && p.y < .9) strike(g, m, F, true, 1.6, 'Undertow'); if (F.t > wind + run + .25) { home(F, A); F.go('stalk'); }
    },
    // ---- the drum
    drum(g, m, F, dt) {
      const p = g.player, W = .95, each = 1.35, n = 1 + F.ph, i = Math.floor(F.t / each), t = F.t - i * each; F.v = 0; F.view = T.camWide;
      if (!F.a) { F.a = 1; F.n = -1; F.rg = []; say(g, m, 'Deep Drum', 'Jump the wave', W); sfx(g, 'dragon_growl', .6, .9); }
      if (i < n) { if (t < W) { const k = sm(t / (W * .8)); stance(F, 2.6 * k, -.36 * k, 9); for (const j of [5, 6, 7]) { const A = F.arm[j]; if (A.cut) continue; A.st = 'go'; A.rate = 8; loc(F, A.out.x * 7.5, A.out.z * 7.5, A.want, 1 + 7.5 * k); } } else if (F.n < i) {
        F.n = i; stats.drums++; stance(F, -1.5, .16, 22); for (const j of [5, 6, 7]) { const A = F.arm[j]; if (A.cut) continue; A.rate = 30; loc(F, A.rest.x * .8, A.rest.z * .8, A.want, .45); } const c = loc(F, 0, 5, V(0, 0, 0)); F.rg.push({ c, r: 3, hit: false }); burst(g, D, c.x, c.z, 1.4); shake(g, .7); g.cameraKick?.(c, 3.2); sfx(g, 'fs_impact_low', .6, 1); g.vfxGroundRing?.(c, 3, 22, 0xb47bff, 0xf0e2ff, 1.25); g.spawnGroundGouge?.(c, { radial: true, width: 11, length: 11, color: 0x8a4dff, surface: 1, dur: 3.4 }); } }
      else { stance(F, 0, .02, 4); if (F.a === 1) { F.a = 2; for (const j of [5, 6, 7]) if (!F.arm[j].cut) home(F, F.arm[j]); } }
      for (const R of F.rg || []) { R.r += dt * 15.2; if (R.r > 22) continue; if (Math.random() < dt * 40) { for (let q = 0; q < 5; q++) { const a = Math.random() * 6.283; g.spawnDebrisBurst?.(R.c.x + Math.sin(a) * R.r, R.c.z + Math.cos(a) * R.r, 1, 2, 0x2e2628, { up: 4.4, scale: .3, spread: .5, startY: .1, life: .7 }); } } if (!R.hit && Math.abs(dist(p.pos, R.c) - R.r) < 1.1 && p.pos.y < .7) { R.hit = true; F.struck = false; strike(g, m, F, true, 1.35, 'Deep Drum'); } }
      if (F.t > n * each + 1) F.go('stalk');
    },
    // ---- globs
    spit(g, m, F, dt) {
      const p = g.player.pos, n = 4 + F.ph * 2, A = F.arena(); F.v = 0; F.yaw += clamp(wrap(face(g, F) - F.yaw), -dt * .8, dt * .8); if (!F.a) { F.a = 1; F.n = 0; say(g, m, 'Abyss Spit', 'Keep moving', .9); sfx(g, 'dragon_growl', .8, .8); }
      const beat = Math.max(0, Math.sin((F.t - .7) / .32 * Math.PI)); stance(F, .4, F.t < .7 ? -.22 : .1 - .2 * beat, 10); if (F.t > .8 + F.n * .32 && F.n < n) { const i = F.n++, v = g.player.vel || { x: 0, z: 0 }, a = Math.random() * 6.28, r = i % 2 ? 2 + Math.random() * 5 : 0; eye(F, _a); A?.glob(g, m, F, _a.clone().setY(_a.y - 1.4), V(p.x + (v.x || 0) * .7 + Math.sin(a) * r, 0, p.z + (v.z || 0) * .7 + Math.cos(a) * r)); sfx(g, 'goo_death', 1.3 + Math.random() * .2, .5); } if (F.t > .8 + n * .32 + .9) F.go('stalk');
    },
    // ---- the cage
    cage(g, m, F, dt) {
      const p = g.player, A = F.arena(), R = 4.7; F.v = 0; stance(F, -.4 + .2 * Math.sin(F.t * 9), .1, 5);
      if (!F.a) { F.a = 1; stats.cages++; F.c = V(p.pos.x, 0, p.pos.z); F.gap = Math.random() * 6.28; F.n = 0; say(g, m, 'Rift Cage', 'Out through the gap', 1.7); sfx(g, 'summon', .7, .7); mark(g, F.c.x, F.c.z, R, 1.75); for (const j of [5, 7]) { const B = F.arm[j]; if (!B.cut) { B.st = 'go'; B.rate = 14; loc(F, B.out.x * 8, B.out.z * 8, B.want, .1); } } }
      while (F.n < 15 && F.t > .12 + F.n * .03) { const a = F.gap + .55 + F.n / 14 * 5.18; A?.sp.add(F.c.x + Math.sin(a) * R, F.c.z + Math.cos(a) * R, a, .62, 1.75, .18); if (F.n % 3 === 0) sfx(g, 'rock_crumble', 1.3, .4); F.n++; } if (F.t < 1.7) { const dx = p.pos.x - F.c.x, dz = p.pos.z - F.c.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), wall = Math.abs(wrap(a - F.gap)) > .5; if (F.t > .3 && wall && p.pos.y < 2 && !(p.dodgeTimer > 0) && d > R - 1 && d < R + .2) { p.pos.x = F.c.x + dx / d * (R - 1); p.pos.z = F.c.z + dz / d * (R - 1); } }
      if (F.t > 1.75 && F.a === 1) { F.a = 2; for (let i = 0; i < 13; i++) { const a = i * 2.4, r = Math.sqrt(i / 13) * (R - .8); A?.sp.add(F.c.x + Math.sin(a) * r, F.c.z + Math.cos(a) * r, a, .7 + Math.random() * .3, .7, .12); } burst(g, D, F.c.x, F.c.z, 1.3); shake(g, .6); g.vfxSparks?.(V(F.c.x, .6, F.c.z), 34, { cols: ICH, speed: [5, 14], life: [.3, .9], grav: 9, width: .06 }); sfx(g, 'mecha_impact', .7, .8); strike(g, m, F, dist(p.pos, F.c) < R - .3 && p.pos.y < 3, 2, 'Rift Cage'); } if (F.t > 2.5) F.go('stalk');
    }
  };
  // up the limp arm to its eyes
  function ride(g, m, F, dt) {
    const p = g.player, R = F.ride; R.t += dt; const u = clamp(R.t / .85, 0, 1), H = m._head; F.view = T.camEye; loc(F, 0, 9.8, _a); loc(F, 0, 8.1, _b); const e = sm(u); p.pos.x = lerp(R.x, _b.x, e); p.pos.z = lerp(R.z, _b.z, e); p.pos.y = lerp(0, T.eyeH + .3, e) + Math.sin(u * Math.PI) * .5; p.vy = 0; p.grounded = false; p.yaw = F.yaw + Math.PI; H.pos.set(_b.x, 0, _b.z); if (H.cc) H.cc = null;
    if ((R.s = (R.s || 0) - dt) < 0) { R.s = .16; sfx(g, 'fs_impact_low', 1.8, .25); g.vfxSparks?.(V(p.pos.x, p.pos.y + .1, p.pos.z), 4, { cols: ICH, speed: [1, 4], life: [.2, .4], width: .04 }); }
    if (u >= 1) { F.ride = null; loc(F, 0, 7.2, _a); H.pos.set(_a.x, 0, _a.z); F.home.set(_a.x, 0, _a.z); g.ccApply(H, 'launch', { vy: 9 }, p); if (H.cc) { H.cc.y = T.eyeH; H.cc.vy = 0; } F.hang = T.eyeH; F.hangT = F.t; p.vy = 1.5; F.flail = 1; sfx(g, 'dragon_roar_fierce', .8, .7); g.epicCallout?.('EYE LEVEL', '#d9b8ff'); }
  }

  const D = CR_TITAN.add({
    zone: 'infernal', slot: 'worldBoss', model: 'giant/leviathan', T, S, dirt: 0x3a3033, rock: 0x241f24, light: 0xb47bff, rig, pose,
    ORDER: [['lash','drag','lash','drum'], ['lash','spit','lash','drum','drag','cage'], ['reel','cage','lash','drag','spit','reel','drum']],
    step(g, m, F, dt) { F.clock += dt; feet(g, F, dt); m.pos.set(F.body.x, 0, F.body.z); m.yaw = F.yaw; },
    target(g, m, F) { const p = g.player.pos; if (F.st === 'lash' && F.a === 2) { let b = null, bd = 1e9; for (const u of F.U) if (!u.A.cut) for (let j = 2; j < 5; j++) { const q = u.A.pts[j], d = dist(q, p); if (d < bd) { bd = d; b = q; } } if (b) return b; } let b = null, bd = 1e9; for (const A of F.arm) { const q = A.tip; if (A.st !== 'plant') continue; const d = dist(q, p); if (d < bd) { bd = d; b = q; } } return b || loc(F, 0, 9, _a); },
    solid(g, m, F) { const p = g.player; if (p.pos.y > 3 || F.ride) return; const d = dist(p.pos, F.body), r = F.st === 'open' || F.st === 'sag' ? 6.6 : 4.8; if (d < r && d > .01) { p.pos.x += (p.pos.x - F.body.x) / d * (r - d) * .5; p.pos.z += (p.pos.z - F.body.z) / d * (r - d) * .5; } },
    onHit(g, m, F, n, heavy) { if (F.st === 'lash' && F.a === 2) { const q = m._head.pos; let A = null, bd = 9; for (const u of F.U) if (!u.A.cut) for (let j = 2; j < 5; j++) { const d = dist(u.A.pts[j], q); if (d < bd) { bd = d; A = u.A; } } if (A) { A.hits += heavy ? 1.7 : 1; g.vfxSparks?.(V(q.x, 1, q.z), 9, { cols: ICH, speed: [3, 9], life: [.2, .6], grav: 11, width: .05 }); if (A.hits >= T.cut) cut(g, m, F, A); } } return 1; },
    onParry(g, m, F) { if (F.st !== 'lash' || F.a !== 1 || !F.U.length) return false; const u = F.U[0]; if (!u.line) return false; F.a = 2; F.b = 0; F.struck = true; for (const q of F.U) { q.A.tip.copy(q.A.want); q.A.st = 'stuck'; q.A.hits = 0; } cut(g, m, F, u.A, true); return true; },
    onDown(g, m, F) { F.flail = 1; }, canClimb(g, m, F) { return F.st === 'open' && !F.ride && !F.hang && F.t > .3 && dist(g.player.pos, F.home) < 5.5; }, climb(g, m, F) { const p = g.player.pos; stats.climbs++; F.ride = { t: 0, x: p.x, z: p.z }; },
    stop(g, m, F) { F.view = null; F.ride = null; F.hang = 0; F.cuts = 0; F.flail = 0; F.many = 0; if (F.arm) for (const A of F.arm) { A.cut = false; if (A.st !== 'plant') home(F, A); } },
    dying(g, m, F, dt, t) {
      F.clock += dt; F.v = 0; if (!F.fell) { F.fell = 1; F.ride = null; F.view = T.camWide; sfx(g, 'dragon_roar_fierce', .5, 1); for (const A of F.arm) { A.aim = null; A.st = 'go'; A.rate = 6; loc(F, A.out.x * 7, A.out.z * 7, A.want, A.i % 2 ? 7 : 2); } } const up = sm(t / .7) * (1 - sm((t - 1.1) / .5)), dn = sm((t - 1.1) / .8); F.k = 7; F.wy = 1.6 * up - 3.6 * dn; F.wp = -.4 * up + .2 * dn; F.wr = .16 * dn; F.flail = 1 - dn * .8;
      if (t > 1.2) for (const A of F.arm) { A.rate = 5; loc(F, A.rest.x * 1.02, A.rest.z * 1.02, A.want, .4); } if (t > 1.8 && F.fell === 1) { F.fell = 2; loc(F, 0, 7, _a); burst(g, D, _a.x, _a.z, 1.8); shake(g, 1); sfx(g, 'fs_impact_low', .5, 1); } for (const A of F.arm) A.tip.lerp(A.want, 1 - Math.exp(-dt * A.rate));
      const k = sm((t - 5) / 4); F.gone = 11 * k; if (k > 0 && k < .95 && (F.puff = (F.puff || 0) - dt) < 0) { F.puff = .1; const a = Math.random() * 6.28, r = 3 + Math.random() * 7; g.vfxSparks?.(V(F.body.x + Math.cos(a) * r, .5, F.body.z + Math.sin(a) * r), 6, { cols: ICH, dir: V(0, 1, 0), cone: .4, speed: [2, 6], life: [.8, 1.8], width: .05, grav: -1, drag: .5 }); g.spawnDustBillow?.(F.body.x + Math.cos(a) * r, F.body.z + Math.sin(a) * r, 1, 1.5); }
    },
    build(g, c) {
      const A = { c, sp: spikes(g, 'rift0', 0x7a40e0, 64), G: [] }, geo = new THREE.IcosahedronGeometry(.62, 2), mat = new THREE.MeshStandardMaterial({ color: 0x150c1e, roughness: .1, metalness: .2, emissive: 0x5a1fd0, emissiveIntensity: .1 }); mat.userData.noTerrain = true; A.geo = geo; A.mat = mat;
      for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(geo, mat); o.userData.noTerrain = true; o.castShadow = true; o.visible = false; g.scene.add(o); A.G.push({ o, t: -1 }); }
      A.glob = (g, m, F, from, to) => { const q = A.G.find((x) => x.t < 0); if (!q) return; Object.assign(q, { t: 0, from, to, m, F }); mark(g, to.x, to.z, 2.2, 1.05); }; return A;
    },
    unbuild(g, A) { A.sp.dispose(); for (const q of A.G) g.scene.remove(q.o); A.geo.dispose(); A.mat.dispose(); },
    arenaTick(g, A, dt) {
      A.sp.tick(dt); for (const q of A.G) { if (q.t < 0) continue; q.t += dt; const u = q.t / 1.05, o = q.o; if (u >= 1) { q.t = -1; o.visible = false; burst(g, D, q.to.x, q.to.z, .55); g.vfxSparks?.(V(q.to.x, .5, q.to.z), 22, { cols: ICH, speed: [3, 10], life: [.3, .8], grav: 11, width: .06 }); g.spawnGroundGouge?.(q.to, { radial: true, width: 4, length: 4, color: 0x8a4dff, surface: 1, dur: 2.6 }); sfx(g, 'goo_death', .9, .6); q.F.struck = false; if (!q.m.dead) strike(g, q.m, q.F, dist(g.player.pos, q.to) < 2.2 && g.player.pos.y < 2.2, 1.2, 'Abyss Spit'); continue; }
        o.visible = true; const x = lerp(q.from.x, q.to.x, u), z = lerp(q.from.z, q.to.z, u); o.position.set(x, lerp(q.from.y, .4, u) + 5.5 * 4 * u * (1 - u) + ground(g, x, z), z); const s = 1 + Math.sin(q.t * 24) * .12; o.scale.set(s, 2 - s, s); if (Math.random() < dt * 30) g.vfxSparks?.(V(x, o.position.y - ground(g, x, z), z), 1, { cols: ICH, speed: [0, 1.5], life: [.3, .6], width: .06, grav: 3 }); }
    }
  });
})();
