/* =============================================================================
 * CHRONO-RIFT  -  TITANS  (what Hywirl, the Leviathan and Malakor's titan share)
 *
 * Every body fights its own way (mmo_hywirl.js, mmo_leviathan.js, mmo_malakor.js); this file holds what does not
 * differ: who is being hit, how damage reaches the body, the opening, the camera and the hand-over to the old fight
 * in co-op. A titan is CR_TITAN.add({ zone, slot, model, T, S, ORDER, ... }).
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !window.MMO) return;
  if (new URLSearchParams(location.search).get('titans') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype, DEFS = [], R = { mute: 0 };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), lerp = (a, b, k) => a + (b - a) * k;
  const stats = { hits: 0, launches: 0, slams: 0, parries: 0, opens: 0, moves: {} };
  const orig = {}; for (const k of ['updateBossAI','updateMMOWorld','updateMobVisualsPost','applyDamageToMonster','ccApply','perfectParry','toppleGiant','breakPart','playEntityAnim','onBossPhase','staggerMob','onBossEngaged','epicBarrier','jump']) orig[k] = GP[k];
  const solo = (g) => !g.remotePeers || g.remotePeers.size === 0;
  const defOf = (m) => m && m.bossDef && DEFS.find((D) => D.def && m.bossDef === D.def && (!D.when || D.when(m)));
  const sfx = (g, n, r, v) => {
    const A = g.audio;
    if (!A || A.muted || !A.playSample) return;
    if (A.playBossCue?.(n, r, v)) return;
    // The larger titans request rates down to .42. Keep voice tails clear of the next tell.
    if (n === 'dragon_growl') {
      const key = A.buffers?.fs_dragon_growl ? 'fs_dragon_growl' : 'vo_cr_drake_hurt_0';
      A.playSample(key, clamp(r, .86, 1.35), .5 * v);
    } else if (n === 'dragon_roar_fierce' || n === 'dragon_roar_flyby') {
      A.playSample('fs_' + n, Math.max(.86, r), .6 * v);
    } else A.playSample(n, r, v);
  };
  const ground = (g, x, z) => (g.terrainVisualHeight ? g.terrainVisualHeight(x, z) || 0 : 0), shake = (g, k) => { g.screenShake = Math.max(g.screenShake || 0, k); };
  const say = (g, m, name, hint, dur) => g.showBossCast?.(m, name, hint, dur), slow = GP.slowMo || (() => {});
  const mark = (g, x, z, r, t) => g.spawnBossTelegraph?.('circle', { x, z, radius: r }, t, 0xff3b2c, null);
  function burst(g, D, x, z, k) {
    g.spawnDebrisBurst?.(x, z, Math.round(22 * k), 8 * k, D.dirt, { up: 9 * k, scale: .3, spread: 1.6, startY: .2, life: 1.6 }); g.spawnDebrisBurst?.(x, z, 8, 7 * k, D.rock, { up: 8 * k, scale: .6, spread: 1.6, startY: .2, life: 1.8 }); g.spawnDustBillow?.(x, z, Math.round(4 * k), 1.9 * k);
    g.worldReact?.(V(x, 0, z), { r: 3.4 * k, force: Math.min(1, .6 * k), kind: D.zone === 'frostpeak' ? 'frost' : 'slam' });
  }
  const glint = (g, at) => { const s = g.glintAt && g.glintAt({ pos: at, plateY: 2, desiredHeight: 2, isBoss: true }, .5, 0xffe2a0, 1.4); if (s) s.copy(at); };

  // ---- the thing the hero can hit
  function makeTarget(g, m) {
    const H = g.createWorldMob('titan_t_' + Date.now().toString(36), { type: 'lava_whelp', name: m.name, level: 1 }, m.pos.x, m.pos.z, null);
    H._tiHead = m; H._scripted = true; H.isAdd = true; H.ranged = false; H.dmg = 0; H.speed = 0; H.aggroTimer = 0; H.maxHp = H.hp = 1e7; H.desiredHeight = 2.6;
    try { Object.defineProperty(H, 'targetPos', { configurable: true, get() { return H.pos; }, set() { /* placed by the fight */ } }); } catch (e) { /* keep going */ }
    m._head = H; m._noAim = true; return H;
  }
  function dropTarget(g, m) {
    const H = m && m._head; if (!H) return; m._head = null; m._noAim = false; const i = g.monsters.indexOf(H); if (i >= 0) { try { g.removeMob(H, i); } catch (e) { g.monsters.splice(i, 1); } }
    for (const k of ['_blLast','_blAirTarget','_blChase','_blQueued','_blApproach','_blStrike']) { const q = g[k]; if (q === H || (q && q.m === H)) g[k] = null; }
  }
  function placeTarget(g, m, F) {
    const H = m._head, T = F.D.T; if (!H) return; H.stunTimer = .25; H.attackAnimTimer = H.windupTimer = 0; H.hover = 0; if (H.meshRoot) H.meshRoot.visible = false;
    if (F.st === 'open') {
      const dx = H.pos.x - F.home.x, dz = H.pos.z - F.home.z, d = Math.hypot(dx, dz), c = H.cc; if (d > T.roam) { H.pos.x = F.home.x + dx / d * T.roam; H.pos.z = F.home.z + dz / d * T.roam; }
      if (c && c.st === 1) { if (F.hang) { c.y = lerp(c.y, F.hang, .2); c.vy = 0; } else if (c.y > T.headTop) { c.y = T.headTop; c.vy = Math.min(c.vy, 0); } if (F.diving && !c.slam && F.flew > .8) { F.flew = 0; down(g, m, F, true); } F.diving = !!c.slam; F.flew = Math.max(F.flew, c.y); }
      else if (F.flew > .8) { const hard = F.diving; F.flew = 0; F.diving = false; down(g, m, F, hard); }
    } else { H.cc = null; F.flew = 0; const q = F.D.target(g, m, F); H.pos.set(q.x, 0, q.z); }
    H.kbVel?.set(0, 0, 0); if (H.meshRoot) H.meshRoot.position.copy(H.pos);
  }
  function down(g, m, F, hard) {
    const at = V(m._head.pos.x, 0, m._head.pos.z); burst(g, F.D, at.x, at.z, hard ? 1.3 : .75); shake(g, hard ? .6 : .3); sfx(g, 'fs_impact_low', hard ? .8 : 1, .95); F.D.onDown?.(g, m, F, at, hard); if (!hard) return;
    stats.slams++; F.slams++; g.impactGround?.(at, 4, F.D.light, 1, 3.2); g.cameraKick?.(at, 3); hurt(g, m, m.maxHp * F.D.T.slam);
  }
  // the opening: `why` decides how long it lasts
  function open(g, m, F, at, max, why, hang) {
    stats.opens++; F.home.set(at.x, 0, at.z); F.max = max; F.why = why; F.openT = 0; F.flew = 0; F.slams = 0; F.diving = false; F.hang = hang || 0; if (m._head) { m._head.pos.set(at.x, 0, at.z); m._head.cc = null; } F.go('open');
    if (!hang && !g._tiTold) { g._tiTold = true; g.showLootToast?.('S + attack launches it · follow it up'); }
  }
  function openTick(g, m, F, dt) {                                    // true when it is over
    const H = m._head, T = F.D.T, air = H && H.cc && H.cc.st === 1; if (!H) return false; F.openT += dt * (air ? .32 : 1); F.air = air ? H.cc.y : 0; F.headAt.set(H.pos.x, F.air, H.pos.z);
    if ((F.openT > F.max && !air) || F.t > T.openMax || (F.slams >= (F.max > 6 ? 3 : 2) && !air && F.flew === 0)) { H.cc = null; return true; } return false;
  }
  function start(g, m, D) {
    const F = m._ti = { D, st: 'wait', t: 0, i: 0, ph: 0, flew: 0, slams: 0, engaged: false, home: V(0, 0, 0), headAt: V(0, 0, 0), eye: V(m.pos.x, 5, m.pos.z) };
    F.go = (s) => { F.last = F.st; F.st = s; F.t = 0; F.a = F.b = 0; F.struck = false; stats.moves[s] = (stats.moves[s] || 0) + 1; }; F.next = () => { const O = D.ORDER[F.ph]; F.go(O[F.i++ % O.length]); }; F.arena = () => D.built; D.start?.(g, m, F); return F;
  }
  const phaseOf = (m, F) => { const k = m.hp / m.maxHp, P = F.D.PH || [.66, .33]; return k > P[0] ? 0 : k > P[1] ? 1 : 2; };
  function phaseUp(g, m, F) { const ph = phaseOf(m, F); if (ph <= F.ph) return false; F.ph = ph; F.i = 0; m.enraged = ph > 1; const w = m.giant && m.giant.parts.find((q) => !q.broken); if (w) g.breakPart(m, w.id, false); return true; }
  // what the hero is hit by, once per move
  function strike(g, m, F, on, mult, label, once = 'struck') { if (!on || F[once] || g.player.dead) return false; F[once] = true; (m._meleeLabels = m._meleeLabels || new Set()).add(label); g.bossHit(m, mult, label); return true; }

  function hurt(g, m, n, by) {
    if (m.dead) return; if (g.bossAllow) { n = g.bossAllow(m, n); if (!(n > 0)) return; } m.aggroTimer = 5; if (m.hp - n > 1) { m.hp -= n; return; } const F = m._ti; if (F && F.D.lastStand && F.D.lastStand(g, m, F)) { m.hp = Math.max(1, m.hp); return; }
    R.mute = performance.now() + 3600; m.hp = 1; m._tiKill = true; try { orig.applyDamageToMonster.call(g, m, 1e7, true, by || g.player); } finally { m._tiKill = false; }
    m.hasDeathClip = true; m.deathDuration = 60; m.deathTimer = F.D.T.death || 9.6; m._finx = null; m.kbVel?.set(0, 0, 0); slow.call(g, .35, 1.1); shake(g, .5);
  }
  for (const k of ['vfxPillar','vfxFlash','vfxGroundRing','vfxShock','vfxArc','vfxLight','vfxRune','spawnLightPillar','spawnShockwaveRing','spawnShockPillars','spawnDeathShatter','spawnVFXFlipbook','spawnHitSparks','epicFlash','epicLines','epicImpact','epicFreeze','slowMo']) { const f = GP[k]; if (typeof f === 'function') GP[k] = function () { if (R.mute && performance.now() < R.mute) return; return f.apply(this, arguments); }; }
  function hush(g) {
    const K = ['spawnShockwaveRing','vfxShock','vfxRune','vfxFlash','vfxArc','spawnShockPillars','vfxPillar','spawnLightPillar','slowMo','epicFlash'], keep = K.map((k) => [k, Object.prototype.hasOwnProperty.call(g, k), g[k]]); for (const k of K) g[k] = () => {};
    return () => { for (const [k, own, f] of keep) if (own) g[k] = f; else delete g[k]; };
  }

  // ---- camera: far enough to see the whole blow, low enough to keep the head in the picture
  function frame(g, m, F, dt) {
    const p = g.player, T = F.D.T, on = (!m.dead || (F.deadT || 0) < 4.6) && F.engaged && !p.dead && dist(p.pos, m.pos) < 52; F.cam = clamp((F.cam || 0) + (on ? dt : -dt) * .8, 0, 1);
    if (!F.cam) { if (F.cam0) { g.cameraZoom = F.cam0.zoom; g.cameraPitch = F.cam0.pitch; g._baseFov = F.cam0.fov; if (g._camLookTarget === F.look) { g._camLookTarget = null; g._camLookBlend = 0; } F.cam0 = null; } return; }
    if (!F.cam0) F.cam0 = { zoom: g.cameraZoom, pitch: g.cameraPitch == null ? .6454 : g.cameraPitch, fov: g._baseFov || 44 };
    const op = F.st === 'open', C = F.view || (op ? T.camOpen : T.cam), k = 1 - Math.exp(-dt * (op ? 2.6 : 1.6) * F.cam), now = performance.now(), eye = F.eye; if (F.camY != null && Math.abs(wrap(g.cameraYaw - F.camY)) > 1e-4) F.hand = now;
    if (on) {
      g.cameraZoom += (C.zoom + (op ? p.pos.y * .5 : clamp(dist(p.pos, eye) - 13, 0, 8) * .5) - g.cameraZoom) * k; g.cameraPitch += (C.pitch - g.cameraPitch) * k; g._baseFov += (C.fov - g._baseFov) * k;
      const want = Math.atan2(p.pos.x - eye.x, p.pos.z - eye.z), off = wrap(want - g.cameraYaw), free = op ? .95 : .5; if (!F.free && dist(p.pos, eye) > 3 && Math.abs(off) > free && now - (F.hand || 0) > 1100) g.cameraYaw += (off - Math.sign(off) * free) * (1 - Math.exp(-dt * 2.4));
      if (!g._camLookTarget || g._camLookTarget === F.look) {
        const gy = ground(g, p.pos.x, p.pos.z), Q = F.look || (F.look = V(p.pos.x, gy + 2, p.pos.z)), far = dist(eye, p.pos), s = op ? Math.min(.5, 4 / Math.max(4, far)) : Math.min(.36, 6 / Math.max(6, far));
        const x = p.pos.x + (eye.x - p.pos.x) * s, z = p.pos.z + (eye.z - p.pos.z) * s, y = gy + 1.35 + p.pos.y * .75 + clamp(eye.y - gy - 1.35 - p.pos.y, 0, 12) * (op ? .3 : .44), e = 1 - Math.exp(-dt * 4.5);
        Q.x += (x - Q.x) * e; Q.y += (y - Q.y) * e; Q.z += (z - Q.z) * e; g._camLookTarget = Q; g._camLookBlend = Math.min(1, (g._camLookBlend || 0) + dt * 1.6);
      }
      g._blFightAt = now;
    }
    F.camY = g.cameraYaw; if (m._aura) m._aura.mesh.scale.setScalar(1e-4); if (g._opBeacon) g._opBeacon.g.visible = false;
  }
  function clear(g, m) {
    const F = m._ti; if (!F) return; F.D.stop?.(g, m, F); dropTarget(g, m); F.engaged = false; F.cam = 0; frame(g, m, F, 0); m._ti = null; if (g._opBeacon) g._opBeacon.g.visible = true;
  }
  function tick(g, m, dt) {
    const F = m._ti, D = F.D; if (!D.rig(g, m, F)) return;
    if (m.dead) { F.deadT = (F.deadT || 0) + dt; dropTarget(g, m); D.dying(g, m, F, dt, F.deadT); hold(g, m); return; }
    if (F.engaged && !g.cutsceneActive) { if (!m._head) makeTarget(g, m); if (F.st === 'wait') F.go('roar'); F.t += dt; D.S[F.st](g, m, F, dt); if (m._ti !== F) return; D.step?.(g, m, F, dt); placeTarget(g, m, F); D.solid?.(g, m, F, dt); }
    else { if (m._head) dropTarget(g, m); if (F.st !== 'wait') { D.stop?.(g, m, F); F.st = 'wait'; F.t = 0; F.ph = F.i = 0; m.enraged = false; } F.t += dt; D.S.wait(g, m, F, dt); D.step?.(g, m, F, dt); }
    hold(g, m);
  }
  function hold(g, m) { m.targetPos?.set(m.pos.x, m.targetPos.y, m.pos.z); m.targetYaw = m.yaw; if (m.meshRoot) { m.meshRoot.position.x = m.pos.x; m.meshRoot.position.z = m.pos.z; } }
  function site(g, D, dt) {
    if ((D.tk = (D.tk || 0) - dt) > 0) return; D.tk = .5; const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById[D.zone], p = g.player && g.player.pos, at = z && (D.slot === 'worldBoss' ? z.worldBossPos : z.bossPos); if (!at || !p || !D.build) return;
    const d = Math.hypot(p.x - at[0], p.z - at[1]), away = g.inCove && g.inCove(); if (!D.built && d < 210 && !away) D.built = D.build(g, V(at[0], 0, at[1]), z); else if (D.built && (d > 270 || away)) { D.unbuild?.(g, D.built); D.built = null; }
  }

  Object.assign(GP, {
    updateBossAI(m) {
      const D = defOf(m); if (!D || !solo(this)) { if (m._ti) clear(this, m); return orig.updateBossAI.apply(this, arguments); }
      if (m._ti && m._ti.D !== D) clear(this, m); const F = m._ti || start(this, m, D), st = m.bossState; if (st) { st.cast = 1; st.swing = 9; } m._dash = null;
      const r = orig.updateBossAI.apply(this, arguments); F.engaged = !!r.engaged; if (m.bossState) m.bossState.cast = 1; return { moving: false, engaged: F.engaged };
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments); if (!this.isInWorld) return r;
      try {
        for (const D of DEFS) { site(this, D, dt); if (D.built) D.arenaTick?.(this, D.built, dt); }
        let on = null; for (const m of this.monsters) { if (!m._ti) continue; on = m; if (!m.glbNode) continue; tick(this, m, dt); if (m._ti) frame(this, m, m._ti, dt); }
        const K = this._tiNow; if (K && K !== on && !this.monsters.includes(K)) clear(this, K); this._tiNow = on;
      } catch (e) { if (!this._tiErr) { this._tiErr = true; console.warn('[titans]', e); } }
      return r;
    },
    updateMobVisualsPost(dt) { orig.updateMobVisualsPost.apply(this, arguments); for (const m of this.monsters) if (m._ti && m._ti.ready && m.meshRoot && m.meshRoot.visible && m.glbNode) try { m._ti.D.pose(this, m, m._ti, dt); } catch (e) { if (!this._tiErr) { this._tiErr = true; console.warn('[titans]', e); } } },
    playEntityAnim(m, name) { if (m && m._ti && name !== 'Idle_Loop' && !m._ti.clip) { arguments[1] = 'Idle_Loop'; arguments[2] = false; } return orig.playEntityAnim.apply(this, arguments); },
    staggerMob(m) { if (m && (m._ti || m._tiHead)) return false; return orig.staggerMob.apply(this, arguments); },
    ccApply(m, tag) {
      if (m && m._ti) return false; if (!m || !m._tiHead) return orig.ccApply.apply(this, arguments);
      const F = m._tiHead._ti; if (!F || F.st !== 'open' || tag === 'vacuum') return false; const was = m.cc && m.cc.st === 1, r = orig.ccApply.apply(this, arguments);
      if (r && tag === 'launch' && !was) { stats.launches++; burst(this, F.D, m.pos.x, m.pos.z, .7); this.cameraKick?.(m.pos, 1.6); this.fovPunch?.(2); F.D.onLaunch?.(this, m._tiHead, F); } return r;
    },
    applyDamageToMonster(m, dmg, heavy, by) {
      const B = m && (m._tiHead || (m._ti && m)); if (!B || m._tiKill || !B._ti) return orig.applyDamageToMonster.apply(this, arguments);
      const F = B._ti, H = B._head, T = F.D.T; if (!H || B.dead) { if (B === m && !F.engaged) return orig.applyDamageToMonster.apply(this, arguments); return; }
      const a = Array.prototype.slice.call(arguments), now = performance.now(); if (m === B) { if (now - (F.hitAt || 0) < 40) return; a[0] = H; }
      const hp = H.hp, r = orig.applyDamageToMonster.apply(this, a), n = Math.max(0, hp - H.hp); H.hp = H.maxHp; H.posture = 0; H.dead = false; if (!n) return r;
      F.hitAt = now; stats.hits++; const op = F.st === 'open', far = /ranger|arcanist/.test(this.player.classId), k = F.D.onHit?.(this, B, F, n, heavy, by) || 1; hurt(this, B, n * k * (op ? T.headK * (far ? T.headFar : 1) : T.bodyK), by); return r;
    },
    perfectParry(m) { const r = orig.perfectParry.apply(this, arguments), F = m && m._ti; if (F && F.D.onParry && F.D.onParry(this, m, F)) { stats.parries++; shake(this, .5); this.cameraKick?.(m.pos, 2); } return r; },
    jump() { const m = this._tiNow, F = m && m._ti; if (F && F.engaged && F.D.canClimb && this.player.grounded && F.D.canClimb(this, m, F)) { const r = orig.jump.apply(this, arguments); F.D.climb(this, m, F); return r; } return orig.jump.apply(this, arguments); },
    epicBarrier(m, on) { if (on && defOf(m) && solo(this)) return; return orig.epicBarrier.apply(this, arguments); },
    onBossEngaged(m) { if (!defOf(m) || !solo(this)) return orig.onBossEngaged.apply(this, arguments); const back = hush(this); try { return orig.onBossEngaged.apply(this, arguments); } finally { back(); } },
    toppleGiant(m) { if (m && m._ti) return; return orig.toppleGiant.apply(this, arguments); },
    breakPart(m) { if (!m || !m._ti) return orig.breakPart.apply(this, arguments); const back = hush(this); try { return orig.breakPart.apply(this, arguments); } finally { back(); } },
    onBossPhase(m, i) { if (!m._ti) return orig.onBossPhase.apply(this, arguments); const ph = m.bossDef?.phases?.[i]; if (ph?.say) this.addChatMessage?.(m.name, `"${ph.say}"`, 'sys-boss'); }
  });

  // ---- bones by direction: the bind pose is measured once; after that every bone is told where it points
  const _m = new THREE.Matrix4(), _x = V(0, 0, 0), _y = V(0, 0, 0), _q = new THREE.Quaternion(), _p = V(0, 0, 0), _s = V(1, 1, 1);
  function axes(t, up, out) { _x.crossVectors(up, t); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0).cross(t); _x.normalize(); _y.crossVectors(t, _x).normalize(); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, t)); }
  function measure(m, names) {                                        // names: { bone: child or [dx,dy,dz] }
    let sk = null; m.glbNode.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; }); if (!sk) return null; sk.skeleton.pose(); m.glbNode.updateMatrixWorld(true); const W = { sk, b: {}, all: sk.skeleton.bones };
    const inv = new THREE.Matrix4().copy(m.meshRoot.matrixWorld).invert(), k = m.meshRoot.scale.x || 1; W.k = k; W.keep = W.all.map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    const P = (b) => V(0, 0, 0).setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv).multiplyScalar(k);
    for (const n of Object.keys(names)) { const b = W.all.find((q) => q.name === n); if (!b) return null; const c = names[n], at = P(b), d = Array.isArray(c) ? V(...c) : P(W.all.find((q) => q.name === c)).sub(at), len = d.length(), rq = new THREE.Quaternion(); d.normalize(); _m.multiplyMatrices(inv, b.matrixWorld).decompose(_p, rq, _s); W.b[n] = { b, at, len, fix: axes(d, V(0, 1, 0), new THREE.Quaternion()).invert().multiply(rq) }; }
    return W;
  }
  const bind = (W) => { for (const [b, p, q, s] of W.keep) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); } };
  function point(W, n, dir, up) { const o = W.b[n], b = o.b; axes(dir, up, _q).multiply(o.fix); b.parent.matrixWorld.decompose(_p, _qp, _s); b.quaternion.copy(_qp.invert().multiply(_q)); b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix); }
  const _qp = new THREE.Quaternion();
  // ---- a limb of fixed length: joints L[1..n] apart along a curve from A to D, leaving along a and arriving along d
  const BZ = Array.from({ length: 21 }, () => V(0, 0, 0));
  function limb(out, L, A, a, D, d) {
    let all = 0; for (let i = 1; i < L.length; i++) all += L[i]; const gap = A.distanceTo(D); if (gap > all * .985) { D.sub(A).multiplyScalar(all * .985 / gap).add(A); } let lo = 0, hi = all * 1.1, len = 0;
    for (let it = 0; it < 9; it++) { const k = (lo + hi) / 2; len = 0; for (let i = 0; i <= 20; i++) { const u = i / 20, v = 1 - u, q = 3 * v * v * u, w = 3 * v * u * u, e = v * v * v, f = u * u * u; BZ[i].set((e + q) * A.x + q * k * a.x + (w + f) * D.x + w * k * d.x, (e + q) * A.y + q * k * a.y + (w + f) * D.y + w * k * d.y, (e + q) * A.z + q * k * a.z + (w + f) * D.z + w * k * d.z); if (i) len += BZ[i].distanceTo(BZ[i - 1]); } if (len < all) lo = k; else hi = k; }
    out[0].copy(A); let j = 1, s = 0, need = L[1] * len / all; for (let i = 1; i <= 20 && j < L.length; i++) { const g = BZ[i].distanceTo(BZ[i - 1]); while (j < L.length && s + g >= need - 1e-4) { out[j].lerpVectors(BZ[i - 1], BZ[i], clamp((need - s) / (g || 1), 0, 1)); j++; need += (L[j] || 0) * len / all; } s += g; } for (; j < L.length; j++) out[j].copy(D); return out;
  }
  // ---- a pool of sculpted spikes that come up and go down again
  function spikes(g, k, col, n) {
    const P = window.CR_RUINS && CR_RUINS.piece, im = P ? P(g, k, col, n) : null, L = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let c = 0; if (!im || !im.setMatrixAt) return { add() {}, tick() {}, dispose() {} };
    M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) im.setMatrixAt(i, M); g.scene.add(im);
    return { add(x, z, yaw, s, hold = 1.5, lean = .3) { L.push({ i: c++ % n, x, z, y: ground(g, x, z), yaw: Math.random() * 6.28, lx: Math.cos(yaw) * lean, lz: -Math.sin(yaw) * lean, s: s * (.8 + Math.random() * .4), t: 0, hold }); }, dispose() { g.scene.remove(im); im.dispose?.(); },
      tick(dt) { if (!L.length) return; for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; q.t += dt; const up = Math.min(1, q.t / .09), dn = sm((q.t - q.hold) / .6), w = q.s * (.6 + .4 * up); M.compose(V(q.x, q.y - .1 - dn * 1.2, q.z), Q.setFromEuler(E.set(q.lx, q.yaw, q.lz)), V(w, Math.max(.001, q.s * up * (1 - dn) * 1.15), w)); if (dn >= 1) { M.makeScale(0, 0, 0); L.splice(i, 1); } im.setMatrixAt(q.i, M); } im.instanceMatrix.needsUpdate = true; } };
  }
  // ---- a closer look at the skin: fine relief and dirt laid on in the body's own space, so it never swims
  function finish(m, o) {
    if (!m.meshRoot || m._tiSkin === m.glbNode) return; m._tiSkin = m.glbNode; const U = { fA: { value: new THREE.Color(o.deep) }, fB: { value: new THREE.Color(o.rim) }, fP: { value: new THREE.Vector4(o.scale || 1, o.bump || .3, o.contrast || 1.2, o.rough || 0) }, fQ: { value: new THREE.Vector3(o.mix == null ? .5 : o.mix, o.rimK || 0, o.sat == null ? 1.1 : o.sat) } };
    m.glbNode.traverse((q) => {
      if (!q.isMesh) return; const L = Array.isArray(q.material) ? q.material : [q.material]; for (const M of L) {
        if (!M || !M.isMeshStandardMaterial || M._tiF) continue; M._tiF = true; if (window.CR_PBR && CR_PBR.mobGrade && CR_PBR.mobGrade(M, o)) continue; const prev = M.onBeforeCompile, key = M.customProgramCacheKey.bind(M);
        M.onBeforeCompile = function (sh, rr) {
          prev.call(this, sh, rr); Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBind; uniform vec3 fA, fB; uniform vec4 fP; uniform vec3 fQ; float fN;
float tH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(tH(i), tH(i + vec3(1,0,0)), f.x), mix(tH(i + vec3(0,1,0)), tH(i + vec3(1,1,0)), f.x), f.y), mix(mix(tH(i + vec3(0,0,1)), tH(i + vec3(1,0,1)), f.x), mix(tH(i + vec3(0,1,1)), tH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
            .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
{ vec3 q = vBind * fP.x; fN = tN(q * 3.) * .5 + tN(q * 9.) * .3 + tN(q * 27.) * .2; float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec3 c = mix(vec3(l), diffuseColor.rgb, fQ.z); c = pow(max(c, 0.), vec3(fP.z)); c = mix(c * fA * 1.9, c, clamp(1. - fQ.x * (1. - l) - fQ.x * .35 * (.5 - fN) * 2., 0., 1.)); diffuseColor.rgb = c * (.74 + .5 * fN); }`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + fP.w + (fN - .5) * .35, .12, 1.);')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float w = smoothstep(26., 9., length(vViewPosition)); vec2 g = vec2(dFdx(fN), dFdy(fN)); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); if (abs(dt) > 1e-8) { vec3 gr = sign(dt) * (g.x * r1 + g.y * r2) / abs(dt); normal = normalize(normal + clamp(gr * fP.y * .25, -.6, .6) * w); } }`)
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = pow(1. - clamp(abs(dot(normalize(vViewPosition), normal)), 0., 1.), 3.); totalEmissiveRadiance += fB * fr * fQ.y; }');
        };
        M.customProgramCacheKey = () => key() + '|ti'; M.needsUpdate = true;
      }
    });
  }
  // ---- rubble is the colour of the ground it came out of
  const EARTH = new Set([0x594128, 0x574135, 0x5c3e2e, 0x6a5440, 0x5f5042, 0x4a3a30, 0x996441]), SOIL = { frostpeak: 0xa9bfca, breach: 0x4b4560, infernal: 0x2e2628, catacombs: 0x5c5b5f, citadel: 0x5e586e }, DUST = { frostpeak: [1.75, 2.15, 2.75], breach: [.85, .95, 1.5], infernal: [.55, .55, .68], catacombs: [.95, 1.08, 1.35], citadel: [1.05, 1.15, 1.75] };
  const zoneId = (g, x, z) => { try { const w = g.worldGen; return g.inCove && g.inCove() ? '' : w.zones[w.zoneAt(x, z).i].id; } catch (e) { return ''; } };
  const deb = GP.spawnDebrisBurst, bil = GP.spawnDustBillow; if (deb) GP.spawnDebrisBurst = function (x, z, n, v, c, o) { if (EARTH.has(c)) c = SOIL[zoneId(this, x, z)] || c; return deb.call(this, x, z, n, v, c, o); };
  if (bil) GP.spawnDustBillow = function (x, z, n, s) { const S = this._super, had = S && S.dusts ? new Set(S.dusts) : null, r = bil.call(this, x, z, n, s), t = had && DUST[zoneId(this, x, z)]; if (t) for (const d of S.dusts) if (!had.has(d) && d.mat.uniforms.uTint) d.mat.uniforms.uTint.value.set(...t); return r; };

  window.CR_TITAN = { stats, DEFS, add(D) { const z = (MMO.ZONES || []).find((q) => q.id === D.zone); D.def = z && z[D.slot]; if (D.model && D.def && D.def.model !== D.model) return null; DEFS.push(D); return D; }, owns: (z, world) => !!(z && DEFS.some((D) => D.def && D.build && D.zone === z.id && (D.slot === 'worldBoss') === !!world)),
    lib: { V, clamp, sm, wrap, dist, lerp, sfx, ground, shake, say, mark, burst, glint, open, openTick, phaseUp, strike, hurt, axes, measure, bind, point, solo, finish, limb, spikes } };
})();
