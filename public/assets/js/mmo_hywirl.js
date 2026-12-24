/* =============================================================================
 * CHRONO-RIFT  -  HYWIRL, THE STORM SOVEREIGN  (Frostpeak's world boss)
 *
 * Twenty-two metres of serpent on a frozen lake. Nothing about him stands still, so the fight is about where his
 * body is going to be.
 *
 *  - FANG   his neck draws back and glints. Dodge it and his jaws stay in the ice; parry it and they drop at your feet.
 *  - COIL   he runs a ring round you and pulls it tight. Break the glowing ice on the coil and all of him goes slack:
 *           the longest opening of the fight. Or leap out over his back.
 *  - WAKE   he dives through the ice, hunts underneath and breaks out below you, twenty-two metres in one arc.
 *  - SCYTHE his whole body swings round. Jump it.
 * The body is not animated: every joint is placed on the path the one before it took.   Tuning: CR_HYWIRL.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_TITAN || !window.CR_RIFT || !CR_RIFT.ice) return;
  const { V, clamp, sm, wrap, dist, lerp, sfx, ground, shake, say, mark, burst, glint, open, openTick, phaseUp, strike, measure, bind, point, finish } = CR_TITAN.lib;
  const T = {
    room: 27, stand: 10.5, speed: 7, turn: 1.7, lie: .9, rise: 6.6, neck: 7,
    stuck: 4.4, parried: 6, slack: 8.5, openMax: 15, roam: 2.6, headTop: 5.2, headK: 9, bodyK: 4, headFar: .62, slam: .03, death: 9.6,
    coilR: 4.1, coilHits: 9, coilT: 5.2, swim: 21,
    cam: { zoom: 14.5, pitch: .27, fov: 56 }, camOpen: { zoom: 12.4, pitch: .22, fov: 54 }, camWide: { zoom: 18.5, pitch: .4, fov: 57 }, camCoil: { zoom: 14.5, pitch: .92, fov: 54 }
  };
  const stats = { fangs: 0, coils: 0, broken: 0, leapt: 0, squeezed: 0, breaches: 0 }; window.CR_HYWIRL = { T, stats };
  const SP = ['Head', 'Spine_9', 'Spine_8', 'Spine_7', 'Spine_6', 'Spine_5', 'Spine_4', 'Spine_3', 'Spine_2', 'Spine_1', 'Spine_0', 'Tail_1', 'Tail_2', 'Tail_3', 'Tail_4', 'Tail_5', 'Tail_6', 'Tail_7', 'Tail_8', 'Tail_9'], N = SP.length;
  const UP = V(0, 1, 0), _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0);
  const _m4 = new THREE.Matrix4();
  const gy = () => 0, high = ground, fwd = (y) => ({ x: Math.sin(y), z: Math.cos(y) });

  // ================================================================ the body
  function rig(g, m, F) {
    if (F.ready) return true; if (!m.glbNode || !m.meshRoot) return false; const names = { Root: [0, 0, 1], Head: [0, 0, 1] };
    for (let i = 0; i < 9; i++) { names['Spine_' + i] = 'Spine_' + (i + 1); names['Tail_' + i] = 'Tail_' + (i + 1); } names.Spine_9 = 'Head'; names.Tail_9 = [0, .1, -1];
    m.meshRoot.updateMatrixWorld(true); const W = F.W = measure(m, names); if (!W) return false;
    F.len = [0]; F.sum = [0]; for (let i = 1; i < N; i++) { const l = W.b[SP[i]].at.distanceTo(W.b[SP[i - 1]].at); F.len.push(l); F.sum.push(F.sum[i - 1] + l); }
    F.pts = SP.map(() => V(0, 0, 0)); F.show = SP.map(() => V(0, 0, 0)); F.from = SP.map(() => V(0, 0, 0)); F.blend = 1; F.neckL = F.sum[T.neck]; F.head = V(0, 0, 0); F.want = V(0, 0, 0); F.dir = V(0, 0, 1); F.wantDir = V(0, 0, 1); F.rate = 5; F.gone = 0; F.clock = 0; F.kick = 0;
    m.meshRoot.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
    finish(m, { deep: 0x5b7391, rim: 0xb8e4f5, scale: 6, bump: .5, contrast: 1.95, rough: -.2, mix: .8, rimK: .22, sat: .5 });
    F.lead = V(m.pos.x, 0, m.pos.z); F.yaw = m.yaw || 0; F.run = 0; F.trail = []; F.mode = 'neck'; const f = fwd(F.yaw);
    for (let i = 0; i < 90; i++) { const s = i * .35, w = Math.sin(s * .42) * 1.5; F.trail.push(V(m.pos.x - f.x * s + f.z * w, gy(g, m.pos.x, m.pos.z) + lie(s), m.pos.z - f.z * s - f.x * w)); }
    F.head.set(m.pos.x + f.x * 3, gy(g, m.pos.x, m.pos.z) + T.rise, m.pos.z + f.z * 3); F.want.copy(F.head); layout(g, m, F); F.show.forEach((q, i) => q.copy(F.pts[i])); F.ready = true; return true;
  }
  const lie = (run) => T.lie + 1.5 * Math.max(0, Math.sin(run * .46)) ** 2;                    // the arches of his back stay where he laid them
  function push(F, x, y, z) { const q = F.trail[0], d = q ? Math.hypot(q.x - x, q.y - y, q.z - z) : 9; if (d < .3) return; const n = q ? Math.min(12, Math.floor(d / .5)) : 0, a = q && q.clone(); for (let i = 1; i <= n; i++) F.trail.unshift(V(lerp(a.x, x, i / (n + 1)), lerp(a.y, y, i / (n + 1)), lerp(a.z, z, i / (n + 1)))); F.trail.unshift(V(x, y, z)); if (F.trail.length > 130) F.trail.length = 130; }
  function along(F, s, x, y, z, out) {                                   // the point s metres back from (x, y, z) on the trail
    let px = x, py = y, pz = z, left = s; for (const q of F.trail) { const d = Math.hypot(q.x - px, q.y - py, q.z - pz); if (d >= left && d > 1e-5) { const k = left / d; return out.set(px + (q.x - px) * k, py + (q.y - py) * k, pz + (q.z - pz) * k); } left -= d; px = q.x; py = q.y; pz = q.z; }
    return out.set(px, py, pz);
  }
  const BZ = Array.from({ length: 25 }, () => V(0, 0, 0));
  function neck(g, F, c, h) {                                            // from the chest to the head, exactly as long as his neck
    const L = F.neckL, H = F.head, dx = H.x - c.x, dy = H.y - c.y, dz = H.z - c.z, d = Math.hypot(dx, dy, dz), mx = L * .975; if (d > mx) H.set(c.x + dx / d * mx, c.y + dy / d * mx, c.z + dz / d * mx);
    const up = clamp((H.y - c.y) / 5, 0, 1) * clamp(1.6 - d / L, .2, 1); let lo = 0, hi = 9, len = 0;
    for (let it = 0; it < 9; it++) {
      const k = (lo + hi) / 2, bx = c.x + h.x * (1.2 + k * .55 * up), by = c.y + .3 + k * .5 * (1 - up), bz = c.z + h.z * (1.2 + k * .55 * up), ex = H.x - F.dir.x * (1.3 + k * .75 * up) - h.x * k * .2 * up, ey = H.y - F.dir.y * 1.3 + k * (.42 * up + .5 * (1 - up)), ez = H.z - F.dir.z * (1.3 + k * .75 * up) - h.z * k * .2 * up; len = 0;
      for (let i = 0; i <= 24; i++) { const u = i / 24, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u; BZ[i].set(A * c.x + B * bx + C * ex + D * H.x, A * c.y + B * by + C * ey + D * H.y, A * c.z + B * bz + C * ez + D * H.z); if (i) len += BZ[i].distanceTo(BZ[i - 1]); }
      if (len < L) lo = k; else hi = k;
    }
    let j = T.neck, s = 0, need = 0; F.pts[j].copy(c); const K = len / L; for (let i = 1; i <= 24 && j > 0; i++) { const d = BZ[i].distanceTo(BZ[i - 1]); while (j > 0 && s + d >= (need + F.len[j]) * K - 1e-4) { const w = clamp(((need + F.len[j]) * K - s) / (d || 1), 0, 1); need += F.len[j]; j--; F.pts[j].lerpVectors(BZ[i - 1], BZ[i], w); } s += d; } F.pts[0].copy(H);
  }
  function layout(g, m, F) {
    if (F.mode === 'neck') {
      const y = gy(g, F.lead.x, F.lead.z) + lie(F.run); _c.set(F.lead.x, y, F.lead.z); neck(g, F, _c, fwd(F.yaw)); for (let i = T.neck + 1; i < N; i++) along(F, F.sum[i] - F.neckL, _c.x, _c.y, _c.z, F.pts[i]);
      if (F.spin != null) for (let i = T.neck + 1; i < N; i++) { const r = F.sum[i] - F.neckL, a = F.spin0 + F.spin * 6.2832 - (1 - Math.min(1, F.spin * 4)) * 0 - r * .055 * Math.sin(Math.min(1, F.spin) * Math.PI); F.pts[i].set(_c.x + Math.sin(a) * r, gy(g, _c.x + Math.sin(a) * r, _c.z + Math.cos(a) * r) + .8, _c.z + Math.cos(a) * r).lerp(along(F, r, _c.x, _c.y, _c.z, _d), F.spinK); }
    } else for (let i = 0; i < N; i++) along(F, F.sum[i], F.head.x, F.head.y, F.head.z, F.pts[i]);
  }
  function swap(F, mode, t = .45) {
    if (F.mode === mode) return; F.show.forEach((q, i) => F.from[i].copy(q)); F.blend = 0; F.blendT = t;
    if (mode === 'train') { for (let i = T.neck; i > 0; i--) F.trail.unshift(F.pts[i].clone()); F.head.copy(F.pts[0]); } else { const c = F.pts[T.neck]; let s = F.neckL, k = 0, px = F.head.x, py = F.head.y, pz = F.head.z; for (; k < F.trail.length; k++) { const q = F.trail[k], d = Math.hypot(q.x - px, q.y - py, q.z - pz); if (d > s) break; s -= d; px = q.x; py = q.y; pz = q.z; } F.trail.splice(0, k); F.lead.set(c.x, 0, c.z); F.yaw = Math.atan2(F.pts[T.neck - 1].x - F.pts[T.neck + 1].x, F.pts[T.neck - 1].z - F.pts[T.neck + 1].z); F.run = 0; F.want.copy(F.head); }
    F.mode = mode;
  }
  function pose(g, m, F, dt) {
    const W = F.W, k = 1 - Math.exp(-dt * F.rate); if (F.mode === 'neck') F.head.lerp(F.want, k); F.dir.lerp(F.wantDir, 1 - Math.exp(-dt * F.rate * 1.3)).normalize(); layout(g, m, F);
    F.blend = Math.min(1, F.blend + dt / (F.blendT || .45)); const e = sm(F.blend); F.show.forEach((q, i) => { if (e < 1) q.lerpVectors(F.from[i], F.pts[i], e); else q.copy(F.pts[i]); });
    if (F.kick > .01) { F.kick *= Math.exp(-dt * 7); for (let i = 0; i < N; i++) F.show[i].y += Math.sin(F.clock * 38 - i * .9) * .16 * F.kick; }
    if (F.gone) for (const q of F.show) q.y -= F.gone;
    bind(W); const M = m.meshRoot; M.rotation.set(0, 0, 0); M.updateMatrixWorld(true); const R = W.b.Root.b, o = F.show[10]; _a.copy(o); R.parent.worldToLocal(_a); R.position.copy(_a); R.updateMatrix(); R.matrixWorld.multiplyMatrices(R.parent.matrixWorld, R.matrix);
    const dir = (a, b) => _b.subVectors(b, a).normalize(); point(W, 'Root', dir(F.show[11], F.show[9]), UP);
    { const c = W.b.Spine_0.b; c.updateMatrix(); _c.setFromMatrixPosition(_m4.multiplyMatrices(R.matrixWorld, c.matrix)); _a.copy(o).multiplyScalar(2).sub(_c); R.parent.worldToLocal(_a); R.position.copy(_a); R.updateMatrix(); R.matrixWorld.multiplyMatrices(R.parent.matrixWorld, R.matrix); }   // his spine starts above the root bone
    for (let i = 10; i >= 1; i--) point(W, SP[i], dir(F.show[i], F.show[i - 1]), UP); _b.copy(F.dir); if (F.mode === 'train') _b.subVectors(F.show[0], F.show[1]).normalize(); point(W, 'Head', _b, UP);
    point(W, 'Tail_0', dir(F.show[10], F.show[11]), UP); for (let i = 11; i < N - 1; i++) point(W, SP[i], dir(F.show[i], F.show[i + 1]), UP); point(W, 'Tail_9', dir(F.show[N - 2], F.show[N - 1]), UP);
    F.eye.copy(F.show[0]); if (F.gone > 1 || F.eye.y < -1) F.eye.y = 1; F.eye.y += high(g, F.eye.x, F.eye.z);
    if (F.knots) F.knots.forEach((K) => { const q = F.show[K.i]; K.s = Math.min(1, K.s + dt * 2.4); K.o.position.copy(q); K.o.position.y += .55 + high(g, q.x, q.z); K.o.scale.setScalar(.85 * sm(K.s)); });
  }

  // ================================================================ getting about
  function keep(F, x, z, pad) { const A = F.arena(), c = A ? A.c : F.lead, d = Math.hypot(x - c.x, z - c.z), mx = T.room - pad; return d > mx ? [c.x + (x - c.x) * mx / d, c.z + (z - c.z) * mx / d] : [x, z]; }
  function crawl(g, m, F, dt, yaw, v) {
    const w = Math.sin(F.run * .42) * .62, e = wrap(yaw + w - F.yaw); F.yaw += clamp(e, -T.turn * dt, T.turn * dt); F.v = lerp(F.v || 0, v, Math.min(1, dt * 3)); const f = fwd(F.yaw), s = F.v * dt; F.run += s;
    const [x, z] = keep(F, F.lead.x + f.x * s, F.lead.z + f.z * s, 5); F.lead.set(x, 0, z); push(F, x, gy(g, x, z) + lie(F.run), z);
    if (F.v > 3 && (F.dust = (F.dust || 0) - dt) < 0) { F.dust = .09; const q = F.pts[8 + (Math.random() * 9 | 0)]; g.spawnDebrisBurst?.(q.x, q.z, 2, 1.6, 0xe6f0f6, { rim: .8, spread: .6, startY: .1, up: 2.6, scale: .3, life: .7 }); }
  }
  function back(g, F, x, z, want, dt) {                                 // like any snake, along the way he came
    const d = Math.hypot(F.lead.x - x, F.lead.z - z); if (d >= want || F.trail.length < 60) return; let s = Math.min(want - d, dt * 11); F.v = 0; F.run -= s; const q = along(F, s, F.lead.x, lie(F.run), F.lead.z, _d); while (F.trail.length > 50) { const t = F.trail[0], l = Math.hypot(t.x - F.lead.x, t.z - F.lead.z); if (l > s) break; s -= l; F.lead.x = t.x; F.lead.z = t.z; F.trail.shift(); } F.lead.x = q.x; F.lead.z = q.z;
  }
  const settle = (F, dt) => { let s = 0, p = F.trail[0]; if (!p) return; const k = 1 - Math.exp(-dt * 3.2); for (const q of F.trail) { s += Math.hypot(q.x - p.x, q.z - p.z); p = q; q.y += (T.lie + 1.2 * Math.max(0, Math.sin((F.run - s) * .46)) ** 2 - q.y) * k; } };
  function watch(g, m, F, up = 0, back = 0) {                             // head up over the chest, looking at the hero
    const p = g.player.pos, c = F.lead, a = Math.atan2(p.x - c.x, p.z - c.z), y = gy(g, c.x, c.z), s = Math.sin(F.clock * 1.15) * .7, r = 3.1 - back; F.want.set(c.x + Math.sin(a) * r + Math.cos(a) * s, y + T.rise + up + Math.sin(F.clock * .9) * .3, c.z + Math.cos(a) * r - Math.sin(a) * s);
    F.wantDir.set(p.x - F.head.x, gy(g, p.x, p.z) + 1.4 + p.y - F.head.y, p.z - F.head.z).normalize(); F.wantDir.y = Math.max(-.62, F.wantDir.y); F.wantDir.normalize();
  }
  const face = (g, F) => Math.atan2(g.player.pos.x - F.lead.x, g.player.pos.z - F.lead.z);
  const hole = (g, F, x, z, r = 2.5) => { const A = F.arena(); if (A) A.ice.hole(x, z, r); burstIce(g, x, z, 1.2); };
  function burstIce(g, x, z, k) { burst(g, D, x, z, k); CR_RIFT.slabs?.(g, x, z, Math.round(7 * k), 1.6 * k, 5 * k); g.vfxSparks?.(V(x, gy(g, x, z) + .4, z), Math.round(26 * k), { cols: [0xf2fbff, 0xa8dcf0], speed: [3, 11], life: [.4, 1.1], grav: 10, width: .05 }); sfx(g, 'rock_crumble', 1.35, .9); sfx(g, 'ice_freeze', .75, .6); }
  function knots(g, F, on) {
    if (on && !F.knots) { const P = window.CR_RUINS && CR_RUINS.piece; F.knots = [9, 12, 15, 18].map((i) => { const o = P ? P(g, 'ice1', 0x9fe4ff) : new THREE.Object3D(); o.rotation.y = i * 1.7; g.scene.add(o); return { i, o, s: 0 }; }); }
    else if (!on && F.knots) { for (const K of F.knots) { g.scene.remove(K.o); K.o.traverse?.((q) => { if (q.isInstancedMesh) q.dispose?.(); }); } F.knots = null; }
  }

  const S = {
    wait(g, m, F, dt) { F.view = null; swap(F, 'neck'); F.rate = 2.4; const h = m.homePos || F.lead, d = dist(F.lead, h), a = d > 9 ? Math.atan2(h.x - F.lead.x, h.z - F.lead.z) : F.yaw + .5; crawl(g, m, F, dt, a, d > 9 ? 4 : 2.1); const f = fwd(F.yaw), y = gy(g, F.lead.x, F.lead.z); F.want.set(F.lead.x + f.x * 4.2, y + 5.2 + Math.sin(F.clock * .8) * .4, F.lead.z + f.z * 4.2); F.wantDir.set(f.x, -.12, f.z).normalize(); },
    roar(g, m, F, dt) {
      if (!F.a) { F.a = 1; F.view = null; sfx(g, 'dragon_roar_fierce', 1.12, .95); } F.v = 0; F.rate = 7; const k = sm(F.t / .4) * (1 - sm((F.t - 1.3) / .4)), c = F.lead, a = face(g, F); F.yaw += wrap(a - F.yaw) * Math.min(1, dt * 1.6); watch(g, m, F, 1.6 * k, 1.2 * k); if (F.t > .3) F.head.x += Math.sin(F.clock * 47) * .04 * k; F.wantDir.y += .55 * k; F.wantDir.normalize();
      if (F.t > .45 && F.a === 1) { F.a = 2; shake(g, .5); g.fovPunch?.(4); const A = F.arena(); if (A) A.gust = 1; } if (F.t > 1.7) F.go('stalk');
    },
    stalk(g, m, F, dt) {
      F.view = null; F.rate = 4.5; const p = g.player.pos, d = dist(p, F.lead), a = face(g, F), side = F.side || (F.side = 1); crawl(g, m, F, dt, d > T.stand + 1.5 ? a : a + side * (d < T.stand - 1 ? 2.35 : 1.35), d > T.stand + 4 || d < 7 ? T.speed * 1.5 : T.speed * .8); watch(g, m, F);
      if (phaseUp(g, m, F)) { F.go('roar'); return; } if (F.t > [1.5, 1.2, .9][F.ph] && d < T.stand + 7 || F.t > 4) { F.side = -side; F.next(); }
    },
    // ---- the fang
    fang(g, m, F, dt) {
      const p = g.player, up = [.95, .84, .75][F.ph], hit = up + .15, c = F.lead, a = face(g, F), y = gy(g, c.x, c.z);
      if (!F.a) { F.a = 1; F.mk = null; F.gl = false; stats.fangs++; say(g, m, 'Sovereign Fang', 'Parry the glint, or dodge late', hit); sfx(g, 'dragon_growl', 1.15, .7); }
      if (F.t < up) {
        const d = dist(p.pos, c); if (F.t < up * .55) { F.yaw += clamp(wrap(a - F.yaw), -dt * 3.4, dt * 3.4); if (d > 9.6) crawl(g, m, F, dt, F.yaw, 9); else back(g, F, p.pos.x, p.pos.z, 8.6, dt); } else F.v = 0; const k = sm(F.t / (up * .7)); F.rate = 8; watch(g, m, F, 1.5 * k, 3.4 * k);
        if (!F.mk && F.t >= up * .5) { const r = clamp(d, 6.8, 9.4); F.mk = V(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); mark(g, F.mk.x, F.mk.z, 2.6, hit - F.t); } if (!F.gl && hit - F.t < .34) { F.gl = true; glint(g, F.show[0]); } return;
      }
      F.rate = 24; F.want.set(F.mk.x, gy(g, F.mk.x, F.mk.z) + .75, F.mk.z); F.wantDir.set(F.mk.x - c.x, -5.5, F.mk.z - c.z).normalize();
      if (F.t >= hit) { burstIce(g, F.mk.x, F.mk.z, .9); shake(g, .5); g.cameraKick?.(F.mk, 2.2); F.kick = 1; F.arena()?.ice.crack(F.mk.x, F.mk.z, 3); strike(g, m, F, dist(p.pos, F.mk) < 2.6 && p.pos.y < 2.4, 1.9, 'Sovereign Fang'); if (F.st === 'fang') open(g, m, F, F.mk, T.stuck, 'fang'); }
    },
    open(g, m, F, dt) {
      F.view = null; F.v = 0; if (F.mode === 'neck') back(g, F, F.home.x, F.home.z, 8.4, dt); const over = openTick(g, m, F, dt), y = F.air, H = F.headAt, c = F.lead; F.rate = y ? 13 : 9; const wig = y || F.t < .5 ? 0 : Math.max(0, Math.sin(F.t * 5)) * .25;
      if (F.mode === 'neck') { F.want.set(H.x, H.y + .75 + wig, H.z); _a.set(H.x - c.x, 0, H.z - c.z).normalize(); const l = sm(y / 2.5); F.wantDir.set(_a.x * (1 - .7 * l) , -.35 + 1.1 * l, _a.z * (1 - .7 * l)).normalize(); F.dir.x += Math.sin(F.clock * 9) * .02 * l; }
      if (over) F.go('recover');
    },
    recover(g, m, F, dt) { if (!F.a) { F.a = 1; sfx(g, 'dragon_growl', 1.2, .6); burst(g, D, F.home.x, F.home.z, .6); } F.rate = 5; watch(g, m, F); F.want.x += Math.sin(F.t * 21) * (1 - sm(F.t / .7)) * .8; if (F.t > .75) F.go('stalk'); },
    // ---- the coil: one ring of him round you
    coil(g, m, F, dt) {
      const p = g.player.pos, A = F.arena();
      if (!F.a) { F.a = 1; F.hits = 0; F.over = false; stats.coils++; swap(F, 'train', .3); [F.cx, F.cz] = keep(F, p.x, p.z, 7); F.ang = Math.atan2(F.head.x - F.cx, F.head.z - F.cz); F.rad = Math.max(7, Math.hypot(F.head.x - F.cx, F.head.z - F.cz)); F.y = F.head.y; F.w0 = F.sgn = Math.random() < .5 ? -1 : 1; F.turned = 0; say(g, m, "Serpent's Grip", 'Break the glowing coil, or leap over it', 2.2); sfx(g, 'dragon_growl', 1.05, .8); }
      F.view = T.camCoil; const round = F.turned > 6.6, R = round ? T.coilR - 1.1 * sm(F.b / T.coilT) : 0;
      if (!round) { if (F.turned < 5.4) { [F.cx, F.cz] = keep(F, lerp(F.cx, p.x, Math.min(1, dt * 5)), lerp(F.cz, p.z, Math.min(1, dt * 5)), 7); } F.rad = lerp(F.rad, T.coilR, 1 - Math.exp(-dt * 2.6)); const w = Math.min(4.2, 19 / F.rad); F.ang += F.sgn * w * dt; F.turned += w * dt; }
      else { if (F.a === 1) { F.a = 2; knots(g, F, true); sfx(g, 'ice_freeze', .8, .8); shake(g, .25); } F.b += dt; F.rad = R; F.ang += F.sgn * dt * .5; }
      const x = F.cx + Math.sin(F.ang) * F.rad, z = F.cz + Math.cos(F.ang) * F.rad, hy = gy(g, x, z) + T.lie + (round ? 1.9 : .5); F.y = lerp(F.y, hy, 1 - Math.exp(-dt * 5)); F.head.set(x, F.y, z); push(F, x, round ? gy(g, x, z) + T.lie : F.y, z);
      const inside = Math.hypot(p.x - F.cx, p.z - F.cz) < F.rad + .9;
      if (round && p.y < 1.1) { const d = Math.hypot(p.x - F.cx, p.z - F.cz), mx = F.rad - 1.3; if (d > mx) { p.x = F.cx + (p.x - F.cx) * mx / d; p.z = F.cz + (p.z - F.cz) * mx / d; } }
      if (round && !inside && p.y > 1) { stats.leapt++; knots(g, F, false); g.spawnFloatingText?.(V(p.x, 2.6, p.z), 'SLIPPED FREE', '#d6f2ff', 20); out(g, m, F); return; }
      if (F.b > T.coilT) { stats.squeezed++; F.struck = false; strike(g, m, F, inside, 2.4, "Serpent's Grip"); shake(g, .7); g.cameraKick?.(p, 3); knots(g, F, false); out(g, m, F); return; }
      if (F.b > T.coilT - 1.1 && !F.wrn) { F.wrn = true; mark(g, F.cx, F.cz, 3.6, 1.1); sfx(g, 'dragon_growl', 1.4, .9); } if (F.b < .2) F.wrn = false;
      if (F.hits >= T.coilHits) {                                          // the ice goes, and all of him with it
        stats.broken++; for (const K of F.knots || []) { const q = F.show[K.i]; burstIce(g, q.x, q.z, .55); } knots(g, F, false); g.epicCallout?.('COIL BROKEN', '#a8e8ff'); sfx(g, 'dragon_roar_flyby', 1.2, .9); shake(g, .8); g.cameraKick?.(p, 3.4); F.kick = 2.2; swap(F, 'neck', .8);
        // the ring is thrown open: he lands stretched out, his head at your feet
        const A1 = A ? A.c : p, a = Math.atan2(A1.x - p.x, A1.z - p.z) + .25, sx = Math.sin(a), sz = Math.cos(a); F.home.set(p.x + sx * 1.6, 0, p.z + sz * 1.6); F.lead.set(p.x + sx * 10, 0, p.z + sz * 10); F.yaw = a + Math.PI; F.run = 0; F.trail.length = 0;
        for (let i = 0; i < 60; i++) { const s = i * .4, w = Math.sin(s * .5) * 2.4, [x, z] = keep(F, F.lead.x + sx * s * .75 + sz * w, F.lead.z + sz * s * .75 - sx * w, 2); F.trail.push(V(x, T.lie, z)); }
        open(g, m, F, F.home, T.slack, 'slack');
      }
    },
    // ---- through the ice, under you, and out
    wake(g, m, F, dt) {
      const p = g.player.pos, y0 = gy(g, F.head.x, F.head.z), n = 2 + (F.ph > 0) + (F.ph > 1); F.view = T.camWide;
      if (!F.a) { F.a = 1; F.n = 0; swap(F, 'train', .3); const f = fwd(F.yaw); F.p0 = F.head.clone(); [F.qx, F.qz] = keep(F, F.head.x + f.x * 7, F.head.z + f.z * 7, 3); F.b = 0; say(g, m, 'Sovereign Wake', 'Watch the ice. Move when it lights', 1.4); sfx(g, 'dragon_growl', 1.1, .8); }
      F.b += dt; const leap = (x0, z0, h0, x1, z1, top, D1, end) => { const u = clamp(F.b / D1, 0, 1), k = 4 * u * (1 - u); F.head.set(lerp(x0, x1, u), lerp(h0, end, u) + k * top, lerp(z0, z1, u)); push(F, F.head.x, F.head.y, F.head.z); return u; };
      if (F.a === 1) { const g1 = gy(g, F.qx, F.qz), u = leap(F.p0.x, F.p0.z, F.p0.y, F.qx, F.qz, 2.2, .62, g1 - 2.4); if (u > .72 && !F.in) { F.in = true; hole(g, F, F.qx, F.qz, 2.3); shake(g, .5); } if (u >= 1) { F.a = 2; F.b = 0; F.in = false; F.mk = null; } }
      else if (F.a === 2) {                                                // under the ice: only the wake shows
        const under = 1.5 - .15 * F.ph + (F.n ? 0 : .2), tx = p.x + (g.player.vel?.x || 0) * .25, tz = p.z + (g.player.vel?.z || 0) * .25; if (!F.mk) { const sa = F.clock * 2.6, dx = tx + Math.sin(sa) * 7 - F.head.x, dz = tz + Math.cos(sa) * 7 - F.head.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, T.swim * dt); F.head.x += dx / d * s; F.head.z += dz / d * s; } F.head.y = lerp(F.head.y, -3.9, Math.min(1, dt * 6)); push(F, F.head.x, F.head.y, F.head.z);
        if ((F.puff = (F.puff || 0) - dt) < 0) { F.puff = .06; g.spawnDebrisBurst?.(F.head.x, F.head.z, 3, 2, 0xe6f0f6, { rim: .7, spread: .5, startY: .05, up: 3.2, scale: .34, life: .6 }); if (Math.random() < .3) F.arena()?.ice.crack(F.head.x, F.head.z, 1.9); shake(g, .08); }
        if (!F.mk && F.b > under) { const [x, z] = keep(F, tx, tz, 3); F.mk = V(x, 0, z); F.mt = F.b + .72; mark(g, x, z, 3, .72); sfx(g, 'rock_crumble', .7, .6); }
        if (F.mk) { const k = 1 - Math.exp(-dt * 6); F.head.x = lerp(F.head.x, F.mk.x, k); F.head.z = lerp(F.head.z, F.mk.z, k); if (F.b >= F.mt) {
          stats.breaches++; F.n++; F.a = 3; F.b = 0; F.struck = false; hole(g, F, F.mk.x, F.mk.z, 2.7); shake(g, .7); g.cameraKick?.(F.mk, 3); sfx(g, 'dragon_roar_flyby', 1.15, .9); strike(g, m, F, dist(p, F.mk) < 3 && p.y < 5, 2, 'Sovereign Wake'); const A = F.arena(), a = A ? Math.atan2(A.c.x - F.mk.x, A.c.z - F.mk.z) + (Math.random() - .5) * 1.1 : Math.random() * 6.28; [F.qx, F.qz] = keep(F, F.mk.x + Math.sin(a) * 15, F.mk.z + Math.cos(a) * 15, 4); F.p0.set(F.mk.x, gy(g, F.mk.x, F.mk.z) - 2.5, F.mk.z); F.last1 = F.n >= n; } }
      } else if (F.a === 3) {                                              // the arc
        const g1 = gy(g, F.qx, F.qz), u = leap(F.p0.x, F.p0.z, F.p0.y, F.qx, F.qz, 9.5, 1.25, F.last1 ? g1 + T.lie : g1 - 2.6); if (u > .9 && !F.in) { F.in = true; if (F.last1) { burst(g, D, F.qx, F.qz, 1.3); shake(g, .6); F.arena()?.ice.crack(F.qx, F.qz, 4); sfx(g, 'fs_impact_low', .8, .9); } else hole(g, F, F.qx, F.qz, 2.3); F.struck = false; strike(g, m, F, dist(p, { x: F.qx, z: F.qz }) < 2.6 && p.y < 2, 1.4, 'Sovereign Wake'); }
        if (u >= 1) { F.in = false; F.b = 0; F.mk = null; if (F.last1) { F.a = 4; F.hd = Math.atan2(F.qx - F.p0.x, F.qz - F.p0.z); } else F.a = 2; }
      } else out(g, m, F, dt);
    },
    // ---- out: he slides until all of him is back on the ice, then his head comes up
    out(g, m, F, dt) { slide(g, m, F, dt); },
    // ---- the scythe: everything behind his chest comes round
    scythe(g, m, F, dt) {
      const p = g.player.pos, wind = .85, run = .95, c = F.lead; F.v = 0; F.rate = 6; F.view = T.camWide;
      if (!F.a) { F.a = 1; F.spin = 0; F.spinK = 1; const q = F.pts[N - 1]; F.spin0 = Math.atan2(q.x - c.x, q.z - c.z); F.dirS = wrap(face(g, F) - F.spin0) > 0 ? 1 : -1; say(g, m, 'Frozen Scythe', 'Jump his body', wind + .3); sfx(g, 'dragon_growl', .95, .8); g.spawnBossTelegraph?.('circle', { x: c.x, z: c.z, radius: 13.5 }, wind, 0xff3b2c, null); }
      watch(g, m, F, -1.8, 0); if (F.t < wind) { const k = sm(F.t / wind); F.spin = -.10 * k * F.dirS; F.spinK = 1 - k; return; }
      const u = clamp((F.t - wind) / run, 0, 1), e = u * u * (3 - 2 * u), was = F.spin; F.spin = F.dirS * (-.1 + 1.1 * e); F.spinK = 0; if (u < 1 && (F.puff = (F.puff || 0) - dt) < 0) { F.puff = .03; const r = 5 + Math.random() * 9, a = F.spin0 + F.spin * 6.2832; g.spawnDebrisBurst?.(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 3, 4, 0xe6f0f6, { rim: .6, spread: .6, startY: .1, up: 3.6, scale: .4, life: .8 }); } if (F.a === 1) { F.a = 2; sfx(g, 'fs_swing_heavy', .6, 1); shake(g, .35); }
      const d = dist(p, c), a = Math.atan2(p.x - c.x, p.z - c.z), swept = Math.abs(F.spin - was) * 6.2832 + .22, off = Math.abs(wrap(a - (F.spin0 + (F.spin + was) * 3.1416))); if (u < 1 && d < 13.6 && d > 1.6 && off < swept && p.y < .9) strike(g, m, F, true, 1.6, 'Frozen Scythe');
      if (F.t > wind + run + .12) { F.trail.length = 0; for (let i = N - 1; i > T.neck; i--) { const q = F.pts[i]; push(F, q.x, q.y, q.z); } F.spin = null; F.go('stalk'); }
    },
    // ---- hail lances: ice comes up along three lines
    lances(g, m, F, dt) {
      const p = g.player.pos, c = F.lead, W = .95; F.v = 0; F.rate = 6; watch(g, m, F, F.t < W ? 1.2 : -1.4, F.t < W ? 1.8 : -.6); const A = F.arena();
      if (!F.a) { F.a = 1; F.L = []; const a = face(g, F), n = 3 + (F.ph > 0 ? 2 : 0); for (let i = 0; i < n; i++) { const y = a + (i - (n - 1) / 2) * .36; F.L.push(y); g.spawnBossTelegraph?.('line', { x: c.x + Math.sin(y) * 2, z: c.z + Math.cos(y) * 2, yaw: y, width: 2.1, length: 20 }, W, 0xff3b2c, null); } say(g, m, 'Hail Lances', 'Stand between the lines', W); sfx(g, 'ice_freeze', .7, .8); }
      if (F.t > W && F.a === 1) { F.a = 2; F.k = 0; shake(g, .3); sfx(g, 'dragon_growl', 1.3, .8); }
      if (F.a === 2) { const r = 2 + (F.t - W) * 34; while (F.k * 1.9 + 2.6 < Math.min(r, 21)) { const s = F.k++ * 1.9 + 2.6; for (const y of F.L) { const x = c.x + Math.sin(y) * s, z = c.z + Math.cos(y) * s; A?.lance(g, x, z, y, .5 + s * .022); if (F.k % 2) g.spawnDebrisBurst?.(x, z, 3, 3, 0xe6f0f6, { up: 5, scale: .36, spread: .5, startY: .1, life: .8 }); const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < 1.9 && p.y < 1.5) strike(g, m, F, true, 1.5, 'Hail Lances'); } if (F.k % 3 === 0) sfx(g, 'rock_crumble', 1.5 + Math.random() * .3, .4); } if (F.t > W + 1.05) F.go('stalk'); }
    }
  };
  function out(g, m, F) { F.hd = Math.atan2(F.head.x - F.show[1].x, F.head.z - F.show[1].z); F.go('out'); }
  function slide(g, m, F, dt) {
    const p = g.player.pos, A = F.arena(), c = A ? A.c : F.lead, y = gy(g, F.head.x, F.head.z); F.view = T.camWide; const off = dist(F.head, c) > T.room - 9 ? Math.atan2(c.x - F.head.x, c.z - F.head.z) : F.hd + Math.sin(F.t * 3) * .5; F.hd += clamp(wrap(off - F.hd), -dt * 2.2, dt * 2.2); const v = 13 * (1 - .55 * sm(F.t / 1.5)); F.head.x += Math.sin(F.hd) * v * dt; F.head.z += Math.cos(F.hd) * v * dt; F.head.y = lerp(F.head.y, y + T.lie, Math.min(1, dt * 7)); push(F, F.head.x, F.head.y, F.head.z);
    if (F.t > 1.35 || F.a === 9) { swap(F, 'neck', .7); F.want.copy(F.head); F.go('stalk'); }
  }
  S.wake2 = S.wake;

  const D = CR_TITAN.add({
    zone: 'frostpeak', slot: 'worldBoss', model: 'giant/hywirl', T, S, dirt: 0xe3edf3, rock: 0x7fa9bd, light: 0xbfeaff, rig, pose,
    ORDER: [['fang','scythe','fang','coil','lances'], ['wake','fang','lances','coil','scythe','fang'], ['wake','coil','fang','scythe','lances','wake','fang']],
    step(g, m, F, dt) { F.clock += dt; if (F.st !== 'wake' && F.st !== 'coil') settle(F, dt); if (F.mode === 'train') { const q = F.pts[T.neck]; m.pos.set(q.x, 0, q.z); } else m.pos.set(F.lead.x, 0, F.lead.z); m.yaw = Math.atan2(g.player.pos.x - m.pos.x, g.player.pos.z - m.pos.z); },
    target(g, m, F) { const p = g.player.pos; let b = null, bd = 1e9; const lo = F.st === 'coil' ? 2 : T.neck - 1, hi = F.st === 'coil' ? N - 1 : T.neck + 4; for (let i = lo; i <= hi; i++) { const q = F.show[i], d = dist(q, p); if (q.y - gy(g, q.x, q.z) < 3 && q.y > gy(g, q.x, q.z) - .5 && d < bd) { bd = d; b = q; } } return b || F.lead; },
    solid(g, m, F) {                                                       // the coil and the low parts of him are solid; the arches can be run under
      if (F.st === 'scythe' || F.st === 'wake') return; const p = g.player; if (p.pos.y > 1.5) return; const r = 1.25;
      for (let i = 1; i < N - 1; i++) { const a = F.show[i], b = F.show[i + 1], h = (a.y + b.y) / 2 - gy(g, a.x, a.z); if (h > 2.3 || h < -.3) continue; const ex = b.x - a.x, ez = b.z - a.z, l = ex * ex + ez * ez || 1, u = clamp(((p.pos.x - a.x) * ex + (p.pos.z - a.z) * ez) / l, 0, 1), dx = p.pos.x - a.x - ex * u, dz = p.pos.z - a.z - ez * u, d = Math.hypot(dx, dz); if (d < r && d > .01) { p.pos.x += dx / d * (r - d) * .6; p.pos.z += dz / d * (r - d) * .6; } }
    },
    onHit(g, m, F, n, heavy) { if (F.st === 'coil' && F.knots) { F.hits += heavy ? 1.6 : 1; F.kick = .8; const q = m._head.pos; g.vfxSparks?.(V(q.x, gy(g, q.x, q.z) + 1.2, q.z), 8, { cols: [0xf2fbff, 0x8fdcff], speed: [3, 9], life: [.2, .6], grav: 9, width: .05 }); sfx(g, 'ice_freeze', 1.3 + F.hits * .05, .35); } else if (F.st === 'open') F.kick = .5; },
    onParry(g, m, F) { if (F.st !== 'fang' || !F.mk) return false; g.epicCallout?.('JAWS TURNED', '#a8e8ff'); sfx(g, 'dragon_growl', 1.4, 1); F.kick = 1.6; open(g, m, F, F.mk, T.parried, 'parry'); return true; },
    onDown(g, m, F, at, hard) { F.arena()?.ice.crack(at.x, at.z, hard ? 4.2 : 2.6); if (hard) burstIce(g, at.x, at.z, .8); F.kick = hard ? 1.8 : .8; },
    stop(g, m, F) { knots(g, F, false); F.spin = null; F.view = null; if (F.ready) swap(F, 'neck'); },
    dying(g, m, F, dt, t) {
      F.clock += dt; if (!F.fell) { F.fell = 1; knots(g, F, false); F.spin = null; swap(F, 'neck', .5); sfx(g, 'dragon_roar_fierce', 1.15, 1); const p = g.player.pos, a = face(g, F); F.fa = a + (Math.random() < .5 ? -1 : 1) * .7; } const c = F.lead, y = gy(g, c.x, c.z), up = sm(t / .6) * (1 - sm((t - 1) / .5)), dn = sm((t - 1) / .7), r = lerp(1.5, 8.4, dn); F.rate = 6;
      F.want.set(c.x + Math.sin(F.fa) * r, y + lerp(T.rise + 2.4 * up, .8, dn), c.z + Math.cos(F.fa) * r); F.wantDir.set(Math.sin(F.fa), lerp(.9 * up, -.12, dn), Math.cos(F.fa)).normalize();
      if (t > 1.65 && F.fell === 1) { F.fell = 2; burstIce(g, F.want.x, F.want.z, 1.4); shake(g, .9); F.arena()?.ice.crack(F.want.x, F.want.z, 5); sfx(g, 'fs_impact_low', .7, 1); } const k = sm((t - 5.2) / 3.8); F.gone = 5 * k; if (k > 0 && k < .95 && (F.puff = (F.puff || 0) - dt) < 0) { F.puff = .12; const q = F.show[Math.random() * N | 0]; g.spawnDebrisBurst?.(q.x, q.z, 5, 2, 0xe6f0f6, { up: 3, scale: .4, spread: .8, startY: .1, life: 1 }); if (Math.random() < .25) F.arena()?.ice.crack(q.x, q.z, 3); }
    },
    build(g, c) {
      const A = { c, ice: CR_RIFT.ice(g, c, T.room + 1.5), L: [], gust: 0 }; g.scene.add(A.ice.o); const P = window.CR_RUINS && CR_RUINS.piece; A.pool = P ? P(g, 'ice0', 0xa8dcf4, 110) : null; if (A.pool) { A.pool.count = 110; for (let i = 0; i < 110; i++) A.pool.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); g.scene.add(A.pool); } A.n = 0;
      A.lance = (g, x, z, yaw, s) => { if (!A.pool) return; A.L.push({ i: A.n++ % 110, x, z, y: high(g, x, z), yaw: Math.random() * 6.28, lx: Math.cos(yaw) * .3, lz: -Math.sin(yaw) * .3, s: s * (.8 + Math.random() * .4), t: 0 }); }; return A;
    },
    unbuild(g, A) { A.ice.dispose(); if (A.pool) { g.scene.remove(A.pool); A.pool.dispose?.(); } },
    arenaTick(g, A, dt) {
      A.ice.tick(dt); if (!A.L.length) return; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
      A.L = A.L.filter((q) => { q.t += dt; const up = Math.min(1, q.t / .09), dn = sm((q.t - 1.5) / .6), k = up * (1 - dn); M.compose(V(q.x, q.y - .1 - dn * 1.2, q.z), Q.setFromEuler(E.set(q.lx, q.yaw, q.lz)), V(q.s * (.6 + .4 * up), Math.max(.001, q.s * k * 1.15), q.s * (.6 + .4 * up))); if (dn >= 1) M.makeScale(0, 0, 0); A.pool.setMatrixAt(q.i, M); return dn < 1; }); A.pool.instanceMatrix.needsUpdate = true;
    }
  });
  if (!D) return;
})();
