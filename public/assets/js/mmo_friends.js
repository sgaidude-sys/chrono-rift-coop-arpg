/* =============================================================================
 * Chrono-Rift — "Play with friends" for portal builds (CrazyGames / offline edition)
 *
 *  Free peer-to-peer co-op on top of mmo_net.js:
 *   • 👥 button (desktop quick menu / mobile top bar) opens the panel
 *   • Create a room -> 5-character code + invite link (CrazyGames SDK invite link when
 *     available, otherwise this page's address with ?join=CODE)
 *   • Join with a code, or arrive through an invite link: the room is joined automatically once
 *     the player is in the world (a brand-new player finishes Lyra's prologue first)
 *   • ⚡ Quick Play: join the busiest public room with space (or open a new public one), and a
 *     list of open public rooms. "Friends only" rooms are never listed.
 *   • Up to 4 players; the panel lists who is connected. Offensive hero names show as "Hero".
 *   • Anything going wrong (room full, multiplayer switched off, a network that blocks direct
 *     connections) shows a short note and the player simply keeps playing solo
 *  Solo players never connect anywhere: the network is only used once a room is created/joined.
 *
 *  CrazyGames integration (docs.crazygames.com/requirements/multiplayer):
 *   • updateRoom({ roomId, isJoinable, inviteParams }) on join, isJoinable:false while full,
 *     leftRoom() on leave, so friends can Join / Invite from the CrazyGames UI
 *   • addJoinRoomListener: "join friend" while the game is already running
 *   • isInstantMultiplayer: started from the CrazyGames multiplayer UI -> a new private room
 *   • CrazyGames usernames (when logged in) are shown in the room's player list
 *
 *  Heroes online (presence, cloud/signal POST /here every 20 s while in the world):
 *   • the top pill shows "🟢 3 heroes online · Play together" when others are playing; tap -> panel
 *   • OPEN TO JOIN (on by default, a toggle in the panel, localStorage cr_mp_open = '0' turns it off):
 *     after the opening, a solo hero is listed under "Heroes online" with a room code it has not
 *     opened yet. Nobody connects until someone taps JOIN: that "knocks" (POST /knock), the hero's
 *     next ping sees it and opens the room, and the visitor arrives. A visitor nobody answers within
 *     50 s is told so and keeps playing solo. Quick Play tries open rooms first, then open heroes.
 *   • one-tap asks, each at most once a session and only when others are online: after the opening,
 *     when an Incursion is announced, when a Rift Trial fails. "<name> joined you!" when a hero arrives.
 *   • off switches: ?here=0 in the address, HERE_ENABLED / MP_ENABLED on the server
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_OFFLINE || !window.CR_NET || typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => { let s = ''; const r = new Uint32Array(5); (crypto.getRandomValues ? crypto.getRandomValues(r) : r.forEach((_, i) => { r[i] = Math.random() * 1e9; })); r.forEach((n) => { s += CODE_CHARS[n % CODE_CHARS.length]; }); return s; };
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const CG = () => (window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.environment !== 'disabled') ? window.CrazyGames.SDK : null;
  const BAD = /(fuck|shit|cunt|nigg|fag|rape|nazi|hitler|porn|sex|dick|pussy|whore|slut|bitch|kill\s*your)/i;
  const safeName = (n) => { n = String(n || '').trim().slice(0, 20); return !n || BAD.test(n) ? 'Hero' : n; };
  const api = (path) => fetch(CR_NET.SIGNAL_URL.replace(/\/$/, '') + path, { cache: 'no-store' }).then((r) => r.json());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2c2.4-.2 4.4 1.3 5 4.3"/></svg>';

  const CSS = `
  #cr-fr { position: fixed; inset: 0; z-index: 4100; display: none; align-items: center; justify-content: center; background: rgba(6,8,14,.6); backdrop-filter: blur(3px); }
  #cr-fr.on { display: flex; }
  #cr-fr .card { width: min(420px, calc(100vw - 28px)); padding: 18px 18px 16px; border-radius: 3px; color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(168deg, rgba(19,23,34,.98), rgba(11,14,23,.99));
    border: 1px solid rgba(154,164,184,.22); box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.14), 0 24px 60px rgba(0,0,0,.74), inset 0 1px 0 rgba(255,248,232,.09); }
  #cr-fr h3 { margin: 0 0 4px; font: 600 18px 'Cinzel', serif; letter-spacing: .12em; text-align: center; color: #ebd396; }
  #cr-fr .sub { font-size: 12.5px; color: rgba(245,242,235,.75); text-align: center; margin-bottom: 14px; line-height: 1.45; }
  #cr-fr button { all: unset; box-sizing: border-box; cursor: pointer; text-align: center; touch-action: manipulation; border-radius: 2px; font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .08em; padding: 10px 16px; transition: border-color .18s, background .18s, color .18s; }
  #cr-fr .pri { display: block; width: 100%; color: #ccf4ff; background: linear-gradient(180deg, #163547, #0b1d29); border: 1px solid rgba(95,210,242,.75);
    box-shadow: 0 4px 14px rgba(0,0,0,.55), inset 0 0 0 2px rgba(7,14,20,.85), inset 0 0 0 3px rgba(95,210,242,.2), inset 0 1px 0 rgba(204,244,255,.22); font-family: 'Cinzel', serif; letter-spacing: .14em; text-transform: uppercase; }
  #cr-fr .pri:hover { border-color: #9ae8ff; color: #ffffff; }
  #cr-fr .sec { color: #e6e1d6; border: 1px solid rgba(154,164,184,.28); background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); box-shadow: 0 2px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.1); }
  #cr-fr .sec:hover { border-color: rgba(201,164,82,.7); color: #f6e7be; }
  #cr-fr .row { display: flex; gap: 8px; margin-top: 10px; }
  #cr-fr input { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 2px; border: 1px solid rgba(127,227,255,.45); background: rgba(6,10,20,.85); color: #7fe3ff;
    font: 700 16px 'JetBrains Mono', monospace; letter-spacing: .2em; text-transform: uppercase; }
  #cr-fr .or { text-align: center; font-size: 11px; letter-spacing: .2em; color: rgba(245,242,235,.5); margin: 14px 0 0; }
  #cr-fr .code { text-align: center; font: 700 32px 'JetBrains Mono', monospace; letter-spacing: .25em; color: #7fe3ff; margin: 4px 0 2px; user-select: all; }
  #cr-fr .quick { display: block; width: 100%; color: #f5e2ae; background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78); border-radius: 2px; font-family: 'Cinzel', serif; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; font-size: 12.5px;
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28); text-shadow: 0 1px 2px rgba(0,0,0,.85); }
  #cr-fr .quick:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2; }
  #cr-fr .rooms { margin-top: 10px; max-height: 168px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
  #cr-fr .rooms .r { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 8px 7px 12px; border-radius: 2px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.04); font-size: 12.5px; }
  #cr-fr .rooms .r b { color: #ebd396; font-weight: 700; }
  #cr-fr .rooms .r button { padding: 6px 12px; font-size: 11px; }
  #cr-fr .rooms .none { font-size: 12px; color: rgba(245,242,235,.55); text-align: center; padding: 6px; }
  #cr-fr .two { display: flex; gap: 8px; margin-top: 10px; }
  #cr-fr .two button { flex: 1; font-size: 11.5px; padding: 10px 8px; }
  #cr-fr .tag { display: inline-block; margin-left: 8px; padding: 2px 8px; border-radius: 2px; font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .1em; vertical-align: middle;
    background: rgba(127,227,255,.15); color: #7fe3ff; border: 1px solid rgba(127,227,255,.4); }
  #cr-fr .who { margin: 12px 0 4px; display: flex; flex-direction: column; gap: 6px; }
  #cr-fr .who div { display: flex; justify-content: space-between; padding: 8px 12px; border-radius: 2px; background: rgba(255,255,255,.06); font-size: 13px; }
  #cr-fr .who .me { color: #ffd56b; }
  #cr-fr .who .empty { color: rgba(245,242,235,.4); font-style: italic; }
  #cr-fr .st { min-height: 17px; text-align: center; font-size: 12px; color: #9fe7b8; margin-top: 8px; }
  #cr-fr .st.warn { color: #ffb48a; }
  #cr-fr .diag { margin-top: 8px; font: 600 10px/1.35 'JetBrains Mono', monospace; color: rgba(245,242,235,.45); text-align: center; word-break: break-word; }
  #cr-fr .foot { margin-top: 12px; display: flex; justify-content: space-between; gap: 8px; }
  #cr-mp-pill { position: fixed; z-index: 47; left: 50%; top: calc(52px + env(safe-area-inset-top)); transform: translateX(-50%); display: none; cursor: pointer;
    padding: 5px 12px; border-radius: 3px; background: rgba(11,14,22,.9); border: 1px solid rgba(255,255,255,.12); border-left: 2px solid #c9a452; color: #f6dc8f;
    font: 800 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; pointer-events: auto; box-shadow: 0 0 0 1px rgba(4,5,9,.78), 0 6px 18px rgba(0,0,0,.48); }
  #cr-mp-pill.on { display: block; }
  #cr-mp-pill.live { border-left-color: #4fd18b; color: #c9f5d9; }
  #cr-fr .rooms .r.h b { color: #9fe7b8; }
  #cr-fr .opt { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 12px; padding: 8px 10px; border-radius: 2px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); font-size: 12px; color: rgba(245,242,235,.8); }
  #cr-fr .opt button { padding: 6px 12px; font-size: 11px; min-width: 52px; }
  #cr-fr .opt button.on { color: #c9f5d9; border-color: rgba(79,209,139,.7); }
  #cr-mp-ask { position: fixed; z-index: 4140; left: 50%; top: calc(88px + env(safe-area-inset-top)); transform: translateX(-50%); display: none; align-items: center; gap: 10px; max-width: min(92vw, 460px);
    padding: 9px 10px 9px 14px; border-radius: 3px; background: rgba(11,14,22,.96); border: 1px solid rgba(154,164,184,.24); border-left: 2px solid #4fd18b; color: #F5F2EB;
    font: 700 12.5px/1.35 'Plus Jakarta Sans', Inter, sans-serif; box-shadow: 0 0 0 1px rgba(4,5,9,.88), 0 10px 26px rgba(0,0,0,.58); pointer-events: auto; }
  #cr-mp-ask.on { display: flex; animation: crFrIn .3s ease; }
  #cr-mp-ask button { all: unset; cursor: pointer; touch-action: manipulation; padding: 7px 12px; border-radius: 2px; font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .08em; white-space: nowrap; }
  #cr-mp-ask .y { color: #c9f5d9; background: linear-gradient(180deg, #17402b, #0c2418); border: 1px solid rgba(79,209,139,.75); }
  #cr-mp-ask .n { color: rgba(245,242,235,.6); padding: 7px 8px; }
  body.cr-prologue #cr-mp-ask, body.cr-lyra-call #cr-mp-ask, body.cr-acct-on #cr-mp-ask, body.cr-title-on #cr-mp-ask { display: none !important; }
  #cr-mp-toast { position: fixed; z-index: 4150; left: 50%; bottom: calc(120px + env(safe-area-inset-bottom)); transform: translateX(-50%); max-width: min(90vw, 420px);
    padding: 9px 14px; border-radius: 3px; background: rgba(11,14,22,.96); border: 1px solid rgba(154,164,184,.24); border-top: 2px solid #c9a452; color: #F5F2EB; font: 700 12.5px/1.4 'Plus Jakarta Sans', Inter, sans-serif;
    text-align: center; display: none; pointer-events: none; box-shadow: 0 0 0 1px rgba(4,5,9,.88), 0 10px 26px rgba(0,0,0,.58); }
  #cr-mp-toast.on { display: block; animation: crFrIn .3s ease; }
  @keyframes crFrIn { from { opacity: 0; transform: translate(-50%, 8px); } }
  #ui-quick [data-a="friends"] svg, #mmo-quick [data-a="friends"] svg { width: 20px; height: 20px; }
  .cr-offline #mmo-quick [data-a="chat"] { display: none !important; }
  html.cr-offline body.touch-ui.hud-clean #mmo-quick button[data-a="friends"][aria-label], html.cr-offline body.touch-ui #mmo-quick button[data-a="friends"][aria-label] { display: inline-flex !important; }
  body.cr-prologue #cr-mp-pill, body.cr-lyra-call #cr-mp-pill, body.cr-acct-on #cr-mp-pill, body.cr-title-on #cr-mp-pill { display: none !important; }
  `;

  // drop ?join / ?room from the address bar so a reload doesn't rejoin a room the player left
  function stripUrl() {
    try { const u = new URL(location.href); let ch = false; ['join', 'room'].forEach((k) => { if (u.searchParams.has(k)) { u.searchParams.delete(k); ch = true; } }); if (ch) history.replaceState(history.state, '', u.toString()); } catch (e) { /* ignore */ }
  }

  let toastT = 0;
  function toast(text, secs) {
    const el = document.getElementById('cr-mp-toast'); if (!el) return;
    el.textContent = text; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), (secs || 5) * 1000);
  }

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };
  const post = (path, body) => fetch(CR_NET.SIGNAL_URL.replace(/\/$/, '') + path, { method: 'POST', body: JSON.stringify(body), cache: 'no-store' }).then((r) => r.json());
  const HERE_OFF = /[?&]here=0\b/.test(location.search);
  const SFX = () => (window.CR_NET && CR_NET.ROOM_SUFFIX) || '';
  const CLS_NAME = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' };
  // this tab's presence id and the room code it opens when someone knocks (kept across the hero-creation reload)
  let hereId = ss.get('cr_here_id'); if (!/^[a-z0-9]{8,32}$/.test(hereId || '')) { hereId = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, '').slice(0, 20); ss.set('cr_here_id', hereId); }
  window.CR_HERE_ID = hereId;   // world chat posts with the same id (mmo_chat.js)
  let openCode = ss.get('cr_open_code'); if (!/^[A-Z0-9]{5}$/.test(openCode || '')) { openCode = newCode(); ss.set('cr_open_code', openCode); }

  Object.assign(GP, {
    mpOpenPref() { return ls.get('cr_mp_open') !== '0'; },
    mpOpeningDone() { const st = this.mmoState && this.mmoState.opening; return !st || (st.stage || 0) >= 7; },

    // every 20 s in the world: "I'm here" (+ listed as open to join) -> how many heroes are online, and any knock
    async mpHere() {
      if (HERE_OFF || this._hereOff || this._hereBusy || document.visibilityState !== 'visible' || !this.isInWorld || !this.player) return;
      this._hereBusy = true;
      try {
        const p = this.player, open = this.mpOpenPref() && !this._mp && this.mpReady() && this.mpOpeningDone();
        let zone = '';
        try { const wg = this.worldGen; if (wg && wg.zoneAt && p.pos) { const z = wg.zones[wg.zoneAt(p.pos.x, p.pos.z).i]; zone = z && z.name ? ' - ' + z.name : ''; } } catch (e) { /* no zone */ }
        const body = { id: hereId, open: open ? 1 : 0, code: openCode + SFX(), title: `Lv ${p.level || 1} ${CLS_NAME[p.classId] || 'Hero'}${zone}` };
        if (this.onWorldChat) body.w = this._worldSeq || 0;   // world chat (mmo_chat.js): new lines ride back on this ping
        const j = await post('/here', body);
        if (j && j.off) { this._hereOff = true; this._mpOnline = 0; return; }
        if (j && j.world && this.onWorldChat) this.onWorldChat(j.world, j.wseq);
        this._mpOnline = Math.max(0, ((j && j.online) || 1) - 1);
        if (j && j.knock && !this._mp && this.mpReady()) {
          toast('👋 A hero is on the way to join you!', 5);
          this.mpJoin(openCode, true, true);
        }
      } catch (e) { /* offline: try again next time */ } finally { this._hereBusy = false; }
    },

    // the open heroes others can knock on (the server caches the list for 10 s)
    async mpRefreshHeroes() {
      try {
        const j = await api('/heroes');
        const mine = openCode + SFX();
        this._mpHeroes = (Array.isArray(j.heroes) ? j.heroes : []).filter((h) => h.code !== mine && (!SFX() || String(h.code || '').endsWith(SFX())))
          .map((h) => ({ code: SFX() ? String(h.code).slice(0, -SFX().length) : h.code, title: h.title }));
      } catch (e) { this._mpHeroes = []; }
      if (!this._mp) this.mpRender();
    },

    // join a solo hero: knock, then wait in their room for them to open it
    async mpKnock(code, quiet) {
      if (!this.mpReady()) { toast('You can join other heroes once yours is in the world.', 5); return false; }
      let ok = false;
      try { const j = await post('/knock', { code: cleanCode(code) + SFX() }); ok = !!(j && j.ok); } catch (e) { /* unreachable */ }
      if (!ok) { if (!quiet) { toast('That hero just headed off. Try another one.', 5); this.mpRefreshHeroes(); } return false; }
      await this.mpJoin(code, false, true);
      if (this._mp) { this._mp.knock = Date.now(); this.mpRender('Calling the hero… they will open their world in a few seconds.'); }
      return true;
    },

    // a one-tap "play together?" ask, each kind once a session, only when others are online
    mpAsk(kind, text) {
      if (HERE_OFF || this._mp || !(this._mpOnline > 0) || this._cvS || this.holdEpisodeNotices?.() || !this.mpReady()) return;
      const asked = this._mpAsked || (this._mpAsked = {});
      if (asked[kind] || (this._mpAskAt && Date.now() - this._mpAskAt < 90000)) return;
      asked[kind] = 1; this._mpAskAt = Date.now();
      const el = document.getElementById('cr-mp-ask'); if (!el) return;
      el.innerHTML = `<span>${esc(text)}</span><button class="y" data-a="go">PLAY TOGETHER</button><button class="n" data-a="no" aria-label="Not now">✕</button>`;
      el.classList.add('on');
      clearTimeout(this._mpAskT); this._mpAskT = setTimeout(() => el.classList.remove('on'), 14000);
    },

    // hooks into systems that load after this file (Incursions, Rift Trials)
    mpHooks() {
      if (this._mpHooked) return; this._mpHooked = true;
      const self = this;
      if (GP.incAnnounce) { const o = GP.incAnnounce; GP.incAnnounce = function () { const r = o.apply(this, arguments); try { self.mpAsk('inc', `⚔️ A Rift Incursion is coming. ${self._mpOnline} other hero${self._mpOnline === 1 ? ' is' : 'es are'} online: face it together?`); } catch (e) { /* ignore */ } return r; }; }
      if (GP.riftEnd) { const o = GP.riftEnd; GP.riftEnd = function (won) { const rf = this._rift, trial = !!(rf && rf.trial && rf.phase !== 'done' && rf.phase !== 'fail'); const r = o.apply(this, arguments); if (trial && !won) { try { self.mpAsk('trial', 'That Trial was tough. Bring help next time?'); } catch (e) { /* ignore */ } } return r; }; }
    },

    mpUi() {
      if (document.getElementById('cr-fr')) return;
      const st = document.createElement('style'); st.id = 'cr-fr-css'; st.textContent = CSS; document.head.appendChild(st);
      const el = document.createElement('div'); el.id = 'cr-fr'; el.innerHTML = '<div class="card"></div>';
      const pill = document.createElement('div'); pill.id = 'cr-mp-pill';
      const t = document.createElement('div'); t.id = 'cr-mp-toast';
      const ask = document.createElement('div'); ask.id = 'cr-mp-ask';
      document.body.append(el, pill, t, ask);
      ['pointerdown', 'touchstart'].forEach((ev) => ask.addEventListener(ev, (e) => e.stopPropagation()));
      ask.addEventListener('click', (e) => {
        e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
        ask.classList.remove('on');
        if (b.dataset.a === 'go') { if (this.audio) this.audio.init(); this.mpOpen(); this.mpQuick(); }
      });
      this.mpHooks();
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));   // the game ignores input aimed at the panel
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('button');
        if (e.target === el) { this.mpClose(); return; }
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'quick') this.mpQuick();
        else if (a === 'create-pub') this.mpJoin(newCode(), true, true);
        else if (a === 'create') this.mpJoin(newCode(), true, false);
        else if (a === 'room') this.mpJoin(b.dataset.code, false, true);
        else if (a === 'hero') this.mpKnock(b.dataset.code);
        else if (a === 'open') { ls.set('cr_mp_open', this.mpOpenPref() ? '0' : null); this.mpRender(); this.mpHere(); }
        else if (a === 'join') { const c = cleanCode(el.querySelector('input') && el.querySelector('input').value); if (c.length >= 4) this.mpJoin(c, false); else this.mpRender('Enter the 5-character room code your friend shared.'); }
        else if (a === 'copy') this.mpCopyInvite();
        else if (a === 'leave') { this.mpLeave(); this.mpRender(); }
        else if (a === 'close') this.mpClose();
      });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') el.querySelector('[data-a="join"]').click(); });
      pill.addEventListener('click', (e) => { e.stopPropagation(); this.mpOpen(); });
      // the 👥 button: desktop quick menu and the mobile top bar
      const addBtn = () => {
        [['ui-quick', 'Play with friends'], ['mmo-quick', 'Play with friends']].forEach(([id, tip]) => {
          const bar = document.getElementById(id);
          if (!bar || bar.querySelector('[data-a="friends"]')) return;
          const b = document.createElement('button');
          b.dataset.a = 'friends'; b.setAttribute('aria-label', tip); b.dataset.tip = tip; b.innerHTML = ICON;
          b.addEventListener('click', (e) => { e.stopPropagation(); if (this.audio) this.audio.init(); this.mpOpen(); });
          if (id === 'mmo-quick') bar.insertBefore(b, bar.querySelector('[data-a="chat"]') || null); else bar.insertBefore(b, bar.firstChild);
        });
      };
      addBtn(); setTimeout(addBtn, 1500); setTimeout(addBtn, 5000);
      // failures from the network layer -> a short note, then solo play continues
      CR_NET.onPeerFail = (id, why) => {
        if (!(this._mp && this._mp.code)) return;
        this._mp.fails = (this._mp.fails || 0) + 1;
        toast(why === 'room full' ? 'That room is full (4 heroes).'
          : why === 'blocked' ? 'Your network needs a relay bridge, and today\'s bridges are all in use. Keep exploring solo and try again later.'
          : 'Couldn\'t link up with that hero: some networks block direct links. Keep exploring and try again in a moment.', 7);
        this.mpRender();
      };
      CR_NET.onBusy = () => {
        toast('All realms are busy right now. Join an open realm, or keep exploring solo and try again in a few minutes.', 8);
        this._mpNote = { text: 'All realms are busy right now. Join an open realm below, or try again in a few minutes.', until: Date.now() + 30000 };
        this.mpLeave(true); this.mpRender(); this.mpRefreshRooms(true);
      };
      CR_NET.onRoomFull = () => { toast('That room is full (4 players). Playing solo.', 6); this.mpLeave(true); this.mpRender(); };
      CR_NET.onOff = () => { toast('Multiplayer is resting right now. Playing solo.', 6); this.mpLeave(true); this.mpRender(); };
      CR_NET.onSignalDown = () => { toast('Lost the matchmaking link. Players already with you stay connected.', 6); this.mpRender(); };
    },

    mpOpen() { this.mpUi(); this.mpRender(); document.getElementById('cr-fr').classList.add('on'); this.mpRefreshRooms(true); this.mpRefreshHeroes(); },

    // open public rooms (the server caches the list for 10 s)
    async mpRefreshRooms(force) {
      const now = Date.now();
      if (!force && now - (this._mpRoomsAt || 0) < 10000) return;
      this._mpRoomsAt = now;
      // only rooms of this version (their codes end in CR_NET.ROOM_SUFFIX); shown without the suffix
      const SFX = (window.CR_NET && CR_NET.ROOM_SUFFIX) || '';
      if (!this._mp) this.mpRefreshHeroes();
      try { const j = await api('/rooms'); this._mpRooms = (Array.isArray(j.rooms) ? j.rooms : []).filter((r) => !SFX || String(r.code || '').endsWith(SFX)).map((r) => Object.assign({}, r, { code: SFX ? String(r.code).slice(0, -SFX.length) : r.code })); } catch (e) { this._mpRooms = []; }
      if (!this._mp) this.mpRender();
    },

    async mpQuick() {
      if (!this.mpReady()) { toast('Quick Play opens once your hero is in the world.', 5); return; }
      this.mpRender('Finding a room...');
      let code = null;
      const SFX = (window.CR_NET && CR_NET.ROOM_SUFFIX) || '';
      try { const j = await api('/quick'); if (j.off) { toast('Multiplayer is resting right now. Playing solo.', 6); this.mpRender(); return; } code = j.code; } catch (e) { /* unreachable: start our own */ }
      // a room from another version would not match this world: open our own instead
      if (code && SFX) code = String(code).endsWith(SFX) ? String(code).slice(0, -SFX.length) : null;
      if (code) { this.mpJoin(code, false, true); return; }
      // no open room: knock on a hero who is open to join
      if (!HERE_OFF) {
        await this.mpRefreshHeroes();
        for (const h of (this._mpHeroes || []).slice(0, 3)) { if (await this.mpKnock(h.code, true)) return; }
      }
      this.mpJoin(newCode(), true, true);                                    // nobody around yet: open a public room others can find
    },
    mpClose() { const el = document.getElementById('cr-fr'); if (el) el.classList.remove('on'); },

    mpInviteLink(code) {
      const sdk = CG();
      if (sdk) { try { const l = sdk.game.inviteLink({ roomId: code }); if (typeof l === 'string' && l) return l; } catch (e) { /* older SDK */ } }
      const u = new URL(location.href);
      ['room', 'join', 'fresh', 'net', 'netlog', 'sig', 'sigurl'].forEach((k) => u.searchParams.delete(k));
      u.searchParams.set('join', code);
      return u.toString();
    },

    async mpCopyInvite() {
      const M = this._mp; if (!M || !M.code) return;
      const link = this.mpInviteLink(M.code);
      let ok = false;
      try { await navigator.clipboard.writeText(link); ok = true; } catch (e) { /* no clipboard permission */ }
      if (!ok) { try { const ta = document.createElement('textarea'); ta.value = link; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e) { /* ignore */ } }
      this.mpRender(ok ? 'Invite link copied! Send it to a friend.' : link);
    },

    mpRender(note) {
      const card = document.querySelector('#cr-fr .card'); if (!card) return;
      if (!note && this._mpNote && Date.now() < this._mpNote.until && !this._mp) note = this._mpNote.text;   // e.g. "realms are busy" stays visible a while
      const M = this._mp;
      if (!M || !M.code) {
        const list = this._mpRooms;
        const rooms = list == null ? '<div class="none">Looking for open rooms...</div>'
          : list.length ? list.map((r) => `<div class="r"><span>${esc(r.title || 'A Hero\'s Realm')} · <b>${r.n}/${CR_NET.ROOM_CAP}</b></span><button class="sec" data-a="room" data-code="${esc(r.code)}">JOIN</button></div>`).join('')
          : '<div class="none">No open rooms right now. Quick Play opens one others can join.</div>';
        const hs = this._mpHeroes || [];
        const heroes = hs.length ? `<div class="or">HEROES ONLINE · OPEN TO JOIN</div><div class="rooms">${hs.slice(0, 8).map((h) => `<div class="r h"><span><b>●</b> ${esc(h.title || 'A hero')}</span><button class="sec" data-a="hero" data-code="${esc(h.code)}">JOIN</button></div>`).join('')}</div>` : '';
        const onl = this._mpOnline > 0 ? `<div class="sub" style="margin:-8px 0 12px;color:#9fe7b8">🟢 ${this._mpOnline} other hero${this._mpOnline === 1 ? ' is' : 'es are'} online right now</div>` : '';
        card.innerHTML = `<h3>PLAY TOGETHER</h3>
          <div class="sub">Explore Ashenvale with other heroes, up to 4 per room. Free, no account needed.</div>
          ${onl}<button class="quick" data-a="quick">⚡ QUICK PLAY</button>
          ${heroes}
          <div class="or">OPEN ROOMS</div>
          <div class="rooms">${rooms}</div>
          <div class="or">OR MAKE YOUR OWN</div>
          <div class="two"><button class="sec" data-a="create-pub">PUBLIC ROOM</button><button class="sec" data-a="create">FRIENDS ONLY</button></div>
          <div class="or">JOIN A FRIEND'S CODE</div>
          <div class="row"><input maxlength="8" placeholder="CODE" autocomplete="off" spellcheck="false"><button class="sec" data-a="join">JOIN</button></div>
          ${HERE_OFF ? '' : `<div class="opt"><span>Let other heroes join my world</span><button class="sec ${this.mpOpenPref() ? 'on' : ''}" data-a="open">${this.mpOpenPref() ? 'ON' : 'OFF'}</button></div>`}
          <div class="st ${note ? 'warn' : ''}">${esc(note || '')}</div>
          <div class="foot"><span></span><button class="sec" data-a="close">CLOSE</button></div>`;
        return;
      }
      const peers = [...(this.remotePeers || new Map()).values()];
      const cg = (n) => (n ? ` <small style="opacity:.7">@${esc(safeName(n))}</small>` : '');
      const me = `<div class="me"><span>${esc(this.player.name || 'You')}${cg(this._cgName)} (you)</span><span>Lv ${this.player.level || 1}</span></div>`;
      const rows = peers.map((p) => `<div><span>${esc(safeName(p.name))}${cg(p.cgName)}</span><span>Lv ${p.level || 1}</span></div>`).join('');
      const empty = Array.from({ length: Math.max(0, CR_NET.ROOM_CAP - 1 - peers.length) }, () => '<div class="empty"><span>Open slot</span><span></span></div>').join('');
      const sig = CR_NET.signalState;
      const status = note || (sig === 'connecting' ? 'Connecting to matchmaking…' : sig === 'retrying' ? 'Reconnecting to matchmaking…' : sig === 'down' ? 'Matchmaking unreachable: friends already here stay connected.'
        : peers.length ? `${peers.length + 1} of ${CR_NET.ROOM_CAP} heroes together` : (M.created ? 'Room ready. Share the code or the invite link!' : M.knock ? 'Calling the hero… they will open their world in a few seconds.' : 'Waiting for your friend…'));
      card.innerHTML = `<h3>YOUR ROOM<span class="tag">${M.pub ? 'PUBLIC' : 'FRIENDS ONLY'}</span></h3>
        <div class="code">${esc(M.code)}</div>
        <div class="sub">${M.pub ? 'Listed in Open Rooms, so other heroes can join. ' : ''}Friends can also enter this code, or open your invite link.</div>
        <button class="pri" data-a="copy">COPY INVITE LINK</button>
        <div class="who">${me}${rows}${empty}</div>
        <div class="st ${note || sig === 'down' || (M.fails && !peers.length) ? 'warn' : ''}">${esc(status)}</div>
        <div class="diag">${this.mpDiag()}</div>
        <div class="foot"><button class="sec" data-a="leave">LEAVE ROOM</button><button class="sec" data-a="close">CLOSE</button></div>`;
    },

    // tell CrazyGames which room the player is in and whether friends can still join
    mpCgRoom(kind) {
      const sdk = CG(); if (!sdk || !sdk.game) return;
      const M = this._mp;
      try {
        if (kind === 'left') { if (sdk.game.leftRoom) sdk.game.leftRoom(); else if (sdk.game.hideInviteButton) sdk.game.hideInviteButton(); return; }
        if (!M || !M.code) return;
        const open = ((this.remotePeers ? this.remotePeers.size : 0) + 1) < CR_NET.ROOM_CAP;
        if (sdk.game.updateRoom) sdk.game.updateRoom({ roomId: M.code, isJoinable: open, inviteParams: { roomId: M.code } });
        else if (open && sdk.game.showInviteButton) sdk.game.showInviteButton({ roomId: M.code });
        else if (sdk.game.hideInviteButton) sdk.game.hideInviteButton();
        this._mpCgOpen = open;
      } catch (e) { /* older SDK */ }
    },

    // small connection readout: version, matchmaking state, each link (direct / relay / connecting / failed)
    mpDiag() {
      const ch = this.channel, links = ch && ch.diag ? ch.diag() : [];
      const fails = ch && ch.stats ? ch.stats.failed.slice(-3).map((f) => f.why) : [];
      const l = links.map((d, i) => `P${i + 2}: ${d.state}${d.state === 'relay' ? ` ↑${d.sent} ↓${d.got}` : ''}`).join(' · ');
      return esc(`net v${CR_NET.VERSION || '?'} · match: ${CR_NET.signalState}${l ? ' · ' + l : ' · no links yet'}${fails.length ? ' · failed: ' + fails.join(', ') : ''}`);
    },

    mpPill() {
      const pill = document.getElementById('cr-mp-pill'); if (!pill) return;
      const M = this._mp;
      if (!M || !M.code) {
        const k = HERE_OFF ? 0 : (this._mpOnline || 0);
        if (!k) { pill.classList.remove('on', 'live'); return; }
        const txt = `${k} hero${k === 1 ? '' : 'es'} online · Play together`;
        if (pill.textContent !== txt) pill.textContent = txt;
        pill.classList.add('on', 'live');
        return;
      }
      pill.classList.remove('live');
      const n = (this.remotePeers ? this.remotePeers.size : 0) + 1;
      const txt = `Party · ${M.code} · ${n}/${CR_NET.ROOM_CAP}`;
      if (pill.textContent !== txt) pill.textContent = txt;
      pill.classList.add('on');
    },

    // can the player join a room right now? (not during Lyra's prologue, a cutscene or the title screens)
    mpReady() {
      if (!this.isInWorld || this.cutsceneActive) return false;
      const b = document.body.classList;
      if (b.contains('cr-prologue') || b.contains('cr-lyra-call') || b.contains('cr-acct-on') || b.contains('cr-title-on')) return false;
      if (window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue) return false;
      return true;
    },

    async mpJoin(code, created, pub) {
      code = cleanCode(code); if (code.length < 4) return;
      if (this._mp && this._mp.code === code) { this.mpRender(); return; }
      if (this._mp && this._mp.code) this.mpLeave(true);
      if (!this.mpReady()) {
        ss.set('cr_mp_room', code);
        this.mpRender(); toast(`You'll join room ${code} as soon as your hero is in the world.`, 6);
        return;
      }
      this._mp = { code, created: !!created, pub: !!pub, fails: 0, at: Date.now() };
      ss.set('cr_mp_room', code); ss.set('cr_mp_pub', pub ? '1' : null);
      // only matters if this player is first in the room: it decides whether the room is listed
      CR_NET.roomMeta = { pub: !!pub, title: `${safeName(this.player && this.player.name)}'s Realm` };
      CR_NET.enable('p2p');
      if (!this.supabase || !this.supabase.__p2p) { this.supabase = CR_NET.client(); this.supabase.__p2p = true; }
      await CR_NET.fetchTurn();                                           // relay pass first, so blocked networks can still link up
      try { await this.joinRealtimeRoom(code); } catch (e) { console.warn('[friends] join failed', e); toast('Couldn\'t open the room. Playing solo.', 5); this.mpLeave(true); }
      const sdk = CG();
      if (sdk && this._mp) this.mpCgRoom('join');
      this.mpRender(); this.mpPill();
    },

    mpLeave(quiet) {
      const M = this._mp; this._mp = null;
      ss.set('cr_mp_room', null); ss.set('cr_mp_pub', null);
      stripUrl();
      if (M) this.mpCgRoom('left');
      if (this.channel && this.supabase && this.supabase.__p2p) { try { this.supabase.removeChannel(this.channel); } catch (e) { /* closed */ } }
      this.channel = null; this.channelSubscribed = false;
      if (this.remotePeers) { this.remotePeers.forEach((p) => { if (p.meshRoot) this.scene.remove(p.meshRoot); }); this.remotePeers.clear(); }
      if (this.supabase && this.supabase.__p2p) this.supabase = null;
      CR_NET.disable();
      if (this.updateRoomHost) this.updateRoomHost();
      if (this.updatePartyRosterUI) { try { this.updatePartyRosterUI(); } catch (e) { /* offline UI */ } }
      this.mpPill();
      if (M && !quiet) toast('You left the room. Playing solo.', 3);
    },

    // invite links / pending joins / pill refresh
    mpTick(dt) {
      this._mpT = (this._mpT || 0) + dt;
      if (this._mpT < 0.5) return;
      this._mpT = 0;
      this.mpUi();
      if (!this._mpPending) {
        this._mpPending = true;
        let code = null;
        const sdk = CG();
        if (sdk) {
          try { code = (sdk.game.inviteParams && sdk.game.inviteParams.roomId) || sdk.game.getInviteParam('roomId'); } catch (e) { /* older SDK */ }
          // a friend's invite accepted while the game is already running
          try { if (sdk.game.addJoinRoomListener) sdk.game.addJoinRoomListener((p) => { if (p && p.roomId) { ss.set('cr_mp_room', cleanCode(p.roomId)); ss.set('cr_mp_pub', null); } }); } catch (e) { /* older SDK */ }
          // started from CrazyGames' multiplayer UI: straight into a new private room, joinable at once
          try { if (!code && sdk.game.isInstantMultiplayer && !ss.get('cr_mp_instant')) { ss.set('cr_mp_instant', '1'); code = newCode(); this._mpInstant = true; } } catch (e) { /* older SDK */ }
          // the CrazyGames username, shown to the others in the room
          try { if (sdk.user && sdk.user.isUserAccountAvailable) sdk.user.getUser().then((u) => { if (u && u.username) this._cgName = String(u.username).slice(0, 20); }).catch(() => {}); } catch (e) { /* no user module */ }
        }
        if (!code) code = new URLSearchParams(location.search).get('join');
        if (code) ss.set('cr_mp_room', cleanCode(code));
        stripUrl();                                                         // an invite is used once
      }
      const pending = ss.get('cr_mp_room');
      if (pending && (!this._mp || this._mp.code !== pending) && this.mpReady() && !this._mpJoining) {
        this._mpJoining = true;
        this.mpJoin(pending, !!this._mpInstant, ss.get('cr_mp_pub') === '1').finally(() => { this._mpJoining = false; this._mpInstant = false; });
      }
      // presence every 20 s of real time (game time runs slow on slow devices); the first soon after entering the world
      const nowMs = Date.now();
      if (this._hereAt == null) this._hereAt = nowMs - 17000;
      if (nowMs - this._hereAt >= 20000 && this.isInWorld) { this._hereAt = nowMs; this.mpHere(); }
      // a knock nobody answered
      if (this._mp && this._mp.knock && !(this.remotePeers && this.remotePeers.size) && Date.now() - this._mp.knock > 50000) {
        this.mpLeave(true); toast('That hero didn\'t answer. Try another one, or Quick Play.', 6); this.mpRender();
      }
      // "<name> joined you!"
      const ids = this.remotePeers ? [...this.remotePeers.keys()] : [];
      const seen = this._mpSeen || (this._mpSeen = new Set());
      ids.forEach((id) => { if (!seen.has(id)) { seen.add(id); const p = this.remotePeers.get(id); if (this._mp) { this._mp.knock = 0; toast(`👋 ${safeName(p && p.name)} joined you! Say hi with an emote.`, 6); } } });
      seen.forEach((id) => { if (!ids.includes(id)) seen.delete(id); });
      // once a session, a while after the opening: others are online, play together?
      if (!this._mp && this._mpOnline > 0 && this.mpOpeningDone()) {
        if (!this._mpWorldAt) this._mpWorldAt = nowMs;
        if (nowMs - this._mpWorldAt > 45000) this.mpAsk('online', `🟢 ${this._mpOnline} other hero${this._mpOnline === 1 ? ' is' : 'es are'} online. Adventure together?`);
      }
      this.mpPill();
      if (this._mp && CG()) { const open = ((this.remotePeers ? this.remotePeers.size : 0) + 1) < CR_NET.ROOM_CAP; if (open !== this._mpCgOpen) this.mpCgRoom('update'); }
      const el = document.getElementById('cr-fr');
      if (el && el.classList.contains('on') && !this._mp) this.mpRefreshRooms(false);
      if (el && el.classList.contains('on') && this._mp) {
        const sig = (this.remotePeers ? this.remotePeers.size : 0) + '|' + CR_NET.signalState + '|' + (this._mp.fails || 0) + '|' + this.mpDiag();
        if (sig !== this._mpSig) { this._mpSig = sig; this.mpRender(); }
      }
    }
  });

  // a stranger's offensive hero name shows as "Hero"
  const hrs0 = GP.handleRemotePlayerState;
  if (hrs0) GP.handleRemotePlayerState = function (entry) {
    if (entry && entry.name) entry.name = safeName(entry.name);
    const r = hrs0.apply(this, arguments);
    if (entry && entry.cg && this.remotePeers && this.remotePeers.has(entry.id)) this.remotePeers.get(entry.id).cgName = safeName(entry.cg);
    return r;
  };
  const bps0 = GP.buildPlayerStatePayload;
  if (bps0) GP.buildPlayerStatePayload = function () { const p = bps0.apply(this, arguments); if (p && this._cgName) p.cg = this._cgName; return p; };

  const upd0 = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = upd0.apply(this, arguments);
    try { this.mpTick(dt); } catch (e) { if (!this._mpErr) { this._mpErr = 1; console.warn('[friends]', e); } }
    return r;
  };
})();
