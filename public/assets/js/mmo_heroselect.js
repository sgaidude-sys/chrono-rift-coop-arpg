/* =============================================================================
 * Chrono-Rift — hero select: "WHO FOLLOWS THE SIGNAL?"
 *
 *  Four illustrated class cards over the live village (the title's scenic camera keeps
 *  turning behind them, with the rift, lightning and embers from mmo_frontend.js):
 *    top     kicker, the title in warm gold-ivory, one line of lore
 *    middle  the four cards in class-tinted ornate frames (gold Vanguard, emerald Ranger,
 *            arcane Arcanist, amber-red Berserker): portrait, crest, calling, weapon, line
 *    bottom  ‹ BACK · hero name + realm · BEGIN YOUR JOURNEY ›
 *  Motion: the cards fly in from the right one after another (the wrapper animates); the card
 *  inside lifts on hover and stays lifted while selected (its own transform, never blocked by
 *  the entrance animation's fill).
 *  Phones: 2 x 2 cards (portrait) or one compact row (landscape); big tap targets.
 *  Keys while open: ← → / 1-4 switch class, Enter begins, Esc goes back.
 *  Keeps every id and callback the game uses (#hero-name-input, #room-code-input,
 *  #modal-room-indicator, .class-card[data-class], .hs-go, .hs-back, selectClassCard,
 *  startOrResumeGame, acctCloseCreate).
 * ============================================================================= */
(function () {
  'use strict';

  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';

  const CLASSES = [
    { id: 'vanguard', name: 'Vanguard', epithet: 'The Sunsteel Bulwark', calling: 'Bastion Guardian', weapon: 'Sword & Shield', line: 'Hold the line when the world breaks.',
      role: 'Tank · Melee', diff: 1, accent: '#e9bc5c' },
    { id: 'ranger', name: 'Ranger', epithet: 'The Emerald Shadow', calling: 'Swift Marksman', weapon: 'Warbow & Daggers', line: 'Find the breach’s heart before it finds you.',
      role: 'Damage · Ranged', diff: 2, accent: '#36d69c' },
    { id: 'arcanist', name: 'Arcanist', epithet: 'The Weaver of Hours', calling: 'Rift Sorcery', weapon: 'Astral Staff', line: 'Turn the rift’s power against itself.',
      role: 'Support · Caster', diff: 3, accent: '#ad7bff' },
    { id: 'berserker', name: 'Berserker', epithet: 'The Crimson Warlord', calling: 'Relentless Fury', weapon: 'Twin Battleaxes', line: 'Make every step toward the rift count.',
      role: 'Bruiser · Melee', diff: 2, accent: '#ff7d45' }
  ];
  const BY_ID = {}; CLASSES.forEach(c => { BY_ID[c.id] = c; });

  // ---- ornate frame (9-slice border-image): double rule, corner curls and diamonds -------------
  function frameSVG(col) {
    const c = col.replace('#', '%23');
    const corner = `<path d='M3 20 C3 10 10 3 20 3' fill='none' stroke='${c}' stroke-width='1.8'/>`
      + `<path d='M9 24 C9 15 15 9 24 9' fill='none' stroke='${c}' stroke-opacity='.72' stroke-width='1.2'/>`
      + `<path d='M7.5 4.2 L10.8 7.5 L7.5 10.8 L4.2 7.5 Z' fill='${c}'/>`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'>`
      + `<rect x='1' y='1' width='94' height='94' fill='none' stroke='${c}' stroke-opacity='.92' stroke-width='1.4'/>`
      + `<rect x='5.5' y='5.5' width='85' height='85' fill='none' stroke='${c}' stroke-opacity='.44' stroke-width='1'/>`
      + `<g>${corner}</g><g transform='translate(96 0) scale(-1 1)'>${corner}</g>`
      + `<g transform='translate(0 96) scale(1 -1)'>${corner}</g><g transform='translate(96 96) scale(-1 -1)'>${corner}</g></svg>`;
    return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
  }
  window.CR_FRAME_SVG = frameSVG;                 // the title screen's buttons use the same frame
  const GOLD_FRAME = frameSVG('#d9b56a');

  const CSS = `
  #hero-modal.hs { display: none; padding: 0 !important; z-index: 80; align-items: stretch !important; justify-content: stretch !important;
    width: 100vw; max-width: 100vw; height: 100vh; height: 100dvh; overflow: hidden;
    background: radial-gradient(ellipse 120% 70% at 50% 100%, rgba(6,7,14,.92) 0%, rgba(6,7,14,.55) 45%, rgba(6,7,14,0) 75%),
                linear-gradient(180deg, rgba(6,7,14,.7) 0%, rgba(6,7,14,.15) 26%, rgba(6,7,14,0) 40%) !important; }
  #hero-modal.hs.active { display: block; }
  #hero-modal .hs-root { position: absolute; inset: 0; width: 100vw; max-width: 100vw; overflow: hidden; color: #F5F2EB; font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif; --acc: #e9bc5c;
    display: flex; flex-direction: column; padding: calc(74px + env(safe-area-inset-top)) clamp(18px, 4.5vw, 72px) calc(16px + env(safe-area-inset-bottom)); box-sizing: border-box; }
  .hs-root button { font-family: inherit; }
  /* ---------- header ---------- */
  .hs-head { flex: none; }
  .hs-kick { display: flex; align-items: center; gap: 12px; font: 600 11px 'Cinzel', serif; letter-spacing: .32em; color: #d9b56a; text-transform: uppercase; }
  .hs-kick i { width: 46px; height: 1px; background: linear-gradient(90deg, transparent, #d9b56a); position: relative; }
  .hs-kick i:last-child { background: linear-gradient(270deg, transparent, #d9b56a); }
  .hs-h1 { margin: 10px 0 6px; font: 700 clamp(30px, 4.4vw, 62px)/1.05 'Cinzel', serif; letter-spacing: .06em; text-transform: uppercase;
    background: linear-gradient(180deg, #fff8e6 0%, #f1dcab 38%, #d2a85a 62%, #f6e7c2 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 2px 0 rgba(40,24,6,.55)) drop-shadow(0 0 22px rgba(255,214,140,.22)); }
  .hs-sub { font-size: clamp(13px, 1.2vw, 16px); color: rgba(245,242,235,.86); text-shadow: 0 1px 6px rgba(0,0,0,.8); }
  /* ---------- cards ---------- */
  .hs-cards { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(12px, 1.8vw, 28px); align-items: end;
    width: min(1120px, 100%); margin: 0 auto; padding: 30px 0 22px; }
  .hs-cw { min-width: 0; }
  #hero-modal.hs-fly .hs-cw { animation: hsFly .68s cubic-bezier(.22,1,.36,1) both; animation-delay: calc(var(--i) * 90ms + 50ms); }
  @keyframes hsFly { from { opacity: 0; transform: translateX(84px); } to { opacity: 1; transform: translateX(0); } }
  .hs-root .class-card { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; align-items: center; text-align: center; width: 100%; position: relative;
    padding: 14px 14px 16px; border: 14px solid transparent; border-image: var(--frame) 24 / 14px / 0 stretch; margin: 0;
    background: linear-gradient(180deg, rgba(16,19,30,.94), rgba(8,10,17,.98)) border-box; background-clip: border-box;
    box-shadow: 0 14px 28px rgba(0,0,0,.62); -webkit-tap-highlight-color: transparent;
    transform: translateY(var(--archY, 0px)) rotate(var(--archRot, 0deg)) scale(1); transition: transform .28s cubic-bezier(.22,1,.36,1), box-shadow .28s ease, filter .28s ease; filter: saturate(.92) brightness(.94); }
  @media (min-width: 901px) {
    .hs-cw[style*="--i:0"] .class-card { --archY: 12px; --archRot: -1.4deg; }
    .hs-cw[style*="--i:1"] .class-card { --archY: -4px; --archRot: -0.4deg; }
    .hs-cw[style*="--i:2"] .class-card { --archY: -4px; --archRot: 0.4deg; }
    .hs-cw[style*="--i:3"] .class-card { --archY: 12px; --archRot: 1.4deg; }
  }
  .hs-por { position: relative; width: 100%; aspect-ratio: 1 / 1; max-height: 34vh; margin: -6px 0 12px; overflow: hidden;
    background: radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--c) 34%, #0b0d15) 0%, #090b12 72%); border: 1px solid color-mix(in srgb, var(--c) 55%, transparent); }
  .hs-por > img { width: 100%; height: 100%; object-fit: cover; display: block; transform: scale(1.04); transition: transform .5s cubic-bezier(.22,1,.36,1); }
  .hs-badge { position: absolute; right: 7px; bottom: 7px; width: 38px; height: 38px; border-radius: 50%; overflow: hidden; border: 1.5px solid var(--c);
    box-shadow: 0 0 12px color-mix(in srgb, var(--c) 60%, transparent), 0 2px 6px rgba(0,0,0,.7); background: #090b12; }
  .hs-badge img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .hs-call { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .26em; color: var(--c); text-transform: uppercase; }
  .hs-cn { margin: 5px 0 2px; font: 700 clamp(18px, 1.7vw, 25px) 'Cinzel', serif; letter-spacing: .1em; text-transform: uppercase; color: #fbf1da; }
  .hs-wp { font-size: 12.5px; color: rgba(245,242,235,.82); }
  .hs-line { margin: 10px 0 0; font-size: 12.5px; line-height: 1.45; color: rgba(245,242,235,.72); min-height: 2.9em; }
  .hs-role { margin-top: 6px; font-size: 10px; letter-spacing: .16em; color: rgba(245,242,235,.42); text-transform: uppercase; }
  .hs-sel { margin-top: 12px; padding: 7px 18px; font: 700 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .2em; color: #f3e6c4; text-transform: uppercase; position: relative;
    background: linear-gradient(180deg, rgba(48,40,28,.95), rgba(20,16,10,.96)); border: 1px solid color-mix(in srgb, var(--c) 70%, #000);
    clip-path: polygon(10px 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 10px 100%, 0 50%); transition: color .25s, background .25s; }
  .hs-root .class-card.selected .hs-sel { color: #140e04; font-weight: 800; background: linear-gradient(180deg, #fff7df 0%, #f5d88c 65%, #d9ad52 100%);
    border-color: #ffe39a; box-shadow: 0 0 14px color-mix(in srgb, var(--c) 65%, transparent); }
  .hs-root .class-card.selected .hs-sel::after { content: ' ✓'; }
  .hs-root .class-card.selected, .hs-root .class-card:focus-visible { transform: translateY(-14px) rotate(0deg) scale(1.02); filter: none;
    box-shadow: 0 26px 44px rgba(0,0,0,.76), 0 0 0 1px var(--c), 0 0 22px color-mix(in srgb, var(--c) 44%, transparent); z-index: 2; }
  .hs-root .class-card.selected .hs-por > img { transform: scale(1.1); }
  body:not(.touch-ui) .hs-root .class-card:hover,
  body:not(.touch-ui) .hs-root .class-card.hs-hover { transform: translateY(-16px) rotate(0deg) scale(1.03); filter: none;
    box-shadow: 0 24px 40px rgba(0,0,0,.72), 0 0 0 1px color-mix(in srgb, var(--c) 85%, transparent), 0 0 18px color-mix(in srgb, var(--c) 34%, transparent); z-index: 3; }
  body:not(.touch-ui) .hs-root .class-card.selected:hover,
  body:not(.touch-ui) .hs-root .class-card.selected.hs-hover { transform: translateY(-20px) rotate(0deg) scale(1.035); z-index: 4; }
  body:not(.touch-ui) .hs-root .class-card:hover .hs-por > img,
  body:not(.touch-ui) .hs-root .class-card.hs-hover .hs-por > img { transform: scale(1.1); }
  .hs-root .class-card:active { transform: translateY(-10px) rotate(0deg) scale(1.0); }
  /* ---------- bottom bar ---------- */
  .hs-bar { flex: none; display: flex; align-items: center; justify-content: center; gap: clamp(12px, 2.4vw, 34px); }
  .hs-btn, #hero-modal .hs-bar .hs-back, body.cr-create #hero-modal .hs-bar .hs-back { all: unset; box-sizing: border-box; cursor: pointer; position: relative; display: inline-flex; align-items: center; gap: 10px;
    padding: 12px 22px; border: 12px solid transparent; border-image: ${GOLD_FRAME} 24 / 12px / 0 stretch; margin: -12px 0;
    background: linear-gradient(180deg, rgba(38,30,16,.92), rgba(14,11,6,.95)) padding-box; background-clip: padding-box;
    font: 700 13px 'Cinzel', serif; letter-spacing: .16em; color: #f5e6bf; text-transform: uppercase; text-shadow: 0 1px 2px #000;
    transition: transform .2s ease, filter .2s ease, color .2s ease; -webkit-tap-highlight-color: transparent; white-space: nowrap; left: auto; top: auto; right: auto; bottom: auto; }
  body.cr-lyra-call #hero-modal .hs-bar .hs-back { display: none !important; }
  .hs-btn::before, .hs-btn::after, #hero-modal .hs-bar .hs-back::before, #hero-modal .hs-bar .hs-back::after { content: ''; position: absolute; top: 50%; width: 7px; height: 7px; margin-top: -3.5px;
    transform: rotate(45deg); background: #e8c97c; box-shadow: 0 0 8px rgba(232,201,124,.8); }
  .hs-btn::before, #hero-modal .hs-bar .hs-back::before { left: -16px; } .hs-btn::after, #hero-modal .hs-bar .hs-back::after { right: -16px; }
  .hs-btn:hover, #hero-modal .hs-bar .hs-back:hover { color: #fff8e4; filter: brightness(1.15) drop-shadow(0 0 10px rgba(232,201,124,.35)); transform: translateY(-1px); }
  .hs-btn:active, #hero-modal .hs-bar .hs-back:active { transform: translateY(1px); }
  .hs-go { font-size: 14px; padding: 14px 26px; }
  .hs-go::after { content: ''; }
  .hs-go .chev { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 16px; line-height: 1; margin-left: 2px; }
  .hs-mid { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .hs-cap { font: 600 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .26em; color: rgba(245,242,235,.6); text-transform: uppercase; white-space: nowrap; }
  .hs-row { display: flex; gap: 18px; align-items: flex-end; }
  .hs-field { min-width: 0; }
  .hs-field label { display: block; font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .24em; color: rgba(245,242,235,.76); margin-bottom: 3px; }
  .hs-field input { all: unset; box-sizing: border-box; width: 190px; padding: 5px 0; font: 600 15px 'Plus Jakarta Sans', sans-serif; color: #F5F2EB; border-bottom: 1px solid rgba(217,181,106,.55); transition: border-color .2s; }
  #hero-name-input { padding: 7px 10px; background: rgba(8,10,18,.62); border: 1px solid rgba(217,181,106,.5); }
  #hero-name-input:focus { border-color: #fff3cf; background: rgba(14,17,28,.86); box-shadow: 0 0 0 2px rgba(255,243,207,.26); }
  .hs-field input:focus { border-bottom-color: #fff3cf; }
  .hs-field input::placeholder { color: rgba(245,242,235,.62); }
  .hs-realm-btn { all: unset; box-sizing: border-box; cursor: pointer; display: block; max-width: 170px; padding: 6px 0 5px; font: 600 13px 'Plus Jakarta Sans', sans-serif; color: #F5F2EB;
    border-bottom: 1px solid rgba(217,181,106,.3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hs-realm-btn em { font-style: normal; color: #d9b56a; font-size: 10px; margin-left: 8px; letter-spacing: .12em; }
  .hs-realm-pop { position: absolute; bottom: calc(100% + 14px); left: 50%; transform: translateX(-50%); width: 340px; padding: 16px; display: none; z-index: 3;
    background: rgba(11,14,22,.96); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); border: 1px solid rgba(201,164,82,.45); border-radius: 2px; box-shadow: 0 18px 50px rgba(0,0,0,.78); }
  .hs-realm-pop.on { display: block; }
  .hs-realm-pop input { width: 100% !important; font-family: 'JetBrains Mono', monospace !important; letter-spacing: .08em; margin-bottom: 12px; }
  .hs-realm-pop .row { display: flex; gap: 8px; } .hs-realm-pop .row button { flex: 1; }
  .hs-ghost { all: unset; cursor: pointer; text-align: center; padding: 8px 10px; font: 600 11.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .08em; color: #e6e1d6;
    background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); border: 1px solid rgba(154,164,184,.28); border-radius: 2px; }
  .hs-ghost:hover { border-color: rgba(201,164,82,.7); color: #f6e7be; }
  .hs-realm-pop p { margin: 10px 0 0; font-size: 11px; color: rgba(245,242,235,.5); line-height: 1.5; }
  .hs-keys { flex: none; margin-top: 12px; font-size: 10.5px; letter-spacing: .16em; color: rgba(245,242,235,.45); text-transform: uppercase; }
  .hs-keys b { color: #e8c97c; font-weight: 700; margin-right: 4px; } .hs-keys span { margin-right: 18px; }
  .hs-bar .hs-go.nudge { animation: hsNudge .45s ease; }
  @keyframes hsNudge { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
  /* ---------- short desktop windows ---------- */
  @media (max-height: 760px) and (min-width: 901px) { .hs-line { display: none; } .hs-por { max-height: 26vh; } .hs-root { padding-top: calc(64px + env(safe-area-inset-top)); } }
  /* ---------- portrait / narrow mobile: 2 x 2 ---------- */
  @media (max-width: 900px) {
    #hero-modal .hs-root { padding: calc(54px + env(safe-area-inset-top)) 12px calc(14px + env(safe-area-inset-bottom)); }
    .hs-kick { font-size: 9px; letter-spacing: .22em; } .hs-kick i { width: 22px; }
    .hs-h1 { font-size: clamp(22px, 7vw, 30px); margin: 4px 0 2px; } .hs-sub { font-size: 12px; }
    .hs-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 10px; padding: 10px 0 8px; align-items: stretch; align-content: center; }
    .hs-root .class-card { padding: 6px 6px 9px; border-width: 12px; border-image-width: 12px; }
    .hs-por { aspect-ratio: 16 / 10; margin: -2px 0 6px; max-height: none; } .hs-por > img { object-position: 50% 22%; }
    .hs-badge { width: 28px; height: 28px; right: 5px; bottom: 5px; }
    .hs-call { font-size: 8.5px; letter-spacing: .16em; } .hs-cn { font-size: 15.5px; margin: 3px 0 1px; } .hs-wp { font-size: 11px; }
    .hs-line, .hs-role { display: none; } .hs-sel { margin-top: 6px; padding: 5px 12px; font-size: 9.5px; }
    .hs-root .class-card.selected { transform: translateY(-6px) scale(1.02); }
    .hs-bar { display: grid; grid-template-columns: auto 1fr; grid-template-areas: 'mid mid' 'back go'; gap: 10px 10px; padding-bottom: 2px; }
    .hs-mid { grid-area: mid; margin-bottom: 2px; } #hero-modal .hs-bar .hs-back { grid-area: back; } .hs-bar .hs-go { grid-area: go; justify-content: center; }
    .hs-cap { display: none; } .hs-field input { width: min(50vw, 210px); } .hs-realm-btn em { display: none; } .hs-realm-btn::after { content: ' ›'; color: #d9b56a; }
    .hs-btn, #hero-modal .hs-bar .hs-back, body.cr-create #hero-modal .hs-bar .hs-back { padding: 10px 14px; margin: 0; font-size: 12px; min-height: 42px; }
    .hs-btn::before, .hs-btn::after, #hero-modal .hs-bar .hs-back::before, #hero-modal .hs-bar .hs-back::after { display: none; }
    .hs-keys { display: none; } .hs-realm-pop { width: min(340px, calc(100vw - 24px)); }
  }
  /* ---------- landscape phones: one compact row ---------- */
  @media (max-height: 520px) and (orientation: landscape) {
    #hero-modal .hs-root { padding: calc(8px + env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left)); }
    .hs-kick, .hs-sub, .hs-keys, .hs-line, .hs-role, .hs-cap { display: none; }
    .hs-h1 { font-size: 20px; margin: 0; }
    .hs-cards { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; padding: 10px 0 8px; align-items: center; }
    .hs-root .class-card { padding: 4px 4px 8px; border-width: 10px; border-image-width: 10px; }
    .hs-por { aspect-ratio: 16 / 10; margin: 0 0 5px; max-height: 30vh; } .hs-por > img { object-position: 50% 22%; }
    .hs-badge { width: 24px; height: 24px; } .hs-call { font-size: 8px; letter-spacing: .14em; } .hs-cn { font-size: 14px; margin: 2px 0 0; } .hs-wp { font-size: 10px; }
    .hs-sel { display: none; }
    .hs-root .class-card.selected { transform: translateY(-6px) scale(1.02); }
    .hs-btn, #hero-modal .hs-bar .hs-back, body.cr-create #hero-modal .hs-bar .hs-back { padding: 9px 14px; font-size: 11.5px; }
    .hs-field input { width: 160px; font-size: 13px; }
  }
  body.hs-open #hud-top, body.hs-open #hud-bottom, body.hs-open #chat-panel, body.hs-open #minimap-wrap, body.hs-open #ui-quick, body.hs-open #ui-status, body.hs-open #ui-avatar,
  body.hs-open #touch-joystick, body.hs-open #ui-ident, body.hs-open #mmo-quick, body.hs-open #mmo-xpbar, body.hs-open #story-tracker, body.hs-open #coop-roster, body.hs-open #epic-combo,
  body.hs-open #interact-prompt, body.hs-open #center-banner, body.hs-open #loot-feed, body.hs-open #boss-hud,
  body.hs-open #cr-op-hints, body.hs-open #dir-moves, body.hs-open #cr-tal-nudge, body.hs-open #cr-obj-chip, body.hs-open #cr-equip-card { visibility: hidden !important; }
  body.hs-open canvas + div .npc-label, body.hs-open .nameplate-html { visibility: hidden !important; }
  `;

  const LABELS = { 'CREATE HERO': 'BEGIN YOUR JOURNEY', 'ENTER ASHENVALE': 'BEGIN YOUR JOURNEY' };

  function build() {
    const modal = document.getElementById('hero-modal');
    if (!modal || modal.classList.contains('hs')) return;
    const st = document.createElement('style'); st.id = 'heroselect-css'; st.textContent = CSS; document.head.appendChild(st);
    let savedName = '';
    try { savedName = localStorage.getItem('arpg_hero_name') || ''; } catch (e) { /* storage blocked */ }
    const oldName = document.getElementById('hero-name-input');
    const oldRoom = document.getElementById('room-code-input');
    const nameVal = (oldName && oldName.value) || savedName;
    const roomVal = (oldRoom && oldRoom.value) || 'ASHEN-1';
    modal.classList.add('hs');
    modal.innerHTML = `
      <div class="hs-root">
        <div class="hs-head">
          <div class="hs-kick"><i></i>The Last Light of Ashenvale<i></i></div>
          <div class="hs-h1">Who Follows the Signal?</div>
          <div class="hs-sub">Choose a champion. The truth waits beyond the Rift.</div>
        </div>
        <div class="hs-cards">${CLASSES.map((c, i) => `
          <div class="hs-cw" style="--i:${i}">
            <button type="button" class="class-card${i === 0 ? ' selected' : ''}" data-class="${c.id}" style="--c:${c.accent};--frame:${frameSVG(c.accent)}" aria-label="${c.name}: ${c.calling}, ${c.weapon}">
              <span class="hs-por"><img src="${ICON_BASE}portrait_${c.id}.webp?v=4" alt="" decoding="async"/><span class="hs-badge"><img src="${ICON_BASE}crest_${c.id}.webp?v=2" alt="" decoding="async"/></span></span>
              <span class="hs-call">${c.calling}</span>
              <span class="hs-cn">${c.name}</span>
              <span class="hs-wp">${c.weapon}</span>
              <span class="hs-line">${c.line}</span>
              <span class="hs-role">${c.role}</span>
              <span class="hs-sel">Select Class</span>
            </button>
          </div>`).join('')}
        </div>
        <div class="hs-bar">
          <button type="button" class="hs-back"><span class="chev">‹</span> Back</button>
          <div class="hs-mid">
            <div class="hs-cap">Select a champion to answer the call</div>
            <div class="hs-row">
              <div class="hs-field"><label for="hero-name-input">HERO NAME</label>
                <input id="hero-name-input" type="text" maxlength="22" placeholder="Name your hero" autocomplete="off" spellcheck="false" /></div>
              <div class="hs-field" style="position:relative"><label>REALM</label>
                <button type="button" class="hs-realm-btn"><span class="hs-realm-lbl"></span><em>CHANGE</em></button><span id="modal-room-indicator" hidden></span>
                <div class="hs-realm-pop">
                  <label for="room-code-input">REALM CODE</label>
                  <div class="hs-field"><input id="room-code-input" type="text" maxlength="18" autocomplete="off" spellcheck="false" /></div>
                  <div class="row"><button type="button" class="hs-ghost" data-act="public">Public realm</button><button type="button" class="hs-ghost" data-act="private">New private realm</button></div>
                  <p>Friends who enter the same code play in your world.</p>
                </div>
              </div>
            </div>
          </div>
          <button type="button" class="hs-btn hs-go"><span class="hs-go-t">BEGIN YOUR JOURNEY</span> <span class="chev">›</span></button>
        </div>
        <div class="hs-keys"><span><b>← →</b>Select</span><span><b>Enter</b>Confirm</span><span><b>Esc</b>Back</span></div>
      </div>`;
    const nameIn = document.getElementById('hero-name-input');
    const roomIn = document.getElementById('room-code-input');
    nameIn.value = nameVal; roomIn.value = roomVal;
    const lbl = modal.querySelector('.hs-realm-lbl');
    const syncInd = () => { const v = (roomIn.value || 'ASHEN-1').trim().toUpperCase(); lbl.textContent = v === 'ASHEN-1' ? 'Ashen-1 · Public' : v; };
    syncInd();
    try { new MutationObserver(syncInd).observe(document.getElementById('modal-room-indicator'), { childList: true, characterData: true, subtree: true }); } catch (e) { /* no observer */ }
    // other modules set the button's text ("CREATE HERO", "ANSWER THE CALL"...): keep the label + chevron
    const go = modal.querySelector('.hs-go');
    const fixGo = () => {
      const t = go.querySelector('.hs-go-t');
      const raw = (t ? t.textContent : go.textContent).replace('›', '').trim();
      const want = LABELS[raw] || raw || 'BEGIN YOUR JOURNEY';
      if (!t || t.textContent !== want || !go.querySelector('.chev')) go.innerHTML = `<span class="hs-go-t">${want}</span> <span class="chev">›</span>`;
    };
    try { new MutationObserver(fixGo).observe(go, { childList: true, characterData: true, subtree: true }); } catch (e) { /* no observer */ }
    const pop = modal.querySelector('.hs-realm-pop');
    const g = () => window.game;
    modal.querySelector('.hs-realm-btn').addEventListener('click', () => { pop.classList.toggle('on'); if (pop.classList.contains('on')) roomIn.focus(); });
    roomIn.addEventListener('input', () => { if (g()) g().onRoomInputChanged(roomIn.value); syncInd(); });
    roomIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); pop.classList.remove('on'); } });
    pop.addEventListener('click', (e) => {
      const act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
      if (!act || !g()) return;
      if (act === 'public') g().selectPublicRealm(); else g().generatePrivateRoomCode();
      syncInd();
    });
    modal.querySelectorAll('.class-card').forEach((el) => {
      el.addEventListener('click', () => { if (g()) g().selectClassCard(el.getAttribute('data-class')); });
      el.addEventListener('mouseenter', () => { const a = g() && g().audio; if (a?.playCardHover) a.playCardHover(); else a?.playSample?.('ui_hover', 1.0, 0.18); });
      el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') el.classList.add('hs-hover'); });
      el.addEventListener('pointerleave', () => { el.classList.remove('hs-hover'); });
    });
    const back = () => {
      const game = g();
      pop.classList.remove('on');
      if (!game) return;
      if (game._acctCreate && game._acct && game._acct.chars && game._acct.chars.length > 0 && game.acctCloseCreate) {
        game.acctCloseCreate();
      } else {
        game._acctCreate = false;
        game._acctStarted = false;
        window.CR_TITLE_DISMISSED = false;
        document.body.classList.remove('cr-create', 'hs-open', 'cr-acct-on');
        modal.classList.remove('active');
        if (game.showTitleScreen) game.showTitleScreen();
      }
    };
    modal.querySelector('.hs-back').addEventListener('click', back);
    go.addEventListener('click', () => { pop.classList.remove('on'); if (g()) g().startOrResumeGame(); });
    // keyboard: arrows / 1-4 switch hero, Enter begins, Esc back (ignored while typing in a field)
    window.addEventListener('keydown', (e) => {
      if (!modal.classList.contains('active') || document.body.classList.contains('cr-title-on') || document.body.classList.contains('cr-acct-on')) return;
      const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
      const game = g(); if (!game) return;
      const cur = Math.max(0, CLASSES.findIndex(c => c.id === game.player.classId));
      let next = -1;
      if (!typing && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) next = (cur + 1) % CLASSES.length;
      else if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) next = (cur + CLASSES.length - 1) % CLASSES.length;
      else if (!typing && /^[1-4]$/.test(e.key)) next = +e.key - 1;
      else if (e.key === 'Escape' && !pop.classList.contains('on')) { if (game._acctCreate) { e.preventDefault(); e.stopImmediatePropagation(); back(); } return; }
      else if (e.key === 'Enter' && (!typing || e.target === nameIn)) { e.preventDefault(); e.stopImmediatePropagation(); pop.classList.remove('on'); game.startOrResumeGame(); return; }
      if (next >= 0) { e.preventDefault(); e.stopImmediatePropagation(); game.selectClassCard(CLASSES[next].id); }
      else if (!typing && (/^Arrow/.test(e.key) || /^[wasdqezx ]$/i.test(e.key))) { e.preventDefault(); e.stopImmediatePropagation(); }   // the hero holds still
    }, true);
    renderDetails('vanguard');
  }

  // the bar follows the chosen class (name placeholder, accent)
  function renderDetails(id) {
    const c = BY_ID[id] || CLASSES[0];
    const modal = document.getElementById('hero-modal'); if (!modal) return;
    const root = modal.querySelector('.hs-root'); if (!root) return;
    root.style.setProperty('--acc', c.accent);
    for (const card of root.querySelectorAll('.class-card')) {
      card.setAttribute('aria-pressed', String(card.dataset.class === c.id));
    }
    const ni = document.getElementById('hero-name-input');
    if (ni && !document.body.classList.contains('cr-lyra-call')) ni.placeholder = `Name your ${c.name}`;
    const cap = modal.querySelector('.hs-cap'); if (cap) cap.textContent = `${c.epithet} answers the call`;
  }

  // build as soon as this script runs (before the game constructor touches the inputs)
  if (document.getElementById('hero-modal')) build(); else document.addEventListener('DOMContentLoaded', build);

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { selectClassCard: GP.selectClassCard, openModal: GP.openModal, closeModals: GP.closeModals, enterWorld: GP.enterWorld, renderFrame: GP.renderFrame };
  const _c = new THREE.Vector3(), _l = new THREE.Vector3();
  Object.assign(GP, {
    _syncHsOpen() {
      const hm = (this.ui && this.ui.heroModal) || document.getElementById('hero-modal');
      const open = !!(hm && hm.classList.contains('active') && hm.classList.contains('hs')
        && !document.body.classList.contains('cr-title-on')
        && !document.body.classList.contains('cr-acct-on'));
      if (open !== !!this._hsOpen) {
        this._hsOpen = open;
        document.body.classList.toggle('hs-open', open);
        this._hsScene = null;
        if (open) { this.replayHeroCardFlyIn(); this.syncHeroSelectLabel(); }
      }
      return open;
    },
    selectClassCard(classId, silent) {
      const r = orig.selectClassCard.apply(this, arguments);
      if (BY_ID[classId]) {
        renderDetails(classId);
        if (!silent && !this.audio?.playHerald) this.audio?.playSample?.('ui_select', 1.0, 0.3);
      }
      return r;
    },
    openModal(id) {
      const r = orig.openModal.apply(this, arguments);
      if (id === 'hero-modal') { this.syncHeroSelectLabel(); this._syncHsOpen(); }
      return r;
    },
    closeModals() {
      const r = orig.closeModals ? orig.closeModals.apply(this, arguments) : undefined;
      this._syncHsOpen();
      return r;
    },
    enterWorld() {
      const r = orig.enterWorld ? orig.enterWorld.apply(this, arguments) : undefined;
      this.syncHeroSelectLabel();
      this._syncHsOpen();
      return r;
    },
    // South-looking-North vista matching the title camera so the Northern sky rift never jumps
    feScenicCamera(dt) {
      const cam = this.camera, p = this.player; if (!cam || !p) return;
      const T = this._hsScene || (this._hsScene = { t: this._title ? this._title.t : 0, cx: p.pos.x, cz: p.pos.z });
      T.t += Math.min(dt || 1 / 60, 0.05);
      const sway = Math.sin(T.t * 0.14) * 5.5;
      const camX = T.cx - 4.0 + sway, camZ = T.cz - 40.0 + Math.cos(T.t * 0.11) * 2.5;
      const th = this.terrainVisualHeight ? this.terrainVisualHeight(camX, camZ) : 0;
      _c.set(camX, Math.max(th + 5.5, 13.5 + Math.sin(T.t * 0.17) * 1.4), camZ);
      cam.position.copy(_c);
      _l.set(T.cx - 5.5 + sway * 0.35, 12.0, T.cz + 6.0);
      cam.lookAt(_l);
      if (Math.abs(cam.fov - 52) > 0.1) { cam.fov = 52; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    },
    replayHeroCardFlyIn() {
      const hm = document.getElementById('hero-modal');
      if (!hm) return;
      clearTimeout(this._hsFlyTimer);
      hm.classList.remove('hs-fly');
      void hm.offsetWidth;
      hm.classList.add('hs-fly');
      this._hsFlyTimer = setTimeout(() => { hm.classList.remove('hs-fly'); }, 1150);
    },
    renderFrame() {
      const hm = this.ui && this.ui.heroModal;
      const open = !!(hm && hm.classList.contains('active') && hm.classList.contains('hs')
        && !document.body.classList.contains('cr-title-on')
        && !document.body.classList.contains('cr-acct-on'));
      if (open !== !!this._hsOpen) {
        this._hsOpen = open; document.body.classList.toggle('hs-open', open); this._hsScene = null;
        // replay the cards' entrance each time Hero Select becomes visible
        if (open) { this.replayHeroCardFlyIn(); this.syncHeroSelectLabel(); }
      }
      if (open && !this.cutsceneActive && this.player && this.camera) {
        const now = performance.now(), dt = this._hsLast ? (now - this._hsLast) / 1000 : 1 / 60; this._hsLast = now;
        this.feScenicCamera(dt);
      }
      return orig.renderFrame.apply(this, arguments);
    },
    syncHeroSelectLabel() {
      const b = document.querySelector('#hero-modal .hs-go .hs-go-t') || document.querySelector('#hero-modal .hs-go');
      if (b && this.isInWorld) b.textContent = 'RETURN TO THE REALM';
      if (this.player) renderDetails(this.player.classId || 'vanguard');
    }
  });

  window.CR_HEROSELECT = { CLASSES };
})();
