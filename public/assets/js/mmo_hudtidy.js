/* =============================================================================
 * Chrono-Rift — tidy desktop HUD: every part keeps its own place (?hudtidy=0 = off)
 *
 *  Small windows (under 1280 px wide or 640 px high) use a tighter version of the same layout.
 *   • RIGHT SIDE, from the top: zone name, climate, party, story goal, style rank, cards, loot lines.
 *     Each one starts below the one above it, so nothing is drawn on top of anything else.
 *   • ABOVE THE HOTBAR: move hints on the left, mounts on the right, one hint card over the mounts.
 *   • Skill tooltip: opens beside its own skill after a short rest of the mouse, solid, never on the vitals.
 *   • Goal arrow: stays above the vitals, its words sit on the side away from the hero.
 *   • Region title: sized to the free width right of the quest list.
 *   • Room and frame rate: only with localStorage.cr_show_fps = '1' or ?debug=1 ('cr-settings' re-reads it).
 *  Sizes come from ResizeObserver, so nothing here asks the page for a layout during play.
 *  Phones and the Shipwreck Cove opening keep their own layouts.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const QS = new URLSearchParams(location.search);
  if (QS.get('hudtidy') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const $ = (id) => document.getElementById(id);
  const TIGHT = '(max-width: 1279px), (max-height: 639px)';
  const D = 'html body:not(.touch-ui)', N = D + ':not([data-cove-shot])';

  const st = document.createElement('style'); st.id = 'cr-hudtidy-css';
  st.textContent = `
  /* ---- room and frame rate: only when asked for, in the quiet bottom corner ---- */
  body:not(.ht-fps) #ui-status { display: none !important; }
  ${D} #ui-status { top: auto; bottom: 5px; right: 10px; font-size: 9.5px; }

  /* ---- vitals: a soft ink plate, and Fortune on one line instead of two ---- */
  ${N} #ui-vitals { box-sizing: border-box; width: 312px; margin: 0 8px; padding: 5px 9px 6px; border-radius: 2px;
    background: linear-gradient(90deg, transparent, rgba(8,10,16,.62) 7%, rgba(8,10,16,.62) 93%, transparent); }
  ${N} #ui-vitals .row { margin-bottom: 4px; }
  ${N} #ui-vitals .ui-thin.fortune { height: 3px; margin: 9px 34px 0 66px; border-radius: 1px; }
  ${N} #ui-vitals .ui-thin.fortune > i { box-shadow: none; }
  ${N} #ui-vitals .fortl { height: 10px; margin-top: -7px; line-height: 10px; font-size: 9px; letter-spacing: .08em; color: #e6c988; text-shadow: 0 1px 2px #000; }

  /* ---- mounts: a small pair at the right end of the hotbar ---- */
  ${N} #skill-bar { position: relative; }
  ${N} #skill-bar > #travel-bar { position: absolute; left: auto; right: 0; bottom: calc(100% + 6px); transform: none; gap: 5px; z-index: 3; }
  ${N} #skill-bar > #travel-bar button { display: flex; align-items: center; gap: 5px; width: auto; height: 24px; padding: 0 7px; border-radius: 2px;
    background: rgba(11,14,22,.88); border-color: rgba(212,175,85,.38); box-shadow: 0 1px 4px rgba(0,0,0,.45); }
  ${N} #skill-bar > #travel-bar button:hover { transform: none; border-color: #d4af55; }
  ${N} #skill-bar > #travel-bar button.on { background: rgba(74,58,24,.94); border-color: #f0dca4; }
  ${N} #skill-bar > #travel-bar button.locked { opacity: .62; }
  ${N} #skill-bar > #travel-bar svg { width: 16px; height: 16px; }
  ${N} #skill-bar > #travel-bar :is(kbd, .lv) { position: static; transform: none; padding: 0; border: 0; background: none; font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f0dca4; }
  ${N} #skill-bar > #travel-bar .lv:empty, ${N} #skill-bar > #travel-bar .locked kbd { display: none; }

  /* ---- skill tooltip ---- */
  ${D} #skill-tooltip { position: absolute; left: var(--ht-x, 0); bottom: var(--ht-y, 100%); box-sizing: border-box; width: 316px; min-width: 0; max-width: none;
    padding: 9px 12px 10px; border-radius: 2px !important; background: #0b0e16 !important; -webkit-backdrop-filter: none; backdrop-filter: none; }
  ${D} #skill-tooltip.visible:not(.ht-in) { display: none; }
  ${D} #skill-tooltip .tip-desc { font-size: 11.5px; line-height: 1.42; color: #d9d4c7; }
  ${D}.ht-tip #hud-bottom { z-index: 60; }
  ${D}.ht-tip :is(#travel-bar, #dir-moves, #cr-goal-arrow, #cr-tal-nudge, #combat-tip, #cr-op-tip, #cr-equip-card, #interact-prompt),
  ${D}.ht-tip-l #chat-panel { visibility: hidden !important; }

  /* ---- goal arrow ---- */
  ${N} #cr-goal-arrow { transform: none; width: 0; height: 0; will-change: transform; }
  ${N} #cr-goal-arrow .a { position: absolute; left: -11px; top: -11px; border-width: 0 11px 21px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.8)); }
  ${N} #cr-goal-arrow .d { left: 20px; top: 0; transform: translateY(-50%); max-width: 150px; white-space: normal; width: max-content; line-height: 1.25; letter-spacing: .02em;
    text-shadow: 0 1px 2px #000, 0 0 3px #000; }
  ${N} #cr-goal-arrow.ht-l .d { left: auto; right: 20px; text-align: right; }
  ${N} #cr-goal-arrow.ht-u .d { left: 0; right: auto; top: auto; bottom: 17px; transform: translateX(-50%); max-width: 112px; text-align: center; font-size: 10.5px; }

  /* ---- chat ---- */
  ${D} #chat-panel:not(:focus-within) #chat-input { flex: 0 1 132px; min-width: 0; border-radius: 2px !important; }
  ${D} #chat-log .chat-msg { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 1px 6px; background: rgba(8,10,16,.5); }
  ${D} #chat-log .chat-msg.sys-boss { color: #ffb3bd; }
  ${D} #cr-wchip { border-radius: 2px; }
  ${D} #chat-panel.cr-chat-new #chat-input { box-shadow: none; }

  /* ---- "talk to" prompt: readable on bright ground ---- */
  ${N} #interact-prompt { background: rgba(11,14,22,.88) !important; border-radius: 2px; white-space: nowrap; }

  /* ---- region title ---- */
  ${N} #region-banner { --rb-w: min(760px, calc(100vw - 640px)); width: var(--rb-w); }
  ${N} #region-banner .rb-title { font-size: clamp(17px, calc(var(--rb-w) / var(--rb-n, 17) * 1.02), 46px); letter-spacing: .14em; margin-right: -.14em; text-shadow: 0 2px 3px rgba(0,0,0,.75), 0 0 14px rgba(0,0,0,.45); }
  ${N} #region-banner .rb-kicker { letter-spacing: .32em; font-size: 11px; text-shadow: 0 1px 3px #000; }
  ${N} #region-banner .rb-gem { box-shadow: none !important; }
  ${N} #region-banner .rb-sub { letter-spacing: .1em; }

  ${N}.ht-region.ht-party #style-rank { opacity: 0; }        /* no room for both beside the party */

  /* ---- right side: the starting height of each part is worked out by lanes() ---- */
  ${N} #party-frames { top: var(--ht-top, 74px); }
  ${N} #cr-story-obj { top: var(--ht-top, 74px); transform: none; box-shadow: 0 2px 8px rgba(0,0,0,.4); }
  ${N} :is(#style-rank, #style-pay) { top: var(--ht-top, 94px); right: var(--ht-right, 18px); }
  ${N} #loot-feed { top: var(--ht-top, 34%); width: min(340px, 34vw); }
  ${N} .cr-eng-card { top: var(--ht-top, 230px) !important; }
  ${N}.cr-boss-hud-on #cr-climate { top: var(--ht-top, 118px) !important; }
  ${N}.cr-climate-on:not(.cr-prologue):not(.cr-boss-hud-on) #cr-op-banner { top: var(--ht-top, 114px); }
  /* big calls (BROUGHT DOWN) stand under the boss's bar and its parts, not on them */
  ${N}.cr-boss-hud-on #epic-call { top: max(30%, 246px); }
  ${N} #loot-feed .lf { max-width: 100%; white-space: normal; text-wrap: pretty; line-height: 1.35; padding: 7px 10px 7px 24px; }
  /* one hint at a time, above the mounts */
  ${N} :is(#cr-tal-nudge, #cr-op-tip, #combat-tip, #cr-equip-card) { right: 18px; bottom: var(--ht-bot, 150px) !important; }
  ${N} #cr-pulse { left: auto !important; right: 18px !important; bottom: var(--ht-bot, 150px) !important; }
  ${N} #cr-equip-card.on { animation: htIn .24s ease-out; }
  ${N} #cr-equip-card :is(.eq-nm, .eq-sub) { white-space: normal; }
  @keyframes htIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  ${N}.cr-ingame #combat-tip.air-coach.on { top: auto; }
  ${N} .ht-wait { visibility: hidden !important; pointer-events: none !important; }
  ${N} #cr-tal-nudge.on { animation: none; box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 4px 14px rgba(0,0,0,.5); border-radius: 2px; }

  /* ---- spoken lines: beside the quest list, or above the chat on tall screens; never on the chat ---- */
  ${N} #cr-op-talk:not(.ep-caption) { border-radius: 2px; box-shadow: 0 0 0 1px rgba(4,5,9,.9), 0 8px 22px rgba(0,0,0,.5); bottom: var(--ht-talk, 200px); }
  ${N} #cr-op-talk:not(.ep-caption)::before { box-shadow: none; }
  @media (max-height: 799px) {
    ${N}:not(.cr-boss-hud-on) #cr-op-talk:not(.ep-caption) { left: 344px; top: 126px; bottom: auto; max-width: min(430px, calc(100vw - 620px)); }
    ${N}.ht-region:not(.cr-boss-hud-on) #cr-op-talk:not(.ep-caption) { top: 246px; }
    ${N}.cr-boss-hud-on #cr-op-talk:not(.ep-caption) { left: 18px; top: 214px; bottom: auto; width: 280px; min-width: 0; max-width: none; box-sizing: border-box; padding: 9px 11px 11px; gap: 10px; }
    ${N}.cr-boss-hud-on #cr-op-talk:not(.ep-caption) .pf { width: 36px; height: 36px; }
    ${N}.cr-boss-hud-on #cr-op-talk:not(.ep-caption) .nm { font-size: 10.5px; letter-spacing: .06em; white-space: normal; }
    ${N}.cr-boss-hud-on #cr-op-talk:not(.ep-caption) .tx { font-size: 12.5px; line-height: 1.4; margin-top: 3px; }
    ${N}.cr-boss-hud-on #cr-op-talk.on:not(.ep-caption) ~ #story-tracker, ${N}.cr-boss-hud-on:has(#cr-op-talk.on:not(.ep-caption)) #story-tracker { visibility: hidden !important; }
  }
  ${N} #hud-toast { border-radius: 2px; }

  @media (min-width: 1280px) and (min-height: 640px) { ${N} .zone-pill { position: relative; left: 3vw; white-space: nowrap; } }

  /* ---- small windows ---- */
  @media ${TIGHT} {
    ${N} :is(#minimap-wrap, #ui-avatar, #ui-ident) { zoom: .8; }
    ${N} #minimap-wrap { left: 23px !important; }
    ${N} #ui-avatar { left: 133px; }
    ${N} #ui-ident { left: 188px; }
    ${N} #hud-left-col { padding-top: 156px; }
    ${N} #cr-chest { left: 162px; }
    /* the zone name moves under the round buttons, in one line */
    ${N} #center-banner { left: 0; right: 0; top: 0; width: auto !important; transform: none; }
    ${N} .zone-pill { position: absolute; right: 20px; top: 62px; flex-wrap: nowrap !important; white-space: nowrap; font-size: 10px !important; letter-spacing: .1em !important; }
    ${N} .zone-pill::before, ${N} .zone-pill::after { display: none; }
    ${N} #hud-zone-level { margin: 0; font-size: 9.5px !important; letter-spacing: .02em; }
    ${N}.cr-boss-hud-on :is(.zone-pill, #ui-ident) { visibility: hidden; }
    ${N} #boss-hud { width: min(540px, calc(100vw - 460px)); margin: 62px auto 0; box-sizing: border-box; }
    /* no room beside a boss's bar: the quest list steps aside, the weather keeps its meter and its tonic */
    ${N}.cr-boss-hud-on #story-tracker { visibility: hidden !important; }
    ${N}.cr-boss-hud-on #cr-climate .nm { display: none; }
    ${N} #boss-name-label { font-size: 13.5px !important; letter-spacing: .1em !important; }
    ${N} #cr-op-banner { top: 64px; min-width: 220px; padding: 7px 16px 8px; }
    ${N}.cr-boss-hud-on #cr-op-banner { top: 186px; }
    ${N} #cr-op-banner .t { font-size: 12.5px; letter-spacing: .1em; }
    ${N}:not(.cr-boss-hud-on) #cr-climate { left: auto; right: 18px; top: var(--ht-top, 84px) !important; transform: none; }
    ${N} #cr-climate { padding: 4px 8px; font-size: 10.5px; }
    ${N} #cr-climate .bar { width: 60px; }
    ${N}.cr-climate-on:not(.cr-prologue):not(.cr-boss-hud-on) #cr-op-banner { min-width: 0; }
    ${N} #hud-toast { top: 126px !important; font-size: 11.5px; }
    ${N} #region-banner { --rb-w: calc(100vw - 332px); left: 312px; top: 112px; transform: none; }
    /* party frames or the style rank are up: the title takes the room left of them */
    ${N}.ht-side #region-banner { --rb-w: calc(100vw - 562px); }
    ${N} #cr-story-obj { padding: 6px 12px; }
    ${N} #cr-story-obj span { font-size: 10px; letter-spacing: .1em; }
    ${N} #cr-tal-nudge { padding: 6px 8px 6px 11px; gap: 7px; font-size: 11.5px; }
    ${N} .cr-eng-card { padding-top: 10px !important; padding-bottom: 10px !important; }
    ${N}:not(.cr-boss-hud-on) #cr-op-talk:not(.ep-caption) { left: 312px; top: 122px; max-width: min(430px, calc(70vw - 342px)); }
    ${N} #loot-feed { width: min(340px, 30vw); }
    ${N} #cr-op-talk:not(.ep-caption) .tx { font-size: 13.5px; }
    ${N}.cr-boss-hud-on #cr-op-talk:not(.ep-caption) { top: 178px; }
    ${N} #interact-prompt { padding: 6px 12px; font-size: 12px; }
  }
  @media (max-height: 639px) {
    ${N} #chat-panel #chat-log { max-height: 38px !important; }
    ${D} #skill-tooltip { width: 384px; padding: 6px 11px 7px; }
    ${D} #skill-tooltip .tip-head { margin-bottom: 1px; }
    ${D} #skill-tooltip .tip-meta { margin-bottom: 2px; }
    ${N} #style-rank { padding-top: 2px; padding-bottom: 3px; }
    ${N} #style-rank .l { font-size: 42px !important; }
    ${N} #style-rank .gauge { margin-top: 3px; }
    ${N} #style-rank .hits { margin-top: 3px; }
    ${N} #style-rank .pay { margin-top: 3px; }
  }`;
  document.head.appendChild(st);

  // ---- room and frame rate ----------------------------------------------------------------------
  function readFps() {
    let on = QS.get('debug') === '1';
    try { on = on || localStorage.getItem('cr_show_fps') === '1'; } catch (e) { /* storage blocked */ }
    document.body.classList.toggle('ht-fps', on);
  }
  readFps();
  window.addEventListener('cr-settings', readFps);

  // ---- lanes: heights are remembered by the observer, so placing the parts reads no layout --------
  const tightMq = matchMedia(TIGHT), size = new WeakMap(), seen = new WeakSet();
  const RIGHT = ['cr-climate', 'cr-op-banner', 'party-frames', 'cr-story-obj', 'style-rank', '.cr-eng-card', 'loot-feed'];
  const HINTS = ['cr-equip-card', 'cr-op-tip', 'combat-tip', 'cr-pulse', 'cr-tal-nudge'];      // first = most important
  const h = (el) => (el && size.get(el)) || 0;
  const setVar = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; el.style.setProperty(k, v); } };
  let barH = 76;

  function lanes() {
    const B = document.body, C = B.classList;
    if (C.contains('touch-ui') || B.dataset.coveShot) return;
    const tight = tightMq.matches, short = innerHeight < 640, boss = C.contains('cr-boss-hud-on');
    const climate = C.contains('cr-climate-on'), quiet = tight && !boss;
    let y = quiet ? 84 : 64, party = 0, side = 0, feedEnd = 0;
    const title = tight && C.contains('ht-region');            // the region title is up: cards and loot lines start below it
    for (const id of RIGHT) {
      const el = id[0] === '.' ? document.querySelector(id) : $(id);
      if (!el) continue;
      let H = h(el), low = 0;
      if (id === 'cr-climate') { if (!tight && !boss) H = 0; }
      else if (id === 'cr-op-banner') { if (!climate || boss || C.contains('cr-prologue')) H = 0; }
      else if (id === 'party-frames') party = H > 8 ? 1 : 0;
      else if (id === 'style-rank') {
        if (!el.classList.contains('on')) H = 0;
        low = short ? 0 : Math.max(88, Math.min(150, innerHeight * .13));
        // with a party on screen the rank stands to the left of their frames
        setVar(el, '--ht-right', party ? '270px' : '18px');
        const pay = $('style-pay');
        const top = Math.round(party ? (tight && boss ? 186 : quiet ? 84 : 64) : Math.max(low, y)) + 'px';
        setVar(el, '--ht-top', top); if (pay) { setVar(pay, '--ht-top', top); setVar(pay, '--ht-right', party ? '270px' : '18px'); }
        if (H) side = 1;
        if (H && !party) y = parseInt(top, 10) + H + 6;
        continue;
      } else if (id === '.cr-eng-card') low = title ? 240 : short ? 0 : 230;
      else if (id === 'loot-feed') low = title ? 240 : short ? 0 : innerHeight * .34;
      if (H && (party || id === 'cr-op-banner')) side = 1;
      const top = Math.round(Math.max(low, y));
      if (H || id === 'loot-feed') setVar(el, '--ht-top', top + 'px');
      if (H) y = top + H + 6;
      if (id === 'loot-feed' && H > 8) feedEnd = y;
    }
    if (C.contains('ht-side') !== !!side) C.toggle('ht-side', !!side);
    if (C.contains('ht-party') !== !!party) C.toggle('ht-party', !!party);
    let shown = false, feedWaits = false;
    const bottom = Math.max(tight ? 168 : 0, 22 + barH + 6 + 24 + 8);      // above the mounts, and clear of the "talk to" prompt
    for (const id of HINTS) {
      const el = $(id); if (!el) continue;
      const on = el.classList.contains('on');
      setVar(el, '--ht-bot', bottom + 'px');
      // on a short screen the loot lines can reach down here: tips let them pass, the gear offer goes first
      const meets = on && feedEnd > innerHeight - bottom - h(el), first = id === 'cr-equip-card';
      if (meets && first) feedWaits = true;
      const wait = on && (shown || (meets && !first));
      if (el.classList.contains('ht-wait') !== wait) el.classList.toggle('ht-wait', wait);
      shown = shown || (on && !wait);
    }
    const feed = $('loot-feed');
    if (feed && feed.classList.contains('ht-wait') !== feedWaits) feed.classList.toggle('ht-wait', feedWaits);
  }

  // ---- mounts live in the hotbar on desktop, on the page itself on phones -----------------------
  function homeTravel() {
    const t = $('travel-bar'), bar = $('skill-bar'); if (!t || !bar) return;
    const home = document.body.classList.contains('touch-ui') ? document.body : bar;
    if (t.parentNode !== home) home.appendChild(t);
    const ah = $('cr-ah-btn'), to = home === bar ? t : home;                             // Auto-Hunt sits beside them
    if (ah && ah.parentNode !== to) to.prepend(ah);
  }

  let ro, mo;
  function watch() {
    if (!ro) {
      ro = new ResizeObserver((list) => {
        for (const e of list) {
          const b = e.borderBoxSize && e.borderBoxSize[0], v = Math.round(b ? b.blockSize : e.contentRect.height);
          if (e.target.id === 'skill-bar') { if (v > 20) barH = v; } else size.set(e.target, v);
        }
        lanes();
      });
      mo = new MutationObserver(lanes);
      new MutationObserver(() => { homeTravel(); lanes(); }).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-cove-shot'] });
      new MutationObserver((list) => { if (list.some((m) => m.addedNodes.length)) watch(); }).observe(document.body, { childList: true });
      window.addEventListener('resize', () => { homeTravel(); lanes(); });
    }
    const add = (el) => { if (el && !seen.has(el)) { seen.add(el); ro.observe(el); if (el.id !== 'skill-bar') mo.observe(el, { attributes: true, attributeFilter: ['class'] }); } };
    add($('skill-bar')); RIGHT.concat(HINTS).forEach((id) => add(id[0] === '.' ? document.querySelector(id) : $(id)));
    homeTravel();
  }

  // ---- skill tooltip -----------------------------------------------------------------------------
  let tipT = 0, tipSlot = null, quiet = null;
  function tipOff(keep) {
    clearTimeout(tipT); quiet = keep ? tipSlot : null; if (!keep) tipSlot = null;
    const tip = $('skill-tooltip'); if (tip) tip.classList.remove('visible', 'ht-in');
    document.body.classList.remove('ht-tip', 'ht-tip-l');
  }
  const showTip = GP.showSkillTooltip;
  GP.showSkillTooltip = function (slot) {
    const tip = $('skill-tooltip');
    if (!tip || document.body.classList.contains('touch-ui')) return showTip.apply(this, arguments);
    if (slot === tipSlot) return quiet === slot || !tip.classList.contains('ht-in') ? undefined : showTip.apply(this, arguments);
    tipOff(false); tipSlot = slot;
    tipT = setTimeout(() => {
      if (tipSlot !== slot || this.isAnyModalOpen || this.cutsceneActive) return;
      showTip.call(this, slot);
      const el = document.querySelector(`#skill-bar .skill-slot[data-slot="${slot}"]`), bar = $('skill-bar'), box = $('hud-bottom');
      if (!tip.classList.contains('visible') || !el || !bar || !box) return;
      // measured once, when it opens
      const s = el.getBoundingClientRect(), b = bar.getBoundingClientRect(), o = box.getBoundingClientRect(), left = s.left < innerWidth / 2, tw = innerHeight < 640 ? 384 : 316;
      const x = Math.max(18, Math.min(innerWidth - 18 - tw, s.left + s.width / 2 - (left ? 60 : tw / 2)));
      tip.style.setProperty('--ht-x', Math.round(x - o.left) + 'px');
      tip.style.setProperty('--ht-y', Math.round(o.bottom - b.top + 6) + 'px');
      tip.classList.add('ht-in');
      document.body.classList.add('ht-tip'); document.body.classList.toggle('ht-tip-l', left);
    }, 260);
  };
  function tipEvents() {
    document.querySelectorAll('#skill-bar .skill-slot').forEach((el) => el.addEventListener('mouseleave', () => tipOff(false)));
    // using a skill or walking on puts it away until the mouse comes back
    window.addEventListener('keydown', () => { if (tipSlot) tipOff(true); }, true);
    window.addEventListener('pointerdown', () => { if (tipSlot) tipOff(true); }, true);
    window.addEventListener('blur', () => tipOff(false));
  }

  // ---- goal arrow --------------------------------------------------------------------------------
  const calmArrow = GP.calmArrow, v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let arrow = null;
  if (calmArrow) GP.calmArrow = function () {
    const B = document.body;
    if (B.classList.contains('touch-ui') || B.dataset.coveShot) {
      if (arrow) { arrow.el.style.transform = ''; arrow = null; }
      return calmArrow.apply(this, arguments);
    }
    if (!arrow || !arrow.el.isConnected) {
      const el = $('cr-goal-arrow'); if (!el) return calmArrow.apply(this, arguments);        // it makes the element the first time
      arrow = { el, a: el.querySelector('.a'), d: el.querySelector('.d'), t: '', r: '', w: '', on: null, side: 1 };
      el.style.left = el.style.top = '0px';
    }
    const p = this.player, cam = this.camera, A = arrow;
    const t = this.getMobileObjectiveTarget && this.getMobileObjectiveTarget();
    const dist = t && p && p.pos ? Math.hypot(t.x - p.pos.x, t.z - p.pos.z) : 0;
    const on = !!(cam && t && dist >= 9 && !this.cutsceneActive && !this.isAnyModalOpen && !(this._op && !this._op.done) && !this._mqOnTrail);
    if (on !== A.el.classList.contains('on')) A.el.classList.toggle('on', on);
    if (!on) return;
    const W = innerWidth, H = innerHeight, py = (p.pos.y || 0) + 1, k = Math.min(4, dist) / dist;
    v1.set(p.pos.x, py, p.pos.z).project(cam);
    v2.set(p.pos.x + (t.x - p.pos.x) * k, py, p.pos.z + (t.z - p.pos.z) * k).project(cam);
    const hx = (v1.x + 1) / 2 * W, hy = (1 - v1.y) / 2 * H;
    let dx = (v2.x - v1.x) * W, dy = -(v2.y - v1.y) * H;
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    if (Math.abs(dx) > .15) A.side = dx < 0 ? -1 : 1;
    const up = tightMq.matches, R = Math.min(W, H) * .12 + 34;                                // small windows: words above the arrow
    let x = hx + dx * R, y = Math.min(hy + dy * R, H - 182);                                  // clear of the vitals and the "talk to" prompt
    if (dy > -.75 && Math.abs(x - hx) < 78) x = hx + A.side * 78;                             // beside the hero, not on them
    x = Math.max(up ? 372 : 490, Math.min(W - 76, x)); y = Math.max(130, y);                  // clear of the quest list and the chat
    const move = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`, turn = `rotate(${Math.round(Math.atan2(dy, dx) * 180 / Math.PI + 90)}deg)`;
    const words = `${t.label ? t.label + ' · ' : ''}${Math.round(dist)} m`;
    if (A.t !== move) A.el.style.transform = A.t = move;
    if (A.r !== turn) A.a.style.transform = A.r = turn;
    if (A.w !== words) A.d.textContent = A.w = words;
    const cls = up ? 'ht-u' : A.side < 0 ? 'ht-l' : '';
    if (A.l !== cls) { A.l = cls; A.el.classList.toggle('ht-u', up); A.el.classList.toggle('ht-l', cls === 'ht-l'); }
  };

  // ---- region title: other files may hold it back for a while, so watch for the moment it plays ----
  let regionT = 0;
  function watchTitle() {
    const b = $('region-banner'); if (!b || seen.has(b)) return;
    seen.add(b);
    new MutationObserver(() => {
      if (!b.classList.contains('play')) return;
      b.style.setProperty('--rb-n', Math.max(9, b.querySelector('.rb-title').textContent.length));
      document.body.classList.add('ht-region');
      clearTimeout(regionT); regionT = setTimeout(() => document.body.classList.remove('ht-region'), 4700);
    }).observe(b, { attributes: true, attributeFilter: ['class'] });
  }

  const init = GP.initMMOWorld;
  GP.initMMOWorld = function () {
    const r = init.apply(this, arguments);
    try { if (typeof ResizeObserver === 'function') watch(); watchTitle(); tipEvents(); lanes(); } catch (e) { console.warn('[HUD] tidy layout failed', e); }
    return r;
  };
})();
