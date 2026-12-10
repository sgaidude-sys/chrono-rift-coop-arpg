/* =============================================================================
 * Chrono-Rift — World Tiers (end-game for Level 50 heroes)
 *
 *  At Level 50 a hero unlocks World Tier 2. On Tier 2 and above every monster in the open world
 *  (camps, elites, zone bosses, world bosses and their adds) rises to Level 50, and each tier adds
 *  12% health and 10% damage on top, monsters pierce 2% more of the hero's armor per tier (up to 40%), and
 *  2% more of them (up to 30%) are "★ Tierborn" elites. Tier 1 is the normal game.
 *  Rewards grow each tier: more Paragon XP, more gold, extra drops with better rarity, and
 *  Ascended gear: everything Tier N monsters drop is item level 50 + N - 1 or more (past the normal cap
 *  of 52), still wearable at Level 50, named "Ascended …" with the tier in its tooltip.
 *  CLIMB: defeat any boss (zone boss or world boss) on your highest tier to unlock the next one.
 *  Up to Tier 100. A hero who has cleared Rift Trials starts at half their best Trial tier + 1.
 *  Change tier from the quest tracker (out of combat). Zone headers, banners and the map show "Level 50 · World Tier N".
 *  Co-op: the host's tier is the world's tier, and only while every hero in the world is Level 50
 *  (a lower-level friend joining pauses it to Tier 1 so they are not one-shot). The host sends its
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
  // per tier: health +12%, damage +10%, and monsters pierce 2% more of the hero's armor (up to 40%),
  // so high tiers hit much harder instead of only taking longer to kill. More of them are elites too.
  const MAX_T = 100, HP_GROW = 1.12, DMG_GROW = 1.10, PIERCE = 0.02, PIERCE_MAX = 0.4;
  const ELITE_PER_T = 0.02, ELITE_MAX = 0.3, EL_HP = 2.5, EL_DMG = 1.4;
  const pierce = (T) => T >= 2 ? Math.min(PIERCE_MAX, PIERCE * (T - 1)) : 0;
  // the same monster is a Tierborn elite on every client (decided from its id)
  const idHash = (id) => { let h = 2166136261; const t = String(id); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
  const tierborn = (m, T) => T >= 2 && !m.isBoss && !(m.wtBase && m.wtBase.elite0) && !/^add~/.test(String(m.id)) && idHash(m.id) < Math.min(ELITE_MAX, ELITE_PER_T * (T - 1));
  const R = (t) => String(t);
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
    zoneLvRange: GP.zoneLvRange, zoneTierTag: GP.zoneTierTag, shownLv: GP.shownLv,
    generateItem: GP.generateItem, itemTooltipHtml: GP.itemTooltipHtml, mitigation: GP.mitigation
  };

  Object.assign(GP, {
    wtState() {
      const st = this.mmoState; if (!st) return null;
      const S = st.wtier || (st.wtier = { sel: 1, max: 1, seen: 0 });
      if ((this.player && this.player.level || 1) >= CAP) {
        if (S.max < 2) S.max = 2;
        const tb = (st.trials && st.trials.best) || 0;               // a proven hero starts higher: half their best Rift Trial
        if (tb >= 4 && S.max < Math.floor(tb / 2) + 1) S.max = Math.floor(tb / 2) + 1;
      }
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
      const tb = tierborn(m, T);
      const nh = hpF(T, b.lv) * (tb ? EL_HP : 1), nd = dmgF(T, b.lv) * (tb ? EL_DMG : 1);
      const frac = m.maxHp > 0 ? m.hp / m.maxHp : 1;
      const prev = m.maxHp;
      m.maxHp = Math.max(1, Math.round(m.maxHp * nh / b.hpF));
      m.hp = Math.max(1, Math.round(m.maxHp * frac));
      m.dmg = Math.max(1, Math.round(m.dmg * nd / b.dmgF));
      if (!m.ascended) m.level = T >= 2 ? Math.max(b.lv, CAP) : b.lv;
      if (m.giant && m.giant.parts) m.giant.parts.forEach((q) => { const f = q.max > 0 ? q.hp / q.max : 1; q.max = Math.max(1, Math.round(q.max * (m.maxHp / Math.max(1, prev)))); q.hp = Math.round(q.max * f); });
      b.hpF = nh; b.dmgF = nd; b.T = T;
      if (tb !== !!b.tb) {
        b.tb = tb;
        m.isElite = tb || !!b.elite0;
        if (tb && !/^★ /.test(m.name)) m.name = '★ Tierborn ' + m.name;
        else if (!tb) m.name = String(m.name).replace(/^★ Tierborn /, '');
        try {
          if (this.createMobNameplate && m.meshRoot && m.nameplateSprite) {
            m.meshRoot.remove(m.nameplateSprite);
            if (m.nameplateSprite.material) { if (m.nameplateSprite.material.map) m.nameplateSprite.material.map.dispose(); m.nameplateSprite.material.dispose(); }
            m.nameplateSprite = this.createMobNameplate(m); m.meshRoot.add(m.nameplateSprite);
          }
        } catch (e) { /* cosmetic */ }
      }
      m.wt = T >= 2 ? T : 0;
      if (m.nameplateSprite && m.nameplateSprite.userData) m.nameplateSprite.userData.lastKey = '';
      m._plateDirty = true;
    },

    createWorldMob(id, spec, x, z, camp) {
      const m = orig.createWorldMob.apply(this, arguments);
      try {
        if (m && (camp || /^add~/.test(String(id))) && !this._op) {
          m.wtBase = { lv: m.level || 1, hpF: 1, dmgF: 1, T: 1, elite0: !!m.isElite, tb: false };
          const T = this._wtCur || 1;
          if (T >= 2) this.wtSet(m, T);
        }
      } catch (e) { console.warn('[wtier]', e); }
      return m;
    },

    // tier monsters pierce part of the hero's armor (only Level 50+ sources while a tier is on)
    mitigation(srcLevel) {
      const v = orig.mitigation.apply(this, arguments);
      const T = this._wtCur || 1;
      return T >= 2 && (srcLevel || 0) >= CAP ? v * (1 - pierce(T)) : v;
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
      const lootT = mob && mob.wt >= 2 && !low ? mob.wt : 0;
      this._wtLootT = lootT;                                            // every item this kill makes is Ascended gear
      let r;
      try { r = orig.rollMobLoot.apply(this, arguments); } finally { if (low) mob.level = keep; }
      try {
        const T = mob && mob.wt;
        if (T >= 2 && !low && this.generateItem && this.spawnItemDrop && Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= (mob.isBoss ? 110 : 75)) {
          const il = CAP + (T >= 4 ? 2 : 1);
          const k = T - 1, kg = Math.min(k, 20);
          if (mob.isBoss) {
            const leg = Math.random() < Math.min(0.6, 0.12 + k * 0.04);
            this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, minRarity: 'epic', rarity: leg ? (Math.random() < 0.15 + k * 0.01 ? 'mythic' : 'legendary') : 'epic', cls: p.classId }), Math.round(il * 40 * kg), null);
          } else if (mob.isElite) {
            if (Math.random() < Math.min(0.9, 0.3 + k * 0.06)) this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, minRarity: 'rare', rarity: this.rollRarity(0.5 + k * 0.35) }), Math.round(il * 4 * kg), null);
          } else if (!mob.isAdd && Math.random() < Math.min(0.35, 0.05 + k * 0.025)) {
            this.spawnItemDrop(mob.pos, this.generateItem({ ilvl: il, rarity: this.rollRarity(0.3 + k * 0.3) }), Math.round(il * 0.8 * kg), null);
          }
        }
      } catch (e) { console.warn('[wtier loot]', e); }
      finally { this._wtLootT = 0; }
      return r;
    },

    // ASCENDED GEAR: items from Tier N monsters are item level (50 or more) + N - 1, past the usual cap of 52,
    // still wearable at Level 50. Weapon damage and Vitality grow ~8% per item level, slower than tier
    // monster health (15% per tier), so each new tier still asks for better gear or more Paragon.
    generateItem(o) {
      const T = this._wtLootT;
      if (!(T >= 2) || !o) return orig.generateItem.apply(this, arguments);
      const target = Math.max(o.ilvl || 1, CAP) + (T - 1);
      const Wd = M.WORLD, keep = Wd.levelCap;
      let it;
      try { Wd.levelCap = Math.max(keep, target); it = orig.generateItem.call(this, Object.assign({}, o, { ilvl: target })); } finally { Wd.levelCap = keep; }
      if (it) {
        it.req = Math.min(it.req || 1, CAP);
        it.asc = T;
        if (it.name && !/^Ascended /.test(it.name)) it.name = 'Ascended ' + it.name;
      }
      return it;
    },

    itemTooltipHtml(it) {
      const html = orig.itemTooltipHtml.apply(this, arguments);
      if (!it || !it.asc) return html;
      const k = `Item Level ${it.ilvl}</div>`;
      return html.includes(k) ? html.replace(k, `Item Level ${it.ilvl} <span style="color:#9fe2ff;">· Ascended (World Tier ${it.asc})</span></div>`) : html;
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

    // more XP (Paragon XP at the cap) from tiered kills: +20% per tier above 1, up to +300%
    gainXP(amount, showText) {
      if (this._wtKill >= 2 && amount > 0) amount = Math.round(amount * (1 + Math.min(3, 0.2 * (this._wtKill - 1))));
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
      const msg = (S.max > 2 ? `Your Rift Trial record opens World Tiers up to ${S.max}. ` : '') + 'At World Tier 2 every monster in the world rises to Level 50, with better loot and more Paragon XP. Defeat a boss on your highest tier to unlock the next. Pick it in the quest tracker.';
      if (this.fameBanner) this.fameBanner('NEW: WORLD TIERS', `🌍 World Tier${S.max > 2 ? 's 2–' + S.max : ' 2'} unlocked`, msg);
      else if (this.showLootToast) this.showLootToast('🌍 ' + msg);
      this.addChatMessage('World Tier', `🌍 World Tier${S.max > 2 ? 's 2–' + S.max : ' 2'} unlocked: the whole world can rise to your power. Use the 🌍 buttons in the quest tracker.`, 'sys-boss');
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
            paused ? 'Paused at Tier 1 while a hero below Level 50 is in your world.' :
            S.sel < 2 ? (S.max >= 2 ? `Press + for World Tier 2: monsters rise to Level 50, better loot.` : '') :
            `Monsters Lv 50: +${Math.round((Math.pow(HP_GROW, S.sel - 1) - 1) * 100)}% health, +${Math.round((Math.pow(DMG_GROW, S.sel - 1) - 1) * 100)}% damage, pierce ${Math.round(pierce(S.sel) * 100)}% armor. Drops: Ascended gear, item level ${CAP + S.sel - 1}+. ${S.sel < S.max ? `Tier ${R(S.max)} unlocked: press + to raise it.` : S.max < MAX_T ? `Defeat any boss to unlock Tier ${R(S.max + 1)}.` : ''}`}</div>`;
        div.querySelectorAll('button').forEach((b) => b.addEventListener('click', (ev) => {
          ev.stopPropagation(); this._wtNew = false;
          this.wtPick((this.wtState().sel || 1) + (+b.dataset.d));
        }));
        body.appendChild(div);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    // zone headers, banners and the map show the tier's level, not the zone's normal range
    zoneLvRange(z) {
      return (this._wtCur || 1) >= 2 ? [Math.max(CAP, z.lv[1]), Math.max(CAP, z.lv[1])] : orig.zoneLvRange.call(this, z);
    },
    zoneTierTag(short) {
      const T = this._wtCur || 1;
      return T >= 2 ? (short ? 'Tier ' : 'World Tier ') + R(T) : orig.zoneTierTag.call(this, short);
    },
    shownLv(lv) { return (this._wtCur || 1) >= 2 ? Math.max(CAP, lv) : orig.shownLv.call(this, lv); },
    wtRefreshZoneLabel() {
      const el = document.getElementById('hud-zone-level');
      if (!el || !this.worldGen || this.currentZone === 'ashenvale_bastion') return;
      const z = this.worldGen.zones.find((q) => q.id === this.currentZone);
      if (z) el.textContent = this.zoneLvText(z);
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
            this.wtRefreshZoneLabel();
            if (this.showLootToast && (prev >= 2 || T >= 2)) this.showLootToast(T >= 2 ? `🌍 World Tier ${R(T)}: monsters are Level 50, +${Math.round((Math.pow(HP_GROW, T - 1) - 1) * 100)}% health, +${Math.round((Math.pow(DMG_GROW, T - 1) - 1) * 100)}% damage. Better loot!` : '🌍 World Tier 1: the normal world.');
            if (isHost(this) && this.broadcastPlayerState) this.broadcastPlayerState(false);
            if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
          }
          if ((this.player.level || 1) >= CAP && !this._wtIntroT) { this._wtIntroT = 1; setTimeout(() => this.wtIntro(), 6000); }
        } catch (e) { console.warn('[wtier]', e); }
      }
    }
  });
})();
