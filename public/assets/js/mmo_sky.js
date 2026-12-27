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
  const lowMemMobile = isTouch && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
  let savedGfxQ = null;
  try { savedGfxQ = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
  const mobileSkipPost = FX_LOW || (isTouch && savedGfxQ !== 'medium' && savedGfxQ !== 'high');

  // Sun direction shared by the sky disk and the shadow-casting light (golden hour, ~28° up)
  const SUN_DIR = new THREE.Vector3(0.48, 0.47, 0.74).normalize();
  // Permanent Northern sky-dome coordinates for the Chrono-Rift (world-locked, never tracks camera)
  const FIXED_SKY_RIFT_DIR = new THREE.Vector3(-0.12, 0.31, 0.943).normalize();
  const EXPOSURE = 1.05;
  const lightRight = new THREE.Vector3(), lightUp = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0,1,0), lightAxis = new THREE.Vector3();
  const DAY_MS = 20 * 60 * 1000;
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  // Keep the lighting continuous at zone edges. Multiply existing ground
  // textures in linear space, without generating a material per region.
  const climate = {
    catacombs: { haze:0x839fa9, key:0xffe4bc, rock:0x9facba, dust:0xdde7c3, mist:.40 },
    badlands:  { haze:0xe3a378, key:0xffbd75, rock:0xcc897a, dust:0xffebc0, mist:.28 },
    frostpeak: { haze:0xc5dbee, key:0xfff3de, rock:0x9fbddd, dust:0xfffcff, mist:.48 },
    breach:    { haze:0x9f96ce, key:0xd3ceff, rock:0x9995cb, dust:0xbaf3ff, mist:.39 },
    infernal:  { haze:0xb77469, key:0xff995f, rock:0x9b7e89, dust:0xffba8b, mist:.42 },
    citadel:   { haze:0xb5adce, key:0xffdc9a, rock:0xa79dbd, dust:0xfff0c6, mist:.34 }
  };
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const C = {
    clearBlue: new THREE.Color(0x2153a3), noonHorizon: new THREE.Color(0xbfe0ff), sunsetHot: new THREE.Color(0xff7a3c),
    nightHorizon: new THREE.Color(0x253455), nightZenith: new THREE.Color(0x060d21), nightCloud: new THREE.Color(0x7688bd),
    nightFog: new THREE.Color(0x1d2a43), goldenFog: new THREE.Color(0xf0c090),
    noonSun: new THREE.Color(0xfff3e0), goldenSun: new THREE.Color(0xffb26a), moonLight: new THREE.Color(0xb2ccff),
    daySkyFill: new THREE.Color(0x9cd2ff), nightSkyFill: new THREE.Color(0x5c80c4),
    dayGroundFill: new THREE.Color(0x8a6a48), nightGroundFill: new THREE.Color(0x344362),
    goldenRim: new THREE.Color(0xffd9a8), nightRim: new THREE.Color(0x9cbcff)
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
    // The driver must not see how long these loops are: it unrolls a fixed length at each of the thirty places
    // the noise is used, and needs four seconds to compile this one shader instead of under two.
    #if __VERSION__ >= 300
      #define TURNS(n) (cameraPosition.y > 1e9 ? 0 : n)
    #else
      #define TURNS(n) n
    #endif
    float fbm(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
      #ifdef SKY_LOW
        for (int i = 0; i < TURNS(3); i++) { s += a * vnoise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
      #else
        for (int i = 0; i < TURNS(5); i++) { s += a * vnoise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
      #endif
      return s;
    }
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
          float n = 1.0 - abs(2.0 * vnoise(p) - 1.0);
          n = n * n;
          s += a * n * w;
          w = clamp(n * 1.6, 0.25, 1.0);
          p = r * p * 2.13 + vec2(4.7, 9.1);
          a *= 0.5;
        }
      #else
        for (int i = 0; i < TURNS(4); i++) {
          float n = 1.0 - abs(2.0 * vnoise(p) - 1.0);
          n = n * n;
          s += a * n * w;
          w = clamp(n * 1.6, 0.25, 1.0);
          p = r * p * 2.13 + vec2(4.7, 9.1);
          a *= 0.5;
        }
      #endif
      return s;
    }
    float rBolt(vec2 p, vec2 a, vec2 b, float seed) {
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

    #ifdef SKY_NIGHT
    uniform sampler2D uNightTex;
    vec3 starTint(float k) {
      return k < 0.55 ? mix(vec3(0.66, 0.79, 1.0), vec3(0.96, 0.97, 1.0), k / 0.55)
                      : mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.70, 0.46), pow((k - 0.55) / 0.45, 2.0));
    }
    vec3 starLayer(vec2 p, float pixel, float cut, float size, float gain, float twinkle) {
      vec2 c = floor(p);
      float seed = hash12(c);
      if (seed < cut) return vec3(0.0);
      vec2 o = vec2(hash12(c + 17.0), hash12(c + 41.0)) * 0.46 + 0.27;
      float mag = pow(hash12(c + 71.0), 3.0);
      float d = length(fract(p) - o), R = size * (0.75 + 1.3 * mag);
      float s = (1.0 - smoothstep(0.0, min(R + pixel, 0.27), d)) * (0.22 + 1.5 * mag);
      s *= 1.0 - twinkle * (0.5 + 0.5 * sin(uTime * (1.3 + 3.0 * mag) + seed * 700.0));
      return starTint(hash12(c + 5.0)) * s * gain;
    }
    #endif

    __PAINT__
    void main() {
      vec3 dir = normalize(vDir);
      float elev = dir.y;
      float h = clamp(elev, 0.0, 1.0);

      // golden horizon -> azure zenith
      vec3 sky = mix(uHorizonColor, uZenithColor, 1.0 - pow(1.0 - h, 3.15));
      // warm haze hugging the horizon, a little deeper below it
      float band = exp(-abs(elev) * 11.0);
      sky = mix(sky, uHorizonColor * 1.1, band * 0.5);
      // Carry a little of the actual aerial haze up into the sky.
      sky = mix(sky, uFogColor, 0.34 * band);
      if (elev < 0.0) sky = mix(sky, uFogColor, smoothstep(0.0, 0.18, -elev));
      // On Title/Hero Select, deepen sky toward atmospheric twilight dusk so the glowing rift & rooftops pop
      if (uRiftFront > 0.01) {
        vec3 dusk = mix(vec3(0.11, 0.13, 0.21), vec3(0.035, 0.045, 0.095), smoothstep(-0.02, 0.55, h));
        sky = mix(sky, dusk, uRiftFront * 0.68);
      }

      // sun: broad warm glow + halo + HDR disk (only the disk exceeds 1.0 -> blooms)
      float sd = max(dot(dir, uSunDir), 0.0);
      float sunVis = smoothstep(-0.08, 0.03, uSunDir.y) * (1.0 - uRiftFront * 0.55);
      float twilight = (1.0 - smoothstep(0.0, 0.34, abs(uSunDir.y))) * (1.0 - uRiftFront);
      #ifdef SKY_PAINT
      // painted: the glow is laid over the sky, not added to it, so the sunset keeps its colour
      sky = mix(sky, mix(vec3(1.0, 0.97, 0.86), vec3(1.0, 0.72, 0.36), twilight), sunVis * (0.55 * pow(sd, 10.0) + 0.35 * band * pow(sd, 3.0)));
      sky += vec3(1.0, 0.88, 0.62) * pow(sd, 120.0) * 0.45 * sunVis;
      #else
      sky += vec3(0.85, 0.235, 0.075) * twilight * exp(-abs(elev) * 5.5) * (0.07 + 0.82 * sd * sd);
      sky += mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.52, 0.21), twilight) * pow(sd, 12.0) * 0.24 * sunVis;
      sky += vec3(1.0, 0.86, 0.62) * pow(sd, 90.0) * 0.5 * sunVis;
      // luminous sun-side horizon: crosses the bloom threshold for a soft dreamy halo
      sky += vec3(1.0, 0.84, 0.6) * band * pow(sd, 3.0) * 0.55 * sunVis;
      #endif
      sky += vec3(1.0, 0.95, 0.82) * smoothstep(0.99935, 0.99965, sd) * 5.0 * sunVis * step(-0.02, elev);

      // A continuous stereographic projection avoids the square facets of
      // 3D grid stars. Each point fades to zero before reaching its cell edge.
      vec2 stars = dir.xz * (105.0 / (1.0 + h));
      #if __VERSION__ >= 300
        float pixel = clamp(fwidth(stars.x) * 0.52, 0.025, 0.16);
      #else
        float pixel = 0.095;
      #endif
      #ifdef SKY_NIGHT
      // Three magnitudes of stars over a baked Milky Way (buildNightSky). The faint layer crowds the band.
      float nightK = max(uNight, uRiftFront * 0.55);
      if (nightK > 0.01 && elev > 0.0) {
        float air = smoothstep(0.0, 0.34, elev);
        vec4 mw = texture2D(uNightTex, dir.xz / (1.0 + h) * 0.5 + 0.5);
        vec3 way = mw.rgb * mw.rgb;
        sky *= 1.0 - 0.36 * nightK * smoothstep(0.02, 0.55, h) * (1.0 - uRiftFront);
        sky += way * 1.05 * smoothstep(0.0, 0.20, elev) * nightK;
        sky += starLayer(stars * 2.1, pixel * 1.6, 0.86 - 0.52 * mw.a, 0.040, 0.95, 0.0) * air * nightK;
        sky += starLayer(stars + 31.7, pixel, 0.945 - 0.060 * mw.a, 0.055, 1.35, 0.16) * air * nightK;
        // a handful of bright ones with a soft halo
        vec2 bs = stars * 0.115 + 7.3, bc = floor(bs);
        float bseed = hash12(bc + 3.1);
        if (bseed > 0.80) {
          vec2 bo = vec2(hash12(bc + 11.0), hash12(bc + 23.0)) * 0.5 + 0.25;
          float bd = length(fract(bs) - bo) * 8.7, bm = smoothstep(0.80, 1.0, bseed);
          float tw = 0.86 + 0.14 * sin(uTime * (1.1 + bm * 2.3) + bseed * 900.0) * (1.4 - air);
          float bg = (1.0 - smoothstep(0.05, 0.10 + pixel, bd)) * (1.6 + 2.2 * bm) + exp(-bd * 5.5) * 0.20 + exp(-bd * 1.7) * 0.022;
          sky += starTint(hash12(bc + 5.0)) * bg * tw * smoothstep(3.0, 1.2, bd) * air * nightK;
        }
        // one meteor every twenty seconds or so
        float ms = floor(uTime / 19.0), mt = fract(uTime / 19.0) * 19.0;
        if (mt < 0.9) {
          vec2 ma = (vec2(hash12(vec2(ms, 1.0)), hash12(vec2(ms, 2.0))) - 0.5) * 1.1;
          float mr = hash12(vec2(ms, 3.0)) * 6.2832;
          vec2 mv = vec2(cos(mr), sin(mr)), mp = dir.xz / (1.0 + h) - ma - mv * mt * 0.62;
          float along = -dot(mp, mv), off = abs(dot(mp, vec2(-mv.y, mv.x)));
          float tail = step(0.0, along) * exp(-along * 13.0) * (1.0 - smoothstep(0.0006, 0.0022, off));
          sky += vec3(0.80, 0.92, 1.0) * tail * 1.5 * sin(mt / 0.9 * 3.14159) * air * nightK;
        }
      }
      #else
      if ((uNight > 0.01 || uRiftFront > 0.01) && elev > 0.0) {
        vec2 cell = floor(stars);
        float seed = hash12(cell);
        if (seed > 0.965) {
          vec2 offset = fract(vec2(seed * 987.0, seed * 4651.0)) * 0.46 + 0.27;
          float d = length(fract(stars) - offset);
          float mag = smoothstep(0.965, 1.0, seed);
          float radius = mix(0.035, 0.115, mag);
          float star = 1.0 - smoothstep(0.0, radius + pixel, d);
          star *= (0.12 + 1.65 * mag * mag) * (0.91 + 0.09 * sin(uTime * 1.7 + seed * 700.0));
          sky += mix(vec3(0.7,0.83,1.0),vec3(1.0,0.88,0.73),offset.x) * star
               * smoothstep(0.045, 0.38, elev) * max(uNight, uRiftFront * 0.55);
        }
      }
      #endif
      float md = max(dot(dir, uMoonDir), 0.0);
      float moonVis = uNight * smoothstep(-0.02, 0.05, elev);
      sky += vec3(0.55, 0.68, 1.0) * (pow(md, 25.0) * 0.058 + pow(md, 240.0) * 0.19) * moonVis;
      #ifdef SKY_NIGHT
      if (md > 0.9988 && moonVis > 0.0) {
        // A real disc: seas, rays, a darker limb. It covers the stars behind it.
        vec3 mR = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.001))), mU = cross(mR, uMoonDir);
        vec2 mp = vec2(dot(dir, mR), dot(dir, mU)) / 0.0385;
        float mr = length(mp), disc = 1.0 - smoothstep(0.965, 1.0, mr);
        vec2 sp = mp * (1.0 + 0.22 * mr * mr);
        float seas = smoothstep(0.40, 0.66, fbm(sp * 1.55 + vec2(4.3, 9.1)));
        float pits = fbm(sp * 6.5 + 2.7);
        float ray = pow(max(0.0, 1.0 - length(sp - vec2(0.12, -0.55)) * 2.3), 2.0);
        float lum = mix(1.0, 0.50, seas) * (0.76 + 0.48 * pits) + ray * 0.30;
        lum *= mix(0.62, 1.0, sqrt(max(0.0, 1.0 - min(mr * mr, 1.0))));
        sky = mix(sky, mix(vec3(0.80, 0.86, 1.0), vec3(1.0, 0.97, 0.90), clamp(lum, 0.0, 1.0)) * lum * 1.45, disc * moonVis);
      }
      #else
      sky += vec3(0.92, 0.95, 1.0) * smoothstep(0.99957, 0.99968, md) * 2.4 * moonVis;
      #endif

      // =========================================================================
      // Chiaroscuro Organic Sky Rift (permanently fixed in Northern Sky BEFORE clouds)
      // Nested organic tear -> deep cosmic void -> furnace plasma -> dark overhanging storm cliffs
      // =========================================================================
      float dayAtmo = uDay * (1.0 - uRiftFront * 0.88);
      vec3 skyBeforeRift = sky;
      float stormField = 0.0;
      float riftGoldSide = 0.0;
      float riftVioletSide = 0.0;
      float riftCoreMask = 0.0;
      float riftGlowScatter = 0.0;
      float rDot = dot(dir, uRiftDir);
      if (uRiftScale > 0.05 && rDot > 0.0 && elev > -0.05) {
        vec3 rRef = abs(uRiftDir.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 rRight = normalize(cross(uRiftDir, rRef));
        vec3 rUp = cross(rRight, uRiftDir);
        vec2 rp = vec2(dot(dir, rRight), dot(dir, rUp)) / (0.30 * max(uRiftScale, 0.08));
        float horizonMask = smoothstep(-0.02, 0.14, elev);

        // Wide atmospheric storm anvil envelope feeds directly into the sky cloud deck
        stormField = exp(-length(rp / vec2(2.8, 1.45)) * 1.05) * horizonMask;
        riftGoldSide = smoothstep(0.60, -0.75, rp.x);
        riftVioletSide = smoothstep(-0.35, 0.85, rp.x);

        // Deepen brooding sky behind storm clouds near the wound (with daytime Rayleigh lift)
        vec3 broodCol = mix(vec3(0.016, 0.014, 0.036), uZenithColor * 0.28 + vec3(0.05, 0.07, 0.14), dayAtmo);
        sky = mix(sky, sky * mix(0.36, 0.56, dayAtmo) + broodCol, stormField * mix(0.80, 0.46, dayAtmo) * (1.0 - min(uRiftMode, 1.0) * 0.65));

        // Match the shaded hemisphere to untouched sky at the tangent.
        // Feather the expensive detail pass independently of the cloud bank.
        float forwardFade = smoothstep(0.0, 0.43, rDot);
        float radiusSq = dot(rp, rp);
        if (radiusSq < 14.0) {
          vec3 bank = sky;
          float edge = 1.0 - smoothstep(8.0, 14.0, radiusSq);
          float t = uTime;
          // Diagonal sweep + natural crescent arch
          float ca = 0.94, sa = -0.34;
          vec2 q = vec2(ca * rp.x + sa * rp.y, -sa * rp.x + ca * rp.y);
          q.y -= 0.045 * q.x * q.x;

          // Two-stage nested organic domain warp (desktop); single warp under SKY_LOW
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

          // Asymmetric canyon width: thin smoky left horn -> molten center -> wide dark right abyss
          float halfH = mix(0.11, 0.30, smoothstep(-1.45, -0.15, wq.x)) + 0.18 * smoothstep(-0.20, 0.65, wq.x);
          halfH *= 1.0 - smoothstep(0.65, 1.45, wq.x) * 0.78;
          halfH *= smoothstep(-1.58, -1.20, wq.x);

          float crag = ridgeFbm(wq * 3.2 + vec2(t * 0.04, -t * 0.03));
          float distY = abs(wq.y) / max(halfH * (0.58 + crag * 0.78), 0.02);
          float endEnv = smoothstep(-1.62, -1.25, wq.x) * (1.0 - smoothstep(1.10, 1.48, wq.x));

          float tearMask = smoothstep(1.05, 0.62, distY) * endEnv;
          float coreMask = smoothstep(0.68, 0.08, distY) * endEnv;

          // Deep chiaroscuro palette: dark ink void + rich moody indigo/violet + molten ember-amber + crisp corona filaments
          vec3 voidBase = vec3(0.008, 0.004, 0.018);
          #ifndef SKY_LOW
            float starGrid = hash12(floor(wq * 92.0));
            float starDot = smoothstep(0.9942, 1.0, starGrid) * (0.5 + 0.5 * sin(t * 2.2 + starGrid * 40.0));
            voidBase += vec3(0.86, 0.90, 1.0) * starDot * 1.15;
          #endif

          float flow = rFbm(wq * 2.6 + vec2(t * 0.11, -t * 0.08) + crag * 0.85);
          float corona = pow(ridgeFbm(wq * 3.6 + vec2(-t * 0.14, t * 0.10)), 3.2);
          vec3 emberRust = vec3(0.52, 0.16, 0.03);
          vec3 goldPlasma = vec3(1.0, 0.56, 0.14);
          vec3 whiteHot = vec3(1.0, 0.93, 0.76);
          vec3 deepViolet = vec3(0.24, 0.055, 0.50);

          float chasmSwirl = smoothstep(0.32, 0.86, flow * 0.72 + crag * 0.35);
          vec3 voidChasm = mix(voidBase, deepViolet * 1.25, chasmSwirl * (0.45 + 0.55 * riftVioletSide));
          // Deep dark abyssal vortex eye inside right flank (softened by daytime aerial scatter)
          float voidEye = smoothstep(0.36, 0.08, length((wq - vec2(0.62, 0.14)) / vec2(1.2, 0.85)));
          vec3 voidDark = mix(vec3(0.006, 0.003, 0.015), uZenithColor * 0.16 + vec3(0.03, 0.04, 0.10), dayAtmo * 0.68);
          voidChasm = mix(voidChasm, voidDark, voidEye * 0.94);

          // Left-center furnace with dark shadowed pockets preserving high contrast
          float goldHeart = clamp(riftGoldSide * (0.42 + 0.58 * flow) + corona * 0.80, 0.0, 1.0);
          vec3 furnace = mix(emberRust, goldPlasma * (1.05 + corona * 0.95), smoothstep(0.28, 0.82, goldHeart));
          vec3 interior = mix(voidChasm, furnace, smoothstep(0.24, 0.76, goldHeart));
          float filament = pow(corona, 1.45) * (0.45 + 0.55 * riftGoldSide) + coreMask * 0.35 * riftGoldSide * flow;
          interior = mix(interior, whiteHot * 1.55, clamp(filament * (1.0 - voidEye * 0.9), 0.0, 1.0));

          // Ending Mode 1 ("Shatter the Throne"): serene golden dawn aurora
          if (uRiftMode > 0.01 && uRiftMode <= 1.25) {
            float m1 = clamp(uRiftMode, 0.0, 1.0);
            vec3 dawnCol = mix(vec3(0.92, 0.72, 0.30), vec3(1.0, 0.96, 0.86), clamp(flow * 0.55 + corona * 0.65, 0.0, 1.0));
            interior = mix(interior, dawnCol * 1.22, m1);
          }
          // Ending Mode 2 ("Claim the Anchor"): sovereign royal violet-gold crown
          if (uRiftMode > 1.01) {
            float m2 = clamp(uRiftMode - 1.0, 0.0, 1.0);
            vec3 sovCol = mix(vec3(0.32, 0.12, 0.68), vec3(1.0, 0.84, 0.44), clamp(corona * 0.8 + flow * 0.35, 0.0, 1.0));
            interior = mix(interior, sovCol * 1.28, m2);
          }

          // Dark jagged torn-sky / anvil-cloud overhangs IN FRONT of the fire & backlit by it
          #ifdef SKY_LOW
            float cliffN = rFbm(wq * 2.4 + vec2(0.7, -0.4)) * 0.62 + crag * 0.38;
          #else
            float cliffN = rFbm(wq * 2.4 + vec2(0.7, -0.4)) * 0.62 + ridgeFbm(wq * 4.8) * 0.38;
          #endif
          float wallBias = smoothstep(0.38, 0.96, distY);
          float cliffVal = cliffN * (0.68 + 0.44 * wallBias);
          float overhang = smoothstep(0.47, 0.61, cliffVal) * smoothstep(1.38, 0.34, distY) * endEnv * (1.0 - min(uRiftMode, 1.0) * 0.75);
          float rimLip = smoothstep(0.41, 0.49, cliffVal) * smoothstep(0.58, 0.49, cliffVal) * smoothstep(1.26, 0.30, distY) * endEnv;

          vec3 rimBacklight = mix(deepViolet * 1.7, whiteHot * 1.5 + goldPlasma * 0.4, riftGoldSide);
          vec3 compCol = mix(sky, interior * (1.0 + uRiftBolt * 0.45), tearMask * horizonMask);
          // Composite foreground dark storm/rock overhangs cleanly over the interior glow
          vec3 cliffCol = mix(vec3(0.020, 0.018, 0.034), uZenithColor * 0.30 + vec3(0.05, 0.075, 0.14), dayAtmo * 0.72);
          compCol = mix(compCol, cliffCol, overhang * horizonMask * 0.94);
          compCol += rimBacklight * rimLip * horizonMask * (0.45 + 0.55 * tearMask);
          // Sunlit Rayleigh atmospheric veil so the distant tear sits behind midday blue air
          compCol = mix(compCol, skyBeforeRift, dayAtmo * 0.26 * (1.0 - coreMask * 0.78));
          sky = compCol;

          riftCoreMask = clamp(coreMask * (1.0 - overhang * 0.85) * horizonMask * (0.42 + 0.58 * goldHeart), 0.0, 1.0);
          riftGlowScatter = exp(-max(distY - 0.75, 0.0) * 2.2) * endEnv * horizonMask;

          // Restrained atmospheric spill around the fracture
          sky += (goldPlasma * riftGoldSide * 0.16 + deepViolet * riftVioletSide * 0.22) * riftGlowScatter * (1.0 - tearMask * 0.65);

          // Procedural lightning arcs crackling out of the fissure spines on strike events
          if (uRiftBolt > 0.01) {
            float boltLight = 0.0;
            for (int k = 0; k < TURNS(4); k++) {
              float fk = float(k);
              float a0k = h1(uRiftSeed + fk * 3.17) * 6.2832;
              vec2 st = vec2(cos(a0k) * 1.05, sin(a0k) * 0.22);
              vec2 en = st + vec2(cos(a0k) * (0.42 + h1(uRiftSeed + fk * 5.71) * 0.68),
                                  sin(a0k) * 0.30 + (h1(uRiftSeed + fk * 2.3) - 0.5) * 0.55);
              float bd = rBolt(wq, st, en, uRiftSeed + fk * 11.3);
              boltLight += smoothstep(0.020, 0.0, bd) + 0.30 * exp(-bd * 24.0);
            }
            sky += (whiteHot * 1.75 + deepViolet * 0.95) * boltLight * uRiftBolt * horizonMask;
          }
          sky = mix(bank, sky, edge);
          riftCoreMask *= edge;
          riftGlowScatter *= edge;
        }
        sky = mix(skyBeforeRift, sky, forwardFade);
        stormField *= forwardFade;
        riftCoreMask *= forwardFade;
        riftGlowScatter *= forwardFade;
      }

      #ifdef SKY_PAINT
      sky = mix(sky, pSky(sky, dir, elev, sd, sunVis), 1.0 - clamp(stormField * 1.5 + riftCoreMask + uRiftFront, 0.0, 1.0));
      if (elev > 0.0 && stormField + uRiftFront > 0.02) {
      #else
      // soft wispy storm-fed clouds on a virtual cloud plane (drawn AFTER the sky rift)
      if (elev > 0.0) {
      #endif
        vec2 uv = dir.xz / (elev + 0.18);
        vec2 drift = vec2(uTime * 0.0045, uTime * 0.0016);
        float base = fbm(uv * 0.9 + drift);
        float detail = fbm(uv * 2.6 - drift * 1.7 + 5.3);
        #ifdef SKY_LOW
          float d = base * 0.68 + detail * 0.32;
        #else
          float wisps = fbm(vec2(uv.x * 0.6, uv.y * 2.4) + drift * 0.6);
          float d = base * 0.62 + detail * 0.28 + wisps * 0.25;
        #endif
        // Organic clouds thicken seamlessly into gathering stormheads around the breach
        float cover = smoothstep(0.64 - stormField * 0.24, 0.90, d);
        cover *= smoothstep(0.02, 0.22, elev) * (1.0 - smoothstep(0.85, 1.0, elev) * 0.4);
        float thick = smoothstep(0.72 - stormField * 0.14, 1.0, d);
        vec3 lit = mix(vec3(1.0), uNebulaColor, 0.35) * 1.05;
        lit = mix(mix(uZenithColor, vec3(0.45, 0.5, 0.7), 0.5) * 1.6, lit, uDay * (1.0 - uRiftFront * 0.5));
        vec3 shade = mix(vec3(0.82, 0.88, 1.0), uZenithColor, 0.22) * mix(0.35, 1.0, uDay * (1.0 - uRiftFront * 0.45));
        vec3 cloud = mix(lit, shade, thick * 0.5);
        cloud += vec3(1.0, 0.78, 0.5) * pow(sd, 8.0) * (0.5 - thick * 0.3) * sunVis;
        #ifdef SKY_REAL
        {
          // realistic cumulus (desktop, mmo_realenv overhaul): crisper billow edges, self-shadowing from a
          // second density tap toward the sun, grey-blue bases, warm sunlit tops and a silver lining
          vec2 sOff = normalize(uSunDir.xz + vec2(1e-4)) * 0.2;
          vec2 uvS = uv + sOff;
          // small billows bite into the soft edges so clouds read as heaped vapour, not smoke
          float curl = rFbm(uv * 6.1 - drift * 3.0 + d * 1.6) - 0.47;
          d += curl * 0.17 * smoothstep(0.50, 0.70, d);
          float dS = fbm(uvS * 0.9 + drift) * 0.62 + fbm(uvS * 2.6 - drift * 1.7 + 5.3) * 0.28 + wisps * 0.25;
          float body = smoothstep(0.66 - stormField * 0.24, 0.98, d);
          float shadowAmt = clamp((dS - d) * 2.6 + body * 0.75, 0.0, 1.0);
          vec3 sunTop = mix(vec3(1.0, 0.965, 0.92), uNebulaColor, 0.12) * 1.1;
          vec3 baseC = mix(vec3(0.50, 0.55, 0.64), uHorizonColor * 0.55 + uZenithColor * 0.25, 0.35);
          vec3 rc = mix(sunTop, baseC, shadowAmt);
          rc += vec3(1.0, 0.93, 0.82) * pow(sd, 5.0) * (1.0 - body) * 0.85 * sunVis;
          cloud = mix(cloud, rc, uDay * (1.0 - uRiftFront * 0.6));
          cover = mix(cover, smoothstep(0.62 - stormField * 0.24, 0.76, d) * smoothstep(0.02, 0.2, elev), uDay * 0.85);
        }
        #endif
        // Moonlit cloud edges and cooler shadowed bases. Reuse density
        // and light terms from above without a second night noise pass.
        vec3 lunar = mix(uZenithColor * 1.18, uHorizonColor * 0.78, 0.66 - thick * 0.45);
        lunar += vec3(0.24,0.32,0.46) * pow(md, 7.0) * (0.95 - thick * 0.68);
        cloud = mix(cloud, lunar, (1.0 - uDay) * (1.0 - uRiftFront));
        cloud += vec3(0.48,0.135,0.03) * twilight * (0.15 + sd * sd) * (1.0 - thick);
        // Darken storm clouds gathering around the tear into sunlit silver-slate thunderheads during daytime
        vec3 stormCloudCol = mix(vec3(0.042, 0.046, 0.082), mix(uHorizonColor, uZenithColor, 0.55) * 0.42 + vec3(0.06, 0.08, 0.14), dayAtmo * 0.78);
        cloud = mix(cloud, stormCloudCol, stormField * mix(0.68, 0.54, dayAtmo) * (1.0 - min(uRiftMode, 1.0) * 0.65));
        cloud += (vec3(1.0, 0.58, 0.16) * riftGoldSide * 0.30 + vec3(0.28, 0.08, 0.56) * riftVioletSide * 0.36)
               * (stormField * 0.55 + riftGlowScatter * 0.75) * (1.0 - thick * 0.45);
        #ifdef SKY_NIGHT
        cover *= mix(1.0, 0.55 + 0.45 * thick, uNight * (1.0 - stormField));      // thin night veils let the stars through
        #endif
        #ifdef SKY_PAINT
        cover *= clamp(stormField * 1.5 + riftCoreMask + uRiftFront, 0.0, 1.0);                       // the old deck only where the storm gathers
        #endif
        sky = mix(sky, cloud, cover * mix(0.90, 0.94, dayAtmo) * (1.0 - riftCoreMask * mix(0.72, 0.52, dayAtmo)));
      }

      gl_FragColor = vec4(sky, 1.0);
    }`;

  // Reuse the same shader sources when the game is shipped as one script.
  window.CR_CINE_SKY = { vert: SKY_VERT, frag: SKY_FRAG.replace('__PAINT__', '') };

  // ---------------------------------------------------------------------------
  // Final pass: exposure -> ACES Filmic (same fit as Three.js) -> anime grade
  // ---------------------------------------------------------------------------
  const FinalShader = {
    uniforms: {
      tDiffuse: { value: null },
      uExposure: { value: EXPOSURE },
      uSat: { value: 1.16 },
      uVignette: { value: 0.22 },
      // optional detail sharpening (0 = off, the default everywhere; the prologue cove turns it on)
      uSharpen: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 1600, 1 / 900) }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uExposure; uniform float uSat; uniform float uVignette;
      uniform float uSharpen; uniform vec2 uTexel;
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
        if (uSharpen > 0.0) {
          // contrast-adaptive: strong on soft detail, eased off on edges that are already crisp
          vec3 n4 = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
                  + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 hp = c - 0.25 * min(n4, vec3(48.0));
          float edge = clamp(dot(abs(hp), vec3(0.33)) * 3.0, 0.0, 1.0);
          c = max(c + hp * uSharpen * (1.0 - 0.7 * edge), vec3(0.0));
        }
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
      if (isTouch) this.renderer.setPixelRatio(Math.min(lowMemMobile ? 1.0 : 1.35, window.devicePixelRatio || 1));
      if (this.buildZoneParticles) this.buildZoneParticles();
      this.buildGenshinSky();
      this.setupGenshinLighting();
      this.setupHDRPipeline(false);
      if (pt !== null && !isNaN(parseFloat(pt))) this.setTimeOfDay(parseFloat(pt));
      this.applyDayNight(0);
    },

    addStarfield() { /* daytime sky: no stars */ },

    // The Milky Way is drawn once into a texture: nine octaves of dust would be far too much per frame.
    // Same projection as the stars (dir.xz / (1 + y)). rgb = colour (square root), a = how crowded the band is.
    buildNightSky() {
      const r = this.renderer;
      if (!r) return null;
      const rt = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false,
        vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        // Every layer of noise goes through one loop whose length only the running program knows. Written out as
        // twelve calls the driver unrolled all of it and took four seconds to compile, right after Play.
        uniforms: { uL: { value: [3.1, 0, 3.1, 9, 3.1, 21, 6, 3, 24, 40, 11, 17, 9, 60, 10, 90, 2.2, 130] }, uN: { value: 9 }, uO: { value: 7 } },
        fragmentShader: `varying vec2 v; uniform vec2 uL[9]; uniform int uN, uO;
        float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {
          float r2 = dot(v, v);
          vec3 d = vec3(2.0 * v.x, 1.0 - r2, 2.0 * v.y) / (1.0 + r2);
          float f[9];
          for (int k = 0; k < uN; k++) {
            vec3 p = d * uL[k].x + uL[k].y; float s = 0.0, a = 0.5;
            for (int i = 0; i < uO; i++) { s += a * n3(p); p = p.yzx * 2.03 + 7.1; a *= 0.53; }
            f[k] = s;
          }
          vec3 core = normalize(vec3(0.76, 0.40, 0.52)), pole = normalize(cross(core, vec3(-0.30, 1.0, 0.22)));   // the bright heart stands low beside the rift, where the game camera looks
          vec3 w = d + 0.13 * (vec3(f[0], f[1], f[2]) - 0.5);
          float b = dot(w, pole), toCore = 0.5 + 0.5 * dot(d, core);
          float bulge = pow(toCore, 7.0);
          float wide = exp(-pow(abs(b) / mix(0.17, 0.27, bulge), 2.0));
          float tight = exp(-pow(abs(b) / mix(0.060, 0.125, bulge), 2.0));
          float cloud = f[3], fine = f[4], knots = smoothstep(0.44, 0.72, f[5]);
          float glow = wide * (0.05 + 0.30 * cloud * cloud) + tight * (0.10 + 0.72 * smoothstep(0.36, 0.74, cloud) + 0.55 * knots) * (0.40 + 0.95 * bulge);
          glow *= 0.40 + 1.15 * fine;
          // the dark rift: ragged dust along the middle, with fingers reaching out
          float lane = exp(-pow((b + 0.030 * sin(dot(d, core) * 5.0)) / 0.045, 2.0));
          float dust = smoothstep(0.42, 0.64, f[6] * 0.80 + lane * 0.24 + (fine - 0.5) * 0.30);
          glow *= 1.0 - 0.90 * dust * smoothstep(0.02, 0.5, wide);
          float heat = clamp(bulge * 0.85 + tight * 0.42 - 0.12 + (fine - 0.5) * 0.5, 0.0, 1.0);
          vec3 col = mix(mix(vec3(0.20, 0.32, 0.78), vec3(0.62, 0.55, 0.88), smoothstep(0.0, 0.45, heat)), vec3(1.0, 0.70, 0.44), smoothstep(0.38, 1.0, heat)) * glow * 0.50;
          float neb = smoothstep(0.60, 0.78, f[7]) * tight;
          col += vec3(0.62, 0.10, 0.26) * neb * 0.26 * (1.0 - dust * 0.6);
          col += col * smoothstep(0.80, 0.98, h3(floor(d * 900.0))) * 1.4;      // stars too small to tell apart
          col += vec3(0.03, 0.05, 0.11) * smoothstep(0.35, 0.8, f[8]) * 0.35;
          gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), clamp(glow * 1.3, 0.0, 1.0));
        }` });
      const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), before = r.getRenderTarget();
      q.frustumCulled = false; mat.userData.noTerrain = true; sc.add(q);
      const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
      try { r.setRenderTarget(rt); r.render(sc, new THREE.Camera()); } catch (e) { rt.dispose(); return null; }
      finally { r.setRenderTarget(before); r.shadowMap.autoUpdate = auto; mat.dispose(); q.geometry.dispose(); }
      return rt.texture;
    },

    buildGenshinSky() {
      const U = this.skyUniforms;
      U.uSunDir = { value: SUN_DIR.clone() };
      U.uMoonDir = { value: SUN_DIR.clone().negate() };
      U.uFogColor = { value: new THREE.Color(window.MMO.ZONES[0].sky.fog) };
      U.uNight = { value: 0 };
      U.uDay = { value: 1 };
      U.uRiftDir = { value: FIXED_SKY_RIFT_DIR.clone() };
      U.uRiftScale = { value: 1.38 };
      U.uRiftBolt = { value: 0.0 };
      U.uRiftSeed = { value: 1.0 };
      U.uRiftMode = { value: 0.0 };
      U.uRiftFront = { value: 0.0 };
      this._skyRift = { next: 1.6 + Math.random() * 2.0, bolt: 0, flick: 0, queue: 0, flashV: 0, scale: 1.38, mode: 0, targetScale: null, targetMode: null };
      const starry = !(isTouch || FX_LOW) && this.buildNightSky();
      if (starry) U.uNightTex = { value: starry };
      const paint = window.CR_PAINT && CR_PAINT.on;
      if (paint) Object.assign(U, CR_PAINT.SKY.uniforms());
      const skyFrag = (starry ? '#define SKY_NIGHT 1\n' : '') + (isTouch || FX_LOW ? '#define SKY_LOW 1\n' : (new URLSearchParams(location.search).get('real') !== '0' ? '#define SKY_REAL 1\n' : '')) + (paint ? '#define SKY_PAINT 1\n' : '') + SKY_FRAG.replace('__PAINT__', paint ? CR_PAINT.SKY.pars : '');
      const mat = new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: SKY_VERT,
        fragmentShader: skyFrag,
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

    // Keep the sun and target on one shadow texel lattice during camera travel.
    // Both the clock update and the movement-only anchor use this transform.
    anchorWorldSun() {
      const p=this.player.pos, sun=this.sunLight, target=sun.target.position;
      const offset=this.sunOffset, sc=sun.shadow.camera;
      target.set(p.x, this._camTerrY || 0, p.z);
      if (!isTouch && sun.castShadow) {
        lightAxis.copy(offset).normalize();
        lightRight.crossVectors(worldUp, lightAxis).normalize();
        lightUp.crossVectors(lightAxis, lightRight);
        const step=(sc.right-sc.left)/sun.shadow.mapSize.x;
        const u=target.dot(lightRight), v=target.dot(lightUp);
        target.addScaledVector(lightRight, Math.round(u/step)*step-u);
        target.addScaledVector(lightUp, Math.round(v/step)*step-v);
      }
      sun.position.copy(target).add(offset);
      sun.target.updateMatrixWorld();
      this.lastShadowAnchor.copy(p);
    },

    setupGenshinLighting() {
      const r = this.renderer;
      r.shadowMap.enabled = true;
      r.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      // warm golden-hour key light
      const sun = this.sunLight;
      sun.color.setHex(0xffdcb0);
      sun.intensity = 2.15;
      const size = isTouch ? 512 : 2048; // capped at 2048x2048 desktop, 512 on phones to prevent VRAM crash
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      if (lowMemMobile) sun.castShadow = false;
      const d = isTouch ? 24 : 34;
      sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
      sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = isTouch ? -.0004 : -.00024;
      sun.shadow.normalBias = isTouch ? .03 : .022;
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

    disposeHDRPipeline() {
      const c = this.composer;
      if (c) {
        if (c.renderTarget1 && c.renderTarget1.dispose) c.renderTarget1.dispose();
        if (c.renderTarget2 && c.renderTarget2.dispose) c.renderTarget2.dispose();
        if (c.dispose) c.dispose();
      }
      if (this.bloomPass && this.bloomPass.dispose) this.bloomPass.dispose();
      if (this.shaftPass && this.shaftPass.dispose) this.shaftPass.dispose();
      if (this.aoPass) this.aoPass.dispose();
      if (this.gradePass) this.gradePass.material.dispose();
      if (this.finalPass) this.finalPass.material.dispose();
      this.shaftPass = this.gradePass = this.aoPass = null;
      this.composer = null;
      this.bloomPass = null;
      this.finalPass = null;
      this.hdrPipeline = false;
      this.fxOn = false;
    },

    setupHDRPipeline(force) {
      this.composer = null;
      this.fxOn = false;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = EXPOSURE;
      if ((!force && mobileSkipPost) || FX_LOW || !THREE.EffectComposer || !THREE.UnrealBloomPass) return;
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
        const post = hdr && window.CR_POST && THREE.WebGLMultisampleRenderTarget && CR_POST.on(this.renderer) ? CR_POST : null;   // mmo_gtao.js: contact shadows + photographic finish
        if (post) rt = post.target(w * pr, h * pr, rtOpts, Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 4));
        else if (this.renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
          try {
            rt = new THREE.WebGLMultisampleRenderTarget(w * pr, h * pr, rtOpts);
            // 2x MSAA on phones reporting 4 GB of memory or less (the multisampled buffer is the largest render target)
            const lowMem = isTouch && navigator.deviceMemory && navigator.deviceMemory <= 4;
            rt.samples = Math.min(lowMem ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES) || 4);
          } catch (e) { rt = null; }
        }
        if (!rt) rt = new THREE.WebGLRenderTarget(w * pr, h * pr, rtOpts);
        this.composer = post ? post.composer(this.renderer, rt) : new THREE.EffectComposer(this.renderer, rt);
        this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
        if (post) this.composer.addPass(this.aoPass = post.pass(this));
        // HDR scene: threshold 1.0 means only true highlights (sun disk, spells, emissives) glow
        this.bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w * 0.5, h * 0.5), 0.55, 0.42, hdr ? 1.15 : 0.94);
        if (post) post.bloom(this.bloomPass);
        this.composer.addPass(this.bloomPass);
        this.finalPass = new THREE.ShaderPass(post ? post.Final : FinalShader); if (post && window.CR_PAINT && CR_PAINT.shade && this.finalPass.uniforms.uShade) { this.finalPass.uniforms.uShade.value = CR_PAINT.shade; this.finalPass.uniforms.uGlow.value = CR_PAINT.glow; }
        this.composer.addPass(this.finalPass);
        this.hdrPipeline = hdr;
        this.fxOn = true;
        if (!this._hdrResizeBound) {
          this._hdrResizeBound = true;
          window.addEventListener('resize', () => {
            if (!this.composer) return;
            const rpr = this.renderer.getPixelRatio();
            if (this.composer.setPixelRatio) this.composer.setPixelRatio(rpr);
            this.composer.setSize(window.innerWidth, window.innerHeight);
            const bm = this._bloomScale || 0.5;
            if (this.bloomPass) this.bloomPass.setSize(window.innerWidth * 0.5 * bm, window.innerHeight * 0.5 * bm);
          });
        }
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
      this.dayFactor = day;
      this.nightFactor = night;
      const golden = (1 - sm(0.06, 0.42, sun.y)) * sm(-0.14, 0.02, sun.y);
      const zs = this.zoneSky || {
        horizon: new THREE.Color(window.MMO.ZONES[0].sky.horizon), zenith: new THREE.Color(window.MMO.ZONES[0].sky.zenith),
        nebula: new THREE.Color(window.MMO.ZONES[0].sky.nebula), fog: new THREE.Color(window.MMO.ZONES[0].sky.fog), density: window.MMO.ZONES[0].sky.density
      };
      const U = this.skyUniforms;
      // horizon: noon pale-blue -> golden-hour zone colour -> deep twilight
      _c1.copy(zs.horizon).lerp(C.noonHorizon, 0.55 * (1 - golden)).lerp(C.sunsetHot, golden * 0.28 * (t > 0.5 ? 1 : 0.5));
      _c2.copy(C.nightHorizon).lerp(zs.horizon, 0.045);
      U.uHorizonColor.value.copy(_c2).lerp(_c1, day);
      _c1.copy(zs.zenith).multiplyScalar(1.04);
      if (this.currentZone === 'ashenvale_bastion' || this.currentZone === 'meadows' || this.currentZone === 'whisperwood')
        _c1.lerp(C.clearBlue, 0.49 * (1 - golden));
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
        if (this.inCove && this.inCove()) {
          this.sunOffset = { x: keyDir.x * 46, y: 78, z: keyDir.z * 46 };
        } else {
          this.sunOffset = { x: keyDir.x * 70, y: Math.max(8, keyDir.y * 70), z: keyDir.z * 70 };
        }
        this.anchorWorldSun();
      }
      if (sunUp) {
        this.sunLight.color.copy(C.noonSun).lerp(C.goldenSun, golden);
        this.sunLight.intensity = 2.35 * (0.55 + 0.45 * sm(0.0, 0.55, sun.y)) * sm(-0.02, 0.06, sun.y) + 0.0001;
      } else {
        this.sunLight.color.copy(C.moonLight);
        this.sunLight.intensity = 0.92 * (0.44 + 0.56 * sm(-0.02, 0.15, moon.y));
      }
      this.hemiLight.color.copy(C.nightSkyFill).lerp(C.daySkyFill, day);
      this.hemiLight.groundColor.copy(C.nightGroundFill).lerp(C.dayGroundFill, day);
      this.hemiLight.intensity = 0.72 + 0.26 * day;
      // Field weights preserve the two grassland looks inside the shared exterior grade.
      // The town shares the meadow light, including the southern highway.
      const G = this.groundUniforms;
      const field = G && G.uField && G.uField.value;
      if (field) {
        const z = this.currentZone;
        const meadow = z === 'meadows' || z === 'ashenvale_bastion';
        const ease = dt ? 1 - Math.exp(-dt * 1.8) : 1;
        field.x += ((meadow ? 1 : 0) - field.x) * ease;
        field.y += ((z === 'whisperwood' ? 1 : 0) - field.y) * ease;
        const region = climate[z];
        const daylight = Math.min(1, field.x + field.y);
        const ext = G.uExterior;
        ext.value += ((meadow || z === 'whisperwood' || region ? 1 : 0) - ext.value) * ease;
        // Retain the previous palette while its contribution fades to zero.
        if (region) this._landClimate = region;
        const land = this._landClimate, k = Math.max(0, ext.value - daylight);
        if (land && k > .0001) {
          const haze = this._landHaze ||= new THREE.Color(land.haze);
          const sun = this._landSun ||= new THREE.Color(land.key);
          haze.lerp(_c1.setHex(land.haze),ease);
          sun.lerp(_c1.setHex(land.key),ease);
          this._landMist = (this._landMist ?? land.mist)*(1-ease) + land.mist*ease;
          G.uBedrock.value.lerp(_c1.setHex(land.rock),ease);
          G.uDeposit.value.lerp(_c1.setHex(land.dust),ease);
          this.scene.fog.density *= 1 + this._landMist*k;
          this.scene.fog.color.lerp(haze, k*(.07+.33*day));
          this.hemiLight.color.lerp(haze, k*(.12+.25*day));
          U.uHorizonColor.value.lerp(haze,k*.31*day);
          this.hemiLight.groundColor.lerp(G.uBedrock.value,k*(.036+.11*day));
          this.sunLight.color.lerp(sun,k*.49*day);
          this.sunLight.intensity *= 1-.095*k*day;
        }
        if (this.gradePass && !(this.inCove && this.inCove())) {
          const u = this.gradePass.uniforms;
          u.uSat.value = 1.06 - 0.12 * ext.value + .065 * field.x;
          u.uMidSat.value = 0.28 - 0.20 * ext.value;
          u.uContrast.value = 0.18 - 0.025 * ext.value - .023 * field.x;
        }
        // Meadow air: clear blue distance through the day, a long amber evening. Only this grassland uses it.
        const eve = field.x * day * (1 - sm(0.10, 0.58, sun.y));
        const noonish = field.x * day * (1 - sm(0.0, 1.0, eve / Math.max(field.x * day, 1e-3)));
        U.uHorizonColor.value.lerp(_c1.setHex(0xa9cdec), noonish * 0.62).lerp(_c1.setHex(0xffa65c), eve * 0.46);
        this.sunLight.color.lerp(_c1.setHex(0xffa458), eve * 0.46);
        this.scene.fog.color.lerp(_c1.setHex(0xe8a878), eve * 0.44);
        this.scene.fog.density *= 1 + field.x * (isTouch || FX_LOW ? 0.54 : 0.20) + field.y * 0.46;
        this.scene.fog.color.lerp(_c1.setHex(0x8fbddd), .10 * field.x * day + .42 * noonish);
        this.scene.fog.color.lerp(_c1.setHex(0x8fb4ac), field.y * day * 0.29);
        U.uFogColor.value.copy(this.scene.fog.color);
        this.sunLight.color.lerp(_c1.setHex(0xffcd8c), day * field.x * 0.39);
        this.sunLight.intensity *= 1 - day * (0.09 * field.x + 0.19 * field.y);
        this.hemiLight.color.lerp(_c1.setHex(0x97c9ff),.68*day*field.x);
        this.hemiLight.intensity *= 1+.075*day*field.x;
        this.hemiLight.groundColor.lerp(_c1.setHex(0x5c6543), 0.42 * day * daylight);
        this.hemiLight.color.lerp(_c1.setHex(0x8fb7be), 0.43 * day * field.y);
        if (this.grassU && this.grassU.uField) this.grassU.uField.value.copy(field);
      }
      // Detail sharpening outdoors, on the high preset only (the cove manages its own).
      if (this.finalPass && this.finalPass.uniforms.uSharpen && !(this.inCove && this.inCove())) {
        const fu = this.finalPass.uniforms;
        fu.uSharpen.value = !isTouch && !FX_LOW && this.gfxQuality === 'high' && field ? 0.36 * field.x : 0;
        if (fu.uSharpen.value > 0) {
          this.renderer.getDrawingBufferSize(fu.uTexel.value);
          fu.uTexel.value.set(1 / Math.max(1, fu.uTexel.value.x), 1 / Math.max(1, fu.uTexel.value.y));
        }
      }
      if (G && G.uRimColor) G.uRimColor.value.copy(C.nightRim).lerp(C.goldenRim, day);
      // Broad sky bounce keeps unlit cheeks readable. Colour follows the sun at the horizon.
      if (!isTouch && !FX_LOW) {
        const exterior = field ? Math.min(1, field.x + field.y) : 0;
        U.uHorizonColor.value.lerp(_c1.setHex(0xffaf72), .45*golden*day);
        U.uZenithColor.value.lerp(_c1.setHex(0x63598b), .38*golden*day);
        this.sunLight.color.lerp(_c1.setHex(0xffb169), golden * .42);
        this.sunLight.intensity *= 1 + day * (.06 + .17 * golden);
        this.hemiLight.groundColor.lerp(_c1.setHex(0x756859), .42*day);
        this.hemiLight.color.lerp(_c1.setHex(0x95b5e4), .43*day);
        this.hemiLight.intensity *= 1 - .12 * day + .14 * golden;
        this.scene.fog.color.lerp(U.uHorizonColor.value, .48*day);
        this.scene.fog.density *= 1 + exterior * (.12 + .27*golden);
        U.uFogColor.value.copy(this.scene.fog.color);
      }
      if (window.CR_PAINT && CR_PAINT.on) CR_PAINT.light(this, day, night, golden, sunUp, dt);                              // the painted palette of this region (mmo_paint.js)
      if (window.CR_PBR && window.CR_PBR.light) window.CR_PBR.light(this, sun, moon, day, night, golden, sunUp, dt);   // sun, sky and ground bounce in balance (mmo_ibl.js)
      const exposure = EXPOSURE + night * 0.28;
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
        ashenvale_bastion: 1.05,
        meadows: 1.05,
        whisperwood: 1.18,
        catacombs: 1.30,
        badlands: 1.44,
        frostpeak: 1.58,
        breach: 1.74,
        infernal: 1.90,
        citadel: 2.10
      };
      const endChoice = this.mmoState && this.mmoState.endingChoice;
      const defaultMode = (endChoice === 'shatter' || endChoice === 'revive') ? 1.0 : (endChoice === 'anchor' ? 2.0 : 0.0);
      const wantMode = R.targetMode !== null && R.targetMode !== undefined ? R.targetMode : defaultMode;
      R.mode += (wantMode - R.mode) * Math.min(1, stepDt * 1.4);
      U.uRiftMode.value = R.mode;

      const zoneKey = this._storyZoneOverride || this.currentZone || 'meadows';
      const wantScale = R.targetScale !== null && R.targetScale !== undefined
        ? R.targetScale
        : (front ? 1.38 : (ZONE_SCALE[zoneKey] || 1.08));
      R.scale += (wantScale - R.scale) * Math.min(1, stepDt * 1.8);
      U.uRiftScale.value = R.scale;

      // Permanently carved into the Northern sky dome — never follows the camera or player angle
      U.uRiftDir.value.copy(FIXED_SKY_RIFT_DIR);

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
      if (this.updateTerrainCoverage) this.updateTerrainCoverage();
      if (this.updateGrassCoverage) this.updateGrassCoverage();
      const r = this.renderer;
      if (this.composer && this.fxOn) {
        if (r.toneMapping !== THREE.NoToneMapping) r.toneMapping = THREE.NoToneMapping;
        this.composer.render();
      } else {
        if (r.toneMapping !== THREE.ACESFilmicToneMapping) {
          r.toneMapping = THREE.ACESFilmicToneMapping;
          r.toneMappingExposure = this._cvMood ? this._cvMood.exposure : EXPOSURE;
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
