// =============================================================================
// CHRONO-RIFT "GENSHIN" LOOK — procedural golden-hour sky with wispy clouds,
// matching sun / hemisphere / fog, HDR bloom + ACES Filmic final pass.
// Zero external assets. Targets Three.js r128 (loaded from CDN in index.html).
// Loaded after mmo_vfx.js and overrides its initEpicVFX / renderFrame.
// =============================================================================
(function () {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;

  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const params = new URLSearchParams(location.search);
  const FX_LOW = params.get('fx') === 'low';

  // Sun direction shared by the sky disk and the shadow-casting light (golden hour, ~28° up)
  const SUN_DIR = new THREE.Vector3(0.48, 0.47, 0.74).normalize();
  const EXPOSURE = 1.05;
  const DAY_MS = 20 * 60 * 1000;
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const C = {
    noonHorizon: new THREE.Color(0xbfe0ff), sunsetHot: new THREE.Color(0xff7a3c),
    nightHorizon: new THREE.Color(0x1c2850), nightZenith: new THREE.Color(0x060b22), nightCloud: new THREE.Color(0x6a78a8),
    nightFog: new THREE.Color(0x141c36), goldenFog: new THREE.Color(0xf0c090),
    noonSun: new THREE.Color(0xfff3e0), goldenSun: new THREE.Color(0xffb26a), moonLight: new THREE.Color(0x8fa8ff),
    daySkyFill: new THREE.Color(0x9cd2ff), nightSkyFill: new THREE.Color(0x2c3c70),
    dayGroundFill: new THREE.Color(0x8a6a48), nightGroundFill: new THREE.Color(0x1a1a2c),
    goldenRim: new THREE.Color(0xffd9a8), nightRim: new THREE.Color(0x88aaff)
  };
  const pt = new URLSearchParams(location.search).get('time');

  // ---------------------------------------------------------------------------
  // Sky dome: gradient + horizon haze + sun glow/disk (HDR) + procedural clouds
  // ---------------------------------------------------------------------------
  const SKY_VERT = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position = p.xyww; // pin to the far plane
    }`;
  const SKY_FRAG = `
    uniform float uTime;
    uniform vec3 uHorizonColor;
    uniform vec3 uZenithColor;
    uniform vec3 uNebulaColor;
    uniform vec3 uSunDir;
    uniform vec3 uMoonDir;
    uniform vec3 uFogColor;
    uniform float uNight;
    uniform float uDay;
    uniform vec3 uRiftDir;
    uniform float uRiftScale;
    uniform float uRiftBolt;
    uniform float uRiftSeed;
    uniform float uRiftMode;
    uniform float uRiftFront;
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
    float fbm(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
      return s;
    }
    float rFbm(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = r * p * 2.07 + 7.3; a *= 0.5; }
      return s;
    }
    float rBolt(vec2 p, vec2 a, vec2 b, float seed) {
      float d = 1e3;
      vec2 prev = a, dir = b - a;
      float L = max(length(dir), 0.001);
      vec2 nrm = vec2(-dir.y, dir.x) / L;
      for (int i = 1; i <= 6; i++) {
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
      float h = clamp(elev, 0.0, 1.0);

      // golden horizon -> azure zenith
      vec3 sky = mix(uHorizonColor, uZenithColor, pow(smoothstep(-0.03, 0.42, h), 0.5));
      // warm haze hugging the horizon, a little deeper below it
      float band = exp(-abs(elev) * 11.0);
      sky = mix(sky, uHorizonColor * 1.1, band * 0.5);
      if (elev < 0.0) sky = mix(sky, uFogColor, smoothstep(0.0, -0.18, elev));
      // On Title/Hero Select, deepen sky toward atmospheric twilight dusk so the glowing rift & rooftops pop
      if (uRiftFront > 0.01) {
        vec3 dusk = mix(vec3(0.11, 0.13, 0.21), vec3(0.035, 0.045, 0.095), smoothstep(-0.02, 0.55, h));
        sky = mix(sky, dusk, uRiftFront * 0.68);
      }

      // sun: broad warm glow + halo + HDR disk (only the disk exceeds 1.0 -> blooms)
      float sd = max(dot(dir, uSunDir), 0.0);
      float sunVis = smoothstep(-0.08, 0.03, uSunDir.y) * (1.0 - uRiftFront * 0.55);
      sky += vec3(1.0, 0.72, 0.42) * pow(sd, 12.0) * 0.26 * sunVis;
      sky += vec3(1.0, 0.86, 0.62) * pow(sd, 90.0) * 0.5 * sunVis;
      // luminous sun-side horizon: crosses the bloom threshold for a soft dreamy halo
      sky += vec3(1.0, 0.84, 0.6) * band * pow(sd, 3.0) * 0.55 * sunVis;
      sky += vec3(1.0, 0.95, 0.82) * smoothstep(0.99935, 0.99965, sd) * 5.0 * sunVis * step(-0.02, elev);

      // night: twinkling stars + moon
      if ((uNight > 0.01 || uRiftFront > 0.01) && elev > 0.0) {
        vec3 sp = floor(dir * 260.0);
        float st = hash12(sp.xy + sp.z * 17.3);
        float star = smoothstep(0.9972, 1.0, st) * smoothstep(0.05, 0.35, elev);
        star *= 0.6 + 0.4 * sin(uTime * (1.3 + st * 5.0) + st * 50.0);
        sky += vec3(0.85, 0.92, 1.0) * star * 1.8 * max(uNight, uRiftFront * 0.55);
      }
      float md = max(dot(dir, uMoonDir), 0.0);
      float moonVis = uNight * step(-0.02, elev);
      sky += vec3(0.55, 0.68, 1.0) * pow(md, 40.0) * 0.22 * moonVis;
      sky += vec3(0.92, 0.95, 1.0) * smoothstep(0.99905, 0.99935, md) * 2.4 * moonVis;

      // soft wispy clouds on a virtual cloud plane
      float cloudCover = 0.0;
      if (elev > 0.0) {
        vec2 uv = dir.xz / (elev + 0.18);
        vec2 drift = vec2(uTime * 0.0045, uTime * 0.0016);
        float base = fbm(uv * 0.9 + drift);
        float detail = fbm(uv * 2.6 - drift * 1.7 + 5.3);
        float wisps = fbm(vec2(uv.x * 0.6, uv.y * 2.4) + drift * 0.6);
        float d = base * 0.62 + detail * 0.28 + wisps * 0.25;
        float cover = smoothstep(0.64, 0.9, d);
        cover *= smoothstep(0.02, 0.22, elev) * (1.0 - smoothstep(0.85, 1.0, elev) * 0.4);
        cloudCover = cover;
        float thick = smoothstep(0.72, 1.0, d);
        vec3 lit = mix(vec3(1.0), uNebulaColor, 0.35) * 1.05;
        lit = mix(mix(uZenithColor, vec3(0.45, 0.5, 0.7), 0.5) * 1.6, lit, uDay * (1.0 - uRiftFront * 0.5));
        vec3 shade = mix(vec3(0.82, 0.88, 1.0), uZenithColor, 0.22) * mix(0.35, 1.0, uDay * (1.0 - uRiftFront * 0.45));
        vec3 cloud = mix(lit, shade, thick * 0.5);
        cloud += vec3(1.0, 0.78, 0.5) * pow(sd, 8.0) * (0.5 - thick * 0.3) * sunVis;
        sky = mix(sky, cloud, cover * 0.92);
      }

      // =========================================================================
      // Giant Dimensional Sky Rift (pinned to far-plane sky dome behind all terrain/buildings)
      // Grows progressively larger across zones (uRiftScale) and transforms on endings (uRiftMode)
      // =========================================================================
      float rDot = dot(dir, uRiftDir);
      if (uRiftScale > 0.05 && rDot > -0.15 && elev > -0.05) {
        vec3 rRef = abs(uRiftDir.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 rRight = normalize(cross(uRiftDir, rRef));
        vec3 rUp = cross(rRight, uRiftDir);
        vec2 rp = vec2(dot(dir, rRight), dot(dir, rUp)) / (0.28 * max(uRiftScale, 0.08));
        // Bounding early-out so distant sky pixels skip FBM work
        if (dot(rp, rp) < 13.5) {
          float horizonMask = smoothstep(-0.02, 0.14, elev);
          // Asymmetric tear shape matching concept mockups: upper-left sweeping wing + center core + right violet chasm
          float ca = 0.90, sa = -0.43;
          vec2 q = vec2(ca * rp.x + sa * rp.y, -sa * rp.x + ca * rp.y);
          // Slight V-wing sweep on upper arms
          q.y -= 0.18 * abs(q.x) + 0.06 * q.x;
          float t = uTime;
          vec2 wq = q + 0.24 * vec2(rFbm(q * 1.4 + vec2(t * 0.07, -t * 0.05)) - 0.5,
                                    rFbm(q * 1.6 - vec2(t * 0.06,  t * 0.08)) - 0.5);
          // Main fissure distance (wider toward right void pocket, tapers on far left horn)
          float span = mix(1.45, 1.65, smoothstep(0.0, 1.0, rp.x * 0.5 + 0.5));
          vec2 e = vec2(wq.x / span, wq.y / mix(0.24, 0.58, smoothstep(-0.8, 0.9, rp.x)));
          float r = length(e);
          float ang = atan(e.y, e.x);
          float jag = (rFbm(vec2(ang * 2.4, t * 0.06) + wq * 1.35) - 0.5) * 0.62
                    + (vnoise(wq * 8.5 + t * 0.22) - 0.5) * 0.20;
          float edge = 1.0 + jag;
          float inside = smoothstep(edge, edge - 0.24, r);
          float core = smoothstep(edge * 0.68, 0.0, r);

          // Swirl and ridged plasma veins inside the tear
          float sw = rFbm(wq * 2.2 + vec2(t * 0.11, -t * 0.09) + rFbm(wq * 3.1 - t * 0.12) * 1.35);
          float ridge = pow(1.0 - abs(2.0 * rFbm(wq * 3.8 + vec2(-t * 0.15, t * 0.08)) - 1.0), 3.0);

          // Dramatic storm darkening around the tear + warm gold / arcane violet cloud under-lighting
          float stormEnv = exp(-max(r - edge * 0.7, 0.0) * 1.15) * horizonMask;
          sky = mix(sky, sky * 0.36 + vec3(0.03, 0.02, 0.06), stormEnv * 0.76 * (1.0 - min(uRiftMode, 1.0) * 0.65));
          // Volumetric cloud rim-lighting from the breach (gold left-center, purple chasm right)
          float sideGold = smoothstep(0.65, -0.75, rp.x);
          float sideViolet = smoothstep(-0.35, 0.85, rp.x);
          vec3 haloGold = vec3(1.0, 0.66, 0.24);
          vec3 haloViolet = vec3(0.56, 0.16, 0.98);
          float glowBand = exp(-max(r - edge, 0.0) * 1.9) * (1.0 - inside);
          sky += (haloGold * sideGold * 0.56 + haloViolet * sideViolet * 0.68) * (glowBand + cloudCover * stormEnv * 0.55) * horizonMask;

          // Interior palette: molten gold-white heart on center-left, deep cosmic void & magenta-violet swirl on right
          vec3 goldC = vec3(1.0, 0.64, 0.20);
          vec3 hotWhite = vec3(1.0, 0.94, 0.80);
          vec3 violetC = vec3(0.58, 0.20, 1.0);
          vec3 voidC = vec3(0.04, 0.012, 0.09);
          float energyMix = smoothstep(0.22, 0.84, sw * 0.78 + sideGold * 0.52 - sideViolet * 0.36 + core * 0.38);
          vec3 plasma = mix(violetC * 0.85, goldC * 1.15, energyMix);
          plasma = mix(plasma, hotWhite, clamp(core * core * (0.55 + 0.5 * sideGold) + ridge * 0.38, 0.0, 1.0));
          // Dark cosmic void eye on the right flank of the breach (just like the mockups)
          float voidEye = smoothstep(0.56, 0.14, length((rp - vec2(0.75, 0.20)) / vec2(0.68, 0.54))) * inside * (1.0 - core * 0.65);
          plasma = mix(plasma, voidC, voidEye * 0.90);
          plasma += (violetC * 0.85 + goldC * 0.65) * ridge * inside * 0.82;

          // Ending Mode 1 ("Shatter the Throne"): serene golden dawn aurora replacing the tear
          if (uRiftMode > 0.01 && uRiftMode <= 1.25) {
            float m1 = clamp(uRiftMode, 0.0, 1.0);
            vec3 dawnPlasma = mix(vec3(0.95, 0.76, 0.36), vec3(1.0, 0.96, 0.86), core * 0.8 + ridge * 0.4);
            plasma = mix(plasma, dawnPlasma, m1);
          }
          // Ending Mode 2 ("Claim the Anchor"): stabilized sovereign violet-gold cosmic crown
          if (uRiftMode > 1.01) {
            float m2 = clamp(uRiftMode - 1.0, 0.0, 1.0);
            vec3 sovPlasma = mix(vec3(0.48, 0.28, 0.96), vec3(1.0, 0.86, 0.48), core * 0.7 + sw * 0.5);
            plasma = mix(plasma, sovPlasma, m2);
          }

          // Floating shattered obsidian debris shards along the jagged tear rim
          float rimBand = smoothstep(edge + 0.58, edge + 0.04, r) * (1.0 - inside);
          float shardNoise = vnoise(vec2(ang * 7.5, r * 3.6) + 2.7 + vec2(t * 0.02, -t * 0.015));
          float shards = step(0.52, shardNoise) * rimBand * (1.0 - clamp(uRiftMode, 0.0, 1.0) * 0.75);
          float seam = smoothstep(0.085, 0.0, abs(shardNoise - 0.52)) * rimBand;

          vec3 riftCol = plasma * inside * (1.12 + core * 1.15);
          riftCol = mix(riftCol, voidC * 0.7, shards * 0.92);
          riftCol += (violetC * 1.45 + goldC * 0.45) * seam;
          riftCol += (haloGold * sideGold + haloViolet * sideViolet) * glowBand * 0.65;

          // Procedural lightning arcs crackling across the fissure on strike events
          float boltLight = 0.0;
          if (uRiftBolt > 0.01) {
            for (int k = 0; k < 4; k++) {
              float fk = float(k);
              float a0 = h1(uRiftSeed + fk * 3.17) * 6.2832;
              vec2 st = vec2(cos(a0) * span * 0.9, sin(a0) * 0.34);
              vec2 en = st + vec2(cos(a0) * (0.45 + h1(uRiftSeed + fk * 5.71) * 0.75),
                                  sin(a0) * 0.35 + (h1(uRiftSeed + fk * 2.3) - 0.5) * 0.65);
              float bd = rBolt(wq, st, en, uRiftSeed + fk * 11.3);
              boltLight += smoothstep(0.024, 0.0, bd) + 0.34 * exp(-bd * 24.0);
            }
          }
          riftCol += (hotWhite * 1.85 + violetC * 0.75) * boltLight * uRiftBolt;
          riftCol *= 1.0 + uRiftBolt * 0.52;

          float riftAlpha = clamp(inside * 0.96 + glowBand * 0.72 + shards * 0.85 + seam + boltLight * uRiftBolt, 0.0, 1.0) * horizonMask;
          sky = mix(sky, riftCol, riftAlpha);
        }
      }

      gl_FragColor = vec4(sky, 1.0);
    }`;

  // ---------------------------------------------------------------------------
  // Final pass: exposure -> ACES Filmic (same fit as Three.js) -> anime grade
  // ---------------------------------------------------------------------------
  const FinalShader = {
    uniforms: {
      tDiffuse: { value: null },
      uExposure: { value: EXPOSURE },
      uSat: { value: 1.16 },
      uVignette: { value: 0.22 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uExposure; uniform float uSat; uniform float uVignette;
      varying vec2 vUv;
      vec3 RRTAndODTFit(vec3 v) {
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return a / b;
      }
      vec3 ACESFilmic(vec3 color) {
        const mat3 ACESInputMat = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 ACESOutputMat = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        color *= uExposure / 0.6;
        color = ACESInputMat * color;
        color = RRTAndODTFit(color);
        color = ACESOutputMat * color;
        return clamp(color, 0.0, 1.0);
      }
      void main() {
        vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, vec3(0.0), vec3(12.0));
        c = ACESFilmic(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);                                   // vivid, anime-style saturation
        c += vec3(0.025, 0.012, -0.015) * smoothstep(0.5, 1.0, l);   // warm highlights
        c += vec3(-0.01, 0.0, 0.025) * (1.0 - smoothstep(0.0, 0.3, l)); // cool shadows
        vec2 d = vUv - 0.5;
        c *= 1.0 - uVignette * smoothstep(0.3, 0.9, dot(d, d) * 2.2);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`
  };

  Object.assign(GP, {
    // Replaces mmo_vfx.js's version (called from its initMMOWorld wrapper)
    initEpicVFX() {
      this.fxLow = FX_LOW;
      this._fpsWindow = [];
      if (!this._dotTex) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        this._dotTex = new THREE.CanvasTexture(c);
      }
      if (this.buildZoneParticles) this.buildZoneParticles();
      this.buildGenshinSky();
      this.setupGenshinLighting();
      this.setupHDRPipeline();
      if (pt !== null && !isNaN(parseFloat(pt))) this.setTimeOfDay(parseFloat(pt));
      this.applyDayNight(0);
      if (isTouch) this.renderer.setPixelRatio(Math.min(2.0, window.devicePixelRatio || 1));
    },

    addStarfield() { /* daytime sky: no stars */ },

    buildGenshinSky() {
      const U = this.skyUniforms;
      U.uSunDir = { value: SUN_DIR.clone() };
      U.uMoonDir = { value: SUN_DIR.clone().negate() };
      U.uFogColor = { value: new THREE.Color(window.MMO.ZONES[0].sky.fog) };
      U.uNight = { value: 0 };
      U.uDay = { value: 1 };
      U.uRiftDir = { value: new THREE.Vector3(0.08, 0.36, 0.93).normalize() };
      U.uRiftScale = { value: 0.95 };
      U.uRiftBolt = { value: 0.0 };
      U.uRiftSeed = { value: 1.0 };
      U.uRiftMode = { value: 0.0 };
      U.uRiftFront = { value: 0.0 };
      this._skyRift = { next: 1.6 + Math.random() * 2.0, bolt: 0, flick: 0, queue: 0, flashV: 0, scale: 0.95, mode: 0, targetScale: null, targetMode: null, targetDir: null };
      const mat = new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false
      });
      this.skyDome.material.dispose();
      this.skyDome.material = mat;
      this.skyDome.renderOrder = -1000;
      this.skyDome.frustumCulled = false;
      // start in the town palette
      const s = window.MMO.ZONES[0].sky;
      U.uHorizonColor.value.setHex(s.horizon);
      U.uZenithColor.value.setHex(s.zenith);
      U.uNebulaColor.value.setHex(s.nebula);
      this.scene.background = null;
    },

    setupGenshinLighting() {
      const r = this.renderer;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      // warm golden-hour key light
      const sun = this.sunLight;
      sun.color.setHex(0xffdcb0);
      sun.intensity = 2.15;
      const size = isTouch ? 1024 : 2048; // capped at 2048x2048
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      const d = isTouch ? 28 : 38;
      sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
      sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      this.sunOffset = { x: SUN_DIR.x * 70, y: SUN_DIR.y * 70, z: SUN_DIR.z * 70 };
      this.lastShadowAnchor.set(99999, 0, 99999); // force a re-anchor next frame
      // vibrant sky / ground bounce fill
      this.hemiLight.color.setHex(0x9cd2ff);
      this.hemiLight.groundColor.setHex(0x8a6a48);
      this.hemiLight.intensity = 0.95;
      // exponential distance fog tinted to the horizon haze
      const s = window.MMO.ZONES[0].sky;
      this.scene.fog.color.setHex(s.fog);
      this.scene.fog.density = s.density;
    },

    setupHDRPipeline() {
      this.composer = null;
      this.fxOn = false;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = EXPOSURE;
      if (FX_LOW || !THREE.EffectComposer || !THREE.UnrealBloomPass) return;
      try {
        const w = window.innerWidth, h = window.innerHeight;
        const pr = this.renderer.getPixelRatio();
        const gl = this.renderer.getContext();
        const hdr = !!(this.renderer.capabilities.isWebGL2 && (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')));
        const rtOpts = {
          minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
          type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType
        };
        let rt = null;
        if (this.renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
          try {
            rt = new THREE.WebGLMultisampleRenderTarget(w * pr, h * pr, rtOpts);
            // 2x MSAA on phones reporting 4 GB of memory or less (the multisampled buffer is the largest render target)
            const lowMem = isTouch && navigator.deviceMemory && navigator.deviceMemory <= 4;
            rt.samples = Math.min(lowMem ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES) || 4);
          } catch (e) { rt = null; }
        }
        if (!rt) rt = new THREE.WebGLRenderTarget(w * pr, h * pr, rtOpts);
        this.composer = new THREE.EffectComposer(this.renderer, rt);
        this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
        // HDR scene: threshold 1.0 means only true highlights (sun disk, spells, emissives) glow
        this.bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w * 0.5, h * 0.5), 0.55, 0.42, hdr ? 1.15 : 0.94);
        this.composer.addPass(this.bloomPass);
        this.finalPass = new THREE.ShaderPass(FinalShader);
        this.composer.addPass(this.finalPass);
        this.hdrPipeline = hdr;
        this.fxOn = true;
        window.addEventListener('resize', () => {
          if (!this.composer) return;
          const rpr = this.renderer.getPixelRatio();
          if (this.composer.setPixelRatio) this.composer.setPixelRatio(rpr);
          this.composer.setSize(window.innerWidth, window.innerHeight);
          const bm = this._bloomScale || 0.5;
          if (this.bloomPass) this.bloomPass.setSize(window.innerWidth * 0.5 * bm, window.innerHeight * 0.5 * bm);
        });
      } catch (e) {
        console.warn('[VFX] HDR pipeline unavailable, using direct ACES', e);
        this.composer = null;
        this.fxOn = false;
      }
    },

    // =========================================================================
    // DAY-NIGHT CYCLE — one shared clock (Date.now) so every hero in a room sees
    // the same time of day. 20 real minutes per day. ?time=0..1 or
    // game.setTimeOfDay(t) freezes it (0.25 sunrise, 0.5 noon, 0.75 sunset, 0 midnight).
    // =========================================================================
    setTimeOfDay(t) { this._forcedTime = (t === null || t === undefined) ? undefined : ((t % 1) + 1) % 1; },

    timeOfDay() {
      if (this._forcedTime !== undefined) return this._forcedTime;
      return ((Date.now() / DAY_MS) + 0.27) % 1;
    },

    applyDayNight(dt) {
      if (!this.skyUniforms || !this.skyUniforms.uSunDir || this.cutsceneActive) return;
      const t = this.timeOfDay();
      const a = t * Math.PI * 2 - Math.PI / 2;            // 0.25 -> sunrise, 0.5 -> noon, 0.75 -> sunset
      const sun = _v.set(Math.cos(a) * 0.86, Math.sin(a) * 0.9, 0.42).normalize();
      sun.applyAxisAngle(_up, 0.35);
      const moon = _v2.set(-sun.x * 0.9, -sun.y, -sun.z * 0.6 + 0.25).normalize();
      const sm = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
      const day = sm(-0.1, 0.2, sun.y);
      const night = 1 - sm(-0.2, 0.04, sun.y);
      const golden = (1 - sm(0.06, 0.42, sun.y)) * sm(-0.14, 0.02, sun.y);
      const zs = this.zoneSky || {
        horizon: new THREE.Color(window.MMO.ZONES[0].sky.horizon), zenith: new THREE.Color(window.MMO.ZONES[0].sky.zenith),
        nebula: new THREE.Color(window.MMO.ZONES[0].sky.nebula), fog: new THREE.Color(window.MMO.ZONES[0].sky.fog), density: window.MMO.ZONES[0].sky.density
      };
      const U = this.skyUniforms;
      // horizon: noon pale-blue -> golden-hour zone colour -> deep twilight
      _c1.copy(zs.horizon).lerp(C.noonHorizon, 0.55 * (1 - golden)).lerp(C.sunsetHot, golden * 0.28 * (t > 0.5 ? 1 : 0.5));
      _c2.copy(C.nightHorizon).lerp(zs.horizon, 0.12);
      U.uHorizonColor.value.copy(_c2).lerp(_c1, day);
      _c1.copy(zs.zenith).multiplyScalar(1.04);
      U.uZenithColor.value.copy(C.nightZenith).lerp(_c1, day);
      U.uNebulaColor.value.copy(C.nightCloud).lerp(zs.nebula, day);
      U.uSunDir.value.copy(sun);
      U.uMoonDir.value.copy(moon);
      U.uNight.value = night;
      U.uDay.value = day;
      // fog follows the sky
      _c1.copy(zs.fog).lerp(C.goldenFog, golden * 0.35);
      this.scene.fog.color.copy(C.nightFog).lerp(_c1, day);
      this.scene.fog.density = zs.density * (1 + night * 0.12);
      U.uFogColor.value.copy(this.scene.fog.color);
      // key light: sun by day, cool moonlight by night (re-aimed every ~0.4 s to avoid shadow crawl)
      const sunUp = sun.y > -0.02;
      const keyDir = sunUp ? sun : moon;
      this._dnLightT = (this._dnLightT || 0) + (dt || 0);
      if (!this._keyDir || this._dnLightT > 0.4 || sunUp !== this._keyWasSun) {
        this._dnLightT = 0;
        this._keyWasSun = sunUp;
        this._keyDir = (this._keyDir || new THREE.Vector3()).copy(keyDir);
        this.sunOffset = { x: keyDir.x * 70, y: Math.max(8, keyDir.y * 70), z: keyDir.z * 70 };
        const ty = this._camTerrY || 0;
        this.sunLight.position.set(this.player.pos.x + this.sunOffset.x, this.sunOffset.y + ty, this.player.pos.z + this.sunOffset.z);
        this.sunLight.target.position.set(this.player.pos.x, ty, this.player.pos.z);
        this.sunLight.target.updateMatrixWorld();
        this.lastShadowAnchor.copy(this.player.pos);
      }
      if (sunUp) {
        this.sunLight.color.copy(C.noonSun).lerp(C.goldenSun, golden);
        this.sunLight.intensity = 2.35 * (0.55 + 0.45 * sm(0.0, 0.55, sun.y)) * sm(-0.02, 0.06, sun.y) + 0.0001;
      } else {
        this.sunLight.color.copy(C.moonLight);
        this.sunLight.intensity = 0.55 * sm(-0.02, 0.15, moon.y);
      }
      this.hemiLight.color.copy(C.nightSkyFill).lerp(C.daySkyFill, day);
      this.hemiLight.groundColor.copy(C.nightGroundFill).lerp(C.dayGroundFill, day);
      this.hemiLight.intensity = 0.42 + 0.53 * day;
      const G = this.groundUniforms;
      if (G && G.uRimColor) G.uRimColor.value.copy(C.nightRim).lerp(C.goldenRim, day);
      const exposure = EXPOSURE + night * 0.22;
      if (this.finalPass) this.finalPass.uniforms.uExposure.value = exposure;
      this.renderer.toneMappingExposure = exposure;
      const st = this._superSkyTint;
      if (st && st.strength > 0.001) {
        const k = Math.min(1, Math.max(0, st.strength));
        U.uHorizonColor.value.lerp(st.horizon, k);
        U.uZenithColor.value.lerp(st.zenith, k);
        this.scene.fog.color.lerp(st.fog, k);
        U.uFogColor.value.copy(this.scene.fog.color);
        this.sunLight.intensity *= (1 - 0.35 * k);
      }
      // Sky rift progression + lightning pulse across zones & front-end screens
      this.updateSkyRift(dt);
      // HUD clock
      const mins = Math.floor(t * 24 * 60);
      const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(mins % 60).padStart(2, '0');
      this.timeLabel = `${sunUp ? '☀' : '☾'} ${hh}:${mm}`;
    },

    triggerSkyRiftStrike(strength) {
      const R = this._skyRift, U = this.skyUniforms;
      if (!R || !U || !U.uRiftSeed) return;
      U.uRiftSeed.value = Math.random() * 1000;
      const k = Math.max(0.35, Math.min(1.4, strength || 1.0));
      R.bolt = k;
      R.flick = 0.14;
      R.flashV = Math.max(R.flashV || 0, k);
      if (this.feStrike) this.feStrike(k);
    },

    setSkyRiftState(opts) {
      const R = this._skyRift;
      if (!R || !opts) return;
      if ('scale' in opts) R.targetScale = opts.scale;
      if ('mode' in opts) R.targetMode = opts.mode;
      if ('dir' in opts) R.targetDir = opts.dir ? opts.dir.clone().normalize() : null;
    },

    updateSkyRift(dt) {
      const R = this._skyRift, U = this.skyUniforms;
      if (!R || !U || !U.uRiftDir) return;
      const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const noFlash = document.body.classList.contains('cr-noflash') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const front = !!(this.feFrontOn && this.feFrontOn());
      U.uRiftFront.value += ((front ? 1.0 : 0.0) - U.uRiftFront.value) * Math.min(1, stepDt * 4.0);

      // Zone-based sky rift growth curve across Zones 1..8 (Citadel towers across the sky)
      const ZONE_SCALE = {
        ashenvale_bastion: 0.56,
        meadows: 0.56,
        whisperwood: 0.72,
        catacombs: 0.88,
        badlands: 1.04,
        frostpeak: 1.22,
        breach: 1.42,
        infernal: 1.64,
        citadel: 1.88
      };
      const endChoice = this.mmoState && this.mmoState.endingChoice;
      const defaultMode = endChoice === 'shatter' ? 1.0 : (endChoice === 'anchor' ? 2.0 : 0.0);
      const wantMode = R.targetMode !== null && R.targetMode !== undefined ? R.targetMode : defaultMode;
      R.mode += (wantMode - R.mode) * Math.min(1, stepDt * 1.4);
      U.uRiftMode.value = R.mode;

      const zoneKey = this._storyZoneOverride || this.currentZone || 'meadows';
      const wantScale = R.targetScale !== null && R.targetScale !== undefined
        ? R.targetScale
        : (front ? 1.08 : (ZONE_SCALE[zoneKey] || 0.62));
      R.scale += (wantScale - R.scale) * Math.min(1, stepDt * 1.8);
      U.uRiftScale.value = R.scale;

      // Aim direction: pinned above village rooftops/towers on front-end, or toward Citadel / Ignaroth breach in-world
      if (front && this.camera) {
        const portrait = window.innerHeight > window.innerWidth;
        this._riftFwd = this._riftFwd || new THREE.Vector3();
        this._riftRight = this._riftRight || new THREE.Vector3();
        this._riftUp = this._riftUp || new THREE.Vector3();
        this.camera.getWorldDirection(this._riftFwd);
        this._riftRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        this._riftUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
        _v2.copy(this._riftFwd)
          .addScaledVector(this._riftRight, portrait ? 0.02 : 0.14)
          .addScaledVector(this._riftUp, portrait ? 0.30 : 0.24)
          .normalize();
        U.uRiftDir.value.copy(_v2);
      } else if (R.targetDir) {
        U.uRiftDir.value.lerp(R.targetDir, Math.min(1, stepDt * 3.0)).normalize();
      } else if (this.player) {
        const px = this.player.pos.x, pz = this.player.pos.z;
        let tx = 60 - px, tz = 1300 - pz;
        if (Math.hypot(tx, tz) < 25) { tx = 0; tz = 1; }
        const len = Math.hypot(tx, tz) || 1;
        const elev = Math.min(0.62, 0.30 + R.scale * 0.09);
        _v2.set(tx / len, elev, tz / len).normalize();
        U.uRiftDir.value.lerp(_v2, Math.min(1, stepDt * 1.5)).normalize();
      }

      // Randomized lightning cadence (3-6s, 30% chance of double-flash)
      if (!noFlash && R.mode < 0.8) {
        R.next -= stepDt;
        if (R.next <= 0) {
          R.next = 3.0 + Math.random() * 3.0;
          this.triggerSkyRiftStrike(1.0);
          if (Math.random() < 0.3) R.queue = 0.17 + Math.random() * 0.1;
        }
        if (R.queue > 0) {
          R.queue -= stepDt;
          if (R.queue <= 0) this.triggerSkyRiftStrike(0.75);
        }
      }
      if (R.bolt > 0) {
        R.bolt = Math.max(0, R.bolt - stepDt * 3.2);
        R.flick = Math.max(0, R.flick - stepDt);
        U.uRiftBolt.value = R.bolt * (R.flick > 0 ? 0.55 + Math.random() * 0.45 : 1.0);
      } else {
        U.uRiftBolt.value = 0.0;
      }
      if (R.flashV > 0) {
        R.flashV = Math.max(U.uRiftBolt.value, R.flashV - stepDt * 3.0);
        if (front && R.flashV > 0.01) {
          if (this.hemiLight) this.hemiLight.intensity += R.flashV * 0.85;
          if (this.sunLight) this.sunLight.intensity += R.flashV * 0.65;
        }
      }
    },

    // HDR path: materials render linear (no tone mapping) and the final pass applies ACES.
    // Fallback (phones / slow GPUs): renderer applies ACES directly in each material.
    renderFrame() {
      if (this.skyUniforms && this.skyUniforms.uTime && this.cutsceneActive) {
        const now = performance.now(), dt = this._skyT0 ? Math.min(0.05, (now - this._skyT0) / 1000) : 0.016;
        this._skyT0 = now;
        this.skyUniforms.uTime.value += dt;
        this.updateSkyRift(dt);
      }
      const r = this.renderer;
      if (this.composer && this.fxOn) {
        if (r.toneMapping !== THREE.NoToneMapping) r.toneMapping = THREE.NoToneMapping;
        this.composer.render();
      } else {
        if (r.toneMapping !== THREE.ACESFilmicToneMapping) {
          r.toneMapping = THREE.ACESFilmicToneMapping;
          r.toneMappingExposure = EXPOSURE;
        }
        r.render(this.scene, this.camera);
      }
    }
  });

  const origUpdate = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    origUpdate.call(this, dt);
    this.applyDayNight(dt);
  };
})();
