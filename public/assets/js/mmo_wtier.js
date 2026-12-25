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
 *  CLIMB: defeat any boss (zone boss or world boss) on your highest tier to unlock the next one
 *  (2 bosses per tier above Tier 20, 3 above Tier 50). Up to Tier 100.
 *  CHRONO GATES (Dec 2026: the top hero climbed 2 → 23 in two days): entering a new band of ten
 *  (Tier 11, 21, 31 … 91) needs a CHRONO RATING of 1, 3, 5 … 17: 1 per Chrono piece worn plus 1 per
 *  attunement level on it. Tiers already unlocked are kept. The tracker, the tier picker and the Forge's
 *  Chrono Workshop show the next goal. A hero who has cleared Rift Trials starts at half their best Trial tier + 1.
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
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);
  const hpF = (T, lv) => T >= 2 ? (lv < CAP ? M.mobHp(CAP) / M.mobHp(lv) : 1) * Math.pow(HP_GROW, T - 1) : 1;
  const dmgF = (T, lv) => T >= 2 ? (lv < CAP ? M.mobDmg(CAP) / M.mobDmg(lv) : 1) * Math.pow(DMG_GROW, T - 1) : 1;

  // each band of tiers has its own colour and sky: the higher you go, the stranger the world looks
  const BANDS = [
    { from: 50, name: 'Gilded Epoch', ui: '#ffd36b', hex: 0xffd36b, sky: { horizon: 0xc08a2a, zenith: 0x2a1a06, fog: 0x8a6a34 }, k: 0.46 },
    { from: 25, name: 'Crimson Breach', ui: '#ff5a6e', hex: 0xff5a6e, sky: { horizon: 0xa0303c, zenith: 0x2a0a14, fog: 0x7a3440 }, k: 0.4 },
    { from: 10, name: 'Violet Rift', ui: '#b98cff', hex: 0xb98cff, sky: { horizon: 0x6a3fa0, zenith: 0x1d0f3a, fog: 0x58407a }, k: 0.32 },
    { from: 2, name: 'Astral Tide', ui: '#7fd8ff', hex: 0x7fd8ff, sky: { horizon: 0x2a6f8a, zenith: 0x0d2a44, fog: 0x3a6d80 }, k: 0.24 }
  ];
  const band = (T) => BANDS.find((b) => T >= b.from) || BANDS[BANDS.length - 1];
  // the climb's gates: Chrono Rating to enter a new band of ten, and bosses per tier
  const gateNeed = (next) => (next > 10 && (next - 1) % 10 === 0 ? 2 * ((next - 1) / 10) - 1 : 0);
  const bossNeed = (next) => (next > 50 ? 3 : next > 20 ? 2 : 1);
  const xpBonus = (T) => Math.round(Math.min(3, 0.2 * (T - 1)) * 100);
  const eliteShare = (T) => Math.round(Math.min(ELITE_MAX, ELITE_PER_T * (T - 1)) * 100);

  const css = `
  /* ---- picker ---- */
  #cr-wtp { position: fixed; inset: 0; z-index: 4200; display: flex; align-items: center; justify-content: center; background: radial-gradient(ellipse at center, rgba(8,10,18,.55), rgba(2,3,8,.88)); animation: crWtpIn .25s ease-out; }
  @keyframes crWtpIn { from { opacity: 0; } to { opacity: 1; } }
  #cr-wtp .box { width: min(94vw, 560px); max-height: 92vh; overflow: auto; padding: 18px 18px 16px; border-radius: 4px; color: #e6e1d6; font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    background: linear-gradient(168deg, rgba(17,20,30,.98), rgba(9,11,17,.99)); border: 1px solid var(--wc, #7fd8ff); box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 40px color-mix(in srgb, var(--wc, #7fd8ff) 35%, transparent), 0 24px 60px rgba(0,0,0,.8); }
  #cr-wtp .k { text-align: center; font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .32em; color: var(--wc); }
  #cr-wtp .big { text-align: center; font: 600 34px/1.1 'Cinzel', serif; color: #fff; text-shadow: 0 0 18px var(--wc), 0 2px 10px rgba(0,0,0,.9); margin: 4px 0 2px; }
  #cr-wtp .bn { text-align: center; font: 600 12px 'Cinzel', serif; letter-spacing: .18em; color: var(--wc); margin-bottom: 10px; }
  #cr-wtp .strip { display: flex; gap: 8px; overflow-x: auto; padding: 8px 4px 10px; scroll-snap-type: x proximity; scrollbar-width: thin; }
  #cr-wtp .md { flex: none; width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; scroll-snap-align: center; cursor: pointer; position: relative;
    font: 800 15px 'Plus Jakarta Sans', sans-serif; color: #e9f4ff; background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--mc) 55%, #111), #0b0d15 75%); border: 2px solid color-mix(in srgb, var(--mc) 70%, transparent); transition: transform .12s; }
  #cr-wtp .md:hover { transform: scale(1.08); }
  #cr-wtp .md.sel { transform: scale(1.18); box-shadow: 0 0 0 2px #fff, 0 0 18px var(--mc); }
  #cr-wtp .md.cur::after { content: 'NOW'; position: absolute; bottom: -12px; font: 800 8px 'Plus Jakarta Sans', sans-serif; letter-spacing: .1em; color: var(--mc); }
  #cr-wtp .md.lock { cursor: default; opacity: .45; filter: grayscale(.6); font-size: 12px; }
  #cr-wtp .det { margin: 6px 0 4px; padding: 10px 12px; border-left: 2px solid var(--wc); background: rgba(255,255,255,.035); font-size: 12.5px; line-height: 1.55; }
  #cr-wtp .det div { display: flex; gap: 9px; align-items: baseline; }
  #cr-wtp .det b { color: #fff; }
  #cr-wtp .acts { display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap; }
  #cr-wtp .acts button { all: unset; cursor: pointer; padding: 11px 18px; border-radius: 3px; font: 600 11.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .08em; color: #e6e1d6; background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); border: 1px solid rgba(154,164,184,.28); }
  #cr-wtp .acts .go { padding: 12px 24px; font: 700 13px 'Cinzel', serif; letter-spacing: .16em; color: #fff; text-shadow: 0 0 10px var(--wc); border-color: var(--wc); background: linear-gradient(180deg, color-mix(in srgb, var(--wc) 35%, #10131c), #0c0e16); box-shadow: 0 0 18px color-mix(in srgb, var(--wc) 45%, transparent); animation: crWtGo 1.8s ease-in-out infinite; }
  #cr-wtp .acts .go[disabled] { animation: none; opacity: .45; cursor: default; }
  @keyframes crWtGo { 50% { box-shadow: 0 0 30px var(--wc); } }
  /* ---- the entry banner ---- */
  #cr-wt-ban { position: fixed; left: 50%; top: 30%; transform: translate(-50%, -50%); z-index: 4100; pointer-events: none; text-align: center; white-space: nowrap; animation: crWtBan 3.6s ease-out forwards; }
  #cr-wt-ban .a { font: 700 11px 'Plus Jakarta Sans', sans-serif; letter-spacing: .5em; color: var(--wc); text-shadow: 0 0 10px var(--wc); }
  #cr-wt-ban .b { font: 600 clamp(34px, 7vw, 64px)/1.05 'Cinzel', serif; color: #fff; letter-spacing: .08em; text-shadow: 0 0 24px var(--wc), 0 0 60px var(--wc), 0 3px 12px #000; }
  #cr-wt-ban .c { margin-top: 6px; font: 600 13px 'Cinzel', serif; letter-spacing: .2em; color: var(--wc); text-shadow: 0 2px 8px #000; }
  #cr-wt-ban .d { margin-top: 6px; font: 600 12px 'Plus Jakarta Sans', sans-serif; color: #e8e2d4; text-shadow: 0 2px 6px #000; white-space: normal; max-width: 86vw; }
  @keyframes crWtBan { 0% { opacity: 0; transform: translate(-50%, -50%) scale(1.5); letter-spacing: .4em; } 12% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 78% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -58%) scale(.98); } }
  /* ---- the tier atmosphere ---- */
  #cr-wt-aura { position: fixed; inset: 0; z-index: 2; pointer-events: none; opacity: 0; transition: opacity 1.5s;
    background: radial-gradient(ellipse at center, transparent 55%, color-mix(in srgb, var(--wc) 22%, transparent) 88%, color-mix(in srgb, var(--wc) 34%, transparent) 100%); animation: crWtAura 4.5s ease-in-out infinite; }
  #cr-wt-aura.on { opacity: 1; }
  @keyframes crWtAura { 50% { filter: brightness(1.35); } }
  .zone-pill.cr-wt-pill { cursor: pointer; pointer-events: auto; border-color: var(--wc) !important; box-shadow: 0 0 0 1px rgba(4,5,9,.8), 0 0 14px color-mix(in srgb, var(--wc) 55%, transparent) !important; animation: crWtBadge 2.4s ease-in-out infinite; }
  .zone-pill.cr-wt-pill #hud-zone-level { color: var(--wc) !important; text-shadow: 0 0 8px color-mix(in srgb, var(--wc) 70%, transparent); }
  #cr-wt-badge { display: flex; width: max-content; max-width: 92vw; align-items: center; gap: 5px; margin: 5px auto 0; padding: 2px 9px; border-radius: 10px; cursor: pointer; pointer-events: auto;
    font: 800 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .14em; color: #fff; background: color-mix(in srgb, var(--wc) 26%, rgba(8,10,16,.8)); border: 1px solid var(--wc); box-shadow: 0 0 10px color-mix(in srgb, var(--wc) 60%, transparent); text-shadow: 0 0 6px var(--wc); animation: crWtBadge 2.4s ease-in-out infinite; }
  @keyframes crWtBadge { 50% { box-shadow: 0 0 18px var(--wc); } }
  #cr-wt-next { position: fixed; left: 50%; bottom: 22%; transform: translateX(-50%); z-index: 4100; display: flex; gap: 10px; align-items: center; padding: 10px 12px 10px 16px; border-radius: 4px;
    background: rgba(9,11,17,.94); border: 1px solid var(--wc); box-shadow: 0 0 24px color-mix(in srgb, var(--wc) 45%, transparent); color: #e6e1d6; font: 600 12.5px 'Plus Jakarta Sans', sans-serif; animation: crWtpIn .3s ease-out; }
  #cr-wt-next button { all: unset; cursor: pointer; padding: 9px 14px; border-radius: 3px; font: 700 12px 'Cinzel', serif; letter-spacing: .12em; color: #fff; border: 1px solid var(--wc); background: color-mix(in srgb, var(--wc) 30%, #10131c); text-shadow: 0 0 8px var(--wc); }
  #cr-wt-next .x { font: 700 14px sans-serif; padding: 6px 8px; border: 0; background: none; opacity: .6; }
  /* ---- tracker ---- */
  #story-tracker-body .cr-wt { cursor: pointer; pointer-events: auto; border-left-color: var(--wc, #7fd8ff) !important; }
  #story-tracker-body .cr-wt .h span:first-child { color: var(--wc, #9fe2ff); text-shadow: 0 0 8px color-mix(in srgb, var(--wc, #7fd8ff) 60%, transparent); }
  #story-tracker-body .cr-wt { margin-top: 6px; padding: 6px 8px; border-left: 2px solid #7fd8ff; background: rgba(127,216,255,.07); font-size: 11.5px; line-height: 1.45; color: #e8dfcc; }
  #story-tracker-body .cr-wt .h { display: flex; align-items: center; justify-content: space-between; gap: 6px; font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .16em; color: #9fe2ff; margin-bottom: 2px; }
  #story-tracker-body .cr-wt button { pointer-events: auto; cursor: pointer; height: 22px; padding: 0 8px; margin-left: 4px; border: 1px solid var(--wc, #7fd8ff); border-radius: 5px; background: rgba(10,30,45,.85); color: #dff6ff; font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .08em; }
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
    generateItem: GP.generateItem, itemTooltipHtml: GP.itemTooltipHtml, mitigation: GP.mitigation, chronoItem: GP.chronoItem, applyDayNight: GP.applyDayNight
  };

  Object.assign(GP, {
    wtState() {
      const st = this.mmoState; if (!st) return null;
      const S = st.wtier || (st.wtier = { sel: 1, max: 1, seen: 0 });
      if ((this.player && this.player.level || 1) >= CAP) {
        if (S.max < 2) S.max = 2;
        const tb = (st.trials && st.trials.best) || 0;               // a proven hero starts higher: half their best Rift Trial
        if (tb >= 4 && S.max < Math.floor(tb / 2) + 1) {
          let t = S.max; const want = Math.min(MAX_T, Math.floor(tb / 2) + 1), cr = this.wtChronoRating();
          while (t < want && cr >= gateNeed(t + 1)) t++;
          S.max = t;
        }
      }
      S.max = Math.max(1, Math.min(MAX_T, S.max | 0));
      S.sel = Math.max(1, Math.min(S.max, S.sel | 0));
      return S;
    },

    // the next band gate above the hero's highest tier: { t, need }
    wtNextGate() {
      const S = this.wtState(); if (!S || S.max >= MAX_T) return null;
      for (let t = S.max + 1; t <= MAX_T; t++) { const n = gateNeed(t); if (n) return { t, need: n }; }
      return null;
    },
    // Chrono Rating: 1 per Chrono piece worn + 1 per attunement level on it
    wtChronoRating() {
      const eq = (this.mmoState && this.mmoState.equip) || {};
      let r = 0;
      Object.keys(eq).forEach((k) => { const it = eq[k]; if (it && it.rarity === 'chrono') r += 1 + (it.attune || 0); });
      return r;
    },
    // what stands between the hero and the next tier: { next, rating, need, kills, killsNeed }
    wtGoal() {
      const S = this.wtState(); if (!S || S.max >= MAX_T || S.max < 2) return null;
      const next = S.max + 1;
      return { next, rating: this.wtChronoRating(), need: gateNeed(next), kills: Math.min(S.bk || 0, bossNeed(next)), killsNeed: bossNeed(next) };
    },
    wtGoalText(g) {
      g = g || this.wtGoal(); if (!g) return '';
      if (g.need && g.rating < g.need) return `🔒 Tier ${g.next} needs Chrono Rating ${g.need} (you have ${g.rating}): wear Chrono gear and attune it at the Forge.`;
      return `Defeat ${g.killsNeed > 1 ? g.killsNeed + ' bosses' : 'any boss'} here to unlock Tier ${g.next}${g.killsNeed > 1 ? ` (${g.kills}/${g.killsNeed})` : ''}.`;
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
          const next = S.max + 1, need = gateNeed(next), cr = this.wtChronoRating();
          if (need && cr < need) {
            if (this.showLootToast) this.showLootToast(`🔒 World Tier ${next} needs Chrono Rating ${need} (you have ${cr}). Wear Chrono gear and attune it at the Forge.`);
            this.addChatMessage('World Tier', `🔒 Tier ${next} is sealed: Chrono Rating ${cr}/${need}. Each Chrono piece you wear counts 1, each attunement +1 more.`, 'sys-boss');
            if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
            throw 0;                                                         // nothing unlocked
          }
          S.bk = (S.bk || 0) + 1;
          if (S.bk < bossNeed(next)) {
            if (this.showLootToast) this.showLootToast(`🌍 Tier ${next}: boss ${S.bk}/${bossNeed(next)} defeated`);
            if (this.saveMMOState) this.saveMMOState();
            if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
            throw 0;
          }
          S.bk = 0;
          S.max = mob.wt + 1;
          const msg = `Defeating ${String(mob.name || 'a boss').slice(0, 30)} opened World Tier ${R(S.max)}. Tougher monsters, better loot.`;
          if (this.fameBanner) this.fameBanner('WORLD TIER UNLOCKED', `🌍 World Tier ${R(S.max)}`, msg);
          else if (this.showLootToast) this.showLootToast('🌍 ' + msg);
          this.addChatMessage('World Tier', `🌍 ${p.name || 'You'} unlocked World Tier ${R(S.max)}!`, 'sys-boss');
          if (this.saveMMOState) this.saveMMOState();
          if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
          if (isHost(this) && S.sel === mob.wt) setTimeout(() => this.wtOfferNext(S.max), 2500);
          if (this.famePost) this.famePost().then(() => { this._fameAt = 0; }).catch(() => {});   // the World Tier board
        }
      } catch (e) { if (e !== 0) console.warn('[wtier climb]', e); }
      return r;
    },

    // more XP (Paragon XP at the cap) from tiered kills: +20% per tier above 1, up to +300%
    gainXP(amount, showText) {
      if (this._wtKill >= 2 && amount > 0) amount = Math.round(amount * (1 + Math.min(3, 0.2 * (this._wtKill - 1))));
      return orig.gainXP.call(this, amount, showText);
    },

    // ---- choosing a tier ----
    // set the tier at once (no ceremony): kept for tests and old callers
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

    // ---- the World Tier chooser ----
    wtOpenPicker(pre, note) {
      const S = this.wtState(); if (!S || (this.player.level || 1) < CAP) return;
      if (!isHost(this)) { if (this.showLootToast) this.showLootToast("🌍 You're in someone else's world: the host picks the World Tier."); return; }
      ensureCss();
      document.querySelectorAll('#cr-wtp, #cr-wt-next').forEach((x) => x.remove());
      this.audio?.prepareMastery?.();
      this._wtNew = false;
      let sel = Math.max(1, Math.min(S.max, pre || S.sel || 1));
      const c = document.createElement('div'); c.id = 'cr-wtp';
      const draw = () => {
        const B = band(Math.max(2, sel)), cur = S.sel || 1;
        c.style.setProperty('--wc', sel >= 2 ? B.ui : '#c8ccd6');
        const meds = [];
        for (let t = 1; t <= S.max; t++) meds.push(`<button type="button" class="md${t === sel ? ' sel' : ''}${t === cur ? ' cur' : ''}" data-t="${t}" style="--mc:${t >= 2 ? band(t).ui : '#c8ccd6'}">${t}</button>`);
        if (S.max < MAX_T) meds.push(`<div class="md lock" style="--mc:${band(S.max + 1).ui}" title="${esc(this.wtGoalText())}">🔒</div>`);
        const det = sel < 2
          ? `<div><span>🌿</span><span><b>The normal world.</b> Monsters keep their zone levels and normal loot.</span></div>`
          : [
            ['⚔️', `Monsters <b>Level 50</b>: <b>+${Math.round((Math.pow(HP_GROW, sel - 1) - 1) * 100)}%</b> health, <b>+${Math.round((Math.pow(DMG_GROW, sel - 1) - 1) * 100)}%</b> damage`],
            ['🗡️', `They pierce <b>${Math.round(pierce(sel) * 100)}%</b> of your armor · <b>${eliteShare(sel)}%</b> are ★ Tierborn elites`],
            ['🎁', `<b>Ascended gear</b>, item level <b>${CAP + sel - 1}–${CAP + sel + 1}</b> · more gold and drops`],
            ['✨', `<b>+${xpBonus(sel)}%</b> Paragon XP`],
            ...(sel === S.max && S.max < MAX_T ? [[(this.wtGoal() || {}).need > this.wtChronoRating() ? '🔒' : '⏫', esc(this.wtGoalText())]] : []),
            ...(this.wtGoal() ? [['⌛', `Chrono Rating <b>${this.wtChronoRating()}</b>${this.wtNextGate() ? ` · Tier ${this.wtNextGate().t} needs <b>${this.wtNextGate().need}</b>` : ''}`]] : [])
          ].map(([i, t]) => `<div><span>${i}</span><span>${t}</span></div>`).join('');
        const go = sel === cur ? 'You are here' : sel < 2 ? 'Return to the normal world' : `Enter World Tier ${sel}`;
        c.innerHTML = `<div class="box">
          <div class="k">${note ? esc(note) : 'WORLD TIERS'}</div>
          <div class="big">${sel < 2 ? 'THE NORMAL WORLD' : 'WORLD TIER ' + sel}</div>
          <div class="bn">${sel < 2 ? 'Tier 1' : B.name}${sel === S.max && sel >= 2 ? ' · your highest' : ''}</div>
          <div class="strip">${meds.join('')}</div>
          <div class="det">${det}</div>
          <div class="acts"><button type="button" data-a="close">Close</button><button type="button" class="go" data-a="go" ${sel === cur ? 'disabled' : ''}>${go}</button></div></div>`;
        const m = c.querySelector('.md.sel'); if (m) m.scrollIntoView({ block: 'nearest', inline: 'center' });
      };
      ['pointerdown', 'touchstart', 'mousedown', 'wheel'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        const md = e.target.closest('.md[data-t]');
        if (md) { sel = +md.dataset.t; draw(); try { if (this.audio && this.audio.playSample) this.audio.playSample('ui_select'); } catch (er) { /* audio */ } return; }
        const b = e.target.closest('button[data-a]');
        if (!b && e.target !== c) return;
        const close = () => { c.remove(); document.removeEventListener('keydown', key, true); };
        if (!b || b.dataset.a === 'close') { close(); return; }
        if (b.dataset.a === 'go') { close(); this.wtEnter(sel); }
      });
      const key = (e) => { if (e.key === 'Escape' && c.isConnected) { e.stopPropagation(); c.remove(); document.removeEventListener('keydown', key, true); } };
      document.addEventListener('keydown', key, true);
      draw();
      document.body.appendChild(c);
      const m = c.querySelector('.md.sel'); if (m) m.scrollIntoView({ block: 'nearest', inline: 'center' });
      try { if (this.audio && this.audio.playUI) this.audio.playUI('open'); } catch (e) { /* audio */ }
    },

    // ---- entering a tier: the world visibly rises (or calms) around the hero ----
    wtEnter(T) {
      const S = this.wtState(); if (!S) return;
      if (!isHost(this)) { if (this.showLootToast) this.showLootToast("🌍 You're in someone else's world: the host picks the World Tier."); return; }
      T = Math.max(1, Math.min(S.max, T | 0));
      if (T === S.sel) { this._wtQueue = 0; return; }
      if (performance.now() - (this._lastCombatTime || -1e9) < 5000) {
        this._wtQueue = T;
        if (this.showLootToast) this.showLootToast(`🌍 World Tier ${T}: entering as soon as the fight ends`);
        return;
      }
      this._wtQueue = 0;
      const up = T > (S.sel || 1);
      this.wtFx(T, up);
      this._wtQuiet = true;
      setTimeout(() => {
        S.sel = T;
        if (this.saveMMOState) this.saveMMOState();
        try { this.wtTick(); } finally { this._wtQuiet = false; }
        if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
      }, 700);
    },

    wtFx(T, up) {
      ensureCss();
      const B = band(Math.max(2, T)), col = T >= 2 ? B.ui : '#bfe8d0', hex = T >= 2 ? B.hex : 0xbfe8d0;
      const p = this.player; if (!p) return;
      const at = new THREE.Vector3(p.pos.x, 0, p.pos.z);
      try {
        if (this.slowMo) this.slowMo(0.3, 0.9);
        if (this.epicFlash) this.epicFlash(0.55, 620, col);
        if (this.epicEdge) this.epicEdge(0.9, 1100);
        if (this.shakeCamera) this.shakeCamera(up ? 0.5 : 0.25, 0.7);
        if (this.vfxPillar) { this.vfxPillar(at, 30, 2.8, hex, 0xffffff, 0); this.vfxPillar(at, 18, 5.5, hex, hex, 0.25); }
        if (this.vfxShock) { this.vfxShock(at.clone().setY(0.2), 26, 2.6, hex, 0xffffff, { r0: 0.6, dur: 1.1 }); this.vfxShock(at.clone().setY(0.2), 14, 1.6, 0xffffff, hex, { r0: 0.3, dur: 0.7 }); }
        if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(p.pos.x, 1.2, p.pos.z), 70, { cols: [hex, 0xffffff], speed: [4, 13], life: [0.6, 1.4], grav: 3, width: 0.06, upBias: 0.85 });
        if (up && T >= 2 && this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.2);
        if (!this.audio?.playFeedback?.(up ? 'mp_rise' : 'mp_settle', up ? .43 : .36)) {
          this.audio?.playSpell?.('ult');
          this.audio?.playSample?.('fs_impact_big', up ? .8 : 1.1, .8);
        }
        if (this.haptic) this.haptic([40, 60, 40, 60, 90]);
        // the monsters nearby rise with the world, one after another
        if (T >= 2 && this.monsters && this.vfxPillar) {
          this.monsters.filter((m) => m && !m.dead && m.pos && m.wtBase).map((m) => [m, Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z)])
            .filter((x) => x[1] < 70).sort((a, b) => a[1] - b[1]).slice(0, 14)
            .forEach(([m, d], i) => setTimeout(() => { if (!m.dead && this.vfxPillar) this.vfxPillar(new THREE.Vector3(m.pos.x, 0, m.pos.z), 9, 1.1, hex, 0xffffff, 0); }, 500 + d * 14 + i * 40));
        }
      } catch (e) { /* effects are optional */ }
      document.querySelectorAll('#cr-wt-ban').forEach((x) => x.remove());
      const bn = document.createElement('div'); bn.id = 'cr-wt-ban'; bn.style.setProperty('--wc', col);
      bn.innerHTML = T >= 2
        ? `<div class="a">${up ? 'THE WORLD RISES' : 'THE WORLD SETTLES'}</div><div class="b">WORLD TIER ${T}</div><div class="c">${B.name}</div><div class="d">Monsters Level 50 · +${Math.round((Math.pow(HP_GROW, T - 1) - 1) * 100)}% health · +${Math.round((Math.pow(DMG_GROW, T - 1) - 1) * 100)}% damage · Ascended loot, item level ${CAP + T - 1}+</div>`
        : `<div class="a">THE RIFT CALMS</div><div class="b">THE NORMAL WORLD</div><div class="c">World Tier 1</div>`;
      document.body.appendChild(bn);
      setTimeout(() => { if (bn.isConnected) bn.remove(); }, 3700);
    },

    // offer the next tier right away when it opens
    wtOfferNext(T) {
      ensureCss();
      document.querySelectorAll('#cr-wt-next').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-wt-next'; c.style.setProperty('--wc', band(T).ui);
      c.innerHTML = `<span>🌍 World Tier ${T} is open</span><button type="button" data-a="go">Enter Tier ${T}</button><button type="button" class="x" data-a="x" aria-label="Not now">✕</button>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('button'); if (!b) return;
        c.remove();
        if (b.dataset.a === 'go') this.wtEnter(T);
      });
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 20000);
    },

    // ---- the tier atmosphere: tinted sky and fog, a glowing edge, rift embers and lightning ----
    applyDayNight(dt) {
      const r = orig.applyDayNight ? orig.applyDayNight.apply(this, arguments) : undefined;
      try {
        const T = this._wtCur || 1, U = this.skyUniforms;
        const W = this._wtSky || (this._wtSky = { k: 0, h: new THREE.Color(), z: new THREE.Color(), f: new THREE.Color(), s: new THREE.Color(), T: 0 });
        const want = T >= 2 && !this.cutsceneActive ? band(T).k : 0;
        W.k += (want - W.k) * Math.min(1, (dt || 0.016) * 0.8);
        if (T >= 2 && W.T !== T) { const sk = band(T).sky; W.h.setHex(sk.horizon); W.z.setHex(sk.zenith); W.f.setHex(sk.fog); W.s.setHex(sk.horizon).lerp(new THREE.Color(0xffffff), 0.45); W.T = T; }
        if (U && U.uHorizonColor && W.k > 0.002 && this.scene && this.scene.fog) {
          U.uHorizonColor.value.lerp(W.h, W.k);
          U.uZenithColor.value.lerp(W.z, W.k);
          this.scene.fog.color.lerp(W.f, W.k * 0.85);
          if (U.uFogColor) U.uFogColor.value.copy(this.scene.fog.color);
        }
        // the light itself takes the tier's colour, so the whole world looks different
        if (W.k > 0.002) {
          if (this.hemiLight) { this.hemiLight.color.lerp(W.h, W.k * 0.55); this.hemiLight.groundColor.lerp(W.f, W.k * 0.4); }
          if (this.sunLight) this.sunLight.color.lerp(W.s, W.k * 0.6);
        }
      } catch (e) { /* sky is optional */ }
      return r;
    },

    wtAmbience(dt) {
      const T = this._wtCur || 1, on = T >= 2 && this.isInWorld && !this._op && !this.cutsceneActive;
      let a = document.getElementById('cr-wt-aura');
      if (on && !a) { ensureCss(); a = document.createElement('div'); a.id = 'cr-wt-aura'; document.body.appendChild(a); }
      if (a) { if (on) a.style.setProperty('--wc', band(T).ui); a.classList.toggle('on', on); }
      // the zone name pill glows in the tier colour (no extra badge: the climate meter docks under it)
      document.querySelectorAll('#cr-wt-badge').forEach((x) => x.remove());
      const lv = document.getElementById('hud-zone-level');
      const pill = lv && lv.closest('.zone-pill');
      if (pill) {
        pill.classList.toggle('cr-wt-pill', on);
        if (on) pill.style.setProperty('--wc', band(T).ui); else pill.style.removeProperty('--wc');
        if (on && !pill.dataset.wtc) { pill.dataset.wtc = 1; pill.addEventListener('click', (e) => { if (pill.classList.contains('cr-wt-pill')) { e.stopPropagation(); this.wtOpenPicker(); } }); }
      }
      if (!on) return;
      const p = this.player; if (!p || !p.pos) return;
      // drifting rift embers around the hero
      this._wtEmb = (this._wtEmb || 0) - dt;
      if (this._wtEmb <= 0 && this.vfxSparks) {
        this._wtEmb = T >= 25 ? 0.18 : T >= 10 ? 0.26 : 0.36;
        const ang = Math.random() * Math.PI * 2, rr = 4 + Math.random() * 12;
        try { this.vfxSparks(new THREE.Vector3(p.pos.x + Math.cos(ang) * rr, 0.4 + Math.random() * 1.5, p.pos.z + Math.sin(ang) * rr), 2, { cols: [band(T).hex, 0xffffff], speed: [0.4, 1.4], life: [1.6, 2.8], grav: -0.6, width: 0.045, upBias: 1 }); } catch (e) { /* vfx */ }
      }
      // rift lightning in the sky, more often on higher tiers
      if (T >= 10 && this.triggerSkyRiftStrike) {
        this._wtBolt = (this._wtBolt || 8) - dt;
        if (this._wtBolt <= 0) { this._wtBolt = (T >= 25 ? 7 : 12) + Math.random() * 10; try { this.triggerSkyRiftStrike(0.55 + Math.random() * 0.4); } catch (e) { /* sky */ } }
      }
    },

    async wtIntro() {
      const S = this.wtState(); if (!S || S.seen || (this.player.level || 1) < CAP || this._op) return;
      // let other welcome cards (daily, Lyra, level-up…) close first, up to 40 s
      for (let i = 0; i < 80 && (this.isAnyModalOpen || this.cutsceneActive || document.querySelector('#cr-lyra-intro.on, .cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-bye, #cr-asc, #cr-fame-up, #cr-wtp')); i++) await new Promise((r) => setTimeout(r, 500));
      if (S.seen || this.mmoState?.endingPending || this._dp || document.querySelector('#cr-story-ending.on, #cr-dp-inv, #cr-dp-card')) return;
      S.seen = 1;
      if (this.saveMMOState) this.saveMMOState();
      this.wtOpenPicker(S.max, S.max > 2 ? `NEW · YOUR TRIAL RECORD OPENS TIERS 2–${S.max}` : 'NEW · WORLD TIERS UNLOCKED');
      this.addChatMessage('World Tier', `🌍 World Tier${S.max > 2 ? 's 2–' + S.max : ' 2'} unlocked: the whole world can rise to your power. Tap 🌍 World Tier in the quest tracker any time.`, 'sys-boss');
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
        div.style.setProperty('--wc', (host ? S.sel : act) >= 2 ? band(host ? S.sel : act).ui : '#7fd8ff');
        const paused = host && S.sel >= 2 && act < 2;
        div.innerHTML = `<div class="h"><span>🌍 WORLD TIER ${R(host ? S.sel : act)}${host ? ` / ${R(S.max)}` : ''}</span>` +
          (host ? `<span><button type="button" aria-label="Choose World Tier">${this._wtQueue ? 'Waiting…' : 'Choose ▸'}</button></span>` : '') + '</div>' +
          `<div class="s">${!host ? "The host's World Tier applies here." :
            paused ? 'Paused at Tier 1 while a hero below Level 50 is in your world.' :
            S.sel < 2 ? (S.max >= 2 ? `Tap to enter a World Tier: monsters rise to Level 50, better loot.` : '') :
            `Monsters Lv 50: +${Math.round((Math.pow(HP_GROW, S.sel - 1) - 1) * 100)}% health, +${Math.round((Math.pow(DMG_GROW, S.sel - 1) - 1) * 100)}% damage, pierce ${Math.round(pierce(S.sel) * 100)}% armor. Drops: Ascended gear, item level ${CAP + S.sel - 1}+. ${S.sel < S.max ? `Tier ${R(S.max)} unlocked: tap to enter it.` : S.max < MAX_T ? this.wtGoalText() : ''}`}</div>` +
          (host && S.max >= 2 && this.wtNextGate() ? `<div class="s" style="color:#ffe29a;">⌛ Chrono Rating ${this.wtChronoRating()} · Tier ${this.wtNextGate().t} needs ${this.wtNextGate().need}</div>` : '');
        if (host) div.addEventListener('click', (ev) => { ev.stopPropagation(); this._wtNew = false; this.wtOpenPicker(); });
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
      return T >= 2 ? 'Tier ' + R(T) : orig.zoneTierTag.call(this, short);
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
      try { this.wtAmbience(dt || 0); } catch (e) { /* cosmetic */ }
      return r;
    },

    // ---- Chrono gear ascends with its owner ----------------------------------------------------
    // Every Chrono piece a Level 50 hero owns (dropped, infused or attuned) rises to the top item level
    // of their highest unlocked World Tier, so Ascended drops never leave it behind. Its power,
    // bonuses and attunement are kept; damage, armor and Vitality grow on the normal item curve.
    chronoTargetIlvl() {
      const S = this.wtState ? this.wtState() : null;
      if (!S || !this.player || (this.player.level || 1) < CAP || S.max < 2) return 0;
      return CAP + 1 + S.max;
    },
    chronoAscendItem(it, target, T) {
      if (!it || it.rarity !== 'chrono' || !(target > 0) || (it.ilvl || 0) >= target) return false;
      const from = Math.max(1, it.ilvl || CAP);
      const kd = M.weaponDmg(target) / M.weaponDmg(from), ka = M.armorBudget(target) / M.armorBudget(from), kv = Math.pow(1.08, target - from);
      if (it.dmg) it.dmg = Math.round(it.dmg * kd);
      if (it.armor) it.armor = Math.round(it.armor * ka);
      if (it.affixes && it.affixes.vit) it.affixes.vit = Math.round(it.affixes.vit * kv);
      const B = it.chBase;
      if (B) {
        if (B.dmg) B.dmg = Math.round(B.dmg * kd);
        if (B.armor) B.armor = Math.round(B.armor * ka);
        if (B.aff && B.aff.vit) B.aff.vit = Math.round(B.aff.vit * kv);
      }
      if (it.value) it.value = Math.round(it.value * kd);
      it.ilvl = target; it.req = Math.min(it.req || CAP, CAP); it.asc = T;
      return true;
    },
    chronoAscendAll() {
      const st = this.mmoState, target = this.chronoTargetIlvl();
      if (!st || !target) return 0;
      const T = this.wtState().max;
      let n = 0, eq = false;
      Object.keys(st.equip || {}).forEach((k) => { if (this.chronoAscendItem(st.equip[k], target, T)) { n++; eq = true; } });
      (st.bag || []).forEach((it) => { if (this.chronoAscendItem(it, target, T)) n++; });
      if (!n) return 0;
      if (eq && this.recalcPlayerStats) this.recalcPlayerStats(false);
      if (eq && this.player._flair) this.player._flair.key = '';
      if (eq && this.broadcastPlayerState) this.broadcastPlayerState(false);
      if (this.saveMMOState) this.saveMMOState();
      if (this.addChatMessage) this.addChatMessage('Chrono', `⌛ Your Chrono gear ascended with you: ${n} piece${n > 1 ? 's' : ''} now item level ${target} (World Tier ${R(T)}). Power, bonuses and attunement kept.`, 'sys-loot');
      if (this.showLootToast) this.showLootToast(`⌛ Chrono gear ascended to item level ${target}`);
      return n;
    },
    // a fresh Chrono piece arrives already ascended
    chronoItem() {
      const it = orig.chronoItem.apply(this, arguments);
      try { const t = this.chronoTargetIlvl(); if (it && t) this.chronoAscendItem(it, t, this.wtState().max); } catch (e) { /* keep the item */ }
      return it;
    },

    wtTick() {
      if (this.isInWorld && this.mmoState) {
        try { this.chronoAscendAll(); } catch (e) { console.warn('[wtier] chrono', e); }
        try {
          const T = this.wtActive();
          const prev = this._wtCur || 1;
          if (T !== prev) {
            this._wtCur = T;
            this.wtRescaleAll(T);
            this.wtRefreshZoneLabel();
            if (this.showLootToast && !this._wtQuiet && (prev >= 2 || T >= 2)) this.showLootToast(T >= 2 ? `🌍 World Tier ${R(T)}: monsters are Level 50, +${Math.round((Math.pow(HP_GROW, T - 1) - 1) * 100)}% health, +${Math.round((Math.pow(DMG_GROW, T - 1) - 1) * 100)}% damage. Better loot!` : '🌍 World Tier 1: the normal world.');
            if (isHost(this) && this.broadcastPlayerState) this.broadcastPlayerState(false);
            if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
          }
          if (this._wtQueue && isHost(this) && performance.now() - (this._lastCombatTime || -1e9) >= 5000) this.wtEnter(this._wtQueue);
          if ((this.player.level || 1) >= CAP && !this._wtIntroT) { this._wtIntroT = 1; setTimeout(() => this.wtIntro(), 6000); }
        } catch (e) { console.warn('[wtier]', e); }
      }
    }
  });
})();
