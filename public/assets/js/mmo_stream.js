// Only the Cove has its own complete, self-contained environment. Stage the
// mainland separately. Never substitute an unrigged character on a slow link.
(() => {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const near = (entity,p,r) => entity.pos && (entity.pos.x-p.x)**2 + (entity.pos.z-p.z)**2 <= r*r;

  window.addEventListener('keydown', e => {
    const cover=window.game?._assetHold;
    if (cover && !cover.contains(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.stopImmediatePropagation();
    }
  },true);

  GP.monitorWorldModels = function () {
    const loader = this.loader, load = loader.load.bind(loader);
    // Retry individual files. A failed download for a distant zone must
    // never enable stand-ins in the current scene.
    loader.load = (url, done, progress, fail) => {
      let attempt = 0;
      const retry = e => {
        if (++attempt > 2) { fail?.(e); return; }
        setTimeout(request, 360*attempt);
      };
      const request = () => load(url, done, progress, retry);
      return request();
    };
  };

  GP.stageMainland = function () {
    if (this._worldArtReleased) return;
    this._worldArtReleased = true;
    window.CR_WORLD_MAPS?.start();
    this._startDeferredEnvModels?.(true);
  };

  // The base models in propInst are collision/fit references, never a
  // playable scene. Wait for their replacement and the final instance counts.
  GP.worldArtWaiting = function () {
    if (!this.isInWorld || !this.player || this._cvPending || this._lvEntering) return '';
    const p = this.player;
    if (!p.glbNode || !p.glbNode.parent) return 'Preparing your hero';
    if (p._mount && !p._mount.ready) return 'Summoning your mount';
    if (this.inCove?.()) {
      if (this._cvS && !this._worldArtReleased && !p._cvWake && !this._lv) {
        if (!this._mainlandAt) this._mainlandAt = performance.now()+1300;
        if (performance.now() > this._mainlandAt) this.stageMainland();
      }
    } else {
      this.stageMainland();
      const env = this._envm;
      if (env?.error || env?.remaining || env?.finishing || window.CR_WORLD_MAPS?.remaining)
        return 'Preparing the landscape';
      if (this._mainlandBound !== this.townNPCs) {
        if (this.townNPCs?.some(n => n.modelKey && !n.glbNode && near(n,p.pos,75))) return 'Gathering the townsfolk';
        if (this._mmoProps && Object.values(this._mmoProps).some(entry => !entry.scene)) return 'Preparing the settlement';
        if (this.townNPCs?.every(n => !n.modelKey || n.glbNode)) this._mainlandBound = this.townNPCs;
      }
    }
    // Only inspect missing rigs. This set is normally empty, even in raids.
    if (this._streamMobs?.size) {
      for (const m of this._streamMobs) {
        if (m.glbNode || m.dead || !m.meshRoot?.parent) { this._streamMobs.delete(m); continue; }
        if (!near(m,p.pos,52)) continue;
        if (!this.monsters.includes(m)) { this._streamMobs.delete(m); continue; }
        if (this.modelCache[m.modelKey]) {
          if (m._pendingCampVisual) this.prepareCampVisual(m);
          else this.applyMobModel(m);
          if (m.glbNode) { this._streamMobs.delete(m); continue; }
        }
        return 'Preparing the encounter';
      }
    }
    return '';
  };

  // Ordinary loads finish inside the existing veil. Only cover gameplay
  // when a required model is still unavailable after that veil, or a
  // late spawn/instant warp has outrun prefetch. Never uncover on timeout.
  GP.waitForWorldArt = function () {
    if (this._lv || !this.isInWorld || this._lvEntering || this._cvPending) return false;
    if (window.CR_COVE && window.CR_FIRST_RUN && !this._cvStarted && !this._opResumed) return false;
    const waiting = this.worldArtWaiting();
    if (!waiting) {
      if (this._assetHold) {
        this._assetHold.remove();
        this._assetHold = null;
        this._assetSince = 0;
        document.body.classList.remove('cr-art-wait');
      }
      return false;
    }
    if (!this._assetHold) {
      const pane = this._assetHold = document.createElement('div');
      this._assetSince = performance.now();
      pane.id = 'cr-art-wait';
      pane.setAttribute('role','status');
      pane.innerHTML = '<div><strong>Ashenvale</strong><p></p><button type="button" hidden>Reload and retry</button></div>';
      pane.querySelector('button').onclick = () => location.reload();
      document.body.appendChild(pane);
      document.body.classList.add('cr-art-wait');
      this.mouseDownLeft = this._touchAttack = false;
      if (this.keys) for (const key in this.keys) this.keys[key]=false;
      // Deferred actor/prop requests normally drain as the world ticks.
      // While solo simulation is held the normal timer cannot advance.
      if (!this.inCove?.() && this._deferredLoads?.length) this.releaseDeferredLoads?.(false);
    }
    const late = performance.now()-this._assetSince > 12000;
    const label = this._assetHold.querySelector('p');
    const text = late ? 'Still waiting for game files. Check your connection or retry.' : waiting+'…';
    if (label.textContent !== text) label.textContent = text;
    if (late) this._assetHold.querySelector('button').hidden = false;
    return true;
  };
})();
