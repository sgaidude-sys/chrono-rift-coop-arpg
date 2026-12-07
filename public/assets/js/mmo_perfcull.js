/* =============================================================================
 * Chrono-Rift — skip off-screen characters on phones and tablets (performance phase 2)
 *
 *  Every character model (town NPCs, wandering heroes, monsters, other players) is set to draw even
 *  when it is off-screen. The terrain lift happens in the vertex shader, so three.js's own off-screen
 *  test can't be trusted for them. Measured on phone settings in the Bastion: 6 of the 8 characters
 *  drawn from the town centre were off-screen, and characters were 204 of 367 draw calls. At the
 *  spawn point, three wanderers 60-80 m away cost 100 of 266.
 *
 *  Here, on touch devices only: right before each frame is drawn, a character whose generous bounding
 *  sphere (its real terrain height, its size + 3 m) is fully outside the camera view is skipped for that
 *  draw, and shown again straight after. Game logic, animation and picking never see a change. Bosses,
 *  the scripted prologue dragon and the player are always drawn.
 *
 *  Off switch: ?cull=0 (or localStorage cr_cull_off = 1). ?cull=on forces it on a desktop (testing).
 *  window.CR_CULL.stats shows what it did.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('cull') === '0';
  try { if (localStorage.getItem('cr_cull_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  const force = QP.get('cull') === 'on';
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const stats = { draws: 0, skipped: 0, lastSkipped: 0, ms: 0 };
  window.CR_CULL = { off, on: !off && (coarse || force), stats };
  if (off || !(coarse || force)) return;

  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const hidden = [];

  function cullPass(g, cam) {
    const t0 = performance.now();
    cam.updateMatrixWorld();
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    fr.setFromProjectionMatrix(pm);
    const th = g.terrainVisualHeight ? (x, z) => g.terrainVisualHeight(x, z) || 0 : () => 0;
    const test = (e) => {
      const root = e && e.meshRoot;
      if (!root || !root.visible || e === g.player || e.isBoss || e.bossDef || e._scripted) return;
      const x = root.position.x, z = root.position.z;
      const h = Math.max(1.8, +e.desiredHeight || 2);
      sph.center.set(x, th(x, z) + (e.hover || 0) + h * 0.5, z);
      sph.radius = h * 0.75 + 3;
      if (!fr.intersectsSphere(sph)) { root.visible = false; hidden.push(root); }
    };
    const lists = [g.townNPCs, g._wander, g.monsters];
    for (let l = 0; l < lists.length; l++) { const a = lists[l]; if (a) for (let i = 0; i < a.length; i++) test(a[i]); }
    if (g.remotePeers && g.remotePeers.forEach) g.remotePeers.forEach(test);
    stats.draws++; stats.lastSkipped = hidden.length; stats.skipped += hidden.length;
    stats.ms = +(performance.now() - t0).toFixed(3);
    return hidden.length;
  }

  function hook(g) {
    const r = g.renderer;
    if (!r || r.__crCull) return;
    r.__crCull = true;
    const r0 = r.render;
    r.render = function (scene, cam) {
      // only the main view (directly or through the post-processing pass); portraits and previews draw as before
      if (scene !== g.scene || cam !== g.camera) return r0.apply(this, arguments);
      try { cullPass(g, cam); } catch (e) { while (hidden.length) hidden.pop().visible = true; }
      try { return r0.apply(this, arguments); } finally { while (hidden.length) hidden.pop().visible = true; }
    };
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld };
  Object.assign(GP, {
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      if (this.renderer && !this.renderer.__crCull) { try { hook(this); } catch (e) { /* draws as before */ } }
      return r;
    }
  });
})();
