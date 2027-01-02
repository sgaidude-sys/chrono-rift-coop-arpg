// =============================================================================
// CHRONO-RIFT STYLIZED FOLIAGE (Three.js r128, zero external assets)
// 1. Wind grass: one instanced draw of tapered tufts (up to 40k on desktop)
//    wrapped around the camera in the vertex shader with desktop patch culling, one draw
//    call, no shadow casting. Grows only on flat grassy terrain, sways in gusts,
//    shrinks away 55-70 m from the camera and matches the ground colour at its base.
// 2. Procedural broadleaf trees: seeded, twisted tapered trunks + clustered,
//    noise-displaced icosahedron canopies with "blob" normals, rendered with a
//    cel-shaded MeshToonMaterial (warm sunlit tops, teal undersides, rim, wind).
// 3. Glowing wildflower petals (brighter at night).
// Placement/collision of trees, flower clusters and rocks lives in world_core.js
// (uses the shared getTerrainHeight for slopes); this file only builds visuals.
// =============================================================================
(function () {
  'use strict';
  const PAINT = !!(window.CR_PAINT && CR_PAINT.on);          // the painted world (mmo_paint.js)
  const CW = window.ChronoWorld;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const params = new URLSearchParams(location.search);
  const FX_LOW = params.get('fx') === 'low';
  // overhaul phase 1 (desktop): natural meadow greens and fewer wildflowers, to sit with the photo-real trees
  const REALG = !isTouch && !FX_LOW && params.get('real') !== '0';
  const PB = !isTouch && !FX_LOW && params.get('pbr') !== '0';   // physically based look (mmo_pbr.js loads later)
  const WEAK = isTouch && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
  const VORTEX = window.CR_ENV_VORTEX = window.CR_ENV_VORTEX || {
    uVortexPos: { value: new THREE.Vector4(0, 0, 0, 1) },
    uVortexCfg: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSlashLine: { value: new THREE.Vector4(0, 0, 0, 1) },
    uSlashCfg: { value: new THREE.Vector4(0, 0, 0, 0) }
  };
  VORTEX.uSlashLine = VORTEX.uSlashLine || { value: new THREE.Vector4(0, 0, 0, 1) };
  VORTEX.uSlashCfg = VORTEX.uSlashCfg || { value: new THREE.Vector4(0, 0, 0, 0) };

  // ---------------------------------------------------------------------------
  // Procedural tree generator
  // ---------------------------------------------------------------------------
  function hash3(x, y, z) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // Tapered tube along a CatmullRom spline; rFn(t, angle) gives the radius.
  function addTube(out, curve, tubular, radial, rFn, colFn) {
    const tube = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
    const tp = tube.attributes.position, tn = tube.attributes.normal, idx = tube.index.array;
    const center = new THREE.Vector3(), v = new THREE.Vector3(), nv = new THREE.Vector3();
    const verts = [];
    for (let k = 0; k < tp.count; k++) {
      const i = Math.floor(k / (radial + 1)), j = k % (radial + 1);
      const t = i / tubular, ang = (j / radial) * Math.PI * 2;
      curve.getPointAt(t, center);
      v.fromBufferAttribute(tp, k).sub(center).multiplyScalar(rFn(t, ang)).add(center);
      nv.fromBufferAttribute(tn, k);
      verts.push({ p: v.clone(), n: nv.clone(), c: colFn(t), t });
    }
    for (let q = 0; q < idx.length; q++) {
      const V = verts[idx[q]];
      out.push(V.p, V.n, V.c, 0, V.t, -1, -1);
    }
    tube.dispose();
  }

  function buildTreeGeometry(seed) {
    const rng = CW.mulberry32(seed >>> 0);
    const P = [], N = [], C = [], F = [], H = [], UV = [];
    const out = { push(p, n, c, f, h, u, w) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(c[0], c[1], c[2]); F.push(f); H.push(h); UV.push(u, w); } };
    // ---- trunk: tapered spline tube with flared roots + bark grooves ----
    const H0 = 2.5 + rng() * 1.0;
    const lx = (rng() - 0.5) * 0.7, lz = (rng() - 0.5) * 0.7;
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      pts.push(new THREE.Vector3(lx * t * t + Math.sin(t * 3.1 + seed) * 0.12 * t, t * H0, lz * t * t + Math.cos(t * 2.7 + seed) * 0.12 * t));
    }
    const trunk = new THREE.CatmullRomCurve3(pts);
    const ph = rng() * 6.28;
    addTube(out, trunk, 12, 10, (t, a) => {
      let r = 0.3 * (1 - 0.52 * t);
      if (t < 0.2) r *= 1 + 0.95 * Math.pow(1 - t / 0.2, 2) * (0.62 + 0.38 * Math.cos(a * 5 + ph));   // roots
      return r * (1 + 0.075 * Math.sin(a * 9 + t * 5.5 + ph));                                         // bark grooves
    }, (t) => { const s = 0.72 + 0.28 * t; return [0.40 * s, 0.27 * s, 0.17 * s]; });
    // ---- branches + leaf clusters ----
    const top = trunk.getPointAt(1);
    const CC = top.clone().add(new THREE.Vector3(0, 0.7, 0));      // canopy centre
    const clusters = [{ c: top.clone().add(new THREE.Vector3(0, 0.9, 0)), r: 1.25 + rng() * 0.25 }];
    const nb = 4 + Math.floor(rng() * 2);
    for (let b = 0; b < nb; b++) {
      const tb = 0.52 + (b / nb) * 0.4 + rng() * 0.05;
      const S = trunk.getPointAt(tb);
      const a = (b / nb) * Math.PI * 2 + rng() * 0.9;
      const dir = new THREE.Vector3(Math.cos(a), 0.55 + rng() * 0.45, Math.sin(a)).normalize();
      const len = 1.0 + rng() * 0.8;
      const E = S.clone().addScaledVector(dir, len);
      const M = S.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, 0.22, 0));
      const br = new THREE.CatmullRomCurve3([S, M, E]);
      addTube(out, br, 5, 6, (t) => 0.12 * (1 - 0.68 * t), () => [0.38, 0.26, 0.16]);
      clusters.push({ c: E.clone().add(new THREE.Vector3(0, 0.25, 0)), r: 0.85 + rng() * 0.35 });
    }
    // ---- canopy: small solid core + layered outward leaf cards per cluster ----
    const canopyStart = P.length / 3;
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tA = new THREE.Vector3(), tB = new THREE.Vector3();
    const outward = (p) => tmp.copy(p).sub(CC).normalize();
    const nrmFor = (p, n) => outward(p).multiplyScalar(0.75).addScaledVector(n, 0.25).normalize().clone();
    clusters.forEach((cl) => {
      // core (keeps the crown from looking hollow); flagged uv = -1 -> never cut out
      const core = new THREE.IcosahedronGeometry(cl.r * 0.6, 0);
      const cp = core.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(cp, i).add(cl.c);
        const v = 0.86 + hash3(p.x, p.y, p.z) * 0.1;
        out.push(p, nrmFor(p, outward(p).clone()), [v, v, v], 1, p.y, -1, -1);
      }
      core.dispose();
      // leaf cards
      const M = 13 + Math.floor(rng() * 4);
      for (let k = 0; k < M; k++) {
        const d = new THREE.Vector3(rng() * 2 - 1, rng() * 1.6 - 0.45, rng() * 2 - 1).normalize();
        const cpos = cl.c.clone().addScaledVector(d, cl.r * (0.5 + rng() * 0.45));
        const n = d.clone().lerp(outward(cpos), 0.5).normalize();
        tA.crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
        tB.crossVectors(n, tA).normalize();
        const rot = rng() * 6.28, cr = Math.cos(rot), sr = Math.sin(rot);
        const T1 = tA.clone().multiplyScalar(cr).addScaledVector(tB, sr);
        const T2 = tB.clone().multiplyScalar(cr).addScaledVector(tA, -sr);
        const sz = (0.95 + rng() * 0.6) * 0.5;
        const corner = (u, w) => cpos.clone().addScaledVector(T1, (u - 0.5) * 2 * sz).addScaledVector(T2, (w - 0.5) * 2 * sz);
        const q = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        const v = 0.9 + rng() * 0.16;
        q.forEach(([u, w]) => { const p = corner(u, w); out.push(p, nrmFor(p, n), [v, v, v], 1, p.y, u, w); });
      }
    });
    // normalise canopy heights 0..1 for the vertical gradient
    let hMin = Infinity, hMax = -Infinity;
    for (let i = canopyStart; i < H.length; i++) { hMin = Math.min(hMin, H[i]); hMax = Math.max(hMax, H[i]); }
    for (let i = canopyStart; i < H.length; i++) H[i] = (H[i] - hMin) / Math.max(0.01, hMax - hMin);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aFoliage', new THREE.Float32BufferAttribute(F, 1));
    g.setAttribute('aCanopyH', new THREE.Float32BufferAttribute(H, 1));
    g.setAttribute('aLeafUv', new THREE.Float32BufferAttribute(UV, 2));
    g.computeBoundingSphere();
    return g;
  }

  function bandMap(a, b, c) {
    const t = new THREE.DataTexture(new Uint8Array([a, a, a, 255, b, b, b, 255, c, c, c, 255]), 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  // Soft "hand-painted" cel ramp: 3 tones with feathered transitions (linear-filtered)
  function softRamp() {
    const N = 32, data = new Uint8Array(N * 4);
    const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      const v = Math.round(84 + 46 * ss(0.30, 0.46, x) + 42 * ss(0.58, 0.74, x));
      data.set([v, v, v, 255], i * 4);
    }
    const t = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  // Procedural leaf-cluster silhouette (7 pointed leaves around a centre) for alpha cut-out
  const LEAF_GLSL = `
    float leafMask(vec2 uv) {
      if (uv.x < -0.5) return 1.0;
      if (uv.x > 1.5) {
        // conifer needle spray: tapering fan with serrated edges + a few gaps
        vec2 q = vec2(uv.x - 2.0, uv.y);
        float hw = 0.5 * (1.0 - q.x * 0.82);
        float teeth = 0.07 * abs(sin(q.x * 46.0 + q.y * 9.0));
        float inside = step(abs(q.y - 0.5), hw - teeth);
        float gap = step(0.12, fract(q.x * 7.0 + abs(q.y - 0.5) * 3.0));
        return inside * mix(1.0, gap, 0.35);
      }
      vec2 p = uv - 0.5;
      float m = smoothstep(0.22, 0.19, length(p));
      for (int k = 0; k < 7; k++) {
        float a = float(k) * 0.8976 + 0.35;
        vec2 d = vec2(cos(a), sin(a));
        vec2 q = p - d * 0.23;
        float al = dot(q, d), ac = dot(q, vec2(-d.y, d.x));
        float len = 0.25;
        float wid = 0.15 * (1.0 - clamp(abs(al) / len, 0.0, 1.0) * 0.6) + 0.004;   // broad, soft-tipped leaves
        float e = (al * al) / (len * len) + (ac * ac) / (wid * wid);
        m = max(m, 1.0 - step(1.0, e));
      }
      return m;
    }`;
  const TREE_WIND = `
          #ifdef USE_INSTANCING
            vec3 treeRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          #else
            vec3 treeRoot = vec3(0.0);
          #endif
          float tPhase = treeRoot.x * 0.21 + treeRoot.z * 0.17;
          float gust = 0.55 + 0.45 * sin(uTime * 0.7 + dot(treeRoot.xz, uWindDir) * 0.02);
          float sway = sin(uTime * 1.5 + tPhase) * 0.05 * gust * max(0.0, position.y - 0.6);
          float rustle = sin(uTime * 4.2 + position.x * 2.3 + position.z * 1.9 + tPhase) * 0.06 * aFoliage;
          transformed.x += uWindDir.x * sway + rustle;
          transformed.z += uWindDir.y * sway + rustle * 0.7;
          transformed.y += rustle * 0.4;`;

  // Foliage: soft cel ramp + vertical canopy gradient + rim + wind; leaf cards cut out at 0.5
  function makeFoliageMaterial(FU, opts) {
    opts = opts || {};
    const mat = PB ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide })
      : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: softRamp(), alphaTest: 0.5, side: THREE.DoubleSide });
    const uBark = { value: new THREE.Color(opts.bark !== undefined ? opts.bark : 0x664430) };
    const uLeafCol = { value: new THREE.Vector3(opts.leafDark ? 0.82 : 1.0, opts.leafDark ? 0.86 : 1.0, opts.leafDark ? 0.9 : 1.0) };
    if (opts.snow) mat.defines = Object.assign({}, mat.defines, { SNOWY: 1 });
    mat.customProgramCacheKey = () => 'cr-foliage-v2' + (PB ? 'p' : '') + (opts.snow ? '-snow' : '');
    mat.onBeforeCompile = (shader) => {
      if (window.injectTerrain) window.injectTerrain(shader, mat);
      Object.assign(shader.uniforms, FU);
      shader.uniforms.uBark = uBark;
      shader.uniforms.uLeafCol = uLeafCol;
      if (PAINT) shader.uniforms.uLeafHour = CR_PAINT.leaf;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aFoliage;
          attribute float aCanopyH;
          attribute vec2 aLeafUv;
          varying float vCanopyH;
          varying vec2 vLeafUv;
          uniform float uTime;
          uniform vec2 uWindDir;${PB ? ' varying vec2 vBarkP;' : ''}
          varying float vFoliage;
          varying vec3 vFolN;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          #ifdef USE_INSTANCING
            vFolN = normalize((modelMatrix * instanceMatrix * vec4(objectNormal, 0.0)).xyz);
          #else
            vFolN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFoliage = aFoliage;
          vCanopyH = aCanopyH;
          vLeafUv = aLeafUv;${PB ? ' vBarkP = vec2(atan(normal.z, normal.x) * 0.5, position.y);' : ''}` + TREE_WIND);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${PB ? '\n          varying vec2 vBarkP;' : ''}
          uniform vec3 uRimColor;
          uniform float uFolAlbedo;
          uniform vec3 uBark;
          uniform vec3 uLeafCol;${PAINT ? ' uniform vec3 uLeafHour;' : ''}
          varying float vFoliage;
          varying float vCanopyH;
          varying vec2 vLeafUv;
          varying vec3 vFolN;` + LEAF_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // crisp leaf silhouettes (alphaTest 0.5) on the cards; trunks/cores stay solid
          diffuseColor.a = mix(1.0, leafMask(vLeafUv), step(0.5, vFoliage));
          // vertical canopy gradient: deep teal (bottom) -> rich emerald -> sunlit yellow-green (top)
          float h = vCanopyH;
          vec3 deepTeal = vec3(0.10, 0.40, 0.42);
          vec3 emerald  = vec3(0.20, 0.66, 0.40);
          vec3 sunlit   = vec3(0.66, 0.90, 0.34);
          vec3 grad = mix(deepTeal, emerald, smoothstep(0.0, 0.5, h));
          grad = mix(grad, sunlit, smoothstep(0.55, 1.0, h) * 0.85);
          float upF = smoothstep(-0.5, 0.9, vFolN.y);
          grad *= mix(0.88, 1.04, upF);
          float brush = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          vec3 tintN = diffuseColor.rgb / max(1e-3, brush);
          vec3 leaf = grad * mix(vec3(1.0), tintN * 1.18, 0.5) * (0.92 + 0.12 * fract(brush * 13.0)) * uLeafCol;
          #ifdef SNOWY
            // snow settles on the upper, inner part of every needle tier (+ the solid cores' tops)
            float uN = fract(vLeafUv.x);
            float onCard = step(1.5, vLeafUv.x);
            float snowK = onCard * (1.0 - smoothstep(0.18, 0.55, uN)) * (0.6 + 0.4 * h)
                        + (1.0 - onCard) * smoothstep(0.55, 0.85, vFolN.y);
            leaf = mix(vec3(dot(leaf, vec3(0.3, 0.59, 0.11))), leaf, 0.42) * vec3(0.34, 0.42, 0.42);      // old spruce, nearly black under its load
            leaf = mix(leaf, vec3(0.84, 0.90, 0.98), clamp(snowK * 1.15, 0.0, 1.0) * 0.9);
          #endif
          // bark: per-material colour, darker at the roots (vCanopyH carries the tube parameter)
          vec3 bark = uBark * (0.62 + 0.38 * vCanopyH);
          diffuseColor.rgb = mix(bark, leaf, vFoliage) * uFolAlbedo;${PB ? `
          // settled leaf colours, a dark heart, and furrows in the bark
          leaf = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.68) * vec3(1.0, 0.92, 0.80) * ${PAINT ? 'mix(0.92, 1.16, smoothstep(0.0, 0.8, h)); leaf = mix(vec3(dot(leaf, vec3(0.3, 0.59, 0.11))), leaf, 1.34)' : 'mix(0.62, 1.08, smoothstep(0.0, 0.7, h))'};
          float furrow = 0.5 + 0.5 * sin(vBarkP.x * 38.0 + 3.0 * sin(vBarkP.y * 2.3) + 2.0 * sin(vBarkP.y * 7.1 + vBarkP.x * 9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.55, 1.18, furrow), leaf, vFoliage);` : ''}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          // leaves use the transferred outward normal on BOTH sides (no dark backfaces)
          if (vFoliage > 0.5) normal = normalize(vNormal);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${PB ? `
          #if NUM_DIR_LIGHTS > 0
          {
            vec3 sunV = directionalLights[0].direction;
            float nl = dot(normal, sunV), through = pow(clamp(dot(-geometry.viewDir, sunV), 0.0, 1.0), 4.0);
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vFoliage
              * (${PAINT ? '0.60' : '0.28'} * (clamp((nl + 0.7) / 1.7, 0.0, 1.0) - max(nl, 0.0)) + vec3(0.62, 0.56, 0.22) * through);${PAINT ? '\n            reflectedLight.indirectDiffuse *= mix(vec3(1.35), vec3(1.62, 1.80, 1.72) * uLeafHour, vFoliage); reflectedLight.directDiffuse *= mix(vec3(1.0), uLeafHour, vFoliage);' : ''}
          }
          #endif` : ''}`)
        .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
          float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
          outgoingLight += uRimColor * rimF * ${PB ? '0.05' : '0.28'} * vFoliage;
          gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
    };
    return mat;
  }

  // Shadow-map pass with the same leaf cut-out + wind, so shadows are crisp leaf shapes
  function makeFoliageDepthMaterial(FU) {
    const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.customProgramCacheKey = () => 'cr-foliage-depth-v2';
    mat.onBeforeCompile = (shader) => {
      if (window.injectTerrain) window.injectTerrain(shader, mat);
      Object.assign(shader.uniforms, FU);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aFoliage;
          attribute vec2 aLeafUv;
          varying vec2 vLeafUv;
          varying float vFoliage;
          uniform float uTime;
          uniform vec2 uWindDir;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFoliage = aFoliage;
          vLeafUv = aLeafUv;` + TREE_WIND);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vLeafUv;
          varying float vFoliage;` + LEAF_GLSL)
        .replace('#include <alphatest_fragment>', `diffuseColor.a = mix(1.0, leafMask(vLeafUv), step(0.5, vFoliage));
          #include <alphatest_fragment>`);
    };
    return mat;
  }

  // ---------------------------------------------------------------------------
  // Wind grass
  // ---------------------------------------------------------------------------
  // Desktop: 6 arching leaves, 4 short shoots and a pair of crossed seed vanes.
  function buildTuftGeometry() {
    const rng = CW.mulberry32(77031);
    const pos = [], hgt = [], part = [];
    const idx = [];
    const BLADES = REALG ? 10 : 6;   // desktop overhaul: more, thinner, more varied blades read as real turf up close
    let tip0 = null;
    for (let b = 0; b < BLADES; b++) {
      const a = (b / BLADES) * Math.PI * 2 + (rng() - 0.5) * 0.7;
      const r0 = b === 0 ? 0.02 : (REALG ? 0.04 + rng() * 0.14 : 0.05 + rng() * 0.08);
      const ox = Math.cos(a) * r0, oz = Math.sin(a) * r0;
      const lx = Math.cos(a), lz = Math.sin(a);
      const px = Math.cos(a + 1.57 + (rng() - 0.5) * 0.6), pz = Math.sin(a + 1.57 + (rng() - 0.5) * 0.6);
      const short = REALG && b % 2 === 1 && b !== 9;
      const h = b === 0 ? 1.09 : (REALG ? (short ? 0.30 : 0.58) + rng() * 0.38 : 0.64 + rng() * 0.40);
      const w = REALG ? (short ? 0.038 : 0.020) + rng() * 0.016 : 0.068 + rng() * 0.036;
      const curve = REALG ? 0.2 + rng() * 0.4 : 0.18 + rng() * 0.24;
      const base = pos.length / 3;
      // Keep all ten silhouettes. Reserve a second bend for the two tallest
      // ribbons; a single triangle is enough for a short shoot in the thatch.
      const rows = short ? [[0,1.18]] : REALG && b!==0 && b!==9
        ? [[0,1],[.52,.69]] : [[0,1],[.34,.82],[.68,.52]];
      rows.forEach(([t, ws]) => {
        const cx = ox + lx * curve * t * t * h, cz = oz + lz * curve * t * t * h;
        // Turn the ribbon toward the tip to break up parallel silhouettes.
        const twist = REALG ? (b % 3 - 1) * t * 0.66 : 0;
        const dx = (px - pz * twist) * w * ws, dz = (pz + px * twist) * w * ws;
        pos.push(cx - dx, t * h, cz - dz, cx + dx, t * h, cz + dz);
        hgt.push(t, t); part.push(0, 0);
      });
      const tx = ox + lx * curve * h, tz = oz + lz * curve * h;
      pos.push(tx, h, tz); hgt.push(1); part.push(0);
      if (b === 0) tip0 = [tx, h, tz];
      for (let j=0;j<rows.length-1;j++) {
        const v=base+j*2;
        idx.push(v,v+1,v+2, v+1,v+3,v+2);
      }
      const end=base+2*rows.length;
      idx.push(end-2,end-1,end);
    }
    // wildflower head: two crossed petal quads on the tallest blade's tip
    const fs = 0.115;
    [[1, 0], [0, 1]].forEach(([ax, az]) => {
      const base = pos.length / 3;
      if (REALG) {
        // one open five-petal bloom facing up and out (the heart carries aPart 2 for its yellow centre)
        if (ax) return;
        const [x, y, z] = tip0, R = 0.082;
        const at = (r, a, lift) => {          // disc tilted ~34 degrees off level
          const u = Math.cos(a) * r, v = Math.sin(a) * r;
          pos.push(x + u * 0.83 + lift * 0.5, y + 0.012 - u * 0.56 + lift, z + v);
          hgt.push(1); part.push(1);
        };
        at(0, 0, 0); part[part.length - 1] = 2;
        for (let k = 0; k < 5; k++) {
          const a = k * 1.2566 + 0.3, v = base + 1 + k * 3;
          at(R * 0.62, a - 0.5, 0.012); at(R, a, 0.02); at(R * 0.62, a + 0.5, 0.012);
          idx.push(base, v, v + 1, base, v + 1, v + 2);
        }
        return;
      } else pos.push(tip0[0] - ax * fs, tip0[1] - fs * 0.4, tip0[2] - az * fs, tip0[0] + ax * fs, tip0[1] - fs * 0.4, tip0[2] + az * fs,
               tip0[0] + ax * fs, tip0[1] + fs * 1.2, tip0[2] + az * fs, tip0[0] - ax * fs, tip0[1] + fs * 1.2, tip0[2] - az * fs);
      for (let k = 0; k < 4; k++) { hgt.push(1); part.push(1); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(hgt, 1));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    g.setIndex(idx);
    return g;
  }

  const GRASS_VERT = `
    attribute float aH;
    attribute float aPart;
    attribute vec3 aOffset;           // xz = position inside the tile, y = random
    uniform vec2 uCenter;
    uniform float uTile;
    uniform float uTime;
    uniform vec2 uWindDir;
    uniform vec2 uFade;
    uniform vec3 uCamPos;
    uniform vec3 uPlayerPos;
    uniform sampler2D uCtrlA;
    uniform sampler2D uCtrlB;
    uniform float uWorldHalf;
    uniform vec4 uHamlets[8];
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uAmbCol;
    uniform float uAlbedoScale;
    uniform float uWaterLevel;
    uniform vec4 uVortexPos;
    uniform vec4 uVortexCfg;
    uniform vec4 uSlashLine;
    uniform vec4 uSlashCfg;
    uniform vec2 uField;
    uniform vec4 uBiomeCfg;           // x=altDensity, y=heightScale, z=emissiveTips, w=swayScale
    uniform vec3 uBiomeBase;
    uniform vec3 uBiomeTip;
    uniform vec3 uBiomeBloom;
    uniform float uTrailBow; uniform vec4 uTrailA, uTrailB;    // living roots: start + direction; length, bend, frequency, phase
    uniform vec4 uClearSite;          // nearest boss arena or roadside shrine (x, z, rIn, rOut)
    varying vec3 vSunPart;
    varying vec3 vAmbPart;
    #include <fog_pars_vertex>
    #include <shadowmap_pars_vertex>
    __TERRAIN__
    float gh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float gn(vec2 p) {
      vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), u.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    void collapse() {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vSunPart = vec3(0.0); vAmbPart = vec3(0.0);
    }
    void main() {
      // deterministic world-space grid: wrap this clump into the tile copy nearest the hero
      vec2 w = aOffset.xz + floor((uCenter - aOffset.xz) / uTile + 0.5) * uTile;
      // Outside the fade radius even a fully covered tuft has zero scale.
      float dist = length(w - uCenter);
      if (dist >= uFade.y) {
        collapse();
        #ifdef USE_FOG
          fogDepth = 0.0;
        #endif
        return;
      }
      float rnd = gh(w * 1.37);
      float rnd2 = gh(w.yx * 2.11 + 4.0);
      vec4 ts = terrSample(w);
      float th = uTerrOn > 0.5 ? ts.r : 0.0;
      vec3 tn = normalize(vec3(ts.g, 1.0, ts.b));
      vec4 cRoot = projectionMatrix * viewMatrix * vec4(w.x, th + 0.4, w.y, 1.0);
      if (cRoot.w < 0.05 || abs(cRoot.x) > cRoot.w * 1.2 || cRoot.y < -cRoot.w * 1.35 || cRoot.y > cRoot.w * 1.2) {
        collapse();
        #ifdef USE_FOG
          fogDepth = 0.0;
        #endif
        return;
      }
      vec2 cUv = w / (2.0 * uWorldHalf) + 0.5;
      vec4 ca = texture2D(uCtrlA, cUv);
      vec4 cb = texture2D(uCtrlB, cUv);
      float grassW = cb.r / (cb.r + cb.g + cb.b + cb.a + 0.0001);
      float grassMask = smoothstep(0.45, 0.75, grassW);
      float altBiome = (1.0 - grassMask) * step(0.01, uBiomeCfg.x);
      float altMask = 0.0;
      if (altBiome > 0.0) {
        float altClump = gn(w * 0.082 + 1.7) * 0.62 + gn(w * 0.23 - 3.3) * 0.38;
        altMask = altBiome * smoothstep(0.88 - uBiomeCfg.x * 0.68, 0.96 - uBiomeCfg.x * 0.36, altClump) * step(0.95 - uBiomeCfg.x * 1.35, rnd);
      }
      float mask = max(grassMask, altMask) * (1.0 - smoothstep(0.20, 0.44, ca.a));
      mask *= smoothstep(mix(0.84, 0.74, altBiome), mix(0.92, 0.84, altBiome), tn.y) * (1.0 - smoothstep(14.0, 18.0, th)); // slope + peaks
      mask *= smoothstep(uWaterLevel + 0.3, uWaterLevel + 0.9, th);                       // lakes / beaches
      float dPlaza = length(w - vec2(0.0, 12.5));
      float coreClear = smoothstep(20.5, 24.0, dPlaza);
      float northClear = 1.0 - smoothstep(13.5, 17.0, abs(w.x)) * smoothstep(-7.0, -2.5, w.y) * smoothstep(14.5, 8.0, w.y);
      float southClear = 1.0 - smoothstep(4.0, 6.2, abs(w.x)) * smoothstep(12.0, 16.0, w.y) * smoothstep(45.0, 34.0, w.y);
      float wingClear = 1.0 - smoothstep(20.5, 24.0, abs(w.x)) * smoothstep(1.5, 5.5, w.y) * smoothstep(32.5, 27.5, w.y);
      mask *= min(min(coreClear, northClear), min(southClear, wingClear));
      // Clear grass cleanly under Old Windmill Ruins (-24, 66), its footpath, and Fungal Fairy Ring pond (26, 71)
      mask *= smoothstep(4.8, 6.8, length(w - vec2(-24.0, 66.0)));
      vec2 mpA = vec2(2.0, 52.0), mpB = vec2(-19.5, 65.5);
      vec2 mpV = mpB - mpA;
      float mpT = clamp(dot(w - mpA, mpV) / dot(mpV, mpV), 0.0, 1.0);
      mask *= smoothstep(1.3, 2.5, length(w - (mpA + mpV * mpT)));
      float fairyRing = length(w - vec2(26.0, 71.0));
      mask *= smoothstep(2.4, 3.6, fairyRing);
      // Keep Mycelord Fungaron's stone Fungal Amphitheater floor (339, 921) cleanly legible
      mask *= smoothstep(20.5, 24.5, length(w - vec2(339.0, 921.0)));
      // Clear grass cleanly under Whisperwood's Sylvan Lantern Shrine dais (-1431.1, 601.7)
      mask *= smoothstep(6.8, 8.8, length(w - vec2(-1431.1, 601.7)));
      // Dynamic clearing for whichever boss arena or roadside shrine is closest to the hero
      mask *= smoothstep(uClearSite.z, uClearSite.w, length(w - uClearSite.xy));
      for (int hi = 0; hi < 8; hi++) {
        vec4 hm = uHamlets[hi];
        float dH = length(w - hm.xy);
        mask *= smoothstep(hm.z - 1.5, hm.z + 2.8, dH);
      }
      mask = clamp(mask, 0.0, 1.0);
      // natural clumping / lushness patches (very few bald spots in meadows)
      float patchN = gn(w * 0.055);
      float lush = smoothstep(0.12, 0.85, patchN * 0.8 + gn(w * 0.19) * 0.35);
      mask *= mix(step(0.05, patchN * 0.6 + rnd * 0.5), 1.0, altBiome);
      float fade = 1.0 - smoothstep(uFade.x, uFade.y, dist);                              // 45-55 m ring
      float hgt = (0.42 + 0.55 * lush + 0.22 * rnd2) * mix(1.0, uBiomeCfg.y, altBiome);
      float field = uField.x + uField.y;
      hgt *= mix(1.0, 0.44 + 0.46 * lush + 0.34 * rnd - 0.16 * uField.y, field);
      // Trampled fighting ground keeps the Fairy Ring danger arcs readable.
      hgt *= mix(.22,1.0,smoothstep(7.8,11.0,fairyRing));
      if (uTrailB.x > 1.0) {                                                              // short turf along the living roots
        vec2 tv = w - uTrailA.xy; float ts1 = dot(tv, uTrailA.zw), tu = clamp(ts1 / uTrailB.x, 0.0, 1.0);
        float to1 = uTrailB.y * sin(uTrailB.z * clamp(ts1, 0.0, uTrailB.x) + uTrailB.w) * min(1.0, 6.4 * tu * (1.0 - tu)) + uTrailBow * 4.0 * tu * (1.0 - tu);
        float td = abs(tv.x * uTrailA.w - tv.y * uTrailA.z - to1) + max(0.0, max(-ts1, ts1 - uTrailB.x));
        hgt *= mix(0.16 + 0.12 * rnd, 1.0, smoothstep(0.9, 3.0, td + (rnd2 - 0.5) * 0.9));
      }
      float sc = mask * fade;
      if (sc < 0.03) {
        collapse();
        #ifdef USE_FOG
          fogDepth = 0.0;
        #endif
        return;
      }
      if (aPart > 0.5) {
        float flowerClump = gn(w * 0.11 + 3.1);
        float fThresh = mix(${REALG ? 'mix(1.1, 0.83, uField.x * smoothstep(0.28, 0.74, flowerClump))' : '0.84'}, 0.87, altBiome);
        float flowerOn = step(fThresh, gh(w * 3.7 + 1.3) + (flowerClump - 0.5) * 0.14) * mix(step(0.28, lush), 1.0, altBiome);
        if (flowerOn < 0.5) {
          collapse();
          #ifdef USE_FOG
            fogDepth = 0.0;
          #endif
          return;
        }
      }
      float ang = rnd2 * 6.2831;
      float c = cos(ang), s = sin(ang);
      vec3 p = position;
      p.xz = mat2(c, -s, s, c) * p.xz * (0.85 + rnd * 0.4) * mix(1.0, 1.15, altBiome);
      // Ease the full silhouette into paths and the far boundary. Anchor the root.
      ${REALG ? 'p.xz *= 0.40 + 0.60 * sc;' : ''}
      p.y *= hgt * sc;
      // Break up the straight cut line between high seed heads and trampled turf.
      p.y *= mix(1.,.69+.47*smoothstep(.21,.79,patchN*.65+rnd*.35),max(uField.x,altBiome));
      // layered wind: broad gust bands sweeping across the field + finer ripples + flutter
      vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
      float band1 = sin(dot(w, wd) * 0.075 - uTime * 1.6 + gn(w * 0.03) * 4.0);
      float band2 = sin(dot(w, wd) * 0.21 - uTime * 2.7 + dot(w, wp) * 0.05);
      float gust = clamp(band1 * 0.6 + band2 * 0.3 + 0.35, 0.0, 1.0);
      gust = gust * gust * (3.0 - 2.0 * gust);
      float swayScale = mix(1.0, uBiomeCfg.w, altBiome);
      float flutter = sin(uTime * 5.2 + rnd * 40.0 + aH * 2.0) * 0.04 * swayScale;
      float bendAmt = (0.10 + 0.65 * gust) * (1.0 - field * (0.18 + 0.28 * rnd)) * aH * aH * hgt * swayScale;
      p.xz += wd * bendAmt + vec2(flutter, flutter * 0.7) * aH;
      p.y -= bendAmt * 0.3;
      ${REALG ? `// Variation per leaf. Both seed vanes follow the leading leaf.
      float leaf = aPart > 0.5 ? 0.0 : position.z;
      float ripple = leaf * (band2 * 0.23 + rnd * 0.30 - 0.15);
      p.xz += wp * ripple * aH * sc;
      p.y += leaf * aH * 0.22 * rnd2 * sc;` : ''}
      // blades part around the hero's feet
      vec2 dp = (w + p.xz) - uPlayerPos.xz;
      float dl = length(dp);
      float push = 1.0 - smoothstep(0.35, 1.7, dl);
      p.xz += (dp / (dl + 0.001)) * push * 0.55 * aH * aH * hgt;
      p.y -= push * 0.32 * aH * hgt;
      if (uVortexCfg.x > 0.001) {
        vec2 toV = uVortexPos.xz - w;
        float vd = length(toV);
        float vf = smoothstep(uVortexPos.w, 1.0, vd) * uVortexCfg.x;
        vec2 dirIn = toV / max(vd, 0.001);
        vec2 dirTan = vec2(-dirIn.y, dirIn.x);
        if (uVortexCfg.z < 1.5) {
          p.xz += dirIn * vf * 1.15 * aH * hgt;
          p.y += vf * 0.65 * aH * hgt;
        } else {
          float whip = 0.65 + 0.35 * sin(uVortexCfg.w * 10.0 + vd * 0.7);
          p.xz += (dirTan * 0.9 * whip + dirIn * 0.45) * vf * 1.1 * aH * hgt;
          p.y -= vf * 0.25 * aH * hgt;
        }
      }
      if (uSlashCfg.z > 0.01) {
        vec2 sd = w - uSlashLine.xy;
        if (uSlashCfg.w >= 0.5) {
          float cd = length(sd);
          if (cd < uSlashCfg.x) {
            float clearMask = (1.0-smoothstep(uSlashCfg.x * .35, uSlashCfg.x, cd)) * uSlashCfg.z;
            vec2 outDir = cd > 0.001 ? (sd / cd) : vec2(1.0, 0.0);
            p.xz += outDir * clearMask * (uSlashCfg.w > 1.5 ? -.74 : .9) * aH;
            p.y *= mix(1.0, 0.06, clearMask);
          }
        } else {
          vec2 sf = uSlashLine.zw;
          float along = dot(sd, sf);
          float across = sd.x * -sf.y + sd.y * sf.x;
          if (along >= -1.0 && along <= uSlashCfg.x && abs(across) < uSlashCfg.y * 1.5) {
            float clearMask = (1.0-smoothstep(uSlashCfg.y * .35, uSlashCfg.y * 1.5, abs(across))) * uSlashCfg.z;
            vec2 sideDir = vec2(-sf.y, sf.x) * (across >= 0.0 ? 1.0 : -1.0);
            p.xz += sideDir * clearMask * 0.75 * aH;
            p.y *= mix(1.0, 0.05, clearMask);
          }
        }
      }
      vec3 world = vec3(w.x + p.x, th + p.y, w.y + p.z);
      vec4 mvPosition = viewMatrix * vec4(world, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[ 0 ] = directionalShadowMatrix[ 0 ] * vec4(world + tn * 0.06, 1.0);
      #endif
      // colour: rich emerald grass in Meadows/Whisperwood; biome-native scrub/frost/reeds/crystals in all other zones
      float n2 = gn(w * 0.37 + 7.1);
      vec3 emerald = ${REALG ? 'vec3(0.05, 0.17, 0.04)' : 'vec3(0.12, 0.44, 0.17)'}, rich = ${REALG ? 'vec3(0.10, 0.24, 0.05)' : 'vec3(0.21, 0.58, 0.21)'};
      vec3 lime = ${REALG ? 'vec3(0.30, 0.42, 0.11)' : 'vec3(0.60, 0.85, 0.27)'}, dry = ${REALG ? 'vec3(0.46, 0.40, 0.20)' : 'vec3(0.58, 0.55, 0.25)'};
      float dryK = smoothstep(0.58, 0.8, gn(w * 0.017 + 9.0)) * 0.75;
      vec3 baseC = mix(emerald, rich, clamp(lush * 0.6 + n2 * 0.35, 0.0, 1.0));
      baseC = mix(baseC, dry * 0.85, dryK * 0.6);
      baseC *= mix(vec3(1.0), ca.rgb * 1.6, 0.85);
      vec3 tipC = mix(lime, dry * 1.15, dryK) * mix(vec3(1.0), ca.rgb * 1.6, 0.6);
      vec3 grassAlbedo = mix(baseC * ${REALG ? 0.5 : 0.78}, tipC, smoothstep(0.12, 1.0, aH)) * uAlbedoScale * 1.1;
      ${REALG ? 'grassAlbedo *= 0.8 + 0.4 * gh(w * 1.7 + 4.2); grassAlbedo.r *= 0.9 + 0.25 * n2; grassAlbedo = mix(vec3(dot(grassAlbedo, vec3(0.3, 0.59, 0.11))), grassAlbedo, 0.78);' : ''}
      float oat = smoothstep(0.53,0.77,patchN * 0.8 + rnd * 0.19);
      // Lift the dark thatch and group the gold seed tips into broad stands.
      vec3 meadowTip = mix(vec3(.21,.45,.096),vec3(.64,.49,.13),oat);
      vec3 meadowBlade = mix(vec3(.023,.092,.057),meadowTip,smoothstep(.04,.98,aH));
      grassAlbedo = mix(grassAlbedo, .54*grassAlbedo + .57*meadowBlade*uAlbedoScale, uField.x);
      grassAlbedo *= mix(vec3(1.0), vec3(0.63,0.84,0.98),uField.y);
      grassAlbedo *= mix(vec3(1.),mix(vec3(.73,.99,1.32),vec3(1.07,1.08,.98),
        smoothstep(.15,.9,aH+.28*(patchN-.5))),uField.x);
      // Slow drifts of sun-bleached and blue-green turf keep a wide field from reading as one paint colour.
      float turf = smoothstep(0.28, 0.72, gn(w * 0.031 + 2.2) * 0.8 + rnd * 0.2);
      grassAlbedo *= mix(vec3(1.0), mix(vec3(0.76, 0.93, 1.02), vec3(1.26, 1.04, 0.74), turf), uField.x * 0.85);
      grassAlbedo = mix(grassAlbedo, vec3(dot(grassAlbedo, vec3(0.3, 0.59, 0.11))), 0.14 * uField.x);
      grassAlbedo += vec3(0.05, 0.06, 0.02) * gust * aH * (1.0 - field * 0.55);${PB ? `
      // chlorophyll sits nearer olive than lime; each drift keeps its own warmth
      float gl = dot(grassAlbedo, vec3(0.3, 0.59, 0.11));
      grassAlbedo = mix(vec3(gl), grassAlbedo, 0.80) * mix(vec3(1.02, 0.97, 1.02), vec3(1.16, 1.0, 0.86), turf * 0.7 + rnd * 0.3);` : ''}
      vec3 altBaseC = uBiomeBase * (0.62 + 0.36 * n2 + 0.18 * patchN);
      vec3 altTipC = uBiomeTip * mix(vec3(.76,.85,.97),vec3(1.14,1.08,.94),oat)
        * (0.78 + 0.23 * lush + .14*rnd);
      vec3 altAlbedo = mix(altBaseC, altTipC, smoothstep(0.10, 0.96, aH)) * uAlbedoScale * 1.24;
      ${PB ? 'altAlbedo = mix(vec3(dot(altAlbedo, vec3(0.3, 0.59, 0.11))), altAlbedo, 0.66) * mix(0.72, 1.0, smoothstep(0.0, 0.7, aH));' : ''}
      ${PAINT ? `// painted: one clean run of colour from root to tip, broad drifts, little difference blade to blade
      { vec3 pr = mix(vec3(.085, .225, .100), vec3(.125, .255, .085), turf), pt = mix(vec3(.235, .455, .165), vec3(.560, .560, .200), turf * .70 + oat * .30);
        vec3 pg = mix(pr, pt, smoothstep(.0, .95, aH)) * uAlbedoScale * 1.02; grassAlbedo = mix(grassAlbedo, mix(pg, pg * vec3(.70, .96, 1.04), uField.y), .78 * max(uField.x, uField.y));
        float ag = dot(altAlbedo, vec3(.3, .59, .11)); altAlbedo = mix(vec3(ag), altAlbedo, 1.30) * mix(1.25, 1.05, aH); }` : ''}
      // Reuse the tuft field for pools of cooler moss and sun-tipped ferns.
      // Leaves overhead cut the moving light in the existing shadow pass.
      float gap = smoothstep(.40, .69, n2 * .69 + turf * .31);
      grassAlbedo *= mix(vec3(1.), mix(vec3(.58,.76,.95), vec3(1.24,1.09,.82), gap), uField.y);
      vec3 albedo = mix(grassAlbedo, altAlbedo, altBiome);
      if (aPart > 0.5) {
        float fc = gh(w * 9.1);
        vec3 fcol = fc < 0.46 ? vec3(1.0, 0.84, 0.20) : (fc < 0.74 ? vec3(0.98, 0.98, 0.95) : (fc < 0.89 ? vec3(0.42, 0.72, 1.0) : vec3(1.0, 0.56, 0.78)));
        ${REALG ? 'fcol = mix(vec3(0.39,0.30,0.12), vec3(0.85,0.68,0.34), fc) * uAlbedoScale; fcol = mix(fcol, (fc < .20 ? vec3(.41,.62,1.) : (fc < .40 ? vec3(1.,.95,.78) : vec3(1.,.67,.16))) * uAlbedoScale, uField.x);' : ''}
        ${REALG ? `// one species per drift, with a few strays: ox-eye daisy, buttercup, cornflower, campion
        float kin = fract(gn(w * 0.07 + 5.0) * 2.3 + (fc - 0.5) * 0.35);
        vec3 bloomC = kin < 0.42 ? vec3(0.66, 0.65, 0.58) : (kin < 0.72 ? vec3(0.74, 0.50, 0.05) : (kin < 0.88 ? vec3(0.17, 0.25, 0.70) : vec3(0.68, 0.27, 0.42)));
        fcol = mix(fcol, mix(bloomC, vec3(0.55, 0.33, 0.03), smoothstep(1.35, 1.8, aPart)), uField.x);` : ''}
        albedo = mix(fcol * 0.92, uBiomeBloom * 0.98, altBiome);
      }
      // normals bent upward: blends with the terrain lighting, no harsh dark backfaces
      vec3 nrm = normalize(tn + vec3(0.0, 0.7, 0.0));
      float ndl = dot(nrm, uSunDir) * 0.5 + 0.5;
      float band = mix(0.3, 0.62, smoothstep(0.38, 0.62, ndl));
      // Shape the tips against the sun without extra blades or shadow draws.
      band = mix(band, (0.22 + 0.52 * ndl) * (0.73 + 0.27 * aH + 0.11 * rnd), max(field,altBiome));
      ${REALG ? `// Give each blade its own response to grazing light using the rotated bend.
      float sideLight = dot(p.xz, uSunDir.xz);
      band *= clamp(1.0 + sideLight * 0.45, 0.75, 1.28);
      albedo *= mix(${PAINT ? '0.90' : '0.63'}, 1.0, smoothstep(0.0, 0.73, aH));` : ''}
      vSunPart = albedo * uSunCol * band * (0.9 + 0.18 * aH) * (1.0 + 0.34 * gust * aH * uField.x);
      vec3 toCam = normalize(uCamPos - world);
      float backlit = pow(clamp(dot(-toCam, uSunDir), 0.0, 1.0), 3.0) * smoothstep(0.0, 0.25, uSunDir.y + 0.05);
      vec3 emTip = mix(uBiomeTip, uBiomeBloom, aPart) * altBiome * uBiomeCfg.z * smoothstep(0.42, 1.0, aH) * (0.38 + 0.62 * aPart);
      vAmbPart = albedo * uAmbCol + mix(tipC, altTipC, altBiome) * uAlbedoScale * uSunCol * backlit * aH * aH * mix(0.45, 1.05, uField.x) + emTip;
      ${PB ? `// thin blades: the sky reaches the tips and not the roots, the sun shines through them (and is shaded like any
      // other sunlight), and a waxy face catches it at a glancing angle
      float open = mix(${PAINT ? '0.80' : '0.42'}, 1.12, smoothstep(0.0, 0.85, aH));
      float low = 1.0 - smoothstep(0.15, 0.75, uSunDir.y), through = pow(clamp(dot(-toCam, uSunDir), 0.0, 1.0), 2.0) * smoothstep(0.0, 0.2, uSunDir.y + 0.05);
      vec3 blade = normalize(vec3(p.x, max(p.y, 0.02), p.z)), hv = uSunDir + toCam; hv /= max(length(hv), 0.001);
      float bladeH = dot(blade, hv), gloss = pow(max(0.0, 1.0 - bladeH * bladeH), 24.0) * smoothstep(0.25, 0.9, aH) * step(aPart, 0.5);
      vAmbPart = albedo * uAmbCol * open * 1.08 + emTip;
      vSunPart = vSunPart * (0.94 + 0.10 * aH) + uSunCol * (albedo * vec3(1.55, 1.35, 0.55) * through * aH * (0.55 + 0.75 * low) + vec3(0.040, 0.042, 0.034) * gloss * (0.5 + 0.8 * rnd));` : ''}
    }`;

  const GRASS_FRAG = `
    varying vec3 vSunPart;
    varying vec3 vAmbPart;
    #include <common>
    #include <packing>
    #include <fog_pars_fragment>
    #include <shadowmap_pars_fragment>
    void main() {
      float sh = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow ds = directionalLightShadows[ 0 ];
        sh = getShadow( directionalShadowMap[ 0 ], ds.shadowMapSize, ds.shadowBias, ds.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      #endif
      gl_FragColor = vec4(vSunPart * mix(vec3(.23,.29,.39), vec3(1.), sh) + vAmbPart, 1.0);
      #include <tonemapping_fragment>
      #include <fog_fragment>
    }`;

  window.CR_FLORA = { addTube, makeFoliageMaterial, makeFoliageDepthMaterial, hash3, softRamp };

  // ---------------------------------------------------------------------------
  // Game integration
  // ---------------------------------------------------------------------------
  // Wave 2 Phase 3: Biome-native ground cover for all 6 non-grass biomes (0 extra draw calls!)
  const BIOME_FLORA = {
    meadows:     { cfg: [0.00, 1.00, 0.00, 1.00], base: 0x1e6e2b, tip: 0x98d844, bloom: 0xffd633 },
    whisperwood: { cfg: [0.00, 1.00, 0.00, 1.00], base: 0x1b6634, tip: 0x62d67a, bloom: 0x4ef4cc },
    catacombs:   { cfg: [0.54, 0.92, 0.46, 0.78], base: 0x1a283c, tip: 0x467c8c, bloom: 0x52f6ee },
    badlands:    { cfg: [0.56, 0.96, 0.08, 1.08], base: 0x544a22, tip: 0xd0a24c, bloom: 0xffb838 },
    frostpeak:   { cfg: [0.54, 0.88, 0.44, 0.58], base: 0x4a5a64, tip: 0xd4e2ea, bloom: 0xf4fbff },
    breach:      { cfg: [0.46, 0.88, 0.68, 0.42], base: 0x1c1c38, tip: 0x6a66a8, bloom: 0x8fdcf0 },
    infernal:    { cfg: [0.52, 0.92, 0.92, 0.68], base: 0x1d1412, tip: 0x8a4a2a, bloom: 0xff9a28 },
    citadel:     { cfg: [0.46, 0.84, 0.56, 0.48], base: 0x5c5038, tip: 0xf0cc6a, bloom: 0x60f6ff }
  };
  ChronoRiftCoOpGame.splitWorldInit?.('terrain');
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      this.initFoliage();
    },

    initFoliage() {
      const G = this.groundUniforms;
      this.foliageU = {
        uTime: { value: 0 },
        uWindDir: { value: new THREE.Vector2(0.8, 0.6).normalize() },
        uRimColor: G.uRimColor || { value: new THREE.Color(0xffd9a8) },
        uFolAlbedo: { value: 0.55 }
      };
      this.buildProceduralTrees();
      this.enhanceWildflowers();
      this.buildGrass();
    },

    buildProceduralTrees() {
      if (!this.propInst || !this.propInst.oak) return;
      const mat = makeFoliageMaterial(this.foliageU);
      const depthMat = makeFoliageDepthMaterial(this.foliageU);
      const old = this.propInst.oak;
      this.treeVariants = [];
      const VARIANTS = (isTouch || FX_LOW) ? 1 : 2;
      for (let v = 0; v < VARIANTS; v++) {
        const key = 'tree' + v;
        const geo = buildTreeGeometry(9001 + v * 7919);
        const inst = new THREE.InstancedMesh(geo, mat, 1800);
        inst.setColorAt(0, new THREE.Color(1, 1, 1));
        inst.count = 0;
        inst.frustumCulled = false;
        inst.castShadow = true;
        inst.receiveShadow = false;
        inst.customDepthMaterial = depthMat;      // leaf-shaped shadows
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(inst);
        this.propInst[key] = inst;
        this.treeVariants.push(key);
      }
      // the generic oak mesh is no longer drawn
      this.scene.remove(old);
      delete this.propInst.oak;
      this._propChunkKey = '';
    },

    // Petals glow (stronger at night); stems stay matte
    enhanceWildflowers() {
      const inst = this.propInst && this.propInst.flower;
      if (!inst) return;
      const FU = this.foliageU;
      FU.uFlowerGlow = FU.uFlowerGlow || { value: 0.6 };
      const mat = inst.material;
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, r) => {
        if (prev) prev.call(mat, shader, r);
        shader.uniforms.uFlowerGlow = FU.uFlowerGlow;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uFlowerGlow;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float petal = smoothstep(0.62, 0.9, max(vColor.r, max(vColor.g, vColor.b)));
            totalEmissiveRadiance += vColor * petal * uFlowerGlow;`);
      };
      mat.needsUpdate = true;
    },

    buildGrass() {
      // dense meadow: clumps live in a deterministic world grid; lighter radius/count on phones prevents boot & Prologue lag
      const LOW = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
      const COUNT = WEAK ? 6000 : (LOW ? 11000 : 40000);
      const TILE = WEAK ? 62 : (LOW ? 74 : (REALG ? 96 : 110));
      const geo = buildTuftGeometry();
      const off = new Float32Array(COUNT * 3);
      const rng = CW.mulberry32(424242); const mix = CW.mulberry32(90210);
      // jittered grid -> even coverage
      const side = Math.ceil(Math.sqrt(COUNT));
      const cell = TILE / side;
      for (let i = 0; i < COUNT; i++) {
        const gx = i % side, gz = Math.floor(i / side);
        off[i * 3] = (gx + rng()) * cell;
        off[i * 3 + 1] = rng();
        off[i * 3 + 2] = (gz + rng()) * cell;
      }
      geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
      geo.instanceCount = COUNT;
      if (REALG && side===200 && COUNT===side*side) {
        const cells=[];
        // Store contiguous blocks before the lower quality tiers shuffle the offsets.
        for(let z=0;z<side;z+=10) for(let x=0;x<side;x+=10) {
          const data=new Float32Array(300);
          for(let j=0;j<10;j++) {
            const a=((z+j)*side+x)*3;
            data.set(off.subarray(a,a+30),j*30);
          }
          // A lower setting keeps the first few of each patch: mixed here, so any few are spread evenly over it.
          for(let i=99;i>0;i--) {
            const j=Math.floor(mix()*(i+1));
            for(let k=0;k<3;k++) { const v=data[i*3+k]; data[i*3+k]=data[j*3+k]; data[j*3+k]=v; }
          }
          cells.push({x:(x+5)*cell,z:(z+5)*cell,data,box:new THREE.Box3()});
        }
        geo.attributes.aOffset.setUsage(THREE.DynamicDrawUsage);
        this._grassGrid={cells,active:false,matrix:new THREE.Matrix4(),frustum:new THREE.Frustum()};
      }
      const G = this.groundUniforms;
      const TU = window.TERRAIN_UNIFORMS || {};
      this.grassU = Object.assign({}, THREE.UniformsLib.lights, THREE.UniformsLib.fog, {
        uCenter: { value: new THREE.Vector2() },
        uTile: { value: TILE },
        uTime: this.foliageU.uTime,
        uWindDir: this.foliageU.uWindDir,
        uFade: { value: new THREE.Vector2(WEAK ? 24 : (LOW ? 30 : (REALG ? 36 : 45)), TILE * 0.5) },
        uCamPos: { value: new THREE.Vector3() },
        uPlayerPos: { value: new THREE.Vector3() },
        uCtrlA: G.uCtrlA, uCtrlB: G.uCtrlB, uWorldHalf: G.uWorldHalf,
        uHamlets: G.uHamlets || { value: Array.from({ length: 8 }, () => new THREE.Vector4(99999, 99999, 1, 0)) },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: new THREE.Color(1, 1, 1) },
        uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.7) },
        uAlbedoScale: G.uAlbedoScale || { value: 0.5 },
        uWaterLevel: { value: window.MMO.WORLD.waterLevel !== undefined ? window.MMO.WORLD.waterLevel : -2.0 },
        uVortexPos: VORTEX.uVortexPos,
        uVortexCfg: VORTEX.uVortexCfg,
        uSlashLine: VORTEX.uSlashLine,
        uSlashCfg: VORTEX.uSlashCfg,
        uField: G.uField || { value: new THREE.Vector2() },
        uBiomeCfg: { value: new THREE.Vector4(0, 0.7, 0, 1) },
        uBiomeBase: { value: new THREE.Color(0x6b5632) },
        uBiomeTip: { value: new THREE.Color(0xc8a45e) },
        uBiomeBloom: { value: new THREE.Color(0xffc248) },
        uTrailBow: { value: 0 }, uTrailA: { value: new THREE.Vector4() }, uTrailB: { value: new THREE.Vector4() },
        uClearSite: { value: new THREE.Vector4(99999, 99999, 1, 2) }
      }, TU);
      const mat = new THREE.ShaderMaterial({
        uniforms: this.grassU,
        vertexShader: GRASS_VERT.replace('__TERRAIN__', window.TERRAIN_GLSL || 'uniform float uTerrOn; vec4 terrSample(vec2 p){ return vec4(0.0, 0.0, 0.0, 1.0); }'),
        fragmentShader: GRASS_FRAG,
        side: THREE.DoubleSide,
        fog: true,
        lights: true                // gives the shader the sun's shadow map (receiveShadow)
      });
      mat.userData.noTerrain = true; // positions are already terrain-relative
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.castShadow = false;      // grass never casts into the shadow map...
      mesh.receiveShadow = true;    // ...but does receive the trees'/heroes' shadows
      mesh.renderOrder = 1;
      this.scene.add(mesh);
      this.grassMesh = mesh;
      this.grassCount = COUNT;
    },

    // The GPU still wraps the deterministic grass tile. Skip whole 10x10
    // patches outside the camera before their vertices sample terrain and wind.
    updateGrassCoverage() {
      const grid = this._grassGrid;
      if (!grid || !this.grassMesh.visible || this.inCove?.()) return;
      const geom = this.grassMesh.geometry, attr = geom.attributes.aOffset;
      // Every setting skips what the camera cannot see; the lower ones also keep fewer tufts in each patch.
      const keep = Math.min(100, Math.max(1, Math.round(100*(this._grassShare == null ? 1 : this._grassShare))));
      const cam=this.camera, tile=this.grassU.uTile.value, mid=this.grassU.uCenter.value;
      const H=this.terrainHeights, N=this.terrainN;
      const half=window.TERRAIN_UNIFORMS.uTerrHalf.value;
      if (!H || !N || !half || !cam.isPerspectiveCamera) return;
      cam.updateMatrixWorld();
      grid.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      grid.frustum.setFromProjectionMatrix(grid.matrix);
      const radius = tile*.5, pad = tile/40, samples = N/(2*half);
      const fade = this.grassU.uFade.value.y + .01;
      // A cell may straddle the wrap seam on either axis. Bound each possible
      // copy independently, including the terrain height on that side.
      function inView(box, x, z) {
        const dx = Math.max(0, Math.abs(x-mid.x)-pad);
        const dz = Math.max(0, Math.abs(z-mid.y)-pad);
        if (dx*dx + dz*dz > fade*fade) return false;
        // Entirely inside the shader's cleared town plaza.
        if (Math.abs(x) < 20.5 && (Math.abs(x)+pad)**2 + (Math.abs(z-12.5)+pad)**2 < 20.49**2) return false;
        if (x!==box.wx || z!==box.wz) {
          box.wx=x; box.wz=z;
          // Bound the bilinear height using the same four grid corners as terrSample.
          const left=Math.max(0, Math.floor((x-pad+half)*samples-.5));
          const right=Math.min(N-1, Math.ceil((x+pad+half)*samples-.5));
          const top=Math.max(0, Math.floor((z-pad+half)*samples-.5));
          const bottom=Math.min(N-1, Math.ceil((z+pad+half)*samples-.5));
          let lo=Infinity,hi=-Infinity;
          for (let row=top;row<=bottom;row++) for(let col=left;col<=right;col++) {
            const h=H[row*N+col];
            if(h<lo) lo=h;
            if(h>hi) hi=h;
          }
          if(lo>hi){lo=-50;hi=100;}
          box.min.set(x-pad-1.6,lo-1,z-pad-1.6);
          box.max.set(x+pad+1.6,hi+3,z+pad+1.6);
        }
        return grid.frustum.intersectsBox(box);
      }
      let changed = !grid.active || grid.keep !== keep;
      for (const c of grid.cells) {
        const x = c.x + tile*Math.round((mid.x-c.x)/tile);
        const z = c.z + tile*Math.round((mid.y-c.z)/tile);
        let visible = inView(c.box, x, z);
        if (!visible) {
          const wrapX = Math.abs(x-mid.x)+pad >= radius-.01;
          const wrapZ = Math.abs(z-mid.y)+pad >= radius-.01;
          const x2 = x + (x>mid.x ? -tile : tile);
          const z2 = z + (z>mid.y ? -tile : tile);
          if (wrapX) visible = inView(c.boxX || (c.boxX = new THREE.Box3()), x2, z);
          if (!visible && wrapZ) visible = inView(c.boxZ || (c.boxZ = new THREE.Box3()), x, z2);
          // A diagonally wrapped corner is outside the circular fade.
        }
        if (visible!==c.visible) { c.visible=visible; changed=true; }
      }
      if (!changed) {
        geom.instanceCount=grid.count;
        return;
      }
      let count=0;
      for (const c of grid.cells) {
        if (!c.visible) continue;
        attr.array.set(keep === 100 ? c.data : c.data.subarray(0,keep*3),count);
        count+=keep*3;
      }
      geom.instanceCount=grid.count=count/3;
      attr.updateRange.offset=0;
      if (count) {
        attr.updateRange.count=count;
        attr.needsUpdate=true;
      }
      grid.active=true; grid.keep=keep;
    },

    updateFoliage(dt) {
      if (!this.foliageU) return;
      const t = this.clock.getElapsedTime();
      this.foliageU.uTime.value = t;
      if (this.grassU) {
        const px = this.player.pos.x, pz = this.player.pos.z;
        this.grassU.uCenter.value.set(px, pz);
        this.grassU.uCamPos.value.copy(this.camera.position);
        this.grassU.uPlayerPos.value.copy(this.player.pos);
        const sl = this.sunLight;
        const d = this.grassU.uSunDir.value.copy(sl.position).sub(sl.target.position).normalize();
        if (!isFinite(d.x)) d.set(0, 1, 0);
        this.grassU.uSunCol.value.copy(sl.color).multiplyScalar(sl.intensity);
        this.grassU.uAmbCol.value.copy(this.hemiLight.color).multiplyScalar(this.hemiLight.intensity * 0.85);

        const zid = (this.worldGen && this.worldGen.zoneIdAt) ? this.worldGen.zoneIdAt(px, pz) : (this.currentZone || 'meadows');
        const prof = BIOME_FLORA[zid] || BIOME_FLORA.meadows;
        const jumped = !this._folLastP || Math.hypot(px - this._folLastP[0], pz - this._folLastP[1]) > 40;
        if (!this._folLastP) this._folLastP = [px, pz];
        else { this._folLastP[0] = px; this._folLastP[1] = pz; }
        const kLerp = jumped ? 1.0 : Math.min(1.0, (dt || 0.016) * 2.8);
        const bc = this.grassU.uBiomeCfg.value;
        bc.x += (prof.cfg[0] - bc.x) * kLerp;
        bc.y += (prof.cfg[1] - bc.y) * kLerp;
        bc.z += (prof.cfg[2] - bc.z) * kLerp;
        bc.w += (prof.cfg[3] - bc.w) * kLerp;
        if (!this._folTmpCol) this._folTmpCol = new THREE.Color();
        this.grassU.uBiomeBase.value.lerp(this._folTmpCol.setHex(prof.base), kLerp);
        this.grassU.uBiomeTip.value.lerp(this._folTmpCol.setHex(prof.tip), kLerp);
        this.grassU.uBiomeBloom.value.lerp(this._folTmpCol.setHex(prof.bloom), kLerp);

        // Keep nearest boss arena or roadside shrine dais cleanly free of ground-cover blades
        let bestX = 99999, bestZ = 99999, bestIn = 1, bestOut = 2, bestD2 = 1e12;
        if (this.worldGen && this.worldGen.zones) {
          const zs = this.worldGen.zones;
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if (z.bossPos) {
              const d2 = (z.bossPos[0] - px) * (z.bossPos[0] - px) + (z.bossPos[1] - pz) * (z.bossPos[1] - pz);
              if (d2 < bestD2) { bestD2 = d2; bestX = z.bossPos[0]; bestZ = z.bossPos[1]; bestIn = 23.5; bestOut = 27.0; }
            }
            if (z.worldBossPos) {
              const d2 = (z.worldBossPos[0] - px) * (z.worldBossPos[0] - px) + (z.worldBossPos[1] - pz) * (z.worldBossPos[1] - pz);
              if (d2 < bestD2) { bestD2 = d2; bestX = z.worldBossPos[0]; bestZ = z.worldBossPos[1]; bestIn = 30.5; bestOut = 34.5; }
            }
          }
        }
        if (this._landmarkTargets) {
          const keys = Object.keys(this._landmarkTargets);
          for (let i = 0; i < keys.length; i++) {
            const lm = this._landmarkTargets[keys[i]];
            if (!lm || !lm.sideOff) continue;
            const d2 = (lm.cx - px) * (lm.cx - px) + (lm.cz - pz) * (lm.cz - pz);
            if (d2 < bestD2) { bestD2 = d2; bestX = lm.cx; bestZ = lm.cz; bestIn = 7.6; bestOut = 9.8; }
          }
        }
        for (const c of this._clearSites || []) {            // story places that own their ground (mmo_moonwell.js)
          const d2 = (c.x - px) * (c.x - px) + (c.z - pz) * (c.z - pz);
          if (d2 < bestD2) { bestD2 = d2; bestX = c.x; bestZ = c.z; bestIn = c.in; bestOut = c.out; }
        }
        this.grassU.uClearSite.value.set(bestX, bestZ, bestIn, bestOut);
      }
      if (this.foliageU.uFlowerGlow && this.skyUniforms && this.skyUniforms.uNight) {
        this.foliageU.uFlowerGlow.value = 0.55 + this.skyUniforms.uNight.value * 1.6;
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateFoliage(dt);
    }
  });
})();
