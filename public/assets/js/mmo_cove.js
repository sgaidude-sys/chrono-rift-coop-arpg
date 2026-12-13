/* =============================================================================
 * Chrono-Rift — the prologue cove: a map of its own for a new hero's opening (?cove=0 = off)
 *
 *  Shipwreck Cove is built in Blender from BlenderKit assets (tools/prologue/*.py) and shipped as one
 *  scrambled pack (assets/world/cove.crpk): the asset licence asks that players can't easily pull the
 *  models out, so nothing ships as a plain .glb or image. It is unpacked in memory here.
 *
 *  The cove sits far outside the world (COVE_X). While the hero is in it, its own ground, sky, sea and
 *  rules replace the world's: height and collision from its height grid, the world's scenery hidden,
 *  its own name, no climate or region banners.
 *
 *  The story (every new hero, except the Lyra cold open):
 *   1. The hero wakes on the sand beside a wrecked ship; Lyra's voice calls from up the beach.
 *   2. A gold marker: walk to her signal (first move).
 *   3. The opening fight of mmo_prologue.js / mmo_bossopen.js runs here, facing the sea: ember spawn,
 *      then Ignaroth out of a rift over the water, wing break, retreat.
 *   4. Lyra opens a portal: a loading screen, then the Rift Gate in Ashenvale, and the hunt carries on.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const Q = new URLSearchParams(location.search);
  window.CR_COVE = Q.get('cove') !== '0';
  const PACK_URL = 'assets/world/cove.crpk?v=1';
  const COVE_X = 9000, COVE_Z = 0;                       // game position of the Blender origin
  // Blender (x, y, z) -> game (COVE_X + x, z, COVE_Z - y)
  const g2b = (gx, gz) => [gx - COVE_X, COVE_Z - gz];
  const b2g = (bx, by) => [COVE_X + bx, COVE_Z - by];
  // the hero wakes by the wrecked rowboat; Lyra waits near the waterline (the game camera sits ~20 m behind
  // the hero, inland: the fight needs open sand between it and the cliffs)
  const WAKE = b2g(-5, 12), MEET = b2g(4, 5);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const UI = () => window.CR_OP_UI || { talk() {}, caption() {}, hideTalk() {}, LYRA: ['Lyra', '🌀'] };
  const lyra = (t, s) => { const u = UI(); u.talk(u.LYRA[0], u.LYRA[1], t, s || 5); };

  // ---------------------------------------------------------------------------------------------
  // the pack: 'CRPK' | ver | seed | len | body ^ xorshift32(seed)
  // ---------------------------------------------------------------------------------------------
  let packP = null;
  function crpkOpen(url) {
    return fetch(url).then((r) => { if (!r.ok) throw new Error('cove pack ' + r.status); return r.arrayBuffer(); }).then((ab) => {
      const dv = new DataView(ab);
      if (dv.getUint32(0, true) !== 0x4b505243) throw new Error('not a CRPK');
      let x = dv.getUint32(8, true) >>> 0;
      const len = dv.getUint32(12, true);
      const w = new Uint32Array(ab, 16, len >> 2);
      for (let i = 0; i < w.length; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; w[i] ^= x; }
      const body = new Uint8Array(ab, 16, len);
      const ilen = new DataView(ab, 16, 4).getUint32(0, true);
      const index = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + ilen)));
      const base = 4 + ilen;
      return {
        index,
        bytes(n) { const e = index[n]; return e ? body.subarray(base + e[0], base + e[0] + e[1]) : null; },
        buffer(n) { const b = this.bytes(n); return b ? b.slice().buffer : null; },
        blob(n) { const e = index[n]; return e ? new Blob([this.bytes(n)], { type: e[2] }) : null; },
      };
    });
  }
  function loadPack() { return packP || (packP = crpkOpen(PACK_URL)); }
  function texFrom(pack, name, srgb, repeat) {
    return createImageBitmap(pack.blob(name), { imageOrientation: 'flipY' }).then((bmp) => {
      const t = new THREE.Texture(bmp);
      t.flipY = false;                                    // flipped when decoded (ImageBitmaps can't be flipped on upload)
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 8; t.needsUpdate = true;
      return t;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // the height grid (game metres), bilinear
  // ---------------------------------------------------------------------------------------------
  function parseTerrain(buf) {
    const dv = new DataView(buf);
    const nx = dv.getInt32(4, true), ny = dv.getInt32(8, true);
    const x0 = dv.getFloat32(12, true), y0 = dv.getFloat32(16, true), step = dv.getFloat32(20, true);
    const h = new Float32Array(buf.slice(24, 24 + nx * ny * 4));
    const splat = new Uint8Array(buf.slice(24 + nx * ny * 4, 24 + nx * ny * 8));
    const T = { nx, ny, x0, y0, step, h, splat };
    T.at = (bx, by) => {                                  // Blender coordinates
      let fx = (bx - x0) / step, fy = (by - y0) / step;
      if (fx < 0 || fy < 0 || fx > nx - 1 || fy > ny - 1) return -12;
      const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(ny - 2, Math.floor(fy));
      fx -= i; fy -= j;
      const a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
    return T;
  }

  // ---------------------------------------------------------------------------------------------
  // ground: four PBR layers blended by the splat weights (R sand, G wet sand, B rock, A grass)
  // ---------------------------------------------------------------------------------------------
  function groundMaterial(tx) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    m.userData.noTerrain = true;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        tC0: { value: tx.sand_color }, tC1: { value: tx.wet_color }, tC2: { value: tx.rock_color }, tC3: { value: tx.grass_color },
        tN0: { value: tx.sand_normal }, tN1: { value: tx.wet_normal }, tN2: { value: tx.rock_normal }, tN3: { value: tx.grass_normal },
        tR0: { value: tx.sand_rough }, tR1: { value: tx.wet_rough }, tR3: { value: tx.grass_rough },
        tile: { value: new THREE.Vector4(3.0, 3.5, 7.0, 4.0) },
      });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tC0, tC1, tC2, tC3, tN0, tN1, tN2, tN3, tR0, tR1, tR3;
uniform vec4 tile;
varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;
vec4 cvW;
vec3 cvN;
// two samples at different scales and angles: hides the tiling of a single texture
vec4 cvPlanar(sampler2D t, float s) {
  vec2 uv = vWP.xz / s;
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.37 + 0.31;
  return mix(texture2D(t, uv), texture2D(t, uv2), 0.35);
}
vec3 cvTriW() { vec3 b = pow(abs(normalize(vWN)), vec3(4.0)); return b / (b.x + b.y + b.z); }
vec4 cvTri(sampler2D t, float s) {
  vec3 b = cvTriW();
  return texture2D(t, vWP.zy / s) * b.x + cvPlanar(t, s) * b.y + texture2D(t, vWP.xy / s) * b.z;
}
vec3 cvTriN(sampler2D t, float s) {
  vec3 b = cvTriW(), n0 = normalize(vWN);
  vec3 nx = texture2D(t, vWP.zy / s).xyz * 2.0 - 1.0, ny = cvPlanar(t, s).xyz * 2.0 - 1.0, nz = texture2D(t, vWP.xy / s).xyz * 2.0 - 1.0;
  return vec3(0.0, nx.y, nx.x) * sign(n0.x) * b.x + vec3(ny.x, 0.0, ny.y) * b.y + vec3(nz.x, nz.y, 0.0) * sign(n0.z) * b.z;
}`)
        .replace('#include <map_fragment>', `
cvW = vSplat / max(0.001, vSplat.x + vSplat.y + vSplat.z + vSplat.w);
vec3 cS = sRGBToLinear(cvPlanar(tC0, tile.x)).rgb;
vec3 cW = sRGBToLinear(cvPlanar(tC1, tile.y)).rgb;
vec3 cR = sRGBToLinear(cvTri(tC2, tile.z)).rgb * vec3(0.62, 0.55, 0.47);
vec3 cG = sRGBToLinear(cvPlanar(tC3, tile.w)).rgb;
// wet sand darkens toward the waterline
cW *= mix(0.75, 1.0, smoothstep(0.0, 1.2, vWP.y));
diffuseColor.rgb *= cS * cvW.x + cW * cvW.y + cR * cvW.z + cG * cvW.w;
vec3 n0 = normalize(vWN);
cvN = (vec3(cvPlanar(tN0, tile.x).x, 0.0, cvPlanar(tN0, tile.x).y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.x * 0.8
    + (vec3(cvPlanar(tN1, tile.y).x, 0.0, cvPlanar(tN1, tile.y).y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.y * 0.6
    + cvTriN(tN2, tile.z) * cvW.z
    + (vec3(cvPlanar(tN3, tile.w).x, 0.0, cvPlanar(tN3, tile.w).y) * 2.0 - vec3(1.0, 0.0, 1.0)) * cvW.w * 0.8;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * (cvPlanar(tR0, tile.x).g * cvW.x + cvPlanar(tR1, tile.y).g * 0.6 * cvW.y + 0.88 * cvW.z + cvPlanar(tR3, tile.w).g * cvW.w);`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(normalize(normalize(vWN) + cvN), 0.0)).xyz);`);
    };
    return m;
  }

  function buildGround(T, tx) {
    const { nx, ny, x0, y0, step, h, splat } = T;
    const pos = new Float32Array(nx * ny * 3);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, bx = x0 + i * step, by = y0 + j * step;
      pos[k * 3] = COVE_X + bx; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = COVE_Z - by;
    }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let n = 0;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(splat, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // the triangle winding above faces down after the Y-flip: fix the normals' sign
    const nr = g.attributes.normal.array; for (let i = 1; i < nr.length; i += 3) { /* normals already up? check below */ }
    let up = 0; for (let i = 1; i < nr.length; i += 3) up += nr[i];
    if (up < 0) { for (let i = 0; i < nr.length; i++) nr[i] = -nr[i]; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
    const mesh = new THREE.Mesh(g, groundMaterial(tx));
    mesh.receiveShadow = true; mesh.name = 'cove_ground';
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------
  // the sea: depth colour, sky reflection (Fresnel), sun glints, shoreline foam
  // ---------------------------------------------------------------------------------------------
  function buildSea(T, sky, wn, sunDir) {
    // water depth on the cove grid as a texture (0..12 m -> 0..255)
    const { nx, ny, h } = T;
    const d = new Uint8Array(nx * ny * 4);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, v = Math.max(0, Math.min(255, Math.round(-h[k] / 12 * 255)));
      d[k * 4] = v; d[k * 4 + 1] = v; d[k * 4 + 2] = v; d[k * 4 + 3] = 255;
    }
    const depth = new THREE.DataTexture(d, nx, ny, THREE.RGBAFormat);
    depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: {
        uTime: { value: 0 }, uSky: { value: sky }, uN: { value: wn }, uDepth: { value: depth },
        uSun: { value: sunDir.clone().normalize() },
        uGrid: { value: new THREE.Vector4(T.x0, T.y0, T.step * (nx - 1), T.step * (ny - 1)) },
        uOrigin: { value: new THREE.Vector2(COVE_X, COVE_Z) },
        uSkyRot: { value: 0 },
      },
      vertexShader: `
varying vec3 vWP;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
uniform float uTime, uSkyRot; uniform sampler2D uSky, uN, uDepth; uniform vec3 uSun; uniform vec4 uGrid; uniform vec2 uOrigin;
varying vec3 vWP;
vec3 skyAt(vec3 r) {
  float u = atan(r.x, -r.z) / 6.2831853 + 0.5 + uSkyRot;
  float v = acos(clamp(r.y, -1.0, 1.0)) / 3.14159265;
  return texture2D(uSky, vec2(u, 1.0 - v)).rgb;
}
void main() {
  vec2 b = vec2(vWP.x - uOrigin.x, uOrigin.y - vWP.z);                 // Blender coordinates
  vec2 g = (b - uGrid.xy) / uGrid.zw;
  float dep = (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) ? 12.0 : texture2D(uDepth, g).r * 12.0;
  vec2 p = vWP.xz;
  vec3 n1 = texture2D(uN, p / 23.0 + vec2(uTime * 0.011, uTime * 0.017)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uN, p / 9.0 - vec2(uTime * 0.021, -uTime * 0.008)).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uN, p / 3.1 + vec2(uTime * 0.04, uTime * 0.03)).xyz * 2.0 - 1.0;
  float calm = mix(0.35, 1.0, smoothstep(0.0, 3.0, dep));               // flatter in the shallows
  vec3 nn = normalize(vec3((n1.x + n2.x * 0.6 + n3.x * 0.25) * calm, 2.2, (n1.y + n2.y * 0.6 + n3.y * 0.25) * calm));
  vec3 vd = normalize(cameraPosition - vWP);
  vec3 r = reflect(-vd, nn); r.y = abs(r.y);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(nn, vd), 0.0), 5.0);
  vec3 refl = sRGBToLinear(vec4(skyAt(r), 1.0)).rgb;
  vec3 deep = vec3(0.012, 0.075, 0.105), shallow = vec3(0.10, 0.34, 0.33);
  float k = 1.0 - exp(-dep * 0.32);
  vec3 body = mix(shallow, deep, k);
  // sunlight scattering through the wave crests
  body += vec3(0.02, 0.09, 0.08) * max(0.0, nn.x * uSun.x + nn.z * uSun.z) * (1.0 - k * 0.5);
  vec3 col = mix(body, refl, fres);
  float spec = pow(max(dot(r, uSun), 0.0), 380.0) * 5.0 + pow(max(dot(r, uSun), 0.0), 40.0) * 0.12;
  col += vec3(1.0, 0.92, 0.8) * spec;
  // foam: a band that washes up and back along the shore, broken up by the wave texture
  float wash = 0.5 + 0.5 * sin(uTime * 0.9 - dep * 7.0 + n1.x * 2.5);
  float foamN = texture2D(uN, p / 2.3 + uTime * 0.02).z;
  float foam = smoothstep(0.55, 0.0, dep) * smoothstep(0.35, 0.85, wash * foamN + 0.25) + smoothstep(0.12, 0.0, dep) * 0.6;
  col = mix(col, vec3(0.9, 0.93, 0.95), clamp(foam, 0.0, 1.0) * 0.85);
  float a = mix(0.18, 0.96, smoothstep(0.0, 2.2, dep));
  a = max(a, fres * 0.9); a = max(a, clamp(foam, 0.0, 1.0) * 0.9);
  // fade into the haze far out
  float far = smoothstep(380.0, 900.0, length(vWP - cameraPosition));
  vec3 hz = sRGBToLinear(vec4(skyAt(normalize(vec3(-vd.x, 0.02, -vd.z))), 1.0)).rgb;
  col = mix(col, hz, far);
  gl_FragColor = linearToOutputTexel(vec4(col, a));
}`,
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 1, 1), mat);
    sea.rotation.x = -Math.PI / 2; sea.position.set(COVE_X, 0.02, COVE_Z);
    sea.renderOrder = 2; sea.name = 'cove_sea';
    return sea;
  }

  function buildSky(sky, radius) {
    const m = new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, fog: false });
    m.userData.noTerrain = true;
    const s = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), m);
    s.renderOrder = -10; s.name = 'cove_sky'; s.frustumCulled = false;
    return s;
  }

  // ---------------------------------------------------------------------------------------------
  // build (once) and enter / leave
  // ---------------------------------------------------------------------------------------------
  Object.assign(GP, {
    coveBuild() {
      if (this._coveP) return this._coveP;
      const t0 = performance.now();
      this._coveP = loadPack().then((pack) => {
        const names = Object.keys(pack.index).filter((n) => n.startsWith('tex/'));
        const tx = {};
        return Promise.all([
          ...names.map((n) => { const k = n.slice(4, -5); return texFrom(pack, n, /_color$/.test(k), true).then((t) => { tx[k] = t; }); }),
          texFrom(pack, 'sky.webp', true, false).then((t) => { tx.sky = t; }),
          texFrom(pack, 'water_n.webp', false, true).then((t) => { tx.water = t; }),
          new Promise((res, rej) => new THREE.GLTFLoader().parse(pack.buffer('props.glb'), '', res, rej)).then((gl) => { tx.props = gl.scene; }),
        ]).then(() => ({ pack, tx }));
      }).then(({ pack, tx }) => {
        const T = parseTerrain(pack.buffer('terrain.bin'));
        const G = new THREE.Group(); G.name = 'cove'; G.visible = false;
        tx.sky.mapping = THREE.EquirectangularReflectionMapping;
        const sun = V(-0.55, 0.5, 0.67).normalize();                   // low morning sun over the sea
        G.add(buildGround(T, tx));
        const sea = buildSea(T, tx.sky, tx.water, sun); G.add(sea);
        // props: Blender Z-up was converted to Y-up by the exporter; place the root at the cove
        const P = tx.props; P.position.set(COVE_X, 0, COVE_Z);
        const blockers = [];
        P.updateMatrixWorld(true);
        P.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => { m.userData.noTerrain = true; if (m.map) m.map.anisotropy = 8; m.envMapIntensity = 0.9; if (m.alphaTest === 0 && m.transparent && /rigging|grass|Alpha/i.test(m.name + (m.map && m.map.name))) { m.alphaTest = 0.4; m.transparent = false; } });
          // solid footprint for the bigger pieces: circles along the long side of each box
          const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(V(0, 0, 0));
          const top = bb.max.y - T.at(...g2b((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2));
          if (top < 1.2 || Math.max(sz.x, sz.z) < 1.6) return;
          const long = sz.x > sz.z ? 'x' : 'z', r = Math.max(0.6, Math.min(sz.x, sz.z) * 0.42);
          const len = Math.max(sz.x, sz.z), n = Math.max(1, Math.ceil(len / (r * 1.6)));
          for (let i = 0; i < n; i++) {
            const f = (i + 0.5) / n;
            const cx = long === 'x' ? bb.min.x + sz.x * f : (bb.min.x + bb.max.x) / 2;
            const cz = long === 'z' ? bb.min.z + sz.z * f : (bb.min.z + bb.max.z) / 2;
            blockers.push([cx, cz, r]);
          }
        });
        G.add(P);
        const far = (this.camera && this.camera.far) || 1000;
        const skyMesh = buildSky(tx.sky, Math.min(1400, far * 0.85)); G.add(skyMesh);
        this.scene.add(G);
        let env = null;
        try { const pm = new THREE.PMREMGenerator(this.renderer); env = pm.fromEquirectangular(tx.sky).texture; pm.dispose(); } catch (e) { /* no IBL: still lit by the game's lights */ }
        // the height grid in game orientation (rows run along +z) for the shared terrain shader (mmo_terrain.js):
        // the hero, monsters and effects standing in the cove are lifted onto it on the GPU
        const { nx, ny } = T, alt = new Float32Array(nx * ny * 4);
        for (let r = 0; r < ny; r++) for (let i = 0; i < nx; i++) { const o = (r * nx + i) * 4; alt[o] = T.h[(ny - 1 - r) * nx + i]; alt[o + 3] = 1; }
        const altTex = new THREE.DataTexture(alt, nx, ny, THREE.RGBAFormat, THREE.FloatType);
        altTex.minFilter = altTex.magFilter = THREE.NearestFilter; altTex.generateMipmaps = false; altTex.needsUpdate = true;
        const altRect = new THREE.Vector4(COVE_X + T.x0, COVE_Z - (T.y0 + T.step * (ny - 1)), T.step, 0);
        this._cove = { G, T, sea, skyMesh, env, sun, blockers, altTex, altRect, on: false, ms: Math.round(performance.now() - t0) };
        return this._cove;
      }).catch((e) => { console.warn('[cove]', e); this._coveP = null; return null; });
      return this._coveP;
    },

    // into the cove: its world replaces the main one (the main world stays loaded, hidden)
    coveEnter(bx, by) {
      const C = this._cove; if (!C) return false;
      const S = this.scene;
      // the hero first (logical y stays 0: the terrain shader lifts every model onto the ground)
      const p = this.player;
      if (p && bx != null) {
        const [gx, gz] = b2g(bx, by);
        p.pos.set(gx, 0, gz); p.vy = 0;
        if (this.aiAllies) this.aiAllies.forEach((a) => { a.pos.set(gx + 1.5, 0, gz + 1.5); });
      }
      if (!C.on) {
        C.on = true; C.G.visible = true;
        const keep = new Set([p && p.meshRoot, ...(this.aiAllies || []).map((a) => a.meshRoot || a.mesh)].filter(Boolean));
        // hide the main world: everything far from the cove, and the world's own sea (it follows the hero).
        // The hero, allies, monsters and effects near the cove stay as they are.
        C.hidden = [];
        const w = V(0, 0, 0);
        S.children.forEach((o) => {
          if (o === C.G || o === this.camera || o.isLight || !o.visible || keep.has(o)) return;
          o.getWorldPosition(w);
          if (Math.abs(w.x - COVE_X) < 600 && Math.abs(w.z - COVE_Z) < 600 && o.name !== 'water') return;
          C.hidden.push(o); o.visible = false;
        });
        C.saved = { bg: S.background, fog: S.fog, env: S.environment };
        S.background = null;
        S.environment = C.env || S.environment;
        S.fog = new THREE.Fog(0xcfd3d6, 160, 900);
        document.body.classList.add('cr-in-cove');
        const TU = window.TERRAIN_UNIFORMS;
        if (TU && TU.uTerrAltOn) { TU.uTerrAltMap.value = C.altTex; TU.uTerrAlt.value.copy(C.altRect); TU.uTerrAltN.value.set(C.T.nx, C.T.ny); TU.uTerrAltOn.value = 1; }
      }
      return true;
    },
    coveLeave() {
      const C = this._cove; if (!C || !C.on) return;
      C.on = false; C.G.visible = false;
      C.hidden.forEach((o) => { o.visible = true; }); C.hidden = [];
      const S = this.scene;
      S.background = C.saved.bg; S.fog = C.saved.fog; S.environment = C.saved.env;
      document.body.classList.remove('cr-in-cove');
      const TU = window.TERRAIN_UNIFORMS; if (TU && TU.uTerrAltOn) TU.uTerrAltOn.value = 0;
    },
    inCove() { return !!(this._cove && this._cove.on); },
  });

  // ---------------------------------------------------------------------------------------------
  // the cove's rules while the hero is in it
  // ---------------------------------------------------------------------------------------------
  const orig = {};
  ['terrainVisualHeight', 'resolveObstacleCollisions', 'currentMMOZone', 'onZoneEntered', 'climateTick', 'updateFoliage', 'animate', 'finishPrologue', 'opHuntHere', 'startPrologue'].forEach((k) => { orig[k] = GP[k]; });
  let game = null;                                   // the one game (the world-gen hooks need it)
  const coveOn = () => !!(game && game._cove && game._cove.on);
  const hAt = (x, z) => game._cove.T.at(...g2b(x, z));

  if (window.ChronoWorld && ChronoWorld.WorldGen) {
    const WG = ChronoWorld.WorldGen.prototype;
    const o = { terrainHeight: WG.terrainHeight, blockedAt: WG.blockedAt, waterDepth: WG.waterDepth, zoneAt: WG.zoneAt, campsNear: WG.campsNear };
    WG.terrainHeight = function (x, z) { return coveOn() && x > COVE_X - 400 ? hAt(x, z) : o.terrainHeight.apply(this, arguments); };
    WG.waterDepth = function (x, z) { if (coveOn() && x > COVE_X - 400) return Math.max(0, -hAt(x, z)); return o.waterDepth ? o.waterDepth.apply(this, arguments) : 0; };
    WG.blockedAt = function (x, z) {
      if (coveOn() && x > COVE_X - 400) {
        const h = hAt(x, z); if (h < -1.1) return true;               // wade, never swim
        const e = 1.0, s = Math.max(Math.abs(hAt(x + e, z) - hAt(x - e, z)), Math.abs(hAt(x, z + e) - hAt(x, z - e))) / (2 * e);
        return s > 1.15;                                             // cliffs
      }
      return o.blockedAt.apply(this, arguments);
    };
    if (o.campsNear) WG.campsNear = function (x) { if (coveOn() && x > COVE_X - 400) return []; return o.campsNear.apply(this, arguments); };
  }

  Object.assign(GP, {
    terrainVisualHeight(x, z) {
      if (this._cove && this._cove.on && x > COVE_X - 400) return this._cove.T.at(...g2b(x, z));
      return orig.terrainVisualHeight.apply(this, arguments);
    },
    resolveObstacleCollisions(pos, entityRadius) {
      const r = orig.resolveObstacleCollisions.apply(this, arguments);
      const C = this._cove;
      if (C && C.on && pos.x > COVE_X - 400) {
        const er = entityRadius == null ? 0.55 : entityRadius;
        for (const [cx, cz, cr] of C.blockers) {
          const dx = pos.x - cx, dz = pos.z - cz, m = cr + er, d2 = dx * dx + dz * dz;
          if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; pos.x = cx + dx / d * m; pos.z = cz + dz / d * m; }
        }
      }
      return r;
    },
    currentMMOZone() {
      const z = orig.currentMMOZone.apply(this, arguments);
      if (!this.inCove()) return z;
      const base = (window.MMO && MMO.ZONES || []).find((q) => q.id === 'meadows') || z;
      if (!this._cvZone || this._cvZone._base !== base) this._cvZone = Object.assign(Object.create(base), { name: 'Shipwreck Cove', icon: '⚓', _base: base, _cove: true });
      return this._cvZone;
    },
    onZoneEntered(zone, inTown) {
      if (this.inCove()) {
        const t = document.getElementById('hud-zone-title'); if (t) t.textContent = '⚓ SHIPWRECK COVE';
        const l = document.getElementById('hud-zone-level'); if (l) l.textContent = 'Prologue';
        return undefined;
      }
      return orig.onZoneEntered ? orig.onZoneEntered.apply(this, arguments) : undefined;
    },
    climateTick(dt) {
      if (this.inCove()) { this._climateSlow = 0; this._climateWeak = 0; this._climateVuln = 0; if (this._climate) this._climate.zone = null; return undefined; }
      return orig.climateTick ? orig.climateTick.apply(this, arguments) : undefined;
    },
    updateFoliage(dt) {
      if (this.inCove()) return undefined;                          // no meadow grass on the beach
      return orig.updateFoliage ? orig.updateFoliage.apply(this, arguments) : undefined;
    },
    animate() {
      game = this;
      const C = this._cove;
      // never stranded at the cove's coordinates without the cove (a resumed position, a reload mid-opening)
      const pl = this.player;
      if (pl && pl.pos.x > COVE_X - 400 && !(C && C.on) && !this._cvStarted) { pl.pos.set(0, 0, 6.5); pl.vy = 0; }
      if (C && C.on) {
        C.sea.material.uniforms.uTime.value = performance.now() / 1000;
        if (this.camera) C.skyMesh.position.copy(this.camera.position);
        // keep the world hidden (systems that re-show their meshes) and the cove's lighting in place
        for (let i = 0; i < C.hidden.length; i++) if (C.hidden[i].visible) C.hidden[i].visible = false;
        if (this.scene.background) this.scene.background = null;
        if (C.env && this.scene.environment !== C.env) this.scene.environment = C.env;
        this.cvStory();
      }
      return orig.animate.apply(this, arguments);
    },
  });

  // ---------------------------------------------------------------------------------------------
  // the story
  // ---------------------------------------------------------------------------------------------
  Object.assign(GP, {
    // the opening fight starts in the cove: wake up on the sand, walk to Lyra's signal, then the fight
    startPrologue() {
      game = this;
      const asLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (!window.CR_COVE || asLyra || this._cvStarted) return orig.startPrologue.apply(this, arguments);
      this._cvStarted = true;
      let built = null;
      const ready = () => this.coveBuild().then((C) => { built = C; if (C) { this.coveEnter(WAKE_B[0], WAKE_B[1]); this.cvWake(); } });
      if (this.loadVeil) this.loadVeil('Shipwreck Cove', 'The tide brought you here…', null, { until: ready, untilCap: 25000, cap: 6000, min: 600 });
      else ready();
      // no cove (pack failed): the old opening, in the world
      setTimeout(() => { if (!built && !(this._cove && this._cove.on)) { this._cvStarted = false; window.CR_COVE = false; orig.startPrologue.apply(this, arguments); } }, 26000);
      return undefined;
    },

    cvWake() {
      const p = this.player; if (!p) return;
      const [mx, mz] = MEET;
      p.yaw = Math.atan2(mx - p.pos.x, mz - p.pos.z);
      this.cameraYaw = 0; this.cameraPitch = 0.6454;                   // the camera over the sea, looking up the beach
      this._cvS = { step: 'wake', t: 0 };
      const u = UI();
      setTimeout(() => u.caption && u.caption('PROLOGUE', 'Washed Ashore', 3.4, 'A storm, a wreck, and no memory of either…'), 900);
      setTimeout(() => lyra('Hey! You there, on the sand! Can you stand? Over here, by the light!', 5.5), 4600);
      // the marker where Lyra waits
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.4, 40), new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 7; g.add(beam);
      g.position.set(mx, this._cove.T.at(...g2b(mx, mz)) + 0.05, mz); g.visible = false;
      this._cove.G.add(g); this._cvS.mark = g;
      setTimeout(() => { g.visible = true; const hint = document.body.classList.contains('touch-ui') ? 'Drag to walk to the light' : 'WASD to walk to the light'; if (this.showLootToast) this.showLootToast('✨ ' + hint); }, 5200);
    },

    cvStory() {
      const S = this._cvS; if (!S) return;
      const p = this.player; if (!p) return;
      if (S.step === 'wake' && S.mark) {
        S.mark.children[0].rotation.z += 0.02;
        const d = Math.hypot(p.pos.x - MEET[0], p.pos.z - MEET[1]);
        if (S.mark.visible && d < 2.4) {
          S.step = 'fight';
          S.mark.parent.remove(S.mark);
          lyra("I'm Lyra, keeper of the Rift Gate. That storm wasn't natural… look, the sky over the cliffs! Stay close!", 5);
          setTimeout(() => orig.startPrologue.call(this), 1400);
        }
      }
    },

    // the anchor of the opening fight (mmo_prologue.js reads it): on the beach, facing the cliffs. Ignaroth's
    // rift opens in the sky over the clifftop and the camera (behind the hero) looks in from over the open sea,
    // so nothing comes between it and the fight even when the boss camera pulls far back
    coveFightSpot() {
      if (!this.inCove()) return null;
      return { x: MEET[0], z: MEET[1], dx: 0, dz: -1 };
    },

    // Ignaroth has fled: Lyra opens a way home, a loading screen, then the hunt goes on in Ashenvale
    opHuntHere() {
      if (!this.inCove()) return orig.opHuntHere.apply(this, arguments);
      const p = this.player;
      lyra("It's gone… for now. Hold on, I'll open a way to Ashenvale. My Rift Gate will catch us!", 4.5);
      const P = p.pos.clone().add(V(Math.sin(p.yaw) * 3, 0, Math.cos(p.yaw) * 3));
      if (this.spawnVFXFlipbook) setTimeout(() => this.spawnVFXFlipbook('vortex', P, 4, 2.6, 0x9a6bff), 1200);
      if (this.audio && this.audio.playSpell) setTimeout(() => this.audio.playSpell('warp'), 1200);
      setTimeout(() => {
        const go = () => {
          this.coveLeave();
          this._cvS = null;
          p.pos.set(0, 0, 6.5); p.vy = 0; p.yaw = Math.PI;               // the Rift Gate in town
          if (this.aiAllies) this.aiAllies.forEach((a) => a.pos.copy(p.pos).add(a.offset || V(1.5, 0, 1.5)));
          if (this.updatePropStreaming) this.updatePropStreaming(true);
        };
        if (this.loadVeil) this.loadVeil('Ashenvale', 'Through Lyra\'s rift', go, { cap: 6000, min: 600 }).then(() => orig.opHuntHere.call(this));
        else { go(); orig.opHuntHere.call(this); }
      }, 4200);
      return undefined;
    },
  });
  const WAKE_B = g2b(WAKE[0], WAKE[1]);

  // a hero who reloads mid-cove: the opening state says where they are; the fight restarts in town
  // (the cove itself is not saved as a position)
  window.crCoveTest = function () {
    const g = game; if (!g) return 'no game yet';
    return g.coveBuild().then((C) => { if (!C) return 'pack failed'; g.coveEnter(WAKE_B[0], WAKE_B[1]); return { ms: C.ms, blockers: C.blockers.length, hidden: C.hidden.length }; });
  };
})();
