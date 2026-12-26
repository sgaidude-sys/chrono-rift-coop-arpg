/* =============================================================================
 * mmo_gtao.js — contact shadows (GTAO) and the photographic finish, for the world and the films
 *  CR_POST.on(r)            new finish active on this renderer (follows CR_PBR.on, needs WebGL2)
 *  CR_POST.target(w,h,o,n)  multisampled scene target whose depth can be read afterwards. three r128 already
 *                           copies depth out of the multisampled buffer after every render; giving the target a
 *                           24-bit depth texture only makes that copy readable. No second drawing of the scene.
 *  CR_POST.composer(r,rt)   scene in the multisampled target, every later pass in light, plain targets
 *  CR_POST.ao(r)            ambient occlusion at half size: 2 slices x 5 steps (contact .6 m + soft 2.4 m),
 *                           normals rebuilt from depth, 4x4 noise removed by a slope-aware blur
 *  CR_POST.pass(g)          composer pass: occlusion on indirect light only, single-pixel sparks calmed
 *  CR_POST.Final            exposure -> ACES (once) -> restrained grade -> vignette -> dither, all in one pass
 *  Tier 2 (high) full · tier 1 (medium) 1 slice · tier 0 (low, phones, ?pbr=0) nothing here runs.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined') return;
  const Q = new URLSearchParams(location.search);
  const touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const active = () => window.CR_PBR ? CR_PBR.on : Q.get('pbr') !== '0' && Q.get('fx') !== 'low' && !touch;
  const on = (r) => active() && !!r.capabilities.isWebGL2 && !!(r.getContext().getExtension('EXT_color_buffer_float') || r.getContext().getExtension('EXT_color_buffer_half_float'));
  const quadVert = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const uvVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  // full-screen triangle (cine.html has no composer scripts, so this file brings its own)
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  class Quad { constructor(m) { this.mesh = new THREE.Mesh(tri, m); this.mesh.frustumCulled = false; } set material(m) { this.mesh.material = m; } render(r) { r.render(this.mesh, eye); } }

  // ---- targets ----
  const depthTex = (w, h) => new THREE.DepthTexture(Math.max(1, w | 0), Math.max(1, h | 0), THREE.UnsignedIntType);
  function target(w, h, opts, samples) {
    const t = new THREE.WebGLMultisampleRenderTarget(w, h, opts);
    t.samples = samples;
    t.depthTexture = depthTex(w, h);
    // warm-up code clones this target and shrinks the copy: the copy must not share (and shrink) our depth
    t.clone = function () { const c = THREE.WebGLMultisampleRenderTarget.prototype.clone.call(this); c.depthTexture = depthTex(c.width, c.height); return c; };
    return t;
  }

  let Composer = null;
  function composer(renderer, rt) {
    Composer = Composer || class extends THREE.EffectComposer {
      constructor(r, scene) {
        super(r, scene);
        const plain = () => new THREE.WebGLRenderTarget(scene.width, scene.height, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: scene.texture.type, depthBuffer: false, stencilBuffer: false });
        this.renderTarget2.dispose();
        this.sceneTarget = scene; this.renderTarget2 = plain(); this.spare = plain();
        this.rewind();
      }
      rewind() { this.readBuffer = this.sceneTarget; this.writeBuffer = this.renderTarget2; }
      // the multisampled target is read once and then left alone
      swapBuffers() { const was = this.readBuffer; this.readBuffer = this.writeBuffer; this.writeBuffer = was === this.sceneTarget ? this.spare : was; }
      render(dt) { this.rewind(); super.render(dt); this.rewind(); }
      setSize(w, h) { super.setSize(w, h); if (this.spare) this.spare.setSize(w * this._pixelRatio, h * this._pixelRatio); }
      dispose() { this.sceneTarget.dispose(); this.renderTarget2.dispose(); this.spare.dispose(); }
    };
    return new Composer(renderer, rt);
  }

  // ---- ambient occlusion ----
  const LIN = 'float lin(float d){ return uCam.z * uCam.w / max(uCam.w - d * (uCam.w - uCam.z), 1e-4); }';
  const AO = `
    uniform highp sampler2D tDepth; uniform vec4 uCam; uniform vec2 uFull; uniform vec4 uRad; uniform int uSlices, uSteps;
    ${LIN}
    float zAt(vec2 uv){ return lin(textureLod(tDepth, uv, 0.0).x); }
    vec3 posAt(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uCam.xy * z, -z); }
    float arc(float c, float s, float n, float h){ return (c + 2.0 * h * s - cos(2.0 * h - n)) * 0.25; }
    void main(){
      vec2 px = 1.0 / uFull, cell = floor(gl_FragCoord.xy), uv = (cell * 2.0 + 0.5) * px;
      float d0 = textureLod(tDepth, uv, 0.0).x, z = lin(d0);
      if (d0 >= 1.0 || z > uRad.w) { gl_FragColor = vec4(1.0, min(z, 60000.0), 0.0, 0.0); return; }
      vec2 ex = vec2(2.0 * px.x, 0.0), ey = vec2(0.0, 2.0 * px.y);
      float zl = zAt(uv - ex), zr = zAt(uv + ex), zd = zAt(uv - ey), zu = zAt(uv + ey);
      vec3 P = posAt(uv, z);
      bool sx = abs(zr - z) < abs(z - zl), sy = abs(zu - z) < abs(z - zd);
      vec3 dx = sx ? posAt(uv + ex, zr) - P : P - posAt(uv - ex, zl), dy = sy ? posAt(uv + ey, zu) - P : P - posAt(uv - ey, zd);
      vec2 slope = vec2(sx ? zr - z : z - zl, sy ? zu - z : z - zd);
      vec3 N = cross(dx, dy); float nl = dot(N, N); N = nl > 1e-20 ? N * inversesqrt(nl) : vec3(0.0, 0.0, 1.0);
      P *= 0.9988;                                                       // lift off the surface: no self shadow
      vec3 V = -P * inversesqrt(max(dot(P, P), 1e-8));
      vec2 q = mod(cell, 4.0);
      float turn = (mod(q.x + q.y, 4.0) * 4.0 + q.x + 0.5) / 16.0, start = (mod(q.y - q.x + 4.0, 4.0) + 0.5) / 4.0;
      float vis = 1.0;
      for (int i = 0; i < 2; i++) {
        if (i >= uSlices) break;
        float rad = i == 0 ? uRad.x : uRad.y, a = (turn + 0.5 * float(i)) * 3.14159265;
        vec2 dir = vec2(cos(a), sin(a)), reach = dir * min(vec2(rad * 0.5 / z) / uCam.xy, vec2(0.16 * uFull.y / uFull.x, 0.16));
        vec3 D = vec3(dir, 0.0), O = D - dot(D, V) * V, A = cross(O, V); A *= inversesqrt(max(dot(A, A), 1e-10));
        vec3 pn = N - A * dot(N, A); float pl = sqrt(max(dot(pn, pn), 1e-10));
        float cn = clamp(dot(pn, V) / pl, 0.0, 1.0), n = (dot(O, pn) < 0.0 ? -1.0 : 1.0) * acos(cn), sn = sin(n);
        float lowA = cos(n + 1.5707963), lowB = cos(n - 1.5707963), hA = lowA, hB = lowB;
        for (int j = 0; j < 6; j++) {
          if (j >= uSteps) break;
          float s = (float(j) + start) / float(uSteps); s = s * s + 0.02;
          vec2 o = reach * s; o = sign(o) * max(abs(o), px * abs(dir) * 1.5 * (1.0 + float(j)));
          vec2 ua = uv + o, ub = uv - o;
          vec3 da = posAt(ua, zAt(ua)) - P, db = posAt(ub, zAt(ub)) - P;
          float la = length(da) + 1e-5, lb = length(db) + 1e-5;
          hA = max(hA, mix(lowA, dot(da, V) / la, clamp((rad - la) / (0.65 * rad), 0.0, 1.0)));
          hB = max(hB, mix(lowB, dot(db, V) / lb, clamp((rad - lb) / (0.65 * rad), 0.0, 1.0)));
        }
        float v = pl * (arc(cn, sn, n, -acos(clamp(hB, -1.0, 1.0))) + arc(cn, sn, n, acos(clamp(hA, -1.0, 1.0))));
        v = clamp(v, 0.03, 1.0);
        vis *= i == 0 ? v : mix(1.0, v, uRad.z);
      }
      gl_FragColor = vec4(clamp(vis, 0.0, 1.0), z, slope);
    }`;
  const BLUR = `
    uniform highp sampler2D tAO; uniform float uMax;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(tAO, 0) - 1; vec4 c = texelFetch(tAO, p, 0);
      if (c.y > uMax) { gl_FragColor = c; return; }
      float s = 0.0, w = 0.0, all = 0.0, tol = 1.0 / (0.03 + 0.012 * c.y);
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
        vec4 t = texelFetch(tAO, clamp(p + ivec2(x, y), ivec2(0), hi), 0);
        float k = max(0.0, 1.0 - abs(t.y - c.y - dot(c.zw, vec2(float(x), float(y)))) * tol) + 1e-4;
        s += t.x * k; w += k; all += t.x;
      }
      // few neighbours on the same surface: grass, leaves, hair, a chain. Such depth says little, and it already is shaded: keep it light
      gl_FragColor = vec4(mix(1.0 - (1.0 - all / 16.0) * 0.3, s / w, smoothstep(0.18, 0.55, w / 16.0)), c.yzw);
    }`;

  const mat = (uniforms, fragmentShader, vertexShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: vertexShader || quadVert, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, fog: false });

  // one small worker per renderer; call run() after the scene is drawn into a target with a depth texture
  function ao() {
    const U = { tDepth: { value: null }, uCam: { value: new THREE.Vector4() }, uFull: { value: new THREE.Vector2(1, 1) }, uRad: { value: new THREE.Vector4(.6, 2.4, .75, 62) }, uSlices: { value: 2 }, uSteps: { value: 5 } };
    const B = { tAO: { value: null }, uMax: { value: 62 } };
    const trace = mat(U, AO), blur = mat(B, BLUR), quad = new Quad(trace);
    let a = null, b = null;
    const make = (w, h) => new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false });
    return {
      U, B, materials: [trace, blur],
      run(r, depth, cam, w, h, tier) {
        const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2)), e = cam.projectionMatrix.elements;
        if (!a) { a = make(hw, hh); b = make(hw, hh); } else if (a.width !== hw || a.height !== hh) { a.setSize(hw, hh); b.setSize(hw, hh); }
        U.tDepth.value = depth; U.uFull.value.set(w, h); U.uCam.value.set(1 / e[0], 1 / e[5], cam.near, cam.far);
        U.uSlices.value = tier > 1 ? 2 : 1; U.uSteps.value = tier > 1 ? 5 : 4; B.uMax.value = U.uRad.value.w;
        const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
        quad.material = trace; r.setRenderTarget(a); quad.render(r);
        B.tAO.value = a.texture; quad.material = blur; r.setRenderTarget(b); quad.render(r);
        r.setRenderTarget(old); r.autoClear = ac;
        return b.texture;
      },
      release() { if (a) { a.dispose(); b.dispose(); } a = b = null; },
      dispose() { this.release(); trace.dispose(); blur.dispose(); }
    };
  }

  // reads the half-size result at a full-size pixel, never across an edge
  const READ = `
    uniform highp sampler2D tDepth, tAO; uniform vec4 uCam; uniform float uReach;
    ${LIN}
    float occlusion(ivec2 p, float z){
      ivec2 hi = textureSize(tAO, 0) - 1, b = p >> 1; vec2 f = vec2(p - b * 2) * 0.5; float s = 0.0, w = 0.0;
      for (int i = 0; i < 4; i++) {
        ivec2 o = ivec2(i & 1, i >> 1); vec2 t = texelFetch(tAO, min(b + o, hi), 0).xy;
        float k = ((o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.004) / (0.004 + abs(t.y - z) / z);
        s += t.x * k; w += k;
      }
      return s / w;
    }
    // light bounces on inside a corner: bright surfaces close up less, and keep their own colour
    vec3 bounce(float v, vec3 a){ return max(vec3(v), ((v * (2.0404 * a - 0.3324) + (-4.7951 * a + 0.6417)) * v + (2.7552 * a + 0.6903)) * v); }`;

  function pass(g) {
    const P = new THREE.Pass(), W = ao();
    const U = { tDiffuse: { value: null }, tDepth: { value: null }, tAO: { value: null }, uCam: W.U.uCam, uReach: { value: 62 }, uFog: { value: 0 }, uK: { value: window.CR_PAINT && CR_PAINT.on ? CR_PAINT.finish.w : 1 }, uLit: { value: new THREE.Vector2(.55, 1.5) }, uShow: { value: 0 } };
    const comp = mat(U, `
      uniform highp sampler2D tDiffuse; uniform float uFog, uK, uShow; uniform vec2 uLit;
      ${READ}
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(tDiffuse, p, 0);
        float d = texelFetch(tDepth, p, 0).x, z = lin(d), m = max(c.r, max(c.g, c.b));
        if (!(m >= 0.0 && m < 65000.0)) { c.rgb = vec3(0.0); m = 0.0; }
        if (d < 1.0) {
          if (m > 1.3) {                                                 // a lone glint on thin steel or wet stone: calm it, or it sparkles and blooms
            ivec2 hi = textureSize(tDiffuse, 0) - 1; float n = 0.0;
            for (int i = 0; i < 4; i++) { ivec2 o = i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5); vec3 t = texelFetch(tDiffuse, clamp(p + o, ivec2(0), hi), 0).rgb; n = max(n, min(max(t.r, max(t.g, t.b)), 32.0)); }
            c.rgb *= min(1.0, (n * 1.6 + 0.8) / m);
          }
          if (z < uReach) {
            float v = occlusion(p, z), fd = uFog * z;
            // sunlit, glowing or misty pixels hold little sky light: leave them
            float k = uK * (1.0 - smoothstep(uReach * 0.55, uReach, z)) * exp(-fd * fd) * (1.0 - 0.9 * smoothstep(uLit.x, uLit.y, m));
            vec3 o = mix(vec3(1.0), bounce(v, clamp(c.rgb / max(m, 1e-3) * 0.55, 0.0, 0.6)), k);
            c.rgb = uShow > 1.5 ? o : uShow > 0.5 ? vec3(v) : c.rgb * o;
          }
        }
        gl_FragColor = c;
      }`);
    P.uniforms = U; P.material = comp; P.fsQuad = new Quad(comp); P.worker = W;
    P.warmShafts = () => W.materials;                                    // the loading screen links these with the other passes
    P.dispose = () => { W.dispose(); comp.dispose(); };
    P.render = function (r, write, read) {
      const T = g.composer.sceneTarget, tier = window.CR_PBR ? CR_PBR.tier(g) : 2, fog = g.scene.fog;
      U.tAO.value = W.run(r, T.depthTexture, g.camera, T.width, T.height, Math.max(1, tier));
      U.tDiffuse.value = read.texture; U.tDepth.value = T.depthTexture; U.uFog.value = fog && fog.density || 0; U.uReach.value = W.U.uRad.value.w;
      r.setRenderTarget(this.renderToScreen ? null : write);
      this.fsQuad.render(r);
    };
    return P;
  }

  // ---- bloom source: the light above the threshold only, averaged so one hot pixel cannot flicker ----
  const HIGH = `
    uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; varying vec2 vUv;
    void main(){
      vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0)); vec4 s = vec4(0.0);
      for (int i = 0; i < 4; i++) {
        vec3 c = min(textureLod(tDiffuse, vUv + px * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0), 0.0).rgb, vec3(24.0));
        float l = dot(c, vec3(0.299, 0.587, 0.114)), over = max(l - luminosityThreshold, 0.0);
        float k = over / max(l, 1e-4) * smoothstep(0.0, smoothWidth + 0.35, over);
        s += vec4(c * k, 1.0) / (1.0 + l * 0.35);
      }
      gl_FragColor = vec4(s.rgb / s.a, 1.0);
    }`;
  function bloom(p) {
    const m = p.materialHighPassFilter; m.fragmentShader = HIGH; m.vertexShader = uvVert; m.depthTest = m.depthWrite = false;
    for (const x of [p.compositeMaterial, ...p.separableBlurMaterials]) x.depthTest = x.depthWrite = false;
  }

  // ---- the finish. Works on the picture as the game's art was authored (see REPORT: the canvas gets no sRGB curve) ----
  const Final = {
    uniforms: {
      tDiffuse: { value: null }, uExposure: { value: 1.05 }, uSat: { value: 1 }, uVignette: { value: 0.22 },
      uSharpen: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 1600, 1 / 900) },
      gSat: { value: 1 }, gMid: { value: .1 }, gCon: { value: .12 },     // shared with gradePass, so every zone and the beach keep steering them
      uPaint: { value: window.CR_PAINT && CR_PAINT.on ? CR_PAINT.finish : new THREE.Vector4(1, 1, 0, 1) },   // mmo_paint.js
      uShade: { value: new THREE.Vector3(1, 1, 1) }, uGlow: { value: new THREE.Vector3(1, 1, 1) },   // each region's mood, steered by mmo_paint.js in the game; films stay neutral
      uTone: { value: new THREE.Vector4(.88, .35, .5, .6) }              // toe lift, how much of the zone's saturation is used, of its contrast, of its vignette
    },
    vertexShader: uvVert,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uExposure, uSat, uVignette, uSharpen, gSat, gMid, gCon; uniform vec2 uTexel; uniform vec4 uTone, uPaint; uniform vec3 uShade, uGlow;
      varying vec2 vUv;
      vec3 aces(vec3 c){
        const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        c = I * (c * uExposure / 0.6);
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(O * c, 0.0, 1.0);
      }
      void main(){
        vec3 c = clamp(textureLod(tDiffuse, vUv, 0.0).rgb, vec3(0.0), vec3(24.0));
        if (uSharpen > 0.0) {
          vec3 n = textureLod(tDiffuse, vUv + vec2(uTexel.x, 0.0), 0.0).rgb + textureLod(tDiffuse, vUv - vec2(uTexel.x, 0.0), 0.0).rgb
                 + textureLod(tDiffuse, vUv + vec2(0.0, uTexel.y), 0.0).rgb + textureLod(tDiffuse, vUv - vec2(0.0, uTexel.y), 0.0).rgb;
          vec3 h = c - 0.25 * min(n, vec3(96.0));
          c = max(c + h * uSharpen * 0.6 * (1.0 - 0.8 * clamp(dot(abs(h), vec3(1.0)), 0.0, 1.0)), vec3(0.0));
        }
        vec3 raw = c;
        c = aces(c);
        if (uPaint.z > 0.0) {                                         // the same curve on the strongest channel only: bright colours stay colours instead of fading to white
          float m = max(raw.r, max(raw.g, raw.b)), x = m * uExposure / 0.6, k = clamp((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081) * 1.06, 0.0, 1.0);
          vec3 pure = raw * (k / max(m, 1e-4)); pure = mix(pure, vec3(k), smoothstep(1.6, 7.0, m));
          c = mix(c, pure, 0.78);
        }
        // open the toe; the shoulder stays where ACES put it
        c = mix(pow(max(c, vec3(1e-5)), vec3(uTone.x)), c, smoothstep(0.35, 0.95, c));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), mid = smoothstep(0.05, 0.4, l) * (1.0 - smoothstep(0.6, 0.95, l));
        c = max(mix(vec3(l), c, 1.0 + (gSat * uSat - 1.0 + gMid * mid) * uTone.y), vec3(0.0));
        // a breath of film colour: cool in the shade, warm in the light, none in black or white
        c *= mix(vec3(1.0), vec3(0.972, 0.996, 1.022), 1.0 - smoothstep(0.0, 0.4, l));
        c *= mix(vec3(1.0), vec3(1.012, 1.0, 0.978), smoothstep(0.45, 0.8, l) * (1.0 - smoothstep(0.86, 1.0, l)));
        vec3 s = min(c, vec3(1.0)); c = mix(c, s * s * (3.0 - 2.0 * s), gCon * uTone.z * (1.0 - smoothstep(0.55, 0.9, l)));
        if (uPaint.z > 0.0) {                                         // painted: lifted middle, clean colour, blue-violet shade
          c = pow(max(c, vec3(1e-5)), vec3(uPaint.x)); float q = dot(c, vec3(0.2126, 0.7152, 0.0722)), hi = max(c.r, max(c.g, c.b)), sp = (hi - min(c.r, min(c.g, c.b))) / max(hi, 1e-4);
          c = max(mix(vec3(q), c, 1.0 + (uPaint.y - 1.0) * (1.25 - 0.75 * sp)), vec3(0.0));
          c += vec3(0.008, 0.008, 0.030) * (1.0 - smoothstep(0.0, 0.35, q)) * uPaint.z;
          c *= mix(uShade, mix(uGlow, vec3(1.0), max(smoothstep(0.0, 0.16, c.b - c.r), smoothstep(0.66, 0.90, q))), smoothstep(0.16, 0.66, q));   // blue sky and water keep their blue, clouds their white
        }
        vec2 d = vUv - 0.5; c *= 1.0 - uVignette * uTone.w * (uPaint.z > 0.0 ? 0.5 : 1.0) * smoothstep(0.3, 0.9, dot(d, d) * 2.2);
        // half a step of still noise: the sky fades without bands
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(clamp(c + (n - 0.5) / 255.0, 0.0, 1.0), 1.0);
      }`
  };

  window.CR_POST = { on, target, composer, ao, pass, bloom, Final, READ, mat, quadVert };
})();
