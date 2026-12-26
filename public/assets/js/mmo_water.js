/* =============================================================================
 * Chrono-Rift — Genshin-style water + ambient atmosphere particles (zero assets)
 *
 *  - Stylized lakes: one grid that follows the hero at sea level (WORLD.waterLevel).
 *    Depth = waterLevel - terrain height, read from the SAME baked heightmap the
 *    ground is displaced with -> shallow/deep colour + crisp animated shoreline foam
 *    without any depth-buffer pass (works at every camera angle, on every GPU).
 *    Dual-layer scrolling ripples, Fresnel sky reflection (live day-night sky
 *    colours), toon sun/moon glint that blooms, wading rings around the hero.
 *  - 500 GPU particles (fewer on phones): glowing motes of light + dandelion seeds
 *    drifting on the wind. Positions are computed entirely in the vertex shader
 *    (wrapped in a box around the hero) -> zero per-frame CPU / buffer uploads.
 *
 *  Cost: 2 draw calls, 0 shadow-map draws, 2 geometries, 0 textures.
 * ============================================================================= */
(function () {
  'use strict';
  const M = window.MMO;
  const W = M.WORLD;
  const WATER_LEVEL = W.waterLevel !== undefined ? W.waterLevel : -2.0;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const LOW = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
  const NO_TERRAIN_GLSL = 'uniform float uTerrOn; vec4 terrSample(vec2 p){ return vec4(0.0, 0.0, 0.0, 1.0); }';

  // ---------------------------------------------------------------------------
  // Water shader
  // ---------------------------------------------------------------------------
  const WATER_VERT = `
    uniform float uWaterLevel;
    varying vec3 vW;
    varying float vDepth;
    #include <fog_pars_vertex>
    __TERRAIN__
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      float th = uTerrOn > 0.5 ? terrSample(w.xz).r : 0.0;
      vDepth = uWaterLevel - th;
      // far from any lake: tuck the vertex under the ground so those triangles
      // are rejected cheaply (interpolated vDepth < -1 -> early discard)
      w.y = vDepth < -6.0 ? th - 4.0 : uWaterLevel;
      vW = w.xyz;
      vec4 mvPosition = viewMatrix * w;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;

  const WATER_FRAG = `
    uniform float uWaterLevel;
    uniform float uTime;
    uniform vec3 uCamPos;
    uniform vec3 uPlayerPos;
    uniform vec4 uStroke; // direction, speed blend, stroke phase
    uniform float uWade;
    uniform vec3 uKeyDir;
    uniform vec3 uKeyCol;
    uniform vec3 uAmbCol;
    uniform vec3 uHorizonColor;
    uniform vec3 uZenithColor;
    uniform float uNight;
    varying vec3 vW;
    varying float vDepth;
    #include <fog_pars_fragment>
    __TERRAIN__
    float wh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float wn(vec2 p) {
      vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), u.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    // analytic gradient of one travelling sine wave (amplitude a, frequency f, speed s)
    vec2 wv(vec2 p, vec2 d, float f, float s, float a, float ph) {
      return d * (a * f * cos(dot(p, d) * f + uTime * s + ph));
    }
    void main() {
      if (vDepth < -1.0) discard;                       // cheap reject (interpolated)
      vec2 p = vW.xz;
      float depth = uWaterLevel - terrSample(p).r;      // exact per-pixel depth
      if (depth < 0.0) discard;

      // ---- dual-layer ripples (two scrolling sets of waves, noise-warped) ----
      float warp = wn(p * 0.07 + uTime * 0.02) * 6.2831;
      vec2 g = vec2(0.0);
      g += wv(p, normalize(vec2(0.8, 0.6)), 0.55, 1.10, 0.060, warp);
      g += wv(p, normalize(vec2(-0.5, 0.86)), 0.83, 1.45, 0.040, warp * 0.7);
      g += wv(p, normalize(vec2(0.95, -0.3)), 0.37, 0.80, 0.070, 1.3);
      float warp2 = wn(p * 0.31 - uTime * 0.07) * 6.2831;
      g += wv(p, normalize(vec2(-0.9, -0.42)), 2.6, 3.10, 0.012, warp2);
      g += wv(p, normalize(vec2(0.2, -0.98)), 3.4, 3.70, 0.009, warp2 * 1.3);
      g += wv(p, normalize(vec2(0.66, 0.75)), 4.7, 4.40, 0.006, 2.1);
      // wading rings around the hero
      vec2 dp = p - uPlayerPos.xz;
      float dl = length(dp) + 0.0001;
      float ringA = uWade * exp(-dl * 1.33);
      float ripple = cos(dl * 8.5 - uTime * 5.8 + warp2 * 1.7 + g.x*23.);
      g += (dp / dl) * ripple * 0.12 * ringA;
      g *= smoothstep(0.0, 0.5, depth) * 0.75 + 0.25;   // calmer right at the shore
      vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

      vec3 V = normalize(uCamPos - vW);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fres = 0.04 + 0.96 * pow(max(1e-4, 1.0 - ndv), 4.0);   // Fresnel

      // ---- reflection: the same gradient the sky dome uses ----
      vec3 R = reflect(-V, N);
      float ry = max(R.y, 0.0);
      vec3 skyC = mix(uHorizonColor, uZenithColor, pow(max(1e-4, smoothstep(-0.03, 0.42, ry)), 0.5));
      float sd = max(dot(R, uKeyDir), 1e-4);
      skyC += uKeyCol * (pow(sd, 24.0) * 0.12 + pow(sd, 6.0) * 0.04);  // warm halo around the sun
      // stylised (banded) sun / moon glint -> HDR, picked up by the bloom pass
      float glint = smoothstep(0.9955, 0.9975, sd) * 5.0 + smoothstep(0.975, 0.99, sd) * 0.6;
      glint *= smoothstep(0.0, 0.08, uKeyDir.y);

      // ---- body colour: shallow turquoise -> deep teal ----
      float dk = smoothstep(0.0, 1.4, depth);
      vec3 shallowC = vec3(0.25, 0.85, 0.80);
      vec3 deepC = vec3(0.03, 0.30, 0.45);
      vec3 bodyC = mix(shallowC, deepC, dk);
      float ndl = clamp(dot(N, uKeyDir), 0.0, 1.0);
      vec3 light = uKeyCol * (0.35 + 0.25 * ndl) + uAmbCol;
      vec3 col = bodyC * (light * 0.72 + 0.05);
      // caustic shimmer in the shallows
      float caus = smoothstep(0.58, 0.95, wn(p * 1.3 + g * 9.0 + uTime * 0.25)) * (1.0 - dk);
      col += uKeyCol * caus * 0.18;
      col = mix(col, skyC, fres * 0.75);
      col += uKeyCol * glint;
      col = min(col, vec3(3.2));

      // ---- shoreline foam from (waterLevel - terrain height): no depth buffer ----
      float n = wn(p * 0.45 + vec2(uTime * 0.12, -uTime * 0.09));
      // thin broken lip, then lace that thins out as each swash slides back
      float lace = wn(p * 3.1 + g * 5.0 + vec2(uTime * 0.10, 0.0)) * 0.58 + wn(p * 7.3 - vec2(0.0, uTime * 0.14)) * 0.42;
      float edge = (1.0 - smoothstep(0.02, 0.07 + n * 0.09, depth)) * (0.38 + 0.62 * smoothstep(0.30, 0.62, lace));
      float lines = smoothstep(0.35, 1.0, sin(depth * 13.0 - uTime * 1.5 + n * 5.0)) * smoothstep(0.50, 0.70, lace) * 0.62;
      lines *= 1.0 - smoothstep(0.12, 0.7, depth);                            // only near shore
      lines *= smoothstep(0.32, 0.5, wn(p * 0.9 - uTime * 0.15));             // broken, not rings
      float wake = smoothstep(0.82, 0.95, ripple) * ringA * 0.9;
      // Broken V wake and two pressure fronts on the pull. Restrict
      // extra work to a few metres of the existing water surface.
      if (uStroke.z>.01 && dl<4.5) {
        float tail=-dot(dp,uStroke.xy);
        float sideways=dot(dp,vec2(uStroke.y,-uStroke.x)), lateral=abs(sideways);
        float froth=wn(p*8.+vec2(uTime*.74,-uTime*.96));
        float wedge=abs(lateral-(.33+.34*tail)+.16*(froth-.5)+.11*(n-.5));
        float fade=smoothstep(-.4,.34,tail)*(1.-smoothstep(.3,3.9,tail));
        float trail=(1.-smoothstep(.025,.23,wedge))*fade;
        // one hand at a time: foam where it goes in, left behind as the body passes
        float beat=mod(uStroke.w-.34,3.14159)/3.14159;
        float left=step(.5,fract((uStroke.w-.34)/6.28318))*-2.+1.;
        float hand=length(vec2(sideways-left*(.3+.12*beat),tail+.8-1.9*beat));
        float dip=(1.-beat)*smoothstep(0.,.08,beat);
        wake+=uStroke.z*(trail*.56+dip*.8*(1.-smoothstep(.06+.2*beat,.3+.4*beat,hand)))*smoothstep(.19,.86,froth);
      }
      float foam = clamp(max(edge, max(lines, wake)), 0.0, 1.0);
      vec3 foamC = vec3(0.96, 0.99, 1.0) * (uKeyCol * 0.45 + uAmbCol * 0.9 + 0.08);
      col = mix(col, foamC, foam);

      // shallow water lets the lake bed show through
      float alpha = mix(0.52, 0.9, dk);
      alpha = max(alpha, fres * 0.9);
      alpha *= .75+.25*smoothstep(.33,1.32,dl);
      alpha = max(alpha, foam);
      alpha *= smoothstep(0.0, 0.02, depth);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <fog_fragment>
    }`;

  // Physically based lakes (CR_PBR.on): ripples at three scales from one baked slope tile, water that clears toward the
  // shore, sky by Fresnel, a sun path of glints capped below the bloom, foam only at the lip. Fewer sums than the painted one.
  // `g`, `N`, `depth`, `foam`, `col` and `alpha` keep their names and meaning.
  const part = (src, from, to, by) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw Error('[Water] ' + from); return src.slice(0, a) + by + src.slice(b); };
  function realWater(f) {
    f = f.replace('uniform float uNight;', 'uniform float uNight; uniform sampler2D uWv; uniform float uGQ;');
    f = part(f, '      float warp = wn(p', '      // wading rings around the hero', `      vec3 toC = uCamPos - vW; float camD = length(toC);
      vec3 w1 = texture2D(uWv, p * 0.061 + uTime * vec2(0.0090, 0.0125)).rgb, w2 = texture2D(uWv, mat2(0.6, -0.8, 0.8, 0.6) * p * 0.205 + uTime * vec2(-0.021, 0.016)).rgb;
      vec2 sB = w2.rg - 0.5; sB = vec2(0.6 * sB.x - 0.8 * sB.y, 0.8 * sB.x + 0.6 * sB.y);
      float gust = smoothstep(0.25, 0.75, wn(p * 0.021 + uTime * 0.03));             // calm slicks and ruffled water
      vec2 g = ((w1.rg - 0.5) * 0.62 + sB * 0.50) * (0.45 + 0.75 * gust);
      if (uGQ > 1.5 && camD < 34.0) g += (texture2D(uWv, p.yx * 0.62 + uTime * vec2(0.05, -0.04)).gr - 0.5) * 0.34 * (1.0 - smoothstep(14.0, 34.0, camD));
      float warp2 = (w1.b + w2.b) * 3.1416;
`);
    f = f.replace('float fres = 0.04 + 0.96 * pow(max(1e-4, 1.0 - ndv), 4.0);', 'float fres = 0.02 + 0.98 * pow(max(1e-4, 1.0 - ndv), 5.0);');
    f = part(f, '      vec3 R = reflect(-V, N);', '      // ---- shoreline foam', `      vec3 R = reflect(-V, N); R.y = sqrt(R.y * R.y + 0.004);
      vec3 skyC = mix(uHorizonColor, uZenithColor, pow(max(1e-4, smoothstep(-0.03, 0.55, R.y)), 0.6));
      float sd = max(dot(normalize(R), uKeyDir), 1e-4), up = smoothstep(0.0, 0.08, uKeyDir.y);
      skyC += uKeyCol * (pow(sd, 24.0) * 0.12 + pow(sd, 6.0) * 0.04);
      float glint = min(pow(sd, 700.0) * 5.0 + pow(sd, 90.0) * 0.22, 1.9) * up;
      // looking through a column of water: green light goes last, silt and depth take the rest
      float through = depth * (1.0 + 0.6 / max(V.y, 0.25)), dk = 1.0 - exp(-through * 0.62);
      vec3 light = uKeyCol * (0.30 + 0.30 * clamp(dot(N, uKeyDir), 0.0, 1.0)) + uAmbCol;
      vec3 bodyC = mix(vec3(0.150, 0.330, 0.270), vec3(0.018, 0.115, 0.160), 1.0 - exp(-through * 0.42));
      vec3 col = bodyC * light;
      float caus = smoothstep(0.50, 0.80, 1.0 - 2.2 * abs(w2.b - 0.5) - 1.1 * abs(w1.b - 0.5)) * exp(-depth * 1.7) * smoothstep(0.02, 0.25, depth);
      col += uKeyCol * vec3(0.16, 0.18, 0.13) * caus * up * (1.0 - fres);
      col = mix(col, skyC, fres);
      col += uKeyCol * glint;

`);
    f = f.replace(' + n * 0.09, depth)) * (0.38 + 0.62', ' + n * 0.05, depth)) * (0.10 + 0.72').replace('smoothstep(0.50, 0.70, lace) * 0.62;', 'smoothstep(0.52, 0.74, lace) * 0.26;');
    f = f.replace('float alpha = mix(0.52, 0.9, dk);', 'float alpha = mix(0.10, 0.965, dk);').replace('alpha = max(alpha, fres * 0.9);', 'alpha = max(max(alpha, fres), min(1.0, glint));');
    return f;
  }

  // ---------------------------------------------------------------------------
  // Wave 2 Phase 3: Per-Biome Dynamic GPU Weather & Living Air (1 draw call!)
  //   0 Meadows (blossoms/dandelions/fireflies)  4 Frostpeak (falling snow flurries)
  //   1 Whisperwood (emerald spores + rain-mist) 5 Breach (rising anti-gravity shards)
  //   2 Catacombs (ghostly soul wisps + ash)     6 Infernal (rising molten embers)
  //   3 Badlands (wind-whipped desert sand dust) 7 Citadel (golden hourglass motes)
  // ---------------------------------------------------------------------------
  const MOTE_VERT = `
    attribute vec4 aRnd;            // xyz: position in box / phase, w: kind + variation
    uniform float uTime;
    uniform vec3 uCenter;
    uniform float uBox;
    uniform vec2 uWind;
    uniform float uScale;
    uniform float uWaterLevel;
    uniform float uNight;
    uniform float uWStyle;
    uniform vec4 uWParam;           // x=vy (neg=fall, pos=rise), y=windMult, z=sizeMult, w=opacityMult
    uniform float uShelter;         // 0=open wilds, 1=inside town/outpost walls (softens weather!)
    varying float vKind;
    varying float vAlpha;
    varying float vRot;
    varying float vTw;
    varying float vStyle;
    __TERRAIN__
    void main() {
      vec3 r = aRnd.xyz;
      vStyle = uWStyle;
      vKind = step(0.52, aRnd.w);
      float spd = (0.55 + r.y * 0.9) * uWParam.y;
      // Whisperwood rain streaks (style 1, vKind > 0.5) fall faster than emerald spores (vKind < 0.5)
      float isMistRain = step(0.5, uWStyle) * (1.0 - step(1.5, uWStyle)) * vKind;
      float vy = mix(uWParam.x, -6.2, isMistRain);
      // drift with the wind + curling eddies, wrapped seamlessly into the box around the hero
      vec2 drift = uWind * uTime * spd * mix(0.45, 1.15, vKind);
      float curlAmt = mix(2.2, 0.35, isMistRain);
      drift += vec2(sin(uTime * 0.34 + r.x * 37.0), cos(uTime * 0.29 + r.z * 41.0)) * curlAmt;
      vec2 local = r.xz * uBox + drift;
      vec2 w = local + floor((uCenter.xz - local) / uBox + 0.5) * uBox;
      float th = uTerrOn > 0.5 ? terrSample(w).r : 0.0;
      th = max(th, uWaterLevel);
      float vBox = 16.5;
      float vFrac = fract(r.y + (vy * uTime * (0.68 + 0.52 * r.x)) / vBox);
      float bobH = mix(0.45, 3.6, r.y * r.y) + vKind * 1.6 + sin(uTime * (0.45 + r.x * 0.5) + r.z * 30.0) * 0.55;
      float streamH = 0.25 + vFrac * vBox;
      float useStream = step(0.08, abs(vy));
      float hgt = mix(bobH, streamH, useStream);
      float vFade = mix(1.0, smoothstep(0.0, 0.14, vFrac) * (1.0 - smoothstep(0.84, 1.0, vFrac)), useStream);
      vec3 pos = vec3(w.x, th + hgt, w.y);
      vec4 mv = viewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      // fade smoothly at the horizontal box edges and well clear of the camera foreground (no giant lens blobs!)
      vec2 e = abs(w - uCenter.xz) / (uBox * 0.5);
      float edge = 1.0 - smoothstep(0.62, 0.98, max(e.x, e.y));
      float near = smoothstep(5.0, 11.0, -mv.z);
      vTw = 0.58 + 0.42 * sin(uTime * (1.8 + r.z * 3.0) + aRnd.w * 50.0);
      float dayNightVis = uWStyle < 0.5
        ? mix(0.45 + 0.55 * uNight, 0.68 - 0.30 * uNight, vKind)
        : (0.48 + 0.20 * uNight);
      float shelterFade = mix(1.0, 0.36, uShelter);
      vAlpha = edge * near * vFade * dayNightVis * uWParam.w * shelterFade${window.CR_PAINT && CR_PAINT.on ? ' * mix(.38, 1., uNight)' : ''};
      vRot = uTime * (0.35 + r.x) * (r.z > 0.5 ? 1.0 : -1.0) + aRnd.w * 20.0;
      float baseSz = mix(0.18 + 0.12 * fract(aRnd.w * 13.0), 0.28 + 0.14 * fract(aRnd.w * 7.0), vKind);
      float size = baseSz * uWParam.z * mix(1.0, 1.30, isMistRain);
      gl_PointSize = clamp(size * uScale / max(-mv.z, 0.1), 1.5, 22.0);
      if (vAlpha < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`;

  const MOTE_FRAG = `
    uniform float uNight;
    uniform vec3 uKeyCol;
    uniform vec3 uWColA;
    uniform vec3 uWColB;
    varying float vKind;
    varying float vAlpha;
    varying float vRot;
    varying float vTw;
    varying float vStyle;
    void main() {
      vec2 pc = gl_PointCoord - 0.5;
      float r = length(pc);
      if (r > 0.5) discard;
      vec3 col = uWColA;
      float a = 0.0;
      if (vStyle < 0.5) {
        // 0: Ashenvale Meadows — glowing golden/emerald fireflies + delicate dandelion seeds & spring petals
        if (vKind < 0.5) {
          float core = exp(-r * r * 88.0);
          float halo = exp(-r * r * 14.0) * 0.45;
          col = mix(uWColA, uWColB, uNight) * (core * 2.4 + halo);
          a = (core + halo) * vTw;
        } else {
          float c = cos(vRot), s = sin(vRot);
          vec2 q = mat2(c, -s, s, c) * pc;
          float ang = atan(q.y, q.x);
          float rays = pow(abs(cos(ang * 6.0)), 40.0) * smoothstep(0.42, 0.08, r) * smoothstep(0.02, 0.07, r);
          float tips = smoothstep(0.1, 0.0, abs(r - 0.36)) * (0.35 + 0.65 * pow(abs(cos(ang * 6.0)), 6.0));
          float body = smoothstep(0.07, 0.03, r);
          a = clamp(rays * 0.8 + tips * 0.55 + body, 0.0, 1.0);
          col = vec3(1.0, 0.96, 0.94) * (0.58 + uKeyCol * 0.35) * a;
        }
      } else if (vStyle < 1.5) {
        // 1: Whisperwood Forest — glowing emerald spores + diagonal silver forest rain-mist streaks
        if (vKind < 0.5) {
          float core = exp(-r * r * 72.0);
          float halo = exp(-r * r * 13.0) * 0.52;
          col = mix(uWColA, uWColB, vTw * 0.5) * (core * 2.1 + halo);
          a = (core + halo) * vTw;
        } else {
          vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * pc;
          float streak = smoothstep(0.085, 0.018, abs(q.x)) * smoothstep(0.49, 0.04, abs(q.y));
          a = streak * 0.84;
          col = uWColB * (0.95 + 0.35 * uKeyCol) * a;
        }
      } else if (vStyle < 2.5) {
        // 2: Bestiary Catacombs — ghostly spectral-teal soul wisps + pale drifting crypt ash
        float core = exp(-r * r * mix(55.0, 90.0, vKind));
        float halo = exp(-r * r * mix(10.0, 18.0, vKind)) * mix(0.60, 0.32, vKind);
        col = mix(uWColA, uWColB, vKind) * (core * 2.1 + halo);
        a = (core + halo) * vTw;
      } else if (vStyle < 3.5) {
        // 3: Scorched Badlands — subtle delicate golden sand streaks + light warm desert dust
        if (vKind > 0.5) {
          vec2 q = mat2(0.97, 0.24, -0.24, 0.97) * pc;
          float streak = smoothstep(0.06, 0.015, abs(q.y)) * smoothstep(0.46, 0.06, abs(q.x));
          a = streak * 0.44;
          col = uWColA * (0.75 + 0.25 * uKeyCol) * a;
        } else {
          float puff = exp(-r * r * 24.0);
          col = uWColB * (0.72 + 0.25 * uKeyCol);
          a = puff * 0.38 * vTw;
        }
      } else if (vStyle < 4.5) {
        // 4: Frostpeak Tundra — 6-pointed falling snowflakes + glittering ice-diamond dust
        float c = cos(vRot), s = sin(vRot);
        vec2 q = mat2(c, -s, s, c) * pc;
        float ang = atan(q.y, q.x);
        float hex = pow(abs(cos(ang * 3.0)), 6.0) * smoothstep(0.46, 0.08, r);
        float puff = exp(-r * r * 26.0);
        a = clamp(puff * 0.85 + hex * 0.72, 0.0, 1.0) * mix(0.95, 0.75 * vTw, vKind);
        col = mix(uWColA, uWColB, vKind) * (0.95 + 0.45 * puff);
      } else if (vStyle < 5.5) {
        // 5: Astral Breach — anti-gravity rising rotating violet-cyan crystal shards
        float c = cos(vRot), s = sin(vRot);
        vec2 q = mat2(c, -s, s, c) * pc;
        float dia = smoothstep(0.34, 0.14, abs(q.x) * 1.45 + abs(q.y));
        float halo = exp(-r * r * 14.0) * 0.48;
        a = clamp(dia * 0.95 + halo, 0.0, 1.0) * vTw;
        col = mix(uWColA, uWColB, vKind) * (dia * 1.85 + halo);
      } else if (vStyle < 6.5) {
        // 6: Infernal Rift — rising incandescent volcanic embers + glowing orange cinder sparks
        float core = exp(-r * r * 85.0);
        float halo = exp(-r * r * 13.0) * 0.62;
        col = mix(uWColA, uWColB, vKind) * (core * 2.8 + halo * 1.25);
        col += vec3(1.0, 0.92, 0.62) * core * 0.75;
        a = clamp(core + halo, 0.0, 1.0) * vTw;
      } else {
        // 7: Chrono Citadel — golden hourglass sand motes + shimmering astral-cyan time crystals
        float c = cos(vRot), s = sin(vRot);
        vec2 q = mat2(c, -s, s, c) * pc;
        float star = smoothstep(0.28, 0.06, abs(q.x) + abs(q.y));
        float halo = exp(-r * r * 15.0) * 0.50;
        col = mix(uWColA, uWColB, vKind) * (star * 2.2 + halo);
        a = clamp(star + halo, 0.0, 1.0) * vTw;
      }
      gl_FragColor = vec4(col, clamp(a * vAlpha, 0.0, 0.95));
      #include <tonemapping_fragment>
    }`;

  // ---------------------------------------------------------------------------
  // Game integration
  // ---------------------------------------------------------------------------
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initWaterAndAtmosphere(); } catch (e) { console.warn('[Water] disabled', e); }
    },

    initWaterAndAtmosphere() {
      const TU = window.TERRAIN_UNIFORMS || {};
      const SU = this.skyUniforms || {};
      const terrGLSL = window.TERRAIN_GLSL || NO_TERRAIN_GLSL;
      this.waterLevel = WATER_LEVEL;
      // shared light uniforms (updated once per frame for both effects)
      this.atmoU = {
        uTime: { value: 0 },
        uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
        uKeyCol: { value: new THREE.Color(1, 1, 1) },
        uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.7) },
        uNight: SU.uNight || { value: 0 },
        uWaterLevel: { value: WATER_LEVEL }
      };
      const A = this.atmoU;

      // ---- water ----
      const SIZE = LOW ? 760 : 900, SEG = LOW ? 110 : 180;          // phones: ~24k triangles instead of 45k (the surface is nearly flat)
      this._waterStep = SIZE / SEG;
      const wGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
      wGeo.rotateX(-Math.PI / 2);
      wGeo.deleteAttribute('normal');
      wGeo.deleteAttribute('uv');
      this.waterU = Object.assign({}, THREE.UniformsLib.fog, TU, {
        uWaterLevel: A.uWaterLevel,
        uTime: A.uTime,
        uCamPos: { value: new THREE.Vector3() },
        uPlayerPos: { value: new THREE.Vector3() },
        uStroke: { value: new THREE.Vector4(0,1,0,0) },
        uWade: { value: 0 },
        uKeyDir: A.uKeyDir,
        uKeyCol: A.uKeyCol,
        uAmbCol: A.uAmbCol,
        uHorizonColor: SU.uHorizonColor || { value: new THREE.Color(0xbfe3ff) },
        uZenithColor: SU.uZenithColor || { value: new THREE.Color(0x4a8fe0) },
        uNight: A.uNight
      });
      const real = window.CR_PBR && CR_PBR.on && this._gpMaps && this._gpMaps.W;                  // mmo_ground.js bakes the ripple tile
      if (real) { this.waterU.uWv = { value: this._gpMaps.W.texture }; this.waterU.uGQ = this.groundUniforms.uGQ; }
      const wMat = new THREE.ShaderMaterial({
        uniforms: this.waterU,
        vertexShader: WATER_VERT.replace('__TERRAIN__', terrGLSL),
        fragmentShader: (real ? (window.CR_PAINT && CR_PAINT.on ? CR_PAINT.water(realWater(WATER_FRAG)) : realWater(WATER_FRAG)) : WATER_FRAG).replace('__TERRAIN__', terrGLSL),
        transparent: true,
        depthWrite: false,
        fog: true
      });
      wMat.userData.noTerrain = true;          // positions are already world-space
      const water = new THREE.Mesh(wGeo, wMat);
      water.name = 'water';
      water.frustumCulled = false;             // follows the hero; always relevant
      water.castShadow = false;
      water.receiveShadow = false;
      water.renderOrder = 2;                   // after opaque world + grass
      this.scene.add(water);
      this.waterMesh = water;

      // ---- per-biome GPU weather & living air (refined, airy, zero foreground clutter!) ----
      const COUNT = LOW ? 220 : 380;
      const BOX = LOW ? 52 : 64;
      const rnd = new Float32Array(COUNT * 4);
      const rng = (window.ChronoWorld && window.ChronoWorld.mulberry32) ? window.ChronoWorld.mulberry32(777) : Math.random;
      for (let i = 0; i < rnd.length; i++) rnd[i] = rng();
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)); // unused, required by WebGL
      pGeo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
      this.moteU = Object.assign({}, TU, {
        uTime: A.uTime,
        uCenter: { value: new THREE.Vector3() },
        uBox: { value: BOX },
        uWind: { value: new THREE.Vector2(0.8, 0.6).normalize().multiplyScalar(0.9) },
        uScale: { value: 400 },
        uWaterLevel: A.uWaterLevel,
        uNight: A.uNight,
        uKeyCol: A.uKeyCol,
        uWStyle: { value: 0 },
        uWParam: { value: new THREE.Vector4(0, 1.0, 0.8, 0.7) },
        uWColA: { value: new THREE.Color(1.0, 0.86, 0.50) },
        uWColB: { value: new THREE.Color(0.55, 1.0, 0.75) },
        uShelter: { value: 0 }
      });
      const pMat = new THREE.ShaderMaterial({
        uniforms: this.moteU,
        vertexShader: MOTE_VERT.replace('__TERRAIN__', terrGLSL),
        fragmentShader: MOTE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });
      pMat.userData.noTerrain = true;
      const motes = new THREE.Points(pGeo, pMat);
      motes.name = 'ambientMotes';
      motes.frustumCulled = false;             // positions only exist on the GPU
      motes.castShadow = false;
      motes.receiveShadow = false;
      motes.renderOrder = 3;
      this.scene.add(motes);
      this.moteMesh = motes;
      this.moteCount = COUNT;
    },

    updateWaterAndAtmosphere() {
      const A = this.atmoU;
      if (!A) return;
      A.uTime.value = this.clock.getElapsedTime();
      const sl = this.sunLight;
      const d = A.uKeyDir.value.copy(sl.position).sub(sl.target.position).normalize();
      if (!isFinite(d.x)) d.set(0, 1, 0);
      A.uKeyCol.value.copy(sl.color).multiplyScalar(Math.min(sl.intensity, 2.4) * 0.6);
      A.uAmbCol.value.copy(this.hemiLight.color).multiplyScalar(this.hemiLight.intensity * 0.55);
      const p = this.player.pos;
      if (this.waterMesh) {
        const s = this._waterStep * 2;          // snap to whole cells: no vertex swimming
        this.waterMesh.position.set(Math.round(p.x / s) * s, 0, Math.round(p.z / s) * s);
        const U = this.waterU;
        U.uCamPos.value.copy(this.camera.position);
        U.uPlayerPos.value.set(p.x, 0, p.z);
        // wading rings only while the hero stands in water (and fade in/out)
        const depth = WATER_LEVEL - (this.terrainVisualHeight ? this.terrainVisualHeight(p.x, p.z) : 0);
        const swim = this.player._swim, facing = this.player.meshRoot?.rotation.y || 0;
        const stroke = U.uStroke.value;
        stroke.set(Math.sin(facing), Math.cos(facing), swim ? this.player._swimMove || 0 : 0, this.player._swimPhase || 0);
        const want = this.player._mount ? 0 : swim ? .38-.22*stroke.z : depth > 0.05 ? Math.min(1, 0.4 + depth) : 0;
        U.uWade.value += (want - U.uWade.value) * 0.08;
      }
      if (this.moteMesh) {
        this.moteU.uCenter.value.set(p.x, 0, p.z);
        // point size in pixels at 1 m: follows the viewport height + pixel ratio
        const h = this.renderer.domElement.height || window.innerHeight;
        this.moteU.uScale.value = h * 0.9;

        // Per-biome dynamic GPU weather director (tastefully balanced so combat & NPCs stay crisp!)
        const WEATHER_PROFILES = {
          meadows:     { st: 0, p: [ 0.00, 0.95, 0.82, 0.74], colA: 0xffdb80, colB: 0x8cffbf },
          whisperwood: { st: 1, p: [ 0.38, 1.05, 0.82, 0.72], colA: 0x45f5b2, colB: 0xbcecff },
          catacombs:   { st: 2, p: [ 0.55, 0.60, 0.84, 0.72], colA: 0x42f0ff, colB: 0x9aaad8 },
          badlands:    { st: 3, p: [ 0.00, 2.35, 0.76, 0.58], colA: 0xe6b868, colB: 0xf4d492 },
          frostpeak:   { st: 4, p: [-1.85, 1.65, 0.84, 0.76], colA: 0xedf8ff, colB: 0x98ebff },
          breach:      { st: 5, p: [ 1.05, 0.65, 0.80, 0.74], colA: 0x52f6ff, colB: 0xb66eff },
          infernal:    { st: 6, p: [ 1.75, 1.15, 0.78, 0.80], colA: 0xff6618, colB: 0xffbe38 },
          citadel:     { st: 7, p: [ 0.42, 0.72, 0.78, 0.70], colA: 0xffd464, colB: 0x60f4ff }
        };
        const zid = (this.worldGen && this.worldGen.zoneIdAt) ? this.worldGen.zoneIdAt(p.x, p.z) : (this.currentZone || 'meadows');
        const wp = WEATHER_PROFILES[zid] || WEATHER_PROFILES.meadows;
        const jumped = !this._wLastP || Math.hypot(p.x - this._wLastP[0], p.z - this._wLastP[1]) > 40;
        this._wLastP = [p.x, p.z];
        const k = jumped ? 1.0 : 0.06;
        // Soften weather smoothly inside Ashenvale Bastion & walled biome outposts
        let sheltered = (p.x * p.x + (p.z - 12) * (p.z - 12)) < 36 * 36 ? 1 : 0;
        if (!sheltered && this.worldGen && this.worldGen.zones) {
          const zs = this.worldGen.zones;
          for (let i = 0; i < zs.length; i++) {
            const c = zs[i].center;
            if (c && ((p.x - c[0]) * (p.x - c[0]) + (p.z - c[1]) * (p.z - c[1])) < 26 * 26) { sheltered = 1; break; }
          }
        }
        this.moteU.uShelter.value += (sheltered - this.moteU.uShelter.value) * (jumped ? 1.0 : 0.08);
        // Switch discrete shape style when changing zones, smoothly lerp velocities/sizes/colors
        this.moteU.uWStyle.value = wp.st;
        const up = this.moteU.uWParam.value;
        up.x += (wp.p[0] - up.x) * k;
        up.y += (wp.p[1] - up.y) * k;
        up.z += (wp.p[2] - up.z) * k;
        up.w += (wp.p[3] - up.w) * k;
        if (!this._wTmpCol) this._wTmpCol = new THREE.Color();
        this.moteU.uWColA.value.lerp(this._wTmpCol.setHex(wp.colA), k);
        this.moteU.uWColB.value.lerp(this._wTmpCol.setHex(wp.colB), k);
      }
    },

    // Frees every GPU resource owned by this module (zone reloads / teardown).
    disposeWaterAndAtmosphere() {
      for (const k of ['waterMesh', 'moteMesh']) {
        const m = this[k];
        if (!m) continue;
        this.scene.remove(m);
        m.geometry.dispose();
        m.material.dispose();
        this[k] = null;
      }
      this.atmoU = null;
    },

    // Console helper: game.perfAudit() -> draw calls / triangles / GPU memory for ONE full
    // frame (the composer resets renderer.info per pass, so counters are accumulated here).
    perfAudit() {
      const r = this.renderer, info = r.info;
      const prevAuto = info.autoReset;
      info.autoReset = false;
      info.reset();
      const t0 = performance.now();
      if (this.renderFrame) this.renderFrame(); else r.render(this.scene, this.camera);
      const ms = performance.now() - t0;
      const out = {
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        points: info.render.points,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs ? info.programs.length : 0,
        sceneObjects: this.scene.children.length,
        renderMs: +ms.toFixed(2),
        jsHeapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : undefined,
        live: {
          monsters: (this.monsters || []).length,
          projectiles: (this.projectiles || []).length,
          vfx: (this.vfxSprites || []).length,
          telegraphs: (this.telegraphs || []).length,
          loot: (this.lootDrops || []).length,
          motes: this.moteCount || 0,
          grassTufts: this.grassCount || 0
        }
      };
      info.autoReset = prevAuto;
      info.reset();
      return out;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateWaterAndAtmosphere();
    }
  });
})();
