/* =============================================================================
 * Chrono-Rift  -  DRAWN CAST
 *
 *  Lyra, mortal Malakor and the townsfolk in the same hand as the heroines: a drawn face on
 *  their own head (tools/hero_faces6, npcs/cast_faces.json), flat painted hair and skin,
 *  two-tone light and an ink line. Two heads carry everyone: each person in WHO bends the
 *  jaw, picks eyes, brows, skin, hair, clothes and marks, and has a mood of their own.
 *  All of that is uniforms, so the whole cast shares one set of shaders.
 *  wear(model, who) -> { act(pose, gaze) }   needs load() first; null leaves the old face on.
 *  In play mmo_folk.js dresses and moves them.
 * ============================================================================= */
(function () {
  'use strict';
  const F4 = window.CR_FACE4; if (!F4 || !F4.build6 || !F4.STYLE6 || !window.CR_TOON) return;
  // the styles read like the heroines' (mmo_face6.js), in the face's own scale
  Object.assign(F4.STYLE6, {
    lyra: { eye: [.0314, .0172, .0094, .0090, .04], iris: [.0104, .0128], lash: [.0034, .0040], brow: [.0198, .0016, .0, .0182], mouth: [.0082, 1], lips: [.0016, .0022, .1], mid: [.66, .40, .20], dark: [.26, .12, .07], glow: [1, .82, .50], lashC: [.17, .08, .06], browC: [.50, .25, .14], lip: [.84, .54, .50], lid: .04, nose: [.0044, .0050] },
    malakor: { eye: [.0304, .0156, .0052, .0056, .07], iris: [.0078, .0090], lash: [.0024, .0012], brow: [.0122, .0040, .04, .0196], mouth: [.0118, 1], lips: [.0014, .0020, .1], mid: [.52, .42, .40], dark: [.20, .13, .14], glow: [.86, .76, .66], lashC: [.16, .13, .15], browC: [.70, .68, .74], lip: [.78, .54, .48], lid: .08, nose: [.0052, .0056] }
  });
  // where the new face sits on the old head (metres): eye line, brow depth, size; skin; hair as light and dark strands
  const FEM = { base: 'lyra', head: /Superhero_Female/i, eye: 1.648, brow: .0893, s: 1.22, ear: .0775, neck: [-.0445, .0506], back: [-.024, -.046], open: 1, cloth: .62, dye: [.026, .030, .044] },
    MAL = { base: 'malakor', head: /SuperHero_Male/i, eye: 1.694, brow: .0925, s: 1.22, ear: .0790, neck: [-.0370, .0634], back: [-.022, -.046], open: 1, cloth: .62, dye: [.022, .010, .014] };
  const WHO = {
    lyra: { ...FEM, skin: [.91, .70, .57], hair: [[.20, .10, .075], [.40, .21, .145]] },
    malakor: { ...MAL, old: 1, skin: [.91, .74, .65], hair: [[.46, .46, .53], [.72, .72, .78]], brows: [.60, .60, .68] }
  };
  // a new person: base, looks, and what differs from the base's drawn style
  const add = (who, base, W, S) => { WHO[who] = { ...(base === 'lyra' ? FEM : MAL), ...W }; F4.STYLE6[who] = { ...F4.STYLE6[base], ...S }; };
  const HIDE = /^(Eyes|Eyebrows|MouthBag)/, BARE = /MI_(Regular|Superhero)_(Fem|M)ale/i;
  let data = null, loading = null;
  const load = () => loading || (loading = fetch('assets/models/npcs/cast_faces.json?v=1').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(async (d) => { for (const k in d.faces) { d.faces[k].kit = F4.shape6(d.faces[k], d); await new Promise((r) => setTimeout(r, 0)); } return data = d; }).catch((e) => { loading = null; console.warn('[cast]', e); return null; }));
  const lin = (c) => new THREE.Color(...c).convertSRGBToLinear();
  // one averaged normal per spot, for the ink line
  function smooth(g) {
    if (g.attributes.hN) return;
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, ids = new Map(), at = new Int32Array(n), S = [], out = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const k = (Math.round(P.getX(i) * 1e4) + 65536) * 68719476736 + (Math.round(P.getY(i) * 1e4) + 65536) * 262144 + Math.round(P.getZ(i) * 1e4) + 65536; let q = ids.get(k); if (q === undefined) { ids.set(k, q = ids.size); S.push(0, 0, 0); } at[i] = q; S[q * 3] += N.getX(i); S[q * 3 + 1] += N.getY(i); S[q * 3 + 2] += N.getZ(i); }
    for (let i = 0; i < n; i++) v.fromArray(S, at[i] * 3).normalize().toArray(out, i * 3);
    g.setAttribute('hN', new THREE.BufferAttribute(out, 3));
  }
  // a film hangs its own effects on the actor's materials (the floor contact, fading into light): the new ones carry them on
  function carry(m, src, gone) {
    const mine = m.onBeforeCompile, hook = src.onBeforeCompile, key = m.customProgramCacheKey, theirs = src.customProgramCacheKey;
    m.color.multiply(src.color);
    m.onBeforeCompile = function (s, r) { mine.call(this, s, r); hook.call(this, s, r); if (gone && s.uniforms.presence) gone.u = s.uniforms.presence; };
    m.customProgramCacheKey = function () { return key.call(this) + '|' + theirs.call(src); };
    return m;
  }
  // in play the old surface's hooks go with the old surface, and the new one asks for the hills itself (mmo_terrain.js)
  function hill(m) { const mine = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = function (s, r) { if (window.injectTerrain) window.injectTerrain(s, m); mine.call(this, s, r); }; m.customProgramCacheKey = function () { return key.call(this) + '|hill'; }; return m; }
  const own = (m, src, W, gone) => W.plain ? hill(m) : carry(m, src, gone);
  const SUN = 'dot(normal,D)));', shaded = (u) => SUN.replace(';', '*(1.-.50*' + u + ');');               // no sun under the jaw
  // skin beside the drawn face is lit by the face's own rule; the neck stands in the shade of the jaw and clears toward the collar
  function skinMat(W, low) {
    const m = new THREE.MeshStandardMaterial({ color: lin(W.skin), roughness: 1, metalness: 0, skinning: true, side: low ? THREE.DoubleSide : THREE.FrontSide }); m.name = 'CastSkin';
    m.onBeforeCompile = (s) => {
      if (window.injectTerrain) window.injectTerrain(s, m);
      s.uniforms.capU = F4.CAP6;
      const f = (v) => v.toFixed(4), top = W.eye + (W.open ? .0270 : .0400) * W.s,
        jaw = low ? `(ss(${f(low - .120)},${f(low - .030)},cP.y)*ss(${f(low + .054)},${f(low + .032)},cP.y)*ss(-.088,-.030,cP.z))` : '0.';
      s.vertexShader = 'varying vec3 cP;\n' + (low ? 'attribute vec3 was;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n cP=${low ? 'was' : 'position'};`);
      if (low) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
       {float k=smoothstep(${f(low + .02)},${f(low + .05)},was.y)*smoothstep(.0,.03,was.z);                  // what is left of the old brow is rounded like the new one
        objectNormal=normalize(mix(objectNormal,normalize(vec3(was.x,(was.y-${f(W.eye - .014 * W.s)})*.5,was.z-(${f(W.brow - .0882 * W.s)}))),.9*k));}`);
      if (low) s.vertexShader = 'varying vec3 vFw;\n' + s.vertexShader.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n vFw=normalize(normalMatrix*(skinMatrix*vec4(0.,0.,1.,0.)).xyz);')
        .replace('#include <shadowmap_vertex>', F4.WHOLE6.shadow(`(bindMatrixInverse*(boneMatX*skinWeight.x+boneMatY*skinWeight.y+boneMatZ*skinWeight.z+boneMatW*skinWeight.w)*bindMatrix*vec4(0.,${f(W.eye - .02)},.03,1.)).xyz`));
      s.fragmentShader = (low ? 'varying vec3 vFw;\n' : '') + 'varying vec3 cP;uniform vec2 capU;\nfloat ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n' + s.fragmentShader.replace('#include <lights_fragment_end>', low ? F4.WHOLE6.light.replace(SUN, shaded(jaw)) : F4.CEL6)
        .replace('#include <clipping_planes_fragment>', low ? `#include <clipping_planes_fragment>
 if(cP.y>${f(low + .034)}&&cP.y<${f(top)}&&cP.z>(cP.y<${f(low + .078)}?${f(W.back[0])}:${f(W.back[1])})&&abs(cP.x)<(cP.z>.02?${f(W.ear)}:.0715))discard;` : '#include <clipping_planes_fragment>')
        .replace('#include <tonemapping_fragment>', `
      {float jawU=${jaw},k=ss(-.65,.65,dot(normal,vec3(-.52,.40,.755))-.16);
       gl_FragColor.rgb*=1.-vec3(.22,.38,.34)*jawU;
       gl_FragColor.rgb+=(1.-.55*jawU)*diffuseColor.rgb*mix(vec3(.80,.66,.65),vec3(1.),k)*vec3(.300,.262,.250);}${F4.LIFT6}
      #include <tonemapping_fragment>`); };
    m.customProgramCacheKey = () => 'castskin' + (low ? W.base : 0);
    return m;
  }
  // cloth and leather: the painted picture, lifted out of the dark so the two tones and the ink can be read
  function clothMat(src, W) {
    const m = src.clone(); if (m.normalScale) m.normalScale.multiplyScalar(.6); m.color.setRGB(1, 1, 1); if (!src.map) { const c = W.trim && W.trim[src.name.replace(/^M_[A-Za-z]+_/, '')]; if (c) m.color.copy(lin(c)); else m.color.copy(src.color); return CR_TOON.paint(W.plain ? m : carry(m, src)); }
    const tint = Array.isArray(W.cloth) ? W.cloth : [W.cloth, W.cloth, W.cloth], U = { cT: { value: new THREE.Vector4(...tint, W.sat === undefined ? .80 : W.sat) }, cD: { value: new THREE.Vector3(...W.dye) } };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = 'uniform vec4 cT;uniform vec3 cD;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n {vec3 c=diffuseColor.rgb;float l=dot(c,vec3(.3,.55,.15));c=mix(vec3(l),c,cT.w);diffuseColor.rgb=max(c,0.)*pow(max(l,.004),-.42)*cT.rgb+cD;}'); };
    m.customProgramCacheKey = () => 'castcloth';
    return CR_TOON.paint(own(m, src, W));
  }
  // strands in two flat tones, read from the hair's own picture
  function hairMat(src, W) {
    const m = src.clone(); m.skinning = true; m.color.setRGB(1, 1, 1); m.roughness = 1; m.metalness = 0; m.metalnessMap = m.roughnessMap = null; if (m.normalScale) m.normalScale.multiplyScalar(.25);
    const base = m.onBeforeCompile;
    m.onBeforeCompile = function (s, r) { base.call(this, s, r); s.uniforms.cA = { value: lin(W.hair[0]) }; s.uniforms.cB = { value: lin(W.hair[1]) };
      s.fragmentShader = 'uniform vec3 cA,cB;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n {float l=pow(dot(diffuseColor.rgb,vec3(.33)),.4545);diffuseColor.rgb=mix(cA,cB,.30+.70*smoothstep(hM-.05,hM+.05,l));}').replace('void main() {', 'uniform float hM;\nvoid main() {'); s.uniforms.hM = { value: tone(src.map) }; };
    m.customProgramCacheKey = () => 'casthair';
    return CR_TOON.paint(own(m, src, W));
  }
  const tones = new WeakMap();
  function tone(map) {                                             // the middle brightness of the strands
    if (!map || !map.image) return .3; if (tones.has(map)) return tones.get(map);
    let r = .3; try { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); /* drawn by the processor: reading it back from the graphics card waited 4 s behind the shaders */ x.drawImage(map.image, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data, L = []; for (let i = 0; i < d.length; i += 4) L.push((d[i] + d[i + 1] + d[i + 2]) / 765); L.sort((a, b) => a - b); r = L[L.length >> 1]; } catch (e) { /* keep the guess */ }
    tones.set(map, r); return r;
  }
  // what a life leaves on a face: years (folds, a line under each eye, the frown), stubble, freckles, a scar, war paint, a seer's mark, soot, sleepless nights
  function life(m, W) {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey, k = W.marks || {};
    const U = { mA: { value: new THREE.Vector4(W.old || 0, k.stubble || 0, k.freckles || 0, k.scar || 0) }, mB: { value: new THREE.Vector4(k.paint || 0, k.seal || 0, k.soot || 0, k.tired || 0) }, mC: { value: lin(k.color || [1, 1, 1]) } };
    m.onBeforeCompile = (s) => { prev.call(m, s); Object.assign(s.uniforms, U);
      s.fragmentShader = `uniform vec4 mA,mB;uniform vec3 mC;
      float mh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
      float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1.,0.)),f.x),mix(mh(i+vec2(0.,1.)),mh(i+1.),f.x),f.y);}
      ` + s.fragmentShader.replace('jawU=ss(.18,.90,fJ)', 'jawU=(1.-.5*min(mA.x,1.))*ss(.18,.90,fJ)').replace('sk=eyeDraw(sk,fp,1.,fA.x);', `{
       float ey=fp.y-fG.x;
       if(mA.x>.001){
       float my=fG.y,t=clamp((sM.z+.0030-fp.y)/(sM.z+.0030-my-.0010),0.,1.),mad=clamp(-fC.y,0.,1.),
         fold=ss(.0011,.0003,abs(ax-mix(.0098,.0182,pow(t,.8))-.0020*max(fB.x,0.)))*ss(.0,.18,t)*ss(1.,.72,t)*step(my,fp.y),
         bag=ss(.0009,.0002,abs(fp.y-(fG.x-.0128+.10*abs(ax-.0290))))*ss(.0165,.0215,ax)*ss(.0400,.0330,ax),
         knit=ss(.0010,.0002,abs(ax-.0036-.10*(ey-.009)))*ss(.0050,.0085,ey)*ss(.0215,.0150,ey)*(.35+.65*mad),
         brow=ss(.0008,.0002,abs(ey-.0275-.0012*cos(ax*150.)))*ss(.024,.014,ax)*(.45+.55*fC.x);
       sk*=1.-vec3(.34,.50,.47)*mA.x*clamp(fold*.95+bag*.55+knit*.9+brow*.5,0.,1.);}
       if(mA.y>0.)sk*=1.-vec3(.20,.17,.10)*mA.y*ss(sM.z-.002,sM.z-.012,fp.y+.010*ss(.016,.050,ax))*(.75+.5*mn(fp*2600.));
       if(mA.z>0.){vec2 q=fp/.0036,c=floor(q);float h=mh(c),d=length(q-c-.3-.4*vec2(mh(c+7.),mh(c+13.)));
         sk*=1.-vec3(.16,.32,.36)*mA.z*ss(.26,.12,d)*step(.42,h)*exp(-pow((ax-.024)/.020,2.)-pow((ey+.0200)/.0085,2.));}
       if(mA.w>0.){vec2 a=vec2(.0365,fG.x+.0275),b=vec2(.0285,fG.x-.0310),v=b-a,w=fp-a;float t=clamp(dot(w,v)/dot(v,v),0.,1.),d=length(w-v*t),e=(.0011+.0006*sin(t*9.))*ss(.0,.2,t)*ss(1.,.8,t);
         sk=mix(sk,sk*vec3(1.02,.66,.62),mA.w*ss(e+.0009,e,d));sk=mix(sk,sk*1.18+.02,mA.w*.7*ss(e*.55,e*.2,d));}
       if(mB.x>0.){float a=ss(.0205,.0235,ax)*ss(.0500,.0440,ax),y=ey+.0185+.12*(ax-.03),y2=y+.0062;
         sk=mix(sk,mC,.88*min(mB.x,1.)*a*max(ss(.0019,.0014,abs(y)),ss(.0015,.0010,abs(y2))*ss(.0460,.0400,ax)));}
       if(mB.y>0.){vec2 q=vec2(ax,ey-.0275);float d=q.x/.0046+abs(q.y)/.0078;
         sk=mix(sk,mC,mB.y*max(max(ss(1.08,.96,d)*ss(.58,.70,d),ss(.30,.18,d)),ss(.0012,.0007,length(vec2(ax-.0085,q.y+.0010)))));}
       if(mB.z>0.)sk*=1.-vec3(.42,.42,.38)*mB.z*ss(.50,.72,mn(fp*210.+3.1))*max(exp(-pow((fp.x-.036)/.014,2.)-pow((ey+.026)/.010,2.)),.8*exp(-pow((fp.x+.012)/.016,2.)-pow((ey-.028)/.008,2.)));
       if(mB.w>0.)sk*=1.-vec3(.24,.34,.22)*mB.w*exp(-pow((ax-.0300)/.0125,2.)-pow((ey+.0135)/.0042,2.));}
      sk=eyeDraw(sk,fp,1.,fA.x);`); };
    m.customProgramCacheKey = () => key.call(m) + '|life';
  }
  // the same skull, another person: a wider or narrower jaw, a longer or shorter chin, hollow or full cheeks (metres and ratios; the paint moves with the skin)
  function bend(o, D, W) {
    const s = W.shape; if (!s) return;
    const P = o.geometry.attributes.position, R = o.geometry.attributes.fRest, e = D.ez, n = D.n, bump = (v, a, b) => { const t = (v - a) / b; return Math.exp(-t * t); }, up = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < P.count; i++) {
      const x = R.getX(i), y = R.getY(i), z = R.getZ(i), front = 1 - up(.030, .062, y), low = up(e - .012, n.bot + .012, z) * up(n.bot - .030, n.bot - .006, z) * front, chin = up(n.mz - .002, n.bot + .004, z) * up(n.bot - .034, n.bot - .008, z) * front;
      const jaw = 1 + (s.jaw || 0) * low + (s.chin || 0) * chin * bump(x, 0, .030), ck = (s.cheek || 0) * bump(z, (e + n.mz) / 2 - .004, .013) * bump(Math.abs(x), .040, .014) * front;
      P.setX(i, (P.getX(i) - D.cx) * jaw + D.cx + Math.sign(x) * ck * .6); P.setY(i, P.getY(i) - (s.long || 0) * chin); P.setZ(i, P.getZ(i) + ck);
    }
    P.needsUpdate = true;
  }
  const cuts = new WeakMap();
  function cutHead(mesh, W, D, tight) { let g = cuts.get(mesh.geometry); if (!g) cuts.set(mesh.geometry, g = cutHead0(mesh, W, D, tight)); return g; }
  function cutHead0(mesh, W, D, tight) {
    const g = mesh.geometry, P = g.attributes.position, ix = g.index.array, keep = [], low = W.eye - (D.ez - D.bot) * W.s, top = W.eye + (W.open ? .0270 : .0400) * W.s, line = [];
    for (let t = 0; t < ix.length; t += 3) {
      let x = 0, y = 0, z = 0, lo = 9, hi = 0; for (let k = 0; k < 3; k++) { const i = ix[t + k]; x += Math.abs(P.getX(i)) / 3; y += P.getY(i) / 3; z += P.getZ(i) / 3; lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
      if (lo > low + .036 && hi < top && z > -.012 && x < .060) continue;           // well inside the new face; the shader cuts the rest to a clean line
      keep.push(ix[t], ix[t + 1], ix[t + 2]);
      if (!(z > (y < low + .100 ? -.085 : -.045) && y > low - .040 && y < top + .030 && x < W.ear)) line.push(ix[t], ix[t + 1], ix[t + 2]);      // no ink along the seam
    }
    // the old throat and chin draw in behind the new neck
    const Q = new Float32Array(P.count * 3), A = W.neck[0], R = W.neck[1] * .965;
    // and the shoulders stay under the clothes: a high collar starts at the throat, a shirt further out
    const N = g.attributes.normal, fem = W.base === 'lyra', c0 = tight ? (fem ? .034 : .050) : .085, c1 = tight ? (fem ? .062 : .076) : .112, rim = tight ? (fem ? 1.545 : 1.600) : (fem ? 1.520 : 1.560), st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const r = Math.hypot(x, z - A), k = Math.max(0, Math.min(1, (y - low + .044) / .016));
      if (k > 0 && y < low + .070 && z > A - .010 && r > R) { const f = 1 + (R / r - 1) * k; x *= f; z = A + (z - A) * f; }
      // inside a high collar the neck keeps the width of the drawn one and runs straight down; only what lies below the collar tucks in (else a thin stalk shows under the jaw)
      const up = .045 * st(-.004, -.030, z - A), c = tight ? st(rim - .080, rim - .062, y) * (1 - st(low - .010 + up, low + .010 + up * 1.4, y)) : 0, rn = fem ? R : .0590, rr = Math.hypot(x, z - A);
      if (c > 0 && rr > rn) { const f = 1 + (rn / rr - 1) * c; x *= f; z = A + (z - A) * f; }
      { const s = (tight ? 1 - st(rim - .080, rim - .062, y) : 1) * .024 * st(c0, c1, Math.hypot(P.getX(i), P.getZ(i) - A)) * st(rim + .010, rim - .012, y); if (s > 0) { const u = s / (Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) || 1); x -= N.getX(i) * u; y -= N.getY(i) * u; z -= N.getZ(i) * u; } }   // (film models keep whole-number normals)
      Q[i * 3] = x; Q[i * 3 + 1] = y; Q[i * 3 + 2] = z;
    }
    const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.BufferAttribute(Q, 3)); n.setAttribute('was', P); for (const k of [ 'normal', 'uv', 'skinIndex', 'skinWeight']) if (g.attributes[k]) n.setAttribute(k, g.attributes[k]); n.setIndex(keep); n.userData.ink = new THREE.BufferAttribute(new Uint16Array(line), 1);
    return n;
  }
  // a piece that rides on the head: another model's hair, or something made here
  function onHead(head, i, g, bind) {
    const n = new THREE.BufferGeometry(), c = g.attributes.position.count, a = new Uint16Array(c * 4), w = new Float32Array(c * 4), M = head.bindMatrix.clone().invert(); if (bind) M.multiply(bind);
    for (let k = 0; k < c; k++) { a[k * 4] = i; w[k * 4] = 1; }
    const p = new Float32Array(c * 3), q = new Float32Array(c * 3), v = new THREE.Vector3(), N3 = new THREE.Matrix3().getNormalMatrix(M);
    for (let k = 0; k < c; k++) { v.fromBufferAttribute(g.attributes.position, k).applyMatrix4(M).toArray(p, k * 3); v.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(N3).normalize().toArray(q, k * 3); }
    n.setAttribute('position', new THREE.BufferAttribute(p, 3)); n.setAttribute('normal', new THREE.BufferAttribute(q, 3)); if (g.attributes.uv) n.setAttribute('uv', g.attributes.uv);
    n.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); n.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); n.setIndex(g.index); return n;
  }
  function ride(head, g, m, name) {
    const o = new THREE.SkinnedMesh(g, m); o.name = name; o.bind(head.skeleton, head.bindMatrix); o.bindMatrixInverse.copy(head.bindMatrixInverse);
    o.position.copy(head.position); o.quaternion.copy(head.quaternion); o.scale.copy(head.scale); o.frustumCulled = false; o.castShadow = true; head.parent.add(o); return o;
  }
  const swaps = new Map();
  const wear = (model, who, opt) => { const it = steps(model, who, opt); let r; while (!(r = it.next()).done); return r.value; };
  // the same work in slices of a few milliseconds, while the player is still fighting
  async function dress(model, who, pause, opt) { const it = steps(model, who, opt); let r; while (!(r = it.next()).done) await pause(); return r.value; }
  // opt.hold (in play): nothing changes on screen until f.commit(), f.jobs = what has to be linked first
  // opt (in play): plain = drop the old materials' hooks; hairFrom(key) = a loaded model to borrow hair from
  function* steps(model, who, opt) {
    let W = WHO[who]; const D = W && data && data.faces[W.base]; if (!D || !model) return null;
    if (opt && opt.plain) W = { ...W, plain: 1 };
    if (model.userData.cast) return model.userData.cast;
    let head = null; const all = [];
    model.traverse((o) => { if (o.isMesh) { all.push(o); if (o.isSkinnedMesh && W.head.test(o.name)) head = o; } });
    const sk = head && head.skeleton, i = sk ? sk.bones.findIndex((b) => /^head$/i.test(b.name)) : -1; if (i < 0) return null;
    const U = { fA: { value: new THREE.Vector4() }, fB: { value: new THREE.Vector4() }, fC: { value: new THREE.Vector4() }, fD: { value: new THREE.Vector4() }, fFill: { value: 1 }, cSkin: { value: lin(W.skin) } };
    const hold = !!(opt && opt.hold), late = [], jobs = [], put = (m, k, v) => { if (hold) late.push([m, k, v]); else m[k] = v; };
    yield; const o = F4.build6(who, { ...data, faces: { [who]: D } }, U); bend(o, D, W); yield; U.sH.value.set(.0415, 0, W.open); if (W.brows) { const k = lin(W.skin), c = lin(W.brows); U.cBrow.value.setRGB(c.r / k.r / .72, c.g / k.g / .72, c.b / k.b / .72); }
    o.matrixAutoUpdate = false;
    o.matrix.copy(sk.boneInverses[i]).multiply(head.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(0, W.eye, W.brow - .0302 * W.s)).multiply(new THREE.Matrix4().makeScale(W.s, W.s, W.s)).multiply(new THREE.Matrix4().makeTranslation(0, -D.ez, 0));
    if (hold) { o.visible = false; late.push([o, 'visible', true]); jobs.push([o, o.material]); } sk.bones[i].add(o);
    { const m = o.material, prev = m.onBeforeCompile; m.onBeforeCompile = (s) => { prev.call(m, s); s.fragmentShader = s.fragmentShader.replace(SUN, shaded('ss(.15,.95,fJ)')); }; m.customProgramCacheKey = () => 'castface' + W.base; }
    life(o.material, W); if (W.base === 'malakor') o.receiveShadow = head.receiveShadow = false;
    const cut = cutHead(head, W, D, all.some((m) => /Ranger_Body$/.test(m.name))); put(head, 'castShadow', false); put(head, 'geometry', cut); yield;
    const gone = { u: null }, first = [].concat(head.material)[0], inks = []; let skin = null; if (W.plain) hill(o.material); else { U.cSkin.value.multiply(first.color); carry(o.material, first, gone); } o.material.color.setRGB(1, 1, 1);
    const neck = skinMat(W, W.eye - (D.ez - D.bot) * W.s);
    // hair borrowed from another of the four models: the heads are the same two
    const lend = W.hairFrom && opt && opt.lib && opt.lib(W.hairFrom[0]);
    if (lend) {
      for (const want of W.hairFrom.slice(1)) { const id = W.hairFrom[0] + want; let g = swaps.get(id), from = null; lend.traverse((q) => { if (!from && q.isSkinnedMesh && q.name.indexOf(want) === 0) from = q; });
      if (from) { if (!g) swaps.set(id, g = onHead(head, i, from.geometry, from.bindMatrix)); for (const m of all) if (/^Hair_(?!Beard|Lent)/.test(m.name)) { m.userData.lent = 1; put(m, 'visible', false); } const h = ride(head, g, from.material, 'Hair_Lent'); all.push(h); if (hold) { h.visible = false; h.userData.wait = 1; put(h, 'visible', true); } yield; } }
    }
    if (W.extra) for (const [name, make, color] of W.extra) { let g = swaps.get(name + W.base); if (!g) { g = make(W, THREE); swaps.set(name + W.base, g = onHead(head, i, g)); } const m = new THREE.MeshStandardMaterial({ color: lin(color), skinning: true, side: THREE.DoubleSide }); m.name = 'Extra'; if (W.plain) hill(m); const h = ride(head, g, m, name); all.push(h); h.userData.made = 1; if (hold) { h.visible = false; h.userData.wait = 1; put(h, 'visible', true); } }
    for (const m of all) {
      if (HIDE.test(m.name) || (W.hide && W.hide.test(m.name))) { put(m, 'visible', false); continue; } if (m.userData.lent || !m.visible && !m.userData.wait) continue;
      const src = [].concat(m.material)[0], g0 = m.geometry; if (!src || !src.isMeshStandardMaterial) continue; if (m === head) m.geometry = cut;
      if (m === head) m.material = own(neck, src, W); else if (BARE.test(src.name)) m.material = skin || (skin = own(skinMat(W), src, W));
      else if (m.userData.made) CR_TOON.paint(src);
      else if (/Hair/.test(m.name)) m.material = hairMat(src, W);
      else m.material = clothMat(src, W);
      if (m.isSkinnedMesh) { smooth(m.geometry); const k = CR_TOON.outline(m, !hold); inks.push(k); if (hold && k) { k.visible = false; jobs.push([k, k.material]); } }
      if (hold) { jobs.push([m, m.material]); late.push([m, 'material', m.material]); m.material = src; m.geometry = g0; }                 // back to the old look until all of it is ready
      if (m.isSkinnedMesh) yield;
    }
    const f = { mesh: o, uniforms: U, who, W, inks, jobs, commit() { for (const [m, k, v] of late) m[k] = v; late.length = 0; }, act(p, gaze) { f.seen = 0;
      U.fA.value.set(p.eyeBlink_L || 0, p.eyeBlink_R || 0, 0, (p.jawOpen || 0) * .95);
      U.fB.value.set((p.mouthSmile || 0) * 1.5, Math.min(1, (p.mouthFrown || 0) * 1.4), p.mouthWide || 0, p.mouthO || 0);
      U.fC.value.set(p.browUp || 0, Math.max(-1, Math.min(1, (p.browSad || 0) * 1.5 - (p.browAngry || 0) * 1.5)), 0, 0);
      U.fD.value.set((gaze ? gaze[0] : 0) / 20, (gaze ? gaze[1] : 0) / 13, 0, Math.max(0, (p.browSad || 0) - .75));
      const line = !f.far && !f.echo && !(gone.u && gone.u.value < .985); for (const k of inks) if (k) k.visible = line;         // no ink on someone made of light
    } };
    // some films steer the old eyes themselves (acting.lyraGaze): their picture's offset and the lids
    let eyes = null; model.traverse((q) => { if (q.name === 'Eyes' && q.material) eyes = [].concat(q.material)[0].map; });
    const lids = head.morphTargetDictionary || {}, w = head.morphTargetInfluences;
    o.onBeforeRender = () => {
      if (eyes && !f.seen) { f.seen = 1; U.fD.value.x -= eyes.offset.x * 10; U.fD.value.y += eyes.offset.y * 10; }
      if (w) for (const [k, c] of [['eyeBlink_L', 'x'], ['eyeBlink_R', 'y']]) if (w[lids[k]]) { U.fA.value[c] = Math.max(U.fA.value[c], w[lids[k]]); w[lids[k]] = 0; }
    };
    f.act({}); return (model.userData.cast = f);
  }
  window.CR_CAST = { load, wear, dress, steps, WHO, add };
})();
