/* =============================================================================
 * Chrono-Rift — BREAK LOOP combat (default on the web, ?combat=v2 elsewhere)
 *
 *  One loop at every scale: OPEN → BREAK → PUNISH → REWARD.
 *   • OPEN    skills set enemies up instead of deleting them: skill damage on an
 *             unbroken normal enemy is halved, but skills fill its break bar fast
 *             (the existing posture bar from mmo_combat.js).
 *   • BREAK   a full bar = BREAK! (the existing stagger, 3 s). Elites are ARMORED
 *             (take 60%) until broken. Parrying, dodging an elite's slam and hitting
 *             airborne / downed enemies fill the bar much faster.
 *   • PUNISH  a broken, airborne or downed enemy takes +20%; basic attacks on it +30% more,
 *             so the combo is the finisher. A skill that hits a broken enemy LAUNCHES
 *             it (juggle = the existing air-stall from mmo_cc.js).
 *   • REWARD  every break gives synergy (Overdrive / ultimate sooner); style already
 *             scores juggles, downs and kills.
 *  Every enemy keeps the HP assigned by its world or story encounter.
 *  Class tuning changes player damage without rescaling enemies on contact.
 *  Elites get one telegraphed SLAM every ~6 s
 *  (red circle that fills, 30% max HP): roll through it to COUNTER (big break).
 *  Every hit gets a procedural reaction that works on any model shape (slimes,
 *  rats, wasps, skeletons): lean away from the blow, brace, squash; airborne
 *  enemies tumble, bounce on landing, and pop back up.
 *  COMBO TARGET: each pack (capped at 4-5 foes) has one bigger ◆ brute that shrugs off
 *  hits (65% damage taken) until broken or airborne: the fodder flows, the brute is the one you juggle.
 *  Quiet mode: the frequent callouts (PROVOKE, PLOUGH, DAWN FLARE…) are hidden.
 *
 *  Solo or host. Use ?combat=v1 for a comparison with the original combat.
 *  Tuning lives in window.CR_BREAK.T (change it live in the console).
 * ============================================================================= */
(function () {
  'use strict';
  const requested = new URLSearchParams(location.search).get('combat');
  const on = (requested ?? window.CR_COMBAT_DEFAULT) === 'v2';
  if (!on || typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;

  const T = {
    phalanxStandard: true, vanguardFracture: true, berserkerFracture: true,
    breakerFxRadius: 3.6, seismicFxRadius: 4.7, faultTime: 1.9,
    rangedCues: true, spellWidth: 1.14, spellOpacity: .95, iceIntensity: .29,
    ink: true, inkOpacity: .74, inkWidth: .68, inkAirTime: .115,
    links: true, linkWindow: .58, ultWindow: 3, linkGap: .19,
    // Multipliers on identified local combo contacts only. Skills, gear procs,
    // environmental damage and replicated damage keep their own coefficients.
    // Heavy hits already crit in core. Bias the melee payoff toward hit three.
    encounterDamage: {
      vanguard:  { boss:[1.24,1.24,1.36], elite:1.12, air:.91, launch:1.15 },
      berserker: { boss:[.84,.89,1.06],   elite:.83,  air:.64, launch:1.0  },
      ranger:    { boss:[1.08,1.10,1.19], elite:1.23, air:1.02,launch:1.15 },
      arcanist:  { boss:[1.45,1.58,1.78], elite:1.04, air:.99, launch:1.26 }
    },
    // Solo field progression. Keep starter fights, party scaling and boss HP
    // independent of the player's loadout. Ease in through Whisperwood.
    fieldStart: 7, fieldFull: 12,
    fieldDamage: {
      vanguard:  { elite:.53, boss:1.09, world:1.14 },
      berserker: { elite:.48, boss:1.06, world:1.21 },
      ranger:    { elite:.47, boss:1.00, world:1.16 },
      arcanist:  { elite:.54, boss:.96,  world:.91 }
    },
    bossStaffPosture: 5,   // completing the slower staff sequence helps open a break
    eliteRiposte: .75,     // core x3 becomes x2.25 before the break bonus
    eliteArrowPosture: 15, // Skyfall or third arrow vs an elite, primary only
    eliteRecovery: 2.4,     // seconds of lift resistance after landing a slam
    eliteLiftPosture: 18,   // a resisted launcher still advances the break
    // Normal mobs keep their native spawn HP. Each row scales the existing
    // move (including its heavy flag). Impact values are in weapon units.
    // Air entries follow the actual strike order. Secondary applies to cleave,
    // not to Skyfall's separate arrows, which have their own coefficient.
    mobDamage: {
      vanguard:  { launch:.58, ground:[.97,.97,.72], air:[.54,.60,.25], secondary:.88, impact:3.12, sideImpact:.86 },
      berserker: { launch:.48, ground:[.49,.52,.64], air:[.24,.25,.16], secondary:.66, impact:2.54, sideImpact:.65 },
      ranger:    { launch:.64, ground:[.97,.97,.95], air:[.88,.32],     secondary:1,   impact:2.46, sideImpact:0, fan:1.48 },
      arcanist:  { launch:.54, ground:[.87,.87,.87], air:[.73,.36],     secondary:.72, impact:2.89, sideImpact:.65 }
    },
    skillOnFresh: 0.5,      // skill damage on an unbroken normal enemy
    eliteArmor: 0.6,        // damage an unbroken elite takes
    punish: 1.2,            // broken / airborne / downed
    comboFinish: 1.3,       // extra for basic attacks on a punished enemy
    eliteBreakMul: 0.35,    // elites break mostly from a COUNTER, not raw pressure
    breakSkill: 10, breakBasic: 3, breakPunish: 8,   // extra posture per hit (trash breaks after a real string, not instantly)
    bruteBreakSkill: 24,    // the combo target breaks quickly so the juggle comes often
    trashRiposte: 0.5,      // riposte on trash: x1.5 instead of x3 (so a break opens a combo, not an instant kill)
    bruteGuard: 0.65,       // damage a combo target takes until broken or airborne
    bruteScale: 1.3, packCap: 5, bruteMinPack: 3, packRadius: 14,
    // ---- combo kit (DMC-style): hits pin, finishers send, air strings hang, slams bounce ----
    pinKb: 0.12,            // knockback kept on combo hits 1-2 (the enemy stays in reach)
    pinStun: 0.45,          // hit-stun reset per pinned hit (elites get 0.2)
    pinDist: 1.6,           // pinned enemies are drawn to this distance in front of the hero
    // Distances in metres, timings in simulation seconds. Core ground drag is 10/s.
    reach: 2.45, homeRange: 9, homeSpeed: 29, approachTime: 0.48, pressBuffer: 0.48,
    step: 0.24, stepMin: 1.24, finKb: 19, bruteKb: 17, eliteKb: 9, throwLimit: 3.75,
    // Local clip time as the centre of the weapon crosses the forward plane.
    contact: [0.242, 0.252, 0.188], groundSpeed: [1, 1, 1.5], airSpeed: [1.28, 1.28, 1.55],
    // Times in each Blender action (centiseconds), then the last safe pose
    // before the next attack. Slot zero is the launcher.
    airFrames: { vanguard:[0,39,88,117], berserker:[0,39,85,124], arcanist:[0,45,95], ranger:[0,36,67] },
    airRest: { vanguard:[27,58,100], berserker:[26,63,104], arcanist:[29,74], ranger:[24,55,80] },
    // Signed pitch impulse for each cut or cast. Recoil stays on the visual
    // pivot, never the hitbox, so the next attack still connects.
    airImpulse: { vanguard:[0,.43,-.57,.82], berserker:[0,.51,-.65,.9], ranger:[0,-.42,.6], arcanist:[0,-.45,.72] },
    edgeLife:.085, airRecovery:.51, turnWind:.22, plungeWind:.17,
    riseWind: { vanguard:.18, berserker:.21 }, chaseDelay: { vanguard:.062, berserker:.075 },
    riseSpeed: { vanguard:14.4, berserker:15.2, ranger:13.6, arcanist:12.4 },
    riseStop: { vanguard:.042, berserker:.057, ranger:.029, arcanist:.038 },
    riseColor: { vanguard:0xffbd58, berserker:0xff6434, ranger:0x51eeb0, arcanist:0xb77bff },
    riseFree: .235, riseStep: 1.31, riseFxTime: .34, catchDist: 1.86, swingGrace: 0.07,
    airDist: 1.42, axeDist: 1.27, airHold: 0.74, airReach: 1.2, airTether: 15, tetherMax: 11, followTime: 0.8,
    airSpikeSpeed: 18, meleeFinisher: 1.35, riseDamage: 1.15,
    // Ranged strings. Timings use simulation seconds, including slow motion.
    rangedReach: 16, aimDot: .76, lockDot: .12, aimWeight: 14, wellChain: 2, volleyChain: 2, rangedPosture: 30,
    arrowSpeed: 38, waveSpeed: 30, nock: .105, sweepCast: [.19,.20,.14], liftCast: .20,
    pierceExtra: 2, pierceWidth: 1.12, pierceReach: 6, pierceDamage: .82,
    shotRadius: .42, flightLife: 1.1, arrowTint: 0x9ce7be, waveTint: 0xc4acf8,
    liftRecovery: .46, liftDamage: 1.22, liftDelay: .23, liftWindow: 2.25, stallTime: .12,
    vaultVy: 12.6, vaultBack: 1.8, vaultTime: .54, volleyHeight: 1.95,
    vaultLoad: .19, vaultLand: .24, drawLength: .83, vaultRecovery: .425, volleyGap: .285,
    arrowDamage: [1.05,1.1,1.6], fanDamage: 1.05, fanCount: 2, fanRadius: 5.8, skyDamage: 2.35,
    wellRadius: 4.8, wellCount: 4, pullTime: .44, pullSpeed: 10, wellStop: 1.15,
    wellHeight: 2.35, pulseHeight: .36, wellDamage: .86, pulseDamage: .84, crushDamage: 1.82,
    waveDamage: [1.14,1.2,1.52], echoRadius: 3.6, echoCount: 2, echoDamage: .85,
    autoSpike: 3, swordAirGap: .395, swordHang: 2.95,
    axeSpike: 3, axeAirSpeed: [1.14,1.12,.94], axeDrop: 26, axeRadius: 4.55,
    axePush: 10, axeSplash: .85, axeFinisher: 1.65,
    bounceVy: 7.5,          // a slammed enemy bounces this high: relaunch it or hit it on the ground
    splashR: 3.4,           // the slam's landing floors foes around it
    breakSynergy: 7,
    slamEvery: 6.0, slamWind: 1.15, slamRadius: 4.2, slamPct: 0.30, slamCounter: 70,
    launchVy: 12,           // launches go ~4.5 m up (was ~1.7 m: too low to read from the game camera)
    airFloat: 0.4,          // airborne enemies fall with 60% gravity: floatier, readable arcs
    followVy: 13,           // the hero's jump after a launched enemy (~3.3 m)
    hangTop: 3.4,           // highest the hero hangs during an air string
    airCamZoom: 14.4, airCamPitch: 0.5,   // camera eases in and down during air combos so the height reads
    homeWindow: 2000,       // ms to prefer the last struck target over a new one
    swingSlow: 1.2,         // basic attack cadence x1.2 (weightier swings, readable strings)
    skillSlow: 1.15,        // skill cooldowns x1.15
    fxScale: 0.52, fxFlash: 0.9, fxArc: 2, fxEdge: 0.86, fxTime: 0.19, fxLight: 0.55,
    fxSparks: 11, fxWidth: 0.024, riseRecovery: 0.39,
    pivot: 0.42, floorSink: 0.18, recoilPeak: 0.048, recoilDecay: 0.085, recoilTime: 0.37, landTime: 0.36, tumbleTime: 0.83,
    fallSpeed: 3, fallTime: 0.16, getUp: 0.46,
    reactions: {
      slime:    { tilt: 0.32, spring: 0.17, squash: 0.31, lean: 0.18, twist: 0.36, land: 0.38, prone: 0 },
      light:    { tilt: 0.52, spring: 0.08, squash: 0.12, lean: 0.26, twist: 0.66, land: 0.19, prone: 1.02 },
      humanoid: { tilt: 0.41, spring: 0.01, squash: 0.03, lean: 0.12, twist: 0.32, land: 0.05, prone: 1.38 },
      beast:    { tilt: 0.56, spring: 0.05, squash: 0.09, lean: 0.22, twist: 0.45, land: 0.15, prone: 0.8 }
    },
    maxAttackers: 2,        // enemies that may attack you at the same moment; the rest wait their turn
    maxShake: 0.1, bossShake: 0.22, hsGap: 0.35, hsMax: 0.07, styleHaste: false,
    calloutGap: 550, numsPerSec: 6, critPerSec: 4, fightCalm: 2200,
    quiet: /^(PROVOKE|PLOUGH|DAWN FLARE|GUARDED|CHARGE!|MENDING)/
  };
  const stats = { breaks: 0, launches: 0, slams: 0, slamHits: 0, counters: 0, punishHits: 0, armoredHits: 0 };
  const revision = 25;
  window.CR_BREAK = { T, stats, revision };
  document.documentElement.classList.add('cr-combat-v2');

  const postureMax = (m) => m._guard || m.isBoss ? m._guard || 260 : (m.isElite ? 120 : 70);
  const isBroken = (m) => m.staggerTimer > 0.05 && m._staggerSpan > 1;
  const ccSt = (m) => (m.cc ? m.cc.st : 0);   // 0 ground, else air/down (mmo_cc states are non-zero)
  const _v = new THREE.Vector3(), _ax = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  // Blender aerial actions on the shipped hero rigs, packed as signed LE16.
  // Each row is time in centiseconds, hip XYZ and 20 local XYZW quaternions.
  // Decode once in the prototype. No extra loads or allocations at contact.
  const vaultBones = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r"];
  function unpackAction(encoded) {
    const raw = atob(encoded), rows = [], stride = 4 + vaultBones.length * 4;
    for (let i = 0; i < raw.length;) {
      const row = new Float32Array(stride);
      for (let j=0; j<stride; j++,i+=2) {
        const word = raw.charCodeAt(i) | raw.charCodeAt(i+1) << 8;
        row[j] = (word << 16 >> 16) / (j ? 16384 : 1);
      }
      for (let j=4; j<stride; j+=4) {
        const norm = Math.hypot(row[j],row[j+1],row[j+2],row[j+3]);
        for (let k=j;k<j+4;k++) row[k] /= norm;
      }
      rows.push(row);
    }
    return rows;
  }
  const vaultKeys = unpackAction(
      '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');
  const riseKeys = {
    vanguard: unpackAction(
      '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'),
    berserker: unpackAction(
      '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'),
    arcanist: unpackAction(
      '7P8AADADtTpEMroFbwTzJvH8hAH+/+k/H/yBAUIA3j8JAXoBbAD5P6IFb/khAGk/yvrs+28AqD+JPeYDoQAiEeET/v8AANU8V9f7/wcAbTF5PST9Dg6RCkcS/v8AAFU9ZtT7/wcA2S5Y2erpLOnpJw8QxytN4EkeBC9wAxgG2ypz/wAAAAAAQFjZFhbUFuknXwEs0JgYqyJeGmb7qfwJOucBHSrp+KEv' +
      '8P8AACYD9jiMMgsClQErJ7/9cf/7//U/3/x1/6P/7D+3AX3/ev/5P0IEQADIANo/3vkmACkAtT8xPMYEM/zfFLMY/v/+/ww7sNb7/wcA4jCfPb78Swk1DmYX/v8AAJI7a9L7/wgA7ixY2erpLOnpJysSaSeP4q8kbyYLBPIExzJz/wAAAAAAQFjZFhbUFuknFPeK2xIbNCwwGFT78vz9OtD1qh0ZBnM3' +
      '9f8AAKYC8jREMkb6kfvzJnH/hvye/+c/gv6Y/ML+4T9FA7j8Jf7PPxgBxgmsATg/9fcOBsP/Mz+xN9cGZPMUHPMi/v/+/581ztT7/wcAOy/nPCH8O/9FEwEi/v/+/zk29M39/wgA5CdY2erpLOnpJzgTnhu36h0yQBisBA8D9zpz/wAAAAAAQFjZFhbUFukn7elx8M4adjMSFT37Xf0wPK7jyAQAF100' +
      '+P8AAP8BhzMCMmH4GPrBJtz/UP0g//A/+v53/bL+7j/PA5b9L/7QPx8AZQmyAUg/bvfVBcj/KD85Nr0HbPG6HScm/v/+/2MzsNP7/wcALS7LPC780PxjE/wk/v/+/zs0OMz9/wgAnSVY2erpLOnpJ/UPbheZ7/02wRinBCADwTpz/wAAAAAAQFjZFhbUFukn5PgD4cIjgSqMF0/7Cf1AO8Pf2xmqFc8r' +
      '+/8AAKIBFzP3MRX43vm4Juv/BP/K/vs/Ev8y/5P++T/4A0//a/7aP+P/9QZ+AZo/UvdPBOb/RD/tNRIIF/EBHgwn/v/+/7UyMNP7/wgAsi3FPEj8dPxpE7Ql/v/+/7YznMv9/wgAwyRY2erpLOnpJ7wMQha68h05QhyIBJcDIjlz/wAAAAAAQFjZFhbUFukngQ1z100n6xr6GWP7tvw3OqnguyunEdYd' +
      '/f8AAIQBMDRoMq77p/wPJ7v/NABP//4/5f5NAFH//T/IA1oAbv/jPykAjAKnAPM/WfeQAQAAZD9RN8oGTfWWHaQk/v/+/3k059T7/wcAUS+DPVD8KQE+ER4j/v/+/4E1vsz9/wgAUyZY2erpLOnpJ6MGFBjb7RA4iSJCBGwEiDVz/wAAAAAAQFjZFhbUFuknvhF/2y0nPB70GFv72vyrOojdZyjeEese' +
      'AAAAAFABgjdmMmkEawMOJ/X+wwFPAPg/Hv61AbgA8T8AA6UBAQHmP0YB//kP/7M/f/dI/BoAUj/nOQsEn//3Gicd/v/+//k4Ntj7/wcAIDJ8Pa/8VwxXDCQb/v/+//U5e9D7/wgA4CpY2erpLOnpJ8P5axrt4iMynynZA18FLDBz/wAAAAAAQFjZFhbUFuknexRU4rolDSUKF0r7Gv1zOxPZLyI8Et0g' +
      'AwAAAJUBWjkRMj0HmwXMJuj94QIUAOY/Df3MAo8A3j/qAb0C6gDnP7gCX/Xe/go/mfdl+TEAGz8pO64D4AL2FzkZ/v/+/9M63tf7/wcA2THVPAX90g+uCw8X/v8AALM7x9L7/wgASS1Y2erpLOnpJ4j0MBod4tcwmif5AxoF2zFz/wAAAAAAQFjZFhbUFuknxxVZ450kNSYwF0z7Ff1mO/DXmyJzEP0f' +
      'BwAAAFYCETr3MesHIga4JmL84QN6/8c/jfvrAxcAuj9vAOYDcwDhP5UE0vOu/6o+n/di+DsA/T4+PJ8DpAP+FI8X/v8AAII7V9f7/wcAbTGpPBP9tBBXC3cV/v8AAEs8l9P7/wgAFC5Y2erpLOnpJz3v9BhO5cwxXSQpBKwESzRz/wAAAAAAQFjZFhbUFukn2BgK5NAhaSeZF0/7CP07O4zX9SXRDcUc' +
      'CwAAAOEC7ToEMpQH4AXCJg/7cwTU/qQ/VPqTBF7/lj9U/50EnP/UP9MFQvN+AHI+RPf79ykA5T7LPLADKQNoE2kU/v8AAKk8btj7/wcATDIJPWX9WBDYCU4S/v8AAFM9F9T7/wcAjy5Y2erpLOnpJzrushb464Q1CyUhBMMEzzNz/wAAAAAAQFjZFhbUFuknpB8x5BsWzyoDGFL7+fwRO0vcAiwLEqYX' +
      'DwAAACADejsZMgoHdAXRJk76pASH/o8/m/nLBPj+fT+o/t0EIf/MP5wG+/LTAE4+5vbK9xoA0T4qPdIDXgJLEkcS/v8AAFU9idn7/wcAJjNdPbH9vg/LCCEQ/v8AAO89ztT7/wcAOy9Y2erpLOnpJyftMRVp8/k3NSYPBOoE8jJz/wAAAAAAQFjZFhbUFuknqiJh5OkITS2vGFf74vzJOsfi5C93FhIV' +
      'EwAAADIDfzslMrMGMQXbJhv62QOl/pk/Xfn+Awr/hT9d/hAEJv/ZP0gHefTyAIY+iPe8+CwABT+WPfUD3QHaEEcS/v8AAFU979j7/wcAsjJiPXf9Ug9SCSEQ/v8AAO89o9X7/wcA+S9Y2erpLOnpJ3jkShs+9cYxTSf+AxAFGTJz/wAAAAAAQFjZFhbUFuknASJw5jsEoS/JGWH7vPxOOsLjZzDrEnMY' +
      'FwAAADUDejtEMroFbwTzJhP6pgL9/qk/U/nCAjj/lj9O/tECSv/pP58HUffnAPI+KfiJ+j0ASD/TPecDkAAPEEcS/v8AAFU9x9f7/wcAxzF5PST9Dg6RCiEQ/v8AAO89ENb7/wcAWDBY2erpLOnpJ4LfyyXJ9dQmdSrKA3wFbS9z/wAAAAAAQFjZFhbUFuknbh8S60oDkjOhGmj7ofzqOerlTC/ZDWsf' +
      'GgAAADUDMzt0MscD7QIXJyP6KwJj/7E/YPk6ApL/nj9Z/kICq//wP4MHmPlpADs/FPj5+ysAYT+tPcUDEP6PEIIT/v8AAPQ8+Nb7/wcAHzG/Pdz8jAvZC+IR/v8AAHQ9SdX7/wcAqS9Y2erpLOnpJ5nz6i0A61MlpS54AwsGRCtz/wAAAAAAQFjZFhbUFuknuBqr7gsEXjctG237jfyqOZ/s+i08DdYl' +
      'HQAAADUD0DmWMo//qf8zJ4/66gDU/8M/w/nuAOz/sD+u/u8A9f/7P60Gwf4UAKQ/gvc4/wcAbj+nPEME/PiyEo8X/v8AAII7ENb7/wcAWDAJPkP8OQb5DQkX/v8AALY7ytL7/wgATS1Y2erpLOnpJ3YMOyzV5Qsk2DBFA1YGuyhz/wAAAAAAQFjZFhbUFuknEhGo790JqDpEHoz7JPwVOA7xZSn3DJ0s' +
      'IAAAADUDEjcdMhD5oPrUJqT7KP47ANQ/zvoj/u7/wz+w/yf+vv/5P8UEFAiNAE8/T/YLBQ0ADz/LOQ4GaPGEFsEd/v/+/6o499T7/wcAXi+OPRr82/30EEce/v/+/2I4I8/9/wgAVilY2erpLOnpJ68Q+Sdx7N4q6CnUA2gF6y9z/wAAAAAAQFjZFhbUFuknXwEe7rIVejmeJwf85vrZMa3qEh8SC4cy' +
      'IwAAADUDdjV8MXz12vdYJlz8e/xpAMw/h/t0/Nr/vj9pAHv8h//mP5IDcQ35AHc+nfVsCCkAlj6PN0cHRu2cGA4h/v/+/842ZtT7/wcA2S7KPFz8L/l3EgEi/v/+/zk2RM39/wgABCdY2erpLOnpJ1cPBiK+72Ix8CFKBFgE7DVz/wAAAAAAQFjZFhbUFuknhfiM7f0bATavLXT8FvpLLDzhIxfOCF0y' +
      'JgAAADUD9TUeMiD5rfrWJl775/xdAMI/jPri/AUAsT91/+T8xf/sP0sFDgqlAPs+qvZMBhQAAD/sOFQGo/GxGI0g/v/+/xs3jdT7/wcA/y6fPRL89/24EAIf/v/+//03YM79/wgAaShY2erpLOnpJxoNJSGS744y8SMwBJ0ElzRz/wAAAAAAQFjZFhbUFukndgGQ5V4a9TMILWf8Lfr2LP7bSx4pCJwq' +
      'KQAAADUDwzeUMuIArwAyJ2D6RP8aAMA/kflC/wgArD9//kL/AwD7PwcHnwD1/5w/tvdkAP3/dj/pOqIECfsSGCcd/v/+//k4o9X7/wcA+S8dPnT88QfADBsZ/v/+/946e9D7/wgA4CpY2erpLOnpJ7gEASHQ7yw0+yYDBAUFWTJz/wAAAAAAQFjZFhbUFuknLBAE3noWoS4xKA/80/piMVDZGSdDCKgf' +
      'LQAAADUD1jqTMRYK0AdqJuH6pwSY/pw/K/rNBCD/jD8w/9wEX//PP0QG1fC+ANs9c/dw9j0Asz4sPHEDYQaQFPEU/v8AAHs8F9n7/wcA0TJGPPD9dRPuCOET/v8AANU8ZtL7/wgA5yxY2erpLOnpJwnq3RB29Ig4AijzAycFiTFz/wAAAAAAQFjZFhbUFukndhmm36cUcSyhEi37r/3+PFPaDyTDHHAX' +
      'LwAAADUDCjsIMXQMpwn/Jaj6jgX+/YA/AvrMBZz+cD8X/+UF3P62P6AGce2aAd882vcx9HgAXj7rOz8DXQkzFPEU/v8AAHs8ENn7/wcAyjJKO0L+XRbSCAwT/v8AABo9FtP7/wgAmC1Y2erpLOnpJ47pYhFw8rs31yf2AyIFqjFz/wAAAAAAQFjZFhbUFukn5RpM384UPyu8Ei77rP32POzdGiTXIIMX' +
      'MgAAADUDFzvAMIQNegrGJT36zAWo/W4/tPkOBjf+Xz/p/i8GdP6sP24HbuxBAm88iviS85wAVj62OzADxAodFPEU/v8AAHs8pdj7/wcAeDLHOi/+nxfxCNES/v8AACw9l9P7/wgAFC5Y2erpLOnpJwXrShS775Y2TCf+AxAFGzJz/wAAAAAAQFjZFhbUFuknOR1R36MVTSkpFDb7fP2APPDlWCh1IoYY' +
      'NQAAADUD3DrVMDkNPwrWJVn6LAXt/YI/w/lnBXD+cz/t/oMFqP69P0IHqu3iAdw8Uvhi9IUAdz7DOzUDYQomFPAV/v8AAB88TNf7/wcAZDHEOqz9QhfOCV4T/v8AAAA9l9P7/wgAFC5Y2erpLOnpJ6Dp5htf7FAx4SYFBAEFbTJz/wAAAAAAQFjZFhbUFuknWyOF4x0WUScvGVz70vyROlPu3zD2HJkX' +
      'OQAAADUDAToxMc8LJwkeJr36WwOy/q4/BPp/AxH/nj8H/48DOv/kP5EGw/HkAAs+o/cH90MAzz7kO0UDmAicFBsZ/v/+/946o9X7/wcA+S8ROwn9bxXKC3cV/v8AAEs8l9P7/wgAFC5Y2erpLOnpJ4rqQidI6bonsCYIBPsElDJz/wAAAAAAQFjZFhbUFuknmCif6RYWNCZZIrv7mfunNbP3QTlqEOUV' +
      'PQAAADUD4DjHMQMJ+waTJjL7vgFW/8w/aPrRAYz/uj9W/9kBpP/4P5oFo/ZGABE/7fYe+hoAFD+RO2gDCQWbFkgc/v/+/2o5S9X7/wcAqy/VO6r87BGQDWkY/v/+/yk7oNL7/wgAIi1Y2erpLOnpJ9j1oi1u6NAkHyjxAywFcTFz/wAAAAAAQFjZFhbUFukntiNO6ogTXSxfKBL8zPo7MS3+2zr1CwwW' +
      'QgAAADUDkjeGMqYCDgImJ337/v/2/9c/sPoAAPb/xz+c/wAA9v8AQO4EHv77/8g/fPbT/gIARz/KOlwERv3FGCUe/v/+/3Y4OdX7/wcAmi87PSH8/gk9D6Yb/v/+/7k5e9D7/wgA4CpY2erpLOnpJ18IpS1s6dklECrQA20Fxy9z/wAAAAAAQFjZFhbUFuknbRdW66cQUjXpKj78dfoCL1IBAjtLCn8W' +
      'RgAAADUD8jZgMlT7YvwJJy37d/6FAMw/YPpo/lUAuz9P/2P+QAD5P5oFkQXA/4I/4/Z/A+v/QD+oOfwFp/SlGCUe/v/+/3Y4ZNX7/wcAwi/RPQ38swAUEN8c/v/+/x85ls/7/wgA2ylY2erpLOnpJw4RZidb6j8q6SMwBJwEnDRz/wAAAAAAQFjZFhbUFuknUw667i8VEjg7JwD88/ooMp38FTBCB3kp' +
      'SgAAADUDvTa+Mcf23PiKJoL6Af0vAa4/xPng/OAAnj/E/tD8wQDnP+kGyAsb/4Y+zPdrB77/CT9mOLcGvO7uFyUe/v/+/3Y4ENb7/wcAWDCRPRz8+/pGECcd/v/+//k4X8/7/wgAnSlY2erpLOnpJzwWTSG37XcuNx1+BLgDpDhz/wAAAAAAQFjZFhbUFukn2wk/8Y8YYThwIr37l/uYNVL4WR+KBBQ3' +
      'TgAAADUD9TeYMQb2RfhvJtj57vvlAYw/PPm2+5YBej9g/pn7hAHPPxcIhg7s/cQ9vvgyCX//6z7vOA4GJ+2BFQAb/v/+/wc6Vtf7/wcAbDG8Pfb7L/pPDxka/v/+/3A66tD7/wgAWStY2erpLOnpJ94aYSB69Q8vBh52BNQDODhz/wAAAAAAQFjZFhbUFuknhA5r81cbljbZIbX7q/v5NXr5FygHBhgx' +
      'UgAAADUDMjqTMer1MPhqJjz5gvs/AnE/rPhA+/kBXz/d/Rv78AHAPx0J/w47/Xw9cvmGCU3/8j5MOuoEEO2+EfEU/v8AAHs8pdj7/wcAeDI6Ps37FvoTDeET/v8AANU8/tP7/wcAeC5Y2erpLOnpJ/sbkCDo+jAvLiBfBB0E/zZz/wAAAAAAQFjZFhbUFuknQBe59ZocTDM/Ia77vvtZNq360DDlCdcn' +
      'VQAAADUDbjvOMSP3IPmYJtX4cfz1AXg/K/g4/LUBYz8+/RX8tAHMP9sJiwyM/e89tfn7B1//MD9xOw0Eju6KD28R/v8AAJU9Q9n7/wcA8jK6PtX7tfs1C88P/v8AAAQ+4NX7/wcAMDBY2erpLOnpJ0EaBx8R+hUxhCJCBGwEizVz/wAAAAAAQFjZFhbUFukn7Bwv9pUZFjLMHYf7NPxVOMz2LTHQDXIl' +
      'WQAAADUDDTxvMgj87PwUJ5P4BP/IAI8/zPfr/sAAdT+8/Nz+xgDnP28KnQT9/vg+xvntAsL/oT8bPcIDVfSJDpcP/v8AABM+idn7/wcAJjMWP0X8CQLsCWoN/v8AAJQ+6db7/wcAEjFY2erpLOnpJxYSiR3+83Y0yiYHBP4EfzJz/wAAAAAAQFjZFhbUFuknCSLg8hMWuy8kGFT79PwCOxfsFC7YEPMj' +
      'XQAAADUDETpvMvgDFAMUJ1H7/gGD/8w/hPoLAsX/uz9z/w4C5P/2P00FvvkKAHo/t/YV/AoAMz+VPAMEnP4zFAkX/v8AALY7V9f7/wcAbTGVPaf8zAtmDOET/v8AANU8ZtT7/wcA2S5Y2erpLOnpJ9D9lx9H59ExYSrMA3kFfy9z/wAAAAAAQFjZFhbUFuknxRt/5QMVsy4yF0z7Ff1kO5/gMSk1E1cg' +
      'XwAAADUDszflMVoIeAaqJmr9JATf/9A/g/whBKcAxT9QAQ8EJQHZP7IBIPMH/qM+Z/T2957/bT4jOjMDfgQvGicd/v/+//k46db7/wcAEjHaOzb8EhFvDqUd/v/+/7g4BM/9/wgAMSlY2erpLOnpJxXw1xt639UsFyUfBMUExzNz/wAAAAAAQFjZFhbUFuknlhe44isXUy4sGFT79Pz/OmfZGiTDFysb' +
      'YQAAADUDFDRdMRELkghBJt7+ygS0AM8/0f2aBOIBxT9tAm4EnALAP+ABQ/DG/fc9pvYw9jgAjD61NtEBJggkIBcl/v/+/yk06tT7/wcAUi/EOa76DRQeEtcm/v/+/94yNsv9/wgAMCRY2erpLOnpJ2bjnhou4HUn5SQiBL4E6TNz/wAAAAAAQFjZFhbUFuknUhDC36MbAy0ZGmT7s/wqOhXVMB+fFYoc' +
      'ZAAAADUDVzAXMT0MfAkJJqj/AAV5Aco/d/7FBLACwD/tAogEggOsP4ICc+/e/bw9//q/9SQB9z59M4AArwnBJCIs/v/+/1kuZtL7/wgA5yySN+74ABW9FlUt/v/+/y0td8n9/woAfyFY2erpLOnpJ17adhu05SEj2CQiBLwE8zNz/wAAAAAAQFjZFhbUFuknTQcS3XQgECrnG3X7dPxQOZnSjBrTEFwg' +
      'ZwAAADUDCDAqMesLOwkZJqT/+wRkAco/df7ABJ4CwD/3AoUEcwOuP64CnO/5/cY9OPvZ9SoBAD9WM5wATQkSJXYs/v/+/wkuZtL7/wgA5yxPN+z4dhTVF6ct/v/+/9wsfMn9/woAiCFY2erpLOnpJ0TaRB165Voh7iQiBL4E5DNz/wAAAAAAQFjZFhbUFuknjQeV3WYi4ChPG277ivyYOdvRExljDy8h' +
      'awAAADUD9S+TMRYK0AdqJoP/uQT+ANA/a/6PBCUCyD/6Al0E7gK2P+YCTvF1/jQ+Y/vp9hoBLT+IM20BHAdBJYos/v/+//ctZtL7/wgA5yzpN/n4QhI5GLkt/v/+/8gsw8n9/woA+SFY2erpLOnpJ5zbHiKY5S0e5SUUBN8ELjNz/wAAAAAAQFjZFhbUFukn6Qos4D0nviVlGmb7qfwGOq3R5hcMD/Qh' +
      'bQAAADUDfTDiMW8IiQamJkj/TQSsANk/RP4xBK8B0D/mAggEYwLDP2kDLvMF/5s+yPsV+AgBXD9iNEICEgVYJFkr/v/+/xYvv9L7/wgAQS3VOHL5ZxCMF30s/v/+/wQuQcr9/wgAvyJY2erpLOnpJ+PfIyf25FIcEinjA00FpTBz/wAAAAAAQFjZFhbUFuknzwtn4e4qTyKfG3H7fvxyOWvSBhb7Diwk' +
      'cAAAADUDYzJEMroFbwTzJrr+cQMuAOY/0f1kA/YA3j+cAk0DgQHZP4AETPa6/xk/l/wE+ucAnz+4NpYDpwH0IAwn/v/+/7Uy/tP7/wcAeC6zOr/6WA0VFewn/v/+/wYynMv9/wgAwyRY2erpLOnpJ7Hs5S3J4qEbOy9rAyAGnCpz/wAAAAAAQFjZFhbUFukngQyu4MctYB1cIKP73vvjNqrVEBQZDkMp' +
      'dQAAADUDXTWGMqECCQImJwT+3gK6/+c/Mf3hAk8A3z8bAtcCtgDmP+AFTvkNAGE/gf3Z+7wA0D8xOa8Elv09HNcg/v/+/+42y9X7/wcAHDBsPNz7wwk9EhIh/v/+/8w2Yc79/wgAbChY2erpLOnpJyQASDCj4QkdXTIgA4oG0yZz/wAAAAAAQFjZFhbUFuknWQsQ2b4oIRzYKBr8vPrVMDrftxm4B/gv' +
      'egAAADUDszeWMnEAVwAzJ4j9NQKr/+k/uPw9AhoA4T+gATkCZADxP9MG8/tGAII/Bv5//XgA6z+rOsEEh/qIGCcc/v/+/3o56db7/wcAEjFGPfv7KAeQEKYb/v/+/7k5PNH7/wgAsStY2erpLOnpJxMJfS+64gceyTIUA5kGQiZz/wAAAAAAQFjZFhbUFukn1Qf10sAgjB6lLF/8OvpYLenrviFS/4ky' +
      'gAAAADUD6jmHMoz9Gf4oJwX9xf/z/+4/M/zI//H/4z8bAcr/8P/9P8UHFALe/38/lP5NAbr/+D8VPGcEhPZoE54W/v8AAN87mdf7/wcAojE0Phf8sAMTDloV/v8AAFU8DdT7/wcAhy5Y2erpLOnpJxIF3y9E5ygi8jBEA1kGnShz/wAAAAAAQFjZFhbUFuknrQXq0WYcqiFhKjT8h/p/L3f6byVg+k8z' +
      'hgAAADUD1jpvMgj87PwUJ8b8I/4uAOQ/9fsi/tz/2T/fACf+qf/4PysI5QVE/zM/2f6kA0D/4T+QPCkEePSpEOET/v8AANU8x9f7/wcAxzGYPjD83gGqDEcS/v8AAFU9OdX7/wcAmi9Y2erpLOnpJ0YAqC9263Yl/y5wAxgG4Cpz/wAAAAAAQFjZFhbUFukncQVY0sIbzyICKA382fqIMS8BzCWW+Tsz')
  };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), hip = new THREE.Vector3();
  // Both Ranger bow assets have a separate string. Clone only that small
  // geometry for the local player so allies and cached weapons stay untouched.
  const bowRigs = new WeakMap();
  const arrowAxis = new THREE.Vector3(0,0,1);
  const bowTurn = new THREE.Quaternion().setFromAxisAngle(arrowAxis,-Math.PI/2);
  const anchor = new THREE.Vector3();
  function bindBow(p, template) {
    const holder = p.handLeftBone?.children.find(o=>/^Bow_/.test(o.userData?.weaponId));
    if (!holder || !p.handRightBone) return null;
    if (bowRigs.has(holder)) return bowRigs.get(holder);
    const rig = { holder, base:holder.quaternion.clone(), strings:[] };
    holder.traverse(o=>{
      const pos = o.geometry?.attributes?.position;
      if (!pos || !o.isMesh) return;
      // Only indices used by this primitive. Some GLB material groups share accessors.
      const indices = o.geometry.index?.array, vertices = [];
      for (let i=0;i<pos.count;i++) {
        if (Math.abs(pos.getY(i)) < .001 && pos.getX(i) > .95 && (!indices || indices.includes(i))) vertices.push(i);
      }
      if (!vertices.length) return;
      o.geometry = o.geometry.clone();
      rig.strings.push({o,vertices,rest:pos,attr:o.geometry.attributes.position});
    });
    if (template) {
      rig.arrow = template.clone();
      rig.arrow.scale.setScalar(T.drawLength/(template.userData.rawMaxDim || 2.73));
      rig.arrow.visible = false;
      holder.add(rig.arrow);
    }
    bowRigs.set(holder,rig);
    return rig;
  }

  function drawBow(rig,p,weight,draw) {
    const {holder,base,strings,arrow} = rig;
    holder.quaternion.copy(base).slerp(qa.copy(bowTurn).multiply(base),weight);
    if (arrow) arrow.visible = draw > .3;
    for (const {o,vertices,rest,attr} of strings) {
      if (draw > 0) {
        anchor.set(0,.055,0);
        p.handRightBone.localToWorld(anchor);
        o.worldToLocal(anchor);
      } else anchor.set(0,0,0);
      for (const i of vertices) {
        const x = rest.getX(i);
        attr.setXYZ(i, x+(anchor.x-1.035)*draw, rest.getY(i)+anchor.y*draw, rest.getZ(i)+anchor.z*draw);
      }
      attr.needsUpdate = true;
      if (arrow?.visible) {
        anchor.lerp(_v.set(1.035,0,0),1-draw);
        o.localToWorld(anchor);
        holder.worldToLocal(anchor);
        arrow.position.copy(anchor);
        // Arrow.glb has its red fletching at the origin and the steel point at +Z.
        arrow.quaternion.setFromUnitVectors(arrowAxis,anchor.normalize().negate());
      }
    }
  }
  function restoreBody(v) {
    if (!v?.applied) return;
    v.applied = false;
    for (const channel of v.rig) channel.bone.quaternion.copy(channel.base);
    v.rig[0].bone.position.copy(v.hip);
    if (v.knife) v.knife.visible = v.visible;
  }
  // Blend from the live mixer pose, never from our previous overlay.
  function sampleBody(v, p, keys, frame, weight, game, layer = false) {
    if (!p.glbNode || weight <= 0) return false;
    if (v.model !== p.glbNode) {
      v.model = p.glbNode;
      v.rig = vaultBones.map(name => ({bone:v.model.getObjectByName(name),base:new THREE.Quaternion()}));
      if (v.rig.some(r=>!r.bone)) { v.rig = null; return false; }
      v.hip = new THREE.Vector3();
      if (keys === vaultKeys) {
        v.bow = bindBow(p,game.modelCache?.weapon_Arrow);
        v.knife = p.handRightBone?.children.find(c=>c.userData?.isAttachedWeapon);
      }
    }
    if (!v.rig) return false;
    let j = 1;
    while (j < keys.length-1 && frame > keys[j][0]) j++;
    const a = keys[j-1], b = keys[j], t = clamp((frame-a[0])/(b[0]-a[0]),0,1);
    const pelvis = v.rig[0].bone;
    if (!layer) v.hip.copy(pelvis.position);
    pelvis.position.lerp(hip.fromArray(a,1).lerp(_v.fromArray(b,1),t),weight);
    for (let i=0; i<v.rig.length; i++) {
      const {bone,base} = v.rig[i], start = 4+i*4;
      if (!layer) base.copy(bone.quaternion);
      qa.fromArray(a,start).slerp(qb.fromArray(b,start),t);
      bone.quaternion.slerp(qa,weight);
    }
    v.applied = true;
    return true;
  }

  function poseVault(v, p, game, dt) {
    // Keep jump and landing on the physics clock. The archery poses between
    // them advance on actual draws so a missed input never fires a phantom arrow.
    const shot = game._blDraw;
    const draw = shot?.bow ? ease(1-(shot.delay-dt)/(shot.rise ? T.vaultLoad : T.nock)) : 0;
    const phase = clamp(50*(1-p.vy/T.vaultVy),0,100);
    let frame;
    if (!v.fired) frame = -14*(1-Math.min(1,(v.age+dt)/T.vaultLoad));
    else if (p.grounded) frame = 100+24*v.landed/T.vaultLand;
    else {
      const mark = T.airFrames.ranger[v.beat];
      if (shot?.bow && shot.order && v.beat) {
        frame = v.from+(mark-v.from)*clamp(1-(shot.delay-dt)/T.nock,0,1);
      } else frame = Math.min(T.airRest.ranger[v.beat],mark+100*(v.since+=dt));
      // Blend the *poses* on a late landing below, never fast-forward through
      // unfired shots. Movement here is independent of attack speed.
    }
    v.frame = frame;
    const weight = ease((frame+14)/10)*ease((124-frame)/14);
    if (!sampleBody(v,p,vaultKeys,frame,weight,game)) return;
    if (v.fired && !p.grounded && phase>78) {
      const blend = ease((phase-78)/22);
      // The landing keys carry the feet through extension and compression.
      sampleBody(v,p,vaultKeys,Math.max(80,phase),blend,game,true);
    }
    if (v.bow) drawBow(v.bow,p,weight,draw*weight);
    if (v.knife) { v.visible = v.knife.visible; v.knife.visible = false; }
  }

  const RANGED = { ranger: 1, arcanist: 1 };
  Object.assign(stats, { rangedCasts:0, rangedHits:0, forks:0, vaults:0, skyfalls:0, wells:0, collapses:0 });
  const MELEE = { vanguard: 1, berserker: 1 };
  const now = () => performance.now();
  // callout priority: 6 = must see, 1 = flavour (throttled hard)
  const CALL = [
    [/^COUNTER/, 6], [/^BREAK!/, 5], [/^CAST BROKEN/, 5], [/^SPIKE!/, 4], [/^LAUNCH!/, 4], [/^INTERRUPTED/, 4],
    [/^BOUNCE!/, 3], [/^BOWLED!/, 3], [/^SKY JUGGLE ×/, 2],
    [/^(SKY JUGGLE!|CRITICAL RIPOSTE|RIPOSTE|DOWN ATTACK|SLAMMED|SLAMMED!)/, 1]
  ];
  // hide cards that pop up mid-fight (level rewards etc.); they fade back in when the fight is over
  const css = document.createElement('style');
  css.textContent = 'body.cr-fight .cr-eng-card,body.cr-fight #cr-lvl-card{opacity:0!important;pointer-events:none!important}.cr-eng-card,#cr-lvl-card{transition:opacity .35s}';
  // Avoid repainting large shadow masks for each interpolated blur radius.
  // The hotbar keeps its frosted glass, outline, CD sweep and class colours.
  css.textContent += `
    body:not(.touch-ui) #skill-bar .skill-slot {transition:transform .18s var(--ui-ease)!important}
    #dir-moves .mv {position:relative}
    /* Animate the intensity of a fixed edge glow instead of blurring a
       full-viewport inset shadow every frame when HP falls below 28%. */
    body #screen-fx,body #screen-fx.low-hp,body #screen-fx.synergy-flash {
      box-shadow:none;animation:none;transition:none}
    #screen-fx::before,#screen-fx::after {
      content:'';position:absolute;inset:0;opacity:0;pointer-events:none;
      --edge:currentColor,transparent 112px;
      background:linear-gradient(to right,var(--edge)),linear-gradient(to left,var(--edge)),
                 linear-gradient(to top,var(--edge)),linear-gradient(to bottom,var(--edge));
      transition:opacity .25s ease}
    #screen-fx::before {color:rgba(255,20,50,.41)}
    #screen-fx::after {color:rgba(56,232,255,.38)}
    #screen-fx.low-hp::before {opacity:.74;animation:bl-danger 1s ease-in-out infinite alternate}
    #screen-fx.synergy-flash::after {opacity:1}
    @keyframes bl-danger {from {opacity:.48} to {opacity:1}}
    @media(prefers-reduced-motion:reduce){#screen-fx.low-hp::before {animation:none}}
    /* Set the text and ornament widths once. Expanding the letter spacing
       and blurring three large text shadows used to invalidate every frame. */
    #region-banner.play .rb-title {animation-name:bl-region!important}
    #region-banner.play .rb-rule {animation-name:bl-line!important;width:min(26vw,220px);transform:scaleX(0);transform-origin:right}
    #region-banner.play .rb-rule.r {transform-origin:left}
    @keyframes bl-region {from {opacity:0;transform:translateY(-4px) scale(1.14)} to {opacity:1;transform:none}}
    @keyframes bl-line {to {transform:scaleX(1)}}
    #style-rank .l,#style-rank .gauge i {will-change:transform}
    /* Keep the boss entrance and break pulse entirely on the compositor. */
    #epic-fx .lb {height:10.5vh!important;transition:transform .55s cubic-bezier(.2,.7,.2,1)!important}
    #epic-fx .lb.t {transform:translateY(-100%)}
    #epic-fx .lb.b {transform:translateY(100%)}
    body.epic-cine #epic-fx .lb {transform:none}
    #boss-hud #boss-cast .bc-break-badge {animation-name:bl-break}
    @keyframes bl-break {from {transform:scale(.98);opacity:.92} to {transform:scale(1.06);opacity:1}}
    #boss-hud #boss-cast,#boss-hud #boss-hp-fill,#boss-hud .bc-fill,
    #boss-hud .bc-break-badge,#dir-moves .mv,#skill-bar .ui-sweep,#skill-bar .ui-ring {will-change:transform}
    body #boss-hud {will-change:transform,opacity}
    /* Let the browser rasterize the real boss HUD under the startup veil.
       No boss labels, timers, combat state or visible class are fabricated. */
    #boss-hud.bl-prime:not(.visible) {visibility:visible!important;opacity:.004!important;
      transition:none!important;transform:translateZ(0)!important;pointer-events:none!important}
    #boss-hud.bl-prime:not(.visible) #boss-cast {display:block!important;opacity:1!important;transition:none!important;
      border-color:rgba(255,196,68,.82);box-shadow:0 6px 22px rgba(0,0,0,.68),0 0 16px rgba(255,178,48,.28)}
    .bl-prime-super {opacity:.004!important;will-change:transform,opacity}
    .bl-prime-super .ss-rot {transform:rotate(7deg) scale(1.05)}
    #boss-hud.bl-prime:not(.visible) .bc-break-badge {display:inline-flex!important}
    #boss-hud.bl-prime:not(.visible) .bc-fill {animation:bl-prime-fill .55s linear both}
    @keyframes bl-prime-fill {from {transform:scaleX(.01)} to {transform:scaleX(1)}}
    #boss-hud.bl-prime:not(.visible) #boss-hp-fill {transform:scaleX(.82)!important;transition:none!important}
    #boss-hud #boss-hp-fill {width:100%!important;transform-origin:0 50%;transition:transform .12s ease-out!important}
    #boss-hud #boss-cast {transition:opacity .16s ease,border-color .16s ease}
    @media(prefers-reduced-motion:reduce){
      #boss-hud #boss-hp-fill,#boss-hud #boss-cast,body:not(.touch-ui) #skill-bar .skill-slot {transition:none!important}
    }`;
  document.head.appendChild(css);
  // Match the blue charge halo with concentric strokes. The parent owns
  // the dash offset so the hot loop still makes just one style update.
  GP.blChargeRing=function(fg){
    const holder=document.createElementNS(fg.namespaceURI,'g');
    holder.setAttribute('stroke-dashoffset',fg.getAttribute('stroke-dashoffset'));
    fg.removeAttribute('stroke-dashoffset');
    fg.style.filter='none';
    fg.replaceWith(holder);
    for(const [width,opacity] of [[11,.042],[7,.09],[4,.18]]){
      const halo=fg.cloneNode(false);
      halo.style.cssText='filter:none;stroke-width:'+width+';opacity:'+opacity;
      holder.appendChild(halo);
    }
    holder.appendChild(fg);
    return holder;
  };

  // Loading can hide the entire HUD. Retry once at world entry if the
  // parent couldn't paint, including a returning character who skips Cove.
  function primeBossHud(game){
    const bar=game.ui?.bossHud;
    if(!bar?.querySelector?.('#boss-cast') || bar.classList.contains('visible'))return;
    const parent=bar.parentElement;
    if(parent?.checkVisibility && !parent.checkVisibility({opacityProperty:true,visibilityProperty:true}))return;
    game._blHudPrimed=true;
    bar.classList.add('bl-prime');
    // Let the first pulse finish. The visible selector always wins if a
    // boss engages in the meantime. Never await this from the load gate.
    setTimeout(()=>bar.classList.remove('bl-prime'),650);
  }

  GP.blBossHealth=function(fill,fraction){
    const scale=Math.max(0,Math.min(1,fraction));
    if(fill._blScale!==scale){
      fill._blScale=scale;
      fill.style.transform='scaleX('+scale+')';
    }
  };
  Object.assign(stats, { follows: 0, homes: 0, spikes: 0, bounces: 0, bowled: 0, splashed: 0, pinned: 0, finishers: 0, airHits: 0, maxAirChain: 0 });
  const range = (p, m) => Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
  // The beach opens on the plain controls; the full kit comes in with its first real fight (mmo_cove.js, mmo_bossopen.js).
  Object.defineProperty(ChronoRiftCoOpGame.prototype, '_cvLock', { configurable: true, get() { return this._cvS && !this._cvKit ? this._cvS : null; } });
  const live = m => m && !m.dead && m.hp > 0 && !m._noAim;
  // A duel boss (mmo_duel.js) can be launched like anyone else while its guard is broken.
  const fixed = m => m.isBoss && !m._open;
  const flying = m => ccSt(m) === 1 && !m.cc.slam && !fixed(m);
  const clamp = THREE.MathUtils.clamp;
  Object.assign(stats, { swings: 0, contacts: 0, airThirds: 0, maxReach: 0, closed: 0, cancelled: 0 });
  // Build these once per rig from the clips already bundled with the game.
  // The QM skeleton's death clip actually disassembles it. Keep its bones
  // together here. Each column is prone, brace, knee under hip, stand, settle.
  const rigClips = new WeakMap();
  const bones = {
    Torso: [-0.12, 0.24, 0.56, 0.18, 0], Neck: [0.03, 0.14, 0.12, -0.12, 0],
    Head: [-0.16, 0.21, 0.16, -0.08, 0],
    LUpperLeg: [0.12, 0.57, 0.84, 0.18, 0], RUpperLeg: [0, 0.16, 0.46, 0.22, 0],
    LDownLeg: [-0.1, -0.78, -1.07, -0.32, 0], RDownLeg: [0, -0.35, -0.78, -0.35, 0],
    Abdomen: [-0.08, 0.16, 0.29, 0.09, 0]
  };
  function reactionClips(actions) {
    const idle = actions.Idle_Loop?.getClip();
    if (!idle) return null;
    if (rigClips.has(idle)) return rigClips.get(idle);
    const source = actions.LayToIdle?.getClip();
    let wake, air;
    const pelvis = clip => clip.tracks.find(tr => tr.name === 'pelvis.position');
    if (source && pelvis(idle) && pelvis(source)) {
      // Shared ARPG skeleton, authored at hero scale. Retarget translations
      // to the smaller puglin's pelvis height. Never edit shared keyframes.
      const tracks = source.tracks.slice(), root = pelvis(source).clone();
      const ratio = pelvis(idle).values[2] / root.values[root.values.length - 1];
      for (let i = 0; i < root.values.length; i++) root.values[i] *= ratio;
      tracks[tracks.indexOf(pelvis(source))] = root;
      wake = new THREE.AnimationClip('BLWake', source.duration, tracks);
    } else {
      const stand = [], recoil = [];
      const axis = new THREE.Vector3(0,0,1), rest = new THREE.Quaternion(), delta = new THREE.Quaternion();
      for (const tr of idle.tracks) {
        if (!tr.name.endsWith('.quaternion')) continue;
        const name = tr.name.split('.')[0], keys = bones[name];
        if (!keys) continue;
        rest.fromArray(tr.values);
        const track = (times, angles) => {
          const values = [];
          for (const angle of angles) values.push(...delta.setFromAxisAngle(axis,angle).premultiply(rest).toArray());
          return new THREE.QuaternionKeyframeTrack(tr.name, times, values);
        };
        stand.push(track([0, 0.23, 0.56, 0.84, 1], keys));
        recoil.push(track([0, 0.07, 0.18, 0.34], [0, -keys[2] * 0.78, keys[2] * 0.21, 0]));
      }
      if (stand.length) {
        wake = new THREE.AnimationClip('BLWake', 1, stand);
        air = new THREE.AnimationClip('BLHit', 0.34, recoil);
      }
    }
    const result = { wake, air, prone: !!source && !!pelvis(idle) };
    rigClips.set(idle, result);
    return result;
  }

  // Local sword cuts and spell flourishes. One alpha-coloured, double-sided
  // strip batch. The dark silhouette is part of the stroke, not a screen filter.
  const inks = {
    vanguard:  [0x102537,0x285277,0x51a6cc,0xabe1ef,0xfff8e2],
    berserker: [0x47272a,0x993c2c,0xe36a36,0xffba63,0xffebc0],
    ranger:    [0x193d37,0x357665,0x56b492,0x9ce2ba,0xfff5cc],
    arcanist:  [0x251b40,0x7450aa,0xa387df,0xebcbff,0xfff9ff]
  };
  const strokeSteps=34, strokeBands=12, strokeMax=27;
  const cross=[0,.055,.075,.31,.35,.62,.66,.76,.79,.925,.97,1], tones=[0,0,1,1,2,2,3,3,4,4,0,0];
  function makeInk(scene) {
    const g=new THREE.BufferGeometry();
    const index=new Uint16Array(strokeMax*strokeSteps*(strokeBands-1)*6);
    let offset=0;
    const count=(strokeSteps+1)*strokeBands*strokeMax;
    const attr=n=>new THREE.BufferAttribute(new Float32Array(count*n),n).setUsage(THREE.DynamicDrawUsage);
    const xyz=attr(3),rgba=attr(4);
    for(let l=0;l<strokeMax;l++)for(let i=0;i<strokeSteps;i++)for(let j=0;j<strokeBands-1;j++){
      const a=(l*(strokeSteps+1)+i)*strokeBands+j,b=a+strokeBands;
      index[offset++]=a;index[offset++]=b;index[offset++]=a+1;
      index[offset++]=a+1;index[offset++]=b;index[offset++]=b+1;
    }
    g.setIndex(new THREE.BufferAttribute(index,1));g.setAttribute('position',xyz);g.setAttribute('color',rgba);
    const real=window.CR_VFXKIT?.FX?.ink;
    if(real){
      // where each vertex lies in its strip: along, across, lane. Written once.
      const uv=new Float32Array(count*3);
      for(let l=0,v=0;l<strokeMax;l++)for(let i=0;i<=strokeSteps;i++)for(let j=0;j<strokeBands;j++){uv[v++]=i/strokeSteps;uv[v++]=cross[j];uv[v++]=l;}
      g.setAttribute('aU',new THREE.BufferAttribute(uv,3));
    }
    const mat=real?new THREE.ShaderMaterial({...CR_VFXKIT.blend,uniforms:{uHue:{value:new THREE.Color(0x2fe08e)},uTime:{value:0}},
      vertexShader:real.vs,fragmentShader:real.fs,side:THREE.DoubleSide,transparent:true,depthWrite:false,fog:false})
      :new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,
      depthWrite:false,toneMapped:false,fog:false});
    const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.visible=false;
    mesh.name='Elemental brushwork';mesh.renderOrder=6;scene.add(mesh);
    const palettes={};
    for(const k in inks)palettes[k]=inks[k].map(c=>new THREE.Color(c).convertSRGBToLinear());
    return {mesh,xyz,rgba,palettes,active:[],spells:[],lanes:0};
  }

  // Position the leading edge at blade contact. The other lines follow it
  // with varying curvature, leaving negative space between the colours.
  function paintStroke(fx,e,u,lane){
    if(fx.lanes>=strokeMax)return;
    const {cls,slot}=e, red=cls==='berserker',arc=cls==='arcanist',bow=cls==='ranger';
    const ult=slot===5,skill=slot>=2,flourish=skill||e.fin;
    const secondary=lane===1, detail=lane>1, flip=e.flip*(secondary&&flourish?-1:1);
    const lead=Math.min(1,.57+.54*(1-(1-u)**3)),tail=Math.max(0,u*1.13-.145);
    const curlTip=lane>=4, water=cls==='vanguard';
    const start=curlTip?tail+(.19+.115*((lane+2)%5))*(lead-tail):detail?tail+(.055+.095*(lane%5))*(lead-tail):tail;
    const end=curlTip?Math.min(lead,start+.117*(lead-tail)):
      detail?Math.min(lead,start+(.14+.054*(lane%3))*(lead-tail)):lead-(secondary?.06:0);
    if(end<=start+.002)return;
    const alpha=T.inkOpacity*Math.min(1,(1-u)*2.25)*(detail?.84:secondary?.69:1);
    const rad=e.radius*(curlTip?.986:secondary?(flourish?.8:1.12):detail?(lane%2?.70-.036*lane:1.03+.033*lane):1);
    const width=e.width*(curlTip?(water?.27:red?.33:.17):detail?(lane%3?.11:.21):secondary?(flourish?.46:.16):1);
    const sweep=arc?3.95:bow?2.38:red?3.25:3.62;
    const side=lane%2?1:-1;
    const tilt=e.tilt+(curlTip?0:secondary&&flourish?(red?1.52:arc?1.05:.87):detail?side*(.055+.012*lane):0);
    const ct=Math.cos(tilt),st=Math.sin(tilt);
    const pal=fx.palettes[cls],xyz=fx.xyz,rgba=fx.rgba;
    const first=fx.lanes++*(strokeSteps+1)*strokeBands;
    for(let i=0;i<=strokeSteps;i++){
      const a=i/strokeSteps,v=start+(end-start)*a;
      // Short tips peel away from the stroke. Water turns back on itself,
      // flame tapers into a tongue, wind splits, and astral cuts form facets.
      const tip=curlTip?Math.sin(a*Math.PI)*(.055+.019*(lane%3)):0;
      const turn=water?tip-a*a*.32:red?-.23*(1-a):arc?-.11*Math.abs(2*a-1):-.19*(1-a);
      const angle=flip*((v-.54)*sweep+u*.64+(secondary?.24:0)+(curlTip?turn:0));
      const sn=Math.sin(angle),cs=Math.cos(angle);
      const wiggle=Math.sin(v*20+lane*3.2-u*3);
      const brush=Math.sin(v*39+lane*4-u*6);
      const tapered=Math.pow(Math.max(0,Math.sin(a*Math.PI)),detail?.88:.61);
      const rip=red?Math.max(0,brush)**3*.42:arc?.07*brush:.14*wiggle;
      const w=width*tapered*(.68+.52*a+rip)*(1-.58*u);
      const crest=Math.max(0,a-.61)*2.56;
      const roll=cls==='vanguard'?Math.sin(v*10-u*5)*.095+crest*crest*.19:
        red?.1*wiggle:arc?Math.sin(v*8)*.065:.035*brush;
      const fan = curlTip ? e.width*(lane%2?1:-1)*(water?.8*a+tip:red?1.28*(1-a):.92*(1-a)) : 0;
      const outer=rad*(.91+.11*v+.15*u)+roll*width +fan;
      const curl=red?Math.max(0,wiggle)**2*.22:bow?.12*Math.sin(v*13):.10*wiggle;
      for(let j=0;j<strokeBands;j++){
        const ix=first+i*strokeBands+j;
        // Shift adjacent colour stops together to keep the painted bands crisp.
        const split=(j===3||j===4)?1:(j===5||j===6)?.64:(j===7||j===8)?.38:0;
        const k=cross[j]+split*(.098*brush+.088*wiggle);
        const r=outer-w*(1-k)*(1+.12*brush*(1-k));
        const sideways=sn*r*ct,forward=cs*r;
        const h=sn*r*st+(k-.5)*w*.76+curl*w+u*(red?.39:.16);
        xyz.setXYZ(ix,e.x+e.c*sideways+e.s*forward,e.y+h,e.z-e.s*sideways+e.c*forward);
        const accent=detail&&lane%3!==0;
        const color=pal[accent?(j<2?0:j>9?1:j<6?3:4):tones[j]];
        rgba.setXYZW(ix,color.r,color.g,color.b,alpha*(j===0?.64:1));
      }
    }
  }

  // A fading afterimage between the actual release point and the hit.
  // Use the same index buffer as the cuts, including the caster's jump height.
  function paintWake(fx,e,u,side) {
    const tail = u*1.7;
    if(tail>=1||fx.lanes>=strokeMax)return;
    const bow=e.cls==='ranger',pal=fx.palettes[e.cls];
    const first=fx.lanes++*(strokeSteps+1)*strokeBands;
    const o=e.from, alpha=(1-tail)*.92;
    for(let i=0;i<=strokeSteps;i++){
      const a=i/strokeSteps, t=tail+a*(1-tail);
      const pulse=Math.sin(t*(bow?6:11)-u*9);
      const amp=Math.sin(t*Math.PI)*(bow?.32:.48);
      const lift=amp*(side?pulse*.64:.23);
      const spread=side*amp*(.52+.23*pulse);
      const w=(side?.048:bow?.088:.128)*Math.sin(a*Math.PI)*(1+.28*pulse);
      const x=o.x+(e.x-o.x)*t+e.c*spread, z=o.z+(e.z-o.z)*t-e.s*spread;
      const y=o.y+(e.y-o.y)*t+lift;
      for(let j=0;j<strokeBands;j++){
        const k=cross[j]-.5,ix=first+i*strokeBands+j;
        const col=pal[j<2||j>9?0:j<5?2:4];
        fx.xyz.setXYZ(ix,x+e.c*w*k,y+w*k,z-e.s*w*k);
        fx.rgba.setXYZW(ix,col.r,col.g,col.b,alpha);
      }
    }
  }

  function inkCut(game,p,slot,hit){
    if(!T.ink||!game.scene?.add||game._cvLock||game.cutsceneActive||!game.isInWorld||!inks[p.classId])return;
    const cls=p.classId,bow=cls==='ranger',arc=cls==='arcanist',red=cls==='berserker';
    const ranged=bow||arc,fin=!!(hit&&(hit.index===2||hit.beat===3||hit.order===2));
    // The rig already traces both blades during the juggle. Don't draw a
    // second swing, or leave an arc suspended after the downward strike.
    if(game.fxSwing&&!ranged)return; // mmo_slashfx draws the blade's path
    const air=!!(hit?.air||hit?.beat||hit?.order||p.pos.y>.35||hit?.m?.cc?.y>.35);
    if(air && (!ranged || !hit))return;
    const ult=slot===5,special=slot>=2;
    const fx=game._blInk||(game._blInk=makeInk(game.scene));
    if(fx.active.length===3)fx.active.shift();
    const from=hit?.from;
    const yaw=from?Math.atan2(hit.m.pos.x-from.x,hit.m.pos.z-from.z):p.yaw||0;
    const s=Math.sin(yaw),c=Math.cos(yaw);
    const focus=hit&&ranged?hit.m?.pos:null;
    const anchor=focus||p.pos;
    const size=air?.74:ult?1.35:special?1.09:1;
    const radius=focus&&ranged&&!special?(arc?1.36:1.21):red?2.05:1.85;
    const index=hit?(hit.beat||hit.order||hit.index+1):slot;
    const flip=index%2?1:-1;
    const y=hit&&ranged?Math.min(2.35,(hit.m.desiredHeight||1.6)*.52)+(hit.m.cc?.y||0):
      p.pos.y+1.03;
    // The terrain vertex hook displaces each point at its world XZ. Keep Y logical.
    const tilt=(arc?.83:bow?.59:red?.63:.43)*(flip>0?1:-.69);
    const width=T.inkWidth*(ranged?.385:red?.57:.51)*(air?.55:ult?1.28:special?1.16:fin?1.08:.69);
    const lanes=air?1:ult?8:special?6:fin?6:2;
    const back=from?Math.min(1.03,range(p,hit.m)*.48):0;
    fx.active.push({cls,slot,p,from,x:anchor.x-s*back,y,z:anchor.z-c*back,c,s,fin,flip,tilt,
      radius:radius*size,width,lanes,t:0,dur:air?T.inkAirTime:ult?.35:special?.25:fin?.20:.15});
    if(ult){
      const target=anchor.clone();target.y=y;
      const cols=inks[cls];
      game.vfxSparks?.(target,10,{dir:_up,cone:.21,cols:[cols[2],cols[4]],speed:[3,10],
        life:[.09,.29],width:.022,grav:-15});
    }
  }
  // One batch with the basic hits. The blade tips and rain follow live
  // projectiles, so a hit, a wall, or a despawn also ends the matching trail.
  function rangedHero(g,p){
    return T.ink && T.rangedCues && p && p===g.player && RANGED[p.classId] &&
      !p.dead && g.scene?.add && g.isInWorld && !g._cvLock && !g.cutsceneActive;
  }
  function spellStroke(g,p,slot,from,aim){
    const fx=g._blInk||(g._blInk=makeInk(g.scene)),bow=p.classId==='ranger';
    const lite=g._ultraLow || g.gfxQuality==='low' || g.isSuperLite?.();
    const end=slot===3?(bow&&p.leapTimer>0?p.leapEnd:p.pos):aim||from;
    const dur=slot===2?(bow?.52:.58):slot===3?(bow?.43:.32):slot===4?(bow?1.22:.62):.39;
    const air=from.y>.25;
    if(fx.spells.length===3)fx.spells.shift();
    g.realSpell?.(p,slot,from,aim);
    fx.spells.push({p,slot,bow,t:0,dur,lite,air,from:from.clone(),end:end.clone(),yaw:p.yaw});
  }

  // A shaded edge on either side of a pale core stays legible against both
  // grass and dark stone. No light, sprite, material or timer per strand.
  function strand(fx,e,u,k,n,pr){
    if(fx.lanes>=strokeMax)return;
    const {from,end,bow,slot,air}=e,colors=fx.palettes[e.p.classId];
    const {xyz,rgba}=fx;
    let v=fx.lanes++*(strokeSteps+1)*strokeBands;
    const side=k%2?-1:1,phase=e.yaw+k*6.283185/n;
    const a=slot===3&&bow&&e.p.leapTimer>0?e.p.pos:end;
    const dx=a.x-from.x,dz=a.z-from.z;
    const mag=Math.hypot(dx,dz)||1;
    const fade=pr?1:Math.min(1,(1-u)*3.6);
    const alpha=fade*T.spellOpacity*(air?.8:1);
    const head=pr?.mesh.position,dir=pr?.dir;
    const reach=pr?Math.min(pr.speed*e.t+1,slot===2?2.65:3.45):0;
    const width=T.spellWidth*(air ? .68 : 1)*(pr ? (slot===2 ? .15 : .14) : slot===3 ? .25 : .31);
    for(let i=0;i<=strokeSteps;i++){
      const f=i/strokeSteps,bend=4*f*(1-f);
      let x,y,z,sx=0,sy=1,sz=0;
      if(pr){
        const d=reach*(1-f);
        x=head.x-dir.x*d;y=head.y-dir.y*d;z=head.z-dir.z*d;
        if(slot===4){sx=.86;sy=0;sz=.66;}
        else {sx=dir.z*.65;sz=-dir.x*.65;y+=side*bend*.12;}
      } else if(slot===3){
        // Wind follows the vault. Two crossing folds connect the blink.
        const wave=side*(bow?.46:.69)*Math.sin(f*5.1-u*3)*bend;
        x=from.x+f*dx+wave*dz/mag;z=from.z+f*dz-wave*dx/mag;
        y=from.y+(a.y-from.y)*f+.91+(bow?.53:.16)*bend+side*.48*Math.cos(f*4.7-u*3);
        sx=side*dz/mag*.55;sz=-side*dx/mag*.55;
      } else {
        let th,r;
        if(slot===2&&bow){
          // The release is visible even if all seven knives hit point blank.
          th=e.yaw+(f-.5)*(1.5+u*.7);r=1.05+Math.min(1,u*2)*1.62;
          y=from.y+1.08+side*(.12+.45*(f-.5));
        } else if(slot===2){
          th=phase+4.5*u+f*2.65;r=.29+(1-u)*(4.08-2.25*f);
          y=.12+.86*f+u*.68;
        } else {
          const freeze=slot===4;
          th=phase+side*u*1.46+f*(freeze?2.9:1.83);
          r=.42+(freeze?6.78:3.18)*(1-(1-u)*(1-u));
          y=.135+(freeze?.16:.86)*bend*(1-u);
        }
        const s=Math.sin(th),c=Math.cos(th);
        x=end.x+r*s;z=end.z+r*c;
        sx=s;sz=c;sy=slot===4?.18:.68;
      }
      const wide=width*bend*(pr?(.21+1.45*f):1);
      for(let j=0;j<strokeBands;j++,v++){
        const d=(cross[j]-.5)*wide,col=colors[tones[j]];
        xyz.setXYZ(v,x+sx*d,y+sy*d,z+sz*d);
        rgba.setXYZW(v,col.r,col.g,col.b,j===0||j===strokeBands-1?0:alpha);
      }
    }
  }
  function tickSpells(g,fx,dt){
    for(let i=fx.spells.length-1;i>=0;i--){
      const e=fx.spells[i],u=e.t/e.dur;
      if(u>=1||!rangedHero(g,e.p)){fx.spells.splice(i,1);continue;}
      e.t+=dt;
      if(e.bow&&(e.slot===2||e.slot===4)){
        if(e.slot===2&&e.t<.26)strand(fx,e,e.t/.26,0,1);
        let count=0;
        const shots=g.projectiles;
        for(let j=0;shots && j<shots.length;j++){
          const pr=shots[j];
          if(pr.actor!==e.p||!pr.mesh||pr.life<=0)continue;
          if(e.slot===2?!pr.spinDagger:pr.splashRingColor!==0x2ee68a)continue;
          strand(fx,e,u,count++,1,pr);
          if(count>=(e.lite?4:8))break;
        }
      } else {
        const n=e.lite?2:e.slot===2||e.slot==='mv_break'?3:2;
        for(let k=0;k<n;k++)strand(fx,e,u,k,n);
      }
    }
  }
  function tickInk(g,dt){
    const fx=g._blInk;if(!fx||(!fx.mesh.visible&&!fx.active.length&&!fx.spells.length))return;
    if(!T.ink||!g.isInWorld||g._cvLock||g.cutsceneActive||g.player?.dead)fx.active.length=0;
    fx.lanes=0;
    for(let i=0;i<fx.active.length;){
      const e=fx.active[i],u=e.t/e.dur;
      if(e.p!==g.player||u>=1){fx.active.splice(i,1);continue}
      if(e.from){
        paintWake(fx,e,u,0);paintWake(fx,e,u,e.flip);
        if(e.fin)paintWake(fx,e,u,-e.flip);
      }
      for(let l=0;l<e.lanes;l++)paintStroke(fx,e,u,l);
      e.t+=dt;i++;
    }
    if(fx.spells.length)tickSpells(g,fx,dt);
    fx.mesh.visible=fx.lanes>0;
    if(!fx.lanes)return;
    if(fx.mesh.material.uniforms){
      const u=fx.mesh.material.uniforms;u.uTime.value=(u.uTime.value+dt)%60;
      u.uHue.value.setHex(CR_VFXKIT.FX.ink.hue[g.player.classId]||0xffa526);
    }
    fx.mesh.geometry.setDrawRange(0,fx.lanes*strokeSteps*(strokeBands-1)*6);
    for(const attr of [fx.xyz,fx.rgba]){
      attr.updateRange.count=fx.lanes*(strokeSteps+1)*strokeBands*attr.itemSize;
      attr.needsUpdate=true;
    }
  }

  // One reusable strip batch per game. Each stroke has a fine hot edge and
  // falls to black under additive blending. No lights, textures or timers.
  function edgeBatch(game){
    let fx = game._blEdges;
    if (!fx) {
      fx = game._blEdges = makeRiseFx(game.scene);
      fx.mesh.name = 'Aerial weapon trails';
      fx.ages = new Float32Array(fx.steps+1);
      fx.mesh.material.opacity = .85;
    }
    return fx;
  }
  function makeRiseFx(scene) {
    const steps = 24, lanes = 6, g = new THREE.BufferGeometry();
    const count = lanes*(steps+1)*3;
    const attr = () => new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
    const xyz = attr(), rgb = attr(), indices = [];
    for (let j=0; j<lanes; j++) for (let k=0; k<steps; k++) {
      const a = 3*(j*(steps+1)+k);
      indices.push(a,a+1,a+3,a+1,a+4,a+3,a+1,a+2,a+4,a+2,a+5,a+4);
    }
    g.setAttribute('position',xyz); g.setAttribute('color',rgb); g.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, toneMapped:false});
    const mesh = new THREE.Mesh(g,mat);
    mesh.name = 'Launcher trails'; mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
    return {mesh,xyz,rgb,steps,tint:new THREE.Color()};
  }

  // Trace the equipped edges in world space. One reusable indexed draw for
  // both axes, with a time-based tail so its length is stable across frame rates.
  function traceEdges(game, v, dt) {
    const {p,beat,time} = v;
    const axe = p.classId === 'berserker';
    const start = !axe && beat===2 ? -.18 : -.081;
    if (!beat || time<start || time>.124 || v.weight<.95 || !game.scene || !dt) return;
    const fx = edgeBatch(game);
    const {xyz,rgb,steps,tint,mesh,ages} = fx;
    const double = axe && v.last;
    const lanes = double ? 2 : 1;
    if (fx.action!==v || fx.beat!==beat || !fx.count) {
      const blade = side => side?.children.find(o=>o.visible && o.userData?.isAttachedWeapon);
      fx.action = v; fx.beat = beat; fx.count = 0;
      fx.primary = blade(axe && beat===2 ? p.handLeftBone : p.handRightBone);
      fx.offhand = double && blade(p.handLeftBone);
      tint.setHex(T.riseColor[p.classId]);
    }
    if (!fx.primary || (double && !fx.offhand)) return;
    const lifetime = T.edgeLife;
    const count = Math.min(steps,fx.count);
    for (let k=count;k>0;k--) ages[k]=ages[k-1]+dt;
    ages[0] = 0;
    fx.count = count+1;
    const amp = Math.min(1,(time-start)*32)*ease((.124-time)/.097);
    for (let lane=0;lane<lanes;lane++) {
      const blade = lane ? fx.offhand : fx.primary;
      blade.updateWorldMatrix(true,false);
      const offset = lane*(steps+1)*3, end = offset+count*3;
      xyz.array.copyWithin((offset+3)*3,offset*3,end*3);
      for (let i=0;i<3;i++) {
        const r = (axe ? .73 : 1.02)*(i===0 ? .68 : i===1 ? .969 : 1);
        _v.set(0,r,0).applyMatrix4(blade.matrixWorld);
        xyz.setXYZ(offset+i,_v.x,_v.y,_v.z);
      }
      for (let k=0; k<=steps; k++) {
        const a = offset+k*3;
        if (k>count) xyz.array.copyWithin(a*3,end*3,end*3+9);
        const f = k>count ? 0 : amp*ease(1-ages[k]/lifetime);
        rgb.setXYZ(a,0,0,0);
        rgb.setXYZ(a+1,f*tint.r*.61,f*tint.g*.61,f*tint.b*.61);
        rgb.setXYZ(a+2,f,f*(axe ? .61 : .89),f*(axe ? .32 : .71));
      }
    }
    xyz.needsUpdate = rgb.needsUpdate = true;
    mesh.geometry.setDrawRange(0,lanes*steps*12);
    mesh.visible = count>0;
  }

  function strokeRise(fx, p, m, color) {
    const {mesh,xyz,rgb,steps,tint} = fx;
    const arc = p.classId === 'arcanist', bow = p.classId === 'ranger', axe = p.classId === 'berserker';
    const lanes = arc ? 6 : axe ? 4 : 3;
    fx.t = 0;
    mesh.position.set(m.pos.x,.06,m.pos.z);
    mesh.rotation.y = p.yaw;
    tint.setHex(color);
    for (let j=0;j<lanes;j++) {
      const fine = j >= (arc ? 3 : axe ? 2 : 1);
      const side = j%2 ? -1 : 1;
      for (let k=0;k<=steps;k++) {
        const u = k/steps, mid = Math.sin(Math.PI*u), edge = Math.sqrt(mid);
        let x, y, z, nx, nz;
        if (arc || bow) {
          const a = (arc ? 2.9 : 1.35)*u + j*2*Math.PI/lanes;
          const radius = arc ? 1.82*(1-u)**2+.25+.1*mid : .12+.21*mid;
          nx = Math.cos(a); nz = Math.sin(a);
          x = nx*radius; z = nz*radius + (bow ? .68*(u-.17) : 0);
          y = u*(arc ? 3.55 : 3.25)*(fine ? .86 : 1);
        } else {
          const phase = u*2.74-.47;
          z = (Math.cos(phase)-.83)*(axe ? 1.4 : 1.28);
          x = (axe ? side : 1)*(u-.35)*(axe ? 1.55 : .92)+(fine ? .14*side : 0);
          y = (Math.sin(phase)+.46)*1.69 + .93*u*u;
          nx = axe ? side*.72 : .5; nz = .93;
          if (fine) { z += .16; y *= .9; }
        }
        const w = (fine ? .041 : arc ? .14 : bow ? .108 : .205)*mid;
        for (let l=0;l<3;l++) {
          const at = ((steps+1)*j+k)*3+l, pad = w*(l===0 ? -.78 : l===1 ? .10 : .22);
          xyz.setXYZ(at,x+nx*pad,y,z+nz*pad);
          const glow = l===1 ? edge*(fine ? .78 : 1.24) : 0;
          rgb.setXYZ(at,glow*(tint.r+.14),glow*(tint.g+.14),glow*(tint.b+.12));
        }
      }
    }
    xyz.needsUpdate = rgb.needsUpdate = true;
    mesh.geometry.setDrawRange(0,lanes*steps*12);
    mesh.scale.set(1,.34,1); mesh.material.opacity = .92; mesh.visible = true;
  }

  function family(m) {
    if (m._blFamily) return m._blFamily;
    const id = (m.typeKey || '') + '/' + (m.modelKey || '');
    return m._blFamily = /slime|ooze|greenblob|pinkblob|prickleblob/.test(id) ? 'slime' :
      /puglin|monster_imp|skeleton|restless_bones|bandit|big_orc|big_tribal|tm_(bones|raider|orc|warchief|cactus|yeti|yetiling|golem|goleling|frostmaw|cyclops|stalker|fiend|azhazel|imp|cryoimp|assassin|magus|shade)/.test(id) ? 'humanoid' :
      /rat|bat|wasp|cluckbeast|pecker|birb|wing|bird|bee/.test(id) || m.hover ? 'light' : 'beast';
  }
  const ease = value => { const v = clamp(value,0,1); return v*v*(3-2*v); };

  const orig = {
    dirMoveTarget: GP.dirMoveTarget, updateProjectilesAndVFX: GP.updateProjectilesAndVFX,
    updateEntityPose: GP.updateEntityPose,
    playEntityAnim: GP.playEntityAnim, dirMoveTry: GP.dirMoveTry, dirMovePlay: GP.dirMovePlay, playBasicVfx: GP.playBasicVfx,
    applyDamageToMonster: GP.applyDamageToMonster, useSkill: GP.useSkill,
    staggerMob: GP.staggerMob, initMMOWorld: GP.initMMOWorld, updateMobVisualsPost: GP.updateMobVisualsPost, updateMMOWorld: GP.updateMMOWorld,
    spawnFloatingText: GP.spawnFloatingText, ccFx: GP.ccFx,
    applyCameraShake: GP.applyCameraShake, ccApply: GP.ccApply, epicCallout: GP.epicCallout, showZoneBanner: GP.showZoneBanner, firstLevelMoment: GP.firstLevelMoment
  };

  Object.assign(GP, {
    // Assign pack roles once. The encounter owns HP for all enemy tiers.
    blScale(m) {
      m._blScaled = true;
      // Reserve one brute for this spawn group. Surviving packmates remember
      // the assignment even after the brute dies or gets launched out of camp.
      if (!m._blAssigned && !m.isBoss && !m.isElite && !m.ranged && !m.hover) {
        const group = this.monsters.filter(o => live(o) && !o.isBoss && !o.isElite &&
          (m.campId != null ? o.campId === m.campId : o.campId == null && range(m,o) <= T.packRadius));
        if (group.length >= T.bruteMinPack && !group.some(o => o._blAssigned)) {
          m._blBrute = true; m.name = '◆ ' + m.name;
        }
        for (const other of group) other._blAssigned = true;
      }
      if (m.isElite && !m.isBoss) m._blSlamCd = 0.8 + Math.random() * 0.8;
    },

    // which move a hit came from (projectiles land a little later)
    useSkill(slot, isRemoteOrAI, actor) {
      if (this._assetHold && !isRemoteOrAI && (!actor || actor===this.player)) return;
      const p = this.player;
      const local = !isRemoteOrAI && (!actor || actor === p) && p && typeof slot === 'number' && !this._cvLock;
      if (local) {
        if (T.links && !this._blCast && this.isSimHost()) {
          if (slot === 1 && this._blLink?.p === p) return;
          if (slot >= 2 && slot <= 5 && !this.blBlocked(true) &&
              (this._blStrike || this._blDraw || this._blApproach || this._blLift ||
               this._blVault || this.blInFight()) && this.blLinkWait(slot)) {
            if (p.cooldowns[slot] > T.pressBuffer || (slot === 5 && !(p.synergy >= 100))) return;
            this._blQueued = this._blBuffer = null;
            // An ultimate is never lost: pressed in the air or in the middle of a combo, it comes out on landing.
            this._blLink = {p, slot, left:slot === 5 ? T.ultWindow : T.linkWindow};
            return;
          }
        }
        if (slot === 1 && RANGED[p.classId] && this.isSimHost()) {
          if (this.blBlocked()) return;
          if (p.cooldowns[1] > 0) {
            const back = this.keys?.s || this.keys?.arrowdown;
            if (p.cooldowns[1] <= T.pressBuffer) this._blBuffer = {p, rise:!!back, left:T.pressBuffer};
            return;
          }
          this._blBuffer = null;
        }
        if (slot === 1 && !this._blCast && this.blComboPre()) return;
        if (slot !== 1 && this._blStrike) {
          if (!(p.cooldowns[slot] > 0)) this._blQueued = { p, skill: slot, left: T.pressBuffer };
          return;
        }
        if (!this._blCast && !(p.cooldowns?.[slot] > 0)) {
          this._blSlot = slot; this._blSlotAt = now();
          if (slot === 1) this._blCombo = (p.attackCombo || 0) % 3;
        }
      }
      const slam = local && ((slot === 2 && p.classId === 'vanguard') ||
        (slot === 3 && p.classId === 'berserker')) && this.blFractureHero(p);
      const cd0 = local && p.cooldowns ? p.cooldowns[slot] || 0 : 0;
      // The base Ranger passive grants hang time. A vault already owns the jump.
      const vault = local && this._blVault?.p === p && slot === 1;
      const budget = vault && p._hoverBudget;
      if (vault) p._hoverBudget = 0;
      let r;
      try {
        r = local && (this.blInFight() || this._blCast || slam || (slot>=2&&slot<=4&&rangedHero(this,p))) ?
          skillFx(this, orig.useSkill, arguments) : orig.useSkill.apply(this, arguments);
      } finally { if (vault) p._hoverBudget = budget; }
      if (local) {
        // pace: the style rank no longer speeds up the basic attack (fights were getting too fast to read)
        const cast = p.cooldowns && (p.cooldowns[slot] || 0) > cd0 + 0.001;
        if (cast && !T.styleHaste && slot === 1 && this.styleRank) {
          const asp = 1 - this.styleRank() * 0.03;
          if (asp > 0 && asp < 1) { p.cooldowns[1] /= asp; if (p.attackTimer > 0) p.attackTimer /= asp; }
        }
        // slower, weightier tempo
        if (cast && slot === 1) { p.cooldowns[1] *= T.swingSlow; if (p.attackTimer > 0) p.attackTimer *= T.swingSlow; }
        else if (cast && slot >= 2 && slot <= 4) p.cooldowns[slot] *= T.skillSlow;
        if (cast) {
          if (slot === 1 && this._blStrike?.air && p.classId === 'vanguard')
            p.cooldowns[1] = Math.min(p.cooldowns[1],T.swordAirGap);
          if (vault && this._blDraw?.lift?.bow && this._blDraw.order < T.volleyChain)
            p.cooldowns[1] = Math.min(p.cooldowns[1],T.volleyGap);
          const airSkill = T.links && slot === 2 && p.pos.y > .12 &&
            (this._blAirT > 0 || this._blVault || this._blLift);
          if (airSkill) this._blAirSkill = p;
          if (slot !== 1 && this._blRise && !airSkill) {
            restoreBody(this._blRise);
            this._blRise = this._blChase = null;
          }
          if (slot !== 1 && this._blVault && !airSkill) {
            this._blDraw = this._blBuffer = null;
            this.blStopVault();
          }
          if (slot >= 2 && slot <= 3 && MELEE[p.classId] && this.blInFight()) this._blSlamFx = 0.85;
          if (slot !== 1) this._blQueued = this._blApproach = null;
          if (slot >= 2 && slot <= 5) {
            this._blLink = this._blBuffer = null;
            this._blLinkGap = T.linkGap;
            const spell = rangedHero(this,p);
            if (slam || spell) castCue(this,p,slot);
            // Mobility and defensive casts already have authored tells.
            if (slot === 5 || (slot === 2 && !spell && !(T.vanguardFracture && p.classId === 'vanguard')))
              inkCut(this,p,slot,null);
          }
          this.blComboPost(slot);
        }
      }
      return r;
    },

    // Keep just the next intent. A held button cannot build up an attack backlog.
    blComboPre() {
      const p = this.player, k = this.keys || {};
      if (!MELEE[p.classId] || p._mount || p._swim || (this.isSimHost && !this.isSimHost())) return false;
      if (this.blBlocked()) return true;
      const rise = !!(k.s || k.arrowdown) && !(k.w || k.arrowup);
      if (this._blApproach) return true;
      // Preserve the explicit forward lunge when available, including its own cooldown.
      if (!this._blStrike && !rise && (k.w || k.arrowup) && this._moves && !this._moves.dash &&
          !(this._moves.cd.mv_lunge > 0) && this.dirMoveTry('mv_lunge')) {
        this._blQueued = null;
        return true;
      }
      const m = this.blTarget();
      if (!m) {
        // Still allow smashing barrels/chests out of combat.
        return !this.destructibles?.some(d => !d.dead && range(p, d) < T.reach);
      }
      this._blQueued = { m, p, rise, left: T.pressBuffer };
      this.blReady(0);
      return true;
    },

    // One pending input, never a macro. Finish the current hit/draw first.
    // Re-enter useSkill on release to retain mana, cooldown and synergy checks.
    blLinkWait(slot) {
      const p = this.player;
      return this._blStrike || this._blDraw || this._blApproach || this._moves?.dash ||
        p.leapTimer > 0 || this._blLinkGap > 0 || p.cooldowns[slot] > 0 ||
        (p.pos.y > .12 && (slot !== 2 || this._blAirSkill === p));
    },

    blTickLink(dt) {
      const p = this.player, q = this._blLink;
      if (this._blLinkGap > 0) this._blLinkGap -= dt;
      if (this._blAirSkill && (this._blAirSkill !== p || (p.grounded && p.pos.y <= .12))) this._blAirSkill = null;
      if (!q) return;
      if (!T.links || q.p !== p || !this.isSimHost() || (q.left -= dt) <= 0 ||
          (q.slot === 5 ? !(p.synergy >= 100) || p.dead || p.hp <= 0 || this.cutsceneActive || p._mount || p._swim : this.blBlocked(true))) {
        this._blLink = null;
        return;
      }
      if (q.slot === 5 && this.blBlocked(true)) return;       // a dodge or a flinch: right after it
      if (this.blLinkWait(q.slot)) return;
      this._blLink = null;
      this.useSkill(q.slot);
    },

    blBlocked(allowLeap = false) {
      const p = this.player;
      return !this.isInWorld || this._cvLock || this._assetHold || this.cutsceneActive || this.isAnyModalOpen ||
        !p || p.dead || p.hp <= 0 || p._mount || p._swim || this._roll || this._guardBrokenT > 0 ||
        p._flinchT > 0 || (!allowLeap && p.leapTimer > 0);
    },

    blTarget() {
      const p = this.player, last = this._blLast;
      if (live(last) && now() - last._blHitAt < T.homeWindow && this.monsters.includes(last) &&
          range(p, last) <= T.homeRange) return last;
      let best = null, dist = T.homeRange;
      for (const m of this.monsters) {
        if (!live(m)) continue;
        const d = range(p, m);
        if (d <= dist) { best = m; dist = d; }
      }
      return best;
    },

    blFace(m) {
      const p = this.player;
      p.yaw = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
      if (p.meshRoot) p.meshRoot.rotation.y = p.yaw;
    },

    blReady(dt) {
      const q = this._blQueued, p = this.player;
      if (!q) return;
      q.left -= dt;
      if (q.left < 0 || p !== q.p) { this._blQueued = null; return; }
      if (this._blStrike || this._blApproach || this._moves?.dash || p.cooldowns[q.skill || 1] > 0) return;
      this._blQueued = null;
      if (q.skill) { this.useSkill(q.skill); return; }
      if (!live(q.m) || !this.monsters.includes(q.m) || range(p, q.m) > T.homeRange) q.m = this.blTarget();
      if (!q.m) return;
      q.left = T.approachTime;
      q.home = range(p, q.m) > T.reach;
      if (q.home) {
        stats.homes++;
        if (p.grounded && !flying(q.m)) this.playEntityAnim(p, p.actions?.Sprint_Loop ? 'Sprint_Loop' : 'Jog_Fwd_Loop');
      }
      this._blApproach = q;
      this.blApproach(0);
    },

    // Follow the moving target each frame. Use normal collision rules, no dodge i-frames.
    blAdvance(m, distance) {
      const p = this.player, d = range(p, m);
      if (distance <= 0 || d <= T.stepMin) return;
      const x = p.pos.x, z = p.pos.z, k = Math.min(distance, d - T.stepMin) / d;
      const lim = crWLim();
      p.pos.x = clamp(x + (m.pos.x - x) * k, -lim, lim);
      p.pos.z = clamp(z + (m.pos.z - z) * k, -lim, lim);
      this.worldClampMove?.(p.pos, x, z);
      this.resolveObstacleCollisions?.(p.pos, 0.55);
      if (p.meshRoot) p.meshRoot.position.copy(p.pos);
    },

    blApproach(dt) {
      const q = this._blApproach, { p, m } = q;
      q.left -= dt;
      if (q.left < 0 || p !== this.player || !live(m) || !this.monsters.includes(m)) {
        this._blApproach = null; stats.cancelled++; return;
      }
      this.blFace(m);
      const air = flying(m), height = air ? m.cc.y : 0;
      // Even a low bounce can cross sword height during wind-up. Commit to
      // the jump on the rising side and carry the same press into contact.
      const rising = air && (height > 0.28 || m.cc.vy > 1);
      if (air && !q.jumped && ((p.grounded && rising) ||
          (p.pos.y < height - T.airReach && p.vy < height))) {
        q.jumped = true;
        p.vy = T.followVy; p.grounded = false; p.isJumping = true; p.jumpTimer = 0;
        this.playEntityAnim(p, 'Jump_Start', true);
        this._blAirT = T.followTime; this._blAirTarget = m;
        stats.follows++;
      }
      const d = range(p, m);
      if (d > T.reach || q.home) this.blAdvance(m, Math.min(dt * T.homeSpeed, d - T.pinDist));
      if (q.home && range(p, m) > T.catchDist && q.left > 0.1) return;
      if (q.jumped && air && p.pos.y < 0.25 && p.vy > 0) return;
      if (range(p, m) > T.reach || Math.abs(height - p.pos.y) > T.airReach || m.cc?.slam) return;
      if (p.cooldowns[1] > 0) return;
      if (q.home) stats.closed++;
      this._blApproach = null;
      this._blCast = q;
      try {
        if (q.rise && !air && this._moves && this.dirMoveTry('mv_rise')) return;
        this.useSkill(1);
      } finally { this._blCast = null; }
    },

    // mmo_moves reads held keys again inside useSkill. The queued intent owns this cast.
    dirMoveTry(id) {
      if (this._blCast && (id !== 'mv_rise' || !this._blCast.rise || flying(this._blCast.m))) return false;
      const p = this.player;
      if (id === 'mv_rise' && RANGED[p.classId] && !this._cvLock && this.isSimHost()) {
        if (!this._moves || this._moves.cd[id] > 0 || this.blBlocked()) return false;
        this.updateMouseWorld();
        this._blLauncher = this.blRangedTarget(p,true);
        if (!this._blLauncher) return false;
        try { return orig.dirMoveTry.apply(this, arguments); }
        finally { this._blLauncher = null; }
      }
      return orig.dirMoveTry.apply(this, arguments);
    },

    dirMovePlay(id, p, local) {
      if (local && id === 'mv_break' && (this.blFractureHero(p)||rangedHero(this,p))) castCue(this,p,id);
      if (local && id === 'mv_rise' && this._blLauncher) {
        this.blBeginShot(p,this._blLauncher,0,this.getWeaponStats().dmg,true);
        return;
      }
      if (!local || id !== 'mv_rise' || !this._blCast) return orig.dirMovePlay.apply(this, arguments);
      this.blFace(this._blCast.m);
      // A launcher resets the weapon sequence even out of a partial ground string.
      p.attackCombo = 0;
      p.cooldowns[1] = T.riseRecovery;
      p.attackTimer = 0.44; p._swingUntil = 0;
      // Keep the mixer underneath for fingers and a missing-rig fallback.
      this.playEntityAnim(p, 'Sword_Regular_C', true);
      this.audio?.playSwing(true);
      this.blStartHit(p, 0, this.getWeaponStats().dmg, true);
    },

    // The core already ran cooldown, audio, animation and skill hooks. Take ownership
    // before its radius test / 140ms callback, so there can only be one damage event.
    blBasicSwing(p, index, weapon) {
      if (!this._cvLock && p === this.player && RANGED[p.classId] && this.isSimHost()) {
        const target = this.blRangedTarget(p,false);
        if (!target) return false;
        this.blBeginShot(p,target,index,weapon.dmg,false);
        return true;
      }
      if (!this._blCast || this._blCast.p !== p) return false;
      this.blStartHit(p, index, weapon.dmg, false);
      return true;
    },

    // One accent per launcher, regardless of the number of targets.
    blRiseImpact(p,m) {
      if (!this.scene || !m?.pos) return;
      const cls = p.classId, arc = cls === 'arcanist';
      const color = T.riseColor[cls];
      const at = new THREE.Vector3(m.pos.x,Math.min(.92,(m.desiredHeight||1.4)*.45),m.pos.z);
      const fx = this._blRiseFx || (this._blRiseFx=makeRiseFx(this.scene));
      strokeRise(fx,p,m,color);
      this.hitStopTimer = Math.max(this.hitStopTimer||0,T.riseStop[cls]);
      this.vfxFlash?.(at,.84,color,0xfff4dc,.115);
      this.vfxSparks?.(at,11,{dir:_up,cone:.68,cols:[color,0xfff1d9],
        speed:[5.5,13],life:[.14,.31],grav:-14,width:.021});
      at.y = .055;
      if (arc) this.vfxRune?.(at,1.68,color,0xe3caff,.42);
      else this.vfxGroundRing?.(at,.1,cls==='berserker' ? 1.95 : 1.2,color,0xffefcd,.17);
      this.vfxLight?.(at,3.4,color,.48,.15,.8);
      if (this.audio?.buffers?.p3_lift) this.audio.playSample('p3_lift', cls === 'berserker' ? .86 : arc ? 1.16 : 1, .28);
      else this.audio?.playSample?.('sfx_impact',cls==='berserker' ? .68 : arc ? 1.28 : .91,.26);
    },

    blTickRiseFx(dt) {
      const fx = this._blRiseFx;
      if (!fx?.mesh.visible) return;
      const u = (fx.t+=dt)/T.riseFxTime;
      if (u>=1 || this._cvLock || this.cutsceneActive || !this.isInWorld) {
        fx.mesh.visible = false; return;
      }
      fx.mesh.scale.y = .34+.66*ease(u*1.7);
      fx.mesh.position.y = .06+u*u*.89;
      fx.mesh.material.opacity = .92*(1-ease((u-.23)/.77));
    },

    // Each accepted attack opens just one segment of a continuous Blender
    // action. Keep its previous sampled pose if the player chains on time.
    blStartRise(p, wind, beat = 0) {
      const keys = riseKeys[p.classId], marks = T.airFrames[p.classId];
      if (!keys || !marks) return;
      const contact = marks[beat], last = beat === marks.length-1;
      let v = this._blRise;
      const link = beat && v?.p === p && v.keys === keys && v.beat === beat-1;
      if (!link) {
        restoreBody(v);
        this._blRise = v = {p,keys};
      }
      const from = link ? v.frame : beat ? Math.max(marks[beat-1]+6,contact-100*wind) : keys[0][0];
      // Stop at the next anticipation, before any turn or downswing begins.
      const limit = last ? keys[keys.length-1][0] : T.airRest[p.classId][beat];
      Object.assign(v,{beat,wind,time:-wind,contact,from,frame:from,limit,last,entry:link?v.weight:0});
    },

    blPoseRise(v, dt) {
      const {p,keys,wind,contact,from,limit,last} = v;
      if (this.blBlocked() || keys !== riseKeys[p.classId]) { this._blRise = null; return; }
      const next = v.time + dt;
      const release = p.classId === 'arcanist';
      // Match blTickAttack's half-tick tolerance. Projectiles wait for the full cast.
      v.time = v.time < 0 && next >= (release ? 0 : -dt*.5-1e-7) ? 0 : next;
      const u = Math.min(1,1+v.time/wind);
      v.frame = u < 1 ? from+(contact-from)*u : Math.min(limit,contact+v.time*100);
      const fade = last ? (limit-v.frame)/14 : (T.airRecovery-v.time)/.14;
      v.weight = (v.entry+(1-v.entry)*ease(u*2.5))*ease(fade);
      if (fade <= 0) { this._blRise = null; return; }
      if (sampleBody(v,p,keys,v.frame,v.weight,this) && !release) traceEdges(this,v,dt);
    },

    // The victim leaves first. A short delay lets the rising cut complete
    // before pushing off, then the existing air control takes over.
    blChase(dt) {
      const q = this._blChase;
      if (!q) return;
      const {p,m} = q;
      if (p !== this.player || this.blBlocked() || !live(m) || !flying(m) ||
          !this.monsters.includes(m) || range(p,m) > T.reach+.5) {
        this._blChase = null; return;
      }
      if ((q.left -= dt) > 0) return;
      this._blChase = null;
      this._blAirT = T.followTime; this._blAirTarget = m;
      p.vy = T.followVy; p.grounded = false; p.isJumping = true; p.jumpTimer = 0;
      stats.follows++;
    },

    blStartHit(p, index, dmg, rise) {
      const m = this._blCast.m, air = flying(m), fin = index === 2;
      this.blFace(m);
      if (fin && p.classId === 'vanguard') p.attackTimer = Math.max(p.attackTimer, 0.44);
      // The victim owns the airborne chain. The ground ABC index can be
      // out of phase when switching targets or picking up a rebound.
      const beats = T.airFrames[p.classId];
      const chain = m.cc?.blChain || 0, pattern = T.airPattern;
      const beat = !air || rise ? 0 : pattern && MELEE[p.classId] ? pattern[Math.min(chain,pattern.length-1)] : Math.min(chain+1,beats.length-1);
      const action = !air && !rise ? p.actions?.['Sword_Regular_' + 'ABC'[index]] : null;
      const airRates = p.classId === 'berserker' ? T.axeAirSpeed : T.airSpeed;
      const rate = rise ? 1 : (air ? airRates : T.groundSpeed)[index];
      const special = p.classId === 'vanguard' && (beat===2 ? T.turnWind : beat===3 ? T.plungeWind : 0);
      const at = rise ? T.riseWind[p.classId] : special ? special*rate : T.contact[index];
      const delay = at/rate;
      // The standard wall-clock ribbon would paint a second, full-width
      // fan over the blade. Only the local airborne swing has a traced edge.
      if (beat) p._swingUntil = 0;
      if (rise || beat) this.blStartRise(p,delay,beat);
      else if (this._blRise) { restoreBody(this._blRise); this._blRise = null; }
      action?.setEffectiveTimeScale(rate);
      this._blStrike = { p, m, index, dmg, air, rise, beat, action, at, rate, delay, t: 0,
        step: Math.max(0, Math.min(range(p, m) - T.stepMin, Math.max(T.step, range(p, m) - (rise ? T.riseStep : T.pinDist)))) };
      this._blFightAt = now();
      stats.swings++;
    },

    playEntityAnim(ent, name) {
      if (ent === this.player && this._blApproach?.home && name === this.getEntityIdleAnim(ent) && !ent.dead) return;
      // The default jump loop normally replaces a sword clip at the apex.
      if (ent === this.player && !this._cvLock && !this.cutsceneActive && (name === 'Jump_Loop' || name === 'Jump_Land') &&
          (this._blStrike || (this._blAirT > 0 && ent.attackTimer > 0.08))) return;
      return orig.playEntityAnim.apply(this, arguments);
    },

    playBasicVfx(ent, index, local) {
      if (local && (this._blCast || this._blDraw)) return; // the blade arc and sparks belong at contact
      return orig.playBasicVfx.apply(this, arguments);
    },

    blTickAttack(dt) {
      if (!(this._blStrike || this._blQueued || this._blApproach || this._blAirT > 0)) return;
      if (this.blBlocked()) {
        this._blAirT = 0;
        this._blChase = null;
        this._blStrike = this._blQueued = this._blApproach = this._blAirTarget = null;
        return;
      }
      const hit = this._blStrike;
      if (hit) {
        const { p, m } = hit;
        if (p !== this.player || !live(m) || !this.monsters.includes(m)) {
          this._blStrike = null; stats.cancelled++;
        } else {
          this.blFace(m);
          const u = hit.t/hit.delay, next = Math.min(1,(hit.t+dt)/hit.delay);
          const step = hit.step * (hit.rise ? ease((next-.22)/.78)-ease((u-.22)/.78) : Math.max(0,next-u));
          this.blAdvance(m, Math.max(step, Math.min(range(p, m) - T.reach, dt * T.homeSpeed)));
          hit.t += dt;
          const tracking = hit.action && p.activeAction === hit.action;
          const clock = tracking ? hit.action.time : hit.t * hit.rate;
          if (clock >= hit.at - dt * hit.rate * 0.5 - 1e-7 || hit.t >= hit.delay + T.swingGrace) {
            this._blStrike = null;
            if (range(p, m) <= T.reach && Math.abs((m.cc?.y || 0) - p.pos.y) <= T.airReach && !m.cc?.slam)
              this.blConnect(hit);
            else stats.cancelled++;
          }
        }
      }
      if (this._blApproach) this.blApproach(dt);
      this.blReady(dt);
    },

    blConnect(hit) {
      const { p, m, index, dmg, rise } = hit, fin = index === 2;
      const axe = p.classId === 'berserker', heavy = axe || fin;
      const crush = axe && hit.air && (m.cc?.blChain || 0) + 1 >= T.axeSpike;
      const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      const point = p.pos.clone().addScaledVector(fwd, T.pinDist);
      const color = axe ? 0xe59268 : 0xe4c995;
      stats.maxReach = Math.max(stats.maxReach, range(p, m));
      const was = m.hp;
      this._blContact = hit;
      try {
        // Test the current horizontal facing and separate CC height. A shared root's
        // visual bob / lift must never turn a grounded enemy into a missed target.
        if (rise) {
          this.damageEnemiesInCone(p.pos, fwd, 4.2, 0.25, Math.round(dmg * T.riseDamage), false, p);
          this.ccArea(point, 3.2, 'launch', {vy:T.riseSpeed[p.classId],blRise:true}, p);
          if (live(m) && flying(m)) {
            stats.launches++;
            this._blChase = { p, m, left:T.chaseDelay[p.classId] };
          }
        } else if (fin && !axe) {
          for (const o of this.monsters) {
            if (!live(o) || Math.hypot(point.x - o.pos.x, point.z - o.pos.z) > 4.4 + (o.isBoss ? 1.2 : 0.4)) continue;
            if (!o.isBoss) o.stunTimer = Math.max(o.stunTimer || 0, o.isElite ? .2 : .75);
            this.applyDamageToMonster(o, Math.round(dmg * T.meleeFinisher), true, p);
          }
        } else {
          this.damageEnemiesInCone(p.pos, fwd, axe ? 4 : 3.8, axe ? 0.30 : 0.38, Math.round(dmg * (crush ? T.axeFinisher : axe ? 1.2 : 1)), axe, p);
        }
        if (axe && !rise && p.frenzyTimer > 0) {
          // Splash is bonus damage, never a second pin, launch or juggle tick.
          this._blInternal = true;
          try { this.damageEnemiesInRadius(point, 4, Math.round(dmg * 0.30), false, p); }
          finally { this._blInternal = false; }
        }
      } finally { this._blContact = null; }
      // Resolve the dive after the whole cleave. Otherwise a secondary stall
      // can kick the hero back up after the primary hit has started the dive.
      // A lethal blade contact skips crowd control but the hero must still
      // finish her dive and land instead of hanging over a defeated target.
      const lethalFinish = hit.landed && !live(m) && hit.beat === T.airFrames[p.classId].length-1;
      if (lethalFinish && !hit.counted) {
        stats.airHits++;
        stats.maxAirChain = Math.max(stats.maxAirChain,hit.beat);
      }
      if (hit.spiked || lethalFinish) {
        p.vy = -(axe ? T.axeDrop : T.airSpikeSpeed);
        this._blAirT = 0;
        // Finish the lifted pack together. Leaving the Vanguard's other
        // targets hovering caused the next basic to jump back into the air.
        for (const o of this.monsters) {
          if (o === m || !live(o) || !flying(o) || o.cc.blFollow !== m.id) continue;
          if (axe ? range(m,o) > T.axeRadius :
              o.isElite || Math.hypot(o.pos.x-point.x,o.pos.z-point.z)>4.8 || Math.abs(o.cc.y-p.pos.y)>T.airReach) continue;
          if (this.ccApply(o,'slam',{},p)) {
            o.cc.blQuietFall = true;
            this.blArmImpact(o,hit);
            stats.spikes++;
          }
        }
      }
      if (m.dead || m.hp < was || hit.landed) {
        if (!rise) inkCut(this,p,1,hit);
        stats.contacts++;
        if (fin && hit.air) stats.airThirds++;
      }
      this._blLast = live(m) ? m : null;
      if (rise) {
        if (hit.landed || m.dead || flying(m)) this.blRiseImpact(p,m);
        return;
      }
      point.y += 0.92;
      if (hit.beat && this._blEdges?.primary && this._blEdges.beat===hit.beat) {
        point.copy(m.pos);
        point.y = (m.cc?.y || 0) + Math.min(1.28,(m.desiredHeight || 1.8)*.61);
        if (hit.spiked) {
          this.vfxFlash?.(point,.84,color,0xffefce,.098);
          if (this.audio?.buffers?.p3_spike) this.audio.playSample('p3_spike', axe ? .9 : 1, .31);
          else this.audio?.playSample?.('sfx_impact',axe ? .6 : .79,.24);
        }
      } else if (!T.ink) this.vfxArc?.(point, p.yaw, heavy ? 1.6 : 1.35, color, 0xfff3d4,
        { tilt: crush ? -1.46 : rise ? 1.35 : index === 1 ? -0.42 : 0.34, arc: 2.1, r0: 0.87, dur: 0.16, dir: index === 1 ? -1 : 1 });
      this.vfxSparks?.(point, heavy ? 8 : 5, { dir: fwd, cone: 0.28, cols: [color, 0xfff4d9],
        speed: [3, 7], life: [0.09, 0.21], grav: -8, width: 0.024 });
    },

    // Aim at the cursor first. Follow the lifted target through its arc unless
    // the player turns away. Ordinary free-aim shots still work outside the cone.
    blRangedTarget(p, launcher) {
      const aim = this.mouseWorld, active = this._blLift;
      const ax = aim ? aim.x - p.pos.x : 0, az = aim ? aim.z - p.pos.z : 0;
      const len = Math.hypot(ax, az), ux = len > .2 ? ax / len : Math.sin(p.yaw);
      const uz = len > .2 ? az / len : Math.cos(p.yaw);
      let best = null, score = Infinity;
      for (const m of this.monsters) {
        if (!live(m) || m.cc?.slam) continue;
        const d = range(p, m);
        if (d > T.rangedReach) continue;
        const dot = ((m.pos.x - p.pos.x) * ux + (m.pos.z - p.pos.z) * uz) / (d || 1);
        // At point-blank range facing can flip while the lifted enemy
        // passes overhead. Keep the finisher on the target under the cursor.
        if (active?.p === p && active.lead === m && (dot > T.lockDot ||
            (aim && Math.hypot(aim.x-m.pos.x,aim.z-m.pos.z) < T.shotRadius))) return m;
        if (dot < T.aimDot && d > T.reach && !launcher) continue;
        const cost = (1 - dot) * T.aimWeight + Math.abs(d - len);
        if (cost < score) { best = m; score = cost; }
      }
      return best;
    },

    // Keep the standard S+attack cooldown, directional input and action chip.
    dirMoveTarget() {
      return this._blLauncher || orig.dirMoveTarget.apply(this, arguments);
    },

    blBeginShot(p, m, index, dmg, rise) {
      const bow = p.classId === 'ranger';
      const speed = bow ? T.arrowSpeed : T.waveSpeed;
      const delay = bow ? (rise ? T.vaultLoad : T.nock) : (rise ? T.liftCast : T.sweepCast[index]);
      this.blFace(m);
      if (rise) {
        this.blEndLift();
        p.attackCombo = 0;
        if (!bow) this.blStartRise(p,delay);
        if (bow) {
          this.blStopVault();
          this._blVault = {p,age:0,fired:false,landed:0,beat:0,since:0,frame:-14};
        }
        p.attackTimer = bow ? T.vaultRecovery : T.liftRecovery;
        p.cooldowns[1] = Math.max(p.attackTimer, delay + range(p,m) / speed);
        this.playEntityAnim(p, 'Spell_Simple_Shoot', true);
        if (!this.audio?.buffers?.p2_bow) this.audio?.playSwing(false);
      }
      const lift = this._blLift;
      // Reserve the volley at draw time. Two arrows can be in flight at long range.
      const order = lift?.targets.includes(m) ? ++lift.sent : 0;
      if (order && order < T.airFrames[p.classId].length) {
        if (bow && this._blVault) {
          const v = this._blVault;
          v.beat = order; v.from = v.frame; v.since = 0;
        } else if (!bow) this.blStartRise(p,delay,order);
      } else if (!rise && this._blRise) {
        restoreBody(this._blRise); this._blRise = null;
      }
      this._blDraw = { ranged:true, p, m, bow, index, dmg, rise, delay, speed, lift, order };
      this._blFightAt = now();
      stats.rangedCasts++;
    },

    // Pick only a few nearby enemies. A pierce or a fork may never multiply
    // the damage of a single cast on the same enemy.
    blNeighbours(m, radius, cap, test) {
      const list = [];
      for (const o of this.monsters) {
        if (o === m || !live(o) || o.cc?.slam || range(m,o) > radius || (test && !test(o))) continue;
        let i = list.length;
        while (i && range(m,list[i-1]) > range(m,o)) i--;
        if (i >= cap) continue;
        list.splice(i,0,o);
        if (list.length > cap) list.pop();
      }
      return list;
    },

    blReleaseShot(shot) {
      const { p, bow, rise, index } = shot;
      if (!live(shot.m) || !this.monsters.includes(shot.m)) shot.m = this.blRangedTarget(p, rise);
      const m = shot.m;
      if (!m) { if (bow && rise) this.blStopVault(); return; }
      this.blFace(m);
      const split = bow && !rise && (shot.order ? shot.order === T.volleyChain : index === 2);
      this.audio?.playRelease?.(bow, split || rise);
      const targets = split ? [m, ...this.blNeighbours(m, T.fanRadius, T.fanCount, o => range(p,o) <= T.rangedReach)] : [m];
      const color = bow ? T.arrowTint : T.waveTint;
      const pos = p.pos.clone();
      pos.y += bow ? 1.22 : 1.05;
      const dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      pos.addScaledVector(dir, Math.min(.55, range(p,m)*.45));
      const grip = bow && this._blVault?.bow?.holder;
      if (grip && range(p,m) > 1) grip.getWorldPosition(pos);
      if (!bow && (rise || shot.order)) {
        const staff = p.handRightBone?.children.find(o=>o.userData?.isAttachedWeapon);
        if (staff && range(p,m)>2) staff.localToWorld(pos.set(0,.86,0));
      }
      if (T.ink && !rise) shot.from = pos.clone();
      if (!bow && !rise && !T.ink) this.vfxArc?.(pos,p.yaw,1.45,color,0xefe8ff,
        { tilt: shot.order===2 ? -1.38 : shot.order===1 ? .16 : index === 1 ? -.48 : .34, dur: T.fxTime, arc: 1.9, r0: T.fxEdge });
      for (const to of targets) {
        // The standard projectile pool owns movement, trails and disposal.
        // These shots resolve damage once on arrival, never via a second radius test.
        const n = this.projectiles.length;
        this.spawnProjectile(pos,dir,shot.speed,0,color,true,true,
          {actor:p, modelKey:bow ? 'weapon_Arrow' : '', isCrescent:!bow, trailColor:color, life:T.flightLife});
        const pr = this.projectiles[n];
        if (!pr) continue;
        pr._blFlight = { shot, to, pierces:0 };
        if (!bow) pr.mesh.scale.setScalar(rise ? .94 : .68);
        if (to !== m) stats.forks++;
      }
      if (bow && this._blVault) {
        const v = this._blVault;
        v.since = 0;
        // The mixer already ran this frame. Drop the nocked arrow on the
        // same tick the live projectile takes over, even at a low frame rate.
        if (v.bow) drawBow(v.bow,p,1,0);
      }
      if (bow && rise && this._blVault) {
        this._blVault.fired = true;
        // The mobility comes from recoil. No dodge immunity or teleport.
        p.vy = T.vaultVy; p.grounded = false; p.isJumping = true; p.jumpTimer = 0;
        this._blRecoil = { p, dir, left: T.vaultTime, dist:Math.min(T.vaultBack, Math.max(0,T.rangedReach-range(p,m))) };
      }
    },

    updateProjectilesAndVFX(dt) {
      // Aim in 3D, including the enemy's simulated height. Test the whole
      // distance travelled this tick so low frame rates cannot skip impact.
      const projectiles = this.projectiles;
      for (let i = projectiles.length - 1; i >= 0; --i) {
        const pr = projectiles[i], f = pr._blFlight;
        if (!f) continue;
        const {shot, to} = f, p = shot.p;
        if (!this.isInWorld || this._cvLock || this.cutsceneActive || p !== this.player || p.dead ||
            !live(to) || !this.monsters.includes(to) || pr.life <= 0) {
          pr.life = 0; pr._blFlight = null; continue;
        }
        const a = pr.mesh.position;
        const y = (to.cc?.y || 0) + (to._hy || 0) + Math.min(1.55, (to.desiredHeight || 1.4) * .52);
        pr.dir.set(to.pos.x-a.x, y-a.y, to.pos.z-a.z);
        const d = pr.dir.length();
        pr.dir.normalize();
        if (shot.bow) pr.mesh.lookAt(to.pos.x, y, to.pos.z);
        else {
          pr.mesh.rotation.y = Math.atan2(pr.dir.x,pr.dir.z);
          pr.mesh.rotation.x = -Math.asin(clamp(pr.dir.y,-1,1));
        }
        if (d > dt * pr.speed + T.shotRadius) continue;
        if (to === shot.m) this.blShotImpact(shot);
        else this.blRangedDamage(shot, to, f.pierces ? T.pierceDamage : T.fanDamage);
        // Carry the same arrow or crescent through a line of enemies.
        // The fan and gravity pulses own their splash and do not double dip.
        if (!shot.rise && !shot.lift && shot.index !== 2 && f.pierces < T.pierceExtra) {
          pr.hitMobIds.add(to.id);
          const next = this.blThrough(pr, to);
          if (next) { f.to = next; f.pierces++; continue; }
        }
        pr.life = 0; pr._blFlight = null;
      }
      return orig.updateProjectilesAndVFX.call(this, dt);
    },

    blThrough(pr, from) {
      let next = null, best = T.pierceReach;
      for (const m of this.monsters) {
        if (!live(m) || pr.hitMobIds.has(m.id)) continue;
        const x = m.pos.x - from.pos.x, z = m.pos.z - from.pos.z;
        const along = x * pr.dir.x + z * pr.dir.z;
        if (along <= 0 || along > best || Math.abs(x * pr.dir.z - z * pr.dir.x) > T.pierceWidth) continue;
        if (Math.abs((m.cc?.y || 0) - (from.cc?.y || 0)) > T.airReach) continue;
        next = m; best = along;
      }
      return next;
    },

    blRangedDamage(shot, m, mult) {
      if (!live(m)) return;
      const p = shot.p, previous = this._blContact, hover = p._hoverUntil;
      // The generic hover passive otherwise launches every secondary target.
      if (shot.bow) p._hoverUntil = 0;
      this._blContact = shot;
      shot.secondary = m !== shot.m;
      try {
        this.applyDamageToMonster(m,Math.round(shot.dmg * mult),false,p);
      } finally { this._blContact = previous; if (shot.bow) p._hoverUntil = hover; }
    },

    blShotImpact(shot) {
      const { p, m, rise, bow, index, lift } = shot;
      const active = !rise && lift && lift === this._blLift && lift.targets.includes(m);
      const fin = active && lift.hits + 1 === (bow ? T.volleyChain : T.wellChain);
      stats.rangedHits++;
      const power = rise ? T.liftDamage : fin ? (bow ? T.skyDamage : T.crushDamage) :
        (bow ? T.arrowDamage : T.waveDamage)[index];
      const hp = m.hp;
      this.blRangedDamage(shot,m,power);
      if (!rise && m.hp < hp) inkCut(this,p,1,shot);
      if (rise) {
        const targets = [m];
        if (!bow) {
          for (const o of this.blNeighbours(m,T.wellRadius,T.wellCount-1,o=>!o.isBoss)) {
            this.blRangedDamage(shot,o,T.wellDamage);
            targets.push(o);
          }
        }
        const caught = [];
        for (const o of targets) {
          if (!live(o)) continue;
          if (fixed(o)) { this.addPosture?.(o,T.rangedPosture); continue; }
          if (!flying(o) && !this.ccApply(o,'launch',{vy:T.riseSpeed[p.classId],blRise:true},p)) continue;
          o.kbVel?.set(0,0,0);
          if (!bow) this.ccApply(o,'vacuum',{x:m.pos.x,z:m.pos.z,dur:T.pullTime,str:T.pullSpeed,stop:T.wellStop},p);
          caught.push(o);
        }
        if (!caught.length) return;
        const lead = caught[0];
        this.blRiseImpact(p,lead);
        this._blLift = { p, bow, lead, targets:caught, hits:0, sent:0, age:0, left:T.liftWindow };
        stats.launches += caught.length;
        stats[bow ? 'vaults' : 'wells']++;
        this.blCallout(lead.pos.clone().setY(2.1), bow ? 'SKY VOLLEY' : 'GRAVITY WELL',
          bow ? '#b7e9ce' : '#d5c3ff', 17, 4);
        return;
      }
      if (active) {
        lift.hits++;
        stats.airHits++;
        stats.maxAirChain = Math.max(stats.maxAirChain,lift.hits);
        // The staff resonates across the suspended group. Only the lead
        // landing creates a splash, even when four targets hit the ground.
        if (!bow) for (const o of lift.targets) {
          if (o !== m && flying(o)) this.blRangedDamage(shot,o,fin ? T.crushDamage : T.pulseDamage);
        }
        if (fin) {
          const leader = lift.targets.find(o => live(o) && flying(o));
          for (const o of lift.targets) {
            if (!live(o) || !flying(o)) continue;
            if (o !== leader) o.cc.blQuietFall = true;
            if (this.ccApply(o,'slam',{},p)) { this.blArmImpact(o,shot); stats.spikes++; }
          }
          stats[bow ? 'skyfalls' : 'collapses']++;
          this.blCallout(m.pos.clone().setY((m.cc?.y || 0)+1.7),bow ? 'SKYFALL!' : 'COLLAPSE!',
            bow ? '#c1ebce' : '#e2cfff',19,5);
          this.blEndLift();
        }
      } else if (!bow && index === 2) {
        for (const o of this.blNeighbours(m,T.echoRadius,T.echoCount)) this.blRangedDamage(shot,o,T.echoDamage);
      }
    },

    blEndLift() {
      const lift = this._blLift;
      if (!lift) return;
      for (const o of lift.targets) {
        if (o.cc?.blHeld) {
          // Do not shorten the Arcanist's separate Time Freeze.
          if (o.cc.hold <= T.stallTime) o.cc.hold = 0;
          delete o.cc.blHeld;
        }
      }
      this._blLift = null;
    },

    blStopVault() {
      const v = this._blVault;
      restoreBody(v);
      if (v?.bow) drawBow(v.bow,v.p,0,0);
      this._blVault = this._blRecoil = null;
    },

    blTickRanged(dt) {
      if (!(this._blVault || this._blDraw || this._blRecoil || this._blLift || this._blBuffer)) return;
      const p = this.player;
      if (this.blBlocked() || !RANGED[p.classId] || !this.isSimHost()) {
        this.blStopVault();
        this._blDraw = this._blBuffer = null;
        this.blEndLift(); return;
      }
      const v = this._blVault;
      if (v) {
        v.age += dt;
        if (v.fired && p.grounded) v.landed += dt;
        if (v.p !== p || p.classId !== 'ranger' || (!v.fired && !this._blDraw?.rise) ||
            v.landed >= T.vaultLand) this.blStopVault();
      }
      const input = this._blBuffer;
      if (input && (input.left -= dt) <= 0) this._blBuffer = null;
      else if (input && !(p.cooldowns[1] > 0)) {
        this._blBuffer = null;
        if (input.p === p && (!input.rise || !this.dirMoveTry('mv_rise'))) this.useSkill(1);
      }
      const shot = this._blDraw;
      if (shot && (shot.delay -= dt) <= 0) {
        this._blDraw = null;
        if (p === shot.p) this.blReleaseShot(shot);
      }
      const kick = this._blRecoil;
      if (kick && kick.p === p) {
        const u = kick.left/T.vaultTime, next = Math.max(0,(kick.left-dt)/T.vaultTime);
        const step = kick.dist * (u*u - next*next);
        const x = p.pos.x, z = p.pos.z, lim = crWLim();
        p.pos.x = clamp(x - kick.dir.x*step,-lim,lim);
        p.pos.z = clamp(z - kick.dir.z*step,-lim,lim);
        this.worldClampMove?.(p.pos,x,z);
        this.resolveObstacleCollisions?.(p.pos,.55);
        if (p.meshRoot) p.meshRoot.position.copy(p.pos);
        if ((kick.left -= dt) <= 0) this._blRecoil = null;
      }
      const lift = this._blLift;
      if (!lift) return;
      lift.age += dt;
      if (p !== lift.p || (lift.left -= dt) <= 0) { this.blEndLift(); return; }
      const lead = lift.targets.find(o=>live(o) && flying(o) && range(p,o) <= T.rangedReach && this.monsters.includes(o));
      if (!lead) { this.blEndLift(); return; }
      lift.lead = lead;
      if (lift.age < T.liftDelay) return;
      for (const o of lift.targets) {
        if (!live(o) || !flying(o)) continue;
        const c = o.cc;
        if (!c.blHeld) this.ccApply(o, 'hold', {dur:T.stallTime},p);
        c.blHeld = true;
        if (o !== lead && o.nameplateSprite && !o.isElite) o.nameplateSprite.visible = false;
        c.hold = Math.max(c.hold,T.stallTime);
        c.vy = 0;
        const height = (lift.bow ? T.volleyHeight : T.wellHeight + lift.hits*T.pulseHeight + (o===lead ? .25 : -.14)) * (o.isElite ? .66 : 1);
        c.y += (height - c.y) * (1 - Math.exp(-dt*T.airTether));
      }
    },

    // ---- combo kit: after a cast -------------------------------------------------------
    // A linked second skill leaves the juggle open for the weapon finisher.
    blComboPost(slot) {
      const p = this.player;
      if (p.pos.y < 0.6) return;
      if (slot === 1) { if (this.styleNoteCast) this.styleNoteCast('air'); return; }
      if (slot < 2 || slot > 4 || (slot === 2 && this._blAirSkill === p)) return;
      let n = 0;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i], c = m.cc;
        if (m.dead || !c || c.st !== 1 || c.slam || fixed(m)) continue;
        if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) > 4.5) continue;
        if (this.blSpike(m)) n++;
      }
      if (n) { p.vy = -20; this._blAirT = 0; }
    },

    // Arm a single damage event only for an accepted basic-combo slam.
    // Snapshot the weapon at contact. A level-up while the mob falls must
    // not change this hit. All targets of one slam share its splash exclusion.
    blArmImpact(m, strike) {
      if (!strike || !strike.dmg || m.isElite || m.isBoss || !m.cc?.slam) return;
      const row = T.mobDamage[strike.p.classId];
      const power = m === strike.m ? row.impact : row.sideImpact;
      if (!power) return;
      if (!strike.impactId) strike.impactId = this._blImpactId = (this._blImpactId || 0) + 1;
      m.cc.blImpactId = strike.impactId;
      m.cc.blImpact = {owner:strike.p, damage:Math.round(strike.dmg*power)};
    },

    blLandImpact(m, impact) {
      if (!impact || !live(m) || impact.owner !== this.player || this._cvLock || this.cutsceneActive || !this.isSimHost()) return;
      const internal = this._blInternal;
      this._blInternal = true;
      this._blLanding = m;
      try {
        // The internal hit bypasses the combo wrapper. Retain its normal
        // riposte reduction so a break cannot triple the final slam.
        const riposte = isBroken(m) && m._riposteOpen;
        const damage = riposte ? Math.round(impact.damage*T.trashRiposte) : impact.damage;
        this.applyDamageToMonster(m,damage,false,this.player,false,null,{noKnockback:true});
      } finally { this._blInternal = internal; this._blLanding = null; }
    },

    blSpike(m, crush = false) {
      if (!this.ccApply || !this.ccApply(m, 'slam', {}, this.player)) return false;
      stats.spikes++;
      if (crush) m.cc.blCrush = true;
      this.blCallout(m.pos.clone().setY((m.cc ? m.cc.y : 0) + (m.desiredHeight || 1.4) + 0.3),
        crush ? 'CRUSH!' : 'SPIKE!', crush ? '#ffac80' : '#ffdb99', 20);
      this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.06);
      return true;
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts) {
      const local = mob && !mob.dead && !fromNetwork && (!attacker || attacker === this.player);
      if (!local || this._cvLock || this._blInternal) return orig.applyDamageToMonster.apply(this, arguments);
      if (this._blContact?.air && mob !== this._blContact.m && !fixed(mob) &&
          Math.abs((mob.cc?.y || 0) - this.player.pos.y) > T.airReach) return;
      if (!mob._blScaled) this.blScale(mob);
      this._blFightAt = performance.now();
      const recent = performance.now() - (this._blSlotAt || 0) < 900;
      const strike = this._blContact;
      const slot = strike ? 1 : (recent ? this._blSlot : 0);
      if (strike) this._blCombo = strike.index;
      const basic = slot === 1, skill = slot >= 2;
      const st = ccSt(mob), broken = isBroken(mob), punished = broken || st !== 0;
      let k = 1;
      if (punished) { k *= T.punish; if (basic) k *= T.comboFinish; stats.punishHits++; }
      else if (mob.isElite && !mob.isBoss) { k *= T.eliteArmor; stats.armoredHits++; }
      else if (mob._blBrute) { k *= T.bruteGuard; stats.guardedHits = (stats.guardedHits || 0) + 1; }
      else if (skill && !mob.isBoss) k *= T.skillOnFresh;
      if (strike && (mob.isBoss || mob.isElite)) {
        const row = T.encounterDamage[this.player.classId];
        if (row) {
          const air = strike.beat || strike.order;
          k *= strike.rise ? row.launch : mob.isBoss ? (row.boss[strike.index] ?? 1) :
            air ? row.air : row.elite;
        }
      } else if (strike) {
        const row = T.mobDamage[this.player.classId];
        const beat = strike.beat || strike.order || 0;
        const other = mob !== strike.m;
        if (row) {
          if (other && strike.bow && beat === T.volleyChain) k *= row.fan;
          else {
            k *= strike.rise ? row.launch : (row.air[beat-1] ?? row.ground[strike.index] ?? 1);
            if (other) k *= row.secondary;
          }
        }
      }
      if ((mob.isElite || mob.isBoss) && mob.level > T.fieldStart &&
          !this.remotePeers?.size && !mob._scripted && !mob._mqFung && !mob._mqMoss &&
          !mob._opWyrm && !mob.isIncursion && (mob.campId != null || mob._wwGrim)) {
        const field = T.fieldDamage[this.player.classId];
        if (field) {
          const factor = mob.isWorldBoss ? field.world : mob.isBoss ? field.boss : field.elite;
          const ramp = Math.min(1,(mob.level-T.fieldStart)/(T.fieldFull-T.fieldStart));
          k *= 1 + (factor-1)*ramp;
        }
      }
      // mmo_combat's riposte is x3; on trash make it x1.5 so the break opens a string instead of ending it
      if (broken && mob._riposteOpen && !mob.isBoss)
        k *= mob.isElite ? T.eliteRiposte : T.trashRiposte;
      const args = Array.prototype.slice.call(arguments);
      args[1] = Math.round(baseDmg * k);
      const before = mob.hp;
      const r = orig.applyDamageToMonster.apply(this, args);
      if (strike && strike.m === mob && mob.hp < before) strike.landed = true;
      if (!mob.dead) {
        // react to the blow
        const p = this.player, dx = mob.pos.x - p.pos.x, dz = mob.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
        const str = (isHeavy || skill ? 1 : 0.6) * (mob.isBoss ? 0.15 : (mob.isElite ? 0.55 : 1));
        const fin = basic && this._blCombo === 2;
        // alternate the flinch left / right through a string; the finisher whips round
        const tw = mob.isBoss ? 0 : (fin ? 0.9 : (basic ? (this._blCombo === 1 ? -0.4 : 0.4) : 0.25)) * (mob.isElite ? 0.5 : 1);
        mob._rx = { t: 0, x: dx / d, z: dz / d, s: Math.max(str, mob._rx && mob._rx.t < 0.1 ? mob._rx.s : 0), tw };
        const beat = strike?.beat || strike?.order;
        if (beat && st===1 && !fixed(mob) && !strike.secondary) {
          const impulse = T.airImpulse[p.classId]?.[beat] || 0;
          mob._rx.bend = impulse * (mob.isElite ? .6 : 1);
        }
        this.blComboHit(mob, basic, fin, st, dx / d, dz / d, d);
        if (!strike && !this._inReaction && (!this._blLast || !live(this._blLast) ||
            range(p, mob) <= range(p, this._blLast))) this._blLast = mob;
        // fill the break bar
        if (this.addPosture && !broken) {
          const extra = (skill ? (mob._blBrute ? T.bruteBreakSkill : T.breakSkill) : T.breakBasic) + (st !== 0 ? T.breakPunish : 0);
          // Arrows don't get the heavy-melee posture bonus. Pay it on
          // completion, never on every arrow or the secondary projectiles.
          const arrowEnd = mob.isElite && !mob.isBoss && strike?.bow && !strike.rise &&
            strike.m === mob && !strike.secondary &&
            (strike.order ? strike.order === T.volleyChain : strike.index === 2);
          const gain = extra * (mob.isBoss ? 0.35 : (mob.isElite ? T.eliteBreakMul : 1));
          const staffEnd = mob.isBoss && strike?.ranged && !strike.bow && !strike.rise &&
            strike.m === mob && !strike.secondary && strike.index === 2;
          this.addPosture(mob, gain + (arrowEnd ? T.eliteArrowPosture : staffEnd ? T.bossStaffPosture : 0));
        }
        // a skill on a broken enemy launches it into a juggle
        if (skill && broken && !fixed(mob) && this.ccApply && st === 0) {
          if (this.ccApply(mob, 'launch', { vy: T.launchVy * (mob._blBrute ? 1.08 : 1) }, p)) { stats.launches++; this.spawnFloatingText(mob.pos, 'LAUNCH!', '#7fe3ff', 16); }
        }
      }
      return r;
    },

    // ---- combo kit: on each local hit --------------------------------------------------
    blComboHit(mob, basic, fin, st, nx, nz, d) {
      const now = performance.now(), p = this.player;
      mob._blHitAt = now;
      const chain = now - (this._blChainAt || 0) < 700 ? (this._blChain || 0) + 1 : 1;
      this._blChain = chain; this._blChainAt = now;
      // hit-stop only on finishers (calm-camera pass: per-hit freezes read as stutter)
      if (fin && !this._blContact?.secondary) this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.06);
      if (fixed(mob)) return;
      const c = mob.cc, hit = this._blContact;
      if (hit?.ranged) {
        mob.kbVel?.multiplyScalar(st || hit.rise ? 0 : T.pinKb);
        return;
      }
      if (hit?.rise) { mob.kbVel?.set(0,0,0); return; }
      if (st === 1 && c) {
        // Only the selected target advances the string, including during cleaves.
        if (!basic || c.slam) return;
        mob.kbVel?.set(0,0,0);
        if (hit && (hit.m !== mob || hit.counted)) return;
        if (hit) hit.counted = true;
        stats.airHits++;
        c.blChain = (c.blChain || 0) + 1;
        stats.maxAirChain = Math.max(stats.maxAirChain, c.blChain);
        if (!MELEE[p.classId]) return;
        this._blAirT = T.airHold; this._blAirTarget = mob;
        const axe = p.classId === 'berserker';
        if (c.blChain >= (axe ? T.axeSpike : T.autoSpike) && p.pos.y > 0.4 && this.blSpike(mob,axe)) {
          if (hit) { hit.spiked = true; this.blArmImpact(mob,hit); }
          else { p.vy = -(axe ? T.axeDrop : T.airSpikeSpeed); this._blAirT = 0; }
        }
        return;
      }
      if (!basic || st !== 0) return;
      if (!fin) {
        // PIN: barely any knockback, a fresh hit-stun, and drawn to just in front of the hero
        if (mob.kbVel) {
          if (hit) {
            const push = Math.max(0, T.pinDist - d) + T.step * T.pinKb;
            mob.kbVel.set(nx * push * 10, 0, nz * push * 10);
          } else mob.kbVel.multiplyScalar(T.pinKb);
        }
        mob.stunTimer = Math.max(mob.stunTimer || 0, mob.isElite ? 0.2 : T.pinStun);
        if (d < 4 && !mob.isElite && !this._blContact) {
          const tx = p.pos.x + nx * T.pinDist, tz = p.pos.z + nz * T.pinDist;
          mob.pos.x += (tx - mob.pos.x) * 0.35; mob.pos.z += (tz - mob.pos.z) * 0.35;
          if (mob.targetPos) mob.targetPos.set(mob.pos.x, mob.targetPos.y, mob.pos.z);
        }
        stats.pinned++;
      } else {
        // SEND: the finisher throws it, and it bowls over whatever it hits
        const speed = mob._blBrute ? T.bruteKb : (mob.isElite ? T.eliteKb : T.finKb);
        // v *= 1 - 10*dt. Total free slide is v0/10 independent of tick rate.
        const kb = hit ? Math.min(speed, Math.max(0,T.throwLimit - d) * 10) : speed;
        if (mob.kbVel) mob.kbVel.set(nx * kb, 0, nz * kb);
        mob.stunTimer = Math.max(mob.stunTimer || 0, 0.6);
        mob._blBowl = 0.45;
        stats.finishers++;
      }
    },

    // every launch (Rising Strike, skills, breaks) goes high enough to see
    ccApply(m, tag, o, caster) {
      // mmo_cc normally stalls on any airborne hit. A landing cannot juggle again.
      if (tag === 'stall' && m === this._blLanding) return false;
      if (tag === 'launch' && !this._cvLock && m && !fixed(m)) {
        if (m.isElite && m._blRecovery > 0 && live(m) && !isBroken(m) &&
            (!caster || caster === this.player)) {
          this.addPosture?.(m,T.eliteLiftPosture);
          if (!isBroken(m)) return false;
        }
        o = Object.assign({}, o || {});
        o.vy = Math.max(o.vy || 0, T.launchVy);
        arguments[2] = o;
        if (!caster || caster === this.player) this._blLaunchAt = now();
      }
      const launched = tag === 'launch' && ccSt(m || {}) !== 1;
      // Air stalls boost melee jump velocity in the shared CC system.
      const vault = tag === 'stall' && this._blVault?.p;
      const vy = vault && vault.vy;
      let ok;
      if (launched && o?.blRise) {
        this._blLifting = true;
        try { ok = orig.ccApply.apply(this, arguments); }
        finally { this._blLifting = false; }
      } else ok = orig.ccApply.apply(this, arguments);
      if (vault) vault.vy = vy;
      if (launched && ok && !this._cvLock) {
        if (!caster || caster===this.player) this._airLaunchSerial=(this._airLaunchSerial||0)+1;
        m.cc.blChain = 0; delete m.cc.blQuietFall; delete m.cc.blCrush;
        delete m.cc.blImpact; delete m.cc.blImpactId;
        m.cc.blRise = !!o?.blRise; m.cc.blRiseAge = 0;
        m.cc.blFollow = this._blContact?.rise ? this._blContact.m.id : null;
        m.kbVel?.set(0,0,0);
      }
      return ok;
    },

    // a slam landing: bounce (relaunch window) + floor everything around it
    ccFx(m, kind) {
      // Replace the stock blue burst with one effect per cast, even on a pack.
      if (kind === 'launch' && this._blLifting) return;
      const impact = kind === 'slam' && m?.cc?.blImpact;
      if (impact) delete m.cc.blImpact;
      // A heavy elite gets one fall per string. A new break can relaunch
      // it immediately. Stock CC still controls the knockdown and get-up.
      if (kind === 'slam' && m?.isElite && !m.isBoss && !this._cvLock)
        m._blRecovery = T.eliteRecovery;
      if (kind === 'slam' && m?.cc?.blQuietFall) {
        this.blLandImpact(m,impact);
        delete m.cc.blQuietFall;
        return;
      }
      const r = orig.ccFx ? orig.ccFx.apply(this, arguments) : undefined;
      if (kind !== 'slam' || !m || m.dead || fixed(m) || this._cvLock) return r;
      // Twin axes drive straight into the ground. Leave the lead prone and
      // transfer the rebound into a wider wave, using the existing slam effect.
      const crush = !!m.cc?.blCrush;
      if (crush) delete m.cc.blCrush;
      m._blBounce = !crush && !m.isElite;
      const radius = crush ? T.axeRadius : T.splashR;
      const push = crush ? T.axePush : 7;
      const solo = !this.remotePeers || this.remotePeers.size === 0;
      const w = this.getWeaponStats ? this.getWeaponStats().dmg : 0;
      let n = 0;
      for (let i = 0; i < this.monsters.length; i++) {
        const o = this.monsters[i];
        if (o === m || o.dead || o.hp <= 0 || o.isBoss || ccSt(o) === 1) continue;
        if (impact && o.cc?.blImpactId === m.cc.blImpactId) continue;
        const dx = o.pos.x - m.pos.x, dz = o.pos.z - m.pos.z, dd = Math.hypot(dx, dz);
        if (dd > radius) continue;
        if (this.ccKnockDown) this.ccKnockDown(o, o.isElite ? 0.4 : 0.9);
        if (o.kbVel && dd > 0.01) o.kbVel.set(dx / dd * push, 0, dz / dd * push);
        o._rx = { t: 0, x: dx / (dd || 1), z: dz / (dd || 1), s: 1, tw: 0.5 };
        if (solo && w) { this._blInternal = true; try { this.applyDamageToMonster(o, Math.round(w * (crush ? T.axeSplash : 0.6)), false, this.player, false, null, { noKnockback: true }); } finally { this._blInternal = false; } }
        n++;
      }
      stats.splashed += n;
      this.blLandImpact(m,impact);
      return r;
    },

    // per frame: the air hang, slam bounces and bowling
    blUpdateCombo(dt) {
      const p = this.player; if (!p) return;
      // AIR HANG: while you keep hitting, you and the enemy float together at sword height
      if (this._blAirT > 0) {
        this._blAirT -= dt;
        const m = this._blAirTarget, c = m && m.cc;
        const ok = m && !m.dead && m.hp > 0 && c && c.st === 1 && !c.slam;
        if (ok && (p.pos.y > 0.2 || p.vy > 0)) {
          if (p.vy < 1.2) p.vy += 22 * dt;
          if (p.vy < -1.6) p.vy = -1.6;
          if (p.classId === 'vanguard' && p.pos.y > 2 && p.vy < 3) {
            // Keep the turning slash and plunge aligned with the airborne target.
            p.vy = clamp((T.swordHang-p.pos.y)*6, -1.6, 1.6);
          }
          if (p.pos.y > T.hangTop && p.vy > 0) p.vy = 0;
          const k = 1 - Math.exp(-dt * T.airTether);
          const d = range(p, m) || 1;
          const dist = (p.classId === 'berserker' ? T.axeDist : T.airDist)+(m._bodyR || 0);
          const tx = p.pos.x + (m.pos.x - p.pos.x) * dist / d;
          const tz = p.pos.z + (m.pos.z - p.pos.z) * dist / d;
          if (d <= T.reach) {
            m.pos.x += (tx - m.pos.x) * k; m.pos.z += (tz - m.pos.z) * k;
          }
          if (m.targetPos) m.targetPos.set(m.pos.x, m.targetPos.y, m.pos.z);
          const ty = Math.max(0.7, p.pos.y + 0.25 - (m._airDrop || 0));
          // Do not erase the impulse on the launch frame. Blend into the
          // tether as the player catches up instead of capping speed at takeoff.
          if (!c.blRise || c.air >= T.riseFree) {
            // The tether pulls, it does not snap: an enemy still rising used to drop a third of a metre in one frame.
            c.y += clamp((ty - c.y) * k, -T.tetherMax*dt, T.tetherMax*dt);
            c.vy = Math.max(-1, Math.min(c.vy, 1.5)); c.air = Math.min(c.air, 1.5);
          }
        } else this._blAirT = 0;
      }
      // FLOAT: airborne enemies (not being slammed, not held in an air string) fall slower
      const rave = this._blAirT > 0 ? this._blAirTarget : null;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i], c = m.cc;
        // Keep the lead plate and elite warnings. The core redraws these
        // each frame, so secondary labels return when the target lands.
        if (c?.st === 1 && c.blRise && !m.dead) {
          const lead = this._blLift?.lead || this._blChase?.m || rave;
          if (lead && m !== lead && !m.isElite && m.nameplateSprite) m.nameplateSprite.visible = false;
          if (m._elIcon?.visible) m._elIcon.scale.setScalar(m === lead ? .45 : .28);
        }
        if (!c || c.st !== 1 || c.slam || m.dead || m === rave || fixed(m)) continue;
        if ((c.hold || 0) > 0) continue;
        // Enemies lifted by the same cut stay at blade height. Repeated
        // stalls must not send the rest of a pack metres above the weapon.
        if (rave && c.blFollow != null && c.blFollow === rave.id && range(m,rave) <= T.axeRadius) {
          if (c.blRise && c.air < T.riseFree) continue;
          c.y += (rave.cc.y-c.y) * (1-Math.exp(-T.airTether*dt));
          c.vy = rave.cc.vy;
        } else if (!c.blRise || c.air >= T.riseFree) c.vy += 26 * T.airFloat * dt;
      }
      // AIR CAM: ease in and lower while something you launched is in the air near you
      let want = 0;
      if (this._blAirT > 0 || now() - (this._blLaunchAt || 0) < 1600) want = 1;
      // Let ranged players keep their distance and full view of the pack.
      if (RANGED[p.classId] || this._blBossNear || this.cutsceneActive || this._superCamBlend > 0.01) want = 0;
      const B = this._blCam || (this._blCam = { b: 0, z: null, pt: null });
      if (want && B.z == null) { B.z = this.cameraZoom; B.pt = this.cameraPitch == null ? 0.6454 : this.cameraPitch; }
      if (B.z != null) {
        B.b += ((want ? 1 : 0) - B.b) * Math.min(1, dt * (want ? 5 : 2.5));
        this.cameraZoom = B.z + (Math.min(B.z, T.airCamZoom) - B.z) * B.b;
        this.cameraPitch = B.pt + (Math.min(B.pt, T.airCamPitch) - B.pt) * B.b;
        if (!want && B.b < 0.01) { this.cameraZoom = B.z; this.cameraPitch = B.pt; B.z = null; B.b = 0; }
      }
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        // BOUNCE after a slam: up again, so it can be relaunched or hit on the way down
        if (m._blBounce) {
          m._blBounce = false;
          const c = m.cc;
          if (c && !m.dead && m.hp > 0) {
            c.st = 1; c.y = 0.06; c.vy = T.bounceVy; c.jug = 1; c.blChain = 0; c.blRise = false; c.slam = false; c.air = 0; c.down = 0;
            m._blLand = 0;
            stats.bounces++;
            this.blCallout(m.pos.clone().setY((m.desiredHeight || 1.4) + 0.4), 'BOUNCE!', '#ffd56b', 17);
          }
        }
        // BOWLING: a thrown enemy floors whatever it crashes into
        if (m._blBowl > 0) {
          m._blBowl -= dt;
          if (m.dead || !m.kbVel || m.kbVel.lengthSq() < 4) continue;
          for (let j = 0; j < this.monsters.length; j++) {
            const o = this.monsters[j];
            if (o === m || o.dead || o.hp <= 0 || o.isBoss || ccSt(o) !== 0 || now() - (o._blBowledAt || 0) < 800) continue;
            if (Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) > 1.8) continue;
            o._blBowledAt = now();
            if (this.ccKnockDown) this.ccKnockDown(o, o.isElite ? 0.35 : 0.8);
            if (o.kbVel) o.kbVel.copy(m.kbVel).multiplyScalar(o.isElite ? 0.3 : 0.7);
            const L = Math.hypot(m.kbVel.x, m.kbVel.z) || 1;
            o._rx = { t: 0, x: m.kbVel.x / L, z: m.kbVel.z / L, s: 1, tw: 0.6 };
            const w = this.getWeaponStats ? this.getWeaponStats().dmg : 0;
            if (w && (!this.remotePeers || this.remotePeers.size === 0)) { this._blInternal = true; try { this.applyDamageToMonster(o, Math.round(w * 0.5), false, p, false, null, { noKnockback: true }); } finally { this._blInternal = false; } }
            stats.bowled++;
            if (now() - (this._blBowlTxt || 0) > 700) { this._blBowlTxt = now(); this.blCallout(o.pos.clone().setY((o.desiredHeight || 1.4) + 0.4), 'BOWLED!', '#ffb347', 17); }
          }
        }
      }
    },

    staggerMob(mob, dur, broadcast) {
      if (mob && !mob.dead && !(dur > 1) && isBroken(mob)) return;   // the riposte no longer closes the break window
      const fresh = mob && !mob.dead && dur > 1 && !isBroken(mob);
      const r = orig.staggerMob.apply(this, arguments);
      if (fresh) {
        stats.breaks++;
        mob._blBreakAt = performance.now();
        if (mob._blSlam) this.blCancelSlam(mob, true);
        const p = this.player;
        if (p) p.synergy = Math.min(100, (p.synergy || 0) + T.breakSynergy * (mob.isBoss ? 3 : (mob.isElite ? 2 : 1)));
        mob._rx = { t: 0, x: 0, z: 0, s: 0, pop: 1 };
        this.blCallout(mob.pos.clone().setY((mob.desiredHeight || 1.5) + 0.6), 'BREAK!', '#ffd56b', mob.isBoss ? 30 : (mob.isElite ? 26 : 20));
        if (this.triggerImpact) this.triggerImpact(mob.isBoss ? 0.5 : (mob.isElite ? 0.35 : 0.18), mob.isElite || mob.isBoss ? 0.07 : 0.035);
      }
      return r;
    },

    // quiet mode + BREAK! replaces STAGGERED!
    spawnFloatingText(pos, txt, col, size) {
      const s = String(txt || '');
      if (s === 'STAGGERED!' || T.quiet.test(s)) return;
      if (this._cvLock) return orig.spawnFloatingText.apply(this, arguments);
      for (let i = 0; i < CALL.length; i++) if (CALL[i][0].test(s)) return this.blCallout(pos, s, col, size, CALL[i][1]);
      const t = now();
      const num = /^(\d+)( CRIT!)?$/.exec(s);
      if (num) {
        if (this._blContact?.secondary) return;
        // damage numbers: a few a second is readable, twenty is noise. Crits get their own budget.
        const B = this._blNums || (this._blNums = { n: [], c: [] }), q = num[2] ? B.c : B.n;
        while (q.length && t - q[0] > 1000) q.shift();
        if (q.length >= (num[2] ? T.critPerSec : T.numsPerSec)) return;
        q.push(t);
        return orig.spawnFloatingText.apply(this, arguments);
      }
      if (/^-\d+$/.test(s)) return orig.spawnFloatingText.apply(this, arguments);   // damage you take: always
      if (this.blInFight()) {
        // loot / gold / misc world text mid-fight: the side feed already has it
        if (/\[|▲|gold|^\+/i.test(s)) return;
        if (t - (this._blMiscAt || 0) < 800) return;
        this._blMiscAt = t;
      }
      return orig.spawnFloatingText.apply(this, arguments);
    },

    // ---- clutter director ----------------------------------------------------------
    // one combat callout at a time: a bigger moment can cut in, a smaller one waits its turn or is dropped
    blCallout(pos, txt, col, size, prio) {
      if (prio === undefined) { prio = 2; for (let i = 0; i < CALL.length; i++) if (CALL[i][0].test(txt)) { prio = CALL[i][1]; break; } }
      const t = now(), D = this._blCall || (this._blCall = { at: 0, p: 0, low: {} });
      if (t - D.at < T.calloutGap && prio <= D.p) return;
      if (prio <= 1) {
        if (t - D.at < 1200) return;
        const key = txt.replace(/[^A-Z ]/g, '');
        if (t - (D.low[key] || 0) < 3000) return;
        D.low[key] = t;
      }
      D.at = t; D.p = prio;
      return orig.spawnFloatingText.call(this, pos, txt, col, (size || 16) * (prio >= 4 ? 1.15 : 1));
    },
    blInFight() { return !!this._blFightAt && now() - this._blFightAt < T.fightCalm; },
    blDefer(fn) { (this._blQ || (this._blQ = [])).push(fn); },

    // big centre banners: drop what the HUD already shows, hold rewards until the pack is dead
    epicCallout(text, color) {
      if (this._cvLock || !orig.epicCallout) return orig.epicCallout ? orig.epicCallout.apply(this, arguments) : undefined;
      const s = String(text || '');
      if (/^(DOUBLE|TRIPLE) SLAY$/.test(s)) return;                         // the style meter already says it
      if (/^(D|C|B|A|S|SS|SSS) · /.test(s)) return;                          // rank names: the meter shows them
      if (/^(QUAD SLAY|RAMPAGE)/.test(s)) { if (now() - (this._blRamp || 0) < 5000) return; this._blRamp = now(); }
      else if (this.blInFight() && /BOUNTY|JACKPOT|LEGENDARY|MYTHIC|CHRONO!|DAILY|FIRST WIN|CLEARED|RIFT SURGE/.test(s)) {
        const a = arguments; this.blDefer(() => orig.epicCallout.apply(this, a)); return;
      }
      return orig.epicCallout.apply(this, arguments);
    },
    showZoneBanner() {
      if (!orig.showZoneBanner) return;
      if (!this._cvLock && this.blInFight()) { const a = arguments; this.blDefer(() => orig.showZoneBanner.apply(this, a)); return; }
      return orig.showZoneBanner.apply(this, arguments);
    },
    firstLevelMoment() {
      if (!orig.firstLevelMoment) return;
      if (!this._cvLock && this.blInFight()) { const a = arguments; this.blDefer(() => orig.firstLevelMoment.apply(this, a)); return; }
      return orig.firstLevelMoment.apply(this, arguments);
    },
    // calm camera: cap screen shake, and at most one short freeze every 0.35 s (from any system)
    blCalmCamera() {
      const t = now();
      const boss = this._blBossNear;
      this._blBossNear = boss;
      const cap = boss ? T.bossShake : T.maxShake;
      if ((this.screenShake || 0) > cap) this.screenShake = cap;
      const hs = this.hitStopTimer || 0;
      if (hs > 0 && !this._blHsOn) {
        if (t - (this._blHsAt || 0) < T.hsGap * 1000) this.hitStopTimer = 0;
        else { this._blHsAt = t; this._blHsOn = true; if (hs > T.hsMax && !boss) this.hitStopTimer = T.hsMax; }
      } else if (hs <= 0) this._blHsOn = false;
    },
    applyCameraShake(dt) {
      if (!this._cvLock && this.isInWorld) { const cap = this._blBossNear ? T.bossShake : T.maxShake; if ((this.screenShake || 0) > cap) this.screenShake = cap; }
      return orig.applyCameraShake ? orig.applyCameraShake.apply(this, arguments) : undefined;
    },
    // attack tokens: only a couple of enemies swing at you at once, the others hold back a beat
    blAttackTokens() {
      const p = this.player; if (!p) return;
      let busy = 0;
      const host=this.isSimHost?.();
      const wait=this._blAttackWait ||= [];
      wait.length=0;
      this._blBossNear=false;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead) continue;
        const dx=m.pos.x-p.pos.x, dz=m.pos.z-p.pos.z, d2=dx*dx+dz*dz;
        if (m.isBoss) { if (d2<900 && !m._duel) this._blBossNear=true; continue; }
        if (!host || m.hp<=0 || d2>49) continue;
        if ((m.windupTimer || 0) > 0 || (m.attackAnimTimer || 0) > 0.3 || m._blSlam) busy++;
        else wait.push(m);
      }
      if (busy >= T.maxAttackers) for (let i = 0; i < wait.length; i++) wait[i].attackCd = Math.max(wait[i].attackCd || 0, 0.35 + Math.random() * 0.4);
    },
    blUpdateClutter() {
      this.blAttackTokens();
      this.blCalmCamera();
      const fight = this.blInFight();
      if (fight !== this._blFightCls) { this._blFightCls = fight; document.body.classList.toggle('cr-fight', fight); }
      if (!fight && this._blQ && this._blQ.length && now() - (this._blQAt || 0) > 1700) {
        this._blQAt = now();
        try { this._blQ.shift()(); } catch (e) { /* prototype */ }
      }
    },

    // ---- elite slam: the one move you must read --------------------------------
    blStartSlam(m) {
      // the boss warning decal (mmo_bossfx.js: follows the terrain, fills toward impact) when it is loaded
      if (this.bfxWarn && this._bfx) {
        const w = this.bfxWarn('circle', { x: m.pos.x, z: m.pos.z }, null, T.slamRadius, 0, T.slamWind);
        if (w) { m._blSlam = { t: 0, x: m.pos.x, z: m.pos.z, warn: w }; stats.slams++; return; }
      }
      const geo = new THREE.RingGeometry(T.slamRadius - 0.18, T.slamRadius, 48);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(geo, mat);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(T.slamRadius, 48),
        new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
      const g = new THREE.Group(); g.add(ring); g.add(fill);
      g.rotation.x = -Math.PI / 2; g.position.set(m.pos.x, 0.08, m.pos.z); g.renderOrder = 5;
      fill.scale.setScalar(0.01);
      this.scene.add(g);
      m._blSlam = { t: 0, x: m.pos.x, z: m.pos.z, g, fill };
      stats.slams++;
    },
    blCancelSlam(m, interrupted) {
      const S = m._blSlam; if (!S) return;
      if (S.warn) { if (S.t < T.slamWind) S.warn.m.visible = false; }
      else { this.scene.remove(S.g); S.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      m._blSlam = null; m.windupTimer = 0;
      if (interrupted && !m.dead) this.blCallout(m.pos, 'INTERRUPTED!', '#7fe3ff', 18);
    },
    blUpdateElites(dt) {
      if (this._cvLock || !this.isSimHost || !this.isSimHost()) return;
      const p = this.player; if (!p || p.hp <= 0) return;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m.isElite || m.isBoss) continue;
        if (m._blRecovery > 0) m._blRecovery = Math.max(0,m._blRecovery-dt);
        if (m.dead || m.hp <= 0) { if (m._blSlam) this.blCancelSlam(m); continue; }
        const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        const S = m._blSlam;
        if (S) {
          if (ccSt(m) !== 0 || isBroken(m)) { this.blCancelSlam(m, true); continue; }
          S.t += dt;
          const k = Math.min(1, S.t / T.slamWind);
          m.stunTimer = Math.max(m.stunTimer || 0, 0.08);     // plants its feet (the AI waits)
          m.windupTimer = 0.3;                                 // core coil / bob pose
          if (S.fill) { S.fill.scale.setScalar(0.02 + 0.98 * k); S.fill.material.opacity = 0.18 + 0.3 * k; }
          if (k >= 1) {
            const inside = Math.hypot(p.pos.x - S.x, p.pos.z - S.z) < T.slamRadius + 0.3;
            _v.set(S.x, 0.05, S.z);
            if (this.vfxShock) this.vfxShock(_v, T.slamRadius + 0.6, 1.6, 0xff5a2a, 0xffe0b0, { dur: 0.4 });
            if (this.spawnShockwaveRing) this.spawnShockwaveRing(_v.clone(), T.slamRadius + 0.4, 0xff6a3a, 0.4);
            this.screenShake = Math.max(this.screenShake || 0, inside ? 0.7 : 0.35);
            if (inside && (p.dodgeTimer || 0) > 0) {
              stats.counters++;
              if (this.onPerfectDodge) this.onPerfectDodge(m);
              if (this.addPosture) this.addPosture(m, T.slamCounter);
              this.blCallout(p.pos, 'COUNTER!', '#9dffcf', 22);
            } else if (inside) {
              stats.slamHits++;
              this.damagePlayer(Math.round(p.maxHp * T.slamPct), m.name, m.level);
            }
            this.blCancelSlam(m);
            m._blSlamCd = T.slamEvery * (0.85 + Math.random() * 0.3);
          }
          continue;
        }
        if (m._blSlamCd === undefined) continue;
        m._blSlamCd -= dt;
        if (m._blSlamCd <= 0 && d < T.slamRadius + 1.5 && ccSt(m) === 0 && !isBroken(m) && !(m.stunTimer > 0.2)) this.blStartSlam(m);
      }
    },

    // smaller packs: 4-5 foes, so one can be comboed while the rest are readable
    initMMOWorld() {
      const r = orig.initMMOWorld.apply(this, arguments);
      try {
        const camps = this.worldGen && this.worldGen.camps;
        if (camps) camps.forEach((c) => { if (!c.elite && !c.boss && c.count > T.packCap) c.count = T.packCap - (c.id % 2); });
      } catch (e) { /* prototype */ }
      return r;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      updateBadge(this);
      if(!this._blHudPrimed && !this._blHudTried && this.isInWorld && !this._cvLock && !this.cutsceneActive && this.ui?.bossHud){
        this._blHudTried=true;
        primeBossHud(this);
      }
      if (this._blSlamFx > 0) this._blSlamFx -= dt;
      if (this._blRise && this._blRise.p !== this.player) {
        restoreBody(this._blRise); this._blRise = null;
      }
      this.blTickRiseFx(dt);
      this.blChase(dt);
      this.blTickAttack(dt);
      this.blTickRanged(dt);
      this.blTickLink(dt);
      tickInk(this,dt);
      tickFault(this,dt);
      tickLandingCue(this);
      if (this.isInWorld) {
        try { this.blUpdateElites(dt); } catch (e) { /* prototype: never break the frame */ }
        if (!this._cvLock && !this.cutsceneActive) {
          this.blUpdateCombo(dt);
          this.blUpdateClutter();
        }
      }
    },

    // Resolve a fall, the prone hold and the weight transfer back to the
    // feet within the existing CC window. No extra stun or AI lock.
    blRecovery(m, dt) {
      const c = m.cc;
      if (ccSt(m) !== 2) { m._blFloor = null; return 1; }
      if (!m._blFloor || c.down > m._blFloor.left + dt) {
        m._blFloor = { span: c.down, left: c.down };
      }
      const F = m._blFloor;
      F.left = c.down;
      const fall = Math.min(T.fallTime, F.span * 0.28), up = Math.min(T.getUp, F.span * 0.56);
      return 1 - ease((F.span - F.left) / fall) * ease(F.left / up);
    },

    updateEntityPose(m, dt) {
      // The gold player marker is parented to the jumping mesh. Keep it
      // flat on the landing point even while the hero pitches in mid-air.
      if (m === this.player && m.meshRoot && (m._blMarker || (!m.grounded && !this._cvLock))) {
        const root = m.meshRoot;
        const ring = m._blMarker || root.children.find(o=>o.geometry?.type === 'RingGeometry');
        if (ring) {
          if (m.grounded || m.dead || this._cvLock || m._mount || m._swim || this.cutsceneActive) {
            ring.position.set(0,.03,0); ring.quaternion.identity(); m._blMarker = null;
          } else {
            m._blMarker = ring;
            ring.quaternion.copy(root.quaternion).invert();
            ring.position.set(0,.03-m.pos.y,0).applyQuaternion(ring.quaternion);
          }
        }
      }
      const rise = this._blRise;
      if (m === this.player && this._blEdges?.action) {
        const edges = this._blEdges;
        edges.mesh.visible = false;
        if (edges.action !== rise) {
          edges.count = 0; edges.action = edges.primary = edges.offhand = null;
        }
      }
      if (rise && m === rise.p) {
        restoreBody(rise);
        const result = orig.updateEntityPose.call(this,m,dt);
        this.blPoseRise(rise,dt);
        return result;
      }
      const vault = this._blVault;
      if (vault && m === vault.p) {
        // Restore before the mixer. Unchanged tracks may not be rewritten by Three.
        restoreBody(vault);
        const result = orig.updateEntityPose.call(this,m,dt);
        if (!this.blBlocked()) poseVault(vault,m,this,dt);
        return result;
      }
      if (!this._cvLock && m.typeKey && !m.dead && !m.isBoss && m.actions &&
          (m._rx || m._blPose || ccSt(m)) && family(m) === 'humanoid') {
        this.blRigPose(m, dt);
      }
      return orig.updateEntityPose.call(this, m, dt);
    },

    blRigPose(m, dt) {
      const A = m.actions, c = m.cc, st = ccSt(m);
      if (!m._blRig || m._blRig.actions !== A) {
        const clips = reactionClips(A);
        if (!clips) return;
        if (clips.wake) A.BLWake = m.mixer.clipAction(clips.wake);
        if (clips.air) A.BLHit = m.mixer.clipAction(clips.air);
        m._blRig = { actions: A, prone: clips.prone };
      }
      const falling = st === 1 && (c.slam || c.vy < -T.fallSpeed);
      const rx = m._rx;
      let name, frame;
      if ((st === 2 || falling) && A.BLWake) {
        name = 'BLWake';
        frame = falling ? 0.52 + 0.36 * ease(c.y / T.hangTop) : this.blRecovery(m,dt);
      } else if (st === 1 || (rx && rx.t < T.recoilTime && !m.windupTimer)) {
        name = (st === 1 && A.Hit_Knockback) ? 'Hit_Knockback' : A.Hit_Chest ? 'Hit_Chest' : 'BLHit';
        const age = rx ? rx.t : c.air;
        frame = st === 1 ? 0.08 + 0.24 * ease(age / T.recoilTime) : ease(age / T.recoilTime);
      }
      if (name && A[name]) {
        if (m.activeAction !== A[name]) orig.playEntityAnim.call(this,m,name,true);
        const action = A[name];
        action.paused = true;
        action.time = frame * (action.getClip().duration - 0.001);
        m._blPose = name;
      } else if (m._blPose) {
        if (m.activeAction === A[m._blPose]) orig.playEntityAnim.call(this,m,this.getEntityIdleAnim(m),true);
        m._blPose = null;
      }
    },

    updateMobVisualsPost(dt) {
      orig.updateMobVisualsPost.call(this, dt);
      if (this._cvLock) return;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i], R = m.meshRoot, c = m.cc;
        if (!R || !R.visible || m.dead) continue;
        const st = ccSt(m), air = st === 1;
        if (!m._rx && m._blLand === undefined && !m._blPivot && !m._blWasAir && !m._blDown && !m._blSq && !m._blBrute && !c) continue;
        const kind = family(m), profile = T.reactions[kind];
        const rx = m._rx, h = m.desiredHeight || 1.4;
        let squash = 0, lift = 0, pitch = 0;
        // R.position aliases m.pos. Never accumulate recoil or tumble into it.
        // Core restores the root yaw before this hook. Replace the generic CC tilt.
        if (c && c.tilt > 0.01) R.rotation.x = 0;
        if (air) {
          const speed = clamp(c.vy / T.launchVy, -1, 1);
          const turn = ease(c.air / T.tumbleTime);
          pitch = -profile.tilt * (0.64 + 0.36 * speed);
          if (c.blRise && !c.slam) {
            // Hold freezes c.air. Use a separate visual clock so recoil settles.
            c.blRiseAge = (c.blRiseAge || 0) + dt;
            const kick = ease(c.blRiseAge/.1) * (1-ease((c.blRiseAge-.1)/.38));
            pitch -= kick * (kind === 'slime' ? .41 : .67);
          }
          if (kind === 'light') pitch -= turn * Math.PI * 2;
          if (c.slam) pitch += 0.46;
          squash = -profile.spring * Math.abs(speed);
          m._blWasAir = true;
        } else if (m._blWasAir) {
          m._blWasAir = false; m._blLand = 0;
        }
        if (st === 2) {
          const rest = 1 - this.blRecovery(m,dt);
          // Cancel the base CC lift and settle hoverers onto the floor.
          lift -= (0.12 + (m.hover ? m._hy || 0 : 0)) * rest;
          if (kind === 'slime') squash += profile.land * rest;
          else if (!m._blRig?.prone) {
            pitch -= profile.prone * rest;
            if (kind === 'humanoid') lift -= h * T.floorSink * rest;
          }
          m._blDown = true;
        } else if (m._blDown) {
          m._blDown = false; m._blFloor = null;
        }
        if (rx) {
          rx.t += dt;
          const w = rx.t < T.recoilPeak ? ease(rx.t/T.recoilPeak) : Math.exp((T.recoilPeak - rx.t) / (rx.d || T.recoilDecay));
          const strength = (rx.pop ? 1 : rx.s) * w;
          if (air && rx.bend) {
            pitch += rx.bend * w;
            lift -= rx.bend * w * .13;
          }
          squash += profile.squash * strength + (rx.q || 0) * w;
          if (rx.x || rx.z) R.rotateOnWorldAxis(_ax.set(rx.z, 0, -rx.x).normalize(), profile.lean * strength);
          if (rx.tw) R.rotateOnWorldAxis(_up, rx.tw * w * profile.twist);
          if (rx.t > (rx.life || T.recoilTime)) m._rx = null;
        }
        if (m._blLand !== undefined) {
          m._blLand += dt;
          const phase = m._blLand / T.landTime;
          squash += profile.land * Math.cos(phase * 2 * Math.PI) * Math.exp(-phase * 4);
          if (phase >= 1) m._blLand = undefined;
        }

        // Pivot around the body instead of the feet, keeping the hitbox and plate stable.
        const model = m.glbNode;
        if (model && !m._hopOn && (pitch || lift || m._blPivot)) {
          const pivot = h * T.pivot;
          model.rotation.x = pitch;
          model.position.y = (m.hover ? (m._hy || 0) : 0) + lift + pivot * (1 - Math.cos(pitch));
          model.position.z = -pivot * Math.sin(pitch);
          m._blPivot = !!(pitch || lift);
        }
        if (!m._hopOn && !m._windup) {
          const b = m._blBrute ? T.bruteScale : 1;
          const y = clamp(1 - squash, 0.56, 1.2), x = 1 / Math.sqrt(y);
          if (Math.abs(squash) > 0.003) { R.scale.set(b*x,b*y,b*x); m._blSq = true; }
          else if (m._blSq || b !== 1) { R.scale.set(b,b,b); m._blSq = false; }
        }
      }
    }
  });

  // Restrict the effect budget to hero casts and their delayed vfxLater jobs.
  // Boss warnings, enemy slams, environment effects and story cues use the same
  // pools and must keep their full size. A contact spark is never a ground rune.
  const quiet = g => !g._cvLock && !g.cutsceneActive &&
    (g._blFx || g._blContact || (g._blFightCls && g.blInFight() && g._blHitFx));
  const skillFx = (g, fn, args) => {
    const previous = g._blFx;
    g._blFx = true;
    try { return fn.apply(g, args); } finally { g._blFx = previous; }
  };
  const later = GP.vfxLater;
  GP.vfxLater = function (sec, fn) {
    if (!this._blFx) return later.apply(this, arguments);
    return later.call(this, sec, () => skillFx(this, fn, []));
  };
  const contact = GP.combatContact;
  GP.combatContact = function (mob, dir, crit, heavy, attacker) {
    this._blHitFx = attacker === this.player;
    try { return contact.apply(this, arguments); } finally { this._blHitFx = false; }
  };
  // Two reusable terrain-following layers: broken, scorched ground, and the heat inside it.
  // The heat cools and dies first, so the scar outlives the flash.
  function makeFault(scene,red) {
    const S=1024,dark=document.createElement('canvas'),hot=document.createElement('canvas');
    dark.width=dark.height=hot.width=hot.height=S;
    const D=dark.getContext('2d'),H=hot.getContext('2d');
    let seed=183;
    const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const soot=D.createRadialGradient(S/2,S/2,0,S/2,S/2,S*.4);
    soot.addColorStop(0,'rgba(14,9,7,.62)');soot.addColorStop(.45,'rgba(14,9,7,.30)');soot.addColorStop(1,'rgba(14,9,7,0)');
    D.fillStyle=soot;D.fillRect(0,0,S,S);
    const paths=[];
    const walk=(x,y,a,len,w,depth)=>{
      const pts=[[x,y,w]],n=Math.max(4,Math.round(len/13));let dir=a;
      for(let i=1;i<=n;i++){
        dir+=(rnd()-.5)*1.15;dir+=(a-dir)*.42;
        x+=Math.cos(dir)*len/n;y+=Math.sin(dir)*len/n;
        const k=1-i/n;
        pts.push([x,y,w*(k*.86+.05)*(.55+rnd()*.9)]);
        if(depth<3&&i>1&&i<n&&rnd()<(depth?.16:.24))walk(x,y,dir+(rnd()<.5?-1:1)*(.55+rnd()*.7),len*k*(.35+rnd()*.35)+16,w*k*.6,depth+1);
      }
      paths.push(pts);
    };
    for(let i=0;i<8;i++)walk(S/2,S/2,Math.PI*2*(i+rnd()*.7)/8,S*(.30+rnd()*.13),17,0);
    // Short arcs join the arms and lift loose plates of ground between them.
    for(let i=0;i<9;i++){const a=rnd()*6.28,r=S*(.09+rnd()*.17);walk(S/2+Math.cos(a)*r,S/2+Math.sin(a)*r,a+1.57,S*(.05+rnd()*.07),6,2);}
    const stroke=(c,scale,add,style,dx=0,dy=0)=>{
      c.strokeStyle=style;c.lineCap='round';
      for(const q of paths)for(let i=1;i<q.length;i++){
        const w=q[i][2]*scale+(q[i][2]>1.2?add:add*.3);if(w<.35)continue;
        c.lineWidth=w;c.beginPath();c.moveTo(q[i-1][0]+dx,q[i-1][1]+dy);c.lineTo(q[i][0]+dx,q[i][1]+dy);c.stroke();
      }
    };
    stroke(D,1.5,7,'rgba(18,12,9,.20)');
    stroke(D,1.1,2.5,'rgba(196,176,150,.34)',-2.4,-2.4); // lit lip on one side gives the crack depth
    stroke(D,1,1.6,'rgba(9,6,5,.95)');
    H.globalCompositeOperation='lighter';
    H.filter='blur(9px)';stroke(H,1.6,4,red?'rgba(255,46,8,.34)':'rgba(255,120,16,.32)');
    H.filter='blur(2px)';stroke(H,.62,0,red?'rgba(255,74,14,.75)':'rgba(255,150,34,.75)');
    H.filter='none';stroke(H,.26,0,red?'rgba(255,190,110,.85)':'rgba(255,232,170,.85)');
    const geo=new THREE.PlaneGeometry(2.5,2.5,26,26);geo.rotateX(-Math.PI/2);geo.translate(0,.012,0);
    const layer=(cv,extra)=>{
      const map=new THREE.CanvasTexture(cv);map.encoding=THREE.sRGBEncoding;map.anisotropy=4;
      return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,...extra});
    };
    const mesh=new THREE.Mesh(geo,layer(dark,{}));
    const glow=new THREE.Mesh(geo,layer(hot,{blending:THREE.AdditiveBlending,fog:false}));
    for(const o of [mesh,glow])o.frustumCulled=false;
    mesh.name='Vanguard ground fracture';mesh.renderOrder=2;glow.renderOrder=3;
    mesh.add(glow);mesh.visible=false;scene.add(mesh);
    return {mesh,glow,red,age:0};
  }

  function tickFault(g,dt){
    const fx=g._blFault;
    if(!fx?.mesh.visible)return;
    const mesh=fx.mesh;
    fx.age+=dt;
    if(!g.blFractureHero(fx.p)||fx.age>=T.faultTime){
      mesh.visible=false;fx.p=null;return;
    }
    const r=fx.radius*(1-.91*Math.pow(1-Math.min(1,fx.age/.19),3));
    mesh.scale.set(r,1,r);
    const u=fx.age/T.faultTime;
    mesh.material.opacity=Math.min(1,(1-u)*1.64);
    const heat=Math.pow(Math.max(0,1-u*1.5),1.9);
    fx.glow.material.color.setRGB(1.3*heat,1.3*Math.pow(heat,1.35),1.3*Math.pow(heat,1.8));
  }

  GP.blFractureHero=function(ent){
    return ent===this.player && ent &&
      ((ent.classId==='vanguard' && T.vanguardFracture) ||
       (ent.classId==='berserker' && T.berserkerFracture)) &&
      !this._cvLock && !this.cutsceneActive && this.isInWorld && !ent.dead;
  };

  // Phalanx Standard. A single indexed draw, including the ferrule, guard,
  // pole, faceted gilt wings, sunstone, and hem. Share the geometry and
  // program across casts. Only the per-zone clock differs for overlapping flags.
  function standardAsset(g){
    if(g._blStandard)return g._blStandard;
    const xyz=[],uv=[],part=[],idx=[];
    function point(x,y,z,k,u=0,v=0){
      xyz.push(x,y,z);uv.push(u,v);part.push(k);return part.length-1;
    }
    // Rings of the staff or transverse yoke. Gold, blued steel and inset enamel.
    function turned(profile,k,bar=false){
      const n=10;
      let start=part.length;
      for(const [y,r] of profile){
        for(let i=0;i<n;i++){
          const a=i*2*Math.PI/n, x=r*Math.sin(a), z=r*Math.cos(a);
          point(bar?y:x,bar?3.26+x:y,z,k);
        }
        if(part.length>start+n){
          const base=part.length-2*n;
          for(let i=0;i<n;i++){
            const a=base+i,b=base+(i+1)%n;
            idx.push(a,b,a+n,b,b+n,a+n);
          }
        }
      }
    }
    // A raised bevel on both faces keeps the metal legible in a reverse shot.
    function lozenge(x,y,rx,ry,depth,k,tilt=0,z=0){
      const a=point(x,y+ry,z,k), b=point(x+rx,y+tilt,z,k);
      const c=point(x,y-ry,z,k),d=point(x-rx,y-tilt,z,k);
      for(const side of [-1,1]){
        const mid=point(x,y,z+side*depth,k);
        idx.push(mid,a,b,mid,b,c,mid,c,d,mid,d,a);
      }
    }
    turned([[-.12,.11],[.16,.105],[.33,.064],[.55,.05],[2.91,.035],[3.4,.05]],1);
    turned([[.01,.22],[.055,.22],[.093,.165],[.138,.13],[.18,.15],[.23,.08],[.42,.06]],2);
    for(const y of [.49,.64,1.7,1.77,2.90,3.17,3.31])
      turned([[y-.038,.048],[y,.076],[y+.038,.047]],2);
    turned([[-.83,.001],[-.72,.066],[-.68,.04],[.68,.04],[.72,.066],[.83,.001]],2,true);
    for(const side of [-1,1]){
      lozenge(.65*side,3.265,.05,.117,.054,2);
      for(let i=0;i<3;i++){
        const y=3.52-i*.073,rx=.25-i*.047,tip=.028+rx*2;
        for(const z of [-.036,.036]){
          const a=point(side*.035,y-.18,z,2),b=point(side*(tip-.116),y-.03,z,2);
          const c=point(side*tip,y+.092,z,2),d=point(side*.038,y-.093,z,2);
          const mid=point(side*rx,y-.079,z*2,2);
          idx.push(a,b,mid,b,c,mid,c,d,mid,d,a,mid);
        }
      }
      lozenge(.095*side,.295,.066,.26,.082,2,.076*side);
    }
    lozenge(0,3.565,.13,.377,.09,2);
    lozenge(0,3.40,.194,.197,.129,1);
    for(const z of [-.105,.105])lozenge(0,3.4,.087,.136,.063,3,0,z);
    // A continuous pleated banner with a real swallowtail silhouette.
    const nx=24,ny=19;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const u=i/nx,v=j/ny,edge=Math.abs(2*u-1);
      const y=3.25-v*(1.25+.265*edge);
      const a=point((u-.5)*(1.225-.14*v),y,.068,4,u,v);
      if(i&&j)idx.push(a-nx-2,a-1,a,a-nx-2,a,a-nx-1);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('part',new THREE.Float32BufferAttribute(part,1));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
    geo.boundingSphere.radius+=.35;
    const mat=new THREE.ShaderMaterial({
      side:THREE.DoubleSide,extensions:{derivatives:true},uniforms:{age:{value:0},fade:{value:1}},
      vertexShader:`
        #include <common>
        uniform float age,fade;
        attribute float part;
        varying vec2 cloth;
        varying vec3 eye;
        varying float kind,lightness;
        void main(){
          vec3 q=position;
          kind=part;cloth=uv;
          if(part>3.5){
            float loose=uv.y*uv.y, wind=age*3.55-uv.y*5.1+uv.x*5.;
            float pleat=uv.x*17.+sin(wind)*(.23+.64*loose);
            q.x+=loose*.084*sin(wind*.88);
            q.z+=(.017+.058*uv.y)*sin(pleat)+loose*(.18+.13*cos(wind));
            q.y+=loose*(.056*sin(wind+1.2)+.04);
            lightness=.80+.25*cos(pleat)+.08*sin(wind);
          }else{
            vec3 n=normalize(normalMatrix*normal);
            lightness=.26+.54*abs(dot(n,vec3(.38,.68,.62)))+.74*pow(abs(n.z),8.);
          }
          q.y+=.38*max(0.,1.-age*5.);
          vec4 world=modelMatrix*vec4(q,1.);
          // Sample at the base so the rigid crossbar stays straight on slopes.
          ${THREE.ShaderChunk.project_vertex.includes('TERRAIN_DISPLACE')?'world.y+=terrainHeightAt(modelMatrix[3].xz);':''}
          vec4 view=viewMatrix*world;
          eye=view.xyz;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        varying vec2 cloth;
        varying vec3 eye;
        varying float kind,lightness;
        uniform float age,fade;
        float band(float d,float w){float aa=max(.002,fwidth(d)*.6);return 1.-smoothstep(w-aa,w+aa,abs(d));}
        void main(){
          vec3 facet=normalize(cross(dFdx(eye),dFdy(eye)));
          float glint=pow(max(0.,dot(facet,normalize(vec3(.33,.36,1.)))),16.);
          float key=max(0.,dot(facet,normalize(vec3(.81,.53,.37))));
          vec3 gilt=vec3(.92,.52,.112),c;
          if(kind>3.5){
            vec2 p=vec2(abs(cloth.x-.5),cloth.y);
            float edge=min(.5-p.x,min(p.y,1.-p.y));
            float border=max(band(edge-.022,.014),band(edge-.057,.004));
            // Embroidered eight-point sun, blade and paired wing chevrons.
            vec2 d=vec2(p.x,(p.y-.39)*(1.+.42*p.x));
            float crest=band(length(d)-.172,.009);
            vec2 r=abs(d);
            vec2 s=abs(vec2(d.x+d.y,d.x-d.y))*.7071;
            float rays=min(min(r.x+.19*r.y,r.y+.19*r.x),
                           min(s.x+.29*s.y,s.y+.29*s.x));
            crest=max(crest,band(rays,.036)*(1.-smoothstep(.185,.21,length(d))));
            crest=max(crest,band(d.x,.021)*(1.-smoothstep(.3,.44,d.y))*step(0.,d.y));
            float wing=max(band(d.y+.63*d.x-.254,.023),band(d.y+.63*d.x-.333,.012));
            crest=max(crest,wing*smoothstep(.048,.11,d.x)*(1.-smoothstep(.32,.39,d.x)));
            crest=max(crest,band(p.x+abs(p.y-.827)-.055,.012));
            vec3 silk=mix(vec3(.009,.025,.072),vec3(.032,.148,.238),.55+.4*cos(5.*d.y));
            c=mix(silk,gilt*1.14,max(crest,border))*lightness;
            c+=vec3(1.,.76,.27)*(.44+.11*sin(age*4.))*exp(-68.*dot(d,d));
          }else{
            c=kind<1.5?vec3(.035,.079,.132)*lightness:gilt*(.19+.32*lightness+.93*key);
            if(kind>2.5)c=vec3(1.85,1.42,.52)*(.5+.75*key+.12*sin(4.*age));
            c+=vec3(1.,.86,.6)*glint*.86;
          }
          // A brief warm reveal and ordered fade preserve depth against the hero.
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(grain>min(1.,fade*1.65))discard;
          gl_FragColor=vec4(c+vec3(1.,.78,.28)*max(0.,1.-age*3.),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`
    });
    return g._blStandard=new THREE.Mesh(geo,mat);
  }
  GP.blPlantStandard=function(group,owner,clock){
    if(!T.phalanxStandard||owner?.classId!=='vanguard'||this._cvLock||this.cutsceneActive)return false;
    const asset=standardAsset(this),mesh=new THREE.Mesh(asset.geometry,asset.material);
    const yaw=owner===this.player?this.cameraYaw:owner.yaw;
    mesh.rotation.y=(yaw||0)-.16;
    // Leave the caster silhouette clear without moving the six-metre aura.
    mesh.translateX(.79);mesh.translateZ(-.31);
    mesh.name='Phalanx · Sunwing standard';
    mesh.onBeforeRender=()=>{
      const m=mesh.material;
      m.uniforms.age.value=clock.uTime.value;
      m.uniforms.fade.value=clock.uFade.value;
      m.uniformsNeedUpdate=true;
    };
    group.add(mesh);
    return true;
  };

  // The existing loading pass draws hidden proxies in small groups. Reuse
  // those buffers on contact (including the launcher and both axe traces).
  GP.blWarmCombat=function(addRoot,temporary){
    if(!this._blHudPrimed)primeBossHud(this);
    // Prime only the selected class's real overlay under the loading veil.
    // Release its layer promptly, especially on large desktop displays.
    if(!this._ultraLow && !document.body?.classList?.contains('touch-ui') &&
       !document.body?.classList?.contains('cr-noflash') && document.querySelector?.('#cr-lveil.on')){
      const fx=this.prepareSuperOverlay?.(this.player?.classId);
      if(fx){
        const layers = Array.isArray(fx) ? fx : [fx];
        for (const layer of layers) layer.classList.add('bl-prime-super');
        requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
          for (const layer of layers) layer.classList.remove('bl-prime-super');
        })));
      }
    }
    if(this.player?.classId==='vanguard'&&T.phalanxStandard)addRoot(standardAsset(this));
    const p=this.player;
    if(!p||!this.scene)return;
    if(T.ink)addRoot((this._blInk ||= makeInk(this.scene)).mesh);
    addRoot((this._blRiseFx ||= makeRiseFx(this.scene)).mesh);
    if(MELEE[p.classId]){
      addRoot(edgeBatch(this).mesh);
      if(!this._ultraLow && (p.classId==='berserker'?T.berserkerFracture:T.vanguardFracture))
        addRoot((this._blFault ||= makeFault(this.scene,p.classId==='berserker')).mesh);
    }
    // Transient materials (ghosts, marks, telegraphs, the vortex) normally
    // lose their last program reference at shore exit. Keep one fixed set
    // per game, excluding all model/bone textures and encounter rigs.
    const keep=this._blWarmMaterials ||= new Set();
    for(const mat of temporary)if(mat.isShaderMaterial || mat.isSpriteMaterial)keep.add(mat);
    if(this._ultraLow)return;
    // Build just this class's remaining effects in a detached scene. These
    // constructors register visuals only. No skills, entities, timers or hits.
    const demo=Object.create(this);
    const at=new THREE.Vector3(),root=new THREE.Group();
    demo.scene=root;demo.vfxSprites=[];demo.player=null;
    const hero={meshRoot:root,classId:p.classId};
    demo.odAura?.(hero,true);
    if(p.classId==='berserker')demo.frenzyAura?.(hero,true);
    if(RANGED[p.classId]){
      if(p.classId==='arcanist')demo.spawnChronoStasisDome(at);
      demo.spawnFrostCrystalStasis({meshRoot:root,pos:at});
      this._iceClusterGeo=demo._iceClusterGeo;
    }
    if(p.classId==='ranger')demo.spawnShadowDecoy(at,0,0,null,false);
    if(p.classId==='vanguard')demo.makePhalanxEffects(root);
    const blade=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,fog:false});
    root.add(new THREE.Mesh(this._projCoreGeo,blade));
    const map=this._soc?.glow||this._super?.magicTex;
    if(map)root.add(new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false})));
    root.traverse(o=>{if(o.material)keep.add(o.material);});
    // The warm draw uploads disposable preview geometry. Do not hold the
    // preview meshes, or dispose the shared projectile and ice geometry.
    const transient=this._blWarmDisposables=new Set();
    root.traverse(o=>{
      if(o.isMesh&&o.geometry!==this._projCoreGeo&&o.geometry!==this._iceClusterGeo)
        transient.add(o.geometry);
    });
    addRoot(root);
    // Later arenas may have no reflection probe. Match the actual RGB /
    // RGBA vertex layouts of cut scenery, including the alpha-tested leaves.
    const field=[new THREE.Mesh(this._projCoreGeo,blade)];
    // The existing plain proxy is double-sided. A front-facing, fogged
    // pickup/weapon instead links a separate cr-anime-v3 program, and
    // uncoloured basic effects can first appear on elite death.
    const plain=new THREE.MeshStandardMaterial();
    window.makeAnimeMaterial?.(plain);
    plain.side=THREE.FrontSide;
    for(const mat of [plain,new THREE.MeshBasicMaterial()]){
      const proxy=new THREE.Mesh(this._projCoreGeo,mat);
      keep.add(mat);addRoot(proxy);field.push(proxy);
    }
    if(this.makeSliceMat){
      const tile=new THREE.PlaneGeometry(1,1);
      const rgba=new THREE.PlaneGeometry(1,1);
      tile.setAttribute('color',new THREE.BufferAttribute(new Float32Array(12).fill(1),3));
      rgba.setAttribute('color',new THREE.BufferAttribute(new Float32Array(16).fill(1),4));
      transient.add(tile);transient.add(rgba);
      // Both shield and axe impacts can cut RGBA foliage on the first hit.
      if(MELEE[p.classId]){
        const basic=new THREE.MeshBasicMaterial({vertexColors:true});
        keep.add(basic);
        addRoot(new THREE.Mesh(rgba,basic));
      }
      // Cut foliage comes from sRGB GLTF albedo. The aura texture above
      // is linear and would silently select a different shader on impact.
      const albedo=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
      albedo.encoding=THREE.sRGBEncoding;albedo.needsUpdate=true;
      transient.add(albedo);
      for(const src of [{vertexColors:true},{vertexColors:true,alphaTest:.5},{vertexColors:true,map:albedo}]){
        const mat=this.makeSliceMat(src,1,0xff4e22,0x5a3b2a,null).mat;
        keep.add(mat);
        const mesh=new THREE.Mesh(src.map?rgba:tile,mat);
        field.push(mesh);addRoot(mesh);
      }
    }
    return field.map(o=>Object.create(o));
  };

  // Only replace the local cast's decorative layer. The original kit owns
  // targeting, cooldowns, real projectiles, decoy, vortex, freeze and damage.
  const playVfx=GP.playSkillVfx;
  if(playVfx)GP.playSkillVfx=function(p,slot,from,aim,local){
    if(!local||slot<2||slot>4||!rangedHero(this,p)||((slot===4&&p.classId==='ranger'||slot===2&&p.classId==='arcanist')&&!aim))
      return playVfx.apply(this,arguments);
    spellStroke(this,p,slot,from,aim);
  };
  // Additive ice used to blow out the whole target for four seconds,
  // burying both the clock sweep and subsequent hits. Keep the ice at
  // the feet, preserving the actual freeze timer and the shatter event.
  const freeze=GP.spawnFrostCrystalStasis;
  if(freeze)GP.spawnFrostCrystalStasis=function(mob){
    const start=this.vfxSprites?.length;
    const r=freeze.apply(this,arguments);
    const v=this.vfxSprites?.[start];
    if(v?.isCrystalStasis&&v.targetMob===mob&&rangedHero(this,this.player)){
      v.mesh.scale.y=mob.isBoss ? .56 : .68;
      v.iceMat.uniforms.uColor.value.multiplyScalar(T.iceIntensity);
      v.iceMat.uniforms.uCore.value.multiplyScalar(T.iceIntensity);
    }
    return r;
  };
  const mirror=GP.spawnChronoMirrorShatter;
  if(mirror)GP.spawnChronoMirrorShatter=function(at,owner){
    if(owner?.classId==='arcanist'&&rangedHero(this,owner)&&this._svx)return;
    return mirror.apply(this,arguments);
  };

  // Only an accepted command gets feedback. A buffered press waits for its
  // actual cast. The hotbar remains legible even behind a large boss.
  function castCue(g,p,slot){
    const red=p.classId==='berserker',bow=p.classId==='ranger',arc=p.classId==='arcanist';
    const color=bow?0x54eeb0:arc?0xb880ff:red?0xff5724:0xffba37;
    const key=slot==='mv_break'?g._moves?.ui?.mv_break:document.getElementById?.('slot-'+slot);
    // Rasterize a fixed halo once per button. Only its opacity animates.
    if(key?.appendChild && key.animate){
      let halo=key._blHalo;
      if(!halo || halo.parentNode!==key){
        halo=document.createElement('span');
        halo.style.cssText='position:absolute;inset:0;pointer-events:none;border-radius:inherit;opacity:0';
        halo.setAttribute('aria-hidden','true');
        key.appendChild(halo);
        key._blHalo=halo;
      }
      if(halo._blClass!==p.classId){
        halo._blClass=p.classId;
        halo.style.boxShadow='0 0 0 2px '+(bow?'#9effd6':arc?'#ebceff':red?'#ff9a63':'#ffde81')+
          ',0 0 16px '+(bow?'#30df99':arc?'#ac65ff':red?'#ef552d':'#ffbd4e');
      }
      halo._blAnim?.cancel();
      halo._blAnim=halo.animate([{opacity:1},{opacity:.56,offset:.56},{opacity:0}],{duration:410,easing:'ease-out'});
    }
    if(red && slot===3)g._blLandingFx=p;
    if(document.body?.classList?.contains('cr-noflash'))return;
    const hand=red||arc?p.handRightBone:p.handLeftBone;
    const at=p.pos.clone();at.y+=1.08;
    if(hand?.parent)hand.getWorldPosition(at);
    g.vfxFlash?.(at,1.48,color,0xfffbe1,.19);
    g.vfxSparks?.(at,6,{dir:_up,cone:.25,cols:[color,0xffefbd],
      speed:[1,3],life:[.09,.24],grav:5,width:.023});
  }

  // Only the visual waits for touchdown. The engine owns damage and movement.
  function tickLandingCue(g){
    const p=g._blLandingFx;
    if(!p)return;
    if(!g.blFractureHero(p)||p._mount||p._swim){g._blLandingFx=null;return;}
    if(p.leapTimer>0)return;
    g._blLandingFx=null;
    groundFracture(g,p.pos,false);
  }

  function groundFracture(g,center,breaker) {
    const red=g.player.classId==='berserker';
    const radius = breaker ? T.breakerFxRadius : T.seismicFxRadius;
    const lite = g._ultraLow || g.isSuperLite?.() || g.gfxQuality === 'low';
    const gold = red ? 0xff5120 : 0xffb326, pearl = red ? 0xffbe5e : 0xfff6c7;
    const at = new THREE.Vector3(center.x,.055,center.z);
    g.vfxGroundRing?.(at,.35,radius,gold,pearl,breaker?.42:.39);
    if(!lite)g.vfxShock?.(at,radius*.93,red?1.08:.78,gold,pearl,{r0:.4,dur:.36});
    if (g.scene && !g._ultraLow) {
      const old=g._blFault;
      if(old&&old.red!==red){
        old.mesh.parent?.remove(old.mesh);old.mesh.geometry.dispose();for(const o of [old.mesh,old.glow]){o.material.map.dispose();o.material.dispose();}g._blFault=null;
      }
      const fx=g._blFault||(g._blFault=makeFault(g.scene,red));
      fx.p=g.player;fx.age=0;fx.radius=radius;
      fx.mesh.position.copy(at);fx.mesh.rotation.y=g.player.yaw;
      fx.mesh.visible=true;tickFault(g,.012);
    }
    if (!lite) {
      g.spawnDebrisBurst?.(at.x,at.z,breaker?7:5,3.5,0x574135,
        {rim:radius*.38,spread:.29,startY:.08,spreadY:.15,up:4.2,scale:.22,life:.64});
    }
    at.y=.34;
    g.vfxSparks?.(at,lite?7:19,{dir:_up,cone:.14,cols:[gold,pearl],speed:[4.2,9.4],
      life:[.14,.4],grav:13,width:.036,jitter:.24});
    if (!document.body?.classList?.contains('cr-noflash')) g.vfxLight?.(at,5.4,gold,1.42,.32,.9);
  }

  const effects = {
    spawnShockwaveRing() {}, // forwards to vfxGroundRing
    spawnSlashArc() {},      // forwards to vfxArc
    vfxRune() { return false; },
    vfxPillar() { return false; },
    spawnLightPillar() { return false; },
    spawnShockPillars() { return false; },
    vfxFlash(a) {
      a[1] = Math.min(a[1], T.fxFlash);
      a[4] = Math.min(a[4] || 0.26, T.fxTime);
    },
    vfxArc(a) {
      const o = a[5] || {};
      a[2] = Math.min(a[2], T.fxArc);
      a[5] = { ...o, dur: Math.min(o.dur || 0.42, T.fxTime), r0: Math.max(o.r0 || 0, T.fxEdge) };
    },
    vfxGroundRing(a) {
      if (this._blHitFx || this._blContact) return false;
      a[1] *= T.fxScale; a[2] *= T.fxScale; a[5] = T.fxTime;
    },
    vfxShock(a) {
      a[1] *= T.fxScale; a[2] *= T.fxScale;
      a[5] = { ...a[5], dur: T.fxTime };
    },
    vfxSparks(a) {
      if (a[1] <= T.fxSparks) return;
      a[1] = T.fxSparks;
      a[2] = { ...a[2], width: T.fxWidth, life: [0.09, T.fxTime], speed: [3, 8] };
    },
    vfxLight(a) {
      a[1] = Math.min(a[1], 5); a[3] = Math.min(a[3], T.fxLight); a[4] = T.fxTime;
    },
    spawnVFXFlipbook(a) {
      if (a[0] === 'eldenring' || a[0] === 'bighit') return false;
      if (/^(impact|charged|explosion|vortex)$/.test(a[0])) { a[2] *= T.fxScale; a[3] *= T.fxScale; }
    }
  };
  for (const [name, tune] of Object.entries(effects)) {
    const fn = GP[name]; if (!fn) continue;
    GP[name] = function () {
      if (name === 'spawnShockPillars' && arguments[1]===5 && arguments[2]===2.2 &&
          rangedHero(this,arguments[5]) && arguments[3]===(this.player.classId==='ranger'?0x2ee68a:0xb266ff)){
        spellStroke(this,this.player,'mv_break',arguments[0]);
        return;
      }
      if (name === 'spawnShockPillars' && this.blFractureHero(arguments[5])) {
        const [at,count,radius,color] = arguments;
        const red = this.player.classId === 'berserker';
        const breaker = count === 5 && radius === 2.2;
        if (color === (red ? 0xff3b5c : 0xf3c86b)) {
          // The leap and Meteor Crash callbacks can both fire on a single
          // jump. One touchdown, observed in tickLandingCue, owns the VFX.
          if (red && ((count===7 && radius===2.9) || (count===9 && radius===4.2))) return;
          if (breaker || (!red && count===6 && radius===2.8)) {
            groundFracture(this,at,breaker);
            return;
          }
        }
      }
      // Seismic Slam and Crusher Leap also have a legacy setTimeout layer.
      // Recognise their exact decorations without filtering other casters.
      if (this._blSlamFx > 0 && !this._cvLock && !this.cutsceneActive) {
        const a = arguments;
        if (name === 'spawnShockPillars' && a[1] === 6 && a[2] === 2.8 && a[3] === 0xf3c86b) return;
        if (name === 'spawnVFXFlipbook' && ((a[0] === 'eldenring' && a[2] === 5.2 && a[4] === 0xffaa33) ||
            (a[0] === 'bighit' && a[3] === 0.5 && (a[4] === 0xf3c86b || a[4] === 0xff3b5c)))) return;
        if (name === 'spawnShockwaveRing' && (a[1] === 4.8 || a[1] === 4.6) && a[3] === 0.38) return;
        if (name === 'spawnSlashArc' && a[2] === 4.2 && a[3] === 0xffaa33) return;
      }
      if (quiet(this) && tune.call(this, arguments) === false) return;
      return fn.apply(this, arguments);
    };
  }

  // Impact often lands several frames after useSkill. Coalesce nested
  // reward saves within that synchronous impact only. Explicit flushes,
  // hero switches and failures retain the existing save semantics.
  for (const name of ['blTickAttack','updateProjectilesAndVFX']) {
    const fn=GP[name];
    GP[name]=function(dt) {
      if (this._deathSave || !this.mmoState ||
          (name==='blTickAttack' ? !this._blStrike : !this.projectiles?.length)) return fn.call(this,dt);
      const batch=this._blImpactBatch ||= {};
      batch.owner=this.mmoState; batch.dirty=false; batch.ringTracker=false;
      this._deathSave=batch;
      try { return fn.call(this,dt); }
      finally {
        this._deathSave=null;
        if (batch.dirty && this.mmoState===batch.owner) this.saveMMOState();
        batch.owner=null;
      }
    };
  }

  // Distinguish a loaded kit from one that can actually run a combo.
  let badge, lastState;
  function updateBadge(game) {
    if (!badge) return;
    const state = !game?.isInWorld ? 'Preview' :
      game._cvLock || game.player?._cvWake ? 'Combos unlock after Shipwreck Cove' :
      !game.isSimHost() ? 'Combos require solo or host' :
      game.cutsceneActive ? 'Cinematic' : 'Active';
    if (state === lastState) return;
    lastState = state;
    badge.textContent = 'COMBAT v2 · R' + revision + ' · ' + state;
  }
  // Only an explicit V2 test link should show the diagnostic badge.
  if (requested === 'v2') window.addEventListener('load', () => {
    badge = document.createElement('div');
    badge.id = 'cr-combat-status';
    badge.style.cssText = 'position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:9999;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;color:#ffe4a2;text-shadow:0 1px 3px #000,0 0 5px #000;white-space:nowrap;pointer-events:none';
    updateBadge(window.game);
    document.body.appendChild(badge);
  });
})();
