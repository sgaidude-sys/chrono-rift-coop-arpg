/* =============================================================================
 * Chrono-Rift — lighter materials on phones and tablets (performance phase 1)
 *
 *  Measured on phone settings in the Bastion: ~256 textures on the GPU, 124 of them 256x256
 *  normal / roughness / metalness maps on the town NPCs and heroes (999 material slots). On a phone
 *  screen those detail maps are barely visible, yet every pixel of every character samples them and
 *  they hold ~40 MB of GPU memory, the usual reason a phone browser drops the WebGL context.
 *
 *  Here, on touch devices only (phones / tablets): every MeshStandard/Physical material in the scene (and in the
 *  model cache, so new copies arrive already light) loses its normal / roughness / metalness / AO /
 *  bump maps, keeps its colour map, and the dropped textures are freed from the GPU. Metal that had
 *  no map left is toned down so it does not render black.
 *
 *  Desktops are never touched, at any graphics level: an automatic drop to Low on a slow moment must
 *  not strip a desktop's detail maps for the rest of the session.
 *
 *  Off switch: ?lite=0 (or localStorage cr_lite_off = 1). ?lite=on forces it on a desktop (testing).
 *  window.CR_LITE.stats shows what it did.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('lite') === '0';
  try { if (localStorage.getItem('cr_lite_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  const force = QP.get('lite') === 'on';
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const stats = { materials: 0, textures: 0, halved: 0, sweeps: 0, ms: 0 };
  window.CR_LITE = { off, stats };
  if (off) return;
  // half-size colour maps: phones only (?lite=full keeps them full size)
  const halve = (coarse || force) && QP.get('lite') !== 'full';

  const DROP = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap'];
  const freed = new Set();
  const halfOf = new WeakMap(), seenTex = new WeakSet();

  function liteMaterial(m) {
    if (!m || m.userData.__crLite || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return;
    m.userData.__crLite = 1;
    let changed = false;
    for (let i = 0; i < DROP.length; i++) {
      const k = DROP[i], t = m[k];
      if (!t) continue;
      if (k === 'metalnessMap' && m.metalness > 0.3) m.metalness = 0.3;   // no map + no env map = black metal
      if (k === 'roughnessMap' && m.roughness < 0.55) m.roughness = 0.55;
      m[k] = null; freed.add(t); changed = true;
    }
    if (changed) { m.needsUpdate = true; stats.materials++; }
    if (halve) { halveTex(m.map); halveTex(m.emissiveMap); }
  }

  // colour maps of 512 px and up drawn at half size (a phone shows a character a few hundred pixels
  // tall): the same Texture object gets a smaller image, so every material using it follows
  function halveTex(t) {
    if (!t || !t.image || seenTex.has(t) || t.isDataTexture || t.isCompressedTexture || t.isVideoTexture) return;
    const im = t.image;
    const isBmp = typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap;
    const isImg = typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement;
    if (!isBmp && !isImg) return;
    const w = im.width, h = im.height;
    seenTex.add(t);
    if (w < 512 || h < 512) return;
    try {
      // one small copy per source image (several Texture objects can share one image); the source is
      // not closed, so a texture cloned from it later still works
      let c = halfOf.get(im);
      if (!c) {
        c = document.createElement('canvas');
        c.width = w >> 1; c.height = h >> 1;
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        halfOf.set(im, c);
        stats.halved++;
      }
      t.image = c; t.needsUpdate = true;
    } catch (e) { /* tainted or detached image: leave it */ }
  }

  function sweepObject(root) {
    root.traverse((o) => {
      const mm = o.material; if (!mm) return;
      if (Array.isArray(mm)) for (let i = 0; i < mm.length; i++) liteMaterial(mm[i]);
      else liteMaterial(mm);
    });
  }

  function disposeFreed() {
    if (!freed.size) return;
    freed.forEach((t) => { try { t.dispose(); stats.textures++; } catch (e) { /* already gone */ } });
    freed.clear();
  }

  // phones: slim every model as it finishes loading, before its first frame, so nothing is uploaded to the
  // GPU twice (the per-frame sweep below catches anything missed)
  if (coarse || force) {
    const LP = THREE.GLTFLoader && THREE.GLTFLoader.prototype;
    if (LP && LP.parse && !LP.__crLite) {
      LP.__crLite = true;
      const parse0 = LP.parse;
      LP.parse = function (data, path, onLoad, onError) {
        const wrapped = typeof onLoad === 'function' ? function (gltf) {
          try { if (gltf && gltf.scene) sweepObject(gltf.scene); } catch (e) { /* the sweep catches it later */ }
          return onLoad.apply(this, arguments);
        } : onLoad;
        return parse0.call(this, data, path, wrapped, onError);
      };
    }
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld };
  Object.assign(GP, {
    perfLiteOn() {
      return force || coarse;
    },
    perfSweep() {
      const t0 = performance.now();
      if (this.modelCache) for (const k in this.modelCache) { const tpl = this.modelCache[k]; const root = tpl && (tpl.scene || tpl); if (root && root.traverse) sweepObject(root); }
      if (this.scene) sweepObject(this.scene);
      disposeFreed();
      stats.sweeps++; stats.ms = +(performance.now() - t0).toFixed(1);
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      this._perfT = (this._perfT === undefined ? 1 : this._perfT) - (dt || 0.016);
      if (this._perfT <= 0) {
        // often at first (models stream in), then every few seconds
        this._perfT = (this._perfN = (this._perfN || 0) + 1) < 15 ? 1 : 4;
        try { if (this.perfLiteOn()) this.perfSweep(); } catch (e) { if (!this._perfErr) { this._perfErr = 1; console.warn('[perf]', e); } }
      }
      return r;
    }
  });
})();
