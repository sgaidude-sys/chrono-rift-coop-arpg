/* =====================================================================================================
 *  mmo_walksurf.js — raised floors you can walk up: the Rift Gate stairs and the town's portal dais
 *
 *  The world's ground is a height map (the GPU lifts every mesh by it), so steps built as meshes on top
 *  of it had no footing: heroes walked through them at sand level. Here each such structure gives a
 *  small floor-height function; the hero's, Lyra's, party members' and town wanderers' models are
 *  raised onto it for the frame's render (their logical y, jumps and physics are untouched), and the
 *  camera and floating text follow through terrainVisualHeight.
 *    • Lyra's Rift Gate on the beach (mmo_riftvfx spawnTownWarpPortal): four flights of stairs to a
 *      platform, measured from the model; its four corner pillars are solid.
 *    • The Ashenvale Rift Gate dais at the town centre (mmo_architecture): two low octagonal tiers.
 *  Loads after mmo_cove.js (wraps its terrainVisualHeight and opHuntHere).
 * ===================================================================================================== */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { terrainVisualHeight: GP.terrainVisualHeight, renderFrame: GP.renderFrame, opHuntHere: GP.opHuntHere, spawnTownWarpPortal: GP.spawnTownWarpPortal, coveLeave: GP.coveLeave };
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // Lyra's Rift Gate, in its own frame (model scale 0.72, sunk 0.28 m): platform ±2 m at 0.9 m, four
  // 2.4 m-wide flights falling from 1.0 m at 2.4 m out to the sand at 4.5 m, pillars at the corners
  function gateFloor(a, b) {
    const ax = Math.abs(a), bz = Math.abs(b), lo = Math.min(ax, bz), hi = Math.max(ax, bz);
    if (hi <= 2.05) return lo > 1.25 ? 1.0 : 0.9;                 // the platform (pillar corners are blocked)
    if (lo <= 1.4 && hi < 4.6) return clamp01((4.5 - hi) / 2.1);  // a flight
    return 0;
  }
  // the town dais: tiers at 0.30 m (r < 3.55) and 0.20 m (r < 4.5)
  function daisFloor(r) { return r < 3.55 ? 0.3 : r < 4.5 ? 0.2 : 0; }

  Object.assign(GP, {
    // extra floor height above the ground at (x, z), 0 where there is none
    walkSurfaceY(x, z) {
      let h = 0;
      const S = this._walkSurf;
      if (S) for (const s of S) {
        const dx = x - s.x, dz = z - s.z;
        if (dx * dx + dz * dz > s.R * s.R) continue;
        const k = s.k ? s.k() : 1; if (k <= 0) continue;
        const a = dx * s.c - dz * s.s, b = dx * s.s + dz * s.c;      // into the structure's own frame
        const v = s.f(a, b) * k;
        if (v > h) h = v;
      }
      if (this._bastionBuilt && !(this.inCove && this.inCove()) && Math.abs(x) < 4.6 && Math.abs(z) < 4.6) {
        const v = daisFloor(Math.hypot(x, z)); if (v > h) h = v;
      }
      return h;
    },

    terrainVisualHeight(x, z) {
      const t = orig.terrainVisualHeight.apply(this, arguments);
      return this._walkSurf || this._bastionBuilt ? t + this.walkSurfaceY(x, z) : t;
    },

    // the walkers' models stand on the floor for this frame's render, then go back to their logical height
    renderFrame() {
      const lifted = [];
      const lift = (e) => {
        const m = e && e.meshRoot; if (!m || !m.visible) return;
        const pos = e.pos || m.position;
        const h = this.walkSurfaceY(pos.x, pos.z);
        // ease up and down the steps instead of snapping a riser at a time
        e._wsY = e._wsY === undefined ? h : e._wsY + (h - e._wsY) * 0.35;
        if (Math.abs(e._wsY) < 0.002) { e._wsY = 0; return; }
        m.position.y += e._wsY; lifted.push([m, e._wsY]);
      };
      if (this._walkSurf || this._bastionBuilt) {
        try {
          lift(this.player);
          (this.aiAllies || []).forEach(lift);
          if (this.remotePeers && this.remotePeers.forEach) this.remotePeers.forEach(lift);
          (this._wander || []).forEach(lift);
          (this.townNPCs || []).forEach(lift);                          // Lyra stands on the gate's steps, not in them
        } catch (e) { /* a walker mid-dispose */ }
      }
      try {
        return orig.renderFrame ? orig.renderFrame.apply(this, arguments) : this.renderer.render(this.scene, this.camera);
      } finally {
        for (const [m, y] of lifted) m.position.y -= y;
      }
    },

    // Lyra's gate on the beach: register its stairs and make its pillars solid
    spawnTownWarpPortal(pos, yaw) {
      const g = orig.spawnTownWarpPortal.apply(this, arguments);
      if (!g || !pos) return g;
      const yw = isFinite(yaw) ? yaw : 0;
      const shrine = g.children[0];
      const surf = {
        x: g.position.x, z: g.position.z, R: 6.6, c: Math.cos(yw), s: Math.sin(yw), f: gateFloor, g,
        k: () => (g.parent ? clamp01(1 + (shrine ? shrine.position.y : 0) / 4.2) : 0),   // it rises out of the sand
      };
      this._walkSurf = (this._walkSurf || []).filter((s) => s.g && s.g.parent && s.g !== g);
      this._walkSurf.push(surf);
      const C = this._cove;
      if (C && C.on && C.blockers) {
        if (C._gateBlk) C._gateBlk.forEach((b) => { const i = C.blockers.indexOf(b); if (i >= 0) C.blockers.splice(i, 1); });
        C._gateBlk = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sa, sb]) => {
          const a = 1.68 * sa, b = 1.68 * sb;                        // own frame → world (inverse of the turn above)
          return [surf.x + a * surf.c + b * surf.s, surf.z - a * surf.s + b * surf.c, 0.5];
        });
        C.blockers.push(...C._gateBlk);
      }
      return g;
    },

    coveLeave() {
      const C = this._cove;
      if (C && C._gateBlk) { C._gateBlk.forEach((b) => { const i = C.blockers.indexOf(b); if (i >= 0) C.blockers.splice(i, 1); }); C._gateBlk = null; }
      this._walkSurf = null;
      return orig.coveLeave ? orig.coveLeave.apply(this, arguments) : undefined;
    },
  });
})();
