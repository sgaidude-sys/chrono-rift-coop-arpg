/* =============================================================================
 * Chrono-Rift — class kits (combat upgrade, phase 5)
 *
 *  Builds each class's signature combo tools on top of the shared crowd-control
 *  physics (mmo_cc.js) and the directional moves (mmo_moves.js):
 *
 *  Berserker  • METEOR CRASH: Crusher Leap (3) used while airborne (after a
 *               Rising Strike or a jump) plummets and detonates a bigger slam
 *               that spikes everything in 6.5 m.
 *  Vanguard   • Aegis Rush (3) PLOUGHS through: every enemy along the charge is
 *               knocked aside and down.
 *             • SHIELD COUNTER: a Perfect Guard releases a counter-shockwave
 *               (5 m, 120% damage, knocks foes down, posture damage to bosses).
 *  Ranger     • HOVER FIRE: basic shots fired in mid-air keep the Ranger aloft
 *               for a moment (1.6 s per jump) and pop grounded targets up into a
 *               juggle.
 *  Arcanist   • SUSPENDED IN TIME: Time Sanctuary (4) lifts the foes inside the
 *               dome and freezes them in mid-air for 2.5 s, a free juggle window
 *               for the whole party.
 *
 *  Sync: kit effects ride on the casts every client already replays
 *  ('combat_action'); the Shield Counter is announced the same way.
 * ============================================================================= */
(function () {
  'use strict';
  const HOVER_BUDGET = 1.6;

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    useSkill: GP.useSkill, perfectParry: GP.perfectParry, applyDamageToMonster: GP.applyDamageToMonster,
    updateMMOWorld: GP.updateMMOWorld
  };
  const _v = new THREE.Vector3();

  Object.assign(GP, {
    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      if (slot === 'kit_counter') { if (actor && actor !== this.player) this.kitShieldCounter(actor, false); return; }
      const local = ent === this.player && !isRemoteOrAI;
      const p = this.player;
      const before = local && p.cooldowns ? p.cooldowns[slot] || 0 : 0;
      const start = ent && ent.pos ? ent.pos.clone() : null;
      const airborne = local && p.pos.y > 0.8;
      // Ranger hover fire: firing in mid-air buys a little hang time
      if (local && slot === 1 && p.classId === 'ranger' && p.pos.y > 0.4 && (p.cooldowns[1] || 0) <= 0 && (p._hoverBudget === undefined || p._hoverBudget > 0)) {
        if (p._hoverBudget === undefined) p._hoverBudget = HOVER_BUDGET;
        p.vy = Math.max(p.vy || 0, 2.4);
        p._hoverBudget -= 0.3;
        p._hoverUntil = performance.now() + 450;
        if (this.vfxShock) this.vfxShock(_v.set(p.pos.x, Math.max(0.1, p.pos.y - 0.1), p.pos.z), 1.5, 0.32, 0x2ee68a, 0xffffff, { dur: 0.24, r0: 0.25 });
        if (this.vfxSparks) this.vfxSparks(_v.set(p.pos.x, p.pos.y + 0.15, p.pos.z), 10, { dir: new THREE.Vector3(0, -1, 0), cone: 0.2, cols: [0x2ee68a, 0xffffff], speed: [3, 7], life: [0.2, 0.4], grav: 2, width: 0.04 });
        if (!this._hoverTxt || performance.now() - this._hoverTxt > 1500) { this._hoverTxt = performance.now(); this.spawnFloatingText(p.pos.clone().add(_v.set(0, 2.4, 0)), 'HOVER FIRE', '#2ee68a', 14); }
      }
      const r = orig.useSkill.apply(this, arguments);
      if (typeof slot !== 'number' || !ent || !ent.pos) return r;
      const fired = !local || ((p.cooldowns ? p.cooldowns[slot] || 0 : 0) > before + 0.01);
      if (!fired || this._skillEmitterWrap) return r;
      const cls = ent.classId;
      if (cls === 'berserker' && slot === 3 && airborne) this.kitMeteor(ent);
      else if (cls === 'vanguard' && slot === 3 && start) this.kitPlough(ent, start);
      else if (cls === 'arcanist' && slot === 4) this.kitStasis(ent);
      return r;
    },

    // ---- Berserker: Meteor Crash --------------------------------------------------------
    kitMeteor(ent) {
      const p = this.player;
      p.leapHeight = 0.8;                 // flatten the hop: it is a dive, not a jump
      p.vy = -26;
      if (this.vfxRibbon) this.vfxRibbon(p, 0xff3b5c, 0xffd56b, { follow: 0.38, fadeDur: 0.3 });
      if (this.vfxSparks) {
        this.vfxSparks(_v.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 22, { dir: new THREE.Vector3(0, -1, 0), cone: 0.4, cols: [0xff3b5c, 0xffaa33, 0xffffff], speed: [5, 12], life: [0.22, 0.45], grav: 6, width: 0.05 });
      }
      this.spawnFloatingText(p.pos.clone().add(_v.set(0, 2.6, 0)), 'METEOR CRASH!', '#ff5a3c', 20);
      setTimeout(() => {
        if (!this.isInWorld || p.dead) return;
        const at = p.pos.clone(); at.y = 0;
        if (this.ccArea) this.ccArea(at, 6.5, 'slam', {}, p);
        this.damageEnemiesInRadius(at, 6.5, Math.round(this.getWeaponStats().dmg * 1.3), true, p);
        if (this.vfxRune) this.vfxRune(at, 6.5, 0xff3b5c, 0xffd56b, 1.0);
        if (this.vfxFlash) this.vfxFlash(_v.set(at.x, 1.0, at.z), 5.2, 0xff5522, 0xffffff, 0.3);
        if (this.vfxShock) {
          this.vfxShock(_v.set(at.x, 0, at.z), 7.5, 2.4, 0xff3b5c, 0xffd56b, { r0: 1, dur: 0.5 });
          this.vfxShock(_v.set(at.x, 0, at.z), 4.6, 1.1, 0xffd56b, 0xffffff, { r0: 0.5, dur: 0.35 });
        }
        if (this.vfxPillar) this.vfxPillar(_v.set(at.x, 0, at.z), 9.0, 0.9, 0xff5a1a, 0xffd56b, 0);
        if (this.vfxSparks) this.vfxSparks(_v.set(at.x, 0.5, at.z), 65, { dir: new THREE.Vector3(0, 1, 0), cone: 0.25, cols: [0xff3b5c, 0xffaa33, 0xffffff], speed: [9, 22], life: [0.32, 0.78], grav: 14, width: 0.065, jitter: 1.2 });
        if (this.vfxLight) this.vfxLight(at, 15, 0xff5a1a, 1.9, 0.6);
        if (this.spawnShockPillars) this.spawnShockPillars(at, 9, 4.2, 0xff3b5c, 0xff8a22, ent);
        if (this.triggerImpact) this.triggerImpact(0.8, 0.06); else this.screenShake = Math.max(this.screenShake || 0, 0.7);
        if (this.styleAdd) this.styleAdd(10);
      }, 380);
    },

    // ---- Vanguard: Aegis Rush ploughs through ---------------------------------------------
    kitPlough(ent, start) {
      const fx = Math.sin(ent.yaw), fz = Math.cos(ent.yaw);
      const len = 5.4;
      const fwd = new THREE.Vector3(fx, 0, fz);
      if (this.vfxShock) this.vfxShock(_v.set(start.x + fx * 1.5, 1.0, start.z + fz * 1.5), 3.0, 1.1, 0xf3c86b, 0xffffff, { axis: fwd, dur: 0.36, r0: 0.4 });
      if (this.vfxSparks) this.vfxSparks(_v.set(start.x + fx * 2.5, 0.6, start.z + fz * 2.5), 20, { dir: fwd, cone: 0.2, cols: [0xf3c86b, 0xffffff], speed: [7, 15], life: [0.2, 0.45], grav: 10, width: 0.05, jitter: 0.8 });
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead || m.isBoss) continue;
        const rx = m.pos.x - start.x, rz = m.pos.z - start.z;
        const along = rx * fx + rz * fz, side = rx * fz - rz * fx;
        if (along < -0.5 || along > len + 1 || Math.abs(side) > 2.4) continue;
        // shove them clear of the lane, then floor them
        const push = (side >= 0 ? 1 : -1) * (2.6 - Math.abs(side) * 0.4);
        m.pos.x += fz * push; m.pos.z -= fx * push;
        if (m.targetPos) m.targetPos.set(m.pos.x, m.targetPos.y, m.pos.z);
        if (this.ccApply) this.ccApply(m, 'slam', { down: m.isElite ? 0.5 : 1.0 }, ent);
      }
      if (ent === this.player) this.spawnFloatingText(ent.pos.clone().add(_v.set(0, 2.4, 0)), 'PLOUGH!', '#f3c86b', 15);
    },

    // ---- Vanguard: Shield Counter on a Perfect Guard --------------------------------------
    perfectParry(attacker) {
      const r = orig.perfectParry.apply(this, arguments);
      if (this.player && this.player.classId === 'vanguard') {
        const now = performance.now();
        if (now - (this._counterAt || 0) > 600) {            // a pack's simultaneous strikes trigger one counter
          this._counterAt = now;
          this.kitShieldCounter(this.player, true);
          if (this.broadcastCombatAction) this.broadcastCombatAction('kit_counter');
        }
      }
      return r;
    },

    kitShieldCounter(ent, local) {
      const at = ent.pos.clone(); at.y = 0;
      if (this.vfxShock) this.vfxShock(_v.set(at.x, 0, at.z), 5.5, 1.8, 0xf3c86b, 0xffffff, { r0: 0.8, dur: 0.4 });
      if (this.vfxRune) this.vfxRune(at, 5.2, 0xf3c86b, 0xffffff, 0.85);
      if (this.vfxFlash) this.vfxFlash(_v.set(at.x, 1.2, at.z), 4.2, 0xffd56b, 0xffffff, 0.25);
      if (this.vfxPillar) this.vfxPillar(at, 6.5, 0.8, 0xf3c86b, 0xffffff, 0);
      if (this.vfxSparks) this.vfxSparks(_v.set(at.x, 0.7, at.z), 36, { cols: [0xf3c86b, 0xffffff], speed: [8, 17], life: [0.22, 0.5], grav: 9, width: 0.055 });
      if (this.vfxLight) this.vfxLight(at, 11, 0xf3c86b, 1.6, 0.4);
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(new THREE.Vector3(at.x, 0.05, at.z), 5, 0xffe08a, 0.3);
      if (this.ccArea) this.ccArea(at, 5, 'slam', {}, ent);
      if (local) {
        this.damageEnemiesInRadius(at, 5, Math.round(this.getWeaponStats().dmg * 1.2), true, ent);
        this.spawnFloatingText(at.clone().add(_v.set(0, 2.8, 0)), 'SHIELD COUNTER!', '#ffd56b', 19);
        if (this.triggerImpact) this.triggerImpact(0.55, 0.05);
      }
    },

    // ---- Arcanist: suspended in time --------------------------------------------------------
    kitStasis(ent) {
      if (!this.ccArea) return;
      const at = ent.pos.clone();
      this.ccArea(at, 7.2, 'launch', { vy: 6.5 }, ent);
      if (this.vfxFlash) this.vfxFlash(_v.set(at.x, 1.3, at.z), 4.2, 0x38e8ff, 0xffffff, 0.28);
      if (this.vfxSparks) this.vfxSparks(_v.set(at.x, 0.6, at.z), 28, { dir: new THREE.Vector3(0, 1, 0), cone: 0.1, cols: [0x38e8ff, 0xb266ff, 0xffffff], speed: [4, 11], life: [0.45, 0.95], grav: -1.8, width: 0.05, jitter: 3.5 });
      setTimeout(() => {
        if (!this.isInWorld) return;
        this.ccArea(at, 7.6, 'hold', { dur: 2.5 }, ent);
        if (ent === this.player) this.spawnFloatingText(at.clone().add(_v.set(0, 3, 0)), 'SUSPENDED IN TIME', '#7fe3ff', 16);
      }, 280);
    },

    // Ranger hover shots pop grounded targets into a juggle
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      const p = this.player;
      const hover = !fromNetwork && p && p.classId === 'ranger' && (!attacker || attacker === p) && (p._hoverUntil || 0) > performance.now();
      const r = orig.applyDamageToMonster.apply(this, arguments);
      if (hover && mob && !mob.dead && this.ccState && this.ccState(mob) === 'ground' && this.ccApply) this.ccApply(mob, 'launch', { vy: 5.5 }, p);
      return r;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      const p = this.player;
      if (p && p.classId === 'ranger' && p.pos.y <= 0.05 && p.grounded) p._hoverBudget = HOVER_BUDGET;   // refills on landing
    }
  });
})();
