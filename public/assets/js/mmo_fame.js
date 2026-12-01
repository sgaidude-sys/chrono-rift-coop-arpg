/* =============================================================================
 * Chrono-Rift — Hall of Fame (a tab in the Journey panel)
 *
 *  Three boards from the free Cloudflare service (cloud/signal/src/fame.js):
 *   • Top heroes now (level, then Paragon)
 *   • Fastest to Level 50, by play time: the first heroes to get there stay for good
 *   • This week: most levels gained since Monday (resets weekly, so new heroes can win it)
 *  plus the player's own place ("You: #143 · 6 levels to the top 100").
 *
 *  Each hero gets a random id (mmoState.fame.id) and counts its own play time (mmoState.fame.play).
 *  The name shown is the CrazyGames username when the player is signed in there, otherwise the
 *  hero's name (filtered again on the server). Nothing is sent with ?notrack in the URL.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const BASE = () => ((window.CR_NET && CR_NET.SIGNAL_URL) || 'https://chrono-rift-signal.sgaidude.workers.dev').replace(/\/$/, '');
  const NOSEND = /[?&]notrack\b/.test(location.search);
  const CAP = 50;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CLS = { vanguard: ['Vanguard', '🛡'], ranger: ['Ranger', '🏹'], arcanist: ['Arcanist', '🔮'], berserker: ['Berserker', '🪓'] };
  const hms = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; };
  const rid = () => { const a = new Uint32Array(3); try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 3; i++) a[i] = Math.random() * 4294967295; } return Array.from(a, (n) => n.toString(36)).join('').slice(0, 20); };

  const CSS = `
  #cr-journey .hf-sub { display: flex; gap: 6px; margin: 2px 0 10px; flex-wrap: wrap; }
  #cr-journey .hf-sub button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #cfc6e4;
    border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.04); }
  #cr-journey .hf-sub button.on { color: #1a1406; background: linear-gradient(180deg,#ffe7a3,#ffd56b); border-color: #ffd56b; }
  #cr-journey .hf-me { padding: 9px 12px; border-radius: 11px; margin-bottom: 10px; background: rgba(255,213,107,.1); border: 1px solid rgba(255,213,107,.45); font-size: 13px; }
  #cr-journey .hf-me b { color: #ffd56b; }
  #cr-journey .hf-row { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 9px; font-size: 13px; }
  #cr-journey .hf-row:nth-child(odd) { background: rgba(255,255,255,.035); }
  #cr-journey .hf-row .r { width: 26px; text-align: right; font: 900 14px 'Plus Jakarta Sans', Inter, sans-serif; color: #a9a3b8; }
  #cr-journey .hf-row.g1 .r { color: #ffd56b; } #cr-journey .hf-row.g2 .r { color: #d8dee8; } #cr-journey .hf-row.g3 .r { color: #e0a36b; }
  #cr-journey .hf-row .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 800; }
  #cr-journey .hf-row .n small { font-weight: 600; color: #a9a3b8; margin-left: 6px; }
  #cr-journey .hf-row .v { font: 800 13px 'Plus Jakarta Sans', Inter, sans-serif; color: #ffd56b; white-space: nowrap; }
  #cr-journey .hf-empty { padding: 16px; text-align: center; color: #a9a3b8; font-size: 13px; line-height: 1.5; }
  #cr-journey .hf-row.me { background: rgba(255,213,107,.16) !important; outline: 1px solid rgba(255,213,107,.55); }
  #cr-journey .hf-pod { display: flex; align-items: flex-end; justify-content: center; gap: 8px; margin: 4px 0 12px; }
  #cr-journey .hf-pod > div { flex: 1; max-width: 140px; text-align: center; border-radius: 12px 12px 6px 6px; padding: 8px 6px 9px; min-width: 0;
    background: linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.02)); border: 1px solid rgba(255,255,255,.16); }
  #cr-journey .hf-pod .p1 { padding-top: 14px; padding-bottom: 20px; border-color: #ffd56b; background: linear-gradient(180deg, rgba(255,213,107,.28), rgba(255,213,107,.05)); box-shadow: 0 0 22px rgba(255,213,107,.25); }
  #cr-journey .hf-pod .p2 { border-color: #d8dee8; } #cr-journey .hf-pod .p3 { border-color: #e0a36b; }
  #cr-journey .hf-pod .md { font-size: 26px; line-height: 1; } #cr-journey .hf-pod .p1 .md { font-size: 34px; }
  #cr-journey .hf-pod .nm { font-weight: 900; font-size: 13px; margin-top: 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #cr-journey .hf-pod .lv { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #ffd56b; margin-top: 2px; }
  #cr-journey .hf-pod .cl { font-size: 11px; color: #a9a3b8; }
  #cr-journey .hf-chase { font-size: 12px; color: #e9e4d8; margin-top: 3px; }

  /* always-on HUD button: your place, and who to catch next */
  #cr-fame-pill { position: fixed; z-index: 15; display: none; align-items: center; gap: 7px; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation;
    left: 50%; transform: translateX(-50%); top: calc(8px + env(safe-area-inset-top)); padding: 5px 13px 5px 8px; border-radius: 999px; max-width: min(64vw, 300px);
    color: #F5F2EB; font: 800 12px/1.15 'Plus Jakarta Sans', Inter, sans-serif; background: linear-gradient(180deg, rgba(40,30,8,.9), rgba(16,13,6,.9));
    border: 1.5px solid #ffd56b; box-shadow: 0 0 14px rgba(255,213,107,.35), 0 3px 12px rgba(0,0,0,.45); }
  #cr-fame-pill .ic { font-size: 20px; line-height: 1; filter: drop-shadow(0 0 6px rgba(255,213,107,.7)); }
  #cr-fame-pill .rk { color: #ffd56b; font-size: 15px; font-weight: 900; }
  #cr-fame-pill .sm { display: block; font: 700 10px 'Plus Jakarta Sans', Inter, sans-serif; color: #e6d6a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #cr-fame-pill.top1 { background: linear-gradient(180deg, #ffe7a3, #d9a93a); color: #1a1406; }
  #cr-fame-pill.top1 .rk, #cr-fame-pill.top1 .sm { color: #1a1406; }
  #cr-fame-pill.pulse { animation: crFamePulse 1.1s ease 3; }
  @keyframes crFamePulse { 0%,100% { box-shadow: 0 0 14px rgba(255,213,107,.35), 0 3px 12px rgba(0,0,0,.45); } 50% { box-shadow: 0 0 34px rgba(255,213,107,.95), 0 3px 12px rgba(0,0,0,.45); } }
  body.cr-fame-ok #cr-fame-pill { display: inline-flex; }
  body.cr-prologue #cr-fame-pill, body.cr-lyra-call #cr-fame-pill, body.cr-acct-on #cr-fame-pill, body.cr-title-on #cr-fame-pill, body.hs-open #cr-fame-pill,
  body.epic-cine #cr-fame-pill, body.menu-open #cr-fame-pill, body.cr-op-clean #cr-fame-pill { display: none !important; }

  /* rank-up banner */
  #cr-fame-up { position: fixed; left: 50%; top: calc(18% + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 47; pointer-events: none; text-align: center;
    padding: 14px 26px 16px; border-radius: 18px; width: max-content; max-width: 90vw; color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    background: radial-gradient(ellipse at 50% 0%, rgba(255,213,107,.35), rgba(16,12,4,.94) 70%); border: 2px solid #ffd56b; box-shadow: 0 0 40px rgba(255,213,107,.45);
    animation: crFameIn .5s cubic-bezier(.2,1.6,.4,1); }
  #cr-fame-up .t { font: 900 13px 'Cinzel', serif; letter-spacing: .2em; color: #ffd56b; }
  #cr-fame-up .r { font: 900 40px/1.1 'Cinzel', serif; color: #fff4cf; text-shadow: 0 0 18px rgba(255,213,107,.8); margin: 4px 0; }
  #cr-fame-up .s { font-size: 13px; font-weight: 700; color: #e9e4d8; }
  #cr-fame-up.lost { border-color: #ff7a6b; box-shadow: 0 0 40px rgba(255,122,107,.45); background: radial-gradient(ellipse at 50% 0%, rgba(255,122,107,.3), rgba(16,8,6,.94) 70%); }
  #cr-fame-up.lost .t { color: #ff9d8f; }
  @keyframes crFameIn { 0% { opacity: 0; transform: translateX(-50%) scale(.6); } 100% { opacity: 1; transform: translateX(-50%) scale(1); } }`;

  const orig = {};
  ['renderJourney', 'gainXP', 'updateMMOWorld'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    fameState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.fame) {
        // heroes from before the Hall of Fame: an estimate of their play time so far (2 min a level),
        // so they aren't flagged; they can't enter "fastest to 50" unless they reach 50 from here
        const L = this.player.level || 1;
        S.fame = { id: rid(), play: L > 1 ? (L - 1) * 120 : 0 };
      }
      return S.fame;
    },

    async fameName() {
      try {
        const sdk = window.CrazyGames && CrazyGames.SDK;
        if (sdk && sdk.user && sdk.user.isUserAccountAvailable) {
          const u = await sdk.user.getUser();
          if (u && u.username) return String(u.username);
        }
      } catch (e) { /* not signed in on CrazyGames */ }
      return this.player.name || '';
    },

    async famePost() {
      if (NOSEND || !this.isInWorld || !window.fetch) return;
      if (window.CR_ACCOUNT && CR_ACCOUNT.playing && (CR_ACCOUNT.playing.prologue || CR_ACCOUNT.playing.fresh)) return;
      const F = this.fameState(); if (!F) return;
      const P = this.mmoState.paragon || {};
      const body = { id: F.id, name: await this.fameName(), cls: this.player.classId, lvl: this.player.level || 1, par: P.lv || 0, play: Math.round(F.play), host: location.hostname };
      try { await fetch(BASE() + '/fame', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' }, mode: 'cors', keepalive: true }); } catch (e) { /* offline */ }
    },

    async fameLoad() {
      const F = this.fameState();
      try {
        const r = await fetch(BASE() + '/fame?id=' + encodeURIComponent(F ? F.id : ''), { mode: 'cors' });
        const D = await r.json();
        this._fame = D; this._fameAt = Date.now();
        this.fameRankChange(D);
      } catch (e) { if (!this._fame || this._fame.err) this._fame = { err: true }; }
      this.fameHud();
      if (this._jTab === 'fame') this.renderJourney();
    },

    // ---- the always-visible button (top centre) ----
    fameHud() {
      if (!document.getElementById('cr-fame-css')) { const st = document.createElement('style'); st.id = 'cr-fame-css'; st.textContent = CSS; document.head.appendChild(st); }
      let b = document.getElementById('cr-fame-pill');
      if (!b) {
        b = document.createElement('div'); b.id = 'cr-fame-pill'; b.title = 'Hall of Fame';
        b.innerHTML = '<span class="ic">🏆</span><span><span class="tx"></span><span class="sm"></span></span>';
        ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
        b.addEventListener('click', () => { if (this.closeModals) this.closeModals(); this._fameBoard = 'top'; if (this.openJourney) this.openJourney('fame'); });
        document.body.appendChild(b);
      }
      const D = this._fame || {}, me = D.me, lead = D.top && D.top[0];
      let tx, sm;
      if (me && me.rank === 1) { tx = '<span class="rk">👑 #1</span> Hall of Fame'; sm = 'You are the top hero. Hold on to it!'; }
      else if (me) {
        tx = `<span class="rk">#${me.rank}</span> Hall of Fame`;
        sm = me.next ? (me.next.gap > 0 ? `${me.next.gap} level${me.next.gap === 1 ? '' : 's'} to catch ${esc(me.next.name)}` : `Level up to pass ${esc(me.next.name)}`)
          : (lead ? `#1 is ${esc(lead.name)}` : 'Race to #1');
      } else { tx = 'Hall of Fame'; sm = lead ? `#1: ${esc(lead.name)} · Lv ${lead.lvl}` : 'Race to #1!'; }
      b.querySelector('.tx').innerHTML = tx; b.querySelector('.sm').innerHTML = sm;
      b.classList.toggle('top1', !!(me && me.rank === 1));
    },

    // climbed, reached #1, or lost #1: a big banner
    fameRankChange(D) {
      const me = D && D.me; if (!me) return;
      const F = this.fameState(), prev = this._fameRank;
      this._fameRank = me.rank;
      if (F && (!F.best || me.rank < F.best)) F.best = me.rank;
      if (!prev || prev === me.rank) return;
      if (me.rank < prev) {
        if (me.rank === 1) this.fameBanner('NEW CHAMPION', '👑 #1', 'You are the top hero in the Hall of Fame!');
        else this.fameBanner('RANK UP', `#${prev} → #${me.rank}`, me.next ? `Next: catch ${esc(me.next.name)}${me.next.gap > 0 ? ` (${me.next.gap} level${me.next.gap === 1 ? '' : 's'})` : ''}` : 'Keep climbing!');
      } else if (prev === 1) {
        const lead = D.top && D.top[0];
        this.fameBanner('YOU LOST #1', `#1 → #${me.rank}`, `${lead ? esc(lead.name) + ' took the crown.' : 'Someone passed you.'} Take it back!`, true);
      }
    },

    fameBanner(t, r, s, lost) {
      if (this._op || this.cutsceneActive) return;
      document.querySelectorAll('#cr-fame-up').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-fame-up'; if (lost) c.className = 'lost';
      c.innerHTML = `<div class="t">🏆 ${t}</div><div class="r">${r}</div><div class="s">${s}</div>`;
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 4200);
      const b = document.getElementById('cr-fame-pill');
      if (b) { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); }
      if (this.haptic) this.haptic([20, 40, 30]);
      try { if (this.audio && this.audio.playUI) this.audio.playUI('open'); } catch (e) { /* audio */ }
    },

    renderJourney() {
      const j = document.getElementById('cr-journey');
      if (j && !j.querySelector('[data-tab="fame"]')) {
        if (!document.getElementById('cr-fame-css')) { const st = document.createElement('style'); st.id = 'cr-fame-css'; st.textContent = CSS; document.head.appendChild(st); }
        const t = document.createElement('button'); t.className = 'tab'; t.dataset.tab = 'fame'; t.textContent = '🏆 Hall of Fame';
        j.querySelector('.tabs').appendChild(t);
        j.addEventListener('click', (e) => { const b = e.target.closest('[data-hf]'); if (b) { e.stopPropagation(); this._fameBoard = b.dataset.hf; this.renderJourney(); } });
      }
      if (this._jTab !== 'fame') return orig.renderJourney.apply(this, arguments);
      // let the other tabs set themselves up (Paragon adds its button there), then draw this one
      this._jTab = 'sets'; try { orig.renderJourney.apply(this, arguments); } finally { this._jTab = 'fame'; }
      j.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === 'fame'));
      const body = j.querySelector('.body');
      if (!this._fame || Date.now() - (this._fameAt || 0) > 60000) {
        if (!this._fameBusy) { this._fameBusy = true; this.famePost().finally(() => this.fameLoad().finally(() => { this._fameBusy = false; })); }
        if (!this._fame) { body.innerHTML = '<div class="hf-empty">Loading the Hall of Fame…</div>'; return; }
      }
      const D = this._fame, tab = this._fameBoard || 'top';
      if (D.err) { body.innerHTML = '<div class="hf-empty">The Hall of Fame can\'t be reached right now. Try again in a moment.</div>'; return; }
      const sub = [['top', 'Top heroes'], ['fast', 'Fastest to 50'], ['week', 'This week']].map(([k, l]) => `<button data-hf="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
      const me = D.me;
      const chase = me ? (me.rank === 1 ? '👑 You are #1. Every level keeps the crown.' : me.next ? `Next: <b>${esc(me.next.name)}</b>, ${me.next.gap > 0 ? `${me.next.gap} level${me.next.gap === 1 ? '' : 's'} ahead` : 'level up once to pass them'}` : '') : '';
      const meLine = me ? `<div class="hf-me">You: <b>#${me.rank}</b> · ${esc(me.name)} · Level ${me.lvl}${me.par ? ` · Paragon ${me.par}` : ''}${me.rank > 100 && me.toTop100 ? ` · <b>${me.toTop100}</b> level${me.toTop100 === 1 ? '' : 's'} to the top 100` : ''}${chase ? `<div class="hf-chase">${chase}</div>` : ''}</div>`
        : `<div class="hf-me">Play for a minute or level up to join the Hall of Fame. Can you reach <b>#1</b>?</div>`;
      const isMe = (r) => me && r.name === me.name && (r.lvl == null || r.lvl === me.lvl);
      const rows = (list, val, from) => (list && list.length > (from || 0) ? list.slice(from || 0).map((r, k) => { const i = k + (from || 0); return `<div class="hf-row g${i + 1}${isMe(r) ? ' me' : ''}"><span class="r">${i + 1}</span><span class="n">${esc(r.name)}<small>${(CLS[r.cls] || CLS.vanguard)[0]}</small></span><span class="v">${val(r)}</span></div>`; }).join('') : '');
      const podium = (list, val) => {
        const cell = (r, i) => r ? `<div class="p${i + 1}"><div class="md">${['👑', '🥈', '🥉'][i]}</div><div class="nm">${esc(r.name)}</div><div class="cl">${(CLS[r.cls] || CLS.vanguard)[0]}</div><div class="lv">${val(r)}</div></div>` : '<div style="visibility:hidden"></div>';
        return `<div class="hf-pod">${cell(list[1], 1)}${cell(list[0], 0)}${cell(list[2], 2)}</div>`;
      };
      let list = '';
      const lv = (r) => `Lv ${r.lvl}${r.par ? ` · P${r.par}` : ''}`;
      if (tab === 'top') list = D.top && D.top.length ? podium(D.top, lv) + rows(D.top, lv, 3) : '<div class="hf-empty">No heroes yet. Be the first, and be #1!</div>';
      else if (tab === 'fast') list = rows(D.fast, (r) => hms(r.t50)) || `<div class="hf-empty">Nobody has reached Level ${CAP} yet.<br>The first heroes to get there are remembered here for good, fastest first (time played).</div>`;
      else list = rows(D.week, (r) => `+${r.gain} level${r.gain === 1 ? '' : 's'}`) || '<div class="hf-empty">No levels gained yet this week. Resets every Monday.</div>';
      const note = tab === 'fast' ? 'Ranked by time played, not days. Heroes stay here for good.' : tab === 'week' ? 'Levels and Paragon levels gained since Monday. Resets weekly.' : 'Level, then Paragon level.';
      body.innerHTML = `<div class="hf-sub">${sub}</div>${meLine}<div>${list}</div><div class="tip" style="margin-top:8px">${note}</div>`;
    },

    gainXP() {
      const L0 = this.player.level, P0 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      const r = orig.gainXP.apply(this, arguments);
      const P1 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      if (this.player.level > L0 || P1 > P0) {
        this.famePost().then(() => { this._fameAt = 0; return this.fameLoad(); });
        // every 5 levels: where the hero stands now
        if (this.player.level > L0 && this.player.level % 5 === 0 && this.player.level >= 5) setTimeout(() => this.fameToast(), 6000);
      }
      return r;
    },

    async fameToast() {
      await this.fameLoad();
      const me = this._fame && this._fame.me; if (!me || !this.showLootToast) return;
      this.showLootToast(`🏆 Hall of Fame: you're #${me.rank}! Open the Journey to see the top heroes`);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this.isInWorld || document.visibilityState !== 'visible') return;
      const F = this.fameState(); if (!F) return;
      F.play += Math.min(dt, 0.5);
      // register once per session after a minute in the world (heroes that don't level today still show)
      this._fameReg = (this._fameReg || 0) + dt;
      if (this._fameReg > 60 && !this._fameRegDone) { this._fameRegDone = true; this.famePost().then(() => this.fameLoad()); }
      // the HUD button: shown once the first fight is over, refreshed every 3 minutes (someone may have passed you)
      const st = this.mmoState.opening, ok = !this._op && !(st && st.stage < 3 && (this.player.level || 1) <= 1);
      document.body.classList.toggle('cr-fame-ok', ok);
      if (ok && !this._fameHudInit) { this._fameHudInit = true; this.fameHud(); this._fameNext = 4; }
      // objective / zone banners share the top centre: sit just below whichever is showing
      this._famePos = (this._famePos || 0) - dt;
      const pill = ok && document.getElementById('cr-fame-pill');
      if (pill && this._famePos <= 0) {
        this._famePos = 0.25;
        let y = 0;
        ['cr-op-banner', 'center-banner'].forEach((id) => {
          const e = document.getElementById(id); if (!e) return;
          const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05 || !e.innerText.trim()) return;
          const r = e.getBoundingClientRect(); if (r.height && r.top < 60) y = Math.max(y, r.bottom);
        });
        const top = y ? `${Math.round(y + 6)}px` : '';
        if (pill.style.top !== top) pill.style.top = top;
      }
      this._fameNext = (this._fameNext == null ? 4 : this._fameNext) - dt;
      if (ok && this._fameNext <= 0 && !this._fameBusy) { this._fameNext = 180; this._fameBusy = true; this.fameLoad().finally(() => { this._fameBusy = false; }); }
    }
  });
})();
