/* =============================================================================
 * mmo_prints.js — the hero's footprints in snow, sand and the earth of the roads
 *  One draw for all of them, no files, nothing sent to other players.
 *  put     a print is laid where the foot bone lands, the moment mmo_world.js already uses for the step sound; two more
 *          fill the 3 m she covers between two footfalls at a run. Both feet when she lands a jump or comes to rest
 *  where   the vertex shader reads the maps the ground is drawn from: paving, turf and bare rock keep nothing
 *  how     light alone: the picture behind is multiplied, so snow stays snow at any hour, in shade or sun
 *  Fades after half a minute. Phones and ?pbr=0: nothing. Test: ?prints=0
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || new URLSearchParams(location.search).get('prints') === '0') return;
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
  const GP = ChronoRiftCoOpGame.prototype, N = 320, LIFE = 34, S = window.CR_PRINTS = { laid: 0, ms: 0 };
  const VERT = `
    #include <common>
    __TERRAIN__
    uniform float uGroundStep, uNow, uWorldHalf; uniform sampler2D uCtrlA, uCtrlB, uGZ; uniform vec4 uHam; attribute vec4 pA, pB; varying vec2 vP; varying vec4 vK; varying vec2 vDir; varying float vD, vRun;
    float groundH(vec2 xz) {
      if (uTerrAltOn > 0.5) return terrainHeightAt(xz);
      if (uTerrOn < 0.5) return 0.0;
      vec2 g = xz / uGroundStep, c0 = floor(g), f = g - c0, p0 = c0 * uGroundStep;
      float a = terrSample(p0).r, b = terrSample(p0 + vec2(uGroundStep, 0.0)).r, c = terrSample(p0 + vec2(0.0, uGroundStep)).r, d = terrSample(p0 + vec2(uGroundStep)).r;
      return f.x + f.y <= 1.0 ? a + f.x * (b - a) + f.y * (c - a) : d + (1.0 - f.x) * (c - d) + (1.0 - f.y) * (b - d);
    }
    // what the ground here is made of, read off the same maps the ground itself is drawn from: x how much gives way, y snow
    vec2 soil(vec2 p, float h) {
      if (uTerrAltOn > 0.5) return vec2(1.0, 0.0);
      vec2 u = p / (2.0 * uWorldHalf) + 0.5; vec4 a = texture2D(uCtrlA, u), b = texture2D(uCtrlB, u); b /= b.r + b.g + b.b + b.a + 0.0001; vec3 t = a.rgb * 1.6;
      float snow = smoothstep(1.02, 1.12, t.b) * smoothstep(0.88, 0.97, t.g), road = smoothstep(0.30, 0.55, a.a), beach = smoothstep(-1.15, -1.45, h);
      float n4 = texture2D(uGZ, mat2(.8, -.6, .6, .8) * p * .0437 + .37).g, zb = texture2D(uGZ, p * .0053).b;
      float flat_ = smoothstep(0.44, 0.60, a.a) * smoothstep(0.42, 0.56, n4 * .55 + zb * .45) * (1.0 - snow * .8);              // old paving in the road
      flat_ = max(flat_, 1.0 - smoothstep(uHam.z - 1.0, uHam.z + 2.2, length(p - uHam.xy)));
      float land = max(snow, b.a);                                                       // open sand; turf and bare rock keep nothing
      return vec2(max(mix(land, 0.62, road) * (1.0 - flat_), beach), snow * (1.0 - beach) * (1.0 - road * .2));
    }
    void main() {
      float age = uNow - pB.x, on = 1.0 - smoothstep(${(LIFE * .55).toFixed(1)}, ${LIFE.toFixed(1)}, age);
      vP = vec2(position.x * 0.20, position.z > 0.0 ? position.z * 0.28 : position.z * mix(0.28, 0.80, pB.z)); vDir = pA.zw; vRun = pB.z; vK = vec4(pB.y, 0.0, pB.w, on);
      vec2 w = pA.xy + (vec2(pA.w, -pA.z) * vP.x + pA.zw * vP.y) * 1.5;
      float gy = groundH(pA.xy); vec2 so = soil(pA.xy, gy); vK.y = 1.0 - so.y; vK.z *= so.x * mix(0.040, 0.050, so.y); vK.w *= smoothstep(0.15, 0.5, so.x); on = vK.w;
      vec4 mv = viewMatrix * vec4(w.x, groundH(w) + 0.03, w.y, 1.0); vD = -mv.z; mv.xyz += normalize(-mv.xyz) * 0.05;
      gl_Position = on > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
    }`;
  const FRAG = `
    uniform vec3 uSun; varying vec2 vP; varying vec4 vK; varying vec2 vDir; varying float vD, vRun;
    float hsh(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y) * 7.0); }
    float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + 1.0), f.x), f.y); }
    float el(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
    // height of the ground here, in metres; g: inside the print 0..1
    float H(vec2 p, float soft, out float g) {
      p.x *= vK.x; p.x += 0.10 * max(p.y, 0.0) * p.y * 4.0;                                  // left / right: the toes turn in a little
      float r = (ns(p * 46.0 + vK.x * 9.0 + vDir * 31.0) - 0.5) * soft * 0.9;
      float sole = el(p - vec2(0.004, 0.062), vec2(0.056, 0.104)), heel = el(p - vec2(-0.002, -0.106), vec2(0.040, 0.044)), arch = el(p - vec2(-0.004, -0.035), vec2(0.026, 0.060)) + 0.010;
      float d = min(min(sole, heel), arch) + r, q0 = clamp((-p.y - 0.10) / 0.62, 0.0, 1.0);
      // a running foot drags in and out: a shallow furrow behind the heel that wanders, narrows and fills up
      float fx = p.x + 0.018 * sin(p.y * 9.0 + vDir.x * 40.0), fur = abs(fx) - mix(0.034, 0.012, q0) + (ns(p * vec2(38.0, 16.0) + vDir * 17.0) - 0.5) * soft * 1.5;
      float fg = vRun * (1.0 - smoothstep(-soft, soft * 0.7, fur)) * smoothstep(0.02, 0.12, q0) * (1.0 - smoothstep(0.55, 1.0, q0)), fr = vRun * exp(-pow((fur - soft * 1.3) / (soft * 1.3), 2.0)) * smoothstep(0.02, 0.15, q0) * (1.0 - smoothstep(0.5, 1.0, q0)); g = 1.0 - smoothstep(-soft, soft * 0.6, d);
      float q = (d - soft * 1.5) / (soft * 1.5), rim = exp(-q * q) * (0.6 + 0.8 * ns(p * 30.0 + 5.0)) * (0.7 + 0.9 * smoothstep(0.02, -0.16, p.y));   // pushed up, most of it behind the heel
      g = max(g, fg * 0.55); return -g * vK.z + max(rim, fr * 0.8) * vK.z * 0.42;
    }
    void main() {
      float soft = mix(0.017, 0.021, vK.y), g, g1, e = 0.006;
      float h = H(vP, soft, g), hx = H(vP + vec2(e, 0.0), soft, g1), hy = H(vP + vec2(0.0, e), soft, g1);
      vec2 s = vec2(hx - h, hy - h) / e, w = vec2(vDir.y, -vDir.x) * s.x + vDir * s.y;
      vec3 n = normalize(vec3(-w.x, 1.0, -w.y)), L = normalize(uSun); float up = max(L.y, 0.0), sun = smoothstep(0.02, 0.25, up);
      float rel = max(dot(n, L), 0.0) / max(up, 0.22), low = 1.0 - smoothstep(0.20, 0.62, up);
      rel = clamp(mix(rel, 1.0 + (rel - 1.0) * 0.42, low), 0.18, 1.75);                          // a low sun rakes across the ground: keep it sand, not clay
      vec3 c = vec3(mix(0.85 + 0.15 * n.y, 0.40 + 0.60 * rel, 0.35 + 0.65 * sun)) * (1.0 - mix(0.30, 0.42, vK.y) * (1.0 - 0.35 * low) * g);
      c *= mix(vec3(1.0), mix(vec3(0.70, 0.86, 1.10), vec3(0.86, 0.79, 0.72), vK.y), g);
      float a = vK.w * (1.0 - smoothstep(0.15, 0.20, abs(vP.x))) * (1.0 - smoothstep(0.22, 0.28, vP.y)) * smoothstep(-mix(0.28, 0.80, vRun), -mix(0.22, 0.66, vRun), vP.y) * (1.0 - smoothstep(26.0, 44.0, vD));
      gl_FragColor = vec4(clamp(mix(vec3(1.0), c, a) * 0.5, 0.0, 1.0), 1.0);
    }`;
  function build(g) {
    const U = g.groundUniforms; if (!U || !U.uGZ || !U.uCtrlA) return null;                     // the plain ground has no such maps
    const P = new THREE.PlaneGeometry(2, 2, 2, 2); P.rotateX(-Math.PI / 2); const G = new THREE.InstancedBufferGeometry(); G.index = P.index; G.setAttribute('position', P.attributes.position);
    const at = (n, v) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(v), 4); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, a); return a; };
    const A = at('pA', 0), B = at('pB', -1e4); G.instanceCount = 1;                                // one hidden print, so the shader is ready with the world
    const M = new THREE.ShaderMaterial({ uniforms: Object.assign({}, window.TERRAIN_UNIFORMS || {}, { uCtrlA: U.uCtrlA, uCtrlB: U.uCtrlB, uWorldHalf: U.uWorldHalf, uGZ: U.uGZ, uHam: U.uHam }, { uGroundStep: { value: g._groundStep || 1100 / 300 }, uNow: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) } }),
      vertexShader: VERT.replace('__TERRAIN__', window.TERRAIN_GLSL), fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    M.userData.noTerrain = true;
    const m = new THREE.Mesh(G, M); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = -1; m.name = 'hero_prints'; g.scene.add(m);
    return { m, G, M, A, B, head: 0, t: 0, air: 0, still: 0, last: { x: 1e6, z: 0, t: -9, side: 1, run: false } };
  }
  const wet = (g, x, z) => !(g.inCove && g.inCove()) && (Math.abs(x) < 23 && z > -9 && z < 30 || g.terrainVisualHeight && g.terrainVisualHeight(x, z) < (g.waterLevel ?? -2) + .04 || g._duelNow && g._duelNow.D && g._duelNow.D.lake);
  const onGiant = () => { const q = window.TERRAIN_UNIFORMS.uPerch; return !!q && q.value.w > 0; };       // mmo_thornback.js: she stands on its back
  const a3 = new THREE.Vector3(), t3 = new THREE.Vector3();
  function put(g, X, x, z, dx, dz, side, run, force) {
    if (wet(g, x, z)) return;
    const j = X.head * 4; X.A.array.set([x, z, dx, dz], j); X.B.array.set([X.t, side, run, force], j); X.A.needsUpdate = X.B.needsUpdate = true;
    X.head = (X.head + 1) % N; X.G.instanceCount = Math.max(X.G.instanceCount, X.head || N); S.laid++;
  }
  function lay(g, X, f, i, force, run) {
    f.bone.getWorldPosition(a3); if (f.leg && f.leg.toe) f.leg.toe.getWorldPosition(t3); else t3.copy(a3);
    let dx = t3.x - a3.x, dz = t3.z - a3.z, l = Math.hypot(dx, dz); const yaw = g.player.yaw || 0; if (l < .03) { dx = Math.sin(yaw); dz = Math.cos(yaw); l = 1; } dx /= l; dz /= l;
    const x = a3.x + dx * .07, z = a3.z + dz * .07, side = i ? -1 : 1, q = X.last, ex = x - q.x, ez = z - q.z, d = Math.hypot(ex, ez);
    // she covers about 3 m between two footfalls, more than any real stride: two more prints fill the gap, left and right in turn
    if (run && q.run && q.side === -side && X.t - q.t < .8 && d > 1.7 && d < 5) for (let k = 1; k < 3; k++) {
      const c = k === 1 ? side : -side, o = (k === 1 ? 2 : 1) / 3 * -q.side * .10 + (k === 1 ? 1 : 2) / 3 * -side * .10 + c * .10, u = k / 3 + (Math.random() - .5) * .05;
      put(g, X, q.x + ex * u + ez / d * o, q.z + ez * u - ex / d * o, ex / d, ez / d, c, 1, .9 + Math.random() * .2);
    }
    put(g, X, x, z, dx, dz, side, run || 0, force); X.last = { x, z, t: X.t, side, run: !!run };
  }
  const init = GP.initMMOWorld; GP.initMMOWorld = function () { const r = init.apply(this, arguments); try { if (!this._prints && this.scene && window.TERRAIN_GLSL) this._prints = build(this); } catch (e) { console.warn('[Prints]', e); } return r; };
  const steps = GP.updatePlayerFootsteps;
  GP.updatePlayerFootsteps = function (dt) {
    const r = steps.apply(this, arguments), X = this._prints, p = this.player, F = this._feet; if (!X) return r;
    const t0 = performance.now(); X.t += dt || 0; X.m.visible = true;                      // (the beach hides the rest of the world, and this with it)
    X.M.uniforms.uNow.value = X.t; const L = this.sunLight; if (L) X.M.uniforms.uSun.value.copy(L.position).sub(L.target.position);
    if (F && F.list.length === 2 && p && p.meshRoot && p.meshRoot.visible && !p._swim && !p._mount && !p.dead && !onGiant()) {
      const land = p.grounded && X.air > .22, go = p.vel && p.vel.x * p.vel.x + p.vel.z * p.vel.z > 1; X.air = p.grounded ? 0 : X.air + dt;
      if (land) F.list.forEach((f, i) => lay(this, X, f, i, 1.45));
      else if (p.grounded) {
        F.list.forEach((f, i) => { if (f.cool === .16) lay(this, X, f, i, 1, 1); });
        X.still = go ? 0 : X.still + dt;                                                          // she stops: both feet come to rest
        if (X.still > .3 && X.still - dt <= .3 && p.pos && Math.hypot(p.pos.x - X.last.x, p.pos.z - X.last.z) > .12) F.list.forEach((f, i) => lay(this, X, f, i, 1.1));
      }
    }
    S.ms += (performance.now() - t0 - S.ms) * .05; return r;
  };
})();
