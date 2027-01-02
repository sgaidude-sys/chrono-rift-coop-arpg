/* Shipwreck Cove — the desktop chapter, objective and subtitle treatment.
 * Driven by scene transitions, no extra render pass or per-frame DOM work.
 */
(function () {
  'use strict';
  const stages = ['wake', 'tear', 'arrive', 'seal', 'retreat'];
  const sigil = `<svg viewBox="0 0 68 68" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="34" cy="34" r="24" stroke-dasharray="32 5.7" transform="rotate(7 34 34)"/>
    <path d="M34 2v13m0 38v13M2 34h13m38 0h13M14 14l6 6m28 28 6 6M14 54l6-6m28-28 6-6" opacity=".68"/>
    <path d="M39 12 20 38l12-3-4 21 20-27-12 4z" fill="currentColor" stroke="none"/>
    <path d="M22 44a16 16 0 0 1 6-25M46 24a16 16 0 0 1-6 25" opacity=".7"/>
  </svg>`;
  const D = 'body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui)';
  const fightHud = D + ':is([data-cove-shot="omen"],[data-cove-shot="tear"],[data-cove-shot="arrive"],[data-cove-shot="stand"],[data-cove-shot="broken"],[data-cove-shot="climax"])';
  const css = `
  ${D} { --cv-gold:#f5d595; --cv-text:#fff8e8; --cv-edge:clamp(24px,3.5vw,80px);
    --cv-shadow:0 1px 3px #02060b,0 2px 14px #02060bc9; --cv-gap:clamp(18px,4.8vh,72px); }
  ${D} #chat-panel:not(:focus-within) {opacity:0!important;pointer-events:none!important}
  ${D} #chat-panel:not(:focus-within) * {pointer-events:none!important}
  ${D} :is(#minimap-wrap,#ui-avatar,#ui-ident,#mmo-xpbar,#touch-joystick,#touch-moves,#ui-status,.zone-pill,#travel-bar,
    #ui-quick .sep,#ui-quick button:not([data-a="audio"],[data-a="gear"],:last-child),#skill-bar .skill-slot.cr-locked:not(.cr-ultcall)) {display:none!important}
  /* Repainting the name, changing HP and fading a toast together can
     rasterize the whole HUD at the roar and again at the first Hammer.
     Keep the three small layers only for the desktop beach sequence. */
  ${fightHud} #hud-toast {will-change:opacity;transform:translate3d(-50%,0,0)}
  ${fightHud} #boss-hud .boss-hp-track {will-change:transform;isolation:isolate}
  ${fightHud} #boss-hud .boss-name-row {will-change:transform}
  /* Loot toasts use the right third at exactly the combo meter's height.
     Give the meter its own lane below the objective during beach combat. */
  ${D} #style-rank {left:var(--cv-edge);right:auto;top:51%;text-align:left}
  ${D} #style-rank .gauge {margin-left:0;margin-right:auto}
  ${D} #style-rank .l {transform-origin:0 70%}
  ${D}:is(.cv-wide,[data-cove-shot="7"],[data-cove-shot="healed"]) #style-rank {opacity:0!important}
  ${D} #ui-quick {top:var(--cv-gap);right:var(--cv-edge);gap:12px}
  ${D} #ui-quick {will-change:opacity;transition:opacity .28s}
  ${D}.cv-wide #ui-quick {opacity:0!important;pointer-events:none!important}
  ${D}.cv-wide #ui-quick * {pointer-events:none!important}
  ${D} #ui-quick button {backdrop-filter:none!important;background:#0c141c99;box-shadow:none;border:1px solid #ffe2aa55}
  ${D} #ui-quick button:hover {border-color:var(--cv-gold);background:#131923}
  ${D}[data-cove-shot="prepare"] :is(#cr-op-banner,#ui-quick,#hud-bottom) {opacity:.005!important;pointer-events:none!important}
  ${D}.cv-wide #cr-op-banner,
  ${D}.cv-wide :is(#hud-top,#cr-goal-arrow,#cr-op-tip,#ui-vitals,#cr-boss-hud,#cr-story-obj),
  ${D}.cv-quiet :is(#cr-goal-arrow,#party-frames,#loot-feed,#cr-loot-labels,#travel-bar),
  ${D} #cr-goal-arrow .d {display:none!important}
  ${D} #cr-goal-arrow .a {border-bottom-color:var(--cv-gold);clip-path:polygon(50% 0,100% 100%,50% 70%,0 100%);zoom:.72}
  ${D} #cr-cine-bars .bar {height:8vh;background:#030609;box-shadow:none}
  ${D} #cr-cine-bars {z-index:39}
  #cv-matte {position:fixed;inset:0;pointer-events:none;z-index:3}
  #cv-matte::before,#cv-matte .wide {content:'';position:absolute;inset:0;transition:opacity .32s;will-change:opacity}
  #cv-matte::before {background:radial-gradient(ellipse 56% 50% at 0 0,#050c17ee,transparent),
    linear-gradient(0deg,#040911e6,transparent 32%),linear-gradient(180deg,#04091166,transparent 19%)}
  #cv-matte .wide {opacity:0;background:linear-gradient(90deg,#030a15d4,transparent 60%),
    linear-gradient(0deg,#030813f5 4%,transparent 38%,transparent 75%,#0c0b1877),
    radial-gradient(ellipse 76% 70%,transparent 44%,#000710a1)}
  ${D}.cv-wide #cv-matte::before {opacity:0}
  ${D}.cv-wide #cv-matte .wide {opacity:1}
  ${D}.cv-quiet:not(.cv-wide) #cv-matte {opacity:.87}
  #cv-title {position:fixed;left:7vw;top:43%;transform:translateY(-50%);pointer-events:none;color:var(--cv-text);
    z-index:41;text-shadow:var(--cv-shadow);display:none}
  ${D}[data-cove-shot="wake"] #cv-title, ${D}[data-cove-shot="arrive"] #cv-title {display:block;animation:cvTitle 1.1s .2s both}
  ${D}[data-cove-shot="wake"] #cv-title {animation:cvTitle .9s .15s both,cvTitleOut .55s 3s forwards}
  @keyframes cvTitleOut {to{opacity:0}}
  #cv-title .pre {display:flex;align-items:center;gap:1em;color:var(--cv-gold);
    font:600 clamp(11px,1vw,16px) Inter,Arial,sans-serif;text-transform:uppercase;letter-spacing:.38em}
  #cv-title svg {width:3em;filter:drop-shadow(0 0 9px #f0af5c70)}
  #cv-title .pre::after {content:'';height:1px;width:9vw;background:linear-gradient(90deg,currentColor,transparent)}
  #cv-title .name {font:600 clamp(42px,6.45vw,124px)/.97 'Cormorant Garamond',Georgia,serif;letter-spacing:-.035em;margin:.16em 0 .31em}
  #cv-title .name span {display:block}
  #cv-title .tag {font:italic clamp(15px,1.6vw,29px)/1.4 Georgia,serif;color:#ffeaca}
  ${D}[data-cove-shot="arrive"] #cv-title {top:64%;--cv-gold:#ffa560;animation:cvTitle .8s both}
  ${D}[data-cove-shot="arrive"] #cv-title .name {font-size:clamp(38px,5.5vw,104px)}
  @keyframes cvTitle {from{opacity:0;transform:translate(-1.4vw,-50%)}to{opacity:1;transform:translate(0,-50%)}}
  @keyframes cvAppear {from{opacity:0;translate:0 6px}to{opacity:1;translate:0 0}}
  @keyframes cvFade {to{opacity:0}}
  ${D} #cr-op-banner.on {left:var(--cv-edge);top:var(--cv-gap);right:auto;transform:none;min-width:0;
    text-align:left;width:clamp(335px,33vw,490px);padding:0 0 0 clamp(40px,3.9vw,74px);border:0;
    color:var(--cv-text);background:none;box-shadow:none;text-shadow:var(--cv-shadow);animation:none}
  ${D} #cr-op-banner.on.pop {animation:cvAppear .36s ease-out both}
  /* The general boss HUD centers this element with !important even during the
     transition into and out of the stand. This layout anchors it by its edge. */
  ${D}.cr-boss-hud-on #cr-op-banner.on {
    opacity:1!important;transform:none!important;transition:none!important;
    left:max(var(--cv-edge),env(safe-area-inset-left));top:var(--cv-gap)!important;
    box-sizing:border-box;max-width:min(25vw,490px);overflow-wrap:anywhere
  }
  @media(max-width:1150px) {
    ${D}.cr-boss-hud-on #cr-op-banner.on {left:16px;padding-left:0;max-width:25vw}
    ${D}.cr-boss-hud-on #cv-chapter svg {display:none}
    ${D}.cr-boss-hud-on #cr-op-banner .t {font-size:17px}
    ${D}.cr-boss-hud-on #cr-op-banner .c {font-size:13px}
  }
  @media(max-width:820px) {
    ${D}.cr-boss-hud-on #cr-op-banner.on {top:34vh!important;max-width:38vw}
  }
  ${D} #cr-op-banner::before,${D} #cr-op-banner .t::before,${D} #cr-op-banner .t::after {display:none}
  #cv-chapter {display:flex;align-items:center;gap:1em;font:600 clamp(10px,.77vw,14px)/1.2 Inter,Arial,sans-serif;
    color:var(--cv-gold);letter-spacing:.21em;text-transform:uppercase}
  #cv-chapter svg {position:absolute;top:0;left:-4px;width:clamp(36px,3.5vw,66px);color:var(--cv-gold)}
  #cv-chapter span {letter-spacing:.12em;border-left:1px solid #e8c68e88;padding-left:1em}
  #cv-chapter span:empty {display:none}
  ${D} #cr-op-banner .t {font:600 clamp(20px,1.85vw,34px)/1.17 'Cormorant Garamond',Georgia,serif;
    margin:6px 0 4px;color:var(--cv-text);letter-spacing:.015em;text-shadow:var(--cv-shadow);text-transform:capitalize}
  ${D} #cr-op-banner .c {font:500 clamp(14px,.96vw,19px)/1.46 Inter,Arial,sans-serif;letter-spacing:0;color:#fff6e5}
  ${D} #cr-op-banner .bar {border-radius:0;height:2px;margin:9px 0 0;background:#fff4d347;box-shadow:none;width:84%}
  ${D} #cr-op-banner .bar i {background:linear-gradient(90deg,#ac8048,#ffdf98);box-shadow:none}
  ${D} #cr-op-hints {position:static;transform:none;margin-top:10px;max-width:none;justify-content:flex-start}
  ${D} #cr-op-hints:empty {display:none}
  /* Retain the skill artwork through the landing. Its inputs stay disabled. */
  ${D}.cv-quiet #hud-bottom {opacity:.004!important;will-change:opacity}
  ${D}.cv-quiet #hud-bottom * {pointer-events:none!important}
  ${D}:is([data-cove-shot="wake"],[data-cove-shot="1"]) #hud-bottom {opacity:.006!important;will-change:opacity}
  ${D}:is([data-cove-shot="wake"],[data-cove-shot="1"]) #hud-bottom * {pointer-events:none!important}
  ${D} #hud-bottom, ${D} #skill-bar, ${D} #skill-bar .skill-slot {backdrop-filter:none!important}
  /* Prepare the vignette and cursor with the first HUD paint. The desktop
     cue is attached to the real slot so movement never needs DOM bounds. */
  #cv-matte::after {content:'';position:absolute;inset:0;opacity:0;
    background:radial-gradient(ellipse at center,transparent 58%,#a0122f61);
    transition:opacity .26s ease-out}
  ${D}[data-cove-shot="prepare"] #cv-matte::after {opacity:.005;transition:none}
  #cv-matte.burn::after {opacity:1;transition-duration:.1s}
  ${D}[data-cove-shot="7"] #cv-matte::after {opacity:1}
  ${D}[data-cove-shot="7"] #skill-bar #slot-potion .skill-key {
    min-width:24px;height:20px;line-height:18px!important;font-size:13px!important;
    background:#511420!important;color:#fff6d2!important;border-color:#ffc178!important}
  ${D}:is([data-cove-shot="prepare"],[data-cove-shot="7"]) #slot-potion .skill-key::after {
    content:'';position:absolute;pointer-events:none;left:94%;bottom:31%;width:42px;height:46px;
    background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 40'%3E%3Cpath d='M3 36L10 6L15 15L26 3L33 10L21 22L30 26Z' fill='%23ffe3a6' stroke='%231a1010' stroke-width='3' stroke-linejoin='round'/%3E%3Cpath d='M6 32L11 12L14 19L26 6L29 9Z' fill='white'/%3E%3C/svg%3E");
    animation:cvDrink .95s ease-in-out infinite}
  @keyframes cvDrink {0%,100%{transform:translate(7px,-7px)}55%,68%{transform:translate(-2px,2px)}}
  @media(prefers-reduced-motion:reduce) {
    ${D}[data-cove-shot="7"] #slot-potion .skill-key::after {animation:none}
  }
  ${D}[data-cove-shot="7"] #slot-potion {box-shadow:0 0 0 3px #761e22,0 0 14px #ff734e88!important}
  ${D}[data-cove-shot="7"] #cr-op-hints kbd {background:#42141b;border-color:#ec9a86;color:#fff4d4}
  ${D} #cr-op-hints .h {border:0;box-shadow:none;background:none;padding:0;font:500 clamp(12px,.9vw,16px)/1.92 Inter,Arial,sans-serif;
    letter-spacing:0;color:#fff7e7}
  ${D} #cr-op-hints kbd {background:#0a101ae6;box-shadow:none;text-shadow:none;border:1px solid #f9dc9b91;
    border-bottom-color:#d6b26f;color:var(--cv-gold);font:600 .92em/1.6 Inter,Arial,sans-serif;min-width:1.9em;padding:0 .32em;margin:0 2px 2px 0}
  ${D} #cr-op-talk.on {left:50%;transform:translateX(-50%);bottom:clamp(104px,13vh,154px);width:min(75vw,930px);max-width:none;min-width:0;
    text-align:center;border:0;background:none;box-shadow:none;padding:0;overflow:visible;animation:cvAppear .26s both}
  ${D}.cv-quiet #cr-op-talk.on {bottom:9vh}
  ${D}.cv-wide #cr-op-talk.on {bottom:11vh}
  ${D} #cr-op-talk.on.off {animation:cvFade .32s both}
  ${D} #cr-op-talk::before,${D} #cr-op-talk::after,${D} #cr-op-talk :is(.pf,.ln,.vo,.tm) {display:none}
  ${D} #cr-op-talk .hd {justify-content:center}
  ${D} #cr-op-talk .hd::before,${D} #cr-op-talk .hd::after {content:'';width:50px;height:1px;background:linear-gradient(90deg,transparent,var(--ac));opacity:.75}
  ${D} #cr-op-talk .hd::after {transform:scaleX(-1)}
  ${D} #cr-op-talk .nm {font:700 clamp(11px,.86vw,16px) Inter,Arial,sans-serif;letter-spacing:.23em;text-shadow:var(--cv-shadow)}
  ${D} #cr-op-talk .tx {font:500 clamp(15px,1.24vw,25px)/1.4 Inter,Arial,sans-serif;color:#fffaf0;
    text-shadow:0 1px 3px #000,0 1px 7px #000,0 1px 16px #02060c;text-wrap:balance;animation:none}
  ${D} #skill-bar {gap:clamp(8px,1vw,20px)!important}
  ${D} #skill-bar .skill-slot {border:1px solid #d8ba7b99!important;box-shadow:0 0 0 3px #0a0f18b8,0 5px 14px #01040899!important}
  ${D} #skill-bar .skill-key {background:#090e16!important;color:var(--cv-gold)!important;border:1px solid #cba5697d!important}
  ${D} #ui-vitals {width:clamp(234px,21vw,360px)}
  /* below the round buttons, not across them */
  ${D} #cr-story-obj {top:calc(106px + env(safe-area-inset-top))}
  /* Keep the centre of the shot clear for Ignaroth's face and breath tell. */
  @media(min-width:880px) {
    ${D}.cr-boss-hud-on #cr-story-obj {display:none!important}
    ${D} #center-banner {
      position:fixed!important;top:clamp(78px,11vh,116px)!important;left:auto!important;
      right:var(--cv-edge)!important;width:clamp(260px,24vw,420px)!important;min-width:0!important;
      transform:none!important;
    }
    ${D} #boss-hud #boss-cast:not(.on) {display:none}
    ${D} #boss-hud {
      box-sizing:border-box;width:100%!important;min-width:0!important;padding:13px 13px 12px!important;
      background:linear-gradient(105deg,#0b0d18d9,#0a0c14a6)!important;
      border-top:1px solid #ddba7999!important;border-bottom:1px solid #ddba7959!important;
    }
    ${D} #boss-name-label {text-align:left;font-size:clamp(15px,1.2vw,20px)!important;letter-spacing:.15em!important}
    ${D} #boss-hp-label {font:600 11px Inter,sans-serif!important;letter-spacing:0}
    ${D} #boss-hud #cr-giant.on {display:grid;grid-template-columns:1fr 1fr;gap:7px 13px}
    ${D} #cr-giant .pt {background:none;border:none;padding:0;justify-content:space-between}
    ${D} #cr-giant .tp {grid-column:1/-1;justify-content:space-between;margin:1px 0 0;color:var(--cv-gold)}
    ${D} #cr-giant .tp i {width:27%}
    ${D} #boss-hud .boss-hp-track {height:9px!important}
  }
  ${D}.cv-wide :is(#cr-mp-pill,#cr-equip-card,#boss-hud,#loot-feed,#cr-drop,.dmg-pop),
  ${D}:is([data-cove-shot="7"],[data-cove-shot="healed"]) :is(#loot-feed,#cr-equip-card,#cr-drop,.dmg-pop) {
    visibility:hidden!important;opacity:0!important;pointer-events:none!important
  }
  ${D}[data-cove-shot="3"] #slot-1, ${D}[data-cove-shot="4"] #slot-2,
  ${D}[data-cove-shot="6"] :is(#slot-jump,#slot-parry), ${D}[data-cove-shot="7"] #slot-potion {outline:1px solid #ffde91;outline-offset:4px}
  @media(max-height:620px) {
    ${D} #cr-op-talk.on {bottom:102px}
    ${D} #cr-op-talk .tx {line-height:1.25;font-size:14px}
    ${D} #cr-op-banner.on {top:18px}
    ${D} #cr-op-hints {margin-top:6px}
  }
  @media(prefers-reduced-motion:reduce) {
    ${D} :is(#cv-title,#cr-op-banner.on,#cr-op-talk.on) {animation:none!important}
    ${D} #cr-cine-bars .bar, ${D} #ui-quick, #cv-matte::before, #cv-matte .wide {transition:none}
  }`;

  window.CR_COVE_FRAME = function (stage) {
    const body = document.body;
    const bar = document.getElementById('hud-bottom');
    const banner = document.getElementById('cr-op-banner');
    const hints = document.getElementById('cr-op-hints');
    if (!stage || body.classList.contains('touch-ui')) {
      if (banner && hints && hints.parentNode === banner) body.appendChild(hints);
      for (const id of ['cv-title', 'cv-chapter', 'cv-matte']) document.getElementById(id)?.remove();
      if (body.dataset.coveShot) {
        const quick = document.getElementById('ui-quick');
        if (quick) quick.inert = false;
        if (bar) bar.inert = false;
        if (banner) banner.inert = false;
      }
      delete body.dataset.coveShot;
      body.classList.remove('cv-wide', 'cv-quiet');
      return;
    }
    if (!banner || !hints) return;
    if (!document.getElementById('cv-style')) {
      const style = document.createElement('style');
      style.id = 'cv-style'; style.textContent = css;
      document.head.appendChild(style);
    }
    let title = document.getElementById('cv-title');
    if (!title) {
      const matte = document.createElement('div'); matte.id = 'cv-matte';
      const wideTint = document.createElement('div'); wideTint.className = 'wide'; matte.appendChild(wideTint);
      title = document.createElement('div'); title.id = 'cv-title';
      const chapter = document.createElement('div'); chapter.id = 'cv-chapter';
      chapter.innerHTML = sigil + 'Shipwreck Cove<span></span>';
      banner.prepend(chapter); banner.appendChild(hints);
      body.append(matte, title);
    }
    if (stage !== '6') document.getElementById('cv-matte')?.classList.remove('burn');
    const wide = stages.includes(stage);
    body.dataset.coveShot = stage;
    body.classList.toggle('cv-wide', wide);
    banner.inert = wide || stage === 'prepare';
    const quick = document.getElementById('ui-quick');
    if (quick) quick.inert = banner.inert;
    const quiet = wide || ['1','walk','portal'].includes(stage);
    body.classList.toggle('cv-quiet', quiet);
    if (bar) bar.inert = quiet || stage === 'prepare';
    document.querySelector('#cv-chapter span').textContent = /^[2-7]$/.test(stage) ? window.CR_COVE_LESSON?.(stage) || '' : '';
    if (stage === 'wake' || stage === 'arrive') {
      title.innerHTML = stage === 'wake'
        ? '<div class="pre">' + sigil + 'Prologue</div><div class="name">Shipwreck<span>Cove</span></div><div class="tag">The sea gave you back. It kept your name.</div>'
        : '<div class="pre">' + sigil + 'The Ember Wyrm</div><div class="name">Ignaroth</div>';
    }
  };
})();
