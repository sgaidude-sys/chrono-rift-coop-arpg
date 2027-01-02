/* =============================================================================
 * Chrono-Rift  -  ARMOUR LOOKS
 *
 *  A heroine's outfit shows how good her armour is. Five looks per heroine: the cloth, the metal and the trim take new
 *  colours in her own shader (mmo_toon.js), and pieces of plate ride on her bones. The first look is the dress as it is.
 *  Which one she wears comes from her chest armor, or from the wardrobe (mmo_weaponlooks.js: 'Armor_<class>'). A look is
 *  fetched the first time somebody wears it; until it is in she keeps the one she has. ?looks=0 = the dresses only
 * ============================================================================= */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.CR_TOON || q.get('looks') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype;
  // [main cloth, second cloth, metal, trim, lining, how pale the light side of the main cloth gets, how strongly the trim shines by itself]
  const DYE = {
    vanguard: [null, null,
      ['#2459b0', '#eef3fc', '#a9b8ca', '#e3b758', '#20407e', .5, 0],
      ['#4d2486', '#37304c', '#77728f', '#dcae55', '#1d1730', .25, 0],
      ['#a81d2a', '#fff5e4', '#e9ba57', '#f7cf62', '#5e1220', .22, 0],
      ['#0e3d50', '#e6f3f6', '#566477', '#45c6cd', '#0a2430', .4, .05]],
    berserker: [null, null,
      ['#2a5590', '#28324a', '#a9b8ca', '#d5dde8', '#1b2c4c', .4, 0],
      ['#5a2590', '#241c36', '#77728f', '#dcae55', '#1d1730', .3, 0],
      ['#f0e2c6', '#7c1722', '#e9ba57', '#f2c55a', '#5e1220', .4, 0],
      ['#14303d', '#1b232f', '#566477', '#45c6cd', '#0a2430', .4, .05]],
    ranger: [null, null,
      ['#2f6ab8', '#2a3450', '#a9b8ca', '#e3b758', '#20407e', .5, 0],
      ['#5d2f98', '#2a2140', '#77728f', '#dcae55', '#1d1730', .3, 0],
      ['#ac2230', '#4a2320', '#e9ba57', '#f7cf62', '#5e1220', .25, 0],
      ['#115060', '#18222e', '#566477', '#45c6cd', '#0a2430', .4, .05]],
    arcanist: [null, null,
      ['#2453a6', '#33507f', '#a9b8ca', '#e3b758', '#20407e', .6, 0],
      ['#641d72', '#34183f', '#77728f', '#dcae55', '#1d1730', .45, 0],
      ['#f2e7d2', '#8c1c28', '#e9ba57', '#f2c55a', '#5e1220', .5, 0],
      ['#10304a', '#122535', '#566477', '#45c6cd', '#0a2430', .5, .05]]
  };
  const BACK = .02;
  const REF = { vanguard: [.30, .86, .60], berserker: [.28, .24, .32], ranger: [.36, .25, .5], arcanist: [.27, .32, .5] };   // how light main cloth, second cloth and metal are in the picture
  const hex = (v, h, w) => { const n = parseInt(h.slice(1), 16); v.set((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, w); };
  const maps = {};
  const map = (cls) => maps[cls] || (maps[cls] = new Promise((r) => new THREE.TextureLoader().load('assets/models/heroes/surf/hero_' + cls + '_dye.webp?v=2', (t) => { t.flipY = false; r(t); }, undefined, () => { delete maps[cls]; r(null); })));
  async function dye(ent, cls, t) {
    const D = DYE[cls] && DYE[cls][t], M = D && await map(cls), b = ent.glbNode && CR_TOON.bodyOf(ent.glbNode), u = b && [].concat(b.material)[0]._dye; if (!u) return false;
    if (!D || !M) { u.arG.value.w = 0; return !D; }
const R = REF[cls]; u.arM.value = M; hex(u.arC.value, D[0], D[5]); hex(u.arW.value, D[1], R[1]); hex(u.arG.value, D[2], R[2]); hex(u.arT.value, D[3], D[6]); hex(u.arL.value, D[4], R[0]);
    return true;
  }
  // ---- the pieces: one mesh on her own skeleton, one draw and one line round it ----
  const packs = {};
  const pack = (cls, t) => packs[cls + t] || (packs[cls + t] = fetch('assets/models/heroes/armor/' + cls + '_' + t + '.bin?v=2').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(open).catch(() => { delete packs[cls + t]; return null; }));
  function open(buf) {
    const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), n = H.v; let o = 4 + hl;
    const P = new Int16Array(buf, o, n * 3); o += n * 6; const I = new Uint16Array(buf, o, H.i); o += H.i * 2; const N = new Int8Array(buf, o, n * 3); o += n * 3; const M = new Uint8Array(buf, o, n); o += n; const B = new Uint8Array(buf, o, n * 2); o += n * 2; const W = new Uint8Array(buf, o, n);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), k = new Float32Array(n * 2), sw = new Float32Array(n * 4), hN = new Float32Array(n * 3), at = new Map(), of = new Int32Array(n);
    for (let i = 0; i < n * 3; i++) { pos[i] = P[i] / 32767 * H.s; nor[i] = N[i] / 127; }
    for (let i = 0; i < n; i++) {
      const c = H.pal[M[i]]; col.set(c.slice(0, 3), i * 3); k[i * 2] = c[3]; k[i * 2 + 1] = c[4]; sw[i * 4] = W[i] / 255; sw[i * 4 + 1] = 1 - W[i] / 255;
      const q = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; let f = at.get(q); if (f === undefined) at.set(q, f = i); of[i] = f; for (let a = 0; a < 3; a++) hN[f * 3 + a] += nor[i * 3 + a];
    }
    for (let i = 0; i < n; i++) if (of[i] !== i) for (let a = 0; a < 3; a++) hN[i * 3 + a] = hN[of[i] * 3 + a];
    const g = new THREE.BufferGeometry(), A = (name, a, z) => g.setAttribute(name, new THREE.BufferAttribute(a, z));
    A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('aK', k, 2); A('hN', hN, 3); A('skinWeight', sw, 4); g.setIndex(new THREE.BufferAttribute(I, 1));
    return { g, B, bones: H.bones };
  }
  let mat = null;
  function plate() {
    if (mat) return mat;
    const m = mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: .35, skinning: true }); m.name = 'Armor';
    m.onBeforeCompile = (s) => {
      CR_TOON.ground(s, m);
      s.vertexShader = 'attribute vec2 aK;varying vec2 vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;');
      s.fragmentShader = 'varying vec2 vK;\n' + s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=vK.x;diffuseColor.rgb*=1.+.65*vK.x;totalEmissiveRadiance+=diffuseColor.rgb*vK.y*.55;');
    };
    m.customProgramCacheKey = () => 'armorlook'; return CR_TOON.paint(m);
  }
  async function wear(g, ent, cls, t) {
    ent._arWant = t; const K = t > 1 ? (await Promise.all([pack(cls, t), map(cls)]))[0] : null; if (ent._arWant !== t) return true; const ok = await dye(ent, cls, t) && (t < 2 || !!K); if (ent._arWant !== t) return true;   // colours and pieces change together
    const bd = ent.glbNode && CR_TOON.bodyOf(ent.glbNode); if (bd) for (const o of bd.parent.children) if (o.name === 'Ink' && o.material._back && o.geometry.attributes.position === bd.geometry.attributes.position) o.material._back.value = t > 1 ? BACK : 0;   // inside a pale skirt the line would show as a black patch
    for (const o of ent._arOn || []) if (o.parent) o.parent.remove(o); ent._arOn = null;
    const b = K && ent.glbNode && CR_TOON.bodyOf(ent.glbNode); if (!b) return ok;
    if (!K.g.attributes.skinIndex) { const ix = K.bones.map((n) => Math.max(0, b.skeleton.bones.findIndex((x) => x.name === n))), n = K.B.length / 2, a = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = ix[K.B[i * 2]]; a[i * 4 + 1] = ix[K.B[i * 2 + 1]]; } K.g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); }
    const m = new THREE.SkinnedMesh(K.g, plate()); m.name = 'Armor'; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = b.receiveShadow;
    m.bind(b.skeleton, b.bindMatrix); m.bindMatrixInverse.copy(b.bindMatrixInverse); m.position.copy(b.position); m.quaternion.copy(b.quaternion); m.scale.copy(b.scale); b.parent.add(m); CR_TOON.after(m, b);
    const L = CR_TOON.outline(m); ent._arOn = L ? [m, L] : [m]; return true;
  }
  // twice a second for everyone in sight: is she wearing what she should? A new body (a rebuilt model) is dressed again
  GP.armorSee = function (ent) {
    const cls = ent && ent.classId, W = window.CR_WLOOK; if (!W || !DYE[cls] || !ent.glbNode || (ent !== this.player && !(this.remotePeers && this.remotePeers.get(ent.id) === ent))) return;
    const now = performance.now(); if (ent._arNo > now) return;
    if (ent._arG !== ent.glbNode || !ent._arB || !ent._arB.parent) { ent._arG = ent.glbNode; ent._arB = CR_TOON.bodyOf(ent.glbNode); ent._arM = null; }
    const b = ent._arB, m = b && [].concat(b.material)[0]; if (!m || !m._dye) return;
    const t = W.tierOf(this, ent, 'Armor_' + cls) || 1; if (ent._arT === t && ent._arM === m) return;
    if (t < 2 && !(ent._arT > 1)) { ent._arT = t; ent._arM = m; return; }      // today's dress: nothing to fetch, nothing to change
    ent._arT = t; ent._arM = m;
    wear(this, ent, cls, t).then((ok) => { if (!ok && ent._arT === t) { ent._arT = 0; ent._arNo = performance.now() + 20000; } });
  };
  // a returning hero: her look is on its way while the loading screen is still up. A new hero has nothing to fetch
  const load = GP.loadMMOState;
  if (load) GP.loadMMOState = function (cls) {
    const r = load.apply(this, arguments);
    try { const c = cls || this.player.classId, t = DYE[c] ? CR_WLOOK.tierOf(this, this.player, 'Armor_' + c) : 1; if (t > 1) { pack(c, t); map(c); } } catch (e) { /* she is dressed once she stands in the world */ }
    return r;
  };
  window.CR_ARMORLOOK = { DYE, dye, wear, pack, plate };
})();
