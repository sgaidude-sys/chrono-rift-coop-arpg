/* =============================================================================
 * Chrono-Rift — Boss Rush: the rebuilt bosses back to back, a grade for each and one for the run
 *
 *  Started from the Combat Challenges board (Level 10). The hero is taken to the sealed hall of the
 *  Rift Depths and meets the ECHOES of three bosses, each in the hall of its own land. The hero is
 *  brought back to where the run began afterwards.
 *   • STRENGTH: every echo has the hero's own level, and its health follows the hero's own weapon power,
 *     so the time mark measures play and not gear. Armour still softens its blows.
 *   • GRADES: D … SSS per boss from style (half), time and blows taken (a quarter each). The run's
 *     rank is the average of all of them. Falling ends the run without a rank.
 *   • BREATHER: a third of health and aether comes back between fights.
 *   • REWARDS: one-time rewards for each rank reached for the first time, a little gold per clear.
 *   • ECHOES ARE NOT THE STORY: no chapter, quest, bounty, boss loot, kill XP or world news. All of
 *     that hangs on handleMonsterDeath's callbacks, which are answered here for them (see isEcho).
 *  Solo only: the bosses' duels are (mmo_duel.js).
 *
 *  It runs as a kind of Depths run (this._dp with .rush set), so everything that keeps quiet in the
 *  Depths keeps quiet here too: story beats, daily cards, region music, climate.
 *
 *  Save (per hero): mmoState.rush = { best, rank, time, runs, clears, paid, seen }
 *  Off switch: ?rush=0. Tuning: window.CR_RUSH.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO || !window.CR_DUEL || !window.CR_DEPTHS || window.CR_DEPTHS.off || !window.CR_CHAL || window.CR_CHAL.off || !window.CR_STYLE) return;
  if (new URLSearchParams(location.search).get('rush') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype, M = window.MMO, RANKS = window.CR_STYLE.RANKS;
  const UNLOCK = 10, CH = { x: -980, z: 2180 }, EXIT = { x: -980, z: 2159 }, WALL_R = 24;

  // zone: whose boss; band: which of the Depths' five halls; hp: health in average hits of the hero's weapon; par: seconds for full marks on time
  const LIST = [
    { zone: 'badlands', band: 0, name: 'Echo of Skullcrusher', short: 'Skullcrusher', hall: 'The Scorched Hall', hp: 185, par: 70 },
    { zone: 'frostpeak', band: 1, name: 'Echo of Frostmaw', short: 'Frostmaw', hall: 'The Frozen Hall', hp: 205, par: 78 },
    { zone: 'infernal', band: 3, name: 'Echo of Azhazel', short: 'Azhazel', hall: 'The Burning Hall', hp: 230, par: 86 }
  ];
  const T = { style: 50, time: 25, clean: 25, fullStyle: 500, perBlow: .125, marks: [0, 26, 42, 56, 70, 82, 92], heal: .34, rest: 6.6, blow: .85 };   // blow: an echo's strength next to the real boss (three in a row, no way to rest)
  window.CR_RUSH = { LIST, T, UNLOCK };

  const COS = window.CR_GACHA && CR_GACHA.COS;
  const TITLES = {
    br_breaker: { kind: 'title', star: 0, name: 'Echobreaker', icon: '⚔️', earned: true, how: 'Rank S or better in the Boss Rush' },
    br_equal: { kind: 'title', star: 0, name: 'Without Equal', icon: '👑', earned: true, how: 'Rank SSS in the Boss Rush' }
  };
  if (COS) for (const k in TITLES) if (!COS[k]) COS[k] = TITLES[k];

  const isEcho = (m) => !!(m && m._echo);
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const gradeOf = (n) => { let r = 0; T.marks.forEach((v, i) => { if (n >= v) r = i; }); return r; };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  // marks for one boss out of 100
  function marksFor(f) {
    const style = clamp01(f.style / T.fullStyle), time = clamp01((2.2 * f.par - f.t) / (1.2 * f.par)), clean = clamp01(1 - f.blows * T.perBlow);
    return { style, time, clean, n: Math.round(T.style * style + T.time * time + T.clean * clean) };
  }

  const CSS = `
  #chal-modal .rush { display: flex; align-items: center; gap: 18px; margin-bottom: 12px; padding: 13px 16px; border-radius: 3px; background: linear-gradient(100deg, rgba(74,22,20,.78), rgba(18,14,24,.86) 62%); border: 1px solid rgba(255,154,60,.38); border-left: 2px solid #ff9a3c; }
  #chal-modal .rush .t { flex: 1; min-width: 0; }
  #chal-modal .rush h3 { margin: 0 0 3px; font: 700 17px 'Cinzel', serif; letter-spacing: 1px; color: #ffe3bd; }
  #chal-modal .rush p { margin: 0; font-size: 12.5px; line-height: 1.5; color: rgba(245,242,235,.8); max-width: 62ch; }
  #chal-modal .rush .b { font: 600 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.62); margin-top: 5px; }
  #chal-modal .rush .rk { min-width: 58px; text-align: center; font: 900 38px/1 'Cinzel', Georgia, serif; }
  #chal-modal .rush button { padding: 9px 20px; font-size: 12.5px; white-space: nowrap; }
  #chal-modal .rush button:disabled { opacity: .45; cursor: default; }
  #cr-rush-veil { position: fixed; inset: 0; z-index: 4050; display: grid; place-items: center; background: #07060a; opacity: 0; pointer-events: none; transition: opacity .28s ease; }
  #cr-rush-veil.on { opacity: 1; }
  #cr-rush-veil div { text-align: center; color: #ffe3bd; font: 700 30px/1.2 'Cinzel', serif; letter-spacing: 3px; }
  #cr-rush-veil small { display: block; margin-bottom: 8px; font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1px; color: rgba(245,242,235,.62); }
  #cr-rush-mark { position: fixed; left: 50%; top: 40%; transform: translate(-50%,-50%); z-index: 47; pointer-events: none; min-width: 300px; padding: 16px 28px 15px; text-align: center; border-radius: 3px; color: #f5f2eb;
    background: linear-gradient(180deg, rgba(14,12,20,.9), rgba(9,8,13,.86)); border: 1px solid rgba(154,164,184,.22); border-top: 2px solid #ff9a3c; font: 600 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; opacity: 0; transition: opacity .25s; }
  #cr-rush-mark.on { opacity: 1; }
  #cr-rush-mark .g { font: 900 74px/1.05 'Cinzel', Georgia, serif; text-shadow: 0 3px 0 rgba(0,0,0,.5); }
  #cr-rush-mark .n { font: 700 14px 'Cinzel', serif; letter-spacing: 1px; color: #ffe3bd; }
  #cr-rush-mark .s { display: flex; justify-content: center; gap: 22px; margin-top: 8px; color: rgba(245,242,235,.72); }
  #cr-rush-mark .s b { display: block; font-size: 15px; color: #fff; }
  #cr-rush-mark .x { margin-top: 9px; color: rgba(245,242,235,.6); font-size: 11.5px; }
  body.epic-cine #cr-rush-mark { opacity: 0; }
  #cr-rush-end { position: fixed; inset: 0; z-index: 4100; display: grid; place-items: center; background: radial-gradient(ellipse at center, rgba(24,14,16,.86), rgba(5,5,9,.95)); }
  #cr-rush-end .p { box-sizing: border-box; width: min(94vw, 620px); max-height: 94dvh; overflow: auto; padding: 22px 26px 20px; border-radius: 3px; color: #e9e6df; font: 500 13px/1.5 'Plus Jakarta Sans', Inter, sans-serif;
    background: linear-gradient(170deg, rgba(24,18,24,.98), rgba(9,8,14,.99)); border: 1px solid rgba(154,164,184,.24); border-top: 2px solid #ff9a3c; box-shadow: 0 24px 60px rgba(0,0,0,.7); }
  #cr-rush-end .top { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
  #cr-rush-end h2 { margin: 0; font: 700 24px/1.2 'Cinzel', serif; color: #ffe3bd; }
  #cr-rush-end .top p { margin: 5px 0 0; color: rgba(245,242,235,.72); }
  #cr-rush-end .fin { font: 900 84px/1 'Cinzel', Georgia, serif; text-shadow: 0 4px 0 rgba(0,0,0,.5); }
  #cr-rush-end table { width: 100%; border-collapse: collapse; margin: 16px 0 4px; }
  #cr-rush-end th { text-align: left; padding: 0 8px 6px; font-weight: 600; font-size: 11.5px; color: rgba(245,242,235,.55); }
  #cr-rush-end td { padding: 9px 8px; border-top: 1px solid rgba(245,242,235,.1); font-variant-numeric: tabular-nums; }
  #cr-rush-end td:first-child { font: 700 14px 'Cinzel', serif; color: #f5f2eb; } #cr-rush-end td:last-child, #cr-rush-end th:last-child { text-align: right; }
  #cr-rush-end td .l { font: 900 24px/1 'Cinzel', Georgia, serif; }
  #cr-rush-end tr.no td { color: rgba(245,242,235,.4); }
  #cr-rush-end .bar { display: inline-block; vertical-align: middle; width: 74px; height: 6px; border-radius: 3px; background: rgba(245,242,235,.14); overflow: hidden; } #cr-rush-end .bar i { display: block; height: 100%; background: #ff9a3c; border-radius: 3px; }
  #cr-rush-end .tip { margin-top: 10px; color: rgba(245,242,235,.78); } #cr-rush-end .rw { margin-top: 10px; color: #f3d478; font-weight: 700; }
  #cr-rush-end .acts { display: flex; gap: 8px; justify-content: flex-end; margin-top: 18px; } #cr-rush-end .acts button { padding: 9px 20px; font-size: 12.5px; } #cr-rush-end .acts .go { background: rgba(255,154,60,.3); }
  /* nothing but the fight: quests, gifts and nudges wait outside */
  body.cr-rush :is(#story-tracker, #cr-chest, #cr-tal-nudge, #cr-goal-arrow, #region-banner) { display: none !important; }
  body.cr-rush:not(.touch-ui) #hud-zone-level { color: #ffe3bd !important; font-size: 12px !important; opacity: 1 !important; font-variant-numeric: tabular-nums; }
  #cr-rush-leave { position: fixed; left: 16px; top: 216px; z-index: 46; padding: 7px 13px; font-size: 11.5px; }
  body.epic-cine #cr-rush-leave { opacity: 0; }
  @media (max-width: 720px) { #chal-modal .rush { flex-wrap: wrap; } #cr-rush-end .bar { width: 44px; } }`;
  const css = () => { if (!document.getElementById('cr-rush-css')) { const s = document.createElement('style'); s.id = 'cr-rush-css'; s.textContent = CSS; document.head.appendChild(s); } };
  const drop = (...ids) => ids.forEach((i) => document.getElementById(i)?.remove());

  const orig = {};
  ['dpTick', 'dpEnd', 'dpBanner', 'dpRequest', 'openChallenges', 'chalBlocked', 'respawnAtGraveyard', 'damagePlayer', 'currentMMOZone', 'onZoneEntered', 'showZoneBanner',
    'grantKillRewards', 'rollMobLoot', 'checkStoryMilestonesOnDeath', 'onBossEngaged', 'onBossDefeated', 'handleMonsterDeath', 'updateMMOWorld', 'hookUnlockCheck', 'hookAwayCheck'].forEach((k) => { orig[k] = GP[k]; });
  const R = (g) => (g._dp && g._dp.rush ? g._dp : null);

  Object.assign(GP, {
    rushState() { const S = this.mmoState; return S ? S.rush || (S.rush = { best: 0, rank: -1, time: 0, runs: 0, clears: 0, paid: -1 }) : null; },
    rushUnlocked() { return !!(this.player && (this.player.level || 1) >= UNLOCK); },
    rushBlocked() {
      const p = this.player;
      if (!p || p.dead || !this.isInWorld || !this.mmoState || this.cutsceneActive) return 'You cannot start the Boss Rush right now.';
      if (!this.rushUnlocked()) return `The Boss Rush opens at Level ${UNLOCK}.`;
      if (this._dp) return 'Finish your run first.';
      if (this._chal) return 'Finish the challenge first.';
      if (this._op || (this.riftStoryBusy && this.riftStoryBusy())) return 'Finish the story encounter first.';
      if (this._rift && this._rift.phase === 'wave') return 'Finish the open rift first.';
      if (this.remotePeers && this.remotePeers.size) return 'The Boss Rush is a solo challenge. Start it in a realm of your own.';
      if (performance.now() - (this._lastCombatTime || -1e9) < 4000) return 'Leave combat first.';
      return '';
    },

    // ---- the board ---------------------------------------------------------------------------
    openChallenges() {
      const r = orig.openChallenges.apply(this, arguments), box = document.querySelector('#chal-modal .modal-box'), S = this.rushState();
      if (!box || !S) return r;
      css();
      let c = box.querySelector('.rush');
      if (!c) {
        c = document.createElement('div'); c.className = 'rush'; box.insertBefore(c, box.querySelector('.grid'));
        c.addEventListener('click', (e) => { if (e.target.closest('button')) { e.stopPropagation(); this.rushStart(); } });
      }
      const open = this.rushUnlocked(), k = S.rank;
      c.innerHTML = `<div class="t"><h3>Boss Rush</h3><p>${LIST.map((b) => b.short).join(', ')}: three bosses in a row, each at your own level. You are graded on style, speed and blows taken. If you fall, the run is over.</p>` +
        `<div class="b">${S.clears ? `Best run ${clock(S.time)}` : open ? 'Not cleared yet' : `Opens at Level ${UNLOCK}`}</div></div>` +
        (k >= 0 ? `<div class="rk" style="color:${RANKS[k].c}">${RANKS[k].l}</div>` : '') + `<button class="mini-btn" ${open ? '' : 'disabled'}>Start</button>`;
      return r;
    },
    chalBlocked() { return R(this) ? 'Finish the Boss Rush first.' : orig.chalBlocked.apply(this, arguments); },

    // ---- the run -----------------------------------------------------------------------------
    rushStart() {
      const why = this.rushBlocked(), p = this.player;
      if (why) { this.showLootToast && this.showLootToast(why); return false; }
      css(); drop('cr-rush-end', 'cr-dp-card', 'cr-dp-inv', 'cr-chal-end');
      if (this.closeModals) this.closeModals(true);
      if (this._ah && this._ah.on && this.ahRelease) this.ahRelease(true);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      const S = this.rushState(); S.runs = (S.runs || 0) + 1;
      // floor 5 = a Warden floor: the sign beyond the wall is up
      this._dp = { rush: true, floor: 5, start: 5, band: LIST[0].band, site: CH, ids: [], phase: 'enter', t: 0, i: 0, res: [], home: { x: p.pos.x, z: p.pos.z, yaw: p.yaw }, at: 0 };
      LIST.forEach((b) => this.rushModel(b));
      document.body.classList.add('cr-rush'); drop('cr-rush-leave');
      const q = document.createElement('button'); q.id = 'cr-rush-leave'; q.className = 'mini-btn'; q.textContent = 'Leave the Boss Rush';
      ['pointerdown', 'mousedown', 'touchstart'].forEach((ev) => q.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      q.addEventListener('click', (e) => { e.stopPropagation(); if (R(this)) this.dpEnd('exit'); }); document.body.appendChild(q);
      this.rushStage(0);
      return true;
    },
    rushDef(b) { const z = this.worldGen && this.worldGen.zones.find((q) => q.id === b.zone); return z && z.boss; },
    rushModel(b) {
      const d = this.rushDef(b); if (!d || !this.ensureMobModel) { b.ok = true; return; }
      if (this.modelCache && this.modelCache[d.model]) { b.ok = true; return; }
      b.ok = false; try { this.ensureMobModel(d.model, () => { b.ok = true; }); } catch (e) { b.ok = true; }
    },
    // an average hit of this hero's weapon, without passing blessings
    rushPower() {
      const p = this.player, K = ['solarBlessingTimer', 'frenzyTimer', 'bannerBuffTimer'], was = K.map((k) => p[k]);
      K.forEach((k) => { p[k] = 0; });
      const w = this.getWeaponStats(); K.forEach((k, i) => { p[k] = was[i]; });
      return w.dmg * (1 + w.crit * .65) / (1 - (p.haste || 0) * .6);
    },
    // behind a short curtain: the hall of the next echo, the hero at its south side, then the echo itself
    rushStage(i) {
      const D = R(this), b = LIST[i]; if (!D) return;
      D.i = i; D.phase = 'curtain'; D.t = 0; D.stage = 0;
      let v = document.getElementById('cr-rush-veil');
      if (!v) { v = document.createElement('div'); v.id = 'cr-rush-veil'; document.body.appendChild(v); void v.offsetWidth; }
      v.innerHTML = `<div><small>${i + 1} of ${LIST.length}</small>${b.hall}</div>`;
      v.classList.add('on'); drop('cr-rush-mark');
    },
    rushPlace(x, z, yaw) {
      this.dpTeleport(x, z);
      const p = this.player; p.yaw = p.targetYaw = yaw; this.cameraYaw = yaw + Math.PI; this._rigYaw = this.cameraYaw;
      if (p.kbVel) p.kbVel.set(0, 0, 0);
    },
    rushSpawn(i) {
      const D = R(this), b = LIST[i], z = this.rushDef(b), p = this.player, L = Math.max(1, p.level || 1);
      const def = Object.assign({}, z, { name: b.name, story: undefined, isFinal: false, storyName: undefined });
      const m = this.createWorldMob(`rush~${Date.now().toString(36)}~${i}`, { type: def.type, name: b.name, level: L, bossDef: def }, CH.x, CH.z - 5, null);
      if (!m) return null;
      m.homePos.set(CH.x, 0, CH.z);
      m._echo = true; m.isDepth = true; m.isAdd = true; m.aggroTimer = 30; m.yaw = m.targetYaw = 0;
      m.maxHp = m.hp = Math.max(1, Math.round((D.pow = this.rushPower()) * b.hp));
      m.dmg = Math.round(m.dmg * T.blow);
      D.boss = m; D.ids = [m.id]; D.f = { t: 0, sum: 0, blows: 0, par: b.par };
      const S = this._style; if (S) { S.pts = 0; S.hitN = 0; S.hist.length = 0; this.styleRender(); }
      return m;
    },

    dpTick(dt) {
      const D = R(this); if (!D) return orig.dpTick.apply(this, arguments);
      const p = this.player; if (!p) return;
      D.t += dt;
      if (D.phase === 'curtain') {
        if (this._lastCombatTime) this._lastCombatTime = Math.min(this._lastCombatTime, performance.now());
        if (D.stage === 0 && D.t > .32) {
          D.stage = 1; const b = LIST[D.i];
          for (let k = this.monsters.length - 1; k >= 0; k--) if (isEcho(this.monsters[k])) this.removeMob(this.monsters[k], k);
          D.band = b.band; this.dpChamber(true); this.dpBand(b.band, true);
          this.rushPlace(CH.x, CH.z + 9, Math.PI); this.rushExit(true);
        } else if (D.stage === 1 && D.t > .7) {
          // the curtain waits for the model (not for ever)
          if (LIST[D.i].ok || D.t > 14) { D.stage = 2; D.at = D.t; if (!this.rushSpawn(D.i)) { this.dpEnd('left'); return; } }
        } else if (D.stage === 2 && (D.boss.glbNode || D.t - D.at > 6) && D.t - D.at > .45) {
          D.phase = 'fight'; D.t = 0; document.getElementById('cr-rush-veil')?.classList.remove('on');
        }
        return;
      }
      if (Math.hypot(p.pos.x - CH.x, p.pos.z - CH.z) > WALL_R + 8) { this.dpEnd('left'); return; }
      if (Math.hypot(p.pos.x - EXIT.x, p.pos.z - EXIT.z) < 2.2) { this.dpEnd('exit'); return; }
      D.clr = (D.clr || 0) - dt; if (D.clr <= 0) { D.clr = 1.5; this.dpClearArena(); }
      if (D.phase === 'fight') {
        const m = D.boss, f = D.f;
        if (m.bossState && m.bossState.engaged && !m.dead && !this.cutsceneActive) { f.t += dt; f.sum += (this._style ? this._style.pts : 0) * dt; }
        m.aggroTimer = 30;
        // a better weapon put on in the middle of the fight: the echo keeps up (its bar stays where it is)
        if ((D.pw = (D.pw || 0) - dt) <= 0 && !m.dead) { D.pw = 1; const w = this.rushPower(); if (w > D.pow * 1.3) { const k = w / D.pow; D.pow = w; m.maxHp = Math.round(m.maxHp * k); m.hp = Math.max(1, Math.round(m.hp * k)); } }
        if (m.dead) this.rushDown(); else if (!this.monsters.includes(m)) { this.dpEnd('left'); return; }
      } else if (D.phase === 'rest') {
        if (!D.shown && D.t > 3.1) { D.shown = true; this.rushMark(); }
        // the next hall is built ahead, a millisecond a frame
        const nx = LIST[D.i + 1]; if (nx && D.t > 1) { const Q = this._dpSh && this._dpSh[nx.band]; if (!Q || !Q.out || (Q.up && Q.up.length)) this.dpShellStep(nx.band, 1.2); }
        if (D.t > T.rest) { if (nx) this.rushStage(D.i + 1); else this.dpEnd('clear'); return; }
      }
      this.dpBanner();
    },
    // one echo down
    rushDown() {
      const D = R(this), p = this.player, f = D.f, b = LIST[D.i];
      D.phase = 'rest'; D.t = 0; D.shown = false; D.ids = [];
      f.style = f.t > 0 ? f.sum / f.t : 0;
      const k = marksFor(f); D.res.push({ b, t: f.t, blows: f.blows, k, g: gradeOf(k.n) });
      if (LIST[D.i + 1]) {
        if (p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * T.heal);
        if (p.maxMp) p.mp = Math.min(p.maxMp, (p.mp || 0) + p.maxMp * T.heal);
      }
    },
    rushMark() {
      const D = R(this), r = D.res[D.res.length - 1], G = RANKS[r.g], nx = LIST[D.i + 1];
      drop('cr-rush-mark');
      const c = document.createElement('div'); c.id = 'cr-rush-mark'; c.dataset.grade = G.l;
      c.innerHTML = `<div class="n">${r.b.short} defeated</div><div class="g" style="color:${G.c}">${G.l}</div>` +
        `<div class="s"><span><b>${Math.round(r.k.style * 100)}%</b>Style</span><span><b>${clock(r.t)}</b>Time</span><span><b>${r.blows}</b>${r.blows === 1 ? 'Blow taken' : 'Blows taken'}</span></div>` +
        `<div class="x">${nx ? `Next: ${nx.short}. You recover a third of your health.` : 'All echoes are down.'}</div>`;
      document.body.appendChild(c); void c.offsetWidth; c.classList.add('on');
      const g = c.querySelector('.g');
      if (g.animate) g.animate([{ transform: 'scale(1.9) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,1.5,.4,1)' });
      if (!this.audio?.playFeedback?.('p5_medal', .28, .8 + .06 * r.g)) this.audio?.playSample?.('chime', .85 + r.g * .08, .28);
    },

    dpEnd(why) {
      const D = R(this); if (!D) return orig.dpEnd.apply(this, arguments);
      this._dp = null;
      for (let i = this.monsters.length - 1; i >= 0; i--) if (isEcho(this.monsters[i]) || (this.monsters[i].isAdd && Math.hypot(this.monsters[i].pos.x - CH.x, this.monsters[i].pos.z - CH.z) < WALL_R + 6)) this.removeMob(this.monsters[i], i);
      drop('cr-rush-mark', 'cr-rush-leave', 'cr-dp-ban'); document.body.classList.remove('cr-rush');
      const v = document.getElementById('cr-rush-veil'); if (v) { v.innerHTML = ''; v.classList.add('on'); }
      if (this._bossCast) this._bossCast = null;
      const p = this.player;
      if (p && !p.dead) { p.hp = p.maxHp; if (p.maxMp) p.mp = p.maxMp; }
      this.rushExit(false); this._rushQuiet = performance.now() + 4000;
      this.rushPlace(D.home.x, D.home.z, D.home.yaw || 0); this.dpSkirt(false);
      const S = this._style; if (S) { S.pts = 0; S.hitN = 0; S.hist.length = 0; S.pot = 0; S.top = 0; this.styleRender(); }
      this.rushSummary(why, D);
      if (this.saveMMOState) this.saveMMOState();
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
      setTimeout(() => document.getElementById('cr-rush-veil')?.classList.remove('on'), 350);
      setTimeout(() => { if (!R(this)) drop('cr-rush-veil'); }, 900);
    },
    // rewards: each rank pays once, a clear always pays a little gold
    rushPay(rank) {
      const S = this.rushState(), p = this.player, L = p.level || 1, out = [];
      let gold = 40 + L * 8, shards = 0;
      for (let k = (S.paid == null ? -1 : S.paid) + 1; k <= rank; k++) {
        gold += 30 + L * 10;
        if (k === 2 || k === 3) shards += 3;
        if (k === 4) { if (this.sigilAdd) { this.sigilAdd(1, ''); out.push('+1 Rift Sigil'); } this.rushTitle('br_breaker', out); }
        if (k === 3 || k === 5) { const it = this.generateItem && this.generateItem({ ilvl: L + 1, minRarity: k === 5 ? 'epic' : 'rare', cls: p.classId }); if (it && this.spawnItemDrop) { this.spawnItemDrop(p.pos.clone(), it, 0, null); out.push(k === 5 ? 'an epic item or better' : 'a rare item or better'); } }
        if (k === 6) this.rushTitle('br_equal', out);
        S.paid = k;
      }
      p.gold = (p.gold || 0) + gold; out.unshift(`+${gold} gold`);
      if (shards) { p.shards = (p.shards || 0) + shards; out.splice(1, 0, `+${shards} shards`); }
      return out;
    },
    rushTitle(id, out) {
      const G = this.gc && this.gc(); if (!COS || !G || !G.own || G.own.includes(id)) return;
      G.own.push(id); if (!G.title) G.title = id; out.push(`title “${TITLES[id].name}”`);
    },
    rushSummary(why, D) {
      const S = this.rushState(), done = why === 'clear', n = D.res.length;
      if (!done && !n && why !== 'fell') return;                        // walked straight out again: nothing to report
      const total = n ? D.res.reduce((a, r) => a + r.k.n, 0) / n : 0, rank = done ? gradeOf(total) : -1, time = D.res.reduce((a, r) => a + r.t, 0);
      let best = false, got = [];
      if (done) {
        S.clears = (S.clears || 0) + 1;
        best = S.clears === 1 || total > (S.best || 0);
        if (best) { S.best = Math.round(total * 10) / 10; S.rank = rank; S.time = Math.round(time); }
        got = this.rushPay(rank);
      }
      // the weakest of the three marks is the thing to work on
      const avg = { style: 0, time: 0, clean: 0 }; D.res.forEach((r) => { for (const k in avg) avg[k] += r.k[k] / (n || 1); });
      const low = Object.keys(avg).sort((a, b) => avg[a] - avg[b])[0];
      const TIP = { style: 'Mix your moves to raise your style: a move you repeat scores less each time.', time: 'Break the boss’s guard with parries and perfect dodges. A broken boss takes far more damage.', clean: 'Watch for the golden glint: that attack can be parried. A red mark on the ground means move.' };
      const foe = LIST[D.i], c = document.createElement('div'); drop('cr-rush-end'); c.id = 'cr-rush-end'; c.dataset.rank = done ? RANKS[rank].l : '';
      c.innerHTML = `<section class="p" role="dialog" aria-label="Boss Rush results"><div class="top"><div><h2>${done ? 'Boss Rush cleared' : why === 'fell' ? `${foe.short} wins this time` : 'Boss Rush ended'}</h2>` +
        `<p>${done ? `${clock(time)} in all${best ? S.clears > 1 ? '. A new best.' : '.' : `. Your best rank is ${RANKS[S.rank].l}.`}` : `${n} of ${LIST.length} bosses down. Beat all ${LIST.length} for a rank.`}</p></div>` +
        (done ? `<div class="fin" style="color:${RANKS[rank].c}">${RANKS[rank].l}</div>` : '') + '</div>' +
        `<table><tr><th>Boss</th><th>Style</th><th>Time</th><th>Blows taken</th><th>Grade</th></tr>` +
        LIST.map((b, i) => { const r = D.res[i]; return r ? `<tr><td>${b.short}</td><td><span class="bar"><i style="width:${Math.round(r.k.style * 100)}%"></i></span></td><td>${clock(r.t)}</td><td>${r.blows}</td><td><span class="l" style="color:${RANKS[r.g].c}">${RANKS[r.g].l}</span></td></tr>` : `<tr class="no"><td>${b.short}</td><td colspan="3">${i === D.i ? 'Not beaten' : 'Not reached'}</td><td></td></tr>`; }).join('') + '</table>' +
        (rank < 6 ? `<div class="tip">${TIP[n ? low : 'clean']}</div>` : '') + (got.length ? `<div class="rw">${got.join(' · ')}</div>` : '') +
        '<div class="acts"><button class="mini-btn" data-a="x">Close</button><button class="mini-btn go" data-a="again">Try again</button></div></section>';
      ['pointerdown', 'mousedown', 'touchstart'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'); if (!a) return; e.stopPropagation(); c.remove(); if (a.dataset.a === 'again') { this._lastCombatTime = -1e9; this.rushStart(); } });
      document.body.appendChild(c);
      const F = c.querySelector('.fin');
      if (F && F.animate) F.animate([{ transform: 'scale(2.4) rotate(-9deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 500, fill: 'backwards', easing: 'cubic-bezier(.2,1.5,.4,1)' });
      if (done && this.audio) { if (!this.audio.playFeedback?.('p5_medal', .34, .85 + .06 * rank)) this.audio.playSample?.('chime', 1.2, .3); }
    },

    // the exit arch says where it leads: back, not to the Bastion
    rushExit(on) {
      const G = this._dpCh; if (!G) return;
      const s = G.children.find((o) => o.isSprite); if (!s) return;
      s.material.map = on ? this.dpTex && this.dpLabelTex('lblExitRush', 'EXIT', 'leave the Boss Rush', '#ffd27a') : this.dpLabelTex('lblExit', 'EXIT', 'back to the Bastion', '#ffd27a');
    },
    // where and how long: in the zone line at the top, which stays clear of the boss's bar
    dpBanner() {
      const D = R(this); if (!D) return orig.dpBanner.apply(this, arguments);
      const l = document.getElementById('hud-zone-level'), key = D.i + '|' + D.phase + '|' + Math.floor(D.f ? D.f.t : 0);
      if (!l || (D.key === key && l._rush === key)) return; D.key = l._rush = key;
      l.textContent = `Boss Rush, ${D.i + 1} of ${LIST.length}` + (D.f ? `, ${clock(D.f.t)}` : '');
    },
    currentMMOZone() {
      const z = orig.currentMMOZone.apply(this, arguments);
      if (R(this) && z && z._base) { z.name = 'The Hall of Echoes'; z.icon = '⚔️'; } else if (z && z._base && !R(this)) { z.name = 'The Rift Depths'; z.icon = '🕳'; }
      return z;
    },
    onZoneEntered() {
      const r = orig.onZoneEntered.apply(this, arguments);
      if (R(this)) { const t = document.getElementById('hud-zone-title'), l = document.getElementById('hud-zone-level'); if (t) t.textContent = 'THE HALL OF ECHOES'; if (l) l.textContent = 'Boss Rush'; }
      return r;
    },

    // no region title in the hall, nor for coming back to where the hero already was
    showZoneBanner() { if (R(this) || performance.now() < (this._rushQuiet || 0)) return undefined; return orig.showZoneBanner.apply(this, arguments); },

    // 'unlocked at level …' and 'while you were away' wait until the hero is back
    hookUnlockCheck() { return R(this) || !orig.hookUnlockCheck ? undefined : orig.hookUnlockCheck.apply(this, arguments); },
    hookAwayCheck() { return R(this) || !orig.hookAwayCheck ? undefined : orig.hookAwayCheck.apply(this, arguments); },

    // ---- blows and falls ---------------------------------------------------------------------
    damagePlayer() {
      const D = R(this), p = this.player; if (!D || !p) return orig.damagePlayer.apply(this, arguments);
      if (D.phase !== 'fight') return undefined;                         // nothing left over from a beaten echo hurts
      const was = p.hp, f = D.f, r = orig.damagePlayer.apply(this, arguments);
      if (p.hp < was && f.t - (f.last == null ? -9 : f.last) > .25) { f.blows++; f.last = f.t; }
      return r;
    },
    respawnAtGraveyard() {
      if (!R(this)) return orig.respawnAtGraveyard.apply(this, arguments);
      this.audio?.playFeedback?.('p5_fall', .39); this.dpEnd('fell'); return undefined;
    },

    // ---- echoes are not the story ------------------------------------------------------------
    grantKillRewards(m) { if (isEcho(m)) return undefined; return orig.grantKillRewards.apply(this, arguments); },
    rollMobLoot(m) { if (isEcho(m)) return undefined; return orig.rollMobLoot.apply(this, arguments); },
    checkStoryMilestonesOnDeath(m) { if (isEcho(m)) return undefined; return orig.checkStoryMilestonesOnDeath.apply(this, arguments); },
    onBossDefeated(m) {
      if (!isEcho(m)) return orig.onBossDefeated.apply(this, arguments);
      m.diedAt = performance.now(); this._bossCast = null; if (this._bossEngagedAt) delete this._bossEngagedAt[m.id];
      try { if (this._epic && this.epicBossDeath) this.epicBossDeath(m); } catch (e) { /* show only */ }
      return undefined;
    },
    // the forge bounty and the archon quest count inside handleMonsterDeath itself: they look away
    handleMonsterDeath(m) {
      if (!isEcho(m) || m.dead) return orig.handleMonsterDeath.apply(this, arguments);
      const q = this.quests; this.quests = null;
      try { return orig.handleMonsterDeath.apply(this, arguments); } finally { this.quests = q; }
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      // told once, in a quiet moment
      this._rushTell = (this._rushTell == null ? 14 : this._rushTell) - (dt || 0);
      if (this._rushTell <= 0) {
        this._rushTell = 5;
        const S = this.isInWorld && this.rushState();
        if (S && !S.seen && !this.rushBlocked() && !this.isAnyModalOpen) {
          S.seen = 1;
          if (this.addChatMessage) this.addChatMessage('Challenges', 'The Boss Rush is open: three bosses in a row, each graded. Find it on the Combat Challenges board.', 'sys-synergy');
          if (this.showLootToast) this.showLootToast('The Boss Rush is open. Find it under Combat Challenges.');
        }
      }
      return r;
    }
  });
})();
