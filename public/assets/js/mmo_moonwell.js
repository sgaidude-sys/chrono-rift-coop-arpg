/* =============================================================================
 * Chrono-Rift — the Moonwell and Whisperwood's standing stones
 *
 * Moonwell Glade (Episode II) is a real place now: a basin of worn, mossy blocks round dark water, a rock
 * in the middle of it, and the broken starter sword driven into that rock. The two explore sites are ringed
 * with carved standing stones instead of the sandstone pillars other zones use.
 * Models: tools/moonwell.py (no textures; the scanned cliff rock is projected onto them here).
 * mmo_whisperwood.js drives the story beat through CR_MOONWELL: glint(on), read(), quiet().
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype, V = (x, y, z) => new THREE.Vector3(x, y, z), ZONE = 'whisperwood';
  const LEVEL = .36, SWORD = 1.55;
  const S = { t: 0, tick: 0, want: 1, glint: 1, script: 0, ring: 9, built: [], parts: null, loading: false };
  const U = { uTime: { value: 0 }, uGlint: { value: 1 }, uScript: { value: 0 }, uRing: { value: 9 }, uSky: { value: new THREE.Color(0x9fb4c8) } };
  const own = (m, k) => { m.userData.noTerrain = true; m.customProgramCacheKey = () => 'moonwell-' + k; return m; };

  const VARY = 'varying vec3 vWp; varying vec3 vWn; varying vec3 vCo; varying vec3 vLp;';
  function lit(k, frag, rough, metal, extra) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, extra || {});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCo;\n' + VARY)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal); vCo = aCo; vLp = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRock, uMoss; uniform float uTime, uScript, uMossOn, uWater; uniform vec2 uAt;\n' + VARY + frag.head)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + frag.color)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (frag.rough || ''))
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (frag.metal || ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (frag.normal || ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (frag.glow || ''));
    };
    return own(m, k);
  }
  const NOISE = `
    float mh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float mn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y), mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }
    vec3 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 a = pow(abs(n), vec3(4.)); a /= a.x + a.y + a.z; return pow(texture2D(t, p.zy * s).rgb * a.x + texture2D(t, p.xz * s + .4).rgb * a.y + texture2D(t, p.xy * s + .7).rgb * a.z, vec3(2.2)); }`;
  const STONE = {
    head: NOISE + 'float gMoss, gWet, gRl;',
    color: `
      vec3 rk = tri(uRock, vWp, vWn, .30), rf = tri(uRock, vWp + 3., vWn, 1.15); float g0 = dot(rk, vec3(.3,.59,.11)), g1 = dot(rf, vec3(.3,.59,.11));
      gRl = .12 + (g0 * .65 + g1 * .6) * .56;
      vec3 st = mix(vec3(gRl), rk * .6 + rf * .5, .22) * vec3(.90, .98, .97) * .84;                       // grey-green, not the cliffs' brown
      st *= .78 + .5 * mn(vWp * .9); st = mix(st, vec3(.40,.42,.33) * (.5 + g1), smoothstep(.62, .8, mn(vWp * 3.1 + 7.)) * .28);   // lichen
      st *= mix(.34, 1.1, vCo.r);
      gMoss = smoothstep(.22, .62, vCo.g + (mn(vWp * 7.) - .5) * .5 + (g1 - .25) * .5);
      vec3 ms = mix(vec3(.035,.062,.014), vec3(.115,.165,.036), mn(vWp * 5.3) * .7 + mn(vWp * 23.) * .5) * (.65 + .5 * vCo.r);
      if (uMossOn > .5) ms *= .55 + 1.9 * dot(tri(uMoss, vWp, vWn, .8), vec3(.33));
      diffuseColor.rgb = mix(st, ms, gMoss * .92);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018,.02,.018), vCo.b * .72);                           // the carving
      gWet = smoothstep(uWater + .2, uWater + .02, vWp.y + (mn(vWp * 4.) - .5) * .12) * smoothstep(4.25, 3.9, length(vWp.xz - uAt)); diffuseColor.rgb *= mix(1., .42, gWet);`,
    rough: 'roughnessFactor = mix(mix(.86, .97, gMoss), .24, gWet);',
    normal: `{ vec3 q = vWp * 9.; float e = .35, h = mn(q) + .5 * mn(q * 2.7); vec3 gr = vec3(mn(q + vec3(e,0,0)) + .5 * mn((q + vec3(e,0,0)) * 2.7) - h, mn(q + vec3(0,e,0)) + .5 * mn((q + vec3(0,e,0)) * 2.7) - h, mn(q + vec3(0,0,e)) + .5 * mn((q + vec3(0,0,e)) * 2.7) - h);
      normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz * .85); }`,
    // the lettering lights the stones round it; done here because a real lamp would make every shader in view rebuild
    glow: '{ vec3 L = vec3(uAt.x + .2, uWater + 2.4, uAt.y + .5) - vWp; float d = length(L), q = max(0., 1. - d / 7.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .46, .11) * (uScript * (1.5 + .2 * sin(uTime * 2.6)) * q * q * max(0., dot(normalize(vWn), L / d)) / (.35 + d * d * .22)); }'
  };
  const METAL = {
    head: NOISE + 'float gRu, gLe, gBr;',
    color: `
      gBr = step(.75, vCo.b); gLe = step(.25, vCo.b) * (1. - gBr); float n = mn(vLp * vec3(40., 9., 40.)), n2 = mn(vLp * 70.);
      gRu = clamp(smoothstep(.35, .8, vCo.g + (n - .5) * .7) + smoothstep(.30, -.05, vLp.y) * .8, 0., 1.) * (1. - gLe);
      vec3 st = vec3(.50,.53,.57) * (.72 + .4 * mn(vec3(vLp.x * 160., vLp.y * 5., 1.))), br = vec3(.52,.36,.13) * (.7 + .45 * n2), le = mix(vec3(.045,.024,.013), vec3(.13,.07,.035), n2) ;
      vec3 b = mix(mix(st, br, gBr), le, gLe), ru = mix(vec3(.10,.045,.02), vec3(.24,.115,.045), n2); if (gBr > .5) ru = mix(vec3(.05,.075,.045), vec3(.10,.14,.09), n2);
      diffuseColor.rgb = mix(b, ru, gRu * .85) * mix(.35, 1., vCo.r);`,
    rough: 'roughnessFactor = mix(mix(.34 + .2 * n, .85, gLe), .92, gRu);',
    metal: 'metalnessFactor = mix(mix(.72, 0., gLe), .1, gRu);'
  };

  // Lyra's hand down the fuller: loose cursive strokes, not a bar code
  function scriptTex() {
    const c = document.createElement('canvas'); c.width = 48; c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); let s = 5; const r = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296);
    x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let y = 16; y < 494;) {
      if (r() < .16) { y += 13; continue; }
      const h = 8 + r() * 9; x.lineWidth = 4.2 + r() * 1.6; x.beginPath(); x.moveTo(13 + r() * 6, y); x.bezierCurveTo(38 + r() * 8, y - 3, 2 + r() * 10, y + h * .7, 24 + r() * 12, y + h); x.stroke();
      if (r() < .4) { x.beginPath(); x.moveTo(8 + r() * 5, y + h * .5); x.lineTo(38 + r() * 5, y + h * .4); x.stroke(); }
      y += h + 2;
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  const WATER_V = 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const WATER_F = `uniform float uTime, uGlint, uScript, uRing; uniform vec3 uSky, uSun; uniform sampler2D uRock; varying vec2 vP; varying vec3 vW;
    float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float wn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1,0)), f.x), mix(wh(i + vec2(0,1)), wh(i + 1.), f.x), f.y); }
    float ht(vec2 p){ float r = length(p), d = r - uRing * 1.7; return (wn(p * 1.7 + uTime * .22) + .5 * wn(p * 4.1 - uTime * .31)) * .05 + sin(d * 9.) * exp(-d * d * 1.6) * .06 * smoothstep(3., 0., uRing) + sin(r * 11. - uTime * 2.1) * .0045 * smoothstep(3.6, .8, r); }
    void main(){
      float r = length(vP), e = .06; vec2 gr = vec2(ht(vP + vec2(e, 0.)) - ht(vP - vec2(e, 0.)), ht(vP + vec2(0., e)) - ht(vP - vec2(0., e))) / (2. * e);
      vec3 n = normalize(vec3(-gr.x, 1., gr.y)), v = normalize(cameraPosition - vW); float fr = .03 + .97 * pow(1. - max(0., dot(n, v)), 5.);
      // looking down through it: the stone floor falls away toward the middle
      vec2 q = vP * .24 + gr * .10 - v.xz * .10; float fl = dot(texture2D(uRock, q).rgb, vec3(.33)); float dp = smoothstep(3.9, 1.2, r);
      vec3 c = mix(vec3(.075,.105,.080) * (.35 + 1.6 * fl), vec3(.006,.026,.034), dp * .85);
      vec3 rd = reflect(-v, n); c = mix(c, uSky * (.42 + .5 * smoothstep(-.1, .7, rd.y)), clamp(fr * 1.35 + .10, 0., .82));
      c += vec3(1., .93, .8) * pow(max(0., dot(rd, normalize(uSun))), 220.) * .9;
      c += vec3(1., .66, .24) * exp(-r * r * .9) * (uGlint * (.13 + .05 * sin(uTime * 2.3)) + uScript * .24) * (1. + 4. * abs(gr.x));      // what lies under it
      float sc = smoothstep(.60, .70, wn(vP * 2.4 + 9.) * .6 + wn(vP * 7.) * .4 + smoothstep(2.9, 3.95, r) * .26); c = mix(c, vec3(.085,.135,.036) * (.6 + wn(vP * 26.)), sc * .85);   // duckweed gathers at the edge
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;

  function load(g) {
    if (S.parts || S.loading) return; S.loading = true;
    const L = g.loader || (THREE.GLTFLoader ? new THREE.GLTFLoader() : null); if (!L) return;
    L.load('assets/models/props/moonwell.glb?v=1', (gl) => {
      const P = {}; gl.scene.updateMatrixWorld(true);
      gl.scene.traverse((o) => { if (!o.isMesh) return; const G = o.geometry, k = o.name || o.parent.name; G.applyMatrix4(o.matrixWorld); const c = G.attributes.color, a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); } G.deleteAttribute('color'); G.setAttribute('aCo', new THREE.BufferAttribute(a, 3)); G.computeBoundingSphere(); P[k] = G; });
      S.parts = P; S.loading = false;
    }, undefined, () => { S.loading = false; S.failed = true; });
  }
  function mats(g) {
    if (S.mats) return S.mats;
    const GU = g.groundUniforms || {}, rock = GU.uRealRock && GU.uRealRock.value, moss = GU.uRealGrass && GU.uRealGrass.value; if (!rock) return null;
    const X = { uRock: { value: rock }, uMoss: { value: moss || rock }, uMossOn: { value: moss ? 1 : 0 }, uWater: { value: -99 }, uAt: U.uAt = { value: new THREE.Vector2(1e6, 1e6) } }, wet = Object.assign({}, X, { uWater: U.uWaterY = { value: -99 } });
    const water = own(new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uGlint: U.uGlint, uScript: U.uScript, uRing: U.uRing, uSky: U.uSky, uSun: { value: V(.4, .8, .3) }, uRock: X.uRock }, vertexShader: WATER_V, fragmentShader: WATER_F }), 'water');
    const script = own(new THREE.ShaderMaterial({ uniforms: { uScript: U.uScript, uTime: U.uTime, tMap: { value: scriptTex() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // the letters light one after another from the guard down, a brighter edge where they are being read
      fragmentShader: 'uniform float uScript, uTime; uniform sampler2D tMap; varying vec2 vUv; void main(){ float a = texture2D(tMap, vUv).a, y = 1. - vUv.y, w = uScript * 1.25; float on = smoothstep(w, w - .1, y), ed = exp(-pow((y - w + .06) * 16., 2.)) * step(uScript, .98); gl_FragColor = vec4(vec3(1., .56, .17) * a * (on * (1.7 + .2 * sin(uTime * 2.6 + y * 9.)) + ed * 2.6), 1.); }' }), 'script');
    return (S.mats = { stone: lit('stone', STONE, .9, 0, X), wet: lit('wet', STONE, .9, 0, wet), metal: lit('metal', METAL, .4, .7, X), water, script });
  }
  const gyOf = (g, x, z) => g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0;
  function build(g, at, well) {
    const P = S.parts, Ms = mats(g); if (!P || !Ms) return null;
    const grp = new THREE.Group(); grp.name = well ? 'moonwell' : 'standing-stones'; const add = (geo, mat, to) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; (to || grp).add(m); return m; };
    for (let k = 0; k < 7; k++) {                                                      // where world_core.js keeps the solid circles
      const a = k / 7 * Math.PI * 2, x = at.x + Math.cos(a) * 9, z = at.z + Math.sin(a) * 9, m = add(P['stand' + [0, 2, 1, 0, 1, 2, 1][k]], Ms.stone), h = Math.sin(k * 5.3 + at.x);
      m.position.set(x, gyOf(g, x, z) - .12, z); m.rotation.set(h * .09, Math.atan2(at.x - x, at.z - z) + h * .22, Math.cos(k * 3.1 + at.z) * .10); m.scale.setScalar(.86 + .26 * Math.abs(Math.sin(k * 2.7 + 1)));
    }
    let y = gyOf(g, at.x, at.z); const o = { grp, at, well, y };
    if (well) {
      for (let i = 0; i < 12; i++) y = Math.max(y, gyOf(g, at.x + 4 * Math.sin(i * .5236), at.z + 4 * Math.cos(i * .5236)));
      const c = new THREE.Group(); c.position.set(at.x, y, at.z); grp.add(c); add(P.basin, Ms.wet, c); const rock = add(P.altar, Ms.wet, c); rock.rotation.y = .5;
      const w = new THREE.Mesh(new THREE.CircleGeometry(4.05, 64), Ms.water); w.rotation.x = -Math.PI / 2; w.position.y = LEVEL; w.receiveShadow = false; c.add(w); U.uWaterY.value = y + LEVEL; U.uAt.value.set(at.x, at.z);
      grp.updateMatrixWorld(true); const hit = new THREE.Raycaster(V(at.x, y + 9, at.z), V(0, -1, 0)).intersectObject(rock)[0], top = hit ? hit.point.y - y : 1;
      const sw = new THREE.Group(); sw.position.set(0, top - .06, 0); sw.rotation.set(.07, .55, -.17); sw.scale.setScalar(SWORD); c.add(sw); add(P.sword, Ms.metal, sw);
      for (const s of [1, -1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(.062, 1.02), Ms.script); e.position.set(0, .79, s * .0135); if (s < 0) e.rotation.y = Math.PI; sw.add(e); }
      o.focus = V(at.x, y + top + 1.35, at.z); o.y = y;
    }
    try { g.renderer.prelink?.(g.scene, g.camera, [grp], new Map()); } catch (e) { /* first sight then */ } g.scene.add(grp); return o;
  }
  const drop = (o) => { o.grp.parent && o.grp.parent.remove(o.grp); };                  // geometry and materials are shared and kept

  function tick(g, dt) {
    S.t += dt; U.uTime.value = S.t;
    if ((S.tick -= dt) < 0) {
      S.tick = .5; const z = g.worldGen && g.worldGen.zoneById && g.worldGen.zoneById[ZONE], p = g.player && g.player.pos;
      if (z && z.sites && p && !(g.inCove && g.inCove())) z.sites.slice(0, 2).forEach((s, i) => {
        const d = Math.hypot(p.x - s[0], p.z - s[1]), have = S.built[i];
        if (d < 210 && !have) { if (!S.parts) load(g); else S.built[i] = build(g, { x: s[0], z: s[1] }, i === 1); } else if (d > 270 && have) { drop(have); S.built[i] = null; }
      });
      g._clearSites = S.built.filter((o) => o && o.well).map((o) => ({ x: o.at.x, z: o.at.z, in: 4.7, out: 6.4 }));
      if (g.hemiLight) U.uSky.value.copy(g.hemiLight.color).multiplyScalar(Math.min(1, .35 + g.hemiLight.intensity * .5));
      if (S.mats && g.sunLight) S.mats.water.uniforms.uSun.value.copy(g.sunLight.position).sub(g.sunLight.target.position).normalize();
    }
    U.uGlint.value += (S.want - U.uGlint.value) * Math.min(1, dt * 1.5); U.uRing.value = S.ring += dt;
    U.uScript.value = S.reading ? Math.min(1, U.uScript.value + dt / 2.4) : Math.max(0, U.uScript.value - dt / 2.5);
  }
  window.CR_MOONWELL = {
    state: S, level: LEVEL,
    ready: () => !!S.built[1],
    // the carved stones, for Thornback's ring (null until they have loaded)
    stones(g) { if (!S.parts) { load(g); return null; } const M = mats(g); return M && { geo: ['stand0', 'stand1', 'stand2'].map((k) => S.parts[k]), mat: M.stone }; },
    focus: () => S.built[1] && S.built[1].focus, y: () => S.built[1] ? S.built[1].y : null,
    glint(on) { S.want = on ? 1 : 0; },
    ripple() { S.ring = 0; },
    read() { S.reading = true; S.want = 0; S.ring = 0; },
    quiet() { S.reading = false; }
  };
  const upd = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) { const r = upd.apply(this, arguments); try { tick(this, Math.min(.1, dt || .016)); } catch (e) { if (!S.warned) { S.warned = true; console.warn('[moonwell]', e); } } return r; };
})();
