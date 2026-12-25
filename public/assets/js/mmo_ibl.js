/* =============================================================================
 * mmo_ibl.js — living sky light (replaces the first CR_PBR.ibl)
 *  scene.environment is baked from the game's own sky: its horizon, zenith and haze colours, the glow on
 *  the side of the sun or moon, the rift, and light thrown back by this region's ground. No sun disc:
 *  the directional light already draws that highlight.
 *  - Always current, never a hitch: one cube face or one blur step per frame into a spare target (26 frames),
 *    then the two targets trade their GPU textures. The THREE.Texture object never changes, so no material
 *    ever notices, nothing recompiles, and the beach can save and restore scene.environment as before.
 *  - The bake is scaled so that its light from above and below equals the hemisphere light. Standard
 *    materials then take the sky and skip the hemisphere light (no double ambient), while toon ground, rocks
 *    and grass, which only know the hemisphere light, stay matched. crSky.yzw follows the hemisphere light
 *    between bakes, so dusk, flashes, World Tiers and the Rift Depths come through every frame.
 *  - K.light: balance of sun, sky and ground bounce over the day, called at the end of applyDayNight.
 *  Test: ?ibl=0 keeps the plain first sky.
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (!K || !K.on || new URLSearchParams(location.search).get('ibl') === '0') return;
  const SC = THREE.ShaderChunk, GP = ChronoRiftCoOpGame.prototype;

  // ---- shader side: one shared vec4, zero (= three's own behaviour) outside the game scene ----
  const S = K.skyU = new Float32Array(4);
  const HEMI = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometry );';
  const swap = (chunk, from, to) => { const s = SC[chunk], n = s.split(from).join(to); if (n === s) console.warn('[pbr] sky light: ' + chunk); SC[chunk] = n; };
  const ON = '#if defined( STANDARD ) && defined( USE_ENVMAP )\n';
  swap('lights_fragment_begin', HEMI, ON + HEMI.replace(' );', ' ) * ( 1.0 - crSky.x );') + '\n#else\n' + HEMI + '\n#endif');
  swap('envmap_physical_pars_fragment', 'vec3 getLightProbeIndirectIrradiance(', 'uniform vec4 crSky;\nvec3 getLightProbeIndirectIrradiance(');
  swap('envmap_physical_pars_fragment', 'envMapColor.rgb * envMapIntensity', 'envMapColor.rgb * mix( vec3( 1.0 ), crSky.yzw, crSky.x ) * envMapIntensity');
  for (const k of ['standard', 'physical']) THREE.ShaderLib[k].uniforms.crSky = { value: S };

  // ---- the sky, without its sun disc ----
  const c3 = () => ({ value: new THREE.Color() }), v3 = () => ({ value: new THREE.Vector3() });
  const U = { H: c3(), Z: c3(), F: c3(), C: c3(), G: c3(), gain: v3(), sun: v3(), moon: v3(), rift: v3(), k: { value: new THREE.Vector4() } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: U,
    vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
    uniform vec3 H, Z, F, C, G, gain, sun, moon, rift; uniform vec4 k; varying vec3 w;   // k: night, sun up, rift size, -
    float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec3 d = normalize(w); float y = d.y, h = max(y, 0.), band = exp(-abs(y) * 11.);
      vec3 c = mix(H, Z, 1. - pow(1. - h, 3.15));
      c = mix(mix(c, H * 1.1, band * .5), F, .34 * band);
      float sd = max(dot(d, sun), 0.), tw = (1. - smoothstep(0., .34, abs(sun.y))), s4 = sd * sd * sd * sd;
      c += vec3(.85, .235, .075) * tw * exp(-abs(y) * 5.5) * (.07 + .82 * sd * sd);
      c += mix(vec3(1., .94, .82), vec3(1., .52, .21), tw) * s4 * s4 * s4 * .24 * k.y + vec3(1., .84, .6) * band * sd * sd * sd * .4 * k.y;
      float md = max(dot(d, moon), 0.); md *= md; md *= md;
      c += vec3(.55, .68, 1.) * md * md * .09 * k.x;
      vec2 q = d.xz / (h + .3) * 1.7; float cl = smoothstep(.42, .72, n2(q) * .62 + n2(q * 2.3 + 7.) * .38) * smoothstep(.02, .25, y);
      c = mix(c, C * .92, cl * .42);
      float r = max(dot(d, rift), 0.); c += vec3(.34, .16, .42) * pow(r, 22.) * .20 * k.z;
      c = mix(c * gain, G, smoothstep(.03, -.10, y));
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      #include <encodings_fragment>
    }` });
  const box = new THREE.Scene(), cam = new THREE.PerspectiveCamera(90, 1, .1, 50); box.autoUpdate = false;
  { const m = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), mat); m.frustumCulled = false; box.add(m); }
  const UP = [[0, 1, 0], [0, 0, -1], [0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 1, 0]], AT = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];

  // ---- three's own blur, one half step at a time ----
  const SZ = 256, X = [.125, .215, .35, .446, .526, .582], SIG = [1 / 256, 1 / 128, 1 / 64, 1 / 32, 1 / 16].concat(X.slice(0)), P = (1 + Math.sqrt(5)) / 2, q = 1 / P;
  const AX = [[1, 1, 1], [-1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, P, q], [0, P, -q], [q, 0, P], [-q, 0, P], [P, q, 0], [-P, q, 0]].map((a) => new THREE.Vector3().fromArray(a));
  const STEPS = 6 + 2 * (SIG.length - 1);
  let pm = null, A = null, B = null, step = -1, rest = 0;
  const target = () => {
    const t = new THREE.WebGLRenderTarget(3 * SZ, 3 * SZ, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, encoding: THREE.sRGBEncoding, depthBuffer: false, stencilBuffer: false });
    t.texture.mapping = THREE.CubeUVReflectionMapping; t.texture.name = 'PMREM.cubeUv'; t.scissorTest = true; return t;
  };
  function slice(r) {
    const old = r.getRenderTarget(), clear = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.toneMapping = THREE.NoToneMapping;
    const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    try {
      if (step < 6) {
        const f = step; cam.up.fromArray(UP[f]); cam.lookAt(AT[f][0], AT[f][1], AT[f][2]); cam.updateMatrixWorld();
        B.viewport.set(f % 3 * SZ, f > 2 ? SZ : 0, SZ, SZ); B.scissor.copy(B.viewport); r.setRenderTarget(B); r.render(box, cam);
      } else {
        const n = step - 6, i = (n >> 1) + 1, a = SIG[i], b = SIG[i - 1], sg = Math.sqrt(a * a - b * b), ax = AX[(i - 1) % AX.length], pp = pm._pingPongRenderTarget;
        if (n & 1) pm._halfBlur(pp, B, i, i, sg, 'longitudinal', ax); else pm._halfBlur(B, pp, i - 1, i, sg, 'latitudinal', ax);
      }
    } finally { r.setRenderTarget(old); r.autoClear = clear; r.toneMapping = tm; r.shadowMap.autoUpdate = shadows; }
    if (++step < STEPS) return;
    step = -1; rest = 0; bake.set(want);
    const x = r.properties.get(A), y = r.properties.get(B), u = r.properties.get(A.texture), v = r.properties.get(B.texture); let t;
    t = x.__webglFramebuffer; x.__webglFramebuffer = y.__webglFramebuffer; y.__webglFramebuffer = t;
    t = u.__webglTexture; u.__webglTexture = v.__webglTexture; v.__webglTexture = t;
  }

  // ---- what the sky gives a surface facing up, so the bake can be scaled to the hemisphere light ----
  const DIR = []; for (let i = 0; i < 28; i++) { const y = Math.sqrt((i + .5) / 28), a = i * 2.39996, s = Math.sqrt(1 - y * y); DIR.push(s * Math.cos(a), y, s * Math.sin(a)); }   // cosine-weighted
  const E = [0, 0, 0], want = new Float32Array(6), bake = new Float32Array(6), seen = new Float32Array(18), now = new Float32Array(18);
  const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  function above(H, Z, F, C, sun, up) {
    E[0] = E[1] = E[2] = 0; const tw = 1 - sm(0, .34, Math.abs(sun.y)), n = DIR.length / 3;
    for (let i = 0; i < DIR.length; i += 3) {
      const y = DIR[i + 1], g = 1 - Math.pow(1 - y, 3.15), b = Math.exp(-y * 11), sd = Math.max(0, DIR[i] * sun.x + y * sun.y + DIR[i + 2] * sun.z), t = tw * Math.exp(-y * 5.5) * (.07 + .82 * sd * sd), u = Math.pow(sd, 12) * .24 * up, cl = .42 * .4 * sm(.02, .25, y);
      const add = (h, z, f, c, s, o) => { let v = h + (z - h) * g; v += (h * 1.1 - v) * b * .5; v += (f - v) * .34 * b; v += s * t + o * u; return (v + (c * .92 - v) * cl) / n; };
      E[0] += add(H.r, Z.r, F.r, C.r, .85, 1); E[1] += add(H.g, Z.g, F.g, C.g, .235, .94 - .42 * tw); E[2] += add(H.b, Z.b, F.b, C.b, .075, .82 - .61 * tw);
    }
    return E;
  }
  const look = (g) => {                                                      // copy the live sky into the bake
    const s = g.skyUniforms, h = g.hemiLight, I = h.intensity;
    U.H.value.copy(s.uHorizonColor.value); U.Z.value.copy(s.uZenithColor.value); U.F.value.copy(s.uFogColor.value); U.C.value.copy(s.uNebulaColor.value);
    U.sun.value.copy(s.uSunDir.value); U.moon.value.copy(s.uMoonDir.value); U.rift.value.copy(s.uRiftDir.value);
    const up = sm(-.08, .03, s.uSunDir.value.y); U.k.value.set(s.uNight.value, up, s.uRiftScale.value, 0);
    want[0] = h.color.r * I; want[1] = h.color.g * I; want[2] = h.color.b * I; want[3] = h.groundColor.r * I; want[4] = h.groundColor.g * I; want[5] = h.groundColor.b * I;
    U.G.value.setRGB(want[3], want[4], want[5]);
    const e = above(U.H.value, U.Z.value, U.F.value, U.C.value, U.sun.value, up);
    U.gain.value.set(Math.min(4, want[0] / Math.max(.004, e[0])), Math.min(4, want[1] / Math.max(.004, e[1])), Math.min(4, want[2] / Math.max(.004, e[2])));
  };
  const probe = (g) => {                                                     // how far the sky has moved since the last bake
    const s = g.skyUniforms, h = g.hemiLight; let i = 0, d = 0;
    for (const c of [s.uHorizonColor.value, s.uZenithColor.value, s.uFogColor.value, h.color, h.groundColor]) { now[i++] = c.r; now[i++] = c.g; now[i++] = c.b; }
    const v = s.uSunDir.value; now[i++] = v.x; now[i++] = v.y; now[i++] = v.z;
    for (i = 0; i < 18; i++) d = Math.max(d, Math.abs(now[i] - seen[i]));
    return d;
  };

  // ---- the balance of the day: sun against sky, and light thrown back by this region's ground ----
  const ALB = { ashenvale_bastion: [.20, .17, .13], meadows: [.12, .15, .06], whisperwood: [.07, .10, .055], catacombs: [.15, .16, .14], badlands: [.32, .18, .10], frostpeak: [.60, .64, .70], breach: [.17, .15, .25], infernal: [.13, .075, .06], citadel: [.25, .22, .25] };
  const alb = [.12, .15, .06], lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
  K.light = (g, sun, moon, day, night, golden, sunUp, dt) => {
    const s = g.sunLight, h = g.hemiLight, u = g.skyUniforms, a = ALB[g.currentZone] || ALB.meadows, k = dt ? 1 - Math.exp(-dt * 1.8) : 1;
    s.intensity *= 1 + .14 * day * (1 - golden) + .10 * night;
    // a third of the sky fill's hue comes from the sky that is really up there; the strength is set below
    const e = above(u.uHorizonColor.value, u.uZenithColor.value, u.uFogColor.value, u.uNebulaColor.value, u.uSunDir.value, sm(-.08, .03, sun.y)), m = .34 * lum(h.color.r, h.color.g, h.color.b) / Math.max(.004, lum(e[0], e[1], e[2]));
    h.color.setRGB(h.color.r * .66 + e[0] * m, h.color.g * .66 + e[1] * m, h.color.b * .66 + e[2] * m);
    h.intensity *= (1 - .15 * day * (1 - .4 * golden)) * (1 + .38 * (1 - day) * (1 - night));      // dusk keeps enough sky glow to play in
    // ground bounce: albedo times the light that lands on it (part of it lies in shade)
    const c = h.groundColor, y = .40 * Math.max(0, (sunUp ? sun.y : moon.y)) * s.intensity / Math.max(.01, h.intensity);
    for (let i = 0; i < 3; i++) alb[i] += (a[i] - alb[i]) * k;
    c.setRGB(c.r * .35 + .65 * alb[0] * (s.color.r * y + h.color.r), c.g * .35 + .65 * alb[1] * (s.color.g * y + h.color.g), c.b * .35 + .65 * alb[2] * (s.color.b * y + h.color.b));
  };

  K.ibl = (g) => {
    if (K.env || !g.renderer || !g.scene || !g.skyUniforms || !g.skyUniforms.uSunDir || !g.hemiLight) return;
    const r = g.renderer; pm = new THREE.PMREMGenerator(r); if (typeof pm._halfBlur !== 'function') return;
    A = target(); B = target(); pm._pingPongRenderTarget = target();
    try { g.applyDayNight && g.applyDayNight(0); } catch (e) { /* the first frame does it */ }
    look(g); probe(g); seen.set(now);
    for (let k = 0; k < 2; k++) { step = 0; while (step >= 0) slice(r); }    // both targets exist and hold a sky
    K.env = A.texture;
    if (!g.scene.environment) g.scene.environment = K.env;
    const s = g.scene, b = s.onBeforeRender, a = s.onAfterRender;
    s.onBeforeRender = (...x) => { b.apply(s, x); follow(g); };
    s.onAfterRender = (...x) => { a.apply(s, x); S[0] = 0; };
  };
  function follow(g) {
    if (g.scene.environment !== K.env) { S[0] = 0; return; }                 // the beach brings its own sky and lights
    const h = g.hemiLight, c = h.color, d = h.groundColor, I = h.intensity;
    const f = (u, l, i) => Math.min(4, (.8 * u * I + .2 * l * I) / Math.max(.004, .8 * bake[i] + .2 * bake[i + 3]));
    S[0] = 1; S[1] = f(c.r, d.r, 0); S[2] = f(c.g, d.g, 1); S[3] = f(c.b, d.b, 2);
  }
  const draw = GP.renderFrame;
  GP.renderFrame = function () {
    if (K.env && this.scene.environment === K.env && this.skyUniforms) {
      try {
        if (step < 0 && ++rest > 40) { const d = probe(this); if (d > .004) { seen.set(now); look(this); step = 0; K.fast = d > .08; } else rest = 20; }
        if (step >= 0) { slice(this.renderer); if (K.fast && step >= 0) slice(this.renderer); }
      } catch (e) { K.env = null; console.warn('[pbr] sky light', e); }
    }
    return draw.apply(this, arguments);
  };
})();
