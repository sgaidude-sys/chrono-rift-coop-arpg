/* =============================================================================
 * Chrono-Rift — Class-Signature Super Spells & Unified Environment Reactivity
 *
 *  Turns each class's Awakened Overdrive (R / slot 5) into an anime-scale
 *  signature Super Spell with unified environment reactivity:
 *   • Berserker — WORLD-SPLITTER CLEAVE: full-screen diagonal slash beam -> 3-layer
 *                 obsidian-ink & crimson-magma curved anime crescent wave ->
 *                 3D furrowed earth trench through parted grass -> clean 34°
 *                 diagonal halving of houses, towers, stalls, fences, trees,
 *                 rocks, boulders, bushes, pillars & crystals with Chrono-Rewind.
 *   • Vanguard  — SOVEREIGN JUDGEMENT: celestial golden sky seals + colossal
 *                 plunging Paladin Warhammer + seismic screen quake +
 *                 divine light pillar, shock-dome & volcanic solar detonation.
 *   • Arcanist  — SINGULARITY CATACLYSM: event horizon + chromatic lensing +
 *                 3D depressed spacetime gravity-well grid + relativistic jets +
 *                 spaghettified infall physics + supernova collapse.
 *   • Ranger    — TEMPEST SOVEREIGN: stacked cyan sky circles + supercell
 *                 storm cloud + multi-vortex F5 tornado + storm lightning +
 *                 debris maelstrom collar + gale-whipped forest.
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
  // Bright spells keep their hue: brightness is capped as a whole, and the white part is held back.
  const LUSH = `vec3 lush(vec3 c) { float hi = max(c.r, max(c.g, c.b)); c -= min(c.r, min(c.g, c.b)) * 0.5;
      return c * min(1.0, 1.15 / max(hi, 0.001)); }`;
  const TU = window.TERRAIN_UNIFORMS || {};

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld,
    updateMMOWorld: GP.updateMMOWorld,
    applyCameraShake: GP.applyCameraShake,
    cameraRig: GP.cameraRig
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
  const debrisRotation = new THREE.Euler();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const _up = new THREE.Vector3(0, 1, 0);
  const _idMat4 = new THREE.Matrix4();

  // ---------------------------------------------------------------------------
  // Broken rock: a ball cut by random planes, so it has the flat faces and hard edges stone breaks along.
  // Every instance is stretched differently, one shape reads as a hundred.
  // ---------------------------------------------------------------------------
  function buildShardGeometry(detail) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
    let seed = 19; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const cuts = [];
    for (let i = 0; i < 13; i++) {
      const y = 1 - 2 * (i + .5) / 13, a = i * 2.39996 + rnd() * .9, r = Math.sqrt(1 - y * y);
      cuts.push([new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), .56 + rnd() * .34]);
    }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      let d = 1;
      for (const [n, k] of cuts) { const c = v.dot(n); if (c > .05) d = Math.min(d, k / c); }
      v.multiplyScalar(d * .4); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.deleteAttribute('uv');
    g.computeVertexNormals();                    // not indexed: flat faces
    return g;
  }

  // ---------------------------------------------------------------------------
  // 3D Sculpted Furrowed Earth Trench Geometry (raised side berms + central scar)
  // ---------------------------------------------------------------------------
  function buildFurrowGeometry() {
    // Slabs of crust heaved up along both banks: each breaks off steep toward the trench, tips
    // outward and ends in a crack before the next one.
    const nx = 26, nz = 132;
    const g = new THREE.PlaneGeometry(1, 1, nx, nz);
    const rn = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); };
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
        const sd = Math.sign(x), out = (ax - 0.14) / 0.24;
        const q = (z + .5) * 17 + (sd > 0 ? 3.7 : 0) + .35 * Math.sin(z * 19 + sd), id = Math.floor(q), f = q - id;
        const tall = .22 + .80 * Math.pow(rn(id + sd * 31), 1.6), tip = (rn(id * 1.7 + 9) - .5) * .7;
        const cut = Math.min(1, Math.min(f, 1 - f) / .11);                       // the crack between two slabs
        const prof = Math.min(1, out / .16) * Math.pow(1 - out, .75 + .7 * rn(id + 5));
        y = (.05 + tall * (1 + tip * (f - .5) * 2) * (.25 + .75 * cut)) * prof + .05 * n * (1 - out);
        pos.setX(i, x + sd * (.012 + .03 * y) * (1 - out));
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
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, S, S);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const glowStroke = (lw, col) => {
      g.lineWidth = lw; g.strokeStyle = col;
      g.shadowColor = '#ffffff'; g.shadowBlur = lw * 2.1;
    };

    [[242, 3.4, 'rgba(255,255,255,0.98)'], [228, 1.4, 'rgba(255,255,255,0.82)'],
     [180, 2.8, 'rgba(255,255,255,0.96)'], [166, 1.2, 'rgba(255,255,255,0.75)'],
     [112, 2.0, 'rgba(255,255,255,0.92)'], [52, 1.8, 'rgba(255,255,255,0.95)']].forEach(([r, w, col]) => {
      glowStroke(w, col);
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    });

    g.shadowBlur = 0;
    const rg = g.createRadialGradient(cx, cy, 45, cx, cy, 244);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.10)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.03)');
    rg.addColorStop(0.72, 'rgba(255,255,255,0.08)');
    rg.addColorStop(0.92, 'rgba(255,255,255,0.14)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cy, 244, 0, Math.PI * 2); g.fill();

    // 24 outer runes + 12 inner runes for authentic Shot-5 high-density magic seals
    const RUNES = 24;
    glowStroke(2.0, 'rgba(255,255,255,0.98)');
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
    glowStroke(1.5, 'rgba(255,255,255,0.8)');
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
    glowStroke(1.2, 'rgba(255,255,255,0.65)');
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
    const g = cv.getContext('2d', { willReadFrequently: true });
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
  const ULT = window.CR_VFXKIT?.FX?.ult || {};       // physically based look: same meshes, other pictures (mmo_vfxkit.js)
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
  const CLEAVE_INK_FRAG = ULT.cleave || `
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

  const CLEAVE_CORE_FRAG = ULT.cleaveEdge || `
    uniform float uAlpha;
    uniform vec3 uColMain;
    uniform vec3 uColCore;
    varying vec2 vUv;
    ${LUSH}
    void main() {
      float x = vUv.x * 2.0 - 1.0;
      float edgeFade = smoothstep(1.0, 0.58, abs(x));
      float razor = smoothstep(0.18, 0.0, abs(vUv.y - 0.84));
      float aura = smoothstep(0.42, 0.0, abs(vUv.y - 0.74)) * 0.55;
      float a = (razor * 1.4 + aura) * edgeFade * uAlpha;
      if (a < 0.01) discard;
      vec3 c = mix(uColMain, uColCore, razor);
      gl_FragColor = vec4(lush(c * 2.2), clamp(a, 0.0, 1.0));
    }`;

  // Surface detail for the modelled pieces. The base models carry one flat colour each.
  // look: 0 engraved metal, 1 crystal, 2 torn wind ribbon, 3 molten light
  const ULT_LOOK = {
    VG_OrnateGold: [0, 0.16, 0xffa83a, 0xe0a63a], VG_RoyalBronze: [0, 0.4, 0xffa030, 0x3a2614], VG_SolarCore: [3, 0.3, 0xffb83c, 0xffd98a],
    ARC_AstrolabeGold: [0, 0.12, 0xa84cff, 0x57408f], ARC_CrystalVeins: [1, 0.06, 0x59c8ff, 0x2a5c9c],
    BK_ObsidianBlade: [0, 0.095, 0xff4a14, 0x261c21], BK_MagmaEdge: [3, 0.5, 0xff4810, 0xff5a1c],
    RNG_TempestEdge: [2, 0.14, 0x3cf0bc, 0x2f9c86]
  };
  function dressUltMat(m, base) {
    const L = ULT_LOOK[m.name];
    if (!L) return;
    m.emissiveIntensity = L[1];
    m.color.setHex(L[3]);
    m.metalness = L[0] === 0 ? 0.55 : 0.05;
    m.roughness = L[0] === 1 ? 0.12 : 0.34;
    if (L[0]) { m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.userData.sheer = true; }
    const u = { uLook: { value: L[0] }, uBase: { value: base }, uGlow: { value: new THREE.Color(L[2]) }, uTU: ULT_CLOCK };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUltP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUltP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vUltP; uniform float uLook, uBase, uTU; uniform vec3 uGlow;
        float uh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float un(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(uh(i), uh(i + vec3(1,0,0)), f.x), mix(uh(i + vec3(0,1,0)), uh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(uh(i + vec3(0,0,1)), uh(i + vec3(1,0,1)), f.x), mix(uh(i + vec3(0,1,1)), uh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <tonemapping_fragment>', `{
        vec3 uv3 = vUltP, lit = gl_FragColor.rgb;
        float a = gl_FragColor.a, fr = pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), 2.4);
        float n = un(uv3 * 1.7), fine = un(uv3 * 7.3 + n * 2.);
        if (uLook < .5) {
          // Worn metal: dark hollows, bright scratches, light running through the engraved lines
          float line = 1. - smoothstep(.004, .018, abs(un(uv3 * vec3(1.6, .8, 1.6) + 7.) - .5));
          float run = smoothstep(.35, 1., sin(uv3.y * 1.1 - uTU * 5. + n * 4.) * .5 + .5);
          float brush = un(uv3 * 11.);
          lit *= .72 + .34 * n + .2 * fine;
          lit = mix(lit, lit * lit * 1.5 + lit * .45, .7);
          lit = mix(lit, lit * .3, line * (1. - run));
          lit += uGlow * (line * run * 1.3 + fr * .95 + pow(brush, 6.) * .35);
        } else if (uLook < 1.5) {
          // Ice: deep inside, fracture planes that catch light, bright rims
          float plane = smoothstep(.47, .5, abs(fract(dot(uv3, vec3(1.9, 1.1, -1.4)) + n * .7) - .5));
          float vein = 1. - smoothstep(.0, .045, abs(un(uv3 * 2.6 + 3.) - .5));
          lit = lit * (.45 + .6 * fine) + uGlow * (.10 + plane * .35 + vein * .5 + fr * 1.15);
          a *= clamp(.42 + fr * .6 + plane * .25 + vein * .2, 0., 1.);
        } else if (uLook < 2.5) {
          // Wind: torn streaks that race along the ribbon
          float ang = atan(uv3.z, uv3.x);
          vec3 q = vec3(cos(ang + uTU * 2.) * 2.4, uv3.y * 2.9, sin(ang + uTU * 2.) * 2.4);
          float s = un(q) * .55 + un(q * vec3(1., 3.4, 1.)) * .45;
          float tear = smoothstep(.36, .72, s);
          lit = mix(lit * .5, uGlow, .35 + .4 * tear) + vec3(.55, .8, .72) * smoothstep(.66, .84, s) * .7;
          a *= tear * .72 + fr * .1;
        } else {
          float boil = un(uv3 * 2.4 + vec3(0., -uTU * 2.6, uTU)) * .65 + fine * .35;
          lit = mix(uGlow * .55, uGlow * 1.25 + .22, smoothstep(.3, .78, boil));
          a *= .28 + .72 * smoothstep(.22, .62, boil + fr * .3);
        }
        // Leaves by burning away rather than fading
        float keep = clamp(diffuseColor.a / max(uBase, .01), 0., 1.), eat = n * .6 + fine * .4;
        if (keep < .985) {
          if (eat > keep * 1.12) discard;
          lit += uGlow * 1.6 * smoothstep(.12, .0, keep * 1.12 - eat);
          a = max(a, .001) / max(keep, .2);
        }
        gl_FragColor = vec4(lit, min(a, 1.));
      }
      #include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => 'ult-surface' + (L[0] ? 1 : 0);
    m.needsUpdate = true;
  }
  const ULT_CLOCK = { value: 0 };

  // 3D Sculpted Furrowed Earth Trench (Shots 2 & 3) + Radial Crater Fallback
  const FURROW_VERT = `
    ${TERR}
    uniform float uLift;
    uniform float uReach;
    uniform float uMode;
    uniform float uAlpha;
    varying vec2 vL;
    varying vec2 vW;
    varying vec3 vN;
    varying float vY;
    void main() {
      vL = position.xz;
      vY = position.y;
      vN = normalize(normalMatrix * normal);
      vec4 w = modelMatrix * vec4(position, 1.0);
      if (uMode < .5) {
        float rise = smoothstep(vL.y+.39,vL.y+.57,uReach)*uAlpha;
        w.y -= vY*(1.-rise);
      }
      w.y += terrainHeightAt(w.xz) + uLift;
      vW = w.xz - floor(modelMatrix[3].xz);      // small numbers: the noise falls apart thousands of metres out
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const FURROW_FRAG = `
    uniform float uAlpha;
    uniform float uHeat;
    uniform float uMode; // 0 trench, 1 crater, 2 sand, 3 fractured turf
    uniform vec4 uEarth; // the ground it was cut in: colour, and how much of it
    uniform float uReach;
    uniform vec3 uGlowCol;
    varying vec2 vL;
    varying vec2 vW;
    varying vec3 vN;
    varying float vY;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    ${LUSH}
    void main() {
      float n = vn(vW * 1.15);
      float mask, seam;
      vec3 soil;
      if (uMode < 0.5) {
        float ax = abs(vL.x) * 2.0;
        float az = abs(vL.y) * 2.0;
        float crumb = vn(vW * 5.3) * .6 + vn(vW * 14.) * .4;
        mask = (1.0 - smoothstep(0.78, 0.93, ax + (n - 0.5) * 0.24 + (crumb - .5) * .34)) * (1.0 - smoothstep(0.84, 0.97, az + (crumb - .5) * .1));
        if (mask < 0.03) discard;
        // Lighting across upturned soil banks + deep trench floor
        vec3 facet = normalize(cross(dFdx(vec3(vW.x,vY,vW.y)), dFdy(vec3(vW.x,vY,vW.y))));
        float ndl = abs(dot(facet,normalize(vec3(.45,.78,.42))));
        float bermLit = smoothstep(0.12, 0.48, vY) * ndl;
        vec3 deepSoil = vec3(0.15, 0.095, 0.055);
        vec3 warmBank = vec3(0.44, 0.28, 0.15);
        soil = mix(deepSoil, warmBank, clamp(bermLit * 1.15 + n * 0.35, 0.0, 1.0));
        float grain = vn(vW*6.8+vY*2.5);
        soil = mix(soil,vec3(.08,.066,.067)+vec3(.27,.235,.204)*ndl,smoothstep(.12,.55,vY))*(.58+.66*grain);
        soil = mix(soil, uEarth.rgb * (.34 + .78*ndl) * (.62+.55*grain) * mix(.45, 1., smoothstep(.02,.2,vY)), uEarth.a);
        float vein = (1.-smoothstep(.005,.045,abs(n+.15*grain-.59)))*smoothstep(.03,.24,vY);
        float hotLine = 1.0-smoothstep(.015,.15,abs(vL.x*2.0+(n-.5)*.16));
        seam = (hotLine + .68*vein + .19*bermLit*n) * (1.0-smoothstep(.85,.98,az));
        mask *= 1.0-smoothstep(uReach,uReach+.08,vL.y+.5);
      } else {
        float r = length(vL) * 2.0;
        if (r > 1.0) discard;
        float ang = atan(vL.y, abs(vL.x) > 1e-4 ? vL.x : (vL.x >= 0.0 ? 1e-4 : -1e-4));
        float radius = r + (n-.5)*.105;
        float crack = abs(sin(ang*5.0 + .55*sin(ang*9.0+r*4.) + (n-.5)*2.4));
        float spoke = 1.0-smoothstep(.035,.17,crack*max(.32,r));
        float rim = 1.0-smoothstep(.02,.125,abs(radius-.77));
        float edge = 1.0-smoothstep(.02,.103,abs(radius-uReach));
        float sand = 1.0-step(.48,abs(uMode-2.0));
        float leaf = step(2.5,uMode);
        vec2 q = vW*1.5 + vec2(vn(vW*2.7),vn(vW*2.7+9.))*1.1;
        float fine = vn(q*1.9), grit = vn(vW*9.);
        float web = 1.0-smoothstep(.0,.035,abs(vn(q)-.5));
        web = max(web, .6*(1.0-smoothstep(.0,.04,abs(fine-.5))));
        spoke *= .25+.75*smoothstep(.25,.7,fine);
        float branches = web*smoothstep(.95,.25,r)*(.35+.65*smoothstep(.3,.65,n));
        mask = (1.0-smoothstep(.78,1.0,radius))*(1.0-smoothstep(uReach,uReach+.085,radius));
        soil = mix(vec3(.055,.033,.023),vec3(.26,.119,.041),sand);
        soil = mix(soil,vec3(.044,.06,.024),leaf);
        soil *= .52+.82*n+.5*rim;
        mask *= mix(.82,.46,sand+leaf) + .32*spoke + .21*rim;
        soil *= .55+.8*grit;
        mask *= mix(.50, 1., clamp(uHeat, 0., 1.));     // once it cools, the ground it burnt shows through
        seam = (.10*(1.0-r) + .30*spoke + .72*branches + .08*rim*grit + .5*edge)*(1.0-.58*sand);
      }
      vec3 col = soil + uGlowCol * (seam * uHeat * 1.78);
      col = mix(lush(col), soil + lush(uGlowCol * (seam * uHeat * 1.78)), uEarth.a);
      gl_FragColor = vec4(col, clamp(mask * uAlpha, 0.0, 1.0));
    }`;

  // Subtle Translucent Cel-Shaded Dust Puff (hugs ground outer banks without blocking split)
  // Loose earth hanging in the air: soft edges, eaten away by noise, lit by whatever light there is.
  const DUST_FRAG = `
    uniform float uAge;
    uniform float uSeed;
    uniform float uAlpha;
    uniform float uLit; uniform vec3 uTint;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      vec2 q = vPosL.xy * 1.7 + vPosL.z * 1.3 + uSeed;
      float n = vn(q + uAge * 0.7) * 0.55 + vn(q * 2.3 - uAge * 0.9) * 0.29 + vn(q * 5.1) * 0.16;
      vec3 N = normalize(vNormalV);
      float ndl = smoothstep(0.1, 0.95, dot(N, normalize(vec3(0.35, 0.8, 0.45))) * 0.5 + 0.5 + (n - 0.5) * 0.7);
      vec3 c = mix(vec3(0.20, 0.165, 0.13), vec3(0.56, 0.49, 0.40), ndl) * uLit * uTint;
      float body = smoothstep(0.12, 0.95, abs(N.z) + (n - 0.5) * 0.9);
      float eaten = smoothstep(uAge * 0.95 - 0.12, uAge * 0.95 + 0.34, n + 0.12);
      gl_FragColor = vec4(c, clamp((1.0 - smoothstep(0.35, 1.0, uAge)) * 0.5 * body * body * eaten * uAlpha, 0.0, 1.0));
    }`;

  // Boiling Anime Cauliflower Fireball Shader (Reference Shot 6 — strict varying match!)
  const CEL_PUFF_VERT = `
    uniform float uTime;
    attribute vec4 puffTransform;
    attribute vec3 puffState;
    varying float uSeed, uAge, uAlpha;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    varying float vRidge;
    void main() {
      uAge = puffState.x;
      uSeed = puffState.y;
      uAlpha = puffState.z;
      float b1 = abs(sin(position.x * 3.6 + uSeed + uTime * 3.8) * cos(position.y * 3.4 - uTime * 3.0 + uSeed) * sin(position.z * 3.6 + uSeed * 1.4));
      float b2 = sin(position.x * 8.4 - uTime * 5.6 + uSeed * 2.1) * cos(position.z * 7.8 + uTime * 4.8) * 0.5 + 0.5;
      float b3 = cos(position.y * 12.0 + position.x * 6.5 - uTime * 6.8 + uSeed);
      float disp = b1 * 0.36 + b2 * 0.17 + b3 * 0.06;
      vRidge = clamp(b1 * 0.90 + b2 * 0.45, 0.0, 1.0);
      vec3 p = position * (0.86 + disp + uAge * 0.12);
      vNormalV = normalize(normalMatrix * normalize(p + normal * 0.35));
      vPosL = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p * puffTransform.w + puffTransform.xyz, 1.0);
    }`;

  const CEL_PUFF_FRAG = `
    uniform float uTime;
    varying float uSeed, uAge, uAlpha;
    uniform vec3 uCoreCol;
    uniform vec3 uMidCol;
    uniform vec3 uDarkCol;
    uniform vec3 uRimCol;
    varying vec3 vNormalV;
    varying vec3 vPosL;
    varying float vRidge;
    float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float n1 = vn(vPosL.xy * 3.0 + vec2(vPosL.z * 1.8, -uTime * 1.5) + uSeed);
      float n2 = vn(vPosL.yz * 5.6 + vec2(-uTime * 2.1, vPosL.x * 2.4) - uSeed * 0.7);
      float n3 = vn(vPosL.zx * 13.0 + vec2(uTime * 1.2, vPosL.y * 5.0) + uSeed * 1.3);
      float n = n1 * 0.52 + n2 * 0.30 + n3 * 0.18;
      float face = clamp(abs(vNormalV.z),0.,1.);
      float torn = .16+uAge*.55;
      float mask = smoothstep(.12,.92,face)*smoothstep(torn,torn+.3,n+.17*vRidge);
      float heat = (1.-smoothstep(.035,.58,uAge))*smoothstep(.16,.86,n+.12*face);
      float haze = 1.-smoothstep(.33,.95,uAge);
      float light = .54+.28*vNormalV.y+.18*vNormalV.x;
      vec3 ash = mix(vec3(.055,.052,.067),uDarkCol,.38)*(.64+light);
      vec3 c = mix(ash, uMidCol*1.28, heat);
      c *= .62+.6*n3;
      c += uCoreCol*pow(heat,4.)*.75 + uRimCol*(1.-face)*.3*haze*heat;
      gl_FragColor = vec4(c, uAlpha*mask*haze*(.48+.38*heat));
    }`;

  // Expanding Fresnel Plasma Shockwave Dome (Vanguard Impact & Arcanist Supernova)
  const SHOCK_DOME_FRAG = ULT.dome || `
    uniform float uAge;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec3 vNormalV;
    varying vec2 vUv;
    ${LUSH}
    void main() {
      float rim = 1.0 - max(0.0, abs(vNormalV.z));
      float shell = pow(rim, 2.4) * 1.15 + smoothstep(0.18, 0.0, abs(vUv.y - 0.55)) * 0.25;
      float ribs = 0.72 + 0.28 * sin(vUv.x * 44.0 + uAge * 18.0);
      float fade = (1.0 - smoothstep(0.22, 1.0, uAge));
      float a = clamp(shell * ribs * fade * uAlpha * 0.65, 0.0, 0.78);
      if (a < 0.01) discard;
      vec3 c = mix(uColA, uColB, pow(rim, 2.4));
      gl_FragColor = vec4(lush(c * 1.8), a);
    }`;

  // A shaft of light has no outline: full where it faces the eye, gone at its sides and both ends
  function softShaft(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShN, vShV; varying float vShY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShN = normalMatrix * normal; vShV = (modelViewMatrix * vec4(position, 1.)).xyz; vShY = position.y / 17.5;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vShN, vShV; varying float vShY;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float shF = abs(dot(normalize(vShN.xz + 1e-5), normalize(vShV.xz)));
          diffuseColor.a *= 1.5 * shF * shF * smoothstep(0., .22, vShY) * smoothstep(1., .3, vShY);`);
    };
    mat.customProgramCacheKey = () => 'soft-shaft';
  }

  // Sky-Piercing Divine Light Pillar (Vanguard Sovereign Judgement)
  const PILLAR_FRAG = ULT.column || `
    uniform float uTime;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec2 vUv;
    varying vec3 vNormalV;
    ${LUSH}
    void main() {
      float rim = max(0.0, abs(vNormalV.z));
      float streak = 0.65 + 0.35 * sin(vUv.x * 36.0 - uTime * 14.0) * cos(vUv.y * 16.0 - uTime * 20.0);
      float vEnv = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
      float core = pow(rim, 1.8);
      float a = clamp(core * (0.75 + 0.14 * rim) * smoothstep(0.02, 0.35, rim) * streak * vEnv * uAlpha, 0.0, 0.85);
      if (a < 0.01) discard;
      vec3 c = mix(uColA, uColB, clamp(core * 1.1, 0.0, 1.0));
      gl_FragColor = vec4(lush(c * 2.0), a);
    }`;

  // Curved Interstellar Einstein Lensing Halo with Chromatic Dispersion
  const BH_LENS_FRAG = ULT.lens || `
    uniform float uTime;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec3 vNormalV;
    varying vec2 vUv;
    ${LUSH}
    void main() {
      float rim = 1.0 - max(0.0, abs(vNormalV.z));
      float vertArc = 0.78 + 0.62 * abs(vNormalV.y);
      float einstein = smoothstep(0.64, 0.94, rim) * 1.45;
      float halo = smoothstep(0.32, 0.80, rim) * 0.30;
      float ripple = 0.85 + 0.15 * sin(rim * 26.0 - uTime * 11.0 + vNormalV.x * 5.0);
      float glow = (einstein + halo) * vertArc * ripple;
      vec3 cyanShift = vec3(0.45, 0.92, 1.0);
      vec3 c = mix(uColA, uColB, smoothstep(0.62, 0.94, rim));
      c = mix(c, cyanShift, smoothstep(0.84, 0.99, rim) * 0.48) * glow;
      gl_FragColor = vec4(lush(c), clamp(glow * uAlpha, 0.0, 0.95));
    }`;

  // Swirling Plasma Accretion Swirl Disc around Black Hole Horizon
  const BH_ACCRETION_FRAG = ULT.disc || `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    ${LUSH}
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0 || r < 0.21) discard;
      float ang = atan(p.y, abs(p.x) > 1e-4 ? p.x : (p.x >= 0.0 ? 1e-4 : -1e-4));
      float sw = ang + (1.0 - r) * 6.5 - uTime * 5.4;
      vec2 sq = vec2(cos(sw), sin(sw));
      float n = vn(sq * 2.5 + r * 6.0) * .6 + vn(sq * 5.0 + r * 34.0) * .4;
      float innerRim = smoothstep(0.38, 0.22, r);
      float outerFade = smoothstep(1.0, 0.42, r);
      float bands = smoothstep(0.28, 0.84, n + innerRim * 0.4);
      vec3 royalViolet = vec3(0.42, 0.14, 0.98);
      vec3 neonMag = vec3(0.88, 0.36, 1.0);
      vec3 hotWhite = vec3(1.0, 0.95, 0.88);
      vec3 c = mix(royalViolet, neonMag, bands);
      c = mix(c, hotWhite, pow(innerRim, 2.) * 0.7) * (.5 + .7 * n);
      gl_FragColor = vec4(lush(c * 1.5), clamp((bands * 0.72 + innerRim * .7) * outerFade * uAlpha, 0.0, 1.0));
    }`;

  // 3D Einstein Spacetime Gravity-Well Funnel Beneath Black Hole
  const SPACETIME_GRID_VERT = `
    uniform float uTime;
    uniform float uPull;
    varying vec2 vL;
    varying float vDepth;
    void main() {
      vL = position.xz;
      float r = length(vL);
      float edge = 1.0 - smoothstep(8.0, 13.8, r);
      float well = -4.6 * uPull / (r * 0.22 + 0.65) * edge;
      float rip = sin(r * 2.4 + uTime * 8.5) * 0.16 * edge * uPull;
      vec3 p = position;
      p.y += well + rip;
      vDepth = clamp(-well / 4.2, 0.0, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const SPACETIME_GRID_FRAG = ULT.well || `
    uniform float uTime;
    uniform float uAlpha;
    uniform float uPull;
    varying vec2 vL;
    varying float vDepth;
    ${LUSH}
    void main() {
      float r = length(vL);
      if (r > 13.8) discard;
      float ang = atan(vL.y, abs(vL.x) > 1e-4 ? vL.x : (vL.x >= 0.0 ? 1e-4 : -1e-4));
      float twistAng = ang + (14.0 - r) * 0.26 * uPull - uTime * 1.4;
      float radialLines = pow(abs(cos(twistAng * 12.0)), 14.0);
      float ringWave = pow(abs(sin(r * 1.55 + uTime * 3.8)), 10.0);
      float grid = max(radialLines, ringWave);
      float edgeFade = smoothstep(13.8, 7.5, r) * smoothstep(0.5, 2.2, r);
      float a = clamp((grid * 0.82 + vDepth * 0.28) * edgeFade * uAlpha, 0.0, 0.92);
      if (a < 0.01) discard;
      vec3 outerCyan = vec3(0.32, 0.85, 1.0);
      vec3 innerMag  = vec3(0.78, 0.28, 1.0);
      vec3 coreWhite = vec3(1.0, 0.92, 1.0);
      vec3 c = mix(outerCyan, innerMag, clamp(vDepth * 1.2, 0.0, 1.0));
      c = mix(c, coreWhite, pow(vDepth, 2.2) * 0.75);
      gl_FragColor = vec4(lush(c * 1.9), a);
    }`;

  // Outer Gravitational Refraction Ripple Sphere around Black Hole
  const WARP_SHELL_FRAG = ULT.warp || `
    uniform float uTime;
    uniform float uAlpha;
    varying vec3 vNormalV;
    ${LUSH}
    void main() {
      float rim = 1.0 - max(0.0, abs(vNormalV.z));
      float rings = pow(0.5 + 0.5 * sin(rim * 26.0 + uTime * 14.0), 3.0);
      float edge = smoothstep(0.42, 0.98, rim);
      float a = clamp((rings * 0.26 + edge * 0.22) * edge * uAlpha, 0.0, 0.45);
      if (a < 0.01) discard;
      vec3 c = mix(vec3(0.45, 0.88, 1.0), vec3(0.92, 0.42, 1.0), rim);
      gl_FragColor = vec4(lush(c * 1.4), a);
    }`;

  // Brooding Charcoal-Slate Supercell Storm Ceiling with Lightning Illumination
  const CLOUD_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    uniform float uFlash;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.04 + 5.7; a *= 0.5; } return s; }
    ${LUSH}
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, abs(p.x) > 1e-4 ? p.x : (p.x >= 0.0 ? 1e-4 : -1e-4));
      float sw = ang + (1.0 - r) * 5.2 - uTime * 3.4;
      vec2 sp = vec2(cos(sw), sin(sw)) * (r * 3.8);
      float n = fbm(sp + uTime * 0.48);
      float edge = smoothstep(1.0, 0.48, r + (n - 0.5) * 0.25);
      vec3 darkStorm = vec3(0.08, 0.11, 0.16);
      vec3 midStorm  = vec3(0.20, 0.25, 0.32);
      vec3 hiStorm   = vec3(0.38, 0.45, 0.54);
      vec3 eyeRim    = vec3(0.35, 0.72, 0.85);
      vec3 c = mix(darkStorm, midStorm, smoothstep(0.24, 0.58, n));
      c = mix(c, hiStorm, smoothstep(0.58, 0.88, n) * 0.65);
      c = mix(c, eyeRim, smoothstep(0.28, 0.05, r) * 0.48);
      c += vec3(0.55, 0.92, 1.0) * (uFlash * (0.45 + 0.55 * n) * (1.0 - r * 0.6));
      gl_FragColor = vec4(lush(c), clamp(edge * uAlpha * 0.96, 0.0, 1.0));
    }`;

  // The funnel is a volume, not a painted cone: the ray walks through turning cloud, so you see into it,
  // the far wall shows through the thin parts, and lightning lights it from the inside.
  // The noise is a small tiling texture; angles use whole repeats, so there is no seam.
  let vortexNoise = null;
  function vortexTex() {
    if (vortexNoise) return vortexNoise;
    const N = 256, d = new Uint8Array(N * N * 4), oct = [];
    let seed = 5; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    for (let o = 0; o < 10; o++) { const n = 4 << (o % 5), a = new Float32Array(n * n); for (let i = 0; i < n * n; i++) a[i] = rnd(); oct.push([n, a]); }
    const at = ([n, a], x, y) => {
      x = x * n / N; y = y * n / N; const i = x | 0, j = y | 0; let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
      const i1 = (i + 1) % n, j1 = (j + 1) % n * n, j0 = j * n;
      return (a[j0 + i] * (1 - f) + a[j0 + i1] * f) * (1 - g) + (a[j1 + i] * (1 - f) + a[j1 + i1] * f) * g;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let p = 0, q = 0, w = .5;
      for (let o = 0; o < 5; o++, w *= .5) { p += at(oct[o], x, y) * w; q += (1 - Math.abs(at(oct[o + 5], x, y) * 2 - 1)) * w; }
      const k = (y * N + x) * 4; d[k] = Math.max(0, Math.min(1, (p / .97 - .24) * 1.95)) * 255; d[k + 1] = Math.max(0, Math.min(1, (q / .97 - .28) * 1.75)) * 255; d[k + 3] = 255;
    }
    const t = vortexNoise = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  const VORTEX_VERT = `
    varying vec3 vP; varying vec3 vRo;
    void main() {
      vP = position;
      vRo = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const VORTEX_FRAG = `
    uniform float uTime, uRise, uAlpha, uFlash;
    uniform sampler2D uNoise;
    varying vec3 vP; varying vec3 vRo;
    #define H 15.8
    ${LUSH}
    void main() {
      vec3 ro = vRo, rd = normalize(vP - vRo);
      // straight cone + top and bottom planes: where the ray enters and leaves
      const float r0 = 5.4, k = .56;
      float ra = r0 + k * ro.y, A = dot(rd.xz, rd.xz) - k * k * rd.y * rd.y, B = dot(ro.xz, rd.xz) - ra * k * rd.y, C = dot(ro.xz, ro.xz) - ra * ra;
      float iy = 1. / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y), a = -ro.y * iy, b = (H - ro.y) * iy;
      float t0 = max(min(a, b), 0.), t1 = max(a, b), D = B * B - A * C;
      if (A > 1e-4 && D > 0.) { D = sqrt(D); t0 = max(t0, (-B - D) / A); t1 = min(t1, (-B + D) / A); }
      if (t1 <= t0) discard;
      float t = t0 + .3 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)) + uTime * 7.3));
      vec3 col = vec3(0.); float T = 1., dt = .2;
      vec2 L = normalize(vec2(.62, .5));
      for (int i = 0; i < STEPS; i++) {
        t += dt;
        if (t > t1 || T < .02) break;
        vec3 p = ro + rd * t;
        float h = p.y / (H * max(uRise, .05));
        if (h < 0. || h > 1.) { dt = .5; continue; }
        vec2 ax = vec2(sin(h * 5.2 - uTime * 3.6) * (.35 + h * 1.3), cos(h * 4.6 - uTime * 3.2) * (.3 + h * 1.2));
        float skirt = exp(-h * 13.), R = (mix(1.15, 8.6, pow(h, 1.75)) + skirt * 3.) * mix(.45, 1., uRise);
        vec2 q = p.xz - ax; float l = length(q), r = l / R;
        // long strides through empty air, short ones inside the wall
        dt = clamp(max(l - R * 1.22, R * .5 - l) * .7, FINE * (.6 + .09 * R), 3.);
        if (r > 1.3) continue;
        float an = atan(q.y, q.x) * .1591549;
        float sp = uTime * .85 + r * .12;
        vec2 n1 = texture2D(uNoise, vec2(an + h * 1.9 - sp * .8, h * .8 - uTime * .16)).rg;
        vec2 n2 = texture2D(uNoise, vec2(an * 2. + h * 5.2 - sp * 1.7 + n1.r * .12, h * 1.7 - uTime * .4 + r * .15)).rg;
        vec2 n3 = texture2D(uNoise, vec2(an * 4. + h * 12. - sp * 3.1 + n2.r * .1, h * 3.6 - uTime * .7 + r * .3)).rg;
        float n = n1.r * .46 + n2.g * .34 + n3.g * .2;
        float edge = r - (n - .5) * .62;                       // cloud eats into the outline
        float wall = smoothstep(.62, .86, edge) * smoothstep(1.06, .92, edge) + smoothstep(.8, .2, r) * .07;
        float dens = wall * smoothstep(.36, .62, n + skirt * .2) * smoothstep(1., .84, h) * smoothstep(0., .012, h);
        if (dens < .004) continue;
        vec2 nd = q / max(l, .01);
        float ridge = clamp((edge < .97 ? (r - .72) * 2.4 : 1.), 0., 1.);
        float lit = clamp(dot(nd, L) * .34 + .40 + (n - .52) * 2.1 + (n3.r - .5) * .3, 0., 1.) * (.25 + .75 * ridge);
        vec3 c = mix(vec3(.028, .036, .046), vec3(.15, .185, .21), smoothstep(.08, .5, lit));
        c = mix(c, vec3(.46, .54, .54), smoothstep(.42, .95, lit));
        c = mix(c, mix(vec3(.055, .045, .036), vec3(.40, .345, .275), lit), smoothstep(.27, .02, h) * .85);   // earth it has picked up
        c += vec3(.42, .86, .95) * uFlash * exp(-r * 1.9) * (.6 + n * 2.6);
        float s = 1. - exp(-dens * dt * 4.2);
        col += c * s * T; T *= 1. - s;
      }
      float al = (1. - T) * uAlpha;
      if (al < .004) discard;
      gl_FragColor = vec4(lush(col / max(1. - T, .001)), al);
    }`;

  // Colossal Sculpted Radiant Golden & Dark-Bronze Paladin Warhammer (~19m tall, head-first slam!)
  function buildPaladinHammerGroup(alphaScale) {
    const g = new THREE.Group();
    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x2a1804, emissive: new THREE.Color(0x3a2004), emissiveIntensity: 0.30,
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
      color: 0xffb830, transparent: true, opacity: 0.32 * alphaScale,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    [darkBronzeMat, goldBladeMat, whiteCoreMat, hiltMat, auraMat].forEach(m => { m.userData.noTerrain = true; }); softShaft(auraMat);

    // Massive forged gold warhammer head centered around y=3.0 (striking down first!)
    const headGeo = new THREE.BoxGeometry(6.8, 3.8, 3.6);
    headGeo.translate(0, 3.0, 0);
    const head = new THREE.Mesh(headGeo, goldBladeMat);

    // High-contrast dark-bronze armor plates & ribs around hammer head
    const ribCenterGeo = new THREE.BoxGeometry(7.2, 4.15, 1.35);
    ribCenterGeo.translate(0, 3.0, 0);
    const ribCenter = new THREE.Mesh(ribCenterGeo, darkBronzeMat);

    const capTopGeo = new THREE.BoxGeometry(7.05, 0.72, 3.9);
    capTopGeo.translate(0, 4.95, 0);
    const capTop = new THREE.Mesh(capTopGeo, darkBronzeMat);

    const capBotGeo = new THREE.BoxGeometry(6.5, 0.68, 3.7);
    capBotGeo.translate(0, 1.05, 0);
    const capBot = new THREE.Mesh(capBotGeo, darkBronzeMat);

    // Dual octagonal striking faces on left (-X) and right (+X)
    const faceGeoL = new THREE.CylinderGeometry(2.15, 2.45, 0.85, 8);
    faceGeoL.rotateZ(Math.PI * 0.5);
    faceGeoL.translate(-3.75, 3.0, 0);
    const faceL = new THREE.Mesh(faceGeoL, hiltMat);

    const faceGeoR = new THREE.CylinderGeometry(2.45, 2.15, 0.85, 8);
    faceGeoR.rotateZ(Math.PI * 0.5);
    faceGeoR.translate(3.75, 3.0, 0);
    const faceR = new THREE.Mesh(faceGeoR, hiltMat);

    // Blinding white-gold rune cores on both striking faces + front/back solar crystals
    const runeGeoL = new THREE.CylinderGeometry(1.35, 1.35, 0.25, 8);
    runeGeoL.rotateZ(Math.PI * 0.5);
    runeGeoL.translate(-4.2, 3.0, 0);
    const runeL = new THREE.Mesh(runeGeoL, whiteCoreMat);

    const runeGeoR = new THREE.CylinderGeometry(1.35, 1.35, 0.25, 8);
    runeGeoR.rotateZ(Math.PI * 0.5);
    runeGeoR.translate(4.2, 3.0, 0);
    const runeR = new THREE.Mesh(runeGeoR, whiteCoreMat);

    const gemGeo = new THREE.OctahedronGeometry(1.35, 0);
    const gemF = new THREE.Mesh(gemGeo, hiltMat);
    gemF.scale.set(1.0, 1.25, 0.45);
    gemF.position.set(0, 3.0, 1.95);
    const gemB = new THREE.Mesh(gemGeo, hiltMat);
    gemB.scale.set(1.0, 1.25, 0.45);
    gemB.position.set(0, 3.0, -1.95);

    // Bottom impact spike & winged collar above head
    const spikeGeo = new THREE.ConeGeometry(1.35, 2.4, 6);
    spikeGeo.rotateX(Math.PI);
    spikeGeo.translate(0, -0.2, 0);
    const spike = new THREE.Mesh(spikeGeo, hiltMat);

    const collarGeo = new THREE.BoxGeometry(3.8, 0.9, 2.4);
    collarGeo.translate(0, 5.45, 0);
    const collar = new THREE.Mesh(collarGeo, goldBladeMat);

    // Towering dark-bronze haft with golden grip bands & crowned pommel (~18.6m total height)
    const haftGeo = new THREE.CylinderGeometry(0.46, 0.56, 13.5, 8);
    haftGeo.translate(0, 11.75, 0);
    const haft = new THREE.Mesh(haftGeo, darkBronzeMat);

    const bandGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.52, 8);
    const band1 = new THREE.Mesh(bandGeo, goldBladeMat); band1.position.y = 8.4;
    const band2 = new THREE.Mesh(bandGeo, goldBladeMat); band2.position.y = 12.2;
    const band3 = new THREE.Mesh(bandGeo, goldBladeMat); band3.position.y = 16.0;

    const pommelGeo = new THREE.OctahedronGeometry(1.15, 0);
    pommelGeo.translate(0, 18.8, 0);
    const pommel = new THREE.Mesh(pommelGeo, goldBladeMat);

    // Additive golden slipstream / aura shell wrapping hammer head & haft
    const auraGeo = new THREE.CylinderGeometry(1.6, 5.2, 16.5, 10, 1, true);
    auraGeo.translate(0, 8.2, 0);
    const aura = new THREE.Mesh(auraGeo, auraMat);

    g.add(head, ribCenter, capTop, capBot, faceL, faceR, runeL, runeR, gemF, gemB, spike, collar, haft, band1, band2, band3, pommel, aura);
    g.userData.mats = [darkBronzeMat, goldBladeMat, whiteCoreMat, hiltMat, auraMat];
    g.userData.geos = [headGeo, ribCenterGeo, capTopGeo, capBotGeo, faceGeoL, faceGeoR, runeGeoL, runeGeoR, gemGeo, spikeGeo, collarGeo, haftGeo, bandGeo, pommelGeo, auraGeo];
    g.userData.auraMat = auraMat;
    g.userData.coreMat = whiteCoreMat;
    return g;
  }

  // Jagged 3D forked storm lightning bolt ribbon (Ranger Tempest Sovereign)
  function buildLightningBoltGeo(topPos, botPos) {
    const segs = 9;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const p = new THREE.Vector3().lerpVectors(topPos, botPos, k);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 2.4;
        p.z += (Math.random() - 0.5) * 2.4;
      }
      pts.push(p);
    }
    const pos = [];
    const addChain = (chain, w0, w1) => {
      for (let i = 0; i < chain.length - 1; i++) {
        const a = chain[i], b = chain[i + 1];
        const w = w0 + (w1 - w0) * (i / (chain.length - 1));
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = (-dz / len) * w, pz = (dx / len) * w;
        const ox = px === 0 && pz === 0 ? w : px, oz = px === 0 && pz === 0 ? 0 : pz;
        pos.push(
          a.x - ox, a.y, a.z - oz,
          a.x + ox, a.y, a.z + oz,
          b.x + ox, b.y, b.z + oz,
          a.x - ox, a.y, a.z - oz,
          b.x + ox, b.y, b.z + oz,
          b.x - ox, b.y, b.z - oz
        );
      }
    };
    addChain(pts, 0.24, 0.08);
    // 2 jagged side forks
    for (let f = 0; f < 2; f++) {
      const idx = 2 + f * 3;
      const start = pts[idx].clone();
      const mid = start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.4, -2.6, (Math.random() - 0.5) * 3.4));
      const end = mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.8, -2.4, (Math.random() - 0.5) * 2.8));
      addChain([start, mid, end], 0.14, 0.03);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  // Narrow tapered 3D diamond/streak shard elongated along +Y (for Black Hole infall & Tornado wind streaks)
  function buildStreamGeo() {
    const g = new THREE.OctahedronGeometry(0.16, 0);
    g.scale(0.26, 5.6, 0.26); // total height ~1.79m, hair-thin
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

  // Warm heat-haze screen-edge vignette overlay during Cataclysm / Hammer detonation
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

  // Radial white-gold or violet impact flash overlay on heavy ultimate detonations
  const vanguardFlash = 'radial-gradient(circle at 50% 48%, rgba(255,252,224,0.82) 0%, rgba(255,190,60,0.38) 46%, rgba(255,140,20,0) 84%)';
  function ensureImpactFlashOverlay(tintCss) {
    let el = document.getElementById('super-impact-flash');
    if (!el) {
      el = document.createElement('div');
      el.id = 'super-impact-flash';
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:422;opacity:0;mix-blend-mode:screen;';
      document.body.appendChild(el);
    }
    el.style.background = tintCss || 'radial-gradient(circle at 50% 48%, rgba(255,252,228,0.88) 0%, rgba(255,192,64,0.45) 45%, rgba(255,140,20,0) 82%)';
    return el;
  }

  // Radial chromatic violet/cyan gravitational lensing overlay (Arcanist Spacetime Warp)
  function ensureSpacetimeWarpOverlay() {
    let el = document.getElementById('super-spacetime-warp');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'super-spacetime-warp';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:416;opacity:0;overflow:hidden;'
      + 'background:radial-gradient(circle at center, rgba(120,40,255,0) 36%, rgba(168,58,255,0.28) 70%, rgba(72,220,255,0.46) 92%, rgba(18,4,42,0.72) 100%);';
    el.innerHTML = `<svg class="ss-rot" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:-45%;width:190%;height:190%;transform-origin:center;display:block">
      <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(192,108,255,0.36)" stroke-width="0.45" stroke-dasharray="6 4"/>
      <circle cx="50" cy="50" r="39" fill="none" stroke="rgba(110,235,255,0.28)" stroke-width="0.32" stroke-dasharray="10 5"/>
      <circle cx="50" cy="50" r="31" fill="none" stroke="rgba(255,220,255,0.22)" stroke-width="0.25" stroke-dasharray="3 7"/>
    </svg>`;
    document.body.appendChild(el);
    return el;
  }

  // Perimeter diagonal anime wind-shear speedlines during Ranger F5 Tornado
  function ensureWindLinesOverlay() {
    let el = document.getElementById('super-wind-lines');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'super-wind-lines';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:416;opacity:0;overflow:hidden;'
      + 'background:radial-gradient(ellipse at center, rgba(40,220,200,0) 52%, rgba(45,190,220,0.22) 88%, rgba(18,42,58,0.48) 100%);';
    const lines = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const x1 = 50 + Math.cos(a) * 56, y1 = 50 + Math.sin(a) * 56;
      const x2 = 50 + Math.cos(a + 0.14) * 32, y2 = 50 + Math.sin(a + 0.14) * 32;
      lines.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${i % 2 ? 'rgba(130,250,235,0.52)' : 'rgba(220,250,255,0.44)'}" stroke-width="${(0.28 + (i % 3) * 0.14).toFixed(2)}"/>`);
    }
    el.innerHTML = `<svg class="ss-rot" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:-45%;width:190%;height:190%;transform-origin:center;display:block">${lines.join('')}</svg>`;
    document.body.appendChild(el);
    return el;
  }

  Object.assign(GP, {
    // Expose the same cached overlay to the opt-in combat loading pass.
    // No cast, camera, audio, cooldown or damage state is touched.
    prepareSuperOverlay(cls) {
      // The first Hammer impact uses two independently fading layers.
      // Prime both with the live gradients before Ignaroth is vulnerable.
      if (cls === 'vanguard') return [ensureImpactFlashOverlay(vanguardFlash), ensureCataclysmGlowOverlay()];
      if (cls === 'berserker') return ensureScreenSlashOverlay('hue-rotate(-32deg) saturate(1.45)');
      if (cls === 'arcanist') return ensureSpacetimeWarpOverlay();
      if (cls === 'ranger') return ensureWindLinesOverlay();
    },
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      // don't read back every shader's compile log (that makes the browser wait for each compile
      // and link to finish, one by one: a visible hitch whenever new effects first appear); ?shaderdebug keeps it
      if (this.renderer && this.renderer.debug && !QP.has('shaderdebug') && !LAB) this.renderer.debug.checkShaderErrors = false;
      try { this.initSuperSpells(); } catch (e) { console.warn('[SuperSpells] init failed', e); }
      if (LAB) this.initSuperLab();
    },

    isSuperLite() {
      return !!(isTouch || QP.get('fx') === 'low' || this.gfxQuality === 'low' || this._superForceLite);
    },

    // Compile every Super Spell shader once, right after the hero pick (behind "Entering Ashenvale"),
    // and KEEP those materials: each cast disposes its own materials when it ends, and three.js throws
    // a compiled shader away once no material uses it, so without these keepers every ultimate
    // recompiled 3-9 shaders mid-cast (a freeze on phones, every time). The pieces are added to the
    // real scene for one compile (so lit materials get the scene's light setup), then removed.
    makeVortexMat() {
      const m = new THREE.ShaderMaterial({
        defines: this.isSuperLite() ? { STEPS: 20, FINE: '.42' } : { STEPS: 52, FINE: '.16' },
        uniforms: { uTime: { value: 0 }, uRise: { value: 0.05 }, uAlpha: { value: 0 }, uFlash: { value: 0 }, uNoise: { value: vortexTex() } },
        vertexShader: VORTEX_VERT, fragmentShader: VORTEX_FRAG, transparent: true, depthWrite: false, side: THREE.FrontSide, fog: false
      });
      m.userData.noTerrain = true;
      return m;
    },

    superPrewarm() {
      const S = this._super, r = this.renderer, cam = this.camera;
      if (this._superWarm || !S || !r || !cam || !r.compile) return;
      this._superWarm = true;
      const grp = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1), made = [];
      const add = (mat, geom) => { const m = new THREE.Mesh(geom || geo, mat); m.frustumCulled = false; grp.add(m); made.push(mat); };
      try {
        const SH = [
          [SIMPLE_VERT, DUST_FRAG, THREE.FrontSide], [SIMPLE_VERT, SHOCK_DOME_FRAG, THREE.DoubleSide], [SIMPLE_VERT, PILLAR_FRAG, THREE.DoubleSide],
          [FURROW_VERT, FURROW_FRAG, THREE.DoubleSide], [CEL_PUFF_VERT, CEL_PUFF_FRAG, THREE.FrontSide],
          [SIMPLE_VERT, CLEAVE_INK_FRAG, THREE.DoubleSide], [SIMPLE_VERT, CLEAVE_CORE_FRAG, THREE.DoubleSide],
          [SIMPLE_VERT, BH_LENS_FRAG, THREE.BackSide], [SIMPLE_VERT, BH_ACCRETION_FRAG, THREE.DoubleSide], [SIMPLE_VERT, WARP_SHELL_FRAG, THREE.BackSide],
          [SPACETIME_GRID_VERT, SPACETIME_GRID_FRAG, THREE.DoubleSide], [SIMPLE_VERT, CLOUD_FRAG, THREE.DoubleSide],

        ];
        SH.forEach(([vs, fs, side]) => {
          const m = new THREE.ShaderMaterial({ uniforms: Object.assign({}, TU), vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side, fog: false });
          m.userData.noTerrain = true; add(m);
        });
        add(this.makeVortexMat());
        // the plain sprites, streaks and sky circles
        [THREE.DoubleSide, THREE.FrontSide].forEach((side) => [{ map: S.magicTex, fog: false }, { fog: false }, { map: S.magicTex }].forEach((o) =>
          add(new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, side }, o)))));
        // the shared instanced pools (debris shards, runes, streams): one instance each
        Object.keys(S).forEach((k) => { const v = S[k]; if (v && v.isInstancedMesh) { const im = new THREE.InstancedMesh(v.geometry, v.material, 1); im.frustumCulled = false; grp.add(im); } });
        // the sliced-prop material, once per variant the scenery uses (texture / vertex colours / cut-out)
        const seen = {}, srcs = [];
        Object.values(this.propInst || {}).forEach((inst) => { if (inst && inst.material) srcs.push(inst.material); });
        (this.worldProps || []).slice(0, 40).forEach((o) => o && o.traverse && o.traverse((c) => { if (c.isMesh && c.material) srcs.push(c.material); }));
        // plus the variants a cut can need wherever the hero stands (textured, vertex-coloured, cut-out leaves)
        srcs.push({ map: S.magicTex }, { map: S.magicTex, alphaTest: 0.5 }, {}, { vertexColors: true });
        srcs.forEach((src) => {
          const sm = this.makeSliceMat(src, 1, 0xff4e22, 0x5a3b2a, null), k = sm.mat.customProgramCacheKey();
          if (seen[k]) { sm.mat.dispose(); return; }
          seen[k] = true; add(sm.mat);
        });
        grp.position.copy(cam.position);
        // compiled two at a time over the next frames: one compile of all of them was a 0.1 s freeze on a
        // desktop (0.5 s+ on phones), and it lands in the opening fight
        const all = grp.children.slice();
        all.forEach((c) => grp.remove(c));
        all.push(...this.ultWarmSet());
        this._superWarmQ = { all, grp, i: 0 };
      } catch (e) { /* compiles on first cast instead */ }
      this._superKeep = made;      // never disposed: they hold the compiled shaders in three's cache
    },

    superWarmStep() {
      const Q = this._superWarmQ, r = this.renderer, cam = this.camera;
      if (!Q || !r || !cam) { this._superWarmQ = null; return; }
      try {
        const n = Math.min(Q.all.length, Q.i + 2);
        for (let j = Q.i; j < n; j++) Q.grp.add(Q.all[j]);
        Q.i = n;
        Q.grp.position.copy(cam.position);
        if (this._cvPending || (this.inCove && this.inCove())) {
          // Compile the two spell meshes with the active lights, without walking hidden Ashenvale.
          const stage = Q.stage || (Q.stage = new THREE.Scene());
          stage.fog = this.scene.fog;
          stage.environment = this.scene.environment;
          stage.children.length = 0;
          this.scene.traverseVisible(o => { if (o.isLight) stage.children.push(o); });
          stage.children.push(Q.grp);
          const tm = r.toneMapping;
          r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
          try { r.compile(stage, cam); } finally { r.toneMapping = tm; }
        } else {
          if (!Q.grp.parent) this.scene.add(Q.grp);
          r.compile(this.scene, cam);
        }
        while (Q.grp.children.length) Q.grp.remove(Q.grp.children[0]);
      } catch (e) { Q.i = Q.all.length; }
      if (Q.i >= Q.all.length) { this.scene.remove(Q.grp); this._superWarmQ = null; }
    },

    superGroundY(x, z) {
      return this.terrainVisualHeight ? this.terrainVisualHeight(x, z) : 0;
    },

    initSuperSpells() {
      if (this._super) return;
      const lite = this.isSuperLite();
      const maxDebris = lite ? 64 : 180;
      const maxRunes = lite ? 24 : 48;
      const maxStreams = lite ? 80 : 200;

      const magicTex = buildMagicCircleTex();
      const runeTex = buildRuneCardTex();

      // Shared 1-draw-call SHARP ANGULAR SHARD pool (wood splinters, roof tiles, stone chunks)
      const debGeo = buildShardGeometry(lite ? 1 : 2);
      const debMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
      debMat.userData.noTerrain = true;
      debMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDeb;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeb = position * 9. + instanceMatrix[0].xyz * 3.;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vDeb;
          float dh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float dn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
            return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
          .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dk = dn(vDeb * .6) * .6 + dn(vDeb * 2.2) * .4;\nfloat crack = 1. - smoothstep(.0, .07, abs(dn(vDeb * .42 + 7.) - .5));\ndiffuseColor.rgb *= (.42 + .95 * dk) * (1. - .55 * crack);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * 1.5, smoothstep(.55, .8, dk) * .5);');
      };
      debMat.customProgramCacheKey = () => 'ult-debris';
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

      // Shared 1-draw-call spaghettified Black Hole infall & Tornado wind-streak pool
      const streamGeo = buildStreamGeo();
      const streamMat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.92,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      });
      streamMat.userData.noTerrain = true;
      const streamInst = new THREE.InstancedMesh(streamGeo, streamMat, maxStreams);
      for (let i = 0; i < maxStreams; i++) streamInst.setColorAt(i, new THREE.Color(1, 1, 1));
      streamInst.count = 0;
      streamInst.frustumCulled = false;
      streamInst.castShadow = false;
      streamInst.receiveShadow = false;
      streamInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(streamInst);

      const discGeo = new THREE.PlaneGeometry(2, 2);
      discGeo.rotateX(-Math.PI / 2);
      const furrowGeo = buildFurrowGeometry();
      const craterGeo = new THREE.PlaneGeometry(1, 1, 12, 12);
      craterGeo.rotateX(-Math.PI / 2);
      const puffGeo = new THREE.IcosahedronGeometry(1.0, 3);
      const dustGeo = new THREE.IcosahedronGeometry(1.0, 1);
      const bhSphereGeo = new THREE.SphereGeometry(1.0, lite ? 16 : 24, lite ? 12 : 18);
      const domeGeo = new THREE.SphereGeometry(1.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const wellGeo = new THREE.PlaneGeometry(28, 28, lite ? 18 : 28, lite ? 18 : 28);
      wellGeo.rotateX(-Math.PI / 2);
      const vortexGeo = new THREE.CylinderGeometry(5.4 + .56 * 15.8, 5.4, 15.8, 20, 1).translate(0, 7.9, 0);   // must match the cone in VORTEX_FRAG
      const crescentGeo = buildCrescentWaveGeo();
      const streakGeo = new THREE.PlaneGeometry(0.16, 12.0);

      this._super = {
        magicTex, runeTex,
        debInst, debItems: [], maxDebris,
        runeInst, runeItems: [], maxRunes,
        streamInst, streamItems: [], maxStreams,
        discGeo, furrowGeo, craterGeo, puffGeo, dustGeo, bhSphereGeo, domeGeo, wellGeo, vortexGeo,
        crescentGeo, streakGeo,
        ultMeshes: {}, ultAuraGeo: new THREE.CylinderGeometry(1.8, 5.8, 17.5, 10, 1, true).translate(0, 8.8, 0),
        skyCircles: [], gouges: [], puffs: [], dusts: [], blackHoles: [], tornadoes: [],
        hammers: [], shockDomes: [], bolts: [], cleaves: [], flashPlanes: [], slicedItems: [], timelines: [], slashTimers: []
      };
      this.loadUltVfxPack();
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
      this._superQuake = { amp: 0, dur: 0, age: 0, freq: 48, roll: 0.045, verticalBias: 1.0 };
      this._superFovDelta = 0;
      this._superFovTarget = 0;
      this._superFovPunch = 0;
    },

    loadUltVfxPack() {
      const S = this._super;
      if (!S || S.ultMeshesLoading || !window.THREE || !THREE.GLTFLoader) return;
      S.ultMeshesLoading = true;
      try {
        new THREE.GLTFLoader().load('assets/models/vfx/ult_vfx.glb?v=1', (gltf) => {
          if (!gltf || !gltf.scene) return;
          const names = [
            'Ult_Vanguard_Hammer', 'Ult_Berserker_Cleave',
            'Ult_Arcanist_CageOuter', 'Ult_Arcanist_CageInner', 'Ult_Arcanist_Crystals',
            'Ult_Ranger_Blades'
          ];
          names.forEach((n) => {
            const obj = gltf.scene.getObjectByName(n);
            if (!obj) return;
            obj.traverse((ch) => {
              if (ch.isMesh) {
                ch.castShadow = false;
                ch.receiveShadow = false;
                ch.frustumCulled = false;
              }
            });
            S.ultMeshes[n] = obj;
          });
          // Compile these surfaces ahead of the first cast, two per frame like the other spells.
          if (this._superWarm) {
            const all = this.ultWarmSet();
            if (this._superWarmQ) this._superWarmQ.all.push(...all); else this._superWarmQ = { all, grp: new THREE.Group(), i: 0 };
          }
        }, undefined, () => { /* graceful fallback to procedural Ult geometries */ });
      } catch (e) { /* GLTFLoader optional */ }
    },

    // One of each modelled piece. Their materials stay referenced so three.js keeps the programs.
    ultWarmSet() {
      if (this._ultKeep) return [];
      const all = [], keep = [];
      Object.keys(this._super.ultMeshes).forEach((n) => { const c = this.cloneUltMesh(n); if (c) { all.push(c.group); keep.push(...c.mats); } });
      if (all.length) this._ultKeep = keep;
      return all;
    },

    // The Cove lights its scene with a reflection map and the mainland does not. That changes the
    // program, and a material holds only one, so ashore a second set is linked in the background
    // and compiled once the driver has finished. Otherwise the first ultimate stalls a third of a second.
    ultAshoreStep() {
      const r = this.renderer, cam = this.camera;
      if (this._ultAshore === 'done' || !r || !cam || !this._ultKeep || this._cvPending) return;
      if (this.scene.environment || (this.inCove && this.inCove())) return;
      let W = this._ultAshore;
      const lights = () => { const l = []; this.scene.traverseVisible((o) => { if (o.isLight) l.push(o); }); return l; };
      const tm = r.toneMapping;
      r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      try {
        if (!W) {
          W = this._ultAshore = { t: performance.now(), held: new Map(), stage: new THREE.Scene(), objs: [], mats: [] };
          const seen = new Set();
          Object.keys(this._super.ultMeshes).forEach((n) => {
            const c = this.cloneUltMesh(n);
            if (c) c.group.traverse((o) => {
              const m = o.isMesh && [].concat(o.material)[0], k = m && m.customProgramCacheKey();
              if (!m || seen.has(k)) return;
              seen.add(k);
              const p = new THREE.Mesh(o.geometry, m); p.frustumCulled = false;
              W.objs.push(p); W.mats.push(m);
            });
          });
          W.stage.fog = this.scene.fog;
          W.stage.children = lights();
          if (r.prelink) r.prelink(W.stage, cam, W.objs, W.held);
        } else if (performance.now() - W.t > 1500) {
          W.stage.children = lights().concat(W.objs);
          r.compile(W.stage, cam);
          W.held.forEach((release) => release());
          this._ultKeepAshore = W.mats;
          this._ultAshore = 'done';
        }
      } catch (e) { this._ultAshore = 'done'; }
      finally { r.toneMapping = tm; }
    },

    cloneUltMesh(name, alphaScale = 1.0) {
      const S = this._super;
      const src = S && S.ultMeshes && S.ultMeshes[name];
      if (!src) return null;
      const group = src.clone(true);
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      group.scale.set(1, 1, 1);
      const mats = [];
      group.traverse((ch) => {
        if (!ch.isMesh) return;
        ch.castShadow = false;
        ch.receiveShadow = false;
        ch.frustumCulled = false;
        const list = Array.isArray(ch.material) ? ch.material : [ch.material];
        const cloned = list.map((m) => {
          if (!m) return m;
          const cm = m.clone();
          cm.userData = Object.assign({}, m.userData, { noTerrain: true });
          // Preserve the edge glow, with a darker glassy core for the blade.
          if (cm.name==='BK_ObsidianBlade' && cm.emissive) {
            cm.color.setHex(0x261c21);
            cm.emissiveIntensity=.095;
            cm.roughness=.43;
            cm.metalness=.32;
          } else if (cm.name==='BK_MagmaEdge' && cm.emissive) {
            cm.emissive.setHex(0xff4810);
            cm.emissiveIntensity=1.45;
          }
          dressUltMat(cm, alphaScale);
          cm.fog = false;
          cm.transparent = cm.transparent || alphaScale < 0.99;
          cm.opacity = alphaScale;
          mats.push(cm);
          return cm;
        });
        ch.material = Array.isArray(ch.material) ? cloned : cloned[0];
      });
      return { group, mats };
    },

    triggerSuperQuake(amp, dur, opts = {}) {
      const q = this._superQuake;
      if (!q) return;
      const curRem = q.dur > 0 ? q.amp * Math.max(0, 1 - q.age / q.dur) : 0;
      if (amp >= curRem || dur > q.dur - q.age) {
        q.amp = Math.max(amp, curRem);
        q.dur = Math.max(0.05, dur);
        q.age = 0;
        q.freq = opts.freq || 48;
        q.roll = opts.roll !== undefined ? opts.roll : 0.045;
        q.verticalBias = opts.verticalBias !== undefined ? opts.verticalBias : 1.0;
      }
      this.screenShake = Math.max(this.screenShake || 0, 0.35);
    },

    applyCameraShake(dt) {
      if (orig.applyCameraShake) orig.applyCameraShake.call(this, dt);
      const q = this._superQuake;
      if (!q || q.dur <= 0 || q.age >= q.dur || !this.camera) return;
      q.age += dt;
      if (q.age >= q.dur) {
        q.amp = 0; q.dur = 0; q.age = 0;
        if ((this.screenShake || 0) <= 0.08) this.screenShake = 0;
        return;
      }
      const env = Math.pow(Math.max(0, 1 - q.age / q.dur), 1.45);
      const t = (this._shakeT || q.age * 32) * (q.freq / 32);
      const nx = Math.sin(t * 1.13 + 0.4) * 0.6 + Math.sin(t * 2.71 + 1.9) * 0.4;
      const ny = Math.sin(t * 1.37 + 2.3) * 0.6 + Math.cos(t * 2.93 + 0.7) * 0.4;
      const nz = Math.sin(t * 0.91 + 3.5) * 0.65 + Math.cos(t * 1.97) * 0.35;
      const cam = this.camera;
      _v.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(nx * q.amp * env * 0.42);
      _v2.set(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(ny * q.amp * env * 0.38 * (q.verticalBias || 1.0));
      cam.position.add(_v).add(_v2);
      cam.rotateZ(nz * q.roll * env);
      this.screenShake = Math.max(this.screenShake || 0, 0.05);
    },

    cameraRig(dt, heroModalOpen) {
      if (orig.cameraRig) orig.cameraRig.call(this, dt, heroModalOpen);
      const cam = this.camera;
      if (!cam) return;
      const base = this._baseFov || cam.fov || 52;
      if (!this._baseFov) this._baseFov = base;
      this._superFovPunch = (this._superFovPunch || 0) * Math.exp(-dt * 6.5);
      if (Math.abs(this._superFovPunch) < 0.02) this._superFovPunch = 0;
      const S = this._super;
      if (!S || (!S.blackHoles.length && !S.tornadoes.length)) this._superFovTarget = 0;
      const goal = (this._superFovTarget || 0) + (this._superFovPunch || 0);
      this._superFovDelta = (this._superFovDelta || 0) + (goal - (this._superFovDelta || 0)) * Math.min(1, dt * 7.5);
      if (Math.abs(this._superFovDelta) < 0.02 && goal === 0) this._superFovDelta = 0;
      const desiredFov = Math.max(38, Math.min(76, base + (this._sprinting && !heroModalOpen ? 5.5 : 0) + this._superFovDelta));
      if (Math.abs(cam.fov - desiredFov) > 0.02) {
        cam.fov = desiredFov;
        cam.updateProjectionMatrix();
      }
    },

    // An ultimate lands on the enemies it is aimed at. With nobody near it lands at full reach.
    ultSpot(ent, fwd, reach) {
      let x = 0, z = 0, w = 0;
      for (const m of this.monsters || []) {
        if (m.dead) continue;
        const dx = m.pos.x - ent.pos.x, dz = m.pos.z - ent.pos.z, d = Math.hypot(dx, dz);
        if (d > reach + 4 || (d > 3 && dx * fwd.x + dz * fwd.z < 0)) continue;
        const k = 1 / (2 + d); x += dx * k; z += dz * k; w += k;
      }
      const at = ent.pos.clone();
      if (!w) return at.addScaledVector(fwd, reach);
      x /= w; z /= w;
      // Never on top of the hero
      const d = Math.hypot(x, z);
      if (d < 4.5) { const s = d > 0.5 ? 4.5 / d : 0; if (s) { x *= s; z *= s; } else { x = fwd.x * 4.5; z = fwd.z * 4.5; } }
      at.x += x; at.z += z;
      return at;
    },

    // Temporary smooth low-angle anime camera framing (returns cleanly after hold)
    triggerSuperCamera(pitch, zoom, holdSec) {
      if (LAB || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      // Preserve the spell silhouette on a narrower viewport.
      zoom += Math.min(2.4, Math.max(0, (1.6 - (this.camera?.aspect || 1.78)) * 4));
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
      if (ULT.dome && CR_PBR.tier(this)) {
        // embers of the spell drift up instead of floating signs
        this.vfxSparks?.(new THREE.Vector3(x, heightMin + .3, z), count, { dir: _up, cone: .8, cols: [colHex], speed: [1.5, 6], life: [1, 2.2], grav: -1.2, drag: .8, width: .03, jitter: radius * 1.3 });
        this.vfxMatter?.({ x, y: heightMin + .3, z }, Math.round(count * .35), { kind: 'arcane', hue: colHex, ring: radius * .75, rise: 1.4, speed: [1, 3], size: [.4, 1.4], life: [.8, 1.6], heat: .6, alpha: .4, jitter: radius * .5 });
        return;
      }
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
        const dx = Math.cos(a), dz = Math.sin(a);
        const rim = opts.rim ? opts.rim*(.78+.34*Math.random()) : 0;
        const px = x+dx*rim, pz = z+dz*rim;
        S.debItems.push({
          x: px + (Math.random() - 0.5) * (opts.spread || 1.1),
          y: (rim ? this.superGroundY(px,pz) : gy) + (opts.startY || 0.7) + Math.random() * (opts.spreadY || 1.0),
          z: pz + (Math.random() - 0.5) * (opts.spread || 1.1),
          vx: dx * spd,
          vy: (opts.up || 6.5) * (0.45 + 0.85 * Math.random()),
          vz: dz * spd,
          rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
          vrx: (Math.random() - 0.5) * 10, vry: (Math.random() - 0.5) * 10, vrz: (Math.random() - 0.5) * 10,
          s: (opts.scale || 1.0) * (0.36 + 1.75 * Math.pow(Math.random(), 2.4)),
          sx: 0.72 + Math.random() * 0.6, sy: 0.55 + Math.random() * 0.6, sz: 0.8 + Math.random() * 0.7,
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
      if (window.CR_VFXKIT && CR_VFXKIT.on && CR_PBR.tier(this)) { this.vfxDust({ x, z }, Math.max(.6, scale * .95), { force: count / 4, chips: count * 2 }); return; }
      const cap = this.isSuperLite() ? 10 : 22;
      const gy = this.superGroundY(x, z);
      for (let i = 0; i < count; i++) {
        if (S.dusts.length >= cap) {
          const old = S.dusts.shift();
          if (old.mesh.parent) old.mesh.parent.remove(old.mesh);
          old.mat.dispose();
        }
        const mat = new THREE.ShaderMaterial({
          uniforms: { uAge: { value: 0 }, uSeed: { value: Math.random() * 20 }, uAlpha: { value: 1.0 }, uLit: { value: 1 - .58 * (this.skyUniforms?.uNight?.value || 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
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
      const calm = ULT.dome && !opts.isBoss;            // the sky keeps one seal, faint, and the ground keeps the other
      const alphaScale = (opts.alphaScale || (opts.isBoss ? 0.78 : 1.0)) * (calm ? .45 : 1);
      const gy = this.superGroundY(pos.x, pos.z);
      const hScale = opts.heightScale || 1.0;

      for (let i = 0; i < layers; i++) {
        if (calm && i && i < layers - 1) continue;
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

    spawnShockDome(pos, maxR, dur, colA, colB, alphaScale) {
      const S = this._super;
      if (!S || !pos) return;
      const gy = this.superGroundY(pos.x, pos.z);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uAge: { value: 0 }, uAlpha: { value: alphaScale || 1.0 },
          uColA: { value: new THREE.Color(colA || 0xffaa20) },
          uColB: { value: new THREE.Color(colB || 0xfffbe0) }
        },
        vertexShader: SIMPLE_VERT, fragmentShader: SHOCK_DOME_FRAG,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(S.domeGeo, mat);
      mesh.position.set(pos.x, gy + 0.05, pos.z);
      mesh.scale.setScalar(0.5);
      mesh.renderOrder = 18;
      this.scene.add(mesh);
      S.shockDomes.push({ mesh, mat, maxR, age: 0, dur: dur || 0.55 });
    },

    // Keep the shared (pos, colour, seconds, radius, height) effect intact.
    spawnSuperPillar(pos, height, rTop, rBot, dur, colA, colB, alphaScale) {
      const S = this._super;
      if (!S || !pos) return;
      const gy = this.superGroundY(pos.x, pos.z);
      const geo = new THREE.CylinderGeometry(rTop || 5.2, rBot || 2.4, height || 36.0, 20, 1, true);
      geo.translate(0, (height || 36.0) * 0.5, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uAlpha: { value: 0 },
          uColA: { value: new THREE.Color(colA || 0xffb824) },
          uColB: { value: new THREE.Color(colB || 0xfffce0) }
        },
        vertexShader: SIMPLE_VERT, fragmentShader: PILLAR_FRAG,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, gy + 0.05, pos.z);
      mesh.renderOrder = 17;
      this.scene.add(mesh);
      S.flashPlanes.push({
        mesh, geo, mat, age: 0, dur: dur || 1.15, baseOp: alphaScale || 1.0, isPillar: true
      });
    },

    spawnStormLightning(cx, cz, topY, botY, colHex) {
      const S = this._super;
      if (!S) return;
      const a1 = Math.random() * Math.PI * 2;
      const a2 = Math.random() * Math.PI * 2;
      const rTop = 3.0 + Math.random() * 5.0;
      const rBot = 1.0 + Math.random() * 4.5;
      const top = new THREE.Vector3(cx + Math.cos(a1) * rTop, topY, cz + Math.sin(a1) * rTop);
      const bot = new THREE.Vector3(cx + Math.cos(a2) * rBot, botY, cz + Math.sin(a2) * rBot);
      if (ULT.dome && this._arcs?.length && CR_PBR.tier(this)) {
        // a forked bolt: leader in three broken lengths, with side branches, then its after-image
        const ground = this.superGroundY(cx, cz); let from = top.clone().setY(topY - ground);
        for (let i = 1; i <= 3; i++) {
          const to = i === 3 ? bot.clone().setY(botY - ground) : top.clone().lerp(bot, i / 3 + (Math.random() - .5) * .12).setY((topY + (botY - topY) * i / 3) - ground);
          if (i < 3) { to.x += (Math.random() - .5) * 2.6; to.z += (Math.random() - .5) * 2.6; }
          this.spawnLightningArc(from, to, colHex || 0xb4f8ff, { width: .26 - .03 * i, dur: .22, ay: 0, by: 0 }); from = to.clone();
        }
        this.vfxLight?.(bot, 22, colHex || 0x7ceeff, 2.5, .18);
        this.vfxDust?.(bot, 1.6, { force: 1, chips: 12 });
        return;
      }
      const geo = buildLightningBoltGeo(top, bot);
      const mat = new THREE.MeshBasicMaterial({
        color: colHex || 0xb4f8ff, transparent: true, opacity: 0.98,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 19;
      this.scene.add(mesh);
      S.bolts.push({ mesh, geo, mat, age: 0, dur: 0.14 });
      if (this.vfxLight) this.vfxLight(bot, 22, colHex || 0x7ceeff, 2.5, 0.18);
    },

    spawnStreamParticles(cx, cy, cz, count, opts = {}) {
      const S = this._super;
      if (!S) return;
      const cols = Array.isArray(opts.cols) ? opts.cols : [0xc866ff, 0x62eeff, 0xffffff];
      const rMin = opts.rMin || 10.0, rMax = opts.rMax || 22.0;
      for (let i = 0; i < count; i++) {
        if (S.streamItems.length >= S.maxStreams) S.streamItems.shift();
        const a = Math.random() * Math.PI * 2;
        const rr = rMin + Math.random() * (rMax - rMin);
        const yOff = opts.mode === 2 ? (0.4 + Math.random() * 11.5) : ((Math.random() - 0.35) * 9.5);
        const px = cx + Math.cos(a) * rr, py = Math.max(this.superGroundY(cx, cz) + 0.4, cy + yOff), pz = cz + Math.sin(a) * rr;
        const tanX = -Math.sin(a), tanZ = Math.cos(a);
        const spd = opts.tanSpeed || 12.0;
        const colHex = cols[i % cols.length];
        _c.setHex(colHex);
        S.streamItems.push({
          x: px, y: py, z: pz,
          vx: tanX * spd * (0.7 + Math.random() * 0.6),
          vy: opts.upSpeed || (Math.random() - 0.5) * 2.0,
          vz: tanZ * spd * (0.7 + Math.random() * 0.6),
          s: (opts.scale || 1.0) * (0.7 + Math.random() * 0.7) * (ULT.dome ? .6 : 1),
          r: _c.r, g: _c.g, b: _c.b,
          age: 0, life: opts.life || 1.6,
          vortex: opts.vortex || null,
          mode: opts.mode || 1,
          rMax
        });
      }
    },

    spawnGroundGouge(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({}, TU, {
          uLift: { value: opts.radial ? 0.09 : 0.03 },
          uAlpha: { value: 1.0 },
          uHeat: { value: 1.0 },
          uMode: { value: opts.radial ? (opts.surface || 1) : 0 },
          uReach: { value: 0 },
          uEarth: { value: this.inCove?.() ? new THREE.Vector4(.50, .415, .315, .9) : new THREE.Vector4(0, 0, 0, 0) },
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
      // Bound transparent coverage during co-op and repeated tornado casts.
      const cap = this.isSuperLite() ? 4 : 9;
      while (S.gouges.length >= cap) {
        const old = S.gouges.shift();
        if (old.mesh.parent) old.mesh.parent.remove(old.mesh);
        old.mat.dispose();
      }
      S.gouges.push({ mesh, mat, age: 0, dur: opts.dur || 10, isFurrow: !opts.radial,
        clear: !this.inCove?.(), pull: !!opts.pull, yaw: opts.yaw || 0, w, len });
    },

    spawnCelExplosion(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const lite = this.isSuperLite();
      const radius = opts.radius || 8.5;
      const hollow = opts.hollowCenter || 0;
      const puffMult = .92*(opts.puffScaleMult || 1.0);
      const alphaScale = opts.alphaScale || 1.0;
      if (this.realExplosion && CR_PBR.tier(this)) {
        this.realExplosion(pos, opts);
        if (opts.debrisCount !== 0) this.spawnDebrisBurst(pos.x, pos.z, opts.debrisCount || (lite ? 24 : 56), opts.debrisSpeed || 18.5, 0x5c3e2e, {
          spread: radius*.23, rim:radius*.31, startY:.28, spreadY:.84, up:(opts.debrisUp || 17)*.71, scale:.73, life:2.25
        });
        return;
      }
      const gy = this.superGroundY(pos.x, pos.z);
      const coreCol = new THREE.Color(opts.coreCol || 0xfff8c4);
      const midCol = new THREE.Color(opts.midCol || 0xeb3a08);
      const darkCol = new THREE.Color(opts.darkCol || 0x5e1106);
      const rimCol = new THREE.Color(opts.rimCol || opts.shockCol1 || 0xff9424);

      // Structured 3-Part Volcanic Mushroom / Dome Composition:
      // Ring 0: Ground blast collar; Ring 1: Rising core stem (skipped when hollowCenter > 0); Ring 2: Crown
      const nCollar = lite ? 4 : 7;
      const nStem = hollow > 0 ? 0 : (lite ? 2 : 3);
      const nCrown = lite ? 3 : 6;
      const total = nCollar + nStem + nCrown;
      // One draw per explosion. The collar, stem and crown share a palette.
      const geo = new THREE.InstancedBufferGeometry().copy(S.puffGeo);
      const xf = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(THREE.DynamicDrawUsage);
      const state = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('puffTransform', xf);
      geo.setAttribute('puffState', state);
      geo.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uCoreCol: { value: coreCol }, uMidCol: { value: midCol },
          uDarkCol: { value: darkCol }, uRimCol: { value: rimCol }
        },
        vertexShader: CEL_PUFF_VERT, fragmentShader: CEL_PUFF_FRAG,
        transparent: true, depthWrite: false, side: THREE.FrontSide
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 10;
      this.scene.add(mesh);
      const items = [];
      S.puffs.push({ mesh, mat, items, xf, state, alphaScale });
      for (let i = 0; i < total; i++) {
        let rx, ry, rz, vx, vy, vz, maxS, delay, dur;
        if (i < nCollar) {
          const a = (i / nCollar) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const dist = hollow + radius * (0.24 + Math.random() * 0.22);
          rx = Math.cos(a) * dist; rz = Math.sin(a) * dist;
          ry = 0.6 + Math.random() * 1.2;
          vx = Math.cos(a) * (3.0 + Math.random() * 2.2);
          vz = Math.sin(a) * (3.0 + Math.random() * 2.2);
          vy = 1.6 + Math.random() * 2.0;
          maxS = radius * (0.24 + Math.random() * 0.10) * puffMult;
          delay = 0.02 + Math.random() * 0.04;
          dur = 1.25 + Math.random() * 0.32;
        } else if (i < nCollar + nStem) {
          const k = i - nCollar;
          const a = Math.random() * Math.PI * 2;
          rx = Math.cos(a) * 0.9; rz = Math.sin(a) * 0.9;
          ry = 1.6 + k * 2.0;
          vx = Math.cos(a) * 0.8; vz = Math.sin(a) * 0.8;
          vy = 4.6 + Math.random() * 2.2;
          maxS = radius * (0.28 + k * 0.04) * puffMult;
          delay = 0;
          dur = 1.30;
        } else {
          const k = i - nCollar - nStem;
          const a = (k / nCrown) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const dist = hollow * 0.95 + radius * (0.20 + Math.random() * 0.30);
          rx = Math.cos(a) * dist; rz = Math.sin(a) * dist;
          ry = 3.8 + Math.random() * 2.2;
          vx = Math.cos(a) * (2.2 + Math.random() * 2.0);
          vz = Math.sin(a) * (2.2 + Math.random() * 2.0);
          vy = 4.0 + Math.random() * 3.0;
          maxS = radius * (0.24 + Math.random() * 0.10) * puffMult;
          delay = 0.04 + (k % 3) * 0.03;
          dur = 1.35 + Math.random() * 0.38;
        }

        items.push({ x: pos.x + rx, y: gy + ry, z: pos.z + rz, vx, vy, vz,
          maxScale: maxS, age: -delay * 0.5, dur, seed: Math.random() * 30 });
      }

      if (this.vfxFlash && opts.withFlash !== false) {
        this.vfxFlash(_v.set(pos.x, 2.4, pos.z), radius * 1.5, coreCol.getHex(), 0xffffff, 0.34);
      }
      if (this.vfxSparks && opts.withSparks !== false) {
        this.vfxSparks(_v.set(pos.x, 1.8, pos.z), opts.sparkCount || (lite ? 38 : 88), {
          cols: [coreCol.getHex(), rimCol.getHex(), 0xffffff],
          speed: [11, 28], life: [0.38, 1.05], grav: 10, width: 0.068
        });
      }
      if (this.vfxShock) {
        const s1 = opts.shockCol1 || 0xff6218;
        const s2 = opts.shockCol2 || 0xfff5c0;
        this.vfxShock(_v.set(pos.x, 0, pos.z), radius * 2.35, 5.0, s1, s2, { r0: 1.2, dur: 0.78 });
        this.vfxShock(_v.set(pos.x, 4.5, pos.z), radius * 1.65, 3.8, s2, 0xffffff, { r0: 0.9, dur: 0.62 });
        if (!lite) this.vfxShock(_v.set(pos.x, 1.8, pos.z), radius * 1.95, 2.8, rimCol.getHex(), 0xffffff, { r0: 0.6, dur: 0.54 });
      }
      if (this.vfxLight) this.vfxLight(pos, 32, opts.lightCol || 0xff6a20, 3.6, 1.15);
      if (opts.debrisCount !== 0) {
        this.spawnDebrisBurst(pos.x, pos.z, opts.debrisCount || (lite ? 24 : 56), opts.debrisSpeed || 18.5, 0x5c3e2e, {
          spread: radius*.23, rim:radius*.31, startY:.28, spreadY:.84, up:(opts.debrisUp || 17)*.71, scale:.73, life:2.25
        });
      }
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
        uBarky: { value: 0 },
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
            uniform float uBarky;
            varying vec3 vCutLocal;`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            float cutDist = dot(vCutLocal, uCutN) - uCutD;
            if (cutDist * uCutSign < 0.0) discard;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (uBarky > 0.5) {                     // a cut trunk keeps its bark: dark, furrowed, only near the stem
              float ang = atan(vCutLocal.z, vCutLocal.x), fur = 0.5 + 0.5 * sin(ang * 17.0 + 3.0 * sin(vCutLocal.y * 2.3) + 2.0 * sin(vCutLocal.y * 7.1 + ang * 4.0));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.095, 0.066) * mix(0.45, 1.3, fur), smoothstep(1.02, 1.2, diffuseColor.r / max(diffuseColor.g, 0.001)) * (1.0 - smoothstep(0.55, 0.85, length(vCutLocal.xz))));
            }
            float inside = gl_FrontFacing ? 0.0 : 0.80;
            #ifdef ALPHATEST
              inside *= mix(1.0, 1.0 - smoothstep(0.22, 0.34, length(vCutLocal.xz)), uBarky);   // the back of a leaf is a leaf, not cut wood
            #endif
            diffuseColor.rgb = mix(diffuseColor.rgb, uInteriorCol, inside);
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
      // Keep collision flags immediate. Rebuild a touched chunk only once
      // after every cut and rewind in this simulation step has been applied.
      if (this._super?.batching) this._super.changedChunks.set(pcx+','+pcz, entry);
      else if (this.refreshPropChunk) this.refreshPropChunk(pcx, pcz);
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
        pair.u.uBarky.value = WOOD_PROPS[name] && !/bush/.test(name) && window.CR_PBR && CR_PBR.on ? 1 : 0;
        if (T && kind === 'chunk') {
          _c.setHex(tintHex).multiplyScalar(tintScale);
          pair.mat.color.lerp(_c, pk.indexOf('env_') === 0 ? 0.35 : 0.9);
        }
      });

      const casts = inst.castShadow || !!(inst.treeBatches && inst.treeBatches.shade && inst.treeBatches.shade.castShadow);
      const botGroup = new THREE.Mesh(inst.geometry, bot.mat);
      botGroup.position.set(x, 0, z);
      botGroup.rotation.y = r;
      botGroup.scale.setScalar(s);
      botGroup.castShadow = casts;
      botGroup.receiveShadow = false;
      this.scene.add(botGroup);

      const topPivot = new THREE.Group();
      topPivot.position.set(x, cutY * s, z);
      topPivot.rotation.order = 'YXZ';
      topPivot.rotation.y = r;
      topPivot.scale.setScalar(s);
      const topMesh = new THREE.Mesh(inst.geometry, top.mat);
      topMesh.position.set(0, -cutY, 0);
      topMesh.castShadow = casts;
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
      // The beach is a separate map. Town structures and wilderness instances
      // cannot be sliced here, even during repeated vortex pulls.
      if (this.inCove && this.inCove()) return candidates;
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
      // the on-screen slash runs top-left -> bottom-right ("\"), so the cut does too: the plane is high on
      // the left and low on the right (normal leans right), the top half slides down that slope to the
      // right and topples clockwise over its low edge (a rotation about -fwd tips the top to the right)
      const worldCutNormal = new THREE.Vector3(screenRight.x * 0.56, 0.828, screenRight.z * 0.56).normalize();
      const worldSlideDir = new THREE.Vector3(screenRight.x * 0.83 + fwd.x * 0.14, -0.54, screenRight.z * 0.83 + fwd.z * 0.14).normalize();
      const fallAxis = fwd.clone().negate().normalize();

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
      const length = 38.0, halfWidth = 9.5;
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
      inkMesh.rotation.z = 0.58;           // leans like the screen slash (top-left -> bottom-right)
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

      const bkCleave = this.cloneUltMesh('Ult_Berserker_Cleave', alphaScale);
      if (bkCleave) {
        bkCleave.group.rotation.order = 'YXZ';
        bkCleave.group.rotation.y = yaw;
        bkCleave.group.rotation.z = 0.42;
        bkCleave.group.scale.setScalar(1.12);
        this.scene.add(bkCleave.group);
      }

      S.cleaves.push({
        inkMesh, inkMat, coreMesh, coreMat, streaks, bkCleave, yaw,
        origin: origin.clone(), fwd: fwd.clone(),
        age: -0.05, dur: 0.56, alphaScale
      });

      let cleaved = false;
      S.timelines.push({
        age: 0, dur: 0.25,
        tick: (t) => {
          if (!cleaved && t >= 0.08) {
            cleaved = true;
            if (local) this.superImpactCue('berserker', slashMid, 0xff6439);
            this.spawnGroundGouge(slashMid, { yaw, width: 4.8, length, color: seamHex, dur: 11.0 });
            const flashGeo = new THREE.PlaneGeometry(length, 9.0);
            const flashMat = new THREE.MeshBasicMaterial({
              color: opts.flashCol || 0xff9266, transparent: true, opacity: 0.12 * alphaScale,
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
            S.flashPlanes.push({ mesh: flashMesh, geo: flashGeo, mat: flashMat, age: 0, dur: 0.32, baseOp: 0.12 * alphaScale });

            const hitCount = this.cleaveAllEnvironmentInCorridor(origin, fwd, length, halfWidth, seamHex);
            // 2 staggered crisp crimson-magma anime explosion bursts erupting down the cleaved corridor
            [12.0, 24.0].forEach((dist, idx) => {
              const ex = origin.x + fwd.x * dist, ez = origin.z + fwd.z * dist;
              this.spawnCelExplosion(new THREE.Vector3(ex, 0, ez), {
                radius: 6.4 + idx * 1.0,
                puffScaleMult: 0.72,
                coreCol: 0xffe4b8, midCol: 0xff2e14, darkCol: 0x3b080a, rimCol: 0xff6a24,
                shockCol1: 0xff4e22, shockCol2: 0xffe4b8, lightCol: 0xff5a18,
                sparkCount: lite ? 24 : 50,
                debrisCount: idx === 1 ? (lite ? 14 : 28) : 0,
                alphaScale
              });
            });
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

    // Physical aftermath uses the existing shard pool and ground shader.
    impactGround(pos, radius, color, surface, duration = 4) {
      if (!pos || !this._super || this._ultraLow) return;
      const lite = this.isSuperLite();
      const sand = surface === 2;
      this.spawnDebrisBurst(pos.x,pos.z,lite ? 6 : (radius >= 5 ? 24 : 14),
        Math.min(7,radius*1.2),sand ? 0x996441 : 0x594128,
        {rim:radius*.55,spread:.5,startY:.12,spreadY:.34,up:sand ? 4.7 : 6.2,
          scale:sand ? .45 : .7,life:sand ? 1.25 : 1.9});
      if (!lite) this.spawnGroundGouge(pos,{radial:true,width:radius*2,length:radius*2,color,surface,dur:duration});
    },

    superImpactCue(cls, pos, tint) {
      if (this.audio && this.audio.playUltImpact) this.audio.playUltImpact(cls);
      if (!this.vfxShock) return;
      if (cls==='vanguard') {
        // Hammer rebounds in a second, lower gold ripple.
        this.vfxGroundRing?.(pos,1.4,14.5,tint,0xffefbd,.72);
      } else if (cls==='arcanist') {
        // Counter-rotating lens flares follow the implosion.
        if (this.vfxArc && !this.isSuperLite()) {
          const at = new THREE.Vector3(pos.x,2.4,pos.z);
          for (const sign of [-1,1]) this.vfxArc(at,sign*1.57,8.2,tint,0x91f6ff,
            {arc:3.45,tilt:sign*.24,dir:sign,dur:.74,r0:.82});
        }
      } else this.vfxShock(pos,7.5,.5,tint,0xfff9da,{r0:1.1,dur:.32});
    },

    triggerSuperSpell(ent, local, forceCls) {
      const S = this._super;
      if (!S || !ent || !ent.pos) return;
      const cls = forceCls || ent.classId || 'vanguard';
      const fwd = new THREE.Vector3(Math.sin(ent.yaw || 0), 0, Math.cos(ent.yaw || 0)).normalize();
      const alphaScale = local ? 1.0 : 0.55;
      const lite = this.isSuperLite();
      // Light the casting hand and ground before the distant impact.
      // The light and ring come from the existing fixed-size effect pools.
      if (local && !document.body.classList.contains('cr-noflash')) {
        const hue = cls === 'ranger' ? 0x47efaa : cls === 'arcanist' ? 0xa779ff :
          cls === 'berserker' ? 0xff5826 : 0xffc052;
        this.vfxLight?.(ent.pos, 5.2, hue, 1.2, .46, 1.35);
        this.vfxGroundRing?.(ent.pos, .28, 2.25, hue, 0xffefc6, .38);
      }
      if (this.audio && this.audio.playUltSfx && (local || !this.player || ent.pos.distanceToSquared(this.player.pos) < 3600)) {
        this.audio.playUltSfx(cls);
      }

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
        // ---- VANGUARD: SOVEREIGN JUDGEMENT (Golden Sky Seals + Colossal Paladin Warhammer + Epic Detonation) ----
        const center = this.ultSpot(ent, fwd, 13.5);
        const gy = this.superGroundY(center.x, center.z);
        if (local) this.triggerSuperCamera(0.22, 15.0, 2.7);

        this.spawnSkyMagicCircles(center, {
          colors: [0xffb830, 0xffe066, 0xfff3b0, 0xffd24c],
          heights: [1.1, 7.6, 14.5, 21.5],
          radii: [13.0, 11.5, 15.0, 18.0],
          accent: 0xfff2a8,
          layers: lite ? 3 : 4,
          radius: 13.0,
          heightScale: 1.2,
          dur: 2.9,
          runeCount: lite ? 28 : 52,
          alphaScale
        });
        if (local) this.setSuperSkyTint(0x6e5420, 0x1e1608, 0x4b3b18, 2.6);

        // Colossal ~25m BlenderKit Ornate Sovereign Warhammer descending head-first
        const bkHm = this.cloneUltMesh('Ult_Vanguard_Hammer', alphaScale);
        let hammer;
        if (bkHm) {
          hammer = new THREE.Group();
          bkHm.group.scale.setScalar(0.8);
          const auraMat = new THREE.MeshBasicMaterial({
            color: 0xffb830, transparent: true, opacity: 0.05 * alphaScale,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
          });
          auraMat.userData.noTerrain = true; softShaft(auraMat);
          const aura = new THREE.Mesh(S.ultAuraGeo, auraMat);
          aura.scale.setScalar(1.25);
          hammer.add(bkHm.group, aura);
          hammer.userData.mats = [...bkHm.mats, auraMat];
          hammer.userData.geos = [];
          hammer.userData.auraMat = auraMat;
        } else {
          hammer = buildPaladinHammerGroup(alphaScale);
          hammer.scale.setScalar(1.25);
        }
        hammer.position.set(center.x, gy + 29.0, center.z);
        hammer.rotation.y = (ent.yaw || 0) + Math.PI * 0.16;
        this.scene.add(hammer);
        S.hammers.push({
          group: hammer, x: center.x, z: center.z, startY: 29.0,
          age: 0, impactAt: 0.48, holdUntil: 2.55, dur: 3.05, alphaScale, hit: false
        });

        let impactDone = false;
        let aftershockDone = false;
        S.timelines.push({
          age: 0, dur: 0.90,
          tick: (t) => {
            if (!impactDone && t >= 0.48) {
              impactDone = true;
              if (local) {
                this.superImpactCue('vanguard', center, 0xffcf58);
                this.triggerImpact && this.triggerImpact(1.0, 0.085);
                this.triggerSuperQuake(1.65, 1.25, { freq: 52, roll: 0.055, verticalBias: 1.65 });
                this._superFovPunch = 9.5;
                const fl = ensureImpactFlashOverlay(vanguardFlash);
                fl.style.opacity = '0.2';
                S.slashTimers.push({ age: 0, dur: 0.24, el: fl, noScale: true });
                const glowOv = ensureCataclysmGlowOverlay();
                glowOv.style.opacity = '0.3';
                S.slashTimers.push({ age: 0, dur: 0.75, el: glowOv, noScale: true });
                this.damageEnemiesInRadius && this.damageEnemiesInRadius(center, 13.0, Math.round(this.getWeaponStats().dmg * 0.60), true, ent);
              }
              this.spawnSuperPillar(center, 48.0, 3.4, 1.8, 1.15, 0xffb824, 0xfffce0, alphaScale * 0.62);
              this.spawnShockDome(center, 24.0, 0.64, 0xffa020, 0xffe2a0, alphaScale * 0.4);
              this.spawnCelExplosion(center, {
                radius: 7.4, hollowCenter: 3.2, puffScaleMult: 0.64, alphaScale,
                coreCol: 0xfff7cc, midCol: 0xff5a10, darkCol: 0x3b0b04, rimCol: 0xffd24c,
                shockCol1: 0xffaa22, shockCol2: 0xfff5c0, lightCol: 0xffaa28,
                debrisCount: lite ? 32 : 72, debrisUp: 21.0, debrisSpeed: 22.0
              });
              if (this.vfxShock) {
                this.vfxShock(_v.set(center.x, 0, center.z), 28.0, 2.4, 0xffa820, 0xffe9b0, { r0: 1.8, dur: 0.85 });
              }
              if (this.vfxSparks) {
                this.vfxSparks(_v.set(center.x, 1.8, center.z), lite ? 34 : 70, {
                  cols: [0xffd24c, 0xff8c14, 0xffffff], speed: [10, 26], life: [0.35, 0.85], grav: 8, width: 0.065
                });
              }
              if (this.vfxLight) this.vfxLight(center, 40, 0xffaa28, 4.2, 1.35);
              this.spawnGroundGouge(center, { radial: true, width: 28, length: 28, color: 0xffb824, dur: 12.0 });
              this.blastEnvironmentInRadius(center, 18.0, 0xffc838);
              this.spawnDustBillow(center.x, center.z, lite ? 4 : 7, 2.8);
            }
            if (!aftershockDone && t >= 0.62) {
              aftershockDone = true;
              if (this.vfxShock) this.vfxShock(_v.set(center.x, 0, center.z), 34.0, 5.2, 0xff9418, 0xfff0b0, { r0: 3.4, dur: 0.92 });
            }
          }
        });
      } else if (cls === 'arcanist') {
        // ---- ARCANIST: SINGULARITY CATACLYSM (Spacetime Gravity Well + Infall Streams + Supernova Collapse) ----
        const center = this.ultSpot(ent, fwd, 11.0);
        const gy = this.superGroundY(center.x, center.z);
        if (local) this.triggerSuperCamera(0.24, 15.0, 3.6);

        this.spawnSkyMagicCircles(center, {
          colors: [0x9e3cff, 0xff44b8, 0x7fe3ff],
          heights: [1.5, 10.2, 18.0],
          radii: [13.5, 14.8, 17.5],
          accent: 0xe688ff,
          layers: lite ? 2 : 3,
          radius: 13.5,
          heightScale: 1.18,
          dur: 2.9,
          runeCount: lite ? 24 : 44,
          alphaScale
        });

        const group = new THREE.Group();
        group.position.set(center.x, gy + 4.4, center.z);

        const coreMat = new THREE.MeshBasicMaterial({ color: 0x020106, fog: false });
        coreMat.userData.noTerrain = true;
        const coreMesh = new THREE.Mesh(S.bhSphereGeo, coreMat);
        coreMesh.scale.setScalar(1.75);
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
        lensMesh.scale.setScalar(2.95);
        lensMesh.renderOrder = 16;

        const accMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: alphaScale } },
          vertexShader: SIMPLE_VERT, fragmentShader: BH_ACCRETION_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        accMat.userData.noTerrain = true;
        const accMesh = new THREE.Mesh(S.discGeo, accMat);
        accMesh.scale.setScalar(11.5);
        accMesh.rotation.set(0.28, 0, -0.22);
        accMesh.renderOrder = 16;

        const ringMat = new THREE.MeshBasicMaterial({
          map: S.magicTex, color: new THREE.Color(0xd588ff), transparent: true, opacity: 0.94 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        ringMat.userData.noTerrain = true;
        const ringMesh = new THREE.Mesh(S.discGeo, ringMat);
        ringMesh.scale.setScalar(10.5);
        ringMesh.rotation.set(0.28, 0, -0.22);
        ringMesh.renderOrder = 17;

        const warpMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: alphaScale } },
          vertexShader: SIMPLE_VERT, fragmentShader: WARP_SHELL_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false
        });
        warpMat.userData.noTerrain = true;
        const warpShellMesh = new THREE.Mesh(S.bhSphereGeo, warpMat);
        warpShellMesh.scale.setScalar(7.4);
        warpShellMesh.renderOrder = 14;

        // Twin relativistic polar plasma jets shooting from top & bottom of singularity
        const jetGeo = new THREE.CylinderGeometry(0.10, 0.58, 13.0, 10, 1, true);
        const jetMat = new THREE.MeshBasicMaterial({
          color: 0x80ecff, transparent: true, opacity: 0.36 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        jetMat.userData.noTerrain = true;
        const jetTop = new THREE.Mesh(jetGeo, jetMat);
        jetTop.position.set(0, 6.2, 0);
        jetTop.rotation.set(0.28, 0, -0.22);
        const jetBot = new THREE.Mesh(jetGeo, jetMat);
        jetBot.position.set(0, -6.2, 0);
        jetBot.rotation.set(Math.PI + 0.28, 0, -0.22);

        const cageOuter = this.cloneUltMesh('Ult_Arcanist_CageOuter', alphaScale);
        const cageInner = this.cloneUltMesh('Ult_Arcanist_CageInner', alphaScale);
        const crysOrbit = this.cloneUltMesh('Ult_Arcanist_Crystals', alphaScale);
        const extraMats = [];
        if (cageOuter) { cageOuter.group.scale.setScalar(1.18); group.add(cageOuter.group); extraMats.push(...cageOuter.mats); }
        if (cageInner) { cageInner.group.scale.setScalar(1.18); group.add(cageInner.group); extraMats.push(...cageInner.mats); }
        if (crysOrbit) { crysOrbit.group.scale.setScalar(0.72); group.add(crysOrbit.group); extraMats.push(...crysOrbit.mats); }

        group.add(coreMesh, lensMesh, accMesh, ringMesh, warpShellMesh, jetTop, jetBot);
        this.scene.add(group);

        // 3D Einstein spacetime gravity-well fabric depressed beneath singularity
        const wellMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uPull: { value: 0 } },
          vertexShader: SPACETIME_GRID_VERT, fragmentShader: SPACETIME_GRID_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        wellMat.userData.noTerrain = true;
        const wellMesh = new THREE.Mesh(S.wellGeo, wellMat);
        wellMesh.position.set(center.x, gy + 0.35, center.z);
        wellMesh.renderOrder = 12;
        this.scene.add(wellMesh);

        if (local) {
          this.setSuperSkyTint(0x28134d, 0x080318, 0x1b0e36, 3.8);
          this.triggerSuperQuake(0.32, 0.45, { freq: 34, roll: 0.015 });
        }
        const vortexRef = { x: center.x, y: gy + 4.4, z: center.z, mode: 1, active: true };
        this.spawnDebrisBurst(center.x, center.z, lite ? 22 : 48, 9.5, 0xa56eff, {
          spread: 11.5, up: 4.5, scale: 0.78, life: 3.1, vortex: vortexRef
        });
        this.spawnStreamParticles(center.x, gy + 4.4, center.z, lite ? 34 : 76, {
          rMin: 11.0, rMax: 22.0, tanSpeed: 13.0, cols: [0xc866ff, 0x62eeff, 0xffffff],
          scale: 1.05, life: 1.5, vortex: vortexRef, mode: 1
        });
        this.spawnFloatingRunes(center.x, center.z, 8.0, 1.5, 7.5, lite ? 18 : 34, 0xe8a8ff);

        S.blackHoles.push({
          group, coreMat, lensMat, accMat, accMesh, ringMesh, ringMat, warpShellMesh, warpMat,
          jetGeo, jetMat, jetTop, jetBot, wellMesh, wellMat, vortexRef,
          cageOuter: cageOuter && cageOuter.group, cageInner: cageInner && cageInner.group,
          crysOrbit: crysOrbit && crysOrbit.group, extraMats,
          cx: center.x, cy: 4.8, cz: center.z, center: center.clone(),
          radius: 32.0, age: 0, dur: 2.75, detonated: false, suckedProps: false,
          streamAcc: 0, nextPulse: 0.55, ent, local, alphaScale
        });
      } else if (cls === 'ranger') {
        // ---- RANGER: TEMPEST SOVEREIGN (Brooding Supercell + Violent F5 Multi-Vortex Tornado + Lightning) ----
        const center = this.ultSpot(ent, fwd, 10.5);
        if (local) this.triggerSuperCamera(0.22, 15.2, 4.0);
        this.spawnSkyMagicCircles(center, {
          colors: [0x38f2b8, 0x55e8ff, 0x22c8ff],
          heights: [1.2, 7.6, 14.5],
          radii: [12.5, 14.0, 16.5],
          accent: 0x99ffff,
          layers: lite ? 2 : 3,
          radius: 13.0,
          heightScale: 1.2,
          dur: 3.2,
          runeCount: lite ? 24 : 44,
          alphaScale
        });
        if (local) this.setSuperSkyTint(0x202b3a, 0x0b111b, 0x1a2433, 4.6);

        const cloudMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uFlash: { value: 0 } },
          vertexShader: SIMPLE_VERT, fragmentShader: CLOUD_FRAG,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        cloudMat.userData.noTerrain = true;
        const cloudMesh = new THREE.Mesh(S.discGeo, cloudMat);
        cloudMesh.scale.setScalar(48);
        cloudMesh.renderOrder = 15;
        this.scene.add(cloudMesh);

        const funMat = this.makeVortexMat();
        const funMesh = new THREE.Mesh(S.vortexGeo, funMat);
        funMesh.scale.set(0.9, 1.16, 0.9);
        funMesh.renderOrder = 14;
        this.scene.add(funMesh);

        const bladesObj = this.cloneUltMesh('Ult_Ranger_Blades', alphaScale);
        if (bladesObj) {
          bladesObj.group.scale.setScalar(1.15);
          this.scene.add(bladesObj.group);
        }

        const vortexRef = { x: center.x, y: 5.5, z: center.z, mode: 2, active: true };
        const gy0 = this.superGroundY(center.x, center.z);
        if (this.vfxFlash) this.vfxFlash(_v.set(center.x, 2.2, center.z), 14.0, 0x55e8ff, 0xffffff, 0.34);
        if (this.vfxShock) {
          this.vfxShock(_v.set(center.x, 0, center.z), 20.0, 3.6, 0x38f2b8, 0xc8ffff, { r0: 1.5, dur: 0.75 });
          this.vfxShock(_v.set(center.x, 4.0, center.z), 15.0, 2.8, 0x55e8ff, 0xffffff, { r0: 1.0, dur: 0.6 });
        }
        this.spawnDebrisBurst(center.x, center.z, lite ? 24 : 52, 12.0, 0x6a5440, {
          spread: 8.5, up: 9.0, scale: 0.65, life: 4.3, vortex: vortexRef
        });
        this.spawnStreamParticles(center.x, gy0 + 4.5, center.z, lite ? 28 : 60, {
          rMin: 2.2, rMax: 7.5, tanSpeed: 28.0, upSpeed: 6.5, cols: [0x38f2b8, 0x80f4ff, 0xffffff],
          scale: 0.95, life: 1.4, vortex: vortexRef, mode: 2
        });
        this.spawnFloatingRunes(center.x, center.z, 6.2, 1.5, 14.5, lite ? 18 : 34, 0x80ffe0);

        S.tornadoes.push({
          cloudMesh, cloudMat, funMesh, funMat, vortexRef,
          bladesGroup: bladesObj && bladesObj.group, bladesMats: (bladesObj && bladesObj.mats) || [],
          x: center.x, z: center.z, vx: fwd.x * 3.4, vz: fwd.z * 3.4,
          age: 0, dur: 4.5, nextTick: 0.55, nextBolt: 0.25, nextScar: 0.35, nextUproot: 0.55,
          uprootCount: 0, streamAcc: 0, debAcc: 0, flash: 0, ent, local, alphaScale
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
      const pending = S.changedChunks || (S.changedChunks=new Map());
      S.batching = true;
      try {
        this.tickSuperSpells(dt);
      } finally {
        S.batching = false;
        if (pending.size) {
          for (const {pcx,pcz} of pending.values()) this.refreshPropChunk?.(pcx,pcz,true);
          pending.clear();
          this.cullPropChunks?.();
        }
      }
    },

    tickSuperSpells(dt) {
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

      // Cut-plane flash sheets, charging conduits & divine light pillars
      for (let i = S.flashPlanes.length - 1; i >= 0; i--) {
        const fp = S.flashPlanes[i];
        fp.age += dt;
        const u = Math.min(1, fp.age / fp.dur);
        if (fp.isPillar) {
          const easeIn = Math.min(1, u / 0.14);
          const fadeOut = u > 0.35 ? Math.max(0, 1 - (u - 0.35) / 0.65) : 1;
          fp.mat.uniforms.uTime.value = nowT;
          fp.mat.uniforms.uAlpha.value = easeIn * fadeOut * fp.baseOp;
          const rSc = 0.65 + u * 0.65;
          fp.mesh.scale.set(rSc, 0.3 + 0.7 * easeIn, rSc);
        } else if (fp.isPulse) {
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

      // Expanding Fresnel Plasma Shockwave Domes
      for (let i = S.shockDomes.length - 1; i >= 0; i--) {
        const sd = S.shockDomes[i];
        sd.age += dt;
        const u = Math.min(1, sd.age / sd.dur);
        const sc = 0.5 + sd.maxR * (1 - Math.pow(1 - u, 2.4));
        sd.mesh.scale.set(sc, sc * 0.78, sc);
        sd.mat.uniforms.uAge.value = u;
        if (sd.age >= sd.dur) {
          if (sd.mesh.parent) sd.mesh.parent.remove(sd.mesh);
          sd.mat.dispose();
          S.shockDomes.splice(i, 1);
        }
      }

      // Jagged 3D Storm Lightning Bolts
      for (let i = S.bolts.length - 1; i >= 0; i--) {
        const b = S.bolts[i];
        b.age += dt;
        const u = Math.min(1, b.age / b.dur);
        b.mat.opacity = (1 - u) * 0.98;
        if (b.age >= b.dur) {
          if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
          b.geo.dispose(); b.mat.dispose();
          S.bolts.splice(i, 1);
        }
      }

      ULT_CLOCK.value = (ULT_CLOCK.value + dt) % 600;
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
        c.mat.opacity = Math.min(1, easeIn * 1.4) * fadeOut * 0.55 * c.alphaScale;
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
        const travel = 33.0 * (1 - Math.pow(1 - u, 2.0));
        const px = cl.origin.x + cl.fwd.x * (2.0 + travel);
        const pz = cl.origin.z + cl.fwd.z * (2.0 + travel);
        const py = this.superGroundY(px, pz) + 3.2;
        cl.inkMesh.position.set(px, py, pz);
        cl.coreMesh.position.set(px, py + 0.04, pz);
        const sc = 0.95 + u * 0.55;
        cl.inkMesh.scale.set(sc, sc * (1.0 - u * 0.2), 1);
        cl.coreMesh.scale.copy(cl.inkMesh.scale);
        const a = Math.sin(u * Math.PI) * cl.alphaScale;
        if (cl.bkCleave) {
          cl.bkCleave.group.position.set(px, py - 0.6, pz);
          cl.bkCleave.group.scale.setScalar(1.0 + u * 0.45);
          cl.bkCleave.mats.forEach(m => { m.transparent = true; m.opacity = Math.min(1, a * 1.15); });
        }
        cl.inkMat.uniforms.uTime.value = nowT;
        cl.inkMat.uniforms.uAlpha.value = Math.min(1, a * 1.25);
        cl.coreMat.uniforms.uAlpha.value = Math.min(1, a * 1.35);
        for (let k = 0; k < cl.streaks.length; k++) cl.streaks[k].opacity = a * 0.85;
        if (cl.age >= cl.dur) {
          if (cl.inkMesh.parent) cl.inkMesh.parent.remove(cl.inkMesh);
          if (cl.coreMesh.parent) cl.coreMesh.parent.remove(cl.coreMesh);
          if (cl.bkCleave) {
            if (cl.bkCleave.group.parent) cl.bkCleave.group.parent.remove(cl.bkCleave.group);
            cl.bkCleave.mats.forEach(m => m.dispose());
          }
          cl.inkMat.dispose(); cl.coreMat.dispose();
          cl.streaks.forEach(sm => sm.dispose());
          S.cleaves.splice(i, 1);
        }
      }

      // 3D Ground Furrow Trenches & Radial Craters + Grass Clearing Uniform
      const field = window.CR_ENV_VORTEX;
      // One active footprint, bound to the newest mark, including its own fade.
      if (field?.uSlashCfg) field.uSlashCfg.value.z = 0;
      let grassSet = false;
      for (let i = S.gouges.length - 1; i >= 0; i--) {
        const g = S.gouges[i];
        g.age += dt;
        const u = g.age / g.dur;
        const alpha = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : Math.min(1, g.age / 0.14);
        g.mat.uniforms.uHeat.value = Math.exp(-g.age * 0.65);
        g.mat.uniforms.uAlpha.value = alpha;
        const reach = 1.12*(1-Math.pow(1-Math.min(1,g.age/(g.isFurrow ? .32 : .48)),3));
        g.mat.uniforms.uReach.value = reach;
        if (!grassSet && g.clear && field?.uSlashCfg && u < 1) {
          const p = g.mesh.position;
          if (g.isFurrow) {
            const x = Math.sin(g.yaw), z = Math.cos(g.yaw);
            field.uSlashLine.value.set(p.x-x*g.len*.5,p.z-z*g.len*.5,x,z);
            field.uSlashCfg.value.set(g.len*Math.min(1,reach),g.w*.48,alpha,0);
          } else {
            const radius = g.w*.5*Math.min(1,reach);
            field.uSlashLine.value.set(p.x,p.z,1,0);
            field.uSlashCfg.value.set(radius,radius,alpha,g.pull ? 2 : 1);
          }
          grassSet = true;
        }
        if (g.age >= g.dur) {
          if (g.mesh.parent) g.mesh.parent.remove(g.mesh);
          g.mat.dispose();
          S.gouges.splice(i, 1);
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

      // Drifting ash and hot gas
      for (let i = S.puffs.length - 1; i >= 0; i--) {
        const batch = S.puffs[i];
        let count = 0;
        for (let j = batch.items.length - 1; j >= 0; j--) {
          const p = batch.items[j];
          p.age += dt;
          if (p.age < 0) continue;
          if (p.age >= p.dur) { batch.items.splice(j, 1); continue; }
          const u = p.age / p.dur;
          p.x += p.vx * dt;
          p.y += p.vy * dt * (1 - u * 0.55);
          p.z += p.vz * dt;
          const pop = Math.min(1, p.age / 0.14);
          const sc = p.maxScale * (0.25 + 0.65 * (1 - (1 - pop) ** 2) + u * 0.16);
          batch.xf.setXYZW(count, p.x, p.y, p.z, sc);
          batch.state.setXYZ(count++, u, p.seed, Math.min(1, (1 - u) * 2.8) * batch.alphaScale);
        }
        batch.mesh.geometry.instanceCount = count;
        batch.mat.uniforms.uTime.value = nowT;
        if (count) batch.xf.needsUpdate = batch.state.needsUpdate = true;
        if (!batch.items.length) {
          if (batch.mesh.parent) batch.mesh.parent.remove(batch.mesh);
          batch.mesh.geometry.dispose();
          batch.mat.dispose();
          S.puffs.splice(i, 1);
        }
      }

      // Plunging Radiant Paladin Warhammers (Vanguard Judgement)
      for (let i = S.hammers.length - 1; i >= 0; i--) {
        const hm = S.hammers[i];
        hm.age += dt;
        const gy = this.superGroundY(hm.x, hm.z);
        if (hm.age < hm.impactAt) {
          const u = hm.age / hm.impactAt;
          const drop = Math.pow(u, 3.2);
          const curY = hm.startY * (1 - drop) + 0.5 * drop;
          hm.group.position.set(hm.x, gy + curY, hm.z);
          hm.group.scale.setScalar(0.88 + 0.14 * u);
        } else if (hm.age < hm.holdUntil) {
          const shakeT = Math.max(0, 1 - (hm.age - hm.impactAt) / 0.55);
          const jib = shakeT * Math.sin(hm.age * 74) * 0.045;
          hm.group.position.set(hm.x, gy + 0.5, hm.z);
          hm.group.rotation.z = jib;
          hm.group.scale.setScalar(1.02);
          hm.group.userData.auraMat.opacity = (0.05 + 0.02 * Math.sin(hm.age * 11)) * hm.alphaScale;
        } else {
          const fk = Math.max(0, 1 - (hm.age - hm.holdUntil) / (hm.dur - hm.holdUntil));
          hm.group.userData.mats.forEach(m => { m.transparent = true; m.opacity = fk * hm.alphaScale * (m === hm.group.userData.auraMat ? 0.05 : 1); });
          hm.group.position.y += dt * 2.6;
          if (hm.age >= hm.dur) {
            if (hm.group.parent) hm.group.parent.remove(hm.group);
            hm.group.userData.geos.forEach(g => g.dispose());
            hm.group.userData.mats.forEach(m => m.dispose());
            S.hammers.splice(i, 1);
          }
        }
      }

      // Black Holes & Tornadoes (drives spacetime warp, FOV, overlays & GPU CR_ENV_VORTEX)
      let vortexPos = null;
      let anyLocalBH = false;
      let anyLocalTN = false;
      let bhFovTarget = 0;
      const lite = this.isSuperLite();

      for (let i = S.blackHoles.length - 1; i >= 0; i--) {
        const bh = S.blackHoles[i];
        bh.age += dt;
        const open = Math.min(1, bh.age / 0.28);
        const pinching = bh.age > bh.dur - 0.22;
        const pinch = pinching ? Math.max(0.08, (bh.dur - bh.age) / 0.22) : 1.0;
        const env = open * pinch;
        const gy = this.superGroundY(bh.cx, bh.cz);
        bh.group.position.set(bh.cx, gy + bh.cy, bh.cz);
        bh.group.scale.setScalar(0.62 * (0.35 + 0.65 * open) * (0.25 + 0.75 * pinch));
        bh.accMesh.rotation.z -= dt * (pinching ? 6.5 : 3.2);
        bh.ringMesh.rotation.z += dt * 2.4;
        const spinMult = pinching ? 2.4 : 1.0;
        if (bh.cageOuter) { bh.cageOuter.rotation.y += dt * 1.8 * spinMult; bh.cageOuter.rotation.z += dt * 0.9 * spinMult; }
        if (bh.cageInner) { bh.cageInner.rotation.y -= dt * 3.1 * spinMult; bh.cageInner.rotation.x += dt * 1.4 * spinMult; }
        if (bh.crysOrbit) { bh.crysOrbit.rotation.y += dt * 2.4 * spinMult; }
        bh.lensMat.uniforms.uTime.value = nowT;
        bh.lensMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.accMat.uniforms.uTime.value = nowT;
        bh.accMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.ringMat.opacity = env * (ULT.dome ? 0.22 : 0.94) * bh.alphaScale;
        bh.warpMat.uniforms.uTime.value = nowT;
        bh.warpMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.jetMat.opacity = env * 0.10 * bh.alphaScale;
        const jetPulse = 0.85 + 0.25 * Math.sin(nowT * 11.0);
        bh.jetTop.scale.set(1, jetPulse, 1);
        bh.jetBot.scale.set(1, jetPulse, 1);

        bh.wellMesh.position.set(bh.cx, gy + 0.35, bh.cz);
        bh.wellMat.uniforms.uTime.value = nowT;
        bh.wellMat.uniforms.uPull.value = open * (pinching ? 1.35 : 1.0);
        bh.wellMat.uniforms.uAlpha.value = env * bh.alphaScale;

        vortexPos = { x: bh.cx, y: gy + bh.cy, z: bh.cz, r: bh.radius, str: env * 1.45, swirl: 1.25, mode: 1, pinch: pinching ? 2.6 : 1.0 };
        bh.vortexRef.pinch = pinching ? 2.6 : 1.0;

        if (bh.local) {
          anyLocalBH = true;
          bhFovTarget = Math.min(bhFovTarget, pinching ? -13.0 : (-8.0 * open));
          this.triggerSuperQuake(pinching ? 0.55 : 0.25 * open, 0.25, { freq: 34, roll: 0.015 });
        }

        // Continuously feed spaghettified infall streams from outer horizon
        bh.streamAcc += dt;
        if (bh.streamAcc >= 0.08 && !pinching) {
          bh.streamAcc = 0;
          this.spawnStreamParticles(bh.cx, gy + bh.cy, bh.cz, lite ? 5 : 10, {
            rMin: 12.0, rMax: 23.0, tanSpeed: 13.5, cols: [0xc866ff, 0x62eeff, 0xffffff],
            scale: 1.05, life: 1.4, vortex: bh.vortexRef, mode: 1
          });
        }

        // Pull and lift nearby non-building props into swirling orbit
        if (!bh.suckedProps && bh.age >= 0.45) {
          bh.suckedProps = true;
          const props = this.collectEnvironmentTargets(bh.cx, bh.cz, (x, z) => {
            const d = Math.hypot(x - bh.cx, z - bh.cz);
            return d <= 13.0 ? d : -1;
          }).filter(c => c.kind !== 'struct');
          const pullCount = lite ? 2 : 5;
          for (let pi = 0; pi < Math.min(pullCount, props.length); pi++) {
            const c = props[pi];
            const out = new THREE.Vector3(c.x - bh.cx, 0, c.z - bh.cz);
            if (out.lengthSq() < 0.01) out.set(1, 0, 0);
            out.normalize();
            const cutN = new THREE.Vector3(out.x * 0.35, 0.936, out.z * 0.35).normalize();
            const fallAx = new THREE.Vector3(-out.z, 0, out.x).normalize();
            this.sliceInstancedItem(c.kind, c.entry, cutN, out, fallAx, 0xc855ff, { isBlast: true, origin: bh.center });
            const last = S.slicedItems[S.slicedItems.length - 1];
            if (last && last.entry === c.entry) {
              last.vortexSuck = bh.vortexRef;
              last.vy = 4.5 + Math.random() * 2.5;
            }
          }
        }

        bh.nextPulse -= dt;
        if (this.monsters) {
          for (let mi = 0; mi < this.monsters.length; mi++) {
            const m = this.monsters[mi];
            if (!m || m.dead || !m.pos || m.isBoss) continue;
            const dx = bh.cx - m.pos.x, dz = bh.cz - m.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.8 && d < 16.0) {
              const pull = (1 - d / 16.0) * 6.8 * dt * env;
              m.pos.x += (dx / d) * pull; m.pos.z += (dz / d) * pull;
            }
          }
        }
        if (bh.nextPulse <= 0) {
          bh.nextPulse = 0.65;
          if (bh.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(bh.center, 11.0, Math.round(this.getWeaponStats().dmg * 0.16), false, bh.ent);
          }
        }
        if (!bh.detonated && bh.age >= bh.dur - 0.05) {
          bh.detonated = true;
          bh.vortexRef.active = false;
          // Convert surviving infall streams & sucked props into violent outward supernova fling
          for (let si = 0; si < S.streamItems.length; si++) {
            const st = S.streamItems[si];
            if (st.vortex === bh.vortexRef) {
              const dx = st.x - bh.cx, dy = st.y - (gy + bh.cy), dz = st.z - bh.cz;
              const dd = Math.hypot(dx, dy, dz) || 1;
              st.vx = (dx / dd) * 26.0; st.vy = (dy / dd) * 18.0 + 4.0; st.vz = (dz / dd) * 26.0;
              st.vortex = null;
            }
          }
          if (bh.local) {
            this.superImpactCue('arcanist', bh.center, 0xb277ff);
            this.triggerImpact && this.triggerImpact(1.0, 0.075);
            this.triggerSuperQuake(1.35, 1.0, { freq: 48, roll: 0.05 });
            this._superFovPunch = 11.0;
            const fl = ensureImpactFlashOverlay('radial-gradient(circle at 50% 48%, rgba(255,246,255,0.92) 0%, rgba(196,72,255,0.48) 46%, rgba(80,20,160,0) 84%)');
            fl.style.opacity = '1';
            S.slashTimers.push({ age: 0, dur: 0.45, el: fl, noScale: true });
            this.damageEnemiesInRadius && this.damageEnemiesInRadius(bh.center, 12.0, Math.round(this.getWeaponStats().dmg * 0.42), true, bh.ent);
          }
          this.spawnShockDome(bh.center, 26.0, 0.68, 0xc848ff, 0x88f4ff, bh.alphaScale);
          this.spawnCelExplosion(bh.center, {
            radius: 8.6, puffScaleMult: 0.68, alphaScale: bh.alphaScale,
            coreCol: 0xfff8ff, midCol: 0xd938ff, darkCol: 0x24064a, rimCol: 0x62f2ff,
            shockCol1: 0xc848ff, shockCol2: 0x88f4ff, lightCol: 0xc855ff,
            debrisCount: lite ? 30 : 68, debrisUp: 19.0, debrisSpeed: 20.5
          });
          this.spawnGroundGouge(bh.center, { radial: true, pull: true, width: 22, length: 22, color: 0xc855ff, dur: 11.5 });
          this.blastEnvironmentInRadius(bh.center, 13.5, 0xc855ff);
        }
        if (bh.age >= bh.dur) {
          bh.vortexRef.active = false;
          if (bh.group.parent) bh.group.parent.remove(bh.group);
          if (bh.wellMesh.parent) bh.wellMesh.parent.remove(bh.wellMesh);
          bh.coreMat.dispose(); bh.lensMat.dispose(); bh.accMat.dispose(); bh.ringMat.dispose();
          bh.warpMat.dispose(); bh.jetGeo.dispose(); bh.jetMat.dispose(); bh.wellMat.dispose();
          if (bh.extraMats) bh.extraMats.forEach(m => m.dispose());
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
        tn.vortexRef.y = gy + 5.5;
        const rise = Math.min(1, Math.max(0.15, (tn.age - 0.08) / 0.30));
        const fade = u > 0.82 ? Math.max(0, (1 - u) / 0.18) : Math.min(1, tn.age / 0.30);

        tn.flash = Math.max(0, (tn.flash || 0) - dt * 5.5);
        tn.cloudMesh.position.set(tn.x, gy + 14.5, tn.z);
        tn.cloudMesh.rotation.y += dt * 2.8;
        tn.cloudMat.uniforms.uTime.value = nowT;
        tn.cloudMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        tn.cloudMat.uniforms.uFlash.value = tn.flash;

        tn.funMesh.position.set(tn.x, gy + 0.15, tn.z);
        // the camera stands inside the funnel's bounds: draw the far faces instead, so it never blinks out
        const cam = this.camera.position, inR = (5.4 + .56 * Math.max(0, Math.min(15.8, (cam.y - gy) / 1.16))) * .9 + .3;
        const inside = Math.hypot(cam.x - tn.x, cam.z - tn.z) < inR && cam.y < gy + 18.8;
        tn.funMat.side = inside ? THREE.BackSide : THREE.FrontSide; tn.funMat.depthTest = !inside;
        tn.funMat.uniforms.uTime.value = nowT;
        tn.funMat.uniforms.uRise.value = rise;
        tn.funMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        tn.funMat.uniforms.uFlash.value = tn.flash;

        if (tn.bladesGroup) {
          tn.bladesGroup.position.set(tn.x, gy + 0.2, tn.z);
          tn.bladesGroup.rotation.y -= dt * 9.0;
          tn.bladesGroup.scale.set(0.84, 0.2 + 0.94 * rise, 0.84);
          tn.bladesMats.forEach(m => { m.transparent = true; m.opacity = fade * rise * tn.alphaScale; });
        }

        if (!vortexPos) vortexPos = { x: tn.x, y: gy + 5.5, z: tn.z, r: 30.0, str: fade * rise * 1.65, swirl: 2.1, mode: 2 };

        if (tn.local) {
          anyLocalTN = true;
          this.triggerSuperQuake(0.42 * fade, 0.25, { freq: 38, roll: 0.022 });
        }

        // Storm lightning bolts every 0.35-0.55s
        tn.nextBolt -= dt;
        if (tn.nextBolt <= 0 && u < 0.85) {
          tn.nextBolt = 0.32 + Math.random() * 0.24;
          tn.flash = 1.0;
          this.spawnStormLightning(tn.x, tn.z, gy + 14.5, gy + 0.4, 0xb4f8ff);
          if (this.vfxFlash) this.vfxFlash(_v.set(tn.x, 0.8, tn.z), 3.2, 0x2fe0a8, 0x9ff5d6, 0.2);
          if (this.vfxShock) this.vfxShock(_v.set(tn.x, 0, tn.z), 10.5, 2.4, 0x55e8ff, 0xffffff, { r0: 0.8, dur: 0.42 });
          if (this.vfxSparks) this.vfxSparks(_v.set(tn.x, 0.6, tn.z), lite ? 12 : 24, { cols: [0x80f4ff, 0x38f2b8, 0xffffff], speed: [8, 20], life: [0.25, 0.55], grav: 12, width: 0.05 });
          if (tn.local && !tn.cued) {
            tn.cued = true;
            this.superImpactCue('ranger', _v.set(tn.x, 0, tn.z), 0x42f7c6);
          }
          if (tn.local) this.triggerSuperQuake(0.65, 0.18, { freq: 55, roll: 0.03 });
        }

        // Continuous gale wind streaks, debris & ground shockwave rings
        tn.streamAcc += dt;
        if (tn.streamAcc >= 0.09 && u < 0.85) {
          tn.streamAcc = 0;
          this.spawnStreamParticles(tn.x, gy + 5.0, tn.z, lite ? 4 : 9, {
            rMin: 2.0, rMax: 7.5, tanSpeed: 28.0, upSpeed: 6.5, cols: [0x38f2b8, 0x80f4ff, 0xffffff],
            scale: 0.95, life: 1.3, vortex: tn.vortexRef, mode: 2
          });
        }
        tn.debAcc += dt;
        if (tn.debAcc >= 0.22 && u < 0.82) {
          tn.debAcc = 0;
          this.spawnDebrisBurst(tn.x, tn.z, lite ? 4 : 9, 14.0, 0x5f5042, {
            spread: 5.5, up: 8.5, scale: 0.72, life: 2.2, vortex: tn.vortexRef
          });
          if (this.vfxShock) this.vfxShock(_v.set(tn.x, 0, tn.z), 8.2, 2.2, 0x38f2b8, 0xc8ffff, { r0: 1.4, dur: 0.45 });
        }

        // Ground scar gouge & continuous uprooting along roaming touchdown path
        tn.nextScar -= dt;
        if (tn.nextScar <= 0 && u < 0.80) {
          tn.nextScar = lite ? 1.4 : .98;
          this.spawnGroundGouge(new THREE.Vector3(tn.x, 0, tn.z), { radial: true, surface: 3, width: 10.5, length: 10.5, color: 0x38f2b8, dur: 3.2 });
        }
        tn.nextUproot -= dt;
        const maxUp = lite ? 4 : 9;
        if (tn.nextUproot <= 0 && tn.uprootCount < maxUp && u < 0.78) {
          tn.nextUproot = 0.48;
          const smalls = this.collectEnvironmentTargets(tn.x, tn.z, (x, z) => {
            const d = Math.hypot(x - tn.x, z - tn.z);
            return d <= 7.0 ? d : -1;
          }).filter(c => c.kind !== 'struct');
          for (let si = 0; si < Math.min(2, smalls.length); si++) {
            const c = smalls[si];
            const out = new THREE.Vector3(c.x - tn.x, 0, c.z - tn.z);
            if (out.lengthSq() < 0.01) out.set(1, 0, 0);
            out.normalize();
            const cutN = new THREE.Vector3(out.x * 0.35, 0.936, out.z * 0.35).normalize();
            const fallAx = new THREE.Vector3(-out.z, 0, out.x).normalize();
            this.sliceInstancedItem(c.kind, c.entry, cutN, out, fallAx, 0x38f2b8, { isBlast: true, origin: new THREE.Vector3(tn.x, 0, tn.z) });
            const last = S.slicedItems[S.slicedItems.length - 1];
            if (last && last.entry === c.entry) {
              last.vortexSuck = tn.vortexRef;
              last.vy = 7.5 + Math.random() * 3.5;
            }
            tn.uprootCount++;
          }
        }

        tn.nextTick -= dt;
        if (tn.nextTick <= 0) {
          tn.nextTick = 0.55;
          if (tn.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(new THREE.Vector3(tn.x, 0, tn.z), 8.5, Math.round(this.getWeaponStats().dmg * 0.18), false, tn.ent);
          }
          if (this.ccArea) this.ccArea(new THREE.Vector3(tn.x, 0, tn.z), 8.0, 'launch', { vy: 5.5 }, tn.ent);
        }
        // A final pressure drop collapses the funnel. Visual only, with no
        // extra damage tick or launch after the existing last combat pulse.
        if (!tn.collapsed && tn.age >= tn.dur-.18) {
          tn.collapsed=true;
          const eye = new THREE.Vector3(tn.x,0,tn.z);
          if (!lite) this.spawnStormLightning(tn.x,tn.z,gy+12,gy+.2,0x93f9ff);
          this.vfxLight?.(eye,11,0x44e8d6,1.55,.58);
          this.vfxGroundRing?.(eye,1,9,0x4ffad4,0xe4ffff,.62);
          this.vfxSparks?.(eye,lite ? 10 : 26,{cols:[0x74ffc9,0xe5ffff],speed:[4,10],
            grav:-5,upBias:1.55,width:.052,life:[.35,.73],jitter:3.2});
          this.spawnGroundGouge(eye,{radial:true,width:13,length:13,color:0x32deb4,surface:3,dur:3.6});
        }
        if (tn.age >= tn.dur) {
          tn.vortexRef.active = false;
          if (tn.cloudMesh.parent) tn.cloudMesh.parent.remove(tn.cloudMesh);
          if (tn.funMesh.parent) tn.funMesh.parent.remove(tn.funMesh);
          tn.cloudMat.dispose(); tn.funMat.dispose();
          if (tn.bladesGroup && tn.bladesGroup.parent) tn.bladesGroup.parent.remove(tn.bladesGroup);
          if (tn.bladesMats) tn.bladesMats.forEach(m => m.dispose());
          S.tornadoes.splice(i, 1);
        }
      }

      if (anyLocalBH) this._superFovTarget = bhFovTarget;
      else if (anyLocalTN) this._superFovTarget = 4.0;
      else this._superFovTarget = 0;

      const warpOv = document.getElementById('super-spacetime-warp') || (anyLocalBH ? ensureSpacetimeWarpOverlay() : null);
      if (warpOv) {
        if (anyLocalBH) {
          const pulse = 0.72 + 0.25 * Math.sin(nowT * 8.5);
          warpOv.style.opacity = String(pulse.toFixed(3));
          const rotEl = warpOv.querySelector('.ss-rot');
          if (rotEl) rotEl.style.transform = `scale(${(1.0 + 0.04 * Math.sin(nowT * 6.0)).toFixed(3)}) rotate(${(nowT * 24 % 360).toFixed(1)}deg)`;
        } else if (warpOv.style.opacity !== '0') {
          warpOv.style.opacity = '0';
        }
      }

      const windOv = document.getElementById('super-wind-lines') || (anyLocalTN ? ensureWindLinesOverlay() : null);
      if (windOv) {
        if (anyLocalTN) {
          const pulse = 0.65 + 0.25 * Math.sin(nowT * 14.0);
          windOv.style.opacity = String(pulse.toFixed(3));
          const rotEl = windOv.querySelector('.ss-rot');
          if (rotEl) rotEl.style.transform = `rotate(${(nowT * 145 % 360).toFixed(1)}deg) scale(${(1.05 + 0.04 * Math.cos(nowT * 12.0)).toFixed(3)})`;
        } else if (windOv.style.opacity !== '0') {
          windOv.style.opacity = '0';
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
            if (sp.vortexSuck) {
              if (sp.vortexSuck.active) {
                const dx = sp.vortexSuck.x - sp.x, dz = sp.vortexSuck.z - sp.z;
                const dist = Math.hypot(dx, dz) + 0.1;
                const dirX = dx / dist, dirZ = dz / dist;
                const tanX = -dirZ, tanZ = dirX;
                if (sp.vortexSuck.mode === 1) {
                  const pMult = sp.vortexSuck.pinch || 1.0;
                  sp.vx += (dirX * 15.0 * pMult + tanX * 16.0) * dt;
                  sp.vz += (dirZ * 15.0 * pMult + tanZ * 16.0) * dt;
                  sp.vy += (sp.vortexSuck.y + 0.8 - sp.y) * 4.5 * dt;
                  sp.vx *= 0.96; sp.vy *= 0.96; sp.vz *= 0.96;
                  sp.tilt += 2.8 * dt;
                } else {
                  const tR = 2.8;
                  sp.vx += (tanX * 26.0 + dirX * (dist - tR) * 5.2) * dt;
                  sp.vz += (tanZ * 26.0 + dirZ * (dist - tR) * 5.2) * dt;
                  sp.vy += (sp.vortexSuck.y + 2.6 - sp.y) * 3.8 * dt;
                  sp.vx *= 0.95; sp.vy *= 0.95; sp.vz *= 0.95;
                  sp.tilt += 4.2 * dt;
                }
              } else {
                // Fling violently outward when Black Hole collapses or Tornado dissipates
                const ox = sp.x - sp.vortexSuck.x, oz = sp.z - sp.vortexSuck.z;
                const od = Math.hypot(ox, oz) || 1;
                sp.vx = (ox / od) * 12.5;
                sp.vz = (oz / od) * 12.5;
                sp.vy = 8.2;
                sp.vortexSuck = null;
              }
            } else if (!sp.isBlast && sp.age < 0.92) {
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
            if (!sp.vortexSuck && sp.y <= 0.22) {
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
            const pMult = d.vortex.pinch || 1.0;
            const gPull = (36.0 * pMult) / Math.max(1.8, dist * 0.55);
            d.vx += (dirX * gPull + tanX * 19.0) * dt;
            d.vz += (dirZ * gPull + tanZ * 19.0) * dt;
            d.vy += (d.vortex.y - d.y) * 6.5 * dt;
            d.vx *= 0.96; d.vy *= 0.96; d.vz *= 0.96;
          } else {
            const targetR = 2.0 + (i % 6) * 0.72;
            d.vx += (tanX * 48.0 + dirX * (dist - targetR) * 8.5) * dt;
            d.vz += (tanZ * 48.0 + dirZ * (dist - targetR) * 8.5) * dt;
            d.vy += (4.5 + ((i * 3) % 9) * 1.45 - d.y) * 3.4 * dt;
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
        _q.setFromEuler(debrisRotation.set(d.rx, d.ry, d.rz));
        _s.set(d.sx, d.sy, d.sz).multiplyScalar(d.s * fade);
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

      // Upload Shared 1-Draw-Call Spaghettified Infall & Tornado Wind-Streak Pool
      const stm = S.streamItems;
      const stInst = S.streamInst;
      for (let i = stm.length - 1; i >= 0; i--) {
        const d = stm[i];
        d.age += dt;
        if (d.age >= d.life) { stm.splice(i, 1); continue; }
        let dist = 10.0;
        if (d.vortex && d.vortex.active) {
          const dx = d.vortex.x - d.x, dy = d.vortex.y - d.y, dz = d.vortex.z - d.z;
          dist = Math.hypot(dx, dz) + 0.1;
          const dirX = dx / dist, dirZ = dz / dist;
          const tanX = -dirZ, tanZ = dirX;
          if (d.mode === 1) {
            if (dist < 1.35) {
              // Swallowed by event horizon -> respawn at outer rim for continuous infall flow
              const a = Math.random() * Math.PI * 2;
              const rr = d.rMax * (0.7 + Math.random() * 0.35);
              d.x = d.vortex.x + Math.cos(a) * rr;
              d.z = d.vortex.z + Math.sin(a) * rr;
              d.y = Math.max(this.superGroundY(d.x, d.z) + 0.5, d.vortex.y + (Math.random() - 0.35) * 9.0);
              d.vx = -Math.sin(a) * 12.0; d.vy = 0; d.vz = Math.cos(a) * 12.0;
              dist = rr;
            } else {
              const pMult = d.vortex.pinch || 1.0;
              const gPull = (50.0 * pMult) / Math.max(1.6, dist * 0.6);
              d.vx += (dirX * gPull + tanX * 22.0) * dt;
              d.vz += (dirZ * gPull + tanZ * 22.0) * dt;
              d.vy += dy * 6.0 * dt;
              d.vx *= 0.96; d.vy *= 0.96; d.vz *= 0.96;
            }
          } else {
            const targetR = 1.6 + (i % 7) * 0.75;
            d.vx += (tanX * 42.0 + dirX * (dist - targetR) * 8.0) * dt;
            d.vz += (tanZ * 42.0 + dirZ * (dist - targetR) * 8.0) * dt;
            d.vy += (5.0 + (i % 9) * 1.4 - d.y) * 2.8 * dt;
            d.vx *= 0.95; d.vy *= 0.95; d.vz *= 0.95;
          }
        } else {
          d.vy -= 14.0 * dt;
        }
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d._dist = dist;
      }
      for (let i = 0; i < stm.length; i++) {
        const d = stm[i];
        const fade = d.age > d.life * 0.75 ? Math.max(0.01, 1 - (d.age - d.life * 0.75) / (d.life * 0.25)) : Math.min(1, d.age / 0.12);
        const stretch = d.mode === 1 ? (1.0 + Math.min(3.5, 9.0 / ((d._dist || 8.0) + 0.8))) : 1.55;
        _v.set(d.x, d.y, d.z);
        _v2.set(d.vx, d.vy, d.vz);
        if (_v2.lengthSq() > 0.01) {
          _v2.normalize();
          _q.setFromUnitVectors(_up, _v2);
        } else {
          _q.identity();
        }
        // A streak passing close to the lens must stay a streak, not a sheet of colour
        const near = Math.min(1, this.camera.position.distanceTo(_v) / 15), k = d.s * fade * near * near;
        _s.set(k, k * stretch, k);
        _m4.compose(_v, _q, _s);
        stInst.setMatrixAt(i, _m4);
        _c.setRGB(d.r * fade, d.g * fade, d.b * fade);
        stInst.setColorAt(i, _c);
      }
      stInst.count = stm.length;
      if (stm.length) {
        stInst.instanceMatrix.updateRange.offset = 0;
        stInst.instanceMatrix.updateRange.count = stm.length * 16;
        stInst.instanceMatrix.needsUpdate = true;
        if (stInst.instanceColor) stInst.instanceColor.needsUpdate = true;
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
      // shaders compiled ~1.5 s after the hero is in the world (after the pick on the loading screen)
      if (!this._superWarm && this.isInWorld && !(window.CR_PICKING && !window.CR_PICK_CLS)) {
        this._superWarmT = (this._superWarmT || 0) + dt;
        if (this._superWarmT > 1.5) this.superPrewarm();
      }
      if (this._superWarmQ && !this._cvPending) this.superWarmStep();
      if (this._ultAshore !== 'done') this.ultAshoreStep();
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
        { x: 58, z: -80, yaw: -0.45 },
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
        this._camColT = 1;
        if (this.updatePropStreaming) this.updatePropStreaming(true);
      };

      const updateStat = () => {
        const S = this._super || {};
        const mode = this.isSuperLite() ? 'LITE' : 'FULL';
        const btn = document.getElementById('sl-tier');
        if (btn) btn.textContent = 'Tier: ' + mode;
        const el = document.getElementById('sl-stat');
        if (el) {
          const q = this._superQuake;
          const qVal = (q && q.dur > 0) ? (Math.max(0, 1 - q.age / q.dur) * q.amp).toFixed(2) : '0';
          const fovVal = this.camera ? this.camera.fov.toFixed(1) : '0';
          el.textContent = `${mode} | ${this._slFps || '--'} fps | sl:${(S.slicedItems || []).length} deb:${(S.debItems || []).length} st:${(S.streamItems || []).length} q:${qVal} fov:${fovVal}`;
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
          const q = this._superQuake;
          return {
            fps: this._slFps || 0,
            mode: this.isSuperLite() ? 'LITE' : 'FULL',
            sliced: (S.slicedItems || []).length,
            debris: (S.debItems || []).length,
            streams: (S.streamItems || []).length,
            runes: (S.runeItems || []).length,
            quake: q && q.dur > 0 ? +(Math.max(0, 1 - q.age / q.dur) * q.amp).toFixed(2) : 0,
            fov: this.camera ? +this.camera.fov.toFixed(1) : 0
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
