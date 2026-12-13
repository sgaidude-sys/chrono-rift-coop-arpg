/* =============================================================================
 * Chrono-Rift — Rift Incursions: event-only world bosses on a clock
 *
 *  • SCHEDULE: an Incursion opens every 3 hours on the hour (UTC 00, 03, 06 … 21) and stays open
 *    20 minutes. Saturday 18:00 UTC is the GRAND INCURSION (boss 3 levels higher, double chest).
 *    Everyone in the world gets the same one at the same time: the zone and the arena spot are a
 *    pure function of the time slot and the world seed.
 *  • WARNING: 5 minutes before, a card and a chat line for every hero in the world, with one-tap
 *    TRAVEL (lands you at the edge of the arena). The quest tracker shows the next/current one and
 *    the world map and minimap get a pin.
 *  • THE BOSS: Nihilwing, the Void Wyrm (Ignaroth's model, reshaded: dark body, violet rim light,
 *    star specks, a violet aura, 1.3× bigger). Its VOID DIVE leaves pools that pull heroes in and
 *    hurt while you stand in them. Group scaling, part breaks and topple come from mmo_giants.js.
 *  • SYNC: the boss id is inc~slot~zone~level~x~z, so every client builds the same monster from it
 *    (like Rift Surge mobs) and the host's snapshots/casts drive it as usual.
 *  • REWARD: every hero who fought it (hit it, or was within 60 m when it fell) opens an Incursion
 *    Chest once per Incursion: a legendary (or mythic) piece, gold and Rift Sigils. The first kill
 *    ever gives the title "Voidbreaker" for good.
 *
 *  • THE CRYSTAL COLOSSUS (every other Incursion): the Thornback giant turned to living stone with
 *    glowing crystal veins and four crystal clusters (crown, both shoulders, back). Each cluster is a
 *    breakable part (hit it from that side); every one shattered gives RESONANCE: +15% damage to
 *    the Colossus. While a cluster stands it fires PRISM BOLTS at you (keep moving), so breaking
 *    them also makes the fight safer. First kill: the title "Shardbreaker".
 *
 *  • THE ECLIPSE SERPENT (every third Incursion): Hywirl reshaded as a black sun: a dark body with
 *    a burning gold corona rim. Its TOTAL ECLIPSE darkens the world for 4 s and opens rings of
 *    stopped time on the ground; whoever is not inside a ring when the darkness ends takes a huge
 *    hit. The host picks the rings, so every hero sees the same ones. First kill: "Eclipsebreaker".
 *
 *  • THE DROWNED ABYSS (every fourth Incursion): the Leviathan from the deep: a navy-black hide with
 *    pulsing sea-green lights and a wet rim. Its ABYSSAL GRASP marks the ground under each hero; a
 *    tentacle bursts up there and whoever it catches is dragged toward its maw. DODGE while dragged
 *    to break free, or be crushed. First kill: the title "Tidebreaker".
 *
 *  • WHO IS INVITED: only heroes within 10 levels of the boss (Level 15 at least). A new hero used to
 *    get the card and TRAVEL too, landed beside a Lv 28-53 boss and died at once; lower heroes now see
 *    "Reach Level N to join" instead (chat once, and the tracker from Level 10), with no TRAVEL or map pin.
 *
 *  Save: mmoState.incursion = { kills, claimed: [slots] }
 *  Off switch: ?incursion=0 (or localStorage cr_incursion_off = 1). Testing: ?incursion=now (an
 *  Incursion that opened 5 s ago), ?incursion=soon (opens in 4m50s), ?inczone=<zone id>.
 *  Colossus: ?colossus=0 (or cr_colossus_off = 1); Serpent: ?serpent=0 (or cr_serpent_off = 1); Abyss: ?abyss=0
 *  (or cr_abyss_off = 1) take each out of the rotation; ?incboss=nihilwing | colossus | serpent | abyss
 *  forces one for testing.
 *  window.CR_INCURSION.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('incursion') === '0';
  try { if (localStorage.getItem('cr_incursion_off') === '1') off = true; } catch (e) { /* storage blocked */ }

  const EVERY = 3 * 3600 * 1000, OPEN = 20 * 60 * 1000, WARN = 5 * 60 * 1000;
  const ZONES = ['badlands', 'frostpeak', 'breach', 'infernal', 'citadel'];   // the Void Wyrm hunts the late game
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const SPAWN_R = 170, CHEST_R = 60;
  const VOID = { main: 0x9b4dff, accent: 0x38e8ff, core: 0xf3e8ff };
  const VOID_RAGE = { main: 0xff2a8a, accent: 0x9b4dff, core: 0xffe6f4 };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);

  // testing: shift the clock so an Incursion is open (or about to open) right now
  let shift = 0;
  {
    const q = QP.get('incursion'), now = Date.now(), nextStart = Math.ceil(now / EVERY) * EVERY, curStart = Math.floor(now / EVERY) * EVERY;
    if (q === 'now') shift = (curStart + 5000) - now;                     // now + shift = slot start + 5 s
    else if (q === 'soon') shift = (nextStart - 290000) - now;
  }
  const clock = () => Date.now() + shift;

  const slotOf = (t) => Math.floor(t / EVERY);
  const isGrand = (slot) => { const d = new Date(slot * EVERY); return d.getUTCDay() === 6 && d.getUTCHours() === 18; };

  // the Void Wyrm: Ignaroth reshaded, with the Void Dive (charge + pools) in its rotation
  function bossDef(lv, grand) {
    return {
      type: 'ember_wyrm', model: 'giant/ignaroth', name: 'Nihilwing', title: grand ? 'The Void Wyrm — Grand Incursion' : 'The Void Wyrm — Rift Incursion',
      lv, height: 16 * 1.3, hover: 0, incursion: true,
      phases: [
        { hp: 1.0, gap: 2.5, rotation: ['barrage', 'charge', 'meteors', 'quake'] },
        { hp: 0.6, gap: 2.2, rotation: ['nova', 'charge', 'barrage', 'meteors', 'charge'], say: 'The void hungers!' },
        { hp: 0.25, gap: 1.7, rotation: ['charge', 'meteors', 'nova', 'charge', 'quake'], enrage: true, say: 'Fall into nothing!' }
      ],
      names: { barrage: 'Null Breath', meteors: 'Starfall', nova: 'Event Horizon', quake: 'Wing of Night', charge: 'Void Dive' }
    };
  }

  // the Crystal Colossus: Thornback turned to living stone, four crystal clusters to shatter
  const CRYS = { main: 0x4ff3e6, accent: 0x9fd8ff, core: 0xf0ffff };
  const CRYS_RAGE = { main: 0x7a8cff, accent: 0x4ff3e6, core: 0xffffff };
  const RES_STEP = 0.15;                                                   // Resonance: +15% damage per shattered crystal
  function colossusDef(lv, grand) {
    return {
      type: 'thornback', model: 'giant/thornback', name: 'Crystal Colossus', title: grand ? 'The Living Geode — Grand Incursion' : 'The Living Geode — Rift Incursion',
      lv, height: 18 * 1.2, hover: 0, incursion: true,
      phases: [
        { hp: 1.0, gap: 2.6, rotation: ['charge', 'quake', 'slam', 'cleave'] },
        { hp: 0.6, gap: 2.3, rotation: ['quake', 'meteors', 'charge', 'slam', 'cleave'], say: 'The crystals sing!' },
        { hp: 0.25, gap: 1.8, rotation: ['meteors', 'quake', 'charge', 'slam', 'meteors'], enrage: true, say: 'Shatter with me!' }
      ],
      names: { charge: 'Geode Rush', quake: 'Crystal Stomp', slam: 'Prism Slam', cleave: 'Shard Sweep', meteors: 'Crystal Rain' }
    };
  }
  // its breakable parts (mmo_giants.js): one crystal cluster on each side of the body. at: where it sits in the
  // boss's own frame (it faces +z, its left is +x), measured on the rig at 21.6 m tall; it rides the nearest bone
  const CRYSTAL_G = {
    height: 21.6, hover: 0, toppleNeedsGround: false, topple: 0.18,
    intro: 'Shatter its crystals: each one makes your hits 15% stronger!',
    parts: [
      { id: 'front', name: 'Front crystals', icon: '💎', side: 'front', hp: 0.07, effect: 'crystal', at: [0, 12.5, 9.5], tilt: [0.45, 0], size: 3.6 },
      { id: 'left', name: 'Left crystals', icon: '💎', side: 'left', hp: 0.07, effect: 'crystal', at: [6.5, 11.5, 0], tilt: [0, -0.5], size: 3.6 },
      { id: 'right', name: 'Right crystals', icon: '💎', side: 'right', hp: 0.07, effect: 'crystal', at: [-6.5, 11.5, 0], tilt: [0, 0.5], size: 3.6 },
      { id: 'back', name: 'Back crystals', icon: '💎', side: 'back', hp: 0.08, effect: 'crystal', at: [0, 13.0, -8.5], tilt: [-0.45, 0], size: 4.4 }
    ]
  };

  // the Eclipse Serpent: Hywirl as a black sun; TOTAL ECLIPSE: rings of stopped time are the only shelter
  const ECL = { main: 0xffb347, accent: 0xff7a2a, core: 0xfff3d6 };
  const ECL_RAGE = { main: 0xff4a2a, accent: 0xffb347, core: 0xffe6d6 };
  const ECL_RING = 3.8;
  if (M.ABILITIES && !M.ABILITIES.eclipse) M.ABILITIES.eclipse = { shape: 'eclipse', radius: 9, windup: 4.2, mult: 3.4, hint: 'Stand inside a ring of stopped time!' };
  function serpentDef(lv, grand) {
    return {
      type: 'storm_sovereign', model: 'giant/hywirl', name: 'Eclipse Serpent', title: grand ? 'The Black Sun — Grand Incursion' : 'The Black Sun — Rift Incursion',
      lv, height: 9 * 1.4, hover: 0, incursion: true,
      phases: [
        { hp: 1.0, gap: 2.5, rotation: ['spin', 'barrage', 'eclipse', 'quake', 'meteors'] },
        { hp: 0.6, gap: 2.2, rotation: ['nova', 'eclipse', 'spin', 'barrage', 'quake', 'meteors'], say: 'The sun goes dark!' },
        { hp: 0.25, gap: 1.8, rotation: ['eclipse', 'quake', 'barrage', 'spin', 'eclipse', 'meteors'], enrage: true, say: 'There is no dawn!' }
      ],
      names: { spin: 'Umbral Coil', quake: 'Corona Pulse', barrage: 'Sunfire Scales', meteors: 'Falling Stars', nova: 'Black Sun', eclipse: 'Total Eclipse' }
    };
  }

  // the Drowned Abyss: the Leviathan risen from the deep; ABYSSAL GRASP: a tentacle drags you to its maw
  const ABY = { main: 0x41f0b0, accent: 0x2a6bff, core: 0xdcfff2 };
  const ABY_RAGE = { main: 0xff4a7a, accent: 0x41f0b0, core: 0xffe0ea };
  const GRASP_R = 3.4, GRASP_DRAG = 1.7, TENT_N = 10;
  const TV1 = new THREE.Vector3(), TV2 = new THREE.Vector3(), TV3 = new THREE.Vector3(), TV4 = new THREE.Vector3(), TV5 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), TA = new THREE.Vector3(), TB = new THREE.Vector3();
  if (M.ABILITIES && !M.ABILITIES.grasp) M.ABILITIES.grasp = { shape: 'grasp', radius: 6, windup: 1.5, mult: 2.4, hint: 'Leave the circle, or DODGE to break free!' };
  function abyssDef(lv, grand) {
    return {
      type: 'leviathan', model: 'giant/leviathan', name: 'Drowned Abyss', title: grand ? 'The Hungering Deep — Grand Incursion' : 'The Hungering Deep — Rift Incursion',
      lv, height: 12 * 1.3, hover: 0, incursion: true,
      phases: [
        { hp: 1.0, gap: 2.4, rotation: ['nova', 'grasp', 'barrage', 'quake', 'meteors'] },
        { hp: 0.6, gap: 2.1, rotation: ['grasp', 'barrage', 'nova', 'grasp', 'meteors', 'quake'], say: 'The tide rises!' },
        { hp: 0.25, gap: 1.7, rotation: ['grasp', 'quake', 'meteors', 'grasp', 'barrage', 'spin'], enrage: true, say: 'DROWN WITH ME!' }
      ],
      names: { nova: 'Abyssal Maw', barrage: 'Tentacle Lash', quake: 'Riptide', meteors: 'Drowning Rain', spin: 'Maelstrom', grasp: 'Abyssal Grasp' }
    };
  }

  // the bosses that take turns (by time slot): the id carries which one, so every client agrees
  const flagOff = (q, key) => { let o = QP.get(q) === '0'; try { if (localStorage.getItem(key) === '1') o = true; } catch (e) { /* storage blocked */ } return o; };
  const colOff = flagOff('colossus', 'cr_colossus_off'), serOff = flagOff('serpent', 'cr_serpent_off'), abyOff = flagOff('abyss', 'cr_abyss_off');
  const BOSSES = {
    nihilwing: { name: 'Nihilwing', full: 'Nihilwing, the Void Wyrm', icon: '🌌', type: 'ember_wyrm', def: bossDef, theme: VOID, rage: VOID_RAGE, title: 'tt_voidbreaker', titleName: 'Voidbreaker', cls: '' },
    colossus: { name: 'Crystal Colossus', full: 'the Crystal Colossus', icon: '💎', type: 'thornback', def: colossusDef, theme: CRYS, rage: CRYS_RAGE, title: 'tt_shardbreaker', titleName: 'Shardbreaker', cls: ' col' },
    serpent: { name: 'Eclipse Serpent', full: 'the Eclipse Serpent', icon: '🌑', type: 'storm_sovereign', def: serpentDef, theme: ECL, rage: ECL_RAGE, title: 'tt_eclipsebreaker', titleName: 'Eclipsebreaker', cls: ' ecl' },
    abyss: { name: 'Drowned Abyss', full: 'the Drowned Abyss', icon: '🔱', type: 'leviathan', def: abyssDef, theme: ABY, rage: ABY_RAGE, title: 'tt_tidebreaker', titleName: 'Tidebreaker', cls: ' aby' }
  };
  const VARS = ['nihilwing', 'colossus', 'serpent', 'abyss'];              // order is part of the id: only add to the end
  const varOn = (v) => !((v === 'colossus' && colOff) || (v === 'serpent' && serOff) || (v === 'abyss' && abyOff));
  const variantOf = (slot) => {
    const f = QP.get('incboss');
    if (f && BOSSES[f] && varOn(f)) return f;
    const on = VARS.filter(varOn);
    return on[((slot % on.length) + on.length) % on.length];
  };

  // the first-kill titles (star 0: earned only here, never in the Rift Cache)
  const COS = window.CR_GACHA && CR_GACHA.COS;
  if (COS && !COS.tt_voidbreaker) COS.tt_voidbreaker = { kind: 'title', star: 0, name: 'Voidbreaker', icon: '🌌', earned: true, how: 'Defeat Nihilwing in a Rift Incursion' };
  if (COS && !COS.tt_tidebreaker) COS.tt_tidebreaker = { kind: 'title', star: 0, name: 'Tidebreaker', icon: '🔱', earned: true, how: 'Defeat the Drowned Abyss in a Rift Incursion' };
  if (COS && !COS.tt_eclipsebreaker) COS.tt_eclipsebreaker = { kind: 'title', star: 0, name: 'Eclipsebreaker', icon: '🌑', earned: true, how: 'Defeat the Eclipse Serpent in a Rift Incursion' };
  if (COS && !COS.tt_shardbreaker) COS.tt_shardbreaker = { kind: 'title', star: 0, name: 'Shardbreaker', icon: '💎', earned: true, how: 'Defeat the Crystal Colossus in a Rift Incursion' };

  const info = { off, active: null, next: null, kills: 0 };
  window.CR_INCURSION = info;

  const CSS = `
  .cr-inc { margin-top: 6px; padding: 5px 7px; border-radius: 2px; background: rgba(155,77,255,.1); border-left: 2px solid #9b4dff;
    font: 600 11px/1.35 'Plus Jakarta Sans', Inter, sans-serif; color: #e9e4d8; }
  .cr-inc .h { display: flex; justify-content: space-between; gap: 6px; font: 800 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1.6px; color: #c79bff; }
  .cr-inc .h span:last-child { color: rgba(233,228,216,.6); letter-spacing: .5px; font-weight: 700; }
  .cr-inc.live .h span:first-child { color: #ff8ad8; animation: crIncPulse .8s ease-in-out infinite alternate; }
  .cr-inc b { color: #f3e8ff; }
  .cr-inc button { margin-top: 4px; padding: 3px 10px; border-radius: 999px; border: 1px solid #9b4dff; background: rgba(155,77,255,.22); color: #f3e8ff;
    font: 800 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1px; cursor: pointer; pointer-events: auto; }
  @keyframes crIncPulse { to { text-shadow: 0 0 10px rgba(255,138,216,.9); } }
  .cr-eng-card.cr-incc .k { color: #c79bff; }
  .cr-eng-card.cr-incc .big { filter: drop-shadow(0 0 14px rgba(155,77,255,.8)); }
  .cr-eng-card.cr-incc .rw { margin: 6px 0 2px; font: 700 12px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: #f3e8ff; }
  .cr-eng-card.cr-incc .bt { display: flex; gap: 8px; justify-content: center; }
  .cr-eng-card.cr-incc button.go { background: linear-gradient(180deg, #a865ff, #6a2fd0); color: #fff; border-color: #c79bff; }
  .cr-inc.col { background: rgba(79,243,230,.08); border-left-color: #4ff3e6; }
  .cr-inc.col .h { color: #7ff8ee; }
  .cr-inc.col.live .h span:first-child { color: #b6fff8; animation-name: crIncPulseC; }
  .cr-inc.col b { color: #e6fffd; }
  .cr-inc.col button { border-color: #4ff3e6; background: rgba(79,243,230,.18); color: #e6fffd; }
  @keyframes crIncPulseC { to { text-shadow: 0 0 10px rgba(79,243,230,.95); } }
  .cr-eng-card.cr-incc.col .k { color: #7ff8ee; }
  .cr-eng-card.cr-incc.col .big { filter: drop-shadow(0 0 14px rgba(79,243,230,.85)); }
  .cr-eng-card.cr-incc.col .rw { color: #e6fffd; }
  .cr-eng-card.cr-incc.col button.go { background: linear-gradient(180deg, #4ff3e6, #1d9c9a); color: #04201f; border-color: #b6fff8; }
  .cr-inc.ecl { background: rgba(255,179,71,.08); border-left-color: #ffb347; }
  .cr-inc.ecl .h { color: #ffc978; }
  .cr-inc.ecl.live .h span:first-child { color: #ffe2b0; animation-name: crIncPulseE; }
  .cr-inc.ecl b { color: #fff3d6; }
  .cr-inc.ecl button { border-color: #ffb347; background: rgba(255,179,71,.18); color: #fff3d6; }
  @keyframes crIncPulseE { to { text-shadow: 0 0 10px rgba(255,179,71,.95); } }
  .cr-eng-card.cr-incc.ecl .k { color: #ffc978; }
  .cr-eng-card.cr-incc.ecl .big { filter: drop-shadow(0 0 14px rgba(255,179,71,.9)); }
  .cr-eng-card.cr-incc.ecl .rw { color: #fff3d6; }
  .cr-eng-card.cr-incc.ecl button.go { background: linear-gradient(180deg, #ffc978, #c2701f); color: #2a1404; border-color: #ffe2b0; }
  .cr-inc.aby { background: rgba(65,240,176,.08); border-left-color: #41f0b0; }
  .cr-inc.aby .h { color: #6ff5c4; }
  .cr-inc.aby.live .h span:first-child { color: #c8ffe9; animation-name: crIncPulseA; }
  .cr-inc.aby b { color: #dcfff2; }
  .cr-inc.aby button { border-color: #41f0b0; background: rgba(65,240,176,.18); color: #dcfff2; }
  @keyframes crIncPulseA { to { text-shadow: 0 0 10px rgba(65,240,176,.95); } }
  .cr-eng-card.cr-incc.aby .k { color: #6ff5c4; }
  .cr-eng-card.cr-incc.aby .big { filter: drop-shadow(0 0 14px rgba(65,240,176,.9)); }
  .cr-eng-card.cr-incc.aby .rw { color: #dcfff2; }
  .cr-eng-card.cr-incc.aby button.go { background: linear-gradient(180deg, #6ff5c4, #1a8f6c); color: #03211a; border-color: #c8ffe9; }
  /* Total Eclipse: the world goes dark around a bright corona */
  #cr-eclipse { position: fixed; inset: 0; z-index: 9; pointer-events: none; opacity: 0; transition: opacity .6s ease;
    background: radial-gradient(ellipse at 50% 45%, rgba(4,2,10,.25) 0%, rgba(4,2,10,.62) 55%, rgba(2,1,6,.88) 100%); }
  #cr-eclipse.on { opacity: 1; transition-duration: 1.6s; }
  #cr-eclipse .sun { position: absolute; left: 50%; top: 9%; width: 74px; height: 74px; margin-left: -37px; border-radius: 50%; background: #05030a;
    box-shadow: 0 0 0 2px rgba(255,220,160,.9), 0 0 22px 6px rgba(255,179,71,.85), 0 0 70px 18px rgba(255,122,42,.45); }
  body.touch-ui #cr-eclipse .sun { width: 52px; height: 52px; margin-left: -26px; top: 13%; }`;
  function ensureCss() {
    if (document.getElementById('cr-inc-css')) return;
    const st = document.createElement('style'); st.id = 'cr-inc-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  const fmt = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
    return h ? `${h}h ${mi}m` : mi ? `${mi}m ${String(se).padStart(2, '0')}s` : `${se}s`;
  };

  // ---- void look: dark body, violet rim, drifting star specks (object space, so they ride the body) ----
  const U = { uVT: { value: 0 } };
  function voidify(m) {
    if (!m.glbNode || m._voidDone === m.glbNode) return;
    m._voidDone = m.glbNode;
    const body = new THREE.Color(0x3a3448), em = new THREE.Color(0x2a0c66);
    (m.materials || []).forEach((mt) => {
      if (!mt || mt.userData.crVoid) return;
      mt.userData.crVoid = true;
      if (mt.color) mt.color.copy(body);
      if (mt.emissive) {
        mt.emissive.copy(em); mt.emissiveIntensity = 0.3;
        mt.userData.origEmissive = mt.emissive.clone(); mt.userData.origEmissiveIntensity = 0.3;
      }
      if (mt.metalness !== undefined) { mt.metalness = Math.min(mt.metalness, 0.2); mt.roughness = Math.max(mt.roughness || 0, 0.55); }
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
      mt.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uVT = U.uVT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrVP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP; uniform float uVT;\nfloat crH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            #ifndef FLAT_SHADED
            float crRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.2);
            #else
            float crRim = 0.0;
            #endif
            vec3 crCell = floor(vCrVP * 60.0 + vec3(0.0, uVT * 0.35, 0.0));
            float crS = step(0.986, crH(crCell)) * (0.55 + 0.45 * sin(uVT * 3.0 + crH(crCell + 7.0) * 40.0));
            gl_FragColor.rgb = gl_FragColor.rgb * 0.8 + vec3(0.55, 0.22, 1.0) * crRim * 0.85 + vec3(0.85, 0.8, 1.0) * crS * 1.1;`);
      };
      mt.customProgramCacheKey = () => 'crvoid' + (prevKey ? prevKey() : '');
      mt.needsUpdate = true;
    });
  }

  // ---- crystal look: slate stone, glowing teal veins that pulse, a cold rim and glints (object space) ----
  function crystalify(m) {
    if (!m.glbNode || m._voidDone === m.glbNode) return;
    m._voidDone = m.glbNode;
    const body = new THREE.Color(0x8a96a6), em = new THREE.Color(0x0a3a40);
    (m.materials || []).forEach((mt) => {
      if (!mt || mt.userData.crVoid) return;
      mt.userData.crVoid = true;
      if (mt.color) mt.color.copy(body);
      if (mt.emissive) {
        mt.emissive.copy(em); mt.emissiveIntensity = 0.35;
        mt.userData.origEmissive = mt.emissive.clone(); mt.userData.origEmissiveIntensity = 0.35;
      }
      if (mt.metalness !== undefined) { mt.metalness = 0.25; mt.roughness = 0.5; }
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
      mt.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uVT = U.uVT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrVP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP; uniform float uVT;\nfloat crH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }')
          // the moss and bark texture becomes grey stone (keeps its light and dark, loses its green)
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.92, 0.98, 1.08) * 1.35;')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            #ifndef FLAT_SHADED
            float crRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.6);
            #else
            float crRim = 0.0;
            #endif
            vec3 crP = vCrVP * 26.0;
            float crW = sin(crP.x * 1.7 + sin(crP.y * 2.3 + crP.z * 0.9) * 2.2) * sin(crP.z * 1.3 + sin(crP.x * 1.9) * 1.8 + crP.y * 0.6);
            float crV = smoothstep(0.86, 0.99, abs(crW));
            float crPulse = 0.6 + 0.4 * sin(uVT * 2.2 - vCrVP.y * 18.0);
            vec3 crCell = floor(vCrVP * 70.0);
            float crS = step(0.988, crH(crCell)) * (0.5 + 0.5 * sin(uVT * 4.0 + crH(crCell + 3.0) * 50.0));
            gl_FragColor.rgb = gl_FragColor.rgb * 0.85 + vec3(0.25, 0.95, 0.9) * crV * crPulse * 0.9 + vec3(0.45, 0.9, 1.0) * crRim * 0.55 + vec3(0.9, 1.0, 1.0) * crS;`);
      };
      mt.customProgramCacheKey = () => 'crcrys' + (prevKey ? prevKey() : '');
      mt.needsUpdate = true;
    });
  }
  // ---- eclipse look: a black body with a burning gold corona at its silhouette and drifting embers ----
  function eclipsify(m) {
    if (!m.glbNode || m._voidDone === m.glbNode) return;
    m._voidDone = m.glbNode;
    const body = new THREE.Color(0x231d2a), em = new THREE.Color(0x1a0a02);
    (m.materials || []).forEach((mt) => {
      if (!mt || mt.userData.crVoid) return;
      mt.userData.crVoid = true;
      if (mt.color) mt.color.copy(body);
      if (mt.emissive) {
        mt.emissive.copy(em); mt.emissiveIntensity = 0.3;
        mt.userData.origEmissive = mt.emissive.clone(); mt.userData.origEmissiveIntensity = 0.3;
      }
      if (mt.metalness !== undefined) { mt.metalness = 0.2; mt.roughness = 0.6; }
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
      mt.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uVT = U.uVT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrVP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP; uniform float uVT;\nfloat crH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }')
          // the pale (and storm-tinted) skin becomes a near-black body; the corona does the rest
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.16, 0.13, 0.2);')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            #ifndef FLAT_SHADED
            float crRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.6);
            #else
            float crRim = 0.0;
            #endif
            float crFl = 0.8 + 0.2 * sin(uVT * 5.0 + vCrVP.y * 30.0 + vCrVP.x * 20.0);
            vec3 crCell = floor(vCrVP * 55.0 + vec3(0.0, uVT * 0.5, 0.0));
            float crS = step(0.985, crH(crCell)) * (0.5 + 0.5 * sin(uVT * 3.5 + crH(crCell + 5.0) * 40.0));
            gl_FragColor.rgb = gl_FragColor.rgb * 0.45 + mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.9, 0.65), crRim) * crRim * 2.2 * crFl + vec3(1.0, 0.7, 0.3) * crS * 0.9;`);
      };
      mt.customProgramCacheKey = () => 'crecl' + (prevKey ? prevKey() : '');
      mt.needsUpdate = true;
    });
  }
  // ---- abyss look: navy-black wet hide, pulsing sea-green lights along the body, a cold sea rim ----
  function abyssify(m) {
    if (!m.glbNode || m._voidDone === m.glbNode) return;
    m._voidDone = m.glbNode;
    const em = new THREE.Color(0x02140f);
    (m.materials || []).forEach((mt) => {
      if (!mt || mt.userData.crVoid) return;
      mt.userData.crVoid = true;
      if (mt.color) mt.color.setHex(0xffffff);
      if (mt.emissive) {
        mt.emissive.copy(em); mt.emissiveIntensity = 0.3;
        mt.userData.origEmissive = mt.emissive.clone(); mt.userData.origEmissiveIntensity = 0.3;
      }
      if (mt.metalness !== undefined) { mt.metalness = 0.3; mt.roughness = 0.32; }
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
      mt.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uVT = U.uVT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrVP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP; uniform float uVT;\nfloat crH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }')
          // the skin becomes deep-sea navy (keeps its light and dark)
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.14, 0.22, 0.3);')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            #ifndef FLAT_SHADED
            float crRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
            #else
            float crRim = 0.0;
            #endif
            vec3 crC = floor(vCrVP * 26.0);
            vec3 crF = fract(vCrVP * 26.0) - 0.5;
            float crOn = step(0.8, crH(crC));
            float crDot = crOn * smoothstep(0.4, 0.1, length(crF));
            float crPulse = 0.45 + 0.55 * sin(uVT * 2.4 + crH(crC + 9.0) * 30.0 + vCrVP.y * 12.0);
            gl_FragColor.rgb = gl_FragColor.rgb * 0.8 + vec3(0.25, 0.95, 0.7) * crDot * crPulse * 1.3 + vec3(0.2, 0.75, 0.85) * crRim * 0.7;`);
      };
      mt.customProgramCacheKey = () => 'craby' + (prevKey ? prevKey() : '');
      mt.needsUpdate = true;
    });
  }
  const incLook = (m) => (m.incVar === 'colossus' ? crystalify(m) : m.incVar === 'serpent' ? eclipsify(m) : m.incVar === 'abyss' ? abyssify(m) : voidify(m));

  // a crystal cluster: a few long faceted shards, glowing teal
  let crysMat = null;
  function crystalCluster(size) {
    if (!crysMat) crysMat = new THREE.MeshStandardMaterial({ color: 0x8ff7f0, emissive: 0x24c9c2, emissiveIntensity: 0.85, metalness: 0.1, roughness: 0.18, transparent: true, opacity: 0.93, flatShading: true });
    const g = new THREE.Group();
    const geo = new THREE.OctahedronGeometry(1, 0);
    const shards = [[0, 0, 0, 1.0], [0.45, -0.1, 0.2, 0.7], [-0.4, -0.15, -0.15, 0.65], [0.1, -0.2, -0.45, 0.55], [-0.15, -0.2, 0.45, 0.5]];
    shards.forEach(([x, y, z, k], i) => {
      const s = new THREE.Mesh(geo, crysMat);
      s.scale.set(0.22 * k, 0.75 * k, 0.22 * k);
      s.position.set(x * 0.5, y * 0.5 + 0.55 * k, z * 0.5);
      s.rotation.set(z * 0.9, i * 1.3, -x * 0.9);
      g.add(s);
    });
    g.scale.setScalar(size);
    return g;
  }

  const orig = {
    getMobById: GP.getMobById, upgradeEntityToGLB: GP.upgradeEntityToGLB, bossTheme: GP.bossTheme, onBossPhase: GP.onBossPhase,
    runBossAbility: GP.runBossAbility, applyDamageToMonster: GP.applyDamageToMonster, handleMonsterDeath: GP.handleMonsterDeath,
    updateMMOWorld: GP.updateMMOWorld, updateStoryTrackerUI: GP.updateStoryTrackerUI, getWorldMapQuestMarkers: GP.getWorldMapQuestMarkers,
    trackQuest: GP.trackQuest, breakPart: GP.breakPart, buildBossParams: GP.buildBossParams
  };
  if (off) return;

  Object.assign(GP, {
    incState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.incursion) S.incursion = { kills: 0, claimed: [] };
      if (!Array.isArray(S.incursion.claimed)) S.incursion.claimed = [];
      return S.incursion;
    },

    // an open spot for the arena, the same on every client. Only world-seed data counts (never what has been
    // built or streamed in so far): ridges, the zone's outpost/waypoint/boss lairs/sites, and its props. Of the ring
    // points that pass, the one with the least clutter around it wins.
    incSite(z, slot) {
      this._incSites = this._incSites || {};
      const key = z.id + ':' + (slot % 4);
      if (this._incSites[key]) return this._incSites[key];
      const wg = this.worldGen, S = (M.WORLD && M.WORLD.scale) || 1;
      const avoid = [z.outpost, z.worldBossPos, z.bossPos, z.waypoint].concat(z.sites || []).filter(Boolean);
      // strict = 2: dry ring and no camp near; 1: no camp check; 0: dry middle only
      const clutter = (x, zz, strict) => {
        if (wg.blockedAt && wg.blockedAt(x, zz)) return -1;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { if (wg.blockedAt && wg.blockedAt(x + a * 30, zz + b * 30)) return -1; }
        if (wg.zoneAt && wg.zones[wg.zoneAt(x, zz).i] !== z) return -1;
        for (const a of avoid) if (Math.hypot(a[0] - x, a[1] - zz) < 80) return -1;
        // dry ground under the arena (lakes are wadeable, but not a place for this fight)
        if (wg.terrainHeight) {
          const wl = ((M.WORLD && M.WORLD.waterLevel) || 0) + 0.6;
          if (wg.terrainHeight(x, zz) < wl) return -1;
          if (strict >= 1) for (let k = 0; k < 8; k++) for (const rr of [14, 28]) { const a = k * Math.PI / 4; if (wg.terrainHeight(x + Math.cos(a) * rr, zz + Math.sin(a) * rr) < wl) return -1; }
        }
        if (strict >= 2) for (const c of (wg.camps || [])) if (!c.kind && Math.abs(c.x - x) < 50 && Math.abs(c.z - zz) < 50 && Math.hypot(c.x - x, c.z - zz) < 50) return -1;   // monster camps (boss camps roam: their lairs are in avoid)
        let n = 0;
        for (let cx = Math.floor((x - 30) / 64); cx <= Math.floor((x + 30) / 64); cx++) {
          for (let cz = Math.floor((zz - 30) / 64); cz <= Math.floor((zz + 30) / 64); cz++) {
            const ch = wg.chunk(cx, cz); if (!ch || !ch.obstacles) continue;
            for (const o of ch.obstacles) {
              const d = Math.hypot(o.x - x, o.z - zz) - (o.r || 1);
              if (d < 10) n += 6; else if (d < 26) n += 1;            // the middle must be clear, the ring mostly
            }
          }
        }
        return n;
      };
      let best = null, bestN = 1e9;
      const a0 = (slot % 4) * 1.7;
      for (let strict = 2; strict >= 0 && !best; strict--) {
        for (let ring = 0; ring < 12; ring++) {
          const r = (50 + ring * 26) * S;
          for (let k = 0; k < 16; k++) {
            const a = a0 + k * (Math.PI * 2 / 16) + ring * 0.37;
            const x = Math.round(z.center[0] + Math.cos(a) * r), zz = Math.round(z.center[1] + Math.sin(a) * r);
            const n = clutter(x, zz, strict);
            if (n >= 0 && n < bestN) { bestN = n; best = { x, z: zz }; }
          }
        }
      }
      const site = best || { x: Math.round(z.center[0] + 60 * S), z: Math.round(z.center[1]) };
      this._incSites[key] = site;
      return site;
    },

    // the Incursion at a moment: { slot, zone, site, lv, grand, start, end, phase: 'warn' | 'open' | null }
    incAt(t) {
      if (!this.worldGen || !this.worldGen.zones) return null;
      const zs = this.worldGen.zones;
      const at = (slot) => {
        const forced = QP.get('inczone');
        let z = forced && zs.find((q) => q.id === forced);
        if (!z) { const pool = ZONES.map((id) => zs.find((q) => q.id === id)).filter(Boolean); if (!pool.length) return null; z = pool[((slot * 7) % pool.length + pool.length) % pool.length]; }
        const grand = isGrand(slot);
        const lv = Math.min(CAP + 3, ((z.lv && z.lv[1]) || 25) + 3 + (grand ? 3 : 0));
        const site = this.incSite(z, slot);
        const v = variantOf(slot);
        return { slot, zone: z, zi: zs.indexOf(z), site, lv, grand, v, B: BOSSES[v], start: slot * EVERY, end: slot * EVERY + OPEN };
      };
      const cur = slotOf(t);
      if (t - cur * EVERY < OPEN) { const e = at(cur); if (e) e.phase = 'open'; return e; }
      const e = at(cur + 1); if (!e) return null;
      e.phase = e.start - t <= WARN ? 'warn' : null;
      return e;
    },

    incId(e) { return `inc~${e.slot}~${e.zi}~${e.lv}~${e.site.x}~${e.site.z}` + (e.v === 'nihilwing' ? '' : `~${VARS.indexOf(e.v)}`); },

    // this Incursion's Nihilwing has fallen (seen here, or this hero already opened its chest before a reload)
    incCleared(slot) {
      if ((this._incDead || {})[slot]) return true;
      const S = this.incState();
      return !!(S && S.claimed.includes(slot));
    },

    // the boss is built from its id, so every client agrees
    getMobById(id) {
      const mm = /^inc~(\d+)~(\d+)~(\d+)~(-?\d+)~(-?\d+)(?:~(\d+))?$/.exec(id || '');
      if (!mm) return orig.getMobById.apply(this, arguments);
      const ex = this.monsters.find((m) => m.id === id);
      if (ex) return ex;
      const slot = +mm[1], lv = +mm[3], x = +mm[4], z = +mm[5];
      if (this.incCleared(slot)) return null;
      if (Math.hypot(this.player.pos.x - x, this.player.pos.z - z) > SPAWN_R + 60) return null;
      const grand = isGrand(slot);
      const v = (mm[6] != null && VARS[+mm[6]]) || 'nihilwing', B = BOSSES[v];
      const def = B.def(lv, grand);
      const m = this.createWorldMob(id, { type: B.type, name: def.name, level: lv, bossDef: def, worldBoss: true }, x, z, null);
      if (!m) return m;
      m.isIncursion = true; m.incSlot = slot; m.incGrand = grand; m.incVar = v;
      m.arenaR = 40;
      if (grand) { m.maxHp = Math.round(m.maxHp * 1.25); m.hp = m.maxHp; }
      // the Colossus: its own breakable parts, the four crystal clusters
      if (v === 'colossus') {
        m.giant = {
          G: CRYSTAL_G, parts: CRYSTAL_G.parts.map((p) => ({ id: p.id, name: p.name, icon: p.icon, side: p.side, effect: p.effect, max: Math.max(1, Math.round(m.maxHp * p.hp)), hp: Math.max(1, Math.round(m.maxHp * p.hp)), broken: false })),
          topple: 0, toppled: 0, grounded: false, weakened: false, scaled: false
        };
        m._prismT = 6;
      }
      if (m.nameplateSprite && this.drawMobNameplate) this.drawMobNameplate(m);
      if (this.vfxPillar) this.vfxPillar(new THREE.Vector3(x, 0, z), 14, 2.2, B.theme.main, B.theme.core, 0);
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', v === 'colossus'
        ? `💎 The Crystal Colossus breaks out of the rift${grand ? ' — a GRAND Incursion!' : '!'} Shatter its crystals to hit harder.`
        : v === 'abyss' ? `🔱 The Drowned Abyss rises out of the rift${grand ? ' — a GRAND Incursion!' : '!'} If a tentacle grabs you, DODGE to break free.`
        : v === 'serpent' ? `🌑 The Eclipse Serpent coils out of the rift${grand ? ' — a GRAND Incursion!' : '!'} When the sun goes dark, find a ring of stopped time.`
        : `🌌 Nihilwing, the Void Wyrm, tears out of the rift${grand ? ' — a GRAND Incursion!' : '!'}`, 'sys-boss');
      return m;
    },

    upgradeEntityToGLB(entity, modelKey, scale) {
      const r = orig.upgradeEntityToGLB.apply(this, arguments);
      if (entity && entity.isIncursion) { try { incLook(entity); } catch (e) { console.warn('[incursion] look', e); } }
      return r;
    },

    bossTheme(m) {
      if (m && m.isIncursion) { const B = BOSSES[m.incVar] || BOSSES.nihilwing; return m.enraged ? B.rage : B.theme; }
      return orig.bossTheme.apply(this, arguments);
    },

    onBossPhase(m, phaseIdx) {
      const r = orig.onBossPhase.apply(this, arguments);
      if (m && m.isIncursion && m.enraged && m.materials) m.materials.forEach((mt) => { if (mt.emissive) { mt.emissive.setHex(m.incVar === 'colossus' ? 0x2a3cc0 : m.incVar === 'serpent' ? 0x6a1004 : m.incVar === 'abyss' ? 0x5a0a2a : 0xa0106a); mt.emissiveIntensity = m.incVar === 'colossus' ? 0.6 : 0.75; } });
      return r;
    },

    // VOID DIVE: the dive itself is the plain charge; where it passes it leaves three pools that pull
    runBossAbility(m, key, params) {
      const r = orig.runBossAbility.apply(this, arguments);
      if (m && m.isIncursion && key === 'eclipse') { try { this.incEclipse(m, params || {}); } catch (e) { console.warn('[incursion] eclipse', e); } return r; }
      if (m && m.isIncursion && key === 'grasp') { try { this.incGrasp(m, params || {}); } catch (e) { console.warn('[incursion] grasp', e); } return r; }
      if (!m || !m.isIncursion || m.incVar !== 'nihilwing' || key !== 'charge' || !params || params.tx == null) return r;
      const ab = M.ABILITIES.charge; if (!ab) return r;
      const ox = m.pos.x, oz = m.pos.z, dir = Math.atan2(params.tx - ox, params.tz - oz);
      const wind = (ab.windup || 1) * (m.enraged ? 0.82 : 1), L = ab.length || 20;
      setTimeout(() => {
        [0.35, 0.65, 0.95].forEach((u, i) => setTimeout(() => this.incPool(m, ox + Math.sin(dir) * L * u, oz + Math.cos(dir) * L * u), i * 120));
      }, wind * 1000 + 250);
      return r;
    },

    // the host picks where the rings of stopped time open (one near each hero in the arena, the rest scattered)
    buildBossParams(m, key, target, alive) {
      const p = orig.buildBossParams.apply(this, arguments);
      // ABYSSAL GRASP: a mark under each hero in reach (and one more while it rages)
      if (m && m.isIncursion && key === 'grasp') {
        const pts = [];
        (alive || []).forEach((pl) => { if (pl && pl.pos && pts.length < 4 && Math.hypot(pl.pos.x - m.pos.x, pl.pos.z - m.pos.z) < 45) pts.push([+pl.pos.x.toFixed(1), +pl.pos.z.toFixed(1)]); });
        if (m.enraged) { const a = Math.random() * 6.28, rr = 8 + Math.random() * 10; pts.push([+(m.pos.x + Math.cos(a) * rr).toFixed(1), +(m.pos.z + Math.sin(a) * rr).toFixed(1)]); }
        p.pts = pts;
        return p;
      }
      if (!m || !m.isIncursion || key !== 'eclipse') return p;
      const n = m.enraged ? 2 : 3, rings = [];
      (alive || []).slice(0, n).forEach((pl) => {
        const a = Math.random() * 6.28, rr = 7 + Math.random() * 5;              // close enough to reach, never under your feet
        rings.push([+(pl.pos.x + Math.cos(a) * rr).toFixed(1), +(pl.pos.z + Math.sin(a) * rr).toFixed(1)]);
      });
      while (rings.length < n) {
        const a = Math.random() * 6.28, rr = 9 + Math.random() * 14;
        rings.push([+(m.pos.x + Math.cos(a) * rr).toFixed(1), +(m.pos.z + Math.sin(a) * rr).toFixed(1)]);
      }
      p.rings = rings;
      return p;
    },

    // TOTAL ECLIPSE: darkness falls, rings of stopped time open; when it ends, only those inside a ring are spared
    incEclipse(m, params) {
      const ab = M.ABILITIES.eclipse, wind = ab.windup * (m.enraged ? 0.82 : 1);
      const rings = Array.isArray(params.rings) && params.rings.length ? params.rings : [[m.pos.x + 12, m.pos.z]];
      ensureCss();
      let ov = document.getElementById('cr-eclipse');
      if (!ov) { ov = document.createElement('div'); ov.id = 'cr-eclipse'; ov.innerHTML = '<div class="sun"></div>'; document.body.appendChild(ov); }
      const p = this.player, near = p && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < (m.arenaR || 40) + 25;
      if (near) setTimeout(() => ov.classList.add('on'), 30);
      const made = rings.map(([x, z]) => this.incTimeRing(x, z, wind));
      if (near && this.showLootToast) this.showLootToast('🌑 Total Eclipse! Get inside a ring of stopped time!');
      setTimeout(() => {
        ov.classList.remove('on');
        if (m.dead) return;
        const at = new THREE.Vector3(m.pos.x, 0, m.pos.z);
        if (this.vfxShock) this.vfxShock(at, 40, 5, ECL.main, ECL.core, { r0: 2, dur: 0.8 });
        if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(at.x, 6, at.z), 16, ECL.main, ECL.core, 0.45);
        if (this.vfxLight) this.vfxLight(at, 40, ECL.main, 2.6, 0.7);
        made.forEach((o) => { o.end = true; });
        if (!p || p.dead || !near) return;
        const safe = rings.some(([x, z]) => Math.hypot(p.pos.x - x, p.pos.z - z) <= ECL_RING + 0.4);
        this.screenShake = Math.max(this.screenShake || 0, safe ? 0.3 : 0.8);
        if (safe) {
          if (this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().setY(3), 'TIME STOOD STILL', '#ffe2b0', 22);
        } else if (this.bossHit) this.bossHit(m, ab.mult, 'Total Eclipse');
      }, wind * 1000);
    },

    // ABYSSAL GRASP: marks open; a tentacle bursts up at each; a hero caught is dragged toward the maw
    incGrasp(m, params) {
      const ab = M.ABILITIES.grasp, wind = ab.windup * (m.enraged ? 0.82 : 1);
      const pts = Array.isArray(params.pts) && params.pts.length ? params.pts : [[this.player.pos.x, this.player.pos.z]];
      this._incGrasps = this._incGrasps || [];
      pts.forEach(([x, z]) => {
        const g = new THREE.Group(); g.position.set(x, 0.09, z);
        const mt = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const flat = (geo, m2) => { const me = new THREE.Mesh(geo, m2); me.rotation.x = -Math.PI / 2; g.add(me); return me; };
        const rim = flat(new THREE.RingGeometry(GRASP_R - 0.3, GRASP_R, 48), mt(ABY.main, 0.9));
        const fill = flat(new THREE.CircleGeometry(GRASP_R, 40), mt(ABY.main, 0.15)); fill.scale.setScalar(0.05);
        const swirl = flat(new THREE.RingGeometry(GRASP_R * 0.35, GRASP_R * 0.5, 24, 1, 0, Math.PI * 1.2), mt(ABY.accent, 0.7));
        g.traverse((c) => { c.renderOrder = 3; c.frustumCulled = false; });
        this.scene.add(g);
        this._incGrasps.push({ g, rim, fill, swirl, m, x, z, t: 0, wind, done: false, tent: null });
      });
    },

    // a tentacle: a chain of tapered segments (geometry and material made once, shared) that bends and sways
    incTentacle() {
      if (!this._tentGeo) {
        this._tentGeo = new THREE.CylinderGeometry(0.8, 1, 1, 9, 1);
        this._tentGeo.translate(0, 0.5, 0);
        this._tentMat = new THREE.MeshStandardMaterial({ color: 0x0c1824, emissive: 0x07463a, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.3 });
        this._tentKnob = new THREE.SphereGeometry(1, 8, 6);
        this._tentGlow = new THREE.MeshBasicMaterial({ color: ABY.main });
      }
      const g = new THREE.Group(); g.userData.seg = [];
      for (let i = 0; i < TENT_N; i++) {
        const r = 1.3 - 1.05 * (i / (TENT_N - 1));
        const me = new THREE.Mesh(this._tentGeo, this._tentMat); me.frustumCulled = false; me.userData.r = r;
        const k = new THREE.Mesh(this._tentKnob, this._tentGlow); k.scale.setScalar(r * 0.3); k.position.set(r * 0.85, 0.5, 0); me.add(k);
        g.add(me); g.userData.seg.push(me);
      }
      this.scene.add(g);
      return g;
    },

    // lay the chain from a to b along a curve: lift bows it, the wave sways it side to side
    poseTentacle(tent, a, b, lift, t) {
      const seg = tent.userData.seg, n = seg.length;
      const dir = TV1.copy(b).sub(a), len = dir.length() || 1;
      const side = TV2.set(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
      const pt = (u, out) => {
        const bow = Math.sin(u * Math.PI);
        return out.copy(a).addScaledVector(dir, u).addScaledVector(side, Math.sin(u * 7 - t * 9) * 0.6 * bow * Math.min(1, len / 6)).setY(a.y + (b.y - a.y) * u + lift * bow);
      };
      for (let i = 0; i < n; i++) {
        const p0 = pt(i / n, TV3), p1 = pt((i + 1) / n, TV4), d = TV5.copy(p1).sub(p0), l = d.length() || 0.01;
        const me = seg[i], r = me.userData.r;
        me.position.copy(p0);
        me.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
        me.scale.set(r, l * 1.08, r);
      }
    },

    updateIncGrasps(dt) {
      const P = this._incGrasps, p = this.player;
      if (P && P.length) {
        for (let i = P.length - 1; i >= 0; i--) {
          const o = P[i];
          o.t += dt;
          if (!o.done) {
            const u = Math.min(1, o.t / o.wind);
            o.fill.scale.setScalar(0.05 + 0.95 * u); o.fill.material.opacity = 0.15 + 0.2 * u;
            o.swirl.rotation.z += dt * (3 + 6 * u);
            if (o.t >= o.wind) {
              o.done = true;
              o.tent = this.incTentacle();
              const at = new THREE.Vector3(o.x, 0.5, o.z);
              if (this.vfxSparks) this.vfxSparks(at, 26, { cols: [ABY.main, ABY.core, ABY.accent], speed: [4, 11], life: [0.4, 0.9], grav: 12, width: 0.09, jitter: 1.4 });
              if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, GRASP_R + 1.5, ABY.main, 0.4);
              // caught: only the hero this client plays (each client handles its own hero)
              if (p && !p.dead && !(p.dodgeTimer > 0) && !this._grab && o.m && !o.m.dead && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) <= GRASP_R + 0.3) {
                this._grab = { m: o.m, t: 0, tent: o.tent, dodge0: p.dodgeTimer || 0 };
                o.tent = null;                                                     // the grab owns this tentacle now
                if (this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().setY(3), 'GRABBED! DODGE!', '#6ff5c4', 24);
                if (this.showLootToast) this.showLootToast('🔱 Abyssal Grasp! DODGE to break free!');
                this.screenShake = Math.max(this.screenShake || 0, 0.45);
                if (this.haptic) this.haptic([40, 30, 40]);
              }
            }
          } else {
            const k = o.t - o.wind, f = Math.max(0, 1 - k / 0.9);
            o.g.traverse((c) => { if (c.material) c.material.opacity = Math.min(c.material.opacity, f); });
            if (o.tent) {                                                         // bursts up, writhes, sinks back
              const h = 8 * Math.min(1, k / 0.18) * (k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.3) : 1);
              this.poseTentacle(o.tent, TA.set(o.x, -0.3, o.z), TB.set(o.x + Math.sin(o.t * 5) * 1.2, Math.max(0.05, h), o.z + Math.cos(o.t * 4) * 1.2), 0, o.t);
            }
            if (k >= 0.9) {
              this.scene.remove(o.g);
              o.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
              if (o.tent) this.scene.remove(o.tent);
              P.splice(i, 1);
            }
          }
        }
      }
      this.updateIncGrab(dt);
    },

    // dragged toward the maw: a dodge breaks free; if the drag runs its course, it crushes
    updateIncGrab(dt) {
      const G = this._grab; if (!G) return;
      const p = this.player, m = G.m;
      const end = (crush, text, col) => {
        if (G.tent) this.scene.remove(G.tent);
        this._grab = null;
        if (p && text && this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().setY(3), text, col, 24);
        if (crush && m && !m.dead && this.bossHit) { this.bossHit(m, M.ABILITIES.grasp.mult, 'Abyssal Grasp'); this.screenShake = Math.max(this.screenShake || 0, 0.8); }
      };
      if (!p || p.dead || !m || m.dead) { end(false); return; }
      G.t += dt;
      // a fresh dodge (the roll's timer went up) breaks the hold
      if ((p.dodgeTimer || 0) > G.dodge0 + 0.01) {
        if (this.vfxSparks) this.vfxSparks(p.pos.clone().setY(1.5), 22, { cols: [ABY.main, ABY.core], speed: [5, 12], life: [0.3, 0.7], grav: 8, width: 0.08, jitter: 1 });
        end(false, 'BROKE FREE!', '#c8ffe9'); return;
      }
      G.dodge0 = Math.min(G.dodge0, p.dodgeTimer || 0);
      const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      const stop = 3 + (m.desiredHeight || 10) * 0.3;
      if (d > stop) {
        const step = Math.min(d - stop, (6 + d * 0.9) * dt);
        p.pos.x += dx / d * step; p.pos.z += dz / d * step;
      }
      // the limb runs from the boss to the hero
      if (G.tent) {
        const nd = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) || 1;
        TA.set(m.pos.x - (m.pos.x - p.pos.x) / nd * stop * 0.4, 1.0, m.pos.z - (m.pos.z - p.pos.z) / nd * stop * 0.4);
        this.poseTentacle(G.tent, TA, TB.set(p.pos.x, 1.1, p.pos.z), Math.min(4, nd * 0.25), G.t);
      }
      if (G.t >= GRASP_DRAG) end(true, 'CRUSHED!', '#ff8aa8');
    },

    incTimeRing(x, z, wind) {
      const g = new THREE.Group(); g.position.set(x, 0.09, z);
      const mt = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const flat = (geo, m2) => { const me = new THREE.Mesh(geo, m2); me.rotation.x = -Math.PI / 2; g.add(me); return me; };
      const R = ECL_RING;
      const disc = flat(new THREE.CircleGeometry(R, 48), mt(ECL.main, 0.16));
      const rim = flat(new THREE.RingGeometry(R - 0.5, R, 64), mt(ECL.accent, 0.95));
      flat(new THREE.RingGeometry(R, R + 0.25, 64), mt(ECL.main, 0.6));
      const dial = new THREE.Group(); dial.rotation.x = -Math.PI / 2; g.add(dial);       // a clock face: 12 ticks and a hand
      for (let i = 0; i < 12; i++) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.16, i % 3 ? 0.45 : 0.8), mt(ECL.core, 0.9));
        const a = i / 12 * Math.PI * 2; t.position.set(Math.sin(a) * (R - 0.75), Math.cos(a) * (R - 0.75), 0); t.rotation.z = -a; dial.add(t);
      }
      const hand = new THREE.Mesh(new THREE.PlaneGeometry(0.2, R - 0.9), mt(ECL.main, 0.95)); hand.geometry.translate(0, (R - 0.9) / 2, 0); dial.add(hand);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, R, 14, 32, 1, true), mt(ECL.main, 0.14)); beam.position.y = 7; g.add(beam);
      g.traverse((c) => { c.renderOrder = 3; c.frustumCulled = false; });
      this.scene.add(g);
      const o = { g, disc, rim, dial, hand, beam, t: 0, wind, end: false, fade: 0 };
      this._incRings = this._incRings || [];
      this._incRings.push(o);
      return o;
    },

    updateIncRings(dt) {
      const P = this._incRings; if (!P || !P.length) return;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i];
        o.t += dt;
        const u = Math.min(1, o.t / Math.max(0.1, o.wind));
        o.hand.rotation.z = -u * Math.PI * 2;                                   // the hand sweeps once: when it's round, the eclipse breaks
        o.rim.material.opacity = 0.75 + 0.25 * Math.sin(o.t * 8);
        o.beam.material.opacity = 0.1 + 0.08 * u;
        if (o.end || o.t > o.wind + 1.5) {
          o.fade += dt;
          const f = Math.max(0, 1 - o.fade / 0.6);
          o.g.traverse((c) => { if (c.material) c.material.opacity = Math.min(c.material.opacity, f); });
          if (f <= 0) {
            this.scene.remove(o.g);
            o.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
            P.splice(i, 1);
          }
        }
      }
    },

    incPool(m, x, z) {
      if (!this.scene) return;
      const g = new THREE.Group(); g.position.set(x, 0.07, z);
      const mk = (geo, col, op, add) => {
        const mt = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
        const me = new THREE.Mesh(geo, mt); me.rotation.x = -Math.PI / 2; me.renderOrder = 3; g.add(me); return me;
      };
      const core = mk(new THREE.CircleGeometry(3.2, 40), 0x07030f, 0.88, false);
      const rim = mk(new THREE.RingGeometry(2.9, 3.5, 48), VOID.main, 0.9, true);
      const pull = mk(new THREE.RingGeometry(8.5, 9.0, 64), VOID.main, 0.3, true);
      const pull2 = mk(new THREE.RingGeometry(8.5, 9.0, 64), VOID.accent, 0.22, true);
      this.scene.add(g);
      this._incPools = this._incPools || [];
      this._incPools.push({ g, core, rim, pull, pull2, m, x, z, t: 0, life: 9, tick: 0.3 });
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(x, 1, z), 4, VOID.main, VOID.core, 0.25);
    },

    updateIncPools(dt) {
      const P = this._incPools; if (!P || !P.length) return;
      const p = this.player;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i];
        o.t += dt;
        const fadeIn = Math.min(1, o.t / 0.4), fadeOut = Math.min(1, (o.life - o.t) / 0.8), f = Math.max(0, Math.min(fadeIn, fadeOut));
        o.core.material.opacity = 0.88 * f; o.rim.material.opacity = 0.9 * f;
        const k = 1 - ((o.t * 0.55) % 1), k2 = 1 - ((o.t * 0.55 + 0.5) % 1);
        o.pull.scale.setScalar(0.35 + 0.65 * k); o.pull.material.opacity = 0.32 * f * k;
        o.pull2.scale.setScalar(0.35 + 0.65 * k2); o.pull2.material.opacity = 0.24 * f * k2;
        o.rim.rotation.z += dt * 1.4;
        if (o.t >= o.life) {
          this.scene.remove(o.g);
          o.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
          P.splice(i, 1); continue;
        }
        if (!p || p.dead || !o.m || o.m.dead || o.t < 0.4) continue;
        const dx = o.x - p.pos.x, dz = o.z - p.pos.z, d = Math.hypot(dx, dz);
        // the pull: strongest near the centre, never stronger than a hero can walk out of
        if (d < 9 && d > 0.3 && !(p.dodgeTimer > 0)) {
          const s = (1.4 + 2.2 * (1 - d / 9)) * dt;
          p.pos.x += dx / d * Math.min(s, d); p.pos.z += dz / d * Math.min(s, d);
          if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
        }
        if (d < 3.2) {
          o.tick -= dt;
          if (o.tick <= 0) { o.tick = 0.6; if (this.bossHit) this.bossHit(o.m, 0.16, 'Void Pool'); }
        } else o.tick = Math.min(o.tick, 0.15);
      }
    },

    // who fought it: anyone who hit it (or whose companions did)
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker) {
      if (mob && mob.isIncursion && !mob.dead && (!attacker || attacker === this.player || attacker === this.playerToken || (attacker.isAlly && attacker.isAI))) {
        mob._incMine = true;
        // Resonance: every shattered crystal makes this hero's (and their companions') hits on the Colossus stronger
        const n = mob.incVar === 'colossus' && mob.giant ? mob.giant.parts.filter((p) => p.broken).length : 0;
        if (n > 0 && typeof baseDmg === 'number') {
          const args = Array.prototype.slice.call(arguments);
          args[1] = baseDmg * (1 + RES_STEP * n);
          return orig.applyDamageToMonster.apply(this, args);
        }
      }
      return orig.applyDamageToMonster.apply(this, arguments);
    },

    // a crystal cluster breaks (host decides, everyone sees it): it shatters off the body and Resonance grows
    breakPart(m, id, fromNet) {
      const S = m && m.giant, part = S && S.parts.find((p) => p.id === id);
      const fresh = !!(part && !part.broken);
      const r = orig.breakPart.apply(this, arguments);
      if (!fresh || !m.isIncursion || m.incVar !== 'colossus' || !part.broken) return r;
      const n = S.parts.filter((p) => p.broken).length;
      const cl = m._crys && m._crys[id];
      const at = new THREE.Vector3();
      if (cl) { cl.getWorldPosition(at); cl.visible = false; } else at.set(m.pos.x, 6, m.pos.z);
      if (this.vfxSparks) this.vfxSparks(at, 70, { cols: [CRYS.main, CRYS.core, CRYS.accent], speed: [6, 16], life: [0.5, 1.2], grav: 14, width: 0.12, jitter: 1.4 });
      if (this.vfxFlash) this.vfxFlash(at, 7, CRYS.main, CRYS.core, 0.32);
      if (this.vfxLight) this.vfxLight(at, 18, CRYS.main, 2.2, 0.6);
      if (this.spawnFloatingText) this.spawnFloatingText(at.clone().setY(at.y + 2), `RESONANCE +${Math.round(RES_STEP * n * 100)}%`, '#7ff8ee', 26);
      if (this.epicCallout) this.epicCallout('CRYSTAL SHATTERED!', '#7ff8ee');
      if (this.showLootToast) this.showLootToast(n >= S.parts.length
        ? `💎 Every crystal shattered: +${Math.round(RES_STEP * n * 100)}% damage, and no more Prism Bolts!`
        : `💎 Resonance: +${Math.round(RES_STEP * n * 100)}% damage to the Colossus · ${S.parts.length - n} crystal${S.parts.length - n === 1 ? '' : 's'} left`);
      return r;
    },

    // the four clusters ride the Colossus's bones; they point up and out from its body whatever the bone's own frame
    incCrystals(m) {
      if (!m.glbNode || m._crysOn === m.glbNode) return;
      m._crysOn = m.glbNode;
      const root = m.glbNode, frame = m.meshRoot || root, bones = [];
      root.traverse((o) => { if (o.isBone) bones.push(o); });
      if (!bones.length) return;
      frame.updateMatrixWorld(true);
      m._crys = {};
      const rq = new THREE.Quaternion(); frame.getWorldQuaternion(rq);
      const k = m.desiredHeight ? m.desiredHeight / CRYSTAL_G.height : 1;
      const bp = new THREE.Vector3();
      CRYSTAL_G.parts.forEach((def) => {
        const st = m.giant && m.giant.parts.find((p) => p.id === def.id);
        const wp = frame.localToWorld(new THREE.Vector3(def.at[0] * k, def.at[1] * k, def.at[2] * k));
        let b = null, bd = 1e9;
        bones.forEach((o) => { o.getWorldPosition(bp); const d = bp.distanceToSquared(wp); if (d < bd) { bd = d; b = o; } });
        const cl = crystalCluster(def.size * k);
        // aim: up, leaning out to its side (in the boss's own frame), then into the bone's frame
        const want = rq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(def.tilt[0], 0, def.tilt[1])));
        const bq = new THREE.Quaternion(); b.getWorldQuaternion(bq);
        const bs = new THREE.Vector3(); b.getWorldScale(bs);
        b.add(cl);
        cl.position.copy(b.worldToLocal(wp.clone()));
        cl.quaternion.copy(bq.invert().multiply(want));
        cl.scale.divide(bs);
        cl.traverse((c) => { c.frustumCulled = false; });
        cl.visible = !(st && st.broken);
        m._crys[def.id] = cl;
      });
    },

    // PRISM BOLTS: every few seconds each standing crystal marks a spot at this hero's feet; a shard erupts there
    updateColossus(m, dt) {
      const p = this.player;
      if (!p || p.dead || !m.giant || m.giant.toppled > 0) return;
      if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) > (m.arenaR || 40) + 12) return;
      m._prismT = (m._prismT == null ? 6 : m._prismT) - dt;
      if (m._prismT > 0) return;
      m._prismT = m.enraged ? 6.5 : 8.5;
      const live = m.giant.parts.filter((q) => !q.broken);
      live.forEach((q, i) => setTimeout(() => {
        if (m.dead || q.broken || !this.scene || !p || p.dead) return;
        const a = Math.random() * Math.PI * 2, rr = i === 0 ? 0 : 1.5 + Math.random() * 2.5;
        const x = p.pos.x + Math.cos(a) * rr, z = p.pos.z + Math.sin(a) * rr;
        const cl = m._crys && m._crys[q.id];
        if (cl && this.vfxFlash) { const w = new THREE.Vector3(); cl.getWorldPosition(w); this.vfxFlash(w, 3.5, CRYS.main, CRYS.core, 0.2); }
        this.incPrism(m, x, z);
      }, i * 260));
    },

    incPrism(m, x, z) {
      const g = new THREE.Group(); g.position.set(x, 0.08, z);
      const mt = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.2, 40), mt(CRYS.main, 0.85)); ring.rotation.x = -Math.PI / 2; g.add(ring);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40), mt(CRYS.main, 0.12)); fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.05); g.add(fill);
      g.traverse((c) => { c.renderOrder = 3; });
      this.scene.add(g);
      this._incPrisms = this._incPrisms || [];
      this._incPrisms.push({ g, ring, fill, m, x, z, t: 0, warn: m.enraged ? 0.95 : 1.15, done: false });
    },

    updateIncPrisms(dt) {
      const P = this._incPrisms; if (!P || !P.length) return;
      const p = this.player;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i];
        o.t += dt;
        if (!o.done) {
          const u = Math.min(1, o.t / o.warn);
          o.fill.scale.setScalar(0.05 + 0.95 * u); o.fill.material.opacity = 0.12 + 0.25 * u;
          if (o.t >= o.warn) {
            o.done = true;
            const at = new THREE.Vector3(o.x, 0, o.z);
            if (this.vfxPillar) this.vfxPillar(at, 3, 0.7, CRYS.main, CRYS.core, 0);
            if (this.vfxSparks) this.vfxSparks(at.clone().setY(1), 18, { cols: [CRYS.main, CRYS.core], speed: [4, 10], life: [0.35, 0.8], grav: 10, width: 0.08, jitter: 1.2 });
            if (p && !p.dead && !(p.dodgeTimer > 0) && o.m && !o.m.dead && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < 3.2 && this.bossHit) this.bossHit(o.m, 0.12, 'Prism Bolt');
          }
        } else {
          const f = Math.max(0, 1 - (o.t - o.warn) / 0.35);
          o.ring.material.opacity = 0.85 * f; o.fill.material.opacity = 0.37 * f;
        }
        if (o.t >= o.warn + 0.4) {
          this.scene.remove(o.g);
          o.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
          P.splice(i, 1);
        }
      }
    },

    handleMonsterDeath(mob, fromNetwork) {
      const was = mob && mob.isIncursion && !mob._incDone;
      const r = orig.handleMonsterDeath.apply(this, arguments);
      if (was) {
        mob._incDone = true;
        this._incDead = this._incDead || {}; this._incDead[mob.incSlot] = true;
        const p = this.player;
        const near = p && !p.dead && Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) < CHEST_R;
        if (mob._incMine || near) setTimeout(() => { try { this.incChest(mob); } catch (e) { console.warn('[incursion] chest', e); } }, 2600);
      }
      return r;
    },

    // the Incursion Chest: once per Incursion per hero
    incChest(mob) {
      const S = this.incState(); if (!S || S.claimed.includes(mob.incSlot)) return;
      S.claimed.push(mob.incSlot); if (S.claimed.length > 40) S.claimed.splice(0, S.claimed.length - 40);
      S.kills = (S.kills || 0) + 1; info.kills = S.kills;
      const p = this.player, L = mob.level || 30, grand = !!mob.incGrand;
      const lines = [];
      const n = grand ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const rar = Math.random() < (grand ? 0.5 : 0.25) ? 'mythic' : 'legendary';
        const it = this.generateItem ? this.generateItem({ ilvl: L + 3, minRarity: 'legendary', rarity: rar, cls: p.classId }) : null;
        if (it) { this.spawnItemDrop(p.pos, it, 0, null); lines.push(`${rar === 'mythic' ? '🔶' : '🟧'} ${esc(it.name || (rar + ' gear'))}`); }
      }
      const gold = Math.round(L * 60 * (grand ? 2 : 1));
      if (this.spawnItemDrop) this.spawnItemDrop(p.pos, null, gold, null);
      lines.push(`🪙 ${gold.toLocaleString()} gold`);
      const sig = grand ? 4 : 2;
      if (this.sigilAdd) { this.sigilAdd(sig, 'Rift Incursion'); lines.push(`🌀 ${sig} Rift Sigils`); }
      // first kill of this boss ever: a title kept for good
      const B = BOSSES[mob.incVar] || BOSSES.nihilwing;
      const G = this.gc ? this.gc() : null;
      if (COS && G && G.own && !G.own.includes(B.title)) {
        G.own.push(B.title);
        if (!G.title || /^(pt_|tt_)/.test(G.title)) G.title = B.title;
        lines.push(`${B.icon} Title: <b>${B.titleName}</b>`);
        if (this.broadcastPlayerState) this.broadcastPlayerState(false);
      }
      if (this.saveMMOState) this.saveMMOState();
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', `🎁 Incursion Chest: ${lines.map((l) => l.replace(/<[^>]+>/g, '')).join(', ')}.`, 'sys-loot');
      ensureCss();
      document.querySelectorAll('.cr-eng-card.cr-incc').forEach((c) => c.remove());
      const c = document.createElement('div'); c.className = 'cr-eng-card cr-incc' + B.cls;
      c.innerHTML = `<div class="k">${grand ? 'GRAND INCURSION' : 'RIFT INCURSION'} · CLEARED</div><div class="big">🎁</div><div class="h">Incursion Chest</div>
        <div class="rw">${lines.join('<br>')}</div><div class="nx">${B.name} slain · ${S.kills} Incursion${S.kills === 1 ? '' : 's'} cleared · next in ${fmt((slotOf(clock()) + 1) * EVERY - clock())}</div><div class="bt"><button type="button">CONTINUE</button></div>`;
      this.incCard(c, 12000);
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio not ready */ } }
    },

    incCard(c, ms) {
      ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.classList.contains('go')) this.incTravel();
        c.remove();
      });
      const show = () => { document.body.appendChild(c); setTimeout(() => { if (c.isConnected) c.remove(); }, ms); };
      if (window.crCardQ) window.crCardQ(show, { prio: 3 }); else show();   // one card at a time (mmo_quiet.js)
    },

    // one tap: land at the edge of the arena
    // the lowest hero level invited to this Incursion (10 below the boss, never under 15)
    incMinLv(e) { return Math.min(CAP, Math.max(15, ((e && e.lv) || 30) - 10)); },
    incReady(e) { return ((this.player && this.player.level) || 1) >= this.incMinLv(e); },

    incTravel() {
      const e = this.incAt(clock()), p = this.player;
      if (!e || !e.phase || !p || p.dead || this.cutsceneActive || this._op) return;
      if (!this.incReady(e)) { if (this.showLootToast) this.showLootToast(`${e.B.icon} Reach Level ${this.incMinLv(e)} to join this Incursion`); return; }
      if (this.closeModals) this.closeModals(true);
      const a = Math.atan2(e.zone.center[0] - e.site.x, e.zone.center[1] - e.site.z);   // come in from the zone's side
      const x = e.site.x + Math.sin(a) * 38, z = e.site.z + Math.cos(a) * 38;
      p.pos.set(x, 0, z);
      p.vy = 0; p.grounded = true; p.jumpTimer = 0; p.isJumping = false;
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
      (this.aiAllies || []).forEach((al) => al.pos.copy(p.pos).add(al.offset));
      if (this.audio) this.audio.playSpell('warp');
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', p.pos, 4.0, 0.5, (e.B || BOSSES.nihilwing).theme.main);
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);
      if (this.showLootToast) this.showLootToast(`${e.B.icon} ` + (e.phase === 'open' ? 'The Incursion rift is just ahead!' : 'The rift opens here soon…'));
    },

    // the rift itself: a violet portal and a beam you can see from far away
    incRift(e, show) {
      let R = this._incRift;
      if (!show) { if (R) { this.scene.remove(R.g); R.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); this._incRift = null; } return; }
      if (R && R.slot === e.slot) return R;
      if (R) this.incRift(null, false);
      const g = new THREE.Group(); g.position.set(e.site.x, 0, e.site.z);
      const add = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.45, 8, 48), add(VOID.main, 0.85)); ring.position.y = 9; g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 40), new THREE.MeshBasicMaterial({ color: 0x0a0418, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      disc.position.y = 9; g.add(disc);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 140, 16, 1, true), add(VOID.main, 0.18)); beam.position.y = 70; g.add(beam);
      const rune = new THREE.Mesh(new THREE.RingGeometry(26, 27.5, 72), add(VOID.main, 0.45)); rune.rotation.x = -Math.PI / 2; rune.position.y = 0.08; g.add(rune);
      g.traverse((c) => { c.frustumCulled = false; });
      this.scene.add(g);
      this._incRift = R = { g, ring, disc, beam, rune, slot: e.slot };
      return R;
    },

    updateIncursion(dt) {
      U.uVT.value += dt;
      this.updateIncPools(dt);
      this.updateIncPrisms(dt);
      this.updateIncRings(dt);
      this.updateIncGrasps(dt);
      const R = this._incRift;
      if (R) {
        R.ring.rotation.z += dt * 0.6; R.ring.rotation.y = Math.sin(U.uVT.value * 0.3) * 0.3; R.disc.rotation.y = R.ring.rotation.y;
        R.rune.rotation.z -= dt * 0.15;
        R.beam.material.opacity = 0.14 + Math.sin(U.uVT.value * 2) * 0.05;
      }
      // the boss's aura: violet motes rising off it (not on the lightest devices)
      const live = this.monsters.find((m) => m.isIncursion && !m.dead);
      // (giant models are swapped in by mmo_bossmodels.js, not always through upgradeEntityToGLB)
      if (live && live.glbNode && live._voidDone !== live.glbNode) { try { incLook(live); } catch (e) { live._voidDone = live.glbNode; console.warn('[incursion] look', e); } }
      // the ground aura takes its colour once, when the model lands; a cached model (Nihilwing's wyrm) lands before the
      // boss is marked as an Incursion boss and would keep the fire wyrm's orange: paint it in this boss's colour
      if (live && live._aura && live._aura.mat && live._auraTint !== live._aura.mat) {
        live._auraTint = live._aura.mat;
        live._aura.mat.uniforms.uColor.value.setHex((BOSSES[live.incVar] || BOSSES.nihilwing).theme.main);
      }
      if (live && live.incVar === 'colossus') {
        if (live.glbNode && live._crysOn !== live.glbNode) { try { this.incCrystals(live); } catch (e) { live._crysOn = live.glbNode; console.warn('[incursion] crystals', e); } }
        this.updateColossus(live, dt);
      }
      if (live && !this._ultraLow && this.vfxSparks) {
        live._incAuraT = (live._incAuraT || 0) - dt;
        if (live._incAuraT <= 0) {
          live._incAuraT = 0.2;
          const T = (BOSSES[live.incVar] || BOSSES.nihilwing).theme;
          this.vfxSparks(new THREE.Vector3(live.pos.x, 2.5, live.pos.z), 5, { cols: [T.main, T.core, T.accent], speed: [1.5, 4], life: [0.7, 1.4], grav: -3.2, width: 0.08, jitter: 4.5 });
        }
      }
      const wall = performance.now();                                      // once a second of real time (slow frames clamp dt)
      if (wall - (this._incT || 0) < 1000) return;
      this._incT = wall;
      const t = clock(), e = this.incAt(t);
      info.active = e && e.phase === 'open' ? e : null; info.next = e;
      const p = this.player;
      const inWorld = this.isInWorld && p && !this._op;
      // the rift stands while the Incursion is warned or open and the hero is within sight
      const near = e && e.phase && p && Math.hypot(p.pos.x - e.site.x, p.pos.z - e.site.z) < 600;
      this.incRift(e, !!(near && inWorld));
      // announce: 5 minutes before, and when it opens
      if (e && e.phase && inWorld) {
        this._incSaid = this._incSaid || {};
        const tag = e.slot + ':' + e.phase;
        if (!this._incSaid[tag]) {
          const op = this.mmoState && this.mmoState.opening;
          const opening = op && op.stage > 0 && op.stage < 7;
          if (!opening && !this.cutsceneActive && !this.isAnyModalOpen && !document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc')) {
            this._incSaid[tag] = true;
            if (this.incReady(e)) this.incAnnounce(e);
            else if (e.phase === 'open' && this.addChatMessage && (p.level || 1) >= 10) this.addChatMessage('Rift Incursion', `${e.B.icon} ${e.B.name} (Lv ${e.lv}) has torn into ${e.zone.name}. Reach Level ${this.incMinLv(e)} to join the Incursions and win their chests.`, 'sys-boss');
          }
        }
      }
      // spawn the boss when someone is near and it hasn't fallen
      if (e && e.phase === 'open' && inWorld && !this.incCleared(e.slot) && Math.hypot(p.pos.x - e.site.x, p.pos.z - e.site.z) < SPAWN_R) {
        const id = this.incId(e);
        if (!this.monsters.some((m) => m.id === id)) this.getMobById(id);
      }
      // the window closed: an unbeaten Nihilwing withdraws into the rift
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m.isIncursion || m.dead || (e && e.phase === 'open' && e.slot === m.incSlot)) continue;
        const B = BOSSES[m.incVar] || BOSSES.nihilwing;
        if (this.vfxPillar) this.vfxPillar(new THREE.Vector3(m.pos.x, 0, m.pos.z), 14, 2.2, B.theme.main, B.theme.core, 0);
        if (this.addChatMessage) this.addChatMessage('Rift Incursion', `${B.icon} ${B.name} withdraws into the rift. The next Incursion opens in a few hours.`, 'sys-boss');
        this.removeMob(m, i);
      }
      // keep the tracker's countdown fresh (every 5 s while one is warned or open, every 30 s otherwise)
      this._incTrkT = (this._incTrkT || 0) - 1;
      if (this._incTrkT <= 0) { this._incTrkT = e && e.phase ? 5 : 30; this._rwTrk = 0.05; }
    },

    incAnnounce(e) {
      const zn = e.zone.name, open = e.phase === 'open';
      const lead = e.grand ? 'GRAND INCURSION' : 'RIFT INCURSION';
      const when = open ? `open now · ${fmt(e.end - clock())} left` : `opens in ${fmt(e.start - clock())}`;
      const B = e.B, full = B.full.charAt(0).toUpperCase() + B.full.slice(1);
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', `${B.icon} ${lead}: ${full} (Lv ${e.lv}) ${open ? 'has torn into' : 'is tearing into'} ${zn} — ${when}. Open the quest tracker to travel.`, 'sys-boss');
      ensureCss();
      const c = document.createElement('div'); c.className = 'cr-eng-card cr-incc' + B.cls;
      c.innerHTML = `<div class="k">${lead}</div><div class="big">${B.icon}</div><div class="h">${full}</div>
        <div class="s">Lv ${e.lv} · ${esc(zn)}. An event-only world boss${e.v === 'colossus' ? ': shatter its crystals to hit harder' : e.v === 'serpent' ? ': when the sun goes dark, stand in a ring of stopped time' : e.v === 'abyss' ? ': if a tentacle grabs you, DODGE to break free' : ''}. Every hero who fights it opens an Incursion Chest${e.grand ? ' (double this time)' : ''}.</div>
        <div class="nx">${open ? `Open now · ${fmt(e.end - clock())} left` : `Opens in ${fmt(e.start - clock())}`}</div><div class="bt"><button type="button" class="go">TRAVEL</button><button type="button">LATER</button></div>`;
      this.incCard(c, 14000);
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (err) { /* audio not ready */ } }
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      try { this.updateIncursion(dt || 0.016); } catch (e) { if (!this._incErr) { this._incErr = true; console.warn('[incursion]', e); } }
      return r;
    },

    // the tracker: what's next (or open), with TRAVEL while it's warned or open
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      try {
        const body = document.getElementById('story-tracker-body');
        if (!body || !this.isInWorld || this._op) return r;
        const t = clock(), e = this.incAt(t); if (!e) return r;
        // below the invite level: a goal to grow into (from Level 10), never a TRAVEL into a boss that one-shots
        if (!this.incReady(e)) {
          if ((this.player.level || 1) < 10) return r;
          ensureCss();
          const lk = document.createElement('div');
          lk.className = 'cr-inc' + e.B.cls;
          lk.innerHTML = `<div class="h"><span>RIFT INCURSIONS</span><span>Level ${this.incMinLv(e)}</span></div><b>${e.B.icon} ${e.B.name}</b> · Lv ${e.lv} · reach Level ${this.incMinLv(e)} to join`;
          body.appendChild(lk);
          return r;
        }
        ensureCss();
        const open = e.phase === 'open', dead = open && this.incCleared(e.slot);
        const div = document.createElement('div');
        div.className = 'cr-inc' + e.B.cls + (open && !dead ? ' live' : '');
        const right = open ? (dead ? `next in ${fmt((e.slot + 1) * EVERY - t)}` : `${fmt(e.end - t)} left`) : `in ${fmt(e.start - t)}`;
        div.innerHTML = `<div class="h"><span>${dead ? 'INCURSION CLEARED' : open ? 'INCURSION OPEN' : (e.grand ? 'GRAND INCURSION' : 'NEXT INCURSION')}</span><span>${right}</span></div>
          <b>${e.B.icon} ${e.B.name}</b> · Lv ${e.lv} · ${esc(e.zone.name)}${e.phase && !dead ? '<br><button type="button">TRAVEL</button>' : ''}`;
        const b = div.querySelector('button');
        if (b) {
          ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (x) => x.stopPropagation()));
          b.addEventListener('click', (x) => { x.stopPropagation(); this.incTravel(); });
        }
        body.appendChild(div);
      } catch (err) { /* cosmetic */ }
      return r;
    },

    // a pin on the world map and the minimap while it's warned or open
    getWorldMapQuestMarkers() {
      const out = orig.getWorldMapQuestMarkers ? orig.getWorldMapQuestMarkers.apply(this, arguments) : [];
      try {
        const e = this.incAt(clock());
        if (e && e.phase && this.incReady(e) && !(e.phase === 'open' && this.incCleared(e.slot))) {
          out.push({
            id: 'cr_incursion', kind: 'objective', status: 'active', glyph: '✺', color: e.v === 'colossus' ? '#7ff8ee' : e.v === 'serpent' ? '#ffc978' : e.v === 'abyss' ? '#6ff5c4' : '#c79bff',
            x: e.site.x, z: e.site.z, areaRadius: 0, zoneId: e.zone.id, zoneName: e.zone.name,
            title: `Rift Incursion: ${e.B.name}`, progress: e.phase === 'open' ? 'Open now' : 'Opening soon',
            sub: `Lv ${e.lv} event boss in ${e.zone.name}. Click to travel there.`,
            kicker: e.grand ? 'GRAND INCURSION' : 'RIFT INCURSION', isTracked: false
          });
        }
      } catch (err) { /* map */ }
      return out;
    },

    trackQuest(id) {
      if (id === 'cr_incursion') { this.incTravel(); return; }
      return orig.trackQuest ? orig.trackQuest.apply(this, arguments) : undefined;
    }
  });

  info.at = (t) => { const g = window.game || window.g; return g && g.incAt ? g.incAt(t || clock()) : null; };
  info.clock = clock;
})();
