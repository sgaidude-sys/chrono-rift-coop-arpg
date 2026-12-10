/* =============================================================================
 * Chrono-Rift — World Tiers (end-game for Level 50 heroes)
 *
 *  At Level 50 a hero unlocks World Tier II. On Tier II and above every monster in the open world
 *  (camps, elites, zone bosses, world bosses and their adds) rises to Level 50, and each tier adds
 *  15% health and 7% damage on top (the same curve as Rift Trials). Tier I is the normal game.
 *  Rewards grow each tier: more Paragon XP, more gold, extra drops with better rarity, and
 *  item level 51 (52 from Tier IV).
 *  CLIMB: defeat any boss (zone boss or world boss) on your highest tier to unlock the next one.
 *  Up to Tier XX.
 *  Change tier from the quest tracker (out of combat). The zone banner shows the tier.
 *  Co-op: the host's tier is the world's tier, and only while every hero in the world is Level 50
 *  (a lower-level friend joining pauses it to Tier I so they are not one-shot). The host sends its
 *  active tier with the player state; clients rescale their monsters to match.
 *  Save: mmoState.wtier = { sel, max, seen }
 *  Off switch: ?tiers=0 (or localStorage cr_tiers_off = 1).
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  let off = /[?&]tiers=0\b/.test(location.search);
  try { if (localStorage.getItem('cr_tiers_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_WTIER = { off };
  if (off) return;

  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const MAX_T = 20, HP_GROW = 1.15, DMG_GROW = 1.07;
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  const R = (t) => ROMAN[t] || String(t);
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);
  const hpF = (T, lv) => T >= 2 ? (lv < CAP ? M.mobHp(CAP) / M.mobHp(lv) : 1) * Math.pow(HP_GROW, T - 1) : 1;
  const dmgF = (T, lv) => T >= 2 ? (lv < CAP ? M.mobDmg(CAP) / M.mobDmg(lv) : 1) * Math.pow(DMG_GROW, T - 1) : 1;

  const css = `
  #story-tracker-body .cr-wt { margin-top: 6px; padding: 6px 8px; border-left: 2px solid #7fd8ff; background: rgba(127,216,255,.07); font-size: 11.5px; line-height: 1.45; color: #e8dfcc; }
  #story-tracker-body .cr-wt .h { display: flex; align-items: center; justify-content: space-between; gap: 6px; font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .16em; color: #9fe2ff; margin-bottom: 2px; }
  #story-tracker-body .cr-wt button { pointer-events: auto; cursor: pointer; min-width: 26px; height: 22px; margin-left: 4px; border: 1px solid rgba(127,216,255,.55); border-radius: 5px; background: rgba(10,30,45,.85); color: #dff6ff; font: 700 12px 'Plus Jakarta Sans', sans-serif; }
  #story-tracker-body .cr-wt button:disabled { opacity: .3; cursor: default; }
  #story-tracker-body .cr-wt .s { opacity: .8; }
  #story-tracker-body .cr-wt.new { animation: crWtGlow 1.6s ease-in-out infinite; }
  @keyframes crWtGlow { 0%,100% { box-shadow: 0 0 0 rgba(127,216,255,0); } 50% { box-shadow: 0 0 14px rgba(127,216,255,.55); } }`;
  let cssOn = false;
  const ensureCss = () => { if (cssOn) return; cssOn = true; const s = document.createElement('style'); s.id = 'cr-wt-css'; s.textContent = css; document.head.appendChild(s); };

  const orig = {
    createWorldMob: GP.createWorldMob, rollMobLoot: GP.rollMobLoot, grantKillRewards: GP.grantKillRewards,
    gainXP: GP.gainXP, updateMMOWorld: GP.updateMMOWorld, updateStoryTrackerUI: GP.updateStoryTrackerUI,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, handleRemotePlayerState: GP.handleRemotePlayerState,
    showZoneBanner: GP.showZoneBanner
  };

  Object.assign(GP, {
    wtState() {
      const st = this.mmoState; if (!st) return null;
      const S = st.wtier || (st.wtier = { sel: 1, max: 1, seen: 0 });
      if ((this.player && this.player.level || 1) >= CAP && S.max < 2) S.max = 2;
      S.max = Math.max(1, Math.min(MAX_T, S.max | 0));
      S.sel = Math.max(1, Math.min(S.max, S.sel | 0));
      return S;
    },

    // the tier the world runs at right now (same on every client in a room)
    wtActive() {
      if (this._op) return 1;
      if (!isHost(this)) return Math.max(1, Math.min(MAX_T, this._wtHost | 0 || 1));
      const S = this.wtState(); if (!S || S.sel < 2) return 1;
      if ((this.player.level || 1) < CAP) return 1;
      let ok = true;
      if (this.remotePeers) this.remotePeers.forEach((rp) => { if (!rp || (rp.crWtLv || 0) < CAP) ok = false; });
      return ok ? S.sel : 1;
    },

    // rescale one monster from its spawn values to tier T (keeps lost health and any other scaling)
    wtSet(m, T) {
      const b = m && m.wtBase; if (!b || m.dead) return;
      if (b.T === T) return;
      const nh = hpF(T, b.lv), nd = dmgF(T, b.lv);
      const frac = m.maxHp > 0 ? m.hp / m.maxHp : 1;
      const prev = m.maxHp;
      m.maxHp = Math.max(1, Math.round(m.maxHp * nh / b.hpF));
      m.hp = Math.max(1, Math.round(m.maxHp * frac));
      m.dmg = Math.max(1, Math.round(m.dmg * nd / b.dmgF));
      if (!m.ascended) m.level = T >= 2 ? Math.max(b.lv, CAP) : b.lv;
      if (m.giant && m.giant.parts) m.giant.parts.forEach((q) => { const f = q.max > 0 ? q.hp / q.max : 1; q.max = Math.max(1, Math.round(q.max * (m.maxHp / Math.max(1, prev)))); q.hp = Math.round(q.max * f); });
      b.hpF = nh; b.dmgF = nd; b.T = T;
      m.wt = T >= 2 ? T : 0;
      if (m.nameplateSprite && m.nameplateSprite.userData) m.nameplateSprite.userData.lastKey = '';
      m._plateDirty = true;
    },

    createWorldMob(id, spec, x, z, camp) {
      const m = orig.createWorldMob.apply(this, arguments);
      try {
        if (m && (camp || /^add~/.test(String(id))) && !this._op) {
          m.wtBase = { lv: m.level || 1, hpF: 1, dmgF: 1, T: 1 };
          const T = this._wtCur || 1;
          if (T >= 2) this.wtSet(m, T);
        }
      } catch (e) { console.warn('[wtier]', e); }
      return m;
    },

    wtRescaleAll(T) {
      (this.monsters || []).forEach((m) => { if (m.wtBase) this.wtSet(m, T); });
    },

    // ---- rewards ----
    rollMobLoot(mob) {
      const p = this.player;
      const low = mob && mob.wt && (p.level || 1) < CAP;
      const keep = mob && mob.level;
      if (low) mob.level = Math.min(mob.level, (p.level || 1) + 2);   // low-level heroes get loot they can wear
      let r;
      try { r = orig.rollMobLoot.apply(this, arguments); } finally { if (low) mob.level = keep; }
      try {
        const T = mob && mob.wt;
        if (T >= 2 && !low && this.generateItem && this.spawnItemDrop && Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= (mob.isBoss ? 110 : 75)) {
          const il = CAP + (T >= 4 ? 2 : 1);
          const k = T - 1;
          if (mob.isBoss) {
            const leg = Math.random() < Math.min(0.6, 0.12 + k * 0.04);
            this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, minRarity: 'epic', rarity: leg ? (Math.random() < 0.15 + k * 0.01 ? 'mythic' : 'legendary') : 'epic', cls: p.classId }), Math.round(il * 40 * k), null);
          } else if (mob.isElite) {
            if (Math.random() < Math.min(0.9, 0.3 + k * 0.06)) this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, minRarity: 'rare', rarity: this.rollRarity(0.5 + k * 0.35) }), Math.round(il * 4 * k), null);
          } else if (!mob.isAdd && Math.random() < Math.min(0.35, 0.05 + k * 0.025)) {
            this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, rarity: this.rollRarity(0.3 + k * 0.3) }), Math.round(il * 0.8 * k), null);
          }
        }
      } catch (e) { console.warn('[wtier loot]', e); }
      return r;
    },

    grantKillRewards(mob, fromNetwork) {
      const p = this.player;
      const low = mob && mob.wt && (p.level || 1) < CAP;
      const keep = mob && mob.level;
      if (low) mob.level = Math.min(mob.level, (p.level || 1) + 2);
      this._wtKill = mob && mob.wt >= 2 && !low ? mob.wt : 0;
      let r;
      try { r = orig.grantKillRewards.apply(this, arguments); } finally { this._wtKill = 0; if (low) mob.level = keep; }
      try {
        // the climb: a boss slain on your highest tier unlocks the next
        const S = this.wtState();
        if (S && mob && mob.isBoss && mob.wt && mob.wt >= S.max && S.max < MAX_T && (p.level || 1) >= CAP &&
            Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= 110) {
          S.max = mob.wt + 1;
          const msg = `Defeating ${String(mob.name || 'a boss').slice(0, 30)} opened World Tier ${R(S.max)}. Tougher monsters, better loot. Pick it in the quest tracker.`;
          if (this.fameBanner) this.fameBanner('WORLD TIER UNLOCKED', `🌍 World Tier ${R(S.max)}`, msg);
          else if (this.showLootToast) this.showLootToast('🌍 ' + msg);
          this.addChatMessage('World Tier', `🌍 ${p.name || 'You'} unlocked World Tier ${R(S.max)}!`, 'sys-boss');
          if (this.saveMMOState) this.saveMMOState();
          if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
        }
      } catch (e) { console.warn('[wtier climb]', e); }
      return r;
    },

    // more XP (Paragon XP at the cap) from tiered kills: +20% per tier above I
    gainXP(amount, showText) {
      if (this._wtKill >= 2 && amount > 0) amount = Math.round(amount * (1 + 0.2 * (this._wtKill - 1)));
      return orig.gainXP.call(this, amount, showText);
    },

    // ---- choosing a tier ----
    wtPick(T) {
      const S = this.wtState(); if (!S) return;
      if (!isHost(this)) { if (this.showLootToast) this.showLootToast("🌍 You're in someone else's world: the host picks the World Tier."); return; }
      T = Math.max(1, Math.min(S.max, T | 0));
      if (T === S.sel) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 5000) { if (this.showLootToast) this.showLootToast('🌍 Leave combat to change the World Tier.'); return; }
      S.sel = T;
      if (this.saveMMOState) this.saveMMOState();
      this.wtTick();
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
    },

    wtIntro() {
      const S = this.wtState(); if (!S || S.seen || (this.player.level || 1) < CAP || this._op) return;
      S.seen = 1;
      if (this.saveMMOState) this.saveMMOState();
      const msg = 'At World Tier II every monster in the world rises to Level 50, with better loot and more Paragon XP. Defeat a boss on your highest tier to unlock the next. Pick it in the quest tracker.';
      if (this.fameBanner) this.fameBanner('NEW: WORLD TIERS', '🌍 World Tier II unlocked', msg);
      else if (this.showLootToast) this.showLootToast('🌍 ' + msg);
      this.addChatMessage('World Tier', '🌍 World Tier II unlocked: the whole world can rise to your power. Use the 🌍 buttons in the quest tracker.', 'sys-boss');
      this._wtNew = true;
    },

    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      try {
        const body = document.getElementById('story-tracker-body');
        if (!body || !this.isInWorld || this._op || (this.player.level || 1) < CAP) return r;
        const S = this.wtState(); if (!S) return r;
        ensureCss();
        const host = isHost(this);
        const act = this._wtCur || 1;
        const div = document.createElement('div');
        div.className = 'cr-wt' + (this._wtNew ? ' new' : '');
        const paused = host && S.sel >= 2 && act < 2;
        div.innerHTML = `<div class="h"><span>🌍 WORLD TIER ${R(host ? S.sel : act)}${host ? ` / ${R(S.max)}` : ''}</span>` +
          (host ? `<span><button type="button" data-d="-1" aria-label="Lower World Tier" ${S.sel <= 1 ? 'disabled' : ''}>−</button><button type="button" data-d="1" aria-label="Raise World Tier" ${S.sel >= S.max ? 'disabled' : ''}>+</button></span>` : '') + '</div>' +
          `<div class="s">${!host ? "The host's World Tier applies here." :
            paused ? 'Paused at Tier I while a hero below Level 50 is in your world.' :
            S.sel < 2 ? (S.max >= 2 ? `Press + for World Tier II: monsters rise to Level 50, better loot.` : '') :
            `Monsters Lv 50, +${Math.round((Math.pow(HP_GROW, S.sel - 1) - 1) * 100)}% health. ${S.sel < S.max ? `Tier ${R(S.max)} unlocked: press + to raise it.` : S.max < MAX_T ? `Defeat any boss to unlock Tier ${R(S.max + 1)}.` : ''}`}</div>`;
        div.querySelectorAll('button').forEach((b) => b.addEventListener('click', (ev) => {
          ev.stopPropagation(); this._wtNew = false;
          this.wtPick((this.wtState().sel || 1) + (+b.dataset.d));
        }));
        body.appendChild(div);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    showZoneBanner(title, sub) {
      const T = this._wtCur || 1;
      if (T >= 2 && sub && !/^Sanctuary/.test(sub)) sub = `${sub} · World Tier ${R(T)}`;
      return orig.showZoneBanner.call(this, title, sub);
    },

    // ---- co-op: the host's active tier rides on the player state ----
    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments);
      if (p) p.wt = isHost(this) ? (this._wtCur || 1) : 0;
      return p;
    },
    handleRemotePlayerState(entry) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      try {
        const peer = entry && this.remotePeers && this.remotePeers.get(entry.id);
        if (peer && typeof entry.level === 'number') peer.crWtLv = entry.level | 0;
        if (entry && entry.id && entry.id === this.roomHostId && typeof entry.wt === 'number' && entry.wt >= 1) this._wtHost = Math.min(MAX_T, entry.wt | 0);
      } catch (e) { /* malformed entry */ }
      return r;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      this._wtT = (this._wtT || 0) - (dt || 0);
      if (this._wtT <= 0) { this._wtT = 1; this.wtTick(); }
      return r;
    },

    wtTick() {
      if (this.isInWorld && this.mmoState) {
        try {
          const T = this.wtActive();
          const prev = this._wtCur || 1;
          if (T !== prev) {
            this._wtCur = T;
            this.wtRescaleAll(T);
            if (this.showLootToast && (prev >= 2 || T >= 2)) this.showLootToast(T >= 2 ? `🌍 World Tier ${R(T)}: monsters are Level 50, +${Math.round((Math.pow(HP_GROW, T - 1) - 1) * 100)}% health. Better loot!` : '🌍 World Tier I: the normal world.');
            if (isHost(this) && this.broadcastPlayerState) this.broadcastPlayerState(false);
            if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
          }
          if ((this.player.level || 1) >= CAP && !this._wtIntroT) { this._wtIntroT = 1; setTimeout(() => this.wtIntro(), 6000); }
        } catch (e) { console.warn('[wtier]', e); }
      }
    }
  });
})();
