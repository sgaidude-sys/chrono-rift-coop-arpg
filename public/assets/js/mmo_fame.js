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
  #cr-journey .hf-empty { padding: 16px; text-align: center; color: #a9a3b8; font-size: 13px; line-height: 1.5; }`;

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
        this._fame = await r.json(); this._fameAt = Date.now();
      } catch (e) { this._fame = { err: true }; }
      if (this._jTab === 'fame') this.renderJourney();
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
      const meLine = me ? `<div class="hf-me">You: <b>#${me.rank}</b> · ${esc(me.name)} · Level ${me.lvl}${me.par ? ` · Paragon ${me.par}` : ''}${me.rank > 100 && me.toTop100 ? ` · <b>${me.toTop100}</b> level${me.toTop100 === 1 ? '' : 's'} to the top 100` : ''}</div>`
        : `<div class="hf-me">Level up to join the Hall of Fame!</div>`;
      const rows = (list, val) => (list && list.length ? list.map((r, i) => `<div class="hf-row g${i + 1}"><span class="r">${i + 1}</span><span class="n">${esc(r.name)}<small>${(CLS[r.cls] || CLS.vanguard)[0]}</small></span><span class="v">${val(r)}</span></div>`).join('') : '');
      let list = '';
      if (tab === 'top') list = rows(D.top, (r) => `Lv ${r.lvl}${r.par ? ` · P${r.par}` : ''}`) || '<div class="hf-empty">No heroes yet. Be the first!</div>';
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
        this.famePost().then(() => { this._fameAt = 0; });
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
      if (this._fameReg > 60 && !this._fameRegDone) { this._fameRegDone = true; this.famePost(); }
    }
  });
})();
