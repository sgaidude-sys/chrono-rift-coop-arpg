/* Chrono-Rift: basic mob look pass (on for everyone; ?mobfx=off turns it off)
 *
 *  Pulls the low-poly Quaternius mobs (qm/*) toward the painted look of the giants without new art
 *  and at almost no cost on phones (a few lines added to the mob's existing shader, no extra draws):
 *   - grunge: two octaves of noise stuck to the body (object space) break up the flat plastic colour
 *   - weight: darker toward the feet and the underside (fake ambient occlusion)
 *   - grade: the toy-bright colours pulled toward the zone's palette (less saturated)
 *   - rim: a thin zone-tinted edge so mobs still read against the ground
 *
 *  ?mobfx=ab adds a live toggle: CR_MOBFX.set(0|1) flips every mob at once (for side-by-side shots).
 */
(function () {
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const P = ChronoRiftCoOpGame.prototype;
  const mode = new URLSearchParams(location.search).get('mobfx');
  if (mode === 'off') return;

  // The painted rigs use the shared anime shader. Skip the legacy grain,
  // grade and duplicate program for both warm-up and live materials.
  function needsMobGrade(key) {
    return !!key && key.startsWith('qm/') && !key.startsWith('qm/tm_') && !window.hasPaintedCreature?.(key);
  }

  // shared by every mob material: one switch, one zone palette
  const U = {
    uMobFx: { value: 1 },
    uMfxTint: { value: new THREE.Color(0.78, 0.92, 0.70) },      // the zone's colour grade
    uMfxRim: { value: new THREE.Color(0.55, 0.75, 0.45) }        // the zone's rim light
  };
  // per zone: [grade tint, rim colour]
  const ZONE = {
    meadow: [[0.95, 0.92, 0.78], [0.95, 0.85, 0.55]],
    whisperwood: [[0.74, 0.90, 0.68], [0.55, 0.80, 0.50]],
    badlands: [[1.00, 0.78, 0.60], [1.00, 0.50, 0.20]],
    frost: [[0.80, 0.90, 1.00], [0.55, 0.80, 1.00]],
    catacombs: [[0.82, 0.82, 0.90], [0.60, 0.75, 0.70]],
    breach: [[0.85, 0.75, 1.00], [0.70, 0.45, 1.00]],
    infernal: [[1.00, 0.72, 0.62], [1.00, 0.35, 0.15]],
    citadel: [[0.90, 0.86, 0.96], [0.80, 0.65, 1.00]]
  };
  window.CR_MOBFX = {
    U,
    set(v) { U.uMobFx.value = v ? 1 : 0; },
    zone(id) {
      const k = Object.keys(ZONE).find((z) => String(id || '').toLowerCase().indexOf(z) >= 0) || 'whisperwood';
      U.uMfxTint.value.setRGB(...ZONE[k][0]); U.uMfxRim.value.setRGB(...ZONE[k][1]);
    }
  };

  const VERT_HEAD = 'varying vec3 vMfxO; varying vec3 vMfxW; varying vec3 vMfxN;\nuniform float uMfxMinY; uniform float uMfxH;';
  const VERT_BODY = `
  vMfxO = vec3(position.x / uMfxH, (position.y - uMfxMinY) / uMfxH, position.z / uMfxH);
  vMfxW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef TERRAIN_DISPLACE
  vMfxW.y += terrainHeightAt(vMfxW.xz);
  #endif
  vMfxN = normalize(mat3(modelMatrix) * objectNormal);`;
  const FRAG_HEAD = `varying vec3 vMfxO; varying vec3 vMfxW; varying vec3 vMfxN;
uniform float uMobFx; uniform vec3 uMfxTint; uniform vec3 uMfxRim;
float mfxH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mfxN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mfxH(i), mfxH(i + vec3(1,0,0)), f.x), mix(mfxH(i + vec3(0,1,0)), mfxH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mfxH(i + vec3(0,0,1)), mfxH(i + vec3(1,0,1)), f.x), mix(mfxH(i + vec3(0,1,1)), mfxH(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
  const FRAG_BODY = `
  if (uMobFx > 0.0) {
    vec3 c = gl_FragColor.rgb;
    // grunge: blotches plus fine grain, stuck to the body so it moves with it
    float n = mfxN(vMfxO * 6.0) * 0.6 + mfxN(vMfxO * 22.0) * 0.4;
    c *= 0.80 + 0.36 * n;
    // weight: the lower third and the underside darken
    float h = clamp(vMfxO.y, 0.0, 1.0);
    vec3 N = normalize(vMfxN);
    c *= mix(0.58, 1.0, smoothstep(0.0, 0.5, h)) * mix(0.75, 1.0, smoothstep(-0.6, 0.2, N.y));
    // grade: less toy-bright, toward the zone's palette
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, vec3(l) * uMfxTint * 1.12, 0.38);
    c = (c - 0.5) * 1.08 + 0.5;
    // rim: a thin tinted edge
    vec3 V = normalize(cameraPosition - vMfxW);
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    c += uMfxRim * rim * 0.42;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, max(c, 0.0), uMobFx);
  }`;

  function patch(mat, minY, hgt) {
    if (!mat || mat.userData.mobfx || mat.isShaderMaterial) return;
    mat.userData.mobfx = true;
    const prev = mat.onBeforeCompile;
    const own = { uMfxMinY: { value: minY }, uMfxH: { value: Math.max(0.05, hgt) } };
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
        .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
        .replace('#include <dithering_fragment>', FRAG_BODY + '\n#include <dithering_fragment>');
    };
    const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
    mat.customProgramCacheKey = () => 'mobfx1|' + (prevKey ? prevKey() : '');
    mat.needsUpdate = true;
  }

  // the pass makes one new shader per kind of mob material (vertex colours, texture, ...): compile them
  // after the hero pick, behind "Entering Ashenvale", not when the first camp walks into view (on a
  // phone a first-use compile is a visible hitch)
  //  (there are only two kinds today, skinned with and without a texture; the models arrive over the first
  //  seconds, so it looks again each second for the first minute and compiles any kind it hasn't yet)
  P.mobfxPrewarm = function () {
    if (this._mfxWarm) return;
    if (window.CR_PICKING && !window.CR_PICK_CLS && window.CR_PICKED) {
      if (!this._mfxWarmWait) { this._mfxWarmWait = true; window.CR_PICKED.then(() => setTimeout(() => this.mobfxPrewarm(), 120)); }
      return;
    }
    const r = this.renderer; if (!r || !this.camera || !this.modelCache) return;
    this._mfxWarmT0 = this._mfxWarmT0 || performance.now();
    if (performance.now() - this._mfxWarmT0 > 60000) this._mfxWarm = true;
    try {
      const tmp = new THREE.Scene(), seen = this._mfxSeen || (this._mfxSeen = {});
      Object.keys(this.modelCache).forEach((k) => {
        if (!needsMobGrade(k)) return;
        this.modelCache[k].traverse((o) => {
          if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
          const mt = o.material, vk = [o.isSkinnedMesh, !!mt.map, !!mt.vertexColors, mt.type].join('|');
          if (seen[vk]) return; seen[vk] = true;
          const c = mt.clone(); patch(c, 0, 1);
          const mm = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, c) : new THREE.Mesh(o.geometry, c);
          if (o.isSkinnedMesh) mm.bind(o.skeleton, o.bindMatrix);
          mm.frustumCulled = false; tmp.add(mm);
        });
      });
      if (tmp.children.length) { if (r.compileAsync) r.compileAsync(tmp, this.camera).catch(() => {}); else r.compile(tmp, this.camera); }
      this._mfxWarmN = (this._mfxWarmN || 0) + tmp.children.length;
    } catch (e) { /* compiles on first sight instead */ }
  };

  const orig = { upgradeEntityToGLB: P.upgradeEntityToGLB, updateMMOWorld: P.updateMMOWorld };
  P.patchMobSurface = function (m, modelKey) {
    if (!needsMobGrade(modelKey)) return;
    const data = this.modelCache[modelKey]?.userData;
    patch(m, data?.minY || 0, data?.rawHeight || 1);
  };
  P.upgradeEntityToGLB = function (entity, modelKey) {
    const r = orig.upgradeEntityToGLB.apply(this, arguments);
    if (entity.glbNode && entity !== this.player) {
      (entity.materials || []).forEach(m => this.patchMobSurface(m, modelKey));
    }
    return r;
  };
  P.updateMMOWorld = function (dt) {
    orig.updateMMOWorld.apply(this, arguments);
    this._mfxT = (this._mfxT || 0) - dt;
    if (this._mfxT <= 0 && this.currentMMOZone) {
      this._mfxT = 1;
      if (!this._mfxWarm && this.isInWorld && !this.inCove?.()) this.mobfxPrewarm();
      const z = this.currentMMOZone();
      if (z && z.id !== this._mfxZone) { this._mfxZone = z.id; CR_MOBFX.zone(z.id); }
    }
  };
})();
