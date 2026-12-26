/* =============================================================================
 * Chrono-Rift — MOVE SETS: moves that belong to one hero, a move list and a
 * training ring. This file runs them and holds Vanguard's set. The other three
 * sets are in mmo_moveset2.js. Every hero has the same six inputs ("roles").
 *
 *  The guard button doubles as a modifier, so no new keys are needed:
 *    guard + F ............. COME AT ME      a taunt; pays style if nobody stops it
 *    attack, attack, wait, attack . DAYBREAK the string ends in a wide three-cut finish
 *    direction + dodge in the air . SKY STEP an air dash, once per jump (enemy step refills it)
 *    guard in the air ...... SUNWHEEL        a spinning blade that keeps everyone aloft
 *    tap attack after a Lunge ... THOUSAND DAWNS  a flurry of thrusts
 *    hold guard, attack .... RETRIBUTION     blocks and time fill three stages, the blow spends them
 *
 *  A move is an "act": a pose track (clip + time, so existing clips are played
 *  the way the move needs them) and a list of timed beats. The same act runs for
 *  the local hero with damage, and for a partner without it. Dodging cancels an
 *  act; other inputs wait for its recovery.
 *
 *  Unlocks: hero level, or medals from the Combat Challenges, whichever is first.
 *  ?moves=off disables it. Tuning: window.CR_MOVESET.T
 * ============================================================================= */
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('moves') === 'off') return;
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || !window.CR_BREAK || !window.CR_IMPACT) return;
  const GP = ChronoRiftCoOpGame.prototype;

  const T = {
    delayFrom: .5, delayTo: 1.35, shotFrom: .62, shotTo: 1.6,          // Daybreak: seconds after the second cut
    mash: 2, mashFor: .6, mashGap: .3,    // Thousand Dawns: taps after a Lunge, and the longest gap between them
    tiers: [.45, 1.05, 1.75], keep: .75, blockGain: .5,   // Retribution
    stepDist: 5.4, stepTime: .2, stepHome: 8,
    wheelNear: 6, tauntPts: 55, tauntCd: 3
  };
  const stats = { did: {}, cancelled: 0 };

  // in: tokens, drawn as keys on desktop and as button names on touch
  const COMMON = [
    { id: 'mv_lunge', at: 'Ground', name: 'Lunge', in: ['W', '+', 'atk'], text: 'Dash into a foe ahead.', how: 'Stand a few steps away, aim at a foe, hold forward and attack.' },
    { id: 'mv_rise', at: 'Ground', name: 'Launch', in: ['S', '+', 'atk'], text: 'Throw a foe into the air.', how: 'Stand close, hold back and attack.' },
    { id: 'mv_break', at: 'Ground', name: 'Breaker', in: ['F'], text: 'Slam foes down. In the air you dive with it.', how: 'Works best on a foe that is already in the air.' }
  ];
  const AIRBORNE = [
    { id: 'pass', at: 'Air', name: 'Cut Through', in: ['W', '+', 'atk', 'air'], text: 'Slice past a foe in the air and come out behind it.', how: 'Launch a foe first. Then hold forward and attack.' },
    { id: 'lift', at: 'Air', name: 'Rise Together', in: ['S', '+', 'atk', 'air'], text: 'Carry the foe higher and start the air string again.', how: 'Launch a foe first. Then hold back and attack. Twice per jump.' },
    { id: 'hop', at: 'Air', name: 'Enemy Step', in: ['dodge', 'near'], text: 'Jump off a foe in the air. Your air string starts again.', how: 'Launch a foe first. Dodge right beside it.' }
  ];
  const HOP = AIRBORNE[2];
  const SET = {
    vanguard: [
      { id: 'ms_taunt', role: 'taunt', at: 'Special', name: 'Come at Me', in: ['guard', '+', 'F'], lv: 3, text: 'Drop your guard and dare them. Style rises and foes rush you, if nobody hits you first.', how: 'Hold guard, then press the Breaker button. Pick a safe second.' },
      { id: 'ms_delay', role: 'delay', at: 'Ground', name: 'Daybreak', in: ['atk', 'atk', 'wait', 'atk'], lv: 4, text: 'Pause before the third blow for a wide finish that throws a whole pack.', how: 'Two attacks, wait for the glint on your blade, then attack.' },
      { id: 'ms_step', role: 'step', at: 'Air', name: 'Sky Step', in: ['dir', '+', 'dodge', 'air'], lv: 6, text: 'Dash through the air, straight to a foe if one is that way. Nothing hits you on the way.', how: 'Jump or launch, hold a direction and dodge. Once per jump. Enemy Step refills it.' },
      { id: 'ms_wheel', role: 'wheel', at: 'Air', name: 'Sunwheel', in: ['guard', 'air'], lv: 10, md: 2, text: 'Spin with your blade out. Every foe around you stays in the air with you.', how: 'Launch a foe, follow it up and press guard. Once per jump.' },
      { id: 'ms_flurry', role: 'flurry', at: 'Ground', name: 'Thousand Dawns', in: ['W', '+', 'atk', 'mash'], lv: 14, md: 5, text: 'A storm of thrusts out of a Lunge. The last one sends them flying.', how: 'Lunge at a foe, then tap attack as fast as you can.' },
      { id: 'ms_release', role: 'release', at: 'Special', name: 'Retribution', in: ['hold', '+', 'atk'], lv: 18, md: 9, text: 'Your shield stores force while you guard. Three stages. Blocks fill it faster and a Perfect Guard gives two at once.', how: 'Hold guard until it flashes, then attack while you still hold it.' }
    ]
  };
  const BY = {}; [COMMON, AIRBORNE, ...Object.values(SET)].forEach((l) => l.forEach((m) => { BY[m.id] = m; }));
  window.CR_MOVESET = { T, SET, stats, revision: 3 };

  // ring and spark colours per hero; the blade colours come from mmo_slashfx.js
  const TINT = { vanguard: [0xf3c86b, 0xfff3cf, 0x1f9dff], berserker: [0xff7a4a, 0xffe2c4, 0xff2a12], ranger: [0x5fe0a2, 0xeafff2, 0x18d68c], arcanist: [0xb48cff, 0xf1e8ff, 0x9145ff] };
  const tint = (e) => TINT[e && e.classId] || TINT.vanguard;
  const inks = (e) => (window.CR_SLASHFX && CR_SLASHFX.LOOK[e.classId]) || {};
  const SHOOTS = { ranger: 1, arcanist: 1 };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const _v = new THREE.Vector3();
  const fwdOf = (e) => new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const high = (m) => (m.cc && m.cc.st === 1 ? m.cc.y : 0);
  const real = (m) => m && !m.dead && m.hp > 0;

  /* ---- the body behind the blow ---------------------------------------------------------------
   * Small corrections on top of the clip: hips, chest, arms and planted feet.
   * h: hips [side, up, ahead] in metres   p: pelvis [yaw, pitch, roll]   c: chest [yaw, pitch, roll]
   * l r: upper arms [swing, lift]         a b: left and right foot [side, up, ahead] in metres
   * A cue is written around its contact (time 0) or on the clock of an act. Nothing here is allocated per frame.
   */
  const PART = { h: 0, p: 3, c: 6, l: 9, r: 11, a: 13, b: 16 }, NC = 19, TURN = [0, 3, 5, 6, 8];   // the channels that mirror
  const cue = (keys, o) => {
    const k = new Float32Array(keys.length * (NC + 1));
    keys.forEach((q, i) => { k[i * (NC + 1)] = q[0]; const v = q[1] || {}; for (const n in v) v[n].forEach((x, j) => { k[i * (NC + 1) + 1 + PART[n] + j] = x; }); });
    return Object.assign({ k, n: keys.length, end: keys[keys.length - 1][0] }, o);
  };
  const CUES = {
    v_cut: cue([[-.16, { p: [-.12], c: [-.1] }], [0, { h: [0, -.03, 0], p: [.08], c: [.08, .05], b: [0, 0, .04] }], [.05, { h: [0, -.07, .03], p: [.12], c: [.14, .1], b: [0, 0, .06] }], [.2, { h: [0, -.04, .02], c: [.08, .05], b: [0, 0, .04] }], [.34]], { still: 1 }),
    v_end: cue([[-.12, { p: [-.12], c: [-.12] }], [0, { h: [0, -.08, .02], c: [.06, .06], a: [.06, -.16, 0] }], [.06, { h: [0, -.2, .04], p: [.06], c: [.1, .14], a: [.22, -.4, -.06], b: [-.04, 0, .12] }], [.24, { h: [0, -.18, .04], c: [.06, .12], a: [.22, -.4, -.06], b: [-.04, 0, .12] }], [.4]], { still: 1 }),
    v_slam: cue([[-.22], [-.08, { h: [0, .03, -.02], c: [0, -.08] }], [0, { h: [0, -.03, .03], c: [0, .08], b: [0, 0, .06] }], [.05, { h: [0, -.1, .06], c: [-.06, .14], l: [-.9, 0], b: [0, 0, .1] }], [.3, { h: [0, -.08, .05], c: [-.06, .12], l: [-1, 0], b: [0, 0, .1] }], [.55]], { clip: 'Sword_Attack', rate: 1.45, slow: [.06, .3, .32] }),
    v_land: cue([[0, { h: [0, -.08, 0] }], [.055, { h: [0, -.25, .04], c: [-.28, .2], l: [-.75, 0], r: [.45, 0], a: [.04, 0, .15], b: [-.05, 0, -.16] }], [.24, { h: [0, -.19, .03], c: [-.24, .14], l: [-.7, 0], r: [.4, 0], a: [.04, 0, .15], b: [-.05, 0, -.16] }], [.5]], { still: 1 }),
    b_cut: cue([[-.2], [-.08, { p: [.3, 0], c: [-.34, 0], l: [.3, 0] }], [0, { h: [0, -.04, .02], p: [.28], c: [-.04, .04], l: [.5, 0] }], [.06, { h: [0, -.09, .04], p: [.2], c: [.2, .11], l: [.6, 0], b: [0, 0, .06] }], [.2, { h: [0, -.05, .02], p: [.08], c: [.12, .06], l: [.35, 0], b: [0, 0, .04] }], [.36]], { still: 1 }),
    b_end: cue([[-.18], [-.07, { p: [.32], c: [-.34] }], [0, { h: [0, -.08, .03], p: [.26], c: [-.02, .06], l: [.5, 0], a: [.06, -.16, 0] }], [.06, { h: [0, -.22, .06], p: [.16], c: [.2, .18], l: [.6, 0], a: [.24, -.4, -.08], b: [-.05, 0, .14] }], [.24, { h: [0, -.18, .05], p: [.08], c: [.12, .14], l: [.4, 0], a: [.24, -.4, -.08], b: [-.05, 0, .14] }], [.42]], { still: 1 }),
    b_land: cue([[0, { h: [0, -.08, 0] }], [.055, { h: [0, -.27, .05], c: [.15, .28], l: [.5, 0], r: [-.2, 0], a: [.08, 0, .14], b: [-.08, 0, -.14] }], [.22, { h: [0, -.2, .04], c: [.1, .2], l: [.4, 0], a: [.08, 0, .14], b: [-.08, 0, -.14] }], [.48]], { still: 1 }),
    r_land: cue([[0, { h: [0, -.06, 0], c: [-.2, 0] }], [.06, { h: [0, -.23, .02], c: [-.32, .16], l: [-.3, 0], a: [0, 0, .12], b: [-.03, .05, -.2] }], [.22, { h: [0, -.16, .01], c: [-.26, .1], l: [-.25, 0], a: [0, 0, .12], b: [-.03, .04, -.2] }], [.48]], { still: 1 }),
    a_land: cue([[0, { h: [0, -.04, 0] }], [.08, { h: [0, -.15, 0], c: [0, .1], a: [0, 0, .08], b: [0, .03, -.16] }], [.24, { h: [0, -.1, 0], c: [0, .05], a: [0, 0, .08], b: [0, .02, -.16] }], [.54]], { still: 1 })
  };
  // Hanging in an air fight between two blows: one knee up, the other leg long, eyes down on the foe.
  const HANG = CUES.hang = cue([[0], [.14, { h: [0, .02, 0], c: [-.1, .14], l: [-.3, 0], a: [.02, .3, .2], b: [-.02, .02, -.16] }], [.7, { c: [-.08, .12], l: [-.25, 0], a: [.02, .25, .18], b: [-.02, .03, -.2] }], [60, { c: [-.08, .12], l: [-.25, 0], a: [.02, .25, .18], b: [-.02, .03, -.2] }]]);
  const LAND = { vanguard: CUES.v_land, berserker: CUES.b_land, ranger: CUES.r_land, arcanist: CUES.a_land };
  const RIG = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'upperarm_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
  const qn = () => new THREE.Quaternion(), vn = () => new THREE.Vector3();
  const _root = qn(), _w = qn(), _d = qn(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _t = qn(), _p0 = qn(), _p1 = qn(), _th = qn(), _ca = qn(), _fo = qn();
  const _hip = vn(), _h0 = vn(), _k0 = vn(), _f0 = vn(), _h1 = vn(), _k1 = vn(), _f1 = vn(), _x = vn(), _y = vn();
  function bodyOf(ent) {
    const n = ent.glbNode, B = ent._mb;
    if (!n) return null;
    if (B && B.node === n) return B.bones ? B : null;
    const bones = RIG.map((k) => n.getObjectByName(k));
    return (ent._mb = { node: n, bones: bones.every(Boolean) ? bones : null, base: RIG.map(qn), hip: vn(), on: false, cur: new Float32Array(NC), from: new Float32Array(NC),
      cue: null, act: null, t: 0, age: 1, side: 1, busy: false, up: false, hot: 0, x: 0, z: 0 }).bones ? ent._mb : null;
  }
  function unbody(ent) {
    const B = ent && ent._mb; if (!B || !B.on) return;
    B.on = false; if (B.node !== ent.glbNode) return;
    for (let i = 0; i < RIG.length; i++) B.bones[i].quaternion.copy(B.base[i]);
    B.bones[0].position.copy(B.hip);
  }
  // turn a bone about the hero's own axes, whatever its parent does
  const turn = (bone, parent, yaw, pitch, roll) => { if (!yaw && !pitch && !roll) return; _d.setFromEuler(_e.set(pitch, yaw, roll)); bone.quaternion.premultiply(parent).premultiply(_d).premultiply(_t.copy(parent).conjugate()); };
  function leg(B, o, foot, sc, ground) {
    const T_ = B.bones[o], C = B.bones[o + 1], F = B.bones[o + 2], cur = B.cur;
    _th.copy(_p0).multiply(T_.quaternion); _ca.copy(_th).multiply(C.quaternion); _fo.copy(_ca).multiply(F.quaternion);
    _h0.copy(T_.position).multiplyScalar(sc).applyQuaternion(_p0);
    _k0.copy(C.position).multiplyScalar(sc).applyQuaternion(_th).add(_h0);
    _f0.copy(F.position).multiplyScalar(sc).applyQuaternion(_ca).add(_k0);
    _h1.copy(T_.position).multiplyScalar(sc).applyQuaternion(_p1).add(_hip);
    _f1.set(_f0.x + cur[foot], _f0.y + cur[foot + 1], _f0.z + cur[foot + 2]);
    if (ground != null) _f1.y = Math.max(_f1.y, Math.min(_f0.y, ground));
    const a = C.position.length() * sc, b = F.position.length() * sc;
    _x.subVectors(_f1, _h1); let l = _x.length(); if (l < 1e-4) return; _x.divideScalar(l); l = clamp(l, Math.abs(a - b) + .02, (a + b) * .998); _f1.copy(_h1).addScaledVector(_x, l);
    _y.subVectors(_k0, _h0); _y.addScaledVector(_x, -_y.dot(_x)); if (_y.lengthSq() < 1e-6) { _y.set(0, 0, 1); _y.addScaledVector(_x, -_y.dot(_x)); } _y.normalize();
    const c = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1);
    _k1.copy(_h1).addScaledVector(_x, a * c).addScaledVector(_y, a * Math.sqrt(1 - c * c));
    _d.setFromUnitVectors(_x.subVectors(_k0, _h0).normalize(), _y.subVectors(_k1, _h1).normalize()); _th.premultiply(_d);
    _d.setFromUnitVectors(_x.subVectors(_f0, _k0).normalize(), _y.subVectors(_f1, _k1).normalize()); _ca.premultiply(_d);
    T_.quaternion.copy(_t.copy(_p1).conjugate()).multiply(_th);
    C.quaternion.copy(_t.copy(_th).conjugate()).multiply(_ca);
    F.quaternion.copy(_t.copy(_ca).conjugate()).multiply(_fo);                 // the sole keeps its angle to the ground
  }
  function body(B, ent) {
    const b = B.bones, c = B.cur;
    for (let i = 0; i < RIG.length; i++) B.base[i].copy(b[i].quaternion);
    B.hip.copy(b[0].position); B.on = true;
    let sc = 1; _root.identity(); for (let p = b[0].parent; p && p !== B.node; p = p.parent) { _root.premultiply(p.quaternion); sc *= p.scale.x; }
    _p0.copy(_root).multiply(b[0].quaternion);
    _x.copy(B.hip).multiplyScalar(sc).applyQuaternion(_root); const high0 = _x.y;
    _hip.set(c[0], Math.max(c[1], Math.min(0, .42 - high0)), c[2]);
    // arms first: their parents are still where the clip put them
    _w.copy(_p0); for (let i = 1; i < 4; i++) _w.multiply(b[i].quaternion);
    if (c[9] || c[10]) { _p1.copy(_w).multiply(b[6].parent.quaternion); turn(b[6], _p1, 0, c[9], c[10]); }
    if (c[11] || c[12]) { _p1.copy(_w).multiply(b[7].parent.quaternion); turn(b[7], _p1, 0, c[11], c[12]); }
    _w.copy(_p0);                                                              // chest over three joints, the head stays on the foe
    for (let i = 1; i < 6; i++) { _th.copy(_w); _w.multiply(b[i].quaternion); const k = i < 4 ? 1 / 3 : -.32; turn(b[i], _th, c[6] * k, c[7] * k, c[8] * k); }
    turn(b[0], _root, c[3], c[4], c[5]); _p1.copy(_root).multiply(b[0].quaternion);
    _x.copy(_hip).applyQuaternion(_t.copy(_root).conjugate()).divideScalar(sc); b[0].position.add(_x);
    const ground = (ent.pos.y || 0) < .1 ? .09 - high0 : null;
    leg(B, 8, 13, sc, ground); leg(B, 11, 16, sc, ground);
  }

  /* ---- acts -------------------------------------------------------------------------------
   * pose:  [time, clip, clip time]   beats: [time, function(game, act)]
   * free:  from here another attack, skill, jump or guard may take over
   */
  const ACTS = {
    ms_taunt: {
      dur: 1.12, free: .84,
      pose: [[0, 'Sword_Block', 0], [.2, 'Sword_Block', .3], [.66, 'Sword_Block', .5], [.82, 'Sword_Block', .8], [1.12, 'Sword_Block', 1.12]],
      beats: [
        [.16, (g, a) => { if (a.local && g.audio && g.audio.playSwing) g.audio.playSwing(false); }],
        [.78, (g, a) => g.msTauntPay(a)]
      ]
    },
    ms_delay: {
      dur: 1.3, free: .98,
      // the edge is in front of her on .2, .46 and .8, when the cuts land
      pose: [[0, 'Sword_Heavy_Combo', .1], [.13, 'Sword_Heavy_Combo', .4], [.2, 'Sword_Heavy_Combo', .49], [.27, 'Sword_Heavy_Combo', .6], [.37, 'Sword_Heavy_Combo', 1.0], [.46, 'Sword_Heavy_Combo', 1.135], [.54, 'Sword_Heavy_Combo', 1.24],
        [.56, 'Sword_Attack', .24], [.7, 'Sword_Attack', .33], [.8, 'Sword_Attack', .455], [.86, 'Sword_Attack', .54], [1.12, 'Sword_Attack', .7], [1.3, 'Sword_Attack', .84]],
      body: cue([[0], [.14, { p: [-.12], c: [-.12] }], [.2, { h: [0, -.03, 0], p: [.08], c: [.08, .05] }], [.28, { h: [0, -.06, .02], c: [.12, .08] }], [.4, { p: [.12], c: [.12] }], [.46, { h: [0, -.03, 0], p: [-.06], c: [-.1, .05] }],
        [.66, { h: [0, .04, -.03], c: [0, -.12] }], [.8, { h: [0, -.03, .04], c: [0, .08], b: [0, 0, .08] }], [.86, { h: [0, -.11, .06], c: [-.06, .16], l: [-.9, 0], b: [0, 0, .12] }], [1.1, { h: [0, -.09, .05], c: [-.06, .13], l: [-1, 0], b: [0, 0, .12] }], [1.3]]),
      beats: [
        [.2, (g, a) => { g.msArc(a, { tilt: .22, r: 2.9, sweep: 5, dir: 1 }); g.msHit(a, { r: 3.9, dot: -.35, dmg: .8, pin: 1.75, stun: .7 }); g.msForward(a, .7); }],
        [.46, (g, a) => { g.msArc(a, { tilt: -.3, r: 3.1, sweep: 5, dir: -1 }); g.msHit(a, { r: 4.1, dot: -.35, dmg: .8, pin: 1.75, stun: .7 }); g.msForward(a, .7); }],
        [.8, (g, a) => {
          g.msArc(a, { tilt: 1.3, r: 3.5, sweep: 3.6, dir: 1, width: .6, life: .7 });
          g.msArc(a, { tilt: .1, y: .55, r: 4.2, sweep: 3.4, dir: 1, width: .4, life: .55, at: .04 });
          g.msHit(a, { r: 5, dot: -.1, dmg: 2.3, heavy: true, hurl: 8.4, kb: 26, bowl: .6, stun: .8, did: 1 });
          g.msLand(a, 2.2, 1);
        }]
      ]
    },
    ms_step: {
      dur: .32, free: .17, air: true, step: { dist: T.stepDist, time: T.stepTime, home: T.stepHome },
      pose: [[0, 'Sword_Dash', .4], [.2, 'Sword_Dash', .62], [.32, 'Sword_Dash', .9]],
      beats: []
    },
    ms_wheel: {
      dur: .92, free: .8, air: true, spin: [.06, .74, 3], lean: .2, near: T.wheelNear, tick: (g, a, d) => g.msWheelHold(a, d),
      pose: [[0, 'Sword_Heavy_Combo', 1.7], [.08, 'Sword_Heavy_Combo', 1.92], [.74, 'Sword_Heavy_Combo', 2.02], [.92, 'Sword_Heavy_Combo', 2.3]],
      beats: [.12, .24, .36, .48, .6].map((t, i) => [t, (g, a) => {
        g.msArc(a, { yaw: a.ent.yaw + i * 2.4, tilt: i % 2 ? -.16 : .16, r: 2.9 + i * .08, sweep: 5.6, dir: 1, width: .42, life: .34 });
        g.msHit(a, { r: 3.7, dot: -2, air: 2.6, dmg: .5, did: i === 0 ? 1 : 0 });
      }]).concat([[.74, (g, a) => {
        g.msArc(a, { tilt: .08, r: 3.5, sweep: 6, dir: 1, width: .6, life: .6 });
        g.msHit(a, { r: 4.2, dot: -2, air: 2.8, dmg: .9, heavy: true, pop: 7.6 });
        if (a.local) { a.ent.vy = 5.4; g.msHang(1); }
      }]])
    },
    ms_flurry: {
      dur: 1.22, free: .98,
      pose: [[0, 'Sword_Heavy_Combo', 1.72]].concat(...[0, 1, 2, 3, 4, 5, 6].map((i) => [[.045 + i * .09, 'Sword_Heavy_Combo', 1.83 + (i % 2) * .03], [.09 + i * .09, 'Sword_Heavy_Combo', 1.73]]),
        [[.78, 'Sword_Heavy_Combo', 1.58], [.86, 'Sword_Heavy_Combo', 1.84], [1.0, 'Sword_Heavy_Combo', 1.87], [1.22, 'Sword_Heavy_Combo', 1.95]]),
      beats: [0, 1, 2, 3, 4, 5, 6].map((i) => [.05 + i * .09, (g, a) => {
        g.msThrust(a, i);
        g.msHit(a, { r: 4.4, dot: .55, dmg: .34, pin: 1.95, stun: .5, did: i === 2 ? 1 : 0 });
        if (a.local && g.audio && g.audio.playSample) g.audio.playSample('sfx_swipe', 1.5 + i * .07, .1);
      }]).concat([[.86, (g, a) => {
        for (let k = 0; k < 3; k++) g.msThrust(a, k * 3, 6.2, .13);
        g.msHit(a, { r: 5.6, dot: .5, dmg: 1.5, heavy: true, hurl: 6.6, kb: 30, bowl: .6, stun: .8 });
        g.msLand(a, 1.2, .8); g.msForward(a, 1.1);
      }]])
    },
    ms_release: {
      dur: .92, free: .62,
      pose: [[0, 'Sword_Attack', .2], [.13, 'Sword_Attack', .34], [.21, 'Sword_Attack', .47], [.27, 'Sword_Attack', .58], [.6, 'Sword_Attack', .74], [.92, 'Sword_Attack', 1.1]],
      body: cue([[0], [.12, { h: [0, .03, -.02], c: [0, -.1] }], [.2, { h: [0, -.03, .04], c: [0, .08], b: [0, 0, .08] }], [.26, { h: [0, -.11, .06], c: [-.06, .16], l: [-.9, 0], b: [0, 0, .12] }], [.6, { h: [0, -.08, .05], c: [-.06, .12], l: [-1, 0], b: [0, 0, .12] }], [.92]]),
      beats: [[.2, (g, a) => g.msReleaseHit(a)]]
    }
  };

  Object.assign(window.CR_MOVESET, { ACTS, CUES, cue, add(cls, list, acts) { SET[cls] = list; list.forEach((m) => { BY[m.id] = m; }); Object.assign(ACTS, acts); }, tint, fwdOf, flat, high, real, clamp });


  const orig = {};
  ['initMMOWorld', 'updateMMOWorld', 'useSkill', 'triggerInteract', 'dodgeRoll', 'jump', 'startBlock', 'perfectParry', 'blockFx', 'dirMoveTry', 'dirMovePlay',
    'blConnect', 'blStartHit', 'playEntityAnim', 'updateEntityPose', 'damagePlayer', 'applyDamageToMonster', 'vfxLight', 'chalEnd', 'openChallenges'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    // ---- what this hero knows ----------------------------------------------------------------
    msList() { return SET[this.player && this.player.classId] || []; },
    msMedals() { const C = this.chal && this.chal(); return C ? Object.values(C.medal).reduce((a, v) => a + (v || 0), 0) : 0; },
    msMove(role) { const m = this.msList().find((x) => x.role === role); return m && this.msKnows(m.id) ? m.id : null; },
    msKnows(id) {
      const m = BY[id], p = this.player;
      if (!m || !p || !this.msList().includes(m)) return false;
      if (this._chal && this._chal.c.train) return true;                 // try before you earn it
      return this.msOwned(m);
    },
    msOwned(m) { return !m.lv || (this.player.level || 1) >= m.lv || (m.md > 0 && this.msMedals() >= m.md); },
    msReady(allowAir) {
      const p = this.player;
      return !this._cvLock && !this.blBlocked() && !this._iPass && (allowAir || p.grounded) && !(this._superCamBlend > .5);
    },

    // ---- running an act ----------------------------------------------------------------------
    msStart(id, ent, local, tier) {
      const def = ACTS[id]; if (!def) return null;
      if (ent._ms) this.msStop(ent._ms, true);
      const a = ent._ms = { id, role: BY[id].role, def, ent, local, tier: tier || 0, t: 0, beat: 0, seg: 0, clip: null, dur: def.dur, free: def.free };
      (this._msActs || (this._msActs = [])).push(a);
      if (!local) { if (def.start) def.start(this, a); return a; }
      a.foe = this._msMark || null; this._msMark = null; a.yaw = ent.yaw;
      unbody(ent);
      const v = this._blRise;                                            // give the skeleton back to the clips
      if (v && v.applied && v.rig) { v.applied = false; for (const c of v.rig) c.bone.quaternion.copy(c.base); v.rig[0].bone.position.copy(v.hip); }
      this._blRise = this._blStrike = this._blQueued = this._blApproach = this._blChase = this._blLink = this._blBuffer = null;
      if (this._blVault || this._blDraw) { this._blDraw = null; if (this.blStopVault) this.blStopVault(); }
      if (this._blLift && this.blEndLift) this.blEndLift();
      if (this._blocking) this.endBlock(true);
      if (this._combat) this._combat.buffer = null;
      this._msDelayAt = null; this._msLunge = null; this._msWant = null;
      ent._swingUntil = 0; if (def.start) def.start(this, a); ent.attackTimer = a.dur;
      ent._saUntil = Math.max(ent._saUntil || 0, performance.now() + a.dur * 1000);
      if (a.role !== 'taunt') this._blFightAt = performance.now();
      if (this.styleNoteCast && a.role !== 'step' && a.role !== 'taunt') this.styleNoteCast(id);
      if (this.broadcastCombatAction) this.broadcastCombatAction(id + (tier ? ':' + tier : ''));
      return a;
    },
    msStop(a, cut) {
      const e = a.ent;
      if (e._ms === a) e._ms = null;
      const i = this._msActs.indexOf(a); if (i >= 0) this._msActs.splice(i, 1);
      if (e.glbNode && (a.def.spin || a.def.lean || a.def.flip)) { e.glbNode.rotation.x = 0; e.glbNode.rotation.y = 0; if (a.root) e.glbNode.position.copy(a.root); }
      if (a.def.stop) a.def.stop(this, a, cut);
      if (a.act) a.act.paused = false;
      if (!a.local) return;
      e.attackTimer = 0;
      if (cut) { stats.cancelled++; return; }
      if (!e.dead && !this._roll) this.playEntityAnim(e, e.grounded ? this.getEntityIdleAnim(e) : (e.actions && e.actions.Jump_Loop ? 'Jump_Loop' : this.getEntityIdleAnim(e)), true);
    },
    msFree(a) { return !a || a.t >= a.free; },

    msTick(dt) {
      const L = this._msActs; if (!L) return;
      for (let i = L.length - 1; i >= 0; i--) {
        const a = L[i], e = a.ent;
        if (e.dead || !this.isInWorld || (a.local && (e !== this.player || this.cutsceneActive || this._cvLock || this._roll || (e._flinchT || 0) > 0 || this._guardBrokenT > 0))) { this.msStop(a, true); continue; }
        const d = a.local ? dt * (this._iPace == null ? 1 : this._iPace) : dt;
        a.t += d;
        // a diving move waits in its fall until the ground arrives
        if (a.def.fall && !a.down) {
          a.air = (a.air || 0) + d;
          if (a.air > .1 && (e.pos.y < .12 || (a.local && e.grounded)) || a.air > 1.8) { a.down = true; a.t = a.def.fall; } else a.t = Math.min(a.t, a.def.fall - .001);
        }
        if (a.local) {
          e.attackTimer = Math.max(.1, a.dur - a.t);
          // An attack normally turns the hero to the mouse every frame. A move stays on its foe.
          if (!a.def.air) {
            if (a.foe && real(a.foe) && flat(a.foe.pos, e.pos) > .5) {
              const w = Math.atan2(a.foe.pos.x - e.pos.x, a.foe.pos.z - e.pos.z) - a.yaw;
              a.yaw += clamp(Math.atan2(Math.sin(w), Math.cos(w)), -9 * d, 9 * d);
            }
            e.yaw = a.yaw; if (e.meshRoot) e.meshRoot.rotation.y = a.yaw;
          }
          if (a.move) this.msStepMove(a, d);
        }
        if (a.def.tick) a.def.tick(this, a, d);
        if (e._ms !== a) continue;
        while (a.beat < a.def.beats.length && a.t >= a.def.beats[a.beat][0]) { a.def.beats[a.beat++][1](this, a); if (e._ms !== a) break; }
        if (e._ms !== a) continue;
        const w = this._msWant;
        if (a.local && w != null && a.t >= a.free) {
          this.msStop(a, true); this._msWant = null; e.cooldowns[1] = Math.min(e.cooldowns[1] || 0, .02);
          this._msPass = true; try { this.useSkill(w); } finally { this._msPass = false; }
          continue;
        }
        if (a.t >= a.dur) this.msStop(a);
      }
    },

    // the pose track: clip times are written by hand, the mixer only blends
    msPose(a) {
      const P = a.def.pose; let i = 0;
      while (i < P.length - 1 && a.t >= P[i + 1][0]) i++;
      const k = P[i], n = P[i + 1], e = a.ent;
      if (!e.actions || !e.actions[k[1]]) return;
      if (a.clip !== k[1]) { a.clip = k[1]; this._msAnim = true; try { this.playEntityAnim(e, k[1], true); } finally { this._msAnim = false; } a.act = e.actions[k[1]]; }
      let t = k[2];
      if (n && n[1] === k[1]) t += (n[2] - k[2]) * clamp((a.t - k[0]) / (n[0] - k[0]), 0, 1);
      a.act.paused = true; a.act.time = Math.min(t, a.act.getClip().duration - .001);
    },
    // ---- the body layer: started on a blow, blended from wherever it was ---------------------------
    msBody(ent, c, t, side, act) {
      const B = c && ent && bodyOf(ent); if (!B) return;
      B.cue = c; B.act = act || null; B.t = t || 0; B.side = side || 1; B.age = 0; B.busy = true; B.from.set(B.cur);
    },
    msBodyTick(ent, dt) {
      const a = ent._ms, me = ent === this.player; let B = ent._mb;
      if (a && a.def.body && !(B && B.act === a)) { this.msBody(ent, a.def.body, a.t, 1, a); B = ent._mb; }
      if (!me && !a && !(B && B.busy)) return;                                 // idle partners cost nothing
      if (!(B = bodyOf(ent)) || !(dt > 0)) return;
      const p = this.player, y = ent.pos.y || 0, off = ent.dead || this._cvLock || this.cutsceneActive || ent._mount || ent._swim || (me && (this._roll || this._blVault)) || (!me && flat(ent.pos, p.pos) > 25);
      const v = Math.hypot(ent.pos.x - B.x, ent.pos.z - B.z) / dt; B.x = ent.pos.x; B.z = ent.pos.z;
      const d = me && this._iPace != null ? dt * this._iPace : dt;
      // coming down from an air fight: every hero lands in a stance of their own
      if (y > .45) { B.up = true; if ((a && a.def.air) || (me && this._blAirT > 0)) B.hot = .9; } else if (B.up && y < .07) {
        B.up = false; if (B.hot > 0 && !off && !(a && a.def.fall) && !(me && this._blRise && this._blRise.weight > .4)) this.msBody(ent, LAND[ent.classId], 0, 1);
        B.hot = 0;
      }
      if (B.hot > 0) B.hot -= dt;
      if (me) {
        const hang = !off && !a && y > .7 && !ent.grounded && this._blAirT > .05 && !this._blStrike && !(this._blRise && this._blRise.weight > .3);
        if (hang && !B.cue) this.msBody(ent, HANG, 0, 1); else if (!hang && B.cue === HANG) B.cue = null;
      }
      const c = B.cue, cur = B.cur;
      if (!B.busy) return;
      let live = false;
      if (c && !off && !(B.act && B.act !== a)) {
        B.t = B.act ? a.t : B.t + d; B.age += d;
        const k = c.k, w = NC + 1, t = B.t; let i = 0; while (i < c.n - 2 && t >= k[(i + 1) * w]) i++;
        const o = i * w, n = Math.min(c.n - 1, i + 1) * w; let u = clamp((t - k[o]) / Math.max(1e-4, k[n] - k[o]), 0, 1); u *= u * (3 - 2 * u);
        const b = Math.min(1, B.age / .06), m = c.still && !B.act ? 1 - clamp((v - 3) / 3, 0, 1) : 1;
        for (let j = 0; j < NC; j++) { let x = (k[o + 1 + j] + (k[n + 1 + j] - k[o + 1 + j]) * u) * m; if (B.side < 0 && TURN.includes(j)) x = -x; cur[j] = B.from[j] + (x - B.from[j]) * b; }
        if (c.slow) { const A = ent.actions && ent.actions[c.clip]; if (A && ent.activeAction === A) A.setEffectiveTimeScale(c.rate * (t > c.slow[0] && t < c.slow[1] ? c.slow[2] : 1)); }
        live = t < c.end; if (!live) B.cue = null;
      } else { B.cue = null; B.act = null; const q = Math.exp(-dt * 16); for (let j = 0; j < NC; j++) cur[j] *= q; }
      let sum = 0; for (let j = 0; j < NC; j++) sum += cur[j] * cur[j];
      if (sum < 1e-6) { if (!live) { B.busy = false; cur.fill(0); } return; }
      if (!off || me) body(B, ent);
    },
    blStartHit(p, index, dmg, rise) {
      unbody(p);
      const r = orig.blStartHit.apply(this, arguments), h = this._blStrike;
      if (h && h.p === p && !h.rise && !h.beat) this.msBody(p, CUES[(p.classId === 'berserker' ? 'b_' : 'v_') + (index === 2 ? 'end' : 'cut')], -h.delay, index === 1 ? -1 : 1);
      return r;
    },
    updateEntityPose(ent, dt) {
      const a = ent && ent._ms;
      if (ent && ent._mb) unbody(ent);
      if (a && ent.glbNode) this.msPose(a);
      const r = orig.updateEntityPose.apply(this, arguments);
      if (a && ent._ms === a && ent.glbNode) {
        const s = a.def.spin;
        if (s) { const u = clamp((a.t - s[0]) / (s[1] - s[0]), 0, 1); ent.glbNode.rotation.y = (u * .82 + u * (2 - u) * .18) * s[2] * Math.PI * 2; }
        if (a.def.flip) {                                                   // turn over about the hips, not the feet
          const N = ent.glbNode, x = a.def.flip(a); if (!a.root) a.root = N.position.clone();
          N.rotation.x = x; N.position.set(a.root.x, a.root.y + .95 * (1 - Math.cos(x)), a.root.z - .95 * Math.sin(x));
        }
        if (a.def.lean) ent.glbNode.rotation.x = a.def.lean * Math.sin(Math.PI * clamp(a.t / a.dur, 0, 1));
      }
      if (ent && SET[ent.classId] && ent.glbNode && !ent.typeKey) this.msBodyTick(ent, dt);
      return r;
    },
    playEntityAnim(ent, name) {
      // jump loops, idles and network poses wait until the act is over
      if (ent && ent._ms && !this._msAnim && !ent.dead && !/^(Roll|Death|Hit_)/.test(name)) return;
      return orig.playEntityAnim.apply(this, arguments);
    },

    // ---- a beat that hurts --------------------------------------------------------------------
    // o.at: centre of the blow when it is not the hero
    msHit(a, o) {
      const p = a.ent, c = o.at || p.pos, f = fwdOf(p), y0 = o.at ? (o.y || 0) : (p.pos.y || 0);
      let n = 0, far = 0;
      for (const m of [...this.monsters]) {
        if (!real(m)) continue;
        const dx = m.pos.x - c.x, dz = m.pos.z - c.z, d = Math.hypot(dx, dz) || .01, body = (m._bodyR || 0) + (m.isBoss ? 1.2 : .35);
        if (o.line) { const al = dx * f.x + dz * f.z; if (al < -.8 || al > o.r + body || Math.abs(dx * f.z - dz * f.x) > o.line + body) continue; }
        else if (d > o.r + body || (!o.at && d > 1.1 && (dx * f.x + dz * f.z) / d < o.dot)) continue;
        if (Math.abs(high(m) - y0) > (o.air || 1.9) + (m.isBoss ? 2.4 : 0)) continue;
        n++; if (d > far) far = d;
        this.msHurt(a, m, o, dx, dz, d);
      }
      if (n && !o.at && !o.line && this.fxReach && a.arcT === a.t) this.fxReach(a.arcs, Math.min(o.r, far + .2));
      if (n) this.msHitDone(a, o);
      return n;
    },
    msHitDone(a, o) {
      if (!a.local) return;
      if (o.did) this.msDid(a.id);
      this._lastCombatTime = performance.now(); if (!this._msFoe || !real(this._msFoe)) this._msFoe = this.msNearest(5);
    },
    msHurt(a, m, o, dx, dz, d) {
      const p = a.ent;
      if (a.local) {
        this._blSlot = 0; this._blSlotAt = performance.now();
        this.applyDamageToMonster(m, Math.round(this.getWeaponStats().dmg * o.dmg), !!o.heavy, p, false, null, { noKnockback: true });
      }
      if (m.dead) return;
      const fixed = m.isBoss && !m._open, air = m.cc && m.cc.st === 1;
      if (o.cc) this.ccApply(m, o.cc, Object.assign({ x: p.pos.x, z: p.pos.z }, o.opts), p);
      if (fixed || !this.isSimHost()) return;                             // the host moves the bodies, for a partner's cast too
      if (o.stun) m.stunTimer = Math.max(m.stunTimer || 0, o.stun * (m.isElite ? .4 : 1));
      if (o.pin != null && !air && m.kbVel) { const g = (o.pin - d) * (m.isElite ? 3 : 7); m.kbVel.set(dx / d * g, 0, dz / d * g); }
      if (o.hurl && !air && !m.isElite && this.ccApply(m, 'launch', {}, p) && m.cc) { m.cc.vy = o.hurl; m.cc.blRise = false; m._msThrow = .5; }
      if (o.kb && !air && m.kbVel) { const k = m.isElite ? .45 : 1; m.kbVel.set(dx / d * o.kb * k, 0, dz / d * o.kb * k); if (o.bowl && !m.isElite) m._blBowl = o.bowl; }
      if (o.pop && air && !m.cc.slam) { m.cc.vy = o.pop; m.cc.blChain = 0; m.cc.air = 0; m.cc.hold = 0; }
    },
    // foes a hero could shoot at, the marked one first, then the nearest
    msFoes(a, r, dot) {
      const p = a.ent, f = fwdOf(p), l = [];
      for (const m of this.monsters) { if (!real(m)) continue; const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d < r + (m._bodyR || 0) && (dot == null || d < 1.2 || (dx * f.x + dz * f.z) / d > dot)) l.push([m === a.foe ? d - 3 : d, m]); }
      return l.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    },
    // a bolt that follows its foe and hurts it on arrival
    msShoot(a, m, o) {
      const p = a.ent, L = inks(p), f = fwdOf(p), at = o.from || new THREE.Vector3(p.pos.x + f.x * .5, (p.pos.y || 0) + 1.2, p.pos.z + f.z * .5);
      const h = m ? this.msChest(m) : 0, dir = m ? new THREE.Vector3(m.pos.x - at.x, h - at.y, m.pos.z - at.z) : (o.dir || f).clone(), n = this.projectiles.length;
      dir.normalize(); if (o.fan) dir.applyAxisAngle(_v.set(0, 1, 0), o.fan);
      this.spawnProjectile(at, dir, o.speed || 44, 0, L.body, true, true, { actor: p, modelKey: o.wave ? '' : 'weapon_Arrow', isCrescent: !!o.wave, trailColor: L.body, life: o.life || (m ? 1 : .35) });
      const pr = this.projectiles[n]; if (!pr) return;
      if (o.wave) pr.mesh.scale.setScalar(o.wave);
      (this._msShots || (this._msShots = [])).push({ pr, m, a, o, t: 0 });
    },
    msChest(m) { return high(m) + (m._hy || 0) + Math.min(1.55, (m.desiredHeight || 1.4) * .52); },
    msShotTick(dt) {
      const L = this._msShots; if (!L || !L.length) return;
      for (let i = L.length - 1; i >= 0; i--) {
        const S = L[i], { pr, m, a, o } = S; S.t += dt;
        if (!m || !real(m) || pr.life <= 0 || !this.projectiles.includes(pr) || !this.monsters.includes(m)) { L.splice(i, 1); continue; }
        const q = pr.mesh.position, y = this.msChest(m); _v.set(m.pos.x - q.x, y - q.y, m.pos.z - q.z); const d = _v.length();
        pr.dir.lerp(_v.normalize(), Math.min(1, S.t * 9)).normalize();       // it curves in, then flies true
        if (o.wave) { pr.mesh.rotation.y = Math.atan2(pr.dir.x, pr.dir.z); pr.mesh.rotation.x = -Math.asin(clamp(pr.dir.y, -1, 1)); } else pr.mesh.lookAt(m.pos.x, y, m.pos.z);
        if (d > dt * pr.speed + .6) continue;
        const dx = m.pos.x - a.ent.pos.x, dz = m.pos.z - a.ent.pos.z;
        this.msHurt(a, m, o, dx, dz, Math.hypot(dx, dz) || .01); this.msHitDone(a, o);
        pr.life = 0; L.splice(i, 1);
      }
    },
    // things that go on after the hero is free again
    msLater(sec, fn) { (this._msQ || (this._msQ = [])).push([(this._msT || 0) + sec, fn]); },
    msLaterTick() { const Q = this._msQ; if (!Q || !Q.length) return; for (let i = 0; i < Q.length; i++) if (this._msT >= Q[i][0]) { const f = Q.splice(i--, 1)[0][1]; f(); } },
    msNearest(r, air) {
      const p = this.player; let b = null, bd = r;
      for (const m of this.monsters) { if (!real(m) || (air && !(m.cc && m.cc.st === 1 && !m.cc.slam))) continue; const d = flat(m.pos, p.pos); if (d < bd) { bd = d; b = m; } }
      return b;
    },
    // the foe a ground move goes for: near, and rather the one under the mouse
    msMark(r) {
      const p = this.player, w = this.mouseWorld, aim = w ? Math.atan2(w.x - p.pos.x, w.z - p.pos.z) : p.yaw, keep = this._blLast; let b = null, bs = 1e9;
      for (const m of this.monsters) {
        if (!real(m)) continue; const d = flat(m.pos, p.pos); if (d > r) continue;
        const k = d + (1 - Math.cos(Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z) - aim)) * 1.6 - (m === keep ? .8 : 0);
        if (k < bs) { bs = k; b = m; }
      }
      if (b) this.blFace(b);
      return this._msMark = b;
    },
    msForward(a, dist) {
      if (!a.local) return;
      if (!real(a.foe) || flat(a.foe.pos, a.ent.pos) > 8) a.foe = this.msNearest(7);
      const m = a.foe; if (!m) return;
      this.blFace(m); a.yaw = a.ent.yaw; this.blAdvance(m, Math.min(dist, Math.max(0, flat(m.pos, a.ent.pos) - 1.6 - (m._bodyR || 0))));
    },

    // ---- drawing -----------------------------------------------------------------------------
    msArc(a, o) {
      const p = a.ent;
      const L = inks(p);
      if (a.arcT !== a.t) { a.arcT = a.t; (a.arcs || (a.arcs = [])).length = 0; }
      const i = this.fxCrescent ? this.fxCrescent(Object.assign({ x: p.pos.x, z: p.pos.z, yaw: p.yaw, pitch: -.05, width: .46, life: .5, body: L.body, edge: L.edge }, o, { y: (o.abs ? 0 : p.pos.y || 0) + (o.y == null ? 1.02 : o.y) })) : null;
      if (i != null && !o.abs && !o.fixed) a.arcs.push(i);
    },
    msThrust(a, i, len, w) {
      if (!this.fxCut) return;
      const p = a.ent, f = fwdOf(p), side = Math.sin(i * 2.4) * .55, up = Math.cos(i * 3.7) * .42, l = len || 4.2;
      const s = new THREE.Vector3(p.pos.x + f.x * .7 + f.z * side * .5, (p.pos.y || 0) + 1.05 + up * .5, p.pos.z + f.z * .7 - f.x * side * .5);
      this.fxCut(s, new THREE.Vector3(p.pos.x + f.x * l + f.z * side, (p.pos.y || 0) + 1.05 + up, p.pos.z + f.z * l - f.x * side), w || .085, .2, this.msInk(a, { hold: .05 }));
    },
    msInk(a, o) { const L = inks(a.ent); return Object.assign({ body: L.body, edge: L.edge }, o); },
    msCut(a, x, y, z, x2, y2, z2, w, life, o) { if (this.fxCut) this.fxCut(new THREE.Vector3(x, y, z), new THREE.Vector3(x2, y2, z2), w, life, this.msInk(a, o)); },
    msLand(a, ahead, k, to) {
      const p = a.ent, [GOLD, PALE] = tint(p), f = fwdOf(p), at = to ? new THREE.Vector3(to.x, .06, to.z) : new THREE.Vector3(p.pos.x + f.x * ahead, .06, p.pos.z + f.z * ahead);
      if (this.vfxGroundRing) this.vfxGroundRing(at, .4, 3.4 * k + .6, GOLD, PALE, .3);
      if (this.vfxSparks) this.vfxSparks(at, Math.round(10 + 8 * k), { dir: new THREE.Vector3(f.x * .5, 1, f.z * .5), cone: .8, cols: [GOLD, PALE, 0xb9a888], speed: [4, 9 + 5 * k], life: [.18, .46], grav: 11, drag: 2.4, width: .034, jitter: .3 });
      if (!a.local) return;
      if (this.spawnDustBillow) this.spawnDustBillow(at.x, at.z, 2, 1.1 * k + .2);
      if (this.cameraKick) this.cameraKick(new THREE.Vector3(p.pos.x, 0, p.pos.z), 1.5 * k);
      if (this.audio && this.audio.playSample) this.audio.playSample('sfx_impact', .74, .26 * k);
    },

    vfxLight() {
      const a = this.player && this.player._ms;
      if (a && a.local) { const now = performance.now(); if (now - (this._msLit || 0) < 260) return; this._msLit = now; }
      return orig.vfxLight && orig.vfxLight.apply(this, arguments);
    },

    // ---- Come at Me ----------------------------------------------------------------------------
    msTaunt() {
      this.msMark(18);
      const a = this.msStart(this.msMove('taunt'), this.player, true); if (!a) return;
      this.player._saUntil = 0;                                           // the risk is the point
    },
    msTauntPay(a) {
      const p = a.ent, [GOLD, PALE] = tint(p), at = new THREE.Vector3(p.pos.x, .06, p.pos.z);
      if (this.vfxGroundRing) this.vfxGroundRing(at, .4, 4.2, GOLD, PALE, .42);
      if (!a.local) return;
      if (this.audio?.playSample && !this.audio.playFeedback?.('p5_duel', .22, .76)) {
        this.audio.playSample('chime', .72, .26);
        this.audio.playSample('chime', 1.08, .2, .08);
      }
      const foes = this.monsters.filter((m) => real(m) && !m.isChal && flat(m.pos, p.pos) < 18 && (m.aggroTimer > 0 || flat(m.pos, p.pos) < 9)), n = foes.length || (this._chal ? 1 : 0);
      if (!n) return;
      const now = this.cNow(), S = this._style, fresh = now - (this._msTauntAt || -99) > T.tauntCd;
      this._msTauntAt = now;
      const same = S ? S.hist.filter((k) => k === a.id).length : 0;
      if (this.styleNoteCast) this.styleNoteCast(a.id);
      if (fresh && this.styleAdd) this.styleAdd(T.tauntPts * [1, .5, .25][Math.min(2, same)]);
      p.synergy = Math.min(100, (p.synergy || 0) + (fresh ? 5 : 0));
      for (const m of foes) { m.aggroTimer = Math.max(m.aggroTimer || 0, 10); if (!m.isBoss) m.attackCd = Math.min(m.attackCd || 0, .35 + Math.random() * .5); }
      this.spawnFloatingText(new THREE.Vector3(p.pos.x, 2.5, p.pos.z), BY[a.id].shout || 'COME AT ME!', '#ffdf8a', 19);
      if (fresh && a.def.pay) a.def.pay(this, p);
      this.msDid(a.id);
    },

    // ---- Sky Step -------------------------------------------------------------------------------
    msDir() {
      const k = this.keys || {}, tv = this.touchVec || { x: 0, y: 0 };
      let x = tv.x, z = tv.y;
      if (k.w || k.arrowup) z -= 1; if (k.s || k.arrowdown) z += 1; if (k.a || k.arrowleft) x -= 1; if (k.d || k.arrowright) x += 1;
      const l = Math.hypot(x, z); if (l < .1) return null;
      const c = Math.cos(this.cameraYaw), s = Math.sin(this.cameraYaw); x /= l; z /= l;
      return { x: x * c + z * s, z: -x * s + z * c };
    },
    msStep(dir) {
      const p = this.player, id = this.msMove('step'), D = ACTS[id].step, [, PALE, BLUE] = tint(p); let foe = null, best = .55;
      for (const m of this.monsters) {
        if (!D.home || !real(m) || (!D.any && (!m.cc || m.cc.st !== 1)) || (m.cc && m.cc.slam) || (m.isBoss && !m._open && !D.any)) continue;
        const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz) || .01, dot = (dx * dir.x + dz * dir.z) / d;
        if (d < D.home && dot > best) { best = dot; foe = m; }
      }
      let dist = D.dist;
      if (foe) { const dx = foe.pos.x - p.pos.x, dz = foe.pos.z - p.pos.z, d = Math.hypot(dx, dz); dir = { x: dx / d, z: dz / d }; dist = D.past ? d + D.past + (foe._bodyR || 0) : Math.max(.6, d - 1.45 - (foe._bodyR || 0)); }
      p.yaw = Math.atan2(dir.x, dir.z); if (p.meshRoot) p.meshRoot.rotation.y = p.yaw;
      this._blAirT = 0; p.attackTimer = 0;
      if (this.fxGhost) this.fxGhost(.36);
      const a = this.msStart(id, p, true); if (!a) return;
      this._msStepped = true;
      a.move = { x: dir.x, z: dir.z, dist, done: 0, foe, y0: p.pos.y, from: p.pos.clone() };
      p.dodgeTimer = Math.max(p.dodgeTimer || 0, .28); this._wasDodging = true;
      if (this.spendStamina) this.spendStamina(12);
      if (this.audio && this.audio.playSwing) this.audio.playSwing(false);
      if (this.vfxGroundRing && this.vfxSparks) this.vfxSparks(p.pos.clone().setY(p.pos.y + .5), 9, { dir: new THREE.Vector3(-dir.x, .1, -dir.z), cone: .5, cols: [PALE, BLUE], speed: [3, 8], life: [.14, .32], grav: 2, width: .03 });
      this.msDid(id);
    },
    msStepMove(a, dt) {
      const M = a.move, p = a.ent, D = a.def.step, u = Math.min(1, a.t / D.time), k = 1 - (1 - u) * (1 - u), s = (k - M.done) * M.dist, x = p.pos.x, z = p.pos.z;
      M.done = k;
      const lim = typeof crWLim === 'function' ? crWLim() : 1e6;
      p.pos.x = clamp(x + M.x * s, -lim, lim); p.pos.z = clamp(z + M.z * s, -lim, lim);
      if (this.worldClampMove) this.worldClampMove(p.pos, x, z);
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, .55);
      const ty = M.foe && real(M.foe) && high(M.foe) ? Math.max(1, M.foe.cc.y - .1) : M.foe && D.any ? Math.min(M.y0, 1.3) : M.y0 + .25;
      p.vy = u < 1 ? clamp((ty - p.pos.y) * 9, -7, 9) : Math.max(p.vy, 1.2);
      if (p.meshRoot) { p.meshRoot.position.x = p.pos.x; p.meshRoot.position.z = p.pos.z; }
      if (u >= .5 && !M.ghost) { M.ghost = true; if (this.fxGhost) this.fxGhost(.3); }
      if (D.during) D.during(this, a, u);
      if (u < 1) return;
      a.move = null;
      { const b = p.pos; this.msCut(a, M.from.x, M.from.y + 1, M.from.z, b.x, b.y + 1, b.z, .07, .3, { hold: .1 }); }
      if (M.foe && real(M.foe) && flat(M.foe.pos, p.pos) < 2.6) { this.blFace(M.foe); this._blLast = M.foe; this._blAirTarget = M.foe; this._blAirT = .55; if (M.foe.cc) M.foe.cc.vy = Math.max(M.foe.cc.vy, 1); }
      if (D.arrive) D.arrive(this, a, M);
      p.cooldowns[1] = Math.min(p.cooldowns[1] || 0, .04);
    },

    // ---- Sunwheel --------------------------------------------------------------------------------
    msWheelHold(a, dt) {
      const p = a.ent; if (a.t > .74) return;
      if (a.local) { p.vy = clamp((a.y0 - p.pos.y) * 6, -1, 2.4) + 26 * dt; this._blAirT = 0; this._blFightAt = performance.now(); }
      if (!this.isSimHost()) return;
      const k = 1 - Math.exp(-dt * 12);
      for (const m of this.monsters) {
        const c = m.cc; if (!real(m) || !c || c.st !== 1 || c.slam || (m.isBoss && !m._open)) continue;
        const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz) || .01; if (d > 5.2) continue;
        const want = clamp(d, 2.25, 2.7) + (m._bodyR || 0), s = 2.6 * dt, cs = Math.cos(s), sn = Math.sin(s), r = d + (want - d) * k;   // they turn with the blade
        const nx = (dx * cs + dz * sn) / d, nz = (dz * cs - dx * sn) / d;
        m.pos.x = p.pos.x + nx * r; m.pos.z = p.pos.z + nz * r; if (m.targetPos) m.targetPos.set(m.pos.x, m.targetPos.y, m.pos.z);
        c.y += (p.pos.y + .15 - c.y) * k; c.vy = .4; c.air = Math.min(c.air || 0, 1);
      }
    },
    msHang(sec) {
      const m = this.msNearest(4.4, true); if (!m) return;
      this.blFace(m); this._blAirTarget = m; this._blAirT = sec; this._blLast = m;
    },

    // ---- Retribution ------------------------------------------------------------------------------
    msTier(c) { let n = 0; T.tiers.forEach((t, i) => { if (c >= t) n = i + 1; }); return n; },
    msCharge(add, floor) {
      if (!this.msMove('release')) return;
      const was = this.msTier(this._msC || 0);
      this._msC = Math.min(T.tiers[2], Math.max((this._msC || 0) + add, floor || 0)); this._msCt = T.keep;
      const now = this.msTier(this._msC); if (now <= was) return;
      const p = this.player, f = fwdOf(p), [GOLD, PALE] = tint(p);
      this._guardShieldImpact = Math.max(this._guardShieldImpact || 0, .35 + now * .2);
      if (this.vfxGroundRing) this.vfxGroundRing(new THREE.Vector3(p.pos.x, .06, p.pos.z), .3, .9 + now * .45, now === 3 ? PALE : GOLD, PALE, .3);
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(p.pos.x + f.x * .7, 1.15, p.pos.z + f.z * .7), 4 + now * 4, { cols: [GOLD, PALE], speed: [2, 5 + now * 2], life: [.16, .36], grav: 3, width: .028 });
      if (!this.audio?.playFeedback?.('p5_charge', .095 + .04 * now, .80 + .13 * now)) this.audio?.playSample?.('chime', .85 + now * .22, .1 + now * .05);
    },
    msRelease(tier) {
      const p = this.player, id = this.msMove('release'), D = ACTS[id]; this.msMark(D.mark || 8);
      const a = this.msStart(id, p, true, tier); if (!a) return;
      this._msC = 0; if (!D.mark) this.msForward(a, tier === 3 ? 1.5 : 3.2);
      if (tier === 3 && this.fxDim) this.fxDim(.5, .22, .5);
      if (this.fxGhost) this.fxGhost(.3);
    },
    msReleaseHit(a) {
      const n = a.tier || 1, p = a.ent, f = fwdOf(p), [GOLD, PALE] = tint(p);
      this.msArc(a, { tilt: 1.42, r: 2.6 + n * .45, sweep: 3.7, width: .46 + n * .1, life: .5 });
      if (n > 1) this.msArc(a, { tilt: .12, y: .7, r: 2.8 + n * .5, sweep: 3.2, width: .4, life: .5, at: .03 });
      if (n === 3 && this.fxCut) for (let i = -2; i <= 2; i++) {
        const s = i * .62, o = new THREE.Vector3(p.pos.x + f.x * .8 + f.z * s * .4, .35 + Math.abs(i) * .22, p.pos.z + f.z * .8 - f.x * s * .4);
        this.fxCut(o, new THREE.Vector3(p.pos.x + f.x * (10 - Math.abs(i) * 1.3) + f.z * s, .3 + Math.abs(i) * .3, p.pos.z + f.z * (10 - Math.abs(i) * 1.3) - f.x * s), .2 - Math.abs(i) * .05, .42, this.msInk(a, { hold: .16, at: Math.abs(i) * .02 }));
      }
      if (this.vfxShock) this.vfxShock(new THREE.Vector3(p.pos.x + f.x * 1.2, 1, p.pos.z + f.z * 1.2), 1.4 + n * .7, .7, GOLD, PALE, { axis: f.clone(), dur: .3, r0: .25 });
      if (n === 1) this.msHit(a, { r: 4, dot: .1, dmg: 1.5, heavy: true, kb: 15, stun: .7, did: 1 });
      else if (n === 2) this.msHit(a, { r: 5.4, dot: -.05, dmg: 2.4, heavy: true, cc: 'slam', opts: { down: 1.1 }, kb: 12, did: 1 });
      else this.msHit(a, { r: 10, line: 2.1, dot: 0, air: 4, dmg: 3.5, heavy: true, cc: 'launch', opts: { vy: 13.5 }, did: 1 });
      this.msLand(a, 1.8 + n * .3, .5 + n * .3);
      if (a.local && n === 3 && this.slowMo) this.slowMo(.4, .16);
    },

    // ---- inputs ----------------------------------------------------------------------------------
    // A held attack button repeats by itself. These moves ask for a real press.
    msBind() {
      if (this._msBound) return; this._msBound = true;
      const hit = () => { this._msPress = true; };
      window.addEventListener('mousedown', (e) => { if (e.button === 0) hit(); }, true);
      window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') hit(); }, true);
      window.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === '1' || e.key === 'j' || e.key === 'J')) hit(); }, true);
    },
    useSkill(slot, remote, actor) {
      const e = actor || this.player, slam = slot === 2 && e && e.classId === 'vanguard', mine = e === this.player && !remote, was = slam && e.cooldowns ? e.cooldowns[2] || 0 : 0, held = mine && e && e._ms;
      const r = this.msUseSkill(slot, remote, actor);
      if (slam && !held && (!mine || (e.cooldowns[2] || 0) > was + .05)) this.msSlam(e, .22);
      return r;
    },
    msUseSkill(slot, remote, actor) {
      if (typeof slot === 'string' && slot.slice(0, 3) === 'ms_') {
        const [id, tier] = slot.split(':');
        if (actor && actor !== this.player) this.msStart(id, actor, false, +tier || 0);
        return;
      }
      const p = this.player;
      if (remote || (actor && actor !== p) || typeof slot !== 'number' || !p || this._msPass || !this.isInWorld || this._cvLock) return orig.useSkill.apply(this, arguments);
      const press = slot === 1 && this._msPress; if (slot === 1) this._msPress = false;
      const a = p._ms;
      if (a) {
        if (slot !== 1 || press) this._msWant = slot;                     // remembered, one at a time
        return;
      }
      if (slot === 1 && !this.isAnyModalOpen && !this.cutsceneActive && SET[p.classId]) {
        const L = this._msLunge;
        // The first tap still attacks at once. A quick second one turns it into the flurry.
        if (L && press && this.msMove('flurry')) {
          L.n = L.n && L.t - L.at <= T.mashGap ? L.n + 1 : 1; L.at = L.t;
          if (L.n >= T.mash) { L.go = true; return; }
        }
        const tier = this.msTier(this._msC || 0);
        if (tier && press && p.grounded && this.msMove('release') && this.msReady() && !(this._moves && this._moves.dash)) { this.msRelease(tier); return; }
        const d = this._msDelayAt == null ? 0 : this._msT - this._msDelayAt;
        const bow = SHOOTS[p.classId];
        if (press && d >= (bow ? T.shotFrom : T.delayFrom) && d <= (bow ? T.shotTo : T.delayTo) && (p.attackCombo || 0) % 3 === 2 && p.grounded && this.msMove('delay') && this.msReady() && !this._blStrike && !this._blApproach && !(this.keys.w || this.keys.s || this.keys.arrowup || this.keys.arrowdown)) {
          const id = this.msMove('delay'), far = ACTS[id].mark, m = this.msMark(far || 6);
          if (m) { p.attackCombo = 0; this.msStart(id, p, true); if (!far) this.msForward(p._ms, 3); return; }
        }
      }
      const was = p.attackCombo || 0, out = orig.useSkill.apply(this, arguments);
      // bows and staves: the second shot opens the pause (melee does it on contact, in blConnect)
      if (slot === 1 && SHOOTS[p.classId]) { if ((p.attackCombo || 0) !== was) { this._msDelayAt = was % 3 === 1 && p.attackCombo === 2 && p.grounded ? this._msT : null; this._msGlint = false; } }
      else if (slot !== 1) this._msDelayAt = null;
      return out;
    },
    triggerInteract() {
      const p = this.player;
      if (p && p._ms) return;
      if (this._blocking && !this.activeInteractable && this.msMove('taunt') && this.msReady()) { this.msTaunt(); return; }
      return orig.triggerInteract.apply(this, arguments);
    },
    startBlock() {
      const p = this.player, a = p && p._ms;
      if (a && !this.msFree(a)) return;
      if (p && !p.grounded && p.pos.y > .5 && !this._msWheeled && this.isInWorld && !this.isAnyModalOpen && !this.cutsceneActive && this.msMove('wheel') && this.msReady(true) && this.msNearest(ACTS[this.msMove('wheel')].near)) {
        { const W = ACTS[this.msMove('wheel')]; if (SHOOTS[p.classId] || W.fall) this.msMark(W.near); }
        const w = this.msStart(this.msMove('wheel'), p, true);
        if (w) { this._msWheeled = true; w.y0 = Math.max(p.pos.y, 1.3); this._msFoe = null; if (this.audio && this.audio.playSwing) this.audio.playSwing(true); }
        return;
      }
      if (a) this.msStop(a, true);
      return orig.startBlock.apply(this, arguments);
    },
    dodgeRoll() {
      const p = this.player;
      if (p && !p.grounded && p.pos.y > .5 && this.isInWorld && !this.isAnyModalOpen && !this.cutsceneActive && !this._roll && !(p._ms && !this.msFree(p._ms))) {
        const dir = this.msDir(), hops = p._hops || 0;
        // the foe right beside you comes first, unless you steer away from it
        let near = null, bd = CR_IMPACT.T.hopReach;
        for (const m of this.monsters) {
          if (!real(m) || !m.cc || m.cc.st !== 1 || m.cc.slam || (m.isBoss && !m._open)) continue;
          const d = Math.hypot(flat(m.pos, p.pos), (m.cc.y - p.pos.y) * .8); if (d < bd) { bd = d; near = m; }
        }
        const toward = near && dir ? ((near.pos.x - p.pos.x) * dir.x + (near.pos.z - p.pos.z) * dir.z) / (flat(near.pos, p.pos) || 1) > .1 : !!near;
        const hop = near && toward && hops < CR_IMPACT.T.hops;
        if (!hop && dir && !this._msStepped && this.msMove('step') && this.msReady(true)) { this.msStep(dir); return; }
      }
      if (p && p._ms) this.msStop(p._ms, true);
      const n = CR_IMPACT.stats.hops, r = orig.dodgeRoll.apply(this, arguments);
      if (CR_IMPACT.stats.hops > n) { this._msStepped = false; this.msDid('hop'); }
      return r;
    },
    jump() {
      const a = this.player && this.player._ms;
      if (a) { if (!this.msFree(a) || a.def.air) return; this.msStop(a, true); }
      return orig.jump.apply(this, arguments);
    },
    dirMoveTry(id) {
      const a = this.player && this.player._ms;
      if (a) { if (!this.msFree(a)) return false; this.msStop(a, true); }
      const r = orig.dirMoveTry.apply(this, arguments);
      if (r && !this._cvLock) {
        this._msDelayAt = null;
        if (id === 'mv_lunge' && this.msMove('flurry')) this._msLunge = { t: 0, n: 0, at: 0 };
        this.msDid(id);
      }
      return r;
    },
    dirMovePlay(id, ent, local) {
      if (local) this._blFightAt = performance.now();                       // an opening Lunge is already a fight, and draws like one
      const up = local && ent && ent.pos.y > .5, r = orig.dirMovePlay.apply(this, arguments);
      if (id === 'mv_break' && ent && !SHOOTS[ent.classId]) this.msSlam(ent, up ? .14 : .23);
      return r;
    },
    // The blow lands on a timer. Start the overhead clip where its edge meets the ground on that very frame.
    msSlam(ent, at) {
      if (!ent.actions || !ent.actions.Sword_Attack || ent.dead) return;
      if (ent.activeAction !== ent.actions.Sword_Attack) this.playEntityAnim(ent, 'Sword_Attack', true);
      const A = ent.activeAction; if (A !== ent.actions.Sword_Attack) return;
      A.setEffectiveTimeScale(1.45); A.time = Math.max(0, .47 - at * 1.45);
      this.msBody(ent, CUES.v_slam, -at, 1);
    },
    blConnect(hit) {
      const B = hit.p._mb; if (B && B.cue && !B.act && !hit.air && !hit.rise) B.t = 0;
      const I = CR_IMPACT.stats, l = I.lifts, s = I.passes, r = orig.blConnect.apply(this, arguments);
      if (I.lifts > l) this.msDid('lift');
      if (I.passes > s) this.msDid('pass');
      if (!hit.air && !hit.rise && hit.index === 1 && hit.landed) { this._msDelayAt = this._msT; this._msGlint = false; } else this._msDelayAt = null;
      return r;
    },
    /* A pack must not nod in unison. The blow pushes each body along the line it came from, bent toward the
     * path of the blade; its build decides how far it goes and how long it takes to come back. The first
     * frame of the reaction is never delayed. Boss rigs with a flinch of their own are left alone. */
    applyDamageToMonster(m, dmg, heavy, attacker, fromNetwork) {
      const hp = m ? m.hp : 0, r = orig.applyDamageToMonster.apply(this, arguments);
      if (!m || !(m.hp < hp) || m.dead || !m._rx || fromNetwork || this._cvLock || this.cutsceneActive || (attacker && attacker !== this.player) || m._scripted || m._head || m._wyrmHead || m._ig || m._igHead || m._tb || m._thornOf) return r;
      const p = this.player, x = m._rx, a = p._ms, h = this._blContact, big = m.isBoss, build = big ? 0 : m.isElite ? .5 : 1;
      if (flat(m.pos, p.pos) > 22) return r;
      if (m._rs == null) m._rs = Math.random();
      const side = h ? (h.rise || h.spiked ? 0 : h.index === 1 ? -1 : 1) : a ? (a.beat % 2 ? 1 : -1) : 0, lat = side * (.35 + .5 * m._rs) * (SHOOTS[p.classId] ? .4 : 1);
      if (!big) { const c = Math.cos(lat), n = Math.sin(lat), nx = x.x * c + x.z * n, nz = x.z * c - x.x * n; x.x = nx; x.z = nz; }
      const kind = m._blFamily; x.d = (kind === 'slime' ? .062 : kind === 'light' ? .07 : kind === 'beast' ? .1 : .085) * (.85 + .35 * m._rs) * (big ? 1.7 : m.isElite ? 1.35 : 1);
      x.life = Math.max(.3, x.d * 4.4);
      const K = m._ik; if (!K || !K.s) return r;
      const now = performance.now(), gap = Math.min(1, (now - (m._rsAt || 0)) / 260); m._rsAt = now;      // a flurry leans on the body, it does not rattle it
      if (big || m.isElite) {
        // Feet stay where they are. The mass sinks, the chest gives, then the head follows.
        const w = (heavy ? 1 : .6) * gap * (big ? (m._duel ? .8 : 1) : .6); x.q = Math.max(x.q || 0, w * (big ? .115 : .07));
        _v.set(x.z, 0, -x.x); K.s[0].v.addScaledVector(_v, 9 * w); K.s[1].v.addScaledVector(_v, -2.4 * w); K.s[1].v.y += side * 1.6 * w; K.s[2].v.addScaledVector(_v, -2.6 * w); K.live = true;
      } else if (side) {
        _v.set(x.z, 0, -x.x); K.s[0].v.addScaledVector(_v, (m._rs - .35) * 5 * gap * build); K.s[0].v.y += side * (1 + 2 * m._rs) * gap; K.s[1].v.y -= side * 2.4 * m._rs * gap; K.live = true;
      }
      return r;
    },
    blockFx() { const r = orig.blockFx && orig.blockFx.apply(this, arguments); this.msCharge(T.blockGain); return r; },
    perfectParry() { const r = orig.perfectParry.apply(this, arguments); this.msCharge(0, T.tiers[1]); return r; },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments), p = this.player;
      if (!p || !this.isInWorld) return r;
      this._msT = (this._msT || 0) + dt;
      if (p.grounded) { this._msStepped = false; this._msWheeled = false; }
      this.msTick(dt); this.msLaterTick(); this.msShotTick(dt);
      for (const m of this.monsters) if (m._msThrow > 0) { m._msThrow -= dt; if (m.kbVel && !m.dead && !(m._hl > 0)) m.kbVel.multiplyScalar(1 + 6.5 * dt); }   // drag is 10/s
      if (SET[p.classId]) {
        // Thousand Dawns: count the taps, then either start or give the plain attack back
        const L = this._msLunge;
        if (L) {
          L.t += dt; const dash = this._moves && this._moves.dash;
          if (L.go) { if (!dash) { this._msLunge = null; const F = this.msMove('flurry'); if (F && p.grounded && this.msReady() && this.msMark(ACTS[F].mark || 5.5)) this.msStart(F, p, true); } }
          else if (L.t > (L.n ? L.at + T.mashGap : T.mashFor)) this._msLunge = null;
        }
        if (this._blocking) this.msCharge(dt);
        else if (this._msC > 0 && (this._msCt = (this._msCt || 0) - dt) <= 0) this._msC = 0;
        // the glint: now the third blow becomes Daybreak
        if (this._msDelayAt != null && !this._msGlint && this._msT - this._msDelayAt >= (SHOOTS[p.classId] ? T.shotFrom : T.delayFrom) && p.grounded && !p._ms && this.msMove('delay')) {
          this._msGlint = true; const PALE = tint(p)[1];
          const f = fwdOf(p), at = new THREE.Vector3(p.pos.x + f.x * .55 - f.z * .5, 1.35, p.pos.z + f.z * .55 + f.x * .5);
          if (this.vfxFlash) this.vfxFlash(at, .55, PALE, 0xffffff, .16);
          if (!this.audio?.playFeedback?.('p5_glint', .095)) this.audio?.playSample?.('chime', 1.7, .09);
        }
        if (this._msDelayAt != null && this._msT - this._msDelayAt > (SHOOTS[p.classId] ? T.shotTo : T.delayTo)) this._msDelayAt = null;
      }
      this._msTell = (this._msTell == null ? 6 : this._msTell) - dt;
      if (this._msTell <= 0) { this._msTell = 2.5; this.msAnnounce(); }
      return r;
    },

    // ---- unlocks ---------------------------------------------------------------------------------
    msSave() { const S = this.mmoState; if (!S) return null; const M = S.moves || (S.moves = {}); M.seen = M.seen || []; return M; },
    msAnnounce() {
      const M = this.msSave(); if (!M || !this.msList().length || this._chal || this.isAnyModalOpen || this.cutsceneActive || document.getElementById('cr-chal-end')) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 3500 || document.body.classList.contains('cr-w1')) return;
      const fresh = this.msList().filter((m) => this.msOwned(m) && !M.seen.includes(m.id)); if (!fresh.length) return;
      fresh.forEach((m) => M.seen.push(m.id));
      const one = fresh.length === 1, txt = one ? `New move: ${fresh[0].name}. ${fresh[0].how}` : `${fresh.length} new moves: ${fresh.map((m) => m.name).join(', ')}. Open Moves to try them.`;
      if (this.addChatMessage) this.addChatMessage('Moves', txt, 'sys-synergy');
      if (this.showLootToast) this.showLootToast(one ? `New move: ${fresh[0].name}` : `${fresh.length} new moves. Open Moves to try them.`);
      if (!this.audio?.playFeedback?.('p5_drill', .24, .88)) this.audio?.playSample?.('chime', 1.2, .25);
      const b = document.getElementById('cr-moves-go'); if (b) b.classList.add('new');
      if (this.saveMMOState) this.saveMMOState();
    },

    msDid(id) {
      stats.did[id] = (stats.did[id] || 0) + 1;
      const R = this._chal; if (!R || !R.c.train || R.phase !== 'run') return;
      if (R.list[R.i].id !== id || R.okT > 0) return;
      R.n++;
      if (!this.audio?.playFeedback?.('p5_drill', .19, .86 + .105 * R.n, .08)) this.audio?.playSample?.('chime', 1 + R.n * .16, .2);
      if (R.n >= 3) R.okT = 1.5;
      this.msTrainHud(true);
    },

    // ---- the move list -----------------------------------------------------------------------------
    msKeys(m) {
      const touch = document.body.classList.contains('touch-ui');
      const N = touch
        ? { atk: 'Attack', guard: 'Guard', hold: 'Hold guard', dodge: 'Dodge', dir: 'Stick', W: 'Lunge', S: 'Launch', F: 'Breaker' }
        : { atk: 'Click', guard: 'Right click', hold: 'Hold right click', dodge: 'Space', dir: 'W A S D' };
      const plain = { air: 'in the air', near: 'beside a foe in the air', wait: 'wait', mash: 'then click fast', '+': '+' };
      if (touch) plain.mash = 'then tap fast';
      let l = m.in; if (touch && (l[0] === 'W' || l[0] === 'S') && l[2] === 'atk') l = [l[0], ...l.slice(3)];
      return l.map((k) => (plain[k] ? `<i>${plain[k]}</i>` : `<kbd>${N[k] || k}</kbd>`)).join('');
    },
    msMoves() { return [...COMMON, ...(SHOOTS[this.player.classId] ? [HOP] : AIRBORNE), ...this.msList()]; },
    openMoves() {
      css();
      let m = document.getElementById('moves-modal');
      if (!m) {
        m = document.createElement('div'); m.id = 'moves-modal'; m.className = 'modal-backdrop';
        m.innerHTML = '<div class="modal-box"><div class="hd"><div><h2>Moves</h2><p></p></div><button class="mini-btn" data-x>✕ Close</button></div><div class="body"></div><div class="ft"><button class="mini-btn" data-t="">Start training</button><span></span></div></div>';
        m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) { this.closeModals(); return; } const b = e.target.closest('[data-t]'); if (b) this.msTrain(b.dataset.t); });
        document.body.appendChild(m);
      }
      const own = this.msList(), md = this.msMedals(), go = document.getElementById('cr-moves-go'); if (go) go.classList.remove('new');
      const nm = { vanguard: 'Vanguard', berserker: 'Berserker', ranger: 'Ranger', arcanist: 'Arcanist' }[this.player.classId];
      m.querySelector('.hd p').textContent = own.length ? `${own.filter((x) => this.msOwned(x)).length} of ${own.length} ${nm} moves learned. Levels and Combat Challenge medals unlock the rest. You can try any move in training.` : 'Every hero shares these moves. You can practise them in training.';
      const row = (x) => {
        const ok = this.msOwned(x), hero = own.includes(x);
        const need = x.md ? `Level ${x.lv} or ${x.md} medals <small>(you have ${md})</small>` : `Level ${x.lv}`;
        return `<div class="mv ${ok ? '' : 'no'} ${hero ? 'hero' : ''}" data-id="${x.id}"><div class="a"><b>${x.name}</b><span class="k">${this.msKeys(x)}</span></div><p>${x.text}</p><div class="z">${ok ? '' : `<em>${need}</em>`}<button class="mini-btn" data-t="${x.id}">Try</button></div></div>`;
      };
      m.querySelector('.body').innerHTML = ['Ground', 'Air', 'Special'].map((g) => { const l = this.msMoves().filter((x) => x.at === g); return l.length ? `<h4>${g}</h4><div class="grid">${l.map(row).join('')}</div>` : ''; }).join('');
      this.openModal('moves-modal');
    },
    openChallenges() {
      const r = orig.openChallenges.apply(this, arguments), h = document.querySelector('#chal-modal .hd [data-x]');
      if (h && !document.querySelector('#chal-modal [data-moves]')) {
        const b = document.createElement('button'); b.className = 'mini-btn'; b.dataset.moves = 1; b.textContent = 'Moves'; b.style.marginLeft = 'auto';
        b.addEventListener('click', () => { this.closeModals(); this.openMoves(); });
        h.parentNode.insertBefore(b, h);
      }
      return r;
    },

    // ---- the training ring ----------------------------------------------------------------------------
    msTrain(id) {
      const why = this.chalBlocked(true); if (why) { if (this.showLootToast) this.showLootToast(why.replace('Challenges start', 'Training starts').replace('start a challenge', 'train')); return; }
      css();
      const list = this.msMoves(), i = Math.max(0, list.findIndex((m) => m.id === id));
      this.chalStart({ id: 'train', train: true, name: 'Training', time: 1e9, foes: 3, calm: true, hp: 0, goal: [], unit: '', text: '', how: '' });
      const R = this._chal; if (!R) return;
      R.list = list; R.i = i; R.n = 0; R.okT = 0;
      this.msTrainHud(true);
    },
    msTrainHud(force) {
      const R = this._chal; if (!R || !R.list) return;
      const m = R.list[R.i], out = R.out > 0 ? Math.ceil(5 - R.out) : 0, key = [m.id, R.n, R.okT > 0, out, R.phase].join('|');
      if (!force && key === R.key) return; R.key = key;
      R.ban.classList.add('train');
      R.ban.innerHTML = `<div class="r"><span class="nm">${m.name}</span><span class="pips">${[0, 1, 2].map((k) => `<i class="${k < R.n ? 'on' : ''}"></i>`).join('')}</span></div><div class="k">${this.msKeys(m)}</div><div class="how">${R.okT > 0 ? 'You have it.' : m.how}</div>` +
        (out ? `<div class="warn">Go back into the ring: ${out}</div>` : '') + '<div class="b"><button data-b="-1">Previous</button><button data-b="1">Next move</button><button data-b="0">End training</button></div>';
      if (!R.wired) {
        R.wired = true;
        ['pointerdown', 'mousedown', 'touchstart'].forEach((ev) => R.ban.addEventListener(ev, (e) => { if (e.target.closest('button')) e.stopPropagation(); }, { passive: true }));
        R.ban.addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (!b) return; b.blur(); if (b.dataset.b === '0') this.chalEnd('done'); else this.msTrainGo(+b.dataset.b); });
      }
    },
    msTrainGo(d) { const R = this._chal; if (!R) return; R.i = (R.i + d + R.list.length) % R.list.length; R.n = 0; R.okT = 0; this.msTrainHud(true); },
    msTrainTick(dt) { const R = this._chal; if (R.okT > 0 && (R.okT -= dt) <= 0) this.msTrainGo(1); this.msTrainHud(); },
    chalEnd(why) {
      const R = this._chal;
      if (!R || !R.c.train) return orig.chalEnd.apply(this, arguments);
      this.chalClear();
      if (this.player._ms) this.msStop(this.player._ms, true);
      if (why === 'left' && this.showLootToast) this.showLootToast('Training ended: you left the ring.');
    },

    initMMOWorld() {
      const r = orig.initMMOWorld.apply(this, arguments);
      this.msBind(); css();
      const bar = document.getElementById('dir-moves');
      if (bar && !document.getElementById('cr-moves-go')) {
        const b = document.createElement('button'); b.id = 'cr-moves-go'; b.type = 'button'; b.textContent = 'Moves'; b.title = 'Move list and training';
        ['pointerdown', 'mousedown'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation()));
        b.addEventListener('click', () => { b.blur(); if (!this.isAnyModalOpen && !this.cutsceneActive) this.openMoves(); });
        bar.appendChild(b);
      }
      return r;
    }
  });

  const CSS = `
  #cr-moves-go { all: unset; box-sizing: border-box; pointer-events: auto; cursor: pointer; font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .3px; color: #f6e7be; background: linear-gradient(180deg,#2b2214,#15110a);
    border: 1px solid rgba(212,175,85,.5); border-radius: 3px; padding: 3px 9px; white-space: nowrap; box-shadow: 0 0 0 1px rgba(4,5,9,.75), 0 2px 8px rgba(0,0,0,.45); }
  #cr-moves-go:hover { border-color: #f5d882; color: #fff3cf; } #cr-moves-go:focus-visible { outline: 2px solid #f5d882; outline-offset: 2px; }
  #cr-moves-go.new { border-color: #ffd55a; box-shadow: 0 0 0 1px rgba(255,196,68,.5), 0 0 12px rgba(255,190,70,.6); }
  #cr-moves-go.new::after { content: ''; display: inline-block; width: 5px; height: 5px; margin: 0 0 1px 6px; border-radius: 50%; background: #ffd55a; }
  #moves-modal .modal-box { max-width: 900px; display: flex; flex-direction: column; max-height: min(88vh, 860px); }
  #moves-modal .hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 12px; border-bottom: 1px solid rgba(212,175,85,.3); }
  #moves-modal h2 { font: 700 20px 'Cinzel', serif; letter-spacing: 1.5px; margin: 0 0 4px; color: #f7e8bd; }
  #moves-modal .hd p { margin: 0; font-size: 12.5px; line-height: 1.5; color: rgba(245,242,235,.75); max-width: 66ch; }
  #moves-modal .body { overflow: auto; margin: 0 -6px; padding: 0 6px; flex: 1 1 auto; min-height: 0; }
  #moves-modal h4 { font: 700 13px 'Cinzel', serif; color: #e4c783; margin: 16px 0 8px; }
  #moves-modal .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  #moves-modal .mv { display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; border-radius: 3px; background: rgba(12,15,24,.72); border: 1px solid rgba(154,164,184,.18); }
  #moves-modal .mv.hero { border-color: rgba(212,175,85,.42); background: linear-gradient(180deg, rgba(40,32,18,.66), rgba(14,14,20,.78)); }
  #moves-modal .mv .a { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  #moves-modal .mv b { font: 700 14px 'Cinzel', serif; color: #f5f2eb; }
  #moves-modal .mv.no b, #moves-modal .mv.no p { color: rgba(245,242,235,.58); }
  #moves-modal .mv p { margin: 0; font-size: 12.5px; line-height: 1.45; color: rgba(245,242,235,.82); flex: 1; }
  #moves-modal .mv .z { display: flex; align-items: center; justify-content: flex-end; gap: 10px; min-height: 26px; }
  #moves-modal .mv em { margin-right: auto; font: 700 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f3d478; } #moves-modal .mv em small { font-weight: 600; color: rgba(245,242,235,.6); }
  #moves-modal .mv button { padding: 5px 14px; font-size: 11.5px; }
  #moves-modal .ft { padding-top: 12px; } #moves-modal .ft button { padding: 9px 20px; font-size: 12.5px; background: rgba(243,200,107,.28); }
  .k kbd, #cr-chal-ban.train kbd { display: inline-block; padding: 0 6px; border-radius: 3px; border: 1px solid rgba(245,242,235,.35); background: rgba(8,10,18,.8); font: 700 10.5px/17px 'Plus Jakarta Sans', Inter, sans-serif; color: #f5f2eb; white-space: nowrap; }
  .k { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; } .k i { font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.66); }
  #cr-chal-ban.train { min-width: 380px; } #cr-chal-ban.train .k { justify-content: center; margin: 7px 0 2px; } #cr-chal-ban.train .k kbd { font-size: 12px; line-height: 20px; } #cr-chal-ban.train .k i { font-size: 12px; }
  #cr-chal-ban.train .pips { display: inline-flex; gap: 6px; } #cr-chal-ban.train .pips i { width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid rgba(243,212,120,.6); } #cr-chal-ban.train .pips i.on { background: #efc04a; border-color: #ffe9a8; }
  #cr-chal-ban.train .b { display: flex; justify-content: center; gap: 8px; margin-top: 8px; }
  #cr-chal-ban.train .b button { all: unset; pointer-events: auto; cursor: pointer; padding: 4px 12px; border-radius: 3px; border: 1px solid rgba(245,242,235,.25); font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; color: #f5f2eb; background: rgba(20,22,34,.9); }
  #cr-chal-ban.train .b button:hover { border-color: #f3d478; } #cr-chal-ban.train .b button:focus-visible { outline: 2px solid #f3d478; }
  body.touch-ui #cr-chal-ban.train { min-width: 290px; } body.touch-ui #cr-chal-ban.train .b button { padding: 8px 12px; }
  @media (max-width: 720px) { #moves-modal .grid { grid-template-columns: 1fr; } }`;
  function css() { if (document.getElementById('cr-moves-css')) return; const s = document.createElement('style'); s.id = 'cr-moves-css'; s.textContent = CSS; document.head.appendChild(s); }
})();
