/* =============================================================================
 * Chrono-Rift — procedural skill VFX & combat juice (zero texture files)
 *
 *  VFX manager (all pooled, additive GLSL, terrain-aware):
 *    • core flash      — camera-facing star burst with a white-hot core
 *    • sparks          — 1 GPU instanced draw; velocity-stretched streaks with drag + gravity
 *    • slash arc       — sweeping crescent with scrolling energy noise and a hot edge
 *    • rune ring       — ground sigil (rings, rotating glyph band, hexagram) drawn in polar space
 *    • shockwave wall  — expanding open cylinder (also used as a directional "sonic boom")
 *    • energy pillars  — rising cylinders with upward-scrolling streaks
 *    • ribbon trails   — energy sheet following the hero through dashes / leaps / blinks
 *    • VFX lights      — 4 pooled "lights" evaluated only in the ground + grass shaders
 *                        (the scene deliberately has no THREE.PointLights)
 *
 *  Three signature archetypes per class: elemental DASH-SLASH, AoE GROUND SLAM with
 *  rising pillars, CHARGED PROJECTILE BURST. Effects play for remote peers too.
 *
 *  Combat juice: damped-spring directional camera kick, FOV punch on heavy casts,
 *  70 ms hit-stop on heavy skill impacts, 0.1 s Fresnel rim flash on hit enemies
 *  (white or elemental), stacked + scaled damage numbers.
 * ============================================================================= */
(function () {
  'use strict';
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }';
  const TU = window.TERRAIN_UNIFORMS || {};

  // element colours (match mmo_combatfx.js)
  const ELEMC = { pyro: 0xff6a3d, hydro: 0x35b8ff, electro: 0xc070ff, cryo: 0x9cf2ff };
  const SKILL_ELEM = {
    vanguard: { 2: 'electro', 3: 'electro', 4: 'hydro', 5: 'electro' },
    ranger: { 2: 'cryo', 3: 'hydro', 4: 'electro', 5: 'hydro' },
    arcanist: { 2: 'electro', 3: 'electro', 4: 'cryo', 5: 'cryo' },
    berserker: { 2: 'pyro', 3: 'electro', 4: 'pyro', 5: 'pyro' }
  };
  const PAL = {
    vanguard: { core: 0xffe9b0, main: 0xffa818 },
    ranger: { core: 0xc8ffe6, main: 0x1fd67a },
    arcanist: { core: 0xe4ccff, main: 0x9a4dff },
    berserker: { core: 0xffd2a8, main: 0xff2a3c }
  };

  // ---------------------------------------------------------------------------
  // GLSL
  // ---------------------------------------------------------------------------
  const NOISE = `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`;

  const V_TERRAIN_MESH = `
    ${TERR}
    vec4 crWorld(vec3 p) { vec4 w = modelMatrix * vec4(p, 1.0); w.y += terrainHeightAt(w.xz); return w; }`;

  const FLASH_V = `
    ${TERR}
    uniform float uScale;
    varying vec2 vL;
    void main() {
      vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      c.y += terrainHeightAt(c.xz);
      vec4 mv = viewMatrix * c;
      mv.xy += position.xy * uScale;
      vL = position.xy * 2.0;
      gl_Position = projectionMatrix * mv;
    }`;
  const FLASH_F = `
    uniform float uT; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore;
    varying vec2 vL;
    void main() {
      float d = length(vL);
      float a = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
      float k = 1.0 - uT;
      float snap = k * k;
      float core = exp(-d * d * 26.0) * k;
      float glow = exp(-d * 4.8) * snap;
      // Sharp 4-point primary anime cross + rotated 4-point secondary flare
      float c = cos(uSeed * 0.5), s = sin(uSeed * 0.5);
      vec2 p = vec2(vL.x * c - vL.y * s, vL.x * s + vL.y * c);
      float cross4 = exp(-abs(p.x) * (20.0 + 18.0 * d)) * exp(-abs(p.y) * 2.4)
                   + exp(-abs(p.y) * (20.0 + 18.0 * d)) * exp(-abs(p.x) * 2.4);
      float diag = pow(max(1e-4, 1.0 - abs(sin((a + uSeed * 0.5) * 2.0 + 0.7854))), 22.0) * exp(-d * 3.0);
      // Fine uneven rays thrown outwards. A closed ring here read as a white bubble.
      float haloR = clamp(uT * 0.85, 0.04, 0.92);
      float spread = pow(abs(sin(a * 6.5 + uSeed) * sin(a * 10.5 - uSeed * 2.3)), 5.0) * (0.55 + 0.45 * sin(a * 3.0 + uSeed * 4.0));
      float halo = max(spread, 0.0) * smoothstep(haloR + 0.12, haloR - 0.05, d) * smoothstep(haloR * 0.25, haloR * 0.8, d) * (1.0 - smoothstep(0.45, 1.0, uT)) * 1.1;
      float star = (cross4 * 1.15 + diag * 0.8) * snap;
      vec3 col = uCore * (core * 1.65 + cross4 * snap * 0.65 + halo * 0.5) + uColor * (glow * 0.65 + star * 1.45 + halo * 1.05);
      gl_FragColor = vec4(min(col * (1.0-smoothstep(0.72, 1.0, d)), vec3(3.2)), 1.0);
    }`;

  const SPARK_V = `
    ${TERR}
    uniform float uTime;
    attribute vec4 aP0B; attribute vec4 aVL; attribute vec4 aColW; attribute vec2 aPhys;
    varying float vA; varying vec3 vCol; varying float vU; varying float vV;
    vec3 posAt(float t) {
      float k = max(aPhys.x, 0.001);
      vec3 p = aP0B.xyz + aVL.xyz * ((1.0 - exp(-k * t)) / k);
      p.y -= 0.5 * aPhys.y * t * t;
      p.y += terrainHeightAt(p.xz);
      return p;
    }
    void main() {
      float age = uTime - aP0B.w;
      if (age < 0.0 || age > aVL.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
      float k = age / aVL.w;
      vec4 va = viewMatrix * vec4(posAt(age), 1.0);
      vec4 vb = viewMatrix * vec4(posAt(max(0.0, age - 0.05)), 1.0);
      vec2 dd = va.xy - vb.xy;
      float L = length(dd);
      vec2 d2 = L > 1e-4 ? dd / L : vec2(0.0, 1.0);
      vec2 perp = vec2(-d2.y, d2.x);
      vec3 p = mix(vb.xyz, va.xyz, position.x);
      p.xy += d2 * (position.x - 0.5) * 0.05;
      p.xy += perp * position.y * aColW.w * (1.0 - k * 0.6);
      vA = (1.0 - k) * (1.0 - k);
      vCol = aColW.rgb; vU = position.x; vV = position.y;
      gl_Position = projectionMatrix * vec4(p, 1.0);
    }`;
  const SPARK_F = `
    varying float vA; varying vec3 vCol; varying float vU; varying float vV;
    void main() {
      float across = max(0.0,1.0 - vV*vV);
      across *= smoothstep(.0,.33,vU)*(1.0-smoothstep(.81,1.0,vU));
      float head = smoothstep(0.45, 1.0, vU);
      float b = vA * (0.28 + 0.72 * vU) * across;
      vec3 col = vCol * b * 2.35 + vec3(1.0, 0.99, 0.95) * (pow(max(1e-4, across), 5.0) * head * vA * 1.15);
      gl_FragColor = vec4(col, 1.0);
    }`;

  const ARC_V = `
    ${V_TERRAIN_MESH}
    uniform float uArc; uniform float uR0;
    attribute float aA; attribute float aR;
    varying float vA; varying float vR;
    void main() {
      float ang = (aA - 0.5) * uArc;
      float r = mix(uR0, 1.0, aR);
      // Bow the sweep and curl the inner edge down. A planar slash vanishes
      // when the camera pitch and the combo tilt line up.
      float crown = 4.0*aA*(1.0-aA);
      float lift = .081*crown - (.045 + .135*crown)*(1.0-aR);
      vec3 p = vec3(sin(ang)*r, lift, cos(ang)*r);
      vA = aA; vR = aR;
      gl_Position = projectionMatrix * viewMatrix * crWorld(p);
    }`;
  const ARC_F = `
    ${NOISE}
    uniform float uT; uniform float uTime; uniform float uSeed; uniform float uDir;
    uniform vec3 uColor; uniform vec3 uCore;
    varying float vA; varying float vR;
    void main() {
      float a = uDir > 0.0 ? vA : 1.0 - vA;
      // A fast leading edge and two curved filaments taper into the wake.
      float head = 1.08 * (1.0 - pow(max(.0001,1.0 - min(1.0,uT*1.82)),2.0));
      float lag = head - a;
      float m = smoothstep(-.035, .04, lag) * (1.0 - smoothstep(.08,.89,lag));
      float taper = max(0.0,4.0*a*(1.0-a));
      float grain = vn(vec2(a*18.0-uT*4.0+uSeed, vR*13.0));
      float d = .962 - vR - (1.0-taper)*.085;
      float edge = 1.0 - smoothstep(.009,.060,abs(d));
      float veil = (1.0-smoothstep(.01,.18+.40*taper,d))*smoothstep(-.035,.055,d);
      float echo = (1.0-smoothstep(.0,.024,abs(d-.18*taper))) * grain;
      float fade = (1.0-smoothstep(.36,1.0,uT))*smoothstep(.0,.12,taper);
      vec3 col = (uCore*edge*1.85 + uColor*(veil*(.26+.7*grain)+echo*.85))*m*fade;
      gl_FragColor = vec4(col, 1.0);
    }`;

  const RUNE_V = `
    ${V_TERRAIN_MESH}
    varying vec2 vL;
    void main() {
      vL = position.xz;
      vec4 w = crWorld(position);
      w.y += 0.07;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const RUNE_F = `
    ${NOISE}
    uniform float uT; uniform float uRot; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore;
    varying vec2 vL;
    float ring(float r, float rad, float w) { return smoothstep(w, 0.0, abs(r - rad)); }
    void main() {
      float r = length(vL);
      if (r > 1.0) discard;
      float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
      float grow = 1.0 - pow(max(1e-4, 1.0 - clamp(uT * 3.2, 0.0, 1.0)), 3.0);
      float vis = smoothstep(grow + 0.03, grow - 0.03, r);
      float rings = ring(r, 0.965, 0.014) + ring(r, 0.905, 0.006) + ring(r, 0.64, 0.010) * 0.8 + ring(r, 0.33, 0.008) * 0.6;
      // glyph band
      float a01 = fract((ang + uRot) / 6.28318);
      float cells = 26.0;
      float ci = floor(a01 * cells), cf = fract(a01 * cells);
      float rb = (r - 0.68) / 0.19;
      float inBand = step(0.12, cf) * step(cf, 0.88) * step(0.0, rb) * step(rb, 1.0);
      float gx = floor(cf * 3.0), gy = floor(rb * 3.0);
      float sv = smoothstep(0.2, 0.0, abs(fract(cf * 3.0) - 0.5)) * step(0.45, h21(vec2(ci * 7.0 + gx, gy + uSeed)));
      float sh = smoothstep(0.2, 0.0, abs(fract(rb * 3.0) - 0.5)) * step(0.55, h21(vec2(ci * 3.0 + gy, gx + uSeed * 2.0)));
      float glyph = inBand * max(sv, sh);
      // hexagram
      float hex = 0.0;
      for (int k = 0; k < 6; k++) {
        float th = float(k) * 1.0472 - uRot * 1.6;
        hex += smoothstep(0.012, 0.0, abs(dot(vL, vec2(cos(th), sin(th))) - 0.3)) * step(r, 0.62);
      }
      float fill = smoothstep(0.97, 0.0, r) * 0.05 + smoothstep(0.35, 0.0, r) * 0.08;
      float fade = 1.0 - smoothstep(0.45, 1.0, uT);
      float I = (rings + glyph * 0.85 + min(hex, 1.0) * 0.7 + fill) * vis * fade;
      vec3 col = uColor * I * 1.65 + uCore * rings * vis * fade * 0.45;
      gl_FragColor = vec4(min(col, vec3(3.0)), 1.0);
    }`;

  const GRING_V = `
    ${V_TERRAIN_MESH}
    varying vec2 vL;
    void main() {
      vL = position.xz;
      vec4 w = crWorld(position);
      w.y += 0.08;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const GRING_F = `
    ${NOISE}
    uniform float uT; uniform float uSeed; uniform float uThick; uniform vec3 uColor; uniform vec3 uCore;
    varying vec2 vL;
    void main() {
      float r = length(vL);
      if (r > 1.0 || r < 0.01) discard;
      float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
      float n = vn(vec2(ang * 5.0 + uSeed, r * 7.0 - uT * 6.0));
      float outerIn = 1.0 - uThick;
      float wave = smoothstep(outerIn, 0.95, r) * smoothstep(1.0, 0.955, r);
      float rim = smoothstep(0.92, 0.968, r) * smoothstep(1.0, 0.972, r);
      float innerHarm = smoothstep(0.055, 0.0, abs(r - 0.68)) * (0.45 + 0.55 * n) * (1.0 - uT);
      float wisps = smoothstep(0.28, 0.88, n);
      float fade = (1.0 - uT) * (1.0 - uT * 0.4);
      float burst = 1.0 + max(0.0, 1.0 - uT * 5.0) * 0.65;
      float energy = (wave * (0.45 + 0.65 * wisps) + innerHarm * 0.55) * fade * burst;
      vec3 col = uColor * energy * 1.45 + uCore * rim * fade * burst * 1.35;
      gl_FragColor = vec4(col, 1.0);
    }`;

  const SHOCK_V = `
    ${V_TERRAIN_MESH}
    uniform float uTime; uniform float uSeed;
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vUv = uv;
      float flare = 1.0 + 0.48 * pow(max(1e-4, uv.y), 1.55) + 0.08 * sin(uv.x * 37.699 + uTime * 9.0 + uSeed) * uv.y;
      vec3 p = vec3(position.x * flare, position.y, position.z * flare);
      vec4 w = crWorld(p);
      vec4 mv = viewMatrix * w;
      vec3 nn = normalMatrix * normal;
      float nl = length(nn);
      vN = nl > 1e-4 ? nn / nl : vec3(0.0, 1.0, 0.0);
      vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const PILLAR_V = `
    ${V_TERRAIN_MESH}
    uniform float uTime; uniform float uSeed;
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vUv = uv;
      float rad = mix(1.35, 0.22, pow(max(1e-4, uv.y), 0.82)) * (1.0 + 0.16 * sin(uv.y * 9.0 - uTime * 13.0 + uSeed));
      vec3 p = vec3(
        position.x * rad + sin(uv.y * 5.0 - uTime * 8.0 + uSeed) * 0.14 * uv.y,
        position.y,
        position.z * rad + cos(uv.y * 5.0 - uTime * 8.0 + uSeed) * 0.14 * uv.y
      );
      vec4 w = crWorld(p);
      vec4 mv = viewMatrix * w;
      vec3 nn = normalMatrix * normal;
      float nl = length(nn);
      vN = nl > 1e-4 ? nn / nl : vec3(0.0, 1.0, 0.0);
      vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const SHOCK_F = `
    ${NOISE}
    uniform float uT; uniform float uTime; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore;
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vec3 nN = vN / max(length(vN), 1e-4);
      vec3 nV = vV / max(length(vV), 1e-4);
      float ndv = min(1.0, abs(dot(nN, nV)));
      float fres = pow(max(1e-4, 1.0 - ndv), 1.4);
      float uy = max(1e-4, 1.0 - vUv.y);
      float prof = pow(uy, 2.0) * smoothstep(0.0, 0.05, vUv.y + 0.015);
      float baseRim = pow(uy, 10.0);
      float n1 = vn(vec2(vUv.x * 36.0 + uSeed, vUv.y * 3.0 - uTime * 4.5));
      float n2 = vn(vec2(vUv.x * 16.0 - uSeed * 0.7, vUv.y * 6.0 - uTime * 8.0));
      float rip = n1 * 0.6 + n2 * 0.4;
      float erode = smoothstep(0.18 + vUv.y * 0.72, 0.88, rip);
      float burst = 1.0 + smoothstep(0.18, 0.0, uT) * 0.65;
      float fade = (1.0 - uT) * (1.0 - uT);
      float I = prof * (0.22 + 0.85 * erode) * (0.35 + fres) * fade * burst;
      vec3 col = (mix(uColor, uCore, baseRim * 0.65) * I + uCore * baseRim * fade * 0.55) * 1.25;
      gl_FragColor = vec4(min(col, vec3(3.2)), 1.0);
    }`;
  const PILLAR_F = `
    ${NOISE}
    uniform float uT; uniform float uTime; uniform float uSeed; uniform vec3 uColor; uniform vec3 uCore;
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vec3 nN = vN / max(length(vN), 1e-4);
      vec3 nV = vV / max(length(vV), 1e-4);
      float ndv = min(1.0, abs(dot(nN, nV)));
      float softEdge = pow(max(1e-4, ndv), 0.65);
      float fres = pow(max(1e-4, 1.0 - ndv), 1.3);
      float s1 = vn(vec2(vUv.x * 12.0 + uSeed, vUv.y * 3.2 - uTime * 7.0));
      float s2 = vn(vec2(vUv.x * 24.0 - uSeed * 0.5, vUv.y * 6.0 - uTime * 11.0));
      float streak = smoothstep(0.32, 0.92, s1 * 0.65 + s2 * 0.35);
      float prof = smoothstep(0.0, 0.12, vUv.y) * pow(max(1e-4, 1.0 - vUv.y), 1.25);
      float fade = 1.0 - smoothstep(0.35, 1.0, uT);
      float I = (0.18 + streak * 1.35) * prof * (0.35 + fres * 0.8) * softEdge * fade;
      vec3 col = mix(uColor, uCore, streak * 0.32) * I * 1.2;
      gl_FragColor = vec4(min(col, vec3(3.2)), 1.0);
    }`;

  const RIB_V = `
    ${TERR}
    attribute float aT; attribute float aS;
    varying float vT; varying float vS;
    void main() {
      vT = aT; vS = aS;
      vec3 p = position;
      p.y += terrainHeightAt(p.xz);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`;
  const RIB_F = `
    ${NOISE}
    uniform float uFade; uniform float uTime; uniform vec3 uColor; uniform vec3 uCore;
    varying float vT; varying float vS;
    void main() {
      float edge = pow(max(1e-4, abs(vS - 0.5) * 2.0), 2.5);
      float n = vn(vec2(vT * 9.0 - uTime * 7.0, vS * 3.0));
      float vt = max(1e-4, 1.0 - vT);
      float I = pow(vt, 1.6) * (0.25 + 0.75 * edge) * (0.6 + 0.4 * n) * uFade;
      vec3 col = uColor * I * 1.1 + uCore * edge * pow(vt, 5.0) * uFade * 0.7;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // VFX "lights" evaluated in the ground + grass shaders only
  const VL_PARS = `
    uniform vec4 uCrLP[4];
    uniform vec3 uCrLC[4];
    vec3 crVfxLight(vec3 wp) {
      vec3 s = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec3 d = uCrLP[i].xyz - wp;
        float a = max(0.0, 1.0 - dot(d, d) / (uCrLP[i].w * uCrLP[i].w));
        s += uCrLC[i] * a * a;
      }
      return s;
    }`;

  // the physically based look draws the same meshes with other shaders (mmo_vfxkit.js)
  const NEW = window.CR_VFXKIT && CR_VFXKIT.on ? CR_VFXKIT.FX : null;
  function addMat(vs, fs, uniforms, opts) {
    if (NEW) { vs = opts.key === 'spark' ? NEW.sparkV : vs; fs = opts.key === 'spark' ? NEW.sparkF : NEW[opts.key] || fs; }
    const m = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, TU, uniforms),
      vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: (opts && opts.side) || THREE.FrontSide,
      depthTest: !(opts && opts.noDepth)
    });
    if (NEW) Object.assign(m, CR_VFXKIT.blend);
    m.userData.noTerrain = true;                    // we displace onto the terrain ourselves
    m.customProgramCacheKey = () => 'cr-skillvfx-' + opts.key;
    return m;
  }
  const sparkColor = new THREE.Color();
  const col3 = (hex) => new THREE.Color(hex);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // arc strip: 48 segments along x 4 rings across
  function arcGeometry() {
    const SA = 48, SR = 4;
    const pos = [], aA = [], aR = [], idx = [];
    for (let i = 0; i <= SA; i++) {
      for (let j = 0; j <= SR; j++) { pos.push(0, 0, 0); aA.push(i / SA); aR.push(j / SR); }
    }
    for (let i = 0; i < SA; i++) {
      for (let j = 0; j < SR; j++) {
        const a = i * (SR + 1) + j, b = a + SR + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 1));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 1));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
    return g;
  }

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, useSkill: GP.useSkill,
    cameraRig: GP.cameraRig, upgradeEntityToGLB: GP.upgradeEntityToGLB,
    triggerEntityHitFlash: GP.triggerEntityHitFlash, applyDamageToMonster: GP.applyDamageToMonster,
  };
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

  // shared Fresnel hit-rim hook (per-material uniform, chained after the anime hook)
  function rimHook(shader, r) {
    const prev = this.userData._rimPrev;
    if (prev) prev.call(this, shader, r);
    shader.uniforms.uHitRim = this.userData.hitRim;
    const OUT = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';
    if (shader.fragmentShader.indexOf(OUT) < 0 || shader.fragmentShader.indexOf('vViewPosition') < 0) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uHitRim;')
      .replace(OUT, `if (uHitRim.a > 0.001) {
          // Short contact highlight that retreats to the silhouette.
          // Preserve surface shading and the face during a flurry of hits.
          float edge = 1.0 - clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0);
          float pulse = uHitRim.a;
          float rim = smoothstep(0.82 - pulse*0.53, 1.0, edge);
          outgoingLight += uHitRim.rgb * pulse * (rim * 1.65 + .10 * pulse);
        }
        ${OUT}`);
  }

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initSkillVfx(); } catch (e) { console.warn('[SkillVFX] init failed', e); }
    },

    initSkillVfx() {
      const S = this.scene;
      const V = this._svx = { t: 0, flashes: [], arcs: [], runes: [], grings: [], shocks: [], pillars: [], ribbons: [], lights: [], rims: [], timers: [] };
      // flashes
      const quad = new THREE.PlaneGeometry(1, 1);
      for (let i = 0; i < 14; i++) {
        const mat = addMat(FLASH_V, FLASH_F, { uScale: { value: 1 }, uT: { value: 0 }, uSeed: { value: 0 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'flash', noDepth: true });
        const m = new THREE.Mesh(quad, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 16;
        S.add(m); V.flashes.push({ m, t: 0, dur: 0.3, s0: 1, s1: 2 });
      }
      // arcs
      const ag = arcGeometry();
      for (let i = 0; i < 12; i++) {
        const mat = addMat(ARC_V, ARC_F, { uArc: { value: 2.4 }, uR0: { value: 0.55 }, uT: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uDir: { value: 1 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'arc', side: THREE.DoubleSide });
        const m = new THREE.Mesh(ag, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 15;
        S.add(m); V.arcs.push({ m, t: 0, dur: 0.42 });
      }
      // rune rings
      const rg = new THREE.PlaneGeometry(2, 2, 24, 24); rg.rotateX(-Math.PI / 2);
      for (let i = 0; i < 8; i++) {
        const mat = addMat(RUNE_V, RUNE_F, { uT: { value: 0 }, uRot: { value: 0 }, uSeed: { value: 0 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'rune' });
        const m = new THREE.Mesh(rg, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 12;
        S.add(m); V.runes.push({ m, t: 0, dur: 0.9, spin: 1 });
      }
      // terrain-conforming ground shockwave rings
      const grg = new THREE.PlaneGeometry(2, 2, 16, 16); grg.rotateX(-Math.PI / 2);
      for (let i = 0; i < 14; i++) {
        const mat = addMat(GRING_V, GRING_F, { uT: { value: 0 }, uSeed: { value: 0 }, uThick: { value: 0.22 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'gring', side: THREE.DoubleSide });
        const m = new THREE.Mesh(grg, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 11;
        S.add(m); V.grings.push({ m, t: 0, dur: 0.36, r0: 0.25, r1: 3 });
      }
      // flared supersonic shockwave bells (8 height segments, sculpted in vertex shader)
      const cg = new THREE.CylinderGeometry(1, 1, 1, 48, 8, true); cg.translate(0, 0.5, 0);
      for (let i = 0; i < 10; i++) {
        const mat = addMat(SHOCK_V, SHOCK_F, { uT: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'shock', side: THREE.DoubleSide });
        const m = new THREE.Mesh(cg, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 13;
        S.add(m); V.shocks.push({ m, t: 0, dur: 0.45, r0: 0.5, r1: 5, h: 1 });
      }
      // organic flame/energy plumes (10 height segments, flared/tapered/waved in vertex shader)
      const pg = new THREE.CylinderGeometry(1, 1, 1, 24, 10, true); pg.translate(0, 0.5, 0);
      for (let i = 0; i < 16; i++) {
        const mat = addMat(PILLAR_V, PILLAR_F, { uT: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'pillar', side: THREE.DoubleSide });
        const m = new THREE.Mesh(pg, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 13;
        S.add(m); V.pillars.push({ m, t: 0, dur: 0.7, delay: 0, h: 4, r: 0.4 });
      }
      // ribbons
      const N = 22;
      for (let i = 0; i < 3; i++) {
        const pos = new Float32Array(N * 2 * 3), aT = new Float32Array(N * 2), aS = new Float32Array(N * 2), idx = [];
        for (let k = 0; k < N; k++) { aT[k * 2] = aT[k * 2 + 1] = k / (N - 1); aS[k * 2] = 0; aS[k * 2 + 1] = 1; }
        for (let k = 0; k < N - 1; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
        g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
        g.setIndex(idx);
        const mat = addMat(RIB_V, RIB_F, { uFade: { value: 0 }, uTime: { value: 0 }, uColor: { value: col3(0xffffff) }, uCore: { value: col3(0xffffff) } }, { key: 'ribbon', side: THREE.DoubleSide });
        const m = new THREE.Mesh(g, mat);
        m.frustumCulled = false; m.visible = false; m.renderOrder = 14;
        S.add(m); V.ribbons.push({ m, N, hist: Array.from({ length: N }, () => new THREE.Vector3()), ent: null, follow: 0, fade: 0, active: false });
      }
      // sparks: one instanced draw
      const MAX = this.gfxQuality === 'low' ? 900 : (isTouch ? 1500 : 2200);
      const sq = new THREE.InstancedBufferGeometry();
      sq.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
      sq.setIndex([0, 1, 2, 0, 2, 3]);
      const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
      V.sp = { MAX, head: 0, count: 0, until: 0, dirty: false, P0B: mk(4), VL: mk(4), CW: mk(4), PH: mk(2) };
      for (let i = 0; i < MAX; i++) V.sp.P0B.array[i * 4 + 3] = -1e4;
      sq.setAttribute('aP0B', V.sp.P0B); sq.setAttribute('aVL', V.sp.VL); sq.setAttribute('aColW', V.sp.CW); sq.setAttribute('aPhys', V.sp.PH);
      sq.instanceCount = 0;
      V.sparkU = { uTime: { value: 0 } };
      const sm = addMat(SPARK_V, SPARK_F, V.sparkU, { key: 'spark', side: THREE.DoubleSide });
      V.sparkU = sm.uniforms;
      const spm = new THREE.Mesh(sq, sm);
      spm.frustumCulled = false; spm.renderOrder = 17;
      S.add(spm); V.sparkMesh = spm;
      // VFX lights
      V.LU = { uCrLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 1)) }, uCrLC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) } };
      for (let i = 0; i < 4; i++) V.lights.push({ t: 1, dur: 1, x: 0, y: 0, z: 0, r: 8, col: new THREE.Color(), peak: 0 });
      this.patchVfxLitMaterials();
      // camera juice state
      V.kick = new THREE.Vector3(); V.kickV = new THREE.Vector3();
      V.fov = 0; V.fovV = 0; V.fovApplied = 0;
    },

    // ---- ground + grass receive the VFX lights --------------------------------
    patchVfxLitMaterials() {
      const V = this._svx, LU = V.LU;
      const g = this.groundMesh && this.groundMesh.material;
      if (g && !g.userData.crVfx) {
        g.userData.crVfx = true;
        const prev = g.onBeforeCompile;
        const prevKey = g.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : g.customProgramCacheKey();
        g.onBeforeCompile = function (shader, r) {
          prev.call(this, shader, r);
          Object.assign(shader.uniforms, LU);
          const OUT = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\n' + VL_PARS)
            .replace(OUT, `outgoingLight += crVfxLight((viewMatrixInverseCR * vec4(-vViewPosition, 1.0)).xyz) * (diffuseColor.rgb * 0.9 + 0.08);\n${OUT}`)
            .replace('uniform vec4 uCrLP[4];', 'uniform vec4 uCrLP[4];\nuniform mat4 viewMatrixInverseCR;');
          shader.uniforms.viewMatrixInverseCR = V.viewInv || (V.viewInv = { value: new THREE.Matrix4() });
        };
        g.customProgramCacheKey = () => prevKey + '|crvfx1';
        g.needsUpdate = true;
      }
      const gm = this.grassMesh && this.grassMesh.material;
      if (gm && !gm.userData.crVfx && gm.vertexShader.indexOf('vAmbPart = albedo * uAmbCol') >= 0) {
        gm.userData.crVfx = true;
        Object.assign(gm.uniforms, LU);
        gm.vertexShader = gm.vertexShader
          .replace('varying vec3 vSunPart;', VL_PARS + '\nvarying vec3 vSunPart;')
          .replace(/(vAmbPart = albedo \* uAmbCol[^;]*;)/, '$1\n      vAmbPart += crVfxLight(world) * (albedo * 0.9 + 0.09) * (0.6 + 0.6 * aH);');
        gm.needsUpdate = true;
      }
    },

    // =========================================================================
    // Primitive emitters
    // =========================================================================
    vfxFlash(pos, size, color, core, dur = 0.26) {
      const V = this._svx; if (!V) return;
      const f = V.flashes.find(x => !x.m.visible) || V.flashes[0];
      f.m.position.copy(pos);
      f.t = 0; f.dur = dur; f.s0 = size * 0.35; f.s1 = size;
      const u = f.m.material.uniforms;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uSeed.value = Math.random() * 6.28;
      f.m.visible = true;
    },

    vfxArc(pos, yaw, radius, color, core, opts = {}) {
      const V = this._svx; if (!V) return;
      const a = V.arcs.find(x => !x.m.visible) || V.arcs[0];
      a.m.position.copy(pos);
      a.m.rotation.set(0, 0, 0);
      a.m.rotateY(yaw);
      if (opts.pitch) a.m.rotateX(opts.pitch);
      if (opts.tilt) a.m.rotateZ(opts.tilt);
      a.m.scale.setScalar(radius);
      a.t = 0; a.dur = opts.dur || 0.42;
      const u = a.m.material.uniforms;
      u.uArc.value = opts.arc || 2.4; u.uR0.value = opts.r0 || 0.55;
      u.uDir.value = opts.dir || (Math.random() < 0.5 ? 1 : -1);
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uSeed.value = Math.random() * 50;
      a.m.visible = true;
    },

    vfxRune(pos, radius, color, core, dur = 0.95) {
      const V = this._svx; if (!V) return;
      const r = V.runes.find(x => !x.m.visible) || V.runes[0];
      r.m.position.set(pos.x, 0, pos.z);
      r.m.scale.setScalar(radius);
      r.t = 0; r.dur = dur; r.spin = Math.random() < 0.5 ? 1 : -1;
      const u = r.m.material.uniforms;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uSeed.value = Math.floor(Math.random() * 97);
      r.m.visible = true;
    },

    vfxGroundRing(pos, r0, r1, color, core, dur = 0.36, opts = {}) {
      const V = this._svx; if (!V || !V.grings) return;
      const g = V.grings.find(x => !x.m.visible) || V.grings[0];
      g.m.position.set(pos.x, 0, pos.z);
      g.t = 0; g.dur = dur; g.r0 = r0; g.r1 = r1;
      g.m.scale.setScalar(Math.max(0.05, r0));
      const u = g.m.material.uniforms;
      u.uT.value = 0;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff);
      u.uThick.value = opts.thick || 0.22; u.uSeed.value = Math.random() * 50;
      g.m.visible = true;
    },

    vfxShock(pos, r1, h, color, core, opts = {}) {
      const V = this._svx; if (!V) return;
      const s = V.shocks.find(x => !x.m.visible) || V.shocks[0];
      s.m.position.copy(pos);
      s.m.quaternion.identity();
      if (opts.axis) s.m.quaternion.setFromUnitVectors(_up, opts.axis);
      s.t = 0; s.dur = opts.dur || 0.45; s.r0 = opts.r0 || r1 * 0.12; s.r1 = r1; s.h = h;
      const u = s.m.material.uniforms;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uSeed.value = Math.random() * 40;
      s.m.visible = true;
    },

    vfxPillar(pos, h, r, color, core, delay = 0) {
      const V = this._svx; if (!V) return;
      const p = V.pillars.find(x => !x.m.visible && !x.pending) || V.pillars[0];
      p.m.position.set(pos.x, 0, pos.z);
      p.t = -delay; p.dur = 0.75; p.h = h; p.r = r; p.pending = true;
      const u = p.m.material.uniforms;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uSeed.value = Math.random() * 40;
      p.m.scale.set(Math.max(0.05, r), 0.08, Math.max(0.05, r));
    },

    // sparks: o = {dir, cone (0..1 = cos half-angle), speed:[a,b], cols:[hex..], life:[a,b], width, drag, grav, jitter}
    vfxSparks(pos, n, o = {}) {
      const V = this._svx; if (!V) return;
      const S = V.sp;
      n = Math.round(n * (this.gfxQuality === 'low' ? 0.45 : (isTouch ? 0.85 : 1)));
      if (n <= 0) return;
      // Restart at slot zero after a quiet interval. During sustained combat the
      // ring wraps as before, so a full batch still costs a single draw.
      if (V.t >= S.until) S.head = S.count = 0;
      const cols = o.cols, sp = o.speed || [6, 14], lf = o.life || [0.25, 0.55];
      const first = S.head;
      const cone = o.cone === undefined ? -1 : Math.max(-1, Math.min(1, o.cone));
      const axis = o.dir;
      const len = axis && Math.hypot(axis.x, axis.y, axis.z);
      const directed = len > .0001;
      const ax = directed ? axis.x / len : 0, ay = directed ? axis.y / len : 1, az = directed ? axis.z / len : 0;
      // Orthonormal frame about the strike. Uniform cone sampling never falls
      // back to a backward spark when the requested angle is very narrow.
      const span = Math.hypot(ax, az);
      const bx = span > 1e-6 ? az / span : 1, bz = span > 1e-6 ? -ax / span : 0;
      const cx = ay*bz, cy = az*bx-ax*bz, cz = -ay*bx;
      const j = o.jitter ?? .15;
      for (let i = 0; i < n; i++) {
        const k = S.head; S.head = (k + 1) % S.MAX;
        const z = rnd(directed ? cone : 0, 1), r = Math.sqrt(Math.max(0, 1-z*z)), angle = rnd(0, 6.2831853);
        const u = r*Math.cos(angle), v = r*Math.sin(angle);
        const dx = z*ax + u*bx + v*cx, dz = z*az + u*bz + v*cz;
        const dy = directed ? z*ay + v*cy : z*(o.upBias ?? .8)+.15;
        const s = rnd(sp[0], sp[1]), life = rnd(lf[0], lf[1]);
        let hex = cols?.length ? cols[(Math.random() * cols.length) | 0] : 0xffffff;
        if (NEW && hex === 0xffffff) hex = cols?.length ? cols[0] === hex ? cols[1] || hex : cols[0] : 0xffa050;   // every spark starts white by itself
        sparkColor.set(hex);
        S.P0B.setXYZW(k, pos.x + (Math.random()-.5)*j, pos.y + (Math.random()-.5)*j, pos.z + (Math.random()-.5)*j, V.t);
        S.VL.setXYZW(k, dx*s, dy*s, dz*s, life);
        S.CW.setXYZW(k, sparkColor.r, sparkColor.g, sparkColor.b, (o.width || .05)*rnd(.6,1.3));
        S.PH.setXY(k, o.drag ?? 3.2, o.grav ?? 9);
        S.until = Math.max(S.until, V.t + life);
      }
      S.count = Math.min(S.MAX, S.count+n);
      // Coalesce writes until WebGL consumes them, including off-screen frames.
      const wrap = first+n > S.MAX;
      const lo = wrap ? 0 : first, hi = wrap ? S.MAX : first+n;
      for (const a of [S.P0B,S.VL,S.CW,S.PH]) {
        const range = a.updateRange, size = a.itemSize;
        const start = range.count > 0 ? Math.min(range.offset, lo*size) : lo*size;
        const end = Math.max(range.count > 0 ? range.offset+range.count : 0, hi*size);
        range.offset = start; range.count = end-start;
      }
      S.dirty = true;
    },

    // One contact burst on the near side of the target. Let the damage
    // number and silhouette stay readable under repeated basic attacks.
    combatContact(mob, dir, crit, heavy, attacker) {
      const V = this._svx;
      const big = crit || heavy;
      const elemental = this._dmgCtx?.element;
      const color = crit ? 0xffc15e : (ELEMC[elemental] || PAL[attacker?.classId]?.main || 0xff8a48);
      const h = Math.min(4, mob.desiredHeight || 1.8);
      const dist = Math.min(1.15, h*.22);
      // Align the impact with the airborne rig as well as grounded mobs.
      const lift = (mob._hy || 0) + (mob.cc?.y || 0);
      const p = _v.set(mob.pos.x-dir.x*dist, (mob.pos.y||0) + lift + Math.min(1.45,h*.56), mob.pos.z-dir.z*dist);
      // Split the same particle budget into a cutting edge and a fan
      // of flecks. Heavy blows follow through, light strikes glance aside.
      const side = (dir.z < 0 ? -1 : 1) * (big ? .27 : .64);
      const axis = _v2.set(dir.x + side*dir.z,.54,dir.z - side*dir.x);
      this.vfxSparks(p, big ? 6 : 3, {dir:axis, cone:.95, cols:[color,0xffedbe],
        speed:big ? [11,18] : [7,11],life:[.09,.21],grav:8,drag:2,width:.024,jitter:.06});
      axis.set(dir.x - side*dir.z,.44,dir.z + side*dir.x);
      this.vfxSparks(p, big ? 11 : 5, {dir:axis,cone:.24,cols:[color,color,0xffedbe],
        speed:big ? [7,16] : [4,10],life:[.14,big ? .42 : .28],grav:14,drag:3.6,width:big ? .042 : .03,jitter:.15});
      // Cap overlapping flashes and lights during area attacks.
      if (V.t < (mob._contactUntil || 0)) return;
      mob._contactUntil = V.t + .065;
      if (!mob.isBoss && !mob.dead && mob.hp > 0 && !mob.windupTimer) {
        mob._recoilAt = V.t;
        const mass = mob.isElite ? .66 : Math.min(1, 2.1 / h);
        mob._recoilDuration = (big ? .256 : .176) + (mob.isElite ? .036 : 0);
        mob._recoilForce = (big ? .176 : .094) * mass;
        mob._recoilX = dir.z;
        mob._recoilZ = -dir.x;
      }
      this.vfxFlash(p,big ? 1.45 : .82,color,0xfff5dc,big ? .145 : .115);
      if (big && V.t >= (V.contactAt || 0)) {
        V.contactAt = V.t+.075;
        this.vfxLight(mob.pos,4.5,color,1.05,.21,p.y);
        if (!this._ultraLow) this.vfxGroundRing(mob.pos,.18,1.62,color,0xffdda4,.24);
      }
    },

    vfxLight(pos, radius, color, intensity, dur = 0.45, height = 1.3) {
      const V = this._svx; if (!V) return;
      let L = V.lights.find(l => l.t >= l.dur);
      if (!L) L = V.lights.reduce((a, b) => (a.dur - a.t < b.dur - b.t ? a : b));
      const ty = this.terrainVisualHeight ? this.terrainVisualHeight(pos.x, pos.z) : 0;
      L.x = pos.x; L.y = ty + height; L.z = pos.z; L.r = radius; L.col.setHex(color); L.peak = intensity; L.t = 0; L.dur = dur;
    },

    vfxRibbon(ent, color, core, opts = {}) {
      const V = this._svx; if (!V) return;
      const R = V.ribbons.find(x => !x.active) || V.ribbons[0];
      R.active = true; R.ent = ent; R.follow = opts.follow || 0; R.fade = 1; R.fadeDur = opts.fadeDur || 0.35;
      R.lo = opts.lo === undefined ? 0.2 : opts.lo; R.hi = opts.hi === undefined ? 1.8 : opts.hi;
      for (let k = 0; k < R.N; k++) {
        if (opts.from && opts.to) R.hist[k].lerpVectors(opts.to, opts.from, k / (R.N - 1));
        else R.hist[k].copy(ent.pos);
      }
      const u = R.m.material.uniforms;
      u.uColor.value.setHex(color); u.uCore.value.setHex(core || 0xffffff); u.uFade.value = 1;
      this.writeRibbon(R);
      R.m.visible = true;
    },

    writeRibbon(R) {
      const arr = R.m.geometry.attributes.position.array;
      for (let k = 0; k < R.N; k++) {
        const p = R.hist[k];
        arr[k * 6] = p.x; arr[k * 6 + 1] = p.y + R.lo; arr[k * 6 + 2] = p.z;
        arr[k * 6 + 3] = p.x; arr[k * 6 + 4] = p.y + R.hi; arr[k * 6 + 5] = p.z;
      }
      R.m.geometry.attributes.position.needsUpdate = true;
    },

    // run a callback after `sec` of game time (pauses with hit-stop)
    vfxLater(sec, fn) { if (this._svx) this._svx.timers.push({ t: sec, fn }); },

    // =========================================================================
    // Camera juice
    // =========================================================================
    cameraKick(fromPos, strength) {
      const V = this._svx; if (!V || !this.camera) return;
      _v.copy(this.camera.position).sub(fromPos); _v.y = 0;
      const d = _v.length();
      if (d < 1e-3) _v.set(0, 0, 1); else _v.divideScalar(d);
      const fall = 1 / (1 + Math.max(0, d - 6) / 10);
      _v.y = -0.55;                                          // push away and down
      V.kickV.addScaledVector(_v, strength * fall).clampLength(0, 5.2);
    },
    fovPunch(deg) { if (this._svx) this._svx.fovV += deg * 32; },

    cameraRig(dt, heroModalOpen) {
      const V = this._svx, cam = this.camera;
      if (V && V.fovApplied) cam.fov -= V.fovApplied;
      orig.cameraRig.call(this, dt, heroModalOpen);
      if (!V) return;
      const sdt = Math.min(dt, 0.05);
      // damped spring (underdamped -> one or two decaying oscillations)
      const K = 240, C = 13;
      V.kickV.addScaledVector(V.kick, -K * sdt).multiplyScalar(Math.max(0, 1 - C * sdt));
      V.kick.addScaledVector(V.kickV, sdt);
      if (V.kick.lengthSq() > 1e-6 || V.kickV.lengthSq() > 1e-6) cam.position.add(V.kick);
      const FK = 170, FC = 15;
      V.fovV += -FK * V.fov * sdt; V.fovV *= Math.max(0, 1 - FC * sdt);
      V.fov += V.fovV * sdt;
      V.fov = Math.max(-3, Math.min(14, V.fov));
      if (Math.abs(V.fov) > 0.01 || V.fovApplied) {
        cam.fov += V.fov; V.fovApplied = V.fov;
        cam.updateProjectionMatrix();
      }
    },

    heavyImpact(pos, power, local) {
      if (!local) return;
      this.cameraKick(pos, 4.6 * power);
      if (this.triggerImpact) this.triggerImpact(0.32 * power, 0);
      // once per cast: bypasses the per-hit freeze throttle so the heavy freeze always lands
      // Two frames later: the struck bodies have to give before the world holds its breath, or the hold looks like a dropped frame.
      this.vfxLater(0.03, () => { this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.05); });
    },

    // =========================================================================
    // Skill archetypes
    // =========================================================================
    skillColors(ent, slot) {
      const pal = PAL[ent.classId] || PAL.vanguard;
      const el = (SKILL_ELEM[ent.classId] || {})[slot];
      return { core: pal.core, main: pal.main, elem: el ? ELEMC[el] : pal.main };
    },

    fxDashSlash(ent, from, to, C, local, opts = {}) {
      const progressive = ent.leapTimer > 0;
      this.vfxRibbon(ent, C.main, C.core, progressive ? { follow: ent.leapTimer + 0.05 } : { from, to });
      if (NEW && this.realDash) this.realDash(from, progressive ? ent.leapEnd || to : to, C);
      // sparks peel off along the path
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        _v.lerpVectors(from, to, i / steps); _v.y += 1.0;
        this.vfxSparks(_v, 6, { cols: [C.main, C.elem, C.core], speed: [3, 8], life: [0.2, 0.45], grav: 4, width: 0.04 });
      }
      if (opts.evade) {
        this.vfxFlash(_v2.set(from.x, 1.0, from.z), 2.4, C.elem, C.core, 0.22);
        this.vfxRune(from, 2.4, C.main, C.core, 0.7);
        this.vfxLight(from, 7, C.elem, 1.1, 0.35);
        return;
      }
      const end = progressive ? ent.leapEnd || to : to;
      const fwd = _v2.set(Math.sin(ent.yaw), 0, Math.cos(ent.yaw));
      this.vfxArc(_v.set(end.x, 1.05, end.z), ent.yaw, 3.6, C.main, C.core, { tilt: 0.42, arc: 2.6 });
      this.vfxArc(_v.set(end.x, 0.85, end.z), ent.yaw, 3.0, C.elem, C.core, { tilt: -0.3, arc: 2.0, dur: 0.38 });
      this.vfxFlash(_v.set(end.x, 1.1, end.z), 3.4, C.elem, C.core, 0.26);
      this.vfxSparks(_v.set(end.x, 1.1, end.z), 46, { dir: fwd.clone(), cone: 0.15, cols: [C.core, C.main, C.elem], speed: [8, 19], life: [0.22, 0.5], grav: 6, width: 0.055 });
      this.vfxShock(_v.set(end.x, 0, end.z), 3.4, 0.9, C.elem, C.core, { dur: 0.35 });
      this.vfxLight(end, 9, C.elem, 1.4, 0.4);
      if (local) { this.fovPunch(4); this.cameraKick(end, 1.4); }
    },

    fxGroundSlam(pos, C, scale, local, opts = {}) {
      const p = new THREE.Vector3(pos.x, 0, pos.z);
      if (NEW && CR_PBR.tier(this) && this.realSlam) {
        this.realSlam(p, C, scale, opts);
        if (opts.camera !== false) this.heavyImpact(p, Math.min(1.6, scale), local);
        if (local && opts.fov) this.fovPunch(opts.fov);
        return;
      }
      // small and short: the blade in the ground and the bodies it threw must stay visible
      this.vfxFlash(_v2.set(p.x, 0.5, p.z), 2.1 * scale, C.elem, C.main, 0.14);
      this.vfxRune(p, 4.3 * scale, C.main, C.core, 1.0);
      this.vfxShock(p, 5.4 * scale, 1.5 * Math.sqrt(scale), C.elem, C.core, { dur: 0.5 });
      this.vfxShock(p, 3.2 * scale, 0.6, C.core, C.core, { dur: 0.3 });
      const n = opts.pillars === undefined ? 6 : opts.pillars;
      const a0 = Math.random() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.28, rr = (1.6 + Math.random() * 1.4) * scale;
        this.vfxPillar(_v2.set(p.x + Math.cos(a) * rr, 0, p.z + Math.sin(a) * rr), rnd(3.0, 5.0) * Math.sqrt(scale), rnd(0.28, 0.45) * Math.sqrt(scale), i % 2 ? C.main : C.elem, C.core, i * 0.035);
      }
      this.vfxPillar(p, 6.0 * Math.sqrt(scale), 0.55 * Math.sqrt(scale), C.elem, C.core, 0);
      this.vfxSparks(_v2.set(p.x, 0.4, p.z), 34 * Math.min(1.6, scale), { dir: new THREE.Vector3(0, 1, 0), cone: 0.25, cols: [C.main, C.main, C.elem], speed: [7, 17], life: [0.35, 0.8], grav: 14, width: 0.06, jitter: 1.2 * scale });
      this.vfxSparks(_v2.set(p.x, 0.25, p.z), 34 * Math.min(1.6, scale), { dir: new THREE.Vector3(0, 0.15, 0).normalize(), cone: -0.2, cols: [C.main, C.elem], speed: [10, 20], life: [0.2, 0.4], grav: 3, drag: 5, width: 0.045 });
      this.vfxLight(p, 12 * scale, C.elem, 1.6, 0.55);
      if (opts.camera !== false) this.heavyImpact(p, Math.min(1.6, scale), local);
      if (local && opts.fov) this.fovPunch(opts.fov);
    },

    fxChargedBurst(ent, dir, C, local, opts = {}) {
      const muzzle = _v.copy(ent.pos).addScaledVector(dir, 0.9); muzzle.y = (ent.pos.y || 0) + 1.2;
      const m = muzzle.clone();
      const real = NEW && CR_PBR.tier(this) && this.realMuzzle;
      if (real) this.realMuzzle(ent, dir, C, opts); else {
      this.vfxFlash(m, 3.2, C.elem, C.core, 0.24);
      this.vfxShock(m, 2.2, 0.5, C.elem, C.core, { axis: dir.clone().normalize(), dur: 0.3, r0: 0.2 });
      this.vfxShock(m.clone().addScaledVector(dir, 1.2), 1.4, 0.35, C.core, C.core, { axis: dir.clone().normalize(), dur: 0.26, r0: 0.1 });
      this.vfxSparks(m, 54, { dir: dir.clone().normalize(), cone: opts.cone === undefined ? 0.82 : opts.cone, cols: [C.core, C.elem, C.main], speed: [14, 30], life: [0.18, 0.42], grav: 2, drag: 4, width: 0.05 });
      this.vfxSparks(m, 18, { cols: [C.elem], speed: [3, 7], life: [0.3, 0.6], grav: -1.5, width: 0.035 });     // lingering embers
      this.vfxLight(m, 8, C.elem, 1.3, 0.32);
      if (opts.target) {
        this.vfxRune(opts.target, opts.targetR || 4.2, C.main, C.core, 1.1);
        this.vfxLight(opts.target, 10, C.main, 1.0, 0.8, 0.6);
      }
      }
      if (local) {
        this.fovPunch(3);
        // recoil: the camera kicks back along the cast direction
        _v2.copy(ent.pos).addScaledVector(dir, 6);
        this.cameraKick(_v2, 1.1);
      }
    },

    // =========================================================================
    // Hook skills
    // =========================================================================
    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      if (!this._svx || typeof slot !== 'number' || slot < 1 || !ent || !ent.pos) return orig.useSkill.apply(this, arguments);
      const from = ent.pos.clone();
      const comboIdx = (ent.attackCombo || 0) % 3;
      const local = ent === this.player && !isRemoteOrAI;
      const cdBefore = local && this.player.cooldowns ? (this.player.cooldowns[slot] || 0) : 0;
      const atkBefore = ent.attackTimer || 0;
      // aim targets (computed the same way the skill does, before it runs)
      let aim = null;
      try {
        if (ent.classId === 'ranger' && slot === 4) aim = this.getClampedAimPos(ent, 11.5, 6.0);
        else if (ent.classId === 'arcanist' && slot === 2) aim = this.getClampedAimPos(ent, 10.5, 5.5);
      } catch (e) { aim = null; }
      const r = orig.useSkill.apply(this, arguments);
      const cast = local ? (cdBefore <= 0 && ((this.player.cooldowns[slot] || 0) > 0 || (slot === 1 && (ent.attackTimer || 0) > atkBefore))) : true;
      if (!cast) return r;
      try {
        if (slot === 1) this.playBasicVfx(ent, comboIdx, local);
        else this.playSkillVfx(ent, slot, from, aim, local);
      } catch (e) { console.warn('[SkillVFX]', e); }
      return r;
    },

    playBasicVfx(ent, comboIdx, local) {
      const C = this.skillColors(ent, 2);
      const cls = ent.classId;
      const fwd = _v2.set(Math.sin(ent.yaw), 0, Math.cos(ent.yaw));
      const isFinisher = comboIdx === 2;
      if (cls === 'ranger') {
        const muzzle = _v.set(ent.pos.x + fwd.x * 0.85, (ent.pos.y || 0) + 1.18, ent.pos.z + fwd.z * 0.85);
        this.vfxShock(muzzle, 0.9, 0.25, C.main, C.core, { axis: fwd.clone(), dur: 0.18, r0: 0.12 });
        if (isFinisher) {
          this.vfxArc(_v.set(ent.pos.x, (ent.pos.y || 0) + 1.05, ent.pos.z), ent.yaw, 2.8, C.main, C.core, { arc: 1.9, dur: 0.24, r0: 0.62 });
          this.vfxFlash(muzzle.clone(), 2.2, C.main, C.core, 0.18);
          this.vfxSparks(muzzle.clone(), 18, { dir: fwd.clone(), cone: 0.35, cols: [C.main, C.elem, C.core], speed: [8, 17], life: [0.16, 0.35], grav: 4, width: 0.045 });
          if (this.vfxGroundRing) this.vfxGroundRing(ent.pos, 0.35, 2.6, C.main, C.core, 0.26);
          this.vfxLight(ent.pos, 7, C.main, 0.9, 0.28);
        }
      } else if (cls === 'arcanist') {
        const muzzle = _v.set(ent.pos.x + fwd.x * 0.85, (ent.pos.y || 0) + 1.15, ent.pos.z + fwd.z * 0.85);
        this.vfxFlash(muzzle, isFinisher ? 2.4 : 1.55, C.main, C.core, 0.18);
        this.vfxSparks(muzzle.clone(), isFinisher ? 18 : 8, { dir: fwd.clone(), cone: 0.25, cols: [C.main, C.elem, C.core], speed: [4, 11], life: [0.18, 0.42], grav: 2, width: 0.042 });
        if (isFinisher) {
          this.vfxRune(ent.pos, 2.4, C.main, C.core, 0.55);
          if (this.vfxGroundRing) this.vfxGroundRing(ent.pos, 0.3, 2.5, C.elem, C.core, 0.28);
        }
      } else if (cls === 'berserker') {
        const spot = _v.set(ent.pos.x + fwd.x * 1.9, (ent.pos.y || 0) + 0.9, ent.pos.z + fwd.z * 1.9);
        this.vfxSparks(spot, 14, { dir: fwd.clone(), cone: 0.1, cols: [0xff3b5c, 0xffaa33, 0xffffff], speed: [6, 15], life: [0.2, 0.44], grav: 9, width: 0.05 });
        this.vfxLight(spot, 7, 0xff5a22, 0.9, 0.24);
        if (ent.frenzyTimer > 0) {
          this.vfxShock(_v.set(spot.x, 0, spot.z), 3.8, 1.1, 0xff5522, 0xffd56b, { dur: 0.28 });
          this.vfxFlash(spot.clone(), 2.8, 0xff5522, 0xffffff, 0.2);
          if (local) this.cameraKick(spot, 0.65);
        }
      } else {
        // Vanguard Sunsteel combo
        const spot = _v.set(ent.pos.x + fwd.x * 1.8, (ent.pos.y || 0) + 0.95, ent.pos.z + fwd.z * 1.8);
        if (isFinisher) {
          const finSpot = spot.clone();
          const finFwd = fwd.clone();
          this.vfxLater(0.14, () => {
            if (ent.dead) return;
            this.vfxFlash(finSpot.clone(), 3.4, 0xffd56b, 0xffffff, 0.24);
            this.vfxShock(_v.set(finSpot.x, 0, finSpot.z), 4.6, 1.0, 0xffe066, 0xffffff, { dur: 0.34 });
            this.vfxSparks(finSpot.clone(), 26, { dir: finFwd.clone(), cone: -0.1, cols: [0xffd56b, 0xfff8dc, 0xffffff], speed: [7, 16], life: [0.2, 0.48], grav: 10, width: 0.055 });
            this.vfxLight(finSpot, 9, 0xffd56b, 1.25, 0.32);
            if (local) this.cameraKick(finSpot, 0.8);
          });
        } else {
          this.vfxSparks(spot.clone(), 6, { dir: fwd.clone(), cone: 0.25, cols: [0xffe699, 0xffffff], speed: [5, 11], life: [0.16, 0.32], grav: 8, width: 0.04 });
        }
      }
    },

    playSkillVfx(ent, slot, from, aim, local) {
      const C = this.skillColors(ent, slot);
      const fwd = new THREE.Vector3(Math.sin(ent.yaw), 0, Math.cos(ent.yaw));
      const cls = ent.classId;
      if (!aim) aim = ent.pos.clone().addScaledVector(fwd, 8);
      if (slot === 5) {
        this.fxGroundSlam(ent.pos, C, 2.1, local, { pillars: 10, fov: 7 });
        this.vfxRune(ent.pos, 6.2, C.elem, C.core, 1.35);
        if (this.spawnLightPillar) this.spawnLightPillar(ent.pos, C.main, 1.8, 1.6, 24);
        return;
      }
      if (cls === 'vanguard') {
        if (slot === 2) {
          const slamPos = ent.pos.clone().addScaledVector(fwd, 2.1);
          const slamFrom = ent.pos.clone();
          const slamYaw = ent.yaw;
          this.vfxLater(0.22, () => {
            if (ent.dead) return;
            this.fxGroundSlam(slamPos, C, 1.1, local, { fov: 5 });
            this.vfxArc(_v.set(slamFrom.x, 1.0, slamFrom.z), slamYaw, 3.4, C.main, C.core, { pitch: 1.15, tilt: 0.12, arc: 2.2 });
          });
        } else if (slot === 3) {
          this.fxDashSlash(ent, from, ent.pos.clone(), C, local);
          this.vfxShock(_v.set(ent.pos.x, 1.0, ent.pos.z), 2.8, 0.9, C.main, C.core, { axis: fwd.clone(), dur: 0.34, r0: 0.4 });
        } else if (slot === 4) {
          this.fxGroundSlam(ent.pos, C, 1.25, local, { pillars: 8, camera: false });
          if (this.spawnLightPillar) this.spawnLightPillar(ent.pos, 0xf3c86b, 1.4, 1.1, 20);
        }
      } else if (cls === 'ranger') {
        if (slot === 2) {
          this.fxChargedBurst(ent, fwd, C, local, { cone: 0.9 });
          this.vfxArc(_v.set(ent.pos.x, 1.05, ent.pos.z), ent.yaw, 3.6, C.elem, C.core, { arc: 2.5, dur: 0.26, r0: 0.5 });
          this.vfxArc(_v.set(ent.pos.x, 1.25, ent.pos.z), ent.yaw, 3.1, 0x38e8ff, C.core, { tilt: 0.28, dir: -1, arc: 2.1, dur: 0.22, r0: 0.55 });
          this.vfxFlash(_v.set(ent.pos.x + fwd.x * 1.1, 1.15, ent.pos.z + fwd.z * 1.1), 2.8, 0x38e8ff, 0xffffff, 0.2);
          this.vfxSparks(_v.set(ent.pos.x + fwd.x * 0.9, 1.15, ent.pos.z + fwd.z * 0.9), 26, { dir: fwd.clone(), cone: 0.52, cols: [0x38e8ff, 0xffffff, C.main], speed: [12, 24], life: [0.18, 0.4], grav: 4, width: 0.045 });
        } else if (slot === 3) {
          this.fxDashSlash(ent, from, ent.leapEnd ? ent.leapEnd.clone() : ent.pos.clone(), C, local, { evade: true });
          this.vfxShock(_v.set(from.x, 0, from.z), 2.8, 0.7, C.main, C.core, { dur: 0.28 });
          if (this.vfxGroundRing) this.vfxGroundRing(from, 0.4, 3.2, 0x2ee68a, 0xffffff, 0.34);
          this.vfxSparks(_v.set(from.x, 0.6, from.z), 20, { cols: [0x2ee68a, 0x38e8ff, 0xffffff], speed: [2, 6], life: [0.35, 0.75], grav: -3.5, width: 0.055, jitter: 0.5 });
        } else if (slot === 4) {
          this.fxChargedBurst(ent, new THREE.Vector3(fwd.x * 0.35, 1, fwd.z * 0.35).normalize(), C, local, { target: aim, targetR: 5.2, cone: 0.9 });
          // the volley's three waves land with emerald-cyan sky shafts and shock impacts
          [0.14, 0.43, 0.72].forEach((d, i) => this.vfxLater(d, () => {
            this.fxGroundSlam(aim, C, 0.8, local && i === 2, { pillars: 4, camera: i === 2 });
            if (this.vfxGroundRing) this.vfxGroundRing(aim, 0.5, 5.2, C.main, C.core, 0.32);
            for (let s = 0; s < 3; s++) {
              const a = s * 2.094 + i * 0.8;
              this.vfxPillar(_v.set(aim.x + Math.cos(a) * 1.9, 0, aim.z + Math.sin(a) * 1.9), 8.5, 0.16, C.elem, C.core, s * 0.03);
            }
            this.vfxFlash(_v.set(aim.x, 0.9, aim.z), 3.6, C.elem, C.core, 0.24);
          }));
        }
      } else if (cls === 'arcanist') {
        if (slot === 2) {
          this.fxChargedBurst(ent, fwd, C, local, { target: aim, targetR: 5.0 });
          this.vfxLater(0.50, () => {
            this.vfxFlash(_v.set(aim.x, 1.2, aim.z), 4.6, C.main, C.core, 0.28);
            this.vfxShock(_v.set(aim.x, 0, aim.z), 5.4, 2.0, C.main, C.elem, { dur: 0.42 });
            this.vfxShock(_v.set(aim.x, 0, aim.z), 0.8, 2.2, 0x38e8ff, 0xffffff, { r0: 5.4, dur: 0.36 });
            this.vfxLight(aim, 12, C.main, 1.7, 0.45);
            if (this.spawnLightningArc) {
              this.spawnLightningArc(aim, _v.set(aim.x + 2.8, 1.6, aim.z + 2.2), 0xb266ff, { width: 0.15 });
              this.spawnLightningArc(aim, _v.set(aim.x - 2.6, 1.8, aim.z - 2.4), 0x38e8ff, { width: 0.15 });
              this.spawnLightningArc(aim, _v.set(aim.x + 0.4, 3.2, aim.z - 2.8), 0xffffff, { width: 0.12 });
            }
          });
        } else if (slot === 3) {
          this.fxDashSlash(ent, from, ent.pos.clone(), C, local);
          if (this.spawnLightningArc) {
            this.spawnLightningArc(from, ent.pos, 0x38e8ff, { width: 0.16, dur: 0.32 });
            this.spawnLightningArc(from, ent.pos, 0xb266ff, { width: 0.12, dur: 0.28 });
          }
          this.vfxRune(ent.pos, 3.2, 0x38e8ff, 0xffffff, 0.7);
          this.vfxFlash(_v.set(ent.pos.x, 1.15, ent.pos.z), 3.2, 0x38e8ff, 0xffffff, 0.24);
        } else if (slot === 4) this.fxGroundSlam(ent.pos, C, 1.6, local, { pillars: 9, fov: 4 });
      } else if (cls === 'berserker') {
        if (slot === 2) {
          this.fxGroundSlam(ent.pos, C, 1.05, local, { pillars: 4 });
          this.vfxArc(_v.set(ent.pos.x, 0.9, ent.pos.z), ent.yaw, 4.6, C.main, C.core, { arc: 3.1, dir: 1 });
          this.vfxArc(_v.set(ent.pos.x, 1.1, ent.pos.z), ent.yaw + Math.PI, 4.4, C.elem, C.core, { arc: 3.1, dir: 1 });
          [0.24, 0.48].forEach(d => this.vfxLater(d, () => {
            if (ent.dead) return;
            this.vfxArc(_v.set(ent.pos.x, 1.0, ent.pos.z), ent.yaw + Math.random() * 6.28, 4.5, C.main, C.core, { arc: 3.2, dir: 1, dur: 0.32 });
            this.vfxSparks(_v.set(ent.pos.x, 0.8, ent.pos.z), 22, { cols: [C.main, C.elem], speed: [8, 15], life: [0.2, 0.4], grav: 6, upBias: 0.3 });
          }));
        } else if (slot === 3) {
          this.fxDashSlash(ent, from, ent.leapEnd ? ent.leapEnd.clone() : ent.pos.clone(), C, local);
          this.vfxLater(0.36, () => this.fxGroundSlam(ent.pos, C, 1.15, local, { fov: 6 }));
        } else if (slot === 4) {
          this.fxGroundSlam(ent.pos, C, 1.2, local, { pillars: 6, fov: 3 });
          this.vfxFlash(_v.set(ent.pos.x, 1.2, ent.pos.z), 4.0, 0xff3b5c, 0xffd56b, 0.28);
          this.vfxShock(_v.set(ent.pos.x, 0, ent.pos.z), 5.6, 2.1, 0xff5522, 0xffffff, { dur: 0.45 });
        }
      }
    },

    // =========================================================================
    // Enemy rim flash + damage numbers
    // =========================================================================
    patchHitRim(mat) {
      if (!mat || mat.userData.hitRim || !mat.isMeshStandardMaterial) return;
      mat.userData.hitRim = { value: new THREE.Vector4(1, 1, 1, 0) };
      const prev = mat.onBeforeCompile;
      const prevKey = mat.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : mat.customProgramCacheKey();
      mat.userData._rimPrev = prev;
      mat.onBeforeCompile = rimHook;
      mat.customProgramCacheKey = () => prevKey + '|crrim2';
      mat.needsUpdate = true;
    },

    upgradeEntityToGLB(entity, modelKey, scale) {
      const r = orig.upgradeEntityToGLB.apply(this, arguments);
      if (entity && entity !== this.player && entity.typeKey && entity.materials) {
        entity.materials.forEach(mat => this.patchHitRim(mat));
        entity._hasRim = true;
      }
      return r;
    },

    triggerEntityHitFlash(entity) {
      if (!entity || !entity._hasRim || !this._svx) return orig.triggerEntityHitFlash.call(this, entity);
      const ctx = this._dmgCtx;
      const hex = ctx && ctx.reaction ? ctx.reaction.color : (ctx && ctx.element ? ELEMC[ctx.element] : 0xffffff);
      entity.materials.forEach((mat) => {
        const u = mat.userData.hitRim;
        if (u) { u.value.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1); }
      });
      entity._rimLife = this._heavyHitCtx ? .135 : .095;
      entity._rimT = entity._rimLife;
      if (this._svx.rims.indexOf(entity) < 0) this._svx.rims.push(entity);
    },

    applyDamageToMonster(mob, baseDmg, isHeavy) {
      const prev = this._heavyHitCtx;
      this._heavyHitCtx = !!isHeavy;
      try { return orig.applyDamageToMonster.apply(this, arguments); } finally { this._heavyHitCtx = prev; }
    },

    // =========================================================================
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      const V = this._svx;
      if (!V) return;
      V.t += dt;
      const T = V.t;
      if (this.groundMesh && this.groundMesh.material && !this.groundMesh.material.userData.crVfx) this.patchVfxLitMaterials();
      if (this.grassMesh && this.grassMesh.material && !this.grassMesh.material.userData.crVfx) this.patchVfxLitMaterials();
      if (V.viewInv && this.camera) V.viewInv.value.copy(this.camera.matrixWorld);
      // timers
      for (let i = V.timers.length - 1; i >= 0; i--) {
        const tm = V.timers[i];
        tm.t -= dt;
        if (tm.t <= 0) { V.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.warn('[SkillVFX] timer', e); } }
      }
      // flashes
      V.flashes.forEach((f) => {
        if (!f.m.visible) return;
        f.t += dt; const k = f.t / f.dur;
        if (k >= 1) { f.m.visible = false; return; }
        const u = f.m.material.uniforms;
        u.uT.value = k; u.uScale.value = f.s0 + (f.s1 - f.s0) * (1 - Math.pow(1 - Math.min(1, k * 2.5), 3));
      });
      V.arcs.forEach((a) => {
        if (!a.m.visible) return;
        a.t += dt; const k = a.t / a.dur;
        if (k >= 1) { a.m.visible = false; return; }
        const u = a.m.material.uniforms; u.uT.value = k; u.uTime.value = T;
      });
      V.runes.forEach((r) => {
        if (!r.m.visible) return;
        r.t += dt; const k = r.t / r.dur;
        if (k >= 1) { r.m.visible = false; return; }
        const u = r.m.material.uniforms; u.uT.value = k; u.uRot.value = r.spin * (r.t * 1.4 + (1 - Math.exp(-r.t * 6)) * 1.2);
      });
      V.grings.forEach((g) => {
        if (!g.m.visible) return;
        g.t += dt; const k = g.t / g.dur;
        if (k >= 1) { g.m.visible = false; return; }
        const e = 1 - Math.pow(1 - k, 3);
        const rr = g.r0 + (g.r1 - g.r0) * e;
        g.m.scale.setScalar(Math.max(0.05, rr));
        g.m.material.uniforms.uT.value = k;
      });
      V.shocks.forEach((s) => {
        if (!s.m.visible) return;
        s.t += dt; const k = s.t / s.dur;
        if (k >= 1) { s.m.visible = false; return; }
        const e = 1 - Math.pow(1 - k, 3);
        const rr = s.r0 + (s.r1 - s.r0) * e;
        s.m.scale.set(Math.max(0.05, rr), Math.max(0.08, s.h * (1 - 0.6 * k)), Math.max(0.05, rr));
        const u = s.m.material.uniforms; u.uT.value = k; u.uTime.value = T;
      });
      V.pillars.forEach((p) => {
        if (!p.pending && !p.m.visible) return;
        p.t += dt;
        if (p.t < 0) return;
        if (p.pending) { p.pending = false; p.m.visible = true; }
        const k = p.t / p.dur;
        if (k >= 1) { p.m.visible = false; return; }
        const rise = 1 - Math.pow(1 - Math.min(1, k * 3.2), 3);
        p.m.scale.set(Math.max(0.05, p.r * (1 + 0.5 * k)), Math.max(0.08, p.h * rise), Math.max(0.05, p.r * (1 + 0.5 * k)));
        const u = p.m.material.uniforms; u.uT.value = k; u.uTime.value = T;
      });
      V.ribbons.forEach((R) => {
        if (!R.active) return;
        R.m.material.uniforms.uTime.value = T;
        if (R.follow > 0 && R.ent) {
          R.follow -= dt;
          const last = R.hist.pop();
          last.copy(R.ent.pos);
          R.hist.unshift(last);
          this.writeRibbon(R);
        } else {
          R.fade -= dt / R.fadeDur;
          R.m.material.uniforms.uFade.value = Math.max(0, R.fade);
          if (R.fade <= 0) { R.active = false; R.m.visible = false; R.ent = null; }
        }
      });
      // sparks
      V.sparkU.uTime.value = T;
      V.sparkMesh.geometry.instanceCount = T < V.sp.until ? V.sp.count : 0;
      if (V.sp.dirty) {
        V.sp.dirty = false;
        V.sp.P0B.needsUpdate = V.sp.VL.needsUpdate = V.sp.CW.needsUpdate = V.sp.PH.needsUpdate = true;
      }
      // VFX lights
      for (let i = 0; i < 4; i++) {
        const L = V.lights[i];
        const P = V.LU.uCrLP.value[i], Cc = V.LU.uCrLC.value[i];
        if (L.t >= L.dur) { Cc.setRGB(0, 0, 0); P.set(0, -999, 0, 1); continue; }
        L.t += dt;
        const k = Math.min(1, L.t / L.dur);
        const env = L.t < 0.05 ? L.t / 0.05 : Math.pow(1 - k, 1.6);
        const flicker = 0.9 + 0.1 * Math.sin(L.t * 70 + i);
        P.set(L.x, L.y, L.z, L.r);
        Cc.copy(L.col).multiplyScalar(L.peak * env * flicker);
      }
      // Warlord Frenzy flame aura embers
      if (this.player && this.player.frenzyTimer > 0 && !this._ultraLow) {
        this._frenzyEmb = (this._frenzyEmb || 0) - dt;
        if (this._frenzyEmb <= 0) {
          this._frenzyEmb = 0.14;
          const p = this.player.pos;
          this.vfxSparks(_v.set(p.x, 0.55 + (p.y || 0), p.z), 3, {
            cols: [0xff3b5c, 0xffaa33, 0xffffff], speed: [1.5, 3.8], life: [0.35, 0.65], grav: -3.2, width: 0.045, jitter: 0.55
          });
        }
      }
      // Decay each surface highlight once per frame.
      for (let i = V.rims.length - 1; i >= 0; i--) {
        const e = V.rims[i];
        e._rimT -= dt;
        const a = e.dead ? 0 : Math.max(0,e._rimT / e._rimLife);
        for (const mat of e.materials || []) {
          const u = mat.userData.hitRim;
          if (u) u.value.w = a;
        }
        if (!a) {
          V.rims.splice(i, 1);
        }
      }
    }
  });
})();
