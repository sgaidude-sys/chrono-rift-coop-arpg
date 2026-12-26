/* =============================================================================
 * Chrono-Rift — giant-boss VFX (prototype) + the VFX lab (?vfxlab)
 *
 *  Boss moves are timelines: a ground warning that fills up, a wind-up, the impact and the
 *  aftermath. They are built from the skill-VFX kit (mmo_skillvfx.js: flash, shock, sparks,
 *  ground lights, camera kick) plus three boss-scale pieces made here:
 *    • warning decal  — red line / circle on the ground that fills toward the moment of impact
 *    • Dive Burn      — three rows of rolling flames over a moving bed of hot coals
 *    • scorch         — charred strip with glowing cracks that cools over a few seconds
 *  Everything is pooled, follows the terrain, and has a lighter phone tier (fewer embers,
 *  one ground light, no shockwave).
 *
 *  First move: Ignaroth's DIVE BURN. The real fight would call bfxDiveBurn(from, dir, opts)
 *  from the boss AI on every client (the host sends "move + start point + direction"), so the
 *  effect never has to be synced frame by frame.
 *
 *  ?vfxlab adds a small panel: play once / loop, warning time, length, speed and Full / Phone
 *  quality. The line is laid across the screen through the hero, so you can practise the dodge.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const LAB = new URLSearchParams(location.search).has('vfxlab');
  const TERR = window.TERRAIN_GLSL || 'float terrainHeightAt(vec2 p){ return 0.0; }';
  const TU = window.TERRAIN_UNIFORMS || {};
  const NOISE = `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < FBM_N; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

  // phones / low quality: the noise in the fire and scorch shaders runs 2 octaves instead of 4 (half the
  // per-pixel work on the biggest transparent surfaces); decided once, so each shader compiles once
  const LITE = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
  function mat(vs, fs, uniforms, key, opts) {
    const m = new THREE.ShaderMaterial({
      defines: { FBM_N: LITE ? 2 : 4 },
      uniforms: Object.assign({}, TU, uniforms), vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: opts && opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    if (vs === DECAL_V) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
    m.userData.noTerrain = true;                          // these shaders sit on the terrain themselves
    m.customProgramCacheKey = () => 'cr-bossfx-' + key + (LITE ? '-lite' : '');
    return m;
  }

  // ---- ground decals (warning + scorch): unit strip, x -0.5..0.5 across, z 0..1 along ----
  const DECAL_V = `
    #define GROUND_TOP 1
    ${window.TERRAIN_GLSL ? TERR : 'float groundTopAt(vec2 p){ return 0.0; }'}
    uniform float uLift;
    varying vec2 vL; varying vec2 vW;
    void main() {
      vL = vec2(position.x, position.z);
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += groundTopAt(w.xz) + uLift;               // flat on the ground: a warning lies under everybody's feet, never across their legs
      vW = w.xz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // uShape 0 = line, 1 = circle (vL in -0.5..0.5 both axes, radius 0.5)
  const WARN_F = `
    uniform float uFill; uniform float uAlpha; uniform float uTime; uniform float uShape; uniform vec2 uSize; uniform vec3 uColor;
    varying vec2 vL;
    void main() {
      float edge, front, grain = 0.0;
      if (uShape < 0.5) {
        vec2 m = vec2((.5-abs(vL.x))*uSize.x,min(vL.y,1.0-vL.y)*uSize.y);
        edge = 1.0-smoothstep(.055,.19,min(m.x,m.y));
        front = (uFill-vL.y)*uSize.y;
        // Broken ember seams point down the flight path. Keep the hero visible.
        float phase = vL.y*uSize.y*.38 + abs(vL.x)*uSize.x*.31 - uTime*1.26;
        float seam = abs(fract(phase)-.5);
        grain = (1.0-smoothstep(.024,.071,seam)) * smoothstep(.04,.35,abs(vL.x));
      } else {
        float r = length(vL)*2.0;
        if (r > 1.0) discard;
        edge = 1.0-smoothstep(.055,.19,(1.0-r)*uSize.x*.5);
        front = (uFill-r)*uSize.x*.5;
      }
      float crest = 1.0-smoothstep(.05,.36,abs(front));
      float hot = smoothstep(.74,1.0,uFill);
      float heat = smoothstep(-.04,.10,front);
      float a = min(.97,.24+.17*heat+.13*hot+.72*edge+.28*grain+.58*crest);
      vec3 c = uColor*(.68+.36*heat+.23*hot) + vec3(1.,.55,.17)*(.47*grain+.93*edge+1.24*crest);
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(a * uAlpha, 0.0, 1.0));
    }`;
  const SCORCH_F = `
    ${NOISE}
    uniform float uAge, uAlpha, uSeed, uFront; uniform vec2 uSize;
    varying vec2 vL; varying vec2 vW;
    void main() {
      float behind = (uFront-vL.y)*uSize.y;
      if (behind <= 0.) discard;
      float across = abs(vL.x) * 2.0;
      float n = fbm(vW * 0.35 + uSeed);
      // burnt ground has no ruled edge: it breaks into tongues and islands, and the ends fray like the sides
      float m = fbm(vW * 1.15 + uSeed * 2.0);
      float ends = 1. - smoothstep(0., 4.5, min(vL.y, 1. - vL.y) * uSize.y);
      float far = max(across, ends * .95) + (n - .5) * 1.25 + (m - .5) * .75;
      float shape = (1. - smoothstep(.50, .82, far)) * (1. - smoothstep(.86, 1., across)) * smoothstep(0., 1., behind);
      shape *= .55 + .45 * smoothstep(.34, .60, m + .25 * (1. - across));
      if (shape < 0.01) discard;
      float cracks = (1. - smoothstep(0.0, 0.022, abs(fbm(vW * 0.9 + uSeed * 3.0) - 0.5))) * smoothstep(.35, .8, shape);
      float heat = exp(-uAge * 0.52);                       // the glow cools first, the char stays
      vec3 glow = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.82, 0.34), cracks) * (cracks * 1.9 + 0.3) * heat;
      vec3 c = mix(vec3(0.075, 0.045, 0.035), vec3(.20, .165, .145), smoothstep(.50, .68, m) * (1. - heat)) + glow * (.4 + .6 * shape);   // ash settles as it cools
      gl_FragColor = vec4(min(c, vec3(2.8)), clamp(shape * uAlpha * (0.88 + 0.12 * heat), 0.0, 1.0));
    }`;

  // One pooled draw. The bed is laid down first, then staggered clusters
  // of tapering flames. aRoot stores a fixed XZ anchor in the lane and a
  // per-flame phase. Ring vertices stay in local flame space for the noise.
  const FIRE_V = `
    ${TERR}
    uniform float uTime, uLen, uWidth, uFront, uFade, uSeed;
    attribute vec3 aRoot;
    varying vec3 vLocal;
    varying vec2 vLane;
    varying vec3 vFire;
    void main() {
      vLocal = position;
      vec3 p = position;
      vFire = vec3(aRoot.z, 1., 1.);
      if (aRoot.z >= 1.) {
        // Cinders share this draw. Stagger liftoff behind the moving front.
        float seed = aRoot.z - 1.;
        float age = fract(uTime*(.82+seed*.63)+seed*57.);
        float advance = (uFront-aRoot.y)*uLen;
        float rise = age * smoothstep(0.,4.,advance);
        vLane = aRoot.xy + vec2(sin(seed*92.+age*3.)*.12,.036)*rise;
        vec4 w = modelMatrix * vec4(vLane.x,0.,vLane.y,1.);
        w.y += terrainHeightAt(w.xz) + rise*(3.4+seed*3.2);
        vec4 mv = viewMatrix*w;
        float size = (.65+.65*seed)*sin(age*3.14159)*smoothstep(0.,.8,advance);
        mv.xy += vec2(position.x*.056+position.y*.056*sin(32.*seed),position.y*.125)*size;
        vFire.y = 1.-age;
        gl_Position = projectionMatrix*mv;
        return;
      }
      if (aRoot.z >= 0.) {
        float behind = (uFront-aRoot.y)*uLen;
        float phase = aRoot.z*6.283185 + uSeed;
        float edge = abs(aRoot.x)*2.;
        float fresh = exp(-max(0.,behind)*.088);
        float ignite = smoothstep(-.22,1.3,behind);
        float wave = uTime*(6.7+2.*aRoot.z)-phase;
        float flicker = sin(wave)*.17 + sin(1.72*wave+phase)*.12;
        float vigor = (.58+.42*fresh)*(.9+.1*sin(phase*3.7))*(1.-edge*.68);
        float h = position.y;
        float rise = ignite * mix(.12,1.,uFade);
        float height = rise * vigor * (1.22 + flicker + .28*sin(phase*5.));
        float curl = phase + h*4.2 - uTime*4.6;
        float radius = (1.18+.34*fresh+.24*cos(phase*4.))*(1.-.31*edge)*rise;
        vec2 wind = vec2(.44*sin(curl)+.32*sin(phase), .36*cos(curl)+.44-.96*fresh);
        vec2 xz = position.xz*radius + wind*h*height*1.96;
        p.xz = aRoot.xy + xz / vec2(uWidth,uLen);
        p.y = h*height;
        vec3 n = vec3(position.x, h*.56-.1, position.z);
        vec3 axis = modelMatrix[0].xyz*(n.x/uWidth) + modelMatrix[2].xyz*(n.z/uLen);
        axis.y += n.y;
        vec3 eye = cameraPosition - (modelMatrix*vec4(p,1.)).xyz;
        vFire.y = dot(normalize(axis),normalize(eye));
        vFire.z = vigor;
      }
      vLane = p.xz;
      vec4 w = modelMatrix*vec4(p,1.);
      w.y += terrainHeightAt(w.xz) + (aRoot.z < 0. ? .09 : .015);
      gl_Position = projectionMatrix*viewMatrix*w;
    }`;
  const FIRE_F = `
    ${NOISE}
    uniform float uTime, uFront, uFade, uLen, uWidth, uSeed, uBoost;
    varying vec3 vLocal;
    varying vec2 vLane;
    varying vec3 vFire;
    void main() {
      float behind = (uFront-vLane.y)*uLen;
      float edge = (.5-abs(vLane.x))*uWidth;
      float mask = smoothstep(0.,.48,min(edge,min(behind,vLane.y*uLen)));
      if (mask < .01) discard;
      if (vFire.x >= 1.) {
        vec2 uv = (vLocal.xy-vec2(0.,-.25))*vec2(2.05,1.38);
        float ember = 1.-smoothstep(.1,1.,dot(uv,uv));
        gl_FragColor = vec4(2.4, .62+vFire.y, .12+.43*vFire.y, uFade*mask*ember);
        return;
      }
      float lip = 1.-smoothstep(0.,2.6,behind);
      float heat, a;
      if (vFire.x < 0.) {
        // The moving contact flash breaks up into hot coals between tufts.
        vec2 metres = vLane*vec2(uWidth,uLen);
        float n = fbm(metres*.87 + vec2(uSeed,-uTime*.8));
        float coal = vn(metres*3.7 + n*3.);
        float fuel = 1.-abs(vLane.x)*1.92 + (n-.5)*1.44;
        a = smoothstep(.02,.45,fuel)*(.52+.52*n+.32*lip);
        heat = .08+.65*fuel+.42*coal+.38*lip*uBoost;
      } else {
        if (vFire.y <= .05) discard;
        float h = vLocal.y;
        // Vortices break up the silhouettes. Fade the mesh at the sand
        // and at grazing angles so overlapping lobes share one bright base.
        vec2 q = vec2(dot(vLocal.xz,vec2(1.95,1.37))+vFire.x*67., h*1.66-uTime*2.28);
        q.x += .27*sin(h*7. - uTime*5.4 + vFire.x*11.);
        float eddy = vn(q+uSeed);
        float n = fbm(q*1.58+vec2(eddy*2.38+vLocal.z,eddy*.74-uTime));
        float soft = smoothstep(.05,.87,vFire.y);
        float fuel = .78 - h*.95 + 1.72*(n-.48) + .46*(soft-.8);
        a = smoothstep(.02,.56,fuel) * soft * smoothstep(0.,.24,h);
        a *= .91*(1.-smoothstep(.62,.99,h));
        heat = fuel*1.16 + .29*vFire.z + .15*lip*uBoost - .17;
      }
      a *= mask*uFade;
      if (a < .015) discard;
      vec3 c = mix(vec3(.36,.015,.004),vec3(1.,.175,.005),smoothstep(.0,.46,heat));
      c = mix(c,vec3(1.27,.53,.042),smoothstep(.42,.84,heat));
      c = mix(c,vec3(1.55,1.18,.56),smoothstep(.81,1.2,heat));
      gl_FragColor = vec4(c,min(1.,a));
    }`;

  function stripGeo(segs, across) {                               // flat strip in xz: x -0.5..0.5, z 0..1
    const g = new THREE.PlaneGeometry(1, 1, across || 4, segs);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5);
    return g;
  }
  function fireGeo(lite) {
    const pos = [], roots = [], indices = [];
    const segs = lite ? 32 : 64, across = 4;
    for (let i=0; i<=segs; i++) for (let j=0; j<=across; j++) {
      const a = pos.length/3, b = a+across+1;
      pos.push(j/across-.5, 0, i/segs);
      roots.push(0,0,-1);
      if (i<segs && j<across) indices.push(a,b,a+1,a+1,b,b+1);
    }
    // Broad rolling bases, pinched and swept tips. The last ring closes
    // at a single vertex. Only the outward faces need to be shaded.
    const count = lite ? 19 : 31, sides = lite ? 5 : 7;
    const rings = lite ? [[0,.75],[.31,1],[.65,.55]] :
      [[0,.79],[.21,1],[.46,.88],[.69,.57],[.86,.3]];
    const lanes = [0,-.23,.23];
    const tau = Math.PI*2;
    for (let i=0; i<count; i++) for (let j=0; j<lanes.length; j++) {
      const k = i*lanes.length+j+1, seed = (k*.61803399)%1;
      const x = lanes[j]+.075*Math.sin(k*14.9);
      const z = (i+.5+.39*Math.sin(k*9.01))/count;
      for (let r=0; r<rings.length; r++) {
        const start = pos.length/3, next = start+sides;
        const [y,radius] = rings[r];
        for (let n=0; n<sides; n++) {
          const theta = tau*(n/sides+seed);
          pos.push(radius*Math.cos(theta),y,radius*Math.sin(theta));
          roots.push(x,z,seed);
          const m = (n+1)%sides;
          if (r+1===rings.length) indices.push(start+n,next,start+m);
          else indices.push(start+n,next+n,start+m,start+m,next+n,next+m);
        }
      }
      pos.push(0,1,0);
      roots.push(x,z,seed);
    }
    // Two small rising streaks per flame on desktop. No particle objects.
    if (!lite) for (let i=0; i<count*lanes.length*2; i++) {
      const seed = (i*.75487766)%1, x = (seed-.5)*.76, z = (i+.5)/(count*lanes.length*2);
      const a = pos.length/3;
      pos.push(-1,-1,0, 1,-1,0, 0,1,0);
      for (let j=0; j<3; j++) roots.push(x,z,1+seed);
      indices.push(a,a+1,a+2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('aRoot', new THREE.Float32BufferAttribute(roots,3));
    g.setIndex(indices);
    return g;
  }

  const diveFront = (age,sweep) => 1 - Math.pow(1 - Math.min(1, age/sweep), 1.6);

  // stand-in dragon (until the Tripo model is ready): body, neck, head, two wings, tail
  function proxyWyrm() {
    const g = new THREE.Group();
    const M = new THREE.MeshStandardMaterial({ color: 0x3a140b, roughness: 0.75, emissive: 0xff4a12, emissiveIntensity: 0.05 });
    const W = new THREE.MeshStandardMaterial({ color: 0x4e1a0e, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xff3a10, emissiveIntensity: 0.04 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), M); body.scale.set(2.2, 1.8, 5); g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 4.5, 10), M); neck.rotation.x = Math.PI / 2 - 0.5; neck.position.set(0, 1.4, 5.6); g.add(neck);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), M); head.rotation.x = Math.PI / 2; head.position.set(0, 2.4, 8.6); g.add(head);
    const jaw = new THREE.Object3D(); jaw.position.set(0, 2.2, 10.2); g.add(jaw); g.userData.jaw = jaw;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.9, 9, 8), M); tail.rotation.x = -Math.PI / 2; tail.position.set(0, -0.2, -9); g.add(tail);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, -2.5, 10.5, 0.6, -4, 10.5, 0.6, -4, 7, 0.2, 1.5, 0, 0, 2], 3));
    wingGeo.computeVertexNormals();
    const wl = new THREE.Mesh(wingGeo, W); wl.position.set(1.2, 0.8, 0.5);
    const wr = new THREE.Mesh(wingGeo, W); wr.scale.x = -1; wr.position.set(-1.2, 0.8, 0.5);
    g.add(wl, wr); g.userData.wings = [wl, wr];
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    g.visible = false;
    return g;
  }

  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const orig = { updateMMOWorld: GP.updateMMOWorld, initMMOWorld: GP.initMMOWorld };

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.apply(this, arguments);
      try { this.initBossFx(); } catch (e) { console.warn('[BossFX] init failed', e); }
    },

    initBossFx() {
      if (this._bfx) return;
      const S = this.scene;
      const B = this._bfx = { t: 0, warns: [], scorches: [], fires: [], moves: [], wyrm: null };
      const line = stripGeo(96, 22), disc = new THREE.PlaneGeometry(1, 1, 32, 32); disc.rotateX(-Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const u = { uFill: { value: 0 }, uAlpha: { value: 0 }, uTime: { value: 0 }, uShape: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color(0xff2414) }, uLift: { value: 0.045 } };
        const m = new THREE.Mesh(line, mat(DECAL_V, WARN_F, u, 'warn'));
        m.frustumCulled = false; m.visible = false; m.renderOrder = 3; S.add(m);
        B.warns.push({ m, line, disc, t: 0, dur: 1, hold: 0 });
      }
      for (let i = 0; i < 3; i++) {
        const u = { uFront: { value: 0 }, uAge: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uSeed: { value: 0 }, uLift: { value: 0.42 } };
        const m = new THREE.Mesh(line, mat(DECAL_V, SCORCH_F, u, 'scorch'));
        m.frustumCulled = false; m.visible = false; m.renderOrder = 2.5; S.add(m);
        B.scorches.push({ m, t: 0, life: 7 });
      }
      // Shared by both fire slots. Both sizes use the same shader.
      B.smallFire = fireGeo(true);
      B.fullFire = LITE && !LAB ? B.smallFire : fireGeo(false);
      const fg = this.bfxLite() ? B.smallFire : B.fullFire;
      for (let i = 0; i < 2; i++) {
        const u = { uTime: { value: 0 }, uFront: { value: 0 }, uFade: { value: 1 }, uLen: { value: 30 }, uSeed: { value: 0 }, uWidth: { value: 7 }, uBoost: { value: 1 } };
        const m = new THREE.Mesh(fg, mat(FIRE_V, FIRE_F, u, 'fire'));
        m.material.side = THREE.FrontSide;
        m.frustumCulled = false; m.visible = false; m.renderOrder = 14; S.add(m);
        B.fires.push({ m, t: 0, sweep: 1, linger: 1.2, fade: 0.6 });
      }
      if (LAB) { B.wyrm = proxyWyrm(); S.add(B.wyrm); this.buildVfxLab(); }
      // 3) compile the three boss shaders now (behind the loading screen), not at the first Dive Burn:
      // on a phone a first-use compile is a visible freeze in the middle of the fight
      this._bfxWarm = setTimeout(() => this.bfxPrewarm(), 1200);
    },

    bfxPrewarm() {
      const B = this._bfx, r = this.renderer;
      if (!B || !r || B.warmed) return;
      // a new player is on the hero picker: compiling now would freeze the cards for a moment (a second or
      // more on phones). Wait for the tap: "Entering Ashenvale…" is a wait for the hero model anyway
      if (window.CR_PICKING && !window.CR_PICK_CLS && window.CR_PICKED && !B.warmWait) {
        B.warmWait = true;
        window.CR_PICKED.then(() => setTimeout(() => this.bfxPrewarm(), 60));
        return;
      }
      B.warmed = true;
      // This timer can fire in the account or hero screen, before _cvPending.
      // Let the Cove collect these materials with its actual light rig. A
      // returning hero gets the normal world compile under the travel veil.
      const opening = window.CR_COVE && (!this.isInWorld || this.inCove?.());
      if (!opening && !this._cvPending) try {
        const tmp = new THREE.Scene();
        [B.warns[0].m, B.scorches[0].m, B.fires[0].m].forEach((src) => { const mm = new THREE.Mesh(src.geometry, src.material); mm.frustumCulled = false; tmp.add(mm); });
        const t0 = performance.now();
        if (r.compileAsync) r.compileAsync(tmp, this.camera).catch(() => {}); else r.compile(tmp, this.camera);
        B.warmMs = Math.round(performance.now() - t0);
      } catch (e) { /* compiles on first use instead */ }
      // the game's own effects (sparks, slashes, shockwaves, explosions) are compiled from the title screen,
      // which the portal opening skips: compile them here too, still behind the loading screen
      try { if (this.prewarmShaders && !this._prewarmed) this.prewarmShaders(); } catch (e) { /* first use instead */ }
    },

    bfxLite() { return this._bfxLite != null ? this._bfxLite : (isTouch || this.gfxQuality === 'low' || !!this._ultraLow); },

    // ground warning: shape 'line' (from, dir, len, width) or 'circle' (center, radius); fills over dur
    bfxWarn(shape, pos, dir, len, width, dur) {
      const B = this._bfx; if (!B) return null;
      const w = B.warns.find((x) => !x.m.visible) || B.warns[0];
      const u = w.m.material.uniforms;
      if (shape === 'circle') {
        w.m.geometry = w.disc; w.m.position.set(pos.x, 0, pos.z); w.m.rotation.set(0, 0, 0);
        w.m.scale.set(len * 2, 1, len * 2); u.uShape.value = 1; u.uSize.value.set(len * 2, len * 2);
      } else {
        w.m.geometry = w.line; w.m.position.set(pos.x, 0, pos.z); w.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
        w.m.scale.set(width, 1, len); u.uShape.value = 0; u.uSize.value.set(width, len);
      }
      w.t = 0; w.dur = dur; w.hold = 0.15; w.m.visible = true; u.uFill.value = 0; u.uAlpha.value = 0;
      return w;
    },

    bfxScorch(from, dir, len, width, sweep = 0, age = 0) {
      const B = this._bfx; if (!B) return;
      const s = B.scorches.find((x) => !x.m.visible) || B.scorches.reduce((a, b) => (a.t > b.t ? a : b));
      s.m.position.set(from.x, 0, from.z); s.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); s.m.scale.set(width, 1, len);
      const u = s.m.material.uniforms; u.uSize.value.set(width, len); u.uSeed.value = Math.random() * 50; u.uAge.value = 0; u.uAlpha.value = 1;
      u.uLift.value = .035;
      u.uFront.value = sweep ? diveFront(age,sweep) : 1;
      s.t = age; s.sweep = sweep; s.cap = 1; s.m.visible = true;
      return s;
    },

    bfxFire(from, dir, len, width, height, sweep, age = 0) {
      const B = this._bfx; if (!B) return null;
      const f = B.fires.find((x) => !x.m.visible) || B.fires[0];
      f.m.geometry = this.bfxLite() ? B.smallFire : B.fullFire;
      f.m.position.set(from.x, 0, from.z); f.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); f.m.scale.set(width, height, len);
      const u = f.m.material.uniforms; u.uLen.value = len; u.uWidth.value = width; u.uTime.value = age; u.uFront.value = diveFront(age,sweep); u.uFade.value = 1; u.uSeed.value = Math.random() * 40;
      u.uBoost.value = this.bfxLite() ? 0.6 : 1;
      f.t = age; f.sweep = sweep; f.cap = 1; f.linger = 1.2; f.m.visible = true;
      return f;
    },

    // ---- Ignaroth: DIVE BURN ----
    // from: where the fire line starts (ground), dir: unit vector along the line.
    // opts: warn (s), len (m), width (m), speed (1 = normal), onPass(u, point) called as the front moves
    bfxDiveBurn(from, dir, opts = {}) {
      const B = this._bfx; if (!B) return;
      const sp = opts.speed || 1, warn = (opts.warn || 1.5) / sp, len = opts.len || 36, width = opts.width || 7, sweep = 0.9 / sp;
      const lite = this.bfxLite(), self = this;
      const at = (u) => _a.set(from.x + dir.x * len * u, 0, from.z + dir.z * len * u);
      this.bfxWarn('line', from, dir, len, width, warn);
      const mv = { t: 0, warn, sweep, len, from: from.clone(), dir: dir.clone(), lite, fired: false, ended: false, nextEmb: 0, onPass: opts.onPass, lastU: 0, ev: [], proxy: !!opts.proxy };
      const later = (at, fn) => mv.ev.push({ at, fn });           // beats run on the move's own clock
      B.moves.push(mv);
      // wind-up: embers gather in the jaws, the ground under the line start glows
      later(Math.max(0, warn - 0.45), () => {
        const j = self.bfxJaw(); if (j) self.vfxSparks(j, lite ? 10 : 26, { cols: [0xffd27a, 0xff7a2a], speed: [2, 5], life: [0.3, 0.5], width: 0.12, drag: 4, grav: -1.5 });
        if (self.vfxLight) self.vfxLight(from, 14, 0xff5a1a, 1.2, 0.8, 2.5);
      });
      // impact at the start of the line
      later(warn, () => {
        mv.fired = true;
        // Preserve the fraction of the frame after the warning expires.
        // The flame bed, ash and damage front must cross the hero together.
        const age = mv.t-warn;
        mv.fire = self.bfxFire(from, dir, len, width, opts.height || 5, sweep, age);
        mv.scorch = self.bfxScorch(from, dir, len, width * 0.95, sweep, age);
        if (self.vfxFlash) self.vfxFlash(_b.set(from.x, 2.5, from.z), 6, 0xff6a1a, 0xffd890, 0.3);
        if (!lite && self.vfxShock) self.vfxShock(_b.set(from.x, 0.2, from.z), width * 1.3, 2.2, 0xff6a2a, 0xffe2a0, { dur: 0.5 });
        if (self.cameraKick) self.cameraKick(from, 3.2);
        self.screenShake = Math.max(self.screenShake || 0, lite ? 0.25 : 0.4);
      });
      return mv;
    },
    // seconds until the fire reaches a point this far along the line (0..1)
    bfxDiveEta(mv, u) { return mv.warn - mv.t + mv.sweep * (1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 1 / 1.6)); },
    // turned aside: the fire goes no further than this, and burns out at once
    bfxDiveStop(mv, u) {
      if (!mv) return; mv.onPass = null; mv.sweep = -1;
      for (const x of [mv.fire, mv.scorch]) if (x) x.cap = u; if (mv.fire) { mv.fire.sweep = Math.min(mv.fire.sweep, Math.max(.05, mv.fire.t)); mv.fire.linger = .12; }
    },
    bfxJaw() {
      const W = this._bfx && this._bfx.wyrm; if (!W || !W.visible) return null;
      W.updateMatrixWorld(true);
      return W.userData.jaw.getWorldPosition(new THREE.Vector3());
    },

    updateGiantFx(dt) {
      const B = this._bfx; if (!B) return;
      B.t += dt; const T = B.t;
      B.warns.forEach((w) => {
        if (!w.m.visible) return;
        w.t += dt; const u = w.m.material.uniforms; u.uTime.value = T;
        const k = Math.min(1, w.t / w.dur);
        u.uFill.value = k; u.uAlpha.value = Math.min(1, w.t * 5);
        if (k >= 1) { w.hold -= dt; u.uAlpha.value = Math.max(0, w.hold / 0.15); if (w.hold <= 0) w.m.visible = false; }
      });
      B.scorches.forEach((s) => {
        if (!s.m.visible) return;
        s.t += dt; const u = s.m.material.uniforms; u.uAge.value = s.t;
        if (s.sweep && u.uFront.value < 1) u.uFront.value = Math.min(diveFront(s.t,s.sweep), s.cap == null ? 1 : s.cap);
        u.uAlpha.value = s.t < s.life - 1.5 ? 1 : Math.max(0, (s.life - s.t) / 1.5);
        if (s.t >= s.life) s.m.visible = false;
      });
      B.fires.forEach((f) => {
        if (!f.m.visible) return;
        f.t += dt; const u = f.m.material.uniforms; u.uTime.value = f.t;
        u.uFront.value = Math.min(diveFront(f.t,f.sweep), f.cap == null ? 1 : f.cap);
        const after = f.t - f.sweep;
        u.uFade.value = after < f.linger ? 1 : Math.max(0, 1 - (after - f.linger) / f.fade);
        if (after > f.linger + f.fade) f.m.visible = false;
      });
      // moves: embers + lights along the front, the stand-in wyrm flies the dive
      const W = B.wyrm; let wyrmUsed = false;
      for (let i = B.moves.length - 1; i >= 0; i--) {
        const mv = B.moves[i]; mv.t += dt;
        for (let k = mv.ev.length - 1; k >= 0; k--) if (mv.t >= mv.ev[k].at) { const e = mv.ev.splice(k, 1)[0]; try { e.fn(); } catch (err) { console.warn('[BossFX] beat', err); } }
        const tf = mv.t - mv.warn;                                     // time since impact
        if (mv.fired && tf <= mv.sweep) {
          const u = diveFront(tf,mv.sweep);
          const p = _a.set(mv.from.x + mv.dir.x * mv.len * u, 0.3, mv.from.z + mv.dir.z * mv.len * u);
          mv.nextEmb -= dt;
          if (mv.nextEmb <= 0) {
            mv.nextEmb = mv.lite ? 0.12 : 0.06;
            this.vfxSparks(p, mv.lite ? 5 : 12, { cols: [0xffd27a, 0xff8a2a, 0xff4a1a], speed: [3, 9], life: [0.6, 1.3], width: 0.08, drag: 2.2, grav: -2.5, upBias: 1.2, jitter: 2.5 });
            if (!mv.lite && this.vfxShock && Math.random() < 0.38) this.vfxShock(p, 4.2, 1.4, 0xff6a1a, 0xffd27a, { r0: 0.4, dur: 0.34 });
            if (!mv.lite || Math.random() < 0.3) this.vfxLight(p, 12, 0xff5a1a, 0.9, 0.5, 2.2);
          }
          if (mv.onPass) mv.onPass(mv.lastU, u, mv);
          mv.lastU = u;
        }
        // the wyrm: high and behind -> dives to the line start at impact -> skims the line -> climbs away
        if (W && !wyrmUsed && mv.proxy) {
          const tot = mv.warn + mv.sweep + 1.6;
          if (mv.t < tot) {
            wyrmUsed = true; W.visible = true;
            let u, h;
            if (tf < 0) { const k = 1 + tf / mv.warn; u = -0.9 + 0.9 * k * k; h = 28 - 18 * k * k; }
            else if (tf < mv.sweep) { u = tf / mv.sweep; h = 10 + Math.sin(u * Math.PI) * 0.8; }
            else { const k = (tf - mv.sweep) / 1.6; u = 1 + k * 0.9; h = 10 + 22 * k * k; }
            W.position.set(mv.from.x + mv.dir.x * mv.len * u - mv.dir.x * 10, h, mv.from.z + mv.dir.z * mv.len * u - mv.dir.z * 10);
            W.rotation.set(tf < 0 ? 0.35 : (tf < mv.sweep ? 0.05 : -0.5), Math.atan2(mv.dir.x, mv.dir.z), 0);
            const flap = tf < 0 ? 0.55 : (tf < mv.sweep ? 0.1 + Math.sin(T * 9) * 0.08 : Math.sin(T * 7) * 0.6);
            W.userData.wings[0].rotation.z = flap; W.userData.wings[1].rotation.z = -flap;
          }
        }
        if (mv.t > mv.warn + mv.sweep + 2.5) B.moves.splice(i, 1);
      }
      if (W && !wyrmUsed) W.visible = false;
      if (this._lab) this.updateVfxLab(dt);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateGiantFx(dt); } catch (e) { console.warn('[BossFX] update', e); }
    },

    // =========================================================================
    // VFX lab (?vfxlab)
    // =========================================================================
    buildVfxLab() {
      if (document.getElementById('cr-vfxlab')) return;
      const L = this._lab = { loop: true, warn: 1.5, len: 36, speed: 1, quality: 'auto', wait: 1.2, stat: { hit: 0, dodge: 0 } };
      const st = document.createElement('style');
      st.textContent = `#cr-vfxlab{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;background:rgba(14,11,6,.94);border:1px solid #c9a452;border-radius:2px;
        padding:10px 12px;color:#f5f2eb;font:600 12px/1.3 'Plus Jakarta Sans',Inter,sans-serif;display:grid;gap:8px;width:min(94vw,560px)}
        #cr-vfxlab .r{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
        #cr-vfxlab h6{margin:0;font:600 11px 'Cinzel',serif;letter-spacing:.2em;color:#ebd396}
        #cr-vfxlab label{display:flex;gap:6px;align-items:center;flex:1 1 140px}
        #cr-vfxlab input[type=range]{flex:1;min-width:60px;accent-color:#e8c26a}
        #cr-vfxlab button{all:unset;cursor:pointer;padding:6px 11px;border-radius:2px;border:1px solid rgba(154,164,184,.3);background:linear-gradient(180deg,rgba(28,33,46,.92),rgba(13,16,24,.96));color:#e6e1d6;font-weight:600}
        #cr-vfxlab button.on{background:linear-gradient(180deg,#3c2e16,#1c1509);color:#f5e2ae;border-color:rgba(212,175,55,.78)}
        #cr-vfxlab .v{min-width:34px;text-align:right;color:#ffe7a3;font-variant-numeric:tabular-nums}
        #cr-vfxlab .s{color:#a39f94;font-weight:600}
        @media (max-height:500px){#cr-vfxlab{top:calc(6px + env(safe-area-inset-top,0px));bottom:auto;width:min(62vw,470px);padding:6px 9px;gap:4px;font-size:10.5px}
          #cr-vfxlab button{padding:3px 8px}#cr-vfxlab label{flex:1 1 110px}}`;
      document.head.appendChild(st);
      const p = document.createElement('div'); p.id = 'cr-vfxlab';
      p.innerHTML = `<div class="r" style="justify-content:space-between"><h6>VFX LAB · BOSS OVERHAUL</h6><span class="s" id="vl-stat">dodged 0 · burned 0</span></div>
        <div class="r"><button type="button" id="vl-play">Play once</button><button type="button" id="vl-loop" class="on">⟳ Loop</button>
        <button type="button" id="vl-q-auto" class="on">Auto</button><button type="button" id="vl-q-full">Full</button><button type="button" id="vl-q-phone">Phone</button></div>
        <div class="r"><button type="button" id="vl-sh-meteors">Meteors</button><button type="button" id="vl-sh-donut">Donut</button><button type="button" id="vl-sh-rings">Rings</button><button type="button" id="vl-sh-cleave">Cleave</button><button type="button" id="vl-sh-lava">Lava / Frost</button><button type="button" id="vl-sh-malakor">Malakor Titan</button></div>
        <div class="r"><label>Warning <input type="range" id="vl-warn" min="0.8" max="2.5" step="0.1" value="1.5"><span class="v" id="vl-warn-v">1.5s</span></label>
        <label>Length <input type="range" id="vl-len" min="20" max="50" step="2" value="36"><span class="v" id="vl-len-v">36m</span></label>
        <label>Speed <input type="range" id="vl-speed" min="0.3" max="1.5" step="0.1" value="1"><span class="v" id="vl-speed-v">1.0×</span></label></div>`;
      ['pointerdown', 'touchstart', 'mousedown', 'keydown'].forEach((ev) => p.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      document.body.appendChild(p);
      const $ = (id) => p.querySelector('#' + id);
      $('vl-play').addEventListener('click', () => { L.loop = false; $('vl-loop').classList.remove('on'); this.labPlay(); });
      $('vl-loop').addEventListener('click', () => { L.loop = !L.loop; $('vl-loop').classList.toggle('on', L.loop); L.wait = 0.3; });
      const stopLoop = () => { L.loop = false; $('vl-loop').classList.remove('on'); };
      $('vl-sh-meteors').addEventListener('click', () => { stopLoop(); this.labShowcase('meteors'); });
      $('vl-sh-donut').addEventListener('click', () => { stopLoop(); this.labShowcase('donut'); });
      $('vl-sh-rings').addEventListener('click', () => { stopLoop(); this.labShowcase('rings'); });
      $('vl-sh-cleave').addEventListener('click', () => { stopLoop(); this.labShowcase('cleave'); });
      $('vl-sh-lava').addEventListener('click', () => { stopLoop(); this.labShowcase('lava'); });
      $('vl-sh-malakor').addEventListener('click', () => { stopLoop(); this.labShowcase('malakor'); });
      const q = (k) => { L.quality = k; ['auto', 'full', 'phone'].forEach((n) => $('vl-q-' + n).classList.toggle('on', n === k)); this._bfxLite = k === 'auto' ? null : k === 'phone'; };
      ['auto', 'full', 'phone'].forEach((n) => $('vl-q-' + n).addEventListener('click', () => q(n)));
      const sl = (id, key, fmt) => $(id).addEventListener('input', (e) => { L[key] = +e.target.value; $(id + '-v').textContent = fmt(L[key]); });
      sl('vl-warn', 'warn', (v) => v.toFixed(1) + 's'); sl('vl-len', 'len', (v) => v + 'm'); sl('vl-speed', 'speed', (v) => v.toFixed(1) + '×');
    },

    labShowcase(kind) {
      if (!this.player || !this.runBossAbility) return;
      const hp = this.player.pos;
      const yaw = this.player.yaw || 0;
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const bPos = new THREE.Vector3(hp.x + fwd.x * 5.5, 0, hp.z + fwd.z * 5.5);
      const mock = (typeKey, name) => ({
        id: 'vfxlab_' + typeKey, typeKey, name, level: 28, dmg: 0, desiredHeight: 6,
        yaw: Math.atan2(hp.x - bPos.x, hp.z - bPos.z), targetYaw: 0,
        pos: bPos.clone(), dead: false, meshRoot: null, enraged: false,
        bossDef: { type: typeKey, names: {} }
      });
      if (kind === 'meteors') {
        const pts = [];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          pts.push([hp.x + Math.cos(a) * 5.2, hp.z + Math.sin(a) * 5.2]);
        }
        this.runBossAbility(mock('ember_wyrm', 'Ignaroth'), 'meteors', { pts });
      } else if (kind === 'donut') {
        const m = mock('leviathan', 'Abyssal Leviathan');
        m.pos.set(hp.x, 0, hp.z);
        this.runBossAbility(m, 'nova', {});
      } else if (kind === 'rings') {
        this.runBossAbility(mock('storm_sovereign', 'Hywirl'), 'quake', {});
      } else if (kind === 'cleave') {
        this.runBossAbility(mock('malakor', 'MALAKOR'), 'cleave', { yaw: Math.atan2(hp.x - bPos.x, hp.z - bPos.z) });
      } else if (kind === 'lava') {
        const lx = hp.x + fwd.x * 4.5, lz = hp.z + fwd.z * 4.5;
        if (this.foeFirePatch) this.foeFirePatch({ dmg: 0, level: 1 }, lx, lz, 3.6, 5.0);
        if (this.vfxShock) this.vfxShock(new THREE.Vector3(lx, 0, lz), 4.0, 2.2, 0xff5a1a, 0xffd56b, { r0: 0.4, dur: 0.48 });
        if (this.spawnBossTelegraph) {
          this.spawnBossTelegraph('line', { x: hp.x - fwd.z * 6, z: hp.z + fwd.x * 6, yaw: yaw + Math.PI * 0.5, width: 2.6, length: 12 }, 1.2, 0xff9a3c, () => {});
        }
      } else if (kind === 'malakor') {
        const m = mock('malakor', 'MALAKOR');
        m.pos.set(hp.x + fwd.x * 7, 0, hp.z + fwd.z * 7);
        if (this.playMalakorTitanVfx) this.playMalakorTitanVfx(m);
      }
    },

    // lay the line across the screen, through the hero, so it has to be dodged
    labPlay() {
      const L = this._lab; if (!L || !this.player || !this.camera) return;
      const cam = this.camera; cam.updateMatrixWorld();
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();
      if (Math.random() < 0.5) right.negate();
      const hp = this.player.pos, from = new THREE.Vector3(hp.x - right.x * L.len * 0.5, 0, hp.z - right.z * L.len * 0.5);
      const width = 7, me = this;
      let inside0 = null, judged = false;
      this.bfxDiveBurn(from, right, {
        warn: L.warn, len: L.len, width, speed: L.speed, proxy: true,
        onPass(u0, u1) {
          if (judged) return;
          const px = me.player.pos.x - from.x, pz = me.player.pos.z - from.z;
          const along = (px * right.x + pz * right.z) / L.len, across = Math.abs(px * right.z - pz * right.x);
          if (inside0 === null) inside0 = true;
          if (along >= u0 - 0.02 && along <= u1 + 0.02) {
            judged = true;
            const burned = across < width / 2 + 0.4;
            L.stat[burned ? 'hit' : 'dodge']++;
            const s = document.getElementById('vl-stat'); if (s) s.textContent = `dodged ${L.stat.dodge} · burned ${L.stat.hit}`;
            if (me.spawnFloatingText) me.spawnFloatingText(me.player.pos.clone().setY(2.6), burned ? 'BURNED' : 'DODGED!', burned ? '#ff5b3b' : '#7dffb0', burned ? 26 : 30);
          }
        }
      });
      L.wait = L.warn / L.speed + 0.9 / L.speed + 2.4;
    },

    updateVfxLab(dt) {
      const L = this._lab; if (!L || !this.isInWorld) return;
      L.wait -= dt;
      if (L.loop && L.wait <= 0) this.labPlay();
    }
  });
})();
