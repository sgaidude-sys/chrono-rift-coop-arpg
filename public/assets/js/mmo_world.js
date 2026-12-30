// =============================================================================
// CHRONO-RIFT MMO WORLD — procedural 3.2 km world, zone streaming, camps,
// boss AI with learnable ability rotations, world bosses, world map/minimap.
// Mixed into ChronoRiftCoOpGame.prototype (loaded after the main script).
// =============================================================================
(function () {
  'use strict';
  const M = window.MMO;
  const W = M.WORLD;
  const mobModelV5 = new Set([
    'qm/more_dragon', 'qm/fly_dragon', 'qm/blob_greenblob',
    'qm/blob_pinkblob', 'qm/basic_frog', 'qm/basic_wasp',
    'qm/blob_birb', 'qm/basic_spider', 'qm/basic_snake',
    'qm/basic_snake_angry', 'qm/more_skeleton', 'qm/more_bat',
    'qm/more_slime', 'qm/fly_ghost', 'qm/fly_ghost_skull',
    'qm/big_cactoro', 'qm/blob_cactoro', 'qm/big_dino',
    'qm/big_tribal', 'qm/big_orc', 'qm/fly_armabee',
    'qm/fly_armabee_evolved', 'qm/big_orc_skull', 'qm/blob_yeti',
    'qm/fly_glub', 'qm/fly_goleling', 'qm/fly_goleling_evolved',
    'qm/blob_fish', 'qm/big_yeti', 'qm/fly_hywirl',
    'qm/blob_alien', 'qm/big_alien', 'qm/fly_squidle',
    'qm/big_demon', 'qm/fly_alpaking_evolved', 'qm/big_bluedemon',
    'qm/big_ninja', 'qm/blob_wizard', 'qm/blob_ninja',
    'qm/fly_dragon_evolved'
  ]);
  const ASSET = (typeof ASSET_ROOT !== 'undefined') ? ASSET_ROOT : 'assets/';
  // World map: which side of its pin each place's label tries first (compass letters, best first)
  const ATLAS_SIDES = {
    meadows: { region: 's e w n', boss: 's e w' },
    badlands: { boss: 'n w e' },
    frostpeak: { boss: 'n e s' },
    citadel: { region: 's e n w', boss: 'w n s' }
  };

  // Seeded layout, noise and terrain math live in world_core.js (shared with any server)
  const { mulberry32, hash2, vnoise, fbm, smooth, dist2, WorldGen, PROP_SCALE, PROP_COLLIDE } = window.ChronoWorld;

  // ---------------------------------------------------------------------------
  // Low-poly prop geometry (merged, vertex coloured) — no external deps
  // ---------------------------------------------------------------------------
  function part(geo, colorHex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(tx, ty, tz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    g.applyMatrix4(m);
    const col = new THREE.Color(colorHex);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  function merge(parts) {
    let total = 0;
    parts.forEach(p => { total += p.attributes.position.count; });
    const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    parts.forEach((p) => {
      pos.set(p.attributes.position.array, o * 3);
      col.set(p.attributes.color.array, o * 3);
      o += p.attributes.position.count;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  function buildPropGeometries() {
    const T = THREE;
    const G = {};
    G.pine = merge([
      part(new T.CylinderGeometry(0.16, 0.26, 1.6, 6), 0x5a3a22, 0, 0.8, 0),
      part(new T.ConeGeometry(1.45, 2.6, 7), 0xffffff, 0, 2.3, 0),
      part(new T.ConeGeometry(1.08, 2.1, 7), 0xf2f2f2, 0, 3.4, 0, 0, 0.4),
      part(new T.ConeGeometry(0.68, 1.6, 7), 0xe8e8e8, 0, 4.35, 0, 0, 0.9)
    ]);
    G.snowpine = merge([
      part(new T.CylinderGeometry(0.16, 0.26, 1.6, 6), 0x4a3426, 0, 0.8, 0),
      part(new T.ConeGeometry(1.45, 2.6, 7), 0x2f5a46, 0, 2.3, 0),
      part(new T.ConeGeometry(1.08, 2.1, 7), 0x3a6a54, 0, 3.4, 0, 0, 0.4),
      part(new T.ConeGeometry(0.7, 1.7, 7), 0xf4f8ff, 0, 4.35, 0, 0, 0.9),
      part(new T.ConeGeometry(1.5, 0.5, 7), 0xeef4ff, 0, 1.25, 0)
    ]);
    G.oak = merge([
      part(new T.CylinderGeometry(0.22, 0.34, 2.0, 6), 0x5c3c24, 0, 1.0, 0),
      part(new T.IcosahedronGeometry(1.55, 0), 0xffffff, 0, 2.9, 0),
      part(new T.IcosahedronGeometry(1.1, 0), 0xf0f0f0, 0.95, 2.4, 0.3),
      part(new T.IcosahedronGeometry(1.05, 0), 0xe6e6e6, -0.8, 2.6, -0.45),
      part(new T.IcosahedronGeometry(0.9, 0), 0xf5f5f5, 0.1, 3.75, 0.2)
    ]);
    G.deadtree = merge([
      part(new T.CylinderGeometry(0.12, 0.28, 3.2, 5), 0xffffff, 0, 1.6, 0),
      part(new T.CylinderGeometry(0.05, 0.11, 1.5, 4), 0xe0e0e0, 0.5, 2.5, 0, 0, 0, -0.9),
      part(new T.CylinderGeometry(0.05, 0.1, 1.3, 4), 0xe0e0e0, -0.45, 2.1, 0.2, 0.3, 0, 0.95),
      part(new T.CylinderGeometry(0.04, 0.08, 1.0, 4), 0xd0d0d0, 0.1, 3.3, -0.35, -0.7, 0, 0.2)
    ]);
    G.rock = merge([part(new T.DodecahedronGeometry(0.85, 0), 0xffffff, 0, 0.35, 0, 0, 0, 0, 1, 0.62, 1)]);
    G.boulder = merge([
      part(new T.DodecahedronGeometry(1.5, 1), 0xffffff, 0, 0.75, 0, 0, 0, 0, 1, 0.75, 1),
      part(new T.DodecahedronGeometry(0.8, 0), 0xe8e8e8, 1.1, 0.4, 0.5)
    ]);
    G.ridge = merge([
      part(new T.ConeGeometry(1, 1.9, 6), 0xffffff, 0, 0.75, 0),
      part(new T.DodecahedronGeometry(0.7, 0), 0xdddddd, 0.55, 0.3, 0.2, 0, 0, 0, 1, 0.8, 1),
      part(new T.ConeGeometry(0.55, 1.2, 5), 0xf4f4f4, -0.5, 0.55, -0.3)
    ]);
    G.flower = merge([
      part(new T.ConeGeometry(0.06, 0.5, 3), 0x3b8a3a, 0, 0.25, 0),
      part(new T.OctahedronGeometry(0.16, 0), 0xffffff, 0, 0.55, 0),
      part(new T.ConeGeometry(0.05, 0.4, 3), 0x3b8a3a, 0.3, 0.2, 0.15),
      part(new T.OctahedronGeometry(0.13, 0), 0xffffff, 0.3, 0.42, 0.15),
      part(new T.ConeGeometry(0.05, 0.45, 3), 0x3b8a3a, -0.25, 0.22, -0.2),
      part(new T.OctahedronGeometry(0.14, 0), 0xffffff, -0.25, 0.48, -0.2)
    ]);
    G.mushroom = merge([
      part(new T.CylinderGeometry(0.22, 0.3, 1.2, 7), 0xf2ead8, 0, 0.6, 0),
      part(new T.SphereGeometry(0.95, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, 0, 1.15, 0, 0, 0, 0, 1, 0.7, 1),
      part(new T.CylinderGeometry(0.9, 0.9, 0.12, 9), 0xf2ead8, 0, 1.12, 0)
    ]);
    G.cactus = merge([
      part(new T.CylinderGeometry(0.32, 0.38, 3.0, 7), 0xffffff, 0, 1.5, 0),
      part(new T.CylinderGeometry(0.2, 0.22, 1.1, 6), 0xf0f0f0, 0.55, 1.6, 0, 0, 0, 0),
      part(new T.CylinderGeometry(0.2, 0.2, 0.6, 6), 0xf0f0f0, 0.36, 1.15, 0, 0, 0, Math.PI / 2),
      part(new T.CylinderGeometry(0.18, 0.2, 0.9, 6), 0xf0f0f0, -0.5, 2.1, 0),
      part(new T.CylinderGeometry(0.18, 0.18, 0.5, 6), 0xf0f0f0, -0.33, 1.72, 0, 0, 0, Math.PI / 2)
    ]);
    G.grave = merge([
      part(new T.BoxGeometry(0.75, 1.05, 0.2), 0xffffff, 0, 0.52, 0),
      part(new T.CylinderGeometry(0.375, 0.375, 0.2, 10, 1, false, 0, Math.PI), 0xffffff, 0, 1.05, 0, Math.PI / 2, 0, Math.PI / 2),
      part(new T.BoxGeometry(1.1, 0.12, 1.6), 0x6a5a48, 0, 0.06, 0.7)
    ]);
    G.pillar = merge([
      part(new T.BoxGeometry(1.3, 0.4, 1.3), 0xdedede, 0, 0.2, 0),
      part(new T.CylinderGeometry(0.42, 0.48, 3.4, 8), 0xffffff, 0, 2.1, 0),
      part(new T.BoxGeometry(1.1, 0.3, 1.1), 0xe6e6e6, 0, 3.9, 0, 0.05, 0.4, 0.08)
    ]);
    G.crystal = merge([
      part(new T.OctahedronGeometry(0.6, 0), 0xffffff, 0, 1.3, 0, 0, 0, 0, 0.7, 2.2, 0.7),
      part(new T.OctahedronGeometry(0.4, 0), 0xffffff, 0.5, 0.75, 0.2, 0, 0, 0.4, 0.6, 1.6, 0.6),
      part(new T.OctahedronGeometry(0.32, 0), 0xffffff, -0.4, 0.6, -0.25, 0, 0, -0.5, 0.6, 1.5, 0.6)
    ]);
    G.icespike = merge([
      part(new T.ConeGeometry(0.6, 3.0, 5), 0xffffff, 0, 1.5, 0),
      part(new T.ConeGeometry(0.4, 1.8, 5), 0xf0f8ff, 0.55, 0.9, 0.2, 0, 0, -0.25),
      part(new T.ConeGeometry(0.35, 1.5, 5), 0xf0f8ff, -0.45, 0.75, -0.2, 0, 0, 0.3)
    ]);
    G.lavarock = merge([
      part(new T.DodecahedronGeometry(0.95, 0), 0xffffff, 0, 0.45, 0, 0, 0, 0, 1, 0.7, 1),
      part(new T.DodecahedronGeometry(0.5, 0), 0xffffff, 0.8, 0.25, 0.3)
    ]);
    G.bones = merge([
      part(new T.TorusGeometry(1.0, 0.08, 4, 8, Math.PI), 0xf4ead6, 0, 0.0, 0, 0, 0, 0),
      part(new T.TorusGeometry(0.9, 0.08, 4, 8, Math.PI), 0xf4ead6, 0, 0.0, 0.5, 0, 0, 0),
      part(new T.TorusGeometry(0.75, 0.08, 4, 8, Math.PI), 0xf4ead6, 0, 0.0, 1.0, 0, 0, 0),
      part(new T.CylinderGeometry(0.1, 0.1, 2.4, 5), 0xece0c8, 0, 0.1, 0.5, Math.PI / 2, 0, 0)
    ]);
    G.mesa = merge([
      part(new T.CylinderGeometry(6.5, 8, 7, 9), 0xffffff, 0, 3.5, 0),
      part(new T.CylinderGeometry(7.2, 7.6, 0.6, 9), 0xe6d0b0, 0, 7.1, 0)
    ]);
    G.pylon = merge([
      part(new T.BoxGeometry(1.2, 4.5, 1.2), 0x2a3150, 0, 2.25, 0),
      part(new T.OctahedronGeometry(0.55, 0), 0xffffff, 0, 5.2, 0, 0, 0, 0, 1, 1.8, 1)
    ]);
    return G;
  }
  const EMISSIVE_PROPS = { crystal: 0x2a6fff, lavarock: 0xff4a10, pylon: 0x38e8ff };
  const SHADOW_PROPS = new Set(['pine', 'snowpine', 'oak', 'deadtree', 'boulder', 'pillar', 'cactus', 'mushroom', 'mesa']);
  // Per-zone instance colours
  const PROP_TINT = {
    default: { pine: 0x3f7a3a, snowpine: 0xffffff, oak: 0x5f9a3c, deadtree: 0x5a4a3c, rock: 0x7a7e86, boulder: 0x6f747c, ridge: 0x5d5a58, flower: 0xffd06b, mushroom: 0xd8433a, cactus: 0x4f8a3e, grave: 0x8a8f96, pillar: 0xb8b4aa, crystal: 0x6fb8ff, icespike: 0xbfe6ff, lavarock: 0x2a1c1a, bones: 0xffffff, mesa: 0xc98a54, pylon: 0x5ff0ff },
    meadows: { oak: 0x6aa83e, ridge: 0x6e6a60 },
    whisperwood: { pine: 0x2c5e34, oak: 0x3e7a32, mushroom: 0x8a4fd8, ridge: 0x4a4f44 },
    catacombs: { boulder: 0x565d60, deadtree: 0x3e3a36, rock: 0x5a6466, ridge: 0x3a4044, crystal: 0x2ee68a, pillar: 0x8a948e },
    badlands: { rock: 0xb07a4a, boulder: 0xa86c3e, ridge: 0x9a5e36, deadtree: 0x7a5a3c },
    frostpeak: { rock: 0xc8d6e6, boulder: 0xb8c8dc, ridge: 0xdde8f4 },
    breach: { rock: 0x4a4e6a, boulder: 0x3c4060, ridge: 0x2e2c48, crystal: 0x38e8ff },
    infernal: { deadtree: 0x2a1a16, boulder: 0x46332d, rock: 0x3a2a26, ridge: 0x2a1614, crystal: 0xff6a2a, bones: 0xd8c8b0 },
    citadel: { boulder: 0x6f6280, pillar: 0xc8b8e8, crystal: 0xc84bff, rock: 0x6a5a7a, ridge: 0x3a2c48 }
  };
  const FLOWER_COLORS = [0xffd06b, 0xff7aa8, 0xb48cff, 0xffffff, 0x7ad0ff];

  // ---------------------------------------------------------------------------
  // MIXIN
  // ---------------------------------------------------------------------------
  const proto = ChronoRiftCoOpGame.prototype;
  // ---------------------------------------------------------------------------
  // Strides. `pace` is the ground speed (m/s) at which each clip's planted foot stays put when it
  // plays at rate 1, measured on each hero's own legs. `down` is when the toe is on the ground, as a
  // part of the cycle: left from-to, right from-to. `skim`: the sprint clip drags its toe over the grass
  // just before it lands, so the foot is carried this much higher there (m).
  // ---------------------------------------------------------------------------
  const GAIT = {
    Walk_Loop: { pace: { arcanist: 1.03, vanguard: 1.0, berserker: 1.1, ranger: 1.06 }, max: 2.2, down: [.04, .42, .54, .92] },
    Jog_Fwd_Loop: { pace: { arcanist: 5.8, vanguard: 5.7, berserker: 6.2, ranger: 6.0 }, max: 2, down: [.014, .175, .52, .684] },
    Sprint_Loop: { pace: { arcanist: 8.9, vanguard: 8.6, berserker: 9.5, ranger: 9.1 }, max: 2, down: [.038, .181, .598, .742], skim: .055 }
  };
  const PIN_MAX = .3, PIN_SLOPE = .2;
  const gaitRate = (G, cls, speed) => Math.max(.8, Math.min(G.max, speed/(G.pace[cls] || G.pace.vanguard)));

  const _lh = new THREE.Vector3(), _lk = new THREE.Vector3(), _la = new THREE.Vector3(), _lt = new THREE.Vector3();
  const _u1 = new THREE.Vector3(), _u2 = new THREE.Vector3(), _lx = new THREE.Vector3();
  const _dq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _fq = new THREE.Quaternion();
  const _lm = new THREE.Vector3(), _ls = new THREE.Vector3();
  function makeFoot(B, s) {
    const thigh = B['thigh_' + s], calf = B['calf_' + s], foot = B['foot_' + s], toe = B['ball_' + s];
    const chain = thigh && calf && foot && toe && calf.parent === thigh && foot.parent === calf;
    return { bone: foot, prev: null, desc: false, minY: Infinity, cool: 0, on: false, ok: false, x: 0, z: 0, cx: 0, cz: 0,
      leg: chain ? { thigh, calf, foot, toe, bent: false, q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), q2: new THREE.Quaternion() } : null };
  }
  function unpinFeet(F) {
    if (!F.bent) return;
    F.bent = false;
    for (let i = 0; i < F.list.length; i++) {
      const L = F.list[i].leg;
      if (!L || !L.bent) continue;
      L.bent = false; L.thigh.quaternion.copy(L.q0); L.calf.quaternion.copy(L.q1); L.foot.quaternion.copy(L.q2);
    }
  }
  // turn a bone by a world-space rotation (dq), given its parent's world rotation (pq)
  const turnBone = (b, pq, dq) => { _hq.copy(pq).invert(); b.quaternion.premultiply(pq).premultiply(dq).premultiply(_hq); };
  // Two-bone leg: move the ankle by (dx, dy, dz) in the world, keep the knee's own bend plane and the foot's own angle.
  function bendLeg(L, dx, dy, dz) {
    L.q0.copy(L.thigh.quaternion); L.q1.copy(L.calf.quaternion); L.q2.copy(L.foot.quaternion); L.bent = true;
    _lh.setFromMatrixPosition(L.thigh.matrixWorld); _lk.setFromMatrixPosition(L.calf.matrixWorld); _la.setFromMatrixPosition(L.foot.matrixWorld);
    L.foot.matrixWorld.decompose(_lm, _fq, _ls);
    const a = _lh.distanceTo(_lk), b = _lk.distanceTo(_la);
    _lt.copy(_la); _lt.x += dx; _lt.y += dy; _lt.z += dz;
    const reach = Math.max(Math.abs(a-b)+.02, Math.min((a+b)*.998, _lt.distanceTo(_lh)));
    // 1) knee: open or close it to the new distance
    _u1.subVectors(_lh, _lk).normalize(); _u2.subVectors(_la, _lk).normalize();
    _lx.crossVectors(_u1, _u2);
    if (_lx.lengthSq() < 1e-6) return;                                  // dead straight: no bend plane, leave it
    _lx.normalize();
    const now = Math.acos(Math.max(-1, Math.min(1, _u1.dot(_u2))));
    const to = Math.acos(Math.max(-1, Math.min(1, (a*a+b*b-reach*reach)/(2*a*b))));
    L.thigh.matrixWorld.decompose(_lm, _pq, _ls);
    turnBone(L.calf, _pq, _dq.setFromAxisAngle(_lx, to-now));
    // 2) hip: aim the new ankle at the spot
    _u2.subVectors(_la, _lk).applyQuaternion(_dq).add(_lk).sub(_lh).normalize();
    _u1.subVectors(_lt, _lh).normalize();
    _dq.setFromUnitVectors(_u2, _u1);
    L.thigh.parent.matrixWorld.decompose(_lm, _pq, _ls);
    turnBone(L.thigh, _pq, _dq);
    // 3) foot: keep the angle the clip gave it
    L.thigh.updateMatrix(); L.thigh.matrixWorld.multiplyMatrices(L.thigh.parent.matrixWorld, L.thigh.matrix);
    L.calf.updateMatrix(); L.calf.matrixWorld.multiplyMatrices(L.thigh.matrixWorld, L.calf.matrix);
    L.calf.matrixWorld.decompose(_lm, _pq, _ls);
    L.foot.quaternion.copy(_pq.invert()).multiply(_fq);
  }
  const _up = new THREE.Vector3(0, 1, 0);         // bones point along their own +y
  function lookBack(L) {
    if (!L.turned) return;
    L.turned = false; L.neck.quaternion.copy(L.q0); L.head.quaternion.copy(L.q1);
  }
  let _gaitGame = null, _gaitDt = 0;
  function strideOf(e) {
    if (!e || !e.pos) return;
    const x = e.pos.x, z = e.pos.z, dt = _gaitDt;
    const v = e._gaitX === undefined ? 0 : Math.hypot(x-e._gaitX, z-e._gaitZ)/dt;
    e._gaitX = x; e._gaitZ = z;
    if (v < 40) e._gaitV = (e._gaitV || 0)+(v-(e._gaitV || 0))*(1-Math.exp(-12*dt));
    const G = GAIT[e.animState], a = e.activeAction;
    if (!G || !a || !e.classId || e._mount || e._swim) return;
    const q = _gaitGame.player.pos, dx = x-q.x, dz = z-q.z;
    if (dx*dx+dz*dz > 2500) return;
    a.timeScale += (gaitRate(G, e.classId, e._gaitV)-a.timeScale)*(1-Math.exp(-14*dt));
  }

  const orig = {
    updateEntityPose: ChronoRiftCoOpGame.prototype.updateEntityPose,
    spawnAICompanions: proto.spawnAICompanions,
    openNPCModal: proto.openNPCModal,
    resolveObstacleCollisions: proto.resolveObstacleCollisions,
    upgradeEntityToGLB: proto.upgradeEntityToGLB,
    playCutscene: proto.playCutscene,
    skipCutscene: proto.skipCutscene
  };

  Object.assign(proto, {
    // =========================================================================
    // BOOT
    // =========================================================================
    initMMOWorld() {
      this.worldGen = this._bootWorld || new WorldGen();
      this._bootWorld = null;
      this.mmoZone = null;
      this.campState = new Map();     // campId -> { slots: [{gen, alive, diedAt}] }
      this.bossFx = [];
      this._addSerial = 0;
      this._lastCampTick = 0;
      this._lastCombatTime = 0;
      this._qaWp = (typeof URLSearchParams !== 'undefined' && typeof location !== 'undefined') ? (new URLSearchParams(location.search).get('wp') || '') : '';
      this._qaWpDone = false;
      this.scene.fog.density = 0.0062;
      this.camera.far = 420;
      this.camera.updateProjectionMatrix();
      this.buildWorldGround();
      this.buildPropInstancing();
      this.relocateLegacyBossDecor();
      this.buildOutpostsAndArenas();
      this.anchorStoryCutscenes();
      this.injectMMOHud();
    },

    // ---- terrain ground: control textures from the world layout -------------
    buildWorldGround() {
      const wg = this.worldGen;
      // the bake comes from the worker the page started early (ground_worker.js), when it matches
      // this world; otherwise it runs here (~1.7 s on desktop)
      const pre = window.CR_GROUND_BAKE;
      const N = window.ChronoWorld.groundRes(), half = W.half;
      const baked = (pre && pre.N === N && pre.seed === W.seed && pre.half === half) ? pre : window.ChronoWorld.mergeGround([window.ChronoWorld.bakeGround(wg)]);
      window.CR_GROUND_BAKE = null;
      if (window.crMark) crMark(baked === pre ? 'ground_from_worker' : 'ground_inline');
      const { ctrlA, ctrlB, map, heights } = baked;
      const mk = (data) => {
        const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.needsUpdate = true;
        return t;
      };
      this.worldCtrlA = mk(ctrlA);
      this.worldCtrlB = mk(ctrlB);
      // map canvas (north up). z = +half is the bottom row.
      const mc = document.createElement('canvas');
      mc.width = N; mc.height = N;
      const mctx = mc.getContext('2d');
      const img = mctx.createImageData(N, N);
      // flip vertically so −z (north) sits at the top
      for (let j = 0; j < N; j++) {
        const src = (N - 1 - j) * N * 4;
        img.data.set(map.subarray(src, src + N * 4), j * N * 4);
      }
      mctx.putImageData(img, 0, 0);
      this.worldMapCanvas = mc;
      this.worldMapRes = N;
      this.terrainHeights = heights;
      this.terrainN = N;

      // Arenas glow rings on the ground
      const arenas = [];
      const hamlets = [];
      wg.zones.forEach((z) => {
        arenas.push(new THREE.Vector4(z.bossPos[0], z.bossPos[1], 22, 0));
        if (z.worldBossPos && !(window.CR_THORN && CR_THORN.owns(z))) arenas.push(new THREE.Vector4(z.worldBossPos[0], z.worldBossPos[1], 30, 1));
        const hStyle = (z.id === 'breach' || z.id === 'citadel') ? 1.0 : ((z.id === 'catacombs' || z.id === 'infernal') ? 0.5 : 0.0);
        hamlets.push(new THREE.Vector4(z.center[0], z.center[1], 23.5, hStyle));
      });
      while (arenas.length < 12) arenas.push(new THREE.Vector4(99999, 99999, 1, 0));
      while (hamlets.length < 8) hamlets.push(new THREE.Vector4(99999, 99999, 1, 0));

      const U = this.groundUniforms;
      U.uCtrlA = { value: this.worldCtrlA };
      U.uCtrlB = { value: this.worldCtrlB };
      U.uWorldHalf = { value: half };
      U.uArenas = { value: arenas.slice(0, 12) };
      U.uHamlets = { value: hamlets.slice(0, 8) };

      this.groundMesh.geometry.dispose();
      const gg = new THREE.PlaneGeometry(2 * half + 400, 2 * half + 400, 1, 1);
      gg.rotateX(-Math.PI / 2);
      this.groundMesh.geometry = gg;

      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.06 });
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, U);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorldPos;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvGroundWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform float uTime; uniform vec3 uPlayerPos; uniform float uWorldHalf;
            uniform sampler2D uTexPlaza; uniform sampler2D uTexCobble; uniform sampler2D uTexGrass;
            uniform sampler2D uTexCatacomb; uniform sampler2D uTexScifi; uniform sampler2D uCtrlA; uniform sampler2D uCtrlB;
            uniform vec4 uArenas[12];
            uniform vec4 uHamlets[8];
            varying vec3 vGroundWorldPos;
            float gN(vec2 p) { return sin(p.x * 0.37 + sin(p.y * 0.29)) * 0.5 + cos(p.y * 0.41 - sin(p.x * 0.23)) * 0.5; }
            float gHashW(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec2 gUv = vGroundWorldPos.xz;
            vec2 cUv = gUv / (2.0 * uWorldHalf) + 0.5;
            vec4 ca = texture2D(uCtrlA, cUv);
            vec4 cb = texture2D(uCtrlB, cUv);
            float macroN = gN(gUv * 0.21) * 0.5 + 0.5;
            float microN = gN(gUv * 1.85) * 0.5 + 0.5;
            vec3 sGrass = texture2D(uTexGrass, gUv * 0.32).rgb;
            vec3 sStone = texture2D(uTexCatacomb, gUv * 0.3).rgb;
            vec3 sScifi = texture2D(uTexScifi, gUv * 0.34).rgb;
            vec3 sSand = texture2D(uTexPlaza, gUv * 0.19).rgb * vec3(1.05, 0.95, 0.8);
            vec3 sCobble = texture2D(uTexCobble, gUv * 0.38).rgb * vec3(0.92, 0.88, 0.82);
            float wsum = cb.r + cb.g + cb.b + cb.a + 0.0001;
            vec3 biome = (sGrass * cb.r + sStone * cb.g + sScifi * cb.b + sSand * cb.a) / wsum;
            biome *= ca.rgb * 1.6 * (0.9 + macroN * 0.14) * (0.93 + microN * 0.12);
            float roadM = smoothstep(0.3, 0.75, ca.a + (microN - 0.5) * 0.25);
            vec3 col = mix(biome, sCobble, roadM);
            // Ashenvale Bastion enclosed courtyard & gate avenues (aligned to fortress walls x=±23.5, z=-9.5..30.5)
            float dPlaza = length(gUv - vec2(0.0, 10.5));
            float dPlazaCenter = length(gUv - vec2(0.0, 8.0));
            float fortRect = (1.0 - smoothstep(22.4, 23.8, abs(gUv.x))) * smoothstep(-9.9, -8.5, gUv.y) * (1.0 - smoothstep(29.5, 30.9, gUv.y));
            float southBlvd = (1.0 - smoothstep(3.6, 5.4, abs(gUv.x))) * smoothstep(28.0, 30.5, gUv.y) * (1.0 - smoothstep(35.0, 46.0, gUv.y));
            float northApron = (1.0 - smoothstep(3.0, 4.6, abs(gUv.x))) * smoothstep(-17.0, -11.5, gUv.y) * (1.0 - smoothstep(-9.8, -8.0, gUv.y));
            float townRoad = clamp(max(fortRect, max(southBlvd, northApron)), 0.0, 1.0);
            vec3 texP = pow(max(vec3(1e-4), texture2D(uTexPlaza, gUv * 0.36).rgb), vec3(1.03)) * vec3(0.98, 0.93, 0.86);
            vec3 plazaCol = mix(sCobble, texP, smoothstep(21.0, 11.0, dPlaza));
            float outerCurb = smoothstep(0.55, 0.08, abs(dPlazaCenter - 12.6)) + smoothstep(0.5, 0.08, abs(dPlaza - 20.2)) * 0.75;
            float innerCurb = smoothstep(0.36, 0.05, abs(dPlazaCenter - 7.4));
            plazaCol = mix(plazaCol, vec3(0.76, 0.72, 0.64), clamp(outerCurb * 0.65 + innerCurb * 0.55, 0.0, 0.75));
            float townW = smoothstep(70.0, 48.0, length(gUv));
            col = mix(col, mix(col, plazaCol * 0.84, smoothstep(0.26, 0.76, townRoad)), townW);
            for (int hi = 0; hi < 8; hi++) {
              vec4 hm = uHamlets[hi];
              float dH = length(gUv - hm.xy);
              float rH = hm.z;
              float hMask = smoothstep(rH + 2.4, rH - 1.2, dH);
              if (hMask > 0.001) {
                vec3 hCol;
                if (hm.w > 0.75) {
                  vec2 aUv = gUv * 0.48;
                  vec2 af = fract(aUv);
                  float seam = smoothstep(0.0, 0.06, min(min(af.x, 1.0 - af.x), min(af.y, 1.0 - af.y)));
                  vec3 slateA = mix(vec3(0.24, 0.28, 0.40), vec3(0.32, 0.38, 0.54), gHashW(floor(aUv)));
                  hCol = slateA * mix(0.68, 1.0, seam);
                  float hCurb = smoothstep(0.55, 0.08, abs(dH - (rH - 1.6))) + smoothstep(0.35, 0.05, abs(dH - 8.5)) * 0.65;
                  hCol = mix(hCol, vec3(0.38, 0.68, 0.85), clamp(hCurb * 0.65, 0.0, 0.75));
                } else {
                  vec3 baseStone = hm.w > 0.25 ? (plazaCol * 0.84 * vec3(0.58, 0.56, 0.62)) : (plazaCol * 0.84);
                  float hCurb = smoothstep(0.55, 0.08, abs(dH - (rH - 1.6))) + smoothstep(0.35, 0.05, abs(dH - 8.5)) * 0.6;
                  vec3 curbTint = hm.w > 0.25 ? vec3(0.46, 0.44, 0.50) : vec3(0.76, 0.72, 0.64);
                  hCol = mix(baseStone, curbTint, clamp(hCurb * 0.65, 0.0, 0.75));
                }
                col = mix(col, hCol, hMask);
              }
            }
            float scifiW = cb.b / wsum;
            float lava = smoothstep(0.08, 0.16, ca.r - ca.g) * smoothstep(0.32, 0.22, ca.g);
            diffuseColor.rgb *= col;`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = clamp(mix(0.9, 0.42, scifiW) - roadM * 0.06, 0.25, 0.95);`)
          .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
            metalnessFactor = clamp(0.04 + scifiW * 0.5, 0.0, 0.6);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float dSanct = length(gUv - vec2(0.0, 8.0));
            totalEmissiveRadiance += vec3(0.92, 0.68, 0.22) * (smoothstep(0.2, 0.0, abs(dSanct - 7.4)) + smoothstep(0.13, 0.0, abs(dSanct - 4.2))) * 0.48;
            for (int k = 0; k < 12; k++) {
              vec4 ar = uArenas[k];
              float dA = length(gUv - ar.xy);
              float ringA = smoothstep(0.35, 0.0, abs(dA - ar.z)) + smoothstep(0.25, 0.0, abs(dA - ar.z * 0.55)) * 0.7;
              vec3 aCol = mix(vec3(1.0, 0.3, 0.22), vec3(0.85, 0.3, 1.0), ar.w);
              totalEmissiveRadiance += aCol * ringA * (0.55 + 0.25 * sin(uTime * 2.0 + float(k)));
            }
            float cracks = smoothstep(0.62, 0.95, gN(gUv * 0.9 + vec2(uTime * 0.05, 0.0)) * 0.5 + 0.5);
            totalEmissiveRadiance += vec3(1.0, 0.32, 0.06) * lava * cracks * (0.7 + 0.3 * sin(uTime * 1.7 + gUv.x * 0.1));
            float dPlr = length(gUv - uPlayerPos.xz);
            float torchGlow = max(0.0, 1.0 - dPlr * 0.075);
            totalEmissiveRadiance += vec3(0.05, 0.034, 0.014) * (torchGlow * torchGlow);`);
      };
      this.groundMesh.material.dispose();
      this.groundMesh.material = mat;
      this.groundMat = mat;
    },

    // ---- instanced, streamed props ------------------------------------------
    propTintTables() { return { byZone: PROP_TINT, def: PROP_TINT.default, flowers: FLOWER_COLORS }; },

    buildPropInstancing() {
      const geos = buildPropGeometries();
      this.propInst = {};
      Object.keys(geos).forEach((t) => {
        const emis = EMISSIVE_PROPS[t];
        const mat = new THREE.MeshStandardMaterial({
          vertexColors: true, roughness: 0.86, metalness: t === 'pylon' ? 0.5 : 0.05, flatShading: true,
          emissive: emis || 0x000000, emissiveIntensity: emis ? (t === 'lavarock' ? 0.55 : 0.75) : 0
        });
        const cap = t === 'ridge' ? 2200 : (t === 'flower' ? 2600 : 2400);
        const inst = new THREE.InstancedMesh(geos[t], mat, cap);
        inst.setColorAt(0, new THREE.Color(1, 1, 1)); // allocates the colour buffer for the full capacity
        inst.count = 0;
        inst.frustumCulled = false;
        inst.castShadow = SHADOW_PROPS.has(t);
        inst.receiveShadow = false;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(inst);
        this.propInst[t] = inst;
      });
      this._propChunkKey = '';
      this._propDummy = new THREE.Object3D();
      this._propColor = new THREE.Color();
    },

    updatePropStreaming(force = false) {
      const cs = W.chunk;
      const pcx = Math.floor(this.player.pos.x / cs);
      const pcz = Math.floor(this.player.pos.z / cs);
      const key = pcx + ',' + pcz;
      if (!force && key === this._propChunkKey) return;
      this._propChunkKey = key;
      const counts = {};
      Object.keys(this.propInst).forEach(t => { counts[t] = 0; });
      const d = this._propDummy;
      const col = this._propColor;
      const R = 3, RR = 6;
      for (let dx = -RR; dx <= RR; dx++) {
        for (let dz = -RR; dz <= RR; dz++) {
          const far = Math.abs(dx) > R || Math.abs(dz) > R;
          const ch = this.worldGen.chunk(pcx + dx, pcz + dz);
          for (let k = 0; k < ch.props.length; k++) {
            const p = ch.props[k];
            if (far && p.t !== 'ridge' && p.t !== 'mesa') continue;
            // procedural tree variants (mmo_foliage.js) replace the old oak prop
            const pk = this.propKeyFor ? this.propKeyFor(p) : ((p.t === 'oak' && this.treeVariants) ? this.treeVariants[Math.min(this.treeVariants.length - 1, Math.floor(p.c * this.treeVariants.length))] : p.t);
            const inst = this.propInst[pk];
            if (!inst) continue;
            const n = counts[pk];
            if (n >= inst.instanceMatrix.count) continue;
            d.position.set(p.x, 0, p.z);
            d.rotation.set(0, p.r, 0);
            if (p.t === 'ridge') d.scale.set(p.s, p.s * (1.2 + p.c * 0.9), p.s);
            else d.scale.setScalar(p.s);
            d.updateMatrix();
            inst.setMatrixAt(n, d.matrix);
            const zid = this.worldGen.zones[p.zone].id;
            const tint = (PROP_TINT[zid] && PROP_TINT[zid][p.t]) || PROP_TINT.default[p.t] || 0xffffff;
            if (p.t === 'flower') col.setHex(FLOWER_COLORS[Math.floor(p.c * FLOWER_COLORS.length)]);
            else col.setHex(tint).multiplyScalar(0.86 + p.c * 0.28);
            inst.setColorAt(n, col);
            counts[pk] = n + 1;
          }
        }
      }
      Object.keys(this.propInst).forEach((t) => {
        const inst = this.propInst[t];
        inst.count = counts[t];
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
    },

    // Old hand-built boss pylons sat 50 m north of town; move them to Malakor's arena.
    relocateLegacyBossDecor() {
      const z = this.worldGen.zoneById.citadel;
      const ox = z.bossPos[0] - 0, oz = z.bossPos[1] - (-50);
      (this.bossCrystalPylons || []).forEach((py) => {
        const g = py.crystal.parent;
        if (g) { g.position.x += ox; g.position.z += oz; g.visible = !window.CR_MALAKOR; }   // his clock floor (mmo_malakor.js) has no place for them
      });
      this.worldObstacles = (this.worldObstacles || []).filter(o => !(o.z < -36 && o.z > -62 && Math.abs(o.x) < 20));
      (this.flameGlowSprites || []).forEach((fg) => {
        const obj = fg && (fg.sprite || fg.mesh);
        if (obj && obj.position.z < -36 && obj.position.z > -62) {
          obj.position.x += ox; obj.position.z += oz; if (window.CR_MALAKOR) obj.position.y = -80;
        }
      });
    },

    mmoLoadProp(file, cb) {
      this._mmoProps = this._mmoProps || {};
      const c = this._mmoProps[file];
      if (c && c.scene) { cb(c.scene); return; }
      if (c) { c.waiters.push(cb); return; }
      this._mmoProps[file] = { scene: null, waiters: [cb] };
      this.loader.load(ASSET + 'models/props/' + file + '?v=2', (gltf) => {
        gltf.scene.traverse((n) => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = false; } });
        const entry = this._mmoProps[file];
        entry.scene = gltf.scene;
        entry.waiters.forEach(w => w(gltf.scene));
        entry.waiters = [];
      }, undefined, () => {});
    },

    placeMMOProp(file, x, z, scale, yaw, obstacleR, yOffset = 0) {
      this.mmoLoadProp(file, (tpl) => {
        const o = tpl.clone();
        o.position.set(x, yOffset, z);
        o.scale.setScalar(scale);
        o.rotation.y = yaw;
        o.userData.propFile = file;
        if (obstacleR && obstacleR >= 1.8 && this.contactShadowGeo && this.contactShadowMat) {
          const ao = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
          const aoSize = (obstacleR * 2.4) / scale;
          ao.scale.set(aoSize, 1, aoSize);
          ao.position.y = (0.02 - yOffset) / scale;
          o.add(ao);
        }
        const px = this.player ? this.player.pos.x : 0;
        const pz = this.player ? this.player.pos.z : 0;
        const dx = x - px, dz = z - pz;
        o.visible = (dx * dx + dz * dz) <= 12100;
        this.scene.add(o);
        this.worldProps.push(o);
      });
      if (obstacleR) this.worldObstacles.push({ x, z, r: obstacleR });
    },

    buildZoneHamlet(z, glowTex, blueTex) {
      // Phase 1 + Phase 2: All 8 biome outposts use batched stylized architecture with lazy 180m mobile streaming
      if (this.registerLazyOutpost && this.registerLazyOutpost(z, glowTex, blueTex)) return;
      const wg = this.worldGen;
      const [cx, cz] = z.center;
      const wpX = cx + 8, wpZ = cz + 6;
      const hasQG = z.id !== 'meadows';
      const qgX = cx - 3, qgZ = cz + 2;
      const placed = [];

      const fits = (x, zPos, obsR, minRoad, minBuildingGap = 1.9) => {
        if (wg.roadDist(x, zPos) < minRoad) return false;
        if (Math.hypot(x - wpX, zPos - wpZ) < obsR + 4.8) return false;
        if (hasQG && Math.hypot(x - qgX, zPos - qgZ) < obsR + 3.6) return false;
        if (wg.terrainHeight(x, zPos) < -1.2) return false;
        for (let i = 0; i < placed.length; i++) {
          if (Math.hypot(x - placed[i].x, zPos - placed[i].z) < placed[i].r + obsR + minBuildingGap) return false;
        }
        return true;
      };

      const pickSlot = (rMin, rMax, obsR, minRoad = 9.0, preferAng = null, targetDelta = 0) => {
        const radii = rMin === rMax ? [rMin] : [rMin, (rMin + rMax) * 0.5, rMax];
        for (let pass = 0; pass < 2; pass++) {
          const roadReq = pass === 0 ? minRoad : Math.max(7.2, minRoad - 1.6);
          const gapReq = pass === 0 ? 1.9 : 1.1;
          let best = null, bestScore = -1e9;
          for (let ri = 0; ri < radii.length; ri++) {
            const rad = radii[ri];
            for (let deg = 0; deg < 360; deg += 5) {
              const a = deg * (Math.PI / 180);
              const x = cx + Math.cos(a) * rad, zPos = cz + Math.sin(a) * rad;
              if (!fits(x, zPos, obsR, roadReq, gapReq)) continue;
              const rdL = wg.roadDist(cx + Math.cos(a - 0.26) * rad, cz + Math.sin(a - 0.26) * rad);
              const rdR = wg.roadDist(cx + Math.cos(a + 0.26) * rad, cz + Math.sin(a + 0.26) * rad);
              let score = Math.min(18, Math.min(rdL, rdR)) * 0.8 + Math.min(20, wg.roadDist(x, zPos)) * 0.5;
              if (preferAng !== null) {
                const da = Math.abs(Math.atan2(Math.sin(a - preferAng), Math.cos(a - preferAng)));
                score -= Math.abs(da - targetDelta) * 8.0;
              }
              if (score > bestScore) { bestScore = score; best = { x, z: zPos, a, r: obsR }; }
            }
          }
          if (best) return best;
        }
        return null;
      };

      const addStruct = (file, rMin, rMax, scale, obsR, preferAng = null, targetDelta = 0, yawExtra = 0) => {
        const slot = pickSlot(rMin, rMax, obsR, 9.0, preferAng, targetDelta);
        if (!slot) return null;
        const yaw = Math.atan2(cx - slot.x, cz - slot.z) + yawExtra;
        this.placeMMOProp(file, slot.x, slot.z, scale, yaw, obsR);
        const rec = { file, x: slot.x, z: slot.z, r: obsR, a: slot.a };
        placed.push(rec);
        return rec;
      };

      const addAnchored = (anchor, inDist, sideDeg, file, scale, obsR, yawToCenter = true) => {
        if (!anchor) return null;
        const dirC = Math.atan2(cz - anchor.z, cx - anchor.x);
        const tries = [sideDeg, -sideDeg, sideDeg * 1.6, -sideDeg * 1.6, 0];
        for (let i = 0; i < tries.length; i++) {
          const ang = dirC + (tries[i] * Math.PI / 180);
          const x = anchor.x + Math.cos(ang) * inDist, zPos = anchor.z + Math.sin(ang) * inDist;
          if (!fits(x, zPos, obsR, 7.4, 0.35)) continue;
          const yaw = yawToCenter ? Math.atan2(cx - x, cz - zPos) : (dirC + Math.PI * 0.5);
          this.placeMMOProp(file, x, zPos, scale, yaw, obsR);
          const rec = { file, x, z: zPos, r: obsR, a: Math.atan2(zPos - cz, x - cx) };
          placed.push(rec);
          return rec;
        }
        return null;
      };

      const addBanner = (x, zPos, scale, yaw) => {
        if (this.placeBannerStandard) this.placeBannerStandard(x, zPos, scale, yaw);
        else this.placeMMOProp('prop_banner.glb', x, zPos, scale, yaw, 0, 2.35);
      };
      const addBrazier = (x, zPos, scale, tex, phase) => {
        if (this.placeBrazierPost) this.placeBrazierPost(x, zPos, scale, tex, phase);
        else { this.placeMMOProp('prop_torch.glb', x, zPos, scale * 1.2, 0, 0.35); this.addFlameGlowSprite(x, 2.2 * scale, zPos, 1.5 * scale, tex, phase); }
      };

      const isSciFi = z.id === 'breach';
      const isCitadel = z.id === 'citadel';
      const isInfernal = z.id === 'infernal';
      const isCatacombs = z.id === 'catacombs';
      const primaryTex = (isSciFi || isCitadel) ? blueTex : glowTex;

      let h1 = null;
      if (isSciFi) {
        // Astral Breach Sci-Fi Compound
        h1 = addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.18, 3.6);
        addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.18, 3.6, h1 ? h1.a : 0, Math.PI * 0.52);
        addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.18, 3.6, h1 ? h1.a : 0, -Math.PI * 0.52);
        addStruct('prop_column_pipes.glb', 14.5, 17.0, 1.2, 1.1, h1 ? h1.a : 0, Math.PI * 0.26);
        addStruct('prop_column_pipes.glb', 14.5, 17.0, 1.2, 1.1, h1 ? h1.a : 0, -Math.PI * 0.26);
        addAnchored(h1, 4.4, 28, 'prop_access_point.glb', 1.25, 0.9);
        addAnchored(h1, 4.5, -28, 'prop_access_point.glb', 1.25, 0.9);
        addAnchored(h1, 4.0, 48, 'prop_crate.glb', 1.15, 0.6);
        addAnchored(h1, 4.2, -48, 'bg_fence_iron.glb', 1.2, 0.7, false);
        // Astral columns framing the Waypoint Shrine
        for (let k = 0; k < 4; k++) {
          const ca = (k * Math.PI * 0.5) + Math.PI * 0.25;
          const ax = wpX + Math.cos(ca) * 3.4, az = wpZ + Math.sin(ca) * 3.4;
          if (wg.roadDist(ax, az) >= 7.2) { this.placeMMOProp('prop_column_astra.glb', ax, az, 1.15, -ca, 0.7); placed.push({ file: 'prop_column_astra.glb', x: ax, z: az, r: 0.7, a: ca }); }
        }
      } else if (isCitadel) {
        // Chrono Citadel Temporal Bastion
        h1 = addStruct('bg_medieval_house.glb', 17.5, 20.5, 1.06, 4.5);
        addStruct('bg_medieval_tower.glb', 16.5, 19.5, 1.16, 3.1, h1 ? h1.a : 0, Math.PI * 0.32);
        addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.16, 3.5, h1 ? h1.a : 0, -Math.PI * 0.55);
        addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.16, 3.5, h1 ? h1.a : 0, Math.PI * 0.85);
        const s1 = addStruct('bg_market_stall.glb', 12.5, 15.0, 1.1, 1.9, h1 ? h1.a : 0, -Math.PI * 0.25);
        addAnchored(h1, 5.2, 24, 'prop_access_point.glb', 1.2, 0.9);
        addAnchored(s1 || h1, 2.8, 35, 'prop_crate.glb', 1.15, 0.6);
        addAnchored(s1 || h1, 2.8, -35, 'prop_barrel.glb', 1.15, 0.55);
        for (let k = 0; k < 4; k++) {
          const ca = (k * Math.PI * 0.5) + Math.PI * 0.25;
          const ax = wpX + Math.cos(ca) * 3.4, az = wpZ + Math.sin(ca) * 3.4;
          if (wg.roadDist(ax, az) >= 7.2) { this.placeMMOProp('prop_column_astra.glb', ax, az, 1.15, -ca, 0.7); placed.push({ file: 'prop_column_astra.glb', x: ax, z: az, r: 0.7, a: ca }); }
        }
      } else if (isInfernal) {
        // Infernal Rift Obsidian War Bastion
        h1 = addStruct('bg_medieval_house.glb', 17.5, 20.5, 1.06, 4.5);
        addStruct('bg_medieval_tower.glb', 16.5, 19.5, 1.15, 3.1, h1 ? h1.a : 0, Math.PI * 0.34);
        addStruct('bg_scifi_citadel_wall.glb', 16.5, 19.5, 1.10, 3.4, h1 ? h1.a : 0, -Math.PI * 0.55);
        addStruct('bg_dungeon_cage_arch.glb', 15.5, 18.5, 1.12, 2.5, h1 ? h1.a : 0, Math.PI * 0.85);
        const s1 = addStruct('bg_market_stall.glb', 12.5, 15.0, 1.10, 1.9, h1 ? h1.a : 0, -Math.PI * 0.24);
        addAnchored(h1, 5.4, 24, 'prop_anvil.glb', 1.4, 0.9);
        addAnchored(h1, 5.4, -24, 'prop_weaponstand.glb', 1.3, 0.85);
        addAnchored(s1 || h1, 3.0, 38, 'prop_cauldron.glb', 1.35, 0.9);
        addAnchored(s1 || h1, 2.9, -38, 'bg_fence_iron.glb', 1.2, 0.7, false);
        addAnchored(s1 || h1, 3.2, 62, 'prop_barrel.glb', 1.15, 0.55);
        addAnchored(s1 || h1, 3.2, -62, 'prop_crate.glb', 1.15, 0.6);
      } else {
        // Medieval Frontier / Gothic Garrison Hamlets (meadows, whisperwood, catacombs, badlands, frostpeak)
        h1 = addStruct('bg_medieval_house.glb', 17.5, 20.5, 1.12, 4.5);
        const h2 = addStruct('bg_medieval_house.glb', 17.5, 21.0, 1.04, 4.4, h1 ? h1.a : 0, Math.PI * 0.68);
        addStruct('bg_medieval_tower.glb', 16.5, 19.5, isCatacombs ? 1.15 : 1.08, 3.0, h1 ? h1.a : 0, Math.PI * 0.34);
        if (isCatacombs) addStruct('bg_dungeon_cage_arch.glb', 15.5, 18.5, 1.15, 2.5, h1 ? h1.a : 0, -Math.PI * 0.58);
        const s1 = addStruct('bg_market_stall.glb', 12.2, 15.0, 1.12, 1.9, h1 ? h1.a : 0, -Math.PI * 0.22);
        const s2 = addStruct('bg_market_stall.glb', 12.2, 15.0, 1.06, 1.85, h2 ? h2.a : (h1 ? h1.a + 1.5 : 1.5), Math.PI * 0.24);
        const anchorA = s1 || h1;
        addAnchored(h1, 5.4, 22, 'prop_wagon.glb', 1.08, 1.55, false);
        addAnchored(anchorA, 2.9, 32, 'prop_barrel.glb', 1.18, 0.55);
        addAnchored(anchorA, 3.1, -32, 'prop_crate.glb', 1.18, 0.6);
        addAnchored(h2 || h1, 5.2, -26, isCatacombs ? 'prop_weaponstand.glb' : 'prop_anvil.glb', 1.35, 0.9);
        addAnchored(s2 || h2 || h1, 2.8, 40, isCatacombs ? 'prop_cauldron.glb' : 'prop_barrel.glb', 1.18, 0.6);
        addAnchored(s2 || h2 || h1, 2.8, -40, 'prop_crate.glb', 1.15, 0.6);
        const fenceFile = isCatacombs ? 'bg_fence_iron.glb' : 'bg_fence_wood.glb';
        addAnchored(h1, 5.1, 52, fenceFile, 1.2, 0.7, false);
        addAnchored(h1, 5.1, -52, fenceFile, 1.2, 0.7, false);
      }

      // 4 Grounded Braziers + 2 Full-Height Banner Standards framing Shrine & Courtyard
      const dxW = cx - wpX, dzW = cz - wpZ, dLen = Math.hypot(dxW, dzW) || 1;
      const fx = dxW / dLen, fz = dzW / dLen, px = -fz, pz = fx;
      let brazierCount = 0;
      const tryBrazier = (bx, bz) => {
        if (brazierCount >= 4) return;
        if (!fits(bx, bz, 0.5, 5.2, 0.45)) return;
        addBrazier(bx, bz, 1.0, primaryTex, z.idx * 1.3 + brazierCount * 1.1);
        placed.push({ file: '_brazier', x: bx, z: bz, r: 0.5, a: Math.atan2(bz - cz, bx - cx) });
        brazierCount++;
      };
      tryBrazier(wpX + fx * 2.8 + px * 3.5, wpZ + fz * 2.8 + pz * 3.5);
      tryBrazier(wpX + fx * 2.8 - px * 3.5, wpZ + fz * 2.8 - pz * 3.5);
      for (let bi = 0; bi < 4 && brazierCount < 4; bi++) {
        const slot = pickSlot(9.5, 13.5, 0.5, 6.0, (h1 ? h1.a : 0) + (bi - 1.5) * 0.65, 0);
        if (slot) tryBrazier(slot.x, slot.z);
      }
      if (!isSciFi) {
        let bannerCount = 0;
        const tryBanner = (bx, bz, byaw) => {
          if (bannerCount >= 2) return;
          if (!fits(bx, bz, 0.45, 5.2, 0.45)) return;
          addBanner(bx, bz, 1.15, byaw);
          placed.push({ file: '_banner', x: bx, z: bz, r: 0.45, a: Math.atan2(bz - cz, bx - cx) });
          bannerCount++;
        };
        tryBanner(wpX + fx * 1.4 + px * 4.2, wpZ + fz * 1.4 + pz * 4.2, Math.atan2(px, pz));
        tryBanner(wpX + fx * 1.4 - px * 4.2, wpZ + fz * 1.4 - pz * 4.2, Math.atan2(-px, -pz));
        for (let bni = 0; bni < 3 && bannerCount < 2; bni++) {
          const slot = pickSlot(10.0, 14.5, 0.45, 6.2, (h1 ? h1.a : 0) + (bni === 0 ? 0.32 : -0.32), 0);
          if (slot) tryBanner(slot.x, slot.z, Math.atan2(cx - slot.x, cz - slot.z));
        }
      }
    },

    buildOutpostsAndArenas() {
      const wg = this.worldGen;
      const glowTex = this.createGlowSpriteTex('#ffd27a', 'rgba(255,140,40,0.55)');
      const blueTex = this.createGlowSpriteTex('#9ef0ff', 'rgba(56,232,255,0.5)');
      this.waypoints = [{ id: 'town', name: 'Ashenvale Bastion', zone: 'meadows', x: 0, z: 4, isTown: true }];
      wg.zones.forEach((z) => {
        this.buildZoneHamlet(z, glowTex, blueTex);
        if (z.id !== 'meadows') {
          this.waypoints.push({ id: 'wp_' + z.id, name: z.name, zone: z.id, x: z.waypoint[0], z: z.waypoint[1] });
        } else {
          this.waypoints.push({ id: 'wp_meadows', name: 'Meadow Watch', zone: 'meadows', x: z.center[0] + 8, z: z.center[1] + 6 });
        }
        // Boss & World Boss arenas: lazy 185m themed setpiece architecture (mmo_architecture.js)
        if (this.registerLazyBossArena) {
          this.registerLazyBossArena(z, false, glowTex, blueTex);
          if (z.worldBossPos) this.registerLazyBossArena(z, true, glowTex, blueTex);
        } else {
          const [bx, bz] = z.bossPos;
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            const px = bx + Math.cos(a) * 25, pz = bz + Math.sin(a) * 25;
            if (k % 2 === 0) {
              if (this.placeBrazierPost) this.placeBrazierPost(px, pz, 1.25, glowTex, k);
              else { this.placeMMOProp('prop_torch.glb', px, pz, 1.6, 0, 0.35); this.addFlameGlowSprite(px, 2.8, pz, 2.2, glowTex, k); }
            } else {
              this.placeMMOProp('prop_column_astra.glb', px, pz, 1.2, a, 0.9);
            }
          }
          if (z.worldBossPos) {
            const [wx, wz] = z.worldBossPos;
            for (let k = 0; k < 12; k++) {
              const a = (k / 12) * Math.PI * 2;
              const px = wx + Math.cos(a) * 33, pz = wz + Math.sin(a) * 33;
              this.placeMMOProp(k % 3 === 0 ? 'prop_column_pipes.glb' : 'prop_column_astra.glb', px, pz, 1.5, a, 1.0);
              if (k % 3 === 0) this.addFlameGlowSprite(px, 3.4, pz, 2.6, blueTex, k);
            }
          }
        }
        if (this.registerLazyZoneRoads) {
          this.registerLazyZoneRoads(z, glowTex, blueTex);
        }
      });
      // Waypoint obelisks (interactable fast travel)
      const obMat = new THREE.MeshStandardMaterial({ color: 0x1b2236, roughness: 0.5, metalness: 0.5 });
      const runeMat = new THREE.MeshStandardMaterial({ color: 0x38e8ff, emissive: 0x38e8ff, emissiveIntensity: 1.4 });
      this.waypointMeshes = [];
      this.waypoints.forEach((wp) => {
        if (wp.isTown) {
          this.interactables.push({ id: 'wp_town', pos: new THREE.Vector3(-1.4, 0, -0.5), radius: 0.01, label: '', action: () => {} });
          return;
        }
        const g = new THREE.Group();
        g.position.set(wp.x, 0, wp.z);
        const zIdx = Math.max(0, wg.zones.findIndex(zz => zz.id === wp.zone));
        if (this.buildWaypointShrine) {
          // crystal shrine: floating pillars, rune rings, light beam, pulsing ring (mmo_combatfx.js)
          this.buildWaypointShrine(wp, g, zIdx);
        } else {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.6, 6), obMat);
          base.position.y = 0.3;
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 3.6, 6), obMat);
          pillar.position.y = 2.2;
          const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), runeMat);
          rune.position.y = 4.6;
          g.add(base, pillar, rune);
          this.waypointMeshes.push(rune);
          this.addFlameGlowSprite(wp.x, 4.6, wp.z, 2.4, blueTex, wp.x);
        }
        this.scene.add(g);
        this.worldProps.push(g);
        this.worldObstacles.push({ x: wp.x, z: wp.z, r: 1.6 });
        this.interactables.push({
          id: wp.id, pos: new THREE.Vector3(wp.x, 0, wp.z), radius: 4.0,
          label: `Waypoint: ${wp.name} — Fast Travel`, action: () => this.openWorldMap(true)
        });
      });
      // Quest givers at each outpost (meadows giver stands in town)
      wg.zones.forEach((z) => {
        const qg = M.QUEST_GIVERS[z.id];
        const pos = z.id === 'meadows' ? [4.5, 15.5] : [z.outpost[0] - 3, z.outpost[1] + 2];
        this.spawnQuestGiverNPC('qg_' + z.id, qg.name, qg.model, pos[0], pos[1], z.id);
      });
    },

    spawnQuestGiverNPC(id, name, modelKey, x, z, zoneId) {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      this.scene.add(root);
      const plate = this.createNPCNameplateSprite(name, '!');
      root.add(plate);
      const npc = {
        id, name, title: 'Quest Giver', badge: '!', modelKey, isNPC: true, isAlly: true, pos: root.position,
        baseYaw: Math.PI, yaw: Math.PI, weaponId: '', offhandId: '', meshRoot: root, nameplateSprite: plate,
        mixer: null, actions: {}, activeAction: null, animState: 'Idle_Loop', talking: false, questZone: zoneId
      };
      root.userData.npcId = id;
      if (this.modelCache[modelKey]) this.upgradeEntityToGLB(npc, modelKey, 1.05);
      else root.add(this.createArticulatedFallback(0x38e8ff, 1.0));
      this.townNPCs.push(npc);
      this.worldObstacles.push({ x, z, r: 0.8 });
      this.interactables.push({
        id, pos: new THREE.Vector3(x, 0, z), radius: 3.4,
        label: `Talk to ${name} (Quests)`, action: () => this.openQuestGiver(zoneId)
      });
    },

    anchorStoryCutscenes() {
      if (typeof STORY_CHAPTERS === 'undefined') return;
      const wg = this.worldGen;
      const anchors = {
        ch2: { from: [-22, -36], to: wg.zoneById.catacombs.bossPos },
        ch3: { from: [26, -34], to: wg.zoneById.breach.bossPos },
        ch4: { from: [0, -50], to: wg.zoneById.citadel.bossPos },
        ch5: { from: [0, -50], to: wg.zoneById.citadel.bossPos }
      };
      Object.entries(anchors).forEach(([cid, a]) => {
        const ch = STORY_CHAPTERS[cid];
        if (!ch || ch._anchored) return;
        ch._anchored = true;
        const ox = a.to[0] - a.from[0], oz = a.to[1] - a.from[1];
        ch.shots.forEach((s) => {
          ['camStart', 'camEnd', 'lookStart', 'lookEnd'].forEach((k) => { s[k][0] += ox; s[k][2] += oz; });
        });
      });
      STORY_CHAPTERS.ch1.objective = 'Speak with Warden Elric in Ashenvale Bastion and begin your journey.';
      STORY_CHAPTERS.ch2.objective = 'Defeat Gronk, Puglin Warlord, deep in the Bestiary Catacombs.';
      STORY_CHAPTERS.ch3.objective = 'Purge the Astral Cyclops Juggernaut in the Astral Breach.';
      STORY_CHAPTERS.ch4.objective = 'Vanquish Malakor atop the Chrono Citadel.';
    },

    // =========================================================================
    // PER-FRAME
    // =========================================================================
    updateMMOWorld(dt) {
      if (!this.worldGen) return;
      const qaZone = this._qaWp || (this._visitOutpostParam === undefined
        ? (this._visitOutpostParam = new URLSearchParams(location.search).get('visitOutpost') || '')
        : this._visitOutpostParam);
      if (qaZone && !this._qaWpDone && this.isInWorld && this.player && this.player.pos) {
        const z = this.worldGen.zoneById[qaZone];
        this._qaWpDone = true;
        if (z) {
          this.player.pos.set(z.center[0] + 3, 0, z.center[1] + 9);
          if (this.aiAllies) this.aiAllies.forEach((a) => a.pos.set(z.center[0] + 1, 0, z.center[1] + 10));
          if (this.player.vel) this.player.vel.set(0, 0, 0);
          this.frameCount = 14;
          if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          if (this.updateTerrainGround) this.updateTerrainGround(true);
        }
      }
      const qaPosRaw = this._qaPosParam === undefined
        ? (this._qaPosParam = new URLSearchParams(location.search).get('qaPos') || '')
        : this._qaPosParam;
      if (qaPosRaw && !this._qaPosDone && this.isInWorld && this.player && this.player.pos) {
        this._qaPosDone = true;
        const parts = qaPosRaw.split(',').map(Number);
        if (parts.length >= 2 && isFinite(parts[0]) && isFinite(parts[1])) {
          this.player.pos.set(parts[0], 0, parts[1]);
          if (this.aiAllies) this.aiAllies.forEach((a, i) => a.pos.set(parts[0] - 1.5 - i * 1.4, 0, parts[1] + 1.5));
          if (this.player.vel) this.player.vel.set(0, 0, 0);
          if (isFinite(parts[2])) this.cameraYaw = parts[2];
          if (isFinite(parts[3])) this.cameraPitch = parts[3];
          if (isFinite(parts[4])) this.cameraZoom = parts[4];
          if (isFinite(parts[5])) this.player.yaw = parts[5];
          this.frameCount = 14;
          if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          if (this.updateTerrainGround) this.updateTerrainGround(true);
        }
      }
      const qaCls = this._qaClsParam === undefined
        ? (this._qaClsParam = new URLSearchParams(location.search).get('qaClass') || '')
        : this._qaClsParam;
      if (qaCls && !this._qaClsDone && this.isInWorld && this.player && typeof HERO_CLASSES !== 'undefined' && HERO_CLASSES[qaCls]) {
        const cls = HERO_CLASSES[qaCls];
        const mKey = 'hero_' + qaCls;
        const wKey = cls.defaultWeapon ? ('weapon_' + cls.defaultWeapon) : '';
        const oKey = cls.defaultOffhand ? ('weapon_' + cls.defaultOffhand) : '';
        const heroReady = this.modelCache && this.modelCache[mKey];
        const wepReady = !wKey || (this.modelCache && this.modelCache[wKey]);
        const offReady = !oKey || (this.modelCache && this.modelCache[oKey]);
        if (heroReady && wepReady && offReady) {
          this._qaClsDone = true;
          this.player.classId = qaCls;
          this.player.weaponId = cls.defaultWeapon || this.player.weaponId;
          this.player.offhandId = cls.defaultOffhand || '';
          if (this.mmoState && this.mmoState.equip && this.mmoState.equip.weapon && cls.defaultWeapon) {
            this.mmoState.equip.weapon.model = cls.defaultWeapon;
          }
          if (this.upgradeEntityToGLB) this.upgradeEntityToGLB(this.player, mKey, 1.05);
          if (this.bindAnimationsToEntity) this.bindAnimationsToEntity(this.player);
          if (this.attachWeaponsToEntity) this.attachWeaponsToEntity(this.player);
          if (this.player._flair) this.player._flair.key = '';
        }
      }
      const qaBoss = this._visitBossParam === undefined
        ? (this._visitBossParam = new URLSearchParams(location.search).get('visitBoss') || '')
        : this._visitBossParam;
      if (qaBoss && !this._qaBossDone && this.isInWorld && this.player && this.player.pos) {
        this._qaBossDone = true;
        const isWb = qaBoss === 'ignaroth' || qaBoss === 'hywirl' || qaBoss === 'leviathan';
        const zid = qaBoss === 'ignaroth' ? 'badlands' : (qaBoss === 'hywirl' ? 'frostpeak' : (qaBoss === 'leviathan' ? 'infernal' : qaBoss));
        const z = this.worldGen.zoneById[zid];
        const pt = z && (isWb ? z.worldBossPos : z.bossPos);
        if (pt) {
          const zOff = isWb ? 24 : 18;
          this.player.pos.set(pt[0], 0, pt[1] + zOff);
          if (this.aiAllies) this.aiAllies.forEach((a, i) => a.pos.set(pt[0] - 2 - i * 1.5, 0, pt[1] + zOff + 2));
          if (this.player.vel) this.player.vel.set(0, 0, 0);
          this.cameraYaw = 0;
          this.cameraPitch = 0.56;
          this.cameraZoom = isWb ? 34 : 28;
          this.frameCount = 14;
          if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          if (this.updateTerrainGround) this.updateTerrainGround(true);
        }
      }
      const qaLandmark = this._visitLandmarkParam === undefined
        ? (this._visitLandmarkParam = new URLSearchParams(location.search).get('visitLandmark') || '')
        : this._visitLandmarkParam;
      if (qaLandmark && !this._qaLandmarkDone && this.isInWorld && this.player && this.player.pos && this.getZoneLandmarkTarget) {
        const lm = this.getZoneLandmarkTarget(qaLandmark);
        if (lm) {
          this._qaLandmarkDone = true;
          if (this.mmoState) this.mmoState.opening = { stage: 99, kills: 6, done: true };
          if (this._op) { this._op.done = true; this._op = null; }
          ['cr-op-banner', 'cr-op-talk', 'cr-op-hints'].forEach((id) => {
            const el = document.getElementById(id); if (el) el.style.display = 'none';
          });
          let px, pz;
          if (!lm.sideOff) {
            px = lm.x - lm.tx * 24.0;
            pz = lm.z - lm.tz * 24.0;
          } else {
            const opp = -Math.sign(lm.sideOff);
            px = lm.x + lm.nx * opp * 6.5 - lm.tx * 7.5;
            pz = lm.z + lm.nz * opp * 6.5 - lm.tz * 7.5;
          }
          const dx = lm.cx - px, dz = lm.cz - pz;
          this.player.pos.set(px, 0, pz);
          this.player.yaw = Math.atan2(dx, dz);
          if (this.aiAllies) this.aiAllies.forEach((a, i) => a.pos.set(px - lm.nx * (1.8 + i * 1.4), 0, pz - lm.nz * (1.8 + i * 1.4)));
          if (this.player.vel) this.player.vel.set(0, 0, 0);
          this.cameraYaw = Math.atan2(-dx, -dz);
          this.cameraPitch = 0.24;
          this.cameraZoom = !lm.sideOff ? 21 : 19;
          this.frameCount = 14;
          if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          if (this.updateTerrainGround) this.updateTerrainGround(true);
        }
      }
      const qaOutpost = this._visitOutpostParam === undefined
        ? (this._visitOutpostParam = new URLSearchParams(location.search).get('visitOutpost') || '')
        : this._visitOutpostParam;
      if (qaOutpost && !this._qaOutpostDone && this.isInWorld && this.player && this.player.pos && this.worldGen) {
        const townViews = {
          town_forge:     { px: -3.2, pz: 11.4, tx: -12.2, tz: 8.8,  pitch: 0.30, zoom: 16.5 },
          town_sanctuary: { px: 3.4,  pz: 12.2, tx: 12.2,  tz: 9.2,  pitch: 0.30, zoom: 16.5 },
          town_promenade: { px: 0.0,  pz: 16.2, tx: 0.0,   tz: 26.8, pitch: 0.28, zoom: 14.5 },
          town_courtyard: { px: 0.0,  pz: 15.2, tx: 0.0,   tz: 4.0,  pitch: 0.30, zoom: 21.0 }
        };
        const tv = townViews[qaOutpost];
        const z = !tv && this.worldGen.zoneById && this.worldGen.zoneById[qaOutpost];
        if (tv || (z && z.center)) {
          this._qaOutpostDone = true;
          if (this.mmoState) this.mmoState.opening = { stage: 99, kills: 6, done: true };
          if (this._op) { this._op.done = true; this._op = null; }
          ['cr-op-banner', 'cr-op-talk', 'cr-op-hints'].forEach((id) => {
            const el = document.getElementById(id); if (el) el.style.display = 'none';
          });
          const px = tv ? tv.px : (z.center[0] - 0.5);
          const pz = tv ? tv.pz : (z.center[1] + 7.4);
          const tx = tv ? tv.tx : (z.center[0] - 0.5);
          const tz = tv ? tv.tz : (z.center[1] - 4.0);
          this.player.pos.set(px, 0, pz);
          this.player.yaw = Math.atan2(tx - px, tz - pz);
          if (this.aiAllies) this.aiAllies.forEach((a, i) => a.pos.set(px + (i === 0 ? -2.0 : 2.0), 0, pz + 1.8));
          if (this.player.vel) this.player.vel.set(0, 0, 0);
          this.cameraYaw = Math.atan2(px - tx, pz - tz);
          this.cameraPitch = tv ? tv.pitch : 0.34;
          this.cameraZoom = tv ? tv.zoom : 15.8;
          this.frameCount = 14;
          if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          if (this.updateTerrainGround) this.updateTerrainGround(true);
        }
      }
      if (!this._qaForgeDone && this.isInWorld && new URLSearchParams(location.search).get('qaForge') === '1') {
        this._qaForgeDone = true;
        setTimeout(() => { if (this.openModal) this.openModal('forge-modal'); }, 900);
      }
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(false);
      if (this.updateArchAtmosphere) this.updateArchAtmosphere(dt);
      this.updatePropStreaming(false);
      this.updateZoneTracking(dt);
      const now = performance.now();
      if (now - this._lastCampTick > 400) {
        this._lastCampTick = now;
        this.updateCamps();
      }
      if (this._campQueue || this._mobUpgrades?.length) this.drainCampWork();
      this.updateMobVisualsPost(dt);
      this.updatePlayerFootsteps(dt);
      this.updateTownsfolk(dt);
      this.updateBossFx(dt);
      if (this.waypointMeshes) {
        const t = this.clock.getElapsedTime();
        for (let i = 0; i < this.waypointMeshes.length; i++) {
          this.waypointMeshes[i].rotation.y = t * 1.2 + i;
          this.waypointMeshes[i].position.y = 4.6 + Math.sin(t * 2 + i) * 0.18;
        }
      }
      this.updateBossCastBar();
    },

    // Footsteps from the animation itself: a step plays when a foot bone plants
    // (reaches the bottom of its swing). The run cycle turns over at the speed its own stride
    // covers the ground, and a planted toe is held until it leaves, so feet do not slide.
    updatePlayerFootsteps(dt) {
      const p = this.player;
      this.updateOthersStride(dt);
      if (p._swim || p._mount || !p.glbNode || !p.meshRoot) return;
      const G = GAIT[p.animState];
      const locomotion = !!G;
      const moving = p.grounded && locomotion && p.vel && (p.vel.x * p.vel.x + p.vel.z * p.vel.z) > 1;
      if (locomotion && p.activeAction) {
        const want = moving ? gaitRate(G, p.classId, Math.hypot(p.vel.x, p.vel.z)) : 1;
        // a clip that has just started takes its pace at once, a running one eases to it
        const k = p._gaitClip !== p.activeAction ? 1 : 1-Math.exp(-22*dt);
        p.activeAction.timeScale += (want-p.activeAction.timeScale)*k;
      }
      p._gaitClip = locomotion ? p.activeAction : null;
      if (!this._feet || this._feet.root !== p.glbNode) {
        const feet = [], B = {};
        p.glbNode.traverse((n) => { if (n.isBone) B[n.name] = n; });
        for (const s of ['l', 'r']) if (B['foot_' + s]) feet.push(makeFoot(B, s));
        this._feet = { root: p.glbNode, list: feet, pin: feet.length === 2 && feet.every(f => f.leg) };
        this.footstepsFromBones = feet.length === 2;
      }
      if (!this.footstepsFromBones) return;
      const v = this._v3;
      const baseY = p.meshRoot.position.y;
      for (let i = 0; i < this._feet.list.length; i++) {
        const f = this._feet.list[i];
        f.cool -= dt;
        f.bone.getWorldPosition(v);
        const y = v.y - baseY;
        f.minY = Math.min(f.minY + dt * 0.02, y); // slowly forget, so the floor adapts to the clip
        if (f.prev !== null) {
          const goingDown = y < f.prev - 0.0005;
          if (f.desc && !goingDown && moving && f.cool <= 0 && y < f.minY + 0.07) {
            f.cool = 0.16;
            this.audio.playFootstep(this.footstepSurface || this.currentZone);
          }
          f.desc = goingDown;
        }
        f.prev = y;
      }
      this.pinFeet(p, G, moving, dt);
    },

    // Hold each toe where it touched down for as long as the clip has that foot on the ground.
    // Only the leg bends. The hero, the collision and the speed are never moved. Let go at once in
    // the air, in a dodge, leap, attack or scene, and never take hold on a slope.
    pinFeet(p, G, moving, dt) {
      const F = this._feet;
      unpinFeet(F);
      if (!F.pin) return;
      const free = !moving || !p.meshRoot.visible || p.attackTimer > 0 || p.dodgeTimer > 0 || p.leapTimer > 0 || p.spinTimer > 0 ||
        p.dead || this._roll || this._cvLock || this.cutsceneActive || this._blStrike || this._blocking || !(dt > 0);
      const act = p.activeAction, phase = free || !act ? 0 : (act.time/act.getClip().duration)%1;
      for (let i = 0; i < 2; i++) {
        const f = F.list[i], L = f.leg;
        if (free) { f.on = false; f.cx = f.cz = 0; continue; }
        const down = phase >= G.down[i*2] && phase <= G.down[i*2+1];
        const early = G.skim ? (G.down[i*2]-phase+1)%1/.13 : 1, lift = early > 0 && early < 1 ? G.skim*Math.min(1,.62+early*2)*Math.min(1,(1-early)*2.2) : 0;
        if (!down && !lift && f.cx*f.cx+f.cz*f.cz < 1e-6) { f.on = false; f.cx = f.cz = 0; continue; }
        L.toe.updateWorldMatrix(true, false);
        const e = L.toe.matrixWorld.elements;
        if (down && !f.on) {
          f.on = true; f.x = e[12]+f.cx; f.z = e[14]+f.cz;
          const s = Math.sin(p.yaw), c = Math.cos(p.yaw), H = this.terrainVisualHeight;
          f.ok = !H || Math.abs(this.terrainVisualHeight(f.x+s*.4, f.z+c*.4)-this.terrainVisualHeight(f.x-s*.4, f.z-c*.4)) < PIN_SLOPE*.8;
        }
        if (down && f.ok) {
          f.cx = f.x-e[12]; f.cz = f.z-e[14];
          if (f.cx*f.cx+f.cz*f.cz > PIN_MAX*PIN_MAX) f.ok = false;     // knocked or carried: let go
        } else { const k = Math.exp(-28*dt); f.cx *= k; f.cz *= k; if (!down) f.on = false; }
        if (lift || f.cx*f.cx+f.cz*f.cz > 4e-6) { bendLeg(L, f.cx, lift, f.cz); F.bent = true; }
      }
    },

    updateEntityPose(ent, dt) {
      // three.js skips bones whose animated value did not change: hand back the clip's own pose first
      if (ent === this.player && this._feet && this._feet.bent) unpinFeet(this._feet);
      else if (ent._look && ent._look.turned) lookBack(ent._look);
      return orig.updateEntityPose.call(this, ent, dt);
    },

    // Townsfolk are people, not a chorus: everyone breathes in their own time, and someone you walk up to
    // looks at you first, then turns, then talks. Only those within 26 m are posed.
    updateTownsfolk(dt) {
      const list = this.townNPCs, q = this.player.pos;
      if (!list || this.cutsceneActive) return;
      for (let i = 0; i < list.length; i++) {
        const n = list[i], act = n.activeAction;
        if (!act || !n.meshRoot || !n.glbNode || !n.meshRoot.visible) continue;
        if (n._idleClip !== act) {
          n._idleClip = act;
          if (/Loop/.test(n.animState)) { act.time = (i*.618+.13)%1*act.getClip().duration; act.timeScale = .92+.16*((i*.383+.41)%1); }
        }
        const dx = q.x-n.pos.x, dz = q.z-n.pos.z, d2 = dx*dx+dz*dz;
        if (d2 > 676) continue;
        // the body waits a moment for the eyes
        if (n.talking && !n._met) { n._met = true; n._wait = .4; }
        else if (!n.talking) { n._met = false; n._wait = 0; }
        if (n._wait > 0) { n._wait -= dt; n.yaw = n._yawWas === undefined ? n.yaw : n._yawWas; n.meshRoot.rotation.y = n.yaw; }
        n._yawWas = n.yaw;
        let L = n._look;
        if (!L || L.root !== n.glbNode) {
          L = n._look = { root: n.glbNode, neck: null, head: null, a: 0, turned: false, q0: new THREE.Quaternion(), q1: new THREE.Quaternion() };
          n.glbNode.traverse((o) => { if (o.isBone) { if (o.name === 'neck_01') L.neck = o; else if (o.name === 'Head') L.head = o; } });
        }
        if (!L.neck || !L.head) continue;
        let want = 0;
        if (d2 < 81 && d2 > .2) {
          const off = Math.atan2(dx, dz)-n.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off));
          want = Math.abs(turn) > 2.1 ? 0 : Math.max(-1.05, Math.min(1.05, turn));     // no owls
        }
        L.a += (want-L.a)*(1-Math.exp(-7*dt));
        if (Math.abs(L.a) < .004) continue;
        lookBack(L);
        L.q0.copy(L.neck.quaternion); L.q1.copy(L.head.quaternion); L.turned = true;
        L.neck.quaternion.multiply(_dq.setFromAxisAngle(_up, L.a*.4));
        L.head.quaternion.multiply(_dq.setFromAxisAngle(_up, L.a*.6));
      }
    },

    // Partners and companions near the player: the same stride, from how far they really moved.
    updateOthersStride(dt) {
      if (!(dt > 0)) return;
      _gaitGame = this; _gaitDt = dt;
      if (this.remotePeers && this.remotePeers.size) this.remotePeers.forEach(strideOf);
      const A = this.aiAllies;
      if (A) for (let i = 0; i < A.length; i++) strideOf(A[i]);
    },

    // Called by the player movement code: keep heroes out of ridges and inside the world.
    worldClampMove(pos, prevX, prevZ) {
      if (!this.worldGen || !this.worldGen.blockedAt(pos.x, pos.z)) return;
      const nx = pos.x, nz = pos.z;
      if (this.worldGen.blockedAt(prevX, prevZ)) {
        // already inside a ridge (e.g. after a blink): only allow moves that lead back out
        const fPrev = this.worldGen.zoneAt(prevX, prevZ, {}).f;
        const fNew = this.worldGen.zoneAt(nx, nz, {}).f;
        if (fNew >= fPrev) return;
        pos.x = prevX; pos.z = prevZ;
        return;
      }
      if (!this.worldGen.blockedAt(nx, prevZ)) { pos.z = prevZ; return; }
      if (!this.worldGen.blockedAt(prevX, nz)) { pos.x = prevX; return; }
      pos.x = prevX; pos.z = prevZ;
    },

    resolveObstacleCollisions(pos, entityRadius = 0.55) {
      orig.resolveObstacleCollisions.call(this, pos, entityRadius);
      if (!this.worldGen) return;
      const cs = W.chunk;
      const cx = Math.floor(pos.x / cs), cz = Math.floor(pos.z / cs);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const obs = this.worldGen.chunk(cx + dx, cz + dz).obstacles;
          for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (o._sliced) continue;
            const ddx = pos.x - o.x, ddz = pos.z - o.z;
            const minD = o.r + entityRadius;
            const dSq = ddx * ddx + ddz * ddz;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq) || 0.001;
              const push = (minD - d) / d;
              pos.x += ddx * push;
              pos.z += ddz * push;
            }
          }
        }
      }
    },

    isInTownSafeZone(pos) {
      return Math.hypot(pos.x, pos.z) < W.townRadius;
    },

    // ---- zone tracking, atmosphere, discovery -------------------------------
    currentMMOZone() {
      return this.worldGen.zones[this.worldGen.zoneAt(this.player.pos.x, this.player.pos.z).i];
    },

    updateZoneTracking(dt) {
      const p = this.player.pos;
      const inTown = Math.hypot(p.x, p.z) < W.townRadius + 10;
      const zone = this.currentMMOZone();
      const key = inTown ? 'town' : zone.id;
      if (key !== this._mmoZoneKey) {
        const prev = this._mmoZoneKey;
        this._mmoZoneKey = key;
        this.mmoZone = zone;
        this.onZoneEntered(zone, inTown, prev);
      }
      // waypoint discovery
      if (this.waypoints && this.mmoState) {
        for (let i = 0; i < this.waypoints.length; i++) {
          const wp = this.waypoints[i];
          if (this.mmoState.waypoints.has(wp.id)) continue;
          // walk right up to the shrine to attune it
          if (dist2(p.x, p.z, wp.x, wp.z) < 5 * 5) {
            this.mmoState.waypoints.add(wp.id);
            if (this.onShrineUnlocked) this.onShrineUnlocked(wp);
            this.showLootToast(`🌀 Waypoint discovered: ${wp.name}`);
            this.addChatMessage('Waypoint', `🌀 ${wp.name} waypoint attuned. Fast travel unlocked!`, 'sys-synergy');
            if (!this.audio.playExpedition?.('xp_attune')) this.audio.playSpell('warp');
            this.saveMMOState && this.saveMMOState();
          }
        }
      }
      // atmosphere lerp
      if (!this.cutsceneActive && this.skyUniforms) {
        const sky = inTown ? M.ZONES[0].sky : zone.sky;
        const k = Math.min(1, dt * 0.9);
        this._skyTmp = this._skyTmp || new THREE.Color();
        // Blend the zone's daytime palette; the day-night cycle (mmo_sky.js) turns it into final colours
        const zs = this.zoneSky || (this.zoneSky = {
          horizon: new THREE.Color(sky.horizon), zenith: new THREE.Color(sky.zenith), nebula: new THREE.Color(sky.nebula),
          fog: new THREE.Color(sky.fog), density: sky.density
        });
        const lerpC = (c, hex) => { this._skyTmp.setHex(hex); c.lerp(this._skyTmp, k); };
        lerpC(zs.horizon, sky.horizon);
        lerpC(zs.zenith, sky.zenith);
        lerpC(zs.nebula, sky.nebula);
        lerpC(zs.fog, sky.fog);
        zs.density += (sky.density - zs.density) * k;
        if (!this.applyDayNight) {
          this.skyUniforms.uHorizonColor.value.copy(zs.horizon);
          this.skyUniforms.uZenithColor.value.copy(zs.zenith);
          this.skyUniforms.uNebulaColor.value.copy(zs.nebula);
          this.scene.fog.color.copy(zs.fog);
          this.scene.fog.density = zs.density;
        }
      }
    },

    // a zone's level range as shown to the player (World Tiers raise it; see mmo_wtier.js)
    zoneLvRange(z) { return z.lv; },
    zoneTierTag() { return ''; },
    shownLv(lv) { return lv; },
    zoneLvText(z, short) {
      const r = this.zoneLvRange(z), a = r[0], b = r[1];
      const t = this.zoneTierTag(short);
      const lv = a === b ? (short ? `Lv ${a}` : `Level ${a}`) : (short ? `Lv ${a}–${b}` : `Levels ${a}–${b}`);
      return t ? `${lv} · ${t}` : lv;
    },

    onZoneEntered(zone, inTown, prevKey) {
      const title = document.getElementById('hud-zone-title');
      const label = inTown ? '🏰 ASHENVALE BASTION' : `${zone.icon} ${zone.name.toUpperCase()}`;
      if (title) title.textContent = label;
      const lvEl = document.getElementById('hud-zone-level');
      if (lvEl) lvEl.textContent = inTown ? 'Sanctuary • Safe Zone' : this.zoneLvText(zone);
      this.currentZone = inTown ? 'ashenvale_bastion' : zone.id;
      this.audio.setZoneAudio && this.audio.setZoneAudio(inTown ? 'town' : zone.music, inTown ? 'town' : zone.amb, this.currentZone);
      this.footstepSurface = inTown ? 'grass' : zone.step;
      if (prevKey !== undefined) this.showZoneBanner(inTown ? 'Ashenvale Bastion' : zone.name, inTown ? 'Sanctuary — you are safe here' : this.zoneLvText(zone));
      if (this.mmoState && !inTown && !this.mmoState.zonesSeen.has(zone.id)) {
        this.mmoState.zonesSeen.add(zone.id);
        this.addChatMessage('World', `${zone.icon} Discovered ${zone.name} (Lv ${zone.lv[0]}–${zone.lv[1]}). Zone boss: ${M.fieldBoss(zone,this.mmoState).name}.`, 'sys-synergy');
        if (zone.lv[0] > this.player.level + 4) {
          this.addChatMessage('World', `⚠️ ${zone.name} is dangerous for a level ${this.player.level} hero. Turn back!`, 'sys-boss');
        }
        if (this.questOnExplore) this.questOnExplore('zone:' + zone.id);
      }
      // story chapters now trigger by zone
      if (this.isInWorld && !inTown) {
        if (zone.id === 'catacombs') this.triggerStoryChapter('ch2');
        else if (zone.id === 'breach') this.triggerStoryChapter('ch3');
        else if (zone.id === 'citadel') this.triggerStoryChapter('ch4');
      }
    },

    showZoneBanner(title, sub) {
      let el = document.getElementById('mmo-zone-banner');
      if (!el) return;
      el.querySelector('.zb-title').textContent = title;
      el.querySelector('.zb-sub').textContent = sub;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
    },

    // =========================================================================
    // CAMPS → MONSTERS (streamed; host-authoritative in co-op)
    // =========================================================================
    getCampState(c) {
      let st = this.campState.get(c.id);
      if (!st) {
        st = { slots: [] };
        for (let s = 0; s < c.count; s++) st.slots.push({ gen: 0, alive: false, diedAt: 0, spawnedOnce: false });
        this.campState.set(c.id, st);
      }
      return st;
    },

    campRespawnMs(c) {
      if (c.kind === 'worldboss') return (c.boss.respawnMin || 12) * 60000;
      if (c.kind === 'boss') return 4 * 60000;
      if (c.elite) return 3 * 60000;
      return 55000 + (c.id % 7) * 5000;
    },

    // The quest tracker and the spawn queue must agree. Waiting on top of
    // a cleared camp prevents its next spawn, even after the timer expires.
    campSlotReady(c, slot, distanceSq, now) {
      return !slot.spawnedOnce || (distanceSq >= 900 && now - slot.diedAt >= this.campRespawnMs(c));
    },

    updateCamps() {
      if (!this.isInWorld || this._cvPending || (this.inCove?.() && !this.remotePeers.size)) return;
      const wg = this.worldGen;
      const anchors = [this.player.pos];
      const isAuthority = this.isRoomHost || this.remotePeers.size === 0;
      if (isAuthority) this.remotePeers.forEach((pp) => { if (pp.pos) anchors.push(pp.pos); });
      const R = W.activateRadius;
      const active = new Set();
      const now = Date.now();
      anchors.forEach((a) => {
        wg.campsNear(a.x, a.z, R).forEach((c) => active.add(c));
      });
      // Rebuild from the current anchors. Nothing is reserved until a spawn
      // actually succeeds, so a warp or host change cannot leave ghost slots.
      this._campQueue = null;
      if (isAuthority) {
        const jobs = [];
        active.forEach(c => {
          const slots = this.getCampState(c).slots;
          if (slots.every(slot => slot.alive)) return;
          let distance = Infinity;
          for (const a of anchors) distance = Math.min(distance, dist2(a.x,a.z,c.x,c.z));
          for (let s=0;s<slots.length;s++) {
            const slot = slots[s];
            if (slot.alive || !this.campSlotReady(c, slot, distance, now)) continue;
            jobs.push({c,s,distance,gen:slot.gen});
          }
        });
        if (jobs.length) this._campQueue = jobs.sort((a,b)=>b.distance-a.distance);
      }
      // despawn mobs whose camp is far from every anchor (keep fights & corpses briefly)
      const keepR2 = (R + 45) * (R + 45);
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        let near = false;
        for (let a = 0; a < anchors.length; a++) {
          if (dist2(anchors[a].x, anchors[a].z, m.homePos.x, m.homePos.z) < keepR2) { near = true; break; }
        }
        if (!isAuthority) near = near || dist2(this.player.pos.x, this.player.pos.z, m.pos.x, m.pos.z) < keepR2;
        if (near) {
          // clear old corpses so long sessions don't accumulate dead monsters
          if (m.dead && m.diedAt && performance.now() - m.diedAt > 12000) this.removeMob(m, i);
          continue;
        }
        if (!m.dead && m.aggroTimer > 0) continue;
        this.removeMob(m, i);
      }
    },

    // Spend at most two actors or ~2 ms a frame on ambient populations.
    // Story spawns, authoritative network snapshots and combat stay immediate.
    drainCampWork() {
      const jobs = this._campQueue, upgrades = this._mobUpgrades;
      const deadline = performance.now()+2;
      for (let n=0;n<2 && performance.now()<deadline;n++) {
        if (upgrades?.length) {
          const m = upgrades.shift();
          if (!m.dead && !m.glbNode && this.monsters.includes(m)) this.applyMobModel(m);
          continue;
        }
        if (!jobs?.length || (!this.isRoomHost && this.remotePeers.size)) { this._campQueue=null; break; }
        const {c,s,gen} = jobs.pop(), slot = this.getCampState(c).slots[s];
        if (slot.alive || slot.gen !== gen) continue;
        const near = a => dist2(a.x,a.z,c.x,c.z);
        let d = near(this.player.pos);
        this.remotePeers.forEach(pp => { if (pp.pos) d=Math.min(d,near(pp.pos)); });
        if (d>W.activateRadius**2 || (slot.spawnedOnce && d<900)) continue;
        const id = `c${c.id}s${s}g${gen}`;
        if (this.monsters.some(m => m.id===id && !m.dead)) { slot.alive=true; continue; }
        this.spawnCampMob(c,s,slot.spawnedOnce ? gen+1 : gen);
        slot.spawnedOnce = true;
      }
    },

    removeMob(m, idx) {
      this._streamMobs?.delete(m);
      if (idx === undefined) idx = this.monsters.indexOf(m);
      if (idx < 0) return;
      if (m.meshRoot) this.scene.remove(m.meshRoot);
      if (m.mixer) m.mixer.stopAllAction();
      // Every actor owns its skeleton. Its bone texture stays on the GPU until it is released.
      if (m.meshRoot) m.meshRoot.traverse((o) => { if (o.isSkinnedMesh && o.skeleton?.boneTexture) o.skeleton.dispose(); });
      if (m.nameplateSprite) {
        m.nameplateSprite.material.map.dispose();
        m.nameplateSprite.material.dispose();
      }
      if (m.campId !== undefined && !m.isAdd) {
        const st = this.campState.get(m.campId);
        if (st && st.slots[m.slot] && st.slots[m.slot].gen === m.gen) {
          if (!m.dead) st.slots[m.slot].alive = false;
          if (!m.dead && !st.slots[m.slot].diedAt) st.slots[m.slot].spawnedOnce = false;
        }
      }
      this.monsters.splice(idx, 1);
    },

    spawnCampMob(c, slotIdx, gen) {
      const zone = this.worldGen.zones[c.zone];
      const id = `c${c.id}s${slotIdx}g${gen}`;
      let spec;
      const rng = mulberry32((c.id * 977 + slotIdx * 31 + gen * 7) >>> 0);
      const ang = (slotIdx / Math.max(1, c.count)) * Math.PI * 2 + rng();
      const rad = c.count > 1 ? 3 + rng() * (2 + c.count * 0.6) : 0;     // bigger packs spread a little wider
      const x = c.x + Math.cos(ang) * rad, z = c.z + Math.sin(ang) * rad;
      if (c.kind === 'boss' || c.kind === 'worldboss') {
        const def = c.kind === 'boss' ? M.fieldBoss(zone,this.mmoState,c.boss) : c.boss;
        spec = { type: def.type, name: def.name, level: def.lv, bossDef: def, worldBoss: c.kind === 'worldboss' };
      } else if (c.elite && slotIdx === 0) {
        spec = { type: c.elite.type, name: '★ ' + c.elite.name, level: c.elite.lv, elite: true };
      } else {
        const lvl = Math.max(zone.lv[0], Math.min(zone.lv[1], c.level + (rng() < 0.3 ? (rng() < 0.5 ? -1 : 1) : 0)));
        spec = { type: c.mob.type, name: c.mob.name, level: lvl };
      }
      const m = this.createWorldMob(id, spec, x, z, c);
      m.campId = c.id; m.slot = slotIdx; m.gen = gen;
      const st = this.getCampState(c);
      st.slots[slotIdx].alive = true;
      st.slots[slotIdx].gen = gen;
      if (spec.worldBoss && (this.isRoomHost || this.remotePeers.size === 0)) {
        this.addChatMessage('World Boss', `🐉 ${spec.name}, ${c.boss.title.split(' — ')[0]}, stirs in ${zone.name}! (Lv ${spec.level}) Gather a party!`, 'sys-boss');
      }
      return m;
    },

    // Rebuild a mob from a network id (snapshot / hit from the host)
    getMobById(id) {
      if (!id) return null;
      let mob = this.monsters.find(m => m.id === id);
      if (mob) return mob;
      if (!this.worldGen) return null;
      let mm = /^c(\d+)s(\d+)g(\d+)$/.exec(id);
      if (mm) {
        const c = this.worldGen.camps[+mm[1]];
        if (!c) return null;
        if (dist2(this.player.pos.x, this.player.pos.z, c.x, c.z) > (W.activateRadius + 80) ** 2) return null;
        const s = +mm[2], g = +mm[3];
        // replace any older generation in the same slot
        for (let i = this.monsters.length - 1; i >= 0; i--) {
          const o = this.monsters[i];
          if (o.campId === c.id && o.slot === s && o.gen !== g && !o.isAdd) this.removeMob(o, i);
        }
        const st = this.getCampState(c);
        if (st.slots[s]) { st.slots[s].gen = Math.max(st.slots[s].gen, g); st.slots[s].spawnedOnce = true; }
        return this.spawnCampMob(c, s, g);
      }
      mm = /^add~([a-z_]+)~(\d+)~(\d+)~(-?\d+)~(-?\d+)$/.exec(id);
      if (mm) {
        const x = +mm[4], z = +mm[5];
        if (dist2(this.player.pos.x, this.player.pos.z, x, z) > (W.activateRadius + 80) ** 2) return null;
        const m = this.createWorldMob(id, { type: mm[1], name: this.addDisplayName(mm[1]), level: +mm[2] }, x, z, null);
        m.isAdd = true;
        return m;
      }
      return null;
    },

    addDisplayName(type) {
      for (const z of M.ZONES) {
        const hit = z.mobs.find(m => m.type === type);
        if (hit) return hit.name;
      }
      return type.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
    },

    createWorldMob(id, spec, x, z, camp) {
      const type = M.MOB_TYPES[spec.type] || M.MOB_TYPES.meadow_slime;
      const bossDef = spec.bossDef || null;
      const L = spec.level;
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      this.scene.add(root);
      let hpMult = type.hp, dmgMult = type.dmg;
      if (spec.elite) { hpMult *= 3.6; dmgMult *= 1.65; }
      // bosses are real fights: a same-level solo kill takes well over a minute and
      // standing in two or three telegraphs is fatal; world bosses want a party
      if (bossDef) { hpMult = spec.worldBoss ? 700 : 220; dmgMult = spec.worldBoss ? 7.0 : 5.5; }
      const maxHp = Math.round(M.mobHp(L) * hpMult);
      const modelKey = bossDef ? (bossDef.model || type.model) : type.model;
      const legacy = bossDef ? !!bossDef.legacy : !!type.legacy;
      const m = {
        id,
        modelKey,
        typeKey: spec.type,
        name: spec.name,
        level: L,
        pos: root.position,
        homePos: new THREE.Vector3(x, 0, z),
        targetPos: new THREE.Vector3(x, 0, z),
        yaw: Math.random() * 6.28,
        targetYaw: 0,
        hp: maxHp,
        maxHp,
        dmg: Math.round(M.mobDmg(L) * dmgMult),
        speed: type.speed * (bossDef ? 0.95 : 1),
        scale: legacy ? (bossDef ? (bossDef.scale || type.scale) : (type.scale || 1) * (spec.elite ? 1.35 : 1)) : 1,
        desiredHeight: bossDef ? (bossDef.height || 5) : (type.height || 1.4) * (spec.elite ? 1.4 : 1),
        hover: bossDef ? (bossDef.hover || 0) : (type.hover || 0),
        tint: bossDef ? (bossDef.tint || 0) : (type.tint || 0),
        xp: 0,
        ranged: !!type.ranged && !bossDef,
        isElite: !!spec.elite,
        hops: !!type.hop && !bossDef,
        isBoss: !!bossDef,
        isWorldBoss: !!spec.worldBoss,
        bossDef,
        isLegacyModel: legacy,
        weaponId: (bossDef && bossDef.weaponId) || type.weaponId || '',
        offhandId: (bossDef && bossDef.offhandId) || type.offhandId || '',
        meshRoot: root,
        state: 'idle', animState: 'Idle_Loop', netAnimState: 'Idle_Loop',
        isMovingNow: false, _lastNetSnap: null,
        attackCd: 1.5 + Math.random(), windupTimer: 0, attackAnimTimer: 0, stunTimer: 0, aggroTimer: 0,
        kbVel: new THREE.Vector3(), procBobY: 0, procTiltX: 0, dead: false, deathTimer: 0,
        arenaR: bossDef ? (spec.worldBoss ? 32 : 24) : 0
      };
      // Ordinary camps simulate out to 115 m. Avoid building a skeleton,
      // mixer and label for a distant model that won't be drawn at all.
      // Still request its shared template now. Scripted and boss rigs stay eager.
      const ambient = camp && !bossDef && !m.isElite;
      const d2 = ambient ? dist2(x,z,this.player.pos.x,this.player.pos.z) : 0;
      if (ambient && d2 > 52*52) root.visible = false;
      m._pendingCampVisual = d2 > 74*74;
      if (!m._pendingCampVisual) {
        m.nameplateSprite = this.createMobNameplate(m);
        m.nameplateSprite.visible = !ambient || d2 < 34*34;
        root.add(m.nameplateSprite);
      }
      this.monsters.push(m);
      if (!this.modelCache[modelKey]) (this._streamMobs ||= new Set()).add(m);
      const delayedCamp = camp && !this.modelCache[modelKey];
      this.ensureMobModel(modelKey, (ok) => {
        // A distant camp binds its cached rig on approach. It no longer
        // needs to participate in the per-frame network readiness check.
        if (ok && m._pendingCampVisual) this._streamMobs?.delete(m);
        if (!ok || m._pendingCampVisual || !this.monsters.includes(m)) return;
        if (delayedCamp && !m.isBoss && !m.isElite) (this._mobUpgrades ||= []).push(m);
        else this.applyMobModel(m);
      });
      return m;
    },

    prepareCampVisual(m) {
      m._pendingCampVisual = false;
      if (!m.nameplateSprite) {
        m.nameplateSprite = this.createMobNameplate(m);
        m.nameplateSprite.visible = false;
        m.meshRoot.add(m.nameplateSprite);
      }
      // In-flight downloads still use ensureMobModel's original callback.
      if (!m.glbNode && this.modelCache[m.modelKey]) this.applyMobModel(m);
    },

    applyMobModel(m) {
      const tpl = this.modelCache[m.modelKey];
      if (!tpl) return;
      if (!m.isLegacyModel) {
        const raw = tpl.userData.rawHeight || 1;
        m.scale = m.desiredHeight / raw;
      }
      this.upgradeEntityToGLB(m, m.modelKey, m.scale);
    },

    ensureMobModel(key, cb) {
      if (this.modelCache[key]) { cb(true); return; }
      this._mobModelWaiters = this._mobModelWaiters || {};
      if (this._mobModelWaiters[key]) { this._mobModelWaiters[key].push(cb); return; }
      if (!key.startsWith('qm/')) {
        // legacy models are loaded at boot by loadAllAssets(); poll until present
        this._mobModelWaiters[key] = [cb];
        const poll = setInterval(() => {
          if (this.modelCache[key]) {
            clearInterval(poll);
            const w = this._mobModelWaiters[key]; delete this._mobModelWaiters[key];
            w.forEach(f => f(true));
          }
        }, 500);
        return;
      }
      this._mobModelWaiters[key] = [cb];
      // painted Tripo mobs (qm/tm_*) ship a phone copy: ~3.5k triangles, 512 px textures
      const lite = key.startsWith('qm/tm_') && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || new URLSearchParams(location.search).get('fx') === 'low');
      const suffix = lite ? '_lite.glb?v=2' : mobModelV5.has(key) ? '.glb?v=5' : /tm_(imp|drake|whelp)$/.test(key) ? '.glb?v=4' : '.glb?v=3';
      this.loader.load(ASSET + 'models/monsters/' + key + suffix, (gltf) => {
        gltf.scene.traverse((c) => {
          c.frustumCulled = false;
          if (c.isMesh) {
            c.castShadow = true; c.receiveShadow = false;
            // safety net: never let a cut-out / zero-alpha material hide a monster
            (Array.isArray(c.material) ? c.material : [c.material]).forEach((mt) => {
              if (!mt) return;
              if (mt.alphaTest > 0 || mt.opacity < 0.05 || (mt.transparent && !mt.map)) {
                mt.alphaTest = 0; mt.opacity = 1; mt.transparent = false; mt.needsUpdate = true;
              }
            });
          }
        });
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        gltf.scene.userData.rawHeight = Math.max(0.05, size.y);
        gltf.scene.userData.minY = box.min.y;
        this.modelCache[key] = gltf.scene;
        const clips = {};
        gltf.animations.forEach((clip) => this.registerAnimClip(clip.name, clip, clips));
        if (!clips.Jog_Fwd_Loop) clips.Jog_Fwd_Loop = clips.Walk_Loop || clips.Idle_Loop;
        if (!clips.Sword_Heavy_Combo) clips.Sword_Heavy_Combo = clips.Sword_Attack;
        if (!clips.Spell_Simple_Shoot) clips.Spell_Simple_Shoot = clips.Sword_Attack;
        if (!clips.Hit_Knockback && clips.Hit_Chest) clips.Hit_Knockback = clips.Hit_Chest;
        clips.idle = clips.Idle_Loop || gltf.animations[0];
        Object.keys(clips).forEach(k => { if (!clips[k]) delete clips[k]; });
        this.modelAnimClips[key] = clips;
        const w = this._mobModelWaiters[key]; delete this._mobModelWaiters[key];
        w.forEach(f => f(true));
      }, undefined, () => {
        const w = this._mobModelWaiters[key]; delete this._mobModelWaiters[key];
        (w || []).forEach(f => f(false));
      });
    },

    upgradeEntityToGLB(entity, modelKey, scale) {
      orig.upgradeEntityToGLB.call(this, entity, modelKey, scale);
      if (!entity.glbNode) return;
      // Never cull the local hero or cinematic bosses. Standard rigs share
      // one padded envelope for all their skinned parts and hand animations.
      if (entity !== this.player && !entity.isBoss && !entity.isWorldBoss && !entity.isElite) {
        const root = entity.glbNode;
        const bounds = { root, scale: Math.max(.001, root.scale.x),
          radius: Math.max(5.5, 2.5 * (entity.desiredHeight || 2)) };
        root.traverse(node => {
          if (node.isMesh) { node._actorBounds = bounds; node.frustumCulled = true; }
        });
      }
      if (!entity.typeKey) return;
      // Share the whelp rig and animation download. Only the matriarch wears the crown.
      if (modelKey === 'qm/more_dragon') {
        entity.glbNode.traverse(node => {
          if (node.isMesh && node.material.name === 'Brood crown') node.visible = !!entity.isElite;
        });
      }
      if (entity.tint && entity.materials) {
        const tc = new THREE.Color(entity.tint);
        entity.materials.forEach((mat) => {
          // Preserve the imp's cool steel and gold against its red skin.
          if (mat.color) mat.color.lerp(tc, modelKey === 'monster_imp' ? 0.12 : 0.45);
          if (mat.emissive) { mat.emissive.copy(tc).multiplyScalar(0.18); mat.userData.origEmissive = mat.emissive.clone(); }
        });
      }
      if (entity.isElite || entity.isBoss) {
        entity.materials.forEach((mat) => {
          // Retain the eye material's authored ember glow under the elite overlay.
          if (modelKey === 'qm/more_dragon' && mat.name === 'Eyes') return;
          if (mat.emissive && !entity.tint) {
            mat.emissive.setHex(entity.isWorldBoss ? 0x5a2a88 : (entity.isBoss ? 0x55220e : 0x3a2a08));
            mat.emissiveIntensity = 0.5;
            mat.userData.origEmissive = mat.emissive.clone();
            mat.userData.origEmissiveIntensity = 0.5;
          }
        });
      }
      // Nameplate height follows the model's REAL animated top (several rigs render much
      // taller than their bind-pose box, and flyers lift themselves in their idle clip)
      const top = this.measureModelTop(modelKey) * (entity.scale || scale || 1);
      entity.plateY = Math.max(entity.desiredHeight || 2, top) + (entity.hover || 0) + 0.45;
      if (entity.nameplateSprite) entity.nameplateSprite.position.y = entity.plateY;
    },

    // Highest point of a model (template units) in its idle pose, sampled with CPU skinning.
    // Cached per model key, so each monster type is measured once.
    measureModelTop(key) {
      this._modelTopCache = this._modelTopCache || {};
      if (this._modelTopCache[key] !== undefined) return this._modelTopCache[key];
      const t = this.modelCache[key];
      let top = 0;
      if (t) {
        try {
          const c = (typeof cloneSkinnedModel === 'function') ? cloneSkinnedModel(t) : t.clone();
          const clips = (this.modelAnimClips && this.modelAnimClips[key]) || {};
          const clip = clips.idle || clips.Idle_Loop;
          if (clip) { const mx = new THREE.AnimationMixer(c); mx.clipAction(clip).play(); mx.update(0.4); }
          c.updateMatrixWorld(true);
          const v = new THREE.Vector3();
          top = -Infinity;
          c.traverse((o) => {
            if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
            const pos = o.geometry.attributes.position;
            const step = Math.max(1, Math.floor(pos.count / 300));
            for (let i = 0; i < pos.count; i += step) {
              v.fromBufferAttribute(pos, i);
              if (o.isSkinnedMesh) o.boneTransform(i, v);
              v.applyMatrix4(o.matrixWorld);
              if (v.y > top) top = v.y;
            }
          });
          if (!isFinite(top)) top = t.userData.rawHeight || 0;
        } catch (e) { top = t.userData.rawHeight || 0; }
      }
      this._modelTopCache[key] = top;
      return top;
    },

    // ---- nameplates -----------------------------------------------------------
    conColor(level) {
      const d = level - this.player.level;
      if (d <= -6) return '#9aa0a6';
      if (d <= -3) return '#2ee68a';
      if (d <= 2) return '#ffe599';
      if (d <= 4) return '#ff9a2e';
      return '#ff3b5c';
    },

    createMobNameplate(m) {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 56;
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      mat.defines = { CR_GROUNDED_SPRITE: 1 };
      const sp = new THREE.Sprite(mat);
      const w = m.isBoss ? 4.2 : 2.6;
      sp.scale.set(w, w * 56 / 256, 1);
      sp.position.y = (m.desiredHeight || 2) + (m.hover || 0) + 0.55;
      sp.renderOrder = 11;
      // Small, frequently redrawn labels are uploaded into WebGL. Keeping
      // the source in CPU memory avoids a canvas-to-WebGL GPU fence per spawn.
      sp.userData = { canvas, ctx: canvas.getContext('2d', { willReadFrequently:true }), tex, lastKey: '' };
      this.drawMobNameplate(m, sp);
      return sp;
    },

    drawMobNameplate(m, sp = m.nameplateSprite) {
      if (!sp) return;
      const frac = Math.max(0, m.hp / m.maxHp);
      // A hero level-up affects the threat underline only when its colour
      // changes. Keep the other canvas textures resident across level-ups.
      const col = this.conColor(m.level);
      const key = `${Math.round(frac * 60)}|${col}|${m.dead ? 1 : 0}`;
      if (sp.userData.lastKey === key) return;
      sp.userData.lastKey = key;
      const { ctx, canvas, tex } = sp.userData;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // the level reads as a level ("Lv 1 Field Rat"), not as part of the name ("1 Field Rat")
      const lvTxt = m.isBoss ? `☠ Lv ${m.level}` : (m.isElite ? `★ Lv ${m.level}` : `Lv ${m.level}`);
      ctx.font = 'bold 19px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      const label = `${lvTxt}  ${m.name.replace(/^★ /, '')}`;
      const tw = ctx.measureText(label).width;              // long names shrink to fit the plate
      if (tw > 244) ctx.font = `bold ${Math.max(12, Math.floor(19 * 244 / tw))}px Inter, sans-serif`;
      ctx.strokeText(label, 128, 16);
      ctx.fillStyle = m.isElite || m.isBoss ? '#ffd56b' : '#ffffff';
      ctx.fillText(label, 128, 16);
      // level pip colour underline
      ctx.fillStyle = col;
      ctx.fillRect(40, 30, 176, 3);
      // hp bar
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(38, 37, 180, 13);
      ctx.fillStyle = frac > 0.5 ? '#e0453e' : (frac > 0.25 ? '#f07a2a' : '#ff2a2a');
      ctx.fillRect(40, 39, 176 * frac, 9);
      tex.needsUpdate = true;
    },

    // ---- per-frame mob visuals (hover, plates, spin) --------------------------
    updateMobVisualsPost(dt) {
      const t = this.clock.getElapsedTime();
      const px = this.player.pos.x, pz = this.player.pos.z;
      const plateTick = (this._plateAccum = (this._plateAccum || 0) + dt) > 0.12;
      if (plateTick) this._plateAccum = 0;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m.meshRoot || !m.meshRoot.visible) continue;
        if (m.glbNode && m.hover) {
          const target = m.dead ? 0 : m.hover + Math.sin(t * 2.2 + i) * 0.18;
          m._hy = (m._hy === undefined ? target : m._hy + (target - m._hy) * Math.min(1, dt * (m.dead ? 3 : 8)));
          m.glbNode.position.y = m._hy;
        }
        if (m._spinT > 0) {
          m._spinT -= dt;
          m.meshRoot.rotation.y += dt * 14;
        }
        if (m.hops && m.glbNode) this.updateMobHop(m, dt);
        if (m.nameplateSprite) {
          const d2 = dist2(px, pz, m.pos.x, m.pos.z);
          const show = !m.dead && !(m.isBoss && this._cvS) && !(m._mqFung && this._mq?.shot) && (d2 < 34 * 34 || (m.isBoss && d2 < 70 * 70));
          m.nameplateSprite.visible = show;
          if (show && plateTick) this.drawMobNameplate(m);
        }
      }
    },

    // Procedural hopping for creatures without a walk clip (frogs): driven by the
    // mob's real ground speed, so it also plays on co-op clients from snapshots.
    updateMobHop(m, dt) {
      const node = m.glbNode, root = m.meshRoot;
      const lx = m._hopLX === undefined ? m.pos.x : m._hopLX, lz = m._hopLZ === undefined ? m.pos.z : m._hopLZ;
      m._hopLX = m.pos.x; m._hopLZ = m.pos.z;
      const sp = Math.hypot(m.pos.x - lx, m.pos.z - lz) / Math.max(dt, 1e-3);
      m._hopSpd = (m._hopSpd || 0) + (Math.min(sp, 20) - (m._hopSpd || 0)) * Math.min(1, dt * 8);
      const busy = m.dead || m._windup || m.stunTimer > 0 || m.staggerTimer > 0;
      const moving = !busy && m._hopSpd > 0.6;
      let ph = m._hopPh || 0;
      if (moving) ph += dt * Math.max(1.5, Math.min(3.0, m._hopSpd / 2.0));
      else if (ph % 1 > 0.001 && !m.dead) ph = Math.min(Math.ceil(ph), ph + dt * 2.6);   // finish the current hop, then rest
      m._hopPh = ph;
      const f = ph % 1;
      const H = 0.55 * (m.desiredHeight || 1);
      const active = !m.dead && (moving || f > 0.001);
      if (!active) {                                  // resting: hand the transform back (hit bounce etc.)
        if (m._hopOn) { m._hopOn = false; node.position.y = m.hover ? node.position.y : 0; node.rotation.x = 0; if (!m._windup && root) root.scale.set(1, 1, 1); }
        return;
      }
      m._hopOn = true;
      let y = 0, sy = 1, tilt = 0;
      {
        if (f < 0.16) { const k = f / 0.16; sy = 1 - 0.22 * Math.sin(k * Math.PI * 0.5); }                 // crouch
        else if (f < 0.84) {                                                                                     // airborne arc
          const k = (f - 0.16) / 0.68;
          y = Math.sin(k * Math.PI) * H;
          sy = 1 + 0.14 * Math.sin(k * Math.PI);
          tilt = (0.5 - k) * 0.5;                                                                                // nose up on take-off, down on landing
        } else { const k = (f - 0.84) / 0.16; sy = 1 - 0.2 * Math.sin(k * Math.PI); }                         // landing squash
      }
      node.position.y = (m.hover ? node.position.y : 0) + y;
      node.rotation.x = -tilt;
      if (!m._windup && root) { const sx = 1 + (1 - sy) * 0.55; root.scale.set(sx, sy, sx); }
    },

    // =========================================================================
    // BOSS AI — phases + fixed ability rotations (learnable!)
    // =========================================================================
    updateBossAI(m, dt, target, dist, alivePlayers) {
      const def = m.bossDef;
      const st = m.bossState || (m.bossState = { phase: 0, rot: 0, cd: 2.2, cast: 0, engaged: false, resetT: 0, swing: 1.5 });
      const home = m.homePos;
      const res = { moving: false, engaged: st.engaged };
      const arenaR = m.arenaR || 24;
      let anyIn = false;
      for (let i = 0; i < alivePlayers.length; i++) {
        const p = alivePlayers[i];
        if (dist2(p.pos.x, p.pos.z, home.x, home.z) < (arenaR + 16) ** 2) { anyIn = true; break; }
        // still trading blows at the leash edge (a solo archer kiting backwards): not a retreat
        if (st.engaged && dist2(p.pos.x, p.pos.z, m.pos.x, m.pos.z) < 28 * 28) { anyIn = true; break; }
      }
      if (!st.engaged) {
        if ((dist < 20 && anyIn) || m.hp < m.maxHp) {
          st.engaged = true; st.cd = 2.0; st.rot = 0;
          this.broadcastBossEvent(m, 'engage', {});
          this.onBossEngaged(m);
        } else {
          if (m.attackAnimTimer <= 0) this.playEntityAnim(m, 'Idle_Loop');
          return res;
        }
      }
      res.engaged = true;
      if (!anyIn) {
        st.resetT += dt;
        if (st.resetT > 5) {
          st.engaged = false; st.phase = 0; st.rot = 0; st.resetT = 0; m.enraged = false;
          m.hp = m.maxHp;
          m.pos.copy(home);
          this.broadcastBossEvent(m, 'reset', {});
          this.addChatMessage(m.name, `${m.name} returns to its lair, fully restored.`, 'sys-boss');
          return { moving: false, engaged: false };
        }
      } else st.resetT = 0;

      // Phase transitions
      const phases = def.phases;
      const frac = m.hp / m.maxHp;
      while (st.phase + 1 < phases.length && frac <= phases[st.phase + 1].hp) {
        st.phase++; st.rot = 0; st.cd = 1.4; st.cast = 0;
        this.broadcastBossEvent(m, 'phase', { phase: st.phase });
        this.onBossPhase(m, st.phase);
      }
      const ph = phases[st.phase];

      if (m._dash) {
        const d = m._dash;
        d.t += dt;
        const k = Math.min(1, d.t / d.dur);
        m.pos.x = d.fx + (d.tx - d.fx) * k;
        m.pos.z = d.fz + (d.tz - d.fz) * k;
        if (k >= 1) m._dash = null;
        this.playEntityAnim(m, 'Jog_Fwd_Loop');
        return { moving: true, engaged: true };
      }
      if (st.cast > 0) {
        st.cast -= dt;
        return res;
      }
      st.cd -= dt;
      const toX = target.pos.x - m.pos.x, toZ = target.pos.z - m.pos.z;
      m.yaw = Math.atan2(toX, toZ);
      if (st.cd <= 0 && dist < 36) {
        let key = ph.rotation[st.rot % ph.rotation.length];
        st.rot++;
        if (key === 'summon') {
          // never let adds pile up: if the last wave is still alive, slam instead
          const liveAdds = this.monsters.filter(o => o.isAdd && !o.dead && dist2(o.pos.x, o.pos.z, m.pos.x, m.pos.z) < 60 * 60).length;
          if (liveAdds >= 3) key = 'slam';
        }
        const params = this.buildBossParams(m, key, target, alivePlayers);
        const ab = M.ABILITIES[key];
        const wind = ab.windup * (m.enraged ? 0.82 : 1);
        this.castBossAbility(m, key, params, false);
        st.cast = wind + (key === 'spin' ? ab.duration : 0.5) + (key === 'quake' ? ab.rings * ab.gap : 0);
        st.cd = ph.gap * (m.enraged ? 0.85 : 1);
        return res;
      }
      // Chase + basic swipes between abilities
      const reach = 2.4 + (m.desiredHeight || 4) * 0.35;
      const fromHome = Math.hypot(m.pos.x - home.x, m.pos.z - home.z);
      if (dist > reach && fromHome < arenaR + 6) {
        const inv = 1 / (dist || 1);
        m.pos.x += toX * inv * m.speed * dt;
        m.pos.z += toZ * inv * m.speed * dt;
        this.playEntityAnim(m, 'Jog_Fwd_Loop');
        res.moving = true;
      } else if (fromHome >= arenaR + 6) {
        const hx = home.x - m.pos.x, hz = home.z - m.pos.z;
        const hl = Math.hypot(hx, hz) || 1;
        m.pos.x += hx / hl * m.speed * dt;
        m.pos.z += hz / hl * m.speed * dt;
        res.moving = true;
      } else {
        st.swing -= dt;
        if (st.swing <= 0) {
          st.swing = m.enraged ? 1.6 : 2.2;
          this.castBossAbility(m, 'swipe', { yaw: m.yaw }, false);
        } else if (m.attackAnimTimer <= 0) this.playEntityAnim(m, 'Idle_Loop');
      }
      return res;
    },

    buildBossParams(m, key, target, alivePlayers) {
      const p = { yaw: Number(m.yaw.toFixed(3)), tx: +target.pos.x.toFixed(2), tz: +target.pos.z.toFixed(2) };
      const ab = M.ABILITIES[key];
      if (key === 'meteors') {
        p.pts = [];
        alivePlayers.forEach((pl) => {
          if (dist2(pl.pos.x, pl.pos.z, m.pos.x, m.pos.z) < 45 * 45) p.pts.push([+pl.pos.x.toFixed(2), +pl.pos.z.toFixed(2)]);
        });
        const extra = ab.extra + (m.isWorldBoss ? 4 : 0) + (m.enraged ? 2 : 0);
        for (let k = 0; k < extra; k++) {
          const a = Math.random() * 6.28, r = 4 + Math.random() * 14;
          p.pts.push([+(m.pos.x + Math.cos(a) * r).toFixed(2), +(m.pos.z + Math.sin(a) * r).toFixed(2)]);
        }
      } else if (key === 'barrage') {
        p.a0 = +(Math.random() * 6.28).toFixed(3);
      } else if (key === 'summon') {
        const type = m.bossDef.adds || 'meadow_slime';
        const n = ab.count + (m.isWorldBoss ? 2 : 0);
        p.adds = [];
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 6.28 + Math.random();
          const x = Math.round(m.pos.x + Math.cos(a) * 7), z = Math.round(m.pos.z + Math.sin(a) * 7);
          p.adds.push(`add~${type}~${Math.max(1, m.level - 2)}~${++this._addSerial}~${x}~${z}`);
        }
      }
      return p;
    },

    broadcastBossEvent(m, ev, data) {
      if (this.remotePeers.size === 0) return;
      this.broadcastGameEvent('boss_cast', Object.assign({ hostId: this.playerToken, mobId: m.id, key: '@' + ev }, data));
    },

    castBossAbility(m, key, params, fromNet) {
      if (!fromNet && this.remotePeers.size > 0) {
        this.broadcastGameEvent('boss_cast', { hostId: this.playerToken, mobId: m.id, key, params });
      }
      this.runBossAbility(m, key, params);
    },

    onBossCastEvent(payload) {
      if (!payload || payload.hostId === this.playerToken) return;
      const m = this.getMobById(payload.mobId);
      if (!m || m.dead) return;
      const key = payload.key || '';
      if (key[0] === '@') {
        const ev = key.slice(1);
        m.bossState = m.bossState || { phase: 0 };
        if (ev === 'phase') { m.bossState.phase = payload.phase; this.onBossPhase(m, payload.phase); }
        else if (ev === 'engage') this.onBossEngaged(m);
        else if (ev === 'reset') { m.enraged = false; m.bossState.phase = 0; }
        return;
      }
      this.runBossAbility(m, key, payload.params || {});
    },

    onBossEngaged(m) {
      this.audio?.prepareSfx?.('omens');
      const def = m.bossDef;
      if (!def) return;
      this._bossEngagedAt = this._bossEngagedAt || {};
      if (this._bossEngagedAt[m.id]) return;
      this._bossEngagedAt[m.id] = true;
      this.addChatMessage(m.name, `☠️ ${m.name}, ${def.title}, engages! Learn its pattern — watch the cast bar.`, 'sys-boss');
      if (m.desiredHeight > 4) this.screenShake = Math.max(this.screenShake, 0.4);
      this.spawnShockwaveRing(m.pos, 12, 0xff3b5c, 0.6);
    },

    bossTheme(m) {
      const k = (m && (m.typeKey || (m.bossDef && m.bossDef.type))) || '';
      const THEMES = {
        big_mushroomking: { main: 0x38e882, accent: 0xc6ff4a, core: 0xf4ffd8 },
        big_monkroose:    { main: 0xff5a22, accent: 0xffb347, core: 0xfff0d0 },
        puglin_chief:     { main: 0xff421a, accent: 0xff9e2c, core: 0xffe8b0 },
        skullcrusher:     { main: 0xff7a2a, accent: 0xffe066, core: 0xfff8d8 },
        ember_wyrm:       { main: 0xff3b14, accent: 0xffa82a, core: 0xfff0b8 },
        yeti_brute:       { main: 0x4cd4ff, accent: 0xa8ecff, core: 0xf0fcff },
        storm_sovereign:  { main: 0x38c8ff, accent: 0x90f0ff, core: 0xf2fbff },
        cyclops:          { main: 0x7c5cff, accent: 0x38e8ff, core: 0xedf6ff },
        azure_hellion:    { main: 0x268aff, accent: 0x7fe8ff, core: 0xebf8ff },
        leviathan:        { main: 0x9b44ff, accent: 0x38d8ff, core: 0xf2e4ff },
        malakor:          { main: 0xc84bff, accent: 0xffd56b, core: 0xfff6dc }
      };
      const base = THEMES[k] || { main: 0xff3b5c, accent: 0xff9a3c, core: 0xffe8cc };
      if (m && m.enraged) return { main: 0xff2442, accent: base.main, core: 0xffe8d0 };
      return base;
    },

    onBossPhase(m, phaseIdx) {
      const def = m.bossDef;
      const ph = def && def.phases[phaseIdx];
      if (!ph) return;
      if (ph.enrage) m.enraged = true;
      const T = this.bossTheme(m);
      const say = ph.say || 'grows furious!';
      this.addChatMessage(m.name, `🔥 Phase ${phaseIdx + 1}: "${say}"${ph.enrage ? ' — ENRAGED!' : ''}`, 'sys-boss');
      this.spawnFloatingText(m.pos.clone().add(new THREE.Vector3(0, m.desiredHeight || 3, 0)), ph.enrage ? 'ENRAGED!' : `PHASE ${phaseIdx + 1}`, '#ff3b5c', 26);
      this.spawnShockwaveRing(m.pos, 14, ph.enrage ? 0xff2a2a : T.main, 0.7);
      if (this.vfxRune) this.vfxRune(m.pos, 9.5, T.main, T.core, 1.4);
      if (this.spawnSkyMagicCircles) this.spawnSkyMagicCircles(m.pos, { color: T.main, accent: T.core, layers: 2, radius: 9, dur: 2.2, isBoss: true });
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(m.pos.x, 1.8, m.pos.z), 6.2, T.main, T.core, 0.34);
      if (this.vfxLight) this.vfxLight(m.pos, 16, T.main, 1.8, 0.65);
      this.screenShake = Math.max(this.screenShake, 0.5);
      this.audio.playSpell('ult');
      if (ph.enrage && m.materials) {
        m.materials.forEach((mat) => { if (mat.emissive) { mat.emissive.setHex(0x8a1010); mat.emissiveIntensity = 0.9; } });
      }
    },

    // ---- ability execution (runs on host AND clients; each client damages itself)
    bossHit(m, mult, label) {
      if (this.player.dodgeTimer > 0) { this.spawnFloatingText(this.player.pos, 'EVADED!', '#38e8ff', 15); return; }
      const solo = this.soloBossDamageMult(m);
      let dmg = Math.round(m.dmg * mult * (m.enraged ? 1.25 : 1) * solo);
      if (solo < 1) dmg = this.capSoloBossHit(dmg, m.level);
      this.damagePlayer(dmg, `${m.name}: ${label}`, m.level);
    },

    // Alone against a world boss at (or near) its level, no single hit takes more than ~a third
    // of your health: a missed telegraph hurts, but it is never an instant death. Heroes who are
    // badly out-levelled still feel the full weight.
    capSoloBossHit(dmg, L) {
      const p = this.player;
      if (!p || !p.maxHp || typeof this.mitigation !== 'function') return dmg;
      const diff = (L || p.level) - p.level;
      if (diff > 2) return dmg;
      const k = (1 - this.mitigation(L || p.level)) * (diff > 0 ? 1 + diff * 0.12 + diff * diff * 0.01 : Math.max(0.6, 1 + diff * 0.04));
      return Math.min(dmg, Math.round(p.maxHp * 0.34 / Math.max(0.05, k)));
    },

    // World bosses are balanced for a party. Fighting one alone (no other hero near the fight),
    // its hits land 30% softer so a careful solo hunter can still bring it down. Each client
    // computes hits on its own hero, so a party still gets the full weight.
    soloBossDamageMult(m) {
      if (!m || !m.isWorldBoss) return 1;
      const R = (m.arenaR || 32) + 30;
      let others = 0;
      if (this.remotePeers) this.remotePeers.forEach((p) => {
        if (p && p.pos && !p.dead && !(p.hp <= 0) && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < R) others++;
      });
      return others ? 1 : 0.7;
    },

    runBossAbility(m, key, params) {
      const ab = key === 'swipe' ? { shape: 'cone', radius: 4.5 + (m.desiredHeight || 4) * 0.35, arc: 1.7, windup: 0.75, mult: 1.0 } : M.ABILITIES[key];
      if (!ab) return;
      const def = m.bossDef || {};
      const castName = key === 'swipe' ? '' : ((def.names && def.names[key]) || key.charAt(0).toUpperCase() + key.slice(1));
      const wind = ab.windup * (m.enraged ? 0.82 : 1);
      if (typeof params.yaw === 'number') { m.yaw = params.yaw; m.targetYaw = params.yaw; }
      m.attackAnimTimer = Math.max(m.attackAnimTimer || 0, wind + 0.4);
      this.playEntityAnim(m, key === 'swipe' || key === 'cleave' ? 'Sword_Attack' : (key === 'summon' || key === 'nova' ? 'Taunt' : 'Sword_Heavy_Combo'), true);
      if (castName) this.showBossCast(m, castName, ab.hint, wind, { interruptible: wind >= 1.1 && key !== 'swipe' });
      const ox = m.pos.x, oz = m.pos.z;
      const yaw = m.yaw;
      const T = this.bossTheme(m);
      const spores = m.modelKey === 'sf/mycelord';
      const warnCol = m.enraged ? 0xff2442 : 0xff3b5c;
      if (!spores && wind >= 1.35 && key !== 'swipe' && this.spawnSkyMagicCircles) {
        this.spawnSkyMagicCircles(m.pos, { color: warnCol, accent: T.core, layers: 2, radius: Math.min(11, (ab.radius || 7) * 0.9), dur: wind + 0.35, isBoss: true });
      }
      const soundImpact = this.audio?.startBossSound?.(m, key, params);
      switch (ab.shape) {
        case 'cone': {
          this.spawnBossTelegraph('cone', { x: ox, z: oz, radius: ab.radius, arc: ab.arc, yaw, spores }, wind, warnCol, () => {
            soundImpact?.();
            const dx = this.player.pos.x - ox, dz = this.player.pos.z - oz;
            const d = Math.hypot(dx, dz);
            let diff = Math.atan2(dx, dz) - yaw;
            while (diff > Math.PI) diff -= 2 * Math.PI;
            while (diff < -Math.PI) diff += 2 * Math.PI;
            const origin = new THREE.Vector3(ox, 0, oz);
            const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
            if (this.vfxArc) {
              this.vfxArc(new THREE.Vector3(ox, 1.05, oz), yaw, ab.radius * 0.96, T.main, T.core, { arc: ab.arc, tilt: 0.14, r0: 0.28, dur: 0.36 });
              this.vfxArc(new THREE.Vector3(ox, 1.32, oz), yaw, ab.radius * 0.88, T.accent, T.core, { arc: ab.arc * 0.92, tilt: -0.18, dir: -1, r0: 0.34, dur: 0.32 });
            } else {
              this.spawnSlashArc(origin, yaw, ab.radius, T.main, 0, true);
            }
            if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(ox + fwd.x * 1.4, 1.2, oz + fwd.z * 1.4), ab.radius * 0.55, T.main, T.core, 0.24);
            if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(ox + fwd.x * 1.2, 1.0, oz + fwd.z * 1.2), 34, { dir: fwd, cone: Math.cos(ab.arc * 0.5), cols: [T.core, T.accent, T.main], speed: [8, 19], life: [0.22, 0.52], grav: 6, width: 0.06 });
            if (this.vfxLight) this.vfxLight(origin, ab.radius * 1.3, T.main, 1.4, 0.35);
            if (d <= ab.radius && Math.abs(diff) <= ab.arc / 2) this.bossHit(m, ab.mult, castName || 'Swipe');
          });
          break;
        }
        case 'circle': {
          this.spawnBossTelegraph('circle', { x: ox, z: oz, radius: ab.radius, spores }, wind, warnCol, () => {
            soundImpact?.();
            const c = new THREE.Vector3(ox, 0, oz);
            if (!spores && this.spawnShockPillars) this.spawnShockPillars(c, Math.min(9, Math.max(5, Math.round(ab.radius * 0.8))), ab.radius * 0.72, T.main, T.accent);
            if (this.vfxShock) this.vfxShock(c, ab.radius * 1.05, Math.max(1.8, ab.radius * 0.32), T.main, T.core, { r0: ab.radius * 0.18, dur: 0.5 });
            if (this.vfxRune) this.vfxRune(c, ab.radius * 0.98, T.accent, T.core, 0.9);
            if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(ox, 1.2, oz), ab.radius * 0.78, T.main, T.core, 0.28);
            if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(ox, 0.5, oz), 44, { cols: [T.core, T.accent, T.main], speed: [7, 18], life: [0.3, 0.7], grav: 11, width: 0.065, jitter: ab.radius * 0.35 });
            if (this.vfxLight) this.vfxLight(c, ab.radius * 1.6, T.main, 1.7, 0.55);
            if (spores) this.sporeBloom(c,ab.radius,T,true);
            else this.spawnVFXFlipbook('explosion', c, ab.radius * 1.25, 0.55, T.main, true);
            this.spawnShockwaveRing(c, ab.radius, T.accent, 0.42);
            this.screenShake = Math.max(this.screenShake, 0.45);
            if (Math.hypot(this.player.pos.x - ox, this.player.pos.z - oz) <= ab.radius) this.bossHit(m, ab.mult, castName);
          });
          break;
        }
        case 'donut': {
          this.spawnBossTelegraph('donut', { x: ox, z: oz, inner: ab.inner, radius: ab.radius }, wind, 0xc84bff, () => {
            soundImpact?.();
            const c = new THREE.Vector3(ox, 0, oz);
            if (this.spawnBossDonutBlast) this.spawnBossDonutBlast(c, ab.inner, ab.radius, T);
            if (this.vfxRune) this.vfxRune(c, ab.radius * 0.96, T.main, T.core, 1.0);
            if (this.vfxLight) this.vfxLight(c, ab.radius * 1.5, T.main, 1.6, 0.65);
            this.spawnShockwaveRing(c, ab.radius, T.accent, 0.6);
            this.screenShake = Math.max(this.screenShake, 0.5);
            const d = Math.hypot(this.player.pos.x - ox, this.player.pos.z - oz);
            if (d > ab.inner && d <= ab.radius) this.bossHit(m, ab.mult, castName);
          });
          break;
        }
        case 'line': {
          const tx = params.tx, tz = params.tz;
          const dir = Math.atan2(tx - ox, tz - oz);
          m.yaw = dir;
          this.spawnBossTelegraph('line', { x: ox, z: oz, width: ab.width, length: ab.length, yaw: dir }, wind, warnCol, () => {
            soundImpact?.();
            const ex = ox + Math.sin(dir) * (ab.length - 2), ez = oz + Math.cos(dir) * (ab.length - 2);
            if (this.isRoomHost || this.remotePeers.size === 0) m._dash = { fx: ox, fz: oz, tx: ex, tz: ez, t: 0, dur: 0.38 };
            const dx = this.player.pos.x - ox, dz = this.player.pos.z - oz;
            const along = dx * Math.sin(dir) + dz * Math.cos(dir);
            const side = dx * Math.cos(dir) - dz * Math.sin(dir);
            const dest = new THREE.Vector3(ex, 0, ez);
            if (this.vfxRibbon) {
              this.vfxRibbon(m, T.main, T.core, { from: new THREE.Vector3(ox, 0, oz), to: dest, lo: 0.25, hi: Math.min(3.2, (m.desiredHeight || 4) * 0.65), fadeDur: 0.45 });
            }
            if (this.vfxShock) this.vfxShock(dest, Math.max(3.6, ab.width * 1.15), 1.8, T.main, T.core, { r0: 0.5, dur: 0.45 });
            if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(ex, 1.1, ez), 4.2, T.main, T.core, 0.26);
            if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(ex, 0.7, ez), 28, { dir: new THREE.Vector3(Math.sin(dir), 0.25, Math.cos(dir)).normalize(), cone: 0.3, cols: [T.core, T.accent, T.main], speed: [8, 17], life: [0.25, 0.55], grav: 8, width: 0.055 });
            if (this.vfxLight) this.vfxLight(dest, 10, T.main, 1.5, 0.45);
            this.spawnShockwaveRing(dest, 4.2, T.main, 0.35);
            if (along >= -1 && along <= ab.length && Math.abs(side) <= ab.width / 2) this.bossHit(m, ab.mult, castName);
          });
          break;
        }
        case 'meteors': {
          const flight = Math.min(0.45, wind * 0.48);
          let struck = false;   // overlapping circles of one volley hit a hero once, not once per circle
          (params.pts || []).forEach((pt) => {
            const c = new THREE.Vector3(pt[0], 0, pt[1]);
            if (spores) {
              // Advance from the same wind-up as the damage circle. Falling pods
              // cannot outlive the impact by a frame on a slow machine.
              this.spawnSporePod(c, ab.radius, wind, T);
            } else if (this.spawnBossMeteor) {
              if (this.vfxLater) this.vfxLater(Math.max(0, wind - flight), () => this.spawnBossMeteor(c, ab.radius, flight, T));
              else this.spawnBossMeteor(c, ab.radius, flight, T);
            }
            this.spawnBossTelegraph('circle', { x: pt[0], z: pt[1], radius: ab.radius, spores }, wind, spores ? warnCol : 0xff8a2a, () => {
              soundImpact?.(c);
              if (this.vfxShock) this.vfxShock(c, ab.radius * 1.15, 2.1, T.main, T.core, { r0: 0.4, dur: 0.44 });
              if (!spores && this.vfxPillar) this.vfxPillar(c, 7.5, Math.max(0.45, ab.radius * 0.22), T.main, T.core, 0);
              if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(pt[0], 1.1, pt[1]), ab.radius * 0.9, T.accent, T.core, 0.28);
              if (!spores && this.vfxSparks) this.vfxSparks(new THREE.Vector3(pt[0], 0.4, pt[1]), 34, { cols: [T.core, T.accent, T.main], speed: [8, 19], life: [0.3, 0.72], grav: 12, width: 0.06, jitter: ab.radius * 0.3 });
              if (this.vfxLight) this.vfxLight(c, ab.radius * 2.2, T.accent, 1.8, 0.55);
              if (spores) this.sporeBloom(c,ab.radius,T,false);
              else this.spawnVFXFlipbook('explosion', c, ab.radius * 1.35, 0.5, T.accent, true);
              this.spawnShockwaveRing(c, ab.radius, T.accent, 0.34);
              this.screenShake = Math.max(this.screenShake, 0.35);
              if (!struck && Math.hypot(this.player.pos.x - pt[0], this.player.pos.z - pt[1]) <= ab.radius) { struck = true; this.bossHit(m, ab.mult, castName); }
            });
          });
          break;
        }
        case 'rings': {
          this.spawnBossTelegraph('circle', { x: ox, z: oz, radius: 3.5 }, wind, T.accent, () => {
            soundImpact?.();
            const c = new THREE.Vector3(ox, 0, oz);
            if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(ox, 1.2, oz), 4.6, T.accent, T.core, 0.3);
            if (this.vfxLight) this.vfxLight(c, 12, T.accent, 1.4, 0.5);
            for (let k = 0; k < ab.rings; k++) {
              this.bossFx.push({ kind: 'ring', x: ox, z: oz, r: 1.5, speed: ab.speed, reach: ab.reach, delay: k * ab.gap, hit: false, m, mult: ab.mult, label: castName, mesh: null, theme: T, sparkT: 0 });
            }
            this.screenShake = Math.max(this.screenShake, 0.4);
          });
          break;
        }
        case 'barrage': {
          const n = ab.bolts + (m.isWorldBoss ? 6 : 0);
          const a0 = params.a0 || 0;
          const lines = [];
          for (let k = 0; k < n; k++) lines.push(a0 + (k / n) * Math.PI * 2);
          this.spawnBossTelegraph('rays', { x: ox, z: oz, angles: lines, length: 22 }, wind, warnCol, () => {
            soundImpact?.();
            const c = new THREE.Vector3(ox, 1.1, oz);
            if (this.vfxFlash) this.vfxFlash(c, 4.4, T.main, T.core, 0.28);
            if (this.vfxShock) this.vfxShock(new THREE.Vector3(ox, 0, oz), 4.2, 1.3, T.main, T.core, { r0: 0.6, dur: 0.36 });
            if (this.vfxLight) this.vfxLight(c, 11, T.main, 1.5, 0.4);
            const volley = { hits: 0 };   // point-blank, a hero can't stand in more than two bolts of one volley
            lines.forEach((a) => {
              const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
              this.spawnProjectile(new THREE.Vector3(ox, 1.1, oz), dir, ab.speed, Math.round(m.dmg * ab.mult * (m.enraged ? 1.25 : 1) * this.soloBossDamageMult(m)), T.main, false, false, { life: 1.9, srcLevel: m.level, trailColor: T.accent });
              const pr = this.projectiles && this.projectiles[this.projectiles.length - 1];
              if (pr) pr.volley = volley;
            });
          });
          break;
        }
        case 'spin': {
          this.spawnBossTelegraph('circle', { x: ox, z: oz, radius: ab.radius }, wind, warnCol, () => {
            soundImpact?.();
            m._spinT = ab.duration;
            if (this.spawnWhirlwindTornado) this.spawnWhirlwindTornado(m, ab.duration);
            const ticks = Math.floor(ab.duration / ab.tick);
            for (let k = 0; k < ticks; k++) {
              this.bossFx.push({ kind: 'pulse', delay: k * ab.tick, m, radius: ab.radius, mult: ab.mult, label: castName, theme: T });
            }
          });
          break;
        }
        case 'summon': {
          (params.adds || []).forEach((id) => {
            const mm = /~(-?\d+)~(-?\d+)$/.exec(id);
            if (!mm) return;
            const x = +mm[1], z = +mm[2];
            this.spawnBossTelegraph('circle', { x, z, radius: 1.8 }, wind, 0xb266ff, () => {
              soundImpact?.({ x, z });
              const pt = new THREE.Vector3(x, 0, z);
              this.spawnVFXFlipbook('vortex', pt, 3.5, 0.55, T.main, true);
              if (this.vfxRune) this.vfxRune(pt, 2.2, T.main, T.core, 0.9);
              if (this.vfxPillar) this.vfxPillar(pt, 5.5, 0.5, T.accent, T.core, 0);
              if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(x, 1.0, z), 2.8, T.main, T.core, 0.25);
              if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(x, 0.4, z), 18, { cols: [T.core, T.main, T.accent], speed: [3, 9], life: [0.35, 0.75], grav: -3, width: 0.05 });
              if (this.isRoomHost || this.remotePeers.size === 0) {
                const add = this.getMobById(id);
                if (add) { add.aggroTimer = 10; add.isAdd = true; }
              }
            });
          });
          break;
        }
      }
    },

    // ---- donut wave + blazing meteor projectiles ---------------------------------
    spawnBossDonutBlast(pos, inner, outer, theme) {
      const T = theme || { main: 0xc84bff, accent: 0x38e8ff, core: 0xffffff };
      if (!this._donutBlastGeo) {
        this._donutBlastGeo = new THREE.PlaneGeometry(2, 2, 20, 20);
        this._donutBlastGeo.rotateX(-Math.PI / 2);
        this._donutBlastGeo.userData.shared = true;
      }
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uT: { value: 0 },
          uInner: { value: Math.max(0.05, inner / Math.max(0.1, outer)) },
          uColor: { value: new THREE.Color(T.main) },
          uAccent: { value: new THREE.Color(T.accent) }
        },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uT; uniform float uInner; uniform vec3 uColor; uniform vec3 uAccent;
          varying vec2 vL;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            float r = length(vL);
            if (r > 1.0 || r < uInner * 0.92) discard;
            float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
            float n = vn(vec2(ang * 7.0 + uT * 6.0, r * 10.0 - uT * 8.0));
            float innerMask = smoothstep(uInner * 0.94, min(0.98, uInner + 0.07), r);
            float outerMask = smoothstep(1.0, 0.88, r);
            float band = innerMask * outerMask;
            float crest = smoothstep(0.045, 0.0, abs(r - uInner)) + smoothstep(0.05, 0.0, abs(r - 0.94));
            float fade = (1.0 - smoothstep(0.32, 1.0, uT));
            float e = (band * (0.45 + 0.75 * n) + crest * 0.85) * fade;
            vec3 c = mix(uColor, uAccent, n * 0.65) * e * 1.7 + vec3(1.0) * crest * fade * 0.55;
            gl_FragColor = vec4(min(c, vec3(2.8)), clamp(e, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this._donutBlastGeo, mat);
      mesh.position.set(pos.x, 0.14, pos.z);
      mesh.scale.setScalar(outer);
      mesh.renderOrder = 12;
      this.scene.add(mesh);
      this.bossFx.push({ kind: 'donutBlast', mesh, mat, t: 0, dur: 0.78 });
      const midR = (inner + outer) * 0.5;
      const nPillars = (this.gfxQuality === 'low' || this._ultraLow) ? 4 : 8;
      for (let i = 0; i < nPillars; i++) {
        const a = (i / nPillars) * Math.PI * 2;
        const px = pos.x + Math.cos(a) * midR, pz = pos.z + Math.sin(a) * midR;
        if (this.vfxPillar) this.vfxPillar(new THREE.Vector3(px, 0, pz), 4.8, Math.max(0.35, (outer - inner) * 0.16), T.main, T.core, i * 0.025);
        if (this.vfxSparks && !this._ultraLow) this.vfxSparks(new THREE.Vector3(px, 0.6, pz), 8, { cols: [T.core, T.main, T.accent], speed: [5, 13], life: [0.25, 0.55], grav: 8, width: 0.05 });
      }
    },

    // Fungaron's spore pods share geometry and one material across volleys.
    makeSporePod() {
      if (!this._podGeo) {
        this._podGeo = new THREE.SphereGeometry(1,16,10);
        this._podGeo.userData.shared = true;
        this._podMat = new THREE.ShaderMaterial({
          vertexShader: `
            #include <common>
            varying vec3 vPod;
            void main(){
              vPod = position;
              vec3 transformed = position;
              transformed.xz *= .74 + .24 * position.y;
              #include <project_vertex>
            }`,
          fragmentShader: `
            varying vec3 vPod;
            void main(){
              float a = atan(vPod.z,vPod.x+.00001);
              float rib = pow(.5+.5*cos(8.0*a+vPod.y*2.7),5.0);
              float vein = pow(.5+.5*cos(19.0*vPod.y+4.0*sin(a*4.0)),5.0);
              float tip = smoothstep(.58,1.0,abs(vPod.y));
              vec3 shell = mix(vec3(.016,.045,.054),vec3(.04,.45,.31), .5+.5*vPod.y);
              gl_FragColor = vec4(shell + vec3(.54,1.36,.51)*(rib+.27*vein+tip),1.);
            }`
        });
      }
      return new THREE.Mesh(this._podGeo,this._podMat);
    },

    spawnSporePod(pos, radius, wind, theme) {
      if (this._ultraLow || this.gfxQuality === 'low') return;
      const mesh = this.makeSporePod();
      mesh.scale.setScalar(Math.min(.78,radius*.24));
      mesh.position.copy(pos); mesh.position.y = 8;
      this.scene.add(mesh);
      this.bossFx.push({kind:'pod',mesh,theme,t:0,dur:wind,sparkT:0});
    },

    sporeBloom(pos,radius,theme,stomp) {
      if (this._ultraLow || !this.vfxSparks) return;
      const n = this.gfxQuality === 'low' ? 3 : stomp ? 10 : 5;
      const p = new THREE.Vector3();
      for (let i=0; i<n; i++) {
        const a = i*6.2831853/n, r = radius*(.52+.25*Math.sin(i*4.7));
        p.set(pos.x+r*Math.sin(a),.23,pos.z+r*Math.cos(a));
        this.vfxSparks(p,stomp ? 5 : 4,{cols:[theme.accent,theme.main,theme.core],
          speed:[.55,2.5],life:[.42,1.1],grav:-1.35,drag:2,width:.074,jitter:.48});
      }
    },

    spawnBossMeteor(targetPos, radius, flightDur, theme) {
      const T = theme || { main: 0xff5a1a, accent: 0xffd56b, core: 0xffffff };
      if (!this._meteorGeo) {
        const g = new THREE.OctahedronGeometry(0.85, 1);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const jag = 0.78 + 0.36 * Math.abs(Math.sin(x * 7.3 + y * 5.1 + z * 9.7));
          pos.setXYZ(i, x * jag, y * jag * 1.15, z * jag);
        }
        g.computeVertexNormals();
        g.userData.shared = true;
        this._meteorGeo = g;
      }
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(T.main) }, uCore: { value: new THREE.Color(T.accent) } },
        vertexShader: `
          #include <common>
          varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
          void main() {
            vLocal = position;
            vec3 transformed = position;
            #include <project_vertex>
            vec3 nn = normalMatrix * normal;
            float nl = length(nn);
            vN = nl > 1e-4 ? nn / nl : vec3(0.0, 1.0, 0.0);
            vV = -mvPosition.xyz;
          }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uColor; uniform vec3 uCore;
          varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
          void main() {
            vec3 nN = vN / max(length(vN), 1e-4);
            vec3 nV = vV / max(length(vV), 1e-4);
            float ndv = min(1.0, abs(dot(nN, nV)));
            float fres = pow(max(1e-4, 1.0 - ndv), 1.6);
            float crack = smoothstep(0.25, 0.85, sin(vLocal.x * 9.0 + uTime * 7.0) * sin(vLocal.y * 9.0 - uTime * 5.0));
            vec3 c = mix(vec3(0.16, 0.07, 0.05), uColor * 1.6, crack) + uCore * (fres * 1.35 + crack * 0.5);
            gl_FragColor = vec4(min(c, vec3(2.8)), 1.0);
          }`
      });
      const mesh = new THREE.Mesh(this._meteorGeo, mat);
      const scale = Math.max(0.65, Math.min(1.6, radius * 0.28));
      mesh.scale.setScalar(scale);
      mesh.renderOrder = 14;
      const start = new THREE.Vector3(targetPos.x - 8, 21, targetPos.z - 6);
      mesh.position.copy(start);
      this.scene.add(mesh);
      this.bossFx.push({ kind: 'meteor', start, target: targetPos.clone(), t: 0, dur: Math.max(0.22, flightDur), theme: T, mesh, mat, sparkT: 0 });
    },

    // ---- telegraph meshes --------------------------------------------------------
    // Shared by the load-screen shader pass and live warning pool.
    makeTelegraphMaterial() {
      return new THREE.ShaderMaterial({
          defines: { GROUND_TOP: 1 }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
          uniforms: {
            uProgress: { value: 0 },
            uFlash: { value: 0 },
            uAlpha: { value: 0 },
            uTime: { value: 0 },
            uShape: { value: 0 }, uSpore: { value: 0 },
            uColor: { value: new THREE.Color() },
            uSafeColor: { value: new THREE.Color(0x2ee68a) },
            uParam: { value: new THREE.Vector4() }
          },
          vertexShader: `
            #include <common>
            varying vec2 vL;
            void main() {
              vL = position.xz;
              vec3 transformed = position;
              #include <project_vertex>
            }`,
          fragmentShader: `
            uniform float uProgress; uniform float uFlash; uniform float uAlpha; uniform float uTime; uniform float uShape; uniform float uSpore;
            uniform vec3 uColor; uniform vec3 uSafeColor; uniform vec4 uParam;
            varying vec2 vL;
            void main() {
              float prog = clamp(uProgress, 0.0, 1.0);
              float baseA = 0.0, rimA = 0.0, sweepA = 0.0, safeA = 0.0;
              if (uShape < 0.5) {
                float r = length(vL);
                if (r > 1.0) discard;
                float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
                float rim = (1.0-smoothstep(0.0, 0.055, abs(r - 0.965)));
                float tick = smoothstep(.68,.86,cos(ang*16.0));
                float dash = tick * (1.0-smoothstep(.012,.034,abs(r-.855)));
                float fillMask = step(r, prog);
                float wave = (1.0-smoothstep(0.0, 0.05, abs(r - prog))) * step(0.02, prog);
                baseA = 0.14;
                sweepA = fillMask * 0.24 + wave * 0.55;
                rimA = rim * 0.92 + dash * 0.55;
              } else if (uShape < 1.5) {
                float r = length(vL);
                if (r > 1.0) discard;
                float innerR = uParam.x;
                if (r < innerR) {
                  float safeRim = (1.0-smoothstep(0.0, 0.045, abs(r - innerR * 0.95)));
                  safeA = 0.16 + safeRim * 0.78;
                } else {
                  float outerRim = (1.0-smoothstep(0.0, 0.045, abs(r - 0.97)));
                  float innerRim = (1.0-smoothstep(0.0, 0.04, abs(r - innerR)));
                  float shrinkR = mix(0.98, innerR, prog);
                  float wave = (1.0-smoothstep(0.0, 0.055, abs(r - shrinkR)));
                  float fill = step(shrinkR, r) * 0.26;
                  baseA = 0.16;
                  sweepA = fill + wave * 0.6;
                  rimA = outerRim * 0.92 + innerRim * 0.7;
                }
              } else if (uShape < 2.5) {
                float r = length(vL);
                if (r > 1.0) discard;
                float ang = atan(vL.x, max(abs(vL.y), 1e-4) * (vL.y >= 0.0 ? 1.0 : -1.0));
                float halfA = uParam.y;
                if (abs(ang) > halfA) discard;
                float outerRim = (1.0-smoothstep(0.0, 0.055, abs(r - 0.965)));
                float sideDist = (halfA - abs(ang)) * max(r, 0.08);
                float sideRim = 1.0 - smoothstep(0.015, 0.055, sideDist);
                float fill = step(r, prog) * 0.28;
                float wave = (1.0-smoothstep(0.0, 0.05, abs(r - prog))) * step(0.02, prog);
                baseA = 0.16;
                sweepA = fill + wave * 0.58;
                rimA = max(outerRim, sideRim) * 0.92;
              } else if (uShape < 3.5) {
                float dx = 0.5 - abs(vL.x);
                float dz = min(vL.y, 1.0 - vL.y);
                float sideEdge = 1.0 - smoothstep(0.03, 0.09, dx);
                float endEdge = 1.0 - smoothstep(0.015, 0.045, dz);
                float chev = fract(vL.y * max(2.0, uParam.w * 0.28) - abs(vL.x) * 1.4 - uTime * 1.9);
                float chevBand = smoothstep(0.55, 0.65, chev) * (1.0 - smoothstep(0.85, 0.95, chev));
                float fill = step(vL.y, prog) * 0.28;
                float wave = (1.0-smoothstep(0.0, 0.045, abs(vL.y - prog))) * step(0.02, prog);
                baseA = 0.14 + chevBand * 0.18;
                sweepA = fill + wave * 0.62;
                rimA = max(sideEdge, endEdge) * 0.92;
              } else {
                float edge = (1.0-smoothstep(0.3, 0.5, abs(vL.x)));
                float core = exp(-abs(vL.x) * 4.5);
                float dash = 0.65 + 0.35 * sin(vL.y * 28.0 - uTime * 12.0);
                baseA = edge * 0.25 * dash;
                sweepA = core * (0.45 + 0.55 * prog) * dash;
                rimA = core * prog * 0.55;
              }
              // Pale moving front, dark red bed and a fixed unbroken boundary.
              // Branching spore veins grow inside Fungaron's marked area only.
              float vein = 0.0;
              if (uSpore > .5) {
                float r = length(vL);
                float theta = atan(vL.y,vL.x+.00001);
                float root = sin(theta*9.0 + 1.3*sin(r*9.0+theta*3.0));
                float branch = abs(abs(root)-.25*abs(sin(r*16.0)));
                vein = (1.0-smoothstep(.016,.085,branch))*smoothstep(.06,.35,r)
                     * (1.0-smoothstep(prog,prog+.08,r));
              }
              float a = clamp(baseA + sweepA*.82 + rimA + safeA + vein*.33, 0.0, 0.95) * uAlpha;
              if (a < 0.01) discard;
              float imminent = smoothstep(.74,1.0,prog);
              vec3 col = uColor * (.58 + sweepA*.85 + rimA*.72)
                       + vec3(1.,.72,.41)*(rimA*(.38+.38*imminent) + smoothstep(.38,.85,sweepA)*.72 + uFlash*.82)
                       + vec3(.9,.68,.25)*vein;
              if (safeA > 0.01) col = uSafeColor*(.8+safeA*.4);
              gl_FragColor = vec4(min(col, vec3(2.8)), a);
            }`,
          transparent: true, depthWrite: false, side: THREE.DoubleSide
        });
    },

    spawnBossTelegraph(shape, o, duration, color, onDone) {
      if (!this._teleGeo) {
        const disc = new THREE.PlaneGeometry(2, 2, 32, 32); disc.rotateX(-Math.PI / 2); disc.userData.shared = true;
        const line = new THREE.PlaneGeometry(1, 1, 10, 40); line.rotateX(-Math.PI / 2); line.translate(0, 0, 0.5); line.userData.shared = true;
        const ray = new THREE.PlaneGeometry(1, 1, 2, 44); ray.rotateX(-Math.PI / 2); ray.translate(0, 0, 0.5); ray.userData.shared = true;
        this._teleGeo = { disc, line, ray };
      }
      const shapeIdx = shape === 'donut' ? 1 : shape === 'cone' ? 2 : shape === 'line' ? 3 : shape === 'rays' ? 4 : 0;
      // The same shader serves every shape. Retain a bounded set between
      // casts to avoid compiling the warning again after the last one fades.
      const pool = this._teleMaterials || (this._teleMaterials = []);
      const makeTeleMat = () => {
        const material = pool.pop() || this.makeTelegraphMaterial();
        const u = material.uniforms;
        u.uProgress.value = u.uFlash.value = u.uAlpha.value = u.uTime.value = 0;
        u.uShape.value = shapeIdx;
        u.uSpore.value = o.spores ? 1 : 0;
        u.uColor.value.setHex(color || 0xff3b5c);
        u.uParam.value.set(
          shape === 'donut' ? Math.max(.05,(o.inner || 1)/Math.max(.1,o.radius || 5)) : 0,
          shape === 'cone' ? Math.max(.05,(o.arc || 1.7)*.5) : 0,
          o.width || 2, o.length || o.radius || 5
        );
        return material;
      };

      const group = new THREE.Group();
      group.position.set(o.x, o.spores ? .24 : .045, o.z);
      const mats = [];
      if (shape === 'rays') {
        const mat = makeTeleMat();
        mats.push(mat);
        (o.angles || []).forEach((a) => {
          const mesh = new THREE.Mesh(this._teleGeo.ray, mat);
          mesh.scale.set(0.65, 1, o.length || 22);
          mesh.rotation.y = a;
          mesh.renderOrder = 3;               // over the ground and water, under trails, dust and light
          mesh.frustumCulled = false;
          group.add(mesh);
        });
      } else {
        const mat = makeTeleMat();
        mats.push(mat);
        const geo = shape === 'line' ? this._teleGeo.line : this._teleGeo.disc;
        const mesh = new THREE.Mesh(geo, mat);
        if (shape === 'line') {
          mesh.scale.set(o.width || 2, 1, o.length || 10);
          group.rotation.y = o.yaw || 0;
        } else {
          mesh.scale.setScalar(o.radius || 4);
          if (shape === 'cone') group.rotation.y = o.yaw || 0;
        }
        mesh.renderOrder = 3;               // over the ground and water, under trails, dust and light
        mesh.frustumCulled = false;
        group.add(mesh);
      }
      this.scene.add(group);
      this.bossFx.push({ kind: 'tele', group, mats, elapsed: 0, duration: Math.max(0.05, duration), onDone });
    },

    updateBossFx(dt) {
      const nowT = this.clock ? this.clock.getElapsedTime() : performance.now() * 0.001;
      for (let i = this.bossFx.length - 1; i >= 0; i--) {
        const fx = this.bossFx[i];
        if (fx.kind === 'tele') {
          fx.elapsed += dt;
          const k = Math.min(1, fx.elapsed / fx.duration);
          const fadeIn = Math.min(1, fx.elapsed / 0.12);
          const fadeOut = fx.elapsed >= fx.duration ? Math.max(0, 1 - (fx.elapsed - fx.duration) / 0.18) : 1;
          const flash = fx.elapsed >= fx.duration ? Math.max(0, 1 - (fx.elapsed - fx.duration) / 0.14) : 0;
          if (fx.mats) {
            for (let m = 0; m < fx.mats.length; m++) {
              const u = fx.mats[m].uniforms;
              u.uProgress.value = k;
              u.uTime.value = nowT;
              u.uAlpha.value = fadeIn * fadeOut;
              u.uFlash.value = flash;
            }
          }
          if (fx.elapsed >= fx.duration && !fx.done) {
            fx.done = true;
            try { fx.onDone && fx.onDone(); } catch (e) { console.warn(e); }
          }
          if (fx.elapsed >= fx.duration + 0.18) {
            this.scene.remove(fx.group);
            // All meshes use _teleGeo. Rays share a single material.
            for (const mat of fx.mats) {
              if (this._teleMaterials.length < 12) this._teleMaterials.push(mat);
              else mat.dispose();
            }
            this.bossFx.splice(i, 1);
          }
        } else if (fx.kind === 'donutBlast') {
          fx.t += dt;
          const k = Math.min(1, fx.t / fx.dur);
          fx.mat.uniforms.uT.value = k;
          if (k >= 1) {
            this.scene.remove(fx.mesh);
            fx.mat.dispose();
            this.bossFx.splice(i, 1);
          }
        } else if (fx.kind === 'pod') {
          fx.t += dt;
          if (fx.t >= fx.dur) {
            this.scene.remove(fx.mesh);
            this.bossFx.splice(i,1);
            continue;
          }
          const u = fx.t/fx.dur;
          fx.mesh.position.y = .2 + 7.8*(1-u*u);
          fx.mesh.rotation.y = u*4.5;
          fx.sparkT -= dt;
          if (fx.sparkT <= 0 && this.vfxSparks) {
            fx.sparkT = .085;
            this.vfxSparks(fx.mesh.position,3,{cols:[fx.theme.main,fx.theme.accent],
              speed:[.5,1.7],life:[.22,.44],grav:-2,width:.054,jitter:.66});
          }
        } else if (fx.kind === 'meteor') {
          fx.t += dt;
          const k = Math.min(1, fx.t / fx.dur);
          const ease = k * k;
          fx.mesh.position.lerpVectors(fx.start, fx.target, ease);
          fx.mesh.rotation.x += dt * 7;
          fx.mesh.rotation.y += dt * 5;
          fx.mat.uniforms.uTime.value = nowT;
          fx.sparkT -= dt;
          if (fx.sparkT <= 0 && this.vfxSparks && !this._ultraLow) {
            fx.sparkT = 0.04;
            const T = fx.theme;
            this.vfxSparks(fx.mesh.position, 4, { cols: [T.core, T.accent, T.main], speed: [2, 6], life: [0.22, 0.45], grav: -3, width: 0.065, jitter: 0.35 });
          }
          if (k >= 1) {
            this.scene.remove(fx.mesh);
            fx.mat.dispose();
            this.bossFx.splice(i, 1);
          }
        } else if (fx.kind === 'ring') {
          if (fx.delay > 0) { fx.delay -= dt; continue; }
          const T = fx.theme || { main: 0xffd56b, accent: 0xff9a3c, core: 0xffffff };
          if (!fx.mesh) {
            if (!this._bossWaveGeo) {
              const g = new THREE.CylinderGeometry(1, 1.12, 0.95, 48, 4, true);
              g.translate(0, 0.475, 0);
              g.userData.shared = true;
              this._bossWaveGeo = g;
            }
            const mat = new THREE.ShaderMaterial({
              uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uColor: { value: new THREE.Color(T.main) }, uCore: { value: new THREE.Color(T.core) } },
              vertexShader: `
                #include <common>
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                  vUv = uv;
                  vec3 transformed = position;
                  transformed.y *= 1.0 + 0.14 * sin(uv.x * 37.699 + uTime * 10.0);
                  #include <project_vertex>
                }`,
              fragmentShader: `
                uniform float uTime; uniform float uFade; uniform vec3 uColor; uniform vec3 uCore;
                varying vec2 vUv;
                void main() {
                  float y = vUv.y;
                  float base = pow(max(1e-4, 1.0 - y), 1.65) * smoothstep(0.0, 0.14, y);
                  float crest = smoothstep(0.22, 0.0, abs(y - 0.18));
                  float streak = 0.65 + 0.35 * sin(vUv.x * 50.265 - uTime * 9.0 + y * 6.0);
                  vec3 c = (uColor * base * streak * 1.65 + uCore * crest * 0.95) * uFade;
                  gl_FragColor = vec4(min(c, vec3(2.8)), clamp((base + crest * 0.7) * uFade, 0.0, 1.0));
                }`,
              transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
            });
            fx.mesh = new THREE.Mesh(this._bossWaveGeo, mat);
            fx.mesh.position.set(fx.x, 0.04, fx.z);
            fx.mesh.renderOrder = 11;
            fx.mesh.frustumCulled = false;
            this.scene.add(fx.mesh);
          }
          fx.r += fx.speed * dt;
          fx.mesh.scale.set(fx.r, 1, fx.r);
          fx.mesh.material.uniforms.uTime.value = nowT;
          fx.mesh.material.uniforms.uFade.value = Math.max(0.05, 1.0 - (fx.r / fx.reach) * 0.65);
          fx.sparkT -= dt;
          if (fx.sparkT <= 0 && this.vfxSparks && !this._ultraLow) {
            fx.sparkT = 0.09;
            const a = Math.random() * Math.PI * 2;
            this.vfxSparks(new THREE.Vector3(fx.x + Math.cos(a) * fx.r, 0.45, fx.z + Math.sin(a) * fx.r), 2, { cols: [T.core, T.main], speed: [2, 5], life: [0.2, 0.4], grav: 6, width: 0.045 });
          }
          if (!fx.hit) {
            const d = Math.hypot(this.player.pos.x - fx.x, this.player.pos.z - fx.z);
            if (Math.abs(d - fx.r) < 0.9) {
              fx.hit = true;
              if (this.player.pos.y > 0.55) this.spawnFloatingText(this.player.pos, 'VAULTED!', '#38e8ff', 15);
              else if (!fx.m.dead) this.bossHit(fx.m, fx.mult, fx.label);
            }
          }
          if (fx.r >= fx.reach) {
            this.scene.remove(fx.mesh);
            fx.mesh.material.dispose();
            this.bossFx.splice(i, 1);
          }
        } else if (fx.kind === 'pulse') {
          fx.delay -= dt;
          if (fx.delay <= 0) {
            const m = fx.m;
            const T = fx.theme || { main: 0xff3b5c, accent: 0xffa83c, core: 0xffffff };
            if (!m.dead) {
              if (this.vfxArc) {
                const p = new THREE.Vector3(m.pos.x, 1.0, m.pos.z);
                this.vfxArc(p, Math.random() * 6.28, fx.radius * 0.92, T.main, T.core, { arc: 3.1, tilt: 0.16, r0: 0.35, dur: 0.32 });
                this.vfxArc(p, Math.random() * 6.28, fx.radius * 0.84, T.accent, T.core, { arc: 2.8, tilt: -0.16, dir: -1, r0: 0.42, dur: 0.28 });
              }
              if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(m.pos.x, 0.9, m.pos.z), 16, { cols: [T.core, T.accent, T.main], speed: [6, 14], life: [0.22, 0.45], grav: 6, width: 0.05 });
              this.spawnShockwaveRing(m.pos, fx.radius, T.main, 0.25);
              if (Math.hypot(this.player.pos.x - m.pos.x, this.player.pos.z - m.pos.z) <= fx.radius) this.bossHit(m, fx.mult, fx.label);
            }
            this.bossFx.splice(i, 1);
          }
        }
      }
    },

    // ---- cast bar ------------------------------------------------------------------
    showBossCast(m, name, hint, dur, opts) {
      const d = Math.hypot(this.player.pos.x - m.pos.x, this.player.pos.z - m.pos.z);
      if (d > 60) return;
      const interruptible = (opts && opts.interruptible !== undefined) ? !!opts.interruptible : (dur >= 1.1);
      this._bossCast = { name, hint, dur, start: performance.now(), mob: m, interruptible, interruptedAt: 0 };
    },

    // Preserve text nodes between cast ticks. Replacing them at 60Hz
    // invalidates layout even while the displayed tenth stays the same.
    setCastLabel(el, text) {
      if (el && el.textContent !== text) el.textContent = text;
    },

    updateBossCastBar() {
      let ui = this._castUI;
      if (!ui || ui.wrap.isConnected === false || ui.nm?.isConnected === false) {
        const wrap = document.getElementById('boss-cast');
        if (!wrap) return;
        ui = this._castUI = { wrap, nm: wrap.querySelector('.bc-name'), tm: wrap.querySelector('.bc-time'),
          ht: wrap.querySelector('.bc-hint'), fl: wrap.querySelector('.bc-fill') };
      }
      const { wrap, nm, tm, ht, fl } = ui;
      const c = this._bossCast;
      if (!c && wrap.style.opacity === '0' && !wrap.classList.contains('on')) return;
      const brkChip = document.querySelector('#dir-moves .mv[data-mv="mv_break"]');
      if (!c) {
        wrap.style.opacity = '0';
        wrap.classList.remove('on', 'interruptible', 'urgent', 'interrupted');
        if (brkChip) brkChip.classList.remove('break-now');
        return;
      }
      const now = performance.now();
      if (c.interruptedAt) {
        if (now - c.interruptedAt > 680 || c.mob.dead) {
          this._bossCast = null;
          wrap.style.opacity = '0';
          wrap.classList.remove('on', 'interruptible', 'urgent', 'interrupted');
          if (brkChip) brkChip.classList.remove('break-now');
          return;
        }
        wrap.style.opacity = '1';
        wrap.classList.add('on', 'interrupted');
        wrap.classList.remove('interruptible', 'urgent');
        this.setCastLabel(nm, `${c.name} — BROKEN!`);
        this.setCastLabel(tm, '✓');
        this.setCastLabel(ht, '✦ CAST INTERRUPTED · +65 POSTURE!');
        if (brkChip) brkChip.classList.remove('break-now');
        return;
      }
      const elapsed = (now - c.start) / 1000;
      const k = elapsed / Math.max(0.1, c.dur);
      if (k > 1.25 || c.mob.dead) {
        this._bossCast = null;
        wrap.style.opacity = '0';
        wrap.classList.remove('on', 'interruptible', 'urgent', 'interrupted');
        if (brkChip) brkChip.classList.remove('break-now');
        return;
      }
      const rem = Math.max(0, c.dur - elapsed);
      const canBreak = !!(c.interruptible && k < 0.96);
      wrap.style.opacity = '1';
      wrap.classList.add('on');
      wrap.classList.remove('interrupted');
      wrap.classList.toggle('interruptible', canBreak);
      wrap.classList.toggle('urgent', k >= 0.65);
      this.setCastLabel(nm, c.name);
      this.setCastLabel(tm, rem > 0.05 ? `${rem.toFixed(1)}s` : 'NOW!');
      this.setCastLabel(ht, c.hint || '');
      if (fl) fl.style.transform = `scaleX(${Math.min(1,k)})`;
      const ph = document.getElementById('boss-phase-label');
      if (ph && c.mob.bossState) this.setCastLabel(ph, `PHASE ${(c.mob.bossState.phase || 0) + 1}${c.mob.enraged ? ' • ENRAGED' : ''}`);
      if (brkChip) {
        const ready = !(this._moves && this._moves.cd && this._moves.cd.mv_break > 0.05);
        brkChip.classList.toggle('break-now', canBreak && ready);
      }
    },

    // ---- legacy hooks replaced ------------------------------------------------------
    spawnZoneMonsters() {
      if (!this.worldGen) return;
      for (let i = this.monsters.length - 1; i >= 0; i--) this.removeMob(this.monsters[i], i);
      this.campState = new Map();
    },

    updateBossVoiceBarks() { /* boss voices are driven by onBossEngaged / onBossPhase */ },

    detectZoneFromPosition() { /* replaced by updateZoneTracking */ },

    checkStoryMilestonesOnDeath(mob) {
      if (!mob) return;
      // Chapter I (legacy "clear the outskirts" wave): your first three kills in the open world
      if (!this.storyState.completed.has('ch1')) {
        this._storyKills = (this._storyKills || 0) + 1;
        if (this._storyKills >= 3) {
          this.storyState.completed.add('ch1');
          this.showLootToast('📖 Chapter I Complete: Outskirts Cleared!');
          this.saveStoryState();
        }
      }
      if (!mob.bossDef || mob.bossDef.storyName) return;
      const story = mob.bossDef.story;
      if (story === 'ch2' && !this.storyState.completed.has('ch2')) {
        this.storyState.completed.add('ch2');
        this.showLootToast('📖 Chapter II Complete: Gronk Vanquished!');
      } else if (story === 'ch3' && !this.storyState.completed.has('ch3')) {
        this.storyState.completed.add('ch3');
        this.showLootToast('📖 Chapter III Complete: Xeno Juggernaut Purged!');
      } else if (mob.bossDef.isFinal) {
        this.storyState.completed.add('ch4');
        this.storyState.completed.add('ch5');
      }
      this.saveStoryState();
    },

    onBossDefeated(mob, fromNetwork) {
      const def = mob.bossDef;
      if (!def) return;
      const where = this.worldGen.zones[this.worldGen.zoneAt(mob.pos.x, mob.pos.z).i].name;
      this.addChatMessage(mob.isWorldBoss ? 'World Boss' : 'Boss Slain', `🏆 ${mob.name}, ${def.title.split(' — ')[0]}, has fallen in ${where}!`, 'sys-boss');
      if (!fromNetwork && (def.isFinal || mob.isWorldBoss) && this.recordLeaderboardVictory) this.recordLeaderboardVictory();
      if (def.isFinal && !def.storyName) this.triggerStoryChapter('ch5');
      if (this._bossEngagedAt) delete this._bossEngagedAt[mob.id];
      this._bossCast = null;
    },

    activateAstralPortal(fromNetwork = false) {
      if (fromNetwork) return;
      this.openWorldMap(true);
    },

    openNPCModal(npcId) {
      if (typeof npcId === 'string' && npcId.startsWith('qg_')) { this.openQuestGiver(npcId.slice(3)); return; }
      if (npcId === 'gatekeeper') { this.audio.playVoice('lyra_greet', 2); this.openWorldMap(true); return; }
      return orig.openNPCModal.call(this, npcId);
    },

    // Warp to town or a discovered waypoint
    warpToZone(zoneId) {
      this.audio.init();
      let wp = null;
      const legacy = { ashenvale_bastion: 'town', bestiary_catacombs: 'wp_catacombs', astral_breach: 'wp_breach', boss_citadel: 'wp_citadel' };
      const wid = legacy[zoneId] || (zoneId && zoneId.startsWith('wp_') ? zoneId : (zoneId === 'town' ? 'town' : 'wp_' + zoneId));
      wp = (this.waypoints || []).find(w => w.id === wid) || (this.waypoints || [])[0];
      if (!wp) return;
      // Arrive on the courtyard side. The south edge can put the camera inside a market stall.
      const tx = wp.isTown ? 0 : wp.x - 3.8, tz = wp.isTown ? 10 : wp.z;
      this.player.pos.set(tx, 0, tz);
      this.player.vy = 0; this.player.grounded = true; this.player.jumpTimer = 0; this.player.isJumping = false;
      this.aiAllies.forEach((a) => a.pos.copy(this.player.pos).add(a.offset));
      if (!this.audio.playExpedition?.('xp_waypoint')) this.audio.playSpell('warp');
      this.spawnVFXFlipbook('vortex', this.player.pos, 4.0, 0.5, 0x38e8ff);
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
      this.updatePropStreaming(true);
      // Check the actual streamed stalls and walls once, under the warp veil.
      // Keep the player's heading unless a structure would force a close-up.
      if (!wp.isTown && this.cameraCollisionT && this.terrainVisualHeight) {
        const pitch = this.cameraPitch ?? .6454, radius = this.cameraZoom * 1.064 * (this._phoneZoomK || 1);
        const h = radius * Math.cos(pitch), yaw = this.cameraYaw;
        this._camTerrY = this.terrainVisualHeight(tx,tz);
        const end = new THREE.Vector3(0, this._camTerrY + Math.max(.7,radius*Math.sin(pitch)), 0);
        const clearance = angle => {
          end.x = tx + Math.sin(angle)*h;
          end.z = tz + Math.cos(angle)*h;
          return this.cameraCollisionT(end);
        };
        let best = clearance(yaw);
        if (best < .65) {
          for (let i=1; i<=12 && best<.94; i++) {
            const angle = yaw + (i%2 ? 1 : -1)*Math.ceil(i/2)*Math.PI/6;
            const t = clearance(angle);
            if (t > best) { best = t; this.cameraYaw = angle; }
          }
        }
        this._rigYaw = this.cameraYaw;
        this._camColT = best;
      }
      this.broadcastPlayerState(true);
    },

    // ---- world-state persistence: camps respawn on their own, keep it light ----------
    buildWorldStatePayload() {
      return {
        waveId: this.riftWave, riftWave: this.riftWave, deadMobs: [], mobHps: {},
        deadDestructibles: this.destructibles.filter(d => d.dead).map(d => d.id),
        updatedAt: Date.now()
      };
    },

    applyWorldStatePayload(ws) {
      if (!ws || typeof ws !== 'object') return;
      const ts = typeof ws.updatedAt === 'number' ? ws.updatedAt : 0;
      if (ts && ts < (this._worldStateUpdatedAt || 0)) return;
      if (ts) this._worldStateUpdatedAt = ts;
      if (Array.isArray(ws.deadDestructibles)) {
        const dead = new Set(ws.deadDestructibles);
        this.destructibles.forEach((d) => {
          if (dead.has(d.id) && !d.dead) { d.dead = true; if (d.group) this.scene.remove(d.group); }
        });
      }
      this.updateStoryTrackerUI();
    },

    // Host only streams monsters that some remote hero can actually see
    mobFarFromPeers(m) {
      if (this.remotePeers.size === 0) return false;
      let far = true;
      this.remotePeers.forEach((pp) => {
        if (pp.pos && dist2(pp.pos.x, pp.pos.z, m.pos.x, m.pos.z) < 150 * 150) far = false;
      });
      return far;
    },

    spawnAICompanions(count) {
      orig.spawnAICompanions.call(this, count);
      const L = this.player.level || 1;
      this.aiAllies.forEach((a) => { a.maxHp = M.heroHp(480, L); a.hp = a.maxHp; });
    },

    // =========================================================================
    // MINIMAP + WORLD MAP
    // =========================================================================
    worldToMap(x, z, size) {
      const h = W.half;
      return [((x + h) / (2 * h)) * size, ((z + h) / (2 * h)) * size];
    },

    drawMapGlyph(ctx,glyph,col,size,x,y,outlined) {
      // Text on the live canvas can trigger style resolution for every
      // quest marker. Rasterize once at 2x, preserving the exact font,
      // outline and color. Keep positions and quest state live.
      if (!this._mapGlyphs) {
        const cache = this._mapGlyphs = new Map();
        document.fonts?.addEventListener?.('loadingdone', () => cache.clear());
      }
      const key = glyph + '|' + col + '|' + size + '|' + outlined;
      let tile = this._mapGlyphs.get(key);
      if (!tile) {
        tile = document.createElement('canvas');
        tile.width = tile.height = 64;
        const ink = tile.getContext('2d');
        ink.scale(2,2);
        ink.font = '800 ' + size + 'px Cinzel, serif';
        ink.textAlign = 'center'; ink.textBaseline = 'middle';
        if (outlined) {
          ink.lineWidth = 3; ink.strokeStyle = '#05070c'; ink.strokeText(glyph,16,16);
        }
        ink.fillStyle = col; ink.fillText(glyph,16,16);
        if (this._mapGlyphs.size >= 48) this._mapGlyphs.clear();
        this._mapGlyphs.set(key,tile);
      }
      if (ctx) ctx.drawImage(tile,x-16,y-16,32,32);
    },

    drawMinimap(ctx) {
      const p = this.player.pos;
      const S = 140;
      const viewR = 110; // world units visible from centre to edge
      const N = this.worldMapRes;
      const [mx, mz] = this.worldToMap(p.x, p.z, N);
      const srcR = viewR / (2 * W.half) * N;
      ctx.save();
      ctx.clearRect(0, 0, S, S);
      ctx.beginPath(); ctx.arc(70, 70, 67, 0, Math.PI * 2); ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.worldMapCanvas, mx - srcR, mz - srcR, srcR * 2, srcR * 2, 0, 0, S, S);
      // Warm cartographic depth & vignette inside minimap
      const vg = ctx.createRadialGradient(70, 70, 26, 70, 70, 68);
      vg.addColorStop(0, 'rgba(11,14,23,0.06)');
      vg.addColorStop(1, 'rgba(6,8,14,0.52)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, S, S);
      // Subtle astrolabe crosshairs
      ctx.strokeStyle = 'rgba(212,175,55,0.16)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(70, 70, 38, 0, Math.PI * 2); ctx.stroke();
      const sc = (S / 2) / viewR;
      const dot = (wx, wz, col, r, glyph) => {
        const dx = (wx - p.x) * sc, dz = (wz - p.z) * sc;
        if (dx * dx + dz * dz > 63 * 63) return;
        const x = 70 + dx, y = 70 + dz;
        if (glyph === '◆') {
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = col; ctx.strokeStyle = '#070910'; ctx.lineWidth = 1.4;
          ctx.fillRect(-3.6, -3.6, 7.2, 7.2); ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
          ctx.restore(); return;
        }
        if (glyph === '☠') {
          ctx.save();
          ctx.beginPath(); ctx.arc(x, y, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#2a0910'; ctx.fill();
          ctx.lineWidth = 1.5; ctx.strokeStyle = '#ff4d6d'; ctx.stroke();
          ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = '#ff99aa'; ctx.fill();
          ctx.restore(); return;
        }
        if (glyph) {
          this.drawMapGlyph(ctx,glyph,col,Math.max(9,Math.round(r*2.6)),x,y,true);
          return;
        }
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1; ctx.stroke();
      };
      (this.waypoints || []).forEach(wp => dot(wp.x, wp.z, '#5ee7ff', 4, '◆'));
      const trackedObj = this.getTrackedObjective && this.getTrackedObjective();
      // Share one snapshot for the markers and edge arrow. The world map
      // omits the view and still requests every distant quest giver.
      this.drawQuestMarkers?.(dot,false,{x:p.x,z:p.z,reach:63/sc,tracked:trackedObj});
      if (trackedObj && isFinite(trackedObj.x) && isFinite(trackedObj.z)) {
        const dx = (trackedObj.x - p.x) * sc, dz = (trackedObj.z - p.z) * sc;
        if (dx * dx + dz * dz > 58 * 58) {
          const ang = Math.atan2(dz, dx);
          const ex = 70 + Math.cos(ang) * 60.5, ey = 70 + Math.sin(ang) * 60.5;
          const col = trackedObj.action === 'npc' ? '#ffd56b' : '#5ee7ff';
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(ang + Math.PI / 2);
          ctx.fillStyle = col; ctx.strokeStyle = '#070910'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(5, 4.5); ctx.lineTo(0, 2); ctx.lineTo(-5, 4.5); ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead) continue;
        if (m.isBoss) dot(m.pos.x, m.pos.z, '#ff4d6d', 5, '☠');
        else dot(m.pos.x, m.pos.z, m.isElite ? '#f6c453' : '#ff5a5a', m.isElite ? 3.4 : 2.1);
      }
      this.aiAllies.forEach(a => dot(a.pos.x, a.pos.z, '#2ee68a', 2.8));
      this.remotePeers.forEach(pp => dot(pp.pos.x, pp.pos.z, '#5ee7ff', 3.8));
      // Player compass chevron
      ctx.translate(70, 70);
      ctx.rotate(-this.player.yaw + Math.PI);
      ctx.fillStyle = '#f8e6a0'; ctx.strokeStyle = '#090b12'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.lineTo(5.2, 5.2); ctx.lineTo(0, 2.2); ctx.lineTo(-5.2, 5.2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      // North marker & double gilded bezel
      ctx.save();
      ctx.strokeStyle = 'rgba(212,175,55,0.78)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(70, 70, 67, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,196,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(70, 70, 63.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#0b0e17'; ctx.strokeStyle = 'rgba(212,175,55,0.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(70, 7.5, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      this.drawMapGlyph(ctx,'N','#f3d98a',8,70,8,false);
      ctx.restore();
    },

    openWorldMap(travelMode = false) {
      this._mapTravelMode = !!travelMode;
      this.openModal('mmo-map-modal');
      this.renderWorldMap();
      // Labels are measured: if a map font is still on its way, lay them out again when it lands.
      const F = document.fonts, faces = ['700 12px Cinzel', '700 10px "Plus Jakarta Sans"'];
      if (F && F.check && !faces.every(f => F.check(f))) Promise.all(faces.map(f => F.load(f))).then(() => this._refreshWorldMap(), () => {});
    },

    // Redraw an open map once on the next frame, however many pictures or resizes asked for it.
    _refreshWorldMap() {
      if (this._mapRefresh) return;
      this._mapRefresh = requestAnimationFrame(() => {
        this._mapRefresh = 0;
        const m = document.getElementById('mmo-map-modal');
        if (m && m.classList.contains('active')) this.renderWorldMap();
      });
    },

    drawSightingRing(ctx, x, y, r, rgba) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, Math.max(8, r), 0, Math.PI * 2);
      ctx.fillStyle = rgba + '0.13)'; ctx.fill();
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba + '0.75)'; ctx.stroke();
      ctx.restore();
    },

    _atlasImg(name) {
      if (!this._atlasImgs) this._atlasImgs = {};
      if (this._atlasImgs[name]) return this._atlasImgs[name];
      const im = new Image();
      im.onload = () => { im._ready = true; this._refreshWorldMap(); };
      im.src = ASSET + 'icons/' + name;
      this._atlasImgs[name] = im;
      return im;
    },

    // size: the map's side in drawing units; k: canvas pixels per unit
    buildAtlasBase(size, k = 1) {
      if (this._atlasCanvas && this._atlasSize === size && this._atlasK === k && this._atlasSeed === (this.worldGen && this.worldGen.seed)) {
        return this._atlasCanvas;
      }
      const N = this.worldMapRes || 256;
      const H = this.terrainHeights;
      const waterLvl = (window.ChronoWorld && window.ChronoWorld.WATER_LEVEL != null) ? window.ChronoWorld.WATER_LEVEL : (W.waterLevel != null ? W.waterLevel : 1.0);
      // 1) Bake hillshaded, contoured, bathymetric terrain at N x N
      const tc = document.createElement('canvas');
      tc.width = N; tc.height = N;
      const tctx = tc.getContext('2d');
      tctx.drawImage(this.worldMapCanvas, 0, 0, N, N);
      if (H && H.length === N * N) {
        const img = tctx.getImageData(0, 0, N, N);
        const d = img.data;
        for (let y = 0; y < N; y++) {
          const yU = Math.max(0, y - 1), yD = Math.min(N - 1, y + 1);
          for (let x = 0; x < N; x++) {
            const idx = y * N + x;
            const h = H[idx];
            const hL = H[y * N + Math.max(0, x - 1)];
            const hR = H[y * N + Math.min(N - 1, x + 1)];
            const hU = H[yU * N + x];
            const hD = H[yD * N + x];
            const o = idx * 4;
            let r = d[o], g = d[o + 1], b = d[o + 2];
            if (h <= waterLvl) {
              const depth = Math.min(1, (waterLvl - h) / 6);
              const coast = (hR > waterLvl || hL > waterLvl || hU > waterLvl || hD > waterLvl);
              if (coast) {
                r = 112; g = 166; b = 198;
              } else {
                r = Math.round(28 - depth * 15);
                g = Math.round(62 - depth * 32);
                b = Math.round(98 - depth * 42);
              }
            } else {
              // NW directional hillshading (-dx, -dy)
              const dx = hR - hL;
              const dy = hD - hU;
              const light = Math.max(0.56, Math.min(1.26, 0.84 + (-dx * 0.55 - dy * 0.55) * 0.14));
              // Warm illuminated atlas palette compression (less raw saturated pixel look)
              r = r * 0.92 + 16;
              g = g * 0.90 + 14;
              b = b * 0.82 + 12;
              r *= light; g *= light; b *= light;
              // Topographic contour lines every 8m
              const band = Math.floor(h / 8);
              if (band !== Math.floor(hR / 8) || band !== Math.floor(hD / 8)) {
                r *= 0.72; g *= 0.70; b *= 0.66;
              }
            }
            d[o] = Math.max(0, Math.min(255, r));
            d[o + 1] = Math.max(0, Math.min(255, g));
            d[o + 2] = Math.max(0, Math.min(255, b));
          }
        }
        tctx.putImageData(img, 0, 0);
      }
      // 2) Composite upscaled atlas onto size x size canvas with vignette, rhumb lines & border
      const ac = document.createElement('canvas');
      ac.width = ac.height = Math.round(size * k);
      const ctx = ac.getContext('2d');
      ctx.scale(ac.width / size, ac.height / size);
      ctx.fillStyle = '#090c14';
      ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tc, 0, 0, size, size);
      // Soft antique edge vignette
      const vig = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.24, size * 0.5, size * 0.5, size * 0.72);
      vig.addColorStop(0, 'rgba(10,12,20,0)');
      vig.addColorStop(0.72, 'rgba(8,10,17,0.18)');
      vig.addColorStop(1, 'rgba(6,8,14,0.58)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, size, size);
      // Celestial rhumb / astrolabe chart lines centered on Bastion
      const [bx, by] = this.worldToMap(0, 0, size);
      ctx.save();
      ctx.strokeStyle = 'rgba(212,175,55,0.13)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(ang) * 28, by + Math.sin(ang) * 28);
        ctx.lineTo(bx + Math.cos(ang) * size, by + Math.sin(ang) * size);
        ctx.stroke();
      }
      [size * 0.14, size * 0.28, size * 0.42].forEach(rad => {
        ctx.beginPath(); ctx.arc(bx, by, rad, 0, Math.PI * 2); ctx.stroke();
      });
      // Outer gilded double hairline frame + compass degree ticks
      ctx.strokeStyle = 'rgba(212,175,55,0.68)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(8, 8, size - 16, size - 16);
      ctx.strokeStyle = 'rgba(212,175,55,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 14, size - 28, size - 28);
      for (let t = 40; t <= size - 40; t += 40) {
        ctx.beginPath();
        ctx.moveTo(t, 8); ctx.lineTo(t, 14);
        ctx.moveTo(t, size - 8); ctx.lineTo(t, size - 14);
        ctx.moveTo(8, t); ctx.lineTo(14, t);
        ctx.moveTo(size - 8, t); ctx.lineTo(size - 14, t);
        ctx.stroke();
      }
      // 8-point brass compass rose (bottom-right corner)
      const rose = this._atlasRose(size), rx = 0, ry = 0;
      ctx.save(); ctx.translate(rose.x, rose.y); ctx.scale(rose.f, rose.f);
      ctx.beginPath(); ctx.arc(rx, ry, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(9,12,20,0.72)'; ctx.fill();
      ctx.strokeStyle = 'rgba(212,175,55,0.65)'; ctx.lineWidth = 1.2; ctx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 - Math.PI / 2;
        const len = k % 2 === 0 ? 22 : 14;
        const w = k % 2 === 0 ? 5 : 3.2;
        ctx.beginPath();
        ctx.moveTo(rx + Math.cos(a) * len, ry + Math.sin(a) * len);
        ctx.lineTo(rx + Math.cos(a + Math.PI / 2) * w, ry + Math.sin(a + Math.PI / 2) * w);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fillStyle = '#f3d98a'; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(rx + Math.cos(a) * len, ry + Math.sin(a) * len);
        ctx.lineTo(rx + Math.cos(a - Math.PI / 2) * w, ry + Math.sin(a - Math.PI / 2) * w);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fillStyle = '#8b6d22'; ctx.fill();
      }
      ctx.font = '800 10px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8e6a0';
      ctx.fillText('N', rx, ry - 34); ctx.fillText('S', rx, ry + 35);
      ctx.fillText('W', rx - 35, ry); ctx.fillText('E', rx + 35, ry);
      ctx.restore();
      ctx.restore();
      this._atlasCanvas = ac; this._atlasSize = size; this._atlasK = k; this._atlasSeed = this.worldGen && this.worldGen.seed;
      return ac;
    },

    _atlasRose(size) {
      const f = Math.min(1, size / 760);
      return { x: size - 54 * f, y: size - 54 * f, r: 40 * f, f };
    },

    _drawAtlasBadge(ctx, x, y, r, imgName, borderCol, bgCol) {
      ctx.save();
      ctx.shadowColor = 'rgba(4,5,9,0.8)'; ctx.shadowBlur = 5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = bgCol || '#0e1320'; ctx.fill();
      ctx.shadowBlur = 0;
      const im = this._atlasImg(imgName);
      if (im && im._ready) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r - 1.5, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(im, x - r + 1.5, y - r + 1.5, (r - 1.5) * 2, (r - 1.5) * 2);
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.lineWidth = 2; ctx.strokeStyle = borderCol || '#D4AF37'; ctx.stroke();
      ctx.restore();
    },

    // One size and look per kind of label. Discovered places carry the weight; the unknown stays quiet.
    _atlasLabelStyle(kind) {
      return {
        // t, s: name and detail size. far: how far it may step from its pin. miss: how bad it is to leave it out
        town:    { t: 12.5, s: 10, plate: 0.9, edge: 0.6, far: 110, miss: 4000 },
        quest:   { t: 11.5, s: 10, plate: 0.92, edge: 0.75, far: 110, miss: 2000 },
        region:  { t: 12.5, s: 10, plate: 0.88, edge: 0.52, far: 64, miss: 1200, img: 25 },
        world:   { t: 11.5, s: 9.5, plate: 0.82, edge: 0.24, far: 36, miss: 400 },
        boss:    { t: 10.5, s: 9.5, plate: 0.74, edge: 0, far: 26, miss: 320 },
        unknown: { t: 9.5, s: 9.5, plate: 0.5, edge: 0, far: 48, miss: 600, line: true }
      }[kind];
    },

    // Zone id at a map fraction (0..1), looked up once per 1/64 cell and kept for the life of the world.
    _atlasZoneAt(u, v) {
      const wg = this.worldGen, i = Math.max(0, Math.min(63, u * 64 | 0)), j = Math.max(0, Math.min(63, v * 64 | 0));
      if (this._atlasZones?.wg !== wg) this._atlasZones = { wg, ids: [], out: {} };
      const c = this._atlasZones, at = (n) => ((n + 0.5) / 32 - 1) * W.half;
      return c.ids[j * 64 + i] || (c.ids[j * 64 + i] = wg.zones[wg.zoneAt(at(i), at(j), c.out).i].id);
    },

    // Finds a free spot for every label: beside its own pin, clear of all pins and of each other, inside
    // the frame. Runs when the map is drawn (opened, resized, quest changed), never per frame.
    _layoutAtlasLabels(ctx, U, f, wants, pins) {
      const rank = { town: 0, quest: 1, region: 2, unknown: 3, world: 4, boss: 5 };
      const edge = 17, GAPS = [4, 9, 16, 26, 36, 48, 64, 84, 110];
      const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [.55, -1], nw: [-.55, -1], se: [.55, 1], sw: [-.55, 1] };
      const px = (n, low) => Math.max(low, Math.round(n * f * 2) / 2);
      const hit = (a, x, y, w, h, m) => Math.abs(a.x - x) < (a.w + w) / 2 + m && Math.abs(a.y - y) < (a.h + h) / 2 + m;
      // a label over a neighbour's land reads as the neighbour's name
      const abroad = (l, x, y, w) => {
        let n = 0;
        for (const d of [-.4, 0, .4]) if (this._atlasZoneAt((x + w * d) / U, y / U) !== l.zone) n++;
        return l.kind === 'boss' || l.kind === 'world' ? n * 4 : n > 2 ? 1e3 : n * 32;
      };
      const pinBox = pins.map(p => ({ x: p.x, y: p.y, w: p.r * 2, h: p.r * 2 }));
      wants.sort((a, b) => rank[a.kind] - rank[b.kind]).forEach((l) => {
        const st = l.st = this._atlasLabelStyle(l.kind);
        l.tf = `700 ${px(st.t, 9.5)}px ${st.line ? '"Plus Jakarta Sans", Inter, sans-serif' : 'Cinzel, serif'}`;
        l.sf = `700 ${px(st.s, 9)}px "Plus Jakarta Sans", Inter, sans-serif`;
        ctx.font = l.tf; const w1 = l.w1 = ctx.measureText(l.title).width, h1 = l.h1 = px(st.t, 9.5) * 1.25;
        ctx.font = l.sf; const w2 = l.sub ? ctx.measureText(l.sub).width : 0, h2 = l.h2 = l.sub ? px(st.s, 9) * 1.25 : 0;
        const pad = l.pad = st.line ? 5 : 7 * Math.min(1, f), im = st.img && l.img ? Math.round(st.img * Math.min(1.15, f)) : 0;
        // whole label first, then without its emblem, then the name alone
        const shapes = st.line
          ? [{ w: w1 + w2 + 4 + pad * 2, h: h1 + 4 }]
          : [{ w: Math.max(w1, w2) + pad * 2 + (im ? im + 4 : 0), h: h1 + h2 + 5, im, two: !!l.sub }];
        if (im) shapes.push({ w: Math.max(w1, w2) + pad * 2, h: h1 + h2 + 5, im: 0, two: !!l.sub });
        if (!st.line && l.sub && l.kind !== 'quest') shapes.push({ w: w1 + pad * 2, h: h1 + 5, im: 0, two: false });
        const order = (l.sides || 'n s e w').split(' ');
        for (const d in DIRS) if (!order.includes(d)) order.push(d);
        // every spot that is clear of the pins, best first
        const spots = l.spots = [];
        shapes.forEach((q, qi) => order.forEach((d, di) => GAPS.forEach((gap) => {
          if (gap > st.far) return;
          const [dx, dy] = DIRS[d];
          const x = Math.max(edge + q.w / 2, Math.min(U - edge - q.w / 2, l.x + (dy ? dx * q.w : dx * (l.r + gap + q.w / 2))));
          const y = Math.max(edge + q.h / 2, Math.min(U - edge - q.h / 2, l.y + dy * (l.r + gap + q.h / 2)));
          if (pinBox.some(p => hit(p, x, y, q.w, q.h, 1))) return;
          const cost = gap + di * 4 + qi * 16 + (l.zone ? abroad(l, x, y, q.w) : 0);
          if (cost < 1e3) spots.push(Object.assign({ cost, bx: x, by: y }, q));
        })));
        spots.sort((a, b) => a.cost - b.cost);
      });
      // Place in order of weight, then let whoever fared worst choose first and try again; keep the best sheet.
      let order = wants.slice(), best = null;
      for (let pass = 0; pass < 24; pass++) {
        const put = [], out = [];
        let cost = 0, worst = null, wc = 0;
        order.forEach((l) => {
          const q = l.spots.find(q => !put.some(o => hit({ x: o.q.bx, y: o.q.by, w: o.q.w, h: o.q.h }, q.bx, q.by, q.w, q.h, 3)));
          if (q) {
            const c = q.cost * (6 - rank[l.kind]) / 3;
            put.push({ l, q }); cost += c;
            if (c - l.spots[0].cost > wc && l !== order[0]) { wc = c - l.spots[0].cost; worst = l; }
          } else { out.push(l); cost += l.st.miss; }
        });
        if (!best || cost < best.cost) best = { cost, put, out };
        const first = out.length ? out : worst ? [worst] : null;
        if (!first) break;
        order = first.concat(order.filter(l => !first.includes(l)));
      }
      this._mapDropped = best.out.map(l => l.title);   // no room: the pin still says its name in the inspector
      return best.put.map(({ l, q }) => Object.assign(l, { x: q.bx, y: q.by, w: q.w, h: q.h, im: q.im, two: q.two, spots: null }));
    },

    _drawAtlasLabel(ctx, l) {
      const { x, y, w, h, st, im, pad } = l;
      const bx = x - w / 2, by = y - h / 2;
      ctx.save();
      // a label that had to step away stays tied to its pin
      const nx = Math.max(bx, Math.min(bx + w, l.px)), ny = Math.max(by, Math.min(by + h, l.py));
      const far = Math.hypot(nx - l.px, ny - l.py);
      if (far > l.r + 11) {
        const t = l.r / far;
        ctx.beginPath(); ctx.moveTo(l.px + (nx - l.px) * t, l.py + (ny - l.py) * t); ctx.lineTo(nx, ny);
        ctx.strokeStyle = 'rgba(7,9,15,0.75)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = 'rgba(226,200,130,0.8)'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, w, h, 2); else ctx.rect(bx, by, w, h);
      ctx.fillStyle = `rgba(11,14,23,${st.plate})`; ctx.fill();
      if (st.edge) { ctx.strokeStyle = `rgba(212,175,55,${st.edge})`; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.textBaseline = 'middle';
      if (st.line) {
        ctx.textAlign = 'left';
        ctx.font = l.tf; ctx.fillStyle = l.col; ctx.fillText(l.title, bx + pad, y + 0.5);
        ctx.font = l.sf; ctx.fillStyle = l.subCol; ctx.fillText(l.sub, bx + pad + l.w1 + 4, y + 0.5);
      } else {
        if (im && l.img._ready) ctx.drawImage(l.img, bx + pad - 2, y - im / 2, im, im);
        const tx = im ? x + (im + 2) / 2 : x;
        ctx.textAlign = 'center';
        ctx.font = l.tf; ctx.fillStyle = l.col; ctx.fillText(l.title, tx, l.two ? by + 3 + l.h1 / 2 : y + 0.5);
        if (l.two) { ctx.font = l.sf; ctx.fillStyle = l.subCol; ctx.fillText(l.sub, tx, by + 2.5 + l.h1 + l.h2 / 2); }
      }
      ctx.restore();
    },

    _bindAtlasCanvas() {
      const cv = document.getElementById('mmo-map-canvas');
      if (!cv || cv._atlasBound) return;
      cv._atlasBound = true;
      const hitAt = (ev) => {
        const rect = cv.getBoundingClientRect();
        const sx = (this._mapU || cv.width) / Math.max(1, rect.width);
        const sy = (this._mapU || cv.height) / Math.max(1, rect.height);
        const mx = (ev.clientX - rect.left) * sx;
        const my = (ev.clientY - rect.top) * sy;
        const spots = this._mapHotspots || [];
        // the nearest pin wins; a label answers for its pin
        let best = null, bd = Infinity;
        for (const s of spots) {
          const d = Math.hypot(mx - s.x, my - s.y);
          if (d <= s.r && d < bd) { best = s; bd = d; }
        }
        if (best) return best;
        const l = (this._placedLabels || []).find(b => Math.abs(mx - b.x) <= b.w / 2 && Math.abs(my - b.y) <= b.h / 2);
        return l ? l.spot : null;
      };
      cv.addEventListener('mousemove', (ev) => {
        const hit = hitAt(ev);
        cv.style.cursor = hit && ((hit.wpId && this._mapTravelMode) || hit.questId || hit.navTarget) ? 'pointer' : 'default';
        const card = document.getElementById('mmo-map-inspector');
        if (!card) return;
        if (!hit) {
          card.innerHTML = '<div class="mi-kicker">ATLAS INSPECTOR</div><div class="mi-title">Hover a landmark</div><div class="mi-sub">Point at quests, waystones, or boss lairs — click a quest pin to track & navigate.</div>';
          return;
        }
        card.innerHTML = `<div class="mi-kicker">${hit.kicker}</div><div class="mi-title">${hit.title}</div><div class="mi-sub">${hit.sub}</div>`;
      });
      cv.addEventListener('click', (ev) => {
        const hit = hitAt(ev);
        if (!hit) return;
        if (hit.wpId && this._mapTravelMode) { this.travelToWaypoint(hit.wpId); return; }
        if (hit.questId && this.trackQuest) { this.trackQuest(hit.questId, true); return; }
        if (hit.navTarget && this.startAutoRun) {
          if (this.closeModals) this.closeModals(true);
          this.startAutoRun(hit.navTarget);
        }
      });
    },

    renderWorldMap() {
      const cv = document.getElementById('mmo-map-canvas');
      if (!cv) return;
      this._bindAtlasCanvas();
      // Desktop draws at the size it is shown, so text stays the size it was set in. Phones keep their fixed sheet.
      const phone = document.body.classList.contains('touch-ui');
      const S = this._mapU = phone ? 760 : (cv.clientWidth || 720);
      const k = phone ? 1 : Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      const f = phone ? 1 : Math.max(0.84, Math.min(1.22, S / 740));
      const small = !phone && S < 560;      // tight window: the pins say what kind of boss it is
      const cvPx = Math.round(S * k);
      if (cv.width !== cvPx) cv.width = cv.height = cvPx;
      const ctx = cv.getContext('2d');
      ctx.setTransform(cvPx / S, 0, 0, cvPx / S, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(this.buildAtlasBase(S, k), 0, 0, S, S);
      const wg = this.worldGen;
      const P = (x, z) => this.worldToMap(x, z, S);
      const seen = this.mmoState ? this.mmoState.zonesSeen : new Set();
      this._mapHotspots = [];
      const rose = this._atlasRose(S), pins = this._mapPins = [{ x: rose.x, y: rose.y, r: rose.r, title: 'compass' }];
      const labels = [];
      const R = (n) => Math.round(n * f * 2) / 2;
      const addPin = (x, y, r, spot) => {
        pins.push({ x, y, r, title: spot.title });
        this._mapHotspots.push(Object.assign(spot, { x, y, r: Math.max(12, r + 3) }));
        return spot;
      };
      const addLabel = (kind, x, y, r, spot, title, sub, col, subCol, sides, img, zone) =>
        labels.push({ kind, zone, x, y, px: x, py: y, r, spot, title, sub, col, subCol, sides, img });

      // Fog-of-war atmospheric mist over uncharted regions
      wg.zones.forEach((z) => {
        const known = seen.has(z.id) || z.id === 'meadows';
        if (!known) {
          const [fx, fz] = P(z.center[0], z.center[1]);
          const fg = ctx.createRadialGradient(fx, fz, 18, fx, fz, S * 0.20);
          fg.addColorStop(0, 'rgba(9,12,20,0.52)');
          fg.addColorStop(0.65, 'rgba(9,12,20,0.30)');
          fg.addColorStop(1, 'rgba(9,12,20,0)');
          ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fz, S * 0.20, 0, Math.PI * 2); ctx.fill();
        }
      });

      // Regions, their waystones, bosses, and world bosses
      wg.zones.forEach((z) => {
        const known = seen.has(z.id) || z.id === 'meadows';
        const lv = this.zoneLvText(z, true);
        const zr = this.zoneLvRange(z);
        const lvCol = this.conColor(Math.round((zr[0] + zr[1]) / 2));
        const at = ATLAS_SIDES[z.id] || {};
        const stone = (this.waypoints || []).find(w => w.zone === z.id && !w.isTown);
        const [cx, cz] = stone ? P(stone.x, stone.z) : P(z.center[0], z.center[1]);
        const spot = {
          kicker: known ? 'DISCOVERED REGION' : 'UNCHARTED FRONTIER',
          title: known ? z.name : 'Unknown Territory',
          sub: `Recommended ${lv}. Explore via roads through mountain passes.`
        };
        if (known) addLabel('region', cx, cz, R(9.5), spot, z.name, lv, '#f6e1a2', lvCol, at.region, this._atlasImg('zone_' + z.id + '.webp'), z.id);
        else addLabel('unknown', cx, cz, R(7), spot, 'Uncharted', lv, 'rgba(176,184,200,0.78)', 'rgba(226,216,196,0.92)', at.region, null, z.id);

        // Zone boss
        const bp = this.bossMapPos ? this.bossMapPos(z, false) : { x: z.bossPos[0], z: z.bossPos[1], r: 0 };
        const [bx, bz] = P(bp.x, bp.z);
        if (bp.r) this.drawSightingRing(ctx, bx, bz, bp.r / (2 * W.half) * S, 'rgba(255,106,106,');
        const boss = M.fieldBoss(z, this.mmoState).name;
        const bossSpot = addPin(bx, bz, R(11), {
          kicker: 'ZONE BOSS',
          title: known ? boss : 'Unidentified Warden',
          sub: `Level ${this.shownLv(z.boss.lv)} encounter in ${known ? z.name : 'uncharted wilds'}.`
        });
        this._drawAtlasBadge(ctx, bx, bz, R(11), 'ui_skull.webp', known ? '#e2616f' : '#8f4a55', '#240b12');
        if (known) addLabel('boss', bx, bz, R(11), bossSpot, boss, `${small ? '' : 'Boss '}Lv ${this.shownLv(z.boss.lv)}${bp.r ? ' · Last seen' : ''}`, '#ffb3bd', '#d49a9a', at.boss || 's n e w', null, z.id);

        if (z.worldBossPos) {
          const wp = this.bossMapPos ? this.bossMapPos(z, true) : { x: z.worldBossPos[0], z: z.worldBossPos[1], r: 0 };
          const [wx, wz] = P(wp.x, wp.z);
          if (wp.r) this.drawSightingRing(ctx, wx, wz, wp.r / (2 * W.half) * S, 'rgba(200,75,255,');
          const wSpot = addPin(wx, wz, R(14.5), {
            kicker: 'WORLD BOSS',
            title: z.worldBoss.name,
            sub: `Level ${this.shownLv(z.worldBoss.lv)} sovereign threat — co-op party recommended.`
          });
          this._drawAtlasBadge(ctx, wx, wz, R(14.5), 'ui_crown.webp', '#c79ae0', '#1c0f2b');
          addLabel('world', wx, wz, R(14.5), wSpot, z.worldBoss.name, `${small ? '' : 'World Boss · '}Lv ${this.shownLv(z.worldBoss.lv)}`, '#f1cbff', '#d4af37', at.world || 's n e w', null, z.id);
        }
      });

      // Ashenvale Bastion (Hub)
      const [tx, tz] = P(0, 0);
      this._drawAtlasBadge(ctx, tx, tz, R(15), 'crest_vanguard.webp', '#D4AF37', '#131722');
      const townSpot = addPin(tx, tz, R(15), {
        wpId: 'town',
        kicker: 'SANCTUARY HUB',
        title: 'Ashenvale Bastion',
        sub: this._mapTravelMode ? 'Click on the map to fast-travel here.' : 'Forge, Merchant, Shrine, and the Rift Gate.'
      });
      addLabel('town', tx, tz, R(15), townSpot, 'Ashenvale Bastion', 'Sanctuary Hub', '#f8e6a0', '#b8c3d4', 'n w e');

      const canTravel = this._mapTravelMode;
      (this.waypoints || []).forEach((wp) => {
        if (wp.isTown) return;
        const known = this.mmoState && this.mmoState.waypoints.has(wp.id);
        const [x, z] = P(wp.x, wp.z);
        const zRef = this.worldGen.zoneById[wp.zone];
        addPin(x, z, known ? R(9.5) : R(7), {
          wpId: known ? wp.id : null,
          kicker: known ? 'WAYSTONE UNLOCKED' : 'SEALED WAYSTONE',
          title: wp.name,
          sub: known ? (canTravel ? 'Click to fast-travel to this Waystone.' : `In ${zRef.name}. Open map from a Waystone to travel.`) : `Discover in ${zRef.name} (${this.zoneLvText(zRef, true)}).`
        });
        if (known) this._drawAtlasBadge(ctx, x, z, R(9.5), 'ui_portal.webp', '#7fd0e0', '#0b1826');
        else {
          const d = R(4.5);
          ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#1b2230'; ctx.strokeStyle = '#606c80'; ctx.lineWidth = 1.5;
          ctx.fillRect(-d, -d, d * 2, d * 2); ctx.strokeRect(-d, -d, d * 2, d * 2);
          ctx.restore();
        }
      });

      // Interactive Quest markers & Search-Area Rings on atlas
      const qMarkers = this.getWorldMapQuestMarkers ? this.getWorldMapQuestMarkers() : [];
      qMarkers.forEach((m) => {
        if (m.areaRadius > 0) {
          const [qx, qz] = P(m.x, m.z);
          const radPx = Math.max(16, (m.areaRadius / (2 * W.half)) * S);
          this.drawSightingRing(ctx, qx, qz, radPx, m.isTracked ? 'rgba(255,213,107,' : 'rgba(94,231,255,');
        }
      });
      qMarkers.forEach((m) => {
        let [qx, qz] = P(m.x, m.z);
        const rad = R(m.isTracked ? 11.5 : 9.5), reach = m.isTracked ? rad + 5 : rad + 1;
        // A quest on top of a landmark steps to its rim, so both can be seen and clicked.
        const clear = (x, y) => !pins.some(p => Math.hypot(p.x - x, p.y - y) < p.r + reach);
        if (!clear(qx, qz)) {
          let step = null, sd = Infinity;
          pins.forEach((p) => {
            if (Math.hypot(p.x - qx, p.y - qz) > p.r + reach + 30) return;
            for (let i = 0; i < 16; i++) {
              const a = i * Math.PI / 8, d = p.r + reach + 1;
              const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, off = Math.hypot(x - qx, y - qz);
              if (off < sd && x > reach + 8 && y > reach + 8 && x < S - reach - 8 && y < S - reach - 8 && clear(x, y)) { step = [x, y]; sd = off; }
            }
          });
          if (step) [qx, qz] = step;
        }
        ctx.save();
        if (m.isTracked) {
          ctx.beginPath(); ctx.arc(qx, qz, rad + 4, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,213,107,0.72)'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(qx, qz, rad, 0, Math.PI * 2);
        ctx.fillStyle = '#0b0e17'; ctx.fill();
        ctx.lineWidth = m.isTracked ? 2.2 : 1.7; ctx.strokeStyle = m.color; ctx.stroke();
        ctx.font = `800 ${R(m.isTracked ? 13 : 12)}px Cinzel, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = m.color; ctx.fillText(m.glyph || '!', qx, qz + 0.5);
        ctx.restore();
        const navX = m.navX != null ? m.navX : m.x;
        const navZ = m.navZ != null ? m.navZ : m.z;
        const dist = this.player ? Math.round(Math.hypot(navX - this.player.pos.x, navZ - this.player.pos.z)) : 0;
        const spot = addPin(qx, qz, reach, {
          questId: m.id,
          navTarget: { x: navX, z: navZ, label: m.title, action: m.action, questId: m.id },
          kicker: `${m.kicker} · ${dist}m`,
          title: m.title,
          sub: m.sub
        });
        if (m.isTracked) addLabel('quest', qx, qz, reach, spot, m.title, m.progress || m.zoneName, '#ffd56b', '#b9dfe6', 'n s e w');
      });
      const qList = document.getElementById('mmo-map-quests');
      if (qList) {
        const sideQs = qMarkers.filter(m => m.kind === 'objective' || m.status === 'ready');
        const showQs = sideQs.length ? sideQs : qMarkers.slice(0, 3);
        const runningId = (this._autoRun && this._autoRun.target && this._autoRun.target.questId) || null;
        const safeEsc = (str) => String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        qList.innerHTML = showQs.length
          ? showQs.map((m) => {
              const navX = m.navX != null ? m.navX : m.x;
              const navZ = m.navZ != null ? m.navZ : m.z;
              const dist = this.player ? Math.round(Math.hypot(navX - this.player.pos.x, navZ - this.player.pos.z)) : 0;
              const isRun = runningId === m.id;
              return `<button type="button" class="mmo-q-card${m.isTracked ? ' tracked' : ''}${m.status === 'ready' ? ' ready' : ''}" onclick="window.game.trackQuest('${safeEsc(m.id)}', true)">
                <span class="q-glyph" style="color:${m.color}">${m.glyph}</span>
                <span class="q-meta"><b>${safeEsc(m.title)}</b><small>${safeEsc(m.progress || m.zoneName)} · ${dist}m</small></span>
                <span class="q-go">${isRun ? 'Active' : 'Go'}</span>
              </button>`;
            }).join('')
          : '<div class="mmo-map-hint">No quests tracked right now.</div>';
      }

      // Waystone list beside the map
      const list = document.getElementById('mmo-map-waypoints');
      const html = [];
      (this.waypoints || []).forEach((wp) => {
        const known = wp.isTown || (this.mmoState && this.mmoState.waypoints.has(wp.id));
        const zone = this.worldGen.zoneById[wp.zone];
        const ico = known
          ? `<img class="wp-ico" src="${ASSET}icons/ui_portal.webp" alt=""/>`
          : `<span class="wp-lock" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg></span>`;
        html.push(`<button class="mmo-wp-card${known ? ' known' : ''}" ${known && canTravel ? '' : 'disabled'} onclick="window.game.travelToWaypoint('${wp.id}')">
          ${ico}<span class="wp-meta"><b>${wp.name}</b><small>${wp.isTown ? 'Sanctuary Hub' : this.zoneLvText(zone, true)}</small></span>${known && canTravel ? '<span class="wp-go">Travel</span>' : ''}</button>`);
      });
      if (list) list.innerHTML = html.join('') + (canTravel ? '' : '<div class="mmo-map-hint">Interact with a Waystone or Bastion Rift Gate to fast travel.</div>');

      // Remote allies & Player compass chevron
      this.remotePeers.forEach((pp) => {
        const [x, z] = P(pp.pos.x, pp.pos.z);
        ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#5ee7ff'; ctx.strokeStyle = '#08101c'; ctx.lineWidth = 1.6;
        ctx.fillRect(-4.5, -4.5, 9, 9); ctx.strokeRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      });
      const [px, pz] = P(this.player.pos.x, this.player.pos.z);
      pins.push({ x: px, y: pz, r: 11, title: 'you' });
      this._placedLabels = this._layoutAtlasLabels(ctx, S, f, labels, pins);
      this._placedLabels.forEach(l => this._drawAtlasLabel(ctx, l));
      ctx.save();
      ctx.beginPath(); ctx.arc(px, pz, 11, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248,230,160,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.translate(px, pz); ctx.rotate(-(this.player.yaw || 0) + Math.PI);
      ctx.fillStyle = '#f8e6a0'; ctx.strokeStyle = '#07090f'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -8.5); ctx.lineTo(6, 5.5); ctx.lineTo(0, 2.2); ctx.lineTo(-6, 5.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();

      const info = document.getElementById('mmo-map-info');
      if (info) {
        const z = this.currentMMOZone();
        info.textContent = `${Math.hypot(this.player.pos.x, this.player.pos.z) < W.townRadius + 10 ? 'Ashenvale Bastion' : z.name} · (${Math.round(this.player.pos.x)}, ${Math.round(this.player.pos.z)})`;
      }
    },

    travelToWaypoint(id) {
      if (!this._mapTravelMode) return;
      const wp = (this.waypoints || []).find(w => w.id === id);
      if (!wp) return;
      if (!wp.isTown && !(this.mmoState && this.mmoState.waypoints.has(id))) return;
      if (performance.now() - (this._lastCombatTime || 0) < 4000) {
        this.showLootToast('⚔️ Cannot fast travel while in combat!');
        return;
      }
      this.closeModals(true);
      this.isAnyModalOpen = false;
      this.warpToZone(id);
      this.showLootToast(`🌀 Travelled to ${wp.name}`);
    },

    // =========================================================================
    // HUD INJECTION
    // =========================================================================
    injectMMOHud() {
      const css = document.createElement('style');
      css.textContent = `
        #mmo-zone-banner { position: fixed; top: 22%; left: 50%; transform: translateX(-50%); text-align: center; pointer-events: none; z-index: 40; opacity: 0; }
        #mmo-zone-banner.show { animation: zbShow 4.2s ease forwards; }
        #mmo-zone-banner .zb-title { font-family: 'Cinzel', serif; font-size: 40px; font-weight: 700; color: #ffe599; text-shadow: 0 3px 18px rgba(0,0,0,0.9), 0 0 24px rgba(243,200,107,0.4); letter-spacing: 2px; }
        #mmo-zone-banner .zb-sub { font-size: 15px; color: #d8dde8; letter-spacing: 3px; text-transform: uppercase; text-shadow: 0 2px 8px #000; margin-top: 4px; }
        @keyframes zbShow { 0% { opacity: 0; transform: translate(-50%, 12px); } 12% { opacity: 1; transform: translate(-50%, 0); } 78% { opacity: 1; } 100% { opacity: 0; } }
        #hud-zone-level { display:block; font-size: 10.5px; color: var(--text-muted); letter-spacing: 1px; margin-top: 2px; text-align:center; }
        #boss-cast { margin-top: 6px; opacity: 0; transition: opacity 0.2s; }
        #boss-cast .bc-row { display:flex; justify-content:space-between; font-size: 12px; font-weight: 700; color: #ffd56b; letter-spacing: 0.5px; }
        #boss-cast.interrupted .bc-fill { transform:scaleX(1)!important }
        #boss-cast .bc-track { height: 8px; background: rgba(0,0,0,0.6); border-radius: 4px; overflow: hidden; margin-top: 3px; border: 1px solid rgba(255,213,107,0.4); }
        #boss-cast .bc-fill { height: 100%; width: 100%; transform-origin:left; transform:scaleX(0); background: linear-gradient(90deg, #ff9a2e, #ffd56b); }
        #boss-cast .bc-hint { font-size: 11px; color: #9ef0ff; margin-top: 2px; text-align: center; letter-spacing: 0.5px; }
        #boss-phase-label { font-size: 10px; color: #ff99a8; letter-spacing: 1px; }
        .mmo-wp-btn { display:block; width:100%; text-align:left; margin-bottom:4px; }
        .mmo-wp-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        
      `;
      document.head.appendChild(css);
      const banner = document.createElement('div');
      banner.id = 'mmo-zone-banner';
      banner.innerHTML = '<div class="zb-title"></div><div class="zb-sub"></div>';
      document.body.appendChild(banner);
      // Zone pill: replace the 4 legacy warp buttons with map + quest buttons
      const pill = document.querySelector('.zone-warp-btns');
      if (pill) {
        pill.innerHTML = `
          <button class="mini-btn" onclick="window.game.openWorldMap(false)">🗺️ World Map [M]</button>
          <button class="mini-btn" onclick="window.game.openQuestLog()">📜 Quest Log [O]</button>
          <button class="mini-btn" onclick="window.game.openModal('inventory-modal')">🎒 Gear [I]</button>`;
        const lv = document.createElement('span');
        lv.id = 'hud-zone-level';
        lv.textContent = 'Sanctuary • Safe Zone';
        pill.parentNode.insertBefore(lv, pill);
      }
      const bossHud = document.getElementById('boss-hud');
      if (bossHud) {
        const cast = document.createElement('div');
        cast.id = 'boss-cast';
        cast.innerHTML = '<div class="bc-row"><span class="bc-name"></span><span class="bc-right"><span class="bc-break-badge"><kbd>F</kbd> BREAKER!</span><span class="bc-time"></span></span></div><div class="bc-track"><div class="bc-fill"></div></div><div class="bc-hint"></div>';
        bossHud.appendChild(cast);
      }
      // World map modal (Illuminated Obsidian & Gold Cartographic Atlas)
      if (!document.getElementById('mmo-map-css')) {
        const ms = document.createElement('style');
        ms.id = 'mmo-map-css';
        ms.textContent = `
          #mmo-map-modal .atlas-shell { display:flex; gap:18px; flex-wrap:wrap; max-width:1080px; padding:18px; }
          #mmo-map-modal .atlas-left { flex:1 1 560px; min-width:300px; }
          #mmo-map-modal .atlas-head { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,.09); }
          #mmo-map-modal .atlas-title { display:flex; align-items:center; gap:10px; margin:0; font:800 18px 'Cinzel',serif; letter-spacing:2px; color:#f8e6a0; text-transform:uppercase; }
          #mmo-map-modal .atlas-title img { width:26px; height:26px; border-radius:3px; border:1px solid rgba(255,255,255,.16); }
          #mmo-map-info { font:700 12px 'Plus Jakarta Sans',Inter,sans-serif; color:#b8c2d4; letter-spacing:.3px; }
          #mmo-map-canvas { width:100%; max-width:720px; aspect-ratio:1; border-radius:3px; border:1px solid rgba(154,164,184,.24); background:#090c14; box-shadow:0 0 0 1px rgba(4,5,9,.92), 0 14px 36px rgba(0,0,0,.65); display:block; }
          #mmo-map-modal .atlas-side { flex:0 1 280px; min-width:240px; display:flex; flex-direction:column; gap:10px; }
          #mmo-map-modal .atlas-sec-title { font:800 11px 'Cinzel',serif; letter-spacing:2.2px; color:#c9a452; text-transform:uppercase; margin:2px 0 4px; display:flex; align-items:center; gap:8px; }
          #mmo-map-modal .atlas-sec-title::after { content:''; flex:1; height:1px; background:linear-gradient(90deg,rgba(255,255,255,.14),transparent); }
          #mmo-map-inspector { padding:10px 12px; border-radius:3px; background:rgba(8,11,18,.78); border:1px solid rgba(255,255,255,.09); border-left:2px solid #c9a452; min-height:76px; }
          #mmo-map-inspector .mi-kicker { font:800 9.5px 'Plus Jakarta Sans',Inter,sans-serif; letter-spacing:1.8px; color:#c9a452; text-transform:uppercase; margin-bottom:3px; }
          #mmo-map-inspector .mi-title { font:700 13.5px 'Cinzel',serif; color:#f8e6a0; margin-bottom:3px; }
          #mmo-map-inspector .mi-sub { font:500 11.5px 'Plus Jakarta Sans',Inter,sans-serif; color:rgba(245,242,235,.72); line-height:1.4; }
          #mmo-map-quests { display:flex; flex-direction:column; gap:5px; max-height:175px; overflow-y:auto; padding-right:2px; }
          .mmo-q-card { display:flex; align-items:center; gap:8px; width:100%; padding:6px 9px; border-radius:3px; text-align:left; cursor:pointer;
            background:rgba(8,11,18,.78); border:1px solid rgba(255,255,255,.08); border-left:2px solid rgba(94,231,255,.55); color:#F5F2EB; transition:border-color .15s, transform .15s; }
          .mmo-q-card.tracked { border-color:rgba(255,213,107,.5); border-left-color:#ffd56b; background:rgba(201,164,82,.10); }
          .mmo-q-card.ready { border-left-color:#2ee68a; }
          .mmo-q-card:hover { border-color:rgba(255,213,107,.75); transform:translateX(2px); }
          .mmo-q-card .q-glyph { width:20px; height:20px; border-radius:50%; background:#0b0e17; border:1px solid currentColor; display:grid; place-items:center; font:800 11px Cinzel,serif; flex:none; }
          .mmo-q-card .q-meta { flex:1; min-width:0; display:flex; flex-direction:column; }
          .mmo-q-card .q-meta b { font:700 11.5px Cinzel,serif; color:#f8e6a0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .mmo-q-card .q-meta small { font:600 10px 'Plus Jakarta Sans',Inter,sans-serif; color:#9ef0ff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .mmo-q-card .q-go { font:800 9.5px Cinzel,serif; letter-spacing:1px; text-transform:uppercase; padding:2px 6px; border-radius:3px; background:rgba(94,231,255,.14); border:1px solid rgba(94,231,255,.45); color:#9ef0ff; flex:none; }
          #mmo-map-waypoints { display:flex; flex-direction:column; gap:6px; max-height:205px; overflow-y:auto; padding-right:2px; }
          .mmo-wp-card { display:flex; align-items:center; gap:9px; width:100%; padding:7px 10px; border-radius:3px; text-align:left; cursor:pointer;
            background:rgba(8,11,18,.74); border:1px solid rgba(255,255,255,.08); color:#F5F2EB; transition:border-color .15s, transform .15s; }
          .mmo-wp-card.known { border-color:rgba(255,255,255,.12); border-left:2px solid #c9a452; }
          .mmo-wp-card:not(:disabled):hover { border-color:rgba(201,164,82,.72); transform:translateX(2px); }
          .mmo-wp-card:disabled { opacity:.56; cursor:default; }
          .mmo-wp-card .wp-ico { width:24px; height:24px; border-radius:3px; border:1px solid rgba(94,231,255,.45); object-fit:cover; flex:0 0 24px; }
          .mmo-wp-card .wp-lock { width:24px; height:24px; border-radius:3px; background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.1); color:#6e788a; display:grid; place-items:center; flex:0 0 24px; }
          .mmo-wp-card .wp-meta { flex:1; min-width:0; display:flex; flex-direction:column; }
          .mmo-wp-card .wp-meta b { font:700 12px 'Cinzel',serif; color:#f5df98; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .mmo-wp-card .wp-meta small { font:600 10.5px 'Plus Jakarta Sans',Inter,sans-serif; color:#96a2b6; }
          .mmo-wp-card .wp-go { font:800 9.5px 'Cinzel',serif; letter-spacing:1.2px; text-transform:uppercase; padding:3px 7px; border-radius:3px; background:rgba(201,164,82,.16); border:1px solid rgba(201,164,82,.55); color:#f8e6a0; }
          .mmo-map-hint { font:500 11px 'Plus Jakarta Sans',Inter,sans-serif; color:rgba(245,242,235,.55); margin-top:4px; line-height:1.4; }
          #mmo-map-modal .atlas-legend { display:grid; grid-template-columns:1fr 1fr; gap:7px 10px; padding:10px; border-radius:3px; background:rgba(8,11,18,.74); border:1px solid rgba(255,255,255,.08); font:600 11px 'Plus Jakarta Sans',Inter,sans-serif; color:#c8cfd8; }
          #mmo-map-modal .atlas-legend .lg { display:flex; align-items:center; gap:7px; }
          #mmo-map-modal .atlas-legend .lg-dot { width:16px; height:16px; border-radius:50%; border:1.4px solid currentColor; background:#0b0e17; display:grid; place-items:center; font:800 10px Cinzel,serif; flex:none; }
          #mmo-map-modal .atlas-legend img { width:16px; height:16px; border-radius:50%; border:1px solid rgba(212,175,55,.5); }
          #mmo-map-modal .atlas-close { margin-top:auto; width:100%; }
          .touch-ui #mmo-map-modal .atlas-list { display:contents; }
          /* Desktop: the whole map always fits. It takes the window's height; title, inspector and lists sit
             beside it, and only the lists scroll. */
          body:not(.touch-ui) #mmo-map-modal { --side:clamp(236px, 100vw - 100dvh - 10px, 330px); --map:min(100dvh - 58px, 100vw - var(--side) - 76px, 960px); padding:12px; }
          body:not(.touch-ui) #mmo-map-modal .atlas-shell { display:grid; grid-template:auto minmax(0,1fr) / var(--map) var(--side); gap:10px 16px; width:auto; max-width:none; height:calc(var(--map) + 30px); max-height:none; padding:14px; overflow:hidden; }
          body:not(.touch-ui) #mmo-map-modal .atlas-left { display:contents; }
          body:not(.touch-ui) #mmo-map-canvas { grid-area:1 / 1 / 3 / 2; width:var(--map); height:var(--map); max-width:none; box-sizing:border-box; border-radius:2px; box-shadow:0 0 0 1px rgba(4,5,9,.92); }
          body:not(.touch-ui) #mmo-map-modal .atlas-head { grid-area:1 / 2; flex-direction:column; align-items:stretch; gap:3px; margin:0; padding-bottom:7px; }
          body:not(.touch-ui) #mmo-map-modal .atlas-title { font-size:15px; letter-spacing:1.2px; gap:8px; white-space:nowrap; }
          body:not(.touch-ui) #mmo-map-modal .atlas-title img { width:22px; height:22px; border-radius:2px; }
          body:not(.touch-ui) #mmo-map-modal .atlas-side { grid-area:2 / 2; min-width:0; min-height:0; gap:9px; }
          body:not(.touch-ui) #mmo-map-inspector { flex:none; box-sizing:border-box; height:94px; min-height:0; overflow:hidden; border-radius:2px; padding:8px 11px; }
          body:not(.touch-ui) #mmo-map-inspector .mi-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          body:not(.touch-ui) #mmo-map-inspector .mi-sub { display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; line-height:1.32; }
          body:not(.touch-ui) #mmo-map-modal .atlas-list { flex:1 1 0; min-height:0; overflow-y:auto; padding-right:5px; display:flex; flex-direction:column; gap:7px; }
          body:not(.touch-ui) #mmo-map-modal .atlas-list > * { flex:none; }
          body:not(.touch-ui) :is(#mmo-map-quests, #mmo-map-waypoints) { max-height:none; overflow:visible; padding:0; gap:5px; }
          body:not(.touch-ui) :is(.mmo-q-card, .mmo-wp-card) { border-radius:2px; }
          body:not(.touch-ui) #mmo-map-modal .atlas-legend { flex:none; border-radius:2px; padding:8px 10px; gap:6px 8px; font-size:10.5px; white-space:nowrap; }
          body:not(.touch-ui) #mmo-map-modal .atlas-close { flex:none; margin-top:0; }
          @media (max-height:640px) {
            body:not(.touch-ui) #mmo-map-modal .atlas-key { display:none; }
            body:not(.touch-ui) #mmo-map-modal .atlas-legend { grid-template-columns:auto auto auto; padding:6px 8px; gap:4px 8px; font-size:10px; }
            body:not(.touch-ui) #mmo-map-inspector { height:82px; padding:6px 10px; }
            body:not(.touch-ui) .mmo-q-card { padding:4px 8px; }
            body:not(.touch-ui) .mmo-wp-card { padding:4px 8px; }
            body:not(.touch-ui) #mmo-map-modal .atlas-close { padding:6px 12px; font-size:12px; }
          }
        `;
        document.head.appendChild(ms);
      }
      const modal = document.createElement('div');
      modal.id = 'mmo-map-modal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-box atlas-shell">
          <div class="atlas-left">
            <div class="atlas-head">
              <h2 class="atlas-title"><img src="${ASSET}icons/ui_scroll.webp" alt=""/>Realm of Ashenvale</h2>
              <span id="mmo-map-info"></span>
            </div>
            <canvas id="mmo-map-canvas" width="760" height="760"></canvas>
          </div>
          <div class="atlas-side">
            <div id="mmo-map-inspector">
              <div class="mi-kicker">ATLAS INSPECTOR</div>
              <div class="mi-title">Hover a landmark</div>
              <div class="mi-sub">Point at quests, waystones, or boss lairs — click a quest pin to track & navigate.</div>
            </div>
            <div class="atlas-list">
              <div class="atlas-sec-title">Quests</div>
              <div id="mmo-map-quests"></div>
              <div class="atlas-sec-title">Waystones</div>
              <div id="mmo-map-waypoints"></div>
            </div>
            <div class="atlas-sec-title atlas-key">Chart Key</div>
            <div class="atlas-legend">
              <span class="lg"><img src="${ASSET}icons/crest_vanguard.webp" alt=""/>Bastion</span>
              <span class="lg"><img src="${ASSET}icons/ui_portal.webp" alt=""/>Waystone</span>
              <span class="lg"><img src="${ASSET}icons/ui_skull.webp" alt=""/>Zone Boss</span>
              <span class="lg"><img src="${ASSET}icons/ui_crown.webp" alt=""/>World Boss</span>
              <span class="lg"><i class="lg-dot" style="color:#9ef0ff">✦</i>Objective</span>
              <span class="lg"><i class="lg-dot" style="color:#ffd56b">!</i>Giver / Turn-In</span>
            </div>
            <button class="cta-btn atlas-close" onclick="window.game.closeModals(true)">Close Atlas</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) this.closeModals(true); });
      window.addEventListener('resize', () => { if (modal.classList.contains('active')) this._refreshWorldMap(); });
    }
  });

  // Audio: let zones choose music/ambience directly
  if (typeof ChronoAudioEngine !== 'undefined') {
    const ap = ChronoAudioEngine.prototype;
    ap.fadeZoneAmbience = function () {
      if (this.ctx && this.amb.src) {
        const old = this.amb, now = this.ctx.currentTime;
        old.gain.gain.setTargetAtTime(0, now, 0.8);
        setTimeout(() => { try { old.src.stop(); } catch (e) { /* already stopped */ } }, 4000);
        this.amb = { current: null, src: null, gain: null };
      } else if (this.amb) this.amb.current = null;
    };
    ap.setZoneAudio = function (music, amb, zoneId) {
      const map = { town: 'ashenvale_bastion', catacombs: 'bestiary_catacombs', breach: 'astral_breach', citadel: 'boss_citadel' };
      this._forcedMusic = music;
      // Outside town, don't carry street sounds into open country.
      const field = this.soundscape?.(zoneId);
      if (!field && amb === 'wild') {
        this.zone = 'wild';
        this.fadeZoneAmbience();
        if (this.ctx && !this.bossActive) this._crossfadeMusic(music);
        return;
      }
      this.setZone(field || map[amb] || 'ashenvale_bastion');
      if (this.ctx && !this.bossActive) this._crossfadeMusic(music);
    };
    const origZoneTrack = ap._zoneTrack;
    ap._zoneTrack = function (zone) { return this._forcedMusic || origZoneTrack.call(this, zone); };
    const origStep = ap.playFootstep;
    ap.playFootstep = function (zone) {
      if (!this.ctx || this.muted) return;
      let surf = ['grass', 'stone', 'metal', 'gravel'].includes(zone) ? zone : null;
      // Enable the new surface routing only when the optional bank is ready.
      if (this.buffers?.step_sand_1 && this.buffers.step_sand_2) {
        if (window.CR_IN_COVE) surf = 'sand';
        else if (surf === 'grass' && this.buffers.step_stone_1 && this.buffers.step_stone_2) {
          // Match mmo_terrain's fortRect, southBlvd and northApron midpoints.
          // The town safe radius extends well into the surrounding grass.
          const pos = window.game?.player?.pos;
          if (pos) {
            const x = Math.abs(pos.x), z = pos.z;
            if ((x < 23.1 && z > -9.2 && z < 30.2) ||
                (x < 4.5 && z >= 30.2 && z < 40.5) ||
                (x < 3.8 && z > -14.25 && z <= -9.2)) surf = 'stone';
          }
        }
      }
      if (!surf) return origStep.call(this, zone);
      const idx = this._lastStepIdx[surf] === 1 ? 2 : 1;
      this._lastStepIdx[surf] = idx;
      this.playSample(`step_${surf}_${idx}`, 0.92 + Math.random() * 0.16, 0.3 + Math.random() * 0.06);
    };
  }

  window.MMOWorldGen = WorldGen;
})();
