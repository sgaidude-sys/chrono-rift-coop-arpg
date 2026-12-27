/* =============================================================================
 * mmo_ground.js — physically based ground (replaces the painted shader of mmo_terrain.js while CR_PBR.on)
 *
 *  One MeshStandardMaterial draws every region. Its maps are made on the graphics card while loading:
 *    uGA  colour of eight layers divided by its own average, large blotches removed, height in alpha
 *    uGN  slope of that height (rg), hollows (b)          0 turf 1 litter 2 dirt 3 sand 4 gravel 5 rock 6 cobble 7 wind ripples
 *    uGZ  four noises in one tile     uGC  broken-stone cells: distance to the crack, cell id, direction
 *  Layers meet by height (stones stand out of the dirt, dirt fills the joints), every layer is lit through its
 *  own slope and roughness, and reads outside a layer's area are skipped. Relief fades with distance.
 *  Town, outposts and old roads are laid from single slabs: own size, tone, tilt and piece of stone.
 *  uGQ follows the graphics setting live: 2 high · 1 medium (relief near the hero) · 0 low (colour only).
 *  Kept from the old shader for code that hooks in: col, gUv, vTerrW, vTerrN, `diffuseColor.rgb = col * uAlbedoScale;`
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined' || !window.CR_PBR || !CR_PBR.on) return;
  const GP = ChronoRiftCoOpGame.prototype, WL = window.MMO.WORLD.waterLevel !== undefined ? window.MMO.WORLD.waterLevel : -2;
  const NA = 1024, NN = 512, SRC = ['uRealGrass', 'uRealMeadow', 'uRealDirt', 'uRealSand', 'uRealGravel', 'uRealRock', 'uRealPave'];
  // photo brightness to height, per layer
  const GAIN = [.9, .8, 1.0, 1.5, 1.2, 1.0, 1.5];

  // ---------------------------------------------------------------------------
  // 1) Maps, drawn once
  // ---------------------------------------------------------------------------
  // Loop lengths come in as numbers (uL = 3, 4, 22, 1, 2): with constants the driver unrolls every loop and needs 1.6 s for this
  // one shader, in a single stop while the title screen is up.
  const BAKE = `
    uniform sampler2D tS; uniform float uMode, uGain; uniform int uL[5]; varying vec2 vUv;
    float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 u, float f, float s) {
      vec2 p = u * f, i = floor(p), a = fract(p); a = a * a * a * (a * (a * 6. - 15.) + 10.);
      return mix(mix(h2(mod(i, f) + s), h2(mod(i + vec2(1., 0.), f) + s), a.x), mix(h2(mod(i + vec2(0., 1.), f) + s), h2(mod(i + 1., f) + s), a.x), a.y);
    }
    float fb(vec2 u, float f, float s) {
      float r = 0.;
      for (int i = 0; i < uL[0]; i++) { r += vn(u, f, i == 0 ? s : i == 1 ? s + 7. : s + 13.) * (i == 0 ? .56 : i == 1 ? .27 : .17); f *= 2.; }
      return clamp(.5 + 1.25 * (r - .5), 0., 1.);
    }
    float lum(vec2 u, float l) { return pow(dot(textureLod(tS, u, l).rgb, vec3(.35, .5, .15)), 2.2); }
    float hgt(vec2 u) {
      float m = max(lum(u, 9.), 1e-3);
      return .5 + uGain * ((lum(u, 1.) - lum(u, 4.)) * .55 + (lum(u, 3.) - lum(u, 6.)) * .8) / m;
    }
    float wind(vec2 u) {
      float p = u.y * 12. + (fb(u, 3., 51.) - .5) * 2.4 + (vn(u, 11., 63.) - .5) * .8, k = fract(p);
      float amp = smoothstep(.15, .75, vn(u, 7., 71.));
      return .5 + ((k < .68 ? smoothstep(0., .68, k) : 1. - smoothstep(.68, 1., k)) - .5) * .8 * amp + (vn(u, 90., 5.) - .5) * .05;
    }
    void main() {
      vec2 u = vUv;
      if (uMode < .5) {                                                        // colour + height
        vec3 c = pow(textureLod(tS, u, 0.).rgb, vec3(2.2)), a = pow(textureLod(tS, u, 9.).rgb, vec3(2.2));
        float lo = lum(u, 6.) / max(lum(u, 9.), 1e-3);
        c = c / max(a, vec3(.004)) / mix(1., max(lo, .3), .72);
        gl_FragColor = vec4(sqrt(clamp(c / 4., 0., 1.)), clamp(hgt(u), 0., 1.));
      } else if (uMode < 1.5) {                                                // slope + hollows
        const float e = 1. / 512.; vec2 s = vec2(0.);
        for (int i = 0; i < uL[1]; i++) { vec2 q = (i < 2 ? vec2(1., 0.) : vec2(0., 1.)) * (i == 0 || i == 2 ? 1. : -1.); s += q * hgt(u + q * e); }
        s /= 2. * e;
        float o = clamp(.5 + (lum(u, 2.) - lum(u, 5.)) / max(lum(u, 9.), 1e-3) * 1.1, 0., 1.);
        gl_FragColor = vec4(clamp(s / 96. + .5, 0., 1.), o, 1.);
      } else if (uMode < 2.5) gl_FragColor = vec4(vec3(.5), wind(u));          // wind ripples
      else if (uMode < 3.5) {
        const float e = 1. / 512.; vec2 s = vec2(0.); float w = 0.;
        for (int i = 0; i <= uL[1]; i++) {
          vec2 q = i == uL[1] ? vec2(0.) : (i < 2 ? vec2(1., 0.) : vec2(0., 1.)) * (i == 0 || i == 2 ? 1. : -1.);
          w = wind(u + q * e); s += q * w;                                     // the last one stands in the middle
        }
        s /= 2. * e;
        gl_FragColor = vec4(clamp(s / 96. + .5, 0., 1.), .35 + .4 * w, 1.);
      } else if (uMode < 4.5) {
        vec3 c = vec3(0.); for (int i = 0; i < uL[0]; i++) { float n = fb(u, i < 2 ? 8. : 40., i == 0 ? 3. : i == 1 ? 101. : 211.); if (i == 0) c.r = n; else if (i == 1) c.g = n; else c.b = n; }
        gl_FragColor = vec4(c, vn(u, 128., 307.) * .6 + vn(u, 251., 401.) * .4);
      }
      else if (uMode > 5.5) {                                                  // ripples on a lake: slope (rg), height (b)
        vec2 s = vec2(0.); float h = 0.;
        for (int k = 0; k < uL[2]; k++) {
          float a = h2(vec2(float(k), 3.7)) * 6.2832, q = 2. + 15. * pow(h2(vec2(float(k), 9.1)), 1.6); vec2 w = floor(vec2(cos(a), sin(a)) * q + .5); float l = max(length(w), 1.), ph = dot(u, w) * 6.2832 + h2(vec2(float(k), 5.3)) * 6.2832;
          float am = pow(l, -1.15); h += am * sin(ph); s += am * w / l * l * .22 * cos(ph);
        }
        gl_FragColor = vec4(clamp(s * .30 + .5, 0., 1.), clamp(h * .30 + .5, 0., 1.), 1.);
      } else {                                                                 // cells
        const float F = 10.; vec2 p = u * F, i = floor(p), f = p - i; float a = 9., b = 9.; vec2 ra = vec2(0.), ia = vec2(0.);
        for (int y = -uL[3]; y <= uL[3]; y++) for (int x = -uL[3]; x <= uL[3]; x++) {
          vec2 c = vec2(float(x), float(y)), q = floor(mod(i + c + .5, F)), r = c + .12 + .76 * vec2(h2(q + 3.), h2(q + 29.7)) - f; float d = dot(r, r);
          if (d < a) { a = d; ra = r; ia = q; }
        }
        vec2 g = vec2(0.);
        for (int y = -uL[4]; y <= uL[4]; y++) for (int x = -uL[4]; x <= uL[4]; x++) {          // true distance to the border
          vec2 c = vec2(float(x), float(y)), q = floor(mod(i + c + .5, F)), r = c + .12 + .76 * vec2(h2(q + 3.), h2(q + 29.7)) - f, n = r - ra;
          if (dot(n, n) > 1e-5) { n = normalize(n); float d = dot(.5 * (r + ra), n); if (d < b) { b = d; g = n; } }
        }
        gl_FragColor = vec4(clamp(b * 2., 0., 1.), h2(ia + 61.), g * .5 + .5);
      }
    }`;

  function maps(game) {
    if (game._gpMaps) return game._gpMaps;
    const r = game.renderer, gl = r.getContext(), aniso = r.extensions.get('EXT_texture_filter_anisotropic');
    const mat = new THREE.ShaderMaterial({ uniforms: { tS: { value: null }, uMode: { value: 0 }, uGain: { value: 1 }, uL: { value: [3, 4, 22, 1, 2] } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE, depthTest: false, depthWrite: false });
    mat.userData.noTerrain = true;
    const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    const flat = (n) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.LinearFilter }), rtA = flat(NA), rtN = flat(NN);
    const array = (n) => {                                                     // a texture array three.js only has to bind
      const t = new THREE.DataTexture2DArray(null, n, n, 8), P = r.properties.get(t), id = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY;
      P.__webglTexture = id; P.__webglInit = true; P.__version = t.version;
      r.state.bindTexture(T, id);
      gl.texStorage3D(T, Math.log2(n) + 1, gl.RGBA8, n, n, 8);
      gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT);
      if (aniso) gl.texParameterf(T, aniso.TEXTURE_MAX_ANISOTROPY_EXT, n === NA ? 8 : 4);
      return t;
    };
    const tile = (n) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    const M = game._gpMaps = { A: array(NA), N: array(NN), Z: tile(512), C: tile(512), W: tile(256), left: [], ms: 0 };
    const draw = (rt, mode, src, gain, after) => {
      const old = r.getRenderTarget(), tm = r.toneMapping, au = r.shadowMap.autoUpdate;
      mat.uniforms.uMode.value = mode; mat.uniforms.tS.value = src || null; mat.uniforms.uGain.value = gain || 1;
      r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
      try { r.setRenderTarget(rt); r.render(scene, cam); if (after) after(); } finally { r.setRenderTarget(old); r.toneMapping = tm; r.shadowMap.autoUpdate = au; }
    };
    const layer = (arr, rt, i, mode, src, gain) => draw(rt, mode, src, gain, () => {
      r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(arr).__webglTexture);
      gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 0, 0, rt.width, rt.width);
    });
    const mips = () => { for (const t of [M.A, M.N]) { r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } };
    draw(M.Z, 4); draw(M.C, 5); draw(M.W, 6); layer(M.A, rtA, 7, 2); layer(M.N, rtN, 7, 3); mips();
    const U = game.groundUniforms;
    M.left = SRC.map((k, i) => ({ i, k, t: U[k] && U[k].value })).filter((o) => o.t);
    // photos arrive while the game loads or while a first run plays the beach: each becomes a layer once its image is there
    M.step = (max, force) => {
      let n = 0; const t0 = performance.now();
      for (let q = M.left.length; q-- && n < max;) {
        const o = M.left[q]; if (!o.t.image || !o.t.image.width) continue;
        if (!force && !r.properties.get(o.t).__webglTexture) continue;
        layer(M.A, rtA, o.i, 0, o.t, GAIN[o.i]); layer(M.N, rtN, o.i, 1, o.t, GAIN[o.i]); M.left.splice(q, 1); n++;
        if (o.k !== 'uRealRock' && o.k !== 'uRealGrass') { o.t.dispose(); delete U[o.k]; }          // rocks and ruins still use these two
      }
      if (n) { mips(); if (!M.left.length) { rtA.dispose(); rtN.dispose(); } M.ms += performance.now() - t0; }
    };
    return M;
  }

  // ---------------------------------------------------------------------------
  // 2) Shader
  // ---------------------------------------------------------------------------
  const PARS = `
    precision highp sampler2DArray;
    uniform float uTime, uRingOn, uWorldHalf, uGQ, uGLight, uAlbedoScale, uExterior;
    uniform vec3 uPlayerPos, uDeposit, uBedrock, uSunDirG; uniform vec2 uField;
    uniform sampler2D uCtrlA, uCtrlB, uGZ, uGC; uniform sampler2DArray uGA, uGN;
    uniform vec4 uHam;
    varying vec3 vTerrW; varying vec3 vTerrN; varying float vTerrA;
    float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float gNoise(vec2 p) { return texture2D(uGZ, p * .025).b; }
    float gH1(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
    // one photo layer: colour around 1, height, slope (world, for 1 m of relief times tiles per metre), hollows
    vec3 lC; float lH, lO; vec2 lS;
    void gLay(float i, vec2 uv, vec2 dx, vec2 dy, float relief) {
      vec4 a = textureGrad(uGA, vec3(uv, i), dx, dy); lC = 4. * a.rgb * a.rgb; lH = a.a;
      if (relief > 0.) { vec3 n = textureGrad(uGN, vec3(uv, i), dx, dy).rgb; lS = (n.rg - .5) * 96. * relief; lO = .55 + .9 * n.b; }
      else { lS = vec2(0.); lO = 1.; }
    }
    // b lies over a where it stands higher
    float gOver(float w, float hb, float ha) { float x = w + (hb - ha) * 2.6 * w * (1. - w); return smoothstep(.30, .70, x); }
    // one laid stone under p: distance to its (rounded) edge, outward direction, two random numbers
    float sD; vec2 sG, sI;
    float gJ(float i, float s) { return (gH1(i + s) - .5) * .52; }
    void gSlab(vec2 p, vec2 z) {
      float y = p.y / z.y, i = floor(y), b0 = i + gJ(i, 1.7), b1 = i + 1. + gJ(i + 1., 1.7);
      if (y < b0) { b1 = b0; i -= 1.; b0 = i + gJ(i, 1.7); } else if (y >= b1) { b0 = b1; i += 1.; b1 = i + 1. + gJ(i + 1., 1.7); }
      float ws = z.x * (.78 + .5 * gH1(i + 3.1)), x = p.x / ws + gH1(i + 7.9) * 41., c = floor(x), k = i * 3.7 + 90., c0 = c + gJ(c, k), c1 = c + 1. + gJ(c + 1., k);
      if (x < c0) { c1 = c0; c -= 1.; c0 = c + gJ(c, k); } else if (x >= c1) { c0 = c1; c += 1.; c1 = c + 1. + gJ(c + 1., k); }
      vec4 e = vec4((x - c0) * ws, (c1 - x) * ws, (y - b0) * z.y, (b1 - y) * z.y);
      vec2 m = vec2(min(e.x, e.y), min(e.z, e.w)), sg = vec2(e.x < e.y ? -1. : 1., e.z < e.w ? -1. : 1.), q = max(.13 - m, 0.); float l = length(q);
      sD = .13 - l; sG = l > 1e-4 ? q / l * sg : vec2(0.); sI = vec2(gHash(vec2(c, i)), gHash(vec2(c + 31., i + 17.)));
    }
  `;

  const ALBEDO = `
    float rockW = 0., snowW = 0., riftW = 0., ashW = 0., veinW = 0., lavaV = 0., ember = 0., gRough = .92, gAO = 1., crackD = 1.;
    vec2 gS = vec2(0.); vec3 gS3 = vec3(0.);
    vec2 gUv = vTerrW.xz, gX = dFdx(gUv), gY = dFdy(gUv);
    vec3 toCam = cameraPosition - vTerrW, gPx = dFdx(vTerrW), gPy = dFdy(vTerrW); float camD = length(toCam), foot = max(length(gX), length(gY));
    float rel = ${window.CR_PAINT && CR_PAINT.on ? '.55 * ' : ''}(uGQ > 1.5 ? 1. - smoothstep(34., 62., camD) : uGQ > .5 ? 1. - smoothstep(16., 30., camD) : 0.);
    vec2 cUv = gUv / (2. * uWorldHalf) + .5; vec4 ca = texture2D(uCtrlA, cUv), cb = texture2D(uCtrlB, cUv);
    const mat2 R1 = mat2(.8, -.6, .6, .8);
    vec4 z1 = texture2D(uGZ, gUv * .0053), z2 = texture2D(uGZ, R1 * gUv * .0437 + .37);
    float n1 = z1.r, big = z1.g, n2 = z2.r, n4 = z2.g, n3 = z2.b, grain = z2.a, terrH = vTerrW.y;
    vec3 zoneTint = ca.rgb * 1.6; float wsum = cb.r + cb.g + cb.b + cb.a + .0001; vec4 bw = cb / wsum;
    float slope = 1. - clamp(vTerrN.y, 0., 1.);
    rockW = smoothstep(.13, .30, slope + (n2 - .5) * .10);
    rockW = max(rockW, smoothstep(17., 28., terrH + (n1 - .5) * 6.) * .85);
    float roadMask = ca.a, beach = smoothstep(${(WL + .95).toFixed(2)}, ${(WL + .2).toFixed(2)}, terrH + (n2 - .5) * .5) * (1. - rockW);
    float veilW = 1. - smoothstep(0., 1., max(rockW * .55, beach)), red = smoothstep(.08, .18, ca.r - ca.g) * smoothstep(.34, .24, ca.g);
    snowW = smoothstep(1.04, 1.15, zoneTint.b) * smoothstep(.90, .99, zoneTint.g) * veilW;
    riftW = smoothstep(.62, .86, bw.b) * veilW; ashW = red * veilW;
    // ---- what is paved: town, gate avenues, outposts, old highway ----
    float fort = (1. - smoothstep(22.4, 23.8, abs(gUv.x))) * smoothstep(-9.9, -8.5, gUv.y) * (1. - smoothstep(29.5, 30.9, gUv.y));
    float blvd = (1. - smoothstep(3.6, 5.4, abs(gUv.x))) * smoothstep(28., 30.5, gUv.y) * (1. - smoothstep(35., 46., gUv.y));
    float apron = (1. - smoothstep(3., 4.6, abs(gUv.x))) * smoothstep(-17., -11.5, gUv.y) * (1. - smoothstep(-9.8, -8., gUv.y));
    float townPave = smoothstep(.2, .8, max(fort, max(blvd, apron)));
    float dHam = length(gUv - uHam.xy), hamW = smoothstep(uHam.z + 2.2, uHam.z - 1., dHam + (n4 - .5) * 2.);
    float kingHwy = smoothstep(185., 52., length(gUv)) * smoothstep(26., 38., gUv.y);
    float roadIn = smoothstep(.20, .60, roadMask + (n2 - .5) * .22 + (n3 - .5) * .10), roadCore = smoothstep(.44, .78, roadMask + (n3 - .5) * .16);
    float oldSet = smoothstep(.50, .66, n4 * .55 + z1.b * .45);                               // where the old paving still shows
    float roadPave = roadCore * max(kingHwy * smoothstep(.16, .30, z1.b * .5 + n4 * .5), oldSet * .85) * (1. - snowW * .7);
    float paveW = max(max(townPave, hamW), roadPave), turfW = bw.r * (1. - max(paveW, max(rockW, roadIn)));

    // ---- earth, grit and stone under everything that is not turf ----
    vec3 dirtC = vec3(1.), gravC = vec3(1.); float dirtH = .5, gravH = .5, dirtO = 1., gravO = 1.; vec2 dirtS = vec2(0.), gravS = vec2(0.);
    if (turfW < .985) {
      gLay(2., gUv * .31 + .43, gX * .31, gY * .31, .31 * .020 * rel); dirtC = lC; dirtH = lH; dirtO = lO; dirtS = lS;
      gLay(4., gUv.yx * .37, gX.yx * .37, gY.yx * .37, .37 * .016 * rel); gravC = lC; gravH = lH; gravO = lO; gravS = lS.yx;
    }
    vec3 dirtL = dot(dirtC, vec3(.33)) * vec3(.55) + dirtC * .45, gravL = dot(gravC, vec3(.33)) * vec3(.6) + gravC * .4;
    vec3 mineral = mix(uBedrock, uDeposit, smoothstep(.29, .74, .54 * n1 + .29 * n2 + .17 * n3)); float upland = max(0., uExterior - uField.x - uField.y);
    float gritW = gOver(smoothstep(.38, .62, n2 * .6 + z1.b * .4), gravH, dirtH);
    vec3 grit = mix(dirtL, gravL, gritW); vec2 gritS = mix(dirtS, gravS, gritW); float gritO = mix(dirtO, gravO, gritW), gritH = mix(dirtH, gravH, gritW);

    // ---- the land itself ----
    vec3 land = vec3(0.); float landH = gritH; vec2 landS = gritS; float landO = gritO, landR = .94;
    if (1. - bw.r > .02) {
      vec3 stoneC = mix(vec3(.300, .305, .290), vec3(.445, .435, .395), n2 * .6 + gritW * .4) * grit;
      vec3 scifiC = mix(vec3(.27, .30, .41), vec3(.38, .42, .53), n2) * grit;
      vec3 sandC = vec3(.80, .64, .42); vec2 sandS = gritS; float sandO = 1.;
      if (bw.a > .02) {
        const mat2 R3 = mat2(.94, -.34, .34, .94);
        gLay(3., gUv * .47, gX * .47, gY * .47, .47 * .006 * rel); vec3 sc = lC; vec2 ss = lS;
        // ripples run across the wind, and lie down where the ground is hard
        float loose = smoothstep(.34, .60, n1 * .5 + big * .5 + (n2 - .5) * .3);
        gLay(7., R3 * gUv * .16 + (z1.ba - .5) * .10, R3 * gX * .16, R3 * gY * .16, .16 * .050 * rel * loose);
        sandC = mix(vec3(.66, .53, .36), vec3(.88, .76, .56), clamp(n1 * .7 + n2 * .3, 0., 1.)) * mix(vec3(1.), sc, .8) * (.93 + .14 * lH * loose);
        float hard = gOver((1. - loose) * smoothstep(.36, .62, n4), gritH, .55); sandC = mix(sandC, vec3(.66, .50, .35) * grit, hard * .85);
        sandS = mix(ss + vec2(dot(R3[0], lS), dot(R3[1], lS)), gritS, hard); sandO = mix(1., gritO, hard);
      }
      land = (stoneC * bw.g + scifiC * bw.b + sandC * bw.a) / max(1. - bw.r, .001); landS = mix(gritS, sandS, bw.a); landO = mix(gritO, sandO, bw.a);
      // broken paving of the stone lands, baked mud in the desert, slate in the Breach, cooled crust in the Rift
      float flags = smoothstep(.46, .58, z1.b * .45 + n4 * .55) * (1. - snowW) * (1. - roadIn) * (1. - smoothstep(.3, .8, bw.r)), plates = max(riftW, ashW); bool crust = plates > .015; flags *= 1. - smoothstep(0., .015, plates);
      if (max(flags * step(.5, uGQ), plates) > .02) {
        vec2 bend = (vec2(n3, z2.g) - .5) * .05 + (grain - .5) * .012; float sc = crust ? .019 : mix(.150, .062, bw.g + bw.b);
        vec4 ce = texture2D(uGC, gUv * sc + bend * (crust ? .35 : .55));
        float d = ce.r * .05 / sc, soft = foot * .7, wd = crust ? .045 : mix(.012, .030, bw.g + bw.b);                              // metres to the crack
        crackD = d; float w = crust ? plates : flags * (1. - smoothstep(45., 80., camD));
        float t = clamp((d - wd * (.6 + .8 * grain)) / (wd * 2.4 + .02 + soft), 0., 1.), top = t * t * (3. - 2. * t);
        vec3 tone = mix(vec3(.74, .75, .78), vec3(1.20, 1.17, 1.10), ce.g);
        land *= mix(vec3(1.), mix(vec3(.46, .43, .41) * dirtL, tone, top), w * .92);
        if (rel > 0.) landS += ((ce.ba * 2. - 1.) * -(6. * t * (1. - t)) * .42 + (vec2(ce.g, fract(ce.g * 7.3)) - .5) * .10 * top) * w * rel;
        landH += (top - .5) * .8 * w; landO *= mix(1., .55 + .45 * top, w); landR -= .10 * top * w;
      }
    }
    vec3 turfC = vec3(0.); vec2 turfS = vec2(0.); float turfH = .5;
    float clover = smoothstep(.28, .78, n1 * .65 + n2 * .35), oats = smoothstep(.48, .76, n1 * .72 + n2 * .28);
    if (bw.r > .02) {
      gLay(1., R1 * gUv * .093 + .57, R1 * gX * .093, R1 * gY * .093, 0.); vec3 farC = lC; float farH = lH;
      gLay(0., gUv * .42, gX * .42, gY * .42, .42 * .030 * rel);
      vec3 det = mix(lC, farC * vec3(1.05, 1., .92), .30 + .35 * smoothstep(8., 40., camD)); turfS = lS; turfH = lH;
      turfC = mix(vec3(.096, .176, .062), vec3(.15, .225, .080), clover) * clamp(det * sqrt(det), 0., 2.8);
      float wornG = gOver(smoothstep(.66, .86, z1.b * .72 + n3 * .28), dirtH, lH); turfC = mix(turfC, vec3(.17, .115, .06) * dirtC, wornG * .7);
      vec3 meadow = mix(vec3(.062, .150, .078), vec3(.215, .305, .092), clover) * mix(vec3(.88, 1.02, 1.08), vec3(1.36, 1.10, .84), oats);
      turfC = mix(turfC, turfC * .52 + meadow * .60 * mix(vec3(dot(det, vec3(.33))), det, .55), uField.x);
      // past the blades the ground itself reads as standing grass
      float farG = smoothstep(20., 44., camD) * uField.x; if (farG > 0.) { float tuft = mix(.5, z2.a, 1. - smoothstep(.05, .3, foot)) * .4 + n3 * .35 + z1.a * .25; turfC *= mix(vec3(1.), mix(vec3(.45, .58, .64), vec3(1.58, 1.46, 1.05), smoothstep(.30, .70, tuft)), farG * .85); }
      turfC *= mix(vec3(1.), vec3(.67, .88, .94) + vec3(.28, .10, .03) * oats, uField.y);
    }
    float tw = gOver(bw.r, turfH + .12, landH);
    vec3 col = mix(land, turfC, tw); gS = mix(landS, turfS, tw); gAO = mix(landO, 1., tw); gRough = mix(landR, .96, tw); float gH = mix(landH, turfH, tw);
    col *= mix(vec3(1.), zoneTint, .85);
    col *= mix(vec3(1.), mineral * (.98 + .19 * n2), upland);
    float low = smoothstep(-1.2, -4.8, terrH + (n2 - .5) * 1.2);
    col = mix(col, vec3(.42, .29, .17) * dirtC * .8, low * .85);

    // ---- roads: packed earth, cart ruts, gravel thrown to the sides, turf creeping in ----
    if (roadIn > .01) {
      float bed = smoothstep(.30, .72, n1 * .55 + n2 * .45), rut = exp(-150. * (roadMask - .74) * (roadMask - .74)) * (.6 + .5 * n2);
      vec3 earth = mix(vec3(.330, .238, .150), vec3(.465, .370, .250), bed) * mix(vec3(1.), mineral, .5 * upland); earth = mix(earth, vec3(dot(earth, vec3(.36, .52, .12))) * vec3(1.04, 1., .98), .72 * max(riftW, smoothstep(.15, .5, bw.b)));
      earth = mix(earth, vec3(.205, .185, .270), smoothstep(.62, .86, bw.b)); earth = mix(earth, vec3(.200, .155, .142), red); earth = mix(earth, vec3(.36, .37, .40), snowW * .8);
      float side = clamp(roadIn - roadCore + .35 * (1. - bed), 0., 1.), gw = gOver(side, gravH, dirtH);
      vec3 rc = earth * mix(dirtL, gravL * 1.08, gw) * (1. - .30 * rut);
      float w = gOver(roadIn, mix(dirtH, gravH, gw), gH + .08);
      col = mix(col, rc, w); gS = mix(gS, mix(dirtS, gravS, gw), w); gAO = mix(gAO, mix(dirtO, gravO, gw) * (1. - .15 * rut), w); gRough = mix(gRough, .93 - .14 * rut, w); gH = mix(gH, mix(dirtH, gravH, gw), w);
      crackD = mix(crackD, 1., w); riftW *= 1. - w; ashW *= 1. - w;
    }

    // ---- laid stone ----
    if (paveW > .01) {
      vec2 p = gUv, z = vec2(1.18, .74); vec3 tone = vec3(.475, .440, .385), soil = vec3(.285, .240, .180); float thick = .014, wear = 0.;
      vec2 dP = gUv - vec2(0., 8.), fr = vec2(1., 0.); float dSun = length(dP); bool ringed = false;
      if (townPave > .5) {
        if (dSun < 7.15) { ringed = true; fr = dP / max(dSun, .01); p = vec2(atan(dP.x, dP.y) * max(1.1, floor(dSun / .8) * .8 + .4), dSun); z = vec2(1.05, .80); }
        tone *= mix(vec3(.86, .92, 1.), vec3(1.10, 1.03, .95), smoothstep(.28, .70, n1)) * (1. - .16 * smoothstep(13.5, 22., abs(gUv.x)));
      } else if (hamW > .5) {
        z = uHam.w > .75 ? vec2(1.9, 1.5) : vec2(1.0, .66);
        tone = uHam.w > .75 ? vec3(.215, .245, .335) : uHam.w > .25 ? vec3(.255, .245, .265) : tone * mix(vec3(1.), zoneTint * .75, .5) * .92; soil = mix(soil, tone * .42, .6);
        if (uHam.w <= .75) wear = .25;
      } else { z = vec2(.60, .46); tone = mix(vec3(.420, .385, .335), vec3(.33, .33, .34), upland * .6) * mix(vec3(1.), mineral, .35 * upland); tone *= mix(vec3(1.), vec3(.62, .60, .84), smoothstep(.62, .86, bw.b)) * mix(vec3(1.), vec3(.66, .54, .52), red); wear = .30 - .14 * kingHwy; }
      gSlab(p + (vec2(n3, z2.g) - .5) * .05, z);
      vec2 id = sI, g = ringed ? vec2(fr.y * sG.x + fr.x * sG.y, -fr.x * sG.x + fr.y * sG.y) : sG;
      vec2 off = floor(id * 8.) * .371 + id.yx * 3.; bool turn = id.x > .5;
      gLay(5., (turn ? gUv : -gUv.yx) * .30 + off, (turn ? gX : gX.yx) * .30, (turn ? gY : gY.yx) * .30, .30 * .012 * rel);
      vec3 st = mix(vec3(dot(lC, vec3(.33))), lC, .22); vec2 ss = turn ? lS : -lS.yx;
      float jw = .004 + .014 * id.y * id.y + (grain - .5) * .022 + (n3 - .5) * .016, soft = .04 + foot * .8;
      float t = clamp((sD - jw) / soft, 0., 1.), top = t * t * (3. - 2. * t), farJ = smoothstep(.07, .22, foot); top = mix(top, .80, farJ);
      // soil and gravel lie in the joints and drift over the low, broken stones
      float dust = smoothstep(.52, .78, n4 * .5 + z1.b * .3 + wear * .55 + (id.y - .5) * .20) * (townPave > .5 ? .55 : 1.);
      float cover = 1. - gOver(clamp(top * (1. - dust * .9), 0., 1.), .55 + (lH - .5) * .6, gritH);
      vec3 stoneC = tone * (.80 + .38 * id.x) * mix(vec3(1.), mix(vec3(.93, .97, 1.05), vec3(1.06, 1., .92), id.y), .75) * mix(vec3(1.), st, .85);
      stoneC *= .90 + .20 * grain; stoneC *= 1. - .15 * smoothstep(.09, .02, sD) * (1. - farJ);                          // grime at the rim
      vec3 joint = mix(soil * grit * 1.15, col * .82, roadPave > max(townPave, hamW) ? roadIn : 0.); float weed = smoothstep(.54, .74, n1 * .5 + n3 * .5) * bw.r * (1. - upland) * (townPave > .5 ? .55 : 1.); joint = mix(joint, vec3(.085, .130, .045) * grit * 1.5, weed * .75);
      vec3 pc = mix(stoneC, joint, cover);
      vec2 ps = mix(ss + ((id - .5) * .075 - g * (6. * t * (1. - t) / soft) * thick * (1. - farJ)) * rel, gritS, cover);
      float po = mix(mix(.62, 1., top) * mix(1., lO, .6), .72 * gritO, cover), pr = mix(.80 - .14 * id.y + .10 * lH, .95, cover);
      if (townPave > .5) {                                                        // bronze set into the floor around the rift
        float ring = abs(dSun - 7.4), rim = 1. - smoothstep(.016, .052 + foot * .5, abs(ring - .17)), tick = smoothstep(.92, .998, cos(atan(dP.y, dP.x) * 48.)) * (1. - smoothstep(.06, .15, ring)), inl = max(tick, rim);
        float band = 1. - smoothstep(.24, .27 + foot * .5, ring); pc = mix(pc, vec3(.33, .30, .26) * st, band * .8); ps *= 1. - band * .6;
        pc = mix(pc, vec3(.39, .225, .078) * (.6 + n3), inl * .88); pr = mix(pr, .52, inl);
      } else if (hamW > .5) {
        float curb = smoothstep(.45, .20, abs(dHam - (uHam.z - 1.6))) + smoothstep(.30, .12, abs(dHam - 8.5)) * .7;
        pc *= mix(vec3(1.), uHam.w > .75 ? vec3(1.25, 1.75, 2.) : vec3(1.35, 1.32, 1.26), clamp(curb, 0., 1.) * .55 * (1. - cover));
      }
      float w = townPave > .5 ? townPave : hamW > .5 ? hamW : gOver(roadPave, .35 + top * .5, gH);
      col = mix(col, pc, w); gS = mix(gS, ps, w); gAO = mix(gAO, po, w); gRough = mix(gRough, pr, w); gH = mix(gH, .5 + .3 * top, w);
      riftW *= 1. - w; ashW *= 1. - w; crackD = mix(crackD, 1., w); snowW *= 1. - w * .55;
    }

    // ---- cliffs: scanned rock from the sides, ledges hold turf and grit ----
    if (rockW > .01) {
      vec3 an = abs(vTerrN); an *= an; an /= an.x + an.y + an.z; vec3 rc = vec3(0.); float rh = 0., ro = 0.;
      float rs = .105, rr = rs * .11 * max(rel, uGQ > 1.5 ? 1. - smoothstep(80., 160., camD) : 0.);
      if (an.x > .06) { gLay(5., vTerrW.zy * rs, gPx.zy * rs, gPy.zy * rs, rr); rc += lC * an.x; rh += lH * an.x; ro += lO * an.x; gS3 += vec3(0., lS.y, lS.x) * an.x; }
      if (an.z > .06) { gLay(5., vTerrW.xy * rs + .37, gPx.xy * rs, gPy.xy * rs, rr); rc += lC * an.z; rh += lH * an.z; ro += lO * an.z; gS3 += vec3(lS.x, lS.y, 0.) * an.z; }
      if (an.y > .06) { gLay(5., vTerrW.xz * rs + .61, gPx.xz * rs, gPy.xz * rs, rr); rc += lC * an.y; rh += lH * an.y; ro += lO * an.y; gS3 += vec3(lS.x, 0., lS.y) * an.y; }
      float bed = .5 + .5 * sin(terrH * 1.9 + n1 * 5. + n2 * 2.);
      vec3 rk = mix(vec3(.235, .175, .125), vec3(.330, .262, .200), n2 * .6 + bed * .4); rk = mix(rk, vec3(dot(rk, vec3(.33))) * vec3(1., 1.02, 1.05), .35 * (1. - upland) + .2 * n1);
      rk *= mix(vec3(1.), mineral, .75 * upland) * mix(vec3(1.), zoneTint / max(max(zoneTint.r, zoneTint.g), zoneTint.b), .55) * rc * (.84 + .28 * bed);
      float ledge = smoothstep(.93, .80, vTerrN.y + (rh - .5) * .25 + (n3 - .5) * .10), w = gOver(rockW, rh + .1, gH) * mix(ledge, 1., rockW);
      col = mix(col, rk, w); gS *= 1. - w; gS3 *= w; gAO = mix(gAO, ro, w); gRough = mix(gRough, .90, w); rockW = w;
    }

    // ---- shore: pale sand above the water, dark and smooth where it is wet ----
    if (beach > .003) {
      gLay(3., gUv * .47, gX * .47, gY * .47, .47 * .006 * rel); float bs = gOver(beach, lH + .1, gH);
      col = mix(col, mix(vec3(.64, .555, .40), vec3(.76, .67, .50), n1) * mix(lC, gravL, .25), bs * .9); gS = mix(gS, lS + gravS * .3, bs); gRough = mix(gRough, .92, bs);
    }
    float wet = 1. - smoothstep(${(WL - .05).toFixed(2)}, ${(WL + .30).toFixed(2)}, terrH + (n3 - .5) * .12 + (n2 - .5) * .10);
    col *= 1. - .48 * wet; gRough = mix(gRough, .46, wet); gS *= 1. - .6 * wet;
    float peak = smoothstep(40., 48., terrH + n1 * 4.) * (1. - rockW * .4); snowW = max(snowW, peak);

    // ---- snow: wind-packed, soft, blue only through the sky it reflects ----
    if (snowW > .003) {
      const mat2 R2 = mat2(.80, .60, -.60, .80);
      gLay(7., R2 * gUv * vec2(.040, .085) + (z1.ba - .5) * .10, R2 * gX * .085, R2 * gY * .085, .085 * .075 * rel);
      float lie = smoothstep(.20, .44, big * .45 + n1 * .30 + n2 * .20 + lH * .12 - roadIn * .16), w = gOver(snowW * lie, .60 + lH * .3, gH);
      vec3 sn = mix(vec3(.60, .665, .755), vec3(.80, .83, .86), smoothstep(.2, .8, lH * .16 + n1 * .5 + n2 * .34)) * (.95 + .10 * grain);
      float trod = roadCore * (.35 + .45 * n2); sn = mix(sn, vec3(.50, .51, .54) * grit, trod * .7);
      col = mix(mix(col, vec3(dot(col, vec3(.33))) * vec3(.86, .95, 1.08), snowW * .6), sn, w * .96);
      gS = mix(gS, vec2(dot(R2[0], lS), dot(R2[1], lS)) + gritS * .10 + (vec2(n3, z2.g) - .5) * .16 * rel, w); gAO = mix(gAO, 1., w); gRough = mix(gRough, .74, w); snowW = w;
    }
    // ---- the Breach: split slate · the Infernal Rift: ash over a cooled crust ----
    if (riftW > .003) {
      vec3 sl = mix(vec3(.108, .112, .148), vec3(.210, .195, .265), n2 * .6 + n1 * .4) * grit; sl = mix(sl, mix(vec3(.12, .15, .23), vec3(.205, .182, .265), n3) * grit, smoothstep(.46, .72, n1 * .6 + n4 * .4) * .7);
      col = mix(col, sl * (.34 + .66 * smoothstep(.02, .17, crackD)), riftW * .92); gRough = mix(gRough, .80, riftW);
    }
    if (ashW > .003) {
      vec3 ash = mix(vec3(.105, .090, .086), vec3(.310, .262, .238), smoothstep(.30, .78, n1 * .5 + n2 * .5)) * grit;
      ash = mix(ash, vec3(.050, .044, .046) * grit, smoothstep(.35, .7, n4) * .6); col = mix(col, ash * (.30 + .70 * smoothstep(.02, .20, crackD)), ashW * .92); gRough = mix(gRough, .88, ashW);
    }
    lavaV = ashW > .003 ? smoothstep(.40, .05, crackD + (grain - .5) * .16) * smoothstep(.40, .56, z1.b * .5 + big * .5) : 0.; ember = z2.a * .6 + n4 * .4;
    if (riftW + ashW > .003) veinW = smoothstep(.10, .012, crackD) * smoothstep(.44, .66, z1.b * .5 + big * .5);

    // ---- the two sights of the South Highway: windmill yard, fairy ring ----
    if (abs(gUv.y - 66.) < 16. && abs(gUv.x) < 36.) {
      float dM = length(gUv - vec2(-24., 66.)), pad = smoothstep(8.4, 4.5, dM + (n2 - .5) * 1.4); vec2 pv = vec2(-21.5, 13.5), pq = gUv - vec2(2., 52.);
      float path = smoothstep(2.4, 1.05, length(pq - pv * clamp(dot(pq, pv) / dot(pv, pv), 0., 1.)) + (n3 - .5) * .65), w = gOver(max(pad * .85, path * .9), .5, gH);
      col = mix(col, mix(vec3(.19, .136, .084), vec3(.36, .28, .17), max(n2, path * .8)) * .95, w); col *= .52 + .48 * smoothstep(3.35, 5.85, dM + (n3 - .5) * .55);
      float dF = length(gUv - vec2(26., 71.)); col = mix(col, vec3(.10, .27, .15) * (.7 + .6 * gH), smoothstep(6.6, 3.2, dF + (n2 - .5) * 1.1) * .62);
      float pond = uRingOn * smoothstep(2.9, 1.85, dF + (n3 - .5) * .35); col = mix(col, mix(vec3(.05, .20, .27), vec3(.14, .40, .46), smoothstep(2.5, .4, dF)), pond * .88); gRough = mix(gRough, .30, pond); gS *= 1. - pond;
    }
    // hollows of the land and hollows of the surface sit darker, crests a little lighter
    gAO = mix(1., clamp(gAO, .3, 1.15), max(rel, .35)); col *= (.92 + .16 * big) * (.84 + .16 * vTerrA);
    col = max(col, vec3(.004)) * uGLight;
    ${window.CR_PAINT && CR_PAINT.on ? 'col = mix(col, vec3(dot(col, vec3(.3, .59, .11))) * vec3(.62, .44, .50), ashW * .80);      // volcano: dark plum ash, so the lava is the light' : ''}
    diffuseColor.rgb = col * uAlbedoScale;
  `;

  const NORMAL = `#include <normal_fragment_begin>
    vec3 gNw = normalize(vTerrN); gNw = gNw - vec3(gS.x, 0., gS.y) - (gS3 - gNw * dot(gS3, gNw)); gNw /= max(length(gNw), 1e-4);
    normal = normalize((viewMatrix * vec4(gNw, 0.)).xyz);`;

  const EMISSIVE = `#include <emissivemap_fragment>
    float dSanct = length(gUv - vec2(0., 8.));
    if (dSanct < 8.) totalEmissiveRadiance += vec3(.92, .68, .22) * (smoothstep(.2, 0., abs(dSanct - 7.4)) + smoothstep(.13, 0., abs(dSanct - 4.2))) * .30;
    if (ashW > .003) { float seep = (.55 + .45 * texture2D(uGZ, gUv * .06 + vec2(uTime * .012, -uTime * .007)).b) * ashW; totalEmissiveRadiance += (${window.CR_PAINT && CR_PAINT.on ? 'mix(vec3(2.6, .62, .08), vec3(3.6, 2.0, .50), smoothstep(.45, .95, lavaV * seep))' : 'vec3(2.3, .66, .11)'} * lavaV * lavaV * smoothstep(.24, .07, crackD) * mix(.30, 1., smoothstep(.30, .62, fract(ember))) + vec3(.62, .085, .008) * lavaV) * seep; }
    if (riftW > .003) totalEmissiveRadiance += mix(vec3(.08, .34, .50), vec3(.34, .13, .65), n1) * veinW * veinW * riftW * (.8 + .2 * sin(uTime * .8 + gUv.x * .22 + gUv.y * .17));
    if (snowW > .01 && camD < 24. && uGQ > .5) { vec2 sg = floor(gUv * 34.); float sk = gHash(sg); totalEmissiveRadiance += vec3(.50, .56, .64) * step(.9972, sk) * snowW * smoothstep(24., 6., camD) * pow(max(0., sin(sk * 900. + dot(toCam / camD, vec3(41., 23., 37.)))), 6.); }
    float torch = max(0., 1. - length(gUv - uPlayerPos.xz) * .075); totalEmissiveRadiance += vec3(.05, .034, .014) * torch * torch * .6;
    float dFe = length(gUv - vec2(26., 71.)); if (dFe < 5.8) totalEmissiveRadiance += vec3(.18, .54, .84) * smoothstep(5.8, 1.2, dFe) * (.34 + .14 * sin(uTime * 2.2 + dFe * .9)) * uRingOn * .42;`;

  // Sun and lamps: Lambert everywhere, the glossy lobe only where a surface has one. Sky light: one lookup, the mirror image only on wet ground.
  const LIGHTS = `#include <lights_physical_pars_fragment>
    void gDirect(const in IncidentLight l, const in GeometricContext g, const in PhysicalMaterial m, inout ReflectedLight r) {
      float nl = saturate(dot(g.normal, l.direction)); vec3 e = nl * l.color * PI; r.directDiffuse += e * BRDF_Diffuse_Lambert(m.diffuseColor);
      if (m.specularRoughness < .93 && e.r + e.g + e.b > .01) r.directSpecular += e * BRDF_Specular_GGX(l, g.viewDir, g.normal, m.specularColor, m.specularRoughness);
    }
    #undef RE_Direct
    #define RE_Direct gDirect`;
  const MAPS = `
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
      // open ground sees the whole sky, the low glow of dusk too: take the hemisphere light, which the grass uses as well
      vec3 gE = textureCubeUV(envMap, gNw, 1.).rgb * envMapIntensity;
      #if NUM_HEMI_LIGHTS > 0
        if (crSky.x > .5) gE = getHemisphereLightIrradiance(hemisphereLights[0], geometry) * RECIPROCAL_PI;
      #endif
      iblIrradiance += gE * PI;
      if (gRough < .6) radiance += getLightProbeIndirectRadiance(geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel); else radiance += gE;
    #endif
    irradiance *= gAO; iblIrradiance *= gAO; radiance *= gAO * gAO;`;

  function material(game, U) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    mat.extensions = { derivatives: true }; mat.defines = Object.assign({}, mat.defines, { NO_PERCH: 1 });
    const G = window.CR_GROUND.tex = maps(game);                                   // mmo_rocks.js reads the same stone
    U.uGA = { value: G.A }; U.uGN = { value: G.N }; U.uGZ = { value: G.Z.texture }; U.uGC = { value: G.C.texture };
    U.uGQ = { value: CR_PBR.tier(game) }; U.uGLight = { value: .80 }; U.uHam = { value: new THREE.Vector4(1e5, 1e5, 1, 0) };
    U.uSunDirG = U.uSunDirG || { value: new THREE.Vector3(.5, .6, .6) };
    mat.userData.detailPatched = true; mat.userData.gp = U;                       // mmo_realism.js: its painted relief is not needed
    mat.customProgramCacheKey = () => 'cr-ground-pbr1';
    mat.onBeforeCompile = (sh) => {
      window.injectTerrain(sh, mat); Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTerrW; varying vec3 vTerrN; varying float vTerrA;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vec4 terrSmp = terrSample((modelMatrix * vec4(position, 1.0)).xz); objectNormal = normalize(vec3(terrSmp.g, 1.0, terrSmp.b)); vTerrN = objectNormal; vTerrA = terrSmp.a;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTerrW = terrW.xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + ALBEDO)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .28, 1.);')
        .replace('#include <normal_fragment_begin>', NORMAL)
        .replace('#include <emissivemap_fragment>', EMISSIVE)
        .replace('#include <lights_physical_pars_fragment>', LIGHTS)
        .replace('#include <lights_fragment_maps>', MAPS);
    };
    return mat;
  }

  // ---------------------------------------------------------------------------
  // 3) Upkeep
  // ---------------------------------------------------------------------------
  function tick(g) {
    const U = g.groundMat && g.groundMat.userData.gp; if (!U) return;
    const p = g.player && g.player.pos; U.uGQ.value = CR_PBR.tier(g);
    if (!p || !U.uHamlets) return;
    let b = null, bd = 1e12; for (const h of U.uHamlets.value) { const d = (h.x - p.x) * (h.x - p.x) + (h.y - p.z) * (h.y - p.z); if (d < bd) { bd = d; b = h; } }
    if (b) U.uHam.value.copy(b);
  }
  const upd = GP.updateMMOWorld, frame = GP.renderFrame;
  GP.updateMMOWorld = function () { const r = upd.apply(this, arguments); tick(this); return r; };
  // before a frame: when the ground is about to be seen every photo on hand becomes a layer, else one that is already on the card
  GP.renderFrame = function () {
    const M = this._gpMaps;
    if (M && M.left.length) { const seen = !!(this.groundMesh && this.groundMesh.visible && !(this.inCove && this.inCove())); M.step(seen ? 8 : 1, seen); }
    return frame.apply(this, arguments);
  };
  window.CR_GROUND = { material, ready: (g, U) => !!(g.renderer && g.renderer.capabilities.isWebGL2 && U && U.uRealDirt && U.uRealGround) };
})();
