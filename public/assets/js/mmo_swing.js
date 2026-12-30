/* mmo_swing.js — MOCK-UP: hair, ribbons, skirt and cape that hang from small spring bones ("swg_…").
 * Works wherever she is drawn (play, films, character screen): it steps in when the renderer asks for her bones. */
(function () {
  if (typeof THREE === 'undefined' || THREE.SkinnedMesh.prototype._swing) return;
  // hold: how firmly it returns to its shape · drag: how fast it calms down · ride: how much it travels along with her · wind
  const KIND = { hair: { hold: .085, drag: .10, ride: .90, wind: 1, max: 34, tie: .10 }, skirt: { high: -.12, hold: .048, drag: .08, ride: .88, wind: 2.8, max: 36, tie: .32, flap: 2.7 }, petal: { high: -.12, hold: .048, drag: .07, ride: .875, wind: 2.9, max: 38, tie: .18, flap: 2.9 }, panel: { hold: .085, drag: .085, ride: .885, wind: 1.3, max: 30, tie: 0, flap: 1.4 }, gem: { hold: .04, drag: .03, ride: .89, wind: .8, max: 36, tie: 0 }, cape: { high: -.12, hold: .085, drag: .14, ride: .92, wind: 1.1, max: 22, tie: .30, flap: .8 }, tass: { hold: .12, drag: .06, ride: .90, wind: .5, max: 13, tie: 0 }, sleeve: { hold: .075, drag: .09, ride: .885, wind: 1.5, max: 42, tie: 0, flap: 1.5, fall: .88 }, bow: { hold: .10, drag: .10, ride: .89, wind: 1.1, max: 50, tie: 0 } };
  KIND.drop = KIND.gem; KIND.tail = { hold: .10, drag: .10, ride: .90, wind: .9, max: 20, tie: 0 }; KIND.leaf = { high: -.12, hold: .07, drag: .07, ride: .885, wind: 2.2, max: 30, tie: .06, flap: 2.0 };
  for (const k of ['hair', 'tail', 'cape', 'bow']) if (KIND[k]) KIND[k].loose = 1;
  const CR = window.CR_SWING = { on: true, wind: 1, made: 0, ms: 0 };
  const v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), w = v(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), one = v();
  const at = (inv, o) => o.setFromMatrixPosition(M.copy(inv).invert());
  function build(sk) {
    const by = {}; sk.bones.forEach((o, i) => { by[o.name] = i; });
    // other skeletons: same joints under other names, and bodies built at another size
    const NAMES = { pelvis: 'Hips', spine_03: 'Spine2', neck_01: 'Neck', thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm' };
    for (const n in NAMES) if (!(n in by)) for (const m of ['mixamorig' + NAMES[n], 'mixamorig:' + NAMES[n]]) if (m in by) by[n] = by[m];
    const chains = {}, hipY = by.pelvis !== undefined ? at(sk.boneInverses[by.pelvis], v()).y : .95, U = hipY < .7 ? hipY / .95 : 1;
    for (const n in by) { const m = /^swg_(.+)_(\d+)$/.exec(n); if (m) (chains[m[1]] || (chains[m[1]] = []))[+m[2]] = by[n]; }
    const pos = (i) => at(sk.boneInverses[i], v());
    const cap = [['thigh_l', 'calf_l', .105], ['calf_l', 'foot_l', .105], ['thigh_r', 'calf_r', .105], ['calf_r', 'foot_r', .105], ['pelvis', 'spine_03', .125], ['spine_03', 'neck_01', .115], ['upperarm_l', 'lowerarm_l', .05], ['upperarm_r', 'lowerarm_r', .05]]
      .filter((k) => k[0] in by && k[1] in by).map((k) => ({ i: by[k[0]], j: by[k[1]], r: k[2] * U, p: pos(by[k[0]]), e: pos(by[k[1]]), A: v(), B: v(), arm: /arm/.test(k[0]) }));
    const seg = (p, A, B, o) => { o.copy(B).sub(A); const t = Math.max(0, Math.min(1, a.copy(p).sub(A).dot(o) / o.lengthSq())); return o.multiplyScalar(t).add(A); };
    const list = Object.keys(chains).map((n) => {
      const kind = KIND[n.split('_')[0]] || KIND.hair, ids = chains[n], P = ids.map(pos); P.push(P.length > 1 ? P[P.length - 1].clone().multiplyScalar(2).sub(P[P.length - 2]) : P[0].clone().add(new THREE.Vector3(0, -.03, 0)));
      const root = sk.bones.indexOf(sk.bones[ids[0]].parent);
      return { n, kind, ids, P, root, D: ids.map((_, i) => P[i + 1].clone().sub(P[i])), L: ids.map((_, i) => P[i + 1].distanceTo(P[i])), x: ids.map(v), o: ids.map(v), near: [], abs: ids.map(v), u: ids.map(v), seed: Math.random() * 9,
        // never pushed further out than it was made
        hit: ids.map((_, i) => cap.map((k) => (k.arm && kind !== KIND.hair ? 0 : Math.min(k.r, seg(P[i + 1], k.p, k.e, c).distanceTo(P[i + 1]) - .002)))) };
    });
    for (const C of list) if (C.kind.tie) { const m = /^(\D+)(\d+)$/.exec(C.n); if (m) for (const k of [-1, 1]) { const o = list.find((q) => q.n === m[1] + (+m[2] + k)); if (o) C.near.push(o); } }
    // the overskirt lies on the skirt: each of its joints knows the skirt joints under it, and which way is out
    const under = list.filter((o) => o.kind === KIND.skirt), hip = by.pelvis !== undefined ? pos(by.pelvis) : v();
    if (under.length) for (const C of list) if (C.kind === KIND.petal || C.kind === KIND.leaf) C.over = C.ids.map((_, i) => {
      const p = C.P[i + 1], all = []; for (const o of under) o.ids.forEach((_, k) => all.push({ o, k, w: 1 / (.0004 + o.P[k + 1].distanceToSquared(p)) }));
      const best = all.sort((x, y) => y.w - x.w).slice(0, 4), sum = best.reduce((t, e) => t + e.w, 0); best.forEach((e) => { e.w /= sum; });
      return { best, out: v().set(p.x - hip.x, 0, p.z + .03).normalize() };
    });
    list.sort((x, y) => (x.over ? 1 : 0) - (y.over ? 1 : 0));
    return { list, cap, seg, hipY, t: 0, was: v(), U, ref: by.pelvis !== undefined ? by.pelvis : 0, fresh: true, W: [] };
  }
  const was = v(), S = v(), Q0 = new THREE.Quaternion(), rest = v(), lie = v(), way = v(), H = v(), G = v(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), R = new THREE.Matrix4();
  function step(K, sk, dt, now) {
    const B = sk.bones; at(M.copy(B[K.ref].matrixWorld).invert(), w);
    const jump = K.fresh || w.distanceToSquared(K.was) > 4; d.copy(w).sub(K.was); K.was.copy(w);
    for (const k of K.cap) { k.A.setFromMatrixPosition(B[k.i].matrixWorld); k.B.setFromMatrixPosition(B[k.j].matrixWorld); }
    const gust = CR.wind * (.55 + .45 * Math.sin(now * .47) * Math.sin(now * .31 + 1));
    if (dt > 0) K.go = (K.go || 0) + (Math.min(1, (jump ? 0 : d.length() / dt) / 7) - (K.go || 0)) * Math.min(1, dt * 6);                  // how fast she travels, 0..1
    const lag = Math.min(1, 5.5 / Math.max(1e-4, d.length() / Math.max(1e-4, dt)));                                                       // a sudden dash does not throw it over her head
    K.ph = (K.ph || 0) + dt * (4.2 + 6.8 * (K.go || 0));                                                                                  // slow waves in a breeze, quick ones at a run
    let n = 0;
    for (const C of K.list) {
      R.multiplyMatrices(B[C.root].matrixWorld, sk.boneInverses[C.root]); R.decompose(b, Q, S); const s = S.x, su = s * K.U; if (C.over) Q0.copy(Q);
      // bent forward, a cape or long hair hangs down instead of standing out behind (lying on her back it stays as it was)
      const lean = 2 * (Q.x * Q.w - Q.y * Q.z), hang = C.kind.loose ? Math.max(0, lean - .14) * 1.9 : 0, bow = Math.max(0, 1 - Math.max(0, lean - .38) * 4);
      H.copy(C.P[0]).applyMatrix4(R); const m = C.ids.length, kd = C.kind, dr = Math.pow(1 - kd.drag, dt * 60);
      for (let i = 0; i < m; i++) {
        const fa = Math.min(.92, (C.kind.fall || 0) + hang * (C.kind === KIND.cape && C.P[i + 1].y < K.hipY + .06 * K.U ? 1 : bow)), x = C.x[i], u = C.u[i], len = C.L[i] * s, f = (i + 1) / m;
        G.copy(C.D[i]).applyQuaternion(Q); G.multiplyScalar(len / (G.length() || 1)); c.copy(G).normalize(); if (fa) { was.copy(c); c.multiplyScalar(1 - fa); c.y -= fa; c.normalize(); G.copy(c).multiplyScalar(len); } G.add(H);   // where it would rest
        if (jump) { x.copy(G); u.set(0, 0, 0); }
        else if (dt > 0) {
          const old = one.copy(x).add(d).addScaledVector(d, -(1 - kd.ride) * lag);
          u.multiplyScalar(dr); x.copy(old).addScaledVector(u, dt);
          const ph = now * 2.1 + C.seed * .25 + x.x * .9 + x.z * .7 - i * .55, g = gust * kd.wind * f * su * dt * dt * 60;
          x.x += g * (.045 + .040 * Math.sin(ph)); x.z += g * (.022 + .034 * Math.sin(ph * .83 + 1.3)); x.y += g * .016 * Math.sin(ph * 1.31 + C.seed);
          if (kd.flap) { const fl = Math.max(K.go, .34 * gust) * kd.flap * f * f * su * dt * dt * 60, h = K.ph - i * .8 + C.seed * .10; x.y += fl * .42 * Math.sin(h); x.x += fl * .20 * Math.sin(h * .71 + 1); x.z += fl * .20 * Math.cos(h * .63); }   // the hem ripples while she runs
          x.lerp(G, 1 - Math.pow(1 - kd.hold * (1.25 - .55 * f), dt * 60));
          if (C.near.length) { b.set(0, 0, 0); let q = 0; for (const o of C.near) if (o.o[i]) { b.add(o.o[i]); q++; } if (q) x.lerp(b.multiplyScalar(1 / q).add(G), 1 - Math.pow(1 - kd.tie, dt * 60)); }   // neighbours move together, like cloth
          for (let k = 0; k < K.cap.length; k++) { const r = C.hit[i][k] * s; if (r <= 0) continue; K.seg(x, K.cap[k].A, K.cap[k].B, b); const e = x.distanceTo(b); if (e < r && e > 1e-5) x.sub(b).multiplyScalar(r / e).add(b); }
          if (C.over) { const V = C.over[i]; lie.set(0, 0, 0); for (const e of V.best) lie.addScaledVector(e.o.abs[e.k], e.w); rest.copy(C.P[i + 1]).applyMatrix4(R).add(lie);
            x.lerp(rest, 1 - Math.pow(.72, dt * 60)); way.copy(V.out).applyQuaternion(Q0); const gap = a.copy(x).sub(rest).dot(way), min = (kd === KIND.leaf ? .014 + .010 * f : .006 + .012 * f) * su; if (gap < min) x.addScaledVector(way, min - gap); }   // follows the skirt, never sinks into it
          x.sub(H).multiplyScalar(len / (x.distanceTo(H) * 0 + x.length() || 1)).add(H);
          a.copy(x).sub(H).divideScalar(len); const co = a.dot(c), mx = kd.max * Math.PI / 180;                          // no joint folds over
          if (co < Math.cos(mx)) { a.addScaledVector(c, -co).normalize().multiplyScalar(Math.sin(mx)).addScaledVector(c, Math.cos(mx)); x.copy(a).multiplyScalar(len).add(H); }
          a.copy(x).sub(H).divideScalar(len); const top = c.y > .2 ? 1 : kd.high || .12; if (a.y > top) { a.y = top; const hl = Math.hypot(a.x, a.z) || 1, hw = Math.sqrt(1 - top * top) / hl; a.x *= hw; a.z *= hw; x.copy(a).multiplyScalar(len).add(H); }   // nothing hanging rises above level
          u.copy(x).sub(old).divideScalar(dt); const sp = u.length(); if (sp > 4.5) u.multiplyScalar(4.5 / sp);
        }
        C.abs[i].copy(x).sub(rest.copy(C.P[i + 1]).applyMatrix4(R)); C.o[i].copy(x).sub(G); if (CR.tip && i === m - 1) (CR.tip[C.n] || (CR.tip[C.n] = [])).push(+(C.o[i].length() * 100).toFixed(1)); a.copy(x).sub(H).normalize(); T.setFromUnitVectors(fa ? was : c, a); Q.premultiply(T);
        const W = K.W[n] || (K.W[n] = new THREE.Matrix4()); W.compose(H, Q, S); n++;
        H.copy(x);
      }
    }
    K.fresh = false;
  }
  function wear(sk) {
    if (sk._swing || !sk.bones.some((o) => o && /^swg_/.test(o.name))) return;
    const up = sk.update; let K = null; sk._swing = true; CR.made++;
    sk.update = function () {
      if (CR.on) try {
        const now = performance.now() / 1000; if (!K) K = build(sk);
        const t0 = performance.now(), dt = Math.min(.05, now - K.t); if (dt > .003 || K.fresh) { if (now - K.t > .6) K.fresh = true; K.t = now; step(K, sk, dt, now); CR.ms = CR.ms * .95 + (performance.now() - t0) * .05; }
        let n = 0; if (CR.on) for (const C of K.list) for (const i of C.ids) sk.bones[i].matrixWorld.copy(K.W[n++]);
      } catch (e) { CR.on = false; CR.err = String(e && e.stack || e); console.warn('[swing]', e); }
      if (CR.want && !CR.on) { CR.want = 0; CR.dump = []; } if (CR.want && K) { CR.want = 0; CR.dump = K.list.map((C) => [C.n, C.x.map((x) => [x.x - K.was.x, x.y - K.was.y, x.z - K.was.z]), C.o.map((o) => +o.length().toFixed(3))]); }
      return up.apply(this, arguments);
    };
  }
  const P = THREE.SkinnedMesh.prototype, bind = P.bind; P._swing = true;
  P.bind = function (sk) { const r = bind.apply(this, arguments); if (sk && sk.bones) wear(sk); return r; };
})();
