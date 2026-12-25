/* =============================================================================
 * mmo_vfxkit.js: shared effect kit for the physically based look (heroes, bosses, world)
 *  Everything here exists only while CR_PBR.on; callers use g.vfxMatter?.(...) and fall back to nothing.
 *
 *  g.vfxMatter(pos, n, o)   real stuff in the air. One draw call for everything alive, one 256 px atlas made at load.
 *      pos.y is height above the ground (like vfxSparks). n is the count at High; Medium gets half, Low none.
 *      o.kind   'dust' lit earth · 'smoke' lit, darker, can glow inside · 'mist' pale cold vapour
 *               'flame' burning gas · 'arcane' glowing vapour in o.hue
 *               'chip' stone or bone flakes, tumble and bounce · 'ice' clear splinters, tumble and glint
 *      o.dir {x,y,z}, o.cone (-1..1, cosine of the half angle), o.speed [a,b], o.life [a,b], o.size [start,end] metres
 *      o.ring   radius: born on a ring and thrown outwards     o.jitter metres
 *      o.col    body colour (hex)     o.hue  glow colour (hex)     o.heat  0..1.5 glow strength at birth
 *      o.grav (metres/s2, negative rises)   o.drag   o.alpha   o.delay seconds
 *  g.vfxDust(pos, r, { dir, force, col, chips })   earth kicked up: low rolling ring, or a fan along dir
 *  g.vfxBlast(pos, r, { hue, smoke, force })       flame that turns to sunlit smoke, with embers
 *  g.vfxShards(pos, r, { hue, n })                 ice or crystal breaking
 *  CR_VFXKIT.GLSL.hot   vec3 crHot(vec3 hue, float t): t 1 fresh white, .5 its own colour, 0 dark and cold
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_PBR || typeof ChronoRiftCoOpGame === 'undefined') return;
  const PB = window.CR_PBR, K = window.CR_VFXKIT = { on: PB.on, live: 0, GLSL: {} };
  K.GLSL.hot = `
    vec3 crLin(vec3 c) { c = clamp(c, 0.0, 1.0); return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
    vec3 crHot(vec3 hue, float t) {
      vec3 h = hue / max(max(hue.r, max(hue.g, hue.b)), 0.001);
      vec3 c = mix(h * h * h * 0.10, h, smoothstep(0.0, 0.55, t));
      return mix(c, mix(h, vec3(1.0), 0.70) * 1.7, smoothstep(0.62, 1.0, t)) * (0.10 + 1.35 * t);
    }`;
  if (!K.on) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }', TU = window.TERRAIN_UNIFORMS || {};
  const MAX = 420, rnd = (a, b) => a + Math.random() * (b - a);
  const KIND = {
    //        id  albedo    hue       heat size       life        grav  drag alpha speed
    dust:   [0, 0xa89f8f, 0xffffff, 0,   [.35, 1.3], [.55, 1.1],  -.35, 3.4, .50, [1.5, 4]],
    smoke:  [0, 0x857c74, 0xff7a28, .6,  [.45, 1.7], [.7, 1.5],   -1.5, 2.4, .60, [1, 3]],
    mist:   [0, 0xcfe4ee, 0x9fdcff, 0,   [.4, 1.6],  [.6, 1.2],   -.1,  3.2, .34, [1, 3.5]],
    flame:  [1, 0x2a1c14, 0xff6a1c, 1.1, [.35, 1.0], [.22, .5],   -3.5, 3,   .85, [1.5, 5]],
    arcane: [1, 0x120a20, 0x8a4dff, 1.0, [.3, .95],  [.3, .65],   -1.2, 3,   .75, [1.5, 4]],
    chip:   [2, 0x6e6355, 0xffffff, 0,   [.05, .11], [.7, 1.3],   15,   .8,  1,   [3, 8]],
    ice:    [3, 0xa9d8ee, 0x9fe6ff, .35, [.07, .19], [.5, 1.1],   13,   .8,  .9,  [3, 8]]
  };

  // ---------------------------------------------------------------------------------------------------
  // New faces for the older pooled effects. Same meshes, uniforms and calls; only the picture changes.
  // All write premultiplied colour: alpha 0 adds light, alpha above 0 also holds back what is behind it.
  // ---------------------------------------------------------------------------------------------------
  const NZ = `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`;
  // x 0 tail .. 1 head, y 0 inner .. 1 outer, cool 0 fresh .. 1 cold
  const SLASH = `
    vec4 crSlash(float x, float y, float cool, float age, float seed, vec3 hue, float fine) {
      float rag = vn(vec2(x * 19.0 + seed, seed * 3.1)), slow = vn(vec2(x * 5.0 - seed, 4.0 + seed));
      float lip = 0.925 - 0.07 * cool * (rag - 0.25), w = max(mix(0.022, 0.009, cool), fine);
      float line = smoothstep(w * 1.9, w * 0.25, abs(y - lip)) * smoothstep(cool * 1.2 - 0.22, cool * 1.2 + 0.12, rag * 0.55 + slow * 0.45);
      // the air it tore: long fibres, close together behind the edge, ragged and few further in
      float bend = vn(vec2(x * 3.5 + seed, y * 2.6 - age * 2.4)), yy = y + (bend - 0.5) * (0.10 + 0.22 * cool);
      float fib = vn(vec2(x * 4.0 + seed - age * 1.2, yy * 27.0)) * 0.6 + vn(vec2(x * 9.0 - seed, yy * 61.0)) * 0.4;
      float near = smoothstep(0.08, 0.92, y) * smoothstep(0.99, 0.93, y), left = 1.0 - cool;
      float shred = smoothstep(0.66 - 0.26 * near + 0.42 * cool, 0.90, fib + 0.12 * near) * near * left;
      float sheath = pow(max(0.0, smoothstep(0.45, 0.925, y)), 2.6) * smoothstep(1.0, 0.94, y) * left * left * (0.35 + 0.65 * slow);
      float press = smoothstep(0.93, 0.965, y) * smoothstep(1.0, 0.97, y) * left * (0.3 + 0.7 * rag);     // squeezed air ahead of the steel
      vec3 col = crHot(hue, 1.0 - 0.82 * cool) * line * 1.15 + crHot(hue, 0.50 * left + 0.10) * (sheath * 0.85 + shred * 0.85) + vec3(0.30, 0.33, 0.36) * press * 0.35;
      return vec4(col, clamp(line * 0.70 + shred * 0.55 + sheath * 0.50 + press * 0.10, 0.0, 0.92));
    }`;
  const H = K.GLSL.hot + NZ;
  K.GLSL.slash = SLASH; K.GLSL.noise = NZ;
  K.FX = {
    flash: `
    uniform float uT; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore; varying vec2 vL; ${H}
    void main() {
      float d = length(vL); if (d > 1.0) discard;
      vec2 u = vL / max(d, 1e-3); float k = 1.0 - uT; vec3 hue = crLin(uColor);
      // a point of heat, and torn tongues of it thrown out unevenly. No disc, no star.
      float a = vn(u * 2.3 + uSeed * 5.0), b = vn(u * 7.5 + uSeed * 11.0);
      float reach = (0.10 + 0.86 * pow(a, 1.7) * (0.45 + 0.75 * b)) * (1.0 - pow(1.0 - min(1.0, uT * 3.6 + 0.35), 3.0));
      float tongue = smoothstep(reach, reach * 0.2, d) * smoothstep(0.34, 0.72, a * 0.45 + b * 0.55 + 0.25 * (1.0 - d));
      float core = exp(-d * d * (75.0 + 260.0 * uT)) * k, halo = exp(-d * 7.0) * k * k * 0.22;
      float heat = clamp(tongue * k * (1.15 - d) , 0.0, 1.0);
      vec3 col = crHot(hue, min(1.0, 0.45 + core)) * core * 1.35 + crHot(hue, heat) * tongue * k * k * 0.95 + hue * halo;
      gl_FragColor = vec4(col, clamp(core * 0.6 + tongue * k * 0.35, 0.0, 0.8));
    }`,
    sparkV: `
    ${TERR}
    uniform float uTime;
    attribute vec4 aP0B; attribute vec4 aVL; attribute vec4 aColW; attribute vec2 aPhys;
    varying float vA; varying vec3 vCol; varying float vU; varying float vV;
    vec3 posAt(float t) {
      float k = max(aPhys.x, 0.001), e = (1.0 - exp(-k * t)) / k, g = aPhys.y;
      vec3 p = aP0B.xyz + aVL.xyz * e;
      if (g > 5.0 && aP0B.y > 0.0) {
        // falls, strikes the ground and skips
        float vy = aVL.y * (1.0 - 0.10 * k), y0 = max(aP0B.y, 0.02), s = sqrt(vy * vy + 2.0 * g * y0), t1 = (vy + s) / g;
        if (t < t1) p.y = y0 + vy * t - 0.5 * g * t * t;
        else { float w = s * (0.30 + 0.25 * fract(aP0B.x * 7.3)), u = mod(t - t1, 2.0 * w / g + 1e-3); w *= t - t1 > 2.0 * w / g ? 0.35 : 1.0; p.y = max(0.0, w * u - 0.5 * g * u * u) + 0.02; }
      } else p.y -= 0.5 * g * t * t;
      p.y += terrainHeightAt(p.xz);
      return p;
    }
    void main() {
      float age = uTime - aP0B.w;
      if (age < 0.0 || age > aVL.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
      float k = age / aVL.w;
      vec4 va = viewMatrix * vec4(posAt(age), 1.0), vb = viewMatrix * vec4(posAt(max(0.0, age - 0.034)), 1.0);
      vec2 dd = va.xy - vb.xy; float L = length(dd); vec2 d2 = L > 1e-4 ? dd / L : vec2(0.0, 1.0), perp = vec2(-d2.y, d2.x);
      vec3 p = mix(vb.xyz, va.xyz, position.x);
      float w = max(min(aColW.w, 0.075) * (1.0 - k * 0.55) * 0.52 * (0.35 + 0.65 * position.x), -p.z * 0.00075);                    // never thinner than a pixel: no crawling
      p.xy += d2 * (position.x - 0.5) * w * 1.6 + perp * position.y * w;
      vA = 1.0 - k; vCol = aColW.rgb; vU = position.x; vV = position.y;
      gl_Position = projectionMatrix * vec4(p, 1.0);
    }`,
    sparkF: `
    varying float vA; varying vec3 vCol; varying float vU; varying float vV; ${K.GLSL.hot}
    void main() {
      float across = max(0.0, 1.0 - vV * vV) * smoothstep(0.0, 0.5, vU) * (1.0 - smoothstep(0.86, 1.0, vU));
      // white when it leaves the steel, then its own colour, then a dull ember
      float heat = (0.10 + 0.84 * vA * sqrt(vA)) * (0.62 + 0.38 * vU);
      float pale = min(vCol.r, min(vCol.g, vCol.b)) / max(max(vCol.r, max(vCol.g, vCol.b)), 0.01);
      vec3 c = crHot(crLin(vCol), heat) * across * smoothstep(0.0, 0.12, vA) * mix(1.55, 0.35, smoothstep(0.55, 0.8, pale));   // pale streaks are air, not fire
      gl_FragColor = vec4(c, across * smoothstep(0.0, 0.25, vA) * 0.55);
    }`,
    arc: `
    uniform float uT; uniform float uTime; uniform float uSeed; uniform float uDir; uniform vec3 uColor; uniform vec3 uCore;
    varying float vA; varying float vR; ${H} ${SLASH}
    void main() {
      float a = uDir > 0.0 ? vA : 1.0 - vA, head = 1.08 * (1.0 - pow(max(0.0001, 1.0 - min(1.0, uT * 2.4 + 0.12)), 2.0)), lag = head - a;
      if (lag < 0.0) discard;
      float taper = pow(max(0.0, 4.0 * a * (1.0 - a)), 0.6), y = 1.0 - (1.0 - vR) / max(0.15, taper);
      if (y < 0.0) discard;
      vec4 s = crSlash(a, y, clamp(lag * 0.45 + uT * 0.95, 0.0, 1.0), uT, uSeed, crLin(uColor), fwidth(y) * 0.8);
      gl_FragColor = s * (1.0 - smoothstep(0.7, 1.0, uT)) * smoothstep(0.0, 0.1, taper);
    }`,
    rune: `
    uniform float uT; uniform float uRot; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore; varying vec2 vL; ${H}
    float ring(float r, float rad, float w) { return smoothstep(w, w * 0.3, abs(r - rad)); }
    void main() {
      float r = length(vL); if (r > 1.0) discard;
      float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
      float grow = 1.0 - pow(max(1e-4, 1.0 - clamp(uT * 2.6, 0.0, 1.0)), 2.4), vis = smoothstep(grow + 0.02, grow - 0.02, r);
      float rings = ring(r, 0.965, 0.012) + ring(r, 0.905, 0.007) * 0.7 + ring(r, 0.64, 0.006) * 0.7 + ring(r, 0.33, 0.005) * 0.5;
      float a01 = fract((ang + uRot * 0.5) / 6.28318), ci = floor(a01 * 26.0), cf = fract(a01 * 26.0), rb = (r - 0.68) / 0.19;
      float inBand = step(0.12, cf) * step(cf, 0.88) * step(0.0, rb) * step(rb, 1.0), gx = floor(cf * 3.0), gy = floor(rb * 3.0);
      float sv = smoothstep(0.14, 0.03, abs(fract(cf * 3.0) - 0.5)) * step(0.45, h21(vec2(ci * 7.0 + gx, gy + uSeed)));
      float sh = smoothstep(0.14, 0.03, abs(fract(rb * 3.0) - 0.5)) * step(0.55, h21(vec2(ci * 3.0 + gy, gx + uSeed * 2.0)));
      float hex = 0.0;
      for (int k = 0; k < 6; k++) { float th = float(k) * 1.0472 - uRot * 0.7; hex = max(hex, smoothstep(0.008, 0.002, abs(dot(vL, vec2(cos(th), sin(th))) - 0.3)) * step(r, 0.62)); }
      // written in light: white where it is being drawn, then it cools and crumbles away
      float n = vn(vL * 21.0 + uSeed) * 0.65 + vn(vL * 47.0 - uSeed) * 0.35, burn = 1.0 - smoothstep(0.35, 1.0, uT), keep = smoothstep(1.02 - burn * 1.25, 1.16 - burn * 1.25, n + 0.1);
      float I = (rings + inBand * max(sv, sh) * 0.7 + hex * 0.55) * vis * keep;   // lines only
      float heat = mix(0.95, 0.52, smoothstep(0.0, 0.22, grow - r + uT * 0.6)) * (0.35 + 0.65 * burn);
      float shade = vis * burn * smoothstep(1.0, 0.8, r) * 0.20;                              // the ground dims under it, so the lines carry by day
      gl_FragColor = vec4(crHot(crLin(uColor), heat) * I * 1.35, clamp(shade + I * 0.45, 0.0, 0.75));
    }`,
    gring: `
    uniform float uT; uniform float uSeed; uniform float uThick; uniform vec3 uColor; uniform vec3 uCore; varying vec2 vL; ${H}
    void main() {
      float r = length(vL); if (r > 1.0 || r < 0.05) discard;
      vec2 u = vL / r; float n = vn(u * 4.0 + uSeed), f = vn(u * 15.0 - uSeed + uT), g = vn(vL * 13.0 + uSeed);
      float left = (1.0 - uT) * (1.0 - uT), at = 0.965 - 0.055 * n, d = r - at;
      // a ripple of pushed air: a broken bright lip, loose dust dragged after it
      float lip = smoothstep(0.018, 0.0, abs(d)) * smoothstep(0.25 + uT * 0.5, 0.75 + uT * 0.2, f * 0.6 + n * 0.4);
      float drag = smoothstep(-0.34, -0.01, d) * step(d, 0.0) * smoothstep(0.35, 0.85, g * 0.7 + f * 0.3);
      vec3 hue = crLin(uColor);
      gl_FragColor = vec4(crHot(hue, 0.35 + 0.6 * (1.0 - uT)) * lip * left * 0.9 + (hue * 0.5 + 0.10) * drag * left * 0.28, clamp((lip * 0.35 + drag * 0.30) * left, 0.0, 0.6));
    }`,
    shock: `
    uniform float uT; uniform float uTime; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore; varying vec2 vUv; varying vec3 vN; varying vec3 vV; ${H}
    void main() {
      float nl = length(vN), vl = length(vV); if (nl < 1e-4 || vl < 1e-4) discard;
      float ndv = min(1.0, abs(dot(vN / nl, vV / vl))), fres = pow(max(1e-4, 1.0 - ndv), 1.5), up = clamp(1.0 - vUv.y, 0.0, 1.0);
      float a = vUv.x * 6.2831853; vec2 c = vec2(cos(a), sin(a));
      float n = vn(c * 5.0 + vec2(uSeed, vUv.y * 2.0 - uTime * 2.6)) * 0.55 + vn(c * 15.0 + vec2(vUv.y * 3.0 - uTime * 4.0, uSeed)) * 0.45;
      // squeezed air: seen where you look along it, torn at the top, gone before it can cover anybody
      float torn = smoothstep(0.30 + vUv.y * 0.75 + uT * 0.35, 0.80 + uT * 0.2, n + up * 0.22);
      float left = (1.0 - uT) * (1.0 - uT), I = pow(up, 2.4) * torn * (0.12 + fres) * left;
      float foot = pow(up, 34.0) * smoothstep(0.42, 0.8, n) * left * left;
      vec3 hue = crLin(uColor);
      gl_FragColor = vec4((hue * 0.8 + 0.08) * I * 0.62 + crHot(hue, 0.55) * foot * 0.22, clamp(I * 0.22 + foot * 0.14, 0.0, 0.5));
    }`,
    pillar: `
    uniform float uT; uniform float uTime; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore; varying vec2 vUv; varying vec3 vN; varying vec3 vV; ${H}
    void main() {
      float nl = length(vN), vl = length(vV); if (nl < 1e-4 || vl < 1e-4) discard;
      float ndv = min(1.0, abs(dot(vN / nl, vV / vl))), a = vUv.x * 6.2831853; vec2 c = vec2(cos(a), sin(a));
      float n = vn(c * 1.7 + vec2(uSeed, vUv.y * 4.0 - uTime * 6.0)) * 0.6 + vn(c * 4.2 + vec2(vUv.y * 9.0 - uTime * 11.0, uSeed)) * 0.4;
      // burning gas: thick and hot at the root, tongues that tear off and go dark at the top
      float dens = smoothstep(0.18 + vUv.y * 0.55 + uT * 0.45, 0.62 + vUv.y * 0.35 + uT * 0.3, n + 0.12) * ndv * ndv * smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
      float left = 1.0 - smoothstep(0.35, 1.0, uT), heat = clamp((1.0 - vUv.y * 0.85) * (0.35 + 0.75 * n) * (0.4 + 0.6 * left), 0.0, 1.0);
      gl_FragColor = vec4(crHot(crLin(uColor), heat) * dens * left * 0.95, clamp(dens * left * 0.38, 0.0, 0.6));
    }`,
    ribbon: `
    uniform float uFade; uniform float uTime; uniform vec3 uColor; uniform vec3 uCore; varying float vT; varying float vS; ${H}
    void main() {
      // the wake of a body: threads of air, not a sheet
      float bend = vn(vec2(vT * 5.0 - uTime * 2.0, vS * 2.0)), s = vS + (bend - 0.5) * 0.22 * (0.4 + vT);
      float f = vn(vec2(vT * 5.0 - uTime * 3.0, s * 19.0)) * 0.6 + vn(vec2(vT * 13.0 - uTime * 5.0, s * 43.0)) * 0.4, left = pow(max(1e-4, 1.0 - vT), 1.3) * uFade;
      float I = smoothstep(0.52 + vT * 0.2, 0.86, f + 0.1 * uFade) * left * smoothstep(0.0, 0.12, vS) * smoothstep(1.0, 0.86, vS);
      gl_FragColor = vec4(crHot(crLin(uColor), 0.30 + 0.5 * left) * I * 0.8, clamp(I * 0.35, 0.0, 0.6));
    }`,
    cut: `
      varying vec2 vUv; varying vec3 vCol, vEdge; varying float vK; ${H}
      void main() {
        float d = abs(vUv.y - 0.5) * 2.0, n = vn(vec2(vUv.x * 23.0 + vCol.r * 9.0, 2.0)), m = vn(vec2(vUv.x * 9.0, vUv.y * 5.0));
        float thin = pow(max(0.0, 4.0 * vUv.x * (1.0 - vUv.x)), 0.8), w = max(0.15 * (0.3 + 0.7 * vK) * thin, fwidth(vUv.y) * 1.2), core = smoothstep(0.02, 0.35, thin) * smoothstep(w * 1.5, w * 0.2, d) * smoothstep(0.92 - vK * 1.1, 1.06 - vK, n + 0.1);
        float sheath = pow(max(0.0, 1.0 - d), 3.0) * (0.35 + 0.65 * m) * vK;
        float pale = min(vCol.r, min(vCol.g, vCol.b)) / max(max(vCol.r, max(vCol.g, vCol.b)), 0.01);     // pale cuts are only air: faint
        gl_FragColor = mix(1.0, 0.28, smoothstep(0.45, 0.62, pale)) * vec4(crHot(vCol, 0.18 + 0.58 * vK * vK) * core * 1.15 + crHot(vCol, 0.45 * vK) * sheath * 0.7, clamp(core * 0.7 + sheath * 0.28, 0.0, 0.9));
      }`,
    trail: `
    uniform vec3 uColor; uniform float uAlpha; uniform float uTime; varying float vAge; varying float vSide; ${H} ${SLASH}
    void main() {
      float cool = clamp(vAge * 1.05, 0.0, 1.0);
      vec4 s = crSlash(vAge * 0.8 + uTime * 0.4, 0.12 + vSide * 0.83, cool, vAge, 3.0, crLin(uColor), fwidth(vSide) * 0.8);
      gl_FragColor = s * uAlpha * (1.0 - smoothstep(0.6, 1.0, vAge)) * 0.9;
    }`,
    bolt: `
    uniform vec3 uColor; uniform float uAlpha; uniform float uFlicker; varying float vAlong; varying float vAcross; ${H}
    void main() {
      // a hair of white fire that swells at its knots; what stays on the eye afterwards is thin and violet
      float d = abs(vAcross), knot = vn(vec2(vAlong * 17.0, 1.0)), strike = smoothstep(0.55, 1.0, uAlpha) * uFlicker;
      float w = mix(0.05, 0.13, knot) * (0.45 + 0.55 * strike), core = smoothstep(w * 1.6, w * 0.3, d), sheath = exp(-d * 9.0) * 0.5, air = exp(-d * 3.4) * 0.16 * strike;
      vec3 hue = crLin(uColor);
      vec3 col = mix(crHot(hue, 0.50) * core * 0.8, mix(hue, vec3(1.0), 0.75) * core * 2.6, strike) + hue * (sheath * (0.25 + 1.3 * strike) + air);
      gl_FragColor = vec4(col * smoothstep(0.0, 0.25, uAlpha), clamp(core * uAlpha * 0.8 + sheath * strike * 0.2, 0.0, 0.9)) * smoothstep(1.0, 0.7, d);
    }`
  };
  const VN = 'varying vec2 vUv; varying vec3 vNormalV;', LN = `float ang(vec2 p) { return atan(p.y, abs(p.x) > 1e-4 ? p.x : (p.x >= 0.0 ? 1e-4 : -1e-4)); }`;
  K.FX.ult = {
    // the pressure front of a great blow: torn, thin, seen edge on, low to the ground
    dome: `uniform float uAge; uniform float uAlpha; uniform vec3 uColA; uniform vec3 uColB; ${VN} ${H}
    void main() {
      float rim = 1.0 - min(1.0, abs(vNormalV.z)), x = vUv.x * 6.2831853; vec2 c = vec2(cos(x), sin(x));
      float n = vn(c * 6.0 + vec2(vUv.y * 5.0, -uAge * 3.0)) * 0.6 + vn(c * 19.0 + vec2(-uAge * 5.0, vUv.y * 13.0)) * 0.4, left = (1.0 - uAge) * (1.0 - uAge);
      float a = clamp(pow(max(1e-4, rim), 5.0) * smoothstep(0.25, 0.8, n) * left * uAlpha, 0.0, 0.6);
      if (a < 0.004) discard;
      gl_FragColor = vec4(crHot(crLin(uColA), 0.35 + 0.4 * left), a);
    }`,
    // a column of burning gas: ragged, hottest at the root, broken into tongues higher up
    column: `uniform float uTime; uniform float uAlpha; uniform vec3 uColA; uniform vec3 uColB; ${VN} ${H}
    void main() {
      float face = min(1.0, abs(vNormalV.z)), x = vUv.x * 6.2831853, t = mod(uTime, 60.0); vec2 c = vec2(cos(x), sin(x));
      float n = vn(c * 1.6 + vec2(3.0, vUv.y * 13.0 - t * 9.0)) * 0.6 + vn(c * 4.5 + vec2(vUv.y * 31.0 - t * 15.0, 1.0)) * 0.4;
      float body = smoothstep(0.30 + vUv.y * 0.35, 0.85, n + 0.25 * (1.0 - vUv.y)) * face * face * smoothstep(0.0, 0.03, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.6);
      float a = clamp(body * uAlpha, 0.0, 0.9); if (a < 0.004) discard;
      gl_FragColor = vec4(crHot(crLin(uColA), (0.35 + 0.55 * n) * (1.0 - 0.55 * vUv.y)), a);
    }`,
    // light bent round the hole: one hairline ring, a second fainter inside it
    lens: `uniform float uTime; uniform float uAlpha; uniform vec3 uColA; uniform vec3 uColB; ${VN} ${H}
    void main() {
      float rim = 1.0 - min(1.0, abs(vNormalV.z)), n = vn(vNormalV.xy * 5.0 + vec2(mod(uTime, 60.0) * 0.7, 0.0));
      float line = smoothstep(0.07, 0.0, abs(rim - 0.58)) * 1.2 + smoothstep(0.03, 0.0, abs(rim - 0.45)) * 0.5, veil = smoothstep(1.0, 0.55, rim) * smoothstep(0.30, 0.6, rim) * 0.30;
      float side = 0.55 + 0.75 * smoothstep(0.7, -0.7, vNormalV.x);
      gl_FragColor = vec4(crHot(crLin(uColA), min(1.0, 0.55 + 0.4 * line * side)) * (line * side * (0.6 + 0.6 * n) + veil * n), clamp(uAlpha, 0.0, 1.0));
    }`,
    // gas falling in: white violet at the lip, dim and torn outside, brighter where it comes towards you
    disc: `uniform float uTime; uniform float uAlpha; varying vec2 vUv; varying vec3 vNormalV; ${H} ${LN}
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0 || r < 0.17) discard;
      float a = ang(p), t = mod(uTime, 60.0), sw = a + 2.6 / (r + 0.25) - t * 3.0; vec2 q = vec2(cos(sw), sin(sw));
      float n = vn(q * 2.2 + vec2(r * 9.0, 3.0)) * 0.5 + vn(q * 3.0 + vec2(r * 41.0, 1.0)) * 0.32 + vn(q * 7.0 + vec2(r * 90.0, 8.0)) * 0.18, side = 0.0;
      #if __VERSION__ >= 300
        vec2 e = vec2(dFdx(p.x), dFdx(p.y)); side = dot(e, p) / max(length(e) * r, 1e-5);
      #endif
      float in1 = smoothstep(1.0, 0.18, r), dens = smoothstep(0.34, 0.78, n + in1 * 0.22) * smoothstep(1.0, 0.55, r) * smoothstep(0.17, 0.21, r);
      float beam = 0.72 - 0.42 * side, heat = clamp(in1 * in1 * 1.25 * (0.5 + n) * (0.6 + 0.5 * beam), 0.0, 1.0);
      gl_FragColor = vec4(crHot(mix(vec3(0.30, 0.06, 0.95), vec3(0.62, 0.30, 1.0), in1), heat * 0.86) * (0.34 + 0.52 * beam), clamp(dens * uAlpha, 0.0, 1.0));
    }`,
    warp: `uniform float uTime; uniform float uAlpha; varying vec3 vNormalV; ${H}
    void main() {
      float rim = 1.0 - min(1.0, abs(vNormalV.z)), t = mod(uTime, 60.0), n = vn(vNormalV.xy * 4.0 + vec2(t * 0.5, -t * 0.3)) * vn(vNormalV.yx * 11.0 - vec2(t, 0.0));
      float a = clamp(smoothstep(0.55, 0.9, rim) * smoothstep(1.0, 0.93, rim) * n * 0.42 * uAlpha, 0.0, 0.4); if (a < 0.004) discard;
      gl_FragColor = vec4(mix(vec3(0.20, 0.45, 1.0), vec3(0.55, 0.12, 1.0), rim), a);
    }`,
    // the ground dragged towards it: long torn streaks, no drawn net
    well: `uniform float uTime; uniform float uAlpha; uniform float uPull; varying vec2 vL; varying float vDepth; ${H} ${LN}
    void main() {
      float r = length(vL); if (r > 13.8) discard;
      float t = mod(uTime, 60.0), sw = ang(vL) + (14.0 - r) * 0.22 * uPull - t * 1.2; vec2 q = vec2(cos(sw), sin(sw));
      float n = vn(q * 9.0 + vec2(r * 0.35 + t * 1.6, 0.0)) * 0.6 + vn(q * 24.0 + vec2(r * 0.6 + t * 2.4, 5.0)) * 0.4;
      float a = clamp(smoothstep(0.60, 0.88, n + 0.10 * vDepth) * smoothstep(13.8, 6.0, r) * smoothstep(0.5, 2.2, r) * 0.75 * uAlpha, 0.0, 0.8); if (a < 0.004) discard;
      gl_FragColor = vec4(crHot(mix(vec3(0.10, 0.25, 1.0), vec3(0.45, 0.10, 1.0), clamp(vDepth * 1.2, 0.0, 1.0)), clamp(0.30 + 0.5 * vDepth, 0.0, 1.0)), a);
    }`,
    // the great cut: dark torn air under a hot lip
    cleave: `uniform float uAlpha; uniform float uTime; uniform vec3 uColMain; uniform vec3 uColCore; varying vec2 vUv; ${H} ${SLASH}
    void main() {
      float x = vUv.x * 2.0 - 1.0, ends = smoothstep(1.0, 0.55, abs(x)), a = clamp(uAlpha, 0.0, 1.0);
      vec4 s = crSlash(vUv.x * 2.0, vUv.y, clamp(0.12 + 0.75 * (1.0 - a), 0.0, 1.0), mod(uTime, 60.0) * 1.5, 2.7, crLin(uColMain), 0.008);
      float soot = smoothstep(0.30, 0.80, vUv.y) * smoothstep(0.97, 0.90, vUv.y) * (0.25 + 0.45 * vn(vec2(vUv.x * 15.0, vUv.y * 9.0 - mod(uTime, 60.0) * 3.0)));
      float al = clamp(s.a + soot * 0.6, 0.0, 0.95) * ends * a; if (al < 0.01) discard;
      gl_FragColor = vec4(s.rgb / max(s.a + soot * 0.6, 0.12), al);
    }`,
    cleaveEdge: `uniform float uAlpha; uniform vec3 uColMain; uniform vec3 uColCore; varying vec2 vUv; ${H}
    void main() {
      float x = vUv.x * 2.0 - 1.0, ends = smoothstep(1.0, 0.45, abs(x)), n = vn(vec2(vUv.x * 31.0, 1.0)), d = abs(vUv.y - 0.925 + 0.012 * n);
      float a = clamp((smoothstep(0.022, 0.003, d) + exp(-d * 26.0) * 0.22) * ends * uAlpha, 0.0, 1.0); if (a < 0.008) discard;
      gl_FragColor = vec4(crHot(crLin(uColMain), 0.45 + 0.5 * smoothstep(0.03, 0.0, d)), a);
    }`
  };
  // the painted strokes of mmo_breakloop.js, as torn air with a hot lip
  K.FX.ink = { hue: { vanguard: 0x5cb8ff, berserker: 0xff5a16, ranger: 0x2fe08e, arcanist: 0x9a5cff }, vs: `
    #include <common>
    attribute vec4 color; attribute vec3 aU; varying vec3 vU; varying float vA;
    void main() { vU = aU; vA = color.a; vec3 transformed = position;
      #include <project_vertex>
    }`, fs: `
    uniform vec3 uHue; uniform float uTime; varying vec3 vU; varying float vA; ${H} ${SLASH}
    void main() {
      float a = clamp(vA, 0.0, 1.0), tip = pow(max(0.0, 4.0 * vU.x * (1.0 - vU.x)), 0.7);
      vec4 s = crSlash(vU.x, vU.y, clamp(1.0 - a * (0.35 + 0.6 * vU.x), 0.0, 1.0), uTime, vU.z * 1.7 + 0.3, crLin(uHue), max(0.05, fwidth(vU.y)));
      gl_FragColor = s * 1.25 * smoothstep(0.0, 0.3, a) * tip;
    }` };
  K.blend = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, extensions: { derivatives: true } };

  // four billows, each a pile of soft balls: red and green hold the slope, blue the thickness, alpha the fine tearing
  function atlas() {
    const N = 128, S = N * 2, d = new Uint8Array(S * S * 4); let seed = 11;
    const r = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const L = 32, lat = new Float32Array(L * L); for (let i = 0; i < L * L; i++) lat[i] = r();
    const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const q = (m, n) => lat[((n % L + L) % L) * L + (m % L + L) % L]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    const h = new Float32Array(N * N);
    for (let t = 0; t < 4; t++) {
      h.fill(0); const ox = (t % 2) * N, oy = (t >> 1) * N;
      for (let b = 0; b < 15; b++) {
        const a = b * 2.4 + r(), q = b ? .12 + .42 * Math.sqrt(b / 15) : 0, cx = Math.cos(a) * q, cy = Math.sin(a) * q, R = (b < 4 ? .42 : .20 + .16 * r()) * (1 - q * .35), top = .55 * r();
        const x0 = Math.max(1, Math.floor((cx - R + 1) * N / 2)), x1 = Math.min(N - 1, Math.ceil((cx + R + 1) * N / 2)), y0 = Math.max(1, Math.floor((cy - R + 1) * N / 2)), y1 = Math.min(N - 1, Math.ceil((cy + R + 1) * N / 2));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const u = x * 2 / N - 1 - cx, v = y * 2 / N - 1 - cy, z = R * R - u * u - v * v; if (z > 0) { const k = y * N + x, e = Math.sqrt(z) + top * R; const o = h[k], w = Math.max(0, .5 + .5 * (e - o) / .12); h[k] = w >= 1 ? e : o * (1 - w) + e * w + .12 * w * (1 - w) * .25; } }
      }
      const f = (x, y) => h[Math.max(0, Math.min(N - 1, y)) * N + Math.max(0, Math.min(N - 1, x))];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x * 2 / N - 1, v = y * 2 / N - 1, edge = Math.max(0, Math.min(1, (1 - Math.hypot(u, v)) * 3.2)), n = ns(x * .11 + t * 9, y * .11) * .55 + ns(x * .27, y * .27 + t * 7) * .3 + ns(x * .6 + 5, y * .6) * .15;
        const sx = (f(x - 2, y) - f(x + 2, y)) * 9 + (ns(x * .27 + 1, y * .27 + t * 7) - ns(x * .27 - 1, y * .27 + t * 7)) * .35, sy = (f(x, y - 2) - f(x, y + 2)) * 9, k = ((y + oy) * S + x + ox) * 4;
        d[k] = Math.max(0, Math.min(255, 128 + sx * 110)); d[k + 1] = Math.max(0, Math.min(255, 128 + sy * 110));
        d[k + 2] = Math.min(255, f(x, y) * 330 * edge); d[k + 3] = Math.min(255, n * 255);
      }
    }
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }

  const VS = `
    ${TERR}
    uniform float uTime; uniform vec3 uHeroV;
    attribute vec4 aP, aV, aC, aE, aS; attribute vec2 aG;
    varying vec2 vQ, vT; varying vec4 vCol, vHue; varying vec4 vK; varying vec2 vR; varying vec3 vPv;
    vec3 at(float t, float kind) {
      float k = max(aS.w, 0.01), e = (1.0 - exp(-k * t)) / k, g = aG.x;
      vec3 p = vec3(aP.x + aV.x * e, aP.y, aP.z + aV.z * e);
      if (kind > 1.5) {
        // thrown, lands, hops twice, lies still
        float y0 = max(aP.y, 0.03), s = sqrt(max(0.0, aV.y * aV.y + 2.0 * g * y0)), t1 = (aV.y + s) / g;
        if (t < t1) p.y = y0 + aV.y * t - 0.5 * g * t * t;
        else {
          float w = 0.38 * s, u = t - t1, t2 = 2.0 * w / g;
          if (u < t2) p.y = w * u - 0.5 * g * u * u;
          else { w *= 0.4; u -= t2; p.y = max(0.0, w * u - 0.5 * g * u * u); }
          p.y += 0.025;
        }
      } else {
        p.y = max(0.02, aP.y + aV.y * e - 0.5 * g * t * t * 0.6);
        p.xz += vec2(sin(aS.z * 9.0 + t * 1.7), cos(aS.z * 7.0 + t * 1.3)) * 0.14 * t;
      }
      return p;
    }
    void main() {
      float age = uTime - aP.w, k = age / max(aV.w, 0.001), kind = floor(aC.a + 0.5);
      if (age < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 p = at(age, kind);
      float size = kind > 1.5 ? aS.x : mix(aS.x, aS.y, 1.0 - exp(-3.6 * k));
      float gas = step(0.5, kind) * step(kind, 1.5);
      float a = gas > 0.5 ? (fract(aS.z * 7.0) - 0.5) * 1.3 : aS.z * 6.2831853 + (kind > 1.5 ? (aS.z - 0.5) * 26.0 * min(age, 0.55) : (fract(aS.z * 7.0) - 0.5) * 1.5 * age);
      vec2 rot = vec2(cos(a), sin(a)), q = position.xy, c = q * size * mix(vec2(1.0), vec2(0.82, 1.5), gas);
      float h = p.y + c.x * viewMatrix[1][0] + c.y * viewMatrix[1][1];
      vec4 mv = viewMatrix * vec4(p.x, p.y + terrainHeightAt(p.xz), p.z, 1.0);
      mv.xy += c;
      vQ = vec2(q.x * rot.x + q.y * rot.y, -q.x * rot.y + q.y * rot.x); vR = rot;
      float tile = floor(fract(aS.z * 13.7) * 4.0);
      vT = vQ * 0.352 + 0.25; vT = clamp(vT, 0.004, 0.496) + vec2(mod(tile, 2.0), floor(tile * 0.5)) * 0.5;
      vCol = vec4(aC.rgb, aG.y); vHue = aE; vK = vec4(k, kind, h / max(size, 0.01), aS.z * 40.0 + age * 9.0); vPv = mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const FS = `
    uniform sampler2D uAtlas; uniform vec3 uSunV, uSun, uAmb, uUpV, uHeroV;
    varying vec2 vQ, vT; varying vec4 vCol, vHue; varying vec4 vK; varying vec2 vR; varying vec3 vPv;
    ${K.GLSL.hot}
    vec3 lit(vec3 N, float wrap) { return uSun * max(0.0, (dot(N, uSunV) + wrap) / (1.0 + wrap)) + uAmb * (0.62 + 0.38 * dot(N, uUpV)); }
    void main() {
      float k = vK.x;
      if (vK.y > 1.5) {
        // a flake with four flat faces; it tumbles, so its outline squeezes and its faces flash
        vec2 q = vQ; q.x /= 0.45 + 0.55 * abs(cos(vK.w)); q.y /= 0.62;
        float s = fract(vK.w * 0.013 + vHue.a), d = max(max(abs(q.x) * (0.9 + 0.3 * s) + q.y * 0.55, -q.y * 0.9 + q.x * 0.3), abs(q.y + q.x * 0.35 * s));
        if (d > 0.8) discard;
        vec3 N = normalize(vec3(q.x > 0.1 * s ? 0.75 : -0.65, q.y > q.x * 0.6 ? 0.6 : -0.5, 0.55 + 0.45 * sin(vK.w)));
        N.xy = vec2(N.x * vR.x - N.y * vR.y, N.x * vR.y + N.y * vR.x);
        float a = vCol.a * (1.0 - smoothstep(0.78, 1.0, k));
        vec3 c = vCol.rgb * lit(N, 0.25);
        if (vK.y > 2.5) {
          // clear ice: light goes in one face and leaves by another, so the far edge is the bright one
          float glint = pow(max(0.0, dot(N, normalize(uSunV + vec3(0.0, 0.0, 1.0)))), 18.0), rim = smoothstep(0.45, 0.8, d);
          c = c * (0.35 + 0.9 * rim) + uSun * glint * 1.6 + vHue.rgb * vHue.a * (1.0 - k) * (0.25 + 0.8 * rim);
          a *= 0.55 + 0.45 * rim + glint;
        }
        a = min(a, 1.0); gl_FragColor = vec4(c * a, a); return;
      }
      vec4 t = texture2D(uAtlas, vT);
      float body = t.b, tear = t.a, eat = k * k * 0.75 + k * 0.22;
      float dens = smoothstep(eat, eat + 0.42, body * (0.45 + 0.95 * tear));
      if (vK.y > 0.5) dens = smoothstep(eat * 0.7 + 0.04, eat * 0.7 + 0.78, body * body * (0.10 + 1.55 * tear * tear)) * smoothstep(1.0, 0.35, length(vQ));   // gas: torn, no outline
      dens *= smoothstep(0.0, 0.45, vK.z) * smoothstep(1.2, 3.2, -vPv.z);               // soft where it meets the ground, and at the lens
      // never a curtain in front of the hero
      if (vPv.z > uHeroV.z + 0.4) dens *= mix(0.22, 1.0, smoothstep(0.5, 1.5, length(vPv.xy * (uHeroV.z / min(-0.1, vPv.z)) - uHeroV.xy)));
      if (dens < 0.004) discard;
      vec2 n = t.rg * 2.0 - 1.0; n = vec2(n.x * vR.x - n.y * vR.y, n.x * vR.y + n.y * vR.x);
      vec3 N = vec3(n, sqrt(max(0.06, 1.0 - min(0.94, dot(n, n)))));
      vec3 c = vCol.rgb * lit(N, 0.45) * (0.55 + 0.6 * body);
      c += vCol.rgb * uSun * pow(max(0.0, -uSunV.z), 2.0) * (1.0 - body) * 0.7;             // sun behind: thin edges light up
      float fire = step(0.5, vK.y), burn = vHue.a * (1.0 - smoothstep(fire > 0.5 ? 0.15 : 0.0, fire > 0.5 ? 1.0 : 0.42, k));
      float heat = clamp(burn * (mix(0.25, 0.46, fire) + 0.95 * body * (0.55 + 0.7 * tear)) - 0.10, 0.0, 1.0);
      float a = dens * vCol.a * (1.0 - smoothstep(0.55, 1.0, k));
      vec3 glow = crHot(vHue.rgb, heat) * step(0.001, heat) * (fire > 0.5 ? 1.5 : 0.8);
      gl_FragColor = vec4((c * mix(1.0, 0.35, fire * step(0.02, heat)) + glow) * a, a * mix(1.0, 0.62, fire * smoothstep(0.0, 0.5, heat)));
    }`;

  function make(g) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const A = {}; for (const [n, s] of [['aP', 4], ['aV', 4], ['aC', 4], ['aE', 4], ['aS', 4], ['aG', 2]]) geo.setAttribute(n, A[n] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < MAX; i++) A.aP.array[i * 4 + 3] = -1e4;
    const U = Object.assign({}, TU, { uTime: { value: 0 }, uAtlas: { value: atlas() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(.3, .3, .3) }, uUpV: { value: new THREE.Vector3(0, 1, 0) }, uHeroV: { value: new THREE.Vector3(0, 0, -20) } });
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    m.userData.noTerrain = true;
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'Matter'; mesh.frustumCulled = false; mesh.renderOrder = 6; geo.instanceCount = 1;
    g.scene.add(mesh);
    return { A, U, geo, mesh, t: 0, head: 0, count: 0, until: 0, dirty: false };
  }
  const _c = new THREE.Color(), _h = new THREE.Color(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const lin = (c, hex) => c.setHex(hex).convertSRGBToLinear();

  // colour of the earth under a point, so dust belongs to the place it came from
  const EARTH = { meadows: 0xaaa190, whisperwood: 0x958f82, catacombs: 0x979694, badlands: 0xbfa288, frostpeak: 0xdfe6ef, breach: 0x82819a, infernal: 0x776d6a, citadel: 0x979499 };   // dry dust is paler than the ground it left
  K.earth = (g, x, z) => { try { if (g.inCove && g.inCove()) return 0xc3b49c; const w = g.worldGen, Z = w.zones[w.zoneAt(x, z).i]; return EARTH[Z.id] || EARTH[Z.theme] || 0xa89f8f; } catch (e) { return 0xa89f8f; } };

  Object.assign(GP, {
    vfxMatter(pos, n, o = {}) {
      const tier = PB.tier(this); if (!tier || !pos || !this.scene) return;
      const M = this._matter || (this._matter = make(this)), D = KIND[o.kind] || KIND.dust, A = M.A;
      n = Math.round(n * (tier === 1 ? .5 : 1)); if (n <= 0) return;
      if (M.t >= M.until) M.head = M.count = 0;
      const first = M.head, id = D[0], sp = o.speed || D[9], lf = o.life || D[5], sz = o.size || D[4], ax = o.dir, len = ax ? Math.hypot(ax.x, ax.y, ax.z) : 0;
      const X = len > 1e-4 ? ax.x / len : 0, Y = len > 1e-4 ? ax.y / len : 1, Z = len > 1e-4 ? ax.z / len : 0, span = Math.hypot(X, Z);
      const bx = span > 1e-6 ? Z / span : 1, bz = span > 1e-6 ? -X / span : 0, cx = Y * bz, cy = Z * bx - X * bz, cz = -Y * bx, cone = o.cone == null ? (len ? .5 : 0) : o.cone, j = o.jitter == null ? .2 : o.jitter;
      lin(_c, o.col == null ? D[1] : o.col); lin(_h, o.hue == null ? D[2] : o.hue);
      const heat = o.heat == null ? D[3] : o.heat, grav = o.grav == null ? D[6] : o.grav, drag = o.drag == null ? D[7] : o.drag, al = o.alpha == null ? D[8] : o.alpha, a0 = Math.random() * 6.283;
      for (let i = 0; i < n; i++) {
        const k = M.head; M.head = (k + 1) % MAX;
        let x = pos.x, y = pos.y || 0, z = pos.z, dx, dy, dz;
        if (o.ring != null) { const a = a0 + (i + Math.random() * .7) / n * 6.283; dx = Math.cos(a); dz = Math.sin(a); dy = (o.rise == null ? .16 : o.rise) * rnd(.4, 1.4); x += dx * o.ring; z += dz * o.ring; }
        else { const q = rnd(cone, 1), r = Math.sqrt(Math.max(0, 1 - q * q)), a = Math.random() * 6.283, u = r * Math.cos(a), v = r * Math.sin(a); dx = q * X + u * bx + v * cx; dy = q * Y + v * cy; dz = q * Z + u * bz + v * cz; }
        const s = rnd(sp[0], sp[1]), life = rnd(lf[0], lf[1]), g = rnd(.75, 1.3), sh = rnd(.86, 1.12), born = M.t + (o.delay || 0) + (id === 2 || id === 3 ? 0 : Math.random() * .03);
        A.aP.setXYZW(k, x + (Math.random() - .5) * j, Math.max(.02, y + (Math.random() - .5) * j), z + (Math.random() - .5) * j, born);
        A.aV.setXYZW(k, dx * s, dy * s, dz * s, life); A.aC.setXYZW(k, _c.r * sh, _c.g * sh, _c.b * sh, id); A.aE.setXYZW(k, _h.r, _h.g, _h.b, heat);
        A.aS.setXYZW(k, sz[0] * g, sz[1] * g, Math.random(), drag); A.aG.setXY(k, grav, al);
        M.until = Math.max(M.until, born + life);
      }
      M.count = Math.min(MAX, M.count + n);
      const wrap = first + n > MAX, lo = wrap ? 0 : first, hi = wrap ? MAX : first + n;
      for (const a in A) { const r = A[a].updateRange, s = A[a].itemSize, st = r.count > 0 ? Math.min(r.offset, lo * s) : lo * s, en = Math.max(r.count > 0 ? r.offset + r.count : 0, hi * s); r.offset = st; r.count = en - st; }
      M.dirty = true; M.geo.instanceCount = M.count; M.mesh.visible = true;
    },

    vfxDust(pos, r, o = {}) {
      if (!PB.tier(this)) return;
      const f = o.force == null ? 1 : o.force, col = o.col == null ? K.earth(this, pos.x, pos.z) : o.col; _p.set(pos.x, .12, pos.z);
      if (o.dir) this.vfxMatter(_p, Math.round(6 * f + 3), { kind: 'dust', col, dir: _v.set(o.dir.x, .28, o.dir.z), cone: .72, speed: [2 * r, 4.2 * r], size: [.22, .55 + .35 * r], jitter: .5, life: [.5, 1], alpha: .42 });
      else {
        this.vfxMatter(_p, Math.round(9 + 4 * r * f), { kind: 'dust', col, ring: r * .35, speed: [2.2 * r, 3.9 * r], drag: 3.6, size: [.22 + .05 * r, .55 + .24 * r], life: [.55, 1.15], alpha: .44, rise: .12 });
        this.vfxMatter(_p, Math.round(4 * f), { kind: 'dust', col, dir: _v.set(0, 1, 0), cone: .7, speed: [1.5, 3.6 * f], size: [.3, .5 + .22 * r], life: [.6, 1.2], jitter: r * .5, alpha: .36 });
      }
      const n = o.chips == null ? Math.round(8 * f + r * 2) : o.chips;
      if (n) this.vfxMatter(_p, n, { kind: 'chip', col, dir: o.dir ? _v.set(o.dir.x, .9, o.dir.z) : _v.set(0, 1, 0), cone: o.dir ? .55 : .35, speed: [3, 5 + 2.5 * f], size: [.035, .1], jitter: r * .4 });
    },
    vfxBlast(pos, r, o = {}) {
      if (!PB.tier(this)) return;
      const f = o.force == null ? 1 : o.force, hue = o.hue == null ? 0xff6a1c : o.hue; _p.set(pos.x, Math.max(.3, pos.y || 0), pos.z);
      this.vfxMatter(_p, Math.round(12 * f + 2 * r), { kind: o.arcane ? 'arcane' : 'flame', hue, dir: _v.set(0, 1, 0), cone: -.25, speed: [1.6 * r, 4 * r], drag: 5, size: [.18 * r + .15, .42 * r + .2], life: [.24, .55], jitter: r * .3 });
      if (o.smoke !== 0) this.vfxMatter(_p, Math.round((o.smoke || 1) * (5 + 2 * r)), { kind: 'smoke', hue, heat: .8, col: o.col, dir: _v.set(0, 1, 0), cone: -.1, speed: [.8 * r, 2 * r], drag: 2.8, size: [.2 * r + .1, .55 * r + .4], life: [.8, 1.7], jitter: r * .4, delay: .05, alpha: .5 });
    },
    vfxShards(pos, r, o = {}) {
      if (!PB.tier(this)) return;
      const hue = o.hue == null ? 0x9fe6ff : o.hue; _p.set(pos.x, Math.max(.2, pos.y || 0), pos.z);
      this.vfxMatter(_p, o.n || Math.round(10 + 5 * r), { kind: 'ice', hue, col: o.col, dir: o.dir || _v.set(0, 1, 0), cone: o.dir ? .5 : .1, speed: [2 + r, 5 + 1.6 * r], size: [.05, .10 + .03 * r], jitter: r * .5 });
      this.vfxMatter(_p, Math.round(4 + 2 * r), { kind: 'mist', ring: r * .3, speed: [r, 2.2 * r], size: [.3, .6 + .28 * r], life: [.6, 1.2], alpha: .28, rise: .1 });
    },
    // for the warm-up behind the loading screen
    vfxKitWarm() { if (!this._matter && PB.on && this.scene) this._matter = make(this); return this._matter && this._matter.mesh; }
  });

  const upd = GP.updateMMOWorld, init = GP.initMMOWorld;
  GP.initMMOWorld = function () { const r = init.apply(this, arguments); try { this.vfxKitWarm(); } catch (e) { console.warn('[vfxkit]', e); } return r; };
  GP.updateMMOWorld = function (dt) {
    const r = upd.apply(this, arguments), M = this._matter; if (!M) return r;
    M.t += dt; K.live = M.t < M.until ? M.count : 0;
    // drawn once, off screen, while the title is up: the program is ready before the first blow
    M.mesh.visible = K.live > 0 || M.t < .25; M.geo.instanceCount = Math.max(1, K.live);
    if (M.dirty) { M.dirty = false; for (const a in M.A) M.A[a].needsUpdate = true; }
    if (!M.mesh.visible) return r;
    const U = M.U, cam = this.camera, sun = this.sunLight, hem = this.hemiLight; U.uTime.value = M.t;
    if (cam) {
      if (sun) { _v.copy(sun.position).sub(sun.target.position); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); U.uSunV.value.copy(_v.normalize().transformDirection(cam.matrixWorldInverse)); U.uSun.value.copy(sun.color).multiplyScalar(Math.min(2.4, sun.intensity) * .95); }
      if (hem) U.uAmb.value.copy(hem.color).lerp(hem.groundColor, .25).multiplyScalar(Math.min(1.4, hem.intensity) * .8);
      U.uUpV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse);
      const p = this.player && this.player.pos; if (p) U.uHeroV.value.set(p.x, (p.y || 0) + 1.1 + (this.terrainVisualHeight ? this.terrainVisualHeight(p.x, p.z) : 0), p.z).applyMatrix4(cam.matrixWorldInverse);
      // a spell that darkens the day darkens the dust too
      const S = this._slash, k = S && S.k; if (k > .01) { const t = S.dim.material.uniforms.uTint.value; for (const u of [U.uSun.value, U.uAmb.value]) { u.r *= 1 + (t.r - 1) * k; u.g *= 1 + (t.g - 1) * k; u.b *= 1 + (t.b - 1) * k; } }
    }
    return r;
  };
})();
