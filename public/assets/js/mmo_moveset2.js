/* =============================================================================
 * Chrono-Rift — MOVE SETS for Berserker, Ranger and Arcanist.
 * The engine (acts, hits, shots, inputs, training) is mmo_moveset.js. Every hero
 * shares the six inputs, and each answers them in its own way:
 *
 *              Berserker        Ranger           Arcanist
 *   guard + F  Bring It         Too Slow         Is That All
 *   pause      Groundbreaker    Arrowfall        Hollow Star
 *   air dash   Bloodhound       Wind Step        Elsewhere
 *   air guard  Axe Cyclone      Rainstorm        Moonfall
 *   mash       Red Storm        Empty Quiver      Comet Chain
 *   charge     Round Trip       Heartseeker      Stopped Hour
 * ============================================================================= */
(function () {
  'use strict';
  const MS = window.CR_MOVESET;
  if (!MS || !MS.add) return;
  const { tint, fwdOf, flat, high, real, clamp, cue } = MS;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const at = { taunt: 'Special', delay: 'Ground', step: 'Air', wheel: 'Air', flurry: 'Ground', release: 'Special' };
  const keys = { taunt: ['guard', '+', 'F'], delay: ['atk', 'atk', 'wait', 'atk'], step: ['dir', '+', 'dodge', 'air'], wheel: ['guard', 'air'], flurry: ['W', '+', 'atk', 'mash'], release: ['hold', '+', 'atk'] };
  const need = { taunt: [3], delay: [4], step: [6], wheel: [10, 2], flurry: [14, 5], release: [18, 9] };
  const mv = (k, role, name, text, how, more) => Object.assign({ id: `ms_${k}_${role}`, role, at: at[role], name, in: keys[role], lv: need[role][0], md: need[role][1], text, how }, more);
  const sound = (g, a, n, rate, vol) => { if (a.local && g.audio && g.audio.playSample) g.audio.playSample(n, rate, vol); };
  const swing = (g, a, big) => { if (a.local && g.audio && g.audio.playSwing) g.audio.playSwing(!!big); };
  const sparks = (g, a, p, n, o) => { if (g.vfxSparks) { const t = tint(a.ent); g.vfxSparks(p, n, Object.assign({ cols: [t[0], t[1], t[2]], speed: [3, 9], life: [.14, .36], grav: 6, width: .03 }, o)); } };
  const ring = (g, a, p, r0, r1, life) => { if (g.vfxGroundRing) { const t = tint(a.ent); g.vfxGroundRing(V(p.x, .06, p.z), r0, r1, t[0], t[1], life); } };

  /* =========================== BERSERKER ======================================= */
  // both axes leave her hands, circle out, chew on whatever is there and come home
  function throwAxes(g, a) {
    const p = a.ent, n = a.tier || 1, held = [], A = { a, n, t: 0, bite: 0, out: .24, stay: [.34, .62, 1.0][n - 1], back: .26, far: [5.4, 6.4, 7.4][n - 1], axes: [], held };
    if (p.meshRoot) p.meshRoot.traverse((o) => { if (o.userData && o.userData.isAttachedWeapon && o.visible) held.push(o); });
    held.slice(0, 2).forEach((o, i) => {
      const s = new THREE.Vector3(), c = o.clone(true); o.getWorldScale(s);
      const box = new THREE.Box3().setFromObject(o), mid = box.getCenter(V(0, 0, 0)); o.worldToLocal(mid);
      const spin = new THREE.Group(), tip = new THREE.Group(); tip.rotation.x = Math.PI / 2; spin.add(tip);
      c.position.copy(mid).multiply(s).multiplyScalar(-1); c.rotation.set(0, 0, 0); c.scale.copy(s); tip.add(c);
      g.scene.add(spin); A.axes.push({ o: spin, side: i ? 1 : -1 }); o.visible = false;
    });
    const f = fwdOf(p); A.from = p.pos.clone(); A.to = V(p.pos.x + f.x * A.far, 0, p.pos.z + f.z * A.far); A.f = f;
    if (a.foe && real(a.foe)) { const d = clamp(flat(a.foe.pos, p.pos), 3, A.far + 1.5); A.to.set(p.pos.x + f.x * d, 0, p.pos.z + f.z * d); }
    (g._msAxes || (g._msAxes = [])).push(A); a.axes = A;
    swing(g, a, true);
  }
  function endAxes(g, A) {
    A.axes.forEach((x) => g.scene.remove(x.o)); A.held.forEach((o) => { o.visible = true; });
    const i = g._msAxes.indexOf(A); if (i >= 0) g._msAxes.splice(i, 1);
  }
  function tickAxes(g, dt) {
    for (const A of [...(g._msAxes || [])]) {
      const p = A.a.ent, end = A.out + A.stay + A.back; A.t += dt;
      if (A.t >= end || p.dead || !g.isInWorld) { endAxes(g, A); if (A.a.local && !p.dead) { sound(g, A.a, 'sfx_swipe', .8, .2); sparks(g, A.a, V(p.pos.x, p.pos.y + 1.1, p.pos.z), 7); } continue; }
      const home = p.pos, y = 1 + (p.pos.y || 0) * clamp(1 - A.t / A.out, 0, 1);
      A.axes.forEach((x) => {
        let u, k; if (A.t < A.out) { u = A.t / A.out; u = 1 - (1 - u) * (1 - u); k = Math.sin(u * Math.PI); } else if (A.t < A.out + A.stay) { u = 1; k = 0; } else { u = 1 - ((A.t - A.out - A.stay) / A.back) ** 2; k = -Math.sin(u * Math.PI); }
        const o = u === 1 ? (A.t - A.out) * 7 * x.side + (x.side > 0 ? 0 : Math.PI) : 0, w = u === 1 ? .85 : 0, src = A.t < A.out ? A.from : home;
        x.o.position.set(src.x + (A.to.x - src.x) * u + A.f.z * k * 1.9 * x.side + Math.cos(o) * w, y + (g.terrainVisualHeight ? g.terrainVisualHeight(A.to.x, A.to.z) : 0), src.z + (A.to.z - src.z) * u - A.f.x * k * 1.9 * x.side + Math.sin(o) * w);
        x.o.rotation.y -= dt * 27 * x.side;
      });
      if ((A.bite -= dt) > 0) continue;
      A.bite = .115; A.k = (A.k || 0) + 1;
      const c = A.axes[0] ? A.axes[0].o.position : A.to, stay = A.t >= A.out && A.t < A.out + A.stay, q = stay ? A.to : c;
      g.msArc(A.a, { x: q.x, z: q.z, abs: true, y: 1.0, yaw: A.k * 2.2, tilt: A.k % 2 ? .12 : -.12, r: stay ? 1.7 + A.n * .3 : 1.2, sweep: 4.8, dir: A.k % 2 ? 1 : -1, width: .4, life: .3 });
      const r = stay ? 2.5 + A.n * .4 : 1.9;
      g.msHit(A.a, { at: q, y: 1, r, air: 2.6, dmg: stay ? .4 : .5, heavy: !stay, pin: .6, stun: .5, did: !A.told && (A.told = 1) });
      if (stay && g.isSimHost()) for (const m of g.monsters) if (real(m) && !m.isBoss && flat(m.pos, q) < r + 1.6) g.ccApply(m, 'vacuum', { x: q.x, z: q.z, dur: .14, str: 15, stop: .7 }, p);
      sound(g, A.a, 'sfx_swipe', 1.1 + (A.k % 3) * .12, .1);
    }
  }

  MS.add('berserker', [
    mv('b', 'taunt', 'Bring It', 'Throw your axes wide and roar. Style rises, foes rush you and your blood runs hot for 4 seconds.', 'Hold guard, then press the Breaker button. Pick a safe second.', { shout: 'BRING IT!' }),
    mv('b', 'delay', 'Groundbreaker', 'Leap and bring both axes down. The ground throws everyone into the air.', 'Two attacks, wait for the glint on your blade, then attack.'),
    mv('b', 'step', 'Bloodhound', 'Dash through the air and bury an axe in the first foe that way.', 'Jump or launch, hold a direction and dodge. Once per jump. Enemy Step refills it.'),
    mv('b', 'wheel', 'Axe Cyclone', 'Tumble out of the sky like a saw and drag every foe down with you.', 'Get into the air near a foe and press guard. Once per jump.'),
    mv('b', 'flurry', 'Red Storm', 'Hack through a crowd without stopping. The last cut throws them up.', 'Lunge at a foe, then tap attack as fast as you can.'),
    mv('b', 'release', 'Round Trip', 'Throw both axes. They pull a crowd together, chew through it and fly back. Three stages: farther and longer.', 'Hold guard until it flashes, then attack while you still hold it.')
  ], {
    ms_b_taunt: {
      dur: 1.12, free: .84,
      pose: [[0, 'Sword_Attack', .1], [.2, 'Sword_Attack', .3], [.7, 'Sword_Attack', .335], [.84, 'Sword_Attack', 1.0], [1.12, 'Sword_Attack', 1.3]],
      beats: [[.14, (g, a) => swing(g, a)], [.62, (g, a) => { const p = a.ent.pos; sparks(g, a, V(p.x, p.y + 1.7, p.z), 16, { speed: [4, 11] }); }], [.78, (g, a) => g.msTauntPay(a)]],
      pay: (g, p) => { p.frenzyTimer = Math.max(p.frenzyTimer || 0, 4); }
    },
    ms_b_delay: {
      dur: 1.18, free: .84,
      body: cue([[0], [.1, { h: [0, -.06, 0], p: [.2], c: [-.2, .1] }], [.28, { h: [0, .05, -.03], p: [.16], c: [-.16, -.16] }], [.43, { h: [0, -.04, .04], c: [0, .1], b: [0, 0, .06] }], [.49, { h: [0, -.14, .07], c: [0, .22], b: [0, 0, .1] }], [.78, { h: [0, -.11, .05], c: [0, .16], b: [0, 0, .1] }], [1.18]]),
      pose: [[0, 'Sword_Regular_Combo', 1.04], [.16, 'Sword_Regular_Combo', 1.24], [.34, 'Sword_Regular_Combo', 1.43], [.44, 'Sword_Regular_Combo', 1.6], [.86, 'Sword_Regular_Combo', 1.92], [1.18, 'Sword_Regular_Combo', 2.25]],
      beats: [
        [.1, (g, a) => { swing(g, a, true); g.msForward(a, 2.4); if (a.local && g.fxGhost) g.fxGhost(.3); }],
        [.43, (g, a) => {
          g.msArc(a, { tilt: 1.3, r: 3.3, sweep: 3.5, dir: 1, width: .5, life: .6 }); g.msArc(a, { tilt: 1.75, r: 3.1, sweep: 3.4, dir: 1, width: .24, life: .34, at: .03 });
          g.msHit(a, { r: 4.6, dot: -.2, dmg: 2.7, heavy: true, cc: 'launch', opts: { vy: 11.6 }, did: 1 });
          g.msLand(a, 1.9, 1.2);
          const p = a.ent, f = fwdOf(p);
          for (let i = -2; i <= 2; i++) { const s = i * .42, x = p.pos.x + f.x * 1.9, z = p.pos.z + f.z * 1.9, c = Math.cos(s), n = Math.sin(s), dx = f.x * c + f.z * n, dz = f.z * c - f.x * n; g.msCut(a, x, .12, z, x + dx * 2.9, .12, z + dz * 2.9, .09, .45, { hold: .3, at: Math.abs(i) * .02 }); }
        }]
      ]
    },
    ms_b_step: {
      dur: .5, free: .34, air: true,
      step: { dist: 6, time: .21, home: 10, any: 1, arrive: (g, a, M) => {
        g.msArc(a, { tilt: .5, r: 2.5, sweep: 4.2, dir: 1, width: .5, life: .5 }); g.msArc(a, { tilt: -.5, r: 2.4, sweep: 4.2, dir: -1, width: .42, life: .45, at: .03 });
        swing(g, a, true); if (M.foe) g.msHit(a, { r: 2.9, dot: -.4, air: 2.4, dmg: 1.05, heavy: true, pop: 6.4 }); a.ent.vy = Math.max(a.ent.vy, 3.4);
      } },
      pose: [[0, 'Sword_Dash', .36], [.17, 'Sword_Dash', .6], [.21, 'Sword_Heavy_Combo', .3], [.3, 'Sword_Heavy_Combo', .5], [.5, 'Sword_Heavy_Combo', .7]],
      beats: []
    },
    ms_b_wheel: {
      dur: 1.0, free: .72, air: true, near: 7, fall: .42,
      flip: (a) => (a.down ? 0 : Math.min(1, (a.air || 0) / .1) * (a.air || 0) * 19),
      pose: [[0, 'Sword_Heavy_Combo', 2.5], [.4, 'Sword_Heavy_Combo', 2.52], [.42, 'Sword_Heavy_Combo', 2.74], [.7, 'Sword_Heavy_Combo', 3.05], [1.0, 'Sword_Heavy_Combo', 3.5]],
      body: cue([[0], [.4], [.42, { h: [0, -.06, 0], c: [0, .1] }], [.475, { h: [0, -.2, .05], c: [.1, .26], l: [.35, 0], a: [.06, 0, .08], b: [-.06, 0, -.1] }], [.72, { h: [0, -.15, .04], c: [.08, .18], l: [.25, 0], a: [.06, 0, .08], b: [-.06, 0, -.1] }], [1.0]]),
      start: (g, a) => { a.saw = 0; if (a.local) a.ent.vy = 5; },
      tick: (g, a, d) => {
        const p = a.ent; if (a.down) return;
        if (a.local && a.foe && real(a.foe) && flat(a.foe.pos, p.pos) > .8) p.yaw = Math.atan2(a.foe.pos.x - p.pos.x, a.foe.pos.z - p.pos.z);
        const f = fwdOf(p);
        if (a.local) {
          g._blAirT = 0; g._blFightAt = performance.now();
          // first up to where they are, then down through them
          const up = a.foe && real(a.foe) ? high(a.foe) - p.pos.y : 0; if (!a.dive && a.air < .3 && up > .4) p.vy = clamp(up * 14, 6, 20); else { if (!a.dive) a.dive = a.air + .1; p.vy = a.air < a.dive ? 3 : -14; }
          if (p.meshRoot) p.meshRoot.rotation.y = p.yaw;
          const x = p.pos.x, z = p.pos.z, gap = a.foe && real(a.foe) ? flat(a.foe.pos, p.pos) : 9, v = gap > 1.4 ? 7 : 1; p.pos.x += f.x * v * d; p.pos.z += f.z * v * d; if (g.worldClampMove) g.worldClampMove(p.pos, x, z);
        }
        if (g.isSimHost()) for (const m of g.monsters) {
          const c = m.cc; if (!real(m) || !c || c.st !== 1 || (m.isBoss && !m._open) || flat(m.pos, p.pos) > 4.2 || Math.abs(c.y - p.pos.y) > 4 || !(p.vy < -4 || !a.local)) continue;
          const k = 1 - Math.exp(-d * 13); c.y += (Math.max(.15, p.pos.y + .1) - c.y) * k; c.vy = -1; c.slam = false; c.hold = 0;
          m.pos.x += (p.pos.x + f.x * 1.5 - m.pos.x) * k * .6; m.pos.z += (p.pos.z + f.z * 1.5 - m.pos.z) * k * .6; if (m.targetPos) m.targetPos.set(m.pos.x, m.targetPos.y, m.pos.z);
        }
        if ((a.saw -= d) > 0) return; a.saw = .085; a.cut = (a.cut || 0) + 1;
        g.msArc(a, { tilt: 1.5 + (a.cut % 2 ? .16 : -.16), y: .95, r: 2.25, sweep: 5.6, dir: 1, width: .42, life: .26, pitch: a.cut * 1.9 });
        g.msHit(a, { r: 3.1, dot: -2, air: 2.3, dmg: .26, stun: .4 }); sound(g, a, 'sfx_swipe', 1 + (a.cut % 4) * .1, .12);
      },
      beats: [[.42, (g, a) => {
        if (g.fxThin) g.fxThin();
        g.msArc(a, { tilt: 1.4, r: 3.4, sweep: 3.5, dir: 1, width: .56, life: .6 });
        g.msHit(a, { r: 4.8, dot: -2, air: 3, dmg: 1.5, heavy: true, cc: 'slam', opts: { down: 1 }, did: 1 }); g.msLand(a, .9, 1.4);
      }]]
    },
    ms_b_flurry: {
      dur: 1.42, free: 1.16,
      pose: [[0, 'Sword_Heavy_Combo', .1], [.9, 'Sword_Heavy_Combo', 2.02], [.94, 'Sword_Attack', .7], [1.06, 'Sword_Attack', .9], [1.42, 'Sword_Attack', 1.2]],
      beats: [0, 1, 2, 3, 4, 5].map((i) => [.1 + i * .135, (g, a) => {
        if (g.fxThin) g.fxThin();
        const s = i % 2 ? -1 : 1; g.msArc(a, { tilt: s * (.2 + (i % 3) * .2), y: .9 + (i % 3) * .14, r: 2.5, sweep: 4, dir: s, width: .44, life: .32 });
        g.msHit(a, { r: 3.9, dot: -.15, dmg: .42, pin: 1.8, stun: .5, did: i === 2 ? 1 : 0 }); g.msForward(a, .45); swing(g, a, i % 2);
      }]).concat([[1.0, (g, a) => {
        if (g.fxThin) g.fxThin();
        g.msArc(a, { tilt: 1.35, r: 3.2, sweep: 3.6, dir: -1, width: .56, life: .6 }); g.msArc(a, { tilt: 1.75, r: 2.9, sweep: 3.4, dir: -1, width: .22, life: .32, at: .04 });
        g.msHit(a, { r: 4.6, dot: -.1, dmg: 1.5, heavy: true, cc: 'launch', opts: { vy: 12.6 } }); g.msLand(a, 1.3, .7);
      }]])
    },
    ms_b_release: {
      dur: 1.1, free: .9, mark: 11,
      start: (g, a) => { const n = (a.tier || 1) - 1; a.dur = [1.06, 1.36, 1.74][n]; a.free = a.dur - .16; },
      pose: [[0, 'OverhandThrow', .12], [.1, 'OverhandThrow', .25], [.18, 'OverhandThrow', .4], [.5, 'OverhandThrow', .8], [1.8, 'OverhandThrow', .98]],
      beats: [[.16, throwAxes]],
      stop: (g, a, cut) => { const A = a.axes; if (cut && A && A.t < A.out + A.stay) A.t = A.out + A.stay; }     // a dodge calls them back early
    }
  });

  /* =========================== RANGER ========================================== */
  const draw = [[0, 'OverhandThrow', .13], [.11, 'OverhandThrow', .21]];
  MS.add('ranger', [
    mv('r', 'taunt', 'Too Slow', 'Fold your arms and wait. Style rises, foes rush you and your stamina comes back.', 'Hold guard, then press the Breaker button. Pick a safe second.', { shout: 'TOO SLOW!' }),
    mv('r', 'delay', 'Arrowfall', 'Loose a sheaf at the sky. It rains on them for a second while you keep fighting.', 'Two shots, wait for the glint on your bow, then attack.'),
    mv('r', 'step', 'Wind Step', 'Dash any way you like through the air and put three arrows in the nearest foe as you go.', 'Jump or launch, hold a direction and dodge. Once per jump. Enemy Step refills it.'),
    mv('r', 'wheel', 'Rainstorm', 'Flip upside down and spin, raining arrows on everything below.', 'Get into the air near a foe and press guard. Once per jump.'),
    mv('r', 'flurry', 'Empty Quiver', 'Loose everything at arm\'s length. The last shot blows them back and carries you clear.', 'Lunge at a foe, then tap attack as fast as you can.'),
    mv('r', 'release', 'Heartseeker', 'One arrow through everything in its way. Three stages: wider, harder, and the last bursts along its whole path.', 'Hold guard until it flashes, then attack while you still hold it.')
  ], {
    ms_r_taunt: {
      dur: 1.12, free: .84, pose: [[0, 'Idle_FoldArms_Loop', .1], [1.12, 'Idle_FoldArms_Loop', 1.0]], beats: [[.78, (g, a) => g.msTauntPay(a)]],
      pay: (g) => { g.stamina = 100; }
    },
    ms_r_delay: {
      dur: .62, free: .36, mark: 15,
      pose: draw.concat([[.2, 'OverhandThrow', .24], [.26, 'Melee_Hook', .02], [.62, 'Melee_Hook', .04]]),
      lift: 1,
      beats: [[.2, (g, a) => {
        const p = a.ent, f = fwdOf(p), m = a.foe || g.msFoes(a, 15, .2)[0], c = m ? m.pos.clone() : V(p.pos.x + f.x * 7, 0, p.pos.z + f.z * 7), R = 3.5;
        for (let i = 0; i < 4; i++) { const x = p.pos.x + f.x * .5 + (i - 1.5) * .16, z = p.pos.z + f.z * .5; g.msCut(a, x, 1.5, z, x + (c.x - x) * .28, 9.5, z + (c.z - z) * .28, .055, .26, { hold: .05, at: i * .03 }); }
        swing(g, a); ring(g, a, c, .5, R, .9);
        for (let k = 0; k < 9; k++) g.msLater(.34 + k * .1, () => {
          const last = k === 8; if (m && real(m) && !last) { c.x += (m.pos.x - c.x) * .3; c.z += (m.pos.z - c.z) * .3; }
          for (let j = 0; j < (g._ultraLow ? 2 : last ? 7 : 4); j++) {
            const q = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R * .92, x = c.x + Math.cos(q) * r, z = c.z + Math.sin(q) * r;
            g.msCut(a, x - f.x * 1.6, 7.5, z - f.z * 1.6, x, .05, z, last ? .08 : .05, .2, { hold: .05, at: j * .018 });
            if (j < 2) sparks(g, a, V(x, .1, z), 4, { speed: [2, 6], life: [.1, .24] });
          }
          g.msHit(a, { at: c, r: R, y: 2, air: 6, dmg: last ? 1.1 : .27, heavy: last, stun: .55, pin: last ? null : 1.1, cc: last ? 'slam' : null, opts: { down: .9 }, did: k === 0 ? 1 : 0 });
          if (last) g.msLand(a, 0, .9, c); else if (k % 2 === 0) sound(g, a, 'sfx_swipe', 1.5 + k * .04, .09);
        });
      }]]
    },
    ms_r_step: {
      dur: .4, free: .26, air: true,
      step: { dist: 5.6, time: .24, during: (g, a, u) => {
        const p = a.ent; a.shot = a.shot || 0;
        const m = a.aim && real(a.aim) ? a.aim : (a.aim = g.msFoes(a, 14)[0]);
        if (m) { p.yaw = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z); if (p.meshRoot) p.meshRoot.rotation.y = p.yaw; }
        while (a.shot < 3 && u >= [.2, .5, .85][a.shot]) { if (m) { g.msShoot(a, m, { dmg: .5, stun: .35, pop: 3.4, fan: (a.shot - 1) * .3 }); sound(g, a, 'sfx_swipe', 1.5 + a.shot * .1, .13); } a.shot++; }
      }, arrive: (g, a) => { a.ent.vy = Math.max(a.ent.vy, 3); } },
      pose: [[0, 'Melee_Hook', .05], [.07, 'Melee_Hook', .0], [.14, 'Melee_Hook', .05], [.2, 'Melee_Hook', .0], [.4, 'Melee_Hook', .02]],
      beats: []
    },
    ms_r_wheel: {
      dur: 1.24, free: 1.12, air: true, near: 10, spin: [.12, .97, 3],
      // the turn back starts early enough to put her feet under her hips before the ground does
      flip: (a) => { const u = a.t < .16 ? a.t / .16 : a.t > .93 ? Math.max(0, 1 - (a.t - .93) / .2) : 1; return Math.PI * u * u * (3 - 2 * u); },
      body: cue([[0], [.14, { c: [-.42, .12], l: [-.35, 0], a: [.02, .34, .2], b: [-.02, -.06, -.1] }], [.55, { c: [-.34, .1], l: [-.3, 0], a: [.02, .4, .22], b: [-.02, -.08, -.08] }], [.93, { c: [-.42, .12], l: [-.35, 0], a: [.02, .34, .2], b: [-.02, -.06, -.1] }],
        [1.1, { h: [0, .02, 0], c: [-.2, .1], a: [0, .1, .16], b: [0, .02, .1] }], [1.24, { c: [-.16, .08], a: [0, .04, .12], b: [0, 0, .04] }]]),
      pose: [[0, 'Melee_Hook', .04]].concat(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [[.14 + i * .1, 'Melee_Hook', .0], [.19 + i * .1, 'Melee_Hook', .05]])),
      tick: (g, a, d) => {
        const p = a.ent; if (!a.local) return; g._blAirT = 0; g._blFightAt = performance.now();
        const top = Math.max(a.y0 || 0, 3.4), m = a.foe && real(a.foe) ? a.foe : (a.foe = g.msNearest(10));
        if (a.t > 1.1) return; p.vy = clamp((top - p.pos.y) * 8, -2, 11) + 26 * d;
        if (!m) return; const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, l = Math.hypot(dx, dz), x = p.pos.x, z = p.pos.z;
        if (l > .8) { a.go = (a.go || 0) + (1 - (a.go || 0)) * (1 - Math.exp(-14 * d)); const s = Math.min(6.5 * a.go * d, l - .8) / l; p.pos.x += dx * s; p.pos.z += dz * s; if (g.worldClampMove) g.worldClampMove(p.pos, x, z); }
      },
      beats: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [.17 + i * .1, (g, a) => {
        const p = a.ent, y = (p.pos.y || 0) + .7, l = g.msFoes(a, 5), last = i === 8;
        for (let j = 0; j < (g._ultraLow ? 2 : 5); j++) {
          const m = l[(i + j) % Math.max(1, l.length)], q = i * 1.9 + j * 1.257, r = 1.2 + (j % 3) * 1.2, t = m && j < l.length ? V(m.pos.x, Math.max(.1, high(m) + .7), m.pos.z) : V(p.pos.x + Math.cos(q) * r, .05, p.pos.z + Math.sin(q) * r);
          g.msCut(a, p.pos.x + Math.cos(q) * .35, y, p.pos.z + Math.sin(q) * .35, t.x, t.y, t.z, .055, .17, { hold: .05, at: j * .012 }); if (t.y < .1) sparks(g, a, t, 3, { speed: [2, 6], life: [.1, .22] });
        }
        g.msHit(a, { r: 4.6, dot: -2, air: 6, dmg: last ? .8 : .3, heavy: last, stun: .5, pin: 1.6, pop: 2.6, cc: last ? 'launch' : null, opts: { vy: 9.5 }, did: i === 2 ? 1 : 0 });
        sound(g, a, 'sfx_swipe', 1.4 + (i % 3) * .12, .12); if (last && a.local) { p.vy = 5; p.cooldowns[1] = Math.min(p.cooldowns[1] || 0, .05); }
      }])
    },
    ms_r_flurry: {
      dur: 1.2, free: .98, mark: 9,
      pose: [[0, 'Melee_Hook', .05]].concat(...[0, 1, 2, 3, 4, 5, 6].map((i) => [[.05 + i * .085, 'Melee_Hook', .0], [.09 + i * .085, 'Melee_Hook', .05]]), [[.68, 'OverhandThrow', .15], [.76, 'OverhandThrow', .22], [.82, 'Melee_Hook', .0], [1.2, 'Melee_Hook', .03]]),
      beats: [0, 1, 2, 3, 4, 5, 6].map((i) => [.05 + i * .085, (g, a) => {
        const l = g.msFoes(a, 8, .1), m = l[i % Math.max(1, l.length)]; g.msShoot(a, m, { dmg: .46, stun: .5, pin: 2.6, did: i === 2 ? 1 : 0, fan: Math.sin(i * 2.2) * .22, speed: 40 });
        sound(g, a, 'sfx_swipe', 1.5 + i * .06, .13);
      }]).concat([[.82, (g, a) => {
        const p = a.ent, f = fwdOf(p), t = tint(p);
        for (let i = -2; i <= 2; i++) { const s = i * .2, c = Math.cos(s), n = Math.sin(s), dx = f.x * c + f.z * n, dz = f.z * c - f.x * n; g.msCut(a, p.pos.x + dx * .8, 1.15, p.pos.z + dz * .8, p.pos.x + dx * 7, 1.05, p.pos.z + dz * 7, .13 - Math.abs(i) * .03, .3, { hold: .1 }); }
        if (g.vfxShock) g.vfxShock(V(p.pos.x + f.x * 1.1, 1.1, p.pos.z + f.z * 1.1), 2.6, .7, t[0], t[1], { axis: f.clone(), dur: .28, r0: .25 });
        g.msHit(a, { r: 6.4, dot: .55, dmg: 1.2, heavy: true, hurl: 6.4, kb: 28, bowl: .6, stun: .8 }); g.msLand(a, .8, .7); swing(g, a, true);
        a.kick = .24; a.dir = f;
      }]]),
      tick: (g, a, d) => { if (!a.local || !(a.kick > 0)) return; a.kick -= d; const p = a.ent.pos, x = p.x, z = p.z, s = 16 * Math.max(0, a.kick / .24) * d * 1.4; p.x -= a.dir.x * s; p.z -= a.dir.z * s; if (g.worldClampMove) g.worldClampMove(p, x, z); if (g.resolveObstacleCollisions) g.resolveObstacleCollisions(p, .55); }
    },
    ms_r_release: {
      dur: .92, free: .6, mark: 16,
      pose: draw.concat([[.2, 'OverhandThrow', .225], [.24, 'Melee_Hook', .0], [.92, 'Melee_Hook', .03]]),
      body: cue([[0], [.2, { h: [0, -.05, .02], c: [0, -.03] }], [.24, { h: [0, -.05, 0], c: [0, -.04] }], [.3, { h: [0, -.1, -.06], c: [.1, -.15], r: [.3, 0], b: [0, 0, -.1] }], [.6, { h: [0, -.07, -.04], c: [.06, -.08], r: [.15, 0], b: [0, 0, -.1] }], [.92]]),
      beats: [[.24, (g, a) => {
        const n = a.tier || 1, p = a.ent, f = fwdOf(p), t = tint(p), L = 15, w = [1, 1.4, 1.9][n - 1], y = 1.2;
        g.msCut(a, p.pos.x + f.x * .7, y, p.pos.z + f.z * .7, p.pos.x + f.x * L, y, p.pos.z + f.z * L, .1 + n * .06, .42 + n * .08, { hold: .22 });
        if (n > 1) for (const s of [-1, 1]) g.msCut(a, p.pos.x + f.x, y, p.pos.z + f.z, p.pos.x + f.x * L * .9 + f.z * s * w * .7, y - .2, p.pos.z + f.z * L * .9 - f.x * s * w * .7, .05, .4, { hold: .15, at: .02 });
        for (let i = 0; i < n + 1; i++) if (g.vfxShock) { const q = 1.2 + i * 2.6; g.vfxShock(V(p.pos.x + f.x * q, y, p.pos.z + f.z * q), 1 + n * .35, .5, t[0], t[1], { axis: f.clone(), dur: .3, r0: .3 }); }
        g.msShoot(a, null, { dir: f, speed: 62, life: .24 });
        g.msHit(a, { r: L, line: w, dot: 0, air: 2.6, dmg: [1.5, 2.3, 2.3][n - 1], heavy: true, stun: .9, cc: n === 2 ? 'slam' : null, opts: { down: 1 }, kb: 8, did: 1 });
        swing(g, a, true); g.msLand(a, .6, .4 + n * .2);
        if (n === 3) {
          if (a.local && g.slowMo) g.slowMo(.45, .14);
          const o = p.pos.clone();
          for (let i = 0; i < 6; i++) g.msLater(.22 + i * .05, () => {
            const c = V(o.x + f.x * (2 + i * 2.4), 0, o.z + f.z * (2 + i * 2.4)); g.msCut(a, c.x, .1, c.z, c.x + f.x * .5, 5.4, c.z + f.z * .5, .16, .36, { hold: .2 }); ring(g, a, c, .3, 2.1, .3);
            sparks(g, a, V(c.x, .3, c.z), 8, { dir: V(0, 1, 0), cone: .3, speed: [5, 12] }); g.msHit(a, { at: c, r: 1.7, y: 1, air: 4, dmg: .75, heavy: true, cc: 'launch', opts: { vy: 12 } }); if (i % 2 === 0) sound(g, a, 'sfx_impact', .9 + i * .06, .14);
          });
        }
      }]]
    }
  });

  /* =========================== ARCANIST ======================================== */
  // An arc drawn around a foe leaves its gap on the camera's side, so the foe is never behind it.
  const away = (g, c) => Math.atan2(c.x - g.camera.position.x, c.z - g.camera.position.z);
  // While the star pulls, one arc leads and a thin one trails it. The full halo belongs to the burst.
  const well = (g, a, c, r, k, y) => {
    const s = k % 2 ? 1 : -1, w = away(g, c);
    g.msArc(a, { x: c.x, z: c.z, abs: true, y, yaw: w + s * .5, tilt: s * .3, r: r * 1.35, sweep: 4.4, dir: s, width: .4, life: .42 });
    g.msArc(a, { x: c.x, z: c.z, abs: true, y, yaw: w - s * .4, tilt: -s * 1.05, r: r * .82, sweep: 3.4, dir: -s, width: .15, life: .22, at: .02 });
  };
  MS.add('arcanist', [
    mv('a', 'taunt', 'Is That All', 'Yawn at them. Style rises, foes rush you and your spells come back 2 seconds sooner.', 'Hold guard, then press the Breaker button. Pick a safe second.', { shout: 'IS THAT ALL?' }),
    mv('a', 'delay', 'Hollow Star', 'Tear a hole that drags everyone together, then bursts. You are free to move while it pulls.', 'Two attacks, wait for the glint on your staff, then attack.'),
    mv('a', 'step', 'Elsewhere', 'Step out of the air and appear behind a foe. The place you left bursts.', 'Jump or launch, hold a direction and dodge. Once per jump. Enemy Step refills it.'),
    mv('a', 'wheel', 'Moonfall', 'Hang in the air, gather a moon above them and drop it.', 'Get into the air near a foe and press guard. Once per jump.'),
    mv('a', 'flurry', 'Comet Chain', 'Throw crescent after crescent. Each finds its own foe. The last cuts through all of them.', 'Lunge at a foe, then tap attack as fast as you can.'),
    mv('a', 'release', 'Stopped Hour', 'Time stops around you, and every cut lands at once when it starts again. Three stages: wider and longer.', 'Hold guard until it flashes, then attack while you still hold it.')
  ], {
    ms_a_taunt: {
      dur: 1.12, free: .84, pose: [[0, 'Idle_Talking_Loop', .2], [1.12, 'Idle_Talking_Loop', 1.4]], beats: [[.78, (g, a) => g.msTauntPay(a)]],
      pay: (g, p) => { for (const k of [2, 3, 4]) if (p.cooldowns[k] > 0) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - 2); }
    },
    ms_a_delay: {
      dur: .7, free: .42, mark: 13,
      body: cue([[0], [.14, { h: [0, .02, -.03], p: [-.1], c: [-.22, -.1] }], [.24, { h: [0, -.05, .04], p: [.06], c: [.12, .1] }], [.3, { h: [0, -.09, .05], c: [.16, .14], a: [0, 0, 0], b: [0, 0, .06] }], [.5, { h: [0, -.05, .03], c: [.08, .08], b: [0, 0, .04] }], [.7]]),
      pose: [[0, 'Sword_Attack', .14], [.16, 'Sword_Attack', .32], [.26, 'Sword_Attack', .46], [.5, 'Sword_Attack', .62], [.7, 'Sword_Attack', .95]],
      beats: [[.24, (g, a) => {
        const p = a.ent, f = fwdOf(p), m = a.foe || g.msFoes(a, 13, .2)[0], c = m ? V(m.pos.x, 0, m.pos.z) : V(p.pos.x + f.x * 6, 0, p.pos.z + f.z * 6), R = 6.2;
        swing(g, a, true); ring(g, a, c, R, .6, .5); if (g.ccArea) g.ccArea(c, R, 'vacuum', { dur: .85, str: 24, stop: .8 }, p);
        for (let k = 0; k < 8; k++) g.msLater(k * .1, () => { well(g, a, c, 1.25 + (k % 2) * .15, k, 1.25); if (k % 2) g.msHit(a, { at: c, r: 3.4, y: 1, air: 3.4, dmg: .28, stun: .6, did: k === 1 ? 1 : 0 }); if (k % 3 === 0) { ring(g, a, c, 3.6, .5, .3); sound(g, a, 'sfx_swipe', .7 + k * .05, .12); } });
        g.msLater(.9, () => {
          const t = tint(p); for (let i = 0; i < 4; i++) g.msArc(a, { x: c.x, z: c.z, abs: true, y: 1.1, yaw: away(g, c) + [0, .35, -.35, .1][i], tilt: [0, .7, -.7, 1.5][i], r: 3.4, sweep: [5.4, 4.4, 4.4, 3.6][i], dir: i % 2 ? -1 : 1, width: [.4, .3, .3, .2][i], life: [.5, .36, .36, .28][i], at: i * .015 });
          if (g.vfxShock) g.vfxShock(V(c.x, 0, c.z), 4.2, 1.4, t[0], t[1], { dur: .36 }); g.msHit(a, { at: c, r: 4.2, y: 1, air: 4, dmg: 1.7, heavy: true, cc: 'launch', opts: { vy: 11 }, stun: .6 }); g.msLand(a, 0, 1, c);
        });
      }]]
    },
    ms_a_step: {
      dur: .34, free: .18, air: true,
      step: { dist: 7, time: .07, home: 10, any: 1, past: 1.7, arrive: (g, a, M) => {
        const p = a.ent, c = M.from.clone(), y = Math.max(0, c.y - 1), foe = M.foe;
        if (foe && real(foe)) { p.yaw = Math.atan2(foe.pos.x - p.pos.x, foe.pos.z - p.pos.z); if (p.meshRoot) p.meshRoot.rotation.y = p.yaw; g._blLast = foe; }
        p.vy = Math.max(p.vy, 4.4); if (g.fxGhost) g.fxGhost(.26); sparks(g, a, V(p.pos.x, p.pos.y + 1, p.pos.z), 10); sound(g, a, 'chime', 1.5, .1);
        g.msLater(.1, () => { for (let i = 0; i < 3; i++) g.msArc(a, { x: c.x, z: c.z, abs: true, y: y + 1, yaw: i * 2.1, tilt: [.2, .9, -.9][i], r: 2.5, sweep: 5, dir: 1, width: .4, life: .4, at: i * .02 }); g.msHit(a, { at: c, y, r: 3.4, air: 3.2, dmg: .9, heavy: true, pop: 7, stun: .5 }); });
      } },
      pose: [[0, 'Spell_Simple_Enter', .1], [.07, 'Spell_Simple_Shoot', .05], [.34, 'Spell_Simple_Shoot', .3]],
      beats: []
    },
    ms_a_wheel: {
      dur: 1.12, free: .92, air: true, near: 11,
      body: cue([[0], [.2, { h: [0, .03, 0], c: [-.12, -.14], a: [.02, .24, .16], b: [0, -.04, -.08] }], [.62, { h: [0, .04, 0], c: [-.14, -.18], a: [.02, .28, .18], b: [0, -.06, -.08] }], [.78, { h: [0, -.04, .04], c: [.08, .2], a: [0, .06, .06], b: [0, 0, -.1] }], [.95, { c: [.04, .1], a: [0, .04, .04], b: [0, 0, -.06] }], [1.12]]),
      pose: [[0, 'Sword_Attack', .1], [.18, 'Sword_Attack', .31], [.62, 'Sword_Attack', .335], [.72, 'Sword_Attack', .47], [.9, 'Sword_Attack', .6], [1.12, 'Sword_Attack', .8]],
      start: (g, a) => { const m = a.foe || g.msFoes(a, 11)[0]; a.foe = m; a.c = m ? V(m.pos.x, 0, m.pos.z) : a.ent.pos.clone().addScaledVector(fwdOf(a.ent), 4); a.m = 0; },
      tick: (g, a, d) => {
        const p = a.ent, c = a.c;
        if (a.local && a.t < .95) { g._blAirT = 0; g._blFightAt = performance.now(); p.vy = clamp((Math.max(a.y0 || 0, 2.2) - p.pos.y) * 7, -2, 6) + 26 * d; p.yaw = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); if (p.meshRoot) p.meshRoot.rotation.y = p.yaw; }
        if (a.t < .6 && a.foe && real(a.foe)) { c.x += (a.foe.pos.x - c.x) * Math.min(1, d * 8); c.z += (a.foe.pos.z - c.z) * Math.min(1, d * 8); }
        if (a.t > .8 || (a.m -= d) > 0) return; a.m = .045; a.n = (a.n || 0) + 1;
        const u = clamp((a.t - .62) / .16, 0, 1), y = 5.2 - 4 * u * u, r = .5 + 1.2 * clamp(a.t / .5, 0, 1);
        // one crescent gathers it; the other two close the moon only once it falls
        const w = away(g, c), full = a.t >= .6;
        g.msArc(a, { x: c.x, z: c.z, abs: true, y, yaw: w + Math.sin(a.n * .9) * .5, tilt: a.n * .42, r, sweep: full ? 5.4 : 3.6, dir: 1, width: .5, life: .2 });
        if (full) for (let i = 0; i < 2; i++) g.msArc(a, { x: c.x, z: c.z, abs: true, y, yaw: w, tilt: i ? 1.1 : -1.1, r: r * .94, sweep: 4.4, dir: i ? 1 : -1, width: .26, life: .15 });
      },
      beats: [[.1, (g, a) => { ring(g, a, a.c, 4.2, .8, .55); swing(g, a); if (g.ccArea) g.ccArea(a.c, 5, 'vacuum', { dur: .55, str: 14, stop: 1 }, a.ent); }], [.78, (g, a) => {
        const c = a.c, t = tint(a.ent); g.msHit(a, { at: c, r: 4.6, y: 2, air: 7, dmg: 2.5, heavy: true, cc: 'slam', opts: { down: 1.2 }, did: 1 }); g.msLand(a, 0, 1.5, c);
        for (let i = 0; i < 3; i++) g.msArc(a, { x: c.x, z: c.z, abs: true, y: .4 + i * .3, yaw: away(g, c) + (i - 1) * .3, tilt: (i - 1) * .16, r: 3.2 + i * .6, sweep: 5.6 - i * .5, dir: i % 2 ? -1 : 1, width: [.42, .3, .2][i], life: [.5, .38, .3][i], at: i * .03 });
        if (g.vfxShock) g.vfxShock(V(c.x, 0, c.z), 5, 1.5, t[0], t[1], { dur: .4 });
      }]]
    },
    ms_a_flurry: {
      dur: 1.24, free: 1.0, mark: 12,
      pose: [[0, 'Sword_Heavy_Combo', .12], [.76, 'Sword_Heavy_Combo', 1.95], [.8, 'Sword_Attack', .26], [.88, 'Sword_Attack', .46], [1.24, 'Sword_Attack', .7]],
      beats: [0, 1, 2, 3, 4, 5, 6].map((i) => [.07 + i * .1, (g, a) => {
        const l = g.msFoes(a, 13, -.1), m = l[i % Math.max(1, l.length)], s = i % 2 ? 1 : -1; g.msArc(a, { tilt: s * .4, r: 1.7, sweep: 3.4, dir: s, width: .34, life: .26 });
        g.msShoot(a, m, { wave: .62, speed: 26, dmg: .48, stun: .5, pin: 3, fan: s * (.5 + (i % 3) * .25), did: i === 2 ? 1 : 0 }); swing(g, a);
      }]).concat([[.88, (g, a) => {
        const p = a.ent, f = fwdOf(p);
        for (let i = 0; i < 4; i++) g.msLater(i * .045, () => g.msArc(a, { x: p.pos.x + f.x * i * 2, z: p.pos.z + f.z * i * 2, tilt: .06, y: 1, r: 2.3 + i * .35, sweep: 2.8, dir: i % 2 ? 1 : -1, width: .5, life: .42 }));
        g.msHit(a, { r: 9, line: 2.6, dot: 0, air: 2.6, dmg: 1.5, heavy: true, hurl: 7, kb: 22, bowl: .5, stun: .7 }); swing(g, a, true);
      }]])
    },
    ms_a_release: {
      dur: 1.3, free: 1.1, mark: 12,
      start: (g, a) => { const n = (a.tier || 1) - 1; a.R = [4.6, 6.2, 8][n]; a.hold = [.55, .85, 1.25][n]; a.dur = a.hold + .62; a.free = a.hold + .34; a.c = a.ent.pos.clone(); a.stop = []; },
      pose: [[0, 'Sword_Attack', .12], [.12, 'Sword_Attack', .31], [.2, 'Sword_Attack', .48], [.4, 'Sword_Block', .22], [2, 'Sword_Block', .56]],
      beats: [[.18, (g, a) => {
        const p = a.ent, c = a.c = p.pos.clone(), n = a.tier || 1; ring(g, a, c, .4, a.R, .4); g.msLand(a, .8, .5); sound(g, a, 'chime', .5, .3);
        if (a.local && g.fxDim) g.fxDim(.72, a.hold - .05, .35);
        for (const m of g.monsters) {
          if (!real(m) || flat(m.pos, c) > a.R + (m._bodyR || 0) || high(m) > 7) continue; a.stop.push(m);
          if (m.isBoss && !m._open) continue;
          const s = a.hold * (m.isElite ? .5 : 1); m._hl = Math.max(m._hl || 0, s); m.stunTimer = Math.max(m.stunTimer || 0, s + .3); if (g.isSimHost() && m.cc && m.cc.st === 1) g.ccApply(m, 'hold', { dur: s }, p);
        }
        const k = Math.min(g._ultraLow ? 8 : 22, a.stop.length * 4 + n * 3);
        for (let i = 0; i < k; i++) g.msLater(.06 + i / k * (a.hold - .16), () => {
          const m = a.stop[i % Math.max(1, a.stop.length)], q = Math.random() * 6.283, o = m && real(m) ? V(m.pos.x, g.msChest(m), m.pos.z) : V(c.x + Math.cos(q) * a.R * .6, 1.2, c.z + Math.sin(q) * a.R * .6), l = 1.3 + Math.random() * 1.5, up = (Math.random() - .5) * 1.6;
          g.msCut(a, o.x - Math.cos(q) * l, o.y - up, o.z - Math.sin(q) * l, o.x + Math.cos(q) * l, o.y + up, o.z + Math.sin(q) * l, .04 + Math.random() * .03, Math.max(.25, a.hold * (1 - i / k) + .2), { hold: .75 }); if (i % 4 === 0) sound(g, a, 'sfx_swipe', 1.6 + i * .02, .08);
        });
        g.msLater(a.hold, () => {
          ring(g, a, c, a.R, .5, .25); let hit = 0;
          for (const m of a.stop) if (real(m)) { hit++; m._hl = 0; const dx = m.pos.x - c.x, dz = m.pos.z - c.z, d = Math.hypot(dx, dz) || .01; g.msHurt(a, m, { dmg: [1.5, 2.4, 3.5][n - 1], heavy: true, stun: .8, cc: n === 3 ? 'launch' : n === 2 ? 'slam' : null, opts: { vy: 12.5, down: 1 }, kb: n < 3 ? 9 : 0 }, dx, dz, d); }
          if (hit) g.msHitDone(a, { did: 1 }); if (a.local && g.cameraKick) g.cameraKick(V(c.x, 0, c.z), 1 + n * .4); sound(g, a, 'sfx_impact', .8, .3);
        });
      }]]
    }
  });

  const GP = ChronoRiftCoOpGame.prototype, up = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) { const r = up.apply(this, arguments); if (this._msAxes && this._msAxes.length) tickAxes(this, dt);
    // the first version of Frenzy drew a see-through tube round the hero; mmo_overdrive.js draws the real aura
    const F = this.frenzyAuraGroup; if (F && F.children[1]) F.children[1].visible = false;
    return r; };
})();
