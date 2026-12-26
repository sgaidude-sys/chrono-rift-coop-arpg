/* =============================================================================
 * Chrono-Rift — Combat Challenges: short solo trials of the combat system
 *
 *  Eight 40–60 second trials started where you stand in the wilds (tracker button "Combat
 *  Challenges" → the board). Each keeps your best score and pays a one-time reward per medal.
 *   • GEAR DOES NOT COUNT: practice foes never die, the others fall after a fixed number of
 *     hits, and a blow on you costs at most a tenth of your health. You cannot die in one.
 *   • Challenge foes give no XP, loot or style gold, so they cannot be farmed.
 *   • Solo, or the realm's host: the foes exist only on the machine that runs the trial.
 *   • Leaving the ring for five seconds ends the attempt.
 *
 *  Save (per hero): mmoState.chal = { best: {id: score}, medal: {id: 1..3}, sets: [], told }
 *  Off switch: ?chal=0. Tuning: window.CR_CHAL.LIST.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO || !window.CR_BREAK) return;
  const off = new URLSearchParams(location.search).get('chal') === '0';
  const GP = ChronoRiftCoOpGame.prototype, M = window.MMO;
  const UNLOCK = 3, RING = 15, LEAVE = 34, WARN = 16.5, OUT_S = 5;
  const MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
  const K = (k) => `<kbd>${k}</kbd>`;

  // foes: [count on the field, refill?]  calm: they never attack  hp: hits to fell one (0 = never falls)
  // goal: bronze, silver, gold (by: another scale for one class).  low: a lower score is better.
  const LIST = [
    { id: 'sky', name: 'Sky Chain', time: 40, foes: 1, calm: true, hp: 0, goal: [5, 9, 13], unit: 'hits',
      text: 'Land as many hits as you can on one foe before it touches the ground.',
      how: `${K('S')} + ${K('Left click')} launches it. Jump after it and keep cutting.` },
    { id: 'float', name: 'Never Touch Down', time: 40, foes: 3, calm: true, hp: 0, goal: [2.5, 4, 6], by: { ranger: [2, 3.2, 4.5], arcanist: [2.2, 3.6, 5] }, unit: 's', dec: 1,
      text: 'Stay off the ground for as long as you can.',
      how: `Each air hit holds you up. ${K('Space')} beside a foe in the air jumps off it and starts your air string again.` },
    { id: 'meteor', name: 'Meteor', time: 45, foes: 3, calm: true, hp: 0, goal: [6, 12, 20], by: { ranger: [3, 6, 9] }, unit: 'slams',
      text: 'Slam foes out of the sky.',
      how: 'Launch a foe, then finish your air string: the last blow drives it into the ground.' },
    { id: 'bowl', name: 'Bowling Night', time: 45, foes: 8, calm: true, hp: 0, goal: [10, 22, 36], by: { ranger: [6, 12, 18] }, unit: 'foes',
      text: 'Knock foes over with other foes.',
      how: 'Slam one into the pack, or send one flying through it with a heavy finisher.' },
    { id: 'guard', name: 'Perfect Guard', time: 45, foes: 4, eager: true, hp: 0, goal: [6, 14, 26], unit: 'parries',
      text: 'Parry at the last moment, again and again.',
      how: `Press ${K('G')} or ${K('Right click')} just before the blow lands. Holding it only blocks.` },
    { id: 'clean', name: 'Untouched', time: 60, foes: 4, refill: true, hp: 6, goal: [6, 12, 18], unit: 'foes',
      text: 'Defeat foes in a row without being hit once.',
      how: `A hit on you starts the count again. ${K('Space')} dodges, and foes in the air cannot strike.` },
    { id: 'show', name: 'Showstopper', time: 50, foes: 5, refill: true, hp: 9, goal: [12, 25, 38], unit: 's', dec: 1,
      text: 'Hold style rank S or higher.',
      how: 'Mix your moves: the same one twice in a row scores less. Skills, launches and slams score most.' },
    { id: 'sweep', name: 'Clean Sweep', time: 60, foes: 6, refill: true, total: 20, hp: 8, goal: [35, 24, 16], unit: 's', dec: 1, low: true,
      text: 'Defeat 20 foes as fast as you can.',
      how: 'Pull them together, then use wide skills and throw them into each other.' }
  ];
  const BY = {}; LIST.forEach((c) => { BY[c.id] = c; });
  window.CR_CHAL = { off, LIST, UNLOCK };
  if (off) return;

  // titles and a trail for finishing the board (same cosmetics store as the Rift Trials)
  const COS = window.CR_GACHA && CR_GACHA.COS;
  const SETS = [
    { m: 1, id: 'ch_trick', cos: { kind: 'title', star: 0, name: 'Trickster', icon: '🥉', earned: true, how: 'Bronze or better in every Combat Challenge' } },
    { m: 2, id: 'ch_silver', cos: { kind: 'trail', star: 0, name: 'Showman Trail', icon: '🥈', earned: true, col: 0xcfe6ff, how: 'Silver or better in every Combat Challenge' } },
    { m: 3, id: 'ch_smokin', cos: { kind: 'title', star: 0, name: 'Style Incarnate', icon: '🥇', earned: true, how: 'Gold in every Combat Challenge' } }
  ];
  if (COS) SETS.forEach((s) => { if (!COS[s.id]) COS[s.id] = s.cos; });

  const CSS = `
  .cr-chal-go { all: unset; box-sizing: border-box; display: flex; justify-content: space-between; align-items: center; width: 100%; margin-top: 6px; cursor: pointer; padding: 6px 9px; border-radius: 3px;
    background: linear-gradient(180deg, rgba(58,44,18,.92), rgba(24,18,8,.95)); border: 1px solid rgba(243,212,120,.4); border-left: 2px solid #f3d478; color: #f7e8bd; font: 800 11px 'Cinzel', serif; letter-spacing: .6px; }
  .cr-chal-go:hover { filter: brightness(1.18); } .cr-chal-go.off { opacity: .45; cursor: default; filter: none; }
  .cr-chal-go span { font: 700 10.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f3d478; letter-spacing: 0; }
  #chal-modal .modal-box { max-width: 820px; }
  #chal-modal .hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 14px; }
  #chal-modal h2 { font: 700 20px 'Cinzel', serif; letter-spacing: 1.5px; margin: 0 0 4px; color: #f7e8bd; }
  #chal-modal .hd p { margin: 0; font-size: 12.5px; line-height: 1.5; color: rgba(245,242,235,.72); max-width: 60ch; }
  #chal-modal .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  #chal-modal .c { display: flex; flex-direction: column; padding: 11px 13px; border-radius: 3px; background: rgba(12,15,24,.72); border: 1px solid rgba(154,164,184,.2); }
  #chal-modal .c.m3 { border-color: rgba(243,212,120,.55); }
  #chal-modal .c .n { display: flex; justify-content: space-between; align-items: baseline; font: 700 14px 'Cinzel', serif; color: #f5f2eb; }
  #chal-modal .c .n i { font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.55); }
  #chal-modal .c p { margin: 4px 0 9px; font-size: 12.5px; line-height: 1.45; color: rgba(245,242,235,.8); flex: 1; }
  #chal-modal .c .f { display: flex; align-items: center; gap: 12px; }
  #chal-modal .c .f button { margin-left: auto; padding: 7px 18px; font-size: 12px; }
  .cr-md { display: inline-flex; align-items: center; gap: 5px; font: 700 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.5); }
  .cr-md::before { content: ''; width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid currentColor; opacity: .7; }
  .cr-md.on { color: #f5f2eb; }
  .cr-md.on::before { opacity: 1; border-color: rgba(255,255,255,.45); }
  .cr-md.on.m1::before { background: #b8733c; } .cr-md.on.m2::before { background: #c4ccd8; } .cr-md.on.m3::before { background: #efc04a; }
  #chal-modal kbd, #cr-chal-ban kbd, #cr-chal-end kbd { display: inline-block; padding: 0 5px; border-radius: 3px; border: 1px solid rgba(245,242,235,.35); background: rgba(8,10,18,.8); font: 700 10.5px/16px 'Plus Jakarta Sans', Inter, sans-serif; color: #f5f2eb; }
  #cr-chal-ban { position: fixed; top: 68px; left: 50%; transform: translateX(-50%); z-index: 45; pointer-events: none; min-width: 330px; max-width: min(92vw, 560px); padding: 9px 18px 10px; text-align: center; border-radius: 3px;
    background: linear-gradient(180deg, rgba(14,16,26,.9), rgba(8,9,16,.86)); border: 1px solid rgba(154,164,184,.25); border-top: 2px solid #f3d478; color: #f5f2eb; font: 600 12px/1.45 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-chal-ban .r { display: flex; justify-content: space-between; align-items: baseline; gap: 22px; }
  #cr-chal-ban .nm { font: 700 13px 'Cinzel', serif; color: #f7e8bd; }
  #cr-chal-ban .tm { font: 800 17px 'JetBrains Mono', monospace; } #cr-chal-ban .tm.low { color: #ff7a6a; }
  #cr-chal-ban .sc { font: 800 26px/1.15 'Cinzel', Georgia, serif; margin: 2px 0 3px; }
  #cr-chal-ban .sc small { font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.65); margin-left: 6px; }
  #cr-chal-ban .g { display: flex; justify-content: center; gap: 16px; }
  #cr-chal-ban .how { color: rgba(245,242,235,.82); margin-top: 4px; }
  #cr-chal-ban .warn { color: #ffb06a; margin-top: 4px; }
  #cr-chal-n { position: fixed; left: 50%; top: 38%; transform: translate(-50%,-50%); z-index: 46; pointer-events: none; font: 900 84px/1 'Cinzel', Georgia, serif; color: #f7e8bd; text-shadow: 0 4px 18px rgba(0,0,0,.75); }
  #cr-chal-end { position: fixed; left: 50%; top: 46%; transform: translate(-50%,-50%); z-index: 49; width: min(92vw, 390px); padding: 20px 22px 18px; border-radius: 3px; text-align: center;
    background: linear-gradient(170deg, rgba(20,20,32,.97), rgba(8,9,16,.98)); border: 1px solid rgba(154,164,184,.28); border-top: 2px solid #f3d478; box-shadow: 0 24px 60px rgba(0,0,0,.7); color: #e9e6df; font: 500 13px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-chal-end .nm { font: 700 15px 'Cinzel', serif; color: #f7e8bd; }
  #cr-chal-end .coin { width: 62px; height: 62px; margin: 12px auto 6px; border-radius: 50%; border: 3px solid rgba(255,255,255,.35); box-shadow: inset 0 0 0 5px rgba(0,0,0,.16), 0 6px 18px rgba(0,0,0,.5); }
  #cr-chal-end .coin.m1 { background: linear-gradient(145deg,#d9935a,#8a4f24); } #cr-chal-end .coin.m2 { background: linear-gradient(145deg,#eef2f8,#8e99aa); } #cr-chal-end .coin.m3 { background: linear-gradient(145deg,#ffe08a,#b98516); }
  #cr-chal-end .sc { font: 800 32px/1.2 'Cinzel', Georgia, serif; color: #fff; } #cr-chal-end .sc small { font: 600 13px 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.65); margin-left: 6px; }
  #cr-chal-end .ln { margin-top: 3px; } #cr-chal-end .rw { color: #f3d478; font-weight: 700; margin-top: 8px; }
  #cr-chal-end .acts { display: flex; gap: 8px; justify-content: center; margin-top: 15px; } #cr-chal-end .acts button { padding: 8px 15px; font-size: 12px; }
  #cr-chal-end .acts .p { background: rgba(243,200,107,.32); }
  body.epic-cine #cr-chal-ban, body.epic-cine #cr-chal-end { display: none; }
  body.cr-chal #rift-banner { display: none !important; }
  body.cr-chal:not(.touch-ui) #story-tracker { visibility: hidden !important; }
  body.touch-ui #cr-chal-ban { top: 8px; min-width: 240px; padding: 5px 10px; font-size: 10.5px; } body.touch-ui #cr-chal-ban .sc { font-size: 19px; }
  @media (max-width: 720px) { #chal-modal .grid { grid-template-columns: 1fr; } }`;
  const css = () => { if (!document.getElementById('cr-chal-css')) { const s = document.createElement('style'); s.id = 'cr-chal-css'; s.textContent = CSS; document.head.appendChild(s); } };
  const fmt = (c, v) => (c.dec ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v)));
  const goalOf = (c) => (c.by && window.game && window.game.player && c.by[window.game.player.classId]) || c.goal;
  const medalOf = (c, v) => { if (v == null || (c.low && !(v > 0))) return 0; let m = 0; goalOf(c).forEach((g, i) => { if (c.low ? v <= g : v >= g) m = i + 1; }); return m; };
  const medals = (c, m) => goalOf(c).map((g, i) => `<span class="cr-md m${i + 1} ${m > i ? 'on' : ''}" title="${MEDAL[i + 1]}">${c.low ? '≤ ' : ''}${g}</span>`).join('');
  const bowled = () => (CR_BREAK.stats.bowled || 0) + ((window.CR_IMPACT && CR_IMPACT.stats.bowled) || 0);
  const _v = new THREE.Vector3();

  const orig = {};
  ['applyDamageToMonster', 'damagePlayer', 'perfectParry', 'ccApply', 'grantKillRewards', 'rollMobLoot', 'riftStoryBusy', 'updateStoryTrackerUI', 'dlyEligible', 'updateMMOWorld'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    chal() {
      const S = this.mmoState; if (!S) return null;
      const C = S.chal || (S.chal = {});
      C.best = C.best || {}; C.medal = C.medal || {}; C.sets = C.sets || [];
      return C;
    },
    chalUnlocked() { return !!(this.player && (this.player.level || 1) >= UNLOCK); },

    // why a challenge cannot start now ('' = it can)
    chalBlocked(train) {
      const p = this.player;
      if (!p || p.dead || !this.isInWorld || !this.mmoState) return 'You cannot start a challenge right now.';
      if (!train && !this.chalUnlocked()) return `Combat Challenges unlock at Level ${UNLOCK}.`;
      if (this._op || this._dp || orig.riftStoryBusy.call(this)) return 'Finish the story encounter first.';
      if (this._rift && this._rift.phase === 'wave') return 'Finish the open rift first.';
      if (this.remotePeers && this.remotePeers.size && !this.isRoomHost) return "Only the realm's host can start a challenge.";
      if (this.isInTownSafeZone && this.isInTownSafeZone(p.pos)) return 'Challenges start in the wilds. Step outside the town first.';
      if (this.monsters.some((m) => !m.dead && m.isBoss && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 45)) return 'Too close to a boss. Find a quieter spot.';
      return '';
    },

    // ---- the board ------------------------------------------------------------------
    openChallenges() {
      css();
      let m = document.getElementById('chal-modal');
      if (!m) {
        m = document.createElement('div'); m.id = 'chal-modal'; m.className = 'modal-backdrop';
        m.innerHTML = '<div class="modal-box"><div class="hd"><div><h2>Combat Challenges</h2><p>Short trials of skill. Your gear and level make no difference here, and you cannot die. Each medal pays a reward once.</p></div><button class="mini-btn" data-x>✕ Close</button></div><div class="grid"></div></div>';
        m.addEventListener('click', (e) => {
          if (e.target.closest('[data-x]')) { this.closeModals(); return; }
          const b = e.target.closest('[data-c]'); if (b) this.chalStart(b.dataset.c);
        });
        document.body.appendChild(m);
      }
      const C = this.chal(); if (!C) return;
      m.querySelector('.grid').innerHTML = LIST.map((c) => {
        const md = C.medal[c.id] || 0, b = C.best[c.id];
        return `<div class="c m${md}" data-id="${c.id}"><div class="n"><span>${c.name}</span><i>${b != null ? `Best ${fmt(c, b)} ${c.unit}` : `${c.time} s`}</i></div><p>${c.text}</p><div class="f">${medals(c, md)}<button class="mini-btn" data-c="${c.id}">Start</button></div></div>`;
      }).join('');
      this.openModal('chal-modal');
    },

    // ---- one attempt ----------------------------------------------------------------
    chalStart(id) {
      const c = id && id.train ? id : BY[id], p = this.player; if (!c) return;   // the training ring (mmo_moveset.js) uses the same stage
      if (this._chal) this.chalClear();
      const why = this.chalBlocked(c.train);
      if (why) { this.showLootToast && this.showLootToast(why); return; }
      css();
      document.querySelectorAll('#cr-chal-end').forEach((x) => x.remove());
      if (this.closeModals) this.closeModals();
      if (this._ah && this._ah.on && this.ahRelease) this.ahRelease(true);
      const st = this._style;
      if (st && this.stylePayout) this.stylePayout();
      const R = this._chal = {
        c, x: p.pos.x, z: p.pos.z, phase: 'ready', t: 0, wait: 0, score: 0, cur: 0, left: c.time, made: 0, down: 0, foes: [], bowl0: 0,
        keep: { hp: p.hp, mp: p.mp, syn: p.synergy, cd: Object.assign({}, p.cooldowns) }
      };
      this.chalSweep();
      const n = c.foes, face = p.yaw || 0;
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? face : face + ((i + 0.5) / n - 0.5) * (n > 4 ? 2.4 : 1.7);
        this.chalFoe(R, R.x + Math.sin(a) * (5 + (i % 2) * 1.6), R.z + Math.cos(a) * (5 + (i % 2) * 1.6));
      }
      const g = new THREE.RingGeometry(RING, RING + 0.28, 80); g.rotateX(-Math.PI / 2);
      R.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf3d478, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
      R.ring.position.set(R.x, 0.09, R.z); this.scene.add(R.ring);
      R.ban = document.createElement('div'); R.ban.id = 'cr-chal-ban'; R.ban.dataset.id = c.id; document.body.appendChild(R.ban);
      document.body.classList.add('cr-chal');
      this.chalHud(true);
    },

    chalFoe(R, x, z) {
      this._addSerial = (this._addSerial || 0) + 1;
      const m = this.createWorldMob(`chal~${this._addSerial}`, { type: 'restless_bones', name: 'Challenger', level: Math.max(1, this.player.level || 1) }, x, z, null);
      if (!m) return null;
      m.isAdd = true; m.isChal = true; m.aggroTimer = 30; m._chalLife = R.c.hp; m._sky = 0;
      m.yaw = Math.atan2(this.player.pos.x - x, this.player.pos.z - z);
      R.foes.push(m); R.made++;
      if (R.phase === 'run' && this.vfxGroundRing) this.vfxGroundRing(_v.set(x, 0, z), 0.3, 1.6, 0xf3d478, 0xffffff, 0.35);
      return m;
    },

    // ordinary camp foes near the ring step aside; their camp brings them back later
    chalSweep() {
      const R = this._chal; if (!R) return;
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m || m.dead || m.isChal || m.isBoss || m.isAdd || m.campId === undefined || m._scripted) continue;
        if (Math.hypot(m.pos.x - R.x, m.pos.z - R.z) > RING + 12) continue;
        this.removeMob(m, i);
      }
    },

    chalClear() {
      const R = this._chal; if (!R) return;
      this._chal = null;
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i]; if (!m.isChal) continue;
        this.removeMob(m, i);
      }
      if (R.ring) { this.scene.remove(R.ring); R.ring.geometry.dispose(); R.ring.material.dispose(); }
      if (R.ban) R.ban.remove();
      if (R.num) R.num.remove();
      document.body.classList.remove('cr-chal');
      const p = this.player;
      if (p) {
        if (!p.dead) p.hp = Math.min(p.maxHp, Math.max(1, R.keep.hp));
        if (R.keep.mp != null) p.mp = R.keep.mp;
        p.synergy = R.keep.syn;
        Object.assign(p.cooldowns, R.keep.cd);
      }
      const S = this._style;
      if (S) { S.pts = 0; S.hitN = 0; S.hist.length = 0; S.pot = 0; S.top = 0; if (this.styleRender) this.styleRender(); }
      this._rwTrk = 0.05;
    },

    chalEnd(why) {
      const R = this._chal, C = this.chal(); if (!R || !C) return;
      const c = R.c, p = this.player;
      this.chalClear();
      if (why === 'left' || why === 'stop') { this.showLootToast && this.showLootToast(`${c.name} ended: you left the ring.`); return; }
      const done = !c.low || R.down >= c.total, v = c.low ? (done ? R.t : null) : R.score;
      const md = medalOf(c, v), old = C.medal[c.id] || 0, was = C.best[c.id];
      const best = v != null && (c.low || v > 0) && (was == null || (c.low ? v < was : v > was));
      if (best) C.best[c.id] = Math.round(v * 10) / 10;
      const got = [];
      for (let k = old + 1; k <= md; k++) got.push(this.chalPay(k));
      if (md > old) C.medal[c.id] = md;
      got.push(...this.chalSets());
      const next = goalOf(c)[md], card = document.createElement('div'); card.id = 'cr-chal-end'; card.dataset.id = c.id; card.dataset.medal = md;
      card.innerHTML = `<div class="nm">${c.name}</div>${md ? `<div class="coin m${md}"></div><div>${MEDAL[md]} medal</div>` : ''}` +
        `<div class="sc">${v != null ? `${fmt(c, v)}<small>${c.unit}</small>` : `${R.down} / ${c.total}<small>foes</small>`}</div>` +
        `<div class="ln">${best ? (was != null ? `New best. It was ${fmt(c, was)} ${c.unit}.` : 'First score on the board.') : was != null ? `Your best is ${fmt(c, was)} ${c.unit}.` : done ? 'No score this time.' : 'Time ran out.'}</div>` +
        (md < 3 ? `<div class="ln">${MEDAL[md + 1]} needs ${next} ${c.unit}${c.low ? ' or less' : ''}.</div>` : '') +
        (md < 2 ? `<div class="ln" style="margin-top:8px">${c.how}</div>` : '') +
        (got.length ? `<div class="rw">${got.join('<br>')}</div>` : '') +
        '<div class="acts"><button class="mini-btn p" data-a="again">Try again</button><button class="mini-btn" data-a="board">All challenges</button><button class="mini-btn" data-a="x">Close</button></div>';
      ['pointerdown', 'mousedown', 'touchstart'].forEach((ev) => card.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      card.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        card.remove();
        if (a.dataset.a === 'again') this.chalStart(c.id); else if (a.dataset.a === 'board') this.openChallenges();
      });
      document.body.appendChild(card);
      if (this.audio?.playSample) {
        if (!md) this.audio.playSample('ui_open', .9, .3);
        else if (!this.audio.playFeedback?.('p5_medal', .30, .85 + .075 * md)) {
          this.audio.playSample('chime', .9 + md * .12, .3);
          this.audio.playSample('chime', 1.35 + md * .18, .22, .14);
        }
      }
      this.haptic && this.haptic([20, 40, 20]);
      if (this.saveMMOState) this.saveMMOState();
      this.updateStoryTrackerUI && this.updateStoryTrackerUI();
      return { score: v, medal: md, best, p };
    },

    // one-time medal rewards
    chalPay(k) {
      const p = this.player, L = p.level || 1, gold = [0, 40 + L * 12, 80 + L * 20, 140 + L * 30][k];
      p.gold = (p.gold || 0) + gold;
      const out = [`${MEDAL[k]}: +${gold} gold`];
      if (k === 2) { p.shards = (p.shards || 0) + 3; out.push('+3 shards'); }
      if (k === 3) {
        if (this.sigilAdd) { this.sigilAdd(1, ''); out.push('+1 Rift Sigil'); }
        const it = this.generateItem && this.generateItem({ ilvl: L + 1, minRarity: 'rare', cls: p.classId });
        if (it && this.spawnItemDrop) { this.spawnItemDrop(p.pos.clone(), it, 0, null); out.push('a rare item or better'); }
      }
      return out.join(' · ');
    },
    chalSets() {
      const C = this.chal(), G = this.gc && this.gc(), out = [];
      if (!C || !COS || !G || !G.own) return out;
      const low = Math.min(...LIST.map((c) => C.medal[c.id] || 0));
      SETS.forEach((s) => {
        if (low < s.m || C.sets.includes(s.id)) return;
        C.sets.push(s.id); if (!G.own.includes(s.id)) G.own.push(s.id);
        if (s.cos.kind === 'title' && !G.title) G.title = s.id;
        if (s.cos.kind === 'trail' && !G.trail) G.trail = s.id;
        out.push(`Whole board in ${MEDAL[s.m].toLowerCase()}: ${s.cos.kind} “${s.cos.name}”`);
      });
      return out;
    },

    chalHud(force) {
      const R = this._chal; if (!R) return;
      if (R.c.train) { this.msTrainHud(force); return; }
      const c = R.c, run = R.phase === 'run';
      const v = c.low ? R.down : R.score, live = c.id === 'sky' || c.id === 'float' || c.id === 'clean';
      const md = c.low ? medalOf(c, R.t || 0.01) : medalOf(c, R.score);
      const left = Math.ceil(R.left), out = R.out > 0 ? Math.ceil(OUT_S - R.out) : 0;
      const key = [R.phase, left, fmt(c, v), md, live ? fmt(c, R.cur) : '', out, c.low ? Math.floor(R.t) : ''].join('|');
      if (!force && R.key === key) return;
      R.key = key;
      R.ban.innerHTML = `<div class="r"><span class="nm">${c.name}</span><span class="tm ${run && left <= 10 ? 'low' : ''}">${left}</span></div>` +
        (run ? `<div class="sc">${c.low ? `${R.down} / ${c.total}` : fmt(c, v)}<small>${c.low ? 'foes' : c.unit}${live && R.cur > 0 && R.cur < R.score ? ` · now ${fmt(c, R.cur)}` : ''}</small></div>` : `<div class="how">${c.text}</div>`) +
        `<div class="g">${medals(c, c.low && !run ? 0 : md)}</div>` + (run && R.t > 9 ? '' : `<div class="how">${c.how}</div>`) + (out ? `<div class="warn">Go back into the ring: ${out}</div>` : '');
    },

    chalTick(dt) {
      const R = this._chal, p = this.player; if (!R) return;
      const c = R.c;
      if (!this.isInWorld || this.cutsceneActive || p.dead) { this.chalEnd('stop'); return; }
      const d = Math.hypot(p.pos.x - R.x, p.pos.z - R.z);
      R.out = d > WARN ? (R.out || 0) + dt : 0;
      if (d > LEAVE || R.out > OUT_S) { this.chalEnd('left'); return; }
      R.sw = (R.sw || 0) - dt; if (R.sw <= 0) { R.sw = 1; this.chalSweep(); }
      for (const m of R.foes) {
        if (m.dead) continue;
        m.aggroTimer = 30;
        if (c.calm || R.phase !== 'run') { m.attackCd = Math.max(m.attackCd || 0, 2); m.windupTimer = 0; m._blSlamCd = 9; }
        else if (c.eager) m.attackCd = Math.min(m.attackCd || 0, 1.1);
        // nobody is thrown out of the trial
        const x = m.pos.x - R.x, z = m.pos.z - R.z, r = Math.hypot(x, z);
        if (r > RING - 0.6) { const k = (RING - 0.6) / r; m.pos.x = R.x + x * k; m.pos.z = R.z + z * k; if (m.kbVel) m.kbVel.multiplyScalar(0.4); }
      }

      if (R.phase === 'ready') {
        // start when the foes can be seen (at most 8 s of loading), then 3-2-1
        R.wait += dt;
        if (R.count == null) { if (R.foes.every((m) => m.glbNode) || R.wait > 8) R.count = 3; else { this.chalHud(); return; } }
        const was = Math.ceil(R.count); R.count -= dt * 1.25;
        const now = Math.ceil(R.count);
        if (!R.num || now !== was) {
          if (!R.num) { R.num = document.createElement('div'); R.num.id = 'cr-chal-n'; document.body.appendChild(R.num); }
          R.num.textContent = now > 0 ? now : 'Go';
          if (!this.audio?.playFeedback?.(now > 0 ? 'p5_count' : 'p5_duel', now > 0 ? .18 : .23)) this.audio?.playSample?.('chime', now > 0 ? 0.8 : 1.25, 0.16);
        }
        if (R.count <= 0) {
          R.phase = 'run'; R.bowl0 = bowled(); R.goT = 0.6;
          p.hp = p.maxHp; if (p.maxMp) p.mp = p.maxMp; p.synergy = 0;
          Object.keys(p.cooldowns || {}).forEach((k) => { p.cooldowns[k] = 0; });
          const S = this._style; if (S) { S.pts = 0; S.hitN = 0; S.hist.length = 0; this.styleRender(); }
          R.foes.forEach((m) => { m._sky = 0; });
        }
        this.chalHud(); return;
      }

      if (R.num && (R.goT -= dt) <= 0) { R.num.remove(); R.num = null; }
      R.t += dt; R.left = Math.max(0, c.time - R.t);
      if (p.hp < p.maxHp * 0.35) p.hp = p.maxHp;
      if (c.id === 'sky') {
        R.cur = 0;
        for (const m of R.foes) { if (!m.cc || m.cc.st !== 1 || (m.cc.y <= 0.06 && m.cc.vy <= 0) || m._skyUp && m.cc.y <= 0.06) { m._sky = 0; m._skyUp = false; } else if (m.cc.y > 0.4) m._skyUp = true; R.cur = Math.max(R.cur, m._sky); }
        R.score = Math.max(R.score, R.cur);
      } else if (c.id === 'float') {
        R.cur = !p.grounded && p.pos.y > 0.25 ? R.cur + dt : 0; R.score = Math.max(R.score, R.cur);
      } else if (c.id === 'bowl') R.score = bowled() - R.bowl0;
      else if (c.id === 'show') { if (this.styleRank && this.styleRank() >= 4) R.score += dt; }
      if (c.refill) {
        const up = R.foes.filter((m) => !m.dead).length;
        R.re = (R.re || 0) - dt;
        if (up < c.foes && (!c.total || R.made < c.total) && R.re <= 0) {
          R.re = 0.3; const a = Math.random() * 6.283, r = 6 + Math.random() * 3;
          let x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r; const q = Math.hypot(x - R.x, z - R.z);
          if (q > RING - 2) { x = R.x + (x - R.x) * (RING - 2) / q; z = R.z + (z - R.z) * (RING - 2) / q; }
          this.chalFoe(R, x, z);
        }
      }
      if (c.train) { this.msTrainTick(dt); return; }
      if (R.left <= 0 || (c.total && R.down >= c.total)) { this.chalEnd('time'); return; }
      this.chalHud();
    },

    // ---- what counts ----------------------------------------------------------------
    applyDamageToMonster(mob, dmg, heavy, attacker) {
      if (!mob || !mob.isChal) return orig.applyDamageToMonster.apply(this, arguments);
      const R = this._chal, mine = !attacker || attacker === this.player;
      if (!R || R.phase !== 'run' || mob.dead || !mine) return;
      // Hits decide, not damage: the health bar follows the hits this foe has left.
      const life = R.c.hp, was = mob._chalLife, first = !this._chalIn;
      let left = was;
      if (life && first) {
        const S = this._style && this._style.cast, k = S && performance.now() - S.at < 1500 ? S.kind : 'b';
        left = was - (k === 'ult' ? 5 : k === 'b' || k.startsWith('ms_') ? 1 : 2);
      }
      const falls = life && left <= 0;
      mob.hp = falls ? 1 : 1e12;
      const air = mob.cc && mob.cc.st === 1;
      this._chalIn = (this._chalIn || 0) + 1;
      let r;
      try { r = orig.applyDamageToMonster.apply(this, arguments); } finally { this._chalIn--; }
      const hit = mob.dead || mob.hp < (falls ? 1 : 1e12);
      if (mob.dead) { this.chalFell(mob); return r; }
      if (hit && first) { mob._chalLife = left; const cast = this._style && this._style.cast, spin = cast && /^ms_\w*wheel$/.test(cast.kind); if ((air || (mob.cc && mob.cc.st === 1)) && !(spin && mob._skyCast === cast)) mob._sky++; mob._skyCast = cast; }
      mob.hp = life ? Math.max(1, Math.round(mob.maxHp * Math.max(0.02, mob._chalLife / life))) : mob.maxHp;
      return r;
    },
    chalFell(mob) {
      const R = this._chal; if (!R || mob._chalDone) return;
      mob._chalDone = true; R.down++;
      if (R.c.id === 'clean') { R.cur++; R.score = Math.max(R.score, R.cur); }
    },
    damagePlayer(dmg) {
      const R = this._chal, p = this.player;
      if (!R || !p) return orig.damagePlayer.apply(this, arguments);
      if (R.phase !== 'run') return;
      const a = Array.prototype.slice.call(arguments); a[0] = Math.min(dmg, Math.round(p.maxHp * 0.1)); a[2] = p.level;
      if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp;                      // nobody dies in a trial
      const was = p.hp, r = orig.damagePlayer.apply(this, a);
      if (p.hp < was) { R.hurt = (R.hurt || 0) + 1; if (R.c.id === 'clean') R.cur = 0; }
      return r;
    },
    perfectParry() {
      const r = orig.perfectParry.apply(this, arguments), R = this._chal;
      if (R && R.phase === 'run' && R.c.id === 'guard') R.score++;
      return r;
    },
    ccApply(m, tag, o, caster) {
      const air = m && m.cc && m.cc.st === 1 && !m.cc.slam;
      const r = orig.ccApply.apply(this, arguments), R = this._chal;
      if (r && air && tag === 'slam' && R && R.phase === 'run' && R.c.id === 'meteor' && m.isChal && (!caster || caster === this.player)) R.score++;
      return r;
    },

    // challenge foes pay nothing, and no rift or surge opens on top of a trial
    grantKillRewards(mob) { if (mob && mob.isChal) return; return orig.grantKillRewards.apply(this, arguments); },
    rollMobLoot(mob) { if (mob && mob.isChal) return; return orig.rollMobLoot.apply(this, arguments); },
    riftStoryBusy() { return this._chal ? true : orig.riftStoryBusy.apply(this, arguments); },

    // the daily reward waits until the trial and its result card are gone
    dlyEligible() { return !this._chal && !document.getElementById('cr-chal-end') && !!(orig.dlyEligible && orig.dlyEligible.apply(this, arguments)); },

    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI.apply(this, arguments);
      try {
        const box = document.querySelector('#story-tracker-body .cr-bounty'), C = this.chal();
        if (!box || !C || !this.player) return r;
        css();
        const b = document.createElement('button'); b.className = 'cr-chal-go';
        const n = LIST.reduce((a, c) => a + (C.medal[c.id] || 0), 0);
        if (!this.chalUnlocked()) { b.classList.add('off'); b.textContent = `Combat Challenges unlock at Level ${UNLOCK}`; }
        else {
          b.innerHTML = this._chal ? 'Challenge in progress' : `Combat Challenges<span>${n} / ${LIST.length * 3} medals</span>`;
          b.classList.toggle('off', !!this._chal);
          b.setAttribute('onclick', 'window.game.openChallenges()');
        }
        box.insertBefore(b, box.querySelector('.cr-rift-btn'));       // in sight without scrolling
      } catch (e) { /* cosmetic */ }
      return r;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (this._chal) { this.chalTick(dt); return r; }
      // told once, in a quiet moment
      this._chTell = (this._chTell == null ? 8 : this._chTell) - dt;
      if (this._chTell <= 0) {
        this._chTell = 4;
        const C = this.isInWorld && this.chal();
        if (C && !C.told && !this.chalBlocked() && !this.isAnyModalOpen && performance.now() - (this._lastCombatTime || -1e9) > 5000) {
          C.told = 1;
          if (this.addChatMessage) this.addChatMessage('Challenges', 'Combat Challenges are open: short trials with medals and rewards. Start one from the quest tracker.', 'sys-synergy');
          if (this.showLootToast) this.showLootToast('Combat Challenges are open. Start one from the quest tracker.');
        }
      }
      return r;
    }
  });
})();
