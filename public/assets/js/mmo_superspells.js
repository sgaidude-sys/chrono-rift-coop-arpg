/* =============================================================================
 * Chrono-Rift — Class-Signature Super Spells & Unified Environment Reactivity
 *
 *  Turns each class's Awakened Overdrive (R / slot 5) into an anime-scale
 *  signature Super Spell with unified environment reactivity:
 *   • Vanguard  — SOVEREIGN CLEAVE: full-screen diagonal slash beam -> 3-layer
 *                 obsidian-ink & molten-gold curved anime crescent wave ->
 *                 3D furrowed earth trench through parted grass -> clean 34°
 *                 diagonal halving of houses, towers, stalls, fences, trees,
 *                 rocks, boulders, bushes, pillars & crystals with Chrono-Rewind.
 *   • Berserker — CATACLYSM ERUPTION: sky-high crimson magic circles +
 *                 cel-shaded billowing anime fireball + shattered props.
 *   • Arcanist  — CHRONO SINGULARITY: event horizon + Fresnel lensing ring +
 *                 violet runic accretion disc + GPU spaghettifying forest.
 *   • Ranger    — TEMPEST SOVEREIGN: stacked cyan sky circles + supercell
 *                 storm cloud + twisting tornado funnel + gale-whipped forest.
 *   • Co-op & Bosses: Dual Convergence sky seal + Boss Phase/Major Cast circles.
 *
 *  Test harness: ?superlab=1 spawns overlooking Bastion house/tower + grove
 *  trees/rocks + meadow grass with instant action controls.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;

  const isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const QP = new URLSearchParams(location.search);
  const LAB = QP.has('superlab');
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }';
  const TU = window.TERRAIN_UNIFORMS || {};

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld,
    updateMMOWorld: GP.updateMMOWorld
  };

  // All wilderness chunk prop types that cleave/cataclysm can halve
  const SLICEABLE_CHUNK = {
    oak: 1, tree0: 1, tree1: 1, tree2: 1, tree3: 1,
    pine: 1, snowpine: 1, deadtree: 1,
    rock: 1, boulder: 1, lavarock: 1, icespike: 1,
    crystal: 1, bush: 1, pillar: 1, pylon: 1,
    grave: 1, mushroom: 1, cactus: 1, bones: 1
  };
  const WOOD_PROPS = { oak: 1, tree0: 1, tree1: 1, tree2: 1, tree3: 1, pine: 1, snowpine: 1, deadtree: 1, bush: 1 };

  // Placed structure & prop GLB files in worldProps eligible for halving
  const SLICEABLE_STRUCT = {
    'bg_medieval_house.glb': 1,
    'bg_medieval_tower.glb': 1,
    'bg_market_stall.glb': 1,
    'bg_fence_iron.glb': 1,
    'bg_fence_wood.glb': 1,
    'bg_scifi_citadel_wall.glb': 1,
    'prop_house_corner.glb': 1,
    'prop_wagon.glb': 1,
    'prop_barrel.glb': 1,
    'prop_crate.glb': 1,
    'prop_anvil.glb': 1,
    'prop_weaponstand.glb': 1,
    'prop_cauldron.glb': 1,
    'prop_bookstand.glb': 1,
    'prop_column_astra.glb': 1,
    'prop_column_pipes.glb': 1,
    'brazier_post': 1,
    'banner_standard': 1
  };

  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const _m4b = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const _up = new THREE.Vector3(0, 1, 0);
  const _idMat4 = new THREE.Matrix4();

  // ---------------------------------------------------------------------------
  // Sharp Angular Debris Shard Geometry (replaces Minecraft cubes!)
  // ---------------------------------------------------------------------------
  function buildShardGeometry() {
    const pos = [
      // Irregular tapered triangular/pentagonal shard (looks like stone/timber splinter)
      // Base triangle (wider bottom)
      -0.28, -0.14,  0.22,   0.30, -0.16,  0.14,  -0.04, -0.12, -0.32,
      // Tapered top ridge
      -0.12,  0.28,  0.08,   0.18,  0.22, -0.06,  -0.02,  0.34, -0.14
    ];
    // Expand into non-indexed flat-shaded faceted faces
    const v = [
      new THREE.Vector3(-0.30, -0.16,  0.24), // 0
      new THREE.Vector3( 0.32, -0.18,  0.14), // 1
      new THREE.Vector3(-0.04, -0.14, -0.34), // 2
      new THREE.Vector3(-0.14,  0.30,  0.10), // 3
      new THREE.Vector3( 0.20,  0.24, -0.04), // 4
      new THREE.Vector3(-0.02,  0.36, -0.16)  // 5
    ];
    const tris = [
      0, 2, 1, // bottom
      3, 4, 5, // top
      0, 1, 4,  0, 4, 3, // front face
      1, 2, 5,  1, 5, 4, // right face
      2, 0, 3,  2, 3, 5  // left face
    ];
    const outPos = new Float32Array(tris.length * 3);
    for (let i = 0; i < tris.length; i++) {
      const p = v[tris[i]];
      outPos[i * 3] = p.x; outPos[i * 3 + 1] = p.y; outPos[i * 3 + 2] = p.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------------------
  // 3D Sculpted Furrowed Earth Trench Geometry (raised side berms + central scar)
  // ---------------------------------------------------------------------------
  function buildFurrowGeometry() {
    const nx = 14, nz = 24;
    const g = new THREE.PlaneGeometry(1, 1, nx, nz);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i); // -0.5 .. +0.5 across width
      const z = pos.getZ(i); // -0.5 .. +0.5 along length
      const ax = Math.abs(x);
      const endFade = 1.0 - Math.pow(Math.min(1, Math.abs(z) * 2.0), 4.0);
      const n = Math.sin(x * 37.0 + z * 23.0) * 0.5 + Math.cos(x * 19.0 - z * 41.0) * 0.5;
      let y = 0;
      if (ax < 0.14) {
        y = 0.02; // deep carved center floor
      } else if (ax < 0.38) {
        // jagged raised dirt berm along both banks
        const arch = Math.sin(((ax - 0.14) / 0.24) * Math.PI);
        y = (0.38 + 0.16 * n) * arch;
      } else {
        y = 0.0;
      }
      pos.setY(i, y * endFade);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------------------
  // Curved Diagonal Anime Crescent Blade Geometry (forward-swept bow)
  // ---------------------------------------------------------------------------
  function buildCrescentWaveGeo() {
    const g = new THREE.PlaneGeometry(30, 11.5, 28, 6);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i); // -15 .. +15
      const y = pos.getY(i); // -5.75 .. +5.75 (leads forward along Y before rotation)
      const u = uv.getX(i) * 2.0 - 1.0; // -1 .. +1
      // Sweep crescent strongly forward toward ends & bow outward like anime wind slash
      const bowY = (1.0 - u * u) * 3.8;
      const bowlZ = -(1.0 - u * u) * 2.4 + (uv.getY(i) - 0.5) * 0.9;
      pos.setY(i, y + bowY);
      pos.setZ(i, bowlZ);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------------------
  // Procedural 512x512 crisp Runic Magic Circle CanvasTexture
  // ---------------------------------------------------------------------------
  function buildMagicCircleTex() {
    const S = 512, cx = 256, cy = 256;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const glowStroke = (lw, col) => {
      g.lineWidth = lw; g.strokeStyle = col;
      g.shadowColor = '#ffffff'; g.shadowBlur = lw * 2.1;
    };

    [[242, 7.5, 'rgba(255,255,255,0.98)'], [228, 3.0, 'rgba(255,255,255,0.82)'],
     [180, 6.5, 'rgba(255,255,255,0.96)'], [166, 2.5, 'rgba(255,255,255,0.75)'],
     [112, 4.5, 'rgba(255,255,255,0.92)'], [52, 3.5, 'rgba(255,255,255,0.95)']].forEach(([r, w, col]) => {
      glowStroke(w, col);
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    });

    g.shadowBlur = 0;
    const rg = g.createRadialGradient(cx, cy, 45, cx, cy, 244);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.26)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    rg.addColorStop(0.72, 'rgba(255,255,255,0.24)');
    rg.addColorStop(0.92, 'rgba(255,255,255,0.26)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cy, 244, 0, Math.PI * 2); g.fill();

    // 24 outer runes + 12 inner runes for authentic Shot-5 high-density magic seals
    const RUNES = 24;
    glowStroke(3.2, 'rgba(255,255,255,0.98)');
    for (let i = 0; i < RUNES; i++) {
      const a = (i / RUNES) * Math.PI * 2;
      g.save(); g.translate(cx, cy); g.rotate(a); g.beginPath();
      const k = i % 4;
      g.moveTo(0, -220); g.lineTo(0, -189);
      if (k === 0) { g.moveTo(-8, -214); g.lineTo(8, -198); g.moveTo(0, -204); g.lineTo(8, -217); }
      else if (k === 1) { g.moveTo(-8, -216); g.lineTo(0, -200); g.lineTo(8, -216); }
      else if (k === 2) { g.moveTo(0, -218); g.lineTo(9, -206); g.lineTo(0, -194); g.moveTo(-7, -200); g.lineTo(0, -206); }
      else { g.moveTo(-8, -217); g.lineTo(8, -217); g.moveTo(-6, -203); g.lineTo(7, -193); }
      g.stroke();
      if (i % 2 === 0) {
        g.beginPath();
        g.moveTo(0, -158); g.lineTo(0, -122);
        g.moveTo(-6, -150); g.lineTo(6, -134);
        g.stroke();
      }
      g.restore();
    }

    // Inner hexagram + octagram double star
    glowStroke(2.8, 'rgba(255,255,255,0.88)');
    for (let sq = 0; sq < 2; sq++) {
      const rot = sq * Math.PI * 0.25;
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        const x = cx + Math.cos(a) * 166, y = cy + Math.sin(a) * 166;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    glowStroke(2.2, 'rgba(255,255,255,0.72)');
    for (let tr = 0; tr < 2; tr++) {
      const rot = tr * Math.PI / 3;
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = rot + (i * Math.PI * 2) / 3;
        const x = cx + Math.cos(a) * 112, y = cy + Math.sin(a) * 112;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      glowStroke(1.8, 'rgba(255,255,255,0.55)');
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48);
      g.lineTo(cx + Math.cos(a) * 164, cy + Math.sin(a) * 164);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath();
      g.arc(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108, 4.5, 0, Math.PI * 2);
      g.fill();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function buildRuneCardTex() {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 96;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 64, 96);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = '#ffffff';
    g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(32, 12); g.lineTo(32, 84);
    g.moveTo(14, 28); g.lineTo(32, 14); g.lineTo(50, 34);
    g.moveTo(32, 46); g.lineTo(14, 66);
    g.moveTo(32, 54); g.lineTo(48, 70);
    g.stroke();
    const tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------------------------------------------------------------------------
  // GLSL Shaders (strictly GLSL ES 1.00, userData.noTerrain = true)
  // ---------------------------------------------------------------------------
  const SIMPLE_VERT = `
    #include <common>
    varying vec2 vUv;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    void main() {
      vUv = uv;
      vPosL = position;
      vNormalV = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  // 3-Layer Ink + Vivid Color Graphic Anime Crescent Blade (Berserker / Cleave)
  const CLEAVE_INK_FRAG = `
    uniform float uAlpha;
    uniform float uTime;
    uniform vec3 uColMain;
    uniform vec3 uColCore;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      float x = vUv.x * 2.0 - 1.0;
      float edgeFade = smoothstep(1.0, 0.72, abs(x));
      float bandTop = smoothstep(0.96, 0.84, vUv.y);
      float bandBot = smoothstep(0.14 + 0.25 * x * x, 0.42 + 0.22 * x * x, vUv.y);
      float mask = bandTop * bandBot * edgeFade;
      if (mask < 0.04) discard;

      float yN = clamp((vUv.y - 0.18) / 0.76, 0.0, 1.0);
      float streak = sin(yN * 28.0 + x * 4.5 - uTime * 14.0) * 0.5 + 0.5;
      float outerInk = step(0.76, yN) + step(yN, 0.16);
      float bandRib = smoothstep(0.32, 0.65, yN) * smoothstep(0.90, 0.68, yN);
      float sharpLine = step(0.86, sin(yN * 42.0 - uTime * 18.0));

      vec3 ink = vec3(0.055, 0.035, 0.055);
      vec3 col = mix(ink, uColMain * (0.85 + 0.6 * streak), bandRib * (0.65 + 0.35 * streak));
      col = mix(col, uColCore, smoothstep(0.68, 0.90, yN) * 0.9 + sharpLine * bandRib * 0.65);
      if (outerInk > 0.5 && yN < 0.82) col = ink;
      gl_FragColor = vec4(col, clamp(mask * uAlpha, 0.0, 0.98));
    }`;

  const CLEAVE_CORE_FRAG = `
    uniform float uAlpha;
    uniform vec3 uColMain;
    uniform vec3 uColCore;
    varying vec2 vUv;
    void main() {
      float x = vUv.x * 2.0 - 1.0;
      float edgeFade = smoothstep(1.0, 0.58, abs(x));
      float razor = smoothstep(0.18, 0.0, abs(vUv.y - 0.84));
      float aura = smoothstep(0.42, 0.0, abs(vUv.y - 0.74)) * 0.55;
      float a = (razor * 1.4 + aura) * edgeFade * uAlpha;
      if (a < 0.01) discard;
      vec3 c = mix(uColMain, uColCore, razor);
      gl_FragColor = vec4(min(c * 2.2, vec3(3.0)), clamp(a, 0.0, 1.0));
    }`;

  // 3D Sculpted Furrowed Earth Trench (Shots 2 & 3) + Radial Crater Fallback
  const FURROW_VERT = `
    ${TERR}
    uniform float uLift;
    varying vec2 vL;
    varying vec2 vW;
    varying vec3 vN;
    varying float vY;
    void main() {
      vL = position.xz;
      vY = position.y;
      vN = normalize(normalMatrix * normal);
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += terrainHeightAt(w.xz) + uLift;
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const FURROW_FRAG = `
    uniform float uAlpha;
    uniform float uHeat;
    uniform float uMode; // 0 = 3D earth furrow trench, 1 = radial crater
    uniform vec3 uGlowCol;
    varying vec2 vL;
    varying vec2 vW;
    varying vec3 vN;
    varying float vY;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float n = vn(vW * 1.15);
      float mask, seam;
      vec3 soil;
      if (uMode < 0.5) {
        float ax = abs(vL.x) * 2.0;
        float az = abs(vL.y) * 2.0;
        mask = (1.0 - smoothstep(0.72, 0.99, ax + (n - 0.5) * 0.24)) * (1.0 - smoothstep(0.84, 0.99, az));
        if (mask < 0.03) discard;
        // Lighting across upturned soil banks + deep trench floor
        float ndl = dot(normalize(vN), normalize(vec3(0.45, 0.78, 0.42))) * 0.5 + 0.5;
        float bermLit = smoothstep(0.12, 0.48, vY) * ndl;
        vec3 deepSoil = vec3(0.15, 0.095, 0.055);
        vec3 warmBank = vec3(0.44, 0.28, 0.15);
        soil = mix(deepSoil, warmBank, clamp(bermLit * 1.15 + n * 0.35, 0.0, 1.0));
        seam = smoothstep(0.18, 0.0, ax + (n - 0.5) * 0.08) * (1.0 - smoothstep(0.85, 0.98, az));
      } else {
        float r = length(vL) * 2.0;
        if (r > 1.0) discard;
        mask = smoothstep(1.0, 0.55, r + (n - 0.5) * 0.35);
        soil = vec3(0.10, 0.06, 0.04);
        float crack = smoothstep(0.09, 0.0, abs(vn(vW * 1.4) - 0.5));
        seam = (smoothstep(0.45, 0.0, r) + crack * 0.7) * mask;
      }
      vec3 col = soil + uGlowCol * (seam * uHeat * 2.2);
      gl_FragColor = vec4(min(col, vec3(2.6)), clamp(mask * uAlpha, 0.0, 1.0));
    }`;

  // Subtle Translucent Cel-Shaded Dust Puff (hugs ground outer banks without blocking split)
  const DUST_FRAG = `
    uniform float uAge;
    uniform float uSeed;
    uniform float uAlpha;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float n = vn(vPosL.xy * 2.2 + vPosL.z * 1.6 + uSeed);
      float cut = smoothstep(0.20, 0.96, uAge) * 1.05;
      if (n * 0.85 + 0.15 < cut) discard;
      float ndl = dot(normalize(vNormalV), normalize(vec3(0.45, 0.75, 0.45))) * 0.5 + 0.5;
      vec3 lightDust = vec3(0.70, 0.63, 0.54);
      vec3 darkDust = vec3(0.38, 0.32, 0.27);
      vec3 c = ndl > 0.52 ? lightDust : darkDust;
      float edge = smoothstep(0.0, 0.55, abs(vNormalV.z));
      gl_FragColor = vec4(c, clamp((1.0 - smoothstep(0.45, 1.0, uAge)) * 0.36 * edge * uAlpha, 0.0, 1.0));
    }`;

  // Boiling Anime Cauliflower Fireball Shader (Reference Shot 6 — strict varying match!)
  const CEL_PUFF_VERT = `
    uniform float uTime;
    uniform float uSeed;
    uniform float uAge;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    varying float vRidge;
    void main() {
      float b1 = abs(sin(position.x * 3.4 + uSeed + uTime * 3.2) * cos(position.y * 3.1 - uTime * 2.5 + uSeed) * sin(position.z * 3.5 + uSeed * 1.4));
      float b2 = sin(position.x * 6.8 - uTime * 4.5 + uSeed * 2.1) * cos(position.z * 6.5 + uTime * 3.8);
      float disp = b1 * 0.26 + b2 * 0.08;
      vRidge = clamp(b1 * 0.85 + b2 * 0.35, 0.0, 1.0);
      vec3 p = position * (0.94 + disp);
      vNormalV = normalize(normalMatrix * normalize(p + normal * 0.45));
      vPosL = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const CEL_PUFF_FRAG = `
    uniform float uTime;
    uniform float uAge;
    uniform float uAlpha;
    uniform float uSeed;
    uniform vec3 uCoreCol;
    uniform vec3 uMidCol;
    uniform vec3 uDarkCol;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    varying float vRidge;
    float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float n = vn(vPosL.xy * 2.8 + vec2(vPosL.z * 1.6, -uTime * 1.3) + uSeed);
      float cut = smoothstep(0.42, 0.98, uAge) * 1.08;
      if (n * 0.78 + (1.0 - vPosL.y * 0.22) * 0.22 < cut) discard;
      float ndl = dot(normalize(vNormalV), normalize(vec3(0.45, 0.72, 0.52))) * 0.5 + 0.5;
      // Sharp cel volcanic fire ramp: blinding solar cream -> gold-amber -> vermilion -> volcanic charcoal
      float heat = clamp((1.0 - uAge * 1.15) * 0.85 + ndl * 0.35 + vRidge * 0.28 + (n - 0.5) * 0.25, 0.0, 1.35);
      vec3 c;
      if (heat > 0.92) c = uCoreCol;
      else if (heat > 0.66) c = mix(uMidCol, vec3(1.0, 0.62, 0.08), 0.75);
      else if (heat > 0.38) c = uMidCol;
      else c = mix(uDarkCol, vec3(0.14, 0.07, 0.06), smoothstep(0.45, 0.95, uAge));
      float rim = pow(1.0 - max(0.0, abs(vNormalV.z)), 2.2);
      c += vec3(1.0, 0.52, 0.12) * rim * (1.0 - uAge) * 0.72;
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(uAlpha, 0.0, 1.0));
    }`;

  // Curved Interstellar Einstein Lensing Halo (Batch 2 Shot 3)
  const BH_LENS_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec3 vNormalV;
    varying vec2 vUv;
    void main() {
      float rim = 1.0 - max(0.0, abs(vNormalV.z));
      // Top & bottom curved photon-ring arcs + razor-sharp white Einstein ring
      float vertArc = 0.72 + 0.55 * abs(vNormalV.y);
      float einstein = smoothstep(0.56, 0.92, rim) * 1.65;
      float halo = smoothstep(0.16, 0.78, rim) * 0.55;
      float ripple = 0.86 + 0.14 * sin(rim * 22.0 - uTime * 9.0 + vNormalV.x * 5.0);
      float glow = (einstein + halo) * vertArc * ripple;
      vec3 c = mix(uColA, uColB, smoothstep(0.52, 0.92, rim)) * glow;
      gl_FragColor = vec4(min(c, vec3(3.2)), clamp(glow * uAlpha, 0.0, 1.0));
    }`;

  // Swirling Plasma Accretion Swirl Disc around Black Hole Horizon
  const BH_ACCRETION_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0 || r < 0.21) discard;
      float ang = atan(p.y, abs(p.x) > 1e-4 ? p.x : (p.x >= 0.0 ? 1e-4 : -1e-4));
      float sw = ang + (1.0 - r) * 6.5 - uTime * 3.8;
      float n = vn(vec2(cos(sw) * 2.5, sin(sw) * 2.5) + r * 6.0);
      float innerRim = smoothstep(0.38, 0.22, r);
      float outerFade = smoothstep(1.0, 0.42, r);
      float bands = smoothstep(0.28, 0.84, n + innerRim * 0.4);
      vec3 royalViolet = vec3(0.42, 0.14, 0.98);
      vec3 neonMag = vec3(0.88, 0.36, 1.0);
      vec3 hotWhite = vec3(1.0, 0.95, 0.88);
      vec3 c = mix(royalViolet, neonMag, bands);
      c = mix(c, hotWhite, innerRim * 0.92);
      gl_FragColor = vec4(min(c * 1.5, vec3(3.0)), clamp((bands * 0.72 + innerRim) * outerFade * uAlpha, 0.0, 1.0));
    }`;

  // Brooding Charcoal-Slate Supercell Storm Ceiling (Batch 2 Shots 1 & 2)
  const CLOUD_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.04 + 5.7; a *= 0.5; } return s; }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, abs(p.x) > 1e-4 ? p.x : (p.x >= 0.0 ? 1e-4 : -1e-4));
      float sw = ang + (1.0 - r) * 4.4 - uTime * 1.6;
      vec2 sp = vec2(cos(sw), sin(sw)) * (r * 3.8);
      float n = fbm(sp + uTime * 0.25);
      float edge = smoothstep(1.0, 0.48, r + (n - 0.5) * 0.25);
      vec3 darkStorm = vec3(0.11, 0.14, 0.19);
      vec3 midStorm  = vec3(0.24, 0.28, 0.34);
      vec3 hiStorm   = vec3(0.42, 0.47, 0.55);
      vec3 eyeRim    = vec3(0.35, 0.62, 0.72);
      vec3 c = mix(darkStorm, midStorm, smoothstep(0.24, 0.58, n));
      c = mix(c, hiStorm, smoothstep(0.58, 0.88, n) * 0.65);
      c = mix(c, eyeRim, smoothstep(0.24, 0.05, r) * 0.35);
      gl_FragColor = vec4(c, clamp(edge * uAlpha * 0.96, 0.0, 1.0));
    }`;

  // Sculpted Coiled Dark Storm Funnel (NormalBlending opaque-mass look, Batch 2 Shot 2)
  const TORNADO_VERT = `
    uniform float uTime;
    uniform float uRise;
    varying vec2 vUv;
    varying vec3 vNormalV;
    void main() {
      vUv = uv;
      vec3 p = position;
      float h = clamp(uv.y, 0.0, 1.0);
      float ang = uv.x * 6.28318;
      float coil = sin(h * 30.0 - uTime * 8.0 + ang * 2.0) * (0.14 + h * 0.18);
      float radial = (mix(1.05, 7.6, pow(h, 1.45)) + coil) * mix(0.45, 1.0, uRise);
      p.xz *= radial;
      p.x += sin(h * 4.8 - uTime * 4.0) * (0.45 + h * 1.15);
      p.z += cos(h * 4.1 - uTime * 3.4) * (0.35 + h * 1.05);
      p.y *= uRise;
      vec3 bumpN = normalize(normal + vec3(cos(ang), 0.15, sin(ang)) * (coil * 1.4));
      vNormalV = normalize(normalMatrix * bumpN);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const TORNADO_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    varying vec3 vNormalV;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float u = vUv.x * 6.28318;
      float h = vUv.y;
      float spiral = vn(vec2(vUv.x * 8.0 + h * 6.0 - uTime * 3.6, h * 11.0 - uTime * 2.1));
      float coilBand = 0.5 + 0.5 * sin(u * 2.0 + h * 26.0 - uTime * 11.0);
      float ndl = dot(normalize(vNormalV), normalize(vec3(0.45, 0.65, 0.55))) * 0.5 + 0.5;
      float density = clamp(spiral * 0.55 + coilBand * 0.28 + ndl * 0.35, 0.0, 1.0);
      float env = smoothstep(0.0, 0.05, h) * smoothstep(1.0, 0.90, h);
      vec3 shadowStorm = vec3(0.13, 0.15, 0.20);
      vec3 midStorm    = vec3(0.28, 0.32, 0.39);
      vec3 silverStorm = vec3(0.48, 0.54, 0.62);
      vec3 c = mix(shadowStorm, midStorm, smoothstep(0.26, 0.60, density));
      c = mix(c, silverStorm, smoothstep(0.60, 0.90, density));
      gl_FragColor = vec4(c, clamp((0.76 + 0.22 * coilBand) * env * uAlpha, 0.0, 0.98));
    }`;

  // Translucent Swirling Wind-Shear Outer Veil wrapping the Dark Funnel
  const TORNADO_VEIL_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    varying vec3 vNormalV;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float h = vUv.y;
      float s = vn(vec2(vUv.x * 10.0 + h * 7.0 - uTime * 5.2, h * 12.0 - uTime * 2.5));
      float streak = smoothstep(0.62, 0.94, s) * smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.72, h);
      if (streak < 0.02) discard;
      vec3 c = mix(vec3(0.36, 0.85, 0.96), vec3(0.88, 0.96, 1.0), streak);
      gl_FragColor = vec4(c, clamp(streak * 0.42 * uAlpha, 0.0, 1.0));
    }`;

  // Colossal Sculpted Radiant Golden Paladin Broadsword (~18m tall, unmistakable silhouette!)
  function buildPaladinSwordGroup(alphaScale) {
    const g = new THREE.Group();
    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x3b2608, emissive: new THREE.Color(0x5a3606), emissiveIntensity: 0.45,
      roughness: 0.35, metalness: 0.85
    });
    const goldBladeMat = new THREE.MeshStandardMaterial({
      color: 0xffd25a, emissive: new THREE.Color(0xff9a1a), emissiveIntensity: 1.05,
      roughness: 0.22, metalness: 0.78
    });
    const whiteCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffce4, transparent: true, opacity: 0.95 * alphaScale,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    const hiltMat = new THREE.MeshStandardMaterial({
      color: 0xffe498, emissive: new THREE.Color(0xd99420), emissiveIntensity: 0.75,
      roughness: 0.28, metalness: 0.88
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xffb830, transparent: true, opacity: 0.28 * alphaScale,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    [darkBronzeMat, goldBladeMat, whiteCoreMat, hiltMat, auraMat].forEach(m => { m.userData.noTerrain = true; });

    // Outer dark-bronze bevel frame so sword stands out violently against golden light & sky
    const edgeGeo = new THREE.CylinderGeometry(1.42, 0.06, 13.8, 4, 1);
    edgeGeo.rotateY(Math.PI * 0.25);
    edgeGeo.scale(1.18, 1.0, 0.16);
    edgeGeo.translate(0, 6.9, 0);
    const edgeBlade = new THREE.Mesh(edgeGeo, darkBronzeMat);

    // Inner gleaming golden blade
    const bladeGeo = new THREE.CylinderGeometry(1.05, 0.04, 13.5, 4, 1);
    bladeGeo.rotateY(Math.PI * 0.25);
    bladeGeo.scale(1.12, 1.0, 0.26);
    bladeGeo.translate(0, 6.85, 0);
    const blade = new THREE.Mesh(bladeGeo, goldBladeMat);

    // Blinding central fuller core
    const fullerGeo = new THREE.CylinderGeometry(0.32, 0.03, 12.6, 4, 1);
    fullerGeo.rotateY(Math.PI * 0.25);
    fullerGeo.scale(0.85, 1.0, 0.34);
    fullerGeo.translate(0, 7.1, 0);
    const fuller = new THREE.Mesh(fullerGeo, whiteCoreMat);

    // Winged crossguard
    const guardGeo = new THREE.BoxGeometry(5.6, 0.82, 0.95);
    guardGeo.translate(0, 13.9, 0);
    const guard = new THREE.Mesh(guardGeo, hiltMat);

    const guardTrimGeo = new THREE.BoxGeometry(6.1, 0.42, 1.15);
    guardTrimGeo.translate(0, 13.9, 0);
    const guardTrim = new THREE.Mesh(guardTrimGeo, darkBronzeMat);

    // Royal hilt & pommel crest
    const gripGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.6, 8);
    gripGeo.translate(0, 15.9, 0);
    const grip = new THREE.Mesh(gripGeo, darkBronzeMat);

    const pommelGeo = new THREE.OctahedronGeometry(0.75, 0);
    pommelGeo.translate(0, 18.0, 0);
    const pommel = new THREE.Mesh(pommelGeo, goldBladeMat);

    // Subtle outer radiant aura shell
    const auraGeo = new THREE.CylinderGeometry(1.75, 0.14, 14.2, 4, 1);
    auraGeo.rotateY(Math.PI * 0.25);
    auraGeo.scale(1.22, 1.0, 0.42);
    auraGeo.translate(0, 7.1, 0);
    const aura = new THREE.Mesh(auraGeo, auraMat);

    g.add(edgeBlade, blade, fuller, guardTrim, guard, grip, pommel, aura);
    g.userData.mats = [darkBronzeMat, goldBladeMat, whiteCoreMat, hiltMat, auraMat];
    g.userData.geos = [edgeGeo, bladeGeo, fullerGeo, guardGeo, guardTrimGeo, gripGeo, pommelGeo, auraGeo];
    g.userData.auraMat = auraMat;
    g.userData.coreMat = whiteCoreMat;
    return g;
  }

  // Build reusable full-screen diagonal slash beam overlay (supports Gold or Crimson-Magma tint)
  function ensureScreenSlashOverlay(filterCss) {
    let el = document.getElementById('super-cleave-screen');
    if (el) {
      el.style.filter = filterCss || '';
      return el;
    }
    el = document.createElement('div');
    el.id = 'super-cleave-screen';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:420;opacity:0;transform-origin:center;mix-blend-mode:screen;';
    if (filterCss) el.style.filter = filterCss;
    el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;display:block">
      <defs>
        <linearGradient id="sc-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff8c8" stop-opacity="0.1"/>
          <stop offset="22%" stop-color="#ffd966" stop-opacity="0.95"/>
          <stop offset="50%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="80%" stop-color="#ffb830" stop-opacity="0.92"/>
          <stop offset="100%" stop-color="#ffd966" stop-opacity="0.1"/>
        </linearGradient>
        <filter id="sc-glow"><feGaussianBlur stdDeviation="0.9"/></filter>
      </defs>
      <!-- Outer golden diagonal halo -->
      <polygon points="-2,6 104,88 100,94 -6,12" fill="url(#sc-g)" filter="url(#sc-glow)" opacity="0.88"/>
      <!-- Razor-sharp white-hot core blade -->
      <polygon points="0,8 102,90 99.5,91.8 -1,9.6" fill="#ffffff"/>
      <!-- Parallel fine anime cut hairlines -->
      <line x1="6" y1="2" x2="104" y2="80" stroke="#ffe58a" stroke-width="0.35" opacity="0.8"/>
      <line x1="-2" y1="16" x2="94" y2="95" stroke="#ffe58a" stroke-width="0.32" opacity="0.72"/>
    </svg>`;
    document.body.appendChild(el);
    return el;
  }

  // Warm heat-haze screen-edge vignette overlay during Cataclysm Eruption detonation (Shot 6)
  function ensureCataclysmGlowOverlay() {
    let el = document.getElementById('super-cataclysm-glow');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'super-cataclysm-glow';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:415;opacity:0;'
      + 'background:radial-gradient(ellipse at center, rgba(255,120,20,0) 42%, rgba(255,90,15,0.42) 82%, rgba(255,140,30,0.68) 100%);';
    document.body.appendChild(el);
    return el;
  }

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initSuperSpells(); } catch (e) { console.warn('[SuperSpells] init failed', e); }
      if (LAB) this.initSuperLab();
    },

    isSuperLite() {
      return !!(isTouch || QP.get('fx') === 'low' || this.gfxQuality === 'low' || this._superForceLite);
    },

    superGroundY(x, z) {
      return this.terrainVisualHeight ? this.terrainVisualHeight(x, z) : 0;
    },

    initSuperSpells() {
      if (this._super) return;
      const lite = this.isSuperLite();
      const maxDebris = lite ? 56 : 140;
      const maxRunes = lite ? 24 : 48;

      const magicTex = buildMagicCircleTex();
      const runeTex = buildRuneCardTex();

      // Shared 1-draw-call SHARP ANGULAR SHARD pool (wood splinters, roof tiles, stone chunks)
      const debGeo = buildShardGeometry();
      const debMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.05 });
      debMat.userData.noTerrain = true;
      const debInst = new THREE.InstancedMesh(debGeo, debMat, maxDebris);
      for (let i = 0; i < maxDebris; i++) debInst.setColorAt(i, new THREE.Color(1, 1, 1));
      debInst.count = 0;
      debInst.frustumCulled = false;
      debInst.castShadow = false;
      debInst.receiveShadow = false;
      debInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(debInst);

      // Shared 1-draw-call rising runes pool
      const runeGeo = new THREE.PlaneGeometry(0.48, 0.78);
      const runeMat = new THREE.MeshBasicMaterial({
        map: runeTex, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      runeMat.userData.noTerrain = true;
      const runeInst = new THREE.InstancedMesh(runeGeo, runeMat, maxRunes);
      for (let i = 0; i < maxRunes; i++) runeInst.setColorAt(i, new THREE.Color(1, 1, 1));
      runeInst.count = 0;
      runeInst.frustumCulled = false;
      runeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(runeInst);

      const discGeo = new THREE.PlaneGeometry(2, 2);
      discGeo.rotateX(-Math.PI / 2);
      const furrowGeo = buildFurrowGeometry();
      const craterGeo = new THREE.PlaneGeometry(1, 1, 12, 12);
      craterGeo.rotateX(-Math.PI / 2);
      const puffGeo = new THREE.IcosahedronGeometry(1.0, lite ? 1 : 2);
      const dustGeo = new THREE.IcosahedronGeometry(1.0, 1);
      const bhSphereGeo = new THREE.SphereGeometry(1.0, lite ? 16 : 24, lite ? 12 : 18);
      const tornadoGeo = new THREE.CylinderGeometry(1.0, 0.85, 15.8, lite ? 20 : 28, 22, true);
      tornadoGeo.translate(0, 7.9, 0);
      const crescentGeo = buildCrescentWaveGeo();
      const streakGeo = new THREE.PlaneGeometry(0.16, 12.0);

      this._super = {
        magicTex, runeTex,
        debInst, debItems: [], maxDebris,
        runeInst, runeItems: [], maxRunes,
        discGeo, furrowGeo, craterGeo, puffGeo, dustGeo, bhSphereGeo, tornadoGeo, crescentGeo, streakGeo,
        skyCircles: [], gouges: [], puffs: [], dusts: [], blackHoles: [], tornadoes: [],
        swords: [], cleaves: [], flashPlanes: [], slicedItems: [], timelines: [], slashTimers: []
      };
      this._superSkyTint = {
        strength: 0, target: 0, timer: 0,
        horizon: new THREE.Color(0x1f1738),
        zenith: new THREE.Color(0x0b081b),
        fog: new THREE.Color(0x1b1530)
      };
      this._superCamBlend = 0;
      this._superCamTimer = 0;
      this._superCamHold = 0;
      this._superCamPitch = 0.22;
      this._superCamZoom = 13.0;
    },

    // Temporary smooth low-angle anime camera framing (returns cleanly after hold)
    triggerSuperCamera(pitch, zoom, holdSec) {
      if (LAB) return; // keep SuperLab orbit under tester control
      this._superCamPitch = pitch;
      this._superCamZoom = Math.max(zoom, this.cameraZoom || 10);
      this._superCamHold = holdSec;
    },

    setSuperSkyTint(horizonHex, zenithHex, fogHex, dur) {
      const st = this._superSkyTint;
      if (!st) return;
      st.horizon.setHex(horizonHex);
      st.zenith.setHex(zenithHex);
      st.fog.setHex(fogHex);
      st.target = 0.72;
      st.timer = dur;
    },

    spawnFloatingRunes(x, z, radius, heightMin, heightMax, count, colHex) {
      const S = this._super;
      if (!S) return;
      const col = _c.setHex(colHex);
      for (let i = 0; i < count; i++) {
        if (S.runeItems.length >= S.maxRunes) S.runeItems.shift();
        const a = Math.random() * Math.PI * 2;
        const rr = radius * (0.45 + 0.6 * Math.random());
        const rx = x + Math.cos(a) * rr, rz = z + Math.sin(a) * rr;
        const gy = this.superGroundY(rx, rz);
        S.runeItems.push({
          x: rx, y: gy + heightMin + Math.random() * (heightMax - heightMin), z: rz,
          vx: (Math.random() - 0.5) * 0.4, vy: 1.4 + Math.random() * 2.2, vz: (Math.random() - 0.5) * 0.4,
          s: 0.7 + Math.random() * 0.65,
          r: col.r, g: col.g, b: col.b,
          age: 0, life: 1.1 + Math.random() * 1.1
        });
      }
    },

    spawnDebrisBurst(x, z, count, speed, colHex, opts = {}) {
      const S = this._super;
      if (!S) return;
      const col = _c.setHex(colHex);
      const gy = this.superGroundY(x, z);
      for (let i = 0; i < count; i++) {
        if (S.debItems.length >= S.maxDebris) S.debItems.shift();
        const a = opts.dir ? (Math.atan2(opts.dir.z, opts.dir.x) + (Math.random() - 0.5) * (opts.cone || 1.6)) : (Math.random() * Math.PI * 2);
        const spd = speed * (0.45 + 0.85 * Math.random());
        S.debItems.push({
          x: x + (Math.random() - 0.5) * (opts.spread || 1.1),
          y: gy + (opts.startY || 0.7) + Math.random() * (opts.spreadY || 1.0),
          z: z + (Math.random() - 0.5) * (opts.spread || 1.1),
          vx: Math.cos(a) * spd,
          vy: (opts.up || 6.5) * (0.45 + 0.85 * Math.random()),
          vz: Math.sin(a) * spd,
          rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
          vrx: (Math.random() - 0.5) * 10, vry: (Math.random() - 0.5) * 10, vrz: (Math.random() - 0.5) * 10,
          s: (opts.scale || 1.0) * (0.55 + Math.random() * 1.15),
          r: col.r * (0.82 + Math.random() * 0.36),
          g: col.g * (0.82 + Math.random() * 0.36),
          b: col.b * (0.82 + Math.random() * 0.36),
          age: 0, life: opts.life || (2.4 + Math.random() * 1.4),
          vortex: opts.vortex || null
        });
      }
    },

    spawnDustBillow(x, z, count, scale = 1.4) {
      const S = this._super;
      if (!S) return;
      const cap = this.isSuperLite() ? 10 : 22;
      const gy = this.superGroundY(x, z);
      for (let i = 0; i < count; i++) {
        if (S.dusts.length >= cap) {
          const old = S.dusts.shift();
          if (old.mesh.parent) old.mesh.parent.remove(old.mesh);
          old.mat.dispose();
        }
        const mat = new THREE.ShaderMaterial({
          uniforms: { uAge: { value: 0 }, uSeed: { value: Math.random() * 20 }, uAlpha: { value: 1.0 } },
          vertexShader: SIMPLE_VERT, fragmentShader: DUST_FRAG,
          transparent: true, depthWrite: false, side: THREE.FrontSide
        });
        mat.userData.noTerrain = true;
        const mesh = new THREE.Mesh(S.dustGeo, mat);
        const a = Math.random() * Math.PI * 2;
        mesh.position.set(x + Math.cos(a) * 1.8, gy + 0.2 + Math.random() * 0.3, z + Math.sin(a) * 1.8);
        mesh.scale.setScalar(0.25);
        mesh.renderOrder = 9;
        this.scene.add(mesh);
        S.dusts.push({
          mesh, mat,
          vx: Math.cos(a) * (1.8 + Math.random() * 2.4),
          vy: 0.45 + Math.random() * 0.9,
          vz: Math.sin(a) * (1.8 + Math.random() * 2.4),
          maxS: scale * (0.42 + Math.random() * 0.35),
          age: 0, dur: 0.7 + Math.random() * 0.35
        });
      }
    },

    spawnSkyMagicCircles(pos, opts = {}) {
      const S = this._super;
      if (!S || !pos) return;
      const lite = this.isSuperLite();
      const layers = lite ? Math.min(3, opts.layers || 2) : (opts.layers || 3);
      const baseR = opts.radius || 8.5;
      const dur = opts.dur || 2.2;
      const baseCol = new THREE.Color(opts.color || 0xff9a44);
      const colList = Array.isArray(opts.colors) ? opts.colors : null;
      const heights = Array.isArray(opts.heights) ? opts.heights : null;
      const radii = Array.isArray(opts.radii) ? opts.radii : null;
      const alphaScale = opts.alphaScale || (opts.isBoss ? 0.78 : 1.0);
      const gy = this.superGroundY(pos.x, pos.z);
      const hScale = opts.heightScale || 1.0;

      for (let i = 0; i < layers; i++) {
        const col = colList ? new THREE.Color(colList[i % colList.length]) : baseCol;
        const mat = new THREE.MeshBasicMaterial({
          map: S.magicTex, color: col, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        mat.userData.noTerrain = true;
        const mesh = new THREE.Mesh(S.discGeo, mat);
        const h = gy + (heights ? heights[i % heights.length] : (i === 0 ? 1.0 : (5.0 + (i - 1) * 4.8))) * hScale;
        const r = radii ? radii[i % radii.length] : baseR * (0.65 + i * 0.25);
        mesh.position.set(pos.x, h, pos.z);
        mesh.scale.setScalar(0.1);
        mesh.renderOrder = 14 + i;
        this.scene.add(mesh);
        S.skyCircles.push({
          mesh, mat, targetScale: r,
          rotSpeed: (i % 2 ? 1 : -1) * (0.45 + i * 0.22),
          age: -i * 0.06, dur, alphaScale
        });
      }
      this.spawnFloatingRunes(pos.x, pos.z, baseR * 0.92, 0.8, 13 * hScale, opts.runeCount || (lite ? 12 : 24), opts.accent || opts.color || 0xffd56b);
    },

    spawnCataclysmConduit(pos, height, colHex, dur, alphaScale) {
      const S = this._super;
      if (!S || !pos) return;
      const gy = this.superGroundY(pos.x, pos.z);
      const geo = new THREE.CylinderGeometry(0.45, 2.6, height, 12, 1, true);
      geo.translate(0, height * 0.5, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: colHex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, gy + 0.1, pos.z);
      mesh.renderOrder = 13;
      this.scene.add(mesh);
      S.flashPlanes.push({
        mesh, geo, mat, age: 0, dur, baseOp: 0.42 * (alphaScale || 1.0), isPulse: true
      });
    },

    spawnGroundGouge(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({}, TU, {
          uLift: { value: opts.radial ? 0.09 : 0.03 },
          uAlpha: { value: 1.0 },
          uHeat: { value: 1.0 },
          uMode: { value: opts.radial ? 1.0 : 0.0 },
          uGlowCol: { value: new THREE.Color(opts.color || 0xffaa33) }
        }),
        vertexShader: FURROW_VERT,
        fragmentShader: FURROW_FRAG,
        transparent: true, depthWrite: !opts.radial, side: THREE.DoubleSide,
        polygonOffset: !!opts.radial, polygonOffsetFactor: -2, polygonOffsetUnits: -4
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(opts.radial ? S.craterGeo : S.furrowGeo, mat);
      const w = opts.width || 4.8, len = opts.length || 30.0;
      mesh.position.set(pos.x, 0, pos.z);
      mesh.rotation.y = opts.yaw || 0;
      mesh.scale.set(w, 1, len);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      S.gouges.push({ mesh, mat, age: 0, dur: opts.dur || 10.0, isFurrow: !opts.radial });
    },

    spawnCelExplosion(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const lite = this.isSuperLite();
      const radius = opts.radius || 8.5;
      const alphaScale = opts.alphaScale || 1.0;
      const gy = this.superGroundY(pos.x, pos.z);
      const coreCol = new THREE.Color(opts.coreCol || 0xfff8c4);
      const midCol = new THREE.Color(opts.midCol || 0xeb3a08);
      const darkCol = new THREE.Color(opts.darkCol || 0x5e1106);

      // Structured 3-Part Volcanic Mushroom / Dome Composition:
      // Ring 0: Ground blast collar; Ring 1: Rising core stem; Ring 2: Towering mushroom crown
      const nCollar = lite ? 5 : 8;
      const nStem = lite ? 2 : 3;
      const nCrown = lite ? 5 : 9;
      const total = nCollar + nStem + nCrown;

      for (let i = 0; i < total; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 }, uAge: { value: 0 }, uAlpha: { value: alphaScale },
            uSeed: { value: Math.random() * 30 },
            uCoreCol: { value: coreCol }, uMidCol: { value: midCol }, uDarkCol: { value: darkCol }
          },
          vertexShader: CEL_PUFF_VERT, fragmentShader: CEL_PUFF_FRAG,
          transparent: true, depthWrite: true, side: THREE.FrontSide
        });
        mat.userData.noTerrain = true;
        const mesh = new THREE.Mesh(S.puffGeo, mat);

        let rx, ry, rz, vx, vy, vz, maxS, delay, dur;
        if (i < nCollar) {
          const a = (i / nCollar) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const dist = radius * (0.28 + Math.random() * 0.30);
          rx = Math.cos(a) * dist; rz = Math.sin(a) * dist;
          ry = 0.7 + Math.random() * 1.4;
          vx = Math.cos(a) * (4.2 + Math.random() * 3.0);
          vz = Math.sin(a) * (4.2 + Math.random() * 3.0);
          vy = 1.6 + Math.random() * 2.2;
          maxS = radius * (0.28 + Math.random() * 0.14);
          delay = 0.02 + Math.random() * 0.04;
          dur = 1.15 + Math.random() * 0.35;
        } else if (i < nCollar + nStem) {
          const k = i - nCollar;
          const a = Math.random() * Math.PI * 2;
          rx = Math.cos(a) * 0.9; rz = Math.sin(a) * 0.9;
          ry = 1.6 + k * 2.0;
          vx = (Math.random() - 0.5) * 1.2; vz = (Math.random() - 0.5) * 1.2;
          vy = 4.6 + Math.random() * 2.2;
          maxS = radius * (0.34 + k * 0.06);
          delay = 0;
          dur = 1.25;
        } else {
          const k = i - nCollar - nStem;
          const a = (k / nCrown) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const dist = radius * (0.22 + Math.random() * 0.42);
          rx = Math.cos(a) * dist; rz = Math.sin(a) * dist;
          ry = 4.4 + Math.random() * 2.8;
          vx = Math.cos(a) * (2.2 + Math.random() * 2.6);
          vz = Math.sin(a) * (2.2 + Math.random() * 2.6);
          vy = 4.2 + Math.random() * 3.4;
          maxS = radius * (0.30 + Math.random() * 0.16);
          delay = 0.04 + (k % 3) * 0.03;
          dur = 1.3 + Math.random() * 0.4;
        }

        mesh.position.set(pos.x + rx, gy + ry, pos.z + rz);
        mesh.scale.setScalar(maxS * 0.45);
        mesh.renderOrder = 10;
        this.scene.add(mesh);
        S.puffs.push({ mesh, mat, vx, vy, vz, maxScale: maxS, age: -delay * 0.5, dur });
      }

      if (this.vfxShock) {
        this.vfxShock(_v.set(pos.x, 0, pos.z), radius * 1.85, 4.2, 0xff6218, 0xfff5c0, { r0: 1.2, dur: 0.7 });
        this.vfxShock(_v.set(pos.x, 4.5, pos.z), radius * 1.35, 3.2, 0xff9c14, 0xffffff, { r0: 0.8, dur: 0.55 });
      }
      if (this.vfxLight) this.vfxLight(pos, 24, 0xff6a20, 2.8, 0.95);
      // Large skyrocketing scorched masonry / basalt blocks flying through the fireball (Shot 6)
      this.spawnDebrisBurst(pos.x, pos.z, lite ? 24 : 52, 16.5, 0x5c3e2e, {
        spread: radius * 0.5, startY: 1.2, spreadY: 2.0, up: 15.0, scale: 1.45, life: 2.8
      });
    },

    // =========================================================================
    // Unified Zero-Allocation Shader Slicer (Buildings, Towers, Grove Trees,
    // Wilderness Trees, Rocks, Boulders, Bushes, Stalls, Fences, Pillars)
    // =========================================================================
    makeSliceMat(srcMat, sign, seamHex, interiorHex, childToGroup) {
      const src = Array.isArray(srcMat) ? srcMat[0] : srcMat;
      const m = new THREE.MeshStandardMaterial({
        map: (src && src.map) || null,
        color: (src && src.color) ? src.color.clone() : new THREE.Color(0xffffff),
        vertexColors: !!(src && src.vertexColors),
        emissive: (src && src.emissive) ? src.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: (src && src.emissiveMap) || null,
        emissiveIntensity: (src && src.emissiveIntensity !== undefined) ? src.emissiveIntensity : 1.0,
        roughness: (src && src.roughness !== undefined) ? src.roughness : 0.85,
        metalness: (src && src.metalness !== undefined) ? src.metalness : 0.04,
        alphaTest: (src && src.alphaTest) || 0,
        side: THREE.DoubleSide,
        transparent: false
      });
      const u = {
        uCutN: { value: new THREE.Vector3(0.45, 0.89, 0) },
        uCutD: { value: 1.6 },
        uCutSign: { value: sign },
        uSeamGlow: { value: 1.0 },
        uSeamCol: { value: new THREE.Color(seamHex) },
        uInteriorCol: { value: new THREE.Color(interiorHex) },
        uRewindGlow: { value: 0 },
        uChildToGroup: { value: childToGroup ? childToGroup.clone() : _idMat4.clone() }
      };
      m.onBeforeCompile = (shader) => {
        if (window.injectTerrain) window.injectTerrain(shader, m);
        Object.assign(shader.uniforms, u);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform mat4 uChildToGroup;\nvarying vec3 vCutLocal;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutLocal = (uChildToGroup * vec4(position, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform vec3 uCutN;
            uniform float uCutD;
            uniform float uCutSign;
            uniform float uSeamGlow;
            uniform vec3 uSeamCol;
            uniform vec3 uInteriorCol;
            uniform float uRewindGlow;
            varying vec3 vCutLocal;`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            float cutDist = dot(vCutLocal, uCutN) - uCutD;
            if (cutDist * uCutSign < 0.0) discard;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, uInteriorCol, 0.80);
            float seamBand = smoothstep(0.24, 0.0, abs(cutDist));
            totalEmissiveRadiance += uSeamCol * (seamBand * uSeamGlow * 2.8 + uRewindGlow * 0.65);`);
      };
      m.customProgramCacheKey = () =>
        'super-slice-' + (m.map ? 't' : 'n') + (m.emissiveMap ? 'e' : 'n') + (m.vertexColors ? 'v' : 'n') + (m.alphaTest > 0 ? 'a' : 'o');
      return { mat: m, u };
    },

    interiorHexForType(name) {
      if (!name) return 0x45413e;
      if (WOOD_PROPS[name] || /wood|fence_wood|wagon|barrel|crate|stall|house_corner/i.test(name)) {
        return /bush/i.test(name) ? 0x26481d : 0x6b4522;
      }
      if (/crystal|icespike/i.test(name)) return 0x5ee4ff;
      if (/house/i.test(name)) return 0x564638;
      return 0x454144; // stone / masonry / tower / rock
    },

    hideChunkEntry(entry, hide) {
      const { p, ch, pcx, pcz } = entry;
      p._sliced = hide;
      if (ch && ch.obstacles) {
        for (let i = 0; i < ch.obstacles.length; i++) {
          const o = ch.obstacles[i];
          if (Math.abs(o.x - p.x) < 0.05 && Math.abs(o.z - p.z) < 0.05) { o._sliced = hide; break; }
        }
      }
      if (this.refreshPropChunk) this.refreshPropChunk(pcx, pcz);
    },

    hideTownDecorEntry(entry, hide) {
      const { inst, idx, origMat } = entry;
      if (!inst) return;
      if (hide) {
        _m4.makeScale(0, 0, 0);
        inst.setMatrixAt(idx, _m4);
      } else {
        inst.setMatrixAt(idx, origMat);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (this.worldObstacles && entry.obsRef) entry.obsRef._sliced = hide;
    },

    restoreSlicedItem(sp) {
      if (sp.botGroup && sp.botGroup.parent) sp.botGroup.parent.remove(sp.botGroup);
      if (sp.topPivot && sp.topPivot.parent) sp.topPivot.parent.remove(sp.topPivot);
      if (sp.mats) sp.mats.forEach(m => m.dispose());
      if (sp.kind === 'chunk') this.hideChunkEntry(sp.entry, false);
      else if (sp.kind === 'town') this.hideTownDecorEntry(sp.entry, false);
      else if (sp.kind === 'struct' && sp.entry.obj) {
        sp.entry.obj.userData._sliced = false;
        sp.entry.obj.visible = true;
      }
    },

    forceRewindOldestSliced() {
      const S = this._super;
      if (!S || !S.slicedItems.length) return;
      let idx = S.slicedItems.findIndex(sp => sp.age > 2.4 && sp.kind !== 'struct');
      if (idx < 0) idx = S.slicedItems.findIndex(sp => sp.age > 2.4);
      if (idx < 0) idx = 0;
      const sp = S.slicedItems.splice(idx, 1)[0];
      this.restoreSlicedItem(sp);
    },

    // Slice a single-geometry instanced prop (wilderness chunk prop OR townDecor tree/rock/bush)
    sliceInstancedItem(kind, entry, worldCutNormal, worldSlideDir, fallAxis, seamHex, blastOpts) {
      const S = this._super;
      if (!S || !this.propInst) return;
      const { x, z, r, s, pk, name, zoneIdx, cVal } = entry;
      const inst = this.propInst[pk];
      if (!inst || !inst.geometry) return;

      const cap = this.isSuperLite() ? 8 : 22;
      while (S.slicedItems.length >= cap) this.forceRewindOldestSliced();

      if (kind === 'chunk') this.hideChunkEntry(entry, true);
      else if (kind === 'town') this.hideTownDecorEntry(entry, true);

      const interiorHex = this.interiorHexForType(name);
      if (!this._propTints && this.propTintTables) this._propTints = this.propTintTables();
      const T = this._propTints;
      const zid = (this.worldGen && this.worldGen.zones && this.worldGen.zones[zoneIdx]) ? this.worldGen.zones[zoneIdx].id : 0;
      const tintHex = (T && ((T.byZone[zid] && T.byZone[zid][name]) || T.def[name])) || 0xffffff;
      const tintScale = 0.86 + (cVal || 0.5) * 0.28;

      if (!inst.geometry.boundingBox) inst.geometry.computeBoundingBox();
      const bb = inst.geometry.boundingBox;
      const propH = Math.max(0.9, bb.max.y - bb.min.y);
      const cutY = bb.min.y + propH * (WOOD_PROPS[name] ? 0.36 : 0.44);

      const localN = worldCutNormal.clone().applyAxisAngle(_up, -r).normalize();
      const cutD = localN.y * cutY;

      const bot = this.makeSliceMat(inst.material, -1.0, seamHex, interiorHex, null);
      const top = this.makeSliceMat(inst.material, 1.0, seamHex, interiorHex, null);
      [bot, top].forEach((pair) => {
        pair.u.uCutN.value.copy(localN);
        pair.u.uCutD.value = cutD;
        if (T && kind === 'chunk') {
          _c.setHex(tintHex).multiplyScalar(tintScale);
          pair.mat.color.lerp(_c, pk.indexOf('env_') === 0 ? 0.35 : 0.9);
        }
      });

      const botGroup = new THREE.Mesh(inst.geometry, bot.mat);
      botGroup.position.set(x, 0, z);
      botGroup.rotation.y = r;
      botGroup.scale.setScalar(s);
      botGroup.castShadow = inst.castShadow;
      botGroup.receiveShadow = false;
      this.scene.add(botGroup);

      const topPivot = new THREE.Group();
      topPivot.position.set(x, cutY * s, z);
      topPivot.rotation.order = 'YXZ';
      topPivot.rotation.y = r;
      topPivot.scale.setScalar(s);
      const topMesh = new THREE.Mesh(inst.geometry, top.mat);
      topMesh.position.set(0, -cutY, 0);
      topMesh.castShadow = inst.castShadow;
      topMesh.receiveShadow = false;
      topPivot.add(topMesh);
      this.scene.add(topPivot);

      this.spawnDebrisBurst(x, z, this.isSuperLite() ? 4 : 9, 7.2, interiorHex, {
        startY: cutY * s, up: 5.5, scale: 0.72, spread: 0.5, life: 2.0, dir: worldSlideDir, cone: 1.8
      });

      const isBlast = !!(blastOpts && blastOpts.isBlast);
      const radSpd = isBlast ? (5.2 + Math.random() * 3.8) : (3.6 + propH * 0.12);
      const blastVy = isBlast ? (5.8 + Math.random() * 4.2) : 0;

      S.slicedItems.push({
        kind, entry, isBlast,
        botGroup, topPivot,
        mats: [bot.mat, top.mat],
        uniforms: [bot.u, top.u],
        baseX: x, baseY: cutY * s, baseZ: z, baseRotY: r,
        slideDir: worldSlideDir.clone(), fallAxis: fallAxis.clone(),
        slideSpeed: radSpd, maxTilt: isBlast ? (1.25 + Math.random() * 0.4) : (1.05 + Math.random() * 0.2),
        x, y: cutY * s, z,
        vx: isBlast ? worldSlideDir.x * radSpd : 0,
        vy: blastVy,
        vz: isBlast ? worldSlideDir.z * radSpd : 0,
        tilt: 0, bounced: false, sleeping: false, crashed: false,
        interiorHex,
        age: isBlast ? 0.30 : 0, rewindAt: this.isSuperLite() ? 13.5 : 17.5, rewindDur: 0.9, startRewind: null
      });
    },

    // Slice a multi-mesh GLB building / tower / fence / stall / prop cleanly along the SAME plane
    sliceWorldStructure(entry, worldCutNormal, worldSlideDir, fallAxis, seamHex, blastOpts) {
      const S = this._super;
      if (!S) return;
      const obj = entry.obj;
      if (!obj || obj.userData._sliced) return;

      const cap = this.isSuperLite() ? 8 : 22;
      while (S.slicedItems.length >= cap) this.forceRewindOldestSliced();

      obj.updateMatrixWorld(true);
      const invObj = new THREE.Matrix4().copy(obj.matrixWorld).invert();

      // Gather child meshes (explicitly skipping contact-shadow AO discs)
      const children = [];
      const box = new THREE.Box3();
      const tmpBox = new THREE.Box3();
      obj.traverse((ch) => {
        if (!ch.isMesh) return;
        if (ch.material === this.contactShadowMat || ch.geometry === this.contactShadowGeo) return;
        const c2g = new THREE.Matrix4().multiplyMatrices(invObj, ch.matrixWorld);
        if (!ch.geometry.boundingBox) ch.geometry.computeBoundingBox();
        tmpBox.copy(ch.geometry.boundingBox).applyMatrix4(c2g);
        box.union(tmpBox);
        children.push({ mesh: ch, c2g });
      });
      if (!children.length || box.isEmpty()) return;

      // Hide original structure safely
      obj.userData._sliced = true;
      obj.visible = false;

      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size); box.getCenter(center);
      const cutCenterY = box.min.y + size.y * 0.44;

      // Transform world diagonal normal into structure root space (preserving tilt)
      const qInv = new THREE.Quaternion();
      invObj.decompose(new THREE.Vector3(), qInv, new THREE.Vector3());
      const localN = worldCutNormal.clone().applyQuaternion(qInv).normalize();
      const cutD = localN.x * center.x + localN.y * cutCenterY + localN.z * center.z;

      const interiorHex = this.interiorHexForType(entry.file);
      const botGroup = new THREE.Group();
      botGroup.position.copy(obj.position);
      botGroup.rotation.copy(obj.rotation);
      botGroup.scale.copy(obj.scale);

      const scaleY = obj.scale.y || 1;
      const topPivot = new THREE.Group();
      topPivot.position.set(obj.position.x, obj.position.y + cutCenterY * scaleY, obj.position.z);
      topPivot.rotation.order = 'YXZ';
      topPivot.rotation.copy(obj.rotation);
      topPivot.scale.copy(obj.scale);

      const topChildHolder = new THREE.Group();
      topChildHolder.position.set(0, -cutCenterY, 0);
      topPivot.add(topChildHolder);

      const mats = [], uniforms = [];
      for (let i = 0; i < children.length; i++) {
        const { mesh, c2g } = children[i];
        const bot = this.makeSliceMat(mesh.material, -1.0, seamHex, interiorHex, c2g);
        const top = this.makeSliceMat(mesh.material, 1.0, seamHex, interiorHex, c2g);
        bot.u.uCutN.value.copy(localN); bot.u.uCutD.value = cutD;
        top.u.uCutN.value.copy(localN); top.u.uCutD.value = cutD;
        mats.push(bot.mat, top.mat);
        uniforms.push(bot.u, top.u);

        const bm = new THREE.Mesh(mesh.geometry, bot.mat);
        bm.matrixAutoUpdate = false;
        bm.matrix.copy(c2g);
        botGroup.add(bm);

        const tm = new THREE.Mesh(mesh.geometry, top.mat);
        tm.matrixAutoUpdate = false;
        tm.matrix.copy(c2g);
        topChildHolder.add(tm);
      }
      this.scene.add(botGroup);
      this.scene.add(topPivot);

      const px = obj.position.x, pz = obj.position.z;
      const worldH = size.y * scaleY;
      this.spawnDebrisBurst(px, pz, this.isSuperLite() ? 8 : 18, 9.5, interiorHex, {
        startY: cutCenterY * scaleY, spreadY: 1.5, up: 7.2, scale: 1.05, spread: Math.min(3.5, size.x * 0.4), life: 2.6, dir: worldSlideDir, cone: 2.2
      });
      this.spawnDustBillow(px, pz, this.isSuperLite() ? 2 : 4, Math.min(2.2, 0.9 + worldH * 0.14));

      const isBlast = !!(blastOpts && blastOpts.isBlast);
      const radSpd = isBlast ? (5.5 + Math.random() * 3.5) : Math.min(6.4, 3.8 + worldH * 0.25);
      const blastVy = isBlast ? (6.2 + Math.random() * 3.8) : 0;

      S.slicedItems.push({
        kind: 'struct', entry, isBlast,
        botGroup, topPivot,
        mats, uniforms,
        baseX: px, baseY: topPivot.position.y, baseZ: pz, baseRotY: obj.rotation.y,
        slideDir: worldSlideDir.clone(), fallAxis: fallAxis.clone(),
        slideSpeed: radSpd, maxTilt: isBlast ? (1.15 + Math.random() * 0.35) : (0.92 + Math.random() * 0.24),
        x: px, y: topPivot.position.y, z: pz,
        vx: isBlast ? worldSlideDir.x * radSpd : 0,
        vy: blastVy,
        vz: isBlast ? worldSlideDir.z * radSpd : 0,
        tilt: 0, bounced: false, sleeping: false, crashed: false,
        interiorHex,
        age: isBlast ? 0.30 : 0, rewindAt: this.isSuperLite() ? 13.5 : 17.5, rewindDur: 1.0, startRewind: null
      });
    },

    // Collects all sliceable targets (structures, townDecor, wilderness chunks) inside a predicate
    collectEnvironmentTargets(originX, originZ, testFn) {
      const candidates = [];
      if (this.worldProps) {
        for (let i = 0; i < this.worldProps.length; i++) {
          const obj = this.worldProps[i];
          if (!obj || !obj.userData || obj.userData._sliced) continue;
          const file = obj.userData.propFile;
          if (!file || !SLICEABLE_STRUCT[file]) continue;
          const pad = /house|tower/i.test(file) ? 4.2 : 1.5;
          const dist = testFn(obj.position.x, obj.position.z, pad);
          if (dist >= 0) candidates.push({ kind: 'struct', dist, x: obj.position.x, z: obj.position.z, entry: { obj, file } });
        }
      }
      if (this.townDecor) {
        for (let ti = 0; ti < this.townDecor.length; ti++) {
          const inst = this.townDecor[ti];
          const list = inst && inst.userData && inst.userData.townDecorList;
          const pk = inst && inst.userData && inst.userData.townDecorKey;
          if (!list || !pk) continue;
          const baseName = pk.replace(/^env_/, '').replace(/\d+$/, '');
          for (let idx = 0; idx < list.length; idx++) {
            const q = list[idx];
            if (!q) continue;
            inst.getMatrixAt(idx, _m4);
            if (_m4.elements[0] === 0 && _m4.elements[5] === 0) continue;
            const dist = testFn(q.x, q.z, 1.2);
            if (dist >= 0) {
              candidates.push({
                kind: 'town', dist, x: q.x, z: q.z,
                entry: { inst, idx, origMat: _m4.clone(), x: q.x, z: q.z, r: q.r, s: q.s, pk, name: baseName, zoneIdx: 0, cVal: 0.5 }
              });
            }
          }
        }
      }
      if (this.worldGen && this.worldGen.chunk) {
        const cs = (window.MMO && window.MMO.WORLD && window.MMO.WORLD.chunk) || 64;
        const chX = Math.floor(originX / cs), chZ = Math.floor(originZ / cs);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const pcx = chX + dx, pcz = chZ + dz;
            const ch = this.worldGen.chunk(pcx, pcz);
            if (!ch || !ch.props) continue;
            for (let i = 0; i < ch.props.length; i++) {
              const p = ch.props[i];
              if (p._sliced || !SLICEABLE_CHUNK[p.t]) continue;
              const dist = testFn(p.x, p.z, p.t === 'boulder' ? 1.8 : 0.8);
              if (dist >= 0) {
                const pk = this.propKeyFor ? this.propKeyFor(p) : p.t;
                candidates.push({
                  kind: 'chunk', dist, x: p.x, z: p.z,
                  entry: { p, ch, pcx, pcz, x: p.x, z: p.z, r: p.r, s: p.s, pk, name: p.t, zoneIdx: p.zone || 0, cVal: p.c || 0.5 }
                });
              }
            }
          }
        }
      }
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates;
    },

    // Unified All-Environment Cleave: halves all targets along ONE continuous 34° diagonal plane
    cleaveAllEnvironmentInCorridor(origin, fwd, length, halfWidth, seamHex) {
      const candidates = this.collectEnvironmentTargets(
        origin.x + fwd.x * length * 0.5,
        origin.z + fwd.z * length * 0.5,
        (x, z, pad = 0) => {
          const dx = x - origin.x, dz = z - origin.z;
          const along = dx * fwd.x + dz * fwd.z;
          const across = Math.abs(dx * -fwd.z + dz * fwd.x);
          return (along >= -1.5 - pad && along <= length + pad && across <= halfWidth + pad)
            ? Math.hypot(dx, dz) : -1;
        }
      );

      // When looking along fwd: screenLeft = (fwd.z, 0, -fwd.x), screenRight = (-fwd.z, 0, fwd.x)
      const screenLeft = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
      const screenRight = screenLeft.clone().negate();
      const worldCutNormal = new THREE.Vector3(screenLeft.x * 0.56, 0.828, screenLeft.z * 0.56).normalize();
      const worldSlideDir = new THREE.Vector3(screenRight.x * 0.83 + fwd.x * 0.14, -0.54, screenRight.z * 0.83 + fwd.z * 0.14).normalize();
      const fallAxis = fwd.clone().normalize();

      const maxHit = this.isSuperLite() ? 8 : 22;
      const n = Math.min(candidates.length, maxHit);
      for (let i = 0; i < n; i++) {
        const c = candidates[i];
        if (c.kind === 'struct') this.sliceWorldStructure(c.entry, worldCutNormal, worldSlideDir, fallAxis, seamHex);
        else this.sliceInstancedItem(c.kind, c.entry, worldCutNormal, worldSlideDir, fallAxis, seamHex);
      }
      return n;
    },

    // Radial Cataclysm Blast: fractures and hurls structures, trees, rocks & bushes outward
    blastEnvironmentInRadius(center, radius, seamHex) {
      const candidates = this.collectEnvironmentTargets(center.x, center.z, (x, z, pad = 0) => {
        const d = Math.hypot(x - center.x, z - center.z);
        return d <= radius + pad ? d : -1;
      });
      const maxHit = this.isSuperLite() ? 8 : 20;
      const n = Math.min(candidates.length, maxHit);
      const blastOpts = { isBlast: true, origin: center };
      for (let i = 0; i < n; i++) {
        const c = candidates[i];
        const out = new THREE.Vector3(c.x - center.x, 0, c.z - center.z);
        if (out.lengthSq() < 0.01) out.set(Math.cos(i), 0, Math.sin(i));
        out.normalize();
        const cutN = new THREE.Vector3(out.x * 0.42, 0.907, out.z * 0.42).normalize();
        const fallAx = new THREE.Vector3(-out.z, 0, out.x).normalize();
        if (c.kind === 'struct') this.sliceWorldStructure(c.entry, cutN, out, fallAx, seamHex, blastOpts);
        else this.sliceInstancedItem(c.kind, c.entry, cutN, out, fallAx, seamHex, blastOpts);
      }
      return n;
    },

    // =========================================================================
    // 4 Class-Signature Super Spells + Dual Convergence
    // =========================================================================
    triggerDiagonalCleave(ent, fwd, local, alphaScale, lite, opts) {
      const S = this._super;
      const origin = ent.pos.clone();
      const yaw = ent.yaw || 0;
      const length = 32.0, halfWidth = 8.5;
      const slashMid = origin.clone().addScaledVector(fwd, length * 0.5);
      const colMain = new THREE.Color(opts.colMain || 0xff2e1a);
      const colCore = new THREE.Color(opts.colCore || 0xffe4b8);
      const seamHex = opts.seamHex || 0xff4e22;

      if (local) this.triggerSuperCamera(0.24, 13.0, 2.0);

      if (local) {
        const ov = ensureScreenSlashOverlay(opts.screenFilter || '');
        ov.style.opacity = '1';
        ov.style.transform = 'scale(1.03)';
        S.slashTimers.push({ age: 0, dur: 0.34, el: ov });
      }

      const inkMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColMain: { value: colMain }, uColCore: { value: colCore } },
        vertexShader: SIMPLE_VERT, fragmentShader: CLEAVE_INK_FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      inkMat.userData.noTerrain = true;
      const inkMesh = new THREE.Mesh(S.crescentGeo, inkMat);
      inkMesh.rotation.order = 'YXZ';
      inkMesh.rotation.y = yaw;
      inkMesh.rotation.x = -Math.PI * 0.43;
      inkMesh.rotation.z = -0.58;
      inkMesh.renderOrder = 20;
      this.scene.add(inkMesh);

      const coreMat = new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uColMain: { value: colMain }, uColCore: { value: colCore } },
        vertexShader: SIMPLE_VERT, fragmentShader: CLEAVE_CORE_FRAG,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      coreMat.userData.noTerrain = true;
      const coreMesh = new THREE.Mesh(S.crescentGeo, coreMat);
      coreMesh.rotation.copy(inkMesh.rotation);
      coreMesh.renderOrder = 21;
      this.scene.add(coreMesh);

      const streakCount = lite ? 10 : 18;
      const streaks = [];
      for (let i = 0; i < streakCount; i++) {
        const sm = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? opts.colCore : opts.colMain, transparent: true, opacity: 0.85 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        sm.userData.noTerrain = true;
        const st = new THREE.Mesh(S.streakGeo, sm);
        st.position.set((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 2.5 - 2.0, (Math.random() - 0.5) * 1.4);
        st.scale.set(0.6 + Math.random() * 1.1, 0.7 + Math.random() * 0.7, 1);
        inkMesh.add(st);
        streaks.push(sm);
      }

      S.cleaves.push({
        inkMesh, inkMat, coreMesh, coreMat, streaks,
        origin: origin.clone(), fwd: fwd.clone(),
        age: -0.05, dur: 0.56, alphaScale
      });

      let cleaved = false;
      S.timelines.push({
        age: 0, dur: 0.25,
        tick: (t) => {
          if (!cleaved && t >= 0.08) {
            cleaved = true;
            this.spawnGroundGouge(slashMid, { yaw, width: 4.8, length, color: seamHex, dur: 11.0 });
            if (window.CR_ENV_VORTEX && window.CR_ENV_VORTEX.uSlashLine) {
              window.CR_ENV_VORTEX.uSlashLine.value.set(origin.x, origin.z, fwd.x, fwd.z);
              window.CR_ENV_VORTEX.uSlashCfg.value.set(length, 2.3, 1.0, 0);
            }
            const flashGeo = new THREE.PlaneGeometry(length, 9.0);
            const flashMat = new THREE.MeshBasicMaterial({
              color: opts.flashCol || 0xff9266, transparent: true, opacity: 0.42 * alphaScale,
              blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
            });
            flashMat.userData.noTerrain = true;
            const flashMesh = new THREE.Mesh(flashGeo, flashMat);
            flashMesh.position.set(slashMid.x, this.superGroundY(slashMid.x, slashMid.z) + 2.6, slashMid.z);
            flashMesh.rotation.order = 'YXZ';
            flashMesh.rotation.y = yaw + Math.PI * 0.5;
            flashMesh.rotation.x = 0.58;
            flashMesh.renderOrder = 19;
            this.scene.add(flashMesh);
            S.flashPlanes.push({ mesh: flashMesh, geo: flashGeo, mat: flashMat, age: 0, dur: 0.32, baseOp: 0.42 * alphaScale });

            const hitCount = this.cleaveAllEnvironmentInCorridor(origin, fwd, length, halfWidth, seamHex);
            this.spawnDustBillow(origin.x + fwd.x * 7, origin.z + fwd.z * 7, lite ? 3 : 6, 1.8);
            this.spawnDustBillow(origin.x + fwd.x * 15, origin.z + fwd.z * 15, lite ? 2 : 5, 2.0);
            if (this.vfxShock) this.vfxShock(_v.set(slashMid.x, 0, slashMid.z), 10.5, 3.0, seamHex, 0xffffff, { r0: 1.0, dur: 0.55 });
            if (this.vfxSparks) this.vfxSparks(_v.set(slashMid.x, 2.2, slashMid.z), lite ? 28 : 55, { dir: fwd, cone: 0.7, cols: [seamHex, 0xffffff], speed: [10, 26], life: [0.3, 0.75], grav: 6, width: 0.055 });
            if (local) {
              this.damageEnemiesInCone && this.damageEnemiesInCone(origin, fwd, 22, 0.58, Math.round(this.getWeaponStats().dmg * 0.55), true, ent);
              this.triggerImpact && this.triggerImpact(0.75, 0.055);
              this.screenShake = Math.max(this.screenShake || 0, hitCount > 0 ? 0.58 : 0.45);
            }
          }
        }
      });
    },

    triggerSuperSpell(ent, local, forceCls) {
      const S = this._super;
      if (!S || !ent || !ent.pos) return;
      const cls = forceCls || ent.classId || 'vanguard';
      const fwd = new THREE.Vector3(Math.sin(ent.yaw || 0), 0, Math.cos(ent.yaw || 0)).normalize();
      const alphaScale = local ? 1.0 : 0.55;
      const lite = this.isSuperLite();

      if (cls === 'berserker') {
        // ---- BERSERKER: WORLD-SPLITTER CLEAVE (Crimson-Magma & Obsidian Ink) ----
        this.triggerDiagonalCleave(ent, fwd, local, alphaScale, lite, {
          colMain: 0xff2e1a,
          colCore: 0xffe4b8,
          seamHex: 0xff4e22,
          flashCol: 0xff8052,
          screenFilter: 'hue-rotate(-32deg) saturate(1.45)'
        });
      } else if (cls === 'vanguard') {
        // ---- VANGUARD: SOVEREIGN JUDGEMENT (Golden Sky Seal + Colossal Falling Paladin Sword) ----
        const center = ent.pos.clone().addScaledVector(fwd, 12.0);
        const gy = this.superGroundY(center.x, center.z);
        if (local) this.triggerSuperCamera(0.22, 14.5, 2.5);

        this.spawnSkyMagicCircles(center, {
          colors: [0xffb830, 0xffe066, 0xfff3b0, 0xffd24c],
          heights: [1.1, 6.2, 11.4, 16.5],
          radii: [9.5, 8.0, 10.8, 13.0],
          accent: 0xfff2a8,
          layers: lite ? 3 : 4,
          radius: 9.5,
          heightScale: 1.0,
          dur: 2.5,
          runeCount: lite ? 22 : 40,
          alphaScale
        });
        if (local) this.setSuperSkyTint(0x6e5420, 0x1e1608, 0x4b3b18, 2.2);

        // Colossal ~18m radiant golden broadsword plunging clearly in frame from sky seal to earth
        const sword = buildPaladinSwordGroup(alphaScale);
        sword.position.set(center.x, gy + 14.0, center.z);
        sword.rotation.y = (ent.yaw || 0) + Math.PI * 0.18;
        this.scene.add(sword);
        S.swords.push({
          group: sword, x: center.x, z: center.z, startY: 14.0,
          age: 0, impactAt: 0.52, holdUntil: 2.35, dur: 2.85, alphaScale, hit: false
        });

        let impactDone = false;
        S.timelines.push({
          age: 0, dur: 0.75,
          tick: (t) => {
            if (!impactDone && t >= 0.52) {
              impactDone = true;
              this.spawnCelExplosion(center, {
                radius: 4.4, alphaScale, coreCol: 0xfff6c4, midCol: 0xffb824, darkCol: 0x6b3a06
              });
              this.spawnGroundGouge(center, { radial: true, width: 18, length: 18, color: 0xffd250, dur: 10.5 });
              if (window.CR_ENV_VORTEX && window.CR_ENV_VORTEX.uSlashLine) {
                window.CR_ENV_VORTEX.uSlashLine.value.set(center.x, center.z, 1, 0);
                window.CR_ENV_VORTEX.uSlashCfg.value.set(9.0, 9.0, 1.0, 1.0);
              }
              this.blastEnvironmentInRadius(center, 12.0, 0xffd250);
              this.spawnDustBillow(center.x, center.z, lite ? 3 : 5, 1.8);
              if (local) {
                this.damageEnemiesInRadius && this.damageEnemiesInRadius(center, 11.0, Math.round(this.getWeaponStats().dmg * 0.55), true, ent);
                this.triggerImpact && this.triggerImpact(0.75, 0.06);
                this.screenShake = Math.max(this.screenShake || 0, 0.62);
              }
            }
          }
        });
      } else if (cls === 'arcanist') {
        // ---- ARCANIST: SINGULARITY CATACLYSM (Interstellar Black Hole + Bento Forest + Detonation) ----
        const center = ent.pos.clone().addScaledVector(fwd, 11.0);
        const gy = this.superGroundY(center.x, center.z);
        if (local) this.triggerSuperCamera(0.24, 14.5, 3.6);

        this.spawnSkyMagicCircles(center, {
          colors: [0x9e3cff, 0xff44b8, 0x7fe3ff],
          heights: [1.5, 8.6, 15.2],
          radii: [9.5, 10.5, 12.8],
          accent: 0xe688ff,
          layers: lite ? 2 : 3,
          radius: 10.0,
          heightScale: 1.0,
          dur: 2.8,
          runeCount: lite ? 18 : 34,
          alphaScale
        });

        const group = new THREE.Group();
        group.position.set(center.x, gy + 4.2, center.z);

        const coreMat = new THREE.MeshBasicMaterial({ color: 0x020106, fog: false });
        coreMat.userData.noTerrain = true;
        const coreMesh = new THREE.Mesh(S.bhSphereGeo, coreMat);
        coreMesh.scale.setScalar(1.6);
        coreMesh.renderOrder = 15;

        const lensMat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: alphaScale },
            uColA: { value: new THREE.Color(0x9b44ff) }, uColB: { value: new THREE.Color(0xffffff) }
          },
          vertexShader: SIMPLE_VERT, fragmentShader: BH_LENS_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false
        });
        lensMat.userData.noTerrain = true;
        const lensMesh = new THREE.Mesh(S.bhSphereGeo, lensMat);
        lensMesh.scale.setScalar(2.65);
        lensMesh.renderOrder = 16;

        const accMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: alphaScale } },
          vertexShader: SIMPLE_VERT, fragmentShader: BH_ACCRETION_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        accMat.userData.noTerrain = true;
        const accMesh = new THREE.Mesh(S.discGeo, accMat);
        accMesh.scale.setScalar(8.4);
        accMesh.rotation.set(0.28, 0, -0.22);
        accMesh.renderOrder = 16;

        const ringMat = new THREE.MeshBasicMaterial({
          map: S.magicTex, color: new THREE.Color(0xd588ff), transparent: true, opacity: 0.94 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        ringMat.userData.noTerrain = true;
        const ringMesh = new THREE.Mesh(S.discGeo, ringMat);
        ringMesh.scale.setScalar(7.8);
        ringMesh.rotation.set(0.28, 0, -0.22);
        ringMesh.renderOrder = 17;

        group.add(coreMesh, lensMesh, accMesh, ringMesh);
        this.scene.add(group);

        if (local) this.setSuperSkyTint(0x28134d, 0x080318, 0x1b0e36, 3.6);
        const vortexRef = { x: center.x, y: gy + 4.2, z: center.z, mode: 1, active: true };
        this.spawnDebrisBurst(center.x, center.z, lite ? 18 : 38, 8.5, 0xa56eff, {
          spread: 9.5, up: 4.5, scale: 0.7, life: 2.8, vortex: vortexRef
        });
        this.spawnFloatingRunes(center.x, center.z, 7.6, 1.5, 7.0, lite ? 16 : 30, 0xe8a8ff);

        S.blackHoles.push({
          group, coreMat, lensMat, accMat, accMesh, ringMesh, ringMat, vortexRef,
          cx: center.x, cy: 4.2, cz: center.z, center: center.clone(),
          radius: 26.0, age: 0, dur: 2.65, detonated: false, nextPulse: 0.55, ent, local, alphaScale
        });
      } else if (cls === 'ranger') {
        // ---- RANGER: TEMPEST SOVEREIGN (Brooding Dark Storm Supercell + Coiled Tornado + Gale Forest) ----
        const center = ent.pos.clone().addScaledVector(fwd, 10.5);
        if (local) this.triggerSuperCamera(0.22, 14.5, 3.8);
        this.spawnSkyMagicCircles(center, {
          colors: [0x38f2b8, 0x55e8ff, 0x22c8ff],
          heights: [1.2, 6.2, 11.4],
          radii: [8.8, 9.6, 11.5],
          accent: 0x99ffff,
          layers: lite ? 2 : 3,
          radius: 9.2,
          heightScale: 1.0,
          dur: 2.9,
          runeCount: lite ? 18 : 32,
          alphaScale
        });
        if (local) this.setSuperSkyTint(0x263242, 0x0f1621, 0x222d3c, 4.2);

        const cloudMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
          vertexShader: SIMPLE_VERT, fragmentShader: CLOUD_FRAG,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        cloudMat.userData.noTerrain = true;
        const cloudMesh = new THREE.Mesh(S.discGeo, cloudMat);
        cloudMesh.scale.setScalar(34);
        cloudMesh.renderOrder = 15;
        this.scene.add(cloudMesh);

        // Dark sculpted coiled storm funnel (NormalBlending + depthWrite:true for real cloud mass!)
        const funMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uRise: { value: 0.05 }, uAlpha: { value: 0 } },
          vertexShader: TORNADO_VERT, fragmentShader: TORNADO_FRAG,
          transparent: true, depthWrite: true, side: THREE.DoubleSide, fog: false
        });
        funMat.userData.noTerrain = true;
        const funMesh = new THREE.Mesh(S.tornadoGeo, funMat);
        funMesh.renderOrder = 14;
        this.scene.add(funMesh);

        // Fast-spinning translucent cyan-white wind-shear veil around funnel
        const veilMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uRise: { value: 0.05 }, uAlpha: { value: 0 } },
          vertexShader: TORNADO_VERT, fragmentShader: TORNADO_VEIL_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        veilMat.userData.noTerrain = true;
        const veilMesh = new THREE.Mesh(S.tornadoGeo, veilMat);
        veilMesh.scale.set(1.18, 1.0, 1.18);
        veilMesh.renderOrder = 16;
        this.scene.add(veilMesh);

        const vortexRef = { x: center.x, y: 4.5, z: center.z, mode: 2, active: true };
        this.spawnDebrisBurst(center.x, center.z, lite ? 20 : 42, 8.5, 0x3b7d48, {
          spread: 7.0, up: 7.5, scale: 0.55, life: 4.1, vortex: vortexRef
        });
        this.spawnFloatingRunes(center.x, center.z, 5.6, 1.5, 14.5, lite ? 18 : 34, 0x80ffe0);

        S.tornadoes.push({
          cloudMesh, cloudMat, funMesh, funMat, veilMesh, veilMat, vortexRef,
          x: center.x, z: center.z, vx: fwd.x * 3.0, vz: fwd.z * 3.0,
          age: 0, dur: 4.2, nextTick: 0.6, uprooted: false, ent, local, alphaScale
        });
      }
    },

    triggerDualSuper(mid) {
      if (!this._super || !mid) return;
      const lite = this.isSuperLite();
      this.triggerSuperCamera(0.20, 14.5, 2.2);
      this.spawnSkyMagicCircles(mid, {
        color: 0x7fe3ff, accent: 0xffd56b, layers: lite ? 2 : 3, radius: 14.0, heightScale: 1.15, dur: 2.8
      });
      this.setSuperSkyTint(0x202752, 0x090c22, 0x181f42, 1.75);
    },

    // =========================================================================
    // Per-frame Simulation & Pool Updates
    // =========================================================================
    updateSuperSpells(dt) {
      const S = this._super;
      if (!S) return;
      const nowT = performance.now() / 1000;

      // Smooth temporary Super-Spell camera pitch/zoom framing
      if (this._superCamHold > 0) {
        this._superCamHold = Math.max(0, this._superCamHold - dt);
        this._superCamBlend = Math.min(1, (this._superCamBlend || 0) + dt * 7.5);
      } else if ((this._superCamBlend || 0) > 0) {
        this._superCamBlend = Math.max(0, this._superCamBlend - dt * 1.4);
      }

      // Smooth sky tint decay (read by mmo_sky.js applyDayNight)
      const st = this._superSkyTint;
      if (st) {
        if (st.timer > 0) st.timer = Math.max(0, st.timer - dt);
        const goal = st.timer > 0 ? st.target : 0;
        st.strength += (goal - st.strength) * Math.min(1, dt * (goal > st.strength ? 6.0 : 2.5));
      }

      // Full-screen overlays (Diagonal Cleave flash & Cataclysm heat vignette)
      for (let i = S.slashTimers.length - 1; i >= 0; i--) {
        const s = S.slashTimers[i];
        s.age += dt;
        const u = Math.min(1, s.age / s.dur);
        const op = u < 0.25 ? (u / 0.25) : Math.max(0, 1 - (u - 0.25) / 0.75);
        s.el.style.opacity = String(op.toFixed(3));
        if (!s.noScale) s.el.style.transform = `scale(${(1.0 + u * 0.08).toFixed(3)})`;
        if (s.age >= s.dur) {
          s.el.style.opacity = '0';
          S.slashTimers.splice(i, 1);
        }
      }

      // Short timelines
      for (let i = S.timelines.length - 1; i >= 0; i--) {
        const tl = S.timelines[i];
        tl.age += dt;
        tl.tick(tl.age);
        if (tl.age >= tl.dur) S.timelines.splice(i, 1);
      }

      // Cut-plane flash sheets & charging conduits
      for (let i = S.flashPlanes.length - 1; i >= 0; i--) {
        const fp = S.flashPlanes[i];
        fp.age += dt;
        const u = Math.min(1, fp.age / fp.dur);
        if (fp.isPulse) {
          fp.mat.opacity = fp.baseOp * Math.sin(u * Math.PI);
          fp.mesh.scale.set(0.4 + u * 0.9, 1, 0.4 + u * 0.9);
        } else {
          fp.mat.opacity = fp.baseOp * (1 - u) * (1 - u);
        }
        if (fp.age >= fp.dur) {
          if (fp.mesh.parent) fp.mesh.parent.remove(fp.mesh);
          fp.geo.dispose(); fp.mat.dispose();
          S.flashPlanes.splice(i, 1);
        }
      }

      // Sky-High Stacked Magic Circles
      for (let i = S.skyCircles.length - 1; i >= 0; i--) {
        const c = S.skyCircles[i];
        c.age += dt;
        if (c.age < 0) continue;
        const u = Math.min(1, c.age / c.dur);
        const easeIn = Math.min(1, c.age / 0.24);
        const sc = c.targetScale * (0.25 + 0.75 * (1 - Math.pow(1 - easeIn, 3)));
        c.mesh.scale.setScalar(sc);
        c.mesh.rotation.y += c.rotSpeed * dt;
        const fadeOut = u > 0.72 ? (1 - (u - 0.72) / 0.28) : 1;
        c.mat.opacity = Math.min(1, easeIn * 1.4) * fadeOut * 0.92 * c.alphaScale;
        if (c.age >= c.dur) {
          if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
          c.mat.dispose();
          S.skyCircles.splice(i, 1);
        }
      }

      // 3-Layer Ink-and-Gold Sweeping Cleave Blades
      for (let i = S.cleaves.length - 1; i >= 0; i--) {
        const cl = S.cleaves[i];
        cl.age += dt;
        if (cl.age < 0) continue;
        const u = Math.min(1, cl.age / cl.dur);
        const travel = 27.0 * (1 - Math.pow(1 - u, 2.0));
        const px = cl.origin.x + cl.fwd.x * (2.0 + travel);
        const pz = cl.origin.z + cl.fwd.z * (2.0 + travel);
        const py = this.superGroundY(px, pz) + 3.2;
        cl.inkMesh.position.set(px, py, pz);
        cl.coreMesh.position.set(px, py + 0.04, pz);
        const sc = 0.85 + u * 0.45;
        cl.inkMesh.scale.set(sc, sc * (1.0 - u * 0.2), 1);
        cl.coreMesh.scale.copy(cl.inkMesh.scale);
        const a = Math.sin(u * Math.PI) * cl.alphaScale;
        cl.inkMat.uniforms.uTime.value = nowT;
        cl.inkMat.uniforms.uAlpha.value = Math.min(1, a * 1.25);
        cl.coreMat.uniforms.uAlpha.value = Math.min(1, a * 1.35);
        for (let k = 0; k < cl.streaks.length; k++) cl.streaks[k].opacity = a * 0.85;
        if (cl.age >= cl.dur) {
          if (cl.inkMesh.parent) cl.inkMesh.parent.remove(cl.inkMesh);
          if (cl.coreMesh.parent) cl.coreMesh.parent.remove(cl.coreMesh);
          cl.inkMat.dispose(); cl.coreMat.dispose();
          cl.streaks.forEach(sm => sm.dispose());
          S.cleaves.splice(i, 1);
        }
      }

      // 3D Ground Furrow Trenches & Radial Craters + Grass Clearing Uniform
      let activeGrassAlpha = null;
      for (let i = S.gouges.length - 1; i >= 0; i--) {
        const g = S.gouges[i];
        g.age += dt;
        const u = g.age / g.dur;
        const alpha = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : Math.min(1, g.age / 0.14);
        g.mat.uniforms.uHeat.value = Math.exp(-g.age * 0.65);
        g.mat.uniforms.uAlpha.value = alpha;
        activeGrassAlpha = alpha;
        if (g.age >= g.dur) {
          if (g.mesh.parent) g.mesh.parent.remove(g.mesh);
          g.mat.dispose();
          S.gouges.splice(i, 1);
        }
      }
      if (window.CR_ENV_VORTEX && window.CR_ENV_VORTEX.uSlashCfg) {
        if (activeGrassAlpha !== null) window.CR_ENV_VORTEX.uSlashCfg.value.z = activeGrassAlpha;
        else if (window.CR_ENV_VORTEX.uSlashCfg.value.z > 0.001) {
          window.CR_ENV_VORTEX.uSlashCfg.value.z *= Math.max(0, 1 - dt * 3.0);
        }
      }

      // Cel-Shaded Dust Puffs
      for (let i = S.dusts.length - 1; i >= 0; i--) {
        const d = S.dusts[i];
        d.age += dt;
        const u = Math.min(1, d.age / d.dur);
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt * (1 - u * 0.6);
        d.mesh.position.z += d.vz * dt;
        d.mesh.scale.setScalar(d.maxS * (0.35 + 0.85 * Math.min(1, u * 2.2) + u * 0.4));
        d.mat.uniforms.uAge.value = u;
        if (d.age >= d.dur) {
          if (d.mesh.parent) d.mesh.parent.remove(d.mesh);
          d.mat.dispose();
          S.dusts.splice(i, 1);
        }
      }

      // Cel-Shaded Fireball Puffs
      for (let i = S.puffs.length - 1; i >= 0; i--) {
        const p = S.puffs[i];
        p.age += dt;
        if (p.age < 0) continue;
        const u = Math.min(1, p.age / p.dur);
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt * (1 - u * 0.55);
        p.mesh.position.z += p.vz * dt;
        const pop = Math.min(1, p.age / 0.14);
        const sc = p.maxScale * (0.3 + 0.7 * (1 - Math.pow(1 - pop, 2)) + u * 0.35);
        p.mesh.scale.setScalar(sc);
        p.mat.uniforms.uTime.value = nowT;
        p.mat.uniforms.uAge.value = u;
        if (p.age >= p.dur) {
          if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
          p.mat.dispose();
          S.puffs.splice(i, 1);
        }
      }

      // Plunging Radiant Paladin Swords (Vanguard Judgement)
      for (let i = S.swords.length - 1; i >= 0; i--) {
        const sw = S.swords[i];
        sw.age += dt;
        const gy = this.superGroundY(sw.x, sw.z);
        if (sw.age < sw.impactAt) {
          const u = sw.age / sw.impactAt;
          const drop = u * u * u;
          const curY = sw.startY * (1 - drop) - 1.2 * drop;
          sw.group.position.set(sw.x, gy + curY, sw.z);
          sw.group.scale.setScalar(0.85 + 0.15 * u);
        } else if (sw.age < sw.holdUntil) {
          // Embedded in earth with faint impact tremor fadeout
          const shakeT = Math.max(0, 1 - (sw.age - sw.impactAt) / 0.45);
          const jib = shakeT * Math.sin(sw.age * 70) * 0.03;
          sw.group.position.set(sw.x, gy - 1.2, sw.z);
          sw.group.rotation.z = jib;
          sw.group.userData.auraMat.opacity = (0.32 + 0.15 * Math.sin(sw.age * 10)) * sw.alphaScale;
        } else {
          const fk = Math.max(0, 1 - (sw.age - sw.holdUntil) / (sw.dur - sw.holdUntil));
          sw.group.userData.mats.forEach(m => { m.transparent = true; m.opacity = fk * sw.alphaScale; });
          sw.group.position.y += dt * 2.2;
          if (sw.age >= sw.dur) {
            if (sw.group.parent) sw.group.parent.remove(sw.group);
            sw.group.userData.geos.forEach(g => g.dispose());
            sw.group.userData.mats.forEach(m => m.dispose());
            S.swords.splice(i, 1);
          }
        }
      }

      // Black Holes & Tornadoes (also drives shared GPU CR_ENV_VORTEX)
      let vortexPos = null;
      for (let i = S.blackHoles.length - 1; i >= 0; i--) {
        const bh = S.blackHoles[i];
        bh.age += dt;
        const u = Math.min(1, bh.age / bh.dur);
        const open = Math.min(1, bh.age / 0.28);
        const pinch = bh.age > bh.dur - 0.18 ? Math.max(0.08, (bh.dur - bh.age) / 0.18) : 1.0;
        const env = open * pinch;
        const gy = this.superGroundY(bh.cx, bh.cz);
        bh.group.position.set(bh.cx, gy + bh.cy, bh.cz);
        bh.group.scale.setScalar((0.35 + 0.65 * open) * (0.4 + 0.6 * pinch));
        bh.accMesh.rotation.z -= dt * 2.4;
        bh.ringMesh.rotation.z += dt * 1.9;
        bh.lensMat.uniforms.uTime.value = nowT;
        bh.lensMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.accMat.uniforms.uTime.value = nowT;
        bh.accMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.ringMat.opacity = env * 0.94 * bh.alphaScale;
        vortexPos = { x: bh.cx, y: gy + bh.cy, z: bh.cz, r: bh.radius, str: env * 1.15, swirl: 0.95, mode: 1 };

        bh.nextPulse -= dt;
        if (this.monsters) {
          for (let mi = 0; mi < this.monsters.length; mi++) {
            const m = this.monsters[mi];
            if (!m || m.dead || !m.pos || m.isBoss) continue;
            const dx = bh.cx - m.pos.x, dz = bh.cz - m.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.8 && d < 13.5) {
              const pull = (1 - d / 13.5) * 5.2 * dt * env;
              m.pos.x += (dx / d) * pull; m.pos.z += (dz / d) * pull;
            }
          }
        }
        if (bh.nextPulse <= 0) {
          bh.nextPulse = 0.65;
          if (bh.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(bh.center, 9.5, Math.round(this.getWeaponStats().dmg * 0.15), false, bh.ent);
          }
        }
        if (!bh.detonated && bh.age >= bh.dur - 0.05) {
          bh.detonated = true;
          bh.vortexRef.active = false;
          // Collapse into boiling Arcane-Solar Cataclysm Explosion!
          this.spawnCelExplosion(bh.center, {
            radius: 8.2, alphaScale: bh.alphaScale, coreCol: 0xfff6d8, midCol: 0xd938ff, darkCol: 0x3b0c5e
          });
          this.spawnGroundGouge(bh.center, { radial: true, width: 17, length: 17, color: 0xc855ff, dur: 10.5 });
          if (window.CR_ENV_VORTEX && window.CR_ENV_VORTEX.uSlashLine) {
            window.CR_ENV_VORTEX.uSlashLine.value.set(bh.cx, bh.cz, 1, 0);
            window.CR_ENV_VORTEX.uSlashCfg.value.set(8.6, 8.6, 1.0, 1.0);
          }
          this.blastEnvironmentInRadius(bh.center, 11.5, 0xc855ff);
          if (bh.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(bh.center, 10.5, Math.round(this.getWeaponStats().dmg * 0.35), true, bh.ent);
          }
        }
        if (bh.age >= bh.dur) {
          bh.vortexRef.active = false;
          if (bh.group.parent) bh.group.parent.remove(bh.group);
          bh.coreMat.dispose(); bh.lensMat.dispose(); bh.accMat.dispose(); bh.ringMat.dispose();
          S.blackHoles.splice(i, 1);
        }
      }

      for (let i = S.tornadoes.length - 1; i >= 0; i--) {
        const tn = S.tornadoes[i];
        tn.age += dt;
        const u = Math.min(1, tn.age / tn.dur);
        tn.x += tn.vx * dt; tn.z += tn.vz * dt;
        tn.vortexRef.x = tn.x; tn.vortexRef.z = tn.z;
        const gy = this.superGroundY(tn.x, tn.z);
        const rise = Math.min(1, Math.max(0.15, (tn.age - 0.08) / 0.35));
        const fade = u > 0.82 ? Math.max(0, (1 - u) / 0.18) : Math.min(1, tn.age / 0.35);
        tn.cloudMesh.position.set(tn.x, gy + 14.5, tn.z);
        tn.cloudMat.uniforms.uTime.value = nowT;
        tn.cloudMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        tn.funMesh.position.set(tn.x, gy + 0.15, tn.z);
        tn.funMat.uniforms.uTime.value = nowT;
        tn.funMat.uniforms.uRise.value = rise;
        tn.funMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        tn.veilMesh.position.set(tn.x, gy + 0.15, tn.z);
        tn.veilMat.uniforms.uTime.value = nowT;
        tn.veilMat.uniforms.uRise.value = rise;
        tn.veilMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        if (!vortexPos) vortexPos = { x: tn.x, y: gy + 5.0, z: tn.z, r: 28.0, str: fade * rise * 1.15, swirl: 1.1, mode: 2 };

        // Lightly uproot/toss 1-3 small bushes/rocks directly in funnel touchdown path
        if (!tn.uprooted && tn.age >= 0.75) {
          tn.uprooted = true;
          const smalls = this.collectEnvironmentTargets(tn.x, tn.z, (x, z) => {
            const d = Math.hypot(x - tn.x, z - tn.z);
            return d <= 5.5 ? d : -1;
          }).filter(c => c.kind !== 'struct');
          for (let si = 0; si < Math.min(3, smalls.length); si++) {
            const c = smalls[si];
            const out = new THREE.Vector3(c.x - tn.x, 0, c.z - tn.z);
            if (out.lengthSq() < 0.01) out.set(1, 0, 0);
            out.normalize();
            const cutN = new THREE.Vector3(out.x * 0.35, 0.936, out.z * 0.35).normalize();
            const fallAx = new THREE.Vector3(-out.z, 0, out.x).normalize();
            this.sliceInstancedItem(c.kind, c.entry, cutN, out, fallAx, 0x38f2b8, { isBlast: true, origin: new THREE.Vector3(tn.x, 0, tn.z) });
          }
        }

        tn.nextTick -= dt;
        if (tn.nextTick <= 0) {
          tn.nextTick = 0.65;
          if (tn.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(new THREE.Vector3(tn.x, 0, tn.z), 7.8, Math.round(this.getWeaponStats().dmg * 0.16), false, tn.ent);
          }
          if (this.ccArea) this.ccArea(new THREE.Vector3(tn.x, 0, tn.z), 7.2, 'launch', { vy: 4.5 }, tn.ent);
        }
        if (tn.age >= tn.dur) {
          tn.vortexRef.active = false;
          if (tn.cloudMesh.parent) tn.cloudMesh.parent.remove(tn.cloudMesh);
          if (tn.funMesh.parent) tn.funMesh.parent.remove(tn.funMesh);
          if (tn.veilMesh.parent) tn.veilMesh.parent.remove(tn.veilMesh);
          tn.cloudMat.dispose(); tn.funMat.dispose(); tn.veilMat.dispose();
          S.tornadoes.splice(i, 1);
        }
      }

      if (window.CR_ENV_VORTEX) {
        const VU = window.CR_ENV_VORTEX;
        if (vortexPos) {
          VU.uVortexPos.value.set(vortexPos.x, vortexPos.y, vortexPos.z, vortexPos.r);
          VU.uVortexCfg.value.set(vortexPos.str, vortexPos.swirl, vortexPos.mode, nowT);
        } else if (VU.uVortexCfg.value.x > 0.001) {
          VU.uVortexCfg.value.x *= Math.max(0, 1 - dt * 5.0);
        }
      }

      // Sliced Items (Structures, Towers, Grove Trees, Wilderness Trees/Rocks/Bushes/Pillars)
      for (let i = S.slicedItems.length - 1; i >= 0; i--) {
        const sp = S.slicedItems[i];
        sp.age += dt;
        if (sp.age < 0.28) {
          // Beat 1: glowing cut tension pause
          const g = 1.05 + 0.55 * Math.sin(sp.age * 45);
          for (let k = 0; k < sp.uniforms.length; k++) sp.uniforms[k].uSeamGlow.value = g;
        } else if (sp.age < sp.rewindAt) {
          const cool = Math.max(0, 1 - (sp.age - 0.28) / 1.5);
          for (let k = 0; k < sp.uniforms.length; k++) sp.uniforms[k].uSeamGlow.value = cool;
          if (!sp.sleeping) {
            if (!sp.isBlast && sp.age < 0.92) {
              // Beat 2 (Cleave): Dramatic slide down-right along the 34° diagonal cut plane
              const spd = sp.slideSpeed;
              sp.vx = sp.slideDir.x * spd;
              sp.vy = sp.slideDir.y * spd;
              sp.vz = sp.slideDir.z * spd;
              sp.tilt = Math.min(0.45, sp.tilt + 0.55 * dt);
            } else {
              // Beat 3 (or Blast arc): Heavy gravity topple + impact crash
              sp.vy -= 21.0 * dt;
              sp.tilt = Math.min(sp.maxTilt, sp.tilt + (sp.isBlast ? 2.1 : 1.5) * dt);
            }
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.z += sp.vz * dt;
            if (sp.y <= 0.22) {
              sp.y = 0.22;
              if (!sp.crashed) {
                sp.crashed = true;
                this.spawnDustBillow(sp.x, sp.z, sp.kind === 'struct' ? 3 : 1, sp.kind === 'struct' ? 1.8 : 1.0);
                this.spawnDebrisBurst(sp.x, sp.z, sp.kind === 'struct' ? 8 : 4, 6.5, sp.interiorHex, { up: 4.8, scale: 0.7, spread: 1.0, life: 2.0 });
              }
              if (!sp.bounced && Math.abs(sp.vy) > 2.2) {
                sp.vy = Math.abs(sp.vy) * 0.22;
                sp.vx *= 0.45; sp.vz *= 0.45;
                sp.bounced = true;
              } else {
                sp.vx = sp.vy = sp.vz = 0;
                sp.sleeping = true;
              }
            }
            sp.topPivot.position.set(sp.x, sp.y, sp.z);
            sp.topPivot.rotation.set(0, sp.baseRotY, 0);
            sp.topPivot.rotateOnWorldAxis(sp.fallAxis, -sp.tilt);
          }
        } else {
          // Chrono-Rewind smoothly restores upper half back onto base
          if (!sp.startRewind) {
            sp.startRewind = { x: sp.x, y: sp.y, z: sp.z, q: sp.topPivot.quaternion.clone() };
          }
          const rk = Math.min(1, (sp.age - sp.rewindAt) / sp.rewindDur);
          const ek = rk * rk * (3 - 2 * rk);
          sp.topPivot.position.set(
            sp.startRewind.x + (sp.baseX - sp.startRewind.x) * ek,
            sp.startRewind.y + (sp.baseY - sp.startRewind.y) * ek,
            sp.startRewind.z + (sp.baseZ - sp.startRewind.z) * ek
          );
          _q.setFromEuler(new THREE.Euler(0, sp.baseRotY, 0, 'YXZ'));
          sp.topPivot.quaternion.copy(sp.startRewind.q).slerp(_q, ek);
          const glow = Math.sin(rk * Math.PI);
          for (let k = 0; k < sp.uniforms.length; k++) sp.uniforms[k].uRewindGlow.value = glow;
          if (rk >= 1) {
            this.restoreSlicedItem(sp);
            S.slicedItems.splice(i, 1);
          }
        }
      }

      // Upload Shared 1-Draw-Call Sharp Shard Pool
      const deb = S.debItems;
      for (let i = deb.length - 1; i >= 0; i--) {
        const d = deb[i];
        d.age += dt;
        if (d.age >= d.life) { deb.splice(i, 1); continue; }
        if (d.vortex && d.vortex.active) {
          const dx = d.vortex.x - d.x, dz = d.vortex.z - d.z;
          const dist = Math.hypot(dx, dz) + 0.1;
          const dirX = dx / dist, dirZ = dz / dist;
          const tanX = -dirZ, tanZ = dirX;
          if (d.vortex.mode === 1) {
            d.vx += (dirX * 16.0 + tanX * 14.0) * dt;
            d.vz += (dirZ * 16.0 + tanZ * 14.0) * dt;
            d.vy += (d.vortex.y - d.y) * 5.0 * dt;
            d.vx *= 0.96; d.vy *= 0.96; d.vz *= 0.96;
          } else {
            const targetR = 2.2 + (i % 5) * 0.65;
            d.vx += (tanX * 24.0 + dirX * (dist - targetR) * 6.5) * dt;
            d.vz += (tanZ * 24.0 + dirZ * (dist - targetR) * 6.5) * dt;
            d.vy += (4.5 + (i % 7) * 1.4 - d.y) * 2.5 * dt;
            d.vx *= 0.95; d.vy *= 0.95; d.vz *= 0.95;
          }
        } else {
          d.vy -= 21.0 * dt;
        }
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;
        const gy = this.superGroundY(d.x, d.z);
        if (d.y < gy + 0.14 * d.s) {
          d.y = gy + 0.14 * d.s;
          d.vy = Math.abs(d.vy) > 2.0 ? Math.abs(d.vy) * 0.34 : 0;
          d.vx *= 0.72; d.vz *= 0.72;
        }
      }
      const dInst = S.debInst;
      for (let i = 0; i < deb.length; i++) {
        const d = deb[i];
        const fade = d.age > d.life * 0.75 ? Math.max(0.01, 1 - (d.age - d.life * 0.75) / (d.life * 0.25)) : 1;
        _v.set(d.x, d.y, d.z);
        _q.setFromEuler(new THREE.Euler(d.rx, d.ry, d.rz));
        _s.setScalar(d.s * fade);
        _m4.compose(_v, _q, _s);
        dInst.setMatrixAt(i, _m4);
        _c.setRGB(d.r, d.g, d.b);
        dInst.setColorAt(i, _c);
      }
      dInst.count = deb.length;
      if (deb.length) {
        dInst.instanceMatrix.updateRange.offset = 0;
        dInst.instanceMatrix.updateRange.count = deb.length * 16;
        dInst.instanceMatrix.needsUpdate = true;
        if (dInst.instanceColor) dInst.instanceColor.needsUpdate = true;
      }

      // Upload Shared 1-Draw-Call Floating Runes Pool
      const rns = S.runeItems;
      for (let i = rns.length - 1; i >= 0; i--) {
        const r = rns[i];
        r.age += dt;
        if (r.age >= r.life) { rns.splice(i, 1); continue; }
        r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      }
      const rInst = S.runeInst;
      const camQ = this.camera ? this.camera.quaternion : _q;
      for (let i = 0; i < rns.length; i++) {
        const r = rns[i];
        const u = r.age / r.life;
        const env = Math.sin(u * Math.PI);
        _v.set(r.x, r.y, r.z);
        _s.setScalar(r.s * (0.4 + 0.6 * env));
        _m4.compose(_v, camQ, _s);
        rInst.setMatrixAt(i, _m4);
        _c.setRGB(r.r * env, r.g * env, r.b * env);
        rInst.setColorAt(i, _c);
      }
      rInst.count = rns.length;
      if (rns.length) {
        rInst.instanceMatrix.updateRange.offset = 0;
        rInst.instanceMatrix.updateRange.count = rns.length * 16;
        rInst.instanceMatrix.needsUpdate = true;
        if (rInst.instanceColor) rInst.instanceColor.needsUpdate = true;
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateSuperSpells(dt);
      if (LAB) this.updateSuperLab(dt);
    },

    // =========================================================================
    // ?superlab=1 Interactive Showcase & Performance Lab
    // =========================================================================
    initSuperLab() {
      if (this._superLabInit) return;
      this._superLabInit = true;
      const css = document.createElement('style');
      css.textContent = `
        #superlab-bar{position:fixed;top:12px;left:12px;z-index:9999;background:rgba(12,16,28,0.88);
          border:1px solid rgba(255,215,120,0.45);border-radius:10px;padding:10px 12px;
          font:600 12px/1.35 'Inter',sans-serif;color:#eef3ff;backdrop-filter:blur(6px);max-width:270px}
        #superlab-bar h4{margin:0 0 6px;color:#ffd678;font-size:12px;letter-spacing:.05em}
        #superlab-bar .sl-row{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px}
        #superlab-bar button{background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.22);
          color:#fff;border-radius:6px;padding:5px 8px;cursor:pointer;font-size:11px;font-weight:600}
        #superlab-bar button:hover{background:rgba(255,214,120,0.25);border-color:#ffd678}
        #superlab-bar .sl-stat{font:500 11px 'JetBrains Mono',monospace;color:#8ee8ff;margin-top:4px}`;
      document.head.appendChild(css);

      const bar = document.createElement('div');
      bar.id = 'superlab-bar';
      bar.innerHTML = `
        <h4>SUPER SPELLS LAB (?superlab=1)</h4>
        <div class="sl-row">
          <button data-sp="berserker">1. Berserker Cleave</button>
          <button data-sp="vanguard">2. Vanguard Judgement</button>
          <button data-sp="arcanist">3. Arcanist Singularity</button>
          <button data-sp="ranger">4. Ranger Tornado</button>
          <button data-sp="dual">5. Dual Sky Seal</button>
        </div>
        <div class="sl-row">
          <button id="sl-tier">Tier: FULL</button>
          <button id="sl-spot">Next Glade</button>
          <button id="sl-rewind">Rewind All</button>
        </div>
        <div class="sl-stat" id="sl-stat">Waiting for scene...</div>`;
      document.body.appendChild(bar);

      // Glade 1: Bastion House + Watchtower + Fences + Grove Trees + Rocks across meadow!
      // Glade 2: Wilderness Forest (Oaks, Pines, Rocks, Boulders, Bushes)
      // Glade 3: Bastion North Gatehouse (Twin Towers, House, Iron Fence, Grove Trees)
      const glades = [
        { x: 35, z: 36, yaw: -2.42 },
        { x: 64, z: -86, yaw: -0.45 },
        { x: 25, z: -22, yaw: -2.35 }
      ];
      let gIdx = 0;

      const moveToGlade = () => {
        if (!this.player || !this.worldGen) return;
        const g = glades[gIdx % glades.length];
        this.player.pos.set(g.x, 0, g.z);
        this.player.yaw = g.yaw;
        this.cameraYaw = g.yaw + Math.PI;
        this.cameraPitch = 0.24;
        this.cameraZoom = 13.5;
        if (this.updatePropStreaming) this.updatePropStreaming(true);
      };

      const updateStat = () => {
        const S = this._super || {};
        const mode = this.isSuperLite() ? 'LITE' : 'FULL';
        const btn = document.getElementById('sl-tier');
        if (btn) btn.textContent = 'Tier: ' + mode;
        const el = document.getElementById('sl-stat');
        if (el) {
          el.textContent = `${mode} | ${this._slFps || '--'} fps | sliced:${(S.slicedItems || []).length} deb:${(S.debItems || []).length}`;
        }
      };

      const api = {
        moveToGlade: () => moveToGlade(),
        cast: (cls) => {
          if (!this.player) return;
          if (cls === 'dual') this.triggerDualSuper(this.player.pos.clone().add(new THREE.Vector3(Math.sin(this.player.yaw) * 8, 0, Math.cos(this.player.yaw) * 8)));
          else this.triggerSuperSpell(this.player, true, cls);
          updateStat();
        },
        setLite: (on) => {
          this._superForceLite = !!on;
          updateStat();
        },
        rewindAll: () => {
          while (this._super && this._super.slicedItems.length) this.forceRewindOldestSliced();
          updateStat();
        },
        getState: () => {
          const S = this._super || {};
          return {
            fps: this._slFps || 0,
            mode: this.isSuperLite() ? 'LITE' : 'FULL',
            sliced: (S.slicedItems || []).length,
            debris: (S.debItems || []).length,
            runes: (S.runeItems || []).length
          };
        }
      };
      window.__superLab = api;

      bar.addEventListener('click', (e) => {
        const sp = e.target.closest('[data-sp]');
        if (sp) { api.cast(sp.dataset.sp); return; }
        if (e.target.id === 'sl-tier') { api.setLite(!this._superForceLite); return; }
        if (e.target.id === 'sl-spot') { gIdx++; moveToGlade(); return; }
        if (e.target.id === 'sl-rewind') { api.rewindAll(); }
      });

      this._slFrames = 0; this._slLast = performance.now(); this._slPlaced = false;
      this._slUpdateStat = updateStat;
      this._slMoveGlade = moveToGlade;
    },

    updateSuperLab(dt) {
      if (!this.isInWorld || !this.player) return;
      if (!this._slPlaced && this.worldGen) {
        this._slPlaced = true;
        this._slMoveGlade();
      }
      this.player.synergy = 100;
      if (this.player.cooldowns) this.player.cooldowns[5] = 0;
      this._slFrames++;
      const now = performance.now();
      if (now - this._slLast >= 500) {
        this._slFps = Math.round((this._slFrames * 1000) / (now - this._slLast));
        this._slFrames = 0; this._slLast = now;
        if (this._slUpdateStat) this._slUpdateStat();
      }
    }
  });
})();
