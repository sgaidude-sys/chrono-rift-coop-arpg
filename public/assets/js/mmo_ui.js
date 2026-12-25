/* =============================================================================
 * Chrono-Rift — AAA HUD design system (loaded last)
 *
 *  Tokens:  ivory #F5F2EB text · champagne gold #D4AF37 / rgba(212,175,55,.35) hairlines
 *           and diamond accents · obsidian glass rgba(14,17,23,.72) + blur(12px) ONLY
 *           for modal windows. Type: Cinzel (titles) + Plus Jakarta Sans (numbers/UI).
 *  HUD:     no boxes over the viewport — white glyphs and numbers float with soft
 *           text-shadows. Desktop layout (body:not(.touch-ui)):
 *             top-left     circular minimap with gold compass ticks + avatar/level badge
 *             top-right    icon-only quick menu (Talents, Inventory, Map, Audio, Settings)
 *             top-center   zone label; boss bar (serif title, thin HP + posture) fades in
 *             bottom-center slim segmented HP (damage catch-up trail) + MP/synergy lines,
 *                          flanked by circular skills with SVG cooldown sweeps + keycaps
 *           Phones keep the touch layout from mmo_mobile.js, restyled with the tokens.
 *  Polish:  180 ms scale/fade modal open + close, backdrop-click & Escape close,
 *           hover glows, pointer-events:none on every empty wrapper.
 *  The original HUD elements stay in the DOM (game code writes into them); they are
 *  restyled or re-homed, never replaced.
 * ============================================================================= */
(function () {
  'use strict';

  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';

  // ---------------------------------------------------------------------------
  // Icons (1.6px line glyphs, ivory + shaded potion SVG)
  // ---------------------------------------------------------------------------
  const ICON = {
    talents: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.2 6.6 6.8.1-5.5 4.1 2 6.6L12 15.9l-5.5 4 2-6.6L3 9.2l6.8-.1z"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    map: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="wave" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/></svg>'
  };
  const POTION_SVG = '<svg class="ui-sk-svg ui-sk-potion" viewBox="0 0 32 32" aria-hidden="true">' +
    '<defs><radialGradient id="uipotg" cx="42%" cy="62%" r="58%"><stop offset="0%" stop-color="#ff9b8a"/><stop offset="52%" stop-color="#df294b"/><stop offset="100%" stop-color="#5e0a1e"/></radialGradient>' +
    '<linearGradient id="uipotgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff0b8"/><stop offset="55%" stop-color="#d4af37"/><stop offset="100%" stop-color="#8a641b"/></linearGradient></defs>' +
    '<path d="M12.5 5h7l-.8 2.2v3.6l6.2 9.4A4.5 4.5 0 0 1 21.1 27H10.9a4.5 4.5 0 0 1-3.8-6.8l6.2-9.4V7.2z" fill="rgba(180,220,255,0.16)" stroke="#d4af37" stroke-width="1.3"/>' +
    '<path d="M9.6 18.2h12.8l2 3.1a3.2 3.2 0 0 1-2.7 4.9H10.3a3.2 3.2 0 0 1-2.7-4.9z" fill="url(#uipotg)"/>' +
    '<rect x="11.8" y="3.5" width="8.4" height="3.2" rx="1" fill="url(#uipotgold)" stroke="#241806" stroke-width="1"/>' +
    '<path d="M11.2 19.4l2.1-4.2" stroke="rgba(255,255,255,0.75)" stroke-width="1.6" stroke-linecap="round"/>' +
    '</svg>';

  const CSS = `
  :root {
    --ui-ivory: #F5F2EB; --ui-ivory-dim: rgba(245, 242, 235, 0.62); --ui-gold: #D4AF37; --ui-hair: rgba(212, 175, 55, 0.35);
    --ui-obsidian: rgba(14, 17, 23, 0.72); --ui-ease: cubic-bezier(.2, .7, .2, 1);
    --ui-shadow: 0 1px 2px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.55);
    --ui-num: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
  }
  html { font-synthesis: none; }
  body { font-family: var(--ui-num); }

  /* ---------- modals: the ONLY place for obsidian glass ---------- */
  .modal-backdrop { z-index: 200 !important; background: radial-gradient(ellipse at 50% 40%, rgba(8, 10, 16, 0.38), rgba(4, 5, 9, 0.66)) !important; }
  .modal-backdrop.active { animation: uiFade .18s ease-out; }
  .modal-backdrop.active > .modal-box { animation: uiPop .18s var(--ui-ease); }
  .modal-backdrop.ui-closing { animation: uiFadeOut .17s ease-in forwards; pointer-events: none; }
  .modal-backdrop.ui-closing > .modal-box, .modal-backdrop.ui-closing > .tal-wrap { animation: uiPopOut .17s ease-in forwards; }
  @keyframes uiFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes uiFadeOut { to { opacity: 0; } }
  @keyframes uiPop { from { opacity: 0; transform: scale(.965) translateY(6px); } to { opacity: 1; transform: none; } }
  @keyframes uiPopOut { to { opacity: 0; transform: scale(.975); } }
  .modal-box {
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(168deg, rgba(19, 23, 34, 0.97), rgba(11, 14, 23, 0.99)) !important;
    /* no backdrop blur: behind 97% ink it cannot be seen, and it re-read the 3D frame every frame */
    border: 1px solid rgba(154, 164, 184, 0.22) !important; border-radius: 2px !important;
    box-shadow: 0 0 0 1px rgba(4, 5, 9, 0.95), 0 0 0 2px rgba(201, 164, 82, 0.14), 0 28px 72px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 248, 232, 0.1), inset 0 0 0 1px rgba(0, 0, 0, 0.65) !important;
    color: var(--ui-ivory);
  }
  :is(.modal-box, .tal-wrap, #cr-daily .card):focus { outline: none; }
  :is(.modal-box, .tal-wrap, #cr-daily) :is(button, select, summary):focus-visible { outline: 2px solid #f3d478 !important; outline-offset: 2px; }
  .modal-box::-webkit-scrollbar, .modal-box *::-webkit-scrollbar, #cr-journey::-webkit-scrollbar { width: 6px; height: 6px; }
  .modal-box::-webkit-scrollbar-track, .modal-box *::-webkit-scrollbar-track, #cr-journey::-webkit-scrollbar-track { background: rgba(8, 10, 16, 0.75); border-radius: 2px; }
  .modal-box::-webkit-scrollbar-thumb, .modal-box *::-webkit-scrollbar-thumb, #cr-journey::-webkit-scrollbar-thumb { background: rgba(201, 164, 82, 0.45); border-radius: 2px; }
  .modal-box, .modal-box *, #cr-journey { scrollbar-width: thin; scrollbar-color: rgba(201, 164, 82, 0.45) rgba(8, 10, 16, 0.75); }
  .modal-title, .modal-box h2, .modal-box h3 { font-family: 'Cinzel', serif; font-weight: 600 !important; color: var(--ui-ivory); letter-spacing: 0.14em; }
  .modal-hero-banner { background: linear-gradient(180deg, rgba(255,255,255,.025), transparent) !important; border: 0 !important; border-bottom: 1px solid rgba(255,255,255,.09) !important; border-radius: 0 !important; box-shadow: none !important; }
  .mini-btn { font-family: var(--ui-num) !important; font-weight: 600 !important; letter-spacing: .06em; border-radius: 2px !important; border: 1px solid rgba(154,164,184,.28) !important; background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)) !important; box-shadow: 0 2px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.1) !important; color: #e6e1d6 !important; transition: transform .18s var(--ui-ease), background-color .18s, border-color .18s, color .18s, box-shadow .18s !important; }
  .mini-btn:hover { border-color: rgba(201,164,82,.7) !important; color: #f6e7be !important; box-shadow: 0 2px 10px rgba(0,0,0,.55), 0 0 12px rgba(201,164,82,.22), inset 0 1px 0 rgba(255,248,232,.18) !important; }
  .key-cap, .ui-kc { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 3px !important;
    font: 700 10.5px var(--ui-num) !important; color: var(--ui-ivory) !important; letter-spacing: .4px;
    background: linear-gradient(180deg, rgba(255,255,255,.16), rgba(255,255,255,.05)) !important; border: 1px solid rgba(245,242,235,.4) !important;
    box-shadow: 0 2px 0 rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.22); text-shadow: none; }

  /* Keep optional notifications out of dialogue shots on returning saves too. */
  body.cr-ep-shot :is(#cr-mp-pill,#cr-mp-ask,#cr-equip-card,#cr-drop,#loot-feed,#style-rank,.dmg-pop),
  body.cr-in-cove :is(#cr-mp-pill.live,#cr-mp-ask) {
    visibility:hidden!important;opacity:0!important;pointer-events:none!important
  }
  #cr-mp-pill.live::before {content:'';display:inline-block;width:6px;height:6px;margin:0 8px 1px 0;
    transform:rotate(45deg);border:1px solid #a8f4c5;background:#56c891;box-shadow:0 0 7px #61efb272}
  body:not(.touch-ui):not(.cr-in-cove) :is(#style-rank,#style-pay) {top:clamp(88px,13vh,150px);right:3vw} /* clear of the quest panel and the loot feed */
  body[data-episode]:not(.touch-ui) #cr-equip-card.on {
    left:auto;right:18px;bottom:31%;transform:none;animation:none;max-width:min(300px,28vw)
  }
  body[data-episode]:not(.touch-ui) #cr-op-tip {max-width:24vw;font:600 12px/1.4 Inter,sans-serif}
  #loot-feed .lf img {float:right;margin-left:10px;border:1px solid var(--lc,#bd9861);background:#090e17}
  body:not(.touch-ui) #loot-feed .lf {background:linear-gradient(90deg,transparent,#0b101bd9 25%,#080e18ee);
    font-family:Inter,sans-serif;font-weight:500;max-width:min(340px,28vw);padding:8px 10px 8px 30px;box-sizing:border-box}
  body:not(.touch-ui) #ui-vitals .lbl {font:700 9px/1.3 Inter,sans-serif;font-variant-numeric:tabular-nums;
    letter-spacing:.04em;gap:6px;color:#b2e3ff}
  #ui-vitals .synl {color:#ffdfa0}
  #ui-vitals .ui-bar {height:8px;box-shadow:0 0 0 1px #d4bd8970,0 2px 5px #060914ad}
  #ui-vitals .ui-bar .fill {transition:transform .11s ease-out}
  #ui-vitals .ui-thin {height:3px;background:#080d1fba}
  #ui-vitals .ui-thin.syn > i {background:linear-gradient(90deg,#af753a,#ffe4a3)}
  #boss-hud #boss-hp-fill {background:linear-gradient(#fa846d,#ba3039 50%,#942533)!important}
  @media(prefers-reduced-motion:reduce) {
    #ui-vitals .ui-bar .fill, #ui-vitals .ui-thin > i, #boss-hud, #loot-feed .lf {animation:none!important;transition:none!important}
  }
  /* Restoring many independent backdrop blurs on the same frame as the
     chapter camera returns can block composition. Use the Cove's tinted glass. */
  body:is(.cr-ingame,[data-episode]):not(.touch-ui) :is(#ui-quick button,#story-tracker,#skill-bar .skill-slot,#skill-bar .skill-key,#ui-avatar .ring) {
    -webkit-backdrop-filter:none!important;backdrop-filter:none!important
  }
  body:is(.cr-ingame,[data-episode]):not(.touch-ui) #ui-quick button {background-color:#0c141cba!important}
  /* Keep the primary attack's image and cooldown in one small layer before
     the first press. Don't animate a blurred box shadow on every swing. */
  body:not(.touch-ui) #skill-bar #slot-1 {will-change:transform;transition-property:transform!important}
  @media(prefers-reduced-motion:no-preference) {
    body[data-episode]:not(.touch-ui) :is(#ui-quick,#ui-avatar,#minimap-wrap,#ui-ident) {
      /* Controls return immediately. Repaint peripheral HUD layers on later frames. */
      transition:opacity .22s ease-out 55ms
    }
    body[data-episode]:not(.touch-ui) :is(#ui-quick,#minimap-wrap) {transition-delay:105ms}
    body.cr-ep-shot[data-episode]:not(.touch-ui) :is(#ui-quick,#ui-avatar,#minimap-wrap,#ui-ident) {
      transition:none
    }
  }
  /* ---------- shared HUD text treatment ---------- */
  #coop-roster, #chat-panel, #interact-prompt, #center-banner, #minimap-wrap, #boss-hud {
    background: none !important; border: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
  #story-tracker {
    background: rgba(11, 14, 22, 0.88) !important;
    border: 1px solid rgba(255, 255, 255, 0.09) !important; border-left: 2px solid rgba(201, 164, 82, 0.72) !important;
    border-radius: 3px !important; box-shadow: 0 0 0 1px rgba(4, 5, 9, 0.72), 0 10px 26px rgba(0, 0, 0, 0.5) !important;
    -webkit-backdrop-filter: blur(8px) !important; backdrop-filter: blur(8px) !important;
    max-height: 278px !important; overflow-y: auto !important; scrollbar-width: thin; scrollbar-color: rgba(201, 164, 82, 0.45) rgba(8, 10, 16, 0.75);
    padding: 7px 10px !important; color: var(--ui-ivory); text-shadow: var(--ui-shadow);
  }
  #story-tracker::-webkit-scrollbar { width: 5px; }
  #story-tracker::-webkit-scrollbar-thumb { background: rgba(201, 164, 82, 0.45); border-radius: 3px; }
  #coop-roster { color: var(--ui-ivory); text-shadow: var(--ui-shadow); }
  #story-tracker .story-tracker-title { font-family: 'Cinzel', serif !important; color: var(--ui-ivory) !important; font-size: 12px !important; letter-spacing: 2px; }
  #story-tracker .mmo-trk { padding-left: 10px; border-left: 1px solid var(--ui-hair); }
  #story-tracker .mmo-trk-t { color: var(--ui-ivory) !important; font-family: var(--ui-num); font-weight: 700; }
  #story-tracker .mmo-trk-p { color: var(--ui-ivory-dim) !important; }
  #story-tracker .story-chapter-pill { background: none !important; border: 0 !important; color: var(--ui-gold) !important; padding: 0 !important; letter-spacing: 2px; font-size: 10px !important; }
  #story-tracker .story-obj-line { color: var(--ui-ivory-dim) !important; }
  #story-tracker .mini-btn { background: transparent !important; border-color: transparent !important; box-shadow: none !important; padding: 0 4px !important; background-image: none !important; color: var(--ui-ivory-dim) !important; }
  #chat-log .chat-msg { text-shadow: var(--ui-shadow); font-family: var(--ui-num); }
  #chat-input { background: rgba(14,17,23,.35) !important; border: 0 !important; border-bottom: 1px solid var(--ui-hair) !important; border-radius: 0 !important; font-family: var(--ui-num); }
  #chat-input:focus { background: rgba(14,17,23,.55) !important; border-bottom-color: var(--ui-gold) !important; }
  #interact-prompt { font-family: var(--ui-num) !important; font-weight: 600 !important; color: var(--ui-ivory) !important; text-shadow: var(--ui-shadow); letter-spacing: .3px; }
  #interact-prompt::after { content: ''; position: absolute; left: 12%; right: 12%; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, var(--ui-gold), transparent); }
  #skill-tooltip { background: rgba(11,14,22,.96) !important; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); border: 1px solid rgba(154,164,184,.24) !important; border-top: 2px solid #c9a452 !important; border-radius: 3px !important; box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 14px 34px rgba(0,0,0,.55) !important; }
  #skill-tooltip .tip-title { font-family: 'Cinzel', serif; color: var(--ui-ivory); }
  #skill-tooltip .tip-meta { font-family: var(--ui-num); color: var(--ui-gold); }
  #skill-tooltip .tip-desc { color: var(--ui-ivory-dim); font-family: var(--ui-num); }
  #skill-tooltip .room-badge { background: none; border: 1px solid rgba(245,242,235,.45); color: var(--ui-ivory); font-family: var(--ui-num); }
  #mmo-xpbar { height: 2px !important; bottom: 0 !important; width: 100vw !important; border: 0 !important; border-radius: 0 !important; background: rgba(255,255,255,.08) !important; }
  #mmo-xp-fill { background: linear-gradient(90deg, rgba(212,175,55,.5), var(--ui-gold)) !important; box-shadow: 0 0 8px rgba(212,175,55,.6) !important; }
  #mmo-xp-text { display: none !important; }
  .loot-toast { background: var(--ui-obsidian) !important; border-color: var(--ui-hair) !important; font-family: var(--ui-num); }
  #region-banner .rb-title { font-family: 'Cinzel', serif; color: var(--ui-ivory) !important; }
  #region-banner .rb-gem { border-color: var(--ui-gold) !important; box-shadow: 0 0 10px rgba(212,175,55,.8) !important; }
  #region-banner .rb-rule { background: linear-gradient(90deg, transparent, var(--ui-gold)) !important; }
  #region-banner .rb-rule.r { background: linear-gradient(270deg, transparent, var(--ui-gold)) !important; }

  /* ---------- boss bar: wide, forged, centred, with damage-drain trail, phase markers & cast breaker ---------- */
  #boss-hud { display: flex !important; opacity: 0; visibility: hidden; transform: translateY(-6px); pointer-events: none !important;
    transition: opacity .32s ease, transform .32s var(--ui-ease), visibility 0s linear .32s; gap: 5px !important; padding: 0 !important; }
  #boss-hud.visible { opacity: 1; visibility: visible; transform: none; transition: opacity .32s ease, transform .32s var(--ui-ease), visibility 0s; }
  #boss-hud .boss-name-row { display: flex !important; flex-wrap: wrap !important; align-items: center !important; justify-content: space-between !important; row-gap: 3px; column-gap: 8px; position: relative; color: var(--ui-ivory) !important; text-shadow: var(--ui-shadow), 0 0 18px rgba(212,175,55,.35); }
  #boss-name-label { order: 1; flex: 1 0 100%; text-align: center; font-family: 'Cinzel', serif !important; font-weight: 700 !important; font-size: 16.5px !important; letter-spacing: 3.4px !important; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.15; }
  #boss-phase-pill { order: 2; position: static; font: 800 9.5px var(--ui-num) !important; letter-spacing: 1px; padding: 2px 7px; border-radius: 2px;
    background: rgba(11, 14, 22, 0.88); border: 1px solid rgba(212, 175, 55, 0.48); color: #f3d98a; text-transform: uppercase; text-shadow: none; white-space: nowrap; }
  #boss-hud.enraged #boss-phase-pill { border-color: rgba(255, 78, 96, 0.82); color: #ffb3be; background: rgba(48, 10, 18, 0.92); box-shadow: 0 0 10px rgba(255, 50, 74, 0.45); animation: crBossPulse .65s ease-in-out infinite alternate; }
  #boss-hud.staggered #boss-phase-pill { border-color: #ffe799; color: #1b1305; background: linear-gradient(90deg, #e8b642, #fff0b4); box-shadow: 0 0 14px rgba(255, 218, 112, 0.85); animation: crBossPulse .35s ease-in-out infinite alternate; }
  @keyframes crBossPulse { from { filter: brightness(0.95); } to { filter: brightness(1.32); } }
  #boss-hp-label { order: 3; position: static; margin-left: auto; font: 700 11px var(--ui-num) !important; color: var(--ui-ivory-dim); letter-spacing: .4px; font-variant-numeric: tabular-nums; }
  #boss-hp-label b { color: var(--ui-ivory); font-weight: 800; }
  #boss-hud .boss-hp-track { position: relative !important; height: 11px !important; border-radius: 2px !important; background: rgba(8,10,16,.72) !important; border: 0 !important;
    box-shadow: 0 0 0 1px rgba(212,175,55,.48), 0 4px 14px rgba(0,0,0,.62) !important; overflow: hidden !important; }
  #boss-hud.enraged .boss-hp-track { box-shadow: 0 0 0 1px rgba(255,78,96,.85), 0 0 16px rgba(255,44,68,.5), 0 4px 14px rgba(0,0,0,.65) !important; }
  #boss-hp-trail { position: absolute; inset: 0; width: 100%; transform-origin: 0 50%; transform: scaleX(1); pointer-events: none; z-index: 1;
    background: linear-gradient(90deg, #f3d28c, #fff8e2); opacity: 0.92; }
  #boss-hp-fill { position: relative; z-index: 2; height: 100%; background: linear-gradient(180deg, rgba(255,255,255,.22), transparent 52%), linear-gradient(90deg, #8e182a, #dc2f48 64%, #ff7666) !important;
    box-shadow: 0 0 10px rgba(216, 52, 74, .55); transition: width .12s ease-out !important; }
  #boss-hud.enraged #boss-hp-fill { background: linear-gradient(180deg, rgba(255,255,255,.28), transparent 52%), linear-gradient(90deg, #a80d22, #ff2a48 60%, #ff9b42) !important; }
  #boss-phase-ticks { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
  .boss-phase-tick { position: absolute; top: 0; bottom: 0; width: 2px; transform: translateX(-50%);
    background: linear-gradient(180deg, #fff5cf, #d4af37 55%, #6e4b10); box-shadow: 0 0 6px rgba(255, 224, 130, 0.85); transition: opacity .3s ease; }
  .boss-phase-tick.enrage-tick { background: linear-gradient(180deg, #ffd4db, #ff4b64 55%, #7a1020); box-shadow: 0 0 7px rgba(255, 75, 100, 0.9); }
  .boss-phase-tick.passed { opacity: 0.24; box-shadow: none; }
  #boss-hud .boss-posture-track { height: 4px !important; margin-top: 2px !important; border: 0 !important; border-radius: 1px !important;
    background: rgba(8,10,16,.62) !important; box-shadow: 0 0 0 1px rgba(212,175,55,.26); width: 68%; align-self: center; overflow: hidden; }
  #boss-posture-fill { background: linear-gradient(90deg, #c98d24, #f6d97e 70%, #fff7d4) !important; box-shadow: 0 0 8px rgba(255,213,107,.85) !important; }
  #boss-hud.staggered .boss-posture-track { box-shadow: 0 0 0 1px #ffe799, 0 0 12px rgba(255,218,112,.75); }
  #boss-hud::before { content: ''; height: 1px; background: linear-gradient(90deg, transparent, var(--ui-hair), transparent); order: 99; margin-top: 3px; }

  /* ---------- forged boss cast bar + [F] BREAKER! interrupt callout ---------- */
  #boss-cast { margin-top: 4px !important; padding: 5px 10px 6px; border-radius: 3px;
    background: rgba(10, 13, 22, 0.90); border: 1px solid rgba(255, 213, 107, 0.36);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.62); opacity: 0; pointer-events: none; transition: opacity .16s ease, border-color .16s ease, box-shadow .16s ease; }
  #boss-cast.on { opacity: 1 !important; }
  #boss-cast.interruptible { border-color: rgba(255, 196, 68, 0.82); box-shadow: 0 6px 22px rgba(0,0,0,.68), 0 0 16px rgba(255, 178, 48, 0.28); }
  #boss-cast.urgent { border-color: rgba(255, 92, 92, 0.92); box-shadow: 0 6px 22px rgba(0,0,0,.7), 0 0 18px rgba(255, 62, 78, 0.42); }
  #boss-cast.interrupted { border-color: #68ffbd; background: rgba(10, 28, 24, 0.94); box-shadow: 0 0 22px rgba(104, 255, 189, 0.55); }
  #boss-cast .bc-row { display: flex !important; align-items: center; justify-content: space-between; gap: 8px; font: 700 11.5px var(--ui-num) !important; color: #ffe5a0 !important; letter-spacing: .5px; }
  #boss-cast .bc-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #boss-cast .bc-right { display: inline-flex; align-items: center; gap: 7px; flex-shrink: 0; }
  #boss-cast .bc-time { font: 700 10.5px var(--ui-num); color: rgba(245, 242, 235, 0.78); font-variant-numeric: tabular-nums; min-width: 28px; text-align: right; }
  #boss-cast .bc-break-badge { display: none; align-items: center; gap: 4px; padding: 1px 6px; border-radius: 2px;
    background: linear-gradient(90deg, #ff7a1a, #ffd55a); color: #1a0f04; font: 900 9.5px var(--ui-num); letter-spacing: .6px; text-transform: uppercase;
    box-shadow: 0 0 12px rgba(255, 196, 68, 0.75); animation: crBreakPulse .42s ease-in-out infinite alternate; }
  #boss-cast .bc-break-badge kbd { display: inline-block; padding: 0 4px; border-radius: 2px; background: rgba(20, 12, 4, 0.85); color: #ffe79a; font: 800 9px var(--ui-num); }
  #boss-cast.interruptible:not(.interrupted) .bc-break-badge { display: inline-flex; }
  body.touch-ui #boss-cast .bc-break-badge kbd { display: none; }
  @keyframes crBreakPulse { from { transform: scale(0.98); filter: brightness(0.96); } to { transform: scale(1.06); filter: brightness(1.22); } }
  #boss-cast .bc-track { position: relative; height: 7px !important; background: rgba(0, 0, 0, 0.65) !important; border-radius: 2px !important;
    overflow: hidden; margin-top: 4px !important; border: 1px solid rgba(255, 213, 107, 0.35) !important; }
  #boss-cast .bc-fill { position: relative; height: 100%; width: 100%; background: linear-gradient(90deg, #e86c1a, #ffb938 68%, #fff3be) !important; }
  #boss-cast.urgent .bc-fill { background: linear-gradient(90deg, #d82238, #ff5f38 65%, #ffe699) !important; }
  #boss-cast.interrupted .bc-fill { background: linear-gradient(90deg, #1ea878, #68ffbd) !important; width: 100% !important; }
  #boss-cast .bc-hint { font: 600 10.5px var(--ui-num) !important; color: #9ef0ff !important; margin-top: 3px !important; text-align: center; letter-spacing: .3px; }
  #boss-cast.interrupted .bc-hint { color: #7dffca !important; font-weight: 800 !important; letter-spacing: 1px; }

  /* ---------- zero-overlap boss combat layout (desktop + mobile) ---------- */
  body.cr-boss-hud-on:not(.cr-prologue) #cr-op-banner { opacity: 0 !important; pointer-events: none !important; transform: translate(-50%, -14px) !important; transition: opacity .22s ease, transform .22s ease; }
  body.touch-ui.cr-boss-hud-on #center-banner { top: 102px !important; left: 8px !important; right: 48px !important; width: auto !important; transform: none !important; z-index: 16 !important; }
  body.touch-ui.cr-boss-hud-on #boss-hud .boss-hp-track { height: 9px !important; }
  body.touch-ui.cr-boss-hud-on #boss-name-label { font-size: 12px !important; letter-spacing: 2px !important; }
  body.touch-ui.cr-boss-hud-on #boss-phase-pill { font-size: 8px !important; padding: 1px 5px !important; letter-spacing: .6px; }
  body.touch-ui.cr-boss-hud-on #boss-hp-label { font-size: 9.5px !important; }
  body.touch-ui.cr-boss-hud-on #boss-cast { padding: 4px 7px 5px; }
  body.touch-ui.cr-boss-hud-on #boss-cast .bc-row { font-size: 10px !important; }
  body.touch-ui.cr-boss-hud-on #boss-cast .bc-hint { font-size: 9.5px !important; }
  body.touch-ui.cr-boss-hud-on #story-tracker, body.touch-ui.cr-boss-hud-on #cr-obj-chip,
  body.touch-ui.cr-boss-hud-on #cr-story-obj, body.touch-ui.cr-boss-hud-on #cr-tal-nudge,
  body.touch-ui.cr-boss-hud-on #cr-trk-pill, body.touch-ui.cr-boss-hud-on #tut-pill { display: none !important; }

  /* mobile hero HP damage-drain trail */
  .m-hp-trail { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: 0 50%; transform: scaleX(1);
    background: linear-gradient(90deg, #f3d28c, #fff8e2); opacity: 0.85; pointer-events: none; z-index: 0; }
  #hud-hp-fill { position: relative; z-index: 1; }

  /* screen-edge combat feel vignette flash (0 GPU cost, pure CSS) */
  #cr-combat-flash { position: fixed; inset: 0; pointer-events: none; z-index: 32; opacity: 0; }
  #cr-combat-flash.parry { background: radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(255, 214, 102, 0.36) 86%, rgba(255, 242, 188, 0.62) 100%); animation: crFlashOut .30s ease-out forwards; }
  #cr-combat-flash.dodge { background: radial-gradient(ellipse at 50% 50%, transparent 56%, rgba(56, 232, 255, 0.30) 88%, rgba(168, 250, 255, 0.52) 100%); animation: crFlashOut .25s ease-out forwards; }
  #cr-combat-flash.break { background: radial-gradient(ellipse at 50% 50%, transparent 50%, rgba(104, 255, 189, 0.32) 85%, rgba(255, 224, 118, 0.55) 100%); animation: crFlashOut .36s ease-out forwards; }
  #cr-combat-flash.hurt  { background: radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(220, 28, 52, 0.36) 88%, rgba(255, 58, 78, 0.56) 100%); animation: crFlashOut .28s ease-out forwards; }
  @keyframes crFlashOut { 0% { opacity: 1; } 100% { opacity: 0; } }

  /* =====================================================================
     DESKTOP LAYOUT
     ===================================================================== */
  body:not(.touch-ui) #hud-top { top: 18px !important; left: 18px !important; right: 18px !important; }
  body:not(.touch-ui) #party-panel { display: none !important; }
  body:not(.touch-ui) #hud-top > #network-panel { display: none !important; }
  body:not(.touch-ui) #hud-left-col { padding-top: 196px; width: 280px; pointer-events: none !important; gap: 9px; }
  body:not(.touch-ui) #hud-left-col > * { pointer-events: auto; }
  body:not(.touch-ui) #story-tracker { width: 280px !important; padding: 7px 10px !important; }

  /* top-left: circular minimap + avatar */
  body:not(.touch-ui) #minimap-wrap { top: 18px !important; left: 18px !important; right: auto !important; bottom: auto !important; padding: 0 !important; width: 150px; height: 150px; gap: 0 !important; pointer-events: none; }
  body:not(.touch-ui) #minimap-canvas { width: 150px !important; height: 150px !important; border: 0 !important;
    background: radial-gradient(circle, rgba(18, 24, 36, .55) 0%, rgba(8, 10, 16, .78) 100%) !important;
    box-shadow: 0 0 0 1px var(--ui-hair), 0 6px 24px rgba(0,0,0,.35) !important; }
  body:not(.touch-ui) .minimap-caption { position: absolute; top: 174px; left: 0; width: 220px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font: 600 9.5px var(--ui-num) !important; color: var(--ui-ivory-dim) !important; text-shadow: var(--ui-shadow); letter-spacing: .35px; }
  #ui-compass { position: absolute; inset: -7px; width: calc(100% + 14px); height: calc(100% + 14px); pointer-events: none; overflow: visible; }
  #ui-compass line { stroke: var(--ui-gold); stroke-width: 1; opacity: .55; }
  #ui-compass line.maj { opacity: .95; stroke-width: 1.4; }
  #ui-compass text { fill: var(--ui-ivory); font: 700 9px 'Cinzel', serif; text-anchor: middle; dominant-baseline: middle; paint-order: stroke; stroke: rgba(0,0,0,.7); stroke-width: 2px; }
  #ui-compass .n { fill: var(--ui-gold); }
  #ui-avatar { position: fixed; left: 128px; top: 102px; z-index: 11; width: 58px; height: 58px; pointer-events: none; }
  #ui-avatar .ring { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; background: #0b0e17;
    box-shadow: 0 0 0 1px var(--ui-gold), 0 0 0 4px rgba(14,17,23,.55), 0 0 0 5px var(--ui-hair), 0 6px 18px rgba(0,0,0,.45);
    display: grid; place-items: center; font: 700 24px 'Cinzel', serif; color: var(--ui-ivory); text-shadow: 0 0 12px rgba(212,175,55,.5); }
  #ui-avatar .ring img { width: 100%; height: 100%; object-fit: cover; display: block; }
  #ui-avatar .hpring { position: absolute; inset: -3px; width: 64px; height: 64px; transform: rotate(-90deg); }
  #ui-avatar .lvl { position: absolute; left: 50%; bottom: -10px; transform: translateX(-50%); min-width: 26px; height: 18px; padding: 0 6px; display: grid; place-items: center;
    font: 800 10.5px var(--ui-num); color: #14110a; background: linear-gradient(180deg, #F3D98A, var(--ui-gold)); border-radius: 3px; box-shadow: 0 2px 6px rgba(0,0,0,.5); }
  #ui-ident { position: fixed; left: 182px; top: 24px; z-index: 11; pointer-events: none; color: var(--ui-ivory); text-shadow: var(--ui-shadow); }
  #ui-ident .nm { font: 700 15px 'Cinzel', serif; letter-spacing: 1.5px; }
  #ui-ident .sub { font: 600 11px var(--ui-num); color: var(--ui-ivory-dim); margin-top: 2px; letter-spacing: .4px; }
  #ui-ident .cur { display: flex; gap: 12px; margin-top: 6px; font: 700 12px var(--ui-num); align-items: center; }
  #ui-ident .cur span { display: inline-flex; align-items: center; gap: 5px; }
  #ui-ident .cur img { width: 15px; height: 15px; border-radius: 50%; object-fit: cover; border: 1px solid rgba(212,175,55,.45); box-shadow: 0 1px 4px rgba(0,0,0,.6); }
  #ui-ident .hair { width: 120px; height: 1px; margin-top: 7px; background: linear-gradient(90deg, var(--ui-hair), transparent); }

  /* top-right: forged gunmetal quick medallions + status */
  #ui-quick { position: fixed; top: 18px; right: 18px; z-index: 12; display: flex; gap: 6px; pointer-events: none; }
  #ui-quick button { pointer-events: auto; position: relative; width: 38px; height: 38px; padding: 0; border-radius: 50%; cursor: pointer;
    background: linear-gradient(180deg, rgba(24, 29, 42, 0.92), rgba(11, 14, 22, 0.96));
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 0 0 1px rgba(4, 5, 9, 0.8), 0 4px 12px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.1);
    display: grid; place-items: center; transition: transform .18s var(--ui-ease), border-color .18s, box-shadow .18s; }
  #ui-quick button svg { width: 19px; height: 19px; fill: none; stroke: var(--ui-ivory); stroke-width: 1.65; stroke-linejoin: round; stroke-linecap: round; filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)); }
  #ui-quick button:hover { transform: scale(1.08); border-color: rgba(201, 164, 82, 0.72); box-shadow: 0 0 0 1px rgba(4, 5, 9, 0.85), 0 0 14px rgba(201,164,82,.26), inset 0 1px 0 rgba(255,245,210,.2); }
  #ui-quick button:active { transform: scale(.94); }
  #ui-quick button .badge { position: absolute; top: 3px; right: 3px; width: 7px; height: 7px; transform: rotate(45deg); background: var(--ui-gold); box-shadow: 0 0 8px var(--ui-gold); display: none; }
  #ui-quick button.has .badge { display: block; }
  #ui-quick button::after { content: attr(data-tip); position: absolute; top: 44px; left: 50%; transform: translateX(-50%) translateY(-3px); white-space: nowrap; opacity: 0; pointer-events: none;
    font: 600 10.5px var(--ui-num); color: var(--ui-ivory); text-shadow: var(--ui-shadow); letter-spacing: .5px; transition: opacity .18s, transform .18s; }
  #ui-quick button:hover::after { opacity: 1; transform: translateX(-50%); }
  #ui-quick .sep { width: 1px; margin: 9px 4px; background: var(--ui-hair); }
  #ui-status { position: fixed; top: 62px; right: 22px; z-index: 12; pointer-events: none; font: 600 10.5px var(--ui-num); color: var(--ui-ivory-dim); text-shadow: var(--ui-shadow); letter-spacing: .6px; }
  #ui-status b { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; background: #5be39b; box-shadow: 0 0 6px #5be39b; }
  #ui-status b.off { background: #e8b04a; box-shadow: 0 0 6px #e8b04a; }
  body.touch-ui #ui-quick, body.touch-ui #ui-status, body.touch-ui #ui-ident, body.touch-ui #ui-avatar, body.touch-ui #ui-vitals { display: none !important; }

  /* top-centre: zone label + boss bar */
  body:not(.touch-ui) #center-banner { position: fixed; top: 16px; left: 46%; transform: translateX(-50%); width: min(440px, 34vw) !important; max-width: none !important; pointer-events: none !important; gap: 8px !important; }
  body:not(.touch-ui) #center-banner > * { pointer-events: none !important; }
  body:not(.touch-ui) .zone-pill { background: none !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; gap: 8px !important;
    font: 700 11px 'Cinzel', serif !important; letter-spacing: 2px !important; color: var(--ui-ivory) !important; text-shadow: var(--ui-shadow); }
  body:not(.touch-ui) .zone-pill::before, body:not(.touch-ui) .zone-pill::after { content: ''; width: 22px; height: 1px; background: linear-gradient(90deg, transparent, var(--ui-hair)); }
  body:not(.touch-ui) .zone-pill::after { background: linear-gradient(270deg, transparent, var(--ui-hair)); }
  body:not(.touch-ui) .zone-warp-btns { display: none !important; }
  body:not(.touch-ui) #hud-zone-level { font: 600 10.5px var(--ui-num) !important; letter-spacing: 1px; color: var(--ui-ivory-dim) !important; background: none !important; border: 0 !important; text-transform: none; }

  /* bottom-centre: vitals flanked by circular skills */
  body:not(.touch-ui) #hud-bottom { bottom: 22px !important; pointer-events: none; }
  body:not(.touch-ui) #hud-bottom > * { pointer-events: auto; }
  body:not(.touch-ui) #skill-bar { background: none !important; border: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
    padding: 0 !important; gap: 12px !important; align-items: center !important; pointer-events: none; }
  body:not(.touch-ui) #skill-bar .skill-slot { pointer-events: auto; width: 54px !important; height: 54px !important; padding: 0 !important; border-radius: 50% !important; overflow: visible !important;
    justify-content: center !important; border: 0 !important; background: radial-gradient(circle at 50% 38%, rgba(40, 44, 56, .62), rgba(10, 12, 18, .72)) !important;
    -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); box-shadow: 0 0 0 1px rgba(245,242,235,.22), 0 6px 18px rgba(0,0,0,.35) !important; transition: transform .18s var(--ui-ease), box-shadow .18s !important; }
  body:not(.touch-ui) #skill-bar .skill-slot:hover { transform: translateY(-3px) scale(1.05) !important; box-shadow: 0 0 0 1px var(--ui-gold), 0 0 18px rgba(212,175,55,.35), 0 8px 20px rgba(0,0,0,.35) !important; }
  body:not(.touch-ui) #skill-bar .skill-slot.triggered { transform: scale(.9) !important; box-shadow: 0 0 0 1.5px var(--ui-ivory), 0 0 22px rgba(245,242,235,.45) !important; }
  body:not(.touch-ui) #skill-bar .skill-icon { font-size: 22px !important; margin: 0 !important; filter: grayscale(1) brightness(1.75) contrast(1.15) drop-shadow(0 1px 2px rgba(0,0,0,.85)); }
  #skill-bar .skill-icon.has-svg { filter: none !important; display: grid; place-items: center; line-height: 0; }
  #skill-bar .skill-icon.has-img { filter: none !important; position: absolute; inset: 2px; border-radius: 50%; overflow: hidden; display: block; line-height: 0; z-index: 0; margin: 0 !important; }
  #skill-bar .skill-icon.has-img .ui-sk-img { width: 100%; height: 100%; object-fit: cover; display: block; }
  #skill-bar .skill-icon .ui-sk-svg { width: 24px; height: 24px; fill: none; stroke: var(--ui-ivory); stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)); }
  #skill-bar .skill-icon .ui-sk-potion { width: 26px; height: 26px; filter: drop-shadow(0 2px 4px rgba(0,0,0,.85)); }
  body:not(.touch-ui) #slot-5 .skill-icon .ui-sk-svg { width: 28px; height: 28px; stroke: #dff6ff; }
  body:not(.touch-ui) #slot-potion .skill-icon .ui-sk-svg { width: 24px; height: 24px; }
  body.touch-ui #skill-bar .skill-icon.has-img { inset: 2px; border-radius: 50%; }
  body.touch-ui #slot-1 .skill-icon .ui-sk-svg { width: 34px; height: 34px; }
  body:not(.touch-ui) #skill-bar .skill-name { display: none !important; }
  body:not(.touch-ui) #skill-bar .skill-key { top: auto !important; left: 50% !important; bottom: -9px; transform: translateX(-50%); z-index: 3; padding: 0 5px !important; min-width: 17px; height: 15px; line-height: 13px !important; text-align: center;
    font: 800 9px var(--ui-num) !important; color: var(--ui-ivory) !important; letter-spacing: .4px; border-radius: 3px !important;
    background: rgba(14,17,23,.86) !important; border: 1px solid rgba(245,242,235,.5) !important; box-shadow: 0 2px 4px rgba(0,0,0,.5); white-space: nowrap; }
  body:not(.touch-ui) #skill-bar .skill-cd-overlay { inset: 0 !important; height: auto !important; border-radius: 50%; background: none !important; z-index: 2;
    font: 700 15px var(--ui-num) !important; color: var(--ui-ivory) !important; text-shadow: 0 1px 3px #000; }
  .ui-sweep { position: absolute; inset: 0; border-radius: 50%; pointer-events: none; z-index: 1;
    background: conic-gradient(rgba(6, 8, 12, .7) calc(var(--cd, 0) * 360deg), transparent 0); }
  .ui-ring { position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px); transform: rotate(-90deg); pointer-events: none; z-index: 2; overflow: visible; }
  .ui-ring circle { fill: none; stroke-width: 1.6; }
  .ui-ring .bg { stroke: transparent; }
  .ui-ring .fg { stroke: var(--ui-gold); stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(212,175,55,.7)); }
  .skill-slot.ui-ready-flash::before { content: ''; position: absolute; inset: -6px; border-radius: 50%; border: 1.5px solid var(--ui-ivory); animation: uiReady .45s ease-out forwards; pointer-events: none; }
  @keyframes uiReady { from { transform: scale(.85); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }
  body:not(.touch-ui) #skill-bar #slot-1 { order: 1; } body:not(.touch-ui) #skill-bar #slot-2 { order: 2; }
  body:not(.touch-ui) #skill-bar #slot-3 { order: 3; } body:not(.touch-ui) #skill-bar #slot-4 { order: 4; }
  body:not(.touch-ui) #skill-bar #ui-vitals { order: 5; }
  body:not(.touch-ui) #skill-bar #slot-5 { order: 6; width: 62px !important; height: 62px !important; }
  body:not(.touch-ui) #skill-bar #slot-jump { order: 7; } body:not(.touch-ui) #skill-bar #slot-parry { order: 8; }
  body:not(.touch-ui) #skill-bar #slot-potion { order: 9; width: 44px !important; height: 44px !important; }
  body:not(.touch-ui) #skill-bar #slot-potion .skill-icon { font-size: 18px !important; }
  body:not(.touch-ui) #skill-bar #slot-5.ult-ready { box-shadow: 0 0 0 1.5px #bdf3ff, 0 0 24px rgba(127, 216, 255, .55) !important; animation: none !important; }
  body:not(.touch-ui) #skill-bar #slot-5 .ui-ring .fg { stroke: #9fe6ff; filter: drop-shadow(0 0 3px rgba(127,216,255,.8)); }
  body:not(.touch-ui) #skill-bar #slot-parry.blocking { box-shadow: 0 0 0 1.5px var(--ui-gold), 0 0 18px rgba(212,175,55,.5) !important; }
  #ui-potion-n { position: absolute; right: -4px; top: -4px; z-index: 3; font: 800 10px var(--ui-num); color: var(--ui-ivory); text-shadow: var(--ui-shadow); }
  body.touch-ui #skill-bar .skill-slot { overflow: visible !important; }
  body.touch-ui #ui-potion-n { display: grid; place-items: center; right: -3px; top: -3px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 999px;
    background: rgba(12,16,28,.9); border: 1px solid rgba(212,175,55,.65); font-size: 10px; line-height: 1; }
  body.touch-ui .ui-ring { display: none; }

  #ui-vitals { width: 300px; margin: 0 14px; pointer-events: none; color: var(--ui-ivory); }
  #ui-vitals .row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 5px; text-shadow: var(--ui-shadow); }
  #ui-vitals .lv { font: 700 11px var(--ui-num); letter-spacing: 1px; color: var(--ui-ivory-dim); }
  #ui-vitals .lv b { color: var(--ui-gold); font-weight: 800; }
  #ui-vitals .hpn { font: 700 13px var(--ui-num); letter-spacing: .3px; font-variant-numeric: tabular-nums; }
  #ui-vitals .hpn small { color: var(--ui-ivory-dim); font-weight: 600; font-size: 11px; }
  .ui-bar { position: relative; height: 7px; background: rgba(0,0,0,.42); box-shadow: 0 0 0 1px rgba(245,242,235,.14); border-radius: 1px; overflow: hidden; }
  .ui-bar > i { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: 0 50%; }
  .ui-bar .trail { background: linear-gradient(90deg, #f0d39a, #fff3d6); opacity: .85; }
  .ui-bar .fill { background: linear-gradient(180deg, rgba(255,255,255,.28), transparent 55%), linear-gradient(90deg, #a51e33, #e8475c 70%, #ff7d8a); box-shadow: 0 0 10px rgba(232,71,92,.45); }
  .ui-bar.low .fill { animation: uiLow .7s ease-in-out infinite alternate; }
  @keyframes uiLow { to { filter: brightness(1.45); } }
  .ui-bar .seg { inset: 0; width: auto; background: repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 1px), rgba(6, 8, 12, .75) calc(10% - 1px), rgba(6, 8, 12, .75) 10%); }
  .ui-thin { position: relative; height: 2px; margin-top: 4px; background: rgba(255,255,255,.1); overflow: hidden; }
  .ui-thin > i { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: 0 50%; transition: transform .25s ease-out; }
  .ui-thin.mp > i { background: linear-gradient(90deg, #3b7fe0, #8fd0ff); box-shadow: 0 0 6px rgba(120, 190, 255, .7); }
  .ui-thin.syn > i { background: linear-gradient(90deg, #4fd6e8, #e8fbff); box-shadow: 0 0 6px rgba(120, 230, 255, .8); }
  .ui-thin.syn.full > i { animation: uiLow .6s ease-in-out infinite alternate; }
  #ui-vitals .lbl { display: flex; justify-content: space-between; margin-top: 3px; font: 600 9px var(--ui-num); color: var(--ui-ivory-dim); letter-spacing: 1.2px; text-shadow: var(--ui-shadow); }

  /* chat: floating text, no box */
  body:not(.touch-ui) #chat-panel { left: 18px !important; bottom: 86px !important; width: 290px !important; padding: 0 !important; pointer-events: none; }
  body:not(.touch-ui) #chat-panel #chat-log { max-height: 62px !important; pointer-events: none; }
  body:not(.touch-ui) #chat-panel:not(:focus-within):not(:hover) .chat-input-row { display: none; }
  body:not(.touch-ui) #chat-panel .chat-input-row { opacity: 0; transition: opacity .18s; }
  body:not(.touch-ui) #chat-panel:focus-within #chat-log { pointer-events: auto; }
  body:not(.touch-ui) #chat-panel:focus-within .chat-input-row, body:not(.touch-ui) #chat-panel:hover .chat-input-row { opacity: 1; }
  body:not(.touch-ui) #chat-panel .chat-input-row .mini-btn { padding: 4px 10px !important; background-image: none !important; }
  body:not(.touch-ui) #chat-panel > * { pointer-events: auto; }
  body:not(.touch-ui) #chat-log { -webkit-mask-image: linear-gradient(180deg, transparent, #000 30%); mask-image: linear-gradient(180deg, transparent, #000 30%); }

  /* settings modal (hosts the network panel) */
  #settings-modal .modal-box { max-width: 560px; }
  #settings-modal .ui-set-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid var(--ui-hair); }
  #settings-modal .ui-set-head h2 { font: 700 18px 'Cinzel', serif; letter-spacing: 3px; }
  #settings-modal #network-panel { display: flex !important; position: static !important; width: auto !important; min-width: 0 !important; background: none !important; border: 0 !important; box-shadow: none !important;
    -webkit-backdrop-filter: none !important; backdrop-filter: none !important; padding: 0 !important; gap: 12px !important; }
  #settings-modal .net-actions { display: grid !important; grid-template-columns: 1fr 1fr; gap: 8px !important; }
  #settings-modal .net-actions .mini-btn { padding: 10px 12px 10px 24px !important; font-size: 12px !important; text-align: left; border-color: var(--ui-hair) !important; background-color: rgba(255,255,255,.03) !important; background-position: 10px 50% !important; }
  #settings-modal .net-actions .mini-btn:hover { background-color: rgba(212,175,55,.1) !important; border-color: var(--ui-gold) !important; transform: none; }
  #settings-modal .net-status-row, #settings-modal #coop-diag-line { font-family: var(--ui-num) !important; }
  @media (max-width: 640px) { #settings-modal .net-actions { grid-template-columns: 1fr; } }

  /* phones: same tokens on the existing touch layout */
  body.touch-ui #skill-bar { background: none !important; border: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
  body.touch-ui #party-panel, body.touch-ui #story-tracker, body.touch-ui #minimap-wrap { background: rgba(14,17,23,.38) !important; border: 1px solid rgba(212,175,55,.22) !important; box-shadow: none !important; -webkit-backdrop-filter: blur(6px) !important; backdrop-filter: blur(6px) !important; }
  body.touch-ui #skill-bar .skill-slot { border-radius: 50% !important; background: radial-gradient(circle at 50% 38%, rgba(40, 44, 56, .62), rgba(10, 12, 18, .72)) !important; border: 1px solid rgba(245,242,235,.28) !important; box-shadow: 0 4px 14px rgba(0,0,0,.35) !important; }
  body.touch-ui #skill-bar .skill-icon { filter: grayscale(1) brightness(1.75) drop-shadow(0 1px 2px rgba(0,0,0,.85)); }
  body.touch-ui #mmo-quick button { background: rgba(14,17,23,.5) !important; border: 1px solid rgba(212,175,55,.35) !important; }
  `;

  // keycap labels on the skill circles
  const KEYS = { 'slot-1': '1', 'slot-2': '2', 'slot-3': '3', 'slot-4': '4', 'slot-5': 'R', 'slot-jump': 'SPACE', 'slot-parry': 'RMB', 'slot-potion': 'C' };
  const RING_R = 29, RING_C = 2 * Math.PI * RING_R;

  ChronoRiftCoOpGame.splitWorldInit?.('combat');
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, openModal: GP.openModal, closeModals: GP.closeModals, toggleAudio: GP.toggleAudio, selectClassCard: GP.selectClassCard };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initAAAUI(); } catch (e) { console.warn('[UI] init failed', e); }
    },

    initAAAUI() {
      if (this._aaa) return;
      const U = this._aaa = {
        cd: {}, cdMax: {}, hpShown: 1, trail: 1, trailHold: 0, t: 0, statusT: 0,
        bossId: null, bossHpShown: 1, bossTrail: 1, bossTrailHold: 0, bossTicks: []
      };
      // Initialise the locale data before the first boss camera cut.
      const prepNumbers = () => { U.bossNumber ||= new Intl.NumberFormat(); };
      if (window.requestIdleCallback) window.requestIdleCallback(prepNumbers, { timeout: 8000 });
      else setTimeout(prepNumbers, 800);
      if (!document.getElementById('ui-font')) {
        const l = document.createElement('link');
        l.id = 'ui-font'; l.rel = 'stylesheet';
        l.href = window.CR_VENDOR_FONTS ? 'vendor/fonts-ui.css' : 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap';   // offline edition bundles the font
        document.head.appendChild(l);
      }
      const st = document.createElement('style'); st.id = 'ui-aaa-css'; st.textContent = CSS; document.head.appendChild(st);

      // ---- top-left: compass ticks on the minimap, avatar, identity ----
      const mm = document.getElementById('minimap-wrap');
      if (mm && !document.getElementById('ui-compass')) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.id = 'ui-compass'; svg.setAttribute('viewBox', '0 0 164 164');
        let s = '';
        for (let i = 0; i < 48; i++) {
          const a = i / 48 * Math.PI * 2, maj = i % 12 === 0, mid = i % 4 === 0;
          const r0 = 82 - (maj ? 7 : (mid ? 4.5 : 2.5)), r1 = 82;
          s += `<line class="${maj ? 'maj' : ''}" x1="${82 + Math.sin(a) * r0}" y1="${82 - Math.cos(a) * r0}" x2="${82 + Math.sin(a) * r1}" y2="${82 - Math.cos(a) * r1}"/>`;
        }
        s += '<text class="n" x="82" y="2">N</text><text x="163" y="82">E</text><text x="82" y="163">S</text><text x="1" y="82">W</text>';
        svg.innerHTML = s;
        mm.appendChild(svg);
      }
      const av = document.createElement('div');
      av.id = 'ui-avatar';
      av.innerHTML = `<canvas class="hpring" width="128" height="128" aria-hidden="true"></canvas><div class="ring">V</div><div class="lvl">1</div>`;
      document.body.appendChild(av);
      const id = document.createElement('div');
      id.id = 'ui-ident';
      id.innerHTML = `<div class="nm"></div><div class="sub"></div><div class="hair"></div><div class="cur"><span class="g"><img src="${ICON_BASE}ui_coin.webp" alt="" decoding="async"/><b>0</b></span><span class="s"><img src="${ICON_BASE}ui_shard.webp" alt="" decoding="async"/><b>0</b></span></div>`;
      document.body.appendChild(id);
      U.av = av; U.id = id;
      // A changing dashed SVG stroke forces a fresh GPU raster pipeline on
      // some drivers, even behind the letterbox. This little 2x dial stays
      // CPU-backed and only repaints while the displayed health is changing.
      U.dial=av.querySelector('.hpring').getContext('2d',{willReadFrequently:true});
      U.dialOffset=1;
      U.dial.lineWidth=4;
      U.dial.lineCap='round';

      // ---- top-right: icon-only quick menu ----
      const q = document.createElement('div');
      q.id = 'ui-quick';
      q.innerHTML = `
        <button data-a="talents" data-tip="Talents [K]" aria-label="Talents">${ICON.talents}<span class="badge"></span></button>
        <button data-a="bag" data-tip="Inventory [I]" aria-label="Inventory">${ICON.bag}</button>
        <button data-a="map" data-tip="World Map [M]" aria-label="World map">${ICON.map}</button>
        <span class="sep"></span>
        <button data-a="audio" data-tip="Audio" aria-label="Audio">${ICON.audio}</button>
        <button data-a="gear" data-tip="Settings" aria-label="Settings">${ICON.gear}</button>`;
      document.body.appendChild(q);
      q.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (this.audio) this.audio.init();
        const a = b.dataset.a;
        if (a === 'talents' && this.toggleTalents) this.toggleTalents();
        else if (a === 'bag') this.toggleModal('inventory-modal');
        else if (a === 'map' && this.openWorldMap) this.openWorldMap(this.isAtWaypoint ? this.isAtWaypoint() : false);
        else if (a === 'audio') this.toggleAudio();
        else if (a === 'gear') this.openSettings();
      });
      U.quick = q;
      const status = document.createElement('div');
      status.id = 'ui-status';
      document.body.appendChild(status);
      U.status = status;

      // ---- settings modal hosts the original network panel while open ----
      if (!document.getElementById('settings-modal')) {
        const m = document.createElement('div');
        m.id = 'settings-modal'; m.className = 'modal-backdrop';
        m.innerHTML = `<div class="modal-box"><div class="ui-set-head"><h2>Settings</h2><button class="mini-btn" data-close>✕ Close [ESC]</button></div><div id="ui-settings-slot"></div></div>`;
        document.body.appendChild(m);
        m.querySelector('[data-close]').onclick = () => this.closeModals();
      }
      const acts = document.querySelector('#network-panel .net-actions:last-of-type') || document.querySelector('#network-panel .net-actions');
      if (acts && !document.getElementById('btn-controls')) {
        const c = document.createElement('button');
        c.id = 'btn-controls'; c.className = 'mini-btn'; c.textContent = 'Controls [F1]';
        c.onclick = () => this.openControlsSheet && this.openControlsSheet();
        acts.appendChild(c);
        const r = document.createElement('button');
        r.id = 'btn-tutorial'; r.className = 'mini-btn'; r.textContent = 'Replay Tutorial';
        r.onclick = () => { this.closeModals(); if (this.replayTutorial) this.replayTutorial(); };
        acts.appendChild(r);
      }

      // ---- bottom: vitals between the skill groups, sweeps + keycaps on slots ----
      const bar = document.getElementById('skill-bar');
      if (bar && !document.getElementById('ui-vitals')) {
        const v = document.createElement('div');
        v.id = 'ui-vitals';
        v.innerHTML = `<div class="row"><span class="lv">LV <b>1</b></span><span class="hpn">0 <small>/ 0</small></span></div>
          <div class="ui-bar"><i class="trail"></i><i class="fill"></i><i class="seg"></i></div>
          <div class="ui-thin mp"><i></i></div><div class="ui-thin syn"><i></i></div>
          <div class="lbl"><span class="mpn">AETHER</span><span class="synl">SYNERGY 0%</span></div>`;
        bar.appendChild(v);
        U.v = {
          mpn: v.querySelector('.mpn'), lv: v.querySelector('.lv b'), hpn: v.querySelector('.hpn'), bar: v.querySelector('.ui-bar'),
          fill: v.querySelector('.fill'), trail: v.querySelector('.trail'), mp: v.querySelector('.mp > i'),
          syn: v.querySelector('.syn > i'), synBar: v.querySelector('.syn'), synl: v.querySelector('.synl')
        };
      }
      U.slots = {};
      Object.keys(KEYS).forEach((sid) => {
        const el = document.getElementById(sid);
        if (!el) return;
        const k = el.querySelector('.skill-key');
        if (k) k.textContent = KEYS[sid];
        else { const s = document.createElement('span'); s.className = 'skill-key'; s.textContent = KEYS[sid]; el.appendChild(s); }
        const sw = document.createElement('div'); sw.className = 'ui-sweep'; el.appendChild(sw);
        const NS = 'http://www.w3.org/2000/svg';
        const ring = document.createElementNS(NS, 'svg');
        ring.setAttribute('class', 'ui-ring'); ring.setAttribute('viewBox', '0 0 62 62');
        ring.innerHTML = `<circle class="bg" cx="31" cy="31" r="${RING_R}"/><circle class="fg" cx="31" cy="31" r="${RING_R}" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/>`;
        el.appendChild(ring);
        const fg = ring.querySelector('.fg');
        const arc = sid === 'slot-5' && this.blChargeRing ? this.blChargeRing(fg) : fg;
        U.slots[sid] = { el, sw, fg: arc, last: -1 };
      });
      U.slotEntries = Object.entries(U.slots);
      const pot = document.getElementById('slot-potion');
      if (pot && !document.getElementById('ui-potion-n')) {
        const n = document.createElement('span'); n.id = 'ui-potion-n'; pot.appendChild(n); U.potN = n;
      }

      // ---- Phase 4: Boss HUD damage-drain trail, phase markers, phase pill, mobile HP trail & screen-edge flash ----
      const bTrack = document.querySelector('#boss-hud .boss-hp-track');
      if (bTrack && !document.getElementById('boss-hp-trail')) {
        const bt = document.createElement('div');
        bt.id = 'boss-hp-trail';
        bTrack.insertBefore(bt, bTrack.firstChild);
        const ticks = document.createElement('div');
        ticks.id = 'boss-phase-ticks';
        bTrack.appendChild(ticks);
        U.bossTrailEl = bt;
        U.bossTicksEl = ticks;
      }
      const bRow = document.querySelector('#boss-hud .boss-name-row');
      if (bRow && !document.getElementById('boss-phase-pill')) {
        const pp = document.createElement('span');
        pp.id = 'boss-phase-pill';
        pp.textContent = 'PHASE 1';
        bRow.insertBefore(pp, bRow.firstChild);
        U.bossPhasePill = pp;
      }
      const mHpFill = document.getElementById('hud-hp-fill');
      if (mHpFill && mHpFill.parentNode && !mHpFill.parentNode.querySelector('.m-hp-trail')) {
        const mt = document.createElement('div');
        mt.className = 'm-hp-trail';
        mHpFill.parentNode.insertBefore(mt, mHpFill);
        U.mHpTrail = mt;
      }
      if (!document.getElementById('cr-combat-flash')) {
        const fl = document.createElement('div');
        fl.id = 'cr-combat-flash';
        document.body.appendChild(fl);
        U.flashEl = fl;
      }

      // ---- micro-interactions ----
      document.addEventListener('mousedown', (e) => {
        const bd = e.target;
        if (!bd.classList || !bd.classList.contains('modal-backdrop') || !bd.classList.contains('active')) return;
        if (bd.id === 'hero-modal' || !this.isInWorld) return;               // the start screen never closes by accident
        this.closeModals();
      });
      this.refreshAudioIcon();
      this.refreshSkillIcons(this.player && this.player.classId);
    },

    refreshSkillIcons(classId) {
      const cls = ['vanguard', 'ranger', 'arcanist', 'berserker'].includes(classId) ? classId : 'vanguard';
      const setImg = (el, file) => {
        if (!el) return;
        el.innerHTML = `<img class="ui-sk-img" src="${ICON_BASE}${file}.webp${file === 'skill_arcanist_1' ? '?v=2' : ''}" alt="" decoding="async"/>`;
        el.classList.remove('has-svg');
        el.classList.add('has-img');
      };
      for (let idx = 1; idx <= 4; idx++) setImg(document.getElementById(`icon-${idx}`), `skill_${cls}_${idx}`);
      setImg(document.querySelector('#slot-jump .skill-icon'), 'skill_dodge');
      setImg(document.querySelector('#slot-parry .skill-icon'), 'skill_parry');
      setImg(document.querySelector('#slot-5 .skill-icon'), 'skill_ult');
      const pot = document.querySelector('#slot-potion .skill-icon');
      if (pot) {
        pot.innerHTML = POTION_SVG;
        pot.classList.remove('has-img');
        pot.classList.add('has-svg');
      }
    },

    selectClassCard(classId, silent) {
      const r = orig.selectClassCard ? orig.selectClassCard.apply(this, arguments) : undefined;
      if (this._aaa) this.refreshSkillIcons(this.player && this.player.classId);
      return r;
    },

    openSettings() {
      const panel = document.getElementById('network-panel');
      const slot = document.getElementById('ui-settings-slot');
      if (!panel || !slot) return;
      this.openModal('settings-modal');
      if (panel.parentNode !== slot) {
        this._aaa.panelHome = { parent: panel.parentNode, next: panel.nextSibling };
        slot.appendChild(panel);
      }
    },

    restoreNetworkPanel() {
      const U = this._aaa, panel = document.getElementById('network-panel');
      if (!U || !U.panelHome || !panel) return;
      const h = U.panelHome; U.panelHome = null;
      if (h.next && h.next.parentNode === h.parent) h.parent.insertBefore(panel, h.next); else h.parent.appendChild(panel);
    },

    // Tab starts inside the window that just opened, not at the buttons behind it
    openModal(id) {
      const r = orig.openModal.apply(this, arguments);
      if (/^(inventory|cr-sack|talent)-modal$/.test(id) && !document.body.classList.contains('touch-ui')) {
        const box = document.querySelector(`#${id} > :is(.modal-box, .tal-wrap)`);
        // a moment later: asking for focus at once would lay the whole window out twice in its first frame
        if (box) setTimeout(() => { if (!box.parentNode.classList.contains('active') || box.contains(document.activeElement)) return; box.tabIndex = -1; box.focus({ preventScroll: true }); }, 60);
      }
      return r;
    },

    // 170 ms fade/scale-out, then the real close (instant when another modal replaces it)
    closeModals(fromOpenModal) {
      if (fromOpenModal || !this._aaa) { this.restoreNetworkPanel(); return orig.closeModals.apply(this, arguments); }
      const open = Array.from(document.querySelectorAll('.modal-backdrop.active:not(.ui-closing)'));
      if (!open.length || open.some(m => m.id === 'hero-modal')) { this.restoreNetworkPanel(); return orig.closeModals.apply(this, arguments); }
      if (this._aaaClosing) return;
      this._aaaClosing = true;
      open.forEach(m => m.classList.add('ui-closing'));
      const args = arguments;
      setTimeout(() => {
        this._aaaClosing = false;
        document.querySelectorAll('.modal-backdrop.ui-closing').forEach(m => m.classList.remove('ui-closing'));
        this.restoreNetworkPanel();
        orig.closeModals.apply(this, args);
      }, 170);
    },

    toggleAudio() {
      const r = orig.toggleAudio.apply(this, arguments);
      this.refreshAudioIcon();
      return r;
    },

    refreshAudioIcon() {
      const b = this._aaa && this._aaa.quick && this._aaa.quick.querySelector('[data-a="audio"]');
      if (!b) return;
      const muted = this.audio && this.audio.muted;
      b.innerHTML = muted ? ICON.mute : ICON.audio;
      b.dataset.tip = muted ? 'Audio: off' : 'Audio: on';
    },

    triggerCombatFlash(kind) {
      const fl = (this._aaa && this._aaa.flashEl) || document.getElementById('cr-combat-flash');
      if (!fl) return;
      const name = kind || 'parry';
      if (fl.className === name && fl.animate) {
        this._repeatFlash?.cancel();
        this._repeatFlash = fl.animate([{opacity:1},{opacity:0}],
          {duration:({hurt:280,dodge:250,break:360})[name] || 300,easing:'ease-out'});
      } else {
        this._repeatFlash?.cancel();
        fl.className = name;
      }
      clearTimeout(this._combatFlashT);
      this._combatFlashT = setTimeout(() => { fl.className = ''; }, 380);
    },

    updateBossHudPolish(dt) {
      const U = this._aaa;
      const bh = U.bossHud ||= document.getElementById('boss-hud');
      const bossOn = !!(bh && bh.classList.contains('visible'));
      if (U.lastBossOn !== bossOn) {
        U.lastBossOn = bossOn;
        document.body.classList.toggle('cr-boss-hud-on', bossOn);
        const cl = document.getElementById('cr-climate');
        if (cl && bossOn) cl.style.top = '';
      }
      if (!bossOn) {
        U.bossId = null;
        if (U.bossPainted !== undefined) { bh?.classList.remove('enraged', 'staggered'); U.bossPainted = undefined; }
        return;
      }
      // Locate nearest active boss matching the visible boss HUD
      let boss = null, bd = 1e9;
      const ms = this.monsters || [];
      const p = this.player;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        if (!m || !m.isBoss || m.dead) continue;
        const d = p ? m.pos.distanceToSquared(p.pos) : 0;
        if (d < bd) { bd = d; boss = m; }
      }
      if (!boss) return;
      const hpF = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
      if (U.bossId !== boss.id) {
        U.bossId = boss.id;
        U.bossPainted = undefined;
        U.bossHpShown = hpF;
        U.bossTrail = hpF;
        U.bossTrailHold = 0;
        // Build exact boss phase threshold markers on the HP track
        if (U.bossTicksEl) {
          const phases = (boss.bossDef && Array.isArray(boss.bossDef.phases)) ? boss.bossDef.phases : [];
          const marks = [];
          phases.forEach((ph) => {
            if (ph && ph.hp > 0.02 && ph.hp < 0.99) marks.push({ hp: ph.hp, enrage: !!ph.enrage });
          });
          if (!marks.length) {
            marks.push({ hp: 0.75, enrage: false }, { hp: 0.50, enrage: false }, { hp: 0.25, enrage: true });
          }
          U.bossTicksEl.innerHTML = marks.map((mk) =>
            `<span class="boss-phase-tick${mk.enrage ? ' enrage-tick' : ''}" data-hp="${mk.hp}" style="left:${(mk.hp * 100).toFixed(1)}%"></span>`
          ).join('');
          U.bossTicks = Array.from(U.bossTicksEl.querySelectorAll('.boss-phase-tick'));
        }
      }
      // Smooth delayed white/champagne-gold boss HP damage-drain trail
      if (hpF < U.bossTrail - 0.001) {
        if (U.bossTrailHold <= 0 && U.bossHpShown > hpF + 0.001) U.bossTrailHold = 0.38;
      } else {
        U.bossTrail = hpF;
      }
      U.bossHpShown = hpF;
      if (U.bossTrailHold > 0) U.bossTrailHold -= dt;
      else if (U.bossTrail > hpF) U.bossTrail = Math.max(hpF, U.bossTrail - dt * 0.42);
      if (U.bossTrailEl && U.lastDrain !== U.bossTrail) {
        U.lastDrain = U.bossTrail;
        U.bossTrailEl.style.transform = `scaleX(${U.bossTrail.toFixed(4)})`;
      }

      if (U.bossPainted !== hpF && U.bossTicks?.length) {
        for (let i = 0; i < U.bossTicks.length; i++) {
          const tk = U.bossTicks[i];
          const thr = parseFloat(tk.dataset.hp || '0');
          tk.classList.toggle('passed', hpF <= thr + 0.001);
        }
      }
      const enraged = !!boss.enraged;
      const staggered = (boss.staggerTimer || 0) > 0.1;
      bh.classList.toggle('enraged', enraged);
      bh.classList.toggle('staggered', staggered);
      if (U.bossPhasePill) {
        const phNum = (boss.bossState && typeof boss.bossState.phase === 'number') ? (boss.bossState.phase + 1) : 1;
        const pTxt = staggered ? '✦ STAGGERED · RIPOSTE!' : (enraged ? `P${phNum} · ENRAGED` : `PHASE ${phNum}`);
        if (U.bossPhaseTxt !== pTxt) { U.bossPhaseTxt = pTxt; U.bossPhasePill.textContent = pTxt; }
      }
      const hpLbl = U.bossLabel ||= document.getElementById('boss-hp-label');
      if (hpLbl && (U.bossPainted !== hpF || U.bossMax !== boss.maxHp)) {
        U.bossPainted = hpF;
        U.bossMax = boss.maxHp;
        const pct = Math.max(0, Math.ceil(hpF * 100));
        const fmt = U.bossNumber ||= new Intl.NumberFormat();
        if (U.hpText?.parentNode !== hpLbl || U.hpPct?.parentNode !== hpLbl) {
          U.hpText = document.createTextNode('');
          U.hpPct = document.createElement('b');
          hpLbl.replaceChildren(U.hpText, U.hpPct);
        }
        const hp = fmt.format(Math.max(0,Math.round(boss.hp))) + ' / ' + fmt.format(Math.round(boss.maxHp)) + ' · ';
        if (U.hpText.data !== hp) U.hpText.data = hp;
        if (U.hpPct.textContent !== pct+'%') U.hpPct.textContent = pct+'%';
      }
    },

    // =========================================================================
    // Phase 6: Crisp Diegetic Floating NPC Role Crests & Lively Idle Presence
    // =========================================================================
    createNPCNameplateSprite(nameText, badgeText = '!') {
      const canvas = document.createElement('canvas');
      canvas.width = 420;
      canvas.height = 126;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(0, 2.46, 0);
      sprite.scale.set(2.38, 0.714, 1);
      sprite.renderOrder = 12;
      sprite.userData = { canvas, ctx, tex, nameText, badgeText, baseY: 2.46 };
      this.drawNPCNameplateCanvas(sprite, nameText, badgeText);
      return sprite;
    },

    drawNPCNameplateCanvas(sprite, nameText, badgeText = '!') {
      if (!sprite || !sprite.userData || !sprite.userData.ctx) return;
      const { canvas, ctx, tex } = sprite.userData;
      const W = canvas.width, H = canvas.height, cx = W * 0.5;
      sprite.userData.nameText = nameText;
      sprite.userData.badgeText = badgeText;
      ctx.clearRect(0, 0, W, H);

      const nm = String(nameText || '');
      const b = String(badgeText || '!');
      let kind = 'quest_avail', sub = 'QUEST GIVER', accent = '#ffd56b', glow = 'rgba(255, 213, 107, 0.55)', medFill = '#241a0a';
      if (b.includes('⚒') || /kaelen|blacksmith/i.test(nm)) {
        kind = 'blacksmith'; sub = 'RELIC FORGE'; accent = '#ffba52'; glow = 'rgba(255, 142, 44, 0.52)'; medFill = '#2a150b';
      } else if (b.includes('✨') || /seraphina|cleric/i.test(nm)) {
        kind = 'cleric'; sub = 'SANCTUARY HEALER'; accent = '#ffe9a6'; glow = 'rgba(110, 232, 255, 0.48)'; medFill = '#122238';
      } else if (b.includes('🌀') || /lyra|gatekeeper/i.test(nm)) {
        kind = 'gatekeeper'; sub = 'WORLD WAYPOINT'; accent = '#66f2ff'; glow = 'rgba(94, 231, 255, 0.58)'; medFill = '#111634';
      } else if (b.includes('📜') || /aldous|scholar|lorekeeper/i.test(nm)) {
        kind = 'scholar'; sub = 'LORE ARCHIVIST'; accent = '#f2cf7e'; glow = 'rgba(168, 139, 250, 0.46)'; medFill = '#1b1634';
      } else if (b === '?') {
        kind = 'quest_ready'; sub = 'TURN IN QUEST'; accent = '#4ade80'; glow = 'rgba(74, 222, 128, 0.62)'; medFill = '#0c291b';
      } else if (b === '…' || b === '...') {
        kind = 'quest_prog'; sub = 'QUEST IN PROGRESS'; accent = '#9ef0ff'; glow = 'rgba(158, 240, 255, 0.42)'; medFill = '#101d30';
      } else if (b === '✦') {
        kind = 'quest_done'; sub = 'OUTPOST WARDEN'; accent = '#c8d6ea'; glow = 'rgba(180, 200, 230, 0.34)'; medFill = '#121826';
      }

      // 1) Sleek Obsidian-Gold Nameplate Pill with Subtle Role Subtitle
      const px = 22, py = 54, pw = W - 44, ph = 64, rad = 12;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
      const bg = ctx.createLinearGradient(0, py, 0, py + ph);
      bg.addColorStop(0, 'rgba(15, 20, 34, 0.92)');
      bg.addColorStop(1, 'rgba(8, 11, 20, 0.94)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, rad);
      else ctx.rect(px, py, pw, ph);
      ctx.fill();
      ctx.restore();

      // Double forged rim
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, rad);
      else ctx.rect(px, py, pw, ph);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px + 3, py + 3, pw - 6, ph - 6, rad - 3);
      else ctx.rect(px + 3, py + 3, pw - 6, ph - 6);
      ctx.stroke();

      // Side filigree diamonds on pill flanks
      [px + 11, px + pw - 11].forEach((dx) => {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(dx, py + ph * 0.5 - 4);
        ctx.lineTo(dx + 4, py + ph * 0.5);
        ctx.lineTo(dx, py + ph * 0.5 + 4);
        ctx.lineTo(dx - 4, py + ph * 0.5);
        ctx.closePath();
        ctx.fill();
      });

      // NPC Name (auto-fit so long titles never clip)
      let nameSize = 21;
      ctx.font = `700 ${nameSize}px Cinzel, Georgia, serif`;
      while (nameSize > 15 && ctx.measureText(nm).width > pw - 44) {
        nameSize -= 1;
        ctx.font = `700 ${nameSize}px Cinzel, Georgia, serif`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#070a12';
      ctx.fillText(nm, cx, py + 25);
      ctx.fillStyle = '#fff1be';
      ctx.fillText(nm, cx, py + 23.5);

      // Role Subtitle
      ctx.font = '800 11.5px "Plus Jakarta Sans", Inter, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(sub, cx, py + 47.5);

      // 2) Hand-Crafted Vector Role Crest Medallion perched atop the pill
      const cy = 31;
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = 16;
      const isDiamond = kind.startsWith('quest_');
      if (isDiamond) {
        const dr = 23;
        ctx.beginPath();
        ctx.moveTo(cx, cy - dr);
        ctx.lineTo(cx + dr, cy);
        ctx.lineTo(cx, cy + dr);
        ctx.lineTo(cx - dr, cy);
        ctx.closePath();
        ctx.fillStyle = medFill;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(cx, cy - dr + 4.5);
        ctx.lineTo(cx + dr - 4.5, cy);
        ctx.lineTo(cx, cy + dr - 4.5);
        ctx.lineTo(cx - dr + 4.5, cy);
        ctx.closePath();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, 23, 0, Math.PI * 2);
        ctx.fillStyle = medFill;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(cx, cy, 18.5, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.stroke();
      }
      ctx.restore();

      // 3) Crisp Custom Vector Emblem inside Crest
      ctx.save();
      ctx.translate(cx, cy);
      if (kind === 'blacksmith') {
        // Forged Anvil + Raised Hammer Silhouette
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.moveTo(-13, 1); ctx.lineTo(9, 1); ctx.lineTo(14, 3); ctx.lineTo(8, 6);
        ctx.lineTo(6, 10); ctx.lineTo(10, 12); ctx.lineTo(-10, 12); ctx.lineTo(-6, 10);
        ctx.lineTo(-7, 6); ctx.lineTo(-13, 4); ctx.closePath();
        ctx.fill();
        // Crossed Forging Hammer above anvil
        ctx.rotate(-0.42);
        ctx.fillStyle = '#ffba52';
        ctx.fillRect(-1.8, -11, 3.6, 12);
        ctx.fillStyle = '#fff3cc';
        ctx.fillRect(-7.5, -13.5, 15, 5.5);
      } else if (kind === 'cleric') {
        // Radiant 8-Ray Golden Sunburst + Luminous Cyan Core
        ctx.fillStyle = '#ffe99e';
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8 - Math.PI * 0.5;
          const rr = i % 2 === 0 ? 14 : 6.2;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8ef5ff';
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'gatekeeper') {
        // Astral Rift Orbital Arcs + 4-Point Portal Star
        ctx.strokeStyle = '#66f2ff';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 12.5, -0.4, 2.3); ctx.stroke();
        ctx.strokeStyle = '#b494ff';
        ctx.beginPath(); ctx.arc(0, 0, 12.5, Math.PI - 0.4, Math.PI + 2.3); ctx.stroke();
        ctx.fillStyle = '#e8ffff';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const rr = i % 2 === 0 ? 9.5 : 3.4;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'scholar') {
        // Open Illuminated Tome with Gold Spine
        ctx.fillStyle = '#f8e6b4';
        ctx.beginPath();
        ctx.moveTo(-12, -7); ctx.quadraticCurveTo(-6, -10, -1, -6); ctx.lineTo(-1, 9); ctx.quadraticCurveTo(-6, 6, -12, 8); ctx.closePath();
        ctx.moveTo(12, -7); ctx.quadraticCurveTo(6, -10, 1, -6); ctx.lineTo(1, 9); ctx.quadraticCurveTo(6, 6, 12, 8); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#c89b3c';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, 10); ctx.stroke();
        ctx.strokeStyle = '#6a5230';
        ctx.lineWidth = 1.2;
        [-3, 1, 5].forEach((ly) => {
          ctx.beginPath(); ctx.moveTo(-9.5, ly); ctx.lineTo(-3.2, ly); ctx.moveTo(3.2, ly); ctx.lineTo(9.5, ly); ctx.stroke();
        });
      } else {
        // Quest Giver Symbol (!, ?, …, ✦)
        const sym = kind === 'quest_ready' ? '?' : (kind === 'quest_avail' ? '!' : (kind === 'quest_prog' ? '…' : '✦'));
        ctx.font = '900 26px Cinzel, Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = accent;
        ctx.fillText(sym, 0, 1.5);
      }
      ctx.restore();
      tex.needsUpdate = true;
    },

    // =========================================================================
    updateAAAUI(dt) {
      const U = this._aaa, p = this.player;
      if (!U || !p) return;
      U.t += dt;
      // Subtle diegetic breathing hover + near-camera fade on NPC crests (O(12) lightweight math)
      if (this.townNPCs && this.townNPCs.length && p.pos) {
        const px = p.pos.x, pz = p.pos.z;
        const cam = this.camera && this.camera.position;
        for (let i = 0; i < this.townNPCs.length; i++) {
          const npc = this.townNPCs[i];
          const sp = npc && npc.nameplateSprite;
          if (!sp || !npc.pos) continue;
          const dx = npc.pos.x - px, dz = npc.pos.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < 1225) {
            const baseY = (sp.userData && sp.userData.baseY) || 2.46;
            sp.position.y = baseY + Math.sin(U.t * 2.25 + i * 1.15) * 0.05;
            if (cam && sp.material) {
              const cd = Math.hypot(npc.pos.x - cam.x, (npc.pos.y + 2.2) - cam.y, npc.pos.z - cam.z);
              const op = cd >= 8.6 ? 1.0 : Math.max(0, Math.min(1, (cd - 6.0) / 2.6));
              sp.material.opacity = op;
              sp.visible = op > 0.04;
            }
          }
        }
      }
      // vitals (every frame: the catch-up trail needs smooth motion)
      const hpF = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
      if (U.hpShown - hpF >= 0.10 && !p.dead) this.triggerCombatFlash('hurt');
      if (hpF < U.trail - 0.001) { if (U.trailHold <= 0 && U.trail - hpF > 0.002 && U.hpShown > hpF + 0.002) U.trailHold = 0.45; }
      else U.trail = hpF;
      U.hpShown = hpF;
      if (U.trailHold > 0) U.trailHold -= dt;
      else if (U.trail > hpF) U.trail = Math.max(hpF, U.trail - dt * 0.55);
      if (U.v && U.hpPainted !== hpF) {
        U.hpPainted = hpF;
        U.v.fill.style.transform = `scaleX(${hpF.toFixed(4)})`;
      }
      if (U.trailPainted !== U.trail) {
        U.trailPainted = U.trail;
        const value = `scaleX(${U.trail.toFixed(4)})`;
        if (U.v) U.v.trail.style.transform = value;
        if (U.mHpTrail) U.mHpTrail.style.transform = value;
      }
      // Animate with the real frame delta, outside the 10 Hz text refresh.
      // While the cinematic hides the avatar, leave the last dial intact.
      if(!this._epShot && !this._cineView && (U.avatarHP!==hpF || U.dialOffset!==hpF)){
        U.avatarHP=hpF;
        const ctx=U.dial;
        const next=hpF+(U.dialOffset-hpF)*Math.exp(-dt*16);
        U.dialOffset=Math.abs(next-hpF)<.001?hpF:next;
        ctx.clearRect(0,0,128,128);
        ctx.beginPath();ctx.arc(64,64,60,0,2*Math.PI);
        ctx.strokeStyle='rgba(255,255,255,.08)';ctx.stroke();
        if(U.dialOffset>0){
          ctx.beginPath();ctx.arc(64,64,60,0,2*Math.PI*U.dialOffset);
          ctx.strokeStyle='#e8475c';ctx.stroke();
        }
      }
      this.updateBossHudPolish(dt);
      U.slow = (U.slow || 0) + dt;
      if (U.slow < 0.1) return;
      U.slow = 0;
      const set = (el, key, val, prop) => { if (el && U[key] !== val) { U[key] = val; if (prop) el.style[prop] = val; else el.textContent = val; } };
      if (U.v) {
        set(U.v.lv, 'lvTxt', String(p.level));
        const hpTxt = `${Math.round(p.hp)} <small>/ ${p.maxHp}</small>`;
        if (U.hpTxt !== hpTxt) { U.hpTxt = hpTxt; U.v.hpn.innerHTML = hpTxt; }
        U.v.bar.classList.toggle('low', hpF < 0.3);
        set(U.v.mpn, 'mpLabel', `AETHER ${Math.round(Math.max(0,p.mp))} / ${p.maxMp}`);
        set(U.v.mp, 'mpT', `scaleX(${(Math.max(0, p.mp) / Math.max(1, p.maxMp)).toFixed(3)})`, 'transform');
        const syn = Math.min(100, Math.floor(p.synergy || 0));
        set(U.v.syn, 'synT', `scaleX(${(syn / 100).toFixed(3)})`, 'transform');
        U.v.synBar.classList.toggle('full', syn >= 100);
        set(U.v.synl, 'synL', syn >= 100 ? 'CONVERGENCE READY · R' : `SYNERGY ${syn}%`);
      }
      // avatar + identity
      const HC = typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES[p.classId] : null;
      const clsId = ['vanguard', 'ranger', 'arcanist', 'berserker'].includes(p.classId) ? p.classId : 'vanguard';
      if (U.avCls !== clsId) {
        U.avCls = clsId;
        const ring = U.av.querySelector('.ring');
        if (ring) ring.innerHTML = `<img src="${ICON_BASE}portrait_${clsId}.webp?v=4" alt="${clsId}" decoding="async"/>`;
      }
      set(U.av.querySelector('.lvl'), 'avL', String(p.level));
      set(U.id.querySelector('.nm'), 'idN', p.name || 'Hero');
      set(U.id.querySelector('.sub'), 'idS', `${HC ? HC.title : p.classId} · Level ${p.level}`);
      set(U.id.querySelector('.g b'), 'idG', String(p.gold));
      set(U.id.querySelector('.s b'), 'idSh', String(p.shards));
      // cooldown sweeps (max learned from the moment a cooldown starts, so talents / haste are included)
      const cds = p.cooldowns || {};
      for (const [sid, s] of U.slotEntries) {
        let frac = 0;
        if (sid === 'slot-5') {
          const syn = Math.min(100, p.synergy || 0);
          frac = 1 - syn / 100;
          if (s.ringFrac !== frac) {
            s.ringFrac = frac;
            s.fg.style.strokeDashoffset = String(RING_C * frac);
          }
        } else {
          const key = sid === 'slot-potion' ? 'potion' : sid.slice(5);
          const cd = cds[key] || 0;
          const prev = U.cd[key] || 0;
          if (cd > prev + 0.05) U.cdMax[key] = cd;
          if (prev > 0.05 && cd <= 0.05) {
            s.el.classList.add('ui-ready-flash');
            clearTimeout(s.readyTimer);
            s.readyTimer = setTimeout(() => s.el.classList.remove('ui-ready-flash'), 480);
          }
          U.cd[key] = cd;
          frac = cd > 0.05 ? Math.min(1, cd / (U.cdMax[key] || cd)) : 0;
          if (s.ringFrac !== frac) {
            s.ringFrac = frac;
            s.fg.style.strokeDashoffset = String(RING_C * (1 - frac));
          }
        }
        if (s.last !== frac) {
          s.last = frac;
          s.sw.style.setProperty('--cd', frac.toFixed(3));
        }
      }
      if (U.potN) set(U.potN, 'potNTxt', String(p.potions || 0));   // cache key must differ from the element's own key
      // quick-menu talent badge
      const tb = U.quick.querySelector('[data-a="talents"]');
      if (tb && this.talentPointsTotal) tb.classList.toggle('has', this.talentPointsTotal() > this.talentPointsSpent());
      // status line
      U.statusT -= 0.1;
      if (U.statusT <= 0) {
        U.statusT = 0.5;
        const room = (document.getElementById('hud-room-code') || {}).textContent || '';
        const fps = (document.getElementById('hud-fps') || {}).textContent || '';
        const peers = this.remotePeers ? this.remotePeers.size : 0;
        const online = !!this.channelSubscribed;
        const html = `<b class="${online ? '' : 'off'}"></b>${room}${peers ? ` · ${peers + 1} heroes` : ''} · ${fps}`;
        if (U.statusH !== html) { U.statusH = html; U.status.innerHTML = html; }
      }
      const slotP = document.getElementById('slot-parry');
      if (slotP) slotP.classList.toggle('blocking', !!this._blocking);
      // Live quest-status badge sync on Quest Giver crests ('?' ready > '!' available > '…' active > '✦' done)
      if (this.townNPCs && this.questDefs && this.questStatus) {
        for (let i = 0; i < this.townNPCs.length; i++) {
          const npc = this.townNPCs[i];
          if (!npc || !npc.questZone || !npc.nameplateSprite || npc.meshRoot?.visible === false) continue;
          let hasReady = false, hasAvail = false, hasActive = false;
          for (let q = 0; q < this.questDefs.length; q++) {
            const qd = this.questDefs[q];
            if (qd.zone !== npc.questZone) continue;
            const st = this.questStatus(qd);
            if (st === 'ready') { hasReady = true; break; }
            if (st === 'available') hasAvail = true;
            else if (st === 'active') hasActive = true;
          }
          const nextB = hasReady ? '?' : (hasAvail ? '!' : (hasActive ? '…' : '✦'));
          if (npc._liveBadge !== nextB) {
            npc._liveBadge = nextB;
            this.drawNPCNameplateCanvas(npc.nameplateSprite, npc.name, nextB);
          }
        }
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (this._aaa) this.updateAAAUI(dt);
    }
  });
})();
