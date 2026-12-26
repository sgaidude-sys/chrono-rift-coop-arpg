/* =============================================================================
 * Chrono-Rift — armor sets & the level reward track (reasons to play 30+ minutes and come back)
 *
 *  • ZONE ARMOR SETS (a wardrobe, not gear): every zone has its own 5-piece set (head, chest, hands,
 *    legs, feet). Pieces drop from that zone's elites (12%), bosses (45%) and world bosses (always);
 *    the first elite of a zone always drops one, and 8 elite/boss kills without a piece guarantee
 *    the next. A piece goes straight into the hero's set collection: it never takes a bag slot and
 *    never replaces equipped gear. The hero WEARS ONE SET at a time (Journey > Sets): its collected
 *    pieces give the bonuses (2 = themed stats, 4 = a set burst every 8th hit, 5 = +10% power and
 *    max HP and an aura) and colour the matching armor on the hero (can be hidden).
 *    Collection per hero in mmoState.setLog { setId: [slots found] }, mmoState.setPity,
 *    mmoState.setActive (the worn set) and mmoState.setLook (false = no set colours).
 *  • ZONE CLIMATES: six zones have a climate (miasma, heat, cold, void, brimstone, time distortion).
 *    Away from rest a climate meter fills and weakens the hero; resting (standing still out of
 *    combat) or leaving the zone lowers it. COLLECTING the previous zone's set protects: 2 pieces
 *    halve the climate, 4 make the hero immune (the pieces don't have to be worn). A tonic, bought
 *    from the meter, gives 3 minutes of immunity for gold, so nobody is hard stuck.
 *  • LEVEL REWARD TRACK: every level up gives something (gold + a potion), milestones give gear,
 *    free Rift pulls, trails, auras and titles. The next reward is always shown (XP bar on
 *    desktop, the HUD pill on phones). Heroes above level 2 when this arrived get the
 *    milestone cosmetics they already passed, once.
 *  • JOURNEY panel: both lists, opened from the quest tracker, the inventory or the HUD pill.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const SLOTS = ['head', 'chest', 'hands', 'legs', 'feet'];
  const SLOT_ICON = { head: '⛑️', chest: '🛡️', hands: '🧤', legs: '👖', feet: '🥾' };
  const SLOT_FILE = { head: 'gear_head', chest: 'gear_chest', hands: 'gear_hands', legs: 'gear_legs', feet: 'gear_feet' };
  const vitAt = (L) => Math.round(30 * Math.pow(1.08, L - 1));

  // zone -> set (stats of the 2-piece bonus are themed per set). A set is named and coloured after the
  // climate it guards against (the NEXT zone's), so "farm the Frostward set in the Badlands before
  // Frostpeak" reads plainly; the ids stay the same so saves keep their pieces.
  const SETS = [
    { id: 'dawn', zone: 'meadows', name: 'Dawnwarden', col: 0xffd56b, lv: [1, 6], burst: 'Dawn Flare', b2: (L) => ({ vit: vitAt(6), armorpct: 10 }) },
    { id: 'thorn', zone: 'whisperwood', name: 'Miasmaward', col: 0x9be36b, lv: [6, 12], burst: 'Cleansing Burst', b2: () => ({ leech: 2, speed: 6 }) },
    { id: 'bone', zone: 'catacombs', name: 'Sunshroud', col: 0xff9a3d, lv: [12, 18], burst: 'Solar Nova', b2: () => ({ crit: 5, critdmg: 15 }) },
    { id: 'ember', zone: 'badlands', name: 'Frostward', col: 0x8fe3ff, lv: [18, 25], burst: 'Frost Shatter', b2: () => ({ power: 8, haste: 5 }) },
    { id: 'frost', zone: 'frostpeak', name: 'Voidanchor', col: 0xb07bff, lv: [25, 32], burst: 'Void Collapse', b2: () => ({ armorpct: 20, vit: vitAt(32) }) },
    { id: 'star', zone: 'breach', name: 'Ashwalker', col: 0xff5a3d, lv: [32, 39], burst: 'Hellfire Ring', b2: () => ({ haste: 10, crit: 5 }) },
    { id: 'hell', zone: 'infernal', name: 'Timewarden', col: 0x4fffd6, lv: [39, 46], burst: 'Time Rupture', b2: () => ({ power: 12, leech: 3 }) },
    { id: 'chrono', zone: 'citadel', name: 'Riftsovereign', col: 0xffe9a8, lv: [46, 50], burst: 'Rift Sunder', b2: () => ({ haste: 12, power: 10, speed: 6 }) }
  ];
  const SET = {}; SETS.forEach((s) => { SET[s.id] = s; s.hex = '#' + s.col.toString(16).padStart(6, '0'); });
  const setOfZone = (zid) => SETS.find((s) => s.zone === zid);

  // zone -> climate; `set` is the set (from the zone before) whose collected pieces protect against it
  const CLIMATES = {
    catacombs: { id: 'miasma', name: 'Choking Miasma', icon: '☠️', set: 'thorn', col: '#9be36b', hurt: 'drains your health (never below half)' },
    badlands: { id: 'heat', name: 'Scorching Heat', icon: '🔥', set: 'bone', col: '#ff9a3d', hurt: 'drains your stamina' },
    frostpeak: { id: 'cold', name: 'Biting Cold', icon: '❄️', set: 'ember', col: '#8fe3ff', hurt: 'slows you and weakens your attacks' },
    breach: { id: 'void', name: 'Void Pull', icon: '🌀', set: 'frost', col: '#b07bff', hurt: 'drains your health (never below a quarter)' },
    infernal: { id: 'brim', name: 'Brimstone', icon: '🌋', set: 'star', col: '#ff5a3d', hurt: 'burns your health and you take more damage' },
    citadel: { id: 'time', name: 'Time Distortion', icon: '⏳', set: 'hell', col: '#4fffd6', hurt: 'makes your skill cooldowns run slower' }
  };
  const setZoneName = (g, set) => (g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById[set.zone] ? g.worldGen.zoneById[set.zone].name : set.zone);
  const climateGuardedBy = (setId) => Object.keys(CLIMATES).find((z) => CLIMATES[z].set === setId);
  const SET_PITY = 8;               // pity points that guarantee the next set piece
  const CLIMATE_FILL = 1 / 75;      // an unprotected hero's meter fills in 75 s
  const TONIC_TIME = 180;           // seconds of immunity per tonic
  const affixLabel = (k, v) => { const a = M.AFFIXES.find((x) => x.id === k); return a ? a.label(v) : `+${v} ${k}`; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // the level reward track: every level gives gold + a potion; these levels give more
  const MILES = {
    3: { kind: 'item', rarity: 'rare', slot: 'weapon', label: 'Rare weapon', icon: '⚔️' },
    5: { kind: 'pull', n: 1, label: 'Free Rift Cache pull', icon: '🌀' },
    8: { kind: 'item', rarity: 'epic', armor: true, label: 'Epic armor', icon: '🛡️' },
    10: { kind: 'cos', id: 'tr_verdant', label: 'Verdant Trail', icon: '🍃', extra: { kind: 'item', rarity: 'epic', slot: 'weapon' } },
    12: { kind: 'pull', n: 2, label: '2 free Rift pulls', icon: '🌀' },
    15: { kind: 'cos', id: 'au_fireflies', label: 'Firefly Aura', icon: '✨' },
    18: { kind: 'item', rarity: 'legendary', label: 'Legendary gear', icon: '👑' },
    20: { kind: 'cos', id: 'ti_walker', label: 'Title: Rift Walker', icon: '🏷️', extra: { kind: 'pull', n: 2 } },
    25: { kind: 'cos', id: 'au_embers', label: 'Ember Aura', icon: '🔥', extra: { kind: 'item', rarity: 'legendary' } },
    30: { kind: 'cos', id: 'tr_frost', label: 'Frost Trail', icon: '❄️', extra: { kind: 'pull', n: 3 } },
    35: { kind: 'cos', id: 'au_snow', label: 'Snowfall Aura', icon: '🌨️', extra: { kind: 'item', rarity: 'legendary' } },
    40: { kind: 'cos', id: 'au_stardust', label: 'Stardust Aura', icon: '💫', extra: { kind: 'pull', n: 3 } },
    45: { kind: 'cos', id: 'tr_prism', label: 'Prismatic Trail', icon: '🌈', extra: { kind: 'item', rarity: 'legendary' } },
    50: { kind: 'cos', id: 'ti_unbroken', label: 'Title: The Unbroken', icon: '👑', extra: { kind: 'cos', id: 'au_voidwisp' } }
  };
  const goldAt = (L) => 40 + L * 20;
  const nextMile = (L) => { for (let l = L + 1; l <= 50; l++) if (MILES[l]) return l; return 0; };

  const CSS = `
  #cr-journey { position: fixed; inset: 0; z-index: 4300; display: none; align-items: center; justify-content: center; background: rgba(4,6,12,.72); backdrop-filter: blur(5px); }
  #cr-journey.on { display: flex; }
  #cr-journey .card { width: min(760px, calc(100vw - 20px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column; border-radius: 2px; color: #F5F2EB;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(180deg, rgba(16,20,30,.98), rgba(9,11,17,.99));
    border: 1px solid rgba(154,164,184,.22);
    box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.14), 0 28px 72px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.09), inset 0 0 0 1px rgba(0,0,0,.65);
    font-family: 'Plus Jakarta Sans', Inter, sans-serif; overflow: hidden; }
  #cr-journey .hd { display: flex; align-items: center; gap: 8px; padding: 14px 16px 10px; border-bottom: 1px solid rgba(255,255,255,.08); }
  #cr-journey .hd h3 { margin: 0; flex: 1; font: 600 18px 'Cinzel', serif; letter-spacing: .14em; color: #ebd396; }
  #cr-journey .tabs { display: flex; gap: 4px; padding: 0 16px; border-bottom: 1px solid rgba(255,255,255,.1); background: rgba(0,0,0,.22); overflow-x: auto; overflow-y: hidden; flex: none; }
  #cr-journey button { all: unset; cursor: pointer; touch-action: manipulation; }
  #cr-journey .tab { padding: 10px 14px; font: 700 12px 'Cinzel', serif; letter-spacing: .08em; color: rgba(245,242,235,.55); border-bottom: 2px solid transparent; white-space: nowrap; transition: color .18s, border-color .18s; }
  #cr-journey .tab:hover { color: #F5F2EB; }
  #cr-journey .tab.on { color: #f6dc8f; border-bottom-color: #c9a452; }
  #cr-journey .x { width: 30px; height: 30px; border-radius: 3px; text-align: center; line-height: 30px; font-weight: 700; color: rgba(245,242,235,.7); border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.03); }
  #cr-journey .x:hover { border-color: rgba(201,164,82,.65); color: #fff; }
  #cr-journey .body { overflow-y: auto; padding: 12px 16px 16px; -webkit-overflow-scrolling: touch; }
  #cr-journey .sets { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
  #cr-journey .set { padding: 10px 12px; border-radius: 3px; background: rgba(8,11,18,.74); border: 1px solid rgba(255,255,255,.08); }
  #cr-journey .set.lock { opacity: .55; }
  #cr-journey .set .n { font: 600 14px 'Cinzel', serif; letter-spacing: .06em; }
  #cr-journey .set .z { font-size: 10.5px; color: #a9a3b8; margin-bottom: 7px; }
  #cr-journey .pcs { display: flex; gap: 5px; margin-bottom: 7px; }
  #cr-journey .pc { width: 34px; height: 34px; border-radius: 3px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #0b0e17; border: 1px solid rgba(255,255,255,.12); filter: grayscale(1); opacity: .35; }
  #cr-journey .pc img { width: 100%; height: 100%; object-fit: cover; display: block; }
  #cr-journey .pc.got { filter: none; opacity: 1; border-color: currentColor; }
  #cr-journey .pc.eq { box-shadow: 0 0 0 2px currentColor; }
  #cr-journey .bn { font-size: 11px; line-height: 1.45; color: #8f889e; }
  #cr-journey .bn.on { color: #5be39b; }
  #cr-journey .trk { display: flex; flex-direction: column; gap: 6px; }
  #cr-journey .lv { display: flex; align-items: center; gap: 10px; padding: 8px 11px; border-radius: 3px; background: rgba(8,11,18,.74); border: 1px solid rgba(255,255,255,.08); font-size: 12.5px; }
  #cr-journey .lv .l { width: 46px; font: 900 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #D4AF37; }
  #cr-journey .lv .i { width: 26px; text-align: center; font-size: 16px; }
  #cr-journey .lv .t { flex: 1; }
  #cr-journey .lv .s { font: 800 11px 'Plus Jakarta Sans', Inter, sans-serif; color: #8f889e; }
  #cr-journey .lv.got { opacity: .5; }
  #cr-journey .lv.got .s { color: #5be39b; }
  #cr-journey .lv.next { border-color: rgba(201,164,82,.55); border-left: 2px solid #c9a452; background: rgba(201,164,82,.08); }
  #cr-journey .lv.next .s { color: #ffd56b; }
  #cr-journey .tip { font-size: 11.5px; color: rgba(245,242,235,.65); margin: 2px 0 10px; }
  #cr-trk-pill { position: fixed; z-index: 15; display: none; align-items: center; gap: 6px; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation;
    right: calc(8px + env(safe-area-inset-right)); top: calc(110px + env(safe-area-inset-top)); padding: 5px 10px 5px 8px; border-radius: 2px; max-width: 170px;
    color: #F5F2EB; font: 600 10.5px/1.15 'Plus Jakarta Sans', Inter, sans-serif; background: rgba(11,14,22,.9); border: 1px solid rgba(154,164,184,.24); border-left: 2px solid #c9a452; box-shadow: 0 3px 12px rgba(0,0,0,.5); }
  #cr-trk-pill .ic { font-size: 16px; display: inline-flex; }
  #cr-trk-pill .ic .cri { width: 18px; height: 18px; }
  #cr-trk-pill .sm { display: block; font: 700 9px 'Plus Jakarta Sans', Inter, sans-serif; color: #cbbf9f; letter-spacing: .06em; text-transform: uppercase; }
  body.cr-trk-ok #cr-trk-pill { display: inline-flex; }
  body.cr-prologue #cr-trk-pill, body.cr-lyra-call #cr-trk-pill, body.cr-acct-on #cr-trk-pill, body.cr-title-on #cr-trk-pill, body.hs-open #cr-trk-pill, body.epic-cine #cr-trk-pill, body.menu-open #cr-trk-pill { display: none !important; }
  .cr-set-trk { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(243,200,107,.18); font: 600 11px/1.4 'Plus Jakarta Sans', Inter, sans-serif; color: #e9e4d8; pointer-events: auto; cursor: pointer; }
  .cr-set-trk b { color: #ffd56b; }
  #cr-journey .set.worn { border-color: currentColor; box-shadow: inset 0 0 0 1px rgba(255,255,255,.05), 0 0 14px rgba(0,0,0,.4); }
  #cr-journey .set .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  #cr-journey .set .wear { font: 800 10.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; padding: 4px 9px; border-radius: 2px; cursor: pointer;
    color: #F5F2EB; background: rgba(28,33,46,.9); border: 1px solid rgba(154,164,184,.35); }
  #cr-journey .set .wear.on { color: #1a1406; background: var(--sc); border-color: var(--sc); cursor: default; opacity: 1; }
  #cr-journey .set .wear:disabled:not(.on) { opacity: .4; cursor: default; }
  #cr-journey .set .cl { font-size: 10.5px; line-height: 1.4; margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,.08); color: #a9a3b8; }
  #cr-journey .set .cl b { color: #F5F2EB; }
  #cr-journey .look { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: #cbbf9f; cursor: pointer; margin-left: 8px; }
  #cr-climate { position: fixed; z-index: 15; left: 50%; transform: translateX(-50%); top: calc(150px + env(safe-area-inset-top)); display: none; align-items: center; gap: 8px;
    padding: 5px 10px; border-radius: 2px; background: rgba(11,14,22,.9); border: 1px solid rgba(154,164,184,.24); border-left: 2px solid var(--cc, #8fe3ff);
    font: 600 11px/1.2 'Plus Jakarta Sans', Inter, sans-serif; color: #F5F2EB; box-shadow: 0 3px 12px rgba(0,0,0,.5); pointer-events: auto; user-select: none; -webkit-user-select: none; }
  #cr-climate.on { display: flex; }
  #cr-climate .ic { font-size: 16px; }
  #cr-climate .bar { width: 90px; height: 6px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
  #cr-climate .bar i { display: block; height: 100%; width: 0; background: var(--cc, #8fe3ff); transition: width .3s linear; }
  #cr-climate .sm { display: block; font-size: 9.5px; color: #a9a3b8; font-weight: 600; }
  #cr-climate.bad .bar i { box-shadow: 0 0 8px var(--cc); }
  #cr-climate button { font: 800 10px 'Plus Jakarta Sans', Inter, sans-serif; padding: 4px 7px; border-radius: 2px; cursor: pointer; color: #1a1406; background: #ffd56b; border: 0; white-space: nowrap; }
  #cr-climate button[disabled] { opacity: .45; cursor: default; }
  body.cr-prologue #cr-climate, body.cr-acct-on #cr-climate, body.cr-title-on #cr-climate, body.hs-open #cr-climate, body.epic-cine #cr-climate, body.menu-open #cr-climate { display: none !important; }
  /* phones: non-overlapping vertical stack above thumb controls (Talents 174px -> Climate 210px -> Talk 250px) */
  body.touch-ui #cr-climate { top: auto; bottom: calc(210px + env(safe-area-inset-bottom)); font-size: 10px; gap: 6px; padding: 4px 8px; max-width: calc(100vw - 16px); z-index: 43; }
  body.touch-ui #cr-climate .sm { display: none; }
  @media (orientation: landscape) { body.touch-ui #cr-climate { bottom: calc(22px + env(safe-area-inset-bottom)); } }
  body.touch-ui #cr-climate .bar { width: 60px; }
  /* Phase 4: during active boss fights, dock Climate gauge cleanly off-center so Boss HP + Cast Bar stay 100% unobstructed */
  body:not(.touch-ui).cr-boss-hud-on #cr-climate {
    left: auto !important; right: calc(18px + env(safe-area-inset-right)) !important;
    top: calc(118px + env(safe-area-inset-top)) !important; transform: none !important;
    padding: 4px 9px; gap: 7px; z-index: 16;
  }
  body:not(.touch-ui).cr-boss-hud-on #cr-climate .sm { display: none; }
  body:not(.touch-ui).cr-boss-hud-on #cr-climate .bar { width: 64px; }
  body.touch-ui.cr-boss-hud-on #cr-climate {
    left: 8px !important; right: auto !important; transform: none !important;
    top: auto !important; bottom: calc(162px + env(safe-area-inset-bottom)) !important;
    padding: 3px 7px; gap: 5px;
  }
  .cr-set-tip { margin-top: 6px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,.12); font-size: 11px; line-height: 1.45; }
  `;

  function ensureUi(g) {
    if (document.getElementById('cr-sets-css')) return;
    const st = document.createElement('style'); st.id = 'cr-sets-css'; st.textContent = CSS; document.head.appendChild(st);
    const j = document.createElement('div'); j.id = 'cr-journey';
    j.innerHTML = '<div class="card"><div class="hd"><h3>◆ JOURNEY</h3><button class="x" data-a="x">✕</button></div><div class="tabs"><button class="tab" data-tab="sets">Armor Sets</button><button class="tab" data-tab="track">Level Rewards</button></div><div class="body"></div></div>';
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => j.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
    j.addEventListener('click', (e) => {
      if (e.target === j) { g.closeJourney(); return; }
      const t = e.target.closest('[data-tab]'); if (t) { g._jTab = t.dataset.tab; g.renderJourney(); return; }
      if (e.target.closest('[data-a="x"]')) g.closeJourney();
      const w = e.target.closest('[data-wear]'); if (w && !w.disabled) { g.wearSet(w.dataset.wear); return; }
      if (e.target.closest('[data-a="look"]')) { const S = g.mmoState; if (S) { S.setLook = S.setLook === false; g.wearSet(S.setActive); } }
    });
    document.body.appendChild(j);
    const cl = document.createElement('div'); cl.id = 'cr-climate';
    cl.innerHTML = '<span class="ic"></span><span><span class="nm"></span><span class="sm"></span></span><span class="bar"><i></i></span><button type="button" data-a="tonic"></button>';
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => cl.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
    cl.addEventListener('click', (e) => { if (e.target.closest('[data-a="tonic"]')) g.buyClimateTonic(); else g.openJourney('sets'); });
    document.body.appendChild(cl);
    const pill = document.createElement('div'); pill.id = 'cr-trk-pill';
    pill.innerHTML = '<span class="ic">🎁</span><span><span class="tx"></span><span class="sm"></span></span>';
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => pill.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
    pill.addEventListener('click', () => g.openJourney(g._pillTab || 'track'));
    document.body.appendChild(pill);
  }

  function card(g, html, ms) {
    const tab = g._cardTab || 'sets';
    const show = () => {
      const c = document.createElement('div'); c.className = 'cr-eng-card';
      c.innerHTML = html + '<div><button type="button" data-a="ok">CONTINUE</button><button type="button" data-a="j" style="background:linear-gradient(180deg,rgba(28,33,46,.92),rgba(13,16,24,.96));border:1px solid rgba(154,164,184,.28);box-shadow:0 2px 8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.1);color:#e6e1d6;font-family:\'Plus Jakarta Sans\',Inter,sans-serif;font-weight:600;letter-spacing:.08em;text-transform:none;margin-left:8px">Journey</button></div>';
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; c.remove(); if (b.dataset.a === 'j') g.openJourney(tab); });
      document.querySelectorAll('.cr-eng-card').forEach((x) => { if (x !== c) x.remove(); });
      document.body.appendChild(c);
      if (g.haptic) g.haptic([18, 30, 26]);
      try { if (g.audio && g.audio.playUI) g.audio.playUI('open'); } catch (e) { /* audio */ }
      setTimeout(() => { if (c.isConnected) c.remove(); }, ms || 6500);
    };
    if (window.crCardQ) window.crCardQ(show, { prio: 2 }); else show();   // one card at a time (mmo_quiet.js)
  }

  const _c = (typeof THREE !== 'undefined') ? new THREE.Color() : null;
  const _v = (typeof THREE !== 'undefined') ? new THREE.Vector3() : null;
  const orig = {};
  ['recalcPlayerStats', 'rollMobLoot', 'pickupItem', 'itemTooltipHtml', 'equipItem', 'unequipItem', 'applyDamageToMonster', 'gainXP', 'armorScan',
    'updateMMOWorld', 'updateStoryTrackerUI', 'renderInventoryModal', 'updateHUDAndMinimap', 'getMoveSpeedMult', 'damagePlayer'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    // ---------------------------------------------------------------------------------------------
    // sets: counting, bonuses
    // ---------------------------------------------------------------------------------------------
    // the bonuses come from the WORN set's collected pieces (equipped gear has nothing to do with it)
    setCounts() {
      const S = this.mmoState, n = {};
      if (!S) return n;
      this.setWardrobeInit();
      const id = S.setActive;
      if (id && SET[id]) n[id] = ((S.setLog || {})[id] || []).length;
      return n;
    },

    // once per save: pieces picked up as gear before the wardrobe count as collected, and the
    // fullest set is worn
    setWardrobeInit() {
      const S = this.mmoState;
      if (!S || S.setWardrobe) return;
      S.setWardrobe = 1;
      S.setLog = S.setLog || {};
      const add = (it) => { if (it && it.set && SET[it.set] && SLOTS.includes(it.slot)) { const l = S.setLog[it.set] || (S.setLog[it.set] = []); if (!l.includes(it.slot)) l.push(it.slot); } };
      Object.values(S.equip || {}).forEach(add);
      (S.inventory || []).forEach(add);
      if (!S.setActive) {
        let best = null; SETS.forEach((set) => { const k = (S.setLog[set.id] || []).length; if (k && (!best || k > (S.setLog[best] || []).length)) best = set.id; });
        S.setActive = best;
      }
    },

    wearSet(id) {
      const S = this.mmoState; if (!S || (id && !SET[id])) return;
      S.setActive = id || null;
      this.recalcPlayerStats(false);
      this._armorSetKey = null;
      if (this.player) { if (this.player._armor) this.player._armor.key = ''; }
      this.saveMMOState();
      if (id && this.showLootToast) this.showLootToast(`◆ Wearing the ${SET[id].name} set`);
      this.renderJourney();
    },

    // how well the collection guards against a zone's climate: 0, 0.5 or 1 (a tonic is always 1)
    climateProtection(zid) {
      const C = CLIMATES[zid]; if (!C) return 1;
      const S = this.mmoState || {};
      if ((S.tonicUntil || 0) > Date.now()) return 1;
      const k = ((S.setLog || {})[C.set] || []).length;
      return k >= 4 ? 1 : k >= 2 ? 0.5 : 0;
    },

    recalcPlayerStats(fullHeal) {
      const r = orig.recalcPlayerStats.apply(this, arguments);
      const p = this.player; if (!p || !this.mmoState) return r;
      const n = this.setCounts(), add = {};
      let full = false;
      Object.keys(n).forEach((id) => {
        if (n[id] >= 2) { const b = SET[id].b2(); Object.keys(b).forEach((k) => { add[k] = (add[k] || 0) + b[k]; }); }
        if (n[id] >= 5) full = true;
      });
      const ratio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      if (add.vit) p.maxHp += add.vit;
      if (add.armorpct) p.armor = Math.round(p.armor * (1 + add.armorpct / 100));
      if (add.power) p.powerPct = (p.powerPct || 0) + add.power;
      if (add.crit) p.critBonus = (p.critBonus || 0) + add.crit / 100;
      if (add.critdmg) p.critMult = (p.critMult || 1.65) + add.critdmg / 100;
      if (add.haste) p.haste = Math.min(0.45, (p.haste || 0) + add.haste / 100);
      if (add.leech) p.leech = (p.leech || 0) + add.leech / 100;
      if (add.speed) p.moveBonus = Math.min(0.35, (p.moveBonus || 0) + add.speed / 100);
      if (full) { p.maxHp = Math.round(p.maxHp * 1.1); p.powerPct = (p.powerPct || 0) + 10; }
      p.hp = fullHeal ? p.maxHp : Math.max(1, Math.min(p.maxHp, Math.round(ratio * p.maxHp)));
      this._setCounts = n;
      return r;
    },

    // ---------------------------------------------------------------------------------------------
    // drops
    // ---------------------------------------------------------------------------------------------
    rollMobLoot(mob) {
      const r = orig.rollMobLoot.apply(this, arguments);
      try {
        const p = this.player, S = this.mmoState;
        if (!S || !mob || !(mob.isElite || mob.isBoss || mob.isWorldBoss || !mob.isAdd)) return r;
        if (Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) > 75) return r;
        if (window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue) return r;
        const z = this.worldGen && this.currentMMOZone ? this.currentMMOZone() : null;
        const set = z && setOfZone(z.id); if (!set) return r;
        const big = mob.isElite || mob.isBoss || mob.isWorldBoss;
        S.setPity = S.setPity || {}; S.setLog = S.setLog || {};
        const log = S.setLog[set.id] || [];
        // zones without a world boss have no sure source, so their elites, boss and mobs drop more
        const noWB = !(z.worldBoss || (M.ZONES && (M.ZONES.find((q) => q.id === z.id) || {}).worldBoss));
        const ch = noWB ? { boss: 0.7, elite: 0.25, mob: 0.015 } : { boss: 0.45, elite: 0.12, mob: 0.006 };
        let drop = mob.isWorldBoss ? true : mob.isBoss ? Math.random() < ch.boss : mob.isElite ? Math.random() < ch.elite : Math.random() < ch.mob;
        // bad-luck protection: elites and bosses add a full point, every other kill a share of one;
        // 8 points guarantee the next piece (so steady mob farming always pays off too)
        S.setPity[set.id] = (S.setPity[set.id] || 0) + (big ? 1 : (noWB ? 0.12 : 0.08));
        if ((big && !log.length) || S.setPity[set.id] >= SET_PITY) drop = true;   // first elite of a zone too
        if (!drop) return r;
        const missing = SLOTS.filter((s) => !log.includes(s));
        if (!missing.length) return r;                                      // set complete: nothing more to find
        S.setPity[set.id] = 0;
        const slot = missing[Math.floor(Math.random() * missing.length)];
        if (this.vfxPillar) this.vfxPillar(mob.pos.clone(), 9, 1.0, set.col, 0xffffff, 0);
        this.collectSetPiece(set, slot);
      } catch (e) { /* loot is best effort */ }
      return r;
    },

    // a set piece goes into the collection (no bag slot); the first set found is worn straight away
    collectSetPiece(set, slot) {
      const S = this.mmoState; if (!S || !set || !SLOTS.includes(slot)) return;
      this.setWardrobeInit();
      S.setLog = S.setLog || {};
      const log = S.setLog[set.id] || (S.setLog[set.id] = []);
      if (log.includes(slot)) return;
      log.push(slot);
      if (!S.setActive) S.setActive = set.id;
      if (S.setActive === set.id) { this.recalcPlayerStats(false); if (this.player && this.player._armor) this.player._armor.key = ''; }
      this.saveMMOState();
      if (window.CR_ENG) CR_ENG.bits |= 128;
      if (this.spawnFloatingText && this.player) this.spawnFloatingText(this.player.pos, `◆ ${set.name} ${slot}`, set.hex, 17);
      this.setPieceCard(set, slot, `${set.name} ${slot[0].toUpperCase() + slot.slice(1)}`);
    },

    setPieceCard(set, slot, title) {
      const log = ((this.mmoState && this.mmoState.setLog) || {})[set.id] || [];
      const zg = climateGuardedBy(set.id), C = zg && CLIMATES[zg];
      const zn = zg && this.worldGen && this.worldGen.zoneById && this.worldGen.zoneById[zg] ? this.worldGen.zoneById[zg].name : zg;
      const guard = C ? (log.length >= 4 ? `<br>${C.icon} You are now immune to ${C.name} (${esc(zn)}).` : log.length >= 2 ? `<br>${C.icon} ${C.name} (${esc(zn)}) is halved. 4 pieces: immune.` : `<br>${C.icon} 2 pieces halve ${C.name} in ${esc(zn)}.`) : '';
      const worn = this.mmoState && this.mmoState.setActive === set.id;
      this._cardTab = 'sets';
      const done = log.length >= 5;
      // fewer pop-ups: a single piece is a toast; only the full set gets a card
      if (!done && this.showLootToast) { this.showLootToast(`${SLOT_ICON[slot] || '🛡️'} Set piece: ${title} · ${set.name} ${log.length}/5${log.length === 2 || log.length === 4 ? ' · bonus unlocked!' : ''}`); return; }
      card(this, `<div class="k">${done ? 'SET COMPLETE!' : 'SET PIECE COLLECTED'}</div><div class="big">${SLOT_ICON[slot] || '🛡️'}</div>
        <div class="h" style="color:${set.hex}">${esc(title)}</div><div class="s">${esc(set.name)} collection: <b>${log.length}/5</b>${worn ? '' : ' · wear it in the Journey'}${guard}</div>
        <div class="nx">${done ? 'Full set: +10% power and max HP and an aura while worn.' : log.length < 2 ? '2 pieces: ' + Object.entries(set.b2()).map(([k, v]) => affixLabel(k, v)).join(', ') : log.length < 4 ? `4 pieces: ${set.burst} (blast every 8th hit)` : '5 pieces: +10% power and max HP'}</div>`, 7000);
    },

    // set pieces from before the wardrobe can still be on the ground or in a bag: picking one up
    // collects it like a drop (the item itself stays plain gear)
    pickupItem(it) {
      const ok = orig.pickupItem.apply(this, arguments);
      if (ok && it && it.set && SET[it.set] && this.mmoState) {
        this.setWardrobeInit();
        const S = this.mmoState; S.setLog = S.setLog || {};
        const log = S.setLog[it.set] || (S.setLog[it.set] = []);
        if (!log.includes(it.slot)) {
          log.push(it.slot);
          if (!S.setActive) S.setActive = it.set;
          this.saveMMOState();
          this.setPieceCard(SET[it.set], it.slot, it.name);
        }
      }
      return ok;
    },

    // ---------------------------------------------------------------------------------------------
    // tooltip / equip messages
    // ---------------------------------------------------------------------------------------------
    setBonusLines(set, have) {
      const b2 = Object.entries(set.b2()).map(([k, v]) => affixLabel(k, v)).join(', ');
      return [[2, b2], [4, `${set.burst}: every 8th hit blasts all enemies around you`], [5, '+10% Power, +10% max HP and a set aura']]
        .map(([k, t]) => `<div style="color:${have >= k ? '#5be39b' : '#8f889e'}">(${k}) ${esc(t)}</div>`).join('');
    },

    itemTooltipHtml(it, compare) {
      let html = orig.itemTooltipHtml.apply(this, arguments);
      if (it && it.set && SET[it.set]) {
        const set = SET[it.set];
        html += `<div class="cr-set-tip"><div style="color:${set.hex};font-weight:800">◆ ${esc(set.name)} piece</div><div style="color:#8f889e">Collected in your set wardrobe (Journey). Set bonuses come from the set you wear there, not from this item.</div></div>`;
      }
      return html;
    },

    equipItem(uidStr) {
      const before = this.setCounts();
      const r = orig.equipItem.apply(this, arguments);
      this.setChangeToast(before);
      return r;
    },

    unequipItem(slot) {
      const before = this.setCounts();
      const r = orig.unequipItem.apply(this, arguments);
      this.setChangeToast(before);
      return r;
    },

    setChangeToast(before) {
      const after = this.setCounts();
      Object.keys(after).forEach((id) => {
        const a = after[id], b = before[id] || 0;
        if (a > b && (a === 2 || a === 4 || a === 5) && this.showLootToast) {
          const set = SET[id];
          this.showLootToast(`◆ ${set.name} (${a}/5): ${a === 2 ? 'set bonus active!' : a === 4 ? set.burst + ' unlocked!' : 'FULL SET! +10% power & HP'}`);
          if (this.spawnVFXFlipbook && this.player) this.spawnVFXFlipbook('eldenring', this.player.pos, 4, 0.6, set.col);
        }
      });
      if (this._armorSetKey !== undefined) this._armorSetKey = null;   // re-tint
    },

    // ---------------------------------------------------------------------------------------------
    // 4-piece burst
    // ---------------------------------------------------------------------------------------------
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      let r;
      if (this._climateWeak && !fromNetwork && (!attacker || attacker === this.player) && typeof baseDmg === 'number') {
        const args = Array.prototype.slice.call(arguments);
        args[1] = baseDmg * (1 - this._climateWeak);                       // Biting Cold: weaker attacks
        r = orig.applyDamageToMonster.apply(this, args);
      } else r = orig.applyDamageToMonster.apply(this, arguments);
      if (this._setBursting || fromNetwork || (attacker && attacker !== this.player) || !mob) return r;
      const n = this._setCounts; if (!n) return r;
      let set = null; Object.keys(n).forEach((id) => { if (n[id] >= 4) set = SET[id]; });
      if (!set) return r;
      this._setHits = (this._setHits || 0) + 1;
      if (this._setHits < 8) return r;
      this._setHits = 0;
      const p = this.player;
      const dmg = Math.round(((this.getWeaponStats && this.getWeaponStats().dmg) || 20) * 1.5);
      this._setBursting = true;
      try {
        (this.monsters || []).forEach((m) => {
          if (m.dead) return;
          if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) <= 5) orig.applyDamageToMonster.call(this, m, dmg, true, p, false);
        });
      } finally { this._setBursting = false; }
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('explosion', p.pos, 5, 0.5, set.col, true);
      if (this.vfxSparks && _v) { _v.set(p.pos.x, (p.pos.y || 0) + 0.6, p.pos.z); this.vfxSparks(_v, 14, { cols: [set.col, 0xffffff], speed: [3, 7], life: [0.3, 0.6], grav: -1, width: 0.05 }); }
      if (this.shakeCamera) this.shakeCamera(0.18, 0.15);
      if (this.spawnFloatingText) this.spawnFloatingText(p.pos, set.burst.toUpperCase() + '!', set.hex, 15);
      return r;
    },

    // ---------------------------------------------------------------------------------------------
    // set look on the hero: each set piece takes the set colour (after the rarity look)
    // ---------------------------------------------------------------------------------------------
    armorScan(ent, F) {
      if (ent !== this.player || !this.mmoState || !_c) return orig.armorScan.apply(this, arguments);
      // the worn set colours the armor pieces it has a collected piece for (purely a look; the gear
      // underneath is whatever is equipped). mmoState.setLook === false hides it
      const S = this.mmoState, id = S.setLook === false ? null : S.setActive;
      const set = id && SET[id], got = set ? ((S.setLog || {})[id] || []) : [];
      const key = set ? id + ':' + got.slice().sort().join(',') : '';
      const A0 = ent._armor;
      if (A0 && A0._sk !== key) A0.key = '';                              // rebuild from the base look
      const prevParts = A0 && A0.parts;
      const A = orig.armorScan.apply(this, arguments);
      if (!A || (A.parts === prevParts && A._sk === key)) return A;
      A._sk = key;
      if (!set) return A;
      const full = got.length >= 5;
      A.parts.forEach((pt) => {
        if (!got.includes(SLOTS[pt.sl]) || /Cloak|Cape/i.test(pt.mesh.name)) return;   // cloth keeps its colour
        pt.mats.forEach((m) => {
          m.color.lerp(_c.setHex(set.col), full ? 0.4 : 0.3);
          if (m.emissive) { m.emissive.setHex(set.col); m.emissiveIntensity = full ? 0.14 : 0.06; }
        });
      });
      return A;
    },

    setAuraTick(dt) {
      const n = this._setCounts, p = this.player; if (!n || !p || !this.vfxSparks || !_v || p.dead) return;
      let set = null; Object.keys(n).forEach((id) => { if (n[id] >= 5) set = SET[id]; });
      if (!set) return;
      if (window.CR_FPS && CR_FPS.now < 20) return;                       // slow devices: no extra particles
      this._setAuraT = (this._setAuraT || 0) - dt;
      if (this._setAuraT > 0) return;
      this._setAuraT = 0.22;
      const a = Math.random() * Math.PI * 2;
      _v.set(p.pos.x + Math.cos(a) * 0.7, (p.pos.y || 0) + 0.1, p.pos.z + Math.sin(a) * 0.7);
      this.vfxSparks(_v, 2, { cols: [set.col, 0xffffff], speed: [0.3, 0.9], life: [0.6, 1.0], grav: -2.4, width: 0.045 });
    },

    // ---------------------------------------------------------------------------------------------
    // zone climates
    // ---------------------------------------------------------------------------------------------
    climateTick(dt) {
      const p = this.player, S = this.mmoState, el = document.getElementById('cr-climate');
      this._climateSlow = 0; this._climateWeak = 0; this._climateVuln = 0;
      const z = this.isInWorld && p && S && this.currentMMOZone ? this.currentMMOZone() : null;
      const C = z && CLIMATES[z.id];
      const off = !C || p.dead || p.hp <= 0 || this.cutsceneActive || !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      const K = this._climate || (this._climate = { v: 0, zone: null, still: 0, lx: 0, lz: 0, ui: 0 });
      // entering a climate zone: say what it does and what protects
      if (!off && K.zone !== z.id) {
        this.audio?.prepareSfx?.('market');
        K.zone = z.id;
        const set = SET[C.set], k = ((S.setLog || {})[C.set] || []).length, prot = this.climateProtection(z.id);
        const how = prot >= 1 ? `Your ${set.name} pieces make you immune.` : `${C.name} ${C.hurt}. ${set.name} pieces (from ${setZoneName(this, set)}) protect: 2 halve it, 4 make you immune (you have ${k}). Rest to recover, or buy a tonic.`;
        if (this.addChatMessage) this.addChatMessage('Climate', `${C.icon} ${z.name}: ${how}`, 'sys-boss');
        if (prot < 1 && this.showLootToast) this.showLootToast(`${C.icon} ${C.name}: ${C.hurt}`);
      } else if (!C) K.zone = null;
      if (off) { K.v = Math.max(0, K.v - dt / 10); if (el && el.classList.contains('on')) { el.classList.remove('on'); const ht = document.getElementById('hud-toast'); if (ht) ht.style.top = ''; } document.body.classList.remove('cr-climate-on'); return; }
      const prot = this.climateProtection(z.id);
      // resting = standing still and out of a fight for 2 s
      const moved = Math.hypot(p.pos.x - K.lx, p.pos.z - K.lz) > 0.02; K.lx = p.pos.x; K.lz = p.pos.z;
      const fighting = performance.now() - Math.max(this._lastCombatAt || -1e9, this._lastCombatTime || -1e9) < 5000;
      K.still = moved || fighting ? 0 : K.still + dt;
      if (prot >= 1) K.v = Math.max(0, K.v - dt / 8);
      else if (K.still > 2) K.v = Math.max(0, K.v - dt / 25);
      else K.v = Math.min(1, K.v + dt * CLIMATE_FILL);
      // the effects start at 40% and are full at 100%; protection scales them down
      const k = Math.max(0, Math.min(1, (K.v - 0.4) / 0.6)) * (1 - prot);
      if (k > 0) {
        const drain = (rate, floor) => { const f = p.maxHp * floor; if (p.hp > f) p.hp = Math.max(f, p.hp - p.maxHp * rate * k * dt); };
        if (C.id === 'miasma') drain(0.012, 0.5);
        else if (C.id === 'heat') { if (this.stamina !== undefined) this.stamina = Math.max(0, this.stamina - 9 * k * dt); }
        else if (C.id === 'cold') { this._climateSlow = 0.3 * k; this._climateWeak = 0.2 * k; }
        else if (C.id === 'void') drain(0.02, 0.25);
        else if (C.id === 'brim') { drain(0.015, 0.25); this._climateVuln = 0.2 * k; }
        else if (C.id === 'time' && p.cooldowns) [2, 3, 4].forEach((sl) => { if (p.cooldowns[sl] > 0) p.cooldowns[sl] += 0.35 * k * dt; });
      }
      // the meter
      K.ui -= dt; if (!el || K.ui > 0) return;
      K.ui = 0.25;
      const set = SET[C.set], have = ((S.setLog || {})[C.set] || []).length;
      const tonic = Math.max(0, Math.round(((S.tonicUntil || 0) - Date.now()) / 1000));
      el.style.setProperty('--cc', C.col);
      el.querySelector('.ic').textContent = C.icon;
      el.querySelector('.nm').textContent = prot >= 1 ? `${C.name}: protected` : `${C.name} ${Math.round(K.v * 100)}%`;
      el.querySelector('.sm').textContent = tonic ? `Tonic: ${Math.floor(tonic / 60)}:${String(tonic % 60).padStart(2, '0')} left` :
        prot >= 1 ? `${set.name} ${have}/5 · immune` : `${set.name} ${have}/5 · ${prot > 0 ? 'halved' : 'unprotected'} · rest to recover`;
      el.querySelector('.bar').style.display = prot >= 1 ? 'none' : '';
      el.querySelector('.bar i').style.width = Math.round(K.v * 100) + '%';
      el.classList.toggle('bad', k > 0);
      const b = el.querySelector('button'), cost = this.climateTonicCost(z);
      b.style.display = prot >= 1 ? 'none' : '';
      b.textContent = `Tonic ${cost}g`;
      b.disabled = (p.gold || 0) < cost;
      el.classList.add('on');
      document.body.classList.add('cr-climate-on');
      // desktop: docked right under the zone name pill (top centre), or upper-right when Boss HUD is active
      const bhEl = document.getElementById('boss-hud');
      const bossOn = document.body.classList.contains('cr-boss-hud-on') || !!(bhEl && bhEl.classList.contains('visible'));
      if (!document.body.classList.contains('touch-ui') && !bossOn) {
        const zp = document.querySelector('#center-banner .zone-pill'), r = zp && zp.getBoundingClientRect();
        el.style.top = r && r.height > 0 ? Math.round(r.bottom + 6) + 'px' : '';
        // toasts drop just below the meter instead of covering it
        const ht = document.getElementById('hud-toast'), cr = el.getBoundingClientRect();
        if (ht) ht.style.top = cr.height > 0 ? Math.round(cr.bottom + 6) + 'px' : '';
      } else {
        el.style.top = '';
        const ht = document.getElementById('hud-toast');
        if (ht && bossOn) ht.style.top = '';
      }
    },

    climateTonicCost(z) { return 40 + ((z && z.lv && z.lv[0]) || 10) * 10; },

    buyClimateTonic() {
      const p = this.player, S = this.mmoState, z = this.currentMMOZone ? this.currentMMOZone() : null;
      if (!p || !S || !z || !CLIMATES[z.id]) return;
      const cost = this.climateTonicCost(z);
      if ((p.gold || 0) < cost) { this.audio?.playFeedback?.('p6_denied', .23); if (this.showLootToast) this.showLootToast(`Not enough gold for a tonic (${cost}g)`); return; }
      p.gold -= cost;
      S.tonicUntil = Math.max(Date.now(), S.tonicUntil || 0) + TONIC_TIME * 1000;
      if (this._climate) this._climate.ui = 0;
      this.audio?.playFeedback?.('p6_buy', .30);
      this.saveMMOState();
      if (this.showLootToast) this.showLootToast(`🧪 Climate tonic: immune for ${TONIC_TIME / 60} minutes (−${cost} gold)`);
      if (this.spawnFloatingText) this.spawnFloatingText(p.pos, 'TONIC!', '#ffd56b', 17);
    },

    getMoveSpeedMult() {
      const b = orig.getMoveSpeedMult ? orig.getMoveSpeedMult.apply(this, arguments) : 1;
      return b * (1 - (this._climateSlow || 0));                           // Biting Cold
    },

    damagePlayer(dmg) {
      if (this._climateVuln && typeof dmg === 'number') {                  // Brimstone
        const args = Array.prototype.slice.call(arguments);
        args[0] = Math.round(dmg * (1 + this._climateVuln));
        return orig.damagePlayer.apply(this, args);
      }
      return orig.damagePlayer.apply(this, arguments);
    },

    // ---------------------------------------------------------------------------------------------
    // level reward track
    // ---------------------------------------------------------------------------------------------
    trackState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.track) {
        const L = (this.player && this.player.level) || 1;
        S.track = { from: L, got: L > 2 ? 0 : 1 };                          // got = catch-up cosmetics given
      }
      return S.track;
    },

    grantPart(R, L) {
      const p = this.player;
      if (!R) return '';
      if (R.kind === 'pull') {
        for (let i = 0; i < R.n; i++) { if (this.grantFreeRiftPull) this.grantFreeRiftPull(i ? null : 'Level Reward'); else if (this.sigilAdd) this.sigilAdd(1, 'Level Reward'); }
        return `+${R.n} free Rift Cache pull${R.n > 1 ? 's' : ''}`;
      }
      if (R.kind === 'item') {
        const slot = R.slot || (R.armor ? SLOTS[Math.floor(Math.random() * 5)] : undefined);
        const it = this.generateItem({ ilvl: L, rarity: R.rarity, minRarity: R.rarity, slot, cls: p.classId });
        it.req = Math.min(it.req || 1, L);
        this.pickupItem(it);
        return it.name;
      }
      if (R.kind === 'cos') {
        const G = this.gc ? this.gc() : null, C = window.CR_GACHA && CR_GACHA.COS[R.id];
        if (!G || !C) return '';
        if (G.own.includes(R.id)) { p.shards = (p.shards || 0) + 20; return `${C.name} (already owned: +20 shards)`; }
        G.own.push(R.id);
        if (!G[C.kind]) G[C.kind] = R.id;                                   // wear it if that slot is empty
        if (this.broadcastPlayerState) this.broadcastPlayerState(false);
        return `${C.name} unlocked`;
      }
      return '';
    },

    trackReward(L) {
      const p = this.player;
      const g = goldAt(L); p.gold += g; p.potions = (p.potions || 0) + 1;
      const pc = document.getElementById('potion-count'); if (pc) pc.textContent = p.potions;
      const R = MILES[L];
      let lines = [`+${g} gold · +1 potion`];
      if (R) {
        try { const a = this.grantPart(R, L); if (a) lines.unshift(a); if (R.extra) { const b = this.grantPart(R.extra, L); if (b) lines.push(b); } } catch (e) { /* bag full */ }
      }
      if (this.saveMMOState) this.saveMMOState();
      const nl = nextMile(L);
      if (R && L > 2) {
        this._cardTab = 'track';
        card(this, `<div class="k">LEVEL ${L} REWARD</div><div class="big">${R.icon}</div><div class="h">${esc(R.label)}</div>
          <div class="s">${lines.map(esc).join('<br>')}</div><div class="nx">${nl ? `Next: Level ${nl} · ${esc(MILES[nl].label)}` : 'All level rewards earned!'}</div>`, 7000);
      } else if (this.showLootToast && L > 2) {
        this.showLootToast(`🎁 Level ${L} reward: ${lines.join(' · ')}${nl ? ` · Next big reward at Lv ${nl}: ${MILES[nl].label}` : ''}`);
      }
    },

    // heroes already past milestones when the track arrived: their cosmetics, once
    trackCatchUp() {
      const T = this.trackState(); if (!T || T.got) return;
      T.got = 1;
      const L = (this.player && this.player.level) || 1;
      const won = [];
      Object.keys(MILES).map(Number).filter((l) => l <= L).forEach((l) => {
        const R = MILES[l];
        [R, R.extra].forEach((x) => { if (x && x.kind === 'cos') { const t = this.grantPart(x, l); if (t && !/already/.test(t)) won.push(t.replace(/ unlocked$/, '')); } });
      });
      if (this.saveMMOState) this.saveMMOState();
      if (!won.length) return;
      this._cardTab = 'track';
      card(this, `<div class="k">NEW: LEVEL REWARDS</div><div class="big">🎁</div><div class="h">${won.length} rewards unlocked!</div>
        <div class="s">For the levels you already reached: ${won.map(esc).join(', ')}</div><div class="nx">Every level up now gives a reward. See the Journey!</div>`, 9000);
    },

    gainXP(amount) {
      const before = this.player ? this.player.level : 0;
      const r = orig.gainXP.apply(this, arguments);
      const p = this.player;
      const guest = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (p && p.level > before && !guest && this.mmoState) {
        this.trackState();
        for (let L = before + 1; L <= p.level; L++) this.trackReward(L);
      }
      return r;
    },

    // ---------------------------------------------------------------------------------------------
    // journey panel
    // ---------------------------------------------------------------------------------------------
    openJourney(tab) {
      ensureUi(this);
      this._jTab = tab || this._jTab || 'sets';
      this.renderJourney();
      document.getElementById('cr-journey').classList.add('on');
      if (this.resetTouchControls) this.resetTouchControls();
    },
    closeJourney() { const j = document.getElementById('cr-journey'); if (j) j.classList.remove('on'); },

    renderJourney() {
      const j = document.getElementById('cr-journey'); if (!j || !this.mmoState) return;
      j.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === this._jTab));
      const body = j.querySelector('.body');
      const p = this.player, L = p.level || 1, S = this.mmoState, eq = S.equip || {}, n = this.setCounts();
      if (this._jTab === 'track') {
        const nl = nextMile(L);
        let h = `<div class="tip">Every level up gives gold and a potion. Milestones give gear, free pulls and cosmetics.</div><div class="trk">`;
        for (let l = 2; l <= 50; l++) {
          const R = MILES[l]; if (!R) continue;
          const got = l <= L, next = l === nl;
          const extra = R.extra ? ' + ' + (R.extra.kind === 'pull' ? `${R.extra.n} free pulls` : R.extra.kind === 'item' ? `${R.extra.rarity} gear` : ((window.CR_GACHA && CR_GACHA.COS[R.extra.id] || {}).name || '')) : '';
          h += `<div class="lv ${got ? 'got' : ''} ${next ? 'next' : ''}"><span class="l">Lv ${l}</span><span class="i">${R.icon}</span><span class="t">${esc(R.label + extra)}</span><span class="s">${got ? '✓ REACHED' : next ? 'NEXT' : ''}</span></div>`;
        }
        body.innerHTML = h + '</div>';
        return;
      }
      this.setWardrobeInit();
      const log = S.setLog || {};
      let h = `<div class="tip">Set pieces drop from each zone's elites, bosses and (rarely) its other foes, and every kill there counts toward a guaranteed piece. They go straight into this collection: no bag space, and your equipped gear is untouched. Wear one set for its bonuses and look. Collecting a set also protects you from the next zone's climate (2 pieces: halved, 4: immune).<label class="look" data-a="look"><input type="checkbox" ${S.setLook === false ? '' : 'checked'} style="pointer-events:none"> Show set colours on my armor</label></div><div class="sets">`;
      SETS.forEach((set) => {
        const got = log[set.id] || [], worn = S.setActive === set.id, have = worn ? got.length : 0, lock = L < set.lv[0] - 2 && !got.length;
        const zn = (zid) => (this.worldGen && this.worldGen.zoneById && this.worldGen.zoneById[zid] ? this.worldGen.zoneById[zid].name : zid);
        const cz = climateGuardedBy(set.id), C = cz && CLIMATES[cz];
        const prot = C ? (got.length >= 4 ? '<b>immune</b>' : got.length >= 2 ? '<b>halved</b> (4 pieces: immune)' : 'not yet (2 pieces: halved)') : '';
        h += `<div class="set ${lock ? 'lock' : ''} ${worn ? 'worn' : ''}" style="color:${set.hex};--sc:${set.hex}"><div class="row"><div class="n">${esc(set.name)}</div>
          <button type="button" class="wear ${worn ? 'on' : ''}" data-wear="${worn ? '' : set.id}" ${worn || !got.length ? 'disabled' : ''}><span>${worn ? '✓ WORN' : 'WEAR'}</span></button></div>
          <div class="z">${esc(zn(set.zone))} · Lv ${set.lv[0]}–${set.lv[1]} · ${got.length}/5 collected${got.length < 5 && got.length ? ` · guaranteed piece ${Math.round(100 * Math.min(1, ((S.setPity || {})[set.id] || 0) / SET_PITY))}%` : ''}</div>
          <div class="pcs">${SLOTS.map((sl) => `<span class="pc ${got.includes(sl) ? 'got' : ''} ${worn && got.includes(sl) ? 'eq' : ''}" title="${sl}"><img src="${ICON_BASE}${SLOT_FILE[sl]}${SLOT_FILE[sl] === 'gear_legs' ? '.webp?v=2' : '.webp'}" alt="${sl}" decoding="async"></span>`).join('')}</div>
          <div class="bn">${this.setBonusLines(set, have)}</div>
          ${C ? `<div class="cl">${C.icon} Guards against <b>${C.name}</b> in ${esc(zn(cz))}: ${prot}</div>` : ''}</div>`;
      });
      body.innerHTML = h + '</div>';
    },

    // ---------------------------------------------------------------------------------------------
    // HUD: next reward (desktop: XP bar + tracker; phones: pill once the play-time chests are done)
    // ---------------------------------------------------------------------------------------------
    updateHUDAndMinimap() {
      const r = orig.updateHUDAndMinimap.apply(this, arguments);
      const p = this.player, xt = document.getElementById('mmo-xp-text');
      if (xt && p && this.mmoState && p.level < 50) {
        const nl = nextMile(p.level);
        const add = nl ? `  ·  🎁 Lv ${nl}: ${MILES[nl].label}` : '';
        if (add && xt.textContent.indexOf('🎁') < 0) xt.textContent += add;
      }
      return r;
    },

    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      const body = document.getElementById('story-tracker-body');
      if (!body || !this.mmoState || !this.player) return r;
      const L = this.player.level || 1, nl = nextMile(L);
      const z = this.worldGen && this.currentMMOZone ? this.currentMMOZone() : null, set = z && setOfZone(z.id);
      const got = set ? ((this.mmoState.setLog || {})[set.id] || []).length : 0;
      const div = document.createElement('div'); div.className = 'cr-set-trk';
      div.innerHTML = (nl ? `<div>🎁 Next reward: <b>Lv ${nl}</b> ${esc(MILES[nl].label)}</div>` : '') +
        (set ? `<div>◆ <span style="color:${set.hex}">${esc(set.name)} set</span>: ${got}/5 found · open Journey</div>` : '');
      div.addEventListener('click', (e) => { e.stopPropagation(); this.openJourney(set ? 'sets' : 'track'); });
      body.appendChild(div);
      return r;
    },

    renderInventoryModal() {
      const r = orig.renderInventoryModal.apply(this, arguments);
      const head = document.querySelector('#inventory-modal .modal-hero-banner');
      if (head && !head.querySelector('.cr-j-btn')) {
        const b = document.createElement('button'); b.className = 'mini-btn cr-j-btn'; b.textContent = '◆ Sets & Rewards';
        b.style.cssText = 'margin-left:auto;margin-right:8px;border-color:#ffd56b;color:#ffd56b';
        b.addEventListener('click', () => { if (this.closeModals) this.closeModals(); this.openJourney('sets'); });
        const close = head.querySelector('button'); head.insertBefore(b, close || null);
      }
      return r;
    },

    updateTrackPill(dt) {
      this._trkPillT = (this._trkPillT || 0) - dt;
      if (this._trkPillT > 0) return;
      this._trkPillT = 1;
      const p = this.player, el = document.getElementById('cr-trk-pill');
      const chestOn = !!document.querySelector('#cr-chest.on');
      const guest = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      const st = this.mmoState && this.mmoState.opening;
      const ok = !!(el && p && this.isInWorld && !chestOn && !guest && !(st && st.stage > 0 && st.stage < 7) && p.level < 50);
      document.body.classList.toggle('cr-trk-ok', ok);
      if (!ok) return;
      const nl = nextMile(p.level);
      if (!nl) { document.body.classList.remove('cr-trk-ok'); return; }
      el.querySelector('.ic').textContent = MILES[nl].icon;
      el.querySelector('.tx').textContent = MILES[nl].label;
      el.querySelector('.sm').textContent = `Reward at Lv ${nl}`;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      ensureUi(this);
      try {
        if (this.isInWorld && this.mmoState && this.player && !(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue)) {
          if (this._setStatsFor !== this.mmoState) { this._setStatsFor = this.mmoState; this.recalcPlayerStats(false); }
          const T = this.trackState(); if (T && !T.got) this.trackCatchUpWait = (this.trackCatchUpWait || 0) + dt;
          if (T && !T.got && this.trackCatchUpWait > 6 && !this.cutsceneActive && !this.isAnyModalOpen && !document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card')) this.trackCatchUp();
        }
        this.setAuraTick(dt);
        this.updateTrackPill(dt);
        this.climateTick(dt);
      } catch (e) { if (!this._setErr) { this._setErr = true; console.warn('[sets]', e); } }
    }
  });

  window.CR_SETS = { SETS, MILES, CLIMATES };
})();
