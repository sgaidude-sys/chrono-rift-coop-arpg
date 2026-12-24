/* =============================================================================
 * Chrono-Rift — Combat Challenges & Style Rank UI skin
 *
 *  Pure presentation layer loaded after mmo_challenges.js. Adds one <style>
 *  element (#cr-chalskin-css) and relies solely on the existing data-id,
 *  data-medal and data-rank hooks plus the painted icons in assets/icons/.
 *  Does not touch mmo_challenges.js, mmo_style.js, scores, text, or behavior.
 * ============================================================================= */
(function () {
  'use strict';
  const ID = 'cr-chalskin-css';
  if (document.getElementById(ID)) return;

  const IC = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const IDS = ['sky', 'float', 'meteor', 'bowl', 'guard', 'clean', 'show', 'sweep'];
  const TICKS = (c, len = 10) =>
    `linear-gradient(90deg,${c} 0 0) top left/${len}px 1px no-repeat,` +
    `linear-gradient(180deg,${c} 0 0) top left/1px ${len}px no-repeat,` +
    `linear-gradient(270deg,${c} 0 0) top right/${len}px 1px no-repeat,` +
    `linear-gradient(180deg,${c} 0 0) top right/1px ${len}px no-repeat,` +
    `linear-gradient(90deg,${c} 0 0) bottom left/${len}px 1px no-repeat,` +
    `linear-gradient(0deg,${c} 0 0) bottom left/1px ${len}px no-repeat,` +
    `linear-gradient(270deg,${c} 0 0) bottom right/${len}px 1px no-repeat,` +
    `linear-gradient(0deg,${c} 0 0) bottom right/1px ${len}px no-repeat`;

  const iconRules = IDS.map((id) =>
    `body #chal-modal .c[data-id="${id}"]::before { background-image: url('${IC}chal_${id}.webp'); }\n` +
    `body #cr-chal-ban[data-id="${id}"] .nm::before,\n` +
    `body #cr-chal-end[data-id="${id}"] .nm::before { background-image: url('${IC}chal_${id}.webp'); }`
  ).join('\n');

  const CSS = `
  /* =========================================================================
   * 1. QUEST PANEL BUTTON (.cr-chal-go)
   * ========================================================================= */
  body .cr-chal-go {
    all: unset;
    box-sizing: border-box;
    position: relative;
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    min-height: 29px;
    margin-top: 6px;
    padding: 5px 8px 5px 29px;
    cursor: pointer;
    border-radius: 2px;
    background: linear-gradient(180deg, #2b2214 0%, #15110a 100%);
    border: 1px solid rgba(212, 175, 85, 0.42);
    border-left: 2px solid #d4af52;
    color: #f6e7be;
    font: 700 9.8px/1.15 'Cinzel', Georgia, serif;
    letter-spacing: 0.015em;
    white-space: nowrap;
    box-shadow: inset 0 1px 0 rgba(255, 240, 198, 0.12), 0 2px 6px rgba(0, 0, 0, 0.42);
    filter: none !important;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease, opacity 0.14s ease;
  }
  body .cr-chal-go::before {
    content: '';
    position: absolute;
    left: 6px;
    top: 50%;
    width: 18px;
    height: 18px;
    transform: translateY(-50%);
    background: url('${IC}ui_challenge.webp') center/contain no-repeat;
    pointer-events: none;
  }
  body .cr-chal-go span {
    flex-shrink: 0;
    margin-left: 5px;
    padding-left: 6px;
    border-left: 1px solid rgba(212, 175, 85, 0.28);
    font: 700 9.8px/1.1 'Plus Jakarta Sans', Inter, sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    color: #f3d478;
    white-space: nowrap;
  }
  body .cr-chal-go:hover:not(.off) {
    filter: none !important;
    background: linear-gradient(180deg, #3c2e19 0%, #1f170c 100%);
    border-color: #e4c265;
    border-left-color: #f5d882;
    color: #fff3cf;
  }
  body .cr-chal-go:active:not(.off) {
    transform: translateY(1px);
  }
  body .cr-chal-go:focus-visible {
    outline: 2px solid #f3d478;
    outline-offset: 2px;
  }
  body .cr-chal-go.off {
    opacity: 0.62;
    cursor: default;
    background: linear-gradient(180deg, #1b1e26 0%, #101319 100%);
    border-color: rgba(154, 164, 184, 0.24);
    border-left-color: #6b7486;
    color: #c7cbd4;
  }
  body .cr-chal-go.off span {
    color: #b4bac7;
    border-left-color: rgba(154, 164, 184, 0.2);
  }

  /* =========================================================================
   * SHARED PAINTED MEDALS (.cr-md)
   * ========================================================================= */
  body .cr-md {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font: 600 11px/1 'Plus Jakarta Sans', Inter, sans-serif;
    font-variant-numeric: tabular-nums;
    color: #a9b0bf;
  }
  body .cr-md::before {
    content: '';
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    border: 0;
    border-radius: 0;
    opacity: 1;
    background: transparent url('${IC}medal_empty.webp') center/contain no-repeat;
  }
  body .cr-md.on {
    color: #f5f0e5;
    font-weight: 700;
  }
  body .cr-md.on::before {
    border: 0;
    background-color: transparent;
  }
  body .cr-md.on.m1::before { background: transparent url('${IC}medal_bronze.webp') center/contain no-repeat; border: 0; border-radius: 0; }
  body .cr-md.on.m2::before { background: transparent url('${IC}medal_silver.webp') center/contain no-repeat; border: 0; border-radius: 0; }
  body .cr-md.on.m3::before { background: transparent url('${IC}medal_gold.webp') center/contain no-repeat; border: 0; border-radius: 0; }

  /* =========================================================================
   * 2. CHALLENGE BOARD (#chal-modal) — all 8 cards fit at 1280 x 720
   * ========================================================================= */
  body #chal-modal.modal-backdrop {
    background: rgba(4, 6, 11, 0.80) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
  body #chal-modal .modal-box {
    box-sizing: border-box;
    width: min(95vw, 892px);
    max-width: 892px;
    max-height: calc(100vh - 28px);
    overflow-y: auto;
    padding: 15px 20px 16px;
    border-radius: 2px !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background:
      ${TICKS('rgba(212,175,85,0.72)', 13)},
      linear-gradient(180deg, #10141f 0%, #090c13 100%) !important;
    border: 1px solid rgba(154, 164, 184, 0.28) !important;
    border-top: 2px solid #d4af52 !important;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 244, 214, 0.08) !important;
    color: #efeae0;
  }
  body #chal-modal .hd {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 11px;
    padding-bottom: 9px;
    border-bottom: 1px solid rgba(212, 175, 85, 0.24);
  }
  body #chal-modal h2 {
    margin: 0 0 3px;
    font: 700 18px/1.15 'Cinzel', Georgia, serif;
    letter-spacing: 0.12em;
    color: #f7e6bb;
  }
  body #chal-modal .hd p {
    margin: 0;
    font: 500 12px/1.38 'Plus Jakarta Sans', Inter, sans-serif;
    color: #cbc7bd;
    max-width: 66ch;
  }
  body #chal-modal .hd > .mini-btn {
    flex-shrink: 0;
    padding: 6px 12px !important;
    font: 600 11.5px/1 'Plus Jakarta Sans', Inter, sans-serif !important;
    border-radius: 2px !important;
    background: #141824 !important;
    border: 1px solid rgba(154, 164, 184, 0.34) !important;
    color: #e6e2d8 !important;
    box-shadow: none !important;
  }
  body #chal-modal .hd > .mini-btn:hover {
    border-color: #d4af52 !important;
    background: #211c14 !important;
    color: #fae8be !important;
    box-shadow: none !important;
  }
  body #chal-modal .hd > .mini-btn:active { transform: translateY(1px); }
  body #chal-modal .hd > .mini-btn:focus-visible { outline: 2px solid #f3d478; outline-offset: 2px; }

  body #chal-modal .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  body #chal-modal .c {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 112px;
    padding: 9px 12px 9px 70px;
    border-radius: 2px;
    background: linear-gradient(180deg, #131824 0%, #0c1018 100%);
    border: 1px solid rgba(154, 164, 184, 0.22);
    border-left: 2px solid rgba(154, 164, 184, 0.42);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
    transition: border-color 0.14s ease, background-color 0.14s ease;
  }
  body #chal-modal .c::before {
    content: '';
    position: absolute;
    left: 10px;
    top: 50%;
    width: 50px;
    height: 50px;
    transform: translateY(-50%);
    border-radius: 2px;
    border: 1px solid rgba(201, 164, 82, 0.34);
    background-color: #080b12;
    background-position: center;
    background-repeat: no-repeat;
    background-size: 46px 46px;
    box-shadow: inset 0 1px 6px rgba(0, 0, 0, 0.8);
    pointer-events: none;
  }
  body #chal-modal .c:hover {
    border-color: rgba(212, 175, 85, 0.46);
  }
  /* Tier progression states */
  body #chal-modal .c.m1 {
    border-color: rgba(184, 115, 60, 0.42);
    border-left: 3px solid #b8733c;
  }
  body #chal-modal .c.m1::before {
    border-color: rgba(184, 115, 60, 0.56);
  }
  body #chal-modal .c.m2 {
    border-color: rgba(186, 196, 212, 0.44);
    border-left: 3px solid #c2ccdc;
  }
  body #chal-modal .c.m2::before {
    border-color: rgba(194, 204, 220, 0.58);
  }
  body #chal-modal .c.m3 {
    background: linear-gradient(108deg, rgba(64, 48, 17, 0.55) 0%, #14161f 52%, #0c0f17 100%);
    border: 1px solid rgba(226, 190, 98, 0.65);
    border-left: 3px solid #e6c25e;
  }
  body #chal-modal .c.m3::before {
    border-color: rgba(230, 194, 94, 0.72);
    background-color: #17130b;
  }
  body #chal-modal .c.m3::after {
    content: '';
    position: absolute;
    top: -1px;
    right: -1px;
    width: 10px;
    height: 10px;
    background: linear-gradient(225deg, #e6c25e 0 49%, transparent 51%);
    pointer-events: none;
  }
  body #chal-modal .c.m3 .n span {
    color: #fae8b8;
  }
  body #chal-modal .c.m3 .n i {
    color: #e4cfa0;
  }

  body #chal-modal .c .n {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font: 700 13.5px/1.2 'Cinzel', Georgia, serif;
    letter-spacing: 0.03em;
    color: #f4efe4;
  }
  body #chal-modal .c .n i {
    flex-shrink: 0;
    font: 600 11px/1.1 'Plus Jakarta Sans', Inter, sans-serif;
    font-style: normal;
    font-variant-numeric: tabular-nums;
    color: #b7bfce;
    white-space: nowrap;
  }
  body #chal-modal .c p {
    margin: 4px 0 7px;
    font: 500 11.5px/1.35 'Plus Jakarta Sans', Inter, sans-serif;
    color: #cbc7bd;
    flex: 1;
  }
  body #chal-modal .c .f {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }
  body #chal-modal .c .f button {
    margin-left: auto;
    padding: 5px 16px !important;
    font: 700 11px/1.15 'Cinzel', Georgia, serif !important;
    letter-spacing: 0.08em;
    border-radius: 2px !important;
    background: linear-gradient(180deg, #4f3b18 0%, #2a1e0b 100%) !important;
    border: 1px solid #d4af52 !important;
    color: #faecc2 !important;
    box-shadow: none !important;
    filter: none !important;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease, color 0.14s ease;
  }
  body #chal-modal .c .f button:hover {
    background: linear-gradient(180deg, #63491d 0%, #37280f 100%) !important;
    border-color: #f3d478 !important;
    color: #ffffff !important;
    box-shadow: none !important;
  }
  body #chal-modal .c .f button:active {
    transform: translateY(1px);
  }
  body #chal-modal .c .f button:focus-visible {
    outline: 2px solid #f3d478;
    outline-offset: 2px;
  }
  body #chal-modal .c.m3 .f button {
    background: #171922 !important;
    border-color: rgba(212, 175, 85, 0.42) !important;
    color: #e6d3a3 !important;
  }
  body #chal-modal .c.m3 .f button:hover {
    background: #2b2314 !important;
    border-color: #e6c25e !important;
    color: #fff2cc !important;
  }

  body #chal-modal kbd,
  body #cr-chal-ban kbd,
  body #cr-chal-end kbd {
    display: inline-block;
    padding: 0 5px;
    border-radius: 2px;
    border: 1px solid rgba(226, 220, 206, 0.4);
    background: #0a0c13;
    font: 700 10px/15px 'Plus Jakarta Sans', Inter, sans-serif;
    color: #f5f1e6;
    box-shadow: 0 1px 0 rgba(0, 0, 0, 0.7);
  }

  /* =========================================================================
   * 3. LIVE TRIAL BANNER (#cr-chal-ban[data-id]) — compact, zero blur/filter
   * ========================================================================= */
  body #cr-chal-ban {
    position: fixed;
    top: 62px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 45;
    pointer-events: none;
    min-width: 300px;
    max-width: min(90vw, 470px);
    padding: 6px 14px 7px;
    text-align: center;
    border-radius: 2px;
    background: linear-gradient(180deg, rgba(13, 16, 25, 0.94) 0%, rgba(8, 10, 16, 0.92) 100%);
    border: 1px solid rgba(190, 164, 100, 0.34);
    border-top: 2px solid #d4af52;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.56);
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    filter: none !important;
    color: #f4efe4;
    font: 500 11.5px/1.35 'Plus Jakarta Sans', Inter, sans-serif;
  }
  body #cr-chal-ban .r {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 18px;
  }
  body #cr-chal-ban .nm {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font: 700 12.5px/1.15 'Cinzel', Georgia, serif;
    letter-spacing: 0.05em;
    color: #f6e6be;
  }
  body #cr-chal-ban .nm::before {
    content: '';
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: contain;
  }
  body #cr-chal-ban .tm {
    min-width: 36px;
    padding: 2px 7px;
    border-radius: 2px;
    border: 1px solid rgba(212, 175, 85, 0.36);
    background: #07090f;
    font: 700 17px/1.05 'Cinzel', Georgia, serif;
    font-variant-numeric: tabular-nums;
    color: #f7f3ea;
    text-align: center;
  }
  body #cr-chal-ban .tm.low {
    color: #ff9c8a;
    background: #240c0e;
    border-color: #c2423a;
  }
  body #cr-chal-ban .sc {
    margin: 2px 0 3px;
    font: 700 25px/1.08 'Cinzel', Georgia, serif;
    font-variant-numeric: tabular-nums;
    color: #ffffff;
    text-shadow: 0 2px 0 rgba(0, 0, 0, 0.92);
  }
  body #cr-chal-ban .sc small {
    margin-left: 6px;
    font: 600 11.5px 'Plus Jakarta Sans', Inter, sans-serif;
    color: #cdc8bc;
    text-shadow: none;
  }
  body #cr-chal-ban .g {
    display: flex;
    justify-content: center;
    gap: 13px;
  }
  body #cr-chal-ban .g .cr-md::before {
    width: 16px;
    height: 16px;
  }
  body #cr-chal-ban .how {
    margin-top: 3px;
    font-size: 11px;
    line-height: 1.32;
    color: #d4d0c6;
  }
  body #cr-chal-ban .warn {
    margin-top: 4px;
    padding: 2px 8px;
    border-radius: 2px;
    background: rgba(74, 22, 12, 0.9);
    border: 1px solid #c66234;
    color: #ffd0a3;
    font-weight: 700;
    font-size: 11px;
  }

  /* =========================================================================
   * 4. COUNTDOWN (#cr-chal-n) — heavy carved stamp, zero glow
   * ========================================================================= */
  @keyframes crChalStamp {
    0% { opacity: 0; transform: translate(-50%, -50%) scale(1.24); }
    100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  }
  body #cr-chal-n {
    position: fixed;
    left: 50%;
    top: 38%;
    transform: translate(-50%, -50%);
    z-index: 46;
    pointer-events: none;
    display: inline-flex;
    align-items: center;
    gap: 16px;
    font: 700 88px/1 'Cinzel', Georgia, serif;
    letter-spacing: 0.04em;
    color: #f8e8b8;
    text-shadow: 0 2px 0 #6b4b16, 0 5px 0 #1c1207, 0 10px 20px rgba(0, 0, 0, 0.85);
    filter: none !important;
    animation: crChalStamp 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  body #cr-chal-n::before,
  body #cr-chal-n::after {
    content: '';
    width: 44px;
    height: 2px;
    background: linear-gradient(90deg, transparent, #d4af52);
  }
  body #cr-chal-n::after {
    background: linear-gradient(270deg, transparent, #d4af52);
  }

  /* =========================================================================
   * 5. RESULT CARD (#cr-chal-end[data-id][data-medal]) — medal is the hero
   * ========================================================================= */
  @keyframes crMedalLand {
    0% { opacity: 0; transform: translateY(-14px) scale(1.2); }
    68% { opacity: 1; transform: translateY(1px) scale(0.98); }
    100% { opacity: 1; transform: none; }
  }
  @keyframes crCardIn {
    0% { opacity: 0; transform: translate(-50%, -48%) scale(0.97); }
    100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  }
  body #cr-chal-end {
    position: fixed;
    left: 50%;
    top: 46%;
    transform: translate(-50%, -50%);
    z-index: 49;
    box-sizing: border-box;
    width: min(92vw, 404px);
    padding: 18px 22px 16px;
    border-radius: 3px;
    text-align: center;
    background:
      ${TICKS('rgba(212,175,85,0.68)', 12)},
      linear-gradient(180deg, #151926 0%, #0a0d14 100%);
    border: 1px solid rgba(154, 164, 184, 0.3);
    border-top: 2px solid #d4af52;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 245, 218, 0.08);
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    filter: none !important;
    color: #ebe6dc;
    font: 500 12.5px/1.45 'Plus Jakarta Sans', Inter, sans-serif;
    animation: crCardIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  body #cr-chal-end[data-medal="0"] {
    border-top-color: #939db0;
    background:
      ${TICKS('rgba(160,170,188,0.52)', 12)},
      linear-gradient(180deg, #141824 0%, #0a0d14 100%);
  }
  body #cr-chal-end[data-medal="1"] {
    border-top-color: #c27c44;
    border-color: rgba(184, 115, 60, 0.42);
  }
  body #cr-chal-end[data-medal="2"] {
    border-top-color: #ccd6e6;
    border-color: rgba(196, 206, 222, 0.44);
  }
  body #cr-chal-end[data-medal="3"] {
    border-top-color: #e8c460;
    border-color: rgba(226, 190, 98, 0.56);
    background:
      ${TICKS('rgba(232,196,96,0.86)', 14)},
      linear-gradient(180deg, #1d1a14 0%, #0b0d14 100%);
  }
  body #cr-chal-end .nm {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 7px;
    font: 700 15px/1.2 'Cinzel', Georgia, serif;
    letter-spacing: 0.08em;
    color: #f6e6bc;
  }
  body #cr-chal-end .nm::before {
    content: '';
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: contain;
  }
  /* Empty recessed socket fallback when data-medal="0" (no .coin element rendered) */
  body #cr-chal-end[data-medal="0"] .nm::after {
    content: '';
    flex-basis: 100%;
    height: 82px;
    margin: 12px auto 6px;
    background: transparent url('${IC}medal_empty.webp') center/82px 82px no-repeat;
    animation: crMedalLand 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  body #cr-chal-end .coin {
    width: 92px;
    height: 92px;
    margin: 12px auto 6px;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    background: transparent center/contain no-repeat !important;
    animation: crMedalLand 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  body #cr-chal-end .coin.m1 { background: transparent url('${IC}medal_bronze.webp') center/contain no-repeat !important; }
  body #cr-chal-end .coin.m2 { background: transparent url('${IC}medal_silver.webp') center/contain no-repeat !important; }
  body #cr-chal-end .coin.m3 { background: transparent url('${IC}medal_gold.webp') center/contain no-repeat !important; }
  body #cr-chal-end .coin + div {
    margin-bottom: 4px;
    font: 700 11.5px/1.2 'Cinzel', Georgia, serif;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #e6dfd0;
  }
  body #cr-chal-end[data-medal="1"] .coin + div { color: #e2a46d; }
  body #cr-chal-end[data-medal="2"] .coin + div { color: #d8e1ef; }
  body #cr-chal-end[data-medal="3"] .coin + div { color: #f6d97e; }
  body #cr-chal-end .sc {
    margin-top: 2px;
    font: 700 34px/1.15 'Cinzel', Georgia, serif;
    font-variant-numeric: tabular-nums;
    color: #ffffff;
  }
  body #cr-chal-end .sc small {
    margin-left: 6px;
    font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif;
    color: #cbc6ba;
  }
  body #cr-chal-end .ln {
    margin-top: 4px;
    color: #d6d2c8;
  }
  body #cr-chal-end .rw {
    margin-top: 10px;
    padding: 7px 10px;
    border-radius: 2px;
    background: rgba(66, 48, 17, 0.34);
    border: 1px solid rgba(212, 175, 85, 0.36);
    color: #f7de91;
    font-weight: 700;
    line-height: 1.45;
  }
  body #cr-chal-end .acts {
    display: flex;
    gap: 8px;
    justify-content: center;
    margin-top: 14px;
  }
  body #cr-chal-end .acts button {
    padding: 7px 14px !important;
    font: 600 11.5px/1.15 'Plus Jakarta Sans', Inter, sans-serif !important;
    letter-spacing: 0.04em;
    border-radius: 2px !important;
    background: #141824 !important;
    border: 1px solid rgba(154, 164, 184, 0.36) !important;
    color: #eae6dc !important;
    box-shadow: none !important;
    filter: none !important;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease, color 0.14s ease;
  }
  body #cr-chal-end .acts button:hover {
    background: #222633 !important;
    border-color: #d4af52 !important;
    color: #ffffff !important;
    box-shadow: none !important;
  }
  body #cr-chal-end .acts button.p {
    font-family: 'Cinzel', Georgia, serif !important;
    font-weight: 700 !important;
    background: linear-gradient(180deg, #543e19 0%, #2c200c 100%) !important;
    border-color: #d9b457 !important;
    color: #fbf0cd !important;
  }
  body #cr-chal-end .acts button.p:hover {
    background: linear-gradient(180deg, #694e20 0%, #3a2a10 100%) !important;
    border-color: #f4d67c !important;
    color: #ffffff !important;
  }
  body #cr-chal-end .acts button:active { transform: translateY(1px); }
  body #cr-chal-end .acts button:focus-visible { outline: 2px solid #f3d478; outline-offset: 2px; }

  /* =========================================================================
   * 6. STYLE RANK (#style-rank[data-rank]) & PAYOUT (#style-pay[data-rank])
   *    Shape, material & weight escalation — steel (D) to crimson & gold (SSS)
   * ========================================================================= */
  @keyframes crSkinStyleUp {
    0% { transform: scale(1.42) rotate(-3deg); opacity: 0.7; }
    100% { transform: none; opacity: 1; }
  }
  @keyframes crSkinStyleDown {
    0% { transform: translateX(-8px); opacity: 0.75; }
    100% { transform: none; opacity: 1; }
  }
  html body #style-rank .l.up {
    animation: crSkinStyleUp 0.32s cubic-bezier(0.22, 1, 0.36, 1);
  }
  html body #style-rank .l.down {
    animation: crSkinStyleDown 0.25s ease-out;
  }
  body #style-rank {
    position: fixed;
    text-align: right;
    pointer-events: none;
    z-index: 59;
    padding: 5px 10px 6px 14px;
    border-radius: 2px;
    border: 0 solid transparent;
    background: transparent;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    filter: none !important;
    box-shadow: none;
    transition: opacity 0.25s ease, transform 0.2s ease;
  }
  body #style-rank .l {
    display: inline-block;
    font: 700 54px/0.9 'Cinzel', Georgia, serif;
    letter-spacing: -0.02em;
    transform-origin: 100% 70%;
    text-shadow: 0 2px 0 rgba(0, 0, 0, 0.94), 0 4px 10px rgba(0, 0, 0, 0.62) !important;
    filter: none !important;
  }
  body #style-rank .nm {
    margin-top: 3px;
    font: 700 10.5px/1.2 'Plus Jakarta Sans', Inter, sans-serif;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    opacity: 1;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
  }
  body #style-rank .gauge {
    width: 146px;
    height: 3px;
    margin: 6px 0 0 auto;
    border-radius: 1px;
    background: rgba(8, 10, 16, 0.85);
    border: 1px solid rgba(154, 164, 184, 0.28);
    overflow: hidden;
  }
  body #style-rank .gauge i {
    display: block;
    height: 100%;
    width: 100%;
    transform-origin: left;
    border-radius: 0;
    box-shadow: none !important;
    transition: transform 0.12s linear;
  }
  body #style-rank .hits {
    margin-top: 5px;
    font: 700 10.5px/1.1 'Plus Jakarta Sans', Inter, sans-serif;
    letter-spacing: 0.18em;
    color: #d6d2c8;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
  }
  body #style-rank .hits b {
    margin-right: 4px;
    font: 700 14px/1 'Cinzel', Georgia, serif;
    font-variant-numeric: tabular-nums;
    color: #ffffff;
    letter-spacing: 0;
  }
  body #style-rank .pay {
    display: inline-block;
    min-height: 0;
    margin-top: 5px;
    padding: 2px 7px;
    border-radius: 2px;
    background: rgba(12, 13, 19, 0.88);
    border: 1px solid rgba(212, 175, 85, 0.36);
    font: 700 10.5px/1.2 'Plus Jakarta Sans', Inter, sans-serif;
    letter-spacing: 0.04em;
    font-variant-numeric: tabular-nums;
    color: #f6dc8d;
    text-shadow: none;
  }
  body #style-rank .pay:empty { display: none; }

  /* D (0) — Cool forged steel, bare minimal */
  body #style-rank[data-rank="0"] { border-right: 2px solid #7f8a9c; }
  body #style-rank[data-rank="0"] .l { font-size: 52px; color: #b7c2d2 !important; }
  body #style-rank[data-rank="0"] .nm { color: #c4ccd9 !important; }
  body #style-rank[data-rank="0"] .gauge { height: 3px; border-color: rgba(127, 138, 156, 0.48); }
  body #style-rank[data-rank="0"] .gauge i { background: #8f9cad !important; }

  /* C (1) — Tempered pewter, slim dark strip */
  body #style-rank[data-rank="1"] {
    background: linear-gradient(270deg, rgba(16, 20, 29, 0.82), transparent);
    border-right: 2px solid #aab6c6;
  }
  body #style-rank[data-rank="1"] .l { font-size: 56px; color: #cfd7e2 !important; }
  body #style-rank[data-rank="1"] .nm { color: #d8dee8 !important; }
  body #style-rank[data-rank="1"] .gauge { height: 3.5px; border-color: rgba(170, 182, 198, 0.5); }
  body #style-rank[data-rank="1"] .gauge i { background: #bcc7d6 !important; }

  /* B (2) — Burnished bronze rail */
  body #style-rank[data-rank="2"] {
    background: linear-gradient(270deg, rgba(24, 18, 14, 0.88), rgba(10, 12, 18, 0.25));
    border-right: 3px solid #c27e46;
    border-bottom: 1px solid rgba(194, 126, 70, 0.32);
  }
  body #style-rank[data-rank="2"] .l { font-size: 60px; color: #e2a770 !important; }
  body #style-rank[data-rank="2"] .nm { color: #ecc194 !important; }
  body #style-rank[data-rank="2"] .gauge { height: 4px; border-color: rgba(194, 126, 70, 0.56); }
  body #style-rank[data-rank="2"] .gauge i { background: linear-gradient(90deg, #985828, #e0a36a) !important; }

  /* A (3) — Antique gold plate */
  body #style-rank[data-rank="3"] {
    padding: 6px 12px 7px 14px;
    background: linear-gradient(270deg, rgba(28, 22, 13, 0.92), rgba(12, 13, 19, 0.72));
    border: 1px solid rgba(212, 175, 85, 0.34);
    border-right: 3px solid #d9b456;
  }
  body #style-rank[data-rank="3"] .l { font-size: 64px; color: #efd284 !important; }
  body #style-rank[data-rank="3"] .nm { color: #f6e3aa !important; letter-spacing: 0.25em; }
  body #style-rank[data-rank="3"] .gauge { height: 4.5px; border-color: rgba(217, 180, 86, 0.62); }
  body #style-rank[data-rank="3"] .gauge i { background: linear-gradient(90deg, #a67c22, #efd284) !important; }

  /* S (4) — Ember gold & forged crimson trim */
  body #style-rank[data-rank="4"] {
    padding: 7px 13px 8px 16px;
    background: linear-gradient(270deg, rgba(38, 16, 17, 0.94), rgba(14, 12, 18, 0.86));
    border: 1px solid rgba(196, 78, 66, 0.62);
    border-top: 1px solid #d9b456;
    border-right: 4px solid #e0b450;
  }
  body #style-rank[data-rank="4"] .l {
    font-size: 68px;
    color: #f6d47d !important;
    text-shadow: 0 2px 0 #5b1418, 0 4px 10px rgba(0, 0, 0, 0.72) !important;
  }
  body #style-rank[data-rank="4"] .nm { color: #f6c28c !important; letter-spacing: 0.26em; }
  body #style-rank[data-rank="4"] .gauge { height: 5px; border-color: rgba(217, 180, 86, 0.68); }
  body #style-rank[data-rank="4"] .gauge i { background: linear-gradient(90deg, #a82e34, #e6b856) !important; }

  /* SS (5) — Imperial crimson & double gold lines */
  body #style-rank[data-rank="5"] {
    padding: 8px 14px 9px 18px;
    background:
      ${TICKS('rgba(226,190,98,0.68)', 9)},
      linear-gradient(180deg, rgba(44, 13, 19, 0.95) 0%, rgba(16, 10, 14, 0.94) 100%);
    border: 1px solid rgba(212, 175, 85, 0.62);
    border-right: 4px solid #c9333f;
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.58), inset 0 0 0 1px rgba(178, 38, 48, 0.45);
  }
  body #style-rank[data-rank="5"] .l {
    font-size: 70px;
    color: #f8de96 !important;
    text-shadow: 0 2px 0 #6e151d, 0 5px 0 rgba(0, 0, 0, 0.85) !important;
  }
  body #style-rank[data-rank="5"] .nm { color: #ffbbb8 !important; letter-spacing: 0.27em; }
  body #style-rank[data-rank="5"] .gauge { height: 5.5px; border-color: rgba(226, 190, 98, 0.72); }
  body #style-rank[data-rank="5"] .gauge i { background: linear-gradient(90deg, #8e1824, #cf3640 58%, #f0cd6e) !important; }

  /* SSS (6) — Sovereign crimson & antique-gold heraldic crest plaque */
  body #style-rank[data-rank="6"] {
    padding: 9px 15px 10px 20px;
    background:
      ${TICKS('rgba(240,204,104,0.92)', 12)},
      linear-gradient(170deg, rgba(58, 15, 22, 0.96) 0%, rgba(22, 11, 16, 0.96) 62%, rgba(13, 10, 14, 0.96) 100%);
    border: 1px solid #e6c25e;
    border-top: 2px solid #e6c25e;
    border-bottom: 2px solid #e6c25e;
    border-right: 5px solid #e6c25e;
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.68), inset 0 0 0 2px rgba(176, 32, 46, 0.72);
  }
  body #style-rank[data-rank="6"] .l {
    font-size: 74px;
    letter-spacing: -0.04em;
    color: #fff0be !important;
    text-shadow: 0 2px 0 #7a1420, 0 5px 0 #2a070b, 0 7px 14px rgba(0, 0, 0, 0.85) !important;
  }
  body #style-rank[data-rank="6"] .nm { color: #f6dc8d !important; letter-spacing: 0.24em; }
  body #style-rank[data-rank="6"] .gauge { width: 158px; height: 6px; border-color: #e6c25e; }
  body #style-rank[data-rank="6"] .gauge i { background: linear-gradient(90deg, #8f1624 0%, #c9333e 45%, #f3d478 100%) !important; }
  body #style-rank[data-rank="6"] .pay { border-color: #e6c25e; background: #1e130c; color: #fff0bd; }

  /* Style bonus payout plaque (#style-pay[data-rank]) */
  body #style-pay {
    position: fixed;
    text-align: right;
    pointer-events: none;
    z-index: 59;
    padding: 8px 14px 8px 16px;
    border-radius: 2px;
    background: linear-gradient(270deg, #1b1711 0%, #0d0f17 100%);
    border: 1px solid rgba(212, 175, 85, 0.48);
    border-right: 3px solid #d4af52;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.6);
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    filter: none !important;
  }
  body #style-pay[data-rank="4"],
  body #style-pay[data-rank="5"],
  body #style-pay[data-rank="6"] {
    background: linear-gradient(270deg, #2d1218 0%, #120d13 100%);
    border-color: #e2be62;
    border-right-width: 4px;
  }
  body #style-pay .t {
    font: 700 10.5px/1.2 'Plus Jakarta Sans', Inter, sans-serif;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #ded9cd;
  }
  body #style-pay .g {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 2px;
    font: 700 22px/1.2 'Cinzel', Georgia, serif;
    font-variant-numeric: tabular-nums;
    color: #f6dc8d;
    text-shadow: 0 2px 0 rgba(0, 0, 0, 0.85);
  }
  body #style-pay .g::before {
    content: '';
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    background: url('${IC}ui_coin.webp') center/contain no-repeat;
  }

  /* Keep Cove's left-aligned lane balanced with left rail instead of right rail */
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank {
    text-align: left;
    border-right-width: 1px;
    padding-left: 13px;
    padding-right: 16px;
  }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="0"] { border-right-color: transparent; border-left: 2px solid #7f8a9c; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="1"] { background: linear-gradient(90deg, rgba(16, 20, 29, 0.82), transparent); border-right-color: transparent; border-left: 2px solid #aab6c6; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="2"] { background: linear-gradient(90deg, rgba(24, 18, 14, 0.88), rgba(10, 12, 18, 0.25)); border-right-color: transparent; border-left: 3px solid #c27e46; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="3"] { background: linear-gradient(90deg, rgba(28, 22, 13, 0.92), rgba(12, 13, 19, 0.72)); border-right-color: rgba(212, 175, 85, 0.34); border-left: 3px solid #d9b456; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="4"] { background: linear-gradient(90deg, rgba(38, 16, 17, 0.94), rgba(14, 12, 18, 0.86)); border-right-color: rgba(196, 78, 66, 0.62); border-left: 4px solid #e0b450; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="5"] { border-right-color: rgba(212, 175, 85, 0.62); border-left: 4px solid #c9333f; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank[data-rank="6"] { border-right-color: #e6c25e; border-left: 5px solid #e6c25e; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank .gauge { margin: 6px auto 0 0; }
  html body:is(.cr-in-cove,[data-cove-shot="prepare"])[data-cove-shot]:not(.touch-ui) #style-rank .l { transform-origin: 0 70%; }

  /* Per-challenge icon bindings */
${iconRules}

  /* =========================================================================
   * TOUCH / NARROW COMPATIBILITY (do not redesign for phones)
   * ========================================================================= */
  html body.touch-ui #cr-chal-ban {
    top: 8px;
    min-width: 240px;
    max-width: 92vw;
    padding: 5px 10px 6px;
    font-size: 10.5px;
  }
  html body.touch-ui #cr-chal-ban .sc { font-size: 19px; }
  html body.touch-ui #cr-chal-ban .tm { font-size: 14px; }
  html body.touch-ui #cr-chal-n { font-size: 62px; }
  html body.touch-ui #cr-chal-n::before,
  html body.touch-ui #cr-chal-n::after { width: 26px; }
  html body.touch-ui #style-rank { padding: 4px 8px 5px 10px; }
  html body.touch-ui #style-rank .l { font-size: 36px !important; }
  html body.touch-ui #style-rank .gauge { width: 88px; }
  html body.touch-ui #style-rank .pay { font-size: 9.5px; padding: 1px 5px; }
  html body.touch-ui #style-pay { padding: 5px 10px; }
  html body.touch-ui #style-pay .g { font-size: 16px; }
  @media (max-width: 760px) {
    html body #chal-modal .grid { grid-template-columns: 1fr; }
  }
  @media (max-height: 500px) {
    html body #cr-chal-end { top: 50%; padding: 10px 18px; }
    html body #cr-chal-end .coin { width: 58px; height: 58px; margin: 6px auto 3px; }
    html body #cr-chal-end .sc { font-size: 26px; }
    html body #cr-chal-end .acts { margin-top: 9px; }
    html body.touch-ui #style-rank .l { font-size: 28px !important; }
    html body.touch-ui #style-rank .nm { font-size: 9px; letter-spacing: 0.14em; }
    html body.touch-ui #style-rank .gauge { width: 72px; height: 3px; }
  }

  /* =========================================================================
   * REDUCED MOTION
   * ========================================================================= */
  @media (prefers-reduced-motion: reduce) {
    body .cr-chal-go,
    body #chal-modal .c,
    body #chal-modal .c .f button,
    body #cr-chal-n,
    body #cr-chal-end,
    body #cr-chal-end .coin,
    body #cr-chal-end[data-medal="0"] .nm::after,
    body #cr-chal-end .acts button,
    body #style-rank,
    body #style-rank .l,
    body #style-rank .gauge i,
    body #style-pay {
      animation: none !important;
      transition: none !important;
    }
  }
  `;

  const st = document.createElement('style');
  st.id = ID;
  st.textContent = CSS;
  document.head.appendChild(st);
})();
