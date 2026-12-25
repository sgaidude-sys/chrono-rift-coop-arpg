/* =============================================================================
 * CHRONO-RIFT  -  THORNBACK, THE WALKING GROVE  (Whisperwood's world boss)
 *
 * Fifteen metres of tortoise cannot be juggled, so the fight is about getting on top of it.
 *
 *  - He lives inside a ring of standing stones. His tusk sweep glints: parry it. His stomp sends a wave
 *    along the ground: jump it. Falling timber is marked in red.
 *  - THE RUSH: he runs through whatever is in front of him. Stand so that a stone is behind you and get
 *    out of the way late: his tusks go into the stone and stay there.
 *  - THE CLIMB: while he is stuck (or on his knees, once his legs have taken enough), Alt beside him runs
 *    the hero up the shell. The heart of the grove grows there. Launch it off its roots, juggle it, drive
 *    it back into the shell. Then he shakes the hero off, breaks the stone, and it goes on.
 *
 * Everything on his back uses the ordinary combat kit: positions stay flat (y = height above the ground),
 * and TERRAIN_UNIFORMS.uPerch lifts whatever is drawn near the hero onto the shell.
 *  ?thorn=old keeps the previous fight. Tuning: window.CR_THORN.T
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !window.MMO) return;
  if (new URLSearchParams(location.search).get('thorn') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const T = {
    room: 27, stones: 6, stoneAt: 22, stoneR: 1.9, stoneK: 2.45, regrow: 26,
    stand: 12.5, near: 10.5, far: 16, walk: 3.6, turn: .72,
    rush: 19, rushW: 3.6, nose: 8.6, assist: .44,
    jam: 8.5, kneel: 8, top: 8, topMax: 15, topR: 2.7, mountR: 6.6, headTop: 5, roam: 1.5,
    legK: 4, headK: 9, heartK: 10, heartFar: .64, slam: .03, topple: .012, parry: .3,
    body: { z0: -5.5, z1: 5.2, r: 5.5 },
    cam: { zoom: 24, pitch: .33, fov: 50 }, camTop: { zoom: 7.6, pitch: .33, fov: 47 }
  };
  const stats = { jams: 0, kneels: 0, climbs: 0, launches: 0, slams: 0, parries: 0, hits: 0, moves: {} };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const UP = V(0, 1, 0), _a = V(0,0,0), _b = V(0,0,0), _c = V(0,0,0), _d = V(0,0,0), _p = V(0,0,0), _s = V(1,1,1);
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const zoneDef = (MMO.ZONES || []).find((z) => z.id === 'whisperwood');
  const owns = (z) => !!(z && z.id === 'whisperwood');
  const solo = (g) => !g.remotePeers || g.remotePeers.size === 0;
  const mine = (m) => !!(m && m.bossDef && zoneDef && m.bossDef === zoneDef.worldBoss && m.bossDef.model === 'giant/thornback');
  window.CR_THORN = { T, stats, owns };
  const PERCH = () => window.TERRAIN_UNIFORMS && window.TERRAIN_UNIFORMS.uPerch && window.TERRAIN_UNIFORMS.uPerch.value;

  const orig = {};
  for (const k of ['updateBossAI','updateMMOWorld','updateEntityPose','updateMobVisualsPost','applyDamageToMonster','ccApply','jump','perfectParry','toppleGiant','breakPart','playEntityAnim','terrainVisualHeight','onBossPhase','staggerMob','onBossEngaged','epicBarrier']) orig[k] = GP[k];
  const sfx = (g, n, p, r, v) => { try { const A = g.audio; if (A && !A.muted && A.playSample) A.playSample(n, r, v); } catch (e) { /* silent */ } };
  const roar = (g, m, r, v) => { try { const A = g.audio; if (A && !A.muted) { if (A.mobVoice) A.mobVoice(m, 'aggro', v); A._thump && A._thump('sine', 52 * r, 24, .4 * v, .9); } } catch (e) { /* silent */ } };
  const shake = (g, k) => { g.screenShake = Math.max(g.screenShake || 0, k); };
  const base = (g, x, z) => orig.terrainVisualHeight.call(g, x, z);

  // ================================================================ his body
  const LEGS = [['tripo0_Left_Limb_0','tripo0_Left_Limb_1','tripo0_Left_Limb_2'],['tripo1_Left_Limb_0','tripo1_Left_Limb_1','tripo1_Left_Limb_2'],['tripo0_Right_Limb_0','tripo0_Right_Limb_1','tripo0_Right_Limb_2'],['tripo1_Right_Limb_0','tripo1_Right_Limb_1','tripo1_Right_Limb_2']];
  const FIELDS = ['drop','lunge','pitch','roll','turn','nod','look','front','stride','tail'];
  function rigOf(m) {
    if (m._tr) return m._tr;
    const root = m.glbNode; if (!root) return null;
    const get = (n) => root.getObjectByName(n), W = { root: get('tripoRoot'), neck: [get('bone_16'), get('bone_17')], tail: [get('bone_3'), get('bone_4'), get('bone_5')], legs: LEGS.map((l) => l.map(get)), shell: get('tripoSpine_1') };
    if (!W.root || !W.shell || W.neck.concat(W.tail, ...W.legs).some((b) => !b)) return null;
    W.touched = [W.root, ...W.neck, ...W.tail, ...W.legs.flat()]; W.keep = W.touched.map(() => new THREE.Quaternion()); W.rootPos = V(0,0,0); W.saved = false;
    W.cur = {}; for (const f of FIELDS) W.cur[f] = 0; W.cur.front = 1; W.cur.stride = 1; W.want = Object.assign({}, W.cur); W.rate = 6;
    W.foot = LEGS.map(() => ({ p: V(0,0,0), q: new THREE.Quaternion() })); W.head = V(0,0,0); W.kick = 0; W.kickV = 0; W.t = 0;
    // the shell stays where it is while everything around the hero is lifted onto it
    root.traverse((o) => {
      if (!o.isMesh) return; const M = o.material; M.defines = Object.assign({}, M.defines, { NO_PERCH: 1 }); M.needsUpdate = true;
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, skinning: !!o.isSkinnedMesh }); d.defines = { NO_PERCH: 1 }; o.customDepthMaterial = d;
    });
    // how much ground one step of his walk covers, so his feet never slide
    const act = m.actions && (m.actions.Jog_Fwd_Loop || m.actions.Walk || m.actions.Walk_Loop);
    W.pace = 4;
    if (act) {
      const mx = new THREE.AnimationMixer(root), c = act.getClip(), a = mx.clipAction(c); let lo = 1e9, hi = -1e9; a.play();
      for (let i = 0; i < 16; i++) { mx.setTime(c.duration * i / 16); root.updateMatrixWorld(true); _a.setFromMatrixPosition(W.legs[0][2].matrixWorld); m.meshRoot.worldToLocal(_a); lo = Math.min(lo, _a.z); hi = Math.max(hi, _a.z); }
      a.stop(); mx.uncacheRoot(root); W.pace = clamp((hi - lo) * (m.meshRoot.scale.z || 1) / (c.duration * .5), 1.2, 14); W.walk = act;
    }
    return (m._tr = W);
  }
  function unpose(W) { if (!W.saved) return; W.touched.forEach((b, i) => b.quaternion.copy(W.keep[i])); W.root.position.copy(W.rootPos); W.saved = false; }
  const worldQ = (o, q) => { o.matrixWorld.decompose(_d, q, _s); return q; };
  function twist(b, axis, ang) {
    if (Math.abs(ang) < 1e-4) return; worldQ(b.parent, _q); _q2.copy(_q).invert(); _q3.setFromAxisAngle(axis, ang);
    b.quaternion.premultiply(_q).premultiply(_q3).premultiply(_q2);
  }
  function swing(b, from, to) {                                   // turn b so that `from` (world direction) becomes `to`
    worldQ(b.parent, _q); _q2.copy(_q).invert(); _q3.setFromUnitVectors(from, to); b.quaternion.premultiply(_q).premultiply(_q3).premultiply(_q2);
  }
  const J0 = V(0,0,0), J1 = V(0,0,0), J2 = V(0,0,0), N = V(0,0,0), K = V(0,0,0);
  function leg(L, to, pole) {                                     // two bones, solved exactly; the joint always folds towards `pole`
    const at = (b, v) => v.setFromMatrixPosition(b.matrixWorld); at(L[0], J0); at(L[1], J1); at(L[2], J2);
    const a = J0.distanceTo(J1), b = J1.distanceTo(J2); N.subVectors(to, J0); const d = clamp(N.length(), Math.abs(a - b) + .02, a + b - .004); N.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x));
    K.copy(pole).addScaledVector(N, -pole.dot(N)).normalize().multiplyScalar(y).addScaledVector(N, x).add(J0);
    swing(L[0], _a.subVectors(J1, J0).normalize(), _b.subVectors(K, J0).normalize()); L[0].updateMatrixWorld(true);
    at(L[1], J1); at(L[2], J2); _c.copy(J0).addScaledVector(N, d);
    swing(L[1], _a.subVectors(J2, J1).normalize(), _b.subVectors(_c, J1).normalize()); L[1].updateMatrixWorld(true);
  }
  function pose(g, m, dt) {
    const W = rigOf(m); if (!W || !m.meshRoot) return; unpose(W);
    W.touched.forEach((b, i) => W.keep[i].copy(b.quaternion)); W.rootPos.copy(W.root.position); W.saved = true; W.t += dt;
    const c = W.cur, k = 1 - Math.exp(-dt * W.rate); for (const f of FIELDS) c[f] += (W.want[f] - c[f]) * k;
    W.kickV += (-W.kick * 90 - W.kickV * 9) * dt; W.kick += W.kickV * dt;
    m.meshRoot.updateMatrixWorld(true);
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), side = V(fz, 0, -fx), fwd = V(fx, 0, fz);
    // the clip says where the feet belong; the body may move, the feet stay there
    W.legs.forEach((L, i) => {
      const o = W.foot[i]; L[2].matrixWorld.decompose(o.p, o.q, _s);
      if (c.stride > 1.01) { const z = (o.p.x - m.pos.x) * fx + (o.p.z - m.pos.z) * fz, rest = i < 2 ? 3.2 : -4.2, e = (z - rest) * (c.stride - 1); o.p.x += fx * e; o.p.z += fz * e; }
    });
    worldQ(W.root.parent, _q); _q.invert(); W.root.parent.matrixWorld.decompose(_p, _q2, _s);
    W.root.position.add(_a.set(fx * c.lunge, -c.drop - W.kick, fz * c.lunge).applyQuaternion(_q).divideScalar(_s.x || 1));
    twist(W.root, UP, c.turn); twist(W.root, side, c.pitch + W.kick * .02); twist(W.root, fwd, c.roll); W.root.updateMatrixWorld(true);
    W.legs.forEach((L, i) => {
      const wt = i < 2 ? c.front : 1; if (wt < .02) return;
      _p.setFromMatrixPosition(L[2].matrixWorld); const to = _p.clone().lerp(W.foot[i].p, wt), out = i % 2 ? 1 : -1;
      leg(L, to, V(fx * (i < 2 ? -.5 : 1) + side.x * out * .55, .1, fz * (i < 2 ? -.5 : 1) + side.z * out * .55).normalize());
      worldQ(L[2], _q3).slerp(W.foot[i].q, wt); worldQ(L[2].parent, _q).invert(); L[2].quaternion.copy(_q.multiply(_q3)); L[2].updateMatrixWorld(true);
    });
    for (let i = 0; i < 2; i++) { twist(W.neck[i], side, c.nod * .5); W.neck[i].updateMatrixWorld(true); twist(W.neck[i], UP, c.look * .5); W.neck[i].updateMatrixWorld(true); }
    W.tail.forEach((b, i) => { twist(b, UP, Math.sin(W.t * 1.3 - i * .7) * .06 + c.tail * .3); b.updateMatrixWorld(true); });
    W.head.setFromMatrixPosition(W.neck[1].matrixWorld);
  }

  // ================================================================ the heart of the grove
  // A bud of bark plates around resin that has never set, on the bare rear of the shell.
  let hk = null;
  function heartKit() {
    if (hk) return hk;
    let s = 41; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    const nT = { value: 0 }, open = { value: 0 };
    const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide }); bark.userData.noTerrain = true;
    const plate = (seed) => {
      s = seed; const nx = 12, ny = 16, pos = [], col = [], idx = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const v = j / ny, u = i / nx * 2 - 1, w = Math.sin(Math.PI * Math.pow(v, .62)) * .62 * (1 - .12 * r()), bulge = Math.sin(v * Math.PI * .92), a = u * w;
        const R = (.36 + .72 * bulge) * (1 + .05 * Math.sin(u * 9 + v * 4)) - .1 * u * u, y = v * 2.05 - .1;
        pos.push(Math.sin(a) * R, y + .05 * Math.sin(u * 7 + v * 15), Math.cos(a) * R);
        const ridge = .5 + .5 * Math.sin(u * 15 + Math.sin(v * 9) * 1.4), moss = clamp(v * 1.5 - .5 + .4 * Math.sin(u * 4 + v * 7), 0, 1) * .55, L = (.62 + .5 * ridge) * (.6 + .4 * v);
        col.push(L * (.62 - .3 * moss), L * (.36 + .17 * moss), L * (.24 - .06 * moss));
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setIndex(idx); G.computeVertexNormals(); return G;
    };
    const core = new THREE.ShaderMaterial({
      uniforms: { uT: nT, uOpen: open, uHit: { value: 0 } },
      vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 e = modelViewMatrix * vec4(position, 1.); vV = -e.xyz; gl_Position = projectionMatrix * e; }',
      // resin: dark at the rim, light held deep inside, veins of root running through it
      fragmentShader: `uniform float uT, uOpen, uHit; varying vec3 vP, vN, vV;
        float h(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 V = normalize(vV), N = normalize(vN); float f = clamp(dot(N, V), 0., 1.), q = n(vP*2.3 + vec3(0., -uT*.18, 0.)), vein = max(smoothstep(.07, .0, abs(n(vP*2.2 + 7.) - .5)), smoothstep(.05, .0, abs(n(vP*5.1 + 3.) - .5))*.7);
          float beat = .72 + .28 * pow(.5 + .5*sin(uT*3.1), 3.);
          vec3 c = mix(vec3(.13,.030,.006), vec3(.62,.25,.05), pow(f, 2.1) * (.18 + .95*q)); c = mix(c, vec3(.10,.03,.012), vein*.75);
          c *= mix(.35, 1.15*beat, uOpen); c += vec3(1.,.72,.42) * pow(max(0., dot(reflect(-V, N), normalize(vec3(.3,.9,.4)))), 40.) * .5; c *= 1. + uHit * .7;
          gl_FragColor = vec4(c, 1.); #include <encodings_fragment>
        }`.replace('; #include <encodings_fragment>', ';\n#include <encodings_fragment>\n') });
    core.userData.noTerrain = true;
    return (hk = { bark, core, plates: [plate(5), plate(19), plate(43)], ball: new THREE.SphereGeometry(.78, 28, 22), time: nT, open });
  }
  function makeHeart(g) {
    const Q = heartKit(), H = { grp: new THREE.Group(), plates: [], open: 0, sq: 0, sv: 0, hit: 0, spin: 0 };
    const core = new THREE.Mesh(Q.ball, Q.core); core.position.y = .92; core.scale.y = 1.12; core.castShadow = true; H.grp.add(core);
    for (let i = 0; i < 6; i++) { const y = new THREE.Group(), M = new THREE.Mesh(Q.plates[i % 3], Q.bark); y.rotation.y = i * 1.0472; M.castShadow = M.receiveShadow = true; y.add(M); H.grp.add(y); H.plates.push(M); }
    // the roots it hangs from: five ropes, rebuilt while it is in the air
    const seg = 12, ring = 6, n = 5, G = new THREE.BufferGeometry(), idx = []; H.vines = { seg, ring, n };
    G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (seg + 1) * ring * 3), 3).setUsage(THREE.DynamicDrawUsage)); const col = new Float32Array(n * (seg + 1) * ring * 3);
    for (let i = 0; i < col.length; i += 3) { const l = .55 + .45 * Math.sin(i * 1.7); col[i] = .17 * l + .05; col[i + 1] = .085 * l + .025; col[i + 2] = .05 * l + .015; }
    G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * (seg + 1) * ring * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let v = 0; v < n; v++) for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const o = v * (seg + 1) * ring, a = o + i * ring + j, b = o + i * ring + (j + 1) % ring; idx.push(a, a + ring, b, b, a + ring, b + ring); }
    G.setIndex(idx); H.rope = new THREE.Mesh(G, Q.bark); H.rope.frustumCulled = false; H.rope.castShadow = true;
    H.grp.traverse((o) => { o.frustumCulled = false; }); g.scene.add(H.grp); g.scene.add(H.rope); return H;
  }
  function ropes(H, seat, end, t) {
    const { seg, ring, n } = H.vines, P = H.rope.geometry.attributes.position.array, NN = H.rope.geometry.attributes.normal.array, len = seat.distanceTo(end); let o = 0;
    for (let v = 0; v < n; v++) {
      const a = v / n * 6.2832 + .4, r0 = .95 + .25 * Math.sin(v * 2.1), ax = seat.x + Math.cos(a) * r0, az = seat.z + Math.sin(a) * r0, slack = Math.max(0, 1.2 - len * .2);
      for (let i = 0; i <= seg; i++) {
        const u = i / seg, w = Math.sin(u * Math.PI), px = ax + (end.x + Math.cos(a) * .3 - ax) * u + Math.cos(a) * w * (.35 + slack * .4) + Math.sin(t * 7 + v * 2 + u * 5) * w * .1, py = seat.y - .25 + (end.y + .1 - seat.y + .25) * u - w * slack * .3, pz = az + (end.z + Math.sin(a) * .3 - az) * u + Math.sin(a) * w * (.35 + slack * .4) + Math.cos(t * 6 + v + u * 5) * w * .1;
        const R = .17 - .07 * u + .03 * Math.sin(i * 2.3 + v);
        for (let j = 0; j < ring; j++) { const b = j / ring * 6.2832, cx = Math.cos(b), cz = Math.sin(b); P[o] = px + cx * R; P[o + 1] = py; P[o + 2] = pz + cz * R; NN[o] = cx; NN[o + 1] = .1; NN[o + 2] = cz; o += 3; }
      }
    }
    H.rope.geometry.attributes.position.needsUpdate = H.rope.geometry.attributes.normal.needsUpdate = true;
  }
  // the shell under and around the heart, read once from the posed skin and carried along by the shell's own bone
  const SPOT = { x: -.4, z: -5.1 }, GN = 25, GS = 4.6;
  function readShell(m, W) {
    const inv = new THREE.Matrix4().copy(m.meshRoot.matrixWorld).invert(), grid = new Float32Array(GN * GN).fill(-1e3), cell = GS * 2 / (GN - 1);
    m.glbNode.traverse((o) => {
      if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = P.count, X = new Float32Array(n * 3), s = m.meshRoot.scale.x || 1;
      for (let i = 0; i < n; i++) { _a.fromBufferAttribute(P, i); o.boneTransform(i, _a); _a.applyMatrix4(o.matrixWorld).applyMatrix4(inv).multiplyScalar(s); X[i * 3] = _a.x - SPOT.x; X[i * 3 + 1] = _a.y; X[i * 3 + 2] = _a.z - SPOT.z; }
      for (let t = 0; t < I.count; t += 3) {
        const a = I.getX(t) * 3, b = I.getX(t + 1) * 3, c = I.getX(t + 2) * 3; if (Math.max(X[a + 1], X[b + 1], X[c + 1]) > 10.6) continue;
        const x0 = Math.min(X[a], X[b], X[c]), x1 = Math.max(X[a], X[b], X[c]), z0 = Math.min(X[a + 2], X[b + 2], X[c + 2]), z1 = Math.max(X[a + 2], X[b + 2], X[c + 2]); if (x1 < -GS || x0 > GS || z1 < -GS || z0 > GS) continue;
        const D = (X[b + 2] - X[c + 2]) * (X[a] - X[c]) + (X[c] - X[b]) * (X[a + 2] - X[c + 2]); if (Math.abs(D) < 1e-7) continue;
        for (let j = Math.max(0, Math.ceil((z0 + GS) / cell)); j <= Math.min(GN - 1, Math.floor((z1 + GS) / cell)); j++) for (let i = Math.max(0, Math.ceil((x0 + GS) / cell)); i <= Math.min(GN - 1, Math.floor((x1 + GS) / cell)); i++) {
          const x = i * cell - GS, z = j * cell - GS, u = ((X[b + 2] - X[c + 2]) * (x - X[c]) + (X[c] - X[b]) * (z - X[c + 2])) / D, v = ((X[c + 2] - X[a + 2]) * (x - X[c]) + (X[a] - X[c]) * (z - X[c + 2])) / D;
          if (u < -.001 || v < -.001 || u + v > 1.001) continue; const y = u * X[a + 1] + v * X[b + 1] + (1 - u - v) * X[c + 1]; if (y > grid[j * GN + i]) grid[j * GN + i] = y;
        }
      }
    });
    W.grid = grid; W.cell = cell; W.bake = new THREE.Matrix4().multiplyMatrices(inv, W.shell.matrixWorld).invert();       // meshRoot -> shell bone, at reading time
    return W;
  }
  function gridY(W, x, z) {
    const i = clamp((x + GS) / W.cell, 0, GN - 1.001), j = clamp((z + GS) / W.cell, 0, GN - 1.001), a = i | 0, b = j | 0, u = i - a, v = j - b, G = W.grid, q = (i, j) => { const y = G[j * GN + i]; return y < 0 ? 7 : y; };
    return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v;
  }
  // a point on the shell (metres from the heart's seat, in his own frame) in the world as he stands now
  function onShell(m, W, x, z, out) {
    const s = m.meshRoot.scale.x || 1; out.set((x + SPOT.x) / s, gridY(W, x, z) / s, (z + SPOT.z) / s).applyMatrix4(W.bake);
    return out.applyMatrix4(W.shell.matrixWorld);
  }

  // ================================================================ the ring of stones
  const R = { built: null, tick: 0 };
  function buildRing(g) {
    const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById.whisperwood, K = z && z.worldBossPos && window.CR_MOONWELL && CR_MOONWELL.stones(g); if (!K) return;
    const c = V(z.worldBossPos[0], 0, z.worldBossPos[1]), A = { c, grp: new THREE.Group(), stones: [] };
    for (let i = 0; i < T.stones; i++) {
      const a = .35 + i / T.stones * 6.2832, x = c.x + Math.cos(a) * T.stoneAt, zz = c.z + Math.sin(a) * T.stoneAt, mesh = new THREE.Mesh(K.geo[i % 3], K.mat);
      mesh.castShadow = mesh.receiveShadow = true; mesh.scale.set(T.stoneK * 1.25, T.stoneK * (1 + .1 * Math.sin(i * 4.1)), T.stoneK * 1.35); A.grp.add(mesh);
      const ob = { x, z: zz, r: T.stoneR, _thorn: true }; (g.worldObstacles || (g.worldObstacles = [])).push(ob);
      const S = { mesh, ob, x, z: zz, yaw: Math.atan2(c.x - x, c.z - zz) + Math.sin(i * 5) * .2, lx: Math.sin(i * 3.3) * .06, lz: Math.cos(i * 2.7) * .06, up: 1, st: 'up', t: 0, sh: 0 }; place(g, S); A.stones.push(S);
    }
    g.obstacleGridDirty = true; g.scene.add(A.grp); R.built = A;
  }
  function place(g, S) {
    const w = S.sh * S.sh * .12, h = 8.2; S.mesh.position.set(S.x, base(g, S.x, S.z) - .3 - h * (1 - S.up * (1 - sm(S.fold || 0))), S.z);
    S.mesh.rotation.set(S.lx + Math.sin(S.t * 41) * w + (1 - S.up) * S.lx * 5, S.yaw, S.lz + Math.cos(S.t * 37) * w + (1 - S.up) * S.lz * 5);
  }
  function shatter(g, S) {
    if (S.st !== 'up') return; S.st = 'low'; S.t = 0; S.ob.x = 1e6; g.obstacleGridDirty = true;
    for (const y of [1, 3.2, 5.4]) g.spawnDebrisBurst?.(S.x, S.z, 14, 8, 0x74777a, { rim: 1.2, up: 6, scale: .75, spread: 1.6, startY: y, spreadY: 1.6, life: 2 });
    g.spawnDustBillow?.(S.x, S.z, 7, 2.8); shake(g, .6); sfx(g, 'rock_crumble', S, .7, 1); sfx(g, 'fs_impact_low', S, .7, .9);
  }
  function tickRing(g, dt) {
    const A = R.built, p = g.player && g.player.pos;
    if ((R.tick -= dt) < 0) {
      R.tick = .5; const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById.whisperwood; if (!z || !z.worldBossPos || !p) return;
      const d = Math.hypot(p.x - z.worldBossPos[0], p.z - z.worldBossPos[1]), out = g.inCove && g.inCove();
      if (!A && d < 210 && !out) buildRing(g); else if (A && (d > 270 || out)) { g.scene.remove(A.grp); g.worldObstacles = (g.worldObstacles || []).filter((o) => !o._thorn); g.obstacleGridDirty = true; R.built = null; }
      return;
    }
    if (!A) return;
    for (const S of A.stones) {
      S.t += dt; let move = S.sh > 0; S.sh = Math.max(0, S.sh - dt * .8);
      // a stone that comes between the camera and the hero ducks out of the picture (never the one he is stuck in)
      const cam = g.camera.position, vx = p.x - cam.x, vz = p.z - cam.z, vl = Math.hypot(vx, vz) || 1, rx = S.x - cam.x, rz = S.z - cam.z, al = (rx * vx + rz * vz) / vl, ac = Math.abs(rx * vz - rz * vx) / vl;
      const hide = al > -3 && al < vl - 1.2 && ac < 2.6 && !g.monsters.some((m) => m._tb && m._tb.stone === S && m._tb.st === 'jam') ? 1 : 0, was = S.fold || 0; S.fold = clamp(was + (hide ? 6 : -1.6) * dt, 0, 1); if (S.fold !== was) move = true;
      if (S.st === 'low') { if (S.up > .16) { S.up = Math.max(.16, S.up - dt * 5); move = true; } else if (S.t > T.regrow && !g.monsters.some((m) => m._tb && dist(m.pos, S) < 13) && dist(p, S) > 4) { S.st = 'rise'; S.t = 0; sfx(g, 'rock_crumble', S, .6, .5); } }
      else if (S.st === 'rise') { S.up = Math.min(1, S.up + dt * .55); S.sh = .4; move = true; if (Math.random() < dt * 9) g.spawnDustBillow?.(S.x, S.z, 1, 1.6); if (S.up >= 1) { S.st = 'up'; S.ob.x = S.x; g.obstacleGridDirty = true; } }
      if (move) place(g, S);
    }
  }

  // ================================================================ what the hero can hit
  // One target without a body of its own: his nearest leg, his jammed head, or the heart on his back.
  function makeTarget(g, m) {
    const H = g.createWorldMob('thorn_t_' + Date.now().toString(36), { type: 'lava_whelp', name: m.name, level: 1 }, m.pos.x, m.pos.z, null);
    H._thornOf = m; H._scripted = true; H.isAdd = true; H.ranged = false; H.dmg = 0; H.speed = 0; H.aggroTimer = 0; H.maxHp = H.hp = 1e7; H.desiredHeight = 2.2;
    try { Object.defineProperty(H, 'targetPos', { configurable: true, get() { return H.pos; }, set() { /* placed by the fight */ } }); } catch (e) { /* keep going */ }
    m._head = H; m._noAim = true; return H;
  }
  function dropTarget(g, m) {
    const H = m && m._head; if (!H) return; m._head = null; m._noAim = false;
    const i = g.monsters.indexOf(H); if (i >= 0) { try { g.removeMob(H, i); } catch (e) { g.monsters.splice(i, 1); } }
    for (const k of ['_blLast','_blAirTarget','_blChase','_blQueued','_blApproach','_blStrike']) { const q = g[k]; if (q === H || (q && q.m === H)) g[k] = null; }
  }
  const fwdOf = (m) => ({ x: Math.sin(m.yaw), z: Math.cos(m.yaw) });
  function placeTarget(g, m, F) {
    const H = m._head, W = m._tr, p = g.player; if (!H || !W) return; const f = fwdOf(m);
    H.stunTimer = .25; H.attackAnimTimer = H.windupTimer = 0; H.hover = 0; if (H.meshRoot) H.meshRoot.visible = false;
    if (F.ride === 'top') {
      const dx = H.pos.x - F.seat.x, dz = H.pos.z - F.seat.z, d = Math.hypot(dx, dz), c = H.cc;
      if (d > T.roam) { H.pos.x = F.seat.x + dx / d * T.roam; H.pos.z = F.seat.z + dz / d * T.roam; } else if (!(c && c.st === 1)) { H.pos.x -= dx * .12; H.pos.z -= dz * .12; }
      if (c && c.st === 1) { if (c.y > T.headTop) { c.y = T.headTop; c.vy = Math.min(c.vy, 0); } if (F.diving && !c.slam && F.flew > .8) { F.flew = 0; heartDown(g, m, F, true); } F.diving = !!c.slam; F.flew = Math.max(F.flew, c.y); }        // driven down, it may bounce straight back up
      else if (F.flew > .8) { const hard = F.diving; F.flew = 0; F.diving = false; if (m._head) heartDown(g, m, F, hard); }
    } else {
      H.cc = null; F.flew = 0;
      if (F.st === 'jam' || F.st === 'kneel') H.pos.set(W.head.x + f.x * .6, 0, W.head.z + f.z * .6);
      else {
        let b = 0, bd = 1e9; W.foot.forEach((o, i) => { const d = dist(o.p, p.pos) - (i === F.leg ? 1.6 : 0); if (d < bd) { bd = d; b = i; } }); F.leg = b;
        const q = W.foot[b].p, s = b % 2 ? 1 : -1; H.pos.set(q.x + f.z * s * 1 + f.x * (b < 2 ? .8 : -.4), 0, q.z - f.x * s * 1 + f.z * (b < 2 ? .8 : -.4));
      }
    }
    if (H.kbVel) H.kbVel.set(0, 0, 0); if (H.meshRoot) H.meshRoot.position.copy(H.pos);
  }
  function keepClear(g, m, F) {
    const p = g.player; if (F.ride) return; const B = T.body, f = fwdOf(m), x = p.pos.x - m.pos.x, z = p.pos.z - m.pos.z, s = clamp(x * f.x + z * f.z, B.z0, B.z1); let ox = x - f.x * s, oz = z - f.z * s; const d = Math.hypot(ox, oz);
    if (d >= B.r) return; if (d < .05) { ox = f.z; oz = -f.x; } else { ox /= d; oz /= d; }
    const u = Math.min(1, F.st === 'rush' ? .5 : .35); p.pos.x += (m.pos.x + f.x * s + ox * B.r - p.pos.x) * u; p.pos.z += (m.pos.z + f.z * s + oz * B.r - p.pos.z) * u;
  }

  // ================================================================ up the shell, and off it
  function climb(g, m, F) {
    const W = rigOf(m), p = g.player; pose(g, m, 0); readShell(m, W);
    F.ride = 'up'; F.rt = 0; F.from = V(p.pos.x, 0, p.pos.z); F.seat = onShell(m, W, 0, 0, V(0,0,0)); F.topT = 0; F.topAll = 0; F.flew = 0; F.slams = 0; stats.climbs++;
    const a = Math.atan2(F.from.x - F.seat.x, F.from.z - F.seat.z), f = fwdOf(m), back = Math.atan2(-f.x, -f.z), b = back + clamp(wrap(a - back), -1.1, 1.1);
    F.to = V(F.seat.x + Math.sin(b) * 2, 0, F.seat.z + Math.cos(b) * 2); p.yaw = p.targetYaw = Math.atan2(F.seat.x - F.from.x, F.seat.z - F.from.z);
    g._blStrike = g._blApproach = null; sfx(g, 'fs_swing_heavy', p.pos, 1.2, .6); g.spawnDustBillow?.(p.pos.x, p.pos.z, 2, 1.1); m._head.cc = null;
  }
  function shedHero(g, m, F, soft) {                             // he throws the hero clear: behind him and to the side
    const p = g.player, f = fwdOf(m), s = Math.sign((p.pos.x - F.seat.x) * f.z - (p.pos.z - F.seat.z) * f.x) || 1;
    F.ride = 'off'; F.rt = 0; F.from = V(p.pos.x, 0, p.pos.z); F.h0 = F.lift || 0; F.y0 = p.pos.y; F.soft = soft; const A = R.built, to = V(m.pos.x - f.x * 9 + f.z * s * 12, 0, m.pos.z - f.z * 9 - f.x * s * 12);
    if (A) { const d = dist(to, A.c); if (d > T.room - 2) { to.x = A.c.x + (to.x - A.c.x) * (T.room - 2) / d; to.z = A.c.z + (to.z - A.c.z) * (T.room - 2) / d; } }
    for (const S of A ? A.stones : []) if (S.st === 'up' && dist(S, to) < 5) { const k = dist(S, A.c) - 6.5; to.x = A.c.x + (S.x - A.c.x) / dist(S, A.c) * k; to.z = A.c.z + (S.z - A.c.z) / dist(S, A.c) * k; }
    F.to = to; if (m._head) m._head.cc = null; g._blAirTarget = null; g._blStrike = g._blApproach = null; g._blAirT = 0;
  }
  function tickRide(g, m, F, dt) {
    const p = g.player, W = m._tr, U = PERCH(); if (!F.ride) { F.lift = 0; F.last = null; if (U) U.w = 0; return; }
    if (p.dead || F.last && dist(F.last, p.pos) > 8) {              // a portal, a respawn or a fall in battle: let go of the hero where they are
      F.ride = null; F.lift = 0; F.last = null; if (U) U.w = 0; p.grounded = true; p.isJumping = false; p.jumpTimer = 0; p.pos.y = 0; if (m._head) m._head.cc = null; g._blAirTarget = null; g._blStrike = g._blApproach = null; g._blAirT = 0; return;
    }
    F.rt += dt;
    if (F.ride === 'up') {
      const u = clamp(F.rt / .62, 0, 1), e = u * u * (3 - 2 * u); F.seat = onShell(m, W, 0, 0, F.seat); p.pos.x = F.from.x + (F.to.x - F.from.x) * e; p.pos.z = F.from.z + (F.to.z - F.from.z) * e;
      const y = shellAt(g, m, W, p.pos); F.lift = y * sm(u * 1.25); p.pos.y = Math.sin(u * Math.PI) * 2.1; p.vy = 0; p.grounded = false; p.isJumping = true;
      if (u >= 1) { F.ride = 'top'; p.pos.y = 0; p.grounded = true; p.isJumping = false; p.jumpTimer = 0; g.spawnDustBillow?.(p.pos.x, p.pos.z, 1, .8); sfx(g, 'fs_impact_mid', p.pos, 1.1, .5); W.kickV += 3; if (!g._thornTop) { g._thornTop = true; g.showLootToast?.('S + attack tears the heart off its roots: juggle it, then drive it back down'); } }
    } else if (F.ride === 'top') {
      F.seat = onShell(m, W, 0, 0, F.seat); const dx = p.pos.x - F.seat.x, dz = p.pos.z - F.seat.z, d = Math.hypot(dx, dz);
      if (d > T.topR) { p.pos.x = F.seat.x + dx / d * T.topR; p.pos.z = F.seat.z + dz / d * T.topR; }
      const y = shellAt(g, m, W, p.pos); F.lift += (y - F.lift) * (1 - Math.exp(-dt * 16));
    } else {
      const D = F.soft ? .9 : .8, u = clamp(F.rt / D, 0, 1); p.pos.x = F.from.x + (F.to.x - F.from.x) * u; p.pos.z = F.from.z + (F.to.z - F.from.z) * u; F.lift = F.h0 * (1 - u * u); p.pos.y = F.y0 * (1 - u) + Math.sin(u * Math.PI) * 2.4; p.vy = 0; p.grounded = false; p.isJumping = true;
      if (u >= 1) { F.ride = null; F.lift = 0; p.pos.y = 0; p.grounded = true; p.isJumping = false; p.jumpTimer = 0; g.spawnDustBillow?.(p.pos.x, p.pos.z, 3, 1.2); sfx(g, 'fs_impact_mid', p.pos, .9, .6); }
    }
    F.last = (F.last || V(0, 0, 0)).copy(p.pos); if (U) U.set(p.pos.x, p.pos.z, 10, F.lift);
    if (p.meshRoot) { p.meshRoot.position.x = p.pos.x; p.meshRoot.position.y = p.pos.y; p.meshRoot.position.z = p.pos.z; }
  }
  function shellAt(g, m, W, q) {                                  // height of the shell above the ground under a point of the world
    const f = fwdOf(m), dx = q.x - m._tb.seat.x, dz = q.z - m._tb.seat.z; onShell(m, W, dx * f.z - dz * f.x, dx * f.x + dz * f.z, _p); return Math.max(0, _p.y);
  }
  function heartDown(g, m, F, hard) {
    const W = m._tr, at = V(F.seat.x, 0, F.seat.z); F.heart.sv += hard ? 7 : 3; W.kickV += hard ? 16 : 6; shake(g, hard ? .55 : .25); sfx(g, 'fs_impact_low', at, hard ? .7 : .9, hard ? 1 : .6);
    g.spawnDustBillow?.(at.x, at.z, hard ? 5 : 2, hard ? 1.7 : 1.1); g.spawnDebrisBurst?.(at.x, at.z, hard ? 18 : 7, hard ? 6 : 3, 0x5a4632, { rim: .6, spread: .8, startY: .3, spreadY: .3, up: 5, scale: .5, life: 1.2 });
    if (!hard) return; stats.slams++; F.slams++; g.cameraKick?.(at, 2.6); g.vfxSparks?.(V(at.x, .8, at.z), 22, { cols: [0xffb060, 0xd9782a, 0xffe2b0], speed: [2, 8], life: [.4, 1], grav: 7, width: .06, jitter: .7 });
    roar(g, m, 1.2, .8); hurt(g, m, m.maxHp * T.slam); if (F.slams >= 3) F.topAll = 1e3;
  }
  // real damage to him, however it was dealt
  function hurt(g, m, n, by) {
    if (m.dead) return; if (g.bossAllow) { n = g.bossAllow(m, n); if (!(n > 0)) return; } m.aggroTimer = 5; if (m.hp - n > 1) { m.hp -= n; return; }
    // no white burst at the end: the weight of him going down is the picture
    R.mute = performance.now() + 3600; const p0 = V(m.pos.x, 0, m.pos.z); m.hp = 1; const H = m._head; m._tbKill = true; try { orig.applyDamageToMonster.call(g, m, 1e7, true, by || g.player); } finally { m._tbKill = false; } if (H) H.cc = null;
    m.hasDeathClip = true; m.deathDuration = 60; m.deathTimer = 9.4; m._finx = null; m.kbVel?.set(0, 0, 0);
    slow.call(g, .35, 1.1); roar(g, m, .55, 1); shake(g, .5); sfx(g, 'fs_impact_low', p0, .55, 1);
    for (const [ms, k] of [[420, 1], [900, .6]]) setTimeout(() => { if (g.scene && !m._tbGone) { sfx(g, 'fs_impact_low', p0, .6 + .1 * k, k); shake(g, .5 * k); g.cameraKick?.(p0, 2 * k); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + ms; g.spawnDustBillow?.(p0.x + Math.cos(a) * 6.5, p0.z + Math.sin(a) * 6.5, 3, 1.6 * k); } g.spawnDebrisBurst?.(p0.x, p0.z, 18, 8, 0x5a4632, { rim: 6, spread: 1, startY: .3, spreadY: .4, up: 5, scale: .6, life: 1.4 }); } }, ms);
  }

  // ================================================================ the fight
  const ORDER = [['gore','rush','stomp','rush'], ['rush','timber','gore','rush','stomp'], ['rush2','stomp','timber','gore','rush2']];
  const phaseOf = (m) => { const k = m.hp / m.maxHp; return k > .66 ? 0 : k > .33 ? 1 : 2; };
  function start(g, m) {
    const F = m._tb = { st: 'wait', t: 0, i: 0, ph: 0, v: 0, w: 0, tp: 0, ride: null, lift: 0, flew: 0, engaged: false, logs: [], heart: makeHeart(g), seat: V(0,0,0) };
    F.go = (s) => { F.st = s; F.t = 0; F.a = F.b = 0; stats.moves[s] = (stats.moves[s] || 0) + 1; }; return F;
  }
  const walkAnim = (g, m, v) => { const W = m._tr; if (W.walk) W.walk.timeScale = Math.abs(v) < .2 ? 1 : clamp(v / (W.pace * W.cur.stride), -2.4, 2.4); g.playEntityAnim(m, Math.abs(v) > .25 || Math.abs(m._tb.w) > .16 ? 'Jog_Fwd_Loop' : 'Idle_Loop'); };
  function hold(g, m, F, dt, k) {                                 // turn and walk like something heavy: nothing starts or stops at once
    const p = g.player, d = dist(p.pos, m.pos), e = wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), w = clamp(e * 1.5, -T.turn, T.turn) * k; F.w += (w - F.w) * Math.min(1, dt * 3);
    const go = Math.abs(e) > .9 ? 0 : d > T.far ? T.walk : d > T.stand + 1 ? T.walk * .6 : d < T.near ? -1.8 : 0; F.v += (go * k - F.v) * Math.min(1, dt * 2.4); return Math.abs(e);
  }
  function step(g, m, F, dt) {
    m.yaw += F.w * dt; m.targetYaw = m.yaw; const f = fwdOf(m), A = R.built, c = A ? A.c : m.homePos; m.pos.x += f.x * F.v * dt; m.pos.z += f.z * F.v * dt;
    const d = dist(m.pos, c), far = F.st === 'rush' || F.st === 'skid', max = far ? T.room - 9 : Math.max(T.room - 13.5, Math.min(d, T.room - 9) - 2.5 * dt);          // his hindquarters stay out of the stones
    if (d > max) { m.pos.x = c.x + (m.pos.x - c.x) * max / d; m.pos.z = c.z + (m.pos.z - c.z) * max / d; }
    m.targetPos?.set(m.pos.x, m.targetPos.y, m.pos.z); if (m.meshRoot) { m.meshRoot.position.x = m.pos.x; m.meshRoot.position.z = m.pos.z; }
  }
  const say = (g, name, hint, m, dur) => g.showBossCast?.(m, name, hint, dur);
  const dirt = (g, x, z, k) => { if (k >= .6) g.worldReact?.(V(x, 0, z), { r: 3 * k, force: .55 * k, kind: 'slam' }); g.spawnDustBillow?.(x, z, Math.round(4 * k), 1.9 * k); g.spawnDebrisBurst?.(x, z, Math.round(14 * k), 7 * k, 0x4c3c28, { rim: 1, spread: 1.2, startY: .2, up: 7 * k, scale: .6, life: 1.5 }); };
  function next(g, m, F) { const O = ORDER[F.ph]; for (let n = 0; n < 6; n++) { const k = O[F.i++ % O.length]; if (k === 'gore' && dist(g.player.pos, m.pos) > 14.5) continue; return k; } return 'rush'; }
  function rushLine(g, m, F) {                                    // where the rush will end: in a stone if one is close to his line
    const p = g.player.pos, A = R.built; let yaw = Math.atan2(p.x - m.pos.x, p.z - m.pos.z); F.stone = null; let best = T.assist;
    for (const S of A ? A.stones : []) { if (S.st !== 'up') continue; const d = dist(S, m.pos), off = Math.abs(wrap(Math.atan2(S.x - m.pos.x, S.z - m.pos.z) - yaw)); if (d < dist(p, m.pos) - 1.5 || d < 13) continue; if (off < best) { best = off; F.stone = S; } }
    if (F.stone) { yaw = Math.atan2(F.stone.x - m.pos.x, F.stone.z - m.pos.z); F.len = dist(F.stone, m.pos) - T.nose - .9; }
    else { const c = A ? A.c : m.homePos, fx = Math.sin(yaw), fz = Math.cos(yaw), x = m.pos.x - c.x, z = m.pos.z - c.z, b = x * fx + z * fz, r = T.room - 9.5; F.len = clamp(-b + Math.sqrt(Math.max(0, b * b - (x * x + z * z) + r * r)), 6, 44); }
    F.aim = yaw;
  }
  const S = {
    wait() {},
    roar(g, m, F, dt, W) {
      const k = sm(F.t / .5) * (1 - sm((F.t - 1.7) / .5)); F.v = F.w = 0; Object.assign(W.want, { pitch: -.1 * k, nod: -.42 * k, drop: -.2 * k, look: Math.sin(F.t * 5) * .1 * k, front: 1, stride: 1 }); W.rate = 7;
      if (F.t > .55 && !F.a) { F.a = 1; roar(g, m, 1, 1); shake(g, .55); sfx(g, 'rock_crumble', m.pos, .5, .7); g.vfxGroundRing?.(V(m.pos.x, 0, m.pos.z), 6, 24, 0xb8a888, 0xe8dfc8, 1.1); }
      if (F.t > 2.2) F.go('stalk');
    },
    stalk(g, m, F, dt, W) {
      const off = hold(g, m, F, dt, 1), p = g.player.pos; Object.assign(W.want, { drop: 0, lunge: 0, pitch: 0, roll: 0, turn: 0, nod: .16, look: clamp(wrap(Math.atan2(p.x - m.pos.x, p.z - m.pos.z) - m.yaw), -.6, .6), front: 1, stride: 1, tail: 0 }); W.rate = 4;
      const ph = phaseOf(m); if (ph > F.ph) { F.ph = ph; m.enraged = ph > 1; F.i = 0; F.go('roar'); return; }
      if ((F.t > [1.1, .9, .7][F.ph] && off < .45) || F.t > 4.2) F.go(next(g, m, F));
    },
    // ---- tusks: a wide, low sweep in front. It glints: it can be turned aside
    gore(g, m, F, dt, W) {
      const hit = .95, p = g.player, two = F.ph > 0 && F.a === 1 && F.b < 2;
      if (!F.sg) { F.sg = Math.random() < .5 ? -1 : 1; say(g, 'Tusk Sweep', 'Parry the glint', m, hit); sfx(g, 'fs_swing_heavy', m.pos, .5, .6); }
      if (F.t < hit) {
        hold(g, m, F, dt, .6); F.v *= .9; const k = sm(F.t / (hit * .7)); Object.assign(W.want, { look: -.75 * k * F.sg, nod: .34 * k, drop: .8 * k, lunge: -1 * k, roll: .05 * k * F.sg, turn: -.1 * k * F.sg, pitch: .02 }); W.rate = 7;
        if (hit - F.t < .16) { Object.assign(W.want, { look: .85 * F.sg, lunge: 1.9, turn: .2 * F.sg }); W.rate = 17; }
        if (!F.gl && hit - F.t < .32) { F.gl = true; g.glintAt ? g.glintAt(m, .5, 0xffe2a0, 1.4) : g.glintFlash?.(m); }
      } else {
        if (!F.a) {
          F.a = 1; F.v = F.w = 0; const d = dist(p.pos, m.pos), off = Math.abs(wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw)); (m._meleeLabels = m._meleeLabels || new Set()).add('Tusk Sweep'); sfx(g, 'fs_swing_heavy', m.pos, .7, 1); shake(g, .15);
          const f = fwdOf(m); g.spawnDustBillow?.(m.pos.x + f.x * 11, m.pos.z + f.z * 11, 3, 1.6); if (d < 13.6 && off < 1.05 && p.pos.y < 3) g.bossHit(m, 1.35, 'Tusk Sweep'); if (F.st !== 'gore') return;
        }
        if (F.t > hit + .3) { Object.assign(W.want, { look: 0, lunge: 0, turn: 0, nod: .2, drop: 0, roll: 0 }); W.rate = 4; }
        if (F.ph > 0 && !F.twice && F.t > hit + .5) { F.twice = true; F.sg = -F.sg; F.t = .3; F.a = 0; F.gl = false; return; }
        if (F.t > hit + .95) { F.sg = 0; F.gl = F.twice = false; F.go('stalk'); }
      }
    },
    parried(g, m, F, dt, W) {
      F.v = F.t < .5 ? -2.4 : 0; F.w = 0; const k = 1 - sm((F.t - .9) / .6); Object.assign(W.want, { nod: -.5 * k, look: .5 * (F.sg || 1) * k, lunge: -1.4 * k, drop: .3 * k, roll: -.06 * k, turn: 0 }); W.rate = 10; F.gl = F.twice = false; if (F.t > 1.6) { F.sg = 0; F.go(F.tp >= 1 ? 'kneel' : 'stalk'); }
    },
    // ---- both front feet: the wave runs along the ground, so leave the ground
    stomp(g, m, F, dt, W) {
      const hit = 1.2, p = g.player, f = fwdOf(m), c = V(m.pos.x + f.x * 5, 0, m.pos.z + f.z * 5);
      if (!F.a) { F.a = 1; F.ring = 0; F.struck = false; say(g, 'Earthshaker', 'Jump the wave', m, hit); roar(g, m, 1.3, .6); g.spawnBossTelegraph?.('circle', { x: c.x, z: c.z, radius: 5.6 }, hit, 0xff4a3c, null); }
      if (F.t < hit) {
        F.v = F.w = 0; const k = sm(F.t / .8); Object.assign(W.want, { pitch: -.34 * k, lunge: -1.6 * k, drop: -.5 * k, nod: -.12 * k, look: 0, front: 1 - k }); W.rate = 7;
        if (hit - F.t < .14) { Object.assign(W.want, { pitch: .05, lunge: .4, drop: .9, front: 1 }); W.rate = 24; } return;
      }
      if (F.a === 1) {
        F.a = 2; dirt(g, c.x + f.z * 4, c.z - f.x * 4, 1); dirt(g, c.x - f.z * 4, c.z + f.x * 4, 1); W.kickV += 6; shake(g, .7); g.cameraKick?.(c, 2.6); g.impactGround?.(c, 6.5, 0xb8a888, 1, 3.4); g.vfxGroundRing?.(c, 3, 22, 0xb8a888, 0xe8dfc8, 1.3); sfx(g, 'fs_impact_low', c, .55, 1); sfx(g, 'rock_crumble', c, .7, .6);
        if (dist(p.pos, c) < 5.6 && p.pos.y < 2.4) { F.struck = true; g.bossHit(m, 1.7, 'Earthshaker'); }
      }
      F.ring += dt; const r = 3 + F.ring * 14.6; F.puff = (F.puff || 0) - dt;
      if (r < 21) {
        if (F.puff <= 0) { F.puff = .045; for (let i = 0; i < 6; i++) { const a = Math.random() * 6.2832; g.spawnDebrisBurst?.(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 2, 1.4, 0x5a4a30, { up: 4.4, scale: .42, spread: .6, startY: .1, spreadY: .2, life: .7 }); } }
        if (!F.struck && Math.abs(dist(p.pos, c) - r) < 1) { F.struck = true; if (p.pos.y < .7) g.bossHit(m, 1.2, 'Earthshaker'); }
      }
      Object.assign(W.want, { drop: .2, nod: .25, pitch: 0, lunge: 0 }); W.rate = 5; if (F.ring > 1.3) F.go('stalk');
    },
    // ---- timber: he shakes the grove and it comes down
    timber(g, m, F, dt, W) {
      const p = g.player; F.v = F.w = 0;
      if (!F.a) { F.a = 1; F.n = 0; say(g, 'Falling Timber', 'Keep moving', m, 1); roar(g, m, 1.4, .6); sfx(g, 'rock_crumble', m.pos, .8, .6); }
      const k = sm(F.t / .3) * (1 - sm((F.t - 1.9) / .5)); Object.assign(W.want, { roll: Math.sin(F.t * 13) * .09 * k, turn: Math.sin(F.t * 9) * .05 * k, drop: .5 * k, nod: .1, look: 0 }); W.rate = 16; if (k > .5) shake(g, .12);
      if (F.n < 4 + F.ph * 2 && F.t > .35 + F.n * .3) { const a = Math.random() * 6.2832, r = F.n % 2 ? 3 + Math.random() * 5 : 0; log(g, F, p.pos.x + (F.n % 2 ? Math.cos(a) * r : (p.vel?.x || 0) * .5), p.pos.z + (F.n % 2 ? Math.sin(a) * r : (p.vel?.z || 0) * .5)); F.n++; }
      if (F.t > 2.9) F.go('stalk');
    },
    // ---- the rush. A miss with a stone behind you is the way up
    rush(g, m, F, dt, W) {
      const p = g.player, wind = F.again ? 1 : 1.7;
      if (!F.a) { F.a = 1; F.struck = false; F.lock = false; say(g, 'Trampling Rush', 'Lure him into a standing stone', m, wind); roar(g, m, 1.1, .7); }
      if (F.t < wind) {
        if (F.t < wind - .55) { rushLine(g, m, F); const e = wrap(F.aim - m.yaw); F.w += (clamp(e * 3.4, -1.5, 1.5) - F.w) * Math.min(1, dt * 6); }
        else { if (!F.lock) { F.lock = true; const keep = F.aim; rushLine(g, m, F); if (Math.abs(wrap(F.aim - keep)) > .5) F.aim = keep; } F.w = clamp(wrap(F.aim - m.yaw) * 9, -2.6, 2.6); }
        F.v = 0; const k = sm(F.t / .6), paw = Math.max(0, Math.sin(F.t * 9)); Object.assign(W.want, { drop: 1.1 * k, lunge: -1.7 * k, nod: .42 * k, look: 0, pitch: .05 * k, roll: .03 * Math.sin(F.t * 9) * k, front: 1 }); W.rate = 7;
        F.puff = (F.puff || 0) - dt; if (paw > .9 && F.puff < 0) { F.puff = .3; const o = W.foot[F.b ^= 1].p; dirt(g, o.x, o.z, .5); sfx(g, 'fs_impact_mid', m.pos, .7, .4); }
        if (F.lock && !F.mk) { F.mk = true; g.spawnBossTelegraph?.('line', { x: m.pos.x + Math.sin(F.aim) * 5, z: m.pos.z + Math.cos(F.aim) * 5, yaw: F.aim, width: T.rushW * 2, length: F.len + T.nose - 4 }, wind - F.t, 0xff4a3c, null); }
        F.run = 0; return;
      }
      F.mk = false; m.yaw = F.aim; F.w = 0; const slow = F.stone ? 1 : clamp((F.len - F.run) / 6, .25, 1); F.v += clamp(T.rush * slow - F.v, -60 * dt, 46 * dt); F.run += F.v * dt; Object.assign(W.want, { drop: .9 + Math.sin(F.t * 11) * .35, lunge: .6, nod: .5, pitch: .06 + Math.sin(F.t * 11 + 1) * .04, stride: 1.75 }); W.rate = 12; shake(g, .22);
      F.puff = (F.puff || 0) - dt; if (F.puff < 0) { F.puff = .11; const o = W.foot[(F.b = (F.b + 1) % 4)].p; g.spawnDustBillow?.(o.x, o.z, 2, 1.7); g.spawnDebrisBurst?.(o.x, o.z, 5, 4, 0x4c3c28, { up: 5, scale: .5, spread: .8, startY: .1, life: 1 }); try { g.audio && !g.audio.muted && g.audio._thump && g.audio._thump('sine', 66, 30, .24, .2); } catch (e) { /* silent */ } }
      const f = fwdOf(m), x = p.pos.x - m.pos.x, z = p.pos.z - m.pos.z, al = x * f.x + z * f.z, ac = Math.abs(x * f.z - z * f.x);
      if (!F.struck && al > 0 && al < T.nose + 1.6 && ac < T.rushW && p.pos.y < 4) { F.struck = true; g.bossHit(m, 2, 'Trampling Rush'); F.push = { x: f.z * Math.sign(x * f.z - z * f.x || 1), z: -f.x * Math.sign(x * f.z - z * f.x || 1), v: 17 }; }
      if (F.run >= F.len) { if (F.stone && F.stone.st === 'up') jam(g, m, F); else { F.again = F.again ? 0 : F.st2 ? 1 : 0; F.go('skid'); } }
    },
    rush2(g, m, F) { F.st2 = true; F.again = 0; F.go('rush'); },
    skid(g, m, F, dt, W) {
      F.v *= Math.exp(-dt * 5); F.w = 0; const k = 1 - sm(F.t / .9); Object.assign(W.want, { lunge: -1.2 * k, pitch: -.07 * k, drop: .6 * k, nod: .1, stride: 1 }); W.rate = 9; if (!F.a) { F.a = 1; dirt(g, W.foot[0].p.x, W.foot[0].p.z, .8); dirt(g, W.foot[1].p.x, W.foot[1].p.z, .8); sfx(g, 'rock_crumble', m.pos, 1, .5); }
      if (F.t > .9) { if (F.again) { if (hold(g, m, F, dt, 2) < .5 || F.t > 3) F.go('rush'); } else { F.st2 = false; F.go('stalk'); } }
    },
    // ---- stuck: tusks in the stone, or down on his knees
    jam(g, m, F, dt, W) { stuck(g, m, F, dt, W, T.jam); },
    kneel(g, m, F, dt, W) { stuck(g, m, F, dt, W, T.kneel); },
    // ---- he shakes, the hero flies, the stone bursts
    buck(g, m, F, dt, W) {
      F.v = F.w = 0; const k = sm(F.t / .25) * (1 - sm((F.t - 1) / .5)); Object.assign(W.want, { roll: Math.sin(F.t * 19) * .14 * k, drop: (F.was === 'kneel' ? 2.4 : 1.3) * (1 - sm(F.t / .7)), pitch: -.1 * k, nod: -.3 * k, look: Math.sin(F.t * 15) * .3 * k, lunge: -1.5 * k }); W.rate = 15; if (k > .4) shake(g, .28);
      if (!F.a) { F.a = 1; roar(g, m, .9, 1); } if (F.t > .42 && F.ride === 'top') shedHero(g, m, F); if (F.t > .55 && F.stone) { shatter(g, F.stone); F.stone = null; if (!F.tusk) { F.tusk = true; g.breakPart(m, 'tusk', false); } }
      if (F.t > 1.7 && !F.ride) { F.st2 = false; F.again = 0; F.go('stalk'); }
    }
  };
  function jam(g, m, F) {
    const f = fwdOf(m), P = F.stone, at = V(P.x - f.x * 1.6, 0, P.z - f.z * 1.6); stats.jams++; F.v = 0; P.sh = 1; m._tr.kickV += 5; F.go('jam'); shake(g, .85); g.cameraKick?.(at, 3.4); g.triggerImpact?.(.9, .1); sfx(g, 'fs_impact_low', at, .5, 1); sfx(g, 'rock_crumble', at, .6, 1);
    for (const y of [2, 4]) g.spawnDebrisBurst?.(at.x, at.z, 14, 8, 0x74777a, { rim: 1, up: 5, scale: .6, spread: 1.4, startY: y, spreadY: 1.2, life: 1.8 }); g.spawnDustBillow?.(at.x, at.z, 6, 2.4); told(g, m, 'TUSKS STUCK');
  }
  function told(g, m, t) { g.epicCallout?.(t, '#ffd56b'); if (!g._thornTold) { g._thornTold = 1; g.showLootToast?.('Alt beside him: run up his shell'); } }
  function stuck(g, m, F, dt, W, max) {
    const kn = F.st === 'kneel'; F.v = F.w = 0;
    if (!F.a) { F.a = 1; F.hint = 0; if (kn) { F.tp = 0; stats.kneels++; roar(g, m, .8, 1); told(g, m, 'ON ITS KNEES'); const S0 = m.giant && m.giant.parts.find((q) => q.effect === 'leg' && !q.broken); if (S0) g.breakPart(m, S0.id, false); } }
    if (kn && F.a === 1 && F.t > .45) { F.a = 2; for (const o of W.foot) dirt(g, o.p.x, o.p.z, .6); shake(g, .6); W.kickV += 8; sfx(g, 'fs_impact_low', m.pos, .5, 1); }
    const pull = F.ride === 'top' ? .25 : Math.max(0, Math.sin(F.t * 2.4)), w = Math.sin(F.t * 17) * pull;
    Object.assign(W.want, kn ? { drop: 2.5, pitch: .03, nod: .75, look: .06 * Math.sin(F.t * 1.6), roll: .025 * Math.sin(F.t * 1.3), lunge: 0, turn: 0, front: 1, stride: 1 } : { drop: 1.3, pitch: .13, nod: .55, look: .03 * w, turn: .035 * w, roll: .02 * w, lunge: .5 - .5 * pull, front: 1, stride: 1, tail: .5 * Math.sin(F.t * 3) }); W.rate = F.t < .3 ? 14 : 6;
    if (!kn && F.stone) F.stone.sh = Math.max(F.stone.sh, .32 * pull);
    if (F.ride === 'top') { const H = m._head, air = H.cc && H.cc.st === 1; F.topAll += dt; F.topT += dt * (air ? .28 : 1); if ((F.topT > T.top && !air) || F.topAll > T.topMax) { F.was = F.st; F.go('buck'); } }
    else if (F.ride !== 'up' && F.t > max) { F.was = F.st; F.go('buck'); }
  }
  const near = (m, p) => { const f = fwdOf(m), x = p.x - m.pos.x, z = p.z - m.pos.z, s = clamp(x * f.x + z * f.z, -8, 6); return Math.hypot(x - f.x * s, z - f.z * s); };
  const canClimb = (g, m) => { const F = m && m._tb; return !!(F && !m.dead && !F.ride && (F.st === 'jam' || F.st === 'kneel') && F.t > .35 && near(m, g.player.pos) < T.mountR + 2.6 && !g.player.dead); };

  // ---- falling timber
  function log(g, F, x, z) {
    const K = window.CR_GRIM && CR_GRIM.kit && CR_GRIM.kit(); if (!K) return; const M = new THREE.Mesh(K.geo[F.logs.length % 3], K.mat); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; M.userData.noTerrain = true; M.visible = false; M.scale.setScalar(1.25); g.scene.add(M);
    F.logs.push({ M, x, z, t: 0, a: Math.random() * 6.28, st: 0 }); g.spawnBossTelegraph?.('circle', { x, z, radius: 2 }, .95, 0xff4a3c, null);
  }
  function tickLogs(g, m, F, dt) {
    for (let i = F.logs.length - 1; i >= 0; i--) {
      const L = F.logs[i]; L.t += dt; const y = base(g, L.x, L.z), k = clamp((L.t - .45) / .5, 0, 1); L.M.visible = L.t > .45;
      if (!L.st) { L.M.position.set(L.x, y + 24 * (1 - k * k), L.z); L.M.rotation.set(.16 * Math.sin(L.a), L.a, .16 * Math.cos(L.a)); if (k >= 1) { L.st = 1; L.t = 0; dirt(g, L.x, L.z, .7); shake(g, .25); sfx(g, 'fs_impact_low', L, .85, .7); if (!m.dead && !F.ride && dist(g.player.pos, L) < 2.1 && g.player.pos.y < 3) g.bossHit(m, 1, 'Falling Timber'); } }
      else { const w = Math.max(0, .4 - L.t) * .3; L.M.rotation.x = .16 * Math.sin(L.a) + Math.sin(L.t * 36) * w; if (L.t > 3) { g.spawnDebrisBurst?.(L.x, L.z, 12, 4, 0x5a4632, { rim: .5, spread: .6, startY: 1.4, spreadY: 1.6, up: 4, scale: .7, life: 1.3 }); g.spawnDustBillow?.(L.x, L.z, 2, 1.3); sfx(g, 'rock_crumble', L, 1.3, .4); g.scene.remove(L.M); F.logs.splice(i, 1); } }
    }
  }
  function tickHeart(g, m, F, dt) {
    const W = m._tr, Q = heartKit(), H = F.heart, top = F.ride === 'top', want = F.st === 'jam' || F.st === 'kneel' || (F.st === 'buck' && F.t < .5) ? 1 : 0; if (!W.grid) { pose(g, m, 0); readShell(m, W); }
    Q.time.value += dt; H.open += (want - H.open) * Math.min(1, dt * (want ? 5 : 3)); Q.open.value = H.open; H.hit = Math.max(0, H.hit - dt * 5); Q.core.uniforms.uHit.value = H.hit; H.sv += (-H.sq * 190 - H.sv * 11) * dt; H.sq = clamp(H.sq + H.sv * dt, -.4, .45);
    const seat = onShell(m, W, 0, 0, _c).clone(); seat.y += base(g, m.pos.x, m.pos.z) * 0; const gy = base(g, seat.x, seat.z), T0 = m._head, c = top && T0 && T0.cc, y = c && c.st === 1 ? c.y : 0;
    const at = V(top && T0 ? T0.pos.x : seat.x, seat.y + gy + y, top && T0 ? T0.pos.z : seat.z); H.at = at; H.grp.position.copy(at); H.spin += dt * (y > .1 ? 1.6 : 0);
    H.grp.rotation.set(-.32 * Math.cos(m.yaw) * (1 - Math.min(1, y)), m.yaw + H.spin, .32 * Math.sin(m.yaw) * (1 - Math.min(1, y))); H.grp.scale.set(1 + H.sq * .6, 1 - H.sq, 1 + H.sq * .6).multiplyScalar(.86);
    H.plates.forEach((M, i) => { M.rotation.x = H.open * (.42 + .16 * Math.sin(i * 2.4)) + Math.sin(Q.time.value * 2 + i) * .02 * H.open; });
    H.grp.visible = !m.dead || F.deadT < 5.9; if (m.dead) H.grp.scale.multiplyScalar(Math.max(.01, 1 - sm((F.deadT - 4.9) / .9))); H.rope.visible = H.grp.visible && y > .05; if (H.rope.visible) ropes(H, V(seat.x, seat.y + gy, seat.z), at, Q.time.value);
  }

  // ================================================================ camera: wide enough to read him, close on his back
  function frame(g, m, F, dt) {
    const p = g.player, on = (!m.dead || (F.deadT || 0) < 4.6) && F.engaged && !p.dead && dist(p.pos, m.pos) < 46; F.cam = clamp((F.cam || 0) + (on ? dt : -dt) * .8, 0, 1);
    if (!F.cam) { if (F.cam0) { g.cameraZoom = F.cam0.zoom; g.cameraPitch = F.cam0.pitch; g._baseFov = F.cam0.fov; if (g._camLookTarget === F.look) { g._camLookTarget = null; g._camLookBlend = 0; } F.cam0 = null; } return; }
    if (!F.cam0) F.cam0 = { zoom: g.cameraZoom, pitch: g.cameraPitch == null ? .6454 : g.cameraPitch, fov: g._baseFov || 44 };
    const top = F.ride === 'up' || F.ride === 'top', C = top ? T.camTop : T.cam, k = 1 - Math.exp(-dt * (top ? 3 : 1.5) * F.cam), now = performance.now(); if (F.camY != null && Math.abs(wrap(g.cameraYaw - F.camY)) > 1e-4) F.hand = now;
    if (on) {
      g.cameraZoom += (C.zoom + (top ? 0 : clamp(dist(p.pos, m.pos) - 14, 0, 8) * .4) - g.cameraZoom) * k; g.cameraPitch += (C.pitch - g.cameraPitch) * k; g._baseFov += (C.fov - g._baseFov) * k;
      const want = top ? m.yaw + Math.PI : Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z), off = wrap(want - g.cameraYaw), free = top ? .45 : F.st === 'rush' ? .9 : .5;
      if (Math.abs(off) > free && now - (F.hand || 0) > 1100) g.cameraYaw += (off - Math.sign(off) * free) * (1 - Math.exp(-dt * (top ? 4 : 2.4)));
      if (!g._camLookTarget || g._camLookTarget === F.look) {
        const gy = g.terrainVisualHeight(p.pos.x, p.pos.z), H = m._tr.head, L = F.look || (F.look = V(p.pos.x, gy + 2, p.pos.z)); let x = p.pos.x, y = gy + 1.5 + p.pos.y * .7, z = p.pos.z;
        if (top && F.heart.at) { x += (F.heart.at.x - x) * .5; z += (F.heart.at.z - z) * .5; y += (F.heart.at.y + 1 - y) * .4; } else { const s = Math.min(.36, 7 / Math.max(7, dist(H, p.pos))); x += (H.x - x) * s; z += (H.z - z) * s; y += 2.1; }
        const e = 1 - Math.exp(-dt * (F.ride ? 7 : 4.5)); L.x += (x - L.x) * e; L.y += (y - L.y) * e; L.z += (z - L.z) * e; g._camLookTarget = L; g._camLookBlend = Math.min(1, (g._camLookBlend || 0) + dt * 1.6);
      }
      g._blFightAt = now;
    }
    F.camY = g.cameraYaw; if (m._aura) m._aura.mesh.scale.setScalar(1e-4); if (g._opBeacon) g._opBeacon.g.visible = false;
  }

  function clear(g, m) {
    const F = m._tb; if (!F) return; const p = g.player; if (F.ride) { F.ride = null; p.pos.y = 0; p.grounded = true; p.isJumping = false; } const U = PERCH(); if (U) U.w = 0; for (const L of F.logs) g.scene.remove(L.M); g.scene.remove(F.heart.grp); g.scene.remove(F.heart.rope); F.heart.rope.geometry.dispose(); dropTarget(g, m); F.engaged = false; F.cam = 0; frame(g, m, F, 0); if (m._tr) unpose(m._tr); m._tb = null; if (g._opBeacon) g._opBeacon.g.visible = true;
  }
  function tick(g, m, dt) {
    const F = m._tb, W = rigOf(m), p = g.player; if (!W) return;
    if (F.push) { const q = F.push, x = p.pos.x, z = p.pos.z; p.pos.x += q.x * q.v * dt; p.pos.z += q.z * q.v * dt; g.worldClampMove?.(p.pos, x, z); q.v -= 34 * dt; if (q.v < 1) F.push = null; }
    if (m.dead) {                                                 // he goes down on the spot, slowly, and stays down
      F.deadT = (F.deadT || 0) + dt; F.v = F.w = 0; if (F.ride === 'top' || F.ride === 'up') shedHero(g, m, F, true); dropTarget(g, m); Object.assign(W.want, { drop: 3.1, pitch: .03, nod: .95, look: .25, roll: .05, turn: 0, lunge: 0, front: 1, stride: 1, tail: 0 }); W.rate = 1.9;
      if (F.deadT > .95 && !F.fell) { F.fell = true; for (const o of W.foot) dirt(g, o.p.x, o.p.z, .9); shake(g, .8); W.kickV += 6; sfx(g, 'fs_impact_low', m.pos, .45, 1); if (F.stone) { shatter(g, F.stone); F.stone = null; } }
      const k = sm((F.deadT - 5.4) / 3.8); if (k > 0 && m.meshRoot) {      // the forest takes him back
        if (F.deadY == null) F.deadY = m.meshRoot.position.y; m.meshRoot.position.y = F.deadY - 17 * k; W.kickV += Math.sin(F.deadT * 31) * .12;
        if (k < .95 && F.deadT > (F.puff || 0)) { F.puff = F.deadT + .22; const a = Math.random() * 6.283; g.spawnDustBillow?.(m.pos.x + Math.cos(a) * 7, m.pos.z + Math.sin(a) * 7, 2, 1.5); }
      }
    } else if (F.engaged && !g.cutsceneActive) {
      if (!m._head) makeTarget(g, m); if (F.st === 'wait') F.go('roar'); F.t += dt; S[F.st](g, m, F, dt, W); if (m._tb !== F) return;
      if (F.tp >= 1 && F.st === 'stalk') F.go('kneel'); step(g, m, F, dt); placeTarget(g, m, F); keepClear(g, m, F);
      if (canClimb(g, m)) { if (!F.hint || performance.now() > F.hint) { F.hint = performance.now() + 2600; g.spawnFloatingText?.(V(p.pos.x, 2.6, p.pos.z), 'ALT · climb', '#ffe2a8', 20); } }
    } else { if (m._head) dropTarget(g, m); if (F.st !== 'wait') { F.st = 'wait'; F.ph = 0; F.i = 0; F.tp = 0; m.enraged = false; } F.v = F.w = 0; Object.assign(W.want, { drop: 0, lunge: 0, pitch: 0, roll: 0, turn: 0, nod: 0, look: 0, front: 1, stride: 1, tail: 0 }); W.rate = 3; }
    if (F.engaged || m.dead) { if (m.dead) { if (W.walk) W.walk.timeScale = 1; g.playEntityAnim(m, 'Idle_Loop'); } else walkAnim(g, m, F.v || (Math.abs(F.w) > .16 ? 1.6 : 0)); }
    else if (W.walk) W.walk.timeScale = clamp(2.2 / W.pace, .3, 2);
    tickRide(g, m, F, dt); tickLogs(g, m, F, dt); tickHeart(g, m, F, dt);
  }

  // the stock boss-death fireworks, silenced for the seconds after he falls
  const slow = GP.slowMo || (() => {});
  for (const k of ['vfxPillar','vfxFlash','vfxGroundRing','vfxShock','vfxArc','vfxLight','vfxSparks','vfxRune','spawnLightPillar','spawnShockwaveRing','spawnShockPillars','spawnDeathShatter','spawnVFXFlipbook','spawnHitSparks','epicFlash','epicLines','epicImpact','epicFreeze','slowMo']) {
    const f = GP[k]; if (typeof f === 'function') GP[k] = function () { if (R.mute && performance.now() < R.mute) return; return f.apply(this, arguments); };
  }
  // a fallen body lies on the ground: its lowest point is measured from the skin and lowered onto the grass
  const _bv = V(0, 0, 0);
  function settle(m, dt) {
    const S = m._settle, root = m.meshRoot; if (!root || !root.visible || !m.glbNode) { m._settle = null; return; }
    S.t += dt; { const u = clamp((S.t - .25) / .75, 0, 1), v = clamp((S.t - 1) / .5, 0, 1); m.glbNode.rotation.z = S.side * (1.42 * u * u * u - .1 * Math.sin(v * Math.PI) * (1 - v)); m.glbNode.rotation.x = -.18 * u; }          // over he goes, onto one shoulder
    { const A = m.activeAction, c = A && A.getClip && A.getClip(); if (c && A.time > c.duration * .4) { A.paused = true; } }          // slumped, not folded in two
    if (S.t < .35) return;
    if (!S.mesh) { m.glbNode.traverse((o) => { if (o.isSkinnedMesh && (!S.mesh || o.geometry.attributes.position.count > S.mesh.geometry.attributes.position.count)) S.mesh = o; }); if (!S.mesh) { m._settle = null; return; } S.step = Math.max(1, Math.floor(S.mesh.geometry.attributes.position.count / 260)); }
    if (S.t < 3.2 && (S.n = (S.n || 0) + 1) % 3 === 1) {
      root.updateMatrixWorld(true); let low = 1e9; const n = S.mesh.geometry.attributes.position.count;
      for (let i = 0; i < n; i += S.step) { S.mesh.boneTransform(i, _bv); S.mesh.localToWorld(_bv); if (_bv.y < low) low = _bv.y; }
      S.want = S.y - (low - S.base + .16);
    }
    if (S.want != null) { const d = clamp(S.want - S.y, -6 * dt, 6 * dt); S.y += d; root.position.y += d; }
  }
  // the Monkroose King drops the same way: a heavy fall instead of fireworks
  const die0 = GP.handleMonsterDeath;
  GP.handleMonsterDeath = function (m) {
    const king = m && !m.dead && m.isBoss && m._duel && !m._mqFung && /monkroose/.test(m.modelKey || '') && dist(m.pos, this.player.pos) < 60;
    if (king) R.mute = performance.now() + 3200;
    const r = die0.apply(this, arguments);
    if (king && m.dead) {
      const at = V(m.pos.x, 0, m.pos.z), g = this; m.deathDuration = m.deathTimer = 5.2; m._settle = { t: 0, y: 0, base: 0, side: Math.random() < .5 ? 1 : -1 }; R.fallen = m; slow.call(g, .35, 1); sfx(g, 'fs_impact_low', at, .7, .9); shake(g, .35);
      setTimeout(() => { if (!g.scene) return; sfx(g, 'fs_impact_low', at, .6, 1); shake(g, .45); g.cameraKick?.(at, 1.8); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.spawnDustBillow?.(at.x + Math.cos(a) * 2.4, at.z + Math.sin(a) * 2.4, 3, 1.3); } g.spawnDebrisBurst?.(at.x, at.z, 14, 6, 0x5a4632, { rim: 2.4, spread: 1, startY: .3, spreadY: .3, up: 4, scale: .5, life: 1.2 }); }, 900);
    }
    return r;
  };
  function hush(g) {
    const L = ['spawnShockwaveRing','vfxShock','vfxRune','vfxFlash','vfxArc','spawnShockPillars','vfxPillar','spawnLightPillar','slowMo','epicFlash'], keep = L.map((k) => [k, Object.prototype.hasOwnProperty.call(g, k), g[k]]); for (const k of L) g[k] = () => {};
    return () => { for (const [k, own, f] of keep) if (own) g[k] = f; else delete g[k]; };
  }
  Object.assign(GP, {
    updateBossAI(m) {
      if (!mine(m) || !solo(this)) { if (m._tb) clear(this, m); return orig.updateBossAI.apply(this, arguments); }
      const F = m._tb || start(this, m), st = m.bossState; if (st) { st.cast = 1; st.swing = 9; } m._dash = null;
      const r = orig.updateBossAI.apply(this, arguments); F.engaged = !!r.engaged; if (m.bossState) m.bossState.cast = 1; return { moving: false, engaged: F.engaged };
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments); if (!this.isInWorld) return r;
      try {
        tickRing(this, dt); let on = null;
        for (const m of this.monsters) { if (!m._tb) continue; on = m; if (!m.glbNode) continue; tick(this, m, dt); if (m._tb) frame(this, m, m._tb, dt); }
        if (R.fallen) { settle(R.fallen, dt); if (!R.fallen._settle) R.fallen = null; }
        const L = this._thornNow; if (L && L !== on && !this.monsters.includes(L)) clear(this, L); this._thornNow = on;
      } catch (e) { if (!this._thornErr) { this._thornErr = true; console.warn('[thornback]', e); } }
      return r;
    },
    updateEntityPose(m) { if (m._tr) unpose(m._tr); return orig.updateEntityPose.apply(this, arguments); },
    updateMobVisualsPost(dt) { orig.updateMobVisualsPost.apply(this, arguments); for (const m of this.monsters) if (m._tb && m.meshRoot && m.meshRoot.visible && m.glbNode) { m.meshRoot.rotation.y = m.yaw; pose(this, m, dt); } },
    terrainVisualHeight(x, z) {
      const y = orig.terrainVisualHeight.apply(this, arguments), U = PERCH(); if (!U || !(U.w > 0)) return y;
      const d = Math.hypot(x - U.x, z - U.y); return d > U.z + 2 ? y : y + U.w * (1 - sm((d - U.z) / 2));
    },
    playEntityAnim(m, name) { if (m && m._tb && (name === 'Death01' || name === 'Hit_Chest')) { arguments[1] = 'Idle_Loop'; arguments[2] = false; } return orig.playEntityAnim.apply(this, arguments); },
    staggerMob(m) { if (m && (m._tb || m._thornOf)) return false; return orig.staggerMob.apply(this, arguments); },
    ccApply(m, tag) {
      if (m && m._tb) return false; if (!m || !m._thornOf) return orig.ccApply.apply(this, arguments);
      const F = m._thornOf._tb; if (!F || F.ride !== 'top' || tag === 'vacuum' || F.st === 'buck') return false;
      const was = m.cc && m.cc.st === 1, r = orig.ccApply.apply(this, arguments);
      if (r && tag === 'launch' && !was) { stats.launches++; F.heart.sv -= 6; m._thornOf._tr.kickV += 7; this.spawnDebrisBurst?.(m.pos.x, m.pos.z, 12, 5, 0x5a4632, { rim: .5, spread: .7, startY: .2, up: 6, scale: .5, life: 1.2 }); this.spawnDustBillow?.(m.pos.x, m.pos.z, 2, 1.2); roar(this, m._thornOf, 1.5, .5); sfx(this, 'rock_crumble', m.pos, 1.3, .6); }
      return r;
    },
    applyDamageToMonster(m, dmg, heavy, by) {
      const B = m && (m._thornOf || (m._tb && m)); if (!B || m._tbKill || !B._tb) return orig.applyDamageToMonster.apply(this, arguments);
      const F = B._tb, H = B._head; if (!H || B.dead) { if (B === m && !F.engaged) return orig.applyDamageToMonster.apply(this, arguments); return; }
      const a = Array.prototype.slice.call(arguments), now = performance.now(); if (m === B) { if (now - (F.hitAt || 0) < 40) return; a[0] = H; }          // an area hit counts once
      const hp = H.hp, r = orig.applyDamageToMonster.apply(this, a), n = Math.max(0, hp - H.hp); H.hp = H.maxHp; H.posture = 0; H.dead = false; if (!n) return r;
      F.hitAt = now; stats.hits++; const top = F.ride === 'top', open = F.st === 'jam' || F.st === 'kneel'; if (top) { F.heart.hit = 1; F.heart.sv += 1.6; B._tr.kickV += .7; } else if (!open) F.tp += n / (B.maxHp * T.topple);
      hurt(this, B, n * (top ? T.heartK * (/ranger|arcanist/.test(this.player.classId) ? T.heartFar : 1) : open ? T.headK : T.legK), by); return r;
    },
    perfectParry(m) {
      const r = orig.perfectParry.apply(this, arguments), F = m && m._tb; if (F && F.st === 'gore') { stats.parries++; F.tp = Math.min(1, F.tp + T.parry); F.go('parried'); shake(this, .4); this.cameraKick?.(m.pos, 1.6); } return r;
    },
    jump() {
      const m = this.monsters && this.monsters.find((q) => q._tb && canClimb(this, q)); if (m && this.player.grounded) { const r = orig.jump.apply(this, arguments); climb(this, m, m._tb); return r; }
      const n = this._thornNow, F = n && n._tb; if (F && (F.ride === 'up' || F.ride === 'off')) return; return orig.jump.apply(this, arguments);
    },
    // no wall of light around the ring, no runes under him: the stones and his weight say it
    epicBarrier(m, on) { if (on && mine(m) && solo(this)) return; return orig.epicBarrier.apply(this, arguments); },
    onBossEngaged(m) { if (!mine(m) || !solo(this)) return orig.onBossEngaged.apply(this, arguments); const back = hush(this); try { return orig.onBossEngaged.apply(this, arguments); } finally { back(); } },
    // his parts still pay out, without the old light show
    toppleGiant(m) { if (m && m._tb) return; return orig.toppleGiant.apply(this, arguments); },
    breakPart(m) {
      if (!m || !m._tb) return orig.breakPart.apply(this, arguments);
      const back = hush(this); try { return orig.breakPart.apply(this, arguments); } finally { back(); }
    },
    onBossPhase(m, i) { if (!m._tb) return orig.onBossPhase.apply(this, arguments); const ph = m.bossDef?.phases?.[i]; if (ph?.say) this.addChatMessage?.(m.name, `"${ph.say}"`, 'sys-boss'); }
  });
})();
