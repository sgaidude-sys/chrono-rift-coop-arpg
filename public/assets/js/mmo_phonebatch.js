/* =============================================================================
 * Chrono-Rift — fewer draw calls on phones (town and hamlets)
 *
 *  Measured on phone settings, the town cost ~400 draw calls: every house, tower, stall, barrel and
 *  column is a GLB of 2-8 parts, each part its own textured material, so every copy costs one draw
 *  per part.
 *
 *  Each part of the static multi-part props is drawn ONCE for all nearby copies
 *  (an InstancedMesh per part: all the houses' roofs in one draw). The props stay in the scene as before
 *  (distance culling, the Super Spell slicing and the rewind all keep working on them): only their own
 *  meshes stop drawing, and a copy that is hidden or sliced drops out of the batch. Measured on phone
 *  settings: town centre 396 -> 264 draw calls, the opening's spot 319 -> 222. What is left is mostly
 *  characters (heroes and town NPCs are 12-34 meshes each).
 *
 *  On for phones (coarse pointer) and ?fx=low; ?phonebatch=on tries it on desktop, ?phonebatch=off
 *  turns it off.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const QP = new URLSearchParams(location.search);
  const flag = QP.get('phonebatch');
  const phone = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || QP.get('fx') === 'low';
  if (flag === 'off' || (!phone && flag !== 'on')) return;

  // static props only (nothing here animates its parts)
  const BATCH = {
    'bg_medieval_house.glb': 1, 'bg_medieval_tower.glb': 1, 'bg_market_stall.glb': 1, 'bg_fence_iron.glb': 1, 'bg_fence_wood.glb': 1,
    'bg_scifi_citadel_wall.glb': 1, 'bg_dungeon_cage_arch.glb': 1, 'prop_house_corner.glb': 1, 'prop_wagon.glb': 1,
    'prop_barrel.glb': 1, 'prop_crate.glb': 1, 'prop_anvil.glb': 1, 'prop_weaponstand.glb': 1, 'prop_cauldron.glb': 1,
    'prop_bookstand.glb': 1, 'prop_column_astra.glb': 1, 'prop_column_pipes.glb': 1
  };
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { updateMMOWorld: GP.updateMMOWorld };

  Object.assign(GP, {
    // take new props into the batch: their meshes stop drawing, their parts join the part's batch
    pbRegister() {
      const B = this._pb || (this._pb = { props: [], groups: new Map(), sig: -1, t: 0 });
      const list = this.worldProps || [];
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (!o || o.userData._pb || !BATCH[o.userData.propFile]) continue;
        o.userData._pb = true;
        o.updateMatrixWorld(true);
        const parts = [];
        let ok = true;
        o.traverse((n) => { if (n.isMesh) { if (n.isSkinnedMesh || Array.isArray(n.material)) ok = false; else parts.push(n); } });
        if (!ok || !parts.length) continue;
        const idx = B.props.length;
        B.props.push(o);
        parts.forEach((n) => {
          const key = n.geometry.uuid + '|' + n.material.uuid;
          let G = B.groups.get(key);
          if (!G) { G = { geo: n.geometry, mat: n.material, cast: n.castShadow, recv: n.receiveShadow, ro: n.renderOrder, list: [], inst: null }; B.groups.set(key, G); }
          G.list.push({ p: idx, m: n.matrixWorld.clone() });
          n.visible = false;
        });
      }
    },

    // rebuild the batches when the set of shown copies changes (walking about, a cut, the rewind)
    pbRebuild() {
      const B = this._pb; if (!B) return;
      let sig = 0;
      for (let i = 0; i < B.props.length; i++) { const o = B.props[i]; if (o.visible && !o.userData._sliced && o.parent) sig = (sig * 31 + i + 1) % 1000000007; }
      if (sig === B.sig) return;
      B.sig = sig;
      B.groups.forEach((G) => {
        let n = 0;
        for (let k = 0; k < G.list.length; k++) { const o = B.props[G.list[k].p]; if (o.visible && !o.userData._sliced && o.parent) n++; }
        if (!n) { if (G.inst) G.inst.visible = false; return; }
        if (!G.inst || G.inst.userData.cap < G.list.length) {
          if (G.inst) { this.scene.remove(G.inst); G.inst.dispose && G.inst.dispose(); }
          const im = new THREE.InstancedMesh(G.geo, G.mat, G.list.length);
          im.userData.cap = G.list.length;
          im.frustumCulled = false;            // r128 culls an InstancedMesh by the part's own bounds at the origin
          im.castShadow = G.cast; im.receiveShadow = G.recv; im.renderOrder = G.ro;
          im.matrixAutoUpdate = false;
          this.scene.add(im);
          G.inst = im;
        }
        let j = 0;
        for (let k = 0; k < G.list.length; k++) {
          const e = G.list[k], o = B.props[e.p];
          if (o.visible && !o.userData._sliced && o.parent) G.inst.setMatrixAt(j++, e.m);
        }
        G.inst.count = j;
        G.inst.visible = true;
        G.inst.instanceMatrix.needsUpdate = true;
      });
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try {
        const B = this._pb || (this._pb = { props: [], groups: new Map(), sig: -1, t: 0 });
        B.t -= dt;
        if (B.t <= 0) { B.t = 0.25; this.pbRegister(); this.pbRebuild(); }
      } catch (e) { if (!this._pbErr) { this._pbErr = true; console.warn('[phonebatch]', e); } }
    }
  });
})();
