/* =============================================================================
 * Chrono-Rift — grounding & instanced-prop culling
 *
 *  1) Soft contact shadows: blurred ambient-occlusion "blob" decals that hug the
 *     terrain (lifted per-vertex by the shared heightmap hook) under trees,
 *     rocks and every character. Two draw calls total:
 *       - props:      one InstancedMesh filled from the same per-chunk blocks
 *                     as the props themselves (static, culled with them)
 *       - characters: one InstancedMesh refreshed each frame (hero, allies,
 *                     party, visible monsters, nearby NPCs); shrinks and fades
 *                     while airborne so jumps read clearly.
 *  2) Smooth frustum culling for the instanced props/foliage: props are cached
 *     per 64 m chunk as ready-made matrix/colour blocks. Each frame the visible
 *     chunk set is tested against the camera frustum (with a generous margin so
 *     nothing ever pops at the screen edge; chunks near the hero always stay in
 *     for the shadow map). Only when that set changes are the blocks memcpy'd
 *     into the instance buffers and the used range uploaded.
 * ============================================================================= */
(function () {
  'use strict';
  const M = window.MMO;
  const W = M.WORLD;

  // decal radius per prop type (metres at scale 1) and darkness
  // radii reach well past each prop's footprint so the soft falloff shows around it
  const AO_PROPS = {
    tree0: [3.5, 0.6], tree1: [3.5, 0.6], tree2: [3.5, 0.6], tree3: [3.5, 0.6], oak: [3.4, 0.6],
    pine: [2.9, 0.55], snowpine: [2.9, 0.55], deadtree: [2.2, 0.5],
    rock: [1.9, 0.55], boulder: [3.3, 0.6], mushroom: [1.2, 0.4], cactus: [1.4, 0.45], pillar: [1.9, 0.5],
    crystal: [1.6, 0.4], icespike: [1.6, 0.45], lavarock: [1.8, 0.45], grave: [1.4, 0.45], bones: [1.2, 0.35],
    pylon: [1.8, 0.5]
  };
  const SHADOW_KEEP = 56;      // m: chunks this close always render (they cast into the shadow map)
  const MARGIN = 12;           // m: frustum margin -> no popping at screen edges

  // Full detail around both the player and the cinematic camera. Keep a
  // shadow-casting belt beyond them and use a wider exit radius to prevent
  // rapid switching when the player stops near a boundary.
  function treeLevel(x, z, focus, prev) {
    const dx = x - focus.x, dz = z - focus.z;
    const cx = x - focus.cx, cz = z - focus.cz;
    const d2 = dx*dx + dz*dz;
    if (d2 < (prev === 1 ? 40*40 : 34*34) ||
        cx*cx + cz*cz < (prev === 1 ? 32*32 : 26*26)) return 1;
    return d2 < (prev === 3 ? 56*56 : 62*62) ? 2 : 3;
  }

  // Sculpted rock, crystal, cactus and bone (mmo_ruins.js): each piece carries its own two distances, taken from how
  // far its lighter versions stray from the real one, so a switch never moves an edge by a pixel. A bigger copy keeps
  // its detail for longer, and so does a long lens. Weak machines draw fewer pixels and may switch sooner.
  function pieceLevel(m, at, focus, prev, bands) {
    const dx = m[at+12] - focus.cx, dz = m[at+14] - focus.cz;
    const s = Math.hypot(m[at], m[at+1], m[at+2]) * focus.reach, d = Math.sqrt(dx*dx + dz*dz);
    if (d < bands[0] * s * (prev === 1 ? 1.12 : 1)) return 1;
    return d < Math.max(prev === 3 ? 58 : 62, bands[1] * s * (prev === 3 ? .9 : 1)) ? 2 : 3;   // the lightest never casts: it starts past the shadow map
  }

  function uploadInstances(inst, n) {
    inst.count = n;
    if (!n) return;
    const ma = inst.instanceMatrix, ca = inst.instanceColor;
    ma.updateRange.offset = 0;
    ma.updateRange.count = n * 16;
    ma.needsUpdate = true;
    if (ca) {
      ca.updateRange.offset = 0;
      ca.updateRange.count = n * 3;
      ca.needsUpdate = true;
    }
  }

  function streamTrees(key, batches, list, sig, focus, dirty) {
    // Only repack on visibility or band changes. Cache the last level in the
    // chunk, never on the game-world prop used for collision and regrowth.
    for (let i = 0; i < list.length; i++) {
      const block = sig[i] && list[i].blocks[key];
      if (!block) continue;
      const levels = block.levels || (block.levels = new Uint8Array(block.n));
      for (let j = 0; j < block.n; j++) {
        const at = j*16, level = batches.bands ? pieceLevel(block.m, at, focus, levels[j], batches.bands)
          : treeLevel(block.m[at+12], block.m[at+14], focus, levels[j]);
        if (levels[j] !== level) { levels[j] = level; dirty = true; }
      }
    }
    if (!dirty) return;
    for (const mesh of batches) mesh.count = 0;
    for (let i = 0; i < list.length; i++) {
      const block = sig[i] && list[i].blocks[key];
      if (!block) continue;
      for (let j = 0; j < block.n; j++) {
        const mesh = batches[block.levels[j]-1];
        if (mesh.count >= mesh.instanceMatrix.count) continue;
        const n = mesh.count++, ma = mesh.instanceMatrix.array, ca = mesh.instanceColor.array;
        for (let k = 0; k < 16; k++) ma[n*16+k] = block.m[j*16+k];
        for (let k = 0; k < 3; k++) ca[n*3+k] = block.c[j*3+k];
      }
    }
    for (const mesh of batches) uploadInstances(mesh, mesh.count);
    if (batches.shade) batches.shade.count = batches[0].count;   // same matrices, lighter shape, shadow map only
  }

  function updateTownTrees(game, focus) {
    // Town destruction stores the original matrix slot. Switch the whole
    // small grove together instead of moving those slots between meshes.
    if (!game.townDecor) return;
    for (const mesh of game.townDecor) {
      const src = game.propInst[mesh.userData.townDecorKey];
      if (!src?.treeBatches || src.treeBatches.bands) continue;
      let level = 3;
      for (const p of mesh.userData.townDecorList) {
        level = Math.min(level, treeLevel(p.x, p.z, focus, mesh.treeLevel));
        if (level === 1) break;
      }
      mesh.treeLevel = level;
      mesh.geometry = src.treeBatches[level-1].geometry;
      mesh.castShadow = level !== 3 && src.castShadow;
    }
  }

  // The visible ground is a piecewise-linear triangle grid (mmo_terrain.js, 1100 m /
  // 300 segments, PlaneGeometry split). Decals rebuild that exact surface so they
  // sit ON the rendered ground on slopes too (the smooth heightmap can be 20-50 cm off).
  const AO_VERT = `
    #include <common>
    #include <fog_pars_vertex>
    __TERRAIN__
    uniform float uGroundStep;
    varying vec2 vUv;
    varying float vStr;
    float groundH(vec2 xz) {
      // Shipwreck Cove has a separate, finer height grid.
      if (uTerrAltOn > 0.5) return terrainHeightAt(xz);
      if (uTerrOn < 0.5) return 0.0;
      vec2 g = xz / uGroundStep;
      vec2 c0 = floor(g);
      vec2 f = g - c0;
      vec2 p0 = c0 * uGroundStep;
      float h00 = terrSample(p0).r;
      float h10 = terrSample(p0 + vec2(uGroundStep, 0.0)).r;
      float h01 = terrSample(p0 + vec2(0.0, uGroundStep)).r;
      float h11 = terrSample(p0 + vec2(uGroundStep)).r;
      return (f.x + f.y <= 1.0)
        ? h00 + f.x * (h10 - h00) + f.y * (h01 - h00)
        : h11 + (1.0 - f.x) * (h01 - h11) + (1.0 - f.y) * (h10 - h11);
    }
    void main() {
      vUv = uv * 2.0 - 1.0;
      #ifdef USE_INSTANCING_COLOR
        vStr = instanceColor.r;
      #else
        vStr = 1.0;
      #endif
      #ifdef USE_INSTANCING
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      #else
        vec4 wp = modelMatrix * vec4(position, 1.0);
      #endif
      wp.y = groundH(wp.xz) + 0.03;
      vec4 mvPosition = viewMatrix * wp;
      mvPosition.xyz += normalize(-mvPosition.xyz) * 0.06;   // tiny pull toward the camera vs z-fighting
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const AO_FRAG = `
    uniform vec3 uTint;
    uniform float uStrength;
    varying vec2 vUv;
    varying float vStr;
    #include <fog_pars_fragment>
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      // wide soft penumbra + a tighter, darker core right at the contact point
      float a = (1.0 - smoothstep(.02, 1.0, r)) * .55
              + (1.0 - smoothstep(.0, .48, r)) * .45;
      a *= vStr * uStrength;
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogF = 1.0 - exp(-fogDensity * fogDensity * fogDepth * fogDepth);
        #else
          float fogF = smoothstep(fogNear, fogFar, fogDepth);
        #endif
        a *= 1.0 - fogF;
      #endif
      gl_FragColor = vec4(uTint, a);
    }`;

  function makeAOMaterial(strength, groundStep) {
    const TU = window.TERRAIN_UNIFORMS || {};
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, THREE.UniformsLib.fog, TU, {
        uTint: { value: new THREE.Color(.009, .013, .022) },
        uStrength: { value: strength },
        uGroundStep: { value: groundStep }
      }),
      vertexShader: AO_VERT.replace('__TERRAIN__', window.TERRAIN_GLSL || 'uniform float uTerrOn, uTerrAltOn; float terrainHeightAt(vec2 p){return 0.;} vec4 terrSample(vec2 p){ return vec4(0.0); }'),
      fragmentShader: AO_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4
    });
    mat.userData.noTerrain = true;   // heights are computed above
    return mat;
  }

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld };
  const _frustum = new THREE.Frustum();
  const _pm = new THREE.Matrix4();
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _fork = new THREE.Quaternion(), _alongZ = new THREE.Vector3(0, 0, 1);
  const _c = new THREE.Color();

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      this.initGrounding();
    },

    initGrounding() {
      // shared decal quad (4x4 grid so it bends with slopes)
      const geo = new THREE.PlaneGeometry(2, 2, 6, 6);
      const step = this._groundStep || (1100 / 300);
      geo.rotateX(-Math.PI / 2);
      this._aoGeo = geo;
      // props: lives in propInst so streaming/culling fill it with everything else
      const pAO = new THREE.InstancedMesh(geo, makeAOMaterial(0.62, step), 6000);
      pAO.setColorAt(0, new THREE.Color(1, 1, 1));
      pAO.count = 0;
      pAO.frustumCulled = false;
      pAO.castShadow = false;
      pAO.receiveShadow = false;
      pAO.renderOrder = 0;
      pAO.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(pAO);
      if (this.propInst) this.propInst._ao = pAO;
      this.propAO = pAO;
      // characters: refreshed every frame
      const cAO = new THREE.InstancedMesh(geo, makeAOMaterial(0.72, step), 256);
      cAO.setColorAt(0, new THREE.Color(1, 1, 1));
      cAO.count = 0;
      cAO.frustumCulled = false;
      cAO.castShadow = false;
      cAO.receiveShadow = false;
      cAO.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(cAO);
      this.charAO = cAO;
      this._chunkCache = new Map();
      this._propChunkKey = '';
    },

    // ---- per-chunk prop blocks ------------------------------------------------
    buildPropChunkBlock(cx, cz, far) {
      const ch = this.worldGen.chunk(cx, cz);
      const lists = {};
      const add = (t, mat, col) => {
        let L = lists[t];
        if (!L) L = lists[t] = { m: [], c: [] };
        for (let i = 0; i < 16; i++) L.m.push(mat.elements[i]);
        L.c.push(col.r, col.g, col.b);
      };
      let hMin = Infinity, hMax = -Infinity, tall = 14;
      for (let k = 0; k < ch.props.length; k++) {
        const p = ch.props[k];
        if (p._sliced) continue;
        if (far && p.t !== 'ridge' && p.t !== 'mesa') continue;
        const pk = this.propKeyFor ? this.propKeyFor(p) : ((p.t === 'oak' && this.treeVariants) ? this.treeVariants[Math.min(this.treeVariants.length - 1, Math.floor(p.c * this.treeVariants.length))] : p.t);
        if (!this.propInst[pk]) continue;
        _p.set(p.x, 0, p.z);
        _q.setFromAxisAngle(_up, p.r);
        if (p.t === 'ridge') _s.set(p.s, p.s * (1.2 + p.c * 0.9), p.s); else _s.set(p.s, p.s, p.s);
        _m.compose(_p, _q, _s);
        const zid = this.worldGen.zones[p.zone].id;
        const T = this._propTints;
        const tint = (T.byZone[zid] && T.byZone[zid][p.t]) || T.def[p.t] || 0xffffff;
        if (p.t === 'flower') _c.setHex(T.flowers[Math.floor(p.c * T.flowers.length)]);
        else _c.setHex(tint).multiplyScalar(0.86 + p.c * 0.28);
        add(pk, _m, _c);
        // Coppiced maples fork from one root. Put the smaller stem in the same
        // LOD stream as its parent so both vanish on cleave and regrow together.
        if (zid === 'whisperwood' && pk === 'env_oak0' && p.c > .23 && p.c < .45 && p.s > 1.55 && this.propInst[pk].treeBatches) {
          _q.setFromAxisAngle(_up, p.r + 1.9).multiply(_fork.setFromAxisAngle(_alongZ, .30 + .35 * p.c));
          _s.setScalar(p.s * .72);
          _m.compose(_p, _q, _s);
          add(pk, _m, _c.multiplyScalar(.82));
        }
        const ao = AO_PROPS[pk] || AO_PROPS[p.t];
        if (ao && this.propAO) {
          const r = ao[0] * p.s;
          _s.set(r, 1, r);
          _q.identity();
          _m.compose(_p, _q, _s);
          _c.setRGB(ao[1], 0, 0);
          add('_ao', _m, _c);
        }
        if (p.t === 'ridge' || p.t === 'mesa') tall = Math.max(tall, 40 * p.s);
        else if (p.s > 2 && (p.t === 'oak' || p.t === 'pine')) tall = Math.max(tall, 7 * p.s);
      }
      // vertical extent from the terrain under the chunk
      const cs = W.chunk;
      const tv = this.terrainVisualHeight ? (x, z) => this.terrainVisualHeight(x, z) : () => 0;
      for (let i = 0; i <= 2; i++) {
        for (let j = 0; j <= 2; j++) {
          const h = tv(cx * cs + i * cs / 2, cz * cs + j * cs / 2);
          hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
        }
      }
      const blocks = {};
      let total = 0;
      Object.keys(lists).forEach((t) => {
        blocks[t] = { m: new Float32Array(lists[t].m), c: new Float32Array(lists[t].c), n: lists[t].c.length / 3 };
        total += blocks[t].n;
      });
      const box = new THREE.Box3(
        new THREE.Vector3(cx * cs - MARGIN, hMin - MARGIN, cz * cs - MARGIN),
        new THREE.Vector3((cx + 1) * cs + MARGIN, hMax + tall + MARGIN, (cz + 1) * cs + MARGIN)
      );
      return { cx, cz, far, blocks, box, total, mid: new THREE.Vector2((cx + 0.5) * cs, (cz + 0.5) * cs) };
    },

    // Replaces mmo_world's version: chunk set changes -> refresh list; every frame -> cull
    updatePropStreaming(force = false) {
      if (!this.propInst || !this._chunkCache) return;
      if (force || !this._propChunkKey || this._propChunkKey !== this.propChunkKey()) {
        for (const _ of this.buildPropRows(force)) { /* synchronous gameplay update */ }
      }
      this.cullPropChunks();
    },
    propChunkKey() {
      const p = this.player.pos, cs = W.chunk;
      return Math.floor(p.x / cs) + ',' + Math.floor(p.z / cs) + (this.treeVariants ? 't' : '');
    },
    async preparePropRows(paint) {
      if (!this.propInst || !this._chunkCache || !this.player || this._propChunkKey) return;
      let start = performance.now();
      for (const _ of this.buildPropRows(false)) {
        if (performance.now() - start < 7) continue;
        await paint();
        start = performance.now();
      }
    },
    *buildPropRows(force) {
      if (!this._propTints) this._propTints = this.propTintTables ? this.propTintTables() : { byZone: {}, def: {}, flowers: [0xffffff] };
      const cs = W.chunk;
      const pcx = Math.floor(this.player.pos.x / cs);
      const pcz = Math.floor(this.player.pos.z / cs);
      const key = this.propChunkKey();
      if (force || this._propChunkKey === '') this._chunkCache.clear();
      const R = this._propNear || 3, RR = 6;
      const list = [];
      for (let dx = -RR; dx <= RR; dx++) {
        for (let dz = -RR; dz <= RR; dz++) {
          const far = Math.abs(dx) > R || Math.abs(dz) > R;
          const ck = (pcx + dx) + ',' + (pcz + dz) + (far ? 'f' : 'n');
          let blk = this._chunkCache.get(ck);
          if (!blk) {
            blk = this.buildPropChunkBlock(pcx + dx, pcz + dz, far);
            this._chunkCache.set(ck, blk);
          }
          if (blk.total) list.push(blk);
        }
        yield;
      }
      if (this._chunkCache.size > 600) {               // bound memory: keep only the active set
        const keep = new Set(list);
        for (const [k, v] of this._chunkCache) if (!keep.has(v)) this._chunkCache.delete(k);
      }
      this._propChunkKey = key;
      this._propChunks = list;
      this._propVisSig = null;
    },

    refreshPropChunk(cx, cz, deferCull = false) {
      if (!this._chunkCache || !this._propChunks) return;
      ['n', 'f'].forEach((suf) => {
        const ck = cx + ',' + cz + suf;
        if (!this._chunkCache.has(ck)) return;
        const far = suf === 'f';
        const blk = this.buildPropChunkBlock(cx, cz, far);
        this._chunkCache.set(ck, blk);
        const idx = this._propChunks.findIndex((b) => b.cx === cx && b.cz === cz && b.far === far);
        if (idx >= 0) this._propChunks[idx] = blk;
      });
      this._propVisSig = null;
      if (!deferCull) this.cullPropChunks();
    },

    cullPropChunks() {
      const list = this._propChunks;
      if (!list) return;
      const cam = this.camera;
      cam.updateMatrixWorld();
      _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_pm);
      const px = this.player.pos.x, pz = this.player.pos.z;
      let sig = this._visBits || (this._visBits = []);
      // A rotating camera can expose a single distant rock cluster. Only
      // repack the instance streams that gained or lost a contributing block.
      // A rebuild, regrowth or chunk-list change still invalidates every stream.
      const rebuild = !this._propVisSig || sig.length !== list.length;
      const dirty = this._dirtyProps || (this._dirtyProps = new Set());
      // A padded chunk intersecting the camera contributes every prop.
      // Behind the camera preserve the entire shadow belt, except for
      // small ground cover that never casts into the shadow map.
      const cover = this._coverTypes || (this._coverTypes = new Set());
      if (rebuild) {
        cover.clear();
        for (const type in this.propInst) {
          if (/^(?:env_)?(?:flower|bush|mushroom)\d*$/.test(type) &&
              !this.propInst[type].castShadow && !this.propInst[type].userData?.envShadow &&
              !this.propInst[type].treeBatches) cover.add(type);
        }
      }
      dirty.clear();
      let changed = rebuild;
      if (sig.length !== list.length) sig.length = list.length;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const dx = Math.max(Math.abs(b.mid.x - px) - W.chunk / 2, 0), dz = Math.max(Math.abs(b.mid.y - pz) - W.chunk / 2, 0);
        const vis = _frustum.intersectsBox(b.box) ? 2 :
          (dx * dx + dz * dz < SHADOW_KEEP * SHADOW_KEEP ? 1 : 0);
        if (sig[i] !== vis) {
          const was = sig[i];
          sig[i] = vis;
          changed = true;
          if (!rebuild) for (const type in b.blocks) {
            if (cover.has(type) ? (was === 2 || vis === 2) : (!was || !vis)) dirty.add(type);
          }
        }
      }
      const f = this._treeFocus, cp = cam.position;
      const reach = Math.max(1, .5 / Math.tan((cam.fov || 50) * Math.PI / 360)) * (this._ultraLow ? .5 : this.gfxQuality === 'low' ? .7 : 1);
      if (!changed && f && Math.abs(f.reach - reach) < .04 && Math.abs(px-f.x) < 1.5 && Math.abs(pz-f.z) < 1.5 &&
          Math.abs(cp.x-f.cx) < 1.5 && Math.abs(cp.z-f.cz) < 1.5) return;
      const focus = f || (this._treeFocus = {});
      focus.x = px; focus.z = pz; focus.cx = cp.x; focus.cz = cp.z; focus.reach = reach;
      updateTownTrees(this, focus);
      this._propVisSig = true;
      // rebuild instance buffers from the visible blocks (memcpy, upload used range only)
      const types = Object.keys(this.propInst);
      for (let ti = 0; ti < types.length; ti++) {
        const t = types[ti];
        const inst = this.propInst[t];
        const repack = rebuild || dirty.has(t);
        if (inst.treeBatches) {
          streamTrees(t, inst.treeBatches, list, sig, focus, repack);
          continue;
        }
        if (!repack) continue;
        const cap = inst.instanceMatrix.count;
        const MA = inst.instanceMatrix.array, CA = inst.instanceColor ? inst.instanceColor.array : null;
        const threshold = cover.has(t) ? 2 : 1;
        let n = 0;
        for (let i = 0; i < list.length && n < cap; i++) {
          if (sig[i] < threshold) continue;
          const blk = list[i].blocks[t];
          if (!blk) continue;
          const take = Math.min(blk.n, cap - n);
          MA.set(take === blk.n ? blk.m : blk.m.subarray(0, take * 16), n * 16);
          if (CA) CA.set(take === blk.n ? blk.c : blk.c.subarray(0, take * 3), n * 3);
          n += take;
        }
        uploadInstances(inst, n);
      }
    },

    // ---- characters' contact shadows (every frame) ----------------------------
    updateCharacterAO() {
      const ao = this.charAO;
      if (!ao) return;
      const cap = ao.instanceMatrix.count;
      const MA = ao.instanceMatrix.array, CA = ao.instanceColor.array;
      const p0 = this.player.pos;
      let n = 0;
      const put = (x, y, z, r, str) => {
        if (n >= cap) return;
        const air = Math.max(0, y || 0);
        const k = 1 / (1 + air * 0.9);                       // fade + shrink while airborne
        const rr = r * (0.75 + 0.25 * k);
        const o = n * 16;
        MA[o] = rr; MA[o + 1] = 0; MA[o + 2] = 0; MA[o + 3] = 0;
        MA[o + 4] = 0; MA[o + 5] = 1; MA[o + 6] = 0; MA[o + 7] = 0;
        MA[o + 8] = 0; MA[o + 9] = 0; MA[o + 10] = rr; MA[o + 11] = 0;
        MA[o + 12] = x; MA[o + 13] = 0; MA[o + 14] = z; MA[o + 15] = 1;
        CA[n * 3] = str * k; CA[n * 3 + 1] = 0; CA[n * 3 + 2] = 0;
        n++;
      };
      const near = (e, d) => { const dx = e.pos.x - p0.x, dz = e.pos.z - p0.z; return dx * dx + dz * dz < d * d; };
      const hero = this.player;
      if (hero.meshRoot?.visible && !hero.dead) {
        put(p0.x, p0.y, p0.z, .87, .86);
        // Previous rendered pose, no skeleton update or scene traversal per frame.
        // Ignore stale matrices on spawn/warp, lifted feet, riders and jump arcs.
        const feet = hero._contactFeet;
        if (feet && !hero.mounted && p0.y < .25) {
          for (let i = 0; i < feet.length; i++) {
            const f = feet[i].matrixWorld.elements;
            const dx = f[12]-p0.x, dz = f[14]-p0.z;
            if (dx*dx+dz*dz > 1.15 || f[13] > .38) continue;
            const strength = Math.min(.92, (.38-f[13])*3.8);
            put(f[12], 0, f[14], .255, strength);
          }
        }
      }
      for (let i = 0; i < this.aiAllies.length; i++) { const a = this.aiAllies[i]; if (a.pos && a.meshRoot?.visible !== false && near(a, 60)) put(a.pos.x, a.pos.y, a.pos.z, 0.85, 1.0); }
      if (this.remotePeers) this.remotePeers.forEach((pp) => { if (pp.pos && pp.meshRoot && pp.meshRoot.visible && near(pp, 60)) put(pp.pos.x, pp.pos.y, pp.pos.z, 0.85, 1.0); });
      const ms = this.monsters;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        if (!m.meshRoot || !m.meshRoot.visible || !near(m, 55)) continue;
        const h = m.desiredHeight || 1.8;
        const r = Math.min(5.5, Math.max(0.55, h * 0.36 * (m.isBoss ? 1.15 : 1)));
        const str = m.dead ? Math.max(0, 1 + (m.deathTimer || 0)) * 0.8 : 0.9;
        if (str > 0.02) put(m.pos.x, m.hover || 0, m.pos.z, r, str);
      }
      if (this.townNPCs) {
        for (let i = 0; i < this.townNPCs.length; i++) {
          const npc = this.townNPCs[i];
          if (npc.meshRoot && npc.meshRoot.visible && near(npc, 45)) put(npc.pos.x, 0, npc.pos.z, 0.85, 0.9);
        }
      }
      ao.count = n;
      ao.instanceMatrix.updateRange.offset = 0;
      ao.instanceMatrix.updateRange.count = n * 16;
      ao.instanceMatrix.needsUpdate = true;
      ao.instanceColor.updateRange.offset = 0;
      ao.instanceColor.updateRange.count = n * 3;
      ao.instanceColor.needsUpdate = true;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateCharacterAO();
    }
  });
})();
