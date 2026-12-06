/* =============================================================================
 * Chrono-Rift — front end: title screen, the sky rift, lightning and embers
 *
 *  • THE RIFT (window.CR_RIFT): one procedural shader for the dimensional tear: a golden-white
 *    plasma core, arcane-violet glow, dark rock shards with violet seams around its jagged rim,
 *    and lightning arcs that crackle out of its edge on demand. Used behind the title / hero
 *    select (pinned to the upper sky, always behind the rooftops) and for the prologue's tear
 *    (mmo_bossopen.js).
 *  • TITLE: "Chrono-Rift" in warm gold-ivory, the Ashenvale top bar (The Realm, Classes,
 *    Bestiary, Chronicles, Sound), "Follow the signal ›". Static: no fly-in, an immediate reveal.
 *  • STRIKES every 3–6 s (sometimes a double flash): arcs along the rift, a soft flash over the
 *    rooftops (the scene's light spikes and a sky overlay pulses) and a sheen across the title.
 *  • EMBERS: slow golden and violet motes drifting across the screen (a small 2D canvas).
 *  • FIRST WAVE: no tutorial popups until the opening's first wave is cleared.
 *  All of it is drawn in code: nothing is downloaded.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const isTouch = () => document.body.classList.contains('touch-ui') || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const reduced = () => document.body.classList.contains('cr-noflash') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------------------------------------------------------------------------------------------
  // the rift shader
  // ---------------------------------------------------------------------------------------------
  const RIFT_V = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const RIFT_F = `
    uniform float uTime; uniform float uOpen; uniform float uBolt; uniform float uSeed; uniform float uAspect;
    varying vec2 vUv;
    float h1(float n) { return fract(sin(n) * 43758.5453); }
    float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
    // distance to a jagged 7-segment bolt from a to b
    float bolt(vec2 p, vec2 a, vec2 b, float seed) {
      float d = 1e3; vec2 prev = a; vec2 dir = b - a; vec2 nrm = normalize(vec2(-dir.y, dir.x)); float L = length(dir);
      for (int i = 1; i <= 7; i++) {
        float t = float(i) / 7.0;
        float j = i == 7 ? 0.0 : (h1(seed + float(i) * 7.13) - 0.5) * L * 0.3;
        vec2 q = a + dir * t + nrm * j;
        vec2 pa = p - prev, ba = q - prev; float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        d = min(d, length(pa - ba * hh)); prev = q;
      }
      return d;
    }
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;
      float ca = cos(0.5), sa = sin(0.5);
      vec2 q = vec2(ca * p.x + sa * p.y, -sa * p.x + ca * p.y);           // the tear runs on a diagonal
      float t = uTime, op = max(uOpen, 0.001);
      vec2 e = vec2(q.x / (1.25 * op), q.y / (0.36 * op));
      float r = length(e), ang = atan(e.y, e.x);
      float jag = (fbm(vec2(ang * 2.2, t * 0.05) + q * 1.3) - 0.5) * 0.55 + (vn(q * 9.0 + t * 0.2) - 0.5) * 0.18;
      float edge = 1.0 + jag;
      float inside = smoothstep(edge, edge - 0.22, r);
      float core = smoothstep(edge * 0.66, 0.0, r);
      float sw = fbm(q * 2.4 + vec2(t * 0.12, -t * 0.08) + fbm(q * 3.0 - t * 0.1) * 1.4);
      vec3 gold = vec3(1.0, 0.70, 0.30), white = vec3(1.0, 0.96, 0.86), violet = vec3(0.56, 0.24, 0.98), deep = vec3(0.07, 0.02, 0.12);
      vec3 plasma = mix(mix(violet * 0.9, gold, smoothstep(0.22, 0.72, sw + core * 0.6)), white, core * core * 0.9);
      float band = smoothstep(edge + 0.6, edge + 0.04, r) * (1.0 - inside);
      float sn = vn(vec2(ang * 7.0, r * 3.0) + 3.1);
      float shards = step(0.5, sn) * band;
      float seam = smoothstep(0.07, 0.0, abs(sn - 0.5)) * band;
      float glow = exp(-max(r - edge, 0.0) * 2.0) * (1.0 - inside);
      vec3 col = plasma * inside * (1.35 + core * 1.6);
      col += violet * glow * 0.6 + gold * glow * 0.25;
      col = mix(col, deep, shards * 0.9);
      col += violet * seam * 1.3 + gold * seam * 0.25;
      float bl = 0.0;
      if (uBolt > 0.01) {
        for (int k = 0; k < 4; k++) {
          float fk = float(k);
          float a0 = h1(uSeed + fk * 3.1) * 6.2832;
          vec2 st = vec2(cos(a0) * 1.25 * op, sin(a0) * 0.36 * op);
          vec2 en = st + vec2(cos(a0) * (0.5 + h1(uSeed + fk * 5.7) * 0.8), sin(a0) * 0.35 + (h1(uSeed + fk) - 0.5) * 0.7);
          float d = bolt(q, st, en, uSeed + fk * 11.0);
          bl += smoothstep(0.02, 0.0, d) + 0.3 * exp(-d * 26.0);
        }
      }
      col += (white * 1.7 + violet * 0.5) * bl * uBolt;
      col *= 1.0 + uBolt * 0.55;
      float a = clamp(inside * 0.98 + glow * 0.75 + shards + seam + bl * uBolt, 0.0, 1.0);
      vec2 ev = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(1.0), vec2(0.92), vUv);
      a *= ev.x * ev.y * clamp(uOpen * 2.5, 0.0, 1.0);
      gl_FragColor = vec4(col, a);
    }`;

  const CR_RIFT = {
    // a camera-facing (or free) plane; scale x/y set the size, aspect is width / height
    make(scene, aspect) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpen: { value: 1 }, uBolt: { value: 0 }, uSeed: { value: 1 }, uAspect: { value: aspect || 1.6 } },
        vertexShader: RIFT_V, fragmentShader: RIFT_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      mat.userData.noTerrain = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.frustumCulled = false; m.renderOrder = 20;
      m.userData.rift = { next: 1.5 + Math.random() * 2, bolt: 0, flick: 0, queue: 0 };
      if (scene) scene.add(m);
      return m;
    },
    // fire one strike (arcs + the returned envelope drives any flash)
    strike(m) {
      const R = m.userData.rift; if (!R) return;
      m.material.uniforms.uSeed.value = Math.random() * 1000;
      R.bolt = 1; R.flick = 0.14;
    },
    // advance time; auto-strike every 3–6 s (30% double flash). Returns the bolt brightness (0..1).
    tick(m, dt, auto, onStrike) {
      const R = m.userData.rift, U = m.material.uniforms; if (!R) return 0;
      U.uTime.value += dt;
      if (auto) {
        R.next -= dt;
        if (R.next <= 0) {
          R.next = 3 + Math.random() * 3;
          CR_RIFT.strike(m); if (onStrike) onStrike(1);
          if (Math.random() < 0.3) R.queue = 0.17 + Math.random() * 0.1;
        }
        if (R.queue > 0) { R.queue -= dt; if (R.queue <= 0) { CR_RIFT.strike(m); if (onStrike) onStrike(0.75); } }
      }
      if (R.bolt > 0) {
        R.bolt = Math.max(0, R.bolt - dt * 3.2);
        R.flick = Math.max(0, R.flick - dt);
        U.uBolt.value = R.bolt * (R.flick > 0 ? 0.55 + Math.random() * 0.45 : 1);
      } else U.uBolt.value = 0;
      return U.uBolt.value;
    }
  };
  window.CR_RIFT = CR_RIFT;

  // ---------------------------------------------------------------------------------------------
  // styles
  // ---------------------------------------------------------------------------------------------
  const GOLD_FRAME = window.CR_FRAME_SVG ? window.CR_FRAME_SVG('#d9b56a') : 'none';
  const CSS = `
  #fe-bg { position: fixed; inset: 0; z-index: 35; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .48s ease, visibility .48s ease; overflow: hidden; background: #070a13; }
  body.cr-title-on #fe-bg, body.cr-acct-on #fe-bg, body.hs-open:not(.cr-lyra-call) #fe-bg { opacity: 1; visibility: visible; }
  body.cr-ingame:not(.cr-acct-on):not(.hs-open) #fe-bg { opacity: 0; visibility: hidden; }
  #fe-bg::before { content: ''; position: absolute; inset: -3%; background: url('assets/vfx/bg_title_ashenvale.webp?v=1') center 42% / cover no-repeat; animation: feDrift 26s ease-in-out infinite alternate; will-change: transform; }
  #fe-bg::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(6,7,14,.74) 0%, rgba(6,7,14,.32) 38%, rgba(6,7,14,0) 62%), linear-gradient(0deg, rgba(6,7,14,.72) 0%, rgba(6,7,14,0) 32%); }
  @keyframes feDrift { 0% { transform: scale(1.0) translate3d(0, 0, 0); } 100% { transform: scale(1.055) translate3d(-1.2%, -0.8%, 0); } }
  @media (prefers-reduced-motion: reduce) { #fe-bg::before { animation: none; } }
  /* Essential title & modal hiding rules required immediately before mmo_social.js initializes */
  #cr-title { position: fixed; inset: 0; z-index: 80; color: #F5F2EB; transition: opacity .5s ease; user-select: none; }
  #cr-title.out { opacity: 0; pointer-events: none; }
  body.cr-title-on #hero-modal, body.cr-title-on #hud-top, body.cr-title-on #hud-bottom, body.cr-title-on #chat-panel,
  body.cr-title-on #minimap-wrap, body.cr-title-on #ui-quick, body.cr-title-on #ui-status, body.cr-title-on #ui-avatar,
  body.cr-title-on #touch-joystick, body.cr-title-on #emote-wheel, body.cr-title-on #ui-ident, body.cr-title-on #mmo-quick,
  body.cr-title-on #mmo-xpbar, body.cr-title-on #story-tracker, body.cr-title-on #interact-prompt, body.cr-title-on #loot-feed,
  body.cr-title-on #tut-pill { visibility: hidden !important; pointer-events: none !important; }
  #fe-top { position: fixed; left: 0; right: 0; top: 0; z-index: 82; display: none; align-items: center; justify-content: space-between; gap: 16px;
    padding: calc(18px + env(safe-area-inset-top)) clamp(18px, 4.5vw, 72px) 0; pointer-events: none; color: #F5F2EB; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
  body.cr-title-on #fe-top, body.hs-open:not(.cr-lyra-call) #fe-top, body.cr-acct-on #fe-top { display: flex; }
  body.cr-ingame #fe-top { display: none !important; }
  #fe-top .fe-brand { display: flex; align-items: center; gap: 12px; font: 600 15px 'Cinzel', serif; letter-spacing: .26em; color: #f1e2bd; pointer-events: auto; }
  #fe-top .fe-dia { width: 30px; height: 30px; display: grid; place-items: center; transform: rotate(45deg); border: 1px solid rgba(217,181,106,.85); box-shadow: inset 0 0 0 3px rgba(9,11,17,.9), inset 0 0 0 4px rgba(217,181,106,.35), 0 0 14px rgba(217,181,106,.25); }
  #fe-top .fe-dia span { transform: rotate(-45deg); font-size: 12px; color: #fff3cf; text-shadow: 0 0 8px #ffd98a; }
  #fe-top nav { display: flex; gap: clamp(10px, 2vw, 30px); pointer-events: auto; }
  #fe-top nav button { all: unset; cursor: pointer; position: relative; font: 600 11px 'Cinzel', serif; letter-spacing: .14em; color: rgba(245,236,214,.78); text-transform: uppercase; padding: 6px 0; transition: color .2s; }
  #fe-top nav button:hover, #fe-top nav button.on { color: #fff3cf; text-shadow: 0 0 10px rgba(255,214,140,.45); }
  #fe-top nav button::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b56a, transparent); opacity: 0; transition: opacity .2s; }
  #fe-top nav button:hover::after { opacity: 1; }
  /* ---------- title ---------- */
  #cr-title.fe { display: block; cursor: default; align-items: initial; justify-content: initial;
    background: linear-gradient(90deg, rgba(6,7,14,.78) 0%, rgba(6,7,14,.45) 34%, rgba(6,7,14,0) 58%), linear-gradient(0deg, rgba(6,7,14,.7) 0%, rgba(6,7,14,0) 30%), linear-gradient(180deg, rgba(6,7,14,.55) 0%, rgba(6,7,14,0) 18%); }
  #cr-title.fe > div { white-space: normal; text-align: left; }
  #cr-title .fe-left { position: absolute; left: clamp(20px, 4.5vw, 72px); top: 50%; transform: translateY(-46%); width: min(560px, calc(100vw - 40px)); }
  #cr-title .fe-kick { display: flex; align-items: center; gap: 12px; font: 600 11.5px 'Cinzel', serif; letter-spacing: .3em; color: #d9b56a; text-transform: uppercase; }
  #cr-title .fe-kick i { width: 44px; height: 1px; background: linear-gradient(90deg, transparent, #d9b56a); }
  #cr-title .fe-kick i:last-child { background: linear-gradient(270deg, transparent, #d9b56a); }
  #cr-title .fe-name { margin: 12px 0 6px; display: inline-flex; align-items: baseline; font: 700 clamp(50px, 8vw, 110px)/.94 'Cormorant Garamond', 'Cinzel', serif; letter-spacing: -.01em; position: relative;
    filter: drop-shadow(0 3px 0 rgba(36,22,6,.6)) drop-shadow(0 0 26px rgba(255,214,140,.25)); transition: filter .5s ease-out; }
  #cr-title .fe-name .fe-w { position: relative; display: inline-block;
    background: linear-gradient(100deg, #fff8e6 0%, #f0d9a6 30%, #c99a4d 52%, #f4e3bb 68%, #fff9ea 100%); background-size: 100% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; }
  #cr-title .fe-name .fe-dash { font-family: 'Cinzel', serif; font-weight: 600; display: inline-block; margin: 0 0.025em; transform: translateY(-0.04em);
    background: linear-gradient(100deg, #f0d9a6 0%, #c99a4d 55%, #f4e3bb 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  #cr-title .fe-name .fe-w::after { content: attr(data-t); position: absolute; inset: 0; pointer-events: none; color: transparent; -webkit-background-clip: text; background-clip: text;
    background-image: linear-gradient(105deg, transparent 0%, transparent 38%, rgba(255,255,255,.95) 48%, rgba(220,190,255,.7) 52%, transparent 62%, transparent 100%);
    background-size: 260% 100%; background-position: 130% 0; opacity: 0; }
  #cr-title .fe-name.sheen { filter: drop-shadow(0 3px 0 rgba(36,22,6,.6)) drop-shadow(0 0 34px rgba(255,226,170,.55)); }
  #cr-title .fe-name.sheen .fe-w::after { animation: feSheen .9s cubic-bezier(.3,.6,.3,1) both; }
  @keyframes feSheen { 0% { opacity: 1; background-position: 130% 0; } 100% { opacity: 1; background-position: -30% 0; } }
  #cr-title .fe-orn { display: flex; align-items: center; gap: 10px; width: min(400px, 80%); margin: 4px 0 14px; }
  #cr-title .fe-orn i { flex: 1; height: 1px; background: linear-gradient(90deg, rgba(217,181,106,.9), rgba(217,181,106,.1)); }
  #cr-title .fe-orn i:first-child { background: linear-gradient(270deg, rgba(217,181,106,.9), rgba(217,181,106,.1)); }
  #cr-title .fe-orn b { width: 9px; height: 9px; transform: rotate(45deg); border: 1px solid #f3d98a; box-shadow: 0 0 10px rgba(243,217,138,.7); }
  #cr-title .fe-tag { font: 600 13px 'Cinzel', serif; letter-spacing: .24em; color: #efe3c6; text-transform: uppercase; }
  #cr-title .fe-blurb { margin: 22px 0 28px; max-width: 470px; font-size: 15.5px; line-height: 1.65; color: rgba(245,242,235,.88); text-shadow: 0 1px 8px rgba(0,0,0,.9); }
  #cr-title .fe-blurb em { font-style: normal; color: #c9d4ff; text-shadow: 0 0 12px rgba(150,170,255,.45); }
  #cr-title .fe-cta { display: flex; align-items: center; gap: 30px; margin-left: 16px; }
  #cr-title .fe-go { font-size: 16px; padding: 14px 26px; text-transform: none; letter-spacing: .06em; }
  #cr-title .fe-enter { font: 600 14px 'Cinzel', serif; letter-spacing: .14em; color: rgba(245,236,214,.75); }
  #cr-title .fe-foot { position: absolute; left: clamp(20px, 4.5vw, 72px); bottom: calc(22px + env(safe-area-inset-bottom)); font: 600 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .26em; color: rgba(245,242,235,.45); text-transform: uppercase; }
  #cr-title .fe-foot b { color: rgba(245,236,214,.8); font-weight: 700; }
  #cr-title .fe-vert { position: absolute; right: clamp(14px, 2.4vw, 34px); top: 50%; transform: translateY(-20%) rotate(90deg); transform-origin: right center; font: 600 10px 'Plus Jakarta Sans', sans-serif;
    letter-spacing: .32em; color: rgba(245,242,235,.42); text-transform: uppercase; white-space: nowrap; }
  /* ---------- flash + embers ---------- */
  #fe-flash { position: fixed; inset: 0; z-index: 46; pointer-events: none; opacity: 0; mix-blend-mode: screen;
    background: radial-gradient(ellipse 70% 55% at var(--fx, 66%) var(--fy, 22%), rgba(255,236,196,.55) 0%, rgba(190,150,255,.28) 38%, rgba(120,90,200,.08) 70%, transparent 100%); }
  #fe-embers { position: fixed; inset: 0; z-index: 46; pointer-events: none; display: none; }
  body.cr-title-on #fe-embers, body.hs-open #fe-embers, body.cr-acct-on #fe-embers { display: block; }
  /* ---------- nav panels ---------- */
  #fe-panel { position: fixed; z-index: 90; right: clamp(16px, 4.5vw, 72px); top: calc(64px + env(safe-area-inset-top)); width: min(420px, calc(100vw - 32px)); max-height: calc(100vh - 100px); overflow-y: auto;
    display: none; padding: 20px 22px; color: #F5F2EB; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; border: 14px solid transparent; border-image: ${GOLD_FRAME} 24 / 14px / 0 stretch;
    background: linear-gradient(180deg, rgba(14,16,26,.97), rgba(8,9,15,.98)) padding-box; box-shadow: 0 24px 60px rgba(0,0,0,.7); }
  #fe-panel.on { display: block; animation: fePop .22s ease-out; }
  @keyframes fePop { from { opacity: 0; transform: translateY(-6px); } }
  #fe-panel h3 { margin: 0 0 4px; font: 700 17px 'Cinzel', serif; letter-spacing: .14em; color: #f4e3bb; text-transform: uppercase; }
  #fe-panel .x { all: unset; cursor: pointer; position: absolute; right: 8px; top: 4px; font-size: 16px; color: rgba(245,242,235,.6); padding: 4px 6px; }
  #fe-panel p { margin: 6px 0 12px; font-size: 13px; line-height: 1.6; color: rgba(245,242,235,.78); }
  #fe-panel .row { display: flex; gap: 12px; align-items: center; padding: 9px 0; border-top: 1px solid rgba(217,181,106,.16); }
  #fe-panel .row img { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--c, #d9b56a); object-fit: cover; flex: none; }
  #fe-panel .row b { display: block; font: 700 13.5px 'Cinzel', serif; letter-spacing: .08em; color: var(--c, #f4e3bb); }
  #fe-panel .row span { font-size: 12px; color: rgba(245,242,235,.66); line-height: 1.45; }
  #fe-panel .row em { font-style: normal; margin-left: auto; font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .12em; color: #d9b56a; white-space: nowrap; }
  /* ---------- phones ---------- */
  @media (max-width: 900px) {
    #fe-top { padding-top: calc(10px + env(safe-area-inset-top)); }
    #fe-top .fe-brand { font-size: 12px; gap: 9px; } #fe-top .fe-dia { width: 22px; height: 22px; }
    #fe-top nav { gap: 12px; } #fe-top nav button { font-size: 9.5px; letter-spacing: .08em; }
    #fe-top nav button[data-p="realm"], #fe-top nav button[data-p="bestiary"] { display: none; }
  }
  @media (max-width: 900px) and (orientation: portrait) {
    #cr-title.fe { background: linear-gradient(0deg, rgba(6,7,14,.88) 0%, rgba(6,7,14,.55) 46%, rgba(6,7,14,0) 70%), linear-gradient(180deg, rgba(6,7,14,.55) 0%, rgba(6,7,14,0) 16%); }
    #cr-title .fe-left { top: auto; bottom: calc(54px + env(safe-area-inset-bottom)); transform: none; }
    #cr-title .fe-kick { font-size: 9.5px; letter-spacing: .2em; } #cr-title .fe-kick i { width: 22px; }
    #cr-title .fe-name { font-size: clamp(40px, 13vw, 60px); }
    #cr-title .fe-tag { font-size: 11px; } #cr-title .fe-blurb { font-size: 13.5px; margin: 14px 0 20px; }
    #cr-title .fe-cta { margin-left: 14px; } #cr-title .fe-go { font-size: 15px; padding: 14px 22px; min-height: 48px; } #cr-title .fe-enter, #cr-title .fe-vert { display: none; }
    #cr-title .fe-foot { bottom: calc(18px + env(safe-area-inset-bottom)); font-size: 9px; letter-spacing: .16em; }
  }
  @media (max-height: 520px) and (orientation: landscape) {
    #fe-top { padding-top: calc(8px + env(safe-area-inset-top)); }
    #cr-title .fe-name { font-size: 46px; margin: 6px 0 2px; } #cr-title .fe-blurb { margin: 8px 0 12px; font-size: 12.5px; max-width: 420px; }
    #cr-title .fe-orn { margin: 2px 0 6px; } #cr-title .fe-vert, #cr-title .fe-foot { display: none; }
    #cr-title .fe-left { transform: translateY(-42%); }
    body.hs-open #fe-top { display: none; }
  }
  /* ---------- the opening's first wave: no tutorial popups yet ---------- */
  body.cr-w1 #tut-pill, body.cr-w1 #tut-hint, body.cr-w1 #combat-tip, body.cr-w1 #skill-tooltip, body.cr-w1 #cr-tal-nudge, body.cr-w1 #cr-daily, body.cr-w1 #cr-daily-card,
  body.cr-w1 [id^="cr-coach"], body.cr-w1 #cr-chest, body.cr-w1 #cr-equip-card, body.cr-w1 #cr-trk-pill { visibility: hidden !important; }
  `;

  // ---------------------------------------------------------------------------------------------
  // embers: a light 2D canvas (two pre-rendered glow sprites, ~40 motes, ~24 on phones)
  // ---------------------------------------------------------------------------------------------
  const Embers = {
    c: null, x: null, list: [], spr: [], raf: 0, last: 0, w: 0, h: 0, dpr: 1,
    init() {
      if (this.c) return;
      const c = this.c = document.createElement('canvas'); c.id = 'fe-embers'; document.body.appendChild(c);
      this.x = c.getContext('2d');
      const mk = (r, g, b) => { const s = document.createElement('canvas'); s.width = s.height = 32; const q = s.getContext('2d'); const gr = q.createRadialGradient(16, 16, 0, 16, 16, 16);
        gr.addColorStop(0, `rgba(255,255,255,1)`); gr.addColorStop(0.18, `rgba(${r},${g},${b},.95)`); gr.addColorStop(0.5, `rgba(${r},${g},${b},.28)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        q.fillStyle = gr; q.fillRect(0, 0, 32, 32); return s; };
      this.spr = [mk(255, 196, 92), mk(255, 160, 60), mk(176, 120, 255)];
      const resize = () => { this.dpr = isTouch() ? 1 : Math.min(1.5, window.devicePixelRatio || 1); this.w = window.innerWidth; this.h = window.innerHeight; c.width = this.w * this.dpr; c.height = this.h * this.dpr; c.style.width = this.w + 'px'; c.style.height = this.h + 'px'; };
      resize(); window.addEventListener('resize', resize);
      const n = isTouch() ? 14 : 42;
      for (let i = 0; i < n; i++) this.list.push(this.spawn(true));
    },
    spawn(any) {
      return { x: any ? Math.random() * this.w : -20 - Math.random() * 60, y: any ? Math.random() * this.h : this.h * (0.25 + Math.random() * 0.8),
        vx: 10 + Math.random() * 22, vy: -(5 + Math.random() * 16), s: 3 + Math.random() * 7, ph: Math.random() * 6.3, sw: 0.4 + Math.random() * 0.9,
        k: Math.random() < 0.34 ? 2 : (Math.random() < 0.5 ? 1 : 0), a: 0.35 + Math.random() * 0.55 };
    },
    on() { return document.body.classList.contains('cr-title-on') || document.body.classList.contains('hs-open') || document.body.classList.contains('cr-acct-on'); },
    start() {
      this.init();
      if (this.raf) return;
      const step = (now) => {
        if (!this.on() || reduced()) { this.raf = 0; this.x.clearRect(0, 0, this.c.width, this.c.height); return; }
        if (isTouch() && this.last && (now - this.last) < 30) { this.raf = requestAnimationFrame(step); return; }
        const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016); this.last = now;
        const x = this.x, d = this.dpr;
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.c.width, this.c.height);
        x.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.list.length; i++) {
          const e = this.list[i];
          e.ph += dt * e.sw; e.x += (e.vx + Math.sin(e.ph * 1.7) * 8) * dt; e.y += (e.vy + Math.cos(e.ph) * 6) * dt;
          if (e.x > this.w + 30 || e.y < -30) { this.list[i] = this.spawn(false); continue; }
          const tw = 0.65 + 0.35 * Math.sin(e.ph * 3.1);
          x.globalAlpha = e.a * tw;
          const s = e.s * d; x.drawImage(this.spr[e.k], e.x * d - s, e.y * d - s, s * 2, s * 2);
        }
        x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
        this.raf = requestAnimationFrame(step);
      };
      this.last = 0; this.raf = requestAnimationFrame(step);
    }
  };

  // ---------------------------------------------------------------------------------------------
  // panels for the top bar
  // ---------------------------------------------------------------------------------------------
  const ICONS = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  function panelHtml(g, key) {
    const M = window.MMO || {}, Z = M.ZONES || [];
    if (key === 'realm') {
      const room = (document.getElementById('room-code-input') || {}).value || 'ASHEN-1';
      return `<h3>The Realm</h3><p>Ashenvale was a quiet march of meadows and walled towns until the sky split open above it. Now the rift bleeds monsters from other ages, and a signal from beyond it is calling for champions.</p>
        <p>Up to four heroes share a realm. The public realm is <b>Ashen-1</b>; create a private one from the hero screen to play with friends.</p><div class="row"><span>Your realm</span><em>${String(room).toUpperCase()}</em></div>`;
    }
    if (key === 'classes') {
      const C = (window.CR_HEROSELECT && CR_HEROSELECT.CLASSES) || [];
      return `<h3>Classes</h3><p>Four champions answer the signal. You choose one when you create a hero.</p>` + C.map((c) => `<div class="row" style="--c:${c.accent}"><img src="${ICONS}portrait_${c.id}.webp?v=2" alt=""/><div><b>${c.name}</b><span>${c.calling} · ${c.weapon}<br/>${c.line}</span></div><em>${c.role}</em></div>`).join('');
    }
    if (key === 'bestiary') {
      return `<h3>Bestiary</h3><p>Eight regions, each ruled by a boss. Beat a story boss to unlock its chapter in Chronicles.</p>` + Z.map((z) => `<div class="row"><div><b>${z.icon || ''} ${z.name}</b><span>${z.boss ? z.boss.name + (z.boss.title ? ', ' + z.boss.title : '') : ''}</span></div><em>LV ${z.lv[0]}–${z.lv[1]}</em></div>`).join('');
    }
    if (key === 'chron') {
      const C = g && g.chronState ? g.chronState() : { u: [], c: [] };
      const names = {
        ch1: ['Ep. I', 'The Shattered Dawn'],
        ch_whisper: ['Ep. II', 'Six Before You'],
        ch2: ['Ep. III', 'Crypts of the Warlord'],
        ch_badlands: ['Ep. IV', 'Memory of Ignaroth'],
        ch_frost: ['Ep. V', 'The Frozen Echoes'],
        ch3: ['Ep. VI', 'The Xeno Convergence'],
        ch_infernal: ['Ep. VII', 'Ashes of the Oath'],
        ch4: ['Ep. VIII', 'Archon of the Rift'],
        ch5: ['Epilogue', 'Dawn of the Endless Rift']
      };
      const zone = { ch1: 'meadows', ch_whisper: 'whisperwood', ch2: 'catacombs', ch_badlands: 'badlands', ch_frost: 'frostpeak', ch3: 'breach', ch_infernal: 'infernal', ch4: 'citadel', ch5: 'citadel' };
      return `<h3>Chronicles</h3><p>The story, told in hand-inked chapters. Each one unlocks when its zone boss falls; the first viewing pays 50 gold. Chronicles are kept per hero.</p>`
        + Object.keys(names).map((id) => { const z = Z.find((q) => q.id === zone[id]); const ok = C.u.indexOf(id) >= 0;
          return `<div class="row"><div><b>${names[id][0]} · ${names[id][1]}</b><span>${ok ? 'Unlocked' : '🔒 Defeat ' + (z && z.boss ? z.boss.name : 'the zone boss')}</span></div><em>${ok ? 'OPEN IN GAME' : ''}</em></div>`; }).join('');
    }
    return '';
  }

  // ---------------------------------------------------------------------------------------------
  const orig = { showTitleScreen: GP.showTitleScreen, dismissTitleScreen: GP.dismissTitleScreen, renderFrame: GP.renderFrame, applyDayNight: GP.applyDayNight, updateMMOWorld: GP.updateMMOWorld, enterWorld: GP.enterWorld };
  const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();

  function ensureFeDom(gFn) {
    if (window._crFeDom) return window._crFeDom;
    if (!document.getElementById('fe-css')) {
      const st = document.createElement('style'); st.id = 'fe-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    let bg = document.getElementById('fe-bg');
    if (!bg) { bg = document.createElement('div'); bg.id = 'fe-bg'; document.body.appendChild(bg); }
    let top = document.getElementById('fe-top');
    if (!top) {
      top = document.createElement('div'); top.id = 'fe-top';
      top.innerHTML = `<div class="fe-brand"><span class="fe-dia"><span>✦</span></span>ASHENVALE</div>
        <nav><button type="button" data-p="realm">The Realm</button><button type="button" data-p="classes">Classes</button><button type="button" data-p="bestiary">Bestiary</button>
        <button type="button" id="fe-nav-chron" data-p="chron">Chronicles</button><button type="button" data-p="sound">✦ Sound</button></nav>`;
      document.body.appendChild(top);
    }
    let panel = document.getElementById('fe-panel');
    if (!panel) { panel = document.createElement('div'); panel.id = 'fe-panel'; document.body.appendChild(panel); }
    let flash = document.getElementById('fe-flash');
    if (!flash) { flash = document.createElement('div'); flash.id = 'fe-flash'; document.body.appendChild(flash); }
    const F = window._crFeDom = { bg, top, panel, flash, flashV: 0, rift: null, open: '' };
    const closePanel = () => { F.open = ''; panel.classList.remove('on'); top.querySelectorAll('nav button').forEach((x) => x.classList.remove('on')); };
    const syncSound = () => { const g = gFn(); const b = top.querySelector('[data-p="sound"]'); if (b) b.textContent = (g && g.audio && g.audio.muted) ? '✦ Sound off' : '✦ Sound'; };
    top.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      e.stopPropagation();
      const k = b.dataset.p, g = gFn();
      if (g && g.audio && g.audio.init) g.audio.init();
      if (k === 'sound') { if (g && g.audio && g.audio.setMuted) g.audio.setMuted(!g.audio.muted); syncSound(); return; }
      if (F.open === k) { closePanel(); return; }
      F.open = k; panel.innerHTML = `<button type="button" class="x" aria-label="Close">✕</button>` + panelHtml(g, k);
      panel.classList.add('on');
      top.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
      if (g && g.audio && g.audio.playSample) g.audio.playSample('ui_open', 1.05, 0.25);
    });
    panel.addEventListener('click', (e) => { if (e.target.closest('.x')) closePanel(); e.stopPropagation(); });
    document.addEventListener('pointerdown', (e) => { if (F.open && !panel.contains(e.target) && !top.contains(e.target)) closePanel(); }, true);
    F.closePanel = closePanel;
    F.syncSound = syncSound;
    return F;
  }

  function buildTitleEl() {
    const t = document.createElement('div');
    t.id = 'cr-title'; t.className = 'fe';
    t.innerHTML = `
      <div class="fe-left">
        <div class="fe-kick"><i></i>A Signal from Beyond the Breach<i></i></div>
        <div class="fe-name" aria-label="Chrono-Rift"><span class="fe-w" data-t="Chrono">Chrono</span><span class="fe-dash" aria-hidden="true">-</span><span class="fe-w" data-t="Rift">Rift</span></div>
        <div class="fe-orn"><i></i><b></b><i></i></div>
        <div class="fe-tag">Ashenvale · The Rift Remembers</div>
        <p class="fe-blurb">A voice beyond the breach calls Lyra by a name she has never heard. <em>The signal is growing stronger.</em> Follow it into Ashenvale.</p>
        <div class="fe-cta"><button type="button" class="hs-btn fe-go">Follow the signal <span class="chev">›</span></button><span class="fe-enter">[ ENTER ]</span></div>
      </div>
      <div class="fe-foot">One world out of time · <b>What answers?</b></div>
      <div class="fe-vert">Ashenvale Bastion · Signal Unknown</div>`;
    return t;
  }

  // Instant static Title Screen shown before WebGL / 3D town boot (zero menu lag on mobile & CrazyGames)
  window.CR_SHOW_EARLY_TITLE = function (onEnter) {
    if (document.getElementById('cr-title') || window.game) return;
    const F = ensureFeDom(() => window.game);
    const t = buildTitleEl();
    document.body.appendChild(t);
    document.body.classList.add('cr-title-on', 'cr-booted');
    let entering = false;
    const go = async () => {
      if (entering) return;
      entering = true;
      F.closePanel();
      window.removeEventListener('keydown', onKey, true);
      window.CR_TITLE_DISMISSED = true;
      const btn = t.querySelector('.fe-go');
      if (btn) { btn.disabled = true; btn.innerHTML = 'Awakening Ashenvale…'; }
      let game = null;
      try { if (onEnter) game = await onEnter(); } catch (e) { console.warn('[EarlyTitle]', e); }
      game = game || window.game;
      if (game && !game.isInWorld && game._acct && !game._acctStarted && game.acctStart) {
        game.acctStart();
      }
      document.body.classList.remove('cr-title-on');
      t.classList.add('out');
      setTimeout(() => t.remove(), 450);
    };
    const onKey = (e) => {
      if (!document.body.classList.contains('cr-title-on')) return;
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) {
        e.preventDefault(); go();
      }
    };
    t.querySelector('.fe-go').addEventListener('click', (e) => { e.stopPropagation(); go(); });
    window.addEventListener('keydown', onKey, true);
    Embers.start();
  };

  Object.assign(GP, {
    feInit() {
      if (this._fe) return this._fe;
      const F = ensureFeDom(() => this || window.game);
      this._fe = F;
      setTimeout(F.syncSound, 500);
      if (this.chronDot) setTimeout(() => { try { this.chronDot(); } catch (e) { /* no state */ } }, 600);
      return F;
    },
    feClosePanel() {
      const F = this._fe || window._crFeDom;
      if (F && F.closePanel) F.closePanel();
    },

    // ---- the title: static, immediate; "Follow the signal" or Enter goes on ------------------------
    showTitleScreen() {
      if (window.CR_ACCOUNT && (CR_ACCOUNT.playing || CR_ACCOUNT.gotoChars)) return;
      if (window.CR_TITLE_DISMISSED) return;
      const stale = document.getElementById('cr-title');
      if (stale) {
        if (stale.classList.contains('out')) stale.remove();
        else return;
      }
      this.feInit();
      const t = buildTitleEl();
      document.body.appendChild(t);
      document.body.classList.add('cr-title-on', 'cr-booted');
      this._title = { t: 0, mx: 0, my: 0, cx: this.player.pos.x, cz: this.player.pos.z };
      const go = () => { this.feClosePanel(); this.dismissTitleScreen(); };
      t.querySelector('.fe-go').addEventListener('click', (e) => { e.stopPropagation(); go(); });
      this._titleKey = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); go(); } };
      window.addEventListener('keydown', this._titleKey, true);
      t.addEventListener('mousemove', (e) => { if (!this._title) return; this._title.mx = e.clientX / window.innerWidth - 0.5; this._title.my = e.clientY / window.innerHeight - 0.5; });
      Embers.start();
    },
    dismissTitleScreen() {
      const r = orig.dismissTitleScreen ? orig.dismissTitleScreen.apply(this, arguments) : undefined;
      if (this.releaseDeferredLoads) setTimeout(() => this.releaseDeferredLoads(false), 180);
      if (isTouch() && !this._prewarmed) setTimeout(() => this.prewarmShaders && this.prewarmShaders(), 450);
      setTimeout(() => Embers.start(), 50);                        // keeps drifting on the hero / account screens
      return r;
    },

    // ---- the rift in the upper sky, always behind the rooftops ----------------------------------
    feEnsureRift() {
      const F = this.feInit();
      // When mmo_sky.js provides the integrated sky dome rift, it renders behind every rooftop/tower with zero plane clipping
      if (this.skyUniforms && this.skyUniforms.uRiftScale) {
        if (F.rift) F.rift.visible = false;
        return null;
      }
      if (F.rift || !this.scene) return F.rift;
      const m = F.rift = CR_RIFT.make(this.scene, 1.7);
      m.renderOrder = 5;                                            // after the sky dome, before (and behind) nothing opaque
      m.onBeforeRender = (renderer, scene, cam) => {
        const portrait = window.innerHeight > window.innerWidth;
        const D = 240;
        cam.getWorldDirection(_f);
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
        const W = portrait ? D * 0.62 : D * 1.08, H = W / 1.7;
        m.position.copy(cam.position).addScaledVector(_f, D).addScaledVector(_r, portrait ? D * 0.02 : D * 0.2).addScaledVector(_u, portrait ? D * 0.34 : D * 0.27);
        m.quaternion.copy(cam.quaternion);
        m.scale.set(W, H, 1);
        m.updateMatrixWorld();
        m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld);
        m.normalMatrix.getNormalMatrix(m.modelViewMatrix);
      };
      return m;
    },
    feFrontOn() {
      const b = document.body.classList;
      if (this.isInWorld || b.contains('cr-lyra-call')) return false;
      const hm = document.getElementById('hero-modal');
      const hs = !!(hm && hm.classList.contains('active') && hm.classList.contains('hs'));
      return b.contains('cr-title-on') || b.contains('hs-open') || b.contains('cr-acct-on') || hs;
    },

    renderFrame() {
      const F = this._fe || (this.feFrontOn() ? this.feInit() : null);
      if (F) {
        const on = this.feFrontOn();
        const skyHandlesRift = !!(this.skyUniforms && this.skyUniforms.uRiftScale);
        if (F.rift) F.rift.visible = on && !skyHandlesRift;
        if (on) {
          const now = performance.now(), dt = Math.min(0.05, F.last ? (now - F.last) / 1000 : 0.016); F.last = now;
          if (!skyHandlesRift && F.rift) {
            const b = CR_RIFT.tick(F.rift, dt, !reduced(), (k) => this.feStrike(k));
            F.flashV = Math.max(b, F.flashV - dt * 3);
          } else {
            const sb = (this.skyUniforms && this.skyUniforms.uRiftBolt) ? this.skyUniforms.uRiftBolt.value : 0;
            F.flashV = Math.max(sb, F.flashV - dt * 3);
          }
          F.flash.style.opacity = (F.flashV * 0.42).toFixed(3);
          if (!Embers.raf && Embers.on()) Embers.start();
        } else if (F.flashV) { F.flashV = 0; F.flash.style.opacity = '0'; }
      }
      return orig.renderFrame.apply(this, arguments);
    },
    feStrike(k) {
      const F = this._fe; if (!F) return;
      F.flashV = Math.max(F.flashV, k);
      const n = document.querySelector('#cr-title .fe-name');
      if (n && k >= 1) { n.classList.remove('sheen'); void n.offsetWidth; n.classList.add('sheen'); }
      const A = this.audio;
      if (k >= 1 && this.feFrontOn() && A && !A.muted && A.ctx && A.ctx.state === 'running' && A.buffers && A.buffers.fs_impact_low) {
        A.playSample('fs_impact_low', 0.55 + Math.random() * 0.08, 0.08);
      }
    },
    // the strike lights the rooftops: the scene's lights spike for a moment
    applyDayNight(dt) {
      const r = orig.applyDayNight ? orig.applyDayNight.apply(this, arguments) : undefined;
      const F = this._fe;
      if (F && F.flashV > 0.01 && this.feFrontOn() && !(this.skyUniforms && this.skyUniforms.uRiftScale)) {
        if (this.hemiLight) this.hemiLight.intensity += F.flashV * 0.9;
        if (this.sunLight) this.sunLight.intensity += F.flashV * 0.7;
      }
      return r;
    },

    // ---- the opening's first wave stays clean: tutorial popups wait until it is cleared ----------
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      const O = this._op;
      const w1 = !!(O && !O.done && (O.wave || 1) <= 1 && (O.kills || 0) < 3);
      if (w1 !== !!this._feW1) { this._feW1 = w1; document.body.classList.toggle('cr-w1', w1); }
      if (this.isInWorld !== !!this._feIn) { this._feIn = !!this.isInWorld; document.body.classList.toggle('cr-ingame', this._feIn); if (this._feIn) this.feClosePanel(); }
      return r;
    }
  });
})();
