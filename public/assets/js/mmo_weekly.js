/* =============================================================================
 * Chrono-Rift — Weekly Modifiers: one world rule each week, the same for everyone
 *
 *  Every Monday 00:00 UTC (the same moment the Hall of Fame week and Trial Leagues reset) the world
 *  takes on a new rule for the week. It is picked from the date alone, so every player, co-op peer and
 *  the CrazyGames / website builds agree without any server. Six rules rotate:
 *    ⚔️ Glass Cannon     heroes deal +30% damage, take +20%
 *    💥 Volatile Elites  elites and champions burst a second after dying (step out of the red ring)
 *                        and drop a pile of gold
 *    🌕 Hunter's Moon    monsters are 25% tougher, all XP +40%
 *    💰 Fortune Week     the Fortune meter fills 60% faster (more jackpots)
 *    🌀 Rift Storm       Rift Surge / Trial clears burst 2 extra items and double shards
 *    🩸 Bloodthirst      every monster that falls near you heals 3% of your health
 *  Shown once a week as a card when the hero enters the world, then as a line in the quest tracker
 *  with the time left.
 *
 *  Each client only scales its own hero's damage, healing and rewards, so co-op stays fair.
 *  Off switch: ?weekly=0 (or localStorage cr_weekly_off = 1). ?weekly=<id> forces one (testing).
 *  window.CR_WEEKLY shows this week's rule.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('weekly') === '0';
  try { if (localStorage.getItem('cr_weekly_off') === '1') off = true; } catch (e) { /* storage blocked */ }

  const MODS = [
    { id: 'glass', icon: '⚔️', name: 'Glass Cannon', text: 'Heroes deal +30% damage but take +20% damage.' },
    { id: 'volatile', icon: '💥', name: 'Volatile Elites', text: 'Elites and champions burst a second after they fall: step out of the red ring. Each drops a pile of gold.' },
    { id: 'moon', icon: '🌕', name: "Hunter's Moon", text: 'Monsters are 25% tougher, but all XP is +40%.' },
    { id: 'fortune', icon: '💰', name: 'Fortune Week', text: 'The Fortune meter fills 60% faster: more Jackpots.' },
    { id: 'storm', icon: '🌀', name: 'Rift Storm', text: 'Rift Surge and Rift Trial clears burst 2 extra items and give double shards.' },
    { id: 'blood', icon: '🩸', name: 'Bloodthirst', text: 'Every monster that falls near you heals 3% of your health.' }
  ];
  const WEEK_MS = 7 * 86400000;
  const MONDAY0 = Date.UTC(1970, 0, 5);                 // the first Monday after the epoch
  const weekIndex = (ms) => Math.floor((ms - MONDAY0) / WEEK_MS);
  const weekKey = (ms) => new Date(MONDAY0 + weekIndex(ms) * WEEK_MS).toISOString().slice(0, 10);
  // steps by 5 through 6 rules (5 and 6 share no factor): every rule comes round once in 6 weeks, never twice in a row
  const pick = (ms) => MODS[((weekIndex(ms) * 5) % MODS.length + MODS.length) % MODS.length];
  const forced = MODS.find((m) => m.id === QP.get('weekly'));
  const info = { off, mod: null, week: null, endsAt: 0, mods: MODS };
  window.CR_WEEKLY = info;
  if (off) return;

  function current() {
    const now = Date.now();
    const m = forced || pick(now);
    info.mod = m; info.week = weekKey(now); info.endsAt = MONDAY0 + (weekIndex(now) + 1) * WEEK_MS;
    return m.id;
  }
  current();
  const is = (id) => current() === id;
  const left = () => {
    const s = Math.max(0, info.endsAt - Date.now()) / 1000, d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`;
  };
  const mine = (g, a) => !a || a === g.player || a === g.playerToken || (a.isAlly && a.isAI);   // the hero or their AI companions

  const CSS = `
  .cr-weekly { margin-top: 6px; padding: 5px 7px; border-radius: 2px; background: rgba(178,102,255,.08); border-left: 2px solid #b266ff;
    font: 600 11px/1.35 'Plus Jakarta Sans', Inter, sans-serif; color: #e9e4d8; }
  .cr-weekly .h { display: flex; justify-content: space-between; gap: 6px; font: 800 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1.6px; color: #d7a6ff; }
  .cr-weekly .h span:last-child { color: rgba(233,228,216,.6); letter-spacing: .5px; font-weight: 700; }
  .cr-weekly b { color: #f8e6a0; }
  .cr-eng-card.cr-wk .k { color: #d7a6ff; }`;
  function ensureCss() {
    if (document.getElementById('cr-weekly-css')) return;
    const st = document.createElement('style'); st.id = 'cr-weekly-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  const _v = (typeof THREE !== 'undefined') ? new THREE.Vector3() : null;
  const orig = {
    gainXP: GP.gainXP, damagePlayer: GP.damagePlayer, applyDamageToMonster: GP.applyDamageToMonster, handleMonsterDeath: GP.handleMonsterDeath,
    fortuneAdd: GP.fortuneAdd, riftReward: GP.riftReward, updateStoryTrackerUI: GP.updateStoryTrackerUI, updateMMOWorld: GP.updateMMOWorld
  };

  Object.assign(GP, {
    weeklyMod() { return info.mod; },

    gainXP(amount, showText) {
      if (is('moon') && typeof amount === 'number' && amount > 0) amount = Math.round(amount * 1.4);
      return orig.gainXP.call(this, amount, showText, ...Array.prototype.slice.call(arguments, 2));
    },

    damagePlayer(dmg, sourceName) {
      if (is('glass') && typeof dmg === 'number' && dmg > 0) dmg = Math.round(dmg * 1.2);
      return orig.damagePlayer.call(this, dmg, sourceName, ...Array.prototype.slice.call(arguments, 2));
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      if (!fromNetwork && typeof baseDmg === 'number' && baseDmg > 0 && mine(this, attacker)) {
        const k = is('glass') ? 1.3 : is('moon') ? 0.8 : 1;            // Hunter's Moon: +25% health = 80% damage taken
        if (k !== 1) { const a = Array.prototype.slice.call(arguments); a[1] = Math.max(1, Math.round(baseDmg * k)); return orig.applyDamageToMonster.apply(this, a); }
      }
      return orig.applyDamageToMonster.apply(this, arguments);
    },

    handleMonsterDeath(mob, fromNetwork) {
      const was = mob && !mob.dead;
      const r = orig.handleMonsterDeath.apply(this, arguments);
      if (!was || !this.player || !mob.pos) return r;
      try {
        const p = this.player, d = Math.hypot(mob.pos.x - p.pos.x, mob.pos.z - p.pos.z);
        if (is('blood') && d < 14 && p.hp > 0 && p.hp < p.maxHp) {
          const h = Math.max(1, Math.round(p.maxHp * 0.03));
          p.hp = Math.min(p.maxHp, p.hp + h);
          if (this.spawnFloatingText && d < 9) this.spawnFloatingText(p.pos, `+${h}`, '#ff5a7a', 13);
        }
        if (is('volatile') && (mob.isElite || mob.affixes) && !mob.isBoss && !mob.isWorldBoss) this.weeklyBurst(mob);
      } catch (e) { /* cosmetic / bonus only */ }
      return r;
    },

    // Volatile Elites: a red ring where it fell, then a burst 1 s later (every client hurts only its own hero)
    weeklyBurst(mob) {
      const x = mob.pos.x, z = mob.pos.z, R = 3.6, L = Math.max(1, mob.level || (this.player && this.player.level) || 1);
      if (_v && this.spawnShockwaveRing) this.spawnShockwaveRing(new THREE.Vector3(x, 0.08, z), R, 0xff3b3b, 1.0);
      if (this.spawnItemDrop && _v) this.spawnItemDrop(new THREE.Vector3(x, 0, z), null, Math.round(L * 9 * (mob.affixes ? 1.5 : 1)), null);
      setTimeout(() => {
        if (!this.isInWorld || !this.player) return;
        const c = new THREE.Vector3(x, 0.2, z);
        if (this.vfxShock) this.vfxShock(c, R, 2.2, 0xff5a2e, 0xffd56b, { r0: 0.4, dur: 0.5 });
        else if (this.spawnShockwaveRing) this.spawnShockwaveRing(c, R, 0xff5a2e, 0.35);
        if (this.vfxSparks) this.vfxSparks(c, 18, { cols: [0xff5a2e, 0xffd56b], speed: [4, 9], life: [0.3, 0.7], grav: -6, width: 0.06 });
        const p = this.player;
        if (p.hp > 0 && Math.hypot(p.pos.x - x, p.pos.z - z) < R) this.damagePlayer(Math.round(p.maxHp * 0.12), 'Volatile burst');
      }, 1000);
    },

    fortuneAdd(pts, why) {
      if (is('fortune') && typeof pts === 'number' && pts > 0) pts *= 1.6;
      return orig.fortuneAdd.call(this, pts, why, ...Array.prototype.slice.call(arguments, 2));
    },

    riftReward(rf) {
      const r = orig.riftReward.apply(this, arguments);
      if (!is('storm') || !rf || !this.player) return r;
      try {
        const p = this.player, T = rf.tier || 1, L = Math.max(p.level || 1, rf.lv || 1);
        for (let i = 0; i < 2; i++) {
          const it = this.generateItem ? this.generateItem({ ilvl: L, minRarity: 'rare', rarity: this.rollRarity ? this.rollRarity(0.6 + T * 0.3) : undefined, cls: i === 0 ? p.classId : undefined }) : null;
          if (it && this.spawnItemDrop) this.spawnItemDrop(p.pos.clone(), it, 0, null);
        }
        p.shards = (p.shards || 0) + T;
        if (this.addChatMessage) this.addChatMessage('Rift Storm', `🌀 The storm adds 2 items and +${T} shards to your chest!`, 'sys-loot');
      } catch (e) { /* bonus only */ }
      return r;
    },

    // the rule in the quest tracker, under the bounties
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      try {
        const body = document.getElementById('story-tracker-body');
        if (!body || !this.isInWorld || this._op) return r;
        ensureCss(); current();
        const m = info.mod, div = document.createElement('div');
        div.className = 'cr-weekly';
        div.innerHTML = `<div class="h"><span>THIS WEEK</span><span>${left()} left</span></div><b>${m.icon} ${m.name}</b> · ${m.text}`;
        body.appendChild(div);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    // once a week, a card when the hero is in the world and nothing else is on screen
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      if (!this.isInWorld || this._op || this.cutsceneActive || this.isAnyModalOpen) return r;
      this._wkT = (this._wkT || 0) - (dt || 0.016);
      if (this._wkT > 0) return r;
      this._wkT = 2;
      try {
        const op = this.mmoState && this.mmoState.opening;
        if (op && op.stage > 0 && op.stage < 7) return r;                 // not during a new hero's opening
        if (document.body.classList.contains('cr-calm')) return r;        // nor a new hero's first levels (mmo_calm.js)
        if (document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc')) return r;
        const wk = current() && info.week;
        let seen = null; try { seen = localStorage.getItem('cr_weekly_seen'); } catch (e) { seen = wk; }
        const tag = wk + ':' + info.mod.id;
        if (seen === tag) return r;
        if (!this.player || (this.player.level || 1) < 8) return r;     // new heroes have enough to take in (mmo_quiet.js)
        try { localStorage.setItem('cr_weekly_seen', tag); } catch (e) { /* storage blocked */ }
        ensureCss();
        const m = info.mod;
        const c = document.createElement('div'); c.className = 'cr-eng-card cr-wk';
        c.innerHTML = `<div class="k">THIS WEEK IN ASHENVALE</div><div class="big">${m.icon}</div><div class="h">${m.name}</div><div class="s">${m.text}</div>
          <div class="nx">A new rule every Monday · ${left()} left</div><div><button type="button">CONTINUE</button></div>`;
        ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
        c.addEventListener('click', (e) => { if (e.target.closest('button')) c.remove(); });
        const show = () => {
          document.body.appendChild(c);
          setTimeout(() => { if (c.isConnected) c.remove(); }, 8000);
          if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio not ready */ } }
        };
        if (window.crCardQ) window.crCardQ(show, { prio: 1, key: 'weekly' }); else show();
        this._rwTrk = 0.05;                                               // refresh the tracker so the line appears
      } catch (e) { /* cosmetic */ }
      return r;
    }
  });
})();
