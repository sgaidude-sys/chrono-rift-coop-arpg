/* =============================================================================
 * mmo_paint.js — the painted world: one look for every region
 *  CR_PAINT.on              desktop; off on phones, ?fx=low and ?paint=0 (the look before it)
 *  CR_PAINT.light(g, ...)   sky, haze, sun and fill colours, called by applyDayNight before the ground
 *                           bounce (mmo_ibl.js), so scenery, grass, water and heroes all follow it
 *  CR_PAINT.SKY             clouds and sky for the dome in mmo_sky.js   (#define SKY_PAINT)
 *  CR_PAINT.water(src)      the lakes in mmo_water.js: clear shallows, deep blue, a long sun path
 *  CR_PAINT.finish          colour finish read by the last pass in mmo_gtao.js
 *  No files, no extra draws. The sky costs less than the one it replaces (fewer noise reads).
 * ============================================================================= */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const P = window.CR_PAINT = { on: Q.get('paint') !== '0' && Q.get('fx') !== 'low' && !touch };
  if (!P.on || typeof THREE === 'undefined') { P.on = false; return; }

  // ---- palettes: h horizon · z zenith · f haze · s sunlight · a light from the sky · m haze strength ----
  const PAL = {
    meadows:     { h: 0xc4e9ff, z: 0x2b7bea, f: 0xa9d9f7, s: 0xfff1d0, a: 0xa6d3ff, m: .72 },
    whisperwood: { h: 0xcdf3df, z: 0x3493dc, f: 0x9fdfcb, s: 0xffe296, a: 0x9fdcdc, m: .86 },
    catacombs:   { h: 0xc9e2e4, z: 0x4588c4, f: 0x9ecbd2, s: 0xfff0d2, a: 0xa9cfe2, m: .80 },
    badlands:    { h: 0xffe0b4, z: 0x3a94ee, f: 0xf8d2a8, s: 0xffd594, a: 0xc2ccf4, m: .78 },
    frostpeak:   { h: 0xe2f4ff, z: 0x459ff5, f: 0xcfe9fc, s: 0xfff6e4, a: 0xb4daff, m: .80 },
    breach:      { h: 0xe9c8ff, z: 0x4a5fe0, f: 0xbfb4f4, s: 0xf6e6ff, a: 0xb8b8ff, m: .78 },
    infernal:    { h: 0xe0602a, z: 0x2c1c48, f: 0x7e3d38, s: 0xffb67c, a: 0x94749c, m: .84 },
    citadel:     { h: 0xffd2e8, z: 0x5a64de, f: 0xd3c1ee, s: 0xffecd0, a: 0xc4bcfa, m: .78 }
  };
  PAL.ashenvale_bastion = PAL.meadows;
  // ---- mood: what the shade leans to, what the light leans to (multiplied in the last pass; daylight only) ----
  const MOOD = {
    meadows: [.96, 1.00, 1.06, 1.04, 1.01, .94], whisperwood: [.82, 1.01, 1.08, 1.10, 1.03, .80], catacombs: [.86, 1.00, 1.06, 1.00, 1.03, .93], badlands: [1.00, .87, 1.08, 1.11, .99, .82],
    frostpeak: [.84, .97, 1.14, 1.02, 1.01, 1.00], breach: [.94, .90, 1.15, 1.05, .98, 1.06], infernal: [.94, .84, 1.04, 1.10, .96, .80], citadel: [.92, .88, 1.13, 1.09, .98, .99]
  };
  P.shade = new THREE.Vector3(1, 1, 1); P.glow = new THREE.Vector3(1, 1, 1);
  const lean = (v, o, i, w, k) => { v.x += (1 + (o[i] - 1) * w - v.x) * k; v.y += (1 + (o[i + 1] - 1) * w - v.y) * k; v.z += (1 + (o[i + 2] - 1) * w - v.z) * k; };
  const GOLD = { h: 0xffcf72, z: 0x4b9ccb, f: 0xf3cb94, s: 0xffc27a, a: 0xb9b6e0 };
  const NIGHT = { h: 0x31559a, z: 0x0a1c52, f: 0x294885, s: 0xb8d0ff, a: 0x6b8fdc };
  // how each region's clouds take the light: white, but smoke over the lava
  PAL.infernal.cl = 0x6a4440; PAL.catacombs.cl = 0xe4eeee;
  for (const k in PAL) PAL[k].w = PAL[k].cl || 0xffffff;
  GOLD.w = NIGHT.w = 0xffffff;
  const KEYS = ['h', 'z', 'f', 's', 'a', 'w'], tint = (o) => { const r = {}; for (const k of KEYS) r[k] = new THREE.Color(o[k]); return r; };
  for (const k in PAL) if (!PAL[k].c) PAL[k].c = tint(PAL[k]);
  const gold = tint(GOLD), dark = tint(NIGHT), now = tint(PAL.meadows), T = new THREE.Color(), T3 = new THREE.Vector3(); let mist = PAL.meadows.m, set = false;

  P.leaf = { value: new THREE.Vector3(1, 1, 1) };      // what the hour does to every crown: gold at dusk, dim blue at night
  P.light = (g, day, night, golden, sunUp, dt) => {
    const U = g.skyUniforms, p = PAL[g.currentZone] || PAL.meadows, k = !set || !dt ? 1 : 1 - Math.exp(-dt * 1.1); set = true;
    for (const c of KEYS) now[c].lerp(p.c[c], k);
    mist += (p.m - mist) * k;
    { const o = MOOD[g.currentZone] || MOOD.meadows, w = .25 + .75 * Math.min(1, Math.max(0, day)); lean(P.shade, o, 0, w, k); lean(P.glow, o, 3, w * (1 - .5 * golden), k); }
    const G = golden * .82, D = Math.min(1, Math.max(0, day));
    const mix = (c) => T.copy(now[c]).lerp(gold[c], G * (c === 'z' ? .8 : 1)).lerp(dark[c], 1 - D);
    U.uHorizonColor.value.copy(mix('h')).multiplyScalar(1 + .12 * D);
    U.uZenithColor.value.copy(mix('z')).multiplyScalar(1 + .12 * D);
    U.uFogColor.value.copy(mix('f')); g.scene.fog.color.copy(T);
    P.leaf.value.set(1, 1, 1).lerp(T3.set(1.10, .84, .62), G * D).lerp(T3.set(.30, .40, .58), 1 - D);
    if (U.uPuff) U.uPuff.value.copy(now.w);
    g.scene.fog.density *= mist;
    g.sunLight.color.lerp(mix('s'), .72);
    g.sunLight.intensity *= 1 + .10 * D;
    g.hemiLight.color.lerp(mix('a'), .66);
    g.hemiLight.intensity *= 1.16 + .10 * golden;
  };

  // ---- sky: heaped banks standing on the horizon, a few high brush strokes. `sky`, `dir`, `elev`, `h`, `sd` come from the dome. ----
  P.SKY = {
    uniforms: () => ({ uPuff: { value: new THREE.Color(1, 1, 1) } }),
    pars: `
    uniform vec3 uPuff;
    // one row of heaped clouds: round puffs on a flat base, each lit as a ball. p = colour, a = cover
    vec4 pRow(float az, float e, float N, float size, float base, float t, vec3 L, vec3 lit, vec3 mid, vec3 low) {
      float u = az * N + t, id = floor(u); vec4 acc = vec4(0.0);
      for (int c = -1; c <= TURNS(1); c++) {
        float k = mod(id + float(c), N), s0 = h1(k * 3.7 + N), s1 = h1(k * 9.1 + N * 2.0);
        if (s0 < 0.24) continue;
        vec2 p = vec2((u - id - float(c) - 0.5 - (s1 - 0.5) * 0.5) * 6.2832 / N, e - base * (0.75 + 0.7 * s1)) / (size * (0.55 + 0.75 * s0));
        if (abs(p.x) > 1.7 || p.y < -0.25 || p.y > 1.35) continue;
        p += (vec2(vnoise(p * 5.0 + k * 7.0), vnoise(p * 5.0 + k * 7.0 + 31.0)) - 0.5) * 0.20 + (vec2(vnoise(p * 13.0 + k), vnoise(p * 13.0 + k + 17.0)) - 0.5) * 0.085;
        float w = 0.0, m = -1.0; vec3 n = vec3(0.0);
        for (int j = 0; j < TURNS(8); j++) {
          float f = float(j), r0 = h1(k * 17.0 + f * 5.3), x = (f < 5.0 ? (f / 4.0 * 2.0 - 1.0) : (f - 6.0) * 0.52) + (r0 - 0.5) * 0.34, g = max(0.0, 1.0 - x * x * 0.62);
          float r = (0.22 + 0.24 * r0) * (0.55 + 0.55 * g); vec2 q = (p - vec2(x * 0.98, (f < 5.0 ? 0.10 : 0.34 + 0.20 * r0) * g + 0.04)) / r; float d = dot(q, q), v = 1.0 - sqrt(d);
          m = max(m, v * r); if (d < 1.0) { float z = sqrt(1.0 - d), o = exp((z * r + q.y * r * 0.4) * 26.0); w += o; n += vec3(q, z) * o; }
        }
        // the body behind the puffs: no holes, no arches
        vec2 bq = p / vec2(0.98, 0.46); float bd = dot(bq, bq); m = max(m, (1.0 - sqrt(bd)) * 0.40);
        if (bd < 1.0) { float z = sqrt(1.0 - bd), o = exp(z * 0.13 * 26.0); w += o; n += vec3(bq * vec2(0.6, 0.8), z) * o; }
        float cover = smoothstep(0.0, 0.035, m) * smoothstep(-0.05, 0.05, p.y); if (cover <= 0.0) continue;
        n = normalize(n / max(w, 1e-4) + vec3(0.0, 0.0, 0.001)); float lum = dot(n, L) * 0.5 + 0.5; lum = lum * 0.78 + 0.26 * smoothstep(0.0, 0.85, p.y);
        vec3 cl = mix(low, mid, smoothstep(0.38, 0.56, lum)); cl = mix(cl, lit, smoothstep(0.60, 0.80, lum)); cl = mix(cl, lit, 0.55 * (1.0 - smoothstep(0.0, 0.10, m)) * step(0.45, lum));
        acc = mix(acc, vec4(cl, 1.0), cover); acc.a = max(acc.a, cover);
      }
      return acc;
    }
    vec3 pSky(vec3 sky, vec3 dir, float elev, float sd, float sunVis) {
      if (elev <= 0.0) return sky;
      float eve = 1.0 - smoothstep(0.05, 0.42, uSunDir.y);
      vec3 lit = mix(vec3(1.55, 1.53, 1.48), vec3(1.50, 1.10, 0.66), eve) * mix(0.42, 1.0, uDay); lit = mix(uHorizonColor * 1.3, lit, 0.25 + 0.75 * uDay) * uPuff;
      vec3 mid = mix(uHorizonColor, uZenithColor, 0.16) * 1.14 * mix(vec3(1.0), uPuff, 0.8), low = mix(uHorizonColor, uZenithColor, 0.34) * 1.08 * mix(vec3(1.0), uPuff, 0.8);
      // high strokes: long, thin, combed one way
      vec2 uv = dir.xz / (elev + 0.30); float t = uTime * 0.0022;
      float s = vnoise(vec2(uv.x * 0.8 + uv.y * 0.3, uv.y * 3.4 - uv.x * 0.7) + t * 2.0) * 0.55 + vnoise(vec2(uv.x * 1.7, uv.y * 8.5 - uv.x * 1.6) + 9.0 - t * 3.0) * 0.30 + vnoise(uv * 0.7 + 21.0) * 0.30;
      sky = mix(sky, lit, smoothstep(0.62, 0.98, s) * smoothstep(0.16, 0.50, elev) * 0.42 * mix(0.35, 1.0, uDay));
      if (elev < 0.50) {
        vec2 d = normalize(dir.xz), sn = normalize(uSunDir.xz + 1e-4); float az = atan(d.y, d.x) / 6.2832 + 0.5;
        vec3 L = normalize(vec3((d.x * sn.y - d.y * sn.x) * 0.9, 0.72, -dot(d, sn) * 0.55 + 0.12));
        float hz = exp(-elev * 9.0), night = mix(0.60, 1.0, uDay);
        if (elev < 0.16) { vec4 a = pRow(az, elev, 28.0, 0.075, 0.020, uTime * 0.0010, L, lit, mid, low); sky = mix(sky, mix(a.rgb, uFogColor * 1.05, 0.30 + 0.45 * hz), a.a * 0.92 * night); }
        vec4 a = pRow(az, elev, 12.0, 0.175, 0.062, uTime * 0.0016, L, lit, mid, low);
        a.rgb += vec3(1.0, 0.80, 0.50) * pow(sd, 6.0) * 0.35 * sunVis;
        sky = mix(sky, mix(a.rgb, uFogColor * 1.05, 0.55 * hz), a.a * 0.97 * night);
      }
      return sky;
    }`
  };

  // ---- lakes ----
  const part = (src, from, to, by) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw Error('[Water] paint: ' + from); return src.slice(0, a) + by + src.slice(b); };
  P.water = (f) => {                                              // f: the lake shader after realWater()
    f = part(f, 'float gust =', 'float warp2 =', `float gust = smoothstep(0.30, 0.70, wn(p * 0.017 + uTime * 0.025));
      float farK = smoothstep(18.0, 140.0, camD);
      vec2 g = ((w1.rg - 0.5) * 0.46 + sB * 0.30 * (1.0 - 0.6 * farK)) * (0.35 + 0.60 * gust);
      `);
    f = part(f, '      float glint = min(', '      col = mix(col, skyC, fres);', `      // the sun lies on the water as one long road, broken into strokes
      vec2 toS = normalize(uKeyDir.xz + 1e-5), look = normalize(-V.xz); float along = dot(look, toS), off = abs(look.x * toS.y - look.y * toS.x);
      float road = exp(-off * off * mix(26.0, 60.0, smoothstep(0.1, 0.5, uKeyDir.y))) * step(0.0, along), stroke = smoothstep(0.50, 0.66, w1.b * 0.6 + w2.b * 0.4 + 0.10 * road);
      float glint = (pow(sd, 260.0) * 1.8 + road * stroke * 0.85 * (0.35 + 0.65 * farK) * (1.0 - smoothstep(0.45, 0.95, uKeyDir.y))) * up; glint = min(glint, 1.8);
      float through = depth * (1.0 + 0.45 / max(V.y, 0.25)), dk = 1.0 - exp(-through * 0.50);
      vec3 light = uKeyCol * (0.42 + 0.22 * clamp(dot(N, uKeyDir), 0.0, 1.0)) + uAmbCol * 1.10;
      vec3 bodyC = mix(vec3(0.30, 0.82, 0.76), vec3(0.055, 0.46, 0.66), smoothstep(0.0, 0.55, dk));
      bodyC = mix(bodyC, vec3(0.030, 0.235, 0.52), smoothstep(0.50, 1.0, dk));
      vec3 col = bodyC * light * 0.80;
      // light nets on the bed
      float net = smoothstep(0.62, 0.95, 1.0 - 2.6 * abs(w2.b - 0.5) - 1.2 * abs(w1.b - 0.5)) * exp(-depth * 1.2) * smoothstep(0.02, 0.25, depth);
      col += uKeyCol * vec3(0.34, 0.40, 0.34) * net * up * (1.0 - fres);
`);
    f = f.replace('col = mix(col, skyC, fres);', 'col = mix(col, skyC, min(fres * 1.08, 0.86));');
    f = f.replace('smoothstep(0.52, 0.74, lace) * 0.26;', 'smoothstep(0.46, 0.62, lace) * 0.55;').replace(' + n * 0.05, depth)) * (0.10 + 0.72', ' + n * 0.07, depth)) * (0.34 + 0.62');
    return f.replace('mix(0.10, 0.965, dk)', 'mix(0.16, 0.97, dk)');
  };

  // ---- surfaces: every lit material but the drawn people (TOON). Dark grain lifts toward the tone around it, colour comes up. ----
  const SC = THREE.ShaderChunk, LP = 'lights_physical_fragment';
  SC[LP] = `
  #ifndef TOON
  {
    float pL = max(dot(diffuseColor.rgb, vec3(.30, .59, .11)), 1e-4), pT = pL < .34 ? mix(pL, .34 * pow(pL / .34, .62), .72) : pL;
    diffuseColor.rgb = max(mix(vec3(1.), diffuseColor.rgb / pL, 1.20), vec3(0.)) * pT;
  }
  #endif
` + SC[LP];

  // ---- people: their paint was mixed for a curve that fades bright colour; this one does not, so skin is kept from turning orange ----
  P.people = (k, s) => `{vec3 pa=reflectedLight.directDiffuse,pb=reflectedLight.indirectDiffuse;const vec3 pw=vec3(.3,.59,.11);float pm=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),pn=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)),pd=(diffuseColor.r+diffuseColor.g+diffuseColor.b)-pm-pn,
        warm=step(diffuseColor.g,diffuseColor.r)*step(diffuseColor.b,diffuseColor.g),ps=mix(.37,${s},smoothstep(.12,.40,dot(diffuseColor.rgb,pw))),
        pk=mix(ps,.86,smoothstep(.80,.95,1.-pn/max(pm,.01))*smoothstep(.03,.12,pm)*mix(1.,smoothstep(.36,.22,pn/max(pd,.01)),warm));   // eyes keep their colour; dark skin, just as strong but never without its blue, stays skin
      reflectedLight.directDiffuse=mix(vec3(dot(pa,pw)),pa,pk)*${k};reflectedLight.indirectDiffuse=mix(vec3(dot(pb,pw)),pb,pk);}`;

  // ---- finish: x midtone lift · y colour · z shade tint · w contact shade ----
  P.finish = new THREE.Vector4(.90, 1.16, 1, .62);
})();
