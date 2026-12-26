/* =============================================================================
 * Chrono-Rift — safe typed chat (all builds; turns chat on in the CrazyGames / portal build)
 *
 *  • SAFE TEXT: chat lines are built with textContent, never innerHTML, so a message or a
 *    hero name can't inject HTML or scripts into other players' games. The line's style is
 *    picked from a fixed list (a remote message can't set its own class).
 *  • WORD FILTER: bad words are masked (****) in everything shown: the chat log, the speech
 *    bubbles and sender names. Your own message is cleaned before it is sent, and incoming
 *    ones are cleaned again (players on older builds).
 *  • SPAM LIMIT: you can send one message per 1.2 s and 5 per 10 s; another player's lines
 *    beyond 6 per 10 s are dropped. Messages are cut to 160 characters.
 *  • CRAZYGAMES: respects the platform's "disable chat" setting (SDK game.settings.disableChat,
 *    and its change listener): the chat box is hidden and other players' messages and speech
 *    bubbles are not shown. Emotes still work.
 *  • WHO IS HERE: "X joined your world" in the chat with an Invite-to-party card (12 s) and a pulse
 *    on the Party button; "X left your world" when they go. ?joincard=0 = no card or notices.
 *  • VISIBLE: an "Enter to chat" bar stays on screen (desktop); another player's message lights it up
 *    and puts a red dot on the phone Chat / Menu button until chat is opened.
 *  • ENTER opens chat on desktop again (the input row could not take focus while hidden).
 *  • WORLD CHAT: a Here / 🌍 World switch next to the input (or "/w message") posts to everyone online,
 *    2 messages per hero every 5 minutes, Level 5+; lines arrive with the 20 s presence ping.
 *    ?worldchat=0 hides it; WORLD_CHAT=false on the server turns it off for everyone.
 *  Off switch: ?chatsafe=0 (the old chat, still hidden in portal builds).
 * ============================================================================= */
(function () {
  'use strict';
  if (/[?&]chatsafe=0\b/.test(location.search)) return;
  const GP = typeof ChronoRiftCoOpGame !== 'undefined' && ChronoRiftCoOpGame.prototype;
  if (!GP) return;

  // ---------------------------------------------------------------------------------------------
  // Word filter: whole words, with common letter swaps (a→@/4, e→3, i→1/!, o→0, s→$/5) and
  // stretched letters ("fuuuck"). Words are listed as their root; common endings are covered.
  // ---------------------------------------------------------------------------------------------
  const ROOTS = ['fuck', 'fuk', 'fck', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'cunt', 'dick', 'cock',
    'pussy', 'asshole', 'arsehole', 'bastard', 'slut', 'whore', 'wanker', 'twat', 'prick', 'dildo', 'porn', 'porno',
    'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'spastic', 'tranny', 'chink', 'gook', 'kike', 'spic',
    'wetback', 'coon', 'paki', 'dyke', 'rape', 'rapist', 'pedo', 'pedophile', 'nazi', 'hitler', 'kys', 'killyourself',
    'stfu', 'wtf', 'milf', 'cum', 'jizz', 'penis', 'vagina', 'boobs', 'tits', 'horny', 'sex', 'sexy', 'nude', 'nudes',
    'puta', 'mierda', 'pendejo', 'cabron', 'scheisse', 'merde', 'putain', 'connard', 'cazzo', 'vaffanculo', 'kontol',
    'anjing', 'puki', 'lanjiao', 'cibai', 'pukimak'];
  const SWAP = { a: '[a@4]', e: '[e3]', i: '[i1!l|]', o: '[o0]', s: '[s$5z]', t: '[t7+]', u: '[uv]', g: '[g9]', b: '[b8]' };
  const ENDINGS = '(?:s|es|ed|er|ers|ing|in|y|ies|z)?';
  const rootRe = (w) => w.split('').map((c) => (SWAP[c] || c.replace(/[^a-z0-9]/g, '\\$&')) + '+').join('[\\W_]*');
  const EXACT = new Set(['spic', 'fag', 'coon', 'paki', 'cum', 'kys', 'gook', 'coon']);   // whole word only (spicy, cumin…)
  const BAD = new RegExp('(^|[^a-z0-9])(?:(?:' + ROOTS.filter((w) => !EXACT.has(w)).map(rootRe).join('|') + ')' + ENDINGS
    + '|(?:' + [...EXACT].map(rootRe).join('|') + '))(?=$|[^a-z0-9])', 'gi');
  function clean(text) {
    return String(text == null ? '' : text).replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
      .replace(BAD, (m, pre) => pre + '*'.repeat(Math.max(3, m.length - pre.length)));
  }
  window.CR_CHAT_CLEAN = clean;

  // V8 compiles the long filter separately for one-byte and two-byte strings.
  // Spread both first uses over loading/menu idle time, before the first zone notice.
  const warmFilter = (sample, next) => {
    const run = () => { clean(sample); if (next) next(); };
    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1800 });
    else setTimeout(run, 120);
  };
  warmFilter('World', () => warmFilter('\u2605 Meadow'));

  // ---------------------------------------------------------------------------------------------
  // CrazyGames "disable chat" setting
  // ---------------------------------------------------------------------------------------------
  const CG = window.CrazyGames && window.CrazyGames.SDK;
  let off = false;
  function applyOff() { document.body && document.body.classList.toggle('cr-chat-off', off); }
  function readSetting(st) { off = !!(st && st.disableChat); applyOff(); }
  if (CG && window.CR_BOOT && window.CR_BOOT.then) {
    window.CR_BOOT.then(() => {
      if (!window.CR_CG || !window.CR_CG.ready) return;
      try { readSetting(CG.game.settings); } catch (e) { /* older SDK */ }
      try { CG.game.addSettingsChangeListener(readSetting); } catch (e) { /* older SDK */ }
    }).catch(() => {});
  }

  const css = `
  html.cr-offline body:not(.cr-chat-off) #chat-panel { display: block !important; }
  body.cr-chat-off #chat-panel { display: none !important; }
  /* Enter couldn't open chat on desktop: the input row was display:none until it had focus, and a hidden
     input can't take focus. Keep it laid out but invisible (mmo_ui.js fades it in on focus / hover). */
  html body:not(.touch-ui) #chat-panel:not(:focus-within):not(:hover) .chat-input-row { display: flex; }
  /* make chat obvious: the input box stays visible as an "Enter to chat" bar (was invisible until hovered) */
  html body:not(.touch-ui) #chat-panel .chat-input-row { opacity: .92; }
  html body:not(.touch-ui) #chat-panel:not(:focus-within) .chat-input-row .mini-btn { display: none; }
  html body:not(.touch-ui) #chat-panel:not(:focus-within) #chat-input { background: rgba(12,15,24,.62) !important; border: 1px solid rgba(232,196,118,.38) !important;
    border-radius: 8px !important; padding: 6px 10px !important; color: #F5F2EB !important; cursor: text; }
  html body:not(.touch-ui) #chat-panel:not(:focus-within) #chat-input::placeholder { color: rgba(243,217,138,.85); }
  #chat-panel.cr-chat-new #chat-input { border-color: #f3d98a !important; box-shadow: 0 0 0 2px rgba(243,217,138,.35), 0 0 14px rgba(243,217,138,.35); }
  #chat-log .chat-msg.cr-player { color: #fff; }
  #chat-log .chat-msg.cr-player .sender { color: #8fe3ff; }
  #mmo-quick [data-a="chat"].cr-unread, #mmo-quick [data-a="menu"].cr-unread { position: relative; }
  #mmo-quick [data-a="chat"].cr-unread::after, #mmo-quick [data-a="menu"].cr-unread::after { content: ''; position: absolute; top: 3px; right: 3px; width: 9px; height: 9px;
    border-radius: 50%; background: #ff4d5e; box-shadow: 0 0 0 2px #0c0f18; }
  #chat-log .chat-msg.chat-world { color: #ffe2a0; }
  #chat-log .chat-msg.chat-world .sender { color: #ffb347; }
  #cr-wchip { all: unset; box-sizing: border-box; cursor: pointer; flex: none; align-self: center; padding: 5px 9px; border-radius: 8px; white-space: nowrap;
    font: 800 11px 'Plus Jakarta Sans', sans-serif; letter-spacing: .03em; color: rgba(245,242,235,.8); background: rgba(12,15,24,.62); border: 1px solid rgba(245,242,235,.22); }
  #cr-wchip:hover { border-color: rgba(243,217,138,.7); color: #F3D98A; }
  #cr-wchip.on { color: #1a1408; background: linear-gradient(180deg, #ffd27a, #e09a2c); border-color: #ffd27a; }
  #chat-panel.cr-world-mode #chat-input { border-color: rgba(255,179,71,.75) !important; }
  @media (max-width: 900px), (pointer: coarse) { html.cr-offline body:not(.chat-open) #chat-panel { display: none !important; } }`;
  const s = document.createElement('style'); s.id = 'cr-chat-css'; s.textContent = css;
  (document.head || document.documentElement).appendChild(s);

  // ---------------------------------------------------------------------------------------------
  // Showing lines and bubbles
  // ---------------------------------------------------------------------------------------------
  const CLASSES = new Set(['', 'sys-loot', 'sys-boss', 'sys-synergy', 'chat-party', 'chat-world']);
  const MAX = 160;
  const recv = new Map();   // sender name -> recent arrival times
  const isRemote = (g, name) => {
    if (!g || !g.remotePeers || !name) return false;
    const n = String(name).replace(/^\[Party\]\s*/, '');
    for (const p of g.remotePeers.values()) if (p && p.name === n) return true;
    return false;
  };

  GP.addChatMessage = function (sender, message, cssClass = '') {
    if (window.CR_OFFLINE && sender === 'Realm' && /realm link/i.test(String(message))) return;   // no links in portal builds
    if (off && isRemote(this, sender)) return;
    if (isRemote(this, sender)) {
      const now = Date.now(); const k = String(sender);
      const list = (recv.get(k) || []).filter((t) => now - t < 10000);
      if (list.length >= 6) return;
      list.push(now); recv.set(k, list);
    }
    const log = document.getElementById('chat-log');
    if (!log) return;
    const div = document.createElement('div');
    div.className = 'chat-msg' + (CLASSES.has(cssClass) && cssClass ? ' ' + cssClass : '');
    const who = document.createElement('span');
    who.className = 'sender';
    who.textContent = '[' + clean(sender).slice(0, 40) + ']:';
    div.appendChild(who);
    div.appendChild(document.createTextNode(' ' + clean(message).slice(0, 400)));
    log.appendChild(div);
    while (log.childNodes.length > 80) log.removeChild(log.firstChild);
    if (isRemote(this, sender) || cssClass === 'chat-world') {
      if (cssClass !== 'chat-world') div.classList.add('cr-player');
      const panel = document.getElementById('chat-panel');
      const typing = document.activeElement && document.activeElement.id === 'chat-input';
      if (panel && !typing) {
        panel.classList.add('cr-chat-new'); clearTimeout(panel._crNewT);
        panel._crNewT = setTimeout(() => panel.classList.remove('cr-chat-new'), 6000);
      }
      if (!typing && !document.body.classList.contains('chat-open')) {
        ['#mmo-quick [data-a="chat"]', '#mmo-quick [data-a="menu"]'].forEach((q) => { const el = document.querySelector(q); if (el) el.classList.add('cr-unread'); });
      }
    }
    // Reading scrollHeight here flushes the entire HUD during zone changes.
    // Coalesce messages and scroll after the browser has laid out the frame.
    if (!log._scrollPending) {
      log._scrollPending = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        log._scrollPending = false;
        if (log.isConnected) log.scrollTop = log.scrollHeight;
      }));
    }
  };

  const origBubble = GP.showPlayerChatBubble;
  GP.showPlayerChatBubble = function (entity, message, durationMs) {
    if (off && entity && entity !== this.player) return;
    return origBubble.call(this, entity, clean(message).slice(0, MAX), durationMs);
  };

  // ---------------------------------------------------------------------------------------------
  // Sending: clean, cut and rate-limit your own message before it goes out
  // ---------------------------------------------------------------------------------------------
  function chatHint() {
    const inp = document.getElementById('chat-input'); if (!inp) return false;
    inp.placeholder = (document.body.classList.contains('touch-ui') ? '💬 Chat with players here…' : 'Enter to chat');
    inp.addEventListener('focus', () => {
      const p = document.getElementById('chat-panel'); if (p) p.classList.remove('cr-chat-new');
      document.querySelectorAll('#mmo-quick .cr-unread').forEach((el) => el.classList.remove('cr-unread'));
    });
    return true;
  }
  if (!chatHint()) document.addEventListener('DOMContentLoaded', chatHint);
  const watchOpen = () => new MutationObserver(() => { if (document.body.classList.contains('chat-open')) document.querySelectorAll('#mmo-quick .cr-unread').forEach((el) => el.classList.remove('cr-unread')); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });   // phones: the Chat button opens the panel
  if (document.body) watchOpen(); else document.addEventListener('DOMContentLoaded', watchOpen);
  const sent = [];
  const origSend = GP.sendChat;
  GP.sendChat = function (e) {
    const input = document.getElementById('chat-input');
    if (!input) return origSend.apply(this, arguments);
    const raw = input.value.trim();
    if (!raw) return origSend.apply(this, arguments);
    if (off) {
      if (e && e.preventDefault) e.preventDefault();
      input.value = ''; input.blur();
      return;
    }
    const now = Date.now();
    while (sent.length && now - sent[0] > 10000) sent.shift();
    if ((sent.length && now - sent[sent.length - 1] < 1200) || sent.length >= 5) {
      if (e && e.preventDefault) e.preventDefault();
      this.addChatMessage('System', 'Slow down a little: wait a moment before sending another message.', 'sys-boss');
      return;
    }
    sent.push(now);
    // world chat: the 🌍 World switch, or "/w message" ("/p message" stays party chat)
    const wTxt = /^\/w\s+/i.test(raw) ? raw.replace(/^\/w\s+/i, '') : (worldMode && !/^\/p\s+/i.test(raw) ? raw : null);
    if (wTxt !== null) {
      if (e && e.preventDefault) e.preventDefault();
      input.value = ''; input.blur();
      this.worldSend(clean(wTxt).slice(0, WLEN));
      return;
    }
    input.value = clean(raw).slice(0, MAX);
    return origSend.apply(this, arguments);
  };

  // ---------------------------------------------------------------------------------------------
  // World chat: announcements every hero online can read, across all rooms (cloud/signal src/world.js).
  // The server limits it to 2 messages per hero every 5 minutes (and filters words again); lines
  // arrive with the presence ping every 20 s (mmo_friends.js mpHere -> onWorldChat).
  // ---------------------------------------------------------------------------------------------
  const WLEN = 120, WLVL = 5;
  let worldMode = false;
  const mine = new Set();
  const worldOk = () => !!(window.CR_NET && CR_NET.SIGNAL_URL && window.CR_HERE_ID) && !/[?&](here|worldchat)=0\b/.test(location.search) && !(window.game && window.game._hereOff);
  const fmtWait = (s) => (s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's');
  function setWorldMode(on) {
    worldMode = !!on;
    const chip = document.getElementById('cr-wchip'), inp = document.getElementById('chat-input'), panel = document.getElementById('chat-panel');
    if (chip) { chip.classList.toggle('on', worldMode); chip.textContent = worldMode ? '🌍 World' : 'Here'; chip.title = worldMode ? 'Talking to everyone online (2 messages every 5 min). Click for players here.' : 'Talking to players in your world. Click to talk to everyone online.'; }
    if (panel) panel.classList.toggle('cr-world-mode', worldMode);
    if (inp) inp.placeholder = worldMode ? (document.body.classList.contains('touch-ui') ? '🌍 Message everyone online (2 per 5 min)' : 'To everyone online') : (document.body.classList.contains('touch-ui') ? '💬 Chat with players here…' : 'Enter to chat');
  }
  function addChip() {
    const row = document.querySelector('#chat-panel .chat-input-row'), inp = document.getElementById('chat-input');
    if (!row || !inp || document.getElementById('cr-wchip') || /[?&]worldchat=0\b/.test(location.search)) return !!row;
    const chip = document.createElement('button'); chip.type = 'button'; chip.id = 'cr-wchip';
    chip.addEventListener('mousedown', (e) => e.preventDefault());   // keep the input's focus
    chip.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const g = window.game;
      if (!worldMode && !worldOk()) { if (g) g.addChatMessage('System', "World chat isn't available right now.", 'sys-boss'); return; }
      setWorldMode(!worldMode); inp.focus();
    });
    row.insertBefore(chip, inp);
    setWorldMode(false);
    return true;
  }
  if (!addChip()) document.addEventListener('DOMContentLoaded', addChip);

  GP.worldSend = async function (text) {
    if (!text || text.replace(/[*\s]/g, '').length < 2) return;
    if (!worldOk()) { this.addChatMessage('System', "World chat isn't available right now.", 'sys-boss'); return; }
    const p = this.player || {};
    if ((p.level || 1) < WLVL) { this.addChatMessage('System', 'World chat unlocks at Level ' + WLVL + '. Chat with players here until then.', 'sys-boss'); return; }
    try {
      const r = await fetch(CR_NET.SIGNAL_URL.replace(/\/$/, '') + '/world', { method: 'POST', cache: 'no-store',
        body: JSON.stringify({ id: window.CR_HERE_ID, n: p.name, l: p.level || 1, c: p.classId, m: text }) }).then((x) => x.json());
      if (r && r.ok) { mine.add(r.id); this.addChatMessage('🌍 ' + (p.name || 'You'), r.m || text, 'chat-world'); return; }
      const why = r && r.why;
      this.addChatMessage('System', why === 'wait' ? 'World chat: you can post again in ' + fmtWait(r.wait || 60) + ' (2 messages every 5 minutes).'
        : why === 'repeat' ? 'World chat: that message was just sent.' : why === 'level' ? 'World chat unlocks at Level ' + (r.lvl || WLVL) + '.'
        : r && r.off ? 'World chat is switched off right now.' : "World chat couldn't send that.", 'sys-boss');
    } catch (err) { this.addChatMessage('System', "World chat couldn't reach the server. Try again in a moment.", 'sys-boss'); }
  };

  GP.onWorldChat = function (list, wseq) {
    let seq = this._worldSeq || 0;
    if (typeof wseq === 'number' && wseq < seq) seq = 0;   // the server was reset
    (list || []).forEach((x) => {
      if (!x || typeof x.id !== 'number' || x.id <= seq && seq) return;
      seq = Math.max(seq, x.id);
      if (off || mine.has(x.id)) return;
      const cls = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' }[x.c] || '';
      this.addChatMessage('🌍 ' + String(x.n || 'Hero').slice(0, 24) + ' · Lv ' + (x.l || 1) + (cls ? ' ' + cls : ''), String(x.m || '').slice(0, WLEN), 'chat-world');
    });
    this._worldSeq = Math.max(seq, typeof wseq === 'number' ? wseq : 0);
  };

  // ---------------------------------------------------------------------------------------------
  // Knowing who is here: "X joined your world" with an Invite button, "X left", a pulse on the
  // Party button, and the Party button itself in portal builds (mmo_offline.js used to hide it).
  // Portal builds hide the party window's realm-code / invite-link section: those links point at
  // the Vercel site, not the portal page.
  // ---------------------------------------------------------------------------------------------
  const CLASS_NAME = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' };
  const css2 = `
  #ui-quick [data-a="party"].cr-pty-pulse { animation: crPtyPulse 1.1s ease-in-out 6; }
  @keyframes crPtyPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(232,196,118,0); } 50% { box-shadow: 0 0 0 6px rgba(232,196,118,.55); } }
  #cr-join-card { position: fixed; left: 50%; top: 86px; transform: translate(-50%, -10px); z-index: 46; opacity: 0; pointer-events: none; transition: opacity .25s, transform .25s;
    display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: rgba(12,15,24,.92); border: 1px solid rgba(232,196,118,.55);
    font: 600 13px 'Plus Jakarta Sans', sans-serif; color: #F5F2EB; box-shadow: 0 8px 24px rgba(0,0,0,.45); max-width: min(92vw, 460px); }
  #cr-join-card.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  #cr-join-card b { color: #F3D98A; }
  #cr-join-card button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 8px; font: 800 12px 'Plus Jakarta Sans', sans-serif; letter-spacing: .04em; white-space: nowrap; }
  #cr-join-card .yes { background: linear-gradient(180deg, #f3d98a, #c9a452); color: #1a1408; }
  #cr-join-card .no { color: rgba(245,242,235,.6); }
  body.cr-title-on #cr-join-card, body.hs-open #cr-join-card, body.epic-cine #cr-join-card, body.cr-op-clean #cr-join-card { display: none; }
  html.cr-offline #party-modal .pt-realm, html.cr-offline #party-modal .pt-note, html.cr-offline #party-modal h3.pt-inv { display: none !important; }`;
  const s2 = document.createElement('style'); s2.id = 'cr-chat-css2'; s2.textContent = css2;
  (document.head || document.documentElement).appendChild(s2);

  if (window.CR_OFFLINE && GP.refreshPartyWindow) {
    const origRefresh = GP.refreshPartyWindow;
    GP.refreshPartyWindow = function () {
      const r = origRefresh.apply(this, arguments);
      const P = this._pty; const body = P && P.modal && P.modal.querySelector('.pt-body');
      if (body) body.querySelectorAll('h3').forEach((h) => { if (/INVITE FRIENDS/.test(h.textContent)) h.classList.add('pt-inv'); });
      if (body) body.querySelectorAll('.pt-empty').forEach((d) => { if (/Send a friend the invite link/.test(d.textContent)) d.textContent = 'Nobody else is in your world right now. When another player arrives, you can invite them here.'; });
      return r;
    };
  }

  let card = null, cardT = 0;
  function showJoinCard(game, id, pe) {
    if (!card) {
      card = document.createElement('div'); card.id = 'cr-join-card';
      card.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const g = window.game; const pid = card.dataset.id;
        if (b.classList.contains('yes') && g && g.partyInvite) g.partyInvite(pid);
        card.classList.remove('on');
      });
      document.body.appendChild(card);
    }
    card.dataset.id = id;
    card.innerHTML = '<span></span><button class="yes">Invite to party</button><button class="no">Later</button>';
    card.firstChild.innerHTML = '';
    const who = document.createElement('b'); who.textContent = clean(pe.name).slice(0, 24);
    card.firstChild.appendChild(who);
    card.firstChild.appendChild(document.createTextNode(' (Lv ' + (pe.level || 1) + ' ' + (CLASS_NAME[pe.classId] || 'hero') + ') joined your world'));
    card.classList.add('on');
    clearTimeout(cardT); cardT = setTimeout(() => card && card.classList.remove('on'), 12000);
  }

  const greeted = new Map();   // peer id -> name
  const origUpd = GP.updateMMOWorld;
  if (origUpd) GP.updateMMOWorld = function (dt) {
    const r = origUpd.apply(this, arguments);
    if (!this.isInWorld || !this.remotePeers || /[?&]joincard=0\b/.test(location.search)) return r;
    this._crJoinT = (this._crJoinT || 0) - dt;
    if (this._crJoinT > 0) return r;
    this._crJoinT = 1;
    const party = this._pty && this._pty.party;
    this.remotePeers.forEach((pe, id) => {
      if (greeted.has(id) || !pe || !pe.name || pe.name === 'Co-Op Ally') return;
      greeted.set(id, pe.name);
      const inParty = party && party.members.some((m) => m.id === id);
      this.addChatMessage('World', clean(pe.name).slice(0, 24) + ' joined your world.' + (inParty ? '' : (document.body.classList.contains('touch-ui') ? ' Tap Invite on the card to team up, or Menu → Chat to say hi.' : ' Press P or the party button to invite them. Press Enter to chat.')), 'sys-synergy');
      if (!inParty && !(party && party.leader !== this.playerToken)) showJoinCard(this, id, pe);
      const pb = document.querySelector('#ui-quick [data-a="party"]');
      if (pb) { pb.classList.remove('cr-pty-pulse'); void pb.offsetWidth; pb.classList.add('cr-pty-pulse'); }
    });
    greeted.forEach((name, id) => {
      if (this.remotePeers.has(id)) return;
      greeted.delete(id);
      this.addChatMessage('World', clean(name).slice(0, 24) + ' left your world.', 'sys-synergy');
      if (card && card.dataset.id === id) card.classList.remove('on');
    });
    return r;
  };
})();
