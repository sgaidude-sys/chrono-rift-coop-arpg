/* =============================================================================
 * Chrono-Rift — the boss opening (test variant): Ignaroth attacks the Rift Breach
 *
 *  Half of brand-new players (kept per device in cr_opb; ?bossopen=1 / =0 forces it) get this
 *  version of the first fight; the other half get the current one, so the stats can compare them
 *  (mmo_track.js sends op 3 for this variant, op 2 for the other).
 *
 *  The fight (new opening only, mmo_prologue.js):
 *   1. The usual rift spawns: the first kill still lands in seconds.
 *   2. After the second kill Ignaroth descends behind the breach (a scaled-down, level-1 version of
 *      the world boss, with the giant mechanics from mmo_giants.js), AI heroes join, and small rift
 *      spawns keep coming so there is always something quick to kill.
 *   3. Break a wing (hit it from the side), or bring it to ~70% health, or hold out ~35 s: it is
 *      DRIVEN OFF, flies away, and the hook appears: "Hunt it down · Level 28 · Scorched Badlands".
 *   4. Then the current opening carries on (first hunt right there, Alpha, Elric's quests).
 *  Phones: the dragon model starts loading with the fight, one AI ally instead of two, light effects
 *  (mmo_bossfx.js phone tier), and below ~15 fps the dragon breaks off early.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const isTouch = () => !!(document.body && document.body.classList.contains('touch-ui')) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* blocked */ } } };

  // ---- which opening this player gets (decided once, for new players only) ----
  const force = new URLSearchParams(location.search).get('bossopen');
  let v = ls.get('cr_opb');
  if (force === '1' || force === '0') v = force;
  else if (v !== '1' && v !== '0' && window.CR_FIRST) { v = Math.random() < 0.5 ? '1' : '0'; ls.set('cr_opb', v); }
  window.CR_OPB = v === '1';

  const WB = () => { const z = (M.ZONES || []).find((q) => q.worldBoss && q.worldBoss.type === 'ember_wyrm'); return z && z.worldBoss; };
  const FIGHT_S = 35;

  function banner(title, count, frac, cls) {
    const b = document.getElementById('cr-op-banner'); if (!b) return;
    b.querySelector('.t').textContent = title;
    b.querySelector('.c').textContent = count || '';
    const i = b.querySelector('i'); if (i) i.style.width = Math.round(Math.max(0, Math.min(1, frac || 0)) * 100) + '%';
    b.className = 'on' + (cls ? ' ' + cls : '');
    void b.offsetWidth; if (cls && /pop/.test(cls)) b.classList.add('pop');
  }

  const orig = { startPrologue: GP.startPrologue, finishPrologue: GP.finishPrologue, updateMMOWorld: GP.updateMMOWorld, bossHit: GP.bossHit };

  Object.assign(GP, {
    startPrologue() {
      const r = orig.startPrologue.apply(this, arguments);
      const O = this._op;
      if (O && O.v2 && window.CR_OPB) {
        O.boss = { state: 'wait', t: 0 };
        // start the dragon model now: it is needed in ~8 s
        const wb = WB(); if (wb && wb.model && this.ensureMobModel) { try { this.ensureMobModel(wb.model, () => {}); } catch (e) { /* loads on spawn */ } }
      }
      return r;
    },

    // the breach is only "held" once the dragon has been driven off
    finishPrologue() {
      const O = this._op;
      if (O && O.boss && O.boss.state !== 'done' && !O.done) {
        if (O.boss.state === 'wait') this.opWyrmArrive();
        return;
      }
      return orig.finishPrologue.apply(this, arguments);
    },

    opWyrmArrive() {
      const O = this._op, B = O && O.boss; if (!B || B.state !== 'wait') return;
      const wb = WB(); if (!wb) { B.state = 'done'; return; }
      B.state = 'fight'; B.t = 0; B.waveT = 3;
      const toward = new THREE.Vector3(O.C.x - O.P.x, 0, O.C.z - O.P.z).normalize();
      const x = O.C.x + toward.x * 14, z = O.C.z + toward.z * 14;
      const L = this.player.level || 1;
      const def = Object.assign({}, wb, {
        lv: L + 1, height: 13, hover: 4.5, adds: 'meadow_slime',
        phases: [{ hp: 1, gap: 3.4, rotation: ['diveburn', 'meteors', 'diveburn', 'barrage'] }],
        names: { diveburn: 'Dive Burn', meteors: 'Firestorm', barrage: 'Flame Breath' }
      });
      const m = this.createWorldMob('op_wyrm_' + Date.now().toString(36), { type: 'ember_wyrm', name: 'Ignaroth', level: L + 1, bossDef: def }, x, z, null);
      m._opWyrm = true; m.isAdd = true;
      // a short fight: health tuned to a level-1 hero, hits that sting but never kill
      m.maxHp = Math.max(400, Math.round(M.mobHp(Math.max(1, L)) * 45)); m.hp = m.maxHp;
      m.dmg = Math.max(1, Math.round(M.mobDmg(Math.max(1, L)) * 0.9));
      const S = this.giantOf && this.giantOf(m);
      if (S) {
        S.told = true;                                                   // its own intro below
        S.parts.forEach((p) => { p.max = p.hp = Math.round(m.maxHp * (p.effect === 'wing' ? 0.05 : 0.07)); });
      }
      m.yaw = Math.atan2(O.P.x - x, O.P.z - z);
      m.bossState = { phase: 0, rot: 0, cd: 2.6, cast: 0, engaged: true, resetT: 0, swing: 1.5 };
      if (this.onBossEngaged) this.onBossEngaged(m);
      B.m = m; B.hp0 = m.maxHp;
      // phones: the banner already says what to hit; the parts panel would crowd the top of the screen
      if (!document.getElementById('cr-bossop-css')) { const st = document.createElement('style'); st.id = 'cr-bossop-css'; st.textContent = 'body.cr-bossop.touch-ui #cr-giant { display: none !important; }'; document.head.appendChild(st); }
      document.body.classList.add('cr-bossop');
      // AI heroes answer the call (one on phones: they are the costliest thing on screen)
      B.squad = this.mmoState ? this.mmoState.squad : undefined;
      try { if (this.spawnAICompanions) this.spawnAICompanions(isTouch() ? 1 : 2); } catch (e) { /* allies are a bonus */ }
      if (this.mmoState) this.mmoState.squad = B.squad;
      // arrival
      if (this.spawnVFXFlipbook) { this.spawnVFXFlipbook('vortex', new THREE.Vector3(x, 0, z), 12, 1.3, 0xff6a2a); }
      this.screenShake = Math.max(this.screenShake || 0, 0.8);
      if (this.slowMo) this.slowMo(0.35, 0.9);
      if (this.epicCallout) this.epicCallout('IGNAROTH, THE EMBER WYRM', '#ff7a3d');
      banner('IGNAROTH ATTACKS THE BREACH!', 'Hit its wings from the side · dodge the red line', 0, 'danger pop');
      if (this.audio && this.audio.playSpell) this.audio.playSpell('ult');
      if (this.haptic) this.haptic([40, 30, 60]);
    },

    opWyrmRetreat(why) {
      const O = this._op, B = O && O.boss; if (!B || B.state !== 'fight') return;
      B.state = 'leaving'; B.leaveT = 0; B.why = why;
      const m = B.m;
      if (m) { m.bossState = Object.assign(m.bossState || {}, { cast: 99 }); m._dash = null; }
      if (this.epicCallout) this.epicCallout(why === 'wing' ? 'WING BROKEN · IGNAROTH RETREATS!' : 'IGNAROTH RETREATS!', '#ffd56b');
      banner('YOU DROVE OFF THE EMBER WYRM!', 'Hunt it down · Level 28 · Scorched Badlands', 1, 'gold done pop');
      if (window.CR_HAPPY) window.CR_HAPPY();
      if (this.slowMo) this.slowMo(0.4, 0.8);
    },

    bossHit(m, mult, label) {
      // the opening dragon hurts, but a first-minute hero never falls to it
      if (m && m._opWyrm) {
        const p = this.player, cap = Math.round((p.maxHp || 500) * 0.18);
        const dmg = Math.round(m.dmg * mult);
        if (p.dodgeTimer > 0) return orig.bossHit.call(this, m, mult, label);
        if (dmg > cap && m.dmg > 0) mult = cap / m.dmg;
        if ((p.hp || 0) - Math.round(m.dmg * mult) < p.maxHp * 0.25) mult = 0.01;
      }
      return orig.bossHit.call(this, m, mult, label);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateBossOpening(dt); } catch (e) { if (!this._boErr) { this._boErr = true; console.warn('[bossopen]', e); } }
    },

    updateBossOpening(dt) {
      const O = this._op, B = O && O.boss; if (!B) return;
      if (B.state === 'wait') {
        B.t += dt;
        // after the second kill (and its loot banner), or ~11 s in at the latest
        if (O.kills >= 2 && B.k2 == null) B.k2 = B.t;
        if ((B.k2 != null && B.t - B.k2 > 2.4) || B.t > 11) this.opWyrmArrive();
        return;
      }
      const m = B.m;
      if (B.state === 'fight') {
        B.t += dt;
        const S = m && m.giant;
        const frac = m ? m.hp / m.maxHp : 0;
        const broke = S && S.parts.some((p) => p.broken);
        banner('★ DRIVE OFF IGNAROTH', broke ? 'Wing broken!' : `Hit its wings from the side · ${Math.max(0, Math.ceil(FIGHT_S - B.t))}s`, Math.max(B.t / FIGHT_S, (1 - frac) / 0.3), 'danger');
        // something quick to kill the whole time: a couple of rift spawns at the breach
        B.waveT -= dt;
        const live = O.mobs.filter((x) => !x.dead).length;
        if (B.waveT <= 0 && live < 2 && this.prologueWave) { B.waveT = 6; O.wave = (O.wave || 2) + 1; this.prologueWave([['meadow_slime', 1], ['field_rat', 1]], 1.1); }
        const slow = window.CR_FPS && CR_FPS.now && CR_FPS.now < 15 && B.t > 8;
        if (!m || m.dead || broke || frac <= 0.7 || B.t >= FIGHT_S || slow) this.opWyrmRetreat(broke ? 'wing' : (slow ? 'fps' : 'hp'));
        return;
      }
      if (B.state === 'leaving') {
        B.leaveT += dt;
        if (m && !m.dead) {
          // climb and fly off over the Meadows
          const away = new THREE.Vector3(m.pos.x - O.P.x, 0, m.pos.z - O.P.z).normalize();
          m.hover = 4.5 + B.leaveT * B.leaveT * 9;
          m.pos.x += away.x * dt * (8 + B.leaveT * 16); m.pos.z += away.z * dt * (8 + B.leaveT * 16);
          m.yaw = Math.atan2(away.x, away.z);
        }
        if (B.leaveT > 2.6) {
          if (m) { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); }
          try { if (this.spawnAICompanions) this.spawnAICompanions(0); } catch (e) { /* none */ }
          if (this.mmoState) this.mmoState.squad = B.squad;
          B.state = 'done';
          document.body.classList.remove('cr-bossop');
          O.kills = Math.max(O.kills, 4);
          this.finishPrologue();
        }
      }
    }
  });
})();
