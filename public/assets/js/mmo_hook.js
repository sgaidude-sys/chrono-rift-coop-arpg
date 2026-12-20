/* =============================================================================
 * Chrono-Rift — reasons to keep playing (and to come back)
 *
 *  Play data (Dec 2026): phone players watched the whole Ignaroth fight, then half of the ones who
 *  left quit in the quiet hunt right after it, ~1 kill in, and none of them had tried Auto-Hunt.
 *
 *  1. AUTO OFFER   right after Ignaroth flees (mmo_prologue.js opHuntHere calls hookAutoOffer): one
 *                  big button turns Auto-Hunt on. Once per hero; it closes itself after 14 s.
 *  2. NEXT UNLOCK  the hero card always says what the next level brings (phone: beside the level,
 *                  desktop: a line under it): Ashen Steed at 5, Ember Drake at 15, Rift Incursions at
 *                  18, the Ignaroth hunt at 28, Rift Trials at 30, Paragon & World Tiers at 50. Reaching
 *                  one shows a card that says how to use it.
 *  3. WHILE AWAY   the hero keeps hunting while the player is gone: back after 30 min or more, a card
 *                  pays out gold, XP and (every 3 h) an item, for up to 12 h away. Only after the opening.
 *  4. LIVE WORLD   now and then, a small line from the real world (GET /pulse, cloud/signal fame.js):
 *                  "N heroes online right now" only when there are 5 or more, otherwise how many played
 *                  in the last 24 h (when 10 or more), and real heroes' progress with when they were last
 *                  active. Nothing is made up; with too little to say it says nothing.
 *
 *  Save: mmoState.hook = { ah: offered, away: last seen (ms), nu: last unlock level announced }
 *  Off switches: ?hook=0 (all), ?away=0, ?pulse=0.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const QP = new URLSearchParams(location.search);
  if (QP.get('hook') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { updateMMOWorld: GP.updateMMOWorld };
  const M = () => window.MMO || {};
  const touch = () => document.body.classList.contains('touch-ui');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BASE = () => ((window.CR_NET && CR_NET.SIGNAL_URL) || 'https://chrono-rift-signal.sgaidude.workers.dev').replace(/\/$/, '');
  const SITE = /crazygames/i.test(location.hostname) ? 'cg' : 'web';
  const CLS = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' };

  const UNLOCKS = [
    { lv: 5, icon: '🐎', name: 'Ashen Steed mount', short: 'Mount', how: () => (touch() ? 'Tap the 🐎 button to ride: twice as fast across the world.' : 'Press B to ride: twice as fast across the world.') },
    { lv: 15, icon: '🐉', name: 'Ember Drake (flying mount)', short: 'Flying mount', how: () => 'Fly over the world on your own drake.' },
    { lv: 18, icon: '🌀', name: 'Rift Incursions', short: 'Incursions', how: () => 'Event world bosses every 3 hours. Every hero who fights one opens a legendary chest.' },
    { lv: 28, icon: '🔥', name: 'the Ignaroth hunt', short: 'Ignaroth', how: () => 'Ignaroth waits in the Scorched Badlands. Finish what you started.' },
    { lv: 30, icon: '⚔', name: 'Rift Trials', short: 'Rift Trials', how: () => 'Timed wave runs with their own Hall of Fame.' },
    { lv: 50, icon: '🕳', name: 'the Rift Depths, Paragon & World Tiers', short: 'Rift Depths', how: () => 'An endless dungeon (its gate stands east of the Bastion walls), endless Paragon levels and harder World Tiers.' }
  ];

  let css = false;
  function ensureCss() {
    if (css) return; css = true;
    const s = document.createElement('style');
    s.textContent = `
      #cr-ahoffer { position: fixed; left: 50%; top: 56%; transform: translate(-50%, -50%) scale(.9); z-index: 3900; opacity: 0; pointer-events: none;
        width: min(340px, 88vw); padding: 16px 16px 14px; text-align: center; border-radius: 6px; transition: opacity .25s, transform .25s;
        background: linear-gradient(180deg, rgba(26,20,10,.94), rgba(12,10,8,.94)); border: 1px solid rgba(255,213,107,.6); box-shadow: 0 0 30px rgba(255,190,80,.25), 0 10px 30px rgba(0,0,0,.6); }
      #cr-ahoffer.on { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }
      #cr-ahoffer .k { font: 700 11px 'Cinzel', serif; letter-spacing: .18em; color: #c9a452; }
      #cr-ahoffer .h { font: 700 15px 'Plus Jakarta Sans', sans-serif; color: #fff2c6; margin: 6px 0 4px; }
      #cr-ahoffer .s { font: 500 12.5px/1.45 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.78); }
      #cr-ahoffer .go { all: unset; display: block; margin: 12px auto 0; padding: 13px 0; width: 100%; cursor: pointer; border-radius: 5px; box-sizing: border-box;
        font: 800 17px 'Cinzel', serif; letter-spacing: .14em; color: #2a1a00; background: linear-gradient(180deg, #ffe08a, #e0a93a); box-shadow: 0 0 18px rgba(255,200,90,.55); animation: crAhPulse 1.4s ease-in-out infinite; }
      #cr-ahoffer .no { all: unset; display: inline-block; margin-top: 10px; cursor: pointer; font: 600 12px 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.6); text-decoration: underline; }
      @keyframes crAhPulse { 0%,100% { box-shadow: 0 0 12px rgba(255,200,90,.45); } 50% { box-shadow: 0 0 26px rgba(255,200,90,.85); } }
      .cr-nu { color: #ffd56b; font-weight: 700; white-space: nowrap; }
      #ui-ident .cr-nu-line { font: 600 11px 'Plus Jakarta Sans', sans-serif; color: rgba(255,213,107,.9); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #cr-unlock, #cr-away { position: fixed; left: 50%; top: 42%; transform: translate(-50%, -50%) scale(.9); z-index: 3950; opacity: 0; pointer-events: none;
        width: min(340px, 88vw); padding: 18px 16px 14px; text-align: center; border-radius: 6px; transition: opacity .3s, transform .3s;
        background: linear-gradient(180deg, rgba(20,16,30,.95), rgba(10,8,16,.95)); border: 1px solid rgba(255,213,107,.65); box-shadow: 0 0 36px rgba(255,190,80,.3), 0 10px 30px rgba(0,0,0,.6); }
      #cr-unlock.on, #cr-away.on { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }
      #cr-unlock .k, #cr-away .k { font: 700 11px 'Cinzel', serif; letter-spacing: .2em; color: #c9a452; }
      #cr-unlock .big, #cr-away .big { font-size: 40px; margin: 6px 0 2px; }
      #cr-unlock .h, #cr-away .h { font: 700 17px 'Cinzel', serif; color: #fff2c6; margin-bottom: 6px; }
      #cr-unlock .s, #cr-away .s { font: 500 12.5px/1.5 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.8); }
      #cr-away .rw { display: flex; justify-content: center; gap: 14px; margin: 10px 0 4px; font: 700 14px 'Plus Jakarta Sans', sans-serif; color: #ffe39a; flex-wrap: wrap; }
      #cr-unlock button, #cr-away button { all: unset; display: inline-block; margin-top: 12px; padding: 10px 26px; cursor: pointer; border-radius: 5px;
        font: 800 13px 'Cinzel', serif; letter-spacing: .14em; color: #2a1a00; background: linear-gradient(180deg, #ffe08a, #e0a93a); }
      #cr-pulse { position: fixed; left: 50%; top: 22%; transform: translate(-50%, -6px); z-index: 1200; opacity: 0; pointer-events: none; max-width: min(460px, 86vw);
        padding: 6px 14px; border-radius: 14px; background: rgba(8,10,18,.62); border: 1px solid rgba(255,213,107,.25); transition: opacity .5s, transform .5s;
        font: 600 12px 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.9); text-align: center; }
      #cr-pulse.on { opacity: 1; transform: translate(-50%, 0); }
      body.touch-ui #cr-pulse { top: 47%; font-size: 11.5px; max-width: 80vw; }
    `;
    document.head.appendChild(s);
  }
  function state(g) {
    const st = g.mmoState; if (!st) return null;
    return st.hook || (st.hook = { ah: 0, away: 0, nu: 0 });
  }
  // the opening is over (no first-fight scripting left to step on)
  function pastOpening(g) {
    if (g._op) return false;
    const op = g.mmoState && g.mmoState.opening;
    return !op || !op.stage || op.stage >= 7;
  }
  function busy(g) {
    return g.cutsceneActive || g.mmoState?.endingPending || performance.now()<g._cineHandoffUntil || g.isAnyModalOpen || !!document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc, #cr-wtp.on, #cr-unlock.on, #cr-away.on, #cr-ahoffer.on, #cr-bye, #cr-dp-inv, #cr-dp-card');
  }

  Object.assign(GP, {
    // ---- 1. one big button for Auto-Hunt, right after Ignaroth flees ---------------------------------
    hookAutoOffer() {
      const H = state(this);
      if (!H || H.ah || (this._ah && this._ah.on) || !this.autoHuntAvailable || !this.autoHuntAvailable()) return;
      H.ah = 1; if (this.saveMMOState) this.saveMMOState();
      ensureCss();
      let c = document.getElementById('cr-ahoffer');
      if (!c) { c = document.createElement('div'); c.id = 'cr-ahoffer'; document.body.appendChild(c); }
      const away = QP.get('away') !== '0';
      c.innerHTML = `<div class="k">LET YOUR HERO FIGHT</div><div class="h">Auto-Hunt clears the vanguard for you</div>
        <div class="s">Your hero runs to each fight on its own. Use skills whenever you like${touch() ? ', or move to take over' : ' · WASD to take over'}.${away ? '<br>It even keeps hunting while you\'re away.' : ''}</div>
        <button type="button" class="go">⚔ AUTO-HUNT${touch() ? '' : ' [6]'}</button><button type="button" class="no">I'll fight myself</button>`;
      const close = () => { c.classList.remove('on'); clearTimeout(this._ahOfferT); };
      const stop = (e) => e.stopPropagation();
      c.querySelectorAll('button').forEach((b) => ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, stop)));
      c.querySelector('.go').addEventListener('click', (e) => { e.stopPropagation(); close(); if (this.toggleAutoHunt) this.toggleAutoHunt(true); });
      c.querySelector('.no').addEventListener('click', (e) => { e.stopPropagation(); close(); });
      requestAnimationFrame(() => c.classList.add('on'));
      if (this.haptic) this.haptic(18);
      clearTimeout(this._ahOfferT); this._ahOfferT = setTimeout(close, 14000);
    },

    // ---- 2. the next thing a level brings ------------------------------------------------------------
    hookNextUnlock() {
      const p = this.player; if (!p) return;
      const L = p.level || 1;
      const nx = UNLOCKS.find((u) => u.lv > L);
      const key = (nx ? nx.lv : 0) + ':' + L + ':' + (touch() ? 1 : 0);
      const phoneLine = document.querySelector('.hero-sub-line');
      let span = phoneLine && phoneLine.querySelector('.cr-nu');
      const ident = document.getElementById('ui-ident');
      let line = ident && ident.querySelector('.cr-nu-line');
      if (this._nuKey === key && (!phoneLine || span) && (!ident || line || !nx)) return;
      this._nuKey = key;
      ensureCss();
      const showIt = nx && pastOpening(this);
      if (phoneLine) {
        if (!span) { span = document.createElement('span'); span.className = 'cr-nu'; phoneLine.appendChild(span); }
        span.textContent = showIt ? ` · ${nx.icon} ${nx.short} at Lv ${nx.lv}` : '';
      }
      if (ident) {
        if (!line) { line = document.createElement('div'); line.className = 'cr-nu-line'; const sub = ident.querySelector('.sub'); if (sub && sub.nextSibling) ident.insertBefore(line, sub.nextSibling); else ident.appendChild(line); }
        const left = nx ? nx.lv - L : 0;
        line.textContent = showIt ? `Next: ${nx.icon} ${nx.name} at Level ${nx.lv} · ${left} to go` : '';
        line.style.display = showIt ? '' : 'none';
      }
    },
    // a level that unlocks something: say so, and how to use it
    hookUnlockCheck() {
      const H = state(this), p = this.player; if (!H || !p) return;
      const L = p.level || 1;
      if (!H.nu) { H.nu = L; return; }                                        // first look at this hero: nothing to celebrate
      if (L <= H.nu) return;
      const got = UNLOCKS.filter((u) => u.lv > H.nu && u.lv <= L);
      if (!got.length) { H.nu = L; return; }
      if (busy(this)) return;                                                 // try again in a moment
      H.nu = L; if (this.saveMMOState) this.saveMMOState();
      const u = got[got.length - 1];
      if (u.lv >= 50 && this.dpInvite && this.dpInvite('unlock')) return;    // Level 50: the Rift Depths invitation instead
      ensureCss();
      let c = document.getElementById('cr-unlock');
      if (!c) { c = document.createElement('div'); c.id = 'cr-unlock'; document.body.appendChild(c); }
      const nx = UNLOCKS.find((x) => x.lv > L);
      c.innerHTML = `<div class="k">UNLOCKED AT LEVEL ${u.lv}</div><div class="big">${u.icon}</div><div class="h">${esc(u.name.charAt(0).toUpperCase() + u.name.slice(1))}</div>
        <div class="s">${esc(u.how())}${nx ? `<br><br>Next: ${nx.icon} ${esc(nx.name)} at Level ${nx.lv}` : ''}</div><button type="button">GOT IT</button>`;
      const b = c.querySelector('button');
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation()));
      b.addEventListener('click', (e) => { e.stopPropagation(); c.classList.remove('on'); });
      requestAnimationFrame(() => c.classList.add('on'));
      clearTimeout(this._unlockT); this._unlockT = setTimeout(() => c.classList.remove('on'), 9000);
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio not ready */ } }
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.7, 0xffd56b);
      if (this.haptic) this.haptic([14, 24, 22]);
    },

    // ---- 3. the hero keeps hunting while the player is away --------------------------------------------
    hookAwayCheck() {
      if (QP.get('away') === '0') return;
      const H = state(this), p = this.player; if (!H || !p) return;
      const now = Date.now();
      if (!this._awayChecked) {
        if (!pastOpening(this) || busy(this)) return;                       // wait for a calm moment after entering
        this._awayChecked = true;
        const last = H.away || 0;
        H.away = now; if (this.saveMMOState) this.saveMMOState();
        const ms = now - last;
        if (!last || ms < 30 * 60000 || ms > 60 * 86400000) return;          // nothing saved yet, too short, or a clock jump
        const hrs = Math.min(12, ms / 3600000), L = p.level || 1;
        const need = (M().xpToNext ? M().xpToNext(L) : 100 * L) || 100;
        const gold = Math.round(hrs * (30 + L * 10));
        const xp = L >= ((M().WORLD && M().WORLD.levelCap) || 50) ? 0 : Math.round(Math.min(need * 0.9, need * 0.12 * hrs));   // never a whole level
        const items = Math.min(3, Math.floor(hrs / 3));
        this.hookAwayCard(ms, gold, xp, items);
        return;
      }
      // remember when the hero was last here (saved with the regular saves; every 20 s at most)
      if (now - (this._awaySaveT || 0) > 20000) { this._awaySaveT = now; H.away = now; }
    },
    hookAwayCard(ms, gold, xp, items) {
      ensureCss();
      let c = document.getElementById('cr-away');
      if (!c) { c = document.createElement('div'); c.id = 'cr-away'; document.body.appendChild(c); }
      const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
      const away = h >= 12 ? '12h+' : (h ? `${h}h ${m}m` : `${m}m`);
      c.innerHTML = `<div class="k">WHILE YOU WERE AWAY</div><div class="big">⚔</div><div class="h">Your hero kept hunting</div>
        <div class="s">${esc(away)} in the wilds${h >= 12 ? ' (12 h counted at most)' : ''}</div>
        <div class="rw"><span>🪙 +${gold}</span>${xp ? `<span>✦ +${xp} XP</span>` : ''}${items ? `<span>🎁 ${items} item${items > 1 ? 's' : ''}</span>` : ''}</div>
        <button type="button">CLAIM</button>`;
      const b = c.querySelector('button');
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation()));
      b.addEventListener('click', (e) => {
        e.stopPropagation(); c.classList.remove('on');
        const p = this.player;
        p.gold = (p.gold || 0) + gold;
        if (xp && this.gainXP) this.gainXP(xp, true);
        for (let i = 0; i < items; i++) {
          try { const it = this.generateItem({ ilvl: Math.max(1, p.level || 1), rarity: i === items - 1 && items === 3 ? 'epic' : 'rare', cls: p.classId }); this.pickupItem(it); } catch (err) { /* bag full */ }
        }
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.7, 0xffd56b);
        if (this.audio && this.audio.playUI) { try { this.audio.playUI('loot'); } catch (err) { /* audio */ } }
        if (this.addChatMessage) this.addChatMessage('System', `⚔ Your hero hunted while you were away: +${gold} gold${xp ? `, +${xp} XP` : ''}${items ? `, ${items} item${items > 1 ? 's' : ''}` : ''}.`, 'sys-loot');
        if (this.updateHUD) { try { this.updateHUD(); } catch (err) { /* hud */ } }
        if (this.saveMMOState) this.saveMMOState();
      });
      requestAnimationFrame(() => c.classList.add('on'));
    },

    // ---- 4. a glimpse of the real world, never a made-up number --------------------------------------
    hookPulseLines(d) {
      const me = (this.player && this.player.name || '').toLowerCase();
      const ago = (ms) => (ms < 120000 ? 'just now' : ms < 3600000 ? `${Math.round(ms / 60000)}m ago` : `${Math.round(ms / 3600000)}h ago`);
      const out = [];
      if (d.now >= 5) out.push(`🟢 ${d.now} heroes online right now`);
      else if (d.d1 >= 10) out.push(`🌍 ${d.d1} heroes played Chrono-Rift in the last 24 hours`);
      (d.feed || []).forEach((r) => {
        if (!r || !r.name || String(r.name).toLowerCase() === me) return;
        let what = `Level ${r.lvl} ${CLS[r.cls] || 'hero'}`;
        if (r.lvl >= 50 && r.par) what = `Paragon ${r.par} ${CLS[r.cls] || 'hero'}`;
        if (r.wt >= 2) what += ` · World Tier ${r.wt}`;
        else if (r.tr >= 1) what += ` · Rift Trial ${r.tr}`;
        out.push(`⚔ ${r.name} · ${what} · active ${ago(r.ago || 0)}`);
      });
      return out;
    },
    hookPulse(dt) {
      if (QP.get('pulse') === '0' || !window.fetch) return;
      const P = this._pulse || (this._pulse = { t: 0, next: 60, shown: 0, lines: [], i: 0, fetchT: 0 });
      P.t += dt;
      // fetch once on entry, then every 5 minutes
      if (!P.busy && (P.fetchT === 0 || P.t - P.fetchT > 300)) {
        P.busy = true; P.fetchT = P.t || 0.001;
        fetch(`${BASE()}/pulse?site=${SITE}`).then((r) => r.json()).then((d) => { P.lines = this.hookPulseLines(d || {}); P.i = 0; }).catch(() => { /* offline: say nothing */ }).finally(() => { P.busy = false; });
      }
      if (P.t < P.next || P.shown >= 6 || !P.lines.length || !pastOpening(this) || busy(this)) return;
      // never mid-fight: no live monster within 14 m
      const p = this.player;
      if ((this.monsters || []).some((m) => !m.dead && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 14)) { P.next = P.t + 8; return; }
      P.next = P.t + 170; P.shown++;
      ensureCss();
      let el = document.getElementById('cr-pulse');
      if (!el) { el = document.createElement('div'); el.id = 'cr-pulse'; document.body.appendChild(el); }
      el.textContent = P.lines[P.i % P.lines.length]; P.i++;
      el.classList.add('on');
      clearTimeout(this._pulseT); this._pulseT = setTimeout(() => el.classList.remove('on'), 6500);
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld || !this.player) return r;
      try {
        this._hookT = (this._hookT || 0) + (dt || 0.016);
        if (this._hookT >= 1) {
          const d = this._hookT; this._hookT = 0;
          this.hookNextUnlock();
          if (pastOpening(this)) this.hookUnlockCheck();
          this.hookAwayCheck();
          this.hookPulse(d);
        }
      } catch (e) { if (!this._hookErr) { this._hookErr = true; console.warn('[hook]', e); } }
      return r;
    }
  });
  // leaving: remember the time, so the away reward counts from here
  const bye = () => { try { const g = window.game; const H = g && g.isInWorld && state(g); if (H && g._awayChecked) { H.away = Date.now(); if (g.saveMMOState) g.saveMMOState(); } } catch (e) { /* leaving anyway */ } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') bye(); });
  window.addEventListener('pagehide', bye);
})();
