/* =============================================================================
 * Chrono-Rift — reasons to come back tomorrow (retention phase 3)
 *
 *  • LYRA'S SUPPLY CACHE, a 7-day login track: one step per day played (missing a day never
 *    resets it). Rewards climb from gold and potions to a guaranteed Legendary on day 7, then the
 *    week repeats. The card opens by itself once a day (after the opening), and the quest
 *    tracker always shows today's claim or tomorrow's reward.
 *  • TOMORROW'S GIFT: the card used to wait for level 5, which one new player in eight reaches, so almost nobody knew there
 *    was a tomorrow. Now Lyra hands over day 1 as the hero leaves the town for the first hunt, and shows what she keeps for
 *    day 2: a Legendary look for the weapon in this hero's hand (mmo_weaponlooks.js). It opens as soon as they are back,
 *    whatever their level. No fight, story scene or key press is interrupted on the first day.
 *  • DAILY BOUNTY CHEST: finish 3 bounties in a day for a bonus chest. Days in a row build a
 *    streak; each streak day adds Rift shards (up to 7).
 *  Progress is per player (not per hero) in localStorage `cr_daily_v1`; portal builds mirror
 *  every cr_* key to the CrazyGames Data module, so it follows the player's account.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const KEY = 'cr_daily_v1';
  const CHEST_BOUNTIES = 3;

  const dayKey = (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
  const load = () => { try { return Object.assign({ step: 0, claimed: '', shown: '', bDay: '', bCount: 0, chestDay: '', streak: 0 }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { step: 0, claimed: '', shown: '', bDay: '', bCount: 0, chestDay: '', streak: 0 }; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } };

  const RAR = ['', 'common', 'rare', 'epic', 'legendary', 'mythic'], escT = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  // the week's rewards (scaled by level where it matters)
  const DAYS = [
    { icon: '💰', img: 'ui_coin', name: 'Gold & Potions', give(g, L) { const n = 100 + L * 20; g.player.gold += n; g.player.potions = (g.player.potions || 0) + 3; return `+${n} gold · +3 potions`; } },
    { icon: '🗡️', img: 'gear_sword', col: '#5aa9ff', name: 'Rare Gear', give(g, L) { return g.dlyItem('rare', L); } },
    { icon: '🌀', img: 'ui_portal', name: 'Free Rift Pull', give(g) { g.grantFreeRiftPull ? g.grantFreeRiftPull('Supply Cache') : (g.sigilAdd && g.sigilAdd(1, 'Supply Cache')); return '+1 free Rift Cache pull'; } },
    { icon: '💠', img: 'ui_shard', col: '#5fd3ff', name: 'Rift Shards', give(g, L) { const n = 150 + L * 25; g.player.shards = (g.player.shards || 0) + 10; g.player.gold += n; return `+10 shards · +${n} gold`; } },
    { icon: '🟣', img: 'gear_chest', col: '#b266ff', name: 'Epic Gear', give(g, L) { return g.dlyItem('epic', L); } },
    { icon: '🌀', img: 'ui_sigil', col: '#c07bff', name: '2 Free Pulls', give(g) { for (let i = 0; i < 2; i++) { if (g.grantFreeRiftPull) g.grantFreeRiftPull(i ? null : 'Supply Cache'); else if (g.sigilAdd) g.sigilAdd(1, 'Supply Cache'); } return '+2 free Rift Cache pulls'; } },
    { icon: '🟠', img: 'gear_chest_loot', col: '#ffcf5a', name: 'LEGENDARY', give(g, L) { return g.dlyItem('legendary', L + 1); } }
  ];

  const CSS = `
  #cr-daily { position: fixed; inset: 0; z-index: 4200; display: none; align-items: center; justify-content: center; background: rgba(4,6,12,.8); }
  #cr-daily.on { display: flex; animation: crDlyIn .35s ease; }
  @keyframes crDlyIn { from { opacity: 0; } }
  #cr-daily .card { box-sizing: border-box; width: min(660px, calc(100vw - 28px)); max-height: calc(100vh - 16px); overflow-y: auto; padding: 20px 20px 18px; border-radius: 3px; color: #F5F2EB; text-align: center;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(180deg, rgba(18,22,32,.98), rgba(10,12,18,.99));
    border: 1px solid rgba(154,164,184,.22);
    box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.14), 0 28px 72px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.09), inset 0 0 0 1px rgba(0,0,0,.65);
    font-family: 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-daily .k { font: 800 10.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .34em; color: #D4AF37; }
  #cr-daily h3 { margin: 5px 0 4px; font: 600 20px 'Cinzel', serif; letter-spacing: .14em; color: #ebd396; }
  #cr-daily .sub { font-size: 12.5px; color: rgba(245,242,235,.72); margin-bottom: 14px; }
  #cr-daily .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; }
  #cr-daily .d { position: relative; padding: 9px 4px 8px; border-radius: 3px; background: rgba(8,11,18,.74); border: 1px solid rgba(255,255,255,.08); display: flex; flex-direction: column; align-items: center; gap: 5px; }
  #cr-daily .d .n { font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.6); }
  #cr-daily .d .i { width: 42px; height: 42px; border-radius: 3px; overflow: hidden; border: 1px solid var(--dc, rgba(255,255,255,.16)); background: #090c14; }
  #cr-daily .d .i img { width: 100%; height: 100%; object-fit: cover; display: block; }
  #cr-daily .d .t { max-width: 100%; overflow-wrap: anywhere; font: 600 11px/1.25 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.88); }
  #cr-daily .d.got { opacity: .45; }
  #cr-daily .d.got::after { content: '✓'; position: absolute; top: 3px; right: 6px; font: 900 12px Inter, sans-serif; color: #5be39b; }
  #cr-daily .d.now { border-color: #d8b45a; outline: 1px solid rgba(216,180,90,.45); outline-offset: 2px; background: #211b10; }
  #cr-daily .d.now .n { color: #f3d99a; }
  #cr-daily .d.next { border-color: rgba(201,169,104,.38); }
  #cr-daily .d.next .n { color: #e6e1d6; }
  #cr-daily .d.big .t { color: #ffd56b; }
  #cr-daily .msg { min-height: 18px; margin-top: 12px; font: 700 13px/1.4 'Plus Jakarta Sans', Inter, sans-serif; color: #f0dcae; }
  #cr-daily .msg .it { display: inline-flex; align-items: center; gap: 11px; text-align: left; max-width: 100%; }
  #cr-daily .msg .it img { width: 42px; height: 42px; flex: none; border: 1px solid var(--rc); background: #090c14; }
  #cr-daily .msg .it b { color: var(--rc); overflow-wrap: anywhere; }
  #cr-daily .msg .it small { display: block; font-size: 11.5px; font-weight: 500; color: #a9aebb; }
  #cr-daily .btns { margin-top: 12px; display: flex; gap: 10px; justify-content: center; }
  #cr-daily button { all: unset; cursor: pointer; padding: 10px 24px; border-radius: 2px; font: 600 12px 'Cinzel', serif; letter-spacing: .16em; touch-action: manipulation; transition: background .18s ease, border-color .18s ease, color .18s ease, box-shadow .18s ease; }
  #cr-daily .claim { color: #f5e2ae; background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28); text-shadow: 0 1px 2px rgba(0,0,0,.85); }
  #cr-daily .claim:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2; }
  #cr-daily .close { color: #e6e1d6; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; letter-spacing: .08em; border: 1px solid rgba(154,164,184,.28); background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); box-shadow: 0 2px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.1); }
  #cr-daily .close:hover { border-color: rgba(201,164,82,.7); color: #f6e7be; }
  @media (max-width: 520px) {
    #cr-daily .days { grid-template-columns: repeat(4, 1fr); }
    #cr-daily h3 { font-size: 18px; }
  }
  @media (max-height: 420px) { #cr-daily .card { padding: 12px 18px; } #cr-daily .sub { margin-bottom: 8px; } #cr-daily .msg { margin-top: 8px; } #cr-daily .btns { margin-top: 8px; } }
  #cr-gift { position: fixed; left: calc(18px + env(safe-area-inset-left)); top: 30%; z-index: 45; width: 218px; box-sizing: border-box; padding: 14px 14px 13px; pointer-events: none; text-align: center;
    color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, sans-serif; background: linear-gradient(168deg, rgba(20,20,30,.97), rgba(9,11,17,.98)); border: 1px solid rgba(212,175,55,.55); border-radius: 3px;
    box-shadow: 0 14px 34px rgba(0,0,0,.55); opacity: 0; transform: translateX(-26px); transition: opacity .5s ease, transform .5s cubic-bezier(.2,.7,.2,1); }
  #cr-gift.on { opacity: 1; transform: none; }
  #cr-gift .k { font: 600 13px 'Cinzel', serif; letter-spacing: .12em; color: #ebd396; }
  #cr-gift .p { position: relative; width: 128px; height: 128px; margin: 10px auto 9px; border: 1px solid var(--gc); border-radius: 3px; background: radial-gradient(circle at 50% 46%, color-mix(in srgb, var(--gc) 34%, #0c1018), #0a0d14 74%); }
  #cr-gift .p img { display: block; width: 100%; height: 100%; }
  #cr-gift .p b { position: absolute; left: 50%; bottom: -9px; transform: translateX(-50%); padding: 3px 10px; border-radius: 2px; background: var(--gc); color: #17100a; font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; white-space: nowrap; }
  #cr-gift .n { margin-top: 15px; font-weight: 700; font-size: 14px; color: var(--gc); }
  #cr-gift .s { margin-top: 3px; font-size: 12.5px; line-height: 1.4; color: #dcd6c8; }
  #cr-gift .t { margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(255,255,255,.12); font-size: 12px; color: #a9dfc4; }
  body.touch-ui #cr-gift { top: 20%; width: 176px; padding: 10px; } body.touch-ui #cr-gift .p { width: 84px; height: 84px; }
  @media (max-height: 560px) { #cr-gift { top: 14%; } #cr-gift .p { width: 88px; height: 88px; } }
  .cr-daily-trk { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(243,200,107,.18); font: 600 11px/1.4 'Plus Jakarta Sans', Inter, sans-serif; color: #e9e4d8; }
  .cr-daily-trk .ready { color: #ffd56b; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; pointer-events: auto; }
  .cr-daily-trk .nx { color: #7fe3ff; }
  `;

  const ensureCss = () => { if (document.getElementById('cr-daily-css')) return; const st = document.createElement('style'); st.id = 'cr-daily-css'; st.textContent = CSS; document.head.appendChild(st); };
  ensureCss();      // at load, so the loading screen can prepare how it looks (mmo_smooth.js)
  const orig = { updateMMOWorld: GP.updateMMOWorld, bountyPay: GP.bountyPay, updateStoryTrackerUI: GP.updateStoryTrackerUI };

  Object.assign(GP, {
    dlyState() { return this._dly || (this._dly = load()); },
    dlySave() { save(this.dlyState()); },
    dlyClaimable() { return this.dlyState().claimed !== dayKey(); },

    // what Lyra keeps for day 2: the Legendary look of the weapon in this hero's hand (Mythic for one who has that already)
    dlyLook() {
      const S = this.dlyState(), W = window.CR_WLOOK, p = this.player;
      if (S.step > 1 || !W || !W.img || !p || !this.mmoState || !W.HAVE[p.weaponId]) return null;
      const id = p.weaponId, t = [4, 5].find((k) => !this.lookHas(id, k));
      return t ? this.dlyLookOf(id, t) : null;
    },
    dlyLookOf(id, t) {
      const W = window.CR_WLOOK, R = (window.MMO.RARITIES || []).find((r) => r.id === RAR[t]) || {};
      return { id, t, src: W.img(id, t), col: R.color || '#ffcf5a', name: `${R.name || 'Legendary'} ${W.NAME[id]}` };
    },
    dlyDay(step) {
      const d = DAYS[step % 7], S = this.dlyState(); if (step !== 1) return d;
      const k = S.look && S.step > 1 ? this.dlyLookOf(S.look[0], S.look[1]) : this.dlyLook(); if (!k) return d;
      return { icon: '🎁', src: k.src, col: k.col, name: k.name + ' look', give: (g, L) => { const r = d.give(g, L); g.lookGive(k.id, k.t); S.look = [k.id, k.t]; g._dlyGot = g._dlyGot || {}; g._dlyGot.look = k; window.CR_RETENTION?.('gift'); return r; } };
    },
    // day 2, and the look is still waiting
    dlyGift() { return this.dlyState().step === 1 && this.dlyClaimable() && !!this.dlyLook(); },

    // day 1: on the way to the first hunt, once the arrival shot is over. A card at the edge of the screen, nothing to press
    dlyPromiseOk() {
      const S = this.dlyState(), mq = this.mmoState && this.mmoState.opening && this.mmoState.opening.mq;
      return !!mq && mq.s !== 'done' && S.step === 0 && this.dlyClaimable() && this.isInWorld && !this.cutsceneActive && !this.isAnyModalOpen && !this._lv && !this._cvS && !this._cvPending && !(this.inCove && this.inCove()) &&
        !(this._mq && this._mq.shot) && !this.player.dead && !document.body.classList.contains('cr-title-on') && !document.querySelector('.cr-eng-card, #cr-wb-card, #cr-lvl-card, #cr-bye') && !!this.dlyLook();
    },
    dlyPromiseUi(k, today) {
      ensureCss();
      const el = document.createElement('div'); el.id = 'cr-gift'; el.style.setProperty('--gc', k.col);
      el.innerHTML = `<div class="k">A gift from Lyra</div><div class="p"><img src="${k.src}" alt=""><b>Opens tomorrow</b></div><div class="n">${escT(k.name)}</div><div class="s">A new look for your weapon. Come back tomorrow and it's yours to keep.</div><div class="t">✓ Today: ${escT(today)}</div>`;
      return el;
    },
    dlyPromise() {
      const S = this.dlyState(), k = this.dlyLook(), L = this.player.level || 1; if (!k) return;
      let got = ''; try { got = DAYS[0].give(this, L); } catch (e) { console.warn('[daily]', e); }
      S.step = 1; S.claimed = S.shown = dayKey(); this.dlySave();
      this.saveMMOState && this.saveMMOState(); this.updateUI && this.updateUI();
      const el = this.dlyPromiseUi(k, got); document.body.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
      setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 700); }, 12000);
      this.audio?.playUI?.('open'); window.CR_RETENTION?.('promise');
      this._rwTrk = 0.05;
    },

    dlyItem(rarity, L) {
      const p = this.player;
      const it = this.generateItem({ ilvl: Math.max(2, L), rarity, minRarity: rarity, cls: p.classId });
      it.req = Math.min(it.req || 1, p.level || 1);
      // a reward is never lost: with the bag and the sack both full it still goes into the sack
      const S = this.mmoState, kept = this.pickupItem(it), sack = this.sackItems ? this.sackItems() : S.bag;
      if (kept === false) { sack.push(it); this.saveMMOState && this.saveMMOState(); }
      this._dlyGot = { it, at: sack !== S.bag && sack.includes(it) ? 'In your loot sack' : 'In your bag' };
      return `${it.name}`;
    },

    // not during the prologue / opening, a cutscene, a menu or a fight
    dlyEligible() {
      if (this._dp || this.mmoState?.endingPending || performance.now()<this._cineHandoffUntil || document.querySelector(
        '#cr-dp-inv, #cr-dp-card, #cr-story-ending.on, #cr-story-choice.on, #cr-wtp, #cr-wb-card, .cr-eng-card, #cr-journey.on'
      )) return false;
      if (!this.isInWorld || this.cutsceneActive || this.isAnyModalOpen || this._op || this._opOutro || !this.player || this.player.dead) return false;
      const b = document.body.classList;
      if (this._epShot || (this._ww && this._ww.choiceT)) return false;
      if (this.currentZone === 'whisperwood' && this.wwMaybeStart && this.mmoState && !this.mmoState.ww) return false;
      if (b.contains('cr-prologue') || b.contains('cr-lyra-call') || b.contains('cr-acct-on') || b.contains('cr-title-on')) return false;
      if (window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue) return false;
      if (this._lv || this._cvS || this._cvPending || (this.inCove && this.inCove())) return false;
      const st = this.mmoState && this.mmoState.opening;
      if (!this.dlyGift() && st && st.stage && st.stage < 7 && !(st.stage === 4 && (this.player.level || 1) > 5)) return false;
      const p = this.player.pos;
      if ((this.monsters || []).some(m => !m.dead && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 16)) return false;
      return true;
    },

    dlyUi() {
      let el = document.getElementById('cr-daily');
      if (el) return el;
      ensureCss();
      el = document.createElement('div'); el.id = 'cr-daily';
      el.innerHTML = '<div class="card" tabindex="-1" role="dialog" aria-label="Lyra\'s Supply Cache"><div class="k">DAILY</div><h3>LYRA\'S SUPPLY CACHE</h3><div class="sub"></div><div class="days"></div><div class="msg"></div><div class="btns"></div></div>';
      document.body.appendChild(el);
      ['pointerdown', 'wheel'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
      // Enter takes the reward, Escape puts it off, Tab stays on the card; every other key still reaches the game
      el.addEventListener('keydown', (e) => {
        const main = el.querySelector('.btns button'), on = document.activeElement === main;
        if (e.key === 'Escape') { e.preventDefault(); this.dlyClose(); }
        else if (e.key === 'Tab') { e.preventDefault(); if (main) main.focus(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat && main) main.click(); }
        else if (!(on && e.key === ' ')) return;
        e.stopPropagation();
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('button');
        if (b && b.dataset.a === 'claim') this.dlyClaim();
        else if ((b && b.dataset.a === 'close') || e.target === el) this.dlyClose();
      });
      return el;
    },

    dlyRender(msg) {
      const S = this.dlyState(), el = this.dlyUi();
      const can = this.dlyClaimable();
      const week = Math.floor((can ? S.step : S.step - 1) / 7);
      const cur = can ? S.step % 7 : (S.step - 1) % 7;          // today's tile
      el.querySelector('.sub').textContent = can
        ? `Day ${S.step + 1}${week ? ` · Week ${week + 1}` : ''} · one reward for every day you play`
        : `Claimed! Come back tomorrow for ${this.dlyDay(S.step).icon} ${this.dlyDay(S.step).name}`;
      if (this.dlyGift()) el.querySelector('.sub').textContent = `Lyra kept it for you: a ${this.dlyLook().name} look, and a piece of Rare gear`;
      const nextIdx = can ? cur + 1 : (cur + 1) % 7;               // 7 = none (today is day 7)
      el.querySelector('.days').innerHTML = DAYS.map((d, i) => {
        d = this.dlyDay(week * 7 + i);
        const got = (i < cur || (!can && i === cur)) && !(!can && i === nextIdx);
        const cls = ['d', got ? 'got' : '', can && i === cur ? 'now' : '', i === nextIdx ? 'next' : '', i === 6 ? 'big' : ''].join(' ');
        const lbl = can && i === cur ? 'Today' : (i === nextIdx ? 'Tomorrow' : `Day ${i + 1}`);
        const st = d.col ? ` style="--dc:${d.col}"` : '';
        return `<div class="${cls}"${st}><div class="n">${lbl}</div><div class="i"><img src="${d.src || `${ICON_BASE}${d.img}.webp`}" alt="" decoding="async"/></div><div class="t">${d.name}</div></div>`;
      }).join('');
      const line = el.querySelector('.msg'), got = msg && this._dlyGot; line.textContent = msg || '';
      if (got && got.it) {
        const R = (window.MMO.RARITIES || []).find((r) => r.id === got.it.rarity) || {}, esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
        line.innerHTML = `<span class="it" style="--rc:${R.color || '#f0dcae'}">${this.lootIcon ? `<img src="${this.lootIcon(got.it)}" alt=""/>` : ''}<span><b>${esc(got.it.name)}</b><small>${esc(R.name || '')} · ${got.at}</small></span></span>`;
      }
      if (got && got.look) line.innerHTML = `<span class="it" style="--rc:${got.look.col};margin-right:26px"><img src="${got.look.src}" alt=""/><span><b>${escT(got.look.name)} look</b><small>Yours to keep · you're wearing it now</small></span></span>` + (got.it ? line.innerHTML : '');
      const kb = document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON' && document.activeElement.matches(':focus-visible');
      el.querySelector('.btns').innerHTML = can
        ? '<button data-a="claim" class="claim">CLAIM</button>'
        : '<button data-a="close" class="close">SEE YOU TOMORROW</button>';
      if (el.classList.contains('on')) (kb ? el.querySelector('.btns button') : el.querySelector('.card')).focus({ preventScroll: true });
    },

    dlyOpen(opts) {
      // Recheck after the card queue releases an automatic offer. A player may
      // have entered combat or a story scene while the offer was waiting.
      if (opts?.auto && !this.dlyEligible()) return;
      this.audio?.prepareSfx?.('claims');
      this._dlyAfter = (opts && opts.after) || null;
      const S = this.dlyState(); S.shown = dayKey(); this.dlySave();
      this.dlyRender();
      const el = this.dlyUi(), a = document.activeElement; el.classList.add('on');
      if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) el.querySelector('.card').focus({ preventScroll: true });      // not while the player is typing
      if (this.audio && this.audio.playUI) this.audio.playUI('open');
    },

    dlyClose() {
      const el = document.getElementById('cr-daily');
      if (el) { if (el.contains(document.activeElement)) document.activeElement.blur(); el.classList.remove('on'); }
      const f = this._dlyAfter; this._dlyAfter = null;
      if (f) setTimeout(f, 300);
    },

    dlyClaim() {
      if (!this.dlyClaimable()) return;
      const S = this.dlyState(), d = this.dlyDay(S.step), L = (this.player && this.player.level) || 1;
      let got = ''; this._dlyGot = null;
      try { got = d.give(this, L); } catch (e) { console.warn('[daily]', e); }
      S.step++; S.claimed = dayKey(); this.dlySave();
      this.saveMMOState && this.saveMMOState();
      this.updateUI && this.updateUI();
      const p = this.player;
      if (this.vfxPillar && p) this.vfxPillar(p.pos.clone(), 12, 1.4, 0xffd56b, 0xffffff, 0);
      if (!this.audio?.playClaim?.('rc_daily')) this.audio?.playLootChime?.();
      if (this.haptic) this.haptic([16, 30, 40]);
      if (S.step % 7 === 0 && window.CR_HAPPY) window.CR_HAPPY();
      this.dlyRender(`${d.icon} ${got}`);
      this._rwTrk = 0.05;
    },

    // ---- daily bounty chest + streak --------------------------------------------------------------
    bountyPay(b) {
      const r = orig.bountyPay ? orig.bountyPay.apply(this, arguments) : undefined;
      try {
        const S = this.dlyState(), today = dayKey();
        if (S.bDay !== today) { S.bDay = today; S.bCount = 0; }
        S.bCount++;
        if (S.bCount >= CHEST_BOUNTIES && S.chestDay !== today) {
          S.streak = S.chestDay === yesterday() ? (S.streak || 0) + 1 : 1;
          S.chestDay = today;
          const p = this.player, L = p.level || 1, extra = Math.min(7, S.streak);
          const it = this.generateItem({ ilvl: L + 1, minRarity: 'epic', rarity: 'epic', cls: p.classId });
          this.spawnItemDrop ? this.spawnItemDrop(p.pos.clone(), it, Math.round(L * 20), null) : this.pickupItem(it);
          p.shards = (p.shards || 0) + 2 + extra;
          if (this.epicCallout) this.epicCallout(S.streak > 1 ? `DAILY CHEST · ${S.streak}-DAY STREAK!` : 'DAILY CHEST!', '#ffd56b');
          this.addChatMessage && this.addChatMessage('Daily', `☀️ Daily bounty chest! Epic gear + ${2 + extra} shards. Streak: ${S.streak} day${S.streak > 1 ? 's' : ''}. Come back tomorrow to keep it going.`, 'sys-loot');
        }
        this.dlySave();
      } catch (e) { console.warn('[daily]', e); }
      return r;
    },

    // ---- quest tracker lines -----------------------------------------------------------------------
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      const body = document.getElementById('story-tracker-body');
      if (!body || !this.mmoState) return r;
      const S = this.dlyState(), today = dayKey();
      const can = this.dlyClaimable();
      const nx = this.dlyDay(S.step);
      const bc = S.bDay === today ? S.bCount : 0;
      const chestDone = S.chestDay === today;
      const div = document.createElement('div'); div.className = 'cr-daily-trk';
      div.innerHTML = (can
        ? `<div class="ready" data-dly="1">🎁 Daily reward ready: Day ${S.step + 1}, ${nx.icon} ${nx.name}</div>`
        : `<div>🎁 <span class="nx">Tomorrow: ${nx.icon} ${nx.name}</span> (day ${S.step + 1})</div>`) +
        `<div>☀️ Daily chest: ${chestDone ? '✅ claimed' : `${Math.min(bc, CHEST_BOUNTIES)}/${CHEST_BOUNTIES} bounties`}${S.streak && (chestDone || S.chestDay === yesterday()) ? ` · 🔥 ${S.streak}-day streak` : ''}</div>`;
      const ready = div.querySelector('[data-dly]');
      if (ready) ready.addEventListener('click', (e) => { e.stopPropagation(); this.dlyOpen(); });
      body.appendChild(div);
      return r;
    },

    // ---- opens itself once a day ----------------------------------------------------------------------
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this._dlyT = (this._dlyT || 0) + dt;
      if (this._dlyT < 1) return;
      this._dlyT = 0;
      const S = this.dlyState();
      if (S.step === 0 && this.dlyPromiseOk()) { if (++this._dlyCalm >= 2) { this._dlyCalm = 0; try { this.dlyPromise(); } catch (e) { S.shown = dayKey(); console.warn('[daily]', e); } } else this._dlyCalm = this._dlyCalm || 1; return; }
      if (S.shown === dayKey() || !this.dlyClaimable()) { this._dlyCalm = 0; return; }
      if (!this.dlyEligible()) { this._dlyCalm = 0; return; }
      this._dlyCalm = (this._dlyCalm || 0) + 1;
      if (this._dlyCalm >= 3) this.dlyOpen({auto:true});
    }
  });

  window.CR_DAILY = { DAYS, dayKey };
})();
