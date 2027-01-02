/* =============================================================================
 * CHRONO-RIFT  -  RUINS, STANDING ROCK AND BONES  (Catacombs, Badlands and wherever their props are used)
 *
 *  Models: tools/ruins.py (no textures: the game's scanned rock is projected onto them here, one shader for all).
 *   - the streamed props 'pillar', 'cactus', 'grave', 'bones' and 'mesa' become sculpted variants
 *   - the zone bosses fight somewhere: Gronk in a fallen chapel, Skullcrusher in his war camp
 *   - the streamed pieces have two lighter versions each (tools/ruin_lods.cjs) for further off and for the shadow map;
 *     ?ruinlod=off draws every one whole
 *  ?ruins=old keeps the previous props and rings.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined' || new URLSearchParams(location.search).get('ruins') === 'old') return;
  const GP = ChronoRiftCoOpGame.prototype, V = (x, y, z) => new THREE.Vector3(x, y, z), S = { P: null, loading: false, mat: null, arenas: {} };
  const SETS = { pillar: ['column0', 'fallen', 'column1', 'column2'], cactus: ['saguaro0', 'saguaro1', 'saguaro2'], grave: ['grave0', 'grave1', 'grave2'], bones: ['ribs'], mesa: ['mesa0', 'mesa1'], icespike: ['ice0', 'ice1', 'ice2'], crystal: ['rift0', 'rift1', 'rift2'], pylon: ['mono1', 'mono0'], lavarock: ['obsid1', 'obsid0'] };
  const SMALL = { icespike: .55, crystal: .5, pylon: .72, lavarock: .42 };                // the same pieces stand taller round an arena
  // how a piece of the second set is read: its light or ice takes the instance colour (a), or its stone does; snow on top; brass
  const KIND = (k) => /^(ice|ridge)/.test(k) ? [1, 1, -1] : /^crag/.test(k) ? [0, 1, 0] : /^gear/.test(k) ? [0, 0, 1] : /^dial/.test(k) ? [1, 0, .5] : /^rift/.test(k) ? [1, 0, -1] : /^(mono|obsid)/.test(k) ? [1, 0, 0] : /^(horn|scorch)/.test(k) ? [0, 0, 0] : null;
  const TINT = { default: { pillar: 0xa39c8c, grave: 0x8d8c86, bones: 0xffffff, cactus: 0xffffff, mesa: 0xb5714a }, catacombs: { pillar: 0x8f938c, grave: 0x83867f }, badlands: { pillar: 0xb98a62, mesa: 0xb26a43, grave: 0xb08a66 }, infernal: { pillar: 0x5a4a46, mesa: 0x54403a }, frostpeak: { pillar: 0xa2b0be, icespike: 0x8fc4e6, crystal: 0x8fc4e6 }, breach: { pillar: 0x7d7f9c, crystal: 0x7a5cf0, pylon: 0x58c8e6 }, citadel: { pillar: 0xa79dbd, crystal: 0xb27cf0, pylon: 0xe6b25a } };
  Object.assign(TINT.default, { icespike: 0x8fc4e6, crystal: 0x6f8df2, pylon: 0x58c8e6, lavarock: 0xff6a1e }); Object.assign(TINT.infernal, { crystal: 0xff5a24, lavarock: 0xff6a1e }); TINT.catacombs.crystal = 0x3fcf96;
  const OWN = { catacombs: 1, badlands: 1, frostpeak: 1, breach: 1, infernal: 1, meadows: 1, whisperwood: 1 };
  const SITES = [{ id: 'lake', zone: 'frostpeak', at: 'worldBossPos', R: 30.5 }, { id: 'abyss', zone: 'infernal', at: 'worldBossPos', R: 31 }, { id: 'clock', zone: 'citadel', at: 'bossPos', R: 27 }];
  // piece(g, 'ice0', colour, n): one sculpted piece for a fight to use as it likes (placed at its own height)
  function piece(g, k, col, n = 1) { if (!S.P || !S.P[k]) return new THREE.Object3D(); const M = material(g, k), im = new THREE.InstancedMesh(S.P[k], PM[k] || (PM[k] = free(M)), n), C = new THREE.Color(col), I = new THREE.Matrix4(); for (let i = 0; i < n; i++) { im.setMatrixAt(i, I); im.setColorAt(i, C); } im.frustumCulled = false; im.castShadow = im.receiveShadow = true; return im; }
  const PM = {}, free = (M) => { const m = M.clone(); m.onBeforeCompile = M.onBeforeCompile; m.defines = Object.assign({}, M.defines); m.userData = { noTerrain: true }; m.customProgramCacheKey = () => M.customProgramCacheKey() + 'f'; return m; };
  // Both stone programs otherwise arrive mid-way through the first town draw.
  // Link the *instanced, coloured* permutations without loading either GLB.
  function stage(g, queue) {
    if (S.failed || S.swapped) return;
    for (const key of ['column0', 'ice0']) {
      const mat = material(g, key);
      if (!mat) continue;
      const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, 1);
      mesh.setColorAt(0, new THREE.Color(0xffffff));
      mesh.receiveShadow = true;
      queue.push(mesh); // prelink only, never added to the world or drawn
    }
  }
  window.CR_RUINS = { owns: (z) => !!(z && OWN[z.id]), state: S, piece, stage };

  const NOISE = `
    float rh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float rn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y), mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z); }
    vec3 rtri(sampler2D t, vec3 p, vec3 n, float s){ vec3 a = pow(abs(n), vec3(4.)); a /= a.x + a.y + a.z; return pow(texture2D(t, p.zy * s).rgb * a.x + texture2D(t, p.xz * s + .4).rgb * a.y + texture2D(t, p.xy * s + .7).rgb * a.z, vec3(2.2)); }`;
  const VARY = 'varying vec3 vRp; varying vec3 vRn; varying vec3 vRc; varying float vRk; varying vec4 vRq;';
  const MATS = {}, U2 = { uTime: { value: 0 } };
  function material(g, k) {
    const K = k ? KIND(k) : null, mk = K ? K.join() : 'old'; if (MATS[mk]) return MATS[mk]; const GU = g.groundUniforms || {}, rock = GU.uRealRock && GU.uRealRock.value; if (!rock) return null;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, metalness: 0, side: THREE.FrontSide });
    m.customProgramCacheKey = () => (K ? 'cr-ruins-b2' : 'cr-ruins-a2'); if (K) m.defines = Object.assign({}, m.defines, { SET2: 1 });
    m.onBeforeCompile = (sh) => {
      if (window.injectTerrain) window.injectTerrain(sh, m); sh.uniforms.uRock = { value: rock }; sh.uniforms.uKind = { value: V(...(K || [0, 0, 0])) }; sh.uniforms.uTime2 = U2.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCo;\n' + VARY)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vRc = aCo; vRn = normal; vRp = position; vRk = 1.; vRq = vec4(1., 0., 0., 1.);
          #ifdef USE_INSTANCING
            vRk = length(instanceMatrix[0].xyz); vRq = vec4(instanceMatrix[0].xz / vRk, 0., position.y); vRp = position * vRk + fract(instanceMatrix[3].xyz * .137) * 19.;
          #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRock;\n' + VARY + NOISE + 'uniform vec3 uKind; uniform float uTime2; float gMo, gBo, gWo, gCl, gCa, gSp, gIc, gGl; vec3 gEm;')
        .replace('#include <color_fragment>', `
          #ifdef USE_COLOR
            vec3 base = vColor;
          #else
            vec3 base = vec3(.4);
          #endif
          vec3 rN = normalize(vRn); float b = vRc.b; gBo = step(.1, b) * step(b, .3); gWo = step(.3, b) * step(b, .5); gCl = step(.5, b) * step(b, .7); gCa = step(.7, b) * step(b, .9); gSp = step(.9, b); gIc = gGl = 0.; gEm = vec3(0.); vec3 acc = base;
          #ifdef SET2
            gGl = smoothstep(.45, .85, b); gIc = step(.03, b) * step(b, .1) * step(uKind.z, -.5); gBo = gWo = gCl = gCa = gSp = 0.; base = mix(base, mix(vec3(.17, .175, .20), base, .05), uKind.x); if (uKind.y > .5 && uKind.x > .5) base = vec3(.27, .30, .35);
          #endif
          vec3 rkA = rtri(uRock, vRp, rN, .30), r2 = rtri(uRock, vRp + 3., rN, 1.15); float g1 = dot(rkA, vec3(.3,.59,.11)), g2 = dot(r2, vec3(.3,.59,.11)), big = rn(vRp * .55), fine = rn(vRp * 19.);
          // stone: the zone's colour, broken up by the scan, by beds of darker rock and by streaks of water
          float hue = rn(vec3(vRp.x * .22, vRp.y * 1.15 + big * .9, vRp.z * .22));
          vec3 st = base * (.42 + 1.7 * (g1 * .62 + g2 * .58)) * (.80 + .36 * big); st = mix(st, st * vec3(1.16, .92, .78), smoothstep(.52, .72, hue) * .55); st = mix(st, st * vec3(.72, .74, .78), smoothstep(.42, .26, hue) * .5);
          st *= 1. - .30 * smoothstep(.55, .85, rn(vec3(vRp.x * 1.7, vRp.y * .16, vRp.z * 1.7))) * (1. - abs(rN.y));
          float grey = 1. - smoothstep(.02, .10, base.r - base.b); gMo = smoothstep(.22, .62, vRc.g + (rn(vRp * 7.) - .5) * .5 + (g2 - .25) * .5);
          vec3 moss = mix(vec3(.040,.060,.022), vec3(.115,.140,.050), rn(vRp * 5.3) * .7 + fine * .4), dust = base * vec3(1.35, 1.22, 1.) * (.62 + .3 * fine);
          float cold = smoothstep(.60, .66, base.g) * smoothstep(.05, .075, base.b - base.r);
          #ifdef SET2
            gMo = 0.;
          #endif
          st = mix(st, mix(dust, mix(moss, vec3(.78, .84, .92) * (.86 + .16 * fine), cold), grey), gMo * mix(.45, .85 + .1 * cold, grey));
          vec3 bn = mix(vec3(.50,.42,.29), vec3(.72,.65,.50), rn(vRp * vec3(6., 2.2, 6.))) * (.72 + .4 * fine); bn = mix(bn, vec3(.24,.17,.10), smoothstep(.55, .8, rn(vRp * 2.3 + 4.)) * .55); bn *= mix(vec3(.55,.42,.30), vec3(1.), smoothstep(.15, .8, vRc.r));
          float gr = rn(vec3(vRp.x * 17., vRp.y * 1.3, vRp.z * 17.)); vec3 wd = mix(vec3(.105,.070,.045), vec3(.27,.195,.13), gr) * (.7 + .5 * rn(vRp * 2.));
          vec3 cl = mix(vec3(.19,.030,.022), vec3(.33,.065,.036), rn(vRp * 1.6)) * (.7 + .32 * rn(vec3(vRp.x * 60., vRp.y * 3., 1.)) + .22 * rn(vec3(vRp.x * 3., vRp.y * 60., 2.))); cl = mix(cl, vec3(.13,.085,.055), smoothstep(.5, .85, rn(vRp * 2.7 + 9.)) * .6);
          vec3 ca = mix(vec3(.075,.115,.045), vec3(.185,.225,.098), vRc.r) * (.75 + .4 * rn(vRp * 3.) + .12 * fine); ca = mix(ca, vec3(.23,.21,.10), smoothstep(.62, .85, rn(vRp * 1.3 + 2.)) * .5); ca = mix(ca, vec3(.25,.19,.115) * (.6 + .6 * fine), gMo * .9);
          #ifdef SET2
            st = mix(st, base * vec3(.80, .66, .47) * (.55 + .55 * g2 + .3 * fine), uKind.z * step(uKind.x, .5)); st = mix(st, vec3(.12, .20, .17) * (.7 + .6 * fine), uKind.z * step(uKind.x, .5) * smoothstep(.62, .8, rn(vRp * 1.9 + 3.)) * (1. - vRc.r * .6));   // brass gone green in the hollows
            if (gIc > .5) {
              // a crystal is seen into: two sheets of flaws below the face slide against each other, edges and tips hold the light
              vec3 wv = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), ov = vec3(dot(wv.xz, vRq.xy), wv.y, dot(wv.xz, vec2(-vRq.y, vRq.x))); float fr = 1. - abs(dot(ov, rN));
              vec3 q1 = vRp - ov * .22, q2 = vRp - ov * .65; float f1 = abs(rn(q1 * vec3(2.1, 1.1, 2.1) + 5.) - .5), f2 = abs(rn(q2 * vec3(1.3, .8, 1.3) + 11.) - .5), cloud = rn(q2 * 1.1) * .6 + rn(q1 * 3.1) * .4;
              float flaw = smoothstep(.035, 0., f1) * .8 + smoothstep(.05, 0., f2) * .45;
              vec3 deep = acc * acc * .42, lite = mix(acc, vec3(1.), .42); st = mix(deep, acc * .85, smoothstep(.2, .8, cloud) * .7 + vRc.r * .28); st = mix(st, lite, clamp(flaw * .6 + pow(fr, 3.) * .55 + smoothstep(.72, 1., vRc.r) * .30, 0., 1.)); st *= .85 + .2 * fine;
              gEm = acc * acc * (.10 + .24 * vRc.r * cloud) * mix(1., .25, uKind.y);
            }
            float sno = uKind.y * smoothstep(.25, .6, vRc.g + (fine - .5) * .25 + (rn(vRp * 3.) - .5) * .35); gMo *= 1. - uKind.y; st = mix(st, vec3(.80, .86, .94) * (.86 + .16 * fine), sno); gIc *= 1. - sno;
            st = mix(st, acc * .5, gGl); gEm += acc * gGl * (.85 + .25 * sin(uTime2 * 1.1 + vRp.y * 1.4)) * .9;
          #endif
          vec3 al = mix(mix(mix(mix(mix(st, bn, gBo), wd, gWo), cl, gCl), ca, gCa), vec3(.52,.44,.29), gSp);
          al *= mix(mix(.30, 1.08, vRc.r), 1., max(gCa * .55, gSp)); diffuseColor.rgb = al * (.55 + .45 * smoothstep(-.9, .1, rN.y + .2));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.93, .62, max(gBo * .7, gCa)), .16 + .25 * rn(vRp * 6.), gIc); if (uKind.z > .9) roughnessFactor = .5;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEm;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float kk = (1. - max(gCa, max(gCl, gSp))) * (1. - .9 * gIc); vec3 q = vRp * mix(vec3(8.), vec3(15., 1.6, 15.), gWo); float e = .35, h = rn(q) + .5 * rn(q * 2.7); vec3 gr3 = vec3(rn(q + vec3(e,0,0)) + .5 * rn((q + vec3(e,0,0)) * 2.7) - h, rn(q + vec3(0,e,0)) + .5 * rn((q + vec3(0,e,0)) * 2.7) - h, rn(q + vec3(0,0,e)) + .5 * rn((q + vec3(0,0,e)) * 2.7) - h);
            normal = normalize(normal - (viewMatrix * vec4(gr3, 0.)).xyz * .75 * kk * mix(1., .4, gBo)); }`);
    };
    g.patchOccluderMaterial && g.patchOccluderMaterial(m);               // whatever stands between the camera and the hero opens up
    return (MATS[mk] = m);
  }

  function load(g) {
    if (S.P || S.loading) return; S.loading = true; const L = g.loader || (THREE.GLTFLoader ? new THREE.GLTFLoader() : null); if (!L) return;
    L.load('assets/models/props/ruins.glb?v=1', (gl) => L.load('assets/models/props/ruins2.glb?v=1', (gl2) => {
      const P = {}; gl.scene.add(gl2.scene); gl.scene.updateMatrixWorld(true);
      gl.scene.traverse((o) => { if (!o.isMesh) return; const G = o.geometry, A = G.attributes, n = A.position.count, f = new Float32Array(n * 3), w = new Int8Array(n * 4), c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { f[i * 3] = A.position.getX(i) / 2048; f[i * 3 + 1] = A.position.getY(i) / 2048; f[i * 3 + 2] = A.position.getZ(i) / 2048; w[i * 4] = A.normal.getX(i) * 127; w[i * 4 + 1] = A.normal.getY(i) * 127; w[i * 4 + 2] = A.normal.getZ(i) * 127; c[i * 4] = A.color.getX(i) * 255; c[i * 4 + 1] = A.color.getY(i) * 255; c[i * 4 + 2] = A.color.getZ(i) * 255; } G.setAttribute('position', new THREE.BufferAttribute(f, 3)); G.setAttribute('normal', new THREE.BufferAttribute(w, 4, true)); G.setAttribute('aCo', new THREE.BufferAttribute(c, 4, true)); G.deleteAttribute('color'); G.computeBoundingBox(); G.computeBoundingSphere(); P[o.name] = G; });
      S.P = P; S.loading = false;
    }, undefined, bad), undefined, bad); function bad() { S.loading = false; S.failed = true; }
  }

  function small(k, s) { const G = S.P[k]; if (s === 1) return G; const a = G.attributes.position.array, b = new Float32Array(a.length), N = new THREE.BufferGeometry(); for (let i = 0; i < a.length; i++) b[i] = a[i] * s; N.index = G.index; for (const n in G.attributes) N.setAttribute(n, G.attributes[n]); N.setAttribute('position', new THREE.BufferAttribute(b, 3)); N.computeBoundingBox(); N.computeBoundingSphere(); return N; }
  // ---- the streamed props
  function swap(g) {
    const M = material(g); if (!M || !g.propInst || !g.propVariants && !g._envm) return false; const T = g.propTintTables(), PV = g.propVariants || (g.propVariants = {});
    for (const z of Object.keys(TINT)) { const D = z === 'default' ? T.def : (T.byZone[z] || (T.byZone[z] = {})); Object.assign(D, TINT[z]); }
    for (const t of Object.keys(SETS)) {
      PV[t] = SETS[t].map((k) => { const key = 'ru_' + t + k, i = new THREE.InstancedMesh(small(k, SMALL[t] || 1), KIND(k) ? material(g, k) : M, 420); i.setColorAt(0, new THREE.Color(1, 1, 1)); i.count = 0; i.frustumCulled = false; i.castShadow = g.gfxQuality !== 'low'; i.userData.envShadow = true; i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.scene.add(i); g.propInst[key] = i; return key; });
      const old = g.propInst[t]; if (old) { g.scene.remove(old); delete g.propInst[t]; }
    }
    g._propChunkKey = ''; g._chunkCache && g._chunkCache.clear && g._chunkCache.clear(); g.updatePropStreaming && g.updatePropStreaming(true); return true;
  }
  // ---- lighter versions: triangle lists over the piece's own vertices
  function loadLods(g) {
    if (S.lods || new URLSearchParams(location.search).get('ruinlod') === 'off') return; S.lods = {};
    new THREE.FileLoader().setResponseType('arraybuffer').load('assets/models/props/ruin_lods.bin?v=1', (buf) => {
      try {
        const D = new DataView(buf), H = []; let o = 2, total = 0;
        for (let n = D.getUint16(0, true); n--;) { const l = D.getUint8(o), h = { k: String.fromCharCode(...new Uint8Array(buf, o + 1, l)), L: [] }; o += 1 + l; h.v = D.getUint16(o, true); h.i = D.getUint32(o + 2, true); o += 6; for (let j = 0; j < 2; j++, o += 6) { const c = D.getUint32(o + 2, true); h.L.push({ e: D.getUint16(o, true) / 1000, c }); total += c; } H.push(h); }
        if (o + total * 2 !== buf.byteLength) throw Error('size');
        const lo = new Uint8Array(buf, o, total), hi = new Uint8Array(buf, o + total, total); let at = 0;
        for (const h of H) { for (const l of h.L) { const I = l.I = new Uint16Array(l.c); let a = 0; for (let i = 0; i < l.c; i++, at++) { const z = lo[at] | hi[at] << 8; a += z >> 1 ^ -(z & 1); if (a < 0 || a >= h.v) throw Error('index'); I[i] = a; } } S.lods[h.k] = h; }
        for (const t of Object.keys(SETS)) for (const k of SETS[t]) lighten(g, 'ru_' + t + k, S.lods[k], SMALL[t] || 1, t === 'mesa');
        g._propVisSig = null;
      } catch (e) { console.warn('[ruins] no lighter versions', e); }
    });
  }
  function lighten(g, key, h, s, big) {
    const inst = g.propInst[key], G = inst && inst.geometry; if (!h || !G || inst.treeBatches || !G.index || G.index.count !== h.i || G.attributes.position.count !== h.v || !g.cullPropChunks) return;
    const geo = h.L.map((l) => { const N = new THREE.BufferGeometry(); for (const n in G.attributes) N.setAttribute(n, G.attributes[n]); N.setIndex(new THREE.BufferAttribute(l.I, 1)); N.boundingBox = G.boundingBox; N.boundingSphere = G.boundingSphere; return N; }), cast = inst.castShadow, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const add = (G2) => { const m = new THREE.InstancedMesh(G2, inst.material, inst.instanceMatrix.count); m.setColorAt(0, new THREE.Color()); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; inst.add(m); return m; };
    const mid = add(geo[0]), far = add(geo[1]); mid.castShadow = cast; far.castShadow = false;
    const B = [inst, mid, far]; B.bands = [clamp(h.L[0].e * s * 1700, 14, big ? 70 : 32), clamp(h.L[1].e * s * 1700, 0, big ? 170 : 90)];
    if (cast) {                                                          // the near pieces cast through the middle version: no edge in a shadow map is finer than that
      const sh = new THREE.InstancedMesh(geo[0], inst.material, 1); sh.instanceMatrix = inst.instanceMatrix; sh.instanceColor = inst.instanceColor; sh.count = 0; sh.frustumCulled = false; sh.castShadow = true;
      let n = 0; sh.onBeforeRender = () => { n = sh.count; sh.count = 0; }; sh.onAfterRender = () => { sh.count = n; };   // only the shadow pass, which calls neither, draws it
      inst.castShadow = false; inst.add(sh); B.shade = sh;
    }
    inst.treeBatches = B;
  }
  const key0 = GP.propKeyFor;
  GP.propKeyFor = function (p) {                                        // picked by where it stands: the ring round a site is not seven times the same column
    const v = SETS[p.t] && this.propVariants && this.propVariants[p.t]; if (v) { const h = Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453; return v[Math.floor((h - Math.floor(h)) * v.length)]; }
    return key0 ? key0.apply(this, arguments) : p.t;
  };

  // ---- where the zone bosses fight
  function rng(s) { return () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296); }
  function arena(g, z) {
    const M = material(g); if (!M) return null; const cx = z.bossPos[0], cz = z.bossPos[1], R = z.R || 24, r = rng(Math.round(cx * 7 + cz * 13) >>> 0), wg = g.worldGen, obs = g.worldObstacles || (g.worldObstacles = []); let entry = 1.57, best = 1e9;
    if (wg && wg.roadDist) for (let a = 0; a < 6.28; a += .09) { const d = wg.roadDist(cx + Math.cos(a) * (R + 4), cz + Math.sin(a) * (R + 4)); if (d < best) { best = d; entry = a; } }
    const W = (a) => Math.atan2(Math.sin(a), Math.cos(a)), L = {}, fungi = [], base = new THREE.Color((TINT[z.id] || TINT.default).pillar || 0xffffff), fires = [];
    const put = (k, a, d, s, face, o = {}) => { const x = cx + Math.cos(a) * d, zz = cz + Math.sin(a) * d; (L[k] || (L[k] = [])).push({ x, z: zz, s, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) + face, lx: o.lx || 0, lz: o.lz || 0, y: o.y || 0, c: o.c }); if (o.r) obs.push({ x, z: zz, r: o.r }); };
    if (z.id === 'catacombs') {
      // a chapel with its roof gone: the way in is its great arch, the rest is standing wall, columns and graves
      put('arch', entry, R + 1.5, 1.12, 0); for (const s of [-1, 1]) { const x = cx + Math.cos(entry) * (R + 1.5) - Math.sin(entry) * s * 3.3, q = cz + Math.sin(entry) * (R + 1.5) + Math.cos(entry) * s * 3.3; obs.push({ x, z: q, r: 1.2 }); }
      for (let i = 1; i < 14; i++) {
        const a = entry + i / 14 * 6.2832, k = i % 4;
        if (k === 2) { put('arch', a, R + 2.5, 1 + r() * .15, (r() - .5) * .2); for (const s of [-1, 1]) obs.push({ x: cx + Math.cos(a) * (R + 2.5) - Math.sin(a) * s * 3, z: cz + Math.sin(a) * (R + 2.5) + Math.cos(a) * s * 3, r: 1.2 }); }
        else if (k === 0) { put('wall', a, R + 2.2, .92 + r() * .25, (r() - .5) * .25 + (r() < .5 ? Math.PI : 0)); for (const s of [-1.9, 0, 1.9]) obs.push({ x: cx + Math.cos(a) * (R + 2.2) - Math.sin(a) * s, z: cz + Math.sin(a) * (R + 2.2) + Math.cos(a) * s, r: 1.15 }); }
        else put(['column0', 'column2', 'column1'][(i * 7) % 3], a, R + .6 + r() * 1.6, 1.25 + r() * .25, r() * 6, { r: .95, lx: (r() - .5) * .08, lz: (r() - .5) * .08 });
        if (k === 1 || r() < .3) put('fallen', a + .13, R + 2.6 + r() * 2, 1.05 + r() * .25, r() * 6);
      }
      for (let i = 0; i < 15; i++) { const a = entry + .5 + r() * 5.2; put('grave' + (i % 3), a, R + 5.5 + r() * 6, .95 + r() * .35, (r() - .5) * .5, { lx: (r() - .5) * .16, lz: (r() - .5) * .2 }); }
      for (const o of [-.27, .27, 1.7, 3.14, 4.5]) { const a = entry + o; put('brazier', a, R - .8, 1, 0, { r: .9 }); fires.push([cx + Math.cos(a) * (R - .8), cz + Math.sin(a) * (R - .8), 1.5]); }
    } else if (z.id === 'meadows') {
      // an old rotunda the Mycelord has moved into: his toadstools have pushed up between its columns, and higher than them
      const st = 0xb9b49f; put('arch', entry, R + 1.2, 1.15, 0, { c: st }); for (const s of [-1, 1]) obs.push({ x: cx + Math.cos(entry) * (R + 1.2) - Math.sin(entry) * s * 3.4, z: cz + Math.sin(entry) * (R + 1.2) + Math.cos(entry) * s * 3.4, r: 1.2 });
      for (let i = 1; i < 16; i++) {
        const a = entry + i / 16 * 6.2832, k = i % 4;
        if (k === 0) { put('wall', a, R + 2, .95 + r() * .2, (r() - .5) * .2, { c: st }); for (const s of [-1.9, 0, 1.9]) obs.push({ x: cx + Math.cos(a) * (R + 2) - Math.sin(a) * s, z: cz + Math.sin(a) * (R + 2) + Math.cos(a) * s, r: 1.15 }); }
        else if (k === 2) { const h = (Math.sin(a) > .3 ? 2.2 : 6.2) + r() * (Math.sin(a) > .3 ? .8 : 3.4), x = cx + Math.cos(a) * (R + 2.6), q = cz + Math.sin(a) * (R + 2.6); fungi.push([x, q, h, h * (.4 + r() * .1), r() * 6]); obs.push({ x, z: q, r: 1.3 }); for (let j = 0; j < 3; j++) { const b = r() * 6.28, h2 = 1.1 + r() * 2.2; fungi.push([x + Math.cos(b) * (2.2 + r()), q + Math.sin(b) * (2.2 + r()), h2, h2 * (.42 + r() * .14), r() * 6]); } }
        else { put(['column0', 'column2', 'column1'][(i * 7) % 3], a, R + .5 + r(), 1.3 + r() * .2, r() * 6, { r: .95, c: st, lx: (r() - .5) * .1, lz: (r() - .5) * .1 }); if (r() < .5) put('fallen', a + .15, R + 3.5 + r() * 2, 1.05 + r() * .2, r() * 6, { c: st }); }
      }
      for (let i = 0; i < 26; i++) { const a = entry + .35 + i / 26 * 5.6, d = R - .6 + r() * 7, h = .35 + r() * r() * 1.1; fungi.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d, h, h * (.45 + r() * .2), r() * 6]); }
    } else if (z.id === 'whisperwood') {
      // a ring of standing stones the forest has taken back: cut signs that still hold a little moonlight, crags and rot behind them
      const li = 0x4fae86, gr = 0x59604f; for (const s of [-1, 1]) { put('mono0', entry + s * .24, R + .6, 1.65, s * .12, { r: 2, c: li }); put('mono1', entry + s * .42, R + 1.4, 1.25, s * .3, { r: 1.6, c: li, lz: s * .06 }); }
      for (let i = 0; i < 13; i++) { const a = entry + .66 + i / 12 * 4.96, k = i % 3; if (k !== 1) put('mono' + (i & 1), a, R + .8 + r(), 1.2 + r() * .45, (r() - .5) * .3, { r: 1.7, c: li, lx: (r() - .5) * .14, lz: (r() - .5) * .14 }); else { put('scorch0', a, R + 3 + r(), 1.1 + r() * .4, r() * 6, { r: 2.9, c: gr }); } if (r() < .7) { const x = cx + Math.cos(a + .1) * (R + 1.4), q = cz + Math.sin(a + .1) * (R + 1.4), h = 1.4 + r() * 2.4; fungi.push([x, q, h, h * .46, r() * 6]); fungi.push([x + 1.1, q + .7, h * .5, h * .27, r() * 6]); } }
      for (let i = 0; i < 9; i++) { const a = entry + .5 + i / 9 * 5.4 + r() * .3; put('scorch0', a, R + 9 + r() * 8, 1.5 + r() * 1.1, r() * 6, { r: 3.6, c: gr }); }
      for (let i = 0; i < 22; i++) { const a = entry + .35 + i / 22 * 5.6, d = R - .4 + r() * 6, h = .3 + r() * r() * .9; fungi.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d, h, h * (.45 + r() * .2), r() * 6]); }
    } else if (z.id === 'abyss') {
      // the pit the Leviathan came up through: a crown of glass claws leaning over it, rift crystal between them
      const li = 0xa050ff; for (let i = 0; i < 22; i++) { const a = entry + .3 + i / 21 * 5.68, k = i % 3; if (k === 1) put('rift' + (i % 2 ? 2 : 0), a, R + 1.6 + r() * 1.5, 1.2 + r() * .7, r() * 6, { r: 2, c: 0x7a3cf0 }); else put('obsid' + (i % 2), a, R + .6 + r() * 1.6, 1.7 + r() * .7, -Math.PI * .5 + (r() - .5) * .5, { r: 2, c: li }); }
      for (let i = 0; i < 14; i++) { const a = entry + .45 + i / 14 * 5.4 + r() * .2; put(i % 3 ? 'scorch0' : 'obsid0', a, R + 8 + r() * 10, 2 + r() * 1.4, r() * 6, { r: 3.4, c: i % 3 ? 0x3e3236 : li }); }
    } else if (z.id === 'clock') {
      // the great clock, stopped: twelve pillars for the hours, its wheels where they fell
      for (let i = 0; i < 12; i++) { const a = entry + .262 + i / 12 * 6.2832; put('dial', a, R, 1.45, 0, { r: 1.35, c: 0xffb964 }); if (i % 3 !== 2 && i !== 11) put(i % 2 ? 'gear0' : 'gear1', a + .26, R + 3.2 + r() * 1.5, 1.25 + r() * .5, (r() - .5) * .7, { r: 2.4, c: 0x74592f, lx: (r() - .5) * .5, lz: r() * 3, y: -.8 }); }
      for (let i = 0; i < 12; i++) { const a = entry + .4 + i / 12 * 5.5 + r() * .2, k = i % 3; put(k === 0 ? 'gear0' : k === 1 ? 'column2' : 'rift2', a, R + 8 + r() * 9, k === 0 ? 2 + r() : 1.7 + r() * .7, r() * 6, { r: 3, c: k === 0 ? 0x74592f : k === 1 ? 0xa79dbd : 0xb27cf0, lx: k === 0 ? (r() - .5) * .8 : 0, y: k === 0 ? -1.2 : 0 }); }
    } else if (z.id === 'frostpeak' || z.id === 'lake') {
      // a tarn between crags: two spires of old ice for a gate, slabs the freeze has shoved up on end, rock and snow above
      const ice = 0x8fc4e6; for (const s of [-1, 1]) { put('ice2', entry + s * .25, R + 1, 1.75, s * 1.2, { r: 2.2, c: ice }); put('ice1', entry + s * .37, R + .4, 1.35, s * 2.4, { r: 1.3, c: ice }); }
      for (let i = 0; i < 13; i++) { const a = entry + .56 + i / 12 * 5.16, k = i % 3; if (k !== 1) { put('ridge' + (i % 2), a, R + 1.8 + r() * 1.2, 1.05 + r() * .3, (r() - .5) * .35, { c: ice }); for (const s of [-2, 0, 2]) obs.push({ x: cx + Math.cos(a) * (R + 2) - Math.sin(a) * s, z: cz + Math.sin(a) * (R + 2) + Math.cos(a) * s, r: 1.35 }); } else { put('crag' + (i % 2), a, R + 3.2 + r(), 1.1 + r() * .35, r() * 6, { r: 3, c: 0x75818e }); put('ice' + (i % 3), a + .1, R + .2, .8 + r() * .4, r() * 6, { r: 1, c: ice }); } }
      for (let i = 0; i < 12; i++) { const a = entry + .5 + i / 12 * 5.4 + r() * .25; put('crag' + (i % 2), a, R + 9 + r() * 9, 1.7 + r() * 1.3, r() * 6, { r: 4, c: 0x6d7885 }); if (r() < .6) put('ice' + (i % 3), a + .16, R + 7 + r() * 5, 1 + r() * .7, r() * 6, { c: ice }); }
    } else if (z.id === 'breach') {
      // where the sky tore: cast stones that were here first still carry their light, and crystal has grown between them
      const li = 0x58c8e6, cr = [0x7a5cf0, 0x5c78f0, 0xa65cf0]; for (const s of [-1, 1]) { put('mono0', entry + s * .24, R + .6, 1.5, s * .12, { r: 2, c: li }); put('horn0', entry + s * .44, R + 2.6, 1.35, s > 0 ? Math.PI * .5 : -Math.PI * .5, { r: 1.6, c: 0x5a5872 }); }
      for (let i = 0; i < 12; i++) { const a = entry + .68 + i / 11 * 4.92, k = i % 4; if (k === 1) put('mono' + (i >> 2 & 1), a, R + 1, 1.35 + r() * .2, 0, { r: 1.7, c: li }); else if (k === 3) put('horn' + (i >> 2 & 1), a, R + 2.4, 1.25 + r() * .4, Math.PI * .5 + (r() - .5), { r: 1.6, c: 0x5a5872 }); else { put('rift' + (i % 3), a, R + 1.6 + r(), 1.15 + r() * .5, r() * 6, { r: 1.8, c: cr[i % 3] }); put('rift1', a + .12, R + .6, .8 + r() * .4, r() * 6, { r: 1, c: cr[(i + 1) % 3] }); } }
      for (let i = 0; i < 13; i++) { const a = entry + .45 + i / 13 * 5.5 + r() * .2, k = i % 3; put(k ? 'rift2' : 'horn0', a, R + 8 + r() * 10, 1.5 + r() * 1.2, r() * 6, { r: 2.6, c: k ? cr[i % 3] : 0x4e4c66 }); }
    } else if (z.id === 'infernal') {
      // a throne of cooled glass: claws of obsidian with the fire still in them, and the pit's own iron bowls
      const li = 0xff6a1e; for (const s of [-1, 1]) for (let k = 0; k < 2; k++) put('obsid' + k, entry + s * (.24 + .16 * k), R + .8 + k * 2.4, 1.5 - k * .2, s > 0 ? Math.PI * .5 : -Math.PI * .5, { r: 1.7, c: li });
      for (let i = 0; i < 15; i++) { const a = entry + .62 + i / 14 * 5.04, k = i % 3; if (k === 2) put('scorch0', a, R + 3 + r(), 1.2 + r() * .4, r() * 6, { r: 2.9, c: 0x4a3c38 }); else put('obsid' + k, a, R + 1 + r() * 1.4, 1.15 + r() * .5, Math.PI + Math.PI * .5 * (r() < .5 ? 1 : -1) + (r() - .5) * .6, { r: 1.5, c: li }); }
      for (let i = 0; i < 12; i++) { const a = entry + .5 + i / 12 * 5.4 + r() * .2; put(i % 2 ? 'scorch0' : 'obsid0', a, R + 9 + r() * 9, 1.8 + r() * 1.2, r() * 6, { r: 3, c: i % 2 ? 0x453733 : li }); }
      for (const o of [-.40, .40, 1.3, 2.4, 3.9, 5.0]) { const a = entry + o; put('brazier', a, R - 1.6, 1.05, 0, { r: .9, c: 0x5a4a46 }); fires.push([cx + Math.cos(a) * (R - 1.6), cz + Math.sin(a) * (R - 1.6), 1.56]); }
    } else {
      // the war camp: ribs of a dead giant for a gate, sharpened logs, his trophies, red rock behind all of it
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = entry + s * (.17 + .015 * k), d = R - 1 + k * 3.6; put('tusk', a, d, 1.05 - k * .1, s > 0 ? Math.PI * .5 + .12 : -Math.PI * .5 - .12, { r: 1 }); }
      const n = 20; for (let i = 0; i < n; i++) {
        const a = entry + (i + .5) / n * 6.2832, o = Math.abs(W(a - entry)); if (o < .32) continue;
        if (i % 5 === 2) put('totem', a, R - .6, 1.15 + r() * .15, 0, { r: .8 }); else if (i % 5 === 4) put('hoodoo' + (i % 3), a, R + 3.6 + r() * 2, .95 + r() * .4, r() * 6, { r: 2.1 });
        else { put('palisade', a, R + 1.4 + r() * .6, 1.05 + r() * .1, (r() - .5) * .16); for (const s of [-1.7, 0, 1.7]) obs.push({ x: cx + Math.cos(a) * (R + 1.6) - Math.sin(a) * s, z: cz + Math.sin(a) * (R + 1.6) + Math.cos(a) * s, r: 1 }); }
      }
      for (let i = 0; i < 9; i++) { const a = entry + .6 + i / 9 * 5.4 + r() * .3; put('hoodoo' + (i % 3), a, R + 9 + r() * 8, 1.1 + r() * .7, r() * 6, { r: 2.6 }); }
      for (let i = 0; i < 4; i++) { const a = entry + .9 + i * 1.45; put('ribs', a, R + 5 + r() * 2, 1.5 + r() * .7, r() * 6); }
      for (const o of [-.36, .36, 1.45, 2.6, 3.7, 4.85]) { const a = entry + o; put('brazier', a, R - 1.6, .95, 0, { r: .9 }); fires.push([cx + Math.cos(a) * (R - 1.6), cz + Math.sin(a) * (R - 1.6), 1.42]); }
    }
    const grp = new THREE.Group(), E = new THREE.Euler(), Q = new THREE.Quaternion(), X = new THREE.Matrix4(), C = new THREE.Color(); grp.name = 'boss_arena_' + z.id;
    for (const k of Object.keys(L)) { const im = new THREE.InstancedMesh(S.P[k], KIND(k) ? material(g, k) : M, L[k].length); L[k].forEach((o, i) => { Q.setFromEuler(E.set(o.lx, o.yaw, o.lz, 'YXZ')); im.setMatrixAt(i, X.compose(V(o.x, o.y - .05, o.z), Q, V(o.s, o.s, o.s))); im.setColorAt(i, (o.c ? C.setHex(o.c) : C.copy(base)).multiplyScalar(.88 + r() * .24)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; grp.add(im); }
    if (fungi.length && window.CR_FUNGI) { const K = CR_FUNGI.kit(); K.geo.forEach((G, n) => { const F = fungi.filter((_, i) => i % 3 === n), im = new THREE.InstancedMesh(G, K.mat, F.length); F.forEach((f, i) => im.setMatrixAt(i, X.compose(V(f[0], -.04 * f[2], f[1]), Q.setFromEuler(E.set((r() - .5) * .12, f[4], (r() - .5) * .12, 'YXZ')), V(f[3], f[2], f[3])))); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; grp.add(im); }); }
    if (fires.length) grp.add(flames(g, fires)); g.obstacleGridDirty = true; g.scene.add(grp); grp.userData.c = { x: cx, z: cz }; return grp;
  }
  // ---- real little fires: crossed sheets of noise in the bowls, no glowing discs
  const FU = { uTime: { value: 0 } };
  function flames(g, L) {
    const n = L.length, G = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1.5, 2.1, 1, 1).translate(0, 1.0, 0); G.index = q.index; G.setAttribute('position', q.attributes.position); G.setAttribute('uv', q.attributes.uv);
    const A = new Float32Array(n * 4); L.forEach((f, i) => { A[i * 4] = f[0]; A[i * 4 + 1] = (g.terrainVisualHeight ? g.terrainVisualHeight(f[0], f[1]) : 0) + f[2] - .42; A[i * 4 + 2] = f[1]; A[i * 4 + 3] = i * 3.7; }); G.setAttribute('aAt', new THREE.InstancedBufferAttribute(A, 4)); G.instanceCount = n;
    const m = S.fire || (S.fire = new THREE.ShaderMaterial({ uniforms: FU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aAt; varying vec2 vU; varying float vS; void main(){ vU = uv; vS = aAt.w; vec3 r = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]); r = normalize(r); vec3 p = aAt.xyz + r * position.x + vec3(0., position.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: `uniform float uTime; varying vec2 vU; varying float vS; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main(){ float t = uTime + vS; vec2 p = vec2((vU.x - .5) * 2., vU.y); float w = n(vec2(p.x * 2.2 + vS, p.y * 2.4 - t * 2.3)) * .62 + n(vec2(p.x * 5. + vS, p.y * 5.5 - t * 4.1)) * .38; p.x += (w - .5) * p.y * .9;
          float body = 1. - smoothstep(0., .62 * (1. - p.y * .72) * smoothstep(-.02, .16, p.y), abs(p.x)); float d = body * 1.25 - p.y * 1.05 + (w - .5) * 1.1; float a = smoothstep(.05, .45, d) * smoothstep(0., .08, p.y); if (a < .01) discard;
          vec3 c = mix(vec3(.75, .10, .01), vec3(1.5, .52, .08), smoothstep(.1, .6, d)); c = mix(c, vec3(2.1, 1.35, .55), smoothstep(.55, 1.05, d)); gl_FragColor = vec4(c * a, a * .55);
          #include <encodings_fragment>
        }` }));
    m.userData.noTerrain = true; const f = new THREE.Mesh(G, m); f.frustumCulled = false; f.renderOrder = 6; return f;
  }

  const step0 = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const out = step0.apply(this, arguments); if (!this.isInWorld || S.failed) return out; FU.uTime.value += dt; U2.uTime.value += dt;
    if ((S.tick = (S.tick || 0) - dt) > 0) return out; S.tick = .5; const p = this.player && this.player.pos, Z = this.worldGen && this.worldGen.zoneById; if (!p || !Z) return out;
    try {
      const away = this.inCove && this.inCove(); if (!S.P) { if (!away && !(window.CR_FIRST_RUN && window.CR_COVE && !this._worldArtReleased)) load(this); return out; }
      if (!S.swapped && !(this._envm && this._envm.finishing)) { S.swapped = swap(this); if (S.swapped) loadLods(this); }
      for (const Q of SITES) { const z = Z[Q.zone], at = z && z[Q.at]; if (!at || !window.CR_TITAN || !CR_TITAN.owns(z, Q.at === 'worldBossPos')) continue; const d = Math.hypot(p.x - at[0], p.z - at[1]); if (!S.arenas[Q.id] && d < 210) S.arenas[Q.id] = arena(this, { id: Q.id, bossPos: at, R: Q.R }); const A = S.arenas[Q.id]; if (A) A.visible = d < 180; }
      for (const id of Object.keys(OWN)) { const z = Z[id]; if (!z || !z.bossPos) continue; const d = Math.hypot(p.x - z.bossPos[0], p.z - z.bossPos[1]); if (!S.arenas[id] && d < 200) S.arenas[id] = arena(this, z); const A = S.arenas[id]; if (A) A.visible = d < 170; }
    } catch (e) { S.failed = true; console.warn('[ruins]', e); }
    return out;
  };
})();
