/* =============================================================================
 * Chrono-Rift — IGNAROTH, the stand on the beach
 *
 *  Replaces the middle of mmo_bossopen.js (landing -> wing break). ?wyrm=old plays the previous one.
 *
 *   • HEAD     the thing you fight is his head, not his belly. A bite that misses buries it in the sand:
 *              it can be cut, launched, juggled and slammed like any other enemy, and the neck follows it.
 *              Between bites the near claw is the target.
 *   • BODY     nobody can stand under him. He keeps his distance and squares up to the hero.
 *   • SKELETON on top of the authored clips: planted feet that really step, a chest that drops and lunges,
 *              a neck that reaches for a point, a tail and wings that follow the turn.
 *   • ARENA    his landing breaks basalt out of the sand along the back of the fight.
 *   • CAMERA   low, behind the hero's shoulder, hero and head in one frame.
 *  Tuning: window.CR_WYRM.T (live in the console).
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !ChronoRiftCoOpGame.prototype.opStand) return;
  if (new URLSearchParams(location.search).get('wyrm') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const T = {
    gauge: .74,                           // share of his health that breaks the stand
    headK: 1, clawK: .45, rangedK: 1.55, slamBonus: .07, half: .5,
    cap: 76, touchCap: 30,
    stand: 13.2, near: 11.2, far: 16, walk: 4.6, back: 2.6, turn: .95,
    arena: [19, 9.6],
    body: { z0:-9, z1:5.6, r:4.9 },
    stuck: 4.2, stuckMax: 9, thrown: 6.2, thrownMax: 11, throwBonus: .08, headTop: 4.6, headRoam: 2.6,
    order: ['bite','slam','bite','sweep','dive','bite','slam','bite','sweep','bite','dive'],
    cam: { zoom:14.6, pitch:.215, fov:56, yaw:.5 },
    jawClear: .8, gape: .68, ankle: 1.15, sink: .05, stepAt: 1.35, stepTime: .36, stepLift: 1.15
  };
  const stats = window.CR_WYRM = { T, bites:0, hits:0, launches:0, slams:0, steps:0 };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const UP = V(0, 1, 0);
  const _a = V(0,0,0), _b = V(0,0,0), _c = V(0,0,0), _d = V(0,0,0), _s = V(1,1,1);
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const UI = () => window.CR_OP_UI || {};
  const banner = (t, s, k, c) => window.CR_OP_BANNER ? window.CR_OP_BANNER(t, s, k, c) : undefined;

  const orig = {};
  for (const k of ['opStand','opCamera','updateMMOWorld','updateEntityPose','applyDamageToMonster','ccApply','renderFrame','opForceFinish','updateBossOpening']) orig[k] = GP[k];

  // ================================================================ skeleton
  const NECK = ['Spine_0','Spine_1','Spine_2','Head_0','Head_1','Head_2'].map((n) => 'tripo' + n);
  const TAIL = [0,1,2,3,4,5].map((n) => 'tripoTail_' + n);
  // three joints that bend, then the ankle that has to stay where it stands
  const LEGS = [['bone_14','bone_15','bone_16','bone_17'],['bone_26','bone_27','bone_28','bone_29'],['bone_1','bone_2','bone_3','bone_4'],['bone_43','bone_44','bone_45','bone_46']];
  const JAW = V(-.03467, .08140, -.00648);           // between the teeth, in Head_2's space (mmo_storylive.js)

  // what he acts with, on top of where the fight puts him; every value is asked for again each frame and lets go by itself
  const XK = ['jaw', 'span', 'high', 'back', 'down', 'arms', 'lash', 'heat'];
  const kick = (W, d, p = 0, r = 0, l = 0) => { const v = W && W.kv; if (v) { v.d += d; v.p += p; v.r += r; v.l += l; } };

  function rigOf(m) {
    if (m._wr) return m._wr;
    const root = m.glbNode; if (!root) return null;
    const get = (n) => root.getObjectByName(n);
    const W = { root: get('tripoRoot'), neck: NECK.map(get), tail: TAIL.map(get), legs: LEGS.map((l) => l.map(get)), wings: [get('bone_31'), get('R_bone_31')], elbows: [get('bone_33'), get('R_bone_33')] };
    if (!W.root || W.neck.concat(W.tail, ...W.legs, W.wings).some((b) => !b)) return null;
    W.touched = [W.root, ...W.neck, ...W.tail, ...W.legs.flat(), ...W.wings, ...W.elbows].filter(Boolean);
    W.keep = W.touched.map(() => new THREE.Quaternion()); W.rootPos = V(0,0,0); W.saved = false;
    W.feet = LEGS.map(() => ({ p: V(0,0,0), from: V(0,0,0), to: V(0,0,0), t: -1, idle: 0, set: false }));
    // what the fight drives; every value eases to its goal, nothing snaps
    W.cur = { drop: 0, lunge: 0, pitch: 0, roll: 0, flare: 0, neck: 0, ik: 0, front: 1, nod: 0, wide: 0 };
    W.want = Object.assign({}, W.cur); W.rate = 7;
    W.target = V(0,0,0); W.aim = V(0,0,0); W.hasAim = false; W.jaw = V(0,0,0); W.jolt = V(0,0,0); W.joltV = V(0,0,0);
    W.jawB = get('bone_23'); W.jawX = V(1, 0, 0);
    root.traverse((o) => { if (o.isSkinnedMesh) { const i = o.skeleton.bones.indexOf(W.neck[5]); if (i >= 0) W.jawX.set(1, 0, 0).transformDirection(o.skeleton.boneInverses[i]); } });   // side to side, as his skull sees it
    W.x = {}; W.xw = {}; W.xv = {}; W.xr = 9; for (const k of XK) W.x[k] = W.xw[k] = W.xv[k] = 0;
    W.k = { d: 0, p: 0, r: 0, l: 0 }; W.kv = { d: 0, p: 0, r: 0, l: 0 }; W.sway = 0;
    W.stance = stanceOf(m, W); if (!W.stance) return null;
    wingsOf(m, W); W.touched.push(...W.wb.map((q) => q.b).filter((b) => !W.touched.includes(b))); if (W.jawB) W.touched.push(W.jawB);
    W.keep = W.touched.map(() => new THREE.Quaternion());
    W.lastYaw = m.yaw || 0; W.lag = 0; W.lagV = 0; W.t = 0; W.vel = V(0,0,0); W.last = V(m.pos.x, 0, m.pos.z);
    m._jawWorld = W.jaw;
    return (m._wr = W);
  }
  // How he stands, read once from the idle clip and kept relative to his body: where each paw belongs and how it lies.
  // The clips lift and swing the paws; a planted paw must not depend on whichever clip happens to be fading out.
  function stanceOf(m, W) {
    const act = m.actions && (m.actions.Idle || m.actions.Idle_Loop); if (!act) return null;
    const root = m.glbNode, mx = new THREE.AnimationMixer(root), a = mx.clipAction(act.getClip()); a.play(); mx.setTime(0);
    root.updateMatrixWorld(true); m.meshRoot.updateMatrixWorld(true);
    const inv = new THREE.Quaternion(); m.meshRoot.matrixWorld.decompose(_d, inv, _s); inv.invert();
    const out = W.legs.map((L) => { const p = V(0,0,0).setFromMatrixPosition(L[3].matrixWorld).sub(m.meshRoot.position).applyQuaternion(inv); return { p, q: inv.clone().multiply(worldQ(L[3], new THREE.Quaternion())) }; });
    const sole = W.legs.map((L) => soleOf(root, L[3]));
    a.stop(); mx.uncacheRoot(root); root.updateMatrixWorld(true);
    // every paw rests on its own claws: the ankle stands exactly as high as this paw is deep
    out.forEach((o, i) => { o.p.y = sole[i] - T.sink; });
    W.sit = T.ankle - out.reduce((q, o) => q + o.p.y, 0) / 4;                                           // and the body comes down with them
    return out;
  }
  // His own flight clips hold the wing shapes the fight borrows: raised, spread, beaten down, swept back.
  // Each joint out from the shoulder follows the one before it, so a wing rolls open like a sail instead of turning like a door.
  const WSHAPE = { span: ['Land', .21], high: ['Roar', 1.02], back: ['Sword_Heavy_Combo', .71], down: ['TakeOff', .58] }, WK = Object.keys(WSHAPE);
  const WDEPTH = { 31: 0, 32: 1, 33: 2, 34: 3, 35: 4, 36: 5, 37: 6, 38: 4, 39: 1, 40: 2, 41: 3, 42: 4 };
  function wingsOf(m, W) {
    const root = m.glbNode; W.wb = []; W.wl = Array.from({ length: 7 }, () => ({ span: 0, high: 0, back: 0, down: 0 }));
    for (const n in WDEPTH) for (const s of ['', 'R_']) { const b = root.getObjectByName(s + 'bone_' + n); if (b) W.wb.push({ b, d: WDEPTH[n], q: {} }); }
    const keep = []; root.traverse((o) => { if (o.isBone) keep.push([o, o.position.clone(), o.quaternion.clone()]); });
    for (const k of WK) {
      const act = m.actions && m.actions[WSHAPE[k][0]]; if (!act) { W.wb.length = 0; break; }
      const mx = new THREE.AnimationMixer(root), a = mx.clipAction(act.getClip()); a.play(); mx.setTime(WSHAPE[k][1]);
      for (const w of W.wb) w.q[k] = w.b.quaternion.clone(); a.stop(); mx.uncacheRoot(root);
    }
    for (const [o, p, q] of keep) { o.position.copy(p); o.quaternion.copy(q); } root.updateMatrixWorld(true);
  }
  // how far the claws reach below the ankle joint, from the skinned vertices themselves (the very lowest tips may dig in)
  function soleOf(root, ankle) {
    const own = new Set(), ys = [], v = V(0,0,0); ankle.traverse((b) => own.add(b));
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return; const I = o.geometry.attributes.skinIndex, K = o.geometry.attributes.skinWeight, B = o.skeleton.bones;
      for (let i = 0; i < I.count; i++) {
        let w = 0; if (own.has(B[I.getX(i)])) w += K.getX(i); if (own.has(B[I.getY(i)])) w += K.getY(i); if (own.has(B[I.getZ(i)])) w += K.getZ(i); if (own.has(B[I.getW(i)])) w += K.getW(i);
        if (w > .6) { v.fromBufferAttribute(o.geometry.attributes.position, i); o.boneTransform(i, v); ys.push(v.applyMatrix4(o.matrixWorld).y); }
      }
    });
    if (ys.length < 20) return T.ankle; ys.sort((a, b) => a - b);
    return clamp(_d.setFromMatrixPosition(ankle.matrixWorld).y - ys[ys.length >> 4], .2, 2);
  }
  function unpose(W) {
    if (!W.saved) return;
    for (let i = 0; i < W.touched.length; i++) W.touched[i].quaternion.copy(W.keep[i]);
    W.root.position.copy(W.rootPos); W.saved = false;
  }
  const worldQ = (o, q) => { o.matrixWorld.decompose(_d, q, _s); return q; };
  // turn a joint about a world axis; children follow
  function twist(b, axis, ang) {
    if (!b || Math.abs(ang) < 1e-4) return;
    worldQ(b.parent, _q); _q2.copy(_q).invert(); _q3.setFromAxisAngle(axis, ang);
    b.quaternion.premultiply(_q).premultiply(_q3).premultiply(_q2);
  }
  // cyclic coordinate descent on a chain of bones; positions and rotations are carried in world space
  const P = Array.from({ length: 8 }, () => V(0,0,0)), Q = Array.from({ length: 8 }, () => new THREE.Quaternion()), E = V(0,0,0);
  function reach(chain, end, target, iters, max) {
    const n = chain.length;
    for (let i = 0; i < n; i++) { chain[i].matrixWorld.decompose(P[i], Q[i], _s); }
    E.copy(end);
    for (let k = 0; k < iters; k++) {
      for (let i = n - 1; i >= 0; i--) {
        _a.subVectors(E, P[i]).normalize(); _b.subVectors(target, P[i]).normalize();
        const ang = Math.acos(clamp(_a.dot(_b), -1, 1));
        if (ang < .002) continue;
        _q.setFromUnitVectors(_a, _b);
        if (ang > max) _q.slerp(_q2.identity(), 1 - max / ang);
        for (let j = i; j < n; j++) { Q[j].premultiply(_q); if (j > i) P[j].sub(P[i]).applyQuaternion(_q).add(P[i]); }
        E.sub(P[i]).applyQuaternion(_q).add(P[i]);
      }
      if (E.distanceToSquared(target) < .002) break;
    }
    worldQ(chain[0].parent, _q2);
    for (let i = 0; i < n; i++) chain[i].quaternion.copy(i ? _q.copy(Q[i-1]).invert() : _q2.invert()).multiply(Q[i]);
    return Q[n-1];
  }

  // One leg: the shoulder gives a little, then two bones solved exactly. The joint always folds the same way
  // (pole, a world direction), so it can neither flip nor cross; a paw out of reach is met at full stretch.
  const LQ = [0, 1, 2, 3].map(() => new THREE.Quaternion());
  const J0 = V(0,0,0), J1 = V(0,0,0), J2 = V(0,0,0), J3 = V(0,0,0), D = V(0,0,0), K = V(0,0,0), N = V(0,0,0);
  function leg(L, to, paw, pole, give) {
    const at = (b, v) => v.setFromMatrixPosition(b.matrixWorld);
    at(L[0], J0); at(L[3], J3);
    _a.subVectors(J3, J0).normalize(); _b.subVectors(to, J0).normalize();
    const ang = Math.acos(clamp(_a.dot(_b), -1, 1));
    if (ang > .002) { D.crossVectors(_a, _b).normalize(); twist(L[0], D, Math.min(ang * give, .42)); L[0].updateMatrixWorld(true); }
    at(L[1], J1); at(L[2], J2); at(L[3], J3);
    const a = J1.distanceTo(J2), b = J2.distanceTo(J3); D.subVectors(to, J1);
    const d = clamp(D.length(), (a + b) * .52, (a + b) * .985); D.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    N.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    K.copy(J1).addScaledVector(D, x).addScaledVector(N, h);
    const q1 = worldQ(L[1], new THREE.Quaternion()), q2 = worldQ(L[2], new THREE.Quaternion());
    // carry the bend plane over first, then close the small angle that is left
    N.subVectors(J2, J1).normalize(); _a.subVectors(K, J1).normalize(); _q.setFromUnitVectors(N, _a); q1.premultiply(_q); q2.premultiply(_q);
    _b.subVectors(J3, J2).applyQuaternion(_q).normalize(); _a.copy(J1).addScaledVector(D, d).sub(K).normalize(); _q2.setFromUnitVectors(_b, _a); q2.premultiply(_q2);
    worldQ(L[1].parent, _q); L[1].quaternion.copy(_q.invert()).multiply(q1);
    L[2].quaternion.copy(_q.copy(q1).invert()).multiply(q2);
    L[3].quaternion.copy(_q.copy(q2).invert()).multiply(paw);
  }

  // A new move asks for a new point at once, and the solver would obey in one frame. The gap is carried over and closed
  // on a curve that starts at the speed his head already had; a point that merely moves is followed exactly.
  const G0 = V(0,0,0);
  function easeAim(W, dt) {
    const S = W.ea || (W.ea = { last: V(0,0,0), v: V(0,0,0), x0: V(0,0,0), v0: V(0,0,0), out: V(0,0,0), t: 0, d: 0 });
    if (!W.aimed) { S.last.copy(W.aim); S.v.set(0,0,0); S.d = 0; return S.out.copy(W.aim); }
    if (dt > 1e-4) {
      if (S.last.distanceTo(W.aim) > Math.max(.6, dt * 42)) {
        S.x0.subVectors(S.out, W.aim); S.v0.copy(S.v); S.t = 0; S.d = clamp(2.7 / W.rate, .13, .42);
        S.v0.clampLength(0, S.x0.length() / S.d);
      }
      S.last.copy(W.aim); G0.copy(S.out);
      if (S.d && (S.t += dt) < S.d) {
        const u = S.t / S.d, a = 1 + u * u * (2 * u - 3), b = u * (1 - u) * (1 - u) * S.d;
        S.out.copy(W.aim).addScaledVector(S.x0, a).addScaledVector(S.v0, b);
      } else { S.d = 0; S.out.copy(W.aim); }
      S.v.subVectors(S.out, G0).divideScalar(dt);
    }
    return S.out;
  }

  function poseWyrm(g, m, dt) {
    const W = rigOf(m); if (!W || !m.meshRoot.visible) return;
    dt = Math.min(dt, .05); W.t += dt;
    const c = W.cur, w = W.want, k = 1 - Math.exp(-dt * W.rate);
    if (W.calm) { W.cv = null; for (const key in c) c[key] += (w[key] - c[key]) * k; }
    else {                                                                          // in a fight his weight builds up and settles, as fast as before but never from one frame to the next
      const cv = W.cv || (W.cv = {}), o = W.rate * 1.6, q = Math.exp(-o * dt);
      for (const key in c) { const x = c[key] - w[key], v = cv[key] || 0, b = v + o * x; c[key] = w[key] + (x + b * dt) * q; cv[key] = (v - o * b * dt) * q; }
    }
    const X = W.x, xo = W.xr, xq = Math.exp(-xo * dt);
    for (const key of XK) { const x = X[key] - W.xw[key], b = W.xv[key] + xo * x; X[key] = W.xw[key] + (x + b * dt) * xq; W.xv[key] = (W.xv[key] - xo * b * dt) * xq; W.xw[key] = 0; }
    W.xr = 9;
    // a blow, a landing, a wrench: the weight swings through and settles, instead of stopping dead
    for (const key in W.k) { W.kv[key] += (-150 * W.k[key] - 8 * W.kv[key]) * dt; W.k[key] += W.kv[key] * dt; }
    const fly = (m.hover || 0) > .25;
    // legs let go of the sand and take hold of it again over a few frames, never in one
    W.gnd = W.gnd == null ? (fly ? 0 : 1) : W.gnd + ((fly ? 0 : 1) - W.gnd) * (1 - Math.exp(-dt * (fly ? 13 : 9)));
    m.meshRoot.position.x = m.pos.x; m.meshRoot.position.z = m.pos.z; m.meshRoot.rotation.y = m.yaw;
    if (!W.saved) { for (let i = 0; i < W.touched.length; i++) W.keep[i].copy(W.touched[i].quaternion); W.rootPos.copy(W.root.position); W.saved = true; }
    m.meshRoot.updateMatrixWorld(true);
    const y0 = m.meshRoot.position.y;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), side = _c.set(fz, 0, -fx).clone(), fwd = V(fx, 0, fz);
    W.vel.set(m.pos.x - W.last.x, 0, m.pos.z - W.last.z).divideScalar(Math.max(dt, .001)); W.last.set(m.pos.x, 0, m.pos.z);
    // how far the body has swung since the tail last caught up
    const dy = wrap(m.yaw - W.lastYaw); W.lastYaw = m.yaw;
    W.lag = clamp(W.lag - dy, -1.3, 1.3); W.lagV += (-W.lag * 26 - W.lagV * 6.5) * dt; W.lag += W.lagV * dt;

    // ---- feet: where he would stand, and where they actually are. Always on the sand under them, slope included
    const ground = (x, z) => fly ? y0 : (g.terrainVisualHeight?.(x, z) || 0), ankles = [];
    const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, m.yaw), brace = clamp(c.drop, 0, 2) * .3;
    for (let i = 0; i < 4; i++) {
      const p = _a.copy(W.stance[i].p); p.x += (i % 2 ? -1 : 1) * (brace + (i < 2 ? c.wide * 1.3 : 0)); if (i < 2) p.z += clamp(c.lunge, -1.2, 1.6) * .55 - c.wide * 2.4;   // wide: arms out of the way of the head
      p.applyQuaternion(yawQ); const x = m.pos.x + p.x, z = m.pos.z + p.z; ankles.push(V(x, ground(x, z) + W.stance[i].p.y, z));
    }
    if (fly || c.ik < .02) W.feet.forEach((f) => { f.set = false; });
    else for (let i = 0; i < 4; i++) {
      const f = W.feet[i], at = ankles[i], pair = W.feet[3 - i];                       // 0-3 and 1-2: diagonal pairs move together
      if (!f.set || f.snap) {
        f.idle = 0;
        if (f.snap || c.ik > .6) { f.p.copy(at); f.t = -1; }
        else { f.from.setFromMatrixPosition(W.legs[i][3].matrixWorld); f.p.copy(f.from); f.to.copy(at); f.t = 0; }
        f.set = true; f.snap = false; continue;
      }
      const off = Math.hypot(at.x - f.p.x, at.z - f.p.z), late = off > 2.5;
      if (f.t >= 0) {
        f.lift = Math.sin(clamp(f.t, 0, 1) * Math.PI);
        f.t += dt / (late ? T.stepTime * .62 : T.stepTime);
        f.to.lerp(_a.copy(at).addScaledVector(W.vel, T.stepTime * .5), late ? .6 : .3);
        const u = Math.min(1, f.t), e = sm(u);
        f.p.lerpVectors(f.from, f.to, e); f.p.y += Math.sin(u * Math.PI) * T.stepLift * Math.min(1, f.from.distanceTo(f.to) / 2);
        if (u >= 1) {
          f.t = -1; f.idle = 0; f.lift = 0; if (!W.calm) kick(W, i < 2 ? .7 : .4, 0, (i % 2 ? -1 : 1) * .05); f.p.copy(f.to); f.p.y = ground(f.p.x, f.p.z) + W.stance[i].p.y; stats.steps++;
          if (f.from.distanceTo(f.to) > 1.1) footfall(g, f.p, i < 2 ? 1 : .8);
        }
      } else {
        f.idle += dt;
        const busy = W.feet.some((o) => o !== f && o !== pair && o.t >= 0);
        if (late || (!busy && (off > T.stepAt || (off > .4 && f.idle > .7)))) { f.t = 0; f.from.copy(f.p); f.to.copy(at); }
      }
    }

    // ---- body: drop, lunge and pitch, turning about the hips
    const breathe = Math.sin(W.t * 1.9) * .10, run = Math.min(1, W.vel.length() / 5);
    const rp = V(0,0,0), rq = new THREE.Quaternion(); W.root.matrixWorld.decompose(rp, rq, _s);
    const hips = _a.set(rp.x - fx * 2, y0 + 3.6, rp.z - fz * 2).clone(); if (W.tumble) hips.set(rp.x + fx * 1.5, rp.y + .8, rp.z + fz * 1.5);      // thrown through the air: about his own middle
    // the leg in the air is carried by the ones that stand: he leans off it
    let lean = 0, dip = 0; if (!fly && c.ik > .5) for (let i = 0; i < 4; i++) { const l = W.feet[i].lift || 0; lean += (i % 2 ? -1 : 1) * l * (i < 2 ? .05 : .035); dip += l * .1; }
    W.sway += (lean - W.sway) * (1 - Math.exp(-dt * 12));
    _q.setFromAxisAngle(side, c.pitch + W.k.p + breathe * .06); _q2.setFromAxisAngle(fwd, c.roll + W.k.r + W.sway + W.lag * .06); _q.multiply(_q2);
    rp.sub(hips).applyQuaternion(_q).add(hips).addScaledVector(fwd, c.lunge + W.k.l);
    rp.y += -c.drop - W.k.d - dip + W.gnd * (breathe - W.sit * c.ik + Math.sin(W.t * 9) * .06 * run);
    rq.premultiply(_q);
    _m.copy(W.root.parent.matrixWorld).invert(); W.root.position.copy(rp).applyMatrix4(_m);
    worldQ(W.root.parent, _q2); W.root.quaternion.copy(_q2.invert()).multiply(rq);

    // ---- tail drags behind the turn and never stops moving; wings open with intent
    W.root.updateMatrixWorld(true);
    for (let i = 0; i < W.tail.length; i++) {
      twist(W.tail[i], UP, W.lag * .24 + Math.sin(W.t * 1.35 - i * .75) * (.05 + .02 * i) + Math.sin(W.lashT - i * .85) * X.lash * (.05 + .035 * i));
      twist(W.tail[i], side, Math.sin(W.t * 1.0 - i * .6) * .03 - c.drop * .015 - W.k.d * .03 * (i + 1) + Math.sin(W.lashT * .5 - i * .7) * X.lash * .04);
      W.tail[i].updateMatrixWorld(true);
    }
    W.lashT = (W.lashT || 0) + dt * (2.2 + 3.4 * X.lash);
    const wl = W.wl, we = 1 - Math.exp(-dt * 24); for (const q of WK) wl[0][q] = X[q];
    for (let d = 1; d < 7; d++) for (const q of WK) wl[d][q] += (wl[d - 1][q] - wl[d][q]) * we;
    for (const w of W.wb) for (const q of WK) { const a = clamp(wl[w.d][q], -.12, 1.08); if (Math.abs(a) > .004) w.b.quaternion.slerp(w.q[q], a); }
    W.root.updateMatrixWorld(true);
    const stiff = 1 - .75 * clamp(Math.max(X.high, X.down, X.span, X.back), 0, 1), fl = c.flare * stiff, bk = W.k.r * 1.6;
    twist(W.wings[0], fwd, -fl + breathe * .22 + W.lag * .1 - W.k.d * .1 + bk); twist(W.wings[1], fwd, fl - breathe * .22 + W.lag * .1 + W.k.d * .1 + bk);
    if (W.jawB && Math.abs(X.jaw) > .004) { _q.setFromAxisAngle(W.jawX, X.jaw * T.gape); W.jawB.quaternion.premultiply(_q); }

    W.root.updateMatrixWorld(true);
    // ---- neck: the head goes where the fight puts it, blows knock it aside
    W.joltV.addScaledVector(W.jolt, -150 * dt).multiplyScalar(Math.exp(-dt * 9)); W.jolt.addScaledVector(W.joltV, dt);
    const skull = W.neck[5];
    // the aim is let go through c.neck, not on the frame a scene stops asking for it
    const aim = W.hasAim || (W.aimed && c.neck > .02), chin = aim ? c.nod * Math.min(1, c.neck * 1.6) : 0;
    const raw = V(0,0,0).copy(JAW).applyMatrix4(skull.matrixWorld);
    // In a scene the solver starts from last frame's neck. From the clip alone, the thrashing roar made it jump
    // between two equally good bends, and his head span up to 80 degrees in a frame.
    const warm = W.held && W.calm;                       // never in a fight: it slowly curls his head under
    if (warm) { for (let i = 0; i < 6; i++) W.neck[i].quaternion.slerp(W.held[i], .85); W.neck[0].updateMatrixWorld(true); }
    if (chin) { twist(skull, side, -chin * (warm ? .15 : 1)); skull.updateMatrixWorld(true); }          // chin up: the face stays readable
    const end = V(0,0,0).copy(JAW).applyMatrix4(skull.matrixWorld);
    const go = W.hasAim ? easeAim(W, dt) : (W.ea ? W.ea.out : W.aim);
    W.aimed = aim;
    if (aim) {
      // aim heights are measured from the sand under the head, not under his feet: the beach slopes
      const sand = g.terrainVisualHeight?.(go.x, go.z) || 0, to = V(go.x, go.y + sand, go.z);
      to.lerpVectors(raw, to, c.neck).add(W.jolt); to.y = Math.max(sand + T.jawClear, to.y);
      reach(W.neck.slice(0, 5), end, to, 10, .2 + .1 * c.neck);
      W.jaw.copy(E);
    } else W.jaw.copy(end);
    if (warm || (W.held && aim)) {                          // in a fight he only trails while he moves to a new point; a juggled head is followed closely
      W.trail = W.calm ? 11 : W.ea && W.ea.d ? 30 : Math.min(75, (W.trail || 30) + dt * 220);
      const e = 1 - Math.exp(-dt * W.trail);
      for (let i = 0; i < 6; i++) { _q.copy(W.held[i]).slerp(W.neck[i].quaternion, e); W.neck[i].quaternion.copy(_q); }
      W.neck[0].updateMatrixWorld(true); W.jaw.copy(JAW).applyMatrix4(skull.matrixWorld);
    }
    W.held = W.held || W.neck.slice(0, 6).map(() => new THREE.Quaternion());
    for (let i = 0; i < 6; i++) W.held[i].copy(W.neck[i].quaternion);

    // ---- legs reach back to the planted feet. Last: the neck starts at the spine, and the arms hang from it
    W.root.updateMatrixWorld(true);
    if (W.gnd > .02) for (let i = 0; i < 4; i++) {
      const L = W.legs[i], wt = c.ik * W.gnd * (i < 2 ? c.front : 1); if (wt < .02) continue;
      const end = V(0,0,0).setFromMatrixPosition(L[3].matrixWorld), foot = V(0,0,0).copy(W.feet[i].p), out = i % 2 ? -1 : 1, up = i < 2 ? X.arms : 0;
      const paw = worldQ(L[3], new THREE.Quaternion()), lay = _q3.copy(yawQ).multiply(W.stance[i].q).clone();
      // a paw that is lifted trails its claws; two raised ones open, ready to come down
      let tip = (W.feet[i].lift || 0) * .5;
      if (up > .01) {
        _a.copy(W.stance[i].p); _a.x = _a.x * 1.12 + out * .5; _a.y += 7.2; _a.z += 2.4 + c.lunge * .6; _a.applyQuaternion(yawQ);
        foot.lerp(_b.set(m.pos.x + _a.x, y0 + _a.y, m.pos.z + _a.z), clamp(up, 0, 1)); tip = tip * (1 - up) - .95 * up;
      }
      if (Math.abs(tip) > .01) lay.premultiply(_q.setFromAxisAngle(side, tip));
      const to = end.lerp(foot, wt); paw.slerp(lay, wt);
      const o = out * (i < 2 ? .5 : .16); const mix = Math.min(1, wt * 2.5);
      if (mix < 1) L.forEach((b, n) => LQ[n].copy(b.quaternion));
      leg(L, to, paw, V(fz * o - fx, i < 2 ? .22 : 0, -fx * o - fz).normalize(), i < 2 ? .45 : .3);
      if (mix < 1) L.forEach((b, n) => b.quaternion.copy(_q.copy(LQ[n]).slerp(b.quaternion, mix)));      // the solved knee takes over gradually too
    }
    glow(m, W, dt);
  }

  // ================================================================ acting
  // One performance for both of his fights (this beach, and his crater): what the mouth, wings, arms, tail and the
  // fire under the plates do in each move. Runs after the move has said where the body goes. o: up, hit, air, lit, crash
  function act(g, m, F, step, dt, o) {
    const W = m._wr, w = W && W.xw, t = F.t; if (!w) return;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), sg = F.asg || (F.asg = 1), fresh = F.ast !== step || t < F.at; if (fresh) { F.ast = step; F.asg = -sg; F.aw = 0; F.ak = 0; } F.at = t;
    const once = (n, fn) => { if (!(F.ak & n)) { F.ak |= n; fn(); } }, n1 = Math.sin(W.t * 31) * .6 + Math.sin(W.t * 47.3) * .4;
    if (step === 'roar' || step === 'rage') {
      // breath in, head low; then the whole neck throws the roar at the hero, face first
      const inn = sm(t / .4) * (1 - sm((t - .5) / .16)), out = sm((t - .5) / .2) * (1 - sm((t - 1.5) / .35)), k = clamp(inn + out, 0, 1);
      W.want.neck = .92 * k; W.want.nod = .42 * out; if (k > .02 || W.hasAim) { W.hasAim = true; const far = 8.4 + 4.2 * out, s = Math.sin(t * 2.6) * .8 * out; W.aim.set(m.pos.x + fx * far + fz * s, 6.4 + 3.4 * out + n1 * .16 * out, m.pos.z + fz * far - fx * s); }
      W.want.pitch += .1 * inn - .1 * out; W.want.lunge = -1.1 * inn + .7 * out; w.heat = .5 * inn + 1.2 * out; w.lash = .5 + .6 * out; w.jaw = .12 * out; W.xr = 11;
      if (t > .58) once(1, () => kick(W, 2.2, -.5, 0, 3));
      if (out > .5) W.kv.r += n1 * dt * 5;
    } else if (step === 'stalk') {
      const snarl = Math.pow(Math.max(0, Math.sin(W.t * 1.7)), 6);
      w.jaw = .08 + .06 * Math.sin(W.t * 1.9) + .5 * snarl; w.back = .22 + .1 * Math.sin(W.t * .95); w.span = .12 * snarl; w.lash = .45; w.heat = .22 + .16 * Math.sin(W.t * 1.9) + .3 * snarl; W.xr = 5;
      W.want.roll = Math.sin(W.t * 1.1) * .03; W.want.nod = .16;
    } else if (step === 'bite') {
      if (t < o.up) {
        // coils back on one shoulder, wings up, and the mouth is already open before it falls
        const k = sm(t / (o.up * .7)), late = sm((t - o.up * .42) / (o.up * .4)), side = F.asg * Math.sin(Math.min(1, t / o.up) * Math.PI * .8) * 2.1;
        w.high = .72 * k; w.span = .25 * k; w.jaw = .95 * late; w.lash = .9 * k; w.heat = .3 + .6 * late; W.xr = 10; W.want.roll = -F.asg * .075 * k; W.want.nod = .3 * k;
        W.aim.x += fz * side + n1 * .05 * late; W.aim.z -= fx * side;
      } else {
        W.want.roll = F.asg * .05; W.want.nod = .1; W.xr = 24; w.jaw = t > o.hit - .035 ? 0 : 1; w.back = .9; w.down = .25; w.lash = .3; w.heat = .9;
        once(2, () => kick(W, 0, .35, 0, 5));
      }
    } else if (step === 'stuck' || step === 'open') {
      once(4, () => { kick(W, 5.5, .8, F.asg * .35, 3); });
      w.heat = .35; w.lash = .7;
      if (o.air) {                                      // in the air he has nothing to push against: wings beat, claws rake, the mouth gapes
        const f = Math.sin(W.t * 13); w.high = .32 + .42 * f; w.down = Math.max(0, -f) * .5; w.jaw = .5 + .22 * Math.sin(W.t * 9); w.lash = 1.2; w.heat = .75; W.xr = 16; W.kv.d += f * dt * 9;
      } else if (F.slam) { w.span = .35; w.jaw = .55 * (1 - sm(F.slam / .8)); W.xr = 12; }
      else {
        // wedged: he sets his feet, heaves back, slips, and heaves again from the other shoulder
        const T0 = .95, s = Math.max(0, t - .5), n = Math.floor(s / T0), u = s / T0 - n, on = s > 0 ? 1 : 0, side = n % 2 ? 1 : -1, pull = on * sm(u / .55) * (1 - sm((u - .66) / .12)), e = o.crash ? .5 : 1;
        W.want.lunge -= 1.5 * pull * e; W.want.drop -= .75 * pull * e; W.want.pitch -= .17 * pull * e; W.want.roll = side * .085 * pull * e; W.want.nod += .12 * pull;
        w.high = .5 * pull * e; w.span = .3 * pull; w.down = on * (u > .66 ? .5 : 0) * e; w.jaw = .1 + .22 * pull; w.heat += .45 * pull; W.xr = 11;
        W.aim.x += fz * side * .22 * pull + n1 * .07 * pull; W.aim.z -= fx * side * .22 * pull; W.aim.y += .28 * pull;
        if (on && F.aw !== n + 1 && u > .67) {
          F.aw = n + 1; kick(W, 2.6 * e, .45 * e, -side * .25, 3.2 * e); const H = m._head, f = W.feet[n % 2];
          if (f && f.set && f.t < 0) { f.t = 0; f.from.copy(f.p); f.to.copy(f.p); f.p.x += fx * .02; }
          if (H) { g.spawnDustBillow?.(H.pos.x, H.pos.z, 1, 1); g.spawnDebrisBurst?.(H.pos.x, H.pos.z, g.bfxLite?.() ? 2 : 7, 3.4, o.dirt || 0xb99a6c, { up: 3.6, scale: .17, spread: 1.1, startY: .1, spreadY: .3, life: .8 }); }
          if (n % 2 === 0) sfx(g, 'dragon_growl', .32, 1.3);
        }
      }
    } else if (step === 'recover') {
      const k = 1 - sm(t / .75); w.jaw = .7 * k * (.6 + .4 * Math.sin(t * 24)); w.span = .75 * k; w.high = .2 * k; w.lash = .8; w.heat = .5 * k; W.xr = 12;
      once(8, () => { kick(W, -3, -.7, 0, -3); });
    } else if (step === 'slam') {
      W.want.front = 1;
      if (t < o.hit - .13) {
        const k = sm(t / .62); w.arms = t > o.hit - .19 ? 0 : k * (.94 + .1 * sm((t - .45) / .4)) + n1 * .012 * k; W.want.lunge -= .5 * sm((t - .5) / .35); w.high = sm(t / .5); w.jaw = .85 * sm((t - .25) / .35); w.lash = .6; w.heat = .3 + .7 * k; W.want.nod = .35 * k; W.xr = t > o.hit - .19 ? 20 : 9.5;
      } else if (t < o.hit) { w.down = 1; w.jaw = .5; w.heat = 1; W.xr = 25; }
      else {
        const s = t - o.hit; w.down = 1 - sm(s / .3); w.back = .35 * sm(s / .3); w.jaw = .35 * (1 - sm(s / .7)); w.heat = 1 - sm(s / .9); w.lash = .5; W.xr = 11;
        once(16, () => kick(W, 7.5, .9, 0, 2));
      }
    } else if (step === 'sweep') {
      if (t < o.up) {                                   // the chest fills and the light climbs his throat
        const k = sm(t / (o.up * .85)); w.jaw = .14 * k + .5 * sm((t - o.up + .16) / .16); w.span = .6 * k; w.high = .25 * k; w.heat = 1.5 * k; w.lash = .4; W.want.drop -= .5 * k; W.want.nod = .22 * k; W.xr = 9;
      } else if (o.lit) {                               // and the fire pushes back
        once(32, () => kick(W, -2.4, -.5, 0, -4)); W.want.nod = .55; w.jaw = .96 + n1 * .05; w.span = .35; w.back = .3; w.heat = 1.25 + n1 * .2; w.lash = .7; W.xr = 18; W.kv.p += n1 * dt * 3.2; W.kv.l -= dt * 5;
      } else { w.jaw = .28; w.heat = .3; W.want.nod = .3; W.xr = 7; }
    } else if (step === 'dive') {
      w.heat = .6; if ((m.hover || 0) > 1) { w.jaw = o.pass ? .85 : .2 + .1 * n1; W.xr = 12; }
      else if (o.land) once(64, () => kick(W, 8, .8, 0, 2));
    }
  }
  // the light under his plates, once a frame for the one dragon that is awake
  function glow(m, W, dt) {
    const a = W.x.heat; W.beat = (W.beat || 0) + dt * (2.4 + 5 * a);
    for (const mt of m.materials || []) { const u = mt._animeLocal && mt._animeLocal.uWyrm; if (u) { u.value.x = a; u.value.y = W.beat; } }
  }

  function footfall(g, p, k) {
    const O = g._op, B = O && O.boss; if (!B) return;
    g.spawnDebrisBurst?.(p.x, p.z, g.bfxLite?.() ? 1 : 4, 3.2, 0xb39468, { up: 2.2, scale: .16, spread: 1.2, startY: .1, spreadY: .2, life: .8 });
    g.spawnDustBillow?.(p.x, p.z, 1, 1.1 * k);
    g.screenShake = Math.max(g.screenShake || 0, .05 * k);
    if (g.audio && g.audio._thump && !g.audio.muted) try { g.audio._thump('sine', 62, 30, .16 * k, .22); } catch (e) { /* silent */ }
  }

  // ================================================================ the head as an enemy
  // A real monster record without a body of its own: the whole combat kit already knows what to do with it.
  function makeHead(g, m) {
    const H = g.createWorldMob('wyrm_head_' + Date.now().toString(36), { type: 'lava_whelp', name: 'Ignaroth', level: 1 }, m.pos.x, m.pos.z, null);
    H._wyrmHead = m; H._scripted = true; H.isAdd = true; H.ranged = false; H.dmg = 0; H.speed = 0; H.aggroTimer = 0;
    H.maxHp = H.hp = 1e7; H.desiredHeight = 2.6;
    try { Object.defineProperty(H, 'targetPos', { configurable: true, get() { return H.pos; }, set() { /* placed by the fight */ } }); } catch (e) { /* keep going */ }
    m._head = H; m._noAim = true;
    return H;
  }
  function dropHead(g, m) {
    const H = m && m._head; if (!H) return;
    m._head = null; m._noAim = false;
    const i = g.monsters.indexOf(H); if (i >= 0) { try { g.removeMob(H, i); } catch (e) { g.monsters.splice(i, 1); } }
    for (const k of ['_blLast','_blAirTarget','_blChase','_blQueued','_blApproach','_blStrike']) { const q = g[k]; if (q === H || (q && q.m === H)) g[k] = null; }
  }
  const live = (g) => { const B = g._op && g._op.boss; return B && B.state === 'stand' && B.fight ? B : null; };

  // ================================================================ arena
  const ROCK_F = `varying vec3 vRk; float kh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float kn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  function shardGeo(seed) {
    // a broken basalt column: five to seven sides, stepped, sheared off at the top
    let s = seed; const rnd = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296);
    const n = 5 + (seed % 3), rows = 5, g = new THREE.CylinderGeometry(.5, .5, 1, n, rows, false).toNonIndexed(), p = g.attributes.position;
    const jr = Array.from({ length: n }, () => .78 + rnd() * .45), tiltX = rnd() - .5, tiltZ = rnd() - .5, key = {};
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i) + .5, z = p.getZ(i); const r = Math.hypot(x, z), a = Math.atan2(z, x), id = Math.round((a / 6.28318 + 1) * n) % n, row = Math.round(y * rows);
      const j = key[id + '_' + row] || (key[id + '_' + row] = [rnd() - .5, rnd() - .5, rnd() - .5]);
      const taper = 1.15 - y * .78 + (row % 2) * .06, rr = r > .01 ? r * jr[id] * taper : 0;
      x = Math.cos(a) * rr + (r > .01 ? j[0] * .1 : 0); z = Math.sin(a) * rr + (r > .01 ? j[1] * .1 : 0);
      y += (r > .01 ? j[2] * .07 : 0) + (row === rows ? x * tiltX * 1.1 + z * tiltZ * 1.1 : 0);
      p.setXYZ(i, x, y, z);
    }
    g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
  }
  function makeArena(g, cx, cz, at, opt) {
    const lite = g.bfxLite ? g.bfxLite() : false, grp = new THREE.Group(), A = { grp, t: 0, heat: { value: 0 }, time: { value: 0 }, cx, cz, rocks: [], end: 0 };
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c1a19, roughness: .88, metalness: 0 });
    mat.userData.noTerrain = true;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uHeat = A.heat; sh.uniforms.uTm = A.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk; varying float vRy;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRy = position.y; vRk = (instanceMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat, uTm; varying float vRy;\n' + ROCK_F)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float rk = kn(vRk * vec3(1.3, .55, 1.3)) * .55 + kn(vRk * 4.3) * .3 + kn(vRk * 13.) * .15;
          float seam = (1. - smoothstep(0., .035, abs(kn(vRk * vec3(.75, .45, .75) + 5.) - .5))) * smoothstep(.42, .62, kn(vRk * 1.9 + 11.));
          diffuseColor.rgb *= .45 + 1.1 * rk; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .23, .16), smoothstep(.3, .0, vRy) * .7 * smoothstep(.3, .6, rk));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.5, .34, .05) * seam * smoothstep(.75, .05, vRy) * uHeat * (.65 + .35 * sin(uTm * 1.7 + vRk.x * .6 + vRk.z * .4));`);
    };
    mat.customProgramCacheKey = () => 'wyrm-basalt';
    // tall at the back and along the cliff, knee-high where the camera and the sea are
    let s = 77; const rnd = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296);
    const list = opt ? opt.list(rnd, lite) : [];
    const n = opt ? 0 : lite ? 9 : 17;
    for (let i = 0; i < n; i++) {
      // groups of columns leaning out from the blow: tall behind him and along the cliff, none on the camera's side
      const a = Math.PI * (.86 + .98 * (i + rnd() * .6) / n), c = Math.cos(a), si = Math.sin(a), k = 1.05 + rnd() * .22;
      const gx = cx + c * T.arena[0] * k, gz = cz + si * T.arena[1] * k, big = .55 + .45 * clamp(-c * .7 - si * .5, 0, 1);
      if (Math.hypot(gx - at.x, gz - at.z) < 7.5) continue;
      const cluster = lite ? 3 : 5;
      for (let j = 0; j < cluster; j++) {
        const r0 = j ? .7 + rnd() * 1.5 : 0, b = rnd() * 6.28, x = gx + Math.cos(b) * r0, z = gz + Math.sin(b) * r0;
        const h = big * (j ? 1.2 + rnd() * 2.6 : 3.6 + rnd() * 3.2), r = .75 + h * .2 + rnd() * .35, lean = .1 + rnd() * .22;
        list.push({ x, z, h, r, yaw: rnd() * 6.28, lx: si * lean, lz: -c * lean, at: .04 + Math.hypot(x - at.x, z - at.z) * .021 + rnd() * .12, seen: false });
      }
    }
    for (let i = 0; i < (opt ? 0 : lite ? 8 : 26); i++) {                                        // rubble, low enough to see over
      const a = rnd() * 6.28, k = .98 + rnd() * .4, h = .25 + rnd() * .5;
      list.push({ x: cx + Math.cos(a) * T.arena[0] * k, z: cz + Math.sin(a) * T.arena[1] * k, h, r: .5 + rnd() * .8, yaw: rnd() * 6.28, lx: rnd() * .5, lz: rnd() * .5, at: .2 + rnd() * .3, seen: false });
    }
    for (let v = 0; v < 3; v++) {
      const mine = list.filter((_, i) => i % 3 === v), im = new THREE.InstancedMesh(shardGeo(11 + v * 8), mat, Math.max(1, mine.length));
      im.castShadow = !lite; im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      A.rocks.push({ im, mine }); grp.add(im);
    }
    // the sand he landed on: scorched, split, still hot underneath
    const N = (lite ? 26 : 52) + (opt ? 24 : 0), R = opt ? opt.R : 21, geo = new THREE.PlaneGeometry(R * 2, R * 2, N, N); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, (g.terrainVisualHeight?.(at.x + pos.getX(i), at.z + pos.getZ(i)) || 0) + .045);
    const sm2 = new THREE.ShaderMaterial({
      uniforms: { uT: A.time, uHeat: A.heat, uOpen: { value: 0 }, uFade: { value: 1 }, uReach: { value: opt ? opt.reach : 13.5 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uHeat, uOpen, uFade, uReach; varying vec2 vP;
        vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
        float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        float cell(vec2 p){ vec2 n=floor(p), f=fract(p); vec2 mg, mr; float md=8.;
          for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j), r=g+h2(n+g)-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;} }
          md=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j), r=g+h2(n+g)-f; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return md; }
        void main(){
          float r = length(vP), w = n2(vP*.32)*3.2 + n2(vP*1.1)*1.2;
          float reach = mix(1., uReach, uOpen), burn = smoothstep(reach, reach*.25, r + w - 2.);
          vec2 q = vP*.42 + vec2(n2(vP*.7), n2(vP*.7+9.))*.9;
          float e = cell(q), wide = mix(.012, .055, smoothstep(12., 1., r));
          float crack = smoothstep(wide*2.2, wide*.5, e) * smoothstep(reach, reach*.45, r + w*.8 - 1.5);
          float ash = burn*(.42 + .35*n2(vP*2.7) + .15*n2(vP*9.));
          float glow = smoothstep(wide*1.5, 0., e) * crack * uHeat * (.55 + .45*n2(vP*.6 + uT*.25));
          vec3 c = mix(vec3(.05,.042,.038), vec3(.016,.012,.011), crack) ;
          c += vec3(1.5,.36,.05)*glow + vec3(1.2,.8,.3)*glow*glow*.8;
          float a = clamp(max(ash*.82, crack*.9), 0., .92)*uFade;
          if (a < .01) discard;
          gl_FragColor = vec4(c, a);
        }` });
    sm2.userData.noTerrain = true;
    const ground = new THREE.Mesh(geo, sm2); ground.position.set(at.x, 0, at.z); ground.renderOrder = 2; ground.frustumCulled = false; grp.add(ground); A.ground = ground; A.gm = sm2;
    grp.visible = false; g.scene.add(grp);
    return A;
  }
  function tickArena(g, A, dt) {
    if (!A.grp.visible) return;
    A.t += dt; A.time.value += dt;
    if (A.end > 0) A.end += dt;
    const sink = A.end > 0 ? sm((A.end - .4) / 2.6) : 0;
    A.heat.value += ((A.end > 0 ? 0 : A.hot || 1) - A.heat.value) * Math.min(1, dt * (A.end > 0 ? 1.2 : 2.4));
    A.gm.uniforms.uOpen.value = sm(A.t / .85); A.gm.uniforms.uFade.value = 1 - sink;
    // no rock ever stands between the camera and the hero: those sink back into the sand
    const cam = g.camera.position, p = g.player.pos, vx = p.x - cam.x, vz = p.z - cam.z, vl = Math.hypot(vx, vz) || 1; let moving = false;
    for (const { mine } of A.rocks) for (const o of mine) {
      const rx = o.x - cam.x, rz = o.z - cam.z, along = (rx * vx + rz * vz) / vl, across = Math.abs(rx * vz - rz * vx) / vl;
      const hide = along < vl + 3 && along > -4 && across < 3 + Math.max(0, along) * 1.05 ? 1 : 0, was = o.fold || 0;
      o.fold = clamp(was + (hide ? 1 : -1) * dt * (hide ? 3.2 : 1.1), 0, 1); if (o.fold !== was) moving = true;
    }
    if (A.t < 2.2 || A.end > 0 || moving) for (const { im, mine } of A.rocks) {
      for (let i = 0; i < mine.length; i++) {
        const o = mine[i], u = clamp((A.t - o.at) / .34, 0, 1), up = u <= 0 ? 0 : 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * .12;
        if (u > 0 && !o.seen) { o.seen = true; if (o.h > 2) { g.spawnDebrisBurst?.(o.x, o.z, 3, 4.5, 0x5a4a3a, { up: 6, scale: .34, spread: 1.4, life: 1.5 }); if (i % 2 === 0) g.spawnDustBillow?.(o.x, o.z, 1, 1.5); } }
        const gy = g.terrainVisualHeight?.(o.x, o.z) || 0, tall = o.h * 1.25;
        _m.makeRotationFromEuler(new THREE.Euler(o.lx, o.yaw, o.lz)); _m.scale(_a.set(o.r, tall, o.r)); _m.setPosition(o.x, gy - o.h * .22 - tall * (1 - up) - (tall + 1) * Math.max(sink, sm(o.fold)), o.z);
        im.setMatrixAt(i, _m);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    // ash and sparks lift off the cracks
    A.em = (A.em || 0) - dt;
    if (A.em <= 0 && !A.end && g.vfxSparks) {
      A.em = g.bfxLite?.() ? .5 : .16; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 13;
      g.vfxSparks(_a.set(A.ground.position.x + Math.cos(a) * r, .2, A.ground.position.z + Math.sin(a) * r).clone(), 2, { dir: V(.25, 1, .1), cone: .5, speed: [.7, 2.2], life: [1.4, 2.8], cols: [0xff7a2a, 0xffb560, 0xff4a18], width: .038, drag: .35, grav: -.7 });
    }
    if (A.end > 3.4) { g.scene.remove(A.grp); A.rocks.forEach(({ im }) => { im.geometry.dispose(); im.dispose && im.dispose(); }); A.rocks[0].im.material.dispose(); A.ground.geometry.dispose(); A.gm.dispose(); A.gone = true; }
  }

  // ================================================================ the fight
  const fwdOf = (m) => _d.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function inArena(A, v, pad = 0) {
    const ex = T.arena[0] - pad, ez = T.arena[1] - pad, x = (v.x - A.cx) / ex, z = (v.z - A.cz) / ez, d = Math.hypot(x, z);
    if (d > 1) { v.x = A.cx + x / d * ex; v.z = A.cz + z / d * ez; return true; }
    return false;
  }
  function sfx(g, name, vol, rate) {
    const A = g.audio; if (!A || A.muted) return;
    const one = (k, r, v) => { if (A.buffers && A.buffers[k]) A.playSample(k, r, v); };
    try {
      if (name === 'dragon_stomp') {
        if (A.buffers?.fs_dragon_stomp) return one('fs_dragon_stomp', 1, .65 * vol);
        one(A.buffers?.fs_impact_big ? 'fs_impact_big' : 'sfx_impact', .72 * rate, .55 * vol);
        one('rock_crumble', .8 * rate, .5 * vol);
        A._thump?.('sine', 78, 26, .3 * vol, .4);
      }
      else if (name === 'dragon_growl') {
        if (A.buffers?.fs_dragon_growl) one('fs_dragon_growl', Math.max(.92, rate), .58 * vol);
        else A.playDragonSfx?.('dragon_roar_flyby', .42 * vol, .66 * rate);
      }
      else if (name === 'dragon_fire') {
        // Both Ember Tide sweeps last 1.9 s. Fire once on ignition, never after a late decode.
        if (A.buffers?.fs_dragon_jet) one('fs_dragon_jet', 1, .78 * vol);
        else { one('fire_whoosh', .62, .8 * vol); one('sfx_fire', .7, .32 * vol); }
      }
      else A.playDragonSfx && A.playDragonSfx(name, vol, rate);
    } catch (e) { /* silent */ }
  }
  function sandburst(g, x, z, k) {
    const lite = g.bfxLite?.();
    g.spawnDebrisBurst?.(x, z, lite ? 8 : Math.round(26 * k), 8 * k, 0xc2a273, { up: 9 * k, scale: .27, spread: 1.6, startY: .2, life: 1.7 });
    g.spawnDebrisBurst?.(x, z, lite ? 3 : 9, 7 * k, 0x4d4034, { up: 8 * k, scale: .55, spread: 1.6, startY: .2, life: 1.8 });
    g.spawnDustBillow?.(x, z, lite ? 1 : 4, 2.1 * k); g.worldReact?.(V(x, 0, z), { r: 3.6 * k, force: Math.min(1, .62 * k), kind: 'slam' });
    g.vfxSparks?.(V(x, .5, z), lite ? 8 : 26, { cols: [0xffb05a, 0xff6a2a, 0xffe0a0], speed: [5, 13], life: [.3, .8], width: .055, grav: 14 });
    g.vfxLight?.(V(x, 1, z), 11, 0xff7a2a, 1.3 * k, .4);
  }
  // walk to keep the hero in front, at a readable distance; the turn eases in and out like something heavy
  function square(g, B, dt, k = 1) {
    const m = B.m, p = g.player, A = B.arena, d = dist(p.pos, m.pos), want = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z), e = wrap(want - m.yaw);
    const w = clamp(e * 1.9, -T.turn, T.turn) * k * (Math.abs(e) < .09 ? .4 : 1);
    B.w = (B.w || 0) + (w - (B.w || 0)) * Math.min(1, dt * 3.4); m.yaw += B.w * dt; m.targetYaw = m.yaw;
    const go = d > T.far ? T.walk : d > T.stand + .9 ? T.walk * .55 : d < T.near ? -T.back : 0;
    B.v = (B.v || 0) + (go * k - (B.v || 0)) * Math.min(1, dt * 2.6);
    const f = fwdOf(m); m.pos.x += f.x * B.v * dt; m.pos.z += f.z * B.v * dt; inArena(A, m.pos, 2.5);
    return Math.abs(e);
  }
  // hold still, chest over the paws, eyes on the hero
  function watchHero(g, B, up = 0) {
    const m = B.m, W = m._wr, p = g.player; if (!W) return;
    const f = fwdOf(m), a = clamp(wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -.85, .85), y = m.yaw + a;
    const sway = Math.sin(W.t * 1.1) * .5;
    W.hasAim = true; W.aim.set(m.pos.x + Math.sin(y) * 11.4 + f.z * sway, 6.5 + up + Math.sin(W.t * .83) * .35, m.pos.z + Math.cos(y) * 11.4 - f.x * sway);
  }
  const clip = (g, B, n) => g.opAnim(B.m, n);

  function endStand(g, B) {
    const m = B.m, S = m.giant;
    B.fight = null; dropHead(g, m);
    if (m._wr) Object.assign(m._wr.want, { drop: 0, lunge: 0, pitch: 0, roll: 0, flare: 0, neck: .35, front: 1 });
    m.hover = 0;
    const wing = S && (S.parts.find((q) => q.effect === 'wing' && !q.broken));
    if (wing) g.breakPart(m, wing.id, false);
    g.opSetState('broken');
  }

  const catcher = () => window.CR_IGNAROTH && CR_IGNAROTH.catcher;
  // the fire is on her and she parried it: he is hers now
  function seize(g, B, F, u) {
    const K = catcher(), m = B.m, C = B.dive; if (!K || !C || !K.catchable(g)) return false;
    C.go = (s) => { C.st = s; C.t = 0; C.a = 0; }; F.struck = true;
    // down behind her if the sand reaches that far, else turned until it does
    C.spot = () => {
      const p = g.player.pos, A = B.arena, y0 = Math.atan2(F.dir.x, F.dir.z), off = (x, z) => Math.hypot((x - A.cx) / (T.arena[0] - 2), (z - A.cz) / (T.arena[1] - 1.5)); let best = null;
      for (const r of [K.T.beyond, 16.4]) for (let i = 0; i < 25; i++) { const y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .26, q = { x: p.x + Math.sin(y) * r, z: p.z + Math.cos(y) * r, y }; q.off = off(q.x, q.z); if (q.off <= 1) return q; if (!best || q.off < best.off) best = q; }
      return best;
    };
    C.land = (x, z) => {
      B.dive = null; F.dmg += m.maxHp * T.gauge * T.throwBonus; F.gauge = clamp(F.dmg / (m.maxHp * T.gauge), 0, 1); m.pos.y = 0; F.a = 0;
      F.mark = V(x, 0, z); inArena(B.arena, F.mark, .8); F.long = true; F.go('stuck');
    };
    stats.catches = (stats.catches || 0) + 1; K.take(g, m, C, u); F.go('caught'); return true;
  }
  // he left her hands early (the stand ended, or the scene was skipped)
  function letGo(B) { const m = B.m, W = m && m._wr; B.dive = null; if (!W || !W.tumble) return; W.tumble = false; m.hover = 0; for (const k of ['pitch', 'roll']) { W.want[k] = W.cur[k] = 0; if (W.cv) W.cv[k] = 0; } }

  const STEPS = {
    // ---- arrival: he answers the hero, then the fight is on
    roar(g, B, F, dt, first) {
      const W = B.m._wr;
      if (first) { clip(g, B, 'Roar'); sfx(g, 'dragon_roar_fierce', .8, .94); }
      const k = sm(F.t / .5) * (1 - sm((F.t - 1.5) / .4));
      Object.assign(W.want, { pitch: -.04 * k, flare: .42 * k, drop: -.2 * k, neck: 0, ik: 1, front: 0 }); W.rate = 7; W.hasAim = false;
      if (F.t > .62 && !F.a) { F.a = 1; g.screenShake = Math.max(g.screenShake || 0, .55); g.cvLightningFlash?.(.8); g.fovPunch?.(4); }
      if (F.a && F.t < 1.5) { F.wind = (F.wind || 0) - dt; if (F.wind <= 0) { F.wind = .09; const f = fwdOf(B.m), x = B.m.pos.x + f.x * 12, z = B.m.pos.z + f.z * 12; g.vfxSparks?.(V(x, 1 + Math.random() * 3, z), 5, { dir: f.clone(), cone: .5, speed: [12, 22], life: [.25, .5], cols: [0xd9c39a, 0xffc98a], width: .04 }); } }
      if (F.t > 1.95) F.go(F.next());
    },
    // between moves: stalk. Short, never idle
    stalk(g, B, F, dt, first) {
      if (first) { clip(g, B, 'Idle_Loop'); F.hold = F.angry ? .55 : .85; }
      const W = B.m._wr, off = square(g, B, dt);
      Object.assign(W.want, { drop: .7, lunge: 0, pitch: .05, roll: 0, flare: .06, neck: .82, ik: 1, front: 1 }); W.rate = 4.5;
      watchHero(g, B);
      if (F.t > F.hold && ((off < .3 && dist(g.player.pos, B.m.pos) < T.far + 2) || F.t > 3.4)) F.go(F.next());
    },
    // ---- bite: rears back, strikes at where you stand. A miss buries the head: that is your opening
    bite(g, B, F, dt, first) {
      const m = B.m, W = m._wr, p = g.player, up = .92 * (F.angry ? .86 : 1), hit = up + .15;
      if (first) { F.mark = null; clip(g, B, 'Idle_Loop'); stats.bites++; g.showBossCast?.(m, 'Rending Bite', 'Move, then punish the head!', hit); sfx(g, 'dragon_growl', .6, .95); }
      if (F.t < up) {
        if (F.t < up * .55) square(g, B, dt, .55);
        const k = sm(F.t / (up * .72)), f = fwdOf(m);
        Object.assign(W.want, { drop: -.35 * k, lunge: -1.9 * k, pitch: -.2 * k, flare: .55 * k, neck: .95, ik: 1, front: 1 }); W.rate = 8;
        W.hasAim = true; W.aim.set(m.pos.x + f.x * (9.6 - 3 * k), 8.6 + 2.3 * k, m.pos.z + f.z * (9.6 - 3 * k));
        if (!F.mark && F.t >= up * .5) {
          const a = clamp(wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -.5, .5), d = clamp(dist(p.pos, m.pos), 12.8, 14.8), y = m.yaw + a;
          F.mark = V(m.pos.x + Math.sin(y) * d, 0, m.pos.z + Math.cos(y) * d);
          g.spawnBossTelegraph?.('circle', { x: F.mark.x, z: F.mark.z, radius: 2.9 }, hit - F.t, 0xff3b2c, () => {});
        }
        return;
      }
      Object.assign(W.want, { drop: 1.5, lunge: 1.5, pitch: .17, flare: -.25, neck: 1 }); W.rate = 19;
      W.aim.set(F.mark.x, 1.0, F.mark.z);
      if (F.t >= hit) {
        sandburst(g, F.mark.x, F.mark.z, 1); sfx(g, 'dragon_stomp', .8, .9);
        g.screenShake = Math.max(g.screenShake || 0, .5); g.cameraKick?.(F.mark, 2.4);
        g.spawnGroundGouge?.(F.mark, { radial: true, width: 6, length: 6, color: 0xff6a2a, surface: 1, dur: 3.4 });
        if (dist(p.pos, F.mark) < 2.9 && p.pos.y < 2.4) g.bossHit(m, 2.0, 'Rending Bite');
        F.go('stuck');
      }
    },
    stuck(g, B, F, dt, first) {
      const m = B.m, W = m._wr, H = m._head, p = g.player, air = H.cc && H.cc.st === 1;
      if (first) {
        F.head = true; F.open = 0; F.home = F.mark.clone(); F.slam = 0; H.pos.set(F.home.x, 0, F.home.z); H.cc = null; H.kbVel && H.kbVel.set(0, 0, 0);
        if (!B.said.head) { B.said.head = true; F.say(null, "Its head's stuck! Launch it—send it flying!", 3); }
      }
      F.open += dt * (air ? .35 : 1);
      // the head is the enemy now: the neck goes wherever the hero sends it
      const wig = air || F.t < .5 ? 0 : Math.max(0, Math.sin(F.t * 5.2)) * .22;
      const y = (H.cc ? H.cc.y : 0), lift = sm(y / 3);
      Object.assign(W.want, { drop: 1.5 - 1.0 * lift, lunge: 1.2 - .3 * lift, pitch: .16 - .22 * lift, flare: -.2 + .55 * lift, neck: 1, nod: .45 + .75 * lift, roll: Math.sin(W.t * 6) * .05 * lift }); W.rate = air ? 11 : 8;
      W.hasAim = true; W.aim.set(H.pos.x, 1.0 + y + wig, H.pos.z);
      banner(air ? 'KEEP IT UP THERE' : 'HEAD DOWN', air ? 'Keep attacking to juggle it · it all counts' : 'S + ATTACK launches it · then follow it up', F.gauge, 'gold');
      if (F.slam) { F.slam += dt; if (F.slam > 1.1) F.go('recover'); return; }
      if ((F.open > (F.long ? T.thrown : T.stuck) && !air) || F.t > (F.long ? T.thrownMax : T.stuckMax)) F.go('recover');
    },
    recover(g, B, F, dt, first) {
      const W = B.m._wr;
      if (first) { F.head = F.long = false; clip(g, B, 'Idle_Loop'); B.m._head.cc = null; sfx(g, 'dragon_growl', .55, 1.1); g.spawnDustBillow?.(B.m._head.pos.x, B.m._head.pos.z, 2, 1.4); }
      const k = sm(F.t / .7), shake = Math.sin(F.t * 21) * (1 - k);
      Object.assign(W.want, { drop: .6, lunge: -.5 * (1 - k), pitch: 0, flare: .22 * (1 - k), neck: .85, roll: shake * .05 }); W.rate = 6.5;
      watchHero(g, B); W.aim.x += shake * .9; W.aim.z += shake * .5;
      if (F.t > .8) F.go('stalk');
    },
    // ---- slam: both paws. The wave runs along the ground, so leave the ground
    slam(g, B, F, dt, first) {
      const m = B.m, W = m._wr, p = g.player, hit = 1.02;
      if (first) { clip(g, B, 'Idle_Loop'); F.ring = -1; F.struck = false; F.down = false; g.showBossCast?.(m, 'Shorebreaker', 'Jump the wave!', hit); sfx(g, 'dragon_wings', .5, .9); }
      if (F.t < hit) {
        square(g, B, dt, .4);
        const k = sm(F.t / .7), f = fwdOf(m);
        Object.assign(W.want, { drop: -.9 * k, lunge: -2.1 * k, pitch: -.46 * k, flare: .95 * k, neck: .8, ik: 1, front: 1 - k }); W.rate = 8.5;
        W.hasAim = true; W.aim.set(m.pos.x + f.x * 7.5, 13.2, m.pos.z + f.z * 7.5);
        if (hit - F.t < .13) { Object.assign(W.want, { drop: 1.4, lunge: 1.1, pitch: .12, flare: -.4, front: 1 }); W.rate = 24; W.aim.y = 5; if (!F.down) { F.down = true; W.feet[0].snap = W.feet[1].snap = true; } }
        if (!F.tele && F.t > .1) { F.tele = true; const c = fwdOf(m); g.spawnBossTelegraph?.('circle', { x: m.pos.x + c.x * 8.6, z: m.pos.z + c.z * 8.6, radius: 5 }, hit - F.t, 0xff3b2c, () => {}); }
        return;
      }
      const f = fwdOf(m), cx = m.pos.x + f.x * 8.6, cz = m.pos.z + f.z * 8.6;
      if (F.ring < 0) {
        F.ring = 0; F.tele = false; F.c = V(cx, 0, cz); 
        sandburst(g, cx + f.z * 3.3, cz - f.x * 3.3, .95); sandburst(g, cx - f.z * 3.3, cz + f.x * 3.3, .95); sfx(g, 'dragon_stomp', .9, .82);
        g.screenShake = Math.max(g.screenShake || 0, .6); g.cameraKick?.(F.c, 3); g.vfxGroundRing?.(F.c, 2.5, 17, 0xffa05a, 0xfff0d0, .95);
        g.spawnGroundGouge?.(F.c, { radial: true, width: 11, length: 11, color: 0xff6a2a, surface: 1, dur: 3.4 });
      }
      F.ring += dt; const r = 2.5 + F.ring * 15.5;
      if (r < 17) {                                                                     // a wall of thrown sand travels with the wave
        F.sand = (F.sand || 0) - dt;
        if (F.sand <= 0) { F.sand = .035; const n = g.bfxLite?.() ? 2 : 5; for (let i = 0; i < n; i++) { const a = m.yaw + (Math.random() - .5) * 3.6; g.spawnDebrisBurst?.(F.c.x + Math.sin(a) * r, F.c.z + Math.cos(a) * r, 2, 2, 0xb99a6c, { up: 4.2, scale: .2, spread: .7, startY: .1, spreadY: .3, life: .75 }); } }
        const d = dist(p.pos, F.c);
        if (!F.struck && Math.abs(d - r) < 1.1 && p.pos.y < .7) { F.struck = true; g.bossHit(m, 1.5, 'Shorebreaker'); if (p.dodgeTimer <= 0 && p.grounded) { p.vy = 5; p.grounded = false; p.isJumping = true; } }
      }
      Object.assign(W.want, { drop: 1.1, lunge: .7, pitch: .07, flare: 0, neck: .8, front: 1 }); W.rate = 6; watchHero(g, B, -2.2);
      if (F.ring > 1.35) F.go('stalk');
    },
    // ---- sweep: the breath walks across the sand. Roll through it or step inside
    sweep(g, B, F, dt, first) {
      const m = B.m, W = m._wr, p = g.player, wind = 1.0, run = 1.9;
      if (first) {
        clip(g, B, 'Idle_Loop'); F.lit = false; F.struck = false; F.spot = { pos: V(0, 0, 0) };
        F.sgn = Math.random() < .5 ? -1 : 1; g.showBossCast?.(m, 'Ember Tide', 'Roll through the fire!', wind); sfx(g, 'dragon_growl', .7, .8);
      }
      if (F.t < wind) {
        square(g, B, dt, .6);
        const k = sm(F.t / .75), f = fwdOf(m), s = F.sgn * -4.5 * k;
        Object.assign(W.want, { drop: .4 * k, lunge: -1.2 * k, pitch: -.1 * k, flare: .4 * k, neck: .95, ik: 1, front: 1 }); W.rate = 7;
        W.hasAim = true; W.aim.set(m.pos.x + f.x * 8.8 + f.z * s, 8.4 + k, m.pos.z + f.z * 8.8 - f.x * s);
        F.em = (F.em || 0) - dt; if (F.em <= 0) { F.em = .05; g.vfxSparks?.(W.jaw.clone(), 3, { cols: [0xffd27a, 0xff7a2a], speed: [1, 4], life: [.25, .5], width: .07, drag: 3, grav: -2 }); }
        return;
      }
      if (!F.lit) {
        F.lit = true; const f = fwdOf(m).clone(), d = clamp(dist(p.pos, m.pos), 12.5, 17), half = 10.5;
        F.from = V(m.pos.x + f.x * d - f.z * half * F.sgn, 0, m.pos.z + f.z * d + f.x * half * F.sgn); F.dir = V(f.z * F.sgn, 0, -f.x * F.sgn); F.len = half * 2;
        F.spot.pos.copy(F.from); g.storyStartWyrmBreath?.(m, F.spot);
        const br = g._slState && g._slState.breath; if (br) br.free = true;
        g.worldReact?.(F.from, { r: 4.2, force: .7, kind: 'fire', dir: F.dir }); g.bfxFire?.(F.from, F.dir, F.len, 4.2, 3.4, run, 0); g.bfxScorch?.(F.from, F.dir, F.len, 4.4, run, 0);
        sfx(g, 'dragon_fire', .85, 1);
      }
      const u = clamp((F.t - wind) / run, 0, 1);
      F.spot.pos.copy(F.from).addScaledVector(F.dir, F.len * u);
      Object.assign(W.want, { drop: 1.1, lunge: .7, pitch: .08, flare: .18, neck: 1 }); W.rate = 7;
      _a.subVectors(F.spot.pos, m.pos).setY(0).normalize(); W.aim.set(m.pos.x + _a.x * 11, 5.2, m.pos.z + _a.z * 11);
      g.screenShake = Math.max(g.screenShake || 0, .09);
      if (!F.struck && u < 1 && p.pos.y < 2 && dist(p.pos, F.spot.pos) < 2.7) { F.struck = true; g.bossHit(m, 1.7, 'Ember Tide'); }
      if (u >= 1 && !F.off) { F.off = true; g.storyStopWyrmBreath?.(); }
      if (F.t > wind + run + .45) { F.off = false; F.go('stalk'); }
    },
    // ---- dive: once in a while he takes the sky, and the arena changes ends
    dive(g, B, F, dt, first) {
      const m = B.m, W = m._wr, p = g.player;
      if (first) {
        F.ph = 0; F.pt = 0; clip(g, B, 'TakeOff'); sfx(g, 'dragon_wings', .72, 1.04); W.hasAim = false;
        Object.assign(W.want, { drop: 1.4, lunge: 0, pitch: 0, flare: 0, neck: 0, ik: 1, front: 1, roll: 0 }); W.rate = 7;
      }
      F.pt += dt; const ph = (n) => { F.ph = n; F.pt = 0; };
      if (F.ph === 0) {
        if (F.pt > .4) { if (!F.a) { F.a = 1; Object.assign(W.want, { drop: 0, ik: 0 }); g.spawnDustBillow?.(m.pos.x, m.pos.z, 5, 2.6); g.spawnDebrisBurst?.(m.pos.x, m.pos.z, 20, 11, 0xc2a273, { rim: 4, up: 3, scale: .22, spread: 1, life: 1.2 }); } }
        m.hover = sm((F.pt - .42) / .85) * 7.5; g.opFace(m, p.pos.x, p.pos.z, dt, 2.4);
        if (F.pt > 1.25) {
          F.a = 0; const d = V(p.pos.x - m.pos.x, 0, p.pos.z - m.pos.z), dl = d.length() || 1; d.divideScalar(dl); F.dir = d.clone(); F.from = V(m.pos.x, 0, m.pos.z);
          const to = V(p.pos.x + d.x * 15, 0, p.pos.z + d.z * 15); inArena(B.arena, to, 2.5); F.to = to; F.len = Math.max(18, dist(to, F.from) + 4);
          F.dir.set(to.x - F.from.x, 0, to.z - F.from.z).normalize(); F.struck = false;
          F.burn = g.bfxDiveBurn?.(F.from, F.dir, { warn: 1.25, len: F.len, width: 7, onPass: (u0, u1) => {
            if (F.struck) return; const x = p.pos.x - F.from.x, z = p.pos.z - F.from.z, along = (x * F.dir.x + z * F.dir.z) / F.len, across = Math.abs(x * F.dir.z - z * F.dir.x);
            if (along >= u0 - .03 && along <= u1 + .03 && across <= 3.5) { if (seize(g, B, F, along)) return; F.struck = true; if (B.dive) B.dive.struck = true; g.bossHit(m, 2.2, 'Dive Burn'); }
          } });
          B.dive = F.burn ? { st: 'dive', from: F.from, dir: F.dir, burn: F.burn, struck: false } : null;         // what the parry ring reads
          g.showBossCast?.(m, 'Dive Burn', 'Parry as the ring closes, or get off the line!', 1.25); clip(g, B, 'Fly');
          if (!B.said.line) { B.said.line = true; F.say('bo_lyra_line', 'The red line! Get out of its path!', 3); }
          ph(1);
        }
      } else if (F.ph === 1) {
        m.hover = 7.5 + Math.sin(F.pt * 4) * .3; g.opFace(m, m.pos.x + F.dir.x, m.pos.z + F.dir.z, dt, 6);
        const back = sm(F.pt / 1.1) * 3; m.pos.x = F.from.x - F.dir.x * back; m.pos.z = F.from.z - F.dir.z * back;
        if (F.pt > 1.12) {
          clip(g, B, 'Dive'); sfx(g, 'dragon_roar_flyby', .7, 1); F.s = V(m.pos.x, 0, m.pos.z);
          // his jaws and the fire reach the hero together, so a parry has something to hit
          const K = catcher(), al = (p.pos.x - F.from.x) * F.dir.x + (p.pos.z - F.from.z) * F.dir.z, len = dist(F.to, F.s), eta = F.burn && g.bfxDiveEta ? g.bfxDiveEta(F.burn, al / F.len - .03) : .3;
          F.pow = K ? clamp(Math.log(clamp((al - K.T.reach + 3) / len, .02, .9)) / Math.log(clamp(eta / .98, .1, .9)), 1.4, 3) : 2; ph(2);
        }
      } else if (F.ph === 2) {
        const u = clamp(F.pt / .98, 0, 1), e = Math.pow(u, F.pow || 2); m.pos.x = F.s.x + (F.to.x - F.s.x) * e; m.pos.z = F.s.z + (F.to.z - F.s.z) * e;
        m.hover = 7.5 - 4.4 * Math.sin(Math.min(1, u * 1.6) * Math.PI * .5); W.want.roll = Math.sin(u * Math.PI) * .2;
        { const f = fwdOf(m), near = 1 - sm((u - .55) / .25); W.hasAim = near > .02; W.rate = 14; W.want.neck = near; W.want.pitch = .2 * near; W.want.nod = .1; W.aim.set(m.pos.x + f.x * 12, 1.7 + m.hover * .12, m.pos.z + f.z * 12); }      // head down, along the line
        if (u >= 1) { clip(g, B, 'Land'); W.want.roll = 0; W.hasAim = false; B.dive = null; ph(3); }
      } else {
        // banks round as he comes down, so he lands already turning to face you
        g.opFace(m, p.pos.x, p.pos.z, dt, 2.2 + F.pt * 2); m.hover = 3.1 * (1 - sm(F.pt / .62));
        if (F.pt > .62 && !F.a) { F.a = 1; m.hover = 0; Object.assign(W.want, { ik: 1, drop: 1.8 }); W.rate = 14; sandburst(g, m.pos.x, m.pos.z, 1.1); sfx(g, 'dragon_stomp', .9, .86); g.screenShake = Math.max(g.screenShake || 0, .6); g.vfxGroundRing?.(V(m.pos.x, 0, m.pos.z), 4, 13, 0xffa05a, 0xfff0d0, .6); }
        if (F.pt > 1.15) { F.a = 0; F.go('stalk'); }
      }
    },
    // ---- caught: her weapon stops his jaws, and he goes over her head (mmo_ignaroth.js plays it)
    caught(g, B, F, dt) { const C = B.dive; C.t += dt; catcher().run(g, B.m, C, dt); if (F.step === 'caught') inArena(B.arena, g.player.pos, .4); },
    // ---- half way: the second roar calls the brood
    rage(g, B, F, dt, first) {
      const W = B.m._wr;
      if (first) { F.angry = true; F.head = false; B.arena.hot = 1.7; clip(g, B, 'Roar'); sfx(g, 'dragon_roar_fierce', .9, 1.02); g.cvLightningFlash?.(1); banner('IGNAROTH ENRAGED', 'The brood answers its call', F.gauge, 'danger pop'); }
      const k = sm(F.t / .45) * (1 - sm((F.t - 1.5) / .4));
      Object.assign(W.want, { pitch: -.05 * k, flare: .8 * k, drop: -.3 * k, neck: 0, lunge: 0, ik: 1, front: 0 }); W.hasAim = false; W.rate = 7;
      if (F.t > .6 && !F.b) { F.b = 1; g.screenShake = Math.max(g.screenShake || 0, .6); g._op.wave = (g._op.wave || 2) + 1; try { g.prologueWave([['meadow_slime', 1], ['field_rat', 1], ['meadow_slime', 1]], 1.1); } catch (e) { /* no brood */ } }
      if (F.t > 1.95) F.go('stalk');
    }
  };

  function startFight(g, B) {
    const O = g._op, m = B.m, touch = document.body.classList.contains('touch-ui') || !!(window.CR_WEAK && CR_WEAK.on);
    g._cvKit = true;                                                       // the whole combat kit, whatever was skipped before
    rigOf(m); makeHead(g, m); if (m._aura) m._aura.mesh.scale.setScalar(1e-4);     // the split ground under him says it better than a rune ring
    const F = B.fight = {
      t: 0, step: 'roar', once: false, i: 0, dmg: 0, gauge: 0, angry: false, head: false, total: 0, cap: touch ? T.touchCap : T.cap, hp0: m.hp,
      go(s) { F.step = s; F.home = F.mark || F.home; F.t = 0; F.once = false; F.mark = s === 'stuck' ? F.mark : null; F.tele = false; F.b = 0; if (s !== 'dive') F.a = 0; },
      next() { if (F.gauge >= T.half && !F.angry) return 'rage'; return T.order[F.i++ % T.order.length]; },
      say(id, text, s) { try { const u = UI(); if (id && u.voiced) u.voiced(g, id, u.LYRA[0], u.LYRA[1], text, s, 2500); else if (u.talk) u.talk(u.LYRA[0], u.LYRA[1], text, s); } catch (e) { /* silent */ } }
    };
    if (O) O.wyrmFight = true;
  }

  const guard = { damagePlayer: GP.damagePlayer, staggerMob: GP.staggerMob };
  const thrown = (g) => { const B = g._op && g._op.boss; return !!(B && B.fight && B.fight.step === 'caught'); };
  Object.assign(GP, {
    damagePlayer() { if (thrown(this)) return 0; return guard.damagePlayer.apply(this, arguments); },
    staggerMob(m) { if (m && m._opWyrm && thrown(this)) return false; return guard.staggerMob.apply(this, arguments); },
    // the point a player should be aiming at (tests and auto-aim)
    _bossAimAt(m) { return m && m._head ? m._head.pos : m && m.pos; },

    opStand(dt, lite) {
      const O = this._op, B = O.boss, m = B.m, p = this.player;
      if (!m || m.dead) { this.opSetState('seal'); return; }
      if (!B.arena) wyrmLand(this, B);
      if (!rigOf(m)) return orig.opStand.apply(this, arguments);
      if (!B.fight) startFight(this, B);
      const F = B.fight, H = m._head;
      F.total += dt; F.t += dt; B.standT = F.total; B.waveT = 99; B.st = Math.min(B.st, 20);
      const touch = F.cap === T.touchCap, slow = window.CR_FPS && CR_FPS.now && CR_FPS.now < 15 && F.total > (touch ? 14 : 24);
      const held = F.step === 'caught';                                   // nothing cuts in while he is in the air
      if (!held && F.gauge >= 1 && (F.step !== 'stuck' || !(H.cc && H.cc.st === 1))) return endStand(this, B);
      if (!held && (F.total > F.cap || slow)) { B.saidClimax = true; F.say('bo_lyra_climax', "I can't hold it any longer. Take my light!", 3.5); this.storyStopWyrmBreath?.(); return endStand(this, B); }
      // the ultimate, offered once the hero has seen how he fights
      const awake = (p._overdriveT || 0) > 0;
      if (!B.ultGiven && F.total > 11 && F.step === 'stuck') { B.ultGiven = true; if (!awake) { p.synergy = 100; F.say('bo_lyra_ult', 'Your power is surging! Unleash your ultimate on it!', 3.5); } }
      if (B.ultGiven && !B.ultUsed && awake) B.ultUsed = true;
      this.opUltCall(B.ultGiven && !B.ultUsed && !awake && (p.synergy || 0) >= 100);
      if (F.gauge >= T.half && !F.angry && F.step === 'stalk') F.go('rage');

      const first = !F.once; F.once = true; if (F.step !== 'stuck') m._wr.want.nod = .15; m._wr.want.wide = F.step === 'stuck' || (F.step === 'bite' && F.t > .3) ? 1 : 0;
      const at = F.step; STEPS[at](this, B, F, dt, first);
      if (F.step === at) act(this, m, F, at, dt, { up: at === 'bite' ? .92 * (F.angry ? .86 : 1) : 1, hit: at === 'bite' ? .92 * (F.angry ? .86 : 1) + .15 : 1.02, lit: F.lit && !F.off, air: H && H.cc && H.cc.st === 1, pass: F.ph === 2, land: F.ph === 3 && F.a });
      if (!B.fight) return;
      B.step = F.step === 'dive' ? ['takeoff','aim','dive','land'][F.ph || 0] : F.step; B.dir = F.dir; B.from = F.from;
      if (F.step === 'caught') banner('DIVE BROKEN', 'Its head comes down in front of you', F.gauge, 'gold');
      else if (F.step !== 'stuck' && F.step !== 'rage') banner('BREAK IGNAROTH', F.step === 'slam' ? 'Jump the wave' : F.step === 'sweep' ? 'Roll through the fire' : F.step === 'dive' ? 'Parry as the ring closes · or get off the line' : F.step === 'bite' ? 'Dodge, then hit the head' : 'Cut its claws · wait for the bite', F.gauge, 'gold');
      placeHead(this, B, dt);
      if (F.step !== 'caught') keepClear(this, B);
    },

    opCamera(B, dt) {
      const F = B.state === 'stand' && B.fight;
      if (!F) { if (B.fcam) { B.fcam = 0; } return orig.opCamera.apply(this, arguments); }
      const p = this.player, m = B.m, C = T.cam, W = m._wr, H = m._head, D = B.dive;
      if (F.step === 'caught' && D && D.shot && !D.shot.off) { catcher().cam(this, m, D, dt); if (!D.shot.off) return; }
      if (B.cam0 == null) B.cam0 = { zoom: this.cameraZoom, pitch: this.cameraPitch == null ? .6454 : this.cameraPitch, fov: this._baseFov || 44 };
      const flying = (m.hover || 0) > 2, down = F.step === 'stuck', aspect = this.camera?.aspect || 1.78, tight = clamp((1.65 - aspect) * 5, 0, 4);
      B.fcam = Math.min(1, (B.fcam || 0) + dt * .9);
      const k = 1 - Math.exp(-dt * (1.2 + 1.6 * B.fcam));
      // shoulder: whichever side of the hero the camera is already on
      if (B.camSide == null) B.camSide = 1;
      this.opCamFace({ pos: _a.set(m.pos.x, 0, m.pos.z).clone() }, dt * (flying ? .45 : .62), B.camSide * (down ? 1.08 : C.yaw));
      const zoom = (flying ? C.zoom + 7.5 : down ? C.zoom - 3.6 + p.pos.y * .55 : C.zoom + clamp(dist(p.pos, m.pos) - 13, 0, 6) * .5) + tight;
      this.cameraZoom += (zoom - this.cameraZoom) * k;
      this.cameraPitch += ((flying ? .3 : down ? .2 : C.pitch) - this.cameraPitch) * k;
      this._baseFov += ((down ? C.fov - 3 : C.fov) - this._baseFov) * k;
      const gy = this.terrainVisualHeight?.(p.pos.x, p.pos.z) || 0, look = this._camLookTarget && this._camLookTarget === B.look ? B.look : (this._camLookTarget = B.look = V(p.pos.x, gy + 2, p.pos.z));
      const jaw = W ? W.jaw : m.pos, share = down ? .5 : .36;
      const lx = p.pos.x + (jaw.x - p.pos.x) * share, lz = p.pos.z + (jaw.z - p.pos.z) * share;
      const ly = gy + 1.35 + p.pos.y * .75 + clamp((flying ? m.hover + 5 : jaw.y - gy) - 1.35 - p.pos.y, 0, 12) * (down ? .3 : .46);
      // his roar lifts the head out of the picture: look up and step back, by no more than he needs
      const cam = this.camera; let lift = 0; if (W && !flying && !down && cam) { const q = V(jaw.x, jaw.y + 2.6, jaw.z).project(cam); if (q.z < 1) lift = clamp((q.y - .62) * 2.2, 0, 1); if (F.step === 'roar') lift = Math.max(lift, .75); }
      B.lift = (B.lift || 0) + (lift - (B.lift || 0)) * (1 - Math.exp(-dt * (lift > (B.lift || 0) ? 5 : .7))); this.cameraZoom += B.lift * dt * 9;
      const s = 1 - Math.exp(-dt * 4.5); look.x += (lx - look.x) * s; look.y += (ly + 3.4 * B.lift - look.y) * s; look.z += (lz - look.z) * s;
      this._camLookBlend = Math.min(1, (this._camLookBlend || 0) + dt * 1.6);
    },

    updateBossOpening(dt) {
      const B = this._op && this._op.boss;
      const r = orig.updateBossOpening.apply(this, arguments);
      if (!B) return r;
      const m = B.m;
      if (B.arena) {
        if ((B.state === 'seal' || B.state === 'retreat' || B.state === 'done') && !B.arena.end) B.arena.end = .001;
        tickArena(this, B.arena, dt);
        if (B.arena.gone) B.arena = null;
      }
      // the light takes the burns with it: those of the fight as the climax starts, and what the last blow cut before the beach is calm again
      if ((B.state === 'climax' && !B.swept) || ((B.state === 'retreat' || B.state === 'done') && B.swept !== 2)) {
        B.swept = B.state === 'climax' ? 1 : 2; for (const q of (this._super && this._super.gouges) || []) q.dur = Math.min(q.dur, q.age + 2.6);
      }
      if (B.state !== 'stand' && B.fight) { B.fight = null; letGo(B); dropHead(this, m); }
      if (!m || m.dead || !m.glbNode || B.state === 'done') return r;
      // the body layer also carries the scenes around the stand: planted feet, a head that looks where it breathes
      if (B.state === 'broken' || B.state === 'climax' || B.state === 'arrive') {
        const W = rigOf(m);
        if (W) {
          const ly = this.aiAllies && this.aiAllies[0] && this.aiAllies[0].pos || this.player.pos;
          if (B.state === 'climax') {
            const br = this._slState && this._slState.breath, k = W.br = (W.br || 0) + ((br ? 1 : 0) - (W.br || 0)) * (1 - Math.exp(-dt * 3.5));
            // He rears, then drives his neck out and down at the dome. The roar clip throws the head about under the flame, so he
            // stands in his own stance; and the mouth stays ahead of his chest, or the neck has to fold back on itself.
            const far = clamp(dist(ly, m.pos) - 4.2, 12.6, 14.6);
            Object.assign(W.want, { ik: 1, front: 1, drop: -.2 + .9 * k, lunge: -.6 + 1.1 * k, pitch: -.06 + .12 * k, flare: .5 - .2 * k, neck: .9, roll: 0, nod: .1, wide: 0 }); W.rate = 4;
            _a.set(ly.x - m.pos.x, 0, ly.z - m.pos.z).normalize(); W.hasAim = true; const out = 11.4 + (far - 11.4) * k; W.aim.set(m.pos.x + _a.x * out + Math.sin(W.t * 2.6) * .14 * k, 11.6 - 5.4 * k, m.pos.z + _a.z * out + Math.cos(W.t * 2.1) * .14 * k);
          } else { Object.assign(W.want, { ik: B.state === 'broken' && (m.hover || 0) < .2 ? 1 : 0, neck: 0, drop: 0, lunge: 0, pitch: 0, flare: 0, roll: 0, front: 1, wide: 0 }); W.hasAim = false; W.rate = 5; W.br = 0; }
        }
      } else if (m._wr && B.state !== 'stand') { Object.assign(m._wr.want, { ik: 0, neck: 0, drop: 0, lunge: 0, pitch: 0, flare: 0, roll: 0 }); m._wr.hasAim = false; }
      if (m._wr) { m._wr.calm = B.state !== 'stand'; poseWyrm(this, m, dt); }
      return r;
    },

    opForceFinish() {
      const B = this._op && this._op.boss;
      if (B) { if (B.m) { letGo(B); dropHead(this, B.m); } B.fight = null; if (B.arena && !B.arena.gone) { this.scene.remove(B.arena.grp); B.arena = null; } }
      return orig.opForceFinish.apply(this, arguments);
    },

    updateEntityPose(ent, dt) {
      if (ent._wr) unpose(ent._wr);
      return orig.updateEntityPose.apply(this, arguments);
    },

    ccApply(m, tag, o, caster) {
      if (m && m._wyrmHead) {
        const B = live(this), F = B && B.fight;
        if (!F || F.step !== 'stuck' || F.slam || tag === 'vacuum') return false;
        const was = m.cc && m.cc.st === 1, r = orig.ccApply.apply(this, arguments);
        if (r && tag === 'launch' && !was) {
          stats.launches++; F.air = 0; sandburst(this, m.pos.x, m.pos.z, .7); sfx(this, 'dragon_growl', .8, 1.25);
          this.cameraKick?.(m.pos, 1.6); this.fovPunch?.(2);
        }
        return r;
      }
      return orig.ccApply.apply(this, arguments);
    },

    applyDamageToMonster(mob, dmg, heavy, attacker) {
      const B = live(this);
      if (!B || !mob || (mob !== B.m && mob !== B.m._head) || !B.m._head) return orig.applyDamageToMonster.apply(this, arguments);
      const m = B.m, H = m._head, F = B.fight, a = Array.prototype.slice.call(arguments);
      if (F && F.step === 'caught') return;                 // nothing else reaches him in the air
      if (mob === m) {                                     // an area hit reaches his body: it counts once, through the head or claw
        if (performance.now() - (F.hitAt || 0) < 40) return;
        a[0] = H;
      }
      const hp = H.hp, r = orig.applyDamageToMonster.apply(this, a), dealt = Math.max(0, hp - H.hp);
      H.hp = H.maxHp; H.posture = 0; H.dead = false;
      if (!dealt) return r;
      F.hitAt = performance.now(); stats.hits++;
      const k = (F.head ? T.headK : T.clawK) * (/ranger|arcanist/.test(this.player.classId) ? T.rangedK : 1); F.dmg += dealt * k;
      F.gauge = clamp(F.dmg / (m.maxHp * T.gauge), 0, 1); m.hp = Math.max(1, F.hp0 - (F.hp0 - m.maxHp * .34) * F.gauge); m.aggroTimer = 5;
      const W = m._wr, from = (attacker && attacker.pos) || this.player.pos;
      if (W && F.head) { _a.set(H.pos.x - from.x, 0, H.pos.z - from.z).normalize(); W.joltV.addScaledVector(_a, 7 + Math.min(9, dealt * .05)).y += (Math.random() - .3) * 4; const s = _a.x * Math.cos(m.yaw) - _a.z * Math.sin(m.yaw); kick(W, .5, 0, -s * .3, _a.x * Math.sin(m.yaw) + _a.z * Math.cos(m.yaw)); }
      return r;
    }
  });

  // where the target is this frame: the head while it is down, the near paw otherwise
  function placeHead(g, B, dt) {
    const F = B.fight, m = B.m, H = m._head, W = m._wr, p = g.player; if (!H || !F) return;
    H.stunTimer = .25; H.attackAnimTimer = 0; H.windupTimer = 0; H.hover = 0; if (H.meshRoot) H.meshRoot.visible = false;
    if (F.step === 'stuck') {
      const dx = H.pos.x - F.home.x, dz = H.pos.z - F.home.z, d = Math.hypot(dx, dz);
      if (d > T.headRoam) { H.pos.x = F.home.x + dx / d * T.headRoam; H.pos.z = F.home.z + dz / d * T.headRoam; }
      const c = H.cc;
      if (c && c.st === 1) {
        if (c.y > T.headTop) { c.y = T.headTop; c.vy = Math.min(c.vy, 0); }
        F.diving = !!c.slam; F.flew = Math.max(F.flew || 0, c.y);
      } else if (F.flew > .8) {                                 // it has come down: hard, if it was driven down
        const hard = F.diving; F.flew = 0; F.diving = false;
        sandburst(g, H.pos.x, H.pos.z, hard ? 1.35 : .8); g.screenShake = Math.max(g.screenShake || 0, hard ? .6 : .3); sfx(g, 'dragon_stomp', hard ? .9 : .6, .95);
        if (hard) {
          stats.slams++; F.slam = .001; F.dmg += m.maxHp * T.gauge * T.slamBonus; F.gauge = clamp(F.dmg / (m.maxHp * T.gauge), 0, 1);
          g.spawnGroundGouge?.(H.pos, { radial: true, width: 8, length: 8, color: 0xff6a2a, surface: 1, dur: 3.6 }); g.vfxGroundRing?.(H.pos.clone(), 1.5, 10, 0xffc27a, 0xfff4dc, .5); g.cameraKick?.(H.pos, 3.2);
        }
      }
    } else {
      const far = (m.hover || 0) > 1.5, f = fwdOf(m).clone();
      if (far || !W.feet[0].set) { H.pos.set(m.pos.x + f.x * 9, 0, m.pos.z + f.z * 9); }
      else {
        const a = W.feet[0].p, b = W.feet[1].p, da = dist(a, p.pos), db = dist(b, p.pos);
        if (F.paw == null || Math.abs(da - db) > 1.6) F.paw = da < db ? 0 : 1;
        const q = F.paw ? b : a; H.pos.set(q.x + f.x * 1.3, 0, q.z + f.z * 1.3);
      }
      H.cc = null;
    }
    if (H.kbVel) H.kbVel.set(0, 0, 0);
    if (H.meshRoot) H.meshRoot.position.copy(H.pos);
  }
  // he is solid: nobody ends up beneath him, and the fight stays on the sand
  function keepClear(g, B) {
    const m = B.m, p = g.player, A = B.arena;
    if ((m.hover || 0) < 2.6) {
      const R = T.body, f = fwdOf(m), x = p.pos.x - m.pos.x, z = p.pos.z - m.pos.z, lz = x * f.x + z * f.z, s = clamp(lz, R.z0, R.z1);
      let ox = x - f.x * s, oz = z - f.z * s; const d = Math.hypot(ox, oz);
      if (d < R.r) {
        if (d < .05) { ox = f.x; oz = f.z; } else { ox /= d; oz /= d; }
        p.pos.x = m.pos.x + f.x * s + ox * R.r; p.pos.z = m.pos.z + f.z * s + oz * R.r;
      }
    }
    if (A) inArena(A, p.pos, .4);
    if (p.meshRoot) { p.meshRoot.position.x = p.pos.x; p.meshRoot.position.z = p.pos.z; }
  }

  // the arena opens under him on touchdown (built a little earlier, so nothing hitches)
  function wyrmLand(g, B) {
    if (!B.arena) B.arena = makeArena(g, B.ax != null ? B.ax : B.m.pos.x + 7, B.az != null ? B.az : B.m.pos.z, B.land || B.m.pos);
    B.arena.grp.visible = true;
    sandburst(g, B.m.pos.x, B.m.pos.z, 1.3);
  }
  // Shaders are linked in the background while he crosses the bay, then each is drawn once off screen.
  // Left to their first use they all land on the frame he touches down (0.4 s + 0.25 s standing still).
  function warm(g, objs) {
    const r = g.renderer; if (!r || !r.prelink || !g.warmStoryDraw) return;
    const held = new Map(), stage = new THREE.Scene(), live = g.fxOn && g.composer && g.composer.readBuffer, jobs = [];
    const lights = () => { stage.children.length = 0; g.scene.traverseVisible((o) => { if (o.isLight) stage.children.push(o); }); stage.fog = g.scene.fog; stage.environment = g.scene.environment; return stage.children.length; };
    const link = (o) => {
      const tm = r.toneMapping, rt = r.getRenderTarget(); lights();
      r.toneMapping = live ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      try { r.setRenderTarget(live || null); r.prelink(stage, g.camera, [o], held); } finally { r.setRenderTarget(rt); r.toneMapping = tm; }
    };
    for (const o of objs) {
      jobs.push([0, () => link(o)]);
      if (o.castShadow) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), q = Object.create(o); d.side = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][o.material.side]; q.material = d; jobs.push([0, () => { const tm = r.toneMapping; lights(); r.prelink(stage, g.camera, [q], held); r.toneMapping = tm; }]); }
    }
    for (const o of objs) jobs.push([1, () => { const n = lights(); g.warmStoryDraw(stage, [Object.create(o)], n); }]);
    let i = 0, pause = false;
    const next = () => {
      if (i >= jobs.length) { setTimeout(() => held.forEach((drop) => drop()), 8000); return; }
      if (jobs[i][0] && !pause) { pause = true; setTimeout(next, 1100); return; }
      try { jobs[i++][1](); } catch (e) { /* first use instead */ }
      setTimeout(next, 70);
    };
    next();
  }
  window.CR_WYRM.prepare = (g, B) => {
    if (B.arena) return;
    const A = B.arena = makeArena(g, B.ax, B.az, B.land), S = window.CR_SLASHFX && window.CR_SLASHFX.meshes ? window.CR_SLASHFX.meshes(g) : [];
    const ring = window.CR_IGNAROTH && CR_IGNAROTH.catcher && CR_IGNAROTH.catcher.prime(g);
    warm(g, [A.rocks[0].im, A.ground, ...S, ...(ring ? [ring] : []), ...(window.CR_SIG && CR_SIG.prime ? CR_SIG.prime(g) : []), ...(g._guardShield ? [g._guardShield] : [])]);
  };
  window.CR_WYRM.landed = wyrmLand;
  // the same body and the same rock, for the fight in his crater (mmo_ignaroth.js)
  window.CR_WYRM.lib = { rigOf, pose: poseWyrm, unpose, act, kick, sandburst, sfx, shardGeo, makeArena, tickArena };
})();
