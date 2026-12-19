/* =============================================================================
 * Chrono-Rift — Hall of Fame (a tab in the Journey panel)
 *
 *  Three boards from the free Cloudflare service (cloud/signal/src/fame.js):
 *   • Top heroes now (level, then Paragon)
 *   • Fastest to Level 50, by play time: the first heroes to get there stay for good
 *   • This week: most levels gained since Monday (resets weekly, so new heroes can win it)
 *  plus the player's own place ("You: #143 · 6 levels to the top 100").
 *  Rift Trials (mmo_trials.js) add: best Trial tier ever, this week's Trial League (Bronze to Chrono,
 *  by share of players, so everyone has a next step), and Champions filtered by class.
 *
 *  Each hero gets a random id (mmoState.fame.id) and counts its own play time (mmoState.fame.play).
 *  The name shown is the CrazyGames username when the player is signed in there, otherwise the
 *  hero's name (filtered again on the server). Nothing is sent with ?notrack in the URL.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const BASE = () => ((window.CR_NET && CR_NET.SIGNAL_URL) || 'https://chrono-rift-signal.sgaidude.workers.dev').replace(/\/$/, '');
  const NOSEND = /[?&]notrack\b/.test(location.search);
  // CrazyGames players get their own boards (the website is friends and testing)
  const SITE = /crazygames/i.test(location.hostname) ? 'cg' : 'web';
  const CAP = 50;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const CLS = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' };
  const clsBadge = (id) => {
    const k = CLS[id] ? id : 'vanguard';
    return `<img class="hf-cls-ic" src="${ICON_BASE}crest_${k}.webp?v=2" alt="" decoding="async"/>${CLS[k]}`;
  };
  const hms = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; };
  const rid = () => { const a = new Uint32Array(3); try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 3; i++) a[i] = Math.random() * 4294967295; } return Array.from(a, (n) => n.toString(36)).join('').slice(0, 20); };

  const CSS = `
  /* ---- Hall of Fame: epic marble & champagne-gold sanctum ---- */
  #cr-journey .hf-wrap { position: relative; overflow: hidden; margin: -4px -4px 0; padding: 8px 8px 6px; border-radius: 3px;
    border: 1px solid rgba(255,255,255,.08);
    background:
      radial-gradient(ellipse at 50% 6%, rgba(240,201,104,.22), transparent 58%),
      radial-gradient(circle at 50% 44%, rgba(212,175,55,.07), transparent 65%),
      linear-gradient(180deg, #16130e 0%, #0b0d14 55%, #080a10 100%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.05), inset 0 0 42px rgba(0,0,0,.62); }
  #cr-journey .hf-rays { position: absolute; left: 50%; top: 145px; width: 420px; height: 420px; margin: -210px 0 0 -210px; pointer-events: none; opacity: .22;
    background: repeating-conic-gradient(from 0deg, rgba(240,201,104,.45) 0deg 8deg, transparent 8deg 24deg);
    -webkit-mask-image: radial-gradient(circle, rgba(0,0,0,.95) 0%, rgba(0,0,0,.4) 42%, transparent 72%);
    mask-image: radial-gradient(circle, rgba(0,0,0,.95) 0%, rgba(0,0,0,.4) 42%, transparent 72%);
    animation: hfSpin 38s linear infinite; }
  @keyframes hfSpin { to { transform: rotate(360deg); } }
  #cr-journey .hf-head { position: relative; z-index: 1; text-align: center; padding: 6px 0 4px; }
  #cr-journey .hf-head .hf-trophy { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #f0c968;
    box-shadow: 0 0 18px rgba(240,201,104,.48); margin-bottom: 4px; }
  #cr-journey .hf-head .ttl { display: flex; align-items: center; justify-content: center; gap: 10px; }
  #cr-journey .hf-head h4 { margin: 0; font: 700 22px/1 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase;
    background: linear-gradient(180deg, #fff6d2 0%, #f0c968 48%, #9c6e22 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 2px 0 rgba(0,0,0,.9)) drop-shadow(0 0 16px rgba(232,194,106,.4)); }
  #cr-journey .hf-head .lau { width: 32px; height: 38px; flex: none; }
  #cr-journey .hf-head .lau.r { transform: scaleX(-1); }
  #cr-journey .hf-head .sub { font: italic 600 11.5px 'Cinzel', serif; letter-spacing: .09em; color: #c4b087; margin-top: 4px; }
  #cr-journey .hf-rule { position: relative; z-index: 1; height: 1px; margin: 9px 16px; background: linear-gradient(90deg, transparent, #a8772a 20%, #f0c968 50%, #a8772a 80%, transparent); }
  #cr-journey .hf-rule::after { content: ''; position: absolute; left: 50%; top: -3.5px; width: 8px; height: 8px; transform: translateX(-50%) rotate(45deg); background: #f3d478; box-shadow: 0 0 10px rgba(240,201,104,.85); }

  #cr-journey .hf-sub { position: relative; z-index: 1; display: flex; justify-content: center; gap: 6px; margin: 0 0 12px; flex-wrap: wrap; }
  #cr-journey .hf-sub button { all: unset; cursor: pointer; padding: 6px 13px; border-radius: 3px; font: 700 11.5px 'Cinzel', serif; letter-spacing: .09em; text-transform: uppercase; color: #9c8e72;
    border: 1px solid rgba(255,255,255,.09); background: rgba(12,15,24,.65); transition: color .15s, border-color .15s, background .15s; }
  #cr-journey .hf-sub button:hover { color: #f0dfad; border-color: rgba(201,164,82,.45); }
  #cr-journey .hf-sub button.on { color: #fff2c6; border-color: rgba(201,164,82,.75); background: linear-gradient(180deg, rgba(201,164,82,.18), rgba(201,164,82,.05)); box-shadow: 0 0 12px rgba(201,164,82,.18); }

  #cr-journey .hf-me { position: relative; z-index: 1; display: flex; align-items: center; gap: 11px; padding: 10px 14px; margin: 0 2px 14px; border-radius: 3px; font-size: 13px; color: #ede3ca;
    background: linear-gradient(135deg, rgba(46,35,16,.55), rgba(14,16,24,.92)); border: 1px solid rgba(255,255,255,.1); border-left: 2px solid #c9a452;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.06), inset 0 0 18px rgba(0,0,0,.45), 0 6px 16px rgba(0,0,0,.35); }
  #cr-journey .hf-me-av { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex: none; border: 1.5px solid #f0c968; box-shadow: 0 0 10px rgba(240,201,104,.35); }
  #cr-journey .hf-me-txt { flex: 1; min-width: 0; }
  #cr-journey .hf-me b { color: #f8e296; font-family: 'Cinzel', serif; }
  #cr-journey .hf-cls { margin-top: -6px; } #cr-journey .hf-cls button { padding: 4px 9px; font-size: 10px; }
  #cr-journey .hf-lg { display: inline-block; padding: 0 7px; border-radius: 9px; border: 1px solid var(--lc); color: var(--lc); font: 700 11px 'Cinzel', serif; letter-spacing: .05em; white-space: nowrap; background: rgba(0,0,0,.25); }
  #cr-journey .hf-lgt { position: relative; z-index: 1; margin: -6px 2px 12px; padding: 6px 10px; border-radius: 3px; background: rgba(0,0,0,.22); border: 1px solid rgba(168,119,42,.18); }
  #cr-journey .hf-lgr { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #c4b79a; padding: 2px 0; }
  #cr-journey .hf-lgr > span:nth-child(2) { flex: 1; } #cr-journey .hf-lgr > span:last-child { color: #e9dcb8; text-transform: capitalize; }
  #cr-journey .hf-chase { font-size: 11.5px; color: #d1c39f; margin-top: 3px; font-style: italic; display: flex; align-items: center; gap: 5px; }
  #cr-journey .hf-chase img { width: 14px; height: 14px; border-radius: 50%; }

  /* The three carved marble & gold plinths */
  #cr-journey .hf-pod { position: relative; z-index: 1; display: flex; align-items: flex-end; justify-content: center; gap: 8px; margin: 14px 0 4px; padding: 0 4px; }
  #cr-journey .hf-pl { flex: 1; max-width: 158px; min-width: 0; text-align: center; position: relative; }
  #cr-journey .hf-pl.p1 { --m: #f3d273; } #cr-journey .hf-pl.p2 { --m: #d5dce6; } #cr-journey .hf-pl.p3 { --m: #d59156; }
  #cr-journey .hf-hero-frame { position: relative; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 6px; }
  #cr-journey .hf-crown { position: absolute; top: -20px; left: 50%; transform: translateX(-50%); width: 28px; height: 28px; border-radius: 50%;
    filter: drop-shadow(0 0 10px rgba(255,218,110,.95)) drop-shadow(0 2px 4px rgba(0,0,0,.85)); z-index: 3; }
  #cr-journey .hf-av { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; display: block;
    border: 2.5px solid var(--m); background: #0e121c;
    box-shadow: 0 0 18px color-mix(in srgb, var(--m) 45%, transparent), 0 6px 14px rgba(0,0,0,.75); }
  #cr-journey .hf-pl.p1 .hf-av { width: 72px; height: 72px; border-width: 3px;
    box-shadow: 0 0 26px rgba(243,210,115,.68), 0 0 8px rgba(255,250,220,.4), 0 8px 18px rgba(0,0,0,.8); }
  #cr-journey .hf-pl.p3 .hf-av { width: 50px; height: 50px; }
  #cr-journey .hf-seal { position: absolute; bottom: -6px; left: 50%; transform: translateX(-50%); min-width: 24px; height: 18px; padding: 0 6px;
    border-radius: 4px; background: linear-gradient(180deg, #fff3c4, var(--m) 55%, #6e4e18); border: 1px solid #1b1408;
    font: 900 10px/16px 'Cinzel', serif; color: #161005; letter-spacing: .5px; box-shadow: 0 2px 6px rgba(0,0,0,.75); z-index: 2; }
  #cr-journey .hf-pl .nm { font: 700 12.5px 'Cinzel', serif; color: #f5ecd6; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2px; }
  #cr-journey .hf-pl.p1 .nm { font-size: 14.5px; color: #fff4cc; text-shadow: 0 0 12px rgba(240,201,104,.55); }
  #cr-journey .hf-pl .cl { font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .11em; text-transform: uppercase; color: #9c8f73; display: flex; align-items: center; justify-content: center; gap: 4px; margin-top: 2px; }
  #cr-journey .hf-cls-ic { width: 14px; height: 14px; border-radius: 50%; object-fit: cover; vertical-align: -2px; margin-right: 4px; border: 1px solid rgba(212,175,55,.45); }
  #cr-journey .hf-pl .stone { position: relative; overflow: hidden; margin-top: 6px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px;
    background: linear-gradient(180deg, #4f473c 0%, #2c2721 52%, #191613 100%); border-top: 2.5px solid var(--m);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.16), inset 0 -12px 18px rgba(0,0,0,.55), 0 8px 16px rgba(0,0,0,.55);
    clip-path: polygon(5% 0, 95% 0, 100% 100%, 0 100%); }
  #cr-journey .hf-pl.p1 .stone { height: 78px; background: linear-gradient(180deg, #5c4d35 0%, #332a1d 52%, #1b1710 100%); }
  #cr-journey .hf-pl.p1 .stone::after { content: ''; position: absolute; inset: -40% -80%; pointer-events: none;
    background: linear-gradient(115deg, transparent 42%, rgba(255,244,196,.22) 50%, transparent 58%);
    animation: hfShimmer 4.5s ease-in-out infinite; }
  @keyframes hfShimmer { 0%, 55% { transform: translateX(-85%); } 100% { transform: translateX(85%); } }
  #cr-journey .hf-pl.p2 .stone { height: 56px; } #cr-journey .hf-pl.p3 .stone { height: 42px; }
  #cr-journey .hf-pl .num { font: 900 20px/1 'Cinzel', serif; color: rgba(0,0,0,.58); text-shadow: 0 1px 0 rgba(255,255,255,.16); }
  #cr-journey .hf-pl.p1 .num { font-size: 28px; }
  #cr-journey .hf-pl .val { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: var(--m); letter-spacing: .04em; }
  #cr-journey .hf-pod-base { position: relative; z-index: 1; height: 7px; margin: 0 2px 12px; border-top: 1px solid rgba(212,175,55,.35);
    background: linear-gradient(180deg, #3c352c, #171410); box-shadow: 0 5px 12px rgba(0,0,0,.6); }

  /* The gilded ledger */
  #cr-journey .hf-row { position: relative; z-index: 1; display: flex; align-items: center; gap: 10px; padding: 8px 10px; font-size: 13px; border-bottom: 1px solid rgba(168,119,42,.22); border-radius: 6px; margin-bottom: 2px; }
  #cr-journey .hf-row .r { width: 28px; text-align: center; font: 700 13.5px 'Cinzel', serif; color: #9c8f73; }
  #cr-journey .hf-row.g1 .r { color: #f0c968; } #cr-journey .hf-row.g2 .r { color: #cfd6e0; } #cr-journey .hf-row.g3 .r { color: #d08c52; }
  #cr-journey .hf-row .row-av { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; flex: none; border: 1px solid rgba(212,175,55,.45); background: #0e121c; }
  #cr-journey .hf-row .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 13px 'Cinzel', serif; color: #efe6cf; }
  #cr-journey .hf-row .n small { font: 600 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .09em; text-transform: uppercase; color: #9c8f73; margin-left: 8px; }
  #cr-journey .hf-row .v { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #f0cf7b; padding: 2px 8px; border-radius: 3px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); white-space: nowrap; }
  #cr-journey .hf-row.me { background: linear-gradient(90deg, rgba(232,194,106,.2), rgba(232,194,106,.04)); box-shadow: inset 3px 0 0 #f0c968; }
  #cr-journey .hf-empty { padding: 18px 12px; text-align: center; color: #b7a37a; font: italic 600 13px/1.6 'Cinzel', serif; }
  #cr-journey .hf-t { font: 700 10.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; color: #e8c26a; margin-left: 7px; font-style: normal; }
  #cr-journey .hf-pl .hf-t { display: block; margin: 1px 0 0; }
  #cr-journey .hf-foot { position: relative; z-index: 1; text-align: center; font: italic 600 11px 'Cinzel', serif; color: #948668; margin: 10px 0 2px; letter-spacing: .04em; }

  /* trophy in the top-right icon row (desktop #ui-quick, phones #mmo-quick) */
  #ui-quick [data-a="fame"], #mmo-quick [data-a="fame"] { position: relative; }
  #ui-quick [data-a="fame"] svg, #mmo-quick [data-a="fame"] svg { overflow: visible; }
  [data-a="fame"] .rk { position: absolute; right: -3px; bottom: -2px; min-width: 15px; height: 15px; padding: 0 3px; box-sizing: border-box; border-radius: 3px;
    font: 800 9.5px/15px 'Plus Jakarta Sans', Inter, sans-serif; text-align: center; color: #1a1406; background: linear-gradient(180deg, #ffe7a3, #e8c26a);
    box-shadow: 0 1px 3px rgba(0,0,0,.6); pointer-events: none; display: none; }
  [data-a="fame"].ranked .rk { display: block; }
  [data-a="fame"].top1 svg { fill: rgba(232,194,106,.35); stroke: #ffd56b !important; filter: drop-shadow(0 0 6px rgba(255,213,107,.8)); }
  [data-a="fame"].pulse { animation: crFamePulse 1s ease 4; }
  @keyframes crFamePulse { 0%,100% { box-shadow: 0 0 0 0 rgba(255,213,107,0); } 50% { box-shadow: 0 0 0 3px rgba(255,213,107,.55), 0 0 18px rgba(255,213,107,.7); } }

  /* rank-up banner */
  #cr-fame-up { position: fixed; left: 50%; top: calc(18% + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 47; pointer-events: none; text-align: center;
    padding: 14px 28px 16px; border-radius: 3px; width: max-content; max-width: 90vw; color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    background: radial-gradient(ellipse at 50% 0%, rgba(243,210,115,.22), rgba(11,14,23,.97) 72%); border: 1px solid rgba(154,164,184,.25); border-top: 2px solid #c9a452;
    box-shadow: 0 0 0 1px rgba(4,5,9,.92), 0 16px 44px rgba(0,0,0,.72), inset 0 1px 0 rgba(255,245,210,.12);
    animation: crFameIn .5s cubic-bezier(.2,1.6,.4,1); }
  #cr-fame-up .t { display: flex; align-items: center; justify-content: center; gap: 8px; font: 600 12px 'Cinzel', serif; letter-spacing: .2em; color: #f6dc8f; }
  #cr-fame-up .t img { width: 20px; height: 20px; border-radius: 50%; border: 1px solid #f0c968; }
  #cr-fame-up .r { font: 600 36px/1.1 'Cinzel', serif; color: #fff6d2; text-shadow: 0 0 18px rgba(255,213,107,.55); margin: 4px 0; }
  #cr-fame-up .s { font-size: 13px; font-weight: 700; color: #e9e4d8; }
  #cr-fame-up.lost { border-color: #ff7a6b; box-shadow: 0 14px 40px rgba(0,0,0,.65), 0 0 32px rgba(255,122,107,.35); background: radial-gradient(ellipse at 50% 0%, rgba(255,122,107,.24), rgba(16,8,10,.96) 72%); }
  #cr-fame-up.lost .t { color: #ff9d8f; }
  @keyframes crFameIn { 0% { opacity: 0; transform: translateX(-50%) scale(.6); } 100% { opacity: 1; transform: translateX(-50%) scale(1); } }`;

  // gold-leaf laurel branch and rank crests (drawn, not emoji, so they look the same everywhere)
  const LAUREL = '<svg class="lau" viewBox="0 0 34 40" aria-hidden="true"><defs><linearGradient id="hfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#e8c26a"/><stop offset="1" stop-color="#9a6b22"/></linearGradient></defs>' +
    '<path d="M27 38 C14 33 7 22 9 4" fill="none" stroke="url(#hfg)" stroke-width="1.6" stroke-linecap="round"/>' +
    [[9, 6, -30], [8, 12, -20], [9, 18, -10], [11, 24, 5], [15, 29, 20], [20, 33, 35]].map(([x, y, a]) => `<ellipse cx="${x - 4}" cy="${y}" rx="4.2" ry="1.9" transform="rotate(${a} ${x} ${y})" fill="url(#hfg)"/><ellipse cx="${x + 4}" cy="${y - 1}" rx="4.2" ry="1.9" transform="rotate(${-a - 40} ${x} ${y})" fill="url(#hfg)" opacity=".85"/>`).join('') + '</svg>';
  const METAL = [['#fff3c4', '#f0c968', '#8a5e1c'], ['#ffffff', '#cfd6e0', '#6b7482'], ['#ffd6ad', '#d08c52', '#6e3f1c']];
  const crest = (i) => { const [a, b, c] = METAL[i]; const id = 'hfc' + i; return `<svg class="crest" viewBox="0 0 60 70" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>` +
    (i === 0 ? `<path d="M14 14 L19 4 L25 11 L30 2 L35 11 L41 4 L46 14 Z" fill="url(#${id})" stroke="#3a2708" stroke-width="1"/>` : '') +
    `<path d="M30 14 L52 21 L50 42 C48 54 39 62 30 67 C21 62 12 54 10 42 L8 21 Z" fill="url(#${id})" stroke="#2a1c06" stroke-width="1.4"/>` +
    `<path d="M30 19 L47 24.5 L45.5 41.5 C44 51 37 57.5 30 61.5 C23 57.5 16 51 14.5 41.5 L13 24.5 Z" fill="#1a130a" opacity=".82"/>` +
    `<text x="30" y="${i === 0 ? 47 : 47}" text-anchor="middle" font-family="Cinzel, serif" font-weight="900" font-size="${i === 0 ? 19 : 17}" fill="url(#${id})">${['I', 'II', 'III'][i]}</text></svg>`; };

  const TROPHY = '<svg viewBox="0 0 24 24"><path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5v1.5A3 3 0 0 0 7.8 10.4M16.5 6h3v1.5a3 3 0 0 1-3.3 2.9"/><path d="M12 14v3.5M8.5 20.5h7M9.5 17.5h5"/></svg>';
  const orig = {};
  ['renderJourney', 'gainXP', 'updateMMOWorld'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    fameState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.fame) {
        // heroes from before the Hall of Fame: an estimate of their play time so far (2 min a level),
        // so they aren't flagged; they can't enter "fastest to 50" unless they reach 50 from here
        const L = this.player.level || 1;
        S.fame = { id: rid(), play: L > 1 ? (L - 1) * 120 : 0 };
      }
      return S.fame;
    },

    async fameName() {
      try {
        const sdk = window.CrazyGames && CrazyGames.SDK;
        if (sdk && sdk.user && sdk.user.isUserAccountAvailable) {
          const u = await sdk.user.getUser();
          if (u && u.username) return String(u.username);
        }
      } catch (e) { /* not signed in on CrazyGames */ }
      return this.player.name || '';
    },

    async famePost() {
      if (NOSEND || !this.isInWorld || !window.fetch) return;
      if (window.CR_ACCOUNT && CR_ACCOUNT.playing && (CR_ACCOUNT.playing.prologue || CR_ACCOUNT.playing.fresh)) return;
      const F = this.fameState(); if (!F) return;
      const P = this.mmoState.paragon || {};
      const body = { id: F.id, name: await this.fameName(), cls: this.player.classId, lvl: this.player.level || 1, par: P.lv || 0, play: Math.round(F.play), host: location.hostname };
      const T = this.trials ? this.trials() : null;
      if (T && T.best > 0) Object.assign(body, { tr: T.best, trt: T.bestLeft || 0, trw: T.wbest || 0, trwk: T.wk });
      // World Tiers (highest unlocked) and Chrono gear (pieces owned, attunement added up)
      try {
        const W = this.mmoState.wtier;
        if ((this.player.level || 1) >= CAP && W && W.max >= 2) body.wt = W.max;
        let ch = 0, cha = 0;
        const S = this.mmoState, add = (it) => { if (it && it.rarity === 'chrono') { ch++; cha += it.attune || 0; } };
        Object.keys(S.equip || {}).forEach((k) => add(S.equip[k])); (S.bag || []).forEach(add);
        if (ch) Object.assign(body, { ch, cha });
        const DP = S.depths;                                                  // Rift Depths: deepest floor
        if ((this.player.level || 1) >= CAP && DP && DP.best > 0) body.dp = DP.best;
      } catch (e) { /* older saves */ }
      try { await fetch(BASE() + '/fame', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' }, mode: 'cors', keepalive: true }); } catch (e) { /* offline */ }
    },

    async fameLoad() {
      const F = this.fameState();
      try {
        const r = await fetch(BASE() + '/fame?id=' + encodeURIComponent(F ? F.id : '') + '&site=' + SITE, { mode: 'cors' });
        const D = await r.json();
        this._fame = D; this._fameAt = Date.now();
        this.fameRankChange(D);
        try { if (this.trialLeagueSeen) this.trialLeagueSeen(D); } catch (e) { /* trials off */ }
      } catch (e) { if (!this._fame || this._fame.err) this._fame = { err: true }; }
      this.fameHud();
      if (this._jTab === 'fame') this.renderJourney();
    },

    // ---- the trophy in the top-right icon row; the rank sits on it as a small gold number ----
    fameHud() {
      if (!document.getElementById('cr-fame-css')) { const st = document.createElement('style'); st.id = 'cr-fame-css'; st.textContent = CSS; document.head.appendChild(st); }
      const D = this._fame || {}, me = D.me;
      [['ui-quick', 'gacha'], ['mmo-quick', 'chat']].forEach(([id, before]) => {
        const bar = document.getElementById(id); if (!bar) return;
        let b = bar.querySelector('[data-a="fame"]');
        if (!b) {
          b = document.createElement('button');
          b.dataset.a = 'fame'; b.dataset.tip = 'Hall of Fame'; b.setAttribute('aria-label', 'Hall of Fame');
          b.innerHTML = TROPHY + '<span class="rk"></span>';
          b.addEventListener('click', (e) => { e.stopPropagation(); if (this.audio) this.audio.init(); if (this.closeModals) this.closeModals(); this._fameBoard = 'top'; if (this.openJourney) this.openJourney('fame'); });
          // desktop: just before the divider (next to the Rift Cache gem); phones: before chat
          const ref = id === 'ui-quick' ? bar.querySelector('.sep') : bar.querySelector(`[data-a="${before}"]`);
          bar.insertBefore(b, ref || null);
        }
        const rk = b.querySelector('.rk');
        const txt = me ? (me.rank > 999 ? '999+' : String(me.rank)) : '';
        if (rk.textContent !== txt) rk.textContent = txt;
        b.classList.toggle('ranked', !!me);
        b.classList.toggle('top1', !!(me && me.rank === 1));
        const tip = me ? (me.rank === 1 ? 'Hall of Fame: you are #1!' : `Hall of Fame: #${me.rank}${me.next && me.next.gap > 0 ? `, ${me.next.gap} level${me.next.gap === 1 ? '' : 's'} to catch ${me.next.name}` : ''}`) : 'Hall of Fame';
        b.dataset.tip = tip; b.setAttribute('aria-label', tip);
      });
    },

    // news (rank change, new title): the trophy pulses for a few seconds
    fameExpand() {
      document.querySelectorAll('[data-a="fame"]').forEach((b) => { if (!b.classList.contains('pulse')) {
          b.classList.add('pulse');
          setTimeout(() => b.classList.remove('pulse'), 4050);
        } });
    },

    // climbed, reached #1, or lost #1: a big banner
    fameRankChange(D) {
      const me = D && D.me; if (!me) return;
      const F = this.fameState(), prev = this._fameRank;
      this._fameRank = me.rank;
      if (F && (!F.best || me.rank < F.best)) F.best = me.rank;
      if (!prev || prev === me.rank) return;
      if (me.rank < prev) {
        if (me.rank === 1) this.fameBanner('NEW CHAMPION', '👑 #1', 'You are the top hero in the Hall of Fame!');
        else this.fameBanner('RANK UP', `#${prev} → #${me.rank}`, me.next ? `Next: catch ${esc(me.next.name)}${me.next.gap > 0 ? ` (${me.next.gap} level${me.next.gap === 1 ? '' : 's'})` : ''}` : 'Keep climbing!');
      } else if (prev === 1) {
        const lead = D.top && D.top[0];
        this.fameBanner('YOU LOST #1', `#1 → #${me.rank}`, `${lead ? esc(lead.name) + ' took the crown.' : 'Someone passed you.'} Take it back!`, true);
      }
    },

    fameBanner(t, r, s, lost) {
      if (this.holdEpisodeNotices?.()) {
        this.episodeNotices().rank = [t, r, s, lost];
        return;
      }
      if (this._op || this.cutsceneActive) return;
      document.querySelectorAll('#cr-fame-up').forEach((x) => x.remove());
      // another card is up (daily, welcome back, level-up…): just light up the button instead
      const busy = this.isAnyModalOpen || !!document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-journey.on, #cr-bye, #cr-asc');
      if (busy) { this.fameExpand(); return; }
      const c = document.createElement('div'); c.id = 'cr-fame-up'; if (lost) c.className = 'lost';
      c.innerHTML = `<div class="t"><img src="${ICON_BASE}ui_trophy.webp" alt=""/>${t}</div><div class="r">${r}</div><div class="s">${s}</div>`;
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 4200);
      this.fameExpand();
      if (this.haptic) this.haptic([20, 40, 30]);
      try { if (this.audio && this.audio.playUI) this.audio.playUI('open'); } catch (e) { /* audio */ }
    },

    renderJourney() {
      const j = document.getElementById('cr-journey');
      if (j && !j.querySelector('[data-tab="fame"]')) {
        if (!document.getElementById('cr-fame-css')) { const st = document.createElement('style'); st.id = 'cr-fame-css'; st.textContent = CSS; document.head.appendChild(st); }
        const t = document.createElement('button'); t.className = 'tab'; t.dataset.tab = 'fame'; t.textContent = '🏆 Hall of Fame';
        j.querySelector('.tabs').appendChild(t);
        j.addEventListener('click', (e) => {
          const c = e.target.closest('[data-hfc]'); if (c) { e.stopPropagation(); this._fameCls = c.dataset.hfc || ''; this.renderJourney(); return; }
          const b = e.target.closest('[data-hf]'); if (b) { e.stopPropagation(); this._fameBoard = b.dataset.hf; this.renderJourney(); }
        });
      }
      if (this._jTab !== 'fame') return orig.renderJourney.apply(this, arguments);
      // let the other tabs set themselves up (Paragon adds its button there), then draw this one
      this._jTab = 'sets'; try { orig.renderJourney.apply(this, arguments); } finally { this._jTab = 'fame'; }
      j.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === 'fame'));
      const body = j.querySelector('.body');
      if (!this._fame || Date.now() - (this._fameAt || 0) > 60000) {
        if (!this._fameBusy) { this._fameBusy = true; this.famePost().finally(() => this.fameLoad().finally(() => { this._fameBusy = false; })); }
        if (!this._fame) { body.innerHTML = '<div class="hf-empty">Loading the Hall of Fame…</div>'; return; }
      }
      const D = this._fame, tab = this._fameBoard || 'top';
      if (D.err) { body.innerHTML = '<div class="hf-empty">The Hall of Fame can\'t be reached right now. Try again in a moment.</div>'; return; }
      const TR = window.CR_TRIALS && !CR_TRIALS.off ? CR_TRIALS : null;
      const sub = [['top', 'Champions'], ...(TR ? [['trial', 'Rift Trials'], ['league', 'League']] : []), ['wtier', 'World Tiers'], ['chrono', 'Chrono'], ['depths', 'Depths'], ['fast', 'First to 50'], ['week', 'This Week']].map(([k, l]) => `<button data-hf="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
      const me = D.me;
      const myCls = CLS[this.player && this.player.classId] ? this.player.classId : 'vanguard';
      const chase = me ? (me.rank === 1 ? `<img src="${ICON_BASE}ui_crown.webp" alt=""/>You hold the Crown. Every level defends #1.` : me.next ? `Next rival: <b>${esc(me.next.name)}</b>, ${me.next.gap > 0 ? `${me.next.gap} level${me.next.gap === 1 ? '' : 's'} ahead` : 'one level away to overtake'}` : '') : '';
      let meLine = me ? `<div class="hf-me"><img class="hf-me-av" src="${ICON_BASE}portrait_${myCls}.webp?v=4" alt=""/><div class="hf-me-txt">Standing: <b>#${me.rank}</b> · ${esc(me.name)} · Level ${me.lvl}${me.par ? ` · Paragon ${me.par}` : ''}${me.rank > 100 && me.toTop100 ? ` · <b>${me.toTop100}</b> level${me.toTop100 === 1 ? '' : 's'} to top 100` : ''}${chase ? `<div class="hf-chase">${chase}</div>` : ''}</div></div>`
        : `<div class="hf-me"><img class="hf-me-av" src="${ICON_BASE}portrait_${myCls}.webp?v=4" alt=""/><div class="hf-me-txt">Earn XP or ascend to carve your name into the Hall of Fame. Can you claim <b>#1</b>?</div></div>`;
      const ttl = (r) => { const t = this.ascTitleFor ? this.ascTitleFor(r.lvl, r.par) : null; return t ? `<em class="hf-t">${t.icon} ${esc(t.name)}</em>` : ''; };
      const isMe = (r) => me && r.name === me.name && (r.lvl == null || r.lvl === me.lvl);
      const clsKey = (id) => (CLS[id] ? id : 'vanguard');
      const rows = (list, val, from) => (list && list.length > (from || 0) ? list.slice(from || 0).map((r, k) => { const i = k + (from || 0); return `<div class="hf-row g${i + 1}${isMe(r) ? ' me' : ''}"><span class="r">${i + 1}</span><img class="row-av" src="${ICON_BASE}portrait_${clsKey(r.cls)}.webp?v=4" alt="" decoding="async"/><span class="n">${esc(r.name)}${ttl(r)}<small>${clsBadge(r.cls)}</small></span><span class="v">${val(r)}</span></div>`; }).join('') : '');
      const podium = (list, val) => {
        const roman = ['I', 'II', 'III'];
        const cell = (r, i) => r ? `<div class="hf-pl p${i + 1}"><div class="hf-hero-frame">${i === 0 ? `<img class="hf-crown" src="${ICON_BASE}ui_crown.webp" alt=""/>` : ''}<img class="hf-av" src="${ICON_BASE}portrait_${clsKey(r.cls)}.webp?v=4" alt="" decoding="async"/><span class="hf-seal">${roman[i]}</span></div><div class="nm">${esc(r.name)}</div>${ttl(r)}<div class="cl">${clsBadge(r.cls)}</div><div class="stone"><span class="num">${roman[i]}</span><span class="val">${val(r)}</span></div></div>`
          : `<div class="hf-pl p${i + 1}" style="opacity:.35"><div class="hf-hero-frame">${crest(i)}</div><div class="nm">—</div><div class="cl">unclaimed</div><div class="stone"><span class="num">${roman[i]}</span></div></div>`;
        return `<div class="hf-pod">${cell(list[1], 1)}${cell(list[0], 0)}${cell(list[2], 2)}</div><div class="hf-pod-base"></div>`;
      };
      let list = '';
      const lv = (r) => `Lv ${r.lvl}${r.par ? ` · P${r.par}` : ''}`;
      const av = `<img class="hf-me-av" src="${ICON_BASE}portrait_${myCls}.webp?v=4" alt=""/>`;
      const T = this.trials ? this.trials() : null;
      const LG = TR ? (id) => TR.LEAGUES.find((x) => x.id === id) : () => null;
      const lgBadge = (id) => { const l = LG(id); return l ? `<span class="hf-lg" style="--lc:${l.col}">${l.icon} ${l.name}</span>` : ''; };
      const fcls = this._fameCls || '';
      if (tab === 'top' && fcls && D.cls) {
        const L = D.cls[fcls] || [];
        list = L.length ? podium(L, lv) + rows(L, lv, 3) : `<div class="hf-empty">No ${CLS[fcls]} has been carved here yet.</div>`;
        if (me && me.cls === fcls && me.clsRank) meLine = `<div class="hf-me">${av}<div class="hf-me-txt">Among ${CLS[fcls]}s: <b>#${me.clsRank}</b> · ${esc(me.name)} · Level ${me.lvl}${me.par ? ` · Paragon ${me.par}` : ''}</div></div>`;
      } else if (tab === 'trial') {
        const tv = (r) => `Tier ${r.tr}`;
        list = D.trial && D.trial.length ? podium(D.trial, tv) + rows(D.trial, tv, 3) : '<div class="hf-empty">No Rift Trial has been cleared yet.<br>From Level 30, open one from the quest tracker.</div>';
        const mt = me && me.trial, nx = T && TR.MILESTONES.find((x) => x.t > T.best);
        meLine = `<div class="hf-me">${av}<div class="hf-me-txt">${T && T.best ? `Best: <b>Tier ${T.best}</b>${mt ? ` · <b>#${mt.rank}</b> all-time` : ''}` : (this.trialUnlocked && this.trialUnlocked() ? 'Clear a Rift Trial to carve your tier here.' : `Rift Trials unlock at Level ${TR.UNLOCK}.`)}` +
          `${nx ? `<div class="hf-chase">Next milestone: <b>Tier ${nx.t}</b>, earned by everyone who gets there</div>` : ''}</div></div>`;
      } else if (tab === 'league') {
        const tv = (r) => `Tier ${r.trw}`;
        list = D.trweek && D.trweek.length ? rows(D.trweek, tv) : '<div class="hf-empty">No Trial cleared yet this week.<br>Clear any Trial to join a league.</div>';
        const ml = me && me.league;
        let txt;
        if (ml && ml.id) {
          const nl = ml.next && LG(ml.next.id);
          txt = `This week: <b>Tier ${ml.tier}</b> · ${lgBadge(ml.id)} · #${ml.rank} of ${ml.n} (top ${ml.pct}%)` +
            `<div class="hf-chase">${nl ? `Clear <b>Tier ${ml.next.tier}</b> to reach ${lgBadge(nl.id)}` : 'You are in the top league. Hold it until Monday!'}</div>`;
        } else txt = `Clear any Rift Trial this week to join the ${lgBadge('bronze')} league${ml && ml.n ? ` (${ml.n} heroes this week)` : ''}.`;
        const pay = TR.LEAGUES.map((l) => `<div class="hf-lgr">${lgBadge(l.id)}<span>${l.id === 'bronze' ? 'any clear' : l.id === 'chrono' ? 'top 1% or #1' : l.id === 'diamond' ? 'top 5% or top 3' : `top ${Math.round(l.share * 100)}%`}</span><span>${l.rar} · ${l.sig} sigils · ${l.shards} 💠</span></div>`).join('');
        meLine = `<div class="hf-me">${av}<div class="hf-me-txt">${txt}</div></div><div class="hf-lgt">${pay}</div>`;
      } else if (tab === 'wtier') {
        const WB = [[50, '#ffd36b'], [25, '#ff5a6e'], [10, '#b98cff'], [2, '#7fd8ff']];
        const wcol = (t) => (WB.find((x) => t >= x[0]) || WB[3])[1];
        const tv = (r) => `<span style="color:${wcol(r.wt)};text-shadow:0 0 8px ${wcol(r.wt)}">🌍 Tier ${r.wt}</span>`;
        list = D.wtier && D.wtier.length ? podium(D.wtier, tv) + rows(D.wtier, tv, 3) : `<div class="hf-empty">No World Tier has been opened yet.<br>Reach Level ${CAP}, then beat a boss on your highest tier to open the next.</div>`;
        const W = this.mmoState && this.mmoState.wtier, mw = me && me.wt;
        meLine = `<div class="hf-me">${av}<div class="hf-me-txt">${W && W.max >= 2 && (this.player.level || 1) >= CAP ? `Highest: <b>World Tier ${W.max}</b>${mw ? ` · <b>#${mw.rank}</b>` : ''}<div class="hf-chase">${this.wtGoalText ? esc(this.wtGoalText()) : `Beat a boss on Tier ${W.max} to open Tier ${W.max + 1}`}</div>` : `World Tiers open at Level ${CAP}.`}</div></div>`;
      } else if (tab === 'chrono') {
        const cv = (r) => `<span style="color:#4ff3e6;text-shadow:0 0 8px rgba(79,243,230,.6)">⌛ ${r.ch} piece${r.ch === 1 ? '' : 's'}${r.cha ? ` · attuned ${r.cha}` : ''}</span>`;
        list = D.chrono && D.chrono.length ? podium(D.chrono, cv) + rows(D.chrono, cv, 3) : '<div class="hf-empty">No hero owns Chrono gear yet.<br>Rift Incursion chests, Rift Trials at Tier 20+ and Chrono Infusion at the Forge make it.</div>';
        const mc = me && me.ch;
        meLine = `<div class="hf-me">${av}<div class="hf-me-txt">${mc ? `Your Chrono gear: <b>${mc.n} piece${mc.n === 1 ? '' : 's'}</b>${mc.att ? `, attuned ${mc.att}` : ''} · <b>#${mc.rank}</b>` : 'Own a Chrono piece to carve your name here.'}<div class="hf-chase">Chrono is the tier above Mythic. It rises with your World Tier.</div></div></div>`;
      } else if (tab === 'depths') {
        const dv = (r) => `<span style="color:#8affc1;text-shadow:0 0 8px rgba(138,255,193,.55)">🕳 Floor ${r.dp}</span>`;
        list = D.depths && D.depths.length ? podium(D.depths, dv) + rows(D.depths, dv, 3) : `<div class="hf-empty">No hero has gone down the Rift Depths yet.<br>Reach Level ${CAP} and descend from the quest tracker.</div>`;
        const DP = this.mmoState && this.mmoState.depths, md = me && me.dp;
        meLine = `<div class="hf-me">${av}<div class="hf-me-txt">${DP && DP.best ? `Deepest: <b>Floor ${DP.best}</b>${md ? ` · <b>#${md.rank}</b>` : ''}<div class="hf-chase">Every 5th floor is a checkpoint. Boss floors drop Chrono loot.</div>` : (this.player.level || 1) >= CAP ? 'Descend into the Rift Depths to carve your floor here.' : `The Rift Depths open at Level ${CAP}.`}</div></div>`;
      } else if (tab === 'top') list = D.top && D.top.length ? podium(D.top, lv) + rows(D.top, lv, 3) : '<div class="hf-empty">No names are carved here yet.<br>The first hero to rise takes the crown.</div>';
      else if (tab === 'fast') list = D.fast && D.fast.length ? podium(D.fast, (r) => hms(r.t50)) + rows(D.fast, (r) => hms(r.t50), 3) : `<div class="hf-empty">No hero has reached Level ${CAP} yet.<br>The first to get there are carved here for good, fastest first.</div>`;
      else list = rows(D.week, (r) => `+${r.gain} level${r.gain === 1 ? '' : 's'}`) || '<div class="hf-empty">No levels gained yet this week.<br>The board resets every Monday.</div>';
      const note = tab === 'fast' ? 'Ranked by time played, not days. Heroes stay here for good.' : tab === 'week' ? 'Levels and Paragon levels gained since Monday. Resets weekly.'
        : tab === 'trial' ? 'Highest Rift Trial tier ever cleared, then time to spare. Milestones at tiers 5, 10, 15, 20, 30, 40, 50, 75 and 100.'
        : tab === 'wtier' ? 'Highest World Tier unlocked. Ties go to whoever got there first.'
        : tab === 'depths' ? 'Deepest Rift Depths floor reached. Ties go to whoever got there first.'
        : tab === 'chrono' ? 'Most Chrono pieces owned, then attunement. Ties go to whoever made Chrono first.'
        : tab === 'league' ? 'Best Trial tier this week. Your league pays out after the Monday reset, then everyone starts again.' : 'Level, then Paragon level.';
      const clsBar = tab === 'top' && D.cls ? `<div class="hf-sub hf-cls">${[['', 'All'], ...Object.keys(CLS).map((k) => [k, CLS[k]])].map(([k, l]) => `<button data-hfc="${k}" class="${k === fcls ? 'on' : ''}">${l}</button>`).join('')}</div>` : '';
      const head = `<div class="hf-head"><img class="hf-trophy" src="${ICON_BASE}ui_trophy.webp" alt=""/><div class="ttl">${LAUREL}<h4>Hall of Fame</h4><span style="display:contents">${LAUREL.replace('class="lau"', 'class="lau r"')}</span></div><div class="sub">The greatest heroes of Ashenvale</div></div><div class="hf-rule"></div>`;
      body.innerHTML = `<div class="hf-wrap"><div class="hf-rays" aria-hidden="true"></div>${head}<div class="hf-sub">${sub}</div>${clsBar}${meLine}<div>${list}</div><div class="hf-foot">${note}</div></div>`;
    },

    gainXP() {
      const L0 = this.player.level, P0 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      const r = orig.gainXP.apply(this, arguments);
      const P1 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      if (this.player.level > L0 || P1 > P0) {
        this.famePost().then(() => { this._fameAt = 0; return this.fameLoad(); });
        // every 5 levels: where the hero stands now
        if (this.player.level > L0 && this.player.level % 5 === 0 && this.player.level >= 5) setTimeout(() => this.fameToast(), 6000);
      }
      return r;
    },

    async fameToast() {
      await this.fameLoad();
      const me = this._fame && this._fame.me; if (!me || !this.showLootToast) return;
      this.showLootToast(`🏆 Hall of Fame: you're #${me.rank}! Open the Journey to see the top heroes`);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this.isInWorld || document.visibilityState !== 'visible') return;
      const F = this.fameState(); if (!F) return;
      F.play += Math.min(dt, 0.5);
      // register once per session after a minute in the world (heroes that don't level today still show)
      this._fameReg = (this._fameReg || 0) + dt;
      if (this._fameReg > 60 && !this._fameRegDone) { this._fameRegDone = true; this.famePost().then(() => this.fameLoad()); }
      // the HUD button: shown once the first fight is over, refreshed every 3 minutes (someone may have passed you)
      const st = this.mmoState.opening, ok = !this._op && !(st && st.stage < 3 && (this.player.level || 1) <= 1);
      document.body.classList.toggle('cr-fame-ok', ok);
      if (ok && !this._fameHudInit) { this._fameHudInit = true; this.fameHud(); this._fameNext = 4; }
      // the icon row can be rebuilt (account switch, mobile layout): re-add the trophy now and then
      this._fameIconT = (this._fameIconT || 0) - dt;
      if (ok && this._fameIconT <= 0) { this._fameIconT = 3; if (!document.querySelector('#ui-quick [data-a="fame"]') || (document.getElementById('mmo-quick') && !document.querySelector('#mmo-quick [data-a="fame"]'))) this.fameHud(); }
      this._fameNext = (this._fameNext == null ? 4 : this._fameNext) - dt;
      if (ok && this._fameNext <= 0 && !this._fameBusy) { this._fameNext = 180; this._fameBusy = true; this.fameLoad().finally(() => { this._fameBusy = false; }); }
    }
  });
})();
