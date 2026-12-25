/* =============================================================================
 * Chrono-Rift — combat feel & world FX (zero external assets)
 *
 *  1) Floating damage numbers: pooled HTML overlay (no per-number rAF loops, no
 *     DOM churn), world-anchored, colour-coded by element with a soft glow, and
 *     a springy upward bounce. Crits pop bigger, reactions get a coloured label.
 *  2) Elemental statuses & reactions: every hero skill carries an element
 *     (Pyro / Hydro / Electro / Cryo). Hits leave an aura on the enemy, shown
 *     as a glowing icon above it; a second element triggers a reaction burst:
 *        Hydro+Electro  Electro-Charged  chain lightning to nearby foes
 *        Pyro+Electro   Overload         explosion + knockback
 *        Cryo+Electro   Superconduct     AoE + enemy takes +25% dmg (8 s)
 *        Hydro+Cryo     Freeze           encased / stunned
 *        Pyro+Cryo      Melt             x2 / x1.5 damage
 *        Pyro+Hydro     Vaporize         x2 / x1.5 damage
 *     Enemies standing in lakes are soaked (Hydro) automatically.
 *  3) Weapon trails: a dynamic ribbon that tracks the base and tip of the
 *     hero's weapon bone during attacks and fades out over 0.2 s (Catmull-Rom
 *     smoothed, additive, element-tinted). Pooled; no per-frame allocation.
 *  4) Waypoint shrines: floating crystal pillars, rotating rune rings, a
 *     vertical light beam and a pulsing ground ring. Walk up to unlock; unlocked
 *     shrines bless you with their element (weapon infusion) every 90 s.
 *  5) Impact: 40 ms hit-stop + smooth trauma camera shake (with slight roll)
 *     on heavy hits, crits and boss skills landing. Throttled so multi-hit
 *     skills never feel sluggish.
 * ============================================================================= */
(function () {
  'use strict';
  const M = window.MMO;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------
  const ELEM = {
    pyro:    { name: 'Pyro',    color: 0xff6a3d, css: '#ff7a45', text: '#ffd0b5' },
    hydro:   { name: 'Hydro',   color: 0x35b8ff, css: '#3ec5ff', text: '#c9efff' },
    electro: { name: 'Electro', color: 0xc070ff, css: '#c77dff', text: '#ecd6ff' },
    cryo:    { name: 'Cryo',    color: 0x9cf2ff, css: '#a8f4ff', text: '#e9fdff' }
  };
  // element per hero class and skill slot (1 = basic, 2-4 = skills, 5 = ultimate)
  const SKILL_ELEM = {
    vanguard:  { 1: 'electro', 2: 'electro', 3: 'electro', 4: 'hydro', 5: 'electro' },
    ranger:    { 1: 'hydro', 2: 'cryo', 3: 'hydro', 4: 'electro', 5: 'hydro' },
    arcanist:  { 1: 'cryo', 2: 'electro', 3: 'electro', 4: 'cryo', 5: 'cryo' },
    berserker: { 1: 'pyro', 2: 'pyro', 3: 'electro', 4: 'pyro', 5: 'pyro' }
  };
  // shrine blessing per zone theme (falls back to a rotation for new zones)
  const SHRINE_ELEM = { meadows: 'hydro', whisperwood: 'electro', catacombs: 'cryo', badlands: 'pyro',
    frostpeak: 'cryo', breach: 'electro', infernal: 'pyro', citadel: 'electro' };
  const SHRINE_ROT = ['hydro', 'electro', 'pyro', 'cryo'];
  const AURA_TIME = 9.0;
  const REACT = {
    'electro+hydro': { key: 'electro_charged', label: 'ELECTRO-CHARGED', css: '#b98cff', color: 0xa070ff },
    'electro+pyro':  { key: 'overload',        label: 'OVERLOADED',      css: '#ff6fa0', color: 0xff4f8a },
    'cryo+electro':  { key: 'superconduct',    label: 'SUPERCONDUCT',    css: '#b8b8ff', color: 0x9aa8ff },
    'cryo+hydro':    { key: 'freeze',          label: 'FROZEN',          css: '#9cf2ff', color: 0x8fe8ff },
    'cryo+pyro':     { key: 'melt',            label: 'MELT',            css: '#ffc46b', color: 0xffb347 },
    'hydro+pyro':    { key: 'vaporize',        label: 'VAPORIZE',        css: '#ffd27a', color: 0xffc860 }
  };
  const reactionOf = (a, b) => REACT[[a, b].sort().join('+')];

  // Procedural element glyphs (shared canvas textures -> shared sprite materials)
  function makeIconTexture(el) {
    const S = 128, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    const col = ELEM[el].css;
    const halo = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    halo.addColorStop(0, col + 'aa'); halo.addColorStop(0.55, col + '33'); halo.addColorStop(1, col + '00');
    g.fillStyle = halo; g.fillRect(0, 0, S, S);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.lineCap = 'round';
    g.shadowColor = col; g.shadowBlur = 14;
    g.beginPath();
    if (el === 'pyro') {
      g.moveTo(64, 20); g.bezierCurveTo(88, 46, 96, 62, 90, 82); g.bezierCurveTo(84, 100, 70, 108, 64, 108);
      g.bezierCurveTo(44, 108, 34, 92, 38, 76); g.bezierCurveTo(42, 62, 54, 58, 52, 44);
      g.bezierCurveTo(60, 52, 64, 60, 62, 70); g.bezierCurveTo(70, 58, 70, 40, 64, 20); g.fill();
    } else if (el === 'hydro') {
      g.moveTo(64, 18); g.bezierCurveTo(78, 44, 96, 62, 96, 80); g.arc(64, 80, 32, 0, Math.PI, false);
      g.bezierCurveTo(32, 62, 50, 44, 64, 18); g.fill();
    } else if (el === 'electro') {
      g.moveTo(74, 14); g.lineTo(36, 70); g.lineTo(60, 70); g.lineTo(50, 114); g.lineTo(94, 52); g.lineTo(68, 52); g.closePath(); g.fill();
    } else {
      g.lineWidth = 8;
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI / 3;
        const dx = Math.cos(a) * 42, dy = Math.sin(a) * 42;
        g.moveTo(64 - dx, 64 - dy); g.lineTo(64 + dx, 64 + dy);
        for (const s of [-1, 1]) {
          const bx = 64 + dx * 0.62 * s, by = 64 + dy * 0.62 * s;
          const px = -Math.sin(a) * 12, py = Math.cos(a) * 12;
          g.moveTo(bx, by); g.lineTo(bx + dx * 0.25 * s + px, by + dy * 0.25 * s + py);
          g.moveTo(bx, by); g.lineTo(bx + dx * 0.25 * s - px, by + dy * 0.25 * s - py);
        }
      }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearFilter;
    return t;
  }

  // ---------------------------------------------------------------------------
  // Weapon trail ribbon (one pooled mesh per swinging hero)
  // ---------------------------------------------------------------------------
  const TRAIL_LIFE = 200;           // ms a trail point lives (0.2 s fade)
  const TRAIL_MAX_SAMPLES = 24;
  const TRAIL_SUB = 3;              // Catmull-Rom sub-steps between samples
  const TRAIL_MAX_VERTS = (TRAIL_MAX_SAMPLES - 1) * TRAIL_SUB + 1;
  const TRAIL_VERT = `
    #include <common>
    attribute float aAge;
    attribute float aSide;
    varying float vAge;
    varying float vSide;
    void main() {
      vAge = aAge; vSide = aSide;
      vec3 transformed = position;
      #include <project_vertex>
    }`;
  const TRAIL_FRAG = `
    uniform vec3 uColor;
    uniform float uAlpha;
    uniform float uTime;
    varying float vAge;
    varying float vSide;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float life = 1.0 - clamp(vAge, 0.0, 1.0);
      float n = vn(vec2(vAge * 9.0 - uTime * 8.0, vSide * 3.5));
      float erode = smoothstep(0.15 + vAge * 0.55, 0.85, n);
      float blade = smoothstep(0.76, 0.98, vSide);
      float body = mix(0.15, 1.0, smoothstep(0.0, 0.85, vSide)) * (0.45 + 0.55 * erode);
      float a = pow(max(1e-4, life), 1.45) * max(body, blade * 0.95) * uAlpha;
      // razor white-hot leading edge near tip, saturated elemental body inward
      vec3 col = mix(uColor * 1.15, vec3(1.0, 0.98, 0.92), blade * life * 0.9) * 2.1;
      gl_FragColor = vec4(col, a);
    }`;

  const BOLT_PTS = 15;
  const BOLT_VERT = `
    #include <common>
    attribute float aAlong;
    attribute float aAcross;
    varying float vAlong;
    varying float vAcross;
    void main() {
      vAlong = aAlong;
      vAcross = aAcross;
      vec3 transformed = position;
      #include <project_vertex>
    }`;
  const BOLT_FRAG = `
    uniform vec3 uColor;
    uniform float uAlpha;
    uniform float uFlicker;
    varying float vAlong;
    varying float vAcross;
    void main() {
      float d = abs(vAcross);
      float ends = sin(clamp(vAlong, 0.0, 1.0) * 3.14159265);
      float core = exp(-d * 6.5) * (0.65 + 0.35 * ends);
      float corona = exp(-d * 2.1) * (0.45 + 0.55 * ends);
      float a = clamp((core * 1.15 + corona * 0.8) * uAlpha * uFlicker, 0.0, 1.0);
      vec3 col = uColor * corona * 1.85 + vec3(0.96, 0.98, 1.0) * core * 2.25;
      gl_FragColor = vec4(col, a);
    }`;

  function catmull(p0, p1, p2, p3, t, out) {
    const t2 = t * t, t3 = t2 * t;
    out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    return out;
  }

  class WeaponTrail {
    constructor(scene) {
      const geo = new THREE.BufferGeometry();
      this.pos = new Float32Array(TRAIL_MAX_VERTS * 2 * 3);
      this.age = new Float32Array(TRAIL_MAX_VERTS * 2);
      const side = new Float32Array(TRAIL_MAX_VERTS * 2);
      for (let i = 0; i < TRAIL_MAX_VERTS; i++) { side[i * 2] = 0; side[i * 2 + 1] = 1; }
      const idx = [];
      for (let i = 0; i < TRAIL_MAX_VERTS - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c);
      }
      geo.setIndex(idx);
      this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
      this.ageAttr = new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', this.posAttr);
      geo.setAttribute('aAge', this.ageAttr);
      geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
      geo.setDrawRange(0, 0);
      this.uniforms = { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 1 }, uTime: { value: 0 } };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.uniforms, vertexShader: TRAIL_VERT, fragmentShader: (typeof window !== 'undefined' && window.CR_VFXKIT?.FX?.trail) || TRAIL_FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      });
      if (typeof window !== 'undefined' && window.CR_VFXKIT?.FX) Object.assign(mat, CR_VFXKIT.blend);
      this.mesh = new THREE.Mesh(geo, mat);
      this.mesh.frustumCulled = false;
      this.mesh.castShadow = false;
      this.mesh.renderOrder = 8;
      this.mesh.visible = false;
      scene.add(this.mesh);
      // ring buffer of samples
      this.samples = [];
      for (let i = 0; i < TRAIL_MAX_SAMPLES; i++) this.samples.push({ b: new THREE.Vector3(), t: new THREE.Vector3(), time: 0 });
      this.count = 0;
      this.owner = null;
      this._p = [new THREE.Vector3(), new THREE.Vector3()];
    }
    push(base, tip, now) {
      if (this.count === TRAIL_MAX_SAMPLES) { this.samples.push(this.samples.shift()); this.count--; }
      const s = this.samples[this.count++];
      s.b.copy(base); s.t.copy(tip); s.time = now;
    }
    rebuild(now) {
      // drop expired
      let drop = 0;
      while (drop < this.count && now - this.samples[drop].time > TRAIL_LIFE) drop++;
      if (drop) {
        for (let i = 0; i < drop; i++) this.samples.push(this.samples.shift());
        this.count -= drop;
      }
      if (this.count < 2) { this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); return false; }
      const S = this.samples, n = this.count;
      let v = 0;
      const P = this.pos, A = this.age;
      const write = (b, t, time) => {
        const o = v * 6;
        P[o] = b.x; P[o + 1] = b.y; P[o + 2] = b.z;
        P[o + 3] = t.x; P[o + 4] = t.y; P[o + 5] = t.z;
        const age = Math.min(1, (now - time) / TRAIL_LIFE);
        A[v * 2] = age; A[v * 2 + 1] = age;
        v++;
      };
      for (let i = 0; i < n - 1; i++) {
        const s0 = S[Math.max(0, i - 1)], s1 = S[i], s2 = S[i + 1], s3 = S[Math.min(n - 1, i + 2)];
        for (let k = 0; k < TRAIL_SUB; k++) {
          const u = k / TRAIL_SUB;
          catmull(s0.b, s1.b, s2.b, s3.b, u, this._p[0]);
          catmull(s0.t, s1.t, s2.t, s3.t, u, this._p[1]);
          write(this._p[0], this._p[1], s1.time + (s2.time - s1.time) * u);
        }
      }
      write(S[n - 1].b, S[n - 1].t, S[n - 1].time);
      this.posAttr.updateRange.count = v * 6;
      this.ageAttr.updateRange.count = v * 2;
      this.posAttr.needsUpdate = true;
      this.ageAttr.needsUpdate = true;
      this.mesh.geometry.setDrawRange(0, (v - 1) * 6);
      this.mesh.visible = true;
      return true;
    }
    reset() { this.count = 0; this.mesh.visible = false; this.owner = this.holder = null; }
  }

  // ---------------------------------------------------------------------------
  // Shrine shaders (include <common> so the global terrain hook lifts them)
  // ---------------------------------------------------------------------------
  const FX_VERT = `
    #include <common>
    varying vec2 vUv;
    varying vec3 vLocal;
    void main() {
      vUv = uv; vLocal = position;
      vec3 transformed = position;
      #include <project_vertex>
    }`;
  const BEAM_FRAG = `
    uniform float uTime; uniform float uOn; uniform float uFlare; uniform vec3 uColor;
    varying vec2 vUv;
    void main() {
      float h = vUv.y;                                     // 0 bottom -> 1 top
      float streak = 0.55 + 0.45 * sin(vUv.x * 37.699112 + h * 18.0 - uTime * 3.0);
      float fade = (1.0 - smoothstep(0.0, 1.0, h)) * smoothstep(0.0, 0.02, h);
      float a = fade * mix(0.07, 0.29, uOn) * streak + uFlare * fade * 0.55;
      gl_FragColor = vec4(uColor * (1.2 + uFlare * 2.5), a);
    }`;
  const RING_FRAG = `
    uniform float uTime; uniform float uOn; uniform vec3 uColor; uniform vec3 uAccent;
    varying vec2 vUv; varying vec3 vLocal;
    void main() {
      float r = length(vLocal.xz);                         // metres from the shrine
      float band = smoothstep(0.08, 0.0, abs(r - 3.4)) * 0.9;
      float pulse = fract(uTime * 0.45);
      float wave = smoothstep(0.35, 0.0, abs(r - pulse * 3.6)) * (1.0 - pulse);
      float inner = smoothstep(3.4, 0.0, r) * 0.08;
      float a = (band + wave * 0.8 + inner) * mix(0.35, 1.0, uOn);
      vec3 col = mix(uColor, uAccent, wave * 0.6);
      gl_FragColor = vec4(col * 1.4, a);
    }`;
  const RUNE_FRAG = `
    uniform float uOn; uniform vec3 uColor; uniform sampler2D uRunes;
    varying vec2 vUv;
    void main() {
      float m = texture2D(uRunes, vUv).a;
      gl_FragColor = vec4(uColor * (1.0 + uOn * 1.4), m * mix(0.25, 0.95, uOn));
    }`;

  function makeRuneTexture() {
    const S = 512, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.translate(S / 2, S / 2);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, 236, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 176, 0, Math.PI * 2); g.stroke();
    const rng = (window.ChronoWorld && window.ChronoWorld.mulberry32) ? window.ChronoWorld.mulberry32(31337) : Math.random;
    const N = 16;
    g.lineWidth = 7;
    for (let i = 0; i < N; i++) {
      g.save();
      g.rotate(i / N * Math.PI * 2);
      g.translate(0, -206);
      g.beginPath();
      // procedural rune: 3-4 strokes on a small grid
      const strokes = 3 + Math.floor(rng() * 2);
      for (let s = 0; s < strokes; s++) {
        const x0 = (Math.floor(rng() * 3) - 1) * 9, y0 = (Math.floor(rng() * 3) - 1) * 12;
        const x1 = (Math.floor(rng() * 3) - 1) * 9, y1 = (Math.floor(rng() * 3) - 1) * 12;
        g.moveTo(x0, y0); g.lineTo(x1 === x0 && y1 === y0 ? x1 + 9 : x1, y1);
      }
      g.stroke();
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  // ---------------------------------------------------------------------------
  // Game integration
  // ---------------------------------------------------------------------------
  ChronoRiftCoOpGame.splitWorldInit?.('scenery');
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld,
    updateMMOWorld: GP.updateMMOWorld,
    applyDamageToMonster: GP.applyDamageToMonster,
    useSkill: GP.useSkill,
    bossHit: GP.bossHit
  };
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _proj = new THREE.Vector3();
  const _inv = new THREE.Matrix4();

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      this.initCombatFX();
    },

    initCombatFX() {
      // ---- damage popups: CSS + pooled nodes ----
      if (!document.getElementById('cfx-style')) {
        const st = document.createElement('style');
        st.id = 'cfx-style';
        st.textContent = `
          .dmg-pop { position: absolute; left: 0; top: 0; font-family: 'Cinzel', serif; font-weight: 700;
            white-space: nowrap; pointer-events: none; will-change: transform, opacity; opacity: 0;
            letter-spacing: 0.5px; line-height: 1; }
          .dmg-pop small { display: block; font-size: 0.55em; letter-spacing: 1.5px; margin-bottom: 2px; text-align: center; }`;
        document.head.appendChild(st);
      }
      this._popLayer = document.getElementById('floating-combat-text') || document.body;
      this._pops = [];
      const POOL = isTouch ? 36 : 56;
      for (let i = 0; i < POOL; i++) {
        const el = document.createElement('div');
        el.className = 'dmg-pop';
        el.style.display = 'none';
        this._popLayer.appendChild(el);
        this._pops.push({ el, active: false, t: 0, life: 1, wx: 0, wy: 0, wz: 0, dx: 0, rise: 50, size: 16, born: 0 });
      }
      // ---- element icons (4 shared sprite materials) ----
      this._elemMats = {};
      Object.keys(ELEM).forEach((k) => {
        this._elemMats[k] = new THREE.SpriteMaterial({ map: makeIconTexture(k), transparent: true, depthWrite: false, depthTest: false });
        this._elemMats[k].defines = { CR_GROUNDED_SPRITE: 1 };
      });
      this._elemTick = 0;
      // ---- weapon trails (pool of 6) ----
      this._trails = [];
      for (let i = 0; i < 6; i++) this._trails.push(new WeaponTrail(this.scene));
      // ---- lightning bolts (pool of 14 crossed-ribbon meshes) ----
      this._arcs = [];
      const alongAttr = new Float32Array(BOLT_PTS * 4);
      const acrossAttr = new Float32Array(BOLT_PTS * 4);
      const boltIdx = [];
      for (let i = 0; i < BOLT_PTS; i++) {
        const al = i / (BOLT_PTS - 1);
        const o = i * 4;
        alongAttr[o] = alongAttr[o + 1] = alongAttr[o + 2] = alongAttr[o + 3] = al;
        acrossAttr[o] = -1; acrossAttr[o + 1] = 1;
        acrossAttr[o + 2] = -1; acrossAttr[o + 3] = 1;
        if (i < BOLT_PTS - 1) {
          boltIdx.push(o, o + 1, o + 4, o + 1, o + 5, o + 4);
          boltIdx.push(o + 2, o + 3, o + 6, o + 3, o + 7, o + 6);
        }
      }
      const sharedAlong = new THREE.BufferAttribute(alongAttr, 1);
      const sharedAcross = new THREE.BufferAttribute(acrossAttr, 1);
      for (let i = 0; i < 14; i++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BOLT_PTS * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aAlong', sharedAlong);
        g.setAttribute('aAcross', sharedAcross);
        g.setIndex(boltIdx);
        const u = { uColor: { value: new THREE.Color(0xd2a8ff) }, uAlpha: { value: 1 }, uFlicker: { value: 1 } };
        const mat = new THREE.ShaderMaterial({
          uniforms: u, vertexShader: BOLT_VERT, fragmentShader: window.CR_VFXKIT?.FX?.bolt || BOLT_FRAG,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        if (typeof window !== 'undefined' && window.CR_VFXKIT?.FX) Object.assign(mat, CR_VFXKIT.blend);
        const mesh = new THREE.Mesh(g, mat);
        mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 14;
        this.scene.add(mesh);
        this._arcs.push({
          mesh, uniforms: u, t: 0, dur: 0.28, rejittered: false,
          a: new THREE.Vector3(), b: new THREE.Vector3(), ay: 1.2, by: 1.2, width: 0.14
        });
      }
      this._lastImpactAt = 0;
    },

    // =====================================================================
    // 5) Impact: hit-stop + trauma shake
    // =====================================================================
    triggerImpact(shake = 0.3, freeze = 0.04) {
      this.screenShake = Math.min(1.0, Math.max(this.screenShake || 0, shake));
      const now = performance.now();
      // throttle the freeze: multi-hit skills would otherwise stutter
      if (freeze > 0 && now - (this._lastImpactAt || 0) > 120) {
        this._lastImpactAt = now;
        this.hitStopTimer = Math.max(this.hitStopTimer || 0, freeze);
      }
    },

    // Smooth (noise-based) camera shake with a little roll; applied AFTER the
    // camera's own smoothing so it isn't damped away.
    applyCameraShake(dt) {
      const tr = this.screenShake || 0;
      if (tr <= 0) return;
      this._shakeT = (this._shakeT || 0) + dt * 32;
      const t = this._shakeT;
      const n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.31 + b * 1.7) * 0.4;
      const k = tr * tr;                                    // trauma^2: small hits stay subtle
      const cam = this.camera;
      _v.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(n(1.0, 0.3) * k * 0.42);
      _v2.set(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(n(1.13, 2.1) * k * 0.32);
      cam.position.add(_v).add(_v2);
      cam.rotateZ(n(0.87, 4.2) * k * 0.03);
      this.screenShake = Math.max(0, tr - dt * 2.0);
    },

    bossHit(m, mult, label) {
      const dodging = this.player.dodgeTimer > 0;
      const r = orig.bossHit.call(this, m, mult, label);
      if (!dodging) this.triggerImpact(0.5, 0.04);
      return r;
    },

    // =====================================================================
    // 1) Floating damage numbers
    // =====================================================================
    // Use an inactive pooled node during the covered startup to rasterize
    // the digit atlas and glow. Never enqueue a damage event or enter combat.
    warmDamageDigits() {
      const node = this._pops?.[0]?.el;
      if (!node || this._pops[0].active) return;
      const sample = node.cloneNode(false);
      sample.setAttribute('aria-hidden','true');
      sample.textContent = '0123456789';
      sample.style.cssText = 'display:block;opacity:.005;top:50%;left:40%;font-size:15px';
      sample.style.textShadow = this.damageShadow('#ffffff');
      this._popLayer.appendChild(sample);
      requestAnimationFrame(() => requestAnimationFrame(() => sample.remove()));
    },
    damageShadow(glow) {
      return `0 1px 2px #000, 0 2px 5px #000, 0 0 13px ${glow}`;
    },
    spawnFloatingText(worldPos, text, color = '#ffe599', size = 16) {
      if (!this._pops) return;
      const ctx = this._dmgCtx;
      const s = String(text);
      const m = /^(\d+)( CRIT!)?$/.exec(s);
      let html, glow, textCol, sz = size, life = 0.95, rise = 54, labelWidth = 0;
      if (m && ctx) {
        const el = ctx.element ? ELEM[ctx.element] : null;
        const crit = !!m[2];
        glow = el ? el.css : (crit ? '#ffb030' : '#ffffff');
        textCol = crit ? (el ? el.text : '#ffe08a') : (el ? el.text : '#ffffff');
        sz = (crit ? 31 : 20) * (ctx.reaction ? 1.15 : 1);                 // big and readable, crits bigger still
        html = m[1] + (crit ? '<span style="font-size:0.6em"> ✦</span>' : '');
        let showLabel = !!ctx.reaction;
        if (this.inCove?.()) sz *= .75;
        if (this._heavyHitCtx) sz *= 1.2;
        // Every hit has a number. A chain only needs one reaction name.
        if (ctx.reaction) {
          const now = performance.now(), label = ctx.reaction.label;
          const shown = this._reactionTimes ||= new Map();
          if (now - shown.get(label) < 550) showLabel = false;
          else {
            shown.set(label, now);
            labelWidth = label.length * .28;
          }
        }
        if (showLabel) html = `<small style="color:${ctx.reaction.css}">${ctx.reaction.label}</small>` + html;
        life = crit ? 1.15 : 0.95;
        rise = crit ? 70 : 54;
      } else if (/^-\d+$/.test(s)) {                     // damage taken by the hero
        glow = '#ff2a4a'; textCol = '#ffb3be'; sz = 19; html = s; rise = 46;
      } else {
        glow = color; textCol = color; html = s.replace(/[<>&]/g, ''); life = 1.25; rise = 60; sz = size;
      }
      // recycle: free node, else the oldest
      const born = performance.now();
      let p = null, oldest = null, nearby = 0;
      for (let i = 0; i < this._pops.length; i++) {
        const q = this._pops[i];
        if (!q.active) { p ||= q; continue; }
        if (born - q.born <= 260 && Math.abs(q.wx - worldPos.x) < 1.3 && Math.abs(q.wz - worldPos.z) < 1.3) nearby++;
        if (!oldest || q.born < oldest.born) oldest = q;
      }
      p = p || oldest;
      p.active = true; p.t = 0; p.life = life; p.rise = rise; p.born = born;
      p.wx = worldPos.x; p.wz = worldPos.z;
      p.wy = (worldPos.y || 0) + 1.9 + (this.terrainVisualHeight ? this.terrainVisualHeight(worldPos.x, worldPos.z) : 0);
      p.dx = (Math.random() - 0.5) * 44;
      p.ox = (Math.random() - 0.5) * 22;
      if (nearby) {
        p.wy += .45 * Math.min(nearby, 4);
        p.ox = (nearby % 2 ? -1 : 1) * sz * .7;
        p.dx = p.ox * .6;
      }
      p.size = sz;
      p.partBreak = s.endsWith(' BROKEN!') && !!this._op?.boss;
      // Estimate the widest line without forcing a layout on every hit.
      p.halfWidth = Math.max(2, s.length * 0.4, labelWidth) * sz;
      const e = p.el;
      if (html.includes('<')) e.innerHTML = html;
      else e.textContent = html;
      e.style.fontSize = p.size + 'px';
      e.style.color = textCol;
      e.style.textShadow = this.damageShadow(glow);
      e.style.display = 'block';
      this.updateDamagePopup(p, 0);
    },

    updateDamagePopup(p, dt) {
      p.t += dt;
      if (p.t >= p.life) { p.active = false; p.el.style.display = 'none'; return; }
      _proj.set(p.wx, p.wy, p.wz).project(this.camera);
      if (_proj.z > 1) { p.el.style.opacity = '0'; return; }
      let x = (_proj.x * 0.5 + 0.5) * window.innerWidth + p.ox;
      const y = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
      const t = p.t;
      // springy bounce: fast pop upward, overshoot, settle, then drift
      const k = Math.min(1, t / 0.38);
      const up = p.rise * (1 - Math.pow(1 - k, 3)) + Math.max(0, t - 0.38) * 26;
      const bob = Math.exp(-t * 9) * Math.sin(t * 22) * 7;
      const sc = t < 0.07 ? 0.5 + (t / 0.07) * 1.05 : 1 + 0.55 * Math.exp(-(t - 0.07) * 13) * Math.cos((t - 0.07) * 24);
      const op = t > p.life - 0.3 ? (p.life - t) / 0.3 : 1;
      x += p.dx * k;
      {
        const edge = Math.min(window.innerWidth / 2, p.halfWidth * sc + 6);
        if (x < -edge || x > window.innerWidth + edge) { p.el.style.opacity = '0'; return; }
        x = Math.max(edge, Math.min(window.innerWidth - edge, x));
      }
      // Climbing part-break callouts used to cross the title and health bar.
      const top = p.partBreak ? Math.min(198, window.innerHeight * .31) : -Infinity;
      p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${Math.max(top, y - up - bob).toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      p.el.style.opacity = op.toFixed(2);
    },

    // =====================================================================
    // 2) Elements & reactions
    // =====================================================================
    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      if (ent && ent.classId) {
        const tbl = SKILL_ELEM[ent.classId] || SKILL_ELEM.vanguard;
        let el = tbl[slot] || null;
        if (slot === 1 && ent === this.player && this.player._infusion && this.player._infusion.until > performance.now()) el = this.player._infusion.el;
        ent._elemCast = { el, t: performance.now() };
      }
      return orig.useSkill.apply(this, arguments);
    },

    elementForHit(attacker, opts) {
      if (opts && opts.element !== undefined) return opts.element;
      const ent = attacker || this.player;
      const c = ent && ent._elemCast;
      if (c && performance.now() - c.t < 2600) return c.el;
      if (ent && ent.classId) {
        if (ent === this.player && this.player._infusion && this.player._infusion.until > performance.now()) return this.player._infusion.el;
        return (SKILL_ELEM[ent.classId] || {})[1] || null;
      }
      return null;
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts) {
      if (!mob || mob.dead || fromNetwork || this._inReaction || !this._pops) {
        return orig.applyDamageToMonster.apply(this, arguments);
      }
      const el = this.elementForHit(attacker, opts);
      let reaction = null, mult = 1;
      const now = performance.now();
      const aura = mob._elAura && mob._elAura.until > now ? mob._elAura.el : null;
      if (el && aura && aura !== el) {
        reaction = reactionOf(aura, el);
        if (reaction.key === 'melt') mult = el === 'pyro' ? 2.0 : 1.5;
        else if (reaction.key === 'vaporize') mult = el === 'hydro' ? 2.0 : 1.5;
        this.setMobAura(mob, null);
      } else if (el) {
        this.setMobAura(mob, el);
      }
      if (mob._shredUntil && mob._shredUntil > now) mult *= 1.25;
      const args = Array.prototype.slice.call(arguments);
      args[1] = Math.max(1, Math.round(baseDmg * mult));
      if (reaction && (reaction.key === 'melt' || reaction.key === 'vaporize')) args[2] = true; // amplified = heavy hit
      this._dmgCtx = { element: el, reaction };
      try { orig.applyDamageToMonster.apply(this, args); } finally { this._dmgCtx = null; }
      if (reaction) this.triggerReaction(reaction, mob, el, aura, baseDmg, attacker);
      return undefined;
    },

    setMobAura(mob, el) {
      if (!el) {
        mob._elAura = null;
        if (mob._elIcon) mob._elIcon.visible = false;
        return;
      }
      mob._elAura = { el, until: performance.now() + AURA_TIME * 1000 };
      if (!mob.meshRoot) return;
      if (!mob._elIcon) {
        const sp = new THREE.Sprite(this._elemMats[el]);
        sp.scale.setScalar(0.85);
        sp.renderOrder = 12;
        mob.meshRoot.add(sp);
        mob._elIcon = sp;
      }
      mob._elIcon.material = this._elemMats[el];
      mob._elIcon.position.set(0, mob.plateY !== undefined ? mob.plateY + 0.75 : (mob.desiredHeight || 2) + 1.35 + (mob.hover || 0), 0);
      mob._elIcon.visible = true;
      mob._elIcon.userData.born = performance.now();
    },

    triggerReaction(R, mob, el, aura, baseDmg, attacker) {
      const pos = mob.pos;
      const nearby = (r) => this.monsters.filter(m => !m.dead && m !== mob && m.pos.distanceToSquared(pos) < r * r);
      const hitOthers = (list, dmg, heavy) => {
        this._inReaction = true;
        try {
          list.forEach((m) => {
            this._dmgCtx = { element: null, reaction: R };
            this.applyDamageToMonster(m, dmg, heavy, attacker, false, null, { noKnockback: !heavy });
          });
        } finally { this._inReaction = false; this._dmgCtx = null; }
      };
      // shared burst: two-tone ground shockwave + hit flash
      this.spawnShockwaveRing(pos, 5.2, R.color, 0.42);
      this.spawnShockwaveRing(pos, 3.4, ELEM[el].color, 0.30);
      if (this.vfxFlash) this.vfxFlash(_v.set(pos.x, (pos.y || 0) + 1.05, pos.z), 3.0, R.color, 0xffffff, 0.22);
      else this.spawnHitSparks(pos, new THREE.Vector3(0, 1, 0), R.color, 18);
      if (!this.audio?.playReaction?.(R.key) && this.audio?.playSample) this.audio.playSample(R.key === 'freeze' || R.key === 'superconduct' ? 'ice_freeze' : (R.key === 'overload' ? 'fire_impact' : 'chime'), 1.0, 0.55);
      const dmg = Math.max(1, Math.round(baseDmg * 0.8));
      switch (R.key) {
        case 'electro_charged': {
          const chain = nearby(7).sort((a, b) => a.pos.distanceToSquared(pos) - b.pos.distanceToSquared(pos)).slice(0, 3);
          let from = pos;
          chain.forEach((m) => { this.spawnLightningArc(from, m.pos, 0xc080ff, { width: 0.16 }); from = m.pos; });
          this.spawnLightningArc(pos, _v.copy(pos).add(new THREE.Vector3(0, 3.4, 0)), 0x88f4ff, { width: 0.15, by: 0.2 });
          if (this.vfxShock) this.vfxShock(pos, 4.6, 1.4, 0xc070ff, 0x88f4ff, { dur: 0.36 });
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 1.0, pos.z), 28, { cols: [0xc070ff, 0x88f4ff, 0xffffff], speed: [7, 16], life: [0.18, 0.42], grav: 6, width: 0.055 });
          if (this.vfxLight) this.vfxLight(pos, 9, 0xb878ff, 1.4, 0.35);
          hitOthers(chain, Math.round(baseDmg * 0.6), false);
          mob.stunTimer = Math.max(mob.stunTimer || 0, 0.6);
          this.triggerImpact(0.32, 0.04);
          break;
        }
        case 'overload':
          hitOthers(nearby(4.8), dmg, true);
          if (this.vfxShock) this.vfxShock(pos, 5.4, 2.2, 0xff5a1a, 0xfff0a0, { dur: 0.46 });
          if (this.vfxRune) this.vfxRune(pos, 4.8, 0xff6a2a, 0xffe08a, 0.65);
          if (this.vfxFlash) this.vfxFlash(_v.set(pos.x, (pos.y || 0) + 1.1, pos.z), 4.2, 0xff6a3d, 0xffffff, 0.28);
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 0.5, pos.z), 46, { dir: new THREE.Vector3(0, 1, 0), cone: 0.15, cols: [0xff5a1a, 0xffaa33, 0xffffff], speed: [8, 19], life: [0.28, 0.62], grav: 11, width: 0.065, jitter: 0.7 });
          if (this.vfxLight) this.vfxLight(pos, 12, 0xff5a1a, 1.7, 0.45);
          this.triggerImpact(0.55, 0.05);
          break;
        case 'superconduct':
          [mob].concat(nearby(4.5)).forEach(m => { m._shredUntil = performance.now() + 8000; });
          hitOthers(nearby(4.5), Math.round(baseDmg * 0.5), false);
          if (this.vfxShock) this.vfxShock(pos, 4.8, 1.3, 0x88d8ff, 0xe0b0ff, { dur: 0.45 });
          if (this.vfxRune) this.vfxRune(pos, 4.5, 0x9cf2ff, 0xd8a8ff, 0.85);
          this.spawnLightningArc(pos, _v.copy(pos).add(new THREE.Vector3(2.2, 0.4, 1.4)), 0xd0a0ff, { width: 0.11, isBranch: true });
          this.spawnLightningArc(pos, _v.copy(pos).add(new THREE.Vector3(-1.9, 0.6, -1.6)), 0x9cf2ff, { width: 0.11, isBranch: true });
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 0.9, pos.z), 26, { cols: [0x9cf2ff, 0xe0b0ff, 0xffffff], speed: [4, 11], life: [0.35, 0.72], grav: 1.8, drag: 4.5, width: 0.05 });
          if (this.vfxLight) this.vfxLight(pos, 9, 0x88d8ff, 1.3, 0.4);
          this.triggerImpact(0.3, 0.04);
          break;
        case 'freeze': {
          const targets = [mob].concat(nearby(2.5));
          targets.forEach((m) => {
            const st = m.isBoss ? 0.9 : 2.6;
            m.stunTimer = Math.max(m.stunTimer || 0, st);
            if (this.spawnFrostCrystalStasis) this.spawnFrostCrystalStasis(m, m.isBoss ? 0.9 : 2.5);
          });
          if (this.vfxFlash) this.vfxFlash(_v.set(pos.x, (pos.y || 0) + 1.0, pos.z), 3.0, 0x9cf2ff, 0xffffff, 0.26);
          if (this.vfxRune) this.vfxRune(pos, 2.8, 0x9cf2ff, 0xffffff, 0.8);
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 0.5, pos.z), 24, { dir: new THREE.Vector3(0, 1, 0), cone: 0.2, cols: [0xffffff, 0x9cf2ff, 0x58d8ff], speed: [5, 13], life: [0.28, 0.6], grav: 8, width: 0.055 });
          this.spawnShockwaveRing(pos, 2.4, 0xdffcff, 0.6);
          this.triggerImpact(0.28, 0.04);
          break;
        }
        case 'melt':
          if (this.vfxFlash) this.vfxFlash(_v.set(pos.x, (pos.y || 0) + 1.2, pos.z), 3.8, 0xffaa44, 0xffffff, 0.26);
          if (this.vfxShock) this.vfxShock(pos, 3.4, 1.6, 0xff8833, 0xe8f8ff, { dur: 0.34 });
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 0.9, pos.z), 30, { cols: [0xff9a3d, 0xffd56b, 0xe0f8ff], speed: [5, 14], life: [0.26, 0.58], grav: -1.2, drag: 3.8, width: 0.06 });
          if (this.vfxLight) this.vfxLight(pos, 9, 0xff9a3d, 1.4, 0.35);
          this.triggerImpact(0.4, 0.04);
          break;
        default: // vaporize: boiling hydro-steam eruption
          if (this.vfxPillar) this.vfxPillar(pos, 4.8, 0.85, 0x52ccff, 0xffffff, 0);
          if (this.vfxFlash) this.vfxFlash(_v.set(pos.x, (pos.y || 0) + 1.1, pos.z), 3.4, 0x52ccff, 0xffffff, 0.24);
          if (this.vfxSparks) this.vfxSparks(_v.set(pos.x, (pos.y || 0) + 0.7, pos.z), 32, { dir: new THREE.Vector3(0, 1, 0), cone: 0.1, cols: [0x52ccff, 0xd8f8ff, 0xffffff], speed: [4, 12], life: [0.3, 0.65], grav: -2.2, drag: 3.6, width: 0.06 });
          if (this.vfxLight) this.vfxLight(pos, 9, 0x52ccff, 1.35, 0.35);
          this.triggerImpact(0.4, 0.04);
      }
    },

    _fillBoltSlot(slot) {
      const a = slot.a, b = slot.b;
      const pts = slot._pts || (slot._pts = Array.from({ length: BOLT_PTS }, () => new THREE.Vector3()));
      const ax = a.x, ay = (a.y || 0) + slot.ay, az = a.z;
      const bx = b.x, by = (b.y || 0) + slot.by, bz = b.z;
      for (let i = 0; i < BOLT_PTS; i++) {
        const k = i / (BOLT_PTS - 1);
        const jit = (i === 0 || i === BOLT_PTS - 1) ? 0 : 0.62 * Math.sin(k * Math.PI);
        pts[i].set(
          ax + (bx - ax) * k + (Math.random() - 0.5) * jit,
          ay + (by - ay) * k + (Math.random() - 0.5) * jit * 0.75,
          az + (bz - az) * k + (Math.random() - 0.5) * jit
        );
      }
      const arr = slot.mesh.geometry.attributes.position.array;
      const wBase = slot.width || 0.14;
      for (let i = 0; i < BOLT_PTS; i++) {
        const k = i / (BOLT_PTS - 1);
        const hw = wBase * (0.42 + 0.58 * Math.sin(k * Math.PI));
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(BOLT_PTS - 1, i + 1)];
        _v.copy(pNext).sub(pPrev);
        if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); else _v.normalize();
        // horizontal perp A
        _v2.set(-_v.z, 0, _v.x);
        if (_v2.lengthSq() < 1e-4) _v2.set(1, 0, 0); else _v2.normalize();
        // orthogonal perp B
        const bxv = _v.y * _v2.z - _v.z * _v2.y;
        const byv = _v.z * _v2.x - _v.x * _v2.z;
        const bzv = _v.x * _v2.y - _v.y * _v2.x;
        const bl = Math.hypot(bxv, byv, bzv) || 1;
        const px = pts[i].x, py = pts[i].y, pz = pts[i].z;
        const axx = _v2.x * hw, axy = _v2.y * hw, axz = _v2.z * hw;
        const bxx = (bxv / bl) * hw, bxy = (byv / bl) * hw, bxz = (bzv / bl) * hw;
        const o = i * 12;
        arr[o]     = px - axx; arr[o + 1]  = py - axy; arr[o + 2]  = pz - axz;
        arr[o + 3] = px + axx; arr[o + 4]  = py + axy; arr[o + 5]  = pz + axz;
        arr[o + 6] = px - bxx; arr[o + 7]  = py - bxy; arr[o + 8]  = pz - bxz;
        arr[o + 9] = px + bxx; arr[o + 10] = py + bxy; arr[o + 11] = pz + bxz;
      }
      slot.mesh.geometry.attributes.position.needsUpdate = true;
      return pts;
    },

    spawnLightningArc(a, b, color = 0xc9a0ff, opts = {}) {
      if (!this._arcs || !this._arcs.length) return;
      const slot = this._arcs.find(s => !s.mesh.visible) || this._arcs.reduce((p, c) => (c.t < p.t ? c : p), this._arcs[0]);
      slot.a.copy(a); slot.b.copy(b);
      slot.ay = opts.ay !== undefined ? opts.ay : 1.2;
      slot.by = opts.by !== undefined ? opts.by : 1.2;
      slot.width = opts.width || 0.14;
      slot.dur = (opts.dur || 0.28) * (window.CR_VFXKIT?.FX ? 1.5 : 1);
      slot.t = slot.dur;
      slot.rejittered = false;
      slot.uniforms.uColor.value.setHex(color);
      slot.uniforms.uAlpha.value = 1;
      slot.uniforms.uFlicker.value = 1;
      const pts = this._fillBoltSlot(slot);
      slot.mesh.visible = true;
      if (!opts.isBranch) {
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist > 2.2) {
          const branches = dist > 4.2 ? 2 : 1;
          for (let br = 0; br < branches; br++) {
            const idx = 4 + Math.floor(Math.random() * 6);
            const mid = pts[idx];
            const ang = Math.random() * Math.PI * 2;
            const len = 1.1 + Math.random() * 1.2;
            const bA = new THREE.Vector3(mid.x, mid.y, mid.z);
            const bB = new THREE.Vector3(mid.x + Math.cos(ang) * len, Math.max(0.2, mid.y + (Math.random() - 0.5) * 1.1), mid.z + Math.sin(ang) * len);
            this.spawnLightningArc(bA, bB, color, { width: slot.width * 0.58, dur: slot.dur * 0.72, ay: 0, by: 0, isBranch: true });
          }
        }
      }
    },

    updateElements(dt) {
      const now = performance.now();
      // lakes soak enemies (Hydro) — checked twice a second
      this._elemTick += dt;
      const soak = this._elemTick > 0.5;
      if (soak) this._elemTick = 0;
      // Use the same terrain (including Cove overrides) as movement. The
      // standalone height helper constructs a second world on the first imp.
      const wg = this.worldGen;
      const getDepth = wg?.waterDepth || window.ChronoWorld?.getWaterDepth;
      const p = this.player.pos;
      const ms = this.monsters;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        const ic = m._elIcon;
        if (m._elAura && (m.dead || m._elAura.until < now)) { m._elAura = null; if (ic) ic.visible = false; }
        else if (ic && ic.visible) {
          const age = (now - (ic.userData.born || now)) / 1000;
          const left = (m._elAura.until - now) / 1000;
          ic.scale.setScalar((window.CR_IMPACT ? 0.4 : 0.85) * (age < 0.15 ? 0.6 + age / 0.15 * 0.6 : 1 + 0.06 * Math.sin(age * 6)));
          ic.material.opacity = left < 1.5 ? 0.35 + 0.65 * Math.abs(Math.sin(left * 9)) : 1;
        }
        if (soak && getDepth && !m.dead && (!m._elAura || m._elAura.el === 'hydro')) {
          const dx = m.pos.x - p.x, dz = m.pos.z - p.z;
          if (dx * dx + dz * dz < 3600 && getDepth.call(wg, m.pos.x, m.pos.z) > 0.15) this.setMobAura(m, 'hydro');
        }
      }
      // lightning bolts flicker out + mid-life jagged re-jitter
      for (let i = 0; i < this._arcs.length; i++) {
        const s = this._arcs[i];
        if (!s.mesh.visible) continue;
        s.t -= dt;
        if (s.t <= 0) { s.mesh.visible = false; continue; }
        if (!s.rejittered && s.t < s.dur * 0.55) {
          s.rejittered = true;
          this._fillBoltSlot(s);
        }
        if (window.CR_VFXKIT?.FX) {
          // strike, a gap, a second strike down the same path, then only the after-image
          const q = 1 - s.t / s.dur;
          s.uniforms.uAlpha.value = q < .16 ? 1 : q < .27 ? .5 : q < .42 ? .92 : .55 * (1 - (q - .42) / .58);
          s.uniforms.uFlicker.value = 1;
        } else {
        s.uniforms.uAlpha.value = Math.min(1, s.t / (s.dur * 0.45));
        s.uniforms.uFlicker.value = 0.72 + Math.random() * 0.45;
        }
      }
      // the hero's own infusion icon
      const inf = this.player._infusion;
      if (inf && inf.until > now && this.player.meshRoot) {
        if (!this._infIcon) {
          this._infIcon = new THREE.Sprite(this._elemMats[inf.el]);
          this._infIcon.renderOrder = 12;
          this.player.meshRoot.add(this._infIcon);
        }
        if (this._infIcon.parent !== this.player.meshRoot) this.player.meshRoot.add(this._infIcon);
        this._infIcon.material = this._elemMats[inf.el];
        this._infIcon.visible = true;
        this._infIcon.position.set(0, 3.05, 0);
        this._infIcon.scale.setScalar(0.62 + 0.04 * Math.sin(now * 0.006));
      } else if (this._infIcon) this._infIcon.visible = false;
    },

    // =====================================================================
    // 3) Weapon trails
    // =====================================================================
    // Called after the cooldown/ultimate checks, once per accepted cast.
    beginSwingTrail(ent, slot) {
      const guard = ent.classId === 'vanguard' && (slot === 4 ||
        (slot === 3 && /shield/i.test(ent.offhandId || '')));
      ent._swingSerial = (ent._swingSerial || 0) + 1;
      ent._swingUntil = guard || ent.classId === 'ranger' || (slot === 1 && ent.classId === 'arcanist') ? 0 :   // the staff throws a crescent; no flat sheet behind it
        performance.now() + (slot === 1 ? (ent.frenzyTimer > 0 ? 270 : 340) : slot === 5 ? 900 : 620);
    },

    findTrailHolder(ent) {
      if (!ent.meshRoot) return null;
      let best = null;
      ent.meshRoot.traverse((o) => {
        if (best || !o.userData || !o.userData.isAttachedWeapon) return;
        const id = String(o.userData.weaponId || '');
        if (/shield|bow|arrow/i.test(id)) return;
        best = o;
      });
      if (!best) return null;
      // holder-space extent of the weapon -> base/tip points along its long axis
      if (best.userData.trailTip && best.userData.trailBase) return best;
      best.updateWorldMatrix(true, true);
      const local = new THREE.Matrix4();
      _inv.copy(best.matrixWorld).invert();
      const box = new THREE.Box3(), tmp = new THREE.Box3();
      best.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmp.copy(o.geometry.boundingBox).applyMatrix4(local.multiplyMatrices(_inv, o.matrixWorld));
        box.union(tmp);
      });
      if (box.isEmpty()) return null;
      const size = box.getSize(new THREE.Vector3());
      const axis = size.x >= size.y && size.x >= size.z ? 'x' : (size.y >= size.z ? 'y' : 'z');
      const c = box.getCenter(new THREE.Vector3());
      const e0 = c.clone(), e1 = c.clone();
      e0[axis] = box.min[axis]; e1[axis] = box.max[axis];
      const tip = e0.lengthSq() > e1.lengthSq() ? e0 : e1;
      const grip = tip === e0 ? e1 : e0;
      best.userData.trailTip = tip;
      best.userData.trailBase = grip.clone().lerp(tip, 0.3);
      return best;
    },

    updateWeaponTrails() {
      const now = performance.now();
      const ents = this._trailActors || (this._trailActors = []);
      ents.length = 0;
      ents.push(this.player);
      for (let i = 0; i < this.aiAllies.length; i++) ents.push(this.aiAllies[i]);
      if (this.remotePeers) this.remotePeers.forEach(p => ents.push(p));
      const p0 = this.player.pos;
      for (let i = 0; i < ents.length; i++) {
        const ent = ents[i];
        if (!ent || !(ent._swingUntil > now) || !ent.meshRoot || !ent.meshRoot.visible) continue;
        if (ent !== this.player && ent.pos && ent.pos.distanceToSquared(p0) > 1600) continue;
        if (ent.dead || ent._swim || ent._mount || (ent === this.player && (this._roll || this._blocking || this.cutsceneActive))) {
          ent._swingUntil = 0;
          continue;
        }
        if (ent._trailRig !== ent.glbNode || (ent._trailHolder ? !ent._trailHolder.parent :
            !ent._trailHolderAt || now - ent._trailHolderAt > 500)) {
          ent._trailRig = ent.glbNode;
          ent._trailHolder = this.findTrailHolder(ent);
          ent._trailHolderAt = now;
        }
        const h = ent._trailHolder;
        if (!h || !h.visible) continue;
        let tr = this._trails.find(t => t.owner === ent);
        if (!tr) {
          tr = this._trails.find(t => !t.owner) || this._trails.reduce((a, b) => (a.count <= b.count ? a : b));
          tr.reset();
          tr.owner = ent;
        }
        const c = ent._elemCast;
        const col = c && c.el ? ELEM[c.el].color : 0xfff2cc;
        tr.uniforms.uColor.value.setHex(col);
        tr.uniforms.uTime.value = now * 0.001;
        h.updateWorldMatrix(true, false);
        _v.copy(h.userData.trailBase).applyMatrix4(h.matrixWorld);
        _v2.copy(h.userData.trailTip).applyMatrix4(h.matrixWorld);
        // Never interpolate through a teleport, new swing, or a suspended tab.
        const prev = tr.count && tr.samples[tr.count-1];
        if (!prev || tr.swing !== ent._swingSerial || tr.holder !== h ||
            now - prev.time > 90 || prev.b.distanceToSquared(_v) > 16) {
          tr.count = 0;
          tr.swing = ent._swingSerial;
          tr.holder = h;
          if (ent._prevTipPos) ent._prevTipPos.copy(_v2);
        }
        tr.push(_v, _v2, now);
        if (ent === this.player && !this._ultraLow && this.vfxSparks) {
          if (!ent._prevTipPos) ent._prevTipPos = _v2.clone();
          else if (_v2.distanceToSquared(ent._prevTipPos) > 0.0676 && now - (ent._trailSparkAt || 0) > 42) {
            ent._trailSparkAt = now;
            this.vfxSparks(_v2, 2, {
              cols: [col, 0xffffff],
              speed: [2.5, 6.5],
              life: [0.16, 0.34],
              grav: 6,
              width: 0.038,
              jitter: 0.08
            });
          }
          ent._prevTipPos.copy(_v2);
        }
      }
      for (let i = 0; i < this._trails.length; i++) {
        const tr = this._trails[i];
        if (!tr.owner) continue;
        if (!tr.rebuild(now) && !(tr.owner._swingUntil > now)) tr.reset();
      }
    },

    // =====================================================================
    // 4) Waypoint shrines (called by mmo_world while building the world)
    // =====================================================================
    buildWaypointShrine(wp, group, zoneIdx) {
      if (!this._shrineShared) {
        const stone = new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.85, metalness: 0.05, flatShading: true });
        const trim = new THREE.MeshStandardMaterial({ color: 0x8c95ad, roughness: 0.6, metalness: 0.3, flatShading: true });
        const crystalGeo = new THREE.CylinderGeometry(0, 0.32, 0.9, 6, 1, false);  // top spike
        const shaft = new THREE.CylinderGeometry(0.32, 0.22, 1.9, 6, 1, false);
        shaft.translate(0, -1.4, 0);
        const merged = [crystalGeo, shaft];
        this._shrineShared = {
          stone, trim,
          dais: new THREE.CylinderGeometry(1.9, 2.2, 0.45, 6),
          step: new THREE.CylinderGeometry(1.35, 1.55, 0.3, 6),
          crystalTop: merged[0], crystalShaft: merged[1],
          core: new THREE.OctahedronGeometry(0.55, 0),
          beam: new THREE.CylinderGeometry(0.45, 0.9, 70, 16, 1, true).translate(0, 35, 0),
          ring: new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
          runeGeo: new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2),
          runeSmall: new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
          runeTex: makeRuneTexture(),
          uTime: { value: 0 }
        };
        this.shrines = [];
      }
      const S = this._shrineShared;
      const el = SHRINE_ELEM[wp.zone] || SHRINE_ROT[(zoneIdx || 0) % SHRINE_ROT.length];
      const accent = new THREE.Color(ELEM[el].color);
      const cyan = new THREE.Color(0x48e6ff);
      const U = { uTime: S.uTime, uOn: { value: 0 }, uFlare: { value: 0 }, uColor: { value: cyan.clone() }, uAccent: { value: accent }, uRunes: { value: S.runeTex } };
      const mk = (frag) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: FX_VERT, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      // stone dais
      const dais = new THREE.Mesh(S.dais, S.stone); dais.position.y = 0.22; dais.receiveShadow = true; dais.castShadow = true;
      const step = new THREE.Mesh(S.step, S.trim); step.position.y = 0.56; step.castShadow = true;
      group.add(dais, step);
      // floating crystals: one tall core + 3 orbiting shards
      const crystalMat = new THREE.MeshStandardMaterial({ color: 0x397498, emissive: cyan.clone().lerp(accent, 0.36), emissiveIntensity: 0.16, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.9 });
      const crystals = [];
      const mkCrystal = (sc) => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(S.crystalTop, crystalMat), new THREE.Mesh(S.crystalShaft, crystalMat));
        g.scale.setScalar(sc);
        g.children.forEach(c => { c.castShadow = true; });
        return g;
      };
      const core = mkCrystal(1.25); core.position.y = 3.3; group.add(core); crystals.push({ g: core, r: 0, a: 0, y: 3.3, s: 1.25 });
      for (let i = 0; i < 3; i++) {
        const c = mkCrystal(0.62); group.add(c);
        crystals.push({ g: c, r: 1.25, a: i / 3 * Math.PI * 2, y: 2.0 + (i % 2) * 0.35, s: 0.62 });
      }
      const gem = new THREE.Mesh(S.core, new THREE.MeshBasicMaterial({ color: accent }));
      gem.position.y = 1.55; group.add(gem);
      // rune rings (rotate in opposite directions), beam, ground ring
      const runeA = new THREE.Mesh(S.runeGeo, mk(RUNE_FRAG)); runeA.position.y = 0.74;
      const runeB = new THREE.Mesh(S.runeSmall, mk(RUNE_FRAG)); runeB.position.y = 3.3;
      const beam = new THREE.Mesh(S.beam, mk(BEAM_FRAG));
      const ring = new THREE.Mesh(S.ring, mk(RING_FRAG)); ring.position.y = 0.06;
      [runeA, runeB, beam, ring].forEach(m => { m.castShadow = false; m.renderOrder = 6; });
      group.add(runeA, runeB, beam, ring);
      const shrine = { wp, group, U, crystals, crystalMat, gem, runeA, runeB, el, on: 0, flareT: 0, blessAt: -1e9 };
      this.shrines.push(shrine);
      return shrine;
    },

    onShrineUnlocked(wp) {
      const s = (this.shrines || []).find(x => x.wp.id === wp.id);
      if (!s) return;
      s.flareT = 1.6;
      const pos = new THREE.Vector3(wp.x, 0, wp.z);
      this.spawnShockwaveRing(pos, 7, 0x48e6ff, 0.6);
      this.spawnShockwaveRing(pos, 4, ELEM[s.el].color, 0.45);
      this.spawnVFXFlipbook('vortex', pos, 5.0, 0.7, 0x48e6ff);
      this.triggerImpact(0.25, 0);
      this.spawnFloatingText(pos, 'WAYPOINT UNLOCKED', '#7ff0ff', 17);
      this.blessFromShrine(s, true);
    },

    blessFromShrine(s, silentToast) {
      const now = performance.now();
      if (now - s.blessAt < 90000) return;
      s.blessAt = now;
      this.player._infusion = { el: s.el, until: now + 60000 };
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.25));
      this.spawnFloatingText(this.player.pos, `${ELEM[s.el].name.toUpperCase()} BLESSING`, ELEM[s.el].css, 16);
      if (!silentToast) this.showLootToast(`✨ ${ELEM[s.el].name} blessing: basic attacks infused for 60s, +25% HP`);
      else this.addChatMessage('Shrine', `✨ ${ELEM[s.el].name} blessing — basic attacks are infused for 60s.`, 'sys-synergy');
      if (this.audio && this.audio.playSample) this.audio.playSample('chime', 1.2, 0.5);
      s.flareT = Math.max(s.flareT, 0.8);
    },

    updateShrines(dt) {
      if (!this.shrines || !this.shrines.length) return;
      const S = this._shrineShared;
      const t = this.clock.getElapsedTime();
      S.uTime.value = t;
      const p = this.player.pos;
      const known = this.mmoState && this.mmoState.waypoints;
      for (let i = 0; i < this.shrines.length; i++) {
        const s = this.shrines[i];
        const dx = s.wp.x - p.x, dz = s.wp.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 160 * 160) continue;                       // far away: frozen (beam still draws)
        const unlocked = !!(known && known.has(s.wp.id));
        s.on += ((unlocked ? 1 : 0) - s.on) * Math.min(1, dt * 1.5);
        s.flareT = Math.max(0, s.flareT - dt);
        s.U.uOn.value = s.on;
        s.U.uFlare.value = Math.min(1, s.flareT);
        s.crystalMat.emissiveIntensity = 0.16 + s.on * 0.52 + s.U.uFlare.value * 1.5;
        for (let k = 0; k < s.crystals.length; k++) {
          const c = s.crystals[k];
          const a = c.a + t * (k === 0 ? 0 : 0.6);
          c.g.position.set(Math.cos(a) * c.r, c.y + Math.sin(t * 1.6 + k * 1.7) * 0.18, Math.sin(a) * c.r);
          c.g.rotation.y = t * (k === 0 ? 0.5 : -0.9) + k;
        }
        s.gem.rotation.y = t * 2.0; s.gem.rotation.x = t * 1.3;
        s.runeA.rotation.y = t * 0.35;
        s.runeB.rotation.y = -t * 0.8;
        if (unlocked && d2 < 3.4 * 3.4) this.blessFromShrine(s);
      }
    },

    // =====================================================================
    // per-frame
    // =====================================================================
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this._pops) return;
      for (let i = 0; i < this._pops.length; i++) if (this._pops[i].active) this.updateDamagePopup(this._pops[i], dt);
      this.updateElements(dt);
      this.updateWeaponTrails();
      this.updateShrines(dt);
    }
  });
})();
