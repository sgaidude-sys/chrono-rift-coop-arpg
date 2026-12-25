/* ============================================================================
 * Chrono-Rift — loose ground cover
 *
 * Stones, bones, chips of ice, basalt and crystal lying around the hero, chosen by
 * the zone underfoot. Three instanced draws on a fixed world grid, so a stone is in
 * the same place whenever you come back. High and Medium graphics only.
 * ==========================================================================*/
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype, CELL = 1.7, STEP = 3.4;
  const CFG = { high: { r: 30, cap: 900 }, medium: { r: 19, cap: 380 } };
  // share: how many cells hold something; then [kind, weight, size low, size high, colours]
  const Z = {
    meadows:     [.10, ['stone', 1, .07, .2, [0x7d7a6d, 0x96917f, 0x68665c]]],
    whisperwood: [.16, ['stone', .55, .07, .24, [0x5d6455, 0x71776a, 0x4b5248]], ['stick', .45, .5, 1.1, [0x4a3626, 0x5d452f, 0x3a2b20]]],
    catacombs:   [.42, ['stone', .7, .08, .34, [0x767a74, 0x8b8d83, 0x5b6460]], ['stick', .3, .3, .62, [0xc9bf9f, 0xb3a684, 0xd8d0b6]]],
    badlands:    [.38, ['stone', .82, .07, .36, [0xb57a48, 0xc9925a, 0x94603a]], ['stick', .18, .35, .8, [0xdccfae, 0xc4b48e]]],
    frostpeak:   [.32, ['stone', .55, .08, .32, [0x8e9aa8, 0xb8c6d2, 0x6b7786]], ['shard', .45, .12, .42, [0x9fd2ea, 0xc4e8f6, 0x7ab4d6]]],
    breach:      [.36, ['stone', .55, .08, .34, [0x4a4c6b, 0x5e5d82, 0x383a55]], ['shard', .3, .1, .36, [0x7a5cd6, 0x5a7fe0, 0x9a78ea]]],
    infernal:    [.42, ['stone', .7, .08, .38, [0x3a3030, 0x4c3c38, 0x292326]], ['shard', .2, .1, .34, [0x2c2628, 0x47342e]]],
    citadel:     [.38, ['stone', .72, .08, .36, [0x5b5a70, 0x74728a, 0x474659]], ['shard', .16, .1, .34, [0x7d5cc0, 0x9a80d8]]]
  };
  const hash = (x, z, k) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const stats = { n: 0, builds: 0, ms: 0 };

  function geos() {
    const stone = new THREE.DodecahedronGeometry(1, 0), p = stone.attributes.position;
    for (let i = 0; i < p.count; i++) {                                // the same corner moves the same way in every face
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .84 + .3 * hash(Math.round(x * 50), Math.round(z * 50), Math.round(y * 50) + 3);
      p.setXYZ(i, x * k * 1.12, Math.max(-.25, y * k * .62), z * k * .9);
    }
    stone.computeVertexNormals();
    const shard = new THREE.ConeGeometry(.3, 1.5, 5, 1); shard.translate(0, .55, 0);
    const stick = new THREE.CylinderGeometry(.045, .065, 1, 5, 2), s = stick.attributes.position;
    for (let i = 0; i < s.count; i++) if (Math.abs(s.getY(i)) < .1) s.setX(i, s.getX(i) + .025);
    stick.rotateZ(Math.PI / 2); stick.translate(0, .05, 0); stick.computeVertexNormals();
    return { stone, shard, stick };
  }
  function init(g) {
    const S = { m: {}, x: 1e9, z: 1e9, q: '' }, G = geos();
    for (const k in G) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: k === 'shard' ? .32 : .93, metalness: 0, flatShading: k !== 'stick' });
      if (k === 'shard') mat.emissive.setHex(0x0c0c14);
      if (window.CR_PBR) CR_PBR.detail(mat, k === 'stick' ? 'grain' : 'stone', { scale: k === 'stick' ? 5 : 1.1, strength: k === 'shard' ? .012 : .035 });
      const m = new THREE.InstancedMesh(G[k], mat, CFG.high.cap);
      m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = 'scatter_' + k;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      g.scene.add(m); S.m[k] = m;
    }
    return S;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  function fill(g, S, px, pz, C) {
    const t0 = performance.now(), W = g.worldGen, n = { stone: 0, shard: 0, stick: 0 }, R = Math.ceil(C.r / CELL), cx = Math.round(px / CELL), cz = Math.round(pz / CELL);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const d2 = (i * i + j * j) * CELL * CELL; if (d2 > C.r * C.r) continue;
      const ix = cx + i, iz = cz + j, roll = hash(ix, iz, 1); if (roll > .42) continue;
      // Drifts and bare spots: whole patches carry more or less
      const patch = .35 + 1.3 * hash(ix >> 2, iz >> 2, 9), x = (ix + (hash(ix, iz, 2) - .5) * .9) * CELL, z = (iz + (hash(ix, iz, 3) - .5) * .9) * CELL;
      const zi = W.zones[W.zoneAt(x, z).i], T = zi && Z[zi.id]; if (!T || roll > T[0] * patch) continue;
      if (W.roadDist && W.roadDist(x, z) < 1.6 || Math.hypot(x, z) < 46) continue;
      const y = g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0; if (y < -1.6) continue;
      let pick = hash(ix, iz, 4), T1 = T[1]; for (let k = 1; k < T.length; k++) { T1 = T[k]; if ((pick -= T1[1]) <= 0) break; }
      const [kind, , lo, hi, cols] = T1, M = S.m[kind], many = kind === 'stick' ? 1 : 1 + (hash(ix, iz, 5) * 3.2 | 0);
      const near = d2 > C.r * C.r * .6 ? 1 - (Math.sqrt(d2) / C.r - .775) / .225 : 1;
      for (let k = 0; k < many && n[kind] < C.cap; k++) {
        const u = hash(ix, iz, 10 + k), v = hash(ix, iz, 20 + k), a = v * 6.283, off = k ? .22 + .4 * u : 0, big = k ? .45 : 1;
        const s = (lo + (hi - lo) * u * u) * big * Math.max(.05, near);
        _p.set(x + Math.cos(a) * off, kind === 'shard' ? -.06 * s : .02, z + Math.sin(a) * off);
        _e.set(kind === 'shard' ? (u - .5) * 2.4 : (u - .5) * .4, a * 2.7, kind === 'shard' ? (v - .5) * 2.4 : (v - .5) * .4);
        _s.set(s * (.8 + .5 * v), s * (.8 + .5 * u), kind === 'stick' ? s * 1.1 : s); if (kind === 'stick') { _s.y = _s.z = .8 + .5 * u; _e.x = _e.z = 0; }
        M.setMatrixAt(n[kind], _m.compose(_p, _q.setFromEuler(_e), _s));
        M.setColorAt(n[kind]++, _c.setHex(cols[(v * 7.7 | 0) % cols.length]).multiplyScalar((kind === 'stick' ? .5 : .27) + .2 * u));
      }
    }
    stats.n = 0;
    for (const k in S.m) {
      const M = S.m[k]; M.count = n[k]; stats.n += n[k]; if (!n[k]) continue;
      M.instanceMatrix.updateRange.count = n[k] * 16; M.instanceColor.updateRange.count = n[k] * 3; M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = true;
    }
    stats.builds++; stats.ms = performance.now() - t0;
  }
  const upd = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = upd.apply(this, arguments), P = this.player;
    try {
      const C = !this._ultraLow && !(this.inCove && this.inCove()) && this.isInWorld && this.worldGen && this.worldGen.zoneAt && CFG[this.gfxQuality || 'high'], S = this._gsc;
      if (!C || !P) { if (S && S.q) { S.q = ''; for (const k in S.m) S.m[k].count = 0; } return r; }
      const s = S || (this._gsc = init(this));
      if (s.q !== this.gfxQuality || Math.hypot(P.pos.x - s.x, P.pos.z - s.z) > STEP) { s.q = this.gfxQuality; s.x = P.pos.x; s.z = P.pos.z; fill(this, s, s.x, s.z, C); }
    } catch (e) { if (!stats.failed) { stats.failed = String(e); console.warn('[Scatter]', e); } }
    return r;
  };
  window.CR_SCATTER = { stats, Z, CFG };
})();
