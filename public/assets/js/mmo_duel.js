/* =============================================================================
 * CHRONO-RIFT  -  DUELS  (zone bosses)
 *
 * A zone boss is a few metres tall, so it is fought like a rival, not like a
 * mountain: read the attack, parry or dodge it, break its guard, then launch the
 * boss itself and juggle it.
 *
 *  - Every attack is posed on the boss's own skeleton (cap, tongue, belly, fists),
 *    not on one shared swing clip. A golden glint = it can be parried. A red mark
 *    on the ground = get out, or jump.
 *  - Heavy attacks leave the boss stuck for a moment. Hits then wear its guard
 *    down much faster. Parries and perfect dodges do most of the work.
 *  - Guard broken: the boss can be launched, juggled, slammed and relaunched once,
 *    then it gets up and the duel goes on.
 *  - The arena answers back: giant toadstools burst out of the ground. Jump off one
 *    to spring over an attack. He bounces between them too, and the one he is about
 *    to land on glows: cut it down first and he falls flat on his face.
 *
 *  ?duel=old keeps the previous fight. Tuning: window.CR_DUEL.T
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !window.CR_BREAK || !window.CR_FUNGI) return;
  if (new URLSearchParams(location.search).get('duel') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype, B = window.CR_BREAK.T;
  const KEYS = ['updateBossAI','updateMMOWorld','updateEntityPose','updateMobVisualsPost','staggerMob','ccApply','ccFx','onPerfectDodge','perfectParry','onBossPhase','jump','useSkill',
    'applyDamageToMonster','ensureMobModel','mqRiseTick','mqFinale'];
  const orig = {}; for (const k of KEYS) orig[k] = GP[k];

  const T = {
    guard: 165, guardGrow: 1.12,          // guard to break, and how much it stiffens after each break
    dodge: 26, parryExtra: 10, openHit: 8, // guard damage: a perfect dodge, on top of a parry, a hit while he is stuck
    broken: 4.4, lifts: 2, air: 5.5, open: 1.35,                // seconds he reels; launches allowed per break
    gap: [.95, .7, .5],                   // pause between attacks, by phase
    turn: 3.4, walk: 3.3,
    camGround: 13.6, camAir: 15.4,
    springs: 5, springAt: 8.6, frame: 9, frameAt: 14.5, regrow: 13, springVy: 15.5
  };
  const stats = { parries: 0, dodges: 0, breaks: 0, launches: 0, springs: 0, felled: 0, moves: {} };
  window.CR_DUEL = { T, stats };

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const EASE = { s: sm, hit: (x) => x * x * x, out: (x) => 1 - (1 - x) ** 3, lin: (x) => x };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sfx = (g, n, pos, rate, vol) =>
    g.audio?.playBossCue?.(n, rate, vol, pos) || g.audio?.playAt?.(n, pos, rate, vol, 60);

  // ================================================================ the attacks
  // Keys: [time, pose, ease]. Pose values: bend (forward), lean (to his right), turn (to his left), nod, hat, hatR,
  // sq (squash), hl / hr (hand targets in metres from his feet, x to his left), tg (tongue out, 0..1).
  const L0 = [1.12, .95, .35], R0 = [-1.12, .95, .35];
  const MOVES = {
    // the great cap swings like a flail, then comes back the other way
    sweep: {
      range: [0, 5.4], w: 3, lock: .5, dur: 2.15, lunge: [[.62, .82, 1.5], [1.2, 1.38, 1.2]],
      keys: [[0, {}], [.5, { turn: -1.15, lean: .3, bend: .1, hat: -.25, hatR: .5, hr: [-1.5, 1.7, -.6], hl: [.3, 1.5, .8] }], [.66, { turn: -1.3, lean: .34, bend: .05, hat: -.35, hatR: .6, hr: [-1.5, 1.8, -.8], hl: [.2, 1.5, .9] }],
        [.84, { turn: 1.25, lean: -.25, bend: .75, hat: .45, hatR: -.7, hr: [.5, 1.1, 1.3], hl: [1.5, 1.5, -.5] }, 'hit'], [1.18, { turn: 1.4, lean: -.3, bend: .5, hat: .1, hatR: -.3, hr: [.3, 1.3, 1.2], hl: [1.5, 1.8, -.8] }],
        [1.4, { turn: -1.2, lean: .25, bend: .8, hat: .5, hatR: .7, hl: [-.5, 1.1, 1.3], hr: [-1.5, 1.4, -.4] }, 'hit'], [1.7, { turn: -.9, lean: .15, bend: .45, hat: .2 }], [2.15, {}]],
      hits: [{ t: .77, shape: 'arc', r: 4.7, arc: 2.7, mult: .8, parry: true, top: 1.9 }, { t: 1.33, shape: 'arc', r: 4.7, arc: 2.7, mult: .8, parry: true, top: 1.9 }]
    },
    // the tongue shoots out; if it misses, it is stuck in the turf and so is he
    lash: {
      range: [3.6, 9.5], w: 3, lock: .74, dur: 2.75, stuck: [.98, 2.3], line: { len: 9.6, w: 1.7 },
      keys: [[0, {}], [.42, { bend: -.42, nod: -.45, hat: -.5, hl: [1.3, 1.5, -.3], hr: [-1.3, 1.5, -.3] }], [.78, { bend: -.55, nod: -.55, hat: -.6, sq: .06, hl: [1.4, 1.6, -.5], hr: [-1.4, 1.6, -.5] }],
        [.9, { bend: .62, nod: .3, hat: .5, tg: 1, hl: [1.2, .8, .9], hr: [-1.2, .8, .9] }, 'hit'], [1.3, { bend: .3, nod: .15, hat: .1, tg: 1, hl: [.5, 1.35, 1.2], hr: [-.5, 1.35, 1.2] }],
        [1.6, { bend: -.12, nod: -.1, hat: -.1, lean: .12, tg: 1, hl: [.4, 1.5, 1.1], hr: [-.4, 1.4, 1.2] }], [1.9, { bend: .25, nod: .1, hat: .1, lean: -.1, tg: 1, hl: [.4, 1.35, 1.2], hr: [-.4, 1.45, 1.1] }],
        [2.24, { bend: -.3, nod: -.2, hat: -.3, tg: 1, hl: [.4, 1.6, .9], hr: [-.4, 1.6, .9] }], [2.42, { bend: -.4, hat: -.4, tg: 0 }, 'out'], [2.75, {}]],
      hits: [{ t: .88, shape: 'line', r: 9.4, w: 1.05, mult: .95, parry: true, top: 2.2 }]
    },
    // he rears up and drives the crown of his cap into the ground, where it sticks
    crown: {
      range: [0, 5.2], w: 2.4, lock: .92, dur: 3.05, stuck: [1.2, 2.5], mark: { at: 2.7, r: 3.5, t: 1.12 }, lunge: [[.95, 1.12, .8]],
      keys: [[0, {}], [.45, { bend: -.4, hat: -.35, hl: [1.3, 2.3, .2], hr: [-1.3, 2.3, .2], sq: .05 }], [.95, { bend: -.62, hat: -.6, nod: -.2, sq: -.09, hl: [1.2, 2.8, -.2], hr: [-1.2, 2.8, -.2] }],
        [1.12, { bend: 1.95, nod: .45, hat: .25, sq: .14, hl: [1.3, .35, 1.1], hr: [-1.3, .35, 1.1] }, 'hit'], [1.3, { bend: 1.85, nod: .4, hat: .4, sq: 0, hl: [1.2, .3, 1.0], hr: [-1.2, .3, 1.0] }],
        [1.65, { bend: 1.78, nod: .4, lean: .16, hat: .4, hl: [1.1, .3, 1.2], hr: [-1.2, .5, .7] }], [2.0, { bend: 1.82, nod: .4, lean: -.16, hat: .4, hl: [1.2, .5, .7], hr: [-1.1, .3, 1.2] }],
        [2.42, { bend: 1.75, nod: .4, lean: .08, hat: .45, sq: .1, hl: [1.1, .25, 1.1], hr: [-1.1, .25, 1.1] }], [2.62, { bend: -.35, hat: -.7, sq: -.08 }, 'out'], [3.05, {}]],
      hits: [{ t: 1.12, shape: 'circle', at: 2.7, r: 3.4, mult: 1.35, top: 1.5, quake: 1 }]
    },
    // a belly drop on the hero's head; the landing rolls outward as a low wave to jump
    drop: { range: [6, 40], w: 2.2, leap: [{ from: .55, to: 1.4, high: 3.8, hero: true }], dur: 2.45, land: { r: 3.3, mult: 1.25, wave: 11 } },
    // from phase two: toadstool to toadstool to hero. Fell the glowing one first and he crashes
    ricochet: { range: [0, 40], w: 0, leap: [{ from: .75, to: 1.5, high: 3.2, stool: 0 }, { from: 1.72, to: 2.6, high: 3.8, stool: 1 }, { from: 2.82, to: 3.65, high: 4.4, hero: true }], dur: 4.7, land: { r: 3.6, mult: 1.4, wave: 12 } }
  };
  const LEAP = { crouch: { sq: .3, bend: .35, hat: .35, hl: [1.2, .6, -.6], hr: [-1.2, .6, -.6] }, rise: { sq: -.16, bend: -.2, hat: .8, hl: [1.3, 2.5, 0], hr: [-1.3, 2.5, 0] },
    fall: { sq: -.05, bend: .5, hat: -.9, hl: [1.6, 2.1, .3], hr: [-1.6, 2.1, .3] }, land: { sq: .42, bend: .3, hat: .8, hl: [1.6, .5, .5], hr: [-1.6, .5, .5] } };
  const POSE = {
    roar: { bend: -.45, nod: -.3, hat: -.5, sq: -.05, hl: [1.6, 2.3, -.2], hr: [-1.6, 2.3, -.2] },
    plunge: { bend: 1.05, nod: .1, hat: .5, sq: .16, hl: [.8, .1, 1.2], hr: [-.8, .1, 1.2] },
    parried: { bend: -.6, nod: -.3, hat: -1, turn: .3, lean: -.2, hl: [1.6, 2.1, -.7], hr: [-1.7, 1.9, -.6] },
    down: { bend: -.15, hat: .3, hl: [1.7, 1.5, .1], hr: [-1.7, 1.4, .1] }
  };
  const FIELDS = ['bend','lean','turn','nod','hat','hatR','sq','tg'];

  // which bosses fight like this (one entry per zone boss as the phases land)
  // Optional per boss: moves, poses, leap, air(s), reel(s), pose(g,m,P,dt), grow(g,m), tick(g,m,D,dt), clear(g,D), special, arena, busy(g), light
  const DUELS = { 'sf/mycelord': { order: ['sweep','lash','crown','drop'], drop: .75, bodyR: .35 } };
  const MV = (m) => (duelOf(m) || {}).moves || MOVES, LP = (m) => (duelOf(m) || {}).leap || LEAP, PO = (m) => (duelOf(m) || {}).poses || POSE;
  const roomOf = (m) => duelOf(m).arena || (m._mqFung ? 11.5 : (m.arenaR || 24) - 3);
  const duelOf = (m) => m && m.bossDef && !m.isWorldBoss && !m._opWyrm && DUELS[m.modelKey];
  const solo = (g) => !g.remotePeers || g.remotePeers.size === 0;
  const active = (m) => m && !m.dead && m._duel;

  // ================================================================ skeleton
  const NAMES = { root: '_rootJoint', sp: ['Spine001','Spine002','Spine003'], head: ['Head001','Head002'], hat: ['Hat001','Hat002','Hat003'],
    tongue: [1,2,3,4,5,6,7].map((n) => 'Tounge00' + n), sh: ['ShoulderL','ShoulderR'], up: ['ArmL001','ArmR001'], lo: ['ArmL002','ArmR002'], hand: ['ArmIKL','ArmIKR'] };
  function rigOf(m) {
    if (m._dr && m._dr.node === m.glbNode) return m._dr;
    const node = m.glbNode; if (!node) return null;
    const all = {}; node.traverse((o) => { if (o.isBone) all[o.name.replace(/_\d+$/, '')] = o; });
    const get = (n) => Array.isArray(n) ? n.map((q) => all[q]) : (all[n] || all[n.replace(/^_/, '')]);
    const R = { node }; for (const k in NAMES) R[k] = get(NAMES[k]);
    const list = []; for (const k in NAMES) list.push(...[].concat(R[k])); if (list.some((b) => !b)) return null;
    R.touched = list; R.q = list.map((b) => b.quaternion.clone()); R.p = list.map((b) => b.position.clone()); R.s = list.map((b) => b.scale.clone()); R.saved = false;
    R.hp = 0; R.hr = 0; R.vp = 0; R.vr = 0; R.last = { bend: 0, turn: 0, y: 0 }; R.tip = V(0, 0, 0); R.tgT = V(0, 0, 0);
    return (m._dr = R);
  }
  function unpose(m) {
    const R = m._dr; if (!R || !R.saved) return;
    for (let i = 0; i < R.touched.length; i++) { const b = R.touched[i]; b.quaternion.copy(R.q[i]); b.position.copy(R.p[i]); b.scale.copy(R.s[i]); }
    R.saved = false;
  }
  const _p = V(0,0,0), _p2 = V(0,0,0), _p3 = V(0,0,0), _s = V(0,0,0), _t = V(0,0,0), X = V(0,0,0), Y = V(0,1,0), Z = V(0,0,0), _a = V(0,0,0), _b = V(0,0,0);
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4();
  function twist(b, axis, ang) {
    if (Math.abs(ang) < 1e-4) return;
    b.parent.matrixWorld.decompose(_p, _q, _s); _q2.copy(_q).invert(); _q3.setFromAxisAngle(axis, ang);
    b.quaternion.premultiply(_q).premultiply(_q3).premultiply(_q2);
  }
  function turnTo(b, from, to) {                    // rotate b so that world direction `from` becomes `to`
    b.parent.matrixWorld.decompose(_p, _q, _s); _q2.copy(_q).invert(); _q3.setFromUnitVectors(from, to);
    b.quaternion.premultiply(_q).premultiply(_q3).premultiply(_q2);
  }
  const at = (b, v) => v.setFromMatrixPosition(b.matrixWorld);
  const setWorld = (b, v) => { M2.copy(b.parent.matrixWorld).invert(); b.position.copy(v).applyMatrix4(M2); };

  function pose(g, m, P, dt) {
    const R = rigOf(m); if (!R) return;
    unpose(m);
    for (let i = 0; i < R.touched.length; i++) { const b = R.touched[i]; R.q[i].copy(b.quaternion); R.p[i].copy(b.position); R.s[i].copy(b.scale); }
    R.saved = true;
    const root = m.meshRoot, k = m.desiredHeight / 5;
    root.updateMatrixWorld(true);
    root.matrixWorld.decompose(_p, _q, _s); X.set(1, 0, 0).applyQuaternion(_q); const up = _t.set(0, 1, 0).applyQuaternion(_q).clone(); Z.set(0, 0, 1).applyQuaternion(_q);
    const x = X.clone(), z = Z.clone();
    if (P.sq) { R.root.scale.x *= 1 + P.sq * .55; R.root.scale.z *= 1 + P.sq * .55; R.root.scale.y *= 1 - P.sq; R.root.updateMatrixWorld(true); }
    M0.copy(R.sp[2].matrixWorld).invert();
    // the hands and shoulders hang off the root in this rig: carry them with the chest
    const loose = [...R.sh, ...R.hand], was = loose.map((b) => b.matrixWorld.clone());
    const W = [.34, .3, .24], H = .12;
    for (let i = 0; i < 3; i++) { const b = R.sp[i]; twist(b, x, P.bend * W[i]); twist(b, z, -P.lean * W[i]); b.updateMatrixWorld(true); twist(b, up, P.turn * W[i]); b.updateMatrixWorld(true); }
    twist(R.head[0], x, P.bend * H + P.nod * .5); twist(R.head[0], up, P.turn * H); R.head[0].updateMatrixWorld(true);
    twist(R.head[1], x, P.nod * .5); R.head[1].updateMatrixWorld(true);
    // the cap is soft: it lags behind him and overshoots
    const y = m._duel ? m._duel.y + (m.cc ? m.cc.y : 0) : 0, L = R.last, st = Math.max(dt, .004);
    R.vp += clamp(-(P.bend + P.nod - L.bend) / st * .55 - (y - L.y) / st * .06, -9, 9) * Math.min(1, dt * 9); R.vr += clamp((P.turn - L.turn) / st * .7, -10, 10) * Math.min(1, dt * 9);
    L.bend = P.bend + P.nod; L.turn = P.turn; L.y = y;
    const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n;
    for (let i = 0; i < n; i++) { R.vp += ((P.hat - R.hp) * 95 - R.vp * 8.5) * h; R.hp += R.vp * h; R.vr += ((P.hatR - R.hr) * 95 - R.vr * 8.5) * h; R.hr += R.vr * h; }
    R.hp = clamp(R.hp, -1.5, 1.5); R.hr = clamp(R.hr, -1.5, 1.5);
    for (let i = 0; i < 3; i++) { const w = [.16, .38, .46][i]; twist(R.hat[i], x, R.hp * w); R.hat[i].updateMatrixWorld(true); twist(R.hat[i], z, R.hr * w); R.hat[i].updateMatrixWorld(true); }
    // carry shoulders and hands
    M1.multiplyMatrices(R.sp[2].matrixWorld, M0);
    loose.forEach((b, i) => { M2.copy(b.parent.matrixWorld).invert().multiply(M1).multiply(was[i]); M2.decompose(b.position, b.quaternion, b.scale); b.updateMatrixWorld(true); });
    for (let s = 0; s < 2; s++) {
      const to = s ? P.hr : P.hl; if (!(to[3] > .01)) continue;
      const hand = R.hand[s], A = R.up[s], F = R.lo[s];
      _a.set(to[0], to[1], to[2]).multiplyScalar(k).applyQuaternion(_q3.setFromRotationMatrix(M0.extractRotation(root.matrixWorld))).add(at(root, _b));
      at(A, _p2); const reach = 1.12 * k, d = _a.distanceTo(_p2); if (d > reach) _a.sub(_p2).multiplyScalar(reach / d).add(_p2);
      const end = at(hand, V(0,0,0)), goal = end.clone().lerp(_a, to[3]);
      // two joints, aimed in turn, twice
      for (let r = 0; r < 2; r++) for (const j of [F, A]) {
        const o = at(j, _p3).clone(), u = end.clone().sub(o).normalize(), v = goal.clone().sub(o).normalize();
        turnTo(j, u, v); j.updateMatrixWorld(true); _q3.setFromUnitVectors(u, v); end.sub(o).applyQuaternion(_q3).add(o);
      }
      hand.parent.matrixWorld.decompose(_p, _q, _s); _q2.copy(_q).invert();
      setWorld(hand, goal); hand.updateMatrixWorld(true);
    }
    tongue(g, m, R, P);
    at(R.hat[2], R.tip); R.tip.addScaledVector(_t.set(0, 1, 0).applyQuaternion(R.hat[2].getWorldQuaternion(_q)), .5 * k);
  }
  // out of the mouth in a taut, slightly rippling line to wherever it was aimed
  function tongue(g, m, R, P) {
    if (P.tg < .01) return;
    const C = R.tongue, n = C.length, from = at(C[0], V(0,0,0)), tip = R.tgT, pts = [], age = m._duel ? m._duel.t : 0;
    const side = V(tip.z - from.z, 0, from.x - tip.x).normalize();
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = from.clone().lerp(tip, u * P.tg);
      v.y -= Math.sin(u * Math.PI) * .5 * (2 - P.tg); v.addScaledVector(side, Math.sin(u * 9 - age * 26) * .13 * Math.sin(u * Math.PI));
      pts.push(v);
    }
    const w = sm(P.tg * 3);
    for (let i = 0; i < n; i++) {
      const b = C[i]; if (i) { const p = at(b, _p3).clone().lerp(pts[i], w); setWorld(b, p); b.updateMatrixWorld(true); }
      const next = C[i + 1]; if (next) at(next, _a); else _a.copy(at(b, _b)).add(_t.set(0, .2, 0).applyQuaternion(b.getWorldQuaternion(_q)));
      const o = at(b, _p2).clone(), u = _a.sub(o).normalize().clone(), v = pts[i + 1].clone().sub(o).normalize();
      if (u.lengthSq() > .5 && v.lengthSq() > .5) { v.lerp(u, 1 - w).normalize(); turnTo(b, u, v); b.updateMatrixWorld(true); }
    }
  }

  // ================================================================ toadstools
  const buildKit = () => window.CR_FUNGI.kit();
  function clearAt(g, x, z, pad) { return !(g.worldObstacles || []).some((o) => o && !o._stool && Math.hypot(o.x - x, o.z - z) < (o.r || .5) + pad); }
  function addStool(g, D, x, z, h, cap, delay, spring) {
    const K = buildKit(), mesh = new THREE.Mesh(K.geo[(D.stools.length * 7) % 3], K.mat.clone());
    mesh.position.set(x, 0, z); mesh.rotation.y = D.stools.length * 2.4; mesh.scale.setScalar(.001); mesh.castShadow = true; mesh.receiveShadow = true;
    g.scene.add(mesh);
    const ob = { x: 1e6, z, r: spring ? .34 : cap * .22, _stool: true, _x: x }; (g.worldObstacles || (g.worldObstacles = [])).push(ob); g.obstacleGridDirty = true;   // parked far away until it stands
    const S = { mesh, x, z, h, cap, t: -delay, spring, up: 0, ob, sq: 0, sv: 0, dead: 0, mark: 0, lean: V((x - D.c.x), 0, (z - D.c.z)).normalize().multiplyScalar(spring ? .05 : -.1) };
    D.stools.push(S); return S;
  }
  function growArena(g, m) {
    const D = m._duel; if (D.grown) return; D.grown = true; if (!g._springTold) { g._springTold = true; g.showLootToast?.('Alt beside a small toadstool: spring up over his attacks'); }
    const lite = g.gfxQuality === 'low' || g._ultraLow, a0 = .4;
    for (let i = 0; i < T.springs; i++) {
      for (let k = 0; k < 6; k++) { const a = a0 + i / T.springs * 6.2832 + (k % 2 ? 1 : -1) * k * .1, r = T.springAt - (k % 3) * .5, x = D.c.x + Math.cos(a) * r, z = D.c.z + Math.sin(a) * r; if (clearAt(g, x, z, 1.2)) { addStool(g, D, x, z, 1.55, 1.45, .12 * i, true); break; } }
    }
    if (m._mqFung && !lite) for (let i = 0; i < T.frame; i++) {
      const a = .15 + i / T.frame * 6.2832, r = T.frameAt + (i % 3) * 1.3, x = D.c.x + Math.cos(a) * r, z = D.c.z + Math.sin(a) * r;
      if (clearAt(g, x, z, 1.4) && Math.abs(x) > 6.5) addStool(g, D, x, z, 3.6 + (i * 37 % 5) * .75, 2.1 + (i * 13 % 4) * .35, .25 + .1 * i, false);
    }
    g.screenShake = Math.max(g.screenShake || 0, .3); sfx(g, 'rock_crumble', m.pos, .8, .5);
  }
  function burst(g, S, hard) {
    if (S.dead > 0) return; S.dead = T.regrow; S.mark = 0;
    const p = V(S.x, (g.terrainVisualHeight?.(S.x, S.z) || 0) + S.h * .8, S.z);
    g.vfxSparks?.(p, hard ? 26 : 16, { cols: [0xb8e6b0, 0x8f78b8, 0xe9f2cf], speed: [1.5, 6], life: [.4, 1.1], grav: -3, drag: 1.6, width: .07, jitter: .6 });
    g.spawnDustBillow?.(S.x, S.z, 2, 1.3); g.spawnDebrisBurst?.(S.x, S.z, 9, 3.4, 0x5c6a5a, { rim: .6, spread: .5, startY: .8, spreadY: .6, up: 5, scale: .6, life: 1.3 });
    sfx(g, 'goo_death', p, 1.1, .5);
  }
  function covers(g, S, D) {
    const cam = g.camera, gy = S.mesh.position.y + (g._camTerrY || 0), cap = _a.set(S.x, gy + S.h * .75, S.z), near = cap.distanceTo(cam.position), R = S.cap / Math.max(1, near) * 1.75;
    if (near < S.cap + 2.2 || near < .74 * cam.position.distanceTo(_b.copy(g.player.pos).setY(gy + 1))) return true;
    cap.project(cam); if (cap.z > 1) return false;
    for (const e of [g.player, D.m]) {
      if (!e) continue; const h = e === g.player ? 1 : 2.4;
      _b.set(e.pos.x, gy + (e.pos.y || 0) + (e === D.m ? D.y + (e.cc?.y || 0) : 0) + h, e.pos.z); if (_b.distanceTo(cam.position) < near + .4) continue;
      _b.project(cam); if (Math.abs(_b.x - cap.x) * cam.aspect < R + (e === D.m ? .16 : .05) && Math.abs(_b.y - cap.y) < R * .55 + (e === D.m ? .24 : .1)) return true;
    }
    return false;
  }
  function tickStools(g, D, dt) {
    for (const S of D.stools) {
      if (S.t < 0) { S.t += dt; if (S.t >= 0) g.spawnDustBillow?.(S.x, S.z, S.spring ? 1 : 2, S.spring ? 1.1 : 2); continue; }
      S.t += dt;
      if (S.dead > 0) { S.dead -= dt; if (S.dead <= 0 && !D.over) S.up = 0; else { S.up = Math.max(0, S.up - dt * 9); } }
      const want = D.over || S.dead > 0 ? 0 : 1;
      if (want) S.up = Math.min(1, S.up + dt * 1.7); else if (D.over) S.up = Math.max(0, S.up - dt * .7);
      const u = S.up, grow = u <= 0 ? 0 : 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;             // overshoots, then settles
      S.sv += (-S.sq * 210 - S.sv * 9) * dt; S.sq += S.sv * dt;
      const k = Math.max(.001, grow), q = clamp(S.sq, -.5, .6);
      S.mesh.visible = u > .001; S.mesh.scale.set(S.cap * k * (1 + q * .5), S.h * k * (1 - q), S.cap * k * (1 + q * .5));
      S.mesh.rotation.x = S.lean.z; S.mesh.rotation.z = -S.lean.x; S.ob.x = u > .5 ? S.ob._x : 1e6;
      // never in front of the fight: a toadstool that covers the hero or the boss on screen turns to a ghost
      const M = S.mesh.material, hide = u > .1 && covers(g, S, D);
      S.fade = (S.fade ?? 1) + ((hide ? .13 : 1) - (S.fade ?? 1)) * Math.min(1, dt * 9); M.opacity = S.fade; M.transparent = S.fade < .98; M.depthWrite = S.fade > .5;
      if (S.spring) { S.mark = Math.max(0, S.mark - dt); const hot = S.mark > 0 ? .5 + .5 * Math.sin(S.t * 11) : 0; S.mesh.material.emissiveIntensity += ((S.mark > 0 ? 1.7 + hot * 1.5 : .55) - S.mesh.material.emissiveIntensity) * Math.min(1, dt * 9); S.mesh.material.emissive.setHex(S.mark > 0 ? 0xffb070 : 0xffffff); }
    }
  }
  function dropArena(g, D) {
    (duelOf(D.m) || D.cfg)?.clear?.(g, D);
    for (const S of D.stools) { S.mesh.parent?.remove(S.mesh); S.mesh.material.dispose(); }
    if (g.worldObstacles) g.worldObstacles = g.worldObstacles.filter((o) => !o._stool); g.obstacleGridDirty = true; D.stools.length = 0;
  }
  // the pool, rocks and little caps of the Fairy Ring make way when he comes out of the ground
  function clearRing(g, on) {
    const r = g._fairyRing || g.scene?.getObjectByName('fairy_ring'); if (r) { g._fairyRing = r; r.visible = !on; }
    // so does the treasure chest beside it, with its pillar of light
    const chests = (g._soc?.chests || []).filter((c) => Math.hypot(c.def.x - 26, c.def.z - 71) < 14);
    for (const c of chests) c._hush = on;
    // their collision circles leave the list for the fight, and come back with them
    if (on) { const gone = (o) => o._ring != null || chests.some((c) => Math.hypot(o.x - c.def.x, o.z - c.def.z) < .05), all = g.worldObstacles || []; g._ringObs = (g._ringObs || []).concat(all.filter(gone)); g.worldObstacles = all.filter((o) => !gone(o)); }
    else if (g._ringObs) { g.worldObstacles = (g.worldObstacles || []).concat(g._ringObs); g._ringObs = null; }
    if (window.CR_RING_GLOW) window.CR_RING_GLOW.value = on ? 0 : 1;
    g.obstacleGridDirty = true; g._duelRing = on;
  }

  // link the toadstool shader and upload its maps while he is still rising, not when they burst out
  let warmed = false;
  function warm(g) {
    if (warmed || !g.renderer) return; warmed = true;
    try { const K = buildKit(), o = new THREE.Mesh(K.geo[0], K.mat); o.castShadow = o.receiveShadow = true; g.renderer.initTexture?.(K.mat.map); g.renderer.initTexture?.(K.mat.emissiveMap); g.renderer.prelink?.(g.scene, g.camera, [o], new Map()); } catch (e) { /* they compile on first sight instead */ }
  }

  // ================================================================ the duel
  function start(g, m) {
    if (m.modelKey === 'sf/mycelord' || m.modelKey === 'qm/tm_azhazel') g.audio?.prepareSfx?.('duels');
    const D = m._duel = { st: 'wait', mv: null, t: 0, cd: 1, y: 0, phase: 0, last: '', lifts: 0, breaks: 0, stools: [], c: V(m.homePos?.x ?? m.pos.x, 0, m.homePos?.z ?? m.pos.z), pose: null, over: false, was: 0, waves: [], engaged: false, moving: false };
    D.m = m; D.cfg = duelOf(m); g._duelNow = { m, D }; (duelOf(m).warm || warm)(g); D.cur = {}; for (const f of FIELDS) D.cur[f] = 0; D.cur.hl = [...L0, 0]; D.cur.hr = [...R0, 0];
    if (duelOf(m).lair && m.roamCamp?.lair) D.c.set(m.roamCamp.lair[0], 0, m.roamCamp.lair[1]);
    if (m._mqFung) { const r = g.mqSites?.().ring; if (r) D.c.set(r.x, 0, r.z); }
    m._guard = T.guard; m._airDrop = duelOf(m).drop; m._bodyR = duelOf(m).bodyR;
    // open = the combo system may launch and juggle him. Read live, so nothing has to be kept in step
    Object.defineProperty(m, '_open', { configurable: true, get() { return !m.dead && ((m.staggerTimer > .05 && m._staggerSpan > 1) || !!(m.cc && m.cc.st)); } });
    D.nextHit = () => { const mv = D.mv && MV(m)[D.mv.id]; if (!mv) return null; const h = (D.mv.hits || []).find((q) => !q.done); return h ? { t: h.t, parry: !!h.parry, near: h.r + .6, flee: h.parry ? 0 : h.r + 1.5, jump: h.jump, key: h } : null; };
    D.markedStool = () => D.stools.find((S) => S.mark > 0 && S.dead <= 0);
    return D;
  }
  const phaseOf = (m) => { const k = m.hp / m.maxHp; return k > .66 ? 0 : k > .33 ? 1 : 2; };

  function begin(g, m, id) {
    const D = m._duel, d = MV(m)[id]; stats.moves[id] = (stats.moves[id] || 0) + 1;
    D.st = 'attack'; D.t = 0; D.last = id;
    const mv = D.mv = { id, hits: (d.hits || []).map((h) => Object.assign({}, h)), leg: -1, yaw: m.yaw };
    if (d.leap) {
      mv.legs = d.leap.map((l) => Object.assign({}, l));
      if (id === 'ricochet') {
        const up = D.stools.filter((S) => S.spring && S.up > .9 && S.dead <= 0), p = g.player.pos;
        if (up.length < 3) { D.mv = null; return begin(g, m, 'drop'); }
        up.sort((a, b) => dist(a, p) - dist(b, p)); mv.b = up[0]; mv.a = up.slice(1).sort((a, b) => dist(a, m.pos) - dist(b, m.pos))[0];
        mv.b.mark = 2.7; g.glintAt?.(m, .8, 0xffb070, 1); sfx(g, 'goo_death', m.pos, .7, .5);
      }
      const last = mv.legs[mv.legs.length - 1];
      mv.hits.push({ t: last.to, r: d.land.r, mult: d.land.mult, top: 1.4, land: true });
    }
    if (id === 'lash') { const f = V(Math.sin(m.yaw), 0, Math.cos(m.yaw)); rigOf(m)?.tgT.set(m.pos.x + f.x * 8, .3, m.pos.z + f.z * 8); }
    d.begin?.(g, m, D, mv);
    if (m.modelKey === 'sf/mycelord' && id === 'lash' && g.audio?.buffers?.p6_lash_draw)
      sfx(g, 'p6_lash_draw', m.pos, 1, .42);
    else sfx(g, 'fs_swing_heavy', m.pos, .7, .4);
  }
  function pick(g, m, d) {
    const D = m._duel, cfg = duelOf(m), ph = D.phase;
    if (ph > 0 && !D.ricAt) D.ricAt = 0;
    if (ph > 0 && (D.count || 0) - D.ricAt >= (ph > 1 ? 4 : 5)) { const sp = cfg.special || 'ricochet'; if (!MV(m)[sp].can || MV(m)[sp].can(g, m, D)) { D.ricAt = D.count; return sp; } }
    let best = null, sum = 0; const L = [];
    for (const id of cfg.order) { const v = MV(m)[id]; if (d < v.range[0] || d > v.range[1]) continue; const w = v.w * (id === D.last ? .15 : 1); L.push([id, w]); sum += w; }
    let r = Math.random() * sum; for (const [id, w] of L) { best = id; if ((r -= w) <= 0) break; }
    return best;
  }

  // one keyed track, sampled into the current pose
  const _P = { hl: [0,0,0,0], hr: [0,0,0,0] };
  const val = (o, f) => o[f] || 0;
  function sample(keys, t, out) {
    let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], u = b === a ? 1 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1), k = EASE[b[2] || 's'](u);
    for (const f of FIELDS) out[f] = val(a[1], f) + (val(b[1], f) - val(a[1], f)) * k;
    for (const h of ['hl','hr']) { const d = h === 'hl' ? L0 : R0, p = a[1][h], q = b[1][h]; for (let n = 0; n < 3; n++) { const A = p ? p[n] : (q ? q[n] : d[n]), Bv = q ? q[n] : A; out[h][n] = A + (Bv - A) * k; } out[h][3] = (p ? 1 : 0) + ((q ? 1 : 0) - (p ? 1 : 0)) * k; }
    return out;
  }
  function ease(cur, to, k) {
    for (const f of FIELDS) cur[f] += (val(to, f) - cur[f]) * k;
    for (const h of ['hl','hr']) { const q = to[h]; if (q) for (let n = 0; n < 3; n++) cur[h][n] += (q[n] - cur[h][n]) * (cur[h][3] < .05 ? 1 : k); cur[h][3] += ((q ? (q[3] ?? 1) : 0) - cur[h][3]) * k; }
  }

  function inHit(g, m, h) {
    const p = g.player, dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz), f = { x: Math.sin(m.yaw), z: Math.cos(m.yaw) };
    if (p.dead || p.pos.y > h.top) return false;
    if (h.shape === 'arc') return d < h.r && Math.abs(wrap(Math.atan2(dx, dz) - m.yaw)) < h.arc / 2;
    if (h.shape === 'line') { const s = dx * f.x + dz * f.z; return s > .2 && s < h.r && Math.abs(dx * f.z - dz * f.x) < h.w; }
    const a = h.at || 0; return Math.hypot(dx - f.x * a, dz - f.z * a) < h.r;
  }
  // golden glint for what can be parried; the ground is marked for what cannot
  function warn(g, m, D, mv, d, dt) {
    for (const h of mv.hits) if (h.parry && !h.done && !h.glint && D.t >= h.t - .3) { h.glint = true; g.glintFlash?.(m); }
    const mark = (shape, o, t) => g.spawnBossTelegraph?.(shape, Object.assign({ spores: !duelOf(m).moves }, o), t, 0xff4a3c, null);
    if (d.mark && !mv.marked && D.t >= d.lock - .55) { mv.marked = true; mv.markYaw = m.yaw; const a = d.mark.at; mark('circle', { x: m.pos.x + Math.sin(m.yaw) * (a + .5), z: m.pos.z + Math.cos(m.yaw) * (a + .5), radius: d.mark.r }, d.mark.t - D.t); }
  }
  function strike(g, m, D, mv, h) {
    h.done = true;
    const f = V(Math.sin(m.yaw), 0, Math.cos(m.yaw)), hit = inHit(g, m, h), label = h.parry ? 'Lash' : 'Crush';
    if (h.parry) (m._meleeLabels = m._meleeLabels || new Set()).add(label);
    const p = g.player, was = D.parried;
    MV(m)[mv.id].onHit?.(g, m, D, mv, h, hit);
    if (hit) g.bossHit(m, h.mult, label);
    if (h.shape === 'arc') { g.cameraKick?.(m.pos, .7); sfx(g, 'fs_swing_heavy', m.pos, .85, .7); g.vfxSparks?.(rigOf(m)?.tip.clone() || m.pos, 12, { cols: [0xd9e6b4, 0x9d8ac0], speed: [1, 5], life: [.3, .9], grav: -2, drag: 2, width: .05, jitter: .8 }); }
    if (h.shape === 'line') {
      const R = rigOf(m);
      if (m.modelKey === 'sf/mycelord' && mv.id === 'lash' && g.audio?.buffers?.p6_lash_snap)
        sfx(g, 'p6_lash_snap', m.pos, 1, .66);
      else sfx(g, 'fs_impact_mid', m.pos, .8, .6);
      if (D.parried === was) { g.spawnDustBillow?.(R.tgT.x, R.tgT.z, 2, 1); g.spawnDebrisBurst?.(R.tgT.x, R.tgT.z, 7, 2, 0x4c4028, { rim: .3, spread: .4, startY: .1, spreadY: .2, up: 4.5, scale: .45, life: 1 }); }
    }
    if (h.quake || h.land) {
      const a = h.at || 0, c = V(m.pos.x + f.x * a, 0, m.pos.z + f.z * a);
      g.impactGround?.(c, h.r, (duelOf(m)?.tint || 0x9fd68a), 1, 3.2); g.spawnDustBillow?.(c.x, c.z, 5, 2); g.screenShake = Math.max(g.screenShake || 0, .55); g.cameraKick?.(c, 1.8);
      if (m.modelKey === 'sf/mycelord' && mv.id === 'crown' && g.audio?.buffers?.p6_crown) {
        sfx(g, 'p6_crown', c, 1, .82);
      } else {
        sfx(g, 'fs_impact_low', c, .72, .9);
        if (!(m.modelKey === 'qm/tm_azhazel' && mv.id === 'cleave' && g.audio?.buffers?.p6_azure_scar))
          sfx(g, 'rock_crumble', c, .9, .4);
      }
      for (const S of D.stools) if (S.spring && S.up > .5 && dist(S, c) < h.r * .75) burst(g, S, true);
    }
  }
  function wave(g, m, D, c, speed) { D.waves.push({ c: c.clone(), r: 2.6, v: speed, hit: false, m, puff: 0 }); g.vfxGroundRing?.(c.clone(), 2.4, 12.5, 0xcfd9a2, 0xf4f3d8, 10 / speed); }
  function tickWaves(g, D, dt) {
    for (let i = D.waves.length - 1; i >= 0; i--) {
      const W = D.waves[i], p = g.player; W.r += W.v * dt; W.puff -= dt;
      if (W.puff <= 0) { W.puff = .11; for (let k = 0; k < 4; k++) { const a = Math.random() * 6.28; g.spawnDebrisBurst?.(W.c.x + Math.cos(a) * W.r, W.c.z + Math.sin(a) * W.r, 2, .7, (duelOf(W.m)?.dirt || 0x5a4a30), { rim: .2, spread: .3, startY: .05, spreadY: .1, up: 3.6, scale: .4, life: .6 }); } }
      if (!W.hit && Math.abs(dist(p.pos, W.c) - W.r) < .7) { W.hit = true; if (p.pos.y < .6) g.bossHit(W.m, .8, 'Shockwave'); else g.onPerfectDodge?.(W.m); }
      if (W.r > 12) D.waves.splice(i, 1);
    }
  }

  function endMove(g, m, gap) { const D = m._duel; D.st = 'stalk'; D.mv = null; D.y = 0; D.cd = gap ?? T.gap[D.phase]; D.count = (D.count || 0) + 1; for (const S of D.stools) S.mark = 0; }
  function crash(g, m) {                                // his landing was cut away: flat on his face, guard gone
    const D = m._duel; stats.felled++; D.y = 0; D.mv = null; D.st = 'stalk'; D.fall = .9;
    g.impactGround?.(m.pos, 3.4, (duelOf(m)?.tint || 0x9fd68a), 1, 3); g.spawnDustBillow?.(m.pos.x, m.pos.z, 5, 2); g.screenShake = Math.max(g.screenShake || 0, .6); sfx(g, 'fs_impact_low', m.pos, .6, .95);
    m.posture = m._guard; g.staggerMob(m, T.broken, true); g.player.synergy = Math.min(100, (g.player.synergy || 0) + 8);
  }

  const A = V(0,0,0);
  function leapTick(g, m, D, mv, d) {
    // legs in turn: crouch, fly an arc, squash on what is underneath, go again
    let P = null; const t = D.t;
    for (let i = 0; i < mv.legs.length; i++) {
      const l = mv.legs[i], prev = i ? mv.legs[i - 1].to : 0, LEAP = LP(m);
      if (t < l.from) { if (t >= prev) P = [i ? LEAP.land : LEAP.crouch, i ? .5 : .16]; D.y = i ? 1.35 * (d.leap[i - 1].stool != null ? 1 : 0) : 0; break; }
      if (t < l.to) {
        if (mv.leg !== i) {
          mv.leg = i; l.x0 = m.pos.x; l.z0 = m.pos.z; l.y0 = D.y; l.stoolRef = l.stool === 0 ? mv.a : l.stool === 1 ? mv.b : null;
          if (l.stoolRef) { l.x1 = l.stoolRef.x; l.z1 = l.stoolRef.z; l.y1 = 1.35; }
          else { const p = g.player.pos, r = Math.min(1, (roomOf(m) - 1) / Math.max(.1, dist(p, D.c))); l.x1 = D.c.x + (p.x - D.c.x) * r; l.z1 = D.c.z + (p.z - D.c.z) * r; l.y1 = 0; g.spawnBossTelegraph?.('circle', { x: l.x1, z: l.z1, radius: d.land.r + .3, spores: !duelOf(m).moves }, l.to - t, 0xff4a3c, null); }
          if (i && mv.legs[i - 1].stoolRef) mv.legs[i - 1].stoolRef.sv -= 9;
          g.spawnDustBillow?.(m.pos.x, m.pos.z, 2, 1.4); sfx(g, 'fs_swing_heavy', m.pos, .6, .8);
        }
        const u = (t - l.from) / (l.to - l.from), e = u;
        m.pos.x = l.x0 + (l.x1 - l.x0) * e; m.pos.z = l.z0 + (l.z1 - l.z0) * e; D.y = l.y0 + (l.y1 - l.y0) * u + 4 * l.high * u * (1 - u);
        if (dist(l.x1 !== l.x0 ? { x: l.x1, z: l.z1 } : g.player.pos, m.pos) > .3) m.yaw = Math.atan2(l.x1 - l.x0, l.z1 - l.z0);
        P = [u < .5 ? LEAP.rise : LEAP.fall, .2]; break;
      }
      if (!l.landed) {
        l.landed = true; m.pos.x = l.x1; m.pos.z = l.z1;
        if (l.stoolRef) { if (l.stoolRef.dead > 0) { crash(g, m); return null; } l.stoolRef.sq = .55; l.stoolRef.sv = 0; l.stoolRef.mark = 0; D.y = 1.35; g.vfxSparks?.(V(l.x1, 1.6, l.z1), 10, { cols: [0xb8e6b0, 0x8f78b8], speed: [1, 4], life: [.3, .8], grav: -2, width: .06 }); sfx(g, 'goo_death', m.pos, 1.3, .4); }
        else { D.y = 0; wave(g, m, D, A.set(m.pos.x, 0, m.pos.z), d.land.wave); }
      }
      P = [t - l.to < .22 ? LEAP.land : {}, t - l.to < .22 ? .55 : .1];
    }
    return P || [{}, .1];
  }

  // The camera keeps both fighters in frame. It only turns by itself when he is leaving the picture,
  // and never while the player is turning it.
  function frame(g, m, D, dt) {
    const p = g.player, now = performance.now(), d = dist(p.pos, m.pos);
    if (D.camY != null && Math.abs(wrap(g.cameraYaw - D.camY)) > 1e-4) D.camHand = now;
    if (D.engaged && !p.dead && d < 26) {
      const off = d > 1.6 ? wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - g.cameraYaw) : 0, free = .5;
      if (Math.abs(off) > free && now - (D.camHand || 0) > 1100) g.cameraYaw += (off - Math.sign(off) * free) * (1 - Math.exp(-dt * (2.4 + 2.2 * sm(Math.abs(off) - 1)))) * sm((d - 1) / 2.5);
      g._iFocus = { x: m.pos.x, z: m.pos.z, until: now + 250 }; g._blFightAt = now;
    }
    D.camY = g.cameraYaw;
    g._duelLift = (g._duelLift || 0) + ((D.engaged ? Math.min(D.y, 5) * .34 : 0) - (g._duelLift || 0)) * (1 - Math.exp(-dt * 5));
    if (m._aura) m._aura.mesh.scale.setScalar(1e-4);
    if (g._opBeacon) g._opBeacon.g.visible = false;
  }
  function tick(g, m, dt) {
    const D = m._duel, cfg = duelOf(m), POSE = PO(m), LEAP = LP(m), p = g.player, cc = m.cc ? m.cc.st : 0, broken = m.staggerTimer > .05 && m._staggerSpan > 1;
    D.clock = (D.clock || 0) + dt; D.moving = false;
    if (!D.engaged && !D.grown && !cfg.lair && !m._mqFung && m.homePos) D.c.set(m.homePos.x, 0, m.homePos.z);       // still walking his rounds: the ring goes with him
    if (!D.engaged && m.hp >= m.maxHp && D.phase) { D.phase = 0; D.breaks = 0; m._guard = T.guard; m.enraged = false; }      // a fresh start after a wipe
    if (D.push) { const q = D.push, x = p.pos.x, z = p.pos.z; p.pos.x += q.x * q.v * dt; p.pos.z += q.z * q.v * dt; g.worldClampMove?.(p.pos, x, z); q.v -= 34 * dt; if (q.v < 1) D.push = null; }
    let to = {}, rate = 9, direct = null;
    const want = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z);
    const face = (k) => { m.yaw += clamp(wrap(want - m.yaw), -k * dt, k * dt); m.targetYaw = m.yaw; };
    if (cc || broken) {
      if (D.mv) { if (D.mv.legs) for (const S of D.stools) S.mark = 0; D.mv = null; } D.st = 'open'; m.posture = 0; D.y = Math.max(0, D.y - 16 * dt); D.fall = Math.max(0, (D.fall || 0) - dt);
      const s = D.clock;
      // he is heavy: after a few seconds up there gravity wins, and he comes down hard
      if (cc === 1) { D.airT = (D.airT || 0) + dt; if (D.airT > T.air) { D.tired = true; m.cc.slam = true; m.cc.hold = 0; m.cc.vy = Math.min(m.cc.vy, -13); if (g._blAirTarget === m) g._blAirT = 0; } }
      if (cc === 1 && cfg.air) { to = cfg.air(s); rate = 14; }
      else if (cc === 1) { to = { bend: -.45 + .12 * Math.sin(s * 5), lean: .2 * Math.sin(s * 3.1), hat: .5 * Math.sin(s * 4), hatR: .3 * Math.sin(s * 3.3), nod: -.25, hl: [1.5, 1.9 + .3 * Math.sin(s * 9), .3], hr: [-1.5, 1.9 + .3 * Math.cos(s * 8), .3] }; rate = 14; }
      else if (cc === 2) { to = POSE.down; rate = 16; }
      else if (D.fall > 0) { to = Object.assign({}, POSE.plunge, { bend: 1.9, sq: .2 }); rate = 18; }
      else if (cfg.reel) to = cfg.reel(s);
      else to = { bend: .5 + .1 * Math.sin(s * 2.3), lean: .22 * Math.sin(s * 1.9), turn: .15 * Math.sin(s * 1.3), nod: .35, hat: .55 + .15 * Math.sin(s * 2.1), hatR: .25 * Math.sin(s * 1.7), hl: [.95, .75, .55], hr: [-.95, .7, .6] };
      D.was = cc || 3;
      return done(g, m, D, dt, to, rate, null);
    } else if (D.was) {                                  // up again: he shoves the hero off and roars
      D.was = 0; D.lifts = 0; D.airT = 0; D.tired = false; D.st = 'rise'; D.t = 0; m.posture = 0; m._guard = Math.round(T.guard * T.guardGrow ** D.breaks);
    }
    if (D.st === 'rise') {
      D.t += dt; face(2); to = D.t < .3 ? LEAP.crouch : POSE.roar; rate = 11;
      if (D.t > .34 && !D.shoved) { D.shoved = true; const d = dist(p.pos, m.pos) || 1; if (d < 5) { D.push = { x: (p.pos.x - m.pos.x) / d, z: (p.pos.z - m.pos.z) / d, v: 13 }; } g.vfxGroundRing?.(V(m.pos.x, 0, m.pos.z), .8, 5.5, 0xcfd9a2, 0xf4f3d8, .4); g.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.6); sfx(g, 'fs_impact_low', m.pos, 1, .5); }
      if (D.t > 1.15) { D.shoved = false; const ph = phaseOf(m); if (ph > D.phase) phase(g, m, ph); else endMove(g, m, .35); }
    } else if (D.st === 'bloom') {
      D.t += dt; to = D.t < .5 ? POSE.roar : D.t < 1.5 ? POSE.plunge : {}; rate = D.t < .5 ? 8 : 14;
      if (D.t > .62 && !D.bloomed) { D.bloomed = true; g.impactGround?.(m.pos, 4, cfg.tint || 0x7fe0a4, 1, 4); g.screenShake = Math.max(g.screenShake || 0, .5); sfx(g, 'fs_impact_low', m.pos, .6, .8); if (!D.grown) { if (cfg.grow) { D.grown = true; cfg.grow(g, m, D); } else growArena(g, m); } for (const S of D.stools) if (S.dead > 0) S.dead = .01; wave(g, m, D, A.set(m.pos.x, 0, m.pos.z), 10); }
      if (D.t > 1.9) { endMove(g, m, .3); if (D.phase) D.ricAt = D.count - 9; }
    } else if (D.st === 'parried') {
      D.t += dt; to = POSE.parried; rate = 20; m.pos.x -= Math.sin(m.yaw) * 2.4 * dt * Math.max(0, 1 - D.t / .5); m.pos.z -= Math.cos(m.yaw) * 2.4 * dt * Math.max(0, 1 - D.t / .5);
      if (D.t > .85) endMove(g, m, .35);
    } else if (D.st === 'attack' && D.mv) {
      const mv = D.mv, d = MV(m)[mv.id], t0 = D.t; D.t += dt;
      if (d.leap) {
        const r = leapTick(g, m, D, mv, d); if (!r || !D.mv) return done(g, m, D, dt, {}, 12, null); to = r[0]; rate = r[1] * 60;
        if (D.t < d.leap[0].from) face(4);
      } else {
        direct = sample(d.keys, D.t, _P);
        const second = mv.hits[1] && mv.hits[0].done && D.t < mv.hits[1].t - .2;
        if (D.t < d.lock) face(T.turn); else if (second) face(1.6);
        if (d.lunge) for (const [a, b, len] of d.lunge) if (D.t > a && t0 < b) { const s = len * dt / (b - a), room = dist(p.pos, m.pos) - 2.1; if (room > 0) { m.pos.x += Math.sin(m.yaw) * Math.min(s, room); m.pos.z += Math.cos(m.yaw) * Math.min(s, room); } }
        if (d.tick) { d.tick(g, m, D, mv, dt, t0, _P); if (D.mv !== mv) return done(g, m, D, dt, {}, 12, null); }
        if (mv.id === 'lash' && t0 < d.lock && D.t >= d.lock) { const R = rigOf(m), gy = g.terrainVisualHeight?.(m.pos.x, m.pos.z) || 0, l = clamp(dist(p.pos, m.pos) + 1.6, 5, 9); R?.tgT.set(m.pos.x + Math.sin(m.yaw) * l, gy + .12, m.pos.z + Math.cos(m.yaw) * l); }
      }
      warn(g, m, D, mv, d, dt);
      for (const h of mv.hits) if (!h.done && D.t >= h.t && D.mv === mv) strike(g, m, D, mv, h);
      if (D.st === 'attack' && D.t >= d.dur) endMove(g, m);
    } else if (D.engaged && !g._mq?.shot && !cfg.busy?.(g, m)) {
      D.st = 'stalk'; const ph = phaseOf(m), d = dist(p.pos, m.pos);
      if (ph > D.phase) phase(g, m, ph);
      else if (!D.grown && D.count >= 2) { D.st = 'bloom'; D.t = 0; D.bloomed = false; }
      else {
        face(T.turn); D.cd -= dt;
        if (D.cd <= 0) { const id = pick(g, m, d); if (id) begin(g, m, id); }
        if (D.st === 'stalk') { if (d > 3.4) { m.pos.x += Math.sin(m.yaw) * T.walk * dt; m.pos.z += Math.cos(m.yaw) * T.walk * dt; D.moving = true; } to = { bend: .12, hat: .1 }; }
      }
    }
    done(g, m, D, dt, to, rate, direct);
  }
  function done(g, m, D, dt, to, rate, direct) {
    const k = 1 - Math.exp(-dt * (direct ? 26 : rate));
    ease(D.cur, direct || to, k);
    if (!m.dead && !(m.cc && m.cc.st)) g.playEntityAnim(m, D.moving ? 'Jog_Fwd_Loop' : 'Idle_Loop');
    // inside the arena, always
    const r = dist(m.pos, D.c), max = roomOf(m); if (r > max) { m.pos.x = D.c.x + (m.pos.x - D.c.x) * max / r; m.pos.z = D.c.z + (m.pos.z - D.c.z) * max / r; }
    m.targetPos?.set(m.pos.x, m.targetPos.y, m.pos.z);
  }
  function phase(g, m, ph) { const D = m._duel; D.phase = ph; D.st = 'bloom'; D.t = 0; D.mv = null; D.bloomed = false; if (ph > 1) m.enraged = true; }
  // hits during an opening wear the guard down much faster
  const stuck = (D) => { const mv = D.mv, d = mv && MV(D.m)[mv.id]; return D.st === 'parried' || (D.st === 'attack' && d && ((d.stuck && D.t > d.stuck[0] && D.t < d.stuck[1]) || (d.leap && D.t > d.leap[d.leap.length - 1].to))); };

  Object.assign(GP, {
    updateBossAI(m) {
      if (!duelOf(m) || !solo(this)) { if (m._duel) { dropArena(this, m._duel); m._duel = null; delete m._open; m._guard = 0; } return orig.updateBossAI.apply(this, arguments); }
      const D = m._duel || start(this, m), st = m.bossState;
      if (st) { st.cast = 1; st.swing = 9; }
      const r = orig.updateBossAI.apply(this, arguments); D.engaged = r.engaged; if (m.bossState) m.bossState.cast = 1;
      return { moving: false, engaged: r.engaged };
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld) return r;
      for (const m of this.monsters) {
        const D = m._duel; if (!D) continue;
        if (!m.dead && !duelOf(m)) { dropArena(this, D); m._duel = null; delete m._open; m._guard = 0; this._duelLift = 0; if (this._duelNow?.m === m) this._duelNow = null; continue; }   // he has become something else
        const h = m._hl > 0 ? dt * .1 : dt;
        if (!m.dead && !this.cutsceneActive) { tick(this, m, h); duelOf(m)?.tick?.(this, m, D, h); if (!this._mq?.shot && !duelOf(m)?.busy?.(this, m)) frame(this, m, D, dt); }
        if (m.dead && !D.over) { this._duelLift = 0; if (this._opBeacon) this._opBeacon.g.visible = true; D.over = true; D.y = 0; this._duelEnd = { D, t: 0 }; }
        if (!D.over) { tickStools(this, D, dt); tickWaves(this, D, dt); }
      }
      // he left without being beaten (streamed out, or the hero ran far away): put the meadow back
      const L = this._duelNow; if (L && !L.D.over && !this.monsters.includes(L.m)) { dropArena(this, L.D); if (this._duelRing) clearRing(this, false); this._duelNow = null; this._duelLift = 0; if (this._opBeacon) this._opBeacon.g.visible = true; }
      const E = this._duelEnd; if (E) { E.t += dt; tickStools(this, E.D, dt); if (E.t > 3.2) { dropArena(this, E.D); this._duelEnd = null; } }
      return r;
    },
    updateEntityPose(m, dt) { if (m._dr) unpose(m); return orig.updateEntityPose.apply(this, arguments); },
    updateMobVisualsPost(dt) {
      orig.updateMobVisualsPost.apply(this, arguments);
      for (const m of this.monsters) {
        const D = m._duel; if (!D || m.dead || !m.meshRoot || !m.glbNode) continue;
        if (D.y > 0) m.meshRoot.position.y += D.y;
        if (m.meshRoot.visible) (duelOf(m)?.pose || pose)(this, m, D.cur, m._hl > 0 ? dt * .15 : dt);
      }
    },
    staggerMob(m, dur) {
      if (m && m._duel && dur > 1) { arguments[1] = T.broken; if (!(m.staggerTimer > .05 && m._staggerSpan > 1)) { m._duel.breaks++; m._duel.lifts = 0; stats.breaks++; } }
      return orig.staggerMob.apply(this, arguments);
    },
    ccApply(m, tag) {
      if (!active(m)) return orig.ccApply.apply(this, arguments);
      const D = m._duel, up = m.cc && m.cc.st === 1;
      if (tag === 'vacuum' || D.tired) return false;
      if (tag === 'launch' && !up) { if (!m._open) { this.addPosture?.(m, 10); return false; } if (D.lifts >= T.lifts) return false; }
      const r = orig.ccApply.apply(this, arguments);
      if (r && tag === 'launch' && !up) { D.lifts++; stats.launches++; this.spawnDustBillow?.(m.pos.x, m.pos.z, 3, 1.6); this.cameraKick?.(m.pos, 1.5); }
      return r;
    },
    ccFx(m, kind) {
      const r = orig.ccFx.apply(this, arguments);
      if (kind === 'slam' && active(m)) { if (m._duel.tired) { m._blBounce = false; m.staggerTimer = Math.min(m.staggerTimer || 0, .9); } this.impactGround?.(m.pos, 3.8, (duelOf(m)?.tint || 0x9fd68a), 1, 3.4); this.spawnDustBillow?.(m.pos.x, m.pos.z, 6, 2.1); this.screenShake = Math.max(this.screenShake || 0, .5); sfx(this, 'fs_impact_low', m.pos, .66, .95); for (const S of m._duel.stools) if (S.spring && S.up > .5 && dist(S, m.pos) < 2.6) burst(this, S, true); }
      return r;
    },
    onPerfectDodge(m) {
      const r = orig.onPerfectDodge.apply(this, arguments);
      if (active(m) && !m._open && this.cNow() - (m._duel.dodgeAt || -9) > .5) { m._duel.dodgeAt = this.cNow(); stats.dodges++; this.addPosture(m, T.dodge); }
      return r;
    },
    perfectParry(m) {
      const r = orig.perfectParry.apply(this, arguments);
      if (active(m) && !m._open) { const D = m._duel; stats.parries++; D.parried = (D.parried || 0) + 1; this.addPosture(m, T.parryExtra); if (!m._open) { D.st = 'parried'; D.t = 0; D.mv = null; } }
      return r;
    },
    applyDamageToMonster(m, dmg) {
      if (active(m) && m._open) arguments[1] = dmg * T.open;
      const D = active(m), hp = m && m.hp, r = orig.applyDamageToMonster.apply(this, arguments);
      if (D && m.hp < hp && !m.dead && !m._open && stuck(D)) this.addPosture(m, T.openHit);
      return r;
    },
    // his own roar and the bloom say it; the old light show stays out of the way
    onBossPhase(m, i) {
      if (!m._duel) return orig.onBossPhase.apply(this, arguments);
      const ph = m.bossDef?.phases?.[i]; if (ph?.say) this.addChatMessage?.(m.name, `"${ph.say}"`, 'sys-boss');
    },
    jump() {
      const p = this.player, was = p && p.grounded, r = orig.jump.apply(this, arguments);
      if (was && p && !p.grounded && p.vy > 5) for (const m of this.monsters) if (active(m)) for (const S of m._duel.stools) if (S.spring && S.up > .8 && S.dead <= 0 && dist(S, p.pos) < S.cap + .7) {
        p.vy = T.springVy; S.sq = .5; S.sv = 0; stats.springs++; sfx(this, 'goo_death', p.pos, 1.5, .4); this.vfxSparks?.(V(S.x, S.h, S.z), 10, { cols: [0xb8e6b0, 0xe9f2cf], speed: [1, 4], life: [.3, .8], grav: -2, width: .05 }); return r;
      }
      return r;
    },
    // toadstools can be cut or shot down
    useSkill(slot, ai, actor) {
      const p = this.player, c0 = p?.cooldowns?.[slot] || 0, r = orig.useSkill.apply(this, arguments);
      if (ai || (actor && actor !== p) || !p || !((p.cooldowns?.[slot] || 0) > c0 + .01)) return r;
      const m = this.monsters.find((q) => active(q) && q._duel.stools.length); if (!m) return r;
      const far = slot === 1 && /ranger|arcanist/.test(p.classId);
      setTimeout(() => { if (!active(m) || p.dead) return; const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
        for (const S of m._duel.stools) { if (!S.spring || S.dead > 0 || S.up < .5) continue; const dx = S.x - p.pos.x, dz = S.z - p.pos.z, d = Math.hypot(dx, dz), s = dx * f.x + dz * f.z, w = Math.abs(dx * f.z - dz * f.x);
          if (far ? (s > 0 && s < 15 && w < 1.3) : (d < 3.4 && s > d * .25 || d < 1.4)) { S.hp = (S.hp || 0) + 1; S.sq = .28; S.sv = 0; if (S.mark > 0 || S.hp >= 3) { S.hp = 0; burst(this, S, true); } } } }, 210);
      return r;
    },
    mqRiseTick() {
      const r0 = this._mq?.rise; if (r0 && !this._duelRing) { clearRing(this, true); const c = this.mqSites().ring; this.spawnDustBillow?.(c.x, c.z, 6, 2.6); }
      return orig.mqRiseTick.apply(this, arguments);
    },
    mqFinale() { const r = orig.mqFinale.apply(this, arguments); setTimeout(() => clearRing(this, false), 26000); return r; }
  });
  Object.assign(window.CR_DUEL, { kit: buildKit, MOVES, DUELS, add(key, cfg) { DUELS[key] = cfg; },
    lib: { V, clamp, sm, wrap, dist, sfx, clearAt, twist, turnTo, at, setWorld, active, wave, endMove, unpose, solo } });
})();
