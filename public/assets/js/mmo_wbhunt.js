/* =============================================================================
 * Chrono-Rift — Ascended world bosses and the weekly Ascended Hunt (end-game for returning heroes)
 *
 *  • ASCENDED WORLD BOSSES: world bosses have fixed levels (Thornback 12, Ignaroth 28, Hywirl 36,
 *    the Leviathan 46), so a Level 50 hero with Paragon levels melted them. Now, when a fight starts
 *    and the strongest hero in it is above the boss's level, the boss rises to meet them: it takes
 *    that hero's level (up to 50), and each Paragon level adds 3% health and 1.5% damage (about what
 *    Paragon gives the hero). It is renamed "Ascended …", the chat says so, and because loot and XP
 *    follow the boss's level it pays like a level-50 boss, plus one extra legendary-or-better drop.
 *    Lower-level heroes still meet the normal boss. The existing group scaling (mmo_giants.js) still
 *    multiplies on top.
 *    Co-op: the host decides (from everyone's level and Paragon, which now ride on the player state)
 *    and sends '@ascend'; every client applies the same change, again every 10 s for late arrivals.
 *  • ASCENDED HUNT (Level 50): slay every world boss in its Ascended form once a week (Monday 00:00
 *    UTC, like the weekly rule and Trial Leagues). Each kill ticks the hunt in the quest tracker; all
 *    of them pays the Hunter's Cache (a legendary-or-better weapon/armour for your class, two epics,
 *    gold and Paragon XP). Lifetime Ascended kills earn titles: Boss Hunter (5), Giantslayer (25),
 *    Worldbreaker (100).
 *  Save: mmoState.wbhunt = { wk, slain: [boss types], paid, total }
 *  Off switch: ?ascend=0 (or localStorage cr_ascend_off = 1) turns both off for this player.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  let off = /[?&]ascend=0\b/.test(location.search);
  try { if (localStorage.getItem('cr_ascend_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_ASCEND = { off };
  if (off) return;

  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const HP_PER_PAR = 0.03, DMG_PER_PAR = 0.015, PAR_MAX = 100;
  const WEEK_MS = 7 * 86400000, MONDAY0 = Date.UTC(1970, 0, 5);
  const weekIdx = (ms) => Math.floor((ms - MONDAY0) / WEEK_MS);
  const weekKey = () => new Date(MONDAY0 + weekIdx(Date.now()) * WEEK_MS).toISOString().slice(0, 10);
  const weekLeft = () => {
    const s = Math.max(0, MONDAY0 + (weekIdx(Date.now()) + 1) * WEEK_MS - Date.now()) / 1000;
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`;
  };
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TITLES = [
    { id: 'wb_hunter', n: 5, name: 'Boss Hunter', icon: '🏹' },
    { id: 'wb_giantslayer', n: 25, name: 'Giantslayer', icon: '🗡️' },
    { id: 'wb_worldbreaker', n: 100, name: 'Worldbreaker', icon: '🌋' }
  ];
  const COS = window.CR_GACHA && CR_GACHA.COS;
  if (COS) TITLES.forEach((t) => { if (!COS[t.id]) COS[t.id] = { kind: 'title', star: 0, name: t.name, icon: t.icon, earned: true }; });

  const css = `
  #story-tracker-body .cr-wbh { margin-top: 6px; padding: 6px 8px; border-left: 2px solid #ff9a3c; background: rgba(255,154,60,.07); font-size: 11.5px; line-height: 1.45; color: #e8dfcc; }
  #story-tracker-body .cr-wbh .h { display: flex; justify-content: space-between; font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .16em; color: #ffb36b; margin-bottom: 2px; }
  #story-tracker-body .cr-wbh .b { display: inline-block; margin-right: 7px; white-space: nowrap; color: rgba(232,223,204,.6); }
  #story-tracker-body .cr-wbh .b.done { color: #7ee0a0; }`;
  let cssOn = false;
  const ensureCss = () => { if (cssOn) return; cssOn = true; const s = document.createElement('style'); s.id = 'cr-wbh-css'; s.textContent = css; document.head.appendChild(s); };

  const orig = {
    onBossEngaged: GP.onBossEngaged, onBossCastEvent: GP.onBossCastEvent, rollMobLoot: GP.rollMobLoot,
    grantKillRewards: GP.grantKillRewards, updateMMOWorld: GP.updateMMOWorld, updateStoryTrackerUI: GP.updateStoryTrackerUI,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, handleRemotePlayerState: GP.handleRemotePlayerState
  };
  const myPar = (g) => Math.max(0, Math.min(PAR_MAX, (g.mmoState && g.mmoState.paragon && g.mmoState.paragon.lv) || 0));

  Object.assign(GP, {
    // ---- everyone's level and Paragon travel with the player state ----
    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments);
      if (p) p.par = myPar(this);
      return p;
    },
    handleRemotePlayerState(entry) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      try {
        const peer = entry && this.remotePeers && this.remotePeers.get(entry.id);
        if (peer) {
          if (typeof entry.level === 'number') peer.crLv = Math.max(1, Math.min(CAP, entry.level | 0));
          if (typeof entry.par === 'number') peer.crPar = Math.max(0, Math.min(PAR_MAX, entry.par | 0));
        }
      } catch (e) { /* malformed entry */ }
      return r;
    },

    // a world boss from the map (not the opening's Ignaroth, not an Incursion boss)
    wbhEligible(m) {
      return !!(m && m.isWorldBoss && m.bossDef && m.campId != null && !this._op && !m.dead);
    },

    // the strongest hero in the fight: highest level, then highest Paragon
    wbhChampion(m) {
      const R = (m.arenaR || 32) + 24;
      const near = (pos) => pos && Math.hypot(pos.x - m.pos.x, pos.z - m.pos.z) < R;
      let best = null;
      const consider = (lv, par, name) => {
        if (!best || lv > best.lv || (lv === best.lv && par > best.par)) best = { lv, par: lv >= CAP ? par : 0, name };
      };
      const p = this.player;
      if (p && near(p.pos)) consider(p.level || 1, myPar(this), p.name);
      if (this.remotePeers) this.remotePeers.forEach((rp) => { if (rp && near(rp.pos) && rp.crLv) consider(rp.crLv, rp.crPar || 0, rp.cgName || rp.name); });
      return best;
    },

    // raise the boss: level, health (keeping the fraction already lost) and damage
    wbhApply(m, lv, par, who) {
      if (!m || m.dead || !m.bossDef) return false;
      lv = Math.max(1, Math.min(CAP, lv | 0)); par = Math.max(0, Math.min(PAR_MAX, par | 0));
      if (m.ascended && m.ascended.lv >= lv && m.ascended.par >= par) return false;
      const base = m.ascBase || (m.ascBase = { lv: m.level, maxHp: m.maxHp, dmg: m.dmg, name: m.name });
      if (lv <= base.lv && par === 0) return false;
      const frac = m.maxHp > 0 ? m.hp / m.maxHp : 1;
      const prevMax = m.maxHp;
      const kHp = (M.mobHp(lv) / M.mobHp(base.lv)) * (1 + HP_PER_PAR * par);
      const kDmg = (M.mobDmg(lv) / M.mobDmg(base.lv)) * (1 + DMG_PER_PAR * par);
      // anything already applied on top of the base (group scaling) is kept
      const extra = m.ascended ? prevMax / Math.max(1, m.ascended.maxHp) : prevMax / Math.max(1, base.maxHp);
      const newBaseMax = Math.round(base.maxHp * kHp);
      m.maxHp = Math.round(newBaseMax * extra);
      m.hp = Math.max(1, Math.round(m.maxHp * frac));
      m.dmg = Math.round(base.dmg * kDmg);
      m.level = lv;
      m.ascended = { lv, par, maxHp: newBaseMax, who: who || '' };
      m.name = 'Ascended ' + base.name;
      if (m.giant && m.giant.parts) m.giant.parts.forEach((q) => { const f = q.max > 0 ? q.hp / q.max : 1; q.max = Math.max(1, Math.round(q.max * (m.maxHp / Math.max(1, prevMax)))); q.hp = Math.round(q.max * f); });
      try {
        if (this.createMobNameplate && m.meshRoot) {
          if (m.nameplateSprite) { m.meshRoot.remove(m.nameplateSprite); if (m.nameplateSprite.material) { if (m.nameplateSprite.material.map) m.nameplateSprite.material.map.dispose(); m.nameplateSprite.material.dispose(); } }
          m.nameplateSprite = this.createMobNameplate(m); m.meshRoot.add(m.nameplateSprite);
        }
      } catch (e) { /* plate is cosmetic */ }
      m._plateDirty = true;
      const tag = `Lv ${lv}${par ? ' · Paragon ' + par : ''}`;
      this.addChatMessage('World Boss', `⚡ ${base.name} ASCENDS to ${tag}${who ? ' to face ' + String(who).slice(0, 20) : ''}! Tougher, and richer loot.`, 'sys-boss');
      try { if (this.spawnShockwaveRing) this.spawnShockwaveRing(m.pos, 16, 0xffb347, 0.9); this.screenShake = Math.max(this.screenShake || 0, 0.5); } catch (e) { /* vfx */ }
      return true;
    },

    wbhSend(m) {
      if (!m || !m.ascended || !this.remotePeers || this.remotePeers.size === 0 || !this.broadcastGameEvent) return;
      this.broadcastGameEvent('boss_cast', { hostId: this.playerToken, mobId: m.id, key: '@ascend', params: { lv: m.ascended.lv, par: m.ascended.par, who: m.ascended.who } });
    },

    onBossEngaged(m) {
      try {
        if (this.wbhEligible(m) && isHost(this) && !m.ascended) {
          const c = this.wbhChampion(m);
          if (c && (c.lv > m.level || c.par > 0)) { if (this.wbhApply(m, c.lv, c.par, c.name)) this.wbhSend(m); }
        }
      } catch (e) { console.warn('[ascend]', e); }
      return orig.onBossEngaged.apply(this, arguments);
    },

    onBossCastEvent(payload) {
      if (payload && payload.key === '@ascend' && payload.hostId !== this.playerToken) {
        const m = this.getMobById(payload.mobId);
        const q = payload.params || {};
        if (m && this.wbhEligible(m)) this.wbhApply(m, +q.lv || 1, +q.par || 0, String(q.who || '').slice(0, 20));
        return;
      }
      return orig.onBossCastEvent.apply(this, arguments);
    },

    // one extra legendary-or-better drop from an Ascended boss
    rollMobLoot(mob) {
      const r = orig.rollMobLoot.apply(this, arguments);
      try {
        if (mob && mob.ascended && this.generateItem && this.spawnItemDrop) {
          const p = this.player;
          if (Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= 110) {
            const myth = Math.random() < Math.min(0.4, 0.15 + mob.ascended.par * 0.005);
            const it = this.generateItem({ ilvl: (mob.level || 1) + 2, minRarity: 'legendary', rarity: myth ? 'mythic' : 'legendary', cls: p.classId });
            this.spawnItemDrop(mob.pos, it, 0, null);
          }
        }
      } catch (e) { console.warn('[ascend loot]', e); }
      return r;
    },

    // ---- the weekly Ascended Hunt ----
    wbhState() {
      const st = this.mmoState; if (!st) return null;
      const H = st.wbhunt || (st.wbhunt = { wk: '', slain: [], paid: '', total: 0 });
      const wk = weekKey();
      if (H.wk !== wk) { H.wk = wk; H.slain = []; }
      return H;
    },
    wbhBosses() {
      const wg = this.worldGen; if (!wg || !wg.zones) return [];
      return wg.zones.filter((z) => z.worldBoss).map((z) => ({ type: z.worldBoss.type, name: z.worldBoss.name.replace(/^The\s+/, ''), zone: z.name }));
    },

    grantKillRewards(mob, fromNetwork) {
      const r = orig.grantKillRewards.apply(this, arguments);
      try {
        const p = this.player;
        if (mob && mob.ascended && (p.level || 1) >= CAP && Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= 110) {
          const H = this.wbhState(); if (!H) return r;
          const type = mob.typeKey || (mob.bossDef && mob.bossDef.type);
          H.total = (H.total || 0) + 1;
          const fresh = type && !H.slain.includes(type);
          if (fresh) H.slain.push(type);
          const all = this.wbhBosses();
          const n = all.filter((b) => H.slain.includes(b.type)).length;
          if (fresh && this.showLootToast) this.showLootToast(`🐉 Ascended Hunt ${n}/${all.length}: ${mob.ascBase ? mob.ascBase.name : mob.name} slain!`);
          if (all.length && n >= all.length && H.paid !== H.wk) { H.paid = H.wk; setTimeout(() => this.wbhCache(), 2500); }
          this.wbhTitles();
          if (this.saveMMOState) this.saveMMOState();
          this._rwTrk = 0.05;
        }
      } catch (e) { console.warn('[ascend hunt]', e); }
      return r;
    },

    // every Ascended boss this week: the Hunter's Cache
    wbhCache() {
      const p = this.player; if (!p || !this.generateItem || !this.spawnItemDrop) return;
      const L = p.level || 1;
      const myth = Math.random() < 0.3;
      const drops = [
        this.generateItem({ ilvl: L + 2, minRarity: 'legendary', rarity: myth ? 'mythic' : 'legendary', cls: p.classId }),
        this.generateItem({ ilvl: L + 2, minRarity: 'epic', cls: p.classId }),
        this.generateItem({ ilvl: L + 2, minRarity: 'epic' })
      ];
      drops.forEach((it, i) => this.spawnItemDrop(p.pos.clone(), it, i === 0 ? Math.round(L * 900) : 0, null));
      try { if (this.gainXP) this.gainXP(60000, true); } catch (e) { /* xp */ }
      p.shards = (p.shards || 0) + 60;
      const msg = `Every world boss slain in Ascended form this week. A ${myth ? 'MYTHIC' : 'legendary'} piece, two epics, gold, 60 shards and Paragon XP. The hunt resets Monday.`;
      if (this.fameBanner) this.fameBanner("HUNTER'S CACHE", '🐉 Ascended Hunt complete', msg);
      else if (this.showLootToast) this.showLootToast("🐉 Hunter's Cache! " + msg);
      this.addChatMessage('World Boss', `🏆 ${p.name || 'You'} completed this week's Ascended Hunt!`, 'sys-boss');
      if (this.saveMMOState) this.saveMMOState();
    },

    wbhTitles() {
      if (!COS || !this.gc) return;
      const G = this.gc(); if (!G || !G.own) return;
      const H = this.wbhState(); if (!H) return;
      let newest = null;
      TITLES.forEach((t) => { if ((H.total || 0) >= t.n && !G.own.includes(t.id)) { G.own.push(t.id); newest = t; } });
      if (!newest) return;
      if (!G.title || /^(pt_|wb_)/.test(G.title)) G.title = newest.id;
      if (this.broadcastPlayerState) this.broadcastPlayerState(false);
      const nx = TITLES.find((t) => t.n > (H.total || 0));
      if (this.fameBanner) this.fameBanner('NEW TITLE', `${newest.icon} ${esc(newest.name)}`, `${newest.n} Ascended world bosses slain${nx ? `. Next: ${esc(nx.name)} at ${nx.n}` : ''}`);
    },

    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      try {
        const body = document.getElementById('story-tracker-body');
        if (!body || !this.isInWorld || this._op || (this.player.level || 1) < CAP) return r;
        const H = this.wbhState(), all = this.wbhBosses();
        if (!H || !all.length) return r;
        ensureCss();
        const n = all.filter((b) => H.slain.includes(b.type)).length;
        const div = document.createElement('div'); div.className = 'cr-wbh';
        div.innerHTML = `<div class="h"><span>🐉 ASCENDED HUNT ${n}/${all.length}</span><span>${H.paid === H.wk ? 'done · ' : ''}${weekLeft()} left</span></div>` +
          all.map((b) => `<span class="b${H.slain.includes(b.type) ? ' done' : ''}" title="${esc(b.zone)}">${H.slain.includes(b.type) ? '✓' : '○'} ${esc(b.name)}</span>`).join('') +
          (H.paid === H.wk ? '' : `<div style="opacity:.75;margin-top:2px">World bosses rise to your level. Slay each once this week for the Hunter's Cache.</div>`);
        body.appendChild(div);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      // the host repeats each Ascended boss for heroes who arrive mid-fight
      this._wbhT = (this._wbhT || 0) - (dt || 0.016);
      if (this._wbhT <= 0) {
        this._wbhT = 10;
        try {
          if (isHost(this) && this.remotePeers && this.remotePeers.size > 0 && this.monsters) {
            this.monsters.forEach((m) => { if (m.ascended && !m.dead && m.bossState && m.bossState.engaged) this.wbhSend(m); });
          }
        } catch (e) { /* next time */ }
      }
      return r;
    }
  });
})();
