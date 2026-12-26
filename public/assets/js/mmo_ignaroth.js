/* =============================================================================
 * CHRONO-RIFT  -  IGNAROTH, THE REMATCH  (the Badlands' world boss)
 *
 * The same dragon as the beach, in his own crater, with everything the hero has learned since.
 *
 *  - HEAD   the thing you fight. A bite that misses buries it in the ash; a bite that is PARRIED drops it
 *           at your feet. Either way: launch it, juggle it, drive it into the ground.
 *  - SPIRES five basalt spires stand in the crater. They stop his fire, and a dive that ends in one brings
 *           him down out of the sky: the longest opening of the fight.
 *  - CATCH  his dive can be parried as the gold ring closes: he is flung over her head and comes down behind her.
 *  - SKY    he rises, the sky burns, and the ground is marked where it will fall.
 *
 * Body, rock and cracked ground come from mmo_wyrm.js.  ?ignaroth=old keeps the previous fight.
 * Tuning: window.CR_IGNAROTH.T
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !window.MMO || !window.CR_WYRM || !CR_WYRM.lib) return;
  if (new URLSearchParams(location.search).get('ignaroth') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype, L = CR_WYRM.lib;
  const T = {
    room: 30, spires: 5, spireAt: 17.5, spireR: 1.7, regrow: 24,
    stand: 13.2, near: 11.2, far: 16.5, walk: 5, back: 2.8, turn: 1.05,
    stuck: 4.4, parried: 6, reach: 12.1, crash: 8, openMax: 15, roam: 2.6, headTop: 5.2, assist: .42, nose: 8.4,
    catchWin: .26, hold: .62, air: 2, high: 14.5, beyond: 18.5, caught: 7,
    clawK: 4, headK: 9, headFar: .62, slam: .03,
    body: { z0: -9, z1: 5.6, r: 4.9 },
    cam: { zoom: 16.4, pitch: .235, fov: 56 }, camOpen: { zoom: 13.8, pitch: .24, fov: 54 }, camSky: { zoom: 23, pitch: .3, fov: 56 }
  };
  const stats = { bites: 0, parries: 0, launches: 0, slams: 0, crashes: 0, caught: 0, sheltered: 0, hits: 0, moves: {} };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _a = V(0, 0, 0), _m = new THREE.Matrix4();
  const zoneDef = (MMO.ZONES || []).find((z) => z.id === 'badlands');
  const owns = (z) => !!(z && z.id === 'badlands');
  const solo = (g) => !g.remotePeers || g.remotePeers.size === 0;
  const mine = (m) => !!(m && m.bossDef && zoneDef && m.bossDef === zoneDef.worldBoss && m.bossDef.model === 'giant/ignaroth');
  window.CR_IGNAROTH = { T, stats, owns };

  const orig = {};
  for (const k of ['updateBossAI','updateMMOWorld','updateMobVisualsPost','applyDamageToMonster','ccApply','perfectParry','toppleGiant','breakPart','playEntityAnim','onBossPhase','staggerMob','onBossEngaged','epicBarrier','damagePlayer']) orig[k] = GP[k];
  const sfx = L.sfx, burst = L.sandburst;
  const shake = (g, k) => { g.screenShake = Math.max(g.screenShake || 0, k); };
  const fwdOf = (m) => ({ x: Math.sin(m.yaw), z: Math.cos(m.yaw) });
  const ground = (g, x, z) => (g.terrainVisualHeight ? g.terrainVisualHeight(x, z) || 0 : 0);
  const say = (g, name, hint, m, dur) => g.showBossCast?.(m, name, hint, dur);
  const clip = (g, m, n, force) => { if (!m._ig) return g.opAnim(m, n); m._ig.want = /^(Fly|Glide|Dive|Idle_Loop)$/.test(n) ? n : null; g.playEntityAnim(m, n, force !== false && !(m._ig.want && m.activeAction && m.actions[n] === m.activeAction && m.activeAction.isRunning())); };

  // ================================================================ the crater
  const R = { built: null, tick: 0, mute: 0 };
  function build(g) {
    const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById.badlands; if (!z || !z.worldBossPos) return;
    const c = V(z.worldBossPos[0], 0, z.worldBossPos[1]); let entry = 1.57, best = 1e9;
    if (g.worldGen.roadDist) for (let a = 0; a < 6.28; a += .09) { const d = g.worldGen.roadDist(c.x + Math.cos(a) * 34, c.z + Math.sin(a) * 34); if (d < best) { best = d; entry = a; } }
    const obs = g.worldObstacles || (g.worldObstacles = []);
    const A = L.makeArena(g, c.x, c.z, c, {
      R: 33, reach: 25,
      list(rnd, lite) {
        // the lip he tore open: sheaves of basalt thrown outward, highest away from the way in
        const out = [], n = lite ? 18 : 40;
        for (let i = 0; i < n; i++) {
          const a = (i + rnd() * .55) / n * 6.2832, far = Math.abs(wrap(a - entry)); if (far < .3) continue;
          const c0 = Math.cos(a), s0 = Math.sin(a), r0 = T.room + 2.8 + (i % 2) * 2.6 + rnd() * 2.4, gx = c.x + c0 * r0, gz = c.z + s0 * r0, big = .5 + .55 * sm((far - .3) / 1.5) * (.75 + .25 * Math.sin(a * 3 + 1));
          obs.push({ x: gx, z: gz, r: 2.3, _ig: true });
          for (let j = 0; j < (lite ? 3 : 6); j++) {
            const q = j ? .9 + rnd() * 2 : 0, b = rnd() * 6.28, h = big * (j ? 2 + rnd() * 4.6 : 6.4 + rnd() * 5), lean = .16 + rnd() * .3;
            out.push({ x: gx + Math.cos(b) * q, z: gz + Math.sin(b) * q, h, r: 1.15 + h * .24 + rnd() * .6, yaw: rnd() * 6.28, lx: s0 * lean, lz: -c0 * lean, at: rnd() * .2, seen: true });
          }
        }
        for (let i = 0; i < (lite ? 16 : 46); i++) { const a = rnd() * 6.28, k = T.room - 1 + rnd() * 6, h = .25 + rnd() * .7; if (Math.abs(wrap(a - entry)) < .2) continue; out.push({ x: c.x + Math.cos(a) * k, z: c.z + Math.sin(a) * k, h, r: .5 + rnd() * .9, yaw: rnd() * 6.28, lx: rnd() * .5, lz: rnd() * .5, at: .1, seen: true }); }
        return out;
      }
    });
    A.c = c; A.t = 2; A.hot = .8; A.grp.visible = true; A.spires = [];
    const geo = [11, 19, 27].map((s) => L.shardGeo(s)), mat = A.rocks[0].im.material, lite = g.bfxLite && g.bfxLite(); A.geo = geo;
    for (let i = 0; i < T.spires; i++) {
      const a = entry + .63 + i / T.spires * 6.2832, S = { x: c.x + Math.cos(a) * T.spireAt, z: c.z + Math.sin(a) * T.spireAt, up: 1, st: 'up', t: 0, sh: 0, fold: 0, ims: [] };
      let s = 31 + i * 97; const rnd = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296), parts = [[], [], []];
      for (let j = 0; j < 8; j++) { const q = j ? .75 + rnd() * .95 : 0, b = j * 2.4 + rnd(), h = j ? 2.2 + rnd() * 4.6 : 8.6 + rnd() * 1.4; parts[j % 3].push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(b) * .12 * q, rnd() * 6.28, -Math.cos(b) * .12 * q)).scale(V(.95 + h * .11, h, .95 + h * .11)).setPosition(Math.cos(b) * q, -.4, Math.sin(b) * q)); }
      S.grp = new THREE.Group();
      parts.forEach((P, k) => { const im = new THREE.InstancedMesh(geo[k], mat, P.length); P.forEach((M, n) => im.setMatrixAt(n, M)); im.castShadow = !lite; im.receiveShadow = true; im.frustumCulled = false; S.grp.add(im); });
      S.ob = { x: S.x, z: S.z, r: T.spireR, _ig: true }; obs.push(S.ob); S.yaw = a; place(g, S); A.grp.add(S.grp); A.spires.push(S);
    }
    g.obstacleGridDirty = true; R.built = A;
  }
  function unbuild(g) {
    const A = R.built; if (!A) return; R.built = null; g.scene.remove(A.grp);
    A.rocks.forEach(({ im }) => im.geometry.dispose()); A.geo.forEach((q) => q.dispose()); A.rocks[0].im.material.dispose(); A.ground.geometry.dispose(); A.gm.dispose();
    g.worldObstacles = (g.worldObstacles || []).filter((o) => !o._ig); g.obstacleGridDirty = true;
  }
  function place(g, S) { const w = S.sh * S.sh * .1; S.grp.position.set(S.x, ground(g, S.x, S.z) - 10.4 * (1 - S.up * (1 - sm(S.fold))), S.z); S.grp.rotation.set(Math.sin(S.t * 41) * w, S.yaw, Math.cos(S.t * 37) * w); }
  function shatter(g, S) {
    if (S.st !== 'up') return; S.st = 'low'; S.t = 0; S.ob.x = 1e6; g.obstacleGridDirty = true;
    for (const y of [1, 3.6, 6.2]) g.spawnDebrisBurst?.(S.x, S.z, 15, 9, 0x2b2725, { rim: 1.2, up: 6, scale: .85, spread: 1.7, startY: y, spreadY: 1.8, life: 2.1 });
    g.spawnDustBillow?.(S.x, S.z, 7, 2.8); g.vfxSparks?.(V(S.x, 3, S.z), 40, { cols: [0xffb05a, 0xff6a2a, 0xffe0a0], speed: [5, 15], life: [.4, 1.1], width: .06, grav: 13, jitter: 2 }); shake(g, .7); sfx(g, 'dragon_stomp', 1, .8);
  }
  function tickCrater(g, dt) {
    const p = g.player && g.player.pos;
    if ((R.tick -= dt) < 0) {
      R.tick = .5; const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById.badlands; if (!z || !z.worldBossPos || !p) return;
      const d = Math.hypot(p.x - z.worldBossPos[0], p.z - z.worldBossPos[1]), out = g.inCove && g.inCove();
      if (!R.built && d < 210 && !out) build(g); else if (R.built && (d > 270 || out)) unbuild(g); return;
    }
    const A = R.built; if (!A || dist(p, A.c) > 120) return;
    L.tickArena(g, A, dt); const E = g._igNow && g._igNow._ig && g._igNow._ig.st === 'open';
    for (const S of A.spires) {
      S.t += dt; let move = S.sh > 0; S.sh = Math.max(0, S.sh - dt * .8);
      const cam = g.camera.position, vx = p.x - cam.x, vz = p.z - cam.z, vl = Math.hypot(vx, vz) || 1, rx = S.x - cam.x, rz = S.z - cam.z, al = (rx * vx + rz * vz) / vl, ac = Math.abs(rx * vz - rz * vx) / vl;
      const hide = al > -3 && (al < vl - 1.4 && ac < 2.6 || E && al < vl + 4 && ac < 5.5) ? 1 : 0, was = S.fold; S.fold = clamp(was + (hide ? 6 : -1.6) * dt, 0, 1); if (S.fold !== was) move = true;
      if (S.st === 'low') { if (S.up > .1) { S.up = Math.max(.1, S.up - dt * 7); move = true; } else if (S.t > T.regrow && dist(p, S) > 5 && !g.monsters.some((m) => m._ig && dist(m.pos, S) < 14)) { S.st = 'rise'; S.t = 0; sfx(g, 'dragon_stomp', .5, .6); } }
      else if (S.st === 'rise') { S.up = Math.min(1, S.up + dt * .8); S.sh = .4; move = true; if (Math.random() < dt * 9) g.spawnDustBillow?.(S.x, S.z, 1, 1.6); if (S.up >= 1) { S.st = 'up'; S.ob.x = S.x; g.obstacleGridDirty = true; } }
      if (move) place(g, S);
    }
  }

  // ================================================================ what the hero can hit: his head, or the near claw
  function makeTarget(g, m) {
    const H = g.createWorldMob('ignaroth_t_' + Date.now().toString(36), { type: 'lava_whelp', name: m.name, level: 1 }, m.pos.x, m.pos.z, null);
    H._igHead = m; H._scripted = true; H.isAdd = true; H.ranged = false; H.dmg = 0; H.speed = 0; H.aggroTimer = 0; H.maxHp = H.hp = 1e7; H.desiredHeight = 2.6;
    try { Object.defineProperty(H, 'targetPos', { configurable: true, get() { return H.pos; }, set() { /* placed by the fight */ } }); } catch (e) { /* keep going */ }
    m._head = H; m._noAim = true; return H;
  }
  function dropTarget(g, m) {
    const H = m && m._head; if (!H) return; m._head = null; m._noAim = false;
    const i = g.monsters.indexOf(H); if (i >= 0) { try { g.removeMob(H, i); } catch (e) { g.monsters.splice(i, 1); } }
    for (const k of ['_blLast','_blAirTarget','_blChase','_blQueued','_blApproach','_blStrike']) { const q = g[k]; if (q === H || (q && q.m === H)) g[k] = null; }
  }
  function placeTarget(g, m, F) {
    const H = m._head, W = m._wr, p = g.player; if (!H) return; H.stunTimer = .25; H.attackAnimTimer = H.windupTimer = 0; H.hover = 0; if (H.meshRoot) H.meshRoot.visible = false;
    if (F.st === 'open') {
      const dx = H.pos.x - F.home.x, dz = H.pos.z - F.home.z, d = Math.hypot(dx, dz), c = H.cc; if (d > T.roam) { H.pos.x = F.home.x + dx / d * T.roam; H.pos.z = F.home.z + dz / d * T.roam; }
      if (c && c.st === 1) { if (c.y > T.headTop) { c.y = T.headTop; c.vy = Math.min(c.vy, 0); } if (F.diving && !c.slam && F.flew > .8) { F.flew = 0; headDown(g, m, F, true); } F.diving = !!c.slam; F.flew = Math.max(F.flew, c.y); }
      else if (F.flew > .8) { const hard = F.diving; F.flew = 0; F.diving = false; headDown(g, m, F, hard); }
    } else {
      const f = fwdOf(m), A = W.feet[0], B = W.feet[1]; H.cc = null; F.flew = 0;
      if ((m.hover || 0) > 1.5 || !A.set) H.pos.set(m.pos.x + f.x * 9, 0, m.pos.z + f.z * 9);
      else { const da = dist(A.p, p.pos), db = dist(B.p, p.pos); if (F.paw == null || Math.abs(da - db) > 1.6) F.paw = da < db ? 0 : 1; const q = F.paw ? B.p : A.p; H.pos.set(q.x + f.x * 1.3, 0, q.z + f.z * 1.3); }
    }
    H.kbVel?.set(0, 0, 0); if (H.meshRoot) H.meshRoot.position.copy(H.pos);
  }
  function headDown(g, m, F, hard) {
    const at = V(m._head.pos.x, 0, m._head.pos.z); burst(g, at.x, at.z, hard ? 1.3 : .75); shake(g, hard ? .6 : .3); sfx(g, 'dragon_stomp', hard ? .9 : .6, .95); if (!hard) return;
    stats.slams++; F.slams++; g.spawnGroundGouge?.(at, { radial: true, width: 8, length: 8, color: 0xff6a2a, surface: 1, dur: 3.6 }); g.cameraKick?.(at, 3); sfx(g, 'dragon_growl', .9, 1.2); hurt(g, m, m.maxHp * T.slam);
  }
  function keepClear(g, m, F) {
    if ((m.hover || 0) > 2.6) return; const p = g.player, B = T.body, f = fwdOf(m), x = p.pos.x - m.pos.x, z = p.pos.z - m.pos.z, s = clamp(x * f.x + z * f.z, B.z0, B.z1); let ox = x - f.x * s, oz = z - f.z * s; const d = Math.hypot(ox, oz);
    if (d >= B.r) return; if (d < .05) { ox = f.z; oz = -f.x; } else { ox /= d; oz /= d; } p.pos.x += (m.pos.x + f.x * s + ox * B.r - p.pos.x) * .35; p.pos.z += (m.pos.z + f.z * s + oz * B.r - p.pos.z) * .35;
  }

  // ================================================================ the fight
  const ORDER = [['bite','slam','bite','dive','sweep'], ['bite','sweep','bite','dive','storm','slam'], ['bite','dive','storm','bite','sweep','dive','slam']];
  const phaseOf = (m) => { const k = m.hp / m.maxHp; return k > .66 ? 0 : k > .33 ? 1 : 2; };
  function start(g, m) {
    const F = m._ig = { st: 'wait', t: 0, i: 0, ph: 0, v: 0, w: 0, flew: 0, slams: 0, engaged: false, home: V(0, 0, 0) };
    F.go = (s) => { F.st = s; F.t = 0; F.a = F.b = 0; stats.moves[s] = (stats.moves[s] || 0) + 1; }; return F;
  }
  function bound(m, pad) { const A = R.built, c = A ? A.c : m.homePos, d = dist(m.pos, c), max = T.room - pad; if (d > max) { m.pos.x = c.x + (m.pos.x - c.x) * max / d; m.pos.z = c.z + (m.pos.z - c.z) * max / d; } }
  function square(g, m, F, dt, k = 1) {
    const p = g.player.pos, d = dist(p, m.pos), e = wrap(Math.atan2(p.x - m.pos.x, p.z - m.pos.z) - m.yaw), w = clamp(e * 1.9, -T.turn, T.turn) * k * (Math.abs(e) < .09 ? .4 : 1);
    F.w += (w - F.w) * Math.min(1, dt * 3.4); const go = Math.abs(e) > 1 ? 0 : d > T.far ? T.walk : d > T.stand + .9 ? T.walk * .55 : d < T.near ? -T.back : 0; F.v += (go * k - F.v) * Math.min(1, dt * 2.6); return Math.abs(e);
  }
  function watch(g, m, W, up = 0) {
    const f = fwdOf(m), p = g.player.pos, y = m.yaw + clamp(wrap(Math.atan2(p.x - m.pos.x, p.z - m.pos.z) - m.yaw), -.85, .85), s = Math.sin(W.t * 1.1) * .5;
    W.hasAim = true; W.aim.set(m.pos.x + Math.sin(y) * 11.4 + f.z * s, 6.5 + up + Math.sin(W.t * .83) * .35, m.pos.z + Math.cos(y) * 11.4 - f.x * s);
  }
  const set = (W, rate, o) => { Object.assign(W.want, o); W.rate = rate; };
  // his head comes down and stays down: how long depends on what brought it there
  function open(g, m, F, at, max, why) {
    F.home.set(at.x, 0, at.z); F.max = max; F.why = why; F.openT = 0; F.flew = 0; F.slams = 0; F.diving = false; F.v = F.w = 0; if (m._head) { m._head.pos.set(at.x, 0, at.z); m._head.cc = null; } F.go('open');
    if (!g._igTold) { g._igTold = true; g.showLootToast?.('S + attack launches the head · follow it up'); }
  }
  function catchable(g) {
    const p = g.player, w = T.catchWin + (g.tv ? g.tv('parryWindow') || 0 : 0);
    return !p.dead && !(p.dodgeTimer > 0) && p.pos.y < 1.2 && g._parryPressAt && g.cNow && g.cNow() - g._parryPressAt <= w;
  }
  // ---- the cue: one gold ring drawing in on her. It meets the inner line as the fire arrives
  const ringVS = 'varying vec2 vP; void main(){ vP=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); gl_Position=projectionMatrix*(c+vec4(position.xy*3.6,0.,0.)); }';
  const ringFS = `varying vec2 vP; uniform float uK, uA, uHit, uSeed;
    void main(){ float d=length(vP), px=fwidth(d)*1.1, rest=.30, r=mix(rest,.94,uK), w=mix(.018,.008,uK);
      float a=1.-smoothstep(w,w+px,abs(d-r)), b=(1.-smoothstep(.005,.005+px,abs(d-rest)))*.55*(1.-uK*.6);
      float s=(1.-smoothstep(w+.012,w+.05,abs(d-r)))*.34;                       // a soft dark edge keeps it readable on bright sand
      float on=step(.001,uHit), o=1.-uHit, an=atan(vP.y,vP.x), id=floor(an*5.73+uSeed), j=fract(sin(id*78.2)*437.5), at=abs(fract(an*5.73+uSeed)-.5)*d;
      float len=(.35+.6*j)*(.5+.5*sqrt(uHit)), ray=(1.-smoothstep(.0,.030*o+.003,at))*smoothstep(.06,.30,d)*(1.-smoothstep(len*.7,len,d))*smoothstep(uHit*.75*len,uHit*.75*len+.10,d);
      float h=on*(ray*o*1.2+(1.-smoothstep(0.,.012+.03*uHit,abs(d-.16-.62*sqrt(uHit))))*o*o*.45+exp(-d*d*34.)*o*o*o*.9);
      vec3 c=mix(vec3(1.,.72,.20),vec3(1.,.95,.72),smoothstep(.30,.0,uK)); float k=mix(max(a,b),min(h,1.),on);
      c=mix(c,mix(vec3(1.,.60,.16),vec3(1.,.97,.86),clamp(h,0.,1.)),on);
      gl_FragColor=vec4(mix(vec3(.16,.07,.02),c,clamp(k*1.6+on,0.,1.)),max(k,s*(1.-on))*uA); }`;
  function ringOf(g) {
    if (R.ring) return R.ring;
    const M = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: ringVS, fragmentShader: ringFS, transparent: true, depthTest: false, depthWrite: false, extensions: { derivatives: true }, uniforms: { uK: { value: 1 }, uA: { value: 0 }, uHit: { value: 0 }, uSeed: { value: 0 } } }));
    M.frustumCulled = false; M.renderOrder = 9; M.name = 'ParryRing'; g.scene.add(M); return (R.ring = { M, u: M.material.uniforms, warm: 4, hit: 0 });
  }
  function ringTick(g, F, dt) {
    const Q = ringOf(g), p = g.player; let a = 0;
    if (Q.hit > 0) { Q.hit += (performance.now() - Q.at) / 1000 / .42; Q.at = performance.now(); Q.u.uHit.value = Math.min(1, Q.hit); Q.u.uK.value = 0; a = Math.min(1, (1 - Q.hit) * 3); if (Q.hit >= 1) { Q.hit = Q.a = a = 0; Q.u.uHit.value = 0; } }
    else if (F && F.st === 'dive' && F.burn && !F.struck && !p.dead) {
      const len = F.burn.len, x = p.pos.x - F.from.x, z = p.pos.z - F.from.z, al = (x * F.dir.x + z * F.dir.z) / len - .03, ac = Math.abs(x * F.dir.z - z * F.dir.x), eta = g.bfxDiveEta ? g.bfxDiveEta(F.burn, al) : 9;
      if (eta > -.05 && eta < .85 && al > 0 && al < 1 && ac <= 3.5) { a = Math.min(1, (.85 - eta) / .15); Q.u.uK.value = clamp(eta / .85, 0, 1); }
    }
    Q.a = a > (Q.a || 0) ? a : Math.max(a, (Q.a || 0) - dt / .12); Q.u.uA.value = Q.a; if (Q.warm > 0) Q.warm--; Q.M.visible = Q.a > .003 || Q.warm > 0;
    if (Q.M.visible && Q.hit > 0) { const d = F && F.dir || { x: 0, z: 0 }; Q.M.position.set(p.pos.x - d.x * .9, ground(g, p.pos.x, p.pos.z) + 1.5, p.pos.z - d.z * .9); }
    else if (Q.M.visible) Q.M.position.set(p.pos.x, ground(g, p.pos.x, p.pos.z) + p.pos.y + 1.15, p.pos.z);
  }
  // where he comes down: straight on past her, or turned until there is room for him inside the crater
  function landing(g, m, F) {
    if (F.spot) return F.spot();                                       // the beach picks its own place (mmo_wyrm.js)
    const p = g.player.pos, c = R.built ? R.built.c : m.homePos, y0 = Math.atan2(F.dir.x, F.dir.z);
    for (let i = 0; i < 13; i++) { const y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .26, x = p.x + Math.sin(y) * T.beyond, z = p.z + Math.cos(y) * T.beyond; if (Math.hypot(x - c.x, z - c.z) < T.room - 4 || i === 12) return { x, z, y }; }
  }
  function catchDive(g, m, F, u) {
    const d = F.dir, face = Math.atan2(-d.x, -d.z); F.struck = true; stats.caught++; g.endBlock?.();
    g.bfxDiveStop?.(F.burn, u); const back = hush(g); try { g.perfectParry(m); } finally { back(); }
    F.go('caught'); if (m._wr) m._wr.tumble = true; F.c0 = { x: m.pos.x, z: m.pos.z, h: m.hover }; F.L = landing(g, m, F); F.way = Math.atan2(d.x, d.z); F.n = 0; F.puff = 0; F.shot = { off: false, y: g.cameraYaw, z: g.cameraZoom, p: g.cameraPitch };
    { const y0 = g.cameraYaw, goal = F.L.y + Math.PI, near = (R.built ? R.built.spires : []).filter((S) => S.st === 'up' && dist(S, g.player.pos) < 11), inway = (s) => near.filter((S) => { const a = Math.atan2(S.x - g.player.pos.x, S.z - g.player.pos.z), all = Math.abs(wrapTo(goal - y0, s)), at = Math.abs(wrapTo(a - y0, s)); return at < all + .5 || at > 5.8; });
      const L = inway(1), M = inway(-1), direct = wrap(goal - y0) < 0 ? -1 : 1, s = L.length === M.length ? direct : L.length < M.length ? 1 : -1; F.shot.s = s; F.block = s > 0 ? L : M; }
    F.act = g.sigPlay?.('catch', { face, feet: 1.55, free: T.hold + T.air - .1, end: 2.95, turnAt: T.hold, turnTo: wrap(F.L.y + Math.PI), then: wrap(F.L.y) });
    g.hitStopTimer = .012; slow.call(g, .32, .42); g.fxDim?.(.5, .45, .55); shake(g, .5); g.epicCallout?.('DIVE BROKEN', '#ffd56b');
    sfx(g, 'dragon_stomp', .9, 1.15); sfx(g, 'dragon_growl', .9, 1.3); clash(g, F, 1);
  }
  // light and dust thrown out past her on both sides. k: 1 as he is caught, 2 as he is thrown
  function clash(g, F, k) {
    const p = g.player.pos, d = F.dir, at = V(p.x - d.x * .9, 1.45, p.z - d.z * .9), lite = g.bfxLite?.(), up = k === 2;
    if (R.ring) { R.ring.hit = .02; R.ring.at = performance.now(); R.ring.u.uSeed.value = Math.random() * 9; }
    g.vfxLight?.(at, 14, 0xffb050, 1.6, .5);
    for (const s of [-1, 1]) {
      const o = V(d.z * s + d.x * .7, up ? 1.1 : .28, -d.x * s + d.z * .7).normalize();
      g.vfxSparks?.(at, lite ? 8 : 22, { dir: o, cone: .82, cols: [0xffe7a8, 0xffb050, 0xff7a2a], speed: [9, 24], life: [.18, .5], width: .035, drag: 2.6, grav: 9, jitter: .15 });
      g.vfxDust?.(V(p.x + o.x * 1.6, 0, p.z + o.z * 1.6), 1.6, { dir: { x: o.x, z: o.z }, force: 1.5, chips: 5 }); g.spawnDustBillow?.(p.x + o.x * 4.4, p.z + o.z * 4.4, lite ? 1 : 3, 1.5);
    }
    g.worldReact?.(V(p.x, 0, p.z), { r: up ? 10 : 8, force: 1, kind: 'blast' }); g.cameraKick?.(at, up ? 3 : 2);
  }
  function diveLine(g, m, F) {                                       // through the hero, and into a spire if one stands behind them
    const p = g.player.pos, A = R.built, d = dist(p, m.pos); let yaw = Math.atan2(p.x - m.pos.x, p.z - m.pos.z), best = T.assist; F.spire = null;
    for (const S of A ? A.spires : []) { if (S.st !== 'up') continue; const q = dist(S, m.pos), off = Math.abs(wrap(Math.atan2(S.x - m.pos.x, S.z - m.pos.z) - yaw)); if (q < d - 1 || q < 11 || Math.sin(Math.min(1.5, off)) * d > 3.1) continue; if (off < best) { best = off; F.spire = S; } }
    if (F.spire) { yaw = Math.atan2(F.spire.x - m.pos.x, F.spire.z - m.pos.z); F.len = dist(F.spire, m.pos) - T.nose; } else F.len = d + 14;
    F.dir = V(Math.sin(yaw), 0, Math.cos(yaw)); F.from = V(m.pos.x, 0, m.pos.z); F.to = V(F.from.x + F.dir.x * F.len, 0, F.from.z + F.dir.z * F.len);
    // near the rim he pulls out sooner. The line itself always runs through her
    if (!F.spire) { const c = A ? A.c : m.homePos, x = F.from.x - c.x, z = F.from.z - c.z, b = x * F.dir.x + z * F.dir.z, q = b * b - x * x - z * z + (T.room - 6) ** 2; F.len = Math.max(8, d - 3, Math.min(F.len, q > 0 ? Math.sqrt(q) - b : 0)); F.to.set(F.from.x + F.dir.x * F.len, 0, F.from.z + F.dir.z * F.len); }
  }
  const shelter = (g, m) => { const A = R.built, p = g.player.pos, ax = p.x - m.pos.x, az = p.z - m.pos.z, l = Math.hypot(ax, az); return A && A.spires.find((S) => { if (S.st !== 'up') return false; const x = S.x - m.pos.x, z = S.z - m.pos.z, al = (x * ax + z * az) / l; return al > 5 && al < l && Math.abs(x * az - z * ax) / l < 2.3; }); };

  const S = {
    wait() {},
    roar(g, m, F, dt, W) {
      if (!F.a) { F.a = 1; clip(g, m, 'Roar'); sfx(g, 'dragon_roar_fierce', .85, F.ph ? 1.02 : .94); F.v = F.w = 0; if (R.built) R.built.hot = [.9, 1.3, 1.75][F.ph]; }
      const k = sm(F.t / .5) * (1 - sm((F.t - 1.5) / .4)); set(W, 7, { pitch: -.04 * k, flare: .6 * k, drop: -.2 * k, neck: 0, lunge: 0, roll: 0, ik: 1, front: 0 }); W.hasAim = false;
      if (F.t > .62 && F.a === 1) { F.a = 2; shake(g, .55); g.fovPunch?.(4); const A = R.built; if (A) for (const S of A.spires) S.sh = .5; }
      if (F.a === 2 && F.t < 1.5) { F.wind = (F.wind || 0) - dt; if (F.wind <= 0) { F.wind = .09; const f = fwdOf(m), x = m.pos.x + f.x * 12, z = m.pos.z + f.z * 12; g.vfxSparks?.(V(x, 1 + Math.random() * 3, z), 5, { dir: V(f.x, 0, f.z), cone: .5, speed: [12, 22], life: [.25, .5], cols: [0xd9c39a, 0xffc98a], width: .04 }); } }
      if (F.t > 1.95) F.go('stalk');
    },
    stalk(g, m, F, dt, W) {
      if (!F.a) { F.a = 1; clip(g, m, 'Idle_Loop'); } const off = square(g, m, F, dt); set(W, 4.5, { drop: .7, lunge: 0, pitch: .05, roll: 0, flare: .06, neck: .82, ik: 1, front: 1 }); watch(g, m, W);
      const ph = phaseOf(m); if (ph > F.ph) { F.ph = ph; F.i = 0; m.enraged = ph > 1; const w = m.giant && m.giant.parts.find((q) => q.effect === (ph > 1 ? 'weaken' : 'sever') && !q.broken); if (w) g.breakPart(m, w.id, false); F.go('roar'); return; }
      if (F.t > [.9, .7, .5][F.ph] && ((off < .3 && dist(g.player.pos, m.pos) < T.far + 2) || F.t > 3.6)) { const O = ORDER[F.ph]; F.go(O[F.i++ % O.length]); }
    },
    // ---- bite: it glints as it falls. Dodge it and it sticks in the ash; parry it and it drops at your feet
    bite(g, m, F, dt, W) {
      const p = g.player.pos, up = [.92, .82, .74][F.ph], hit = up + .15;
      if (!F.a) { F.a = 1; F.mark = null; F.gl = false; clip(g, m, 'Idle_Loop'); stats.bites++; say(g, 'Rending Bite', 'Parry the glint, or dodge late', m, hit); sfx(g, 'dragon_growl', .6, .95); }
      if (F.t < up) {
        if (F.t < up * .55) square(g, m, F, dt, .55); else F.v = F.w = 0; const k = sm(F.t / (up * .72)), f = fwdOf(m); set(W, 8, { drop: -.35 * k, lunge: -1.9 * k, pitch: -.2 * k, flare: .55 * k, neck: .95, ik: 1, front: 1 });
        W.hasAim = true; W.aim.set(m.pos.x + f.x * (9.6 - 3 * k), 8.6 + 2.3 * k, m.pos.z + f.z * (9.6 - 3 * k));
        if (!F.mark && F.t >= up * .5) { const a = clamp(wrap(Math.atan2(p.x - m.pos.x, p.z - m.pos.z) - m.yaw), -.5, .5), d = clamp(dist(p, m.pos), 13.2, 15), y = m.yaw + a; F.mark = V(m.pos.x + Math.sin(y) * d, 0, m.pos.z + Math.cos(y) * d); g.spawnBossTelegraph?.('circle', { x: F.mark.x, z: F.mark.z, radius: 2.9 }, hit - F.t, 0xff3b2c, null); }
        if (!F.gl && hit - F.t < .34) { F.gl = true; g.glintAt ? g.glintAt(m, .5, 0xffe2a0, 1.4) : g.glintFlash?.(m); } return;
      }
      set(W, 19, { drop: 1.5, lunge: 1.5, pitch: .17, flare: -.25, neck: 1 }); W.aim.set(F.mark.x, 1, F.mark.z);
      if (F.t >= hit) {
        burst(g, F.mark.x, F.mark.z, 1); sfx(g, 'dragon_stomp', .8, .9); shake(g, .5); g.cameraKick?.(F.mark, 2.4); g.spawnGroundGouge?.(F.mark, { radial: true, width: 6, length: 6, color: 0xff6a2a, surface: 1, dur: 3.4 });
        const at = F.mark; if (dist(p, at) < 2.9 && p.y < 2.4) { (m._meleeLabels = m._meleeLabels || new Set()).add('Rending Bite'); g.bossHit(m, 1.9, 'Rending Bite'); } if (F.st === 'bite') open(g, m, F, at, T.stuck, 'bite');
      }
    },
    open(g, m, F, dt, W) {
      const H = m._head, air = H && H.cc && H.cc.st === 1, crash = F.why === 'crash'; if (!H) return;
      F.openT += dt * (air ? .32 : 1); const y = air ? H.cc.y : 0, lift = sm(y / 3), wig = air || F.t < .5 ? 0 : Math.max(0, Math.sin(F.t * 5.2)) * (crash ? .1 : .22);
      set(W, air ? 11 : 8, { drop: (crash ? 2.4 : 1.5) - 1 * lift, lunge: 1.2 - .3 * lift, pitch: .16 - .22 * lift, flare: (crash ? -.85 : -.2) + .55 * lift, neck: 1, nod: .45 + .75 * lift, roll: Math.sin(W.t * 6) * .05 * lift + (crash ? .1 : 0) }); W.hasAim = true; W.aim.set(H.pos.x, 1 + y + wig, H.pos.z);
      if ((F.openT > F.max && !air) || F.t > T.openMax || F.slams >= (crash ? 3 : 2) && !air && F.flew === 0) { if (H) H.cc = null; F.go('recover'); }
    },
    recover(g, m, F, dt, W) {
      if (!F.a) { F.a = 1; clip(g, m, 'Idle_Loop'); sfx(g, 'dragon_growl', .55, 1.1); g.spawnDustBillow?.(F.home.x, F.home.z, 2, 1.4); if (F.why === 'crash' && m.giant) { const w = m.giant.parts.find((q) => q.effect === 'wing' && !q.broken); if (w) g.breakPart(m, w.id, false); } }
      const k = sm(F.t / .7), s = Math.sin(F.t * 21) * (1 - k); set(W, 6.5, { drop: .6, lunge: -.5 * (1 - k), pitch: 0, flare: .22 * (1 - k), neck: .85, nod: .15, roll: s * .05 }); watch(g, m, W); W.aim.x += s * .9; W.aim.z += s * .5; if (F.t > .8) F.go('stalk');
    },
    // ---- slam: the wave runs along the ground
    slam(g, m, F, dt, W) {
      const p = g.player, hit = 1.02, f = fwdOf(m);
      if (!F.a) { F.a = 1; F.ring = -1; F.struck = false; F.down = false; clip(g, m, 'Idle_Loop'); say(g, 'Cinder Break', 'Jump the wave', m, hit); sfx(g, 'dragon_wings', .5, .9); }
      if (F.t < hit) {
        square(g, m, F, dt, .4); const k = sm(F.t / .7); set(W, 8.5, { drop: -.9 * k, lunge: -2.1 * k, pitch: -.46 * k, flare: .95 * k, neck: .8, ik: 1, front: 1 - k }); W.hasAim = true; W.aim.set(m.pos.x + f.x * 7.5, 13.2, m.pos.z + f.z * 7.5);
        if (hit - F.t < .13) { set(W, 24, { drop: 1.4, lunge: 1.1, pitch: .12, flare: -.4, front: 1 }); W.aim.y = 5; if (!F.down) { F.down = true; W.feet[0].snap = W.feet[1].snap = true; } }
        if (F.a === 1 && F.t > .1) { F.a = 2; g.spawnBossTelegraph?.('circle', { x: m.pos.x + f.x * 8.6, z: m.pos.z + f.z * 8.6, radius: 5 }, hit - F.t, 0xff3b2c, null); } return;
      }
      F.v = F.w = 0;
      if (F.ring < 0) {
        F.ring = 0; F.c = V(m.pos.x + f.x * 8.6, 0, m.pos.z + f.z * 8.6); burst(g, F.c.x + f.z * 3.3, F.c.z - f.x * 3.3, .95); burst(g, F.c.x - f.z * 3.3, F.c.z + f.x * 3.3, .95); sfx(g, 'dragon_stomp', .9, .82); shake(g, .6); g.cameraKick?.(F.c, 3);
        g.vfxGroundRing?.(F.c, 2.5, 19, 0xffa05a, 0xfff0d0, 1.05); g.spawnGroundGouge?.(F.c, { radial: true, width: 11, length: 11, color: 0xff6a2a, surface: 1, dur: 3.4 }); if (dist(p.pos, F.c) < 4.6 && p.pos.y < 2.4) { F.struck = true; g.bossHit(m, 1.6, 'Cinder Break'); }
      }
      F.ring += dt; const r = 2.5 + F.ring * 15.5;
      if (r < 19) { F.puff = (F.puff || 0) - dt; if (F.puff <= 0) { F.puff = .035; for (let i = 0; i < 6; i++) { const a = Math.random() * 6.283; g.spawnDebrisBurst?.(F.c.x + Math.sin(a) * r, F.c.z + Math.cos(a) * r, 2, 2, 0x4a3a30, { up: 4.4, scale: .24, spread: .7, startY: .1, spreadY: .3, life: .75 }); } } if (!F.struck && Math.abs(dist(p.pos, F.c) - r) < 1.1 && p.pos.y < .7) { F.struck = true; g.bossHit(m, 1.3, 'Cinder Break'); } }
      set(W, 6, { drop: 1.1, lunge: .7, pitch: .07, flare: 0, neck: .8, front: 1 }); watch(g, m, W, -2.2); if (F.ring > 1.2) F.go('stalk');
    },
    // ---- sweep: fire walks across the crater. Rock stops it
    sweep(g, m, F, dt, W) {
      const p = g.player, wind = 1.05, run = 1.9, f = fwdOf(m);
      if (!F.a) { F.a = 1; F.struck = false; F.spot = { pos: V(0, 0, 0) }; F.sgn = Math.random() < .5 ? -1 : 1; clip(g, m, 'Idle_Loop'); say(g, 'Ember Tide', 'Roll through it, or put a spire between you', m, wind); sfx(g, 'dragon_growl', .7, .8); }
      if (F.t < wind) {
        square(g, m, F, dt, .6); const k = sm(F.t / .75), s = F.sgn * -4.5 * k; set(W, 7, { drop: .4 * k, lunge: -1.2 * k, pitch: -.1 * k, flare: .4 * k, neck: .95, ik: 1, front: 1 }); W.hasAim = true; W.aim.set(m.pos.x + f.x * 8.8 + f.z * s, 8.4 + k, m.pos.z + f.z * 8.8 - f.x * s);
        F.em = (F.em || 0) - dt; if (F.em <= 0) { F.em = .05; g.vfxSparks?.(W.jaw.clone(), 3, { cols: [0xffd27a, 0xff7a2a], speed: [1, 4], life: [.25, .5], width: .07, drag: 3, grav: -2 }); } return;
      }
      F.v = F.w = 0;
      if (F.a === 1) {
        F.a = 2; const d = clamp(dist(p.pos, m.pos), 12.5, 18), h = 11.5; F.from = V(m.pos.x + f.x * d - f.z * h * F.sgn, 0, m.pos.z + f.z * d + f.x * h * F.sgn); F.dir = V(f.z * F.sgn, 0, -f.x * F.sgn); F.len = h * 2; F.spot.pos.copy(F.from);
        g.storyStartWyrmBreath?.(m, F.spot); const br = g._slState && g._slState.breath; if (br) br.free = true; F.fire = true; g.worldReact?.(F.from, { r: 4.2, force: .7, kind: 'fire', dir: F.dir }); g.bfxFire?.(F.from, F.dir, F.len, 4.2, 3.4, run, 0); g.bfxScorch?.(F.from, F.dir, F.len, 4.4, run, 0); sfx(g, 'dragon_fire', .85, 1);
      }
      const u = clamp((F.t - wind) / run, 0, 1); F.spot.pos.copy(F.from).addScaledVector(F.dir, F.len * u); set(W, 7, { drop: 1.1, lunge: .7, pitch: .08, flare: .18, neck: 1 }); _a.subVectors(F.spot.pos, m.pos).setY(0).normalize(); W.aim.set(m.pos.x + _a.x * 11, 5.2, m.pos.z + _a.z * 11); if (u < 1) shake(g, .09);
      if (!F.struck && u < 1 && p.pos.y < 2 && dist(p.pos, F.spot.pos) < 2.7) { F.struck = true; const S = shelter(g, m); if (S) { stats.sheltered++; S.sh = .8; g.spawnFloatingText?.(V(p.pos.x, 2.4, p.pos.z), 'SHELTERED', '#ffe2a8', 18); } else g.bossHit(m, 1.6, 'Ember Tide'); }
      if (u >= 1 && F.fire) { F.fire = false; g.storyStopWyrmBreath?.(); } if (F.t > wind + run + .4) F.go('stalk');
    },
    // ---- dive: through you, and into whatever stands behind you
    dive(g, m, F, dt, W) {
      const p = g.player; F.v = F.w = 0; const turn = (x, z, k) => { m.yaw += wrap(Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw) * Math.min(1, dt * k); m.targetYaw = m.yaw; }, ph = (n) => { F.a = n; F.pt = 0; F.once = 0; };
      if (!F.a) { ph(1); clip(g, m, 'TakeOff'); sfx(g, 'dragon_wings', .72, 1.04); W.hasAim = false; set(W, 7, { drop: 1.4, lunge: 0, pitch: 0, flare: 0, neck: 0, ik: 1, front: 1, roll: 0 }); }
      F.pt += dt;
      if (F.a === 1) {
        if (F.pt > .4 && !F.once) { F.once = 1; Object.assign(W.want, { drop: 0, ik: 0 }); g.spawnDustBillow?.(m.pos.x, m.pos.z, 5, 2.6); g.spawnDebrisBurst?.(m.pos.x, m.pos.z, 20, 11, 0x4a3a30, { rim: 4, up: 3, scale: .22, spread: 1, life: 1.2 }); }
        m.hover = sm((F.pt - .42) / .85) * 7.5; turn(p.pos.x, p.pos.z, 2.4);
        if (F.pt > 1.25) { clip(g, m, 'Fly'); ph(2); F.burn = null; say(g, 'Dive Burn', 'Parry as the ring closes, or lure him into a spire', m, 1.7); }
      } else if (F.a === 2) {                                            // he follows you for a moment, then the line is set
        m.hover = 7.5 + Math.sin(F.pt * 4) * .3; if (F.pt < .7) { turn(p.pos.x, p.pos.z, 5); return; }
        if (!F.once) {
          F.once = 1; diveLine(g, m, F); F.struck = false;
          F.burn = g.bfxDiveBurn?.(F.from, F.dir, { warn: 1.05, len: F.len + (F.spire ? T.nose - 1.5 : 5), width: 7, onPass: (u0, u1) => { if (F.struck || m.dead) return; const len = F.len + 5, x = p.pos.x - F.from.x, z = p.pos.z - F.from.z, al = (x * F.dir.x + z * F.dir.z) / len, ac = Math.abs(x * F.dir.z - z * F.dir.x); if (al >= u0 - .03 && al <= u1 + .03 && ac <= 3.5) { if (catchable(g)) { catchDive(g, m, F, al); return; } F.struck = true; g.bossHit(m, 2, 'Dive Burn'); } } });
        }
        turn(F.to.x, F.to.z, 7); const b = sm((F.pt - .7) / 1) * 3; m.pos.x = F.from.x - F.dir.x * b; m.pos.z = F.from.z - F.dir.z * b;
        if (F.pt > 1.62) { clip(g, m, 'Dive'); sfx(g, 'dragon_roar_flyby', .7, 1); F.s = V(m.pos.x, 0, m.pos.z);
          const len = F.len + 3, al = ((p.pos.x - F.from.x) * F.dir.x + (p.pos.z - F.from.z) * F.dir.z), eta = F.burn && g.bfxDiveEta ? g.bfxDiveEta(F.burn, al / F.burn.len - .03) : .3; F.pow = clamp(Math.log(clamp((al - T.reach + 3) / len, .02, .9)) / Math.log(clamp(eta / .98, .1, .9)), 1.4, 3); ph(3); }
      } else if (F.a === 3) {
        const D = .98, u = clamp(F.pt / D, 0, 1), e = Math.pow(u, F.pow || 2); m.pos.x = F.s.x + (F.to.x - F.s.x) * e; m.pos.z = F.s.z + (F.to.z - F.s.z) * e; m.hover = 7.5 - (F.spire ? 5.6 : 4.4) * Math.sin(Math.min(1, u * 1.6) * Math.PI * .5); W.want.roll = Math.sin(u * Math.PI) * .2;
        { const f = fwdOf(m), near = 1 - sm((u - .55) / .25); W.hasAim = near > .02; W.rate = 14; W.want.neck = near; W.want.pitch = .2 * near; W.want.nod = .1; W.aim.set(m.pos.x + f.x * 12, 1.7 + m.hover * .12, m.pos.z + f.z * 12); }
        if (u >= 1) { W.want.roll = 0; if (F.spire && F.spire.st === 'up') { crash(g, m, F, W); ph(5); } else { clip(g, m, 'Land'); ph(4); } }
      } else if (F.a === 4) {
        turn(p.pos.x, p.pos.z, 2.2 + F.pt * 2); m.hover = 3.1 * (1 - sm(F.pt / .62));
        if (F.pt > .62 && !F.once) { F.once = 1; m.hover = 0; set(W, 14, { ik: 1, drop: 1.8 }); burst(g, m.pos.x, m.pos.z, 1.1); sfx(g, 'dragon_stomp', .9, .86); shake(g, .6); g.vfxGroundRing?.(V(m.pos.x, 0, m.pos.z), 4, 13, 0xffa05a, 0xfff0d0, .6); }
        if (F.pt > 1.15) { const again = F.ph > 1 && !F.twice; F.twice = again; F.go(again ? 'dive' : 'stalk'); }
      } else {                                                          // out of the sky: he hits, drops, and his head follows
        const k = clamp(F.pt / .42, 0, 1); m.hover = 1.9 * (1 - k * k); W.hasAim = true; const f = fwdOf(m), hx = m.pos.x + f.x * 12.4, hz = m.pos.z + f.z * 12.4; W.aim.set(hx, 6 - 5 * k, hz); set(W, 13, { drop: 2.4 * k, ik: k, neck: 1, lunge: 1.2, pitch: .2, flare: -.85, roll: .22 * (1 - k) + .1, front: 1, nod: .45 });
        if (k >= 1 && !F.once) { F.once = 1; m.hover = 0; burst(g, m.pos.x + f.x * 4, m.pos.z + f.z * 4, 1.4); burst(g, hx, hz, 1); sfx(g, 'dragon_stomp', 1, .7); shake(g, .85); g.cameraKick?.(m.pos, 3.4); }
        if (F.pt > .6) open(g, m, F, { x: hx, z: hz }, T.crash, 'crash');
      }
    },
    // ---- caught: his jaws stop on her weapon; then up, over her head, and down behind her
    caught(g, m, F, dt, W) {
      const p = g.player.pos, d = F.dir, c = F.c0; F.v = F.w = 0; if (F.t < T.hold + T.air) g._bossCast = g._bossCast && g._bossCast.mob === m ? null : g._bossCast;
      const pin = (o) => { for (const k in o) { W.want[k] = W.cur[k] = o[k]; if (W.cv) W.cv[k] = 0; } };
      if (F.block && F.t > .03) { for (const P of F.block) { shatter(g, P); P.t = -8; } F.block = null; }
      if (F.t < T.hold) {                                               // he leans his whole weight on her, and she gives a step
        const k = sm(F.t / .09), s = sm(F.t / T.hold), push = 2.6 * dt * (1 - s) / T.hold; p.x += d.x * push; p.z += d.z * push;
        const X = p.x - d.x * (T.reach - .3 * s), Z = p.z - d.z * (T.reach - .3 * s); m.pos.x = c.x + (X - c.x) * k; m.pos.z = c.z + (Z - c.z) * k; m.hover = c.h + (2.2 - c.h) * k; m.yaw = m.targetYaw = F.way;
        const n = Math.sin(W.t * 43) * .5 + Math.sin(W.t * 29) * .5; W.hasAim = true; W.aim.set(p.x - d.x * 1.15 + d.z * n * .07, 1.62 + n * .05, p.z - d.z * 1.15 - d.x * n * .07); set(W, 20, { neck: 1, nod: .1, pitch: .16, drop: 0, lunge: .4 * k, roll: n * .03, flare: -.35, ik: 0, front: 0 }); W.xw.jaw = .75; W.xw.back = .7; W.xw.heat = 1.4; W.xr = 24;
        F.puff -= dt; if (F.puff <= 0) { F.puff = .045; g.vfxSparks?.(V(p.x - d.x * .95, 1.5, p.z - d.z * .95), g.bfxLite?.() ? 2 : 5, { dir: V(d.x * .5, .8, d.z * .5), cone: .35, cols: [0xffe7a8, 0xff9a3a], speed: [5, 14], life: [.12, .32], width: .03, drag: 3, grav: 10 }); if (F.n++ % 3 === 0) g.vfxDust?.(V(p.x + d.x * 1.1, 0, p.z + d.z * 1.1), .6, { dir: { x: d.x, z: d.z }, force: .35, chips: 3 }); }
        return;
      }
      const u = clamp((F.t - T.hold) / T.air, 0, 1), L = F.L;
      if (F.a < 1) { F.a = 1; F.c1 = { x: m.pos.x, z: m.pos.z, h: m.hover }; W.hasAim = false; clip(g, m, 'Fly'); clash(g, F, 2); shake(g, .55); slow.call(g, .5, .3); sfx(g, 'dragon_roar_fierce', .8, 1.25); sfx(g, 'dragon_wings', .7, .8); g.spawnGroundGouge?.(p, { radial: true, width: 6, length: 6, color: 0xffa040, surface: 1, dur: 3 }); }
      if (F.a < 2) {
        const e = 1 - Math.pow(1 - u, 3), tx = L.x - Math.sin(L.y) * 4.9 - F.c1.x, tz = L.z - Math.cos(L.y) * 4.9 - F.c1.z, tip = sm(u / .7), rr = sm((u - .5) / .45); m.pos.x = F.c1.x + tx * e; m.pos.z = F.c1.z + tz * e; m.hover = F.c1.h * (1 - u) + T.high * Math.sin(Math.PI * Math.pow(u, .7));
        m.yaw = m.targetYaw = F.way + wrap(L.y - F.way) * sm(u / .5);
        { const fold = sm((u - .10) / .13) * (1 - sm((u - .84) / .16)); W.xw.span = (.5 + .5 * Math.sin(u * 19)) * (1 - fold); W.xw.back = .3 + .7 * fold; } W.xw.lash = 1; W.xw.jaw = .9; W.xw.heat = .8; W.xr = 9; W.rate = 30; W.want.neck = .9 * sm(u / .18); W.want.nod = 0; { const f = fwdOf(m), z = 9 * Math.cos(Math.PI * tip); W.hasAim = true; W.aim.set(m.pos.x + f.x * z, m.hover + 6 + 9 * Math.sin(Math.PI * tip), m.pos.z + f.z * z); } W.want.flare = .2 * Math.sin(u * 23); W.want.drop = W.want.lunge = 0; W.want.ik = 0; pin({ pitch: -Math.PI * tip, roll: Math.PI * rr });
        if (u < 1) return;
        // over on his back and rolled upright is the same as turned about: now he faces her
        F.a = 2; F.t2 = 0; const f = fwdOf(m); m.pos.x += f.x * 4.9; m.pos.z += f.z * 4.9; W.tumble = false; m.yaw = m.targetYaw = W.lastYaw = wrap(m.yaw + Math.PI); W.lag = W.lagV = 0; pin({ pitch: 0, roll: 0 }); W.last.set(m.pos.x, 0, m.pos.z); m.hover = 0; clip(g, m, 'Idle_Loop');
        for (const S of R.built ? R.built.spires : []) if (S.st === 'up' && dist(S, m.pos) < 6.5) { shatter(g, S); S.t = -8; }
        const n = fwdOf(m); burst(g, m.pos.x, m.pos.z, 1.5); burst(g, m.pos.x + n.x * 6, m.pos.z + n.z * 6, 1.3); g.spawnDustBillow?.(m.pos.x + n.x * 4, m.pos.z + n.z * 4, 7, 3.2); g.spawnGroundGouge?.(V(m.pos.x + n.x * 2, 0, m.pos.z + n.z * 2), { radial: true, width: 13, length: 13, color: 0xff6a2a, surface: 1, dur: 4 }); g.worldReact?.(V(m.pos.x, 0, m.pos.z), { r: 16, force: 1, kind: 'blast' }); sfx(g, 'dragon_stomp', 1, .66); sfx(g, 'dragon_growl', .9, 1.2); shake(g, .8); g.cameraKick?.(m.pos, 3); W.joltV.y -= 14; L2(m, W); F.fall = true;
      }
      F.t2 += dt; const f = fwdOf(m), k = sm(F.t2 / .22), hx = m.pos.x + f.x * 12.2, hz = m.pos.z + f.z * 12.2; W.hasAim = true; W.aim.set(hx, 4.4 - 3.4 * k, hz); set(W, 16, { drop: 2.4, ik: 1, neck: 1, lunge: 1.2, pitch: .14, flare: -.85, roll: .12, front: 1, nod: .45 });
      if (F.t2 > .24) { if (F.fall) { F.fall = false; burst(g, hx, hz, .9); shake(g, .4); } if (F.land) { F.land(hx, hz); return; } open(g, m, F, { x: hx, z: hz }, T.caught, 'crash'); hurt(g, m, m.maxHp * T.slam); }
    },
    // ---- storm: he hangs over the crater and the sky comes down in marked circles
    storm(g, m, F, dt, W) {
      const p = g.player; F.v = F.w = 0;
      if (!F.a) { F.a = 1; F.n = 0; clip(g, m, 'TakeOff'); sfx(g, 'dragon_wings', .72, 1.04); W.hasAim = false; set(W, 7, { drop: 0, lunge: 0, pitch: 0, flare: 0, neck: 0, ik: 0, front: 1, roll: 0 }); g.spawnDustBillow?.(m.pos.x, m.pos.z, 5, 2.6); }
      m.yaw += wrap(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw) * Math.min(1, dt * 2); m.targetYaw = m.yaw; const N = 4 + F.ph, end = 1.2 + N * .75 + .9;
      if (F.a === 1 && F.t > 1.2) { F.a = 2; clip(g, m, 'Fly'); say(g, 'Firestorm', 'Keep moving', m, 1); sfx(g, 'dragon_roar_fierce', .8, 1.1); shake(g, .4); }
      if (F.a === 2 && F.n < N && F.t > 1.3 + F.n * .75) {
        F.n++; const pts = [[p.pos.x + (p.vel?.x || 0) * .35, p.pos.z + (p.vel?.z || 0) * .35]]; for (let i = 0; i < 2 + F.ph; i++) { const a = Math.random() * 6.283, r = 6 + Math.random() * 8; pts.push([p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r]); } g.runBossAbility?.(m, 'meteors', { pts });
      }
      m.hover = F.t < end ? sm((F.t - .3) / 1) * 8.5 + Math.sin(F.t * 3) * .3 : 8.5 * (1 - sm((F.t - end) / .75));
      if (F.t > end && F.a === 2) { F.a = 3; clip(g, m, 'Land'); }
      if (F.t > end + .75 && F.a === 3) { F.a = 4; m.hover = 0; set(W, 14, { ik: 1, drop: 1.8 }); burst(g, m.pos.x, m.pos.z, 1.1); sfx(g, 'dragon_stomp', .9, .86); shake(g, .6); } if (F.t > end + 1.2) F.go('stalk');
    }
  };
  const L2 = (m, W) => { W.feet.forEach((f) => { f.set = false; f.t = -1; }); if (W.ea) W.ea.d = 0; };
  function crash(g, m, F, W) {
    const P = F.spire, f = fwdOf(m); stats.crashes++; shatter(g, P); P.t = -8; F.spire = null; shake(g, 1); g.cameraKick?.(P, 4); g.triggerImpact?.(.9, .1); sfx(g, 'dragon_growl', 1, 1.35); g.epicCallout?.('BROUGHT DOWN', '#ffd56b'); clip(g, m, 'Idle_Loop'); W.joltV.set(-f.x * 22, 9, -f.z * 22);
  }

  // real damage to him, however it was dealt
  function hurt(g, m, n, by) {
    if (m.dead || (m._ig && m._ig.st === 'caught')) return; if (g.bossAllow) { n = g.bossAllow(m, n); if (!(n > 0)) return; } m.aggroTimer = 5; if (m.hp - n > 1) { m.hp -= n; return; }
    R.mute = performance.now() + 3600; m.hp = 1; m._igKill = true; try { orig.applyDamageToMonster.call(g, m, 1e7, true, by || g.player); } finally { m._igKill = false; }
    g.storyStopWyrmBreath?.(); m.hasDeathClip = true; m.deathDuration = 60; m.deathTimer = 9.6; m._finx = null; m.kbVel?.set(0, 0, 0); slow.call(g, .35, 1.1); sfx(g, 'dragon_roar_fierce', 1, .72); shake(g, .5);
  }
  function dying(g, m, F, dt, W) {
    F.deadT = (F.deadT || 0) + dt; const t = F.deadT, f = fwdOf(m); F.v = F.w = 0; dropTarget(g, m); m.hover = Math.max(0, (m.hover || 0) - dt * 9);
    if (!F.fell) { F.last = F.last || { x: W.jaw.x, z: W.jaw.z }; clip(g, m, 'Idle_Loop'); }
    // one last breath upward, then all of it comes down
    const up = sm(t / .55) * (1 - sm((t - .85) / .5)), dn = sm((t - .9) / .75), hx = m.pos.x + f.x * 12.6 + f.z * 1.6 * dn, hz = m.pos.z + f.z * 12.6 - f.x * 1.6 * dn;
    set(W, 6, { drop: -.4 * up + 3 * dn, pitch: -.18 * up + .1 * dn, lunge: -.8 * up + .6 * dn, flare: .8 * up - 1.05 * dn, neck: 1, nod: .3 * (1 - dn), roll: .12 * dn, ik: 1, front: 1, wide: dn }); W.hasAim = true; W.aim.set(hx, 6 + 5 * up - 5.4 * dn, hz);
    if (t > 1.45 && !F.fell) { F.fell = true; burst(g, m.pos.x + f.x * 3, m.pos.z + f.z * 3, 1.5); burst(g, hx, hz, 1); shake(g, .9); g.cameraKick?.(m.pos, 3); sfx(g, 'dragon_stomp', 1, .62); if (R.built) R.built.hot = .25; }
    const k = sm((t - 5.6) / 3.8); if (k > 0 && m.meshRoot) {                      // the crater takes him back
      if (F.deadY == null) F.deadY = m.meshRoot.position.y; m.meshRoot.position.y = F.deadY - 11 * k; if (k < .95 && t > (F.puff || 0)) { F.puff = t + .16; const a = Math.random() * 6.283, r = Math.random() * 7; g.spawnDustBillow?.(m.pos.x + Math.cos(a) * 6, m.pos.z + Math.sin(a) * 6, 1, 1.4); g.vfxSparks?.(V(m.pos.x + Math.cos(a) * r, 1, m.pos.z + Math.sin(a) * r), 7, { dir: V(.2, 1, .1), cone: .4, speed: [1.5, 5], life: [1, 2.4], cols: [0xff7a2a, 0xffb560, 0xff4a18], width: .05, drag: .4, grav: -1 }); }
    }
  }

  // ================================================================ camera: low behind the shoulder, hero and head in one frame
  function frame(g, m, F, dt) {
    const p = g.player, on = (!m.dead || (F.deadT || 0) < 4.6) && F.engaged && !p.dead && dist(p.pos, m.pos) < 46; F.cam = clamp((F.cam || 0) + (on ? dt : -dt) * .8, 0, 1);
    if (!F.cam) { if (F.cam0) { g.cameraZoom = F.cam0.zoom; g.cameraPitch = F.cam0.pitch; g._baseFov = F.cam0.fov; if (g._camLookTarget === F.look) { g._camLookTarget = null; g._camLookBlend = 0; } F.cam0 = null; } return; }
    if (F.st === 'caught' && F.shot && !F.shot.off && on) { shotCam(g, m, F, dt); return; }
    if (!F.cam0) F.cam0 = { zoom: g.cameraZoom, pitch: g.cameraPitch == null ? .6454 : g.cameraPitch, fov: g._baseFov || 44 };
    const sky = (m.hover || 0) > 2, op = F.st === 'open', C = sky ? T.camSky : op ? T.camOpen : T.cam, k = 1 - Math.exp(-dt * (op ? 2.6 : 1.6) * F.cam), now = performance.now(), jaw = m._wr.jaw; if (F.camY != null && Math.abs(wrap(g.cameraYaw - F.camY)) > 1e-4) F.hand = now;
    if (on) {
      g.cameraZoom += (C.zoom + (op ? p.pos.y * .5 : clamp(dist(p.pos, m.pos) - 13, 0, 8) * .5) - g.cameraZoom) * k; g.cameraPitch += (C.pitch - g.cameraPitch) * k; g._baseFov += (C.fov - g._baseFov) * k;
      const want = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z), off = wrap(want - g.cameraYaw), free = op ? .95 : .5; if (Math.abs(off) > free && now - (F.hand || 0) > 1100) g.cameraYaw += (off - Math.sign(off) * free) * (1 - Math.exp(-dt * 2.4));
      if (!g._camLookTarget || g._camLookTarget === F.look) {
        const gy = ground(g, p.pos.x, p.pos.z), Q = F.look || (F.look = V(p.pos.x, gy + 2, p.pos.z)), far = dist(jaw, p.pos), s = op ? Math.min(.5, 4 / Math.max(4, far)) : Math.min(.36, 6 / Math.max(6, far));
        const x = p.pos.x + (jaw.x - p.pos.x) * s, z = p.pos.z + (jaw.z - p.pos.z) * s, y = gy + 1.35 + p.pos.y * .75 + clamp((sky ? m.hover + 5 : jaw.y - gy) - 1.35 - p.pos.y, 0, 12) * (op ? .3 : .44), e = 1 - Math.exp(-dt * 4.5);
        Q.x += (x - Q.x) * e; Q.y += (y - Q.y) * e; Q.z += (z - Q.z) * e; g._camLookTarget = Q; g._camLookBlend = Math.min(1, (g._camLookBlend || 0) + dt * 1.6);
      }
      g._blFightAt = now;
    }
    F.camY = g.cameraYaw; if (m._aura) m._aura.mesh.scale.setScalar(1e-4); if (g._opBeacon) g._opBeacon.g.visible = false;
  }
  // the catch is seen from her front: once round her, low, and there it stays while he falls behind her
  function shotCam(g, m, F, dt) {
    const p = g.player, Z = F.shot, now = performance.now(); Z.r = (Z.r || 0) + Math.min(.05, (now - (Z.now || now)) / 1000); Z.now = g._camShot = now; const t = Z.r, gy = ground(g, p.pos.x, p.pos.z);
    if (F.camY != null && Math.abs(wrap(g.cameraYaw - F.camY)) > 1e-3) { Z.off = true; F.hand = performance.now(); return; }          // the player wants to look: let them
    const goal = F.L.y + Math.PI, sgn = Z.s, k = sm((t - .05) / 1.75), side = goal - sgn * .34;
    g.cameraYaw = Z.y + wrapTo(side - Z.y, sgn) * k; const zm = sm(t / .45), zi = sm((t - .85) / .8), zl = sm((t - 1.2) / 1.9);
    g.cameraZoom = Z.z + (8.2 - Z.z) * zm + (6 - 8.2) * zi + (3.7 - 6) * zl; g.cameraPitch = Z.p + (.17 - Z.p) * zm; g._baseFov += (54 - 7 * zl - g._baseFov) * (1 - Math.exp(-dt * 5));
    const Q = F.look || (F.look = V(0, 0, 0)), up = 1.45 + 1.35 * zi - .68 * zl, e = 1 - Math.exp(-dt * 9), gone = t < .12 ? .5 : 1; Q.x += (p.pos.x - Q.x) * e * gone; Q.z += (p.pos.z - Q.z) * e * gone; Q.y += (gy + up - Q.y) * e;
    g._camLookTarget = Q; g._camLookBlend = Math.min(1, (g._camLookBlend || 0) + dt * 6); g._blFightAt = performance.now(); F.camY = g.cameraYaw; F.hand = 0; if (m._aura) m._aura.mesh.scale.setScalar(1e-4); if (g._opBeacon) g._opBeacon.g.visible = false;
  }
  function wrapTo(a, s) { a = wrap(a); return s > 0 ? (a < -.5 ? a + 6.28319 : a) : (a > .5 ? a - 6.28319 : a); }
  function clear(g, m) {
    const F = m._ig; if (!F) return; if (F.fire) g.storyStopWyrmBreath?.(); dropTarget(g, m); F.engaged = false; F.cam = 0; frame(g, m, F, 0); if (m._wr) { m._wr.tumble = false; L.unpose(m._wr); } if (F.st === 'caught') m.hover = 0; m._ig = null; if (g._opBeacon) g._opBeacon.g.visible = true;
  }
  function tick(g, m, dt) {
    const F = m._ig, W = L.rigOf(m); if (!W) return;
    if (m.dead) { dying(g, m, F, dt, W); hold(g, m, F); return; }
    if (F.engaged && !g.cutsceneActive) {
      if (!m._head) makeTarget(g, m); if (F.st === 'wait') F.go('roar'); F.t += dt; if (F.st !== 'open') W.want.nod = .15; W.want.wide = F.st === 'open' || (F.st === 'bite' && F.t > .3) ? 1 : 0; const at = F.st; S[at](g, m, F, dt, W); if (m._ig !== F) return;
      if (F.st === at) L.act(g, m, F, at, dt, { up: at === 'bite' ? [.92, .82, .74][F.ph] : 1.05, hit: at === 'bite' ? [.92, .82, .74][F.ph] + .15 : 1.02, lit: F.a === 2 && F.fire, air: m._head && m._head.cc && m._head.cc.st === 1, crash: F.why === 'crash', pass: F.a === 3, land: F.a === 4 && F.once, dirt: 0x4a3a30 });
      m.yaw += F.w * dt; m.targetYaw = m.yaw; const f = fwdOf(m); m.pos.x += f.x * F.v * dt; m.pos.z += f.z * F.v * dt; if (F.st !== 'caught') bound(m, F.st === 'dive' || F.st === 'storm' || F.why === 'crash' && F.st === 'open' ? 5 : 12); placeTarget(g, m, F); if (F.st !== 'caught') keepClear(g, m, F);
    } else {
      if (m._head) dropTarget(g, m); if (F.fire) { F.fire = false; g.storyStopWyrmBreath?.(); } if (F.st !== 'wait') { if (F.st === 'caught') for (const k of ['pitch', 'roll']) { W.tumble = false; W.cur[k] = 0; if (W.cv) W.cv[k] = 0; } F.st = 'wait'; F.ph = F.i = 0; m.enraged = false; clip(g, m, 'Idle_Loop'); if (R.built) R.built.hot = .8; } m.hover = Math.max(0, (m.hover || 0) - dt * 5); F.v = F.w = 0; W.hasAim = false; set(W, 3, { drop: 0, lunge: 0, pitch: 0, roll: 0, flare: 0, neck: 0, nod: 0, wide: 0, ik: 1, front: 1 });
    }
    hold(g, m, F);
  }
  function hold(g, m, F) { m.targetPos?.set(m.pos.x, m.targetPos.y, m.pos.z); if (m.meshRoot) { m.meshRoot.position.x = m.pos.x; m.meshRoot.position.z = m.pos.z; } if (F.want) g.playEntityAnim(m, F.want); }

  const slow = GP.slowMo || (() => {});
  for (const k of ['vfxPillar','vfxFlash','vfxGroundRing','vfxShock','vfxArc','vfxLight','vfxRune','spawnLightPillar','spawnShockwaveRing','spawnShockPillars','spawnDeathShatter','spawnVFXFlipbook','spawnHitSparks','epicFlash','epicLines','epicImpact','epicFreeze','slowMo']) { const f = GP[k]; if (typeof f === 'function') GP[k] = function () { if (R.mute && performance.now() < R.mute) return; return f.apply(this, arguments); }; }
  function hush(g) {
    const K = ['spawnShockwaveRing','vfxShock','vfxRune','vfxFlash','vfxArc','spawnShockPillars','vfxPillar','spawnLightPillar','slowMo','epicFlash'], keep = K.map((k) => [k, Object.prototype.hasOwnProperty.call(g, k), g[k]]); for (const k of K) g[k] = () => {};
    return () => { for (const [k, own, f] of keep) if (own) g[k] = f; else delete g[k]; };
  }
  // the same catch for the stand on the beach
  window.CR_IGNAROTH.catcher = { T, catchable, take: catchDive, run: (g, m, F, dt) => S.caught(g, m, F, dt, m._wr), cam: shotCam, prime: (g) => { const had = R.ring, Q = ringOf(g); if (!had) { Q.warm = 0; Q.M.visible = false; } return Q.M; } };
  Object.assign(GP, {
    updateBossAI(m) {
      if (!mine(m) || !solo(this)) { if (m._ig) clear(this, m); return orig.updateBossAI.apply(this, arguments); }
      const F = m._ig || start(this, m), st = m.bossState; if (st) { st.cast = 1; st.swing = 9; } m._dash = null;
      const r = orig.updateBossAI.apply(this, arguments); F.engaged = !!r.engaged; if (m.bossState) m.bossState.cast = 1; return { moving: false, engaged: F.engaged };
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments); if (!this.isInWorld) return r;
      try {
        tickCrater(this, dt); let on = null; for (const m of this.monsters) { if (!m._ig) continue; on = m; if (!m.glbNode) continue; tick(this, m, dt); if (m._ig) frame(this, m, m._ig, dt); }
        const bay = this._op && this._op.boss && this._op.boss.dive; if (on || bay || R.ring && R.ring.M.visible) ringTick(this, on && on._ig || bay, dt);
        const K = this._igNow; if (K && K !== on && !this.monsters.includes(K)) clear(this, K); this._igNow = on;
      } catch (e) { if (!this._igErr) { this._igErr = true; console.warn('[ignaroth]', e); } }
      return r;
    },
    updateMobVisualsPost(dt) { orig.updateMobVisualsPost.apply(this, arguments); for (const m of this.monsters) if (m._ig && m._wr && m.meshRoot && m.meshRoot.visible && m.glbNode) L.pose(this, m, dt); },
    playEntityAnim(m, name) { if (m && m._ig && (name === 'Death01' || name === 'Hit_Chest' || (/^(Jog|Walk)/.test(name) && m._ig.st !== 'wait'))) { arguments[1] = 'Idle_Loop'; arguments[2] = false; } return orig.playEntityAnim.apply(this, arguments); },
    staggerMob(m) { if (m && (m._ig || m._igHead)) return false; return orig.staggerMob.apply(this, arguments); },
    ccApply(m, tag) {
      if (m && m._ig) return false; if (!m || !m._igHead) return orig.ccApply.apply(this, arguments);
      const F = m._igHead._ig; if (!F || F.st !== 'open' || tag === 'vacuum') return false; const was = m.cc && m.cc.st === 1, r = orig.ccApply.apply(this, arguments);
      if (r && tag === 'launch' && !was) { stats.launches++; burst(this, m.pos.x, m.pos.z, .7); sfx(this, 'dragon_growl', .8, 1.25); this.cameraKick?.(m.pos, 1.6); this.fovPunch?.(2); } return r;
    },
    applyDamageToMonster(m, dmg, heavy, by) {
      const B = m && (m._igHead || (m._ig && m)); if (!B || m._igKill || !B._ig) return orig.applyDamageToMonster.apply(this, arguments);
      const F = B._ig, H = B._head; if (!H || B.dead) { if (B === m && !F.engaged) return orig.applyDamageToMonster.apply(this, arguments); return; }
      const a = Array.prototype.slice.call(arguments), now = performance.now(); if (m === B) { if (now - (F.hitAt || 0) < 40) return; a[0] = H; }          // an area hit counts once
      const hp = H.hp, r = orig.applyDamageToMonster.apply(this, a), n = Math.max(0, hp - H.hp); H.hp = H.maxHp; H.posture = 0; H.dead = false; if (!n) return r;
      F.hitAt = now; stats.hits++; const op = F.st === 'open', W = B._wr, from = (by && by.pos) || this.player.pos; if (op && W) { _a.set(H.pos.x - from.x, 0, H.pos.z - from.z).normalize(); W.joltV.addScaledVector(_a, 9).y += (Math.random() - .3) * 4; }
      hurt(this, B, n * (op ? T.headK * (/ranger|arcanist/.test(this.player.classId) ? T.headFar : 1) : T.clawK), by); return r;
    },
    perfectParry(m) {
      const r = orig.perfectParry.apply(this, arguments), F = m && m._ig;
      if (F && F.st === 'bite' && F.mark) { stats.parries++; shake(this, .5); this.cameraKick?.(m.pos, 2); sfx(this, 'dragon_growl', 1, 1.3); this.epicCallout?.('JAWS TURNED', '#ffd56b'); m._wr.joltV.y += 20; open(this, m, F, F.mark, T.parried, 'parry'); } return r;
    },
    damagePlayer() { const m = this._igNow, F = m && m._ig; if (F && F.st === 'caught' && F.engaged && dist(this.player.pos, m.pos) < 45) return 0; return orig.damagePlayer.apply(this, arguments); },
    epicBarrier(m, on) { if (on && mine(m) && solo(this)) return; return orig.epicBarrier.apply(this, arguments); },
    onBossEngaged(m) { if (!mine(m) || !solo(this)) return orig.onBossEngaged.apply(this, arguments); const back = hush(this); try { return orig.onBossEngaged.apply(this, arguments); } finally { back(); } },
    toppleGiant(m) { if (m && m._ig) return; return orig.toppleGiant.apply(this, arguments); },
    breakPart(m) { if (!m || !m._ig) return orig.breakPart.apply(this, arguments); const back = hush(this); try { return orig.breakPart.apply(this, arguments); } finally { back(); } },
    onBossPhase(m, i) { if (!m._ig) return orig.onBossPhase.apply(this, arguments); const ph = m.bossDef?.phases?.[i]; if (ph?.say) this.addChatMessage?.(m.name, `"${ph.say}"`, 'sys-boss'); }
  });
})();
