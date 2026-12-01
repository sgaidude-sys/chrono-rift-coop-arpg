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
  /* ---- Hall of Fame: carved stone, gold leaf ---- */
  #cr-journey .hf-wrap { position: relative; margin: -4px -4px 0; padding: 4px 4px 2px; border-radius: 12px;
    background: radial-gradient(ellipse at 50% -10%, rgba(232,194,106,.20), transparent 60%), linear-gradient(180deg, #17120b, #0d0b08 70%); }
  #cr-journey .hf-head { text-align: center; padding: 10px 0 4px; }
  #cr-journey .hf-head .ttl { display: flex; align-items: center; justify-content: center; gap: 10px; }
  #cr-journey .hf-head h4 { margin: 0; font: 900 25px/1 'Cinzel', serif; letter-spacing: .14em; text-transform: uppercase;
    background: linear-gradient(180deg, #fff3c4 0%, #f0c968 45%, #a8772a 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 2px 0 rgba(0,0,0,.85)) drop-shadow(0 0 14px rgba(232,194,106,.35)); }
  #cr-journey .hf-head .lau { width: 34px; height: 40px; flex: none; }
  #cr-journey .hf-head .lau.r { transform: scaleX(-1); }
  #cr-journey .hf-head .sub { font: italic 600 12px 'Cinzel', serif; letter-spacing: .08em; color: #b7a37a; margin-top: 5px; }
  #cr-journey .hf-rule { height: 1px; margin: 9px 18px; background: linear-gradient(90deg, transparent, #a8772a 20%, #f0c968 50%, #a8772a 80%, transparent); position: relative; }
  #cr-journey .hf-rule::after { content: ''; position: absolute; left: 50%; top: -3px; width: 7px; height: 7px; transform: translateX(-50%) rotate(45deg); background: #f0c968; box-shadow: 0 0 8px rgba(240,201,104,.7); }

  #cr-journey .hf-sub { display: flex; justify-content: center; gap: 4px; margin: 0 0 10px; flex-wrap: wrap; }
  #cr-journey .hf-sub button { all: unset; cursor: pointer; padding: 6px 12px 7px; font: 700 12px 'Cinzel', serif; letter-spacing: .1em; text-transform: uppercase; color: #9c8c6c;
    border-bottom: 2px solid transparent; }
  #cr-journey .hf-sub button:hover { color: #e8d5a3; }
  #cr-journey .hf-sub button.on { color: #f6dc8f; border-bottom-color: #e8c26a; text-shadow: 0 0 10px rgba(232,194,106,.55); }

  #cr-journey .hf-me { position: relative; padding: 9px 14px; margin: 0 2px 12px; font-size: 13px; color: #e9dfc6;
    background: linear-gradient(180deg, rgba(64,46,18,.55), rgba(30,22,10,.55)); border: 1px solid #8a6427; box-shadow: inset 0 0 0 3px rgba(13,11,8,.9), inset 0 0 0 4px rgba(232,194,106,.35); }
  #cr-journey .hf-me b { color: #f6dc8f; font-family: 'Cinzel', serif; }
  #cr-journey .hf-chase { font-size: 12px; color: #cdbf9c; margin-top: 3px; font-style: italic; }

  /* the three plinths */
  #cr-journey .hf-pod { display: flex; align-items: flex-end; justify-content: center; gap: 6px; margin: 6px 0 4px; padding: 0 4px; }
  #cr-journey .hf-pl { flex: 1; max-width: 150px; min-width: 0; text-align: center; }
  #cr-journey .hf-pl .crest { width: 46px; height: 54px; display: block; margin: 0 auto -2px; filter: drop-shadow(0 4px 6px rgba(0,0,0,.6)); }
  #cr-journey .hf-pl.p1 .crest { width: 60px; height: 70px; filter: drop-shadow(0 0 14px rgba(240,201,104,.55)) drop-shadow(0 4px 6px rgba(0,0,0,.6)); }
  #cr-journey .hf-pl .nm { font: 700 13px 'Cinzel', serif; color: #f3ead2; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2px; }
  #cr-journey .hf-pl.p1 .nm { font-size: 15px; color: #fff1c2; text-shadow: 0 0 10px rgba(240,201,104,.5); }
  #cr-journey .hf-pl .cl { font: 600 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #8f8166; }
  #cr-journey .hf-pl .stone { margin-top: 6px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px;
    background: linear-gradient(180deg, #4a4339 0%, #2f2a23 55%, #221e19 100%); border-top: 2px solid var(--m); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), inset 0 -10px 18px rgba(0,0,0,.45), 0 6px 14px rgba(0,0,0,.5);
    clip-path: polygon(6% 0, 94% 0, 100% 100%, 0 100%); }
  #cr-journey .hf-pl.p1 .stone { height: 74px; } #cr-journey .hf-pl.p2 .stone { height: 54px; } #cr-journey .hf-pl.p3 .stone { height: 40px; }
  #cr-journey .hf-pl .num { font: 900 22px/1 'Cinzel', serif; color: rgba(0,0,0,.55); text-shadow: 0 1px 0 rgba(255,255,255,.14); }
  #cr-journey .hf-pl.p1 .num { font-size: 30px; }
  #cr-journey .hf-pl .val { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: var(--m); letter-spacing: .04em; }
  #cr-journey .hf-pl.p1 { --m: #f0c968; } #cr-journey .hf-pl.p2 { --m: #cfd6e0; } #cr-journey .hf-pl.p3 { --m: #d08c52; }
  #cr-journey .hf-pod-base { height: 6px; margin: 0 2px 12px; background: linear-gradient(180deg, #3a342c, #1a1713); box-shadow: 0 4px 10px rgba(0,0,0,.5); }

  /* the ledger */
  #cr-journey .hf-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; font-size: 13px; border-bottom: 1px solid rgba(168,119,42,.22); }
  #cr-journey .hf-row .r { width: 30px; text-align: center; font: 700 14px 'Cinzel', serif; color: #8f8166; }
  #cr-journey .hf-row.g1 .r { color: #f0c968; } #cr-journey .hf-row.g2 .r { color: #cfd6e0; } #cr-journey .hf-row.g3 .r { color: #d08c52; }
  #cr-journey .hf-row .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 13px 'Cinzel', serif; color: #efe6cf; }
  #cr-journey .hf-row .n small { font: 600 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #8f8166; margin-left: 8px; }
  #cr-journey .hf-row .v { font: 800 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #e8c26a; white-space: nowrap; }
  #cr-journey .hf-row.me { background: linear-gradient(90deg, rgba(232,194,106,.22), rgba(232,194,106,.04)); box-shadow: inset 3px 0 0 #f0c968; }
  #cr-journey .hf-empty { padding: 18px 12px; text-align: center; color: #b7a37a; font: italic 600 13px/1.6 'Cinzel', serif; }
  #cr-journey .hf-t { font: 700 10.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; color: #e8c26a; margin-left: 7px; font-style: normal; }
  #cr-journey .hf-pl .hf-t { display: block; margin: 1px 0 0; }
  #cr-journey .hf-foot { text-align: center; font: italic 600 11px 'Cinzel', serif; color: #8f8166; margin: 10px 0 2px; letter-spacing: .04em; }
  #cr-journey .hf-hide { all: unset; cursor: pointer; display: block; width: max-content; margin: 8px auto 4px; padding: 5px 12px; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; color: #8f8166; border-bottom: 1px dotted rgba(143,129,102,.6); }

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
  #cr-fame-pill { transition: padding .25s ease, opacity .25s ease; }
  #cr-fame-pill.mini { padding: 3px 9px 3px 6px; gap: 4px; opacity: .82; border-width: 1px; box-shadow: 0 2px 8px rgba(0,0,0,.4); }
  #cr-fame-pill.mini .lb, #cr-fame-pill.mini .sm { display: none; }
  #cr-fame-pill.mini .ic { font-size: 15px; }
  #cr-fame-pill.mini .rk { font-size: 13px; }
  body.cr-fame-ok:not(.cr-fame-off) #cr-fame-pill { display: inline-flex; }
  body.cr-prologue #cr-fame-pill, body.cr-lyra-call #cr-fame-pill, body.cr-acct-on #cr-fame-pill, body.cr-title-on #cr-fame-pill, body.hs-open #cr-fame-pill,
  body.epic-cine #cr-fame-pill, body.menu-open #cr-fame-pill, body.cr-asc-on #cr-fame-pill, body.cr-op-clean #cr-fame-pill { display: none !important; }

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

  // gold-leaf laurel branch and rank crests (drawn, not emoji, so they look the same everywhere)
  const LAUREL = '<svg class="lau" viewBox="0 0 34 40" aria-hidden="true"><defs><linearGradient id="hfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#e8c26a"/><stop offset="1" stop-color="#9a6b22"/></linearGradient></defs>' +
    '<path d="M27 38 C14 33 7 22 9 4" fill="none" stroke="url(#hfg)" stroke-width="1.6" stroke-linecap="round"/>' +
    [[9, 6, -30], [8, 12, -20], [9, 18, -10], [11, 24, 5], [15, 29, 20], [20, 33, 35]].map(([x, y, a]) => `<ellipse cx="${x - 4}" cy="${y}" rx="4.2" ry="1.9" transform="rotate(${a} ${x} ${y})" fill="url(#hfg)"/><ellipse cx="${x + 4}" cy="${y - 1}" rx="4.2" ry="1.9" transform="rotate(${-a - 40} ${x} ${y})" fill="url(#hfg)" opacity=".85"/>`).join('') + '</svg>';
  const METAL = [['#fff3c4', '#f0c968', '#8a5e1c'], ['#ffffff', '#cfd6e0', '#6b7482'], ['#ffd6ad', '#d08c52', '#6e3f1c']];
  const crest = (i) => { const [a, b, c] = METAL[i]; const id = 'hfc' + i; return `<svg class="crest" viewBox="0 0 60 70" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>` +
    (i === 0 ? `<path d="M14 14 L19 4 L25 11 L30 2 L35 11 L41 4 L46 14 Z" fill="url(#${id})" stroke="#3a2708" stroke-width="1"/>` : '') +
    `<path d="M30 14 L52 21 L50 42 C48 54 39 62 30 67 C21 62 12 54 10 42 L8 21 Z" fill="url(#${id})" stroke="#2a1c06" stroke-width="1.4"/>` +
    `<path d="M30 19 L47 24.5 L45.5 41.5 C44 51 37 57.5 30 61.5 C23 57.5 16 51 14.5 41.5 L13 24.5 Z" fill="#1a130a" opacity=".82"/>` +
    `<text x="30" y="${i === 0 ? 47 : 47}" text-anchor="middle" font-family="Cinzel, serif" font-weight="900" font-size="${i === 0 ? 19 : 17}" fill="url(#${id})">${['I', 'II', 'III'][i]}</text></svg>`; };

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
        b.classList.add('mini');
        document.body.appendChild(b);
        this.fameExpand(7000);                                             // full size for a moment when it first appears
      }
      const D = this._fame || {}, me = D.me, lead = D.top && D.top[0];
      let tx, sm;
      if (me && me.rank === 1) { tx = '<span class="rk">👑 #1</span><span class="lb"> Hall of Fame</span>'; sm = 'You are the top hero. Hold on to it!'; }
      else if (me) {
        tx = `<span class="rk">#${me.rank}</span><span class="lb"> Hall of Fame</span>`;
        sm = me.next ? (me.next.gap > 0 ? `${me.next.gap} level${me.next.gap === 1 ? '' : 's'} to catch ${esc(me.next.name)}` : `Level up to pass ${esc(me.next.name)}`)
          : (lead ? `#1 is ${esc(lead.name)}` : 'Race to #1');
      } else { tx = '<span class="lb">Hall of Fame</span>'; sm = lead ? `#1: ${esc(lead.name)} · Lv ${lead.lvl}` : 'Race to #1!'; }
      b.querySelector('.tx').innerHTML = tx; b.querySelector('.sm').innerHTML = sm;
      b.classList.toggle('top1', !!(me && me.rank === 1));
    },

    // the button sits as a small "🏆 #6" badge; it opens wide for a few seconds when there's news
    fameExpand(ms) {
      const b = document.getElementById('cr-fame-pill'); if (!b) return;
      b.classList.remove('mini');
      clearTimeout(this._fameMiniT);
      this._fameMiniT = setTimeout(() => b.classList.add('mini'), ms || 6000);
    },

    fameHidden() { try { return localStorage.getItem('cr_fame_hide') === '1'; } catch (e) { return false; } },
    fameSetHidden(on) {
      try { localStorage.setItem('cr_fame_hide', on ? '1' : '0'); } catch (e) { /* private mode */ }
      document.body.classList.toggle('cr-fame-off', !!on);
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
      // another card is up (daily, welcome back, level-up…): just light up the button instead
      const busy = this.isAnyModalOpen || !!document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-journey.on, #cr-bye, #cr-asc');
      if (busy) { const b0 = document.getElementById('cr-fame-pill'); if (b0) { b0.classList.remove('pulse'); void b0.offsetWidth; b0.classList.add('pulse'); this.fameExpand(8000); } return; }
      const c = document.createElement('div'); c.id = 'cr-fame-up'; if (lost) c.className = 'lost';
      c.innerHTML = `<div class="t">🏆 ${t}</div><div class="r">${r}</div><div class="s">${s}</div>`;
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 4200);
      const b = document.getElementById('cr-fame-pill');
      if (b) { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); this.fameExpand(6000); }
      if (this.haptic) this.haptic([20, 40, 30]);
      try { if (this.audio && this.audio.playUI) this.audio.playUI('open'); } catch (e) { /* audio */ }
    },

    renderJourney() {
      const j = document.getElementById('cr-journey');
      if (j && !j.querySelector('[data-tab="fame"]')) {
        if (!document.getElementById('cr-fame-css')) { const st = document.createElement('style'); st.id = 'cr-fame-css'; st.textContent = CSS; document.head.appendChild(st); }
        const t = document.createElement('button'); t.className = 'tab'; t.dataset.tab = 'fame'; t.textContent = '🏆 Hall of Fame';
        j.querySelector('.tabs').appendChild(t);
        j.addEventListener('click', (e) => { const h = e.target.closest('[data-hfhide]'); if (h) { e.stopPropagation(); this.fameSetHidden(h.dataset.hfhide === '1'); this.renderJourney(); return; } });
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
      const sub = [['top', 'Champions'], ['fast', 'First to 50'], ['week', 'This Week']].map(([k, l]) => `<button data-hf="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
      const me = D.me;
      const chase = me ? (me.rank === 1 ? '👑 You are #1. Every level keeps the crown.' : me.next ? `Next: <b>${esc(me.next.name)}</b>, ${me.next.gap > 0 ? `${me.next.gap} level${me.next.gap === 1 ? '' : 's'} ahead` : 'level up once to pass them'}` : '') : '';
      const meLine = me ? `<div class="hf-me">You: <b>#${me.rank}</b> · ${esc(me.name)} · Level ${me.lvl}${me.par ? ` · Paragon ${me.par}` : ''}${me.rank > 100 && me.toTop100 ? ` · <b>${me.toTop100}</b> level${me.toTop100 === 1 ? '' : 's'} to the top 100` : ''}${chase ? `<div class="hf-chase">${chase}</div>` : ''}</div>`
        : `<div class="hf-me">Play for a minute or level up to join the Hall of Fame. Can you reach <b>#1</b>?</div>`;
      const ttl = (r) => { const t = this.ascTitleFor ? this.ascTitleFor(r.lvl, r.par) : null; return t ? `<em class="hf-t">${t.icon} ${esc(t.name)}</em>` : ''; };
      const isMe = (r) => me && r.name === me.name && (r.lvl == null || r.lvl === me.lvl);
      const rows = (list, val, from) => (list && list.length > (from || 0) ? list.slice(from || 0).map((r, k) => { const i = k + (from || 0); return `<div class="hf-row g${i + 1}${isMe(r) ? ' me' : ''}"><span class="r">${i + 1}</span><span class="n">${esc(r.name)}${ttl(r)}<small>${(CLS[r.cls] || CLS.vanguard)[0]}</small></span><span class="v">${val(r)}</span></div>`; }).join('') : '');
      const podium = (list, val) => {
        const cell = (r, i) => r ? `<div class="hf-pl p${i + 1}">${crest(i)}<div class="nm">${esc(r.name)}</div>${ttl(r)}<div class="cl">${(CLS[r.cls] || CLS.vanguard)[0]}</div><div class="stone"><span class="num">${['I', 'II', 'III'][i]}</span><span class="val">${val(r)}</span></div></div>`
          : `<div class="hf-pl p${i + 1}" style="opacity:.35"><div class="nm">—</div><div class="cl">unclaimed</div><div class="stone"><span class="num">${['I', 'II', 'III'][i]}</span></div></div>`;
        return `<div class="hf-pod">${cell(list[1], 1)}${cell(list[0], 0)}${cell(list[2], 2)}</div><div class="hf-pod-base"></div>`;
      };
      let list = '';
      const lv = (r) => `Lv ${r.lvl}${r.par ? ` · P${r.par}` : ''}`;
      if (tab === 'top') list = D.top && D.top.length ? podium(D.top, lv) + rows(D.top, lv, 3) : '<div class="hf-empty">No names are carved here yet.<br>The first hero to rise takes the crown.</div>';
      else if (tab === 'fast') list = D.fast && D.fast.length ? podium(D.fast, (r) => hms(r.t50)) + rows(D.fast, (r) => hms(r.t50), 3) : `<div class="hf-empty">No hero has reached Level ${CAP} yet.<br>The first to get there are carved here for good, fastest first.</div>`;
      else list = rows(D.week, (r) => `+${r.gain} level${r.gain === 1 ? '' : 's'}`) || '<div class="hf-empty">No levels gained yet this week.<br>The board resets every Monday.</div>';
      const note = tab === 'fast' ? 'Ranked by time played, not days. Heroes stay here for good.' : tab === 'week' ? 'Levels and Paragon levels gained since Monday. Resets weekly.' : 'Level, then Paragon level.';
      const hid = this.fameHidden();
      const head = `<div class="hf-head"><div class="ttl">${LAUREL}<h4>Hall of Fame</h4><span style="display:contents">${LAUREL.replace('class="lau"', 'class="lau r"')}</span></div><div class="sub">The greatest heroes of Ashenvale</div></div><div class="hf-rule"></div>`;
      body.innerHTML = `<div class="hf-wrap">${head}<div class="hf-sub">${sub}</div>${meLine}<div>${list}</div><div class="hf-foot">${note}</div></div>` +
        `<button type="button" class="hf-hide" data-hfhide="${hid ? 0 : 1}">${hid ? '🏆 Show the trophy button on screen' : 'Hide the trophy button from the screen'}</button>`;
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
      if (ok && !this._fameHudInit) { this._fameHudInit = true; document.body.classList.toggle('cr-fame-off', this.fameHidden()); this.fameHud(); this._fameNext = 4; }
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
