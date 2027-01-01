/* =============================================================================
 * Chrono-Rift — hand-made environment models (Sketchfab, CC BY 4.0)
 *
 *  Replaces procedural props with stylized, textured models while keeping the
 *  existing pipeline: world_core still decides WHERE every prop goes (and its
 *  collision circle), mmo_grounding still streams / frustum-culls the instance
 *  blocks. Each model variant is simply another instanced prop type, chosen
 *  per prop through this.propKeyFor(p) (seeded by the prop's own c value, so
 *  every client sees the same variant at the same spot).
 *
 *    broadleaf trees  -> "Stylized Low Poly Fantasy Oak Tree" (Specter_1)
 *    pines            -> 5 pines from "Free Pack - Tree" (polyone)
 *    rocks / boulders -> "Free Pack - Rocks Stylized" (polyone)
 *    bushes (new)     -> "Stylized Bush" (danielpetrov), placed by world_core
 *
 *  Each variant is fitted to the size of the procedural shape it replaces, so
 *  footprints and collisions still match. Trees and bushes sway in the wind
 *  (vertex shader, height-weighted, per-instance phase and gusts); the zone
 *  colour tint is softened so the painted textures keep their look.
 *  Credits: public/assets/models/env/CREDITS.txt
 * ============================================================================= */
(function () {
  'use strict';
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // phones: the oak is drawn ~100 times on screen, so it gets a much lighter version there
  const LOW = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
  const SET = {
    oak: { file: 'oak.glb', fitFrom: 'tree0', fit: 'height', nodes: null, sway: 0.0042, tint: 0.35, shadow: true, cap: 1800, sizeMul: 1.08, simplify: LOW ? 0.2 : 0.5 },
    pine: { file: 'pines.glb', fitFrom: 'pine', fit: 'height', nodes: ['SM_FreeTree_05', 'SM_FreeTree_08', 'SM_FreeTree_06', 'SM_FreeTree_02', 'SM_FreeTree_07'], sway: 0.0035, tint: 0.3, shadow: true, cap: 900, sizeMul: 1.12 },
    rock: { file: 'rocks.glb', fitFrom: 'rock', fit: 'blend', nodes: ['SM_Rocks_01', 'SM_Rocks_02', 'SM_Rocks_04', 'SM_Rocks_06', 'SM_Rocks_07'], sway: 0, tint: 0.55, shadow: false, cap: 1200, sizeMul: 1.0 },
    boulder: { file: 'rocks.glb', fitFrom: 'boulder', fit: 'blend', nodes: ['SM_Rocks_03', 'SM_Rocks_05', 'SM_Rocks_04'], sway: 0, tint: 0.55, shadow: true, cap: 900, sizeMul: 1.0 },
    bush: { file: 'bush.glb?v=2', fitFrom: null, size: { h: 1.15 }, fit: 'height', nodes: null, sway: 0.03, tint: 0.3, shadow: false, cap: isTouch ? 1200 : 2200, sizeMul: 1.0 }
  };
  // overhaul phase 1 (desktop): photo-real trees and rocks made in Blender from BlenderKit assets (one mesh and
  // one atlas each, see models/env/CREDITS.txt); phones keep the light stylised set. ?real=0 for the old look
  const REAL = !LOW && new URLSearchParams(location.search).get('real') !== '0';
  if (REAL) {
    Object.assign(SET.oak, { file: 'real_maple.glb?v=8', nodes: null, simplify: 0, tint: 0.18, sizeMul: 1.18, sway: 0.0028, glow: 0.12 });
    Object.assign(SET.pine, { file: 'real_pine.glb?v=3', nodes: null, tint: 0.15, sizeMul: 1.15, sway: 0.0026, glow: 0.1 });
    Object.assign(SET.rock, { file: 'painted_rocks.glb?v=1', nodes: ['S_rock1', 'S_rock2', 'S_rock3', 'S_rock4'], tint: 1, paint: true, sink: 0.28 });   // chiselled in Blender, coloured in the shader (mmo_stone.js): no pictures
    Object.assign(SET.boulder, { file: 'painted_rocks.glb?v=1', nodes: ['S_boulder1', 'S_boulder2', 'S_boulder3'], tint: 1, paint: true, sink: 0.25 });
    // photo-scanned celandine / dandelion clumps (Poly Haven CC0) replace the glowing toy flowers, and real fly agaric +
    // brown scanned mushrooms replace the toon caps; both stay instanced env props so vortex ultimates pull the flowers
    // and cleaves still slice the mushrooms like every other prop
    SET.flower = { file: 'real_flowers.glb?v=3', fitFrom: 'flower', fit: 'height', nodes: ['F_cel_a', 'F_cel_b', 'F_dan_a', 'F_dan_b'], sway: 0.06, tint: 0.08, shadow: false, cap: 2600, sizeMul: 1.5, glow: 0.12 };
    SET.mushroom = { file: 'real_mushrooms.glb?v=3', fitFrom: 'mushroom', fit: 'height', nodes: ['M_amanita', 'M_brown'], sway: 0.0005, tint: 0.12, shadow: false, cap: 1200, sizeMul: 0.44 };
  }

  // Vertex-clustering simplification: snap vertices to a grid, merge each cell into one
  // representative vertex (keeps its uv / normal), drop collapsed triangles. Grows the
  // cell until the triangle count is at or below `ratio` of the original.
  function simplifyGeometry(geo, ratio) {
    const g0 = geo.index ? geo.toNonIndexed() : geo;
    const pos = g0.attributes.position, n = pos.count, triIn = n / 3;
    g0.computeBoundingBox();
    const sz = new THREE.Vector3(); g0.boundingBox.getSize(sz);
    const diag = sz.length();
    let cell = diag * 0.004, best = null;
    for (let iter = 0; iter < 14; iter++) {
      const map = new Map(), rep = [], idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        const ix = Math.round(pos.getX(i) / cell) + 4096;
        const iy = Math.round(pos.getY(i) / cell) + 4096;
        const iz = Math.round(pos.getZ(i) / cell) + 4096;
        const k = (ix * 8192 + iy) * 8192 + iz;
        let r = map.get(k);
        if (r === undefined) { r = rep.length; rep.push(i); map.set(k, r); }
        idx[i] = r;
      }
      const tris = [];
      for (let t = 0; t < n; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        if (a !== b && b !== c && a !== c) tris.push(a, b, c);
      }
      best = { rep, tris };
      if (tris.length / 3 <= triIn * ratio) break;
      cell *= 1.35;
    }
    const out = new THREE.BufferGeometry();
    Object.keys(g0.attributes).forEach((name) => {
      const src = g0.attributes[name], isz = src.itemSize;
      const arr = new Float32Array(best.rep.length * isz);
      best.rep.forEach((vi, j) => { for (let c = 0; c < isz; c++) arr[j * isz + c] = src.array[vi * isz + c]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, isz));
    });
    out.setIndex(best.tris);
    if (!out.attributes.normal) out.computeVertexNormals();   // keep the authored (faceted) normals
    return out;
  }

  ChronoRiftCoOpGame.splitWorldInit?.('hud');
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld };
  const U = window.CR_ENV_VORTEX = window.CR_ENV_VORTEX || {
    uVortexPos: { value: new THREE.Vector4(0, 0, 0, 1) },
    uVortexCfg: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSlashLine: { value: new THREE.Vector4(0, 0, 0, 1) },
    uSlashCfg: { value: new THREE.Vector4(0, 0, 0, 0) }
  };
  U.uSlashLine = U.uSlashLine || { value: new THREE.Vector4(0, 0, 0, 1) };
  U.uSlashCfg = U.uSlashCfg || { value: new THREE.Vector4(0, 0, 0, 0) };
  U.uWindT = U.uWindT || { value: 0 };

  // Optional index-only bake from tools/bake_tree_lods.py. Share the original
  // attributes, atlas and wind shader. Only pine card positions need a copy.
  function distantGeometry(geo, data, pine) {
    if (!geo.index || geo.attributes.position.count !== data.vertices ||
        geo.index.count !== data.original) return null;
    const reduced = new THREE.BufferGeometry();
    for (const key in geo.attributes) reduced.setAttribute(key, geo.attributes[key]);
    reduced.setIndex(new THREE.BufferAttribute(data.indices, 1));
    if (pine) {
      const pos = geo.attributes.position.clone(), a = pos.array;
      // Widen the retained sprays around their centres to hold canopy coverage.
      for (let i = data.firstCard * 3; i < a.length; i += 12) {
        for (let axis = i; axis < i + 3; axis++) {
          const c = (a[axis] + a[axis+3] + a[axis+6] + a[axis+9]) * .25;
          for (let j = axis; j < axis + 12; j += 3) a[j] = c + (a[j] - c) * 1.42;
        }
      }
      reduced.setAttribute('position', pos);
    }
    return reduced;
  }

  // The broadleaf tree is grown here from the maple atlas already in real_maple.glb: a flared trunk, forking
  // limbs and a lobed dome of leaf sprays. Every leaf takes the crown's own rounded normal, so light rolls
  // over the whole tree instead of flashing card by card. About a fifth of the scanned mesh's triangles.
  function growMaple() {
    let seed = 0x2c1b3c6d;
    const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const P = [], N = [], UV = [], C = [], K = [], I = [];
    const vert = (p, n, u, v, c, k) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); UV.push(u, v); C.push(c[0], c[1], c[2]); K.push(k ? k.x : 0, k ? k.y : 0, k ? k.z : 0); return P.length / 3 - 1; };
    function limb(pts, rings, sides, radius) {
      const curve = new THREE.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(rings, false), base = P.length / 3;
      for (let i = 0; i <= rings; i++) {
        const t = i / rings, c = curve.getPoint(t);
        for (let s = 0; s <= sides; s++) {
          const a = s / sides * Math.PI * 2, n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
          const g = 0.78 + 0.3 * Math.abs(Math.sin(a * 2.5 + t * 6)), b = g * (0.62 + 0.38 * Math.min(1, c.y / 2.2));
          vert(c.clone().addScaledVector(n, radius(t, a)), n, (720 + 90 * s / sides) / 1024, (772 + 9 * (i % 2)) / 1024, [1.30 * b, 0.93 * b, 0.66 * b]);
        }
      }
      for (let i = 0; i < rings; i++) for (let s = 0; s < sides; s++) {
        const a = base + i * (sides + 1) + s, b = a + sides + 1;
        I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const fork = V(0.18, 3.5, -0.1);
    limb([V(0, -0.25, 0), V(0.1, 1.1, 0.06), V(-0.06, 2.3, 0.05), fork, V(0.05, 5.6, 0.15), V(-0.1, 7.6, 0)], 11, 9,
      (t, a) => 0.40 * (1 - 0.80 * t) * (1 + (t < 0.2 ? 1.05 * Math.pow(1 - t / 0.2, 2) * (0.65 + 0.35 * Math.cos(a * 5 + 1)) : 0)));
    // crown lobes: a tall middle, a broad uneven skirt and a few shoulders
    const lobes = [{ c: V(-0.1, 8.0, 0), r: 2.05 }, { c: V(0, 6.5, 0), r: 2.2 }];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + rnd() * 0.5, d = 2.05 + rnd() * 0.65, y = 5.0 + rnd() * 1.3;
      lobes.push({ c: V(Math.cos(a) * d, y, Math.sin(a) * d), r: 1.55 + rnd() * 0.45, limb: true });
    }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.6 + rnd() * 0.6;
      lobes.push({ c: V(Math.cos(a) * 1.7, 7.2 + rnd() * 0.7, Math.sin(a) * 1.7), r: 1.35 + rnd() * 0.3 });
    }
    lobes.forEach((l) => {
      if (!l.limb) return;
      const s = fork.clone().add(V(0, (l.c.y - 5) * 0.7 - 0.3, 0));
      limb([s, s.clone().lerp(l.c, 0.5).add(V(0, -0.22, 0)), l.c], 4, 5, t => 0.17 * (1 - 0.7 * t));
    });
    const firstCard = P.length / 3, trunkIdx = I.length, middle = V(0, 6.1, 0);
    const tiles = [[540, 12, 985, 372], [522, 398, 995, 756], [540, 12, 985, 372], [522, 398, 995, 756], [20, 24, 430, 350], [4, 402, 478, 712]];
    const cards = [];
    lobes.forEach((l, li) => {
      const count = Math.round(l.r * l.r * 13);
      for (let i = 0; i < count; i++) {
        const y = 1 - 2 * (i + 0.5) / count, a = i * 2.39996 + li, q = Math.sqrt(1 - y * y);
        const d = V(Math.cos(a) * q, y, Math.sin(a) * q), p = l.c.clone().addScaledVector(d, l.r * (0.62 + rnd() * 0.36) * (d.y > 0.75 ? 0.80 : 1));
        // leaves buried inside a neighbouring lobe are never seen
        if (lobes.some(o => o !== l && o.c.distanceTo(p) < o.r * 0.58)) continue;
        cards.push({ p, d, l, w: 1.55 + rnd() * 0.75 });
      }
    });
    cards.sort((a, b) => b.w - a.w);
    const far = [];
    cards.forEach((c, i) => {
      const face = c.d.clone().add(V(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).multiplyScalar(1.15)).normalize();
      const up = V(rnd() - 0.5, 1, rnd() - 0.5).addScaledVector(c.d, 0.5), side = V(0, 0, 0).crossVectors(up, face).normalize();
      up.crossVectors(face, side).normalize();
      const T = tiles[Math.floor(rnd() * tiles.length)], flip = rnd() < 0.5, h = c.w * (T[3] - T[1]) / (T[2] - T[0]);
      const base = P.length / 3, tone = 0.90 + rnd() * 0.22, warm = rnd() * 0.10;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => {
        const p = c.p.clone().addScaledVector(side, u * c.w * 0.5).addScaledVector(up, v * h * 0.5);
        const n = p.clone().sub(middle).normalize().multiplyScalar(0.62).addScaledVector(p.clone().sub(c.l.c).normalize(), 0.38).normalize();
        const out = Math.min(1, p.distanceTo(middle) / 3.5), ao = tone * (0.54 + 0.46 * out) * (0.74 + 0.34 * Math.min(1, Math.max(0, (p.y - 3.4) / 5.2)));
        vert(p, n, (flip ? (u < 0 ? T[2] : T[0]) : (u < 0 ? T[0] : T[2])) / 1024, (v < 0 ? T[3] : T[1]) / 1024, [ao * (1 + warm), ao, ao * (1 - warm)], face);
      });
      const q = [base, base + 1, base + 2, base, base + 2, base + 3];
      I.push(...q);
      if (i % 5 < 3) far.push(...q);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('cardN', new THREE.Float32BufferAttribute(K, 3));
    g.setIndex(I);
    g.userData.lod = { vertices: P.length / 3, original: I.length, firstCard, indices: new Uint16Array(I.slice(0, trunkIdx).concat(far)) };
    return g;
  }

  // Sun flecks: gaps cut through the whole crown along the light, drifting with the wind, so the ground under
  // a tree is dappled instead of one flat shade. Only the shadow pass runs this; nothing else gets dearer.
  const SUN = U.uLeafSun = { value: new THREE.Vector3(.4, .8, .4) };
  function dapple(mat, top) {
    const T = { value: top };
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWindT = U.uWindT; s.uniforms.uLeafSun = SUN; s.uniforms.uCrown = T;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uLeafSun; uniform float uCrown; varying vec3 vDap;')
        .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 dw = vec4(transformed, 1.); 
          #ifdef USE_INSTANCING
            dw = instanceMatrix * dw;
          #endif
          vec3 da = normalize(cross(uLeafSun, vec3(0., 0., 1.))), db = cross(uLeafSun, da); vDap = vec3(dot(dw.xyz, da), dot(dw.xyz, db), smoothstep(.26, .40, transformed.y / uCrown)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uWindT; varying vec3 vDap;
        float dh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9137.5); }
        float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dh(i), dh(i + vec2(1., 0.)), f.x), mix(dh(i + vec2(0., 1.)), dh(i + 1.), f.x), f.y); }`)
        .replace('#include <map_fragment>', `{ vec2 q = vDap.xy + vec2(sin(uWindT * .9 + vDap.y * .8), cos(uWindT * .7 + vDap.x * .8)) * .10;
          if (dn(q * 2.1) * .60 + dn(q * 4.7 + uWindT * .10) * .40 > mix(1.1, .52, vDap.z)) discard; }
        #include <map_fragment>`);
    };
  }

  function installTreeBatches(game, key) {
    const inst = game.propInst[key], data = inst?.geometry.userData.lod || game._envm.treeData?.[key];
    if (!inst || !data || inst.treeBatches || !game.cullPropChunks) return;
    const geo = distantGeometry(inst.geometry, data, key === 'env_pine0');
    if (!geo) return;
    const batch = shadow => {
      const m = new THREE.InstancedMesh(geo, inst.material, inst.instanceMatrix.count);
      // r128 allocates the colour buffer using the current count.
      m.setColorAt(0, new THREE.Color());
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = shadow;
      if (inst.customDepthMaterial) m.customDepthMaterial = inst.customDepthMaterial;
      inst.add(m); // inherits the outdoor layer's visibility, including cove transitions
      return m;
    };
    inst.treeBatches = [inst, batch(inst.castShadow), batch(false)];
    game._propVisSig = null;
  }

  function loadTreeIndices(game, base) {
    new THREE.FileLoader().setResponseType('arraybuffer').load(base + 'tree_lods.bin?v=1', buffer => {
      if (!buffer || buffer.byteLength % 2) return;
      const a = new Uint16Array(buffer), data = {};
      let off = 0;
      for (const key of ['env_oak0', 'env_pine0']) {
        const vertices = a[off++], original = a[off++], firstCard = a[off++], count = a[off++];
        if (!count || count % 3 || off + count > a.length || firstCard >= vertices || (vertices-firstCard)%4) return;
        const indices = a.subarray(off, off + count);
        for (let i = 0; i < count; i++) if (indices[i] >= vertices) return;
        data[key] = { vertices, original, firstCard, indices };
        off += count;
      }
      game._envm.treeData = data;
      for (const key in data) installTreeBatches(game, key);
    }, undefined, () => console.warn('[EnvModels] Distant tree indices unavailable, using full trees'));
  }

  function makeMaterial(src, cfg, field, hasCard, grassland) {
    grassland = grassland || { value: new THREE.Vector2() };
    const mat = new THREE.MeshStandardMaterial({
      map: src.map || null, color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
      vertexColors: !!src.vertexColors, roughness: cfg.real ? 0.81 : 0.89, metalness: 0, side: src.side || THREE.FrontSide,
      alphaTest: src.alphaTest || (src.transparent ? 0.5 : 0), transparent: false,
      normalMap: (cfg.real && src.normalMap) || null
    });
    if (mat.map) { mat.map.anisotropy = 4; mat.map.needsUpdate = true; }
    // light passing through real leaves: lift the shadowed / backlit side so trees never go black against the sun
    if (cfg.glow && mat.map) { mat.emissive = new THREE.Color(cfg.glow, cfg.glow, cfg.glow); mat.emissiveMap = mat.map; }
    const tintMix = { value: cfg.tint }, sway = { value: cfg.sway };
    const tree = cfg === SET.oak || cfg === SET.pine, PB = !!(window.CR_PBR && window.CR_PBR.on), PAINT = PB && !!(window.CR_PAINT && window.CR_PAINT.on), petals = PAINT && cfg === SET.flower, stone = !!(cfg.paint && window.CR_STONE);
    if (PB && cfg.glow && mat.map) mat.emissive.setScalar(cfg.glow * 0.3);          // the sky light does this work now
    mat.onBeforeCompile = (shader) => {
      if (window.injectTerrain) window.injectTerrain(shader, mat);
      {
        shader.uniforms.uCanopyField = field;
        shader.uniforms.uGrassland = grassland;
        shader.vertexShader = (petals ? 'varying vec3 vPetal;\n' : '') + 'uniform vec2 uGrassland; varying float vGrove; varying vec4 vSnowy; varying float vSnowN; uniform float uCanopyField; varying vec3 vLeafLight;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            float crown = smoothstep(1.4,7.5,position.y);
            vec3 leafLight = mix(vec3(.72,1.02,1.27),vec3(1.17,1.13,.94),crown);
            // Low shrubs and loose rocks collect cool dirt in sheltered creases.
            vec3 footing = mix(vec3(.71,.79,.88), vec3(1.07,1.04,.99),
              smoothstep(-.05,.64,position.y + .13*normal.y));
            vLeafLight = mix(vec3(1.),${tree ? 'leafLight' : 'footing'},uCanopyField);${tree ? '' : `
            vSnowy = vec4(position, 0.); vSnowN = normal.y;
            #ifdef USE_INSTANCING_COLOR
              ${petals ? 'vPetal = pow(instanceColor, vec3(1.7));' : cfg === SET.flower ? '' : 'vSnowy.w = smoothstep(.09, .15, instanceColor.b - instanceColor.r) * smoothstep(.36, .46, instanceColor.g);   // frost on cold-tinted rocks (a blue flower is not a cold rock)'}
            #endif`}
            vGrove = 0.0;${tree ? `
            #ifdef USE_INSTANCING
              // every tree keeps its own age and sun: olive, gold-green or deep green
              float kin = fract(sin(dot(floor(instanceMatrix[3].xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453);
              vGrove = min(1.0, uGrassland.x + uGrassland.y);
              vLeafLight *= mix(vec3(1.0), mix(vec3(0.92, 0.98, 0.96), vec3(1.42, 1.12, 0.80), kin), vGrove);
            #endif${PB ? `
            vTreeP = vec4(position, ${hasCard ? 'step(dot(cardN, cardN), 0.25)' : '0.0'}); vTreeN = normal;` : ''}` : ''}`);
        if (stone) {
          shader.uniforms.uStoneT = CR_STONE.tile();
          // every region's own stone colour; moss only where that colour is a grey-green one (not sand, ice, lava or void rock)
          shader.vertexShader = 'varying vec3 vStP; varying vec3 vStN; varying float vStUp; varying float vStMoss;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            vStP = position; vStN = normal; vStUp = normal.y; vStMoss = 0.;
            #ifdef USE_INSTANCING_COLOR
              vStMoss = step(.004, instanceColor.g - instanceColor.r) * (1. - smoothstep(.075, .10, instanceColor.b - instanceColor.r));
            #endif`);
          shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vStMoss;' + CR_STONE.GLSL + '\nvoid main() {').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = stRelief(normal, stB);');
        }
        if (PB && tree) { shader.vertexShader = 'varying vec4 vTreeP; varying vec3 vTreeN;\n' + shader.vertexShader; shader.uniforms.uBarkT = { value: CR_PBR.tile('grain') }; if (PAINT) shader.uniforms.uLeafHour = CR_PAINT.leaf; }
        shader.fragmentShader = (PB && tree ? 'varying vec4 vTreeP; varying vec3 vTreeN; uniform sampler2D uBarkT;\n' + (PAINT ? 'uniform vec3 uLeafHour;\n' : '') : '') + (petals ? 'varying vec3 vPetal;\n' : '') + 'varying vec3 vLeafLight; varying float vGrove; varying vec4 vSnowy; varying float vSnowN;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            ${tree ? `float leafy = smoothstep(0.0, 0.05, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * vGrove;
            float leafL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
            // the atlas is a vivid pure green; settle it into a natural leaf and lift its darkest pits
            diffuseColor.rgb = mix(diffuseColor.rgb, (mix(vec3(leafL), diffuseColor.rgb, 0.66) + 0.012) * vec3(1.42, 1.18, 1.02) * mix(0.62, 1.34, smoothstep(0.045, 0.17, leafL)), leafy);${PB ? `
            // whole sprays turn a little yellow or blue, so a crown is never one paint colour
            vec3 sp = floor(vTreeP.xyz * 1.7 + 0.35 * sin(vTreeP.zxy * 2.9)); float spray = fract(sin(dot(sp, vec3(12.99, 78.23, 37.72))) * 43758.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, (mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.86)) * mix(vec3(0.84, 0.92, 0.96), vec3(1.16, 1.03, 0.86), spray), step(0.5, 1.0 - vTreeP.w));${PAINT ? `
            // painted: clean leaf greens from a cool heart to a sunny tip, never black
            float pGr = (1.0 - vTreeP.w) * smoothstep(-0.02, 0.02, diffuseColor.g - max(diffuseColor.r * 0.96, diffuseColor.b)), pLf = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.050, 0.150, 0.085), vec3(0.265, 0.400, 0.130), smoothstep(0.015, 0.26, pLf)) * mix(vec3(0.90, 1.0, 1.06), vec3(1.14, 1.02, 0.84), spray), pGr * 0.70);` : ''}` : ''}` : cfg === SET.bush ? `
            // the painted bush is pure lime: the same settled olive as the maples, dark in its heart
            float bushL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
            diffuseColor.rgb = mix(vec3(bushL), diffuseColor.rgb, 0.50) * ${PAINT ? 'vec3(0.96, 1.0, 0.80) * mix(0.62, 0.98, smoothstep(0.05, 0.5, bushL))' : 'vec3(1.02, 0.80, 0.86) * mix(0.42, 0.74, smoothstep(0.05, 0.5, bushL))'};` : cfg === SET.mushroom ? `
            // lipstick red to a weathered toadstool; the white warts and stems go bone
            float capL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), capR = smoothstep(0.10, 0.35, diffuseColor.r - diffuseColor.g);
            diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.62, 0.56, 0.46), mix(vec3(capL), diffuseColor.rgb, 0.62) * vec3(0.62, 0.60, 0.42), capR);` : petals ? `
            // every drift blooms in its own colour, over clean painted leaves
            float peL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), pet = smoothstep(0.30, 0.46, diffuseColor.r) * smoothstep(0.02, 0.14, diffuseColor.r - diffuseColor.g);
            diffuseColor.rgb = mix(mix(vec3(0.045, 0.135, 0.055), vec3(0.26, 0.42, 0.12), smoothstep(0.02, 0.26, peL)), vPetal * mix(0.55, 1.12, smoothstep(0.22, 0.62, peL)), pet);` : ''}
            ${stone ? 'vec3 stB = stBrush(vStP, normalize(vStN)); diffuseColor.rgb = stPaint(diffuseColor.rgb * 1.12, stB, .9, vStMoss > .01 ? vColor.a * vStMoss : -1.);\n            ' : ''}${cfg.real ? 'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.72)) * 1.55;   // light thrown back by the ground: scanned rocks never go black\n            ' : ''}diffuseColor.rgb *= vLeafLight;${tree ? '' : `
            if (vSnowy.w > .01) { float sl = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec3 sq = vSnowy.xyz * 3.; float sb = sin(sq.x * 2.1 + sin(sq.z * 1.7)) * sin(sq.z * 2.3 + sin(sq.x * 1.3)) * .16 + (sl - .2) * .5; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(sl) * vec3(.86, .95, 1.08), vec3(.80, .86, .94), smoothstep(.42, .62, vSnowN + sb)), vSnowy.w); }`}`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (tree ? `
            #if NUM_DIR_LIGHTS > 0
            {
              // sun wraps round the crown and glows through leaves seen against the light
              vec3 sunV = directionalLights[0].direction;
              float nl = dot(geometry.normal, sunV);
              float wrap = clamp((nl + 0.7) / 1.7, 0.0, 1.0) - max(nl, 0.0);
              float through = pow(clamp(dot(-geometry.viewDir, sunV), 0.0, 1.0), 4.0);
              reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * leafy
                * (vec3(0.30, 0.31, 0.20) * wrap + vec3(0.95, 0.85, 0.30) * through${PB ? ' * (0.55 + 0.75 * smoothstep(-0.6, 0.5, nl))' : ''});${PB ? `
              // the heart of the crown and the underside see less sky
              reflectedLight.indirectDiffuse *= mix(1.0, 0.72 + 0.42 * clamp(vTreeN.y * 0.5 + 0.5, 0.0, 1.0), 1.0 - vTreeP.w);` : ''}${PAINT ? '\n              reflectedLight.indirectDiffuse *= mix(vec3(1.50, 1.68, 1.64) * uLeafHour, vec3(1.35), vTreeP.w); reflectedLight.directDiffuse *= mix(uLeafHour, vec3(1.0), vTreeP.w);' : ''}
            }
            #endif` : ''));
        if (PB && hasCard && tree) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float bkH = 0.5; vec2 bkQ = vec2(atan(vTreeN.z, vTreeN.x) * 0.9, vTreeP.y * 0.16);
            if (vTreeP.w > 0.5) { bkH = texture2DLodEXT(uBarkT, bkQ + 0.02 * sin(vTreeP.y * 5.0), 0.0).r * 0.6 + texture2DLodEXT(uBarkT, bkQ * 2.3, 0.0).r * 0.4; diffuseColor.rgb *= mix(0.52, 1.26, smoothstep(0.30, 0.68, bkH)); }`);
      }
      shader.uniforms.uWindT = U.uWindT; shader.uniforms.uTintMix = tintMix; shader.uniforms.uSway = sway;
      shader.uniforms.uVortexPos = U.uVortexPos; shader.uniforms.uVortexCfg = U.uVortexCfg;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindT; uniform float uTintMix; uniform float uSway; uniform vec4 uVortexPos; uniform vec4 uVortexCfg;' + (hasCard ? '\nattribute vec3 cardN; varying float vCardF;' : ''))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float envPh = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17;
          #else
            float envPh = 0.0;
          #endif
          float envH = max(transformed.y, 0.0);
          float envBend = uSway * envH * envH;
          float envGust = 0.55 + 0.45 * sin(uWindT * 0.33 + envPh * 0.25);
          transformed.x += sin(uWindT * 1.35 + envPh) * envBend * envGust;
          transformed.z += cos(uWindT * 1.05 + envPh * 1.3) * envBend * 0.6 * envGust;
          #ifdef USE_INSTANCING
          if (uVortexCfg.x > 0.001 && uSway > 0.0001) {
            vec2 instXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
            vec2 toV = uVortexPos.xz - instXZ;
            float vd = length(toV);
            float vf = smoothstep(uVortexPos.w, 1.5, vd) * uVortexCfg.x;
            if (vf > 0.001) {
              float vh = smoothstep(0.15, 5.2, envH);
              vec2 dirIn = toV / max(vd, 0.001);
              vec2 dirTan = vec2(-dirIn.y, dirIn.x);
              vec2 colX = vec2(instanceMatrix[0][0], instanceMatrix[0][2]);
              vec2 colZ = vec2(instanceMatrix[2][0], instanceMatrix[2][2]);
              float lx2 = dot(colX, colX);
              float lz2 = dot(colZ, colZ);
              vec2 wDisp;
              if (uVortexCfg.z < 1.5) {
                float pull = min(vd * 0.72, 6.5) * vf * vh;
                wDisp = dirIn * pull + dirTan * (1.2 * vf * vh * uVortexCfg.y);
                transformed.y += (uVortexPos.y - envH) * 0.45 * vf * vh;
              } else {
                float osc = 0.7 + 0.35 * sin(uVortexCfg.w * 12.0 + envPh);
                wDisp = (dirIn * 2.2 + dirTan * (3.1 * uVortexCfg.y)) * vf * vh * osc;
                transformed.y -= 0.4 * vf * vh;
              }
              transformed.x += dot(wDisp, colX) / max(lx2, 0.0001);
              transformed.z += dot(wDisp, colZ) / max(lz2, 0.0001);
            }
          }
          #endif`)
        .replace('#include <project_vertex>', hasCard ? `#include <project_vertex>
          // leaf-cluster cards (real_maple): how squarely this card faces the camera, so cards seen edge-on fade out
          // instead of smearing into streaks; the crossed partner card covers that view
          #ifdef USE_INSTANCING
            mat4 cardM = modelMatrix * instanceMatrix;
          #else
            mat4 cardM = modelMatrix;
          #endif
          vec3 cardWp = (cardM * vec4(transformed, 1.0)).xyz;
          vCardF = dot(cardN, cardN) > 0.25 ? abs(dot(normalize(mat3(cardM) * cardN), normalize(cameraPosition - cardWp))) : 1.0;` : '#include <project_vertex>')
        .replace('#include <color_vertex>', `#include <color_vertex>
          #ifdef USE_INSTANCING_COLOR
            vColor.xyz = mix(vec3(1.0), instanceColor.xyz, uTintMix);
            #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
              vColor.xyz *= color.xyz;
            #endif
          #endif`);
      // alpha-tested leaves thin out with distance because mip levels average their alpha away (crowns turn into
      // bare twigs far off): raise alpha with the mip level so foliage keeps its coverage at every distance
      if (mat.alphaTest > 0) {
        // leaves keep the crown's normal on both faces; the default flip left dark cards along the rim
        if (hasCard) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal = normalize(vNormal);' + (PB && tree ? `
          {                                                             // bark: the furrows turn the light, close up only
            vec3 bs = dFdx(-vViewPosition), bt = dFdy(-vViewPosition), b1 = cross(bt, normal), b2 = cross(normal, bs); float bd = dot(bs, b1);
            vec3 bg = abs(bd) * normal - sign(bd) * 0.05 * (dFdx(bkH) * b1 + dFdy(bkH) * b2); float bl = dot(bg, bg);
            if (vTreeP.w > 0.5 && bl > 1e-24) normal = mix(normal, bg * inversesqrt(bl), 1.0 - smoothstep(14.0, 30.0, length(vViewPosition)));
          }` : ''));
        shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
          #if defined(USE_MAP) && __VERSION__ >= 300
          {
            vec2 envTs = vec2(textureSize(map, 0));
            vec2 envDx = dFdx(vUv * envTs), envDy = dFdy(vUv * envTs);
            float envMip = max(0.0, 0.5 * log2(max(dot(envDx, envDx), dot(envDy, envDy))));
            diffuseColor.a *= 1.0 + envMip * 0.3;
          }
          #endif
          ${hasCard ? 'diffuseColor.a *= smoothstep(0.12, 0.42, vCardF);' : ''}
          #include <alphatest_fragment>`);
        if (hasCard) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCardF;');
      }
    };
    // Variants with the same shader can share a program. Three handles texture
    // and alpha defines, and each material retains its own sway/tint uniforms.
    mat.customProgramCacheKey = () => 'envmodel4-' + (PB ? 'p' : '') + (tree ? 'tree' : cfg === SET.bush ? 'bush' : cfg === SET.mushroom ? 'cap' : 'prop') + '-' + hasCard;
    return mat;
  }

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initEnvModels(); } catch (e) { console.warn('[EnvModels] init failed', e); }
    },

    propKeyFor(p) {
      const v = this.propVariants && this.propVariants[p.t];
      if (v) return v[Math.min(v.length - 1, Math.floor(p.c * v.length))];
      if (p.t === 'oak' && this.treeVariants) return this.treeVariants[Math.min(this.treeVariants.length - 1, Math.floor(p.c * this.treeVariants.length))];
      return p.t;
    },

    initEnvModels() {
      if (this._envm || !this.propInst || new URLSearchParams(location.search).get('envmodels') === 'off') return;
      this._envm = { loaded: 0 };
      this.propVariants = this.propVariants || {};
      const src = (document.querySelector('script[src*="mmo_envmodels.js"]') || document.querySelector('script[src*="game.bundle.js"]') || {}).src || '';
      const base = (src ? src.replace(/js\/[^/]+$/, '') : 'assets/') + 'models/env/';
      const loader = this.loader || new THREE.GLTFLoader();
      const files = {};
      Object.keys(SET).forEach((t) => { if (SET[t].desktopOnly && isTouch) return; (files[SET[t].file] = files[SET[t].file] || []).push(t); });
      this._startDeferredEnvModels = (force = false) => {
        if (!force && window.CR_FIRST_RUN && window.CR_COVE && !this._worldArtReleased) return;
        window.CR_WORLD_MAPS?.start();
        if (this._envmStarted) return;
        this._envmStarted = true;
        if (REAL) loadTreeIndices(this, base);
        const queue = Object.keys(files);
        this._envm.remaining = queue.length;
        const next = () => {
          const file = queue.shift();
          if (!file) return;
          loader.load(base + file, (gltf) => {
            files[file].forEach((t) => { try { this.installEnvType(t, gltf); } catch (e) { this._envm.error = true; console.warn('[EnvModels]', t, e); } });
            this._envm.remaining--;
            if (queue.length) setTimeout(next, this._lv ? 0 : 90);
          }, undefined, (e) => { this._envm.error = true; console.warn('[EnvModels] failed to load', file, e); });
        };
        // Throttle decodes only while the player is active on the beach.
        const lanes = this.inCove?.() ? 1 : queue.length;
        for (let i=0; i<lanes; i++) next();
      };
      if (isTouch) {
        if (window.CR_FIRST_RUN) {
          (window.CR_HERO_READY || Promise.resolve()).then(() => setTimeout(() => this._startDeferredEnvModels && this._startDeferredEnvModels(), 700));
        } else {
          setTimeout(() => this._startDeferredEnvModels && this._startDeferredEnvModels(), 1000);
        }
      } else {
        this._startDeferredEnvModels();
      }
    },

    // size of the procedural shape a model replaces (so footprints / collisions keep matching)
    envFitTarget(cfg) {
      if (cfg.size) return { h: cfg.size.h, r: cfg.size.h * 0.6 };
      const inst = this.propInst[cfg.fitFrom];
      if (!inst) return null;
      const g = inst.geometry; g.computeBoundingBox();
      const b = g.boundingBox;
      return { h: b.max.y - Math.max(0, b.min.y), r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 };
    },

    installEnvType(t, gltf) {
      const cfg = SET[t];
      const target = this.envFitTarget(cfg);
      if (!target) return;
      gltf.scene.updateMatrixWorld(true);
      const meshes = [];
      gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const picked = cfg.nodes ? cfg.nodes.map(n => meshes.find(m => m.name.indexOf(n) === 0)).filter(Boolean) : [meshes.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a))];
      if (!picked.length) return;
      const keys = [];
      picked.forEach((m, vi) => {
        const grown = REAL && t === 'oak';
        let geo = grown ? growMaple() : m.geometry.clone();
        if (!grown) geo.applyMatrix4(m.matrixWorld);
        if (cfg.simplify) geo = simplifyGeometry(geo, cfg.simplify);
        geo.computeBoundingBox();
        const b = geo.boundingBox;
        geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
        const h = b.max.y - b.min.y, r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
        let k = target.h / Math.max(h, 1e-4);
        if (cfg.fit === 'blend') k = 0.5 * k + 0.5 * (target.r / Math.max(r, 1e-4));
        k *= cfg.sizeMul;
        geo.scale(k, k, k);
        if (cfg.sink) geo.translate(0, -h * k * cfg.sink, 0);   // bed real rocks into the turf instead of perching on it
        geo.computeBoundingSphere();
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const key = 'env_' + t + vi;
        const hasCard = grown || !!geo.attributes._cardn;
        if (hasCard && !grown) {   // card facing, exported raw in Blender's Z-up axes: turn it into the game's Y-up
          const cn = geo.attributes._cardn, arr = cn.array;
          for (let i = 0; i < arr.length; i += 3) { const y = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = -y; }
          geo.setAttribute('cardN', cn); geo.deleteAttribute('_cardn');
        }
        const mat = makeMaterial(m.material, cfg, this.groundUniforms.uExterior, hasCard, this.groundUniforms.uField);
        const inst = new THREE.InstancedMesh(geo, mat, cfg.cap);
        // r128 draws shadows without the leaf cut-out, which left solid rectangles under the trees
        if (REAL && cfg.shadow && mat.map && mat.alphaTest > 0)
          inst.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
        if (inst.customDepthMaterial && window.CR_PAINT && CR_PAINT.on) dapple(inst.customDepthMaterial, geo.boundingBox ? geo.boundingBox.max.y : target.h);
        inst.setColorAt(0, new THREE.Color(1, 1, 1));
        inst.count = 0;
        inst.frustumCulled = false;
        inst.userData.envShadow = !!cfg.shadow;
        inst.castShadow = !!(cfg.shadow && (this.gfxQuality ? this.gfxQuality !== 'low' : true));
        inst.receiveShadow = false;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(inst);
        this.propInst[key] = inst;
        if (REAL && (t === 'oak' || t === 'pine')) installTreeBatches(this, key);
        keys.push(key);
      });
      // retire the procedural meshes this type used to draw with
      const retire = (k) => { const old = this.propInst[k]; if (!old) return; this.scene.remove(old); delete this.propInst[k]; };   // geometry may be shared by town decor
      if (t === 'oak') { (this.treeVariants || []).forEach(retire); this.treeVariants = null; }
      else retire(t);
      this.propVariants[t] = keys;
      this._envm.loaded++;
      this._envm.finishing = true;
      clearTimeout(this._envmStreamT);
      this._envmStreamT = setTimeout(() => {
        this._propChunkKey = '';
        if (this.updatePropStreaming) this.updatePropStreaming(true);
        this._envm.finishing = false;
      }, 140);
      const want = Object.keys(SET).filter(k => !(SET[k].desktopOnly && isTouch)).length;
      if (this._envm.loaded >= want) {
        requestAnimationFrame(() => { try { this.rebuildTownDecor(); } catch (e) { console.warn('[EnvModels] town decor', e); } });
      }
    },

    // The decorative ring around Ashenvale Bastion used the old procedural trees on a fixed
    // circle that ran into the houses. Re-plant it with the new models, seeded (same for every
    // player), clear of every building, road and path, with collision for trees and rocks.
    rebuildTownDecor() {
      if (this._townDecorDone || !this.propVariants) return;
      this._townDecorDone = true;
      ['townPines', 'townAutumn', 'townRockInst'].forEach((k) => { const m = this[k]; if (m) { this.scene.remove(m); this[k] = null; } });
      let seed = 0x5eed1234;
      const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      const buildings = (this.worldObstacles || []).filter(o => Math.hypot(o.x, o.z) < 60 && o.r >= 0.7);
      const wg = this.worldGen;
      const clearOf = (x, z, pad) => {
        if (Math.abs(x) < 8 + pad) return false;                       // north & south paths
        if (Math.abs(z - 9.5) < 6.5 + pad) return false;               // east-west road
        if (wg && wg.roadDist && wg.roadDist(x, z) < 8 + pad) return false;
        for (let i = 0; i < buildings.length; i++) { const o = buildings[i]; if (Math.hypot(x - o.x, z - o.z) < o.r + 4.5 + pad) return false; }
        return true;
      };
      const placed = [];
      const spaced = (x, z, d) => placed.every(q => Math.hypot(q.x - x, q.z - z) >= d);
      const V = this.propVariants;
      const oaks = V.oak || [], pines = V.pine || [], rocks = V.rock || [], bushes = V.bush || [];
      const groups = {};
      const put = (key, x, z, s, r) => {
        if (!key || !this.propInst[key]) return;
        // Separate quadrants so approaching one gate doesn't promote the
        // entire tree ring. Each tree retains a stable slot for destruction.
        const sector = REAL && (key === 'env_oak0' || key === 'env_pine0')
          ? key + ':' + ((x < 0 ? 1 : 0) + (z < 9 ? 2 : 0)) : key;
        const group = groups[sector] || (groups[sector] = { key, list: [] });
        group.list.push({ x, z, s, r });
      };
      // trees: a loose grove ring 34-54 m out so expanded Bastion walls breathe cleanly
      for (let k = 0; k < 220 && placed.filter(q => q.tree).length < 30; k++) {
        const a = rnd() * Math.PI * 2, rr = 34 + rnd() * 20;
        const x = Math.cos(a) * rr, z = 9 + Math.sin(a) * rr;
        if (!clearOf(x, z, 1.5) || !spaced(x, z, 6.5)) continue;
        const useOak = oaks.length && rnd() < 0.55;
        const list = useOak ? oaks : pines; if (!list.length) continue;
        const s = useOak ? 0.9 + rnd() * 0.35 : 0.95 + rnd() * 0.35;
        put(list[Math.floor(rnd() * list.length)], x, z, s, rnd() * 6.28);
        placed.push({ x, z, tree: true, s });
        if (this.worldObstacles) this.worldObstacles.push({ x, z, r: 0.55 * s });
        // undergrowth around the trunk
        const nb = bushes.length ? Math.floor(rnd() * 3) : 0;
        for (let b = 0; b < nb; b++) {
          const ba = rnd() * 6.28, br = 2.4 + rnd() * 1.6;
          const bx = x + Math.cos(ba) * br, bz = z + Math.sin(ba) * br;
          if (clearOf(bx, bz, 0)) put(bushes[0], bx, bz, 0.75 + rnd() * 0.5, rnd() * 6.28);
        }
      }
      // rocks: small groups between the trees
      for (let k = 0; k < 160 && placed.filter(q => q.rock).length < 14; k++) {
        const a = rnd() * Math.PI * 2, rr = 32 + rnd() * 22;
        const x = Math.cos(a) * rr, z = 9 + Math.sin(a) * rr;
        if (!clearOf(x, z, 0.5) || !spaced(x, z, 3.2) || !rocks.length) continue;
        const s = 0.55 + rnd() * 0.5;
        put(rocks[Math.floor(rnd() * rocks.length)], x, z, s, rnd() * 6.28);
        placed.push({ x, z, rock: true });
        if (this.worldObstacles) this.worldObstacles.push({ x, z, r: 0.6 * s });
      }
      const d = new THREE.Object3D(), white = new THREE.Color(1, 1, 1);
      this._treeFocus = null;
      this.townDecor = Object.values(groups).map(({ key, list }) => {
        const src = this.propInst[key];
        const inst = new THREE.InstancedMesh(src.geometry, src.material, list.length);
        list.forEach((q, i) => {
          d.position.set(q.x, 0, q.z); d.rotation.set(0, q.r, 0); d.scale.setScalar(q.s); d.updateMatrix();
          inst.setMatrixAt(i, d.matrix); inst.setColorAt(i, white);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.userData.envShadow = !!(src.userData && src.userData.envShadow);
        inst.userData.townDecorKey = key;
        inst.userData.townDecorList = list;
        inst.castShadow = src.castShadow; inst.receiveShadow = false; if (src.customDepthMaterial) inst.customDepthMaterial = src.customDepthMaterial;
        this.scene.add(inst);
        return inst;
      });
    },

    applyEnvShadowQuality(level) {
      const on = level !== 'low';
      if (this.propInst) {
        Object.values(this.propInst).forEach((inst) => {
          if (inst && inst.userData && inst.userData.envShadow) inst.castShadow = on;
          if (inst?.treeBatches) inst.treeBatches[1].castShadow = on;
          if (inst?.treeBatches?.shade) { inst.treeBatches.shade.castShadow = on; inst.castShadow = false; }   // its lighter shape casts for it
        });
      }
      this._treeFocus = null;
      if (this.townDecor) {
        this.townDecor.forEach((inst) => {
          if (inst && inst.userData && inst.userData.envShadow) inst.castShadow = on;
        });
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      U.uWindT.value += dt; if (this.sunLight && window.CR_PAINT && CR_PAINT.on) SUN.value.copy(this.sunLight.position).sub(this.sunLight.target.position).normalize();
    }
  });
})();
