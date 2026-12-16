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
 *                hero's name; EPISODE I COMPLETE; the Episode I ink chapter plays.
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
  const LY = ['Rift Gatekeeper Lyra', 'assets/icons/portrait_lyra.webp'];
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
  let fireMat = null, rootMat = null, cloudMat = null, cloudRingMat = null;
  function mats() {
    if (fireMat) return;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
    fireMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0xff6a1a, opacity: 0.75 }, add));
    rootMat = new THREE.MeshBasicMaterial(Object.assign({ color: 0x7dff9a, opacity: 0.7 }, add));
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

  Object.assign(GP, {
    mqState() { const st = this.openingState && this.openingState(); return st && st.mq ? st : null; },
    mqOn() { return !!this.mqState(); },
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
    mqArrive() {
      const st = this.openingState && this.openingState(); if (!st) return false;
      if (!st.mq) { st.mq = { s: 'hunt' }; this.mqSave(); }
      say(this, EL, 'mq_elric_0', 'Lyra! You opened the gate from the cove? Then that roar was—', 3.2);
      say(this, LY, 'mq_lyra_arrive', 'Ignaroth. Awake. And this one stood against it.', 3.4);
      say(this, EL, 'mq_elric_1', 'Then the Bastion owes you a blade. Its vanguard is burning the east fields. Go!', 4);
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
        const m = new THREE.Mesh(new THREE.CircleGeometry(1.1 + Math.random() * 0.6, 14), fireMat.clone());
        m.rotation.x = -Math.PI / 2; m.position.set(x, groundY(this, x, z) + 0.07, z);
        m.userData.ph = Math.random() * 6; this.scene.add(m); E.fire.push(m);
      }
      E.trailA = a; E.trailDir = dir; E.trailLen = len;
      this.mqSparks(E.fire);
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
      const mat = new THREE.PointsMaterial({ color: 0xffa040, size: 0.32, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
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
      banner("IGNAROTH'S EMBERS", `${st.mq.k} / ${EMBERS} Ember Slimes burst`, st.mq.k / EMBERS, 'gold' + (fresh ? ' pop' : ''));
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
      const S = this.mqSites(), c = S.tear, p = this.player;
      const cy = groundY(this, c.x, c.z);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      // a short shot: bars in, the camera turns to the tear beside the windmill, the Signal speaks through it
      bars(true);
      E.shot = { at: V(c.x, cy + 3.2, c.z), t: 0 };
      if (this.setSkyRiftState) this.setSkyRiftState({ scale: 1.2 });
      if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(0.8);
      staticFlash(2200);
      flash('radial-gradient(circle, rgba(190,140,255,.45), rgba(120,70,220,0) 70%)', 900);
      if (this.audio && this.audio.playSpell) this.audio.playSpell('warp');
      if (this.shakeCamera) this.shakeCamera(0.35, 0.5);
      if (window.CR_MAKE_RIFT) {
        try {
          const r = window.CR_MAKE_RIFT(this.scene);
          r.position.set(c.x, cy + 3.6, c.z); r.scale.set(4.2, 7.4, 1);
          E.tear = r; E.tearOpen = 1;
        } catch (e) { E.tear = null; }
      }
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', V(c.x, cy + 0.3, c.z), 5, 1.4, 0x9a6bff);
      const u = UI(); if (u.clearSpeech) u.clearSpeech();
      say(this, SG, 'bo_signal_1', '…Seraph… the anchor… is already here…', 3.6);
      say(this, LY, 'mq_lyra_voice', 'That voice again. It knew my gate. It knows something about me.', 4.2);
      if (this.storyObjective) this.storyObjective('THE SIGNAL');
      // the imps step out of the tear once the Signal has finished; Lyra's answer plays over the fight
      const A = this.audio, lyraLen = (A && A.voiceDuration && A.voiceDuration('mq_lyra_voice')) || 4.2;
      const t0 = performance.now();
      const go = () => {
        if (!this._mq || !this._mq.mill) return;
        const el = performance.now() - t0;
        if (el < 2600 || (talkLeft() > lyraLen + 0.3 && el < 9000)) { setTimeout(go, 100); return; }
        if (this.shakeCamera) this.shakeCamera(0.45, 0.4);
        flash('radial-gradient(circle, rgba(170,110,255,.5), rgba(120,70,220,0) 70%)', 700);
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('explosion', V(c.x, cy + 1, c.z), 5, 0.9, 0x9a6bff);
        for (let i = 0; i < IMPS; i++) {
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
      E.tearOpen = 0;
      setTimeout(() => { const T = this._mq && this._mq.tear; if (T && this._mq.tearOpen === 0) { this.scene.remove(T); T.geometry.dispose(); T.material.dispose(); this._mq.tear = null; } }, 1600);
      // spore roots crawl from the windmill toward the ridge where Old Mossbelly waits
      const mill = this.mqSites().mill, spot = this.mqMossSpot();
      st.mq.s = 'moss'; st.mq.moss = [Math.round(spot.x), Math.round(spot.z)]; this.mqSave();
      this.mqRoots(this.mqSites().front, spot);
      E.mill = null;
      say(this, LY, 'mq_lyra_roots', "Look, the spore roots. They're all pulsing the same way.", 3.6);
      banner('THE IMPS ARE GONE', 'Follow the glowing roots', 1, 'gold done pop');
      afterTalk(() => { const s = this.mqState(); if (s && s.mq.s === 'moss') this.startAlpha(); }, 2200, 6000);
    },
    // dry, level ground about 40 m out from the windmill (the shore north of it is a lake), leaning
    // toward the heart of the Meadows and away from the Fairy Ring
    mqMossSpot() {
      const mill = this.mqSites().mill, ring = this.mqSites().ring;
      const h = (x, z) => groundY(this, x, z);
      const toward = Math.atan2(40 - mill.x, 330 - mill.z);
      let best = null, bs = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = toward + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * (Math.PI / 12);
        for (const R of [40, 34, 46]) {
          const x = mill.x + Math.sin(a) * R, z = mill.z + Math.cos(a) * R;
          if (Math.hypot(x, z) < 52) continue;                           // outside the town wall
          let dry = true, lo = Infinity, hi = -Infinity;
          for (let k = 0; k < 6 && dry; k++) {
            const y = h(x + Math.sin(k) * 7, z + Math.cos(k) * 7);
            if (y < -0.35) dry = false; lo = Math.min(lo, y); hi = Math.max(hi, y);
          }
          if (!dry || !this.mqClear(x, z, 4)) continue;
          const sc = -Math.abs(a - toward) * 2 - (hi - lo) + Math.min(30, Math.hypot(x - ring.x, z - ring.z)) * 0.05;
          if (sc > bs) { bs = sc; best = V(x, 0, z); }
        }
        if (best && i > 6) break;
      }
      return best || V(mill.x + 18, 0, mill.z + 36);
    },
    mqRoots(from, to) {
      mats(); this.mqClearFx('roots');
      const E = this._mq = this._mq || {};
      E.roots = []; E.rootT = 0;
      const dir = V(to.x - from.x, 0, to.z - from.z); const len = dir.length(); dir.normalize();
      const yaw = Math.atan2(dir.x, dir.z);
      for (let k = 0; k < 3; k++) {
        const off = (k - 1) * 1.4;
        for (let d = 3; d < len - 2; d += 3) {
          const w = off + Math.sin(d * 0.3 + k) * 0.8;
          const x = from.x + dir.x * d + dir.z * w, z = from.z + dir.z * d - dir.x * w;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.2), rootMat.clone());
          m.rotation.set(-Math.PI / 2, 0, -yaw); m.position.set(x, groundY(this, x, z) + 0.06, z);
          m.userData.d = d; this.scene.add(m); E.roots.push(m);
        }
      }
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
      const info = d > 17 ? `Follow the glowing roots · ${d} m` : `Stay out of the spores! · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`;
      banner('★ OLD MOSSBELLY', info, 1 - m.hp / m.maxHp, 'danger' + (fresh ? ' pop' : ''));
      return true;
    },
    mqMossMeet() {
      const E = this._mq, m = E.moss.m; E.moss.met = true;
      const gy = groundY(this, m.pos.x, m.pos.z);
      // a two-second entrance: bars, the camera on him, a green burst, and he holds still for it
      bars(true);
      E.shot = { at: V(m.pos.x, gy + 2.4, m.pos.z), t: 0, max: 2.4 };
      m.stunTimer = Math.max(m.stunTimer || 0, 2.4);
      if (this.spawnVFXFlipbook) { this.spawnVFXFlipbook('explosion', m.pos, 6, 0.9, 0x7dff9a); this.spawnVFXFlipbook('vortex', m.pos, 6, 1.0, 0x6dd34a); }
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
      this.scene.add(g);
      (E.clouds = E.clouds || []).push({ g, disc, ring, t: 0, r, tick: 0 });
      if (E.moss && E.moss.clouds++ === 0) say(this, LY, 'mq_lyra_cloud', 'Out of the cloud, now!', 2.2, 1500);
    },

    // ---- the handoff: Lyra points at the Fairy Ring --------------------------------------------
    mqHandoff() {
      const st = this.mqState(); if (!st) return false;
      st.mq.s = 'ring'; this.mqSave();
      this.mqClearFx('roots');
      say(this, LY, 'mq_lyra_ring', "The roots all run to the Fairy Ring. Whatever's calling, it's there.", 4.2);
      return true;
    },

    // ---- 5. the Fairy Ring and Mycelord Fungaron ------------------------------------------------
    mqRing(fresh) {
      const st = this.mqState(); if (!st || (st.mq.s !== 'ring' && st.mq.s !== 'fung')) return;
      st.mq.s = 'ring'; this.mqSave();
      const E = this._mq = this._mq || {};
      E.ring = { at: false };
      this.setOpBeacon && this.setOpBeacon(this.mqSites().ringFront);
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
      const d = Math.round(Math.hypot(ring.x - p.pos.x, ring.z - p.pos.z));
      banner('EPISODE I · THE FAIRY RING', `Where every root leads · ${d} m`, 0, 'gold' + (fresh ? ' pop' : ''));
    },
    mqRingArrive() {
      const E = this._mq, st = this.mqState(); E.ring.at = true;
      st.mq.s = 'fung'; this.mqSave();
      const ring = this.mqSites().ring, p = this.player, gy = groundY(this, ring.x, ring.z);
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      // dusk falls, bars in, the camera turns to the ring and its ground starts to glow
      E.dusk = true; if (this.setTimeOfDay) this.setTimeOfDay(0.76);
      bars(true);
      E.shot = { at: V(ring.x, gy + 2.5, ring.z), t: 0, max: 12 };
      caption('THE FUNGAL FAIRY RING', 'A burned compass spins toward the north', 3);
      if (this.shakeCamera) this.shakeCamera(0.25, 0.6);
      this.mqGlow(ring);
      setTimeout(() => {
        if (!this._mq || !this._mq.ring) return;
        const L = Math.max(3, (p.level || 1) + 1);
        const z = (M.ZONES || []).find((q) => q.id === 'meadows');
        const def = z && z.boss;
        if (!def) { this.mqEndShot(); this.mqFinale(null); return; }
        if (this.spawnVFXFlipbook) { this.spawnVFXFlipbook('vortex', ring, 9, 1.4, 0x6dd34a); this.spawnVFXFlipbook('explosion', ring, 8, 1.0, 0x9bff7a); }
        if (this.vfxPillar) this.vfxPillar(ring.clone(), 12, 1.2, 0x6dd34a, 0xd8ffc0, 0);
        flash('radial-gradient(circle, rgba(170,255,140,.5), rgba(80,200,60,0) 72%)', 1000);
        if (this.shakeCamera) this.shakeCamera(0.8, 0.9);
        const m = this.createWorldMob('mq_fung_' + Date.now().toString(36), { type: def.type, name: def.name, level: L, bossDef: def }, ring.x, ring.z, null);
        if (!m) { this.mqEndShot(); this.mqFinale(null); return; }
        // a story fight for a new hero: about a minute, readable, not a wall
        const hpL = (M.mobHp ? M.mobHp(L) : 150 * Math.pow(1.09, L - 1));
        const dmL = (M.mobDmg ? M.mobDmg(L) : 19 * Math.pow(1.085, L - 1));
        m.maxHp = Math.round(hpL * 70); m.hp = m.maxHp; m.dmg = Math.round(dmL * 2.6);
        m._mqFung = true; m.isAdd = true;
        m.stunTimer = Math.max(m.stunTimer || 0, 4);                            // he speaks before he strikes
        E.ring.boss = m; E.ring.said50 = false; E.ring.said25 = false;
        E.shot = { at: V(ring.x, gy + 3.4, ring.z), t: 0, max: 9 };
        caption('EPISODE I · BOSS', 'Mycelord Fungaron', 3.6, 'Tyrant of the Meadows');
        const u = UI(); if (u.clearSpeech) u.clearSpeech();
        say(this, FG, 'mq_fung_rise', 'Sssso… the ssssignal found you…', 3.4);
        say(this, LY, 'mq_lyra_fung', 'Mycelord Fungaron! The spores were never attacking. They were listening!', 4.4);
        this.mqRingBanner(true);
        // the fight starts when his line is done (Lyra's call plays over it)
        const A = this.audio, lyraLen = (A && A.voiceDuration && A.voiceDuration('mq_lyra_fung')) || 4.4;
        const t0 = performance.now();
        const go = () => {
          if (!this._mq || !this._mq.ring || E.ring.boss !== m) return;
          const el = performance.now() - t0;
          if (el < 3200 || (talkLeft() > lyraLen + 0.3 && el < 7000)) { setTimeout(go, 100); return; }
          m.stunTimer = 0; this.mqEndShot(); this.mqClearFx('glow');   // the glow is not one of his telegraphs
          if (this.storyObjective) this.storyObjective('DEFEAT MYCELORD FUNGARON', 'critical');
        };
        setTimeout(go, 100);
      }, 3400);
    },
    // the ring's ground lights up before he rises
    mqGlow(at) {
      mats(); this.mqClearFx('glow');
      const E = this._mq; E.glow = [];
      const gy = groundY(this, at.x, at.z);
      for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(new THREE.RingGeometry(1, 1.35, 48), cloudRingMat.clone());
        r.rotation.x = -Math.PI / 2; r.position.set(at.x, gy + 0.12 + i * 0.01, at.z);
        r.userData.ph = i / 3; this.scene.add(r); E.glow.push(r);
      }
      E.glowT = 0;
    },
    mqEndShot() { const E = this._mq; if (E) E.shot = null; bars(false); },
    mqFinale(m) {
      const st = this.mqState(); if (!st) return;
      st.mq.s = 'done'; st.mq.doneAt = Date.now(); this.mqSave();
      const E = this._mq || {};
      const p = this.player, at = m ? m.pos.clone() : p.pos.clone();
      this.clearOpBeacon && this.clearOpBeacon();
      this.mqClearFx('glow');
      // the kill: bars, the camera on the spot, a pillar of spores
      bars(true);
      E.shot = { at: V(at.x, groundY(this, at.x, at.z) + 3, at.z), t: 0, max: 4 };
      if (this.vfxPillar) this.vfxPillar(at.clone(), 14, 1.6, 0x9bff7a, 0xffffff, 0);
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', at, 7, 1.0, 0x9bff7a);
      flash('radial-gradient(circle, rgba(235,255,220,.6), rgba(120,220,90,0) 72%)', 1200);
      if (this.shakeCamera) this.shakeCamera(0.7, 0.7);
      const u = UI(); if (u.dropQueued) u.dropQueued();
      const name = (p && p.name) || (this.mmoState && this.mmoState.name) || 'Hero';
      say(this, LY, 'mq_lyra_after', "It said 'for you'… like it already knew you. Who sent that signal?", 5);
      setTimeout(() => caption('THE SPORES WHISPER', String(name).toUpperCase(), 4, 'They knew your name'), 1400);
      let gain = 0;
      try {
        const it = this.generateItem({ ilvl: Math.max(5, (p.level || 1) + 2), rarity: 'epic', cls: p.classId, slot: 'weapon' });
        it.req = 1; this.pickupItem(it); gain = this.opAutoEquip ? this.opAutoEquip(it) : 0;
      } catch (e) { /* bag full */ }
      // EPISODE I COMPLETE once Lyra has finished and the name has faded
      afterTalk(() => {
        this.mqEndShot();
        caption('EPISODE I COMPLETE', 'The First Signal', 5, 'Next · Whisperwood: those who came before you');
        banner('EPISODE I COMPLETE', gain ? `Epic weapon equipped · Power +${gain} ▲` : 'Epic loot claimed!', 1, 'gold done pop');
        if (window.CR_HAPPY) window.CR_HAPPY();
        setTimeout(() => {
          const v = UI(); if (v.hideBanner) v.hideBanner();
          if (E.dusk) { E.dusk = false; if (this.setTimeOfDay) this.setTimeOfDay(null); }
          if (this.storyObjective) this.storyObjective('NEXT: WHISPERWOOD · LV 6');
          E.ring = null;
          // the payoff: Episode I as an ink chapter (unlocked by the kill), once
          if (!st.mq.ink && this.playCutscene && this.chronUnlocked && this.chronUnlocked('ch1')) {
            st.mq.ink = true; this.mqSave();
            try { this.playCutscene('ch1', true); } catch (e) { /* stays in Chronicles */ }
          }
        }, 5800);
      }, 5600, 11000);
    },

    mqClearFx(kind) {
      const E = this._mq; if (!E || !E[kind]) return;
      E[kind].forEach((o) => { this.scene.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      E[kind] = [];
    },

    // ---- kills ---------------------------------------------------------------------------------
    onMobDied(mob) {
      const r = orig.onMobDied ? orig.onMobDied.apply(this, arguments) : undefined;
      const st = this.mqState();
      if (!st || !mob || mob.fromNetwork) return r;
      if (mob._mqEmber && st.mq.s === 'embers') {
        st.mq.k = (st.mq.k || 0) + 1; this.mqSave();
        const E = this._mq;
        if (E && E.fire) E.fire.forEach((f) => { if (Math.hypot(f.position.x - mob.pos.x, f.position.z - mob.pos.z) < 12) f.userData.out = true; });
        if (st.mq.k >= EMBERS) this.mqEmbersDone(); else this.mqEmberBanner(true);
      } else if (mob._mqImp && st.mq.s === 'mill' && this._mq && this._mq.mill) {
        this._mq.mill.imps++;
        if (this._mq.mill.imps >= IMPS) this.mqMillDone(); else this.mqMillBanner(true);
      } else if (mob._mqFung && st.mq.s === 'fung') {
        this.mqFinale(mob);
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
      if (st && st.mq.s !== 'done') return undefined;
      return orig.welcomeBack ? orig.welcomeBack.apply(this, arguments) : undefined;
    },
    // the daily supply card waits until Episode I and its ending are over (it opened over Old Mossbelly)
    dlyEligible() {
      const st = this.mqState();
      if (st && (st.mq.s !== 'done' || (st.mq.doneAt && Date.now() - st.mq.doneAt < 60000))) return false;
      return orig.dlyEligible ? orig.dlyEligible.apply(this, arguments) : false;
    },
    mqQuiet() { return performance.now() - (this._mqZoneT || 0) > 3600; },
    getMobileObjectiveTarget() {
      const st = this.mqState(), s = st && st.mq.s, E = this._mq || {};
      if (st && (s === 'mill' || s === 'ring' || s === 'fung') && this.player) {
        const S = this.mqSites(), p = this.player;
        let t = s === 'mill' ? S.front : S.ringFront;
        const live = (this.monsters || []).filter((m) => !m.dead && (s === 'mill' ? m._mqImp : m._mqFung));
        if (live.length) { live.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z)); t = live[0].pos; }
        else if (s === 'mill' && E.mill && E.mill.at) return null;                // the shot is playing: stand still
        return { x: t.x, z: t.z, label: s === 'mill' ? 'The Old Windmill' : 'Episode I · The Fairy Ring', action: 'combat' };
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
        if (st.mq.s === 'ring' || st.mq.s === 'fung') { if ((st.stage || 0) >= 7) setTimeout(() => this.mqRing(true), 1500); }
        else if (st.mq.s === 'mill' && st.stage === 4) setTimeout(() => this.mqMill(), 1500);
      }
      // flickering embers, fading once put out
      (E.fire || []).forEach((f) => {
        const o = f.material;
        if (f.userData.out) { o.opacity = Math.max(0, o.opacity - dt * 0.8); f.visible = o.opacity > 0.01; }
        else { o.opacity = 0.55 + 0.3 * Math.sin(t * 9 + f.userData.ph); f.scale.setScalar(0.9 + 0.15 * Math.sin(t * 6 + f.userData.ph)); }
      });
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
      if (E.fire && E.fire.length && E.fire.every((f) => !f.visible)) { this.mqClearFx('fire'); this.mqClearFx('sparks'); }
      E.rootT = (E.rootT || 0) + dt;
      (E.roots || []).forEach((m) => {
        const grow = Math.min(1, Math.max(0, E.rootT * 16 - m.userData.d) / 4);       // crawl out at 16 m/s
        m.visible = grow > 0; m.scale.y = grow;
        m.material.opacity = (0.35 + 0.45 * Math.max(0, Math.sin(t * 3 - m.userData.d * 0.25))) * grow;
      });
      // spore clouds
      if (E.clouds && E.clouds.length) {
        E.clouds = E.clouds.filter((c) => {
          c.t += dt;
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
      if (E.tear) {
        const U = E.tear.material.uniforms; U.uTime.value += dt;
        U.uOpen.value += ((E.tearOpen || 0) - U.uOpen.value) * Math.min(1, dt * 2.5);
        if (this.camera) E.tear.rotation.y = Math.atan2(this.camera.position.x - E.tear.position.x, this.camera.position.z - E.tear.position.z);
      }
      if (E.shot) {
        E.shot.t += dt;
        if (this.opCamFace) this.opCamFace({ pos: E.shot.at }, dt);
        this._camLookTarget = (this._camLookTarget || V(0, 0, 0)).copy(E.shot.at);
        this._camLookBlend = Math.min(0.5, (this._camLookBlend || 0) + dt * 2); E.look = true;
        if (E.shot.t > (E.shot.max || 12) || p.dead) this.mqEndShot();
      } else if (E.look) {
        this._camLookBlend = Math.max(0, (this._camLookBlend || 0) - dt * 2.2);
        if (this._camLookBlend < 0.005) { this._camLookBlend = 0; this._camLookTarget = null; E.look = false; }
      }
      if (E.glow && E.glow.length) {
        E.glowT += dt;
        E.glow.forEach((r) => { const k = (E.glowT * 0.45 + r.userData.ph) % 1; r.scale.setScalar(1 + k * 9); r.material.opacity = Math.min(1, E.glowT) * 0.8 * (1 - k); });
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
        if (!E.ring.boss && tick && this.setOpBeacon) { const rf = this.mqSites().ringFront; const b = this._opBeacon && this._opBeacon.target; if (!b || Math.hypot(b.x - rf.x, b.z - rf.z) > 1) this.setOpBeacon(rf); }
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
        if (tick) { this.mqRingBanner(false); if (m && !m.dead && this.setOpBeacon) this.setOpBeacon(m.pos.clone()); }
      }
      return r;
    }
  });
})();
