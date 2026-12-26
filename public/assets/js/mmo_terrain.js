// =============================================================================
// CHRONO-RIFT STYLIZED TERRAIN (Three.js r128)
// - Heights come from the shared, pure-math getTerrainHeight() in world_core.js,
//   baked into a float heightmap (+ normals) for the GPU.
// - Gameplay stays in flat logical coordinates (y = height above ground), so
//   movement, AI, networking and world coordinates are unchanged. Every material's
//   vertex stage lifts geometry onto the terrain via a TERRAIN_DISPLACE hook in
//   r128's project_vertex / worldpos_vertex / sprite chunks, so heroes, monsters,
//   props, VFX, nameplates and shadows all sit on the same ground — nobody floats.
// - Ground: MeshToonMaterial (3-band cel shading, real shadows) patched with
//   onBeforeCompile for rim light and procedural grass / dirt / cliff-rock blending.
// No external textures. Must load before the game is constructed.
// =============================================================================
(function () {
  'use strict';
  const M = window.MMO;
  const W = M.WORLD;

  // ---------------------------------------------------------------------------
  // 1) Global vertex hook (all built-in materials, incl. shadow depth + sprites)
  // ---------------------------------------------------------------------------
  const TU = {
    uTerrMap: { value: null },
    uTerrOn: { value: 0 },
    uTerrHalf: { value: W.half },
    uTerrN: { value: 768 },
    // a second height grid for a map of its own outside the world (the prologue cove, mmo_cove.js):
    // rect = (min x, min z, cell size, cells per side x) and its own N
    uTerrAltMap: { value: null },
    uTerrAlt: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTerrAltN: { value: new THREE.Vector2(1, 1) },
    uTerrAltOn: { value: 0 },
    // high ground: while the hero fights on a giant's back, everything near them stands h higher (x, z, radius, h).
    // The giant itself opts out with the NO_PERCH define. Driven by mmo_thornback.js
    uPerch: { value: new THREE.Vector4(0, 0, 10, 0) },
    uTerrCell: { value: new THREE.Vector2(0, 0) }          // the drawn ground's cell size, and where its corners start
  };
  const TERRAIN_GLSL = `
    uniform sampler2D uTerrMap;
    uniform float uTerrOn;
    uniform float uTerrHalf;
    uniform float uTerrN;
    vec4 terrSample(vec2 xz) {
      vec2 g = (xz / (2.0 * uTerrHalf) + 0.5) * uTerrN - 0.5;
      vec2 i0 = floor(g);
      vec2 f = g - i0;
      float inv = 1.0 / uTerrN;
      vec2 c = (i0 + 0.5) * inv;
      vec4 a = texture2D(uTerrMap, c);
      vec4 b = texture2D(uTerrMap, c + vec2(inv, 0.0));
      vec4 d = texture2D(uTerrMap, c + vec2(0.0, inv));
      vec4 e = texture2D(uTerrMap, c + vec2(inv, inv));
      return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
    }
    uniform sampler2D uTerrAltMap;
    uniform vec4 uTerrAlt;
    uniform vec2 uTerrAltN;
    uniform float uTerrAltOn;
    uniform vec4 uPerch;
    float terrBase(vec2 xz) {
      if (uTerrAltOn > 0.5) {
        vec2 g = (xz - uTerrAlt.xy) / uTerrAlt.z;
        if (g.x >= 0.0 && g.y >= 0.0 && g.x <= uTerrAltN.x - 1.0 && g.y <= uTerrAltN.y - 1.0) {
          vec2 i0 = min(floor(g), uTerrAltN - 2.0), f = g - i0, inv = 1.0 / uTerrAltN, c = (i0 + 0.5) * inv;
          float a = texture2D(uTerrAltMap, c).r, b = texture2D(uTerrAltMap, c + vec2(inv.x, 0.0)).r;
          float d = texture2D(uTerrAltMap, c + vec2(0.0, inv.y)).r, e = texture2D(uTerrAltMap, c + inv).r;
          return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
        }
      }
      return uTerrOn > 0.5 ? terrSample(xz).r : 0.0;
    }
    float terrainHeightAt(vec2 xz) {
      #ifdef NO_PERCH
        return terrBase(xz);
      #else
        return terrBase(xz) + (uPerch.w > 0.0 ? uPerch.w * (1.0 - smoothstep(uPerch.z, uPerch.z + 2.0, distance(xz, uPerch.xy))) : 0.0);
      #endif
    }
    #ifdef GROUND_TOP
    // things that lie ON the ground follow the triangles it is really drawn with, not only the smooth height
    uniform vec2 uTerrCell;
    float groundTopAt(vec2 xz) {
      float h = terrainHeightAt(xz);
      if (uTerrOn < 0.5 || uTerrAltOn > 0.5 || uTerrCell.x <= 0.0) return h;
      vec2 g = (xz - uTerrCell.y) / uTerrCell.x, i = floor(g), f = g - i;
      vec2 o = i * uTerrCell.x + uTerrCell.y; float s = uTerrCell.x;
      float b = terrSample(o + vec2(0.0, s)).r, d = terrSample(o + vec2(s, 0.0)).r;
      if (f.x + f.y < 1.0) { float a = terrSample(o).r; return max(h, a + f.x * (d - a) + f.y * (b - a)); }
      float c = terrSample(o + vec2(s)).r;
      return max(h, c + (1.0 - f.x) * (b - c) + (1.0 - f.y) * (d - c));
    }
    #endif
  `;

  const SC = THREE.ShaderChunk;
  SC.project_vertex = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
#ifdef TERRAIN_DISPLACE
	vec4 terrW = modelMatrix * mvPosition;
	#ifdef GROUND_TOP
	terrW.y += groundTopAt( terrW.xz );
	#else
	terrW.y += terrainHeightAt( terrW.xz );
	#endif
	mvPosition = viewMatrix * terrW;
#else
	mvPosition = modelViewMatrix * mvPosition;
#endif
gl_Position = projectionMatrix * mvPosition;`;
  SC.worldpos_vertex += `
#if defined( TERRAIN_DISPLACE ) && ( defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP ) )
	worldPosition.y += terrainHeightAt( worldPosition.xz );
#endif`;
  const SPRITE_FROM = 'vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );';
  // Combat sprites use logical heights. Other sprites can already be placed
  // in world space, so distinguish the programs with a material define.
  // This Three.js build leaves viewMatrix unset on SpriteMaterial. Convert
  // the world-up displacement through the scaled local axes instead.
  const SPRITE_TO = `#ifdef CR_GROUNDED_SPRITE
    vec3 upLocal = vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
    vec3 scaleSq = vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),
                        dot(modelMatrix[1].xyz,modelMatrix[1].xyz),
                        dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
    upLocal /= max(scaleSq,vec3(.000001));
    vec4 mvPosition = modelViewMatrix * vec4(upLocal*terrainHeightAt(modelMatrix[3].xz),1.0);
#else
	vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
#endif`;
  SC.sprite_vert = SC.sprite_vert.replace(SPRITE_FROM, SPRITE_TO);
  if (THREE.ShaderLib.sprite) THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace(SPRITE_FROM, SPRITE_TO);

  function injectTerrain(shader, mat) {
    if (mat && (mat.isRawShaderMaterial || (mat.userData && mat.userData.noTerrain))) return;
    if (!shader.vertexShader || shader.vertexShader.indexOf('#include <common>') < 0) return;
    if (mat?.isSpriteMaterial && !mat.defines?.CR_GROUNDED_SPRITE) return;
    if (shader.vertexShader.indexOf('TERRAIN_DISPLACE') >= 0) return;
    shader.vertexShader = '#define TERRAIN_DISPLACE\n' + shader.vertexShader.replace('#include <common>', '#include <common>\n' + TERRAIN_GLSL);
    Object.assign(shader.uniforms, TU);
  }
  // Default hook for every material that doesn't define its own onBeforeCompile
  // (custom ones in this project chain to the previous hook, which is this one).
  THREE.Material.prototype.onBeforeCompile = function terrainInject(shader) { injectTerrain(shader, this); };
  window.injectTerrain = injectTerrain;
  window.TERRAIN_GLSL = TERRAIN_GLSL;
  window.TERRAIN_UNIFORMS = TU;

  // Culling: bounding spheres live in logical (flat) space; lift them onto the terrain
  const _sph = new THREE.Sphere();
  THREE.Frustum.prototype.intersectsObject = function (object) {
    // Animated vertices can leave the bind-pose sphere. Test the whole rig
    // against whichever frustum Three is drawing (view or shadow), without
    // touching logical visibility, animation, equipment or targeting.
    const actor = object._actorBounds;
    if (actor) {
      const matrix = actor.root.matrixWorld;
      const p = _sph.center.setFromMatrixPosition(matrix);
      const scale = Math.max(1, matrix.getMaxScaleOnAxis() / actor.scale);
      _sph.radius = actor.radius * scale;
      if (window.__terrainH) p.y += window.__terrainH(p.x, p.z);
      return this.intersectsSphere(_sph);
    }
    const g = object.geometry;
    if (g.boundingSphere === null) g.computeBoundingSphere();
    _sph.copy(g.boundingSphere).applyMatrix4(object.matrixWorld);
    if (window.__terrainH) { _sph.center.y += window.__terrainH(_sph.center.x, _sph.center.z); _sph.radius += 1.5; }
    return this.intersectsSphere(_sph);
  };
  const origSprite = THREE.Frustum.prototype.intersectsSprite;
  THREE.Frustum.prototype.intersectsSprite = function (sprite) {
    if (!window.__terrainH) return origSprite.call(this, sprite);
    _sph.center.set(0, 0, 0);
    _sph.radius = 0.7071067811865476 + 1.5;
    _sph.applyMatrix4(sprite.matrixWorld);
    _sph.center.y += window.__terrainH(_sph.center.x, _sph.center.z);
    return this.intersectsSphere(_sph);
  };

  // ---------------------------------------------------------------------------
  // 2) Ground material: 3-band toon + rim + procedural biome blending
  // ---------------------------------------------------------------------------
  const GROUND_VERT_PARS = `
    varying vec3 vTerrW;
    varying vec3 vTerrN;
  `;
  const GROUND_FRAG_PARS = `
    uniform float uTime, uRingOn;
    uniform vec3 uPlayerPos;
    uniform float uWorldHalf;
    uniform sampler2D uCtrlA;
    uniform sampler2D uCtrlB;
    uniform vec4 uArenas[12];
    uniform vec4 uHamlets[8];
    uniform vec3 uRimColor;
    uniform float uRimStrength;
    uniform float uAlbedoScale;
    uniform sampler2D uRealPave;
    uniform sampler2D uRealRock;
    uniform sampler2D uRealRoad;
    uniform float uRealOn;
    uniform vec2 uField;
    uniform float uExterior;
    uniform vec3 uDeposit;
    uniform vec3 uBedrock;
    uniform sampler2D uRealGrass;
    uniform sampler2D uRealMeadow;
    uniform sampler2D uRealDirt;
    uniform sampler2D uRealSand;
    uniform sampler2D uRealGravel;
    uniform float uRealGround;
    varying vec3 vTerrW;
    varying vec3 vTerrN;
    float gHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float gNoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
  `;
  const GROUND_ALBEDO = `
    vec2 gUv = vTerrW.xz;
    vec2 cUv = gUv / (2.0 * uWorldHalf) + 0.5;
    vec4 ca = texture2D(uCtrlA, cUv);
    vec4 cb = texture2D(uCtrlB, cUv);
    vec3 zoneTint = ca.rgb * 1.6;
    float n1 = gNoise(gUv * 0.045);
    float n2 = gNoise(gUv * 0.37 + 7.1);
    float n3 = gNoise(gUv * 2.1 - 3.7);
    float terrH = vTerrW.y;

    // flat ground per zone (weights from the generated control map)
    float clover = smoothstep(0.28, 0.78, n1 * 0.65 + n2 * 0.35);
    vec3 grassC = mix(vec3(0.15, 0.49, 0.19), vec3(0.39, 0.73, 0.24), clover);
    grassC = mix(grassC, vec3(0.48, 0.76, 0.27), smoothstep(0.62, 0.88, n2) * 0.28);
    if (uRealOn > 0.5) grassC = mix(vec3(0.07, 0.19, 0.05), vec3(0.17, 0.27, 0.08), clover) * (0.85 + 0.3 * n3);
    vec3 stoneC = mix(vec3(0.34, 0.36, 0.36), vec3(0.46, 0.46, 0.43), n2);
    vec3 scifiC = mix(vec3(0.30, 0.36, 0.52), vec3(0.42, 0.50, 0.66), n2);
    vec3 sandC  = mix(vec3(0.86, 0.71, 0.48), vec3(0.95, 0.82, 0.58), n1);
    vec3 sandDet = vec3(1.0), dirtDet = vec3(1.0), trailDet = vec3(1.0), gravDet = vec3(1.0);
    float farGrass = 0.0;
    if (uRealGround > 0.5) {                                      // mmo_realenv.js (desktop): photo-scanned ground everywhere
      // each scan is divided by its own average colour, so it adds real detail while every zone keeps its colour
      mat2 gRot = mat2(0.8, -0.6, 0.6, 0.8);
      vec3 gA = pow(texture2D(uRealGrass, gUv * 0.42).rgb, vec3(2.2)) / vec3(0.2963, 0.2528, 0.1181);
      vec3 gA2 = pow(texture2D(uRealGrass, gRot * gUv * 0.113 + 0.31).rgb, vec3(2.2)) / vec3(0.2963, 0.2528, 0.1181);
      vec3 gB = pow(texture2D(uRealMeadow, gRot * gUv * 0.37 + 0.57).rgb, vec3(2.2)) / vec3(0.3250, 0.2396, 0.1054);
      float gPatch = smoothstep(0.38, 0.78, n1 * 0.7 + n2 * 0.3);
      // fine turf up close; past ~10 m the same scans at a larger scale, so the meadow keeps clumps and patches
      // instead of averaging into a flat lawn; a very large layer adds the slow colour drift of a real field
      float gFar = smoothstep(7.0, 38.0, length(vTerrW - cameraPosition));
      vec3 gMid = pow(texture2D(uRealMeadow, gUv * 0.085 + 0.2).rgb, vec3(2.2)) / vec3(0.3250, 0.2396, 0.1054);
      vec3 gMac = pow(texture2D(uRealMeadow, gRot * gUv * 0.019 + 0.7).rgb, vec3(2.2)) / vec3(0.3250, 0.2396, 0.1054);
      vec3 gDet = mix(mix(gA, gA2, 0.4), gMid * vec3(1.05, 1.0, 0.92), gFar * 0.7);
      gDet = mix(gDet, gB * vec3(1.08, 0.94, 0.85), gPatch * 0.6 * (1.0 - gFar * 0.5));
      gDet *= mix(vec3(1.0), clamp(gMac, 0.4, 1.8), 0.55);
      grassC = mix(vec3(0.085, 0.20, 0.055), vec3(0.15, 0.25, 0.075), clover) * clamp(pow(gDet, vec3(1.4)), 0.0, 2.8);
      // the odd worn patch of bare earth
      float worn = smoothstep(0.74, 0.9, gNoise(gUv * 0.055 + 11.3) * 0.72 + n3 * 0.28);
      vec3 wornC = vec3(0.17, 0.115, 0.06) * clamp(pow(texture2D(uRealDirt, gUv * 0.33 + 0.1).rgb, vec3(2.2)) / vec3(0.3178, 0.1853, 0.0832), 0.0, 2.6);
      grassC = mix(grassC, wornC, worn * 0.65);
      vec3 gv = pow(texture2D(uRealGravel, gUv * 0.3).rgb, vec3(2.2)) / vec3(0.3046, 0.2403, 0.1502);
      gravDet = clamp(gv, 0.0, 2.6);
      farGrass = smoothstep(20.0, 44.0, length(vTerrW - cameraPosition));
      stoneC *= gravDet;
      scifiC *= mix(vec3(1.0), clamp(gv, 0.0, 2.6), 0.75);   // crystal / frost zones: stony grit under the tint
      sandDet = clamp(pow(texture2D(uRealSand, gUv * 0.35).rgb, vec3(2.2)) / vec3(0.2969, 0.2219, 0.1296), 0.0, 2.6);
      sandC *= sandDet;
      dirtDet = clamp(pow(texture2D(uRealDirt, gRot * gUv * 0.3).rgb, vec3(2.2)) / vec3(0.3178, 0.1853, 0.0832), 0.0, 2.6);
      trailDet = clamp(pow(texture2D(uRealDirt, gUv * 0.36 + 0.43).rgb, vec3(2.2)) / vec3(0.3178, 0.1853, 0.0832), 0.0, 2.6);
    }
    float wsum = cb.r + cb.g + cb.b + cb.a + 0.0001;
    // Gold oat stands in the sun and damp banks beneath the forest canopy.
    float oats = smoothstep(0.48, 0.76, n1 * 0.72 + n2 * 0.28);
    // The same clover and oat patches carry the colour beyond the blade fade.
    vec3 meadow = mix(vec3(.047,.157,.087),vec3(.235,.365,.087),clover);
    meadow *= mix(vec3(.88,1.02,1.08),vec3(1.36,1.10,.84),oats);
    grassC = mix(grassC, grassC * .48 + meadow * .62, uField.x);
    // Past the blade ring the ground itself has to read as standing grass: tufted light and shade that
    // thins into broad soft drifts as each tuft drops below a pixel.
    if (uRealGround > 0.5 && uField.x > 0.01 && farGrass > 0.0) {
      float tuftPx = 1.0 - smoothstep(0.35, 1.3, length(fwidth(gUv)) * 1.7);
      float tuft = mix(0.5, gNoise(gUv * 1.7 + n3), tuftPx) * 0.62 + gNoise(gUv * 0.62 + 4.0) * 0.38;
      vec3 stand = grassC * mix(vec3(0.42, 0.55, 0.62), vec3(1.62, 1.50, 1.06), smoothstep(0.26, 0.74, tuft));
      grassC = mix(grassC, stand, farGrass * uField.x * 0.85);
    }
    grassC *= mix(vec3(1.0), vec3(0.67,0.88,0.94) + vec3(0.28,0.10,0.03)*oats,uField.y);
    vec3 flatC = (grassC * cb.r + stoneC * cb.g + scifiC * cb.b + sandC * cb.a) / wsum;
    flatC *= mix(vec3(1.0), zoneTint, 0.85);
    // Wind-scoured high spots and seams of sediment follow height contours.
    // Reuse the sampled noise and grit so the far field needs no extra maps.
    float upland = max(0., uExterior - uField.x - uField.y);
    float seam = abs(fract(terrH*.31 + n1*.76 + n2*.22) - .5);
    float drift = smoothstep(.29,.74,.54*n1 + .29*n2 + .17*n3 + .13*seam);
    vec3 mineral = mix(uBedrock, uDeposit, drift);
    flatC *= mix(vec3(1.), mineral * (.97 + .19*drift + .08*seam), upland);

    // Stylized packed-earth highway + cart-wheel ruts + weathered cobblestones
    vec3 dirtC = mix(vec3(0.46, 0.30, 0.16), vec3(0.58, 0.41, 0.23), n2) * (0.9 + n3 * 0.16);
    dirtC *= dirtDet * (uRealGround > 0.5 ? 0.78 : 1.0);
    float low = smoothstep(-1.2, -4.8, terrH + (n2 - 0.5) * 1.2);
    float roadMask = ca.a;
    float roadShoulder = smoothstep(0.22, 0.56, roadMask + (n2 - 0.5) * 0.16);
    float road = roadShoulder; // preserved for mmo_realism.js ground micro-detail pass
    float roadCore = smoothstep(0.44, 0.76, roadMask + (n3 - 0.5) * 0.13);
    vec3 trailC = mix(vec3(0.62, 0.48, 0.29), vec3(0.79, 0.65, 0.42), clamp(n2 * 0.62 + n3 * 0.38, 0.0, 1.0));
    trailC *= trailDet * (uRealGround > 0.5 ? 0.72 : 1.0);
    float wheelRut = exp(-64.0 * (roadMask - 0.72) * (roadMask - 0.72)) * roadCore;
    trailC *= 1.0 - wheelRut * 0.16;
    trailC *= mix(vec3(1.), mineral, .46 * upland);
    float edgeBevel = clamp(roadShoulder - roadCore, 0.0, 1.0);
    vec3 roadCol = mix(trailC * 0.78, trailC, roadCore);
    // World-space hand-laid weathered cobblestones strongest near Ashenvale South Highway & scattered down roads
    vec2 rcUv = gUv * 0.84 + vec2(n2 - 0.5, n3 - 0.5) * 0.18;
    rcUv.x += mod(floor(rcUv.y), 2.0) * 0.5;
    vec2 rcid = floor(rcUv), rcf = fract(rcUv);
    float cobEdge = min(min(rcf.x, 1.0 - rcf.x), min(rcf.y, 1.0 - rcf.y));
    float cobStone = smoothstep(0.05, 0.14, cobEdge);
    float cobVar = gHash(rcid);
    vec3 cobCol = mix(vec3(0.58, 0.54, 0.47), vec3(0.76, 0.71, 0.61), cobVar) * mix(0.68, 1.03, cobStone);
    float kingHwy = smoothstep(185.0, 52.0, length(gUv)) * smoothstep(26.0, 38.0, gUv.y);
    float cobPatch = smoothstep(0.40, 0.72, n1 * 0.62 + n2 * 0.38 + kingHwy * 0.26);
    float cobPresent = cobStone * cobPatch * smoothstep(0.54, 0.84, roadMask) * step(0.18, cobVar);
    roadCol = mix(roadCol, cobCol, clamp(cobPresent * (0.48 + kingHwy * 0.36), 0.0, 0.82));
    if (uRealOn > 0.5) {                                          // mmo_realenv.js: photo-scanned cobbles
      // Meadow lanes: bend the paving lines so the scan reads as hand-laid setts, not a printed grid.
      vec2 rWarp = (vec2(gNoise(gUv * 0.21 + 3.3), gNoise(gUv * 0.21 + 27.1)) - 0.5) * 0.24 * uField.x * uRealGround;
      vec3 rTex = pow(texture2D(uRealRoad, gUv * 0.2 + rWarp).rgb, vec3(2.2)) * 1.15;
      rTex = mix(rTex,vec3(.33,.29,.235) * (.84 + .34*n1),.24*uField.x);
      float rW = roadCore * clamp(0.35 + kingHwy * 0.6 + cobPatch * 0.25, 0.0, 0.95);
      float lane = uField.x * uRealGround * (1.0 - clamp(kingHwy * 1.5, 0.0, 1.0));
      if (lane > 0.001) {
        // Country lane: packed earth and gravel, two cart ruts, a tufted crown, and old setts showing only where worn.
        float bed = smoothstep(0.30, 0.72, n1 * 0.55 + n2 * 0.45);
        vec3 earth = mix(vec3(0.335, 0.240, 0.150), vec3(0.470, 0.372, 0.250), bed);
        vec3 laneC = earth * mix(clamp(dirtDet, 0.35, 2.0), clamp(gravDet, 0.4, 1.9), 0.30 + 0.45 * bed);
        laneC *= vec3(0.98, 1.0, 1.07);
        float ruts = exp(-150.0 * (roadMask - 0.74) * (roadMask - 0.74));
        laneC *= 1.0 - ruts * (0.24 + 0.22 * n2);
        float setts = smoothstep(0.60, 0.76, gNoise(gUv * 0.10 + 19.0) * 0.74 + n2 * 0.26 + n3 * 0.05) * roadCore;
        laneC = mix(laneC, rTex * vec3(0.74, 0.70, 0.62) * (0.8 + 0.4 * n2), setts * smoothstep(0.27, 0.42, rTex.g) * 0.62);
        float crown = smoothstep(0.90, 0.99, roadMask) * smoothstep(0.62, 0.80, n2 * 0.55 + n3 * 0.45);
        float verge = (1.0 - smoothstep(0.34, 0.62, roadMask)) * smoothstep(0.36, 0.62, n3 * 0.6 + n2 * 0.4);
        laneC = mix(laneC, grassC * vec3(1.05, 0.92, 0.8), clamp(max(crown * 0.34, verge * 0.72), 0.0, 1.0));
        roadCol = mix(roadCol, laneC, lane);
        rW *= 1.0 - lane;
      }
      roadCol = mix(roadCol, rTex, rW);
    }
    float pebble = smoothstep(0.84, 0.94, n3) * edgeBevel;
    roadCol = mix(roadCol, vec3(0.72, 0.67, 0.58), pebble * 0.55);

    // faceted grey-brown cliff rock on steep slopes
    float slope = 1.0 - clamp(vTerrN.y, 0.0, 1.0);
    rockW = smoothstep(0.15, 0.29, slope + (n2 - 0.5) * 0.07);
    rockW = max(rockW, smoothstep(17.0, 28.0, terrH + (n1 - 0.5) * 6.0) * 0.85); // border mountains read as cliffs
    vec3 rockC = mix(vec3(0.27, 0.23, 0.20), vec3(0.40, 0.35, 0.29), n2);
    rockC *= 0.84 + 0.16 * sin(terrH * 1.6 + n1 * 4.0);   // strata bands
    if (uRealOn > 0.5) {                                          // mmo_realenv.js: scanned cliff rock, side-projected
      vec3 an = abs(vTerrN) + 0.001;
      vec3 rx = texture2D(uRealRock, vTerrW.zy * 0.075).rgb, rz = texture2D(uRealRock, vTerrW.xy * 0.075 + 0.37).rgb;
      vec3 rTop = texture2D(uRealRock, vTerrW.xz * 0.06 + 0.61).rgb;
      vec3 rr = (rx * an.x + rz * an.z + rTop * an.y * 0.6) / (an.x + an.z + an.y * 0.6);
      rockC = pow(rr, vec3(2.2)) * (0.92 + 0.16 * n2) * mix(vec3(1.0), vec3(0.95, 0.97, 1.02), n1);
    }

    vec3 col = mix(flatC, dirtC, low * 0.85);
    col = mix(col, roadCol, roadShoulder * 0.96);
    col = mix(col, rockC, rockW);
    // pale sand beach at the waterline, darker wet sand + lake bed below it
    float wl = ${(W.waterLevel !== undefined ? W.waterLevel : -2.0).toFixed(2)};
    float beach = smoothstep(wl + 0.95, wl + 0.2, terrH + (n2 - 0.5) * 0.5) * (1.0 - rockW);
    col = mix(col, mix(vec3(0.80, 0.70, 0.50), vec3(0.90, 0.80, 0.60), n1) * sandDet * (uRealGround > 0.5 ? 0.8 : 1.0), beach * 0.85);
    col *= 1.0 - smoothstep(wl + 0.15, wl - 0.35, terrH) * 0.38;
    float snow = smoothstep(40.0, 48.0, terrH + n1 * 4.0) * (1.0 - rockW * 0.4);   // only the tallest peaks
    col = mix(col, vec3(0.93, 0.95, 1.0), snow);
    // Frostpeak lies under wind-packed snow, the Breach on split slate that something shines through, the Infernal Rift
    // on ash: read from the control map, so each fades in with its zone.
    float veilW = 1.0 - smoothstep(0.0, 1.0, max(rockW * 0.55, beach));
    snowW = smoothstep(1.04, 1.15, zoneTint.b) * smoothstep(0.90, 0.99, zoneTint.g) * veilW;
    riftW = smoothstep(0.62, 0.86, cb.b / wsum) * veilW * (1.0 - roadShoulder);
    ashW = smoothstep(0.08, 0.18, ca.r - ca.g) * smoothstep(0.34, 0.24, ca.g) * veilW * (1.0 - roadShoulder);
    col *= mix(vec3(1.0), vec3(0.50, 0.50, 0.74), roadShoulder * smoothstep(0.62, 0.86, cb.b / wsum));
    col *= mix(vec3(1.0), vec3(0.62, 0.52, 0.50), roadShoulder * smoothstep(0.08, 0.18, ca.r - ca.g) * smoothstep(0.34, 0.24, ca.g));
    if (snowW > 0.003) {
      vec2 wq = vec2(gUv.x * 0.80 + gUv.y * 0.60, gUv.y * 0.80 - gUv.x * 0.60);
      float rip = gNoise(vec2(wq.x * 0.55 + n1 * 3.0, wq.y * 2.3 + gNoise(wq * 0.3) * 2.6)), big = gNoise(gUv * 0.021 + 3.0);
      float lie = smoothstep(0.20, 0.42, big * 0.5 + n1 * 0.32 + n2 * 0.18 + rip * 0.10 - roadShoulder * 0.10);
      vec3 sn = mix(vec3(0.50, 0.61, 0.77), vec3(0.86, 0.90, 0.95), smoothstep(0.15, 0.85, rip * 0.55 + n1 * 0.45));
      sn *= 0.90 + 0.10 * n3 + 0.06 * gravDet.g;
      sn = mix(sn, vec3(0.56, 0.58, 0.62) * (0.75 + 0.25 * dirtDet.g), roadCore * 0.42 * (0.6 + 0.4 * n2));    // trodden
      col = mix(mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.86, 0.95, 1.08), snowW * 0.6), sn, snowW * lie * 0.94);
    }
    float gap = 1.0, idr = 0.0;
    if (riftW + ashW > 0.003) {
      vec2 rq = gUv * 0.13 + vec2(gNoise(gUv * 0.55), gNoise(gUv * 0.55 + 9.0)) * 0.20 + vec2(gNoise(gUv * 2.3), gNoise(gUv * 2.3 + 4.0)) * 0.035, ri = floor(rq), rf = fract(rq); float d1 = 9.0, d2 = 9.0;
      for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) { vec2 c = vec2(float(xx), float(yy)), o = c + 0.15 + 0.7 * vec2(gHash(ri + c), gHash(ri + c + 17.3)) - rf; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; idr = gHash(ri + c + 5.1); } else if (d < d2) d2 = d; }
      gap = sqrt(d2) - sqrt(d1); veinW = smoothstep(0.034, 0.006, gap) * smoothstep(0.44, 0.66, gNoise(gUv * 0.043 + 21.0));
    }
    if (riftW > 0.003) {
      float lip = smoothstep(0.12, 0.05, gap);
      vec3 slate = mix(vec3(0.115, 0.125, 0.185), vec3(0.225, 0.215, 0.33), idr * 0.6 + n2 * 0.4) * (0.55 + 0.5 * gravDet.g);
      vec3 lichen = mix(vec3(0.13, 0.16, 0.30), vec3(0.24, 0.20, 0.42), n3);
      slate = mix(slate, lichen, smoothstep(0.46, 0.72, n1 * 0.6 + n2 * 0.4) * 0.8); slate *= 1.0 - 0.72 * smoothstep(0.055, 0.012, gap); slate += vec3(0.05, 0.05, 0.075) * lip * (1.0 - smoothstep(0.055, 0.035, gap));
      col = mix(col, slate, riftW * 0.92);
    }
    if (ashW > 0.003) {
      vec3 ash = mix(vec3(0.105, 0.092, 0.090), vec3(0.30, 0.265, 0.250), smoothstep(0.30, 0.78, n1 * 0.55 + n2 * 0.45)) * (0.5 + 0.55 * gravDet.g);
      ash = mix(ash, vec3(0.060, 0.052, 0.054) * (0.6 + 0.6 * gravDet.g), smoothstep(0.35, 0.7, idr) * 0.6) * (1.0 - 0.7 * smoothstep(0.07, 0.015, gap));
      col = mix(col, ash, ashW * 0.92);
    }
    col *= 0.94 + n3 * 0.12;

    // Ashenvale Bastion plaza: procedural flagstones aligned cleanly inside fortress walls (x=±23.5, z=-9.5..30.5)
    float dPlaza = length(gUv - vec2(0.0, 10.5));
    float dPlazaCenter = length(gUv - vec2(0.0, 8.0));
    float fortRect = (1.0 - smoothstep(22.4, 23.8, abs(gUv.x))) * smoothstep(-9.9, -8.5, gUv.y) * (1.0 - smoothstep(29.5, 30.9, gUv.y));
    float southBlvd = (1.0 - smoothstep(3.6, 5.4, abs(gUv.x))) * smoothstep(28.0, 30.5, gUv.y) * (1.0 - smoothstep(35.0, 46.0, gUv.y));
    float northApron = (1.0 - smoothstep(3.0, 4.6, abs(gUv.x))) * smoothstep(-17.0, -11.5, gUv.y) * (1.0 - smoothstep(-9.8, -8.0, gUv.y));
    float townPave = clamp(max(fortRect, max(southBlvd, northApron)), 0.0, 1.0);
    vec2 fq = gUv * 0.62;
    fq.x += mod(floor(fq.y), 2.0) * 0.5;
    vec2 fid = floor(fq), ff = fract(fq);
    float grout = smoothstep(0.0, 0.07, min(min(ff.x, 1.0 - ff.x), min(ff.y, 1.0 - ff.y)));
    vec3 flag = mix(vec3(0.60, 0.56, 0.50), vec3(0.74, 0.69, 0.60), gHash(fid)) * mix(0.72, 1.0, grout);
    float bastionCurb = smoothstep(0.55, 0.08, abs(dPlazaCenter - 12.6)) * 0.65 + smoothstep(0.36, 0.05, abs(dPlazaCenter - 7.4)) * 0.55 + smoothstep(0.5, 0.08, abs(dPlaza - 20.2)) * 0.55;
    if (uRealOn > 0.5) flag = pow(texture2D(uRealPave, gUv * 0.3).rgb, vec3(2.2)) * 1.05;   // mmo_realenv.js
    vec3 townFlag = mix(flag, vec3(0.70, 0.66, 0.58), clamp(bastionCurb, 0.0, 0.78) * (uRealOn > 0.5 ? 0.45 : 1.0));
    // Recessed bronze inlays around the rift, cooler worn stones in the shade.
    float townW = 1.0 - smoothstep(48.0, 70.0, length(gUv));
    if (townPave > 0.0 && uRealOn > 0.5) {
      vec2 delta = gUv - vec2(0.0, 8.0);
      float ring = abs(dPlazaCenter - 7.4);
      float rim = 1.0 - smoothstep(0.016, 0.052, abs(ring - 0.17));
      float tick = smoothstep(0.92, 0.998, cos(atan(delta.y, delta.x) * 48.0))
                 * (1.0 - smoothstep(0.06, 0.15, ring));
      float edges = smoothstep(13.5,22.0,abs(gUv.x));
      townFlag = mix(townFlag, vec3(.30,.31,.35), .18);
      townFlag *= mix(vec3(.73,.84,1.),vec3(1.12,1.04,.96), smoothstep(.28,.70,n1));
      townFlag *= (0.72 + n1 * 0.32 + n3 * 0.12) * mix(vec3(1.0), vec3(0.64,0.73,0.78),edges);
      townFlag = mix(townFlag, vec3(0.39,0.225,0.078) * (0.6 + n3), max(tick,rim) * 0.88);
    }
    col = mix(col, townFlag, smoothstep(0.26, 0.76, townPave) * townW);

    // First-60-seconds South Highway Landmarks ground accents: Old Windmill Ruins (-24, 66) & Fungal Fairy Ring (26, 71)
    float dMill = length(gUv - vec2(-24.0, 66.0));
    float millPad = smoothstep(8.4, 4.5, dMill + (n2 - 0.5) * 1.4);
    vec3 millEarth = mix(vec3(.19,.136,.084),vec3(.32,.255,.145),n2)*clamp(dirtDet,.52,1.52);
    col = mix(col,millEarth,millPad*.82);
    vec2 mpA = vec2(2.0, 52.0), mpB = vec2(-19.5, 65.5);
    vec2 mpV = mpB - mpA;
    float mpT = clamp(dot(gUv - mpA, mpV) / dot(mpV, mpV), 0.0, 1.0);
    float dMillPath = length(gUv - (mpA + mpV * mpT));
    float millPathM = smoothstep(2.4, 1.05, dMillPath + (n3 - 0.5) * 0.65);
    col = mix(col, trailC * 0.95, millPathM * 0.84);
    col *= .52+.48*smoothstep(3.35,5.85,dMill+(n3-.5)*.55);

    float dFairy = length(gUv - vec2(26.0, 71.0));
    float fairyMoss = smoothstep(6.6, 3.2, dFairy + (n2 - 0.5) * 1.1);
    col = mix(col, vec3(0.14, 0.46, 0.30), fairyMoss * 0.62);
    float fairyPond = uRingOn * smoothstep(2.9, 1.85, dFairy + (n3 - 0.5) * 0.35);
    vec3 fairyWater = mix(vec3(0.11, 0.38, 0.50), vec3(0.28, 0.70, 0.78), smoothstep(2.5, 0.4, dFairy));
    col = mix(col, fairyWater, fairyPond * 0.88);

    for (int hi = 0; hi < 8; hi++) {
      vec4 hm = uHamlets[hi];
      float dH = length(gUv - hm.xy);
      float rH = hm.z;
      float hMask = smoothstep(rH + 2.4, rH - 1.2, dH);
      if (hMask > 0.001) {
        vec3 hCol;
        if (hm.w > 0.75) {
          vec2 aUv = gUv * 0.48;
          vec2 af = fract(aUv);
          float seam = smoothstep(0.0, 0.06, min(min(af.x, 1.0 - af.x), min(af.y, 1.0 - af.y)));
          vec3 slateA = mix(vec3(0.24, 0.28, 0.40), vec3(0.32, 0.38, 0.54), gHash(floor(aUv)));
          hCol = slateA * mix(0.68, 1.0, seam);
          float hCurb = smoothstep(0.55, 0.08, abs(dH - (rH - 1.6))) + smoothstep(0.35, 0.05, abs(dH - 8.5)) * 0.65;
          hCol = mix(hCol, vec3(0.38, 0.68, 0.85), clamp(hCurb * 0.65, 0.0, 0.75));
        } else {
          vec3 baseStone = hm.w > 0.25 ? flag * vec3(0.58, 0.56, 0.62) : flag;
          float hCurb = smoothstep(0.55, 0.08, abs(dH - (rH - 1.6))) + smoothstep(0.35, 0.05, abs(dH - 8.5)) * 0.6;
          vec3 curbTint = hm.w > 0.25 ? vec3(0.46, 0.44, 0.50) : vec3(0.76, 0.72, 0.64);
          hCol = mix(baseStone, curbTint, clamp(hCurb * 0.65, 0.0, 0.75));
        }
        col = mix(col, hCol, hMask);
      }
    }

    lavaW = smoothstep(0.08, 0.16, ca.r - ca.g) * smoothstep(0.32, 0.22, ca.g);
    // albedo calibrated for the HDR sun + sky fill so ACES keeps colours saturated (not washed out)
    diffuseColor.rgb = col * uAlbedoScale;
  `;
  const GROUND_EMISSIVE = `
    float dSanct = length(gUv - vec2(0.0, 8.0));
    totalEmissiveRadiance += vec3(0.92, 0.68, 0.22) * (smoothstep(0.2, 0.0, abs(dSanct - 7.4)) + smoothstep(0.13, 0.0, abs(dSanct - 4.2))) * 0.42;
    float seep = (0.55 + 0.45 * gNoise(gUv * 0.7 + vec2(uTime * 0.12, -uTime * 0.07))) * ashW;
    totalEmissiveRadiance += (vec3(1.9, 0.62, 0.12) * veinW * veinW + vec3(0.55, 0.10, 0.015) * smoothstep(0.11, 0.0, gap) * step(0.002, veinW + 0.6 * smoothstep(0.44, 0.66, gNoise(gUv * 0.043 + 21.0)))) * seep;
    totalEmissiveRadiance += mix(vec3(0.10, 0.42, 0.62), vec3(0.42, 0.16, 0.80), gNoise(gUv * 0.03)) * veinW * veinW * riftW * (0.9 + 0.25 * sin(uTime * 0.8 + gUv.x * 0.22 + gUv.y * 0.17));
    if (snowW > 0.01) { vec2 sg = floor(gUv * 34.0); float sk = gHash(sg); totalEmissiveRadiance += vec3(0.55, 0.62, 0.70) * step(0.9965, sk) * snowW * smoothstep(26.0, 6.0, length(vViewPosition)) * pow(max(0.0, sin(sk * 900.0 + dot(normalize(vTerrW - cameraPosition), vec3(41.0, 23.0, 37.0)))), 6.0); }
    float dPlr = length(gUv - uPlayerPos.xz);
    float torchGlow = max(0.0, 1.0 - dPlr * 0.075);
    totalEmissiveRadiance += vec3(0.05, 0.034, 0.014) * torchGlow * torchGlow;
    float dFairyE = length(gUv - vec2(26.0, 71.0));
    float fairyRingGlow = smoothstep(5.8, 1.2, dFairyE) * (0.34 + 0.14 * sin(uTime * 2.2 + dFairyE * 0.9));
    totalEmissiveRadiance += vec3(0.18, 0.54, 0.84) * fairyRingGlow * uRingOn * 0.52;
  `;

  function makeGradientMap() {
    // Smooth direct light on desktop while retaining the mobile ramp.
    const data = new Uint8Array([66, 66, 70, 255, 116, 116, 116, 255, 158, 156, 150, 255]);
    const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = window.matchMedia('(pointer: coarse)').matches ? THREE.NearestFilter : THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  // ---------------------------------------------------------------------------
  // 3) Game integration
  // ---------------------------------------------------------------------------
  ChronoRiftCoOpGame.splitWorldInit?.('world');
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld,
    updateMMOWorld: GP.updateMMOWorld,
    updateMouseWorld: GP.updateMouseWorld,
    spawnFloatingText: GP.spawnFloatingText
  };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      this.initTerrain();
    },

    initTerrain() {
      const N = this.terrainN, H = this.terrainHeights;
      if (!H) return;
      const half = W.half;
      const cell = (2 * half) / N;
      // RGBA float: height, -dh/dx, -dh/dz (normal components), 1
      let low = 0, high = 0;
      const data = new Float32Array(N * N * 4);
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const h = H[j * N + i];
          if (h < low) low = h;
          if (h > high) high = h;
          const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)];
          const hd = H[Math.max(0, j - 1) * N + i], hu = H[Math.min(N - 1, j + 1) * N + i];
          const o = (j * N + i) * 4;
          data[o] = h;
          data[o + 1] = -(hr - hl) / (2 * cell);
          data[o + 2] = -(hu - hd) / (2 * cell);
          // how open the spot is: 0 in a hollow, 1 on level ground or a crest (mmo_ground.js darkens hollows)
          data[o + 3] = Math.max(0, Math.min(1, 1 + (4 * h - hl - hr - hd - hu) / cell * .55));
        }
      }
      const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      TU.uTerrMap.value = tex;
      TU.uTerrN.value = N;
      TU.uTerrHalf.value = half;
      TU.uTerrOn.value = 1;
      this.terrainTex = tex;
      // exact CPU mirror of the GPU sampling (camera, aiming, culling, text)
      window.__terrainH = (x, z) => this.terrainVisualHeight(x, z);
      // shared pure-math helper (same seed + layout as every other client / a server)
      window.getTerrainHeight = (x, z) => this.worldGen.terrainHeight(x, z);
      this.buildTerrainGround(low, high);
    },

    // Bilinear sample of the baked grid — identical to terrSample() in the shader.
    terrainVisualHeight(x, z) {
      const H = this.terrainHeights;
      if (!H) return 0;
      const N = this.terrainN, half = W.half;
      let gx = (x / (2 * half) + 0.5) * N - 0.5;
      let gz = (z / (2 * half) + 0.5) * N - 0.5;
      const ix = Math.floor(gx), iz = Math.floor(gz);
      const fx = gx - ix, fz = gz - iz;
      const cx = (v) => Math.max(0, Math.min(N - 1, v));
      const x0 = cx(ix), x1 = cx(ix + 1), z0 = cx(iz), z1 = cx(iz + 1);
      const a = H[z0 * N + x0], b = H[z0 * N + x1], c = H[z1 * N + x0], d = H[z1 * N + x1];
      return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
    },

    buildTerrainGround(low, high) {
      // phones: same 3.7 m cells (grounding unchanged), 760 m across instead of 1100 (far edge is in fog): 86k triangles instead of 180k
      const LOWG = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || new URLSearchParams(location.search).get('fx') === 'low';
      const SIZE = LOWG ? 760 : 1100, SEG = LOWG ? 207 : 300;
      this._groundStep = SIZE / SEG;
      TU.uTerrCell.value.set(SIZE / SEG, SEG % 2 ? SIZE / SEG / 2 : 0);
      const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
      geo.rotateX(-Math.PI / 2);
      // Keep the original vertices, spacing and triangle diagonals. Pack
      // complete tiles into one reusable index buffer, not separate meshes.
      this._groundTiles = null;
      if (!LOWG && Number.isFinite(low) && Number.isFinite(high)) {
        const tiles = [], span = 20, step = this._groundStep;
        const indices = geo.index.array;
        for (let z = 0; z < SEG; z += span) for (let x = 0; x < SEG; x += span) {
          const block = new Uint32Array(span * span * 6);
          for (let row = 0; row < span; row++) {
            const start = ((z+row)*SEG + x)*6;
            block.set(indices.subarray(start, start + span*6), row*span*6);
          }
          tiles.push({ x: x*step-SIZE/2, z: z*step-SIZE/2, block, visible: true });
        }
        geo.index.setUsage(THREE.DynamicDrawUsage);
        this._groundTiles = { tiles, size: span*step, low: low-1, high: high+1,
          geometry: geo, box: new THREE.Box3(), frustum: new THREE.Frustum(), matrix: new THREE.Matrix4() };
      }
      const U = this.groundUniforms;
      U.uRingOn = window.CR_RING_GLOW || (window.CR_RING_GLOW = { value: 1 });         // off while Mycelord has torn the Fairy Ring up
      U.uField = { value: new THREE.Vector2() };
      U.uExterior = { value: 0 };
      U.uDeposit = { value: new THREE.Color() };
      U.uBedrock = { value: new THREE.Color() };
      U.uRimColor = U.uRimColor || { value: new THREE.Color(0xffd9a8) };
      U.uRimStrength = U.uRimStrength || { value: 0.22 };
      U.uAlbedoScale = U.uAlbedoScale || { value: 0.5 };
      const real = window.CR_GROUND && window.CR_PBR && CR_PBR.on && CR_GROUND.ready(this, U);      // mmo_ground.js: physically based ground
      const mat = real ? CR_GROUND.material(this, U) : new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: makeGradientMap() });
      mat.extensions = { derivatives: true };
      mat.defines = Object.assign({}, mat.defines, { NO_PERCH: 1 });      // the ground itself never rises with uPerch
      if (!real) mat.onBeforeCompile = (shader) => {
        injectTerrain(shader, mat);
        Object.assign(shader.uniforms, U);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\n' + GROUND_VERT_PARS)
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
            vec4 terrSmp = terrSample((modelMatrix * vec4(position, 1.0)).xz);
            objectNormal = normalize(vec3(terrSmp.g, 1.0, terrSmp.b));
            vTerrN = objectNormal;`)
          .replace('#include <project_vertex>', '#include <project_vertex>\n            vTerrW = terrW.xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\n' + GROUND_FRAG_PARS)
          .replace('#include <color_fragment>', '#include <color_fragment>\n float rockW = 0.0, lavaW = 0.0, snowW = 0.0, riftW = 0.0, ashW = 0.0, veinW = 0.0;\n' + GROUND_ALBEDO)
          .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
            vec3 facetW = normalize(cross(dFdx(vTerrW), dFdy(vTerrW)));
            if (facetW.y < 0.0) facetW = -facetW;
            vec3 facetV = normalize((viewMatrix * vec4(facetW, 0.0)).xyz);
            normal = normalize(mix(normal, facetV, rockW * 0.85));
            ${LOWG ? '' : `
            // Recover shallow paving and rock relief from the existing diffuse samples.
            // Derivative footprint attenuates both distant sparkle and grazing highlights.
            float grit = dot(diffuseColor.rgb, vec3(.28,.58,.14));
            vec2 grad = vec2(dFdx(grit),dFdy(grit));
            float relief = clamp(max(townPave,roadCore) + rockW,0.,1.);
            float rangeFade = 1. - smoothstep(9.,41.,length(vViewPosition));
            normal = normalize(normal - vec3(clamp(grad*1.72,vec2(-.15),vec2(.15)),0.)*rangeFade*relief);
            `}`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GROUND_EMISSIVE)
          .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
            float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
            outgoingLight += uRimColor * rimF * uRimStrength * (1.0 - rockW * 0.4);
            gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
      };
      const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      this.groundMesh.geometry.dispose();
      this.groundMesh.material.dispose();
      this.groundMesh.geometry = geo;
      this.groundMesh.material = mat;
      this.groundMesh.frustumCulled = false;
      this.groundMesh.receiveShadow = true;
      this.groundMesh.renderOrder = 2;   // after everything standing on it: hidden ground is then never shaded (~10% of a frame)
      this.groundMesh.castShadow = true; // hills cast golden-hour shadows across valleys
      this.groundMat = mat;
      this.updateTerrainGround(true);
    },

    updateTerrainCoverage() {
      const grid = this._groundTiles, mesh = this.groundMesh;
      if (!grid || !mesh.visible || grid.geometry !== mesh.geometry) return;
      const cam = this.camera, sun = this.sunLight;
      const { tiles, geometry, frustum, matrix, box, size } = grid;
      const full = !cam.isPerspectiveCamera || TU.uTerrAltOn.value > .5;
      let shadow = null;
      if (!full) {
        cam.updateMatrixWorld();
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
        // The shadow pass precedes the colour pass. Retain off-camera hills
        // inside the current sun frustum, even during a cinematic camera cut.
        if (mesh.castShadow && sun?.castShadow && this.renderer.shadowMap.enabled) {
          sun.updateMatrixWorld();
          sun.target.updateMatrixWorld();
          sun.shadow.updateMatrices(sun);
          shadow = sun.shadow.getFrustum();
        }
      }
      let changed = false;
      for (const tile of tiles) {
        const x = tile.x + mesh.position.x, z = tile.z + mesh.position.z;
        box.min.set(x-1, grid.low, z-1);
        box.max.set(x+size+1, grid.high, z+size+1);
        const visible = full || frustum.intersectsBox(box) || !!shadow && shadow.intersectsBox(box);
        if (visible !== tile.visible) { tile.visible = visible; changed = true; }
      }
      if (!changed) return;
      let count = 0;
      const index = geometry.index;
      for (const tile of tiles) {
        if (!tile.visible) continue;
        index.array.set(tile.block, count);
        count += tile.block.length;
      }
      geometry.setDrawRange(0, count);
      if (count) {
        index.updateRange.offset = 0;
        index.updateRange.count = count;
        index.needsUpdate = true;
      }
    },

    // The ground grid follows the hero, snapped to whole cells so vertices never "swim"
    updateTerrainGround() {
      if (!this.groundMesh || !this._groundStep) return;
      const s = this._groundStep * 2;
      this.groundMesh.position.set(Math.round(this.player.pos.x / s) * s, 0, Math.round(this.player.pos.z / s) * s);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateTerrainGround();
    },

    updateMouseWorld() {
      // aim against the ground plane at the hero's terrain height, keep logical y = 0
      const h = this.terrainVisualHeight ? this.terrainVisualHeight(this.player.pos.x, this.player.pos.z) : 0;
      this.groundPlane.constant = -h;
      orig.updateMouseWorld.call(this);
      this.groundPlane.constant = 0;
      this.mouseWorld.y = 0;
    },

    spawnFloatingText(worldPos, text, color, size) {
      const p = worldPos.clone();
      if (this.terrainVisualHeight) p.y += this.terrainVisualHeight(p.x, p.z);
      return orig.spawnFloatingText.call(this, p, text, color, size);
    }
  });
})();
