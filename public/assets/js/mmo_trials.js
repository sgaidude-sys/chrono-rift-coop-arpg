/* =============================================================================
 * Chrono-Rift — Rift Trials (end-game): endless tiers, milestones everyone can earn, weekly leagues
 *
 *  • RIFT TRIAL (from Level 30, quest tracker button, anywhere outside town): 5 waves in 4 minutes,
 *    the last one led by a Trial Warden. Clear it to unlock the next tier. Tiers never end: monster
 *    health grows 15% and damage 7% per tier. Pick any tier from 1 to your best + 1.
 *    Built on the Rift Surge machinery (same ring, same co-op sync): trial monsters use rift ids with
 *    elite codes 3 (normal) / 4 (elite) / 5 (Warden), so every client builds them the same way and
 *    every hero nearby gets their own chest and credit.
 *  • MILESTONES (tiers 5, 10, 15, 20, 30, 40, 50, 75, 100): a title, aura or weapon trail kept for
 *    good, plus Rift Sigils. Everyone who gets there earns them, however many got there first.
 *  • HALL OF FAME (mmo_fame.js): best tier ever, best tier this week, and a weekly LEAGUE by share
 *    of players (Bronze, Silver top 50%, Gold top 20%, Diamond top 5%, Chrono top 1%). The league
 *    you finished the week in pays a chest the next time you play after Monday.
 *
 *  Save: mmoState.trials = { best, bestLeft, pick, clears, wk, wbest, ms: [tiers], league }
 *  Off switch: ?trials=0 (or localStorage cr_trials_off = 1). window.CR_TRIALS.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('trials') === '0';
  try { if (localStorage.getItem('cr_trials_off') === '1') off = true; } catch (e) { /* storage blocked */ }

  const UNLOCK = 30, TIME = 240, WAVES = 5, RING = 12;
  const HP_GROW = 1.15, DMG_GROW = 1.07;
  const CAP = (M && M.WORLD && M.WORLD.levelCap) || 50;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const _v = window.THREE ? new THREE.Vector3() : null;

  // Monday 00:00 UTC of this week (same as the Hall of Fame server)
  const weekKey = (ms) => { const d = new Date(ms || Date.now()); const day = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10); };

  // ---- milestone rewards: cosmetics that are earned only here (star 0: never in the Rift Cache) ----
  const COSMETICS = {
    tt_riftwalker: { kind: 'title', star: 0, name: 'Rift Challenger', icon: '🌀', earned: true },
    tt_breaker: { kind: 'title', star: 0, name: 'Rift Breaker', icon: '⚔️', earned: true },
    tt_warden: { kind: 'title', star: 0, name: 'Wardenslayer', icon: '🗡️', earned: true },
    tt_timebreaker: { kind: 'title', star: 0, name: 'Timebreaker', icon: '⏳', earned: true },
    tt_chronarch: { kind: 'title', star: 0, name: 'Chronarch', icon: '⌛', earned: true },
    tt_eternal: { kind: 'title', star: 0, name: 'Eternal', icon: '♾️', earned: true },
    tt_sovereign: { kind: 'title', star: 0, name: 'Rift Sovereign', icon: '👁️', earned: true },
    au_tt_rift: { kind: 'aura', star: 0, name: 'Trial Riftlight Aura', icon: '🌀', earned: true, c: [0xb266ff, 0x7fe3ff, 0xffffff], at: 'orbit', grav: -0.6, sp: [0.3, 0.9], life: [0.7, 1.2] },
    au_tt_chrono: { kind: 'aura', star: 0, name: 'Chrono Halo Aura', icon: '⏳', earned: true, c: [0xffd56b, 0xfff1c2, 0xb266ff], at: 'above', grav: 0.6, sp: [0.2, 0.6], life: [0.8, 1.3] },
    au_tt_eternity: { kind: 'aura', star: 0, name: 'Eternity Aura', icon: '♾️', earned: true, c: [0xffffff, 0xff9ad8, 0x7fe3ff, 0xffd56b], at: 'body', grav: -1.2, sp: [0.4, 1.1], life: [0.6, 1.1] },
    tr_tt_riftfire: { kind: 'trail', star: 0, name: 'Riftfire Trail', icon: '🔮', earned: true, col: 0xb266ff },
    tr_tt_chrono: { kind: 'trail', star: 0, name: 'Chrono Trail', icon: '⌛', earned: true, col: 0xffd56b }
  };
  const MILESTONES = [
    { t: 5, give: ['tt_riftwalker'], sig: 2 },
    { t: 10, give: ['tt_breaker', 'au_tt_rift'], sig: 3 },
    { t: 15, give: ['tr_tt_riftfire'], sig: 3 },
    { t: 20, give: ['tt_warden'], sig: 4 },
    { t: 30, give: ['au_tt_chrono'], sig: 5 },
    { t: 40, give: ['tt_timebreaker'], sig: 6 },
    { t: 50, give: ['tt_chronarch', 'tr_tt_chrono'], sig: 8 },
    { t: 75, give: ['tt_eternal'], sig: 10 },
    { t: 100, give: ['tt_sovereign', 'au_tt_eternity'], sig: 15 }
  ];
  // weekly leagues, best first (share = top fraction of this week's Trial players)
  const LEAGUES = [
    { id: 'chrono', name: 'Chrono', icon: '💠', col: '#7fe3ff', share: 0.01, sig: 12, shards: 120, rar: 'legendary' },
    { id: 'diamond', name: 'Diamond', icon: '💎', col: '#9fd8ff', share: 0.05, sig: 8, shards: 80, rar: 'legendary' },
    { id: 'gold', name: 'Gold', icon: '🥇', col: '#f0c968', share: 0.20, sig: 5, shards: 50, rar: 'epic' },
    { id: 'silver', name: 'Silver', icon: '🥈', col: '#cfd6e0', share: 0.50, sig: 3, shards: 30, rar: 'epic' },
    { id: 'bronze', name: 'Bronze', icon: '🥉', col: '#d08c52', share: 1, sig: 2, shards: 15, rar: 'rare' }
  ];
  window.CR_TRIALS = { off, UNLOCK, TIME, MILESTONES, LEAGUES, COSMETICS, weekKey };
  if (off) return;
  const COS = window.CR_GACHA && CR_GACHA.COS;
  MILESTONES.forEach((ms) => ms.give.forEach((id) => { COSMETICS[id].how = `Rift Trial Tier ${ms.t}`; }));
  if (COS) Object.keys(COSMETICS).forEach((k) => { if (!COS[k]) COS[k] = COSMETICS[k]; });

  const TRIAL_ID = /^rift~([a-z_]+)~(\d+)~(\d+)~([345])~(\d+)~(-?\d+)~(-?\d+)$/;
  const isTrial = (rf) => !!(rf && (rf.trial || (rf.ids || []).some((id) => TRIAL_ID.test(id))));

  const CSS = `
  .cr-trial { margin-top: 6px; display: flex; align-items: stretch; gap: 4px; }
  .cr-trial .go { all: unset; flex: 1; cursor: pointer; padding: 6px 8px; border-radius: 3px; text-align: center; background: linear-gradient(180deg, rgba(48,22,70,.92), rgba(20,10,32,.95));
    border: 1px solid rgba(178,102,255,.45); border-left: 2px solid #b266ff; color: #ecd9ff; font: 800 11px 'Cinzel', serif; letter-spacing: .6px; }
  .cr-trial .go:hover { filter: brightness(1.18); }
  .cr-trial .go.off { opacity: .45; cursor: default; filter: none; }
  .cr-trial .ar { all: unset; cursor: pointer; width: 22px; text-align: center; border-radius: 3px; background: rgba(14,18,28,.9); border: 1px solid rgba(178,102,255,.3); color: #d7a6ff; font: 800 12px Inter, sans-serif; line-height: 26px; }
  .cr-trial .ar.off { opacity: .3; cursor: default; }
  .cr-trial-sub { font-size: 10px; color: rgba(236,217,255,.62); margin-top: 3px; text-align: center; }
  .cr-trial-sub b { color: #d7a6ff; }
  #rift-banner.trial { border-top-color: #b266ff; color: #ecd9ff; }
  #cr-trial-card { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 49; width: min(92vw, 400px); max-height: 88vh; overflow: auto; padding: 18px 20px 16px; border-radius: 3px;
    background: radial-gradient(ellipse at 50% 0%, rgba(178,102,255,.22), transparent 60%), linear-gradient(170deg, rgba(20,14,32,.98), rgba(8,9,16,.99));
    border: 1px solid rgba(178,102,255,.35); border-top: 2px solid #b266ff; box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 24px 60px rgba(0,0,0,.78); color: #e6deef; font: 500 12.5px/1.45 'Plus Jakarta Sans', Inter, sans-serif; text-align: center; }
  #cr-trial-card .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #b98cff; }
  #cr-trial-card .h { font: 600 28px/1.15 'Cinzel', serif; color: #f1e2ff; margin: 6px 0 8px; text-shadow: 0 2px 14px rgba(0,0,0,.8); }
  #cr-trial-card .ln { display: flex; gap: 9px; text-align: left; margin: 6px 0; } #cr-trial-card .ln span:first-child { width: 22px; text-align: center; font-size: 16px; flex: none; }
  #cr-trial-card b { color: #f3d478; }
  #cr-trial-card button { all: unset; cursor: pointer; margin-top: 12px; padding: 9px 22px; border-radius: 2px; border: 1px solid rgba(212,175,55,.75); background: linear-gradient(180deg,#3c2e16,#161007); color: #f5e2ae; font: 600 11.5px 'Cinzel', serif; letter-spacing: .16em; }
  body.touch-ui .cr-trial .go { font-size: 10.5px; padding: 7px 6px; }
  `;

  const orig = {};
  ['riftStart', 'riftNextWave', 'riftLocalWave', 'riftUpdate', 'riftEnd', 'getMobById', 'updateStoryTrackerUI', 'updateMMOWorld'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    trials() {
      const S = this.mmoState; if (!S) return null;
      if (!S.trials) S.trials = { best: 0, bestLeft: 0, pick: 1, clears: 0, wk: '', wbest: 0, ms: [], league: null };
      const T = S.trials;
      if (!Array.isArray(T.ms)) T.ms = [];
      const wk = weekKey();
      if (T.wk !== wk) { T.wk = wk; T.wbest = 0; }
      T.pick = Math.max(1, Math.min((T.best || 0) + 1, T.pick || (T.best || 0) + 1));
      return T;
    },
    trialUnlocked() { return !!(this.player && (this.player.level || 1) >= UNLOCK); },

    trialPick(d) {
      const T = this.trials(); if (!T) return;
      T.pick = Math.max(1, Math.min(T.best + 1, T.pick + d));
      this._rwTrk = 0.01;
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
    },

    trialRequest() {
      const p = this.player, T = this.trials();
      if (!p || !T || p.dead || !this.isInWorld) return;
      const say = (t) => { if (this.showLootToast) this.showLootToast(t); };
      if (this.riftStoryBusy?.()) { say('Finish the story encounter before opening a Trial.'); return; }
      if (!this.trialUnlocked()) { say(`⚔ Rift Trials unlock at Level ${UNLOCK}.`); return; }
      if (this._rift && this._rift.phase === 'wave') { say('🌀 A rift is already open.'); return; }
      if ((this._riftCdUntil || 0) > performance.now()) { say('🌀 The rift is still settling — try again in a moment.'); return; }
      if (this.isInTownSafeZone && this.isInTownSafeZone(p.pos)) { say('⚔ Trials cannot open inside town. Head out into the wilds!'); return; }
      const req = { x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), tier: T.pick, lv: p.level || 1, by: p.name || 'Hero', trial: 1 };
      if (this.riftHost()) this.riftStart(req);
      else if (this.broadcastGameEvent) { this.broadcastGameEvent('rift_req', Object.assign({ from: this.playerToken }, req)); say('⚔ Asking the host to open the Trial…'); }
    },

    riftStart(req) {
      if (!req || !req.trial) return orig.riftStart.apply(this, arguments);
      const zone = this.worldGen ? this.worldGen.zones[this.worldGen.zoneAt(req.x, req.z).i] : null;
      const pool = (zone && zone.mobs && zone.mobs.length ? zone.mobs : [{ type: 'meadow_slime', name: 'Slime' }]);
      const tier = Math.max(1, Math.min(999, req.tier | 0));
      const lv = Math.max(1, Math.min(CAP + 5, (req.lv || 1) + Math.floor(tier / 10)));
      this._riftSerial = (this._riftSerial || 0) + 1;
      this._rift = { id: `${Date.now() % 100000}${this._riftSerial}`, x: req.x, z: req.z, tier, lv, by: req.by, wave: 0, waves: WAVES, phase: 'wave', ends: performance.now() + TIME * 1000, pool, ids: [], host: true, trial: true };
      this.riftNextWave();
    },

    riftNextWave() {
      const rf = this._rift;
      if (!rf || !rf.host || !rf.trial) return orig.riftNextWave.apply(this, arguments);
      rf.wave++;
      const ids = [];
      const mk = (type, e) => {
        const a = Math.random() * Math.PI * 2, r = RING * (0.55 + Math.random() * 0.5);
        const x = Math.round(rf.x + Math.cos(a) * r), z = Math.round(rf.z + Math.sin(a) * r);
        this._addSerial = (this._addSerial || 0) + 1;
        ids.push(`rift~${type}~${rf.lv}~${rf.tier}~${e}~${this._addSerial}~${x}~${z}`);
      };
      const rnd = () => rf.pool[Math.floor(Math.random() * rf.pool.length)].type;
      const extra = rf.tier >= 5 ? 1 : 0;
      const plan = [[8, 0], [7, 1], [6, 2], [5, 3 + extra], [4, 0]][Math.min(WAVES, rf.wave) - 1];
      if (rf.wave === WAVES) mk(rnd(), 5);
      for (let i = 0; i < plan[1]; i++) mk(rnd(), 4);
      for (let i = 0; i < plan[0]; i++) mk(rnd(), 3);
      rf.ids = ids;
      ids.forEach((id) => { const m = this.getMobById(id); if (m) m.aggroTimer = 30; });
      this.riftBroadcast();
      this.riftLocalWave(rf);
    },

    riftLocalWave(rf) {
      if (!isTrial(rf)) return orig.riftLocalWave.apply(this, arguments);
      rf.trial = true;
      if (rf.wave === 1) {
        if (this.epicCallout) this.epicCallout(`RIFT TRIAL — TIER ${rf.tier}`, '#b266ff');
        if (this.addChatMessage) this.addChatMessage('Trial', `⚔ ${esc(rf.by)} began a Tier ${rf.tier} Rift Trial! ${rf.waves} waves in ${TIME / 60} minutes.`, 'sys-boss');
      } else if (rf.wave === rf.waves) { if (this.epicCallout) this.epicCallout('TRIAL WARDEN', '#ff5ad1'); }
      else if (this.epicCallout) this.epicCallout(`WAVE ${rf.wave} / ${rf.waves}`, '#b266ff');
      if (_v) {
        const c = _v.set(rf.x, 0, rf.z);
        if (this.vfxShock) this.vfxShock(c, RING + 3, 4, 0xb266ff, 0x7fe3ff, { r0: 1, dur: 0.9 });
        if (this.vfxPillar) this.vfxPillar(c, 22, 2.4, 0xb266ff, 0xffffff, 0);
      }
      if (!this.audio?.playExpedition?.(rf.wave === 1 ? 'xp_gate' : 'xp_descend')) this.audio?.playSpell?.('ult');
    },

    riftUpdate(dt) {
      const r = orig.riftUpdate.apply(this, arguments);
      const rf = this._rift, ban = document.getElementById('rift-banner');
      if (ban) {
        const tr = !!(rf && rf.phase === 'wave' && isTrial(rf));
        ban.classList.toggle('trial', tr);
        if (tr) {
          const left = Math.max(0, (rf.ends - performance.now()) / 1000);
          const mm = Math.floor(left / 60), ss = String(Math.floor(left % 60)).padStart(2, '0');
          const alive = (rf.ids || []).reduce((n, id) => { const m = this.monsters.find((o) => o.id === id); return n + (m && !m.dead ? 1 : 0); }, 0);
          const key = `T${rf.tier}|${rf.wave}|${mm}:${ss}|${alive}`;
          if (ban._k !== key) { ban._k = key; ban.innerHTML = `⚔ RIFT TRIAL · TIER ${rf.tier} · WAVE ${rf.wave}/${rf.waves} · ${alive} LEFT<br><span class="t ${left < 30 ? 'low' : ''}">${mm}:${ss}</span>`; }
        }
      }
      return r;
    },

    riftEnd(won, fromNet) {
      const rf = this._rift;
      if (!rf || !isTrial(rf)) return orig.riftEnd.apply(this, arguments);
      rf.phase = won ? 'done' : 'fail';
      if (rf.host) this.riftBroadcast();
      const left = Math.max(0, Math.round((rf.ends - performance.now()) / 1000));
      if (!won) {
        for (let i = this.monsters.length - 1; i >= 0; i--) {
          const m = this.monsters[i];
          if (m.isRift && !m.dead) { if (this.vfxSparks && _v) this.vfxSparks(_v.set(m.pos.x, 1, m.pos.z), 12, { cols: [0xb266ff, 0xffffff], speed: [2, 6], life: [0.3, 0.7], grav: -2, width: 0.05 }); this.removeMob(m, i); }
        }
      }
      if (rf.ring) { this.scene.remove(rf.ring); rf.ring.geometry.dispose(); rf.ring.material.dispose(); rf.ring = null; }
      this._riftCdUntil = performance.now() + 15000;
      const p = this.player, near = p && Math.hypot(p.pos.x - rf.x, p.pos.z - rf.z) < 90;
      this._rift = null;
      this._rwTrk = 0.05;
      if (!near) return;
      if (won) this.trialReward(rf, left);
      else {
        const gold = Math.round((p.level || 1) * 12 * Math.min(rf.tier, 60));
        this.spawnItemDrop(p.pos.clone(), null, gold, null);
        if (this.epicCallout) this.epicCallout('TRIAL FAILED', '#9fb3d9');
        const T = this.trials();
        if (this.addChatMessage) this.addChatMessage('Trial', `⌛ Time ran out on Tier ${rf.tier}. Your best stays Tier ${T ? T.best : 0}. +${gold} gold for the attempt.`, 'sys-synergy');
      }
    },

    trialReward(rf, left) {
      const p = this.player, T = this.trials(), tier = rf.tier, L = Math.max(p.level || 1, rf.lv);
      if (!T) return;
      const firstTime = tier > T.best;
      T.clears = (T.clears || 0) + 1;
      if (tier > T.best || (tier === T.best && left > (T.bestLeft || 0))) { T.best = Math.max(T.best, tier); T.bestLeft = left; }
      T.wbest = Math.max(T.wbest || 0, tier);
      if (tier >= T.pick) T.pick = Math.min(T.best + 1, tier + 1);
      // the chest: more and better with the tier
      const n = Math.min(7, 3 + Math.floor(tier / 5));
      const legChance = Math.min(0.35, 0.06 + 0.01 * tier);
      for (let i = 0; i < n; i++) {
        const leg = i === 0 && Math.random() < legChance;
        try {
          const it = this.generateItem({ ilvl: L + (tier >= 10 ? 1 : 0), minRarity: i === 0 ? (tier >= 8 ? 'epic' : 'rare') : 'uncommon', rarity: leg ? 'legendary' : this.rollRarity(0.6 + Math.min(tier, 40) * 0.3), cls: i < 2 ? p.classId : undefined });
          this.spawnItemDrop(p.pos.clone(), it, i === 0 ? Math.round(L * 18 * Math.min(tier, 60)) : 0, null);
        } catch (e) { /* loot tables not ready */ }
      }
      p.shards = (p.shards || 0) + 2 * tier;
      if (M.mobXp) this.gainXP(Math.round(M.mobXp(L) * (4 + Math.min(tier, 60))), true);
      if (this.slowMo) this.slowMo(0.35, 0.8);
      if (this.epicFlash) this.epicFlash(0.5, 420, '#b266ff');
      if (this.epicCallout) this.epicCallout(`TRIAL CLEARED — TIER ${tier}`, '#d7a6ff');
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(p.pos.x, 0, p.pos.z), 18, 2, 0xb266ff, 0xffffff, 0);
      if (!this.audio?.playExpedition?.('xp_checkpoint')) this.audio?.playLootChime?.();
      if (this.addChatMessage) this.addChatMessage('Trial', `🏆 Tier ${tier} Trial cleared with ${left}s to spare! ${n} items, +${2 * tier} 💠.${firstTime ? ` New best: Tier ${tier}. Tier ${tier + 1} unlocked.` : ''}`, 'sys-loot');
      if (this.fortuneAdd) this.fortuneAdd(16);
      if (this.bountyAdd) this.bountyAdd('rift');
      this.trialMilestones(false);
      if (this.saveMMOState) this.saveMMOState();
      // the Hall of Fame: new best / weekly best
      if (this.famePost) this.famePost().then(() => { this._fameAt = 0; return this.fameLoad && this.fameLoad(); }).catch(() => {});
    },

    // every milestone at or below the best tier, granted once (quiet = catching up an older save)
    trialMilestones(quiet) {
      const T = this.trials(); if (!T || !COS || !this.gc) return;
      const G = this.gc(); if (!G || !G.own) return;
      let got = false;
      MILESTONES.forEach((ms) => {
        if (T.best < ms.t || T.ms.includes(ms.t)) return;
        T.ms.push(ms.t); got = true;
        const names = [];
        ms.give.forEach((id) => {
          if (!G.own.includes(id)) G.own.push(id);
          const c = COS[id]; if (!c) return;
          names.push(`${c.icon} ${c.name}`);
          if (c.kind === 'title' && (!G.title || /^(pt_|tt_)/.test(G.title))) G.title = id;
          if (c.kind === 'aura' && !G.aura) G.aura = id;
          if (c.kind === 'trail' && !G.trail) G.trail = id;
        });
        if (this.sigilAdd) this.sigilAdd(ms.sig, quiet ? '' : `Trial Tier ${ms.t}`);
        if (!quiet) {
          const nx = MILESTONES.find((x) => x.t > ms.t);
          const sub = `${names.map(esc).join(' · ')}${nx ? `<br>Next: Tier ${nx.t}` : ''}`;
          if (this.addChatMessage) this.addChatMessage('Trial', `🏅 Trial Tier ${ms.t} milestone: ${esc(names.join(', '))} (+${ms.sig} sigils). Equip it in the Rift Cache collection.`, 'sys-loot');
          // the banner waits (up to ~30 s) for other cards to close, so it isn't lost under them
          let tries = 0;
          const show = () => {
            const busy = this.isAnyModalOpen || this.cutsceneActive || !!document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-journey.on, #cr-bye, #cr-asc, #cr-trial-card, #cr-fame-up');
            if (busy && tries++ < 15) { setTimeout(show, 2000); return; }
            if (this.fameBanner) this.fameBanner(`TRIAL TIER ${ms.t}`, '🏅 MILESTONE', sub); else if (this.showLootToast) this.showLootToast(`🏅 Trial Tier ${ms.t}: ${names.join(', ')}`);
          };
          setTimeout(show, 2600);
        }
      });
      if (got && this.saveMMOState) this.saveMMOState();
      if (got && this.broadcastPlayerState) this.broadcastPlayerState(false);
    },

    // last week's league pays out once the week has turned (D = Hall of Fame data)
    trialLeagueSeen(D) {
      const T = this.trials(); if (!T || !D || !D.wk) return;
      const L = T.league;
      if (L && L.wk && L.wk !== D.wk && !L.paid && L.id) {
        L.paid = 1;
        const lg = LEAGUES.find((x) => x.id === L.id) || LEAGUES[LEAGUES.length - 1];
        this.trialLeagueChest(lg, L.tier);
      }
      const me = D.me, tl = me && me.league;
      if (tl && tl.id) T.league = { wk: D.wk, id: tl.id, tier: tl.tier, paid: 0 };
      else if (L && L.wk !== D.wk && L.paid) T.league = null;
      if (this.saveMMOState) this.saveMMOState();
    },

    trialLeagueChest(lg, tier) {
      const p = this.player; if (!p) return;
      if (this.sigilAdd) this.sigilAdd(lg.sig, '');
      p.shards = (p.shards || 0) + lg.shards;
      try {
        const it = this.generateItem({ ilvl: p.level || 1, minRarity: lg.rar, rarity: lg.rar, cls: p.classId });
        this.spawnItemDrop(p.pos.clone(), it, Math.round((p.level || 1) * 40), null);
      } catch (e) { /* loot tables not ready */ }
      this.trialCard(`WEEKLY LEAGUE`, `${lg.icon} ${lg.name}`, [
        ['🏁', `Last week you finished in the <b>${lg.name}</b> league${tier ? ` (best Tier ${tier})` : ''}.`],
        ['🎁', `Reward: <b>${lg.rar}</b> gear for your class, <b>${lg.sig}</b> Rift Sigils, <b>${lg.shards}</b> 💠 shards.`],
        ['🔄', 'A new week has begun: every hero starts level again. Clear any Trial to join a league.']
      ]);
    },

    trialCard(k, h, lines) {
      if (!document.getElementById('cr-trial-css')) { const st = document.createElement('style'); st.id = 'cr-trial-css'; st.textContent = CSS; document.head.appendChild(st); }
      document.querySelectorAll('#cr-trial-card').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-trial-card';
      c.innerHTML = `<div class="k">${k}</div><div class="h">${h}</div>` + lines.map(([i, t]) => `<div class="ln"><span>${i}</span><span>${t}</span></div>`).join('') + '<button type="button">CONTINUE</button>';
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.querySelector('button').addEventListener('click', () => c.remove());
      document.body.appendChild(c);
      if (this.haptic) this.haptic([30, 50, 30]);
    },

    // trial monsters: built from their id like every rift monster, scaled per tier
    getMobById(id) {
      const mm = TRIAL_ID.exec(id || '');
      if (!mm) return orig.getMobById.apply(this, arguments);
      const ex = this.monsters.find((m) => m.id === id);
      if (ex) return ex;
      const type = mm[1], lv = +mm[2], tier = +mm[3], e = +mm[4], serial = +mm[5], x = +mm[6], z = +mm[7];
      if (!this.player || Math.hypot(this.player.pos.x - x, this.player.pos.z - z) > 220) return null;
      const base = this.addDisplayName ? this.addDisplayName(type) : type;
      const F = window.CR_FOES;
      let affixes = null, name = 'Trial ' + base;
      if (e >= 4 && F) {
        affixes = F.pickAffixes(serial, Math.min(tier, 12), e === 5 ? Math.max(12, lv) : lv);
        name = (e === 5 ? '☠ ' : '★ ') + affixes.map((a) => F.AFFIX[a].tag).join(' ') + (e === 5 ? ' Trial Warden' : ' Trial ' + base);
      } else if (e === 5) name = '☠ Trial Warden';
      const m = this.createWorldMob(id, { type, name, level: lv, elite: e >= 4 }, x, z, null);
      if (!m) return m;
      m.isAdd = true; m.isRift = true; m.isTrial = true; m.aggroTimer = 30;
      const k = Math.pow(HP_GROW, tier - 1) * (e === 5 ? 9 : e === 4 ? 1.5 : 1);
      m.maxHp = Math.round(m.maxHp * k); m.hp = m.maxHp;
      m.dmg = Math.round(m.dmg * Math.pow(DMG_GROW, tier - 1) * (e === 5 ? 1.35 : 1));
      if (e === 5 && m.meshRoot) { m.meshRoot.scale.multiplyScalar(1.35); if (m.desiredHeight) m.desiredHeight *= 1.35; }
      if (affixes) {
        m.affixes = affixes;
        m.foe = { cd: 2 + Math.random() * 2, st: null, guardDownT: 0, wardT: 0, sparkT: 0, splits: 0, textT: 0 };
        if (affixes.includes('hasted')) m.speed *= 1.3;
        if (this.foeDress) this.foeDress(m);
      }
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(x, 0, z), 6, 0.8, 0xb266ff, 0xffffff, Math.random() * 0.3);
      if (m.nameplateSprite && this.drawMobNameplate) this.drawMobNameplate(m);
      return m;
    },

    // the quest tracker: Trial button with a tier chooser, under the Rift Surge button
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI.apply(this, arguments);
      try {
        const box = document.querySelector('#story-tracker-body .cr-bounty');
        const T = this.trials();
        if (!box || !T || !this.player) return r;
        if (!document.getElementById('cr-trial-css')) { const st = document.createElement('style'); st.id = 'cr-trial-css'; st.textContent = CSS; document.head.appendChild(st); }
        const wrap = document.createElement('div');
        if (!this.trialUnlocked()) {
          wrap.innerHTML = `<div class="cr-trial"><button class="go off">⚔ Rift Trials unlock at Level ${UNLOCK}</button></div>`;
        } else {
          const busy = this._rift && this._rift.phase === 'wave';
          const cd = Math.max(0, Math.ceil(((this._riftCdUntil || 0) - performance.now()) / 1000));
          const nx = MILESTONES.find((x) => x.t > T.best);
          wrap.innerHTML = `<div class="cr-trial"><button class="ar ${T.pick <= 1 || busy ? 'off' : ''}" onclick="window.game.trialPick(-1)" aria-label="Lower tier">◀</button>` +
            `<button class="go ${busy || cd ? 'off' : ''}" onclick="window.game.trialRequest()">${busy && isTrial(this._rift) ? '⚔ Trial in progress…' : `⚔ Rift Trial — Tier ${T.pick}${cd ? ` (${cd}s)` : ''}`}</button>` +
            `<button class="ar ${T.pick > T.best || busy ? 'off' : ''}" onclick="window.game.trialPick(1)" aria-label="Higher tier">▶</button></div>` +
            `<div class="cr-trial-sub">Best <b>Tier ${T.best}</b>${T.wbest ? ` · this week <b>${T.wbest}</b>` : ''}${nx ? ` · milestone at <b>${nx.t}</b>` : ''}</div>`;
        }
        box.appendChild(wrap);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld || !this.mmoState) return r;
      // older saves / co-op credit: grant any milestone already reached, quietly
      this._trMsT = (this._trMsT || 0) - (dt || 0.016);
      if (this._trMsT <= 0) { this._trMsT = 5; try { this.trialMilestones(true); } catch (e) { /* gacha not ready */ } }
      return r;
    }
  });
})();
