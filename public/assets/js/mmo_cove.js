/* =============================================================================
 * Chrono-Rift — the prologue cove: a map of its own for a new hero's opening (?cove=0 = off)
 *
 *  Shipwreck Cove is built in Blender from BlenderKit assets (tools/prologue/*.py) and shipped as one
 *  scrambled pack (assets/world/cove.crpk): the asset licence asks that players can't easily pull the
 *  models out, so nothing ships as a plain .glb or image. It is unpacked in memory here.
 *
 *  The cove sits far outside the world (COVE_X). While the hero is in it, its own ground, sky, sea and
 *  rules replace the world's: height and collision from its height grid, the world's scenery hidden,
 *  its own name, no climate or region banners.
 *
 *  The story (every new hero, except the Lyra cold open):
 *   1. The hero wakes on the sand beside a wrecked ship as Ignaroth dives over it and rakes the beach with fire;
 *      Lyra's voice calls from up the beach.
 *   2. An imp climbs out of the fire (first fight), then the lessons lead along the sand to her light.
 *   3. The opening fight of mmo_prologue.js / mmo_bossopen.js runs here, facing the sea: ember spawn,
 *      then Ignaroth out of a rift over the water, wing break, retreat.
 *   4. Lyra opens a portal: a loading screen, then the Rift Gate in Ashenvale, and the hunt carries on.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const Q = new URLSearchParams(location.search);
  window.CR_COVE = Q.get('cove') !== '0';
  const PACK_URL = window.CR_COVE_PACK_URL || 'assets/world/cove.crpk?v=3';
  const COVE_X = 9000, COVE_Z = 0;                       // game position of the Blender origin
  // One heading for the dragon, the sand wake and the stereo pass.
  const PASS = { vx: 17, vz: 5, ahead: 14, offshore: 1.6, rate: 0.70 };
  // Blender (x, y, z) -> game (COVE_X + x, z, COVE_Z - y)
  const g2b = (gx, gz) => [gx - COVE_X, COVE_Z - gz];
  const b2g = (bx, by) => [COVE_X + bx, COVE_Z - by];
  // the hero wakes by the wrecked rowboat; Lyra waits near the waterline (the game camera sits ~20 m behind
  // the hero, inland: the fight needs open sand between it and the cliffs)
  // the tutorial runs the length of the beach, west to east: wake at the far end, every beat in a place of its
  // own along the sand (a marker to walk to, the rowboat to run to, then each fight a little further on), and
  // Lyra's light at the end of it, where Ignaroth comes. ~85 m, all of it on open sand between surf and cliffs
  const WAKE = b2g(-60, 11), MEET = b2g(24, 6);
  // (1 is only the way the hero faces; the first imp climbs out of the dragon's fire a few steps from where they lay)
  const STATION = { 1: b2g(-46, 10), 3: b2g(-49, 10.4), 2: b2g(-29, 11), 4: b2g(-16, 10), 5: b2g(-4, 10), 6: b2g(9, 8) };
  // The lessons in the order they are met. Danger first: half the new players left while the opening was still
  // a walk along an empty beach. The numbers are the lessons' names for the coach, the music and the statistics.
  const LESSONS = [3, 2, 4, 5, 6, 7], lessonNo = (n) => LESSONS.indexOf(n) + 1;
  window.CR_COVE_LESSON = (n) => '0' + lessonNo(+n) + ' / 0' + LESSONS.length;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const _dvP = V(0, 0, 0), _dvV = V(0, 0, 0);
  const UI = () => window.CR_OP_UI || { talk() {}, voiced() {}, heroTalk() {}, caption() {}, hideTalk() {}, LYRA: ['Lyra', 'assets/icons/portrait_lyra.webp'] };
  const footing = 'FIND YOUR FOOTING';
  const walkHint = () => [...'WASD'].map(k => '<kbd>' + (window.CR_KEYS ? CR_KEYS.k(k) : k) + '</kbd>').join('') + ' Move · <kbd>RMB</kbd> drag to look';
  const frameCove = stage => { if (window.CR_COVE_FRAME) window.CR_COVE_FRAME(stage); };
  const lyra = (t, s) => { const u = UI(); u.talk(u.LYRA[0], u.LYRA[1], t, s || 5); };
  const lyraV = (id, t, s, w) => { const u = UI(); if (u.voiced && game) u.voiced(game, id, u.LYRA[0], u.LYRA[1], t, s, w); else lyra(t, s); };
  // seconds of speech still to come; afterTalk runs fn once nobody is speaking (after minMs, at most capMs)
  // an animation held still at one moment (LoopOnce, clamped, time scale 0)
  const cvHold = (x, t) => { x.reset(); x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; x.setEffectiveTimeScale(0); x.setEffectiveWeight(1); x.play(); x.time = t; };
  const talkLeft = () => { const u = UI(); return u.speechLeft ? u.speechLeft() : 0; };
  // waking on the sand: eyelids over the screen (closed behind the loading screen), they flutter open as Lyra
  // calls, the haze clears. ?eyes=0 turns it off.
  const EYES_ON = Q.get('eyes') !== '0';
  const eyes = (open, ms, haze) => {
    if (!EYES_ON) return;
    let el = document.getElementById('cr-eyes');
    if (!el) {
      if (open !== 0) return;
      const st = document.createElement('style'); st.id = 'cr-eyes-css';
      st.textContent = '#cr-eyes{position:fixed;inset:0;z-index:2147480000;pointer-events:none;overflow:hidden}'
        + '#cr-eyes .lid{position:absolute;left:-25vw;width:150vw;height:100vh;background:#030305;transition:transform var(--ms,600ms) cubic-bezier(.45,.05,.3,1);'
        + 'box-shadow:0 0 70px 50px #030305}'
        + '#cr-eyes .top{top:-50vh;border-radius:0 0 50% 50%/0 0 22% 22%}'
        + '#cr-eyes .bot{bottom:-50vh;border-radius:50% 50% 0 0/22% 22% 0 0}'
        + '#cr-eyes .hz{position:absolute;inset:0;backdrop-filter:blur(9px) saturate(.6) brightness(.75);-webkit-backdrop-filter:blur(9px) saturate(.6) brightness(.75);'
        + 'background:radial-gradient(ellipse at 50% 50%,rgba(255,236,200,.05),rgba(10,8,14,.35));transition:opacity var(--hz,1200ms) ease}';
      document.head.appendChild(st);
      el = document.createElement('div'); el.id = 'cr-eyes';
      el.innerHTML = '<div class="hz"></div><div class="lid top"></div><div class="lid bot"></div>';
      document.body.appendChild(el);
    }
    if (open === null) { el.remove(); return; }
    el.style.setProperty('--ms', (ms || 600) + 'ms');
    const y = Math.max(0, Math.min(1, open)) * 62;                     // how far each lid draws back (vh)
    el.querySelector('.top').style.transform = 'translateY(-' + y + 'vh)';
    el.querySelector('.bot').style.transform = 'translateY(' + y + 'vh)';
    if (haze != null) { el.style.setProperty('--hz', Math.max(300, ms || 600) + 'ms'); el.querySelector('.hz').style.opacity = String(haze); }
  };
  // the elixir beat can't be missed: a big pulsing key (or 'tap the red flask') mid-screen, a red low-health
  // vignette, and a ring on the flask button itself
  const healCue = (on, touch) => {
    let el = document.getElementById('cr-heal-cue');
    if (!on) { if (el) { el.classList.add('gone'); setTimeout(() => el.remove(), 450); } return; }
    if (el) return;
    if (!document.getElementById('cr-heal-css')) {
      const st = document.createElement('style'); st.id = 'cr-heal-css';
      st.textContent = '#cr-heal-cue{position:fixed;inset:0;z-index:47;pointer-events:none;transition:opacity .4s}#cr-heal-cue.gone{opacity:0}'
        + '#cr-heal-cue .vg{position:absolute;inset:0;box-shadow:inset 0 0 140px 40px rgba(200,20,40,.55);animation:crHealVg 1.2s ease-in-out infinite}'
        + '@keyframes crHealVg{50%{box-shadow:inset 0 0 90px 20px rgba(200,20,40,.25)}}'
        + '#cr-heal-cue .bx{position:absolute;left:50%;top:56%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:10px;animation:crHealIn .5s cubic-bezier(.2,.9,.25,1.2)}'
        + '@keyframes crHealIn{from{opacity:0;transform:translate(-50%,-40%) scale(.8)}}'
        + '#cr-heal-cue .k{width:72px;height:72px;display:grid;place-items:center;border-radius:12px;font:800 38px "Plus Jakarta Sans",Inter,sans-serif;color:#fff4d2;'
        + 'background:linear-gradient(180deg,#5a1a22,#2a0a10);border:2px solid #ff6b7d;box-shadow:0 6px 0 #1a0508,0 0 30px rgba(255,80,100,.7),inset 0 1px 0 rgba(255,255,255,.25);animation:crHealK 1s ease-in-out infinite}'
        + '@keyframes crHealK{50%{transform:translateY(3px) scale(.96);box-shadow:0 3px 0 #1a0508,0 0 46px rgba(255,90,110,.95),inset 0 1px 0 rgba(255,255,255,.25)}}'
        + '#cr-heal-cue .t{font:600 20px "Cinzel",serif;letter-spacing:.16em;color:#ffd7dc;text-shadow:0 0 18px rgba(255,60,90,.8),0 2px 8px #000;text-align:center}'
        + '#cr-heal-cue .s{font:600 13px "Plus Jakarta Sans",Inter,sans-serif;color:#f5e2e4;text-shadow:0 2px 6px #000}'
        + 'body.touch-ui #cr-heal-cue .bx{top:34%}body.touch-ui #cr-heal-cue .t{font-size:16px}';
      document.head.appendChild(st);
    }
    el = document.createElement('div'); el.id = 'cr-heal-cue';
    el.innerHTML = '<div class="vg"></div><div class="bx">' + (touch ? '<div class="k">\u{1F9EA}</div><div class="t">TAP THE RED FLASK</div><div class="s">bottom right \u2198 \u00B7 heals half your health</div>'
      : '<div class="k">C</div><div class="t">PRESS C TO DRINK</div><div class="s">your elixir heals half your health</div>') + '</div>';
    document.body.appendChild(el);
  };
  const afterTalk = (fn, minMs, capMs) => {
    const t0 = performance.now();
    const go = () => { const t = performance.now() - t0; if (t >= (minMs || 0) && (talkLeft() < 0.25 || t > (capMs || 12000))) fn(); else setTimeout(go, 100); };
    setTimeout(go, Math.min(minMs || 0, 100));
  };
  const HERO_REPLIES_0 = {
    vanguard: "My sword still answers my hand… Whoever you are, I'm on my way!",
    ranger: "Hehe, still got my aim! Hang tight—I'll clear these embers and reach your light!",
    arcanist: "These rift tears… I can feel the timelines trembling. Guide me, I'm coming!",
    berserker: "Ha! Little fire imps? Keep that light shining—I'm smashing straight through!",
  };

  // ---- lightweight cinematic helpers (shared with mmo_bossopen.js) ----------------------------
  window.CR_PRO_LETTERBOX = function (on) {
    let el = document.getElementById('cr-cine-bars');
    if (!el) {
      if (!on) return;
      if (!document.getElementById('cr-cine-css')) {
        const st = document.createElement('style'); st.id = 'cr-cine-css';
        st.textContent = '#cr-cine-bars{position:fixed;inset:0;z-index:25;pointer-events:none;overflow:hidden}'
          + '#cr-cine-bars .bar{position:absolute;left:0;right:0;height:5.4vh;background:#040509;transition:transform .5s cubic-bezier(.22,.8,.2,1);will-change:transform}'
          + '#cr-cine-bars .bar.top{top:0;transform:translateY(-102%);box-shadow:0 8px 26px 8px rgba(4,5,9,.72)}'
          + '#cr-cine-bars .bar.bot{bottom:0;transform:translateY(102%);box-shadow:0 -8px 26px 8px rgba(4,5,9,.72)}'
          + '#cr-cine-bars.on .bar.top,#cr-cine-bars.on .bar.bot{transform:translateY(0)}';
        document.head.appendChild(st);
      }
      el = document.createElement('div'); el.id = 'cr-cine-bars';
      el.innerHTML = '<div class="bar top"></div><div class="bar bot"></div>';
      document.body.appendChild(el);
      // Establish the initial transforms without forcing layout on the cut frame.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (el.dataset.enter === '1') el.classList.add('on');
      }));
      el.dataset.enter = '1';
      return;
    }
    el.dataset.enter = on ? '1' : '0';
    el.classList.toggle('on', !!on);
  };

  window.CR_PRO_FLASH = function (bgCss, durMs) {
    if (!allowFlash()) return;
    let el = document.getElementById('cr-pro-flash');
    if (!el) {
      el = document.createElement('div'); el.id = 'cr-pro-flash';
      el.style.cssText = 'position:fixed;inset:0;z-index:47;pointer-events:none;opacity:0;will-change:opacity;';
      document.body.appendChild(el);
    }
    el.style.background = bgCss || 'radial-gradient(circle, rgba(255,235,170,.42), rgba(255,180,60,0) 72%)';
    el.getAnimations().forEach(a => a.cancel());
    el.animate([{opacity:1},{opacity:0}], { duration: Math.max(250, durMs || 650), easing:'ease-out' });
  };

  const airNoise = new WeakMap();
  window.CR_PRO_SFX = function (g, kind) {
    const A = g && g.audio;
    const ctx = A && A.ctx;
    if (!ctx || A.muted || ctx.state !== 'running') return;
    if (A.playPassage) {
      const right = kind === 'flyby' && g.camera?.matrixWorld?.elements;
      const side = right ? (PASS.vx * right[0] + PASS.vz * right[8] >= 0 ? .74 : -.74) : undefined;
      if (A.playPassage(kind, side)) return;
    }
    const out = A.sfxGain || A.masterGain || ctx.destination;
    const now = ctx.currentTime;
    const noiseBuf = () => {
      if (airNoise.has(ctx)) return airNoise.get(ctx);
      const len = Math.ceil(ctx.sampleRate * 2);
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      airNoise.set(ctx, b);
      return b;
    };
    try {
      if (kind === 'flyby' || kind === 'landing') {
        const land = kind === 'landing';
        const bus = !land && ctx.createStereoPanner ? ctx.createStereoPanner() : out;
        if (bus !== out) {
          // Pan across the screen in the projected direction of the dragon's flight.
          const right = g.camera.matrixWorld.elements;
          const side = PASS.vx * right[0] + PASS.vz * right[8] >= 0 ? 0.74 : -0.74;
          bus.pan.setValueAtTime(-side, now);
          bus.pan.linearRampToValueAtTime(side, now + 0.95);
          bus.connect(out);
        }
        const pulse = (delay, attack, tail, freq, end, level, noise) => {
          const t = now + delay, gain = ctx.createGain();
          const src = noise ? ctx.createBufferSource() : ctx.createOscillator();
          const filter = noise ? ctx.createBiquadFilter() : src;
          if (noise) {
            src.buffer = noiseBuf();
            filter.type = 'bandpass'; filter.Q.value = 0.78; src.connect(filter);
          }
          filter.frequency.setValueAtTime(freq, t);
          filter.frequency.exponentialRampToValueAtTime(end, t + tail);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(level, t + attack);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + tail);
          filter.connect(gain); gain.connect(bus); src.start(t); src.stop(t + tail);
        };
        if (land) {
          // Brief grit, low impact and a delayed scatter before Lyra speaks.
          if (A.buffers && A.buffers.fs_impact_big && A.playSample) A.playSample('fs_impact_big', 0.82, 0.36);
          pulse(0, 0.012, 0.78, 98, 34, 0.22, false);
          pulse(0.06, 0.035, 0.76, 2300, 360, 0.15, true);
          pulse(0.19, 0.025, 0.64, 1150, 280, 0.09, true);
        } else {
          pulse(0, 0.42, 1.38, 1250, 175, 0.28, true);
          pulse(0.23, 0.21, 1.12, 114, 42, 0.16, false);
          pulse(0.55, 0.08, 0.88, 580, 145, 0.12, true);
        }
      } else if (kind === 'burn') {
        const osc = ctx.createOscillator(), og = ctx.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(140, now); osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);
        og.gain.setValueAtTime(0.26, now); og.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(og); og.connect(out); osc.start(now); osc.stop(now + 0.48);
        const ns = ctx.createBufferSource(); ns.buffer = noiseBuf();
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, now); lp.frequency.exponentialRampToValueAtTime(280, now + 0.8);
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.22, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
        ns.connect(lp); lp.connect(ng); ng.connect(out); ns.start(now); ns.stop(now + 0.85);
      } else if (kind === 'skycrack') {
        const ns = ctx.createBufferSource(); ns.buffer = noiseBuf();
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3600, now); lp.frequency.exponentialRampToValueAtTime(160, now + 1.65);
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.32, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
        ns.connect(lp); lp.connect(ng); ng.connect(out); ns.start(now); ns.stop(now + 1.72);
        const sub = ctx.createOscillator(), sg = ctx.createGain();
        sub.type = 'triangle'; sub.frequency.setValueAtTime(96, now); sub.frequency.exponentialRampToValueAtTime(32, now + 1.2);
        sg.gain.setValueAtTime(0.28, now); sg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
        sub.connect(sg); sg.connect(out); sub.start(now); sub.stop(now + 1.3);
      } else if (kind === 'tether') {
        [523.25, 783.99].forEach((f, idx) => {
          const osc = ctx.createOscillator(), og = ctx.createGain();
          osc.type = 'sine'; osc.frequency.setValueAtTime(f * 0.92, now); osc.frequency.exponentialRampToValueAtTime(f, now + 0.35);
          og.gain.setValueAtTime(0.001, now); og.gain.linearRampToValueAtTime(idx ? 0.08 : 0.11, now + 0.25); og.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
          osc.connect(og); og.connect(out); osc.start(now); osc.stop(now + 1.55);
        });
      } else if (kind === 'sunrise') {
        [293.66, 440.0, 587.33, 739.99].forEach((f, idx) => {
          const osc = ctx.createOscillator(), og = ctx.createGain();
          osc.type = 'sine'; osc.frequency.setValueAtTime(f, now + idx * 0.07);
          og.gain.setValueAtTime(0.001, now + idx * 0.07); og.gain.linearRampToValueAtTime(0.07, now + idx * 0.07 + 0.45); og.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
          osc.connect(og); og.connect(out); osc.start(now + idx * 0.07); osc.stop(now + 2.25);
        });
      } else if (kind === 'portalstep') {
        [392.0, 587.33, 783.99, 1046.5].forEach((f, idx) => {
          const osc = ctx.createOscillator(), og = ctx.createGain();
          osc.type = 'triangle'; osc.frequency.setValueAtTime(f, now + idx * 0.06);
          og.gain.setValueAtTime(0.001, now + idx * 0.06); og.gain.linearRampToValueAtTime(0.08, now + idx * 0.06 + 0.08); og.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
          osc.connect(og); og.connect(out); osc.start(now + idx * 0.06); osc.stop(now + 1.0);
        });
      }
    } catch (e) { /* audio optional */ }
  };

  const COVE_MOODS = {
    dawn:    { sky: 0xffecdd, fog: 0xb3a1a0, density: 0.0049, sun: 0xffbb78, key: 2.6, upper: 0x6fa8f4, lower: 0x8a6650, fill: 0.72, exposure: 1.02, glare: 1.24 },
    storm:   { sky: 0xa5a2ce, fog: 0x837fa4, density: 0.008, sun: 0xb9c9ef, key: 1.25, upper: 0x909fef, lower: 0x684963, fill: 0.55, exposure: 0.90, glare: 0.12 },
    wrath:   { sky: 0xda857b, fog: 0x754555, density: 0.010, sun: 0xff9758, key: 1.55, upper: 0xaa91ff, lower: 0x984444, fill: 0.60, exposure: 0.88, glare: 0.08 },
    sunrise: { sky: 0xffeac9, fog: 0xecd1ad, density: 0.0029, sun: 0xffe6bc, key: 2.3, upper: 0xa9d6ff, lower: 0xc39067, fill: 0.85, exposure: 1.10, glare: 1.2 },
  };
  const moodColors = ['sky', 'fog', 'sun', 'upper', 'lower'];
  const moodScalars = ['density', 'key', 'fill', 'exposure', 'glare'];
  for (const mood of Object.values(COVE_MOODS)) {
    for (const name of moodColors) mood[name] = new THREE.Color(mood[name]);
  }
  const flashColor = new THREE.Color(0xf6ecff);
  const violetFlash = new THREE.Color(0xa77bff);
  const _rv = new THREE.Vector3();
  const _cvSz = new THREE.Vector2();
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  const allowFlash = () => !document.body.classList.contains('cr-noflash') && !(reducedMotion && reducedMotion.matches);

  // Use the same spherical projection as the PMREM, including on the film of receding water.
  const COVE_LIGHT_GLSL = `
    #include <common>
    uniform vec3 uSun, uSunColor, uTint, uHaze;
    uniform float uGlare, uDensity;
    vec3 coveSky(sampler2D panorama, vec3 dir) {
      vec2 pUv = equirectUv(dir);
      #if __VERSION__ >= 300
        // where the panorama's two ends meet the coordinate jumps by one; without this the seam shows as a thin line
        vec2 gx = dFdx(pUv), gy = dFdy(pUv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
        vec3 base = sRGBToLinear(textureGrad(panorama, pUv, gx, gy)).rgb * uTint;
      #else
        vec3 base = sRGBToLinear(texture2D(panorama, pUv)).rgb * uTint;
      #endif
      float d = max(0.0, 1.0 - dot(dir, uSun));
      float halo = 0.25 * exp(-12.0 * d) + 0.55 * exp(-175.0 * d);
      vec3 light = uSunColor * uGlare * (halo + 2.2 * (1.0 - smoothstep(0.00012, 0.00048, d)));
      // Amber light through the low break in the storm clouds. Sampling this same
      // lobe with the wave reflection vectors carries the light out to sea.
      float breakDist = max(0.0, 1.0 - dot(dir, normalize(vec3(0.86, 0.16, 0.48))));
      float dawn = smoothstep(0.94, 1.22, uGlare);
      light += vec3(1.0, 0.48, 0.15) * dawn * (0.42 + base.r) / (1.0 + 190.0 * breakDist);
      // Warm cloud edges below a cooler ceiling. The reflected sky uses the same gradient.
      float blue = dawn * smoothstep(.035,.41,dir.y);
      base *= mix(vec3(1.),vec3(.39,.69,1.14),blue);
      light += vec3(.48,.16,.046) * dawn / (1.0 + 28.0 * breakDist);
      // A break in the cloud bank behind the wreck. Both the sea and
      // sky sample this radiance, so the reflection follows the view.
      vec3 dawnDir = normalize(vec3(.14,.098,1.));
      float sunD = max(0.,1.-dot(dir,dawnDir));
      float nearSun = dawn / (1. + 32.*sunD);
      vec3 bronze = vec3(1.,.37,.095);
      float skyBand = 1. - smoothstep(.04,.27,abs(dir.y-.08));
      base *= mix(vec3(1.), vec3(.58,.52,.69),dawn);
      light += bronze * nearSun * (.39 + 1.32*skyBand*base.r);
      light += vec3(1.,.65,.28) * dawn * (2.8/(1.+1500.*sunD)
             + 4.8*(1.-smoothstep(.00012,.00019,sunD)));
      // Meet the sea's far fog exactly at the horizon, even at low pitch.
      return mix(uHaze, base + light, smoothstep(.0, .077, dir.y));
    }`;
  let _moteTex = null;
  function makeMoteTex() {
    if (_moteTex) return _moteTex;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const x = cv.getContext('2d', { willReadFrequently: true });
    const rg = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    rg.addColorStop(0, 'rgba(255,252,225,1)');
    rg.addColorStop(0.35, 'rgba(255,214,108,0.75)');
    rg.addColorStop(1, 'rgba(255,180,60,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
    _moteTex = new THREE.CanvasTexture(cv);
    return _moteTex;
  }

  // One instanced camera-facing quad for all 14 lights. The vertex shader follows
  // the same cove height field as the player, with no per-light CPU terrain lookups.
  function buildGuides() {
    const mat = new THREE.MeshBasicMaterial({ map: makeMoteTex(), color: 0xffdf78, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const path = { value: new THREE.Vector4() }, motion = { value: new THREE.Vector2() };
    mat.userData.noTerrain = true;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, window.TERRAIN_UNIFORMS, { uPath: path, uMotion: motion });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        ${window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }'}
        uniform vec4 uPath;
        uniform vec2 uMotion;
        attribute float aIndex;`).replace('#include <project_vertex>', `
        float t = uMotion.x;
        float u = fract(aIndex / 14.0 + t * 0.22);
        float arch = sin(u * PI);
        float sway = sin(u * 3.0 * PI + t * 2.4 + aIndex) * 0.65;
        vec2 xz = uPath.xy + uPath.zw * (1.6 + u * uMotion.y) + vec2(-uPath.w, uPath.z) * sway;
        float y = terrainHeightAt(xz) + 0.5 + arch * 0.65 + sin(t * 3.0 + aIndex) * 0.14;
        vec4 mvPosition = viewMatrix * vec4(xz.x, y, xz.y, 1.0);
        float spread = smoothstep(1.5, 12.0, uMotion.y);
        mvPosition.xy += position.xy * mix(0.19, 0.43, spread) * (0.65 + 0.45 * arch) * (0.85 + 0.15 * sin(t * 4.0 + aIndex));
        gl_Position = projectionMatrix * mvPosition;`);
    };
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute('aIndex', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 14 }, (_, i) => i), 1));
    const mesh = new THREE.InstancedMesh(geo, mat, 14);
    mesh.name = 'cove_motes'; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 11;
    return { mesh, path, motion };
  }

  // ---------------------------------------------------------------------------------------------
  // the pack: 'CRPK' | ver | seed | len | body ^ xorshift32(seed)
  // ---------------------------------------------------------------------------------------------
  let packP = null;
  function crpkOpen(url) {
    const prog = (f, l) => { if (game && game.lvProgress) game.lvProgress(f, l); };
    const early = window.CR_COVE_FETCH;
    window.CR_COVE_FETCH = null;
    window.CR_COVE_ASKED = true;                          // a pick from now on does not fetch it again (index.html)
    return (early ? early.then(r => r || fetch(url)) : fetch(url)).then((r) => {
      if (!r.ok) throw new Error('cove pack ' + r.status);
      const total = +r.headers.get('content-length') || 0;
      if (!r.body || !r.body.getReader || !total) return r.arrayBuffer();
      // read it in pieces so the loading screen shows the real download (0.70 of the bar; the rest is building)
      // (a compressed response reports its compressed length: the bytes read can run past it)
      const rd = r.body.getReader();
      let out = new Uint8Array(total), got = 0, last = -1;
      const mb = (n) => (n / 1048576).toFixed(1);
      const pump = () => rd.read().then(({ done, value }) => {
        if (done) return got === out.length ? out.buffer : out.buffer.slice(0, got);
        if (got + value.length > out.length) {
          const larger = new Uint8Array(Math.max(got + value.length, 2 * out.length));
          larger.set(out); out = larger;
        }
        out.set(value, got); got += value.length;
        const percent = Math.min(100, Math.floor(100 * got / total));
        if (percent !== last) {
          last = percent;
          prog(0.007 * percent, 'Downloading the cove · ' + mb(Math.min(got, total)) + ' / ' + mb(total) + ' MB');
        }
        return pump();
      });
      return pump();
    }).then(async (ab) => {
      prog(0.72, 'Unpacking');
      const dv = new DataView(ab);
      if (dv.getUint32(0, true) !== 0x4b505243) throw new Error('not a CRPK');
      let x = dv.getUint32(8, true) >>> 0;
      const len = dv.getUint32(12, true);
      const w = new Uint32Array(ab, 16, len >> 2);
      // Carry the pack's stream state across slices so slow CPUs can paint the loader.
      let sliceStart = performance.now();
      for (let i = 0; i < w.length;) {
        const end = Math.min(i + 65536, w.length);
        for (; i < end; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; w[i] ^= x; }
        if (i < w.length && performance.now() - sliceStart >= 5) {
          await new Promise(resolve => setTimeout(resolve, 0));
          sliceStart = performance.now();
        }
      }
      const body = new Uint8Array(ab, 16, len);
      const ilen = new DataView(ab, 16, 4).getUint32(0, true);
      const index = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + ilen)));
      const base = 4 + ilen;
      return {
        index,
        bytes(n) { const e = index[n]; return e ? body.subarray(base + e[0], base + e[0] + e[1]) : null; },
        buffer(n) { const b = this.bytes(n); return b ? b.slice().buffer : null; },
        blob(n) { const e = index[n]; return e ? new Blob([this.bytes(n)], { type: e[2] }) : null; },
      };
    });
  }
  function loadPack() {
    if (!packP) packP = crpkOpen(PACK_URL).catch(err => { packP = null; throw err; });
    return packP;
  }
  function texFrom(pack, name, srgb, repeat) {
    return createImageBitmap(pack.blob(name), { imageOrientation: 'flipY' }).then((bmp) => {
      const t = new THREE.Texture(bmp);
      t.flipY = false;                                    // flipped when decoded (ImageBitmaps can't be flipped on upload)
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 8; t.needsUpdate = true;
      return t;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // the height grid (game metres), bilinear
  // ---------------------------------------------------------------------------------------------
  function parseTerrain(buf) {
    const dv = new DataView(buf);
    const nx = dv.getInt32(4, true), ny = dv.getInt32(8, true);
    const x0 = dv.getFloat32(12, true), y0 = dv.getFloat32(16, true), step = dv.getFloat32(20, true);
    const h = new Float32Array(buf.slice(24, 24 + nx * ny * 4));
    const splat = new Uint8Array(buf.slice(24 + nx * ny * 4, 24 + nx * ny * 8));
    const T = { nx, ny, x0, y0, step, h, splat };
    T.at = (bx, by) => {                                  // Blender coordinates
      let fx = (bx - x0) / step, fy = (by - y0) / step;
      if (fx < 0 || fy < 0 || fx > nx - 1 || fy > ny - 1) return -12;
      const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(ny - 2, Math.floor(fy));
      fx -= i; fy -= j;
      const a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
    return T;
  }

  // ---------------------------------------------------------------------------------------------
  // ground: four PBR layers blended by the splat weights (R sand, G wet sand, B rock, A grass)
  // ---------------------------------------------------------------------------------------------
  function groundMaterial(tx) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    m.userData.noTerrain = true;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        tC0: { value: tx.sand_color }, tC1: { value: tx.wet_color }, tC2: { value: tx.rock_color }, tC3: { value: tx.grass_color },
        tN0: { value: tx.sand_normal }, tN1: { value: tx.wet_normal }, tN2: { value: tx.rock_normal }, tN3: { value: tx.grass_normal },
        tR1: { value: tx.wet_rough },
        tile: { value: new THREE.Vector4(3.0, 3.5, 7.0, 4.0) },
      });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tC0, tC1, tC2, tC3, tN0, tN1, tN2, tN3, tR1;
uniform vec4 tile;
varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;
vec4 cvW;
vec3 cvN;
#ifdef CV_SAND_LOW
#define CV_RIPPLE 0.
#else
#define CV_RIPPLE 1.
#endif
float cvGH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cvGN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(cvGH(i), cvGH(i + vec2(1.,0.)), f.x), mix(cvGH(i + vec2(0.,1.)), cvGH(i + vec2(1.,1.)), f.x), f.y);
}
// two samples at different scales and angles: hides the tiling of a single texture
vec4 cvPlanar(sampler2D t, float s) {
  vec2 uv = vWP.xz / s;
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.37 + 0.31;
  return mix(texture2D(t, uv), texture2D(t, uv2), 0.35);
}
vec3 cvTriW() { vec3 b = pow(abs(normalize(vWN)), vec3(4.0)); return b / (b.x + b.y + b.z); }
vec4 cvTri(sampler2D t, float s) {
  vec3 b = cvTriW();
  return texture2D(t, vWP.zy / s) * b.x + cvPlanar(t, s) * b.y + texture2D(t, vWP.xy / s) * b.z;
}
vec3 cvTriN(sampler2D t, float s) {
  vec3 b = cvTriW(), n0 = normalize(vWN);
  vec3 nx = texture2D(t, vWP.zy / s).xyz * 2.0 - 1.0, ny = cvPlanar(t, s).xyz * 2.0 - 1.0, nz = texture2D(t, vWP.xy / s).xyz * 2.0 - 1.0;
  return vec3(0.0, nx.y, nx.x) * sign(n0.x) * b.x + vec3(ny.x, 0.0, ny.y) * b.y + vec3(nz.x, nz.y, 0.0) * sign(n0.z) * b.z;
}`)
        .replace('#include <map_fragment>', `
cvW = vSplat / max(0.001, vSplat.x + vSplat.y + vSplat.z + vSplat.w);
#ifndef CV_SAND_LOW
{ // the beach ends at the foot of the cliffs: the ground that shows between their ledges is rock
  float up = smoothstep(2.5, 4.3, vWP.y + (cvGN(vWP.xz * .55) - .5) * 1.7) * cvW.x * .86;
  cvW.x -= up; cvW.z += up;
}
#endif
vec3 cS = sRGBToLinear(cvPlanar(tC0, tile.x)).rgb;
vec3 cW = sRGBToLinear(cvPlanar(tC1, tile.y)).rgb;
vec3 cR = sRGBToLinear(cvTri(tC2, tile.z)).rgb * vec3(0.62, 0.55, 0.47);
vec3 cG = sRGBToLinear(cvPlanar(tC3, tile.w)).rgb;
// wet sand darkens toward the waterline
float film = 1.0 - smoothstep(.04, .97, vWP.y);
cW *= mix(vec3(.94,.96,1.04), vec3(.37,.53,.60), film);
// Broad, wind-swept stripes share the sand read used to bend the ripple crests.
float wash = texture2D(tC0, vWP.xz * vec2(.026,.069) + .17).g;
// Receding tide left a broken fan of damp sand around the castaway.
vec2 castaway = vWP.xz - vec2(${WAKE[0].toFixed(1)}, ${WAKE[1].toFixed(1)});
vec2 fan = vec2(castaway.x * .49, (castaway.y + .23 * castaway.x) * .84);
float damp = (1. - smoothstep(.24, 1.28, dot(fan,fan) + (wash-.5)*.81)) * cvW.x;
// Shell streaks and cool pockets in the damp sand. Break up the
// shoreline with the same grain used by the shallow-water highlights.
float tide = 1.-smoothstep(.14,.87,vWP.y+(wash-.53)*.95);
damp = max(damp, tide * cvW.x);
float dune = smoothstep(.42,.69,wash);
cS = mix(cS,vec3(.62,.46,.29),.34) * mix(vec3(.91,.90,.99),vec3(1.18,1.10,1.02),dune);
cS *= mix(vec3(.66,.68,.75),vec3(1.07,1.01,.91),smoothstep(.28,.74,wash));
cS = mix(cS, cW * vec3(.57,.66,.85), .78 * damp);
cR = mix(cR,vec3(.12,.125,.16),.27);
cG *= vec3(.83,1.12,1.07);
// broad drifts of paler and deeper sand (tens of metres), so the beach is never one flat beige
float cvMac = texture2D(tC0, vWP.xz * .0057 + .41).r * .6 + texture2D(tC1, vWP.xz * .0131 - .2).g * .4;
cS *= mix(vec3(.86,.85,.88), vec3(1.09,1.05,.98), smoothstep(.3,.72,cvMac));
// how much of this point is a bare steep bank rather than beach
float cvBank = smoothstep(.13, .27, 1. - normalize(vWN).y + (wash - .5) * .10) * smoothstep(1.9, 3.4, vWP.y + (cvMac - .5) * 1.5) * cvW.x;
#ifndef CV_SAND_LOW
{
  // cool packed sand by the water, honey in the middle, sun-bleached at the back of the beach
  float up = vWP.y + (wash - .5) * 1.5 + (cvMac - .5) * 1.6;
  cS = mix(vec3(dot(cS, vec3(.3,.55,.15))), cS, .80);
  cS *= mix(vec3(.72,.79,.90), vec3(1.10,1.09,1.12), smoothstep(.55, 2.5, up));
  // the headland's bare face: weathered sandstone in tilted beds
  float bed = vWP.y * .92 + vWP.x * .055 + (wash - .5) * 1.1 + (cvMac - .5) * 2. + cvGN(vWP.xz * .13) * 2.4 + cvGN(vWP.xz * .7 + vWP.y * .5) * .5;
  float seam = smoothstep(.30, .5, abs(fract(bed) - .5)), thin = smoothstep(.25, .5, abs(fract(bed * 3.7 + .3) - .5));
  vec3 stone = mix(vec3(.50,.345,.215), vec3(.66,.52,.36), fract(sin(floor(bed + .5) * 12.98) * 43758.5));
  stone *= (.50 + 2.3 * dot(cR, vec3(.33))) * (1. - .42 * seam) * (1. - .16 * thin);
  cS = mix(cS, stone, cvBank * .88);
  // the same beds run on through the rock-weighted ground above it
  float hi = smoothstep(2.4, 4.6, vWP.y);
  cR *= mix(1., (1. - .30 * seam) * (1. - .13 * thin) * mix(.84, 1.16, fract(sin(floor(bed + .5) * 12.98) * 43758.5)), hi);
}
#endif
diffuseColor.rgb *= cS * cvW.x + cW * cvW.y + cR * cvW.z + cG * cvW.w;
// wind ripples on dry sand (faint on wet), only near the camera (20-45 m fade, no shimmer far out)
float cvNear = 1.0 - smoothstep(20.0, 45.0, length(vWP - cameraPosition));
vec2 cvRd = vec2(0.82, 0.57);
float cvPh = dot(vWP.xz, cvRd) * 11.42 + wash * 7.0;   // ~0.55 m wavelength, warped
#ifndef CV_SAND_LOW
cvPh += cvGN(vWP.xz * .17) * 13. + cvGN(vWP.xz * .61 + 5.) * 2.6;   // crests wander, fork and die out
#endif
// patches: ripples come and go across the beach instead of covering it evenly
float cvPatch = mix(smoothstep(.15,.8,dune), smoothstep(.44, .72, cvGN(vWP.xz * .085 + 2.7) * .7 + cvGN(vWP.xz * .31) * .3), CV_RIPPLE) * (1. - cvBank);
float cvRipK = cvNear * cvPatch * (cvW.x + cvW.y * 0.3) * (1.0 - cvW.z) * (1.0 - cvW.w);
diffuseColor.rgb *= 1.0 - mix(.058, .10, CV_RIPPLE) * cvRipK * (0.5 - 0.5 * sin(cvPh));
#ifndef CV_SAND_LOW
{
  // the last high tide's line: ribbons of dried weed, then shell and pebble thinning out up the beach
  float line = vWP.y - 1.02 - (wash - .5) * .8 - (cvMac - .5) * .7;
  float sandK = cvW.x * (1. - damp) * (1. - cvBank);
  float clump = cvGN(vWP.xz * 1.15 + 7.) * .50 + cvGN(vWP.xz * 3.7) * .32 + cvGN(vWP.xz * vec2(9., 15.)) * .18;
  float weed = exp(-line * line * 42.) * smoothstep(.60, .70, clump) * (.55 + .45 * cvGN(vWP.xz * 31.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.060,.046,.026), weed * .74 * sandK);
  // shells and pebbles, one to a cell, each with a lit side and a small shadow
  float drift = smoothstep(.48, .78, cvGN(vWP.xz * .42 + 11.) * .65 + cvGN(vWP.xz * 1.3) * .35);
  float sown = .012 + drift * (.05 + .34 * exp(-line * line * 5.));
  for (int k = 0; k < 2; k++) {
    float cs = k == 0 ? 1.7 : 3.9;
    vec2 pc = mat2(.8,-.6,.6,.8) * vWP.xz * cs + float(k) * 3.3, id = floor(pc);
    vec3 r = fract(sin(vec3(dot(id, vec2(127.1,311.7)), dot(id, vec2(269.5,183.3)), dot(id, vec2(419.2,371.9)))) * 43758.5453);
    if (r.z < sown) {
      float q = fract(r.z * 971.), rad = mix(.055, .13, q) * (k == 0 ? 1. : 1.35), ca = cos(r.x * 6.28), sa = sin(r.x * 6.28);
      vec2 dp = fract(pc) - (.25 + .5 * r.xy), e = mat2(ca, -sa, sa, ca) * dp * vec2(1., 1.45);
      float dd = length(e) / rad, aa = clamp(fwidth(dd), .05, 1.);
      float body = (1. - smoothstep(1. - aa, 1. + aa, dd)) * sandK * smoothstep(1.4, .5, aa);
      float shade = (1. - smoothstep(.6, 1.7, length(dp + vec2(.6,.4) * rad) / rad)) * sandK * cvNear;
      vec3 tone = q < .30 ? vec3(.62,.55,.46) : (q < .7 ? vec3(.27,.25,.24) : (q < .87 ? vec3(.60,.39,.31) : vec3(.40,.35,.29)));
      diffuseColor.rgb *= 1. - .42 * shade;
      diffuseColor.rgb = mix(diffuseColor.rgb, tone * (.78 + .42 * clamp(dot(dp, vec2(.8,.5)) / rad, -1., 1.)), body);
    }
  }
}
#endif
// the seam where rock meets sand sits in its own shade
float cvBase = smoothstep(0.03, 0.38, cvW.z) * (1.0 - smoothstep(0.55, 0.95, cvW.z));
diffuseColor.rgb *= 1.0 - .39 * cvBase;
vec2 nDry = texture2D(tN0,vWP.xz/tile.x).xy;
vec2 nWet = texture2D(tN1,vWP.xz/tile.y).xy;
vec2 nTurf = texture2D(tN3,vWP.xz/tile.w).xy;
vec3 n0 = normalize(vWN);
cvN = (vec3(nDry.x,0.,nDry.y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.x * (.16 + .25*cvNear)
    + (vec3(nWet.x,0.,nWet.y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.y * mix(.36,.14,film)
    + cvTriN(tN2, tile.z) * (cvW.z * .57 + cvBank * .62)
    + (vec3(nTurf.x,0.,nTurf.y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.w * .44;
cvN += vec3(cvRd.x, 0.0, cvRd.y) * (-cos(cvPh) * mix(.07, .10, CV_RIPPLE) * cvRipK);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = .91 * cvW.x   // dry sand
    + mix(.25,.47,texture2D(tR1,vWP.xz/tile.y).g) * (1.-.42*film) * cvW.y                                                   // wet sand
    + 0.88 * cvW.z + .86 * cvW.w;
roughnessFactor = mix(roughnessFactor, .29 + .18*wash, damp);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ // low light on wet sand is a broken streak of glints with a ceiling, never a flat white strip
  vec3 sp = reflectedLight.directSpecular; float l = max(sp.r, max(sp.g, sp.b));
  #ifndef CV_SAND_LOW
  float br = cvGN(vWP.xz * 6.3) * .35 + cvGN(vWP.xz * 17.) * .40 + cvGN(vWP.xz * vec2(.23, .41)) * .25;
  sp *= mix(1., mix(.45, 1.15, smoothstep(.30, .72, br)), cvNear * smoothstep(.05, .5, l));
  #endif
  reflectedLight.directSpecular = sp / (1. + l * 1.9);
}`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(normalize(normalize(vWN) + cvN), 0.0)).xyz);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifndef CV_SAND_LOW
// Quartz glints: a few grains per cell catch the sun at their own angle, so they twinkle as the
// camera moves. Dry sand only, near the camera.
{
  vec2 gc = floor(vWP.xz * 26.0);
  float gh = fract(sin(dot(gc, vec2(41.3, 289.1))) * 43758.5453);
  if (gh > 0.972) {
    vec2 gj = vec2(fract(gh * 37.1), fract(gh * 91.7)) - 0.5;
    vec3 gn = normalize(vec3(gj.x * 1.3, 1.0, gj.y * 1.3));
    vec3 gv = normalize(cameraPosition - vWP);
    float gs = pow(max(0.0, dot(reflect(-gv, gn), normalize(vec3(0.78, 0.51, 0.37)))), 48.0);
    vec2 gf = fract(vWP.xz * 26.0) - 0.5;
    float dot1 = 1.0 - smoothstep(0.08, 0.22, length(gf));
    totalEmissiveRadiance += vec3(1.0, 0.92, 0.78) * gs * dot1 * cvNear * cvW.x * (1.0 - damp) * 3.2;
  }
}
#endif`);
    };
    if (SEA_LOW) m.defines = { CV_SAND_LOW: 1 };
    return m;
  }

  // ---------------------------------------------------------------------------------------------
  // contact shade under the cliffs, rocks, logs and wreck: one static mesh that hugs the sand. Each
  // footprint is the prop's lowest band of vertices in its own rotated frame; the shade is darkest at
  // the footprint's edge and fades out over a margin that grows with the prop.
  // ---------------------------------------------------------------------------------------------
  const CONTACT_SKIP = /Grass_cluster|Beach_rock_ground|rigging|cove_/i;
  function contactStrength(name) {
    if (/Driftwood|Log|ribs/i.test(name)) return 0.32;
    if (/Cliff/i.test(name)) return 0.3;
    if (/Boat|ship|Circle/i.test(name)) return 0.30;
    // the flat scanned slabs barely rise from the sand: a wide dark ring around them reads as a decal
    if (/Scan_Beach_rock/i.test(name)) return 0.14;
    return 0.33;
  }
  function buildContactShade(P, T, grass) {
    const pos = [], aoP = [], aoH = [], idx = [];
    const v = new THREE.Vector3();
    P.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || CONTACT_SKIP.test(o.name)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((m) => m && /rigging/i.test(m.name || ''))) return;
      const pa = o.geometry.attributes.position, n = pa.count, stp = Math.max(1, Math.floor(n / 20000));
      let cx = 0, cz = 0, k = 0;
      const pts = [];
      for (let i = 0; i < n; i += stp) {
        v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
        const g = T.at(...g2b(v.x, v.z));
        if (g < -11 || v.y - g > 0.7 || v.y - g < -0.25) continue;    // only what meets the sand (not buried rock)
        pts.push(v.x, v.z); cx += v.x; cz += v.z; k++;
      }
      if (k < 6) return;
      cx /= k; cz /= k;
      let sxx = 0, szz = 0, sxz = 0;
      for (let i = 0; i < pts.length; i += 2) { const dx = pts[i] - cx, dz = pts[i + 1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ax = Math.cos(ang), az = Math.sin(ang);   // the footprint's long axis
      let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9;
      for (let i = 0; i < pts.length; i += 2) {
        const dx = pts[i] - cx, dz = pts[i + 1] - cz, u = dx * ax + dz * az, w = -dx * az + dz * ax;
        if (u < u0) u0 = u; if (u > u1) u1 = u; if (w < w0) w0 = w; if (w > w1) w1 = w;
      }
      const hu = Math.max(0.25, (u1 - u0) / 2), hw = Math.max(0.25, (w1 - w0) / 2);
      const ou = (u0 + u1) / 2, ow = (w0 + w1) / 2;
      const strength = contactStrength(o.name + ' ' + mats.map((m) => m && m.name).join(' '));
      if (Math.max(hu, hw) > 5) {
        // cliffs and the hull: one ellipse would sweep across open sand, so lay small soft discs along
        // the real outline (where the mesh meets the sand); overlaps build up a band along the base
        const seen = new Set();
        for (let i = 0; i < pts.length; i += 2) {
          const kx = Math.round(pts[i] / 1.6), kz = Math.round(pts[i + 1] / 1.6), key = kx + ',' + kz;
          if (seen.has(key)) continue;
          seen.add(key);
          addDecal(kx * 1.6, kz * 1.6, 1, 0, 0.55, 0.55, 0.9, strength * 0.42);
        }
      } else {
        const margin = Math.max(0.35, Math.min(1.4, 0.3 + 0.08 * Math.min(hu, hw)));
        addDecal(cx + ou * ax - ow * az, cz + ou * az + ow * ax, ax, az, hu, hw, margin, strength);
      }
    });
    function addDecal(ccx, ccz, ax, az, hu, hw, margin, strength) {
      const ext = [hu * 1.1 + margin, hw * 1.1 + margin], cell = Math.max(T.step, 0.5);
      const su = Math.min(32, Math.max(2, Math.ceil(ext[0] * 2 / cell))), sw = Math.min(32, Math.max(2, Math.ceil(ext[1] * 2 / cell)));
      const base = pos.length / 3;
      for (let j = 0; j <= sw; j++) for (let i = 0; i <= su; i++) {
        const lu = -ext[0] + (2 * ext[0] * i) / su, lw = -ext[1] + (2 * ext[1] * j) / sw;
        const x = ccx + lu * ax - lw * az, z = ccz + lu * az + lw * ax;
        pos.push(x, T.at(...g2b(x, z)) + 0.05, z);
        aoP.push(lu, lw); aoH.push(hu, hw, margin, strength);
      }
      for (let j = 0; j < sw; j++) for (let i = 0; i < su; i++) {
        const a = base + j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    // Reuse the contact pass for the new rye. Keep these decals off the high cliffs.
    if (grass) for (const cell of grass.cells) {
      for (let i = 0; i < cell.pos.length; i++) {
        const p = cell.pos[i];
        if (p.y > 5) continue;
        const s = cell.base[i].getMaxScaleOnAxis();
        addDecal(p.x, p.z, 1, 0, .12*s, .11*s, .22*s, .39);
      }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aoP', new THREE.Float32BufferAttribute(aoP, 2));
    g.setAttribute('aoH', new THREE.Float32BufferAttribute(aoH, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, THREE.UniformsLib.fog, { uTint: { value: new THREE.Color(0.03, 0.04, 0.06) } }),
      vertexShader: `
        #include <common>
        #include <fog_pars_vertex>
        attribute vec2 aoP; attribute vec4 aoH;
        varying vec2 vP; varying vec4 vH;
        void main() {
          vP = aoP; vH = aoH;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uTint;
        varying vec2 vP; varying vec4 vH;
        #include <fog_pars_fragment>
        // drifted sand never lies in a clean oval
        void main() {
          vec2 hr = vH.xy * 1.1;                                       // the ellipse that covers the base outline
          float e = length(vP / hr);
          float th = atan(vP.y, vP.x), s0 = vH.x * 7.3 + vH.y * 3.1;
          e *= 1.0 + 0.10 * sin(th * 3.0 + s0) + 0.07 * sin(th * 7.0 - s0 * 1.7) + 0.04 * sin(th * 13.0 + s0 * 2.3);
          float d = max(0.0, e - 0.96) * min(hr.x, hr.y) / vH.z;       // 0 on the outline, 1 at the margin
          float a = 0.75 * vH.w * pow(1.0 - smoothstep(0.0, 1.0, d), 1.6) * (0.55 + 0.45 * (1.0 - smoothstep(0.0, 0.4, d)));
          #ifdef USE_FOG
            a *= exp(-fogDensity * fogDensity * fogDepth * fogDepth);
          #endif
          if (a < 0.004) discard;
          gl_FragColor = vec4(uTint, a);
        }`,
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    m.userData.noTerrain = true;
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'cove_contact'; mesh.renderOrder = 1;
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------
  // Beach rye. Bake colour into bent blades, then share the geometry across
  // the authored placements and smaller pockets under the lee of the cliffs.
  const GRASS_CELL = 48, GRASS_FADE = [95, 120];
  function buildGrass(P, G, T, topAt) {
    const src = [];
    P.traverse((o) => { if (o.isMesh && /Grass_cluster/i.test(o.name)) src.push(o); });
    if (src.length < 4 || src.some((o) => o.geometry !== src[0].geometry || o.material !== src[0].material)) return null;
    let seed = 6729;
    const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
    const xyz = [], colors = [], idx = [];
    // Marram-style tuft: thin curved blades (three bends, a pointed tip), olive-green with straw tips,
    // dark at the root where it meets the sand. Blades lean outward and arc over.
    const BLADES = SEA_LOW ? 40 : 64;
    for (let i = 0; i < BLADES; i++) {
      const angle = i * 2.39996 + rand() * .3, dx = Math.cos(angle), dz = Math.sin(angle);
      const r = .24 * Math.sqrt(rand()), x = r * dx, z = r * dz;
      const h = .26 + rand() * .30 - r * .45, w = .009 + rand() * .009;
      const dry = rand(), straw = dry < .2, lean = .06 + r * .75 + rand() * .12;
      const j = xyz.length / 3;
      const LV = [0, .35, .7, 1];
      for (const f of LV) {
        const bend = f * f * lean;
        const side = w * (1 - f * .85);
        for (const s of (f === 1 ? [0] : [-side, side])) {
          xyz.push(x + dx * bend + dz * s, h * f * (1 - .18 * f * lean) - .03, z + dz * bend - dx * s);
          // root: damp sand brown; body: olive / sea-green; tip: straw
          const tipK = f * f, body = Math.min(1, f * 2.2);
          let cr = .12 + body * (straw ? .30 : .12), cg = .11 + body * (straw ? .25 : .235), cb = .065 + body * (straw ? .11 : .09);
          cr += tipK * (straw ? .26 : .13); cg += tipK * (straw ? .19 : .11); cb += tipK * .04;
          colors.push(cr, cg, cb);
        }
      }
      idx.push(j,j+1,j+2, j+2,j+1,j+3, j+2,j+3,j+4, j+4,j+3,j+5, j+4,j+5,j+6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const gs = geo.boundingSphere, cells = new Map();
    function add(matrix) {
      const k = Math.floor(matrix.elements[12] / GRASS_CELL) + ',' + Math.floor(matrix.elements[14] / GRASS_CELL);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(matrix);
    }
    for (const o of src) add(o.matrixWorld.clone());
    // Work in cove metres. Only dress dry ledges outside the tutorial corridor.
    for (let x = -65; x < 48; x += 2.2 + rand()*4) {
      let d = 16;
      while (d < 36 && topAt(COVE_X+x, -d) < T.at(x,d) + 1.3) d++;
      if (d === 36) continue;
      const count = SEA_LOW ? 4 : 13;
      for (let i = 0; i < count; i++) {
        const bx = x + rand()*4 - 2, by = d - .6 - rand()*3.5, y = T.at(bx,by);
        if (by < 14 || y < .9 || topAt(COVE_X+bx,-by) > y + .28) continue;
        const s = .8 + rand()*1.4;
        const m = new THREE.Matrix4().makeRotationY(rand()*6.28);
        m.scale(V(s, s*1.18, s)).setPosition(COVE_X+bx, y-.025, -by);
        add(m);
      }
    }
    const out = [], breeze = { value: new THREE.Vector2() };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.userData.noTerrain = true;
    if (!SEA_LOW && !(reducedMotion && reducedMotion.matches)) {
      // Pin the roots and bend tips
      // downwind in world space, independent of each tuft's random rotation.
      mat.onBeforeCompile = sh => {
        sh.uniforms.uBreeze = breeze;
        sh.vertexShader = 'uniform vec2 uBreeze;\nvarying float vCvT;\n' + sh.vertexShader
          .replace('#include <color_vertex>', `#include <color_vertex>
          // each tuft its own shade: greener, bluer or drier
          float cvTuft = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);
          vColor.rgb *= mix(vec3(.9, 1.04, 1.02), vec3(1.13, 1.0, .8), cvTuft);`)
          .replace('#include <project_vertex>', `
          vec4 clump = instanceMatrix * vec4(transformed, 1.0);
          float tip = smoothstep(0.0, 0.42, position.y);
          float phase = dot(clump.xz, vec2(0.38, -0.64)) + uBreeze.x;
          float sc = length(instanceMatrix[1].xyz);
          clump.xz += vec2(-0.55, 0.84) * tip * (0.6 + 0.4 * sin(phase)) * uBreeze.y * sc;
          // blade flutter on top of the gust: each blade at its own rate
          float fl = sin(uBreeze.x * 9.0 + position.x * 37.0 + position.z * 29.0);
          clump.xz += vec2(0.84, 0.55) * fl * tip * tip * 0.022 * sc * (0.4 + 6.0 * uBreeze.y);
          // light through the blades when the low sun is behind them
          vec3 cvV = normalize(cameraPosition - clump.xyz);
          vCvT = pow(max(0.0, dot(cvV, -normalize(vec3(0.78, 0.51, 0.37)))), 3.0) * tip;
          vec4 mvPosition = modelViewMatrix * clump;
          gl_Position = projectionMatrix * mvPosition;`);
        sh.fragmentShader = 'varying float vCvT;\n' + sh.fragmentShader
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vec3(1.0, 0.82, 0.48) * vCvT * 0.8;');
      };
      mat.customProgramCacheKey = () => 'cove-grass2';
    }
    for (const list of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.name = 'cove_grass'; im.receiveShadow = true; im.castShadow = false;
      im.frustumCulled = false;                                      // r128 culls instances by the source sphere: done per cell below
      const base = list, pos = base.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
      const sphere = new THREE.Sphere().setFromPoints(pos);
      let maxS = 1;
      base.forEach((m, i) => { im.setMatrixAt(i, m); maxS = Math.max(maxS, m.getMaxScaleOnAxis()); });
      sphere.radius += (gs.radius + gs.center.length() + 0.05) * maxS;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceMatrix.needsUpdate = true;
      G.add(im);
      out.push({ im, base, pos, sphere, k: base.map(() => 1) });
    }
    for (const o of src) o.parent.remove(o);
    return { cells: out, breeze, t: 0, frustum: new THREE.Frustum(), pm: new THREE.Matrix4(), m: new THREE.Matrix4(), sv: new THREE.Matrix4() };
  }
  function tickGrass(GR, cam, dt, air) {
    if (!GR || !cam) return;
    if (air) GR.breeze.value.set(air.drift * 0.75, air.wind * 0.013);
    GR.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    GR.frustum.setFromProjectionMatrix(GR.pm);
    GR.t -= dt;
    const lod = GR.t <= 0;
    if (lod) GR.t = 0.25;
    const cp = cam.position;
    for (const c of GR.cells) {
      const near = c.sphere.center.distanceTo(cp) - c.sphere.radius < GRASS_FADE[1];
      const wasVisible = c.im.visible;
      c.im.visible = near && GR.frustum.intersectsSphere(c.sphere);
      if (!c.im.visible || (!lod && wasVisible)) continue;
      let dirty = false;
      for (let i = 0; i < c.base.length; i++) {
        const d = c.pos[i].distanceTo(cp), k = 1 - THREE.MathUtils.smoothstep(d, GRASS_FADE[0], GRASS_FADE[1]);
        if (Math.abs(k - c.k[i]) < 0.04 && !(k === 0 && c.k[i] !== 0) && !(k === 1 && c.k[i] !== 1)) continue;
        c.k[i] = k; dirty = true;
      }
      if (dirty) {
        let count = 0;
        for (let i = 0; i < c.base.length; i++) {
          const k = c.k[i];
          if (!k) continue;
          GR.m.copy(c.base[i]).multiply(GR.sv.makeScale(k, k, k));
          c.im.setMatrixAt(count++, GR.m);
        }
        c.im.count = count;
        c.im.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // air over the cove: drifting sand, falling ash, spray where the waves land and low coastal mist.
  // Four THREE.Points, all motion on the GPU (one uniform update a frame). Sand and ash live in a box
  // around the hero that wraps in world space, so they stay put as the hero walks through them.
  // ---------------------------------------------------------------------------------------------
  const ATMO_V = `
    #include <common>
    #include <fog_pars_vertex>
    __TERRAIN__
    attribute vec4 seed; attribute vec3 anchor;
    uniform float uTime, uScale, uSize, uMode, uRise, uSpeed;
    uniform vec3 uCenter, uBox, uWind;
    varying float vA;
    float cvGround(vec2 xz) { return terrainHeightAt(xz); }
    void main() {
      vec3 wp; float a = 1.0;
      if (uMode < 0.5) {
        // For sand and ash uWind is integrated displacement. Spray uses the current velocity.
        vec3 base = seed.xyz * uBox * 7.0 + uWind * (0.6 + 0.8 * seed.w);
        base.y += uRise * (0.5 + seed.w) * uTime;
        vec3 h = uBox * 0.5;
        wp.xz = uCenter.xz + mod(base.xz - uCenter.xz + h.xz, uBox.xz) - h.xz;
        float yy = mod(base.y, uBox.y);
        wp.y = cvGround(wp.xz) + yy;
        float e = max(abs(wp.x - uCenter.x) / h.x, abs(wp.z - uCenter.z) / h.z);
        a = (1.0 - smoothstep(0.7, 1.0, e)) * smoothstep(0.0, 0.12, yy / uBox.y) * (1.0 - smoothstep(0.8, 1.0, yy / uBox.y));
        a *= 0.35 + 0.65 * smoothstep(0.25, 0.85, 0.5 + 0.5 * sin(uTime * 0.6 + seed.w * 6.2832 + wp.x * 0.07));   // gusts
      } else if (uMode < 1.5) {
        float ph = fract(uTime * uSpeed * (0.7 + 0.6 * seed.w) + seed.x);
        wp = anchor + vec3((seed.y - 0.5) * 2.0 + uWind.x * ph * 0.9, sin(ph * PI) * (0.4 + 1.3 * seed.z), (seed.z - 0.5) * 2.0 + uWind.z * ph * 0.9);
        a = sin(ph * PI) * smoothstep(0.0, 0.2, ph);
      } else if (uMode < 2.5) {
        wp = anchor + vec3(sin(uTime * 0.031 + seed.x * 6.2832) * 7.0, 0.5 + seed.y * 1.8, cos(uTime * 0.027 + seed.y * 6.2832) * 7.0);
        a = 0.55 + 0.45 * sin(uTime * 0.05 + seed.w * 6.2832);
      } else {
        // A travelling wing gust or a radial landing plume, following the beach height field.
        float age = max(0.0, uTime - seed.z * 0.32);
        float life = clamp(age / (0.65 + seed.w * 0.84), 0.0, 1.0);
        float reach = life * (2.0 - life);
        float angle = seed.x * 2.0 * PI;
        vec2 axis = normalize(vec2(${PASS.vx.toFixed(1)}, ${PASS.vz.toFixed(1)}));
        vec2 trail = axis * ((seed.z - 0.5) * 9.0 + reach * 7.0)
                   + vec2(-axis.y, axis.x) * (seed.x - 0.5) * (6.0 + reach * 12.0);
        vec2 radial = vec2(cos(angle), sin(angle)) * (1.2 + reach * (5.5 + seed.y * 8.0));
        wp.xz = uCenter.xz + mix(trail, radial, uMode - 3.0);
        float ground = cvGround(wp.xz);
        wp.y = ground + 0.12 + 4.0 * life * (1.0 - life) * (0.28 + seed.y * (uMode - 2.45));
        a = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.22, 1.0, life)) * smoothstep(-0.15, 0.25, ground);
      }
      vA = a;
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = uSize * (0.6 + 0.8 * seed.w) * uScale / max(0.5, -mvPosition.z);
      if (uMode > 2.5) {
        vA *= smoothstep(1.0, 5.0, -mvPosition.z);
        gl_PointSize = min(gl_PointSize, 104.0) * step(0.01, vA);
      } else if (uMode > 1.5) {
        vA *= smoothstep(3.0, 12.0, -mvPosition.z);
        gl_PointSize = min(gl_PointSize, 0.85 * uScale) * step(0.01, vA);
      }
      #include <fog_vertex>
    }`;
  const ATMO_F = `
    uniform vec3 uColor; uniform float uOpacity, uSoft;
    varying float vA;
    #include <fog_pars_fragment>
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      float a = pow(1.0 - r, uSoft) * vA * uOpacity;
      if (a < 0.003) discard;
      gl_FragColor = vec4(uColor, a);
      #include <fog_fragment>
    }`;
  function atmoPoints(n, mode, opts, anchors) {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(n * 4), anc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
      if (anchors && anchors.length) { const a = anchors[i % anchors.length]; anc[i * 3] = a[0]; anc[i * 3 + 1] = a[1]; anc[i * 3 + 2] = a[2]; }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));    // unused (moved in the shader)
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('anchor', new THREE.BufferAttribute(anc, 3));
    const TU = window.TERRAIN_UNIFORMS || {};
    const m = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, THREE.UniformsLib.fog, TU, {
        uTime: { value: 0 }, uScale: { value: 400 }, uSize: { value: opts.size }, uMode: { value: mode },
        uRise: { value: opts.rise || 0 }, uSpeed: { value: opts.speed || 0 },
        uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...(opts.box || [1, 1, 1])) }, uWind: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color(opts.color) }, uOpacity: { value: 0 }, uSoft: { value: opts.soft || 1.5 },
      }),
      vertexShader: ATMO_V.replace('__TERRAIN__', window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }'),
      fragmentShader: ATMO_F,
      transparent: true, depthWrite: false, fog: true, blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    m.userData.noTerrain = true;
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false; pts.renderOrder = 6; pts.name = 'cove_air_' + opts.name;
    return pts;
  }
  function buildAtmos(T, light) {
    // where the sea meets the sand, and a band of open water beyond it
    const shore = [], water = [];
    const { nx, ny, h, x0, y0, step } = T;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, v = h[k];
      const [gx, gz] = [COVE_X + x0 + i * step, COVE_Z - (y0 + j * step)];
      if (v > -0.3 && v < 0.4 && Math.min(h[k - 1], h[k + 1], h[k - nx], h[k + nx]) < -0.35) shore.push([gx, Math.max(0, v), gz]);
      else if (v < -0.8 && v > -6 && (i + j) % 3 === 0) water.push([gx, 0, gz]);
    }
    const pick = (arr, n) => { const out = []; for (let i = 0; i < n && arr.length; i++) out.push(arr[Math.floor(Math.random() * arr.length)]); return out; };
    const group = new THREE.Group(); group.name = 'cove_air';
    const sand = atmoPoints(260, 0, { name: 'sand', size: 0.07, box: [34, 0.9, 34], color: 0xd9c29a, soft: 1.2 });
    const ash = atmoPoints(320, 0, { name: 'ash', size: 0.11, box: [40, 16, 40], rise: -0.55, color: 0x3a302c, soft: 1.0 });
    const spray = atmoPoints(220, 1, { name: 'spray', size: 0.32, speed: 0.35, color: 0xf2f6f8, soft: 2.0 }, pick(shore, 70));
    const mist = atmoPoints(46, 2, { name: 'mist', size: 22, color: 0xffffff, soft: 2.2 }, pick(water.concat(shore), 46));
    mist.material.uniforms.uColor = light.uHaze;                    // the mist is the haze colour of the moment
    mist.renderOrder = 5;
    const gust = atmoPoints(128, 3, { name: 'gust', size: 1.3, color: 0xf1d49d, soft: 1.75 });
    gust.visible = false;
    group.add(mist, spray, sand, ash, gust);
    return { time: 0, wind: AIR.dawn.wind, drift: 0, group, sand, ash, spray, mist, gust, k: { sand: 0, ash: 0, spray: 0, mist: 0 } };
  }
  function sandGust(A, x, z, landing) {
    if (!A || (reducedMotion && reducedMotion.matches)) return;
    const u = A.gust.material.uniforms;
    u.uCenter.value.set(x, 0, z);
    u.uMode.value = landing ? 4 : 3;
    u.uTime.value = 0;
    u.uSize.value = landing ? 2.3 : 1.45;
    u.uOpacity.value = landing ? 0.54 : 0.38;
    A.gust.visible = true;
  }
  // per-mood strength of each layer (opacity) and the wind (m/s, blowing off the sea)
  const AIR = {
    dawn:    { sand: 0.36, ash: 0.0,  spray: 0.44, mist: 0.09, wind: 1.6 },
    storm:   { sand: 0.55, ash: 0.35, spray: 0.45, mist: 0.10, wind: 3.4 },
    wrath:   { sand: 0.35, ash: 0.85, spray: 0.30, mist: 0.06, wind: 2.4 },
    sunrise: { sand: 0.25, ash: 0.0,  spray: 0.30, mist: 0.05, wind: 1.2 },
  };
  const AIR_LAYERS = ['sand', 'ash', 'spray', 'mist'];
  function tickAtmos(A, game, dt) {
    if (!A) return;
    const M = game._cvMood, act = (M && M.act) || 'dawn', tgt = AIR[act] || AIR.dawn, p = game.player, r = game.renderer;
    const scale = r ? r.domElement.height * 0.5 / Math.tan(THREE.MathUtils.degToRad((game.camera && game.camera.fov) || 60) / 2) : 400;
    const kk = 1 - Math.exp(-dt * 0.8);
    A.wind += (tgt.wind - A.wind) * kk;
    A.time += dt;
    A.drift += A.wind * dt;
    const low = SEA_LOW || game.gfxQuality === 'low';
    if (A.gust.visible) {
      const u = A.gust.material.uniforms;
      u.uScale.value = scale;
      u.uTime.value += dt;
      A.gust.visible = u.uTime.value < 1.82;
      A.gust.geometry.setDrawRange(0, low ? 56 : 128);
    }
    for (const n of AIR_LAYERS) {
      const count = A[n].geometry.attributes.position.count;
      A[n].geometry.setDrawRange(0, low ? count / 2 : count);
      A.k[n] += (tgt[n] - A.k[n]) * kk;
      const u = A[n].material.uniforms;
      u.uTime.value = A.time; u.uScale.value = scale; u.uOpacity.value = A.k[n];
      const wind = n === 'spray' ? A.wind : A.drift;
      u.uWind.value.set(-0.55 * wind, 0, 0.84 * wind);
      if (p && p.pos) u.uCenter.value.set(p.pos.x, 0, p.pos.z);
      A[n].visible = A.k[n] > 0.004;
    }
    A.ash.material.uniforms.uColor.value.setHex(act === 'wrath' ? 0x4a2a20 : 0x3a302c);
  }

  // the wreck's rigging sways a little from the top (pinned where it meets the hull), and the cliffs and
  // rocks get broad colour variation and a dark, glossier wet band at the waterline
  function dressProps(P, uTime) {
    const done = new Set();
    P.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        if (!m || done.has(m)) return;
        const nm = (m.name || '') + ' ' + o.name;
        if (/rigging/i.test(nm)) {
          done.add(m);
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox, prev = m.onBeforeCompile;
          m.onBeforeCompile = function (sh, rr) {
            if (prev) prev.call(this, sh, rr);
            sh.uniforms.uCvTime = uTime;
            sh.uniforms.uCvRig = { value: new THREE.Vector3(bb.min.y, Math.max(0.01, bb.max.y - bb.min.y), 0) };
            sh.vertexShader = sh.vertexShader
              .replace('#include <common>', '#include <common>\nuniform float uCvTime; uniform vec3 uCvRig;')
              .replace('#include <begin_vertex>', `#include <begin_vertex>
                float cvRh = clamp((position.y - uCvRig.x) / uCvRig.y, 0.0, 1.0);
                cvRh *= cvRh;
                transformed.x += sin(uCvTime * 1.3 + position.y * 0.35) * 0.012 * uCvRig.y * cvRh;
                transformed.z += cos(uCvTime * 1.05 + position.x * 0.5) * 0.008 * uCvRig.y * cvRh;`);
          };
          m.customProgramCacheKey = () => 'cove-rigging';
          m.needsUpdate = true;
        } else if (/cliff|rock|mnt_/i.test(nm) && !/ground/i.test(nm)) {
          done.add(m);
          if (m.normalMap && m.normalScale) m.normalScale.multiplyScalar(.56);
          const prev = m.onBeforeCompile;
          m.onBeforeCompile = function (sh, rr) {
            if (prev) prev.call(this, sh, rr);
            sh.vertexShader = sh.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vCvWP; varying vec3 vCvWN;')
              .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCvWN = normalize(mat3(modelMatrix) * objectNormal);');
            sh.fragmentShader = sh.fragmentShader
              .replace('#include <common>', `#include <common>
varying vec3 vCvWP; varying vec3 vCvWN;
float cvH2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cvVN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cvH2(i), cvH2(i + vec2(1.0, 0.0)), f.x), mix(cvH2(i + vec2(0.0, 1.0)), cvH2(i + vec2(1.0, 1.0)), f.x), f.y); }
float cvDust;`)
              .replace('#include <map_fragment>', `#include <map_fragment>
                float cvVar = 0.5 + 0.5 * sin(vCvWP.x * 0.11 + vCvWP.z * 0.07) * cos(vCvWP.z * 0.05 - vCvWP.x * 0.03);
                // Blue shale in the recesses, lichen and sunlit ochre higher up.
                float shelf = smoothstep(1.2,8.0,vCvWP.y + 2.7 * cvVar);
                vec3 shale = mix(vec3(.061,.080,.123),vec3(.17,.164,.135),shelf);
                diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.85,.93,1.04), shale, .37);
                diffuseColor.rgb *= mix(vec3(.82,.91,.99),vec3(1.14,1.07,.94),cvVar);
                diffuseColor.rgb *= 1.0 + 0.05 * sin(vCvWP.y * 2.3 + cvVar * 4.0);             // faint strata
${SEA_LOW ? '' : `// tilted sedimentary beds, in step with the headland's ground mesh
                {
                  float bn = cvVN(vCvWP.xz * .16) * 1.5 + cvVN(vCvWP.xz * .9 + vCvWP.y) * .28;
                  float bed = vCvWP.y * .92 + vCvWP.x * .055 + bn;
                  float seam = smoothstep(.30, .5, abs(fract(bed) - .5)), thin = smoothstep(.25, .5, abs(fract(bed * 3.7 + .3) - .5));
                  float hi = smoothstep(2.4, 4.6, vCvWP.y) * (.45 + .55 * cvVN(vCvWP.xz * .23 + 9.));
                  diffuseColor.rgb *= mix(1., (1. - .44 * seam) * (1. - .18 * thin) * mix(.86, 1.14, fract(sin(floor(bed + .5) * 12.98) * 43758.5)), hi);
                }`}
                // Wind-blown sand settles on every ledge and upward face (broken up by two noise octaves),
                // and drifts up against the base of each rock, so the stone sits in the beach.
                vec3 cvUpN = normalize(vCvWN);
                float cvDn = cvVN(vCvWP.xz * 0.42) * 0.65 + cvVN(vCvWP.xz * 1.9 + 3.1) * 0.35;
                cvDust = smoothstep(0.5, 0.88, cvUpN.y) * smoothstep(0.32, 0.62, cvDn);
                cvDust = max(cvDust, (1.0 - smoothstep(0.35, 1.25, vCvWP.y - 0.55 * cvDn)) * smoothstep(-0.2, 0.4, cvUpN.y) * 0.85);
                cvDust *= smoothstep(0.7, 1.6, vCvWP.y + 0.3 * cvDn);              // the surf washes the reef clean
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.47,.355,.225) * (0.9 + 0.2 * cvDn), cvDust * 0.78);
                float cvWet = (1.0 - smoothstep(0.25, 1.1, vCvWP.y)) * (1.0 - 0.6 * cvDust);
                diffuseColor.rgb *= 1.0 - 0.32 * cvWet;`)
              .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.45 * (1.0 - smoothstep(0.25, 1.1, vCvWP.y))), 0.93, cvDust);');
          };
          m.customProgramCacheKey = () => 'cove-rock2';
          m.needsUpdate = true;
        }
      });
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Ignaroth's reveal: a wing shadow that sweeps over the sand as he flies, and a ring of sand thrown
  // out when he lands. Both are flat grids bent onto the ground in the vertex shader.
  // ---------------------------------------------------------------------------------------------
  const DECAL_V = `
    #include <common>
    #include <fog_pars_vertex>
    __TERRAIN__
    uniform vec3 uC; uniform float uYaw, uSize;
    varying vec2 vP;
    void main() {
      vP = position.xy;
      float c = cos(uYaw), s = sin(uYaw);
      vec2 q = vec2(c * position.x + s * position.y, -s * position.x + c * position.y) * uSize;
      vec3 wp = vec3(uC.x + q.x, 0.0, uC.z + q.y);
      wp.y = terrainHeightAt(wp.xz) + 0.07;
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  function decal(frag, uniforms, segs) {
    const TU = window.TERRAIN_UNIFORMS || {};
    const m = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, THREE.UniformsLib.fog, TU, { uC: { value: new THREE.Vector3() }, uYaw: { value: 0 }, uSize: { value: 1 }, uA: { value: 0 } }, uniforms),
      vertexShader: DECAL_V.replace('__TERRAIN__', window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }'),
      // Mapping plane XY onto world XZ puts the back face toward the sky.
      side: THREE.BackSide,
      fragmentShader: frag, transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    m.userData.noTerrain = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, segs, segs), m);
    mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
    return mesh;
  }
  // Ignaroth's skinned Fly clip baked into a 4x4 atlas. Game +Z runs down the texture.
  const WING_F = `
    uniform sampler2D uAtlas;
    uniform float uA, uPhase, uSoft;
    varying vec2 vP;
    #include <fog_pars_fragment>
    float tap(vec2 tile, vec2 q) { return texture2D(uAtlas, (tile + clamp(q * 0.5 + 0.5, 0.01, 0.99)) * 0.25).r; }
    float wing(float frame) {
      vec2 tile = vec2(mod(frame, 4.0), floor(frame * 0.25)); float s = uSoft;      // the penumbra: wide while he is high
      return tap(tile, vP) * .28 + (tap(tile, vP + vec2(s, 0.)) + tap(tile, vP - vec2(s, 0.)) + tap(tile, vP + vec2(0., s)) + tap(tile, vP - vec2(0., s))) * .11
        + (tap(tile, vP + s * .7) + tap(tile, vP - s * .7) + tap(tile, vP + vec2(s, -s) * .7) + tap(tile, vP - vec2(s, -s) * .7)) * .07;
    }
    void main() {
      float f = fract(uPhase) * 16.0;
      float coverage = mix(wing(floor(f)), wing(mod(floor(f) + 1.0, 16.0)), fract(f));
      if (coverage < 0.01) discard;
      gl_FragColor = vec4(0.045, 0.035, 0.085, smoothstep(0.045, 0.95, coverage) * uA);
      #include <fog_fragment>
    }`;
  // an expanding, broken ring of sand
  const DUST_F = `
    uniform float uA, uR; uniform vec3 uCol; varying vec2 vP;
    #include <fog_pars_fragment>
    float hsh(float n) { return fract(sin(n) * 43758.5453); }
    void main() {
      float r = length(vP), ang = atan(vP.y, vP.x);
      float k = floor((ang + 3.1416) / 6.2832 * 28.0);
      float br = 0.75 + 0.5 * mix(hsh(k), hsh(k + 1.0), fract((ang + 3.1416) / 6.2832 * 28.0));
      float dr = (r - uR) / (0.11 * br);
      float band = exp(-dr * dr) + 0.35 * (1.0 - smoothstep(0.0, uR, r)) * uR;
      float a = band * uA * (1.0 - smoothstep(0.92, 1.0, r));
      gl_FragColor = vec4(uCol, a * 0.8);
      #include <fog_fragment>
    }`;

  // the low reef came in as a field of needles (a scan cut down too far): relax it into rounded, sea-worn rock
  function easeReef(g) {
    const p = g.attributes.position, n = p.count, key = new Map(), w = new Int32Array(n), Q = [];
    for (let i = 0; i < n; i++) { const k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3); let j = key.get(k); if (j == null) { key.set(k, j = Q.length); Q.push([p.getX(i), p.getY(i), p.getZ(i)]); } w[i] = j; }
    const nb = Q.map(() => new Set()), ix = g.index, m = ix ? ix.count : n, at = (i) => w[ix ? ix.getX(i) : i];
    for (let i = 0; i < m; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
    for (let pass = 0; pass < 6; pass++) { const k = pass & 1 ? -.36 : .62, R = Q.map((v, i) => { let x = 0, y = 0, z = 0, c = nb[i].size || 1; nb[i].forEach((j) => { x += Q[j][0]; y += Q[j][1]; z += Q[j][2]; }); return [v[0] + (x / c - v[0]) * k, v[1] + (y / c - v[1]) * k, v[2] + (z / c - v[2]) * k]; }); for (let i = 0; i < Q.length; i++) Q[i] = R[i]; }
    const N = Q.map(() => new THREE.Vector3()), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < m; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); A.fromArray(Q[a]); B.fromArray(Q[b]).sub(A); C.fromArray(Q[c]).sub(A); B.cross(C); N[a].add(B); N[b].add(B); N[c].add(B); }
    N.forEach((v) => v.normalize());
    const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P3.set(Q[w[i]], i * 3); N[w[i]].toArray(N3, i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.computeBoundingBox(); g.computeBoundingSphere();
  }

  // ---------------------------------------------------------------------------------------------
  // the beach as the storm left it. The scans were laid out one by one, evenly: here the logs are thrown
  // together where the tide leaves them, the two sea stacks lose their cut sides and gain broken company,
  // and the ribs of an older wreck stand in the wet sand. Runs before the footprints, camera grid and
  // contact shade are made, so all three follow. Same materials: five more draws at most.
  // ---------------------------------------------------------------------------------------------
  const STREWN = {                                          // cove x, z, turn, scale, sunk, end-over-end tilt
    Log_2: [4.6, -.8, 0, 1.12, .16, 0], Log_4: [7.4, -3.1, .78, .86, .02, .035], Log_3: [-11.2, -14.2, .5, 1, .1, 0], Log_5: [-14.4, -15.6, -.35, .92, .12, 0],
    Log_9: [-12.6, -16.6, .2, .8, .04, 0], Log_6: [23.6, -1.2, .12, .95, .2, 0], Log_8: [25.4, 1.4, .9, 1.05, .08, .03], Log_7: [-30.5, -3.2, .35, .7, .2, 0]
  };
  const _hs = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const _ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k); return (_hs(i, j) * (1 - u) + _hs(i + 1, j) * u) * (1 - v) + (_hs(i, j + 1) * (1 - u) + _hs(i + 1, j + 1) * u) * v; };
  // a rock as the sea leaves it: broad and undercut at the water, narrowing and leaning above
  function wearStack(o, seed, lean) {
    const g = o.geometry = o.geometry.clone(), p = g.attributes.position, v = V(0, 0, 0), inv = o.matrixWorld.clone().invert(), bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(V(0, 0, 0)), top = bb.max.y;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const a = Math.atan2(v.z - c.z, v.x - c.x), h = THREE.MathUtils.clamp(v.y / top, 0, 1), n = _ns(a * 1.7 + seed, h * 3.1 + seed * 2.3), m = _ns(a * 4.3 + seed * 5, h * 8);
      const ledge = Math.floor(h * 5 + n * 1.4) / 5, k = 1.2 - .62 * Math.pow(ledge, 1.25) + (n - .5) * .5 + (m - .5) * .16 + .3 * Math.exp(-h * 14);
      v.x = c.x + (v.x - c.x) * k + lean[0] * h * h * top; v.z = c.z + (v.z - c.z) * k + lean[1] * h * h * top;
      if (h > .55) v.y -= (n * .75 + m * .25) * (h - .55) * top * .72;
      v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  }
  function companion(o, dx, dz, sx, sy, turn) {              // a smaller piece of the same rock, broken off it
    const m = new THREE.Mesh(o.geometry, o.material); m.name = o.name + '_b'; const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(V(0, 0, 0));
    m.matrixAutoUpdate = false;
    m.matrix.makeTranslation(c.x - COVE_X + dx, 0, c.z - COVE_Z + dz).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeScale(sx, sy, sx))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, 0, -c.z)).multiply(o.matrixWorld); return m;
  }
  function wreckRibs(T, mat) {                               // frames of an old hull, half gone into the wet sand
    const pos = [], uv = [], ix = [], X = -20.5, Z = 1.2, TURN = .34, ct = Math.cos(TURN), st = Math.sin(TURN);
    const put = (x, y, z) => { pos.push(X + x * ct + z * st, y, Z - x * st + z * ct); };
    const beam = (pts, w, d, along) => {                     // a squared, tapering timber swept along points
      const b = pos.length / 3; let L = 0;
      pts.forEach((q, i) => {
        const r = pts[Math.min(i + 1, pts.length - 1)], s = pts[Math.max(i - 1, 0)], tx = r[0] - s[0], ty = r[1] - s[1], tz = r[2] - s[2], l = Math.hypot(tx, ty, tz) || 1;
        const k = 1 - .58 * i / (pts.length - 1) + (_hs(i, b) - .5) * .16, n = along ? [0, 1, 0] : [0, -tz / l, ty / l], a = along ? [-tz / l, 0, tx / l] : [1, 0, 0]; if (i) L += Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) * .5;
        for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { put(q[0] + a[0] * e * w * k + n[0] * f * d * k, q[1] + a[1] * e * w * k + n[1] * f * d * k, q[2] + a[2] * e * w * k + n[2] * f * d * k); uv.push(((e + f) * .5 + 1) * .22, L * .34); }
        if (i) for (let j = 0; j < 4; j++) { const A = b + (i - 1) * 5 + j, B = A + 5; ix.push(A, B, A + 1, A + 1, B, B + 1); }
      });
      const e = b + (pts.length - 1) * 5; ix.push(e, e + 1, e + 2, e, e + 2, e + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    };
    const gy = (x, z) => T.at(X + x * ct + z * st, -(Z - x * st + z * ct));
    const N = 8, rib = (i, side) => {                        // lower, narrower and more broken toward the ends
      const x = (i - (N - 1) / 2) * 1.12 + (_hs(i, side + 3) - .5) * .16, f = i / (N - 1), full = .62 + .38 * Math.sin(Math.PI * (.12 + .8 * f)), cut = [.8, .96, 1, .5, .93, 1, .74, .46][(i + (side > 0 ? 0 : 3)) % N], R = 1.95 * full, base = gy(x, 0) - .75, P = [];
      for (let k = 0; k <= 9; k++) { const u = k / 9 * cut, a = -Math.PI / 2 + u * (side > 0 ? 2.75 : 2.45); P.push([x + (f - .5) * .5 * u, base + (Math.sin(a) + 1) * R * 1.08 - side * Math.cos(a) * R * .2, side * (Math.cos(a) * R * .92 + .06)]); }
      return P;
    };
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) if (!(i === 5 && s < 0)) beam(rib(i, s), .1, .15);
    const strake = (s, k, from, to, w) => { const P = []; for (let i = from; i <= to; i++) { const q = rib(i, s), e = q[Math.min(q.length - 1, k)]; P.push([e[0], e[1], e[2] + s * .17]); } beam(P, .035, w, true); };
    strake(1, 3, 0, 5, .13); strake(1, 4, 1, 4, .14); strake(-1, 3, 2, 6, .13);
    beam([[-4.9, gy(-4.9, 0) + 1.15, 0], [-4.5, gy(-4.5, 0) + .12, 0], [-2, gy(-2, 0) - .1, 0], [2.4, gy(2.4, 0) - .16, 0], [5, gy(5, 0) + .02, 0]], .15, .17, true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const flat = g.toNonIndexed(); flat.computeVertexNormals(); const m = mat.clone(); m.name = 'wreck_ribs'; m.side = THREE.DoubleSide; m.color.setRGB(.56, .47, .4); if (m.vertexColors) m.vertexColors = false;
    const o = new THREE.Mesh(flat, m); o.name = 'P_Wreck_ribs'; return o;
  }
  function strewBeach(P, T) {
    const by = {}; P.traverse((o) => { if (o.isMesh) by[o.name] = o; }); const add = [];
    for (const k in STREWN) {
      const o = by['P_Driftwood_' + k]; if (!o) continue; const [x, z, turn, s, sink, tip] = STREWN[k], c = new THREE.Box3().setFromObject(o).getCenter(V(0, 0, 0));
      const h0 = T.at(...g2b(c.x, c.z)), h1 = T.at(x, -z), M = new THREE.Matrix4().makeTranslation(COVE_X + x, h1 + (c.y - h0) * s - sink, COVE_Z + z)
        .multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationZ(tip)).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(o.matrixWorld);
      o.parent.updateMatrixWorld(true); o.matrix.copy(o.parent.matrixWorld).invert().multiply(M); o.matrix.decompose(o.position, o.quaternion, o.scale);
    }
    const E = by.P_Rocky_Cliff_Photoscan_32, W = by.P_Rocky_Cliff_Photoscan_31;
    if (E) { wearStack(E, 3.1, [-.1, .05]); add.push(companion(E, -25, 9, .3, .5, 1.9), companion(E, 21, -13, .5, .66, 3.6)); }
    if (W) { wearStack(W, 7.7, [.09, .05]); add.push(companion(W, 27, 12, .27, .42, 2.4)); }
    if (by.P_Driftwood_Log_2) add.push(wreckRibs(T, by.P_Driftwood_Log_2.material));
    for (const m of add) P.add(m); P.updateMatrixWorld(true);
  }

  function buildGround(T, tx) {
    const { nx, ny, x0, y0, step, h, splat } = T;
    const pos = new Float32Array(nx * ny * 3);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, bx = x0 + i * step, by = y0 + j * step;
      pos[k * 3] = COVE_X + bx; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = COVE_Z - by;
    }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let n = 0;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(splat, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // the triangle winding above faces down after the Y-flip: fix the normals' sign
    const nr = g.attributes.normal.array; for (let i = 1; i < nr.length; i += 3) { /* normals already up? check below */ }
    let up = 0; for (let i = 1; i < nr.length; i += 3) up += nr[i];
    if (up < 0) { for (let i = 0; i < nr.length; i++) nr[i] = -nr[i]; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
    const mesh = new THREE.Mesh(g, groundMaterial(tx));
    mesh.receiveShadow = true; mesh.name = 'cove_ground'; mesh.renderOrder = 2;   // drawn after what stands on it
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------
  // the headland's rock face. The height grid is 2 m wide, so on its own a cliff is a smooth hill. Over every
  // steep part of it grow a finer skin: hard beds that stand out as ledges, blocks that have come loose, and
  // vertical cracks. Built once; same rock, sand and turf as the ground under it.
  // ---------------------------------------------------------------------------------------------
  function buildHeadland(T, tx) {
    const SUB = 5, d = T.step / SUB, X0 = -112, X1 = 112, Y0 = -50, Y1 = 47, nx = Math.round((X1 - X0) / d) + 1, ny = Math.round((Y1 - Y0) / d) + 1;
    const hs = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
    const nz = (x, y, z) => {
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); x -= i; y -= j; z -= k; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
      const L = (a, b, t) => a + (b - a) * t, p = (a, b) => L(L(hs(i, j + a, k + b), hs(i + 1, j + a, k + b), x), 0, 0);
      return L(L(p(0, 0), p(1, 0), y), L(p(0, 1), p(1, 1), y), z);
    };
    const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const soft = (x, y) => (T.at(x, y) * 2 + T.at(x + .9, y) + T.at(x - .9, y) + T.at(x, y + .9) + T.at(x, y - .9)) / 6;
    const mask = new Float32Array(nx * ny), id = new Int32Array(nx * ny).fill(-1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = X0 + i * d, y = Y0 + j * d, H = T.at(x, y); if (H < 2.2) continue;
      const gx = (T.at(x + 1.5, y) - T.at(x - 1.5, y)) / 3, gy = (T.at(x, y + 1.5) - T.at(x, y - 1.5)) / 3;
      mask[j * nx + i] = ss(.42, .85, Math.hypot(gx, gy)) * ss(2.3, 4.0, H) * ss(0, 6, Math.min(x - X0, X1 - x, Y1 - y));
    }
    const idx = [], P = [], C = [], HH = [];
    const vert = (i, j) => {
      const k = j * nx + i; if (id[k] >= 0) return id[k];
      const x = X0 + i * d, y = Y0 + j * d, H = soft(x, y), m = mask[k];
      let gx = (soft(x + 1.2, y) - soft(x - 1.2, y)) / 2.4, gy = (soft(x, y + 1.2) - soft(x, y - 1.2)) / 2.4; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      const along = x * -gy + y * gx, warp = nz(x * .07, y * .07, 1.5) * 2.6 + nz(x * .33, y * .33, 4.5) * .6;
      const q = (H + x * .06 + warp) / 3.3, bed = Math.floor(q), f = q - bed, q2 = q * 3.1 + nz(x * .2, y * .2, 7.) * .6, f2 = q2 - Math.floor(q2);
      const lift = (ss(0, .42, f) - f) * 3.3 + (ss(0, .5, f2) - f2) * .38;
      const cx = x * .30 + nz(x * .12, H * .1, y * .12) * 2.2, cy = y * .30 + nz(y * .12, 9., x * .12) * 2.2;
      const cr = Math.abs(nz(cx, cy, H * .035) - .5) * 2, crack = 1 - ss(0, .20, cr), fine = 1 - ss(0, .16, Math.abs(nz(cx * 2.7, cy * 2.7, H * .1 + 5.) - .5) * 2);
      const block = hs(Math.floor(along * .27 + bed * .5 + warp * .3), bed, 3), rough = nz(x * 1.3, H * 1.3, y * 1.3) - .5;
      const out = m * (.35 + block * 1.15 + rough * .7 - crack * 1.15 - fine * .30);
      P.push(COVE_X + x - gx * out, H + m * Math.max(-.1, lift + rough * .25) - (1 - m) * .3, COVE_Z - (y - gy * out));
      const ao = (1 - .62 * crack * m) * (1 - .34 * fine * m) * (1 - .42 * Math.exp(-f * 11) * m) * (.84 + .3 * block); C.push(ao, ao * (.985 + .02 * block), ao * (.96 + .05 * block));
      HH.push(H); return (id[k] = HH.length - 1);
    };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i; if (Math.max(mask[k], mask[k + 1], mask[k + nx], mask[k + nx + 1]) < .02) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), e = vert(i + 1, j + 1);
      if ((i + j) & 1) idx.push(a, b, c, b, e, c); else idx.push(a, b, e, a, e, c);
    }
    const g = new THREE.BufferGeometry(), n = HH.length, sp = new Uint8Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); g.computeVertexNormals();
    const N = g.attributes.normal;
    for (let i = 0; i < n; i++) {                                    // sand lies on the low ledges, turf on the high ones
      const flat = ss(.70, .90, N.getY(i)), turf = ss(8.5, 12.5, HH[i] + (hs(Math.floor(P[i * 3] * .4), Math.floor(P[i * 3 + 2] * .4), 2) - .5) * 4);
      sp[i * 4] = 255 * flat * (1 - turf) * .8; sp[i * 4 + 3] = 255 * flat * turf; sp[i * 4 + 2] = 255 - sp[i * 4] - sp[i * 4 + 3];
    }
    g.setAttribute('splat', new THREE.BufferAttribute(sp, 4, true));
    const m = groundMaterial(tx); m.vertexColors = true;
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'cove_headland'; mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------
  // the sea: rolling swell that grows in the shallows, breaks into whitewater, runs up the sand and slides
  // back. Every wave is an event (when it breaks, how big) taken from the surf recording that plays on the
  // beach (SURF below), so each crash you see is the crash you hear. Crest lines follow the depth contours
  // (a wave's speed is sqrt(g·depth)); depth colour, sky reflection (Fresnel), sun glints and foam on top.
  // ---------------------------------------------------------------------------------------------
  const SEA_EVENTS = 8;
  const SEA_LOW = window.CR_LOWEND || (window.CR_WEAK && window.CR_WEAK.on) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || Q.get('fx') === 'low';

  // the surf on the beach: a 70 s loop of small waves breaking on sand (Freesound 812319, CC0), and the moment
  // each of its crashes peaks [s into the loop, loudness]. The waves on screen break on this schedule.
  const SURF = {
    url: 'assets/audio/ambience/surf.mp3?v=1', len: 70.0, lead: 0.55,     // the sea breaks a beat before the roar peaks
    crash: [[2.9, 1.94], [8.3, 1.6], [11.9, 1.6], [16.3, 1.89], [21.3, 3.08], [26.9, 1.74], [33.5, 2.22], [44.9, 2.1], [49.4, 2.48], [56.7, 1.38], [59.9, 1.78], [66.0, 2.08]],
  };
  // the waves to draw now: seconds since each broke (negative: still coming in), its height and its run-up
  function surfEvents(t, out) {
    // Later crashes have smaller relative times. Walk backwards directly into the uniform array.
    const k0 = Math.floor(t / SURF.len);
    let n = 0;
    for (let k = k0 + 1; k >= k0 - 1; k--) {
      for (let i = SURF.crash.length - 1; i >= 0; i--) {
        const crash = SURF.crash[i], rel = t - (k * SURF.len + crash[0] - SURF.lead);
        if (rel < -11 || rel > 15) continue;
        const H = 0.42 + 0.3 * Math.min(1, (crash[1] - 1.3) / 1.8);
        out[n++].set(rel, H, 0.1 + 0.32 * H, 0);
        if (n === out.length) return;
      }
    }
    while (n < out.length) out[n++].set(0, 0, 0, 0);
  }
  // the grid: fine over the cove's beach and shallows, a few wide cells out to the horizon
  function seaGeometry(low) {
    const xs = [], zs = [];
    const fx = low ? 2 : 1;
    [-1200, -700, -400, -250, -160].forEach((v) => xs.push(v));
    for (let x = -128; x <= 128; x += fx) xs.push(x);
    [160, 250, 400, 700, 1200].forEach((v) => xs.push(v));
    [-1200, -600, -300, -160, -60, -32].forEach((v) => zs.push(v));
    for (let z = -26; z < 40; z += low ? 1 : 0.5) zs.push(z);
    for (let z = 40; z <= 98; z += low ? 2 : 1) zs.push(z);
    [130, 250, 500, 1200].forEach((v) => zs.push(v));
    const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = COVE_X + xs[i]; pos[k + 1] = 0; pos[k + 2] = COVE_Z + zs[j]; }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(V(COVE_X, 0, COVE_Z), 1800);
    return g;
  }

  function buildSea(T, sky, wn, light, foam, low) {
    // water depth (R: 0..12 m) and the height of the sand above the sea (G: 0..2.55 m, for the run-up)
    const { nx, ny, h } = T;
    const d = new Uint8Array(nx * ny * 4);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      d[k * 4] = Math.max(0, Math.min(255, Math.round(-h[k] / 12 * 255)));
      d[k * 4 + 1] = Math.max(0, Math.min(255, Math.round(h[k] * 100)));
      d[k * 4 + 3] = 255;
    }
    const depth = new THREE.DataTexture(d, nx, ny, THREE.RGBAFormat);
    depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
    if (foam) { foam.wrapS = foam.wrapT = THREE.RepeatWrapping; foam.anisotropy = 8; }
    const ev = []; for (let i = 0; i < SEA_EVENTS; i++) ev.push(new THREE.Vector4(0, 0, 0, 0));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,   // the run-up film over the sand
      uniforms: {
        uTime: { value: 0 }, uSky: { value: sky }, uN: { value: wn }, uDepth: { value: depth }, uFoam: { value: foam },
        ...light,
        uGrid: { value: new THREE.Vector4(T.x0, T.y0, T.step * (nx - 1), T.step * (ny - 1)) },
        uOrigin: { value: new THREE.Vector2(COVE_X, COVE_Z) },
        uEv: { value: ev },
        // shared with the sky dome once it is built (coveBuild)
        uRiftDir: { value: new THREE.Vector3(0, 0.42, -0.91).normalize() }, uRiftScale: { value: 0 }, uRiftBolt: { value: 0 },
      },
      vertexShader: `
#define NEV ${SEA_EVENTS}
uniform float uTime; uniform sampler2D uDepth; uniform vec4 uGrid; uniform vec2 uOrigin;
uniform vec4 uEv[NEV];          // x: seconds since the wave broke, y: height at the break (m), z: run-up (m)
varying vec3 vWP; varying vec3 vNrm; varying vec4 vF; varying float vDep;
const float GRAV = 9.81, SLOPE = 0.18;
// time for a wave to travel from depth d to the waterline (speed sqrt(g·d) over a ~0.18 slope)
float tau(float d) { return 2.0 * sqrt(max(d, 0.0) / GRAV) / SLOPE; }
vec2 depthLand(vec2 xz) {
  vec2 b = vec2(xz.x - uOrigin.x, uOrigin.y - xz.y);
  vec2 g = (b - uGrid.xy) / uGrid.zw;
  if (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) return vec2(12.0, 0.0);
  vec4 t = texture2D(uDepth, g);
  return vec2(t.r * 12.0, t.g * 2.55);
}
// the surface at one point: x height, y whitewater cover, z crest/break foam, w run-up thickness over the bed
vec4 surf(vec2 xz, out float wet) {
  vec2 dl = depthLand(xz);
  float d = dl.x, hl = dl.y;
  float eta = 0.0, foam = 0.0, crest = 0.0, L = -1.0;
  wet = 0.0;
  float fade = 1.0 - smoothstep(7.5, 11.5, d);
  float td = tau(d);
  for (int i = 0; i < NEV; i++) {
    vec4 ev = uEv[i];
    if (ev.y <= 0.0) continue;
    float H = ev.y, db = H / 0.78, tb = tau(db);
    float e = ev.x + td - tb;                          // > 0: this wave's crest has passed here
    if (d > db) {
      float sh = pow(db / d, 0.25);                    // shoaling: taller as the water gets shallower
      float near = (1.0 - smoothstep(db, 2.4 * db, d));        // 0 out at sea, 1 where it breaks
      float wf = mix(1.5, 0.38, near);                 // the face steepens before it spills
      float prof = e < 0.0 ? exp(-e * e / (wf * wf)) : exp(-e * e / 5.0);
      prof -= 0.2 * exp(-(e - 3.2) * (e - 3.2) / 2.6) + 0.16 * exp(-(e + 3.0) * (e + 3.0) / 3.2);
      eta += H * sh * prof * fade;
      crest += near * smoothstep(0.25, 1.0, near) * exp(-(e + 0.1) * (e + 0.1) / 0.16);
      foam += near * near * smoothstep(-0.2, 0.25, e) * exp(-max(e, 0.0) / 1.3) * 0.7;
    } else {
      // broken: a bore of whitewater rolls in, then a sheet of foam lingers and drifts apart
      float hb = min(0.55 * d + 0.03, H * 0.7);
      float prof = e < 0.0 ? exp(-e * e / 0.06) : 0.28 + 0.72 * exp(-e / 1.0);
      eta += hb * prof * exp(-max(e, 0.0) / 4.0);
      foam += smoothstep(-0.3, 0.02, e) * (0.3 + 0.9 * exp(-max(e, 0.0) / 3.0)) * exp(-max(e, 0.0) / 16.0)
            * mix(0.3, 1.0, smoothstep(0.0, 0.4, d));          // thinner, lacier on the last film over the sand
      crest += exp(-e * e / 0.08) * 0.9;
    }
    // at the waterline: run up the sand, slide back, a little draw-down, settle
    float s = ev.x - tb, R = ev.z;
    if (s > 0.0 && s < 10.0) {
      float lv = s < 1.6 ? R * sin(s / 1.6 * 1.5708) : R * (1.0 - pow(clamp((s - 1.6) / 3.4, 0.0, 1.0), 1.25));
      lv -= 0.12 * smoothstep(4.2, 5.4, s) * (1.0 - smoothstep(5.8, 9.0, s));
      L = max(L, lv);
      wet = max(wet, (1.0 - smoothstep(R * 0.45, R, hl)) * smoothstep(0.3, 1.2, s) * exp(-max(s - 2.0, 0.0) / 9.0));
    }
  }
  float ground = hl - d;
  float level = mix(eta, max(eta, L), (1.0 - smoothstep(0.0, 0.7, d)));
  float thick = level - ground;
  float y = d > 0.001 ? level : hl + max(thick, 0.0) * 0.6 + 0.015;
  return vec4(y, foam, crest, thick);
}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float wet, w1, w2;
  vec4 s0 = surf(w.xz, wet);
  float hx = surf(w.xz + vec2(0.35, 0.0), w1).x, hz = surf(w.xz + vec2(0.0, 0.35), w2).x;
  vNrm = normalize(vec3(-(hx - s0.x) / 0.35, 1.0, -(hz - s0.x) / 0.35));
  w.y = s0.x;
  vWP = w.xyz; vF = vec4(s0.y, s0.z, s0.w, wet); vDep = depthLand(w.xz).x;
  // the last film of water lies closer to the sand than the two grids agree: a hand's breadth toward the eye keeps it whole
  vec4 e = viewMatrix * w; e.xyz *= 1.0 - 0.08 * (1.0 - smoothstep(0.0, 0.25, vDep)) / max(1.0, length(e.xyz));
  gl_Position = projectionMatrix * e;
}`,
      fragmentShader: `
${COVE_LIGHT_GLSL}
uniform float uTime; uniform sampler2D uSky, uN, uDepth, uFoam; uniform vec4 uGrid; uniform vec2 uOrigin;
uniform vec3 uRiftDir; uniform float uRiftScale, uRiftBolt;
// the gold/violet tear in the sky, seen in the water: the wave normals already bend r, so it breaks up
vec3 cvRiftRefl(vec3 r) {
  if (uRiftScale < 0.05) return vec3(0.0);
  float d = dot(normalize(r), uRiftDir);
  float g = smoothstep(0.84, 0.985, d) * min(1.0, uRiftScale);
  vec3 side = normalize(cross(uRiftDir, vec3(0.0, 1.0, 0.0)));
  vec3 c = mix(vec3(1.0, 0.56, 0.14), vec3(0.48, 0.11, 1.0), smoothstep(-0.12, 0.12, dot(r, side)));
  return c * g * (0.6 + 1.2 * uRiftBolt);
}
varying vec3 vWP; varying vec3 vNrm; varying vec4 vF; varying float vDep;
void main() {
  vec2 b = vec2(vWP.x - uOrigin.x, uOrigin.y - vWP.z);
  vec2 g = (b - uGrid.xy) / uGrid.zw;
  bool inG = !(g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0);
  vec4 tx = inG ? texture2D(uDepth, g) : vec4(1.0, 0.0, 0.0, 1.0);
  float dep = tx.r * 12.0, hl = tx.g * 2.55;
  float thick = vF.z, wet = vF.w;
  vec3 vd = normalize(cameraPosition - vWP);
  vec2 p = vWP.xz;
  if (thick <= 0.004) {
    // dry or freshly wet sand: no water here, only the dark, glossy sheen the backwash leaves
    if (wet < 0.02 || dep > 0.0) discard;
    vec3 rr = reflect(-vd, vec3(0.0, 1.0, 0.0));
    float fr = 0.02 + 0.98 * pow(1.0 - max(vd.y, 0.0), 5.0);
    vec3 sheen = coveSky(uSky, rr) * fr * 0.6;
    float torn = texture2D(uFoam, p / 6.1).r * .6 + texture2D(uFoam, p / 1.9).g * .4;     // dries in patches, not along the grid
    wet *= smoothstep(.02, .55, wet + (torn - .5) * .7);
    gl_FragColor = linearToOutputTexel(vec4(sheen, wet * (0.32 + fr * 0.3) * smoothstep(.0,.12,hl)));
    return;
  }
  vec3 n1 = texture2D(uN, p / 23.0 + vec2(uTime * 0.011, uTime * 0.017)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uN, p / 9.0 - vec2(uTime * 0.021, -uTime * 0.008)).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uN, p / 3.1 + vec2(uTime * 0.04, uTime * 0.03)).xyz * 2.0 - 1.0;
  float calm = mix(0.3, 1.0, smoothstep(0.0, 3.0, dep));               // flatter in the shallows
  vec3 n0 = normalize(vNrm);
  // far out one pixel covers many ripples: their slopes average out, so the sea reads as a sheet with a glitter path, not as patches
  calm *= mix(1., .13, smoothstep(14., 80., distance(vWP, cameraPosition)));
  vec3 nn = normalize(n0 * 2.2 + vec3(n1.x + n2.x * 0.6 + n3.x * 0.25, 0.0, n1.y + n2.y * 0.6 + n3.y * 0.25) * calm);
  // the finest ripples, only where one can see them
  float close = 1. - smoothstep(12., 46., distance(vWP, cameraPosition));
  if (close > .01) { vec3 n4 = texture2D(uN, p / 1.17 + vec2(-uTime * .06, uTime * .05)).xyz * 2. - 1.; nn = normalize(nn + vec3(n4.x, 0., n4.y) * .16 * close * calm); }
  // a ripple tilted past the horizon still looks at low sky: ease it back up instead of folding, or the sea breaks into flat patches
  vec3 r = reflect(-vd, nn); r.y = sqrt(r.y * r.y + .0062); r = normalize(r);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(normalize(mix(n0, nn, .62)), vd), 0.0), 5.0);
  vec3 refl = coveSky(uSky, r) + cvRiftRefl(r);
  vec3 deep = vec3(.009,.065,.135), shallow = vec3(.032,.43,.415);
  float k = 1.0 - exp(-dep * 0.32);
  vec3 body = mix(shallow, deep, k);
  // light through the thin top of a wave: the turquoise glow of a face about to break
  float lift = clamp(vWP.y / 0.5, 0.0, 1.0);
  // Flat sea cells have an exactly vertical normal. Avoid normalizing zero at the horizon.
  float facing = dot(vd.xz, n0.xz) * inversesqrt(max(1e-8, dot(vd.xz, vd.xz) * dot(n0.xz, n0.xz)));
  body += vec3(0.04, 0.20, 0.17) * lift * (0.5 + 0.5 * max(0.0, facing));
  body += vec3(0.02, 0.09, 0.08) * max(0.0, nn.x * uSun.x + nn.z * uSun.z) * (1.0 - k * 0.5);
  // Retain the wave colour between white caps at the low gameplay angle.
  vec3 col = mix(body, refl, fres * (.72 + .28*k));
  float spec = pow(max(dot(r, uSun), 0.0), 380.0) * 5.0 + pow(max(dot(r, uSun), 0.0), 40.0) * 0.12;
  col += uSunColor * uGlare * spec;
  // foam: the whitewater sheet (thresholded by how much there is), the spilling crest, the lacy edge of the run-up
  vec2 fd = vec2(uTime * 0.013, -uTime * 0.021);
  vec3 fA = texture2D(uFoam, p / 7.5 + fd).rgb, fB = texture2D(uFoam, p / 2.6 - fd * 1.7).rgb;
  float lace = fA.r * 0.6 + fB.r * 0.55;
  float cover = clamp(vF.x * mix(0.5, 1.3, fA.g), 0.0, 1.3);           // patchy: thick streaks and thin lace
  float white = smoothstep(1.08 - cover, 1.44 - cover, lace);
  white *= .72 + .28 * smoothstep(.25, .75, fB.g + fA.b * .4);            // bubbles, thick and thin
  float crestF = smoothstep(.09, .72, vF.y) * (0.55 + 0.6 * fB.r);
  float edge = (1.0 - smoothstep(0.0, 0.069, thick)) * step(dep, 0.35) * smoothstep(0.25, 0.7, fA.r + fB.b * 0.5);
  float fo = clamp(max(max(white, crestF), edge * 0.9), 0.0, 1.0);
  vec3 foamC = vec3(0.86, 0.89, 0.9) * (0.7 + 0.3 * max(dot(nn, uSun), 0.0)) * (0.82 + 0.18 * fB.r) + refl * 0.06;
  col = mix(col, foamC, fo * 0.92);
  // The run-up thins across individual fingers of foam instead of
  // revealing a straight edge along each triangle of the surf grid.
  float fingers = smoothstep(.0,.047,thick + .046*(lace-.66));
  float a = mix(.32, .98, smoothstep(0.0, 1.6, dep));
  a = max(a, fres * 0.9);
  a *= smoothstep(0.0, 0.03, thick);                                   // a thin film over the sand
  a = max(a, fo * 0.95 * smoothstep(.004, .039, thick)) * fingers;
  // fade into the haze far out
  vec3 delta = vWP - cameraPosition;
  col = mix(uHaze, col, exp(-uDensity * uDensity * dot(delta, delta)));
  gl_FragColor = linearToOutputTexel(vec4(col, a));
}`,
    });
    const sea = new THREE.Mesh(seaGeometry(low), mat);
    sea.position.y = 0.02;
    sea.renderOrder = 2; sea.name = 'cove_sea'; sea.frustumCulled = false;
    return sea;
  }

  const COVE_SKY_VERT = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const COVE_SKY_FRAG = `
    ${COVE_LIGHT_GLSL}
    uniform sampler2D uMap;
    uniform float uTime;
    uniform vec3 uRiftDir;
    uniform float uRiftScale;
    uniform float uRiftBolt;
    uniform float uCrack, uCrackLen, uCrackSeed;
    uniform float uRiftSeed;
    varying vec3 vDir;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    float h1(float n) { return fract(sin(n) * 43758.5453); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
                 mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    // Loop lengths the driver cannot see, so it does not unroll them everywhere (see mmo_sky.js).
    #if __VERSION__ >= 300
      #define TURNS(n) (cameraPosition.y > 1e9 ? 0 : n)
    #else
      #define TURNS(n) n
    #endif
    float rFbm(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
      #ifdef SKY_LOW
        for (int i = 0; i < TURNS(2); i++) { s += a * vnoise(p); p = r * p * 2.07 + 7.3; a *= 0.5; }
      #else
        for (int i = 0; i < TURNS(4); i++) { s += a * vnoise(p); p = r * p * 2.07 + 7.3; a *= 0.5; }
      #endif
      return s;
    }
    float ridgeFbm(vec2 p) {
      float s = 0.0, a = 0.5, w = 1.0;
      mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
      #ifdef SKY_LOW
        for (int i = 0; i < TURNS(2); i++) {
          float n = 1.0 - abs(2.0 * vnoise(p) - 1.0); n = n * n;
          s += a * n * w; w = clamp(n * 1.6, 0.25, 1.0); p = r * p * 2.13 + vec2(4.7, 9.1); a *= 0.5;
        }
      #else
        for (int i = 0; i < TURNS(4); i++) {
          float n = 1.0 - abs(2.0 * vnoise(p) - 1.0); n = n * n;
          s += a * n * w; w = clamp(n * 1.6, 0.25, 1.0); p = r * p * 2.13 + vec2(4.7, 9.1); a *= 0.5;
        }
      #endif
      return s;
    }
    float rBolt(vec2 p, vec2 a, vec2 b, float seed) {
      // Even the most jagged segment is within 17% of its length of the chord.
      // Reject distant sky pixels before the six noise samples and segment tests.
      vec2 delta = abs(p - (a + b) * 0.5) - abs(b - a) * 0.5;
      if (max(delta.x, delta.y) > 0.17 * distance(a, b) + 0.22) return 10.0;
      float d = 1e3;
      vec2 prev = a, dir = b - a;
      float L = max(length(dir), 0.001);
      vec2 nrm = vec2(-dir.y, dir.x) / L;
      for (int i = 1; i <= TURNS(6); i++) {
        float t = float(i) / 6.0;
        float j = (i == 6) ? 0.0 : (h1(seed + float(i) * 7.13) - 0.5) * L * 0.34;
        vec2 q = a + dir * t + nrm * j;
        vec2 pa = p - prev, ba = q - prev;
        float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
        d = min(d, length(pa - ba * hh));
        prev = q;
      }
      return d;
    }

    void main() {
      vec3 dir = normalize(vDir);
      float elev = dir.y;
      vec3 sky = coveSky(uMap, dir);
      #ifndef SKY_LOW
      // High cirrus drawn out by the wind. It only ever adds light, in the colour the low sun would give it
      // (ember near the sun, rose then lilac away), so the painted sunrise keeps its depth.
      if (elev > 0.03) {
        vec2 cp = dir.xz / (elev + 0.22);
        cp = mat2(0.86, -0.51, 0.51, 0.86) * cp + vec2(uTime * 0.0060, uTime * 0.0012);
        cp += 0.55 * (vec2(rFbm(cp * 0.7), rFbm(cp * 0.7 + 8.3)) - 0.47);
        float comb = rFbm(vec2(cp.x * 0.75, cp.y * 5.2)), sheet = rFbm(cp * vec2(0.5, 1.1) + 3.7);
        float cirrus = smoothstep(0.42, 0.78, comb) * smoothstep(0.44, 0.66, sheet);
        cirrus *= smoothstep(0.03, 0.20, elev) * (1.0 - smoothstep(0.60, 0.95, elev));
        float toSun = pow(max(0.0, dot(dir, uSun)), 2.0);
        vec3 glow = mix(vec3(0.20, 0.15, 0.25), vec3(0.62, 0.30, 0.16), toSun) * clamp(uGlare, 0.0, 1.3);
        sky += glow * cirrus * 0.75;
      }
      // Fan of light below the cloud shelf, attenuated by the panorama.
      vec2 shaft = dir.xy - vec2(.14,.245);
      float angle = atan(shaft.x, max(.04,-shaft.y));
      float band = .5+.24*sin(angle*15.+.16*uTime)+.15*sin(angle*32.-.22*uTime)+.11*sin(angle*71.);
      float veil = smoothstep(-.02,.055,elev)*(1.-smoothstep(.13,.28,elev));
      sky += vec3(.67,.32,.105) * band * band * veil * smoothstep(.78,.995,dir.z)
           * smoothstep(.94,1.22,uGlare);
      #endif
      vec3 skyBeforeRift = sky;
      float rDot = dot(dir, uRiftDir);
      if (uRiftScale > 0.05 && rDot > -0.15 && elev > -0.05) {
        vec3 rRef = abs(uRiftDir.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 rRight = normalize(cross(uRiftDir, rRef));
        vec3 rUp = cross(rRight, uRiftDir);
        vec2 rp = vec2(dot(dir, rRight), dot(dir, rUp)) / (0.225 * max(uRiftScale, 0.08));
        float horizonMask = smoothstep(-0.02, 0.14, elev);
        float stormField = exp(-length(rp / vec2(2.8, 1.45)) * 1.05) * horizonMask * smoothstep(-.15, .42, rDot);   // no seam where the storm ends
        float riftGoldSide = (1.0 - smoothstep(-0.75, 0.60, rp.x));
        float riftVioletSide = smoothstep(-0.35, 0.85, rp.x);
        float dayAtmo = 0.22;

        vec3 broodCol = vec3(0.022, 0.014, 0.048);
        sky = mix(sky, sky * 0.42 + broodCol, stormField * 0.68);

        if (dot(rp, rp) < 16.0) {
          float t = uTime;
          float ca = 0.94, sa = -0.34;
          vec2 q = vec2(ca * rp.x + sa * rp.y, -sa * rp.x + ca * rp.y);
          q.y -= 0.045 * q.x * q.x;

          vec2 w1 = q + 0.34 * vec2(
            rFbm(q * 1.15 + vec2(t * 0.035, -t * 0.025)) - 0.5,
            rFbm(q * 1.35 - vec2(t * 0.025,  t * 0.035) + 3.1) - 0.5
          );
          #ifdef SKY_LOW
            vec2 wq = w1;
          #else
            vec2 wq = w1 + 0.14 * vec2(
              ridgeFbm(w1 * 2.4 + vec2(t * 0.05, 1.7)) - 0.5,
              ridgeFbm(w1 * 2.7 - vec2(t * 0.04, 5.2)) - 0.5
            );
          #endif

          // Angular fault line, with short splinters along the lip. Keep the noise
          // anchored in sky coordinates so the fissure holds its shape in motion.
          float splinter = vnoise(q * vec2(49.0, 28.0)) - 0.5;
          wq.y += 0.075 * (vnoise(q * vec2(15.0, 8.0)) - 0.5) + 0.036 * splinter;
          float halfH = mix(0.11, 0.30, smoothstep(-1.45, -0.15, wq.x)) + 0.18 * smoothstep(-0.20, 0.65, wq.x);
          halfH *= 1.0 - smoothstep(0.65, 1.45, wq.x) * 0.78;
          halfH *= smoothstep(-1.58, -1.20, wq.x);

          float crag = ridgeFbm(wq * 3.2 + vec2(t * 0.04, -t * 0.03));
          float distY = abs(wq.y) / max(halfH * (0.58 + crag * 0.78), 0.02);
          float endEnv = smoothstep(-1.62, -1.25, wq.x) * (1.0 - smoothstep(1.10, 1.48, wq.x));

          float tearMask = (1.0 - smoothstep(0.62, 1.05, distY)) * endEnv;
          float coreMask = (1.0 - smoothstep(0.08, 0.68, distY)) * endEnv;

          vec3 voidBase = vec3(0.008, 0.004, 0.018);
          #ifndef SKY_LOW
            float starGrid = hash12(floor(wq * 92.0));
            float starDot = smoothstep(0.9942, 1.0, starGrid) * (0.5 + 0.5 * sin(t * 2.2 + starGrid * 40.0));
            voidBase += vec3(0.86, 0.90, 1.0) * starDot * 1.15;
          #endif

          // Skip the high-frequency interior outside the bounded rift. Cracks
          // and lightning still extend beyond it.
          vec3 goldPlasma = vec3(1.0, 0.56, 0.14);
          vec3 whiteHot = vec3(1.0, 0.93, 0.76);
          vec3 deepViolet = vec3(0.24, 0.055, 0.50);
          if (endEnv > 0.0 && distY < 4.0) {
            float flow = rFbm(wq * 2.6 + vec2(t * 0.11, -t * 0.08) + crag * 0.85);
            float corona = pow(ridgeFbm(wq * 3.6 + vec2(-t * 0.14, t * 0.10)), 3.2);
            vec3 emberRust = vec3(0.52, 0.16, 0.03);
            float chasmSwirl = smoothstep(0.32, 0.86, flow * 0.72 + crag * 0.35);
            vec3 voidChasm = mix(voidBase, deepViolet * 1.25, chasmSwirl * (0.45 + 0.55 * riftVioletSide));
            float voidEye = (1.0 - smoothstep(0.08, 0.36, length((wq - vec2(0.62, 0.14)) / vec2(1.2, 0.85))));
            voidChasm = mix(voidChasm, vec3(0.006, 0.003, 0.015), voidEye * 0.94);

            float goldHeart = clamp(riftGoldSide * (0.42 + 0.58 * flow) + corona * 0.80, 0.0, 1.0);
            vec3 furnace = mix(emberRust, goldPlasma * (1.05 + corona * 0.95), smoothstep(0.28, 0.82, goldHeart));
            vec3 interior = mix(voidChasm, furnace, smoothstep(0.24, 0.76, goldHeart));
            float filament = pow(corona, 1.45) * (0.45 + 0.55 * riftGoldSide) + coreMask * 0.35 * riftGoldSide * flow;
            interior = mix(interior, whiteHot * 1.55, clamp(filament * (1.0 - voidEye * 0.9), 0.0, 1.0));

            #ifdef SKY_LOW
              float cliffN = rFbm(wq * 2.4 + vec2(0.7, -0.4)) * 0.62 + crag * 0.38;
            #else
              float cliffN = rFbm(wq * 2.4 + vec2(0.7, -0.4)) * 0.62 + ridgeFbm(wq * 4.8) * 0.38;
            #endif
            float wallBias = smoothstep(0.38, 0.96, distY);
            float cliffVal = cliffN * (0.68 + 0.44 * wallBias);
            float overhang = smoothstep(0.47, 0.61, cliffVal) * (1.0 - smoothstep(0.34, 1.38, distY)) * endEnv;
            float rimLip = smoothstep(0.41, 0.49, cliffVal) * (1.0 - smoothstep(0.49, 0.58, cliffVal)) * (1.0 - smoothstep(0.30, 1.26, distY)) * endEnv;

            vec3 rimBacklight = mix(deepViolet * 1.7, whiteHot * 1.5 + goldPlasma * 0.4, riftGoldSide);
            vec3 compCol = mix(sky, interior * (1.0 + uRiftBolt * 0.45), tearMask * horizonMask);
            compCol = mix(compCol, vec3(0.020, 0.016, 0.032), overhang * horizonMask * 0.94);
            compCol += rimBacklight * rimLip * horizonMask * (0.45 + 0.55 * tearMask);
            float seam = abs(distY - 0.83);
            vec3 rim = mix(vec3(0.53, 0.20, 1.0), vec3(1.0, 0.62, 0.19), riftGoldSide);
            compCol += rim * endEnv * horizonMask * (0.85 + splinter) *
                       (1.3 * (1.0 - smoothstep(0.01, 0.07, seam)) + 0.36 / (1.0 + 34.0 * seam * seam));
            compCol = mix(compCol, skyBeforeRift, dayAtmo * 0.18 * (1.0 - coreMask * 0.82));
            sky = compCol;

            float riftGlowScatter = exp(-max(distY - 0.75, 0.0) * 2.2) * endEnv * horizonMask;
            sky += (goldPlasma * riftGoldSide * 0.18 + deepViolet * riftVioletSide * 0.24) * riftGlowScatter * (1.0 - tearMask * 0.65);

          }

          // the sky cracking around the tear: five jagged branches (each with a fork) that run out from
          // its edges as it splits (uCrackLen 0->1), then cool to a faint seam (uCrack)
          if (uCrack > 0.01) {
            float crk = 0.0;
            // a fine wobble so no stretch of a crack is ruler-straight
            vec2 cp = rp + 0.045 * vec2(vnoise(rp * 11.0 + uCrackSeed) - 0.5, vnoise(rp * 11.0 - uCrackSeed + 4.2) - 0.5);
            for (int k = 0; k < TURNS(5); k++) {
              float fk = float(k);
              float a = (fk / 5.0 + (h1(uCrackSeed + fk * 2.71) - 0.5) * 0.12) * 6.2832;
              vec2 dirk = vec2(cos(a), sin(a) * 0.62);
              vec2 st = vec2(cos(a) * 1.15, sin(a) * 0.26);
              float full = 0.8 + h1(uCrackSeed + fk * 4.13) * 0.9;
              float len = full * uCrackLen;
              vec2 en = st + dirk * len;
              float d = rBolt(cp, st, en, uCrackSeed + fk * 9.7);
              float along = clamp(dot(cp - st, dirk) / max(full, 0.01), 0.0, 1.0);
              float taper = 1.0 - along;                                  // thick and bright at the tear, hair-thin at the tip
              float w = 0.0035 + 0.006 * taper;
              crk += ((1.0 - smoothstep(0.0, w, d)) + 0.16 * exp(-d * 30.0)) * taper;
              #ifndef SKY_LOW
              vec2 mid = mix(st, en, 0.4 + 0.2 * h1(uCrackSeed + fk));
              float fa = a + (h1(uCrackSeed + fk * 6.1) > 0.5 ? 0.75 : -0.75);
              vec2 en2 = mid + vec2(cos(fa), sin(fa) * 0.62) * len * 0.38;
              float d2 = rBolt(cp, mid, en2, uCrackSeed + fk * 13.1);
              crk += ((1.0 - smoothstep(0.0, w * 0.6, d2)) + 0.1 * exp(-d2 * 34.0)) * taper * 0.6;
              #endif
            }
            crk *= horizonMask * (1.0 - tearMask);
            sky += (mix(deepViolet * 2.2, whiteHot * 1.1, smoothstep(0.6, 1.0, uCrack)) + goldPlasma * 0.2) * crk * uCrack;
          }

          if (uRiftBolt > 0.01) {
            float boltLight = 0.0;
            for (int k = 0; k < TURNS(4); k++) {
              float fk = float(k);
              float a0k = h1(uRiftSeed + fk * 3.17) * 6.2832;
              vec2 st = vec2(cos(a0k) * 1.05, sin(a0k) * 0.22);
              vec2 en = st + vec2(cos(a0k) * (0.42 + h1(uRiftSeed + fk * 5.71) * 0.68),
                                  sin(a0k) * 0.30 + (h1(uRiftSeed + fk * 2.3) - 0.5) * 0.55);
              float bd = rBolt(wq, st, en, uRiftSeed + fk * 11.3);
              boltLight += (1.0 - smoothstep(0.0, 0.022, bd)) + 0.32 * exp(-bd * 22.0);
            }
            sky += (whiteHot * 1.75 + deepViolet * 0.95) * boltLight * uRiftBolt * horizonMask;
          }
        }
      }
      gl_FragColor = linearToOutputTexel(vec4(sky, 1.0));
    }`;

  // The flock lifts from the wreck and clears the bay before the flyby.
  // One indexed silhouette mesh. Wing joints fold independently on the
  // upstroke, then hold a glide. No textures, mixers or per-frame buffers.
  function buildGulls() {
    const count = 9, indices = [], pos = new THREE.BufferAttribute(new Float32Array(count*14*3),3);
    pos.setUsage(THREE.DynamicDrawUsage);
    for (let i=0;i<count;i++) {
      const b=i*14;
      indices.push(b,b+1,b+2,b+2,b+1,b+3);
      for (const j of [b+4,b+9]) indices.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',pos); geo.setIndex(indices);
    const mat=new THREE.MeshBasicMaterial({color:0x292232,side:THREE.DoubleSide});
    mat.userData.noTerrain=true;
    const flock=new THREE.Mesh(geo,mat);
    flock.frustumCulled=false;
    flock.position.set(COVE_X-46,0,COVE_Z+42);
    flock.name='cove_gulls';
    return flock;
  }
  function flyGulls(flock,t) {
    if (!flock) return;
    flock.visible=t<11;
    if (!flock.visible) return;
    const pos=flock.geometry.attributes.position;
    for(let i=0;i<9;i++){
      const b=i*14, phase=i*2.4, glide=Math.max(0,Math.sin(t*1.8+phase));
      const beat=Math.sin(t*(13+i*.17)+phase);
      const x=i*1.72-3.15*t, z=5*Math.sin(phase)+t*6.9;
      const y=4.85+1.6*Math.cos(phase)+t*.57+.22*Math.sin(t*2+phase)-.06*beat;
      const lift=(1-glide)*beat*.37+.07, tip=lift*1.37+.14*Math.cos(t*13+phase)*(1-glide);
      // Local forward (-.417, .909) and span (.909, .417).
      pos.setXYZ(b,x-.16,y,z+.35); pos.setXYZ(b+1,x-.065,y+.07,z-.03);
      pos.setXYZ(b+2,x+.065,y+.07,z+.03); pos.setXYZ(b+3,x+.14,y-.04,z-.31);
      for(let sign=-1;sign<=1;sign+=2){
        const j=b+(sign<0?4:9), bank=sign*.09*Math.sin(phase+t);
        const reach=sign*(.98-.35*Math.abs(tip));
        pos.setXYZ(j,x-.05,y,z+.11); pos.setXYZ(j+1,x+.08,y,z-.18);
        pos.setXYZ(j+2,x-.07+sign*.40,y+lift+bank,z+.15+sign*.18);
        pos.setXYZ(j+3,x+.05+sign*.40,y+lift+bank,z-.10+sign*.18);
        pos.setXYZ(j+4,x+.09+reach*.909,y+tip+bank*2,z-.19+reach*.417);
      }
    }
    pos.needsUpdate=true;
  }

  function buildSky(sky, radius, light) {
    const m = new THREE.ShaderMaterial({
      defines: SEA_LOW ? { SKY_LOW: 1 } : {},
      uniforms: {
        uMap: { value: sky },
        ...light,
        uTime: { value: 0 },
        uRiftDir: { value: new THREE.Vector3(0, 0.42, -0.91).normalize() },
        uRiftScale: { value: 0.0 },
        uRiftBolt: { value: 0.0 },
        uRiftSeed: { value: 1.0 },
        uCrack: { value: 0 }, uCrackLen: { value: 0 }, uCrackSeed: { value: 7.0 }
      },
      vertexShader: COVE_SKY_VERT,
      fragmentShader: COVE_SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    m.userData.noTerrain = true;
    const s = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), m);
    s.renderOrder = -10; s.name = 'cove_sky'; s.frustumCulled = false;
    return s;
  }

  // ---------------------------------------------------------------------------------------------
  // build (once) and enter / leave
  // ---------------------------------------------------------------------------------------------
  Object.assign(GP, {
    cvPrefetchPack() {
      if (!window.CR_COVE || this._coveP || packP || window.CR_COVE_FETCH ||
          (navigator.connection && navigator.connection.saveData)) return;
      window.CR_COVE_FETCH = fetch(PACK_URL, { priority: 'low' })
        .then(r => r.ok ? r : null).catch(() => null);
    },
    // A link is only a submission. Do not force the browser to finish every
    // queued shader on the next uniform query. Bound waiting on broken drivers.
    async cvAwaitLinks(held, nextFrame, valid, limit = 3500, overlap = 0, ready = null) {
      const r = this.renderer, gl = r.getContext();
      const ext = gl.getExtension('KHR_parallel_shader_compile');
      if (!ext) { await nextFrame(); return; }
      const end = performance.now() + limit;
      // held accumulates every batch. Only poll a completed WebGLProgram
      // once per warm-up. A timed-out link stays eligible for the final wait.
      const pending = r.info.programs.filter(p => held.has(p.cacheKey) && p.program && !ready?.has(p.program));
      // An immediate status read can stall ANGLE in the same task that
      // submitted the links. Allow a paint within the existing batch budget.
      if (overlap && pending.length > overlap && valid() && !gl.isContextLost()) {
        gl.flush();
        await nextFrame();
      }
      while (pending.length && valid() && !gl.isContextLost() && performance.now() < end) {
        const start = performance.now();
        for (let i=pending.length-1; i>=0; i--) {
          const p = pending[i];
          if (!p.program || gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) {
            if (p.program) ready?.add(p.program);
            pending.splice(i,1);
          }
          if (performance.now()-start > 3) break;
        }
        // Between batches allow a small tail to overlap the next submission.
        // The final barrier still waits for every program before binding.
        if (pending.length <= overlap) break;
        await nextFrame();
      }
    },

    // r128's PMREM constructor compiles synchronously. Queue its original
    // two materials together while the pack's images and props decode.
    cvPrepareSky() {
      const r = this.renderer;
      if (!r?.prelink || Q.has('shaderdebug')) return null;
      const held = new Map(), empty = new THREE.Scene(), cam = this.camera;
      const release = () => {
        for (const drop of held.values()) drop();
        held.clear();
      };
      try {
        class CovePMREM extends THREE.PMREMGenerator {
          _compileMaterial(material) {
            // r128 keeps the unsigned-byte sky's sRGB encoding on its PMREM target.
            const saved = r.outputEncoding;
            try {
              r.outputEncoding = THREE.sRGBEncoding;
              r.prelink(empty, cam, [{material}], held);
            } finally { r.outputEncoding = saved; }
          }
        }
        const pm = new CovePMREM(r);
        pm.compileEquirectangularShader();
        // A status query during decode can stall the main thread on ANGLE.
        // Submit now, then wait only when we actually need the sky texture.
        r.getContext?.()?.flush?.();
        const tick = () => new Promise(resolve => setTimeout(resolve,16));
        const ready = () => this.cvAwaitLinks(held, tick, () => held.size > 0, 1500).catch(() => {});
        return { pm, ready, release };
      } catch (_) {
        release();
        return null;
      }
    },

    coveBuild() {
      if (this._coveP) return this._coveP;
      const t0 = performance.now();
      // Start the small silhouette atlas alongside the pack. Never hold entry on it.
      const atlas = new THREE.TextureLoader().load('assets/textures/ignaroth_flight.png?v=1');
      atlas.flipY = false;
      // The PMREM shaders depend on the target format, not on the pixels.
      // Submit them while the CPU unpacks the beach and decodes the sky.
      let skyPrep = this.cvPrepareSky();
      this._coveP = loadPack().then((pack) => {
        if (this.lvProgress) this.lvProgress(0.75, 'Building the beach');
        // Matte sand and grass use constants. Leave the unused roughness
        // images compressed inside the pack, even on the high preset.
        const names = Object.keys(pack.index).filter(n =>
          n.startsWith('tex/') && (!n.endsWith('_rough.webp') || n === 'tex/wet_rough.webp'));
        const tx = {};
        return Promise.all([
          ...names.map((n) => { const k = n.slice(4, -5); return texFrom(pack, n, /_color$/.test(k), true).then((t) => { tx[k] = t; }); }),
          texFrom(pack, 'sky.webp', true, false).then((t) => { tx.sky = t; }),
          texFrom(pack, 'water_n.webp', false, true).then((t) => { tx.water = t; }),
          new Promise((res) => new THREE.TextureLoader().load('assets/textures/sea_foam.webp?v=1', res, undefined, () => res(null))).then((t) => { tx.foam = t; }),
          new Promise((res, rej) => new THREE.GLTFLoader().parse(pack.buffer('props.glb'), '', res, rej)).then((gl) => { tx.props = gl.scene; }),
          pack.index['rift_vfx.glb']
            ? new Promise((res, rej) => new THREE.GLTFLoader().parse(pack.buffer('rift_vfx.glb'), '', res, rej)).then((gl) => { tx.riftVfx = gl.scene; }).catch(() => {})
            : Promise.resolve(),
        ]).then(() => {
          if (this.riftVfxSetAssets) this.riftVfxSetAssets(tx.riftVfx || null, tx.rift_crack_albedo_color || null, tx.rift_crack_emissive || null);
          if (this.lvProgress) this.lvProgress(0.88, 'Raising the cliffs');
          return { pack, tx };
        });
      }).then(async ({ pack, tx }) => {
        const T = parseTerrain(pack.buffer('terrain.bin'));
        const G = new THREE.Group(); G.name = 'cove'; G.visible = false;
        tx.sky.mapping = THREE.EquirectangularReflectionMapping;
        // Bright cloud opening in sky.webp, at approximately (0.57, 0.67) in equirectangular UV.
        const sun = V(0.78, 0.51, 0.37).normalize();
        const light = {
          uSun: { value: sun }, uSunColor: { value: new THREE.Color() },
          uTint: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
          uDensity: { value: 0 }, uGlare: { value: 0 }
        };
        G.add(buildGround(T, tx));
        let headland = null;
        if (!SEA_LOW) try { headland = buildHeadland(T, tx); G.add(headland); } catch (e) { console.warn('[cove] headland', e); }
        const sea = buildSea(T, tx.sky, tx.water, light, tx.foam, SEA_LOW); G.add(sea);
        // props: Blender Z-up was converted to Y-up by the exporter; place the root at the cove
        const P = tx.props; P.position.set(COVE_X, 0, COVE_Z);
        const blockers = [];
        P.updateMatrixWorld(true);
        try { strewBeach(P, T); } catch (e) { console.warn('[cove] strewn beach', e); }
        if (!SEA_LOW) P.traverse((o) => { if (o.isMesh && /Coast_Rocks_03/i.test(o.name)) try { easeReef(o.geometry); } catch (e) { /* as authored */ } });
        P.traverse((o) => {
          if (!o.isMesh) return;
          o.receiveShadow = true;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => { m.userData.noTerrain = true; if (m.map) m.map.anisotropy = 8; m.envMapIntensity = 0.9; if (m.alphaTest === 0 && m.transparent && /rigging|grass|Alpha/i.test(m.name + (m.map && m.map.name))) { m.alphaTest = 0.4; m.transparent = false; } });
          // solid footprint for the bigger pieces: circles along the long side of each box
          const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(V(0, 0, 0));
          const tri = o.geometry ? (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3) : 99999;
          // Cast dynamic shadows only from compact foreground beach props (avoid re-rendering massive cliffs every frame)
          o.castShadow = tri <= 1500 && sz.y <= 4.5 && sz.x <= 12 && sz.z <= 12;
          const top = bb.max.y - T.at(...g2b((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2));
          if (top < 1.2 || Math.max(sz.x, sz.z) < 1.6) return;
          const long = sz.x > sz.z ? 'x' : 'z', r = Math.max(0.6, Math.min(sz.x, sz.z) * 0.42);
          const len = Math.max(sz.x, sz.z), n = Math.max(1, Math.ceil(len / (r * 1.6)));
          for (let i = 0; i < n; i++) {
            const f = (i + 0.5) / n;
            const cx = long === 'x' ? bb.min.x + sz.x * f : (bb.min.x + bb.max.x) / 2;
            const cz = long === 'z' ? bb.min.z + sz.z * f : (bb.min.z + bb.max.z) / 2;
            blockers.push([cx, cz, r]);
          }
        });
        G.add(P);
        // the tops of the cliffs, rocks and wreck on a 1 m grid (the camera keeps out of them)
        const cell = 1, gx = Math.ceil((T.nx - 1) * T.step / cell) + 1, gy = Math.ceil((T.ny - 1) * T.step / cell) + 1;
        const top = new Float32Array(gx * gy).fill(-99), vv = V(0, 0, 0);
        P.traverse((o) => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
          const pa = o.geometry.attributes.position, n = pa.count, stp = n > 60000 ? 2 : 1;
          for (let i = 0; i < n; i += stp) {
            vv.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
            const cx = Math.floor((vv.x - COVE_X - T.x0) / cell), cy = Math.floor((COVE_Z - vv.z - T.y0) / cell);
            if (cx < 0 || cy < 0 || cx >= gx || cy >= gy) continue;
            const k = cy * gx + cx; if (vv.y > top[k]) top[k] = vv.y;
          }
        });
        const topAt = (x, z) => {
          const cx = Math.floor((x - COVE_X - T.x0) / cell), cy = Math.floor((COVE_Z - z - T.y0) / cell);
          if (cx < 0 || cy < 0 || cx >= gx || cy >= gy) return -99;
          return top[cy * gx + cx];
        };
        // contact shade and instanced grass (after the top grid and blockers, which still saw every prop)
        let contact = null, grass = null;
        try { grass = buildGrass(P, G, T, topAt); } catch (e) { console.warn('[cove] grass instancing', e); }
        try { contact = buildContactShade(P, T, grass); if (contact) G.add(contact); } catch (e) { console.warn('[cove] contact shade', e); }
        if (headland) {                                              // and the camera keeps out of the new rock
          const pa = headland.geometry.attributes.position;
          for (let i = 0; i < pa.count; i++) {
            const cx = Math.floor((pa.getX(i) - COVE_X - T.x0) / cell), cy = Math.floor((COVE_Z - pa.getZ(i) - T.y0) / cell);
            if (cx >= 0 && cy >= 0 && cx < gx && cy < gy) { const k = cy * gx + cx; if (pa.getY(i) > top[k]) top[k] = pa.getY(i); }
          }
        }
        const far = (this.camera && this.camera.far) || 1000;
        const gulls = SEA_LOW || reducedMotion?.matches ? null : buildGulls();
        if (gulls) { flyGulls(gulls,0); G.add(gulls); }
        const skyMesh = buildSky(tx.sky, Math.min(1400, far * 0.85), light); G.add(skyMesh);
        ['uRiftDir', 'uRiftScale', 'uRiftBolt'].forEach((k) => { sea.material.uniforms[k] = skyMesh.material.uniforms[k]; });
        let atmos = null;
        try { atmos = buildAtmos(T, light); G.add(atmos.group); } catch (e) { console.warn('[cove] atmosphere', e); }
        try { dressProps(P, sea.material.uniforms.uTime); } catch (e) { console.warn('[cove] prop dressing', e); }
        this.scene.add(G);
        let env = null;
        try {
          if (skyPrep) await skyPrep.ready();
          const pm = skyPrep?.pm || new THREE.PMREMGenerator(this.renderer);
          try { env = pm.fromEquirectangular(tx.sky).texture; }
          finally { pm.dispose(); }
        } catch (e) { /* no IBL: still lit by the game's lights */ }
        finally { skyPrep?.release(); skyPrep = null; }
        // the height grid in game orientation (rows run along +z) for the shared terrain shader (mmo_terrain.js):
        // the hero, monsters and effects standing in the cove are lifted onto it on the GPU
        const { nx, ny } = T, alt = new Float32Array(nx * ny * 4);
        for (let r = 0; r < ny; r++) for (let i = 0; i < nx; i++) { const o = (r * nx + i) * 4; alt[o] = T.h[(ny - 1 - r) * nx + i]; alt[o + 3] = 1; }
        const altTex = new THREE.DataTexture(alt, nx, ny, THREE.RGBAFormat, THREE.FloatType);
        altTex.minFilter = altTex.magFilter = THREE.NearestFilter; altTex.generateMipmaps = false; altTex.needsUpdate = true;
        const altRect = new THREE.Vector4(COVE_X + T.x0, COVE_Z - (T.y0 + T.step * (ny - 1)), T.step, 0);
        const wing = decal(WING_F, { uAtlas: { value: atlas }, uPhase: { value: 0 }, uSoft: { value: .02 } }, SEA_LOW ? 24 : 44);
        wing.name = 'cove_wing_shadow';
        G.add(wing);
        // A cosmetic failure must never send a new hero back to the town opening.
        let guides = null;
        try { guides = buildGuides(); G.add(guides.mesh); }
        catch (e) { console.warn('[cove] guide lights unavailable', e); }
        packP = null;  // decoded geometry and textures now own their data
        // Uniform-only maps aren't visible to the standard material scan.
        const shoreMaps = [tx.sand_color, tx.wet_color, tx.rock_color, tx.grass_color,
          tx.sand_normal, tx.wet_normal, tx.rock_normal, tx.grass_normal, tx.wet_rough, tx.water, tx.foam];
        this._cove = { G, wing, guides, T, sea, skyMesh, gulls, shoreMaps, env, sun, blockers, altTex, altRect, top: topAt, contact, grass, atmos, on: false, ms: Math.round(performance.now() - t0) };
        return this._cove;
      }).catch((e) => {
        if (skyPrep) { skyPrep.release(); skyPrep.pm.dispose(); }
        console.warn('[cove]', e); this._coveP = null; return null; });
      return this._coveP;
    },

    // into the cove: its world replaces the main one (the main world stays loaded, hidden)
    coveEnter(bx, by) {
      const C = this._cove; if (!C) return false;
      const S = this.scene;
      // the hero first (logical y stays 0: the terrain shader lifts every model onto the ground)
      const p = this.player;
      if (p && bx != null) {
        const [gx, gz] = b2g(bx, by);
        p.pos.set(gx, 0, gz); p.vy = 0;
        if (this.aiAllies) this.aiAllies.forEach((a) => { a.pos.set(gx + 1.5, 0, gz + 1.5); });
      }
      if (!C.on) {
        // coveLeave detaches the entire retired graph. Reuse its resources
        // on a second hero without drawing or recompiling a duplicate beach.
        if (C.G.parent !== S) S.add(C.G);
        C.on = true; C.G.visible = true; C.flightTime = 0; flyGulls(C.gulls,0);
        const keep = new Set([this.charAO, this._svx?.sparkMesh, p && p.meshRoot, ...(this.aiAllies || []).map((a) => a.meshRoot || a.mesh)].filter(Boolean));
        // Particle batches live at world origin even while their instances are on the beach.
        if (this._super) for (const fx of [this._super.debInst, this._super.runeInst, this._super.streamInst])
          if (fx) keep.add(fx);
        // hide the main world: everything far from the cove, and the world's own sea (it follows the hero).
        // The hero, allies, monsters and effects near the cove stay as they are.
        C.hidden = [];
        const w = V(0, 0, 0);
        S.children.forEach((o) => {
          if (o === C.G || o === this.camera || o.isLight || !o.visible || keep.has(o)) return;
          o.getWorldPosition(w);
          if (Math.abs(w.x - COVE_X) < 600 && Math.abs(w.z - COVE_Z) < 600 && o.name !== 'water') return;
          C.hidden.push(o); o.visible = false;
        });
        const sun = this.sunLight, hemi = this.hemiLight, U = this.skyUniforms;
        C.saved = {
          bg: S.background, fog: S.fog, env: S.environment, offset: this.sunOffset,
          sun: sun.color.clone(), key: sun.intensity, position: sun.position.clone(), target: sun.target.position.clone(),
          upper: hemi.color.clone(), lower: hemi.groundColor.clone(), fill: hemi.intensity,
          exposure: this.renderer.toneMappingExposure,
          passExposure: this.finalPass && this.finalPass.uniforms.uExposure.value,
          skySun: U.uSunDir.value.clone(), skyFog: U.uFogColor.value.clone(), night: U.uNight.value, day: U.uDay.value,
          dayFactor: this.dayFactor, nightFactor: this.nightFactor,
          post: this.cvPostSave()
        };
        this.cvPostApply();
        U.uSunDir.value.copy(C.sun);
        U.uNight.value = this.nightFactor = 0;
        U.uDay.value = this.dayFactor = 1;
        this.sunOffset = C.sun.clone().multiplyScalar(84);
        sun.target.position.set(p.pos.x, C.T.at(...g2b(p.pos.x, p.pos.z)), p.pos.z);
        sun.target.updateMatrixWorld();
        sun.position.copy(sun.target.position).add(this.sunOffset);
        if (this.sunLight && this.sunLight.shadow && this.sunLight.shadow.camera) {
          const sc = this.sunLight.shadow.camera;
          C.saved.sh = { l: sc.left, r: sc.right, t: sc.top, b: sc.bottom, n: sc.near, f: sc.far,
            bias: sun.shadow.bias, normalBias: sun.shadow.normalBias };
          const sd = document.body.classList.contains('touch-ui') ? 32 : 30;
          sc.left = -sd; sc.right = sd; sc.top = sd; sc.bottom = -sd;
          sc.near = 1; sc.far = 160;
          sun.shadow.bias = -0.00021; sun.shadow.normalBias = 0.018;
          sc.updateProjectionMatrix();
          if (this.lastShadowAnchor) this.lastShadowAnchor.set(99999, 0, 99999);
        }
        S.background = null;
        S.environment = C.env || S.environment;
        S.fog = new THREE.FogExp2(0xcfd3d6, COVE_MOODS.dawn.density);
        document.body.classList.add('cr-in-cove');
        this.audio?.preparePassage?.();
        window.CR_IN_COVE = true;                                    // no world-edge clamp on movement (index.html crWLim)
        const TU = window.TERRAIN_UNIFORMS;
        if (TU && TU.uTerrAltOn) { TU.uTerrAltMap.value = C.altTex; TU.uTerrAlt.value.copy(C.altRect); TU.uTerrAltN.value.set(C.T.nx, C.T.ny); TU.uTerrAltOn.value = 1; }
        this.cvSetMood('dawn');
        this.cvSetSkyRift(0.0, 0.0);
        this.cvMoodTick(0);
      }
      this._coveMusicMode = 'silent';
      this._cvTickT = performance.now();
      if (this.audio && this.audio.requestMusic) this.audio.requestMusic(null);
      return true;
    },
    warmStoryDraw(tmp, firstDraw, lightCount) {
      const r = this.renderer, cam = this.camera;
      // ANGLE specializes pipelines by framebuffer format and sample count.
      // A plain RGBA8 target misses the actual HDR + MSAA first draw.
      const live = this.fxOn && this.composer?.readBuffer;
      const target = live ? live.clone() : new THREE.WebGLRenderTarget(16,16);
      if (live) { target.setSize(16,16); target.samples = live.samples; }
      const previous = r.getRenderTarget(), tm = r.toneMapping;
      const shadows = r.shadowMap.autoUpdate, dirty = r.shadowMap.needsUpdate;
      tmp.children.length = lightCount;
      for (const proxy of firstDraw) {
        proxy.frustumCulled = false;
        proxy.visible = true;
        proxy.matrixWorld = cam.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-5));
        Object.defineProperties(proxy,{
          modelViewMatrix:{value:new THREE.Matrix4()}, normalMatrix:{value:new THREE.Matrix3()}
        });
        tmp.children.push(proxy);
      }
      try {
        tmp.autoUpdate = false;
        r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
        r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        r.setRenderTarget(target);
        r.render(tmp, cam);
      } finally {
        r.setRenderTarget(previous);
        r.shadowMap.autoUpdate = shadows; r.shadowMap.needsUpdate = dirty;
        r.toneMapping = tm;
        target.dispose();
      }
    },
    *cvPrelinkPasses(held) {
      const r = this.renderer, empty = new THREE.Scene(), passes = [];
      // r128 uses an empty scene for depth but counts the live light and
      // shadow arrays. Seed the first render state before the first depth pass.
      r.prelink(this.scene, this.camera, [], held);
      const shadowScene = new THREE.Scene();
      this.scene.traverseVisible(o => { if (o.isLight) shadowScene.children.push(o); });
      // Match the standard reversed shadow side and custom vegetation materials.
      const depth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      this.scene.traverseVisible(o => {
        if (!o.isMesh || !o.castShadow) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          const mat = Object.create(o.customDepthMaterial || depth);
          mat.side = m.shadowSide ?? [THREE.BackSide,THREE.FrontSide,THREE.DoubleSide][m.side];
          if (!o.customDepthMaterial) mat.skinning = !!(o.isSkinnedMesh && m.skinning);
          const proxy = Object.create(o);
          proxy.material = mat;
          passes.push(proxy);
        }
      });
      try { r.prelink(shadowScene,this.camera,passes,held); }
      finally { depth.dispose(); }
      yield;
      passes.length = 0;
      if (this.fxOn && this.composer) {
        for (const pass of this.composer.passes) {
          if (!pass.enabled) continue;
          for (const material of [pass.material, pass.materialHighPassFilter, pass.compositeMaterial,
              pass.materialCopy, ...(pass.separableBlurMaterials || []), ...(pass.warmShafts?.() || [])]) {
            if (material?.isMaterial) passes.push({material});
          }
        }
      }
      // The first bloom, shafts and colour pipelines can serialize in ANGLE.
      for (let i=0; i<passes.length; i+=3) {
        r.prelink(empty,this.camera,passes.slice(i,i+3),held);
        yield;
      }
    },

    // The beach is the same for all four heroes: build it, link its shaders and load its textures while the player
    // still chooses one. Nothing is entered or drawn. A quick pick joins the same build, and coveWarmDynamic finds
    // the work done. What depends on the hero is left to it. ?early=0 turns this off.
    async cvEarly() {
      if (!window.CR_COVE || this._cvEarly || this._cvStarted || (navigator.connection && navigator.connection.saveData)) return;
      const held = this._cvEarly = new Map();
      await new Promise(r => setTimeout(r, 300));                        // the cards answer the mouse first
      const open = () => this._cvEarly === held && !this._cvWarmedDyn && !!(window.CR_PICKING || window.CR_PICK_CLS);
      if (!open()) { this._cvEarly = null; this.cvPrefetchPack(); return; }
      const C = await this.coveBuild();
      if (C && !C.on && open() && this.renderer?.prelink && !Q.has('shaderdebug')) {
        await this.lvDrainUploads?.(2000);                              // the sky's reflections are still being drawn: let them finish
        if (open() && !C.on) await this.coveWarmDynamic({ held, open });
        window.crMark && crMark('beach_early');
      }
      while (window.CR_PICKING && !window.CR_PICK_CLS) await new Promise(r => setTimeout(r, 400));
      if (window.CR_PICK_CLS || this._cvEarly !== held) return;
      // A saved hero came back instead of a new one: give the spells back to the town, and put the beach away.
      const once = this._cvOnce; this._cvOnce = null;
      if (once?.spells && !this._superWarmQ) this._superWarmQ = once.spells;
      this._riftPrewarmed = this._slWarmed = false;
      if (C && !C.on) this.scene.remove(C.G);
      this.cvEarlyDone();
    },
    cvEarlyDone() { const held = this._cvEarly; this._cvEarly = null; if (held) for (const drop of held.values()) drop(); },

    async coveWarmDynamic(early) {
      const r = this.renderer, sc = this.scene, cam = this.camera;
      if (this._cvWarmedDyn || !r || !sc || !cam || !r.compile) return;
      if (!early) this._cvWarmedDyn = true;
      const combatMaterials = [];
      const rigs = early ? null : this._cvRigs = new Map();
      const live = early ? early.open : () => this.inCove() && rigs === this._cvRigs;
      const yieldFrame = () => new Promise(resolve => {
        const timer = setTimeout(resolve, 120);
        requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
      });
      try {
        if (this.lvProgress) this.lvProgress(0.92, 'Lighting the shore');
        await yieldFrame();
        if (!live()) return;
        // Warm the beach and party without spawning a simulated fight.
        const tmp = new THREE.Scene(), holders = [], seen = new Set(), textures = new Set();
        // behind the hero cards: the fog and reflections coveEnter will set
        tmp.fog = early ? new THREE.FogExp2(0xcfd3d6, COVE_MOODS.dawn.density) : sc.fog;
        tmp.environment = (early && this._cove.env) || sc.environment;
        this.cvPrepareFlyby();
        textures.add(this._cove.wing.material.uniforms.uAtlas.value);
        for (const tex of this._cove.shoreMaps) if (tex) textures.add(tex);
        sc.traverseVisible(o => { if (o.isLight) tmp.children.push(o); });
        const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
        const addRoot = root => root && root.traverse(ch => {
          if (!ch.material) return;
          const ms = Array.isArray(ch.material) ? ch.material : [ch.material];
          if (ms.every(mt => !mt || seen.has(mt))) return;
          const p = Object.create(ch); p.parent = tmp; p.children = [];
          holders.push(p);
          for (const mt of ms) {
            if (!mt || seen.has(mt)) continue;
            seen.add(mt);
            for (const key of keys) if (mt[key]) textures.add(mt[key]);
          }
        });
        // Link the spell, rift and story programs alongside the beach. The
        // normal compile pass below still binds uniforms and owns materials.
        // These three collect only once. What the early pass collected is kept for the real one.
        const once = this._cvOnce || (this._cvOnce = { roots: [], spells: null });
        for (const root of once.roots) addRoot(root);
        const collect = root => { if (early) once.roots.push(root); addRoot(root); };
        this.riftVfxPrewarm?.(collect);
        this.storyPrewarm?.(collect);
        this.superPrewarm?.();
        let spells = this._superWarmQ;
        if (once.spells && once.spells !== spells) {
          if (spells) once.spells.all.push(...spells.all.slice(spells.i));
          spells = once.spells;
        }
        // kept out of the per-frame queue until the beach is up
        if (early) { once.spells = spells; this._superWarmQ = null; } else { this._superWarmQ = spells; this._cvOnce = null; }
        if (spells) for (let j = spells.i; j < spells.all.length; j++) addRoot(spells.all[j]);
        await yieldFrame();
        if (!live()) return;
        this.cvWaypointGroup();
        addRoot(this._cove.G);
        if (this._bfx) {
          for (const list of [this._bfx.warns, this._bfx.scorches, this._bfx.fires]) addRoot(list[0]?.m);
        }
        if (!early) addRoot(this.player.meshRoot);
        // Lyra is the NPC rig, not the playable ranger. Her integrity pass
        // clones the skinned materials, which drops their custom shader hooks.
        addRoot(this.modelCache?.npc_ranger);
        if (this._super && !early) {
          for (const tex of [this._super.magicTex, this._super.runeTex]) if (tex) textures.add(tex);
          const prefix = 'ult_' + this.player.classId + '_';
          for (const [name, model] of Object.entries(this._super.ultMeshes || {}))
            if (name.toLowerCase().startsWith(prefix)) addRoot(model);
        }
        if (!early) for (const a of this.aiAllies || []) addRoot(a.meshRoot || a.mesh);
        // Compile the live material combinations in the beach lighting. These
        // proxies never enter the scene, spawn AI, roll loot or play audio.
        const firstDraw = [];
        const warmMaterial = (material, source) => {
          combatMaterials.push(material);
          const proxy = Object.create(source || this._cove.sea);
          proxy.material = material;
          proxy.parent = tmp;
          proxy.children = [];
          holders.push(proxy);
          return proxy;
        };
        // Perfect dodge and dash clones use two distinct ghost programs.
        if (!early && this.createGhostShaderMat && this.player.glbNode) {
          const ghost = new Map();
          this.player.glbNode.traverse(o => {
            if (!o.isMesh || ghost.has(!!o.isSkinnedMesh)) return;
            const skin = !!o.isSkinnedMesh;
            const mat = this.createGhostShaderMat(0xffffff, skin, {
              uColor:{value:new THREE.Color()}, uFade:{value:0}, uTime:{value:0}
            });
            ghost.set(skin, mat);
            // Link alone doesn't exercise the skinned dash draw on ANGLE.
            const proxy = warmMaterial(mat, o);
            if (this.blWarmCombat) firstDraw.push(proxy);
          });
        }
        if (this.makeLightPillar) {
          const pillar = this.makeLightPillar(this.player.pos, 0xffe08a);
          for (const mesh of [pillar.m, pillar.ring]) warmMaterial(mesh.material, mesh);
        }
        const plain = new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
        window.makeAnimeMaterial?.(plain);
        warmMaterial(plain, new THREE.Mesh(this._projCoreGeo, plain));
        // The dropped weapon's untextured parts lose the anime surface
        // pass when cloned. Link that front-sided painted variant too.
        if (window.CR_TOON?.paint) {
          const metal = window.CR_TOON.paint(new THREE.MeshStandardMaterial());
          warmMaterial(metal, new THREE.Mesh(this._projCoreGeo, metal));
        }
        for (const key of ['npc_ranger', 'weapon_Bow_Golden', 'weapon_Dagger_2']) {
          this.modelCache?.[key]?.traverse(o => {
            if (!o.isMesh) return;
            for (const original of Array.isArray(o.material) ? o.material : [o.material]) {
              if (!original) continue;
              const copy = original.clone();
              if (o.isSkinnedMesh) copy.skinning = true;
              for (const k of keys) if (copy[k]) textures.add(copy[k]);
              if (key === 'npc_ranger') copy.transparent = false;
              else window.makeAnimeMaterial?.(copy, { preserveMetal:true });
              firstDraw.push(warmMaterial(copy, o));
            }
          });
        }
        // Link and actually submit the first hit's vertex formats, using
        // proxies so none of the live pool's visibility or timers change.
        const hitStart = holders.length;
        for (const mat of Object.values(this._elemMats || {})) addRoot(new THREE.Sprite(mat));
        const V = this._svx;
        if (V) {
          for (const pool of [V.flashes, V.arcs, V.grings, V.shocks, V.runes, V.pillars, V.ribbons])
            addRoot(pool?.[0]?.m);
          addRoot(V.sparkMesh);
        }
        addRoot(this._trails?.[0]?.mesh);
        firstDraw.push(...holders.slice(hitStart));
        // Projectile colours are uniforms. Share one cached set for enemy
        // fire and only compile the extra weapon effects of the chosen hero.
        const shot = this.getProjectileVisuals(0x38e8ff);
        addRoot(new THREE.Mesh(this._projCoreGeo, shot.orbMat));
        addRoot(new THREE.Mesh(this._projTailGeo, shot.tailMat));
        // Lyra also uses the ranger's arrow, mark and electrical arc.
        // Pre-draw those vertex layouts even for a melee player.
        const allyStart = holders.length;
        this.ensureArrowStreak();
        addRoot(new THREE.Mesh(this._arrowStreakGeo, this._arrowStreakMat));
        addRoot(new THREE.Mesh(this._projDaggerGleamGeo, shot.daggerMat));
        addRoot(this._arcs?.[0]?.mesh);
        warmMaterial(this.makeHuntersMarkMaterial(), new THREE.Mesh(this._projCoreGeo, shot.orbMat));
        firstDraw.push(...holders.slice(allyStart));
        addRoot(this.modelCache.weapon_Arrow);
        addRoot(this.modelCache.weapon_Dagger_2);
        if (early) { /* the chosen hero's own effects come after the pick */ }
        else if (this.player.classId === 'arcanist') {
          addRoot(new THREE.Mesh(this._projCrescentGeo, shot.crescentMat));
          for (const mesh of this.makeAnimaVortex().g.children) {
            warmMaterial(mesh.material, mesh);
          }
        } else if (this.player.classId === 'berserker') {
          warmMaterial(this.makeWhirlwindMaterial(1, 1, 0xffffff, 0xffffff, 1, 0));
        }
        if (this.makeShockPillarMaterial) warmMaterial(this.makeShockPillarMaterial(new THREE.Color(), new THREE.Color()));
        if (this.makeLootMaterial) {
          for (const sigil of [false, true]) warmMaterial(this.makeLootMaterial(sigil, new THREE.Color(), new THREE.Color(), 0));
        }
        // BossFX also warms in an empty scene. Its fog and light keys differ
        // from this beach, so the first dive and breath would still recompile.
        for (const pool of [this._bfx?.warns, this._bfx?.scorches, this._bfx?.fires]) addRoot(pool?.[0]?.m);
        const dust = decal(DUST_F, { uR:{value:.15}, uCol:{value:new THREE.Color(0xcdb38a)} }, 1);
        warmMaterial(dust.material, dust);
        dust.geometry.dispose();
        if (!early && this.player.classId === 'vanguard') {
          const finisher = new THREE.MeshStandardMaterial({side:THREE.DoubleSide, fog:false});
          warmMaterial(finisher, new THREE.Mesh(this._projCoreGeo, finisher));
        }
        const dome = early ? null : this.storyEnsureDome?.();
        if (dome?.material) firstDraw.push(warmMaterial(dome.material.clone(),dome));
        // Compile both sides of the first arena warning with beach lighting.
        if (this.makeTelegraphMaterial) warmMaterial(this.makeTelegraphMaterial());
        if (this.makeBarrierMaterial) warmMaterial(this.makeBarrierMaterial(0xffc75a));
        if (this.makeBossAuraMaterial) warmMaterial(this.makeBossAuraMaterial(0xffc34a, 0, false));
        if (this.makeFlipbookMaterial)
          warmMaterial(this.makeFlipbookMaterial(null, { frames: [0], cols: 1, rows: 1 }, 0xffffff, true));
        let fieldVariants;
        if (!early && this.blWarmCombat) {
          const first = holders.length;
          fieldVariants = this.blWarmCombat(addRoot, combatMaterials);
          firstDraw.push(...holders.slice(first));
        }
        // Queue first-use VFX before combat. Keep constrained devices on
        // the original three sheets and yield between large uploads.
        const sheets = this._ultraLow || document.body.classList.contains('touch-ui') ? ['impact','bighit','eldenring'] : Object.keys(this.vfxTextures || {});
        for (const name of sheets) {
          const tex = this.vfxTextures?.[name];
          if (tex) textures.add(tex);
        }
        warmMaterial(new THREE.MeshBasicMaterial());
        if (this._soc?.glow) {
          const map = this._soc.glow;
          textures.add(map);
          const halo = new THREE.SpriteMaterial({ map, depthWrite: false, blending: THREE.AdditiveBlending });
          warmMaterial(halo, new THREE.Sprite(halo));
          const plate = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
          plate.defines = { CR_GROUNDED_SPRITE: 1 };
          firstDraw.push(warmMaterial(plate, new THREE.Sprite(plate)));
          if (this.makeShoreSplit) {
            const split = this.makeShoreSplit();
            firstDraw.push(warmMaterial(split.material, split));
          }
        }
        // Ignaroth starts loading independently. Never hold the beach for his download.
        for (const id of ['inferno_imp', 'lava_whelp', 'ember_drake', 'ember_wyrm']) {
          const def = window.MMO && MMO.MOB_TYPES && MMO.MOB_TYPES[id];
          const model = def && this.modelCache && this.modelCache[def.model];
          if (model && this.measureModelTop) this.measureModelTop(def.model);
          if (model) model.traverse(o => {
            if (!o.material) return;
            // Match the live skinned shader without adding simulation actors.
            for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
              for (const key of keys) if (mat[key]) textures.add(mat[key]);
              const copy = mat.clone();
              if (o.isSkinnedMesh) copy.skinning = true;
              window.makeAnimeMaterial?.(copy);
              this.patchHitRim?.(copy);
              this.patchMobSurface?.(copy, def.model);
              const proxy = warmMaterial(copy, o);
              firstDraw.push(proxy);
            }
          });
        }
        let start = performance.now();
        const lightCount = tmp.children.length;
        let links;
        if (r.prelink && !Q.has('shaderdebug')) {
          const held = early ? early.held : new Map(), ready = new Set(), old = r.toneMapping;
          try {
            r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            // Preview spell stand-ins have no instanceColor until a real
            // particle spawns. Submit the live coloured variants as well.
            const batches = [];
            // (behind the hero cards what is visible is still the town: its scenery would hold the page for a second)
            if (!early) sc.traverseVisible(o => { if (o.isInstancedMesh && o.instanceColor) batches.push(o); });
            r.prelink(tmp,cam,batches,held);
            if (fieldVariants && tmp.environment) {
              tmp.environment = null;
              try { r.prelink(tmp,cam,fieldVariants,held); }
              finally { tmp.environment = sc.environment; }
            }
            // Include the coloured instances in the first batch. The first
            // few surface programs are the expensive ones on cold drivers.
            let count = this._ultraLow ? held.size : 0;
            for (let i=0; i<holders.length;) {
              const cold = !this._ultraLow && count < 48;
              // Behind the hero cards: a few at a time and wait for each, so the mouse never waits for the driver,
              // and a hero just chosen is read in and dressed without waiting for it either.
              const calm = early && !this.isInWorld;
              const end = Math.min(holders.length, i + (calm ? 2 : this._ultraLow ? 8 : 3));
              r.prelink(tmp,cam,holders.slice(i,end),held);
              i = end;
              if (held.size-count >= (calm ? 3 : this._ultraLow ? 16 : cold ? 5 : 6)) {
                r.toneMapping = old;
                // Keep the final link barrier. Shorter intermediate waits
                // balance the extra cold batches without removing variants.
                await this.cvAwaitLinks(held, yieldFrame, live,
                  calm ? 2500 : this._ultraLow ? 480 : cold ? 90 : 110, calm || this._ultraLow ? 0 : 2, ready);
                if (!live()) return;
                r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
                count = held.size;
              }
            }
            if (!early) for (const _ of this.cvPrelinkPasses(held)) {
              r.toneMapping = old;
              await this.cvAwaitLinks(held, yieldFrame, () => this.inCove() && rigs === this._cvRigs,
                110, 1, ready);
              if (!this.inCove() || rigs !== this._cvRigs) return;
              r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            }
            if (!early) this.cvPinPrograms();
            links = this.cvAwaitLinks(held, yieldFrame, live, 3500, 0, ready);
          } finally {
            r.toneMapping = old;
            if (!early) for (const release of held.values()) release();
          }
        }
        // Bind the encounter rigs before their first camera cut. Never wait
        // for the dragon to download, and use the actual world boss template.
        const M = window.MMO;
        const wyrm = M?.ZONES?.find(z => z.worldBoss?.type === 'ember_wyrm')?.worldBoss;
        for (const [key,count] of [[M?.MOB_TYPES?.inferno_imp?.model,3],
            [M?.MOB_TYPES?.lava_whelp?.model,3],[wyrm?.model,1]]) {
          if (early || !key || !this.modelCache[key] || !this.prepareCoveRig) continue;
          const pool = [];
          rigs.set(key, pool);
          for (let i = 0; i < count; i++) {
            if (performance.now() - start >= 4) { await yieldFrame(); start = performance.now(); }
            if (!this.inCove() || rigs !== this._cvRigs) return;
            try {
              const rig = this.prepareCoveRig(key);
              if (rig) pool.push(rig);
            } catch (e) {
              console.warn('[cove] falling back to spawn-time binding', key, e);
              break;
            }
          }
        }
        // Texture upload also serializes queued links on some ANGLE drivers.
        if (links) await links;
        start = performance.now();
        for (const t of textures) {
          if (!live()) return;
          if (r.initTexture && t.image && !t.isRenderTargetTexture && !t.isCubeTexture) r.initTexture(t);
          if (t.image?.width >= 1500 || performance.now() - start >= 4) { await yieldFrame(); start = performance.now(); }
        }
        if (early) return;
        // What compile() below does, a few milliseconds a frame and never waiting for the driver.
        // Whatever is still missing after the limit is left to compile().
        if (r.linkSome && r.linkParallel && !Q.has('shaderdebug')) {
          const jobs = { todo: [], wait: [] }, until = performance.now() + 9000;
          for (const o of holders) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) jobs.todo.push([o, m]);
          jobs.todo.reverse();
          for (let left = 1; left && performance.now() < until;) {
            const tm0 = r.toneMapping;
            tmp.children.length = lightCount;
            r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            try { left = r.linkSome(tmp, cam, jobs, 5, 3); } finally { r.toneMapping = tm0; }
            await yieldFrame();
            if (!this.inCove()) return;
          }
          start = performance.now();
        }
        for (let i = 0; i < holders.length;) {
          if (performance.now() - start >= 5) { await yieldFrame(); start = performance.now(); }
          if (!this.inCove()) return;
          tmp.children.length = lightCount;
          for (let n = 0; n < 4 && i < holders.length; n++) tmp.children.push(holders[i++]);
          const tm0 = r.toneMapping;
          r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
          try { r.compile(tmp, cam); } finally { r.toneMapping = tm0; }
        }
        // compile() links shaders but leaves vertex uploads and driver pipeline
        // creation for the first draw. Submit encounter materials in a
        // tiny target, without adding any actors or touching the live shadow map.
        if (firstDraw.length && !this._ultraLow) {
          await yieldFrame();
          if (!this.inCove()) return;
          // Keep the driver's first-draw queue short. Waiting on a fence
          // lets the compositor present the loader between material groups.
          const size = Math.ceil(firstDraw.length / (r.getContext?.()?.fenceSync ? 7 : 3));
          const deadline = performance.now() + 1200;
          if (fieldVariants && tmp.environment) {
            tmp.environment = null;
            try { this.warmStoryDraw(tmp,fieldVariants,lightCount); }
            finally { tmp.environment = sc.environment; }
            await yieldFrame();
            if (!this.inCove() || rigs !== this._cvRigs) return;
          }
          for (let i=0; i<firstDraw.length; i+=size) {
            if (!this.inCove() || this._cvRigs !== rigs) return;
            this.warmStoryDraw(tmp,firstDraw.slice(i,i+size),lightCount);
            const left = deadline - performance.now();
            if (left > 0) await this.lvDrainUploads?.(Math.min(225, left));
          }
        }
        // The optional full rehearsal used to be the only path that pinned shaders.
        // Hold transient programs for subsequent hits and release them on every exit.
        this.cvPinPrograms();
        if (spells && this._superWarmQ === spells) this._superWarmQ = null;
      } catch (e) { console.warn('[cove] deferred shader preparation', e); }
      finally {
        if (!early) this.cvEarlyDone();
        for (const m of combatMaterials) if (!this._blWarmMaterials?.has(m)) m.dispose();
        if (this._blWarmDisposables) {
          for (const resource of this._blWarmDisposables) resource.dispose();
          this._blWarmDisposables = null;
        }
      }
    },
    coveLeave() {
      const C = this._cove; if (!C || !C.on) return;
      if (this.player?._cvWake) {
        this.player._cvWake.then = null;  // leaving early must not start the tutorial
        this.cvWakeEnd();
      }
      frameCove(null);
      this.cvUnpinPrograms();
      this._cvRigs = null;
      this._cvTownLoads = null;
      if (C.waypoint) C.waypoint.visible = false;
      this.cvReleaseShot();
      C.on = false; C.G.visible = false;
      // r128 updates descendants' world matrices even when a parent is hidden.
      // Keep the decoded pack for reuse but stop visiting it every world frame.
      this.scene.remove(C.G);
      C.hidden.forEach((o) => { o.visible = true; }); C.hidden = [];
      const S = this.scene;
      const prev = C.saved, sun = this.sunLight, hemi = this.hemiLight, U = this.skyUniforms;
      S.background = prev.bg; S.fog = prev.fog; S.environment = prev.env;
      this.sunOffset = prev.offset;
      sun.color.copy(prev.sun); sun.intensity = prev.key;
      sun.position.copy(prev.position); sun.target.position.copy(prev.target); sun.target.updateMatrixWorld();
      hemi.color.copy(prev.upper); hemi.groundColor.copy(prev.lower); hemi.intensity = prev.fill;
      this.renderer.toneMappingExposure = prev.exposure;
      if (this.finalPass) this.finalPass.uniforms.uExposure.value = prev.passExposure ?? prev.exposure;
      U.uSunDir.value.copy(prev.skySun); U.uFogColor.value.copy(prev.skyFog);
      U.uNight.value = prev.night; U.uDay.value = prev.day;
      this.dayFactor = prev.dayFactor; this.nightFactor = prev.nightFactor;
      this.cvPostRestore(prev.post);
      C.skyMesh.material.uniforms.uRiftScale.value = 0;
      C.skyMesh.material.uniforms.uRiftBolt.value = 0;
      this._cvRift = null;
      if (C.saved && C.saved.sh && this.sunLight && this.sunLight.shadow && this.sunLight.shadow.camera) {
        const sc = this.sunLight.shadow.camera, o = C.saved.sh;
        sc.left = o.l; sc.right = o.r; sc.top = o.t; sc.bottom = o.b; sc.near = o.n; sc.far = o.f;
        sun.shadow.bias = o.bias; sun.shadow.normalBias = o.normalBias;
        sc.updateProjectionMatrix();
        if (this.lastShadowAnchor) this.lastShadowAnchor.set(99999, 0, 99999);
      }
      this._camLookBlend = 0; this._camLookTarget = null;
      this._cvMood = null; this._cvLightSpike = 0;
      this.cvRevealClear();
      this.cvEndFlyby();
      if (C.atmos) C.atmos.gust.visible = false;
      if (C.guides) C.guides.mesh.visible = false;
      if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
      document.body.classList.remove('cr-in-cove');
      window.CR_IN_COVE = false;
      this._coveMusicMode = null;
      this.coveSurfStop();
      if (this.riftVfxClear) this.riftVfxClear();
      const TU = window.TERRAIN_UNIFORMS; if (TU && TU.uTerrAltOn) TU.uTerrAltOn.value = 0;
    },
    inCove() { return !!(this._cove && this._cove.on); },

    // ---- 4-act dynamic cove sky & fog mood, lightning, flyby shadow, and golden motes -------
    cvSetMood(act) {
      const target = COVE_MOODS[act]; if (!target || !this.inCove()) return;
      if (!this._cvMood) {
        this._cvMood = { emberT: 0 };
        for (const name of moodColors) this._cvMood[name] = target[name].clone();
        for (const name of moodScalars) this._cvMood[name] = target[name];
      }
      this._cvMood.act = act;
    },
    cvLightningFlash(intensity) {
      this._cvLightSpike = Math.max(this._cvLightSpike || 0, intensity || 1.0);
    },
    cvSetSkyRift(targetScale, strikeStrength) {
      const R = this._cvRift = this._cvRift || { scale: 0, targetScale: 0, bolt: 0, next: 3.5 };
      if (targetScale !== undefined && targetScale !== null) R.targetScale = Math.max(0, Math.min(2.65, targetScale));
      if (strikeStrength > 0 && allowFlash()) {
        R.bolt = Math.max(R.bolt || 0, Math.min(1.5, strikeStrength));
        const C = this._cove, U = C && C.skyMesh && C.skyMesh.material && C.skyMesh.material.uniforms;
        if (U && U.uRiftSeed) U.uRiftSeed.value = Math.random() * 1000;
      }
    },
    cvSkyRiftTick(dt) {
      const C = this._cove;
      const U = C && C.skyMesh && C.skyMesh.material && C.skyMesh.material.uniforms;
      if (!C || !C.on || !U) return;
      const R = this._cvRift = this._cvRift || { scale: 0, targetScale: 0, bolt: 0, next: 3.5 };
      U.uTime.value += dt;
      R.scale += (R.targetScale - R.scale) * Math.min(1, dt * 2.2);
      U.uRiftScale.value = R.scale;
      if (R.bolt > 0.005) { R.bolt = Math.max(0, R.bolt - dt * 2.8); } else R.bolt = 0;
      U.uRiftBolt.value = allowFlash() ? R.bolt : 0;
      if (R.targetScale > 0.9 && R.scale > 0.85) {
        R.next -= dt;
        if (R.next <= 0) {
          R.next = 2.8 + Math.random() * 2.6;
          this.cvSetSkyRift(null, 0.85);
        }
      }
      const B = this._op && this._op.boss;
      if (B && B.riftPos && this.camera) {
        const d = U.uRiftDir.value.subVectors(B.riftPos, this.camera.position).normalize();
        d.y = Math.max(0.26, Math.min(0.56, d.y));
        d.normalize();
      } else {
        U.uRiftDir.value.set(0, 0.42, -0.91).normalize();
      }
    },
    // ---- post-processing on the beach: softer bloom that only catches real highlights (sun, rift,
    // spells), a lighter grade and vignette, and cheaper half-resolution shafts. Saved and restored.
    cvPostSave() {
      const B = this.bloomPass, F = this.finalPass, G = this.gradePass, u = (p, k) => p && p.uniforms[k] ? p.uniforms[k].value : undefined;
      return {
        bloom: B ? [B.strength, B.radius, B.threshold] : null,
        vignette: u(F, 'uVignette'), sat: u(G, 'uSat'), mid: u(G, 'uMidSat'), contrast: u(G, 'uContrast'),
        sharpen: u(F, 'uSharpen'),
      };
    },
    cvPostApply() {
      const B = this.bloomPass, F = this.finalPass, G = this.gradePass;
      if (B) { B.strength = 0.35; B.radius = 0.45; if (this.hdrPipeline) B.threshold = 1.25; }
      if (F && F.uniforms.uVignette) F.uniforms.uVignette.value = 0.16;
      // detail sharpening on the high preset only (four extra taps in the last pass)
      if (F && F.uniforms.uSharpen) {
        F.uniforms.uSharpen.value = (!SEA_LOW && this.gfxQuality === 'high') ? 0.42 : 0;
        const sz = this.renderer.getDrawingBufferSize(new THREE.Vector2());
        F.uniforms.uTexel.value.set(1 / Math.max(1, sz.x), 1 / Math.max(1, sz.y));
      }
      if (G) { G.uniforms.uSat.value = 1.02; G.uniforms.uMidSat.value = 0.10; G.uniforms.uContrast.value = 0.12; }
      if (this.applyShaftQuality) this.applyShaftQuality();
    },
    cvPostRestore(s) {
      if (s) {
        const B = this.bloomPass, F = this.finalPass, G = this.gradePass;
        if (B && s.bloom) [B.strength, B.radius, B.threshold] = s.bloom;
        if (F && s.vignette !== undefined) F.uniforms.uVignette.value = s.vignette;
        if (F && F.uniforms.uSharpen) F.uniforms.uSharpen.value = s.sharpen || 0;
        if (G) { if (s.sat !== undefined) G.uniforms.uSat.value = s.sat; if (s.mid !== undefined) G.uniforms.uMidSat.value = s.mid; if (s.contrast !== undefined) G.uniforms.uContrast.value = s.contrast; }
      }
      if (this.applyShaftQuality) this.applyShaftQuality();
    },
    cvRevealTick(dt) {
      const C = this._cove, B = this._op && this._op.boss; if (!C || !C.on) return;
      const R = this._cvRv = this._cvRv || { last: null, crack: 0, len: 0, grow: 0, violet: 0, emis: 0, rings: [] };
      const U = C.skyMesh.material.uniforms, calm = !allowFlash(), m = B && B.m;
      const st = B ? B.state : null;
      if (st !== R.last) {
        const was = R.last; R.last = st;
        if (st && this._cvS && this._cvS.step === 'fight') frameCove(st);
        if (st === 'tear') R.split = true;                               // split once the camera has turned to the sky
        else if (st === 'seal') { R.crack = Math.max(R.crack, 0.8); if (!calm) R.violet = 0.6; R.emis = 0.8; this.cvDustRing(m, 9); }
        else if (st === 'stand' && was === 'arrive') this.cvDustRing(m, 18);
        else if ((!st || st === 'done') && was && was !== 'done') { this.cvSetSkyRift(0, 0); R.crack = 0; R.emis = 0; }   // he is gone (retreat or an early finish): close the sky
      }
      if (R.split && st === 'tear' && B.st >= 1.05) {                   // the sky splits: cracks race out, violet flash
        R.split = false; R.grow = 1; R.len = calm ? 1 : 0; R.crack = 1;
        U.uCrackSeed.value = 3 + Math.random() * 50;
        if (!calm) R.violet = 1;
        R.emis = 1;
      } else if (R.split && st !== 'tear') R.split = false;
      // cracks: run out over ~0.9 s, then cool to a faint seam while the tear stays open
      if (R.grow) { R.len = Math.min(1, R.len + dt / 0.9); if (R.len >= 1) R.grow = 0; }
      const seam = (st && st !== 'done' && st !== 'omen') ? 0.28 : 0;
      R.crack = Math.max(seam, R.crack - dt * 0.18);
      U.uCrack.value += (R.crack - U.uCrack.value) * Math.min(1, dt * 6);
      U.uCrackLen.value = R.len;
      // violet flash on the beach (after the mood has set this frame's light)
      R.violet = calm ? 0 : Math.max(0, R.violet - dt * 1.1);
      if (R.violet > 0.001) {
        const v = R.violet * R.violet, sun = this.sunLight, hemi = this.hemiLight, fog = this.scene.fog;
        sun.color.lerp(violetFlash, v * 0.6); sun.intensity += v * 0.6;
        hemi.color.lerp(violetFlash, v * 0.5); hemi.intensity += v * 0.3;
        fog.color.lerp(violetFlash, v * 0.25); U.uHaze.value.copy(fog.color);
      }
      // The live boss already owns a short list of materials. No per-frame scene traversal.
      const goal = (st === 'tear' || st === 'arrive') ? 1 : (st === 'seal' || st === 'retreat') ? 0.8 : 0;
      R.emis += (goal - R.emis) * Math.min(1, dt * (goal > R.emis ? 6 : 1.2));
      const mats = m && !m.dead && m.modelKey === 'giant/ignaroth' && R.emis > 0.002 ? m.materials : null;
      if (R.mats !== mats) { this.cvResetEmbers(R); R.mats = mats; }
      if (mats) for (const mt of mats) {
        if (mt._animeLocal) mt._animeLocal.uWyrmHeat.value = R.emis;
      }

      // The tutorial and the arena share the prewarmed projection.
      if (!this._cvFlyby) {
        const S = C.wing, u = S.material.uniforms, h = m ? (m.hover || 0) : 0;
        const flying = m && m.pos && !m.dead && m.meshRoot && m.meshRoot.visible && h > 1.5 && (st === 'arrive' || st === 'retreat' || st === 'seal');
        const goalA = flying ? 0.36 * (1 - THREE.MathUtils.smoothstep(h, 6, 32)) : 0;
        u.uA.value += (goalA - u.uA.value) * Math.min(1, dt * 5);
        S.visible = !!u.uAtlas.value.image && u.uA.value > 0.01;
        if (S.visible && m && m.pos) {
          const sd = _rv.copy(this.sunOffset || C.sun).normalize();
          const k = h / Math.max(0.2, sd.y);
          u.uC.value.set(m.pos.x - sd.x * k, 0, m.pos.z - sd.z * k);
          u.uYaw.value = m.meshRoot ? m.meshRoot.rotation.y : 0;
          u.uPhase.value = (u.uPhase.value + dt * 24 / 22) % 1;
          u.uSize.value = 20;
        }
      }
      // dust rings
      for (let i = R.rings.length - 1; i >= 0; i--) {
        const D = R.rings[i]; D.t += dt;
        const k = Math.min(1, D.t / D.dur), u = D.mesh.material.uniforms;
        u.uR.value = 0.15 + 0.8 * (1 - Math.pow(1 - k, 3));
        u.uA.value = D.a * (1 - k) * Math.min(1, D.t / 0.08);
        if (k >= 1) { C.G.remove(D.mesh); D.mesh.geometry.dispose(); D.mesh.material.dispose(); R.rings.splice(i, 1); }
      }
    },
    cvDustRing(m, size) {
      const C = this._cove, R = this._cvRv; if (!C || !R || !m || !m.pos) return;
      if (size > 12) {
        this.impactGround?.(m.pos,7.2,0xff6b27,2,6);
        this.vfxLight?.(m.pos,12,0xff7533,1.9,.9,1.2);
        sandGust(C.atmos, m.pos.x, m.pos.z, true);
        window.CR_PRO_SFX(this, 'landing');
      }
      const mesh = decal(DUST_F, { uR: { value: 0.15 }, uCol: { value: new THREE.Color(0xcdb38a) } }, 48);
      mesh.name = 'cove_dust_ring'; mesh.visible = true;
      mesh.material.uniforms.uC.value.set(m.pos.x, 0, m.pos.z);
      mesh.material.uniforms.uSize.value = size;
      mesh.material.uniforms.uYaw.value = Math.random() * 6.28;
      C.G.add(mesh);
      R.rings.push({ mesh, t: 0, dur: size > 12 ? 1.7 : 1.2, a: 0.75 });
    },
    cvResetEmbers(R) {
      if (R.mats) for (const mt of R.mats) {
        if (mt._animeLocal) mt._animeLocal.uWyrmHeat.value = 0;
      }
      R.mats = null;
    },
    cvRevealClear() {
      const C = this._cove, R = this._cvRv; this._cvRv = null;
      if (!C || !R) return;
      this.cvResetEmbers(R);
      R.rings.forEach((D) => { C.G.remove(D.mesh); D.mesh.geometry.dispose(); D.mesh.material.dispose(); });
      const U = C.skyMesh.material.uniforms; U.uCrack.value = 0; U.uCrackLen.value = 0;
    },
    cvMoodTick(dt) {
      const C = this._cove, M = this._cvMood; if (!C || !C.on || !M) return;
      const target = COVE_MOODS[M.act], k = 1 - Math.exp(-dt * (M.act === 'wrath' ? 2.4 : 1.25));
      for (const name of moodColors) M[name].lerp(target[name], k);
      for (const name of moodScalars) M[name] += (target[name] - M[name]) * k;
      const U = C.skyMesh.material.uniforms, sun = this.sunLight, hemi = this.hemiLight, fog = this.scene.fog;
      this._cvLightSpike = Math.max(0, (this._cvLightSpike || 0) - dt * 3.4);
      const flash = allowFlash() ? Math.min(1, Math.max(this._cvLightSpike, U.uRiftBolt.value * 0.45)) : 0;
      sun.color.copy(M.sun).lerp(flashColor, flash * 0.55);
      sun.intensity = M.key + flash * 0.5;
      hemi.color.copy(M.upper).lerp(flashColor, flash * 0.5);
      hemi.groundColor.copy(M.lower);
      hemi.intensity = M.fill + flash * 0.28;
      const cinematic = this.gfxQuality === 'high' && !document.body.classList.contains('touch-ui');
      if (cinematic) {
        hemi.groundColor.lerp(M.sun,.12);
        hemi.intensity *= 1.09;
        sun.intensity *= 1.06;
      }
      fog.color.copy(M.fog).lerp(flashColor, flash * 0.32);
      fog.density = M.density * (cinematic ? 1.06 : 1);
      const st = this._superSkyTint;
      if (st && st.strength > 0.001) {
        const f = Math.min(1, st.strength);
        fog.color.lerp(st.fog, f);
        sun.intensity *= 1 - 0.35 * f;
      }
      this.skyUniforms.uFogColor.value.copy(fog.color);
      U.uTint.value.copy(M.sky).lerp(flashColor, flash * 0.45);
      U.uSunColor.value.copy(sun.color);
      U.uGlare.value = M.glare;
      U.uHaze.value.copy(fog.color);
      U.uDensity.value = fog.density;
      this.renderer.toneMappingExposure = M.exposure;
      if (this.finalPass) {
        this.finalPass.uniforms.uExposure.value = M.exposure;
        const FU = this.finalPass.uniforms;
        if (FU.uTexel && FU.uSharpen.value > 0) {
          const sz = this.renderer.getDrawingBufferSize(_cvSz);
          FU.uTexel.value.set(1 / Math.max(1, sz.x), 1 / Math.max(1, sz.y));
        }
      }
      if (M.act === 'wrath' && this.vfxSparks && this.player && this.player.pos) {
        M.emberT -= dt;
        if (M.emberT <= 0) {
          M.emberT = (this.bfxLite && this.bfxLite()) ? 0.65 : 0.35;
          const p = this.player.pos;
          this.vfxSparks(V(p.x + (Math.random() - 0.5) * 24, 5 + Math.random() * 5, p.z + (Math.random() - 0.5) * 24),
            3, { dir: V(0.3, -0.7, 0.2), cone: 0.7, speed: [1.5, 3.2], life: [1.4, 2.4], cols: [0xffa84c, 0xff5a28], width: 0.05, drag: 0.5, grav: 0.4 });
        }
      }
    },
    cvPrepareFlyby() {
      const C = this._cove, tpl = this.modelCache && this.modelCache['giant/ignaroth'];
      if (!C || C.flight || !tpl || typeof cloneSkinnedModel !== 'function') return;
      const wyrm = cloneSkinnedModel(tpl);
      wyrm.name = 'cove_flyby_wyrm';
      wyrm.scale.setScalar(16);
      wyrm.visible = false;
      // Don't bend the airborne dragon with the terrain beneath each wing.
      const airborne = mt => {
        const mat = mt.clone();
        mat.userData.noTerrain = true;
        if (window.makeAnimeMaterial) window.makeAnimeMaterial(mat);
        if (mat._animeLocal) mat._animeLocal.uWyrmHeat.value = 0.32;
        mat.customProgramCacheKey = () => 'cove-airborne';
        return mat;
      };
      wyrm.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = false;
        o.material = Array.isArray(o.material) ? o.material.map(airborne) : airborne(o.material);
      });
      const mixer = new THREE.AnimationMixer(wyrm);
      const clips = this.modelAnimClips && this.modelAnimClips['giant/ignaroth'];
      const clip = clips && clips.Fly;
      C.flight = { wyrm, mixer, action: clip && mixer.clipAction(clip) };
      C.G.add(wyrm);
    },
    cvSpawnFlyby() {
      const C = this._cove, p = this.player;
      if (!C || !C.on || !p || !p.pos) return;
      this.cvEndFlyby();
      this.cvPrepareFlyby();
      if (C.flight) {
        C.flight.wyrm.visible = true;
        if (C.flight.action) C.flight.action.reset().setEffectiveTimeScale(PASS.rate).play();
      }
      // Full extension of the second wingbeat at the 1.35 s crossing.
      this._cvFlyby = { x: p.pos.x, z: p.pos.z, t: 0, dur: 7.2 };
      this.cvFlybyTick(0);
    },
    // One flight, never two. He dives out of the sun over the wreck and low across the sleeper, his fire raking the
    // sand ahead; banks out over the bay and circles there in plain sight through the first fight; breaks out of the
    // circle straight at the runner (cvDivePass), then swings round over the sea and is gone into the haze.
    cvSpawnDive(sea) {
      const C = this._cove, p = this.player;
      if (!C || !C.on || !p || !p.pos) return;
      this.cvSpawnFlyby();
      const F = this._cvFlyby; if (!F) return;
      const len = Math.hypot(STATION[1][0] - p.pos.x, STATION[1][1] - p.pos.z) || 1;
      const ex = (STATION[1][0] - p.pos.x) / len, ez = (STATION[1][1] - p.pos.z) / len;      // along the beach
      const at = (s, e, h) => [p.pos.x + sea.x * s + ex * e, h, p.pos.z + sea.z * s + ez * e];
      F.dive = { ex, ez, fired: false,
        keys: [[0, at(165, 0, 14)], [1.4, at(42, 0, 5)], [2.15, at(6, 3, 7.4)], [2.8, at(-3, 30, 9.5)], [3.7, at(6, 62, 11)], [5.2, at(16, 110, 11)]] };
      const side = Math.sign(ex * sea.z - ez * sea.x) || 1;                 // which side of the beach the sea is on
      F.dive.nx = -ez * side; F.dive.nz = ex * side;
      F.dive.cx = p.pos.x + ex * 92 + F.dive.nx * 34; F.dive.cz = p.pos.z + ez * 92 + F.dive.nz * 34;
      F.dive.spin = () => -side * .75;                                      // in from the beach, round over open water
      F.dur = 1e9;
      this.audio?.playDragonSfx?.('dragon_roar_flyby', 0.62, 0.94);
      setTimeout(() => { if (this._cvFlyby === F) this.audio?.playDragonSfx?.('dragon_wings', 0.55, 0.98); }, 700);
      this.cvFlybyTick(0);
    },
    // out of the circle and over the hero; false if he is not up there
    cvDivePass() {
      const D = this._cvFlyby && this._cvFlyby.dive;
      if (!D) return false;
      D.leg = 'pass'; D.legT = 0; D.near = 1e9; this._cvFlyby.rush = this._cvFlyby.gust = false;
      return true;
    },
    // after the dive he steers himself: position and heading always carry on from where they were
    cvDiveSteer(F, dt) {
      const C = this._cove, D = F.dive, p = this.player.pos, pos = _dvP, vel = _dvV, sd = C.sun;
      if (!D.pos) { D.leg = D.leg || 'circle'; D.legT = 0; D.pos = pos.clone(); D.head = Math.atan2(vel.x, vel.z); D.speed = Math.hypot(vel.x, vel.z); D.vy = vel.y; }
      D.legT += dt;
      let tx, tz, th, speed = 25, rate = 1.25;
      if (D.leg === 'circle') {
        const a = Math.atan2(D.pos.x - D.cx, D.pos.z - D.cz), h = a + D.spin();
        tx = D.cx + Math.sin(h) * 27; tz = D.cz + Math.cos(h) * 27; th = 10.5 + Math.sin(D.legT * .7) * 1.2;
      } else if (D.leg === 'pass') {
        // beside the sun, so that his shadow is what crosses the hero
        const k = 15 / Math.max(.2, sd.y), ax = p.x + D.ex * 5 + sd.x * k * .7, az = p.z + D.ez * 5 + sd.z * k * .7;
        const far = Math.hypot(D.pos.x - ax, D.pos.z - az);
        tx = ax; tz = az; th = far > 30 ? 9.5 : 8; speed = 38; rate = far < 22 ? .5 : 2.6;
        D.near = Math.min(D.near, far);
        if (!F.rush && far < 32) { F.rush = true; window.CR_PRO_SFX(this, 'flyby'); }
        if (!F.gust && far < 9) { F.gust = true; sandGust(C.atmos, p.x + D.ex * 4, p.z + D.ez * 4, false); this.screenShake = Math.max(this.screenShake || 0, .22); }
        if ((D.near < 34 && far > D.near + 20) || D.legT > 9) {        // one pass: over them and away, he does not turn back
          D.leg = 'leave'; D.legT = 0; }
      } else {
        tx = p.x + D.ex * 300 + D.nx * 150; tz = p.z + D.ez * 300 + D.nz * 150; th = 12 + D.legT * 3.2; speed = 34; rate = 1.35;
        if (Math.hypot(D.pos.x - p.x, D.pos.z - p.z) > 235 || D.legT > 14) { this.cvEndFlyby(); return false; }
      }
      const want = Math.atan2(tx - D.pos.x, tz - D.pos.z), off = Math.atan2(Math.sin(want - D.head), Math.cos(want - D.head));
      const turn = THREE.MathUtils.clamp(off * 2.6, -rate, rate); D.turn = (D.turn || 0) + (turn - (D.turn || 0)) * Math.min(1, dt * 3.2);
      D.head += D.turn * dt; D.speed += (speed - D.speed) * Math.min(1, dt * 1.1);
      D.vy += (THREE.MathUtils.clamp((th - D.pos.y) * 1.1, -9, 9) - D.vy) * Math.min(1, dt * 2.6);
      vel.set(Math.sin(D.head) * D.speed, D.vy, Math.cos(D.head) * D.speed);
      D.pos.addScaledVector(vel, dt); pos.copy(D.pos);
      return true;
    },
    cvDiveTick(F, dt) {
      const C = this._cove, D = F.dive, K = D.keys;
      if (this._cvS && this._cvS.step === 'fight') { this.cvEndFlyby(); return; }      // the real Ignaroth is coming
      if (!C.flight) {                                                        // his model landed late: he joins his own shadow
        this.cvPrepareFlyby();
        if (C.flight) { C.flight.wyrm.visible = true; C.flight.action?.reset().setEffectiveTimeScale(PASS.rate).play(); }
      }
      const flight = C.flight;
      const pos = _dvP, vel = _dvV;
      const at = (T) => {
        let i = 0; while (i < K.length - 2 && T > K[i + 1][0]) i++;
        const a = K[i], b = K[i + 1], z = K[i - 1] || a, y = K[i + 2] || b, h = b[0] - a[0], u = Math.min(1, (T - a[0]) / h), u2 = u * u, u3 = u2 * u;
        for (let j = 0; j < 3; j++) {
          const m0 = (b[1][j] - z[1][j]) / Math.max(.01, b[0] - z[0]), m1 = (y[1][j] - a[1][j]) / Math.max(.01, y[0] - a[0]);
          pos.setComponent(j, (2 * u3 - 3 * u2 + 1) * a[1][j] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[1][j] + (u3 - u2) * h * m1);
          vel.setComponent(j, ((6 * u2 - 6 * u) * a[1][j] + (3 * u2 - 4 * u + 1) * h * m0 + (6 * u - 6 * u2) * b[1][j] + (3 * u2 - 2 * u) * h * m1) / h);
        }
      };
      if (D.pos || F.t > 3.05) { if (!D.pos) at(3.05); if (!this.cvDiveSteer(F, dt)) return; }
      else at(F.t);
      const yaw = Math.atan2(vel.x, vel.z), flat = Math.hypot(vel.x, vel.z);
      let turn = D.yaw === undefined || dt <= 0 ? 0 : Math.atan2(Math.sin(yaw - D.yaw), Math.cos(yaw - D.yaw)) / dt; D.yaw = yaw;
      D.bank = (D.bank || 0) + (THREE.MathUtils.clamp(-turn * .42, -.85, .85) - (D.bank || 0)) * Math.min(1, dt * 7);
      if (flight) {
        // out of the picture he costs nothing: neither drawn nor animated until he is back in view
        const m = this.camera.matrixWorld.elements, dx = pos.x - m[12], dy = pos.y - m[13], dz = pos.z - m[14];
        const seen = -(dx * m[8] + dy * m[9] + dz * m[10]) > -14;
        flight.wyrm.visible = seen;
        if (D.leg === 'leave' && !seen && Math.hypot(dx, dz) > 45) { this.cvEndFlyby(); return; }
        if (seen) flight.mixer.update(dt);
        flight.wyrm.position.copy(pos);
        flight.wyrm.rotation.set(-Math.atan2(vel.y, flat) * .8, yaw, D.bank, 'YXZ');
      }
      if (!D.leg && !F.rush && F.t >= 1.45) { F.rush = true; window.CR_PRO_SFX(this, 'flyby'); }
      if (!D.leg && !F.gust && F.t >= 1.95) {
        F.gust = true;
        const p = this.player.pos;
        sandGust(C.atmos, p.x + D.ex * 3, p.z + D.ez * 3, false);
        this.screenShake = Math.max(this.screenShake || 0, 0.3);
      }
      if (!D.fired && F.t >= 2.1) {                                       // its fire rakes the sand the first imp will climb out of
        D.fired = true;
        const p = this.player.pos, dir = V(D.ex, 0, D.ez), from = V(p.x + D.ex * 7.5, 0, p.z + D.ez * 7.5);
        const fire = this.bfxFire?.(from, dir, 24, 4.6, 3.4, 0.6);
        if (fire) fire.linger = 2.4;
        this.bfxScorch?.(from, dir, 24, 4.6, 0.6);
        this.vfxLight?.(V(p.x + D.ex * 12, 1.5, p.z + D.ez * 12), 16, 0xff7a2a, 1.6, .9, 1.6);
        this.worldReact?.(from, { r: 4.2, force: .7 });
      }
      const sd = C.sun, k = (pos.y + 7) / Math.max(0.2, sd.y), U = C.wing.material.uniforms;
      const near = Math.hypot(pos.x - this.player.pos.x, pos.z - this.player.pos.z);
      const alpha = THREE.MathUtils.smoothstep(F.t, 0.5, 1.4) * (1 - THREE.MathUtils.smoothstep(near, 48, 85));
      C.wing.visible = !!U.uAtlas.value.image && alpha > 0.005;
      U.uA.value = 0.6 * alpha; U.uSoft.value = .03;
      U.uC.value.set(pos.x - k * sd.x, 0, pos.z - k * sd.z);
      U.uYaw.value = yaw;
      U.uSize.value = 12.5 * THREE.MathUtils.clamp(this.camera.aspect / 1.45, 0.68, 1);
      U.uPhase.value = flight && flight.action ? flight.action.time / flight.action.getClip().duration : F.t * PASS.rate * 24 / 22;
    },
    cvEndFlyby() {
      const C = this._cove;
      if (!C) return;
      if (C.flight) { C.flight.mixer.stopAllAction(); C.flight.wyrm.visible = false; }
      C.wing.visible = false;
      C.wing.material.uniforms.uA.value = 0;
      this._cvFlyby = null;
    },
    cvFlybyTick(dt) {
      const F = this._cvFlyby, C = this._cove;
      if (!F || !C || !C.on) return;
      F.t += dt;
      if (F.t >= F.dur) { this.cvEndFlyby(); return; }
      if (F.dive) { this.cvDiveTick(F, dt); return; }
      const t = F.t - 1.35, climb = Math.max(0, t - 0.65);
      if (!F.rush && t >= -0.44) {
        F.rush = true;
        window.CR_PRO_SFX(this, 'flyby');
      }
      if (!F.gust && t >= -0.08) {
        F.gust = true;
        sandGust(C.atmos, F.x + PASS.ahead, F.z + PASS.offshore, false);
      }
      const sd = C.sun, invY = 1 / Math.max(0.2, sd.y);
      const x = F.x + PASS.ahead + 18 * sd.x * invY + PASS.vx * t + 0.7 * t * t;
      const z = F.z + PASS.offshore + 18 * sd.z * invY + PASS.vz * t;
      const h = 11 + 1.35 * climb * climb;
      const yaw = Math.atan2(PASS.vx + 1.4 * t, PASS.vz);
      const flight = C.flight;
      if (flight) {
        flight.mixer.update(dt);
        flight.wyrm.position.set(x, h, z);
        flight.wyrm.rotation.set(-Math.atan2(2.7 * climb, 22), yaw, -0.12 * Math.sin(0.8 * t), 'YXZ');
      }
      const u = C.wing.material.uniforms;
      const alpha = THREE.MathUtils.smoothstep(F.t, 0, 0.75) * (1 - THREE.MathUtils.smoothstep(t, 0.6, 2.4));
      C.wing.visible = !!u.uAtlas.value.image && alpha > 0.005;
      u.uA.value = 0.61 * alpha; u.uSoft.value = .012 + .085 * Math.min(1, Math.abs(t) / 1.5) ** 1.4;
      u.uC.value.set(x - (h + 7) * sd.x * invY, 0, z - (h + 7) * sd.z * invY);
      u.uYaw.value = yaw;
      u.uSize.value = 12.5 * THREE.MathUtils.clamp(this.camera.aspect / 1.45, 0.68, 1);
      u.uPhase.value = flight && flight.action ? flight.action.time / flight.action.getClip().duration : F.t * PASS.rate * 24 / 22;
    },
    cvMotesTick(dt) {
      const C = this._cove, S = this._cvS, p = this.player;
      if (!C || !C.on || !S || !p || !p.pos) return;
      const B = S.beat;
      const targetPt = (S.step === 'tut' && B && B.goalPt && !B.done) ? B.goalPt : (S.step === 'walk' && S.mark ? MEET : null);
      const g = C.guides;
      if (!g) return;
      g.mesh.visible = false;
      if (!targetPt || S.step === 'fight' || S.portalTriggered) return;
      const dx = targetPt[0] - p.pos.x, dz = targetPt[1] - p.pos.z;
      const dist = Math.hypot(dx, dz), span = Math.min(dist - 1.2, 24);
      if (span < 1.5) return;
      g.path.value.set(p.pos.x, p.pos.z, dx / dist, dz / dist);
      g.motion.value.set(performance.now() / 1000, span);
      g.mesh.visible = true;
    },

    // the surf's clock (s into the loop's timeline): the audio clock once the loop plays, so the waves stay on
    // its crashes; before that (or with no sound at all) the page clock on the same schedule
    coveSurfClock(nowT) {
      const C = this._cove, A = this.audio;
      if (!C.surfT0) C.surfT0 = nowT;
      const S = C.surf;
      if (!S && A && A.ctx && A.ctx.state === 'running' && A.loadBuffer && A.ambGain && !C.surfLoading) {
        C.surfLoading = true;
        A.loadBuffer('amb_surf', SURF.url).then((buf) => {
          if (!buf || !C.on || C.surf) { C.surfLoading = false; return; }
          const ctx = A.ctx, at = ctx.currentTime + 0.05;
          const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
          const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1.15, at, 1.0);
          src.connect(g); g.connect(A.ambGain);
          // start where the page clock already is, so the waves don't jump when the sound comes in
          const off = (((nowT - C.surfT0) / 1000) % SURF.len + SURF.len) % SURF.len;
          src.start(at, off);
          C.surf = { src, g, t0: at - off };
          C.surfLoading = false;
        });
      }
      // the town's murmur doesn't belong on an empty beach
      if (A && A.amb && A.amb.gain && A.ctx && !A.amb._coveHush) { A.amb.gain.gain.setTargetAtTime(0, A.ctx.currentTime, 0.8); A.amb._coveHush = true; }
      if (S && A.ctx) return A.ctx.currentTime - S.t0;
      return (nowT - C.surfT0) / 1000;
    },
    coveSurfStop() {
      const C = this._cove, A = this.audio;
      if (C && C.surf && A && A.ctx) {
        const { src, g } = C.surf; g.gain.setTargetAtTime(0, A.ctx.currentTime, 0.6);
        setTimeout(() => { try { src.stop(); } catch (e) { /* already stopped */ } }, 3000);
      }
      if (C) { C.surf = null; C.surfT0 = 0; }
      if (A && A.amb && A.amb._coveHush && A.amb.gain && A.ctx) { A.amb.gain.gain.setTargetAtTime(1, A.ctx.currentTime, 1.2); A.amb._coveHush = false; }
    },
  });

  // ---------------------------------------------------------------------------------------------
  // the cove's rules while the hero is in it
  // ---------------------------------------------------------------------------------------------
  const orig = {};
  orig.useSkill = GP.useSkill;
  orig.skipCutscene = GP.skipCutscene;
  orig.applyDayNight = GP.applyDayNight;
  orig.renderFrame = GP.renderFrame;
  ['terrainVisualHeight', 'resolveObstacleCollisions', 'updatePropStreaming', 'currentMMOZone', 'onZoneEntered', 'climateTick', 'updateFoliage', 'animate', 'finishPrologue', 'opHuntHere', 'startPrologue', 'getTrackedObjective', 'getQuestObjective', 'dirMovePlay', 'usePotion', 'getMobileObjectiveTarget', 'prologueWave', 'releaseDeferredLoads', 'cameraCollisionT', 'timeOfDay', 'trackReward'].forEach((k) => { orig[k] = GP[k]; });
  let game = null;                                   // the one game (the world-gen hooks need it)
  const coveOn = () => !!(game && game._cove && game._cove.on);
  const hAt = (x, z) => game._cove.T.at(...g2b(x, z));

  if (window.ChronoWorld && ChronoWorld.WorldGen) {
    const WG = ChronoWorld.WorldGen.prototype;
    const o = { terrainHeight: WG.terrainHeight, blockedAt: WG.blockedAt, waterDepth: WG.waterDepth, zoneAt: WG.zoneAt, campsNear: WG.campsNear };
    WG.terrainHeight = function (x, z) { return coveOn() && x > COVE_X - 400 ? hAt(x, z) : o.terrainHeight.apply(this, arguments); };
    WG.waterDepth = function (x, z) { if (coveOn() && x > COVE_X - 400) return Math.max(0, -hAt(x, z)); return o.waterDepth ? o.waterDepth.apply(this, arguments) : 0; };
    WG.blockedAt = function (x, z) {
      if (coveOn() && x > COVE_X - 400) {
        const h = hAt(x, z); if (h < -1.1) return true;               // wade, never swim
        const e = 1.0, s = Math.max(Math.abs(hAt(x + e, z) - hAt(x - e, z)), Math.abs(hAt(x, z + e) - hAt(x, z - e))) / (2 * e);
        return s > 1.15;                                             // cliffs
      }
      return o.blockedAt.apply(this, arguments);
    };
    if (o.campsNear) WG.campsNear = function (x) { if (coveOn() && x > COVE_X - 400) return []; return o.campsNear.apply(this, arguments); };
  }

  Object.assign(GP, {
    terrainVisualHeight(x, z) {
      if (this._cove && this._cove.on && x > COVE_X - 400) return this._cove.T.at(...g2b(x, z));
      return orig.terrainVisualHeight.apply(this, arguments);
    },
    resolveObstacleCollisions(pos, entityRadius) {
      const r = orig.resolveObstacleCollisions.apply(this, arguments);
      const C = this._cove;
      if (C && C.on && pos.x > COVE_X - 400) {
        const er = entityRadius == null ? 0.55 : entityRadius;
        for (const [cx, cz, cr] of C.blockers) {
          const dx = pos.x - cx, dz = pos.z - cz, m = cr + er, d2 = dx * dx + dz * dz;
          if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; pos.x = cx + dx / d * m; pos.z = cz + dz / d * m; }
        }
      }
      return r;
    },
    currentMMOZone() {
      const z = orig.currentMMOZone.apply(this, arguments);
      if (!this.inCove()) return z;
      const base = (window.MMO && MMO.ZONES || []).find((q) => q.id === 'meadows') || z;
      if (!this._cvZone || this._cvZone._base !== base) this._cvZone = Object.assign(Object.create(base), { name: 'Shipwreck Cove', icon: '⚓', _base: base, _cove: true });
      return this._cvZone;
    },
    onZoneEntered(zone, inTown) {
      if (this.inCove()) {
        const t = document.getElementById('hud-zone-title'); if (t) t.textContent = '⚓ SHIPWRECK COVE';
        const l = document.getElementById('hud-zone-level'); if (l) l.textContent = 'Prologue';
        return undefined;
      }
      return orig.onZoneEntered ? orig.onZoneEntered.apply(this, arguments) : undefined;
    },
    // no world quests on the beach (Warden Elric is a world away): the cove's own story is the objective
    getTrackedObjective() {
      if (this.inCove()) return null;
      return orig.getTrackedObjective ? orig.getTrackedObjective.apply(this, arguments) : null;
    },
    // the models held back at start-up: on the beach only what is seen there loads now (heroes for party
    // members, Lyra's ranger, weapons); the town's NPCs and monsters stay queued and the game's own safety net
    // releases them as soon as the hero is off the beach, whichever way (they hitched the fights 0.3-0.9 s)
    releaseDeferredLoads(immediate) {
      const q = this._deferredLoads;
      if (!this.inCove() || !q || !orig.releaseDeferredLoads) return orig.releaseDeferredLoads ? orig.releaseDeferredLoads.apply(this, arguments) : undefined;
      // Solo needs just the selected hero before the first gameplay event.
      const need = window.CR_OFFLINE ? /weapons\/|npcs\/npc_ranger/ : /heroes\/|weapons\/|npcs\/npc_ranger/;
      // The safety check runs each frame. Once only town assets remain,
      // avoid building two new arrays for every frame of the fight.
      if (q === this._cvTownLoads && q.length === this._cvTownLoadCount) return;
      const now = [], later = [];
      for (const a of q) {
        const url = String(a[0]);
        (need.test(url) || url.includes('heroes/hero_' + this.player?.classId + '.glb') ? now : later).push(a);
      }
      this._cvTownLoads = now.length ? later : q;
      this._cvTownLoadCount = later.length;
      if (!now.length) return;
      this._deferredLoads = now;
      const r = orig.releaseDeferredLoads.call(this, immediate);
      this._deferredLoads = later.length ? later : null;
      return r;
    },

    // three.js destroys a compiled shader once nothing uses it, so every hit effect that is made and thrown
    // away compiled its shader again on the next hit (4-80 ms each, all through the fights). In the cove
    // each shader gets one extra use while the cove is up, so it is compiled once at most; released on leaving
    cvPinPrograms() {
      const r = this.renderer, P = r && r.info && r.info.programs; if (!P) return;
      const pin = this._cvPin || (this._cvPin = new Set());
      for (let i = 0; i < P.length; i++) { const g = P[i]; if (g && !pin.has(g)) { pin.add(g); g.usedTimes++; } }
    },
    cvUnpinPrograms() {
      const pin = this._cvPin; this._cvPin = null; if (!pin) return;
      const r = this.renderer, P = r && r.info && r.info.programs;
      pin.forEach((g) => {
        try {
          if (--g.usedTimes > 0 || !P) return;
          const i = P.indexOf(g); if (i < 0) return;
          P[i] = P[P.length - 1]; P.pop(); g.destroy();          // as three's own release does
        } catch (e) { /* left to three */ }
      });
    },

    // ---- the rehearsal: behind the cove's loading screen, everything the prologue will show is put in front
    // of the camera for a few frames, so every shader is compiled and every texture uploaded before the
    // player sees a single frame (the cove's sky lighting and fog make its shaders different from the world's,
    // so nothing warmed earlier carries over). Silent, harmless (huge health, no damage, nothing kept)
    cvRehearse() {
      const p = this.player, cam = this.camera; if (!p || !cam) return Promise.resolve();
      const A = this.audio, muted0 = A ? A.muted : false; if (A) A.muted = true;
      const T0 = performance.now(), made = [], drops0 = (this.lootDrops || []).length;
      const orbs0 = new Set((this._soc && this._soc.orbs) || []);          // ground loot already there (none, normally)
      const st0 = { hp: p.hp, syn: p.synergy, yaw: p.yaw, x: p.pos.x, z: p.pos.z, cds: Object.assign({}, p.cooldowns || {}), pot: p.potions, shards: p.shards, gold: p.gold, xp: p.xp };
      const fwd = V(-Math.sin(this.cameraYaw || 0), 0, -Math.cos(this.cameraYaw || 0));      // the camera looks along -yaw
      const at = (d, side) => V(p.pos.x + fwd.x * d - fwd.z * side, 0, p.pos.z + fwd.z * d + fwd.x * side);
      const safe = (f) => { try { return f(); } catch (e) { return null; } };
      const raf = () => new Promise((r) => { let done = false; const to = setTimeout(() => { done = true; r(); }, 120); requestAnimationFrame(() => { if (!done) { clearTimeout(to); r(); } }); });
      const frames = async (n) => { for (let i = 0; i < n; i++) await raf(); };
      const r = this.renderer;
      let wy;
      return (async () => {
        // the monsters: each kind the prologue uses (the Brood Mother is an elite whelp), and Ignaroth
        const kinds = [['inferno_imp', 'Ember Imp', 0], ['lava_whelp', 'Ember Whelp', 0], ['lava_whelp', '★ Brood Mother', 1], ['ember_drake', 'Ember Drake', 0], ['ember_wyrm', 'Ignaroth', 0]];
        kinds.forEach(([type, name, elite], i) => {
          const q = at(7 + (i % 2) * 3, (i - 2) * 3);
          const m = safe(() => this.createWorldMob('cvwarm_' + i + '_' + Date.now().toString(36), { type, name, level: 1, elite: !!elite }, q.x, q.z, null));
          if (!m) return;
          m.maxHp = m.hp = 1e9; m.dmg = 0; m.speed = 0; m.aggroTimer = 0; m.isAdd = true; m._prologue = true; m._scripted = true; m._cvWarm = true;
          made.push(m);
        });
        await frames(3);                                                // models swapped in (they were preloaded)
        // what happens to them: hits, damage numbers, the hero's own moves and skills
        const tgt = made[0];
        if (tgt) {
          p.yaw = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z);
          safe(() => this.applyDamageToMonster(tgt, 1, true, p));
          safe(() => this.applyDamageToMonster(tgt, 1, false, p));
        }
        [1, 2].forEach((k) => safe(() => { if (p.cooldowns) p.cooldowns[k] = 0; this.useSkill(k); }));   // (3 and 4 unlock later)
        ['mv_lunge', 'mv_rise', 'mv_break'].forEach((id) => safe(() => this.dirMovePlay && this.dirMovePlay(id, p, false)));
        safe(() => this.dodgeRoll && this.dodgeRoll());
        // the effects of the story: the breach, loot beams, the level-up ring, Ignaroth's sky strike, breath and Lyra's dome
        const P = at(6, 0);
        safe(() => this.spawnVFXFlipbook && this.spawnVFXFlipbook('vortex', P, 5, 0.8, 0x9a6bff));
        safe(() => this.spawnVFXFlipbook && this.spawnVFXFlipbook('eldenring', P, 4.5, 0.7, 0xf3c86b));
        safe(() => this.vfxPillar && this.vfxPillar(P.clone(), 10, 1.2, 0x4aa8ff, 0xffffff, 0));
        safe(() => this.spawnFloatingText && this.spawnFloatingText(P.clone().add(V(0, 1, 0)), 'LEVEL UP!', '#ffe599', 24));
        safe(() => this.triggerSkyRiftStrike && this.triggerSkyRiftStrike(1.0));
        // the small hit effects and the Brood Mother's / Ignaroth's ground warnings
        const Q = at(4, 0).setY(0.6);
        safe(() => this.vfxFlash && this.vfxFlash(Q.clone(), 2, 0xffb347, 0xffffff));
        safe(() => this.vfxArc && this.vfxArc(Q.clone(), p.yaw || 0, 2.5, 0xffb347, 0xffffff));
        safe(() => this.vfxRune && this.vfxRune(Q.clone(), 2, 0x9a6bff, 0xffffff));
        safe(() => this.vfxGroundRing && this.vfxGroundRing(Q.clone(), 0.5, 3, 0xff6a2a, 0xffffff));
        safe(() => this.vfxShock && this.vfxShock(Q.clone(), 4, 2, 0xff6a2a, 0xffffff));
        safe(() => this.vfxSparks && this.vfxSparks(Q.clone(), 12, { cols: [0xffffff, 0xff6a2a] }));
        safe(() => this.vfxLight && this.vfxLight(Q.clone(), 6, 0xff6a2a, 2));
        ['circle', 'donut', 'cone', 'line', 'rays'].forEach((sh) => { const T = at(6, 0); safe(() => this.spawnBossTelegraph && this.spawnBossTelegraph(sh, { x: T.x, z: T.z, radius: 3, inner: 1, arc: 1.2, width: 2, length: 5, yaw: 0 }, 0.6, 0xff3b5c)); });
        // real loot drops (gold, and one of each rarity: the gem, the relic and their light pillars)
        [null, 'uncommon', 'rare', 'epic', 'legendary'].forEach((rar, i) => safe(() => {
          if (!this.spawnItemDrop) return;
          const it = rar ? this.generateItem({ ilvl: 1, rarity: rar, slot: 'weapon', cls: p.classId }) : null;
          this.spawnItemDrop(at(5, (i - 2) * 1.5), it, rar ? 0 : 5, null, { out: 0, up: 0, noAutoMagnet: true });
        }));
        // arrows and fire bolts in flight (visual only)
        safe(() => this.spawnProjectile && this.spawnProjectile(at(1, 0).setY(1.2), fwd.clone(), 18, 0, 0xffd56b, true, true));
        safe(() => this.spawnProjectile && this.spawnProjectile(at(8, 0).setY(1.2), fwd.clone().negate(), 14, 0, 0xff5522, false, true));
        wy = made.find((m) => m.typeKey === 'ember_wyrm' || m.type === 'ember_wyrm') || made[made.length - 1];
        safe(() => this.storySetDome && this.storySetDome(true, 0.5));
        safe(() => wy && this.storyStartWyrmBreath && this.storyStartWyrmBreath(wy, p));
        safe(() => wy && this.epicBarrier && this.epicBarrier(wy, true));          // Ignaroth's arena wall
        // Stop once the shader and texture counts have settled.
        let n0 = -1;
        for (let i = 0; i < 24; i++) {
          this.cvPinPrograms(); await frames(2); this.cvPinPrograms();
          const n = ((r.info.programs || []).length) * 1000 + r.info.memory.textures;
          if (n === n0 && i >= 4 && !this._superWarmQ) break;
          n0 = n;
          if (performance.now() - T0 > 4000) break;
        }
      })().finally(async () => {
        // Restore the player and remove rehearsal objects even if compilation failed.
        safe(() => this.storyStopWyrmBreath && this.storyStopWyrmBreath());
        safe(() => this.storySetDome && this.storySetDome(false, 0));
        safe(() => wy && this.epicBarrier && this.epicBarrier(wy, false));
        // every drop the rehearsal made goes, whichever way it was made (the drop functions are wrapped by
        // several modules and not all of them return the orb: they were left on the sand to be picked up)
        safe(() => { const S = this._soc; if (!S) return; S.orbs.filter((o) => !orbs0.has(o)).forEach((o) => { S.orbs.splice(S.orbs.indexOf(o), 1); safe(() => this.disposeLootOrb(o)); }); });
        made.forEach((m) => safe(() => { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); }));
        safe(() => {
          const L = this.lootDrops || [];
          L.splice(drops0).forEach((d) => { if (d.group) { this.scene.remove(d.group); d.group.traverse((o) => { if (o.userData && o.userData.ownsGPU) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } }); } });
        });
        Object.assign(p, { hp: st0.hp, synergy: st0.syn, yaw: st0.yaw, potions: st0.pot, shards: st0.shards, gold: st0.gold, xp: st0.xp });
        p.pos.x = st0.x; p.pos.z = st0.z; p.vel && p.vel.set(0, 0, 0);
        if (p.cooldowns) Object.keys(p.cooldowns).forEach((k) => { p.cooldowns[k] = st0.cds[k] || 0; });
        this._roll = null; p.dodgeTimer = 0;
        await frames(2);
        window.CR_COVE_WARM = { ms: Math.round(performance.now() - T0), mobs: made.length, programs: (r.info.programs || []).length };
      }).catch(err => console.warn('[cove] rehearsal', err))
        .finally(() => { if (A) A.muted = muted0; });
    },

    // the rift wave by Lyra in the cove: Ignaroth's brood pouring through (not meadow critters)
    prologueWave(list, hpMul) {
      if (!this.inCove() || !this._op) return orig.prologueWave.apply(this, arguments);
      const map = { meadow_slime: ['inferno_imp', 'Ember Imp'], field_rat: ['lava_whelp', 'Ember Whelp'], cluckbeast: ['ember_drake', 'Ember Drake'] };
      const O = this._op, n0 = O.mobs.length;
      const r = orig.prologueWave.call(this, list.map(([t, l]) => [(map[t] || [t])[0], l]), hpMul);
      O.mobs.slice(n0).forEach((m) => { const e = Object.values(map).find((x) => x[0] === m.typeKey); if (e) { m.name = e[1]; if (this.drawMobNameplate && m.nameplateSprite) this.drawMobNameplate(m); } });
      return r;
    },
    // the guide arrow on the beach: the tutorial's next monster, otherwise Lyra's light
    getMobileObjectiveTarget() {
      if (!this.inCove()) return orig.getMobileObjectiveTarget ? orig.getMobileObjectiveTarget.apply(this, arguments) : null;
      const S = this._cvS, B = S && S.beat;
      if (S?.portalPos) return {x:S.portalPos.x, z:S.portalPos.z, label:'Rift Gate', action:'explore'};
      const m = B && B.mobs && B.mobs.find((x) => !x.dead && x.hp > 0);
      if (m) return { x: m.pos.x, z: m.pos.z, label: m.name || 'Enemy', action: 'combat' };
      if (S && S.step === 'tut' && B && B.goalPt && !B.done) return { x: B.goalPt[0], z: B.goalPt[1], label: B.n === 2 ? 'The rowboat' : 'The marker', action: 'npc' };
      if (S && S.step === 'walk') return { x: MEET[0], z: MEET[1], label: "Lyra's light", action: 'npc' };
      return null;
    },
    getQuestObjective() {
      if (this.inCove()) return null;
      return orig.getQuestObjective ? orig.getQuestObjective.apply(this, arguments) : null;
    },
    // level rewards earned on the beach (the brood and Ignaroth level a new hero twice) wait for Ashenvale: their
    // cards opened over the dragon fight and the Super Spell prompt
    trackReward(L) {
      if (this.inCove()) { (this._cvRewards = this._cvRewards || []).push(L); return undefined; }
      return orig.trackReward ? orig.trackReward.apply(this, arguments) : undefined;
    },
    cvFlushRewards() {
      const q = this._cvRewards; this._cvRewards = null; if (!q || !orig.trackReward) return;
      q.forEach((L, i) => setTimeout(() => { try { orig.trackReward.call(this, L); } catch (e) { /* bag full */ } }, i * 2600));
    },

    // the beach is always its golden-hour morning (its sky is a photo of one): the world's clock otherwise
    // dimmed it to dusk or night depending on when the player started
    // This wrapper sits outside the world tier and front-end lighting overrides.
    applyDayNight(dt) {
      if (!this.inCove()) return orig.applyDayNight.call(this, dt);
    },
    renderFrame() {
      // The opaque entry screen is already painted. Don't compile or draw the town for a beach start.
      // During the two paint frames between the web picker closing and
      // world entry, _cvPending isn't known yet. Drawing here compiles
      // the entire Bastion in a single task behind the opaque veil.
      if (this._lvEntering || this._cvPending) return;
      if (this._lvOffscreen && this._lv) return;
      if (this.waitForWorldArt?.()) return;
      const wake = this.player?._cvWake;
      if (!wake?.chest || !wake.t0 || wake.up || wake.stir) return orig.renderFrame.apply(this, arguments);
      // Render-only breath on the held pose. Never accumulate bone transforms
      // or feed the offset into the mixer, weapon attachments or networking.
      const q = wake.chest.quaternion;
      wake.rest.copy(q);
      const inhale = Math.sin(wake.t * 2.45) * .022;
      wake.chest.rotateX(inhale);
      try { return orig.renderFrame.apply(this, arguments); }
      finally { q.copy(wake.rest); }
    },
    timeOfDay() {
      if (this.inCove()) return 0.33;
      return orig.timeOfDay ? orig.timeOfDay.apply(this, arguments) : 0.33;
    },
    climateTick(dt) {
      if (this.inCove()) { this._climateSlow = 0; this._climateWeak = 0; this._climateVuln = 0; if (this._climate) this._climate.zone = null; return undefined; }
      return orig.climateTick ? orig.climateTick.apply(this, arguments) : undefined;
    },
    updateFoliage(dt) {
      if (this.inCove()) return undefined; // no meadow grass on the beach
      return orig.updateFoliage ? orig.updateFoliage.apply(this, arguments) : undefined;
    },
    updatePropStreaming(force) {
      if (this.inCove()) return undefined; // retain the initial town cache for the portal crossing
      return orig.updatePropStreaming ? orig.updatePropStreaming.apply(this, arguments) : undefined;
    },
    animate() {
      game = this;
      if (this._mendOwner) this.tickPotionMend();
      const C = this._cove;
      // never stranded at the cove's coordinates without the cove (a resumed position, a reload mid-opening)
      const pl = this.player;
      if (pl && pl.pos.x > COVE_X - 400 && !(C && C.on) && !this._cvStarted) { pl.pos.set(0, 0, 6.5); pl.vy = 0; }
      if (C && C.on) {
        const nowT = performance.now();
        const elapsed = this._cvTickT ? (nowT - this._cvTickT) / 1000 : 0.016;
        const rdt = Math.min(0.05, elapsed);
        this._cvTickT = nowT;
        C.sea.material.uniforms.uTime.value = nowT / 1000;
        surfEvents(this.coveSurfClock(nowT), C.sea.material.uniforms.uEv.value);
        if (this.camera) C.skyMesh.position.copy(this.camera.position);
        // keep the world hidden (systems that re-show their meshes) and the cove's lighting in place
        for (let i = 0; i < C.hidden.length; i++) if (C.hidden[i].visible) C.hidden[i].visible = false;
        if (this.scene.background) this.scene.background = null;
        if (C.env && this.scene.environment !== C.env) this.scene.environment = C.env;
        if (this.riftVfxTick) this.riftVfxTick(rdt);
        if (this._cvHeroHide && pl && pl.meshRoot) pl.meshRoot.visible = false;
        this.cvSkyRiftTick(rdt);
        this.cvMoodTick(rdt);
        this.cvRevealTick(rdt);
        this.cvFlybyTick(Math.min(0.2, elapsed));
        this.cvMotesTick(rdt);
        if (C.gulls?.visible && this._cvS) flyGulls(C.gulls, C.flightTime += rdt);
        tickAtmos(C.atmos, this, rdt);
        tickGrass(C.grass, this.camera, rdt, C.atmos);
        this.cvWakeTick(rdt);
        this.cvStory();
      }
      // Once the encounter is finished, upgrade one hidden town rig per
      // frame. Late downloads still drain normally after the crossing.
      if (C?.townQueue?.length && (!C.on || C.streamingTown)) {
        const npc = C.townQueue.shift();
        if (this.townNPCs.includes(npc) && this.modelCache[npc.modelKey])
          this.upgradeEntityToGLB(npc, npc.modelKey, 1.05);
      }
      return orig.animate.apply(this, arguments);
    },
  });

  // ---------------------------------------------------------------------------------------------
  // the story
  // ---------------------------------------------------------------------------------------------
  Object.assign(GP, {
    // the opening fight starts in the cove: wake up on the sand, walk to Lyra's signal, then the fight
    startPrologue() {
      game = this;
      const asLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (!window.CR_COVE || asLyra || this._cvStarted) return orig.startPrologue.apply(this, arguments);
      this._cvStarted = true;
      // Apply the beach layout while the picker still covers the HUD.
      // Otherwise the browser paints all the town panels for a single frame.
      if (!document.body.classList.contains('touch-ui')) {
        UI().hints?.([{ k:'b', html:walkHint() }]);
        frameCove('prepare');
      }
      let built = null;
      const models = () => {
        const T = (window.MMO && MMO.MOB_TYPES) || {};
        const Z = (window.MMO && MMO.ZONES || []).find((z) => z.worldBoss && z.worldBoss.type === 'ember_wyrm');
        const extra = Z && Z.worldBoss && Z.worldBoss.model ? [Z.worldBoss.model] : [];
        const keys = [...new Set([...['inferno_imp', 'lava_whelp', 'ember_drake'].map((t) => T[t] && T[t].model), ...extra].filter((k) => k && !(this.modelCache && this.modelCache[k])))];
        if (!this.ensureMobModel || !keys.length) return Promise.resolve();
        // Later enemies can keep streaming through the wake-up and first walk.
        return Promise.race([Promise.all(keys.map((k) => new Promise((res) => { try { this.ensureMobModel(k, res); } catch (e) { res(); } }))), new Promise((r) => setTimeout(r, 1500))]);
      };
      // the hero's own model (and weapons): until it arrives the player is a stand-in, never shown
      const heroReady = () => new Promise((res) => {
        const t0 = performance.now(), mc = () => this.modelCache || {};
        const ok = () => {
          const p = this.player; if (!p || !p.glbNode || p.modelKey !== 'hero_' + p.classId) return false;
          return !(p.weaponId && !mc()['weapon_' + p.weaponId]) && !(p.offhandId && !mc()['weapon_' + p.offhandId]);
        };
        const tick = () => {
          if (ok() || performance.now() - t0 > 22000) {
            if (ok()) { try { this.attachWeaponsToEntity(this.player); } catch (e) { /* weapons stay as they are */ } }
            this._cvHeroHide = false; if (this.player && this.player.meshRoot) this.player.meshRoot.visible = true;
            res();
          } else setTimeout(tick, 120);
        };
        this._cvHeroHide = true; tick();
      });
      // Start the download now, even if another loading screen is still warming the world.
      const beach = this.coveBuild();
      try { if (this.crPreloadWyrm) this.crPreloadWyrm(); } catch (e) { /* fetched at the tear instead */ }   // Ignaroth downloads during the tutorial
      const assets = Promise.all([beach, models(), heroReady()]);
      // The beach is entered only while the veil still covers it, and the hero wakes only once the
      // rehearsal is done and the veil is gone. A veil that gives up first (25 s cap) or a pack that
      // fails sends the hero to the old opening right away instead of a late, unveiled beach.
      const args = arguments;
      let prepared = false, veilDone = !this.loadVeil, gaveUp = false, fellBack = false;
      const fallback = () => {
        if (fellBack || built || (this._cove && this._cove.on)) return;
        fellBack = true;
        this._cvPending = this._cvStarted = false; window.CR_COVE = false;
        frameCove(null);
        orig.startPrologue.apply(this, args);
      };
      const wake = () => { if (prepared && veilDone && built && this.inCove() && !this._cvS) this.cvWake(); };
      const ready = async () => {
        try {
          const [C] = await assets;
          if (!C || gaveUp || !this._cvStarted || !window.CR_COVE) return;
          this.coveEnter(WAKE_B[0], WAKE_B[1]);
          built = C;
          await this.coveWarmDynamic();
        } catch (e) {
          console.warn('[cove] could not open the beach', e);
        } finally {
          this._cvPending = false;
          if (!built) fallback();
        }
        if (!this.inCove()) return;
        // Keep the full combat simulation available only as a profiling option.
        if (Q.get('rehearse') === '1' && this._lv && !veilDone && this._lvInfo && !this._lvInfo.closing && document.querySelector('#cr-lveil.on')) {
          this._cvRehearsal = this.cvRehearse();
          try { await this._cvRehearsal; } finally { this._cvRehearsal = null; }
        }
        if (!this.inCove()) return;
        this.cvFaceAhead(); this.cvLieDown();
        // First paint the gameplay HUD with its keycaps and type while the
        // opaque loading veil is still up. Never cover the waking shot.
        if (this._lv && !veilDone && !document.body.classList.contains('touch-ui')) {
          const u = UI();
          if (document.body.dataset.coveShot !== 'prepare') {
            u.hints?.([{ k:'b', html:walkHint() }]);
            frameCove('prepare');
          }
          this.warmDamageDigits?.();
          try { window.CR_SMOOTH?.warmHud?.(1300); } catch (e) { console.warn('[cove] hud warm-up', e); }
          u.banner?.(footing, 'Walk to the glowing marker', .1, 'pop');
        }
        prepared = true;
        wake();
      };
      if (this.loadVeil) {
        const endColdOpen=this.cineColdOpen?.();
        Promise.resolve(this.loadVeil('Shipwreck Cove', 'The tide brought you here…', null, { until: ready, untilCap: 25000, cap: 6000, min: 600 }))
          .finally(() => endColdOpen?.())
          .then(() => { veilDone = true; if (!built) { gaveUp = true; fallback(); } else setTimeout(wake, 300); });
      } else ready();
      // last resort if nothing above settles
      setTimeout(fallback, 26000);
      return undefined;
    },

    // down the beach, toward the first marker; the camera a little low: the beach ahead and Lyra's light at its end in view
    cvFaceAhead() {
      const p = this.player; if (!p) return;
      p.yaw = Math.atan2(STATION[1][0] - p.pos.x, STATION[1][1] - p.pos.z);
      this.cameraYaw = p.yaw + Math.PI; this.cameraPitch = SEA_LOW ? 0.5 : 0.41;   // low enough to see where you are
    },

    cvWake() {
      const p = this.player; if (!p) return;
      const [mx, mz] = MEET;
      if (!p._cvWake) this.cvFaceAhead();
      this._cvS = { step: 'wake', t: 0 };
      const u = UI();
      if (document.body.dataset.coveShot === 'prepare') u.hideBanner?.();
      if (u.hints) u.hints([]);
      frameCove('wake');
      if (!document.body.dataset.coveShot) setTimeout(() => {
        if (this._cvS === S && S.step === 'wake' && u.caption) u.caption('PROLOGUE', 'Washed Ashore', 3.4, 'A dragon\'s storm, a wreck, and no memory of either…');
      }, 900);
      // the marker where Lyra waits (Dimensional Signal Spire powered by BlenderKit runes & shards)
      // logical y 0 like the hero: the shared terrain shader lifts it onto the sand (a real height here lifted it twice)
      let g = this.createLyraBeacon ? this.createLyraBeacon(V(mx, 0, mz)) : null;
      if (!g) {
        g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.4, 40), new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; g.add(ring);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        beam.position.y = 7; g.add(beam);
        g.position.set(mx, 0.05, mz);
        this._cove.G.add(g);
      } else {
        g.userData.isRiftBeacon = true;
      }
      this._cvS.mark = g;
      const S = this._cvS;
      g.visible = false;
      const vfxShot = Q.get('vfxshot');
      if (vfxShot && window.crVfxPreview) {
        setTimeout(() => { if (this._cvS === S && this.inCove()) window.crVfxPreview(vfxShot); }, 700);
      }
      if (this.saveTut) this.saveTut({ state: 'done', step: 5 });
      // Let Lyra's opening notes accompany the wake-up, after the loading veil.
      this._coveMusicMode = 'prologue_intro';
      this.audio?.requestMusic?.('lyra');
      const begin = () => {
        if (this._cvS !== S) return;
        this.cvBeat(LESSONS[0]);
      };
      const call = () => { if (this._cvS === S) lyraV('cove_lyra_wake', "Hey! You there, on the sand! You survived the dragon's storm? Get up, follow my light!", 5); };
      // already lying in the surf (posed behind the loading screen): Lyra's call wakes them, they rise on "get up"
      if (p._cvWake || this.cvLieDown()) {
        const W = p._cvWake;
        if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(true);
        W.t0 = performance.now(); W.then = begin; W.riseAt = 3.15;           // up as the dragon has passed; Lyra is still calling
        const yaw = this.cameraYaw - 0.13;                                    // from the sun's side of the wreck
        // He may still be on his way to a slow computer: wait a second for him at most. Without him the shadow,
        // the roar and the fire still come.
        const dive = () => {
          if (p._cvWake !== W || this._cvS !== S || W.up) return;
          const late = (performance.now() - W.t0) / 1000 - 0.5;
          this.cvPrepareFlyby();
          if (!this._cove.flight && late < 1) { setTimeout(dive, 100); return; }
          if (!W.stir) W.riseAt += Math.max(0, late);
          this.cvSpawnDive({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
        };
        setTimeout(dive, 500);
        setTimeout(call, 450);
        // A single reveal, with the chapter and spoken line readable from the start.
        const reveal = document.body.dataset.coveShot
          ? [[0, 1.05, 930, 0], [1050, null]]
          : [[180, 0.28, 420, 1], [920, 0.12, 240], [1340, 0.64, 690, 0.6], [2400, 1.05, 850, 0], [3600, null]];
        reveal
          .forEach(([t, o, ms, hz]) => setTimeout(() => {
            if (p._cvWake === W && !W.eyesUp) eyes(o, ms, hz);
          }, t));
      } else { eyes(null); setTimeout(() => { call(); begin(); }, 450); }
    },

    // The beach uses the player's mixer, not the Chronicles cutscene
    // player. A skip may hasten the rise but must never release combat early.
    skipCutscene() {
      const wake = this.player?._cvWake;
      if (!wake) return orig.skipCutscene.apply(this, arguments);
      wake.hurry = true;
    },
    // Guard the outermost skill entry before hit effects, costs or buffering.
    useSkill(slot, isRemoteOrAI, actor) {
      if (this.player?._cvWake && (!actor || actor === this.player)) return;
      return orig.useSkill.apply(this, arguments);
    },
    cvClearWakeInput() {
      this.mouseDownLeft = this._touchAttack = this.isOrbitDragging = false;
      if (this._combat) this._combat.buffer = null;
      if (this._blocking) this.endBlock();
    },

    // washed ashore: posed behind the loading screen, the hero lies sprawled on the sand where the tide left them
    // (the last frame of the fall, held: limp arms, the weapon flat in the sand). When Lyra calls they stir, drawing
    // in to the start of the get-up clip, then rise on "get up" (sooner, if the player pushes to move). Nothing
    // else moves the hero meanwhile; the gold ring under them waits until they stand.
    cvLieDown() {
      const p = this.player, a = p && p.actions && p.actions.LayToIdle, d = p && p.actions && p.actions.Death01;
      if (!a || !p.mixer || p.dead) return false;
      this.cvClearWakeInput();
      window.CR_SIG?.release?.(p);                                      // she may have been standing at ease behind the loading screen
      p.mixer.stopAllAction();
      const first = d || a;
      cvHold(first, d ? d.getClip().duration - 0.01 : 0.02);
      p.activeAction = first; p.animState = d ? 'Death01' : 'LayToIdle';
      p.mixer.update(0);
      const rings = (p.meshRoot ? p.meshRoot.children : []).filter((o) => o.geometry && o.geometry.type === 'RingGeometry' && o.visible);
      rings.forEach((o) => { o.visible = false; });
      this.cutsceneActive = true;
      this._cvZoom0 = this.cameraZoom; this.cameraZoom = Math.min(this.cameraZoom || 12, 7);   // close on the hero; draws back as they rise
      eyes(0);
      p._cvWake = { a, d, rings, t: 0, t0: 0, up: false, stir: !d, then: null, riseAt: 3.6 };
      if (!document.body.classList.contains('touch-ui') && !(reducedMotion && reducedMotion.matches)) {
        p._cvWake.chest = p.glbNode?.getObjectByName('spine_03');
        p._cvWake.rest = new THREE.Quaternion();
        this._cvShot = { yaw: this.cameraYaw, pitch: this.cameraPitch, target: V(0, 0, 0) };
        this.cvFrameWake(p._cvWake);
      }
      return true;
    },
    // Keep the hero on the right third against the wreck, then match the normal orbit
    // by the end of the get-up animation. No input lock or timer beyond the animation.
    cvFrameWake(W) {
      const shot = this._cvShot;
      if (!shot) return;
      const p = this.player.pos, ease = THREE.MathUtils.smoothstep;
      const rise = W.up ? W.a.time / W.a.getClip().duration : 0;
      const k = ease(rise, 0.04, 0.94);
      // Hold the shoreline until the first push off the sand. Tilt up
      // ahead of the orbit so the face stays framed as the hero stands.
      const lift = ease(rise, 0, .72);
      const drift = ease(W.t, 0, W.riseAt + 1);
      const yaw = this.cameraYaw = shot.yaw - (1.23 - 0.29 * drift) * (1 - k);
      this.cameraPitch = shot.pitch * lift + (0.178 - 0.024 * drift) * (1 - lift);
      this.cameraZoom = (4.95 - 0.82 * drift) * (1 - k) + k * Math.min(12, this._cvZoom0 || 12);
      const offset = -this.cameraZoom * 0.17 * Math.min(1, this.camera.aspect / 1.5);
      const ground = this.terrainVisualHeight(p.x, p.z);
      this._camLookTarget = shot.target.set(p.x + Math.cos(yaw) * offset, ground + 0.56 + 0.77 * lift, p.z - Math.sin(yaw) * offset);
      this._camLookBlend = 1 - k;
    },
    cvReleaseShot() {
      const shot = this._cvShot;
      if (!shot) return;
      this.cameraYaw = shot.yaw; this.cameraPitch = shot.pitch;
      if (this._camLookTarget === shot.target) { this._camLookBlend = 0; this._camLookTarget = null; }
      this._cvShot = null;
    },
    cvWakeTick(dt) {
      const p = this.player, W = p && p._cvWake;
      if (!W) {                                                         // after: the camera finishes drawing back
        if (this._cvZoom0) {
          this.cameraZoom += (this._cvZoom0 - this.cameraZoom) * Math.min(1, dt * 1.2);
          if (Math.abs(this.cameraZoom - this._cvZoom0) < 0.05) { this.cameraZoom = this._cvZoom0; this._cvZoom0 = 0; }
        }
        return;
      }
      if (!W.t0) return;                                                // still behind the loading screen: held
      W.t = (performance.now() - W.t0) / 1000;                         // the real clock: in step with Lyra's call
      const hurry = W.t > 0.6 && (W.hurry || this.isMoveInputHeld?.());
      if (hurry && !W.eyesUp) { W.eyesUp = true; eyes(1.05, 450, 0); setTimeout(() => eyes(null), 1200); }   // a player already moving: eyes wide at once
      if (!W.stir && (W.t > W.riseAt - 1.4 || hurry)) {                  // stirs: draws in from the sprawl
        W.stir = true; W.stirT = W.t;
        cvHold(W.a, 0.02);
        W.d.crossFadeTo(W.a, hurry ? 0.5 : 1.3, false);
        p.activeAction = W.a; p.animState = 'LayToIdle';
      }
      if (!W.up && W.stir && (W.t > W.riseAt || (hurry && W.t - (W.stirT || 0) > 0.5))) { W.up = true; W.a.setEffectiveTimeScale(0.8); }
      if (W.up && hurry) W.a.setEffectiveTimeScale(1.6);
      if (W.up && !W.sand && W.a.time >= W.a.getClip().duration * .42) {
        W.sand = true;
        // Short grains behind the heel, from the existing GPU spark pool.
        this.vfxSparks?.(V(p.pos.x-.28, .055, p.pos.z), 12, {
          dir: V(-1,.42,.13), cone: .68, cols: [0x9d774f,0xe6c393,0xf4d9ad],
          speed: [.62,1.8], life: [.1,.24], width: .012, jitter:.22, grav: 8, drag: 2
        });
      }
      if (this._cvShot) this.cvFrameWake(W);
      else if (W.up && this._cvZoom0) this.cameraZoom += (this._cvZoom0 - this.cameraZoom) * Math.min(1, dt * 0.9);
      const dur = W.a.getClip().duration;
      if ((W.up && W.a.time >= dur - 0.03) || W.t > W.riseAt + 8 || !this.inCove()) this.cvWakeEnd();
    },
    cvWakeEnd() {
      const p = this.player, W = p && p._cvWake; if (!W) return;
      this.cvClearWakeInput();
      p._cvWake = null;
      this.cvReleaseShot();
      eyes(null);
      this.cutsceneActive = false;
      if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
      (W.rings || []).forEach((o) => { o.visible = true; });
      if (this._cvZoom0 && !this.inCove()) { this.cameraZoom = this._cvZoom0; this._cvZoom0 = 0; }
      this.playEntityAnim(p, this.getEntityIdleAnim(p), true);
      if (W.then) W.then();
    },

    // ---- the tutorial beats -------------------------------------------------------------------
    cvBeat(n) {
      const S = this._cvS; if (!S) return;
      const u = UI(), touch = u.touch ? u.touch() : false, p = this.player;
      this._cvKit = true;                                                 // an enemy from the first lesson: launchers, juggles, the whole kit
      const B = S.beat = { n, t: 0, mobs: [], done: false, prog: 0, last: p.pos.clone(), checks: {} };
      // Practice moves are optional. Surviving the lesson also counts, including
      // when a monster is unreachable. Never award kills or drops for a timeout.
      if (n === 6) S.deferLoot = true;
      if (n >= 3 && n <= 6) B.practiceLeft = n === 6 ? 14 : 25;
      if (n !== LESSONS[0] && u.dropQueued) u.dropQueued();                         // a line still waiting from the last beat is old news now
      S.step = 'tut';
      frameCove(String(n));
      const kb = (k) => '<kbd>' + k + '</kbd>';
      const spawn = (type, name, hpMul, dmgMul, side, elite) => {
        // at this beat's own place along the beach (side = across the sand), up onto dry sand if need be
        const st = STATION[n] || [p.pos.x + 8, p.pos.z];
        let [bx, by] = g2b(st[0], st[1]);
        by += side;
        for (let i = 0; i < 30 && this._cove.T.at(bx, by) < 0.25; i++) by += 1;
        const [x, z] = b2g(bx, by);
        const m = this.createWorldMob('cv_' + n + '_' + B.mobs.length + '_' + Date.now().toString(36), { type, name, level: 1, elite: !!elite }, x, z, null);
        if (!m) return;
        m.maxHp = Math.max(8, Math.round(m.maxHp * hpMul)); m.hp = m.maxHp;
        m.dmg = Math.max(1, Math.round(m.dmg * dmgMul));
        m.aggroTimer = 40; m.isAdd = true; m._prologue = true;
        B.mobs.push(m);
        if (this.spawnRiftCrack) this.spawnRiftCrack(V(x, 0, z), { scale: elite ? 1.55 : 1.0, elite: !!elite, dur: elite ? 7.5 : 5.2 });
        else if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', V(x, 0, z), 2.0, 0.6, 0x7fd0ff);
      };
      const H = (list) => { if (!touch && u.hints) u.hints(list); };
      B.title = ['', footing, 'BREAK INTO A RUN', 'STRIKE BACK', 'USE YOUR SKILLS', 'COMBO MOVES', 'DODGE & PARRY', 'DRINK AN ELIXIR'][n];
      B.lore = ['', '', '', 'Ember Imp', 'Ember Whelps', 'Ember Imps', 'Brood Mother', ''][n];
      if (n === 1 || n === 2) {
        B.goalPt = STATION[n]; B.dist = Math.hypot(p.pos.x - B.goalPt[0], p.pos.z - B.goalPt[1]); B.d0 = Math.max(3, B.dist);
        this.cvWaypoint(B.goalPt);
      }
      if (n === 1) {
        B.sub = touch ? 'Drag the joystick to walk to the glowing marker' : 'Walk to the glowing marker';
        H([{ k: 'b', html: walkHint() }]);
      } else if (n === 2) {
        this.cvSetSkyRift(0.8, 0.6);
        B.want = ['sprint']; B.sub = touch ? 'Push the joystick all the way to run to the rowboat' : 'Run to the wrecked rowboat';
        if (!this.cvDivePass()) this.cvSpawnFlyby();                      // the same dragon, out of his circle and back at them
        if (this.audio && this.audio.playDragonSfx) {
          this.audio.playDragonSfx('dragon_roar_flyby', 0.52, 0.96);
          setTimeout(() => { if (this.inCove() && this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.55, 0.98); }, 180);
        }
        lyraV('cove_lyra_sprint', "Faster! Something's tearing through the air over the surf!", 3.5);
        H([{ k: 'b', html: 'Hold ' + kb('W') + ' to sprint · watch the gold arc' }]);
      } else if (n === 3) {
        this.cvSetMood('storm');
        this.cvSetSkyRift(0.65, 0.6);
        spawn('inferno_imp', 'Ember Imp', 1.0, 0.4, 0);
        if (B.mobs[0]) B.mobs[0].ranged = false;                          // the first one simply comes at you
// she is still calling them to their feet: warn of the imp after that, and only if it is still standing
        afterTalk(() => { if (S.beat === B && !B.done && B.mobs[0] && !B.mobs[0].dead) { B.warnEnd = performance.now() + 6400; lyraV('cove_lyra_imp', "A rift crack! Ignaroth's ember imps are pouring through! Strike it before it burns you!", 4.5); } }, 0, 4000);
        H([{ k: 'b', html: kb('Click') + ' Attack · aim with the mouse · ' + [...'WASD'].map(k => '<kbd>' + (window.CR_KEYS ? CR_KEYS.k(k) : k) + '</kbd>').join('') + ' Move' }]);
      } else if (n === 4) {
        spawn('lava_whelp', 'Ember Whelp', 1.4, 0.45, -2.5);
        spawn('lava_whelp', 'Ember Whelp', 1.4, 0.45, 2.5);
        lyraV('cove_lyra_whelps', "Another tear! Whelps—the wyrm's own brood! They're tougher—hit them with a skill!", 4);
        B.want = ['skill'];
        H([{ k: 'b', html: kb('2') + ' Use a skill to break their guard' }]);
      } else if (n === 5) {
        spawn('inferno_imp', 'Ember Imp', 2.6, 0.45, -3);
        spawn('inferno_imp', 'Ember Imp', 2.6, 0.45, 3);
        lyraV('cove_lyra_combo', 'Imps keep their distance! Lunge in, launch them skyward, then slam them down!', 4.5);
        B.want = ['mv_lunge', 'mv_rise', 'mv_break'];
        H([{ k: 'b', html: kb('W') + '+' + kb('Click') + ' Lunge · ' + kb('S') + '+' + kb('Click') + ' Launch · ' + kb('F') + ' Slam' }]);
      } else if (n === 6) {
        spawn('lava_whelp', '★ Brood Mother', 2.3, 0.8, 0, true);
        if (B.mobs[0]) {
          const at=B.mobs[0].pos;
          this.impactGround?.(at,3.1,0xff713e,2,2.8);
          this.vfxLight?.(at,5.5,0xff7831,1.35,.72,.8);
        }
        this.cvLightningFlash(0.85);
        this.cvSetSkyRift(1.15, 0.95);
        lyraV('cove_lyra_mother', "Watch out—a massive breach! The brood mother! Roll from her jaws, or parry right as she glints gold!", 5.5);
        B.want = ['dodge', 'parry']; B.parries0 = this._parries || 0;
        if (this.screenShake !== undefined) this.screenShake = Math.max(this.screenShake || 0, 0.35);
        H([{ k: 'b', html: kb('Space') + ' Roll · ' + kb('RMB') + ' Parry on the gold flash' }]);
      } else if (n === 7) {
        if (p.hp >= p.maxHp * 0.9) p.hp = Math.round(p.maxHp * 0.6);  // her last bite still burns
        if ((p.potions || 0) < 1) p.potions = 1;
        // If the kill was fast, the parry warning may still be playing.
        u.clearSpeech?.();
        this.audio?.stopVoice?.(3);
        B.sub = touch ? 'Tap the red flask' : 'Press C or click the red flask';
        lyraV('cove_lyra_heal', "You took a nasty burn. Drink an elixir, quick!", 3.5);
        B.coachPotion = touch || !document.body.dataset.coveShot;
        if (B.coachPotion) {
          healCue(true, touch);
          setTimeout(() => { healCue(false); u.hideCoach?.('cr-coach-pot'); }, 22000);
        }
        H([{ k: 'b', html: kb('C') + ' Heal now · restores half your health' }]);
      }
      this.cvBannerUpdate(true);
    },

    // the glowing marker on the sand for the walking beats (one, moved from place to place)
    cvWaypointGroup() {
      let g = this._cove.waypoint;
      if (!g) {
        g = this._cove.waypoint = new THREE.Group();
        g.visible = false;
        // warm golden-astral marker (solid + soft additive aura so it reads clearly against bright sand)
        const mk = (geo, col, op, add) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, fog: false }));
        const ring = mk(new THREE.RingGeometry(1.67, 1.82, 64), 0xffc549, 0.95, false); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
        const inner = mk(new THREE.RingGeometry(1.16, 1.21, 48), 0xfff0b2, 0.8, true); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.09; g.add(inner);
        // A tapering shaft with a narrow core and rising wisps. Vertex displacement
        // comes from the same terrain hook as the rings. Reuse the sea clock.
        const beam = mk(new THREE.CylinderGeometry(0.85, 1.6, 7.5, 32, 1, true), 0xffd17a, 0.68, true);
        beam.position.y = 3.75;
        beam.material.side = THREE.FrontSide;
        const clock = this._cove.sea.material.uniforms.uTime;
        beam.material.onBeforeCompile = function(sh) {
          if (window.injectTerrain) window.injectTerrain(sh, this);
          sh.uniforms.uMarkerTime = clock;
          sh.vertexShader = 'varying vec2 vMarker;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMarker = uv;');
          sh.fragmentShader = 'uniform float uMarkerTime; varying vec2 vMarker;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float h = vMarker.y;
            float a = vMarker.x * 6.283185;
            float strand = pow(0.5 + 0.5 * cos(a * 8.0 - h * 5.0 + uMarkerTime * 1.4), 9.0);
            float wave = fract(h - uMarkerTime * 0.32 + sin(a * 3.0) * 0.04);
            float pulse = 1.0 - smoothstep(0.0, 0.095, abs(wave - 0.5));
            diffuseColor.a *= (1.0 - smoothstep(0.0, 1.0, h)) * (0.14 + strand * 0.57 + pulse * 0.24 + 0.52 * exp(-12.0 * h));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.72), strand);`);
        };
        g.add(beam);
        g.userData.spin = ring;
        this._cove.G.add(g);
      }
      return g;
    },

    cvWaypoint(pt) {
      const S = this._cvS; if (!S) return;
      if (!pt) { if (S.wp) S.wp.visible = false; return; }
      const g = S.wp = this.cvWaypointGroup();
      g.position.set(pt[0], 0, pt[1]);                                   // lifted onto the sand by the terrain shader
      g.visible = true;
    },

    // the camera never looks through the cliffs: they are meshes, not part of the height map, so the camera's
    // terrain test also checks a grid of their tops (built once from their vertices with the cove)
    cameraCollisionT(desired) {
      const t0 = orig.cameraCollisionT ? orig.cameraCollisionT.apply(this, arguments) : 1;
      const C = this._cove; if (!C || !C.on || !C.top) return t0;
      const p = this.player.pos, py = (p.y || 0) + 1.5 + (this._camTerrY || 0);
      const dx = desired.x - p.x, dy = desired.y - py, dz = desired.z - p.z;
      const N = 24;
      for (let i = 2; i <= N; i++) {
        const t = i / N; if (t >= t0) break;
        const top = C.top(p.x + dx * t, p.z + dz * t);
        if (py + dy * t < top + 0.7) return Math.max(0.08, (i - 1.5) / N);
      }
      return t0;
    },

    cvBannerUpdate(pop) {
      const S = this._cvS, B = S && S.beat; if (!B) return;
      const u = UI(); if (!u.banner) return;
      const names = { sprint: 'Sprint', skill: 'Skill', mv_lunge: 'Lunge', mv_rise: 'Launch', mv_break: 'Slam', dodge: 'Dodge', parry: 'Parry' };
      let line, frac;
      if (B.mobs.length) {
        const dead = B.mobs.filter((m) => m.dead || m.hp <= 0).length;
        line = (B.lore ? B.lore + ' · ' : '') + dead + ' / ' + B.mobs.length + ' defeated';
        if (B.n === 6) {
          const practiced = B.checks.dodge || B.checks.parry;
          const m = B.mobs[0];
          frac = 1 - Math.max(0, m.hp / m.maxHp);
          line = 'Brood Mother ' + Math.ceil((1 - frac) * 100) + '%  /  ' +
            (B.practiceLeft <= 0 ? 'Defeat her or move to Lyra' : practiced ? 'Finish the fight' : 'Roll or parry (optional)');
        } else if (B.practiceLeft <= 8) line += ' · Survive ' + Math.ceil(B.practiceLeft) + ' s';
        else if (B.want) line += ' · Try ' + B.want.map(w => (B.checks[w] ? '✓ ' : '') + names[w]).join(' / ');
        if (B.n !== 6) frac = dead / B.mobs.length;
      } else {
        line = B.sub || '';
        if (B.goalPt) line += ' · ' + Math.max(0, Math.round(B.dist || 0)) + ' m';
        if (B.want) line += '   ' + B.want.map((w) => (B.checks[w] ? '✓ ' : '○ ') + names[w]).join('  ');
        frac = B.goalPt ? B.prog : 0;
      }
      u.banner('PROLOGUE ' + lessonNo(B.n) + '/' + LESSONS.length + ' · ' + B.title, line, frac, pop ? 'pop' : '');
    },

    cvStory() {
      const S = this._cvS; if (!S) return;
      if (this.renderer.info.programs.length !== this._cvPinN) { this.cvPinPrograms(); this._cvPinN = this.renderer.info.programs.length; }
      const p = this.player; if (!p) return;
      const u = UI();
      if (S.mark && !S.mark.userData.isRiftBeacon) S.mark.children[0].rotation.z += 0.02;
      if (S.wp && S.wp.visible) { const k = 1 + Math.sin(performance.now() / 260) * 0.06; S.wp.userData.spin.scale.set(k, k, 1); }
      const B = S.beat;
      if (S.step === 'tut' && B && !B.done) {
        const now = performance.now(), dt = Math.min(0.25, (now - (B.lt || now)) / 1000); B.lt = now;
        B.t0 = B.t0 || now; B.t = (now - B.t0) / 1000;                     // wall-clock seconds in this beat
        let changed = false;
        let checkSound = false;
        const tick = (k) => {
          if (B.checks[k]) return;
          B.checks[k] = true; changed = true;
          if (this.audio?.buffers?.p5_check) checkSound = true;
          else this.audio?.playSample?.('chime', 1.4, 0.3);
        };
        // what the hero did this frame
        if (B.n === 4 && (p.cooldowns?.[2] > .05 || p.cooldowns?.[3] > .05 || p.cooldowns?.[4] > .05)) tick('skill');
        if (B.n === 5 && this._cvMv) for (const k of B.want) if (this._cvMv[k]) tick(k);
        if (B.n === 6) { if (this._roll) tick('dodge'); if ((this._parries || 0) > B.parries0) tick('parry'); }
        let finished = false;
        if (B.n === 1 || B.n === 2) {
          if (B.n === 2 && this._sprinting) tick('sprint');
          const d = Math.hypot(p.pos.x - B.goalPt[0], p.pos.z - B.goalPt[1]);
          if (Math.round(d) !== Math.round(B.dist || -1)) changed = true;
          B.dist = d; B.prog = Math.max(0, Math.min(1, 1 - d / B.d0));
          finished = d < 2.6;                                            // on the marker: done, nothing else asked
          if (finished) this.cvWaypoint(null);
        } else if (B.n === 7) {
          finished = B.potion || B.t > 12;
          if (B.coachPotion && u.coach) { if (finished) u.hideCoach('cr-coach-pot'); else u.coach('cr-coach-pot', document.getElementById('slot-potion'), u.touch && u.touch() ? 'TAP TO HEAL' : 'PRESS C'); }
          if (finished) { window.CR_PROGRESS?.(B.potion ? 'drank' : 'timeout'); healCue(false); frameCove('healed'); if (u.hints) u.hints([]); }
        } else {
          const lastSecond = Math.ceil(B.practiceLeft);
          if (!document.hidden && !this.isAnyModalOpen && !p.dead) B.practiceLeft = Math.max(0, B.practiceLeft - dt);
          if (lastSecond !== Math.ceil(B.practiceLeft) && (B.n === 6 || B.practiceLeft <= 8)) changed = true;
          let dead = 0;
          for (const m of B.mobs) if (m.dead || m.hp <= 0 || !this.monsters.includes(m)) dead++;
          if (dead !== B.dead) { B.dead = dead; changed = true; }
          // The practice clock unlocks a bypass, never a despawn mid-combo.
          let bypass = B.practiceLeft <= 0;
          if (B.n === 6 && B.mobs.length) {
            const hp = Math.ceil(B.mobs[0].hp / B.mobs[0].maxHp * 100);
            if (hp !== B.health) { changed = true; B.health = hp; }
            if (bypass && S.mark) S.mark.visible = true;
            bypass = bypass && !p.dead && Math.hypot(p.pos.x - MEET[0], p.pos.z - MEET[1]) < 2.4;
          }
          finished = dead >= B.mobs.length || bypass;
          if (finished && dead < B.mobs.length) {
            for (const m of B.mobs) {
              if (m.dead || m.hp <= 0 || !this.monsters.includes(m)) continue;
              if (this.vfxFlash) this.vfxFlash(m.pos, 2.5, 0xa079fc, 0xffdb94, 0.25);
              this.removeMob(m);
            }
            B.mobs.length = 0;
          }
        }
        // Several checks can land together. Completion takes priority.
        if (checkSound && !finished) this.audio.playFeedback?.('p5_check', .23);
        if (changed && !finished) this.cvBannerUpdate(false);
        if (finished) {
          B.done = true;
          if (u.banner) u.banner('PROLOGUE ' + lessonNo(B.n) + '/' + LESSONS.length + ' · ' + B.title, 'Done!', 1, 'gold pop');
          if (!this.audio?.playFeedback?.('p5_lesson', .31)) this.audio?.playSample?.('chime', 1.25, 0.45);
          if (this._cvMv) this._cvMv = {};
          if (B.n === 3 && B.warnEnd > performance.now()) { u.clearSpeech?.(); this.audio?.stopVoice?.(3); }   // the imp is dead: no more warning about it
          if (B.n === 3 && u.heroTalk) {
            const cls = (p && (p.classId || p.classType)) || this.selectedClass || 'vanguard';
            u.heroTalk(this, 'cove_hero_' + cls + '_0', HERO_REPLIES_0[cls] || HERO_REPLIES_0.vanguard, 3.8);
          }
          if (B.n === 6 && B.mobs[0] && B.mobs[0].pos && (B.mobs[0].dead || B.mobs[0].hp <= 0)) {
            const bp = B.mobs[0].pos.clone();
            this.impactGround?.(bp,4.2,0xe3481a,2,4.5);
            this.vfxLight?.(bp,7,0xff431e,1.4,.75,1);
            if (this.spawnShockwaveRing) this.spawnShockwaveRing(bp, 6, 0xff812b, 0.55);
            if (this.vfxSparks) this.vfxSparks(bp.clone().setY(0.7), 32, { cols: [0xffcc66, 0xff5522, 0xff2244], speed: [4, 12], life: [0.45, 0.9], width: 0.08 });
            this.screenShake = Math.max(this.screenShake || 0, 0.45);
            // Hold the edge of the burn through the handoff to the potion
            // lesson. Reuse the existing desktop vignette rather than layer
            // a second full-screen flash and discard it mid-transition.
            const matte = document.getElementById('cv-matte');
            if (matte && allowFlash()) matte.classList.add('burn');
            else if (!matte) window.CR_PRO_FLASH?.('radial-gradient(circle, rgba(255,90,30,0) 42%, rgba(255,45,35,0.52) 100%)', 700);
            if (window.CR_PRO_SFX) window.CR_PRO_SFX(this, 'burn');
          }
          setTimeout(() => {                                             // the next beat straight away: its foes may arrive mid-line (her next line waits its turn)
            if (this._cvS !== S || S.beat !== B || !this.inCove()) return;
            const next = LESSONS[lessonNo(B.n)];
            if (next) { this.cvBeat(next); return; }
            S.step = 'walk'; S.beat = null;
            if (S.mark) S.mark.visible = true;
            frameCove('walk');
            if (u.hints) u.hints([]);
            u.banner && u.banner('FIND LYRA', 'Walk to the light', 0, 'pop');
            lyraV('cove_lyra_hurry', "Where the brood goes, Ignaroth follows. It's close! Hurry to my light!", 5);
          }, B.n === 3 ? 1600 : (B.n <= 2 ? 400 : 900));
        }
        return;
      }
      if (S.portalPos && !S.portalTriggered && performance.now() - (S.portalReadyAt || 0) > 250 && S._enterAshenvale) {
        const pd = Math.hypot(p.pos.x - S.portalPos.x, p.pos.z - S.portalPos.z);
        if (pd < 3.0) { S._enterAshenvale(); return; }
      }
      if (S.step === 'walk' && S.mark && S.mark.visible) {
        const d = Math.hypot(p.pos.x - MEET[0], p.pos.z - MEET[1]);
        if (d < 2.4) {
          S.step = 'fight';
          frameCove('omen');
          S.mark.parent.remove(S.mark); S.mark = null;
          if (this.playLyraArrivalRift) this.playLyraArrivalRift(V(MEET[0], 0, MEET[1]));
          u.hideBanner && u.hideBanner();
          if (u.clearSpeech) u.clearSpeech();                             // she speaks as she steps out of the light
          lyraV('cove_lyra_meet', "I'm Lyra, keeper of the Rift Gate. That storm wasn't natural… look at the sky over the cliffs! Stay close to me!", 5);
          setTimeout(() => { orig.startPrologue.call(this); if (u.clearHint) setTimeout(() => { u.clearHint('move'); u.clearHint('attack'); }, 50); }, 900);   // Lyra joins at once (the sky tears only once she has finished speaking)
        }
      }
    },

    // the tutorial watches the combo moves and the elixir
    dirMovePlay(id, ent, local) {
      if (this.player?._cvWake && (!ent || ent === this.player)) return;
      if (local && this._cvS) { this._cvMv = this._cvMv || {}; this._cvMv[id] = true; }
      return orig.dirMovePlay.apply(this, arguments);
    },
    usePotion() {
      if (this.player?._cvWake) return;
      const S = this._cvS, before = this.player ? this.player.potions : 0;
      const r = orig.usePotion.apply(this, arguments);
      if (S && S.beat && S.beat.n === 7 && this.player && this.player.potions < before) S.beat.potion = true;
      return r;
    },

    // the anchor of the opening fight (mmo_prologue.js reads it): on the beach, facing the cliffs. Ignaroth's
    // rift opens in the sky over the clifftop and the camera (behind the hero) looks in from over the open sea,
    // so nothing comes between it and the fight even when the boss camera pulls far back
    coveFightSpot() {
      if (!this.inCove()) return null;
      return { x: MEET[0], z: MEET[1], dx: 0, dz: -1 };
    },

    // Ignaroth has fled: Lyra opens a way home, a loading screen, then the hunt goes on in Ashenvale
    opHuntHere() {
      if (!this.inCove()) return orig.opHuntHere.apply(this, arguments);
      const p = this.player;
      afterTalk(() => this.cvPortalHome(), 600, 2500);
      return undefined;
    },
    // Only release the Bastion's held requests after the fight. Loading a
    // town NPC on the beach puts its rig into townQueue. Start draining it
    // during the gate dialogue, even if the player crosses immediately.
    cvStreamTown() {
      this.stageMainland?.();
      if (this._cove) this._cove.streamingTown = true;
      const requests = [];
      for (const q of [this._deferredLoads, this._staggerQueue]) {
        if (!q) continue;
        for (let i = q.length - 1; i >= 0; i--) {
          if (/models\/(?:npcs\/npc_|props\/prop_|heroes\/hero_)/.test(String(q[i][0]))) requests.push(q.splice(i, 1)[0]);
        }
      }
      const priority = url => /npc_|portal|shrine/.test(url) ? 0 : 1;
      requests.sort((a,b) => priority(a[0]) - priority(b[0]));
      let pending = requests.length;
      const slow = this._ultraLow || (this._perf?.fps || 60) < 42;
      const next = () => {
        const args = requests.shift();
        if (!args) return;
        for (const k of [1,3]) {
          const done = args[k];
          args[k] = (...values) => {
            pending--;
            if (done) return done(...values);
          };
        }
        try { this.loader.load(...args); }
        catch (e) { console.warn('[cove] town asset', args[0], e); pending--; }
        // Unpacking a model stops a weak computer for 30-60 ms. All of them inside a second made the gate stutter, so
        // there they come one at a time while the player watches, and faster once the loading screen covers them.
        if (requests.length) setTimeout(next, slow && this._cove?.on ? 240 : 85);
      };
      next();
      return () => !pending && !this._cove?.townQueue?.length;
    },
    // Submit town programs before the gate opens. r128's ordinary compile
    // reflects uniforms immediately, waiting for each link to finish in turn.
    cvStageTown() {
      const C = this._cove, r = this.renderer;
      if (!C?.on || !r?.prelink || C.stage || (this._ultraLow && document.body.classList.contains('touch-ui')) || Q.has('shaderdebug')) return;
      const lights = new THREE.Scene(), held = new Map(), seen = new Map();
      const depth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      lights.environment = C.saved.env;
      lights.fog = C.saved.fog;
      const objects = [], shadows = [], textures = new Set();
      // Pre-upload large static town buffers during the seal animation.
      // Skip dynamic actors, proxy meshes and the dormant world beyond town.
      const geometryQueue = [], geometrySeen = new Set();
      const queueGeometry = o => {
        const g = o.geometry;
        if (!r.stageGeometry || !o.isMesh || o.isSkinnedMesh || !g?.isBufferGeometry) return;
        if (!o.isInstancedMesh && (geometrySeen.has(g) || !o.parent)) return;
        if (o.isInstancedMesh && (!o.count || !o.parent || geometrySeen.has(o))) return;
        if ((g.attributes.position?.count || 0) < 1400 && (o.instanceMatrix?.count || 0) < 256) return;
        geometrySeen.add(o.isInstancedMesh ? o : g);
        geometryQueue.push(o);
      };
      // Scanned ground maps live on uniforms, outside the material map slots.
      for (const [key,u] of Object.entries(this.groundUniforms || {})) {
        if (key.startsWith('uReal') && u.value?.isTexture && u.value.image?.width) textures.add(u.value);
      }
      const collect = o => {
        if (o.isLight) { if (!lights.children.includes(o)) lights.children.push(o); return; }
        if (!o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        // The same material produces different programs on a rig, static mesh
        // and coloured instance batch. Shadow draws use separate depth keys.
        const variant = o.isInstancedMesh ? (o.instanceColor ? 4 : 2) : o.isSkinnedMesh ? 8 : 1;
        if (o.castShadow && o.isInstancedMesh) {
          const src = o.customDepthMaterial || depth;
          const side = mats[0].shadowSide ?? [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][mats[0].side];
          const bit = variant << (side * 4);
          if (!(seen.get(src) & bit)) {
            seen.set(src, (seen.get(src)||0) | bit);
            const material = Object.create(src);
            material.side = side;
            const proxy = Object.create(o);
            proxy.material = material;
            shadows.push(proxy);
          }
        }
        if (mats.every(m => seen.get(m) & variant)) return;
        objects.push(o);
        for (const m of mats) {
          seen.set(m, (seen.get(m)||0) | variant);
          const add = t => {
            if (t?.isTexture && t.image?.width && !t.isCubeTexture && !t.isRenderTargetTexture) textures.add(t);
          };
          for (const k of ['map','normalMap','aoMap','roughnessMap','metalnessMap','emissiveMap','alphaMap']) add(m?.[k]);
          // VFX and terrain expose their maps as shader uniforms.
          if (m.uniforms) for (const u of Object.values(m.uniforms)) add(u?.value);
        }
      };
      const stage = C.stage = { release: () => {
        if (C.stage !== stage) return;
        C.stage = null;
        depth.dispose();
        for (const release of held.values()) release();
        held.clear();
      }};
      // r128 lazily reads uniforms and attributes between draws. Even a
      // linked program can then wait on every draw queued before that read.
      // Resolve only ready town programs, ahead of the first town render.
      const gl = r.getContext();
      const parallel = gl.getExtension('KHR_parallel_shader_compile');
      const pending = [], queued = new Set(), resolved = new Set();
      let known = 0, polls = 0;
      const prepareBindings = () => {
        if (!parallel || gl.isContextLost()) return;
        if (held.size !== known) {
          known = held.size;
          for (const program of r.info.programs) {
            if (!held.has(program.cacheKey) || queued.has(program)) continue;
            queued.add(program);
            pending.push(program);
          }
        }
        const start = performance.now();
        for (let i = Math.min(pending.length, 3); i > 0; i--) {
          const program = pending.shift();
          if (!program.program) continue;
          if (gl.getProgramParameter(program.program, parallel.COMPLETION_STATUS_KHR)) {
            answers = true;
            program.getUniforms();
            program.getAttributes();
            resolved.add(program.program);
          } else pending.push(program);
          if (performance.now() - start > 1) break;
        }
      };
      // Reserve the two costly stone programs and the guards' untextured
      // rig variants in the existing one-at-a-time town queue. With late GLBs
      // these otherwise miss the scan and block the first covered draw.
      if (parallel) {
        window.CR_RUINS?.stage?.(this, objects);
        let rig;
        this.player?.glbNode?.traverse(o => { if (!rig && o.isSkinnedMesh) rig = o; });
        if (rig && window.CR_TOON?.paint) {
          for (const outfit of [false, true]) {
            const proxy = Object.create(rig);
            const mat = new THREE.MeshStandardMaterial({side:THREE.DoubleSide, skinning:true});
            if (outfit) window.CR_HEROPBR?.dress?.(mat, 'cloth');
            proxy.material = window.CR_TOON.paint(mat);
            objects.push(proxy);
          }
        }
      }
      const roots = C.hidden.slice();
      // A number of prop batches start invisible, so C.hidden alone misses them.
      for (const o of Object.values(this.propInst || {})) if (o) roots.push(o);
      let cursor = 0, index = 0, uploads, late = false, uploadAfter = 0, waitFrom = 0, answers = false, silent = false;
      // Every program is two long jobs on the processor. More of them than it has cores to spare and the fight itself
      // has to wait for its turn, so a small laptop makes them one at a time.
      const cores = window.navigator?.hardwareConcurrency || 4;
      const room = Math.max(1, Math.min(3, Math.floor(cores / 5)));
      const collectTown = o => { collect(o); if (!late) queueGeometry(o); };
      const step = () => {
        if (!C.on || C.stage !== stage) return;
        // The quiet story before the dragon pays for most of the town. The fight itself pays for none of it.
        if (/^(stand|broken|climax)$/.test(this._op?.boss?.state)) { setTimeout(() => requestAnimationFrame(step), 200); return; }
        const start = performance.now();
        const old = r.toneMapping;
        try {
          if (!cursor) this.scene.traverseVisible(o => { if (o.isLight) collect(o); });
          if (held.size && performance.now() - start < 1) prepareBindings();
          while (cursor < roots.length && performance.now()-start < 2) roots[cursor++].traverse(collectTown);
          if (cursor === roots.length) {
            r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            // Don't queue several fresh links in front of the flight's next
            // draw. Keep polling while the driver catches up. The gate pass
            // may run a few more: all at once they kept fourteen threads busy
            // and stopped the farewell for 300-600 ms. What is left at the
            // crossing is built behind the loading screen, where it can't be felt.
            if (pending.length >= room + (late ? Math.floor(cores / 8) : 0)) {
              // One slow program must not open the flood. After the limit one
              // more goes in, and the wait starts again. A driver that has
              // never answered is waited for once, not every time.
              waitFrom ||= start;
              if (answers ? start - waitFrom < 2500 : !silent && start - waitFrom < 900) {
                requestAnimationFrame(step);
                return;
              }
              silent = !answers;
            }
            waitFrom = 0;
            if (shadows.length) {
              // r128 draws its shadow pass against an empty scene (no fog).
              lights.fog = null;
              try { r.prelink(lights,this.camera,shadows.splice(0,late ? 2 : 1),held); }
              finally { lights.fog = C.saved.fog; }
            } else if (index < objects.length) {
              // Pace driver work during the seal. Keep the faster catch-up
              // pass for the last few models when the gate is opening.
              const end = Math.min(objects.length, index + (late ? 8 : 1));
              do {
                const batch = objects.slice(index,Math.min(end,index+2));
                index += batch.length;
                r.prelink(lights,this.camera,batch,held);
              } while (index < end && performance.now()-start < 1.5);
              // A texture upload can block on queued program links.
              if (!late) uploadAfter = performance.now() + 180;
            } else if (geometryQueue.length && (late || start >= uploadAfter)) {
              // Bound bursts even when driver submission looks instantaneous.
              for (let n=0; n<4 && geometryQueue.length; n++) {
                const o = geometryQueue.pop();
                if (o.parent) r.stageGeometry(o);
                if (performance.now()-start >= 1.5) break;
              }
            }
            // Start draining textures while the late models are still being
            // linked. Keep a hard count as submission time hides driver work.
            if ((late || (!shadows.length && start >= uploadAfter)) && performance.now()-start < 2) {
              uploads ||= textures.values();
              let remaining = late ? 5 : 2;
              let next;
              do {
                next = uploads.next();
                if (next.done) {
                  uploads = null;
                  textures.clear();
                  if (shadows.length || index < objects.length || geometryQueue.length) break;
                  if (pending.length && ++polls < 90) break;
                  finished = true;
                  return;
                }
                r.initTexture(next.value);
              } while (--remaining && performance.now()-start < 2);
            }
          }
        } catch (e) { console.warn('[cove] town preparation deferred',e); return; }
        finally { r.toneMapping = old; }
        requestAnimationFrame(step);
      };
      // Late rigs can arrive after the gate scan. Once the actual town
      // lights are restored, submit any missing variants before compile()
      // asks for their uniforms synchronously. Keep references through reveal.
      stage.finishLinks = async (paint) => {
        if (C.on || C.stage !== stage || !parallel || !this.cvAwaitLinks) return;
        const scene = this.scene, old = r.toneMapping, objects = [];
        for (const root of scene.children) {
          if (root !== C.G) root.traverse(o => { if (o.material) objects.push(o); });
        }
        try {
          r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
          r.prelink(scene,this.camera,objects,held);
        } finally { r.toneMapping = old; }
        gl.flush();
        await paint();
        await this.cvAwaitLinks(held, paint, () => C.stage === stage && !C.on, 140, 0, resolved);
      };
      // Late GLBs and the meadow combat models arrive during Lyra's line.
      // Run one more incremental pass with their final material hooks.
      stage.refresh = () => {
        if (!C.on || C.stage !== stage) return;
        late = true;
        polls = 0;
        try {
          this.patchNewWorldProps?.();
          seen.clear();
          // Only new objects need a pass. Previously consumed proxies may have
          // been disposed by the time the gate becomes interactive.
          if (finished) { objects.length = roots.length = index = cursor = 0; }
          for (const o of this.scene.children) {
            if (o !== C.G && o !== this.camera && !o.isLight) roots.push(o);
          }
          for (const [key, model] of Object.entries(this.modelCache || {})) {
            if (key.startsWith('npc_') && model?.isObject3D) roots.push(model);
          }
          this.mqWarmField?.(collect);
        } catch (e) { console.warn('[cove] field preparation deferred', e); }
        if (finished) { finished = false; requestAnimationFrame(step); }
      };
      let finished = false;
      requestAnimationFrame(step);
    },
    // A melee finisher often leaves the player facing the cliff. Sample the
    // same terrain and prop radii as worldClampMove along the whole approach.
    cvGatePosition(p) {
      const q = p.pos.clone();
      const blockers = this._cove?.blockers || [];
      const clear = (x,z) => {
        if (this.worldGen?.blockedAt(x,z)) return false;
        for (const [cx,cz,r] of blockers) {
          if ((x-cx)**2 + (z-cz)**2 < (r + .55)**2) return false;
        }
        return true;
      };
      // A killing blow can leave the hero facing the camera or a cliff.
      // Prefer the open lane in front of the camera for Lyra's gate.
      const forward = Number.isFinite(this.cameraYaw) ? this.cameraYaw + Math.PI : p.yaw;
      for (const turn of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]) {
        const a = forward + turn * Math.PI / 6;
        const dx = Math.sin(a), dz = Math.cos(a);
        for (let i = 1; i <= 9; i++) {
          const x = p.pos.x + dx*i*.5, z = p.pos.z + dz*i*.5;
          if (!clear(x,z)) break;
          if (i === 9 && clear(x+dz,z-dx) && clear(x-dz,z+dx))
            return q.set(x,p.pos.y,z);
        }
      }
      return q.add(V(Math.sin(p.yaw)*4.5,0,Math.cos(p.yaw)*4.5));
    },
    cvPortalHome() {
      frameCove('portal');
      const early = this._cove?.townEarly, rest = this.cvStreamTown();
      const townReady = () => (!early || early()) && rest();
      this.cvStageTown();
      // Fetch the First Hunt rigs with the episode models during Lyra's line.
      // lvPreloadZone still catches outstanding downloads after the crossing.
      if (this.mqWarmField) {
        const M = window.MMO, zone = M?.ZONES.find(z => z.id === 'meadows');
        const keys = new Set([M?.MOB_TYPES.sporecap_brute.model, zone?.boss?.model]);
        for (const mob of zone?.mobs || []) keys.add(M.MOB_TYPES[mob.type]?.model);
        const slow = this._ultraLow || (this._perf?.fps || 60) < 42;
        let wait = slow ? 120 : 0;
        for (const key of keys) {
          if (!key || this.modelCache[key]) continue;
          if (!slow) { this.ensureMobModel?.(key, () => {}); continue; }
          setTimeout(() => this.ensureMobModel?.(key, () => {}), wait);  // between the town models, not on top of them
          wait += 480;
        }
      }
      const stage = this._cove?.stage;
      if (stage) setTimeout(stage.refresh, 1100);
      const p = this.player, S = this._cvS;
      const u0 = UI(); if (u0.clearSpeech) u0.clearSpeech();
      this.cvSetMood('sunrise');
      lyraV('cove_lyra_portal', "It's gone… for now. Hold on—I'm opening a Rift Gate straight to Ashenvale. Step into the light!", 4.5);
      const enterAshenvale = () => {
        if (S && S.portalTriggered) return;
        if (S) { S.portalTriggered = true; S.portalPos = null; }
        if (u0.hideBanner) u0.hideBanner();
        if (window.CR_PRO_SFX) window.CR_PRO_SFX(this, 'portalstep');
        if (window.CR_PRO_FLASH) window.CR_PRO_FLASH('radial-gradient(circle, rgba(255,250,235,0.72), rgba(255,220,140,0) 75%)', 650);
        const go = () => {
          this.coveLeave();
          this._cvS = null;
          p.pos.set(0, 0, 6.5); p.vy = 0; p.yaw = Math.PI;               // the Rift Gate in town
          this.mqFaceRoad?.();
          // The instruction to enter the gate belongs on the beach. Let
          // its voice finish, without carrying that subtitle into town.
          u0.hideTalk?.();
          if (this.aiAllies) this.aiAllies.forEach((a) => a.pos.copy(p.pos).add(a.offset || V(1.5, 0, 1.5)));
          // Apply any remaining automatic preset change before warming town.
          // Manual choices cancel the pending change in setGraphicsQuality.
          const adaptive = this._coveAuto;
          this._coveAuto = null;
          if (adaptive && adaptive === this.gfxQuality && this._perf?.fps < 22) {
            if (adaptive !== 'low' && this._perf.fps < 18) this.autoLowNow?.();
            else this.autoLowerQuality?.();
          }
          if (this.updatePropStreaming) this.updatePropStreaming(true);
        };
        const after = () => {
          this._cove?.stage?.release();
          orig.opHuntHere.call(this);
          this.flushEpisodeNotices?.();
          setTimeout(() => this.cvFlushRewards(), 6000);
        };
        // Eight frames under 40 ms is unattainable on slower devices.
        // After warming, bound the remaining settle period to three seconds.
        const deadline = performance.now() + 2600;
        if (this.loadVeil) this.loadVeil('Ashenvale', 'Next · Episode I: The First Signal', go, {
          cap: 3000, min: 600, skipBeach: true, zone: 'meadows',
          until: () => this.prepareHuntPack?.(), untilCap: 1200,
          ok: () => townReady() || performance.now() > deadline,
        }).then(after);
        else { go(); after(); }
      };
      if (S) S._enterAshenvale = enterAshenvale;
      setTimeout(() => {                                                 // the gate opens as she says "I'm opening a Rift Gate"
        if (!this.inCove()) return;
        // The player can keep moving while Lyra speaks.
        const P = this.cvGatePosition(p);
        if (this.spawnTownWarpPortal) this.spawnTownWarpPortal(P, Math.atan2(p.pos.x - P.x, p.pos.z - P.z));
        else if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', P, 4, 2.6, 0x9a6bff);
        if (!this.audio?.playPassage?.('gate')) this.audio?.playSpell?.('warp');
        if (S && !S.portalTriggered) {
          S.portalPos = P.clone(); S.portalReadyAt = performance.now();
          if (u0.banner) u0.banner('STEP INTO THE LIGHT', 'Walk through Lyra\'s Rift Gate to Ashenvale', 1, 'gold pop');
        }
      }, 2700);
      setTimeout(() => enterAshenvale(), 10500 + Math.max(0, talkLeft() - 4.0) * 1000);   // fallback if player hasn't walked in
    },
  });
  const WAKE_B = g2b(WAKE[0], WAKE[1]);

  // A brand-new hero is choosing and the game's code is in: the line is idle while the world is built, so the beach
  // comes down now. It is read to the end here (a fetch nobody reads stops after its first megabyte).
  if (window.CR_PICKING && window.CR_COVE && !/[?&]early=0\b/.test(location.search) &&
      !(navigator.connection && navigator.connection.saveData) && !window.matchMedia?.('(pointer: coarse)').matches)
    loadPack().catch(() => { /* asked for again on the way in */ });

  // a hero who reloads mid-cove: the opening state says where they are; the fight restarts in town
  // (the cove itself is not saved as a position)
  window.crCoveTest = function () {
    const g = game; if (!g) return 'no game yet';
    return g.coveBuild().then((C) => { if (!C) return 'pack failed'; g.coveEnter(WAKE_B[0], WAKE_B[1]); return { ms: C.ms, blockers: C.blockers.length, hidden: C.hidden.length }; });
  };
})();
