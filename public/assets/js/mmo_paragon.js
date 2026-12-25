/* =============================================================================
 * Chrono-Rift — Paragon levels (after level 50) and rested XP (a reason to come back)
 *
 *  • PARAGON: at the level cap, XP keeps filling the bar into Paragon levels (no limit). Each one
 *    gives a point for Power (+1% damage), Vitality (+2% max HP), Precision (+0.5% crit, max 30)
 *    or Swiftness (+0.5% cooldown haste, max 30), spent in the Journey panel's Paragon tab.
 *    Saved per hero in mmoState.paragon { lv, xp, pts }.
 *  • RESTED XP: time away fills a rested pool (8% of a level per hour, up to 1.5 levels). While it
 *    lasts, monster kills give double XP. The XP bar shows the pool (light blue) and a card says
 *    how much is waiting on return. mmoState.lastSeen / mmoState.rested.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO, W = M.WORLD;
  const CAP = W.levelCap;
  const STATS = [
    { id: 'power', name: 'Power', icon: '⚔️', desc: (n) => `+${n}% damage`, max: 0 },
    { id: 'vit', name: 'Vitality', icon: '💚', desc: (n) => `+${n * 2}% max HP`, max: 0 },
    { id: 'crit', name: 'Precision', icon: '🎯', desc: (n) => `+${(n * 0.5).toFixed(1)}% critical strike`, max: 30 },
    { id: 'haste', name: 'Swiftness', icon: '⏳', desc: (n) => `+${(n * 0.5).toFixed(1)}% cooldown haste`, max: 30 }
  ];
  const pNeed = (lv) => Math.round(40000 * (1 + 0.04 * lv));
  const lvNeed = (g) => (g.player.level >= CAP ? pNeed(g.paragonState().lv) : M.xpToNext(g.player.level));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtN = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : String(Math.round(n)));

  const CSS = `
  /* Paragon shown on the hero's own HUD: a badge under the name, and the portrait's level chip turns violet */
  #cr-parb { pointer-events: auto; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 2px 9px 2px 7px; border-radius: 10px;
    font: 800 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .12em; color: #f1e4ff; text-shadow: 0 0 8px rgba(180,140,255,.9);
    background: linear-gradient(90deg, rgba(120,70,220,.55), rgba(60,30,120,.35)); border: 1px solid rgba(200,170,255,.7); box-shadow: 0 0 12px rgba(160,110,255,.45); }
  #cr-parb .pts { padding: 0 6px; border-radius: 8px; background: #5be39b; color: #062214; text-shadow: none; letter-spacing: 0; animation: crParPulse 1.4s ease-in-out infinite; }
  @keyframes crParPulse { 50% { box-shadow: 0 0 10px #5be39b; } }
  #cr-parb2 { display: table !important; white-space: nowrap; margin-top: 3px; font-size: 10.5px; line-height: 15px; padding: 0 7px; border-radius: 9px; font-weight: 800; color: #f1e4ff; background: linear-gradient(90deg, rgba(120,70,220,.75), rgba(60,30,120,.55)); border: 1px solid rgba(200,170,255,.7); box-shadow: 0 0 8px rgba(160,110,255,.5); cursor: pointer; pointer-events: auto; }
  #cr-parb2 .pts { margin-left: 4px; padding: 0 5px; border-radius: 7px; background: #5be39b; color: #062214; }
  #ui-avatar.cr-par .lvl { background: linear-gradient(180deg, #a77bff, #5a2fb8) !important; color: #fff !important; border-color: #e3d2ff !important; box-shadow: 0 0 10px rgba(170,120,255,.9); }
  #ui-avatar.cr-par .ring { box-shadow: 0 0 14px rgba(170,120,255,.75); border-radius: 50%; }
  #cr-rest-fill { position: absolute; top: 0; bottom: 0; left: 0; width: 0; background: rgba(110,190,255,.45); pointer-events: none; }
  #cr-journey .pg-top { display: flex; align-items: center; gap: 12px; margin: 4px 0 10px; }
  #cr-journey .pg-lv { font: 600 28px 'Cinzel', serif; color: #ebd396; min-width: 70px; text-align: center; }
  #cr-journey .pg-lv small { display: block; font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .2em; color: #cbbf9f; }
  #cr-journey .pg-bar { flex: 1; }
  #cr-journey .pg-bar .b { height: 8px; border-radius: 2px; background: rgba(255,255,255,.1); overflow: hidden; margin: 4px 0; }
  #cr-journey .pg-bar .b i { display: block; height: 100%; background: linear-gradient(90deg,#b48cff,#ffd56b); }
  #cr-journey .pg-pts { font: 700 13px 'Plus Jakarta Sans', Inter, sans-serif; color: #5be39b; }
  #cr-journey .pg-row { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 2px; background: rgba(255,255,255,.03); border: 1px solid rgba(212,175,55,.18); margin-bottom: 6px; }
  #cr-journey .pg-row .i { font-size: 18px; width: 28px; text-align: center; }
  #cr-journey .pg-row .t { flex: 1; font-size: 12.5px; }
  #cr-journey .pg-row .t b { font-size: 13.5px; }
  #cr-journey .pg-row .t span { display: block; color: #a9a3b8; font-size: 11.5px; }
  #cr-journey .pg-row .n { font: 700 16px 'Plus Jakarta Sans', Inter, sans-serif; color: #edd189; min-width: 34px; text-align: right; }
  #cr-journey .pg-add { width: 32px; height: 32px; border-radius: 2px; text-align: center; line-height: 30px; font: 600 18px Inter, sans-serif; color: #f5e2ae; background: linear-gradient(180deg,#3c2e16,#1f170a); border: 1px solid rgba(212,175,55,.75); box-shadow: inset 0 1px 0 rgba(255,236,179,.22); }
  #cr-journey .pg-add.off { background: rgba(255,255,255,.08); color: rgba(255,255,255,.28); border-color: transparent; box-shadow: none; pointer-events: none; }
  #cr-journey .pg-lock { padding: 16px; border-radius: 2px; background: rgba(255,255,255,.03); border: 1px dashed rgba(212,175,55,.35); text-align: center; font-size: 13px; color: #d8d4cc; line-height: 1.5; }
  `;

  function card(g, html, ms, tab) {
    const c = document.createElement('div'); c.className = 'cr-eng-card';
    c.innerHTML = html + `<div><button type="button" data-a="ok">CONTINUE</button>${tab ? '<button type="button" data-a="j" style="background:linear-gradient(180deg,rgba(28,33,46,.92),rgba(13,16,24,.96));border:1px solid rgba(154,164,184,.28);box-shadow:0 2px 8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.1);color:#e6e1d6;font-family:\'Plus Jakarta Sans\',Inter,sans-serif;font-weight:600;letter-spacing:.08em;text-transform:none;margin-left:8px">Spend Points</button>' : ''}</div>`;
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
    c.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; c.remove(); if (b.dataset.a === 'j' && g.openJourney) g.openJourney(tab); });
    const show = () => {
      document.querySelectorAll('.cr-eng-card').forEach((x) => { if (x !== c) x.remove(); });
      document.body.appendChild(c);
      if (g.haptic) g.haptic([18, 30, 26]);
      setTimeout(() => { if (c.isConnected) c.remove(); }, ms || 6500);
    };
    if (window.crCardQ) window.crCardQ(show, { prio: 2 }); else show();   // one card at a time (mmo_quiet.js)
  }

  const orig = {};
  ['gainXP', 'grantKillRewards', 'recalcPlayerStats', 'saveMMOState', 'renderJourney', 'updateHUDAndMinimap', 'updateMMOWorld'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    paragonState() {
      const S = this.mmoState || {};
      const P = S.paragon || (S.paragon = { lv: 0, xp: 0, pts: {} });
      if (!P.pts) P.pts = {};
      return P;
    },
    paragonUnspent() { const P = this.paragonState(); return P.lv - STATS.reduce((a, s) => a + (P.pts[s.id] || 0), 0); },

    paragonAdd(id) {
      const s = STATS.find((x) => x.id === id), P = this.paragonState();
      if (!s || this.paragonUnspent() <= 0) return;
      if (s.max && (P.pts[id] || 0) >= s.max) return;
      P.pts[id] = (P.pts[id] || 0) + 1;
      this.recalcPlayerStats(false);
      if (this.saveMMOState) this.saveMMOState();
      try { if (!this.audio?.playFeedback?.('mp_point', .26)) this.audio?.playUI?.('click'); } catch (e) { /* audio */ }
      if (this.renderJourney) this.renderJourney();
    },

    recalcPlayerStats(fullHeal) {
      const r = orig.recalcPlayerStats.apply(this, arguments);
      const p = this.player; if (!p || !this.mmoState || !this.mmoState.paragon) return r;
      const pt = this.mmoState.paragon.pts || {};
      const ratio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      if (pt.power) p.powerPct = (p.powerPct || 0) + pt.power;
      if (pt.vit) p.maxHp = Math.round(p.maxHp * (1 + pt.vit * 0.02));
      if (pt.crit) p.critBonus = (p.critBonus || 0) + pt.crit * 0.005;
      if (pt.haste) p.haste = Math.min(0.55, (p.haste || 0) + pt.haste * 0.005);
      p.hp = fullHeal ? p.maxHp : Math.max(1, Math.min(p.maxHp, Math.round(ratio * p.maxHp)));
      return r;
    },

    // ---------------------------------------------------------------------------------------------
    // XP: rested bonus on kills, Paragon at the cap
    // ---------------------------------------------------------------------------------------------
    grantKillRewards(mob, fromNetwork) {
      this._killXp = true;
      try { return orig.grantKillRewards.apply(this, arguments); } finally { this._killXp = false; }
    },

    gainXP(amount, showText) {
      const p = this.player, S = this.mmoState;
      if (!p || !S) return orig.gainXP.apply(this, arguments);
      const guest = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (this._killXp && !guest && (S.rested || 0) > 0 && amount > 0) {
        const bonus = Math.min(amount, S.rested);
        S.rested -= bonus; amount += bonus;
        if (S.rested <= 0 && this.showLootToast) this.showLootToast('✦ Rested bonus used up. Come back later for more double XP!');
      }
      if (p.level < CAP || guest) return orig.gainXP.call(this, amount, showText);
      // Paragon
      const P = this.paragonState();
      P.xp += amount;
      // Report the actual award after rested and World Tier bonuses, including level rollovers.
      if (this._dp) this._dp.paragonXP = (this._dp.paragonXP || 0) + amount;
      if (showText && this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), `+${amount} XP`, '#b48cff', 14);
      let up = 0;
      while (P.xp >= pNeed(P.lv)) { P.xp -= pNeed(P.lv); P.lv++; up++; }
      if (up) {
        this.recalcPlayerStats(true);
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.7, 0xb48cff);
        if (this.spawnFloatingText) this.spawnFloatingText(p.pos, `PARAGON ${P.lv}!`, '#d7b8ff', 24);
        if (this.audio && this.audio.playLootChime) { try { this.audio.playLootChime(); } catch (e) { /* audio */ } }
        if (this.addChatMessage) this.addChatMessage('Paragon', `✨ ${p.name} reached Paragon ${P.lv}!`, 'sys-loot');
        if (!this._dp && !S.endingPending && (P.lv === 1 || P.lv % 5 === 0)) {
          card(this, `<div class="k">${P.lv === 1 ? 'PARAGON UNLOCKED' : 'PARAGON MILESTONE'}</div><div class="big">✨</div><div class="h">Paragon ${P.lv}</div>
            <div class="s">${P.lv === 1 ? 'Every Paragon level gives a point for Power, Vitality, Precision or Swiftness. There is no limit!' : 'Your legend keeps growing.'}</div>
            <div class="nx">${this.paragonUnspent()} point${this.paragonUnspent() === 1 ? '' : 's'} to spend</div>`, 8000, 'paragon');
        } else if (this.showLootToast) this.showLootToast(`✨ Paragon ${P.lv}! +1 point (${this.paragonUnspent()} to spend in the Journey)`);
        if (this.saveMMOState) this.saveMMOState();
      }
    },

    // ---------------------------------------------------------------------------------------------
    // rested XP
    // ---------------------------------------------------------------------------------------------
    saveMMOState() {
      if (this.mmoState && this._restReady) this.mmoState.lastSeen = Date.now();
      return orig.saveMMOState.apply(this, arguments);
    },

    restOnReturn() {
      const S = this.mmoState, p = this.player;
      const now = Date.now(), last = S.lastSeen || 0;
      this._restReady = true;
      if (!last) { S.lastSeen = now; return; }
      const hours = (now - last) / 3600000;
      if (hours < 1) return;
      const need = lvNeed(this);
      const before = S.rested || 0;
      S.rested = Math.min(need * 1.5, before + hours * 0.08 * need);
      const gained = Math.round(S.rested - before);
      if (gained <= 0) return;
      S.lastSeen = now;
      if (orig.saveMMOState) orig.saveMMOState.call(this);
      const away = hours >= 48 ? `${Math.floor(hours / 24)} days` : `${Math.floor(hours)} hour${Math.floor(hours) === 1 ? '' : 's'}`;
      this._restCard = { away, xp: Math.round(S.rested), pct: Math.round(S.rested / need * 100), lv: p.level >= CAP ? 'Paragon level' : 'level' };
    },

    showRestCard() {
      const R = this._restCard; this._restCard = null; if (!R) return;
      card(this, `<div class="k">WELCOME BACK · RESTED</div><div class="big">🌙</div><div class="h">Double XP waiting!</div>
        <div class="s">You were away ${esc(R.away)}. Your next <b>${fmtN(R.xp)} XP</b> from monsters is doubled (${R.pct}% of a ${R.lv}).</div>
        <div class="nx">The light-blue part of the XP bar is your rested bonus</div>`, 8000);
    },

    // ---------------------------------------------------------------------------------------------
    // HUD: XP bar shows Paragon progress at the cap, and the rested pool
    // ---------------------------------------------------------------------------------------------
    updateHUDAndMinimap() {
      const r = orig.updateHUDAndMinimap.apply(this, arguments);
      const p = this.player, S = this.mmoState; if (!p || !S) return r;
      const bar = document.getElementById('mmo-xpbar'), xf = document.getElementById('mmo-xp-fill'), xt = document.getElementById('mmo-xp-text');
      if (!bar) return r;
      let rf = document.getElementById('cr-rest-fill');
      if (!rf) { rf = document.createElement('div'); rf.id = 'cr-rest-fill'; if (xf && xf.parentNode === bar) bar.insertBefore(rf, xf.nextSibling); else bar.appendChild(rf); }
      const need = lvNeed(this);
      const cur = p.level >= CAP ? this.paragonState().xp : p.xp;
      const pct = Math.min(100, cur / need * 100);
      const restPct = Math.min(100 - pct, ((S.rested || 0) / need) * 100);
      rf.style.left = pct + '%'; rf.style.width = Math.max(0, restPct) + '%';
      if (p.level >= CAP) {
        const P = this.paragonState(), un = this.paragonUnspent();
        if (xf) xf.style.width = pct + '%';
        if (P.lv > 0 || un > 0) this.paragonBadge(P.lv, un);
        if (xt) xt.textContent = `Paragon ${P.lv} • ${fmtN(P.xp)} / ${fmtN(need)} XP${un > 0 ? `  ·  ✨ ${un} point${un === 1 ? '' : 's'} to spend` : ''}${S.rested > 0 ? '  ·  🌙 Rested ×2' : ''}`;
      } else if (xt && S.rested > 0 && xt.textContent.indexOf('Rested') < 0) xt.textContent += '  ·  🌙 Rested ×2';
      return r;
    },

    // "✦ PARAGON 20" under the hero's name (tap: the Paragon tab), plus a violet level chip on the portrait
    paragonBadge(lv, un) {
      const key = lv + ':' + un;
      if (this._parBadgeKey === key && document.getElementById('cr-parb')) return;
      // the classic HUD card (phones): a violet chip under "Lv. 50"
      const lvEl = document.getElementById('hud-hero-lvl');
      if (lvEl && lvEl.parentNode) {
        let c = document.getElementById('cr-parb2');
        if (!c) {
          c = document.createElement('div'); c.id = 'cr-parb2';
          c.addEventListener('click', (e) => { e.stopPropagation(); if (this.openJourney) this.openJourney('paragon'); });
          const line = lvEl.parentNode;                                    // its own line under "Lv. 50"
          line.parentNode.insertBefore(c, line.nextSibling);
        }
        c.innerHTML = `✦ Paragon ${lv}${un > 0 ? `<span class="pts">+${un}</span>` : ''}`;
      }
      this._parBadgeKey = key;
      const id = document.getElementById('ui-ident'); if (!id) return;
      let b = document.getElementById('cr-parb');
      if (!b) {
        b = document.createElement('div'); b.id = 'cr-parb'; b.title = 'Paragon: open the Journey to spend points';
        b.addEventListener('click', (e) => { e.stopPropagation(); if (this.openJourney) this.openJourney('paragon'); });
        const sub = id.querySelector('.sub');
        if (sub && sub.nextSibling) id.insertBefore(b, sub.nextSibling); else id.appendChild(b);
      }
      this._parBadgeKey = key;
      b.innerHTML = `✦ PARAGON ${lv}${un > 0 ? ` <span class="pts">+${un}</span>` : ''}`;
      const av = document.getElementById('ui-avatar'); if (av) av.classList.add('cr-par');
    },

    // ---------------------------------------------------------------------------------------------
    // Journey: Paragon tab
    // ---------------------------------------------------------------------------------------------
    renderJourney() {
      const j = document.getElementById('cr-journey');
      if (j && !j.querySelector('[data-tab="paragon"]')) {
        const t = document.createElement('button'); t.className = 'tab'; t.dataset.tab = 'paragon'; t.textContent = 'Paragon';
        j.querySelector('.tabs').appendChild(t);
        j.addEventListener('click', (e) => { const b = e.target.closest('[data-pp]'); if (b) { e.stopPropagation(); this.paragonAdd(b.dataset.pp); } });
      }
      if (this._jTab !== 'paragon') return orig.renderJourney.apply(this, arguments);
      this.audio?.prepareMastery?.();
      j.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === 'paragon'));
      const body = j.querySelector('.body'), p = this.player;
      if (p.level < CAP) {
        body.innerHTML = `<div class="pg-lock">✨ <b>Paragon unlocks at level ${CAP}</b><br>After that, your XP keeps going into Paragon levels with no limit.<br>Every Paragon level gives a point for Power, Vitality, Precision or Swiftness.<br><br>You are level ${p.level}: ${CAP - p.level} to go!</div>`;
        return;
      }
      const P = this.paragonState(), un = this.paragonUnspent(), need = pNeed(P.lv);
      body.innerHTML = `<div class="pg-top"><div class="pg-lv">${P.lv}<small>PARAGON</small></div><div class="pg-bar">
          <div style="font-size:11.5px;color:#a9a3b8">${fmtN(P.xp)} / ${fmtN(need)} XP to Paragon ${P.lv + 1}</div><div class="b"><i style="width:${Math.min(100, P.xp / need * 100)}%"></i></div>
          <div class="pg-pts">${un > 0 ? `✨ ${un} point${un === 1 ? '' : 's'} to spend` : 'All points spent. Keep hunting for more!'}</div></div></div>` +
        STATS.map((s) => {
          const n = P.pts[s.id] || 0, full = s.max && n >= s.max;
          return `<div class="pg-row"><span class="i">${s.icon}</span><span class="t"><b>${s.name}</b><span>${s.desc(Math.max(1, n))}${n ? '' : ' per point'}${s.max ? ` · max ${s.max}` : ''}</span></span>
            <span class="n">${n}</span><button class="pg-add ${un <= 0 || full ? 'off' : ''}" data-pp="${s.id}">+</button></div>`;
        }).join('');
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      try {
        const S = this.mmoState, p = this.player;
        if (!S || !p || !this.isInWorld) return;
        const guest = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
        if (guest) return;
        if (this._restFor !== S) { this._restFor = S; this._restReady = false; this.restOnReturn(); this.recalcPlayerStats(false); }
        if (this._restCard) {
          this._restWait = (this._restWait || 0) + dt;
          if (this._restWait > 5 && !this.cutsceneActive && !this.isAnyModalOpen && !document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card')) { this._restWait = 0; this.showRestCard(); }
        }
        // phones at the cap: the reward pill points at unspent Paragon points
        if (p.level >= CAP) {
          const el = document.getElementById('cr-trk-pill'), un = this.paragonUnspent();
          const busy = !!document.querySelector('#cr-chest.on');
          if (el && un > 0 && !busy) {
            document.body.classList.add('cr-trk-ok');
            el.querySelector('.ic').textContent = '✨';
            el.querySelector('.tx').textContent = `${un} Paragon point${un === 1 ? '' : 's'}`;
            el.querySelector('.sm').textContent = 'Tap to spend';
            this._pillTab = 'paragon';
          } else this._pillTab = null;
        }
      } catch (e) { if (!this._pgErr) { this._pgErr = true; console.warn('[paragon]', e); } }
    }
  });

  const st = document.createElement('style'); st.id = 'cr-paragon-css'; st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);
  window.CR_PARAGON = { STATS, pNeed };
})();
