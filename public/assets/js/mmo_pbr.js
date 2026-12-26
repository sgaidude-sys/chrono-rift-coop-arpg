/* =============================================================================
 * mmo_pbr.js — shared kit for the physically based look (whole game)
 *  CR_PBR.on          the new look is active (off on phones, ?fx=low and ?pbr=0)
 *  CR_PBR.tier(g)     0 off · 1 medium · 2 high, follows the live graphics setting
 *  CR_PBR.detail(mat, kind, { scale, strength })
 *                     fine surface relief in the mesh's own rest pose: no UVs needed, sticks to skinned
 *                     bodies, fades before it can shimmer. Three texture reads.
 *                     kinds: weave · leather · grain · metal · skin · stone
 *  CR_PBR.ibl(g)      sky light for every MeshStandardMaterial (scene.environment)
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined') return;
  const Q = new URLSearchParams(location.search);
  const touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const K = window.CR_PBR = {
    on: Q.get('pbr') !== '0' && Q.get('fx') !== 'low' && !touch,
    tier: (g) => !K.on || !g || g._ultraLow || g.gfxQuality === 'low' ? 0 : g.gfxQuality === 'medium' ? 1 : 2
  };

  // ---- tileable height tiles, made once on first use ----
  const N = 128, tiles = {};
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (u, v, f, s) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => hash((m + f) % f, (n + f) % f, s);
    return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
  };
  const cell = (u, v, f, s) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) {
      const p = (i + m + f) % f, q = (j + n + f) % f, dx = i + m + hash(p, q, s) - x, dy = j + n + hash(p, q, s + 9) - y, d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 1.6);
  };
  const T = Math.PI * 2;
  const KIND = {
    weave: (u, v) => { const x = Math.sin(u * T * 16), y = Math.sin(v * T * 16), o = (Math.floor(u * 16) + Math.floor(v * 16)) % 2; return .25 + .6 * Math.abs(o ? x : y) + .15 * noise(u, v, 32, 1); },
    leather: (u, v) => .75 * Math.sqrt(cell(u, v, 14, 2)) + .25 * noise(u, v, 24, 3),
    grain: (u, v) => .5 * noise(u, v, 16, 4) + .3 * noise(u, v, 32, 5) + .2 * noise(u, v, 64, 6),
    metal: (u, v) => .55 + .25 * noise(u, v, 8, 7) - .35 * Math.max(0, noise(u, (v + u * 3) % 1, 64, 8) - .72) * 3,
    skin: (u, v) => .7 * Math.sqrt(cell(u, v, 26, 10)) + .3 * noise(u, v, 32, 11),
    stone: (u, v) => .45 * noise(u, v, 8, 12) + .3 * noise(u, v, 24, 13) + .25 * Math.sqrt(cell(u, v, 10, 14))
  };
  K.tile = (kind) => {
    if (tiles[kind]) return tiles[kind];
    const f = KIND[kind] || KIND.grain, d = new Uint8Array(N * N * 4);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, f(x / N, y / N) * 255)); d[i + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return (tiles[kind] = t);
  };

  const PARS = `
    uniform sampler2D crDT; uniform vec2 crDS; varying vec3 crP; varying vec3 crN;
    vec3 crRelief(vec3 N, vec3 vp) {
      vec3 a = abs(crN), px = dFdx(crP) * crDS.x, py = dFdy(crP) * crDS.x, p = crP * crDS.x; vec2 q, dx, dy;
      if (a.x > a.y && a.x > a.z) { q = p.yz; dx = px.yz; dy = py.yz; } else if (a.y > a.z) { q = p.xz; dx = px.xz; dy = py.xz; } else { q = p.xy; dx = px.xy; dy = py.xy; }
      float k = crDS.y * (1.0 - smoothstep(0.03, 0.12, max(length(dx), length(dy))));
      if (k <= 0.0) return N;
      float h = texture2DGradEXT(crDT, q, dx, dy).r, hx = texture2DGradEXT(crDT, q + dx, dx, dy).r - h, hy = texture2DGradEXT(crDT, q + dy, dx, dy).r - h;
      vec3 sx = dFdx(vp), sy = dFdy(vp), g1 = cross(sy, N), g2 = cross(N, sx); float det = dot(sx, g1);
      vec3 q3 = abs(det) * N - sign(det) * k * (hx * g1 + hy * g2); float L = dot(q3, q3);
      return L > 1e-24 ? q3 * inversesqrt(L) : N;                        // edge-on or tiny triangles: no NaN pixels
    }`;
  // scale: tiles per unit of the mesh's own coordinates · strength: relief height in metres (.0005 skin, .002 cloth, .01 stone)
  K.detail = (mat, kind, o) => {
    if (!K.on || !mat || mat.userData.crDetail) return mat;
    o = o || {};
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey(), U = { crDT: { value: K.tile(kind) }, crDS: { value: new THREE.Vector2(o.scale || 4, (o.strength || .002) * (window.CR_PAINT && CR_PAINT.on ? .55 : 1)) } };
    mat.userData.crDetail = U;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      if (!r.capabilities.isWebGL2 || sh.fragmentShader.indexOf('#include <normal_fragment_maps>') < 0) return;
      sh.uniforms.crDT = U.crDT; sh.uniforms.crDS = U.crDS;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 crP; varying vec3 crN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncrP = position; crN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = crRelief(normal, -vViewPosition);');
    };
    mat.customProgramCacheKey = () => key + '|crDetail1';
    mat.needsUpdate = true;
    return mat;
  };

  // ---- sky light. First version: one soft sky, baked once. mmo_ibl.js replaces K.ibl with the living sky. ----
  K.ibl = (g) => {
    if (!K.on || K.env || !g.renderer || !g.scene) return;
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 w; void main(){ float y = normalize(w).y; vec3 c = mix(vec3(.62, .68, .72), vec3(.20, .36, .66), smoothstep(0.0, .7, y)); c = mix(c, vec3(.16, .15, .11), smoothstep(.03, -.12, y)); gl_FragColor = vec4(c * .6, 1.0);\n#include <encodings_fragment>\n}' });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m));
    const pm = new THREE.PMREMGenerator(g.renderer), tm = g.renderer.toneMapping; g.renderer.toneMapping = THREE.NoToneMapping;
    try { K.env = pm.fromScene(s, 0, .1, 50).texture; } finally { g.renderer.toneMapping = tm; pm.dispose(); m.dispose(); }
    if (!g.scene.environment) g.scene.environment = K.env;
  };
  const init = ChronoRiftCoOpGame.prototype.initMMOWorld;
  ChronoRiftCoOpGame.prototype.initMMOWorld = function () { const r = init.apply(this, arguments); try { K.ibl(this); } catch (e) { console.warn('[pbr] sky light', e); } return r; };
})();
