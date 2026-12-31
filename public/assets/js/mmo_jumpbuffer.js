/* mmo_jumpbuffer.js — a jump pressed a moment too early is remembered and comes out as soon as it may.
 *
 *  What the game already does: the dodge (Space, the slot on the bar) is remembered for .42 s by mmo_combat.js, and a
 *  jump (Alt) goes off at once during a swing, a skill, a dodge, a flinch or the landing itself. A jump was only lost
 *    - in the air, just before the landing
 *    - in a special move (Retribution and the like) before the moment it lets go
 *    - in a scripted catch, before her feet are free
 *  Those presses are kept for T.keep seconds of game time. When the ground is there, the very same jump() runs again as if
 *  Alt had been pressed at that moment, so height, sound, climbing and springs stay as they are and nothing is cut short.
 *  A later dodge, guard or attack press replaces it, and a skill or ultimate waiting for the landing always goes first.
 *  ?jumpbuffer=0 switches it off. Must load after every file that wraps jump, dodgeRoll, useSkill or startBlock. */
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('jumpbuffer') === '0') return;
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype; if (!GP.cNow || !GP.jump) return;
  const T = { keep: .2, wall: 350 };                       // game seconds, and never longer than this many real milliseconds (slow motion)
  const stats = { kept: 0, fired: 0, dropped: 0 };
  const orig = {}; for (const k of ['jump', 'dodgeRoll', 'useSkill', 'startBlock', 'updatePlayer']) orig[k] = GP[k];
  let want = null;
  const drop = () => { if (want) { want = null; stats.dropped++; } };
  // no place for a jump at all: nothing is remembered, and what was remembered is forgotten
  const never = (g, p) => !p || p.dead || p.hp <= 0 || !g.isInWorld || g.isAnyModalOpen || g.cutsceneActive || g._cvLock || g._assetHold || p._mount || p._swim ||
    !!g._blLink || !!(g._thornNow && g._thornNow._tb && g._thornNow._tb.ride) || !!(g._tiNow && g._tiNow._ti && g._tiNow._ti.ride);
  // did this press leave the ground?
  const tryJump = (g, args) => { const p = g.player, was = !!(p && p.grounded); g._jbR = orig.jump.apply(g, args || []); return was && !!g.player && !g.player.grounded; };

  Object.assign(GP, {
    jump() {
      want = null;                                          // one press, one jump: a newer press replaces the older one
      if (!tryJump(this, arguments)) { const p = this.player; if (!never(this, p)) { want = { p, at: this.cNow(), ms: Date.now() }; stats.kept++; } }
      return this._jbR;
    },
    // runs before the hero moves: the same place in the frame as a key pressed between two frames
    updatePlayer() {
      if (want) {
        const p = this.player;
        if (want.p !== p || never(this, p) || this.cNow() - want.at > T.keep || Date.now() - want.ms > T.wall) drop();
        else if (p.grounded && tryJump(this)) { want = null; stats.fired++; }
      }
      return orig.updatePlayer.apply(this, arguments);
    },
    dodgeRoll(fromBuffer) { if (!fromBuffer) drop(); return orig.dodgeRoll.apply(this, arguments); },
    startBlock() { drop(); return orig.startBlock.apply(this, arguments); },
    useSkill(slot, remote, actor) {
      // a held attack button calls this by itself; only a real press counts as a change of mind
      if (want && !remote && (!actor || actor === this.player) && (slot !== 1 || this._msPress)) drop();
      return orig.useSkill.apply(this, arguments);
    }
  });
  window.CR_JUMPBUF = { T, stats, get waiting() { return !!want; } };
})();
