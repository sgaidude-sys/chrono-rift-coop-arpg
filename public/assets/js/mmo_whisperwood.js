/* =============================================================================
 * Chrono-Rift — Whisperwood · Those Before You, the forest chapter after Meadow Watch
 *
 *  Episode I's way of telling a story, carried into Whisperwood. Until the vault, lines play while
 *  you move and fight, there is one gold beacon, foes arrive on cue, and every moment plays on
 *  this hero's screen only (the story foes are local spawns, like Fungaron's ring fight).
 *
 *   0. Recap     a hero who never played Episode I gets a short "previously" card, narrated by Lyra.
 *   1. Arrival   Ranger Sylwen sees your crest and freezes: four champions wore it before you.
 *                Thicket Hounds that followed her trail ambush you.
 *   2. The Oak   (Lv 8) four faded cloaks with your crest hang under the Hollow Oak; the Signal reads
 *                their names; Webspinners drop out of the canopy.
 *   3. Moonwell  (Lv 10) a gold glint in the water: a broken starter blade engraved in Lyra's hand.
 *                The show/hide choice (storyChoices.note), voiced. The Venomfang Matriarch rises.
 *   4. The Vault (Lv 12) Grimtooth crashes out of the canopy wearing the champions' armour (a
 *                private story fight). A fifth cloak, folded, with your name. WHISPERWOOD COMPLETE,
 *                and a column of light toward the Catacombs.
 *
 *  The level marks only gate the beacon: a hero who walks in early still gets the moment, and the
 *  foes are scaled to them. Who gets it: any hero entering Whisperwood at Lv 16 or below who has not
 *  beaten Grimtooth's quest. State: mmoState.ww. Voice keys ww_* (tools/prologue_voice_script.json).
 *  ?ww=0 turns it off.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]ww=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO || {};
  const UI = () => window.CR_OP_UI || {};
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const LY = ['Lyra · Signal', 'assets/icons/portrait_lyra.webp'];
  const SY = ['Ranger Sylwen', 'assets/icons/crest_ranger.webp'];
  const SG = ['The Signal', 'assets/icons/ui_sigil.webp'];
  const GT = ['Grimtooth', 'assets/icons/ui_skull.webp'];
  const ZONE = 'whisperwood';
  const MEMORY = 'those_before';
  const hasMovie = () => !!window.CR_CINE?.has(MEMORY);
  const HOUNDS = 3, WEBS = 4;
  const GATE = { oak: 8, well: 10, grim: 12 };
  const LOW = document.body.classList.contains('touch-ui') || /[?&]fx=low\b/.test(location.search);
  const orig = {
    onMobDied: GP.onMobDied, updateMMOWorld: GP.updateMMOWorld, getMobileObjectiveTarget: GP.getMobileObjectiveTarget,
    showZoneBanner: GP.showZoneBanner, onBossDefeated: GP.onBossDefeated, storyCliffhanger: GP.storyCliffhanger,
    welcomeBack: GP.welcomeBack
  };

  // Already placed at sampled world height. Separate programs keep the
  // engine's terrain injection out of these meshes even on a warm cache.
  function fixedHeight(n) {
    if (!n.material) return;
    for (const m of [].concat(n.material)) {
      m.userData.noTerrain = true;
      m.customProgramCacheKey = () => 'ww-world-' + m.onBeforeCompile.toString();
    }
  }
  function say(g, who, key, text, secs, maxWait) { const u = UI(); if (u.voiced) u.voiced(g, key, who[0], who[1], text, secs, maxWait); }
  function banner(t, c, f, cls) { const u = UI(); if (u.banner) u.banner(t, c, f, cls); }
  function hideBanner() { const u = UI(); if (u.hideBanner) u.hideBanner(); }
  function caption(a, b, s, sub) { const u = UI(); if (u.caption) u.caption(a, b, s, sub); }
  const talkLeft = () => { const u = UI(); return u.speechLeft ? u.speechLeft() : 0; };
  function afterTalk(fn, minMs, capMs) {
    const t0 = performance.now();
    const go = () => { const t = performance.now() - t0; if (t >= (minMs || 0) && (talkLeft() < 0.25 || t > (capMs || 12000))) fn(); else setTimeout(go, 100); };
    setTimeout(go, Math.min(minMs || 0, 100));
  }
  const bars = (on) => { if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(on); };
  const flash = (css, ms) => { if (window.CR_PRO_FLASH) window.CR_PRO_FLASH(css, ms); };
  const calm = () => document.body.classList.contains('cr-noflash') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const groundY = (g, x, z) => (g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0);
  const clsOf = (g) => (g.player && (g.player.classId || g.player.classType)) || 'vanguard';

  // static over the screen when the Signal breaks through (same look as Episode I)
  function staticFlash(ms) {
    if (calm()) return;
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

  // "previously": a small card at the left while Lyra narrates; it never covers the play area
  function recapCard(title, beats, secs) {
    if (!document.getElementById('cr-ww-css')) {
      const c = document.createElement('style'); c.id = 'cr-ww-css';
      c.textContent = `#cr-ww-prev{position:fixed;left:18px;top:34%;z-index:45;width:min(300px,70vw);pointer-events:none;padding:14px 16px 12px;
        background:linear-gradient(160deg,rgba(18,14,26,.86),rgba(10,8,14,.78));border:1px solid rgba(235,211,150,.28);border-radius:10px;
        box-shadow:0 10px 30px rgba(0,0,0,.45);color:#efe9dc;opacity:0;transform:translateX(-14px);transition:opacity .6s ease,transform .6s ease}
        #cr-ww-prev.on{opacity:1;transform:none}
        #cr-ww-prev .k{font:700 10px 'Plus Jakarta Sans',Inter,sans-serif;letter-spacing:.38em;color:#ebd396;margin-bottom:4px}
        #cr-ww-prev .t{font:600 17px 'Cinzel',serif;margin-bottom:8px;color:#f5f2eb}
        #cr-ww-prev li{font:500 13px/1.35 'Plus Jakarta Sans',Inter,sans-serif;margin:0 0 6px 0;list-style:none;padding-left:14px;position:relative;opacity:0;transition:opacity .5s}
        #cr-ww-prev li.on{opacity:.92}
        #cr-ww-prev li:before{content:'';position:absolute;left:0;top:7px;width:5px;height:5px;border-radius:50%;background:#b996ff;box-shadow:0 0 6px #b996ff}
        body.touch-ui #cr-ww-prev{top:22%;left:10px;width:min(250px,62vw)}`;
      document.head.appendChild(c);
    }
    let el = document.getElementById('cr-ww-prev');
    if (!el) { el = document.createElement('div'); el.id = 'cr-ww-prev'; document.body.appendChild(el); }
    el.innerHTML = `<div class="k">PREVIOUSLY</div><div class="t">${title}</div><ul style="margin:0;padding:0">${beats.map((b) => `<li>${b}</li>`).join('')}</ul>`;
    requestAnimationFrame(() => el.classList.add('on'));
    const lis = el.querySelectorAll('li'), step = (secs * 1000) / (beats.length + 0.5);
    lis.forEach((li, i) => setTimeout(() => li.classList.add('on'), 300 + i * step));
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), secs * 1000 + 1800);
  }

  // ---- textures --------------------------------------------------------------------------
  let TX = null;
  function tex() {
    if (TX) return TX;
    const soft = (inner, outer) => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, inner); g.addColorStop(0.45, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    };
    // a leaf: a pointed oval with a midrib, white so it takes the point colour
    const leaf = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d');
      x.translate(16, 16); x.rotate(0.6);
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 6, 13, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -12); x.lineTo(0, 12); x.stroke();
      return new THREE.CanvasTexture(c);
    })();
    TX = {
      dot: soft('rgba(255,255,255,1)', 'rgba(255,255,255,.35)'),
      leaf,
    };
    return TX;
  }
  const CLOTH = { vanguard: [52, 78, 120], ranger: [54, 86, 52], arcanist: [84, 60, 126], berserker: [120, 50, 40] };
  // a worn champion's cloak: faded class colour, stains, a torn hem and the crest, stitched in tarnished gold
  function cloakTexture(cls, fresh) {
    const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const [r, g, b] = CLOTH[cls] || CLOTH.vanguard;
    const fade = fresh ? 1 : 0.62;
    const grd = x.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, `rgb(${r * fade + 18 | 0},${g * fade + 16 | 0},${b * fade + 14 | 0})`);
    grd.addColorStop(1, `rgb(${r * fade * 0.6 | 0},${g * fade * 0.6 | 0},${b * fade * 0.6 | 0})`);
    x.fillStyle = grd; x.fillRect(0, 0, W, H);
    // weave and grime
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,220'},${Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1); }
    if (!fresh) for (let i = 0; i < 7; i++) {
      const sx = Math.random() * W, sy = 60 + Math.random() * (H - 60), sr = 8 + Math.random() * 22;
      const st = x.createRadialGradient(sx, sy, 0, sx, sy, sr); st.addColorStop(0, 'rgba(30,22,14,.38)'); st.addColorStop(1, 'rgba(30,22,14,0)');
      x.fillStyle = st; x.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
    // the crest: a ring, a kite shield and the class's mark
    x.save(); x.translate(W / 2, 74);
    x.strokeStyle = fresh ? 'rgba(236,206,128,.95)' : 'rgba(196,166,98,.7)'; x.fillStyle = x.strokeStyle; x.lineWidth = 3;
    x.beginPath(); x.arc(0, 0, 26, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(0, -18); x.lineTo(14, -10); x.lineTo(11, 8); x.lineTo(0, 19); x.lineTo(-11, 8); x.lineTo(-14, -10); x.closePath(); x.lineWidth = 2; x.stroke();
    x.lineWidth = 2.4; x.beginPath();
    if (cls === 'ranger') { x.moveTo(-8, 8); x.lineTo(8, -8); x.moveTo(8, -8); x.lineTo(2, -8); x.moveTo(8, -8); x.lineTo(8, -2); }
    else if (cls === 'arcanist') { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * (Math.PI * 4 / 5); x[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 9, Math.sin(a) * 9); } x.closePath(); }
    else if (cls === 'berserker') { x.moveTo(0, -10); x.lineTo(0, 11); x.moveTo(0, -9); x.quadraticCurveTo(10, -6, 7, 3); x.moveTo(0, -9); x.quadraticCurveTo(-10, -6, -7, 3); }
    else { x.moveTo(0, -11); x.lineTo(0, 11); x.moveTo(-7, -3); x.lineTo(7, -3); }
    x.stroke(); x.restore();
    // a border stitch near the hem
    x.strokeStyle = fresh ? 'rgba(236,206,128,.7)' : 'rgba(180,150,90,.35)'; x.setLineDash([4, 3]); x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(6, H - 46); x.lineTo(W - 6, H - 46); x.stroke(); x.setLineDash([]);
    // the torn hem and a few holes (cut out of the alpha)
    x.globalCompositeOperation = 'destination-out';
    if (!fresh) {
      x.beginPath(); x.moveTo(0, H);
      for (let px = 0; px <= W; px += 6) x.lineTo(px, H - 6 - Math.random() * 34);
      x.lineTo(W, H); x.closePath(); x.fill();
      for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(10 + Math.random() * (W - 20), 120 + Math.random() * 90, 2 + Math.random() * 5, 3 + Math.random() * 8, Math.random(), 0, Math.PI * 2); x.fill(); }
    }
    x.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    return t;
  }
  // cloth that hangs from its top edge and stirs in the wind
  function makeCloak(cls, fresh, uTime) {
    const geo = new THREE.PlaneGeometry(1.05, 1.9, 4, 10); geo.translate(0, -0.95, 0);
    const mat = new THREE.MeshStandardMaterial({ map: cloakTexture(cls, fresh), side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float hang = clamp(-position.y / 1.9, 0.0, 1.0); hang *= hang;
        float ph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.23;
        transformed.z += (sin(uTime * 1.3 + ph + position.x * 2.0) * 0.16 + sin(uTime * 2.9 + ph * 1.7) * 0.05) * hang;
        transformed.x += sin(uTime * 0.9 + ph) * 0.05 * hang;`);
    };
    mat.customProgramCacheKey = () => 'ww-cloak';
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    return m;
  }
  function disposeObj(o) {
    if (!o) return;
    if (o.parent) o.parent.remove(o);
    o.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => { if (m.map && m.map !== (TX && TX.dot) && m.map !== (TX && TX.leaf)) m.map.dispose(); m.dispose(); });
    });
  }
  const addMat = (color, opacity, map) => ({ color, transparent: true, opacity, map: map || null, blending: THREE.AdditiveBlending, depthWrite: false });

  // a soft burst of motes
  function makePuff(scene, at, color, n, speed, life) {
    const N = n || 70, pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.28, up = Math.random(), v = (speed || 5) * (0.4 + Math.random() * 0.6);
      vel.push([Math.sin(a) * v * (1 - up * 0.5), 1 + up * v * 0.8, Math.cos(a) * v * (1 - up * 0.5)]);
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y + 0.5; pos[i * 3 + 2] = at.z;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial(Object.assign(addMat(color, 1, tex().dot), { size: 0.5 })));
    p.frustumCulled = false; p.userData = { vel, t: 0, life: life || 1.6, kind: 'puff' };
    scene.add(p); return p;
  }
  // leaves shaken loose from the canopy: they flutter down over a few seconds
  function makeLeaves(scene, at, n, R, top) {
    const N = n || 120, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = [];
    const pal = [[0.24, 0.36, 0.14], [0.32, 0.42, 0.16], [0.45, 0.36, 0.14], [0.2, 0.28, 0.12]];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.28, r = Math.random() * (R || 8);
      seed.push({ x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r, y: at.y + (top || 10) * (0.6 + Math.random() * 0.6), v: 0.9 + Math.random() * 1.2, ph: Math.random() * 6, sw: 0.4 + Math.random() * 0.8 });
      const c = pal[i % pal.length]; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.34, map: tex().leaf, vertexColors: true, transparent: true, alphaTest: 0.4, depthWrite: true }));
    p.frustumCulled = false; p.userData = { seed, t: 0, life: 7, kind: 'leaves', floor: at.y };
    scene.add(p); return p;
  }
  // a ring of dust rolling out along the ground
  function makeDust(scene, at, size) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 48), new THREE.MeshBasicMaterial({ color: 0xbfae8a, transparent: true, opacity: 0.5, map: tex().dot, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(at.x, at.y + 0.15, at.z);
    m.userData = { t: 0, life: 1.4, size: size || 10, kind: 'dust' };
    scene.add(m); return m;
  }
  // silk threads dropping out of the canopy onto the Webspinners
  function makeSilk(scene, at, top) {
    const g = new THREE.BufferGeometry().setFromPoints([V(at.x, at.y + top, at.z), V(at.x, at.y + 0.4, at.z)]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xe8e4f0, transparent: true, opacity: 0.75 }));
    l.userData = { t: 0, life: 3.2, kind: 'silk' };
    scene.add(l); return l;
  }
  // ---- the Moonwell: a still, dark pool ringed with old stone, a gold glint deep in it ----------
  const POOL_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const POOL_F = `
    uniform float uTime; uniform float uGlint; varying vec2 vUv;
    void main(){
      vec2 p = vUv - 0.5; float r = length(p) * 2.0;
      vec3 deep = vec3(0.012, 0.035, 0.05), edge = vec3(0.06, 0.13, 0.15);
      vec3 col = mix(deep, edge, smoothstep(0.2, 1.0, r));
      float rip = sin(r * 26.0 - uTime * 1.4) * 0.5 + 0.5;
      col += vec3(0.55, 0.62, 0.75) * pow(rip, 18.0) * 0.08 * (1.0 - r);
      vec2 mp = p - vec2(-0.16, 0.12);
      col += vec3(0.62, 0.68, 0.82) * exp(-dot(mp, mp) * 60.0) * (0.22 + 0.05 * sin(uTime * 0.8));
      float gl = exp(-r * r * 40.0) * uGlint * (0.75 + 0.25 * sin(uTime * 3.1));
      col += vec3(1.0, 0.78, 0.35) * gl * 1.6;
      float a = (1.0 - smoothstep(0.94, 1.0, r)) * 0.96;
      gl_FragColor = vec4(col, a);
    }`;
  function makePool(scene, at, gy) {
    const grp = new THREE.Group(); grp.position.set(at.x, gy, at.z); scene.add(grp);
    const water = new THREE.Mesh(new THREE.CircleGeometry(3.8, 48), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uGlint: { value: 1 } }, vertexShader: POOL_V, fragmentShader: POOL_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.08; grp.add(water);
    // a ring of mossy, uneven stones
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6a6f66, roughness: 0.95, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x48603a, roughness: 1, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.12;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + Math.random() * 0.25, 0), i % 3 ? stoneMat : mossMat);
      s.scale.set(1.2, 0.45 + Math.random() * 0.25, 0.8);
      s.position.set(Math.sin(a) * 4.1, 0.08, Math.cos(a) * 4.1); s.rotation.set(Math.random() * 0.4, a, Math.random() * 0.4);
      s.castShadow = s.receiveShadow = true; grp.add(s);
    }
    const glint = new THREE.Sprite(new THREE.SpriteMaterial(addMat(0xffd27a, 0.6, tex().dot))); glint.scale.setScalar(1.4); glint.position.y = 0.25; grp.add(glint);
    grp.traverse(fixedHeight);
    grp.userData = { water, glint };
    return grp;
  }
  // the broken starter blade, with Lyra's words cut into it
  function makeBlade(scene, at, gy) {
    const grp = new THREE.Group(); grp.position.set(at.x, gy - 0.6, at.z); scene.add(grp);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec8, metalness: 0.85, roughness: 0.32 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.8, roughness: 0.4 });
    const bg = new THREE.BoxGeometry(0.11, 0.78, 0.022, 1, 6, 1);
    // a jagged break at the top: the last row of vertices is staggered
    const pa = bg.attributes.position;
    for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0.38) pa.setY(i, 0.39 - (pa.getX(i) > 0 ? 0.09 : 0.02));
    bg.computeVertexNormals();
    const blade = new THREE.Mesh(bg, steel); blade.position.y = 0.49;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.07), gold); guard.position.y = 0.08;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.3, 8), dark); grip.position.y = -0.1;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), gold); pommel.position.y = -0.27;
    // the engraving: faint gold script down the fuller
    const c = document.createElement('canvas'); c.width = 32; c.height = 256;
    const x = c.getContext('2d'); x.fillStyle = 'rgba(255,214,140,1)';
    for (let y = 14; y < 236; y += 9) { let px = 9; while (px < 23) { const w = 1 + Math.random() * 4; x.fillRect(px, y, w, 2); px += w + 1 + Math.random() * 2; } }
    const etch = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.66), new THREE.MeshBasicMaterial(addMat(0xffd690, 0, new THREE.CanvasTexture(c))));
    etch.position.set(0, 0.47, 0.0125);
    const etch2 = etch.clone(); etch2.material = etch.material; etch2.position.z = -0.0125; etch2.rotation.y = Math.PI;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial(addMat(0xffd690, 0, tex().dot))); halo.scale.setScalar(1.6); halo.position.y = 0.35;
    grp.add(blade, guard, grip, pommel, etch, etch2, halo);
    grp.traverse(fixedHeight);
    grp.scale.setScalar(1.72);
    grp.userData = { etch, halo, t: 0, rise: 0, gy, sink: false };
    return grp;
  }
  function loadOak(g, at, gy, done) {
    const real = !LOW && !/[?&]real=0\b/.test(location.search);
    const url = 'assets/models/env/' + (real ? 'real_maple.glb?v=8' : 'oak.glb');
    const L = g.loader || (THREE.GLTFLoader ? new THREE.GLTFLoader() : null);
    if (!L) { done(null); return; }
    L.load(url, (gl) => {
      const src = gl.scene; const box = new THREE.Box3().setFromObject(src); const h = Math.max(0.1, box.max.y - box.min.y);
      const k = 15 / h;
      const grp = new THREE.Group();
      src.scale.setScalar(k); src.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k - 0.25, -(box.min.z + box.max.z) / 2 * k);
      src.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = true; n.receiveShadow = true;
        n.material = (Array.isArray(n.material) ? n.material : [n.material]).map((m) => { const c = m.clone(); if (c.color) c.color.multiplyScalar(0.72); return c; });
        if (n.material.length === 1) n.material = n.material[0];
      });
      src.traverse(fixedHeight);
      grp.add(src); grp.position.set(at.x, gy, at.z); grp.rotation.y = 0.8;
      g.scene.add(grp); done(grp);
    }, undefined, () => done(null));
  }

  Object.assign(GP, {
    wwState() {
      const ww = this.mmoState?.ww;
      if (!ww || ww.s === 'done' || ww.s === 'skip' || (ww.s === 'meet' && this.mqWatchPending?.())) return null;
      return ww;
    },
    wwSave() {
      this.saveMMOState?.();
      const stage = this.mmoState.ww?.s;
      if (this._wwHudStage !== stage) {
        this._wwHudStage = stage;
        this.updateStoryTrackerUI?.();
      }
    },
    wwZone() { const wg = this.worldGen; return wg && wg.zoneById && wg.zoneById[ZONE]; },
    wwClear(x, z, pad) {
      if (groundY(this, x, z) < -0.35) return false;
      const wo = this.worldObstacles || [];
      for (let i = 0; i < wo.length; i++) { const o = wo[i]; if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + (pad || 1.5)) ** 2) return false; }
      return true;
    },
    wwSafeSpot(x, z, pad) {
      if (this.wwClear(x, z, pad)) return V(x, 0, z);
      for (let R = 1.5; R <= 24; R += 1.5) for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
        if (this.wwClear(px, pz, pad)) return V(px, 0, pz);
      }
      return V(x, 0, z);
    },
    wwMob(id, def, x, z) { const s = this.wwSafeSpot(x, z, 1.6); return this.createWorldMob(id + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), def, s.x, s.z, null); },
    // where each moment happens (the quest sites, Sylwen at the outpost, and a clearing for Grimtooth's vault)
    wwSites() {
      if (this._wwSites) return this._wwSites;
      const z = this.wwZone(); if (!z || !z.sites || z.sites.length < 2) return null;
      const syl = V(z.outpost[0] - 3, 0, z.outpost[1] + 2);
      const oak = V(z.sites[0][0], 0, z.sites[0][1]), well = V(z.sites[1][0], 0, z.sites[1][1]);
      const boss = V(z.bossPos[0], 0, z.bossPos[1]);
      let dir = V(boss.x - well.x, 0, boss.z - well.z); const L = dir.length(); dir.normalize();
      let d = Math.max(45, Math.min(75, L - 95));
      if (L < 140) { dir = V(-dir.z, 0, dir.x); d = 60; }
      // Keep the story arena outside camp patrols, including camps that
      // haven't streamed in. Search along the trail first, then the banks.
      const wg = this.worldGen, heading = Math.atan2(dir.z, dir.x);
      let vault;
      if (wg.campsNear) {
        search: for (const radius of [d, d + 20, d - 15, d + 40]) {
          for (let i = 0; i < 24; i++) {
            const a = heading + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 12;
            const x = well.x + radius * Math.cos(a), y = well.z + radius * Math.sin(a);
            if (wg.campsNear(x, y, 42).length || wg.zoneIdAt(x, y) !== ZONE) continue;
            if (groundY(this, x, y) < 0 || !this.wwClear(x, y, 5)) continue;
            vault = V(x, 0, y);
            break search;
          }
        }
      }
      vault ||= this.wwSafeSpot(well.x + dir.x * d, well.z + dir.z * d, 5);
      const S = { syl, oak, well, vault };
      if (this.worldObstacles && this.worldObstacles.length) this._wwSites = S;   // props not streamed yet: try again later
      return S;
    },
    wwGate(s) { const g = GATE[s]; return !g || ((this.player && this.player.level) || 1) >= g; },

    // ---- start: who gets the episode ------------------------------------------------------------
    wwMaybeStart() {
      const st = this.mmoState; if (!st || st.ww || this._op || !this.player) return;
      const p = this.player;
      const bossQ = (this.questDefs || []).find((q) => q.zone === ZONE && q.kind === 'boss');
      const beaten = bossQ && (this.questState(bossQ.id) || {}).s === 'done';
      if ((p.level || 1) > 16 || beaten) { st.ww = { s: 'skip' }; this.wwSave(); return; }
      if (!this.wwSites()) return;
      if (st.opening?.mq && (st.opening.mq.s !== 'done' || this.mqWatchPending?.())) return;
      st.ww = { s: 'meet', t0: Date.now() }; this.wwSave();
      const E = this._ww = this._ww || {};
      E.started = performance.now();
      const op = this.openingState && this.openingState();
      const sawEp1 = op && op.mq && op.mq.s === 'done';
      const go = () => {
        E.recap = false;
        const card = document.getElementById('cr-ww-prev');
        if (card) card.classList.remove('on');
        if (st !== this.mmoState || !st.ww || st.ww.s !== 'meet' || this.currentZone !== ZONE) return;
        if (this.storyObjective) this.storyObjective('WHISPERWOOD · MEET RANGER SYLWEN');
        caption('WHISPERWOOD', 'Those Before You', 4, 'Whisperwood Forest');
        this.wwMeetBanner(true);
      };
      if (!sawEp1) {
        E.recap = true;
        recapCard('Episode I · The First Signal', ['Ignaroth woke above Shipwreck Cove.', 'In the Meadows, a fungus tyrant whispered your name.', 'The Signal keeps calling Lyra “Seraph”.'], 9);
        say(this, LY, 'ww_lyra_prev', 'Previously… Ignaroth woke above the cove. In the Meadows, a fungus tyrant whispered your name. And the Signal keeps calling me Seraph.', 9);
        afterTalk(go, 1500, 11000);
      } else go();
    },

    // ---- 1. Sylwen ------------------------------------------------------------------------------
    wwMeetBanner(fresh) {
      if (this.wwState()?.s !== 'meet') return;
      const S = this.wwSites(), p = this.player; if (!S) return;
      const d = Math.round(Math.hypot(S.syl.x - p.pos.x, S.syl.z - p.pos.z));
      banner('RANGER SYLWEN', `The forest outpost · ${d} m`, 0, 'gold' + (fresh ? ' pop' : ''));
      if (!this._mq?.road) this.setOpBeacon?.(S.syl);
    },
    wwMeet() {
      const st = this.wwState(), E = this._ww = this._ww || {}, S = this.wwSites(), p = this.player;
      if (!st || st.s !== 'meet') return;
      st.s = 'hounds'; st.k = 0; this.wwSave();
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      this.clearOpBeacon && this.clearOpBeacon();
      hideBanner();
      bars(true);
      E.shot = { at: V(S.syl.x, groundY(this,S.syl.x,S.syl.z)+1.65, S.syl.z), t:0, max:10, pitch:.24, zoom:-1.6 };
      this.ensureMobModel?.(M.MOB_TYPES.thicket_hound.model, () => {});
      say(this, SY, 'ww_syl_road', "Stop there. Let me see your crest.", 2.3);
      say(this, SY, 'ww_syl_four', "Four champions wore that same crest. I led them to the Hollow Oak. None came back.", 5.4);
      say(this, LY, 'ww_lyra_four', "Four? I'd remember sending four champions\u2026 wouldn't I?", 3.6);
      say(this, SY, 'ww_syl_pack', "Those hounds tracked the others, too. Behind you!", 2.8);
      // The pack appears on the warning, not over Lyra's reply.
      E.wavePending = true;
      const t0 = performance.now();
      const go = () => {
        if (this._ww !== E || this.wwState() !== st || st.s !== 'hounds' || !E.wavePending) return;
        const el = performance.now() - t0;
        if (el < 4000 || (talkLeft() > 1.3 && el < 24000)) { setTimeout(go, 120); return; }
        this.wwEndShot();
        E.wavePending = false;
        if (this.currentZone !== ZONE || p.dead) return;
        this.wwHounds(HOUNDS);
        if (this.shakeCamera) this.shakeCamera(0.3, 0.35);
        if (this.storyObjective) this.storyObjective('DRIVE OFF THE THICKET HOUNDS');
        this.wwWaveBanner(true);
      };
      setTimeout(go, 120);
    },
    wwHounds(n) {
      const p = this.player, S = this.wwSites();
      const away = V(p.pos.x - S.syl.x, 0, p.pos.z - S.syl.z); if (away.lengthSq() < 1) away.set(0, 0, 1); away.normalize();
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(away.x, away.z) + (i - (n - 1) / 2) * 0.5;
        try {
          const m = this.wwMob('ww_hound_' + i, { type: 'thicket_hound', name: 'Thicket Hound', level: Math.max(6, p.level || 1) }, p.pos.x + Math.sin(a) * 13, p.pos.z + Math.cos(a) * 13);
          if (m) {
            m._wwHound = true; m.isAdd = true; m.aggroTimer = 16;
            const E = this._ww;
            (E.fx ||= []).push(makeLeaves(this.scene,V(m.pos.x,groundY(this,m.pos.x,m.pos.z),m.pos.z),LOW?10:24,2,2.5));
          }
        } catch (e) { /* counted on what spawned */ }
      }
    },
    wwWaveBanner(fresh) {
      const st = this.wwState(); if (!st) return;
      if (st.s === 'hounds') banner('AMBUSH!', `${st.k || 0} / ${HOUNDS} Thicket Hounds`, (st.k || 0) / HOUNDS, 'danger' + (fresh ? ' pop' : ''));
      else if (st.s === 'webs') banner('WEBSPINNERS!', `${st.k || 0} / ${WEBS} defeated`, (st.k || 0) / WEBS, 'danger' + (fresh ? ' pop' : ''));
    },
    wwHoundsDone(last) {
      const st=this.wwState(), E=this._ww;
      if (!st || st.s!=='hounds' || !last) return;
      st.s='oak'; st.k=0; this.wwSave();
      this.clearOpBeacon?.();
      if (this.currentZone!==ZONE) return;
      const at=last.pos.clone();
      at.y=groundY(this,at.x,at.z)+.5;
      E.uTime ||= {value:0};
      const scrap=makeCloak(clsOf(this),false,E.uTime);
      scrap.scale.set(.82,.52,.82);
      scrap.position.copy(at); scrap.position.y+=.49;
      scrap.rotation.y=Math.atan2(this.camera.position.x-at.x,this.camera.position.z-at.z);
      scrap.rotation.z=-.35; scrap.castShadow=false;
      fixedHeight(scrap); this.scene.add(scrap); E.scrap=scrap;
      (E.fx ||= []).push(makePuff(this.scene,at,0xffda83,32,1.4,2));
      this.wwEndShot();
      if (!calm() && !this.player.dead) {
        bars(true); E.shot={at,t:0,max:4.4,pitch:.42,zoom:-3};
      }
      caption('CAUGHT IN ITS TEETH','A torn crest',3.1,'The same stitching as yours');
      // Keep the evidence readable when the last hound dies at bow range or
      // behind the hero. Reuse the class embroidery from the physical cloak.
      const title=document.getElementById('cr-op-cap');
      if (title && !document.body.classList.contains('touch-ui')) {
        const cloth=scrap.material.map.image;
        cloth.setAttribute('aria-hidden','true');
        cloth.style.cssText='position:absolute;left:50%;top:calc(100% + 2vh);width:clamp(82px,18vh,172px);height:auto;clip-path:polygon(6% 14%,32% 8%,47% 11%,69% 6%,76% 11%,94% 9%,87% 33%,94% 37%,82% 52%,67% 48%,47% 56%,44% 48%,30% 51%,5% 46%,13% 33%);filter:brightness(1.45) contrast(1.15);transform:translate(-50%,-4%) rotate(-9deg)';
        title.appendChild(cloth);
      }
      say(this,SY,'ww_syl_cloth',"See that scrap in its teeth? That's your crest. The pack tore it from a cloak at the Hollow Oak.",6.2);
      afterTalk(() => {
        if (E.scrap===scrap) { disposeObj(scrap); E.scrap=null; }
        if (this.wwState()===st && st.s==='oak' && this.currentZone===ZONE) this.wwNext(true);
      },4400,10000);
    },

    // the next site: a beacon and a banner when the hero is strong enough, the level mark in the tracker when not
    wwNext(fresh) {
      const st = this.wwState(); if (!st) return;
      const S = this.wwSites(); if (!S) return;
      const s = st.s, at = s === 'oak' ? S.oak : s === 'well' ? S.well : s === 'grim' ? S.vault : null;
      if (!at) return;
      const name = s === 'oak' ? 'THE HOLLOW OAK' : s === 'well' ? 'MOONWELL GLADE' : "GRIMTOOTH'S VAULT";
      if (!this.wwGate(s)) {
        this.clearOpBeacon && this.clearOpBeacon();
        if (this.storyObjective) this.storyObjective(`NEXT: ${name} · LV ${GATE[s]}`);
        if (fresh || !st.gated) banner(name + '  /  LV ' + GATE[s], 'Hunt in Whisperwood or complete local quests', 0, 'gold');
        st.gated = true;
        return;
      }
      if (st.gated || fresh || !this._opBeacon) { st.gated = false; this.setOpBeacon && this.setOpBeacon(at); if (this.storyObjective) this.storyObjective('WHISPERWOOD · ' + name); }
      const p = this.player, d = Math.round(Math.hypot(at.x - p.pos.x, at.z - p.pos.z));
      const sub = s === 'oak' ? 'Where the cloaks hang' : s === 'well' ? 'A gold glint in the water' : 'Drums in the canopy';
      banner(name, `${sub} · ${d} m`, 0, 'gold' + (fresh ? ' pop' : ''));
    },

    // ---- 2. the Hollow Oak ----------------------------------------------------------------------
    wwOak() {
      const st = this.wwState(), E = this._ww, S = this.wwSites(), p = this.player;
      E.wavePending = true;
      st.s = 'webs'; st.k = 0; this.wwSave();
      this.wwExploreDone(0);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      this.clearOpBeacon && this.clearOpBeacon(); hideBanner();
      const gy = groundY(this, S.oak.x, S.oak.z);
      this.wwBuildOak();
      bars(true);
      E.shot = { at: V(S.oak.x, gy + 3.6, S.oak.z), t: 0, max: 14 };
      caption('THE HOLLOW OAK', 'Four cloaks, one crest', 3.4);
      staticFlash(1600);
      if (this.audio && this.audio.playSpell) this.audio.playSpell('warp');
      if (this.storyObjective) this.storyObjective('THE HOLLOW OAK');
      say(this, SG, 'ww_signal_oak', '…Anchor-Three… Anchor-Four… Anchor-Five…', 3.6);
      say(this, LY, 'ww_lyra_oak', "These are my wardens' cloaks. Every one wears your crest. And I don't remember a single name.", 5.6);
      const cls = clsOf(this);
      const HERO = {
        vanguard: 'Same oath-stitching as mine. Same tear across the shoulder.',
        ranger: "The hood's knotted the way I knot mine. Someone taught us both.",
        arcanist: "There's a ward sewn into the lining. It's my spell. I've never cast it.",
        berserker: 'They died facing forward. Not one of them ran.'
      };
      const u = UI();
      if (u.heroTalk) u.heroTalk(this, 'ww_oak_' + cls, HERO[cls] || HERO.vanguard, 3.6);
      // the webs come down once everyone has spoken
      afterTalk(() => {
        const s2 = this.wwState(); if (!s2 || s2.s !== 'webs') return;
        if (this.currentZone!==ZONE) { E.wavePending=false; return; }
        this.wwEndShot();
        say(this, LY, 'ww_lyra_webs', 'Above us! Webspinners!', 2);
        E.wavePending = false;
        this.wwWebs(WEBS);
        if (this.storyObjective) this.storyObjective('CUT DOWN THE WEBSPINNERS');
        this.wwWaveBanner(true);
      }, 3000, 22000);
    },
    wwBuildOak() {
      const E = this._ww, S = this.wwSites();
      if (E.oak) return;
      const gy = groundY(this, S.oak.x, S.oak.z);
      const grp = new THREE.Group(); grp.position.set(S.oak.x, gy, S.oak.z); this.scene.add(grp);
      E.oak = grp; E.uTime = E.uTime || { value: 0 };
      loadOak(this, S.oak, gy, (tree) => { if (this._ww && this._ww.oak === grp && tree) { this.scene.remove(tree); tree.position.set(0, 0, 0); grp.add(tree); } else if (tree) disposeObj(tree); });
      const cls = clsOf(this);
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + i * (Math.PI * 2 / 4) + (Math.random() - 0.5) * 0.4, R = 2.4 + Math.random() * 0.6;
        const c = makeCloak(cls, false, E.uTime);
        c.position.set(Math.sin(a) * R, 4.1 + Math.random() * 0.6, Math.cos(a) * R);
        c.rotation.y = a + (Math.random() - 0.5) * 0.4;
        c.scale.setScalar(0.95 + Math.random() * 0.12);
        c.traverse(fixedHeight);
        grp.add(c);
        // the cord it hangs from, up into the branches
        const cord = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(c.position.x, c.position.y, c.position.z), V(c.position.x * 0.85, c.position.y + 1.6, c.position.z * 0.85)]), new THREE.LineBasicMaterial({ color: 0x3a2e22 }));
        fixedHeight(cord); grp.add(cord);
      }
    },
    wwWebs(n) {
      const S = this.wwSites(), p = this.player, E = this._ww;
      const gy = groundY(this, S.oak.x, S.oak.z);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.3, x = S.oak.x + Math.sin(a) * 6, z = S.oak.z + Math.cos(a) * 6;
        try {
          const m = this.wwMob('ww_web_' + i, { type: 'webspinner', name: 'Webspinner', level: Math.max(8, p.level || 1) }, x, z);
          if (m) {
            (E.drops || (E.drops = [])).push({m, t: 0, base: m.glbNode ? m.glbNode.position.y : 0, h: 8, duration: 0.75});
            m._wwWeb = true; m.isAdd = true; m.stunTimer = Math.max(m.stunTimer || 0, 0.8);
            const my = groundY(this, m.pos.x, m.pos.z);
            (E.fx = E.fx || []).push(makeSilk(this.scene, V(m.pos.x, my, m.pos.z), 10));
            E.fx.push(makePuff(this.scene, V(m.pos.x, my + 0.4, m.pos.z), 0xe8e2f2, 30, 2.5, 1.2));
          }
        } catch (e) { /* counted on what spawned */ }
      }
      (E.fx = E.fx || []).push(makeLeaves(this.scene, V(S.oak.x, gy, S.oak.z), LOW ? 50 : 110, 7, 9));
      if (this.shakeCamera) this.shakeCamera(0.25, 0.4);
    },
    wwWebsDone() {
      const st = this.wwState(); if (!st || st.s !== 'webs') return;
      st.s = 'well'; st.k = 0; this.wwSave();
      banner('THE CANOPY IS CLEAR', 'The cloaks stir in the wind', 1, 'gold done pop');
      say(this, LY, 'ww_lyra_glint', "Something's glinting in Moonwell Glade. Whatever it is, I need to see it.", 4.4);
      afterTalk(() => { hideBanner(); this.wwNext(true); }, 1800, 9000);
    },

    // ---- 3. Moonwell Glade ------------------------------------------------------------------------
    wwBuildPool() {
      const E = this._ww, S = this.wwSites();
      if (E.pool) return;
      // Keep the surface level even where the path crosses the glade.
      let y = groundY(this, S.well.x, S.well.z);
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * i / 8;
        y = Math.max(y, groundY(this, S.well.x + 3.7 * Math.sin(a), S.well.z + 3.7 * Math.cos(a)));
      }
      const level = window.ChronoWorld && ChronoWorld.WATER_LEVEL != null ? ChronoWorld.WATER_LEVEL : M.WORLD.waterLevel;
      E.pool = makePool(this.scene, S.well, Math.max(y, level + 0.10));
    },
    wwWell() {
      const st = this.wwState(), E = this._ww, S = this.wwSites();
      st.s = 'matri'; st.choicePending = true; this.wwSave();
      this.wwExploreDone(1);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      this.clearOpBeacon && this.clearOpBeacon(); hideBanner();
      this.wwBuildPool();
      const gy = E.pool.position.y;
      if (E.blade) disposeObj(E.blade);
      E.blade = makeBlade(this.scene, S.well, gy);
      if (E.pool) E.pool.userData.glintWant = 0;
      bars(true);
      E.shot = { at: V(S.well.x, gy + 1.5, S.well.z), t: 0, max: 16, pitch: 0.52, zoom: -2 };
      caption('MOONWELL GLADE', 'What the water kept', 3.2);
      if (this.storyObjective) this.storyObjective('THE MOONWELL');
      // The player reads the warning before deciding whether to share it.
      // Lyra recognises her handwriting in the earlier cycle at the vault.
      if (!hasMovie()) say(this, LY, 'ww_lyra_blade', "A starter blade. Just like yours. And this writing… that's my hand.", 5);
      // the words, when the blade has risen; then her signal stutters
      setTimeout(() => {
        caption('ENGRAVED IN LYRA’S HAND', 'IF I FORGET AGAIN, DO NOT LET ME OPEN THE CITADEL.', 6);
        staticFlash(1300);
        if (this.shakeCamera) this.shakeCamera(0.15, 0.4);
      }, 3200);
      afterTalk(() => {
        const s2 = this.wwState(); if (!s2 || s2.s !== 'matri') return;
        this.wwEndShot();
        const sc = (this.mmoState.storyChoices = this.mmoState.storyChoices || {});
        if (!sc.note && this.storyPresentChoice) {
          this.storyPresentChoice('note', 'WHISPERWOOD SECRET · MEMORY LOOP', 'You found Lyra’s warning cut into a fallen hero’s blade.', [
            { id: 'confront', label: 'Show Lyra the Blade', sub: 'Ask why her own hand warns against opening the Citadel.' },
            { id: 'hide', label: 'Hide It & Watch Her', sub: 'Keep it secret until the Catacombs prove what happened.' }
          ]);
          E.choiceT = performance.now();
        } else this.wwMatriarch(false);
      }, 6500, 16000);
    },
    // the answer, voiced, then the mist moves
    wwChoicePoll() {
      const E = this._ww; if (!E || !E.choiceT) return;
      const pick = this.mmoState && this.mmoState.storyChoices && this.mmoState.storyChoices.note;
      const waited = performance.now() - E.choiceT;
      // Let the player read the choice. The timeout only recovers a missing dialog.
      if (!pick && (waited < 15000 || (this._slUi && this._slUi.choice && this._slUi.choice.classList.contains('on')))) return;
      E.choiceT = 0;
      const st = this.wwState();
      if (!st || st.s !== 'matri') return;
      st.choicePending = false; this.wwSave();
      if (pick === 'confront') say(this, LY, 'ww_lyra_show', 'Why would I write a warning to myself? What did I forget?', 4);
      else if (pick === 'hide') say(this, LY, 'ww_lyra_hide', 'Did you find something in the water? …No matter. Stay close.', 4);
      afterTalk(() => this.wwMatriarch(false), 900, 7000);
    },
    wwMatriarch(quick) {
      const st = this.wwState(), E = this._ww = this._ww || {}, S = this.wwSites(), p = this.player;
      if (!st || st.s !== 'matri' || (E.matri && !E.matri.dead && this.monsters.includes(E.matri))) return;
      this.wwBuildPool();
      const gy = groundY(this, S.well.x, S.well.z);
      const L = Math.max(10, (p.level || 1) + 1);
      const away = V(S.well.x - p.pos.x, 0, S.well.z - p.pos.z); if (away.lengthSq() < 1) away.set(0, 0, 1); away.normalize();
      const m = this.wwMob('ww_matri', { type: 'venomfang', name: '★ Venomfang Matriarch', level: L, elite: true }, S.well.x + away.x * 9, S.well.z + away.z * 9);
      if (!m) { E.matriLost = true; return; }
      st.choicePending = false;
      m._wwMatri = true; m.isAdd = true; m._alpha = true;
      m.dmg = Math.max(1, Math.round(m.dmg * 0.75));
      E.matri = m;
      const at = V(m.pos.x, groundY(this, m.pos.x, m.pos.z), m.pos.z);
      if (!quick) {
        bars(true);
        E.shot = { at: V(at.x, at.y + 1.6, at.z), t: 0, max: 2.6 };
        m.stunTimer = Math.max(m.stunTimer || 0, 2.6);
        say(this, LY, 'ww_lyra_mist', 'The mist is moving. Something big was nesting under it!', 3.4);
        caption('ELITE', 'Venomfang Matriarch', 3, 'She nests over the old Waystone');
        flash('radial-gradient(circle, rgba(160,255,170,.3), rgba(60,160,80,0) 70%)', 800);
        if (this.shakeCamera) this.shakeCamera(0.45, 0.45);
      }
      (E.fx = E.fx || []).push(makePuff(this.scene, V(at.x, at.y + 0.4, at.z), 0xb8e8c8, LOW ? 50 : 110, 4, 2.2));
      E.fx.push(makeDust(this.scene, at, 9));
      this.setOpBeacon && this.setOpBeacon(at);
      if (this.storyObjective) this.storyObjective('SLAY THE VENOMFANG MATRIARCH');
      this.wwMatriBanner(true);
      if (E.blade) E.blade.userData.sink = true;
      if (gy) { /* the pool stays */ }
    },
    wwMatriBanner(fresh) {
      const m = this._ww && this._ww.matri; if (!m || m.dead) return;
      const p = this.player, d = Math.round(Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z));
      banner('★ VENOMFANG MATRIARCH', d > 18 ? `Moonwell Glade · ${d} m` : `Mind the venom · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`, 1 - m.hp / m.maxHp, 'danger' + (fresh ? ' pop' : ''));
    },
    wwMatriDone() {
      const st = this.wwState(); if (!st || st.s !== 'matri') return;
      st.s = 'grim'; this.wwSave();
      this.clearOpBeacon && this.clearOpBeacon();
      if (this._ww) this._ww.matri = null;
      banner('THE GLADE FALLS QUIET', 'Then, far off, drums', 1, 'gold done pop');
      say(this, LY, 'ww_lyra_drums', "Drums in the canopy. The Monkroose King knows we're here.", 4);
      afterTalk(() => { hideBanner(); this.wwNext(true); }, 1800, 9000);
    },

    // ---- 4. Grimtooth's vault --------------------------------------------------------------------
    wwCloak() {
      const p = this.player, vg = new THREE.Group();
      const tx = cloakTexture(clsOf(this), true);
      const name = String((p && p.name) || this.mmoState.name || 'Hero').toUpperCase();
      const stitch = tx.image.getContext('2d');
      stitch.fillStyle = '#ffe3a0'; stitch.textAlign = 'center';
      stitch.font = 'bold 14px Georgia, serif'; stitch.fillText(name, 64, 122, 108);
      tx.needsUpdate = true;
      const fold = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.62), [
        new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 }),
        new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 }),
        new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 })
      ]);
      tx.repeat.set(1, 0.45); tx.offset.set(0, 0.48);
      fold.position.y = 0.08; fold.rotation.y = 0.4; fold.castShadow = true; vg.add(fold);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial(addMat(0xffd690, 0.5, tex().dot))); glow.scale.setScalar(2.2); glow.position.y = 0.3; vg.add(glow);
      vg.traverse(fixedHeight);
      vg.userData = { glow, name };
      return vg;
    },
    wwPrepareVault() {
      const E = this._ww, r = this.renderer;
      if (!E || E.preparedCloak || !r?.prelink) return;
      const cloak = E.preparedCloak = this.wwCloak();
      // Retain the actual shader variants through the return to the road.
      // The first leaves would otherwise expire while the film is running.
      const samples = new THREE.Group(), at = V(0,0,0);
      makePuff(samples, at, 0xffd8a0, 1, 6, 2.2);
      makeLeaves(samples, at, 1, 6, 6);
      // Equipping the epic chest on the kill frame also equips a cape.
      // Match the sRGB cutout and both clasp/collar variants in mmo_flair.
      // A link only needs the texture encoding, not a real cape bitmap.
      const map = new THREE.Texture();
      map.encoding = THREE.sRGBEncoding;
      const cape = [
        new THREE.MeshStandardMaterial({ side:THREE.DoubleSide, alphaTest:.5, map }),
        new THREE.MeshStandardMaterial({ side:THREE.DoubleSide }),
        new THREE.MeshStandardMaterial()
      ];
      for (const mat of cape) window.makeAnimeMaterial?.(mat, { preserveMetal:true });
      samples.add(new THREE.Mesh(new THREE.PlaneGeometry(1,1), cape));
      const batch = [...cloak.children, ...samples.children], held = new Map();
      const old = r.toneMapping;
      try {
        r.toneMapping = this.composer && this.fxOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        r.prelink(this.scene, this.camera, batch, held);
      } catch (e) { console.warn('[whisperwood] deferred vault materials', e); }
      finally { r.toneMapping = old; disposeObj(samples); }
      const release = () => {
        clearTimeout(timer);
        held.forEach(drop => drop()); held.clear();
        if (E.preparedCloak === cloak) { disposeObj(cloak); E.preparedCloak = null; }
        if (E.releaseVault === release) E.releaseVault = null;
      };
      const timer = setTimeout(release, 240000);
      E.releaseVault = release;
    },
    wwGrim(quick) {
      const st = this.wwState(), E = this._ww, S = this.wwSites(), p = this.player;
      st.s = 'fight'; this.wwSave();
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      this.clearOpBeacon && this.clearOpBeacon(); hideBanner();
      const at = S.vault, gy = groundY(this, at.x, at.z);
      const z = (M.ZONES || []).find((q) => q.id === ZONE), def = z && z.boss;
      if (!def) { st.s = 'grim'; this.wwSave(); return; }
      // Parse in idle slots while the player approaches the end of the
      // quest. No film renderer or Moonwell downloads on the starting beach.
      this.wwPrepareVault();
      if (hasMovie()) window.CR_CINE.preload(MEMORY, p.classId);
      // the canopy shakes first: leaves come down, then he does
      bars(true);
      E.shot = { at: V(at.x, gy + 5, at.z), t: 0, max: quick ? 4 : 10 };
      if (this.shakeCamera) this.shakeCamera(0.35, 1.1);
      (E.fx = E.fx || []).push(makeLeaves(this.scene, V(at.x, gy, at.z), LOW ? 70 : 170, 10, 12));
      setTimeout(() => {
        const s2 = this.wwState(); if (!s2 || s2.s !== 'fight' || !this._ww) return;
        const L = Math.max(12, (p.level || 1) + 1);
        const m = this.createWorldMob('ww_grim_' + Date.now().toString(36), { type: def.type, name: def.name, level: L, bossDef: def }, at.x, at.z, null);
        if (!m) { this.wwEndShot(); st.s = 'grim'; this.wwSave(); return; }
        // a story fight: a minute or two, readable, not a wall
        const hpL = (M.mobHp ? M.mobHp(L) : 150 * Math.pow(1.09, L - 1));
        const dmL = (M.mobDmg ? M.mobDmg(L) : 19 * Math.pow(1.085, L - 1));
        // Private encounter only. Cap the health budget for heroes arriving
        // with starter gear, without scaling it upward with stronger equipment.
        const hit = this.getWeaponStats && this.getWeaponStats().dmg;
        const budget = hit > 0 ? Math.max(hpL * 28, hit * 340) : hpL * 80;
        m.maxHp = Math.round(Math.min(hpL * 80, budget)); m.hp = m.maxHp;
        m.dmg = Math.round(dmL * 1.75);
        m._wwGrim = true; m.isAdd = true;
        m.stunTimer = Math.max(m.stunTimer || 0, quick ? 1.5 : 4);
        E.grim = m; E.said50 = false;
        const g2 = groundY(this, m.pos.x, m.pos.z);
        (E.drops || (E.drops = [])).push({m, t: 0, base: m.glbNode ? m.glbNode.position.y : 0, h: 10, duration: 0.62, impact: () => {
          E.fx.push(makeDust(this.scene, V(m.pos.x, g2, m.pos.z), 18));
          E.fx.push(makePuff(this.scene, V(m.pos.x, g2 + 0.6, m.pos.z), 0xc9b48a, LOW ? 60 : 140, 7, 1.8));
          if (this.shakeCamera) this.shakeCamera(0.9, 0.8);
          flash('radial-gradient(circle, rgba(255,190,120,.35), rgba(200,120,60,0) 72%)', 700);
        }});
        E.shot = { at: V(m.pos.x, g2 + 3.6, m.pos.z), t: 0, max: quick ? 2 : 8 };
        caption('WHISPERWOOD · BOSS', 'Grimtooth', 3.6, 'The Monkroose King');
        const u = UI(); if (u.clearSpeech) u.clearSpeech();
        if (!quick) {
          say(this, GT, 'ww_grim_rise', "Another one! Another shiny one for Grimtooth's vault!", 3.6);
          say(this, LY, 'ww_lyra_armor', 'His armour! Those plates came off the champions!', 3.4);
        }
        if (this.storyObjective) this.storyObjective('DEFEAT GRIMTOOTH, THE MONKROOSE KING', 'critical');
        this.wwGrimBanner(true);
        const A = this.audio, lyraLen = (A && A.voiceDuration && A.voiceDuration('ww_lyra_armor')) || 3.4;
        const t0 = performance.now();
        const go = () => {
          if (!this._ww || this._ww.grim !== m) return;
          const el = performance.now() - t0;
          if (!quick && (el < 3600 || (talkLeft() > lyraLen + 0.3 && el < 8000))) { setTimeout(go, 100); return; }
          m.stunTimer = 0; this.wwEndShot();
        };
        setTimeout(go, 100);
      }, quick ? 900 : 2600);
    },
    wwGrimBanner(fresh) {
      const st = this.wwState(), E = this._ww; if (!st || !E) return;
      const m = E.grim;
      if (m && !m.dead) banner('☠ GRIMTOOTH', `The Monkroose King · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`, 1 - m.hp / m.maxHp, 'danger' + (fresh ? ' pop' : ''));
    },
    wwFinale(m) {
      const st = this.mmoState.ww; if (!st || st.s !== 'fight') return;
      window.CR_PROGRESS?.('grimWon');
      st.s = 'done'; st.doneAt = Date.now(); this.wwSave();
      const E = this._ww = this._ww || {};
      E.grim = null; E.finale = true; hideBanner();
      const film = hasMovie() && !!this.watchMemory;
      // The save already holds the kill. If the player closes the tab or
      // combat prevents the film, Chronicles can still show it later.
      this.chronDot?.();
      const p = this.player, at = m ? m.pos.clone() : p.pos.clone();
      const gy = groundY(this, at.x, at.z);
      this.clearOpBeacon && this.clearOpBeacon();
      bars(true);
      E.shot = { at: V(at.x, gy + 0.65, at.z), t: 0, max: 7, pitch: 0.69, zoom: -3 };
      // in what he hoarded: a fifth cloak, new and folded, with the hero's name in gold thread
      if (E.vault) disposeObj(E.vault);
      const vg = E.preparedCloak || this.wwCloak();
      E.preparedCloak = null;
      vg.position.set(at.x, gy, at.z); this.scene.add(vg); E.vault = vg;
      const { name } = vg.userData;
      (E.fx = E.fx || []).push(makePuff(this.scene, V(at.x, gy + 1, at.z), 0xffd8a0, LOW ? 70 : 160, 6, 2.2));
      flash('radial-gradient(circle, rgba(255,240,210,.5), rgba(255,190,110,0) 72%)', 1100);
      if (this.shakeCamera) this.shakeCamera(0.6, 0.6);
      const u = UI(); if (u.dropQueued) u.dropQueued();
      const label = document.createElement('span');
      label.textContent = name;
      const owns = () => this._ww === E && this.player === p && this.mmoState?.ww === st;
      const here = () => owns() && this.currentZone === ZONE && !p.dead;
      const cloak = () => say(this, LY, 'ww_lyra_cloak', "A fifth cloak… with your name on it. That's my stitching.", 5);
      setTimeout(() => {
        if (here() && E.shot) caption('STITCHED IN GOLD THREAD', label.innerHTML, 4.4, 'A fifth cloak, never worn');
      }, 1200);
      if (!film) cloak();
      else setTimeout(() => {
        if (here() && E.finale) window.CR_CINE?.prime(MEMORY, p.classId, p.name);
      }, 1450);
      let gain = 0;
      try {
        const it = this.generateItem({ ilvl: Math.max(12, (p.level || 1) + 2), rarity: 'epic', cls: p.classId, slot: 'chest' });
        it.req = 1; this.pickupItem(it); gain = this.opAutoEquip ? this.opAutoEquip(it) : 0;
      } catch (e) { /* bag full */ }
      const complete = () => {
        if (film) window.CR_CINE?.discard(MEMORY);
        if (!owns()) return;
        E.finale = false;
        if (!here()) return;
        caption('WHISPERWOOD COMPLETE', 'Those Before You', 4.4);
        banner('WHISPERWOOD COMPLETE', gain ? `Epic armour equipped · Power +${gain} ▲` : 'Epic loot claimed!', 1, 'gold done pop');
        if (window.CR_HAPPY) window.CR_HAPPY();
        say(this, LY, 'ww_lyra_moss', 'Gravekeeper Moss tends the old tombs. If anyone remembers who I was, it’s him.', 4.6);
        setTimeout(() => { if (here()) this.wwRoadAhead(at); }, 4800);
        setTimeout(() => {
          E.releaseVault?.();
          if (!here()) return;
          hideBanner(); this.wwEndShot();
          if (this.storyObjective) this.storyObjective('NEXT: THE CATACOMBS · LV 12');
        }, 10400);
      };
      afterTalk(async () => {
        if (!owns()) return;
        this.wwEndShot();
        if (!film || !here()) return complete();
        let result;
        try { result = await this.watchMemory(MEMORY); }
        catch (e) { console.warn('[whisperwood] memory deferred', e); }
        if (!here() || (result && !result.failed)) return complete();
        // A deliberate skip goes straight to Moss. Only an unsafe or
        // unavailable film needs the original voiced fifth-cloak reveal.
        cloak();
        afterTalk(complete, 5200, 11000);
      }, film ? 5650 : 5200, 11000);
    },
    wwRoadAhead(from) {
      const E = this._ww = this._ww || {};
      const goal = this.worldGen.zoneById.catacombs?.outpost;
      if (!goal || this.currentZone!==ZONE) return;
      const dir=V(goal[0]-from.x,0,goal[1]-from.z).normalize();
      bars(true);
      const target=from.clone().addScaledVector(dir,22);
      target.y=groundY(this,target.x,target.z)+4;
      E.shot={at:target,t:0,max:5.4,pitch:.24,zoom:6};
      (E.fx ||= []).push(makeLeaves(this.scene,from,LOW?28:65,6,6));
      caption('BEYOND THE FOREST','The Catacombs',4.6,'Find Gravekeeper Moss  /  Level 12');
    },
    wwEndShot() { const E = this._ww; if (E) E.shot = null; bars(false); },

    // the Hollow Oak / Moonwell explore quests complete with the moment, not ahead of it
    wwExploreDone(site) {
      this.episodeCredit(ZONE,'explore',site);
    },
    wwHoldsSite(q) {
      if (q.zone !== ZONE || q.site > 1) return false;
      const st = this.mmoState && this.mmoState.ww;
      if (!st) return this.player && this.player.level <= 16;
      if (st.s === 'done' || st.s === 'skip') return false;
      return q.site === 0 ? ['meet','hounds','oak'].includes(st.s)
        : !['matri','grim','fight'].includes(st.s);
    },

    // ---- hooks ---------------------------------------------------------------------------------
    onMobDied(mob) {
      const r = orig.onMobDied ? orig.onMobDied.apply(this, arguments) : undefined;
      const st = this.wwState();
      if (!st || !mob || mob.fromNetwork || mob._wwCounted) return r;
      if (mob._wwHound || mob._wwWeb || mob._wwMatri || mob._wwGrim) mob._wwCounted = true;
      if (mob._wwHound && st.s === 'hounds') { st.k = (st.k || 0) + 1; this.wwSave(); if (st.k >= HOUNDS) this.wwHoundsDone(mob); else this.wwWaveBanner(true); }
      else if (mob._wwWeb && st.s === 'webs') { st.k = (st.k || 0) + 1; this.wwSave(); if (st.k >= WEBS) this.wwWebsDone(); else this.wwWaveBanner(true); }
      else if (mob._wwMatri && st.s === 'matri') {
        this.episodeCredit(ZONE,'elite','Venomfang Matriarch');
        this.wwMatriDone();
      }
      else if (mob._wwGrim && st.s === 'fight') {
        this.episodeCredit(ZONE,'boss',mob.name);
        this.wwFinale(mob);
      }
      return r;
    },
    // the story Grimtooth's death is this episode's ending: storylive's Moonwell cliffhanger card stays out of it
    onBossDefeated(mob) {
      if (mob && mob._wwGrim) this._wwNoCliff = true;
      try { return orig.onBossDefeated ? orig.onBossDefeated.apply(this, arguments) : undefined; } finally { this._wwNoCliff = false; }
    },
    storyCliffhanger() {
      if (this._wwNoCliff) return undefined;
      return orig.storyCliffhanger ? orig.storyCliffhanger.apply(this, arguments) : undefined;
    },
    showZoneBanner() {
      if (this._ww && this._ww.shot) return undefined;
      this._wwZoneT = performance.now();
      return orig.showZoneBanner ? orig.showZoneBanner.apply(this, arguments) : undefined;
    },
    welcomeBack() {
      const st = this.wwState();
      if (st && this.currentZone === ZONE) return undefined;
      return orig.welcomeBack ? orig.welcomeBack.apply(this, arguments) : undefined;
    },
    wwQuiet() {
      return performance.now() - (this._wwZoneT || 0) > 3600 && !this.cutsceneActive && !this.isAnyModalOpen &&
        !document.querySelector('#cr-daily.on, .cr-eng-card, #cr-wb-card, #cr-lvl-card');
    },
    getMobileObjectiveTarget() {
      const st = this.wwState();
      if (st && this.player && this.currentZone === ZONE) {
        const S = this.wwSites(), E = this._ww || {}, p = this.player;
        if (S && !E.shot) {
          const flag = { hounds: '_wwHound', webs: '_wwWeb', matri: '_wwMatri', fight: '_wwGrim' }[st.s];
          if (flag) {
            const live = (this.monsters || []).filter((m) => !m.dead && m[flag]);
            if (live.length) {
              live.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
              return { x: live[0].pos.x, z: live[0].pos.z, label: 'Whisperwood', action: 'combat' };
            }
          }
          if (st.s==='hounds' || st.s==='webs') {
            const target=st.s==='hounds' ? S.syl : S.oak;
            return {x:target.x,z:target.z,label:'Regroup',action:'explore'};
          }
          if (st.s==='meet' && this._mq?.road?.target) {
            const turn=this._mq.road.target;
            return { x:turn.x, z:turn.z, label:'Forest outpost', action:'explore' };
          }
          const t = st.s === 'meet' ? S.syl : st.s === 'oak' ? S.oak : st.s === 'well' ? S.well : st.s === 'grim' ? S.vault : null;
          if (t && this.wwGate(st.s)) return { x: t.x, z: t.z, label: st.s === 'meet' ? 'Ranger Sylwen' : 'Whisperwood', action: st.s === 'meet' ? 'talk' : 'explore' };
        }
      }
      return orig.getMobileObjectiveTarget ? orig.getMobileObjectiveTarget.apply(this, arguments) : null;
    },

    // ---- per frame -------------------------------------------------------------------------------
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.player || !this.mmoState || !this.isInWorld) return r;
      if (!this.mmoState.ww && this.currentZone === ZONE && !this._lv && this.wwQuiet()) this.wwMaybeStart();
      const E = this._ww = this._ww || {};
      const t = performance.now() / 1000, p = this.player;
      this.wwTickFx(dt, t);
      // The finale saves 'done' before the cloak and road shots.
      if (E.shot || E.look || E.cam0) this.wwCam(dt);
      if (E.drops && E.drops.length) {
        for (let i = E.drops.length - 1; i >= 0; i--) {
          const d = E.drops[i];
          d.t += dt;
          if (d.m.glbNode) d.m.glbNode.position.y = d.base + d.h * Math.max(0, 1 - d.t * d.t / d.duration ** 2);
          if (d.t >= d.duration) {
            E.drops.splice(i, 1);
            if (d.impact && !d.m.dead && this.currentZone === ZONE) d.impact();
          }
        }
      }
      const st = this.wwState(); if (!st) return r;
      const S = this.wwSites(); if (!S) return r;
      // resume after a reload: the foes of a half-played moment are gone, so put the right step back
      if (!E.init) {
        E.init = true;
        if (st.s === 'fight') st.s = 'grim';
        if (st.s === 'hounds' || st.s === 'webs') E.lostT=3;
        this.wwSave();
        if (st.s === 'matri' && st.choicePending && !(this.mmoState.storyChoices || {}).note) {
          st.s = 'well'; this.wwSave();
        }
        if (st.s === 'matri') E.matriLost = true;
        if (this.currentZone === ZONE) setTimeout(() => { if (E.recap || E.shot || this.currentZone !== ZONE) return; if (st.s === 'meet') this.wwMeetBanner(true); else this.wwNext(true); }, 1500);
      }
      this.wwChoicePoll();
      E.bt = (E.bt || 0) + dt;
      const tick = E.bt > 0.5; if (tick) E.bt = 0;
      const here = this.currentZone === ZONE, d = (v) => Math.hypot(p.pos.x - v.x, p.pos.z - v.z);
      if (!here && E.wasHere) {
        hideBanner(); this.clearOpBeacon && this.clearOpBeacon();
        if (E.shot) this.wwEndShot();
        st.gated = true;
      }
      if (here && !E.wasHere) st.gated=false;
      E.wasHere = here;
      if (E.shot || E.recap || E.wavePending || p.dead || this.isAnyModalOpen) return r;
      const s = st.s;
      if (E.scrap) return r;
      if (here && s === 'oak' && d(S.oak) < 105) this.wwBuildOak();
      if (here && s === 'grim' && d(S.vault) < 95) this.wwPrepareVault();
      if (s === 'meet') {
        if (here && d(S.syl) < 12) this.wwMeet();
        else if (tick && here) this.wwMeetBanner(false);
      } else if (s === 'hounds' || s === 'webs') {
        if (tick) {
          if (here) this.wwWaveBanner(false);
          const flag = s === 'hounds' ? '_wwHound' : '_wwWeb';
          const live = (this.monsters || []).filter((m) => m[flag] && !m.dead);
          if (here && live[0] && this.setOpBeacon) this.setOpBeacon(live[0].pos.clone());
          // A reload or streaming a wave out never counts as defeating it.
          if (!live.length && here) {
            const target = s==='hounds' ? S.syl : S.oak;
            if (d(target)>60) {
              this.setOpBeacon?.(target);
              banner('RETURN TO THE TRAIL',s==='hounds'?'Regroup with Sylwen':'Return to the Hollow Oak',0,'gold');
            } else if ((E.lostT=(E.lostT||0)+.5)>3) {
              E.lostT=0;
              if (s==='hounds') this.wwHounds(Math.max(1,HOUNDS-(st.k||0)));
              else this.wwWebs(Math.max(1,WEBS-(st.k||0)));
            }
          } else E.lostT=0;
        }
      } else if (s === 'oak') {
        if (here && !E.scrap && d(S.oak) < 17) this.wwOak();
        else if (tick && here) this.wwNext(false);
      } else if (s === 'well') {
        if (here && d(S.well) < 17) this.wwWell();
        else if (tick && here) this.wwNext(false);
        if (d(S.well) < 120) this.wwBuildPool();
      } else if (s === 'matri') {
        const m = E.matri;
        if (E.matriLost || (m && !m.dead && !this.monsters.includes(m))) {
          // after a reload or a despawn she waits in the glade again (no second entrance)
          E.matri = null;
          if (d(S.well) < 40) { E.matriLost = false; this.wwMatriarch(true); }
          else if (here && tick) { this.setOpBeacon && this.setOpBeacon(S.well); banner('★ VENOMFANG MATRIARCH', `Moonwell Glade · ${Math.round(d(S.well))} m`, 0, 'danger'); }
        } else if (tick && m && !m.dead) { this.wwMatriBanner(false); this.setOpBeacon && this.setOpBeacon(m.pos.clone()); }
      } else if (s === 'grim') {
        if (here && d(S.vault) < 22) this.wwGrim(!!st.grimSeen);
        else if (tick && here) this.wwNext(false);
      } else if (s === 'fight') {
        st.grimSeen = true;
        const m = E.grim;
        if (m && !m.dead) {
          if (!E.said50 && m.hp / m.maxHp < 0.5) { E.said50 = true; say(this, GT, 'ww_grim_half', 'Grimtooth wears all of them! You will fit nicely!', 3.4, 4000); }
          if (tick) { this.wwGrimBanner(false); this.setOpBeacon && this.setOpBeacon(m.pos.clone()); }
        }
        // the story boss left without a kill (despawned, or the hero ran far): he waits at the vault again
        if (m && !m.dead && (!this.monsters.includes(m) || d(S.vault) > 140)) {
          const i = this.monsters.indexOf(m); if (i >= 0 && this.removeMob) this.removeMob(m, i);
          E.grim = null; st.s = 'grim'; this.wwSave(); this.wwNext(true);
        }
      }
      return r;
    },
    wwCam(dt) {
      const E = this._ww, p = this.player;
      const wide = E.shot && E.shot.pitch != null;
      if (wide && !E.cam0) E.cam0 = { pitch: this.cameraPitch == null ? 0.6454 : this.cameraPitch, zoom: this.cameraZoom };
      if (E.cam0) {
        const k = Math.min(1, dt * 1.6);
        const tp = wide ? E.shot.pitch : E.cam0.pitch, tz = wide ? Math.max(5, Math.min(30, E.cam0.zoom + E.shot.zoom)) : E.cam0.zoom;
        this.cameraPitch += (tp - this.cameraPitch) * k; this.cameraZoom += (tz - this.cameraZoom) * k;
        if (!wide && Math.abs(this.cameraPitch - E.cam0.pitch) < 0.01 && Math.abs(this.cameraZoom - E.cam0.zoom) < 0.1) { this.cameraPitch = E.cam0.pitch; this.cameraZoom = E.cam0.zoom; E.cam0 = null; }
      }
      if (E.shot) {
        E.shot.t += dt;
        if (this.opCamFace) this.opCamFace({ pos: E.shot.at }, dt);
        this._camLookTarget = (this._camLookTarget || V(0, 0, 0)).copy(E.shot.at);
        this._camLookBlend = Math.min(0.5, (this._camLookBlend || 0) + dt * 2); E.look = true;
        if (E.shot.t > (E.shot.max || 12) || p.dead) this.wwEndShot();
      } else if (E.look) {
        this._camLookBlend = Math.max(0, (this._camLookBlend || 0) - dt * 2.2);
        if (this._camLookBlend < 0.005) { this._camLookBlend = 0; this._camLookTarget = null; E.look = false; }
      }
    },
    wwTickFx(dt, t) {
      const E = this._ww; if (!E) return;
      if (E.uTime) E.uTime.value += dt;   // the cloaks' wind
      if (E.pool) {
        const U = E.pool.userData, W = U.water.material.uniforms;
        W.uTime.value += dt;
        const want = U.glintWant === 0 ? 0 : 1;
        W.uGlint.value += (want - W.uGlint.value) * Math.min(1, dt * 1.5);
        U.glint.material.opacity = (0.35 + 0.25 * Math.sin(t * 3.1)) * W.uGlint.value;
        // far away: the pool goes (it is rebuilt when the hero comes back)
        if (this.player && Math.hypot(this.player.pos.x - E.pool.position.x, this.player.pos.z - E.pool.position.z) > 260) { disposeObj(E.pool); E.pool = null; }
      }
      if (E.blade) {
        const D = E.blade.userData; D.t += dt;
        if (!D.sink) D.rise = Math.min(1, D.rise + dt / 2.6); else D.rise = Math.max(0, D.rise - dt / 3);
        const e = D.rise * D.rise * (3 - 2 * D.rise);
        E.blade.position.y = D.gy - 0.6 + e * 2.1 + Math.sin(t * 1.4) * 0.05 * e;
        E.blade.rotation.y += dt * 0.35;
        E.blade.rotation.z = Math.sin(t * 0.7) * 0.06;
        const glow = Math.max(0, Math.min(1, (D.t - 2.4) / 1.2)) * (D.sink ? D.rise : 1);
        D.etch.material.opacity = glow * (0.75 + 0.25 * Math.sin(t * 4));
        D.halo.material.opacity = glow * 0.35;
        if (D.sink && D.rise <= 0) { disposeObj(E.blade); E.blade = null; }
      }
      if (E.oak && this.player && Math.hypot(this.player.pos.x - E.oak.position.x, this.player.pos.z - E.oak.position.z) > 300) { disposeObj(E.oak); E.oak = null; }
      if (E.vault) {
        E.vault.userData.glow.material.opacity = 0.35 + 0.2 * Math.sin(t * 2.4);
        if (this.player && Math.hypot(this.player.pos.x - E.vault.position.x, this.player.pos.z - E.vault.position.z) > 200) { disposeObj(E.vault); E.vault = null; }
      }
      if (E.fx && E.fx.length) {
        E.fx = E.fx.filter((o) => {
          const D = o.userData; D.t += dt;
          if (D.kind === 'puff') {
            const a = o.geometry.attributes.position;
            for (let i = 0; i < D.vel.length; i++) {
              const v = D.vel[i]; v[0] *= 1 - dt * 1.8; v[2] *= 1 - dt * 1.8; v[1] = v[1] * (1 - dt * 1.5) + dt * 0.6;
              a.array[i * 3] += v[0] * dt; a.array[i * 3 + 1] += v[1] * dt; a.array[i * 3 + 2] += v[2] * dt;
            }
            a.needsUpdate = true;
            o.material.opacity = Math.max(0, 1 - D.t / D.life); o.material.size = 0.5 * (1 - 0.5 * D.t / D.life);
          } else if (D.kind === 'leaves') {
            const a = o.geometry.attributes.position;
            D.seed.forEach((s, i) => {
              const y = Math.max(D.floor + 0.05, s.y - D.t * s.v);
              a.array[i * 3] = s.x + Math.sin(D.t * 1.6 + s.ph) * s.sw; a.array[i * 3 + 1] = y; a.array[i * 3 + 2] = s.z + Math.cos(D.t * 1.3 + s.ph) * s.sw * 0.6;
            });
            a.needsUpdate = true;
            o.material.opacity = D.t > D.life - 1.5 ? Math.max(0, (D.life - D.t) / 1.5) : 1;
          } else if (D.kind === 'dust') {
            const k = Math.min(1, D.t / D.life), e = 1 - (1 - k) * (1 - k);
            o.scale.setScalar(0.5 + e * D.size); o.material.opacity = 0.5 * (1 - k);
          } else if (D.kind === 'silk') {
            o.material.opacity = 0.75 * Math.max(0, 1 - D.t / D.life);
          }
          if (D.t >= D.life) { disposeObj(o); return false; }
          return true;
        });
      }
    }
  });
})();
