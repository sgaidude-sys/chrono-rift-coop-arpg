/* =============================================================================
 * Chrono-Rift — "before you go": a reason to come back, shown at natural stopping points
 *
 *  When the player looks like they're leaving (desktop: the mouse leaves through the top of the
 *  page, toward the tab bar; any device: 40 s without input while in the world), a small card
 *  lists what's waiting: the next play-time chest, tomorrow's supply cache, rested XP building
 *  while they're away, and their Hall of Fame place. At most once every 5 minutes, never in a
 *  fight, a cutscene, a menu or the opening's first fight. "Keep playing" closes it.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const TIERS = [180, 360, 600];                                            // mmo_engage.js play-time chests
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const orig = { updateMMOWorld: GP.updateMMOWorld };

  Object.assign(GP, {
    byeLines() {
      const out = [];
      try {
        const c = this.chestState && this.chestState();
        if (c && c.got < TIERS.length) {
          const left = Math.max(0, TIERS[c.got] - (c.t || 0));
          out.push(left > 0 ? ['🎁', `Next chest in <b>${mmss(left)}</b> of play`] : ['🎁', '<b>A chest is ready to open!</b>']);
        }
      } catch (e) { /* no chest module */ }
      try {
        if (this.dlyState && this.dlyClaimable) {
          const S = this.dlyState();
          out.push(this.dlyClaimable() ? ['📦', "<b>Today's supply cache</b> is waiting: claim it now"] : ['📦', `Come back tomorrow for the <b>Day ${(S.step % 7) + 1}</b> supply cache`]);
        }
      } catch (e) { /* no daily module */ }
      if ((this.player.level || 1) >= 3) out.push(['🌙', 'Rested XP builds while you\'re away: <b>double XP</b> from kills when you return']);
      const me = this._fame && this._fame.me;
      if (me) out.push(['🏆', `Hall of Fame: <b>#${me.rank}</b>. Climb higher next time`]);
      return out;
    },

    showBye(why) {
      if (document.getElementById('cr-bye')) return;
      const lines = this.byeLines(); if (lines.length < 2) return;
      this._byeAt = performance.now();
      const c = document.createElement('div'); c.id = 'cr-bye';
      c.style.cssText = "position:fixed;left:50%;top:calc(20% + env(safe-area-inset-top));transform:translateX(-50%);z-index:48;padding:14px 18px;border-radius:16px;width:min(88vw,360px);" +
        "background:linear-gradient(180deg,rgba(24,20,36,.96),rgba(12,12,20,.96));border:2px solid rgba(255,213,107,.75);box-shadow:0 10px 34px rgba(0,0,0,.55);color:#F5F2EB;font-family:'Plus Jakarta Sans',Inter,sans-serif;animation:crOpIn .35s ease";
      c.innerHTML = `<div style="font:900 17px 'Cinzel',serif;letter-spacing:.06em;color:#ffd56b;margin-bottom:8px">Before you go…</div>` +
        lines.map(([i, t]) => `<div style="display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.4;margin:6px 0"><span style="font-size:17px;width:22px;text-align:center">${i}</span><span>${t}</span></div>`).join('') +
        `<div style="text-align:center;margin-top:10px"><button type="button" style="all:unset;cursor:pointer;padding:9px 18px;border-radius:999px;background:linear-gradient(180deg,#ffe7a3,#ffd56b);color:#1a1406;font-weight:900;font-size:13px">▶ KEEP PLAYING</button></div>`;
      ['pointerdown', 'touchstart'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.querySelector('button').addEventListener('click', () => c.remove());
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 15000);
      if (this.audio && this.audio.playUI) this.audio.playUI('open');
    },

    byeOk() {
      const st = this.mmoState && this.mmoState.opening;
      if (!this.isInWorld || this.cutsceneActive || this.isAnyModalOpen || this._op || (st && st.stage < 3)) return false;
      if (this.inCombatForMount && this.inCombatForMount()) return false;
      if (document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-journey.on')) return false;
      return !this._byeAt || performance.now() - this._byeAt > 300000;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this._byeInit) {
        this._byeInit = true;
        const poke = () => { this._byeIdle = 0; };
        ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, poke, { capture: true, passive: true }));
        // desktop exit intent: the mouse leaves through the top edge (toward the tabs / close button)
        document.addEventListener('mouseout', (e) => { if (!e.relatedTarget && e.clientY <= 4 && this.byeOk()) this.showBye('exit'); });
      }
      if (document.visibilityState !== 'visible') return;
      this._byeIdle = (this._byeIdle || 0) + dt;
      if ((this._ah && this._ah.on) || this._autoRun) this._byeIdle = 0;                 // Auto-Hunt / auto-run: not idle
      if (this._byeIdle > 40 && this.byeOk()) { this._byeIdle = 0; this.showBye('idle'); }
    }
  });
})();
