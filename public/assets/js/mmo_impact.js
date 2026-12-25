/* =============================================================================
 * Chrono-Rift — IMPACT: what a hit does to the two bodies involved
 *
 *  Sits on top of mmo_breakloop.js (Combat V2). Changes no damage, no health and
 *  no hitbox. ?impact=off plays the previous version for comparison.
 *
 *   • HIT-LAG   only the attacker and the victim stop on contact. Camera, sparks,
 *               grass and every other enemy keep moving, so it reads as weight
 *               instead of a dropped frame. The victim shivers along the blow.
 *   • WHIPLASH  a blow is an impulse into the monster's own skeleton: the spine
 *               folds, the head is left behind and whips after it, limbs, tails,
 *               ears and wings trail. Works on every rig, no authored clips.
 *   • BODIES    a killed monster is thrown by the blow that killed it. It flies,
 *               turns, bounces, skids to a stop, lies there, then dissolves.
 *   • CAMERA    leans in while blades are out and nudges along each heavy blow.
 *  Tuning: window.CR_IMPACT.T (live in the console).
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_BREAK || typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  if (new URLSearchParams(location.search).get('impact') === 'off') return;
  const GP = ChronoRiftCoOpGame.prototype, B = window.CR_BREAK.T;

  const T = {
    // seconds both bodies hold on contact
    lag: { light:.050, second:.058, finish:.105, rise:.085, air:.066, spike:.118, skill:.052, splash:.03, kill:.095, land:.05 },
    weight: { vanguard:1, berserker:1.24, ranger:.82, arcanist:.9 },
    holdShare:.16, holdRest:.25,
    shake: .062, shakeHz: 31,
    // impulse into the skeleton: spine, head, limbs (radians per second)
    blow: { light:.72, second:.8, finish:1.3, rise:1.15, air:.92, spike:1.35, skill:.95, splash:.5 },
    core:[205,15.5], head:[128,9.6], limb:[74,6.6], corePush:15, headPush:-10, limbPush:-13, twist:9,
    limp:.3, flail:.42, maxAngle:1.05,
    // thrown bodies: [speed away, speed up, turns]
    toss: { light:[5.6,4.6,3.6], second:[6.2,4.8,4], finish:[11.5,6.4,6.4], rise:[3.2,12,5.2], air:[7.4,3.6,6.8],
            spike:[4.4,-24,7.5], skill:[8.6,7,6], splash:[6.4,5.4,5], remote:[7,5,4.6] },
    gravity:25, bounce:.39, slide:4.6, lieTime:2.5, bounces:3,
    // faster strike, same rhythm: contact comes sooner, the follow-through is kept
    strike:[1.32,1.34,1.66], airStrike:[1.42,1.42,1.62], follow:.92,
    fightZoom:10.4, airZoom:12.4, fightPitch:.44, fightIn:3.4, fightOut:1.15,
    lastSlow:.27, lastTime:.34, kick: { finish:1.5, spike:2.6, rise:1.1, kill:1.7 },
    // ---- air game. Five cuts to a string instead of three; the two early beats
    // repeat at half damage, so a full string is worth what it was.
    airPattern:[1,2,1,2,3], airCuts:{ vanguard:[.28,.31,.25], berserker:[.125,.13,.16] }, eliteAir:.62, airGap:.335,
    lifts:2, liftVy:8.6, liftStep:1.25,          // S+attack in the air pops both of you higher
    passDist:2.5, passTime:.12,                  // W+attack in the air cuts through to the far side
    hops:3, hopVy:9.6, hopReach:3,               // Space next to an airborne enemy jumps off it
    cd:{ mv_rise:1.4, mv_lunge:1.7, mv_break:2.4 }, airBreak:1.1,
    // Every air hit throws the body into a new shape: [pitch, roll]
    // A body in the air is knocked along the blow and swings back: [along the blow, up, sideways] in m/s
    shove:{ air:[10.5,3.2,4.2], rise:[1.4,0,0], lift:[2,0,0], spike:[3.2,0,1], skill:[7.5,3,3], splash:[5,2.4,2.6], finish:[9,3,2], light:[7,2,3], second:[7,2,3] },
    shoveK:78, shoveC:9.5, shoveMax:1.15,
    // It gives like flesh: + stretches along the body, - crushes it
    flesh:{ rise:4.6, lift:3.6, air:-4.1, spike:5.4, skill:-3, splash:-1.6, finish:-4.4, light:-2.2, second:-2.4 }, fleshK:430, fleshC:15,
    // Slammed bodies come off the ground once more before they lie still; the crowd around them loses its feet
    rebound:[6.6,2.6], reboundG:27, reboundSpin:6.2832, bowl:3.4, bowlHop:4.1, bowlStun:.42,
    streakEvery:.022,
    shapes:[[-.55,.8],[.95,-.7],[-1.35,-.45],[.5,1.2],[-2,.35],[.2,-1.25]], shapeK:150, shapeC:13
  };
  const AXES = { vanguard:1, berserker:1 };
  const stats = { shoves:0, rebounds:0, bowled:0, streaks:0, lifts:0, passes:0, hops:0, lags:0, blows:0, bodies:0, bounces:0, last:0 };
  window.CR_IMPACT = { T, stats };
  B.groundSpeed = T.strike; B.airSpeed = T.airStrike;
  B.airCamZoom = T.airZoom; B.airCamPitch = .44; B.airPattern = T.airPattern; B.autoSpike = B.axeSpike = T.airPattern.length; B.swordAirGap = T.airGap;
  for (const c in T.airCuts) { B.mobDamage[c].air = T.airCuts[c]; B.encounterDamage[c].air *= T.eliteAir; }
  const HANG = B.hangTop, SWORD = B.swordHang;

  const orig = {};
  for (const k of ['applyDamageToMonster','handleMonsterDeath','updatePlayer','updateMonsters','updateMMOWorld','updateEntityPose',
    'updateMobVisualsPost','playEntityAnim','spawnDeathShatter','spawnShockwaveRing','ccFx','blTickAttack','blConnect','blRiseImpact',
    'resetMonsterVisualState','cameraRig','finAssign','blStartHit','blComboPre','dirMoveTry','dodgeRoll','staggerMob']) orig[k] = GP[k];
  const clamp = (v,a,b) => v < a ? a : v > b ? b : v;
  const V3 = THREE.Vector3, _q = new THREE.Quaternion(), _a = new V3(), _b = new V3(), _c = new V3(), _up = new V3(0,1,0);

  // Respect the player's Comfort setting, which swallows new freezes.
  function freezeOn(g) {
    const h = g.hitStopTimer || 0;
    g.hitStopTimer = Math.max(h,1e-4);
    const on = g.hitStopTimer > 0;
    g.hitStopTimer = h;
    return on;
  }
  const story = g => g._cvLock || g.cutsceneActive || !g.isInWorld;

  // ---- skeleton -----------------------------------------------------------------------------
  const SKIP = /_end|leaf|index|middle|ring|pinky|thumb|finger|poletarget|eye|toe|foot|mouth|jaw|nose|tongue|weapon|horn/i;
  const CORE = /spine|torso|abdomen|chest|thorax|neck|^back$|body[2-9]/i, HEAD = /head|hat|face/i;
  const LIMB = /arm|shoulder|clav|hand|wing|flap|leg|hip|ear|tail|claw|thigh|calf|limb|^t\d/i, ROOT = /^(root|_?root.*|hips|pelvis|body|bodyroot|body1|armature)$/i;
  function skeleton(m) {
    const node = m.glbNode;
    if (!node) return null;
    if (m._ik && m._ik.node === node) return m._ik;
    const list = [], n = [0,0,0];
    node.traverse(o => {
      if (!o.isBone || SKIP.test(o.name) || list.length >= 34) return;
      const name = o.name.replace(/^.*[:|]/,'');
      let depth = 0;
      for (let p = o.parent; p && p.isBone; p = p.parent) depth++;
      let kind = HEAD.test(name) ? 1 : CORE.test(name) ? 0 : LIMB.test(name) ? 2 : -1;
      if (ROOT.test(name) || !depth) return;
      // Unnamed rigs (bone_12): near the root is trunk, further out is limb.
      if (kind < 0) kind = depth < 4 ? 0 : 2;
      n[kind]++;
      list.push({ bone:o, kind, seed:Math.sin(list.length*12.99+depth)*.5+.5, base:new THREE.Quaternion(), on:false });
    });
    // Short chains bend more at each joint, so a slime reacts as much as a dragon.
    const share = [n[0] ? 1/Math.max(1,Math.min(n[0],5)) : 0, 1/Math.max(1,Math.min(n[1],3)), .46];
    for (const b of list) b.share = share[b.kind];
    return m._ik = { node, list, live:false, t:0, s:[0,1,2].map(() => ({ a:new V3(), v:new V3() })) };
  }
  function unpose(m) {
    const K = m._ik;
    if (!K) return;
    for (const b of K.list) if (b.on) { b.bone.quaternion.copy(b.base); b.on = false; }
  }
  // d: unit direction of travel, s: strength, tw: signed twist
  function whip(m, dx, dz, s, tw) {
    const K = skeleton(m);
    if (!K) return;
    _a.set(dz,0,-dx);
    const [core,head,limb] = K.s;
    core.v.addScaledVector(_a,T.corePush*s); core.v.y += tw*T.twist*s;
    head.v.addScaledVector(_a,T.headPush*s); head.v.y -= tw*T.twist*.7*s;
    limb.v.addScaledVector(_a,T.limbPush*s); limb.v.y -= tw*T.twist*.9*s;
    K.live = true;
    stats.blows++;
  }
  function pose(m, dt, limp, wild) {
    const K = m._ik;
    if (!K || !K.live) return;
    unpose(m);
    K.t += dt;
    const soft = limp ? T.limp : 1, steps = Math.max(1,Math.ceil(dt/.0085)), h = dt/steps;
    const P = [T.core,T.head,T.limb];
    let energy = 0;
    for (let i = 0; i < 3; i++) {
      const s = K.s[i], k = P[i][0]*soft, c = P[i][1]*(limp ? .62 : 1);
      for (let n = 0; n < steps; n++) {
        // The head and limbs chase the trunk, which is what turns a lean into a whip.
        _b.copy(s.a).multiplyScalar(-k);
        if (i) _b.addScaledVector(K.s[0].a,k*(i === 1 ? .5 : -.34));
        s.v.addScaledVector(_b,h).multiplyScalar(Math.exp(-c*h));
        s.a.addScaledVector(s.v,h);
      }
      s.a.clampLength(0,i === 2 ? T.maxAngle*1.25 : T.maxAngle);
      energy += s.a.lengthSq() + s.v.lengthSq()*.004;
    }
    if (energy < 2e-4 && !wild) { K.live = false; for (const s of K.s) { s.a.set(0,0,0); s.v.set(0,0,0); } return; }
    for (const b of K.list) {
      const s = K.s[b.kind];
      _b.copy(s.a);
      if (b.kind === 2) {
        _b.multiplyScalar(.7+.6*b.seed);
        if (wild) {
          const w = K.t*(7+5*b.seed)+b.seed*17;
          _b.x += Math.sin(w)*T.flail*wild; _b.z += Math.cos(w*.83)*T.flail*wild;
        }
      }
      const angle = _b.length()*b.share;
      if (angle < .002 || !b.bone.parent) continue;
      _b.normalize();
      // World axis into the parent's frame. Last frame's matrix is close enough.
      const e = b.bone.parent.matrixWorld.elements;
      _c.set(e[0]*_b.x+e[1]*_b.y+e[2]*_b.z, e[4]*_b.x+e[5]*_b.y+e[6]*_b.z, e[8]*_b.x+e[9]*_b.y+e[10]*_b.z);
      if (_c.lengthSq() < 1e-12) continue;
      b.base.copy(b.bone.quaternion); b.on = true;
      b.bone.quaternion.premultiply(_q.setFromAxisAngle(_c.normalize(),angle));
    }
  }

  // ---- offsets on the model node, undone before anything else writes to it -----------------
  function lift(m) {
    const o = m._io, n = m.glbNode;
    if (n && m._fs) { n.scale.copy(m._fs); m._fs = null; }
    if (!o || !n) return;
    n.position.x -= o.x; n.position.y -= o.y || 0; n.position.z -= o.z; n.rotation.x -= o.p || 0; n.rotation.z -= o.r;
    m._io = null;
  }
  function shiver(m, r) {
    const n = m.glbNode, S = m._shv;
    if (!n || !S) return;
    const k = Math.min(1,m._hl/S.span), w = Math.sin(this_t*T.shakeHz*Math.PI*2)*T.shake*S.s*(.35+.65*k);
    const yaw = m.meshRoot.rotation.y, s = Math.sin(-yaw), c = Math.cos(-yaw);
    const x = (S.x*c+S.z*s)*w, z = (S.z*c-S.x*s)*w;
    // Lag and tumble can share a frame, so add to whatever is already recorded.
    const o = m._io || (m._io = { x:0, y:0, z:0, p:0, r:0 });
    o.x += x; o.z += z; o.r += r || 0;
    n.position.x += x; n.position.z += z; n.rotation.z += r || 0;
  }

  // ---- airborne bodies are thrown into a new shape by each blow ----------------------------
  function reshape(m, kind) {
    const U = m._tum || (m._tum = { p:0, r:0, vp:0, vr:0, tp:0, tr:0, i:Math.floor(Math.random()*4) });
    const k = m.isElite || m.isBoss ? .5 : 1;
    if (kind === 'rise' || kind === 'lift') { U.tp = Math.round(U.p/6.2832)*6.2832-(m.isElite || m.isBoss ? .7 : 6.2832); U.tr = .25; U.vp -= 5*k; return; }
    const s = T.shapes[U.i++%T.shapes.length], turn = Math.round(U.p/6.2832)*6.2832;
    U.tp = turn+s[0]*k; U.tr = s[1]*k; U.vp += (U.tp-U.p)*7; U.vr += (U.tr-U.r)*7;
  }
  function tumble(m, dt, air) {
    const U = m._tum, n = m.glbNode;
    if (!U || !n) return;
    if (!air) { U.tp = Math.round(U.p/6.2832)*6.2832; U.tr = 0; }
    const steps = Math.max(1,Math.ceil(dt/.01)), h = dt/steps, soft = Math.abs(U.tp-U.p) > 2.4 ? .3 : 1;
    for (let i=0;i<steps;i++) {
      U.vp += ((U.tp-U.p)*T.shapeK*soft-U.vp*T.shapeC*Math.sqrt(soft))*h; U.p += U.vp*h;
      U.vr += ((U.tr-U.r)*T.shapeK-U.vr*T.shapeC)*h; U.r += U.vr*h;
    }
    // Between blows the pose drifts a little, so nothing hangs like a statue.
    if (air) { U.tp += dt*.35*Math.sign(U.tr || 1); U.tr += dt*.22*Math.sign(U.tr || 1); }
    else if (Math.abs(U.p-U.tp)+Math.abs(U.r) < .02) { m._tum = null; return; }
    const c = (m.desiredHeight || 1.4)*B.pivot, p0 = n.rotation.x, p1 = p0+U.p, r1 = n.rotation.z+U.r;
    const o = m._io || (m._io = { x:0, y:0, z:0, p:0, r:0 });
    const x = c*Math.sin(r1)*Math.cos(p1), y = c*(Math.cos(p0)-Math.cos(p1)*Math.cos(r1)), z = -c*(Math.sin(p1)-Math.sin(p0));
    o.x += x; o.y += y; o.z += z; o.p += U.p; o.r += U.r;
    n.position.x += x; n.position.y += y; n.position.z += z; n.rotation.x = p1; n.rotation.z = r1;
  }
  let this_t = 0;

  // ---- knocked, crushed, bounced ----------------------------------------------------------------
  const flying = (m) => m._fly || (m._fly = { x:0, y:0, z:0, vx:0, vy:0, vz:0, f:0, fv:0, h:0, hv:0, hops:0, spin:0, turn:0, st:0, side:1 });
  const sizeOf = (m) => clamp(1.9/Math.max(.8,m.desiredHeight || 1.6),.45,1.15)*(m.isElite || m.isBoss ? .55 : 1);
  function knock(m, kind, dir) {
    const R = T.shove[kind] || T.shove.light, k = sizeOf(m), F = flying(m), air = m.cc?.st === 1 || kind === 'rise';
    F.fv += (T.flesh[kind] || 0)*Math.min(1,k*1.1);
    if (!air) return;
    F.side = -F.side; stats.shoves++;
    // Old motion is mostly cancelled, so each blow is read on its own.
    F.vx = F.vx*.25+(dir.x*R[0]+dir.z*R[2]*F.side)*k; F.vz = F.vz*.25+(dir.z*R[0]-dir.x*R[2]*F.side)*k; F.vy = F.vy*.25+R[1]*k;
  }
  // The landing of a slam: this body leaves the ground again, turning once.
  function rebound(m, vy, turns) {
    const F = flying(m); F.hv = vy; F.h = Math.max(F.h,.01); F.hops = 0; F.fv -= 6; F.turn = T.reboundSpin*turns*(Math.random() < .5 ? -1 : 1); F.spin = 0; F.T = 2*vy/T.reboundG; F.t = 0;
    stats.rebounds++;
  }
  function tickFlying(g, m, dt) {
    const F = m._fly, n = m.glbNode; if (!F || !n) return;
    const steps = Math.max(1,Math.ceil(dt/.01)), h = dt/steps;
    for (let i=0;i<steps;i++) {
      for (const a of ['x','y','z']) { const v = 'v'+a; F[v] += (-F[a]*T.shoveK-F[v]*T.shoveC)*h; F[a] = clamp(F[a]+F[v]*h,-T.shoveMax,T.shoveMax); }
      F.fv += (-F.f*T.fleshK-F.fv*T.fleshC)*h; F.f = clamp(F.f+F.fv*h,-.3,.34);
      if (F.h > 0 || F.hv > 0) {
        F.t += h; F.hv -= T.reboundG*h; F.h += F.hv*h;
        if (F.h <= 0) {
          F.h = 0; const hard = -F.hv; F.hv = 0; F.fv -= Math.min(5,hard*.7);
          if (F.hops++ < 1 && hard > 4) { F.hv = T.rebound[1]*sizeOf(m); F.h = .01; F.t = 0; F.T = 9; F.turn = 0; }
          if (hard > 2.4 && near(g,m) < 16) thud(g,m,hard*1.3);
        }
      }
    }
    const roll = F.turn && F.h > 0 ? F.turn*(1-(1-Math.min(1,F.t/F.T))**1.6) : 0;
    if (Math.abs(F.x)+Math.abs(F.y)+Math.abs(F.z)+Math.abs(F.f)+F.h < .004 && Math.abs(F.vx)+Math.abs(F.vz)+Math.abs(F.vy)+Math.abs(F.fv)+Math.abs(F.hv) < .05) { m._fly = null; return; }
    const yaw = m.meshRoot.rotation.y, s = Math.sin(-yaw), c = Math.cos(-yaw), o = m._io || (m._io = { x:0, y:0, z:0, p:0, r:0 });
    const x = F.x*c+F.z*s, z = F.z*c-F.x*s; let y = Math.max(F.y,-(m.cc?.y || 0)*.6)+F.h, dy = 0, dz = 0;
    if (roll) { const q = (m.desiredHeight || 1.4)*B.pivot; dy = q*(1-Math.cos(roll)); dz = -q*Math.sin(roll); }
    o.x += x; o.y += y+dy; o.z += z+dz; o.p += roll; n.position.x += x; n.position.y += y+dy; n.position.z += z+dz; n.rotation.x += roll;
    if (Math.abs(F.f) > .004) { m._fs = n.scale.clone(); const e = 1+F.f, w = 1/Math.sqrt(e); n.scale.set(n.scale.x*w,n.scale.y*e,n.scale.z*w); }
  }
  // Air torn open behind a body that is thrown up or driven down.
  function streaks(g, m, dt) {
    const v = m.cc.vy, F = flying(m); if (Math.abs(v) < 6.5 || near(g,m) > 18) return;
    F.st -= dt; if (F.st > 0) return; F.st = T.streakEvery; stats.streaks++;
    const h = Math.min(3,m.desiredHeight || 1.6), y = m.cc.y+h*(v > 0 ? .15 : .85), a = Math.random()*6.283, r = h*(.18+Math.random()*.2);
    const x = m.pos.x+F.x+Math.cos(a)*r, z = m.pos.z+F.z+Math.sin(a)*r, l = clamp(Math.abs(v)*.085,.7,2.1);
    const mine = g._iDraw; g._iDraw = true;
    try { g.fxCut?.(_a.set(x,Math.max(.05,y-Math.sign(v)*l),z).clone(),_b.set(x,Math.max(.05,y),z).clone(),v < 0 ? .055 : .038,.2,{ hold:.02, body:0xbfd4e6, edge:0xffffff }); } finally { g._iDraw = mine; }
  }
  function bowl(g, m) {
    if (!g.isSimHost()) return;
    for (const o of g.monsters) {
      if (o === m || o.dead || o.hp <= 0 || o.isBoss || o.cc?.st || o._body || !o.meshRoot?.visible) continue;
      const x = o.pos.x-m.pos.x, z = o.pos.z-m.pos.z, d = Math.hypot(x,z); if (d > T.bowl+(m.desiredHeight || 1.6)*.3 || d < .01) continue;
      const k = 1-d/(T.bowl+1.6); rebound(o,T.bowlHop*(.55+k)*sizeOf(o),0); whip(o,x/d,z/d,.9*k+.3,Math.random()-.5);
      o.stunTimer = Math.max(o.stunTimer || 0,o.isElite ? T.bowlStun*.5 : T.bowlStun); o.windupTimer = 0; o._windup = false;
      if (o.kbVel) { o.kbVel.x += x/d*3.2*k; o.kbVel.z += z/d*3.2*k; } stats.bowled++;
    }
  }

  // ---- thrown bodies --------------------------------------------------------------------------
  function throwBody(g, m, dir, kind) {
    const row = T.toss[kind] || T.toss.remote, h = clamp(m.desiredHeight || 1.6,.7,4);
    const mass = (m.isElite ? .7 : 1)*clamp(1.9/h,.62,1.12);
    const jitter = (Math.random()-.5)*.5, x = dir.x+dir.z*jitter, z = dir.z-dir.x*jitter, l = Math.hypot(x,z) || 1;
    const p = g.player, axe = p?.classId === 'berserker' ? 1.18 : 1;
    const speed = row[0]*mass*axe*(.88+Math.random()*.26);
    m._body = {
      kind, x:x/l*speed, z:z/l*speed, y:Math.max(0,m.cc?.y || 0)+(m.hover ? m._hy || 0 : 0), vy:row[1]*(row[1] > 0 ? Math.sqrt(mass) : 1),
      // Turn backwards over the blow. The body faces us or not: use its own yaw.
      face:Math.sign(-(Math.sin(m.yaw||0)*x+Math.cos(m.yaw||0)*z)) || 1,
      pitch:m.glbNode?.rotation.x || 0, vp:row[2]*(.8+Math.random()*.4), roll:0, vr:(Math.random()-.5)*4.4,
      h, bn:0, t:0, rest:false, squash:0, color:0xff8745, burst:false
    };
    m._body.vp *= -m._body.face;
    m.cc = null; m._rx = null; m._blLand = undefined;
    if (m.kbVel) m.kbVel.set(0,0,0);
    m.hover = 0;
    stats.bodies++;
  }
  function tickBody(g, m, dt) {
    const b = m._body, R = m.meshRoot, n = m.glbNode;
    if (!R || !n) return;
    if (!(m._hl > 0)) {
      b.t += dt;
      if (!b.rest) {
        b.vy -= T.gravity*dt; b.y += b.vy*dt;
        if (b.y <= 0) {
          b.y = 0;
          const hard = -b.vy;
          if (hard > 3.2 && b.bn < T.bounces) {
            b.vy = Math.min(8.5,hard*T.bounce); b.bn++;
            b.x *= .66; b.z *= .66; b.vp *= .52; b.vr *= .5;
            b.squash = Math.min(.42,hard*.022);
            whip(m,b.x/(Math.hypot(b.x,b.z)||1),b.z/(Math.hypot(b.x,b.z)||1),Math.min(1.1,hard*.07),0);
            thud(g,m,hard);
            stats.bounces++;
          } else { b.vy = 0; b.rest = true; }
        }
        b.pitch += b.vp*dt; b.roll += b.vr*dt;
      } else {
        const f = Math.exp(-T.slide*dt);
        b.x *= f; b.z *= f;
      }
      // Settle onto its back or front, whichever is nearer. No body ends on its feet.
      if (b.rest || b.bn) {
        const want = (Math.round(b.pitch/Math.PI-.5)+.5)*Math.PI, k = 1-Math.exp(-dt*(b.rest ? 13 : 4));
        b.pitch += (want-b.pitch)*k; b.roll += (0-b.roll)*k; b.vr *= 1-k;
      }
      b.squash *= Math.exp(-dt*11);
      if (Math.abs(b.x)+Math.abs(b.z) > .02) {
        m.pos.x += b.x*dt; m.pos.z += b.z*dt;
        g.resolveObstacleCollisions?.(m.pos,.5);
      }
    }
    R.position.x = m.pos.x; R.position.z = m.pos.z; R.position.y = b.y;
    R.rotation.x = 0; R.rotation.z = 0;
    const pivot = b.h*B.pivot, flat = Math.abs(Math.sin(b.pitch))*Math.max(0,1-b.y/(b.h*.8));
    n.rotation.x = b.pitch; n.rotation.z = b.roll;
    n.position.set(pivot*Math.sin(b.roll)*Math.cos(b.pitch), pivot*(1-Math.cos(b.pitch)*Math.cos(b.roll))-flat*b.h*.27, -pivot*Math.sin(b.pitch));
    const s = m._blBrute ? B.bruteScale : 1, y = 1-b.squash;
    R.scale.set(s/Math.sqrt(y),s*y,s/Math.sqrt(y));
    // Only once it lies still does it break into light.
    if (!b.burst && m.deathElapsed > (m.deathDuration || T.lieTime)*.62) {
      b.burst = true;
      if (g._shardMesh) orig.spawnDeathShatter.call(quietly(g),{ pos:m.pos, desiredHeight:b.h*.55, isBoss:false, isElite:false },b.color);
    }
  }
  // Shards only: the stock burst also draws a ring and a white flash over the body.
  function quietly(g) {
    return g._iQuiet || (g._iQuiet = Object.create(g,{ spawnShockwaveRing:{value(){}}, vfxFlash:{value:null}, vfxSparks:{value:null}, vfxLight:{value:null} }));
  }
  function thud(g, m, hard) {
    const at = new V3(m.pos.x,.08,m.pos.z), k = clamp(hard/14,.25,1);
    g.vfxSparks?.(at,Math.round(4+8*k),{ dir:_up, cone:1.15, cols:[0xb9a888,0x8d7d63,0xd9ccb0], speed:[1.6,3+4*k], life:[.18,.42], grav:9, drag:3, width:.05, jitter:.3 });
    const A = g.audio;
    if (A?.ctx && !A.muted && near(g,m) < 18) { A._thump?.('sine',92,34,.11,.13*k); A.playSample?.('sfx_impact',.52+Math.random()*.08,.17*k); }
  }
  const near = (g,m) => Math.hypot(m.pos.x-g.player.pos.x,m.pos.z-g.player.pos.z);

  // ---- one blow ---------------------------------------------------------------------------------
  function kindOf(g, m, strike) {
    if (!strike) return g._blInternal ? 'splash' : 'skill';
    if (strike.spiked && strike.m === m) return 'spike';
    if (strike.rise) return 'rise';
    if (strike.air || strike.order) return 'air';
    return strike.index === 2 ? 'finish' : strike.index === 1 ? 'second' : 'light';
  }
  // A hold only reads as weight when there is movement on both sides of it. Moves that cut ten times a
  // second used to stop both bodies on every cut, so a spin ran stop-go-stop-go and looked like dropped
  // frames at a steady 60. A quick follow-up may now hold for a share of the time since the last blow;
  // big blows keep their full hold unless one has only just ended.
  function hold(g, ent, sec, big) {
    if (!(sec > 0) || !freezeOn(g)) return;
    const now = performance.now(), since = (now-(big ? ent._hGave ?? -1e9 : ent._hBlow ?? -1e9))/1000;
    ent._hBlow = now;
    if (!big || since < T.holdRest) sec = Math.min(sec,since*T.holdShare);
    if (sec < .03) return;   // one stopped frame is a hitch, not a hold
    ent._hGave = now;
    ent._hl = Math.max(ent._hl || 0,sec);
    ent._hn = (ent._hn || 0)+1;
    stats.lags++;
  }
  function blow(g, m, kind, strike, dir, broke, hard) {
    const p = g.player, dead = m.dead, big = m.isBoss && !m._open, heavy = m.isElite || m.isBoss;
    const w = T.weight[p.classId] || 1, sec = T.lag[kind]*w+(dead ? T.lag.kill*.5 : 0);
    const s = (T.blow[kind] || .6)*(big ? .2 : heavy ? .55 : 1)*Math.sqrt(w);
    const tw = strike ? (strike.index === 1 ? -.55 : .5)*(kind === 'rise' ? .2 : 1) : (Math.random()-.5);
    whip(m,dir.x,dir.z,s*(dead ? 1.25 : 1),tw);
    if (kind === 'rise' || kind === 'spike') {
      // Vertical blows fold the body instead of pushing it over.
      const K = m._ik, sign = kind === 'rise' ? 1 : -1;
      if (K) { K.s[2].v.addScaledVector(_a.set(dir.z,0,-dir.x),sign*9*s); K.s[1].v.addScaledVector(_a,sign*7*s); }
    }
    const full = dead || hard || sec >= .1;
    hold(g,m,big ? Math.min(sec,.045) : sec,full);
    m._shv = { x:dir.x, z:dir.z, s:big ? .35 : heavy ? .7 : 1.1, span:Math.max(.03,m._hl || .03) };
    // Projectiles and splash never stop the hero in their tracks.
    if (strike && !strike.ranged && !strike.bow && strike.m === m) hold(g,p,sec*(dead ? 1 : .94),full);
    else if (kind === 'skill' && !(p._hl > 0) && near(g,m) < 5 && performance.now()-(g._iSkillAt||0) > 260) {
      g._iSkillAt = performance.now(); hold(g,p,.045,full);
    }
    if (!dead && !big && (m.cc?.st === 1 || kind === 'rise')) reshape(m,strike?.lift ? 'lift' : kind);
    if (!dead && !big && !m._duel) knock(m,strike?.lift ? 'lift' : kind,dir);
    g.fxHit?.(m,dir,kind,dead,strike,broke);
    if (strike && strike.m === m) sound(g,kind,dead);
    const kick = dead && kind !== 'spike' ? T.kick.kill : T.kick[kind];
    if (kick && strike?.m === m) {
      // Along the blow, once, on a spring. Random shake says nothing about direction.
      g.cameraKick?.(_c.set(m.pos.x-dir.x*3,0,m.pos.z-dir.z*3),kick*w);
      if (kind !== 'rise') g.fovPunch?.(-.55*w);
    }
  }
  function sound(g, kind, dead) {
    const A = g.audio;
    if (!A?.ctx || A.muted) return;
    // A phase-one contact already includes the cut, body and impact tail.
    // Keep the original accents for strikes that didn't play a mixed contact.
    if (A._combatMix && A.ctx.currentTime - A._combatContactTime < .055) return;
    const step = Math.min(6,g._blChain || 0), heavy = kind === 'finish' || kind === 'spike' || dead;
    // Rising edge through the string, then a drop on the blow that ends it.
    A.playSample?.('sfx_swipe',heavy ? .72 : 1.5+step*.055,heavy ? .2 : .1);
    A._thump?.('triangle',heavy ? 128 : 172+step*7,heavy ? 32 : 58,heavy ? .17 : .06,heavy ? .24 : .1);
    if (heavy && A.buffers?.fs_impact_mid) A.playSample('fs_impact_mid',kind === 'spike' ? .86 : 1.06,.24);
  }
  function lastFoe(g, m) {
    const now = performance.now(), F = g._iFight || (g._iFight = { n:0, at:0, slow:-1e9 });
    if (now-F.at > 6000) F.n = 0;
    F.n++; F.at = now;
    if (F.n < 2 || m.isBoss || now-F.slow < 9000 || g.remotePeers?.size) return;
    for (const o of g.monsters) if (o !== m && !o.dead && o.hp > 0 && o.meshRoot?.visible && near(g,o) < 13 && (o.aggroTimer > 0 || o.stunTimer > 0)) return;
    F.slow = now; F.n = 0; stats.last++;
    g.slowMo?.(T.lastSlow,T.lastTime);
    g.fovPunch?.(-1.5);
  }

  Object.assign(GP, {
    applyDamageToMonster(m, dmg, heavy, attacker, fromNetwork, net) {
      const local = m && !m.dead && !fromNetwork && (!attacker || attacker === this.player) && !story(this);
      if (!local) return orig.applyDamageToMonster.apply(this,arguments);
      const strike = this._blContact, hp = m.hp, stop = this.hitStopTimer || 0, shake = this.screenShake || 0;
      const from = this.player.pos;
      const d = _c.set(m.pos.x-from.x,0,m.pos.z-from.z);
      if (d.lengthSq() < 1e-4) d.set(Math.sin(this.player.yaw),0,Math.cos(this.player.yaw));
      const dir = d.clone().normalize();
      const outer = this._iKill;
      this._iKill = { m, dir, strike };
      const mute = this._iMute, stagger = m.staggerTimer || 0;
      this._iMute = m.isBoss ? 1 : 2;
      let r;
      try { r = orig.applyDamageToMonster.apply(this,arguments); } finally { this._iKill = outer; this._iMute = mute; }
      if (m.hp < hp || m.dead) {
        m._iAt = performance.now();
        if (!m.isBoss) { this.hitStopTimer = stop; this.screenShake = Math.min(this.screenShake || 0,Math.max(shake,.05)); }
        blow(this,m,m._body?.kind || kindOf(this,m,strike),strike,dir,(m.staggerTimer || 0) > stagger+.8,heavy);
        if (m.dead) lastFoe(this,m);
      }
      return r;
    },

    handleMonsterDeath(m, fromNetwork, hitDir) {
      if (!m || m.dead) return orig.handleMonsterDeath.apply(this,arguments);
      const plain = !m.isBoss && !m._scripted && !m._mqMoss && !story(this) && m.glbNode && m.meshRoot?.visible && near(this,m) < 45;
      if (plain) {
        const k = this._iKill?.m === m ? this._iKill : null, s = k?.strike;
        const dir = k?.dir || (hitDir && hitDir.lengthSq() > .001 ? hitDir.clone().setY(0).normalize() : new V3(-Math.sin(m.yaw||0),0,-Math.cos(m.yaw||0)));
        // The blow that ends an air string drives the body into the ground.
        const spike = s && s.m === m && s.beat === 3;
        const kind = k ? spike ? 'spike' : kindOf(this,m,s) : 'remote';
        lift(m); m._tum = m._fly = null;
        throwBody(this,m,dir,kind);
      }
      const dying = this._iDying;
      this._iDying = plain ? m : null;
      try { orig.handleMonsterDeath.apply(this,arguments); } finally { this._iDying = dying; }
      if (m._body) {
        if (m._finx || !m.dead || !m.meshRoot.visible) dropBody(this,m);
        else { m.deathDuration = m.deathTimer = T.lieTime; m.hasDeathClip = true; if (m.kbVel) m.kbVel.set(0,0,0); }
      }
    },
    finAssign(m) {
      if (m?._body) dropBody(this,m);
      return orig.finAssign?.apply(this,arguments);
    },
    spawnDeathShatter(m, color) {
      if (m?._body) { m._body.color = color; return true; }
      return orig.spawnDeathShatter?.apply(this,arguments);
    },
    spawnShockwaveRing() {
      if (this._iDying) return;
      return orig.spawnShockwaveRing.apply(this,arguments);
    },
    playEntityAnim(ent, name) {
      if (ent?._body && name === 'Death01') {
        // Limp from the pose it was struck in. A skeleton still falls apart.
        const bones = /skeleton|restless/.test((ent.modelKey||'')+(ent.typeKey||''));
        ent.animState = 'Death01';
        if (!bones) { if (ent.activeAction) ent.activeAction.paused = true; return; }
      }
      return orig.playEntityAnim.apply(this,arguments);
    },
    resetMonsterVisualState(m) {
      if (m) { unpose(m); if (m._fs && m.glbNode) m.glbNode.scale.copy(m._fs); m._body = m._io = m._shv = m._tum = m._fly = m._fs = null; m._hl = 0; if (m._ik) m._ik.live = false; }
      return orig.resetMonsterVisualState.apply(this,arguments);
    },

    // ---- time: the two bodies stop, the world does not -------------------------------------
    updatePlayer(dt) {
      const p = this.player;
      this_t += dt;
      this._iPace = 1;
      if (p?._hl > 0) {
        if (this._roll || p.dead || story(this)) p._hl = 0;
        else {
          const held = Math.min(dt,p._hl);
          p._hl -= held;
          this._iPace = dt > 0 ? Math.max(.03,1-held/dt) : 1;
        }
      }
      return orig.updatePlayer.call(this,dt*this._iPace);
    },
    blTickAttack(dt) { return orig.blTickAttack.call(this,dt*(this._iPace ?? 1)); },
    // Cuts four and five replay the first beats of the drawn action.
    blStartHit(p, index, dmg, rise) {
      const q = this._blCast, m = q?.m, air = m?.cc?.st === 1 && !rise;
      orig.blStartHit.apply(this,arguments);
      const hit = this._blStrike;
      if (AXES[p.classId]) p._swingUntil = 0; // the crescent replaces the clock-driven ribbon
      if (!hit || !air || !AXES[p.classId]) return;
      this._iWait = 0;
      if (q.rise && (p._lifts || 0) < T.lifts && hit.beat !== 3) hit.lift = true;
      else if ((q.pass || this._iFwd) && hit.beat !== 3 && !m.isElite) hit.pass = true;
    },
    blConnect(hit) {
      const mute = this._iMute, { p, m } = hit;
      this._iMute = 2;
      let r;
      try { r = orig.blConnect.apply(this,arguments); } finally { this._iMute = mute; }
      hit.action?.setEffectiveTimeScale(T.follow);
      if (hit.landed || m.dead || hit.rise) this.fxSwing?.(hit);
      const up = !m.dead && m.cc?.st === 1 && !m.cc.slam;
      if (hit.lift && up) {
        // Both of you go up together, and the string starts again from the first cut.
        p._lifts = (p._lifts || 0)+1; m.cc.blChain = 0; stats.lifts++;
        B.hangTop = HANG+T.liftStep*p._lifts; B.swordHang = SWORD+T.liftStep*p._lifts;
        p.vy = T.liftVy; m.cc.vy = T.liftVy; m.cc.jug = 0; p.grounded = false;
        this._blAirT = Math.max(this._blAirT || 0,B.airHold+.25);
        this.fxGhost?.(.3);
      } else if (hit.pass && up) {
        const x = m.pos.x-p.pos.x, z = m.pos.z-p.pos.z, d = Math.hypot(x,z) || 1;
        this._iPass = { t:0, m, x:x/d, z:z/d, d:d+T.passDist*.62, done:0, mx:m.pos.x, mz:m.pos.z };
        stats.passes++; this.fxGhost?.(.36);
        const a = p.pos.clone(); a.y += 1; const b = a.clone(); b.x += x/d*4.6; b.z += z/d*4.6; b.y += .25;
        a.x -= x/d*.7; a.z -= z/d*.7;
        this.fxCut?.(a,b,.13,.42,{ hold:.3 });
      }
      return r;
    },
    blRiseImpact() {
      const stop = this.hitStopTimer || 0, mute = this._iMute;
      this._iMute = 2;
      let r;
      try { r = orig.blRiseImpact.apply(this,arguments); } finally { this._iMute = mute; }
      if (this._blRiseFx) this._blRiseFx.mesh.visible = false;
      this.hitStopTimer = stop;
      return r;
    },
    blComboPre() {
      const k = this.keys || {}, p = this.player;
      // A press can start its swing inside this call or wait in the queue. Both remember the forward input.
      const fwd = this._iFwd = !p.grounded && !!(k.w || k.arrowup) && !(k.s || k.arrowdown);
      let r;
      try { r = orig.blComboPre.apply(this,arguments); } finally { this._iFwd = false; }
      const q = this._blQueued || this._blApproach;
      if (q && fwd) q.pass = true;
      return r;
    },
    dirMoveTry(id) {
      const p = this.player, C = this._moves?.cd, air = p && !p.grounded && p.pos.y > .5;
      // In the air a forward press cuts through the target; blComboPre owns it.
      if (id === 'mv_lunge' && air && AXES[p.classId]) return false;
      const r = orig.dirMoveTry.apply(this,arguments);
      if (r && C && !this._cvLock) C[id] = Math.min(C[id],id === 'mv_break' && air ? T.airBreak : T.cd[id] || C[id]);
      return r;
    },
    // ENEMY STEP: Space beside an airborne enemy jumps off it and refreshes the string.
    dodgeRoll() {
      const p = this.player;
      if (p && !p.grounded && p.pos.y > .5 && this.isSimHost() && !this.blBlocked() && (p._hops || 0) < T.hops) {
        let best = null, d = T.hopReach;
        for (const m of this.monsters) {
          if (m.dead || m.hp <= 0 || (m.isBoss && !m._open) || m.cc?.st !== 1 || m.cc.slam) continue;
          const e = Math.hypot(near(this,m),(m.cc.y-p.pos.y)*.8);
          if (e < d) { d = e; best = m; }
        }
        if (best) {
          p._hops = (p._hops || 0)+1; stats.hops++;
          this.fxGhost?.(.32);
          this._blStrike = this._blQueued = this._blApproach = this._blChase = null;
          p.attackTimer = 0; p.cooldowns[1] = Math.min(p.cooldowns[1] || 0,.06); p._hl = 0;
          p.vy = T.hopVy; p.isJumping = true; p.jumpTimer = 0;
          p.dodgeTimer = Math.max(p.dodgeTimer || 0,.22);
          best.cc.blChain = 0; best.cc.vy = Math.max(best.cc.vy,7.4); best.cc.air = 0; best.cc.hold = 0;
          B.hangTop = Math.max(B.hangTop,HANG+T.liftStep); B.swordHang = Math.max(B.swordHang,SWORD+T.liftStep*.8);
          this._blAirTarget = best; this._blAirT = .8; this._blLast = best;
          whip(best,Math.sin(p.yaw),Math.cos(p.yaw),.7,.2); reshape(best,'air');
          this.playEntityAnim(p,p.actions?.Jump_Start ? 'Jump_Start' : 'Roll',true);
          this.audio?.playSwing?.(false);
          return;
        }
      }
      return orig.dodgeRoll.apply(this,arguments);
    },
    staggerMob() {
      const mute = this._iMute;
      if (this._iKill) this._iMute = Math.max(mute || 0,2);
      try { return orig.staggerMob.apply(this,arguments); } finally { this._iMute = mute; }
    },
    ccFx(m, kind) {
      const stop = this.hitStopTimer || 0, mute = this._iMute, ours = !story(this) && m && !m.isBoss && near(this,m) < 14;
      if (ours) this._iMute = 2;
      let r;
      try { r = orig.ccFx.apply(this,arguments); } finally { this._iMute = mute; }
      if (kind === 'slam' && m && (!m.isBoss || m._open) && !story(this)) {
        this.hitStopTimer = stop;
        whip(m,Math.sin(m.yaw||0),Math.cos(m.yaw||0),1.05,.3);
        hold(this,m,T.lag.land,true);
        m._shv = { x:0, z:1, s:.8, span:T.lag.land };
        thud(this,m,15);
        if (!m.isBoss && !m._duel && ours) { rebound(m,T.rebound[0]*sizeOf(m),1); bowl(this,m); if (near(this,m) < 12) this.spawnDustBillow?.(m.pos.x,m.pos.z,2,1.15); }
      }
      return r;
    },
    updateMonsters(dt) {
      const host = this.isSimHost();
      for (const m of this.monsters) {
        lift(m);
        m._hs = null;
        if (!(m._hl > 0)) continue;
        m._hl = Math.max(0,m._hl-dt);
        const c = m.cc;
        if (host && !m.dead && !m.isBoss) m._hs = { n:m._hn, x:m.pos.x, z:m.pos.z, kx:m.kbVel?.x, kz:m.kbVel?.z, c, y:c?.y, vy:c?.vy, air:c?.air, down:c?.down, stun:m.stunTimer };
      }
      return orig.updateMonsters.apply(this,arguments);
    },
    updateMMOWorld(dt) {
      const p = this.player, stuck = this._iPace < 1, vy = p?.vy, n = p?._hn;
      const r = orig.updateMMOWorld.apply(this,arguments);
      if (stuck && p._hn === n) p.vy = vy;
      if (p) {
        if (p.grounded && (p._lifts || p._hops) && p.pos.y < .1) { p._lifts = p._hops = 0; B.hangTop = HANG; B.swordHang = SWORD; }
        const Q = this._iPass;
        if (Q) {
          Q.t += dt*this._iPace;
          const k = 1-(1-Math.min(1,Q.t/T.passTime))**2, step = (k-Q.done)*Q.d; Q.done = k;
          const x = p.pos.x, z = p.pos.z;
          p.pos.x += Q.x*step; p.pos.z += Q.z*step;
          this.worldClampMove?.(p.pos,x,z); this.resolveObstacleCollisions?.(p.pos,.55);
          Q.m.pos.x = Q.mx; Q.m.pos.z = Q.mz;
          if (k >= 1 || p.dead || Q.m.dead) { this._iPass = null; if (!Q.m.dead) this.blFace(Q.m); }
          if (p.meshRoot) { p.meshRoot.position.x = p.pos.x; p.meshRoot.position.z = p.pos.z; }
        }
      }
      for (const m of this.monsters) {
        const s = m._hs;
        if (!s) continue;
        m._hs = null;
        if (m.dead || s.n !== m._hn) continue;
        m.pos.x = s.x; m.pos.z = s.z; m.targetPos?.set(s.x,m.targetPos.y,s.z);
        if (m.kbVel) { m.kbVel.x = s.kx; m.kbVel.z = s.kz; }
        if (s.c && m.cc === s.c) { s.c.y = s.y; s.c.vy = s.vy; s.c.air = s.air; s.c.down = s.down; }
        m.stunTimer = Math.max(m.stunTimer || 0,s.stun || 0);
      }
      return r;
    },
    updateEntityPose(ent, dt) {
      if (ent._ik) unpose(ent);
      return orig.updateEntityPose.call(this,ent,ent._hl > 0 && ent !== this.player ? dt*.03 : dt);
    },
    updateMobVisualsPost(dt) {
      for (const m of this.monsters) {
        // Hold the recoil at its peak for as long as the blow holds.
        if (m._hl > 0 && m._rx) m._rx.t = Math.min(m._rx.t,Math.max(0,B.recoilPeak-dt));
      }
      orig.updateMobVisualsPost.call(this,dt);
      if (this._cvLock) return;
      for (const m of this.monsters) {
        if (!m.meshRoot?.visible) continue;
        const air = !m.dead && m.cc?.st === 1, held = m._hl > 0, step = held ? dt*.42 : dt;
        if (m._body) {
          tickBody(this,m,dt);
          pose(m,step,true,m._body.rest ? 0 : .8);
        } else if (air || m._ik?.live) {
          if (air) { const K = skeleton(m); if (K) K.live = true; }
          pose(m,step,air,air ? (m.cc.slam ? 1 : .5) : 0);
        }
        if (m._tum && !m._body) tumble(m,held ? dt*.25 : dt,air);
        if (held && !m._body) shiver(m,0);
        if (air && !held && !m._duel) streaks(this,m,dt);
        if (m._fly && !m._body) tickFlying(this,m,held ? dt*.12 : dt);
      }
    },

    // ---- camera: closer while fighting, the player's own zoom is never overwritten --------
    cameraRig(dt) {
      const p = this.player, fight = this._blFightAt && performance.now()-this._blFightAt < 2600;
      const ranged = p?.classId === 'ranger' || p?.classId === 'arcanist';
      const duel = this.monsters.some(m => m._duel?.engaged && !m.dead && near(this,m) < 26) && window.CR_DUEL?.T;
      const want = fight && !story(this) && !this._blBossNear && !p.dead && !this.isAnyModalOpen && !(this._superCamBlend > .01) ? ranged && !duel ? .45 : 1 : 0;
      const k = this._iCam = (this._iCam || 0)+(want-(this._iCam || 0))*(1-Math.exp(-dt*(want > (this._iCam || 0) ? T.fightIn : T.fightOut)));
      // In the air there are two bodies to show, and big enemies need more room still: step back, don't lean in.
      const foe = this._blAirTarget, tall = foe && !foe.dead ? clamp((foe.desiredHeight || 1.8)-2,0,3) : 0;
      const up = (!ranged && (p.pos.y > .6 || this._blAirT > 0)) || this._duelLift > .4 ? 1 : 0;
      this._iAir = (this._iAir || 0)+(up-(this._iAir || 0))*(1-Math.exp(-dt*(up ? 5 : 1.4)));
      const goal = duel ? duel.camGround+(duel.camAir-duel.camGround)*this._iAir : T.fightZoom+(T.airZoom-T.fightZoom+tall*1.4)*this._iAir;
      if (k > .002 && this.cameraZoom > goal) {
        // Shorten and lower the finished orbit. Wheel, pinch and pitch stay the player's.
        const d = this._desiredCam, y0 = p.pos.y+(this._camTerrY || 0), full = this.cameraZoom;
        const near = 1-(1-goal/full)*k, x = d.x-p.pos.x, z = d.z-p.pos.z, y = d.y-y0;
        const drop = 1-k*(1-.45*this._iAir)*clamp(((this.cameraPitch ?? .645)-T.fightPitch)*1.35,0,.42), out = 1+(1-drop)*.3;
        d.x = p.pos.x+x*near*out; d.z = p.pos.z+z*near*out; d.y = y0+y*near*drop;
      }
      frameFight(this,dt,fight && !story(this) && !p.dead && !this.isAnyModalOpen);
      return orig.cameraRig.apply(this,arguments);
    }
  });
  // Slide the shot towards the enemies in the fight, so a long dash or a retreat keeps them on screen.
  const _look = new THREE.Vector3();
  function frameFight(g, dt, on) {
    const p = g.player, o = g._iPan || (g._iPan = { x:0, z:0 });
    if (g._camLookTarget && g._camLookTarget !== _look) { o.x = o.z = 0; return; }
    let x = 0, z = 0, w = 0;
    if (on) for (const m of g.monsters) {
      if (m.dead && !m._body) continue;
      const dx = m.pos.x-p.pos.x, dz = m.pos.z-p.pos.z, d = Math.hypot(dx,dz);
      if (d > 19 || !(m._iAt > performance.now()-3500)) continue;
      const k = m === g._blAirTarget ? 2 : 1; x += dx*k; z += dz*k; w += k;
    }
    const f = g._iFocus;
    if (w) { x *= .42/w; z *= .42/w; }
    if (f && on && f.until > performance.now()) { x = (f.x-p.pos.x)*.5; z = (f.z-p.pos.z)*.5; w = w || 1; }
    const l = Math.hypot(x,z), cap = f && f.until > performance.now() ? 7 : 5-2.4*(g._iAir || 0);
    if (l > cap) { x *= cap/l; z *= cap/l; }
    const s = 1-Math.exp(-dt*(w ? 3.2 : 1.8));
    o.x += (x-o.x)*s; o.z += (z-o.z)*s;
    if (!w && Math.hypot(o.x,o.z) < .02) { o.x = o.z = 0; if (g._camLookTarget === _look) { g._camLookTarget = null; g._camLookBlend = 0; } return; }
    if (!w && !o.x && !o.z) return;
    const sb = clamp(g._superCamBlend || 0,0,1), q0 = g.cameraPitch ?? .645, q = q0+((g._superCamPitch ?? q0)-q0)*sb;
    g._desiredCam.x += o.x; g._desiredCam.z += o.z;
    _look.set(p.pos.x+o.x,p.pos.y+1.3+(g._camTerrY || 0)+Math.max(0,.5-q-(g._camLift || 0))*9*Math.min(1,(g._camBoomK || 1)*1.15)+(g._duelLift || 0),p.pos.z+o.z);
    g._camLookTarget = _look; g._camLookBlend = 1;
  }
  function dropBody(g, m) {
    m._body = null;
    unpose(m); if (m._ik) m._ik.live = false;
    if (m.glbNode) { m.glbNode.rotation.set(0,0,0); m.glbNode.position.set(0,0,0); }
    orig.playEntityAnim.call(g,m,'Death01',true);
  }
})();
