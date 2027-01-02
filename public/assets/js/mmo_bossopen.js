/* =============================================================================
 * Chrono-Rift — the opening: Ignaroth comes through the rift (every new player; ?bossopen=0 = off)
 *
 *  The story, beat by beat (wraps the first fight in mmo_prologue.js):
 *   1. OMEN      a tear opens in the sky over the Meadows; embers drift down. Lyra, keeper of the Rift
 *                Gate, fights beside the hero (the AI ranger companion).
 *   2. EMBERS    the "monsters" are ember spawn (whelps and imps) tumbling out of the rift. They are
 *                not invading: they are fleeing something. Quick kills from the first seconds.
 *   3. TEAR      a moment later the rift splits wide and the ground shakes.
 *   4. ARRIVAL   Ignaroth glides out of the rift, sweeps low over the hero and lands at the breach:
 *                slow motion, roar, title card (mmo_epic.js boss intro).
 *   5. THE STAND it fights where it landed. A readable loop: roar · take off · DIVE BURN along a red line
 *                (mmo_bossfx.js) · lands SIDE-ON with a wing exposed ("strike its wing!") · stomp ring.
 *                It cannot be killed here; its wings can be broken (mmo_giants.js break parts).
 *   6. WING BREAK the wing cracks; it staggers. Lyra uses the moment to seal the rift.
 *   7. RETREAT   Ignaroth flees through the closing tear. The sky clears. Hook: it will return, hunt it
 *                at Level 28 in the Scorched Badlands. The opening carries on as before.
 *  Kept short (play data: new players quit at ~80 s): Lyra steps in at 50 s (20 s on phones); while a wing is exposed every hit
 *  goes into it; it gives way easily from the second landing.
 *  Phones: the model starts loading with the fight; light effects; under ~15 fps for a while the
 *  stand is cut short (Lyra seals the rift early). mmo_track.js reports this opening as op 3.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  window.CR_OPB = new URLSearchParams(location.search).get('bossopen') !== '0';

  const WB = () => { const z = (M.ZONES || []).find((q) => q.worldBoss && q.worldBoss.type === 'ember_wyrm'); return z && z.worldBoss; };
  const UI = () => window.CR_OP_UI || { talk() {}, voiced() {}, heroTalk() {}, caption() {}, hideTalk() {}, LYRA: ['Lyra', 'assets/icons/portrait_lyra.webp'] };
  const lyra = (text, secs) => { const u = UI(); u.talk(u.LYRA[0], u.LYRA[1], text, secs || 5); };
  const lyraV = (g, id, text, secs, maxWait) => {
    const u = UI();
    if (u.voiced && g) u.voiced(g, id, u.LYRA[0], u.LYRA[1], text, secs || 5, maxWait);
    else lyra(text, secs);
  };
  // seconds of speech still to come (the line being spoken plus those waiting their turn)
  const talkLeft = () => { const u = UI(); return u.speechLeft ? u.speechLeft() : 0; };
  const HERO_REPLIES_1 = {
    vanguard: "Stand behind my shield, Lyra—we're pushing that dragon back together!",
    ranger: "A giant wyrm? Good—bigger target for my arrows! Let's clip its wings!",
    arcanist: "Lend me your astral light, Lyra—together we'll seal the sky!",
    berserker: "Now that's a real fight! Let's bring this dragon crashing down!",
  };
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const NEW = () => !!window.CR_WYRM;                                   // the stand itself lives in mmo_wyrm.js
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const EMBERS = { meadow_slime: ['lava_whelp', 'Ember Whelp'], field_rat: ['inferno_imp', 'Ember Imp'], cluckbeast: ['lava_whelp', 'Ember Whelp'] };

  function banner(title, count, frac, cls) {
    const b = document.getElementById('cr-op-banner'); if (!b) return;
    const t = b.querySelector('.t'), c = b.querySelector('.c'), i = b.querySelector('.bar i');
    const width = Math.round(Math.max(0, Math.min(1, frac || 0)) * 100) + '%';
    const name = 'on' + (cls ? ' ' + cls : '');
    if (t.textContent !== title) t.textContent = title;
    if (c.textContent !== (count || '')) c.textContent = count || '';
    if (i && i.style.width !== width) i.style.width = width;
    if (b.className !== name) b.className = name;
  }

  window.CR_OP_BANNER = banner;

  // ---- the tear in the sky: a glowing jagged slit that opens, flickers and closes ----
  const RIFT_V = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const RIFT_F = `
    uniform float uOpen; uniform float uTime; varying vec2 vUv;
    float h(float n) { return fract(sin(n) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      float a = h(i.x + i.y * 57.0), b = h(i.x + 1.0 + i.y * 57.0), c = h(i.x + (i.y + 1.0) * 57.0), d = h(i.x + 1.0 + (i.y + 1.0) * 57.0);
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
    void main() {
      float y = vUv.y;
      float jag = (vn(vec2(y * 14.0, uTime * 0.7)) - 0.5) * 0.18 + (vn(vec2(y * 40.0, 3.0)) - 0.5) * 0.06;
      float dx = abs(vUv.x - 0.5 + jag * uOpen);
      float w = uOpen * (0.05 + 0.16 * sin(y * 3.14159)) * (0.75 + 0.5 * vn(vec2(y * 6.0, uTime * 1.3)));
      // a dark void with a burning rim: reads against a bright day sky as well as at night
      float voidM = smoothstep(w * 0.85, w * 0.35, dx);
      float rim = smoothstep(w * 1.5 + 0.004, w * 0.85, dx) - voidM;
      float glow = smoothstep(w * 4.0 + 0.03, w * 1.2, dx) * 0.5;
      float ends = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.88, y);
      float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + y * 9.0);
      vec3 voidC = mix(vec3(0.10, 0.02, 0.16), vec3(0.35, 0.08, 0.5), vn(vec2(y * 10.0, uTime * 0.8)) * 0.6);
      vec3 rimC = vec3(1.0, 0.55, 0.18) * 1.6 * pulse;
      vec3 col = voidM * voidC + rim * rimC + glow * vec3(0.9, 0.35, 0.6);
      float a = clamp(voidM * 0.95 + rim + glow * 0.6, 0.0, 1.0) * ends * clamp(uOpen * 3.0, 0.0, 1.0);
      gl_FragColor = vec4(col / max(a, 0.001), a);
    }`;
  function makeRift(scene) {
    const mat = new THREE.ShaderMaterial({ uniforms: { uOpen: { value: 0 }, uTime: { value: 0 } }, vertexShader: RIFT_V, fragmentShader: RIFT_F, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, fog: false });
    mat.userData.noTerrain = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.frustumCulled = false; m.renderOrder = 20; scene.add(m);
    return m;
  }
  window.CR_MAKE_RIFT = makeRift;                                      // the same tear, for the Meadows story (mmo_meadows.js)

  // quadratic bezier through 3 points (with height): the arrival and retreat flights
  const bez = (a, b, c, t) => { const u = 1 - t; return V(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); };

  const orig = { startPrologue: GP.startPrologue, finishPrologue: GP.finishPrologue, updateMMOWorld: GP.updateMMOWorld, bossHit: GP.bossHit, prologueWave: GP.prologueWave, updateBossAI: GP.updateBossAI };

  Object.assign(GP, {
    startPrologue() {
      const pro = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      this._bossPending = !pro && window.CR_OPB;
      const r = orig.startPrologue.apply(this, arguments);
      this._bossPending = false;
      const O = this._op;
      if (O && !this._opLyra && window.CR_OPB) {
        const toward = V(O.C.x - O.P.x, 0, O.C.z - O.P.z).normalize();
        const B = O.boss = { state: 'omen', t: 0, st: 0, toward, said: {}, cycles: 0 };
        try { this.crPreloadWyrm(); } catch (e) { /* loads on spawn */ }
        // the tear in the sky: drive mmo_sky.js's Sky Dome Rift directly (or fall back to local shader billboard)
        B.riftPos = V(O.C.x + toward.x * 40, 0, O.C.z + toward.z * 40);
        B.riftPos.y = (this.terrainVisualHeight ? this.terrainVisualHeight(B.riftPos.x, B.riftPos.z) : 0) + 20;
        if (this.setSkyRiftState) {
          this.setSkyRiftState({ scale: 1.18 });
        } else {
          B.rift = makeRift(this.scene); B.rift.position.copy(B.riftPos); B.rift.scale.set(22, 38, 1);
        }
        if (this.cvSetSkyRift) this.cvSetSkyRift(1.35, 0.7);
        B.riftOpen = 0.45;
        // Lyra fights beside the hero
        B.squad = this.mmoState ? this.mmoState.squad : undefined;
        try { if (this.spawnAICompanions) this.spawnAICompanions(1); } catch (e) { /* the fight works without her */ }
        if (this.mmoState) this.mmoState.squad = B.squad;
        // Mockup 1 live prologue opening: Golden Barrier Dome, world speech, right objective
        if (this.storyEnsureUI) {
          this.storySetDome(true, 0.0);
          this.storyObjective('DEFEND THE GATEWAY');
          const ly = this.aiAllies && this.aiAllies[0];
          setTimeout(() => {
            if (this._op !== O) return;
            // the Signal whispers through the darkening sky (after Lyra's introduction, in its turn)
            if (UI().voiced) UI().voiced(this, 'bo_signal_0', 'The Signal', 'assets/icons/ui_sigil.webp', 'Anchor-Seven… Seraph… do not seal the gate…', 3.5);
          }, 500);
        }
        // start the dragon model now: it is needed in ~15 s
        const wb = WB(); if (wb && wb.model && this.ensureMobModel) { try { this.ensureMobModel(wb.model, () => {}); } catch (e) { /* loads on spawn */ } }
      }
      return r;
    },

    // ember spawn, not meadow animals: whelps and imps tumbling out of the rift
    prologueWave(list, hpMul) {
      const O = this._op;
      if (!O || !(O.boss || this._bossPending)) return orig.prologueWave.apply(this, arguments);
      const before = O.mobs.length;
      const mapped = list.map(([type, lv]) => [EMBERS[type] ? EMBERS[type][0] : type, lv]);
      const r = orig.prologueWave.call(this, mapped, hpMul);
      O.mobs.slice(before).forEach((m) => {
        const e = Object.values(EMBERS).find((x) => x[0] === m.typeKey);
        if (e) { m.name = e[1]; m.ranged = false; if (this.drawMobNameplate) try { this.drawMobNameplate(m); } catch (err) { /* plate redraws later */ } }
        if (this.spawnRiftCrack && m.pos) this.spawnRiftCrack(m.pos, { scale: 0.9, dur: 4.6 });
      });
      return r;
    },

    // called while the loading-screen hero pick is up (mmo_account.js): fetch the ember spawn and Ignaroth now,
    // so their download and parse don't stutter the first fight (phones quit there in the first 15-30 s)
    // Ignaroth's model (1.6-2.5 MB) must be in hand before the sky tears: fetched only at the tear, a phone on a
    // slow connection got it too late, the flight was skipped and he stayed parked out of sight in the rift
    crPreloadWyrm() {
      if (this._opWyrmPre || !this.ensureMobModel) return;
      this._opWyrmPre = true;
      const wb = WB();
      ['giant/ignaroth', wb && wb.model].forEach((k) => { if (k) { try { this.ensureMobModel(k, () => {}); } catch (e) { /* loads on spawn */ } } });
    },

    crPreloadOpening() {
      try { this.crPreloadWyrm(); } catch (e) { /* loads on spawn */ }
      if (this._opPre || !window.CR_OPB || !this.ensureMobModel) return;
      this._opPre = true;
      const T = M.MOB_TYPES || {}, keys = new Set();
      Object.values(EMBERS).forEach((e) => { const d = T[e[0]]; if (d && d.model) keys.add(d.model); });
      const wb = WB(); if (wb && wb.model) keys.add(wb.model);
      keys.forEach((k) => { try { this.ensureMobModel(k, () => {}); } catch (e) { /* loads on spawn */ } });
      if (!/[?&]warm=0/.test(location.search)) setTimeout(() => { try { this.crWarmWorld(); } catch (e) { /* compiles on first frame instead */ } }, 400);
    },

    // Compile the world's shaders while the hero cards are up, a few per tick, instead of all at once on the
    // first frame after the pick: a new player's browser has no shader cache, and that first frame froze for
    // 5 s on a desktop (longer on phones), then the fight's monsters and Super Spells froze it again.
    // Each material is compiled on a stand-in object (same mesh, skin and material) in a scratch scene with
    // the same kinds of lights, fog and environment, so three.js keys and reuses the same shader later.
    // Stops once the hero is in the world. ?warm=0 turns it off.
    crWarmWorld() {
      const r = this.renderer, sc = this.scene, cam = this.camera;
      // The first playable scene has its own light rig and fog. Preparing the
      // hidden town here blocks card input and warms different shader variants.
      if (window.CR_COVE && (window.CR_PICKING || window.CR_TITLE_DISMISSED)) return;
      if (this._warmW || !r || !r.compile || !r.properties || !sc || !cam || this.isInWorld) return;
      const tmp = new THREE.Scene();
      tmp.fog = sc.fog; tmp.environment = sc.environment || null;
      sc.traverseVisible((o) => {
        if (!o.isLight || o.parent === tmp) return;
        const L = o.isDirectionalLight ? new THREE.DirectionalLight() : o.isPointLight ? new THREE.PointLight() : o.isSpotLight ? new THREE.SpotLight()
          : o.isHemisphereLight ? new THREE.HemisphereLight() : o.isAmbientLight ? new THREE.AmbientLight() : o.isLightProbe ? new THREE.LightProbe() : null;
        if (!L) return;
        L.castShadow = !!o.castShadow; L.layers.mask = o.layers.mask; tmp.add(L);
      });
      const lights = tmp.children.slice();
      const W = this._warmW = { q: [], seen: new WeakSet(), t0: performance.now(), passes: 0 };
      const fresh = (m) => m && !W.seen.has(m) && !(r.properties.get(m) || {}).program;
      const collect = (root) => root && root.traverse && root.traverse((o) => {
        if (!o.material || o.isLight) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (!mats.some(fresh)) return;
        mats.forEach((m) => W.seen.add(m));
        W.q.push(o);
      });
      const fill = () => {
        W.passes++;
        collect(sc);
        Object.values(this.modelCache || {}).forEach(collect);          // the preloaded embers, Ignaroth and Lyra
      };
      const stand = (o) => { const p = Object.create(o); p.parent = tmp; p.children = []; return p; };
      const step = () => {
        if (this.isInWorld || performance.now() - W.t0 > 30000) { this._warmQDone = true; return; }
        if (!W.q.length) {
          if (W.passes < 3) fill();                                      // later passes pick up models that finished loading
          else if (this._super && !this._superWarm && this.superPrewarm) { this.superPrewarm(); }
          else if (this._superWarmQ && this.superWarmStep && !this.isInWorld) {
            const tm0 = r.toneMapping;
            r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            try { this.superWarmStep(); } finally { r.toneMapping = tm0; }
          } else { this._warmQDone = true; return; }
          setTimeout(step, (W.q.length || this._superWarmQ) ? 30 : 600);
          return;
        }
        const s = performance.now(), tm0 = r.toneMapping;
        // the shader key includes tone mapping: use the world's (mmo_sky.js renderFrame: none under the
        // bloom composer, ACES without it), not the title screen's
        r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        try {
          while (W.q.length && performance.now() - s < 45) {
            tmp.children = lights.slice();
            for (let n = 0; n < 3 && W.q.length; n++) tmp.children.push(stand(W.q.shift()));
            r.compile(tmp, cam);
          }
        } catch (e) { W.q.length = 0; W.passes = 3; }
        r.toneMapping = tm0;
        tmp.children = lights.slice();
        setTimeout(step, 30);
      };
      step();
    },

    // the breach is only "held" once Ignaroth is gone
    finishPrologue() {
      const O = this._op;
      if (O && O.boss && O.boss.state !== 'done' && !O.done) { if (O.boss.state === 'omen') O.boss.cleared = true; return; }   // the omen moves on in its own time (after the Signal), not the instant the imps fall
      return orig.finishPrologue.apply(this, arguments);
    },

    // the scripted dragon ignores the boss AI rotation
    updateBossAI(m) {
      if (m && m._scripted) return { moving: false, engaged: true };
      return orig.updateBossAI.apply(this, arguments);
    },

    bossHit(m, mult, label) {
      if (m && m._opWyrm) {
        const B = this._op && this._op.boss;
        if (B && B.state === 'climax') return 0; // protected inside Lyra's dome during climax
        const p = this.player, cap = Math.round((p.maxHp || 500) * 0.18);
        if (p.dodgeTimer > 0) return orig.bossHit.call(this, m, mult, label);
        if (m.dmg > 0 && m.dmg * mult > cap) mult = cap / m.dmg;
        if ((p.hp || 0) - Math.round(m.dmg * mult) < p.maxHp * 0.25) mult = 0.01;
      }
      return orig.bossHit.call(this, m, mult, label);
    },

    opSetState(s) { const B = this._op && this._op.boss; if (!B) return; B.state = s; B.st = 0; B.step = 0; },
    // point at the R / ultimate button: a pulsing ring and a 'TAP!' tag above it (?ultcall=0 turns it off)
    opUltCall(on) {
      if (!!on === !!this._ultCallOn) return;
      this._ultCallOn = !!on;
      try { if (this.updateSkillLocks) this.updateSkillLocks(); } catch (e) { /* the lock look catches up on its own */ }
      const slot = document.getElementById('slot-5'); if (!slot) return;
      if (!document.getElementById('cr-ultcall-css')) {
        const st = document.createElement('style'); st.id = 'cr-ultcall-css';
        st.textContent = '#slot-5.cr-ultcall { animation: crUltPulse .9s ease-in-out infinite !important; z-index: 30; overflow: visible !important; }'
          + ' @keyframes crUltPulse { 0%,100% { transform: scale(1); box-shadow: 0 0 0 2px #ffe08a, 0 0 18px 4px rgba(255,190,80,.7); } 50% { transform: scale(1.16); box-shadow: 0 0 0 3px #fff3c4, 0 0 34px 10px rgba(255,170,60,.95); } }'
          + ' #cr-ultcall-tag { position: absolute; left: 50%; bottom: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; pointer-events: none;'
          + ' font: 800 13px/1 Cinzel, Georgia, serif; letter-spacing: .08em; color: #2a1600; background: linear-gradient(#ffe9a8, #ffb84a); padding: 7px 11px; border-radius: 8px;'
          + ' box-shadow: 0 4px 16px rgba(0,0,0,.45); animation: crUltBob .9s ease-in-out infinite; }'
          + ' #cr-ultcall-tag:after { content: ""; position: absolute; left: 50%; top: 100%; margin-left: -7px; border: 7px solid transparent; border-top-color: #ffb84a; }'
          + ' @keyframes crUltBob { 0%,100% { transform: translateX(-50%); } 50% { transform: translate(-50%,-6px); } }'
          + ' body.touch-ui #cr-ultcall-tag { font-size: 15px; padding: 8px 12px; }';
        document.head.appendChild(st);
      }
      slot.classList.toggle('cr-ultcall', !!on);
      let tag = document.getElementById('cr-ultcall-tag');
      if (on && !tag) {
        tag = document.createElement('div'); tag.id = 'cr-ultcall-tag';
        tag.textContent = document.body.classList.contains('touch-ui') ? 'ULTIMATE READY · TAP!' : 'ULTIMATE READY · PRESS R';
        slot.appendChild(tag);
      } else if (!on && tag) tag.remove();
    },
    opAnim(m, clip, force) {
      if (!m || !m.mixer || !this.playEntityAnim) return;
      // a loop that is already running keeps its place: starting it over showed one frame of the bare rig, tail first
      this.playEntityAnim(m, clip, force !== false && !(m.activeAction && m.actions && m.actions[clip] === m.activeAction && m.activeAction.isRunning() && /^(Fly|Glide|Idle_Loop)$/.test(clip)));
      const B = this._op && this._op.boss;
      if (B) B.want = /^(Fly|Glide|Dive|Idle_Loop)$/.test(clip) ? clip : null;     // loops are held every frame
    },

    opSpawnWyrm(posOpt) {
      const O = this._op || {}, B = O.boss || { riftPos: posOpt || (this.player && this.player.pos ? this.player.pos.clone().add(new THREE.Vector3(0, 0, 16)) : new THREE.Vector3(0, 0, 16)) };
      const wb = WB(); if (!wb) return null;
      const L = this.player.level || 1;
      const def = Object.assign({}, wb, { lv: L + 2, height: 17, hover: 0, adds: 'lava_whelp', phases: [{ hp: 1, gap: 99, rotation: ['diveburn'] }], names: { diveburn: 'Dive Burn' } });
      const m = this.createWorldMob('op_wyrm_' + Date.now().toString(36), { type: 'ember_wyrm', name: 'Ignaroth', level: L + 2, bossDef: def }, B.riftPos.x, B.riftPos.z, null);
      m._opWyrm = true; m._scripted = true; m.isAdd = true;
      // this dragon lives only on this device: a player who is not the room host must not pull it back to
      // a network position (it would snap to where it spawned whenever it flies more than 10 m away)
      try { Object.defineProperty(m, 'targetPos', { configurable: true, get() { return m.pos; }, set() { /* ignore */ } }); } catch (e) { /* keep going */ }
      m.maxHp = Math.max(800, Math.round(M.mobHp(Math.max(1, L)) * 90)); m.hp = m.maxHp;
      m.dmg = Math.max(1, Math.round(M.mobDmg(Math.max(1, L)) * 0.9));
      m.hover = 30;
      const S = this.giantOf && this.giantOf(m);
      if (S) { S.told = true; S.parts.forEach((q) => { q.max = q.hp = Math.round(m.maxHp * (q.effect === 'wing' ? 0.03 : 0.08)); }); }
      m.bossState = { phase: 0, rot: 0, cd: 99, cast: 0, engaged: false, resetT: 0, swing: 99 };
      return m;
    },

    // the arrival and the retreat happen in the sky: pull the camera back and tilt it up so the flight is
    // seen (on a phone the default view looks down at the ground); give it back before the stand
    opCamera(B, dt) {
      const ak = B.state === 'arrive' ? Math.min(1, B.st / 3.6) : 0;
      const rk = B.state === 'retreat' ? Math.min(1, B.st / 3.4) : 0;
      const tearLook = B.state === 'tear' && B.st > 1.0;
      const sky = tearLook || (B.state === 'arrive' && ak < 0.55) || (B.state === 'retreat' && rk < 0.58) || B.state === 'seal';
      const clash = B.state === 'broken' || B.state === 'climax' || B.state === 'seal';
      const fight = B.state === 'stand' || B.state === 'broken' || B.state === 'omen' || (B.state === 'tear' && !tearLook) || (B.state === 'arrive' && ak >= 0.55) || (B.state === 'retreat' && rk >= 0.58);
      if ((sky || fight) && B.cam0 == null) B.cam0 = { zoom: this.cameraZoom, pitch: this.cameraPitch == null ? 0.6454 : this.cameraPitch, fov: this._baseFov || (this.camera && this.camera.fov) || 44 };
      if (B.cam0 == null) return;
      // Hold the exit arc until the wyrm has cleared the player. Ease the
      // last part of the same shot all the way back to the saved orbit.
      if (rk >= .58) {
        const from = B.returnView ||= {zoom:this.cameraZoom, pitch:this.cameraPitch,
          fov:this._baseFov || B.cam0.fov, look:this._camLookBlend || 0};
        const t = THREE.MathUtils.smootherstep(rk, .58, 1);
        this.cameraZoom = THREE.MathUtils.lerp(from.zoom, B.cam0.zoom, t);
        this.cameraPitch = THREE.MathUtils.lerp(from.pitch, B.cam0.pitch, t);
        this._baseFov = THREE.MathUtils.lerp(from.fov, B.cam0.fov, t);
        this._camLookBlend = from.look * (1 - THREE.MathUtils.smoothstep(rk,.58,.82));
        return;
      }
      const k = 1 - Math.exp(-dt * 1.85);
      const m = B.m;
      if (clash && m?.pos && this.player?.pos) {
        // Frame the clash from the sea, clear of the inland cliff, leaving
        // both the shield and the moving jaw in frame. Respect manual orbit.
        const p = this.player.pos;
        const target = this.aiAllies?.[0]?.pos || p;
        const dx = m.pos.x - target.x, dz = m.pos.z - target.z;
        if (B.fireSide == null && Math.abs(dx) > .05) B.fireSide = dx >= 0 ? 1 : -1;
        // The orbit pivots on the player, who can chase the staggered wyrm.
        // Cancel their travel along the breath axis so the near wing cannot
        // eclipse the jet. Keep a slight view into the open jaw.
        const along = ((p.x - target.x)*dx + (p.z - target.z)*dz) / Math.max(1, Math.hypot(dx,dz));
        const angle = Math.acos(THREE.MathUtils.clamp((along + 3) / Math.max(24, this.cameraZoom), -.3, .72));
        this.opCamFace(m, dt, (B.fireSide || 1) * angle, target);
        const h = this.terrainVisualHeight?.(target.x,target.z) || 0;
        (this._camLookTarget ||= V(0,0,0)).set(target.x + dx*.43, h+7.35, target.z + dz*.43);
        this._camLookBlend = Math.min(1, (this._camLookBlend || 0) + dt*1.9);
        const tight = Math.max(0, 1.65 - (this.camera?.aspect || 1.78));
        this.cameraZoom += (32 + Math.min(9,tight*11) - this.cameraZoom) * k;
        this.cameraPitch += (.32 - this.cameraPitch) * k;
        this._baseFov = THREE.MathUtils.lerp(this._baseFov || B.cam0.fov, B.cam0.fov + 6, k);
        return;
      }
      if (B.state === 'tear' && B.riftPos) this.opCamFace({ pos: B.riftPos }, dt);
      else if (B.state === 'arrive' && m?.pos) {
        // Facing the passing dragon would spin the view 180 degrees twice.
        if (ak < .35) this.opCamFace(m, dt);
        else if (B.land) {
          // A three-quarter view separates the hero and wing silhouettes.
          // Keep the player's aim unchanged once combat starts.
          this.opCamFace(B.landingFocus ||= { pos: B.land }, dt, -.79*THREE.MathUtils.smoothstep(ak,.42,.86));
        }
      }
      // Keep the wings framed on narrower windows. Ease out of the
      // overhead track before the pass, then settle on the landing site.
      const aspect = this.camera?.aspect || 1.78;
      const extra = Math.min(3.5, Math.max(0, (1.65 - aspect) * 6));
      const approach = B.state === 'arrive' ? sm(Math.min(1, ak / .36)) * (1 - sm(Math.max(0, (ak - .43) / .57))) : 0;
      // A 17 m wyrm can fill the entire vertical orbit when the player
      // closes to melee range. Make room before the landing and ease out
      // again for the dive, keeping the red line and player in frame.
      let close = 0;
      if (B.state === 'arrive') close = THREE.MathUtils.smoothstep(ak, .58, .93);
      else if (B.state === 'stand' && m?.pos && this.player?.pos) {
        close = 1 - THREE.MathUtils.smoothstep(m.pos.distanceToSquared(this.player.pos), 100, 400);
        if (B.step === 'aim' || B.step === 'dive') close = 0;
      }
      B.closeFrame = (B.closeFrame || 0) + (close - (B.closeFrame || 0)) * (1 - Math.exp(-dt * 4));
      const tz = tearLook ? Math.min(30, B.cam0.zoom + 12) : (sky ? Math.min(30, B.cam0.zoom + 11) : (B.state === 'omen' ? Math.min(30, B.cam0.zoom + 3) : (fight ? Math.min(30, B.cam0.zoom + 8) : B.cam0.zoom)));
      const tp = tearLook ? 0.16 : (B.state === 'arrive' ? (ak < 0.55 ? 0.18 : 0.2) : (sky ? 0.22 : (B.state === 'omen' ? Math.max(0.4, B.cam0.pitch - 0.2) : (fight ? Math.max(0.42, B.cam0.pitch - 0.12) : B.cam0.pitch))));
      this.cameraZoom += (Math.min(30 + 4*B.closeFrame, tz + (fight || sky ? extra : 0) + B.closeFrame * 11) - this.cameraZoom) * k;
      // A higher sight line brings the head and the player into the
      // same frame on landing. The dive still uses its low warning angle.
      this.cameraPitch += (tp + (B.state === 'arrive' ? 0 : .13) * B.closeFrame - this.cameraPitch) * k;      // coming down he is seen from below: his head stays in the picture
      const baseFov = B.cam0.fov || 44;
      const tgtFov = (tearLook || (B.state === 'arrive' && ak < 0.55)) ? baseFov + 5 : baseFov;
      if (typeof this._baseFov !== 'number') this._baseFov = baseFov;
      this._baseFov += (tgtFov + approach * 3.5 + B.closeFrame * 14 - this._baseFov) * (1 - Math.exp(-dt * 2.2));
      // Aim camera genuinely upward into the splitting sky rift & track Ignaroth live during early burst/retreat only
      if (tearLook && B.riftPos) {
        this._camLookTarget = (this._camLookTarget || V(0, 0, 0)).copy(B.riftPos);
        this._camLookBlend = Math.min(0.68, (this._camLookBlend || 0) + dt * 2.2);
      } else if (B.state === 'arrive' && m?.pos && B.land) {
        const ty = this.terrainVisualHeight ? this.terrainVisualHeight(m.pos.x, m.pos.z) : 0;
        const pass = THREE.MathUtils.smoothstep(ak, .35, .73);
        const look = this._camLookTarget || (this._camLookTarget = V(0,0,0));
        look.set(m.pos.x, (m.hover || 0) + 5 + ty, m.pos.z);
        look.x += (B.land.x - look.x) * pass;
        look.z += (B.land.z - look.z) * pass;
        look.y -= pass * ((m.hover || 0) * .3 + .4);
        this._camLookBlend = .68 - .24 * pass;
        // and as he settles: look up and step back until the top of his head is in, then no further
        if (ak > .5 && this.camera) {
          const top = V(m.pos.x, (m.hover || 0) + 15 + ty, m.pos.z).project(this.camera), want = top.z < 1 ? THREE.MathUtils.clamp((top.y - .7) * 2.4, 0, 1) : 1;
          B.rise = (B.rise || 0) + (want - (B.rise || 0)) * (1 - Math.exp(-dt * (want > (B.rise || 0) ? 7 : 1.2)));
          look.y += 9 * B.rise; this._camLookBlend += .3 * B.rise; this.cameraZoom = Math.min(40, this.cameraZoom + 14 * dt * B.rise);
        }
      } else if (B.state === 'stand' && B.closeFrame > .015 && this.player?.pos) {
        const p = this.player.pos;
        const y = this.terrainVisualHeight?.(p.x,p.z) || 0;
        this._camLookTarget = (this._camLookTarget || V(0,0,0)).set(p.x,y+9.15,p.z);
        this._camLookBlend = .71 * B.closeFrame;
      } else if (B.state === 'retreat' && rk < 0.58 && m && m.pos) {
        const ty = this.terrainVisualHeight ? this.terrainVisualHeight(m.pos.x, m.pos.z) : 0;
        this._camLookTarget = (this._camLookTarget || V(0, 0, 0)).set(m.pos.x, (m.hover || 0) + 5 + ty, m.pos.z);
        this._camLookBlend = Math.min(0.62, (this._camLookBlend || 0) + dt * 2.0);
      } else if (this._camLookBlend) {
        this._camLookBlend = Math.max(0, this._camLookBlend - dt * 2.2);
        if (this._camLookBlend < 0.005) { this._camLookBlend = 0; this._camLookTarget = null; }
      }
    },

    opClearTether(B) {
      if (!B || !B.tether) return;
      if (this.scene) this.scene.remove(B.tether.grp);
      [B.tether.outer, B.tether.core].forEach((m) => { if (m) { m.geometry && m.geometry.dispose(); m.material && m.material.dispose(); } });
      B.tether = null;
    },

    opUpdateTether(B, dt) {
      const ly = this.aiAllies && this.aiAllies[0], p = this.player;
      if (!B || B.climaxFired || !ly || !ly.pos || !p || !p.pos || !this.scene) { this.opClearTether(B); return; }
      const lyY = (this.terrainVisualHeight ? this.terrainVisualHeight(ly.pos.x, ly.pos.z) : 0) + 1.45;
      const pY = (this.terrainVisualHeight ? this.terrainVisualHeight(p.pos.x, p.pos.z) : 0) + 1.2;
      // Write the two six-sided tubes in place. Their topology and the
      // horizontal normal of this quadratic arc never change during a pulse.
      if (!B.tether) {
        const grp = new THREE.Group(), ring = [];
        for (let j=0; j<=6; j++) ring.push([Math.cos(j*Math.PI/3),Math.sin(j*Math.PI/3)]);
        const tube = (color,opacity,order) => {
          const material = new THREE.MeshBasicMaterial({color,opacity,transparent:true,
            blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
          material.userData.noTerrain = true;
          const geometry = new THREE.CylinderGeometry(1,1,1,6,14,true);
          geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
          const mesh = new THREE.Mesh(geometry,material);
          mesh.frustumCulled = false;
          mesh.userData.noTerrain = true;
          mesh.renderOrder = order;
          grp.add(mesh);
          return mesh;
        };
        B.tether = {grp,ring,outer:tube(0xffc84d,.42,16),core:tube(0xfff5c8,.92,17),
          curve:new THREE.QuadraticBezierCurve3(), sparkT:0};
        this.scene.add(grp);
      }
      const {outer,core,curve,ring} = B.tether;
      curve.v0.set(ly.pos.x,lyY,ly.pos.z);
      curve.v1.lerpVectors(ly.pos,p.pos,.5).setY(Math.max(lyY,pY)+1.35+Math.sin(B.st*5)*.2);
      curve.v2.set(p.pos.x,pY,p.pos.z);
      const dx=p.pos.x-ly.pos.x, dz=p.pos.z-ly.pos.z, len=Math.hypot(dx,dz);
      const nx=len ? -dz/len : 1, nz=len ? dx/len : 0;
      const pulse=.08+.03*Math.sin(B.st*14);
      const a=outer.geometry.attributes.position, b=core.geometry.attributes.position;
      for (let i=0; i<=14; i++) {
        const t=i/14, x=ly.pos.x+dx*t, z=ly.pos.z+dz*t;
        const y=(1-t)*(1-t)*lyY+2*t*(1-t)*curve.v1.y+t*t*pY;
        const dy=2*((1-t)*(curve.v1.y-lyY)+t*(pY-curve.v1.y));
        const inv=1/(Math.hypot(len,dy)||1);
        for (let j=0;j<=6;j++) {
          const u=ring[j][0]*pulse, v=ring[j][1]*pulse*inv;
          const rx=nx*u-nz*dy*v, ry=len*v, rz=nz*u+nx*dy*v;
          a.setXYZ(i*7+j,x+2.2*rx,y+2.2*ry,z+2.2*rz);
          b.setXYZ(i*7+j,x+.7*rx,y+.7*ry,z+.7*rz);
        }
      }
      a.needsUpdate=b.needsUpdate=true;
      B.tether.sparkT -= dt;
      if (B.tether.sparkT <= 0 && this.vfxSparks) {
        B.tether.sparkT = 0.14;
        const pt = curve.getPoint(Math.random());
        this.vfxSparks(pt, 2, { dir: V(0, 1, 0), cone: 0.8, speed: [1.5, 3.5], life: [0.35, 0.7], cols: [0xfff0a8, 0xffbe42], width: 0.06, drag: 0.4, grav: -0.6 });
      }
    },

    // face a point, turning smoothly
    opFace(m, x, z, dt, rate) {
      const want = Math.atan2(x - m.pos.x, z - m.pos.z);
      let d = want - m.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      m.yaw += d * Math.min(1, dt * (rate || 3)); m.targetYaw = m.yaw;
    },

    // the camera swings round behind the hero to face the wyrm (?opcam=0 = off). The dive line runs from the wyrm
    // THROUGH the hero, so it often landed right where the camera was: the screen filled with wing and the exposed
    // wing was off-screen. A player turning the camera themselves wins for a few seconds.
    opCamFace(m, dt, angle = 0, anchor = null) {
      if (/[?&]opcam=0\b/.test(location.search) || !m || !m.pos || typeof this.cameraYaw !== 'number') return;
      const p = this.player; if (!p || !p.pos) return;
      const now = performance.now();
      if (typeof this._opCamSet === 'number' && Math.abs(this.cameraYaw - this._opCamSet) > 1e-4) this._opCamHold = now + 2500;
      if (now < (this._opCamHold || 0)) { this._opCamSet = this.cameraYaw; return; }
      const from = anchor || p.pos;
      const dx = m.pos.x - from.x, dz = m.pos.z - from.z;
      if (dx * dx + dz * dz < 1) return;
      const want = Math.atan2(-dx, -dz) + angle;                                   // camera offset points away from the wyrm
      let d = want - this.cameraYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.cameraYaw += d * Math.min(1, dt * 3.2);
      this._opCamSet = this.cameraYaw;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateBossOpening(dt); this._boErrT = 0; } catch (e) {
        if (!this._boErr) { this._boErr = true; console.warn('[bossopen]', e); }
        // a step that keeps throwing (a weak phone, a missing model) must never trap the player: finish the scene
        this._boErrT = (this._boErrT || 0) + dt;
        if (this._boErrT > 2.5) { this._boErrT = 0; this.opForceFinish('error'); }
      }
      try { this.opWatchdog(); } catch (e) { /* never block the frame */ }
      // the stand's 'strike the exposed wing' banner must show over the boss HUD (mmo_ui hides #cr-op-banner while a
      // boss bar is up, except in the Lyra prologue; in the v2 opening no player ever saw it)
      const fb = this._op && this._op.boss, on = !!(fb && fb.state === 'stand');
      if (on !== !!this._opFightCls) {
        this._opFightCls = on; document.body.classList.toggle('cr-opfight', on);
        if (!on) this.opUltCall(false);
        if (on && !document.getElementById('cr-opfight-css')) {
          const st = document.createElement('style'); st.id = 'cr-opfight-css';
          st.textContent = 'body.cr-opfight.cr-boss-hud-on #cr-op-banner { opacity: 1 !important; transform: translateX(-50%) !important; top: calc(282px + env(safe-area-inset-top)) !important; }'
            + ' body.touch-ui.cr-opfight.cr-boss-hud-on #cr-op-banner { top: calc(268px + env(safe-area-inset-top)) !important; }'
            + ' body.touch-ui.cr-op-clean.cr-opfight.cr-boss-hud-on #cr-op-banner { top: calc(102px + env(safe-area-inset-top)) !important; }';   // boss bar hidden: sit high
          document.head.appendChild(st);
        }
      }
    },

    // nothing in the dragon scene may hang: each beat has a time limit, then the story moves on
    opWatchdog() {
      const O = this._op, B = O && O.boss; if (!B || B.state === 'done') return;
      const LIMIT = { omen: 20, tear: 26, arrive: 10, broken: 5, climax: 12, seal: 5, retreat: 7 };
      const lim = LIMIT[B.state];
      if (B.state === 'stand' && (NEW() ? (B.standT || 0) > 110 : B.t > 65)) { this.opForceFinish('stand'); return; }
      if (lim && B.st > lim) {
        if (B.state === 'climax' || B.state === 'broken') {
          try { if (this.storyStopWyrmBreath) this.storyStopWyrmBreath(); if (this.storyHideSuperPrompt) this.storyHideSuperPrompt(); } catch (e) { /* move on */ }
          this.opSetState('seal');
        } else if (B.state === 'seal') this.opSetState('retreat');
        else if (B.state === 'omen' || B.state === 'tear' || B.state === 'arrive') this.opSetState('climax');
        else this.opForceFinish(B.state);
      }
    },

    // end the dragon scene cleanly from any state: the wyrm goes, the rift closes, the prologue carries on
    opForceFinish(why) {
      const O = this._op, B = O && O.boss; if (!B || B.state === 'done') return;
      console.warn('[bossopen] scene finished early:', why, B.state);
      const m = B.m;
      B.state = 'done';
      const safe = (f) => { try { f(); } catch (e) { /* keep going */ } };
      safe(() => this.opClearTether(B));
      safe(() => { if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false); });
      safe(() => { this._baseFov = (B.cam0 && B.cam0.fov) || 44; this._camLookBlend = 0; this._camLookTarget = null; });
      safe(() => { if (this.storyStopWyrmBreath) this.storyStopWyrmBreath(); if (this.storyHideSuperPrompt) this.storyHideSuperPrompt(); if (this.storySetDome) this.storySetDome(false, 0); });
      safe(() => { if (m) { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); } });
      safe(() => { if (B.rift) { this.scene.remove(B.rift); B.rift.geometry.dispose(); B.rift.material.dispose(); B.rift = null; } });
      safe(() => { if (this.setSkyRiftState) this.setSkyRiftState({ scale: null }); if (this.storyClearArenaProps) this.storyClearArenaProps(); });
      safe(() => { UI().caption('IGNAROTH DRIVEN BACK', 'Driven back into the tear — for now', 4, 'World Boss · Mystery Deepens'); });
      safe(() => { const st = this.openingState && this.openingState(); if (st) { st.lyraMet = true; st.met = true; if (this.saveMMOState) this.saveMMOState(); } });
      safe(() => { if (this.spawnAICompanions) this.spawnAICompanions(0); if (this.mmoState) this.mmoState.squad = B.squad; });
      safe(() => { if (B.cam0) { this.cameraZoom = B.cam0.zoom; this.cameraPitch = B.cam0.pitch; B.cam0 = null; } });
      O.kills = Math.max(O.kills || 0, 4);
      setTimeout(() => { try { this.finishPrologue(); } catch (e) { console.warn('[bossopen] finishPrologue', e); } }, 1200);
    },

    updateBossOpening(dt) {
      const O = this._op, B = O && O.boss; if (!B || B.state === 'done') return;
      if (!document.body.classList.contains('cr-booted')) return;       // still behind 'Entering Ashenvale…' (mmo_account.js)
      B.t += dt; B.st += dt;
      const p = this.player, m = B.m, lite = this.bfxLite ? this.bfxLite() : false;
      if (m && m.mixer && B.want && m.animState !== B.want) this.playEntityAnim(m, B.want, true);
      if (m && m._opHidden && m.meshRoot && m.meshRoot.visible) m.meshRoot.visible = false;
      if (m && m.glbNode && !m._opShadowFixed) {
        m._opShadowFixed = true;
        m.glbNode.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      }
      this.opCamera(B, dt);
      // the tear: flicker and size follow the story; it faces the camera
      if (B.rift) {
        B.rift.material.uniforms.uTime.value += dt;
        B.rift.material.uniforms.uOpen.value += (B.riftOpen - B.rift.material.uniforms.uOpen.value) * Math.min(1, dt * 2.5);
        if (this.camera) B.rift.rotation.y = Math.atan2(this.camera.position.x - B.rift.position.x, this.camera.position.z - B.rift.position.z);
        // embers drift down from it
        B.emberT = (B.emberT || 0) - dt;
        if (B.emberT <= 0 && this.vfxSparks && B.riftOpen > 0.1) {
          B.emberT = lite ? 0.5 : 0.25;
          const q = V(p.pos.x + (Math.random() - 0.5) * 30, 14 + Math.random() * 6, p.pos.z + (Math.random() - 0.5) * 30);
          this.vfxSparks(q, lite ? 3 : 6, { dir: V(0, -1, 0), cone: 0.6, speed: [1.5, 3], life: [1.8, 2.8], cols: [0xffb05a, 0xff6a2a], width: 0.06, drag: 0.6, grav: 0.8 });
        }
      }
      // keep a couple of ember spawn around (something quick to kill), except during the cinematic
      if ((B.state === 'stand' && !NEW()) || (B.state === 'omen' && !B.cleared)) {
        B.waveT = (B.waveT == null ? 4 : B.waveT) - dt;
        if (B.waveT <= 0 && O.mobs.filter((x) => !x.dead).length < 2 && this.prologueWave) { B.waveT = 7; O.wave = (O.wave || 2) + 1; this.prologueWave([['meadow_slime', 1], ['field_rat', 1]], 1.0); }
      }
      if (B.state === 'omen') {
        // Ten calm seconds of story: the town behind the gate starts to get ready here, in small bites (mmo_cove.js)
        if (B.cleared && B.st > .5) this.cvStageTown?.();
        // Give the player a clean 3.8s beat with Mockup 1 gateway defense before the sky tears wide
        if ((B.st > 2.4 || ((O.kills >= 3 || B.cleared) && B.st > 1.4)) && (talkLeft() < 0.6 || B.st > 18)) this.opSetState('tear');   // the sky tears as the Signal falls silent
        return;
      }
      if (B.state === 'tear') {
        if (!B.m && B.st < 0.5) {
          B.riftOpen = 1; banner('RIFT BREACH', 'A colossal threat emerges', 1, 'danger pop');
          if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(true);
          if (this.cvSetMood) this.cvSetMood('wrath');
          if (this.cvLightningFlash) this.cvLightningFlash(1.0);
          // The spawn may retry. Commit the sound to the first flash, never to a late decode.
          if (!B.said.tearSound) {
            B.said.tearSound = true;
            const a = this.audio;
            if (a?.ctx?.state === 'running' && !a.muted) {
              if (a.buffers?.fs_skytear && a.playSample) a.playSample('fs_skytear', 1, .48);
              else {
                window.CR_PRO_SFX?.(this, 'skycrack');
                a.playSpell?.('warp');
              }
            }
          }
          if (UI().clearSpeech) UI().clearSpeech();                     // her warning now, over anything left
          if (this.setSkyRiftState) this.setSkyRiftState({ scale: 1.65 });
          if (this.cvSetSkyRift) this.cvSetSkyRift(2.45, 1.35);
          if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.1);
          if (this.storyObjective) this.storyObjective('SEAL THE EMBER WYRM');
          lyraV(this, 'bo_lyra_who', 'Who is Seraph?! Wait—the sky is splitting! Something colossal is coming through!', 3.8);
          this.screenShake = Math.max(this.screenShake || 0, 0.6);
          B.m = this.opSpawnWyrm();
          if (B.m) { B.m._opHidden = true; if (B.m.meshRoot) B.m.meshRoot.visible = false; }
        }
        // the wyrm bursts through hidden->visible right as Lyra finishes "something colossal is coming through!"
        if (B.st > 1.5 && B.m && B.m.glbNode && (talkLeft() < 2.6 || B.st > 5.0)) {   // he bursts through in full motion on "…coming through!"
          if (this.storySetDome) this.storySetDome(false, 0);
          this.opSetState('arrive');
        }
        else if (B.st > 24) this.opSetState('climax');                  // finish smoothly even if model is slow (he is put down on the beach there)
        return;
      }
      if (B.state === 'arrive') {
        const T = 3.6, k = Math.min(1, B.st / T);
        if (!B.a0) {
          // Match the reveal even before the scripted dragon has an active boss HUD.
          if (!this.inCove?.()) this._coveMusicMode = null;
          this.audio?.requestMusic?.('ignaroth');
          // glide out of the rift, sweep low over the hero, land at the breach
          if (m) {
            m._opHidden = false;
            if (m.meshRoot) m.meshRoot.visible = true;
            m.pos.x = B.riftPos.x; m.pos.z = B.riftPos.z; m.hover = B.riftPos.y - 4;
          }
          if (this.vfxFlash) this.vfxFlash(B.riftPos.clone(), 16, 0xff9a44, 0xfff0c8, 0.45);
          if (this.vfxSparks) this.vfxSparks(B.riftPos.clone(), lite ? 16 : 36, { cols: [0xffd07a, 0xff6a2a, 0xb48cff], speed: [6, 16], life: [0.5, 1.1], width: 0.1 });
          if (this.audio && this.audio.playDragonSfx) {
            this.audio.playDragonSfx('dragon_roar_fierce', 0.86, 1.0);
            setTimeout(() => { if (this._op === O && this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.72, 0.96); }, 350);
          }
          B.a0 = V(B.riftPos.x, B.riftPos.y - 4, B.riftPos.z);
          B.a1 = V(p.pos.x - B.toward.x * 8, 11, p.pos.z - B.toward.z * 8);
          B.land = V(O.C.x + B.toward.x * 10, 0, O.C.z + B.toward.z * 10);
          if (NEW()) {
            // Down the beach instead of up against the cliff: open sand all round him, the sea and the wreck behind.
            const cove = this.inCove?.(), ax = cove ? V(-1, 0, .1) : B.toward;
            const at = V(p.pos.x + ax.x * 15.5, 0, cove ? THREE.MathUtils.clamp(p.pos.z, O.P.z - 5, O.P.z + 1) : p.pos.z + ax.z * 15.5);
            B.land = at; B.ax = p.pos.x + ax.x * 7; B.az = cove ? O.P.z - 3.6 : p.pos.z + ax.z * 7;
            if (cove) B.a1 = V(p.pos.x + 3, 10.5, p.pos.z + 15);        // over the hero's head and out across the surf
            CR_WYRM.prepare(this, B);
          }
          if (this.slowMo) this.slowMo(0.55, 1.6);
          this.opAnim(m, 'Glide');
        }
        banner('IGNAROTH, THE EMBER WYRM', 'It came through the rift', 1, 'danger');
        // the first 70% is the sweep (rift -> over the hero), the rest turns back and lands
        if (k < 0.7) {
          const q = bez(B.a0, V((B.a0.x + B.a1.x) / 2, 18, (B.a0.z + B.a1.z) / 2), B.a1, sm(k / 0.7));
          m.pos.x = q.x; m.pos.z = q.z; m.hover = q.y;
          this.opFace(m, B.a1.x, B.a1.z, dt, 4);
          if (k > 0.35 && !B.said.flyover) { B.said.flyover = true; this.opAnim(m, 'Fly'); this.screenShake = Math.max(this.screenShake || 0, 0.35); if (this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.78, 0.92); if (this.audio && this.audio.playSpell) this.audio.playSpell('ult'); }
        } else {
          const k2 = sm((k - 0.7) / 0.3);
          const q = bez(B.a1, NEW() && this.inCove?.() ? V(B.land.x + 3, 11, B.land.z + 15) : V(B.land.x - B.toward.x * 4, 9, B.land.z - B.toward.z * 4), V(B.land.x, 0, B.land.z), k2);
          m.pos.x = q.x; m.pos.z = q.z; m.hover = Math.max(0, q.y);
          this.opFace(m, p.pos.x, p.pos.z, dt, 5);
          if (!B.said.land && k2 > 0.25) { B.said.land = true; this.opAnim(m, 'Land'); }
        }
        if (k >= 1) {
          m.hover = 0; B.arrived = true;                                // (B.landed belongs to the stand's dive loop)
          const at = V(m.pos.x, 0, m.pos.z);
          if (NEW()) CR_WYRM.landed(this, B);
          this.screenShake = Math.max(this.screenShake || 0, 0.9);
          if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, 16, 0xff7a3d, 0.8);
          if (this.vfxSparks) this.vfxSparks(at.clone().setY(0.5), lite ? 20 : 50, { cols: [0xffb05a, 0xff6a2a, 0x8a5a3a], speed: [5, 14], life: [0.5, 1.1], width: 0.08 });
          m.bossState.engaged = true;
          if (this.onBossEngaged) this.onBossEngaged(m);                // title card, arena
          setTimeout(() => {
            if (this._op !== O) return;
            if (UI().clearSpeech) UI().clearSpeech();                   // his name as he lands, nothing older in front of it
            lyraV(this, 'bo_lyra_wyrm', "Ignaroth, the Ember Wyrm! We can't kill it yet—but we can drive it back! Watch for the red line!", 5.2);
            if (UI().heroTalk) {                                         // the hero answers once she has finished
              const cls = (p && (p.classId || p.classType)) || this.selectedClass || 'vanguard';
              UI().heroTalk(this, 'cove_hero_' + cls + '_1', HERO_REPLIES_1[cls] || HERO_REPLIES_1.vanguard, 4.0, 15000);
            }
          }, 300);
          this.opSetState('stand'); B.step = 'roar';
          if (this.cvSetSkyRift) this.cvSetSkyRift(2.25, 0.0);
          if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
        }
        return;
      }
      if (B.state === 'stand') { this.opStand(dt, lite); return; }
      if (B.state === 'broken') {
        if (!B.brokenDone) {
          B.brokenDone = true;
          if (m) { this.opAnim(m, 'Stagger'); m.hover = 0; }
          if (this.slowMo) this.slowMo(0.35, 0.8);
          banner('WING SHATTERED', 'Ignaroth unleashes its fury!', 1, 'gold done pop');
        }
        // A melee finisher can leave the dragon directly on top of Lyra.
        // Let the broken wing knock him back before he breathes fire.
        if (m?.pos && B.arrived) {
          const shield = this.aiAllies?.[0]?.pos || p.pos;
          if (!B.recoil) {
            const axis = m.pos.clone().sub(shield).setY(0);
            const dist = axis.length();
            if (dist < 4) axis.copy(B.toward);
            if (this.inCove?.()) {
              // An early wing break happens against the inland cliff. Bank
              // along the sand instead of pushing the model through the rock.
              const side = Math.abs(axis.x) > .5 ? Math.sign(axis.x) : shield.x > O.P.x ? -1 : 1;
              B.fireSide = side;
              const x = shield.x + side * Math.max(18, Math.abs(axis.x));
              const z = THREE.MathUtils.clamp(m.pos.z, O.C.z - 2, O.P.z);
              axis.set(x - m.pos.x, 0, z - m.pos.z);
            } else axis.normalize().multiplyScalar(Math.max(0, 18-dist));
            B.recoil = { start:m.pos.clone(), delta:axis };
          }
          const bank = THREE.MathUtils.smootherstep(B.st,0,1.13);
          m.pos.copy(B.recoil.start).addScaledVector(B.recoil.delta, bank);
          m.hover = Math.sin(bank*Math.PI)*Math.min(1.7, B.recoil.delta.length()*.12);
          this.opFace(m,shield.x,shield.z,dt,5);
        }
        if (B.st > 1.2) this.opSetState('climax');
        return;
      }
      if (B.state === 'climax') {
        // Mockup 2: Ignaroth breathes fire onto Lyra's cracking dome -> hero unleashes Super Spell!
        if (!B.climaxInit) {
          B.climaxInit = true;
          if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
          if (window.CR_PRO_SFX) window.CR_PRO_SFX(this, 'tether');
          if (m && !B.arrived) {                                         // the flight was skipped (model late): he stands on the beach, not in the rift
            B.arrived = true;
            m._opHidden = false; if (m.meshRoot) m.meshRoot.visible = true;
            const at = V(O.C.x + B.toward.x * 10, 0, O.C.z + B.toward.z * 10);
            m.pos.x = at.x; m.pos.z = at.z; m.hover = 0;
            this.opFace(m, p.pos.x, p.pos.z, 1, 99);
            if (this.storySetDome) this.storySetDome(false, 0);
          }
          const ly = (this.aiAllies && this.aiAllies[0]) || p;
          if (m) {
            this.opAnim(m, m._wr ? 'Idle_Loop' : 'Roar');                 // mmo_wyrm.js poses the breath; the roar clip threw his head about under the flame
            if (this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_roar_fierce', 0.84, 0.90);
            if (this.storyStartWyrmBreath) this.storyStartWyrmBreath(m, ly);
          }
          if (this.storySetDome) this.storySetDome(true, 0.58);
          if (!B.saidClimax) lyraV(this, 'bo_lyra_climax', "Take my light… Let's finish this!", 4.5);
          const triggerFinisher = () => {
            if (B.climaxFired || B.state !== 'climax') return;
            B.climaxFired = true;
            this.opClearTether(B);
            if (this.storyStopWyrmBreath) this.storyStopWyrmBreath();
            if (this.storyHideSuperPrompt) this.storyHideSuperPrompt();
            if (m) p.yaw = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
            if (this.triggerSuperSpell) this.triggerSuperSpell(p, true);
            if (this.slowMo) this.slowMo(0.22, 0.25);
            if (window.CR_PRO_FLASH) window.CR_PRO_FLASH('radial-gradient(circle, rgba(255,235,160,0.45) 0%, rgba(255,190,70,0.18) 55%, rgba(255,160,40,0) 100%)', 650);
            if (this.spawnShockwaveRing && p && p.pos) this.spawnShockwaveRing(p.pos.clone().setY(0), 22, 0xffe082, 0.7);
            this.screenShake = Math.max(this.screenShake || 0, 1.0);
            if (this.cvSetSkyRift) this.cvSetSkyRift(2.35, 1.15);
            if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.2);
            setTimeout(() => { if (this._op === O && B.state === 'climax') this.opSetState('seal'); }, 1500);
          };
          B._fireFinisher = triggerFinisher;
          if (this.storyShowSuperPrompt) this.storyShowSuperPrompt(triggerFinisher);
          banner('TAKE MY LIGHT!', 'Unleash your Super Spell to shatter Ignaroth!', 1, 'gold pop');
        }
        const shield = this.aiAllies?.[0]?.pos || p.pos;
        if (m) this.opFace(m, shield.x, shield.z, dt, 4);
        this.opUpdateTether(B, dt);
        if (this.storySetDome && !B.climaxFired) this.storySetDome(true, Math.min(0.75, 0.28 + B.st * 0.08));
        if (!B.climaxFired && B.st > (document.body.classList.contains('touch-ui') || (window.CR_WEAK && CR_WEAK.on) ? 5.0 : 8.0) && B._fireFinisher) B._fireFinisher();
        return;
      }
      if (B.state === 'seal') {
        if (!B.sealDone) {
          B.sealDone = true;
          // Start bounded town shader/texture batches once combat has ended.
          this.cvStageTown?.();
          if (this._cove?.on && this.cvStreamTown) this._cove.townEarly = this.cvStreamTown();   // and its models come in while the wyrm flees
          this.opClearTether(B);
          if (this.cvSetMood) this.cvSetMood('sunrise');
          if (this.cvSetSkyRift) this.cvSetSkyRift(2.55, 1.25);
          if (this.storyStopWyrmBreath) this.storyStopWyrmBreath();
          if (this.storyHideSuperPrompt) this.storyHideSuperPrompt();
          if (this.storySetDome) this.storySetDome(false, 0);
          const ly = (this.aiAllies && this.aiAllies[0]) ? this.aiAllies[0].pos : p.pos;
          if (this.vfxPillar) this.vfxPillar(V(ly.x, 0, ly.z), 30, 1.4, 0x9a6bff, 0xffffff, 0);
          B.riftOpen = 1.25;
          if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.15);
          if (m && !m.dead) {
            this.opAnim(m, 'TakeOff');
            B.r0 = V(m.pos.x, 0, m.pos.z);
            if (this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.74, 0.95);
          }
        }
        if (B.st > 1.0) { this.opSetState('retreat'); if (m) this.opAnim(m, 'Fly'); }
        return;
      }
      if (B.state === 'retreat') {
        const T = 3.4, k = Math.min(1, B.st / T);
        if (!B.retreatStarted) {
          B.retreatStarted = true;
          // Loose sand and embers blow out from the wing downstroke.
          if (m && this.inCove?.() && !this._ultraLow) {
            this.spawnDebrisBurst?.(m.pos.x,m.pos.z,lite?7:18,9,0xc19762,
              {rim:2.8,up:3,scale:.32,spread:.8,life:1.15});
            this.vfxSparks?.(m.pos,lite?9:24,{cols:[0xff6826,0xffbe53],speed:[3,9],
              grav:-1.8,drag:2.2,life:[.65,1.4],width:.043,jitter:4});
          }
          if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
          if (window.CR_PRO_SFX) window.CR_PRO_SFX(this, 'sunrise');
          if (this.audio && this.audio.playDragonSfx) {
            this.audio.playDragonSfx('dragon_roar_flyby', 0.72, 0.92);
            setTimeout(() => { if (this._op === O && this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.68, 0.94); }, 250);
          }
          banner('IGNAROTH DRIVEN BACK', 'Driven back into the tear — for now', 1, 'gold done pop');
        }
        if (m && !m.dead && B.r0) {
          const q = bez(B.r0, V(B.r0.x, 14, B.r0.z), V(B.riftPos.x, B.riftPos.y - 2, B.riftPos.z), sm(k));
          m.pos.x = q.x; m.pos.z = q.z; m.hover = q.y;
          this.opFace(m, B.riftPos.x, B.riftPos.z, dt, 4);
        }
        B.riftOpen = 1.2;
        if (k >= 1) {
          if (m) { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); }
          if (this.vfxFlash) this.vfxFlash(B.riftPos.clone(), 18, 0xb48cff, 0xffffff, 0.5);
          this.screenShake = Math.max(this.screenShake || 0, 0.5);
          if (B.rift) { this.scene.remove(B.rift); B.rift.geometry.dispose(); B.rift.material.dispose(); B.rift = null; }
          if (this.setSkyRiftState) this.setSkyRiftState({ scale: null });
          if (this.storyClearArenaProps) this.storyClearArenaProps();
          const ly = this.aiAllies && this.aiAllies[0];
          UI().caption('IGNAROTH WILL RETURN', 'Grow strong. Hunt it in the Scorched Badlands (Lv 28)', 5, 'World Boss · Mystery Deepens');
          if (window.CR_HAPPY) window.CR_HAPPY();
          const st = this.openingState && this.openingState(); if (st) { st.lyraMet = true; st.met = true; if (this.saveMMOState) this.saveMMOState(); }
          try { if (this.spawnAICompanions) this.spawnAICompanions(0); } catch (e) { /* none */ }
          if (this.mmoState) this.mmoState.squad = B.squad;
          const fov0 = (B.cam0 && B.cam0.fov) || 44;
          if (B.cam0) { this.cameraZoom = B.cam0.zoom; this.cameraPitch = B.cam0.pitch; B.cam0 = null; }
          this._baseFov = fov0;
          this._camLookBlend = 0; this._camLookTarget = null;
          if (window.CR_PRO_LETTERBOX) window.CR_PRO_LETTERBOX(false);
          B.state = 'done'; O.kills = Math.max(O.kills, 4);
          setTimeout(() => this.finishPrologue(), 1200);
        }
      }
    },

    // the stand: roar -> take off -> Dive Burn -> land side-on (wing exposed) -> stomp -> repeat
    opStand(dt, lite) {
      const O = this._op, B = O.boss, m = B.m, p = this.player;
      if (!m || m.dead) { this.opSetState('seal'); return; }
      const S = m.giant;
      if (S && S.parts.some((q) => q.effect === 'wing' && q.broken)) { this.opSetState('broken'); return; }
      // timed from the landing, so the voiced build-up before it never eats the fight
      // phones: new players left ~80 s in, before the payoff, so the stand ends at 20 s there (desktop keeps 50 s)
      const touch = document.body.classList.contains('touch-ui') || !!(window.CR_WEAK && CR_WEAK.on);   // Lite devices get the short stand too
      const slow = window.CR_FPS && CR_FPS.now && CR_FPS.now < 15 && (B.standT || 0) > (touch ? 12 : 15);   // timed from the landing (B.t counts the whole scene: a slow phone lost the stand)
      if ((B.standT || 0) > (touch ? 12 : 35) || slow) { B.saidClimax = true; lyraV(this, 'bo_lyra_climax', "I can't hold it any longer. Take my light!", 3.5); this.opSetState('climax'); return; }
      // the ultimate is the opening's best moment, and almost nobody found it (4 of 26 new players who quit during the
      // stand had cast one): fill it once the roar is over and point at the button until it is used
      B.standT = (B.standT || 0) + dt;
      if (!/[?&]ultcall=0/.test(location.search) && p && !p.dead) {
        const awake = (p._overdriveT || 0) > 0;
        if (!B.ultGiven && B.standT > 2.2 && talkLeft() < 0.5) {         // after the introductions, so it is heard
          B.ultGiven = true;
          if (!awake) { p.synergy = 100; lyraV(this, 'bo_lyra_ult', 'Your power is surging! Unleash your ultimate on it!', 3.5); }
        }
        if (B.ultGiven && !B.ultUsed && awake) { B.ultUsed = true; lyraV(this, 'bo_lyra_ultyes', 'Yes! Now break its wing!', 3, 1500); }
        this.opUltCall(B.ultGiven && !B.ultUsed && !awake && (p.synergy || 0) >= 100);
      }
      if (!B.step) { B.step = 'roar'; B.st = 0; }
      const step = B.step, go = (s) => { B.step = s; B.st = 0; B.once = false; };
      const first = !B.once; B.once = true;
      if (step === 'roar') {
        if (first) { this.opAnim(m, 'Roar'); if (this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_roar_fierce', 0.80, 0.94); }
        this.opFace(m, p.pos.x, p.pos.z, dt, 3);
        if (B.st > 0.85 && !B.roared) { B.roared = true; this.screenShake = Math.max(this.screenShake || 0, 0.7); if (this.spawnShockwaveRing) this.spawnShockwaveRing(V(m.pos.x, 0, m.pos.z), 14, 0xff9a4a, 0.6); }
        if (B.st > 1.9) { B.roared = false; go('watch'); }
      } else if (step === 'reroar') {                                    // later cycles: a short glare, no full roar
        this.opFace(m, p.pos.x, p.pos.z, dt, 4);
        if (B.st > 0.5) go('takeoff');
      } else if (step === 'watch') {
        if (first) this.opAnim(m, 'Idle_Loop');
        this.opFace(m, p.pos.x, p.pos.z, dt, 3);
        if (B.st > 1.2) go('takeoff');
      } else if (step === 'takeoff') {
        if (first) { this.opAnim(m, 'TakeOff'); if (this.audio && this.audio.playDragonSfx) this.audio.playDragonSfx('dragon_wings', 0.72, 1.04); }
        this.opFace(m, p.pos.x, p.pos.z, dt, 3);
        m.hover = sm((B.st - 0.45) / 0.7) * 7;
        if (B.st > 1.15) {
          // the line runs from the wyrm through where the hero stands, a little past them
          const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dl = Math.hypot(dx, dz) || 1;
          B.dir = V(dx / dl, 0, dz / dl); B.len = Math.min(50, dl + 26);
          B.from = V(m.pos.x, 0, m.pos.z);
          B.hitThis = false;
          const warn = 1.4, width = 7;
          if (this.bfxDiveBurn) this.bfxDiveBurn(B.from, B.dir, { warn, len: B.len, width, onPass: (u0, u1) => {
            if (B.hitThis) return;
            const px = p.pos.x - B.from.x, pz = p.pos.z - B.from.z;
            const along = (px * B.dir.x + pz * B.dir.z) / B.len, across = Math.abs(px * B.dir.z - pz * B.dir.x);
            if (along >= u0 - 0.03 && along <= u1 + 0.03 && across <= width / 2) { B.hitThis = true; this.bossHit(m, 2.2, 'Dive Burn'); }
          } });
          if (this.showBossCast) this.showBossCast(m, 'Dive Burn', 'Get off the red line!', warn);
          if (!B.said.line) { B.said.line = true; lyraV(this, 'bo_lyra_line', 'The red line! Get out of its path!', 3, 1500); }
          go('aim'); this.opAnim(m, 'Fly'); B.once = true;
        }
      } else if (step === 'aim') {
        m.hover = 7 + Math.sin(B.st * 4) * 0.3;
        this.opFace(m, m.pos.x + B.dir.x, m.pos.z + B.dir.z, dt, 6);
        if (B.st > 1.4) { go('dive'); this.opAnim(m, 'Dive'); B.once = true; }
      } else if (step === 'dive') {
        const k = Math.min(1, B.st / 0.9);
        m.pos.x = B.from.x + B.dir.x * B.len * k; m.pos.z = B.from.z + B.dir.z * B.len * k; m.hover = 7 - 4 * Math.sin(k * Math.PI * 0.5);
        if (k >= 1) {
          const ex = m.pos.x - p.pos.x, ez = m.pos.z - p.pos.z, ed = Math.hypot(ex, ez);
          if (ed < 20) { const push = 20 - ed; m.pos.x += B.dir.x * push; m.pos.z += B.dir.z * push; }   // the hero moved along the line: land clear of them
          // ...but not too far: the line ran ~26 m past the hero and melee heroes could not reach the wing before it lifted
          // off. Land ~16 m away (the stomp ring is 9 m), back along the line toward them.
          else if (ed > 16) { const pull = ed - 16; m.pos.x -= B.dir.x * pull; m.pos.z -= B.dir.z * pull; }
          go('land'); this.opAnim(m, 'Land'); B.once = true; B.cycles++;
        }
      } else if (step === 'land') {
        this.opCamFace(m, dt);
        // it lands side-on to the hero: one wing faces them
        const side = V(-B.dir.z, 0, B.dir.x);
        const toHero = V(p.pos.x - m.pos.x, 0, p.pos.z - m.pos.z);
        const f = side.dot(toHero) > 0 ? side.clone().negate() : side;
        this.opFace(m, m.pos.x + f.x, m.pos.z + f.z, dt, 5);
        m.hover = Math.max(0, 3 * (1 - sm(B.st / 0.7)));
        if (B.st > 0.7 && !B.landed) { B.landed = true; this.screenShake = Math.max(this.screenShake || 0, 0.6); if (this.spawnShockwaveRing) this.spawnShockwaveRing(V(m.pos.x, 0, m.pos.z), 10, 0xff7a3d, 0.5); }
        if (B.st > 1.25) { B.landed = false; go('exposed'); this.opAnim(m, 'Idle_Loop'); B.once = false; }
      } else if (step === 'exposed') {
        this.opCamFace(m, dt);
        if (first) {
          if (!B.said.wing) { B.said.wing = true; lyraV(this, 'bo_lyra_wing', 'It landed side-on! Its wing—strike its wing!', 3.5, 2500); }
          // after two passes, the wing gives way easily: nobody gets stuck here
          if (B.cycles >= 2 && S) S.parts.forEach((q) => { if (q.effect === 'wing' && !q.broken) q.hp = Math.min(q.hp, Math.max(1, q.max * 0.15)); });
          B.hp0 = m.hp;
        }
        // while a wing is exposed, every hit on the wyrm goes into a wing (the side rule in mmo_giants can send a front-angle
        // hit into the horns; on a phone with auto-aim that happened a lot)
        if (S && B.hp0 != null && m.hp < B.hp0) {
          const dealt = B.hp0 - m.hp; B.hp0 = m.hp;
          const toHero = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - (m.yaw || 0);
          const left = Math.sin(toHero) > 0, sideOn = Math.abs(Math.sin(toHero)) > Math.SQRT1_2;   // +angle = the wyrm's left
          const wing = sideOn ? null : (S.parts.find((q) => q.effect === 'wing' && !q.broken && q.side === (left ? 'left' : 'right')) || S.parts.find((q) => q.effect === 'wing' && !q.broken));
          if (wing) {                                                         // side-on hits already land on the wing in mmo_giants
            wing.hp = Math.max(0, wing.hp - dealt); if (wing.hp <= 0 && this.breakPart) this.breakPart(m, wing.id, false); }
        }
        // the 5 s window only runs down while the hero is close enough to hit it (or ranged); far away it runs at a quarter
        // speed, so a melee hero running in still gets the window. Never longer than 12 s in all.
        const near = Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) <= 13 || ['ranger', 'arcanist'].includes(p.classId || '');
        B.exT = (first ? 0 : (B.exT || 0)) + dt * (near ? 1 : 0.25);
        if (!near && !B.said.run) { B.said.run = true; lyraV(this, 'bo_lyra_close', 'Get in close! Hit the wing before it lifts off!', 3, 1500); }
        if (S) { const w = S.parts.filter((q) => q.effect === 'wing'); const best = Math.max(...w.map((q) => 1 - q.hp / q.max)); banner('STRIKE THE EXPOSED WING', `Wing break ${Math.round(best * 100)}% · ${near ? `lifts off in ${Math.max(0, Math.ceil(5 - B.exT))}s` : 'run in close!'}`, best, 'gold'); }
        if (B.exT > 5 || B.st > 12) go('stomp');
      } else if (step === 'stomp') {
        if (first) {
          this.opFace(m, p.pos.x, p.pos.z, 1, 1);
          this.opAnim(m, 'Sword_Heavy_Combo');                          // its stomp clip
          const at = { x: m.pos.x, z: m.pos.z, radius: 9 };
          if (this.spawnBossTelegraph) this.spawnBossTelegraph('circle', at, 0.8, 0xff3b5c, () => {
            this.screenShake = Math.max(this.screenShake || 0, 0.7);
            if (this.spawnShockwaveRing) this.spawnShockwaveRing(V(at.x, 0, at.z), at.radius, 0xff7a3d, 0.4);
            if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) <= at.radius) this.bossHit(m, 1.6, 'Stomp');
          });
          if (this.showBossCast) this.showBossCast(m, 'Stomp', 'Get away from it!', 0.8);
        }
        if (B.st > 1.6) go('reroar');
      }
      // the goal stays on screen through the whole stand, not only while the wing is exposed
      if (B.step !== 'exposed' && S) {
        const w = S.parts.filter((q) => q.effect === 'wing'), best = w.length ? Math.max(...w.map((q) => 1 - q.hp / q.max)) : 0;
        const what = (B.step === 'takeoff' || B.step === 'aim' || B.step === 'dive') ? 'dodge the red line' : 'strike when it lands';
        banner('BREAK ITS WING', `Wing break ${Math.round(best * 100)}% · ${what}`, best, 'gold');
      }
    }
  });
})();
