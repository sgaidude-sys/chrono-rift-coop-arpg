/* =============================================================================
 * Chrono-Rift — game feel pass (combat upgrade, phase 7)
 *
 *  • Lethal hits send normal enemies flying: the corpse is thrown up and back
 *    along the killing blow (higher and further for heavy / critical finishers)
 *    and tumbles as it dissolves. Elites get a smaller toss; bosses keep their
 *    own death sequence.
 *  • Throttle local kill accents across packs. Leave the longer scripted
 *    boss and elite beats to mmo_epic and honour the Comfort settings.
 *  • Pack density lives in world_core.js (camps of 6–9 in the open zones).
 * ============================================================================= */
(function () {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { useSkill: GP.useSkill, applyDamageToMonster: GP.applyDamageToMonster, handleMonsterDeath: GP.handleMonsterDeath };

  Object.assign(GP, {
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      const local = !fromNetwork && (!attacker || attacker === this.player);
      const alive = mob && !mob.dead && mob.hp > 0;
      if (local && alive) { this._feelHeavy = !!isHeavy; this._feelCrit = false; }
      const r = orig.applyDamageToMonster.apply(this, arguments);
      if (!local || !alive || !mob) return r;
      const now = performance.now();
      if (isHeavy && !mob.isBoss && this.cameraKick && now - (this._feelKickAt || 0) > 120) {
        this._feelKickAt = now;
        this.cameraKick(mob.pos, mob.dead ? 0.7 : 0.4);
      }
      const cheap = !!(window.CR_FPS && CR_FPS.now < 20);
      if (mob.dead && !mob.isBoss && this.triggerImpact && now - (this._feelStopAt || 0) > 160) {
        this._feelStopAt = now;
        this.triggerImpact(isHeavy ? .45 : .3, cheap || mob.isElite ? 0 : (isHeavy ? .031 : .017));
      }
      // the kill pops: a bright burst where the monster stood (throttled; skipped on slow devices)
      if (mob.dead && !mob.isBoss && !cheap && this.spawnVFXFlipbook && now - (this._feelBurstAt || 0) > 90) {
        this._feelBurstAt = now;
        const big = isHeavy || mob.isElite;
        try { this.spawnVFXFlipbook('bighit', mob.pos, big ? 3.2 : 2.3, big ? 0.42 : 0.34, big ? 0xffd56b : 0xfff1c9); } catch (e) { /* effect sheet not loaded yet */ }
      }
      return r;
    },

    // A single area attack can clear all six First Hunt enemies. Share the
    // existing synchronous save batch across that attack, including nested
    // kills. Explicit flushes and unrelated heroes still save immediately.
    useSkill(slot, isRemoteOrAI, actor) {
      if (isRemoteOrAI || this._deathSave || this.mmoState?.opening?.stage !== 3)
        return orig.useSkill.apply(this, arguments);
      const batch = this._deathSave = {owner:this.mmoState, dirty:false};
      try { return orig.useSkill.apply(this, arguments); }
      finally {
        this._deathSave = null;
        if (batch.dirty && batch.owner === this.mmoState) this.saveMMOState();
      }
    },

    handleMonsterDeath(mob, fromNetwork, hitDir) {
      const wasDead = !mob || mob.dead;
      // A nested kill shares the outer synchronous transaction. Never hold
      // rewards across a frame, a hero switch or an exception.
      const outer = !wasDead && this.mmoState && !this._deathSave;
      if (outer) this._deathSave = {owner:this.mmoState,dirty:false};
      let r;
      try { r = orig.handleMonsterDeath.apply(this, arguments); }
      finally {
        if (outer) {
          const batch = this._deathSave;
          this._deathSave = null;
          if (batch.dirty && batch.owner === this.mmoState) this.saveMMOState();
        }
      }
      if (wasDead || !mob || mob.isBoss) return r;
      // throw the corpse: up (mmo_cc arc) and further back along the blow
      const heavy = !fromNetwork && this._feelHeavy;
      const up = (heavy ? 8.5 : 5.5) * (mob.isElite ? 0.55 : 1);
      const c = mob.cc || (mob.cc = { st: 0, y: 0, vy: 0, air: 0, down: 0, jug: 0, slam: false, pull: null, tilt: 0 });
      if (c.st !== 1) { c.st = 1; c.y = Math.max(c.y, 0.05); c.air = 0; c.jug = 0; c.slam = false; }
      c.vy = Math.max(c.vy, up);
      c.pull = null; c.hold = 0;
      if (mob.kbVel) mob.kbVel.multiplyScalar(heavy ? 1.6 : 1.25);
      return r;
    }
  });
})();
