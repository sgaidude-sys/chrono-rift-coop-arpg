/* =============================================================================
 * Chrono-Rift — anime regalia & restrained gear flair
 *
 *  • Crafted anime-shaded cosmetics (wings, crowns, capes): zero full-mesh
 *    neon wash. Uses window.makeAnimeMaterial for 2-step cel shadows, crisp
 *    indigo shadow tinting, and metallic specular highlights on gold/steel.
 *  • Wings (4 styles): Valkyrie Seraph, Abyssal Dragon Pinions, Chrono-Valkyrie
 *    Blade-Wings (sculpted sword feathers), and Eclipse Raven Plumes (layered
 *    painted feathers) — each anchored to a sculpted back-harness crest.
 *  • Crowns (4 styles): Ashenvale Sovereign Crown, Valkyrie Winged Diadem,
 *    Fallen Archon Horned Crown, and Celestial Filigree Halo — properly seated
 *    and head-tracked (never spinning like arcade pickups).
 *  • Capes (4 styles): Royal Commander Mantle, Shadow Swallowtail Cloak,
 *    Valkyrie Ivory Mantle, and Ashen Nomad Battle-Cloak — 512x512 painted
 *    cel-pleat cloth with custom alpha-cut hems, sculpted shoulder brooches,
 *    collar gorget, and velocity + turn-reactive cloth physics.
 *  • Co-op: selected cosmetic IDs and gear rarities sync cleanly to partners.
 *
 *  Downloaded base models (Sketchfab, licensed under CC BY 4.0 / Standard):
 *   - "Ultra low poly angel wings (Animated)" and "Low Poly Demon Wings (animated)" by Leonardo Carvalho
 *   - "Low-poly Fantasy Crown" by Levi Zacharias
 * ============================================================================= */
(function () {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const RIDX = {}; const RCOL = {};
  M.RARITIES.forEach((r, i) => { RIDX[r.id] = i; RCOL[r.id] = new THREE.Color(r.color).getHex(); });
  const R_RARE = RIDX.rare, R_EPIC = RIDX.epic, R_LEG = RIDX.legendary, R_MYTH = RIDX.mythic;
  const RID = M.RARITIES.map(r => r.id);
  const ARMOR_SLOTS = ['head', 'chest', 'hands', 'legs', 'feet'];

  // Gear effects level (Settings -> Comfort): tasteful craftsmanship by default
  const GFX_LV = {
    full: { tint: 1, em: 1, spark: 1, aura: 1, ring: true },
    subtle: { tint: 0.35, em: 0.4, spark: 0.2, aura: 0.25, ring: false },
    off: { tint: 0, em: 0, spark: 0, aura: 0, ring: false }
  };
  let FXL = 'subtle';
  try { const v = localStorage.getItem('cr_gearfx'); if (GFX_LV[v]) FXL = v; } catch (e) { /* default */ }
  const gfx = () => GFX_LV[FXL];
  const SKIP_MESH = /^(Eyes|Eyebrows|Hair_|Super[Hh]ero_)/;

  function meshSlot(n) {
    if (!n || SKIP_MESH.test(n)) return -1;
    if (/Helm|Horn|Hood|Hat|Crown|Halo|Plume/i.test(n)) return 0;
    if (/Belt|Legs/i.test(n)) return 3;
    if (/Feet|Boot/i.test(n)) return 4;
    if (/Arms|Bracer|Orb/i.test(n)) return 2;
    if (/Pauldron|Spike|Body|Cloak|Clasp|Quiver|Arrow|Fletch|Acc_/i.test(n)) return 1;
    return -1;
  }

  // ---- anime material factory -----------------------------------------------------------------
  function animeMat(hex, opts) {
    const o = opts || {};
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      map: o.map || null,
      roughness: o.roughness !== undefined ? o.roughness : (o.metal ? 0.38 : 0.78),
      metalness: o.metalness !== undefined ? o.metalness : (o.metal ? 0.46 : 0.08),
      emissive: o.emissive || 0x000000,
      emissiveIntensity: o.emissiveIntensity || 0,
      side: o.side || THREE.FrontSide,
      alphaTest: o.alphaTest || 0
    });
    if (window.makeAnimeMaterial) {
      window.makeAnimeMaterial(m, { preserveMetal: !!o.metal, noEmissiveCut: !!o.keepEm });
    }
    if (window.CR_HEROPBR && !o.keepEm && !o.emissive) window.CR_HEROPBR.dress(m, o.metal ? 'metal' : 'cloth');   // real metal and cloth (mmo_heropbr.js)
    return m;
  }

  const isLowFx = () =>
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (document.body && document.body.classList.contains('touch-ui')) ||
    new URLSearchParams(location.search).get('fx') === 'low';

  // Escalating Blacksmith Temper Weapon Glow Tiers (+3 Azure, +6 Arcane, +9 Solar, +12 Sovereign)
  const TEMPER_TIERS = [
    { tier: 0, min: 0, name: 'Forged Steel', colA: 0xd8e8ff, colB: 0xffffff, hex: '#cbd5e1' },
    { tier: 1, min: 3, name: 'Azure Frostfire', colA: 0x22d8ff, colB: 0xcbfaff, hex: '#3be8ff' },
    { tier: 2, min: 6, name: 'Arcane Storm', colA: 0xb244ff, colB: 0xf7b8ff, hex: '#c872ff' },
    { tier: 3, min: 9, name: 'Solar Infernal', colA: 0xff7b14, colB: 0xfff08a, hex: '#ff9d2e' },
    { tier: 4, min: 12, name: 'Sovereign Radiance', colA: 0xffbe2e, colB: 0x52f6ff, hex: '#ffe16b' }
  ];
  function temperTierFor(t) {
    const lv = Math.max(0, t | 0);
    if (lv >= 12) return TEMPER_TIERS[4];
    if (lv >= 9) return TEMPER_TIERS[3];
    if (lv >= 6) return TEMPER_TIERS[2];
    if (lv >= 3) return TEMPER_TIERS[1];
    return TEMPER_TIERS[0];
  }
  window.CR_TEMPER_TIERS = TEMPER_TIERS;
  window.CR_TEMPER_TIER_FOR = temperTierFor;

  // Local-space GPU sparkle/ember/rune cloud hugging the equipped weapon mesh (1 draw call, 0 JS allocs)
  function makeWeaponTemperParticles(holder, cfg, low) {
    if (!holder || !cfg || cfg.tier < 1) return null;
    // Measure exact weapon geometry bounds inside holder's local frame (ignore existing FX)
    const lb = new THREE.Box3();
    const tmpB = new THREE.Box3();
    holder.updateMatrixWorld(true);
    const invM = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    holder.traverse((c) => {
      if (!c.isMesh || !c.geometry || (c.userData && c.userData.flairFx)) return;
      if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
      if (!c.geometry.boundingBox) return;
      tmpB.copy(c.geometry.boundingBox);
      tmpB.applyMatrix4(c.matrixWorld).applyMatrix4(invM);
      lb.union(tmpB);
    });
    if (lb.isEmpty()) lb.set(new THREE.Vector3(-0.12, -0.1, -0.12), new THREE.Vector3(0.12, 0.95, 0.12));
    const sz = new THREE.Vector3(), ctr = new THREE.Vector3();
    lb.getSize(sz); lb.getCenter(ctr);
    const count = low ? (8 + cfg.tier * 2) : (16 + cfg.tier * 4);
    const P = new Float32Array(count * 3);
    const D = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const f = i / Math.max(1, count - 1);
      // Seed particles evenly along the weapon's length (biased toward blade/head away from grip)
      const s0 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s0 - Math.floor(s0);
      const s1 = Math.sin((i + 17) * 78.233) * 24634.6345;
      const r2 = s1 - Math.floor(s1);
      const s2 = Math.sin((i + 43) * 39.425) * 15731.7431;
      const r3 = s2 - Math.floor(s2);
      P[i * 3] = ctr.x + (r1 - 0.5) * Math.max(0.12, sz.x * 0.92);
      P[i * 3 + 1] = ctr.y + (f - 0.42) * Math.max(0.35, sz.y * 0.95);
      P[i * 3 + 2] = ctr.z + (r2 - 0.5) * Math.max(0.12, sz.z * 0.92);
      D[i * 4] = r3;
      D[i * 4 + 1] = 0.48 + r1 * 0.55 + cfg.tier * 0.08;
      D[i * 4 + 2] = 0.07 + r2 * 0.11 + cfg.tier * 0.015;
      D[i * 4 + 3] = r1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('aData', new THREE.BufferAttribute(D, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColA: { value: new THREE.Color(cfg.colA) },
        uColB: { value: new THREE.Color(cfg.colB) },
        uTier: { value: cfg.tier },
        uPSize: { value: Math.min(2, window.devicePixelRatio || 1) },
        uIntensity: { value: 1.0 }
      },
      vertexShader: `
        #include <common>
        uniform float uTime; uniform float uPSize; uniform float uTier; uniform float uIntensity;
        attribute vec4 aData;
        varying float vAlpha; varying float vMix;
        void main() {
          float ph = aData.x, spd = aData.y, rad = aData.z, sd = aData.w;
          float cyc = fract(uTime * spd + ph);
          float ang = uTime * (1.8 + uTier * 0.7) + ph * 6.2831;
          vec3 transformed = position;
          transformed.x += cos(ang) * rad * (0.45 + 0.55 * cyc);
          transformed.y += (cyc - 0.32) * (0.24 + uTier * 0.09);
          transformed.z += sin(ang) * rad * (0.45 + 0.55 * cyc);
          vMix = clamp(sd * 0.45 + cyc * 0.65, 0.0, 1.0);
          float twinkle = 0.65 + 0.35 * sin(uTime * 7.8 + ph * 29.0);
          vAlpha = sin(cyc * 3.14159) * twinkle * (0.76 + uTier * 0.06) * uIntensity;
          #include <project_vertex>
          gl_PointSize = clamp((7.5 + uTier * 2.4) * (0.55 + 0.55 * sin(cyc * 3.14159)) * uPSize / max(1.0, -mvPosition.z * 0.095), 2.5, 22.0);
        }`,
      fragmentShader: `
        uniform vec3 uColA; uniform vec3 uColB;
        varying float vAlpha; varying float vMix;
        void main() {
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float d = length(uv);
          if (d > 1.0 || vAlpha < 0.02) discard;
          // Crisp diamond-sparkle core + soft glowing halo
          float star = max(0.0, 1.0 - (abs(uv.x) + abs(uv.y)) * 0.95);
          float halo = pow(1.0 - d, 2.3);
          float shape = clamp(halo * 0.85 + star * 0.72, 0.0, 1.0);
          vec3 col = mix(uColA, uColB, clamp(vMix * 0.7 + star * 0.5, 0.0, 1.0));
          gl_FragColor = vec4(col * (1.05 + star * 0.45), clamp(shape * vAlpha, 0.0, 0.95));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 14;
    pts.frustumCulled = false;
    pts.userData.flairFx = true;
    pts.userData.temperFx = true;
    holder.add(pts);
    return pts;
  }

  // Additive glowing energy contour sheath tightly hugging the exact weapon mesh silhouette (1 draw call per weapon!)
  function makeWeaponGlowShell(holder, cfg, low) {
    if (!holder || !cfg || cfg.tier < 1) return null;
    const shellU = {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(cfg.colA) },
      uColB: { value: new THREE.Color(cfg.colB) },
      uTier: { value: cfg.tier },
      uExpand: { value: 0.012 + cfg.tier * 0.0045 },
      uIntensity: { value: 1.0 }
    };
    const shellMat = new THREE.ShaderMaterial({
      uniforms: shellU,
      vertexShader: `
        #include <common>
        uniform float uTime; uniform float uTier; uniform float uExpand;
        varying vec3 vLocalP; varying vec3 vNormV; varying vec3 vViewV;
        void main() {
          vLocalP = position;
          float wobble = 1.0 + 0.18 * sin(position.y * 16.0 - uTime * (4.0 + uTier * 1.4));
          vec3 transformed = position + normalize(normal + vec3(1e-5)) * (uExpand * wobble);
          #include <project_vertex>
          vNormV = normalize(normalMatrix * normal);
          vViewV = normalize(-mvPosition.xyz);
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform float uTier; uniform float uIntensity;
        varying vec3 vLocalP; varying vec3 vNormV; varying vec3 vViewV;
        void main() {
          float ndv = clamp(abs(dot(normalize(vNormV), normalize(vViewV))), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 1.35);
          float spd = 3.2 + uTier * 1.35;
          float wave = 0.5 + 0.5 * sin(vLocalP.y * 15.0 + vLocalP.x * 9.0 - uTime * spd);
          float crackle = 0.5 + 0.5 * sin(vLocalP.y * 31.0 - vLocalP.z * 19.0 + uTime * spd * 1.6);
          float energy = clamp(wave * 0.62 + crackle * 0.38, 0.0, 1.0);
          vec3 col = mix(uColA, uColB, clamp(rim * 0.32 + energy * 0.34, 0.0, 0.72));
          if (uTier > 3.5) {
            float dual = 0.5 + 0.5 * sin(uTime * 4.2 + vLocalP.y * 10.0);
            col = mix(uColA, uColB, clamp(dual * 0.85, 0.0, 1.0));
          }
          float a = (0.26 + rim * 0.68) * (0.68 + 0.32 * energy) * (0.58 + uTier * 0.10) * uIntensity;
          gl_FragColor = vec4(col * (1.05 + uTier * 0.10), clamp(a, 0.0, 0.90));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const grp = new THREE.Group();
    grp.userData.flairFx = true;
    grp.userData.temperFx = true;
    grp.userData.shellU = shellU;
    holder.updateMatrixWorld(true);
    const invM = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    const relM = new THREE.Matrix4();
    let meshCount = 0;
    holder.traverse((c) => {
      if (!c.isMesh || !c.geometry || (c.userData && c.userData.flairFx)) return;
      if (low && meshCount >= 2) return;
      const sm = new THREE.Mesh(c.geometry, shellMat);
      relM.multiplyMatrices(invM, c.matrixWorld);
      relM.decompose(sm.position, sm.quaternion, sm.scale);
      sm.renderOrder = 13;
      sm.frustumCulled = false;
      sm.userData.flairFx = true;
      grp.add(sm);
      meshCount++;
    });
    if (!meshCount) { shellMat.dispose(); return null; }
    holder.add(grp);
    return grp;
  }

  // Hero prestige temper aura mounted on meshRoot (+6 Arcane Runes/Crescent, +9 Solar Flame Ring, +12 Sovereign Halo)
  function makeTemperHeroAura(cfg, low) {
    if (!cfg || cfg.tier < 2) return null;
    const grp = new THREE.Group();
    grp.userData.flairFx = true;
    grp.userData.temperFx = true;
    const uniformsList = [];

    // 1) Engraved glowing temper underfoot rune sigil & sweeping energy crescent (1 draw call)
    const discU = {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(cfg.colA) },
      uColB: { value: new THREE.Color(cfg.colB) },
      uTier: { value: cfg.tier },
      uIntensity: { value: 1.0 }
    };
    const discMat = new THREE.ShaderMaterial({
      uniforms: discU,
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vec3 transformed = position;
          #include <project_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform float uTier; uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0 || r < 0.36) discard;
          float ang = atan(vUv.y, vUv.x);
          float spin = ang - uTime * (0.55 + uTier * 0.16);
          // Outer crescent sweep + inner rune ring + arcane tick marks
          float crescent = smoothstep(-0.25, 0.95, cos(spin)) * smoothstep(0.11, 0.0, abs(r - 0.86));
          float ring1 = smoothstep(0.032, 0.0, abs(r - 0.86)) * 0.65;
          float ring2 = smoothstep(0.024, 0.0, abs(r - 0.62)) * 0.55;
          float ticks = smoothstep(0.84, 0.96, cos(spin * (6.0 + uTier * 2.0))) * smoothstep(0.64, 0.68, r) * smoothstep(0.84, 0.79, r);
          float auraSoft = pow(max(0.0, 1.0 - abs(r - 0.76) * 3.4), 2.0) * 0.35;
          float m = clamp(crescent * 0.92 + ring1 + ring2 + ticks * 0.8 + auraSoft, 0.0, 1.0);
          float a = m * (0.48 + uTier * 0.08) * uIntensity;
          if (a < 0.015) discard;
          vec3 col = mix(uColA, uColB, clamp(crescent * 0.6 + ticks * 0.7, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.15, clamp(a, 0.0, 0.86));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const discSize = cfg.tier >= 4 ? 2.75 : (cfg.tier >= 3 ? 2.55 : 2.35);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(discSize, discSize).rotateX(-Math.PI / 2), discMat);
    disc.position.y = 0.055;
    disc.renderOrder = 5;
    disc.frustumCulled = false;
    disc.userData.flairFx = true;
    grp.add(disc);
    uniformsList.push(discU);

    // 2) Orbiting glowing rune orbs & rising solar flame embers (1 draw call for +6/+9/+12 — crisp & bubble-free!)
    const orbN = low ? (cfg.tier >= 3 ? 12 : 5) : (cfg.tier >= 4 ? 32 : (cfg.tier >= 3 ? 26 : 9));
    const OP = new Float32Array(orbN * 3);
    const OD = new Float32Array(orbN * 4);
    for (let i = 0; i < orbN; i++) {
      const f = i / orbN;
      OP[i * 3] = 0; OP[i * 3 + 1] = 0.45 + (i % 4) * 0.32; OP[i * 3 + 2] = 0;
      OD[i * 4] = f; // angle phase
      OD[i * 4 + 1] = (cfg.tier >= 3 ? 0.48 : 0.35) + (i % 3) * 0.15; // speed
      OD[i * 4 + 2] = 0.72 + (i % 4) * 0.12; // orbit radius
      OD[i * 4 + 3] = (cfg.tier >= 3 && i >= 6) ? 1.0 : 0.0; // 0=orbiting rune orb, 1=rising flame ember/starlight
    }
    const orbGeo = new THREE.BufferGeometry();
    orbGeo.setAttribute('position', new THREE.BufferAttribute(OP, 3));
    orbGeo.setAttribute('aData', new THREE.BufferAttribute(OD, 4));
    const orbU = {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(cfg.colA) },
      uColB: { value: new THREE.Color(cfg.colB) },
      uPSize: { value: Math.min(2, window.devicePixelRatio || 1) },
      uIntensity: { value: 1.0 }
    };
    const orbMat = new THREE.ShaderMaterial({
      uniforms: orbU,
      vertexShader: `
        #include <common>
        uniform float uTime; uniform float uPSize; uniform float uIntensity;
        attribute vec4 aData;
        varying float vAlpha; varying float vKind; varying float vPulse; varying float vMix;
        void main() {
          float ph = aData.x, spd = aData.y, rad = aData.z, kind = aData.w;
          vKind = kind;
          vec3 transformed = position;
          if (kind < 0.5) {
            float a = uTime * (1.1 + spd) + ph * 6.2831;
            transformed.x = cos(a) * rad;
            transformed.z = sin(a) * rad;
            transformed.y = 0.88 + sin(a * 1.5 + ph * 12.0) * 0.36;
            vPulse = 0.68 + 0.32 * sin(uTime * 4.2 + ph * 19.0);
            vMix = 0.25 + 0.45 * vPulse;
            vAlpha = 0.90 * vPulse * uIntensity;
          } else {
            float cyc = fract(uTime * spd + ph);
            float a = uTime * 1.55 + ph * 6.2831 + cyc * 1.8;
            transformed.x = cos(a) * (rad * (0.84 + 0.32 * sin(cyc * 3.14159)));
            transformed.z = sin(a) * (rad * (0.84 + 0.32 * sin(cyc * 3.14159)));
            transformed.y = 0.16 + cyc * 2.15;
            vPulse = 1.0 - cyc * 0.35;
            vMix = cyc * 0.85;
            vAlpha = sin(cyc * 3.14159) * 0.95 * uIntensity;
          }
          #include <project_vertex>
          float baseSz = kind < 0.5 ? 16.5 : 13.5;
          gl_PointSize = clamp(baseSz * vPulse * uPSize / max(1.0, -mvPosition.z * 0.085), 3.0, 26.0);
        }`,
      fragmentShader: `
        uniform vec3 uColA; uniform vec3 uColB;
        varying float vAlpha; varying float vKind; varying float vPulse; varying float vMix;
        void main() {
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float d = length(uv);
          if (d > 1.0 || vAlpha < 0.02) discard;
          float core = smoothstep(0.45, 0.0, d);
          float ring = vKind < 0.5 ? smoothstep(0.14, 0.0, abs(d - 0.62)) * 0.72 : 0.0;
          float spark = vKind >= 0.5 ? max(0.0, 1.0 - (abs(uv.x) * 1.35 + abs(uv.y) * 0.85)) * 0.65 : 0.0;
          float glow = pow(1.0 - d, 2.2);
          vec3 col = mix(uColA, uColB, clamp(vMix * 0.55 + core * 0.45, 0.0, 0.9));
          gl_FragColor = vec4(col * 1.15, clamp((glow * 0.72 + core * 0.62 + ring + spark) * vAlpha, 0.0, 0.95));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const orbPts = new THREE.Points(orbGeo, orbMat);
    orbPts.renderOrder = 13;
    orbPts.frustumCulled = false;
    orbPts.userData.flairFx = true;
    grp.add(orbPts);
    uniformsList.push(orbU);

    // 3) Ground-level swirling flame/energy lick ring (+9 Solar & +12 Sovereign — crisp fiery base without occluding hero!)
    if (cfg.tier >= 3 && !low) {
      const flU = {
        uTime: { value: 0 },
        uColA: { value: new THREE.Color(cfg.colA) },
        uColB: { value: new THREE.Color(cfg.colB) },
        uTier: { value: cfg.tier },
        uIntensity: { value: 1.0 }
      };
      const flMat = new THREE.ShaderMaterial({
        uniforms: flU,
        vertexShader: `
          #include <common>
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform float uTier; uniform float uIntensity;
          varying vec2 vUv;
          float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float fNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          void main() {
            // Crisp low flickering flame ribbon circling the hero's ankles/calves (0.7m tall, never a soap bubble!)
            float xWrap = vUv.x * 8.0;
            vec2 q = vec2(xWrap - uTime * 1.15, vUv.y * 2.6 - uTime * 3.2);
            float n = fNoise(q) * 0.65 + fNoise(q * 2.3 + vec2(5.1, -uTime * 2.2)) * 0.35;
            float tongues = smoothstep(0.28 + vUv.y * 0.62, 0.72 + vUv.y * 0.22, n);
            float vFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
            float a = tongues * vFade * (0.78 + (uTier - 3.0) * 0.14) * uIntensity;
            if (a < 0.03) discard;
            vec3 col = mix(uColA, uColB, clamp((1.0 - vUv.y) * 0.55 + n * 0.45, 0.0, 0.92));
            if (uTier > 3.5) {
              float dual = 0.5 + 0.5 * sin(vUv.x * 12.566 - uTime * 3.4);
              col = mix(uColA, uColB, clamp(dual * 0.85, 0.0, 1.0));
            }
            gl_FragColor = vec4(col * 1.28, clamp(a, 0.0, 0.88));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const ringGeo = new THREE.CylinderGeometry(1.06, 0.88, 0.72, 28, 1, true);
      const flMesh = new THREE.Mesh(ringGeo, flMat);
      flMesh.position.y = 0.36;
      flMesh.renderOrder = 12;
      flMesh.frustumCulled = false;
      flMesh.userData.flairFx = true;
      grp.add(flMesh);
      uniformsList.push(flU);
    }

    grp.userData.temperUniforms = uniformsList;
    return grp;
  }

  // ---- restrained rune underfoot (replaces crude hexagon ring) --------------------------------
  function makeRuneRingDisc(isMythic) {
    const col = new THREE.Color(isMythic ? 0xb83848 : 0xc99c4a);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCol: { value: col } },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vec3 transformed = position;
          #include <project_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uCol;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0 || r < 0.66) discard;
          float ang = atan(vUv.y, max(abs(vUv.x), 1e-4) * (vUv.x >= 0.0 ? 1.0 : -1.0));
          float rOuter = smoothstep(0.025, 0.0, abs(r - 0.93));
          float rInner = smoothstep(0.02, 0.0, abs(r - 0.75)) * 0.75;
          float ticks = smoothstep(0.92, 0.98, cos((ang - uTime * 0.35) * 8.0)) * smoothstep(0.76, 0.79, r) * smoothstep(0.93, 0.89, r);
          float a = clamp((rOuter + rInner + ticks * 0.85) * 0.44, 0.0, 0.55);
          if (a < 0.02) discard;
          gl_FragColor = vec4(uCol, a);
        }`,
      transparent: true, blending: THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), mat);
    mesh.position.y = 0.04;
    mesh.renderOrder = 4;
    mesh.userData.flairFx = true;
    return mesh;
  }

  // ---- procedural painted feather & cape textures (512x512 crisp anime cloth) -----------------
  const RAVEN_TEX = { t: null };
  function ravenFeatherTex() {
    if (RAVEN_TEX.t) return RAVEN_TEX.t;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.clearRect(0, 0, 256, 512);
    // tapered feather silhouette
    x.save();
    x.beginPath();
    x.moveTo(128, 502);
    x.bezierCurveTo(68, 430, 32, 260, 54, 120);
    x.quadraticCurveTo(86, 30, 128, 10);
    x.quadraticCurveTo(176, 36, 198, 126);
    x.bezierCurveTo(214, 270, 184, 430, 128, 502);
    x.closePath();
    x.clip();
    const gr = x.createLinearGradient(0, 10, 0, 505);
    gr.addColorStop(0, '#101423'); gr.addColorStop(0.45, '#1b2238'); gr.addColorStop(0.85, '#2b3656'); gr.addColorStop(1, '#121625');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 512);
    // slate-silver anime vane sheen streaks
    x.strokeStyle = 'rgba(132, 152, 194, 0.42)'; x.lineWidth = 3;
    for (let y = 40; y < 460; y += 16) {
      x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(72, y + 18, 42, y + 36); x.stroke();
      x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(180, y + 16, 206, y + 32); x.stroke();
    }
    // ink outline rim + central quill shaft
    x.strokeStyle = '#090b12'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(128, 502); x.quadraticCurveTo(126, 250, 128, 14); x.stroke();
    x.strokeStyle = 'rgba(165, 182, 214, 0.55)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(130, 496); x.quadraticCurveTo(128, 250, 129, 26); x.stroke();
    x.restore();
    // natural barb notches punched cleanly
    x.globalCompositeOperation = 'destination-out';
    [[64, 175, -0.5], [52, 290, -0.45], [190, 215, 0.5], [178, 355, 0.45]].forEach(([nx, ny, a]) => {
      x.save(); x.translate(nx, ny); x.rotate(a);
      x.beginPath(); x.moveTo(0, -5); x.lineTo(26, 0); x.lineTo(0, 6); x.closePath(); x.fill();
      x.restore();
    });
    x.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    RAVEN_TEX.t = t;
    return t;
  }

  const CAPE_STYLES = {
    cp_commander: {
      main: '#7b1623', mid: '#561019', dark: '#30090f', trim: '#d6ae58', innerTrim: '#f2d992',
      hardware: 0xd4ad56, collar: 0x5c111b, emblem: 'commander', hem: 'scallop'
    },
    cp_swallowtail: {
      main: '#1b1f2d', mid: '#131622', dark: '#0b0d14', trim: '#b7c2d6', innerTrim: '#6f7c96',
      hardware: 0xbac4d6, collar: 0x161a26, emblem: 'swallow', hem: 'swallowtail'
    },
    cp_valkyrie: {
      main: '#e8e3d8', mid: '#cfc8ba', dark: '#213c73', trim: '#d5ae56', innerTrim: '#2d54a0',
      hardware: 0xd8b25c, collar: 0x203b72, emblem: 'valkyrie', hem: 'arch'
    },
    cp_nomad: {
      main: '#2a3731', mid: '#1f2924', dark: '#141a17', trim: '#6e4c34', innerTrim: '#a87d56',
      hardware: 0x7c7468, collar: 0x3b2c20, emblem: 'nomad', hem: 'notched'
    },
    // Phase 7 Boss-Trophy Cloaks (earned from boss defeats, co-op synced)
    cp_mycelord: {
      main: '#183c54', mid: '#122a40', dark: '#0c1828', trim: '#4cf0e0', innerTrim: '#e8c468',
      hardware: 0x56d8d0, collar: 0x132c44, emblem: 'mycelord', hem: 'scallop'
    },
    cp_gronk: {
      main: '#5c181a', mid: '#381014', dark: '#1c0a0d', trim: '#cf9644', innerTrim: '#d8cfc0',
      hardware: 0xb8823c, collar: 0x261214, emblem: 'gronk', hem: 'notched'
    }
  };

  const CAPE_TEX = {};
  function capeTexture(styleId) {
    const cfg = CAPE_STYLES[styleId] || CAPE_STYLES.cp_commander;
    if (CAPE_TEX[styleId]) return CAPE_TEX[styleId];
    const W = 512, H = 512;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.clearRect(0, 0, W, H);

    // Custom lower hem silhouette clip
    x.save();
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(W, 0);
    if (cfg.hem === 'swallowtail') {
      x.lineTo(W, 472);
      x.quadraticCurveTo(420, 508, 358, 496);
      x.quadraticCurveTo(300, 440, 256, 336);
      x.quadraticCurveTo(212, 440, 154, 496);
      x.quadraticCurveTo(92, 508, 0, 472);
    } else if (cfg.hem === 'scallop') {
      x.lineTo(W, 474);
      x.quadraticCurveTo(384, 512, 256, 488);
      x.quadraticCurveTo(128, 512, 0, 474);
    } else if (cfg.hem === 'arch') {
      x.lineTo(W, 444);
      x.quadraticCurveTo(384, 482, 256, 508);
      x.quadraticCurveTo(128, 482, 0, 444);
    } else {
      // battle-notched nomad hem
      x.lineTo(W, 456);
      x.lineTo(436, 494); x.lineTo(392, 454);
      x.lineTo(324, 504); x.lineTo(278, 466);
      x.lineTo(256, 496); x.lineTo(210, 458);
      x.lineTo(140, 504); x.lineTo(94, 462);
      x.lineTo(38, 492); x.lineTo(0, 460);
    }
    x.closePath();
    x.clip();

    // Base rich gradient cloth (zero neon!)
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, cfg.dark);
    gr.addColorStop(0.28, cfg.main);
    gr.addColorStop(0.8, cfg.mid);
    gr.addColorStop(1, cfg.dark);
    x.fillStyle = gr;
    x.fillRect(0, 0, W, H);

    // Valkyrie lower cobalt tier band
    if (styleId === 'cp_valkyrie') {
      const vg = x.createLinearGradient(0, 310, 0, H);
      vg.addColorStop(0, 'rgba(31, 60, 115, 0)');
      vg.addColorStop(0.22, '#1f3e78');
      vg.addColorStop(1, '#122449');
      x.fillStyle = vg;
      x.fillRect(0, 310, W, H - 310);
    }

    // Subtle woven fabric grain + painted vertical cel pleat shading
    for (let px = 0; px < W; px += 8) {
      const shade = Math.sin((px / W) * Math.PI * 6);
      x.fillStyle = shade > 0 ? `rgba(255,255,255,${(shade * 0.045).toFixed(3)})` : `rgba(8,10,18,${(-shade * 0.14).toFixed(3)})`;
      x.fillRect(px, 0, 8, H);
    }
    x.fillStyle = 'rgba(0,0,0,0.06)';
    for (let py = 0; py < H; py += 6) x.fillRect(0, py, W, 1);

    // Side metallic trim stripes
    x.fillStyle = cfg.trim;
    x.fillRect(14, 0, 12, H);
    x.fillRect(W - 26, 0, 12, H);
    x.fillStyle = cfg.innerTrim;
    x.fillRect(32, 0, 4, H);
    x.fillRect(W - 36, 0, 4, H);

    // Outer hemline trim band following the bottom silhouette
    x.strokeStyle = cfg.trim;
    x.lineWidth = 14;
    if (cfg.hem === 'swallowtail') {
      x.beginPath();
      x.moveTo(0, 464); x.quadraticCurveTo(92, 500, 154, 488);
      x.quadraticCurveTo(212, 432, 256, 326);
      x.quadraticCurveTo(300, 432, 358, 488); x.quadraticCurveTo(420, 500, W, 464);
      x.stroke();
    } else if (cfg.hem === 'scallop') {
      x.beginPath(); x.moveTo(0, 466); x.quadraticCurveTo(128, 504, 256, 480); x.quadraticCurveTo(384, 504, W, 466); x.stroke();
    } else if (cfg.hem === 'arch') {
      x.beginPath(); x.moveTo(0, 436); x.quadraticCurveTo(128, 474, 256, 498); x.quadraticCurveTo(384, 474, W, 436); x.stroke();
    } else {
      x.fillStyle = cfg.trim;
      x.fillRect(0, 444, W, 10);
    }

    // Crisp heraldic anime emblem in upper-center back
    x.save();
    x.translate(256, 178);
    x.strokeStyle = cfg.trim; x.fillStyle = cfg.trim; x.lineWidth = 4;
    if (cfg.emblem === 'commander') {
      x.beginPath(); x.moveTo(0, -48); x.lineTo(34, 0); x.lineTo(0, 56); x.lineTo(-34, 0); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(0, -28); x.lineTo(18, 0); x.lineTo(0, 32); x.lineTo(-18, 0); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(-54, -10); x.lineTo(-16, -2); x.moveTo(54, -10); x.lineTo(16, -2); x.stroke();
    } else if (cfg.emblem === 'swallow') {
      x.beginPath(); x.moveTo(0, -52); x.lineTo(18, -14); x.lineTo(44, -28); x.lineTo(14, 18); x.lineTo(0, 54); x.lineTo(-14, 18); x.lineTo(-44, -28); x.lineTo(-18, -14); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(0, -34); x.lineTo(7, 24); x.lineTo(0, 40); x.lineTo(-7, 24); x.closePath(); x.fill();
    } else if (cfg.emblem === 'valkyrie') {
      x.strokeStyle = '#d5ae56'; x.fillStyle = '#203b72';
      x.beginPath(); x.moveTo(0, -44); x.lineTo(22, 0); x.lineTo(0, 48); x.lineTo(-22, 0); x.closePath(); x.fill(); x.stroke();
      x.strokeStyle = '#d5ae56';
      for (let k = -1; k <= 1; k++) {
        x.beginPath(); x.moveTo(24, k * 14); x.lineTo(66 - Math.abs(k) * 14, k * 20 - 12); x.stroke();
        x.beginPath(); x.moveTo(-24, k * 14); x.lineTo(-66 + Math.abs(k) * 14, k * 20 - 12); x.stroke();
      }
    } else if (cfg.emblem === 'mycelord') {
      // Bioluminescent Fungal Crown + Glowing Spore Veins
      x.strokeStyle = '#4cf0e0'; x.fillStyle = '#e8c468'; x.lineWidth = 4;
      x.beginPath(); x.arc(0, -14, 42, Math.PI, 0); x.closePath(); x.stroke();
      x.fillStyle = 'rgba(76, 240, 224, 0.24)'; x.fill();
      x.fillStyle = '#4cf0e0';
      [[-20, -28, 7], [0, -36, 9], [22, -26, 6], [-10, -20, 4], [12, -20, 4]].forEach(([sx, sy, sr]) => {
        x.beginPath(); x.arc(sx, sy, sr, 0, Math.PI * 2); x.fill();
      });
      x.strokeStyle = '#e8c468'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(-12, -14); x.quadraticCurveTo(-8, 22, -16, 52); x.moveTo(12, -14); x.quadraticCurveTo(8, 22, 16, 52); x.stroke();
      x.strokeStyle = 'rgba(76, 240, 224, 0.65)'; x.lineWidth = 3;
      [-48, -24, 24, 48].forEach((ox) => {
        x.beginPath(); x.moveTo(ox * 0.4, 16); x.quadraticCurveTo(ox, 90, ox * 1.4, 180); x.stroke();
      });
    } else if (cfg.emblem === 'gronk') {
      // Warlord Gronk's Crossed Battle-Cleavers & Horned Crest
      x.strokeStyle = '#cf9644'; x.fillStyle = '#d8cfc0'; x.lineWidth = 5;
      [-1, 1].forEach((side) => {
        x.save(); x.rotate(side * 0.65);
        x.beginPath(); x.moveTo(0, -54); x.lineTo(0, 56); x.stroke();
        x.beginPath(); x.moveTo(0, -48); x.lineTo(side * 26, -34); x.lineTo(side * 22, -10); x.lineTo(0, -18); x.closePath(); x.fill(); x.stroke();
        x.restore();
      });
      x.fillStyle = '#cf9644';
      x.beginPath(); x.moveTo(0, -22); x.lineTo(16, 0); x.lineTo(0, 22); x.lineTo(-16, 0); x.closePath(); x.fill();
    } else {
      x.beginPath(); x.arc(0, 0, 34, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(0, -46); x.lineTo(10, -10); x.lineTo(46, 0); x.lineTo(10, 10); x.lineTo(0, 46); x.lineTo(-10, 10); x.lineTo(-46, 0); x.lineTo(-10, -10); x.closePath(); x.fill();
    }
    x.restore();
    x.restore();

    const t = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    CAPE_TEX[styleId] = t;
    return t;
  }

  // ---- sculpted geometry builders (zero glowing tubes/donuts) --------------------------------
  function makeSwordFeatherGeo(len, width, thick) {
    // 6-vertex tapered sword diamond prism extruded from y = 0 (root) to y = len (sharp tip)
    const w0 = width * 0.34, w1 = width * 0.56, t0 = thick * 0.5, yMid = len * 0.28;
    const pos = [
      // root collar (0)
      0, 0, t0 * 0.85,  w0, 0.04, 0,  0, 0, -t0 * 0.85,  -w0, 0.04, 0,
      // shoulder ridge (4)
      0, yMid, t0,      w1, yMid, 0,  0, yMid, -t0,      -w1, yMid, 0,
      // sharp tip (8)
      0, len, 0
    ];
    const idx = [
      0, 1, 5, 0, 5, 4,  1, 2, 6, 1, 6, 5,  2, 3, 7, 2, 7, 6,  3, 0, 4, 3, 4, 7,
      4, 5, 8,  5, 6, 8,  6, 7, 8,  7, 4, 8,
      0, 3, 2,  0, 2, 1
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.computeVertexNormals();
    return nonIdx;
  }

  function makeTaperedSpireGeo(len, rBase) {
    const pos = [
      0, 0, rBase,  rBase, 0, 0,  0, 0, -rBase,  -rBase, 0, 0,
      0, len, 0
    ];
    const idx = [
      0, 1, 4,  1, 2, 4,  2, 3, 4,  3, 0, 4,
      0, 3, 2,  0, 2, 1
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.computeVertexNormals();
    return nonIdx;
  }

  function buildWingHarness(kind) {
    const g = new THREE.Group();
    const isDark = kind === 'wg_abyssal' || kind === 'wg_raven' || kind === 'wg_ignaroth';
    const isBlades = kind === 'wg_blades';
    const isIce = kind === 'wg_hywirl';
    const bodyCol = kind === 'wg_ignaroth' ? 0x261518 : (isIce ? 0x1c3558 : (isBlades ? 0x1b2134 : (isDark ? 0x262936 : 0xd6b058)));
    const trimCol = kind === 'wg_ignaroth' ? 0xff7b22 : (isIce ? 0x8ef2ff : (isBlades ? 0xd8ae54 : (isDark ? 0x8e98ad : 0xf4ebd6)));
    const bodyMat = animeMat(bodyCol, { metal: true });
    const trimMat = animeMat(trimCol, { metal: true, emissive: kind === 'wg_ignaroth' ? 0xff4c12 : (isIce ? 0x28b8e6 : 0), emissiveIntensity: (kind === 'wg_ignaroth' || isIce) ? 0.32 : 0, keepEm: kind === 'wg_ignaroth' || isIce });

    // Sculpted diamond crest plate + bevel collar
    const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), bodyMat);
    plate.scale.set(0.95, 1.45, 0.32);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), trimMat);
    core.scale.set(0.85, 1.35, 0.45);
    core.position.z = -0.02;
    g.add(plate, core);

    // Angled shoulder wing sockets
    [-1, 1].forEach((side) => {
      const sock = new THREE.Mesh(makeTaperedSpireGeo(0.15, 0.036), trimMat);
      sock.position.set(side * 0.06, 0.04, -0.01);
      sock.rotation.z = -side * 1.15;
      sock.rotation.x = -0.25;
      g.add(sock);
    });
    return g;
  }

  function buildBladesWings() {
    const root = new THREE.Group();
    const harness = buildWingHarness('wg_blades');
    harness.position.set(0, 0.02, 0.02);
    root.add(harness);

    const armorMat = animeMat(0x1f263b, { metal: true });
    const slateSteelMat = animeMat(0x6e7e9c, { metal: true });
    const silverEdgeMat = animeMat(0xc4d0e3, { metal: true });
    const goldMat = animeMat(0xd6ab52, { metal: true });
    const runeMat = animeMat(0x4cb0eb, { emissive: 0x2c8cd0, emissiveIntensity: 0.14, metal: true, keepEm: true });

    // Sleek ~1.55m total wingspan: swept valkyrie blade-feathers arching gracefully from the upper leading wing-spar
    const bladeSpecs = [
      { x: 0.24, y: 0.16, z: -0.05, len: 0.72, w: 0.068, rotZ: 1.02, rotX: -0.22 },
      { x: 0.21, y: 0.10, z: -0.07, len: 0.66, w: 0.062, rotZ: 1.32, rotX: -0.24 },
      { x: 0.17, y: 0.04, z: -0.08, len: 0.59, w: 0.058, rotZ: 1.62, rotX: -0.26 },
      { x: 0.13, y: -0.02, z: -0.08, len: 0.52, w: 0.052, rotZ: 1.92, rotX: -0.26 },
      { x: 0.09, y: -0.07, z: -0.07, len: 0.44, w: 0.048, rotZ: 2.22, rotX: -0.24 },
      { x: 0.05, y: -0.11, z: -0.05, len: 0.36, w: 0.042, rotZ: 2.48, rotX: -0.20 }
    ];

    const pivots = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.10, 0.07, -0.04);

      // Articulated armored wing-spar boom along the top leading edge
      const spar1 = new THREE.Mesh(makeSwordFeatherGeo(0.34, 0.062, 0.036), armorMat);
      spar1.position.set(side * 0.035, 0.02, 0.01);
      spar1.rotation.z = -side * 1.05;
      spar1.rotation.x = -0.18;
      const sparTrim = new THREE.Mesh(makeSwordFeatherGeo(0.30, 0.036, 0.044), goldMat);
      sparTrim.position.copy(spar1.position);
      sparTrim.rotation.copy(spar1.rotation);
      const paul = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), goldMat);
      paul.scale.set(1.15, 0.85, 0.65);
      pivot.add(spar1, sparTrim, paul);

      bladeSpecs.forEach((sp, idx) => {
        const bGroup = new THREE.Group();
        bGroup.position.set(side * sp.x, sp.y, sp.z);
        bGroup.rotation.z = -side * sp.rotZ;
        bGroup.rotation.x = sp.rotX;
        bGroup.rotation.y = side * 0.14;

        const mainBlade = new THREE.Mesh(makeSwordFeatherGeo(sp.len, sp.w, 0.022), idx % 2 === 0 ? slateSteelMat : silverEdgeMat);
        const coreSpine = new THREE.Mesh(makeSwordFeatherGeo(sp.len * 0.58, sp.w * 0.54, 0.030), armorMat);
        const lockCap = new THREE.Mesh(makeSwordFeatherGeo(sp.len * 0.22, sp.w * 0.68, 0.035), goldMat);
        const inlay = new THREE.Mesh(makeSwordFeatherGeo(sp.len * 0.34, sp.w * 0.22, 0.034), runeMat);
        inlay.position.y = sp.len * 0.16;
        bGroup.add(mainBlade, coreSpine, lockCap, inlay);
        pivot.add(bGroup);
      });

      // 3 inner overlapping shoulder armor vanes
      for (let k = 0; k < 3; k++) {
        const cov = new THREE.Mesh(makeSwordFeatherGeo(0.26 - k * 0.035, 0.066, 0.022), k === 0 ? goldMat : armorMat);
        cov.position.set(side * (0.06 + k * 0.038), 0.04 - k * 0.055, 0.01);
        cov.rotation.z = -side * (1.28 + k * 0.34);
        cov.rotation.x = -0.16;
        pivot.add(cov);
      }
      root.add(pivot);
      pivots.push({ pivot, side });
    });

    return {
      root,
      mats: [armorMat, slateSteelMat, silverEdgeMat, goldMat, runeMat],
      customUpdate(dt, t, moving) {
        const sweepTarget = moving ? 0.38 : 0.08;
        this._sw = (this._sw || 0) + (sweepTarget - (this._sw || 0)) * Math.min(1, dt * 6);
        const breath = Math.sin(t * (moving ? 5.2 : 2.1)) * (moving ? 0.065 : 0.035);
        for (let i = 0; i < pivots.length; i++) {
          const p = pivots[i];
          p.pivot.rotation.y = p.side * (-0.34 - this._sw - breath);
          p.pivot.rotation.x = moving ? -0.16 : 0.03;
          p.pivot.rotation.z = -p.side * (breath * 0.4);
        }
      }
    };
  }

  function buildRavenWings() {
    const root = new THREE.Group();
    const harness = buildWingHarness('wg_raven');
    harness.position.set(0, 0.02, 0.02);
    root.add(harness);

    const tex = ravenFeatherTex();
    const featherMat = animeMat(0xffffff, { map: tex, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.82, metalness: 0.06 });
    const boneMat = animeMat(0x1f2433, { metal: true });

    // Gently curved sleek feather plane
    const fGeo = new THREE.PlaneGeometry(0.19, 1.0, 2, 5);
    fGeo.translate(0, 0.5, 0);
    const gp = fGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const y = gp.getY(i);
      gp.setZ(i, -Math.pow(y, 1.6) * 0.12);
    }
    fGeo.computeVertexNormals();

    const pivots = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.10, 0.07, -0.04);

      const ridge = new THREE.Mesh(makeTaperedSpireGeo(0.40, 0.026), boneMat);
      ridge.rotation.z = -side * 1.1;
      ridge.rotation.x = -0.15;
      pivot.add(ridge);

      // 9 primary fanned feathers along sleek arch (~1.55m span)
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const f = new THREE.Mesh(fGeo, featherMat);
        const len = 0.78 - u * 0.38;
        const wScale = 0.94 - u * 0.24;
        f.scale.set(wScale, len, 1);
        f.position.set(side * (0.04 + u * 0.24), 0.06 - Math.pow(u, 1.3) * 0.16, -0.02 - u * 0.03);
        f.rotation.z = -side * (0.66 + u * 1.50);
        f.rotation.x = -0.18 - (1 - u) * 0.12;
        f.rotation.y = side * (0.18 + u * 0.06);
        pivot.add(f);
      }
      // 7 shorter upper covert feathers
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const c = new THREE.Mesh(fGeo, featherMat);
        c.scale.set(0.80, 0.40 - u * 0.12, 1);
        c.position.set(side * (0.03 + u * 0.20), 0.08 - u * 0.09, 0.02 - u * 0.02);
        c.rotation.z = -side * (0.74 + u * 1.38);
        c.rotation.x = -0.1;
        c.rotation.y = side * 0.12;
        pivot.add(c);
      }

      root.add(pivot);
      pivots.push({ pivot, side });
    });

    return {
      root,
      mats: [featherMat, boneMat],
      customUpdate(dt, t, moving) {
        const sweepTarget = moving ? 0.38 : 0.05;
        this._sw = (this._sw || 0) + (sweepTarget - (this._sw || 0)) * Math.min(1, dt * 5);
        const flap = Math.sin(t * (moving ? 6.5 : 2.2)) * (moving ? 0.17 : 0.055);
        for (let i = 0; i < pivots.length; i++) {
          const p = pivots[i];
          p.pivot.rotation.y = p.side * (-0.28 - this._sw - flap);
          p.pivot.rotation.z = -p.side * (flap * 0.3);
        }
      }
    };
  }

  // ---- Phase 7 Boss-Trophy Wings: Ignaroth's Ember-Wyrm Pinions & Hywirl's Ice-Gale Wings ----
  const EMBER_MEM_TEX = { t: null };
  function emberMembraneTex() {
    if (EMBER_MEM_TEX.t) return EMBER_MEM_TEX.t;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.clearRect(0, 0, 256, 256);
    x.save();
    x.beginPath();
    x.moveTo(8, 12); x.lineTo(248, 22); x.lineTo(234, 214);
    x.quadraticCurveTo(186, 174, 152, 232);
    x.quadraticCurveTo(106, 184, 68, 236);
    x.quadraticCurveTo(36, 186, 10, 216);
    x.closePath();
    x.clip();
    const gr = x.createLinearGradient(0, 10, 240, 236);
    gr.addColorStop(0, '#2a0f12'); gr.addColorStop(0.45, '#591a14'); gr.addColorStop(0.82, '#a83312'); gr.addColorStop(1, '#ff7d1c');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    // Glowing molten magma veins branching across the wing leather
    x.strokeStyle = '#ffae38'; x.lineWidth = 4;
    [[14, 24, 198, 196], [24, 42, 134, 214], [18, 66, 74, 218], [94, 22, 224, 154]].forEach(([x0, y0, x1, y1]) => {
      x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) * 0.45, (y0 + y1) * 0.55, x1, y1); x.stroke();
    });
    x.strokeStyle = 'rgba(255, 236, 158, 0.72)'; x.lineWidth = 1.6;
    [[14, 24, 198, 196], [24, 42, 134, 214]].forEach(([x0, y0, x1, y1]) => {
      x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) * 0.45, (y0 + y1) * 0.55, x1, y1); x.stroke();
    });
    x.restore();
    const t = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    EMBER_MEM_TEX.t = t;
    return t;
  }

  function buildIgnarothWings() {
    const root = new THREE.Group();
    const harness = buildWingHarness('wg_ignaroth');
    harness.position.set(0, 0.02, 0.02);
    root.add(harness);

    const boneMat = animeMat(0x24171a, { metal: true });
    const hornMat = animeMat(0xc98842, { metal: true });
    const emberMat = animeMat(0xff6b1a, { emissive: 0xff4e10, emissiveIntensity: 0.45, metal: true, keepEm: true });
    const memMat = animeMat(0xffffff, { map: emberMembraneTex(), side: THREE.DoubleSide, alphaTest: 0.42, emissive: 0x6e1f08, emissiveIntensity: 0.28, keepEm: true });

    const memGeo = new THREE.PlaneGeometry(0.76, 0.72, 4, 4);
    memGeo.translate(0.38, -0.30, 0);
    const gp = memGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const px = gp.getX(i), py = gp.getY(i);
      gp.setZ(i, -Math.sin((px / 0.76) * Math.PI) * 0.09 - Math.abs(py) * 0.08);
    }
    memGeo.computeVertexNormals();

    const pivots = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.10, 0.09, -0.04);

      // Sweeping dragon wing arm + elbow horn spur
      const arm = new THREE.Mesh(makeTaperedSpireGeo(0.56, 0.036), boneMat);
      arm.rotation.z = -side * 0.96;
      arm.rotation.x = -0.18;
      const spur = new THREE.Mesh(makeTaperedSpireGeo(0.22, 0.024), hornMat);
      spur.position.set(side * 0.44, 0.30, -0.06);
      spur.rotation.z = -side * 0.32;
      spur.rotation.x = -0.14;
      pivot.add(arm, spur);

      // 4 radiated dragon finger ribs + glowing molten knuckles
      const ribs = [
        { len: 0.66, rz: 1.18, rx: -0.22 },
        { len: 0.62, rz: 1.56, rx: -0.24 },
        { len: 0.52, rz: 1.98, rx: -0.22 },
        { len: 0.38, rz: 2.38, rx: -0.18 }
      ];
      ribs.forEach((rb, idx) => {
        const bone = new THREE.Mesh(makeTaperedSpireGeo(rb.len, 0.024 - idx * 0.002), idx === 0 ? hornMat : boneMat);
        bone.position.set(side * 0.42, 0.28, -0.06);
        bone.rotation.z = -side * rb.rz;
        bone.rotation.x = rb.rx;
        pivot.add(bone);
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), emberMat);
      gem.position.set(side * 0.42, 0.28, -0.06);
      pivot.add(gem);

      // Volcanic ember-veined membrane sheet mirrored cleanly per side
      const mem = new THREE.Mesh(memGeo, memMat);
      mem.scale.x = side;
      mem.position.set(side * 0.06, 0.28, -0.06);
      mem.rotation.z = side * 0.14;
      mem.rotation.y = side * 0.16;
      pivot.add(mem);

      root.add(pivot);
      pivots.push({ pivot, side });
    });

    return {
      root,
      mats: [boneMat, hornMat, emberMat, memMat],
      customUpdate(dt, t, moving) {
        const sweepTarget = moving ? 0.42 : 0.10;
        this._sw = (this._sw || 0) + (sweepTarget - (this._sw || 0)) * Math.min(1, dt * 5.5);
        const flap = Math.sin(t * (moving ? 5.8 : 2.1)) * (moving ? 0.16 : 0.055);
        for (let i = 0; i < pivots.length; i++) {
          const p = pivots[i];
          p.pivot.rotation.y = p.side * (-0.30 - this._sw - flap);
          p.pivot.rotation.x = moving ? -0.14 : 0.02;
          p.pivot.rotation.z = -p.side * (flap * 0.25);
        }
      }
    };
  }

  function buildHywirlWings() {
    const root = new THREE.Group();
    const harness = buildWingHarness('wg_hywirl');
    harness.position.set(0, 0.02, 0.02);
    root.add(harness);

    const silverMat = animeMat(0xcde2f4, { metal: true });
    const iceMat = animeMat(0x7beeff, { emissive: 0x26b4e8, emissiveIntensity: 0.34, metal: true, keepEm: true });
    const deepIceMat = animeMat(0x2c68b8, { emissive: 0x16468a, emissiveIntensity: 0.22, metal: true, keepEm: true });
    const frostTipMat = animeMat(0xf0fbff, { emissive: 0x6ce8ff, emissiveIntensity: 0.24, metal: true, keepEm: true });

    const crystalSpecs = [
      { x: 0.25, y: 0.20, z: -0.05, len: 0.78, w: 0.082, rotZ: 0.92, rotX: -0.20 },
      { x: 0.22, y: 0.13, z: -0.07, len: 0.70, w: 0.074, rotZ: 1.24, rotX: -0.22 },
      { x: 0.18, y: 0.06, z: -0.08, len: 0.62, w: 0.066, rotZ: 1.56, rotX: -0.24 },
      { x: 0.14, y: -0.01, z: -0.08, len: 0.54, w: 0.060, rotZ: 1.88, rotX: -0.24 },
      { x: 0.10, y: -0.07, z: -0.07, len: 0.46, w: 0.052, rotZ: 2.18, rotX: -0.22 },
      { x: 0.06, y: -0.12, z: -0.05, len: 0.36, w: 0.044, rotZ: 2.46, rotX: -0.18 }
    ];

    const pivots = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.10, 0.07, -0.04);

      const spar = new THREE.Mesh(makeSwordFeatherGeo(0.42, 0.056, 0.032), silverMat);
      spar.position.set(side * 0.04, 0.03, 0.01);
      spar.rotation.z = -side * 0.98;
      spar.rotation.x = -0.16;
      pivot.add(spar);

      crystalSpecs.forEach((sp, idx) => {
        const bg = new THREE.Group();
        bg.position.set(side * sp.x, sp.y, sp.z);
        bg.rotation.z = -side * sp.rotZ;
        bg.rotation.x = sp.rotX;
        bg.rotation.y = side * 0.14;
        const body = new THREE.Mesh(makeSwordFeatherGeo(sp.len, sp.w, 0.028), idx % 2 === 0 ? iceMat : frostTipMat);
        const core = new THREE.Mesh(makeSwordFeatherGeo(sp.len * 0.56, sp.w * 0.56, 0.036), deepIceMat);
        const hilt = new THREE.Mesh(makeSwordFeatherGeo(sp.len * 0.22, sp.w * 0.72, 0.038), silverMat);
        bg.add(body, core, hilt);
        pivot.add(bg);
      });
      root.add(pivot);
      pivots.push({ pivot, side });
    });

    return {
      root,
      mats: [silverMat, iceMat, deepIceMat, frostTipMat],
      customUpdate(dt, t, moving) {
        const sweepTarget = moving ? 0.36 : 0.06;
        this._sw = (this._sw || 0) + (sweepTarget - (this._sw || 0)) * Math.min(1, dt * 6);
        const gale = Math.sin(t * (moving ? 6.0 : 2.6)) * (moving ? 0.095 : 0.04);
        for (let i = 0; i < pivots.length; i++) {
          const p = pivots[i];
          p.pivot.rotation.y = p.side * (-0.32 - this._sw - gale);
          p.pivot.rotation.x = moving ? -0.14 : 0.04;
          p.pivot.rotation.z = -p.side * (gale * 0.35);
        }
      }
    };
  }

  // ---- custom sculpted anime crowns & filigree halo (refined regal proportions) ----------------
  function buildCustomCrown(styleId) {
    const root = new THREE.Group();
    const mats = [];

    if (styleId === 'cr_valkyrie') {
      const goldMat = animeMat(0xdcb45c, { metal: true });
      const silverMat = animeMat(0xdce4f0, { metal: true });
      const gemMat = animeMat(0x286fe6, { emissive: 0x1a4cb0, emissiveIntensity: 0.14, metal: true, keepEm: true });
      mats.push(goldMat, silverMat, gemMat);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.154, 0.032, 18, 1, true), goldMat);
      band.position.y = 0.016;
      const crest = new THREE.Mesh(makeTaperedSpireGeo(0.095, 0.028), goldMat);
      crest.position.set(0, 0.02, 0.156);
      crest.rotation.x = 0.22;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), gemMat);
      gem.scale.set(0.85, 1.3, 0.55);
      gem.position.set(0, 0.042, 0.170);
      root.add(band, crest, gem);

      [-1, 1].forEach((side) => {
        for (let k = 0; k < 3; k++) {
          const fin = new THREE.Mesh(makeSwordFeatherGeo(0.185 - k * 0.035, 0.048, 0.016), k === 0 ? silverMat : goldMat);
          fin.position.set(side * 0.158, 0.042 + k * 0.018, 0.035 - k * 0.025);
          fin.rotation.x = -1.05 - k * 0.12;
          fin.rotation.z = -side * (0.40 + k * 0.10);
          root.add(fin);
        }
      });
      return { root, mats, styleId };
    }

    if (styleId === 'cr_archon') {
      const ironMat = animeMat(0x232634, { metal: true });
      const goldMat = animeMat(0xcfa149, { metal: true });
      const rubyMat = animeMat(0xb82238, { emissive: 0x701020, emissiveIntensity: 0.14, metal: true, keepEm: true });
      mats.push(ironMat, goldMat, rubyMat);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.160, 0.152, 0.036, 16, 1, true), ironMat);
      band.position.y = 0.018;
      root.add(band);

      [-0.78, -0.38, 0, 0.38, 0.78].forEach((ang, idx) => {
        const isCtr = idx === 2;
        const h = isCtr ? 0.120 : (Math.abs(idx - 2) === 1 ? 0.078 : 0.060);
        const sp = new THREE.Mesh(makeTaperedSpireGeo(h, isCtr ? 0.026 : 0.018), isCtr ? goldMat : ironMat);
        sp.position.set(Math.sin(ang) * 0.156, 0.030, Math.cos(ang) * 0.156);
        sp.rotation.x = 0.12;
        root.add(sp);
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.020, 0), rubyMat);
      gem.scale.set(0.8, 1.3, 0.6);
      gem.position.set(0, 0.046, 0.166);
      root.add(gem);

      [-1, 1].forEach((side) => {
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.145, 0.030, 0.035),
          new THREE.Vector3(side * 0.210, 0.085, -0.01),
          new THREE.Vector3(side * 0.225, 0.165, -0.07),
          new THREE.Vector3(side * 0.180, 0.220, -0.12)
        ]);
        const segs = 7;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const p0 = hornCurve.getPoint(t0), p1 = hornCurve.getPoint(t1);
          const dir = _v2.copy(p1).sub(p0);
          const len = dir.length();
          const r = 0.026 * (1 - t0 * 0.78);
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.76, r, len * 1.06, 7), s % 2 === 1 ? goldMat : ironMat);
          seg.position.copy(p0).addScaledVector(dir, 0.5);
          seg.quaternion.setFromUnitVectors(_u.set(0, 1, 0), dir.normalize());
          root.add(seg);
        }
      });
      return { root, mats, styleId };
    }

    if (styleId === 'cr_frostmaw') {
      // Phase 7 Boss-Trophy Crown: Frostmaw's Glacial Crystal Crown
      const silverMat = animeMat(0xc4d8ec, { metal: true });
      const iceMat = animeMat(0x88f2ff, { emissive: 0x2ec4f0, emissiveIntensity: 0.36, metal: true, keepEm: true });
      const coreMat = animeMat(0x2c7cf2, { emissive: 0x1d5ed8, emissiveIntensity: 0.42, metal: true, keepEm: true });
      mats.push(silverMat, iceMat, coreMat);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.156, 0.036, 16, 1, true), silverMat);
      band.position.y = 0.018;
      root.add(band);

      [-1.08, -0.72, -0.36, 0, 0.36, 0.72, 1.08].forEach((ang, idx) => {
        const dist = Math.abs(idx - 3);
        const h = dist === 0 ? 0.165 : (dist === 1 ? 0.118 : (dist === 2 ? 0.088 : 0.068));
        const sp = new THREE.Mesh(makeTaperedSpireGeo(h, dist === 0 ? 0.028 : 0.019), dist % 2 === 0 ? iceMat : silverMat);
        sp.position.set(Math.sin(ang) * 0.158, 0.030, Math.cos(ang) * 0.158);
        sp.rotation.x = 0.14;
        sp.rotation.z = -Math.sin(ang) * 0.14;
        root.add(sp);
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), coreMat);
      gem.scale.set(0.85, 1.4, 0.55);
      gem.position.set(0, 0.052, 0.172);
      root.add(gem);
      return { root, mats, styleId };
    }

    if (styleId === 'cr_malakor') {
      // Phase 7 Endgame Boss-Trophy Halo: Archon Malakor's Dual-Ring Chrono-Orrery Halo
      const goldMat = animeMat(0xe6be5c, { metal: true });
      const darkGoldMat = animeMat(0x9a732a, { metal: true });
      const chronoMat = animeMat(0x52f6ff, { emissive: 0x26d8ea, emissiveIntensity: 0.55, metal: true, keepEm: true });
      const indigoMat = animeMat(0x28244a, { metal: true });
      mats.push(goldMat, darkGoldMat, chronoMat, indigoMat);

      const spin = new THREE.Group();
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.013, 6, 36), goldMat);
      const midTrack = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.006, 6, 32), darkGoldMat);
      spin.add(outerRing, midTrack);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const major = (k % 3 === 0);
        const ray = new THREE.Mesh(makeTaperedSpireGeo(major ? 0.125 : 0.062, major ? 0.020 : 0.011), major ? goldMat : darkGoldMat);
        ray.position.set(Math.cos(a) * 0.252, Math.sin(a) * 0.252, 0);
        ray.rotation.z = a - Math.PI * 0.5;
        spin.add(ray);
        if (major) {
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), chronoMat);
          gem.scale.set(0.85, 0.85, 0.55);
          gem.position.set(Math.cos(a) * 0.236, Math.sin(a) * 0.236, 0);
          spin.add(gem);
        }
      }

      // Inner counter-rotating chrono gyre + central temporal crystal
      const spin2 = new THREE.Group();
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.009, 6, 28), chronoMat);
      const brace = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.006, 6, 24), indigoMat);
      spin2.add(innerRing, brace);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        const spoke = new THREE.Mesh(makeTaperedSpireGeo(0.055, 0.010), goldMat);
        spoke.position.set(Math.cos(a) * 0.155, Math.sin(a) * 0.155, 0);
        spoke.rotation.z = a - Math.PI * 0.5;
        spin2.add(spoke);
      }
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), chronoMat);
      core.scale.set(0.8, 1.35, 0.6);
      spin2.add(core);
      root.add(spin, spin2);
      return { root, spin, spin2, mats, styleId };
    }

    // cr_sunburst: refined 0.22m Celestial Filigree Halo mounted behind the head
    const goldMat = animeMat(0xdab358, { metal: true });
    const darkGoldMat = animeMat(0x8e6b2a, { metal: true });
    const enamelMat = animeMat(0x213d76, { metal: true });
    mats.push(goldMat, darkGoldMat, enamelMat);

    const spin = new THREE.Group();
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.011, 6, 32), goldMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 24), darkGoldMat);
    spin.add(outerRing, innerRing);

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const isMajor = (k % 2 === 0);
      const ray = new THREE.Mesh(makeTaperedSpireGeo(isMajor ? 0.105 : 0.065, isMajor ? 0.018 : 0.012), goldMat);
      ray.position.set(Math.cos(a) * 0.215, Math.sin(a) * 0.215, 0);
      ray.rotation.z = a - Math.PI * 0.5;
      spin.add(ray);
      if (isMajor) {
        const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), enamelMat);
        stud.scale.set(0.9, 0.9, 0.45);
        stud.position.set(Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0);
        spin.add(stud);
      }
    }
    root.add(spin);
    return { root, spin, mats, styleId };
  }

  // ---- sculpted cape collar, shoulder brooches & chest chain (tailored fit) -------------------
  function buildCapeHardware(styleId, isAnimeHero) {
    const cfg = CAPE_STYLES[styleId] || CAPE_STYLES.cp_commander;
    const g = new THREE.Group();
    const metalMat = animeMat(cfg.hardware, { metal: true });

    if (isAnimeHero) {
      // Omit rear collar hoop so long anime hair flows unobstructed over the shoulders;
      // tuck clasps and chest chain snugly forward onto the clavicles.
      [-1, 1].forEach((side) => {
        const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), metalMat);
        clasp.scale.set(0.85, 1.05, 0.40);
        clasp.position.set(side * 0.145, -0.015, 0.065);
        g.add(clasp);
      });

      const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.142, -0.015, 0.065),
        new THREE.Vector3(-0.06, -0.055, 0.145),
        new THREE.Vector3(0.06, -0.055, 0.145),
        new THREE.Vector3(0.142, -0.015, 0.065)
      ]);
      const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 10, 0.007, 5, false), metalMat);
      g.add(chain);
      return g;
    }

    const collarMat = animeMat(cfg.collar, { roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
    const trimMat = animeMat(cfg.hardware, { metal: true });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.185, 0.075, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), collarMat);
    collar.position.set(0, 0.02, 0.045);
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.010, 5, 14, Math.PI * 0.76), trimMat);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.rotation.z = -Math.PI * 0.62;
    collarTrim.position.set(0, 0.058, 0.045);
    g.add(collar, collarTrim);

    [-1, 1].forEach((side) => {
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), metalMat);
      clasp.scale.set(1.0, 1.2, 0.45);
      clasp.position.set(side * 0.168, -0.015, 0.02);
      g.add(clasp);
    });

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.164, -0.015, 0.02),
      new THREE.Vector3(-0.07, -0.06, 0.12),
      new THREE.Vector3(0.07, -0.06, 0.12),
      new THREE.Vector3(0.164, -0.015, 0.02)
    ]);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 10, 0.007, 5, false), metalMat);
    g.add(chain);
    return g;
  }

  // Fit presets for Sketchfab base GLBs (sleek balanced scale, zero neon wash)
  const ASSET_DIR = 'assets/models/cosmetics/';
  const DEMON_CLS = { berserker: 1, ranger: 1 };
  let WING_LIFT = 0.36;
  window.CR_WINGLIFT = (v) => { WING_LIFT = v; };
  const FIT = {
    wings_angel: { k: 1.28 / 459, cx: 0, cy: 231, cz: -28, tintColor: 0xf4efe4, tintAmt: 0.25, metal: false },
    wings_demon: { k: 1.34 / 441, cx: -4, cy: 249, cz: 45, tintColor: 0x4b2a3b, tintAmt: 0.45, metal: false },
    crown_fantasy: { k: 0.29 / 0.19, cx: 0, cy: 0.054, cz: 0.404, tintColor: 0xdfba66, tintAmt: 0.55, metal: true }
  };
  const HEAD_OFFSET = {
    vanguard: { up: 0.205, fwd: 0.015 },
    ranger: { up: 0.195, fwd: 0.015 },
    berserker: { up: 0.205, fwd: 0.015 },
    arcanist: { up: 0.200, fwd: 0.015 }
  };
  // the brow crowns sit down on the hair: how high above the head bone, how far
  // forward, and how wide and deep the band is so it closes round this head (measured on the heroine's own hair)
  const BROW_SEAT = {
    vanguard: { up: 0.128, fwd: 0.006, w: 0.82, d: 0.78 },
    ranger: { up: 0.143, fwd: 0.008, w: 0.86, d: 0.71 },
    berserker: { up: 0.130, fwd: 0.008, w: 0.72, d: 0.85 },
    arcanist: { up: 0.138, fwd: 0.008, w: 0.89, d: 0.83 }
  };
  const SOVEREIGN_UP = 0.055;                                      // the downloaded crown is placed by its middle, not its band
  const _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _hm = new THREE.Matrix4();
  // how the cloth leaves the back: where it starts, over what length, how far. The Vanguard's sash hangs behind her waist
  const CAPE_DRAPE = { vanguard: [0.05, 0.46, 0.25] }, DRAPE = [0.26, 0.40, 0.22];

  const SLOT_BONES = [['Head'], ['spine_03', 'clavicle_l', 'clavicle_r'], ['hand_l', 'hand_r'], ['thigh_l', 'thigh_r'], ['foot_l', 'foot_r']];
  const ARMOR_TUNE = [
    null,
    { lerp: 0.04, em: 0.0, metal: 0.05 },
    { lerp: 0.12, em: 0.03, metal: 0.12 },
    { lerp: 0.18, em: 0.06, metal: 0.25, rough: 0.45 },
    { lerp: 0.24, em: 0.10, metal: 0.36, rough: 0.38, pulse: 0.04 },
    { lerp: 0.28, em: 0.14, metal: 0.42, rough: 0.34, pulse: 0.06 }
  ];

  // per-power aura signature
  const AURA = {
    skybreaker: { c: [0x9fd8ff, 0xffffff], at: 'body', grav: -4, sp: [1, 2.5] },
    meteorheart: { c: [0xff5a1a, 0xffb35c], at: 'feet', grav: -2.5, sp: [0.5, 1.6] },
    juggler: { c: [0x7fe3ff, 0xffffff], at: 'orbit', grav: -1, sp: [0.4, 1] },
    executioner: { c: [0x8a0f1f, 0xff3b5c], at: 'feet', grav: -1.5, sp: [0.3, 1] },
    chainstorm: { c: [0x8fd8ff, 0xe8f6ff], at: 'body', grav: 0, sp: [3, 6], crackle: true },
    phantomstep: { c: [0xb266ff, 0xe0c2ff], at: 'feet', grav: -1.5, sp: [0.5, 1.5] },
    aegis: { c: [0xf3c86b, 0xfff1c2], at: 'orbit', grav: -0.5, sp: [0.3, 0.8] },
    secondwind: { c: [0x7dffb0, 0xffffff], at: 'body', grav: -2, sp: [0.4, 1.2] },
    stormrunner: { c: [0x6fc8ff, 0xffffff], at: 'feet', grav: 0, sp: [2.5, 5], crackle: true },
    bloodthirst: { c: [0xc4142c, 0xff6a7a], at: 'body', grav: 3, sp: [0.5, 1.5] },
    overclock: { c: [0xff9a2e, 0xffe066], at: 'orbit', grav: -2, sp: [0.8, 2] },
    synergist: { c: [0x38e8ff, 0xb9f6ff], at: 'orbit', grav: -1, sp: [0.4, 1] },
    echocaster: { c: [0xc9a6ff, 0xffffff], at: 'body', grav: -1.5, sp: [0.4, 1.1] },
    huntersfocus: { c: [0xffd56b, 0xffffff], at: 'body', grav: -1, sp: [0.3, 0.9] }
  };

  const css = `
  .fl-epic { box-shadow: inset 0 0 10px rgba(178,102,255,.35), 0 0 8px rgba(178,102,255,.25) !important; }
  .fl-legendary, .fl-mythic { position: relative; overflow: hidden; }
  .fl-legendary { animation: flLeg 1.8s ease-in-out infinite alternate; }
  .fl-mythic { animation: flMyth 1.2s ease-in-out infinite alternate; }
  @keyframes flLeg { from { box-shadow: inset 0 0 8px rgba(255,154,46,.35), 0 0 6px rgba(255,154,46,.35); } to { box-shadow: inset 0 0 16px rgba(255,154,46,.6), 0 0 16px rgba(255,154,46,.65); } }
  @keyframes flMyth { from { box-shadow: inset 0 0 10px rgba(255,59,92,.45), 0 0 8px rgba(255,59,92,.4); } to { box-shadow: inset 0 0 20px rgba(255,90,209,.7), 0 0 20px rgba(255,59,92,.75); } }
  .fl-legendary::after, .fl-mythic::after { content: ''; position: absolute; top: -50%; left: -60%; width: 40%; height: 200%; pointer-events: none;
    background: linear-gradient(100deg, transparent, rgba(255,255,255,.28), transparent); transform: rotate(12deg); animation: flSweep 2.8s ease-in-out infinite; }
  .fl-mythic::after { animation-duration: 1.9s; background: linear-gradient(100deg, transparent, rgba(255,200,230,.38), transparent); }
  @keyframes flSweep { 0% { left: -60%; } 55%, 100% { left: 130%; } }
  `;

  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, updateWeaponTrails: GP.updateWeaponTrails,
    renderInventoryModal: GP.renderInventoryModal, equipItem: GP.equipItem, renderComfort: GP.renderComfort,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, handleRemotePlayerState: GP.handleRemotePlayerState
  };
  const _v = new THREE.Vector3(), _b = new THREE.Box3(), _c = new THREE.Color();
  const _v2 = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _f2 = new THREE.Vector3(), _r = new THREE.Vector3(), _m4 = new THREE.Matrix4();
  let CAPE_BACK = 0.13;
  window.CR_CAPEBACK = (v) => { CAPE_BACK = v; };

  Object.assign(GP, {
    initMMOWorld() {
      const r = orig.initMMOWorld ? orig.initMMOWorld.apply(this, arguments) : undefined;
      if (!document.getElementById('cr-flair-css')) {
        const s = document.createElement('style'); s.id = 'cr-flair-css'; s.textContent = css; document.head.appendChild(s);
      }
      const box = document.querySelector('#settings-modal .modal-box');
      if (box && !document.getElementById('cr-credits')) {
        const c = document.createElement('div'); c.id = 'cr-credits';
        c.style.cssText = 'margin-top:12px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);font:500 10.5px/1.5 Inter,sans-serif;color:rgba(245,242,235,.5);';
        c.innerHTML = 'Model credits (Sketchfab): "Ultra low poly angel wings (Animated)" and "Low Poly Demon Wings (animated)" by Leonardo Carvalho; ' +
          '"Low-poly Fantasy Crown" by Levi Zacharias, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener" style="color:inherit;">CC BY 4.0</a>.';
        box.appendChild(c);
      }
      return r;
    },

    flairOf(ent) {
      if (ent === this.player) {
        const eq = (this.mmoState && this.mmoState.equip) || {};
        const w = eq.weapon, o = eq.offhand;
        const pw = this._legend ? Object.keys(this._legend) : [];
        const myth = !!(this._legend && Object.values(this._legend).some(k => k > 1));
        const a = ARMOR_SLOTS.map(sl => (eq[sl] ? RIDX[eq[sl].rarity] : 0));
        let t = (w && w.temper) || 0;
        if (this._qaTemperVal === undefined) {
          const qp = new URLSearchParams(location.search).get('qaTemper');
          this._qaTemperVal = (qp !== null && !isNaN(parseInt(qp, 10))) ? Math.max(0, Math.min(12, parseInt(qp, 10))) : -1;
        }
        if (this._qaTemperVal >= 0) t = this._qaTemperVal;
        return { w: w ? RIDX[w.rarity] : 0, o: o ? RIDX[o.rarity] : 0, wm: w ? w.model : '', om: o ? o.model : '', pw, myth, a, t };
      }
      const f = ent._flairNet;
      if (!f) return null;
      return { w: f.w || 0, o: f.o || 0, wm: ent.weaponId || '', om: ent.offhandId || '', pw: f.pw || [], myth: !!f.m, a: Array.isArray(f.a) ? f.a : [0, 0, 0, 0, 0], t: f.t || 0 };
    },

    flairScan(ent, F) {
      const st = ent._flair || (ent._flair = { holders: [], ring: null, temperAura: null, emb: 0, aura: 0, key: '' });
      const tLv = F.t || 0;
      const tCfg = temperTierFor(tLv);
      const key = `${F.w}|${F.o}|${F.wm}|${F.om}|${F.pw.join(',')}|${F.myth}|t${tLv}|${FXL}`;
      const fresh = st.holders.length && st.holders.every(h => h.holder.parent);
      if (st.key === key && fresh) return st;
      st.key = key;
      st.holders = [];
      if (!ent.meshRoot) return st;
      const low = isLowFx();
      const fxOff = FXL === 'off';
      const tScale = fxOff ? 0 : (FXL === 'full' ? 1.0 : 0.84);
      const found = [];
      ent.meshRoot.traverse((o) => { if (o.userData && o.userData.isAttachedWeapon) found.push(o); });
      found.forEach((holder) => {
        // Clear any prior attached temper particle cloud / glow shell before rebuilding for new tier
        for (let i = holder.children.length - 1; i >= 0; i--) {
          const ch = holder.children[i];
          if (ch.userData && ch.userData.temperFx) {
            holder.remove(ch);
            if (ch.traverse) {
              ch.traverse((o) => {
                if (o.isPoints && o.geometry) o.geometry.dispose();
                if (o.material && o.material.dispose) o.material.dispose();
              });
            } else {
              if (ch.geometry) ch.geometry.dispose();
              if (ch.material) ch.material.dispose();
            }
          }
        }
        const wid = holder.userData.weaponId;
        const isMainW = !!(wid && (wid === F.wm || found.length === 1 || wid === ent.weaponId));
        const r = wid && wid === F.wm ? F.w : (wid && wid === F.om ? F.o : 0);
        const mats = [];
        holder.traverse((c) => {
          if (!c.isMesh || !c.material || (c.userData && c.userData.flairFx)) return;
          if (!c.userData.flairOwn) {
            c.material = Array.isArray(c.material) ? c.material.map(m => m.clone()) : c.material.clone();
            c.userData.flairOwn = true;
          }
          (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => {
            if (!m.emissive || /^Glow/.test(m.name)) return;             // gems and light cores keep their own light
            if (!m.userData.flBase) m.userData.flBase = { e: m.emissive.getHex(), i: m.emissiveIntensity };
            mats.push(m);
          });
        });
        // Apply escalating Blacksmith Temper shader on main/dual weapons (with rarity glow fallback if untempered)
        const applyTemper = !fxOff && (isMainW || (ent.classId === 'berserker' && wid && wid === ent.offhandId));
        if (applyTemper && tLv >= 1 && window.setTemperWeaponMaterial) {
          const shaderLv = tCfg.tier >= 1 ? tCfg.tier : (tLv === 2 ? 0.34 : 0.22);
          mats.forEach((m) => {
            m.emissive.setHex(m.userData.flBase.e);
            m.emissiveIntensity = m.userData.flBase.i;
            window.setTemperWeaponMaterial(m, shaderLv, tCfg.colA, tCfg.colB);
          });
        } else {
          mats.forEach((m) => {
            if (window.setTemperWeaponMaterial) window.setTemperWeaponMaterial(m, 0);
          });
          if (r >= R_RARE && gfx().em > 0 && !/@/.test(holder.userData.look || '')) {   // a weapon with its own look needs no tint
            const col = RCOL[RID[r]];
            const emLvl = r >= R_MYTH ? 0.34 : (r >= R_LEG ? 0.26 : (r >= R_EPIC ? 0.20 : 0.12));
            mats.forEach((m) => { m.emissive.setHex(col); m.emissiveIntensity = emLvl * gfx().em; });
          } else {
            mats.forEach((m) => { m.emissive.setHex(m.userData.flBase.e); m.emissiveIntensity = m.userData.flBase.i; });
          }
        }
        let tPts = null, tShell = null;
        if (applyTemper && tCfg.tier >= 1) {
          tPts = makeWeaponTemperParticles(holder, tCfg, low);
          if (tPts && tPts.material && tPts.material.uniforms) tPts.material.uniforms.uIntensity.value = tScale;
          tShell = makeWeaponGlowShell(holder, tCfg, low);
          if (tShell && tShell.userData.shellU) tShell.userData.shellU.uIntensity.value = tScale;
        }
        st.holders.push({ holder, mats, r, tPts, tShell, tTier: applyTemper ? tCfg.tier : 0 });
      });
      // Hero Temper Prestige Aura (+6 Arcane Runes/Crescent, +9 Solar Flame Ring, +12 Sovereign Halo)
      if (st.temperAura) {
        if (st.temperAura.parent) st.temperAura.parent.remove(st.temperAura);
        st.temperAura.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        st.temperAura = null;
      }
      if (!fxOff && tCfg.tier >= 2 && ent.meshRoot) {
        const auraGrp = makeTemperHeroAura(tCfg, low);
        if (auraGrp) {
          (auraGrp.userData.temperUniforms || []).forEach((u) => { if (u.uIntensity) u.uIntensity.value = tScale; });
          ent.meshRoot.add(auraGrp);
          st.temperAura = auraGrp;
        }
      }
      // Refined engraved dark-gold/crimson rune disc underfoot (only if no higher-priority temper aura disc active)
      if (st.ring) { if (st.ring.parent) st.ring.parent.remove(st.ring); st.ring.geometry.dispose(); st.ring.material.dispose(); st.ring = null; }
      if (F.pw.length && ent.meshRoot && gfx().ring && !st.temperAura) {
        const ring = makeRuneRingDisc(F.myth);
        ent.meshRoot.add(ring);
        st.ring = ring;
      }
      return st;
    },

    flairTick(ent, dt, t) {
      const F = this.flairOf(ent);
      if (!F || !ent.meshRoot || !ent.meshRoot.visible || ent.dead) return;
      const st = (ent._flair && ent._flairScanT > 0) ? ent._flair : this.flairScan(ent, F);
      ent._flairScanT = (ent._flairScanT || 0) - dt;
      if (ent._flairScanT <= 0) { ent._flairScanT = 0.5; this.flairScan(ent, F); }
      st.emb -= dt;
      const emit = st.emb <= 0;
      if (emit) st.emb = 0.22;
      for (let i = 0; i < st.holders.length; i++) {
        const h = st.holders[i];
        if (h.tPts && h.tPts.material && h.tPts.material.uniforms) {
          h.tPts.material.uniforms.uTime.value = t;
        }
        if (h.tShell && h.tShell.userData && h.tShell.userData.shellU) {
          h.tShell.userData.shellU.uTime.value = t;
        }
        if (h.tTier >= 1 || h.r < R_EPIC) continue;
        const myth = h.r >= R_MYTH;
        if (h.r >= R_LEG && gfx().em > 0) {
          const k = gfx().em * (myth ? 0.30 + 0.10 * Math.abs(Math.sin(t * 4.5)) : 0.24 + 0.07 * Math.sin(t * 2.8));
          for (let j = 0; j < h.mats.length; j++) h.mats[j].emissiveIntensity = k;
        }
        if (emit && this.vfxSparks && Math.random() < gfx().spark * 0.4 && (h.r >= R_LEG || Math.random() < 0.25)) {
          _b.setFromObject(h.holder);
          if (_b.isEmpty()) continue;
          _b.getCenter(_v);
          _v.x += (Math.random() - 0.5) * 0.2; _v.y += (Math.random() - 0.3) * 0.35; _v.z += (Math.random() - 0.5) * 0.2;
          const col = RCOL[RID[h.r]];
          this.vfxSparks(_v, 1, { cols: myth ? [col, 0xffd2e0, 0xffffff] : [col, 0xfff3d4], speed: [0.3, 1.1], life: [0.35, 0.65], grav: myth ? 0 : -2.2, width: 0.028 });
        }
      }
      if (st.temperAura && st.temperAura.userData.temperUniforms) {
        const us = st.temperAura.userData.temperUniforms;
        for (let k = 0; k < us.length; k++) us[k].uTime.value = t;
        st.temperAura.visible = !ent._mount;
      }
      this.armorTick(ent, F, dt, t);
      if (st.ring && st.ring.material.uniforms) st.ring.material.uniforms.uTime.value = t;
      if (F.pw.length && this.vfxSparks && gfx().aura > 0) {
        st.aura -= dt;
        if (st.aura <= 0) {
          st.aura = 0.45 / gfx().aura;
          const pw = F.pw[Math.floor(Math.random() * F.pw.length)];
          const A = AURA[pw];
          if (A) {
            const p = ent.pos, h = (ent.desiredHeight || 1.8);
            if (A.at === 'feet') _v.set(p.x + (Math.random() - 0.5) * 0.9, (p.y || 0) + 0.1, p.z + (Math.random() - 0.5) * 0.9);
            else if (A.at === 'orbit') { const a = t * 2.2 + Math.random() * 0.4; _v.set(p.x + Math.cos(a) * 0.8, (p.y || 0) + 1.1, p.z + Math.sin(a) * 0.8); }
            else _v.set(p.x + (Math.random() - 0.5) * 0.6, (p.y || 0) + 0.6 + Math.random() * h * 0.6, p.z + (Math.random() - 0.5) * 0.6);
            this.vfxSparks(_v, A.crackle ? 2 : 1, { cols: A.c, speed: A.sp, life: A.crackle ? [0.12, 0.22] : [0.45, 0.85], grav: A.grav, width: 0.028 });
          }
        }
      }
    },

    // ---- preference resolution (Wardrobe + gear fallback) -------------------------------------
    wingPref(ent) { const C = this.cosOf ? this.cosOf(ent) : null; return (C && C.wg) ? C.wg : 'auto'; },
    crownPref(ent) { const C = this.cosOf ? this.cosOf(ent) : null; return (C && C.cr) ? C.cr : 'auto'; },
    capePref(ent) { const C = this.cosOf ? this.cosOf(ent) : null; return (C && C.cp) ? C.cp : 'auto'; },

    resolveWing(ent, chestR) {
      const pref = this.wingPref(ent);
      if (pref === 'none') return null;
      if (pref === 'wg_seraph' || pref === 'wg_abyssal' || pref === 'wg_blades' || pref === 'wg_raven' || pref === 'wg_ignaroth' || pref === 'wg_hywirl') return pref;
      if (pref === 'angel') return 'wg_seraph';
      if (pref === 'demon') return 'wg_abyssal';
      return chestR >= R_LEG ? (DEMON_CLS[ent.classId] ? 'wg_abyssal' : 'wg_seraph') : null;
    },

    resolveCrown(ent, headR) {
      const pref = this.crownPref(ent);
      if (pref === 'none') return null;
      if (pref === 'cr_sovereign' || pref === 'cr_valkyrie' || pref === 'cr_archon' || pref === 'cr_sunburst' || pref === 'cr_frostmaw' || pref === 'cr_malakor') return pref;
      if (headR >= R_MYTH) return 'cr_sunburst';
      if (headR >= R_LEG) return 'cr_sovereign';
      return null;
    },

    resolveCape(ent, chestR, hasBuiltInCloak) {
      const pref = this.capePref(ent);
      if (pref === 'none') return null;
      if (CAPE_STYLES[pref]) return pref;
      return (chestR >= R_EPIC && !hasBuiltInCloak) ? 'cp_commander' : null;
    },

    // ---- armor, cape, wings, crown (strict mutual exclusion + built-in accessory hiding) -----
    armorScan(ent, F) {
      const A = ent._armor || (ent._armor = { parts: [], bones: {}, builtinBack: [], builtinHead: [], builtinHalo: [], key: '', cape: null, emit: 0 });
      const glb = ent.glbNode || ent.meshRoot;
      const wp = this.wingPref(ent), crp = this.crownPref(ent), cpp = this.capePref(ent);
      const key = `${F.a.join(',')}|${glb ? glb.uuid : ''}|${wp}|${crp}|${cpp}|${FXL}`;
      if (A.key === key && A.parts.every(pt => pt.mesh.parent)) return A;
      A.key = key; A.parts = []; A.bones = {}; A.builtinBack = []; A.builtinHead = []; A.builtinHalo = []; A.capeFit = undefined; A.isAnimeHero = false;
      if (!ent.meshRoot) return A;

      let hasCloak = false;
      ent.meshRoot.traverse((o) => {
        if (o.isBone) A.bones[o.name] = o;
        if (!o.isMesh || !o.material) return;
        let q = o.parent, inWeapon = false;
        while (q && q !== ent.meshRoot) { if (q.userData && q.userData.isAttachedWeapon) { inWeapon = true; break; } q = q.parent; }
        if (inWeapon || o.userData.flairFx) return;
        if (/^Anime_Hero_Body/i.test(o.name)) A.isAnimeHero = true;
        if (/Cloak/i.test(o.name) || (A.isAnimeHero && ent.classId === 'vanguard')) hasCloak = true;
        if (/^(Vanguard_Paladin_Cloak|Vanguard_Cloak_Clasp|Ranger_Quiver|Ranger_Quiver_Rim|Ranger_QuiverArrow_|Ranger_ArrowFletch_)/i.test(o.name)) {
          A.builtinBack.push(o);
        } else if (/^(Arcanist_Halo|Arcanist_InnerHalo)$/i.test(o.name)) {
          A.builtinHalo.push(o);
        } else if (/^(Vanguard_Helm_Crown|Vanguard_Plume_|Arcanist_Hat_|Arcanist_Crown_|Berserker_WarHelm|Berserker_HelmRim|Berserker_HornBase_|Berserker_HornTip_)/i.test(o.name)) {
          A.builtinHead.push(o);
        }
        const sl = meshSlot(o.name);
        if (sl < 0) return;
        if (!o.userData.flairOwn) { o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); o.userData.flairOwn = true; }
        const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(m => m && m.color);
        const hRimAmt = ent === this.player ? 1.0 : 0.78;
        const hRimCol = (window.CR_CLASS_RIM && window.CR_CLASS_RIM[ent.classId]) || 0xf4e8cc;
        mats.forEach((m) => {
          if (window.setHeroRimMaterial) window.setHeroRimMaterial(m, hRimAmt, hRimCol);
          if (!m.userData.arBase) m.userData.arBase = { c: m.color.getHex(), e: m.emissive ? m.emissive.getHex() : 0, ei: m.emissiveIntensity || 1, mt: m.metalness, rg: m.roughness };
          const b = m.userData.arBase, r = F.a[sl] || 0, T = ARMOR_TUNE[r];
          m.color.setHex(b.c);
          if (m.emissive) { m.emissive.setHex(b.e); m.emissiveIntensity = b.ei; }
          if (m.metalness !== undefined) m.metalness = b.mt;
          if (m.roughness !== undefined) m.roughness = b.rg;
          if (T) {
            const col = RCOL[RID[r]];
            m.color.lerp(_c.setHex(col), T.lerp * gfx().tint);
            if (m.emissive && gfx().em > 0) { m.emissive.setHex(col); m.emissiveIntensity = T.em * gfx().em; }
            if (m.metalness !== undefined) m.metalness = Math.max(b.mt || 0, T.metal);
            if (T.rough !== undefined && m.roughness !== undefined) m.roughness = Math.min(b.rg === undefined ? 1 : b.rg, T.rough);
          }
        });
        A.parts.push({ mesh: o, mats, sl });
      });

      const chest = F.a[1] || 0, head = F.a[0] || 0;
      const expW = (wp === 'wg_seraph' || wp === 'wg_abyssal' || wp === 'wg_blades' || wp === 'wg_raven' || wp === 'wg_ignaroth' || wp === 'wg_hywirl' || wp === 'angel' || wp === 'demon');
      const expC = !!CAPE_STYLES[cpp];
      let wantW = this.resolveWing(ent, chest) || '';
      let wantCape = this.resolveCape(ent, chest, hasCloak) || '';
      // Back slot mutual exclusion: Cape OR Wings, never both at once
      if (expW) wantCape = '';
      else if (expC) wantW = '';
      else if (wantW) wantCape = '';

      const wantC = this.resolveCrown(ent, head) || '';
      const isBrowCrown = wantC === 'cr_sovereign' || wantC === 'cr_valkyrie' || wantC === 'cr_archon' || wantC === 'cr_frostmaw';
      const isBackHalo = wantC === 'cr_sunburst' || wantC === 'cr_malakor';

      // Hide class built-in accessories cleanly when replaced by Wardrobe cosmetics
      A.builtinBack.forEach((o) => { o.visible = !(wantW || expC); });
      A.builtinHead.forEach((o) => { o.visible = !isBrowCrown; });
      A.builtinHalo.forEach((o) => { o.visible = !(isBackHalo || wantW); });

      if (A.capeKey !== wantCape || (wantCape && A.capeIsAnime !== !!A.isAnimeHero)) {
        if (A.cape) {
          this.scene.remove(A.cape);
          A.cape.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } });
          A.cape = null;
        }
        A.capeKey = wantCape;
      }
      if (wantCape && !A.cape && A.bones.spine_03) {
        const g = new THREE.PlaneGeometry(0.58, 0.96, 12, 16);
        g.translate(0, -0.48, 0);
        const gp = g.attributes.position;
        for (let i = 0; i < gp.count; i++) {
          const d = -gp.getY(i) / 0.96;
          gp.setX(i, gp.getX(i) * (0.58 + 0.50 * d));
        }
        const tex = capeTexture(wantCape);
        const mat = animeMat(0xffffff, { map: tex, roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide, alphaTest: 0.5 });
        const cape = new THREE.Mesh(g, mat);
        cape.userData.flairFx = true;
        cape.castShadow = true;
        cape.frustumCulled = false;
        cape.userData.base = Float32Array.from(g.attributes.position.array);
        cape.add(buildCapeHardware(wantCape, A.isAnimeHero));
        A.cape = cape;
        A.capeIsAnime = !!A.isAnimeHero;
        this.scene.add(cape);
      }

      if (A.wingsKey !== wantW) { this.cosDrop(A, 'wings'); A.wingsKey = wantW; }
      if (A.crownKey !== wantC) { this.cosDrop(A, 'crown'); A.crownKey = wantC; }
      return A;
    },

    // ---- downloaded + custom sculpted cosmetics -----------------------------------------------
    cosTemplate(file) {
      const T = this._cosTpl || (this._cosTpl = {});
      if (T[file]) return T[file].gl || null;
      T[file] = { gl: null };
      this.loader.load(ASSET_DIR + file + '.glb?v=2', (gl) => {
        gl.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.frustumCulled = false; o.castShadow = true;
          [].concat(o.material).forEach((m) => {
            m.metalnessMap = null; m.roughnessMap = null; m.normalMap = null;
            m.metalness = 0.2; m.roughness = 0.55; m.needsUpdate = true;
          });
        });
        T[file].gl = gl;
      }, undefined, () => { T[file].failed = true; });
      return null;
    },

    cosDrop(A, slot) {
      const c = A[slot]; if (!c) return;
      if (c.mixer) c.mixer.stopAllAction();
      if (c.root.parent) c.root.parent.remove(c.root);
      c.root.traverse((o) => {
        if (o.isMesh) {
          if (c.custom && o.geometry) o.geometry.dispose();
          [].concat(o.material).forEach(m => m && m.dispose && m.dispose());
        }
      });
      A[slot] = null;
    },

    cosBuildGLB(file, styleId) {
      const fit = FIT[file];
      const gl = this.cosTemplate(file);
      if (!gl || !fit) return null;
      const inner = (typeof cloneSkinnedModel === 'function') ? cloneSkinnedModel(gl.scene) : gl.scene.clone(true);
      const mats = [];
      inner.traverse((o) => {
        if (!o.isMesh) return;
        o.material = [].concat(o.material).map((m) => {
          const c = m.clone();
          // ZERO full-mesh neon emissive! Shade with anime 2-step cel ramp + subtle material palette
          if (c.emissive) { c.emissive.setHex(0x000000); c.emissiveIntensity = 0; }
          if (fit.tintColor) c.color.lerp(_c.setHex(fit.tintColor), fit.tintAmt || 0.25);
          if (window.makeAnimeMaterial) window.makeAnimeMaterial(c, { preserveMetal: !!fit.metal });
          if (window.CR_HEROPBR) window.CR_HEROPBR.dress(c, fit.metal ? 'metal' : 'cloth', fit.k);
          mats.push(c);
          return c;
        });
        if (o.material.length === 1) o.material = o.material[0];
      });
      inner.scale.setScalar(fit.k);
      inner.position.set(-fit.cx * fit.k, -fit.cy * fit.k, -fit.cz * fit.k);
      const root = new THREE.Group();
      root.add(inner);
      if (styleId === 'wg_seraph' || styleId === 'wg_abyssal') {
        const harness = buildWingHarness(styleId);
        harness.position.set(0, -WING_LIFT + 0.08, 0.04);
        root.add(harness);
      }
      root.userData.flairFx = true;
      this.scene.add(root);
      const c = { root, inner, mats, mixer: null, acts: {}, styleId, custom: false, isGLB: true };
      if (gl.animations && gl.animations.length) {
        c.mixer = new THREE.AnimationMixer(inner);
        gl.animations.forEach((clip) => {
          const kind = /Fly(?!\.001)/.test(clip.name) ? 'fly' : (/Idle/.test(clip.name) ? 'idle' : (/Fly\.001/.test(clip.name) ? 'skip' : 'all'));
          if (kind === 'skip') return;
          const a = c.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(kind === 'fly' ? 0 : 1);
          (c.acts[kind] || (c.acts[kind] = [])).push(a);
        });
      }
      return c;
    },

    cosBuildWing(styleId) {
      if (styleId === 'wg_seraph') return this.cosBuildGLB('wings_angel', 'wg_seraph');
      if (styleId === 'wg_abyssal') return this.cosBuildGLB('wings_demon', 'wg_abyssal');
      const built = styleId === 'wg_blades' ? buildBladesWings()
        : (styleId === 'wg_ignaroth' ? buildIgnarothWings()
        : (styleId === 'wg_hywirl' ? buildHywirlWings() : buildRavenWings()));
      built.root.userData.flairFx = true;
      built.custom = true;
      built.styleId = styleId;
      this.scene.add(built.root);
      return built;
    },

    cosBuildCrown(styleId) {
      if (styleId === 'cr_sovereign') return this.cosBuildGLB('crown_fantasy', 'cr_sovereign');
      const built = buildCustomCrown(styleId);
      built.root.userData.flairFx = true;
      built.custom = true;
      this.scene.add(built.root);
      return built;
    },

    cosTick(ent, A, F, dt, t) {
      const vis = !!(ent.meshRoot && ent.meshRoot.visible) && !ent.dead && !(ent.glbNode && ent.glbNode.visible === false);   // gone in mid-blink: what she wears goes with her
      const moving = !!(ent.isMovingNow || ent.isMoving || (ent === this.player && this.keys && (this.keys.w || this.keys.a || this.keys.s || this.keys.d)));
      const hasCape = !!A.cape;

      // ---- wings on the back ----
      if (A.wingsKey && !A.wings && A.bones.spine_03) {
        A.wings = this.cosBuildWing(A.wingsKey);
      }
      if (A.wings && A.bones.spine_03) {
        const W = A.wings;
        const by = this.bodyYaw(A, ent), fx = Math.sin(by), fz = Math.cos(by);
        A.bones.spine_03.getWorldPosition(_v);
        const yOff = W.isGLB ? WING_LIFT : 0.06;
        const zPush = hasCape ? 0.19 : 0.14;
        W.root.position.set(_v.x - fx * zPush, _v.y + yOff, _v.z - fz * zPush);
        W.root.rotation.set(0, by, 0);
        W.root.visible = vis && !ent._mount;
        if (W.mixer) {
          const fly = moving ? 1 : 0;
          W.flyW = (W.flyW || 0) + (fly - (W.flyW || 0)) * Math.min(1, dt * 5);
          (W.acts.fly || []).forEach(a => a.setEffectiveWeight(W.flyW));
          (W.acts.idle || []).forEach(a => a.setEffectiveWeight(1 - W.flyW));
          (W.acts.all || []).forEach(a => a.setEffectiveTimeScale(moving ? 1.8 : 1));
          if (W.root.visible) W.mixer.update(dt);
        } else if (W.customUpdate && W.root.visible) {
          W.customUpdate(dt, t, moving);
        }
        // Subtle signature ember / frost / feather motes on boss-trophy & feathered wings
        if ((W.styleId === 'wg_seraph' || W.styleId === 'wg_raven' || W.styleId === 'wg_ignaroth' || W.styleId === 'wg_hywirl') && (moving || W.styleId === 'wg_ignaroth' || W.styleId === 'wg_hywirl') && gfx().spark >= 0.2 && this.vfxSparks && W.root.visible) {
          W.spark = (W.spark || 0) - dt;
          if (W.spark <= 0) {
            W.spark = (W.styleId === 'wg_ignaroth' || W.styleId === 'wg_hywirl') ? (moving ? 0.24 : 0.48) : 0.55;
            const side = Math.random() < 0.5 ? -1 : 1, rx = Math.cos(by), rz = -Math.sin(by);
            const c = W.styleId === 'wg_ignaroth' ? [0xff6b1a, 0xffe078]
              : (W.styleId === 'wg_hywirl' ? [0x78f0ff, 0xffffff]
              : (W.styleId === 'wg_seraph' ? [0xf8f0dc, 0xe8d08e] : [0x2c3654, 0x8ea0c8]));
            _v.set(W.root.position.x + rx * side * (0.35 + Math.random() * 0.42) - fx * 0.25, W.root.position.y + 0.08 + Math.random() * 0.42, W.root.position.z + rz * side * (0.35 + Math.random() * 0.42) - fz * 0.25);
            this.vfxSparks(_v, 1, { cols: c, speed: [0.18, 0.55], life: [0.55, 0.9], grav: W.styleId === 'wg_ignaroth' ? -1.4 : 0.55, width: 0.036 });
          }
        }
      }

      // ---- crown / halo seated properly on head (NO spinning arcade float) ----
      if (A.crownKey && !A.crown && A.bones.Head) {
        A.crown = this.cosBuildCrown(A.crownKey);
      }
      if (A.crown && A.bones.Head) {
        const C = A.crown;
        const by = this.bodyYaw(A, ent), fx = Math.sin(by), fz = Math.cos(by);
        const hOff = HEAD_OFFSET[ent.classId] || HEAD_OFFSET.vanguard;
        A.bones.Head.getWorldPosition(_v);
        if (C.styleId === 'cr_sunburst' || C.styleId === 'cr_malakor') {
          C.root.position.set(_v.x - fx * 0.18, _v.y + hOff.up + (C.styleId === 'cr_malakor' ? 0.11 : 0.06), _v.z - fz * 0.18);
          C.root.rotation.set(-0.22, by, 0, 'YXZ');
          if (C.spin && vis) C.spin.rotation.z += dt * (C.styleId === 'cr_malakor' ? 0.28 : 0.22);
          if (C.spin2 && vis) C.spin2.rotation.z -= dt * 0.46;
        } else if (A.isAnimeHero && !C.custom && this.headTurn(A, _hq)) {
          const S = BROW_SEAT[ent.classId] || BROW_SEAT.vanguard;
          C.root.scale.set(S.w * 1.16, 0.95, S.d * 1.12);
          C.root.position.copy(_v).add(_u.set(0, S.up + SOVEREIGN_UP, S.fwd).applyQuaternion(_hq));
          C.root.quaternion.copy(_hq);
        } else if (C.custom && A.isAnimeHero && this.headTurn(A, _hq)) {
          const S = BROW_SEAT[ent.classId] || BROW_SEAT.vanguard;
          C.root.scale.set(S.w, (S.w + S.d) * 0.5, S.d);
          C.root.position.copy(_v).add(_u.set(0, S.up, S.fwd).applyQuaternion(_hq));
          C.root.quaternion.copy(_hq);
        } else {
          C.root.position.set(_v.x + fx * hOff.fwd, _v.y + hOff.up, _v.z + fz * hOff.fwd);
          C.root.rotation.set(0, by, 0);
        }
        C.root.visible = vis;
      }
    },

    // which way the head points and leans, measured from how it stands at rest
    headTurn(A, out) {
      const H = A.bones.Head;
      if (A._headRest === undefined || A._headRestOf !== H) {
        A._headRest = null; A._headRestOf = H;
        let top = H; while (top.parent && top.parent.isBone) top = top.parent;
        (top.parent || top).traverse((o) => {
          if (A._headRest || !o.isSkinnedMesh) return;
          const i = o.skeleton.bones.indexOf(H);
          if (i >= 0) { A._headRest = new THREE.Quaternion(); _hm.copy(o.skeleton.boneInverses[i]).decompose(_v2, A._headRest, _u); }
        });
      }
      if (!A._headRest) return false;
      H.getWorldQuaternion(_hq2); out.copy(_hq2).multiply(A._headRest);
      return true;
    },

    bodyYaw(A, ent) {
      const baseYaw = ent.yaw || 0;
      const B = A.bones || {};
      const cl = B.upperarm_l || B.clavicle_l, cr = B.upperarm_r || B.clavicle_r;
      if (!cl || !cr) return baseYaw;
      const L = cl.getWorldPosition(_v2), Rr = cr.getWorldPosition(_u);
      const rx = Rr.x - L.x, rz = Rr.z - L.z;
      if (rx * rx + rz * rz < 1e-4) return baseYaw;
      const rawYaw = Math.atan2(rz, -rx);
      let dYaw = rawYaw - baseYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      return baseYaw + Math.max(-0.24, Math.min(0.24, dYaw));
    },

    capeDepth(ent, A, mid, fwd, up) {
      let back = CAPE_BACK, waist = 0;
      const right = _r.clone();
      const pt = new THREE.Vector3(), rel = new THREE.Vector3();
      ent.meshRoot.traverse((o) => {
        if (!o.isSkinnedMesh || o.userData.flairFx || /^(Eyes|Eyebrows|Hair_)|Quiver|Arrow|Fletch/i.test(o.name)) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 2) {
          pt.fromBufferAttribute(pos, i); o.boneTransform(i, pt); pt.applyMatrix4(o.matrixWorld);
          rel.copy(pt).sub(mid);
          const h = rel.dot(up);
          if (h < -0.75 || h > 0.08 || Math.abs(rel.dot(right)) > 0.32) continue;
          const d = -rel.dot(fwd);
          if (d >= 0.6) continue;
          if (h > -0.28) { if (d > back) back = d; }
          else if (d > waist) waist = d;
        }
      });
      const top = Math.max(0.11, Math.min(0.24, back + 0.03));
      const need = waist + 0.04 - top;
      return { top, tilt: need > 0 ? Math.min(0.28, Math.atan2(need, 0.6)) : 0 };
    },

    armorTick(ent, F, dt, t) {
      if (!F.a) return;
      const A = this.armorScan(ent, F);
      this.cosTick(ent, A, F, dt, t);
      for (let i = 0; i < A.parts.length; i++) {
        const pt = A.parts[i], r = F.a[pt.sl] || 0, T = ARMOR_TUNE[r];
        if (!T || !T.pulse || gfx().em <= 0) continue;
        const k = (T.em + T.pulse * Math.sin(t * (r >= R_MYTH ? 4 : 2.4) + pt.sl)) * gfx().em;
        for (let j = 0; j < pt.mats.length; j++) if (pt.mats[j].emissive) pt.mats[j].emissiveIntensity = k;
      }
      A.emit -= dt;
      if (A.emit <= 0 && this.vfxSparks && gfx().spark > 0) {
        A.emit = 0.38 / gfx().spark;
        const hot = [];
        for (let s = 0; s < 5; s++) if ((F.a[s] || 0) >= R_LEG) hot.push(s);
        if (hot.length) {
          const s = hot[Math.floor(Math.random() * hot.length)];
          const names = SLOT_BONES[s], bone = A.bones[names[Math.floor(Math.random() * names.length)]];
          if (bone) {
            bone.getWorldPosition(_v);
            const col = RCOL[RID[F.a[s]]];
            this.vfxSparks(_v, 1, { cols: [col, 0xffffff], speed: [0.25, 0.95], life: [0.4, 0.7], grav: -2.0, width: 0.028 });
          }
        }
      }
      // Cape cloth physics (velocity billow + angular turn whip, squarely centered behind shoulders)
      if (A.cape && A.bones.spine_03) {
        const B = A.bones, ul = B.upperarm_l || B.clavicle_l, ur = B.upperarm_r || B.clavicle_r, nk = B.neck_01 || B.Head, pv = B.pelvis;
        if (ul && ur) {
          ul.getWorldPosition(_v); ur.getWorldPosition(_v2); _v.add(_v2).multiplyScalar(0.5);
          B.spine_03.getWorldPosition(_v2);
          _v.x = _v2.x; _v.z = _v2.z;
        } else B.spine_03.getWorldPosition(_v);
        if (nk && pv) { nk.getWorldPosition(_u); pv.getWorldPosition(_v2); _u.sub(_v2); if (_u.lengthSq() < 1e-4) _u.set(0, 1, 0); _u.normalize(); } else _u.set(0, 1, 0);
        const baseYaw = ent.yaw || 0;
        let capeYaw = baseYaw;
        if (ul && ur) {
          ur.getWorldPosition(_v2); ul.getWorldPosition(_f); _v2.sub(_f); _f.crossVectors(_u, _v2);
          _f.y = 0;
          if (_f.lengthSq() >= 1e-4) {
            const rawYaw = Math.atan2(_f.x, _f.z);
            let dYaw0 = rawYaw - baseYaw;
            while (dYaw0 > Math.PI) dYaw0 -= Math.PI * 2;
            while (dYaw0 < -Math.PI) dYaw0 += Math.PI * 2;
            capeYaw = baseYaw + Math.max(-0.24, Math.min(0.24, dYaw0)) * 0.25;
          }
        }
        _f.set(Math.sin(capeYaw), 0, Math.cos(capeYaw)).normalize();
        const yawNow = Math.atan2(_f.x, _f.z);
        if (A._prevYaw === undefined) A._prevYaw = yawNow;
        let dYaw = yawNow - A._prevYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        A._prevYaw = yawNow;
        const rawTurn = Math.max(-2.5, Math.min(2.5, dYaw / Math.max(dt, 0.008)));
        A._turn = (A._turn || 0) + (rawTurn - (A._turn || 0)) * Math.min(1, dt * 8);

        _r.crossVectors(_u, _f).normalize();
        _f2.crossVectors(_r, _u).normalize();
        _m4.makeBasis(_r, _u, _f2);
        A.cape.quaternion.setFromRotationMatrix(_m4);
        if (A.isAnimeHero) {
          // Layer cape snugly against upper back armor (0.105m) at shoulder-blade height (-0.04m)
          // so voluminous long anime hair (0.25-0.33m) flows cleanly OVER the cape, then drape smoothly
          // behind skirt/legs below the hair tips (d > 0.26).
          const topPull = A.wings ? 0.08 : 0.105;
          A.cape.position.copy(_v).addScaledVector(_f2, -topPull).addScaledVector(_u, -0.04);
        } else {
          if (A.capeFit === undefined) A.capeFit = this.capeDepth(ent, A, _v, _f2, _u);
          const topPull = A.wings ? Math.max(0.06, A.capeFit.top - 0.02) : A.capeFit.top;
          A.cape.position.copy(_v).addScaledVector(_f2, -topPull).addScaledVector(_u, 0.03);
          if (A.capeFit.tilt) A.cape.rotateX(A.capeFit.tilt);
        }
        A.cape.visible = !!(ent.meshRoot && ent.meshRoot.visible) && !ent.dead && !(ent.glbNode && ent.glbNode.visible === false);

        const moving = !!(ent.isMovingNow || ent.isMoving || (ent === this.player && this.keys && (this.keys.w || this.keys.a || this.keys.s || this.keys.d)));
        // In the saddle the cloth lies over the mount's back. Everywhere it rises and falls on a soft
        // spring: it lags the hero, swings a little past, then settles.
        const lift = ent._mount ? (moving ? 0.86 : 0.6) : moving ? 0.62 : (A.isAnimeHero ? 0.13 : 0.16);
        for (let left = Math.min(dt, 0.1); left > 1e-4;) {
          const h = Math.min(left, 0.02); left -= h;
          A._liftV = ((A._liftV || 0) + (lift - (A._lift || 0)) * 34 * h) / (1 + 6.4 * h);
          A._lift = Math.max(0.04, (A._lift || 0) + A._liftV * h);
        }
        const pos = A.cape.geometry.attributes.position, base = A.cape.userData.base, dr = CAPE_DRAPE[ent.classId] || DRAPE;
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3], by = base[i * 3 + 1], d = -by / 0.96;
          const wave = Math.sin(t * (moving ? 9.5 : 2.8) + d * 4.5 + bx * 3.8) * (moving ? 0.06 : 0.028) * d;
          const edgeCurl = Math.cos(t * 4.0 + d * 3.0) * 0.02 * Math.abs(bx) * d;
          let zDrape = 0;
          if (A.isAnimeHero) {
            const s = Math.max(0, Math.min(1, (d - dr[0]) / dr[1]));
            zDrape = (s * s * (3 - 2 * s)) * dr[2];
          }
          pos.setX(i, bx + (-A._turn * 0.07 * d * d));
          pos.setZ(i, -(zDrape + A._lift * d * d * 0.88) + wave + edgeCurl);
          pos.setY(i, by * (1 - A._lift * 0.22 * d));
        }
        pos.needsUpdate = true;
        A.cape.geometry.computeVertexNormals();
      }
    },

    updateWeaponTrails() {
      if (orig.updateWeaponTrails) orig.updateWeaponTrails.apply(this, arguments);
      if (!this._trails) return;
      for (let i = 0; i < this._trails.length; i++) {
        const tr = this._trails[i], ent = tr.owner;
        if (!ent || (ent._elemCast && ent._elemCast.el)) continue;
        const F = this.flairOf(ent);
        if (!F) continue;
        const tCfg = temperTierFor(F.t || 0);
        if (tCfg.tier >= 1 && FXL !== 'off') {
          _c.setHex(tCfg.colA);
          tr.uniforms.uColor.value.lerp(_c, 0.55 + tCfg.tier * 0.1);
          if (tr.uniforms.uAlpha) tr.uniforms.uAlpha.value = Math.max(tr.uniforms.uAlpha.value || 1, 1.15 + tCfg.tier * 0.14);
          continue;
        }
        if (F.w < R_EPIC) continue;
        _c.setHex(RCOL[RID[F.w]]);
        tr.uniforms.uColor.value.lerp(_c, F.w >= R_LEG ? 0.65 : 0.45);
        if (tr.uniforms.uAlpha) tr.uniforms.uAlpha.value = Math.max(tr.uniforms.uAlpha.value || 1, F.w >= R_MYTH ? 1.55 : (F.w >= R_LEG ? 1.35 : 1.15));
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this.isInWorld || !this.player) return;
      const t = performance.now() / 1000;
      try {
        this.flairTick(this.player, dt, t);
        if (this.remotePeers) {
          const p0 = this.player.pos;
          this.remotePeers.forEach((pe) => { if (pe && pe.pos && pe.pos.distanceToSquared(p0) < 1600) this.flairTick(pe, dt, t); });
        }
      } catch (e) { if (!this._flairErr) { this._flairErr = 1; console.warn('[flair]', e); } }
    },

    setGearFx(v) {
      if (!GFX_LV[v]) return;
      FXL = v;
      try { localStorage.setItem('cr_gearfx', v); } catch (e) { /* session only */ }
      this.renderComfort && document.getElementById('comfort-modal') && this.renderComfort();
    },

    renderComfort() {
      const r = orig.renderComfort ? orig.renderComfort.apply(this, arguments) : undefined;
      for (const body of document.querySelectorAll('.cf-body')) if (!body.querySelector('[data-gfx]')) {
        const row = document.createElement('div'); row.className = 'cf-row';
        row.innerHTML = '<div>Gear effects<small>How strongly rare gear glows and sparkles on heroes</small></div><div class="cf-seg">' +
          [['full', 'Full'], ['subtle', 'Subtle'], ['off', 'Off']].map(([v, l]) => `<button data-gfx="${v}" class="${FXL === v ? 'on' : ''}">${l}</button>`).join('') + '</div>';
        row.addEventListener('click', (e) => { const b = e.target.closest('[data-gfx]'); if (!b) return; e.stopPropagation(); this.setGearFx(b.dataset.gfx); });
        body.appendChild(row);
      }
      return r;
    },

    equipItem(uidStr) {
      const st = this.mmoState;
      const it = st && st.bag.find(i => i.uid === uidStr);
      const r = orig.equipItem.apply(this, arguments);
      if (it && st.equip[it.slot] === it && RIDX[it.rarity] >= R_LEG) {
        const p = this.player, myth = it.rarity === 'mythic';
        const col = RCOL[it.rarity];
        if (this.vfxPillar) this.vfxPillar(_v.set(p.pos.x, 0, p.pos.z), 12, 1.3, col, 0xffffff, 0);
        if (this.vfxShock) this.vfxShock(_v.set(p.pos.x, 0, p.pos.z), 4, 2, col, 0xffffff, { r0: 0.5, dur: 0.5 });
        if (this.vfxSparks) this.vfxSparks(_v.set(p.pos.x, 1.2, p.pos.z), 30, { cols: [col, 0xffffff], speed: [3, 8], life: [0.4, 0.8], grav: 5, width: 0.05, upBias: 0.7 });
        const pw = it.power && window.CR_LEGEND && window.CR_LEGEND.POWERS[it.power];
        this.spawnFloatingText(p.pos.clone().add(_v.set(0, 2.8, 0)), `${it.rarity === 'chrono' ? 'CHRONO' : myth ? 'MYTHIC' : 'LEGENDARY'} EQUIPPED${pw ? ' — ' + pw.name : ''}`, it.rarity === 'chrono' ? '#7ff8ee' : myth ? '#ff6a8a' : '#ffb35c', 17);
        if (this.audio && this.audio.playLootChime) this.audio.playLootChime();
        if (this.player._flair) this.player._flair.key = '';
      }
      return r;
    },

    renderInventoryModal() {
      const r = orig.renderInventoryModal.apply(this, arguments);
      const st = this.mmoState; if (!st) return r;
      const byUid = {};
      st.bag.forEach(i => { byUid[i.uid] = i; });
      Object.values(st.equip || {}).forEach(i => { if (i) byUid[i.uid] = i; });
      document.querySelectorAll('#inventory-modal [onmouseenter*="showItemTip"]').forEach((el) => {
        const m = /showItemTip\('([^']+)'/.exec(el.getAttribute('onmouseenter') || '');
        const it = m && byUid[m[1]];
        el.classList.remove('fl-epic', 'fl-legendary', 'fl-mythic', 'fl-chrono');
        if (it && RIDX[it.rarity] >= R_EPIC) el.classList.add('fl-' + it.rarity);
      });
      return r;
    },

    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments);
      try {
        const F = this.flairOf(this.player);
        if (p && F) p.fl = { w: F.w, o: F.o, pw: F.pw.slice(0, 6), m: F.myth ? 1 : 0, a: F.a, t: F.t || 0 };
      } catch (e) { /* cosmetic only */ }
      return p;
    },

    handleRemotePlayerState(p, fromPresence) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      if (p && p.fl && p.id && this.remotePeers) {
        const peer = this.remotePeers.get(p.id);
        if (peer) peer._flairNet = p.fl;
      }
      return r;
    }
  });
})();
