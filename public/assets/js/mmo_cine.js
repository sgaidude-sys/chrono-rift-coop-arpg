// Shared, detachable Three.js film player. No scene assets load at registration.
(function(){
  'use strict';
  if (typeof THREE === 'undefined') return;
  const Q = location.search;
  if (/[?&]cine=0\b/.test(Q)) return;

  const CLASSES = ['vanguard', 'ranger', 'arcanist', 'berserker'];
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (x) => x * x * (3 - 2 * x);
  const lerp = (a, b, k) => a + (b - a) * k;
  const phone = Math.min(innerWidth, innerHeight) < 535 || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const CSS = `
  #cr-cine { position: fixed; inset: 0; z-index: 2147483000; background: #000; overflow: hidden; cursor: none; user-select: none; }
  #cr-cine canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  #cr-cine .lb { position: absolute; left: 0; right: 0; height: 11.5vh; background: #000; z-index: 3; transition: height 1.6s ease; }
  #cr-cine .lb.t { top: 0; } #cr-cine .lb.b { bottom: 0; }
  #cr-cine .vig { position: absolute; inset: 0; z-index: 2; pointer-events: none;
    background: radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(0,0,0,.55) 100%); }
  #cr-cine .sub { position: absolute; left: 50%; bottom: 3.35vh; transform: translateX(-50%); z-index: 4; width: min(80vw, 900px);
    text-align: center; font: 500 clamp(16px, 1.58vw, 26px)/1.35 'Plus Jakarta Sans', 'Inter', sans-serif; color: #f3ecdf;
    text-shadow: 0 2px 10px rgba(0,0,0,.95), 0 0 2px rgba(0,0,0,.9); opacity: 0; transition: opacity .6s ease; letter-spacing: .01em; }
  #cr-cine .sub.on { opacity: 1; }
  #cr-cine .sub { text-wrap:balance; }
  #cr-cine .card { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-50%); z-index: 5; text-align: center; opacity: 0; transition: opacity 1.4s ease; pointer-events: none; }
  #cr-cine .card.on { opacity: 1; }
  #cr-cine .card .a { font: 700 clamp(15px, 1.6vw, 21px) 'Cinzel', serif; letter-spacing: .55em; color: #e9d6a6; text-indent: .55em; }
  #cr-cine .card .b { margin-top: 14px; font: italic 500 clamp(15px, 1.5vw, 20px) 'Cormorant Garamond', Georgia, serif; color: rgba(243,236,223,.72); letter-spacing: .08em; }
  #cr-cine .card.dark .a { color: #5b5242; } #cr-cine .card.dark .b { color: rgba(70,62,50,.85); }
  #cr-cine .fade { position: absolute; inset: 0; z-index: 4; pointer-events: none; background: #000; opacity: 1; }
  #cr-cine .skip { position: absolute; right: 22px; top: 3vh; z-index: 6; padding: 8px 14px; border: 1px solid rgba(233,214,166,.28);
    border-radius: 3px; background: rgba(0,0,0,.35); color: rgba(233,214,166,.75); font: 600 11px 'Plus Jakarta Sans', sans-serif; letter-spacing: .22em;
    cursor: pointer; opacity: 0; transition: opacity .5s ease; }
  #cr-cine.ui .skip { opacity: 1; } #cr-cine.ui { cursor: default; }
  #cr-cine .skip:hover { color: #fff3cf; border-color: rgba(233,214,166,.6); }
  #cr-cine .start { position: absolute; inset: 0; z-index: 7; display: grid; place-items: center; background: #000; cursor: pointer; }
  #cr-cine .start span { font: 600 13px 'Plus Jakarta Sans', sans-serif; letter-spacing: .4em; color: #e9d6a6; padding: 14px 22px; border: 1px solid rgba(233,214,166,.35); }
  @media (max-width: 760px) { #cr-cine .lb { height: 8vh; } #cr-cine .sub { bottom: 1.7vh; width: 90vw; font-size:clamp(12px, 2.9vw, 16px); } #cr-cine .skip { bottom:auto; top:8px;right:8px; } }
  `;

  function buildOverlay() {
    if (!document.getElementById('cr-memory-player-css')) {
      const s = document.createElement('style'); s.id = 'cr-memory-player-css'; s.textContent = CSS; document.head.appendChild(s);
    }
    const root = document.createElement('div'); root.id = 'cr-cine';
    root.innerHTML = '<div class="lb t"></div><div class="lb b"></div><div class="vig"></div><div class="sub"></div>' +
      '<div class="card"><div class="a"></div><div class="b"></div></div><div class="fade"></div><div class="skip">SKIP ›</div>';
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    return { root, sub: $('.sub'), card: $('.card'), cardA: $('.card .a'), cardB: $('.card .b'), fade: $('.fade'), skip: $('.skip') };
  }

  // ---------------------------------------------------------------------------------------------
  // Procedural textures
  // ---------------------------------------------------------------------------------------------
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    // Upload once from a CPU canvas. Compiling a new GPU raster path
    // for the engraved dial can otherwise stall the live Meadows draw.
    draw(c.getContext('2d',{willReadFrequently:true}), w, h);
    const t = new THREE.CanvasTexture(c);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    t.anisotropy = 4;
    return t;
  }
  const rnd = (() => { let s = 1337; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

  function floorTex() {
    return canvasTex(1024, 1024, (g, w, h) => {
      const n = 8, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = 34 + rnd() * 16;
        g.fillStyle = `rgb(${v | 0},${(v + 2) | 0},${(v + 7) | 0})`; g.fillRect(i * s, j * s, s, s);
        for (let k = 0; k < 60; k++) {                      // mottling
          const a = rnd() * 0.06; g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '120,120,135'},${a})`;
          const r = 8 + rnd() * 40; g.beginPath(); g.arc(i * s + rnd() * s, j * s + rnd() * s, r, 0, 7); g.fill();
        }
      }
      g.strokeStyle = 'rgba(8,8,12,.9)'; g.lineWidth = 3;           // joints
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
      g.strokeStyle = 'rgba(5,5,8,.85)'; g.lineWidth = 1.4;           // cracks
      for (let k = 0; k < 26; k++) {
        let x = rnd() * w, y = rnd() * h, a = rnd() * 7; g.beginPath(); g.moveTo(x, y);
        for (let m = 0; m < 14; m++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); }
        g.stroke();
      }
      g.strokeStyle = 'rgba(176,140,70,.22)'; g.lineWidth = 2;        // faint gold inlay
      for (let i = 0; i < n; i += 2) { g.strokeRect(i * s + 10, i * s + 10, s - 20, s - 20); }
    }, 7);
  }
  const softDot = () => canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const ashFlake = () => canvasTex(32, 32, (g) => {
    g.fillStyle = 'rgba(255,255,255,0)'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(8, 12); g.lineTo(22, 6); g.lineTo(26, 18); g.lineTo(12, 26); g.closePath(); g.fill();
  });

  // ---------------------------------------------------------------------------------------------
  // Sky with the torn Rift (dark void, thin burning rim; it runs backward during the rewind)
  // ---------------------------------------------------------------------------------------------
  // The game's own sky and Rift (mmo_sky.js), read as text so the pilot stays separate from the game.
  // If it cannot be read, the film falls back to its own sky below.
  let GAME_SKY = null;
  async function loadGameSky() {
    // The CrazyGames bundle has no separate mmo_sky.js to fetch.
    if (window.CR_CINE_SKY) return window.CR_CINE_SKY;
    if (GAME_SKY !== null) return GAME_SKY;
    try {
      const src = await (await fetch('assets/js/mmo_sky.js')).text();
      const grab = (name) => { const m = src.match(new RegExp('const ' + name + ' = `([\\s\\S]*?)`;')); return m && m[1]; };
      const vert = grab('SKY_VERT'), frag = grab('SKY_FRAG');
      GAME_SKY = vert && frag && frag.includes('uRiftDir') && frag.includes('gl_FragColor = vec4(sky, 1.0);') ? { vert, frag } : false;
    } catch (e) { GAME_SKY = false; }
    return GAME_SKY;
  }
  const RIFT_BASE = 1.75;
  function makeGameSky(gs) {
    const U = {
      uTime: { value: 0 }, uHorizonColor: { value: new THREE.Color(0x221f40) }, uZenithColor: { value: new THREE.Color(0x05060f) },
      uNebulaColor: { value: new THREE.Color(0xd8c8ff) }, uFogColor: { value: new THREE.Color(0x1d2238) },
      uSunDir: { value: V3(.48, -.42, .74).normalize() }, uMoonDir: { value: V3(-.35, .5, .79).normalize() },
      uNight: { value: 1 }, uDay: { value: 0 },
      uRiftDir: { value: V3(0, .4, -1).normalize() }, uRiftScale: { value: RIFT_BASE }, uRiftBolt: { value: 0 }, uRiftSeed: { value: 1 },
      uRiftMode: { value: 0 }, uRiftFront: { value: 0 },
      uRew: { value: 0 }, uOpen: { value: 1 }, uFade: { value: 1 }
    };
    const frag = (phone ? '#define SKY_LOW 1\n' : '#define SKY_REAL 1\n') + 'uniform float uFade;\n' +
      gs.frag.replace('gl_FragColor = vec4(sky, 1.0);', 'gl_FragColor = vec4(sky * uFade * .72, 1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>');
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: gs.vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), m);
    mesh.renderOrder = -1000; mesh.frustumCulled = false;
    return { mesh, U, game: true };
  }
  function makeSky() {
    const U = { uTime: { value: 0 }, uRew: { value: 0 }, uOpen: { value: 1 }, uFade: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        varying vec3 vD; uniform float uTime, uRew, uOpen, uFade;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
        void main(){
          vec3 d = normalize(vD);
          float y = d.y;
          vec3 col = mix(vec3(.010,.012,.025), vec3(.035,.035,.075), smoothstep(-.1,.6,y));
          col += vec3(.06,.035,.08) * exp(-abs(y-.05)*7.);                      // low violet haze at the horizon
          // stars
          vec2 sp = vec2(atan(d.z,d.x)*190., y*190.);
          vec2 cell = floor(sp), fr = fract(sp) - .5;
          float st = step(.992, h(cell)) * smoothstep(.45, .0, length(fr)*2.2) * smoothstep(.0,.25,y);
          col += vec3(.65,.7,.85) * st * (.35 + .5*n(cell*.7 + uTime*.4));
          // the Rift: a jagged tear centred up and behind the throne
          vec3 R = normalize(vec3(0., .52, -1.));
          vec3 T = normalize(cross(R, vec3(0.,1.,0.)));
          vec3 B = cross(T, R);
          float fwd = dot(d, R);
          vec2 uv = vec2(dot(d,T), dot(d,B)) / max(fwd, .05);
          float tt = uTime*.05 - uRew*2.4;
          float along = uv.y*1.25;
          float bend = (fbm(vec2(along*2.2, tt)) - .5)*.55 + (n(vec2(along*9., tt*3.)) - .5)*.08;
          float width = (.075 + .07*fbm(vec2(along*3., 7.+tt))) * smoothstep(1.05,.15,abs(along)) * uOpen;
          float dist = abs(uv.x - bend);
          // a wound of light: warm turbulent light pours through a ragged tear; its edges are dark, torn, and bleed violet
          float edgeN = (fbm(vec2(along*13., uv.x*18. + tt*2.)) - .5) * .07;
          float e = dist - width - edgeN;
          float inside = smoothstep(.02, -.03, e);
          float core = exp(-pow(dist/(width*.42 + .004), 2.));
          float turb = fbm(vec2(uv.x*16., along*5. - tt*3.));
          float flick = 1. + uRew*(.45*sin(uTime*37.)+.25*sin(uTime*23.));
          vec3 light = mix(vec3(.62,.38,.30), vec3(1.,.9,.74), core) * (.3 + .85*turb) * (.45 + .8*core);
          float lip = exp(-pow(e/.02, 2.));                                   // a dark torn lip around the opening
          float bleed = exp(-max(e,0.)*5.5) * smoothstep(1.4,.2,abs(along));
          float mask = smoothstep(1.08,.35,abs(along)) * step(0., fwd);
          col = mix(col, col*.35, lip*.8*mask);
          col += vec3(.30,.14,.46)*bleed*.42*mask + vec3(.7,.4,.22)*bleed*bleed*.12*mask;
          col = mix(col, light*flick*.95, inside*mask);
          gl_FragColor = vec4(col*uFade, 1.);
        }`
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), m);
    mesh.renderOrder = -10;
    return { mesh, U };
  }

  // ---------------------------------------------------------------------------------------------
  // The hall: cracked floor, broken pillars, a ruined throne, debris
  async function hallMaps(){
    const load=(name,repeat)=>new Promise(resolve=>{
      new THREE.TextureLoader().load('assets/textures/real/'+name+'.jpg',tex=>{
        tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(...repeat);
        tex.anisotropy=4;
        if(name.endsWith('_diff'))tex.encoding=THREE.sRGBEncoding;
        resolve(tex);
      },undefined,()=>resolve(null));
    });
    const [slate,normal,wall]=await Promise.all([load('slate_diff',[12,17]),
      phone?null:load('slate_nor',[12,17]),load('wall_dark_diff',[2,3])]);
    return {slate:slate||floorTex(),normal,wall};
  }

  // ---------------------------------------------------------------------------------------------
  // Particles: falling ash, rising embers, the dissolving champion's light
  // ---------------------------------------------------------------------------------------------
  function makeAsh(scene, disp, count) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), v = new Float32Array(count), sz = new Float32Array(count);
    for (let i = 0; i < count; i++) { p[i * 3] = (rnd() - .5) * 46; p[i * 3 + 1] = rnd() * 22; p[i * 3 + 2] = (rnd() - .5) * 46 - 6; v[i] = .5 + rnd(); sz[i] = .5 + rnd(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: innerHeight * .5 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float sz; uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(sz*.045*uPx/(-mv.z), 1., 14.); vA = clamp((-mv.z-.6)/3.,0.,1.)*clamp(1.-(-mv.z)/38.,0.,1.); }',
      fragmentShader: 'varying float vA; void main(){ vec2 c = gl_PointCoord-.5; float d = length(c*vec2(1.,1.6)); float a = smoothstep(.5,.15,d)*vA*.65; if(a<.01) discard; gl_FragColor = vec4(vec3(.62,.58,.55), a); }'
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); disp.push(g, m);
    return { pts, p, v, count };
  }
  function stepAsh(A, dt, t, speed) {
    const p = A.p;
    for (let i = 0; i < A.count; i++) {
      const k = i * 3;
      p[k + 1] -= A.v[i] * .42 * speed * dt;
      p[k] += Math.sin(t * .4 + i) * .12 * dt;
      p[k + 2] += Math.cos(t * .3 + i * 1.7) * .08 * dt;
      if (p[k + 1] < 0) p[k + 1] += 22; else if (p[k + 1] > 22) p[k + 1] -= 22;
    }
    A.pts.geometry.attributes.position.needsUpdate = true;
  }
  function makeMotes(scene, disp, count, color) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const tex = softDot();
    const m = new THREE.PointsMaterial({ map: tex, size: .045, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); disp.push(g, m, tex);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd(); }
    return { pts, p, seed, count, m };
  }

  // ---------------------------------------------------------------------------------------------
  // Characters (own loader: the files come from the browser cache the game already warmed)
  // ---------------------------------------------------------------------------------------------
  function loadGLB(url) {
    return new Promise((res, rej) => new THREE.GLTFLoader().load(url, res, undefined, rej));
  }
  function bindClips(model, clips, every) {
    const names = new Set(); model.traverse((o) => names.add(o.name));
    const mixer = new THREE.AnimationMixer(model), acts = {};
    const used=new Set(['Idle_Loop','Walk_Loop','Sprint_Loop','Jog_Fwd_Loop','Death01','Idle','Death']);
    clips.forEach((c) => {
      if(!every&&!used.has(c.name))return;
      const tracks = c.tracks.filter((tr) => {
        const pn = THREE.PropertyBinding.parseTrackName(tr.name);
        if (!names.has(pn.nodeName)) return false;
        // keep only the hips' translation (other bones translating across rigs stretches limbs)
        return pn.propertyName !== 'position' || /hips|pelvis/i.test(pn.nodeName);
      });
      if (tracks.length) acts[c.name] = mixer.clipAction(new THREE.AnimationClip(c.name, c.duration, tracks));
    });
    return { mixer, acts };
  }
  function fitHeight(obj, h) {
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj), s = h / Math.max(.01, b.max.y - b.min.y);
    obj.scale.multiplyScalar(s); obj.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(obj); obj.position.y -= b2.min.y;
  }
  // Generated from the skinned boots and hands by tools/cine_pilot/bake_contacts.py.
  // Dimensions in metres, the two local calf corrections in degrees.
  const fitted={
    "vanguard":{"sole":0.0449,"span":0.0979},
    "ranger":{"sole":0.0462,"span":0.0932},
    "arcanist":{"sole":0.0482,"span":0.0905},
    "berserker":{"sole":0.0496,"span":0.1004},
    "lyra":{"sole":0.0422,"span":0.083,"kneel":[0.0665,6,-10]},
    "malakor":{"sole":0.043,"span":0.115,"kneel":[0.0722,6,-8]},
    "pool":{"sole":0.0422,"span":0.083,"kneel":[0.0567,5,-10]}
  };
  function fitActor(A,key){
    const f=A.fit=fitted[key];
    A.restY=A.baseY;
    A.baseY+=f.sole;
    A.model.position.y=A.baseY;
    // Curl from a consistent closed grip even when a fall clip already
    // uncurled the hand. Keep the authored motion intact outside of IK.
    A.grip={};
    const idle=A.acts.Idle_Loop;
    if(!idle)return;
    idle.reset().play();A.mixer.update(0);
    for(const [k,b] of Object.entries(A.bones)){
      if(/^(index|middle|pinky|thumb|ring)_0/.test(k))A.grip[k]=b.quaternion.clone();
    }
    idle.stop();
  }

  // Flexible costume hems and hair spread on the contact plane when
  // a character lies down. Only filmed skins receive this vertex pass.
  // Resolve after skinning so the correction also follows tilted roots.
  function settleFabric(A,floor){
    const seen=new Set();
    A.model.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;
        seen.add(m);
        const shade=m.onBeforeCompile, key=m.customProgramCacheKey();
        m.customProgramCacheKey=()=>key+'-contact-v1';
        m.onBeforeCompile=function(shader,renderer){
          shade.call(this,shader,renderer);
          shader.uniforms.filmGround=floor;
          shader.vertexShader='uniform float filmGround;\n'+shader.vertexShader.replace('#include <project_vertex>',`
            vec3 up=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
            float supportY=filmGround;
            // A hand can extend beyond the Moonwell lip into the water.
            if(filmGround>.1){
              vec3 world=(modelMatrix*vec4(transformed,1.)).xyz;
              float r=length((world.xz+vec2(0.,1.52))/vec2(2.58,2.));
              supportY=mix(supportY,-.24,smoothstep(.988,1.012,r));
            }
            float d=dot(up,transformed)+modelMatrix[3].y-supportY;
            if(d<.021){
              float h=max(0.,d+.014);
              float above=.0035+h*h/0.070;
              transformed+=up*((above-d)/max(.000001,dot(up,up)));
            }
            #include <project_vertex>`);
        };
      }
    });
  }
  function makeActor(gltf, clips, height, every) {
    const root = new THREE.Group(), model = gltf.scene;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m && m.map) m.map.encoding = THREE.sRGBEncoding; if (m && m.emissiveMap) m.emissiveMap.encoding = THREE.sRGBEncoding; });
      }
    });
    root.add(model); fitHeight(model, height);
    const { mixer, acts } = bindClips(model, clips, every);
    let head = null; model.traverse((o) => { if (!head && /^head$|head$/i.test(o.name) && (o.isBone || o.type === 'Bone')) head = o; });
    const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const A = { root, model, mixer, acts, head, bones, baseY: model.position.y, cur: null, frozen: false };
    A.play = (name, opt = {}) => {
      const a = acts[name]; if (!a) return;
      if (A.cur === a && !opt.restart) return;
      a.reset(); a.enabled = true; a.setEffectiveWeight(1);
      a.setLoop(opt.once ? THREE.LoopOnce : THREE.LoopRepeat, opt.once ? 1 : Infinity);
      a.clampWhenFinished = !!opt.once; a.timeScale = opt.speed || 1;
      if (opt.at != null) a.time = opt.at * a.getClip().duration;
      if (A.cur && opt.fade !== 0) a.crossFadeFrom(A.cur, opt.fade || .35, false); else if (A.cur) A.cur.stop();
      a.play(); A.cur = a; A.frozen = !!opt.freeze; if (opt.freeze) a.timeScale = 0;
    };
    A.headPos = (out) => {
      out = out || new THREE.Vector3();
      if (A.head) A.head.getWorldPosition(out); else out.copy(root.position).add(V3(0, height * .9, 0));
      return out;
    };
    return A;
  }

  // ---------------------------------------------------------------------------------------------
  // Camera shots. Each shot runs from..to; inside a shot the camera eases between two framings.
  // Positions/targets can be functions (they follow the actors).
  // ---------------------------------------------------------------------------------------------
  // a point relative to an actor: f forward, r to its right, u above its head (or above the ground if g)
  function rel(A, f, r, u, g) {
    const y = A.root.rotation.y, base = g ? A.root.position.clone() : A.headPos(new THREE.Vector3());
    return base.add(V3(Math.sin(y) * f - Math.cos(y) * r, u, Math.cos(y) * f + Math.sin(y) * r));
  }
  function makeImpulse(ctx, secs, decay) {
    const len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      // The envelope changes slowly. Interpolate between 1 ms samples.
      for(let i=0;i<len;i+=48){
        const stop=Math.min(len,i+48),a=(1-i/len)**decay;
        const step=((1-stop/len)**decay-a)/(stop-i);
        for(let k=i;k<stop;k++)d[k]=(Math.random()*2-1)*(a+step*(k-i));
      }
    }
    return buf;
  }
  const effects=new Map();
  function bellBuffer(ctx, reverse){
    if(!effects.has('bell')){
      const forward=synthBell(ctx,false);
      const back=ctx.createBuffer(1,forward.length,ctx.sampleRate);
      back.getChannelData(0).set(forward.getChannelData(0));
      back.getChannelData(0).reverse();
      effects.set('bell',forward);effects.set('reverse',back);
    }
    return effects.get(reverse?'reverse':'bell');
  }
  // A piece at a time between frames: the whole bell takes 60 ms, one partial about 10.
  async function castBell(ctx){
    if(effects.has('bell'))return;
    const it=bellParts(ctx);let r;while(!(r=it.next()).done)await idle();
    if(effects.has('bell'))return;
    const back=ctx.createBuffer(1,r.value.length,ctx.sampleRate);back.getChannelData(0).set(r.value.getChannelData(0));back.getChannelData(0).reverse();
    effects.set('bell',r.value);effects.set('reverse',back);
  }
  async function castClink(ctx){ if(effects.has('clink'))return;const it=clinkParts(ctx);let r;while(!(r=it.next()).done)await idle();effects.set('clink',r.value); }
  function synthBell(ctx) { const it=bellParts(ctx);let r;while(!(r=it.next()).done);return r.value; }
  function* bellParts(ctx) {
    const secs = 6, len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    const parts = [[220, 1], [440 * 1.19, .5], [660 * 1.003, .35], [880 * 1.51, .22], [1320 * 1.32, .12]];
    for(let k=0;k<parts.length;k++){
      const [f,a]=parts[k],omega=2*Math.PI*f/ctx.sampleRate;
      const decay=Math.exp(-(.7+k*.55)/ctx.sampleRate);
      const mul=2*decay*Math.cos(omega),sq=decay*decay;
      let x=0,y=a*Math.sin(omega)*decay;
      for(let i=0;i<len;i++){d[i]+=x*.22*Math.min(1,i*200/ctx.sampleRate);const z=mul*y-sq*x;x=y;y=z;}
      yield;
    }
    return buf;
  }
  function noiseBuffer(ctx, secs) {
    const len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = .985 * b + .015 * (Math.random() * 2 - 1); d[i] = b * 6; }
    return buf;
  }
  function clinkBuffer(ctx) {
    if(!effects.has('clink')){const it=clinkParts(ctx);let r;while(!(r=it.next()).done);effects.set('clink',r.value);}
    return effects.get('clink');
  }
  function* clinkParts(ctx) {
    const secs = 1.6, len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    const P = [[2410, 1], [3170, .6], [4890, .4], [6120, .25], [1830, .5]];
    for (let k = 0; k < P.length; k++) {
      const [f, a] = P[k];
      for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; d[i] += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * (3 + k * 1.3)); }
      yield;
    }
    for (let i = 0; i < len; i++) d[i] *= .16;
    return buf;
  }
  function thudBuffer(ctx) {
    const secs = .9, len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; b = .94 * b + .06 * (Math.random() * 2 - 1); d[i] = (b * 4 + Math.sin(2 * Math.PI * 58 * t) * .8) * Math.exp(-t * 7) * .5; }
    return buf;
  }

  async function fetchBuf(ctx, url) {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
    const ab = await r.arrayBuffer();
    return await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej));
  }


  const voiceFile=(l,cls)=>l.file?.replace('{cls}',cls)||(l.hero?'cp_'+cls+'_'+l.key+'.mp3':l.key+'.mp3');
  async function loadAudioAssets(ctx,cls,D){
    const files={};
    const want=[D.MUSIC.file,...D.LINES.map(l=>voiceFile(l,cls))];
    await Promise.all(want.map(async f=>{
      try{ files[f]=await fetchBuf(ctx,D.BASE+f); }
      catch(e){console.warn('[cine] missing audio',f);}
    }));
    return files;
  }
  function scheduleSoundtrack(ctx,files,cls,t0,from,D,destination=ctx.destination){
    const {LINES}=D;
    from = from || 0;
    const out = ctx.createGain(); out.gain.value = .74;  // headroom for overlapping bell and speech peaks
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(out);
    const verb = ctx.createConvolver(); verb.buffer = makeImpulse(ctx, 3.4, 2.6);
    const verbG = ctx.createGain(); verbG.gain.value = .32; verb.connect(verbG); verbG.connect(comp);
    const sources=[];
    const at = (s) => t0 + s;
    // Each film already rides its own score and the world bus fades away.
    // Ease only the foreground effects by 2.5 dB under a recorded line.
    // Merge adjacent lines so the bed doesn't swell between replies.
    const foley = ctx.createGain(); foley.connect(comp);
    const mixFiles = {...files}, dur = {}, windows = [];
    for (const line of LINES) {
      const b = files[voiceFile(line,cls)];
      dur[line.t] = b?.duration || 3;
      if (!b) continue;
      // The scene score reads the original template, e.g. "{cls}.mp3".
      // Share the selected take so its dip lasts exactly as long as that voice.
      if (line.file) mixFiles[line.file] = b;
      const end = line.t + b.duration;
      if (end <= from) continue;
      const prev = windows[windows.length-1];
      if (prev && line.t - prev.end < .65) prev.end = Math.max(prev.end, end);
      else windows.push({start:line.t, end});
    }
    for (const {start,end} of windows) {
      const g = foley.gain;
      g.setValueAtTime(1, at(Math.max(from,start-.14)));
      g.linearRampToValueAtTime(.75, at(Math.max(from,start)));
      g.setValueAtTime(.75, at(end));
      g.linearRampToValueAtTime(1, at(end+.48));
    }
    const src = (buf, when, gain, opt = {}) => {
      if (!buf || when + buf.duration < from) return null;
      const s = ctx.createBufferSource(); s.buffer = buf; if (opt.loop) s.loop = true;
      const g = ctx.createGain(); g.gain.value = gain; s.connect(g);
      if (opt.dry !== false) g.connect(opt.voice || buf === files[D.MUSIC.file] ? comp : foley);
      if (opt.wet) { const w = ctx.createGain(); w.gain.value = opt.wet; g.connect(w); w.connect(verb); }
      const off = Math.max(0, from - when);
      sources.push(s);
      s.start(at(Math.max(when, from)), off);
      if (opt.stopAt) s.stop(at(opt.stopAt));
      return { s, g };
    };

    D.mix({ctx,files:mixFiles,src,at,from,comp:foley,verb,sources,dur});
    // the voices — close and dry, with a little of the stone hall around them
    LINES.forEach((l) => {
      const f = voiceFile(l,cls);
      const take = src(files[f], l.t, l.hero ? 1.25 : 1.1, { wet: .3, voice: true });
      // Both films reuse Vanguard's whispered take. Lift the words while
      // trimming its two sharp transients (16 samples above -10 dBFS).
      if (take && f.endsWith('cp_vanguard_forget.mp3')) {
        const g = take.g.gain;
        g.value = 2.1;
        for (const offset of [.823, 2.295]) {
          const t = at(l.t + offset);
          g.setValueAtTime(2.1,t-.010);
          g.linearRampToValueAtTime(.88,t-.002);
          g.setValueAtTime(.88,t+.002);
          g.linearRampToValueAtTime(2.1,t+.013);
        }
      }
    });
    out.connect(destination);
    return {out,dur,stop(){
      out.disconnect();
      for(const node of sources){try{node.stop();}catch{/* already stopped */}}
    }};
  }

  // ---------------------------------------------------------------------------------------------
  // The film
  // ---------------------------------------------------------------------------------------------
  // One colour/depth pass. The depth test keeps foreground armour from
  // bleeding into the lights as the camera moves past Lyra's shoulder.
  function makeLens(renderer){
    if(phone||!renderer.capabilities.isWebGL2)return null;
    // mmo_gtao.js: smooth edges (its target is multisampled and still gives us depth) and contact shadows
    const post=window.CR_POST&&CR_POST.on(renderer)?CR_POST:null,opts={encoding:THREE.sRGBEncoding,depthBuffer:true,stencilBuffer:false};
    const big=innerWidth*innerHeight*renderer.getPixelRatio()**2>3.2e6,ao=post&&post.ao(renderer);
    const target=post?post.target(1,1,opts,Math.min(big?2:4,renderer.capabilities.maxSamples||4)):new THREE.WebGLRenderTarget(1,1,opts);
    if(!post)target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
    if(ao)ao.U.uRad.value.set(.45,1.7,.7,46);
    const size=new THREE.Vector2();
    const uniforms={
      image:{value:target.texture},depth:{value:target.depthTexture},size:{value:size},
      focus:{value:1},aperture:{value:0},time:{value:0},rewind:{value:0},
      // Per-film look, off unless a film asks: x highlight roll-off,
      // y lens vignette, z warm halation, w eases the violet shadow push.
      look:{value:new THREE.Vector4()}
    };
    if(ao)Object.assign(uniforms,{tDepth:uniforms.depth,tAO:{value:null},uCam:ao.U.uCam,uReach:{value:46},shade:{value:new THREE.Vector2(.85,0)}});
    // Each line swapped here is the same picture as before when the new look is off.
    const film=(glsl)=>!post?glsl:[
      ['uniform vec4 look;','uniform vec4 look;uniform vec2 shade;'+post.READ],
      ['.38*edge','.10*edge'],
      ['if(look.z>0.){',`if(d<uReach){
            // Occlusion belongs to what is in focus and not lit head-on. The picture is already display-coded, hence the root.
            float m=max(c.r,max(c.g,c.b)),fd=shade.y*d,k=shade.x*(1.-smoothstep(.12,.6,blur))*(1.-smoothstep(uReach*.5,uReach,d))*exp(-fd*fd)*(1.-.9*smoothstep(.70,.97,m));
            vec3 o=bounce(occlusion(ivec2(gl_FragCoord.xy),d),clamp(c*c/max(m*m,1e-3)*.55,0.,.6));
            c*=mix(vec3(1.),pow(max(o,vec3(.01)),vec3(.4545)),k);
          }
          if(look.z>0.){`],
      ['1.10-.56*rewind','1.05-.53*rewind'],
      ['c=(c-.29)*1.08+.254;','c=(c-.29)*1.05+.267;'],
      ['vec3(-.029,.003,.050)','vec3(-.014,.002,.026)'],
      ['vec3(.054,.013,-.04)','vec3(.026,.007,-.018)'],
      ['if(look.x>0.){\n            vec3 over','{vec3 far=max(c-.82,0.);c=min(c,vec3(.82))+far/(1.+far*2.2);}\n          if(look.x>0.){\n            vec3 over']
    ].reduce((g,[a,b])=>{if(!g.includes(a))console.warn('[cine] lens line missing:',a);return g.replace(a,()=>b);},glsl);
    const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms,depthWrite:false,depthTest:false,toneMapped:false,
      vertexShader:`varying vec2 tc;
        void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:film(`varying vec2 tc;
        uniform sampler2D image, depth;
        uniform vec2 size;
        uniform float focus,aperture,time,rewind;
        uniform vec4 look;
        float distanceAt(vec2 uv){return .05/(1.-texture2D(depth,uv).x*(1.-.05/1200.));}
        void main(){
          float d=distanceAt(tc);
          float blur=smoothstep(.10,.86,abs(1.-focus/d))*aperture;
          vec3 c=texture2D(image,tc).rgb;
          if(blur>.45){
            vec2 ray=vec2(0.,blur*size.y/720.);
            vec3 sum=c*c;
            float weight=1.;
            // A film with its own look rotates the disc per pixel,
            // so soft edges melt instead of repeating as faint copies.
            if(look.x>0.){
              float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
              ray=vec2(ray.y*sin(a),ray.y*cos(a));
            }
            for(int i=0;i<16;i++){
              ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
              vec2 uv=tc+ray*sqrt((float(i)+.5)/16.)/size;
              vec3 col=texture2D(image,uv).rgb;
              float w=(1.+3.*pow(max(col.r,max(col.b,col.g)),4.))*smoothstep(.55,.96,distanceAt(uv)/min(d,focus));
              sum+=w*col*col;weight+=w;
            }
            c=sqrt(sum/weight);
          }else{
            // The depth-texture target has no MSAA. Soften only detected
            // edges in the focal plane, retaining lettering and skin detail.
            vec2 dx=vec2(.63/size.x,0.),dy=vec2(0.,.63/size.y);
            vec3 a=texture2D(image,tc-dx).rgb,b=texture2D(image,tc+dx).rgb;
            vec3 f=texture2D(image,tc-dy).rgb,g=texture2D(image,tc+dy).rgb;
            vec3 grad=abs(a-b)+abs(f-g);
            float edge=smoothstep(.115,.56,dot(grad,vec3(.25,.65,.1)));
            c=mix(c,(a+b+f+g)*.25,.38*edge);
          }
          if(look.z>0.){
            // Fire and the Rift bleed a little warmth into the air
            // around them, as film stock does. Only bright pixels feed it.
            vec3 h=vec3(0.);
            float r=6.*size.y/720.;
            for(int i=0;i<8;i++){
              float a=float(i)*.785398+.39,far=mod(float(i),2.);
              vec2 o=vec2(cos(a),sin(a))*r*(1.+1.6*far)/size;
              h+=(2.-.8*far)*max(texture2D(image,tc+o).rgb-.7,0.);
            }
            c+=h*vec3(1.,.6,.34)*look.z*.125;
          }
          // Split cool blacks from the warm practicals. Keep the lights
          // coloured through the shoulder of the curve.
          float y=dot(c,vec3(.25,.65,.1));
          c=mix(vec3(y),c,1.10-.56*rewind);
          c=(c-.29)*1.08+.254;
          c+=vec3(-.029,.003,.050)*(1.-smoothstep(.04,.50,y))*(1.-look.w);
          c+=vec3(-.014,.006,.022)*(1.-smoothstep(.04,.50,y))*look.w;
          c+=vec3(.054,.013,-.04)*smoothstep(.51,1.,y);
          // Roll pale hair and armour off before they clip to flat white.
          if(look.x>0.){
            vec3 over=max(c-.74,0.);
            c=min(c,vec3(.74))+over/(1.+over*4.*look.x);
            vec2 q=(tc-.5)*vec2(size.x/size.y,1.);
            c*=1.-look.y*smoothstep(.32,1.02,length(q));
          }
          ${window.CR_PAINT&&!CR_PAINT.on?'':`{                                        // the painted world's brighter middle and fuller colour; blacks, fire and pale skin stay where they are
            c=clamp(c,0.,1.);float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),v=dot(c,vec3(.3,.59,.11));
            c+=c*(1.-c)*(1.-c)*.42;c=max(vec3(0.),mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.+.20*(1.-hi+lo)*smoothstep(.03,.16,v)));
          }`}
          c+=.008*(fract(sin(dot(gl_FragCoord.xy+floor(time*24.),vec2(12.9898,78.233)))*43758.5453)-.5);
          gl_FragColor=vec4(max(c,vec3(.002,.008,.022)),1.);
        }`)
    }));
    scene.add(quad);
    return {
      parts:ao?[quad,...ao.materials.map(material=>new THREE.Mesh(quad.geometry,material))]:[quad],
      prelink(held,part){
        if(part===quad)return renderer.prelink(scene,camera,[part],held);
        // contact shadows are drawn into linear targets, which is another program than the canvas gets
        const linear=new THREE.WebGLRenderTarget(1,1,{encoding:THREE.LinearEncoding});
        try{renderer.setRenderTarget(linear);renderer.prelink(scene,camera,[part],held);}
        finally{renderer.setRenderTarget(null);linear.dispose();}
      },
      probe(sample,cam){
        target.setSize(16,16);
        renderer.setRenderTarget(target);
        try{renderer.render(sample,cam);}finally{renderer.setRenderTarget(null);}
      },
      draw(S,t){
        renderer.getDrawingBufferSize(size);
        if(size.x!==target.width||size.y!==target.height)target.setSize(size.x,size.y);
        uniforms.focus.value=S.focus;
        uniforms.aperture.value=9-4*smooth(2.3,3,S.focus)-3.9*smooth(4.6,5.4,S.focus);
        uniforms.time.value=t;
        uniforms.rewind.value=S.def.rewind?.(t)||0;
        const look=S.def.look?.(t);
        if(look)uniforms.look.value.set(...look);else uniforms.look.value.set(0,0,0,0);
        renderer.setRenderTarget(target);
        renderer.render(S.scene,S.camera);
        if(ao){
          uniforms.tAO.value=ao.run(renderer,target.depthTexture,S.camera,size.x,size.y,2);
          uniforms.shade.value.y=S.scene.fog?.density||0;
        }
        renderer.setRenderTarget(null);
        renderer.render(scene,camera);
      },
      dispose(){ao?.dispose();target.dispose();quad.geometry.dispose();quad.material.dispose();}
    };
  }

  // Single layer of old brocade draped from the shoulders to the ground.
  // All points are in the actor's local frame, independent of the clip rig.
  function makeMantle(A){
    const tex=canvasTex(256,512,g=>{
      g.fillStyle='#10474a';g.fillRect(0,0,256,512);
      g.strokeStyle='#be9b5a';g.lineWidth=2;
      g.strokeRect(5,-4,246,503);g.strokeRect(11,2,234,489);
      g.translate(128,149);
      for(let i=0;i<2;i++){
        g.beginPath();g.moveTo(0,-60);g.lineTo(35,0);g.lineTo(0,60);g.lineTo(-35,0);g.closePath();g.stroke();
        g.scale(.76,.76);
      }
      g.fillStyle='#dab270';g.beginPath();
      for(let i=0;i<8;i++){const r=i%2?7:30;g.lineTo(Math.sin(i*Math.PI/4)*r, Math.cos(i*Math.PI/4)*r);}
      g.closePath();g.fill();
    });
    tex.encoding=THREE.sRGBEncoding;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1,18,16),new THREE.MeshStandardMaterial({
      map:tex,side:THREE.DoubleSide,roughness:.83
    }));
    mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;A.root.add(mesh);
    const pos=mesh.geometry.attributes.position,neck=V3(),pelvis=V3();
    return (t,stance)=>{
      A.root.worldToLocal(A.bones.neck_01.getWorldPosition(neck));
      A.root.worldToLocal(A.bones.pelvis.getWorldPosition(pelvis));
      const running=stance===undefined?1-smooth(15.9,17.6,t):0;
      const kneel=stance===undefined?smooth(17.4,18.5,t):stance;
      const lean=clamp((neck.z-pelvis.z)*2.8,0,1);
      for(let i=0;i<pos.count;i++){
        const u=(i%19)/9-1,v=Math.floor(i/19)/16;
        const fall=Math.min(1,v*1.77),fold=Math.sin(u*12+v*2)*.018;
        const train=smooth(.5,1,v);
        const z=lerp(neck.z-.112,pelvis.z-.157,fall)-.056*Math.sin(Math.PI*fall)
           +.025*u*u+fold-(.46*running+.17*kneel+.06)*train+.045*v*v*Math.sin(t*3+u*3);
        const y=lerp(neck.y+.016+lean*.061,lerp(.45,.062,kneel),v)+kneel*.124*Math.sin(Math.PI*fall)-.012*u*u+
           running*v*v*(.18+.09*Math.cos(u*2+t*5));
        pos.setXYZ(i,lerp(neck.x,pelvis.x,v)+u*(.107+.144*v),Math.max(.029,y),z);
      }
      pos.needsUpdate=true;mesh.geometry.computeVertexNormals();
    };
  }

  // A kneel built on the skeleton (the animation library has none). Rotations are in the actor's own
  // space (+Z forward, +X to its left, +Y up), so they don't depend on how each bone's axes were set up.
  const KNEEL_POSE = {
    drop: .439,
    bones: [
      ['thigh_r', [1, 0, 0], -7], ['calf_r', [1, 0, 0], 95], ['foot_r', [1, 0, 0], 30],
      ['thigh_l', [1, 0, 0], 6], ['calf_l', [1, 0, 0], 86], ['foot_l', [1, 0, 0], 30],
      ['spine_01', [1, 0, 0], 20], ['spine_02', [1, 0, 0], 10], ['spine_03', [1, 0, 0], 6],
      ['neck_01', [1, 0, 0], 10], ['Head', [1, 0, 0], 16],
      ['upperarm_l', [1, 0, 0], -48], ['lowerarm_l', [1, 0, 0], -38],
      ['upperarm_r', [1, 0, 0], -58], ['lowerarm_r', [1, 0, 0], -30]
    ]
  };
  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _iq = new THREE.Quaternion(), _mq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function rotBone(A, name, ax, deg) {
    const b = A.bones[name]; if (!b || !deg) return;
    A.model.getWorldQuaternion(_mq);
    _ax.set(ax[0], ax[1], ax[2]).applyQuaternion(_mq).normalize();
    b.parent.getWorldQuaternion(_pq); _iq.copy(_pq).invert();
    _q.setFromAxisAngle(_ax, deg * Math.PI / 180);
    b.quaternion.premultiply(_iq.multiply(_q).multiply(_pq));
    b.updateMatrixWorld(true);
  }
  // w: 0..1 blend; extra: { lean, head, reach } additions in degrees for the acting beats
  function applyKneel(A, w, extra) {
    if (w <= 0) { A.model.position.y = A.baseY; return; }
    const [rise,left,right]=A.fit.kneel;
    A.model.position.y=lerp(A.baseY,A.restY-KNEEL_POSE.drop+rise,w);
    // Ease weight onto the knees after the toes tuck underneath.
    A.model.position.y+=.09*Math.sin(Math.PI*Math.sqrt(w));
    A.model.updateMatrixWorld(true);
    KNEEL_POSE.bones.forEach(([n, ax, d]) => {
      let deg = d;
      if(n==='calf_l')deg+=left;
      if(n==='calf_r')deg+=right;
      if (extra) {
        if (n === 'spine_01') deg += extra.lean || 0;
        if (n === 'Head') deg += extra.head || 0;
        if (n === 'upperarm_l' || n === 'upperarm_r') deg -= extra.reach || 0;
      }
      rotBone(A, n, ax, deg * w);
    });
    if (extra && extra.tilt) rotBone(A, 'Head', [0, 0, 1], extra.tilt * w);
  }

  // Solve the two arm segments analytically on the posed skeleton. The bend
  // guide keeps each elbow on its own side even as the head rises.
  const armStart=V3(), elbow=V3(), wrist=V3(), axis=V3(), bend=V3(), joint=V3(), reach=V3();
  function pointBone(b,child,target,weight){
    b.getWorldPosition(armStart);
    child.getWorldPosition(_ax).sub(armStart).normalize();
    axis.copy(target).sub(armStart).normalize();
    _q.setFromUnitVectors(_ax,axis);
    b.parent.getWorldQuaternion(_pq);
    _iq.copy(_pq).invert().multiply(_q).multiply(_pq).multiply(b.quaternion);
    b.quaternion.slerp(_iq,weight);
    b.updateMatrixWorld(true);
  }
  function support(A,side,target,pole,w){
    if(w<=0)return;
    const a=A.bones['upperarm_'+side], b=A.bones['lowerarm_'+side], c=A.bones['hand_'+side];
    if(!a||!b||!c)return;
    a.getWorldPosition(armStart);b.getWorldPosition(elbow);c.getWorldPosition(wrist);
    const u=armStart.distanceTo(elbow),v=elbow.distanceTo(wrist);
    const maxReach=u+v-.002, soften=.028;
    const dist=Math.max(axis.subVectors(target,armStart).length(),Math.abs(u-v)+.004);
    const d=dist<=maxReach-soften?dist:maxReach-soften*Math.exp((maxReach-soften-dist)/soften);
    axis.normalize();
    bend.subVectors(pole,armStart);
    bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const along=(u*u-v*v+d*d)/(2*d);
    joint.copy(armStart).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,u*u-along*along)));
    reach.copy(armStart).addScaledVector(axis,d);
    pointBone(a,b,joint,w);pointBone(b,c,reach,w);
  }

  // The Lyra rig's +Y runs from wrist to knuckles. +X is the left
  // palm normal, -X the right. Solve for a contact on the glove instead
  // of placing the wrist itself on the object. Restore the idle pose first.
  const handX=V3(),handY=V3(),handZ=V3(),contact=V3(),handBasis=new THREE.Matrix4();
  const handQ=new THREE.Quaternion(),wristQ=new THREE.Quaternion(),fingerQ=new THREE.Quaternion();
  const fingerAxis=V3(0,0,1),curlAxis=V3(1,0,0);
  const digits=['index','middle','ring','pinky'];
  function palm(A,side,point,along,normal,pole,weight,open){
    const hand=A.bones['hand_'+side];
    if(!hand||weight<=0)return;
    const sign=side==='l'?1:-1;
    handX.copy(normal).normalize().multiplyScalar(sign);
    handZ.crossVectors(handX,along).normalize();
    handY.crossVectors(handZ,handX);
    wristQ.setFromRotationMatrix(handBasis.makeBasis(handX,handY,handZ));
    const length=A.fit?.span||.083;
    contact.copy(point).addScaledVector(handY,-length*lerp(.83,1.024,open))
      .addScaledVector(handX,-sign*lerp(.027,.015,open));
    support(A,side,contact,pole,weight);
    hand.parent.getWorldQuaternion(handQ).invert().multiply(wristQ);
    hand.quaternion.slerp(handQ,weight);
    // Start from the authored closed fist. Loosen the first knuckle for
    // the leather grip and uncurl the other joints for an open support.
    for(let i=0;i<4;i++){
      const name=digits[i],spread=(1.5-i)*.047*open*weight;
      for(let j=1;j<=3;j++){
        const id=name+'_0'+j+'_'+side;
        if(A.grip?.[id])A.bones[id].quaternion.slerp(A.grip[id],weight);
      }
      const first=A.bones[name+'_01_'+side];
      if(!first)continue;
      first.quaternion.premultiply(fingerQ.setFromAxisAngle(fingerAxis,
        sign*weight*lerp(.31-.019*i,1.21-.035*i,open)));
      first.quaternion.premultiply(fingerQ.setFromAxisAngle(curlAxis,spread));
      A.bones[name+'_02_'+side].quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,
        -weight*lerp(.1,1.19-.025*i,open)));
      A.bones[name+'_03_'+side].quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,
        -weight*lerp(.22,1.12,open)));
    }
    for(let j=1;j<=3;j++){
      const id='thumb_0'+j+'_'+side;
      if(A.grip?.[id])A.bones[id].quaternion.slerp(A.grip[id],weight);
    }
    A.bones['thumb_01_'+side].quaternion.premultiply(fingerQ.setFromAxisAngle(curlAxis,open*.44*weight));
    A.bones['thumb_03_'+side].quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,-weight*(.34+open*.81)));
    hand.updateMatrixWorld(true);
  }

  // Acting on top of a solved hand: extra curl in degrees for the index,
  // middle, ring, little finger and thumb. Negative values open the finger.
  function fingers(A,side,curl){
    const sign=side==='l'?1:-1,k=Math.PI/180;
    for(let i=0;i<4;i++){
      const d=(curl[i]||0)*k,first=A.bones[digits[i]+'_01_'+side];
      if(!d||!first)continue;
      first.quaternion.premultiply(fingerQ.setFromAxisAngle(fingerAxis,-sign*d*.8));
      A.bones[digits[i]+'_02_'+side]?.quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,d));
      A.bones[digits[i]+'_03_'+side]?.quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,d*.7));
    }
    const thumb=A.bones['thumb_03_'+side];
    if(curl[4]&&thumb)thumb.quaternion.multiply(fingerQ.setFromAxisAngle(curlAxis,curl[4]*k));
    A.bones['hand_'+side]?.updateMatrixWorld(true);
  }

  // A single speculative pack, consumed once. Defer parsing until an idle
  // opportunity. No second canvas, shader work or new audio playback in battle.
  let warm=null;
  const nextPaint=()=>new Promise(r=>requestAnimationFrame(r));
  const idle=()=>new Promise(r=>window.requestIdleCallback ? requestIdleCallback(()=>r(),{timeout:400}) : setTimeout(r,32));
  function assets(D,cls,background){
    const ctx=new OfflineAudioContext(2,1,48000);
    if(background)idle().then(()=>castBell(ctx)).then(()=>castClink(ctx));
    // Each GLTFLoader also parses the file on the main thread. A single
    // idle slot for all four requests can otherwise bunch the work together.
    let queue=Promise.resolve();
    const model=path=>{
      if(!background)return loadGLB(path);
      const pending=queue.then(idle).then(()=>loadGLB(path));
      queue=pending.catch(()=>{});
      return pending;
    };
    // Resolve optional face assets alongside the film. Fall back to the regular
    // actor when a variant is absent (e.g. mixed caches after an update).
    const faces=window.CR_FILM_FACES;
    const npc=(name,animated)=>{
      const url='assets/models/npcs/npc_'+(name==='scholar'?'malakor':name);
      if(!animated)return model(url+'.glb?v=2');
      return model(url+'_faces.glb?v=2').catch(()=>model('assets/models/npcs/npc_'+name+'.glb?v=2'));
    };
    const plate=faces&&D.id!=='the_oath'&&!window.CR_TOON?.picOn?.(cls)?Promise.all([window.CR_HEROFACE?.loadPlate(cls),window.CR_FACE4?.load(cls)]).then(r=>r[0]):null;
    return Promise.all([loadGameSky(),D.boss||D.stone?hallMaps():null,
      model('assets/models/heroes/hero_'+cls+'.glb?v=9'),npc('ranger',faces?.hasLyra(D.id)),
      model('assets/models/animations_arpg.glb'),D.boss?model(D.boss).catch(()=>null):null,
      loadAudioAssets(ctx,cls,D),
      Promise.all((D.environment||[]).map(key=>
        key==='../npcs/npc_scholar'&&D.id==='the_oath'?npc('scholar',true):model('assets/models/env/'+key+'.glb'+(key.startsWith('../heroes/')?'?v=9':'')))),
      D.bossSword?model(D.bossSword).catch(()=>null):null,plate]);
  }
  async function createFilm(opt) {
    const D=opt.def;
    const cls = CLASSES.includes(opt.cls) ? opt.cls : 'vanguard';
    const partial=opt.partial||{};
    const UI=partial.UI || buildOverlay();


    const cached=warm?.def===D && warm.cls===cls && !opt.capture;
    const pending=cached ? warm.pending : assets(D,cls,false);
    if(!opt.capture && warm && !cached){clearTimeout(warm.timer);warm=null;}
    if(cached){clearTimeout(warm.timer);warm=null;}
    const [gameSky,maps,heroG,lyraG,animG,malG,audioFiles,environment,swordG,plate]=await (opt.cancel ? Promise.race([pending,opt.cancel]) : pending);
    // Compile in short slices under dialogue. Poll a fence or
    // pending program at most once per paint, never in a microtask loop.
    let slice=0;
    const stage=async(force=false)=>{
      if(opt.capture||(!force && performance.now()-slice<4 && (!opt.job||opt.job.live)))return;
      await Promise.race([nextPaint(),opt.cancel]);
      slice=performance.now();
    };
    await stage(true);
    if(!opt.capture && !effects.has('bell')){
      // Even a cold replay should not synthesise the first bell on frame one.
      bellBuffer(new OfflineAudioContext(1,1,48000),false);
      await stage(true);
    }
    const disp = partial.disp = [];
    if(plate)disp.push(plate);
    const renderer = partial.renderer = new THREE.WebGLRenderer({ antialias: !phone && !(window.CR_POST && (window.CR_PBR ? CR_PBR.on : true) && window.WebGL2RenderingContext), powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.capture });
    renderer.setPixelRatio(opt.capture ? 1 : Math.min(devicePixelRatio || 1, phone ? 1 : 1.5));
    // Allocate the full colour buffer only when it is going on screen.
    renderer.setSize(opt.job?1:innerWidth,opt.job?1:innerHeight,false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
    renderer.film = true;                    // drawn people keep the films' own light here: this picture has a tone curve, the game's has none (three-r128.js)
    renderer.shadowMap.enabled = !phone; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    UI.root.insertBefore(renderer.domElement, UI.root.firstChild);

    const scene = partial.scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x151b3b, .056);
    const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .05, 1200);
    const sky = gameSky ? makeGameSky(gameSky) : makeSky(); scene.add(sky.mesh); disp.push(sky.mesh.geometry, sky.mesh.material);

    // light: cold moon from behind, the Rift's gold and violet from high behind the throne, Lyra's mint signal
    const hemi = new THREE.HemisphereLight(0x5973d0, 0x120823, .22); scene.add(hemi);
    const rift = new THREE.DirectionalLight(0xff9442, 1.25); rift.position.set(-6, 26, -40); scene.add(rift);
    rift.castShadow = !phone; rift.shadow.mapSize.set(1536, 1536);
    Object.assign(rift.shadow.camera, { left: -6, right: 6, top: 8, bottom: -5, near: 1, far: 90 }); rift.shadow.bias = -.00013; rift.shadow.normalBias=.009; rift.shadow.camera.updateProjectionMatrix();
    const riftV = new THREE.DirectionalLight(0x563bff, .53); riftV.position.set(10, 18, -30); scene.add(riftV);
    const moon = new THREE.DirectionalLight(0x2e68ff, .18); moon.position.set(14, 10, 22); scene.add(moon);
    const mint = new THREE.PointLight(0x36ffdb, .75, 1.9, 2); scene.add(mint);
    const ember = new THREE.PointLight(0xff661c, .5, 6, 2); ember.position.set(-1.05, 1.45, -.25); scene.add(ember);


    await stage();
    const ash = makeAsh(scene, disp, phone ? 700 : 1800);
    // the starter blade (the same one seen later in the Moonwell)
    const bladeG = new THREE.Group();
    const metal=(color,r,m,light)=>new THREE.MeshStandardMaterial({color,roughness:r,metalness:m,emissive:light||0});
    const steel=metal(0x7689a8,.34,.68,0x070a12), brass=metal(0xed9c3c,.33,.61,0x120600);
    const fuller=metal(0x142036,.42,.41), leather=metal(0x23111e,.86,.03);
    const silver=metal(0xe1efff,.23,.46,0x172333),jade=metal(0x18cecc,.21,.32,0x095147);
    function piece(g,m,x,y,z){
      const o=new THREE.Mesh(g,m);o.castShadow=true;
      o.position.set(x,y,z);bladeG.add(o);return o;
    }
    function bladePart(profile,y,depth,mat){
      const contour=new THREE.Shape(profile.map(([x,z])=>new THREE.Vector2(x,-z)));
      const g=new THREE.ExtrudeGeometry(contour,{depth,bevelEnabled:true,bevelSegments:1,bevelSize:.0018,bevelThickness:.001});
      g.rotateX(-Math.PI/2);piece(g,mat,0,y,0);
    }
    // Asymmetric fracture and a stepped fuller, with the fourth anchor's
    // four-pointed star repeated in the guard and the closing glint.
    bladePart([[-.041,.07],[-.049,.16],[-.031,.49],[-.021,.48],[-.007,.535],[.018,.492],[.027,.506],[.039,.35],[.032,.332],[.04,.327],[.05,.16],[.041,.07]],-.005,.009,silver);
    bladePart([[-.03,.08],[-.039,.16],[-.021,.465],[.022,.484],[.039,.16],[.03,.08]],.005,.002,steel);
    bladePart([[-.019,.095],[-.011,.37],[0,.449],[.011,.37],[.019,.095]],.008,.001,fuller);
    bladePart([[0,.36],[-.004,.22],[0,.133],[.004,.22]],.010,.001,brass);
    for(const side of [-1,1]){
      bladePart([[0,.04],[.082,.053],[.132,.103],[.112,.106],[.078,.085],[.044,.086],[0,.119]]
        .map(([x,z])=>[x*side,z]),-.012,.025,brass);
      bladePart([[0,.048],[.074,.063],[.112,.093],[.074,.075],[0,.096]]
        .map(([x,z])=>[x*side,z]),.014,.002,fuller);
    }
    const grip=(at,r,h,mat)=>piece(new THREE.CylinderGeometry(r,r*.93,h,12),mat,0,0,at).rotation.x=Math.PI/2;
    grip(-.043,.016,.174,leather);
    for(let i=0;i<11;i++)grip(-.132+i*.017,.018,i%10?.002:.018,brass);
    for(const [z,r] of [[.067,.047],[-.154,.029]]){
      piece(new THREE.OctahedronGeometry(r),brass,0,0,z).scale.set(1,.65,1.28);
      piece(new THREE.OctahedronGeometry(r*.54),jade,0,r*.5,z).scale.set(.83,.51,1.31);
    }
    scene.add(bladeG);
    const starTex = canvasTex(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.08, 'rgba(255,248,225,.7)'); r.addColorStop(.25, 'rgba(255,240,200,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      g.globalCompositeOperation = 'lighter';
      [[128, 3], [3, 128]].forEach(([w, h]) => { const lg = g.createLinearGradient(64 - w / 2, 64 - h / 2, 64 + w / 2, 64 + h / 2); lg.addColorStop(0, 'rgba(255,240,210,0)'); lg.addColorStop(.5, 'rgba(255,244,220,.9)'); lg.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = lg; g.fillRect(64 - w / 2, 64 - h / 2, w, h); });
    });
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xfff1c9, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glint.scale.set(.12, .12, 1); scene.add(glint); disp.push(glint.material, glint.material.map);


    await stage();
    // actors
    const clips = animG.animations || [];
    const champ = makeActor(heroG, clips, 1.8);
    await stage();
    const lyra = makeActor(lyraG, clips, 1.7);
    lyra.model.traverse((o) => { if (o.isMesh && /Quiver|ArrowFletch/i.test(o.name)) o.visible = false; });   // unarmed, she has dropped everything
    fitActor(champ,cls);fitActor(lyra,D.chapter==='ch_whisper'?'pool':'lyra');
    scene.add(champ.root, lyra.root);
    for(const actor of [champ,lyra])actor.model.traverse(o=>{
      if(!o.isMesh)return;
      for(const m of [].concat(o.material)){
        // (Lyra keeps her own green: her new clothes are already painted for these scenes)
        m.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <tonemapping_fragment>',`
              float edge=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.0);
              gl_FragColor.rgb += edge * mix(vec3(.025,.066,.103),vec3(.5,.16,.038),smoothstep(-.9,.9,normal.y-normal.x));
              #include <tonemapping_fragment>`);
        };
      }
    });

    const S = {
      cls, UI, renderer, scene, camera, sky, ash, champ, lyra, clips, def:D, heroName:opt.heroName, blade: bladeG, glint, mint, ember, rift, riftV,
      _v1: V3(0, 0, 0), _v2: V3(0, 0, 0), _v3: V3(0, 0, 0), t: 0, done: false, disp, audioFiles, subUntil: 0, cardOn: false
    };
    S.mantle=makeMantle(lyra); S.lens=partial.lens=makeLens(renderer);

    await stage();
    // The dial's 5,400 weathering marks, the instanced masonry and
    // shader submission must not all share the same dialogue frame.
    const detail=D.detail?.();
    if(detail){disp.push(detail);await stage(true);}
    D.build(S,{maps,malG,environment,detail,swordG});
    await stage();
    S.ground={value:D.chapter==='ch_whisper'?.123:.003};
    for(const actor of [S.champ,S.lyra,S.malakor,S.king])if(actor)settleFabric(actor,S.ground);
    S.shots=D.shots(S);
    S.lines=D.LINES.map(l=>({...l}));
    // Attach once, after casting and all other material hooks, before prelink.
    await stage();
    S.faces=await window.CR_FILM_FACES?.attach(S,plate,voiceFile,()=>stage(true));
    if(!opt.capture && renderer.prelink){
      await stage(true);
      const held=new Map(), batch=[];
      S.programs=partial.programs=held;
      const maps=new Set(plate?[plate]:[]), shadows=[], shadowScene=new THREE.Scene();
      const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      scene.traverse(o=>{
        if(o.isLight)shadowScene.children.push(o);
        if(!o.material)return;
        batch.push(o);
        for(const m of [].concat(o.material)){
          for(const tex of Object.values(m))if(tex?.isTexture && tex.image)maps.add(tex);
          if(o.isMesh && o.castShadow && renderer.shadowMap.enabled){
            const mat=Object.create(depth);
            mat.side=m.shadowSide??[THREE.BackSide,THREE.FrontSide,THREE.DoubleSide][m.side];
            mat.skinning=!!(o.isSkinnedMesh && m.skinning);
            mat.morphTargets=!!(m.morphTargets&&o.geometry.morphAttributes.position?.length);
            shadows.push(Object.assign(Object.create(o),{material:mat}));
          }
        }
      });
      const gl=renderer.getContext(),ext=gl.getExtension('KHR_parallel_shader_compile');
      // The driver's front end translates new programs one after another, and the game's own picture
      // stands in the same line. While the game is still on screen, leave it a few frames after each one.
      let made=0;
      const pace=async()=>{
        if(!opt.job||made===held.size)return;
        made=held.size;
        for(let i=0;i<4&&!opt.job.live;i++)await stage(true);
      };
      const submit=async list=>{
        if(!opt.job)return renderer.prelink(shadowScene,camera,list,held);
        for(const o of list){
          const to=renderer.getRenderTarget(),was=held.size;
          renderer.prelink(shadowScene,camera,[o],held);
          if(was===held.size)continue;
          renderer.setRenderTarget(null);await pace();renderer.setRenderTarget(to);
        }
      };
      for(const part of S.lens?.parts||[]){S.lens.prelink(held,part);await pace();}
      if(shadows.length){
        // r128 draws into a linear depth target. Prelinking against the
        // sRGB canvas would miss both the skinned and static depth passes.
        const target=new THREE.WebGLRenderTarget(1,1,{encoding:THREE.LinearEncoding});
        try{
          renderer.setRenderTarget(target);
          await submit(shadows);
        }finally{renderer.setRenderTarget(null);target.dispose();}
      }
      depth.dispose();
      await stage();
      const shapes=Array.from(new Map(batch.filter(o=>o.geometry).map(o=>[o.geometry,o])).values());
      const firstDraws=[];
      shadowScene.fog=scene.fog;
      shadowScene.autoUpdate=false;
      for(let i=0;i<batch.length;i++){
        const size=held.size;
        renderer.prelink(shadowScene,camera,[batch[i]],held);
        if(size!==held.size){firstDraws.push(batch[i]);await pace();}
        if(i%5===4)await stage();
      }
      // While programs keep finishing, keep waiting. A fixed four seconds was just enough on a fast computer: on others
      // whatever was left stopped the page for up to two seconds, all at once.
      let deadline=performance.now()+(opt.job?9000:4000);
      const limit=performance.now()+13000;
      // Even asking whether a program is ready waits for everything sent before it.
      if(opt.job)for(let i=0;i<20&&!opt.job.live;i++)await stage(true);
      const links=renderer.info.programs.filter(p=>p.program&&held.has(p.cacheKey));
      gl.flush();
      // A link is asynchronous. Poll completion before querying uniforms,
      // and spread the texture/vertex uploads over separate paints.
      while(ext && links.length && performance.now()<deadline){
        if(gl.isContextLost())throw Error('lost cinematic context');
        const start=performance.now(), behind=opt.job&&!opt.job.live;     // the game is still on screen
        for(let i=0,n=0;i<links.length&&n<(behind?1:16);){
          const program=links[i];
          if(!gl.getProgramParameter(program.program,ext.COMPLETION_STATUS_KHR)){if(behind)break;i++;continue;}
          program.getUniforms();
          program.getAttributes();
          links.splice(i,1);n++;
          deadline=Math.min(limit,Math.max(deadline,performance.now()+3000));
          if(performance.now()-start>(behind?2.5:14))break;
        }
        await stage(true);
      }
      // A linked program is cheap to hold. Uploading textures, drawing
      // depth and forcing driver specialisation while combat is still
      // visible can block the entire GPU queue. Wait for the handoff.
      if(opt.job)await Promise.race([opt.job.gate,opt.cancel]);
      let start=performance.now(),count=0;
      for(const obj of shapes){
        renderer.stageGeometry?.(obj);
        if(++count>=6||performance.now()-start>2){await stage(true);start=performance.now();count=0;}
      }
      for(const tex of maps){
        renderer.initTexture?.(tex);
        if(++count>=2||tex.image.width>=1024||performance.now()-start>2){await stage(true);start=performance.now();count=0;}
      }
      if(S.lens && opt.partial && !opt.capture){
        // ANGLE can still specialise the pipeline on the first actual
        // draw after a successful link. Submit one example at a time,
        // into the lens's real colour/depth format behind the opening fade.
        scene.updateMatrixWorld(true);
        const auto=renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate=false;
        renderer.shadowMap.needsUpdate=true;
        for(const obj of firstDraws){
          const culled=obj.frustumCulled,visible=obj.visible;
          shadowScene.children.push(obj);
          try{
            obj.frustumCulled=false;obj.visible=true;
            S.lens.probe(shadowScene,camera);
            gl.flush();
          }finally{
            shadowScene.children.pop();
            obj.frustumCulled=culled;obj.visible=visible;
          }
          // Leave a paint between specialisations. These are 16px
          // probes, never a second full-resolution scene draw.
          await stage(true);
        }
        renderer.shadowMap.autoUpdate=auto;
        renderer.shadowMap.needsUpdate=true;
      }
      if(gl.fenceSync){
        // The link deadline can already have elapsed during Lyra's line.
        const uploadDeadline=performance.now()+750;
        const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        gl.flush();
        try{while(fence && performance.now()<uploadDeadline && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)await stage(true);}
        finally{if(fence)gl.deleteSync(fence);}
      }
    }
    // r128 draws shadows before it counts the lights. Without this the first frame asks for a second set of shadow programs.
    if(!opt.capture)renderer.prelink?.(scene,camera,[],S.programs||new Map());
    if(opt.job)renderer.setSize(innerWidth,innerHeight,false);
    return S;
  }
  function cameraAt(S, t, dt) {
    const sh = S.shots.find((s) => t >= s.a && t < s.b) || S.shots[S.shots.length - 1];
    const k = (t - sh.a) / (sh.b - sh.a);
    const kk = sh.e === 'io' ? ease(clamp(k, 0, 1)) : clamp(k, 0, 1) * (2 - clamp(k, 0, 1)) * .5 + clamp(k, 0, 1) * .5;
    const val = (v) => (typeof v === 'function' ? v() : v);
    const cam = S.camera;
    if (sh.orbit) {
      const a = 1.45 + k * 1.74, r = lerp(1.62, 2.05, ease(k)), h = lerp(5, 1.18, ease(k));
      const c = S._v3.copy(S.champ.root.position).lerp(S.lyra.root.position, .5);
      cam.position.set(c.x + Math.sin(a) * r, h, c.z + Math.cos(a) * r);
      cam.lookAt(c.x-.10, .47, c.z-.32);
      S.focus=Math.hypot(r,h-.47);
    } else {
      const p = val(sh.p0).clone().lerp(val(sh.p1), kk);
      const l = val(sh.l0).clone().lerp(val(sh.l1), kk);
      cam.position.copy(p);
      // a breath of hand-held drift
      cam.position.x += Math.sin(t * .63) * .012 + Math.sin(t * 1.7) * .004;
      cam.position.y += Math.sin(t * .51 + 1) * .01;
      cam.lookAt(l);
      S.focus=cam.position.distanceTo(l);
    }
    // In portrait compose the sword along the longer axis of the screen.
    const bladeShot=sh.portraitBlade;
    if(bladeShot && cam.aspect<1)cam.rotateZ(-.96*(1-smooth(.45,1,cam.aspect)));
    const fov=cam.aspect<1.57 ? 360/Math.PI*Math.atan(Math.tan(sh.fov*Math.PI/360)*Math.min(1.57/cam.aspect,bladeShot?2.65:2.25)) : sh.fov;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }


  function overlayAt(S,t){
    const U=S.UI, END=S.def.END;
    const card=S.def.overlay(S,t);
    U.card.style.transition='none';
    U.card.style.opacity=card?card[2]:0;
    if(card){
      if(U.cardA.textContent!==card[0])U.cardA.textContent=card[0];
      if(U.cardB.textContent!==card[1])U.cardB.textContent=card[1];
    }
    // subtitles
    const L = S.lines.find((l,i) => t >= l.t - .1 && t < Math.min(l.t + (l.dur || 3.2) + .7,(S.lines[i+1]?.t || END)-.1));
    U.sub.style.transition='none';
    U.sub.style.opacity=L?smooth(L.t-.1,L.t+.18,t)*(1-smooth(L.t+(L.dur||3.2)+.25,L.t+(L.dur||3.2)+.7,t)):0;
    if (L) { if (U.sub.textContent !== L.text) U.sub.textContent = L.text; U.sub.classList.add('on'); }
    else U.sub.classList.remove('on');

  }
  function frame(S,t,dt,noRender){
    S.def.direct(S,t,dt,noRender);
    if (noRender) return;
    if(window.CR_FACE4?.CAP6)CR_FACE4.CAP6.value=S.def.skinCap||[9,1];
    S.faces?.(t);
    cameraAt(S, t, dt);
    overlayAt(S, t);
    if(S.lens) S.lens.draw(S,t); else S.renderer.render(S.scene, S.camera);
  }

  function dispose(S) {
    // Each film owns its resources, including the scenery, instanced
    // props and fallen boss. Release shared maps and skeletons only once.
    try {
      const resources=new Set(S.disp);
      S.scene?.traverse(o=>{
        if(o.geometry)resources.add(o.geometry);
        if(o.skeleton)resources.add(o.skeleton);
        if(o.shadow)resources.add(o.shadow);
        if(o.isInstancedMesh)resources.add(o);
        for(const m of [].concat(o.material||[])){
          resources.add(m);
          for(const x of Object.values(m))if(x?.isTexture)resources.add(x);
        }
      });
      resources.forEach(r=>r?.dispose?.());
      S.lens?.dispose(); S.programs?.forEach(release=>release());
    } catch (e) { console.warn('[cine] disposing scene',e); }
    try { S.renderer?.dispose(); S.renderer?.forceContextLoss(); } catch (e) { /* context lost */ }
    if(S.actx && !S.sharedAudio && S.actx.state!=='closed')S.actx.close().catch(()=>{});
  }

  // ---------------------------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------------------------

  let staged;
  const scenes=new Map();
  function discard(job=staged){
    if(!job||job.claimed||job.dropped)return;
    if(staged===job)staged=null;
    clearTimeout(job.timer);
    job.dropped=true;
    job.abort();
    dispose(job.partial);
  }
  function prime(id,cls,heroName){
    const def=scenes.get(id);
    if(!def||API.running||staged)return;
    const partial={UI:{root:document.createElement('div')}};
    const job=staged={def,cls,partial};
    const cancel=new Promise((_,reject)=>{job.abort=()=>reject(Error('memory cancelled'));});
    job.gate=new Promise(resolve=>{job.open=()=>{job.live=true;resolve();};});
    job.timer=setTimeout(()=>discard(job),26000);
    job.ready=createFilm({def,cls,partial,cancel,heroName,job}).catch(e=>{
      if(!job.dropped)console.warn('[cine] preparation failed',e);
      discard(job);
    });
  }
  const disabled=new URLSearchParams(Q).getAll('cine');
  const API=window.CR_CINE={
    running:false, prime, discard:id=>{if(staged?.def===scenes.get(id))discard();},
    tools:{makeActor,fitActor,V3,clamp,smooth,ease,lerp,phone,canvasTex,rnd,softDot,ashFlake,stepAsh,makeMotes,rel,bellBuffer,noiseBuffer,clinkBuffer,thudBuffer,rotBone,applyKneel,support,palm,fingers,RIFT_BASE},
    register(id,def){if(!disabled.includes('-'+id)){def.id=id;scenes.set(id,def);}},
    has:id=>scenes.has(id),
    get:id=>scenes.get(id),
    forChapter(id,choice){
      if(id==='ch5')return scenes.get(choice)?.chapter===id?choice:undefined;
      for(const [key,film] of scenes)if(film.chapter===id)return key;
    },
    preload(id,cls){
      const def=scenes.get(id);
      if(!def||!CLASSES.includes(cls)||API.running||(warm?.def===def&&warm.cls===cls))return;
      if(warm)clearTimeout(warm.timer);
      const pack=warm={def,cls,pending:assets(def,cls,true)};
      pack.pending.catch(()=>{clearTimeout(pack.timer);if(warm===pack)warm=null;});
      pack.timer=setTimeout(()=>{if(warm===pack)warm=null;},240000);
    }
  };
  API.play=async function(id,opt={}){
    const def=scenes.get(id);
    if(!def||API.running)return;
    const {END}=def;
    let elapsed=0,failed=false;
    API.running=true;
    const game=opt.game, UI=buildOverlay(), partial={UI};
    let S, snd, duck, finish, uiT, loading, veil, skipped=false;
    const events=new AbortController();
    const signal=events.signal;
    const skip=()=>{ skipped=true; finish?.(); };
    const showUI=()=>{
      UI.root.classList.add('ui');
      clearTimeout(uiT);
      uiT=setTimeout(()=>UI.root.classList.remove('ui'),2600);
    };
    const onKey=e=>{
      e.stopImmediatePropagation(); e.preventDefault();
      // Enter as well as Esc: on portals Esc also leaves full screen (CrazyGames asks games not to rely on it)
      if(e.type==='keydown' && !e.repeat && (e.key==='Escape'||e.key==='Enter'))skip();
      else showUI();
    };
    try {
      for(const ev of ['keydown','keyup','keypress'])window.addEventListener(ev,onKey,{capture:true,signal});
      for(const ev of ['pointerdown','pointermove','touchstart','wheel']){
        UI.root.addEventListener(ev,e=>{e.stopPropagation();showUI();},{passive:true,signal});
      }
      for(const ev of ['pointerdown','click'])UI.skip.addEventListener(ev,e=>{e.stopPropagation();skip();},{signal});
      showUI();
      // Skip and timeout work even while requests are still in flight.
      const cancel=new Promise((_,reject)=>{
        finish=()=>reject(new Error('pilot skipped'));
        loading=setTimeout(()=>reject(new Error('pilot load timeout')),20000);   // (at 8 s a slow computer never got to see a film)
      });

      // A second renderer competing with the live Fairy Ring causes
      // stalls even on async shader drivers. Only parse assets in combat.
      // Once the game stops drawing, animate the transition on the
      // compositor and upload the film without a second world render.
      if(game){
        const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
        UI.root.animate([{opacity:0},{opacity:1}],{duration:reduced?140:420,easing:'ease-out'});
        if(!reduced){
          veil=document.createElement('div');
          veil.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse at center,#b8e5e8,#39566e 36%,#080d1c 70%,#000)';
          UI.root.appendChild(veil);
          veil.animate([{opacity:.65,transform:'scale(1.4)'},{opacity:.12,transform:'scale(.88)'}],
            {duration:1250,easing:'ease-in-out',fill:'forwards'});
          // Move on the compositor during shader linking and texture uploads.
          const spark=document.createElement('div');
          spark.style.cssText='position:absolute;top:50%;left:50%;width:10px;height:10px;background:#fff5d4;box-shadow:0 0 22px #ffc65b';
          veil.appendChild(spark);
          spark.animate([{transform:'rotate(45deg) scale(.75)'},{transform:'rotate(225deg) scale(1.25)'}],
            {duration:1450,iterations:Infinity,direction:'alternate',easing:'ease-in-out'});
        }
        await Promise.race([nextPaint(),cancel]);
      }
      const heroName=opt.heroName||game?.player?.name;
      const job=staged;
      if(job?.def===def && job.cls===opt.cls){
        try{
          job.open();
          S=await Promise.race([job.ready,cancel]);
          if(!S)throw Error('memory not prepared');
          job.claimed=true;clearTimeout(job.timer);staged=null;
          S.UI=UI;S.heroName=heroName;
          UI.root.insertBefore(S.renderer.domElement,UI.root.firstChild);
        }finally{discard(job);}
      }else{
        discard();
        S=await createFilm({def,cls:opt.cls,partial,cancel,heroName});
      }
      clearTimeout(loading);
      // Compile the scene behind black, before the soundtrack starts.
      frame(S,0,0);
      await Promise.race([nextPaint(),cancel]);
      if(veil){
        const cover=veil;
        cover.animate([{opacity:0}],{duration:290,fill:'forwards'}).onfinish=()=>cover.remove();
      }
      if(opt.needTap){
        const st=document.createElement('div');
        st.className='start';st.innerHTML='<span>▶ PLAY</span>';
        UI.root.appendChild(st);
        try { await Promise.race([new Promise(r=>st.addEventListener('click',r,{once:true,signal})),cancel]); }
        finally { st.remove(); }
      }
      const mix=game?.audio;
      S.sharedAudio=!!(mix?.ctx&&mix.worldGain&&mix.masterGain);
      S.actx=S.sharedAudio?mix.ctx:new (window.AudioContext||window.webkitAudioContext)();
      // Autoplay policies can leave resume() pending indefinitely.
      if(S.actx.state!=='running'){
        await Promise.race([S.actx.resume().catch(()=>{}),cancel,new Promise(r=>setTimeout(r,250))]);
      }
      if(S.sharedAudio){
        duck=mix.worldGain.gain;
        duck.cancelScheduledValues(S.actx.currentTime);
        duck.setTargetAtTime(0,S.actx.currentTime,.15);
      }
      const t0=S.actx.currentTime+.15;
      snd=scheduleSoundtrack(S.actx,S.audioFiles,S.cls,t0,0,def,S.sharedAudio?mix.masterGain:undefined);
      if(!S.sharedAudio&&(mix?.muted||window.CR_CG?.muted||window.CR_CG?.adOn))snd.out.gain.value=0;
      S.lines.forEach(l=>{l.dur=snd.dur[l.t];});
      const onResize=()=>{
        S.renderer.setSize(innerWidth,innerHeight,false);
        S.camera.aspect=innerWidth/innerHeight; S.camera.updateProjectionMatrix();
      };
      window.addEventListener('resize',onResize,{signal});
      if(S.renderer.domElement.width!==Math.floor(innerWidth*S.renderer.getPixelRatio())||
        S.renderer.domElement.height!==Math.floor(innerHeight*S.renderer.getPixelRatio()))onResize();
      await new Promise((resolve,reject)=>{
        let last=0, done=false, correction=0;
        const w0=performance.now();
        const end=err=>{
          if(done)return;
          done=true;clearTimeout(dog);
          if(err)reject(err);else resolve();
        };
        finish=()=>end();
        const dog=setTimeout(finish,(END+6)*1000);
        const tick=now=>{
          if(done)return;
          try {
            // The audio clock advances in discrete blocks. Animate against
            // rAF and follow slow drift without jittering between blocks.
            const wall=(now-w0)/1000-.15;
            if(S.actx.state==='running'){
              const error=(S.actx.currentTime-t0)-(wall+correction);
              if(Math.abs(error)<.2)correction+=error*.045;
            }
            const t=Math.max(last,wall+correction);
            // Keep fall and kneel blends intact after a slow frame.
            const dt=Math.min(t-last,.2);
            const steps=Math.max(1,Math.ceil(dt*30));
            for(let i=1;i<=steps;i++)frame(S,t-dt*(1-i/steps),dt/steps,i!==steps);
            last=t;

            elapsed=t;
            if(opt.valid && !opt.valid())return skip();
            if(t>=def.whiteAt && !S._whiteCb){
              S._whiteCb=true;
              try { opt.onWhite?.(); } catch(e) { /* the game will build it later */ }
            }
            if(t>=END)return end();
            requestAnimationFrame(tick);
          } catch(e) {end(e);}
        };
        requestAnimationFrame(tick);
      });
      if(skipped){
        snd.out.gain.setTargetAtTime(0,S.actx.currentTime,.06);
        UI.fade.style.transition='opacity .35s';
        UI.fade.style.background='#000'; UI.fade.style.opacity=1;
        await new Promise(r=>setTimeout(r,370));
      }
    } catch(e) {

      failed=!skipped;
      if(!skipped)console.warn('[cine] pilot failed, continuing without it',e);
      UI.root.remove();
    } finally {
      events.abort(); clearTimeout(loading); clearTimeout(uiT);
      // Separate GL teardown from the first world render. Let the film's
      // last commands finish on the GPU without blocking the main thread.
      if(game && S && !failed && !document.hidden){
        try{
          const gl=S.renderer.getContext();
          if(gl.fenceSync && !gl.isContextLost()){
            const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
            gl.flush();
            const deadline=performance.now()+100;
            try{
              while(fence && !document.hidden && performance.now()<deadline &&
                  gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
                await Promise.race([nextPaint(),new Promise(resolve=>setTimeout(resolve,50))]);
              }
            }finally{if(fence)gl.deleteSync(fence);}
          }
        }catch(e){console.warn('[cine] context unavailable during release',e);}
      }
      dispose(S||partial);
      API.running=false;
      snd?.stop();
      if(duck)duck.setTargetAtTime(1,S.actx.currentTime,.09);
    }
    const root=UI.root;
    // hand the white (or black) screen over to the game, then let it fade
    return {

      failed,skipped,elapsed,
      release() {
        if (!root.isConnected) return;
        const f = root.querySelector('.fade'); const c = root.querySelector('canvas'); if (c) c.remove();
        root.style.background = 'transparent'; root.style.pointerEvents = 'none';
        root.classList.remove('ui');
        for(const el of root.children)if(el!==f)el.style.display='none';
        if(f){
          // Keep the final color while the world submits its first two frames.
          // Slow returns stay covered without prolonging the input lock.
          f.style.transition='opacity 1.4s ease';
          let last=performance.now(),until=last+260,steady=0;
          const reveal=now=>{
            steady=now-last<35?steady+1:0;last=now;
            if(steady>=3||now>=until)f.style.opacity=0;
            else requestAnimationFrame(reveal);
          };
          requestAnimationFrame(reveal);
        }
        setTimeout(() => root.remove(), 1800);
      }
    };
  };


  API.capture=async function(id,cls,heroName){
    const def=scenes.get(id);
    if(!def)throw new Error('No such scene: '+id);
    const {END}=def;API.END=END;
    const S=await createFilm({def,cls,heroName,capture:true});
    const files=S.audioFiles;
    S.lines.forEach(l=>{l.dur=files[voiceFile(l,S.cls)]?.duration||3;});
    S.UI.skip.remove();
    let t = 0;
    API.step = (dt) => { t += dt; frame(S, t, dt); return t; };
    API.seekTo = (target, dt) => { while (t + dt <= target) { t += dt; frame(S, t, dt, true); } frame(S, t, 0); return t; };
    API.renderAudio = async () => {
      const off = new OfflineAudioContext(2, Math.ceil(48000 * (END + .5)), 48000);
      scheduleSoundtrack(off, files, S.cls, 0, 0,def);
      const buf = await off.startRendering();
      // 16-bit WAV -> base64
      const n = buf.length, ch = 2, data = new DataView(new ArrayBuffer(44 + n * ch * 2));
      const w = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); data.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true);
      data.setUint16(22, ch, true); data.setUint32(24, 48000, true); data.setUint32(28, 48000 * ch * 2, true); data.setUint16(32, ch * 2, true);
      data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, n * ch * 2, true);
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      for (let i = 0, o = 44; i < n; i++, o += 4) { data.setInt16(o, clamp(L[i], -1, 1) * 32767, true); data.setInt16(o + 2, clamp(R[i], -1, 1) * 32767, true); }
      const bytes = new Uint8Array(data.buffer); let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };

    API._S=S; API.ready=true;
    return S;
  };
})();
