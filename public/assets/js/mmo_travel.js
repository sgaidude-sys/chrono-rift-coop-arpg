/* =============================================================================
 * Chrono-Rift — travel: swimming + mounts
 *
 *  Swimming
 *   • In water deeper than ~1.3 m the hero floats at the surface instead of
 *     walking on the lake bed: a front crawl (one shoulder rolls out of the water, then the other) blends
 *     into a standing scull, with spray, a wake and a filtered splash as each hand goes in. No attacks,
 *     dodges or jumps while swimming. The camera stays above the surface and comes closer.
 *     Remote heroes swim too (derived from position).
 *
 *  Mounts (two per player, unlocked by level)
 *   • B  Ashen Steed  (land, Lv 5)  — ×1.9 speed, follows the ground.
 *        (Quaternius CC0 horse, models/mounts/horse.glb)
 *   • N  Ember Drake  (flying, Lv 15) — ×2.7 speed, cruises ~11 m above the
 *        terrain over water and hills (zone borders still apply).
 *        ("Low Poly Flying Dragon" by CarolaBug, CC BY 4.0, models/mounts/ember_drake.glb)
 *   • Mount/dismount with the key again, the HUD buttons, or by attacking.
 *     Can't mount in combat (recently hit / hostile mobs hunting you) or while
 *     swimming (the drake can take off from water). Taking a hit dismounts;
 *     a land mount walking into deep water dismounts and you swim.
 *   • Mount state is shared in player_state, so co-op partners see your mount.
 * ============================================================================= */
(function () {
  'use strict';
  const M = window.MMO || {};
  const W = M.WORLD || {};
  const WL = W.waterLevel !== undefined ? W.waterLevel : -2.0;
  const SWIM_CAM = 5.9;                       // the camera's boom while swimming (m)
  const SWIM_IN = 1.32, SWIM_OUT = 1.18;      // water depth hysteresis (m)
  // phones load the lighter copies (fewer triangles, smaller textures)
  const PHONE = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || new URLSearchParams(location.search).get('fx') === 'low';
  const LITE = PHONE ? '_lite' : '';
  const MOUNTS = {
    // armoured grey steed (Tripo, animated in Blender): ~1 unit long, 0.83 tall; saddle seat at 0.78
    land: { id: 'land', key: 'B', name: 'Ashen Steed', model: 'mount/ashen_steed', file: 'models/mounts/ashen_steed' + LITE + '.glb?v=1', clips: { idle: 'Idle_Loop', move: 'Gallop' }, unlock: 5, speed: 1.9, height: 2.2, seat: 0.78, seatZ: -0.06, tint: 0xffffff },
    // ember drake (Tripo, laid flat and animated in Blender): wingspan ~1, belly at y = 0, head toward +z
    fly: { id: 'fly', key: 'N', name: 'Ember Drake', model: 'mount/drake', file: 'models/mounts/drake' + LITE + '.glb?v=1', clips: { idle: 'Idle_Loop', move: 'Fly' },
      unlock: 15, speed: 2.7, scale: 8, offset: [0, 0, 0], seat: 0.38, seatZ: 0.24, alt: 11, idleRate: 1, tint: 0xffffff,
      // the model is built rolled 6.3 degrees (left wing high, in the rest pose and every clip): level it, pivoting on the saddle
      roll: 6.34 * Math.PI / 180, rollY: 8 * 0.165 }
  };
  const ICON = {
    land: '<svg viewBox="0 0 24 24"><path d="M4 15c1-4 4-6 8-6h3l3-3 1 4-2 2v3l-2 3M8 15v4M14 17v2M6 9l2-3"/></svg>',
    fly: '<svg viewBox="0 0 24 24"><path d="M12 13c-1-4-4-7-9-7 2 2 3 4 3 7 2-1 4-1 6 0zM12 13c1-4 4-7 9-7-2 2-3 4-3 7-2-1-4-1-6 0zM12 13v6"/></svg>'
  };
  const CSS = `
  #travel-bar { position: fixed; left: 50%; bottom: 108px; transform: translateX(-50%); display: flex; gap: 10px; z-index: 13; pointer-events: none; }
  #travel-bar button { pointer-events: auto; all: unset; box-sizing: border-box; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; position: relative;
    background: rgba(14,17,23,.55); border: 1px solid rgba(212,175,55,.45); box-shadow: 0 2px 10px rgba(0,0,0,.45); transition: transform .18s, border-color .18s, background .18s; pointer-events: auto; }
  #travel-bar button:hover { transform: translateY(-2px); border-color: #D4AF37; }
  #travel-bar button.on { background: rgba(212,175,55,.28); border-color: #F5F2EB; }
  #travel-bar button.locked { opacity: .45; cursor: default; }
  #travel-bar svg { width: 20px; height: 20px; fill: none; stroke: #F5F2EB; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  #travel-bar kbd { position: absolute; bottom: -7px; right: -5px; font: 700 9px 'Plus Jakarta Sans', sans-serif; color: #F5F2EB; background: rgba(14,17,23,.9); border: 1px solid rgba(245,242,235,.4); border-radius: 3px; padding: 0 4px; }
  #travel-bar .lv { position: absolute; top: -8px; left: 50%; transform: translateX(-50%); font: 700 9px 'Plus Jakarta Sans', sans-serif; color: #D4AF37; white-space: nowrap; text-shadow: 0 1px 2px #000; }
  body.touch-ui #travel-bar { left: auto; right: 12px; bottom: auto; top: 46%; flex-direction: column; transform: none; }
  body.touch-ui #travel-bar kbd { display: none; }
  body.cr-title-on #travel-bar, body.hs-open #travel-bar, body.epic-cine #travel-bar { visibility: hidden; }
  `;

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, getMoveSpeedMult: GP.getMoveSpeedMult,
    useSkill: GP.useSkill, dodgeRoll: GP.dodgeRoll, cameraRig: GP.cameraRig, renderFrame: GP.renderFrame,
    playEntityAnim: GP.playEntityAnim, damagePlayer: GP.damagePlayer, buildPlayerStatePayload: GP.buildPlayerStatePayload,
    handleRemotePlayerState: GP.handleRemotePlayerState, gainXP: GP.gainXP, attachWeaponsToEntity: GP.attachWeaponsToEntity
  };
  const _v = new THREE.Vector3();
  const swimEuler = new THREE.Euler(), swimQ = new THREE.Quaternion();
  const swimDir = new THREE.Vector3(), swimAxis = new THREE.Vector3(0,1,0);
  const swimParent = new THREE.Quaternion(), swimDelta = new THREE.Quaternion();
  const swimNoise = new WeakMap();
  const swimDrops = { cols:[0xe6fbff,0xbfeaff,0x92cfe2], speed:[.8,2.3], life:[.2,.42], grav:8, width:.018, upBias:.72 };
  const entryDrops = { ...swimDrops, speed:[1.6,4.1], life:[.26,.53], grav:10, width:.027 };

  // Override locomotion from the bind pose. The rig's local +Y follows
  // each bone. Aim in hero space so left and right rest rotations can differ.
  function aimSwim(b, rest, root, x,y,z) {
    if (!b || !rest) return;
    swimParent.identity();
    for (let p=b.parent; p && p!==root; p=p.parent) swimParent.premultiply(p.quaternion);
    swimDir.set(x,y,z).normalize().applyQuaternion(swimParent.invert()).applyQuaternion(swimQ.copy(rest.q).invert());
    b.quaternion.copy(rest.q).multiply(swimDelta.setFromUnitVectors(swimAxis,swimDir));
  }
  function swimJoint(b, rest, x=0, y=0, z=0) {
    if (b && rest) b.quaternion.copy(rest.q).multiply(swimQ.setFromEuler(swimEuler.set(x,y,z)));
  }
  const swimBend = (b, x, y) => { if (b) b.quaternion.multiply(swimQ.setFromEuler(swimEuler.set(x,y,0))); };
  const rideStill = ['pelvis','clavicle_l','clavicle_r'];
  const swimSides = ['l','r'];
  const wetWeapons = (hand, wet) => {
    if (!hand) return;
    for (const child of hand.children) {
      if (!child.userData.isAttachedWeapon) continue;
      if (wet && child.visible) { child.visible=false; child.userData.swimHidden=true; }
      if (!wet && child.userData.swimHidden) { child.visible=true; delete child.userData.swimHidden; }
    }
  };
  const _r0 = new THREE.Vector3(), _r1 = new THREE.Vector3(), _rSide = new THREE.Vector3(), _rPt = new THREE.Vector3();
  const depthAt = (g, x, z) => WL - (g.terrainVisualHeight ? g.terrainVisualHeight(x, z) : 0);

  // ---- Dynamic 3D Leather Reins connecting rider's hands to mount bridle/harness ----
  const REIN_SEGS = 8;
  function makeReinStrapMat(isFly) {
    const mat = new THREE.MeshStandardMaterial({
      color: isFly ? 0x5c2b1a : 0x3b2416,
      roughness: 0.62,
      metalness: 0.16,
      side: THREE.DoubleSide
    });
    if (window.makeAnimeMaterial) window.makeAnimeMaterial(mat, { preserveMetal: true });
    return mat;
  }
  function buildMountReins(isFly) {
    const grp = new THREE.Group();
    grp.visible = false;
    grp.frustumCulled = false;
    const mat = makeReinStrapMat(isFly);
    const sides = [0, 1].map(() => {
      const geo = new THREE.PlaneGeometry(1, 1, 1, REIN_SEGS);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.isReins = true;
      grp.add(mesh);
      return mesh;
    });
    return { grp, sides, mat, isFly };
  }
  function updateMountReins(game, mt, ent, bob) {
    const R = mt.reins;
    if (!R || !mt.ready || !ent.meshRoot || !ent.meshRoot.visible) {
      if (R) R.grp.visible = false;
      return;
    }
    const B = game.travelBones(ent);
    const hl = B.index_01_l || B.hand_l || ent.handLeftBone;
    const hr = B.index_01_r || B.hand_r || ent.handRightBone;
    if (!hl || !hr) { R.grp.visible = false; return; }
    ent.meshRoot.updateMatrixWorld(true);
    mt.root.updateMatrixWorld(true);
    const yaw = mt.root.rotation.y || 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    _rSide.set(rx * 0.011, 0.008, rz * 0.011);
    const anchY = (R.isFly ? 1.44 : 1.88) + bob * 0.4;
    const anchZ = R.isFly ? 0.96 : 0.86;
    const anchX = R.isFly ? 0.22 : 0.14;
    for (let s = 0; s < 2; s++) {
      (s ? hr : hl).getWorldPosition(_r0);
      _r1.set(s ? -anchX : anchX, anchY, anchZ).applyMatrix4(mt.root.matrixWorld);
      const mesh = R.sides[s];
      const attr = mesh.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i <= REIN_SEGS; i++) {
        const t = i / REIN_SEGS;
        _rPt.lerpVectors(_r0, _r1, t);
        _rPt.y -= 0.075 * 4.0 * t * (1.0 - t);
        const idx0 = i * 2 * 3, idx1 = (i * 2 + 1) * 3;
        arr[idx0]     = _rPt.x - _rSide.x; arr[idx0 + 1] = _rPt.y - _rSide.y; arr[idx0 + 2] = _rPt.z - _rSide.z;
        arr[idx1]     = _rPt.x + _rSide.x; arr[idx1 + 1] = _rPt.y + _rSide.y; arr[idx1 + 2] = _rPt.z + _rSide.z;
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    R.grp.visible = true;
  }

  // ---- Phase 7: Cel-Shaded Mount Palette, Ground Hoof-Sigil & Elemental Trail Ring-Buffer ----
  function mountPaletteFor(game, ent, id) {
    const def = id === 'fly'
      ? { rim: 0xffaa42, colA: 0xff6218, colB: 0xffe478, dust: 0xffa64d }
      : { rim: 0x72ecff, colA: 0x36e6ff, colB: 0xffe38a, dust: 0xd8d0be };
    const C = game && game.cosOf ? game.cosOf(ent) : null;
    const COS = window.CR_GACHA && window.CR_GACHA.COS;
    const tr = C && COS && COS[C.tr];
    if (tr && tr.col !== undefined) {
      if (tr.col < 0) {
        const h = (performance.now() / 2400) % 1;
        const c1 = new THREE.Color().setHSL(h, 0.92, 0.62);
        const c2 = new THREE.Color().setHSL((h + 0.18) % 1, 0.92, 0.72);
        return { rim: c1.getHex(), colA: c1.getHex(), colB: c2.getHex(), dust: c2.getHex(), prism: true };
      }
      const c1 = new THREE.Color(tr.col);
      const c2 = c1.clone().lerp(new THREE.Color(0xffffff), 0.42);
      return { rim: c1.getHex(), colA: c1.getHex(), colB: c2.getHex(), dust: c2.getHex() };
    }
    return def;
  }

  function buildMountHoofHalo(pal) {
    const u = {
      uTime: { value: 0 },
      uSpeed: { value: 0 },
      uColA: { value: new THREE.Color(pal.colA) },
      uColB: { value: new THREE.Color(pal.colB) }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vec3 transformed = position;
          #include <project_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uSpeed; uniform vec3 uColA; uniform vec3 uColB;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0 || r < 0.34) discard;
          float ang = atan(vUv.y, vUv.x);
          float spin = ang - uTime * (1.2 + uSpeed * 2.4);
          float outer = smoothstep(0.055, 0.0, abs(r - 0.88)) * (0.55 + 0.45 * cos(spin * 2.0));
          float inner = smoothstep(0.032, 0.0, abs(r - 0.66)) * 0.60;
          float ticks = smoothstep(0.84, 0.96, cos(spin * 8.0)) * smoothstep(0.68, 0.72, r) * smoothstep(0.85, 0.80, r);
          float glow = pow(max(0.0, 1.0 - abs(r - 0.78) * 3.8), 2.2) * 0.34;
          float m = clamp(outer + inner + ticks * 0.85 + glow, 0.0, 1.0);
          float a = m * (0.34 + uSpeed * 0.32);
          if (a < 0.02) discard;
          vec3 col = mix(uColA, uColB, clamp(ticks * 0.7 + outer * 0.45, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.15, clamp(a, 0.0, 0.82));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 3.25).rotateX(-Math.PI / 2), mat);
    mesh.position.set(0, 0.06, 0.05);
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    mesh.userData.haloU = u;
    return mesh;
  }

  function buildMountTrailSystem(pal, isFly) {
    const count = PHONE ? 38 : 76;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const age = new Float32Array(count);
    const life = new Float32Array(count);
    const size = new Float32Array(count);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { age[i] = 99; life[i] = 1; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aFrac', new THREE.BufferAttribute(new Float32Array(count), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPSize: { value: Math.min(2, window.devicePixelRatio || 1) } },
      vertexShader: `
        #include <common>
        uniform float uPSize;
        attribute vec3 aColor; attribute float aFrac; attribute float aSize;
        varying vec3 vCol; varying float vAlpha;
        void main() {
          vCol = aColor;
          vAlpha = aFrac < 1.0 ? (smoothstep(0.0, 0.14, aFrac) * (1.0 - smoothstep(0.35, 1.0, aFrac))) : 0.0;
          vec3 transformed = position;
          #include <project_vertex>
          float grow = 0.72 + 0.55 * (1.0 - aFrac);
          gl_PointSize = vAlpha > 0.01 ? clamp(aSize * grow * uPSize / max(1.0, -mvPosition.z * 0.075), 2.5, 28.0) : 0.0;
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vAlpha;
        void main() {
          if (vAlpha < 0.015) discard;
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float d = length(uv);
          if (d > 1.0) discard;
          float core = smoothstep(0.42, 0.0, d);
          float star = max(0.0, 1.0 - (abs(uv.x) + abs(uv.y)) * 0.92);
          float glow = pow(1.0 - d, 2.0);
          float a = clamp((glow * 0.75 + core * 0.55 + star * 0.35) * vAlpha, 0.0, 0.92);
          gl_FragColor = vec4(vCol * (1.12 + core * 0.38), a);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 14;
    pts.frustumCulled = false;
    return {
      pts, geo, mat, count, pos, vel, age, life, size, col,
      frac: geo.attributes.aFrac.array,
      head: 0, emitAcc: 0, isFly, pal,
      cA: new THREE.Color(pal.colA), cB: new THREE.Color(pal.colB), cD: new THREE.Color(pal.dust)
    };
  }

  function spawnMountParticle(tr, wx, wy, wz, vx, vy, vz, maxLife, sz, colorObj) {
    const i = tr.head;
    tr.head = (tr.head + 1) % tr.count;
    tr.pos[i * 3] = wx; tr.pos[i * 3 + 1] = wy; tr.pos[i * 3 + 2] = wz;
    tr.vel[i * 3] = vx; tr.vel[i * 3 + 1] = vy; tr.vel[i * 3 + 2] = vz;
    tr.age[i] = 0; tr.life[i] = maxLife; tr.size[i] = sz;
    tr.frac[i] = 0.01;
    tr.col[i * 3] = colorObj.r; tr.col[i * 3 + 1] = colorObj.g; tr.col[i * 3 + 2] = colorObj.b;
  }

  function tickMountTrail(game, tr, ent, mt, dt, moving, pal) {
    if (!tr || !ent || !mt) return;
    tr.cA.setHex(pal.colA); tr.cB.setHex(pal.colB); tr.cD.setHex(pal.dust);
    const yaw = ent.meshRoot ? ent.meshRoot.rotation.y : (ent.yaw || 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const px = ent.pos.x, pz = ent.pos.z, alt = mt.alt || 0;
    const baseY = (game && game.terrainVisualHeight) ? game.terrainVisualHeight(px, pz) : 0;
    const rate = tr.isFly ? (moving ? (PHONE ? 26 : 48) : (PHONE ? 8 : 16)) : (moving ? (PHONE ? 24 : 44) : (PHONE ? 5 : 10));
    tr.emitAcc += dt * rate;
    while (tr.emitAcc >= 1) {
      tr.emitAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const j = (Math.random() - 0.5);
      if (tr.isFly) {
        // Dual Ember Drake wingtip ember ribbons + dorsal tail flame stream
        const tailPick = Math.random() < 0.28;
        if (tailPick) {
          const wx = px - fx * 2.8 + rx * j * 0.35;
          const wz = pz - fz * 2.8 + rz * j * 0.35;
          spawnMountParticle(tr, wx, baseY + alt + 0.38 + j * 0.22, wz, -fx * 1.6 + j * 0.5, 0.7 + Math.random() * 0.8, -fz * 1.6 + j * 0.5, 0.55 + Math.random() * 0.35, moving ? 16.5 : 11.5, Math.random() < 0.55 ? tr.cA : tr.cB);
        } else {
          const span = 2.65 + Math.random() * 0.55;
          const flapY = Math.sin((ent._trvT || 0) * (moving ? 6.2 : 3.2)) * (moving ? 0.85 : 0.45);
          const wx = px + rx * side * span - fx * (0.25 + Math.random() * 0.4);
          const wz = pz + rz * side * span - fz * (0.25 + Math.random() * 0.4);
          spawnMountParticle(tr, wx, baseY + alt + 0.95 + flapY + j * 0.2, wz, -fx * (moving ? 2.4 : 0.6) + rx * side * 0.35, 0.35 + Math.random() * 0.55, -fz * (moving ? 2.4 : 0.6) + rz * side * 0.35, moving ? 0.68 : 0.48, moving ? 15.0 : 10.5, Math.random() < 0.65 ? tr.cA : tr.cB);
        }
      } else {
        // Ashen Steed hoof elemental sparks + warm ground gallop speed-streaks
        const isSpark = Math.random() < 0.72;
        const back = moving ? (0.72 + Math.random() * 0.45) : (j * 0.95);
        const lat = side * (0.24 + Math.random() * 0.22);
        const wx = px - fx * back + rx * lat;
        const wz = pz - fz * back + rz * lat;
        const ty = (game && game.terrainVisualHeight) ? game.terrainVisualHeight(wx, wz) : baseY;
        const wy = ty + (moving ? (0.12 + Math.random() * 0.28) : (0.14 + Math.random() * 0.35));
        const spdB = moving ? (1.8 + Math.random() * 1.4) : 0.25;
        spawnMountParticle(tr, wx, wy, wz, -fx * spdB + rx * side * 0.45, (isSpark ? 0.85 : 0.45) + Math.random() * 0.8, -fz * spdB + rz * side * 0.45, moving ? (0.48 + Math.random() * 0.28) : 0.62, isSpark ? (moving ? 14.0 : 10.0) : 16.5, isSpark ? (Math.random() < 0.6 ? tr.cA : tr.cB) : tr.cD);
      }
    }
    const grav = tr.isFly ? -0.55 : -1.1;
    for (let i = 0; i < tr.count; i++) {
      if (tr.age[i] >= tr.life[i]) { tr.frac[i] = 1.0; continue; }
      tr.age[i] += dt;
      const f = tr.age[i] / tr.life[i];
      if (f >= 1.0) { tr.frac[i] = 1.0; continue; }
      tr.frac[i] = f;
      tr.pos[i * 3] += tr.vel[i * 3] * dt;
      tr.pos[i * 3 + 1] += tr.vel[i * 3 + 1] * dt;
      tr.pos[i * 3 + 2] += tr.vel[i * 3 + 2] * dt;
      tr.vel[i * 3 + 1] += grav * dt;
      tr.vel[i * 3] *= (1 - dt * 1.2);
      tr.vel[i * 3 + 2] *= (1 - dt * 1.2);
    }
    tr.geo.attributes.position.needsUpdate = true;
    tr.geo.attributes.aColor.needsUpdate = true;
    tr.geo.attributes.aFrac.needsUpdate = true;
    tr.geo.attributes.aSize.needsUpdate = true;
  }

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initTravel(); } catch (e) { console.warn('[Travel] init failed', e); }
    },

    initTravel() {
      if (this._trv) return;
      const st = document.createElement('style'); st.id = 'travel-css'; st.textContent = CSS; document.head.appendChild(st);
      const bar = document.createElement('div'); bar.id = 'travel-bar';
      bar.innerHTML = Object.values(MOUNTS).map(d => `<button type="button" data-m="${d.id}" aria-label="${d.name}">${ICON[d.id]}<kbd>${d.key}</kbd><span class="lv"></span></button>`).join('');
      document.body.appendChild(bar);
      bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.toggleMount(b.dataset.m); });
      this._trv = { bar, camLift: 0, camLiftApplied: 0, lastHitAt: -1e9, unlockedSeen: {} };
      try { this._trv.unlockedSeen = JSON.parse(localStorage.getItem('cr_mounts_seen') || '{}'); } catch (e) { /* storage blocked */ }
      window.addEventListener('keydown', (e) => {
        if (e.repeat || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return;
        if (!this.isInWorld || this.isAnyModalOpen || this.cutsceneActive) return;
        const k = e.key.toLowerCase();
        if (k === 'b') { e.preventDefault(); e.stopImmediatePropagation(); this.toggleMount('land'); }
        else if (k === 'n') { e.preventDefault(); e.stopImmediatePropagation(); this.toggleMount('fly'); }
      }, true);
      this.refreshTravelBar();
    },

    // ======================================================================
    // Mounts
    // ======================================================================
    mountUnlocked(id) {
      const d = MOUNTS[id]; return !!d && (this.player.level || 1) >= d.unlock;
    },

    inCombatForMount() {
      const p = this.player;
      if (performance.now() - this._trv.lastHitAt < 4000) return true;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m.dead && m.hp > 0 && m.aggroTimer > 0 && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 22) return true;
      }
      return false;
    },

    toggleMount(id) {
      const p = this.player;
      if (!p || p.dead) return;
      if (p._mount && (p._mount.id === id || !id)) { this.dismount(true); return; }
      const d = MOUNTS[id]; if (!d) return;
      if (!this.mountUnlocked(id)) { this.travelToast(`${d.name} unlocks at level ${d.unlock}`); return; }
      if (this.inCombatForMount()) { this.travelToast("Can't mount while in combat"); return; }
      if (p._swim && id === 'land') { this.travelToast("Can't ride the steed while swimming"); return; }
      if (p._mount) this.dismount(false);
      this.mountEntity(p, id, true);
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);
      this.refreshTravelBar();
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);   // also refresh presence so it can't re-mount us
    },

    dismount(fx) {
      const p = this.player;
      if (!p._mount) return;
      this.unmountEntity(p, fx);
      this.refreshTravelBar();
      if (this.broadcastPlayerState) this.broadcastPlayerState(false);
    },

    mountEntity(ent, id, local) {
      const d = MOUNTS[id]; if (!d || !ent.meshRoot) return;
      const pal = mountPaletteFor(this, ent, id);
      const mt = { id, d, root: new THREE.Group(), mixer: null, actions: {}, cur: '', alt: 0, k: 0, ready: false, animeMats: [] };
      ent._mount = mt;
      // Start local audio before building the trail or loading the mount GLB.
      if (local) {
        this.mountSound(ent, d, true);
        this.audio?.rideInput?.(this);
      }
      // Cancel foot sprint immediately, before the next movement and camera update.
      if (ent === this.player) { this._sprinting = false; this._moveHeld = 0; }
      mt.owner = ent;
      (this._trvMounts = this._trvMounts || new Set()).add(mt);
      this.scene.add(mt.root);
      mt.root.position.copy(ent.pos);
      // Phase 7: Engraved elemental hoof-sigil halo under Ashen Steed + continuous GPU elemental gallop/flight trail
      if (id === 'land') {
        mt.halo = buildMountHoofHalo(pal);
        mt.root.add(mt.halo);
      }
      mt.trail = buildMountTrailSystem(pal, id === 'fly');
      this.scene.add(mt.trail.pts);
      mt.reins = buildMountReins(id === 'fly');
      this.scene.add(mt.reins.grp);
      this.loadMountModel(d, (ok) => {
        if (ent._mount !== mt) return;
        if (!ok) {
          if (ent===this.player) {
            this.dismount(false);
            this.travelToast('Mount unavailable. Try summoning again.');
          } else this.unmountEntity(ent,false);
          return;
        }
        const tpl = this.modelCache[d.model];
        const c = (typeof cloneSkinnedModel === 'function') ? cloneSkinnedModel(tpl) : tpl.clone();
        if (d.scale) { c.scale.setScalar(d.scale); c.position.set(d.offset[0], d.offset[1], d.offset[2]); }
        if (d.roll) { c.rotation.z = d.roll; c.position.x += (d.rollY || 0) * Math.sin(d.roll); c.position.y += (d.rollY || 0) * (1 - Math.cos(d.roll)); }
        else {
          const s = d.height / (tpl.userData.rawHeight || 1);
          c.scale.setScalar(s);
          c.position.y = -(tpl.userData.minY || 0) * s;
        }
        const tc = new THREE.Color(d.tint);
        const rimStrength = local ? 0.96 : 0.78;
        c.traverse((o) => {
          o.frustumCulled = false;
          if (o.isMesh) {
            o.castShadow = true;
            o.material = o.material.clone();
            if (o.isSkinnedMesh) o.material.skinning = true;
            if (o.material.color && d.tint !== 0xffffff) o.material.color.lerp(tc, 0.3);
            // Phase 7: Cel-shaded anime 2-step ramp + silhouette rim-light matching heroes!
            if (window.makeAnimeMaterial) {
              window.makeAnimeMaterial(o.material, { heroRim: rimStrength, heroCol: pal.rim, preserveMetal: true });
              mt.animeMats.push(o.material);
            }
          }
        });
        mt.root.add(c); mt.model = c;
        const clips = (this.modelAnimClips && this.modelAnimClips[d.model]) || {};
        mt.mixer = new THREE.AnimationMixer(c);
        ['idle', 'move'].forEach((k) => { const cl = clips[d.clips[k]]; if (cl) mt.actions[k] = mt.mixer.clipAction(cl); });
        mt.ready = true;
      });
      if (local || this.near(ent, 60)) this.mountPuff(ent, d, true, local);
      if (local) this.travelToast(d.name);
    },

    unmountEntity(ent, fx) {
      const mt = ent._mount; if (!mt) return;
      ent._mount = null;
      this.audio?.stopRide?.(mt);
      if (fx && this.near(ent, 60)) this.mountPuff(ent, mt.d, false);
      this.disposeMount(mt);
      if (ent.glbNode) { ent.glbNode.position.x = ent.glbNode.position.z = ent.glbNode.rotation.x = ent.glbNode.rotation.z = 0; }
      if (ent.meshRoot) ent.meshRoot.position.y = ent.pos.y || 0;
      this.stowWeapons(ent, false);
    },

    disposeMount(mt) {
      this.audio?.stopRide?.(mt);
      if (this._trvMounts) this._trvMounts.delete(mt);
      this.scene.remove(mt.root);
      if (mt.trail) {
        if (mt.trail.pts && mt.trail.pts.parent) mt.trail.pts.parent.remove(mt.trail.pts);
        if (mt.trail.geo) mt.trail.geo.dispose();
        if (mt.trail.mat) mt.trail.mat.dispose();
        mt.trail = null;
      }
      if (mt.reins) {
        if (mt.reins.grp && mt.reins.grp.parent) mt.reins.grp.parent.remove(mt.reins.grp);
        mt.reins.sides.forEach((m) => { if (m.geometry) m.geometry.dispose(); });
        if (mt.reins.mat) mt.reins.mat.dispose();
        mt.reins = null;
      }
      if (mt.halo) {
        if (mt.halo.geometry) mt.halo.geometry.dispose();
        if (mt.halo.material) mt.halo.material.dispose();
        mt.halo = null;
      }
      if (mt.mixer) mt.mixer.stopAllAction();
      mt.root.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });
      mt.disposed = true;
    },

    mountPuff(ent, d, on, sounded) {
      const y = (ent._mount && ent._mount.alt) || 0;
      _v.set(ent.pos.x, 0.6 + y, ent.pos.z);
      if (this.vfxSparks) this.vfxSparks(_v, 26, { cols: [0xffffff, d.tint, 0xD4AF37], speed: [3, 7], life: [0.3, 0.6], grav: -1, width: 0.05 });
      if (this.vfxFlash) this.vfxFlash(_v, 2.6, d.tint, 0xffffff, 0.24);
      if (!sounded) this.mountSound(ent, d, on);
    },

    mountSound(ent, d, on) {
      if (on) {
        const ready = this.audio?.prepareRiding?.();
        // Catch a cold first ride even if rendering hasn't resumed yet.
        if (ready && ent === this.player && !this.audio.buffers?.p3_saddle) {
          const mt = ent._mount;
          ready.then(() => { if (ent._mount === mt) this.audio?.rideInput?.(this); });
        }
      }
      if (!this.audio?.playMount?.(!!d.alt, on, ent === this.player ? null : ent.pos)) {
        this.audio?.playSample?.(on ? 'summon' : 'blink', on ? 1.2 : 1.0, 0.35);
      }
    },

    // qm/ monsters reuse the monster loader; standalone mount GLBs load here
    loadMountModel(d, cb) {
      if (!d.file) return this.ensureMobModel(d.model, cb);
      if (this.modelCache[d.model]) { cb(true); return; }
      this._mountWait = this._mountWait || {};
      if (this._mountWait[d.model]) { this._mountWait[d.model].push(cb); return; }
      this._mountWait[d.model] = [cb];
      const done = (ok) => { const w = this._mountWait[d.model]; delete this._mountWait[d.model]; w.forEach(f => f(ok)); };
      const src = (document.querySelector('script[src*="mmo_travel.js"]') || document.querySelector('script[src*="game.bundle.js"]') || {}).src || '';
      const url = (src ? src.replace(/js\/[^/]+$/, '') : 'assets/') + d.file;
      this.loader.load(url, (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene), size = new THREE.Vector3();
        box.getSize(size);
        gltf.scene.userData.rawHeight = Math.max(0.05, size.y);
        gltf.scene.userData.minY = box.min.y;
        this.modelCache[d.model] = gltf.scene;
        this.modelAnimClips = this.modelAnimClips || {};
        const clips = {};
        gltf.animations.forEach((cl) => { if (!clips[cl.name]) clips[cl.name] = cl; });
        this.modelAnimClips[d.model] = clips;
        done(true);
      }, undefined, () => done(false));
    },

    near(ent, r) { return Math.hypot(this.player.pos.x - ent.pos.x, this.player.pos.z - ent.pos.z) < r; },

    travelToast(text) {
      if (this.spawnFloatingText) this.spawnFloatingText(this.player.pos.clone().add(_v.set(0, 2.6, 0)), text, '#F5F2EB', 15);
    },

    refreshTravelBar() {
      const T = this._trv; if (!T) return;
      const p = this.player;
      if (this.mountUnlocked('land')) this.audio?.prepareRiding?.();
      T.bar.querySelectorAll('button').forEach((b) => {
        const d = MOUNTS[b.dataset.m];
        const un = this.mountUnlocked(d.id);
        b.classList.toggle('locked', !un);
        b.classList.toggle('on', !!(p._mount && p._mount.id === d.id));
        b.querySelector('.lv').textContent = un ? '' : `Lv ${d.unlock}`;
        b.title = un ? `${d.name} (${d.key})` : `${d.name} — unlocks at level ${d.unlock}`;
      });
    },

    gainXP() {
      const before = this.player.level;
      const r = orig.gainXP ? orig.gainXP.apply(this, arguments) : undefined;
      if (this._trv && this.player.level !== before) {
        Object.values(MOUNTS).forEach((d) => {
          if (before < d.unlock && this.player.level >= d.unlock && !this._trv.unlockedSeen[d.id]) {
            this._trv.unlockedSeen[d.id] = 1;
            try { localStorage.setItem('cr_mounts_seen', JSON.stringify(this._trv.unlockedSeen)); } catch (e) { /* storage blocked */ }
            if (this.showLootToast) this.showLootToast(`New mount: ${d.name} — press ${d.key} to ride`);
          }
        });
        this.refreshTravelBar();
      }
      return r;
    },

    getMoveSpeedMult() {
      let m = orig.getMoveSpeedMult ? orig.getMoveSpeedMult.call(this) : 1;
      const p = this.player;
      if (p._mount) m *= p._mount.d.speed;
      else if (p._swim) m *= 0.62;
      return m;
    },

    attachWeaponsToEntity(entity) {
      if (entity && entity._mount) this.stowWeapons(entity, false);
      return orig.attachWeaponsToEntity ? orig.attachWeaponsToEntity.apply(this, arguments) : undefined;
    },

    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      if (ent === this.player && !isRemoteOrAI) {
        if (this.player._swim && !this.player._mount) return;        // no fighting while swimming
        if (this.player._mount) this.dismount(true);                   // attacking dismounts
      }
      return orig.useSkill.apply(this, arguments);
    },

    dodgeRoll() {
      if (this.player._swim && !this.player._mount) return;
      if (this.player._mount) { this.dismount(true); return; }
      return orig.dodgeRoll.apply(this, arguments);
    },

    damagePlayer() {
      const before = this.player.hp;
      const r = orig.damagePlayer.apply(this, arguments);
      if (this._trv && this.player.hp < before) {
        this._trv.lastHitAt = performance.now();
        if (this.player._mount) this.dismount(true);
      }
      return r;
    },

    // Keep a stable base clip beneath the swim and riding poses.
    playEntityAnim(entity, name, force) {
      if (entity && (entity._mount || entity._swim) && /^(Jog|Walk|Sprint|Idle|Sword_Idle|Jump)/.test(name)) name = 'Idle_Loop';
      return orig.playEntityAnim.call(this, entity, name, force);
    },

    // ---- networking: share the mount -----------------------------------------
    buildPlayerStatePayload() {
      const pl = orig.buildPlayerStatePayload.apply(this, arguments);
      if (pl && this.player) pl.mt = this.player._mount ? this.player._mount.id : '';
      return pl;
    },
    handleRemotePlayerState(payload, fromPresence) {
      const r = orig.handleRemotePlayerState.apply(this, arguments);
      if (payload && payload.id && this.remotePeers) {
        const peer = this.remotePeers.get(payload.id);
        if (peer && this._trv) {
          // Presence snapshots are only re-tracked every few seconds, so they can carry a
          // stale mount (the old drake re-appeared after a dismount). Live broadcasts are
          // authoritative; presence only seeds a peer we haven't heard from directly yet.
          if (fromPresence && peer._mtLiveAt && performance.now() - peer._mtLiveAt < 20000) return r;
          if (!fromPresence) peer._mtLiveAt = performance.now();
          const want = payload.mt || '';
          const cur = peer._mount ? peer._mount.id : '';
          if (want !== cur) { if (cur) this.unmountEntity(peer, true); if (want && MOUNTS[want]) this.mountEntity(peer, want, false); }
        }
      }
      return r;
    },

    // ======================================================================
    // Per-frame: swim + mount poses (runs after mixers, before render)
    // ======================================================================
    updateTravelEntity(ent, dt, local) {
      if (!ent || !ent.meshRoot || !ent.pos) return;
      const depth = depthAt(this, ent.pos.x, ent.pos.z);
      let mt = ent._mount;
      // land mount walking into deep water -> dismount and swim
      if (mt && mt.id === 'land' && depth > SWIM_IN + 0.2) {
        if (local) { this.dismount(true); this.travelToast('Too deep to ride'); } else this.unmountEntity(ent, true);
        mt = ent._mount;
      }
      const was = !!ent._swim;
      ent._swim = !ent._mount && (was ? depth > SWIM_OUT : depth > SWIM_IN);
      const vx = ent.vel ? ent.vel.x : 0, vz = ent.vel ? ent.vel.z : 0;
      let moving = Math.hypot(vx, vz) > 0.8;
      if (!local) {   // peers: infer movement from position deltas
        const lx = ent._trvLX === undefined ? ent.pos.x : ent._trvLX, lz = ent._trvLZ === undefined ? ent.pos.z : ent._trvLZ;
        moving = Math.hypot(ent.pos.x - lx, ent.pos.z - lz) / Math.max(dt, 1e-3) > 0.8;
        ent._trvLX = ent.pos.x; ent._trvLZ = ent.pos.z;
      }
      const T = ent._trvT = (ent._trvT || 0) + dt;
      const node = ent.glbNode;
      this.travelGroundDecor(ent, !(ent._mount || ent._swim));
      if (ent._swim) {
        if (!was) {
          ent._swimPhase = 0;
          ent._swimMove = 0;
          if (this.near(ent,40)) this.splash(ent, true, depth);
        }
        wetWeapons(ent.handLeftBone,true); wetWeapons(ent.handRightBone,true);
        const blend = ent._swimMove += ((moving ? 1 : 0)-ent._swimMove)*(1-Math.exp(-6*dt));
        const sw = ent._swimK = Math.min(1,(ent._swimK || 0)+dt*3.6);
        const prev = ent._swimPhase;
        const phase = ent._swimPhase = (prev + dt*(2.15 + 2.32*blend)) % (Math.PI*2);
        // The body lies along the water and rolls towards the pulling arm.
        const reach = sw*sw*(3-2*sw);
        const roll = Math.sin(phase);
        const pitch = reach*(.14+blend*1.13);
        const bob = .04*roll*(1-blend)+.022*blend*Math.cos(phase*2);
        const height = 1.39*(node?.scale.y || 1);
        ent.meshRoot.position.y = Math.max(0, depth-height*Math.cos(pitch)+.16-.07*blend+bob);
        if (node) {
          node.rotation.x = pitch;
          node.rotation.z = .03*reach*blend*roll;
          // Pivot about the upper chest. The head stays near the actual player.
          node.position.z = -height*.84*Math.sin(pitch);
          this.swimPose(ent,phase,blend);
        }
        // a splash as each hand goes in ahead of its own shoulder (left, then right half a cycle later)
        if (local || this.near(ent,22)) {
          if (prev < .34 && phase >= .34) this.splash(ent,false,depth,1);
          else if (prev < 3.48 && phase >= 3.48) this.splash(ent,false,depth,-1);
        }
      } else if (ent._swimK) {
        if (was) {
          wetWeapons(ent.handLeftBone,false); wetWeapons(ent.handRightBone,false);
          if (this.near(ent,40)) this.splash(ent,true,depth);
        }
        const prior = ent._swimK;
        ent._swimMove = 0;
        ent._swimK = mt || ent.dead || ent.attackTimer > 0 || this.cutsceneActive ? 0 : Math.max(0, prior-dt*6);
        if (node) {
          const ease = ent._swimK/prior;
          node.rotation.x *= ease;
          node.rotation.z *= ease;
          node.position.z *= ease;
        }
      }
      if (mt) {
        const d = mt.d;
        mt.k = Math.min(1, mt.k + dt * 3);
        // flying: cruise above the ground (and the water surface)
        let alt = 0;
        if (d.alt) {
          const ground = Math.max(0, depth);                      // never below the lake surface
          alt = ground + d.alt * (0.5 - 0.5 * Math.cos(Math.min(1, mt.k) * Math.PI)) + Math.sin(T * 1.6) * 0.35;
          alt = Math.max(alt, ground + 1.3);          // never let the belly dip into the ground
        }
        mt.alt += (alt - mt.alt) * Math.min(1, dt * 2.5);
        mt.root.position.set(ent.pos.x, mt.alt, ent.pos.z);
        // The hero's heading can flip in one frame. A mount has weight: it swings round after it
        // (the path itself is unchanged) and leans into the bend.
        const aim = ent.meshRoot.rotation.y, was = mt.lastYaw ?? aim;
        const swing = Math.atan2(Math.sin(aim-was),Math.cos(aim-was))*(1-Math.exp(-(d.alt ? 7 : 11)*dt));
        const yaw = mt.lastYaw = ent.meshRoot.rotation.y = was+swing;
        const animMoving = moving || !!(local && this._qaMountMove);
        const pace = mt.pace = (mt.pace || 0) + ((animMoving ? 1 : 0)-(mt.pace || 0))*(1-Math.exp(-8*dt));
        const turn = mt.turn = (mt.turn || 0)+(swing/Math.max(dt,1e-3)-(mt.turn || 0))*(1-Math.exp(-10*dt));
        const most = d.alt ? .24 : .12;
        const lean = -Math.max(-most,Math.min(most,turn*(d.alt ? .11 : .065)))*pace;
        const bank = mt.bank = (mt.bank || 0)+(lean-(mt.bank || 0))*(1-Math.exp(-7*dt));
        mt.root.rotation.set(d.alt ? .12*pace : 0, yaw, bank, 'YXZ');
        if (mt.ready) {
          const want = animMoving ? 'move' : 'idle';
          const a = mt.actions[want] || mt.actions.idle;
          if (a && a !== mt.active) {
            if (mt.active) mt.active.fadeOut(.2);
            a.reset().fadeIn(.2).play();
            mt.active = a;
          }
          mt.cur = want;
          const idleRate = d.idleRate || 1;
          mt.mixer.update(dt * (idleRate + (1.25-idleRate)*pace));
        }
        if (local) this.audio?.playRideCycle?.(mt, animMoving);
        // hero on the saddle, riding the mount's own body motion (gallop bob / wingbeat heave)
        const bob = this.mountBob(ent, mt);
        ent.meshRoot.position.y = mt.alt + (d.seat + bob) * mt.k;
        if (node) {
          node.rotation.x = (d.alt ? .1 : .065)*pace;
          node.rotation.z = bank;
          node.position.z = d.seatZ;
          node.position.x = -Math.sin(bank)*d.seat;       // stay in the saddle as it tips
        }
        this.ridePose(ent, dt, pace, bob, turn);
        updateMountReins(this, mt, ent, bob);
        this.stowWeapons(ent, true);
        // Phase 7: Update cel-shaded rim dye harmony, hoof-sigil halo, and continuous GPU elemental trail
        const pal = mountPaletteFor(this, ent, mt.id);
        if (mt.animeMats && mt.animeMats.length && (pal.prism || mt._lastRim !== pal.rim)) {
          mt._lastRim = pal.rim;
          for (let mi = 0; mi < mt.animeMats.length; mi++) {
            const lm = mt.animeMats[mi]._animeLocal;
            if (lm && lm.uHeroCol) lm.uHeroCol.value.setHex(pal.rim);
          }
        }
        if (mt.halo && mt.halo.userData && mt.halo.userData.haloU) {
          const hu = mt.halo.userData.haloU;
          hu.uTime.value = T;
          hu.uSpeed.value += ((animMoving ? 1.0 : 0.18) - hu.uSpeed.value) * Math.min(1, dt * 6);
          hu.uColA.value.setHex(pal.colA);
          hu.uColB.value.setHex(pal.colB);
        }
        if (mt.trail) {
          tickMountTrail(this, mt.trail, ent, mt, dt, animMoving, pal);
        }
      }
    },

    // While riding, weapons ride on the hero's back: each hand holder is re-parented to the
    // upper spine, its long axis laid diagonally across the back (two weapons cross in an X),
    // shields flat against it. They return to the hands on dismount.
    stowWeapons(ent, on) {
      const B = this.travelBones(ent);
      const spine = B.spine_03 || B.spine_02;
      if (!spine || !ent.glbNode) return;
      if (!on) {
        spine.children.slice().forEach((h) => {
          const f = h.userData && h.userData.stowFrom;
          if (!f) return;
          f.bone.add(h); h.position.copy(f.pos); h.quaternion.copy(f.quat); h.scale.copy(f.scale);
          h.userData.stowFrom = null;
        });
        return;
      }
      const holders = [];
      [ent.handRightBone, ent.handLeftBone].forEach((hand, side) => {
        if (hand) hand.children.forEach((h) => { if (h.userData && h.userData.isAttachedWeapon) holders.push({ h, hand, side }); });
      });
      if (!holders.length) return;
      ent.glbNode.updateMatrixWorld(true);
      const hero = ent.glbNode.matrixWorld, heroInv = new THREE.Matrix4().copy(hero).invert();
      const spineHero = new THREE.Vector3().setFromMatrixPosition(spine.matrixWorld).applyMatrix4(heroInv);
      const nWeapons = holders.length;
      holders.forEach(({ h, hand, side }, i) => {
        h.userData.stowFrom = { bone: hand, pos: h.position.clone(), quat: h.quaternion.clone(), scale: h.scale.clone() };
        // weapon extent in holder space
        h.updateMatrixWorld(true);
        const hInv = new THREE.Matrix4().copy(h.matrixWorld).invert();
        const box = new THREE.Box3(), tmp = new THREE.Box3();
        h.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(hInv, o.matrixWorld));
          box.union(tmp);
        });
        if (box.isEmpty()) return;
        const sz = new THREE.Vector3(), c = new THREE.Vector3(); box.getSize(sz); box.getCenter(c);
        const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
        const dims = [sz.x, sz.y, sz.z];
        const longI = dims.indexOf(Math.max(...dims)), thinI = dims.indexOf(Math.min(...dims));
        const spec = (typeof WEAPON_ATTACH_SPECS !== 'undefined' && WEAPON_ATTACH_SPECS[h.userData.weaponId]) || {};
        const shield = !!spec.isShield;
        // targets in hero space (+z forward, +y up, +x the hero's left)
        const sgn = side === 0 ? 1 : -1;
        const dLong = shield ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0.62 * sgn, -1, 0).normalize();
        const dThin = new THREE.Vector3(0, 0, -1);
        const aLong = axes[longI], aThin = axes[thinI === longI ? (longI + 1) % 3 : thinI];
        const S = new THREE.Matrix4().makeBasis(aLong, aThin, new THREE.Vector3().crossVectors(aLong, aThin));
        const T = new THREE.Matrix4().makeBasis(dLong, dThin, new THREE.Vector3().crossVectors(dLong, dThin));
        const R = new THREE.Matrix4().multiplyMatrices(T, S.clone().transpose());
        const q = new THREE.Quaternion().setFromRotationMatrix(R);
        const back = spineHero.clone().add(new THREE.Vector3(0, shield ? -0.05 : -0.02, -(0.2 + (shield ? 0 : 0.06 * i))));
        const pos = back.sub(c.clone().applyQuaternion(q));
        // hero-space transform -> world -> spine local
        const mHero = new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1));
        const mWorld = new THREE.Matrix4().multiplyMatrices(hero, mHero);
        // keep the weapon's own size (holder lived under the hand with the same hero scale)
        const sc = new THREE.Vector3(); new THREE.Matrix4().copy(hero).decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
        mWorld.scale(new THREE.Vector3(1 / sc.x, 1 / sc.y, 1 / sc.z));
        const mLocal = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(spine.matrixWorld).invert(), mWorld);
        spine.add(h);
        mLocal.decompose(h.position, h.quaternion, h.scale);
      });
    },

    // Vertical motion of the mount's spine under the saddle, relative to its running average,
    // so the rider rises and falls with the gallop / wingbeats instead of floating at a fixed height.
    mountBob(ent, mt) {
      if (!mt.ready || !mt.model) return 0;
      const root = mt.root;
      if (mt.saddleBone === undefined) {
        mt.saddleBone = null;
        root.updateMatrixWorld(true);
        const fwdX = Math.sin(root.rotation.y), fwdZ = Math.cos(root.rotation.y);
        const sx = root.position.x + fwdX * (mt.d.seatZ || 0), sz = root.position.z + fwdZ * (mt.d.seatZ || 0);
        let best = 1e9; const w = new THREE.Vector3();
        mt.model.traverse((o) => {
          if (!o.isBone) return;
          o.getWorldPosition(w);
          const dh = Math.hypot(w.x - sx, w.z - sz) - (w.y - root.position.y) * 0.05;   // nearest, prefer the higher (spine)
          if (dh < best) { best = dh; mt.saddleBone = o; }
        });
        mt.bobAvg = null;
      }
      if (!mt.saddleBone) return 0;
      const w = this._bobV || (this._bobV = new THREE.Vector3());
      mt.saddleBone.getWorldPosition(w);
      const h = w.y - root.position.y;
      mt.bobAvg = mt.bobAvg === null ? h : mt.bobAvg + (h - mt.bobAvg) * 0.02;
      return Math.max(-0.4, Math.min(0.4, h - mt.bobAvg));
    },

    // Seated riding pose, set ABSOLUTELY from the rig's rest pose:
    // upright torso, eyes forward, legs straddling the mount with shins vertical in stirrups,
    // both hands poised cleanly forward holding the reins.
    ridePose(ent, dt = 0, pace = 0, bob = 0, turn = 0) {
      const B = this.travelBones(ent); if (!B.thigh_l || !B.calf_l || !B.pelvis) return;
      const rest = this.travelRestPose(ent); if (!rest) return;
      const SETS = this._ridePoseSets || (this._ridePoseSets = (() => {
        const LEGS_LAND = {
          thigh_l: [-0.85, -0.10, -0.82], calf_l: [0.95, 0.0, 0.90], foot_l: [-0.15, 0.0, 0.0],
          thigh_r: [-0.85,  0.10,  0.82], calf_r: [0.95, 0.0,-0.90], foot_r: [-0.15, 0.0, 0.0]
        };
        const LEGS_FLY = {
          thigh_l: [-0.95, -0.12, -0.85], calf_l: [1.02, 0.0, 0.92], foot_l: [-0.20, 0.0, 0.0],
          thigh_r: [-0.95,  0.12,  0.85], calf_r: [1.02, 0.0,-0.92], foot_r: [-0.20, 0.0, 0.0]
        };
        const SPINE_LAND = { spine_01: [0.10, 0, 0], spine_02: [0.05, 0, 0], spine_03: [0.02, 0, 0], neck_01: [-0.06, 0, 0], Head: [-0.06, 0, 0] };
        const SPINE_FLY  = { spine_01: [0.20, 0, 0], spine_02: [0.10, 0, 0], spine_03: [0.04, 0, 0], neck_01: [-0.12, 0, 0], Head: [-0.14, 0, 0] };
        const ARMS_LAND = {
          upperarm_l: [0.42,  0.22, -1.10], lowerarm_l: [1.05,  0.18,  0.24],
          upperarm_r: [0.42, -0.22,  1.10], lowerarm_r: [1.05, -0.18, -0.24]
        };
        const ARMS_FLY = {
          upperarm_l: [0.62,  0.22, -1.00], lowerarm_l: [0.78,  0.14,  0.22],
          upperarm_r: [0.62, -0.22,  1.00], lowerarm_r: [0.78, -0.14, -0.22]
        };
        const P = {
          land: Object.assign({}, LEGS_LAND, SPINE_LAND, ARMS_LAND),
          fly:  Object.assign({}, LEGS_FLY,  SPINE_FLY,  ARMS_FLY)
        };
        const out = {}, e = new THREE.Euler();
        Object.keys(P).forEach((m) => { out[m] = {}; Object.keys(P[m]).forEach((k) => { e.set(P[m][k][0], P[m][k][1], P[m][k][2]); out[m][k] = new THREE.Quaternion().setFromEuler(e); }); });
        return out;
      })());
      const RIDE = SETS[(ent._mount && ent._mount.id) || 'land'] || SETS.land;
      for (let i = 0; i < rideStill.length; i++) { const k = rideStill[i]; if (B[k] && rest[k]) B[k].quaternion.copy(rest[k].q); }
      if (rest.pelvis) B.pelvis.position.copy(rest.pelvis.p);
      for (const k in RIDE) if (B[k] && rest[k]) B[k].quaternion.copy(rest[k].q).multiply(RIDE[k]);
      // The seat rides the saddle, the back takes up the beat a moment later, the eyes stay level and
      // look into the bend. The arms give the same amount back, so the hands stay on the reins.
      const mt = ent._mount;
      if (!mt || !(dt > 0)) return;
      mt.give = (mt.give || 0)+(bob-(mt.give || 0))*(1-Math.exp(-9*dt));
      const rock = Math.max(-.14,Math.min(.14,(bob-mt.give)*1.5))*pace, look = Math.max(-.32,Math.min(.32,turn*.16));
      swimBend(B.spine_01,.035*pace+rock,0); swimBend(B.spine_03,rock*.5,look*.25);
      swimBend(B.neck_01,-rock*.7,look*.35); swimBend(B.Head,-.03*pace-rock*.8,look*.6);
      swimBend(B.upperarm_l,-rock,0); swimBend(B.upperarm_r,-rock,0);
    },

    // rest (bind) pose of the entity's model, read once from the un-animated template
    travelRestPose(ent) {
      const key = ent.modelKey; if (!key || !this.modelCache[key]) return null;
      this._restPoses = this._restPoses || {};
      if (this._restPoses[key]) return this._restPoses[key];
      const r = {};
      this.modelCache[key].traverse((o) => { if (o.isBone) r[o.name] = { q: o.quaternion.clone(), p: o.position.clone() }; });
      this._restPoses[key] = r;
      return r;
    },

    swimPose(ent, a, move) {
      const b = this.travelBones(ent), r = this.travelRestPose(ent);
      if (!r || !b.pelvis || !r.pelvis) return;
      const idle = 1-move, paddle = Math.sin(a), lift = Math.cos(a), roll = .2*move*paddle;
      b.pelvis.position.copy(r.pelvis.p);
      swimJoint(b.pelvis,r.pelvis,0,.055*idle*paddle+.1*move*paddle);
      swimJoint(b.spine_01,r.spine_01,-.05*move,roll);
      swimJoint(b.spine_02,r.spine_02,-.06*move,roll);
      swimJoint(b.spine_03,r.spine_03,-.08*move,roll);
      // the head stays level and forward while the shoulders roll under it
      swimJoint(b.neck_01,r.neck_01,-.1-.34*move,-1.5*roll);
      swimJoint(b.Head,r.Head,-.3*move+.045*idle*lift,-1.5*roll);
      for (const side of swimSides) {
        const sign = side==='l' ? 1 : -1;
        const scull = sign*paddle;
        const upper = 'upperarm_'+side, lower = 'lowerarm_'+side, hand='hand_'+side;
        const clav = 'clavicle_'+side, thigh='thigh_'+side, calf='calf_'+side, foot='foot_'+side;
        // Crawl, in hero space (+y ahead, +z down into the water): c = 0 the arm is stretched out ahead,
        // half pi it pulls down, pi it is back at the hip, then it swings forward over the water with a
        // high elbow. It waits ahead a little and hurries over the top.
        const p = side==='l' ? a : a+Math.PI, c = p-.4*Math.sin(p)+.3*Math.cos(p);
        const pull = Math.max(0,Math.sin(c)), over = Math.max(0,-Math.sin(c));
        const f = c+.62*pull+1.15*over;
        swimJoint(b[clav],r[clav],0,0,-sign*.16*move*over);
        // treading water uses a shallow scull
        aimSwim(b[upper],r[upper],ent.glbNode,
          sign*(idle*.77 + move*(.2+.12*pull+.5*over)),
          idle*(-.23+.09*lift)+move*Math.cos(c),
          idle*(.18+.33*paddle)+move*(.9*Math.sin(c)));
        aimSwim(b[lower],r[lower],ent.glbNode,
          sign*(idle*(.38-.26*paddle) + move*(.02-.24*pull+.12*over)),
          idle*(.18+.18*lift)+move*Math.cos(f),
          idle*.82+move*Math.sin(f));
        swimJoint(b[hand],r[hand],.09*idle*lift+.18*move*over);
        // flutter kick, three beats to each arm
        const k = sign*Math.sin(a*3);
        swimJoint(b[thigh],r[thigh],idle*(-.38-.29*scull)+move*(-.06-.24*k),0,sign*(-.16*idle-.03*move));
        swimJoint(b[calf],r[calf],idle*(.81+.38*scull)+move*(.22+.2*Math.max(0,k)));
        swimJoint(b[foot],r[foot],-.32*idle+.42*move);
      }
    },

    // ground decals belong on land
    travelGroundDecor(ent, show) {
      if (ent._trvDecorShown === show) return;
      ent._trvDecorShown = show;
      ent.meshRoot.children.forEach((o) => {
        if (o.isMesh && o.geometry && (o.geometry.type === 'RingGeometry' || o.material === this.contactShadowMat)) o.visible = show;
      });
    },

    travelBones(ent) {
      if (!ent._trvBones || ent._trvBonesRoot !== ent.glbNode) {
        ent._trvBones = {}; ent._trvBonesRoot = ent.glbNode;
        if (ent.glbNode) ent.glbNode.traverse((o) => { if (o.isBone) ent._trvBones[o.name] = o; });
      }
      return ent._trvBones;
    },

    splash(ent, big, depth, hand) {
      const power = big ? 1 : ent._swimMove || 0;
      const yaw = ent.meshRoot.rotation.y, dx = Math.sin(yaw), dz = Math.cos(yaw);
      const y = Math.max(0,depth)+.03;
      if (big) this.vfxSparks?.(_v.set(ent.pos.x,y,ent.pos.z),23,entryDrops);
      else if (power>.28) {
        const x = ent.pos.x+.86*dx+.27*hand*dz, z = ent.pos.z+.86*dz-.27*hand*dx;
        this.vfxSparks?.(_v.set(x,y,z),7,swimDrops);
      }
      if (ent===this.player) this.splashSound(big,big ? power : power*.72);
    },

    // A low displacement sound followed by the higher, shorter wash. One
    // reusable noise bed per audio context. All sources end on their own.
    splashSound(big, power) {
      const A=this.audio, ctx=A?.ctx;
      if (!ctx || A.muted || ctx.state!=='running') return;
      // Keep the existing waterline and stroke timings. A rate-limited
      // sample should stay silent rather than trigger a second splash.
      const next = A._lastPull === 1 ? 2 : 1;
      const key = big ? 'water_enter' : 'water_pull_' + next;
      if (A.buffers?.[key] && A.playSample) {
        if (!big) A._lastPull = next;
        A.playSample(key, .94 + Math.random() * .12, big ? .39 : .045 + .165 * power);
        return;
      }
      const out=A.sfxGain || A.masterGain || ctx.destination, t=ctx.currentTime;
      let bed=swimNoise.get(ctx);
      if (!bed) {
        bed=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const d=bed.getChannelData(0);
        for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
        swimNoise.set(ctx,bed);
      }
      const rate=.89+Math.random()*.21;
      const amp=(big ? .44 : .057+.178*power)*rate;
      const wash=(start,dur,lo,hi,volume,attack) => {
        const n=ctx.createBufferSource(), bp=ctx.createBiquadFilter(), g=ctx.createGain();
        n.buffer=bed;
        bp.type='bandpass'; bp.Q.value=.72;
        bp.frequency.setValueAtTime(lo*rate,start);
        bp.frequency.exponentialRampToValueAtTime(hi*rate,start+dur);
        g.gain.setValueAtTime(0,start);
        g.gain.linearRampToValueAtTime(volume,start+attack);
        g.gain.exponentialRampToValueAtTime(volume*.23,start+dur*.52);
        g.gain.exponentialRampToValueAtTime(.0001,start+dur);
        n.connect(bp); bp.connect(g); g.connect(out);
        n.start(start,Math.random()*(1-dur),dur);
      };
      wash(t,big ? .82 : .61,480,115,amp,big ? .026 : .089);
      wash(t+.06,big ? .56 : .43,1880,470,amp*.43,.064);
      if (big || power>.45) {
        // Rising bubble resonances in the tail of the splash.
        for (let i=0;i<(big ? 6 : 3);i++) {
          const at=t+.11+i*.043+Math.random()*.038, hz=310+Math.random()*625;
          const osc=ctx.createOscillator(), g=ctx.createGain();
          osc.frequency.setValueAtTime(hz,at);
          osc.frequency.exponentialRampToValueAtTime(hz*1.48,at+.048);
          g.gain.setValueAtTime(0,at);
          g.gain.linearRampToValueAtTime(amp*.031,at+.004);
          g.gain.exponentialRampToValueAtTime(.0001,at+.065);
          osc.connect(g); g.connect(out); osc.start(at); osc.stop(at+.07);
        }
      }
    },

    // ---- camera: stay above the water / follow the flying mount ----------------
    cameraRig(dt, heroModalOpen) {
      const T = this._trv, p = this.player;
      if (T && !heroModalOpen && p) {
        const terr = this.terrainVisualHeight ? this.terrainVisualHeight(p.pos.x, p.pos.z) : 0;
        let want = 0;
        if (p._mount) want = p._mount.alt + p._mount.d.seat * 0.6;
        else if (p._swim) want = Math.max(0, (WL - 0.3) - terr);
        T.camLift += (want - T.camLift) * Math.min(1, dt * 4);
        if (T.camLift > 0.01) {
          this._camTerrY = (this._camTerrY || 0) + T.camLift;
          if (this._desiredCam) this._desiredCam.y += T.camLift;
          T.camLiftApplied = T.camLift;
        }
        // In the water the hero is a head and two shoulders: come close enough to see them roll,
        // and look down on them a little more. The player's own zoom and angle are never overwritten.
        const near = p._swim && !this.cutsceneActive ? 1 : 0;
        T.swimCam = (T.swimCam || 0) + (near-(T.swimCam || 0))*(1-Math.exp(-1.8*dt));
        if (T.swimCam > .002 && this._desiredCam) {
          const d = this._desiredCam, e = T.swimCam*T.swimCam*(3-2*T.swimCam), y0 = this._camTerrY+.9;
          const ox = d.x-p.pos.x, oy = d.y-y0, oz = d.z-p.pos.z, R = Math.hypot(ox,oy,oz) || 1;
          const k = 1+e*(Math.min(1,SWIM_CAM/R)-1), flat = Math.hypot(ox,oz) || 1e-3;
          const a = Math.min(1.35,Math.atan2(oy,flat)+.1*e), h = Math.cos(a)*R*k/flat;
          d.set(p.pos.x+ox*h,y0+Math.sin(a)*R*k,p.pos.z+oz*h);
        }
      }
      return orig.cameraRig.apply(this, arguments);
    },

    renderFrame() {
      const T = this._trv;
      const r = orig.renderFrame.apply(this, arguments);
      if (T && T.camLiftApplied) { this._camTerrY -= T.camLiftApplied; T.camLiftApplied = 0; }   // keep the core's smoothing clean
      return r;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this._trv || !this.isInWorld) { this.audio?.stopRide?.(); return; }
      // Optional QA showcase trigger (?qaMount=land or ?qaMount=fly)
      if (this._qaMountParam === undefined) this._qaMountParam = new URLSearchParams(location.search).get('qaMount') || '';
      if (this._qaMountParam && !this._qaMountDone && this.player && this.player.meshRoot && MOUNTS[this._qaMountParam]) {
        this._qaMountDone = true;
        this._qaMountMove = true;
        if (this.mmoState) this.mmoState.opening = { stage: 99, kills: 6, done: true };
        if (this._op) { this._op.done = true; this._op = null; }
        ['cr-op-banner', 'cr-op-talk', 'cr-op-hints'].forEach((id) => {
          const el = document.getElementById(id); if (el) el.style.display = 'none';
        });
        this.mountEntity(this.player, this._qaMountParam, true);
        if (this._qaMountParam === 'fly') {
          this.player.pos.set(0, 0, 52);
          this.player.yaw = 0.65;
          this.cameraYaw = 2.45;
          this.cameraPitch = 0.28;
          this.cameraZoom = 18.5;
        } else {
          this.player.pos.set(0, 0, 14.5);
          this.player.yaw = 0.72;
          this.cameraYaw = 2.25;
          this.cameraPitch = 0.24;
          this.cameraZoom = 10.5;
        }
        this.refreshTravelBar();
      }
      this.updateTravelEntity(this.player, dt, true);
      if (this.remotePeers) this.remotePeers.forEach(pe => this.updateTravelEntity(pe, dt, false));
      // a peer that left / reconnected is dropped without unmounting: clear its orphaned mount
      if (this._trvMounts) this._trvMounts.forEach((mt) => {
        const o = mt.owner;
        if (o === this.player || (o && o._mount === mt && this.remotePeers && this.remotePeers.get(o.id) === o)) return;
        if (o && o._mount === mt) o._mount = null;
        this.disposeMount(mt);
      });
      if (this.player.dead && this.player._mount) this.dismount(false);
      this._trv.barT = (this._trv.barT || 0) - dt;
      if (this._trv.barT <= 0) { this._trv.barT = 1; this.refreshTravelBar(); }
    }
  });

  window.CR_TRAVEL = { MOUNTS, WL };
})();
