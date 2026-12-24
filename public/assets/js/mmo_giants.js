/* =============================================================================
 * Chrono-Rift — giant bosses: break parts, topple, group scaling, signature moves
 *
 *  Sits on top of the existing boss system (mmo_world.js: phases, ability rotations, telegraphs,
 *  cast bar, enrage). A boss listed in GIANTS gains:
 *   • BREAK PARTS — each part has its own health and is hit from one side of the boss (front, back,
 *     left, right): where the hero stands decides what breaks. A break drops loot, shakes the arena,
 *     adds to the topple meter and changes the fight (wings broken: the wyrm is grounded).
 *   • TOPPLE — one meter for the whole group, filled by damage. Full: the giant collapses for 8 s,
 *     can't attack, and every hit deals double damage. Some giants only topple once grounded.
 *   • GROUP SCALING — when the fight starts, the host scales health to the hunters in the arena
 *     (1 → 100%, 2 → 170%, 3 → 230%, 4+ → 280%): a bigger group always kills faster.
 *   • SIGNATURE MOVES — new ability shapes for the boss rotation (Ignaroth: DIVE BURN, from
 *     mmo_bossfx.js). They run on every client from the host's cast event, like the old abilities.
 *  Co-op: the host decides breaks and topples and broadcasts them ('@part', '@topple').
 *
 *  Models (public/assets/models/bosses/giants, made from the Tripo models in Blender: ~25k triangles
 *  and 1024 px textures; phones load the *_lite versions, ~10k triangles and 512 px): Ignaroth,
 *  Thornback (new world boss in Whisperwood), Hywirl, the Leviathan and Malakor (the knight, holding
 *  the game's Scythe). The models have no skeleton: they move with a vertex shader (wings flap, the
 *  serpent ripples, tentacles sway, arms swing, everything breathes) plus a lunge when attacking;
 *  cheaper on phones than skinned animation.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;

  // ---- the giants ----------------------------------------------------------------------------
  //  parts: hp = share of the boss's max health; side: where the hero must stand to hit it
  //  effect: what breaking it changes (handled in breakPart)
  const GIANTS = {
    ember_wyrm: {
      height: 16, hover: 0,
      parts: [
        { id: 'wingL', name: 'Left wing', icon: '🪽', side: 'left', hp: 0.10, effect: 'wing' },
        { id: 'wingR', name: 'Right wing', icon: '🪽', side: 'right', hp: 0.10, effect: 'wing' },
        { id: 'horns', name: 'Horns', icon: '🔥', side: 'front', hp: 0.08, effect: 'weaken' },
        { id: 'tail', name: 'Tail', icon: '🦎', side: 'back', hp: 0.10, effect: 'sever' }
      ],
      toppleNeedsGround: true,           // flying: break both wings first
      topple: 0.16,                      // share of max health that fills the meter
      intro: 'Break both wings to cripple it, then topple it!'
    },
    thornback: {
      height: 15, hover: 0,
      parts: [
        { id: 'legL', name: 'Left leg', icon: '🦵', side: 'left', hp: 0.09, effect: 'leg' },
        { id: 'legR', name: 'Right leg', icon: '🦵', side: 'right', hp: 0.09, effect: 'leg' },
        { id: 'tusk', name: 'Tusk', icon: '🦷', side: 'front', hp: 0.08, effect: 'weaken' },
        { id: 'grove', name: 'Grove', icon: '🌲', side: 'back', hp: 0.10, effect: 'sever' }
      ],
      toppleNeedsGround: false,
      topple: 0.18,
      intro: 'Break both front legs to topple it, together it falls fast!'
    }
  };

  // ---- models ----------------------------------------------------------------------------------
  const PHONE = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || new URLSearchParams(location.search).get('fx') === 'low';
  const sfx = PHONE ? '_lite' : '';
  //  rigged: has a skeleton and clips made in Blender (Idle, Walk, Attack, Attack2, Roar, Hit, Death)
  //  motion: (unrigged only) how the vertex shader moves it · rotY: turns it to face +z
  const CLIPS = { Idle_Loop: 'Idle', Jog_Fwd_Loop: 'Walk', Walk_Loop: 'Walk', Sprint_Loop: 'Walk', Sword_Attack: 'Attack', Sword_Heavy_Combo: 'Attack2', Taunt: 'Roar', Hit_Chest: 'Hit', Death01: 'Death' };
  const MODELS = {
    'giant/ignaroth': { file: 'giants/ignaroth' + (PHONE ? '_lite.glb?v=3' : '.glb?v=4'), rigged: true, wings: true },
    'giant/thornback': { file: 'giants/thornback' + (PHONE ? '_lite.glb' : '.glb?v=3'), rigged: true },
    'giant/hywirl': { file: 'giants/hywirl' + sfx + '.glb?v=2', rigged: true, rotY: Math.PI / 2, tint: [0x8fcfff, 0.35] },      // pale model: a touch of storm blue under the game's light
    'giant/leviathan': { file: 'giants/leviathan' + sfx + '.glb?v=2', rigged: true },
    // the scythe baked into the model (child of the right-hand bone) was held by the end of its shaft and poked out
    // sideways, and his clips are sword clips: it is hidden and he carries a sword in his fist instead (?malsword=0: scythe)
    'giant/malakor_knight': { file: 'giants/malakor_knight' + sfx + '.glb?v=2', rigged: true, sword: new URLSearchParams(location.search).get('malsword') !== '0' },
    // the titan: a blade-armed colossus rooted on its pedestal (rigged in Blender); Malakor becomes it in his last phase
    'giant/malakor_titan': { file: 'giants/malakor_titan' + sfx + '.glb?v=2', rigged: true }
  };
  const BM = window.CR_BOSSMODELS && CR_BOSSMODELS.DEFS;
  // Ignaroth also flies: its own clips for the opening's scripted flight (mmo_bossopen.js)
  const FLIGHT = { Fly: 'Fly', Glide: 'Glide', Dive: 'Dive', TakeOff: 'TakeOff', Land: 'Land', Stagger: 'Stagger', Roar: 'Roar' };
  MODELS['giant/ignaroth'].extra = FLIGHT;
  if (BM) Object.keys(MODELS).forEach((k) => { BM[k] = { file: MODELS[k].file, rotY: MODELS[k].rotY || 0, clips: MODELS[k].rigged ? Object.assign({}, CLIPS, MODELS[k].extra || {}) : {} }; });
  // The Tripo models have no skeleton yet, so they can't walk or attack convincingly: until they are rigged
  // and animated they stay off (?giants=on shows them for testing). The giants keep their animated models.
  const TRIPO_ON = new URLSearchParams(location.search).get('giants') === 'on';
  const RIGGED_ON = new URLSearchParams(location.search).get('giants') !== 'off';
  const TITAN_PHASE = 2;   // Malakor's phases: 0 (100%), 1 (66%), 2 (33%, enraged): the titan arrives with the last, on a fresh health bar
  // the rigged giants (skeleton + clips): on by default, standing on the ground, and bigger than before
  if (BM && RIGGED_ON) {
    (M.ZONES || []).forEach((z) => {
      const wb = z.worldBoss;
      if (wb && wb.type === 'ember_wyrm') { wb.model = 'giant/ignaroth'; wb.height = 16; wb.hover = 0; delete wb.tint; }
      if (z.boss && z.boss.type === 'malakor') { z.boss.model = 'giant/malakor_knight'; delete z.boss.legacy; delete z.boss.scale; z.boss.height = 5.8; }
      // Hywirl (a serpent that slithers on the ground) and the Leviathan (tentacles on the ground): rigged, grounded
      if (wb && wb.type === 'storm_sovereign') { wb.model = 'giant/hywirl'; wb.height = 9; wb.hover = 0; delete wb.tint; delete wb.legacy; delete wb.scale; }
      if (wb && wb.type === 'leviathan') { wb.model = 'giant/leviathan'; wb.height = 12; wb.hover = 0; delete wb.tint; delete wb.legacy; delete wb.scale; }
    });
    if (M.MOB_TYPES && M.MOB_TYPES.ember_wyrm) { M.MOB_TYPES.ember_wyrm.model = 'giant/ignaroth'; M.MOB_TYPES.ember_wyrm.hover = 0; }
    if (M.MOB_TYPES && M.MOB_TYPES.storm_sovereign) { M.MOB_TYPES.storm_sovereign.model = 'giant/hywirl'; M.MOB_TYPES.storm_sovereign.hover = 0; }
    if (M.MOB_TYPES && M.MOB_TYPES.leviathan) { M.MOB_TYPES.leviathan.model = 'giant/leviathan'; M.MOB_TYPES.leviathan.hover = 0; delete M.MOB_TYPES.leviathan.tint; }
  }
  if (BM && TRIPO_ON) {
    const setBoss = (b, key, h, hover) => { if (!b) return; b.model = key; delete b.legacy; delete b.scale; if (h) b.height = h; if (hover != null) b.hover = hover; };
    (M.ZONES || []).forEach((z) => {
      const wb = z.worldBoss;
      if (wb && wb.type === 'ember_wyrm') setBoss(wb, 'giant/ignaroth', 11, 4.5);
      if (wb && wb.type === 'storm_sovereign') { setBoss(wb, 'giant/hywirl', 9, 0); delete wb.tint; }
      if (wb && wb.type === 'leviathan') { setBoss(wb, 'giant/leviathan', 12, 0); delete wb.tint; }
      if (z.boss && z.boss.type === 'malakor') setBoss(z.boss, 'giant/malakor_knight', 6.5);
    });
    if (M.MOB_TYPES && M.MOB_TYPES.ember_wyrm) M.MOB_TYPES.ember_wyrm.model = 'giant/ignaroth';
  }
  // Thornback, a world boss for Whisperwood (the first one a new player can reach, Level 12). Its arena is part
  // of the world layout (network version 14), so it exists either way; until its own model is rigged it uses
  // the animated stone golem, tinted moss green
  {
    const Zs = M.ZONES || [];
    const golem = (Zs.find((q) => q.id === 'frostpeak') || {}).boss;
    Zs.forEach((z) => {
      if (z.id === 'whisperwood' && !z.worldBoss) {
        z.worldBoss = {
          type: 'thornback', model: RIGGED_ON ? 'giant/thornback' : ((golem && golem.model) || 'sf/frostmaw'), tint: RIGGED_ON ? 0 : 0x7fae5a, name: 'Thornback Behemoth', title: 'The Walking Grove — World Boss', lv: 12, height: RIGGED_ON ? 15 : 10, hover: 0, respawnMin: 10,
          phases: [
            { hp: 1.0, gap: 3.0, rotation: ['charge', 'quake', 'slam', 'cleave'] },
            { hp: 0.55, gap: 2.6, rotation: ['quake', 'charge', 'meteors', 'slam'], say: 'The grove awakens!' },
            { hp: 0.25, gap: 2.1, rotation: ['quake', 'meteors', 'charge', 'summon', 'slam'], enrage: true, say: 'Roots tear the earth!' }
          ],
          names: { charge: 'Trampling Rush', quake: 'Earthquake Stomp', slam: 'Body Slam', cleave: 'Tusk Sweep', meteors: 'Falling Timber', summon: 'Call the Pack' },
          adds: 'thicket_hound'
        };
      }
    });
    if (M.MOB_TYPES && !M.MOB_TYPES.thornback) M.MOB_TYPES.thornback = { model: RIGGED_ON ? 'giant/thornback' : ((golem && golem.model) || 'sf/frostmaw'), height: 2.4, speed: 3.4, hp: 1, dmg: 1 };
  }

  if (BM && TRIPO_ON) {
    const tz = (M.ZONES || []).find((z) => z.id === 'whisperwood');
    if (tz && tz.worldBoss) { tz.worldBoss.model = 'giant/thornback'; tz.worldBoss.height = 14; delete tz.worldBoss.tint; }
    if (M.MOB_TYPES && M.MOB_TYPES.thornback) M.MOB_TYPES.thornback.model = 'giant/thornback';
  }

  // vertex motion, in the model's own space (each Tripo model is ~1 unit across, y up, facing +z
  // before rotY; Hywirl's body runs along x, head at -x)
  const MOTION = {
    wings: `float gw = smoothstep(0.10, 0.48, abs(position.x));
      transformed.y += sin(uGT * 3.0 + uGA * 2.0) * gw * gw * (0.11 + 0.08 * uGA);
      transformed.z -= gw * gw * 0.03 * sin(uGT * 3.0 + 1.2);`,
    serpent: `float gk = clamp(position.x + 0.5, 0.0, 1.0);
      transformed.z += sin(position.x * 11.0 - uGT * 3.2) * 0.035 * smoothstep(0.05, 0.35, gk);
      transformed.y += sin(position.x * 7.0 - uGT * 2.4) * 0.015 * gk;`,
    tentacles: `float gr = length(position.xz), ga = atan(position.z, position.x);
      float gt = smoothstep(0.18, 0.45, gr) * (1.0 - smoothstep(0.06, 0.22, position.y));
      transformed.y += sin(ga * 3.0 + uGT * 2.1 + gr * 9.0) * 0.045 * gt;
      transformed.xz += normalize(position.xz + 1e-4) * sin(uGT * 1.7 + ga * 2.0) * 0.02 * gt;`,
    arms: `float gaw = smoothstep(0.24, 0.46, abs(position.x)) * smoothstep(0.15, 0.3, position.y);
      transformed.z += sin(uGT * 1.5 + sign(position.x) * 1.6) * 0.05 * gaw + uGA * 0.08 * gaw;`,
    knight: `float gc = smoothstep(0.1, 0.45, position.y) * (1.0 - smoothstep(0.55, 0.75, position.y));
      transformed.x += sin(uGT * 1.1 + position.y * 4.0) * 0.006 * gc;`,
    heavy: `transformed.y += sin(uGT * 2.0) * 0.004 * smoothstep(0.3, 0.9, position.y);`
  };
  function patchMotion(root, kind, U) {
    const code = MOTION[kind];
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((mt) => {
        if (mt.userData.giantMotion) return;
        mt.userData.giantMotion = kind;
        const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
        mt.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(this, sh, r);
          sh.uniforms.uGT = U.uGT; sh.uniforms.uGA = U.uGA;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGT; uniform float uGA;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code + '\ntransformed *= 1.0 + sin(uGT * 1.3) * 0.008;');
        };
        mt.customProgramCacheKey = () => 'giant-' + kind + (prevKey ? prevKey() : '');
        mt.needsUpdate = true;
      });
    });
  }
  // signature moves join the ability library (shape handled in runBossAbility below)
  M.ABILITIES.diveburn = { shape: 'diveburn', windup: 1.5, mult: 2.6, hint: 'Get off the red line!' };
  // Ignaroth's rotation: the Dive Burn replaces the plain charge (it only flies while it has wings)
  (M.ZONES || []).forEach((z) => {
    const wb = z.worldBoss;
    if (!wb || !GIANTS[wb.type]) return;
    const G = GIANTS[wb.type];
    wb.height = G.height; wb.hover = G.hover;
    if (wb.type === 'ember_wyrm') {
      wb.phases.forEach((ph) => { ph.rotation = ph.rotation.map((k) => (k === 'charge' ? 'diveburn' : k)); });
      wb.names = Object.assign({}, wb.names, { diveburn: 'Dive Burn' });
    }
  });

  const SCALE = [1, 1, 1.7, 2.3, 2.8];
  const TOPPLE_S = 8;
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);
  const sideOf = (m, x, z) => {
    let d = Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const a = Math.abs(d);
    if (a < Math.PI / 4) return 'front';
    if (a > Math.PI * 3 / 4) return 'back';
    return d > 0 ? 'left' : 'right';                         // +angle: the boss's left (it faces +z at yaw 0)
  };

  const CSS = `
  #cr-giant { display: none; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 4px; font: 700 10.5px/1 'Plus Jakarta Sans', Inter, sans-serif; color: #f5f2eb; }
  #cr-giant.on { display: flex; }
  #cr-giant .pt { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px 3px 5px; border-radius: 999px; background: rgba(0,0,0,.45); border: 1px solid rgba(255,255,255,.18); }
  #cr-giant .pt i { display: block; width: 26px; height: 3px; border-radius: 2px; background: rgba(255,255,255,.15); overflow: hidden; }
  #cr-giant .pt i b { display: block; height: 100%; background: #ffd56b; }
  #cr-giant .pt.br { opacity: .55; border-color: #7dffb0; color: #7dffb0; text-decoration: line-through; }
  #cr-giant .pt.lock { opacity: .55; }
  #cr-giant .tp { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; }
  #cr-giant .tp i { display: block; width: 70px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.15); overflow: hidden; }
  #cr-giant .tp i b { display: block; height: 100%; background: linear-gradient(90deg, #ffb02e, #fff0b0); }
  #cr-giant .tp.on { color: #ffe7a3; animation: crGiantPulse .5s ease-in-out infinite alternate; }
  @keyframes crGiantPulse { to { text-shadow: 0 0 10px rgba(255,213,107,.9); } }
  body.touch-ui #cr-giant { font-size: 9.5px; gap: 4px; }
  body.touch-ui #cr-giant .pt i { width: 18px; }
  body.touch-ui #cr-giant .tp i { width: 50px; }`;

  const orig = {
    applyDamageToMonster: GP.applyDamageToMonster, updateBossAI: GP.updateBossAI, runBossAbility: GP.runBossAbility,
    onBossEngaged: GP.onBossEngaged, onBossCastEvent: GP.onBossCastEvent, bossHit: GP.bossHit, updateMMOWorld: GP.updateMMOWorld,
    handleMonsterDeath: GP.handleMonsterDeath
  };

  Object.assign(GP, {
    giantOf(m) {
      if (!m || !m.isBoss || !m.bossDef) return null;
      const G = GIANTS[m.typeKey] || GIANTS[m.bossDef.type];
      if (!G) return null;
      if (!m.giant) {
        m.giant = {
          G, parts: G.parts.map((p) => ({ id: p.id, name: p.name, icon: p.icon, side: p.side, effect: p.effect, max: 1, hp: 1, broken: false })),
          topple: 0, toppled: 0, grounded: false, weakened: false, scaled: false
        };
        m.giant.parts.forEach((p, i) => { p.max = p.hp = Math.max(1, Math.round(m.maxHp * G.parts[i].hp)); });
      }
      return m.giant;
    },

    // ---- damage: double while toppled; the share that landed goes to the part on that side ----
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker) {
      const S = mob && !mob.dead && this.giantOf(mob);
      if (!S) return orig.applyDamageToMonster.apply(this, arguments);
      const args = Array.prototype.slice.call(arguments);
      if (S.toppled > 0) args[1] = baseDmg * 2;
      const hp0 = mob.hp;
      const r = orig.applyDamageToMonster.apply(this, args);
      const dealt = Math.max(0, hp0 - mob.hp);
      if (!dealt || mob.dead) return r;
      // a teammate's hit arrives with no attacker: find them by id, so the part on THEIR side takes it (not the host's)
      const net = arguments[5], peer = !attacker && net && net.attackerId && this.remotePeers ? this.remotePeers.get(net.attackerId) : null;
      const src = (attacker && attacker.pos) || (peer && peer.pos) || this.player.pos;
      const side = sideOf(mob, src.x, src.z);
      const part = S.parts.find((p) => !p.broken && p.side === side);
      if (part) {
        part.hp = Math.max(0, part.hp - dealt);
        if (part.hp <= 0 && (isHost(this) || mob._scripted)) this.breakPart(mob, part.id, false);
      }
      if (!S.toppled && (!S.G.toppleNeedsGround || S.grounded)) {
        S.topple += dealt / (mob.maxHp * S.G.topple);
        if (S.topple >= 1 && (isHost(this) || mob._scripted)) this.toppleGiant(mob, false);
      }
      return r;
    },

    breakPart(m, id, fromNet) {
      const S = this.giantOf(m); if (!S) return;
      const part = S.parts.find((p) => p.id === id);
      if (!part || part.broken) return;
      part.broken = true; part.hp = 0;
      if (!fromNet && !m._scripted && this.broadcastBossEvent) this.broadcastBossEvent(m, 'part', { part: id });
      const at = new THREE.Vector3(m.pos.x, 0, m.pos.z);
      // feedback: the hit lands, the arena shakes, loot spills out
      this.spawnFloatingText(at.clone().setY((m.desiredHeight || 6) * 0.7), `${part.name.toUpperCase()} BROKEN!`, '#ffd56b', 30);
      this.screenShake = Math.max(this.screenShake || 0, 0.55);
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, 10, 0xffd56b, 0.6);
      if (this.vfxShock) this.vfxShock(at, 9, 3.2, 0xffb347, 0xffffff, { r0: 1.0, dur: 0.55 });
      if (this.vfxRune) this.vfxRune(at, 7.5, 0xffd56b, 0xffffff, 1.1);
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(at.x, 3.2, at.z), 6.2, 0xffd56b, 0xffffff, 0.34);
      if (this.vfxArc) {
        this.vfxArc(new THREE.Vector3(at.x, 2.8, at.z), (m.yaw || 0), 7.5, 0xffd56b, 0xffffff, { tilt: 0.42, arc: 2.8, dur: 0.4 });
        this.vfxArc(new THREE.Vector3(at.x, 3.0, at.z), (m.yaw || 0) + 0.5, 7.0, 0xff7a2a, 0xffffff, { tilt: -0.42, arc: 2.6, dir: -1, dur: 0.36 });
      }
      if (this.vfxLight) this.vfxLight(at, 16, 0xffb347, 1.8, 0.55);
      if (this.vfxSparks) this.vfxSparks(at.clone().setY(3), 56, { cols: [0xffd56b, 0xffffff, 0xff8a2a], speed: [7, 18], life: [0.5, 1.15], width: 0.09, jitter: 1.1 });
      if (this.slowMo) this.slowMo(0.35, 0.45);
      if (this.haptic) this.haptic([30, 40, 50]);
      try {
        const L = this.player.level || 1;
        const it = this.generateItem({ ilvl: Math.max(L, m.level), rarity: part.effect === 'sever' ? 'epic' : 'rare', cls: this.player.classId });
        const drop = at.clone().add(new THREE.Vector3(Math.random() * 4 - 2, 0, Math.random() * 4 - 2));
        if (this.spawnItemDrop) this.spawnItemDrop(drop, it, Math.round(20 + m.level * 6), null);
      } catch (e) { /* loot is a bonus */ }
      S.topple = Math.min(0.99, S.topple + 0.25);
      if (part.effect === 'wing') {
        const both = S.parts.filter((p) => p.effect === 'wing').every((p) => p.broken);
        if (both && !S.grounded) {
          S.grounded = true;
          m.hover = 0;
          m.speed *= 0.8;
          if (m.bossDef && m.bossDef.phases) m._noDive = true;
          this.giantBanner('WINGS BROKEN!', `${m.name} is crippled · now you can topple it`);
          this.screenShake = Math.max(this.screenShake || 0, 0.8);
          if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, 18, 0xff8a2a, 0.8);
          if (this.vfxShock) this.vfxShock(at, 16, 4.5, 0xff8a2a, 0xffffff, { r0: 1.5, dur: 0.75 });
          if (this.spawnShockPillars) this.spawnShockPillars(at, 8, 6.2, 0xff8a2a, 0xffd56b);
          if (this.vfxPillar) this.vfxPillar(at, 10, 1.2, 0xff8a2a, 0xffffff, 0);
        } else if (!both) this.giantBanner(`${part.name.toUpperCase()} BROKEN!`, 'Break the other wing to ground it');
      } else if (part.effect === 'weaken') {
        S.weakened = true;
        this.giantBanner('HORNS BROKEN!', 'Its fire is weaker now');
      } else if (part.effect === 'leg') {
        const both = S.parts.filter((p) => p.effect === 'leg').every((p) => p.broken);
        if (both && !fromNet && (isHost(this) || m._scripted)) setTimeout(() => { if (!m.dead) this.toppleGiant(m, false); }, 400);
        else if (!both) this.giantBanner(`${part.name.toUpperCase()} BROKEN!`, 'Break the other leg and it falls');
      } else if (part.effect === 'sever') {
        this.giantBanner(part.id === 'grove' ? 'GROVE BURNED AWAY!' : 'TAIL SEVERED!', 'Epic loot dropped');
      }
    },

    toppleGiant(m, fromNet) {
      const S = this.giantOf(m); if (!S || S.toppled > 0) return;
      S.toppled = TOPPLE_S; S.topple = 0;
      if (!fromNet && this.broadcastBossEvent) this.broadcastBossEvent(m, 'topple', {});
      if (m.bossState) { m.bossState.cast = 0; m.bossState.cd = Math.max(m.bossState.cd || 0, 1.2); }
      m._dash = null;
      this.giantBanner('TOPPLED!', `Every hit deals double damage for ${TOPPLE_S} seconds`);
      this.screenShake = Math.max(this.screenShake || 0, 0.9);
      const at = new THREE.Vector3(m.pos.x, 0, m.pos.z);
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, 16, 0xffd56b, 0.8);
      if (this.vfxShock) this.vfxShock(at, 18, 4.8, 0xffd56b, 0xffffff, { r0: 2.0, dur: 0.78 });
      if (this.vfxRune) this.vfxRune(at, 12, 0xffd56b, 0xffffff, 1.3);
      if (this.spawnShockPillars) this.spawnShockPillars(at, 9, 7.0, 0xffd56b, 0xff8a2a);
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(at.x, 2.2, at.z), 7.5, 0xffd56b, 0xffffff, 0.36);
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(at.x, 1.5, at.z), 70, { cols: [0xffd56b, 0xffffff, 0xff8a2a], speed: [8, 22], life: [0.45, 1.1], grav: 12, width: 0.085, jitter: 2.4 });
      if (this.vfxLight) this.vfxLight(at, 18, 0xffd56b, 2.0, 0.7);
      if (this.slowMo) this.slowMo(0.3, 0.6);
      if (this.haptic) this.haptic([40, 30, 60]);
      if (window.CR_HAPPY) window.CR_HAPPY();
    },

    giantBanner(title, sub) {
      if (this.epicCallout) this.epicCallout(title, '#ffd56b');
      if (sub && this.showLootToast) this.showLootToast(`⚔️ ${sub}`);
    },

    // ---- AI: frozen while toppled; no Dive Burn once grounded --------------------------------
    updateBossAI(m, dt) {
      const S = this.giantOf(m);
      if (S && S.toppled > 0) {
        if (m.attackAnimTimer <= 0 && this.playEntityAnim) this.playEntityAnim(m, 'Hit_Chest');
        return { moving: false, engaged: true };
      }
      if (S && S.grounded && m.bossState && m.bossDef && !m._noDiveFixed) {
        m._noDiveFixed = true;
        // a grounded wyrm can't dive: swap the Dive Burn for a charge on the ground
        m.bossDef = Object.assign({}, m.bossDef, { phases: m.bossDef.phases.map((ph) => Object.assign({}, ph, { rotation: ph.rotation.map((k) => (k === 'diveburn' ? 'charge' : k)) })) });
      }
      return orig.updateBossAI.apply(this, arguments);
    },

    // ---- group scaling at the start of the fight ----------------------------------------------
    onBossEngaged(m) {
      const S = this.giantOf(m);
      if (S && !S.scaled && isHost(this)) {
        S.scaled = true;
        let n = 1;
        if (this.remotePeers) this.remotePeers.forEach((p) => { if (p && p.pos && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < (m.arenaR || 32) + 20) n++; });
        const k = SCALE[Math.min(4, n)];
        if (k > 1) {
          const frac = m.hp / m.maxHp;
          m.maxHp = Math.round(m.maxHp * k); m.hp = Math.round(m.maxHp * frac);
          S.parts.forEach((p) => { p.max = Math.round(p.max * k); p.hp = Math.round(p.hp * k); });
        }
        S.hunters = n;
      }
      const r = orig.onBossEngaged.apply(this, arguments);
      if (S && S.G.intro && !S.told) { S.told = true; setTimeout(() => this.giantBanner(m.name.toUpperCase(), S.G.intro), 1800); }
      return r;
    },

    onBossCastEvent(payload) {
      if (payload && payload.hostId !== this.playerToken && (payload.key === '@part' || payload.key === '@topple')) {
        const m = this.getMobById(payload.mobId);
        if (m && !m.dead) { if (payload.key === '@part') this.breakPart(m, payload.part, true); else this.toppleGiant(m, true); }
        return;
      }
      return orig.onBossCastEvent.apply(this, arguments);
    },

    // broken horns: its fire hits softer
    bossHit(m, mult, label) {
      const S = this.giantOf(m);
      if (S && S.weakened && /Breath|Dive|Fire|Inferno/i.test(label || '')) mult *= 0.6;
      return orig.bossHit.call(this, m, mult, label);
    },

    // ---- signature moves ----------------------------------------------------------------------
    runBossAbility(m, key, params) {
      const ab = M.ABILITIES[key];
      if (!ab || ab.shape !== 'diveburn') return orig.runBossAbility.apply(this, arguments);
      const def = m.bossDef || {};
      const name = (def.names && def.names[key]) || 'Dive Burn';
      const wind = ab.windup * (m.enraged ? 0.82 : 1);
      const len = 34, width = 7;
      // the line starts just behind the boss and runs through where the target stood
      const dx = (params.tx != null ? params.tx : this.player.pos.x) - m.pos.x, dz = (params.tz != null ? params.tz : this.player.pos.z) - m.pos.z;
      const dl = Math.hypot(dx, dz) || 1;
      const dir = new THREE.Vector3(dx / dl, 0, dz / dl);
      const from = new THREE.Vector3(m.pos.x - dir.x * 4, 0, m.pos.z - dir.z * 4);
      m.yaw = m.targetYaw = Math.atan2(dir.x, dir.z);
      m.attackAnimTimer = Math.max(m.attackAnimTimer || 0, wind + 1.2);
      if (this.playEntityAnim) this.playEntityAnim(m, 'Sword_Heavy_Combo', true);
      this.showBossCast(m, name, ab.hint, wind);
      let hit = false;
      if (this.bfxDiveBurn) {
        this.bfxDiveBurn(from, dir, {
          warn: wind, len, width,
          onPass: (u0, u1, mv) => {
            if (hit) return;
            const px = this.player.pos.x - from.x, pz = this.player.pos.z - from.z;
            const along = (px * dir.x + pz * dir.z) / len, across = Math.abs(px * dir.z - pz * dir.x);
            if (along >= u0 - 0.03 && along <= u1 + 0.03 && across <= width / 2) { hit = true; this.bossHit(m, ab.mult, name); }
          }
        });
      }
      // the wyrm rides its fire: a fast dash along the line once the warning ends (host moves it)
      if (isHost(this)) {
        setTimeout(() => {
          if (m.dead || (m.giant && m.giant.toppled > 0)) return;
          m._dash = { fx: m.pos.x, fz: m.pos.z, tx: from.x + dir.x * (len - 2), tz: from.z + dir.z * (len - 2), t: 0, dur: 0.9 };
        }, wind * 1000);
      }
    },

    // ---- per frame: topple timer, tilt, HUD ---------------------------------------------------
    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateGiants(dt); } catch (e) { if (!this._giantErr) { this._giantErr = true; console.warn('[giants]', e); } }
    },

    // a giant's model just appeared: give its materials the motion shader, and the knight his scythe
    giantDress(m) {
      const def = MODELS[m.modelKey]; if (!def || !m.glbNode) return;
      m._gm = { U: { uGT: { value: Math.random() * 10 }, uGA: { value: 0 } }, atk: 0, rigged: !!def.rigged };
      if (!def.rigged) patchMotion(m.glbNode, def.motion, m._gm.U);
      if (def.tint && !m.glbNode.userData.giantTinted) {
        m.glbNode.userData.giantTinted = true;
        const tc = new THREE.Color(def.tint[0]);
        m.glbNode.traverse((o) => { if (o.isMesh && o.material && o.material.color && !o.material.userData.giantTint) { o.material.userData.giantTint = true; o.material.color.lerp(tc, def.tint[1]); } });
      }
      if (def.weapon) this.giantWeapon(m, def.weapon, def.hand);
      if (def.sword) this.giantKnightSword(m);
    },

    // Malakor's sword: gripped through the middle of his (sculpted, closed) right fist. The grip is built from the hand's
    // own finger bones (the fingers don't move in any clip), so it sits right in every pose and in the phone model too:
    // the blade comes out on the thumb side along the knuckle line, the crossguard rests on top of the fist
    giantKnightSword(m) {
      const root = m.glbNode; if (!root) return;
      const hand = root.getObjectByName('mixamorigRightHand');
      const bone = (k) => hand && hand.getObjectByName('mixamorigRightHand' + k);
      const idx = bone('Index1'), mid = bone('Middle1'), pin = bone('Pinky1');
      if (!idx || !mid || !pin) return;                                     // unexpected skeleton: keep the scythe
      const put = (tpl) => {
        if (m.dead || m.glbNode !== root || hand.getObjectByName('crKnightSword')) return;
        const fing = mid.position.clone().normalize();
        const along = idx.position.clone().sub(pin.position).normalize();
        const Y = along.sub(fing.clone().multiplyScalar(along.dot(fing))).normalize();   // blade
        const X = fing.clone().sub(Y.clone().multiplyScalar(fing.dot(Y))).normalize();   // crossguard along the fingers
        const Z = new THREE.Vector3().crossVectors(X, Y);
        const w = tpl.clone(true);
        w.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.frustumCulled = false; o.castShadow = true;
          // dark chrono steel with a faint violet glow (the scythe's colour), reads at a distance and in his dark arena
          const mt = o.material.clone();
          // (low metalness: his arena has no reflections to light a mirror-metal blade, it rendered black)
          if (mt.color) mt.color.setHex(0xc9cbe0);
          if (mt.emissive) { mt.emissive.setHex(0x6a35c4); mt.emissiveIntensity = 0.6; }
          if (mt.metalness !== undefined) { mt.metalness = 0.3; mt.roughness = 0.35; }
          o.material = mt;
          if (m.materials && m.materials.push) m.materials.push(mt);
        });
        const b = new THREE.Box3().setFromObject(tpl), sz = new THREE.Vector3(); b.getSize(sz);
        const LEN = 0.6, GRIP = 0.5;                                        // model units (he is ~1 tall); grip height on the sword
        const k = LEN / Math.max(sz.y, 1e-4);
        w.scale.setScalar(k); w.position.set(0, -GRIP * k, 0);
        const g = new THREE.Group(); g.name = 'crKnightSword'; g.userData.weaponId = 'Sword_Golden'; g.add(w);
        g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
        g.position.set(0.005, 0.085, 0.02);                                  // centre of the fist (hand bone space)
        hand.add(g);
        const scy = root.getObjectByName('Scythe'); if (scy) scy.visible = false;
        m._gWeapon = g;
      };
      const cached = this.modelCache && this.modelCache.weapon_Sword_Golden;
      if (cached) { put(cached); return; }
      this._gWeapons = this._gWeapons || {};
      if (this._gWeapons.Sword_Golden) { put(this._gWeapons.Sword_Golden); return; }
      const src = (document.querySelector('script[src*="mmo_giants.js"]') || document.querySelector('script[src*="game.bundle.js"]') || {}).src || '';
      const base = (src ? src.replace(/js\/[^/]+$/, '') : 'assets/') + 'models/weapons/';
      (this.loader || new THREE.GLTFLoader()).load(base + 'Sword_Golden.glb', (gl) => { this._gWeapons.Sword_Golden = gl.scene; put(gl.scene); }, undefined, () => {});
    },
    giantWeapon(m, id, handName) {
      const src = (document.querySelector('script[src*="mmo_giants.js"]') || document.querySelector('script[src*="game.bundle.js"]') || {}).src || '';
      const base = (src ? src.replace(/js\/[^/]+$/, '') : 'assets/') + 'models/weapons/';
      const put = (tpl) => {
        if (!m.glbNode || m.dead) return;
        const w = tpl.clone(true);
        const hand = handName && m.glbNode.getObjectByName(handName);
        const b = new THREE.Box3().setFromObject(w), sz = new THREE.Vector3(); b.getSize(sz);
        const c = new THREE.Vector3(); b.getCenter(c);
        const len = Math.max(sz.x, sz.y, sz.z, 1e-4);
        const g = new THREE.Group(); g.add(w); w.position.copy(c).negate();
        if (hand) {
          // in the hand: follows every swing. Size it in world units: about 70% of his height
          hand.add(g);
          m.glbNode.updateMatrixWorld(true);
          const hs = new THREE.Vector3(); hand.getWorldScale(hs);
          const want = (m.desiredHeight || 9) * 0.7;
          g.scale.setScalar(want / len / Math.max(1e-6, hs.x));
          g.rotation.set(0, 0, Math.PI / 2);                              // shaft along the grip
        } else {
          const k = 0.62 / len; w.position.multiplyScalar(k); w.scale.setScalar(k);
          g.position.set(-0.34, 0.47, 0.06); g.rotation.set(0.12, 0, 0.18);
          const root = m.glbNode.getObjectByName('crBossNorm') ? m.glbNode.getObjectByName('crBossNorm').parent : m.glbNode;
          root.add(g);
        }
        m._gWeapon = g;
      };
      this._gWeapons = this._gWeapons || {};
      if (this._gWeapons[id]) { put(this._gWeapons[id]); return; }
      (this.loader || new THREE.GLTFLoader()).load(base + id + '.glb', (gl) => { this._gWeapons[id] = gl.scene; put(gl.scene); }, undefined, () => {});
    },

    // Malakor: the knight, then in his last phase (a third of his health left) the titan. Checked every frame from
    // the shared phase, so co-op peers, late joiners and a reset fight all show the right form
    malakorForm(m) {
      // fetch the titan as soon as Malakor is around, so it is ready when his last phase comes
      if (!m._titanPre) { m._titanPre = true; this.ensureMobModel('giant/malakor_titan', (ok) => { if (!ok) m._titanDone = true; }); }
      const phase = (m.bossState && m.bossState.phase) || 0;
      const want = phase >= TITAN_PHASE ? 'titan' : 'knight';
      if ((m._mForm || 'knight') === want || m._mFormBusy) return;
      const key = want === 'titan' ? 'giant/malakor_titan' : 'giant/malakor_knight';
      m._mFormBusy = true;
      this.ensureMobModel(key, (ok) => {
        m._mFormBusy = false;
        if (!ok) { if (want === 'titan') m._titanDone = true; return; }   // no titan to show: let him die as the knight
        if (m.dead) return;
        m._mForm = want;
        m._titanDone = want === 'titan';
        if (want === 'titan') {
          m._knightSpeed = m._knightSpeed || m.speed;
          m.desiredHeight = 13; m.speed = 0;             // rooted on its pedestal: it fights where it rises
          // the titan is a second fight, not the knight's last sliver: it rises with a full health bar.
          // Every peer refills on its own rise; incoming hits only ever lower hp, so peers that rise late catch up
          m.hp = m.maxHp; m._plateDirty = true;
          if (m.nameplateSprite) m.nameplateSprite.userData.lastKey = '';
        } else {
          m.desiredHeight = 5.8; if (m._knightSpeed) m.speed = m._knightSpeed;
        }
        m.modelKey = key;
        this.applyMobModel(m);
        if (m.nameplateSprite) m.nameplateSprite.position.y = m.desiredHeight + (m.hover || 0) + 0.55;
        if (want !== 'titan') return;
        // the new model's materials missed the enrage glow the phase change gave the knight
        if (m.enraged && m.materials) m.materials.forEach((mat) => { if (mat.emissive) { mat.emissive.setHex(0x8a1010); mat.emissiveIntensity = 0.9; } });
        this.playEntityAnim(m, 'Taunt', true);
        m.attackAnimTimer = 1.4;
        this.playMalakorTitanVfx(m);
        if (this.addChatMessage) this.addChatMessage(m.name, `⚠️ ${m.name} casts off the knight's shell and rises as the Chrono Titan!`, 'sys-boss');
      });
    },

    // 8 sculpted helical chrono void-flame ribbons spiraling up around Malakor's Titan silhouette
    spawnMalakorAscension(pos) {
      if (!this.scene) return;
      const STRIPS = 8, SEGS = 24;
      const P = [], A = [], C = [], PH = [], I = [];
      for (let s = 0; s < STRIPS; s++) {
        const ang0 = (s / STRIPS) * Math.PI * 2;
        const phase = s * 0.785398;
        const rBase = 2.6 + (s % 2) * 1.15;
        const twist = 3.8 + (s % 3) * 0.7;
        const maxH = 16.5 + (s % 2) * 3.2;
        const baseV = s * (SEGS + 1) * 2;
        for (let i = 0; i <= SEGS; i++) {
          const t = i / SEGS;
          const ang = ang0 + t * twist;
          const r = rBase * (1.25 - 0.55 * t) * (1.0 + 0.18 * Math.sin(t * Math.PI * 2.0));
          const y = t * maxH;
          const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r;
          const w = (0.42 + 0.16 * (s % 2)) * Math.pow(Math.max(1e-4, Math.sin(t * Math.PI)), 0.65);
          const wx = (Math.cos(ang) * 0.38 - Math.sin(ang) * 0.45) * w;
          const wy = 0.76 * w;
          const wz = (Math.sin(ang) * 0.38 + Math.cos(ang) * 0.45) * w;
          P.push(cx - wx, y - wy, cz - wz, cx + wx, y + wy, cz + wz);
          A.push(t, t); C.push(-1, 1); PH.push(phase, phase);
          if (i < SEGS) {
            const v0 = baseV + i * 2;
            I.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(A, 1));
      geo.setAttribute('aAcross', new THREE.Float32BufferAttribute(C, 1));
      geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(PH, 1));
      geo.setIndex(I);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uFade: { value: 1 },
          uVoid: { value: new THREE.Color(0xc84bff) },
          uGold: { value: new THREE.Color(0xffd56b) },
          uCyan: { value: new THREE.Color(0x38e8ff) }
        },
        vertexShader: `
          #include <common>
          uniform float uTime;
          attribute float aAlong; attribute float aAcross; attribute float aPhase;
          varying float vAlong; varying float vAcross; varying float vPhase;
          void main() {
            vAlong = aAlong; vAcross = aAcross; vPhase = aPhase;
            vec3 transformed = position;
            float s = sin(aAlong * 7.0 - uTime * 7.5 + aPhase);
            vec2 rad = vec2(position.x, position.z);
            float rl = length(rad);
            if (rl > 1e-4) transformed.xz += (rad / rl) * (0.35 * s * aAlong);
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uFade; uniform vec3 uVoid; uniform vec3 uGold; uniform vec3 uCyan;
          varying float vAlong; varying float vAcross; varying float vPhase;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            float across = 1.0 - smoothstep(0.14, 1.0, abs(vAcross));
            float env = smoothstep(0.0, 0.12, vAlong) * pow(max(1e-4, 1.0 - vAlong), 0.72);
            float n = vn(vec2(vAlong * 5.0 - uTime * 4.8 + vPhase, vAcross * 2.4));
            float tongue = smoothstep(0.16 + vAlong * 0.42, 0.86, n);
            float core = exp(-abs(vAcross) * 4.8);
            float a = across * env * (0.4 + 0.85 * tongue) * uFade;
            vec3 c = mix(uVoid, uCyan, smoothstep(0.3, 0.9, vAlong) * 0.45) * (a * 1.75) + uGold * (core * env * (0.4 + 0.7 * tongue) * 1.25) * uFade;
            gl_FragColor = vec4(min(c, vec3(3.0)), clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, 0, pos.z);
      mesh.frustumCulled = false;
      mesh.renderOrder = 14;
      this.scene.add(mesh);
      (this._malakorHelices || (this._malakorHelices = [])).push({ mesh, geo, mat, t: 0, dur: 2.35 });
    },

    playMalakorTitanVfx(m) {
      if (!m || !m.pos) return;
      const p = new THREE.Vector3(m.pos.x, 0, m.pos.z);
      const T = this.bossTheme ? this.bossTheme(m) : { main: 0xc84bff, accent: 0xffd56b, core: 0xfff6dc };
      m._titanRiseT = 0.001;
      if (m.meshRoot) m.meshRoot.scale.setScalar(0.55);
      // Stage 0: Temporal implosion & knight shell shatter
      if (this.slowMo) this.slowMo(0.28, 0.85);
      if (this.epicFreeze) this.epicFreeze(0.11);
      if (this.epicCallout) this.epicCallout('CHRONO TITAN AWAKENS', '#c84bff');
      if (this.epicLines) this.epicLines(0.75, 900);
      if (this.epicFlash) this.epicFlash(0.55, 620, '#e8c4ff');
      if (this.epicBoom) this.epicBoom(0.65, 1.0);
      if (this.fovPunch) this.fovPunch(-5.5);
      this.screenShake = Math.max(this.screenShake || 0, 0.95);
      if (this.vfxShock) this.vfxShock(p, 2.5, 4.5, 0xc84bff, 0xffd56b, { r0: 16, dur: 0.42 });
      if (this.vfxRune) {
        this.vfxRune(p, 15, 0xc84bff, 0xffd56b, 2.6);
        this.vfxRune(p, 9.5, 0xffd56b, 0xffffff, 2.2);
      }
      if (this.spawnChronoMirrorShatter) this.spawnChronoMirrorShatter(new THREE.Vector3(p.x, 3.5, p.z));
      if (this.vfxSparks) {
        this.vfxSparks(new THREE.Vector3(p.x, 4.0, p.z), 80, { cols: [0xc84bff, 0xffd56b, 0x38e8ff, 0xffffff], speed: [8, 22], life: [0.45, 1.05], grav: 9, width: 0.085, jitter: 2.0 });
      }
      // Stage 1: Sky-splitting beam + 8 helical void-gold ribbons + branching chrono lightning
      const stage1 = () => {
        this.spawnMalakorAscension(p);
        if (this.spawnLightPillar) {
          this.spawnLightPillar(p, 0xc84bff, 2.6, 2.8, 42);
          this.spawnLightPillar(p, 0xffd56b, 2.0, 1.35, 38);
        }
        if (this.spawnLightningArc) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + 0.25;
            const r = 7.5 + (i % 2) * 3.5;
            const start = new THREE.Vector3(p.x + Math.cos(a) * 1.4, 6 + (i % 3) * 2.5, p.z + Math.sin(a) * 1.4);
            const end = new THREE.Vector3(p.x + Math.cos(a) * r, 0.2, p.z + Math.sin(a) * r);
            this.spawnLightningArc(start, end, i % 3 === 0 ? 0xffd56b : (i % 2 === 0 ? 0x38e8ff : 0xc84bff), { width: 0.2, dur: 0.55 });
          }
        }
      };
      // Stage 2: Titan emergence crystal crater + cataclysmic shockwaves
      const stage2 = () => {
        if (this.spawnShockPillars) this.spawnShockPillars(p, 10, 8.5, 0xc84bff, 0xffd56b);
        if (this.vfxShock) {
          this.vfxShock(p, 26, 6.5, 0xc84bff, 0xffffff, { r0: 2.5, dur: 0.95 });
          this.vfxShock(p, 18, 3.8, 0xffd56b, 0xffffff, { r0: 1.5, dur: 0.75 });
        }
        if (this.vfxGroundRing) this.vfxGroundRing(p, 2.0, 24, 0xc84bff, 0xffd56b, 0.85);
        this.spawnShockwaveRing && this.spawnShockwaveRing(p, 22, T.main, 0.9);
        if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(p.x, 5, p.z), 13, 0xc84bff, 0xfff6dc, 0.55);
        if (this.vfxLight) this.vfxLight(p, 28, 0xc84bff, 2.5, 1.2);
      };
      if (this.vfxLater) {
        this.vfxLater(0.08, stage1);
        this.vfxLater(0.32, stage2);
      } else {
        stage1();
        stage2();
      }
    },

    // Malakor can't be killed before the titan has risen: a big hit that takes the knight from above a third of
    // his health to zero leaves him just under a third instead, which starts the last phase (and the titan).
    // Every peer applies the same rule, so a client's killing blow doesn't end the fight on the host either.
    // A late joiner that never saw the fight (no bossState) accepts the death as sent.
    handleMonsterDeath(mob, fromNetwork, hitDir) {
      if (mob && !mob.dead && RIGGED_ON && mob.isBoss && mob.bossDef && mob.bossDef.type === 'malakor' &&
          mob.bossState && !mob._titanDone) {
        mob.hp = Math.max(1, Math.floor(mob.maxHp * 0.32));
        mob._plateDirty = true;
        return undefined;
      }
      return orig.handleMonsterDeath.apply(this, arguments);
    },

    updateGiants(dt) {
      let show = null, best = 1e9;
      (this.monsters || []).forEach((m) => {
        if (m.isBoss && m.bossDef && m.bossDef.type === 'malakor' && !m.dead && RIGGED_ON) this.malakorForm(m);
        if (m._titanRiseT > 0 && !m.dead && m.meshRoot) {
          m._titanRiseT += dt;
          const k = Math.min(1, m._titanRiseT / 1.0);
          const ease = 1 - Math.pow(1 - k, 3);
          m.meshRoot.scale.setScalar(0.55 + 0.45 * ease);
          if (k >= 1) m._titanRiseT = 0;
        }
        if (m._mForm === 'titan' && !m.dead && !this._ultraLow && this.vfxSparks) {
          m._titanEmbT = (m._titanEmbT || 0) - dt;
          if (m._titanEmbT <= 0) {
            m._titanEmbT = 0.22;
            this.vfxSparks(new THREE.Vector3(m.pos.x, 1.2, m.pos.z), 4, { cols: [0xc84bff, 0xffd56b, 0x38e8ff], speed: [1.5, 3.8], life: [0.6, 1.2], grav: -3.5, width: 0.06, jitter: 2.2 });
          }
        }
        if (MODELS[m.modelKey] && m.glbNode && m._gmNode !== m.glbNode) { m._gmNode = m.glbNode; this.giantDress(m); }
        if (m._gm) {
          const G = m._gm;
          G.U.uGT.value += dt * (m.enraged ? 1.4 : 1);
          G.atk = Math.max(0, Math.min(1, G.atk + ((m.attackAnimTimer || 0) > 0 ? dt * 3 : -dt * 2)));
          G.U.uGA.value = G.atk;
          const norm = m.glbNode && m.glbNode.getObjectByName('crBossNorm');
          if (norm && !G.rigged) {
            const S0 = m.giant;
            norm.rotation.x = (S0 && S0.toppled > 0) ? 0 : -0.12 * G.atk;                 // lean into an attack
          }
        }
        if (m._gm && m._gm.rigged && !m.dead && MODELS[m.modelKey] && MODELS[m.modelKey].wings) this.giantWingSound(m);
        const S = m.giant; if (!S || m.dead) return;
        if (S.toppled > 0) {
          S.toppled -= dt;
          const node = m.glbNode;
          const k = S.toppled > 0 ? Math.min(1, (TOPPLE_S - S.toppled) * 3, S.toppled * 2) : 0;
          if (node) node.rotation.z = 0.55 * k;                         // collapsed on its side
          if (S.toppled <= 0) { S.toppled = 0; if (node) node.rotation.z = 0; this.giantBanner(`${m.name.toUpperCase()} RISES`, 'Fill the topple meter again'); }
        }
        const d = Math.hypot(m.pos.x - this.player.pos.x, m.pos.z - this.player.pos.z);
        if (m.bossState && m.bossState.engaged && d < 80 && d < best) { best = d; show = m; }
      });
      this.renderGiantHud(show);
      this.giantCamera(show && !show._scripted ? show : null, dt);          // the opening frames its own dragon (mmo_bossopen.js)
      if (this._malakorHelices) {
        for (let i = this._malakorHelices.length - 1; i >= 0; i--) {
          const h = this._malakorHelices[i];
          h.t += dt;
          const k = h.t / h.dur;
          h.mat.uniforms.uTime.value = h.t;
          h.mat.uniforms.uFade.value = k < 0.14 ? k / 0.14 : Math.max(0, 1 - (k - 0.14) / 0.86);
          if (h.t >= h.dur) {
            this.scene.remove(h.mesh); h.geo.dispose(); h.mat.dispose();
            this._malakorHelices.splice(i, 1);
          }
        }
      }
    },

    // ---- wing beats: heard, not just seen -----------------------------------------------------------
    // Follows the real wingtip bone, so each flight clip (Fly, TakeOff, Land) makes its own beats in
    // time with the animation: each downstroke is a heavy whoomp of air (filtered noise swept low to
    // high), a deep thump you feel more than hear, and the snap of the leather at the bottom.
    // Synthesized in Web Audio: no sound file to download, a few nodes per beat.
    giantWingSound(m) {
      const A = this.audio; if (!A || !A.ctx || A.muted || A.ctx.state !== 'running') return;
      const G = m._gm, p = this.player;
      const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
      // only the flight clips beat the air (standing and walking move the wings a little too)
      const clip = m.activeAction && m.activeAction.getClip ? m.activeAction.getClip().name : '';
      if (d > 140 || !/(^|_)(Fly|TakeOff|Land)$/.test(clip)) { G.wy = null; return; }
      if (G.tip === undefined) {
        // the wingtip: the bone farthest out to the side in the model's rest pose
        G.tip = null; let far = 0; const v = new THREE.Vector3();
        m.glbNode.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(m.glbNode.matrixWorld).invert();
        m.glbNode.traverse((o) => { if (!o.isBone) return; v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv); if (Math.abs(v.x) > far) { far = Math.abs(v.x); G.tip = o; } });
        G.span = far || 1;
        G.inv = new THREE.Matrix4(); G.v = new THREE.Vector3();
      }
      if (!G.tip) return;
      // the tip's height in the model's own space (so flying up or down doesn't count as a beat)
      G.inv.copy(m.glbNode.matrixWorld).invert();
      const y = G.v.setFromMatrixPosition(G.tip.matrixWorld).applyMatrix4(G.inv).y / G.span;
      if (G.wy == null) { G.wy = y; G.top = y; G.dir = 0; return; }
      const dy = y - G.wy; G.wy = y;
      if (dy > 0.002) { if (G.dir < 0) G.top = y; G.dir = 1; G.top = Math.max(G.top, y); }
      else if (dy < -0.002) {
        // the wing starts coming down from high enough: that's a beat
        if (G.dir > 0 && G.top - y < 0.05) G.armed = true;
        G.dir = -1;
        if (G.armed && G.top - y > 0.06) {
          G.armed = false;
          const near = Math.max(0, 1 - d / 140);
          this.wingBeat(Math.min(1, 0.2 + near * near * 1.1) * (m._scripted ? 1 : 0.85), m.desiredHeight || 16);
        }
      }
    },
    wingBeat(vol, size) {
      const A = this.audio, ctx = A.ctx, t = ctx.currentTime, out = A.sfxGain || A.masterGain || ctx.destination;
      const big = Math.max(0.6, Math.min(1.4, size / 16));                 // bigger wings, lower and slower
      if (!this._wingNoise) {
        const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.9), ctx.sampleRate), c = b.getChannelData(0);
        let last = 0;
        for (let i = 0; i < c.length; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; c[i] = last; }   // softer than white noise
        this._wingNoise = b;
      }
      try {
        const len = 0.55 * big;
        // the rush of air: band-passed noise sweeping up then back down, a swell then a long tail
        const n = ctx.createBufferSource(); n.buffer = this._wingNoise; n.playbackRate.value = 0.9 + Math.random() * 0.2;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
        bp.frequency.setValueAtTime(160 / big, t); bp.frequency.exponentialRampToValueAtTime(620 / big, t + len * 0.3); bp.frequency.exponentialRampToValueAtTime(140 / big, t + len);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 1.6, t + len * 0.28); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + len + 0.05);
        // the push you feel: a low thump at the heart of the stroke
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(70 / big, t + len * 0.18); o.frequency.exponentialRampToValueAtTime(34 / big, t + len * 0.6);
        og.gain.setValueAtTime(0.0001, t); og.gain.setValueAtTime(0.0001, t + len * 0.16); og.gain.exponentialRampToValueAtTime(vol * 0.9, t + len * 0.24); og.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.7);
        o.connect(og); og.connect(out); o.start(t); o.stop(t + len);
        // the leather snapping taut at the bottom of the stroke
        const s = ctx.createBufferSource(); s.buffer = this._wingNoise; s.playbackRate.value = 1.6;
        const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1300; hp.Q.value = 1.2;
        const sg = ctx.createGain(), ts = t + len * 0.32;
        sg.gain.setValueAtTime(0.0001, t); sg.gain.setValueAtTime(0.0001, ts); sg.gain.exponentialRampToValueAtTime(vol * 0.35, ts + 0.012); sg.gain.exponentialRampToValueAtTime(0.0001, ts + 0.09);
        s.connect(hp); hp.connect(sg); sg.connect(out); s.start(t); s.stop(ts + 0.12);
      } catch (e) { /* audio is optional */ }
    },

    // a 13 m giant needs room: while one is in the fight the camera eases back and up, then returns
    // (if the player zooms by hand meanwhile, their choice is kept)
    giantCamera(m, dt) {
      if (m && m._tb) { this._gzBase = null; return; }          // the Thornback fight frames itself
      const want = m ? Math.min(30, (this._gzBase != null ? this._gzBase : this.cameraZoom) + 9) : null;
      if (m && this._gzBase == null) { this._gzBase = this.cameraZoom; this._gzSet = this.cameraZoom; }
      if (this._gzBase == null) return;
      if (Math.abs(this.cameraZoom - this._gzSet) > 0.6) { this._gzBase = null; return; }  // the player zoomed: leave it
      const target = m ? want : this._gzBase;
      this.cameraZoom += (target - this.cameraZoom) * Math.min(1, dt * 1.6);
      this._gzSet = this.cameraZoom;
      if (!m && Math.abs(this.cameraZoom - this._gzBase) < 0.05) { this.cameraZoom = this._gzBase; this._gzBase = null; }
    },

    renderGiantHud(m) {
      let el = document.getElementById('cr-giant');
      if (!el) {
        const hud = document.getElementById('boss-hud'); if (!hud) return;
        if (!document.getElementById('cr-giant-css')) { const st = document.createElement('style'); st.id = 'cr-giant-css'; st.textContent = CSS; document.head.appendChild(st); }
        el = document.createElement('div'); el.id = 'cr-giant'; hud.appendChild(el);
      }
      this._giantHudT = (this._giantHudT || 0) - 1;
      if (!m) { el.classList.remove('on'); return; }
      el.classList.add('on');
      if (this._giantHudT > 0) return;
      this._giantHudT = 6;                                              // every few frames is plenty
      const S = m.giant, locked = S.G.toppleNeedsGround && !S.grounded;
      const html = S.parts.map((p) => `<span class="pt${p.broken ? ' br' : ''}" title="Hit from the ${p.side}">${p.icon} ${p.name}${p.broken ? '' : `<i><b style="width:${Math.round(100 * p.hp / p.max)}%"></b></i>`}</span>`).join('')
        + `<span class="tp${S.toppled > 0 ? ' on' : ''}${locked ? ' lock' : ''}">${S.toppled > 0 ? `TOPPLED ×2 · ${Math.ceil(S.toppled)}s` : (locked ? 'Topple: break its wings first' : 'Topple')}<i><b style="width:${S.toppled > 0 ? 100 : Math.round(100 * Math.min(1, S.topple))}%"></b></i></span>`;
      if (html !== this._giantHtml) { this._giantHtml = html; el.innerHTML = html; }   // touch the page only when something changed
    }
  });
})();
