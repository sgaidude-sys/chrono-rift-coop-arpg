/* =====================================================================================================
 *  mmo_realenv.js — realistic surfaces for Ashenvale and the roads out of it (overhaul phase 1)
 *
 *  Photo-scanned PBR materials (Poly Haven, CC0, fetched through BlenderKit and baked down to web
 *  size in Blender: public/assets/textures/real/) replace the hand-painted canvas textures:
 *    • every settlement building material (mmo_architecture's shared set): stone and dark stone walls,
 *      plaster, timber, clay and slate roofs — colour, normal and roughness maps;
 *    • the ground shader (mmo_terrain): the town's paving and the cobbled roads.
 *  Returning heroes load these maps at startup. A portal debut defers transfers
 *  to the beach tutorial. The town stays covered until the final maps are bound.
 *  Phones get the colour maps only (no normal / roughness maps: GPU memory and shader cost).
 *  ?real=0 turns it all off, for comparisons.
 * ===================================================================================================== */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined') return;
  const Q = new URLSearchParams(location.search);
  if (Q.get('real') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const LOW = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || Q.get('fx') === 'low';
  const BASE = 'assets/textures/real/';
  const VER = '?v=2';
  const UNPACK = typeof createImageBitmap === 'function' && /Chrome\//.test(navigator.userAgent);   // others may ignore the flip
  const loader = new THREE.TextureLoader();
  const cache = {};
  const queue = [];
  const world = window.CR_WORLD_MAPS = {
    started: !window.CR_FIRST || /[?&]cove=0\b/.test(location.search),
    remaining: 0, error: false,
    start() { if (!world.started) { world.started = true; pump(); } }
  };
  function pump() {
    while (world.started && queue.length && world.remaining - queue.length < 5) queue.shift()();
  }
  const tex = (name, srgb) => {
    if (cache[name]) return cache[name];
    // Keep the final shader signatures from frame one. Only image transfers
    // wait for the tutorial. These maps never appear on the separate beach.
    const t = new THREE.Texture();
    const done = (pic, turned) => {
      if (turned) t.flipY = false;
      t.image = pic; t.needsUpdate = true;
      world.remaining--;
      pump();
    };
    const fetchImage = (attempt = 0) => {
      const url = BASE + name + '.jpg' + VER;
      // A picture handed over as a page image gets unpacked while the game stands still (30-130 ms each on a slow
      // computer, some twenty on the way into town). From a blob the browser unpacks it on another thread.
      if (UNPACK && !attempt) {
        fetch(url).then(r => { if (!r.ok) throw r.status; return r.blob(); })
          .then(b => createImageBitmap(b, { imageOrientation: 'flipY' }))
          .then(pic => done(pic, true), () => fetchImage(1));
        return;
      }
      const image = new THREE.ImageLoader(loader.manager);
      image.load(url, img => done(img), undefined, () => {
        if (attempt < 2) setTimeout(() => fetchImage(attempt+1), 350*(attempt+1));
        else { world.error = true; pump(); }
      });
    };
    world.remaining++;
    queue.push(fetchImage);
    pump();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = LOW ? 2 : 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return (cache[name] = t);
  };
  // which real material each architecture material becomes; `lift` brightens the photo colour so the
  // buildings keep their overall value next to the stylised heroes and the toon-lit ground
  const MAP = {
    stone: { k: 'wall', lift: 0.97, rough: 0.92 },
    stoneDark: { k: 'wall_dark', lift: 1.1, rough: 0.94 },
    plaster: { k: 'plaster', lift: 0.86, rough: 0.9 },
    timber: { k: 'timber', lift: 1.1, rough: 0.88 },
    shingleWarm: { k: 'roof', lift: 0.69, rough: 0.85 },
    slate: { k: 'slate', lift: 1.1, rough: 0.8 },
  };
  // Reserve the final material maps.
  Object.values(MAP).forEach((m) => { tex(m.k + '_diff', true); if (!LOW) { tex(m.k + '_nor'); tex(m.k + '_rough'); } });
  const pave = tex('cobble_plaza_diff', false), road = tex('road_diff', false), rock = tex('rock_face_diff', false);   // Rock Face 03 (Poly Haven) on cliffs and mountains
  // desktop: scanned ground for the whole world (Poly Haven CC0: Forest Ground 01, Leafy Grass, Dry Ground Rocks,
  // Dense Sand, Gravel Ground 01); the ground shader multiplies each zone's own colour by the scan's detail
  const GROUND = LOW ? null : { uRealGrass: tex('ground_grass_diff'), uRealMeadow: tex('ground_meadow_diff'), uRealDirt: tex('ground_dirt_diff'), uRealSand: tex('ground_sand_diff'), uRealGravel: tex('ground_gravel_diff') };

  function upgradeArchMats(mats, game) {
    if (!mats || mats.__real) return;
    mats.__real = true;
    Object.keys(MAP).forEach((key) => {
      const m = mats[key], R = MAP[key]; if (!m) return;
      m.map = tex(R.k + '_diff', true);
      if (!LOW) {
        m.normalMap = tex(R.k + '_nor');
        const relief = {stone:.84,stoneDark:.79,timber:.58,slate:.64,shingleWarm:.63,plaster:.37}[key];
        m.normalScale.set(relief,relief);
        // These scans are dielectric. Limit polished patches on dark cobbles,
        // stone and plaster, without a second roughness texture.
        m.metalness = 0;
        const prior=m.onBeforeCompile, cache=m.customProgramCacheKey();
        m.onBeforeCompile=function(shader,renderer) {
          prior.call(this,shader,renderer);
          // Shared outpost materials follow the same zone blend as the terrain.
          shader.uniforms.uStoneField = game.groundUniforms.uExterior;
          shader.fragmentShader = 'uniform float uStoneField;\n' + shader.fragmentShader
            .replace('#include <map_fragment>', `#include <map_fragment>
              diffuseColor.rgb = mix(diffuseColor.rgb, .64*diffuseColor.rgb + .095*diffuse,
                                     uStoneField);`)
            .replace('#include <normal_fragment_maps>', `vec3 masonryN = normal;
              #include <normal_fragment_maps>
              normal = normalize(mix(normal, masonryN, .47 * uStoneField));`);
          shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor = .36 + .64 * roughnessFactor;')
            // Skylight and light off the ground reach the side turned from the sun: shaded walls keep their stone.
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
              reflectedLight.indirectDiffuse *= 2.1 - 1.0 * clamp(3.0 * dot(reflectedLight.directDiffuse, vec3(.3, .59, .11)), 0.0, 1.0);`);
          if (window.CR_MATTER) CR_MATTER.masonry(shader, key);
        };
        m.customProgramCacheKey=()=>cache+'-masonry-5';
        m.roughnessMap = tex(R.k + '_rough');
      }
      m.roughness = R.rough;
      m.color = new THREE.Color(R.lift, R.lift, R.lift);
      m.needsUpdate = true;
    });
  }

  // the mountain-border cliff pillars ("ridge" props): scanned rock projected from three sides in world space
  // (their own UVs are a striped toon ramp), keeping the toon lighting and outline so they still sit in the world
  function upgradeRidge(game) {
    const inst = game.propInst && game.propInst.ridge;
    if (!inst || LOW || inst.material.__real) return;
    const mat = inst.material; mat.__real = true;
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
      if (prev) prev.call(mat, shader, r);
      shader.uniforms.uRealRock = { value: rock };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRealW; varying vec3 vRealN;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 rwp = vec4(transformed, 1.0); vec3 rwn = objectNormal;
          #ifdef USE_INSTANCING
            rwp = instanceMatrix * rwp; rwn = mat3(instanceMatrix) * rwn;
          #endif
          vRealW = (modelMatrix * rwp).xyz; vRealN = normalize(mat3(modelMatrix) * rwn);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uRealRock; varying vec3 vRealW; varying vec3 vRealN;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            vec3 an = pow(abs(vRealN), vec3(3.0)) + 0.001;
            vec3 rx = texture2D(uRealRock, vRealW.zy * 0.06).rgb;
            vec3 ry = texture2D(uRealRock, vRealW.xz * 0.06 + 0.4).rgb;
            vec3 rz = texture2D(uRealRock, vRealW.xy * 0.06 + 0.7).rgb;
            vec3 rr = pow((rx * an.x + ry * an.y + rz * an.z) / (an.x + an.y + an.z), vec3(2.2));
            float tl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
            diffuseColor.rgb = rr * mix(vec3(1.0), diffuseColor.rgb / max(tl, 0.05), 0.25) * 1.35;
          }`);
    };
    if (mat.map) mat.map = null;
    mat.needsUpdate = true;
  }

  const orig = { buildAshenvaleBastion: GP.buildAshenvaleBastion, buildTerrainGround: GP.buildTerrainGround, initMMOWorld: GP.initMMOWorld };
  Object.assign(GP, {
    buildAshenvaleBastion() {
      const r = orig.buildAshenvaleBastion ? orig.buildAshenvaleBastion.apply(this, arguments) : undefined;
      upgradeArchMats(this._archMats, this);
      return r;
    },
    initMMOWorld() {
      const r = orig.initMMOWorld ? orig.initMMOWorld.apply(this, arguments) : undefined;
      try { upgradeRidge(this); } catch (e) { console.warn('[RealEnv] ridge', e); }
      return r;
    },
    buildTerrainGround() {
      const U = this.groundUniforms;
      if (U) { U.uRealPave = { value: pave }; U.uRealRoad = { value: road }; U.uRealRock = { value: rock }; U.uRealOn = { value: 1 };
        if (GROUND) { Object.keys(GROUND).forEach((k) => { U[k] = { value: GROUND[k] }; }); U.uRealGround = { value: 1 }; }
      }
      return orig.buildTerrainGround ? orig.buildTerrainGround.apply(this, arguments) : undefined;
    },
  });
  // materials made before this script ran (a hot reload) or by builders other than the bastion
  setTimeout(() => { const g = window.game; if (g && g._archMats) upgradeArchMats(g._archMats, g); }, 0);
})();
