/* =============================================================================
 * Chrono-Rift — the first 10 minutes: always a next reward on screen
 *
 *  • PLAY-TIME CHEST: a chest on the HUD counts down to a reward at 0:45, 2:30, 5:00 and 10:00 of play
 *    each day (gold + potions → rare gear → EPIC chest + a free Rift Cache pull → epic gear). The times
 *    sit right on the points where new players used to leave (about 1 and 3 minutes in).
 *  • FIRST RIFT SURGE: about 2 minutes into a new hero's first session, a Rift Surge tears open
 *    beside them on its own (3 waves and a reward chest, mmo_rewards.js): a loud moment after the opening. Progress is per
 *    player in localStorage `cr_chest_v1` (cr_* keys follow the CrazyGames account).
 *  • AUTO-HUNT (phones: the AUTO button; desktop: the button or 6, off until turned on): one button and the hero walks to the next objective, fights whatever is
 *    near and drinks a potion when low. The joystick takes over at any time; skills stay manual.
 *    On desktop it is for the grind only: it opens when Episode I is over (one small notice), never walks to a story
 *    mission or a boss, and hands the hero back to the player when one of them starts (ahHold, ahTarget).
 *  • NEW SKILLS DURING THE OPENING: a brand-new hero starts with the basic attack and one skill.
 *    Skill 3 unlocks when the first hunt is done, skill 4 when the Alpha falls, each with a card.
 *    Heroes made before this (or past the opening) are never locked.
 *  • A COMPANION: AI Squad summons Lyra’s echo on demand.
 *    Kept with the hero's save (mmoState.squad) and changed by the AI Squad button as before.
 *  window.CR_ENG.bits feeds the dashboard: 1/2/4 chests opened, 8 auto-hunt used, 16 companion,
 *  32 skill 3 unlocked, 64 skill 4 unlocked, 128 found a set piece (mmo_sets.js), 256 first Rift Surge opened,
 *  512 it was cleared, 1024 the 10-minute chest opened.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const KEY = 'cr_chest_v1';
  const TIERS = [45, 150, 300, 600];
  const NEXT = ['Potions + gold', 'Rare gear', 'EPIC CHEST', 'Epic gear'];
  const SURGE_AT = 120;                                                  // seconds of play before the first Rift Surge
  const ENG = window.CR_ENG = { bits: 0 };
  const mark = (b) => { ENG.bits |= b; };

  const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const loadChest = () => {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    if (!s || s.day !== dayKey()) s = { day: dayKey(), t: 0, got: 0 };
    return s;
  };
  const saveChest = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } };
  const lyraGuest = () => !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
  const ONE_LYRA_OFF = new URLSearchParams(location.search).get('onelyra') === '0';
  const isTouch = () => document.body.classList.contains('touch-ui');
  const blockedUi = () => { const b = document.body.classList; return b.contains('cr-prologue') || b.contains('cr-lyra-call') || b.contains('cr-acct-on') || b.contains('cr-title-on') || b.contains('hs-open'); };
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const stop = (el) => ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));

  const CSS = `
  #cr-chest { position: fixed; z-index: 15; display: none; align-items: center; gap: 7px; cursor: pointer; user-select: none; -webkit-user-select: none;
    left: 196px; top: calc(96px + env(safe-area-inset-top)); padding: 6px 12px 6px 8px; border-radius: 3px; touch-action: manipulation;
    color: #F5F2EB; font: 800 12px/1 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .02em;
    background: rgba(11,14,22,.9); border: 1px solid rgba(255,255,255,.11); border-left: 2px solid #c9a452;
    box-shadow: 0 0 0 1px rgba(4,5,9,.75), 0 6px 18px rgba(0,0,0,.5); }
  #cr-chest.on { display: inline-flex; }
  #cr-chest .ic { font-size: 18px; line-height: 1; display: inline-flex; }
  #cr-chest .ic .cri { width: 20px; height: 20px; }
  #cr-chest .lb { display: flex; flex-direction: column; gap: 2px; }
  #cr-chest .sm { font: 700 9px/1 'Plus Jakarta Sans', Inter, sans-serif; color: #cbbf9f; letter-spacing: .08em; text-transform: uppercase; }
  #cr-chest .bar { height: 3px; border-radius: 2px; background: rgba(255,255,255,.14); overflow: hidden; }
  #cr-chest .bar i { display: block; height: 100%; background: linear-gradient(90deg,#ffd56b,#ffb02e); width: 0; }
  #cr-chest.ready { border-color: rgba(201,164,82,.8); background: linear-gradient(180deg, rgba(48,36,12,.95), rgba(18,14,6,.97)); box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 0 10px rgba(255,213,107,.35); animation: crChestScale 1s ease-in-out infinite; }
  /* The ready chest returns with the full HUD at the Fairy Ring. Paint the
     glow once, then composite it instead of rerasterizing a blur every frame. */
  #cr-chest.ready::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: 0 0 22px rgba(255,213,107,.69); animation: crChestGlow 1s ease-in-out infinite; }
  @keyframes crChestScale { 50% { transform: scale(1.05); } }
  @keyframes crChestGlow { 0%,100% { opacity: 0; } 50% { opacity: 1; } }
  #cr-chest.ready .sm { color: #ffe7a3; }
  #cr-chest.epic:not(.ready) { border-left-color: #f3d98a; }
  #cr-chest.epic .sm { color: #f3d98a; }
  @keyframes crChestPulse { 0%,100% { transform: scale(1); box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 0 10px rgba(255,213,107,.35); } 50% { transform: scale(1.05); box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 0 22px rgba(255,213,107,.75); } }
  body.touch-ui #cr-chest { left: auto; right: calc(8px + env(safe-area-inset-right)); top: calc(110px + env(safe-area-inset-top)); }
  /* upright phones: icon + timer only, so it clears the objective banner in the middle */
  @media (max-width: 480px) { body.touch-ui #cr-chest .sm { display: none; } body.touch-ui #cr-chest { gap: 5px; padding-left: 7px; padding-right: 8px; max-width: 84px; box-sizing: border-box; } }
  body.cr-prologue #cr-chest, body.cr-lyra-call #cr-chest, body.cr-acct-on #cr-chest, body.cr-title-on #cr-chest, body.hs-open #cr-chest, body.epic-cine #cr-chest, body.menu-open #cr-chest { display: none !important; }

  #cr-ah-btn { position: fixed; z-index: 15; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 1px; cursor: pointer;
    right: calc(16px + env(safe-area-inset-right)); top: calc(110px + 44px + env(safe-area-inset-top)); width: 52px; height: 52px; border-radius: 50%; touch-action: manipulation;
    color: #F5F2EB; font: 900 9px/1 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; user-select: none; -webkit-user-select: none;
    background: rgba(14,17,23,.78); border: 2px solid rgba(212,175,55,.55); box-shadow: 0 3px 12px rgba(0,0,0,.45); }
  #cr-ah-btn .ic { font-size: 20px; line-height: 1; display: inline-flex; }
  #cr-ah-btn .ic .cri { width: 22px; height: 22px; }
  #cr-ah-btn.on { border-color: #2ee68a; color: #b9ffd9; background: rgba(10,40,26,.86); box-shadow: 0 0 18px rgba(46,230,138,.55); animation: crAhSpin 2.4s linear infinite; }
  #cr-ah-btn.hint { animation: crChestPulse 1s ease-in-out infinite; border-color: #ffd56b; }
  #cr-ah-btn.hold { border-color: #ffd56b; color: #ffe7a3; background: rgba(40,31,10,.86); box-shadow: 0 0 14px rgba(255,213,107,.4); animation: none; }
  @keyframes crAhSpin { 50% { box-shadow: 0 0 28px rgba(46,230,138,.85); } }
  body.cr-ah-ok #cr-ah-btn { display: flex; }
  #cr-ah-btn .k { font: 700 8px/1 'JetBrains Mono', monospace; opacity: .7; }
  body.touch-ui #cr-ah-btn .k { display: none; }
  body.cr-prologue #cr-ah-btn, body.cr-lyra-call #cr-ah-btn, body.cr-acct-on #cr-ah-btn, body.cr-title-on #cr-ah-btn, body.hs-open #cr-ah-btn, body.epic-cine #cr-ah-btn, body.menu-open #cr-ah-btn, body.chat-open #cr-ah-btn { display: none !important; }

  #skill-bar .skill-slot.cr-locked { filter: grayscale(1) brightness(.55); pointer-events: auto; }
  #skill-bar .skill-slot.cr-locked::after { content: attr(data-lock); position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; text-align: center;
    font: 900 8.5px/1.15 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .04em; color: #ffe7a3; text-shadow: 0 1px 3px #000; border-radius: inherit; background: rgba(0,0,0,.35); padding: 2px; }
  #skill-bar .skill-slot.cr-unlock { animation: crSkUnlock 1.1s ease-in-out 4; }
  @keyframes crSkUnlock { 50% { box-shadow: 0 0 0 3px #ffd56b, 0 0 30px rgba(255,213,107,.9); transform: scale(1.12); } }

  .cr-eng-card { position: fixed; left: 50%; top: calc(26% + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 48; text-align: center; padding: 18px 22px 20px; border-radius: 2px;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(168deg, rgba(17,20,30,.98), rgba(9,11,17,.99));
    border: 1px solid rgba(154,164,184,.22); box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 24px 60px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.08);
    color: #dcd6c8; width: min(86vw, 360px); animation: crEngIn .4s ease; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
  .cr-eng-card .k { font: 700 10px 'Plus Jakarta Sans', 'Inter', sans-serif; letter-spacing: .3em; color: #c9a452; text-transform: uppercase; }
  .cr-eng-card .h { font: 600 19px 'Cinzel', serif; letter-spacing: .12em; color: #ebd396; margin: 5px 0 3px; }
  .cr-eng-card .big { font-size: 34px; line-height: 1.2; }
  .cr-eng-card .big .cri { width: 40px; height: 40px; }
  .cr-eng-card .s { font: 500 12.5px/1.45 'Plus Jakarta Sans', 'Inter', sans-serif; color: #dcd6c8; margin-top: 5px; }
  .cr-eng-card .nx { font: 600 11px 'Plus Jakarta Sans', 'Inter', sans-serif; color: #7fe3ff; margin-top: 8px; }
  .cr-eng-card button { all: unset; cursor: pointer; display: inline-block; margin-top: 14px; padding: 10px 24px; border-radius: 2px;
    background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28);
    color: #f5e2ae; font: 600 12px 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 2px rgba(0,0,0,.85);
    transition: background .18s ease, border-color .18s ease, color .18s ease, box-shadow .18s ease; }
  .cr-eng-card button:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2;
    box-shadow: 0 6px 20px rgba(0,0,0,.72), 0 0 16px rgba(212,175,55,.28), inset 0 0 0 2px rgba(9,11,17,.85), inset 0 0 0 3px rgba(243,212,132,.35); }
  @keyframes crEngIn { from { opacity: 0; transform: translate(-50%, 12px) scale(.94); } }
  `;

  function ensureUi(g) {
    if (document.getElementById('cr-eng-css')) return;
    const st = document.createElement('style'); st.id = 'cr-eng-css'; st.textContent = CSS; document.head.appendChild(st);
    const c = document.createElement('div'); c.id = 'cr-chest';
    c.innerHTML = '<span class="ic">🎁</span><span class="lb"><span class="tx">3:00</span><span class="bar"><i></i></span><span class="sm">Reward</span></span>';
    stop(c); c.addEventListener('click', () => g.chestClick());
    document.body.appendChild(c);
    const b = document.createElement('div'); b.id = 'cr-ah-btn';
    b.innerHTML = '<span class="ic">⚔️</span><span class="t">AUTO</span><span class="k">[6]</span>';
    b.title = 'Auto-Hunt [6]';
    stop(b); b.addEventListener('click', () => g.toggleAutoHunt());
    document.body.appendChild(b);
    // desktop: 6 toggles Auto-Hunt (every letter is already bound; P is the party panel) (always off until the player turns it on)
    window.addEventListener('keydown', (e) => {
      if (e.repeat || (e.key || '') !== '6' || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
      if (g.touchUI || !g.autoHuntAvailable()) return;
      g.toggleAutoHunt();
    });
  }

  // a short reward / unlock card (closes itself)
  function card(g, html, ms, prio) {
    const c = document.createElement('div'); c.className = 'cr-eng-card';
    c.innerHTML = html + '<div><button type="button">CONTINUE</button></div>';
    stop(c); c.addEventListener('click', (e) => { if (e.target.closest('button')) c.remove(); });
    const show = () => {
      document.querySelectorAll('.cr-eng-card').forEach((x) => { if (x !== c) x.remove(); });
      document.body.appendChild(c);
      if (g.audio && g.audio.playUI) { try { g.audio.playUI('open'); } catch (e) { /* audio not ready */ } }
      if (g.haptic) g.haptic([18, 30, 26]);
      setTimeout(() => { if (c.isConnected) c.remove(); }, ms || 6000);
    };
    if (window.crCardQ) window.crCardQ(show, { prio: prio || 2 }); else show();   // one card at a time (mmo_quiet.js)
    return c;
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld, useSkill: GP.useSkill, spawnAICompanions: GP.spawnAICompanions, finishFirstMission: GP.finishFirstMission, finishAlpha: GP.finishAlpha, saveMMOState: GP.saveMMOState };

  Object.assign(GP, {
    // ---------------------------------------------------------------------------------------------
    // play-time chest
    // ---------------------------------------------------------------------------------------------
    chestState() { const s = this._chest; if (!s || s.day !== dayKey()) this._chest = loadChest(); return this._chest; },

    chestCounts() {
      if (!this.isInWorld || !this.player || lyraGuest() || blockedUi() || document.visibilityState !== 'visible') return false;
      const st = this.mmoState && this.mmoState.opening;
      return !(st && st.stage < 2 && st.stage > 0);                       // a hero of their own (not the prologue)
    },

    updateChest(dt) {
      const s = this.chestState(), el = document.getElementById('cr-chest');
      if (!el) return;
      const counting = this.chestCounts();
      if (counting && s.got < TIERS.length) {
        s.t += dt;
        this._chestSave = (this._chestSave || 0) + dt;
        if (this._chestSave > 5) { this._chestSave = 0; saveChest(s); }
      }
      this._chestUi = (this._chestUi || 0) - dt;
      if (this._chestUi > 0) return;
      this._chestUi = 0.5;
      const show = counting && s.got < TIERS.length;
      el.classList.toggle('on', show);
      if (!show) return;
      const goal = TIERS[s.got], prev = s.got ? TIERS[s.got - 1] : 0, left = goal - s.t;
      if (left <= 12 && !this.audio?.buffers?.rc_ready) this.audio?.prepareSfx?.('claims');
      const ready = left <= 0;
      el.classList.toggle('ready', ready);
      el.querySelector('.tx').textContent = ready ? 'READY' : fmt(left);
      el.querySelector('.sm').textContent = ready ? 'Claim Cache' : NEXT[s.got];
      el.classList.toggle('epic', s.got === 2);
      // the first time the chest shows today: say what the whole track holds
      const opBusy = () => { const op = this.openingState && this.openingState(); return document.body.classList.contains('touch-ui') && op && op.v2 && (op.stage || 0) < 4; };
      if (!s.told && !opBusy()) {                                   // phones: not during the first hunt (it covered the hunt banner)
        s.told = 1; saveChest(s);
        const msg = `🎁 Rewards for playing today: ${TIERS.slice(s.got, 3).map((t, i) => `${fmt(t)} ${['potions', 'rare gear', 'EPIC chest'][s.got + i]}`).join(' · ')}`;
        if (s.got < 3) { if (this.hudToast) this.hudToast(msg, 5500); else if (this.showLootToast) this.showLootToast(msg); }
      }
      el.querySelector('.bar i').style.width = `${Math.min(100, Math.max(0, (s.t - prev) / (goal - prev) * 100))}%`;
      if (ready && !this._chestBuzz) { this._chestBuzz = true; if (this.haptic) this.haptic([14, 40, 14]); try { if (!this.audio?.playClaim?.('rc_ready')) this.audio?.playLootChime?.(); } catch (e) { /* audio */ } }
    },

    chestClick() {
      const s = this.chestState();
      if (s.got >= TIERS.length) return;
      if (s.t < TIERS[s.got]) {
        if (this.hudToast) this.hudToast(`Keep playing: chest opens in ${fmt(TIERS[s.got] - s.t)}`, 1800);
        return;
      }
      const tier = s.got; s.got++; saveChest(s); this._chestBuzz = false; this._chestUi = 0;
      try { if (!this.audio?.playClaim?.('rc_claim')) this.audio?.playChestOpen?.(); } catch (e) { /* audio */ }
      mark(tier < 3 ? 1 << tier : 1024);
      const p = this.player, L = p.level || 1;
      let what = '';
      try {
        if (tier === 0) {
          const n = 60 + L * 15; p.gold += n; p.potions = (p.potions || 0) + 2;
          const pc = document.getElementById('potion-count'); if (pc) pc.textContent = p.potions;
          what = `+${n} gold · +2 potions`;
        } else if (tier === 1) {
          what = 'Rare gear: ' + (this.dlyItem ? this.dlyItem('rare', L) : '');
        } else if (tier === 2) {
          what = 'Epic gear: ' + (this.dlyItem ? this.dlyItem('epic', L + 1) : '');
          if (this.grantFreeRiftPull) { this.grantFreeRiftPull('Play-time Chest'); what += ' · +1 free Rift Cache pull'; }
        } else {
          what = 'Epic gear: ' + (this.dlyItem ? this.dlyItem('epic', L + 1) : '');
        }
      } catch (e) { what = what || 'Bag full! Make some room'; }
      if (this.saveMMOState) this.saveMMOState();
      if (this.spawnVFXFlipbook && p.pos) this.spawnVFXFlipbook('eldenring', p.pos, 4, 0.6, tier === 2 ? 0xc07bff : 0xffd56b);
      const next = s.got < TIERS.length ? `Next chest in ${fmt(TIERS[s.got] - s.t)}` : 'All chests opened today · new ones tomorrow!';
      card(this, `<div class="k">PLAY-TIME CHEST ${tier + 1}/${TIERS.length}</div><div class="big">${tier >= 2 ? '👑' : '🎁'}</div>
        <div class="h">${tier >= 2 ? 'EPIC CHEST!' : 'CHEST OPENED!'}</div><div class="s">${what}</div><div class="nx">${next}</div>`, 5500);
    },

    // ---------------------------------------------------------------------------------------------
    // auto-hunt (phones and desktop)
    // ---------------------------------------------------------------------------------------------
    autoHuntAvailable() {
      if (!this.isInWorld || !this.player || lyraGuest() || this._op) return false;
      const st = this.mmoState && this.mmoState.opening;
      if (st && st.stage > 0 && st.stage < 3) return false;                 // from the first hunt on
      if (this.touchUI) return true;
      if (this.inCove?.() || this._chal || this._dp?.rush) return false;      // a challenge and the Boss Rush are played by hand
      if (!st || !st.stage) return (this.player.level || 1) >= 2;           // heroes from before the opening
      // desktop: Episode I is played by hand. A hero past level 5 who stopped in the old opening never gets it (mmo_prologue.js)
      return st.mq ? st.mq.s === 'done' : st.stage >= 7 || (st.stage === 4 && (this.player.level || 1) > 5);
    },

    // desktop: why the hero is the player's to drive right now ('' = hunt on)
    ahHold() {
      this._ahBosses = [];
      if (this.touchUI || this._dp) return '';
      const mq = this._mq, E = this._ww, p = this.player.pos;
      const near = (q, r) => !!q && Math.hypot(q.x - p.x, q.z - p.z) < r;
      if (this._lv || this._cineView || this._epShot || mq?.shot || mq?.finale || E?.shot) return 'scene';
      let boss = false;
      for (const m of this.monsters) {
        if (m.dead || m.isDepth || !(m.isBoss || m.isWorldBoss) || (m.meshRoot && !m.meshRoot.visible)) continue;
        this._ahBosses.push(m.pos);
        if (near(m.pos, 16) || (m.aggroTimer > 0 && near(m.pos, 45))) boss = true;
      }
      if (this.mqWatchPending?.() && near(mq?.road?.target, 40)) return 'story';
      const ww = this.wwState?.();
      if (ww && this.currentZone === 'whisperwood' && (ww.s !== 'meet' || near(this.wwSites?.()?.syl, 40))) return 'story';
      return boss ? 'boss' : '';
    },

    // desktop: the next side quest, patrol or quest giver. Story missions and boss hunts wait for the player.
    ahTarget() {
      if (this.touchUI) return this.getMobileObjectiveTarget ? this.getMobileObjectiveTarget() : null;
      if (!this.questDefs || !this.questStatus || !this.getQuestObjective) return null;
      const L = this.player.level || 1, ww = this.mmoState?.ww;
      const forest = L <= 16 && !(ww && (ww.s === 'done' || ww.s === 'skip'));   // Episode II starts on the way in
      const open = q => !(forest && (q.zone === 'whisperwood' || (q.kind === 'travel' && q.target === 'whisperwood')));
      const ok = q => q.kind !== 'boss' && open(q), is = (q, s) => this.questStatus(q) === s;
      const pin = this._trackedQuestId && this.questById?.[this._trackedQuestId];
      const q = (pin && ok(pin) && (is(pin, 'active') || is(pin, 'ready')) && pin)
        || this.questDefs.find(x => open(x) && is(x, 'ready')) || this.questDefs.find(x => ok(x) && is(x, 'active'));
      let o = q ? this.getQuestObjective(q) : null;
      const g = this._guideQuest;
      if (!o && g?.startsWith('story:patrol:') && !(forest && g.includes(':whisperwood:'))) o = this.getQuestObjective(g);
      if (!o) {
        const z = this.currentMMOZone ? this.currentMMOZone() : null;
        const free = x => open(x) && L >= x.minLevel && is(x, 'available');
        const a = (z && this.questDefs.find(x => x.zone === z.id && free(x))) || this.questDefs.find(free);
        o = a ? this.getQuestObjective(a) : null;
      }
      return o && isFinite(o.x) && isFinite(o.z) ? { x: o.x, z: o.z, label: (o.action === 'npc' && o.giver) || o.title, action: o.action, questId: o.id } : null;
    },

    // desktop: said once, in a quiet moment after Episode I
    ahAnnounce(b) {
      if (this.touchUI || this._ahTold) return;
      const t = performance.now(); if (t < (this._ahTellAt || 0)) return;
      this._ahTellAt = t + 1500;
      let told = '1'; try { told = localStorage.getItem('cr_ah_told') || localStorage.getItem('cr_ah_used'); } catch (e) { /* blocked */ }
      if (told) { this._ahTold = true; return; }
      const mq = this.mmoState?.opening?.mq, since = Date.now() - (mq?.doneAt || 0);
      if (since < 15000 || (since < 180000 && this.mqWatchPending?.())) return;
      if (this.cutsceneActive || this.isAnyModalOpen || this.ahHold()) return;
      this._ahTold = true;
      try { localStorage.setItem('cr_ah_told', '1'); } catch (e) { /* blocked */ }
      if (b) b.classList.add('hint');
      card(this, `<div class="k">AUTO-HUNT UNLOCKED</div><div class="big">⚔️</div><div class="h">Press 6</div>
        <div class="s">Your hero clears camps and side quests on their own. Story missions and bosses stay yours to fight.</div>`, 9000, 3);
    },

    toggleAutoHunt(force) {
      const on = typeof force === 'boolean' ? force : !(this._ah && this._ah.on);
      if (on && !this.autoHuntAvailable()) return;
      if (!this._ah) this._ah = { on: false, pause: 0, seekT: 0, aimT: 0, potT: 0, npcSaid: '' };
      this._ah.on = on; this._ah.pause = 0; this._ah.seekT = 0; this._ah.hold = ''; this._ah.holdT = 0;
      const b = document.getElementById('cr-ah-btn');
      if (b) { b.classList.toggle('on', on); b.classList.remove('hint', 'hold'); b.querySelector('.t').textContent = on ? 'AUTO ON' : 'AUTO'; }
      if (on) {
        mark(8); try { localStorage.setItem('cr_ah_used', '1'); } catch (e) { /* blocked */ }
        if (this.hudToast) this.hudToast(this.touchUI ? 'Auto-Hunt ON · use skills yourself, move to take over' : 'Auto-Hunt ON · WASD to take over · 6 to stop', 2400);
        if (this.audio) this.audio.init && this.audio.init();
      } else {
        this.ahRelease(true);
        if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
        if (this.hudToast) this.hudToast('Auto-Hunt OFF', 1200);
      }
      if (this.haptic) this.haptic(12);
    },

    ahRelease(move) {
      const H = this._ah;
      if (H && H.atk) { H.atk = false; this._touchAttack = false; this.mouseDownLeft = false; }
      if (move && !this._joyActive && !this._autoRun && this.touchVec) this.touchVec.set(0, 0);
    },

    // steer toward (x, z), around walls and objects (mmo_autopath); false = no way there
    ahSteer(x, z, dt) {
      if (this.crPathNext) {
        const w = this.crPathNext(x, z, dt);
        if (!w) { if (this.touchVec && !this._joyActive) this.touchVec.set(0, 0); if (this.crPathReset) this.crPathReset(); return false; }
        x = w.x; z = w.z;
      }
      const p = this.player, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      const wx = dx / d, wz = dz / d;
      const cosY = Math.cos(this.cameraYaw), sinY = Math.sin(this.cameraYaw);
      this.touchVec.set(wx * cosY - wz * sinY, wx * sinY + wz * cosY);
      if (!this._camTouching) {
        let delta = Math.atan2(-wx, -wz) - this.cameraYaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this.cameraYaw += delta * Math.min(1, dt * 0.9);
      }
      return true;
    },

    // at a quest giver: hand in what's done there and take what it offers next (what a player
    // would do in the giver's window). Returns how many quests changed.
    ahAtGiver() {
      const wg = this.worldGen, p = this.player && this.player.pos;
      if (!wg || !wg.zoneById || !p || !this.questDefs || !this.questStatus) return 0;
      let zid = null, bd = 9;
      Object.keys(wg.zoneById).forEach((id) => {
        const z = wg.zoneById[id];
        const g = id === 'meadows' ? [4.5, 15.5] : (z && z.outpost ? [z.outpost[0] - 3, z.outpost[1] + 2] : null);
        if (!g) return;
        const d = Math.hypot(p.x - g[0], p.z - g[1]);
        if (d < bd) { bd = d; zid = id; }
      });
      if (!zid) return 0;
      this._qgZone = zid;
      let n = 0;
      // travel quests that point here finish on arrival (as when talking to this giver)
      this.questDefs.forEach((q) => {
        if (q.kind !== 'travel' || q.target !== zid) return;
        const st = this.questState && this.questState(q.id);
        if (st && st.s === 'active') { st.n = 1; st.s = 'ready'; }
      });
      this.questDefs.forEach((q) => {
        if (this.questStatus(q) !== 'ready') return;
        if (q.kind === 'travel' ? q.target !== zid : q.zone !== zid) return;
        try { this.turnInMMOQuest(q.id); n++; } catch (e) { /* keep going */ }
      });
      this.questDefs.forEach((q) => {
        if (q.zone !== zid || this.questStatus(q) !== 'available' || (this.player.level || 1) < q.minLevel) return;
        try { this.acceptMMOQuest(q.id); n++; } catch (e) { /* keep going */ }
      });
      return n;
    },

    updateAutoHunt(dt) {
      const avail = this.autoHuntAvailable();
      document.body.classList.toggle('cr-ah-ok', avail);
      const H = this._ah;
      if (!avail) { if (H && H.on) this.toggleAutoHunt(false); return; }
      // first time it's offered (from the first hunt), the button pulses until it's tried once
      const b = document.getElementById('cr-ah-btn');
      this.ahAnnounce(b);
      if (b && !(H && H.on) && !this._ahHinted && this.touchUI) {
        this._ahHinted = true;
        let used = null; try { used = localStorage.getItem('cr_ah_used'); } catch (e) { used = '1'; }
        if (!used) b.classList.add('hint');
      }
      if (!H || !H.on) return;
      const p = this.player;
      if (p.dead || this.cutsceneActive || this.isAnyModalOpen) { this.ahRelease(true); return; }
      const K = this.keys || {};
      const steering = this._joyActive || (!this.touchUI && (K.w || K.a || K.s || K.d || K.arrowup || K.arrowdown || K.arrowleft || K.arrowright));
      if (steering) { H.pause = 1.5; this.ahRelease(false); if (this._autoRun && this.stopAutoRun) this.stopAutoRun(); return; }
      if (H.pause > 0) { H.pause -= dt; return; }
      const now = performance.now();
      if ((H.holdT = (H.holdT || 0) - dt) <= 0) {
        H.holdT = H.hold ? 0.8 : 0.25;
        const why = this.ahHold();
        if (why !== (H.hold || '')) {
          H.hold = why;
          if (b) { b.classList.toggle('hold', !!why); b.querySelector('.t').textContent = why ? 'PAUSED' : 'AUTO ON'; }
          if (why) { this.ahRelease(true); if (this._autoRun && this.stopAutoRun) this.stopAutoRun(); H.roam = null; }
          if (why && why !== 'scene' && this.hudToast && now - (H.saidAt || -1e9) > 20000) {
            H.saidAt = now; this.hudToast(why === 'boss' ? 'Auto-Hunt paused · this boss is yours' : 'Auto-Hunt paused · the story is yours', 2800);
          }
        }
      }
      if (H.hold) return;
      if (p.hp < p.maxHp * 0.35 && (p.potions || 0) > 0 && now - H.potT > 5000 && this.usePotion) { H.potT = now; try { this.usePotion(); } catch (e) { /* no potion */ } }

      // nearest monster close by
      const keepOff = m => !this.touchUI && !m.isDepth && (m.isBoss || m.isWorldBoss || !!this._ahBosses?.some(q => Math.hypot(q.x - m.pos.x, q.z - m.pos.z) < 26));
      let best = null, bd = 18 * 18;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead || (m.meshRoot && !m.meshRoot.visible) || (m._ahSkip && m._ahSkip > now)) continue;
        const d = (m.pos.x - p.pos.x) ** 2 + (m.pos.z - p.pos.z) ** 2;
        if (d < bd && !keepOff(m)) { bd = d; best = m; }
      }
      if (best) {
        if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
        const d = Math.sqrt(bd);
        const melee = p.classId === 'vanguard' || p.classId === 'berserker';
        const reach = melee ? 2.4 : 9;
        if (d > reach) {
          // can't get to it (behind a wall with no way round): leave it alone for a while
          if (!this.ahSteer(best.pos.x, best.pos.z, dt)) { best._ahSkip = now + 12000; this.ahRelease(true); return; }
          if (H.atk && !melee) { /* ranged keeps shooting while closing in */ } else this.ahRelease(false);
        }
        else if (this.touchVec) this.touchVec.set(0, 0);
        if (d <= reach + (melee ? 0.6 : 3)) {
          H.atk = true; this._touchAttack = true; this.mouseDownLeft = true;
          H.aimT -= dt; if (H.aimT <= 0 && this.touchAim) { H.aimT = 0.2; this.touchAim(); }
        }
        return;
      }
      this.ahRelease(false);
      // nothing nearby: head for the objective (or the nearest pack)
      H.seekT -= dt;
      if (this._autoRun) return;
      if (H.seekT > 0) {
        if (H.roam && !this.ahSteer(H.roam.x, H.roam.z, dt)) { if (H.roam.m) H.roam.m._ahSkip = now + 20000; H.roam = null; H.seekT = 0; }
        return;
      }
      H.seekT = 1.2; H.roam = null;
      let tgt = null; try { tgt = this.ahTarget(); } catch (e) { tgt = null; }
      // the objective just proved unreachable: hunt nearby packs for a while instead of retrying it
      if (tgt && this._autoRunFailAt && now - this._autoRunFailAt < 20000) tgt = null;
      // a giver it already visited with nothing left to do there: don't walk back for a while
      if (tgt && H.npcSkip && H.npcSkip.label === tgt.label && now < H.npcSkip.until) tgt = null;
      if (tgt) {
        const d = Math.hypot(tgt.x - p.pos.x, tgt.z - p.pos.z);
        if (tgt.action === 'npc' && d < 6) {
          // hand in / pick up quests here, then carry on to the next objective
          const done = this.ahAtGiver();
          if (done) { H.seekT = 0.8; if (this.hudToast) this.hudToast(`Auto-Hunt: quests updated at ${tgt.label.replace(/^(Quest|Return):\s*/, '')}`, 2200); return; }
          // nothing it can do here (a talk only the player can have, or a level gate): stop
          // coming back to this giver, or it walks out to a pack and back here forever
          H.npcSkip = { label: tgt.label, until: now + 90000 };
          if (H.npcSaid !== tgt.label && this.hudToast) { H.npcSaid = tgt.label; this.hudToast(`Auto-Hunt: talk to ${tgt.label.replace(/^(Quest|Return):\s*/, '')} to continue`, 3200); }
        } else if (d > 5 && this.startAutoRun) { this.startAutoRun(tgt); return; }
      }
      // roam to the nearest pack within 90 m
      let far = null, fd = 90 * 90;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead || m.isBoss || (m._ahSkip && m._ahSkip > now)) continue;
        const d = (m.pos.x - p.pos.x) ** 2 + (m.pos.z - p.pos.z) ** 2;
        if (d < fd && !keepOff(m)) { fd = d; far = m; }
      }
      if (far) H.roam = { x: far.pos.x, z: far.pos.z, m: far };
      else if (this.touchVec && !this._autoRun) this.touchVec.set(0, 0);
    },

    // ---------------------------------------------------------------------------------------------
    // skills that unlock during the opening (new heroes only)
    // ---------------------------------------------------------------------------------------------
    skillLockedAt(slot) {
      if (slot !== 3 && slot !== 4 && slot !== 5) return 0;
      if (lyraGuest()) return 0;
      const st = this.mmoState && this.mmoState.opening, L = (this.player && this.player.level) || 1;
      // a new hero is locked from the very first fight (stage 1 / the opening scene), on every device
      const fresh = !!this._op || (st && st.stage >= 1);
      if (!st || !fresh || L > 5) return 0;                              // older heroes / past the opening
      if (slot === 3 && st.stage < 4) return 4;
      // the Ignaroth stand lends the ultimate once (mmo_bossopen.js charges it and points at the button)
      const ob = this._op && this._op.boss;
      if (slot === 5 && ob && ob.ultGiven && !ob.ultUsed && ob.state === 'stand') return 0;
      if ((slot === 4 || slot === 5) && st.stage < 6) return 6;         // the ultimate comes with skill 4
      return 0;
    },

    useSkill(slot, isRemoteOrAI, actor) {
      if (!isRemoteOrAI && (!actor || actor === this.player) && this.skillLockedAt(slot)) {
        if (!this._lockSaid || performance.now() - this._lockSaid > 1500) {
          this._lockSaid = performance.now();
          if (this.hudToast) this.hudToast(slot === 3 ? 'New skill unlocks when the First Hunt is done' : slot === 5 ? 'Ultimate unlocks when the Alpha falls' : 'New skill unlocks when the Alpha falls', 1800);
        }
        return;
      }
      return orig.useSkill.apply(this, arguments);
    },

    updateSkillLocks() {
      [3, 4, 5].forEach((s) => {
        const el = document.getElementById('slot-' + s); if (!el) return;
        const lock = this.skillLockedAt(s);
        el.classList.toggle('cr-locked', !!lock);
        if (lock) el.setAttribute('data-lock', s === 3 ? 'UNLOCKS AFTER HUNT' : 'UNLOCKS AT ALPHA');
      });
    },

    skillUnlockCard(slot) {
      const p = this.player;
      const cls = (typeof HERO_CLASSES !== 'undefined' && HERO_CLASSES[p.classId]) || null;
      const sk = cls && cls.skills && cls.skills[slot - 1];
      if (!sk) return;
      mark(slot === 3 ? 32 : 64);
      const el = document.getElementById('slot-' + slot);
      if (el) { el.classList.remove('cr-locked'); el.classList.add('cr-unlock'); setTimeout(() => el.classList.remove('cr-unlock'), 4600); }
      const key = isTouch() ? 'Tap the glowing button' : `Press ${slot === 3 ? '3' : '4'}`;
      card(this, `<div class="k">NEW SKILL UNLOCKED</div><div class="big">${sk.icon || '✨'}</div><div class="h">${sk.name}</div>
        <div class="s">${sk.desc || ''}</div><div class="nx">${key} to use it!</div>${slot === 4 ? `<div class="s" style="margin-top:6px">Your <b>ULTIMATE</b> is unlocked too: fill Synergy, then ${isTouch() ? 'tap R' : 'press R'}.</div>` : ''}`, 6500);
      if (slot === 4) { const u = document.getElementById('slot-5'); if (u) { u.classList.remove('cr-locked'); u.classList.add('cr-unlock'); setTimeout(() => u.classList.remove('cr-unlock'), 4600); } }
    },

    finishFirstMission() {
      const was = this.skillLockedAt(3);
      const r = orig.finishFirstMission.apply(this, arguments);
      if (was && !this.skillLockedAt(3)) setTimeout(() => this.skillUnlockCard(3), 1600);
      return r;
    },

    finishAlpha() {
      const was = this.skillLockedAt(4);
      const r = orig.finishAlpha.apply(this, arguments);
      if (was && !this.skillLockedAt(4)) setTimeout(() => { this.skillUnlockCard(4); this.updateSkillLocks(); }, 1800);
      return r;
    },

    // ---------------------------------------------------------------------------------------------
    // Squad size is a per-hero choice. Ignaroth borrows Lyra for that encounter only.
    // ---------------------------------------------------------------------------------------------
    spawnAICompanions(count) {
      const r = orig.spawnAICompanions.apply(this, arguments);
      if (!this._op && !this._cvS && this.mmoState && this.isInWorld && this._engSquadFor === this.mmoState) {
        this.mmoState.squad = count | 0;
        if (count) mark(16);
      }
      return r;
    },

    updateCompanion(dt) {
      const S = this.mmoState;
      if (!S || !this.player || !this.isInWorld || this._op || this._cvS || lyraGuest()) return;
      if (this._engSquadFor !== S) {
        this._engSquadFor = S;
        this._engSquadReady = false;
        this._squadWait = 0;
      }
      if (this._engSquadReady) return;
      const want = Math.max(0, Math.min(3, S.squad | 0));
      this._squadWait += dt;
      if (want && !this.modelCache?.npc_ranger && !this.modelCache?.hero_ranger && this._squadWait < 25) return;
      if ((this.aiAllies?.length || 0) !== want) orig.spawnAICompanions.call(this, want);
      this._engSquadReady = true;
    },

    // only one Lyra: while she walks with the hero (the companion, or the hero playing as her), the NPC copies
    // of her (the Bastion gatekeeper and the Citadel quest giver) step aside. Their posts keep working: the
    // prompt at the same spot now reads "Talk to Lyra", and she is right beside the hero. ?onelyra=0: as before
    updateLyraOne() {
      if (ONE_LYRA_OFF) return;
      const withHer = lyraGuest() || !!(this.aiAllies && this.aiAllies.some((a) => !a.isLyraEcho && String(a.name || '').indexOf('Lyra') === 0));
      const ids = { gatekeeper: 'npc_gatekeeper', qg_citadel: 'qg_citadel' };
      (this.townNPCs || []).forEach((n) => {
        if (!(n.id in ids) || !n.meshRoot) return;
        // (the root's visibility belongs to distance streaming: hide what is inside it, model and nameplate)
        n.meshRoot.children.forEach((c) => {
          if (withHer) { if (c.visible) { c.visible = false; c.userData._lyraHid = 1; } }
          else if (c.userData._lyraHid) { c.visible = true; c.userData._lyraHid = 0; }
        });
      });
      (this.interactables || []).forEach((it) => {
        if (it.id !== 'npc_gatekeeper' && it.id !== 'qg_citadel') return;
        if (it._lyraLabel === undefined) it._lyraLabel = it.label;
        const want = withHer ? (it.id === 'qg_citadel' ? 'Talk to Lyra (Quests)' : 'Talk to Lyra (Warp & Rift Wave)') : it._lyraLabel;
        if (it.label !== want) { it.label = want; if (this.uiState) this.uiState.activeInterId = ''; }
      });
    },

    // about 2 minutes in, a new hero's first Rift Surge opens beside them (once per hero)
    updateFirstSurge(dt) {
      this._fsT = (this._fsT || 0) - dt;
      const M = this.mmoState;
      if (!M) return;
      // the first surge's result (mmo_rewards.js riftEnd sets phase 'done' or 'fail')
      if (this._fsRift && !this._fsDone && (this._fsRift.phase === 'done' || this._fsRift.phase === 'fail')) {
        this._fsDone = true;
        if (this._fsRift.phase === 'done') mark(512);
      }
      if (this._fsT > 0) return;
      this._fsT = 1;
      if (M.firstSurge || (this.player.level || 1) > 8 || !this.riftRequest) return;
      const op = M.opening;
      if (!op || op.stage < 7) return;                                    // after the opening
      if (op.mq && op.mq.s && op.mq.s !== 'done') return;                // and after Episode I (mmo_meadows.js): no surge over the story
      if (op.mq && op.mq.doneAt && Date.now() - op.mq.doneAt < 90000) return;   // nor over its ending and ink chapter
      if (this.chestState().t < SURGE_AT) return;
      // Leave the one-time reward pending through the road, dialogue and ambush.
      if (this.riftStoryBusy?.(true) || (this._riftCdUntil || 0) > performance.now()) return;
      const p = this.player;
      if (!p || p.dead || this._rift || this._opAlpha || (this.isInTownSafeZone && this.isInTownSafeZone(p.pos))) return;
      if (this.isAnyModalOpen || this.cutsceneActive || document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-asc')) return;
      if ((this.monsters || []).some((m) => !m.dead && m.isBoss && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 40)) return;
      M.firstSurge = 1;
      if (this.saveMMOState) this.saveMMOState();
      mark(256);
      this.riftRequest();
      this._fsRift = this._rift || null;
      const t = '⚡ The rift tears open beside you! Clear 3 waves for a reward chest';
      if (this.hudToast) this.hudToast(t, 4000); else if (this.showLootToast) this.showLootToast(t);
      if (this.haptic) this.haptic([30, 40, 30]);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      ensureUi(this);
      try {
        this.updateChest(dt);
        if (this._ah && this._ah.on && !this.autoHuntAvailable()) this.toggleAutoHunt(false);
        this.updateAutoHunt(dt);
        this._lockUiT = (this._lockUiT || 0) - dt;
        if (this._lockUiT <= 0) { this._lockUiT = 0.5; this.updateSkillLocks(); }
        this.updateCompanion(dt);
        this._lyraOneT = (this._lyraOneT || 0) - dt;
        if (this._lyraOneT <= 0) { this._lyraOneT = 0.5; this.updateLyraOne(); }
        this.updateFirstSurge(dt);
      } catch (e) { if (!this._engErr) { this._engErr = true; console.warn('[engage]', e); } }
    }
  });
})();
