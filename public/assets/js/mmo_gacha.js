/* =============================================================================
 * Chrono-Rift — RIFT CACHE (gacha, no real money)
 *
 *  Open with the 💎 button (top right) or U.
 *  • Pay with RIFT SIGILS (earned: daily free pull, jackpots, bounty boards, rift
 *    clears, daily first win; 10 to start) or CHRONO-SHARDS (10 per pull, 90 for ten).
 *  • Odds: ★3 79% · ★4 18% · ★5 3%. A ★4 or better is guaranteed every 10 pulls.
 *    ★5 odds climb from pull 45 and a ★5 is guaranteed by pull 60.
 *  • Weekly banner: one featured legendary power. A ★5 is the featured legendary
 *    50% of the time; lose the 50/50 and the next ★5 is guaranteed featured.
 *  • Rewards: gear, gold, potions, Fortune charms, and cosmetics — weapon TRAIL
 *    DYES, hero AURAS and TITLES (equip them in the Collection tab; partners see
 *    them). Duplicate cosmetics turn into shards.
 *  • Pull show: a crystal glows in the colour of the best result, shakes, cracks,
 *    and the cards flip one by one (★5 cards get a flash and slow-mo).
 * ============================================================================= */
(function () {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;

  const COST1 = 10, COST10 = 90, START_SIGILS = 10;
  const RATE5 = 0.03, SOFT5 = 45, HARD5 = 60, PITY4 = 10, RATE4 = 0.18;
  const STAR_COL = { 3: '#5aa9ff', 4: '#c07bff', 5: '#ffcf5a' };

  const COS = {
    // capes & mantles
    cp_commander: { kind: 'cape', star: 4, name: 'Royal Commander Mantle', icon: '🧥' },
    cp_swallowtail: { kind: 'cape', star: 4, name: 'Shadow Swallowtail Cloak', icon: '🦇' },
    cp_valkyrie: { kind: 'cape', star: 4, name: 'Valkyrie Ivory Mantle', icon: '🕊️' },
    cp_nomad: { kind: 'cape', star: 4, name: 'Ashen Nomad Battle-Cloak', icon: '🛡️' },
    cp_mycelord: { kind: 'cape', star: 0, earned: true, bossType: 'big_mushroomking', name: 'Mycelord Bioluminescent Mantle', icon: '🍄', how: 'Slay Mycelord Fungaron (Meadows)' },
    cp_gronk: { kind: 'cape', star: 0, earned: true, bossType: 'puglin_chief', name: "Warlord Gronk's Trophy Mantle", icon: '🪓', how: 'Slay Gronk, Puglin Warlord (Catacombs)' },
    // wings
    wg_seraph: { kind: 'wing', star: 4, name: 'Valkyrie Seraph Wings', icon: '🪽' },
    wg_abyssal: { kind: 'wing', star: 4, name: 'Abyssal Dragon Pinions', icon: '🦇' },
    wg_raven: { kind: 'wing', star: 4, name: 'Eclipse Raven Plumes', icon: '🪶' },
    wg_blades: { kind: 'wing', star: 5, name: 'Chrono-Valkyrie Blade-Wings', icon: '⚔️' },
    wg_ignaroth: { kind: 'wing', star: 0, earned: true, bossType: 'ember_wyrm', name: "Ignaroth's Ember-Wyrm Pinions", icon: '🐉', how: 'Slay Ignaroth, World Boss (Badlands)' },
    wg_hywirl: { kind: 'wing', star: 0, earned: true, bossType: 'storm_sovereign', name: 'Tempest Sovereign Ice-Gale Wings', icon: '❄️', how: 'Slay Hywirl, World Boss (Frostpeak)' },
    // crowns & headgear
    cr_sovereign: { kind: 'crown', star: 4, name: 'Ashenvale Sovereign Crown', icon: '👑' },
    cr_valkyrie: { kind: 'crown', star: 4, name: 'Valkyrie Winged Diadem', icon: '⚜️' },
    cr_archon: { kind: 'crown', star: 5, name: 'Fallen Archon Horned Crown', icon: '😈' },
    cr_sunburst: { kind: 'crown', star: 5, name: 'Celestial Filigree Halo', icon: '☀️' },
    cr_frostmaw: { kind: 'crown', star: 0, earned: true, bossType: 'yeti_brute', name: "Frostmaw's Glacial Crown", icon: '🧊', how: 'Slay Frostmaw, The Avalanche (Frostpeak)' },
    cr_malakor: { kind: 'crown', star: 0, earned: true, bossType: 'malakor', name: "Malakor's Chrono-Orrery Halo", icon: '⏳', how: 'Slay Archon Malakor (Chrono Citadel)' },
    // trail dyes
    tr_solar: { kind: 'trail', star: 4, name: 'Solar Trail', col: 0xffd56b, icon: '☀️' },
    tr_void: { kind: 'trail', star: 4, name: 'Void Trail', col: 0x7a3cff, icon: '🌌' },
    tr_frost: { kind: 'trail', star: 4, name: 'Frost Trail', col: 0x7fe3ff, icon: '❄️' },
    tr_sakura: { kind: 'trail', star: 4, name: 'Sakura Trail', col: 0xff8ad8, icon: '🌸' },
    tr_verdant: { kind: 'trail', star: 4, name: 'Verdant Trail', col: 0x5be39b, icon: '🍃' },
    tr_prism: { kind: 'trail', star: 5, name: 'Prismatic Trail', col: -1, icon: '🌈' },
    tr_abyss: { kind: 'trail', star: 5, name: 'Abyssal Trail', col: 0xff2244, icon: '🩸' },
    // auras
    au_fireflies: { kind: 'aura', star: 4, name: 'Firefly Aura', icon: '✨', c: [0xd8ff6b, 0xfff6a0], at: 'orbit', grav: -0.4, sp: [0.2, 0.6], life: [0.8, 1.4] },
    au_snow: { kind: 'aura', star: 4, name: 'Snowfall Aura', icon: '🌨️', c: [0xffffff, 0xcfefff], at: 'above', grav: 2, sp: [0.1, 0.4], life: [0.9, 1.4] },
    au_embers: { kind: 'aura', star: 4, name: 'Ember Aura', icon: '🔥', c: [0xff7a2e, 0xffd56b], at: 'feet', grav: -3, sp: [0.4, 1.2], life: [0.6, 1.0] },
    au_petals: { kind: 'aura', star: 4, name: 'Petal Aura', icon: '🌺', c: [0xff9ad8, 0xffd1ec], at: 'above', grav: 1.4, sp: [0.3, 0.8], life: [0.9, 1.4] },
    au_stardust: { kind: 'aura', star: 5, name: 'Stardust Aura', icon: '💫', c: [0xffd56b, 0x9fd8ff, 0xff9ad8, 0xffffff], at: 'orbit', grav: -0.8, sp: [0.3, 1.0], life: [0.7, 1.2] },
    au_voidwisp: { kind: 'aura', star: 5, name: 'Voidwisp Aura', icon: '🕳️', c: [0x7a3cff, 0x2a0a55, 0xd7a6ff], at: 'body', grav: -1.5, sp: [0.4, 1.0], life: [0.6, 1.1] },
    // titles
    ti_walker: { kind: 'title', star: 4, name: 'Rift Walker', icon: '🏷️' },
    ti_jackpot: { kind: 'title', star: 4, name: 'Jackpot Junkie', icon: '🏷️' },
    ti_dadofwar: { kind: 'title', star: 4, name: 'Dad of War', icon: '🏷️' },
    ti_weekend: { kind: 'title', star: 4, name: 'Weekend Warrior', icon: '🏷️' },
    ti_sovereign: { kind: 'title', star: 5, name: 'Chrono Sovereign', icon: '👑' },
    ti_unbroken: { kind: 'title', star: 5, name: 'The Unbroken', icon: '👑' }
  };
  const STARTER_COS = ['cp_commander', 'cp_swallowtail', 'wg_seraph', 'wg_abyssal', 'cr_sovereign', 'cr_valkyrie'];
  const BOSS_TROPHY_BY_TYPE = {};
  Object.keys(COS).forEach((id) => { if (COS[id].bossType) BOSS_TROPHY_BY_TYPE[COS[id].bossType] = id; });
  const cosOf = (star, kind) => Object.keys(COS).filter(k => COS[k].star === star && (!kind || COS[k].kind === kind));

  const POWERS = () => (window.CR_LEGEND && window.CR_LEGEND.POWERS) || {};
  function weekNo() { return Math.floor((Date.now() / 86400000 + 3) / 7); }            // weeks since epoch (Mon-ish)
  function featured() { const ks = Object.keys(POWERS()); return ks.length ? ks[weekNo() % ks.length] : null; }
  function weekLeft() { const ms = (weekNo() + 1) * 7 * 86400000 - 3 * 86400000 - Date.now(); return Math.max(0, ms); }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const _v = new THREE.Vector3(), _c = new THREE.Color();

  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const COS_IMG = {
    cp_commander: 'gear_chest', cp_swallowtail: 'skill_dodge', cp_valkyrie: 'crest_vanguard', cp_nomad: 'crest_ranger',
    cp_mycelord: 'skill_ranger_1', cp_gronk: 'skill_berserker_1',
    wg_seraph: 'skill_vanguard_4', wg_abyssal: 'skill_berserker_4', wg_raven: 'skill_ranger_3', wg_blades: 'skill_ult',
    wg_ignaroth: 'skill_berserker_2', wg_hywirl: 'skill_arcanist_3',
    cr_sovereign: 'ui_crown', cr_valkyrie: 'gear_head', cr_archon: 'ui_skull', cr_sunburst: 'crest_arcanist',
    cr_frostmaw: 'skill_arcanist_3', cr_malakor: 'ui_portal',
    tr_solar: 'skill_vanguard_1', tr_void: 'skill_arcanist_1', tr_frost: 'skill_arcanist_3', tr_sakura: 'skill_ranger_4',
    tr_verdant: 'skill_ranger_1', tr_prism: 'skill_ult', tr_abyss: 'skill_berserker_1',
    au_fireflies: 'skill_vanguard_4', au_snow: 'skill_dodge', au_embers: 'skill_berserker_2', au_petals: 'skill_ranger_3',
    au_stardust: 'skill_ult', au_voidwisp: 'ui_portal',
    ti_walker: 'ui_scroll', ti_jackpot: 'ui_coin', ti_dadofwar: 'ui_trophy', ti_weekend: 'gear_sword',
    ti_sovereign: 'ui_crown', ti_unbroken: 'gear_shield'
  };
  const prizeImgHtml = (g, r) => {
    let f = null;
    if (r.kind === 'gear' && r.item && g.itemIconFile) f = g.itemIconFile(r.item);
    else if (r.kind === 'cos' && COS_IMG[r.id]) f = COS_IMG[r.id];
    else if (r.kind === 'gold') f = 'ui_coin';
    else if (r.kind === 'charm') f = 'ui_sigil';
    if (!f) return r.icon;
    return `<img class="gc-card-img" src="${ICON_BASE}${f}.webp${f.startsWith('looks/') ? '?v=1' : ''}" alt="" decoding="async"/>`;
  };

  const css = `
  #gacha-modal .modal-box { max-width: 760px; width: min(96vw, 760px); padding: 20px 22px; border-radius: 3px !important;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 14px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 14px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 14px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 14px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 14px no-repeat,
      linear-gradient(180deg, rgba(16,20,30,.98), rgba(9,11,18,.99)) !important;
    border: 1px solid rgba(154,164,184,.22) !important;
    box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.14), 0 28px 72px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.09), inset 0 0 0 1px rgba(0,0,0,.65) !important; }
  #gacha-modal h2 { font: 600 18px 'Cinzel', serif; letter-spacing: 2.5px; margin: 0; color: #ebd396; display: flex; align-items: center; gap: 10px; }
  #gacha-modal .gc-hd-ic { width: 28px; height: 28px; border-radius: 3px; border: 1px solid rgba(255,255,255,.16); object-fit: cover; }
  #gacha-modal .gc-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
  #gacha-modal .gc-cur { display: flex; gap: 10px; font: 700 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #F5F2EB; }
  #gacha-modal .gc-cur > span { background: rgba(8,11,18,.78); border: 1px solid rgba(255,255,255,.1); border-radius: 3px; padding: 4px 10px; display: inline-flex; align-items: center; gap: 6px; }
  #gacha-modal .gc-cur-ic { width: 16px; height: 16px; border-radius: 3px; object-fit: cover; border: 1px solid rgba(255,255,255,.18); }
  #gacha-modal .gc-tabs { display: flex; gap: 4px; margin-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,.09); }
  #gacha-modal .gc-tabs button, #gacha-modal .gc-btn { all: unset; cursor: pointer; padding: 8px 14px; border-bottom: 2px solid transparent; font: 700 12px 'Cinzel', serif; letter-spacing: .08em; color: rgba(245,242,235,.55); transition: color .18s, border-color .18s; }
  #gacha-modal .gc-tabs button:hover { color: #F5F2EB; }
  #gacha-modal .gc-tabs button.on { border-bottom-color: #c9a452; color: #f6dc8f; }
  #gacha-modal .gc-banner { border-radius: 3px; padding: 14px 16px; border: 1px solid rgba(255,255,255,.09); border-left: 2px solid #c9a452; background: linear-gradient(120deg, rgba(201,164,82,.08), rgba(10,13,20,.94)); position: relative; overflow: hidden; }
  #gacha-modal .gc-banner::after { content: ''; position: absolute; inset: -40% auto -40% -30%; width: 30%; background: linear-gradient(100deg, transparent, rgba(255,240,190,.12), transparent); transform: rotate(12deg); animation: gcSweep 4s ease-in-out infinite; }
  @keyframes gcSweep { 0% { left: -30%; } 60%, 100% { left: 130%; } }
  #gacha-modal .gc-banner.art { min-height: 178px; background: linear-gradient(90deg, rgba(8,10,18,.90) 0%, rgba(8,10,18,.62) 42%, rgba(8,10,18,0) 72%), url('${ICON_BASE}banner_phantom.webp') 100% 34% / cover no-repeat; }
  #gacha-modal .gc-banner.art .d { max-width: 46%; text-shadow: 0 1px 6px #000; }
  #gacha-modal .gc-banner .t { font: 800 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 2.5px; color: #D4AF37; }
  #gacha-modal .gc-banner .n { font: 700 22px 'Cinzel', serif; color: #F5F2EB; margin: 3px 0 4px; text-shadow: 0 2px 12px rgba(0,0,0,.6); }
  #gacha-modal .gc-banner .d { font: 500 12.5px/1.4 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.82); max-width: 520px; }
  #gacha-modal .gc-banner .w { font: 600 11px Inter, sans-serif; color: rgba(245,242,235,.55); margin-top: 6px; }
  #gacha-modal .gc-pity { margin: 12px 0; font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #e6e0d4; }
  #gacha-modal .gc-pity .bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.08); overflow: hidden; margin-top: 6px; border: 1px solid rgba(212,175,55,.18); }
  #gacha-modal .gc-pity .bar i { display: block; height: 100%; background: linear-gradient(90deg, #a8842a, #ffd56b); box-shadow: 0 0 10px rgba(212,175,55,.55); }
  #gacha-modal .gc-pulls { display: flex; gap: 10px; flex-wrap: wrap; }
  #gacha-modal .gc-pull { all: unset; cursor: pointer; flex: 1 1 180px; text-align: center; padding: 11px 12px; border-radius: 2px; font: 600 12.5px 'Cinzel', serif; letter-spacing: .12em; color: #f5e2ae;
    background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28); text-shadow: 0 1px 2px rgba(0,0,0,.85);
    transition: background .18s, border-color .18s, color .18s, box-shadow .18s; }
  #gacha-modal .gc-pull:hover:not(.off) { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2; }
  #gacha-modal .gc-pull small { display: block; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 0; opacity: .82; margin-top: 2px; text-shadow: none; }
  #gacha-modal .gc-pull.free { background: linear-gradient(180deg, #163b2a 0%, #0c2217 100%); border: 1px solid rgba(91,227,155,.78); color: #c2ffe0;
    box-shadow: 0 4px 16px rgba(0,0,0,.6), inset 0 0 0 2px rgba(8,16,12,.86), inset 0 0 0 3px rgba(91,227,155,.24), inset 0 1px 0 rgba(194,255,224,.22); }
  #gacha-modal .gc-pull.free:hover:not(.off) { border-color: #8bffc4; color: #e2fff0; }
  #gacha-modal .gc-pull.off { filter: grayscale(.8) brightness(.55); cursor: default; }
  #gacha-modal .gc-note { font: 500 11px/1.45 Inter, sans-serif; color: rgba(245,242,235,.58); margin-top: 10px; }
  #gacha-modal .gc-coll { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; max-height: 52vh; overflow: auto; }
  #gacha-modal .gc-ci { border-radius: 2px; padding: 9px 10px; border: 1px solid rgba(212,175,55,.18); background: rgba(255,255,255,.03); font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #eee; }
  #gacha-modal .gc-ci.lock { opacity: .35; }
  #gacha-modal .gc-ci.on { border-color: #D4AF37; background: rgba(212,175,55,.09); box-shadow: 0 0 12px rgba(212,175,55,.22); }
  #gacha-modal .gc-ci .k { font-size: 10px; color: rgba(245,242,235,.5); letter-spacing: 1px; text-transform: uppercase; }
  #gacha-modal .gc-ci button { all: unset; cursor: pointer; margin-top: 5px; font: 700 11px Inter, sans-serif; color: #ffd56b; }
  /* pull stage */
  #gacha-stage { position: fixed; inset: 0; z-index: 2000; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 18px;
    background: radial-gradient(60% 60% at 50% 45%, rgba(28,32,52,.94), rgba(4,5,10,.98)); }
  #gacha-stage.on { display: flex; }
  #gacha-stage .crystal-img { width: 210px; height: 210px; object-fit: contain; display: block;
    filter: drop-shadow(0 0 28px var(--gc)) drop-shadow(0 0 56px rgba(120,160,255,.35)); animation: gcFloat 1.6s ease-in-out infinite; }
  #gacha-stage .crystal-img.shake { animation: gcShake .09s linear infinite; }
  #gacha-stage .crystal-img.crack { animation: gcCrack .35s ease-out forwards; }
  @keyframes gcFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
  @keyframes gcShake { 0% { transform: translate(-3px,1px) rotate(-2deg); } 50% { transform: translate(3px,-1px) rotate(2deg); } 100% { transform: translate(-2px,2px) rotate(-1deg); } }
  @keyframes gcCrack { to { transform: scale(2.2); opacity: 0; filter: brightness(2.6) drop-shadow(0 0 60px var(--gc)); } }
  #gacha-stage .flash { position: fixed; inset: 0; background: var(--gc); opacity: 0; pointer-events: none; }
  #gacha-stage .flash.go { animation: gcFlash .6s ease-out; }
  @keyframes gcFlash { 0% { opacity: .85; } 100% { opacity: 0; } }
  #gacha-stage .cards { display: grid; grid-template-columns: repeat(5, minmax(0, 132px)); gap: 10px; max-width: 96vw; }
  #gacha-stage .cards.one { grid-template-columns: minmax(0, 220px); }
  #gacha-stage .card { perspective: 600px; height: 168px; }
  #gacha-stage .cards.one .card { height: 260px; }
  #gacha-stage .card .in { position: relative; width: 100%; height: 100%; transition: transform .45s; transform-style: preserve-3d; }
  #gacha-stage .card.flip .in { transform: rotateY(180deg); }
  #gacha-stage .card .f, #gacha-stage .card .b { position: absolute; inset: 0; backface-visibility: hidden; border-radius: 3px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 8px; }
  #gacha-stage .card .f { background: linear-gradient(160deg, #1b2030, #0a0c14); border: 1px solid rgba(212,175,55,.35); font: 700 26px Cinzel, serif; color: rgba(212,175,55,.45); }
  #gacha-stage .card .b { transform: rotateY(180deg); background: linear-gradient(170deg, rgba(255,255,255,.06), rgba(0,0,0,.45)), #0e1119; border: 2px solid var(--sc); box-shadow: 0 0 18px var(--sc), inset 0 0 22px var(--sc); color: #fff; }
  #gacha-stage .card .b .ic { font-size: 34px; display: flex; align-items: center; justify-content: center; }
  #gacha-stage .card .b .gc-card-img { width: 54px; height: 54px; border-radius: 6px; object-fit: cover; border: 1px solid var(--sc); box-shadow: 0 0 14px var(--sc); }
  #gacha-stage .cards.one .card .b .ic { font-size: 54px; }
  #gacha-stage .cards.one .card .b .gc-card-img { width: 82px; height: 82px; }
  #gacha-stage .card .b .st { color: var(--sc); font-size: 13px; letter-spacing: 2px; margin-top: 5px; }
  #gacha-stage .card .b .nm { font: 700 12px/1.25 'Plus Jakarta Sans', Inter, sans-serif; margin-top: 4px; }
  #gacha-stage .cards.one .card .b .nm { font-size: 15px; }
  #gacha-stage .card .b .sub { font: 500 10.5px/1.3 Inter, sans-serif; color: rgba(255,255,255,.65); margin-top: 3px; }
  #gacha-stage .card .b .new { position: absolute; top: 6px; right: 8px; font: 800 9px Inter, sans-serif; color: #17120a; background: #5be39b; border-radius: 4px; padding: 1px 5px; }
  #gacha-stage .card.s5 .b { animation: gcGold 1s ease-in-out infinite alternate; }
  @keyframes gcGold { from { box-shadow: 0 0 18px var(--sc), inset 0 0 22px var(--sc); } to { box-shadow: 0 0 42px var(--sc), inset 0 0 36px var(--sc); } }
  #gacha-stage .acts { display: flex; gap: 10px; }
  #gacha-stage .acts button { all: unset; cursor: pointer; padding: 10px 24px; border-radius: 2px; font: 600 12px 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase;
    color: #f5e2ae; background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%); border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28); text-shadow: 0 1px 2px rgba(0,0,0,.85); }
  #gacha-stage .acts button:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2; }
  #gacha-stage .acts button.ghost { border-radius: 2px; background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); color: #e6e1d6; border: 1px solid rgba(154,164,184,.28);
    box-shadow: 0 2px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.1); font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-weight: 600; letter-spacing: .08em; text-transform: none; text-shadow: none; }
  #gacha-stage .acts button.ghost:hover { border-color: rgba(201,164,82,.7); color: #f6e7be; background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); }
  @media (max-width: 640px) { #gacha-stage .cards { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; } #gacha-stage .card { height: 116px; } #gacha-stage .card .b .ic { font-size: 22px; } #gacha-stage .card .b .gc-card-img { width: 38px; height: 38px; } #gacha-stage .card .b .nm { font-size: 9.5px; } #gacha-stage .card .b .sub { display: none; } }
  #gacha-modal.gc-wardrobe { background: rgba(6,8,14,.28) !important; justify-content: flex-end !important; padding-right: 18px !important; }
  #gacha-modal.gc-wardrobe .modal-box { max-width: 470px; width: min(94vw, 470px); margin: auto 0; }
  #gacha-modal .gc-sec { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin: 10px 0 6px; }
  #gacha-modal .gc-sec-title { font: 800 10px Inter, sans-serif; letter-spacing: 2px; color: #c9b6ea; text-transform: uppercase; }
  #gacha-modal .gc-sec-acts { display: flex; gap: 4px; }
  #gacha-modal .gc-pill { all: unset; cursor: pointer; padding: 2px 7px; border-radius: 2px; font: 700 10px Inter, sans-serif; color: rgba(245,242,235,.65); border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.04); }
  #gacha-modal .gc-pill.on { border-color: #d4af37; color: #ffdf88; background: rgba(212,175,55,.15); }
  #gacha-modal .gc-ci.prev { border-color: #5ea8ff; background: rgba(94,168,255,.11); opacity: .95; }
  #gacha-modal .gc-ci button.try { color: #8ec5ff; }
  #coslab-bar { position: fixed; left: 12px; top: 215px; z-index: 1600; width: 256px; padding: 10px 11px; border-radius: 4px;
    background: rgba(11,14,22,.92); border: 1px solid rgba(212,175,55,.45); box-shadow: 0 12px 32px rgba(0,0,0,.7); font: 600 11px Inter, sans-serif; color: #ece6d8; }
  #coslab-bar h4 { margin: 0 0 6px; font: 700 11px 'Cinzel', serif; color: #ebd396; letter-spacing: 1.5px; }
  #coslab-bar .cl-row { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
  #coslab-bar button { all: unset; cursor: pointer; padding: 3px 6px; border-radius: 2px; font: 600 10.5px Inter, sans-serif; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14); color: #e8e2d4; }
  #coslab-bar button:hover { border-color: #d4af37; color: #fff0c2; }
  #coslab-bar button.on { background: rgba(212,175,55,.22); border-color: #d4af37; color: #ffdf88; }
  #ui-ident .ttl { font: 700 10px 'Plus Jakarta Sans', Inter, sans-serif; color: #ffcf5a; letter-spacing: 1px; margin-top: 1px; text-shadow: 0 0 8px rgba(255,207,90,.5); }
  #btn-gacha .gc-badge { display: inline-block; min-width: 16px; padding: 0 5px; margin-left: 4px; border-radius: 999px; background: #5be39b; color: #0c1812; font-weight: 800; font-size: 10.5px; line-height: 16px; }
  #btn-gacha.has { border-color: #5be39b; box-shadow: 0 0 12px rgba(91,227,155,.45); }
  `;

  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, updateWeaponTrails: GP.updateWeaponTrails,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, handleRemotePlayerState: GP.handleRemotePlayerState,
    closeModals: GP.closeModals, onBossDefeated: GP.onBossDefeated,
    jackpot: GP.jackpot, bountyBoard: GP.bountyBoard, riftReward: GP.riftReward, grantKillRewards: GP.grantKillRewards
  };

  Object.assign(GP, {
    gc() {
      const st = this.mmoState; if (!st) return null;
      if (!st.gacha) st.gacha = { sigils: START_SIGILS, bonusFree: 0, p5: 0, p4: 0, guar: false, free: '', pulls: 0, own: STARTER_COS.slice(), trail: '', aura: '', title: '', cape: 'auto', wing: 'auto', crown: 'auto', log: [] };
      const G = st.gacha;
      if (!Array.isArray(G.own)) G.own = [];
      for (let i = 0; i < STARTER_COS.length; i++) if (!G.own.includes(STARTER_COS[i])) G.own.push(STARTER_COS[i]);
      if (!G.cape) G.cape = 'auto';
      if (!G.wing) G.wing = 'auto';
      if (!G.crown) G.crown = 'auto';
      return G;
    },

    closeModals() {
      this._cosPreview = null;
      const gm = document.getElementById('gacha-modal');
      if (gm) gm.classList.remove('gc-wardrobe');
      return orig.closeModals ? orig.closeModals.apply(this, arguments) : undefined;
    },

    grantFreeRiftPull(why) {
      const G = this.gc(); if (!G) return;
      G.bonusFree = (G.bonusFree || 0) + 1;
      this.saveMMOState && this.saveMMOState();
      if (this.showLootToast && why) this.showLootToast(`✦ +1 Free Rift Cache Pull (${why}) — press U to claim!`);
      this.gcBadge();
    },

    sigilAdd(n, why) {
      const G = this.gc(); if (!G || n <= 0) return;
      G.sigils += n;
      if (why) this.showLootToast && this.showLootToast(`💎 +${n} Rift Sigil${n > 1 ? 's' : ''} (${why}) — press U to pull`);
      this.gcBadge();
    },

    onBossDefeated(mob, fromNetwork) {
      const r = orig.onBossDefeated ? orig.onBossDefeated.apply(this, arguments) : undefined;
      try {
        const bType = mob && mob.bossDef && mob.bossDef.type;
        const tid = bType && BOSS_TROPHY_BY_TYPE[bType];
        if (tid && COS[tid]) this.grantBossTrophy(tid, false);
      } catch (e) { /* cosmetic unlock optional */ }
      return r;
    },

    grantBossTrophy(id, quiet) {
      const G = this.gc(), c = COS[id];
      if (!G || !c || G.own.includes(id)) return false;
      G.own.push(id);
      this.saveMMOState && this.saveMMOState();
      this.broadcastPlayerState && this.broadcastPlayerState(false);
      if (!quiet) {
        if (this.showLootToast) this.showLootToast(`🏆 Boss Trophy Unlocked: ${c.name} — Equip in Wardrobe [U] → Collection!`);
        if (this.audio && this.audio.playLootChime) this.audio.playLootChime();
      }
      return true;
    },

    syncRetroBossTrophies() {
      const comp = this.storyState && this.storyState.completed;
      if (!comp || !comp.has) return;
      if (comp.has('ch2')) this.grantBossTrophy('cp_gronk', true);
      if (comp.has('ch4') || comp.has('ch5')) this.grantBossTrophy('cr_malakor', true);
    },

    // earn sigils from the reward loop
    jackpot() { const r = orig.jackpot ? orig.jackpot.apply(this, arguments) : undefined; const S = this.rwSess && this.rwSess(); if (S && S.jackpots % 3 === 0) this.sigilAdd(1, 'every 3rd jackpot'); return r; },
    bountyBoard() { const r = orig.bountyBoard ? orig.bountyBoard.apply(this, arguments) : undefined; this.sigilAdd(2, 'bounty board'); return r; },
    grantKillRewards(mob, fromNetwork) {
      const R = this.mmoState && this.mmoState.rw, d0 = R ? R.daily : null;
      const r = orig.grantKillRewards.apply(this, arguments);
      if (R && R.daily !== d0) this.sigilAdd(1, 'daily first win');
      return r;
    },
    riftReward(rf) { const r = orig.riftReward ? orig.riftReward.apply(this, arguments) : undefined; this.sigilAdd(1, 'rift cleared'); return r; },

    initMMOWorld() {
      const r = orig.initMMOWorld ? orig.initMMOWorld.apply(this, arguments) : undefined;
      if (!document.getElementById('cr-gacha-css')) {
        const s = document.createElement('style'); s.id = 'cr-gacha-css'; s.textContent = css; document.head.appendChild(s);
      }
      if (!document.getElementById('gacha-modal')) {
        const m = document.createElement('div'); m.id = 'gacha-modal'; m.className = 'modal-backdrop';
        m.innerHTML = `<div class="modal-box"><div class="gc-head"><h2><img class="gc-hd-ic" src="${ICON_BASE}ui_sigil.webp" alt="" decoding="async"/> RIFT CACHE</h2><div class="gc-cur"></div><button class="mini-btn" data-close>✕ Close</button></div><div class="gc-tabs"><button data-tab="banner" class="on">Banner</button><button data-tab="coll">Collection</button><button data-tab="odds">Odds</button></div><div class="gc-body"></div></div>`;
        document.body.appendChild(m);
        m.querySelector('[data-close]').onclick = () => this.closeModals();
        m.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) {
            this._gcTab = t.dataset.tab;
            if (this._gcTab !== 'coll') this._cosPreview = null;
            this.gcRender();
            return;
          }
          const pb = e.target.closest('[data-pull]');
          if (pb && !pb.classList.contains('off')) { this.gcPull(pb.dataset.pull); return; }
          const slotBtn = e.target.closest('[data-slot-mode]');
          if (slotBtn) {
            const G = this.gc();
            const sl = slotBtn.dataset.slot, md = slotBtn.dataset.slotMode;
            if (sl && G) {
              G[sl] = md;
              if (this._cosPreview) delete this._cosPreview[sl];
              this.saveMMOState && this.saveMMOState();
              this.gcRender();
              this.broadcastPlayerState && this.broadcastPlayerState(false);
            }
            return;
          }
          const tryBtn = e.target.closest('[data-try]');
          if (tryBtn) {
            const id = tryBtn.dataset.try, c = COS[id];
            if (c) {
              this._cosPreview = this._cosPreview || {};
              const next = this._cosPreview[c.kind] === id ? '' : id;
              this._cosPreview[c.kind] = next;
              if (next && c.kind === 'cape') this._cosPreview.wing = 'none';
              if (next && c.kind === 'wing') this._cosPreview.cape = 'none';
              this.gcRender();
            }
            return;
          }
          const eqb = e.target.closest('[data-equip]');
          if (eqb) { this.gcEquip(eqb.dataset.equip); return; }
        });
      }
      if (!document.getElementById('gacha-stage')) {
        const s = document.createElement('div'); s.id = 'gacha-stage';
        document.body.appendChild(s);
      }
      if (!document.getElementById('btn-gacha')) {
        const b = document.createElement('button');
        b.id = 'btn-gacha'; b.className = 'mini-btn';
        b.innerHTML = '✦ Rift Cache [U]<span class="gc-badge" style="display:none"></span>';
        b.onclick = () => this.openGacha();
        const tal = document.getElementById('btn-talents');
        const inv = Array.from(document.querySelectorAll('.net-actions .mini-btn')).find(x => /Inventory/.test(x.textContent));
        const anchor = tal || inv;
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(b, anchor.nextSibling);
      }
      if (!this._gcKeys) {
        this._gcKeys = true;
        window.addEventListener('keydown', (e) => {
          const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
          if ((e.key === 'u' || e.key === 'U') && !e.repeat && this.isInWorld) {
            if (document.getElementById('gacha-modal').classList.contains('active')) this.closeModals();
            else if (!this.isAnyModalOpen) this.openGacha();
          }
        });
      }
      if (new URLSearchParams(location.search).get('coslab')) this.initCosLab();
      return r;
    },

    initCosLab() {
      if (document.getElementById('coslab-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'coslab-bar';
      const setCam = (mode) => {
        const p = this.player; if (!p) return;
        const hy = p.yaw || 0;
        this.cameraPitch = 0.50;
        this.cameraZoom = 5.6;
        if (mode === 'back') this.cameraYaw = hy + Math.PI;
        else if (mode === 'front') this.cameraYaw = hy;
        else this.cameraYaw = hy + Math.PI * 0.72;
      };
      const mkBtns = (items, fn) => items.map(([id, lbl]) => `<button data-cl="${id}">${lbl}</button>`).join('');
      bar.innerHTML = `
        <h4>COSMETIC LAB (?coslab)</h4>
        <div class="cl-row">
          <button data-cam="back">Back Close</button>
          <button data-cam="front">Front Close</button>
          <button data-cam="3q">3/4 Close</button>
        </div>
        <div class="cl-row" style="opacity:.85">Wings:</div>
        <div class="cl-row">${mkBtns([['wg_seraph', 'Seraph'], ['wg_abyssal', 'Abyssal'], ['wg_blades', 'Blades'], ['wg_raven', 'Raven'], ['wg_ignaroth', 'Ignaroth'], ['wg_hywirl', 'Hywirl'], ['w_none', 'No Wing']])}</div>
        <div class="cl-row" style="opacity:.85">Crowns:</div>
        <div class="cl-row">${mkBtns([['cr_sovereign', 'Sovereign'], ['cr_valkyrie', 'Valkyrie'], ['cr_archon', 'Archon'], ['cr_sunburst', 'Halo'], ['cr_frostmaw', 'Frostmaw'], ['cr_malakor', 'Orrery'], ['c_none', 'No Crown']])}</div>
        <div class="cl-row" style="opacity:.85">Capes:</div>
        <div class="cl-row">${mkBtns([['cp_commander', 'Commander'], ['cp_swallowtail', 'Swallowtail'], ['cp_valkyrie', 'Valkyrie'], ['cp_nomad', 'Nomad'], ['cp_mycelord', 'Mycelord'], ['cp_gronk', 'Gronk'], ['p_none', 'No Cape']])}</div>
      `;
      document.body.appendChild(bar);
      bar.addEventListener('click', (e) => {
        const cb = e.target.closest('[data-cam]');
        if (cb) { setCam(cb.dataset.cam); return; }
        const lb = e.target.closest('[data-cl]');
        if (!lb) return;
        const id = lb.dataset.cl;
        this._cosPreview = this._cosPreview || {};
        if (id === 'w_none') this._cosPreview.wing = 'none';
        else if (id === 'c_none') this._cosPreview.crown = 'none';
        else if (id === 'p_none') this._cosPreview.cape = 'none';
        else if (COS[id]) {
          this._cosPreview[COS[id].kind] = id;
          if (COS[id].kind === 'wing') this._cosPreview.cape = 'none';
          if (COS[id].kind === 'cape') this._cosPreview.wing = 'none';
        }
      });
    },

    gcQuickBtn() {
      const q = document.getElementById('ui-quick');
      if (!q || q.querySelector('[data-a="gacha"]')) return;
      const b = document.createElement('button');
      b.dataset.a = 'gacha'; b.dataset.tip = 'Rift Cache [U]'; b.setAttribute('aria-label', 'Rift Cache');
      b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.5l6.5 6-6.5 13-6.5-13z"/><path d="M5.5 8.5h13M12 2.5l-2.5 6L12 21.5l2.5-13z"/></svg><span class="badge"></span>';
      b.addEventListener('click', (e) => { e.stopPropagation(); if (this.audio) this.audio.init(); this.openGacha(); });
      const sep = q.querySelector('.sep');
      q.insertBefore(b, sep || null);
      this.gcBadge();
    },

    gcBadge() {
      const b = document.querySelector('#ui-quick [data-a="gacha"]'); const G = this.gc && this.gc();
      const hasPull = !!(G && (G.free !== today() || G.sigils > 0 || (G.bonusFree || 0) > 0));
      if (b) b.classList.toggle('has', hasPull);
      const mb = document.getElementById('btn-gacha');
      if (mb && G) {
        const cnt = (G.bonusFree || 0) + (G.free !== today() ? 1 : 0);
        const badge = mb.querySelector('.gc-badge');
        mb.classList.toggle('has', hasPull);
        if (badge) { badge.style.display = cnt > 0 ? 'inline-block' : 'none'; badge.textContent = cnt; }
      }
    },

    openGacha() { this.gc(); this._gcTab = this._gcTab || 'banner'; this.openModal('gacha-modal'); this.gcRender(); },

    gcRender() {
      const G = this.gc(); const m = document.getElementById('gacha-modal'); if (!G || !m) return;
      const p = this.player;
      m.querySelector('.gc-cur').innerHTML = `<span><img class="gc-cur-ic" src="${ICON_BASE}ui_sigil.webp" alt=""/>${G.sigils} sigils</span><span><img class="gc-cur-ic" src="${ICON_BASE}ui_shard.webp" alt=""/>${p.shards || 0} shards</span>`;
      m.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === this._gcTab));
      m.classList.toggle('gc-wardrobe', this._gcTab === 'coll');
      const body = m.querySelector('.gc-body');
      if (this._gcTab === 'coll') {
        const wearKinds = [
          ['cape', 'Capes & Mantles (Back — replaces Wings)'],
          ['wing', 'Wings (Back — replaces Cape)'],
          ['crown', 'Crowns & Headgear']
        ];
        const cosKinds = [['trail', 'Trail dyes'], ['aura', 'Auras'], ['title', 'Titles']];
        const prev = this._cosPreview || {};
        let html = '';
        wearKinds.forEach(([k, label]) => {
          const cur = G[k] || 'auto';
          const pCur = prev[k] || '';
          html += `<div class="gc-sec"><span class="gc-sec-title">${label}</span><span class="gc-sec-acts">` +
            `<button class="gc-pill ${!pCur && cur === 'auto' ? 'on' : ''}" data-slot="${k}" data-slot-mode="auto">Auto (Gear)</button>` +
            `<button class="gc-pill ${!pCur && cur === 'none' ? 'on' : ''}" data-slot="${k}" data-slot-mode="none">None</button>` +
            `</span></div><div class="gc-coll">` +
            Object.keys(COS).filter(id => COS[id].kind === k).map((id) => {
              const c = COS[id], own = G.own.includes(id), on = !pCur && G[k] === id, isPrev = pCur === id;
              const btn = own
                ? `<button data-equip="${id}">${on ? 'Equipped ✓' : 'Equip'}</button>`
                : `<button class="try" data-try="${id}">${isPrev ? 'Previewing (Stop)' : 'Try On'}</button>`;
              const tag = c.earned ? '🏆 Boss Trophy' : `${'★'.repeat(c.star)} ${own ? label.split(' ')[0] : 'Rift Cache'}`;
              const hint = (!own && c.how) ? `<div style="font-size:10px;color:#ffd56b;opacity:.88;margin-top:2px">${esc(c.how)}</div>` : '';
              return `<div class="gc-ci ${own ? '' : 'lock'} ${on ? 'on' : ''} ${isPrev ? 'prev' : ''}"><div class="k">${tag}</div>${c.icon} ${esc(c.name)}${hint}<br>${btn}</div>`;
            }).join('') + '</div>';
        });
        html += cosKinds.map(([k, label]) => `<div class="gc-sec"><span class="gc-sec-title">${label}</span></div><div class="gc-coll">` +
          Object.keys(COS).filter(id => COS[id].kind === k).map((id) => {
            const c = COS[id], own = G.own.includes(id), on = G[k] === id;
            return `<div class="gc-ci ${own ? '' : 'lock'} ${on ? 'on' : ''}"><div class="k">${'★'.repeat(c.star)} ${k}</div>${c.icon} ${esc(c.name)}${own ? `<br><button data-equip="${id}">${on ? 'Unequip' : 'Equip'}</button>` : (c.how ? `<br><small>${esc(c.how)}</small>` : '')}</div>`;
          }).join('') + '</div>').join('');
        body.innerHTML = html;
        return;
      }
      if (this._gcTab === 'odds') {
        body.innerHTML = `<div class="gc-note" style="font-size:12.5px;color:#e6dcf5;">
          <b>★5 — 3%</b> (rises from pull ${SOFT5}, guaranteed by pull ${HARD5}): the featured legendary (50%, guaranteed after a miss), another legendary or a Mythic, or a ★5 cosmetic.<br>
          <b>★4 — 18%</b> (guaranteed every ${PITY4} pulls): Epic gear, trail dyes, auras, titles, a big Fortune charm.<br>
          <b>★3 — 79%</b>: Rare gear, gold pouches, potions, small Fortune charms.<br><br>
          Duplicate cosmetics become shards (★4: 8, ★5: 30). Sigils come from the daily free pull, jackpots (+1), bounty boards (+2), rift clears and your first win of the day.</div>`;
        return;
      }
      const fid = featured(), F = POWERS()[fid];
      const days = Math.ceil(weekLeft() / 86400000);
      const left5 = HARD5 - G.p5;
      const can = (n) => G.sigils >= n || (p.shards || 0) >= (n === 1 ? COST1 : COST10);
      const lab = (n) => G.sigils >= n ? `${n} sigil${n > 1 ? 's' : ''}` : `${n === 1 ? COST1 : COST10} 💠 shards`;
      const freeOk = G.free !== today();
      const bonusFree = G.bonusFree || 0;
      body.innerHTML = `
        <div class="gc-banner${fid === 'phantomstep' ? ' art' : ''}"><div class="t">FEATURED THIS WEEK · ★5 LEGENDARY POWER</div><div class="n">✦ ${F ? esc(F.name) : '—'}</div>
          <div class="d">${F ? esc(F.desc(1)) : ''}</div><div class="w">Banner rotates in ${days} day${days === 1 ? '' : 's'} · ${G.guar ? '<b style="color:#ffcf5a">Next ★5 is GUARANTEED featured</b>' : '50/50 on your next ★5'}</div></div>
        <div class="gc-pity">★5 guaranteed in <b>${left5}</b> pull${left5 === 1 ? '' : 's'} · ★4 in <b>${PITY4 - G.p4}</b><div class="bar"><i style="width:${Math.round(100 * G.p5 / HARD5)}%"></i></div></div>
        <div class="gc-pulls">
          ${bonusFree > 0 ? `<button class="gc-pull free" data-pull="bonus">Claim Free Pull<small>${bonusFree} bonus pull${bonusFree > 1 ? 's' : ''} ready</small></button>` : ''}
          ${freeOk ? `<button class="gc-pull free" data-pull="free">Daily free pull<small>once per day</small></button>` : ''}
          <button class="gc-pull ${can(1) ? '' : 'off'}" data-pull="1">Pull ×1<small>${lab(1)}</small></button>
          <button class="gc-pull ${can(10) ? '' : 'off'}" data-pull="10">Pull ×10<small>${lab(10)} · ★4+ guaranteed</small></button>
        </div>
        <div class="gc-note">Total pulls: ${G.pulls}. ${G.log.length ? 'Last ★5: ' + esc(G.log[G.log.length - 1]) : ''}</div>`;
    },

    // ---- rolling -------------------------------------------------------------------------------------
    gcRollOne() {
      const G = this.gc();
      G.p5++; G.p4++; G.pulls++;
      const r5 = G.p5 >= HARD5 ? 1 : RATE5 + Math.max(0, G.p5 - SOFT5) * 0.06;
      let star = 3;
      if (Math.random() < r5) star = 5;
      else if (G.p4 >= PITY4 || Math.random() < RATE4) star = 4;
      if (star === 5) { G.p5 = 0; G.p4 = 0; } else if (star === 4) G.p4 = 0;
      return this.gcPrize(star);
    },

    gcPrize(star) {
      const G = this.gc(), p = this.player, L = p.level || 1;
      const gear = (o) => { const it = this.generateItem(Object.assign({ ilvl: L, cls: p.classId }, o)); return { star, kind: 'gear', item: it, icon: it.icon || '🎁', name: it.name, sub: `${M.RARITIES.find(r => r.id === it.rarity).name}${it.power && POWERS()[it.power] ? ' · ✦ ' + POWERS()[it.power].name : ''}` }; };
      const cos = (id) => ({ star, kind: 'cos', id, icon: COS[id].icon, name: COS[id].name, sub: COS[id].kind === 'title' ? 'Title' : (COS[id].kind === 'aura' ? 'Hero aura' : 'Weapon trail dye') });
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      if (star === 5) {
        const fid = featured();
        const win = G.guar || Math.random() < 0.5;
        if (win && fid) {
          G.guar = false;
          const pr = gear({ ilvl: L + 1, rarity: Math.random() < 0.15 ? 'mythic' : 'legendary' });
          pr.item.power = fid; pr.sub = `${pr.item.rarity === 'mythic' ? 'Mythic' : 'Legendary'} · ✦ ${POWERS()[fid].name} (FEATURED)`;
          return pr;
        }
        G.guar = true;
        const r = Math.random();
        if (r < 0.35) return cos(pick(cosOf(5)));
        if (r < 0.5) return gear({ ilvl: L + 1, rarity: 'mythic' });
        return gear({ ilvl: L + 1, rarity: 'legendary' });
      }
      if (star === 4) {
        const r = Math.random();
        if (r < 0.5) return gear({ rarity: 'epic' });
        if (r < 0.92) return cos(pick(cosOf(4)));
        return { star, kind: 'charm', pts: 50, icon: '🍀', name: 'Grand Fortune Charm', sub: '+50% Fortune' };
      }
      const r = Math.random();
      if (r < 0.5) return gear({ rarity: 'rare', cls: Math.random() < 0.7 ? p.classId : undefined });
      if (r < 0.75) { const g = Math.round(40 + L * 30); return { star, kind: 'gold', gold: g, icon: '💰', name: `${g} Gold`, sub: 'Gold pouch' }; }
      if (r < 0.9) return { star, kind: 'potion', n: 2, icon: '🧪', name: '2 Potions', sub: 'Healing potions' };
      return { star, kind: 'charm', pts: 15, icon: '☘️', name: 'Fortune Charm', sub: '+15% Fortune' };
    },

    gcGrant(pr) {
      const G = this.gc(), p = this.player;
      if (pr.kind === 'gear') {
        const st = this.mmoState;
        if (st.bag.length < M.BAG_SIZE) { st.bag.push(pr.item); }
        else { this.spawnItemDrop(p.pos.clone(), pr.item, 0, null); pr.sub += ' (bag full: dropped at your feet)'; }
        if (pr.item.rarity === 'legendary' || pr.item.rarity === 'mythic') { const S = this.rwSess && this.rwSess(); if (S) S.legend++; }
      } else if (pr.kind === 'cos') {
        if (G.own.includes(pr.id)) { const n = pr.star === 5 ? 30 : 8; p.shards = (p.shards || 0) + n; pr.sub = `Duplicate → +${n} 💠`; pr.dup = true; }
        else { G.own.push(pr.id); pr.isNew = true; }
      } else if (pr.kind === 'gold') p.gold = (p.gold || 0) + pr.gold;
      else if (pr.kind === 'potion') { p.potions = (p.potions || 0) + pr.n; const pc = document.getElementById('potion-count'); if (pc) pc.textContent = p.potions; }
      else if (pr.kind === 'charm' && this.fortuneAdd) this.fortuneAdd(pr.pts);
      if (pr.star === 5) G.log.push(pr.name);
      if (G.log.length > 20) G.log.shift();
    },

    gcPull(kind) {
      const G = this.gc(), p = this.player;
      if (this._gcBusy) return;
      let n = 1;
      if (kind === 'bonus') { if (!G.bonusFree || G.bonusFree <= 0) return; G.bonusFree--; }
      else if (kind === 'free') { if (G.free === today()) return; G.free = today(); }
      else {
        n = kind === '10' ? 10 : 1;
        if (G.sigils >= n) G.sigils -= n;
        else { const cost = n === 1 ? COST1 : COST10; if ((p.shards || 0) < cost) return; p.shards -= cost; }
      }
      const res = [];
      for (let i = 0; i < n; i++) res.push(this.gcRollOne());
      if (n === 10 && !res.some(r => r.star >= 4)) { res[9] = this.gcPrize(4); }     // 10-pull always has a ★4+
      res.forEach(r => this.gcGrant(r));
      this.saveMMOState && this.saveMMOState();
      this.gcBadge();
      this.gcShow(res);
    },

    // ---- the show -----------------------------------------------------------------------------------------
    gcShow(res) {
      const S = document.getElementById('gacha-stage'); if (!S) return;
      this._gcBusy = true;
      this.audio?.prepareSfx?.('market');
      const best = Math.max(...res.map(r => r.star));
      S.style.setProperty('--gc', STAR_COL[best]);
      S.innerHTML = `<div class="flash"></div><img class="crystal crystal-img" src="${ICON_BASE}gacha_crystal.webp" alt=""/><div class="acts"><button class="ghost" data-skip>Skip ▸</button></div>`;
      S.classList.add('on');
      const cr = S.querySelector('.crystal'), fl = S.querySelector('.flash');
      const timers = [];
      const later = (ms, fn) => timers.push(setTimeout(fn, ms));
      const sfx = (k) => { try { if (k === 'chime' && this.audio && this.audio.playLootChime) this.audio.playLootChime(); if (k === 'big' && this.audio && this.audio.playSpell) this.audio.playSpell('ult'); } catch (e) { /* audio optional */ } };
      let revealed = false;
      const reveal = () => {
        if (revealed) return; revealed = true;
        timers.forEach(clearTimeout);
        S.innerHTML = `<div class="flash"></div><div class="cards ${res.length === 1 ? 'one' : ''}">${res.map((r) => `<div class="card s${r.star}" style="--sc:${STAR_COL[r.star]}"><div class="in"><div class="f">✦</div><div class="b">${r.isNew ? '<span class="new">NEW</span>' : ''}<div class="ic">${prizeImgHtml(this, r)}</div><div class="st">${'★'.repeat(r.star)}</div><div class="nm">${esc(r.name)}</div><div class="sub">${esc(r.sub || '')}</div></div></div></div>`).join('')}</div><div class="acts"><button class="ghost" data-again>${'Pull again'}</button><button data-done>Collect</button></div>`;
        const cards = [...S.querySelectorAll('.card')];
        const fl2 = S.querySelector('.flash');
        let t = 0;
        cards.forEach((c, i) => {
          const r = res[i];
          t += r.star === 5 ? 650 : (r.star === 4 ? 260 : 150);
          setTimeout(() => {
            c.classList.add('flip');
            // A queued card flip can outlive Collect or a second pull.
            if (r.star >= 4 && S.contains(c) && S.classList.contains('on')) {
              const top = r.star === 5;
              if (!this.audio?.playFeedback?.('p6_prize', top ? .36 : .22, top ? 1 : 1.24)) {
                sfx('chime');
                if (top) sfx('big');
              }
            }
            if (r.star === 5) { fl2.style.setProperty('--gc', STAR_COL[5]); fl2.classList.remove('go'); void fl2.offsetWidth; fl2.classList.add('go'); }
          }, t);
        });
        S.querySelector('[data-done]').onclick = () => this.gcClose();
        S.querySelector('[data-again]').onclick = () => { this.gcClose(); this.gcRender(); };
      };
      S.querySelector('[data-skip]').onclick = reveal;
      sfx('chime');
      later(700, () => cr.classList.add('shake'));
      later(best === 5 ? 2100 : 1400, () => { cr.classList.remove('shake'); cr.classList.add('crack'); fl.classList.add('go');
        if (S.contains(cr) && S.classList.contains('on') && !this.audio?.playFeedback?.('p6_crack', .32, best === 5 ? .90 : 1))
          sfx(best === 5 ? 'big' : 'chime');
      });
      later(best === 5 ? 2500 : 1750, reveal);
    },

    gcClose() {
      const S = document.getElementById('gacha-stage');
      if (S) { S.classList.remove('on'); S.innerHTML = ''; }
      this._gcBusy = false;
      if (document.getElementById('inventory-modal')?.classList.contains('active')) this.renderInventoryModal();
      this.gcRender();
    },

    // ---- cosmetics ------------------------------------------------------------------------------------------
    gcEquip(id) {
      const G = this.gc(), c = COS[id]; if (!c || !G.own.includes(id)) return;
      if (this._cosPreview) delete this._cosPreview[c.kind];
      const def = (c.kind === 'cape' || c.kind === 'wing' || c.kind === 'crown') ? 'auto' : '';
      G[c.kind] = G[c.kind] === id ? def : id;
      if (c.kind === 'cape' && G.cape === id) { G.wing = 'none'; if (this._cosPreview) delete this._cosPreview.wing; }
      if (c.kind === 'wing' && G.wing === id) { G.cape = 'none'; if (this._cosPreview) delete this._cosPreview.cape; }
      this.saveMMOState && this.saveMMOState();
      this.gcRender();
      this.broadcastPlayerState && this.broadcastPlayerState(false);
    },

    cosOf(ent) {
      if (ent === this.player) {
        const G = this.mmoState && this.mmoState.gacha;
        const P = this._cosPreview;
        if (!G && !P) return null;
        return {
          tr: (G && G.trail) || '',
          au: (G && G.aura) || '',
          ti: (G && G.title) || '',
          wg: (P && P.wing) ? P.wing : ((G && G.wing) || 'auto'),
          cr: (P && P.crown) ? P.crown : ((G && G.crown) || 'auto'),
          cp: (P && P.cape) ? P.cape : ((G && G.cape) || 'auto')
        };
      }
      return ent._cosNet || null;
    },

    updateWeaponTrails() {
      if (orig.updateWeaponTrails) orig.updateWeaponTrails.apply(this, arguments);
      if (!this._trails) return;
      for (let i = 0; i < this._trails.length; i++) {
        const tr = this._trails[i], ent = tr.owner;
        if (!ent || (ent._elemCast && ent._elemCast.el)) continue;
        const C = this.cosOf(ent); const c = C && COS[C.tr];
        if (!c) continue;
        if (c.col < 0) _c.setHSL((performance.now() / 1600) % 1, 0.9, 0.62); else _c.setHex(c.col);
        tr.uniforms.uColor.value.copy(_c);
        if (tr.uniforms.uAlpha) tr.uniforms.uAlpha.value = Math.max(tr.uniforms.uAlpha.value || 1, (c.star >= 5 || c.earned) ? 1.6 : 1.3);
      }
    },

    gcAuraTick(ent, dt, t) {
      const C = this.cosOf(ent); const A = C && COS[C.au];
      if (!A || !ent.meshRoot || !ent.meshRoot.visible || ent.dead || !this.vfxSparks) return;
      ent._gcAura = (ent._gcAura || 0) - dt;
      if (ent._gcAura > 0) return;
      ent._gcAura = (A.star >= 5 || A.earned) ? 0.30 : 0.42;
      const p = ent.pos, y = p.y || 0;
      if (A.at === 'orbit') { const a = t * 1.8 + Math.random() * 6.28; _v.set(p.x + Math.cos(a) * (0.6 + Math.random() * 0.45), y + 0.45 + Math.random() * 1.3, p.z + Math.sin(a) * (0.6 + Math.random() * 0.45)); }
      else if (A.at === 'above') _v.set(p.x + (Math.random() - 0.5) * 1.5, y + 2.3 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 1.5);
      else if (A.at === 'feet') _v.set(p.x + (Math.random() - 0.5) * 0.9, y + 0.1, p.z + (Math.random() - 0.5) * 0.9);
      else _v.set(p.x + (Math.random() - 0.5) * 0.65, y + 0.5 + Math.random() * 1.1, p.z + (Math.random() - 0.5) * 0.65);
      this.vfxSparks(_v, (A.star >= 5 || A.earned) ? 2 : 1, { cols: A.c, speed: A.sp, life: A.life, grav: A.grav, width: 0.032 });
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this.isInWorld || !this.player || !this.mmoState) return;
      if (!this._retroTrophyDone) { this._retroTrophyDone = true; this.syncRetroBossTrophies(); }
      if (this._qaTrophyParam === undefined) this._qaTrophyParam = new URLSearchParams(location.search).get('qaTrophy') || '';
      if (this._qaTrophyParam && !this._qaTrophyDone && this.player && this.player.pos) {
        this._qaTrophyDone = true;
        const presets = {
          ignaroth: { wing: 'wg_ignaroth', crown: 'cr_malakor', cape: 'none', trail: 'tr_solar' },
          hywirl:   { wing: 'wg_hywirl',   crown: 'cr_frostmaw', cape: 'none', trail: 'tr_frost' },
          mycelord: { cape: 'cp_mycelord', crown: 'cr_malakor', wing: 'none', trail: 'tr_frost' },
          gronk:    { cape: 'cp_gronk',    crown: 'cr_frostmaw', wing: 'none', trail: 'tr_abyss' },
          malakor:  { crown: 'cr_malakor', wing: 'none', cape: 'none', trail: 'tr_solar' }
        };
        const pr = presets[this._qaTrophyParam];
        if (pr) {
          this._cosPreview = { wing: pr.wing || 'none', crown: pr.crown || 'none', cape: pr.cape || 'none' };
          const G = this.gc();
          if (G && pr.trail) G.trail = pr.trail;
          if (!new URLSearchParams(location.search).get('qaMount')) {
            if (this.mmoState) this.mmoState.opening = { stage: 99, kills: 6, done: true };
            if (this._op) { this._op.done = true; this._op = null; }
            ['cr-op-banner', 'cr-op-talk', 'cr-op-hints'].forEach((id) => {
              const el = document.getElementById(id); if (el) el.style.display = 'none';
            });
            this.player.pos.set(0, 0, 12.0);
            this.player.yaw = 0.42;
            this.cameraYaw = 0.42 + Math.PI * 0.86;
            this.cameraPitch = 0.50;
            this.cameraZoom = 6.8;
          }
          if (new URLSearchParams(location.search).get('qaWardrobe') === '1') {
            this._gcTab = 'coll';
            setTimeout(() => {
              this.openGacha();
              this._cosPreview = { wing: pr.wing || 'none', crown: pr.crown || 'none', cape: pr.cape || 'none' };
              this.gcRender();
            }, 600);
          }
        }
      }
      this.gcQuickBtn();
      const t = performance.now() / 1000;
      try {
        this.gcAuraTick(this.player, dt, t);
        if (this.remotePeers) { const p0 = this.player.pos; this.remotePeers.forEach(pe => { if (pe && pe.pos && pe.pos.distanceToSquared(p0) < 1600) this.gcAuraTick(pe, dt, t); }); }
      } catch (e) { if (!this._gcErr) { this._gcErr = 1; console.warn('[gacha]', e); } }
      // own title under the name
      const id = document.getElementById('ui-ident');
      if (id) {
        let el = id.querySelector('.ttl');
        const G = this.mmoState.gacha, ti = G && COS[G.title] ? COS[G.title].name : '';
        if (!el && ti) { el = document.createElement('div'); el.className = 'ttl'; const sub = id.querySelector('.sub'); if (sub) sub.after(el); else id.appendChild(el); }
        if (el && el._t !== ti) { el._t = ti; el.textContent = ti ? `« ${ti} »` : ''; }
      }
      this._gcBadgeT = (this._gcBadgeT || 0) - dt;
      if (this._gcBadgeT <= 0) { this._gcBadgeT = 5; this.gcBadge(); }
    },

    // ---- co-op ---------------------------------------------------------------------------------------------
    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments);
      const G = this.mmoState && this.mmoState.gacha;
      if (p && G) p.cos = { tr: G.trail || '', au: G.aura || '', ti: G.title || '', wg: G.wing || 'auto', cr: G.crown || 'auto', cp: G.cape || 'auto' };
      return p;
    },

    handleRemotePlayerState(p, fromPresence) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      if (p && p.id && this.remotePeers && p.cos !== undefined) {
        const peer = this.remotePeers.get(p.id);
        if (peer) {
          peer._cosNet = p.cos;
          const ti = p.cos && COS[p.cos.ti] ? COS[p.cos.ti].name : '';
          const key = `${peer.name}|${ti}`;
          if (peer.nameplateSprite && peer._cosKey !== key && this.drawPeerNameplateCanvas) {
            peer._cosKey = key;
            this.drawPeerNameplateCanvas(peer.nameplateSprite, ti ? `${peer.name} «${ti}»` : peer.name);
          }
        }
      }
      return r;
    }
  });

  window.CR_GACHA = { COS, featured, RATE5, HARD5 };
})();
