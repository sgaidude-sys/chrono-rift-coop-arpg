/* =============================================================================
 * Chrono-Rift — loading veils: no lag spikes in front of the player (?veil=0 = off)
 *
 *  The first frames of a new place compile shaders, upload textures and build monster models, which
 *  froze the picture for 0.1–0.5 s on a fast PC (much longer on a slow one) at three moments:
 *  entering the world as a new hero, fast travel (waypoints, death, resume) and the first frames
 *  after loading. A dark loading screen now covers those moments:
 *
 *   • it appears at once (the move itself stays instant, so callers that act right after it work)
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
  #cr-lveil .w { text-align: center; }
  #cr-lveil .t { font-family: 'Cinzel', serif; font-weight: 700; font-size: clamp(26px, 3.4vw, 46px); letter-spacing: .14em; color: #ffe599;
    text-shadow: 0 3px 18px rgba(0,0,0,.9), 0 0 24px rgba(243,200,107,.35); }
  #cr-lveil .s { margin-top: 10px; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .42em; text-transform: uppercase; color: #D4AF37; }
  #cr-lveil .bar { width: min(260px, 60vw); height: 2px; margin: 26px auto 0; background: rgba(212,175,55,.18); overflow: hidden; }
  #cr-lveil .bar i { display: block; height: 100%; width: 40%; background: linear-gradient(90deg, transparent, #D4AF37, #fff3c4, #D4AF37, transparent);
    animation: crLveil 1.4s ease-in-out infinite; }
  @keyframes crLveil { 0% { transform: translateX(-110%); } 100% { transform: translateX(260%); } }
  `;
  function el() {
    let v = document.getElementById('cr-lveil');
    if (v) return v;
    const s = document.createElement('style'); s.id = 'cr-lveil-css'; s.textContent = CSS; document.head.appendChild(s);
    v = document.createElement('div'); v.id = 'cr-lveil';
    v.innerHTML = '<div class="w"><div class="t"></div><div class="s"></div><div class="bar"><i></i></div></div>';
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'wheel'].forEach((ev) => v.addEventListener(ev, (e) => e.stopPropagation()));
    document.body.appendChild(v);
    return v;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // a hidden tab gets no animation frames: never wait on them for long
  const frames = (n) => new Promise((r) => { let k = 0; const to = setTimeout(r, 120 * n + 200); const f = () => { if (++k >= n) { clearTimeout(to); r(); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const smooth = (minMs, capMs, okFn) => new Promise((resolve) => {
    const t0 = performance.now(); let last = t0, good = 0, done = false;
    const end = () => { if (!done) { done = true; resolve(Math.round(performance.now() - t0)); } };
    const tick = () => {
      if (done) return;
      const n = performance.now(), dt = n - last; last = n;
      good = (dt < 40 && (!okFn || okFn())) ? good + 1 : 0;
      if ((n - t0 >= minMs && good >= 8) || n - t0 >= capMs) { end(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(end, capMs + 600);
  });

  const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'lightMap', 'bumpMap', 'specularMap', 'displacementMap'];

  Object.assign(GP, {
    // compile every shader the scene needs and upload its textures, so the next frames have nothing new to do
    lvWarm() {
      const r = this.renderer, s = this.scene, c = this.camera;
      if (!r || !s || !c) return 0;
      const t0 = performance.now();
      try { r.compile(s, c); } catch (e) { /* best effort */ }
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

    // load the monster models of a zone (resolves when all are in, or after capMs)
    lvPreloadZone(zoneId, capMs) {
      const Z = (M.ZONES || []).find((z) => z.id === zoneId), T = M.MOB_TYPES || {};
      if (!Z || !this.ensureMobModel) return Promise.resolve(0);
      const keys = [...new Set((Z.mobs || []).map((m) => T[m.type] && T[m.type].model).filter(Boolean))].filter((k) => !this.modelCache[k]);
      if (!keys.length) return Promise.resolve(0);
      const all = Promise.all(keys.map((k) => new Promise((res) => { try { this.ensureMobModel(k, () => res()); } catch (e) { res(); } })));
      return Promise.race([all, wait(capMs || 2500)]).then(() => keys.length);
    },

    lvZoneAt() {
      const p = this.player;
      try { const W = this.worldGen, z = W && W.zoneAt(p.pos.x, p.pos.z), Z = z && W.zones && W.zones[z.i]; if (Z && Z.id) return Z.id; } catch (e) { /* no world yet */ }
      return null;
    },

    // show the veil now, run work() at once, then warm up behind it and fade out when the frames are smooth
    loadVeil(title, sub, work, opts) {
      opts = opts || {};
      const v = el();
      if (this._lv) {                                                  // already covered: just do the move
        if (work) work();
        if (opts.until) {                                              // and keep the veil up until this is ready too
          (this._lvExtra = this._lvExtra || []).push([opts.until, opts.untilCap || 4000]);
          if (title) { v.querySelector('.t').textContent = title; v.querySelector('.s').textContent = sub || ''; }
        }
        return this._lv;
      }
      v.querySelector('.t').textContent = title || '';
      v.querySelector('.s').textContent = sub || '';
      v.classList.add('on');
      document.body.classList.add('cr-veiled');
      const info = this._lvInfo = { title, t0: performance.now() };
      if (work) { try { work(); } catch (e) { console.warn('[veil] work failed', e); } }
      this._lv = (async () => {
        try {
          await frames(2);                                           // the new place is in the scene
          const zone = opts.zone || this.lvZoneAt();
          if (zone) info.models = await this.lvPreloadZone(zone, opts.preloadCap || 2500);
          if (opts.until) await Promise.race([opts.until(), wait(opts.untilCap || 4000)]);
          await frames(2);                                           // models applied to the monsters
          info.warm1 = this.lvWarm();
          await frames(3);                                           // shadow and post-process passes see it once
          info.warm2 = this.lvWarm();
          info.smooth = await smooth(opts.min || 350, opts.cap || 4000, opts.ok);
          // waits added while the veil was already up (a new place built behind the entry screen)
          while (this._lvExtra && this._lvExtra.length) {
            const [until, cap] = this._lvExtra.shift();
            await Promise.race([until(), wait(cap)]);
            await frames(2); this.lvWarm(); await frames(3); this.lvWarm();
            info.smooth2 = await smooth(opts.min || 350, opts.cap || 4000, opts.ok);
          }
        } catch (e) { console.warn('[veil]', e); }
        info.ms = Math.round(performance.now() - info.t0);
        window.CR_LVEIL = info;
        v.classList.remove('on');
        document.body.classList.remove('cr-veiled');
        this._lv = null;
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
      const args = arguments; let r;
      this.loadVeil(this.lvZoneName(wid), 'Travelling', () => { r = orig.warpToZone.apply(this, args); }, { zone, cap: 4000 });
      return r;
    };
  }

  // a new hero entering the world: cover the first frames (they compiled for ~0.5 s with the picture frozen)
  if (orig.startOrResumeGame) {
    GP.startOrResumeGame = function () {
      // the world already runs behind the hero picker, so 'entering' = the picker (or the title / account screen) is up
      const picking = !this.isInWorld || !!document.querySelector('#hero-modal.active') || document.body.classList.contains('cr-acct-on');
      if (!picking || this._lv || this._lvEntering) return orig.startOrResumeGame.apply(this, arguments);
      const v = el();
      v.querySelector('.t').textContent = 'Ashenvale';
      v.querySelector('.s').textContent = 'Entering the world';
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
            v.classList.remove('on');                                // loadVeil puts it straight back with its own timing
            this.loadVeil('Ashenvale', 'Entering the world', null, { cap: 6000, min: 500, ok: () => this.isInWorld });
            return;
          }
          if (performance.now() - t0 > 1500) { v.classList.remove('on'); return; }   // account screen etc.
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
        frames(2).then(() => { const z = this.lvZoneAt(); return z ? this.lvPreloadZone(z, 2500) : 0; })
          .then(() => frames(2)).then(() => { this.lvWarm(); return frames(3); }).then(() => this.lvWarm());
      } catch (e) { /* best effort */ }
      return r;
    };
  }
})();
