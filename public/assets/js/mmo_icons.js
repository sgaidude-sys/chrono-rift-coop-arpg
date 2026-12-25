/* =============================================================================
 * Chrono-Rift — stylized anime fantasy icon engine
 *
 *  Replaces raw emoji pictographs across DOM and Canvas with cohesive painted
 *  anime fantasy WebP icons (and shaded vector fallbacks for UI glyphs):
 *   • DOM: watched text nodes with pictographs become <span class="cri"><img></span>
 *     with the original character preserved inside a visually hidden .cri-d span
 *     so code reading textContent sees the exact same string.
 *   • Canvas: fillText/strokeText (minimap markers, world map bosses, nameplates)
 *     draws circular-clipped painted WebP icons for lone pictographs.
 *   • Exposes CR_ICONS.url(key), CR_ICONS.imgHtml(key, cls, alt) for direct UI use.
 * ============================================================================= */
(function () {
  'use strict';
  if (window.CR_ICONS) return;

  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const VER = { gear_legs: 2, crest_arcanist: 2, skill_arcanist_1: 2 };
  const iconUrl = (file) => ICON_BASE + file + (VER[file] ? '.webp?v=' + VER[file] : '.webp');

  // Painted WebP icon files in assets/icons/<file>.webp
  const IMG_FILES = {
    coin: 'ui_coin',
    bag: 'gear_pack',
    portal: 'ui_portal',
    gem: 'ui_sigil',
    shard: 'ui_shard',
    swords: 'gear_sword',
    scroll: 'ui_scroll',
    forge: 'ui_forge',
    hammer: 'gear_hammer',
    sparkle: 'skill_ult',
    book: 'gear_tome',
    castle: 'crest_vanguard',
    shield: 'gear_shield',
    skull: 'ui_skull',
    fire: 'skill_berserker_2',
    sun: 'skill_vanguard_4',
    moon: 'gear_scythe',
    staff: 'gear_staff',
    backpack: 'gear_pack',
    box: 'gear_chest_loot',
    trophy: 'ui_trophy',
    medal: 'ui_trophy',
    bolt: 'skill_arcanist_3',
    dagger: 'gear_dagger',
    gift: 'gear_chest_loot',
    wind: 'skill_dodge',
    bow: 'gear_bow',
    people: 'crest_vanguard',
    wing: 'ui_wings', potion: 'ui_potion', compass: 'ui_compass', lock: 'ui_lock',
    z_meadows: 'zone_meadows', z_whisperwood: 'zone_whisperwood', z_catacombs: 'zone_catacombs', z_badlands: 'zone_badlands',
    z_frostpeak: 'zone_frostpeak', z_breach: 'zone_breach', z_infernal: 'zone_infernal', z_citadel: 'zone_citadel',
    stars: 'skill_ult',
    axe: 'gear_axe',
    ring: 'gear_ring',
    crown: 'ui_crown',
    orb: 'ui_sigil',
    hourglass: 'skill_arcanist_4',
    comet: 'skill_ult',
    drop: 'skill_berserker_4',
    helmet: 'gear_head',
    gloves: 'gear_hands',
    legs: 'gear_legs',
    boot: 'gear_feet',
    amulet: 'gear_neck',
    trident: 'gear_spear',
    fist: 'gear_chest',
    dot_purple: 'ui_sigil',
    dot_orange: 'ui_crown',
    rune: 'ui_sigil'
  };

  // Shaded anime-gold & obsidian vector fallbacks for functional glyphs & secondary symbols
  const O = '#161108';
  const F = (d, c, extra) => `<path d="${d}" fill="${c}" stroke="${O}" stroke-width="1.5" stroke-linejoin="round"/>` + (extra || '');
  const L = (d, c, w) => `<path d="${d}" fill="none" stroke="${O}" stroke-width="${(w || 2.2) + 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w || 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const C = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="${O}" stroke-width="1.5"/>`;
  const HL = (d) => `<path d="${d}" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.2" stroke-linecap="round"/>`;
  const GOLD = '#e8c468', SILVER = '#dfe6f0', PARCH = '#ecd9a8', BLUE = '#4a8fe0',
    GREEN = '#4be08a', RED = '#ff5a4f', ORANGE = '#ff9a3c', BROWN = '#b5793a';

  const ICONS = {
    potion: `<defs><radialGradient id="crp" cx="40%" cy="65%" r="60%"><stop offset="0%" stop-color="#ff8a7a"/><stop offset="55%" stop-color="#d62848"/><stop offset="100%" stop-color="#6b0d24"/></radialGradient></defs>` +
      F('M9.5 2.5h5v2l-1 .8v2.5l5.2 8.2a3.3 3.3 0 0 1-2.8 5H8.1a3.3 3.3 0 0 1-2.8-5l5.2-8.2V5.3l-1-.8z', 'rgba(210,235,255,.28)') +
      F('M7 14.5h10l1.4 2.2a2.2 2.2 0 0 1-1.9 3.3h-9a2.2 2.2 0 0 1-1.9-3.3z', 'url(#crp)') +
      F('M9 2.5h6v2.2H9z', GOLD) + L('M9.5 7.5h5', GOLD, 1.4) + HL('M8.2 14.8l1.6-3.2'),
    check: C(12, 12, 9, '#2fb36a') + L('M7.5 12.5l3 3 6-6.5', '#fff', 2.4),
    cross: C(12, 12, 9, '#d9443b') + L('M8.5 8.5l7 7M15.5 8.5l-7 7', '#fff', 2.4),
    tag: F('M3 12V4h8l10 10-8 8z', GOLD) + C(7.5, 8, 1.6, '#5a4010'),
    film: F('M3 9h18v11H3z', '#2a2d3a') + F('M3 5l17-2 .6 4L3.6 9z', GOLD) + L('M7 4.7l2 3.6M12 4.1l2 3.6M17 3.5l2 3.6', '#1b1206', 1.4),
    map: F('M3 6l6-2.5 6 2.5 6-2.5v14.5L15 20.5 9 18l-6 2.5z', PARCH) + L('M9 3.5V18M15 6v14.5', '#a8874f', 1.2) + L('M5.5 13l2.5-2 3 2 2.5-2.5', RED, 1.4),
    compass: C(12, 12, 9, PARCH) + F('M12 5l2 7-2 7-2-7z', RED) + C(12, 12, 1.4, O),
    alert: F('M12 2.5l10 18H2z', ORANGE) + L('M12 9v5.5', O, 2.2) + C(12, 17.5, 1.1, O),
    target: C(12, 12, 9.5, '#f5f2eb') + C(12, 12, 6.5, RED) + C(12, 12, 3.5, '#f5f2eb') + C(12, 12, 1.4, RED),
    globe: C(12, 12, 9, '#4aa8d8') + L('M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', '#d6f0ff', 1.2),
    sound: F('M3 9h4l5-4v14l-5-4H3z', SILVER) + L('M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12', SILVER, 1.8),
    mute: F('M3 9h4l5-4v14l-5-4H3z', SILVER) + L('M15.5 9.5l5 5M20.5 9.5l-5 5', RED, 2),
    leaf: F('M4 20C4 10 10 4 20 4c0 10-6 16-16 16z', '#5ccf6a') + L('M4 20L14 10', '#2f7a3a', 1.4),
    snow: L('M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4l2.5 2 2.5-2M9.5 20l2.5-2 2.5 2', '#bfe6ff', 1.8),
    link: L('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', SILVER, 2),
    dice: F('M4 4h16v16H4z', '#f4f0e6') + C(8, 8, 1.4, O) + C(16, 8, 1.4, O) + C(12, 12, 1.4, O) + C(8, 16, 1.4, O) + C(16, 16, 1.4, O),
    heart: F('M12 20.5S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11.5-9 11.5z', GREEN),
    flower: C(12, 6.5, 3.5, '#ff8ac6') + C(17.2, 10.5, 3.5, '#ff8ac6') + C(15.3, 16.5, 3.5, '#ff8ac6') + C(8.7, 16.5, 3.5, '#ff8ac6') + C(6.8, 10.5, 3.5, '#ff8ac6') + C(12, 12, 2.6, '#ffd34d'),
    rainbow: L('M3 18a9 9 0 0 1 18 0', RED, 2) + L('M6 18a6 6 0 0 1 12 0', '#ffd34d', 2) + L('M9 18a3 3 0 0 1 6 0', BLUE, 2),
    bat: F('M12 9l1.5-3 .5 3c3-2 6.5-2 8 1-2 0-3 1-3.5 3-1.5-1.5-3.5-1-5 1.5L12 16l-1.5-1.5C9 12 7 11.5 5.5 13 5 11 4 10 2 10c1.5-3 5-3 8-1l.5-3z', '#5c4678'),
    eye: F('M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z', '#f4f0e6') + C(12, 12, 3.5, '#4aa8d8') + C(12, 12, 1.5, O),
    chat: F('M3 5h18v11H9l-5 4v-4H3z', SILVER) + L('M7 9h10M7 12.5h6', '#6a7380', 1.4),
    question: C(12, 12, 9, BLUE) + L('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7', '#fff', 2) + C(12, 17, 1.1, '#fff'),
    bang: C(12, 12, 9, ORANGE) + L('M12 7v6', '#fff', 2.4) + C(12, 16.5, 1.3, '#fff'),
    lock: L('M8 11V8a4 4 0 0 1 8 0v3', SILVER, 2) + F('M5 11h14v10H5z', GOLD) + C(12, 15.5, 1.5, O),
    dot_green: C(12, 12, 6.5, '#3fd46e'),
    dot_white: C(12, 12, 6.5, '#f0f0f0'),
    coin: C(12, 12, 8.5, GOLD), bag: C(12, 12, 8, BROWN), portal: C(12, 12, 8.5, '#7a4fff'), gem: C(12, 12, 8, '#b266ff'),
    shard: C(12, 12, 8, '#5fd3ff'), swords: C(12, 12, 8, SILVER), scroll: C(12, 12, 8, PARCH), forge: C(12, 12, 8, ORANGE),
    hammer: C(12, 12, 8, SILVER), sparkle: C(12, 12, 8, GOLD), book: C(12, 12, 8, '#8f5fd6'), castle: C(12, 12, 8, GOLD),
    shield: C(12, 12, 8, GOLD), skull: C(12, 12, 8, '#eee6d6'), fire: C(12, 12, 8, ORANGE), sun: C(12, 12, 8, GOLD),
    moon: C(12, 12, 8, '#b266ff'), staff: C(12, 12, 8, '#b266ff'), backpack: C(12, 12, 8, BROWN), box: C(12, 12, 8, GOLD), trophy: C(12, 12, 8, GOLD),
    medal: C(12, 12, 8, GOLD), bolt: C(12, 12, 8, '#7fe3ff'), dagger: C(12, 12, 8, GREEN), gift: C(12, 12, 8, GOLD),
    wind: C(12, 12, 8, '#7fe3ff'), bow: C(12, 12, 8, GOLD), people: C(12, 12, 8, BLUE), wing: C(12, 12, 8, GOLD),
    stars: C(12, 12, 8, '#7fe3ff'), axe: C(12, 12, 8, RED), ring: C(12, 12, 8, GOLD), crown: C(12, 12, 8, GOLD),
    orb: C(12, 12, 8, '#9a6bff'), hourglass: C(12, 12, 8, GOLD), comet: C(12, 12, 8, '#9fd7ff'), drop: C(12, 12, 8, RED),
    helmet: C(12, 12, 8, SILVER), gloves: C(12, 12, 8, SILVER), legs: C(12, 12, 8, SILVER), boot: C(12, 12, 8, SILVER),
    amulet: C(12, 12, 8, '#b266ff'), trident: C(12, 12, 8, GOLD), fist: C(12, 12, 8, SILVER),
    dot_purple: C(12, 12, 6.5, '#a66bff'), dot_orange: C(12, 12, 6.5, '#ff9a3a'), rune: C(12, 12, 8, GOLD)
  };

  // At HUD scale a silhouette survives where a miniature painting loses detail.
  // Share these paths between the DOM sprite and map canvases. Equipment and
  // ability art still use the full-size inventory illustrations.
  const ink = (d, color='#f3d59a') => '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  const lineArt = {
    pin: ink('M12 22C9 18 4 13 4 9a8 8 0 1 1 16 0c0 4-5 9-8 13Z') + F('M12 5l3 4-3 4-3-4Z',GOLD),
    anchor: ink('M12 7v14M7 10h10M3 14q2 6 9 7 7-1 9-7M3 18v-4l3 1m15 3v-4l-3 1M9.5 4.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0'),
    signal: ink('M5 5q-6 7 0 14M19 5q6 7 0 14M8 8q-3 4 0 8M16 8q3 4 0 8') + F('M12 8l2 4-2 4-2-4Z',GOLD),
    horse: ink('M5 21h15c-2-4 1-9-3-14l-4-5-1 4-4 1-6 8 3 2 5-3 3-1c-1 4-6 3-8 8ZM9 10h1M17 7l4 2-2 1 3 4'),
    scroll: ink('M7 3h12a3 3 0 0 1 3 3v2h-5M7 3a3 3 0 0 1 3 3v12a3 3 0 1 1-6 0v-2h6M7 21h10a3 3 0 0 0 3-3V8M7 3a3 3 0 0 0-3 3v1h6M13 11h4M13 15h3'),
    book: ink('M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M6 9l3 1m6 0 3-1'),
    skull: ink('M8 21v-4l-4-2V9a8 7 0 0 1 16 0v6l-4 2v4ZM12 18v3M7.5 10l2 1-1 1.5ZM16.5 10l-2 1 1 1.5Z','#ffd3bf'),
    castle: ink('M3 21V7h3v3h3V4l3-2 3 2v6h3V7h3v14Zm7 0v-5a2 2 0 1 1 4 0v5'),
    swords: ink('M3 2l4 1 12 13-3 3L3 6ZM15 20l5-5m-2 3 4 4M14 8l5-5 3-1-1 4-5 5M9 14l-4 4m-2-3 6 6m-3-3-4 4'),
    shield: ink('M12 2l9 4v5q0 6-9 11-9-5-9-11V6Z')+F('M12 6l3 5-3 6-3-6Z',GOLD),
    portal: ink('M19 19a8 10 0 1 0-14 0M9 18c-6-11 10-15 8-5-1 5-6 4-5 0M4 21h16','#c8afff'),
    sparkle: ink('M11 2l2.5 7L21 12l-7.5 3L11 22l-3-7-6-3 6-3ZM19 2v5m-2.5-2.5h5'),
    people: ink('M3 20v-2a6 5 0 0 1 12 0v2M5.5 7.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0M16 5a3 3 0 0 1 0 6m1 3q5 1 4 6'),
    globe: ink('M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm0 0h18M12 3q-8 9 0 18 8-9 0-18Z'),
    target: ink('M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 1v6m0 10v6M1 12h6m10 0h6','#ffd3bf')+C(12,12,2,RED),
    trophy: ink('M6 3h12v5q0 8-6 8T6 8ZM6 6H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 0h10'),
    gift: ink('M3 10h18v11H3ZM2 7h20v4H2ZM12 7C3 8 4-3 12 7c8-10 9 1 0 0v14'),
    coin: ink('M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Z')+F('M12 5l5 7-5 7-5-7Z',GOLD),
    rune: ink('M12 2l9 10-9 10-9-10Z')+C(12,12,2.8,GOLD)
  };
  for (const [key,path] of Object.entries(lineArt)) {
    ICONS[key]=path;
    delete IMG_FILES[key];
  }

  // emoji -> icon name (variation selectors stripped before lookup)
  const MAP = {
    '📍':'pin','📡':'signal','🌍':'globe','⚓':'anchor','🐎':'horse','🌑':'moon','🌕':'moon',
    '🌋':'z_infernal','⚰':'z_catacombs','🏔':'z_frostpeak','🕰':'z_citadel','🔩':'forge','⭐':'sparkle','💥':'fire','🧥':'shield','🕊':'wing','🪶':'wing','🍄':'leaf',
    '⚜':'crown','😈':'skull','🧊':'snow','🔶':'rune','🟧':'dot_orange','💛':'heart','😀':'chat',
    '🥇':'medal','🥈':'medal','🥉':'medal','🏁':'pin','🌿':'leaf','⏫':'comet','🐜':'skull',
    '🪙': 'coin', '💰': 'bag', '🌀': 'portal', '🌌': 'stars', '🛸': 'z_breach', '🕳': 'portal',
    '💠': 'shard', '💎': 'gem',
    '⚔': 'swords', '📜': 'scroll', '⚒': 'forge', '🔨': 'hammer', '✨': 'sparkle', '🌟': 'sparkle', '💫': 'sparkle', '🎉': 'sparkle',
    '🌠': 'comet', '☄': 'comet', '📖': 'book', '📕': 'book', '🎓': 'book', '🏰': 'castle', '🛡': 'shield', '⛑': 'helmet',
    '☠': 'skull', '💀': 'skull', '🦎': 'skull',
    '🔥': 'fire', '☀': 'sun', '🌅': 'sun', '🏜': 'z_badlands', '🌙': 'moon', '🪄': 'staff',
    '🎒': 'backpack', '📦': 'box', '🏆': 'trophy', '🏅': 'medal', '🧪': 'potion',
    '✅': 'check', '❌': 'cross', '⚡': 'bolt', '🗡': 'dagger', '🦷': 'dagger', '🎁': 'gift',
    '💨': 'wind', '🌪': 'wind', '🏹': 'bow', '👥': 'people', '🤝': 'people', '👋': 'people',
    '🏷': 'tag', '🐉': 'wing', '🪽': 'wing', '🎬': 'film', '🪓': 'axe', '🗺': 'map', '🧭': 'compass',
    '🥋': 'fist', '💍': 'ring', '📿': 'amulet', '👑': 'crown', '❗': 'bang', '⚠': 'alert', '❓': 'question',
    '🎯': 'target', '🌐': 'globe', '🔊': 'sound', '🔇': 'mute', '🔮': 'orb',
    '🍃': 'leaf', '🌾': 'z_meadows', '🍀': 'leaf', '☘': 'leaf', '🌲': 'z_whisperwood', '🧘': 'sparkle',
    '⏳': 'hourglass', '⌛': 'hourglass',
    '❄': 'snow', '🌨': 'snow', '🔗': 'link', '🎲': 'dice', '💚': 'heart', '🩸': 'drop', '🤖': 'helmet',
    '🟢': 'dot_green', '🟣': 'dot_purple', '🟠': 'dot_orange', '⚪': 'dot_white',
    '🧤': 'gloves', '👖': 'legs', '🥾': 'boot', '🦵': 'legs',
    '🌸': 'flower', '🌺': 'flower', '🌈': 'rainbow', '🦇': 'bat', '👁': 'eye', '💬': 'chat',
    '🔱': 'trident', '🔒': 'lock', '😊': 'sparkle', '🪑': 'rune'
  };

  // typographic symbols the UI uses deliberately: never replaced
  const KEEP = new Set(['★', '☆', '✦', '✧', '✓', '✔', '✕', '✖', '☰', '⛶', '↻', '↺', '➤', '➶', '⏭', '▲', '▼', '◆', '◇', '•', '♛', '☾', '©', '®', '™', '↔', '⇄', '→', '←', '↑', '↓', '⏸', '▶', '◀', '‼', '⌨']);
  let PICT;
  try { PICT = new RegExp('(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator})\\uFE0F?(?:\\u200D\\p{Extended_Pictographic}\\uFE0F?)*', 'gu'); }
  catch (e) { PICT = /[☀-➿\uD83C-\uD83E][\uDC00-\uDFFF]?️?/g; }
  const base = (e) => e.replace(/[️‍].*$/u, '');
  const isPict = (e) => !KEEP.has(base(e));
  const nameOf = (e) => MAP[base(e)] || 'rune';
  const hasPict = (s) => { if (!s || typeof s !== 'string') return false; PICT.lastIndex = 0; let m; while ((m = PICT.exec(s))) { if (isPict(m[0])) { PICT.lastIndex = 0; return true; } } return false; };
  const strip = (s) => s.replace(PICT, (m) => (isPict(m) ? '' : m)).replace(/ {2,}/g, ' ');

  // ---- sprite + CSS ------------------------------------------------------------------------------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function installSprite() {
    if (document.getElementById('cr-icon-sprite')) return;
    const sp = document.createElementNS(SVGNS, 'svg');
    sp.id = 'cr-icon-sprite'; sp.setAttribute('aria-hidden', 'true');
    sp.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    sp.innerHTML = Object.keys(ICONS).map((k) => `<symbol id="cri-${k}" viewBox="0 0 24 24">${ICONS[k]}</symbol>`).join('');
    document.body.insertBefore(sp, document.body.firstChild);
    const st = document.createElement('style'); st.id = 'cr-icon-css';
    st.textContent =
      'svg.cri{width:1.15em;height:1.15em;vertical-align:-0.2em;display:inline-block;flex:none;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}' +
      'span.cri{position:relative;width:1.35em;height:1.35em;padding:0!important;vertical-align:-0.26em;display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:4px;overflow:hidden;border:1px solid rgba(212,175,55,.28);background:#0b0e17;box-shadow:0 1px 3px rgba(0,0,0,.6)}' +
      'span.cri img{width:100%;height:100%;object-fit:cover;display:block}' +
      'span.cri .cri-d{position:absolute!important;width:0!important;height:0!important;padding:0!important;margin:0!important;border:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;font-size:0!important}';
    document.head.appendChild(st);
  }

  function iconEl(e) {
    const nm = nameOf(e);
    const file = IMG_FILES[nm];
    if (file) {
      const sp = document.createElement('span');
      sp.className = 'cri cri-' + nm;
      sp.setAttribute('aria-hidden', 'true');
      const im = document.createElement('img');
      im.src = iconUrl(file);
      im.alt = '';
      im.decoding = 'async';
      const d = document.createElement('span');
      d.className = 'cri-d';
      d.textContent = e;
      sp.appendChild(im);
      sp.appendChild(d);
      return sp;
    }
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'cri cri-' + nm); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const d = document.createElementNS(SVGNS, 'desc'); d.textContent = e; s.appendChild(d);
    const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#cri-' + nm); s.appendChild(u);
    return s;
  }

  // ---- DOM ---------------------------------------------------------------------------------------
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT', 'CANVAS', 'TITLE']);
  function fixText(node) {
    const t = node.nodeValue;
    if (!hasPict(t)) return;
    const p = node.parentNode; if (!p || p.nodeType !== 1) return;
    if (SKIP_TAGS.has(p.tagName) || p.closest('svg,.cri') || p.isContentEditable) return;
    if (p.tagName === 'OPTION' || p.tagName === 'SELECT') { node.nodeValue = strip(t); return; }
    const frag = document.createDocumentFragment();
    let last = 0; PICT.lastIndex = 0; let m;
    while ((m = PICT.exec(t))) {
      if (!isPict(m[0])) continue;
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      frag.appendChild(iconEl(m[0]));
      last = m.index + m[0].length;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    p.replaceChild(frag, node);
  }
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  function fixAttrs(el) { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && hasPict(v)) el.setAttribute(a, strip(v).trim()); } }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 || SKIP_TAGS.has(root.tagName) || root.tagName === 'svg' || (root.classList && root.classList.contains('cri'))) return;
    fixAttrs(root);
    if (!hasPict(root.textContent) && !(root.querySelector && root.querySelector('[title],[placeholder],[aria-label]'))) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.nodeType === 1 && (SKIP_TAGS.has(n.tagName) || n.tagName === 'svg' || (n.classList && n.classList.contains('cri'))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    const texts = [];
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { if (n.nodeType === 3) { if (hasPict(n.nodeValue)) texts.push(n); } else fixAttrs(n); }
    texts.forEach(fixText);
  }
  let queue = new Set(), scheduled = false;
  function flush() { scheduled = false; const q = queue; queue = new Set(); q.forEach((n) => { if (n.isConnected) walk(n); }); }
  function schedule(n) { queue.add(n); if (!scheduled) { scheduled = true; (window.queueMicrotask || setTimeout)(flush); } }
  function start() {
    installSprite();
    walk(document.body);
    new MutationObserver((list) => {
      for (const r of list) {
        if (r.type === 'characterData') {
          const p = r.target.parentNode;
          if (p && p.closest && p.closest('.cri')) continue;
          if (hasPict(r.target.nodeValue)) schedule(r.target);
        }
        else if (r.type === 'attributes') { if (hasPict(r.target.getAttribute(r.attributeName))) fixAttrs(r.target); }
        else r.addedNodes.forEach((n) => {
          if (n.nodeType === 3) {
            if (hasPict(n.nodeValue) && !(n.parentNode && n.parentNode.closest && n.parentNode.closest('.cri'))) schedule(n);
          } else if (n.nodeType === 1 && n.tagName !== 'svg' && !(n.classList && n.classList.contains('cri'))) {
            schedule(n);
          }
        });
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  // ---- canvas ------------------------------------------------------------------------------------
  const imgs = {};
  function iconImg(name) {
    if (imgs[name]) return imgs[name];
    const im = new Image();
    const file = IMG_FILES[name];
    if (file) {
      im._isWebp = true;
      im.src = iconUrl(file);
    } else {
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="${SVGNS}" viewBox="-1 -1 26 26" width="64" height="64">${ICONS[name] || ICONS.rune}</svg>`);
    }
    imgs[name] = im; return im;
  }
  Object.keys(ICONS).forEach(iconImg);
  const CP = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (CP && CP.fillText) {
    const fill0 = CP.fillText, stroke0 = CP.strokeText, measure0 = CP.measureText;
    const lone = (s) => { const t = s.trim(); PICT.lastIndex = 0; const m = PICT.exec(t); return m && m.index === 0 && m[0].length === t.length && isPict(m[0]) ? m[0] : null; };
    CP.fillText = function (text, x, y, maxW) {
      if (typeof text === 'string' && hasPict(text)) {
        const e = lone(text);
        if (e) {
          const im = iconImg(nameOf(e));
          if (im.complete && im.naturalWidth) {
            const px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(this.font) || [0, 12])[1]) * 1.25;
            const al = this.textAlign, bl = this.textBaseline;
            const dx = (al === 'center') ? x - px / 2 : ((al === 'right' || al === 'end') ? x - px : x);
            const dy = (bl === 'middle') ? y - px / 2 : ((bl === 'top' || bl === 'hanging') ? y : y - px * 0.85);
            if (im._isWebp) {
              this.save();
              this.beginPath();
              this.arc(dx + px / 2, dy + px / 2, px / 2, 0, Math.PI * 2);
              this.clip();
              this.drawImage(im, dx, dy, px, px);
              this.restore();
            } else {
              this.drawImage(im, dx, dy, px, px);
            }
          }
          return;
        }
        text = strip(text);
      }
      return maxW === undefined ? fill0.call(this, text, x, y) : fill0.call(this, text, x, y, maxW);
    };
    CP.strokeText = function (text, x, y, maxW) {
      if (typeof text === 'string' && hasPict(text)) { if (lone(text)) return; text = strip(text); }
      return maxW === undefined ? stroke0.call(this, text, x, y) : stroke0.call(this, text, x, y, maxW);
    };
    CP.measureText = function (text) {
      if (typeof text === 'string' && hasPict(text)) { const e = lone(text); text = e ? 'MM' : strip(text); }
      return measure0.call(this, text);
    };
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  window.CR_ICONS = {
    base: ICON_BASE,
    IMG_FILES,
    ICONS,
    MAP,
    strip,
    hasPict,
    url: (file) => iconUrl(file),
    imgHtml: (file, cls, alt) => `<img${cls ? ` class="${esc(cls)}"` : ''} src="${iconUrl(esc(file))}" alt="${esc(alt || '')}" decoding="async"/>`,
    html: (e) => {
      const nm = nameOf(e);
      const file = IMG_FILES[nm];
      if (file) return `<span class="cri cri-${nm}" aria-hidden="true"><img src="${iconUrl(file)}" alt="" decoding="async"/><span class="cri-d">${esc(e)}</span></span>`;
      return `<svg class="cri cri-${nm}" viewBox="0 0 24 24" aria-hidden="true"><desc>${esc(e)}</desc><use href="#cri-${nm}"></use></svg>`;
    }
  };
})();
