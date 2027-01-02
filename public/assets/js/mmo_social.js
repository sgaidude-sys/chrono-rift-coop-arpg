/* =============================================================================
 * Chrono-Rift — loot loop, social presence, live title screen
 *
 *  1) Loot orbs: every drop (mobs, elites, bosses, chests) bursts out as a glowing
 *     orb that arcs, bounces and settles, then raises a rarity light pillar
 *     (Common → Mythic). Within 4 m it magnetises into the hero with a rarity-pitched
 *     chime; pickups land in a slim side-screen loot feed.
 *  2) Social: remote heroes are rendered from a snapshot buffer (sender timestamps,
 *     per-peer clock offset, ~110 ms interpolation delay, Hermite position, shortest-arc
 *     yaw, short extrapolation) so movement, rolls and parries look smooth. Remote rolls
 *     play at the local roll speed and remote Perfect Parries spark. Chat bubbles are
 *     translucent, pop in and drift away. Emote wheel on [T] (hold, aim, release):
 *     Wave / Sit / Cheer, synced through the player-state payload. Talents move to [K].
 *  3) Title screen: before you spawn, the camera glides around the live world behind a
 *     minimalist title ("Click to Enter World"); meanwhile every VFX shader is compiled
 *     with renderer.compile() so the first skill cast never hitches.
 * ============================================================================= */
(function () {
  'use strict';
  const M = window.MMO || {};
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }';
  const TU = window.TERRAIN_UNIFORMS || {};
  const RAR = {};
  (M.RARITIES || []).forEach((r, i) => { RAR[r.id] = Object.assign({ idx: i }, r); });
  const PILLAR_H = { common: 2.6, uncommon: 5.0, rare: 9.2, epic: 14.5, legendary: 23.0, mythic: 28.0, chrono: 32.0 };
  const PILLAR_ACCENT = {
    common: 0xffffff, uncommon: 0x9cffc8, rare: 0x9ce2ff, epic: 0xf0b8ff,
    legendary: 0xfff0a0, mythic: 0xffc848, chrono: 0xffdc70
  };
  const CHIME = { gold: 1.5, common: 1.35, uncommon: 1.25, rare: 1.12, epic: 1.0, legendary: 0.9, mythic: 0.82, chrono: 0.74 };
  const INTERP_MS = 110;
  const IS_LOW_FX = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    || new URLSearchParams(location.search).get('fx') === 'low';

  const CSS = `
  #loot-feed { position: fixed; right: 18px; top: 34%; z-index: 40; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: none; width: 340px; }
  #loot-feed .lf { position: relative; max-width: 340px; padding: 6px 14px 6px 16px; color: #F5F2EB; font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .2px;
    text-shadow: 0 1px 2px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.55); background: linear-gradient(270deg, rgba(14,17,23,.62), rgba(14,17,23,0));
    border-right: 2px solid var(--lc, rgba(212,175,55,.6)); animation: lfIn .26s cubic-bezier(.2,.7,.2,1); text-align: right; }
  #loot-feed .lf b { color: var(--lc, #F5F2EB); font-weight: 800; }
  #loot-feed .lf { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #loot-feed .lf small { overflow: hidden; text-overflow: ellipsis; }
  #loot-feed .lf small { display: block; font-size: 10.5px; font-weight: 600; color: rgba(245,242,235,.62); margin-top: 1px; }
  #loot-feed .lf.out { animation: lfOut .35s ease-in forwards; }
  #loot-feed .lf.hi { box-shadow: inset -40px 0 40px -30px var(--lc); }
  @keyframes lfIn { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: none; } }
  @keyframes lfOut { to { opacity: 0; transform: translateX(16px); } }
  body.touch-ui #loot-feed { top: 200px; right: 62px; width: min(62vw, 300px); }
  body.touch-ui.cr-boss-hud-on #loot-feed { top: calc(330px + env(safe-area-inset-top)); }   /* below the boss bar, part chips and prompt */
  body.touch-ui #loot-feed .lf { font-size: 11px; }
  #loot-toast-container { display: none !important; }

  /* Diablo-style world-space ground loot nameplate pills (pooled, clickable) */
  #cr-loot-labels { position: fixed; inset: 0; z-index: 34; pointer-events: none; overflow: hidden; }
  body.cr-title-on #cr-loot-labels { visibility: hidden !important; }
  .cr-lpill { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); pointer-events: auto; cursor: pointer;
    display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px 3px 7px; border-radius: 5px; max-width: min(260px, calc(100vw - 24px));
    background: rgba(9, 11, 17, 0.90); border: 1.5px solid var(--lc, #c8ccd6); border-left: 4px solid var(--lc, #c8ccd6);
    color: #f6f3eb; font: 700 11.5px/1.2 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .25px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.78), 0 0 12px -2px var(--lc, rgba(200,204,214,0.35));
    text-shadow: 0 1px 2px #000; transition: filter .12s ease; user-select: none; }
  .cr-lpill:hover { filter: brightness(1.22); }
  .cr-lpill .lp-rar { flex-shrink: 0; font-size: 9.5px; font-weight: 800; letter-spacing: .9px; text-transform: uppercase; color: var(--lc, #c8ccd6); opacity: .95; }
  .cr-lpill .lp-name { color: #fff; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
  .cr-lpill.hi { padding: 4px 11px 4px 8px; font-size: 12.2px;
    background: linear-gradient(90deg, rgba(22, 16, 12, 0.94), rgba(10, 12, 18, 0.90));
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.85), 0 0 18px 1px var(--lc, rgba(255,154,46,0.55));
    animation: lpPulse 1.8s ease-in-out infinite; }
  .cr-lpill.hi .lp-name { color: var(--lc, #ffcf70); }
  @keyframes lpPulse { 50% { box-shadow: 0 4px 16px rgba(0,0,0,0.88), 0 0 26px 3px var(--lc); } }
  body.touch-ui .cr-lpill { font-size: 10.5px; padding: 3px 7px 3px 6px; }
  body.touch-ui .cr-lpill.hi { font-size: 11px; padding: 3px 8px 3px 7px; }

  /* emote wheel */
  #emote-wheel { position: fixed; left: 50%; top: 50%; width: 300px; height: 300px; margin: -150px 0 0 -150px; z-index: 45; pointer-events: none; opacity: 0; transform: scale(.9);
    transition: opacity .16s ease-out, transform .16s cubic-bezier(.2,.7,.2,1); }
  #emote-wheel.open { opacity: 1; transform: none; pointer-events: auto; }
  #emote-wheel .ew-ring { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle, rgba(14,17,23,0) 30%, rgba(14,17,23,.55) 31%, rgba(14,17,23,.5) 70%, rgba(14,17,23,0) 71%);
    -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); -webkit-mask: radial-gradient(circle, transparent 30%, #000 31%, #000 70%, transparent 71%); mask: radial-gradient(circle, transparent 30%, #000 31%, #000 70%, transparent 71%); }
  #emote-wheel .ew-hair { position: absolute; inset: 0; border-radius: 50%; border: 1px solid rgba(212,175,55,.35); }
  #emote-wheel .ew-hair.in { inset: 90px; }
  #emote-wheel .ew-opt { position: absolute; width: 84px; height: 84px; margin: -42px 0 0 -42px; display: grid; place-items: center; text-align: center; border-radius: 50%; cursor: pointer;
    color: #F5F2EB; font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1.2px; text-transform: uppercase; text-shadow: 0 1px 2px #000; transition: transform .15s, background-color .15s; }
  #emote-wheel .ew-opt span { display: block; font-size: 26px; letter-spacing: 0; filter: drop-shadow(0 2px 4px rgba(0,0,0,.6)); margin-bottom: 2px; }
  #emote-wheel .ew-opt.sel { transform: scale(1.12); background: radial-gradient(circle, rgba(212,175,55,.22), transparent 70%); color: #F3D98A; }
  #emote-wheel .ew-center { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); font: 700 10px 'Cinzel', serif; letter-spacing: 3px; color: rgba(245,242,235,.7); text-shadow: 0 1px 2px #000; }
  #emote-wheel .ew-ptr { position: absolute; left: 50%; top: 50%; width: 2px; height: 58px; margin-left: -1px; transform-origin: 50% 0; background: linear-gradient(180deg, transparent, #D4AF37); opacity: .8; }

  /* title screen */
  #cr-title { position: fixed; inset: 0; z-index: 80; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; color: #F5F2EB;
    background: radial-gradient(ellipse at 50% 55%, rgba(5,7,12,0) 30%, rgba(5,7,12,.55) 100%), linear-gradient(180deg, rgba(5,7,12,.45), rgba(5,7,12,0) 30%, rgba(5,7,12,0) 70%, rgba(5,7,12,.6));
    transition: opacity .6s ease; user-select: none; }
  #cr-title.out { opacity: 0; pointer-events: none; }
  #cr-title > div { white-space: nowrap; text-align: center; }
  #cr-title .t-cta, #cr-title .t-warm, #cr-title .t-foot { left: 0; right: 0; }
  body.cr-title-on #interact-prompt, body.cr-title-on #loot-feed, body.cr-title-on #tut-pill { visibility: hidden !important; }
  #cr-title .t-kick { font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 8px; color: #D4AF37; text-transform: uppercase; text-shadow: 0 0 12px rgba(212,175,55,.5); animation: tUp 1.2s .2s both; }
  #cr-title .t-name { font: 700 clamp(30px, 8vw, 96px) 'Cinzel', serif; letter-spacing: clamp(3px, 1.6vw, 22px); margin: 10px 0 6px; text-shadow: 0 2px 0 rgba(0,0,0,.35), 0 0 30px rgba(255,220,150,.35), 0 0 70px rgba(120,170,255,.2); animation: tTrack 1.8s cubic-bezier(.2,.8,.2,1) both; white-space: nowrap; }
  #cr-title .t-sub { font: 600 13px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 4px; color: rgba(245,242,235,.72); animation: tUp 1.2s .7s both; }
  #cr-title .t-line { display: flex; align-items: center; gap: 12px; margin-top: 16px; animation: tUp 1.2s .5s both; }
  #cr-title .t-line i { width: min(22vw, 200px); height: 1px; background: linear-gradient(90deg, transparent, rgba(212,175,55,.8)); }
  #cr-title .t-line i:last-child { background: linear-gradient(270deg, transparent, rgba(212,175,55,.8)); }
  #cr-title .t-line b { width: 8px; height: 8px; transform: rotate(45deg); border: 1px solid #F3D98A; box-shadow: 0 0 10px rgba(212,175,55,.8); }
  #cr-title .t-cta { position: absolute; bottom: 14%; font: 700 13px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 5px; text-transform: uppercase; text-shadow: 0 1px 3px #000; animation: tUp 1s 1.2s both, tPulse 2.2s 2.2s ease-in-out infinite; }
  #cr-title .t-foot { position: absolute; bottom: 22px; font: 600 10.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1.5px; color: rgba(245,242,235,.45); }
  #cr-title .t-warm { position: absolute; bottom: 9%; font: 600 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 2px; color: rgba(245,242,235,.45); text-transform: uppercase; }
  @keyframes tTrack { from { letter-spacing: 40px; opacity: 0; filter: blur(8px); } }
  @keyframes tUp { from { opacity: 0; transform: translateY(10px); } }
  @keyframes tPulse { 50% { opacity: .45; } }
  body.cr-title-on #hero-modal { visibility: hidden !important; }
  body.cr-title-on #hud-top, body.cr-title-on #hud-bottom, body.cr-title-on #chat-panel, body.cr-title-on #minimap-wrap, body.cr-title-on #ui-quick,
  body.cr-title-on #ui-status, body.cr-title-on #ui-avatar, body.cr-title-on #touch-joystick, body.cr-title-on #emote-wheel, body.cr-title-on #ui-ident, body.cr-title-on #mmo-quick, body.cr-title-on #mmo-xpbar { visibility: hidden !important; }
  #hero-modal.cr-reveal .modal-box { animation: uiPop .35s cubic-bezier(.2,.7,.2,1); }
  `;

  // ---------------------------------------------------------------------------
  // Diablo-grade dual-core sky-pillar & rotating engraved ground rune sigil shaders
  const PILLAR_V = `
    ${TERR}
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += terrainHeightAt(w.xz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const PILLAR_F = `
    uniform vec3 uColor; uniform vec3 uAccent; uniform float uT; uniform float uA; uniform float uTier;
    varying vec2 vUv;
    void main() {
      float y = vUv.y;
      // Richly saturated, sleek cathedral light shaft (avoids bloom white-out!)
      float body = pow(max(0.0, 1.0 - y), 1.55) * smoothstep(0.0, 0.04, y);
      float spiral1 = 0.5 + 0.5 * sin(vUv.x * 18.85 + y * 12.0 - uT * 4.2);
      float spiral2 = 0.5 + 0.5 * sin(vUv.x * 31.42 - y * 16.0 - uT * 5.6);
      float streak = mix(0.55, 1.18, spiral1 * 0.62 + spiral2 * 0.38);
      float baseBurst = pow(max(0.0, 1.0 - y), 9.5) * (0.48 + 0.18 * uTier);
      float hotSpine = pow(max(0.0, 1.0 - y), 2.8) * pow(spiral1, 5.0) * (0.18 + 0.22 * uTier);
      vec3 col = uColor * body * streak * (0.78 + 0.18 * uTier)
               + mix(uColor, uAccent, 0.45) * baseBurst
               + uAccent * hotSpine;
      gl_FragColor = vec4(col * uA, 1.0);
    }`;

  const RUNE_RING_V = `
    ${TERR}
    varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += terrainHeightAt(w.xz) + 0.09;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const RUNE_RING_F = `
    uniform vec3 uColor; uniform vec3 uAccent; uniform float uT; uniform float uA; uniform float uTier; uniform float uShock;
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float ang = atan(vUv.y, vUv.x);
      // Soft radial ground illumination pool
      float pool = pow(max(0.0, 1.0 - r), 2.2) * (0.52 + 0.22 * uTier);
      // Outer rotating notched arcane ring
      float aRot = ang + uT * 1.15;
      float outerRing = smoothstep(0.065, 0.012, abs(r - 0.78)) * (0.58 + 0.42 * sin(aRot * 12.0));
      // Inner counter-rotating sigil band (Legendary / Mythic / Chrono)
      float bRot = ang - uT * 1.75;
      float innerRing = smoothstep(0.055, 0.012, abs(r - 0.50)) * (0.55 + 0.45 * step(0.15, sin(bRot * 8.0))) * step(0.35, uTier);
      // Expanding landing impact shockwave ring
      float shockR = clamp(uShock, 0.0, 1.0);
      float shock = smoothstep(0.12, 0.015, abs(r - shockR)) * (1.0 - shockR) * 1.65 * step(0.01, shockR) * step(shockR, 0.99);
      float glow = pool + outerRing * 1.15 + innerRing * 0.95 + shock;
      vec3 col = mix(uColor, uAccent, clamp(innerRing + shock * 0.65, 0.0, 1.0)) * glow;
      gl_FragColor = vec4(col * uA, clamp(glow * uA, 0.0, 0.95));
    }`;

  function starFlareTexture() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 52);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.22, 'rgba(255,255,255,0.75)');
    rg.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
    // Crisp 4-point Diablo star rays
    g.save(); g.translate(64, 64);
    for (let k = 0; k < 2; k++) {
      const lg = g.createLinearGradient(-60, 0, 60, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.45, 'rgba(255,255,255,0.85)');
      lg.addColorStop(0.5, 'rgba(255,255,255,1)');
      lg.addColorStop(0.55, 'rgba(255,255,255,0.85)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(-60, -2.5, 120, 5);
      g.rotate(Math.PI * 0.5);
    }
    g.restore();
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; return t;
  }

  function glowTexture() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.85)'); r.addColorStop(0.45, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; return t;
  }

  const EMOTES = [
    { id: 'wave', label: 'Wave', icon: '👋', dur: 2.6 },
    { id: 'cheer', label: 'Cheer', icon: '🎉', dur: 2.6 },
    { id: 'sit', label: 'Sit', icon: '🪑', dur: 0 }       // until you move
  ];

  // A partial CylinderGeometry closes its ends but leaves the long cut open.
  // Extrude a closed arch so the underside stays solid as the lid swings up.
  function chestArch(radius, width, lip = 0) {
    const section = new THREE.Shape();
    section.absarc(0, 0, radius, 0, Math.PI, false);
    if (lip) {
      section.lineTo(-radius, -lip);
      section.lineTo(radius, -lip);
    }
    section.closePath();
    const geo = new THREE.ExtrudeGeometry(section, { depth: width, bevelEnabled: false, curveSegments: 6 });
    // Restore the cylinder's smooth highlight and continuous timber grain on
    // the curved surface. Leave the ends and inner panel flat.
    const { position, normal, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      if (normal.getY(i) <= 0) continue;
      const x = position.getX(i), y = position.getY(i);
      normal.setXYZ(i, x / radius, y / radius, 0);
      uv.setXY(i, 1 - Math.atan2(y, x) / Math.PI, 1 - position.getZ(i) / width);
    }
    return geo.translate(0, 0, -width / 2).rotateY(Math.PI / 2);
  }

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, spawnItemDrop: GP.spawnItemDrop,
    showLootToast: GP.showLootToast, handleRemotePlayerState: GP.handleRemotePlayerState,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, showPlayerChatBubble: GP.showPlayerChatBubble,
    updateEntityChatBubble: GP.updateEntityChatBubble, playEntityAnim: GP.playEntityAnim, renderFrame: GP.renderFrame,
    perfectParry: GP.perfectParry, useSkill: GP.useSkill, dodgeRoll: GP.dodgeRoll
  };
  const _v = new THREE.Vector3();

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initSocial(); } catch (e) { console.warn('[Social] init failed', e); }
    },

    initSocial() {
      if (this._soc) return;
      const sharedGeos = {
        coin: new THREE.CylinderGeometry(0.16, 0.16, 0.055, 10).rotateZ(Math.PI * 0.5),
        gem: new THREE.OctahedronGeometry(0.22, 0),
        relic: new THREE.OctahedronGeometry(0.28, 0).scale(0.82, 1.48, 0.82),
        pillar: new THREE.CylinderGeometry(0.11, 0.34, 1, 16, 1, true).translate(0, 0.5, 0),
        coreBeam: new THREE.CylinderGeometry(0.032, 0.085, 1, 10, 1, true).translate(0, 0.5, 0),
        ring: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI * 0.5)
      };
      this._soc = {
        orbs: [], chests: [], t: 0, glow: glowTexture(), star: starFlareTexture(),
        geos: sharedGeos, feed: null, labelBox: null, labelPool: [], wheel: null, emoteSel: 0
      };
      const st = document.createElement('style'); st.id = 'social-css'; st.textContent = CSS; document.head.appendChild(st);
      const feed = document.createElement('div'); feed.id = 'loot-feed'; document.body.appendChild(feed); this._soc.feed = feed;
      // Pooled Diablo ground loot label overlay (zero DOM allocations per frame!)
      const lbox = document.createElement('div'); lbox.id = 'cr-loot-labels'; document.body.appendChild(lbox);
      this._soc.labelBox = lbox;
      const maxLabels = IS_LOW_FX ? 6 : 12;
      for (let i = 0; i < maxLabels; i++) {
        const el = document.createElement('div');
        el.className = 'cr-lpill';
        el.style.display = 'none';
        el.innerHTML = '<span class="lp-rar"></span><span class="lp-name"></span>';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const orb = el._orb;
          if (orb && !orb.magnet) { orb.magnet = true; orb.blockUntil = 0; if (orb.pillar) orb.pillarFade = true; }
        });
        lbox.appendChild(el);
        this._soc.labelPool.push({ el, rarEl: el.firstChild, nameEl: el.lastChild });
      }
      this.buildEmoteWheel();
      this.bindSocialKeys();
      this.relabelTalentKey();
      this.initLandmarkChests();
      if (!this.isInWorld && document.getElementById('hero-modal')?.classList.contains('active')) this.showTitleScreen();
    },

    // =========================================================================
    // 1) DIABLO-STYLE LOOT FOUNTAIN, SKY-BEAMS, GROUND SIGILS & NAMEPLATES
    // =========================================================================
    playDiabloDropChime(rid) {
      try {
        const A = this.audio;
        const ctx = A && A.ctx;
        if (!ctx || A.muted || ctx.state !== 'running') return;
        const R = RAR[rid];
        const idx = R ? R.idx : 0;
        if (idx < 2) return; // Rare+ gets distinct drop audio!
        if (A && A.playDropChime && A.playDropChime(idx)) return;
        // Keep the legacy fallback under the same game and platform mute
        // controls as a loaded drop sample, including while it rings out.
        const out = A.sfxGain || A.masterGain;
        if (!out) return;
        const now = ctx.currentTime;
        const notes = idx >= 5 ? [523.25, 659.25, 783.99, 1046.5, 1567.98]   // Mythic/Chrono celestial chord
          : (idx === 4 ? [392.0, 587.33, 783.99, 1174.66]                    // Legendary iconic Diablo bell gong!
          : (idx === 3 ? [493.88, 739.99, 987.77]                            // Epic resonant amethyst chime
          : [659.25, 987.77]));                                              // Rare crystalline ping
        const dur = idx >= 4 ? 1.55 : (idx === 3 ? 0.95 : 0.55);
        notes.forEach((freq, k) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = k === 0 && idx >= 4 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now + k * 0.045);
          const peak = (idx >= 4 ? 0.14 : 0.085) / (1 + k * 0.35);
          g.gain.setValueAtTime(0.0001, now + k * 0.045);
          g.gain.exponentialRampToValueAtTime(peak, now + k * 0.045 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + k * 0.045 + dur);
          osc.connect(g); g.connect(out);
          osc.start(now + k * 0.045);
          osc.stop(now + k * 0.045 + dur + 0.05);
        });
      } catch (e) { /* audio locked */ }
    },

    makeLootMaterial(sigil, color, accent, tier) {
      const mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({
          uColor: { value: color }, uAccent: { value: accent },
          uT: { value: 0 }, uA: { value: 0 }, uTier: { value: tier }, uShock: { value: 0 }
        }, TU),
        vertexShader: sigil ? RUNE_RING_V : PILLAR_V,
        fragmentShader: sigil ? RUNE_RING_F : PILLAR_F,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      mat.userData.noTerrain = true;
      mat.customProgramCacheKey = () => sigil ? 'cr-loot-sigil-v1' : 'cr-loot-pillar-v2';
      return mat;
    },

    spawnItemDrop(pos, item, gold, trophy, opts) {
      if (!this._soc) return orig.spawnItemDrop.apply(this, arguments);
      const S = this._soc;
      const rid = item ? item.rarity : (trophy ? 'uncommon' : 'gold');
      const R = RAR[rid];
      const idx = R ? R.idx : 0;
      const tierNorm = Math.min(1, Math.max(0, (idx - 1) / 4));
      const color = new THREE.Color(R ? R.color : '#f5cf5b');
      const accent = new THREE.Color(PILLAR_ACCENT[rid] || 0xfff0a0);
      const big = item ? (1.0 + idx * 0.12) : 0.85;
      const group = new THREE.Group();
      group.position.set(pos.x, 1.15, pos.z);

      // Sculpted loot mesh: spinning Diablo gold coin, faceted gem, or double-pointed Epic+ relic diamond
      const coreGeo = !item && !trophy ? S.geos.coin : (idx >= 3 ? S.geos.relic : S.geos.gem);
      const coreMat = new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(1, 1, 1), idx >= 4 ? 0.35 : 0.22) });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.scale.setScalar(item ? (0.95 + idx * 0.08) : 1.0);
      group.add(core);

      const haloTex = (item && idx >= 4) ? S.star : S.glow;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.96
      }));
      halo.scale.setScalar((item ? (idx >= 4 ? 2.6 : 1.55) : 0.95) * big);
      group.add(halo);

      // Soaring Diablo sky-pillar + inner plasma spine + rotating ground rune sigil
      let pillar = null, coreBeam = null, runeRing = null;
      if (item || trophy) {
        const pMat = this.makeLootMaterial(false, color, accent, tierNorm);
        pillar = new THREE.Mesh(S.geos.pillar, pMat);
        pillar.scale.set(0.78 + idx * 0.08, 0.01, 0.78 + idx * 0.08);
        pillar.frustumCulled = false;
        pillar.renderOrder = 8;
        this.scene.add(pillar);

        // Sleek luminous central plasma filament for Epic / Legendary / Mythic / Chrono!
        if (idx >= 3 && !IS_LOW_FX) {
          const cMat = this.makeLootMaterial(false, color.clone().lerp(accent, 0.45), accent, tierNorm);
          coreBeam = new THREE.Mesh(S.geos.coreBeam, cMat);
          coreBeam.scale.set(1, 0.01, 1);
          coreBeam.frustumCulled = false;
          coreBeam.renderOrder = 9;
          this.scene.add(coreBeam);
        }

        // Rotating engraved ground rune sigil + expanding landing shockwave for Rare+ drops!
        if (idx >= 2) {
          const rMat = this.makeLootMaterial(true, color, accent, tierNorm);
          runeRing = new THREE.Mesh(S.geos.ring, rMat);
          const rad = idx >= 5 ? 2.75 : (idx === 4 ? 2.35 : (idx === 3 ? 1.75 : 1.25));
          runeRing.scale.set(rad, 1, rad);
          runeRing.frustumCulled = false;
          runeRing.renderOrder = 5;
          this.scene.add(runeRing);
        }
      }
      this.scene.add(group);

      // Parabolic Diablo fountain launch: fans drops cleanly out in an arc!
      const oOpt = opts || {};
      const a = oOpt.angle !== undefined ? oOpt.angle : (Math.random() * Math.PI * 2);
      const out = oOpt.out !== undefined ? oOpt.out : (2.6 + Math.random() * 2.8 + (idx >= 4 ? 0.6 : 0));
      const up = oOpt.up !== undefined ? oOpt.up : (7.8 + Math.random() * 3.8 + (idx >= 4 ? 1.5 : 0));
      const orb = {
        group, core, halo, pillar, coreBeam, runeRing, item, gold: gold || 0, trophy, rid, rarIdx: idx,
        color, accent, big,
        vel: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out),
        settled: false, age: 0, bounces: 0, magnet: false, noAutoMagnet: !!oOpt.noAutoMagnet,
        pillarH: item ? (PILLAR_H[rid] || 3.0) : 2.2,
        pillarW: 0.78 + idx * 0.08,
        spin: (Math.random() - 0.5) * 7,
        shockT: -1, trailT: 0, chimed: false
      };
      S.orbs.push(orb);
      return orb;
    },

    updateLootOrbs(dt) {
      const S = this._soc, p = this.player, orbs = S.orbs;
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i], g = o.group;
        o.age += dt;
        const dx = p.pos.x - g.position.x, dz = p.pos.z - g.position.z;
        const dy = (p.pos.y + 1.0) - g.position.y;
        const d = Math.hypot(dx, dy, dz);
        const autoRad = o.item ? 4.2 : 5.2;
        if (!o.magnet && !o.noAutoMagnet && o.age > 0.52 && d < autoRad && !p.dead && o.age > (o.blockUntil || 0)) {
          o.magnet = true;
          if (o.pillar) o.pillarFade = true;
        }
        if (o.magnet) {
          // Curved magnetic vacuum pull into the hero with glowing spark ribbon trail
          const sp = Math.min(28, 7 + o.age * 3 + (autoRad - Math.min(autoRad, d)) * 7);
          const k = Math.min(1, (sp * dt) / Math.max(0.001, d));
          g.position.x += dx * k; g.position.y += dy * k; g.position.z += dz * k;
          g.scale.setScalar(Math.max(0.4, Math.min(1, d / 1.2)));
          if (!IS_LOW_FX && this.vfxSparks) {
            o.trailT += dt;
            if (o.trailT >= 0.045) {
              o.trailT = 0;
              const thT = this.terrainVisualHeight ? this.terrainVisualHeight(g.position.x, g.position.z) : 0;
              this.vfxSparks(new THREE.Vector3(g.position.x, thT + g.position.y, g.position.z), o.rarIdx >= 4 ? 3 : 2,
                { cols: [o.color.getHex(), o.accent.getHex()], speed: [0.6, 1.8], life: [0.16, 0.28], grav: 0, width: 0.032 });
            }
          }
          if (d < 0.6) {
            if (this.collectLootOrb(o)) { this.disposeLootOrb(o); orbs.splice(i, 1); continue; }
            o.magnet = false; o.settled = false; o.blockUntil = o.age + 4; o.pillarFade = false;
            const a = Math.random() * Math.PI * 2;
            o.vel.set(Math.cos(a) * 3, 5.5, Math.sin(a) * 3); g.scale.setScalar(1);
          }
        } else if (!o.settled) {
          o.vel.y -= 24 * dt;
          g.position.addScaledVector(o.vel, dt);
          const daisY = this.getDaisFloorY ? this.getDaisFloorY(g.position.x, g.position.z) : 0;
          const floor = daisY + (o.item ? 0.48 : 0.30);
          if (g.position.y <= floor) {
            g.position.y = floor;
            if (Math.abs(o.vel.y) > 2.2 && o.bounces < 3) {
              o.vel.y = -o.vel.y * 0.44; o.vel.x *= 0.58; o.vel.z *= 0.58; o.bounces++;
              if (o.bounces === 1) {
                o.shockT = 0;
                if (!o.chimed) { o.chimed = true; this.playDiabloDropChime(o.rid); }
                if (this.vfxSparks) {
                  const spCount = IS_LOW_FX ? 4 : (o.rarIdx >= 4 ? 16 : (o.rarIdx === 3 ? 10 : 6));
                  const thB = this.terrainVisualHeight ? this.terrainVisualHeight(g.position.x, g.position.z) : 0;
                  this.vfxSparks(new THREE.Vector3(g.position.x, thB + daisY + 0.25, g.position.z), spCount,
                    { cols: [o.color.getHex(), o.accent.getHex()], speed: [1.8, 4.6], life: [0.24, 0.48], grav: 6.5, width: 0.036 });
                }
              }
            } else {
              o.vel.set(0, 0, 0); o.settled = true; o.restT = 0; o.restFloorY = daisY;
              if (o.shockT < 0) o.shockT = 0;
              if (!o.chimed) { o.chimed = true; this.playDiabloDropChime(o.rid); }
            }
          }
          if (this.resolveObstacleCollisions && (o.vel.x || o.vel.z)) this.resolveObstacleCollisions(g.position, 0.25);
        } else {
          o.restT += dt;
          const baseY = (o.restFloorY || 0) + (o.item ? 0.52 : 0.32);
          g.position.y = baseY + Math.sin(o.age * 2.6 + o.spin) * 0.11;
        }

        // Spin sculpted gem / Diablo coin + pulse star-flare halo
        o.core.rotation.y += dt * (o.item ? (2.4 + o.spin * 0.18) : 5.2);
        if (o.item) o.core.rotation.x += dt * 0.65;
        const pulse = 0.80 + 0.20 * Math.sin(o.age * (o.rarIdx >= 4 ? 6.5 : 4.5));
        o.halo.material.opacity = pulse;
        if (o.rarIdx >= 4 && o.halo.material.rotation !== undefined) o.halo.material.rotation = Math.sin(o.age * 1.4) * 0.22;

        // Animate soaring sky-beam, plasma spine & rotating engraved ground sigil
        if (o.shockT >= 0 && o.shockT < 1.0) o.shockT = Math.min(1.0, o.shockT + dt * 1.55);
        if (o.pillar) {
          const beamBaseY = o.settled ? (o.restFloorY || 0) : (this.getDaisFloorY ? this.getDaisFloorY(g.position.x, g.position.z) : 0);
          const pl = o.pillar;
          pl.position.set(g.position.x, beamBaseY, g.position.z);
          const u = pl.material.uniforms;
          u.uT.value = o.age;
          let beamA = u.uA.value, beamH = pl.scale.y;
          if (o.pillarFade) {
            beamA = Math.max(0, beamA - dt * 5.2);
          } else if (o.settled || o.bounces >= 1) {
            const k = Math.min(1, ((o.restT || 0) + (o.bounces >= 1 ? 0.18 : 0)) / 0.42);
            const e = 1 - Math.pow(1 - k, 3);
            beamH = Math.max(0.01, o.pillarH * e);
            beamA = Math.min(1, k * 1.5) * (0.88 + 0.12 * Math.sin(o.age * 3.4));
          }
          pl.scale.set(o.pillarW, beamH, o.pillarW);
          u.uA.value = beamA;
          if (o.coreBeam) {
            o.coreBeam.position.set(g.position.x, beamBaseY, g.position.z);
            o.coreBeam.scale.set(1, beamH * 0.92, 1);
            o.coreBeam.material.uniforms.uT.value = o.age * 1.3;
            o.coreBeam.material.uniforms.uA.value = beamA * 0.52;
          }
          if (o.runeRing) {
            o.runeRing.position.set(g.position.x, beamBaseY, g.position.z);
            const ru = o.runeRing.material.uniforms;
            ru.uT.value = o.age;
            ru.uA.value = o.pillarFade ? Math.max(0, ru.uA.value - dt * 5) : Math.min(1, beamA * 1.05);
            ru.uShock.value = o.shockT >= 0 ? o.shockT : 0;
          }
        }
        if (o.age > 300) { this.disposeLootOrb(o); orbs.splice(i, 1); }
      }
      this.updateLootNameplates();
      this.updateLandmarkChests(dt);
    },

    updateLootNameplates() {
      const S = this._soc;
      if (!S || !S.labelPool || !this.camera) return;
      const pool = S.labelPool;
      const orbs = S.orbs;
      if (!orbs.length || !this.isInWorld) {
        for (let i = 0; i < pool.length; i++) pool[i].el.style.display = 'none';
        return;
      }
      const w = window.innerWidth, h = window.innerHeight;
      const visible = [];
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (!o.item && !o.trophy) continue;
        if (o.magnet || (!o.settled && o.bounces < 1)) continue;
        const g = o.group;
        const th = this.terrainVisualHeight ? this.terrainVisualHeight(g.position.x, g.position.z) : 0;
        _v.set(g.position.x, th + g.position.y + 0.95, g.position.z);
        const dist = _v.distanceTo(this.camera.position);
        if (dist > 52) continue;
        _v.project(this.camera);
        if (_v.z > 1 || _v.z < -1) continue;
        const sx = (_v.x * 0.5 + 0.5) * w;
        const sy = (-_v.y * 0.5 + 0.5) * h;
        if (sx < -60 || sx > w + 60 || sy < 40 || sy > h - 60) continue;
        visible.push({ o, sx, sy, pri: (o.rarIdx || 0) * 100 - dist });
      }
      // Show highest-rarity & closest loot drops first, capped to pool size
      visible.sort((a, b) => b.pri - a.pri);
      const count = Math.min(pool.length, visible.length);
      const shown = visible.slice(0, count);
      const isNarrow = w < 640;
      const halfPad = isNarrow ? Math.min(w * 0.44, 132) : 138;
      const stepY = isNarrow ? 27 : 30;
      const horizSpan = isNarrow ? w : 272;
      for (let i = 0; i < shown.length; i++) {
        // Clamp cleanly inside viewport so pills NEVER clip off left/right phone edges!
        shown[i].sx = isNarrow ? (w * 0.5) : Math.max(halfPad, Math.min(w - halfPad, shown[i].sx));
      }
      // Anti-overlap vertical stacking (Diablo-style crisp stacked ground pills, 0 overlap!)
      shown.sort((a, b) => b.sy - a.sy);
      for (let i = 0; i < shown.length; i++) {
        for (let iter = 0; iter < 3; iter++) {
          for (let j = 0; j < i; j++) {
            if (Math.abs(shown[i].sx - shown[j].sx) < horizSpan && Math.abs(shown[i].sy - shown[j].sy) < stepY) {
              shown[i].sy = shown[j].sy - stepY;
            }
          }
        }
        shown[i].sy = Math.max(82, shown[i].sy);
      }
      for (let i = 0; i < pool.length; i++) {
        const slot = pool[i];
        if (i >= shown.length) { slot.el.style.display = 'none'; slot.el._orb = null; continue; }
        const rec = shown[i], o = rec.o;
        const R = RAR[o.rid] || { name: 'Item', color: '#c8ccd6', idx: 0 };
        const colHex = R.color || '#c8ccd6';
        slot.el._orb = o;
        slot.el.style.display = 'inline-flex';
        slot.el.style.left = Math.round(rec.sx) + 'px';
        slot.el.style.top = Math.round(rec.sy) + 'px';
        // The icon pass replaces the text glyph with a picture. Rewriting
        // textContent on every camera move made it recreate the same icon
        // and repaint the loot label every frame. Cache the source text.
        const cls = 'cr-lpill' + (o.rarIdx >= 4 ? ' hi' : '');
        const star = o.rarIdx >= 5 ? '◆ ' : (o.rarIdx === 4 ? '★ ' : '');
        const rarity = star + (o.trophy ? 'TROPHY' : (R.name || 'GEAR'));
        const icon = (o.item && o.item.icon) ? (o.item.icon + ' ') : '';
        const name = '· ' + icon + (o.item ? o.item.name : (o.trophy ? o.trophy.name : 'Loot'));
        if (slot.color !== colHex) slot.el.style.setProperty('--lc', slot.color = colHex);
        if (slot.el.className !== cls) slot.el.className = cls;
        if (slot.rarity !== rarity) slot.rarEl.textContent = slot.rarity = rarity;
        if (slot.label !== name) slot.nameEl.textContent = slot.label = name;
      }
    },

    // =========================================================================
    // 1b) ORNATE INTERACTIVE LANDMARK TREASURE CHESTS ACROSS ALL 8 ZONES
    // =========================================================================
    getDaisFloorY(x, z) {
      const pads = this._soc && this._soc._daisPads;
      if (!pads) return 0;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        const dx = x - p.x, dz = z - p.z;
        if (dx * dx + dz * dz <= p.r2) return p.y;
      }
      return 0;
    },

    initLandmarkChests() {
      const S = this._soc;
      if (!S || S._chestsInit || !this.scene) return;
      S._chestsInit = true;
      if (!this.interactables) this.interactables = [];
      // phones: the interact prompt is a real button (it was plain text with an 'F' key cap, sitting under the
      // equip card), so a shiny chest always shows something to tap. Applies to every prompt (NPCs, chests, portals).
      if (!document.getElementById('cr-chest-css')) {
        const st = document.createElement('style'); st.id = 'cr-chest-css';
        st.textContent = `
  body.touch-ui #interact-prompt { bottom: calc(272px + env(safe-area-inset-bottom)) !important; z-index: 47 !important; min-height: 44px; box-sizing: border-box;
    align-items: center; gap: 8px; padding: 10px 18px !important; border-radius: 22px !important; max-width: 86vw; cursor: pointer; pointer-events: auto !important;
    background: linear-gradient(180deg, rgba(44,34,15,.95), rgba(18,14,7,.97)) !important; border: 1px solid rgba(212,175,55,.85) !important;
    box-shadow: 0 4px 16px rgba(0,0,0,.6), 0 0 18px rgba(255,213,107,.35) !important; color: #f5e2ae !important; font-size: 13.5px !important; }
  body.touch-ui #interact-prompt .key-cap { display: none !important; }
  body.touch-ui #interact-prompt::before { content: '\\1F446'; font-size: 15px; }
  body.touch-ui #interact-prompt::after { display: none !important; }
  @media (max-height: 500px) { body.touch-ui #interact-prompt { bottom: calc(104px + env(safe-area-inset-bottom)) !important; } }`;
        document.head.appendChild(st);
      }
      // Exact verified ground & raised-dais coordinates (synced with mmo_architecture.js shrines!)
      const CHEST_SITES = [
        { id: 'chest_meadows_mill',  zone: 'meadows',     x: -19.00,  z: 69.18,    yaw: 0.56,  baseY: 0.00, lv: 3,  minRar: 'rare',      label: 'Ancient Windmill Chest' },
        { id: 'chest_meadows_fairy', zone: 'meadows',     x: 21.00,   z: 68.50,    yaw: -1.25, baseY: 0.00, lv: 5,  minRar: 'rare',      label: 'Fairy Ring Treasure Chest' },
        { id: 'chest_whisperwood',   zone: 'whisperwood', lmKey: 'whisperwood_shrine', lx: 2.15, lz: 3.25, daisR: 5.8, dcx: -1431.00, dcz: 601.54,   x: -1430.57, z: 597.67,   yaw: 2.45, baseY: 0.65, lv: 10, minRar: 'rare',      label: 'Sylvan Shrine Reliquary' },
        { id: 'chest_catacombs',     zone: 'catacombs',   lmKey: 'catacombs_shrine',   lx: 2.35, lz: 3.25, daisR: 6.0, dcx: -1592.48, dcz: -239.35,  x: -1588.51, z: -239.95,  yaw: 1.09, baseY: 0.64, lv: 16, minRar: 'epic',      label: 'Spectral Ossuary Coffer' },
        { id: 'chest_badlands',      zone: 'badlands',    lmKey: 'badlands_obelisk',   lx: 3.15, lz: 2.35, daisR: 6.3, dcx: -268.63,  dcz: -1661.31, x: -264.70,  z: -1661.44, yaw: 0.67, baseY: 0.67, lv: 22, minRar: 'epic',      label: 'Sun-Forged Caravan Chest' },
        { id: 'chest_frostpeak',     zone: 'frostpeak',   lmKey: 'frostpeak_cairn',    lx: 2.35, lz: 3.25, daisR: 6.0, dcx: 823.35,   dcz: -1359.53, x: 823.77,   z: -1363.51, yaw: 2.41, baseY: 0.58, lv: 29, minRar: 'epic',      label: 'Glacial Runic Chest' },
        { id: 'chest_breach',        zone: 'breach',      lmKey: 'breach_relay',       lx: 1.45, lz: 3.65, daisR: 5.9, dcx: 1550.97,  dcz: 368.73,   x: 1554.89,  z: 368.91,   yaw: 1.15, baseY: 0.65, lv: 36, minRar: 'epic',      label: 'Astral Relay Vault' },
        { id: 'chest_infernal',      zone: 'infernal',    lmKey: 'infernal_blade',     lx: 0.00, lz: 5.15, daisR: 7.0, dcx: 1501.23,  dcz: 1588.52,  x: 1503.85,  z: 1584.08,  yaw: 2.61, baseY: 0.40, lv: 43, minRar: 'legendary', label: 'Titan-Forged Obsidian Chest' },
        { id: 'chest_citadel',       zone: 'citadel',     lmKey: 'citadel_orrery',     lx: 2.45, lz: 3.25, daisR: 6.2, dcx: -131.69,  dcz: 1886.98,  x: -132.88,  z: 1883.08,  yaw: 2.79, baseY: 0.71, lv: 50, minRar: 'legendary', label: 'Chrono Vault Coffer' }
      ];
      S._daisPads = [];
      CHEST_SITES.forEach((def) => {
        // Dynamically resolve exact dais coordinates when mmo_architecture.js has registered landmarks
        if (def.lmKey && this.getZoneLandmarkTarget) {
          const lm = this.getZoneLandmarkTarget(def.lmKey);
          if (lm) {
            const fy = Math.atan2(lm.x - lm.cx, lm.z - lm.cz);
            const c = Math.cos(fy), s = Math.sin(fy);
            def.x = lm.cx + def.lx * c + def.lz * s;
            def.z = lm.cz - def.lx * s + def.lz * c;
            def.yaw = fy;
            def.dcx = lm.cx;
            def.dcz = lm.cz;
          }
        }
        if (def.baseY > 0 && def.daisR) {
          S._daisPads.push({ x: def.dcx, z: def.dcz, r2: def.daisR * def.daisR, y: def.baseY });
        }
        this.spawnLandmarkChest(def);
      });
    },

    spawnLandmarkChest(def) {
      const S = this._soc;
      if (!S || !this.scene) return null;
      if (!S._chestMats) {
        S._chestMats = {
          wood: new THREE.MeshStandardMaterial({ color: 0x4b2a17, roughness: 0.78, metalness: 0.12 }),
          gold: new THREE.MeshStandardMaterial({ color: 0xebb842, emissive: 0x523408, emissiveIntensity: 0.38, roughness: 0.28, metalness: 0.78 }),
          iron: new THREE.MeshStandardMaterial({ color: 0x262b38, roughness: 0.44, metalness: 0.70 }),
          gem: new THREE.MeshStandardMaterial({ color: 0xffb838, emissive: 0xff8c1a, emissiveIntensity: 1.55, roughness: 0.20, metalness: 0.25 }),
          gemCyan: new THREE.MeshStandardMaterial({ color: 0x54f6ff, emissive: 0x20d6e8, emissiveIntensity: 1.55, roughness: 0.20, metalness: 0.25 })
        };
        S._chestGeos = {
          base: new THREE.BoxGeometry(1.48, 0.74, 0.96),
          band: new THREE.BoxGeometry(1.56, 0.14, 1.02),
          // Keep straps proud of the rim and bands proud of the wood to avoid z-fighting.
          strap: new THREE.BoxGeometry(0.16, 0.78, 1.04),
          lid: chestArch(0.48, 1.48),
          lidBand: chestArch(0.50, 0.16, 0.015),
          lock: new THREE.BoxGeometry(0.28, 0.34, 0.12),
          gem: new THREE.OctahedronGeometry(0.13, 0)
        };
      }
      // The two early chests use the Bastion timber and tarnished brass.
      // Keep the shared hinge geometry and loot interactions untouched.
      const meadow = def.zone === 'meadows';
      if (meadow && !S._meadowChest) {
        S._meadowChest = {
          ...S._chestMats,
          wood: new THREE.MeshStandardMaterial({color:0x603d23,roughness:.84}),
          gold: new THREE.MeshStandardMaterial({color:0xb98840,roughness:.47,metalness:.59})
        };
      }
      const M2 = meadow ? S._meadowChest : S._chestMats, G2 = S._chestGeos;
      const isCyan = def.zone === 'frostpeak' || def.zone === 'breach' || def.zone === 'catacombs';
      const by = def.baseY || 0;
      const grp = new THREE.Group();
      grp.position.set(def.x, by, def.z);
      grp.rotation.y = def.yaw || 0;

      const body = new THREE.Mesh(G2.base, M2.wood);
      body.position.y = 0.38;
      grp.add(body);
      const topRim = new THREE.Mesh(G2.band, M2.gold);
      topRim.position.y = 0.70;
      grp.add(topRim);
      [-0.56, 0.56].forEach((sx) => {
        const sMesh = new THREE.Mesh(G2.strap, meadow ? M2.iron : M2.gold);
        sMesh.position.set(sx, 0.39, 0);
        grp.add(sMesh);
      });
      const lockPlate = new THREE.Mesh(G2.lock, M2.gold);
      lockPlate.position.set(0, 0.64, 0.50);
      grp.add(lockPlate);
      const lockGem = new THREE.Mesh(G2.gem, isCyan ? M2.gemCyan : M2.gem);
      lockGem.position.set(0, 0.64, 0.57);
      grp.add(lockGem);

      // Animated hinged curved treasure lid
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.75, -0.46);
      const lidMesh = new THREE.Mesh(G2.lid, M2.wood);
      lidMesh.position.set(0, 0, 0.46);
      lidPivot.add(lidMesh);
      [-0.56, 0, 0.56].forEach((sx) => {
        const lb = new THREE.Mesh(G2.lidBand, meadow && sx ? M2.iron : M2.gold);
        lb.position.set(sx, 0, 0.46);
        lidPivot.add(lb);
      });
      grp.add(lidPivot);

      // Inviting subtle vertical treasure shimmer beam while unopened
      const auraCol = new THREE.Color(isCyan ? 0x52f2ff : 0xffbe3b);
      const auraMat = new THREE.ShaderMaterial({
        uniforms: Object.assign({
          uColor: { value: auraCol }, uAccent: { value: new THREE.Color(1, 0.96, 0.75) },
          uT: { value: 0 }, uA: { value: 0.68 }, uTier: { value: 0.6 }
        }, TU),
        vertexShader: PILLAR_V, fragmentShader: PILLAR_F,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      auraMat.userData.noTerrain = true;
      auraMat.customProgramCacheKey = () => 'cr-loot-pillar-v2';
      const auraBeam = new THREE.Mesh(S.geos.pillar, auraMat);
      auraBeam.position.set(def.x, by, def.z);
      if (meadow) auraBeam.scale.set(.45,2.65,.45);
      else auraBeam.scale.set(1.25, 5.2, 1.25);
      auraBeam.frustumCulled = false;
      auraBeam.renderOrder = 7;
      this.scene.add(auraBeam);

      grp.traverse((ch) => { if (ch.isMesh) ch.frustumCulled = false; });
      this.scene.add(grp);
      if (this.worldObstacles) this.worldObstacles.push({ x: def.x, z: def.z, r: 0.85 });

      const rec = {
        def, grp, lidPivot, lockGem, auraBeam, opened: false, openAnim: 0, respawnAt: 0, interactObj: null
      };
      const inter = {
        id: def.id,
        pos: new THREE.Vector3(def.x, by, def.z),
        radius: 4.5,
        label: '✨ Open ' + (def.label || 'Ancient Chest'),
        action: () => this.openLandmarkChest(rec)
      };
      rec.interactObj = inter;
      this.interactables.push(inter);
      S.chests.push(rec);
      if (this.chestLootedToday(def.id)) {                                // looted earlier today on this hero: shown open
        rec.opened = true; rec.openAnim = 1; lidPivot.rotation.x = -1.88; rec.respawnAt = S.t + 20;
        inter.label = '\u{1F5DD}\uFE0F Looted today \u00B7 refills tomorrow';
      }
      return rec;
    },

    // each landmark chest gives loot once per hero per day (it used to refill every 5 minutes: farmable)
    chestStore() {
      let tok = 'anon'; try { tok = localStorage.getItem('arpg_player_token') || 'anon'; } catch (e) { /* blocked */ }
      const k = 'cr_chests_' + tok; let o = {};
      try { o = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { o = {}; }
      return { k, o };
    },
    chestToday() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); },
    chestLootedToday(id) { if (/^qa_/.test(id)) return false; return this.chestStore().o[id] === this.chestToday(); },
    chestMarkLooted(id) {
      if (/^qa_/.test(id)) return;
      const { k, o } = this.chestStore(), t = this.chestToday();
      Object.keys(o).forEach((x) => { if (o[x] !== t) delete o[x]; });
      o[id] = t;
      try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { /* blocked */ }
    },

    openLandmarkChest(rec) {
      if (!rec) return;
      if (rec.opened) {
        if (this.spawnFloatingText && this.player) this.spawnFloatingText(this.player.pos.clone().setY(2.6), 'Already looted today \u00B7 it refills tomorrow', '#e6d3a3', 15);
        return;
      }
      this.chestMarkLooted(rec.def.id);
      rec.opened = true;
      rec.openAnim = 0.001;
      rec.respawnAt = (this._soc ? this._soc.t : 0) + 20;
      if (rec.interactObj) {
        rec.interactObj.label = '\u{1F5DD}\uFE0F Looted today \u00B7 refills tomorrow';
        if (this.activeInteractable === rec.interactObj && this.ui && this.ui.interactText) this.ui.interactText.textContent = rec.interactObj.label;
      }
      const d = rec.def;
      const by = d.baseY || 0;
      const origin = new THREE.Vector3(d.x, by + 0.9, d.z);
      const th = this.terrainVisualHeight ? this.terrainVisualHeight(d.x, d.z) : 0;
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(d.x, th + by + 1.1, d.z), 4.5, 0xffd56b, 0xffffff, 0.35);
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(d.x, th + by + 1.0, d.z), IS_LOW_FX ? 12 : 28,
        { cols: [0xffd56b, 0xff9a2e, 0xffffff], speed: [3.0, 7.5], life: [0.35, 0.75], grav: 9.0, width: 0.045 });
      if (this.audio && this.audio.playChestOpen) this.audio.playChestOpen();
      this.playDiabloDropChime(d.minRar === 'legendary' ? 'legendary' : 'epic');
      if (this.spawnFloatingText) this.spawnFloatingText(origin, '✦ TREASURE CHEST OPENED! ✦', '#ffd56b', 22);

      // Celebratory Diablo Loot Fountain bursting forward from the open chest toward the hero!
      const L = Math.max(d.lv || 1, (this.player && this.player.level) || 1);
      const cls = this.player ? this.player.classId : 'vanguard';
      const fwdAng = Math.PI * 0.5 - (d.yaw || 0); // maps Three.js rotation.y (+Z) to spawnItemDrop (cos, sin)
      const goldCoins = IS_LOW_FX ? 5 : 7;
      const goldEach = Math.round((12 + L * 5) * (0.85 + Math.random() * 0.35));
      for (let i = 0; i < goldCoins; i++) {
        const spread = ((i / Math.max(1, goldCoins - 1)) - 0.5) * 1.45;
        const ang = by > 0 ? (fwdAng + spread) : ((i / goldCoins) * Math.PI * 2 + Math.random() * 0.35);
        setTimeout(() => {
          if (this._soc) this.spawnItemDrop(origin, null, goldEach, null, { angle: ang, out: (by > 0 ? 3.2 : 2.2) + Math.random() * 1.8, up: 7.5 + Math.random() * 3.0 });
        }, i * 55);
      }
      if (this.generateItem) {
        // random loot: how many pieces and how rare is rolled each time; the chest's tier sets the odds
        const roll = (tier) => {
          const r = Math.random();
          if (tier === 'legendary') return r < 0.2 ? 'mythic' : (r < 0.75 ? 'legendary' : 'epic');
          if (tier === 'epic') return r < 0.25 ? 'legendary' : (r < 0.8 ? 'epic' : 'rare');
          return r < 0.1 ? 'legendary' : (r < 0.42 ? 'epic' : 'rare');
        };
        const nGear = d.minRar === 'legendary' ? 2 + (Math.random() < 0.5 ? 1 : 0) : 1 + Math.floor(Math.random() * (d.minRar === 'epic' ? 3 : 2));
        const gearRars = [];
        for (let k = 0; k < nGear; k++) gearRars.push(roll(k === 0 ? d.minRar : (d.minRar === 'legendary' ? 'epic' : 'rare')));
        gearRars.forEach((rar, k) => {
          const it = this.generateItem({ ilvl: L + 1, cls: k === 0 ? cls : null, rarity: rar });
          const ang = fwdAng + (k - (gearRars.length - 1) * 0.5) * 0.72;
          setTimeout(() => {
            if (this._soc && it) this.spawnItemDrop(origin, it, 0, null, { angle: ang, out: (by > 0 ? 4.1 : 3.4) + k * 0.65, up: 9.8 + k * 1.1 });
          }, 90 + k * 140);
        });
      }
      // sometimes a little extra: a potion, a few Rift Shards
      const pl = this.player;
      if (pl) {
        const extra = [];
        if (Math.random() < 0.4) { pl.potions = (pl.potions || 0) + 1; extra.push('+1 potion'); }
        if (Math.random() < 0.25) { const n2 = 2 + Math.floor(Math.random() * 4); pl.shards = (pl.shards || 0) + n2; extra.push(`+${n2} Rift Shards`); }
        if (extra.length && this.showLootToast) setTimeout(() => this.showLootToast('\u{1F381} Also in the chest: ' + extra.join(' \u00B7 ')), 900);
      }
    },

    updateLandmarkChests(dt) {
      const S = this._soc;
      if (!S || !S.chests || !S.chests.length || !this.player) return;
      const wood = S._meadowChest?.wood, timber = this._archMats?.timber;
      if (wood && timber?.map && wood.map !== timber.map) {
        wood.map = timber.map; wood.normalMap = timber.normalMap;
        wood.roughnessMap = timber.roughnessMap; wood.color.setHex(0xb69778);
        wood.needsUpdate = true;
      }
      const px = this.player.pos.x, pz = this.player.pos.z;
      for (let i = 0; i < S.chests.length; i++) {
        const c = S.chests[i];
        const dx = c.def.x - px, dz = c.def.z - pz;
        const near = (dx * dx + dz * dz) <= 130 * 130;
        c.grp.visible = near && !c._hush;
        if (c.auraBeam) {
          c.auraBeam.visible = near && !c._hush && !c.opened && !this._epShot;
          if (c.auraBeam.visible) {
            c.auraBeam.material.uniforms.uT.value = S.t + i;
            c.auraBeam.material.uniforms.uA.value = 0.55 + 0.18 * Math.sin(S.t * 2.6 + i);
          }
        }
        if (c.opened && c.openAnim > 0 && c.openAnim < 1) {
          c.openAnim = Math.min(1, c.openAnim + dt * 2.4);
          const ease = 1 - Math.pow(1 - c.openAnim, 3);
          c.lidPivot.rotation.x = -ease * 1.88; // swings lid cleanly open ~108°!
        } else if (c.opened && S.t > c.respawnAt) {
          c.respawnAt = S.t + 20;                                         // a looted chest refills the next day
          if (!/^qa_/.test(c.def.id) && !this.chestLootedToday(c.def.id)) {
            c.opened = false; c.openAnim = 0; c.lidPivot.rotation.x = 0;
            if (c.interactObj) { c.interactObj.radius = 4.5; c.interactObj.label = '\u2728 Open ' + (c.def.label || 'Ancient Chest'); }
          }
        }
      }
      // QA showcase trigger (?qaLoot=1): spawns an ornate open chest + full Rare..Chrono Diablo loot fountain cleanly ahead!
      if (!this._qaLootDone && this.isInWorld && this.generateItem && new URLSearchParams(location.search).get('qaLoot') === '1') {
        this._qaLootDone = true;
        if (this.mmoState) this.mmoState.opening = { stage: 99, kills: 6, done: true };
        const p = this.player;
        const fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0);
        const rx = fz, rz = -fx;
        const chestX = p.pos.x + fx * 10.5, chestZ = p.pos.z + fz * 10.5;
        const qaRec = this.spawnLandmarkChest({
          id: 'qa_chest', zone: 'meadows', x: chestX, z: chestZ,
          yaw: Math.atan2(-fx, -fz), lv: 45, minRar: 'legendary', label: 'Ancient Sovereign Chest'
        });
        if (qaRec) { qaRec.opened = true; qaRec.openAnim = 0.01; }
        const rars = ['rare', 'epic', 'legendary', 'mythic', 'chrono'];
        const cls = p.classId || 'vanguard';
        rars.forEach((rar, k) => {
          const spread = (k - 2) * 2.65;
          const dist = 7.4 + (k % 2) * 1.45;
          const tx = p.pos.x + fx * dist + rx * spread;
          const tz = p.pos.z + fz * dist + rz * spread;
          const it = this.generateItem({ ilvl: 45 + k * 2, cls, rarity: rar });
          if (it) {
            const orb = this.spawnItemDrop(new THREE.Vector3(tx, 0.8, tz), it, 0, null, {
              angle: 0, out: 0.05, up: 5.5 + k * 0.7, noAutoMagnet: true
            });
            if (orb) orb.blockUntil = 999;
          }
        });
        for (let g = 0; g < 6; g++) {
          const tx = p.pos.x + fx * (6.2 + (g % 3) * 1.3) + rx * ((g - 2.5) * 1.6);
          const tz = p.pos.z + fz * (6.2 + (g % 3) * 1.3) + rz * ((g - 2.5) * 1.6);
          this.spawnItemDrop(new THREE.Vector3(tx, 0.8, tz), null, 45, null, { angle: 0, out: 0.05, up: 4.5, noAutoMagnet: true });
        }
      }
    },

    collectLootOrb(o) {
      const p = this.player;
      const rate = CHIME[o.rid] || 1.2;
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(p.pos.x, 1.1, p.pos.z), o.item ? 14 : 5, { cols: [o.color.getHex(), 0xffffff], speed: [2, 5], life: [0.2, 0.4], grav: -2, width: 0.03 });
      if (o.item && this.mmoState && this.mmoState.bag && !this.lootFits(o.item)) {
        if (this.pickupItem) this.pickupItem(o.item);       // shows the 'bag full' notice, returns false
        return false;
      }
      if (this.audio) {
        const ri = RAR[o.rid] ? RAR[o.rid].idx : 0;
        if (this.audio.playPickup) {
          this.audio.playPickup(o.item || o.trophy ? 'item' : 'gold', o.trophy && !o.item ? 1 : ri, o.chimed);
        } else {
          if (this.audio.playSample) this.audio.playSample('chime', rate, o.item ? 0.55 : 0.32);
          if (o.item && ri >= 3 && this.audio.playLootChime) this.audio.playLootChime();
        }
      }
      if (o.gold) {
        p.gold += o.gold;
        if (!o.item) this.feedEntry(`<b>+${o.gold}</b> gold`, '#D4AF37');
      }
      if (o.trophy) {
        if (!p.bagItems) p.bagItems = {};
        p.bagItems[o.trophy.id] = (p.bagItems[o.trophy.id] || 0) + 1;
        this.feedEntry(`<b>${o.trophy.name}</b><small>Trophy</small>`, '#2ee68a');
      }
      if (o.item && this.pickupItem) {
        this._feedCtx = { color: RAR[o.rid] ? RAR[o.rid].color : '#F5F2EB', item: o.item, gold: o.gold };
        let ok = true;
        try { ok = this.pickupItem(o.item) !== false; } finally { this._feedCtx = null; }
        if (!ok) return false;
      }
      return true;
    },

    disposeLootOrb(o) {
      this.scene.remove(o.group);
      o.core.material.dispose(); o.halo.material.dispose();
      if (o.pillar) { this.scene.remove(o.pillar); o.pillar.material.dispose(); }
      if (o.coreBeam) { this.scene.remove(o.coreBeam); o.coreBeam.material.dispose(); }
      if (o.runeRing) { this.scene.remove(o.runeRing); o.runeRing.material.dispose(); }
    },

    // side-screen loot feed (replaces the centred toast stack)
    showLootToast(msg) {
      if (!this._soc) return orig.showLootToast.apply(this, arguments);
      const ctx = this._feedCtx;
      if (ctx && ctx.item) {
        const it = ctx.item, R = RAR[it.rarity] || {};
        const up = /UPGRADE/.test(msg);
        const icon = this.itemIconFile?.(it);
        const art = icon ? `<img src="assets/icons/${icon}.webp${icon.startsWith('looks/') ? '?v=1' : ''}" width="32" height="32" alt="">` : '';
        this.feedEntry(`${art}<b>${String(it.name).replace(/[<>&]/g, '')}</b>${up ? ' <b style="color:#5be39b">▲</b>' : ''}<small>${R.name || ''} · iLvl ${it.ilvl}${ctx.gold ? ` · +${ctx.gold} gold` : ''}</small>`, ctx.color, R.idx >= 3);
        return;
      }
      const clean = String(msg).replace(/[<>&]/g, '');
      this.feedEntry(clean, null);
    },

    feedEntry(html, color, hi) {
      if (this.holdEpisodeNotices?.()) {
        const queue = this.episodeNotices().feed;
        if (queue.length >= 6) queue.shift();
        queue.push([html, color, hi]);
        return;
      }
      const f = this._soc?.feed;
      if (!f) return;
      // Only stage the notices. The pickup and its save have already completed.
      if (this._lootTicker?.owner !== this.player || this._lootTicker?.feed !== f) {
        this._lootTicker = {owner:this.player, feed:f, pending:[], running:false};
      }
      const q = this._lootTicker;
      const entry = q.pending.find(x => x.html === html);
      if (entry) entry.count++;
      else {
        q.pending.push({html, color, hi, count:1});
        if (q.pending.length > 8) q.pending.splice(Math.max(0,q.pending.findIndex(x => !x.hi)),1);
      }
      if (q.running) return;
      q.running = true;
      const pump = () => {
        if (this._lootTicker !== q || this.player !== q.owner || !f.isConnected) {
          q.running = false;
          q.pending.length = 0;
          return;
        }
        if (!q.pending.length) { q.running = false; return; }
        if (this.holdEpisodeNotices?.() || this._lv || this.cutsceneActive || f.childElementCount >= 2) {
          setTimeout(pump, 400);
          return;
        }
        const [x] = q.pending.splice(Math.max(0, q.pending.findIndex(x => x.hi)), 1);
        const el = document.createElement('div');
        el.className = 'lf' + (x.hi ? ' hi' : '');
        if (x.color) el.style.setProperty('--lc', x.color);
        el.innerHTML = x.html + (x.count > 1 ? ` ×${x.count}` : '');
        f.appendChild(el);
        setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 360); }, x.hi ? 4800 : 3000);
        setTimeout(pump, 850);
      };
      pump();
    },

    // =========================================================================
    // 2a) SNAPSHOT INTERPOLATION FOR REMOTE HEROES
    // =========================================================================
    buildPlayerStatePayload() {
      const pl = orig.buildPlayerStatePayload.apply(this, arguments);
      if (!pl) return pl;
      pl.ts = Math.round(performance.now());
      pl.pc = this._parries || 0;
      if (this._emote) pl.emote = this._emote.id;
      return pl;
    },

    handleRemotePlayerState(p, fromPresence) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      if (!p || fromPresence || typeof p.ts !== 'number' || typeof p.x !== 'number') return r;
      const peer = this.remotePeers && this.remotePeers.get(p.id);
      if (!peer) return r;
      // events first (independent of position ordering)
      // remote Perfect Parry -> sparks on their shield
      if (typeof p.pc === 'number') {
        if (peer._pc !== undefined && p.pc > peer._pc) this.remoteParryFx(peer);
        peer._pc = p.pc;
      }
      // remote emotes
      const em = p.emote || null;
      if (em !== (peer._emoteId || null)) { peer._emoteId = em; this.startEmote(peer, em, true); }
      const now = performance.now();
      const off = now - p.ts;
      // clock offset: track the fastest delivery, relax slowly toward the current one
      if (peer._off === undefined || off < peer._off) peer._off = off; else peer._off += (off - peer._off) * 0.02;
      const t = p.ts + peer._off;
      const snaps = peer._snaps || (peer._snaps = []);
      if (snaps.length && t <= snaps[snaps.length - 1].t) return r;           // out of order / duplicate
      const last = snaps[snaps.length - 1];
      if (last && Math.hypot(p.x - last.x, p.z - last.z) > 25) snaps.length = 0;   // teleport / warp
      snaps.push({ t, x: p.x, y: p.y || 0, z: p.z, vx: p.vx || 0, vy: p.vy || 0, vz: p.vz || 0, yaw: typeof p.yaw === 'number' ? p.yaw : (last ? last.yaw : 0) });
      if (snaps.length > 24) snaps.shift();
      return r;
    },

    interpolatePeers() {
      if (!this.remotePeers || !this.remotePeers.size) return;
      const now = performance.now();
      const rt = now - INTERP_MS;
      this.remotePeers.forEach((peer) => {
        const s = peer._snaps;
        if (!s || !s.length || !peer.meshRoot) return;
        let x, y, z, yaw;
        if (rt <= s[0].t) { x = s[0].x; y = s[0].y; z = s[0].z; yaw = s[0].yaw; }
        else if (rt >= s[s.length - 1].t) {
          const L = s[s.length - 1];
          const ex = Math.min(0.25, (rt - L.t) / 1000);                       // brief extrapolation
          x = L.x + L.vx * ex; z = L.z + L.vz * ex; y = Math.max(0, L.y + L.vy * ex); yaw = L.yaw;
        } else {
          let i = s.length - 2;
          while (i > 0 && s[i].t > rt) i--;
          const a = s[i], b = s[i + 1];
          const span = Math.max(1, b.t - a.t), u = (rt - a.t) / span, sp = span / 1000;
          // cubic Hermite with the sent velocities: smooth through every snapshot
          const h00 = 2 * u * u * u - 3 * u * u + 1, h10 = u * u * u - 2 * u * u + u, h01 = -2 * u * u * u + 3 * u * u, h11 = u * u * u - u * u;
          x = h00 * a.x + h10 * a.vx * sp + h01 * b.x + h11 * b.vx * sp;
          z = h00 * a.z + h10 * a.vz * sp + h01 * b.z + h11 * b.vz * sp;
          y = Math.max(0, a.y + (b.y - a.y) * u);
          let dyaw = b.yaw - a.yaw; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
          yaw = a.yaw + dyaw * u;
        }
        peer.pos.set(x, y, z);
        peer.targetPos.set(x, y, z);
        // smooth the facing a touch more so packet-rate yaw steps never read
        let dy = yaw - (peer._ry === undefined ? yaw : peer._ry); while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        peer._ry = (peer._ry === undefined ? yaw : peer._ry + dy * 0.5);
        peer.yaw = peer._ry;
        peer.meshRoot.position.set(x, y, z);
        peer.meshRoot.rotation.y = peer._ry;
        // remote rolls play the whole tumble at the local roll speed
        const ra = peer.actions && peer.actions.Roll;
        if (ra) {
          const want = peer.animState === 'Roll' ? ra.getClip().duration / 0.58 : 1;
          if (Math.abs(ra.getEffectiveTimeScale() - want) > 0.01) ra.setEffectiveTimeScale(want);
        }
      });
    },

    remoteParryFx(peer) {
      const at = new THREE.Vector3(peer.pos.x + Math.sin(peer.yaw) * 0.7, 1.25, peer.pos.z + Math.cos(peer.yaw) * 0.7);
      const dir = new THREE.Vector3(Math.sin(peer.yaw), 0, Math.cos(peer.yaw));
      if (this.spawnHitSparks) this.spawnHitSparks(at, dir, 0xffd56b, 22);
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(new THREE.Vector3(at.x, 0.9, at.z), 2.6, 0xffe08a, 0.28);
      if (this.audio && this.audio.playAt) this.audio.playAt('mecha_impact', peer.pos, 1.6, 0.5, 40);
    },

    // =========================================================================
    // 2b) CHAT BUBBLES (translucent, pop-in, drift + fade)
    // =========================================================================
    showPlayerChatBubble(entity, message, durationMs = 4800) {
      if (!this._soc || !entity || !entity.meshRoot) return orig.showPlayerChatBubble.apply(this, arguments);
      const msg = String(message || '').trim();
      if (!msg) return;
      if (!entity._bub) {
        const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 160;
        const tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
        sp.renderOrder = 15;
        entity._bub = { sp, canvas, ctx: canvas.getContext('2d'), tex };
        if (entity.chatBubbleSprite) entity.chatBubbleSprite.visible = false;
      }
      const B = entity._bub;
      if (B.sp.parent !== entity.meshRoot) entity.meshRoot.add(B.sp);
      const ctx = B.ctx, W = 512, H = 160;
      ctx.clearRect(0, 0, W, H);
      ctx.font = '700 27px "Plus Jakarta Sans", Inter, sans-serif';
      const words = msg.slice(0, 120).split(/\s+/), lines = [];
      let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (ctx.measureText(t).width > 420 && cur) { lines.push(cur); cur = w; if (lines.length >= 2) break; } else cur = t;
      }
      if (cur && lines.length < 3) lines.push(cur);
      if (lines.length === 3 && words.join(' ').length > lines.join(' ').length) lines[2] = lines[2].replace(/.{0,2}$/, '…');
      const lh = 31, bw = Math.min(480, Math.max(120, Math.max(...lines.map(l => ctx.measureText(l).width)) + 48));
      const bh = lines.length * lh + 26, bx = (W - bw) / 2, by = H - bh - 16, rr = bh / 2 > 26 ? 22 : bh / 2;
      const self = entity === this.player;
      ctx.beginPath();
      ctx.moveTo(bx + rr, by); ctx.arcTo(bx + bw, by, bx + bw, by + bh, rr); ctx.arcTo(bx + bw, by + bh, bx, by + bh, rr);
      ctx.lineTo(W / 2 + 9, by + bh); ctx.lineTo(W / 2, by + bh + 11); ctx.lineTo(W / 2 - 9, by + bh);
      ctx.arcTo(bx, by + bh, bx, by, rr); ctx.arcTo(bx, by, bx + bw, by, rr); ctx.closePath();
      ctx.fillStyle = 'rgba(14, 17, 23, 0.64)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = self ? 'rgba(212, 175, 55, 0.65)' : 'rgba(150, 215, 255, 0.55)'; ctx.stroke();
      ctx.fillStyle = '#F5F2EB'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 4;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, by + 13 + lh / 2 + i * lh));
      ctx.shadowBlur = 0;
      B.tex.needsUpdate = true;
      B.sp.visible = true;
      B.born = performance.now(); B.until = B.born + durationMs;
      B.baseY = (entity.plateY || 2.3) + 0.4;
      this.updateBubble(entity, B.born);
    },

    updateBubble(entity, now) {
      const B = entity._bub;
      if (!B || !B.sp.visible) return;
      const t = (now - B.born) / 1000, rem = (B.until - now) / 1000;
      if (rem <= 0) { B.sp.visible = false; return; }
      const pop = t < 0.18 ? 0.6 + 0.4 * (1 - Math.pow(1 - t / 0.18, 3)) : 1;
      const fade = rem < 0.7 ? rem / 0.7 : Math.min(1, t / 0.12);
      B.sp.material.opacity = fade;
      B.sp.scale.set(4.4 * pop, 1.375 * pop, 1);
      B.sp.position.set(0, B.baseY + Math.sin(t * 2.2) * 0.04 + (rem < 0.7 ? (0.7 - rem) * 0.5 : 0), 0);
    },

    updateEntityChatBubble(entity, nowMs) {
      if (entity && entity._bub) { this.updateBubble(entity, nowMs); return; }
      return orig.updateEntityChatBubble.apply(this, arguments);
    },

    // =========================================================================
    // 2c) EMOTES
    // =========================================================================
    buildEmoteWheel() {
      const w = document.createElement('div'); w.id = 'emote-wheel';
      let h = '<div class="ew-ring"></div><div class="ew-hair"></div><div class="ew-hair in"></div><div class="ew-ptr"></div><div class="ew-center">EMOTE</div>';
      EMOTES.forEach((e, i) => {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / EMOTES.length);
        h += `<div class="ew-opt" data-i="${i}" style="left:${150 + Math.cos(a) * 100}px;top:${150 + Math.sin(a) * 100}px"><div><span>${e.icon}</span>${e.label}</div></div>`;
      });
      w.innerHTML = h;
      document.body.appendChild(w);
      this._soc.wheel = w;
      w.addEventListener('mousemove', (e) => this.aimEmoteWheel(e.clientX, e.clientY));
      w.querySelectorAll('.ew-opt').forEach((el) => {
        el.addEventListener('mouseenter', () => this.selectEmote(+el.dataset.i));
        el.addEventListener('click', (e) => { e.stopPropagation(); this.selectEmote(+el.dataset.i); this.closeEmoteWheel(true); });
      });
      // phones: an emote button in the quick column
      const quick = document.getElementById('mmo-quick');
      if (quick && !quick.querySelector('[data-a="emote"]')) {
        const b = document.createElement('button'); b.setAttribute('aria-label', 'Emotes'); b.dataset.a = 'emote'; b.textContent = '😊';
        b.addEventListener('click', (e) => { e.stopPropagation(); this._soc.wheel.classList.contains('open') ? this.closeEmoteWheel(false) : this.openEmoteWheel(); });
        quick.appendChild(b);
      }
    },

    openEmoteWheel() {
      if (!this.isInWorld || this.isAnyModalOpen || this.player.dead) return;
      this._soc.wheel.classList.add('open');
      this._soc.wheelOpen = true;
      this.selectEmote(this._soc.emoteSel || 0);
    },

    closeEmoteWheel(perform) {
      const S = this._soc;
      if (!S.wheelOpen) return;
      S.wheel.classList.remove('open');
      S.wheelOpen = false;
      if (perform) this.performEmote(EMOTES[S.emoteSel].id);
    },

    aimEmoteWheel(cx, cy) {
      const dx = cx - window.innerWidth / 2, dy = cy - window.innerHeight / 2;
      if (Math.hypot(dx, dy) < 28) return;
      let a = Math.atan2(dy, dx) + Math.PI / 2;
      if (a < 0) a += Math.PI * 2;
      this.selectEmote(Math.round(a / (Math.PI * 2 / EMOTES.length)) % EMOTES.length);
    },

    selectEmote(i) {
      const S = this._soc;
      S.emoteSel = i;
      S.wheel.querySelectorAll('.ew-opt').forEach(el => el.classList.toggle('sel', +el.dataset.i === i));
      const ptr = S.wheel.querySelector('.ew-ptr');
      ptr.style.transform = `rotate(${180 + i * 360 / EMOTES.length}deg)`;
    },

    performEmote(id) {
      const p = this.player;
      if (!p || p.dead || this._roll || this._blocking) return;
      this.startEmote(p, id, false);
      if (this.broadcastPlayerState) this.broadcastPlayerState(false);
    },

    startEmote(ent, id, remote) {
      const prev = ent._emote;
      if (prev) this.endEmote(ent, true);
      if (!id) return;
      const E = EMOTES.find(e => e.id === id);
      if (!E) return;
      ent._emote = { id, t: 0, dur: E.dur, remote };
      if (ent === this.player) this._emote = ent._emote;
      if (id === 'sit') {
        const a = ent.actions && ent.actions.LayToIdle;
        if (a) {
          orig.playEntityAnim.call(this, ent, 'LayToIdle', true);
          a.time = 0.05; a.setEffectiveTimeScale(1);
          ent._emote.sitA = a;
        }
      } else {
        orig.playEntityAnim.call(this, ent, ent.actions && ent.actions.Idle_Loop ? 'Idle_Loop' : this.getEntityIdleAnim(ent), true);
      }
      if (id === 'cheer' && this.vfxSparks) {
        this.vfxSparks(new THREE.Vector3(ent.pos.x, 2.2, ent.pos.z), 30, { cols: [0xffd56b, 0x7fe3ff, 0xff7aa8, 0xb8ff8a], speed: [3, 7], life: [0.6, 1.1], grav: 7, drag: 1.5, width: 0.06, upBias: 1.2 });
      }
    },

    endEmote(ent, silent) {
      const e = ent._emote;
      if (!e) return;
      ent._emote = null;
      if (ent === this.player) { this._emote = null; if (!silent && this.broadcastPlayerState) this.broadcastPlayerState(false); }
      if (e.sitA) e.sitA.setEffectiveTimeScale(1);
      if (ent.meshRoot) ent.meshRoot.position.y = ent.pos.y || 0;
    },

    // hold the emote pose against idle / locomotion requests
    playEntityAnim(entity, name, force) {
      const e = entity && entity._emote;
      if (e && (name === this.getEntityIdleAnim(entity) || /^(Idle|Jog|Walk|Sprint)/.test(name))) {
        const moving = entity === this.player ? this.isMoveInputHeld() : /^(Jog|Walk|Sprint)/.test(name);
        if (!moving) return;
        this.endEmote(entity);
      } else if (e && name !== 'LayToIdle') this.endEmote(entity);
      return orig.playEntityAnim.apply(this, arguments);
    },

    isMoveInputHeld() {
      const k = this.keys || {};
      return !!(k.w || k.a || k.s || k.d || k.arrowup || k.arrowdown || k.arrowleft || k.arrowright || (this.touchVec && (Math.abs(this.touchVec.x) + Math.abs(this.touchVec.y) > 0.15)));
    },

    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      if (ent && ent._emote) this.endEmote(ent);
      return orig.useSkill.apply(this, arguments);
    },

    // procedural layer on top of the mixer (runs after mixers update, before render)
    applyEmotePose(ent, dt) {
      const e = ent._emote;
      if (!e) return;
      e.t += dt;
      if (e.dur && e.t >= e.dur && !e.remote) { this.endEmote(ent); return; }
      if (e.dur && e.t >= e.dur + 1.5 && e.remote) { this.endEmote(ent, true); return; }
      if (!ent._bones) {
        ent._bones = {};
        if (ent.meshRoot) ent.meshRoot.traverse((o) => { if (o.isBone) ent._bones[o.name] = o; });
      }
      const B = ent._bones;
      const ease = Math.min(1, e.t / 0.25) * (e.dur ? Math.min(1, Math.max(0, (e.dur - e.t) / 0.3)) : 1);
      if (e.id === 'wave' && B.upperarm_r && B.lowerarm_r) {
        B.upperarm_r.rotation.z -= 1.55 * ease;
        B.upperarm_r.rotation.y -= 0.35 * ease;
        B.lowerarm_r.rotation.z -= (0.9 + Math.sin(e.t * 9) * 0.45) * ease;
        if (B.Head) B.Head.rotation.z += Math.sin(e.t * 4.5) * 0.06 * ease;
      } else if (e.id === 'cheer' && B.upperarm_r && B.upperarm_l) {
        const pump = 0.25 * Math.sin(e.t * 10);
        B.upperarm_r.rotation.z -= (1.75 + pump) * ease;
        B.upperarm_l.rotation.z += (1.75 + pump) * ease;
        if (B.lowerarm_r) B.lowerarm_r.rotation.z -= 0.4 * ease;
        if (B.lowerarm_l) B.lowerarm_l.rotation.z += 0.4 * ease;
        if (ent.meshRoot) ent.meshRoot.position.y = (ent.pos.y || 0) + Math.abs(Math.sin(e.t * 5.2)) * 0.32 * ease;
      } else if (e.id === 'sit' && e.sitA) {
        // play the get-up clip backwards into a seated pose, then hold it
        const target = 0.72;
        if (e.sitA.time < target) e.sitA.time = Math.min(target, e.sitA.time + dt * 1.1);
        e.sitA.setEffectiveTimeScale(0);
      }
    },

    bindSocialKeys() {
      // capture phase: T = emote wheel (hold, aim, release), K = talents (instead of heavy-skill alias)
      window.addEventListener('keydown', (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        const k = e.key.toLowerCase();
        if (k === 't') {
          e.preventDefault(); e.stopImmediatePropagation();
          if (!e.repeat && !this._soc.wheelOpen && !this.cutsceneActive) { this.openEmoteWheel(); this._soc.wheelAt = performance.now(); }
        } else if (k === 'k') {
          e.preventDefault(); e.stopImmediatePropagation();
          if (e.repeat || this.cutsceneActive) return;
          const open = document.getElementById('talent-modal')?.classList.contains('active');
          if (open) this.closeModals();
          else if (!this.isAnyModalOpen && this.isInWorld && this.toggleTalents) this.toggleTalents();
        } else if (k === 'escape' && this._soc.wheelOpen) {
          e.stopImmediatePropagation(); this.closeEmoteWheel(false);
        }
      }, true);
      window.addEventListener('keyup', (e) => {
        if (e.key.toLowerCase() === 't' && this._soc.wheelOpen) {
          // a quick tap keeps the wheel open for mouse picking; a hold+release performs the aimed emote
          if (performance.now() - (this._soc.wheelAt || 0) > 260) this.closeEmoteWheel(true);
        }
      }, true);
      window.addEventListener('mousemove', (e) => { if (this._soc.wheelOpen) this.aimEmoteWheel(e.clientX, e.clientY); });
      window.addEventListener('mousedown', (e) => {
        if (this._soc.wheelOpen && !e.target.closest('#emote-wheel')) { e.stopPropagation(); this.closeEmoteWheel(e.button === 0); }
      }, true);
    },

    relabelTalentKey() {
      const tb = document.getElementById('btn-talents');
      if (tb && tb.firstChild && tb.firstChild.nodeType === 3) tb.firstChild.textContent = '✦ Talents [K]';
      const q = document.querySelector('#ui-quick [data-a="talents"]');
      if (q) q.dataset.tip = 'Talents [K]';
      const close = document.getElementById('tal-close');
      if (close) close.textContent = '✕ Close [K / ESC]';
    },

    // =========================================================================
    // 3) LIVE TITLE SCREEN + SHADER PRE-WARM
    // =========================================================================
    showTitleScreen() {
      if (document.getElementById('cr-title')) return;
      const t = document.createElement('div');
      t.id = 'cr-title';
      t.innerHTML = `<div class="t-kick">A Co-Op Action RPG</div><div class="t-name">CHRONO-RIFT</div><div class="t-sub">CHRONICLES OF ASHENVALE</div>
        <div class="t-line"><i></i><b></b><i></i></div><div class="t-cta">Click to Enter World</div>
        <div class="t-foot">WASD move · Space dodge · RMB parry · F1 controls</div>`;
      document.body.appendChild(t);
      document.body.classList.add('cr-title-on');
      this._title = { t: 0, mx: 0, my: 0, cx: this.player.pos.x, cz: this.player.pos.z };
      const go = () => this.dismissTitleScreen();
      t.addEventListener('click', go);
      this._titleKey = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      window.addEventListener('keydown', this._titleKey, true);
      t.addEventListener('mousemove', (e) => { this._title.mx = e.clientX / window.innerWidth - 0.5; this._title.my = e.clientY / window.innerHeight - 0.5; });
      const isTouch = document.body.classList.contains('touch-ui') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (!isTouch) setTimeout(() => this.prewarmShaders(), 2200);
    },

    dismissTitleScreen() {
      const t = document.getElementById('cr-title');
      if (!t || t.classList.contains('out')) return;
      if (this.audio) this.audio.init();
      t.classList.add('out');
      window.removeEventListener('keydown', this._titleKey, true);
      document.body.classList.remove('cr-title-on');
      const hm = document.getElementById('hero-modal');
      if (hm) { hm.classList.add('cr-reveal'); setTimeout(() => hm.classList.remove('cr-reveal'), 400); }
      this._title = null;
      setTimeout(() => t.remove(), 650);
      if (this.releaseDeferredLoads) setTimeout(() => this.releaseDeferredLoads(false), 180);
      const isTouch = document.body.classList.contains('touch-ui') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (isTouch && !this._prewarmed) setTimeout(() => this.prewarmShaders && this.prewarmShaders(), 450);
      if (!this.audio?.playHerald?.('signal')) this.audio?.playSample?.('ui_open', 1.0, 0.35);
    },

    prewarmShaders() {
      const r = this.renderer;
      if (!r || this._prewarmed) return;
      this._prewarmed = true;
      const isTouch = document.body.classList.contains('touch-ui') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const isWeakMob = isTouch && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
      if (isWeakMob) return;
      const t0 = performance.now(), before = r.info.programs ? r.info.programs.length : 0;
      const far = new THREE.Vector3(this.player.pos.x, -400, this.player.pos.z);
      const farOff = new THREE.Vector3(this.player.pos.x + 1800, -400, this.player.pos.z + 1800);
      const steps = [
        () => {
          if (this.spawnHitSparks) this.spawnHitSparks(far, new THREE.Vector3(0, 1, 0), 0xffd56b, 4);
          if (this.spawnShockwaveRing) this.spawnShockwaveRing(farOff, 2, 0xffd56b, 0.2);
          if (this.spawnSlashArc) { this.spawnSlashArc(far, 0, 3, 0xffd56b, 0, false); this.spawnSlashArc(far, 0, 3, 0xffd56b, 2, true); }
        },
        () => {
          if (this.spawnVFXFlipbook) ['impact', 'bighit', 'smallhit', 'eldenring'].forEach(k => { try { this.spawnVFXFlipbook(k, far, 1, 0.1, 0xffffff, false, { depthTest: false }); } catch (e) {} });
        },
        () => {
          if (this.spawnVFXFlipbook) ['vortex', 'charged', 'explosion', 'anima'].forEach(k => { try { this.spawnVFXFlipbook(k, farOff, 1, 0.1, 0xffffff, true); } catch (e) {} });
        },
        () => {
          if (this.vfxFlash) { this.vfxFlash(far, 1, 0xffffff, 0xffffff, 0.05); this.vfxSparks(far, 2, {}); this.vfxRune(farOff, 1, 0xffffff, 0xffffff, 0.05); }
          if (this.vfxShock) { this.vfxShock(farOff, 1, 1, 0xffffff, 0xffffff, { dur: 0.05 }); this.vfxArc(far, 0, 1, 0xffffff, 0xffffff, { dur: 0.05 }); this.vfxPillar(farOff, 1, 0.3, 0xffffff, 0xffffff, 0); }
          if (this.vfxGroundRing) this.vfxGroundRing(farOff, 0.4, 2.0, 0xffffff, 0xffffff, 0.05);
        },
        () => {
          if (this.spawnLightningArc) this.spawnLightningArc(farOff, farOff.clone().add(new THREE.Vector3(2, 0, 0)), 0x38e8ff, { dur: 0.05 });
          if (this.spawnBossTelegraph) this.spawnBossTelegraph('circle', { x: farOff.x, z: farOff.z, radius: 2 }, 0.05, 0xff3b5c, null);
          if (this.spawnBossMeteor) this.spawnBossMeteor(farOff, 2, 0.06, { main: 0xff5a1a, accent: 0xffd56b, core: 0xffffff });
          if (this.foeFirePatch) this.foeFirePatch({ dmg: 0, level: 1 }, farOff.x, farOff.z, 2, 0.06);
          if (this.spawnShockPillars) this.spawnShockPillars(farOff, 2, 1.5, 0xf3c86b, 0xff9922);
          if (this.spawnProjectile) this.spawnProjectile(far.clone(), new THREE.Vector3(0, 0, 1), 1, 0, 0xffffff, true, true, { life: 0.05 });
          const orb = orig.spawnItemDrop ? this.spawnItemDrop(farOff, { rarity: 'epic', name: 'x', ilvl: 1 }, 0, null) : null;
          if (orb) { const i = this._soc.orbs.indexOf(orb); if (i >= 0) this._soc.orbs.splice(i, 1); this.disposeLootOrb(orb); }
        },
        () => {
          const after = r.info.programs ? r.info.programs.length : 0;
          this._prewarmInfo = { ms: Math.round(performance.now() - t0), programsBefore: before, programsAfter: after, sliced: true };
        }
      ];
      let idx = 0;
      const runNext = () => {
        if (idx >= steps.length) return;
        try { steps[idx++](); } catch (e) { /* compile on demand */ }
        if (idx < steps.length) setTimeout(runNext, isTouch ? 65 : 40);
      };
      setTimeout(runNext, 40);
    },

    renderFrame() {
      const T = this._title;
      if (T && this.camera) {
        // South-looking-North vista over Ashenvale rooftops toward the permanent Northern Sky Rift
        T.t += 1 / 60;
        const sway = Math.sin(T.t * 0.14) * 5.5;
        const cx = T.cx, cz = T.cz;
        const camX = cx - 4.0 + sway, camZ = cz - 40.0 + Math.cos(T.t * 0.11) * 2.5;
        const th = this.terrainVisualHeight ? this.terrainVisualHeight(camX, camZ) : 0;
        this.camera.position.set(camX, Math.max(th + 5.5, 13.5 + Math.sin(T.t * 0.17) * 1.4 + (T.my || 0) * -3.5), camZ);
        _v.set(cx - 5.5 + sway * 0.35 + (T.mx || 0) * 8.0, 12.0 + (T.my || 0) * 2.5, cz + 6.0);
        this.camera.lookAt(_v);
        if (Math.abs(this.camera.fov - 52) > 0.1) { this.camera.fov = 52; this.camera.updateProjectionMatrix(); }
      }
      return orig.renderFrame.apply(this, arguments);
    },

    // =========================================================================
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this._soc) return;
      this._soc.t += dt;
      this.updateLootOrbs(dt);
      this.interpolatePeers();
      if (this.player._emote) this.applyEmotePose(this.player, dt);
      if (this.remotePeers) this.remotePeers.forEach(pe => { if (pe._emote) this.applyEmotePose(pe, dt); });
      if (this._emote && (this.isMoveInputHeld() || this._roll || this._blocking || this.player.dead)) this.endEmote(this.player);
      if (this._title && this.isInWorld) this.dismissTitleScreen();
    }
  });

  window.CR_SOCIAL = { EMOTES };
})();
