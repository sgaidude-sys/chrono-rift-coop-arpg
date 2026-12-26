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
  #ifdef CR_FILM
  {float L=dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.3,.59,.11)),g=1.+.60*sk*w*(1.-smoothstep(.10,.44,L));reflectedLight.directDiffuse*=g;reflectedLight.indirectDiffuse*=g;}   // skin stays readable in a dark room, like the face (mmo_face6.js)
  #endif
 }
 #endif
`;
  // ---- the painted world's finish: warm edge on skin, sliding shine on hair, sheen on cloth, sun and sky round the outline ----
  const CEL2 = `
 #ifdef TOON
 {
  const vec3 W3=vec3(.3,.59,.11);
  vec3 Vv=normalize(vViewPosition),Nn=normalize(mix(geometryNormal,normal,.25)),base=diffuseColor.rgb,cd=vec3(0.),was=vec3(0.),sun=vec3(0.),turn=vec3(0.),back=vec3(0.),lc,D;float nl,k,first=0.;
  #if defined(TOON_BODY)
   vec3 mk=texture2D(hpM,vUv).rgb;float sk=smoothstep(.4,.7,mk.r),me=smoothstep(.6,.9,mk.b)*(1.-sk),ha=smoothstep(.35,.7,mk.g)*(1.-sk)*(1.-me),w=1.-hW,py=hpP.y*hpS.x,st=hpSt;
  #elif defined(TOON_SKIN)
   float sk=1.,me=0.,ha=0.,w=1.,py=1.,st=.5;
  #else
   float sk=0.,me=smoothstep(.3,.7,metalnessFactor),ha=0.,w=1.,py=1.,st=.5;
  #endif
  float cl=(1.-sk)*(1.-me)*(1.-ha),l0=dot(base,W3),hq=smoothstep(.13,.42,l0),gd=smoothstep(-.02,.06,base.r-base.b);
  base=pow(base,vec3(1./(2.0*sk+mix(1.02,1.85,gd)*me+mix(1.28,1.95,hq)*ha+1.28*cl)));base=mix(vec3(dot(base,W3)),base,.88*sk+.92*me+mix(1.30,.90,hq)*ha+1.02*cl)*(.80*sk+mix(.46,.58,gd)*me+mix(.82,.60,hq)*ha+.80*cl);          // the screen shows light as it is, with no curve: paint has to be lifted to look as painted
  Nn=normalize(mix(mix(Nn,normal,ha*.35),geometryNormal,sk));
  vec3 sh=sk*vec3(.95,.82,.84)+me*vec3(.66,.54,.52)+ha*vec3(.72,.64,.66)+cl*vec3(.70,.66,.88);
  vec3 upV=viewMatrix[1].xyz;
  #ifdef TOON_BODY
  base*=mix(vec3(1.),mix(vec3(.94,.93,.95),vec3(1.08,1.06,1.04),smoothstep(PY1,PY0,py)),ha);
  base=mix(base,base*vec3(1.22,1.16,1.24)+.012,cl*smoothstep(PH1,PH0,py)*.8);
  #endif
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for(int i=0;i<NUM_DIR_LIGHTS;i++){D=directionalLights[i].direction;lc=mix(vec3(dot(directionalLights[i].color,W3)),directionalLights[i].color,.28-.18*cl);nl=dot(Nn,D)+.22*sk+(st-.5)*.30*ha;k=smoothstep(.0,.09,nl);
    first=max(first,k);sun+=lc;cd+=lc*mix(sh*.50,vec3(mix(.60+.05*ha,.53,sk)),k);turn+=lc*smoothstep(-.12,.02,nl)*(1.-smoothstep(.04,.24,nl));back+=lc*pow(clamp(dot(-Vv,D),0.,1.),2.);was+=directionalLights[i].color*max(dot(normal,D),0.);}
  #pragma unroll_loop_end
  #endif
  float seen=clamp(dot(reflectedLight.directDiffuse,vec3(.33))/max(1e-4,dot(was*diffuseColor.rgb*(1.-metalnessFactor),vec3(.33))),0.,1.);
  float lit=mix(1.,smoothstep(.30,.55,seen),smoothstep(.10,.30,dot(was,vec3(.33))));
  vec3 dd=cd*mix(mix(vec3(.80,.78,.92),vec3(.95,.88,.88),sk),vec3(1.),lit)*base;
  dd+=turn*lit*base*(sk*vec3(.16,.05,.045)+cl*vec3(.05,.03,.07));
  float up=dot(reflect(-Vv,Nn),upV),uy=dot(Nn,upV),turnK=1.-clamp(dot(Nn,Vv),0.,1.);
  #ifndef TOON_BODY
  dd*=mix(1.,.62,me);totalEmissiveRadiance*=.55;
  #endif
  dd*=1.+me*mix(.35,1.,gd)*(.62*smoothstep(.30,.35,up)*smoothstep(.78,.73,up)+.5*smoothstep(-.42,-.50,up));
  dd+=me*mix(.35,1.,gd)*smoothstep(.44,.48,up)*smoothstep(.62,.58,up)*sun*(base*.5+.05)*lit;
  // hair: one wavy band of shine that stays with the camera and breaks up strand by strand
  float g=dot(normalize(Nn-upV*uy+1e-5),normalize(Vv-upV*dot(Vv,upV)+1e-5)),wv=uy-.10-.55*dot(Vv,upV)+(st-.5)*.34;
  float shine=ha*smoothstep(.55,.92,g)*smoothstep(.13,.03,abs(wv));
  dd+=shine*sun*(base*.75+.045*hq+.012)*(.35+.65*lit);
  dd+=ha*smoothstep(.70,1.,g+(st-.5)*.5)*sun*base*.16*lit;
  // cloth: a soft bloom of colour where it turns away, and sun through it from behind
  dd+=cl*sun*base*(.30*turnK*turnK*(.4+.6*lit))+cl*back*base*.34;
  float rim=smoothstep(.56,.70,turnK)*(1.-.55*sk)*(.45+.55*smoothstep(-.4,.3,uy));
  vec3 edge=rim*(sun*first*lit*.30+back*.95)*(base*.70+.075);
  reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dd+edge,w);
  vec3 sky=mix(vec3(dot(ambientLightColor,W3)),ambientLightColor,.6)*.85+vec3(.25,.24,.285);sky*=mix(vec3(1.),vec3(1.05,1.01,.88),ha);
  reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,sky*base*(1.20+.18*uy)+rim*sky*(base*.35+.02)*(1.-lit*.5),w);
  reflectedLight.directSpecular*=1.-w;reflectedLight.indirectSpecular*=1.-w;
 }
 #endif
`.replace('PY1', '1.62').replace('PY0', '1.05').replace('PH1', '.95').replace('PH0', '.35');
  const LOOK = window.CR_PAINT && CR_PAINT.on ? '\n#ifdef CR_FILM' + CEL + '#else' + CEL2 + '#endif\n' : CEL;
  const done = new WeakMap(), base = THREE.Material.prototype.customProgramCacheKey;
  function paint(m, body) {
    if (!m || !m.isMeshStandardMaterial || done.has(m)) return m;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.defines = Object.assign({}, m.defines, { TOON: '' }, body === 'skin' ? { TOON_SKIN: '' } : body ? { TOON_BODY: '' } : null);
    m.onBeforeCompile = function (s, r) { prev.call(this, s, r); s.fragmentShader = s.fragmentShader.replace(OUT, () => LOOK + OUT); };
    m.customProgramCacheKey = function () { return (key === base ? prev.toString() : key.call(this)) + (body === 'skin' ? '|toonS' : body ? '|toonB' : '|toonP'); };
    done.set(m, body ? 2 : 1); m.needsUpdate = true;
    return m;
  }
  const worn = new WeakMap(), dressBody = (m, K) => { K.f.dress(m); K.f.dress4(m); paint(m, true); worn.set(m, K); };
  // r128 clones drop their hooks; a cloned weapon part keeps its light, and a body copied by the wardrobe (mmo_flair.js) keeps its face, hair and light
  const MP = THREE.MeshStandardMaterial.prototype, copy = MP.copy;
  MP.copy = function (src) { const r = copy.apply(this, arguments); if (done.get(src) === 1 && !done.has(this)) { delete this.defines.TOON; paint(this); } else if (worn.has(src) && !done.has(this)) dressBody(this, worn.get(src)); return r; };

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
  // a new body waits a few seconds for its shader (three-r128.js, firstSight); until it has been drawn once, its line and its face wait with it, or she is a black shell
  const after = (o, body) => { const t = THREE.Layers.prototype.test; o.layers.test = function (l) { return !!(body._lk & 1) && t.call(this, l); }; return o; };
  // the same for her shadow and whatever she carries: nothing of a person shows before the person
  function together(root) {
    const body = bodyOf(root); if (!body) return;
    if (!body._shade) { let on = body.castShadow; body._shade = true; Object.defineProperty(body, 'castShadow', { configurable: true, enumerable: true, get: () => on && !!(body._lk & 1), set: (v) => { on = v; } }); }
    root.traverse((o) => { if (o !== body && (o.isMesh || o.isSprite) && !Object.prototype.hasOwnProperty.call(o.layers, 'test')) after(o, body); });
  }
  const thin = new WeakMap();
  function outline(mesh, now) {
    let g = thin.get(mesh.geometry);
    if (!g) { g = new THREE.BufferGeometry(); for (const k of ['position', 'uv', 'skinIndex', 'skinWeight', 'hN']) if (mesh.geometry.attributes[k]) g.setAttribute(k, mesh.geometry.attributes[k]); g.setIndex(mesh.geometry.userData.ink || mesh.geometry.index); thin.set(mesh.geometry, g); }
    const m = [].concat(mesh.material)[0]; if (!mesh.geometry.attributes.hN) return null;
    const L = quiet(new THREE.SkinnedMesh(g, ink(m.map, true)));
    L.bind(mesh.skeleton, mesh.bindMatrix); L.bindMatrixInverse.copy(mesh.bindMatrixInverse);
    L.position.copy(mesh.position); L.quaternion.copy(mesh.quaternion); L.scale.copy(mesh.scale);
    mesh.parent.add(L); return now ? L : after(L, mesh);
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
    for (const m of [].concat(mesh.material)) dressBody(m, K);
    const h = K.head.clone(), look = K.head.onBeforeRender;
    h.traverse((o) => { if (!o.isMesh) return; o.material = own(o.material); o.frustumCulled = false; after(o, mesh); });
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
      const r = orig.attach.apply(this, arguments);
      if (ent && ent.glbNode && /^hero_/.test(ent.modelKey || 'hero_' + (ent.classId || ''))) safe(() => together(ent.glbNode));
      return r;
    },
    upgradeEntityToGLB(ent, modelKey) {
      const r = orig.up.apply(this, arguments), h = /^hero_(\w+)$/.exec(modelKey || '');
      if (ent) { ent._ink = null; if (h && ent.glbNode) safe(() => { dressUp(ent, h[1]); together(ent.glbNode); }); }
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
    outline(mesh, true);
  }
  function hookFilms() {
    const F = window.CR_FILM_FACES; if (!F || F._toon || !F.attach) return;
    F._toon = true; const a = F.attach;
    F.attach = async function (S) { const r = await a.apply(this, arguments); safe(() => film(S)); return r; };
  }
  hookFilms(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hookFilms); else setTimeout(hookFilms, 0);

  window.CR_TOON = { prepare, kits, paint, outline, weaponInk, thick, film, hookFilms };
})();
