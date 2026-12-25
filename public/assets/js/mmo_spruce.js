/* =============================================================================
 * CHRONO-RIFT  -  SNOWY SPRUCES
 * A tapering trunk with whorls of drooping boughs. Each bough is a small bent roof of two halves, so snow lies on
 * the ridge and the needles hang to both sides. Picture: assets/textures/spruce.webp (tools/build_spruce_atlas.py).
 * mmo_props.js asks for it; without the new look (or without the picture) its older tree stays.
 * ============================================================================= */
(function () {
  'use strict';
  const CW = window.ChronoWorld; if (typeof THREE === 'undefined' || !CW) return;
  const Q = new URLSearchParams(location.search); if (!window.CR_PBR || !CR_PBR.on || Q.get('spruce') === '0') return;
  let map = null, ready = false; const wait = [];
  const start = () => { if (map) return; map = new THREE.TextureLoader().load('assets/textures/spruce.webp', () => { ready = true; for (const f of wait) f(); }); map.encoding = THREE.sRGBEncoding; map.anisotropy = 4; };

  function geometry(seed, out) {
    const F = window.CR_FLORA, rng = CW.mulberry32(seed >>> 0), V3 = THREE.Vector3, H = 5.5, lean = (rng() - .5) * .22;
    const trunk = new THREE.CatmullRomCurve3([0, .33, .66, 1].map(t => new V3(lean * t * t, t * H, Math.sin(t * 2.2 + seed) * .05)));
    const i0 = out.UV.length;
    F.addTube(out, trunk, 7, 7, (t, a) => .19 * (1 - .95 * Math.pow(t, .8)) * (t < .1 ? 1 + .6 * Math.pow(1 - t / .1, 2) * (.7 + .3 * Math.cos(a * 4 + seed)) : 1), () => [1, 1, 1]);
    for (let i = i0; i < out.UV.length; i += 2) { const v = i / 2, x = out.P[v * 3], y = out.P[v * 3 + 1], z = out.P[v * 3 + 2]; out.UV[i] = .56 + .38 * (.5 + .5 * Math.sin(Math.atan2(z, x))); out.UV[i + 1] = .04 + .40 * (y / H); out.C[v * 3] = out.C[v * 3 + 1] = out.C[v * 3 + 2] = .55 + .35 * y / H; }
    const T = [[.004, .504], [.504, .504], [.004, .008]], ts = .488;                    // snowy, snowy, green
    const p = new V3(), n = new V3(), dir = new V3(), side = new V3(), lift = new V3();
    function bough(at, yaw, len, pitch, tile, wide, roof, shade, f) {
      dir.set(Math.cos(yaw), 0, Math.sin(yaw)); side.set(-Math.sin(yaw), 0, Math.cos(yaw)); const [u0, v0] = T[tile], flip = rng() < .5 ? -1 : 1, g = [];
      for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) {
        const t = r / 2, along = len * t, dy = Math.sin(pitch) * along - len * .20 * t * t, w = c * wide * len * .5;
        p.copy(at).addScaledVector(dir, Math.cos(pitch) * along).addScaledVector(side, w); p.y += dy - Math.abs(c) * roof * wide * len * .5;
        n.copy(dir).multiplyScalar(.35 + .3 * t).addScaledVector(side, c * .45); n.y = .75; n.normalize();
        g.push([p.clone(), n.clone(), u0 + ts * (.5 + .5 * c * flip), v0 + ts * t, shade * (.42 + .58 * Math.pow(t, .7))]);
      }
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c, L = [a, a + 1, a + 4, a, a + 4, a + 3]; for (const i of L) { const q = g[i]; out.push(q[0], q[1], [q[4], q[4], q[4]], 1, f, q[2], q[3]); } }
    }
    const N = 18; for (let k = 0; k < N; k++) {
      const f = k / (N - 1), y = .62 + (H - 1.05) * Math.pow(f, .92), at = trunk.getPointAt(Math.min(1, y / H)), M = Math.round(7 - 2.4 * f), L = 1.72 * Math.pow(1 - f, .85) + .46;
      for (let j = 0; j < M; j++) {
        const a = (j + (k % 2) * .5) / M * 6.2832 + k * .37 + (rng() - .5) * .35, l = L * (.86 + .26 * rng()), pitch = -.16 + .75 * f * f + (rng() - .5) * .14;
        at.y = y + (rng() - .5) * .16; bough(at, a, l, pitch, rng() < .16 ? 2 : rng() < .5 ? 0 : 1, .86, .52, .70 + .30 * f + rng() * .08, f);
      }
    }
    // the leader: two boughs standing crossed on the tip
    const top = trunk.getPointAt(.9); for (let j = 0; j < 2; j++) bough(top, .4 + j * 1.571, 1.12, 1.50, j, .62, 0, 1, 1);
    const g = out.build(); g.setAttribute('uv', g.attributes.aLeafUv); return g;      // the tree cutter reads plain uv
  }

  const WIND = `
      vec3 treeRoot = vec3(0.0);
      #ifdef USE_INSTANCING
        treeRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      float tPhase = treeRoot.x * 0.21 + treeRoot.z * 0.17, gust = 0.55 + 0.45 * sin(uTime * 0.7 + dot(treeRoot.xz, uWindDir) * 0.02);
      float sway = sin(uTime * 1.5 + tPhase) * 0.035 * gust * max(0.0, position.y - 0.6), rustle = sin(uTime * 2.6 + position.x * 2.3 + position.z * 1.9 + tPhase) * 0.025 * aFoliage;
      transformed += vec3(uWindDir.x * sway + rustle, rustle * 0.6, uWindDir.y * sway + rustle * 0.7);`;
  // small mips lose their needles: lift the cut-out as the picture shrinks, so far trees stay full
  const CUT = 'vec2 lq = vUv * 512.0; float lod = max(0.0, 0.5 * log2(max(dot(dFdx(lq), dFdx(lq)), dot(dFdy(lq), dFdy(lq))) + 1e-6)); diffuseColor.a *= 1.0 + lod * 0.34;';
  const common = (sh, mat, FU) => {
    if (window.injectTerrain) window.injectTerrain(sh, mat); Object.assign(sh.uniforms, FU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFoliage; attribute vec2 aLeafUv; varying float vFoliage; uniform float uTime; uniform vec2 uWindDir;').replace('#include <uv_vertex>', 'vUv = aLeafUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoliage = aFoliage;' + WIND);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFoliage;').replace('#include <map_fragment>', '#include <map_fragment>\n' + CUT);
  };
  function material(FU) {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .84, metalness: 0, alphaTest: .42, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'cr-foliage-spruce';
    m.onBeforeCompile = (sh) => {
      common(sh, m, FU);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vFoliage > 0.5) normal = normalize(vNormal);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { vec3 sunV = directionalLights[0].direction; float nl = dot(normal, sunV);                 // needles and thin snow pass some light on
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vFoliage * (0.22 * (clamp((nl + 0.7) / 1.7, 0.0, 1.0) - max(nl, 0.0)) + 0.25 * pow(clamp(dot(-geometry.viewDir, sunV), 0.0, 1.0), 4.0)); }
          #endif`);
    };
    return m;
  }
  function depth(FU) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .42, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'cr-foliage-spruce-depth'; m.onBeforeCompile = (sh) => common(sh, m, FU); return m;
  }
  window.CR_SPRUCE = { start, use(FU, out, seed, done) { start(); const go = () => done(geometry(seed, out), material(FU), depth(FU)); ready ? go() : wait.push(go); } };
  start();
})();
