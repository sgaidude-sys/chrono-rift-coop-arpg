/* =============================================================================
 * Chrono-Rift  -  DRAWN HEROINES
 *
 *  The four heroines are lit in two clean tones, wear the drawn face of the films while
 *  you play, and carry a thin ink line round body and weapon.
 *  prepare(model, cls)  builds the face on the shared model once, a slice at a time, before
 *                       anyone holds a copy; every copy then shares the same geometry.
 *  Everything here falls back to the plain model when a file is missing.   ?toon=0 = off.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.CR_FACE4 || !CR_FACE4.build6 || !window.CR_HEROFACE || !window.CR_HEROPBR ||
    new URLSearchParams(location.search).get('toon') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype, OUT = 'vec3 outgoingLight = ', kits = {};
  const safe = (f) => { try { return f(); } catch (e) { if (!safe.told) { safe.told = 1; console.warn('[toon]', e); } } };

  // ---- light: replaces the finished shading of a standard material ----
  const CEL = `
 #ifdef TOON
 {
  vec3 Vv=normalize(vViewPosition),Nn=normalize(mix(geometryNormal,normal,.25)),base=diffuseColor.rgb,cd=vec3(0.),was=vec3(0.);float nl,k,first=0.;
  #if defined(TOON_BODY)
   vec3 mk=texture2D(hpM,vUv).rgb;float sk=smoothstep(.4,.7,mk.r),me=smoothstep(.6,.9,mk.b)*(1.-sk),w=1.-hW;
  #elif defined(TOON_SKIN)
   float sk=1.,me=0.,w=1.;
  #else
   float sk=0.,me=smoothstep(.3,.7,metalnessFactor),w=1.;
  #endif
  Nn=normalize(mix(Nn,geometryNormal,sk));
  vec3 sh=mix(mix(vec3(.80,.70,.80),vec3(.98,.82,.80),sk),vec3(.60,.55,.66),me);
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for(int i=0;i<NUM_DIR_LIGHTS;i++){nl=dot(Nn,directionalLights[i].direction);k=smoothstep(.02,.09,nl+.22*sk);
    first=max(first,k);cd+=directionalLights[i].color*mix(sh*.52,vec3(mix(.62,.56,sk)),k);was+=directionalLights[i].color*max(dot(normal,directionalLights[i].direction),0.);}
  #pragma unroll_loop_end
  #endif
  // what the shadow map let through, as a clean edge
  float seen=clamp(dot(reflectedLight.directDiffuse,vec3(.33))/max(1e-4,dot(was*base*(1.-metalnessFactor),vec3(.33))),0.,1.);
  float lit=mix(1.,smoothstep(.30,.55,seen),smoothstep(.10,.30,dot(was,vec3(.33))));
  vec3 dd=cd*mix(mix(vec3(.84,.80,.88),vec3(.95,.88,.88),sk),vec3(1.),lit)*base;
  // metal: a hard light band that slides with the camera
  float up=dot(reflect(-Vv,Nn),viewMatrix[1].xyz);
  #ifndef TOON_BODY
  dd*=mix(1.,.56,me);
  #endif
  dd*=1.+me*(.8*smoothstep(.30,.36,up)*smoothstep(.80,.74,up)+.5*smoothstep(-.42,-.50,up));
  float rim=smoothstep(.62,.72,1.-dot(Nn,Vv))*first*lit*(1.-sk*.6);
  reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dd+rim*.16*(base+.10)*cd,w);
  reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,(ambientLightColor*.85+vec3(.25,.235,.28))*base*1.05,w);
  reflectedLight.directSpecular*=1.-w;reflectedLight.indirectSpecular*=1.-w;
 }
 #endif
`;
  const done = new WeakMap(), base = THREE.Material.prototype.customProgramCacheKey;
  function paint(m, body) {
    if (!m || !m.isMeshStandardMaterial || done.has(m)) return m;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.defines = Object.assign({}, m.defines, { TOON: '' }, body === 'skin' ? { TOON_SKIN: '' } : body ? { TOON_BODY: '' } : null);
    m.onBeforeCompile = function (s, r) { prev.call(this, s, r); s.fragmentShader = s.fragmentShader.replace(OUT, () => CEL + OUT); };
    m.customProgramCacheKey = function () { return (key === base ? prev.toString() : key.call(this)) + (body === 'skin' ? '|toonS' : body ? '|toonB' : '|toonP'); };
    done.set(m, body ? 2 : 1); m.needsUpdate = true;
    return m;
  }
  // r128 clones drop their hooks; a cloned weapon part keeps its light
  const MP = THREE.MeshStandardMaterial.prototype, copy = MP.copy;
  MP.copy = function (src) { const r = copy.apply(this, arguments); if (done.get(src) === 1 && !done.has(this)) { delete this.defines.TOON; paint(this); } return r; };

  // ---- ink: the back faces, pushed out along one averaged normal per spot ----
  const thick = { value: 1 };
  // the world lifts everything onto the hills in the vertex shader (mmo_terrain.js): own materials have to ask for it
  const ground = (s, m) => { if (window.injectTerrain) window.injectTerrain(s, m); };
  function ink(map, skin) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, skinning: !!skin });
    m.name = 'Ink';
    m.onBeforeCompile = (s) => {
      ground(s, m);
      s.uniforms.oW = thick; if (map) s.uniforms.oMap = { value: map };
      s.vertexShader = 'attribute vec3 hN;uniform float oW;varying vec2 oUv;\n' + (map ? '#define OMAP\n' : '') + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
   vec3 oN=hN;
   #ifdef USE_SKINNING
   #ifdef OMAP
   oUv=uv;
   #endif
   oN=(bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix*vec4(oN,0.)).xyz;
   #endif
   oN=normalize(normalMatrix*oN);
   mvPosition.xyz+=oN*clamp(-mvPosition.z*.00095,.0005,.0050)*oW;gl_Position=projectionMatrix*mvPosition;`);
      s.fragmentShader = (map ? 'uniform sampler2D oMap;varying vec2 oUv;\n' : '') + s.fragmentShader.replace('#include <color_fragment>',
        map ? 'vec3 c=texture2D(oMap,oUv).rgb;diffuseColor.rgb=c*c*vec3(.16,.10,.13)+vec3(.010,.006,.010);' : 'diffuseColor.rgb=vec3(.022,.014,.020);');
    };
    m.customProgramCacheKey = () => 'ink' + (map ? 1 : 0) + (skin ? 's' : '');
    return m;
  }
  const quiet = (o) => { o.name = 'Ink'; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; return o; };
  const thin = new WeakMap();
  function outline(mesh) {
    let g = thin.get(mesh.geometry);
    if (!g) { g = new THREE.BufferGeometry(); for (const k of ['position', 'uv', 'skinIndex', 'skinWeight', 'hN']) if (mesh.geometry.attributes[k]) g.setAttribute(k, mesh.geometry.attributes[k]); g.setIndex(mesh.geometry.userData.ink || mesh.geometry.index); thin.set(mesh.geometry, g); }
    const m = [].concat(mesh.material)[0]; if (!mesh.geometry.attributes.hN) return null;
    const L = quiet(new THREE.SkinnedMesh(g, ink(m.map, true)));
    L.bind(mesh.skeleton, mesh.bindMatrix); L.bindMatrixInverse.copy(mesh.bindMatrixInverse);
    L.position.copy(mesh.position); L.quaternion.copy(mesh.quaternion); L.scale.copy(mesh.scale);
    mesh.parent.add(L); return L;
  }
  // all parts of a weapon share one outline: one more draw, however many materials it has
  function weaponInk(root) {
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), pos = [], nor = [], M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), p = new THREE.Vector3(), n = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || !o.visible || !o.geometry.attributes.normal) return;
      const m = [].concat(o.material)[0]; if (!m || !m.isMeshStandardMaterial || m.transparent) return;
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, ix = g.index, c = ix ? ix.count : P.count;
      M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M);
      for (let k = 0; k < c; k++) { const i = ix ? ix.getX(k) : k; p.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
    });
    if (!pos.length || pos.length > 180000) return null;
    const ids = new Map(), V = [], S = [], idx = [], box = new THREE.Box3().setFromArray(pos), q = 4000 / Math.max(1e-6, box.getSize(p).length());
    for (let i = 0; i < pos.length; i += 3) {
      const k = Math.round(pos[i] * q) + ',' + Math.round(pos[i + 1] * q) + ',' + Math.round(pos[i + 2] * q); let v = ids.get(k);
      if (v === undefined) { ids.set(k, v = V.length / 3); V.push(pos[i], pos[i + 1], pos[i + 2]); S.push(0, 0, 0); }
      S[v * 3] += nor[i]; S[v * 3 + 1] += nor[i + 1]; S[v * 3 + 2] += nor[i + 2]; idx.push(v);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('hN', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(idx);
    const o = quiet(new THREE.Mesh(g, weaponInk.mat || (weaponInk.mat = ink(null)))); root.add(o); return o;
  }

  // ---- one face per class, shared by every copy of her ----
  const bodyOf = (root) => { let r = null; root.traverse((o) => { if (!r && o.isSkinnedMesh && /^Ashenvale_/.test([].concat(o.material)[0].name || '')) r = o; }); return r; };
  const nap = () => new Promise((r) => setTimeout(r, 0));
  const late = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  async function prepare(root, cls) {
    if (kits[cls]) return;
    const data = await late(CR_FACE4.load(cls), 9000), mesh = data && bodyOf(root); if (!mesh) return;
    const old = mesh.geometry;
    try {
      mesh.geometry = old.clone();
      const f = CR_HEROFACE.attach(root, cls, { plates: false, fitSockets: true, bare: true }); if (!f) return;
      await nap();
      const it = CR_FACE4.wearSteps(root, f, cls, .8); let r;
      while (!(r = it.next()).done) await nap();
      if (!r.value) { mesh.geometry = old; return; }
      const head = f.mesh4; head.parent.remove(head);
      f.set({ squint: .04, browIn: -.22, browUp: .02 }, 1, .01); f.uniforms.fmAim.value.set(0, .11, 0);
      kits[cls] = { f, head, said: 0 };
    } catch (e) { mesh.geometry = old; console.warn('[toon]', cls, e); }
  }
  // her own copies of the shared materials, hooks and all
  function own(m) { const c = m.clone(), hook = m.onBeforeCompile, key = m.customProgramCacheKey; c.onBeforeCompile = function (s, r) { ground(s, c); hook.call(this, s, r); }; c.customProgramCacheKey = function () { return key.call(this) + '|hill'; }; c.extensions = m.extensions; return c; }
  function dressUp(ent, cls) {
    const K = kits[cls], mesh = K && bodyOf(ent.glbNode), bone = mesh && mesh.skeleton.bones.find((b) => b.name === 'Head'); if (!bone) return;
    for (const m of [].concat(mesh.material)) { K.f.dress(m); K.f.dress4(m); paint(m, true); }
    const h = K.head.clone(), look = K.head.onBeforeRender;
    h.traverse((o) => { if (!o.isMesh) return; o.material = own(o.material); o.frustumCulled = false; });
    h.onBeforeRender = look; bone.add(h);
    ent._ink = outline(mesh);
  }
  const armed = new WeakSet();
  function arm(g, id) {
    const t = id && g.modelCache && g.modelCache['weapon_' + id]; if (!t || armed.has(t)) return;
    armed.add(t); CR_HEROPBR.arm(g, id);
    t.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && !m.transparent) paint(m); });
    weaponInk(t);
  }

  const orig = { up: GP.upgradeEntityToGLB, attach: GP.attachWeaponsToEntity, tick: GP.updateMMOWorld };
  Object.assign(GP, {
    attachWeaponsToEntity(ent) {
      if (ent) safe(() => { arm(this, ent.weaponId); arm(this, ent.offhandId); });
      return orig.attach.apply(this, arguments);
    },
    upgradeEntityToGLB(ent, modelKey) {
      const r = orig.up.apply(this, arguments), h = /^hero_(\w+)$/.exec(modelKey || '');
      if (ent) { ent._ink = null; if (h && ent.glbNode) safe(() => dressUp(ent, h[1])); }
      return r;
    },
    updateMMOWorld(dt) {
      const r = orig.tick.apply(this, arguments);
      safe(() => {
        const v = this.audio;
        if (v && v.playVoice && !v._toon) { v._toon = true; const say = v.playVoice; v.playVoice = function (id) { const c = /^hero_(\w+?)_/.exec(id || ''), K = c && kits[c[1]]; if (K) { K.said = 1.1; K.f.talk(true); } return say.apply(this, arguments); }; }
        for (const c in kits) { const K = kits[c]; if (K.said > 0 && (K.said -= dt) <= 0) K.f.talk(false); K.f.update(dt); }
        const cam = this.camera && this.camera.position; if (!cam) return;                      // a far friend needs no line, and on the lowest setting none does
        const far = window.CR_PBR && CR_PBR.tier(this) ? 400 : 0;
        for (const L of [this.aiAllies, this.townNPCs, this.remotePeers]) if (L) L.forEach((e) => { if (e && e._ink && e.meshRoot) e._ink.visible = e.meshRoot.position.distanceToSquared(cam) < far; });
      });
      return r;
    }
  });

  // ---- films: she already wears the face; give her the same light and line ----
  function film(S) {
    const A = S.champ, mesh = A && A.model && bodyOf(A.model); if (!mesh || !mesh.geometry.attributes.hN) return;
    for (const m of [].concat(mesh.material)) paint(m, true);
    outline(mesh);
  }
  function hookFilms() {
    const F = window.CR_FILM_FACES; if (!F || F._toon || !F.attach) return;
    F._toon = true; const a = F.attach;
    F.attach = async function (S) { const r = await a.apply(this, arguments); safe(() => film(S)); return r; };
  }
  hookFilms(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hookFilms); else setTimeout(hookFilms, 0);

  window.CR_TOON = { prepare, kits, paint, outline, weaponInk, thick, film, hookFilms };
})();
