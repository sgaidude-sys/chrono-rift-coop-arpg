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

  const BYE_CSS = `
  #cr-bye { position: fixed; left: 50%; top: calc(20% + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 48;
    width: min(88vw, 376px); padding: 18px 20px; border-radius: 2px; color: #dcd6c8; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 12px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 12px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 12px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 12px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 12px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 12px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 12px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 12px no-repeat,
      linear-gradient(168deg, rgba(17,20,30,.98), rgba(9,11,17,.99));
    border: 1px solid rgba(154,164,184,.22);
    box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.12), 0 24px 60px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.08);
    animation: crOpIn .32s cubic-bezier(.2,.7,.2,1); }
  #cr-bye .bye-hd { font: 600 14.5px/1.2 'Cinzel', serif; letter-spacing: .18em; text-transform: uppercase; color: #ebd396; text-align: center; }
  #cr-bye .bye-rule { height: 1px; margin: 10px 0 12px; background: linear-gradient(90deg, transparent, rgba(201,164,82,.48), transparent); }
  #cr-bye .bye-row { display: flex; gap: 11px; align-items: center; font: 500 12.5px/1.45 'Plus Jakarta Sans', 'Inter', sans-serif; color: #dcd6c8; margin: 8px 0; }
  #cr-bye .bye-row > span:first-child { width: 22px; flex: none; display: inline-flex; align-items: center; justify-content: center; font-size: 16px; }
  #cr-bye .bye-row b { font-weight: 600; color: #edd189; }
  #cr-bye .bye-act { text-align: center; margin-top: 15px; }
  #cr-bye .bye-btn { all: unset; cursor: pointer; display: inline-block; padding: 10px 24px; border-radius: 2px;
    background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28);
    color: #f5e2ae; font: 600 12px 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 2px rgba(0,0,0,.85);
    transition: background .18s ease, border-color .18s ease, color .18s ease, box-shadow .18s ease; }
  #cr-bye .bye-btn:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2;
    box-shadow: 0 6px 20px rgba(0,0,0,.72), 0 0 16px rgba(212,175,55,.28), inset 0 0 0 2px rgba(9,11,17,.85), inset 0 0 0 3px rgba(243,212,132,.35); }
  `;

  Object.assign(GP, {
    byeLines() {
      const out = [];
      try {
        const c = this.chestState && this.chestState();
        if (c && c.got < TIERS.length) {
          const left = Math.max(0, TIERS[c.got] - (c.t || 0));
          out.push(left > 0 ? ['🎁', `Next supply cache in <b>${mmss(left)}</b>`] : ['🎁', '<b>A supply cache is ready to claim</b>']);
        }
      } catch (e) { /* no chest module */ }
      try {
        if (this.dlyState && this.dlyClaimable) {
          const S = this.dlyState();
          out.push(this.dlyClaimable() ? ['📦', "<b>Today's supply cache</b> is ready to claim"] : ['📦', `Return tomorrow for the <b>Day ${(S.step % 7) + 1}</b> supply cache`]);
        }
      } catch (e) { /* no daily module */ }
      if ((this.player.level || 1) >= 3) out.push(['🌙', 'Rested XP accrues offline · <b>2× XP</b> on return']);
      const me = this._fame && this._fame.me;
      if (me) out.push(['🏆', `Hall of Fame Rank <b>#${me.rank}</b> · climb higher`]);
      return out;
    },

    showBye(why) {
      if (document.getElementById('cr-bye')) return;
      const lines = this.byeLines(); if (lines.length < 2) return;
      if (!document.getElementById('cr-bye-css')) {
        const st = document.createElement('style'); st.id = 'cr-bye-css'; st.textContent = BYE_CSS; document.head.appendChild(st);
      }
      this._byeAt = performance.now();
      const c = document.createElement('div'); c.id = 'cr-bye';
      c.innerHTML = `<div class="bye-hd">BEFORE YOU DEPART</div><div class="bye-rule"></div>` +
        lines.map(([i, t]) => `<div class="bye-row"><span>${i}</span><span>${t}</span></div>`).join('') +
        `<div class="bye-act"><button type="button" class="bye-btn">CONTINUE PLAYING</button></div>`;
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
      if (document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-journey.on, #cr-ahoffer.on, #cr-away.on, #cr-unlock.on')) return false;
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
      if ((this._ah && this._ah.on) || this._autoRun || this._dp) this._byeIdle = 0;                 // Auto-Hunt / auto-run: not idle
      if (this._byeIdle > 40 && this.byeOk()) { this._byeIdle = 0; this.showBye('idle'); }
    }
  });
})();
