/* =============================================================================
 * Chrono-Rift — game icon set (replaces emoji pictographs everywhere in the UI)
 *
 *  Emoji render differently on every device and make the interface look unfinished. This module
 *  draws one consistent set of gilded, outlined RPG icons (inline SVG) and swaps them in:
 *   • DOM: every text node the game writes (HUD, quests, tooltips, toasts, panels, chat) is
 *     watched; a pictograph becomes <svg class="cri">. The original character is kept inside the
 *     icon's <desc>, so code that reads textContent back still sees the same text.
 *   • Canvas: fillText/strokeText (minimap markers, nameplates, floating text) draw the icon image
 *     for a lone pictograph and drop pictographs from mixed strings.
 *   • title / placeholder / aria-label / <option> text can't hold an icon: pictographs are removed.
 *  Plain typographic symbols the UI uses on purpose (★ ✦ ✓ ✕ ☰ ⛶ ↻ ➤ ▲ ◆ •) are left alone.
 * ============================================================================= */
(function () {
  'use strict';
  if (window.CR_ICONS) return;

  const O = '#1b1206';                                                     // outline colour
  // F: filled shape(s) with a dark outline · L: line art (dark under-stroke + coloured stroke)
  const F = (d, c, extra) => `<path d="${d}" fill="${c}" stroke="${O}" stroke-width="1.5" stroke-linejoin="round"/>` + (extra || '');
  const L = (d, c, w) => `<path d="${d}" fill="none" stroke="${O}" stroke-width="${(w || 2.2) + 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w || 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const C = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="${O}" stroke-width="1.5"/>`;
  const HL = (d) => `<path d="${d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2" stroke-linecap="round"/>`;
  const GOLD = '#f3c043', SILVER = '#dfe6f0', IRON = '#9aa3ad', PARCH = '#ecd9a8', PURPLE = '#9a6bff', BLUE = '#4a8fe0',
    CYAN = '#5fd3ff', GREEN = '#4be08a', RED = '#ff5a4f', ORANGE = '#ff8a2f', BROWN = '#b5793a', BONE = '#eee6d6';

  const ICONS = {
    coin: C(12, 12, 8.5, GOLD) + `<circle cx="12" cy="12" r="5" fill="none" stroke="#a87a16" stroke-width="1.6"/>` + HL('M8.5 8.5a5 5 0 0 1 4-2'),
    bag: F('M9 4h6l-1.5 3h-3z', BROWN) + F('M7 9c0-1 2-2 5-2s5 1 5 2l2 7c0 3-3 5-7 5s-7-2-7-5z', GOLD) + L('M10 13h4', '#8a5f12', 1.6),
    portal: C(12, 12, 9, '#5b2fc9') + L('M12 12m-1 0a1 1 0 1 1 2 0a3 3 0 1 1-5-1a5 5 0 1 1 8 4', '#d8c2ff', 1.6),
    gem: F('M5 9l3.5-4.5h7L19 9l-7 11z', CYAN) + L('M5 9h14M9 4.5L12 9l3-4.5M12 9v11', 'rgba(255,255,255,.7)', 1) ,
    swords: L('M4 4l11 11M20 4L9 15', SILVER, 2.4) + L('M12.5 17.5l5-5M6.5 12.5l5 5', GOLD, 2.2) + L('M16 16l3.5 3.5M8 16l-3.5 3.5', BROWN, 2.4),
    scroll: F('M7 4h10a2 2 0 0 1 2 2v11a3 3 0 0 1-3 3H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', PARCH) + L('M8.5 9h7M8.5 12h7M8.5 15h4.5', '#8a6a3a', 1.3),
    forge: F('M3 9h13c0 3-2 4.5-4.5 4.5V16h3v3.5H7V16h3v-2.5C6 13.5 3.5 11.5 3 9z', IRON) + L('M14 3l6 6', BROWN, 2) + F('M16 2.5l3-1 2.5 2.5-1 3z', SILVER),
    hammer: L('M8 21l8-8', BROWN, 2.4) + F('M11 6l4-4 6 6-4 4z', IRON),
    sparkle: F('M12 2.5l2.2 7.3 7.3 2.2-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z', GOLD) + F('M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8z', '#fff3c4'),
    book: F('M2.5 6c3.5-1.5 6.5-1 9.5 1v13c-3-2-6-2.5-9.5-1z', '#8f5fd6') + F('M21.5 6c-3.5-1.5-6.5-1-9.5 1v13c3-2 6-2.5 9.5-1z', '#a77cf0') + L('M5 10c2-.6 3.5-.4 5 .3M14 10.3c1.5-.7 3-.9 5-.3', 'rgba(255,255,255,.6)', 1),
    castle: F('M3.5 21V9h3v2.5h2.5V9h2v2.5h2V9h2v2.5h2.5V9h3v12z', '#c7c0b4') + F('M10 21v-4a2 2 0 0 1 4 0v4z', '#5a4630'),
    shield: F('M12 2.5l8 3v6.5c0 5-3.8 8.5-8 9.5-4.2-1-8-4.5-8-9.5V5.5z', BLUE) + F('M12 6l4.5 1.7v4.5c0 3-2.2 5-4.5 5.8z', '#8cc0ff') ,
    skull: F('M12 3C7 3 4 6 4 10c0 2.5 1.5 4 3 5v3.5h10V15c1.5-1 3-2.5 3-5 0-4-3-7-8-7z', BONE) + C(9, 10.5, 2, '#2a1a10') + C(15, 10.5, 2, '#2a1a10') + L('M10 18.5v-2M14 18.5v-2', '#2a1a10', 1.2),
    fire: F('M12 2.5c1 4 6.5 6 6.5 11.5a6.5 6.5 0 0 1-13 0c0-3.5 2-5.5 3.5-6.5 0 2 1 3.5 2.5 3.5-.5-3-1-6 .5-8.5z', ORANGE) + F('M12 11c.5 2 3 3 3 5.5a3 3 0 0 1-6 0c0-1.5 1-2.5 1.8-3 0 .8.6 1.4 1.2 1.4-.3-1.5-.4-2.8 0-3.9z', '#ffd34d'),
    sun: L('M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1', '#ffd34d', 2) + C(12, 12, 5, '#ffd34d'),
    moon: F('M15 3a9 9 0 1 0 6 13A7 7 0 0 1 15 3z', '#f5e7a8'),
    backpack: F('M7 8a5 5 0 0 1 10 0v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', BROWN) + F('M9 13h6v4H9z', '#d29a55') + L('M10 6.5h4', '#5a3a1a', 1.4),
    box: F('M3.5 8L12 4l8.5 4v9L12 21l-8.5-4z', '#c89a5a') + L('M3.5 8L12 12l8.5-4M12 12v9', '#7a5428', 1.3),
    trophy: F('M7 3.5h10v5a5 5 0 0 1-10 0z', GOLD) + L('M7 5.5H4.5c0 3 1.5 4.5 3 4.5M17 5.5h2.5c0 3-1.5 4.5-3 4.5', GOLD, 1.6) + F('M10.5 13.5h3v3h-3z', GOLD) + F('M7.5 16.5h9v4h-9z', BROWN),
    medal: L('M8 2.5l4 7 4-7', RED, 2.4) + C(12, 15, 5.5, GOLD) + F('M12 12l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5L11 14z', '#fff3c4'),
    potion: F('M10 2.5h4v5.5l5 8.5a3 3 0 0 1-2.6 4.5H7.6A3 3 0 0 1 5 16.5L10 8z', '#d9f0ff') + F('M7 15h10l1 1.8A2 2 0 0 1 16.3 20H7.7A2 2 0 0 1 6 16.8z', GREEN),
    check: C(12, 12, 9, '#2fb36a') + L('M7.5 12.5l3 3 6-6.5', '#fff', 2.4),
    cross: C(12, 12, 9, '#d9443b') + L('M8.5 8.5l7 7M15.5 8.5l-7 7', '#fff', 2.4),
    bolt: F('M13.5 2L5 13.5h6l-1.5 8.5L19 10h-6z', '#ffd34d'),
    dagger: L('M5 19L16 8', SILVER, 2.6) + L('M14 3l7 7', GOLD, 2) + L('M18 6l2-2', BROWN, 2.6),
    gift: F('M4 10h16v10H4z', RED) + F('M3 7h18v3.5H3z', '#ff7a70') + L('M12 7v13', GOLD, 2.2) + L('M12 7c-2-4-6-3-4.5-.5M12 7c2-4 6-3 4.5-.5', GOLD, 1.6),
    wind: L('M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7', '#cfe8ff', 2),
    bow: L('M6 3c8 3 8 15 0 18', BROWN, 2.4) + L('M6 3v18', '#e8e0c8', 1) + L('M4 12h15', SILVER, 1.8) + F('M18 9.5l4 2.5-4 2.5z', SILVER),
    people: C(9, 7.5, 3.5, '#9fc4ff') + F('M2.5 20c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5z', '#9fc4ff') + C(16.5, 8.5, 3, '#c9dcff') + F('M14 13.5c4 0 7.5 2 7.5 6.5h-4.5', '#c9dcff'),
    tag: F('M3 12V4h8l10 10-8 8z', GOLD) + C(7.5, 8, 1.6, '#5a4010'),
    wing: F('M12 6c2.2 3 6.5 2 9.5.5C20.5 11 17 15 12 16 7 15 3.5 11 2.5 6.5c3 1.5 7.3 2.5 9.5-.5z', '#b07cff') + L('M12 6v10', '#5b2fc9', 1.2),
    film: F('M3 9h18v11H3z', '#3a3a44') + F('M3 5l17-2 .6 4L3.6 9z', '#e8e8f0') + L('M7 4.7l2 3.6M12 4.1l2 3.6M17 3.5l2 3.6', '#3a3a44', 1.4),
    stars: F('M8 3l1.4 4.1L13.5 8.5 9.4 9.9 8 14l-1.4-4.1L2.5 8.5l4.1-1.4z', '#d8c2ff') + F('M17 11l1 3 3 1-3 1-1 3-1-3-3-1 3-1z', '#9fd7ff') + C(18, 5, 1.3, '#fff'),
    axe: L('M7 21L17 5', BROWN, 2.4) + F('M13 3.5c3.5-1 6.5.5 7.5 3.5-2.5 1.5-5.5 1.5-7.5-.5z', IRON),
    map: F('M3 6l6-2.5 6 2.5 6-2.5v14.5L15 20.5 9 18l-6 2.5z', PARCH) + L('M9 3.5V18M15 6v14.5', '#a8874f', 1.2) + L('M5.5 13l2.5-2 3 2 2.5-2.5', RED, 1.4),
    compass: C(12, 12, 9, PARCH) + F('M12 5l2 7-2 7-2-7z', RED) + C(12, 12, 1.4, O),
    ring: `<circle cx="12" cy="14" r="6" fill="none" stroke="${O}" stroke-width="4.6"/><circle cx="12" cy="14" r="6" fill="none" stroke="${GOLD}" stroke-width="2.6"/>` + F('M9.5 6.5L12 3l2.5 3.5L12 9z', CYAN),
    crown: F('M3 18l-.5-11 5 4 4.5-7 4.5 7 5-4-.5 11z', GOLD) + F('M3 18h18v3H3z', '#d9a32b') + C(12, 12.5, 1.5, RED),
    alert: F('M12 2.5l10 18H2z', ORANGE) + L('M12 9v5.5', O, 2.2) + C(12, 17.5, 1.1, O),
    target: C(12, 12, 9.5, '#fff') + C(12, 12, 6.5, RED) + C(12, 12, 3.5, '#fff') + C(12, 12, 1.4, RED),
    globe: C(12, 12, 9, '#4aa8d8') + L('M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', '#d6f0ff', 1.2),
    sound: F('M3 9h4l5-4v14l-5-4H3z', SILVER) + L('M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12', SILVER, 1.8),
    mute: F('M3 9h4l5-4v14l-5-4H3z', SILVER) + L('M15.5 9.5l5 5M20.5 9.5l-5 5', RED, 2),
    orb: F('M7 19h10l1.5 2.5h-13z', BROWN) + C(12, 11, 7.5, '#9a6bff') + HL('M8.5 8a4.5 4.5 0 0 1 3.5-2'),
    leaf: F('M4 20C4 10 10 4 20 4c0 10-6 16-16 16z', '#5ccf6a') + L('M4 20L14 10', '#2f7a3a', 1.4),
    hourglass: F('M6 2.5h12v3c0 3-4 5-4 6.5s4 3.5 4 6.5v3H6v-3c0-3 4-5 4-6.5S6 8.5 6 5.5z', PARCH) + F('M8.5 19.5c0-2 3.5-3 3.5-4.5 0 1.5 3.5 2.5 3.5 4.5z', GOLD) + L('M5 2.5h14M5 21.5h14', BROWN, 2),
    snow: L('M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4l2.5 2 2.5-2M9.5 20l2.5-2 2.5 2', '#bfe6ff', 1.8),
    link: L('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', SILVER, 2),
    dice: F('M4 4h16v16H4z', '#f4f0e6') + C(8, 8, 1.4, O) + C(16, 8, 1.4, O) + C(12, 12, 1.4, O) + C(8, 16, 1.4, O) + C(16, 16, 1.4, O),
    comet: L('M3 21l9-9M6 21l7-7M3 18l7-7', '#9fd7ff', 1.6) + C(16, 8, 4.5, '#fff3c4'),
    heart: F('M12 20.5S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11.5-9 11.5z', GREEN),
    drop: F('M12 2.5S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z', '#d4242b') + HL('M9 14a3 3 0 0 0 1.5 3.5'),
    helmet: F('M4 15a8 8 0 0 1 16 0v3H4z', IRON) + F('M11 6h2v12h-2z', GOLD) + F('M3 17.5h18V20H3z', '#7c858f'),
    gloves: F('M7 21v-6L5 10.5a1.5 1.5 0 0 1 2.6-1.4L9 11V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V5.5a1.5 1.5 0 0 1 3 0V15l-2 6z', BROWN),
    legs: F('M6 3h12l-.5 18h-4L12 10l-1.5 11h-4z', '#6b5a9a'),
    boot: F('M7 3h7v10l5.5 2.5c1 .5 1.5 1.5 1.5 2.5v2H5V16l2-2z', BROWN) + L('M5 18h16', '#5a3a1a', 1.6),
    amulet: L('M6 3c0 5 2.5 8 6 9 3.5-1 6-4 6-9', GOLD, 1.6) + F('M12 11l3.5 4.5L12 21l-3.5-5.5z', PURPLE),
    flower: C(12, 6.5, 3.5, '#ff8ac6') + C(17.2, 10.5, 3.5, '#ff8ac6') + C(15.3, 16.5, 3.5, '#ff8ac6') + C(8.7, 16.5, 3.5, '#ff8ac6') + C(6.8, 10.5, 3.5, '#ff8ac6') + C(12, 12, 2.6, '#ffd34d'),
    rainbow: L('M3 18a9 9 0 0 1 18 0', RED, 2) + L('M6 18a6 6 0 0 1 12 0', '#ffd34d', 2) + L('M9 18a3 3 0 0 1 6 0', BLUE, 2),
    bat: F('M12 9l1.5-3 .5 3c3-2 6.5-2 8 1-2 0-3 1-3.5 3-1.5-1.5-3.5-1-5 1.5L12 16l-1.5-1.5C9 12 7 11.5 5.5 13 5 11 4 10 2 10c1.5-3 5-3 8-1l.5-3z', '#4a3a5a'),
    eye: F('M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z', '#f4f0e6') + C(12, 12, 3.5, '#4aa8d8') + C(12, 12, 1.5, O),
    chat: F('M3 5h18v11H9l-5 4v-4H3z', SILVER) + L('M7 9h10M7 12.5h6', '#6a7380', 1.4),
    trident: L('M12 22V5M6 3v4a6 6 0 0 0 12 0V3M12 2v3', GOLD, 2),
    question: C(12, 12, 9, BLUE) + L('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7', '#fff', 2) + C(12, 17, 1.1, '#fff'),
    bang: C(12, 12, 9, ORANGE) + L('M12 7v6', '#fff', 2.4) + C(12, 16.5, 1.3, '#fff'),
    lock: L('M8 11V8a4 4 0 0 1 8 0v3', SILVER, 2) + F('M5 11h14v10H5z', GOLD) + C(12, 15.5, 1.5, O),
    fist: F('M6 10a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z', '#e8b48a') + L('M9.5 8v4M13 8v4M16.5 8v4', '#9a6a4a', 1.2),
    dot_green: C(12, 12, 6.5, '#3fd46e'), dot_purple: C(12, 12, 6.5, '#a66bff'), dot_orange: C(12, 12, 6.5, '#ff9a3a'), dot_white: C(12, 12, 6.5, '#f0f0f0'),
    rune: F('M12 2.5l8 9.5-8 9.5-8-9.5z', GOLD) + L('M12 7v10M9 10l3-2 3 2', '#7a5410', 1.3),
  };

  // emoji -> icon name (variation selectors are stripped before the lookup)
  const MAP = {
    '🪙': 'coin', '💰': 'bag', '🌀': 'portal', '🌌': 'stars', '🛸': 'portal', '🕳': 'portal', '💠': 'gem', '💎': 'gem',
    '⚔': 'swords', '📜': 'scroll', '⚒': 'forge', '🔨': 'hammer', '✨': 'sparkle', '🌟': 'sparkle', '💫': 'sparkle', '🎉': 'sparkle',
    '🌠': 'comet', '☄': 'comet', '📖': 'book', '📕': 'book', '🎓': 'book', '🏰': 'castle', '🛡': 'shield', '⛑': 'helmet',
    '☠': 'skull', '💀': 'skull', '🔥': 'fire', '☀': 'sun', '🏜': 'sun', '🌙': 'moon', '🎒': 'backpack', '📦': 'box',
    '🏆': 'trophy', '🏅': 'medal', '🧪': 'potion', '✅': 'check', '❌': 'cross', '⚡': 'bolt', '🗡': 'dagger', '🎁': 'gift',
    '💨': 'wind', '🌪': 'wind', '🏹': 'bow', '👥': 'people', '🤝': 'people', '👋': 'people', '🏷': 'tag', '🐉': 'wing',
    '🪽': 'wing', '🎬': 'film', '🪓': 'axe', '🗺': 'map', '🧭': 'compass', '🥋': 'fist', '💍': 'ring', '📿': 'amulet',
    '👑': 'crown', '❗': 'bang', '⚠': 'alert', '❓': 'question', '🎯': 'target', '🌐': 'globe', '🔊': 'sound', '🔇': 'mute',
    '🔮': 'orb', '🍃': 'leaf', '🌾': 'leaf', '🍀': 'leaf', '☘': 'leaf', '🌲': 'leaf', '🧘': 'sparkle', '⏳': 'hourglass',
    '❄': 'snow', '🌨': 'snow', '🔗': 'link', '🎲': 'dice', '💚': 'heart', '🩸': 'drop', '🤖': 'helmet', '🟢': 'dot_green',
    '🟣': 'dot_purple', '🟠': 'dot_orange', '⚪': 'dot_white', '🧤': 'gloves', '👖': 'legs', '🥾': 'boot', '🌸': 'flower',
    '🌺': 'flower', '🌈': 'rainbow', '🦇': 'bat', '👁': 'eye', '💬': 'chat', '🔱': 'trident', '🔒': 'lock', '😊': 'sparkle',
    '🪑': 'rune',
  };
  // typographic symbols the UI uses deliberately: never replaced
  const KEEP = new Set(['★', '☆', '✦', '✧', '✓', '✔', '✕', '✖', '☰', '⛶', '↻', '↺', '➤', '➶', '⏭', '▲', '▼', '◆', '◇', '•', '♛', '☾', '©', '®', '™', '↔', '⇄', '→', '←', '↑', '↓', '⏸', '▶', '◀', '‼']);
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
    st.textContent = 'svg.cri{width:1.15em;height:1.15em;vertical-align:-0.2em;display:inline-block;flex:none;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}';
    document.head.appendChild(st);
  }
  function iconEl(e) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'cri cri-' + nameOf(e)); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const d = document.createElementNS(SVGNS, 'desc'); d.textContent = e; s.appendChild(d);   // keeps textContent unchanged
    const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#cri-' + nameOf(e)); s.appendChild(u);
    return s;
  }

  // ---- DOM ---------------------------------------------------------------------------------------
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT', 'CANVAS', 'TITLE']);
  function fixText(node) {
    const t = node.nodeValue;
    if (!hasPict(t)) return;
    const p = node.parentNode; if (!p || p.nodeType !== 1) return;
    if (SKIP_TAGS.has(p.tagName) || p.closest('svg') || p.isContentEditable) return;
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
    if (root.nodeType !== 1 || SKIP_TAGS.has(root.tagName) || root.tagName === 'svg') return;
    fixAttrs(root);
    if (!hasPict(root.textContent) && !(root.querySelector && root.querySelector('[title],[placeholder],[aria-label]'))) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.nodeType === 1 && (SKIP_TAGS.has(n.tagName) || n.tagName === 'svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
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
        if (r.type === 'characterData') { if (hasPict(r.target.nodeValue)) schedule(r.target); }
        else if (r.type === 'attributes') { if (hasPict(r.target.getAttribute(r.attributeName))) fixAttrs(r.target); }
        else r.addedNodes.forEach((n) => { if (n.nodeType === 3 ? hasPict(n.nodeValue) : n.nodeType === 1 && n.tagName !== 'svg') schedule(n); });
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  // ---- canvas ------------------------------------------------------------------------------------
  const imgs = {};
  function iconImg(name) {
    if (imgs[name]) return imgs[name];
    const im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="${SVGNS}" viewBox="-1 -1 26 26" width="64" height="64">${ICONS[name] || ICONS.rune}</svg>`);
    imgs[name] = im; return im;
  }
  Object.keys(ICONS).forEach(iconImg);                                      // decode early so the first draw has them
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
            const px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(this.font) || [0, 12])[1]) * 1.15;
            const al = this.textAlign, bl = this.textBaseline;
            const dx = (al === 'center') ? x - px / 2 : ((al === 'right' || al === 'end') ? x - px : x);
            const dy = (bl === 'middle') ? y - px / 2 : ((bl === 'top' || bl === 'hanging') ? y : y - px * 0.85);
            this.drawImage(im, dx, dy, px, px);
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

  window.CR_ICONS = { ICONS, MAP, strip, hasPict, html: (e) => `<svg class="cri cri-${nameOf(e)}" viewBox="0 0 24 24" aria-hidden="true"><desc>${e}</desc><use href="#cri-${nameOf(e)}"></use></svg>` };
})();
