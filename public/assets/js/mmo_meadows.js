/* =============================================================================
 * Chrono-Rift — the Meadows story (Episode I · The First Signal), Phase 1
 *
 *  The prologue's way of telling a story, carried into a new hero's first half hour. It rides
 *  the opening's own steps (mmo_prologue.js: first hunt → Alpha → handoff) and adds voiced,
 *  staged moments between them. Nothing pauses: lines play while you move and fight, there is
 *  always one gold beacon, and the foes arrive on cue.
 *
 *   1. Arrival   Warden Elric meets Lyra and the hero at the Rift Gate; the first hunt is the
 *                vanguard on the east fields.
 *   2. Embers    a trail of burning grass (embers off Ignaroth's wings) with Ember Slimes on it.
 *   3. Windmill  static in the sky, the Signal breaks through Lyra's frame, rift imps, then glowing
 *                spore roots point to the ridge.
 *   4. Mossbelly Old Mossbelly is the opening's Alpha: an entrance, and a spore cloud to step out of.
 *   5. The Ring  dusk at the Fungal Fairy Ring; Mycelord Fungaron rises (a private story fight,
 *                tuned for Lv 1–6; the roaming Fungaron is untouched). His spores spell the
 *                hero's name; EPISODE I COMPLETE. Episode II follows the spores to Meadow Watch.
 *
 *  Only heroes who start the new opening get it (state: openingState().mq). Voice clips are keys
 *  mq_* and bo_signal_1 (tools/prologue_voice_script.json); until they exist the lines show as text.
 *  ?mq=0 turns it off.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]mq=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO || {};
  const UI = () => window.CR_OP_UI || {};
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const LY = ['Lyra · Signal', 'assets/icons/portrait_lyra.webp'];
  const EL = ['Warden Elric', 'assets/icons/ui_forge.webp'];
  const SG = ['The Signal', 'assets/icons/ui_sigil.webp'];
  const FG = ['Mycelord Fungaron', 'assets/icons/ui_skull.webp'];
  const EMBERS = 6, IMPS = 3;
  const isTouch = () => document.body.classList.contains('touch-ui');
  const orig = { onMobDied: GP.onMobDied, updateMMOWorld: GP.updateMMOWorld, getMobileObjectiveTarget: GP.getMobileObjectiveTarget, showZoneBanner: GP.showZoneBanner, welcomeBack: GP.welcomeBack, dlyEligible: GP.dlyEligible };

  function say(g, who, key, text, secs, maxWait) { const u = UI(); if (u.voiced) u.voiced(g, key, who[0], who[1], text, secs, maxWait); }
  function banner(t, c, f, cls) { const u = UI(); if (u.banner) u.banner(t, c, f, cls); }
  function caption(a, b, s, sub) { const u = UI(); if (u.caption) u.caption(a, b, s, sub); }
  const talkLeft = () => { const u = UI(); return u.speechLeft ? u.speechLeft() : 0; };
  // run fn once nobody is speaking (after minMs, at most capMs): story beats never run ahead of the words
  function afterTalk(fn, minMs, capMs) {
    const t0 = performance.now();
    const go = () => { const t = performance.now() - t0; if (t >= (minMs || 0) && (talkLeft() < 0.25 || t > (capMs || 12000))) fn(); else setTimeout(go, 100); };
    setTimeout(go, Math.min(minMs || 0, 100));
  }
  const bars = (on) => { if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(on); };
  const flash = (css, ms) => { if (window.CR_PRO_FLASH) window.CR_PRO_FLASH(css, ms); };
  // the windmill's door faces the footpath (mmo_architecture.js builds it at yaw 0.56, door on local +Z)
  const MILL_YAW = 0.56;

  // ---- small effects ---------------------------------------------------------------------
  let cloudMat = null, cloudRingMat = null;
  function mats() {
    if (cloudMat) return;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
    cloudMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0x6dd34a, opacity: 0.0 }, add));
    cloudRingMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0xb6ff7a, opacity: 0.0 }, add));
  }
  const groundY = (g, x, z) => (g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0);

  // static over the screen when the Signal breaks through
  function staticFlash(ms) {
    let el = document.getElementById('cr-mq-static');
    if (!document.getElementById('cr-mq-css')) {
      const c = document.createElement('style'); c.id = 'cr-mq-css';
      c.textContent = `#cr-mq-static{position:fixed;inset:0;z-index:46;pointer-events:none;opacity:0;mix-blend-mode:screen;
        background:repeating-linear-gradient(0deg,rgba(190,150,255,.16) 0 1px,transparent 1px 3px),radial-gradient(circle at 50% 45%,transparent 30%,rgba(120,70,220,.38));
        animation:crMqStat .12s steps(2) infinite;transition:opacity .25s}
        #cr-mq-static.on{opacity:1}
        @keyframes crMqStat{0%{transform:translateY(0)}50%{transform:translateY(-2px)}100%{transform:translateY(1px)}}`;
      document.head.appendChild(c);
    }
    if (!el) { el = document.createElement('div'); el.id = 'cr-mq-static'; document.body.appendChild(el); }
    el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), ms || 1400);
  }

  // ---- grounded effects: textures, the rift tear, burning grass, glowcaps, soft bursts ------------------
  let TX = null;
  function tex() {
    if (TX) return TX;
    const soft = (inner, outer) => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d', { willReadFrequently: true }), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, inner); g.addColorStop(0.45, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); return t;
    };
    TX = {
      dot: soft('rgba(255,255,255,1)', 'rgba(255,255,255,.35)'),
      scorch: soft('rgba(255,255,255,1)', 'rgba(255,255,255,.7)'),
    };
    return TX;
  }
  function disposeObj(o) {
    if (!o) return;
    if (o.parent) o.parent.remove(o);
    o.traverse((n) => { if (n.isInstancedMesh && n.dispose) n.dispose(); if (n.geometry) n.geometry.dispose(); if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => m.dispose()); });
  }
  const addMat = (color, opacity, map) => ({ color, transparent: true, opacity, map: map || null, blending: THREE.AdditiveBlending, depthWrite: false });

  // World-height effects already sample the terrain once at the anchor.
  function anchored(root) {
    root.traverse(n => {
      if (!n.material || n.material.isShaderMaterial) return;
      n.material.userData.noTerrain = true;
      n.material.customProgramCacheKey = () => 'mq-anchored';
    });
    return root;
  }

  // The same threads that draw the signal into the Ring carry it back to
  // the hero. One point batch, no texture fetches or per-frame buffer writes.
  function signalThreads(lite, returning) {
    const arms = lite ? 6 : 11, steps = lite ? 68 : 152;
    const seed = new Float32Array(arms*steps*3);
    for (let i=0;i<arms*steps;i++) {
      seed[i*3] = (i%steps)/steps;
      seed[i*3+1] = Math.floor(i/steps)/arms;
      seed[i*3+2] = (i*.61803399)%1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(seed,3));
    const mat = new THREE.ShaderMaterial({
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
      uniforms:{age:{value:0},rise:{value:0},returning:{value:returning?1:0},target:{value:V(0,0,0)}},
      vertexShader:`
        uniform float age,rise,returning;
        uniform vec3 target;
        varying float strength,warmth;
        void main(){
          float t=position.x, arm=position.y*6.283185, seed=position.z;
          float loose=step(.79,seed);
          float a=arm+1.15*t+.21*sin(10.*t+arm)+.16*age;
          float pulse=fract(t-age*.54+position.y*.56);
          float head=1.-smoothstep(.0,.24,pulse);
          float fade=smoothstep(.0,.65,age);
          float r=8.6*(1.-t)+.26;
          float y=.27+.2*sin(3.14159*t)+loose*(seed-.79)*5.;
          if(returning<.5){
            float coil=smoothstep(1.1,3.4,age)*smoothstep(.43,1.,t);
            y+=coil*(3.65+1.2*sin(arm*3.)+2.*rise);
            a+=coil*3.2+rise*(1.+t);
            r+=coil*(.68+rise*2.2);
            fade*=smoothstep(t,t+.12,age*.51)*(1.-smoothstep(.44,1.,rise));
            warmth=.15+.42*head+.32*rise;
          }else{
            float travel=smoothstep(.45,3.45,age-t*1.02);
            r=(1.3+.72*sin(arm*5.)+.65*loose)*(1.-travel);
            a+=age*1.85+t*3.6;
            y=(.52+t*3.65)*(1.-travel)+sin(travel*3.14159)*2.85;
            fade=smoothstep(.0,.32,age)*(1.-smoothstep(.82,1.,travel));
            warmth=.16+.84*smoothstep(.1,1.95,age);
          }
          vec3 p=vec3(r*cos(a),y,r*sin(a));
          if(returning>.5) p+=target*smoothstep(.45,3.45,age-t*1.02);
          p+=vec3(sin(seed*54.+age),cos(seed*72.+age),sin(seed*32.-age))*(.036+loose*.34);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          strength=fade*(.34+.65*head+.29*seed);
          gl_PointSize=clamp((78.+head*102.+loose*72.)/max(1.,-mv.z),1.,21.);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        varying float strength,warmth;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float d=dot(p,p);
          vec3 c=mix(vec3(.055,1.05,.66),vec3(1.32,.65,.12),warmth);
          gl_FragColor=vec4(c+vec3(.7)*exp(-d*22.),strength*(exp(-d*8.)+.18*exp(-d*2.7)));
        }`
    });
    const cloud = new THREE.Points(geo,mat);
    cloud.userData.lite = !!lite;
    cloud.frustumCulled=false;
    cloud.renderOrder=6;
    return cloud;
  }

  // One cloud per event, seeded once. Spin and lift happen entirely on the GPU.
  function sporeWind(parent, radius, height, gold) {
    const n = isTouch() ? 64 : 210, seeds = new Float32Array(n * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const mat = new THREE.ShaderMaterial({
      transparent:true, blending:THREE.AdditiveBlending, depthWrite:false,
      uniforms:{age:{value:0}, radius:{value:radius}, lift:{value:height},
        hue:{value:new THREE.Color(gold ? 0xffbf56 : 0x73e9a4)}},
      vertexShader:`uniform float age,radius,lift; varying float intensity;
        void main(){
          float t=fract(position.y+age*(.11+.09*position.z));
          float a=position.x*6.283185+age*.44+2.1*t;
          float r=radius*(.24+.76*position.z)*(1.-.57*t);
          vec3 p=vec3(cos(a)*r,t*t*lift+.12,sin(a)*r);
          p.x+=sin(age*1.3+t*9.)*.22;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          intensity=sin(3.14159*t)*(.65+.35*sin(3.*age+a*13.))*smoothstep(0.,.8,age);
          gl_PointSize=clamp((28.+position.x*70.)/max(1.,-mv.z),1.,16.);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`uniform vec3 hue; varying float intensity;
        void main(){
          vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p);
          gl_FragColor=vec4(hue+vec3(.75)*exp(-d*21.),intensity*exp(-d*4.5));
        }`
    });
    const wind = new THREE.Points(geo,mat);
    wind.frustumCulled=false;
    parent.add(wind);
    return mat.uniforms.age;
  }

  // the tear itself: a dark, breathing void with a thin wavering violet edge (not a neon slash)
  const TEAR_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const TEAR_F = `
    uniform float uOpen; uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      float y = vUv.y;
      float ends = smoothstep(0.0, 0.16, y) * (1.0 - smoothstep(0.8, 1.0, y));
      float off = (fbm(vec2(y * 2.6, uTime * 0.25)) - 0.5) * 0.22;
      float w = uOpen * (0.07 + 0.19 * sin(y * 3.14159)) * (0.7 + 0.6 * fbm(vec2(y * 7.0, uTime * 0.6))) * ends + 1e-4;
      float d = abs(vUv.x - 0.5 - off) / w;
      float sw = fbm(vec2((vUv.x - 0.5) * 9.0 + uTime * 0.15, y * 5.0 - uTime * 0.35));
      vec3 core = mix(vec3(0.02, 0.01, 0.05), vec3(0.16, 0.07, 0.30), sw * sw);
      float inside = 1.0 - smoothstep(0.82, 1.0, d);
      float rim = smoothstep(0.7, 1.0, d) * (1.0 - smoothstep(1.0, 1.35, d));
      float halo = exp(-max(d - 1.0, 0.0) * 2.6) * 0.32 * (1.0 - inside);
      float flick = 0.75 + 0.25 * n(vec2(y * 18.0, uTime * 7.0));
      vec3 col = core * inside + vec3(0.78, 0.62, 1.0) * rim * 1.25 * flick + vec3(0.48, 0.30, 0.95) * halo;
      // A second current runs against the smoke. Fine sunlit fractures
      // briefly show through the void, like the sky over the cove.
      float thread = abs(sw - .49 + .12*sin(y*8.0 + uTime));
      float vein = exp(-thread*82.) * inside;
      col += vec3(1.25,.56,.12)*(vein*.58 + rim*smoothstep(.28,.78,sw)*1.35);
      col += vec3(.12,.05,.28)*exp(-abs(d-.53)*9.)*sw;
      float a = clamp(inside * 0.97 + rim * flick + halo, 0.0, 1.0) * clamp(uOpen * 2.5, 0.0, 1.0);
      if (a < 0.01) discard;
      gl_FragColor = vec4(col, a);
    }`;
  function makeTear(scene, at, gy) {
    const T = tex();
    const grp = new THREE.Group(); grp.position.set(at.x, gy, at.z); scene.add(grp);
    const mat = new THREE.ShaderMaterial({ uniforms: { uOpen: { value: 0 }, uTime: { value: 0 } }, vertexShader: TEAR_V, fragmentShader: TEAR_F, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 6.6), mat); plane.position.y = 3.4; grp.add(plane);
    // scorched, frost-dark ground under it
    const sc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ color: 0x120a1c, transparent: true, opacity: 0, map: T.scorch, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    sc.rotation.x = -Math.PI / 2; sc.position.y = 0.05; grp.add(sc);
    // stones pulled off the ground, turning slowly around the opening
    const rocks = [];
    for (let i = 0; i < 9; i++) {
      const r = new THREE.Mesh(new THREE.TetrahedronGeometry(0.14 + Math.random() * 0.22, 0), new THREE.MeshLambertMaterial({ color: 0x45403b }));
      r.scale.set(1, 0.55 + Math.random() * 0.6, 0.7 + Math.random() * 0.5);
      r.userData = { a: (i / 9) * Math.PI * 2, R: 1.3 + Math.random() * 1.6, y: 0.6 + Math.random() * 3.6, sp: 0.25 + Math.random() * 0.35, ph: Math.random() * 6, lift: 0 };
      grp.add(r); rocks.push(r);
    }
    // specks of light drawn into the opening
    const N = 60, pos = new Float32Array(N * 3), seed = [];
    for (let i = 0; i < N; i++) seed.push({ a: Math.random() * 6.28, r: 1 + Math.random() * 4, y: Math.random() * 5, s: 0.4 + Math.random() * 0.8 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const motes = new THREE.Points(g, new THREE.PointsMaterial(Object.assign(addMat(0xc9b3ff, 0, T.dot), { size: 0.22 })));
    motes.frustumCulled = false; grp.add(motes);
    grp.userData = { plane, sc, rocks, motes, seed, open: 0, want: 1, fall: 0 };
    return anchored(grp);
  }
  function updateTear(grp, dt, t, cam) {
    const D = grp.userData, U = D.plane.material.uniforms;
    U.uTime.value += dt;
    U.uOpen.value += (D.want - U.uOpen.value) * Math.min(1, dt * (D.want ? 1.6 : 3));
    const o = U.uOpen.value;
    if (cam) D.plane.rotation.y = Math.atan2(cam.position.x - grp.position.x, cam.position.z - grp.position.z);
    D.sc.material.opacity = Math.min(0.8, o * 0.85);
    D.rocks.forEach((r) => {
      const u = r.userData;
      if (D.want) { u.lift = Math.min(1, u.lift + dt * 0.6); u.a += dt * u.sp; }
      else u.lift = Math.max(0, u.lift - dt * 1.4);                                        // they drop when it closes
      const y = 0.15 + (u.y + Math.sin(t * 1.3 + u.ph) * 0.25) * u.lift;
      r.position.set(Math.sin(u.a) * u.R, y, Math.cos(u.a) * u.R);
      r.rotation.x += dt * u.sp; r.rotation.y += dt * u.sp * 0.7;
    });
    const a = D.motes.geometry.attributes.position;
    D.seed.forEach((m, i) => {
      m.r -= dt * m.s * 1.4; m.a += dt * m.s * 1.8;
      if (m.r < 0.15) { m.r = 3 + Math.random() * 2; m.y = Math.random() * 5; }
      a.array[i * 3] = Math.sin(m.a) * m.r; a.array[i * 3 + 1] = 0.3 + m.y + (2.7 - m.y) * (1 - m.r / 5) * 0.5; a.array[i * 3 + 2] = Math.cos(m.a) * m.r;
    });
    a.needsUpdate = true;
    D.motes.material.opacity = Math.min(0.9, o);
  }

  // a patch of burning grass: a scorch mark and a few licking flames
  function makeFire(scene, x, y, z) {
    const T = tex();
    const grp = new THREE.Group(); grp.position.set(x, y, z); scene.add(grp);
    const r = 1.1 + Math.random() * 0.6;
    const sc = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0x1b0f07, transparent: true, opacity: 0.7, map: T.scorch, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    sc.rotation.x = -Math.PI / 2; sc.position.y = 0.04; grp.add(sc);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(r * 0.75, 24), new THREE.MeshBasicMaterial(addMat(0xff5a14, 0.35, T.dot)));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; grp.add(glow);
    // Small shared noise tile. Independent offsets prevent synchronized flames.
    if (!T.wind) {
      const data = new Uint8Array(128*128*4);
      for (let i=0;i<data.length;i++) data[i] = Math.random()*256;
      T.wind = new THREE.DataTexture(data,128,128,THREE.RGBAFormat);
      T.wind.wrapS = T.wind.wrapT = THREE.RepeatWrapping;
      T.wind.minFilter = T.wind.magFilter = THREE.LinearFilter;
      T.wind.needsUpdate = true;
    }
    // A single animated flame sheet per burn replaces 7-8 sprite layers.
    const mat = new THREE.ShaderMaterial({
      uniforms:{ time:{value:Math.random()*7}, fade:{value:1}, wind:{value:T.wind} },
      transparent:true, depthWrite:false, side:THREE.DoubleSide, vertexShader:TEAR_V,
      fragmentShader:`uniform float time,fade; uniform sampler2D wind; varying vec2 vUv;
        void main(){
          float y=vUv.y, x=vUv.x*2.-1.-.28*y;
          vec2 p=vec2(x*6.,y*8.-time*4.);
          vec2 warp=texture2D(wind,p*.004).rg-.5;
          p+=warp*(1.+y*4.);
          vec3 n=texture2D(wind,p/128.).rgb;
          float fine=texture2D(wind,(p*vec2(4.7,2.9)-vec2(0.,time*6.))/128.).a;
          float turbulence=dot(n-.5,vec3(.46,.32,.17))+(fine-.5)*.36;
          float edge=(1.-smoothstep(.57,.94,abs(x)))*(1.-smoothstep(.62,1.,y))*smoothstep(.0,.045,y);
          // Split the flame into curling tongues without another texture fetch.
          float curl=x+warp.r*.31+.09*(n.b-.5);
          float tongues=abs(sin(10.*curl+warp.g*1.4+y*2.));
          float heat=.67*fade-.80*abs(curl)-1.18*y+turbulence*.88
                     +(.12-.33*tongues)*smoothstep(.03,.25,y);
          float fire=smoothstep(-.05,.13,heat);
          float smoke=(.06+.51*n.g)*smoothstep(.0,.35,y)*(1.-smoothstep(.23,.67,abs(x+warp.g*.42)));
          vec3 c=mix(vec3(.17,.14,.13),vec3(1.25,.27,.045),smoothstep(-.02,.14,heat));
          c=mix(c,vec3(1.7,1.16,.41),smoothstep(.18,.7,heat));
          gl_FragColor=vec4(c,edge*fade*max(smoke,.96*fire));
        }`
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(r*2.3,r*2.3),mat);
    sheet.position.y=r*1.12; grp.add(sheet);
    grp.userData = {sc,glow,sheet,out:false,k:1,ph:Math.random()*6};
    return anchored(grp);
  }
  function updateFire(f, dt, t, camera) {
    const D=f.userData;
    if (D.out) D.k=Math.max(0,D.k-dt*.7);
    f.visible=D.k>.01;
    if (!f.visible) return;
    D.sheet.rotation.y=Math.atan2(camera.position.x-f.position.x,camera.position.z-f.position.z);
    const u=D.sheet.material.uniforms;
    u.time.value+=dt; u.fade.value=D.k;
    D.glow.material.opacity=(.42+.11*Math.sin(t*7+D.ph))*D.k;
    D.sc.material.opacity=.66*D.k;
  }

  // a soft burst of light motes (replaces the cartoon flipbook explosions)
  function makePuff(scene, at, color, n, speed, life) {
    const T = tex(), N = n || 70;
    const pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.28, up = Math.random();
      const v = (speed || 5) * (0.4 + Math.random() * 0.6);
      vel.push([Math.sin(a) * v * (1 - up * 0.5), 1 + up * v * 0.8, Math.cos(a) * v * (1 - up * 0.5)]);
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y + 0.5; pos[i * 3 + 2] = at.z;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial(Object.assign(addMat(color, 1, T.dot), { size: 0.5 })));
    p.frustumCulled = false; p.userData = { vel, t: 0, life: life || 1.6 };
    scene.add(p);
    return p;
  }

  // Sample the main road only as far as the first fortified post. No warps,
  // new colliders, or pathfinding. Keep the spores on a short span near the hero.
  function roadMaterial() {
    const age={value:0};
    return new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{age},
      vertexShader:`attribute vec4 flow; uniform float age; varying float glow;
        void main(){
          float t=fract(age*.78+flow.w), pulse=age*1.6+flow.w*192.;
          vec3 p=position+flow.xyz*t;
          p.xz+=vec2(sin(pulse),cos(pulse*1.8))*(.4+flow.w*1.2);
          p.y+=.55+.54*sin(pulse*.7);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          glow=sin(t*3.14159)*(1.-smoothstep(30.,65.,-mv.z));
          gl_PointSize=clamp((85.+flow.w*90.)/max(1.,-mv.z),2.,17.);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`varying float glow;void main(){
        vec2 uv=gl_PointCoord-.5;float r=dot(uv,uv);
        gl_FragColor=vec4(1.,.72,.28,glow*(exp(-20.*r)+.82*exp(-100.*r)));
      }`
    });
  }

  function makeRoad(game) {
    // meadows.outpost is the Bastion quest giver. The fort is built at zone.center.
    const wg = game.worldGen, out = wg?.zoneById.meadows?.center;
    if (!out || !wg.segments) return null;
    const path = [game.mqSites().ring.clone()];
    for (const seg of wg.segments) {
      if (seg.bz < 90) continue;
      const a = path[path.length-1], length = Math.hypot(seg.bx-a.x,seg.bz-a.z);
      const count = Math.ceil(length / 5);
      for (let i=1;i<=count;i++) {
        const x=a.x+(seg.bx-a.x)*i/count, z=a.z+(seg.bz-a.z)*i/count;
        path.push(V(x,groundY(game,x,z)+.6,z));
      }
      if (Math.hypot(seg.bx-out[0],seg.bz-out[1]) < .1) break;
    }
    if (path.length < 2 || Math.hypot(path.at(-1).x-out[0],path.at(-1).z-out[1]) > 1) return null;
    const xyz = [], flows = [], perStep = isTouch() ? 8 : 18;
    for (let i=1;i<path.length;i++) {
      const a=path[i-1], d=path[i].clone().sub(a);
      for(let j=0;j<perStep;j++) {
        xyz.push(a.x,a.y,a.z);
        flows.push(d.x,d.y,d.z,Math.random());
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('flow',new THREE.Float32BufferAttribute(flows,4));
    const mat = game._mqRoadMaterial || roadMaterial();
    game._mqRoadMaterial = null;
    const age = mat.uniforms.age;
    const dust=new THREE.Points(geo,mat); dust.frustumCulled=false;
    game.scene.add(dust);
    return {path,perStep,dust,age,refresh:0,gate:path[Math.max(0,path.length-10)],post:path.at(-1)};
  }

  Object.assign(GP, {
    mqState() { const st = this.openingState && this.openingState(); return st && st.mq ? st : null; },
    mqOn() { return !!this.mqState(); },

    // Compile the field variants with the town's lights, fog and environment.
    // Retain material references until the boss falls, without spawning actors.
    mqWarmField(stage, batches) {
      if (this._mqFinishWarm) {
        if (!stage) this._mqFinishWarm(batches);
        return;
      }
      if (this._mqWarm || !this.renderer || !this.scene) return;
      const tmp = new THREE.Scene(), proxies = new THREE.Group();
      tmp.fog = this.scene.fog; tmp.environment = this.scene.environment;
      this.scene.traverseVisible(o => { if (o.isLight) tmp.children.push(o); });
      let lightCount = tmp.children.length;
      const actors = [];
      tmp.add(proxies);
      const origin = V(0,0,0);
      makeTear(proxies, origin, 0);
      makePuff(proxies, origin, 0xffffff, 1, 1, 1);
      makeFire(proxies, 0, 0, 0);
      const roots=window.CR_FUNGI ? window.CR_FUNGI.trail(proxies, {path:window.CR_FUNGI.path(this, V(0,0,0), V(0,0,12))}) : new THREE.Group();
      if (window.CR_FUNGI) { const K=window.CR_FUNGI.kit(); proxies.add(new THREE.Mesh(K.geo[0], K.mat)); }
      mats();
      const cloud = new THREE.Group();
      cloud.add(new THREE.Mesh(new THREE.CircleGeometry(4,32), cloudMat.clone()),
        new THREE.Mesh(new THREE.RingGeometry(3.75,4,40), cloudRingMat.clone()));
      anchored(cloud);
      sporeWind(cloud,4,2.4,false);
      proxies.add(cloud);
      const phalanx = [];
      if (this.player?.classId === 'vanguard' && this.makePhalanxEffects) {
        const fx = this.makePhalanxEffects(proxies);
        phalanx.push(fx.ring,fx.dome,fx.orbitGroup.children[0]);
      }
      // The entrance, killing blow and return use identical vertex data.
      // Warm the actual quality tier, then lend the same GPU buffer to the shot.
      const threads=signalThreads(isTouch() || this.gfxQuality==='low' || this._ultraLow, false);
      proxies.add(threads);
      // The road reveal uses its own Points shader. Warm one vertex with the
      // exact flow layout. Pathfinding, terrain sampling and random seeds
      // still happen at the quest handoff, with the world fully restored.
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0],3));
      roadGeo.setAttribute('flow', new THREE.Float32BufferAttribute([0,0,0,0],4));
      const road = new THREE.Points(roadGeo, roadMaterial());
      proxies.add(road);
      // compile() alone misses ANGLE's first render to the multisampled target.
      // Draw the actual instanced trail and signal vertex formats offscreen too.
      for (const obj of [...roots.children,...cloud.children,...phalanx,threads,road]) {
        const proxy=Object.create(obj);
        proxy.children=[]; proxy.parent=tmp;
        actors.push(proxy);
      }
      const boss = M.ZONES.find(z => z.id === 'meadows')?.boss;
      const held = [];
      // Town has different fog, lighting and shadow keys from the Cove.
      // Keep the exact first-hit and loot variants linked through Fungaron.
      const effect = (geometry, material) => {
        const mesh = new THREE.Mesh(geometry, material);
        tmp.add(mesh);
        held.push(material);
        const proxy = Object.create(mesh);
        proxy.children = [];
        actors.push(proxy);
      };
      // Link the existing tier-two armor program before the first rank-up.
      // Compile only: no model fetch, attachment, draw or disposal of the
      // shared material. The proxy borrows the skeleton for the skinning key.
      if (window.CR_ARMORLOOK?.plate && window.CR_TOON && this.player?.glbNode) {
        const body = window.CR_TOON.bodyOf(this.player.glbNode);
        if (body?.isSkinnedMesh) {
          const proxy = Object.create(body);
          proxy.children = [];
          proxy.parent = tmp;
          proxy.material = window.CR_ARMORLOOK.plate();
          tmp.children.push(proxy);
        }
      }
      // The first chopped plant near the ring can have four colour channels
      // and no albedo. The textured RGBA and RGB variants use different keys.
      if (this.makeSliceMat) {
        const tile = new THREE.PlaneGeometry(1, 1);
        tile.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16).fill(1), 4));
        const mat = this.makeSliceMat({vertexColors:true}, 1, 0xff4e22, 0x5a3b2a, null).mat;
        proxies.add(new THREE.Mesh(tile, mat));
      }
      // Use the shared pod geometry and shader without spawning a projectile.
      // The world owns these resources beyond the field warm-up lifetime.
      if (this.makeSporePod && !this._ultraLow && this.gfxQuality !== 'low') {
        const pod = this.makeSporePod();
        tmp.add(pod);
        actors.push(Object.create(pod));
      }
      const color = new THREE.Color(0xffffff);
      if (this.makeFlipbookMaterial) {
        this._vfxPlaneGeo ||= new THREE.PlaneGeometry(1, 1);
        effect(this._vfxPlaneGeo, this.makeFlipbookMaterial(this.vfxTextures?.impact || null,
          {frames:[1], cols:6, rows:5}, 0xffffff, true));
      }
      if (this.makeShockPillarMaterial && this.buildJaggedSpireGeo) {
        this._pillarGeo ||= this.buildJaggedSpireGeo();
        effect(this._pillarGeo, this.makeShockPillarMaterial(color, color));
      }
      if (this.makeLootMaterial && this._soc?.geos) {
        const geo = this._soc.geos;
        if (geo.ring) effect(geo.ring, this.makeLootMaterial(true, color, color, .6));
        if (geo.pillar) effect(geo.pillar, this.makeLootMaterial(false, color, color, .6));
      }
      if (this.makeLightPillar) {
        const pillar=this.makeLightPillar(origin,0xffe08a);
        for (const mesh of [pillar.m,pillar.ring]) {
          tmp.add(mesh);
          held.push(mesh.material);
        }
      }
      for (const key of [M.MOB_TYPES.inferno_imp.model, M.MOB_TYPES.sporecap_brute.model, boss?.model,
        M.MOB_TYPES.meadow_slime.model, M.MOB_TYPES.field_rat.model, M.MOB_TYPES.cluckbeast.model]) {
        this.modelCache?.[key]?.traverse(o => {
          if (!o.isMesh) return;
          for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
            const copy = mat.clone();
            if (o.isSkinnedMesh) copy.skinning = true;
            window.makeAnimeMaterial?.(copy);
            this.patchHitRim?.(copy);
            this.patchMobSurface?.(copy, key);
            const proxy = Object.create(o);
            proxy.material = copy; proxy.children = []; proxy.parent = tmp;
            tmp.children.push(proxy);
            actors.push(proxy);
            held.push(copy);
          }
        });
      }
      this._mqSignal = {threads, proxies};
      this._mqWarm = () => {
        this._mqSignal = null;
        // Keep only the ready road program across the final dialogue. The
        // first live Points object takes ownership or the timeout frees it.
        if (this._mq?.finale && !this._mq.road && !this._mqRoadMaterial) {
          proxies.remove(road);
          roadGeo.dispose();
          const material = this._mqRoadMaterial = road.material;
          // A full memory outlasts the original 30 s grace period. Keep the
          // already linked trail shader until the return shot consumes it.
          const filmSeconds=this._mq.memory ? window.CR_CINE?.get('last_time')?.END||0 : 0;
          setTimeout(() => {
            if (this._mqRoadMaterial !== material) return;
            this._mqRoadMaterial = null;
            material.dispose();
          }, filmSeconds ? (filmSeconds+50)*1000 : 30000);
        }
        // If the signal is in flight the scene owns it until mqClearFx.
        disposeObj(proxies);
        for (const material of held) material.dispose();
        this._mqFinishWarm = this._mqLink = this._mqWarm = null;
      };
      const link = () => {
        // Use the restored town lights and environment for the actual draw.
        const lights = [];
        this.scene.traverseVisible(o => { if (o.isLight) lights.push(o); });
        tmp.children.splice(0, lightCount, ...lights);
        lightCount = lights.length;
        tmp.fog = this.scene.fog;
        tmp.environment = this.scene.environment;
        this.renderer.compile(tmp, this.camera);
        return lights.length;
      };
      const finish = draws => {
        this._mqFinishWarm = this._mqLink = null;
        const lit = link();
        if (!this._ultraLow && actors.length) {
          if (!draws) this.warmStoryDraw?.(tmp,actors,lit);
          else {
            // Keep the driver's first-use queue short. The veil polls a
            // fence between groups within its existing upload budget.
            const size = Math.ceil(actors.length/(this.renderer.getContext?.()?.fenceSync ? 5 : 3));
            for (let i=0; i<actors.length; i+=size) {
              const group = actors.slice(i, i+size);
              draws.push(() => {
                if (this._mqWarm) this.warmStoryDraw?.(tmp,group,lit);
              });
            }
          }
        }
      };
      if (stage) {
        this._mqFinishWarm = finish;
        this._mqLink = link;                           // the loading screen queues these with the town's own shaders
        tmp.traverse(o => { if (o.material) stage(o); });
      } else finish(batches);
    },
    // Only defer presentation. XP, inventory and quest saves happen at the kill.
    holdEpisodeNotices() {
      return !!(this._cvS?.deferLoot || this._epShot || this._mq?.shot || this._mq?.finale || this._mqKillingBoss);
    },
    flushEpisodeNotices() {
      if (this.holdEpisodeNotices()) return;
      const notices = this._episodeNotices;
      this._episodeNotices = null;
      if (notices?.owner === this.player) {
        for (const entry of notices.feed) this.feedEntry(...entry);
        if (notices.rank) this.fameBanner(...notices.rank);
      }
      if (!this._equipActive && this._equipQueue?.length) this.showNextEquipCard?.();
    },
    episodeNotices() {
      if (this._episodeNotices?.owner !== this.player)
        this._episodeNotices = { owner:this.player, feed:[] };
      return this._episodeNotices;
    },
    mqSave() { this.saveMMOState && this.saveMMOState(); },
    // the Old Windmill Ruins and the Fungal Fairy Ring built on the south road out of the Bastion
    // (mmo_architecture.js), a short walk from the gate (the Meadows quest sites are hundreds of metres out)
    mqSites() {
      if (!this._mqSites) {
        const mill = V(-24, 0, 66), ring = V(26, 0, 71);
        const door = V(Math.sin(MILL_YAW), 0, Math.cos(MILL_YAW));
        // where the hero is sent: open ground in front of the windmill door and on the town side of the
        // ring (the centres are inside the tower's wall and the mushroom circle, so auto-run walked into them)
        const front = this.mqSafeSpot(mill.x + door.x * 10, mill.z + door.z * 10, 2);
        const toTown = V(-ring.x, 0, -ring.z).normalize();
        const ringFront = this.mqSafeSpot(ring.x + toTown.x * 11, ring.z + toTown.z * 11, 2);
        // the tear opens a little to the side of the door path, on clear grass
        const side = V(door.z, 0, -door.x);
        const tear = this.mqSafeSpot(mill.x + door.x * 15 + side.x * 5, mill.z + door.z * 15 + side.z * 5, 4);
        const sites = { mill, ring, door, front, ringFront, tear };
        if (!(this.worldObstacles && this.worldObstacles.length)) return sites;   // props not streamed in yet: try again later
        this._mqSites = sites;
      }
      return this._mqSites;
    },
    // is this ground open: dry, and clear of every building / prop collision circle by `pad` metres
    mqClear(x, z, pad) {
      if (groundY(this, x, z) < -0.35) return false;
      const wo = this.worldObstacles || [];
      for (let i = 0; i < wo.length; i++) { const o = wo[i]; if (Math.hypot(o.x - x, o.z - z) < o.r + (pad || 1.5)) return false; }
      return true;
    },
    // the nearest open point to (x, z), searched in rings outward
    mqSafeSpot(x, z, pad) {
      if (this.mqClear(x, z, pad)) return V(x, 0, z);
      for (let R = 1.5; R <= 18; R += 1.5) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
          if (this.mqClear(px, pz, pad)) return V(px, 0, pz);
        }
      }
      return V(x, 0, z);
    },
    // spawn a story monster on open ground near (x, z)
    mqMob(id, def, x, z) {
      const s = this.mqSafeSpot(x, z, 1.6);
      return this.createWorldMob(id, def, s.x, s.z, null);
    },

    // ---- 1. arrival ----------------------------------------------------------------------
    mqFaceRoad() {
      // While the gate is opaque, face the road used by spawnHuntPack.
      // Start with the hero in frame, never a pan across from the Cove.
      const p = this.player;
      if (!p || !this.mqArrive || this._mq?.arrival) return;
      const radius = (M.WORLD?.townRadius || 46) + 14;
      const distance = radius / Math.hypot(40,330);
      const dx = 40*distance-p.pos.x, dz = 330*distance-p.pos.z;
      this.cameraYaw = Math.atan2(-dx,-dz);
      p.yaw = Math.atan2(dx,dz);
      this._camLookBlend = 0;
      this._camLookTarget = null;
    },
    mqEntryTick(E, p, dt) {
      const shot = E.shot;
      // The framing is a render-only offset. Input always owns the real
      // orbit, including wheel changes during the reveal.
      if (Math.hypot(p.pos.x-shot.x,p.pos.z-shot.z) > .15 ||
          Math.abs(this.cameraYaw-shot.yaw) > .01 ||
          Math.abs(this.cameraPitch-shot.pitch0) > .01 ||
          Math.abs(this.cameraZoom-shot.zoom0) > .01 || this.mouseDownLeft) shot.release = true;
      shot.t += dt * (shot.release ? 4 : 1);
      const u = Math.min(1, shot.t / shot.max);
      shot.blend = 1 - u*u*(3-2*u);
      if (u === 1 || p.dead) this.mqEndShot();
    },
    mqArrive() {
      const st = this.openingState && this.openingState(); if (!st) return false;
      if (!st.mq) { st.mq = { s: 'hunt' }; this.mqSave(); }
      const E = this._mq = this._mq || {};
      if (this.player && !E.arrival) {
        E.arrival = true;
        E.shot = { entry:true, t:0, max:2.65, blend:1, x:this.player.pos.x, z:this.player.pos.z,
          yaw:this.cameraYaw, pitch0:this.cameraPitch, zoom0:this.cameraZoom };
        bars(true);
        // This chapter card already names the region.
        this._regionBanner?.classList.remove('play');
        caption('EPISODE I','The First Signal',2.65,'Ashenvale Bastion');
      }
      this.audio?.preloadVoice?.(['arc_tether']);
      say(this, EL, 'mq_elric_0', 'Lyra! You opened the gate from the cove? Then that roar was—', 3.2);
      say(this, LY, 'mq_lyra_arrive', 'Ignaroth. Awake. And this one stood against it.', 3.4);
      say(this, EL, 'mq_elric_1', 'Then the Bastion owes you a blade. Its vanguard is burning the east fields. Go!', 4);
      say(this, LY, 'arc_tether', "I have to hold the gate here in the Bastion. Follow my signal. You'll hear me, wherever you go.", 5.3, 20000);
      return true;
    },

    // the opening's Alpha step: the story moments come first, and Old Mossbelly is the Alpha
    mqStartAlpha() {
      const st = this.mqState(); if (!st) return false;
      const s = st.mq.s;
      if (s === 'hunt' || s === 'embers') { this.mqEmbers(); return true; }
      if (s === 'mill') { this.mqMill(); return true; }
      if (s === 'moss') { this.mqMoss(); return true; }
      return false;
    },

    // ---- 2. embers in the grass --------------------------------------------------------------
    mqEmbers() {
      const st = this.mqState(); mats();
      st.mq.s = 'embers'; st.mq.k = st.mq.k || 0; this.mqSave();
      const p = this.player, mill = this.mqSites().front;
      const dir = V(mill.x - p.pos.x, 0, mill.z - p.pos.z);
      const far = dir.length(); dir.normalize();
      const len = Math.max(24, Math.min(56, far - 16));
      const a = p.pos.clone().add(dir.clone().multiplyScalar(8));
      const side = V(dir.z, 0, -dir.x);
      const E = this._mq = this._mq || {};
      this.mqClearFx('fire');
      E.fire = [];
      for (let d = 0; d <= len; d += 4.5) {
        const w = Math.sin(d * 0.21) * 2.2;
        const x = a.x + dir.x * d + side.x * w, z = a.z + dir.z * d + side.z * w;
        if (!this.mqClear(x, z, 0.4)) continue;
        E.fire.push(makeFire(this.scene, x, groundY(this, x, z), z));
      }
      E.trailA = a; E.trailDir = dir; E.trailLen = len;
      this.mqSparks(E.fire);
      if (E.fire.length) {
        E.shot = { at:E.fire[Math.floor(E.fire.length/2)].position.clone().add(V(0,1.5,0)), t:0, pitch:.36, zoom:3, max:2.2 };
        bars(true);
        caption('THE MEADOWS', 'Ash in the grass', 2.3);
      }
      this.mqSpawnEmbers(EMBERS - st.mq.k);
      say(this, LY, 'mq_lyra_embers', 'These embers fell from its wings. The slimes are swallowing them. Burst them before the fields catch!', 5);
      if (this.storyObjective) this.storyObjective('BURST THE EMBER SLIMES');
      this.mqEmberBanner(true);
    },
    // embers rising off the burning grass (one small point cloud for the whole trail)
    mqSparks(fires) {
      const E = this._mq; this.mqClearFx('sparks'); E.sparks = [];
      if (!fires || !fires.length) return;
      const N = Math.min(140, fires.length * 12);
      const pos = new Float32Array(N * 3), base = [];
      for (let i = 0; i < N; i++) {
        const f = fires[i % fires.length];
        const b = [f.position.x + (Math.random() - 0.5) * 2.4, f.position.y, f.position.z + (Math.random() - 0.5) * 2.4, Math.random() * 3, 0.8 + Math.random() * 1.4, f];
        base.push(b); pos[i * 3] = b[0]; pos[i * 3 + 1] = b[1]; pos[i * 3 + 2] = b[2];
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial(Object.assign(addMat(0xffa040, 0.95, tex().dot), { size: 0.22 }));
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.userData.base = base;
      this.scene.add(pts); E.sparks.push(pts);
    },
    mqSpawnEmbers(n) {
      const E = this._mq; if (!E || !E.trailA || n <= 0) return;
      const p = this.player;
      for (let i = 0; i < n; i++) {
        const f = 0.3 + 0.6 * ((i + 1) / n);
        const c = E.trailA.clone().add(E.trailDir.clone().multiplyScalar(E.trailLen * f));
        const x = c.x + (Math.random() - 0.5) * 4, z = c.z + (Math.random() - 0.5) * 4;
        try {
          const m = this.mqMob('mq_ember_' + i + '_' + Date.now().toString(36), { type: 'meadow_slime', name: 'Ember Slime', level: Math.max(1, p.level || 1) }, x, z);
          if (m) { m._mqEmber = true; m.isAdd = true; m.tint = 0xff5a1a; }
        } catch (e) { /* the count still advances on what spawned */ }
      }
    },
    mqEmberBanner(fresh) {
      const st = this.mqState(); if (!st) return;
      banner("IGNAROTH'S EMBERS", `${st.mq.k} / ${EMBERS} Ember Slimes defeated`, st.mq.k / EMBERS, 'gold' + (fresh ? ' pop' : ''));
    },
    mqEmbersDone() {
      const st = this.mqState(); if (!st || st.mq.s !== 'embers') return;
      st.mq.s = 'mill'; this.mqSave();
      const E = this._mq || {};
      (E.fire || []).forEach((f) => { f.userData.out = true; });
      banner('THE FIELDS ARE SAFE', 'The embers are out', 1, 'gold done pop');
      say(this, LY, 'mq_lyra_hear', "Wait… do you hear that? It's coming from the old windmill.", 4);
      afterTalk(() => { const s = this.mqState(); if (s && s.mq.s === 'mill') this.mqMill(); }, 1400, 7000);
    },

    // ---- 3. the windmill ----------------------------------------------------------------------
    mqMill() {
      const st = this.mqState(); if (!st) return;
      st.mq.s = 'mill'; this.mqSave();
      const E = this._mq = this._mq || {};
      E.mill = { at: false, imps: 0 };
      this.setOpBeacon && this.setOpBeacon(this.mqSites().front);
      if (this.storyObjective) this.storyObjective('LISTEN AT THE WINDMILL');
      this.mqMillBanner(true);
    },
    mqMillBanner(fresh) {
      const E = this._mq; if (!E || !E.mill) return;
      const p = this.player, mill = this.mqSites().front;
      if (!E.mill.at) {
        const d = Math.round(Math.hypot(mill.x - p.pos.x, mill.z - p.pos.z));
        banner('THE OLD WINDMILL', `Static on the wind · ${d} m`, 0, 'gold' + (fresh ? ' pop' : ''));
      } else if (!E.mill.out) banner('THE SIGNAL', 'Something is coming through the tear…', 0, 'danger' + (fresh ? ' pop' : ''));
      else banner('RIFT IMPS!', `${E.mill.imps} / ${IMPS} defeated`, E.mill.imps / IMPS, 'danger' + (fresh ? ' pop' : ''));
    },
    mqMillArrive() {
      const E = this._mq; E.mill.at = true;
      this.episodeCredit('meadows','explore',0);
      const S = this.mqSites(), c = S.tear, p = this.player;
      const cy = groundY(this, c.x, c.z);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      // a short shot: bars in, the camera turns to the tear beside the windmill, the Signal speaks through it
      bars(true);
      E.shot = { at: V(c.x, cy + 3.2, c.z), t: 0, pitch:0.28, zoom:1.6, max:9 };
      caption('OLD WINDMILL', 'The second voice', 2.8);
      this.clearOpBeacon && this.clearOpBeacon();
      if (this.setSkyRiftState) this.setSkyRiftState({ scale: 1.2 });
      if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(0.8);
      staticFlash(2200);
      flash('radial-gradient(circle, rgba(190,140,255,.45), rgba(120,70,220,0) 70%)', 900);
      if (!this.audio?.playFeedback?.('p5_tear', .28)) this.audio?.playSpell?.('warp');
      if (this.shakeCamera) this.shakeCamera(0.35, 0.5);
      if (E.tear) disposeObj(E.tear);
      const tear = E.tear = makeTear(this.scene, c, cy);
      this.mqPuff(V(c.x, cy + 2.4, c.z), 0xb89cff, 50, 3, 1.4);
      const u = UI();
      // Fast riders can reach the mill during Lyra's handoff. Preserve the
      // current line while dropping obsolete directions still in the queue.
      if (this.audio?.voice?.id === 'arc_tether') u.dropQueued?.();
      else u.clearSpeech?.();
      say(this, SG, 'bo_signal_1', '…Seraph… the anchor… is already here…', 3.6);
      say(this, LY, 'mq_lyra_voice', 'That voice again. It knew my gate. It knows something about me.', 4.2);
      if (this.storyObjective) this.storyObjective('THE SIGNAL');
      // the imps step out of the tear once the Signal has finished; Lyra's answer plays over the fight
      const A = this.audio, lyraLen = (A && A.voiceDuration && A.voiceDuration('mq_lyra_voice')) || 4.2;
      const t0 = performance.now();
      const go = () => {
        if (this._mq !== E || !E.mill || E.tear !== tear) return;
        const el = performance.now() - t0;
        if (el < 2600 || (talkLeft() > lyraLen + 0.3 && el < 9000)) { setTimeout(go, 100); return; }
        if (this.shakeCamera) this.shakeCamera(0.45, 0.4);
        flash('radial-gradient(circle, rgba(170,110,255,.5), rgba(120,70,220,0) 70%)', 700);
        this.mqPuff(V(c.x, cy + 1.6, c.z), 0xa98bff, 90, 6, 1.5);
        for (let i = E.mill.imps; i < IMPS; i++) {
          const a = (i / IMPS) * Math.PI * 2 + 0.4;
          try {
            const m = this.mqMob('mq_imp_' + i + '_' + Date.now().toString(36), { type: 'inferno_imp', name: 'Rift Imp', level: Math.max(1, this.player.level || 1) }, c.x + Math.sin(a) * 3, c.z + Math.cos(a) * 3);
            if (m) { m._mqImp = true; m.isAdd = true; m.dmg = Math.max(1, Math.round(m.dmg * 0.7)); }
          } catch (e) { /* counted below */ }
        }
        E.mill.out = true; E.shot = null; bars(false);
        this.mqMillBanner(true);
        if (this.storyObjective) this.storyObjective('DEFEAT THE RIFT IMPS');
      };
      setTimeout(go, 100);
    },
    mqMillDone() {
      const st = this.mqState(); if (!st || st.mq.s !== 'mill') return;
      const E = this._mq || {};
      if (this.setSkyRiftState) this.setSkyRiftState({ scale: null });
      if (E.tear) {
        E.tear.userData.want = 0;
        const T = E.tear;
        setTimeout(() => { if (this._mq && this._mq.tear === T) { disposeObj(T); this._mq.tear = null; } }, 2600);
      }
      // spore roots crawl from the windmill toward the ridge where Old Mossbelly waits
      const mill = this.mqSites().mill, spot = this.mqMossSpot();
      st.mq.s = 'moss'; st.mq.moss = [Math.round(spot.x), Math.round(spot.z)]; this.mqSave();
      this.mqRoots(this.mqSites().front, spot);
      // Lyra can speak for several seconds before the guardian spawns.
      // Keep both the world marker and auto-run on the new trail throughout.
      this.setOpBeacon?.(spot);
      E.mill = null;
      say(this, LY, 'mq_lyra_roots', "Look, the spore roots. They're all pulsing the same way.", 3.6);
      banner('THE IMPS ARE GONE', 'Follow the living roots', 1, 'gold done pop');
      afterTalk(() => { const s = this.mqState(); if (s && s.mq.s === 'moss') this.startAlpha(); }, 2200, 6000);
    },
    // His den: open grass off the road, dry and level, 36-50 m out from the windmill. Far enough from the Fairy
    // Ring that the second leg is a real walk (it used to be the paved highway, ten steps from the Ring).
    mqMossSpot() {
      const { mill, ring, front } = this.mqSites(), W = this.worldGen;
      let best = null, bs = -Infinity;
      for (let i = 0; i < 36; i++) for (const R of [36, 42, 48]) {
        const a = i * Math.PI / 18, x = mill.x + Math.sin(a) * R, z = mill.z + Math.cos(a) * R;
        if (Math.hypot(x, z) < 57) continue;                             // outside the town wall
        const road = W?.roadDist ? W.roadDist(x, z) : 20;
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < 8; k++) { const y = groundY(this, x + Math.sin(k * .785) * 8, z + Math.cos(k * .785) * 8); lo = Math.min(lo, y); hi = Math.max(hi, y); }
        if (lo < -0.3 || !this.mqClear(x, z, 4)) continue;
        const trees = (this.worldObstacles || []).filter((o) => o.r > 0 && Math.hypot(o.x - x, o.z - z) < 15).length;
        const sc = Math.min(road, 16) * .5 + Math.min(trees, 4) * .7 - Math.abs(Math.hypot(x - ring.x, z - ring.z) - 70) * .06 - (hi - lo) * 2 - Math.hypot(x - front.x, z - front.z) * .03;
        if (sc > bs) { bs = sc; best = V(x, 0, z); }
      }
      return best || V(mill.x - 30, 0, mill.z - 18);
    },
    mqRoots(from, to) {
      const E = this._mq = this._mq || {};
      const F = window.CR_FUNGI;
      E.rootT = 0;
      if (!F || Math.hypot(to.x - from.x, to.z - from.z) < 4) { this.mqClearFx('roots'); return; }
      const roads = this.worldGen, ring = Math.hypot(to.x - this.mqSites().ring.x, to.z - this.mqSites().ring.z) < 22;
      const opt = {
        path: F.path(this, from, ring ? this.mqSites().ring : to), seed: ring ? 8 : 5, fat: 1.1,
        ground: (x, z) => groundY(this, x, z), clear: (x, z, pad) => this.mqClear(x, z, pad),
        road: (x, z) => roads?.roadDist ? roads.roadDist(x, z) : 99,
        // Mossbelly's caps are warm and mossy; the ones that lead to Mycelord take on his violet
        from: ring ? [1.0, .98, .82] : [1.18, .96, .66], to: ring ? [.98, .74, 1.2] : [1.15, .8, .5],
        colony: ring ? null : to
      };
      const old = E.roots?.[0];
      if (old) F.retarget(old, opt); else E.roots = [F.trail(this.scene, opt)];
      const P = opt.path; this.grassU?.uTrailA?.value.set(P.x, P.z, P.dx, P.dz); this.grassU?.uTrailB?.value.set(P.len, P.amp, P.freq, P.phase);
      if (this.grassU?.uTrailBow) this.grassU.uTrailBow.value = P.bow;
      E.lead = { on: true, off: 0, best: Infinity, idle: 0 };
    },
    // The roots do the pointing. The gold arrow only comes back for someone who has lost them.
    mqLead(dt) {
      const E = this._mq, P = E?.roots?.[0]?.userData.path, L = E?.lead;
      if (!P || !L) { this._mqOnTrail = false; return; }
      const at = window.CR_FUNGI.lateral(P, this.player.pos.x, this.player.pos.z), left = P.len - at.s;
      L.off = at.d > 8 ? L.off + dt : 0;
      if (left < L.best - 1.5 || E.moss?.met) { L.best = left; L.idle = 0; } else L.idle += dt;
      L.on = L.off < 1.6 && L.idle < 12;
      this._mqOnTrail = L.on && !this._autoRun;
      if (this._opBeacon) this._opBeacon.g.visible = !this._mqOnTrail;
    },

    // ---- 4. Old Mossbelly (the opening's Alpha) ---------------------------------------------------
    mqMoss() {
      const st = this.mqState(); if (!st) return;
      st.stage = 5; st.mq.s = 'moss'; this.mqSave();
      const p = this.player;
      const at = st.mq.moss ? V(st.mq.moss[0], 0, st.mq.moss[1]) : p.pos.clone().add(V(0, 0, 20));
      if (!(this._mq && this._mq.roots && this._mq.roots.length)) this.mqRoots(this.mqSites().front, at);   // after a reload
      const lvl = Math.max(2, (p.level || 1) + 1);
      const m = this.createWorldMob('op_alpha_' + Date.now().toString(36), { type: 'sporecap_brute', name: '★ Old Mossbelly', level: lvl, elite: true }, at.x, at.z, null);
      m.isAdd = true; m._alpha = true; m._mqMoss = true;
      m.maxHp = Math.round(m.maxHp * 1.15); m.hp = m.maxHp;
      m.dmg = Math.max(1, Math.round(m.dmg * 0.6));
      this._opAlpha = m; this._opAlphaAdds = false;
      const E = this._mq = this._mq || {};
      E.moss = { m, met: false, cd: 5, clouds: 0 };
      this.setOpBeacon && this.setOpBeacon(at);
      if (this.storyObjective) this.storyObjective('FOLLOW THE SPORE ROOTS');
      this.updateAlphaBanner(true);
    },
    mqAlphaBanner(fresh) {
      const m = this._opAlpha; if (!m || !m._mqMoss) return false;
      const p = this.player;
      const d = Math.round(Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z));
      const info = d > 17 ? `Follow the living roots · ${d} m` : `Stay out of the spores! · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`;
      banner('★ OLD MOSSBELLY', info, 1 - m.hp / m.maxHp, 'danger' + (fresh ? ' pop' : ''));
      return true;
    },
    mqMossMeet() {
      const E = this._mq, m = E.moss.m; E.moss.met = true;
      this.audio?.preloadVoice?.(['mq_lyra_ring','mq_fung_rise','mq_lyra_fung']);
      // Rasterize the Ring star during the entrance. Creating a canvas and
      // resolving a new font on the first map tick can stall the handoff.
      setTimeout(() => {
        if (this._mq === E && E.moss?.m === m && !m.dead)
          this.drawMapGlyph?.(null,'✦','#ffcf70',16,0,0,true);
      }, 300);
      const gy = groundY(this, m.pos.x, m.pos.z);
      // a two-second entrance: bars, the camera on him, a green burst, and he holds still for it
      bars(true);
      E.shot = { at: V(m.pos.x, gy + 2.4, m.pos.z), t: 0, max: 2.4, pitch:.27, zoom:1 };
      m.stunTimer = Math.max(m.stunTimer || 0, 2.4);
      this.mqPuff(V(m.pos.x, gy + 1.2, m.pos.z), 0x9cff7a, 110, 7, 1.8);
      flash('radial-gradient(circle, rgba(150,255,140,.38), rgba(80,200,60,0) 70%)', 800);
      if (this.shakeCamera) this.shakeCamera(0.55, 0.45);
      caption('ELITE', 'Old Mossbelly', 3, 'The Spore Mother wakes');
      say(this, LY, 'mq_lyra_moss', "It's guarding something. Stay out of the green!", 3.4);
      if (this.storyObjective) this.storyObjective('SLAY OLD MOSSBELLY');
    },
    // a spore cloud blooms under the hero: 1.4 s to step out, then it chokes for 3 s
    mqCloud(at) {
      mats();
      const E = this._mq; if (!E) return;
      const r = 4;
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), cloudMat.clone());
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.25, r, 40), cloudRingMat.clone());
      disc.rotation.x = ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
      g.add(disc, ring); g.position.set(at.x, groundY(this, at.x, at.z) + 0.09, at.z);
      anchored(g);
      g.userData.drift = sporeWind(g,r,2.4,false);
      this.scene.add(g);
      (E.clouds = E.clouds || []).push({ g, disc, ring, t: 0, r, tick: 0 });
      if (E.moss && E.moss.clouds++ === 0) say(this, LY, 'mq_lyra_cloud', 'Out of the cloud, now!', 2.2, 1500);
    },

    // ---- the handoff: Lyra points at the Fairy Ring --------------------------------------------
    mqHandoff() {
      const st = this.mqState(); if (!st) return false;
      st.mq.s = 'ring'; this.mqSave();
      say(this, LY, 'mq_lyra_ring', "The roots all run to the Fairy Ring. Whatever's calling, it's there.", 4.2);
      return true;
    },

    // ---- 5. the Fairy Ring and Mycelord Fungaron ------------------------------------------------
    mqRing(fresh) {
      const st = this.mqState(); if (!st || (st.mq.s !== 'ring' && st.mq.s !== 'fung')) return;
      if(!this.chronUnlocked?.('last_time') && window.CR_CINE?.has('last_time')){
        window.CR_CINE.preload('last_time',this.player?.classId);
        this.audio?.preloadVoice?.(['mw_memory','mw_tears']);
      }
      if (st.mq.s !== 'ring') { st.mq.s = 'ring'; this.mqSave(); }
      const E = this._mq = this._mq || {};
      const front = this.mqSites().ringFront;
      E.ring = { at: false, target:front };
      // they grow out of the colony he was guarding, if the hero is still standing by it
      const den = st.mq.moss && V(st.mq.moss[0], 0, st.mq.moss[1]);
      this.mqRoots(den && Math.hypot(den.x - this.player.pos.x, den.z - this.player.pos.z) < 26 ? den : this.player.pos, front);
      this.setOpBeacon?.(front);
      if (this.storyObjective) this.storyObjective('EPISODE I · THE FAIRY RING');
      this.mqRingBanner(fresh);
    },
    mqRingBanner(fresh) {
      const E = this._mq; if (!E || !E.ring) return;
      const p = this.player, ring = this.mqSites().ring;
      const m = E.ring.boss;
      if (m && !m.dead) {
        banner('☠ MYCELORD FUNGARON', `Tyrant of the Meadows · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`, 1 - m.hp / m.maxHp, 'danger' + (fresh ? ' pop' : ''));
        return;
      }
      if (E.ring.at) return;
      // The cutscene starts at the ring boundary, not at the beacon inside.
      const d = Math.max(1,Math.ceil(Math.hypot(ring.x - p.pos.x, ring.z - p.pos.z)-20));
      banner('EPISODE I · REACH THE FAIRY RING', `Follow the roots · ${d} m`, 0, 'gold' + (fresh ? ' pop' : ''));
    },
    mqRingArrive() {
      const E = this._mq, st = this.mqState(); E.ring.at = true;
      this.mqClearFx('roots');
      st.mq.s = 'fung'; this.mqSave();
      this.audio?.preloadVoice?.(['mq_lyra_glow','mq_fung_wait','mq_lyra_after','mw_road']);
      const ring = this.mqSites().ring, p = this.player, gy = groundY(this, ring.x, ring.z);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      this.clearOpBeacon && this.clearOpBeacon();
      this.episodeCredit('meadows','explore',1);
      // dusk falls, bars in, the camera turns to the ring and its ground starts to glow
      E.dusk = true; if (this.setTimeOfDay) this.setTimeOfDay(0.742);
      bars(true);
      E.shot = { at: V(ring.x, gy + 2.5, ring.z), t: 0, max: 12, pitch:.43, zoom:5 };
      caption('THE FUNGAL FAIRY RING', 'A burned compass spins toward the north', 3);
      if (this.shakeCamera) this.shakeCamera(0.25, 0.6);
      const model = M.ZONES.find(z=>z.id==='meadows')?.boss?.model;
      if (model && this.ensureMobModel) this.ensureMobModel(model,()=>{});
      this.mqGlow(ring);
      setTimeout(() => {
        if (this._mq !== E || !E.ring || E.ring.boss || st.mq.s !== 'fung') return;
        const retry = () => {
          this.mqEndShot(); this.mqClearFx('glow');
          E.dusk = false; if (this.setTimeOfDay) this.setTimeOfDay(null);
          this.mqRing(true);
        };
        const L = Math.max(3, (p.level || 1) + 1);
        const z = (M.ZONES || []).find((q) => q.id === 'meadows');
        const def = z && z.boss;
        if (!def) { retry(); return; }
        this.impactGround?.(ring,4.3,0x63ffa8,3,3);
        this.vfxLight?.(ring,9,0x55ffc1,1.9,1.55,1.8);
        this.mqPuff(V(ring.x,gy+.55,ring.z),0xcaff89,62,5,1.7);
        if (this.shakeCamera) this.shakeCamera(.46,.55);
        const m = this.createWorldMob('mq_fung_' + Date.now().toString(36), { type: def.type, name: def.name, level: L, bossDef: def }, ring.x, ring.z, null);
        if (!m) { retry(); return; }
        // a story fight for a new hero: about a minute, readable, not a wall
        const hpL = (M.mobHp ? M.mobHp(L) : 150 * Math.pow(1.09, L - 1));
        const dmL = (M.mobDmg ? M.mobDmg(L) : 19 * Math.pow(1.085, L - 1));
        m.maxHp = Math.round(hpL * 70); m.hp = m.maxHp; m.dmg = Math.round(dmL * 2.6);
        m._mqFung = true; m.isAdd = true;
        if (this.audio && this.audio.playSample) this.audio.playSample('fs_impact_low', 0.75, 0.45);
        m.stunTimer = Math.max(m.stunTimer || 0, 4);                            // he speaks before he strikes
        E.ring.boss = m; E.ring.said50 = false; E.ring.said25 = false;
        E.shot = { at: V(ring.x, gy+.7, ring.z), t:0, max:9, pitch:.22, zoom:2 };
        E.rise = {boss:m, ground:gy, time:0};
        this.mqRiseTick(0);
        caption('EPISODE I · BOSS', 'Mycelord Fungaron', 2.5, 'Tyrant of the Meadows');
        const u = UI(); if (u.clearSpeech) u.clearSpeech();
        say(this, FG, 'mq_fung_rise', 'Sssso… the ssssignal found you…', 3.4);
        say(this, LY, 'mq_lyra_fung', 'Mycelord Fungaron! The spores were never attacking. They were listening!', 4.4);
        this.mqRingBanner(true);
        // the fight starts when his line is done (Lyra's call plays over it)
        const A = this.audio, lyraLen = (A && A.voiceDuration && A.voiceDuration('mq_lyra_fung')) || 4.4;
        const t0 = performance.now();
        const go = () => {
          if (this._mq !== E || E.ring?.boss !== m || m.dead || E.finale) return;
          const el = performance.now() - t0;
          if (el < 3200 || (talkLeft() > lyraLen + 0.3 && el < 7000)) { setTimeout(go, 100); return; }
          m.stunTimer = 0; this.mqEndShot(); this.mqClearFx('glow');   // the glow is not one of his telegraphs
          if (this.storyObjective) this.storyObjective('DEFEAT MYCELORD FUNGARON', 'critical');
        };
        setTimeout(go, 100);
      }, 3400);
    },
    mqGlow(at, returning=false) {
      this.mqClearFx('glow');
      const E=this._mq;
      const lite=!!(isTouch() || this.gfxQuality==='low' || this._ultraLow);
      const cached=this._mqSignal?.threads;
      const cloud=cached && cached.userData.lite===lite ? cached : signalThreads(lite,returning);
      const u=cloud.material.uniforms;
      u.age.value=u.rise.value=0;
      u.returning.value=returning ? 1 : 0;
      u.target.value.set(0,0,0);
      cloud.userData.received=false;
      cloud.position.set(at.x,groundY(this,at.x,at.z),at.z);
      this.scene.add(cloud);
      E.glow=[cloud];
    },
    mqRiseTick(dt) {
      const E=this._mq, rise=E.rise;
      if (!rise) return;
      const m=rise.boss;
      rise.time+=dt;
      const k=(!E.shot || m.dead) ? 1 : Math.min(1,rise.time/1.22);
      const lift=1-Math.pow(1-k,3);
      // Move only the visual wrapper. Collision, timers and the rig stay put.
      if (m.glbNode) {
        if (rise.baseY==null) rise.baseY=m.glbNode.position.y;
        m.glbNode.position.y=rise.baseY-4.85*(1-lift)+.13*Math.sin(k*Math.PI*2);
      }
      if (E.shot) E.shot.at.y=rise.ground+.7+lift*2.7;
      if (E.glow?.length) E.glow[0].material.uniforms.rise.value=k;
      if (k>=1) {
        if (m.glbNode && rise.baseY!=null) m.glbNode.position.y=rise.baseY;
        E.rise=null;
        this.mqClearFx('glow');
      }
    },
    mqEndShot() {
      const E=this._mq;
      if (E) {
        const guide = E.shot?.guide;
        E.shot=null;
        if (!this.player?.dead) guide?.();
        if (E.rise) this.mqRiseTick(0);
        this.mqClearFx('glow');
      }
      bars(false);
    },
    mqFinale(m) {
      const st = this.mqState(); if (!st) return;
      this._mqRigs = null;
      window.CR_PROGRESS?.('fungWon');
      st.mq.s = 'done'; st.mq.doneAt = Date.now(); this.mqSave();
      UI().hideBanner?.();
      // Keep shader disposal out of the same frame as the killing blow,
      // loot roll, saves and the first spore burst.
      const release = this._mqWarm;
      if (release) setTimeout(() => { if (this._mqWarm === release) release(); }, 750);
      const E = this._mq || {};
      const p = this.player, at = m ? m.pos.clone() : p.pos.clone();
      this.clearOpBeacon && this.clearOpBeacon();
      if (E.rise) this.mqRiseTick(2);
      this.mqGlow(at,true);
      // Keep the hit, camera, loot and quest commit on the kill tick. Give the
      // HUD a paint before animating the letterbox and creating dialogue.
      E.finale = true;
      E.memory = !!(window.CR_CINE?.has('last_time') && this.mqRemember && !this.chronUnlocked?.('last_time'));
      const present = (ms, fn) => setTimeout(() => {
        if (this._mq === E && E.finale && this.player === p) fn();
      }, ms);
      E.shot = { at: V(at.x, groundY(this, at.x, at.z) + 3, at.z), t: 0, max: E.memory ? 17 : 5, pitch: 0.33, zoom: 3 };
      this.vfxLight?.(at,8,0x5affad,1.5,1.8,2);
      this.sporeBloom?.(at,4.5,this.bossTheme(m),true);
      if (this.shakeCamera) this.shakeCamera(.33,.45);
      const u = UI(); if (u.dropQueued) u.dropQueued();
      const name = String(p?.name || this.mmoState?.name || 'Hero').toUpperCase();
      present(45, () => {
        if (E.shot) bars(true);
        say(this, LY, 'mq_lyra_after', "It said 'for you'… like it already knew you. Who sent that signal?", 5);
      });
      if(E.memory)present(2350,()=>window.CR_CINE?.prime('last_time',p.classId,p.name));
      present(1400, () => {
        const hero = document.createElement('span');
        hero.textContent = name;
        caption('THE SPORES WHISPER', hero.innerHTML, 4, 'They knew your name');
      });
      let gain = 0;
      try {
        const it = this.generateItem({ ilvl: Math.max(5, (p.level || 1) + 2), rarity: 'epic', cls: p.classId, slot: 'weapon' });
        it.req = 1; this.pickupItem(it); gain = this.opAutoEquip ? this.opAutoEquip(it) : 0;
      } catch (e) { /* bag full */ }
      const current=()=>this._mq===E && E.finale && this.player===p;
      // Boss credit, gold and the drop never depend on successful playback.
      const complete=()=>{
        if(!current())return;
        if(E.memory)window.CR_CINE?.discard('last_time');
        E.memory=E.reversing=false;
        this.mqEndShot();
        // The HUD layers return over 105 ms. Separate the caption, reward
        // banner and portal notification from that composite and each other.
        present(65, () => caption('EPISODE I COMPLETE', 'The First Signal', 4.4, 'But it is still calling'));
        present(210, () => banner('EPISODE I COMPLETE', gain ? `Epic weapon equipped · Power +${gain} ▲` : 'Epic loot claimed!', 1, 'gold done pop'));
        present(360, () => window.CR_HAPPY?.());
        present(4800, () => this.mqRoadAhead());
        setTimeout(() => {
          if (this._mq !== E || !E.finale) return;
          E.finale = false;
          const v = UI(); if (v.hideBanner) v.hideBanner();
          this.mqEndShot();
          if (E.dusk) { E.dusk = false; if (this.setTimeOfDay) this.setTimeOfDay(null); }
          if (E.road) this.mqRoadGuide();
          this.flushEpisodeNotices();
          E.ring = null;
        }, 10200);
      };
      afterTalk(async()=>{
        if(!current())return;
        if(!E.memory)return complete();
        try{
          const wait=ms=>new Promise(r=>setTimeout(r,ms));
          if(this.cineSafe(true) && this.currentZone==='meadows'){
            E.reversing=true;
            say(this, LY, 'mw_memory', "Wait… I've seen this before.", 3.55);
            await wait(3700);
          }
          if(!current())return;
          this.mqEndShot();
          const film=await this.mqRemember(E);
          if(!current() || !film || film.failed || film.skipped)return;
          // Let the white flash recede and restore the voice bus first.
          await wait(550);
          if(!current()||p.dead)return;
          // The voice belongs to present-day Lyra. Never play this on replay.
          say(this, LY, 'mw_tears', "Why am I crying? …I don't remember any of that.", 5.5);
          await wait(5650);
        }catch(e){console.warn('[meadows] memory deferred',e);}
        finally{complete();}
      }, 5600, 11000);
    },

    mqClearFx(kind) {
      const E = this._mq; if (!E || !E[kind]) return;
      for (const o of E[kind]) {
        if (o === this._mqSignal?.threads) this._mqSignal.proxies.add(o);
        else disposeObj(o);
      }
      E[kind] = [];
      if (kind === 'roots') { this.grassU?.uTrailB?.value.set(0, 0, 0, 0); this._mqOnTrail = false; }
    },
    mqRoadGuide() {
      const E=this._mq, road=E?.road;
      if (!road) return;
      const {path,perStep,dust}=road, p=this.player.pos;
      let nearest=0, min=Infinity;
      for (let i=0;i<path.length;i++) {
        const dx=p.x-path[i].x, dz=p.z-path[i].z, d=dx*dx+dz*dz;
        if (d<min) { min=d; nearest=i; }
      }
      const start=Math.max(0,nearest-2), end=Math.min(path.length-1,nearest+14);
      dust.geometry.setDrawRange(start*perStep,(end-start)*perStep);
      dust.visible=min<75*75;
      road.target=path[Math.min(path.length-1,nearest+(min>35*35 ? 1 : 6))];
      const mq=this.mqState().mq, d=Math.hypot(p.x-road.post.x,p.z-road.post.z);
      if (E.finale || this.player.dead || this.cutsceneActive || this.isAnyModalOpen || this._lv) return;
      const nearGate = Math.hypot(p.x-road.gate.x,p.z-road.gate.z);
      const close = nearGate < 55 || d < 45;
      if (!mq.watch && (nearGate < 24 || d < 45)) {
        mq.watch='ambush'; mq.guardKills=0; this.mqSave();
        this.stopAutoRun?.();
        caption('EPISODE II · MEADOW WATCH', 'The fallen sentries', 2.8);
        say(this, LY, 'mw_guard', "The spores have taken the sentries! Keep them away from the gate!", 4);
      } else if (!mq.watch && !road.heard && d<165 && d>110 && !talkLeft()) {
        road.heard=true;
        say(this, LY, 'mw_trail', 'There it is again. Five heartbeats... and the last one matches yours.', 5);
      }
      // A saved second kill must not leave a zero-enemy encounter on reload.
      if (mq.watch==='ambush' && mq.guardKills>=2) {
        mq.watch='journal'; this.mqSave();
      }
      let label, title='EPISODE II · MEADOW WATCH';
      if (mq.watch === 'ambush' && close) {
        const live = this.monsters.filter(m => m._watchGuard && !m.dead && m.hp>0);
        // Only replace missing guards. A streamed-out or fled enemy isn't a kill.
        const killed=mq.guardKills || 0;
        for (let i=killed+live.length;i<2;i++) {
          const at=road.gate;
          const mob=this.mqMob('mq_watch_'+i+'_'+Date.now().toString(36),
            {type:'sporecap', name:'Sporebound Sentinel', level:Math.min(6, this.player.level || 1)},
            at.x+(i ? 3 : -3),at.z+3);
          if (mob) { mob._watchGuard=true; mob.isAdd=true; live.push(mob); }
        }
        road.target=live[0]?.pos || road.gate;
        dust.visible=false;
        title='DEFEND MEADOW WATCH';
        label=(d<32 ? 'Outside the gate · ' : '')+'Sporebound Sentinels · '+killed+' / 2';
      } else if (mq.watch === 'journal' && d<55) {
        // The command tent sits off the road. Point to its book, including
        // when the pavilion streams in after the player reaches the fort.
        const desk=this._watchDesk || road.post;
        if (road.desk!==desk) {
          road.desk=desk;
          road.book=V(desk.x,groundY(this,desk.x,desk.z)+.88,desk.z);
          this.setOpBeacon?.(road.book);
        }
        road.target=road.book;
        dust.visible=false;
        const distance=Math.hypot(p.x-desk.x,p.z-desk.z);
        title='MEADOW WATCH · THE FIFTH ENTRY';
        label='Approach the field ledger · '+Math.ceil(distance)+' m';
        if (distance<5.5) {
          // Give the gate line time to finish, without letting ambient speech
          // keep a player who has reached the book waiting indefinitely.
          if (!road.waitUntil) road.waitUntil=performance.now()+9000;
          if (!talkLeft() || performance.now() >= road.waitUntil) {
            this.mqWatchFinale(road);
            return;
          }
          label='Read the fifth entry';
        }
      } else {
        if (road.book) { this.clearOpBeacon?.(); road.book=road.desk=null; }
        const ride=this.player.level>=5 && !this.player._mount && !isTouch() && d>85 ? '  /  B to ride' : '';
        label=(mq.watch==='journal' ? 'Find the ledger inside the gate' :
          min>35*35 ? 'Rejoin the golden trail' : 'Follow the spores to the outpost')+' · '+Math.round(d)+' m'+ride;
        if (mq.watch==='ambush' && nearGate < 95) road.target=road.gate;
      }
      if (road.title!==title) { road.title=title; this.storyObjective?.(title); }
      if (road.label!==label) {
        road.label=label;
        const direction = document.getElementById('mw-direction');
        if (direction) direction.textContent=label;
        else this.updateStoryTrackerUI?.();
        banner(title,label,0,'gold');
      }
    },
    mqWatchPending() {
      const mq=this.mmoState?.opening?.mq, ww=this.mmoState?.ww;
      // Keep all active forest encounters and completed saves intact.
      return mq?.s==='done' && mq.watch!=='done' && (!ww || ww.s==='meet' || ww.s==='skip');
    },
    mqWatchFinale(road) {
      const E=this._mq, mq=this.mqState().mq;
      if (mq.watch!=='journal' || E.road!==road) return;
      window.CR_PROGRESS?.('watchWon');
      mq.watch='done';
      mq.watchDoneAt=Date.now();
      // The ledger is on the opposite side of the fort from the shrine. A
      // hero who leaves here should be able to resume here on the next visit.
      const wp=this.waypoints?.find(w=>w.id==='wp_meadows');
      const unlock=wp && !this.mmoState.waypoints.has(wp.id);
      if (unlock) this.mmoState.waypoints.add(wp.id);
      if (wp) this.rememberWaypoint?.(wp);
      disposeObj(road.dust); E.road=null;
      this.updateStoryTrackerUI?.();
      this.stopAutoRun?.();
      this.clearOpBeacon?.();
      this.gainXP?.(450,true);
      this.mqSave();
      const desk=this._watchDesk || road.post;
      const at=V(desk.x,groundY(this,desk.x,desk.z)+.82,desk.z);
      this.mqGlow(at,true);
      E.glow[0].position.y=at.y;
      bars(true);
      this.vfxLight?.(at,5.8,0xffba55,1.15,4.5);
      E.shot={at,t:0,max:6.8,pitch:.48,zoom:-4,watch:true};
      const hero=document.createElement('span');
      hero.textContent=this.player.name || 'Unknown';
      caption('MEADOW WATCH · FIELD LEDGER','V · '+hero.innerHTML,5.5,'Four names crossed out. The ink on yours is still wet.');
      this.storyObjective?.('THE FIFTH ENTRY');
      UI().hideBanner?.();
      say(this, LY, 'mw_ledger', "Four names crossed out. Yours is the fifth. That's my handwriting... I've never been here.", 6.3);
      afterTalk(() => {
        if (this._mq!==E || this.currentZone!=='meadows' || this.player.dead) return;
        if (unlock) this.onShrineUnlocked?.(wp);
        banner('EPISODE II COMPLETE',unlock ? 'Meadow Watch waypoint unlocked · +450 XP' : 'The Fifth Entry · +450 XP',1,'gold done pop');
        this.storyObjective?.('EXPLORE THE MEADOWS');
        window.CR_HAPPY?.();
        if (!this.mmoState.ww || this.mmoState.ww.s==='meet') {
          say(this, LY, 'mw_sylwen', 'Wait. A note in the margin. Find Sylwen in Whisperwood. Ask her what happened to the other four.', 7);
        }
        setTimeout(() => {
          if (this._mq!==E || this.currentZone!=='meadows') return;
          UI().hideBanner?.();
          this.storyObjective?.(this.mmoState.ww?.s==='skip' ? 'EXPLORE THE MEADOWS' : 'SYLWEN WAITS IN WHISPERWOOD');
          this.mqNextSoon(E);
        }, 9000);
      }, 4700, 12000);
    },
    // ---- the next chapter, at once -------------------------------------------------------------
    // Four of the six players who finished Meadow Watch on CrazyGames never saw the next chapter: it begins 800 m away, and
    // all they were told was 'when ready'. Lyra now opens a rift there as soon as her last line is over.
    mqNextPending() {
      const mq = this.mmoState?.opening?.mq, ww = this.mmoState?.ww;
      return mq?.s === 'done' && mq.watch === 'done' && (!ww || ww.s === 'meet') && (this.player?.level || 1) <= 16 && !!this.wwMaybeStart &&
        this.currentZone !== 'whisperwood' && !!this.waypoints?.some((w) => w.id === 'wp_whisperwood');
    },
    mqNextSoon(E) {
      const ask = () => {
        if (this._mq !== E || !this.mqNextPending() || this.player.dead) return;
        const busy = this.isAnyModalOpen || this.cutsceneActive || this._lv || talkLeft() > .3 || performance.now() - (this._lastCombatTime || -1e9) < 4000 ||
          document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-bye, #cr-unlock.on, #cr-away.on, #cr-ahoffer.on');
        if (busy || !this.mqNextOffer()) setTimeout(ask, 700);
      };
      ask();
    },
    mqNextOffer() {
      if (!this.mqNextPending() || document.getElementById('cr-wb-card')) return false;
      if (!document.getElementById('cr-next-css')) {
        const s = document.createElement('style'); s.id = 'cr-next-css';
        s.textContent = `.cr-pop-card.cr-next { width: min(90vw, 430px); padding: 0 0 18px; overflow: hidden; }
          .cr-next .pic { height: 118px; margin-top: 14px; background: radial-gradient(circle at 50% 50%, rgba(140,160,255,.2), transparent 62%), url(assets/icons/zone_whisperwood.webp) 50% 50% / 116px no-repeat; }
          .cr-next .nx { margin-top: 6px; text-align: center; font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #dcd6c8; text-shadow: 0 1px 4px #000; }
          .cr-next .cr-pop-hd { position: relative; font-size: 21px; letter-spacing: .08em; text-transform: none; margin-top: 3px; text-shadow: 0 2px 8px #000; }
          .cr-next p { margin: 11px 26px 12px; text-align: center; font: 500 14px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: #ece7da; }
          .cr-next .rw { margin: 0 0 15px; text-align: center; font: 500 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #a9dfc4; }
          @media (max-height: 560px) { .cr-pop-card.cr-next { top: 6%; } .cr-next .pic { height: 78px; background-size: auto, 76px; margin-top: 8px; } }`;
        document.head.appendChild(s);
      }
      const c = document.createElement('div'); c.id = 'cr-wb-card'; c.className = 'cr-pop-card cr-next';
      const first = !this.mmoState.opening.mq.rift;
      c.innerHTML = `<div class="pic"></div><div class="nx">Next chapter</div><div class="cr-pop-hd">Those Before You</div>
        <p>Four champions wore your crest into Whisperwood. None came back. Sylwen was the last to see them.</p>
        ${first ? '<div class="rw">For setting out now: 3 potions and double XP for a while</div>' : ''}
        <div class="cr-pop-acts"><button type="button" data-a="go" class="cr-pop-btn">Step through the rift</button><button type="button" data-a="stay" class="cr-pop-btn sec">Stay here</button></div>`;
      ['pointerdown', 'touchstart'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => { e.stopPropagation(); const a = e.target.closest('[data-a]'); if (!a) return; c.remove(); if (a.dataset.a === 'go') this.mqNextGo(); });
      document.body.appendChild(c);
      this.audio?.playUI?.('open');
      setTimeout(() => { if (c.isConnected) c.remove(); }, 40000);
      return true;
    },
    mqNextGo() {
      if (!this.mqNextPending() || this._lv || this.player.dead) return;
      const S = this.mmoState, mq = S.opening.mq, p = this.player;
      if (!mq.rift) {
        mq.rift = 1;
        p.potions = (p.potions || 0) + 3;
        const need = M.xpToNext ? M.xpToNext(p.level || 1) : 0;
        S.rested = Math.min(need * 1.5, (S.rested || 0) + need * .5);       // kill XP counts double until this is used up (mmo_paragon.js)
        window.CR_RETENTION?.('rift');
      }
      this.stopAutoRun?.();
      UI().hideBanner?.();
      this.saveMMOState?.();
      this._riftIn = performance.now() + 9000;
      this.warpToZone('wp_whisperwood');
      // step out at the outpost's gate, with Sylwen ahead, and not on top of her: her first words covered the chapter's title
      const syl = this.wwSites?.()?.syl, a = Math.PI * 1.25;
      if (syl) {
        p.pos.set(syl.x + Math.sin(a) * 17, 0, syl.z + Math.cos(a) * 17);
        p.yaw = a + Math.PI; this.cameraYaw = a; this.cameraPitch = .36;
        this.aiAllies?.forEach((h) => h.offset && h.pos.copy(p.pos).add(h.offset));
      }
      if (S.ww?.s === 'meet') setTimeout(() => { if (this.currentZone === 'whisperwood') this.wwMeetBanner?.(true); }, 2500);
    },
    mqRoadAhead(resume) {
      const E=this._mq;
      if (!E || E.road || !this.mqWatchPending() ||
          !['meadows','ashenvale_bastion'].includes(this.currentZone)) return;
      E.road=makeRoad(this);
      if (!E.road) return;
      this.audio?.preloadVoice?.(['mw_trail','mw_guard','mw_gate','mw_ledger','mw_sylwen']);
      this.clearOpBeacon?.();
      this.mqRoadGuide();
      if (resume || !E.road) return;
      bars(true);
      E.shot={ at:E.road.target.clone(),t:0,max:5.4,pitch:.27,zoom:6 };
      caption('EPISODE II · THE FIFTH ENTRY', 'Meadow Watch', 4.6, 'Follow the spores to the first outpost');
      say(this, LY, 'mw_road', "Look. The spores are moving against the wind. They're heading for Meadow Watch.", 5.2);
    },
    mqPuff(at, color, n, speed, life) {
      const E = this._mq = this._mq || {};
      (E.puffs = E.puffs || []).push(makePuff(this.scene, at, color, n, speed, life));
    },

    // ---- kills ---------------------------------------------------------------------------------
    onMobDied(mob) {
      const hold = mob?._mqFung && !mob.fromNetwork && this.mmoState?.opening?.mq?.s === 'fung';
      if (hold) this._mqKillingBoss = true;
      let r;
      try { r = orig.onMobDied?.apply(this, arguments); }
      finally { if (hold) this._mqKillingBoss = false; }
      const st = this.mqState();
      if (!st || !mob || mob.fromNetwork) return r;
      if (mob._watchGuard && !mob._mqCounted && st.mq.watch==='ambush') {
        mob._mqCounted=true;
        st.mq.guardKills=(st.mq.guardKills || 0)+1;
        if (st.mq.guardKills>=2) {
          st.mq.watch='journal';
          say(this, LY, 'mw_gate', "The trail ends here. Look inside the gate. That ledger is still glowing.", 5);
        }
        this.mqSave();
        if (this._mq?.road) this._mq.road.refresh=0;
      } else if (mob._mqEmber && st.mq.s === 'embers') {
        st.mq.k = (st.mq.k || 0) + 1; this.mqSave();
        const E = this._mq;
        if (E && E.fire) E.fire.forEach((f) => { if (Math.hypot(f.position.x - mob.pos.x, f.position.z - mob.pos.z) < 12) f.userData.out = true; });
        if (st.mq.k >= EMBERS) this.mqEmbersDone(); else this.mqEmberBanner(true);
      } else if (mob._mqImp && st.mq.s === 'mill' && this._mq && this._mq.mill) {
        if (mob._mqCounted) return r;
        mob._mqCounted = true; this._mq.mill.imps++;
        if (this._mq.mill.imps >= IMPS) this.mqMillDone(); else this.mqMillBanner(true);
      } else if (mob._mqFung && st.mq.s === 'fung') {
        this.episodeCredit('meadows','boss',mob.name);
        this.mqFinale(mob);
      } else if (mob._mqMoss) {
        this.episodeCredit('meadows','elite','Old Mossbelly');
      }
      return r;
    },

    // the zone card ('ENTERING ASHENVALE MEADOWS') is skipped during a story shot, and a story moment waits
    // until a card that is already up has gone (it came up right over the Signal at the windmill)
    showZoneBanner() {
      if (this._mq && this._mq.shot) return undefined;
      this._mqZoneT = performance.now();
      return orig.showZoneBanner ? orig.showZoneBanner.apply(this, arguments) : undefined;
    },
    // a hero who reloads mid-episode gets the episode banner, not the 'welcome back' card over a story moment
    welcomeBack() {
      const st = this.mqState();
      if (st && (st.mq.s !== 'done' || this.mqWatchPending())) return undefined;
      if (this.mqNextOffer()) return undefined;
      return orig.welcomeBack ? orig.welcomeBack.apply(this, arguments) : undefined;
    },
    // Progress persists while the transient trail is rebuilt on travel/reload.
    dlyEligible() {
      const st = this.mqState();
      if (this._lv || this._mq?.finale || this._mq?.shot) return false;
      if (this.dlyGift?.()) return orig.dlyEligible ? orig.dlyEligible.apply(this, arguments) : false;      // promised yesterday: not held back by the episode
      if (this.mqWatchPending()) return false;
      if (st && (st.mq.s !== 'done' || Date.now() - (st.mq.watchDoneAt || st.mq.doneAt || 0) < 60000)) return false;
      return orig.dlyEligible ? orig.dlyEligible.apply(this, arguments) : false;
    },
    mqQuiet() { return performance.now() - (this._mqZoneT || 0) > 3600; },
    getMobileObjectiveTarget() {
      const st = this.mqState(), s = st && st.mq.s, E = this._mq || {};
      // Between First Hunt and the ember wave there is no field target.
      // Falling through to the normal quest picker points back at Elric.
      if ((s === 'hunt' && st.stage === 4) || (E.finale && !E.road?.target)) return null;
      if (s === 'embers') {
        const at = this._opBeacon?.target;
        return at ? { x:at.x, z:at.z, label:'Ember Slimes', action:'combat' } : null;
      }
      if (s === 'moss') {
        const mob = E.moss?.m;
        if (mob && !mob.dead) return {x:mob.pos.x, z:mob.pos.z, label:'Old Mossbelly', action:'combat'};
        const at = st.mq.moss;
        return !mob && at ? {x:at[0], z:at[1], label:'Living roots', action:'explore'} : null;
      }
      if (s === 'done' && E.road?.target) {
        const at=E.road.target;
        const fight = st.mq.watch==='ambush' && this.monsters.some(m => m._watchGuard && m.pos===at);
        return {x:at.x,z:at.z,label:fight ? 'Sporebound Sentinel' : E.road.book ? 'Field ledger' : 'Meadow Watch',action:fight ? 'combat' : 'explore'};
      }
      if (st && (s === 'mill' || s === 'ring' || s === 'fung') && this.player) {
        const S = this.mqSites(), p = this.player;
        let t = s === 'mill' ? S.front : S.ringFront;
        const live = (this.monsters || []).filter((m) => !m.dead && (s === 'mill' ? m._mqImp : m._mqFung));
        if (live.length) { live.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z)); t = live[0].pos; }
        else if (s === 'mill' && E.mill && E.mill.at) return null;                // the shot is playing: stand still
        return { x: t.x, z: t.z, label: s === 'mill' ? (live.length ? 'Rift Imps' : 'The Old Windmill') : (live.length ? 'Mycelord Fungaron' : 'Episode I · The Fairy Ring'), action: 'combat' };
      }
      return orig.getMobileObjectiveTarget ? orig.getMobileObjectiveTarget.apply(this, arguments) : null;
    },

    // ---- per frame -------------------------------------------------------------------------------
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      const st = this.mqState(); if (!st || !this.player) return r;
      const E = this._mq = this._mq || {};
      const p = this.player, t = performance.now() / 1000;
      // resume after a reload: put the right moment back
      if (!E.init) {
        E.init = true;
        if ((st.mq.s === 'ring' || st.mq.s === 'fung') && st.stage >= 7 && !E.ring) this.mqRing(true);
      }
      // flickering embers, fading once put out
      (E.fire || []).forEach((f) => updateFire(f, dt, t, this.camera));
      (E.sparks || []).forEach((pts) => {
        const a = pts.geometry.attributes.position, B = pts.userData.base;
        for (let i = 0; i < B.length; i++) {
          const b = B[i], h = (t * b[4] + b[3]) % 3, out = b[5].userData.out;
          a.array[i * 3] = b[0] + Math.sin(t * 2 + b[3]) * 0.25 * h;
          a.array[i * 3 + 1] = out ? -50 : b[1] + 0.2 + h * 1.3;
          a.array[i * 3 + 2] = b[2];
        }
        a.needsUpdate = true;
        pts.material.opacity = 0.65 + 0.3 * Math.sin(t * 11);
      });
      if (E.fire && E.fire.length && E.fire.every((f) => f.userData.out && f.userData.k <= 0.01)) { this.mqClearFx('sparks'); E.fireGone = (E.fireGone || 0) + dt; if (E.fireGone > 40) { E.fireGone = 0; this.mqClearFx('fire'); } }
      E.rootT = (E.rootT || 0) + dt;
      if (E.roots?.length) E.roots[0].userData.age.value = E.rootT;
      this.mqLead(dt);
      // spore clouds
      if (E.clouds && E.clouds.length) {
        E.clouds = E.clouds.filter((c) => {
          c.t += dt; c.g.userData.drift.value += dt;
          if (c.t < 1.4) { c.disc.material.opacity = 0.12 + 0.18 * (c.t / 1.4); c.ring.material.opacity = 0.5 + 0.4 * Math.sin(t * 14); }
          else if (c.t < 4.4) {
            c.disc.material.opacity = 0.42 + 0.08 * Math.sin(t * 5); c.ring.material.opacity = 0.7;
            c.tick -= dt;
            if (c.tick <= 0 && !p.dead && Math.hypot(p.pos.x - c.g.position.x, p.pos.z - c.g.position.z) < c.r) {
              c.tick = 0.5;
              try { this.damagePlayer(Math.max(1, Math.round((p.maxHp || 100) * 0.05)), 'Spore Cloud', (E.moss && E.moss.m && E.moss.m.level) || 1); } catch (e) { /* no damage */ }
            }
          } else {
            c.disc.material.opacity *= 0.85; c.ring.material.opacity *= 0.85;
            if (c.t > 5.2) { this.scene.remove(c.g); c.disc.geometry.dispose(); c.ring.geometry.dispose(); c.disc.material.dispose(); c.ring.material.dispose(); return false; }
          }
          return true;
        });
      }
      if (E.tear) updateTear(E.tear, dt, t, this.camera);
      const onRoad = this.isInWorld && this.mqWatchPending() &&
        (this.currentZone==='meadows' || this.currentZone==='ashenvale_bastion');
      if (onRoad && !E.road && !E.finale && !this._lv) this.mqRoadAhead(true);
      if (E.road && !onRoad) {
        if (E.road.book) this.clearOpBeacon?.();
        disposeObj(E.road.dust); E.road=null;
        this.updateStoryTrackerUI?.();
        UI().hideBanner?.();
      } else if (E.road) {
        E.road.age.value+=dt;
        E.road.refresh-=dt;
        if (E.road.refresh<=0) { E.road.refresh=.4; this.mqRoadGuide(); }
      }
      if (E.puffs && E.puffs.length) {
        E.puffs = E.puffs.filter((pf) => {
          const D = pf.userData; D.t += dt;
          const a = pf.geometry.attributes.position;
          for (let i = 0; i < D.vel.length; i++) {
            const v = D.vel[i]; v[0] *= 1 - dt * 1.8; v[2] *= 1 - dt * 1.8; v[1] = v[1] * (1 - dt * 1.5) + dt * 0.6;
            a.array[i * 3] += v[0] * dt; a.array[i * 3 + 1] += v[1] * dt; a.array[i * 3 + 2] += v[2] * dt;
          }
          a.needsUpdate = true;
          pf.material.opacity = Math.max(0, 1 - D.t / D.life);
          pf.material.size = 0.5 * (1 - 0.5 * D.t / D.life);
          if (D.t >= D.life) { disposeObj(pf); return false; }
          return true;
        });
      }
      // a wide shot lowers and pulls back the camera; it eases back to the player's own view after
      const wide = E.shot && E.shot.pitch != null;
      if (wide && !E.cam0) E.cam0 = { pitch: this.cameraPitch == null ? 0.6454 : this.cameraPitch, zoom: this.cameraZoom };
      if (E.cam0) {
        const k = 1 - Math.exp(-dt * (wide ? 2.1 : 2.7));
        const t = wide ? Math.min(1, E.shot.t / Math.max(1, E.shot.max || 12)) : 0;
        const glide = t * t * (3 - 2 * t);
        const tp = wide ? E.shot.pitch + .045 * (1 - glide) : E.cam0.pitch;
        const tz = wide ? Math.min(30, E.cam0.zoom + E.shot.zoom - glide*1.8) : E.cam0.zoom;
        this.cameraPitch += (tp - this.cameraPitch) * k; this.cameraZoom += (tz - this.cameraZoom) * k;
        if (!wide && Math.abs(this.cameraPitch - E.cam0.pitch) < 0.01 && Math.abs(this.cameraZoom - E.cam0.zoom) < 0.1) { this.cameraPitch = E.cam0.pitch; this.cameraZoom = E.cam0.zoom; E.cam0 = null; }
      }
      if (E.shot?.entry) this.mqEntryTick(E,p,dt);
      else if (E.shot) {
        E.shot.t += dt;
        if (this.opCamFace) {
          const target = E.cameraTarget || (E.cameraTarget = {});
          target.pos = E.shot.at;
          this.opCamFace(target, dt);
        }
        this._camLookTarget = (this._camLookTarget || V(0, 0, 0)).copy(E.shot.at);
        this._camLookBlend = .5 + ((this._camLookBlend || 0) - .5) * Math.exp(-dt * 7); E.look = true;
        if (E.shot.t > (E.shot.max || 12) || p.dead) this.mqEndShot();
      } else if (E.look) {
        this._camLookBlend = (this._camLookBlend || 0) * Math.exp(-dt * 8);
        if (this._camLookBlend < 0.005) { this._camLookBlend = 0; this._camLookTarget = null; E.look = false; }
      }
      if (E.rise) this.mqRiseTick(dt);
      if (E.glow?.length) {
        const cloud=E.glow[0], U=cloud.material.uniforms;
        // Hang the spores just short of the hero, then unwind their spiral.
        // Reuse the existing point cloud and shader during the hand-off.
        const age=U.age.value=E.reversing ? Math.max(.08,U.age.value-dt*.96) :
          E.memory ? Math.min(3.22,U.age.value+dt) : U.age.value+dt;
        if(E.reversing && E.shot)E.shot.zoom=3+4*(1-age/3.22);
        if (U.returning.value) {
          const heroY=groundY(this,p.pos.x,p.pos.z)+1.15+(p.pos.y||0);
          U.target.value.set(p.pos.x,heroY,p.pos.z).sub(cloud.position);
          const follow=THREE.MathUtils.smoothstep(age,1.45,3.98);
          if (E.shot) {
            E.shot.at.copy(cloud.position).addScaledVector(U.target.value,follow*.86);
            E.shot.at.y+=(1-follow)*3;
          }
          if (age>=3.52 && !cloud.userData.received) {
            cloud.userData.received=true;
            this.vfxLight?.(p.pos,5,0xffc361,1.1,.9,1.2);
            this.vfxFlash?.(V(p.pos.x,1.15,p.pos.z),1.55,0xffc567,0xfff6d3,.48);
          }
          if (age>=4.5) this.mqClearFx('glow');
        }
      }
      E.bt = (E.bt || 0) + dt;
      const tick = E.bt > 0.5; if (tick) E.bt = 0;
      const s = st.mq.s;
      if (s === 'embers') {
        if (tick) {
          this.mqEmberBanner(false);
          const live = (this.monsters || []).filter((m) => m._mqEmber && !m.dead);
          let best = null, bd = Infinity;
          live.forEach((m) => { const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z); if (d < bd) { bd = d; best = m; } });
          if (best && this.setOpBeacon) this.setOpBeacon(best.pos.clone());
          // lost them (streamed out, or wandered off): a few more on the trail
          if (!live.length && (st.mq.k || 0) < EMBERS && (E.respawnT = (E.respawnT || 0) + 0.5) > 3) { E.respawnT = 0; this.mqSpawnEmbers(EMBERS - (st.mq.k || 0)); }
        }
      } else if (s === 'mill' && E.mill) {
        const mill = this.mqSites().mill;
        const fr = this.mqSites().front;
        if (!E.mill.at && this.mqQuiet() && (Math.hypot(p.pos.x - fr.x, p.pos.z - fr.z) < 9 || Math.hypot(p.pos.x - mill.x, p.pos.z - mill.z) < 15)) this.mqMillArrive();
        if (tick) {
          this.mqMillBanner(false);
          if (E.mill && E.mill.at) {
            const live = (this.monsters || []).filter((m) => m._mqImp && !m.dead);
            // Streamed-out enemies never grant kill credit. Reopen the tear for the missing count.
            if (!live.length && E.mill.out && E.mill.imps < IMPS) {
              E.mill.at = E.mill.out = false;
              if (E.tear) { disposeObj(E.tear); E.tear = null; }
              this.setOpBeacon && this.setOpBeacon(fr);
            }
            if (live[0] && this.setOpBeacon) this.setOpBeacon(live[0].pos.clone());
          }
        }
      } else if (s === 'moss' && E.moss && E.moss.m) {
        const m = E.moss.m;
        if (!m.dead) {
          const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
          if (!E.moss.met && d < 17) this.mqMossMeet();
          if (E.moss.met && d < 26) { E.moss.cd -= dt; if (E.moss.cd <= 0) { E.moss.cd = 8; this.mqCloud(p.pos.clone()); } }
        }
      } else if ((s === 'ring' || s === 'fung') && E.ring) {
        this._fieldGuideT = 2;
        if (!E.ring.at && tick && this.setOpBeacon) { const rf = this.mqSites().ringFront; const b = this._opBeacon && this._opBeacon.target; if (!b || Math.hypot(b.x - rf.x, b.z - rf.z) > 1) this.setOpBeacon(rf); }
        const ring = this.mqSites().ring;
        if (!E.ring.at && this.mqQuiet() && Math.hypot(p.pos.x - ring.x, p.pos.z - ring.z) < 20) this.mqRingArrive();
        const m = E.ring.boss;
        if (m && !m.dead) {
          const f = m.hp / m.maxHp;
          if (!E.ring.said50 && f < 0.5) { E.ring.said50 = true; say(this, LY, 'mq_lyra_glow', 'Watch the ground. When it glows, move!', 3, 2500); }
          if (!E.ring.said25 && f < 0.25) { E.ring.said25 = true; say(this, FG, 'mq_fung_wait', 'We have been waiting… for you…', 3.4, 4000); }
        }
        // the story boss is gone without a kill (despawned, or the hero wandered far): it waits at the ring again
        if (m && !m.dead && !this.monsters.includes(m)) { E.ring.boss = null; E.ring.at = false; st.mq.s = 'ring'; this.mqSave(); }
        if (m && !m.dead && Math.hypot(p.pos.x - ring.x, p.pos.z - ring.z) > 140) {
          const i = this.monsters.indexOf(m); if (i >= 0 && this.removeMob) this.removeMob(m, i);
          E.ring.boss = null; E.ring.at = false; st.mq.s = 'ring'; this.mqSave();
          if (E.dusk) { E.dusk = false; if (this.setTimeOfDay) this.setTimeOfDay(null); }
          this.mqClearFx('glow'); this.mqEndShot();
          this.mqRing(true);
        }
        if (tick) { this.mqRingBanner(false); if (m && !m.dead && !E.shot && this.setOpBeacon) this.setOpBeacon(m.pos); }
      }
      return r;
    }
  });
})();
