/* =============================================================================
 * Chrono-Rift — Class-Signature Super Spells & Mobile-Safe World Reactivity
 *
 *  Turns each class's Awakened Overdrive (R / slot 5) into an anime-scale
 *  signature Super Spell while staying mobile-safe & co-op readable:
 *   • Vanguard  — SOVEREIGN CLEAVE: 3-beat diagonal slash wave + glowing
 *                 ground trench + shader-plane halving of wilderness trees/rocks.
 *   • Berserker — CATACLYSM ERUPTION: sky-high crimson magic circles +
 *                 cel-shaded billowing anime fireball + shattered ruin blocks.
 *   • Arcanist  — CHRONO SINGULARITY: event horizon + Fresnel lensing ring +
 *                 violet runic accretion disc + GPU spaghettifying forest.
 *   • Ranger    — TEMPEST SOVEREIGN: stacked cyan sky circles + supercell
 *                 storm cloud + twisting tornado funnel + gale-whipped forest.
 *   • Co-op & Bosses: Dual Convergence sky seal + Boss Phase/Major Cast circles.
 *
 *  Test harness: ?superlab=1 teleports to a nearby forest glade & adds controls.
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

  const SLICEABLE = {
    oak: 1, tree0: 1, tree1: 1, tree2: 1, tree3: 1,
    pine: 1, snowpine: 1, deadtree: 1,
    rock: 1, boulder: 1, pillar: 1, crystal: 1, icespike: 1, lavarock: 1
  };
  const WOOD_PROPS = { oak: 1, tree0: 1, tree1: 1, tree2: 1, tree3: 1, pine: 1, snowpine: 1, deadtree: 1 };

  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const _up = new THREE.Vector3(0, 1, 0);

  // ---------------------------------------------------------------------------
  // Procedural 512x512 crisp Runic Magic Circle CanvasTexture (built once)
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
      g.lineWidth = lw;
      g.strokeStyle = col;
      g.shadowColor = '#ffffff';
      g.shadowBlur = lw * 1.8;
    };

    // Outer & inner concentric rings
    [[240, 6, 'rgba(255,255,255,0.96)'], [226, 2.5, 'rgba(255,255,255,0.72)'],
     [178, 5, 'rgba(255,255,255,0.92)'], [164, 2, 'rgba(255,255,255,0.65)'],
     [108, 3.5, 'rgba(255,255,255,0.85)'], [48, 3, 'rgba(255,255,255,0.9)']].forEach(([r, w, col]) => {
      glowStroke(w, col);
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    });

    // Subtle radial halo wash between rune bands
    g.shadowBlur = 0;
    const rg = g.createRadialGradient(cx, cy, 45, cx, cy, 242);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.18)');
    rg.addColorStop(0.68, 'rgba(255,255,255,0.06)');
    rg.addColorStop(0.84, 'rgba(255,255,255,0.18)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cy, 242, 0, Math.PI * 2); g.fill();

    // 24 crisp angular arcane runes in outer band (r = 188..218)
    const RUNES = 24;
    glowStroke(2.6, 'rgba(255,255,255,0.95)');
    for (let i = 0; i < RUNES; i++) {
      const a = (i / RUNES) * Math.PI * 2;
      g.save();
      g.translate(cx, cy);
      g.rotate(a);
      g.beginPath();
      const k = i % 4;
      g.moveTo(0, -216); g.lineTo(0, -190);
      if (k === 0) { g.moveTo(-7, -210); g.lineTo(7, -198); g.moveTo(0, -203); g.lineTo(7, -214); }
      else if (k === 1) { g.moveTo(-7, -212); g.lineTo(0, -200); g.lineTo(7, -212); }
      else if (k === 2) { g.moveTo(0, -214); g.lineTo(8, -205); g.lineTo(0, -195); g.moveTo(-6, -199); g.lineTo(0, -205); }
      else { g.moveTo(-7, -214); g.lineTo(7, -214); g.moveTo(-5, -202); g.lineTo(6, -194); }
      g.stroke();
      g.restore();
    }

    // Two overlapping rotated squares (octagram star)
    glowStroke(2.4, 'rgba(255,255,255,0.78)');
    for (let sq = 0; sq < 2; sq++) {
      const rot = sq * Math.PI * 0.25;
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        const x = cx + Math.cos(a) * 164, y = cy + Math.sin(a) * 164;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }

    // 8 inner spokes + orb nodes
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

    // Center bright sun core dot
    const cg = g.createRadialGradient(cx, cy, 0, cx, cy, 34);
    cg.addColorStop(0, 'rgba(255,255,255,0.98)');
    cg.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cg;
    g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();

    const tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  // Procedural glowing angular glyph texture for instanced rising runes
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
  // GLSL Shaders (strictly GLSL ES 1.00, userData.noTerrain = true on all!)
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

  // Ground gouge / scorch decal hugging terrain height via shared TERRAIN_GLSL
  const GOUGE_VERT = `
    ${TERR}
    uniform float uLift;
    varying vec2 vL;
    varying vec2 vW;
    void main() {
      vL = position.xz;
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += terrainHeightAt(w.xz) + uLift;
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const GOUGE_FRAG = `
    uniform float uAlpha;
    uniform float uHeat;
    uniform float uMode; // 0 = linear trench, 1 = radial crater
    uniform vec3 uGlowCol;
    varying vec2 vL;
    varying vec2 vW;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float mask, seam;
      float n = vn(vW * 0.85);
      if (uMode < 0.5) {
        float ax = abs(vL.x) * 2.0;
        float az = abs(vL.y) * 2.0;
        float edge = ax + (n - 0.5) * 0.45;
        mask = (1.0 - smoothstep(0.55, 0.98, edge)) * smoothstep(1.0, 0.84, az);
        seam = smoothstep(0.22, 0.0, ax + (n - 0.5) * 0.14) * smoothstep(1.0, 0.78, az);
      } else {
        float r = length(vL) * 2.0;
        if (r > 1.0) discard;
        mask = smoothstep(1.0, 0.55, r + (n - 0.5) * 0.35);
        float crack = smoothstep(0.09, 0.0, abs(vn(vW * 1.4) - 0.5));
        seam = (smoothstep(0.45, 0.0, r) + crack * 0.7) * mask;
      }
      if (mask < 0.02) discard;
      vec3 earth = vec3(0.11, 0.075, 0.055);
      vec3 col = earth + uGlowCol * (seam * uHeat * 2.1);
      gl_FragColor = vec4(min(col, vec3(2.8)), clamp(mask * uAlpha * 0.92, 0.0, 1.0));
    }`;

  // Cel-shaded billowing fireball sphere (matches Shot 6 cream/amber/vermilion toon look)
  const CEL_PUFF_VERT = `
    uniform float uTime;
    uniform float uSeed;
    uniform float uAge;
    varying vec3 vN;
    varying vec3 vWPos;
    varying float vDisp;
    void main() {
      float w = sin(position.x * 3.8 + uSeed + uTime * 3.5)
              * cos(position.y * 3.6 - uTime * 2.8 + uSeed)
              * sin(position.z * 3.9 + uSeed * 1.7);
      vDisp = w;
      vec3 p = position * (1.0 + 0.16 * w);
      vN = normalize(normalMatrix * normalize(p + normal * 0.5));
      vWPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const CEL_PUFF_FRAG = `
    uniform float uAge;
    uniform float uAlpha;
    uniform float uSeed;
    uniform vec3 uCoreCol;
    uniform vec3 uMidCol;
    uniform vec3 uDarkCol;
    varying vec3 vN;
    varying vec3 vWPos;
    varying float vDisp;
    float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float n = vn(vWPos.xy * 2.2 + vWPos.z * 1.4 + uSeed);
      // Clean cartoon cutout erosion as puff dissipates
      float cut = smoothstep(0.45, 0.98, uAge) * 1.05;
      if (n * 0.8 + (1.0 - vWPos.y * 0.25) * 0.2 < cut) discard;
      float ndl = dot(normalize(vN), normalize(vec3(0.45, 0.72, 0.52))) * 0.5 + 0.5 + vDisp * 0.14;
      float heat = clamp(1.0 - uAge * 1.08 + ndl * 0.38, 0.0, 1.35);
      // 3 crisp cel bands: blinding cream core -> fiery orange -> dark smoke
      vec3 c = heat > 0.82 ? uCoreCol : (heat > 0.44 ? uMidCol : uDarkCol);
      float rim = pow(1.0 - max(0.0, abs(vN.z)), 2.5);
      c += uMidCol * rim * (1.0 - uAge) * 0.55;
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(uAlpha, 0.0, 1.0));
    }`;

  // Black Hole Lensing Fresnel Ring
  const BH_RING_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec3 vNormalV;
    varying vec2 vUv;
    void main() {
      float rim = 1.0 - max(0.0, abs(vNormalV.z));
      float glow = smoothstep(0.18, 0.85, rim) * 0.65 + smoothstep(0.62, 0.96, rim) * 1.45;
      float ripple = 0.85 + 0.15 * sin(rim * 18.0 - uTime * 8.0);
      vec3 c = mix(uColA, uColB, smoothstep(0.55, 0.95, rim)) * glow * ripple;
      gl_FragColor = vec4(min(c, vec3(3.0)), clamp(glow * uAlpha, 0.0, 1.0));
    }`;

  // Supercell Storm Cloud Saucer (Overhead swirling disc for Ranger Tornado)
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
      float sw = ang + (1.0 - r) * 3.8 - uTime * 1.5;
      vec2 sp = vec2(cos(sw), sin(sw)) * (r * 3.2);
      float n = fbm(sp + uTime * 0.25);
      float edge = smoothstep(1.0, 0.42, r + (n - 0.5) * 0.28);
      vec3 darkStorm = vec3(0.20, 0.24, 0.31);
      vec3 midStorm  = vec3(0.42, 0.48, 0.58);
      vec3 eyeRim    = vec3(0.55, 0.85, 0.98);
      vec3 c = mix(darkStorm, midStorm, smoothstep(0.32, 0.72, n));
      c = mix(c, eyeRim, smoothstep(0.28, 0.06, r) * 0.48);
      gl_FragColor = vec4(c, clamp(edge * uAlpha * 0.92, 0.0, 1.0));
    }`;

  // Curved Twisting Tornado Funnel (1 mesh, undulating spine + helical bands)
  const TORNADO_VERT = `
    uniform float uTime;
    uniform float uRise;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      float h = clamp(uv.y, 0.0, 1.0);
      // Wide swirling funnel tapering from 0.9m base up into 6.4m supercell mouth
      float radial = mix(0.95, 6.4, pow(h, 1.35)) * mix(0.45, 1.0, uRise);
      p.xz *= radial;
      // Dynamic S-curve tornado sway
      p.x += sin(h * 4.5 - uTime * 4.2) * (0.45 + h * 1.15);
      p.z += cos(h * 3.9 - uTime * 3.6) * (0.35 + h * 1.05);
      p.y *= uRise;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const TORNADO_FRAG = `
    uniform float uTime;
    uniform float uAlpha;
    varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float u = vUv.x * 6.28318;
      float h = vUv.y;
      float spiral = vn(vec2(vUv.x * 8.0 + h * 5.0 - uTime * 3.4, h * 9.0 - uTime * 1.8));
      float rib = 0.5 + 0.5 * sin(u * 3.0 + h * 22.0 - uTime * 11.0);
      float density = smoothstep(0.22, 0.78, spiral * 0.75 + rib * 0.35);
      float env = smoothstep(0.0, 0.07, h) * smoothstep(1.0, 0.85, h);
      vec3 body = mix(vec3(0.48, 0.54, 0.62), vec3(0.84, 0.90, 0.96), density);
      body += vec3(0.32, 0.85, 1.0) * smoothstep(0.76, 0.98, rib * spiral) * 0.55;
      gl_FragColor = vec4(body, clamp((0.36 + 0.58 * density) * env * uAlpha, 0.0, 1.0));
    }`;

  // Wide Diagonal Crescent Cleave Wave (Vanguard Sovereign Cleave, Shots 1 & 4)
  const CLEAVE_FRAG = `
    uniform float uProg;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    varying vec2 vUv;
    void main() {
      // Curved crescent across uv.x (0..1 -> -1..1) and thickness across uv.y
      float x = vUv.x * 2.0 - 1.0;
      float arcY = vUv.y - 0.16 * (1.0 - x * x);
      float dist = abs(arcY - 0.52);
      float core = smoothstep(0.11, 0.0, dist);
      float trail = smoothstep(0.45, 0.0, max(0.0, 0.55 - arcY)) * step(arcY, 0.58);
      float edgeFade = smoothstep(1.0, 0.62, abs(x));
      float a = (core * 1.25 + trail * 0.52) * edgeFade * uAlpha;
      if (a < 0.01) discard;
      vec3 c = mix(uColA, uColB, smoothstep(0.3, 0.9, core)) * (1.1 + core * 0.9);
      gl_FragColor = vec4(min(c, vec3(3.0)), clamp(a, 0.0, 1.0));
    }`;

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
      const maxDebris = lite ? 36 : 96;
      const maxRunes = lite ? 24 : 48;

      const magicTex = buildMagicCircleTex();
      const runeTex = buildRuneCardTex();

      // Shared 1-draw-call debris pool (chamfered stone/wood blocks)
      const debGeo = new THREE.BoxGeometry(0.46, 0.36, 0.42);
      const debMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.04 });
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

      // Shared geometries
      const discGeo = new THREE.PlaneGeometry(2, 2);
      discGeo.rotateX(-Math.PI / 2);
      const gougeGeo = new THREE.PlaneGeometry(1, 1, 10, 14);
      gougeGeo.rotateX(-Math.PI / 2);
      const puffGeo = new THREE.IcosahedronGeometry(1.0, lite ? 1 : 2);
      const bhSphereGeo = new THREE.SphereGeometry(1.0, lite ? 16 : 24, lite ? 12 : 18);
      const tornadoGeo = new THREE.CylinderGeometry(1.0, 0.85, 15.5, lite ? 18 : 26, 18, true);
      tornadoGeo.translate(0, 7.75, 0);
      const cleaveGeo = new THREE.PlaneGeometry(16, 6.2, 8, 1);

      // Pre-warmed shader material cache by key to prevent mid-combat compile stutters
      this._super = {
        magicTex, runeTex,
        debInst, debItems: [], maxDebris,
        runeInst, runeItems: [], maxRunes,
        discGeo, gougeGeo, puffGeo, bhSphereGeo, tornadoGeo, cleaveGeo,
        skyCircles: [], gouges: [], puffs: [], blackHoles: [], tornadoes: [],
        cleaves: [], slicedProps: [], sliceMatCache: new Map(), timelines: []
      };
      this._superSkyTint = {
        strength: 0, target: 0, timer: 0,
        horizon: new THREE.Color(0x1f1738),
        zenith: new THREE.Color(0x0b081b),
        fog: new THREE.Color(0x1b1530)
      };
    },

    // ---- Sky Tint Shift (Solo local Ult or Dual Convergence) ----
    setSuperSkyTint(horizonHex, zenithHex, fogHex, dur) {
      const st = this._superSkyTint;
      if (!st) return;
      st.horizon.setHex(horizonHex);
      st.zenith.setHex(zenithHex);
      st.fog.setHex(fogHex);
      st.target = 0.72;
      st.timer = dur;
    },

    // ---- Spawn Floating Runes from Shared Pool ----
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
          orbitCx: x, orbitCz: z, orbitAng: a, orbitR: rr, orbitSpd: 0,
          s: 0.7 + Math.random() * 0.65,
          r: col.r, g: col.g, b: col.b,
          age: 0, life: 1.1 + Math.random() * 1.1
        });
      }
    },

    // ---- Spawn Physical Debris Blocks from Shared 1-Draw-Call Pool ----
    spawnDebrisBurst(x, z, count, speed, colHex, opts = {}) {
      const S = this._super;
      if (!S) return;
      const col = _c.setHex(colHex);
      const gy = this.superGroundY(x, z);
      for (let i = 0; i < count; i++) {
        if (S.debItems.length >= S.maxDebris) S.debItems.shift();
        const a = Math.random() * Math.PI * 2;
        const spd = speed * (0.45 + 0.8 * Math.random());
        S.debItems.push({
          x: x + Math.cos(a) * (opts.spread || 0.9),
          y: gy + (opts.startY || 0.6) + Math.random() * 0.8,
          z: z + Math.sin(a) * (opts.spread || 0.9),
          vx: Math.cos(a) * spd,
          vy: (opts.up || 6.5) * (0.55 + 0.75 * Math.random()),
          vz: Math.sin(a) * spd,
          rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
          vrx: (Math.random() - 0.5) * 9, vry: (Math.random() - 0.5) * 9, vrz: (Math.random() - 0.5) * 9,
          s: (opts.scale || 1.0) * (0.55 + Math.random() * 0.95),
          r: col.r * (0.85 + Math.random() * 0.3),
          g: col.g * (0.85 + Math.random() * 0.3),
          b: col.b * (0.85 + Math.random() * 0.3),
          age: 0, life: opts.life || (2.4 + Math.random() * 1.3),
          vortex: opts.vortex || null
        });
      }
    },

    // ---- Sky-High Stacked Magic Circles (Shot 5 & Batch 2 Shot 1) ----
    spawnSkyMagicCircles(pos, opts = {}) {
      const S = this._super;
      if (!S || !pos) return;
      const lite = this.isSuperLite();
      const layers = lite ? Math.min(2, opts.layers || 2) : (opts.layers || 3);
      const baseR = opts.radius || 8.5;
      const dur = opts.dur || 2.2;
      const col = new THREE.Color(opts.color || 0xff9a44);
      const alphaScale = opts.alphaScale || (opts.isBoss ? 0.78 : 1.0);
      const gy = this.superGroundY(pos.x, pos.z);
      const hScale = opts.heightScale || 1.0;

      for (let i = 0; i < layers; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: S.magicTex, color: col, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        mat.userData.noTerrain = true;
        const mesh = new THREE.Mesh(S.discGeo, mat);
        const h = gy + (i === 0 ? 1.0 : (5.0 + (i - 1) * 4.8)) * hScale;
        const r = baseR * (0.65 + i * 0.25);
        mesh.position.set(pos.x, h, pos.z);
        mesh.scale.setScalar(0.1);
        mesh.renderOrder = 14 + i;
        this.scene.add(mesh);
        S.skyCircles.push({
          mesh, mat, targetScale: r,
          rotSpeed: (i % 2 ? 1 : -1) * (0.42 + i * 0.2),
          age: -i * 0.08, dur, alphaScale
        });
      }
      this.spawnFloatingRunes(pos.x, pos.z, baseR * 0.85, 0.8, 12 * hScale, lite ? 10 : 20, opts.accent || opts.color || 0xffd56b);
    },

    // ---- Ground-Hugging Gouge Trench / Crater Scorch ----
    spawnGroundGouge(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({}, TU, {
          uLift: { value: 0.09 },
          uAlpha: { value: 1.0 },
          uHeat: { value: 1.0 },
          uMode: { value: opts.radial ? 1.0 : 0.0 },
          uGlowCol: { value: new THREE.Color(opts.color || 0xffaa33) }
        }),
        vertexShader: GOUGE_VERT,
        fragmentShader: GOUGE_FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(S.gougeGeo, mat);
      const w = opts.width || 4.2, len = opts.length || 22.0;
      mesh.position.set(pos.x, 0, pos.z);
      mesh.rotation.y = opts.yaw || 0;
      mesh.scale.set(w, 1, len);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      S.gouges.push({ mesh, mat, age: 0, dur: opts.dur || 7.5 });
    },

    // ---- Cel-Shaded Billowing Anime Explosion (Shot 6) ----
    spawnCelExplosion(pos, opts = {}) {
      const S = this._super;
      if (!S) return;
      const lite = this.isSuperLite();
      const count = lite ? 10 : 18;
      const radius = opts.radius || 9.0;
      const alphaScale = opts.alphaScale || 1.0;
      const gy = this.superGroundY(pos.x, pos.z);
      const coreCol = new THREE.Color(opts.coreCol || 0xfff5c0);
      const midCol = new THREE.Color(opts.midCol || 0xff6218);
      const darkCol = new THREE.Color(opts.darkCol || 0x3b1f18);

      for (let i = 0; i < count; i++) {
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uAge: { value: 0 },
            uAlpha: { value: alphaScale },
            uSeed: { value: Math.random() * 30 },
            uCoreCol: { value: coreCol },
            uMidCol: { value: midCol },
            uDarkCol: { value: darkCol }
          },
          vertexShader: CEL_PUFF_VERT,
          fragmentShader: CEL_PUFF_FRAG,
          transparent: true, depthWrite: true, side: THREE.FrontSide
        });
        mat.userData.noTerrain = true;
        const mesh = new THREE.Mesh(S.puffGeo, mat);
        const isCore = i < 3;
        const a = Math.random() * Math.PI * 2;
        const rr = isCore ? Math.random() * 1.2 : radius * (0.22 + Math.random() * 0.48);
        const startH = isCore ? 1.2 : 0.7 + Math.random() * 2.8;
        mesh.position.set(pos.x + Math.cos(a) * rr, gy + startH, pos.z + Math.sin(a) * rr);
        const maxS = isCore ? radius * 0.40 : radius * (0.20 + Math.random() * 0.18);
        mesh.scale.setScalar(0.2);
        mesh.renderOrder = 10;
        this.scene.add(mesh);
        S.puffs.push({
          mesh, mat,
          vx: Math.cos(a) * (isCore ? 0.8 : 2.6 + Math.random() * 3.4),
          vy: (isCore ? 3.5 : 4.2 + Math.random() * 4.5),
          vz: Math.sin(a) * (isCore ? 0.8 : 2.6 + Math.random() * 3.4),
          maxScale: maxS,
          age: -i * 0.015,
          dur: (isCore ? 0.95 : 1.05 + Math.random() * 0.45)
        });
      }
      if (this.vfxShock) this.vfxShock(_v.set(pos.x, 0, pos.z), radius * 1.45, 3.8, opts.midCol || 0xff6218, opts.coreCol || 0xffffff, { r0: 1.0, dur: 0.65 });
      if (this.vfxLight) this.vfxLight(pos, 18, opts.midCol || 0xff6a20, 2.2, 0.75);
      this.spawnDebrisBurst(pos.x, pos.z, lite ? 14 : 34, 13.5, 0x857566, { spread: radius * 0.45, up: 10.5, scale: 1.25 });
    },

    // ---- Zero-Allocation Shader-Plane Prop Slicer (Trees, Rocks, Pillars) ----
    makeSliceMat(srcMat, pk, sign, seamHex, interiorHex) {
      const m = new THREE.MeshStandardMaterial({
        map: srcMat.map || null,
        color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
        roughness: 0.86,
        metalness: 0,
        alphaTest: srcMat.alphaTest || 0,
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
        uRewindGlow: { value: 0 }
      };
      m.onBeforeCompile = (shader) => {
        if (window.injectTerrain) window.injectTerrain(shader, m);
        Object.assign(shader.uniforms, u);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCutLocal;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutLocal = position;');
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
            if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, uInteriorCol, 0.78);
            float seamBand = smoothstep(0.16, 0.0, abs(cutDist));
            totalEmissiveRadiance += uSeamCol * (seamBand * uSeamGlow * 2.4 + uRewindGlow * 0.55);`);
      };
      m.customProgramCacheKey = () => 'super-slice-' + (m.map ? 'tex' : 'col') + '-' + (m.alphaTest > 0 ? 'at' : 'op');
      return { mat: m, u };
    },

    findChunkPropsNear(cx, cz, filterFn) {
      if (!this.worldGen || !this.worldGen.chunk) return [];
      const cs = (window.MMO && window.MMO.WORLD && window.MMO.WORLD.chunk) || 64;
      const chX = Math.floor(cx / cs), chZ = Math.floor(cz / cs);
      const out = [];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const pcx = chX + dx, pcz = chZ + dz;
          const ch = this.worldGen.chunk(pcx, pcz);
          if (!ch || !ch.props) continue;
          for (let i = 0; i < ch.props.length; i++) {
            const p = ch.props[i];
            if (p._sliced || !SLICEABLE[p.t]) continue;
            if (filterFn(p, ch, pcx, pcz)) out.push({ p, ch, pcx, pcz });
          }
        }
      }
      return out;
    },

    markPropHidden(entry, hide) {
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

    forceRewindOldestSliced() {
      const S = this._super;
      if (!S || !S.slicedProps.length) return;
      let idx = S.slicedProps.findIndex(sp => sp.age > 2.2);
      if (idx < 0) idx = 0;
      const sp = S.slicedProps.splice(idx, 1)[0];
      if (sp.botMesh && sp.botMesh.parent) sp.botMesh.parent.remove(sp.botMesh);
      if (sp.topPivot && sp.topPivot.parent) sp.topPivot.parent.remove(sp.topPivot);
      if (sp.botMat) sp.botMat.dispose();
      if (sp.topMat) sp.topMat.dispose();
      this.markPropHidden(sp.entry, false);
    },

    sliceProp(entry, cutDirWorld, seamHex) {
      const S = this._super;
      if (!S || !this.propInst) return;
      const { p } = entry;
      const pk = this.propKeyFor ? this.propKeyFor(p) : p.t;
      const inst = this.propInst[pk];
      if (!inst || !inst.geometry) return;

      const cap = this.isSuperLite() ? 4 : 10;
      while (S.slicedProps.length >= cap) this.forceRewindOldestSliced();

      this.markPropHidden(entry, true);

      const isWood = !!WOOD_PROPS[p.t];
      const interiorHex = isWood ? 0x6c4824 : 0x3f3c42;

      // Zone tint matching buildPropChunkBlock so sliced halves don't pop colors
      if (!this._propTints && this.propTintTables) this._propTints = this.propTintTables();
      const T = this._propTints;
      const zid = (this.worldGen && this.worldGen.zones && this.worldGen.zones[p.zone]) ? this.worldGen.zones[p.zone].id : 0;
      const tintHex = (T && ((T.byZone[zid] && T.byZone[zid][p.t]) || T.def[p.t])) || 0xffffff;
      const tintScale = 0.86 + p.c * 0.28;

      if (!inst.geometry.boundingBox) inst.geometry.computeBoundingBox();
      const bb = inst.geometry.boundingBox;
      const propH = Math.max(1.2, bb.max.y - bb.min.y);
      const cutY = bb.min.y + propH * (isWood ? 0.36 : 0.44);

      // Transform world diagonal slash plane into prop local coordinates
      // Diagonal cut normal tilts ~32° from vertical perpendicular to slash forward direction
      const slashRight = new THREE.Vector3(-cutDirWorld.z, 0, cutDirWorld.x).normalize();
      const worldN = new THREE.Vector3(slashRight.x * 0.52, 0.854, slashRight.z * 0.52).normalize();
      const localN = worldN.clone().applyAxisAngle(_up, -p.r).normalize();
      const cutD = localN.y * cutY;

      const bot = this.makeSliceMat(inst.material, pk, -1.0, seamHex, interiorHex);
      const top = this.makeSliceMat(inst.material, pk, 1.0, seamHex, interiorHex);
      [bot, top].forEach((pair) => {
        pair.u.uCutN.value.copy(localN);
        pair.u.uCutD.value = cutD;
        // Soften zone tint on textured GLB models (matches mmo_envmodels tint mix)
        if (T) {
          _c.setHex(tintHex).multiplyScalar(tintScale);
          pair.mat.color.lerp(_c, pk.indexOf('env_') === 0 ? 0.35 : 0.9);
        }
      });

      const botMesh = new THREE.Mesh(inst.geometry, bot.mat);
      botMesh.position.set(p.x, 0, p.z);
      botMesh.rotation.y = p.r;
      botMesh.scale.setScalar(p.s);
      botMesh.castShadow = inst.castShadow;
      botMesh.receiveShadow = false;
      this.scene.add(botMesh);

      // Pivot at cut point (p.x, cutY * p.s, p.z) so tilting topples cleanly around seam
      const topPivot = new THREE.Group();
      topPivot.position.set(p.x, cutY * p.s, p.z);
      topPivot.rotation.order = 'YXZ';
      topPivot.rotation.y = p.r;
      topPivot.scale.setScalar(p.s);
      const topMesh = new THREE.Mesh(inst.geometry, top.mat);
      topMesh.position.set(0, -cutY, 0);
      topMesh.castShadow = inst.castShadow;
      topMesh.receiveShadow = false;
      topPivot.add(topMesh);
      this.scene.add(topPivot);

      // Slide tangent down the diagonal plane so upper half slips off before toppling
      const slideDir = new THREE.Vector3(
        cutDirWorld.x * 0.5 + slashRight.x * 0.86,
        -0.55,
        cutDirWorld.z * 0.5 + slashRight.z * 0.86
      ).normalize();
      const fallAxis = cutDirWorld.clone().normalize();

      this.spawnDebrisBurst(p.x, p.z, this.isSuperLite() ? 4 : 8, 6.0, isWood ? 0x7a502c : 0x7e7a74, {
        startY: cutY * p.s, up: 4.5, scale: 0.65, spread: 0.4, life: 1.6
      });

      S.slicedProps.push({
        entry, botMesh, topPivot,
        botMat: bot.mat, topMat: top.mat, botU: bot.u, topU: top.u,
        baseX: p.x, baseY: cutY * p.s, baseZ: p.z, baseRotY: p.r,
        slideDir, fallAxis,
        x: p.x, y: cutY * p.s, z: p.z,
        vx: 0, vy: 0, vz: 0,
        tilt: 0, vTilt: 0, bounced: false, sleeping: false,
        age: 0,
        rewindAt: this.isSuperLite() ? 11.5 : 15.5,
        rewindDur: 0.85,
        startRewind: null
      });
    },

    slicePropsInCorridor(origin, dir, length, halfWidth, seamHex) {
      const fwd = new THREE.Vector3(dir.x, 0, dir.z).normalize();
      const hitCenter = _v.copy(origin).addScaledVector(fwd, length * 0.5);
      const candidates = this.findChunkPropsNear(hitCenter.x, hitCenter.z, (p) => {
        if (this.isInTownSafeZone && this.isInTownSafeZone(p)) return false;
        const dx = p.x - origin.x, dz = p.z - origin.z;
        const along = dx * fwd.x + dz * fwd.z;
        const across = Math.abs(dx * -fwd.z + dz * fwd.x);
        return along >= -1.0 && along <= length && across <= halfWidth;
      });
      candidates.sort((a, b) => Math.hypot(a.p.x - origin.x, a.p.z - origin.z) - Math.hypot(b.p.x - origin.x, b.p.z - origin.z));
      const maxHit = this.isSuperLite() ? 4 : 8;
      for (let i = 0; i < Math.min(candidates.length, maxHit); i++) {
        this.sliceProp(candidates[i], fwd, seamHex);
      }
      return Math.min(candidates.length, maxHit);
    },

    shatterPropsInRadius(center, radius, seamHex) {
      const candidates = this.findChunkPropsNear(center.x, center.z, (p) => {
        if (this.isInTownSafeZone && this.isInTownSafeZone(p)) return false;
        return Math.hypot(p.x - center.x, p.z - center.z) <= radius;
      });
      candidates.sort((a, b) => Math.hypot(a.p.x - center.x, a.p.z - center.z) - Math.hypot(b.p.x - center.x, b.p.z - center.z));
      const maxHit = this.isSuperLite() ? 4 : 9;
      for (let i = 0; i < Math.min(candidates.length, maxHit); i++) {
        const entry = candidates[i];
        const dir = new THREE.Vector3(entry.p.x - center.x, 0, entry.p.z - center.z);
        if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
        this.sliceProp(entry, dir.normalize(), seamHex);
      }
    },

    // =========================================================================
    // 4 Class-Signature Super Spells + Dual Convergence
    // =========================================================================
    triggerSuperSpell(ent, local, forceCls) {
      const S = this._super;
      if (!S || !ent || !ent.pos) return;
      const cls = forceCls || ent.classId || 'vanguard';
      const fwd = new THREE.Vector3(Math.sin(ent.yaw || 0), 0, Math.cos(ent.yaw || 0)).normalize();
      const alphaScale = local ? 1.0 : 0.55;
      const lite = this.isSuperLite();

      if (cls === 'vanguard') {
        // ---- VANGUARD: SOVEREIGN CLEAVE (3-beat diagonal anime slash + sliced forest) ----
        const origin = ent.pos.clone();
        const yaw = ent.yaw || 0;
        const slashMid = origin.clone().addScaledVector(fwd, 9.5);
        const gy = this.superGroundY(slashMid.x, slashMid.z);

        // Beat 1 (0.00s): Razor diagonal telegraph line across cast corridor
        const teleGeo = new THREE.PlaneGeometry(0.18, 22);
        const teleMat = new THREE.MeshBasicMaterial({
          color: 0xfff0a8, transparent: true, opacity: 0.95 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        teleMat.userData.noTerrain = true;
        const teleMesh = new THREE.Mesh(teleGeo, teleMat);
        teleMesh.position.set(slashMid.x, gy + 2.4, slashMid.z);
        teleMesh.rotation.order = 'YXZ';
        teleMesh.rotation.y = yaw;
        teleMesh.rotation.x = Math.PI * 0.5;
        teleMesh.rotation.z = 0.55;
        teleMesh.renderOrder = 18;
        this.scene.add(teleMesh);

        // Beat 2 (0.11s): Sweeping golden crescent wave + ground gouge + sliced props
        const cleaveMat = new THREE.ShaderMaterial({
          uniforms: {
            uProg: { value: 0 },
            uAlpha: { value: 0 },
            uColA: { value: new THREE.Color(0xf6b93b) },
            uColB: { value: new THREE.Color(0xfffbe0) }
          },
          vertexShader: SIMPLE_VERT,
          fragmentShader: CLEAVE_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        cleaveMat.userData.noTerrain = true;
        const cleaveMesh = new THREE.Mesh(S.cleaveGeo, cleaveMat);
        cleaveMesh.position.set(origin.x + fwd.x * 2.5, this.superGroundY(origin.x, origin.z) + 2.2, origin.z + fwd.z * 2.5);
        cleaveMesh.rotation.order = 'YXZ';
        cleaveMesh.rotation.y = yaw;
        cleaveMesh.rotation.x = -Math.PI * 0.42;
        cleaveMesh.rotation.z = 0.56;
        cleaveMesh.renderOrder = 19;
        this.scene.add(cleaveMesh);
        S.cleaves.push({
          mesh: cleaveMesh, mat: cleaveMat, origin: origin.clone(), fwd: fwd.clone(),
          age: -0.10, dur: 0.65, alphaScale
        });

        let fired = false;
        S.timelines.push({
          age: 0, dur: 0.25,
          tick: (t) => {
            teleMat.opacity = Math.max(0, (1 - t / 0.16) * 0.95) * alphaScale;
            if (!fired && t >= 0.11) {
              fired = true;
              if (teleMesh.parent) teleMesh.parent.remove(teleMesh);
              teleGeo.dispose(); teleMat.dispose();
              this.spawnGroundGouge(slashMid, { yaw, width: 3.4, length: 22, color: 0xffc845, dur: 7.5 });
              this.slicePropsInCorridor(origin, fwd, 23, 5.2, 0xffc94a);
              if (this.vfxShock) this.vfxShock(_v.set(slashMid.x, 0, slashMid.z), 9.5, 2.8, 0xf3c86b, 0xffffff, { r0: 1.0, dur: 0.55 });
              if (this.vfxSparks) this.vfxSparks(_v.set(slashMid.x, 1.8, slashMid.z), lite ? 24 : 50, { dir: fwd, cone: 0.65, cols: [0xf3c86b, 0xffffff], speed: [8, 22], life: [0.3, 0.7], grav: 6, width: 0.05 });
              if (local) {
                this.damageEnemiesInCone && this.damageEnemiesInCone(origin, fwd, 20, 0.52, Math.round(this.getWeaponStats().dmg * 0.55), true, ent);
                this.triggerImpact && this.triggerImpact(0.7, 0.055);
                this.screenShake = Math.max(this.screenShake || 0, 0.48);
              }
            }
          }
        });
      } else if (cls === 'berserker') {
        // ---- BERSERKER: CATACLYSM ERUPTION (Sky Seal + Cel-Shaded Billowing Fireball) ----
        const center = ent.pos.clone().addScaledVector(fwd, 10.5);
        this.spawnSkyMagicCircles(center, {
          color: 0xff5522, accent: 0xffd56b, layers: lite ? 2 : 3, radius: 9.2, heightScale: 0.9, dur: 2.4, alphaScale
        });
        if (local) this.setSuperSkyTint(0x6e2412, 0x200a08, 0x451810, 1.35);

        let boom = false;
        S.timelines.push({
          age: 0, dur: 0.6,
          tick: (t) => {
            if (!boom && t >= 0.44) {
              boom = true;
              this.spawnCelExplosion(center, { radius: 6.8, alphaScale, coreCol: 0xfff5c0, midCol: 0xff5a18, darkCol: 0x3b1f18 });
              this.spawnGroundGouge(center, { radial: true, width: 14, length: 14, color: 0xff4a18, dur: 8.0 });
              this.shatterPropsInRadius(center, 11.5, 0xff5a18);
              if (local) {
                this.damageEnemiesInRadius && this.damageEnemiesInRadius(center, 10.0, Math.round(this.getWeaponStats().dmg * 0.55), true, ent);
                this.screenShake = Math.max(this.screenShake || 0, 0.58);
              }
            }
          }
        });
      } else if (cls === 'arcanist') {
        // ---- ARCANIST: CHRONO SINGULARITY (Black Hole + Lensing Ring + GPU Spaghettified Forest) ----
        const center = ent.pos.clone().addScaledVector(fwd, 9.0);
        const gy = this.superGroundY(center.x, center.z);
        const group = new THREE.Group();
        group.position.set(center.x, gy + 3.6, center.z);

        const coreMat = new THREE.MeshBasicMaterial({ color: 0x04020a, fog: false });
        coreMat.userData.noTerrain = true;
        const coreMesh = new THREE.Mesh(S.bhSphereGeo, coreMat);
        coreMesh.scale.setScalar(1.45);
        coreMesh.renderOrder = 15;

        const lensMat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: alphaScale },
            uColA: { value: new THREE.Color(0x9b51ff) }, uColB: { value: new THREE.Color(0xffffff) }
          },
          vertexShader: SIMPLE_VERT, fragmentShader: BH_RING_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false
        });
        lensMat.userData.noTerrain = true;
        const lensMesh = new THREE.Mesh(S.bhSphereGeo, lensMat);
        lensMesh.scale.setScalar(2.15);
        lensMesh.renderOrder = 16;

        const ringMat = new THREE.MeshBasicMaterial({
          map: S.magicTex, color: new THREE.Color(0xc588ff), transparent: true, opacity: 0.92 * alphaScale,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        ringMat.userData.noTerrain = true;
        const ringMesh = new THREE.Mesh(S.discGeo, ringMat);
        ringMesh.scale.setScalar(6.8);
        ringMesh.rotation.set(0.28, 0, -0.22);
        ringMesh.renderOrder = 17;

        group.add(coreMesh); group.add(lensMesh); group.add(ringMesh);
        this.scene.add(group);

        if (local) this.setSuperSkyTint(0x2d184d, 0x0b051c, 0x1e1138, 3.3);
        const vortexRef = { x: center.x, y: gy + 3.6, z: center.z, mode: 1, active: true };
        this.spawnDebrisBurst(center.x, center.z, lite ? 12 : 28, 7.0, 0x8b67b5, { spread: 8.5, up: 4.0, scale: 0.7, life: 3.4, vortex: vortexRef });
        this.spawnFloatingRunes(center.x, center.z, 6.8, 1.5, 6.0, lite ? 12 : 24, 0xd8a8ff);

        S.blackHoles.push({
          group, coreMat, lensMat, ringMesh, ringMat, vortexRef,
          cx: center.x, cy: 3.6, cz: center.z,
          radius: 24.0, age: 0, dur: 3.6, nextPulse: 0.55, ent, local, alphaScale
        });
      } else if (cls === 'ranger') {
        // ---- RANGER: TEMPEST SOVEREIGN (Cyan Sky Seals + Supercell Cloud + Tornado + Gale Forest) ----
        const center = ent.pos.clone().addScaledVector(fwd, 8.5);
        this.spawnSkyMagicCircles(center, {
          color: 0x38f2b8, accent: 0x99ffff, layers: lite ? 2 : 3, radius: 9.2, heightScale: 0.85, dur: 2.8, alphaScale
        });
        if (local) this.setSuperSkyTint(0x2a3b4e, 0x141d2b, 0x263547, 3.8);

        const cloudMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
          vertexShader: SIMPLE_VERT, fragmentShader: CLOUD_FRAG,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        cloudMat.userData.noTerrain = true;
        const cloudMesh = new THREE.Mesh(S.discGeo, cloudMat);
        cloudMesh.scale.setScalar(26);
        cloudMesh.renderOrder = 15;
        this.scene.add(cloudMesh);

        const funMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uRise: { value: 0.05 }, uAlpha: { value: 0 } },
          vertexShader: TORNADO_VERT, fragmentShader: TORNADO_FRAG,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        funMat.userData.noTerrain = true;
        const funMesh = new THREE.Mesh(S.tornadoGeo, funMat);
        funMesh.renderOrder = 16;
        this.scene.add(funMesh);

        const vortexRef = { x: center.x, y: 4.0, z: center.z, mode: 2, active: true };
        this.spawnDebrisBurst(center.x, center.z, lite ? 12 : 28, 7.5, 0x4ca864, { spread: 6.5, up: 7.0, scale: 0.6, life: 4.0, vortex: vortexRef });
        this.spawnFloatingRunes(center.x, center.z, 5.2, 1.5, 16.0, lite ? 14 : 26, 0x80ffe0);

        S.tornadoes.push({
          cloudMesh, cloudMat, funMesh, funMat, vortexRef,
          x: center.x, z: center.z, vx: fwd.x * 2.8, vz: fwd.z * 2.8,
          age: 0, dur: 4.2, nextTick: 0.6, ent, local, alphaScale
        });
      }
    },

    triggerDualSuper(mid) {
      if (!this._super || !mid) return;
      const lite = this.isSuperLite();
      this.spawnSkyMagicCircles(mid, {
        color: 0x7fe3ff, accent: 0xffd56b, layers: lite ? 2 : 3, radius: 14.0, heightScale: 1.18, dur: 2.8
      });
      this.setSuperSkyTint(0x202752, 0x090c22, 0x181f42, 1.75);
    },

    // =========================================================================
    // Per-frame Simulation & Shared Pool Uploads
    // =========================================================================
    updateSuperSpells(dt) {
      const S = this._super;
      if (!S) return;
      const nowT = performance.now() / 1000;

      // Smooth sky tint decay (read by mmo_sky.js applyDayNight)
      const st = this._superSkyTint;
      if (st) {
        if (st.timer > 0) st.timer = Math.max(0, st.timer - dt);
        const goal = st.timer > 0 ? st.target : 0;
        st.strength += (goal - st.strength) * Math.min(1, dt * (goal > st.strength ? 6.0 : 2.5));
      }

      // 1. Short timelines (Vanguard slash beat, Berserker drop)
      for (let i = S.timelines.length - 1; i >= 0; i--) {
        const tl = S.timelines[i];
        tl.age += dt;
        tl.tick(tl.age);
        if (tl.age >= tl.dur) S.timelines.splice(i, 1);
      }

      // 2. Sky-High Stacked Magic Circles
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

      // 3. Sweeping Cleaves
      for (let i = S.cleaves.length - 1; i >= 0; i--) {
        const cl = S.cleaves[i];
        cl.age += dt;
        if (cl.age < 0) continue;
        const u = Math.min(1, cl.age / cl.dur);
        const travel = 21.0 * (1 - Math.pow(1 - u, 2.2));
        const px = cl.origin.x + cl.fwd.x * (2.5 + travel);
        const pz = cl.origin.z + cl.fwd.z * (2.5 + travel);
        cl.mesh.position.set(px, this.superGroundY(px, pz) + 2.1, pz);
        cl.mesh.scale.set(0.95 + u * 0.45, 1.0 - u * 0.25, 1);
        cl.mat.uniforms.uProg.value = u;
        cl.mat.uniforms.uAlpha.value = Math.sin(u * Math.PI) * 1.15 * cl.alphaScale;
        if (cl.age >= cl.dur) {
          if (cl.mesh.parent) cl.mesh.parent.remove(cl.mesh);
          cl.mat.dispose();
          S.cleaves.splice(i, 1);
        }
      }

      // 4. Ground Gouge Decals
      for (let i = S.gouges.length - 1; i >= 0; i--) {
        const g = S.gouges[i];
        g.age += dt;
        const u = g.age / g.dur;
        g.mat.uniforms.uHeat.value = Math.exp(-g.age * 0.75);
        g.mat.uniforms.uAlpha.value = u > 0.7 ? Math.max(0, 1 - (u - 0.7) / 0.3) : Math.min(1, g.age / 0.15);
        if (g.age >= g.dur) {
          if (g.mesh.parent) g.mesh.parent.remove(g.mesh);
          g.mat.dispose();
          S.gouges.splice(i, 1);
        }
      }

      // 5. Cel-Shaded Fireball Puffs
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

      // 6. Black Holes & Tornadoes (also drives shared GPU CR_ENV_VORTEX)
      let vortexPos = null;
      for (let i = S.blackHoles.length - 1; i >= 0; i--) {
        const bh = S.blackHoles[i];
        bh.age += dt;
        const u = Math.min(1, bh.age / bh.dur);
        const env = (u < 0.12 ? u / 0.12 : (u > 0.85 ? (1 - u) / 0.15 : 1.0));
        const gy = this.superGroundY(bh.cx, bh.cz);
        bh.group.position.set(bh.cx, gy + bh.cy, bh.cz);
        bh.group.scale.setScalar(0.35 + 0.65 * Math.min(1, bh.age / 0.25));
        bh.ringMesh.rotation.z += dt * 1.9;
        bh.lensMat.uniforms.uTime.value = nowT;
        bh.lensMat.uniforms.uAlpha.value = env * bh.alphaScale;
        bh.ringMat.opacity = env * 0.92 * bh.alphaScale;
        vortexPos = { x: bh.cx, y: gy + bh.cy, z: bh.cz, r: bh.radius, str: env, swirl: 0.85, mode: 1 };

        // Gentle crowd pull on non-bosses + balanced periodic ticks
        bh.nextPulse -= dt;
        if (this.monsters) {
          for (let mi = 0; mi < this.monsters.length; mi++) {
            const m = this.monsters[mi];
            if (!m || m.dead || !m.pos || m.isBoss) continue;
            const dx = bh.cx - m.pos.x, dz = bh.cz - m.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.8 && d < 12.5) {
              const pull = (1 - d / 12.5) * 4.5 * dt * env;
              m.pos.x += (dx / d) * pull;
              m.pos.z += (dz / d) * pull;
            }
          }
        }
        if (bh.nextPulse <= 0) {
          bh.nextPulse = 0.72;
          if (bh.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(new THREE.Vector3(bh.cx, 0, bh.cz), 9.0, Math.round(this.getWeaponStats().dmg * 0.18), false, bh.ent);
          }
        }
        if (bh.age >= bh.dur) {
          bh.vortexRef.active = false;
          if (this.vfxShock) this.vfxShock(_v.set(bh.cx, 0, bh.cz), 11, 3.2, 0xb266ff, 0xffffff, { r0: 0.6, dur: 0.55 });
          if (bh.group.parent) bh.group.parent.remove(bh.group);
          bh.coreMat.dispose(); bh.lensMat.dispose(); bh.ringMat.dispose();
          S.blackHoles.splice(i, 1);
        }
      }

      for (let i = S.tornadoes.length - 1; i >= 0; i--) {
        const tn = S.tornadoes[i];
        tn.age += dt;
        const u = Math.min(1, tn.age / tn.dur);
        tn.x += tn.vx * dt;
        tn.z += tn.vz * dt;
        tn.vortexRef.x = tn.x; tn.vortexRef.z = tn.z;
        const gy = this.superGroundY(tn.x, tn.z);
        const rise = Math.min(1, Math.max(0.05, (tn.age - 0.25) / 0.5));
        const fade = u > 0.82 ? Math.max(0, (1 - u) / 0.18) : Math.min(1, tn.age / 0.35);
        tn.cloudMesh.position.set(tn.x, gy + 15.8, tn.z);
        tn.cloudMat.uniforms.uTime.value = nowT;
        tn.cloudMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        tn.funMesh.position.set(tn.x, gy + 0.15, tn.z);
        tn.funMat.uniforms.uTime.value = nowT;
        tn.funMat.uniforms.uRise.value = rise;
        tn.funMat.uniforms.uAlpha.value = fade * tn.alphaScale;
        if (!vortexPos) vortexPos = { x: tn.x, y: gy + 5.0, z: tn.z, r: 26.0, str: fade * rise, swirl: 1.0, mode: 2 };

        tn.nextTick -= dt;
        if (tn.nextTick <= 0) {
          tn.nextTick = 0.65;
          if (tn.local && this.damageEnemiesInRadius) {
            this.damageEnemiesInRadius(new THREE.Vector3(tn.x, 0, tn.z), 7.5, Math.round(this.getWeaponStats().dmg * 0.16), false, tn.ent);
          }
          if (this.ccArea) this.ccArea(new THREE.Vector3(tn.x, 0, tn.z), 7.0, 'launch', { vy: 4.5 }, tn.ent);
        }
        if (tn.age >= tn.dur) {
          tn.vortexRef.active = false;
          if (tn.cloudMesh.parent) tn.cloudMesh.parent.remove(tn.cloudMesh);
          if (tn.funMesh.parent) tn.funMesh.parent.remove(tn.funMesh);
          tn.cloudMat.dispose(); tn.funMat.dispose();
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

      // 7. Sliced Props (3-phase anime slide -> ballistic drop -> sleep -> Chrono-Rewind)
      for (let i = S.slicedProps.length - 1; i >= 0; i--) {
        const sp = S.slicedProps[i];
        sp.age += dt;
        if (sp.age < 0.25) {
          // Beat 1: glowing seam tension pause
          const g = 1.0 + 0.5 * Math.sin(sp.age * 45);
          sp.botU.uSeamGlow.value = g;
          sp.topU.uSeamGlow.value = g;
        } else if (sp.age < sp.rewindAt) {
          const cool = Math.max(0, 1 - (sp.age - 0.25) / 1.4);
          sp.botU.uSeamGlow.value = cool;
          sp.topU.uSeamGlow.value = cool;
          if (!sp.sleeping) {
            if (sp.age < 0.62) {
              // Beat 2: slide cleanly down the diagonal slash face
              const slideSpd = 2.6;
              sp.vx = sp.slideDir.x * slideSpd;
              sp.vy = sp.slideDir.y * slideSpd;
              sp.vz = sp.slideDir.z * slideSpd;
            } else {
              sp.vy -= 19.5 * dt;
            }
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.z += sp.vz * dt;
            sp.tilt = Math.min(1.22, sp.tilt + 1.45 * dt);
            if (sp.y <= 0.18) {
              sp.y = 0.18;
              if (!sp.bounced && Math.abs(sp.vy) > 2.2) {
                sp.vy = Math.abs(sp.vy) * 0.24;
                sp.vx *= 0.45; sp.vz *= 0.45;
                sp.bounced = true;
              } else {
                sp.vx = sp.vy = sp.vz = 0;
                sp.sleeping = true;
              }
            }
            sp.topPivot.position.set(sp.x, sp.y, sp.z);
            sp.topPivot.rotation.set(0, sp.baseRotY, 0);
            sp.topPivot.rotateOnWorldAxis(sp.fallAxis, sp.tilt);
          }
        } else {
          // Chrono-Rewind back into original upright silhouette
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
          sp.botU.uRewindGlow.value = glow;
          sp.topU.uRewindGlow.value = glow;
          if (rk >= 1) {
            if (sp.botMesh.parent) sp.botMesh.parent.remove(sp.botMesh);
            if (sp.topPivot.parent) sp.topPivot.parent.remove(sp.topPivot);
            sp.botMat.dispose(); sp.topMat.dispose();
            this.markPropHidden(sp.entry, false);
            S.slicedProps.splice(i, 1);
          }
        }
      }

      // 8. Upload Shared 1-Draw-Call Debris Pool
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
        if (d.y < gy + 0.16 * d.s) {
          d.y = gy + 0.16 * d.s;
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

      // 9. Upload Shared 1-Draw-Call Floating Runes Pool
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
          font:600 12px/1.35 'Inter',sans-serif;color:#eef3ff;backdrop-filter:blur(6px);max-width:260px}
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
          <button data-sp="vanguard">1. Vanguard Cleave</button>
          <button data-sp="berserker">2. Berserker Cataclysm</button>
          <button data-sp="arcanist">3. Arcanist Black Hole</button>
          <button data-sp="ranger">4. Ranger Tornado</button>
          <button data-sp="dual">5. Dual Sky Seal</button>
        </div>
        <div class="sl-row">
          <button id="sl-tier">Tier: FULL</button>
          <button id="sl-spot">Next Glade</button>
          <button id="sl-rewind">Rewind All</button>
        </div>
        <div class="sl-stat" id="sl-stat">Waiting for forest...</div>`;
      document.body.appendChild(bar);

      const glades = [
        { x: 64, z: -86, yaw: -0.45 },
        { x: -18, z: -92, yaw: 0.15 },
        { x: 92, z: -62, yaw: 0.35 }
      ];
      let gIdx = 0;

      const moveToGlade = () => {
        if (!this.player || !this.worldGen) return;
        const g = glades[gIdx % glades.length];
        this.player.pos.set(g.x, 0, g.z);
        this.player.yaw = g.yaw;
        this.cameraYaw = g.yaw + Math.PI;
        this.cameraPitch = 0.28;
        this.cameraZoom = 14.5;
        if (this.updatePropStreaming) this.updatePropStreaming(true);
      };

      const updateStat = () => {
        const S = this._super || {};
        const mode = this.isSuperLite() ? 'LITE' : 'FULL';
        const btn = document.getElementById('sl-tier');
        if (btn) btn.textContent = 'Tier: ' + mode;
        const el = document.getElementById('sl-stat');
        if (el) {
          el.textContent = `${mode} | ${this._slFps || '--'} fps | sliced:${(S.slicedProps || []).length} deb:${(S.debItems || []).length}`;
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
          while (this._super && this._super.slicedProps.length) this.forceRewindOldestSliced();
          updateStat();
        },
        getState: () => {
          const S = this._super || {};
          return {
            fps: this._slFps || 0,
            mode: this.isSuperLite() ? 'LITE' : 'FULL',
            sliced: (S.slicedProps || []).length,
            debris: (S.debItems || []).length,
            runes: (S.runeItems || []).length,
            puffs: (S.puffs || []).length,
            blackHoles: (S.blackHoles || []).length,
            tornadoes: (S.tornadoes || []).length,
            skyCircles: (S.skyCircles || []).length,
            vortex: window.CR_ENV_VORTEX ? window.CR_ENV_VORTEX.uVortexCfg.value.toArray() : null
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
