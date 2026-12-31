/* =============================================================================
 * mmo_heropbr.js — physically based surfaces for the heroines, their weapons, cosmetics, townsfolk and mounts
 *
 *  A heroine is one material with one painted texture set. A small map per class (models/heroes/surf/hero_*.webp,
 *  baked offline from the paint, the rig and the position on the body) says what each spot is:
 *     red = skin · green = hair · blue = leather (.42) or metal (1) · black = cloth
 *  and the shader gives each its own roughness, metalness, fine relief and light response:
 *     skin   soft, never metal, a faint warm band where the light turns away
 *     hair   a highlight that runs across the strands instead of a plastic glint
 *     cloth  matte, woven close up, a soft pale edge at a grazing angle
 *     leather grained · metal reflects the sky at full strength
 *  Weapons have no textures at all. Each corner of every triangle is told how far it is from the nearest hard
 *  edge (once per model), which gives bright worn edges, a clean cutting edge and dirt in the corners.
 *
 *  Everything is added on top of the materials the game already has: colour, glow, opacity and hit flash
 *  keep working, no draw call is added and no shader exists twice (each new program takes an old one's place).
 *  Off with ?pbr=0, on phones and with ?fx=low (CR_PBR.on); Low graphics turns it off live.
 *     CR_HEROPBR.dress(mat, kind)   kind: skin hair cloth outfit leather metal beast
 *     CR_HEROPBR.weapon(root, scale)   scale: metres per unit of the model
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (typeof THREE === 'undefined' || !K || !K.on || typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;

  // ---- live switch, shared by every material: x on, y close-up relief ----
  const HK = { value: new THREE.Vector2(1, 1) };

  // ---- two tiles holding four height maps each, made once ----
  const T = Math.PI * 2, N = 128;
  const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (u, v, fx, fy, s) => {                                     // tileable, its own frequency each way
    const x = u * fx, y = v * fy, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => h2((m + fx) % fx, (n + fy) % fy, s);
    return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
  };
  const dimple = (u, v, f, s) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9;
    for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const p = (i + m + f) % f, q = (j + n + f) % f, dx = i + m + .2 + .6 * h2(p, q, s) - x, dy = j + n + .2 + .6 * h2(p, q, s + 9) - y; a = Math.min(a, dx * dx + dy * dy); }
    return Math.min(1, Math.sqrt(a) * 1.25);
  };
  function pack(f) {
    const d = new Uint8Array(N * N * 4);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = f(x / N, y / N); for (let k = 0; k < 4; k++) d[i++] = Math.max(0, Math.min(255, c[k] * 255)); }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  const hTile = { value: null }, wTile = { value: null };
  function tiles() {
    if (hTile.value) return;
    const g = (k) => { const a = K.tile(k).image.data; return (u, v) => a[((Math.round(v * N) % N) * N + Math.round(u * N) % N) * 4] / 255; };
    const weave = g('weave'), cells = g('leather'), scratch = g('metal');
    hTile.value = pack((u, v) => [weave(u, v), cells(u, v), scratch(u, v), .5 * noise(u, v, 32, 2, 21) + .3 * noise(u, v, 64, 3, 22) + .2 * noise(u, v, 12, 2, 23)]);
    wTile.value = pack((u, v) => {
      const w = noise(u, v, 4, 4, 31) + .5 * noise(u, v, 9, 9, 32), c = Math.abs(Math.sin(w * T * 1.6));    // chased scrolls
      return [scratch(u, v), .55 * noise(u, v, 24, 2, 33) + .45 * noise(u, v, 64, 3, 34), dimple(u, v, 9, 35), Math.min(1, c * 2.6)];
    });
  }

  // ---- shared GLSL ----
  const RELIEF = `
    vec3 hpBump(vec3 N, vec3 vp, sampler2D t, vec2 q, vec2 dx, vec2 dy, vec4 w, float k) {   // w: height of each of the tile's four maps, metres
      k *= 1.0 - smoothstep(0.03, 0.12, max(length(dx), length(dy)));
      if (k <= 0.0) return N;
      float h = dot(texture2DGradEXT(t, q, dx, dy), w), hx = dot(texture2DGradEXT(t, q + dx, dx, dy), w) - h, hy = dot(texture2DGradEXT(t, q + dy, dx, dy), w) - h;
      vec3 sx = dFdx(vp), sy = dFdy(vp), g1 = cross(sy, N), g2 = cross(N, sx); float det = dot(sx, g1);
      vec3 o = abs(det) * N - sign(det) * k * (hx * g1 + hy * g2); float L = dot(o, o);
      return L > 1e-24 ? o * inversesqrt(L) : N;
    }
    vec3 hpNorm(vec3 v, vec3 e) { float L = dot(v, v); return L > 1e-20 ? v * inversesqrt(L) : e; }
    float hpPeak(vec3 c) { return max(c.r, max(c.g, c.b)); }`;
  // Films carry no sky map: their metal reflects the film's own lights instead.
  const DOME = `
      #ifndef USE_ENVMAP
      if (hpMe > .01) {
        vec3 R = reflect(-hpVv, normal), dome = ambientLightColor * .5; float e = dot(R, viewMatrix[1].xyz), hz = exp(-e * e * 14.);
        #if NUM_HEMI_LIGHTS > 0
        dome += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-.3, .5, e)) * (1.1 + .9 * hz);
        #endif
        #if NUM_DIR_LIGHTS > 0
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i ++) { dome += directionalLights[ i ].color * (.05 + .10 * hz + .34 * pow(clamp(dot(R, directionalLights[ i ].direction) * .5 + .5, 0., 1.), 7.)); }
        #pragma unroll_loop_end
        #endif
        hpSI += dome * diffuseColor.rgb * hpMe * (1. - .4 * roughnessFactor);
      }
      #endif`;

  // ---- skinned bodies ----
  const BV = 'varying vec3 hpP; varying vec3 hpN;';
  const BP = `
    uniform vec2 hpK; uniform sampler2D hpT; uniform sampler2D hpM; uniform vec4 hpD; uniform vec4 hpA; uniform vec2 hpS;
    varying vec3 hpP; varying vec3 hpN;` + RELIEF;
  const bodyMat = (face, locks) => `
    float hpSk = 0., hpHa = 0., hpMe = 0., hpLe = 0., hpCl = 0., hpSt = .5; vec3 hpSD = vec3(0.), hpSI = vec3(0.);
    #ifdef USE_UV
    vec3 hpTx = texture2D(hpM, vUv).rgb;
    #else
    vec3 hpTx = vec3(0.);
    #endif
    if (hpK.x > .5) {
      vec3 m = mix(hpD.rgb, hpTx, hpD.w), c = diffuseColor.rgb;
      float l = dot(c, vec3(.3, .55, .15)), warm = (c.r - c.b) / max(c.r, .02);
      hpSk = m.r; hpHa = m.g * (1. - hpSk); float rest = (1. - hpSk) * (1. - hpHa);
      float me = max(m.b, smoothstep(.55, .85, metalnessFactor * hpA.y));
      hpMe = smoothstep(.55, .85, me) * rest;
      float lea = max(smoothstep(.15, .35, me), hpA.x * smoothstep(.13, .06, l) * smoothstep(.15, .4, warm)) * (1. - smoothstep(.5, .7, me));
      hpLe = lea * rest; hpCl = max(0., rest - hpMe - hpLe);
      ${face ? 'hpSk *= 1. - hfK; hpHa *= 1. - hfK; hpCl *= 1. - hfK;' : ''}
      ${locks ? 'hpHa *= 1. - hW; hpSk *= 1. - hW; hpCl *= 1. - hW; hpMe *= 1. - hW; hpLe *= 1. - hW;' : ''}
      float sum = clamp(hpSk + hpHa + hpMe + hpLe + hpCl, 0., 1.), was = roughnessFactor;
      if (hpHa > .01) {                                    // strands fall round the head; the seam is at the face
        vec3 p = hpP * hpS.x; vec2 q = vec2(atan(p.x, -(p.z + .1)) * 1.5, p.y * 3.), f = vec2(length(vec2(dFdx(p.x), dFdx(p.z))), length(vec2(dFdy(p.x), dFdy(p.z)))) * 12.;
        hpSt = texture2DGradEXT(hpT, q, vec2(f.x, dFdx(p.y) * 3.), vec2(f.y, dFdy(p.y) * 3.)).a;
        c *= mix(1., .74 + .52 * hpSt, hpHa);
      }
      vec3 metal = min(c * (1. + hpA.z * smoothstep(.25, .6, warm)), vec3(.93));
      diffuseColor.rgb = mix(c, metal, hpMe);
      metalnessFactor = mix(metalnessFactor, hpMe * mix(.5, 1., smoothstep(.04, .2, l)), sum);
      roughnessFactor = mix(roughnessFactor, clamp(hpSk * .56 + hpHa * .62 + hpCl * .90 + hpLe * .55 + hpMe * .36 + (was - .8) * .22, .22, 1.), sum);
    }`;
  const BR = `
    if (hpK.y > .5 && hpA.w > 0.) {
      vec3 a = abs(hpN), p = hpP * hpS.y, dx = dFdx(p), dy = dFdy(p); vec2 q, qx, qy;
      if (a.x > a.y && a.x > a.z) { q = p.yz; qx = dx.yz; qy = dy.yz; } else if (a.y > a.z) { q = p.xz; qx = dx.xz; qy = dy.xz; } else { q = p.xy; qx = dx.xy; qy = dy.xy; }
      normal = hpBump(normal, -vViewPosition, hpT, q, qx, qy, vec4(.00042 * hpCl, .0006 * hpLe + .00011 * hpSk, .00028 * hpMe, 0.), hpA.w);
    }`;
  const KEEP = '\n hpSD = reflectedLight.directSpecular; hpSI = reflectedLight.indirectSpecular;';
  const BF = `
    if (hpK.x > .5) {
      vec3 hpVv = hpNorm(vViewPosition, vec3(0., 0., 1.)); float ndv = clamp(dot(normal, hpVv), 0., 1.);
      ${DOME}
      // metal keeps its whole reflection; hot sun glints are rolled off so they never bloom
      reflectedLight.directSpecular = mix(reflectedLight.directSpecular, hpSD / (1. + .55 * hpPeak(hpSD)), hpMe);
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, hpSI * 1.6, hpMe);
      // cloth: fibres catch the light at the edge
      float fuzz = 1. - ndv; fuzz *= fuzz; fuzz *= fuzz;
      reflectedLight.indirectDiffuse *= 1. + .75 * fuzz * hpCl; reflectedLight.directDiffuse *= 1. + .35 * fuzz * hpCl;
      #if NUM_DIR_LIGHTS > 0
      if (hpSk > .01) {
        float nl = dot(normal, directionalLights[0].direction), band = smoothstep(-.35, .08, nl) * (1. - smoothstep(.08, .6, nl));
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(.105, .026, .012) * band * hpSk;
      }
      if (hpHa > .01) {
        float lit = 1.;
        #ifdef USE_SHADOWMAP
        lit = clamp(dot(reflectedLight.directDiffuse, vec3(.4)) / max(1e-4, dot(diffuseColor.rgb * directionalLights[0].color, vec3(.4)) * max(.2, dot(normal, directionalLights[0].direction))), 0., 1.);
        #endif
        reflectedLight.directSpecular *= 1. - .85 * hpHa; reflectedLight.indirectSpecular *= 1. - .45 * hpHa;
        vec3 vp = -vViewPosition, gA = cross(dFdy(vp), normal), gB = cross(normal, dFdx(vp));
        vec3 along = hpNorm((dFdx(hpP.y) * gA + dFdy(hpP.y) * gB) * sign(dot(dFdx(vp), gA)), viewMatrix[1].xyz), hv = vec3(0.), T1 = hpNorm(along + normal * ((hpSt - .5) * .5 - .05), along), T2 = hpNorm(along + normal * ((hpSt - .5) * .5 + .14), along), L;
        float a1, a2, nl;
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i ++) {
          L = hpNorm(directionalLights[ i ].direction + hpVv, hpVv); nl = clamp(dot(normal, directionalLights[ i ].direction) * .8 + .2, 0., 1.);
          a1 = dot(T1, L); a2 = dot(T2, L);
          hv += directionalLights[ i ].color * nl * (pow(max(1. - a1 * a1, 0.), 70.) * .10 * (diffuseColor.rgb * 1.6 + .35) + pow(max(1. - a2 * a2, 0.), 16.) * .30 * diffuseColor.rgb);
        }
        #pragma unroll_loop_end
        reflectedLight.directSpecular += hv * lit * hpHa * (.4 + 1.2 * hpSt);
      }
      #endif
    }
    `;

  // ---- weapons ----
  const WV = 'attribute vec3 hpE; attribute vec3 hpG; attribute vec3 hpQ; attribute vec3 hpR; varying vec3 vHE; varying vec3 vHG; varying vec3 vHQ; varying vec3 vHR;';
  const WP = `
    uniform vec2 hpK; uniform sampler2D hpT; uniform vec3 hpC; uniform vec4 hpH; uniform vec3 hpW; uniform vec3 hpB;   // hpW: metal, roughness, wear · hpB: colour of a worn edge
    varying vec3 vHE; varying vec3 vHG; varying vec3 vHQ; varying vec3 vHR;` + RELIEF;
  const WM = `
    float hpMe = hpW.x * hpK.x, hpEdge = 0.; vec3 hpSD = vec3(0.), hpSI = vec3(0.); vec2 hq, hx, hy;
    { vec3 a = abs(vHR), p = vHQ * 9., dx = dFdx(p), dy = dFdy(p);
      if (a.x > a.y && a.x > a.z) { hq = p.zy; hx = dx.zy; hy = dy.zy; } else if (a.z > a.y) { hq = p.xy; hx = dx.xy; hy = dy.xy; } else { hq = p.xz; hx = dx.xz; hy = dy.xz; } }
    if (hpK.x > .5) {
      vec4 t = texture2DGradEXT(hpT, hq, hx, hy), t2 = texture2DGradEXT(hpT, hq * .31 + .37, hx * .31, hy * .31);
      float px = max(length(hx), length(hy)) / 9., e = min(vHE.x, min(vHE.y, vHE.z)), g = min(vHG.x, min(vHG.y, vHG.z));
      float width = .0018 + .0042 * t2.b;                                                     // the wear is ragged, two to six millimetres
      hpEdge = (1. - smoothstep(width * .45, width + px, e)) * clamp(.0075 / (px + .0045), .45, 1.) * hpW.z;
      float dirt = (1. - smoothstep(0., .011, g)) * (1. - hpEdge) * .55, cav = dot(t - .5, hpH) / max(1e-5, dot(hpH, vec4(1.)));
      vec3 c = hpC * (1. + cav * mix(.55, .16, hpW.x) + (t2.r - .5) * .10 + (t2.b - .45) * .06);
      c = mix(c, c * vec3(.40, .36, .33), dirt);
      diffuseColor.rgb = mix(c, hpB, hpEdge * .72);
      metalnessFactor = hpW.x * (1. - .35 * dirt);
      roughnessFactor = clamp(mix(hpW.y + (t2.b - .5) * .10 - cav * .10 + dirt * .28, .20 + .28 * (1. - hpW.x), hpEdge * .8), .16, 1.);
    }`;
  const WR = '\n if (hpK.y > .5) normal = hpBump(normal, -vViewPosition, hpT, hq, hx, hy, hpH, 1.);';
  const WF = `
    if (hpK.x > .5) {
      vec3 hpVv = hpNorm(vViewPosition, vec3(0., 0., 1.));
      ${DOME}
      reflectedLight.directSpecular = mix(reflectedLight.directSpecular, hpSD / (1. + .42 * hpPeak(hpSD)), hpMe);
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, hpSI * 1.6, hpMe);
    }
    `;

  function weave(sh, U, v, vbody, pars, mat, relief, fin) {
    const OUT = 'vec3 outgoingLight = ';
    let f = sh.fragmentShader;
    if (f.indexOf(OUT) < 0 || f.indexOf('#include <normal_fragment_begin>') < 0 || f.indexOf('#include <lights_fragment_end>') < 0) return false;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', () => '#include <common>\n' + v).replace('#include <begin_vertex>', () => '#include <begin_vertex>\n' + vbody);
    f = f.replace('#include <common>', () => '#include <common>\n' + pars);
    f = f.replace('#include <normal_fragment_begin>', () => mat(f) + '\n#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', () => '#include <normal_fragment_maps>' + relief)
      .replace('#include <lights_fragment_end>', () => '#include <lights_fragment_end>' + KEEP);
    sh.fragmentShader = f.replace(OUT, () => fin + OUT);
    return true;
  }

  // ---- dressing: add the pass to a material that has all its other hooks ----
  const dressed = new WeakMap();
  function wear(m, D) {
    if (!m || !m.isMeshStandardMaterial || dressed.has(m)) return m;
    tiles();
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    const base = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? null : prev.toString();
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      if (!r.capabilities.isWebGL2) return;
      if (D.w) weave(sh, D.U, WV, 'vHE = hpE; vHG = hpG; vHQ = hpQ; vHR = hpR;', WP, () => WM, WR, WF);
      else weave(sh, D.U, BV, 'hpP = position; hpN = normal;', BP, (f) => bodyMat(/varying float hfK/.test(f), /float hSt=.5,hW=0./.test(f)), BR, BF);
    };
    m.customProgramCacheKey = function () { return (base || key.call(this)) + (D.w ? '|hpW1' : '|hpB1'); };
    dressed.set(m, D); m.needsUpdate = true;
    return m;
  }
  // a clone loses its hooks in r128; ours follows (the wardrobe clones every weapon)
  const MP = THREE.MeshStandardMaterial.prototype, copy = MP.copy;
  MP.copy = function (src) { const r = copy.apply(this, arguments), D = dressed.get(src); if (D && !dressed.has(this)) wear(this, D); return r; };

  // [mask when there is no map] [auto leather, metal from the metal map, brighter gold paint, relief]
  const KINDS = {
    skin: [[1, 0, 0], [0, 0, 0, .8]], hair: [[0, 1, 0], [0, 0, 0, 0]], cloth: [[0, 0, 0], [0, 0, 0, 1]], outfit: [[0, 0, 0], [1, 0, 0, 1]],
    leather: [[0, 0, .42], [0, 0, 0, 1]], metal: [[0, 0, 1], [0, 0, 0, 1]], beast: [[0, 0, .42], [0, 2.7, .6, 1]]
  };
  const white = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); white.needsUpdate = true;
  const bodyU = (D, A, S, M, W) => ({ hpK: HK, hpT: hTile, hpM: M || { value: white }, hpD: W || { value: new THREE.Vector4(D[0], D[1], D[2], 0) }, hpA: { value: new THREE.Vector4(...A) }, hpS: { value: new THREE.Vector2(S, S * 30) } });
  const made = {};
  function dress(m, kind, unit) {
    const k = KINDS[kind]; if (!k) return m;
    const id = kind + (unit || 1).toFixed(3);
    return wear(m, made[id] || (made[id] = { U: bodyU(k[0], k[1], unit || 1) }));
  }
  const masks = {};
  function heroine(m, cls) {
    let e = masks[cls];
    if (!e) {
      const M = { value: white }, W = { value: new THREE.Vector4(0, 0, 0, 0) };
      e = masks[cls] = { U: bodyU([0, 0, 0], [0, 0, .85, window.CR_TOON ? .3 : 1], 1, M, W) };
      new THREE.TextureLoader().load('assets/models/heroes/surf/hero_' + cls + '.webp?v=3', (t) => {
        t.encoding = THREE.LinearEncoding; t.flipY = false; t.anisotropy = 2; M.value = t; W.value.w = 1;
      }, undefined, () => { /* no map: she is all cloth, close to today's look */ });
    }
    return wear(m, e);
  }
  const each = (root, f) => root.traverse((o) => { if (o.isMesh && o.material) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) f(m, o); });
  // townsfolk (and Lyra): their materials are named after what they are
  function folk(m, unit) {
    const n = m.name || '';
    if (/Eye|Mouth|Gem|Crystal|Emerald/i.test(n)) return;
    dress(m, /Hair/i.test(n) ? 'hair' : /Regular|Superhero/i.test(n) ? 'skin' : /Brass|Steel|Gold|Iron|Silver/i.test(n) ? 'metal' : /Leather|Tome|Wood/i.test(n) ? 'leather' : 'outfit', unit);
  }
  function person(root, modelKey) {
    const h = /^hero_(vanguard|berserker|ranger|arcanist)$/.exec(modelKey || '');
    each(root, (m, o) => {
      if (h && /^Ashenvale_/.test(m.name)) return void (window.CR_TOON && CR_TOON.picOn && CR_TOON.picOn(h[1]) || heroine(m, h[1]));   // a picture heroine wears her own artwork
      if (/^npc_/.test(modelKey || '')) folk(m, 1);
    });
  }

  // ---- weapon parts by material name: colour, relief heights [scratch, wood grain, hammer, chasing], [metal, roughness, wear], worn colour ----
  const PART = {
    steel: [[.55, .575, .61], [.00025, 0, .00016, 0], [.92, .38, 1], [.80, .82, .84]],
    lightsteel: [[.63, .65, .67], [.00025, 0, .00005, 0], [1, .30, 1], [.90, .91, .92]],
    darksteel: [[.20, .215, .24], [.00025, 0, .0002, 0], [1, .46, 1], [.60, .62, .65]],
    gold: [[.94, .65, .29], [.0002, 0, .00012, .00012], [.86, .34, .9], [.98, .82, .52]],
    lightgold: [[.97, .76, .42], [.0002, 0, .00008, .0001], [1, .30, .9], [.98, .84, .58]],
    lightwood: [[.30, .165, .075], [0, .0011, 0, 0], [0, .62, .7], [.46, .30, .17]],
    darkwood: [[.125, .066, .034], [0, .0011, 0, 0], [0, .60, .7], [.30, .18, .10]],
    darkbrown: [[.080, .044, .026], [0, .0004, .0007, 0], [0, .66, .7], [.21, .13, .08]],
    red: [[.36, .034, .034], [.0002, 0, .0004, .0004], [.35, .38, .9], [.58, .46, .42]],
    lightred: [[.56, .11, .085], [.0002, 0, .00008, .0001], [.35, .36, .9], [.70, .52, .46]],
    black: [[.030, .028, .036], [.0002, .0004, .0003, 0], [.25, .50, .8], [.24, .23, .25]],
    white: [[.60, .54, .43], [0, .0006, 0, 0], [0, .66, .4], [.72, .68, .58]],
    whitesteel: [[.74, .77, .83], [.0002, 0, .00004, .0001], [.7, .30, .9], [.95, .96, .98]],
    bluesteel: [[.17, .26, .46], [.00025, 0, .0001, .0001], [.9, .34, 1], [.70, .78, .90]],
    greenlacquer: [[.030, .15, .075], [.0002, 0, .0002, .0003], [.3, .36, .8], [.42, .55, .45]],
    violetlacquer: [[.13, .045, .27], [.0002, 0, .0002, .0003], [.3, .34, .8], [.50, .42, .66]],
    bluelacquer: [[.040, .095, .36], [.0002, 0, .0002, .0003], [.3, .34, .8], [.45, .52, .70]],
    arcaneobsidianshaft: [[.034, .028, .060], [.0002, 0, .0005, .0004], [.25, .34, .8], [.22, .20, .30]],
    arcanevioletgrip: [[.105, .045, .20], [0, 0, .0008, 0], [0, .66, .6], [.24, .16, .36]]
  };
  PART.arcaneroyalgold = PART.gold;
  const partD = {};
  function part(m) {
    const n = String(m.name || '').toLowerCase().replace(/[^a-z]/g, ''), p = PART[n]; if (!p) return;                       // gems and strings of light stay as they are
    const v = (a) => ({ value: new THREE.Vector3(...a) });
    wear(m, partD[n] || (partD[n] = { w: 1, U: { hpK: HK, hpT: wTile, hpC: v(p[0]), hpH: { value: new THREE.Vector4(...p[1]) }, hpW: v(p[2]), hpB: v(p[3]) } }));
  }

  // Distance to the hard edges of each triangle (metres), its place along the weapon, all in the model's own rest shape.
  const cut = new WeakSet();
  function edges(g, S, up, clean) {
    if (cut.has(g) || !g.attributes.position || !g.attributes.normal || (g.morphAttributes && g.morphAttributes.position)) return null;
    const P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count, tri = n / 3 | 0; if (!tri || tri > 20000) return null;
    const o = new THREE.BufferGeometry(); o.name = g.name;
    for (const k of Object.keys(g.attributes)) {
      const a = g.attributes[k], s = a.itemSize, src = a.isInterleavedBufferAttribute ? a.data.array : a.array, st = a.isInterleavedBufferAttribute ? a.data.stride : s, off = a.isInterleavedBufferAttribute ? a.offset : 0;
      const d = new src.constructor(tri * 3 * s); for (let i = 0; i < tri * 3; i++) { const v = (ix ? ix.getX(i) : i) * st + off; for (let c = 0; c < s; c++) d[i * s + c] = src[v + c]; }
      o.setAttribute(k, new THREE.BufferAttribute(d, s, a.normalized));
    }
    const p = o.attributes.position, id = new Int32Array(tri * 3), seen = new Map(), F = new Float32Array(tri * 3), C = new Float32Array(tri * 3), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), X = new THREE.Vector3();
    for (let i = 0; i < tri * 3; i++) { const k = Math.round(p.getX(i) * S * 5e3) + ',' + Math.round(p.getY(i) * S * 5e3) + ',' + Math.round(p.getZ(i) * S * 5e3); let v = seen.get(k); if (v === undefined) seen.set(k, v = seen.size); id[i] = v; }
    const E = new Map(), len = new Float32Array(tri * 3), area = new Float32Array(tri);
    for (let t = 0; t < tri; t++) {
      A.fromBufferAttribute(p, t * 3); B.fromBufferAttribute(p, t * 3 + 1); D.fromBufferAttribute(p, t * 3 + 2);
      len[t * 3] = B.distanceTo(D) * S; len[t * 3 + 1] = D.distanceTo(A) * S; len[t * 3 + 2] = A.distanceTo(B) * S;               // edge k faces corner k
      C[t * 3] = (A.x + B.x + D.x) / 3; C[t * 3 + 1] = (A.y + B.y + D.y) / 3; C[t * 3 + 2] = (A.z + B.z + D.z) / 3;
      X.crossVectors(B.sub(A), D.sub(A)); area[t] = X.length() * S * S; if (area[t] > 1e-12) X.normalize(); else X.set(0, 0, 0); F[t * 3] = X.x; F[t * 3 + 1] = X.y; F[t * 3 + 2] = X.z;
      for (let k = 0; k < 3; k++) { const a = id[t * 3 + (k + 1) % 3], b = id[t * 3 + (k + 2) % 3], q = a < b ? a * 65536 + b : b * 65536 + a; const l = E.get(q); if (l) l.push(t); else E.set(q, [t]); }
    }
    const e = new Float32Array(tri * 9).fill(1), gr = new Float32Array(tri * 9).fill(1), pos = new Float32Array(tri * 9), nor = new Float32Array(tri * 9), Nn = o.attributes.normal, get = [(a, i) => a.getX(i), (a, i) => a.getY(i), (a, i) => a.getZ(i)], ax = [(up + 1) % 3, up, (up + 2) % 3];
    for (let t = 0; t < tri; t++) for (let k = 0; k < 3; k++) {
      const a = id[t * 3 + (k + 1) % 3], b = id[t * 3 + (k + 2) % 3], l = E.get(a < b ? a * 65536 + b : b * 65536 + a), hi = len[t * 3 + k] > 1e-7 ? area[t] / len[t * 3 + k] : 0;
      if (clean) break;                                                                        // new looks have their edges modelled: no painted wear
      let sharp = 0, dirt = l.length === 1 ? 1 : 0;                                             // an open border is where two materials meet
      for (const u of l) if (u !== t) {
        const dot = F[t * 3] * F[u * 3] + F[t * 3 + 1] * F[u * 3 + 1] + F[t * 3 + 2] * F[u * 3 + 2]; if (dot > .9) continue;
        const side = (C[u * 3] - C[t * 3]) * F[t * 3] + (C[u * 3 + 1] - C[t * 3 + 1]) * F[t * 3 + 1] + (C[u * 3 + 2] - C[t * 3 + 2]) * F[t * 3 + 2];
        if (side < 0) sharp = Math.max(sharp, dot < -.2 ? 2 : 1); else dirt = 1;
      }
      for (let c = 0; c < 3; c++) {                                                             // component k at corner c
        if (sharp) e[(t * 3 + c) * 3 + k] = c === k ? hi * (sharp > 1 ? .5 : 1) : 0;             // a cutting edge is honed wider
        if (dirt) gr[(t * 3 + c) * 3 + k] = c === k ? hi : 0;
      }
    }
    for (let i = 0; i < tri * 3; i++) for (let c = 0; c < 3; c++) { pos[i * 3 + c] = get[ax[c]](p, i) * S; nor[i * 3 + c] = get[ax[c]](Nn, i); }
    o.setAttribute('hpE', new THREE.BufferAttribute(e, 3)); o.setAttribute('hpG', new THREE.BufferAttribute(gr, 3)); o.setAttribute('hpQ', new THREE.BufferAttribute(pos, 3)); o.setAttribute('hpR', new THREE.BufferAttribute(nor, 3));
    cut.add(o); return o;
  }
  function weapon(root, scale, clean) {
    const b = new THREE.Box3().setFromObject(root), s = b.getSize(new THREE.Vector3()), up = s.x > s.y && s.x > s.z ? 0 : s.y > s.z ? 1 : 2;
    each(root, (m, o) => {
      if (Array.isArray(o.material) || !PART[String(m.name || '').toLowerCase().replace(/[^a-z]/g, '')]) return;
      const g = cut.has(o.geometry) ? o.geometry : edges(o.geometry, scale, up, clean); if (!g) return;
      o.geometry = g; part(m);
    });
  }
  const ready = new WeakSet(), look = (g, ent, id) => g.weaponLook ? g.weaponLook(ent, id) : id;
  function arm(g, id) {                                                     // the shared model, before anyone holds a copy
    const t = id && g.modelCache && g.modelCache['weapon_' + id]; if (!t || ready.has(t)) return;
    ready.add(t);
    const sp = typeof WEAPON_ATTACH_SPECS !== 'undefined' && WEAPON_ATTACH_SPECS[id.split('@')[0]];
    if (window.makeAnimeMaterial) each(t, (m) => window.makeAnimeMaterial(m, { preserveMetal: true }));
    weapon(t, (sp && sp.scale) || .2, id.includes('@'));
  }

  // ---- game hooks ----
  const orig = { attach: GP.attachWeaponsToEntity, up: GP.upgradeEntityToGLB, tick: GP.updateMMOWorld };
  const safe = (f) => { try { f(); } catch (e) { if (!safe.told) { safe.told = 1; console.warn('[heropbr]', e); } } };
  Object.assign(GP, {
    attachWeaponsToEntity(ent) {
      if (ent) safe(() => { arm(this, look(this, ent, ent.weaponId)); arm(this, look(this, ent, ent.offhandId)); });
      return orig.attach.apply(this, arguments);
    },
    upgradeEntityToGLB(ent, modelKey) {
      const r = orig.up.apply(this, arguments);
      if (ent && ent.glbNode && /^(hero|npc)_/.test(modelKey || '')) safe(() => person(ent.glbNode, modelKey));
      return r;
    },
    updateMMOWorld() {
      const t = K.tier(this); HK.value.set(t ? 1 : 0, t > 1 ? 1 : 0);
      return orig.tick.apply(this, arguments);
    }
  });
  // mounts come through here with a rim and their metal kept (mmo_travel.js)
  const mk = window.makeAnimeMaterial;
  if (mk) window.makeAnimeMaterial = function (m, o) {
    const r = mk.apply(this, arguments);
    if (o && o.heroRim !== undefined && o.preserveMetal && m && /^tripo_node_/.test(m.name || '')) safe(() => dress(m, 'beast'));
    return r;
  };

  // ---- films: after the faces, before the film's shaders are prepared ----
  function film(S) {
    HK.value.set(1, 1);
    const cls = S.cls;
    for (const [A, who] of [[S.champ, 'hero_' + cls], [S.lyra, 'npc_film']]) if (A && A.model) {
      let hero = null; each(A.model, (m) => { const h = /^Ashenvale_(\w+)$/.exec(m.name || ''); if (h) hero = 'hero_' + h[1]; });
      if (hero && window.CR_TOON && CR_TOON.picOn && CR_TOON.picOn(hero.slice(5))) continue;                 // she wears her own artwork
      person(A.model, hero || who);
    }
  }
  function hookFilms() {
    const F = window.CR_FILM_FACES; if (!F || F._hp || !F.attach) return;
    F._hp = true; const a = F.attach;
    F.attach = async function (S) { const r = await a.apply(this, arguments); safe(() => film(S)); return r; };
  }
  hookFilms(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hookFilms); else setTimeout(hookFilms, 0);

  window.CR_HEROPBR = { arm, dress, weapon, person, film, HK, masks, hookFilms };
})();
