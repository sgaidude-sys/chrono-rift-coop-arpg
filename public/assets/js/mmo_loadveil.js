/* =============================================================================
 * Chrono-Rift — loading veils: no lag spikes in front of the player (?veil=0 = off)
 *
 *  The first frames of a new place compile shaders, upload textures and build monster models, which
 *  froze the picture for 0.1–0.5 s on a fast PC (much longer on a slow one) at three moments:
 *  entering the world as a new hero, fast travel (waypoints, death, resume) and the first frames
 *  after loading. A dark loading screen now covers those moments:
 *
 *   • it appears at once (the move itself stays instant, so callers that act right after it work), and
 *     nothing heavy happens until it has been painted: no drawing of the new place, no building of it
 *   • on fast travel (waypoints, death) the shaders link in the background, a few at a time, so the
 *     screen keeps moving; the new place is first drawn when they are ready (lvLinker)
 *   • behind it: the destination zone's monster models are loaded (up to 2.5 s), every shader the
 *     scene needs is compiled (renderer.compile) and every texture is uploaded (renderer.initTexture)
 *   • it fades out only once the frames run smoothly (8 frames in a row under 40 ms), at most 4 s
 *     after travel and 6 s after entering the world
 *   • the Ignaroth opening waits behind it (the story starts when the player can see it)
 *
 *  Returning heroes already wait behind 'Entering Ashenvale…' (mmo_account.js); that screen now also
 *  pre-warms and waits for desktop-smooth frames.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]veil=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO || {};

  const CSS = `
  #cr-lveil { position: fixed; inset: 0; z-index: 2147482000; display: grid; place-items: center; pointer-events: none;
    background: radial-gradient(ellipse at 50% 45%, #141a26 0%, #07090e 70%); opacity: 0; visibility: hidden;
    transition: opacity .45s ease, visibility 0s linear .45s; color: #f5f2eb; }
  #cr-lveil.on { opacity: 1; visibility: visible; pointer-events: auto; transition: none; }
  #cr-lveil.on.priming {opacity:.996;will-change:opacity}
  #cr-lveil .w { text-align: center; }
  #cr-lveil.on.priming .w { opacity:0; transition:opacity .16s ease-out }
  #cr-lveil .t { font-family: 'Cinzel', serif; font-weight: 700; font-size: clamp(26px, 3.4vw, 46px); letter-spacing: .14em; color: #ffe599;
    text-shadow: 0 3px 18px rgba(0,0,0,.9), 0 0 24px rgba(243,200,107,.35); }
  #cr-lveil .s { margin-top: 10px; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .42em; text-transform: uppercase; color: #D4AF37; }
  #cr-lveil .bar { width: min(260px, 60vw); height: 2px; margin: 26px auto 0; background: rgba(212,175,55,.18); overflow: hidden; }
  #cr-lveil .bar i { display: block; height: 100%; width: 40%; background: linear-gradient(90deg, transparent, #D4AF37, #fff3c4, #D4AF37, transparent);
    animation: crLveil 1.4s ease-in-out infinite; }
  @keyframes crLveil { 0% { transform: translateX(-110%); } 100% { transform: translateX(260%); } }
  #cr-lveil .bar.det i { width: 100%; animation: none; transform-origin: left; transform: scaleX(0); background: linear-gradient(90deg, #8a6a1e, #D4AF37, #fff3c4); box-shadow: 0 0 10px rgba(243,200,107,.6); transition: none; }
  #cr-lveil .bar.det { height: 3px; }
  @media (prefers-reduced-motion:no-preference) {
    #cr-lveil.on .bar.det i { will-change:transform; transition:transform 125ms linear }
  }
  #cr-lveil .pc { margin-top: 12px; font: 700 13px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .12em; color: #f5e3a8; font-variant-numeric: tabular-nums; }
  #cr-lveil .st { margin-top: 4px; min-height: 14px; font: 500 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .06em; color: rgba(245,242,235,.55); }
  `;
  function el() {
    let v = document.getElementById('cr-lveil');
    if (v) return v;
    const s = document.createElement('style'); s.id = 'cr-lveil-css'; s.textContent = CSS; document.head.appendChild(s);
    v = document.createElement('div'); v.id = 'cr-lveil';
    v.innerHTML = '<div class="w"><div class="t"></div><div class="s"></div><div class="bar det"><i></i></div><div class="pc">0%</div><div class="st"></div></div>';
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'wheel'].forEach((ev) => v.addEventListener(ev, (e) => e.stopPropagation()));
    document.body.appendChild(v);
    return v;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // a hidden tab gets no animation frames: never wait on them for long
  const frames = (n) => new Promise((r) => { let k = 0; const to = setTimeout(r, 120 * n + 200); const f = () => { if (++k >= n) { clearTimeout(to); r(); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const smooth = (minMs, capMs, okFn, stopFn) => new Promise((resolve) => {
    const t0 = performance.now(), past = []; let last = t0, good = 0, done = false;
    const end = () => { if (!done) { done = true; resolve(Math.round(performance.now() - t0)); } };
    const tick = () => {
      if (done) return;
      const n = performance.now(), dt = n - last; last = n;
      // A slow computer never draws a frame in 40 ms: waiting for eight of those always ran into the cap (3 s of
      // nothing on the way into town). There, steady is what counts: no frame much longer than its usual one.
      past.push(dt); if (past.length > 13) past.shift();
      const usual = past.length > 8 ? past.slice().sort((a, b) => a - b)[past.length >> 1] : 0;
      good = ((dt < 40 || (usual && dt < 110 && dt < usual * 1.35)) && (!okFn || okFn())) ? good + 1 : 0;
      if ((n - t0 >= minMs && good >= 8) || n - t0 >= capMs || (stopFn && stopFn())) { end(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(end, capMs + 600);
  });

  // ---- the percentage: each phase owns a slice of the bar; real progress (bytes, models) fills it, and
  // between real updates the bar still creeps toward the end of the slice so it never looks frozen
  const P = { cur: 0, lo: 0, hi: 0, real: null, label: '', timer: 0 };
  function pShow() {
    const v = document.getElementById('cr-lveil'); if (!v) return;
    const i = v.querySelector('.bar i'), pc = v.querySelector('.pc'), st = v.querySelector('.st');
    const value = Math.floor(P.cur) + '%';
    if (i) {
      // Interpolate between the 80 ms ticks on the compositor. A new trip
      // starts at zero immediately, without animating backwards from 100%.
      const fill = 'scaleX(' + (P.cur/100).toFixed(3) + ')';
      const duration = P.cur ? '' : '0s';
      if (i.style.transitionDuration !== duration) i.style.transitionDuration = duration;
      if (i.style.transform !== fill) i.style.transform = fill;
    }
    if (pc && pc.textContent !== value) pc.textContent = value;
    if (st && st.textContent !== P.label) st.textContent = P.label;
  }
  function pTick() {
    const goal = P.real != null ? P.lo + (P.hi - P.lo) * P.real : P.hi - 0.5;
    const target = P.real != null ? goal : P.cur + (goal - P.cur) * 0.035;    // slow creep with no real data
    if (target > P.cur) P.cur = Math.min(99, P.real != null ? P.cur + Math.max(0.4, (target - P.cur) * 0.35) : target);
    if (P.cur > target && P.real != null) P.cur = Math.max(P.cur, P.lo);
    pShow();
  }
  function pPhase(lo, hi, label, force) { if (P.lock && !force) return; P.lo = Math.max(lo, P.cur); P.hi = Math.max(hi, P.lo); P.real = null; if (label != null) P.label = label; if (!P.timer) P.timer = setInterval(pTick, 80); }
  function pReset() { P.lock = false; P.cur = 0; P.lo = 0; P.hi = 0; P.real = null; P.label = ''; pShow(); }
  function pEnd() { P.cur = 100; P.label = 'Ready'; pShow(); clearInterval(P.timer); P.timer = 0; }

  const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'lightMap', 'bumpMap', 'specularMap', 'displacementMap'];

  Object.assign(GP, {
    async lvDrainUploads(limit) {
      // A zero-timeout poll yields the main thread while ANGLE specializes the
      // first real vertex layouts. Never block on a GPU fence or call finish().
      const gl = this.renderer?.getContext?.();
      if (!gl?.fenceSync || gl.isContextLost()) return;
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if (!fence) return;
      const end = performance.now()+limit;
      try {
        gl.flush();
        while (!gl.isContextLost() && performance.now()<end &&
               gl.clientWaitSync(fence,0,0) === gl.TIMEOUT_EXPIRED) {
          await wait(12);
        }
      } finally { gl.deleteSync(fence); }
    },

    // The first real town draw includes shadows, skinning, instancing and
    // environment shaders. Match the live vertex layouts, format and sample
    // count without resolving a full-size MSAA buffer behind the veil.
    lvTownDraws() {
      const r = this.renderer, scene = this.scene, cam = this.camera;
      if (!r?.properties?.get || !r.getContext?.()?.fenceSync) return [];
      const programs = new Map();
      scene.traverseVisible(o => {
        if (!o.material || !o.layers.test(cam.layers)) return;
        // Skinned meshes, points and sprites also have programs. Putting
        // every one of them in pass zero can queue 100+ cold draws at once.
        const key = (!Array.isArray(o.material) && r.properties.get(o.material).currentProgram) || o.material;
        if (!programs.has(key)) programs.set(key, []);
        programs.get(key).push(o);
      });
      const count = Math.min(5,Math.max(3,Math.ceil(programs.size / 8)));
      const groups = Array.from({length:count},()=>[]);
      // Balance draw counts while keeping each shader's first use together.
      for (const meshes of [...programs.values()].sort((a,b)=>b.length-a.length)) {
        const lightest = groups.reduce((a,b)=>a.length<=b.length ? a : b);
        for (const mesh of meshes) lightest.push(mesh);
      }
      return groups.filter(g => g.length).map(group => buffer => {
        const target = r.getRenderTarget(), tone = r.toneMapping;
        buffer ||= this.fxOn && this.composer?.readBuffer;
        const clip = buffer?.scissor?.clone();
        const clipped = buffer?.scissorTest;
        const masked = [], masks = [];
        try {
          for (let j=0;j<groups.length;j++) {
            if (groups[j]===group) continue;
            for (const o of groups[j]) {
              masked.push(o.layers);
              masks.push(o.layers.mask);
              o.layers.mask = 0;
            }
          }
          if (buffer) {
            // Compile the actual MSAA pipelines and bind the real attributes.
            // Only the hidden staging draws need a tiny raster region.
            if (clip) {
              buffer.scissor.set(0,0,8,8);
              buffer.scissorTest = true;
            }
            r.toneMapping = THREE.NoToneMapping;
            r.setRenderTarget(buffer);
          }
          r.render(scene,cam);
        } finally {
          if (clip) {
            buffer.scissor.copy(clip);
            buffer.scissorTest = clipped;
          }
          for (let j=masked.length-1;j>=0;j--) masked[j].mask = masks[j];
          r.toneMapping = tone;
          r.setRenderTarget(target);
        }
      });
    },

    lvWarm(skipBeach = false, batches) {
      // The cove warms its own materials and rehearses the encounter in rendered frames.
      // r128 compile(scene) would also walk every hidden world object on each pass.
      if (this._cvPending || (this.inCove && this.inCove())) return 0;
      const r = this.renderer, s = this.scene, c = this.camera;
      if (!r || !s || !c) return 0;
      this.patchNewWorldProps?.();
      const t0 = performance.now();
      const tm0 = r.toneMapping;
      r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      try {
        // The next camera turn exposes objects beyond the current view.
        // Keep the town and surrounding field, but omit the retired beach.
        const beach = this._cove?.G;
        if (beach && !beach.visible) {
          const world = Object.create(s);
          world.children = s.children.filter(o => o !== beach);
          r.compile(world, c);
          if (skipBeach) this.mqWarmField?.(null, batches);
        } else r.compile(s, c);
      } catch (e) { /* best effort */ } finally { r.toneMapping = tm0; }
      try {
        const seen = new Set();
        s.traverseVisible((o) => {
          const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
          if (!mats) return;
          mats.forEach((mt) => {
            if (!mt) return;
            TEX_KEYS.forEach((k) => {
              const t = mt[k];
              if (!t || !t.isTexture || t.isCubeTexture || t.isRenderTargetTexture || seen.has(t)) return;
              seen.add(t);
              const img = t.image;
              if (img && (img.width || img.videoWidth || img.data)) r.initTexture(t);
            });
          });
        });
      } catch (e) { /* best effort */ }
      return Math.round(performance.now() - t0);
    },

    // Can this browser link shaders in the background? If not, lvWarm does it all in one go, as before.
    lvCanLink() {
      const r = this.renderer;
      return !!(window.CR_SMOOTH && r?.linkSome && r.linkParallel && !/[?&]shaderdebug/.test(location.search));
    },

    // What lvWarm does, in slices of a few milliseconds, never waiting for the driver. In sight first.
    // While it is open, anyone else's renderer.compile() joins the queue instead of stopping the page
    // (the ultimates, the boss effects: a returning hero prepares them under this same screen).
    lvLinker() {
      const r = this.renderer, scene = this.scene, cam = this.camera, compile = r.compile;
      const seen = new Set(), images = new Set(), known = new Set(), jobs = { todo: [], wait: [] }, pics = [];
      let total = 0, open = true;
      const add = (o, list, pictures) => {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!m) continue;
          const c = o.geometry?.attributes?.color;
          const key = m.id + (o.isInstancedMesh ? (o.instanceColor ? 'c' : 'i') : '') + (o.isSkinnedMesh ? 's' + o.skeleton?.bones.length : '') + (o.receiveShadow ? 'r' : '') + (c?.itemSize === 4 ? 'a' : '');
          if (!seen.has(key)) { seen.add(key); list.push([o, m]); }
          if (!pictures || images.has(m)) continue;
          images.add(m);
          for (const k of TEX_KEYS) {
            const t = m[k], img = t?.image;
            if (!t?.isTexture || t.isCubeTexture || t.isRenderTargetTexture || images.has(t)) continue;
            images.add(t);
            if (img && (img.width || img.videoWidth || img.data)) pics.push(t);
          }
        }
      };
      const queue = list => { jobs.todo.unshift(...list.reverse()); total += list.length; return list.length; };   // taken from the end
      const collect = () => {
        const beach = this._cove?.G, near = [], rest = [];
        this.patchNewWorldProps?.();
        scene.traverseVisible(o => { if (o.material) add(o, near, true); });
        for (const c of scene.children) { known.add(c); if (c !== beach || beach.visible) c.traverse(o => { if (o.material) add(o, rest); }); }
        return queue(near.concat(rest));
      };
      const late = r.compile = stage => {
        const extra = [];
        for (const c of stage.children) if (stage !== scene || !known.has(c)) c.traverse(o => { if (o.material) add(o, extra); });
        queue(extra);
      };
      return {
        // resolves when every shader is linked and every texture is up (and `ready` says no more is coming), or after `limit`
        run: async (limit, stop, ready, show, ms = 5, fresh = 2) => {
          const t0 = performance.now();
          let left = 1, again = 3;
          collect();
          while (open && performance.now() - t0 < limit && !(stop && stop()) && !r.getContext().isContextLost()) {
            const tone = r.toneMapping, at = performance.now();
            r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
            try { left = r.linkSome(scene, cam, jobs, ms, fresh); } finally { r.toneMapping = tone; }
            while (pics.length && performance.now() - at < ms + 3) r.initTexture(pics.pop());
            if (show && show()) P.real = 1 - (left + pics.length) / Math.max(1, total + images.size);
            // models and props that arrived meanwhile
            if (!left && !pics.length && (!this._superWarmQ || performance.now() - t0 > 3000) && ready() && (!again-- || !collect())) break;
            await frames(1);
          }
          return left;
        },
        close: () => { open = false; if (r.compile === late) r.compile = compile; }
      };
    },

    // The move put the hero down at once; the props, walls and stalls around them are built here, after the
    // loading screen has been painted. Then turn the camera if one of them stands in its way.
    async lvSettleIn() {
      if (this.ensureNearbyOutposts) { this.ensureNearbyOutposts(true); await frames(1); }
      if (this.buildPropRows && this.propInst && this._chunkCache) {
        let at = performance.now();
        for (const _ of this.buildPropRows(true)) {
          if (performance.now() - at < 8) continue;
          await frames(1); at = performance.now();
        }
      }
      if (this.updatePropStreaming) this.updatePropStreaming(false);
      const p = this.player.pos;
      if (Math.hypot(p.x, p.z - 10) < 1 || !this.cameraCollisionT || !this.terrainVisualHeight) return;
      const pitch = this.cameraPitch ?? .6454, radius = this.cameraZoom * 1.064 * (this._phoneZoomK || 1);
      const h = radius * Math.cos(pitch), yaw = this.cameraYaw;
      const end = new THREE.Vector3(0, this.terrainVisualHeight(p.x, p.z) + Math.max(.7, radius * Math.sin(pitch)), 0);
      const clear = a => { end.x = p.x + Math.sin(a) * h; end.z = p.z + Math.cos(a) * h; return this.cameraCollisionT(end); };
      let best = clear(yaw);
      if (best < .65) for (let i = 1; i <= 12 && best < .94; i++) {
        const a = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, t = clear(a);
        if (t > best) { best = t; this.cameraYaw = a; }
      }
      this._rigYaw = this.cameraYaw;
      this._camColT = best;
    },

    // load the monster models of a zone (resolves when all are in, or after capMs)
    lvPreloadZone(zoneId, capMs) {
      if (this._cvPending || this.inCove?.() || (window.CR_FIRST_RUN && window.CR_COVE && !this._cvStarted)) return Promise.resolve(0);
      const Z = (M.ZONES || []).find((z) => z.id === zoneId), T = M.MOB_TYPES || {};
      if (!Z || !this.ensureMobModel) return Promise.resolve(0);
      const keys = [...new Set((Z.mobs || []).map((m) => T[m.type] && T[m.type].model).filter(Boolean))].filter((k) => !this.modelCache[k]);
      if (!keys.length) return Promise.resolve(0);
      let got = 0;
      const all = Promise.all(keys.map((k) => new Promise((res) => { const ok = () => { got++; P.real = got / keys.length; res(); }; try { this.ensureMobModel(k, ok); } catch (e) { ok(); } })));
      return Promise.race([all, wait(capMs || 2500)]).then(() => keys.length);
    },

    lvZoneAt() {
      const p = this.player;
      try { const W = this.worldGen, z = W && W.zoneAt(p.pos.x, p.pos.z), Z = z && W.zones && W.zones[z.i]; if (Z && Z.id) return Z.id; } catch (e) { /* no world yet */ }
      return null;
    },

    // a loader behind the veil reports its own progress (0..1) within the current phase, with a status line
    lvProgress(f, label) { if (!this._lv && !document.querySelector('#cr-lveil.on')) return; P.real = Math.max(P.real || 0, Math.min(1, f)); if (label != null) P.label = label; pTick(); },

    // show the veil now, run work() at once, then warm up behind it and fade out when the frames are smooth
    loadVeil(title, sub, work, opts) {
      opts = opts || {};
      const v = el();
      if (this._lv) {                                                  // already covered: just do the move
        v.classList.add('on'); document.body.classList.add('cr-veiled');   // (and make sure it still is)
        if (work) work();
        if (opts.until) {                                              // and keep the veil up until this is ready too
          (this._lvExtra = this._lvExtra || []).push([opts.until, opts.untilCap || 4000]);
          if (title) { v.querySelector('.t').textContent = title; v.querySelector('.s').textContent = sub || ''; pReset(); pPhase(0, 82, 'Loading'); P.lock = true; }
        }
        return this._lv;
      }
      v.querySelector('.t').textContent = title || '';
      v.querySelector('.s').textContent = sub || '';
      if (!v.classList.contains('on')) pReset();
      v.classList.add('on');
      document.body.classList.add('cr-veiled');
      pPhase(0, 12, 'Preparing');
      const info = this._lvInfo = { title, t0: performance.now(), hunt: !!opts.skipBeach };
      // The beach is still in the last presented frame. Once the opaque
      // veil is up, avoid a full town draw while its models and programs
      // are being prepared. Leave ordinary teleports and the wake alone.
      // Travel: the same, and the first drawing waits until its shaders are linked in the background.
      const bg = info.bg = !!opts.travel && !info.hunt && this.lvCanLink() && !this._cvPending && !this.inCove?.() && !(window.CR_FIRST_RUN && window.CR_COVE && !this._cvStarted);
      if (info.hunt || bg) this._lvOffscreen = true;
      if (this._raiseNext) {                                           // a steady computer that started on Low gets Medium (mmo_polish.js)
        this._raiseNext = false;
        if (this.gfxQuality === 'low' && !this._ultraLow) { try { this.setGraphicsQuality('medium', true); } catch (e) { console.warn('[veil] graphics', e); } }
      }
      const at = info.at = {}, mark = k => { at[k] = Math.round(performance.now() - info.t0); };   // where the wait went (window.CR_LVEIL.at)
      const linker = bg ? this.lvLinker() : null;
      if (work) { try { work(); } catch (e) { console.warn('[veil] work failed', e); } }
      this._lv = (async () => {
        try {
          await frames(2);                                           // the new place is in the scene
          info.painted = Math.round(performance.now() - info.t0);
          if (opts.settle) await opts.settle();
          const zone = this._cvPending ? null : (opts.zone || this.lvZoneAt());
          pPhase(8, opts.until ? 30 : 55, 'Loading monsters');
          let modelsIn = !zone, linking = null;
          const begun = performance.now(), more = () => !!(this._lvExtra && this._lvExtra.length);
          if (linker) linking = linker.run(opts.linkCap || 9000, more, () => modelsIn, () => modelsIn);   // shaders and models load side by side
          if (zone) info.models = await this.lvPreloadZone(zone, opts.preloadCap || 2500);
          modelsIn = true; mark('models');
          if (opts.until) { pPhase(P.cur, 82, 'Loading'); await Promise.race([opts.until(), wait(opts.untilCap || 4000)]); mark('until'); }
          const queued = () => !!(this._lvExtra && this._lvExtra.length);
          const settle = async () => {
            if (queued()) return 0;
            if (this.inCove && this.inCove()) {
              // The cove compiled its own scene. Allow the first rendered frames to
              // settle, without penalising machines that cannot sustain 25 fps.
              if (bg) this._lvOffscreen = false;
              pPhase(90, 99, 'Bringing in the tide');
              const S = this.lvCanLink?.() && window.CR_SMOOTH, st = this.renderer.linkStats;
              if (!S) { await frames(1); return smooth(120, 650, opts.ok, queued); }
              // The first pictures of the beach still find a few shaders nobody prepared. Leave those things out
              // until the driver has them, still covered, instead of stopping the page for 2-3 s.
              S.veil = true;
              let waits = -1;
              try {
                await frames(1);
                return await smooth(120, 6000, () => {
                  const calm = waits === st.waits; waits = st.waits;
                  return calm && (!opts.ok || opts.ok());
                }, queued);
              } finally {
                S.veil = false;
                if (this.renderer.shadowMap?.enabled) this.renderer.shadowMap.needsUpdate = true;
              }
            }
            pPhase(opts.until ? 84 : 60, opts.until ? 90 : 80, 'Preparing the world');
            if (bg) {
              const S = window.CR_SMOOTH, st = this.renderer.linkStats;
              this._lvOffscreen = true;
              info.left = await (linking || linker.run(opts.linkCap || 9000, queued, () => true, () => true));
              linking = null;
              info.linked = Math.round(performance.now() - begun);
              if (queued()) return 0;
              pPhase(P.cur, 99, 'Warming up');
              // Drawn for real now, still covered. Whatever is not ready yet (a shadow, a late model) is
              // skipped for a few frames instead of stopping the page, and the screen waits for it.
              S.veil = true; this._lvOffscreen = false;
              let waits = -1;
              try {
                return await smooth(opts.min || 350, opts.cap || 4000, () => {
                  const calm = waits === st.waits; waits = st.waits;
                  return calm && (!opts.ok || opts.ok());
                }, queued);
              } finally {
                S.veil = false;
                if (this.renderer.shadowMap?.enabled) this.renderer.shadowMap.needsUpdate = true;
              }
            }
            const settleFrames = frames(2);
            if (info.hunt && this._cove?.stage?.finishLinks) {
              try { await this._cove.stage.finishLinks(() => frames(1)); }
              catch (e) { console.warn('[veil] deferred town links',e); }
              mark('finish');
            }
            // The town's shaders, in slices, until the driver has them all. compile() below waits for every one that is
            // still missing in a single stop: 4-6 s on a computer that has never run the game, longer on a slow one.
            if (info.hunt && this.lvCanLink?.()) {
              const L = this.lvLinker();
              // The meadow's effects and monsters go in the same queue: lvWarm asks for them all at once.
              try { this.mqWarmField?.(() => {}); this._mqLink?.(); } catch (e) { console.warn('[veil] meadow links', e); }
              try { info.left = await L.run(opts.linkCap || 30000, queued, () => true, () => true, this._ultraLow ? 40 : 22, 6); }   // nothing moves behind this screen but the bar: bigger bites
              catch (e) { console.warn('[veil] town links', e); } finally { L.close(); }
              mark('links');
            }
            await settleFrames;
            if (queued()) return 0;
            const draws = [];
            // While the veil is opaque, avoid queuing full-resolution MSAA
            // draws between the three offscreen upload batches.
            this._lvOffscreen = !!opts.skipBeach;
            try {
              info.warm1 = this.lvWarm(opts.skipBeach, draws);
              // Share the existing fence budget between first draws rather
              // than queueing all three on a busy driver.
              let budget = 450;
              for (let i=0; i<Math.max(3,draws.length); i++) {
                await frames(1);
                if (queued()) return 0;
                if (draws[i]) {
                  const start = performance.now();
                  try { draws[i](); } catch (e) { console.warn('[veil] warm draw skipped', e); }
                  info.warm1 += Math.round(performance.now()-start);
                  if (this._lvOffscreen && i < draws.length-1 && budget > 0) {
                    const before = performance.now();
                    await this.lvDrainUploads(Math.min(100,budget));
                    budget -= performance.now()-before;
                  }
                }
              }
              if (queued()) return 0;
              if (this._lvOffscreen && budget>0) await this.lvDrainUploads(budget);
            } finally { this._lvOffscreen = false; }
            if (queued()) return 0;
            info.warm2 = this.lvWarm(opts.skipBeach); mark('warm');
            pPhase(P.cur, 99, 'Warming up');
            let used = 0;
            const min = opts.min || 350, cap = opts.cap || 4000;
            if (info.hunt && this.lvTownDraws) {
              const start = performance.now();
              this._lvOffscreen = true;
              let target;
              try {
                const budget = Math.min(460, min, cap);
                const passes = this.lvTownDraws();
                const live = this.fxOn && this.composer?.readBuffer;
                if (passes.length && live?.clone) {
                  target = live.clone();
                  target.setSize(16,16);
                  target.samples = live.samples;
                }
                for (const draw of passes) {
                  if (queued() || performance.now()-start >= budget) break;
                  draw(target);
                  await this.lvDrainUploads(Math.max(0,Math.min(170,budget-(performance.now()-start))));
                  await frames(1);
                }
              } catch (e) { console.warn('[veil] town warm-up skipped',e); }
              finally {
                this._lvOffscreen = false;
                target?.dispose();
                // A masked pass can leave only a subset of the casters.
                if (this.renderer?.shadowMap?.enabled) this.renderer.shadowMap.needsUpdate = true;
              }
              if (queued()) return 0;
              info.townWarm = used = Math.round(performance.now()-start);
            }
            mark('town');
            // Only count visible full-resolution renders towards stability.
            return used + await smooth(Math.max(0,min-used), Math.max(0,cap-used), opts.ok, queued);
          };
          info.smooth = await settle();
          // waits added while the veil was already up (a new place built behind the entry screen)
          while (this._lvExtra && this._lvExtra.length) {
            const [until, cap] = this._lvExtra.shift();
            pPhase(2, 82, 'Loading', true);
            await Promise.race([until(), wait(cap)]);
            P.lock = false;
            info.smooth2 = await settle();
          }
        } catch (e) { console.warn('[veil]', e); }
        finally { if (linker) linker.close(); if (info.hunt || bg) this._lvOffscreen = false; }
        // The asset timeout may fire just as the bounded combat warm-up starts.
        // Block new rehearsals and let any existing one remove its temporary actors.
        info.closing = true;
        if (this._cvRehearsal) await this._cvRehearsal;
        info.ms = Math.round(performance.now() - info.t0);
        window.CR_LVEIL = info;
        pEnd();
        // Keep compositing the game during this last, covered portion. A
        // fully opaque backdrop can evict the HUD until the first fade frame.
        if (info.hunt) v.classList.add('priming');
        await wait(180);
        // A time budget only caps shader rehearsal, never live asset readiness.
        this._lv = null;
        this.waitForWorldArt?.();
        v.classList.remove('on','priming');
        document.body.classList.remove('cr-veiled');
      })();
      return this._lv;
    },

    lvZoneName(id) {
      const wp = (this.waypoints || []).find((w) => w.id === id);
      if (wp && wp.name) return wp.name;
      const Z = (M.ZONES || []).find((z) => z.id === id);
      return Z ? Z.name : 'Ashenvale';
    }
  });

  const orig = {
    warpToZone: GP.warpToZone, startOrResumeGame: GP.startOrResumeGame,
    updateBossOpening: GP.updateBossOpening, acctRevealWhenSmooth: GP.acctRevealWhenSmooth
  };

  // fast travel: waypoints, death respawn, resume at the last waypoint
  if (orig.warpToZone) {
    GP.warpToZone = function (zoneId) {
      if (!this.isInWorld || this._lv || !this.player) return orig.warpToZone.apply(this, arguments);
      const legacy = { ashenvale_bastion: 'town', bestiary_catacombs: 'wp_catacombs', astral_breach: 'wp_breach', boss_citadel: 'wp_citadel' };
      const wid = legacy[zoneId] || (zoneId && String(zoneId).startsWith('wp_') ? zoneId : (zoneId === 'town' ? 'town' : 'wp_' + zoneId));
      const zone = wid === 'town' ? null : wid.slice(3);
      const args = arguments, late = this.lvCanLink() && !this.inCove?.(); let r;
      // The hero stands in the new place when this returns, as callers expect. Building that place (up to
      // 0.1 s) waits for the loading screen to be painted: nothing sees or touches it before.
      const HOLD = { updatePropStreaming: () => {}, ensureNearbyOutposts: () => {}, cameraCollisionT: () => 1 };
      const release = () => { for (const k in HOLD) if (this[k] === HOLD[k]) delete this[k]; };
      this.loadVeil(this.lvZoneName(wid), 'Travelling', () => {
        if (late) Object.assign(this, HOLD);
        r = orig.warpToZone.apply(this, args);
      }, { zone, cap: 4000, travel: late, settle: () => { release(); return this.lvSettleIn(); } }).finally(release);
      return r;
    };
  }

  // a new hero entering the world: cover the first frames (they compiled for ~0.5 s with the picture frozen)
  if (orig.startOrResumeGame) {
    GP.startOrResumeGame = function () {
      // The account form validates and persists the hero asynchronously.
      // Only acctEnterFreshInPlace should start the world transition.
      if (this._acctCreate) return orig.startOrResumeGame.apply(this, arguments);
      // the world already runs behind the hero picker, so 'entering' = the picker (or the title / account screen) is up
      const picking = !this.isInWorld || !!document.querySelector('#hero-modal.active') || document.body.classList.contains('cr-acct-on');
      if (!picking || this._lv || this._lvEntering) return orig.startOrResumeGame.apply(this, arguments);
      const v = el();
      v.querySelector('.t').textContent = 'Ashenvale';
      v.querySelector('.s').textContent = 'Entering the world';
      pReset(); pPhase(0, 20, 'Preparing');
      v.classList.add('on');
      this._lvEntering = true;
      const args = arguments;
      // let the veil paint before the heavy first world frame runs
      requestAnimationFrame(() => requestAnimationFrame(() => {
        this._lvEntering = false;
        try { orig.startOrResumeGame.apply(this, args); } catch (e) { console.warn('[veil] start failed', e); }
        // the picker closes a moment later; give up (and lift the veil) if nothing entered within ~1.5 s
        const t0 = performance.now();
        const check = () => {
          const entered = this.isInWorld && !document.querySelector('#hero-modal.active') && !document.body.classList.contains('cr-acct-on');
          if (entered) {
            // loadVeil puts it straight back with its own timing; a place already loading behind it (the prologue
            // cove) keeps it up: dropping it here showed the hero standing on the beach before the scene began
            if (!this._lv) v.classList.remove('on');
            this.loadVeil('Ashenvale', 'Entering the world', null, { cap: 6000, min: 500, travel: true, ok: () => this.isInWorld });
            return;
          }
          if (performance.now() - t0 > 1500) { if (!this._lv) v.classList.remove('on'); return; }   // account screen etc.
          requestAnimationFrame(check);
        };
        check();
      }));
    };
  }

  // the Ignaroth opening starts when the player can see it
  if (orig.updateBossOpening) {
    GP.updateBossOpening = function () {
      if (this._lv) return undefined;
      return orig.updateBossOpening.apply(this, arguments);
    };
  }

  // returning heroes behind 'Entering Ashenvale…': warm up first, and wait for desktop-smooth frames
  if (orig.acctRevealWhenSmooth) {
    GP.acctRevealWhenSmooth = function () {
      const r = orig.acctRevealWhenSmooth.apply(this, arguments);
      try {
        // a veil that links in the background is already up behind this screen, and does the same
        frames(3).then(() => { if (this._lv && this._lvInfo?.bg) throw 0; }).then(() => { const z = !this._cvPending && this.lvZoneAt(); return z ? this.lvPreloadZone(z, 2500) : 0; })
          .then(() => frames(2)).then(() => { this.lvWarm(); return frames(3); }).then(() => this.lvWarm()).catch(() => {});
      } catch (e) { /* best effort */ }
      return r;
    };
  }
})();
