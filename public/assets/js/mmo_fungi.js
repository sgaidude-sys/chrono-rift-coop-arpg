/* =============================================================================
 * CHRONO-RIFT  -  FUNGI
 *
 * One family of toadstools (Mycelord's own colours) and the living roots that lead
 * the hero to him. Shared by the Meadows story (mmo_meadows.js) and the duel
 * arena (mmo_duel.js).
 *
 *  CR_FUNGI.kit()               shared material + three giant toadstool shapes
 *  CR_FUNGI.path(game, a, b)    a winding way from a to b that misses the props
 *  CR_FUNGI.trail(parent, opt)  roots, caps and drifting spores along a path
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined') return;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const _a = V(0,0,0), _b = V(0,0,0);
  const rnd = (seed) => { let s = seed * 7919 + 17; return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; };
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t; };

  // Cap skin in the top 60% of the sheet, gills in the next 20%, stem at the bottom: one map, one material.
  let kit = null;
  function buildKit() {
    if (kit) return kit;
    const paint = (glow) => (c, w, h) => {
      const r = rnd(3), cap = h * .6, gill = h * .2, k = w / 1024;
      if (glow) { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
      else {
        const G = c.createLinearGradient(0, 0, 0, cap); G.addColorStop(0, '#b3a29a'); G.addColorStop(.45, '#a3948c'); G.addColorStop(.85, '#857c72'); G.addColorStop(1, '#4f4a42'); c.fillStyle = G; c.fillRect(0, 0, w, cap);
        for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * cap; c.fillStyle = r() > .5 ? 'rgba(20,28,24,.10)' : 'rgba(196,204,170,.07)'; c.fillRect(x, y, 1 + r() * 2, 5 + r() * 26); }
        c.fillStyle = '#9c9076'; c.fillRect(0, cap, w, gill);
        for (let x = 0; x < w; x += 7) { c.fillStyle = r() > .5 ? '#5a5245' : '#c4b796'; c.fillRect(x, cap, 2.6, gill); }
        const S = c.createLinearGradient(0, cap + gill, 0, h); S.addColorStop(0, '#d2c9b0'); S.addColorStop(.6, '#aca288'); S.addColorStop(1, '#5c5a42'); c.fillStyle = S; c.fillRect(0, cap + gill, w, h);
        for (let i = 0; i < 700; i++) { c.fillStyle = r() > .5 ? 'rgba(34,32,22,.2)' : 'rgba(222,214,184,.12)'; c.fillRect(r() * w, cap + gill + r() * h * .2, 1.4, 12 + r() * 40); }
      }
      const q = rnd(9);                                                      // purple blotches like his own cap
      for (let i = 0; i < 34; i++) {
        const x = q() * w, y = cap * (.06 + q() * .86), s = (12 + q() * 30 * (.4 + y / cap)) * k;
        for (const X0 of [x - w, x, x + w]) {
          const G = c.createRadialGradient(X0, y, s * .1, X0, y, s);
          if (glow) { G.addColorStop(0, 'rgba(120,84,150,.16)'); G.addColorStop(1, 'rgba(0,0,0,0)'); } else { G.addColorStop(0, 'rgba(118,76,122,.92)'); G.addColorStop(.72, 'rgba(98,62,104,.85)'); G.addColorStop(.86, 'rgba(74,52,92,.45)'); G.addColorStop(1, 'rgba(74,52,92,0)'); }
          c.fillStyle = G; c.beginPath(); c.ellipse(X0, y, s, s * .8, 0, 0, 7); c.fill();
        }
      }
      if (glow) { const G = c.createLinearGradient(0, cap, 0, cap + gill); G.addColorStop(0, 'rgba(120,255,190,.75)'); G.addColorStop(1, 'rgba(70,190,150,.5)'); for (let x = 3; x < w; x += 7) { c.fillStyle = G; c.fillRect(x, cap, 3, gill); } }
    };
    const map = tex(1024, 1024, paint(false)), em = tex(512, 512, paint(true));
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: .55, bumpMap: map, bumpScale: .035, roughness: .92, metalness: 0 });
    if (window.CR_PBR && CR_PBR.on) {                                         // thin flesh lets the sun through at the rim; the skin is waxy where it is dark, dry where pale
      const prev = mat.onBeforeCompile; mat.envMapIntensity = .8;
      mat.onBeforeCompile = function (S, r) {
        prev.call(this, S, r);
        S.fragmentShader = S.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float capL = dot(diffuseColor.rgb, vec3(.3, .59, .11)), under = 1. - smoothstep(.40, .44, vUv.y);
          roughnessFactor = mix(.42, .92, smoothstep(.08, .34, capL)); diffuseColor.rgb *= mix(1., .62, under * smoothstep(.18, .34, vUv.y));`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            { float nl = dot(geometry.normal, directionalLights[0].direction), tr = pow(clamp(dot(-geometry.viewDir, directionalLights[0].direction), 0., 1.), 3.);
              reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (vec3(.20, .12, .08) * max(0., (nl + .6) / 1.6 - max(nl, 0.)) + vec3(.55, .30, .16) * tr * smoothstep(.40, .55, vUv.y)); }
          #endif`);
      };
      mat.customProgramCacheKey = () => 'cr-cap-p' + !!mat.userData.noTerrain;
    }
    // profile: radius, height, place on the sheet
    const rows = [[0, 1.0, 0.004], [.16, .985, .05], [.36, .93, .14], [.58, .82, .26], [.78, .66, .4], [.93, .48, .52], [1, .33, .59], [.985, .26, .6], [.93, .25, .605], [.7, .33, .68], [.45, .37, .74], [.2, .36, .79],
      [.19, .34, .81], [.16, .1, .87], [.17, -.4, .92], [.21, -.8, .97], [.3, -1, .995]];
    const make = (seed, lump, seg) => {
      const r = rnd(seed), pos = [], uv = [], idx = [], ph = [r() * 6, r() * 6, r() * 6];
      rows.forEach(([R, y, v], i) => { for (let s = 0; s <= seg; s++) {
        const a = s / seg * Math.PI * 2, cap = i < 9 ? R : 0, w = 1 + lump * cap * (.6 * Math.sin(a * 2 + ph[0]) + .4 * Math.sin(a * 5 + ph[1])), dy = cap * lump * .55 * Math.sin(a * 3 + ph[2]);
        pos.push(Math.cos(a) * R * w, y + dy, Math.sin(a) * R * w); uv.push(s / seg * 2, 1 - v); } });
      for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < seg; s++) { const a = i * (seg + 1) + s, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals();
      const N = G.attributes.normal; for (let i = 0; i < rows.length; i++) { const a = i * (seg + 1), b = a + seg; _a.fromBufferAttribute(N, a).add(_b.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, _a.x, _a.y, _a.z); N.setXYZ(b, _a.x, _a.y, _a.z); }
      G.translate(0, 1, 0); G.scale(1, .5, 1);                                        // foot on the ground, one unit tall
      return G;
    };
    return (kit = { mat, geo: [make(1, .1, 40), make(2, .14, 40), make(3, .12, 40)], small: make(4, .13, 14) });
  }

  // ---- the way there: a straight line with a slow meander, so the grass shader can part along it for free
  const offset = (P, s) => { const u = Math.max(0, Math.min(1, s / P.len)); const e = u * (1 - u); return P.amp * Math.sin(P.freq * s + P.phase) * Math.min(1, 6.4 * e) + (P.bow || 0) * 4 * e; };
  function pointAt(P, s, side, out) { const o = offset(P, s) + (side || 0); return out.set(P.x + P.dx * s + P.dz * o, 0, P.z + P.dz * s - P.dx * o); }
  function makePath(game, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.max(.01, Math.hypot(dx, dz)), P = { x: a.x, z: a.z, dx: dx / len, dz: dz / len, len, amp: 0, freq: 6.2832 / 24, phase: 0, bow: 0 };
    let best = -1e9, keep = P;
    // bend round big things first, then meander
    for (const bow of [0, 5, -5, 9, -9, 14, -14, 19, -19]) for (const amp of [2.4, -2.4, 1.4]) for (let k = 0; k < 4; k++) {
      if (Math.abs(bow) > len * .3) continue;
      const Q = Object.assign({}, P, { bow, amp: Math.min(Math.abs(amp), len * .09) * Math.sign(amp), phase: k * .8, freq: 6.2832 / (21 + k * 3) }); let sc = Math.abs(Q.amp) * .3 - Math.abs(bow) * .22;
      for (let s = 2; s < len - 1; s += 1.6) { pointAt(Q, s, 0, _a); if (game.mqClear && !game.mqClear(_a.x, _a.z, .9)) sc -= 3; }
      if (sc > best) { best = sc; keep = Q; }
    }
    return keep;
  }
  const lateral = (P, x, z) => { const s = (x - P.x) * P.dx + (z - P.z) * P.dz; return { s, d: Math.abs((x - P.x) * P.dz - (z - P.z) * P.dx - offset(P, s)) + Math.max(0, -s, s - P.len) }; };

  const RINGS = 2400, SIDES = 5, CAPS = 220, MOTES = 200;
  function trail(parent, opt) {
    const grp = new THREE.Group(), age = { value: 0 }, K = buildKit();
    // --- roots: flattened tubes that dive in and out of the soil
    const G = new THREE.BufferGeometry(), nV = RINGS * SIDES;
    for (const [n, w] of [['position', 3], ['normal', 3], ['color', 3], ['way', 2]]) G.setAttribute(n, new THREE.BufferAttribute(new Float32Array(nV * w), w));
    G.setIndex(new THREE.BufferAttribute(new Uint16Array((RINGS - 1) * (SIDES - 1) * 6), 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0 });
    mat.userData.noTerrain = true;
    mat.onBeforeCompile = (S) => {
      S.uniforms.uAge = age;
      S.vertexShader = 'attribute vec2 way; varying vec2 vWay; uniform float uAge;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWay = way; transformed.y -= .55*(1.-smoothstep(0.,2.6,uAge*15.-way.x));');
      S.fragmentShader = 'varying vec2 vWay; uniform float uAge;\n' + S.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float beat = pow(.5+.5*sin(vWay.x*.52-uAge*3.6), 7.), vein = pow(max(0.,1.-abs(vWay.y)), 2.2);
        float front = smoothstep(3.2,0.,abs(uAge*15.-vWay.x-1.5));
        totalEmissiveRadiance += vec3(.20,.92,.55)*vein*(.10+1.1*beat+1.5*front);`);
    };
    mat.customProgramCacheKey = () => 'cr-roots-1';
    const roots = new THREE.Mesh(G, mat); roots.receiveShadow = true; roots.frustumCulled = false;
    // --- caps: small at the start, a thicket at the end, every one leaning the way to go
    const cg = K.small.clone(), cm = K.mat.clone(); cg.setAttribute('distanceAlong', new THREE.InstancedBufferAttribute(new Float32Array(CAPS), 1));
    cm.userData.noTerrain = true; cm.emissiveIntensity = .8;
    cm.onBeforeCompile = (S) => { S.uniforms.uAge = age; S.vertexShader = 'attribute float distanceAlong; uniform float uAge;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float gr = clamp((uAge*15.-distanceAlong)/7.,0.,1.); transformed *= gr*(1.+.55*sin(gr*3.14159)*(1.-gr));'); };
    cm.customProgramCacheKey = () => 'cr-rootcaps-1';
    const caps = new THREE.InstancedMesh(cg, cm, CAPS); caps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPS * 3).fill(1), 3); caps.frustumCulled = false; caps.castShadow = true; caps.receiveShadow = true;
    // --- spores drifting towards the goal
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3)); mg.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(MOTES * 4), 4));
    const motes = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAge: age },
      vertexShader: `attribute vec4 flow; uniform float uAge; varying float a;
        void main(){ float u = fract(uAge*.16+flow.w), t = uAge*.9+flow.w*40.;
          vec3 q = position+vec3(flow.x,0.,flow.y)*(u-.5)*5.+vec3(sin(t)*.25,u*.55+sin(t*1.3)*.12,cos(t*.8)*.25);
          vec4 p = modelViewMatrix*vec4(q,1.); a = sin(u*3.14159)*smoothstep(0.,4.,uAge*15.-flow.z)*(.35+.65*fract(flow.w*7.));
          gl_Position = projectionMatrix*p; gl_PointSize = clamp(74./max(1.,-p.z),1.6,9.); }`,
      fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(.72,1.,.68,a*(exp(-26.*d*d)+.6*exp(-190.*d*d))*.85); }` }));
    motes.frustumCulled = false;
    grp.add(roots, caps, motes); grp.userData.age = age;
    retarget(grp, opt); parent.add(grp);
    return grp;
  }

  // Rewrites the same buffers, so the second leg (Mossbelly to the Ring) allocates nothing.
  function retarget(grp, opt) {
    const [roots, caps, motes] = grp.children, P = opt.path, ground = opt.ground || (() => 0), clear = opt.clear || (() => true), road = opt.road || (() => 99), r = rnd(opt.seed || 5);
    grp.userData.age.value = 0; grp.userData.path = P;
    const A = roots.geometry.attributes, I = roots.geometry.index; let ring = 0, tri = 0; const p = V(0,0,0), q = V(0,0,0);
    const tones = [[.105, .068, .040], [.150, .105, .062], [.075, .080, .050]], ends = [];
    // one strand: get(s, out) gives the ground position; radius fades at both ends
    const strand = (n, get, rad, way, tone, dip) => {
      if (ring + n > RINGS) return;
      const first = ring, ph = r() * 9, c = tones[tone % 3];
      for (let i = 0; i < n; i++, ring++) {
        const u = i / Math.max(1, n - 1); get(u, p); get(Math.min(1, u + .02), q); if (q.distanceToSquared(p) < 1e-8) { get(Math.max(0, u - .02), q); q.sub(p).negate().add(p); }
        const tx = q.x - p.x, tz = q.z - p.z, l = Math.hypot(tx, tz) || 1, nx = tz / l, nz = -tx / l, w = rad * (.35 + .65 * Math.min(1, 4 * u * (1 - u) + (opt.fat || 0) * u)) * (.85 + .25 * Math.sin(u * n * .9 + ph));
        const gy = ground(p.x, p.z) - dip * rad * (.5 + .5 * Math.sin(u * n * .33 + ph)) - .02, d = way(u);
        for (let k = 0; k < SIDES; k++) {
          const a = (k / (SIDES - 1) - .5) * 3.0, cx = Math.sin(a), cy = Math.cos(a), at = ring * SIDES + k;
          A.position.setXYZ(at, p.x + nx * cx * w, gy + cy * w * .8 + (cy < .2 ? -.05 : 0), p.z + nz * cx * w); A.normal.setXYZ(at, nx * cx, cy, nz * cx);
          const s = .7 + .5 * cy + .16 * Math.sin(u * n * 2.1 + k * 2); A.color.setXYZ(at, c[0] * s, c[1] * s, c[2] * s); A.way.setXY(at, d, cx * 1.15);
        }
        if (i) for (let k = 0; k < SIDES - 1; k++) { const b = ring * SIDES + k, e = b - SIDES; I.setX(tri++, e); I.setX(tri++, b); I.setX(tri++, e + 1); I.setX(tri++, e + 1); I.setX(tri++, b); I.setX(tri++, b + 1); }
      }
      return first;
    };
    const L = P.len, steps = Math.min(420, Math.max(4, Math.round(L * 3.4)));
    if (L > 4) {
      strand(steps, (u, o) => pointAt(P, u * L, .16 * Math.sin(u * L * .9), o), .27, (u) => u * L, 0, .5);
      strand(steps, (u, o) => pointAt(P, u * L, .62 * Math.sin(u * L * .55 + 1) + .12, o), .16, (u) => u * L, 1, .8);
      strand(steps, (u, o) => pointAt(P, u * L, -.75 * Math.sin(u * L * .43 + 2.2) - .1, o), .13, (u) => u * L, 2, .9);
      // side roots feel their way out and end in a cluster of caps
      for (let s = 2.5; s < L - 1.5; s += 2.4 + L * .012 + r() * 2.2 - 1.1 * (s / L)) {
        const side = r() > .5 ? 1 : -1, len = 1.1 + r() * 1.5 + s / L * .6, fwd = .8 + r() * 1.6, curl = (r() - .5) * 1.4, s0 = s;
        const get = (u, o) => pointAt(P, s0 + fwd * u, side * (.1 + len * u) + curl * Math.sin(u * 3.1), o);
        strand(12, get, .1 + r() * .05, (u) => s0 + u * len * 1.4, (r() * 3) | 0, .9);
        get(1, p); ends.push([p.x, p.z, s0 + len * 1.4]);
      }
    }
    // a colony round the goal: strands splay out from it like a hand
    if (opt.colony) for (let i = 0; i < 11; i++) {
      const a0 = i / 11 * 6.2832 + r() * .4, R = 3.4 + r() * 3, bend = (r() - .5) * 1.1, c = opt.colony;
      strand(22, (u, o) => o.set(c.x + Math.sin(a0 + bend * u) * (.8 + R * u), 0, c.z + Math.cos(a0 + bend * u) * (.8 + R * u)), .17 * (1 - .3 * r()), (u) => L + u * R, i % 3, .7);
    }
    roots.geometry.setDrawRange(0, tri); for (const n in A) A[n].needsUpdate = true; I.needsUpdate = true;
    // caps
    const N = new THREE.Object3D(), along = caps.geometry.attributes.distanceAlong, tint = new THREE.Color(), from = opt.from || [1, 1, 1], to = opt.to || [1, 1, 1]; let n = 0;
    const cap = (x, z, h, w, d, lean) => {
      if (n >= CAPS || road(x, z) < 5 || !clear(x, z, .25)) return;
      N.position.set(x, ground(x, z) - .03, z); N.rotation.set(0, 0, 0); N.scale.set(h * w, h, h * w);
      // tip the crown towards the goal, then spin it about its own stem
      N.quaternion.setFromAxisAngle(_a.set(P.dz, 0, -P.dx), lean).multiply(new THREE.Quaternion().setFromAxisAngle(_b.set(0, 1, 0), r() * 6.28)); N.updateMatrix(); caps.setMatrixAt(n, N.matrix);
      const u = Math.min(1, d / Math.max(1, L)), v = .82 + r() * .3; tint.setRGB((from[0] + (to[0] - from[0]) * u) * v, (from[1] + (to[1] - from[1]) * u) * v, (from[2] + (to[2] - from[2]) * u) * v); caps.setColorAt(n, tint); along.setX(n++, d);
    };
    for (const [x, z, d] of ends) {
      const u = d / L, big = .52 + .75 * u * u, m = 2 + Math.floor(r() * 2 + u * 2.2);
      for (let i = 0; i < m; i++) { const a = r() * 6.28, R = i ? .18 + r() * .5 * (1 + u) : 0; cap(x + Math.cos(a) * R, z + Math.sin(a) * R, big * (i ? .45 + r() * .4 : 1 + r() * .3), .52 + r() * .22, d + i * .4, .16 + r() * .2); }
    }
    if (opt.colony) for (let i = 0; i < 34; i++) { const a = i * 2.4 + r() * .5, R = 2.4 + (i % 7) * .62 + r() * .5, h = i % 5 === 0 ? 1.5 + r() * .9 : .3 + r() * .6; cap(opt.colony.x + Math.cos(a) * R, opt.colony.z + Math.sin(a) * R, h, i % 5 === 0 ? .42 + r() * .12 : .5 + r() * .25, L + R, (r() - .5) * .3); }
    caps.count = n; caps.instanceMatrix.needsUpdate = along.needsUpdate = caps.instanceColor.needsUpdate = true;
    // spores
    const M = motes.geometry.attributes, mN = Math.min(MOTES, Math.round(L * 1.9) + (opt.colony ? 24 : 0));
    for (let i = 0; i < mN; i++) {
      const c = opt.colony && i >= mN - 24, s = r() * L; if (c) p.set(opt.colony.x + (r() - .5) * 8, 0, opt.colony.z + (r() - .5) * 8); else pointAt(P, s, (r() - .5) * 2.6, p);
      M.position.setXYZ(i, p.x, ground(p.x, p.z) + .3 + r() * .9, p.z); M.flow.setXYZW(i, c ? 0 : P.dx, c ? 0 : P.dz, c ? L : s, r());
    }
    motes.geometry.setDrawRange(0, mN); M.position.needsUpdate = M.flow.needsUpdate = true;
    return grp;
  }

  window.CR_FUNGI = { kit: buildKit, path: makePath, pointAt, lateral, trail, retarget };
})();
