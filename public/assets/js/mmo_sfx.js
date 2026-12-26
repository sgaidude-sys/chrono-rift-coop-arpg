/* =============================================================================
 * Chrono-Rift — polished Sound banks with Freesound (CC0) fallbacks
 *
 *  Base samples load after the hero (assets/audio/sfx/fs/):
 *    hit_1 + impacts weapon hits, heavy contacts and criticals
 *    swing_0..2      sword whooshes; swing_heavy for heavy attacks
 *    body_fall_0..1  monster drops on death (replaces the generic rock crumble)
 *    parry_0..1      metal clang on perfect parry / blocked hits
 *    cr_<family>_hurt_0 / cr_<family>_death_0   creature voices for the nine
 *        monster families (critter, slime, beast, insect, undead, brute, demon,
 *        alien, drake) — they replace the old generated clips under the SAME
 *        keys, so mmo_audio's spatial creature-voice system plays them as-is.
 *  Every override falls back to the previous sound if a file failed to load.
 *  Credits: assets/audio/sfx/fs/CREDITS.txt
 * ============================================================================= */
(function () {
  'use strict';
  const AP = ChronoAudioEngine.prototype;
  const GP = ChronoRiftCoOpGame.prototype;
  const FAMS = ['critter', 'slime', 'beast', 'insect', 'undead', 'brute', 'demon', 'alien', 'drake'];
  const SFX = ['hit_1', 'swing_0', 'swing_1', 'swing_2', 'swing_heavy',
    'body_fall_0', 'body_fall_1', 'parry_0', 'parry_1', 'impact_low', 'impact_mid', 'impact_big',
    'gold_0', 'gold_1', 'gold_2', 'loot_grab', 'loot_item',
    'drop_rare', 'drop_epic', 'drop_legendary', 'drop_mythic',
    'potion_drink', 'forge_anvil_0', 'forge_anvil_1',
    'equip_weapon', 'equip_armor', 'salvage', 'chest_open',
    'quest_accept', 'quest_complete', 'level_up', 'shrine_heal', 'jump_whoosh',
    'ult_vanguard', 'ult_berserker', 'ult_arcanist', 'ult_ranger',
    'dragon_roar_flyby', 'dragon_roar_fierce', 'dragon_wings'];
  const VOICES = [];
  FAMS.forEach((f) => { VOICES.push(`cr_${f}_hurt_0`, `cr_${f}_death_0`); });
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Keep the base mix available for comparison without downloading a second
  // copy of every effect. Each group is a single gapless MP3. Values are
  // clip durations in ms, in file order, with 24 ms of silence on each side.
  const polished = typeof location === 'undefined' || new URLSearchParams(location.search).get('sfx') !== 'original';
  const cuts = ['p1_cut1', 'p1_cut2', 'p1_cut3'];
  const hits = ['p1_hit1', 'p1_hit2', 'p1_hit3'];
  const blocks = ['p1_block1', 'p1_block2'], parries = ['p1_parry1', 'p1_parry2'];
  const banks = {
    cove: {
      fs_dragon_roar_flyby: 3390, fs_dragon_roar_fierce: 3170, fs_dragon_wings: 2830,
      fs_dragon_growl: 850, fs_dragon_jet: 1900, fs_dragon_stomp: 1160, fs_skytear: 2380
    },
    travel: {
      step_grass_1: 290, step_grass_2: 290, step_gravel_1: 216, step_gravel_2: 216, step_metal_1: 308,
      step_metal_2: 308, step_stone_1: 256, step_stone_2: 256, step_sand_1: 310, step_sand_2: 325,
      water_enter: 1870, water_pull_1: 560, water_pull_2: 590
    },
    menu: {
      ui_hover: 86, ui_select: 228, ui_open: 310, ui_close: 260
    },
    loot: {
      fs_potion_drink: 910, fs_chest_open: 1140, fs_equip_armor: 480, fs_equip_weapon: 690,
      fs_forge_anvil_0: 480, fs_forge_anvil_1: 500, fs_salvage: 620,
      fs_gold_0: 245, fs_gold_1: 245, fs_gold_2: 245, fs_gold_pile: 375,
      fs_loot_grab: 305, fs_loot_grab_alt: 315, fs_loot_item: 510, fs_loot_relic: 665,
      fs_drop_rare: 540, fs_drop_epic: 830, fs_drop_legendary: 1190, fs_drop_mythic: 1500,
      fs_drop_chrono: 1700, fs_quest_accept: 615, fs_quest_complete: 1080,
      fs_level_up: 1490, fs_shrine_heal: 1370
    },
    actions: {
      p2_bow: 330, p2_volley: 535, p2_orb: 390, p2_lift: 670, p2_guard: 860, p2_axes: 745
    },
    abilities: {
      p3_rush: 555, p3_banner: 1310, p3_vault: 595, p3_rain: 1240, p3_blink: 715,
      p3_freeze: 1480, p3_leap: 1060, p3_frenzy: 1310
    },
    kinetic: {
      p3_roll_a: 540, p3_roll_b: 530, p3_land: 337, p3_guard: 820, p3_stagger: 630,
      p3_lift: 462, p3_spike: 597, p3_cast: 415, p3_signal: 345
    },
    hostiles: {
      p3_ember: 390, p3_slime: 330, p3_claw: 300, p3_maul: 480, p3_bones: 355
    },
    passage: {
      p3_flyby: 1370, p3_landing: 1060, p3_burn: 910, p3_tether: 1160,
      p3_sunrise: 2060, p3_gate: 1580, p3_portalstep: 1260
    },
    hamlet: { p7_smith:1730, p7_vials:1170, p7_crates:1310, p7_latch:1490, p7_font:1820 },
    wilds: { p7_song:1330, p7_flit:770, p7_cricket:1410, p7_owl:1740, p7_gull:1560, p7_leaves:1060 },
    depths: { p7_scree:1540, p7_drips:1920, p7_below:2420, p7_links:1690, p7_draft:2630 },
    gusts: { p7_sand:3840, p7_snow:4880, p7_cinder:3730, p7_pull:3910 },
    omens: {
      p6_root: 792, p6_pod: 652, p6_heave: 784, p6_rock: 945, p6_shear: 463,
      p6_dash: 636, p6_meteor: 810, p6_nova: 1110, p6_fan: 567, p6_rift: 908
    },
    duels: {
      p6_lash_draw: 755, p6_lash_snap: 535, p6_crown: 990, p6_azure_scar: 1050,
      p6_azure_break: 1190, p6_epoch: 1310
    },
    claims: {
      rc_ready: 435, rc_claim: 870, rc_gift: 635, rc_daily: 795, rc_bounty: 695
    },
    market: {
      p6_denied: 215, p6_brew: 680, p6_sell: 480, p6_buy: 365, p6_crack: 435, p6_prize: 910
    },
    survival: {
      p5_hurt_a: 334, p5_hurt_b: 353, p5_crush: 564, p5_pulse: 875, p5_save: 1180, p5_fall: 1400
    },
    story: {
      p5_check: 166, p5_lesson: 430, p5_tear: 820, p5_oak: 880, p5_fragment: 790, p5_relic: 1050
    },
    technique: {
      p5_count: 230, p5_duel: 540, p5_medal: 890, p5_charge: 340, p5_glint: 175, p5_drill: 365
    },
    mastery: {
      mp_node: 355, mp_keystone: 1030, mp_reset: 625, mp_point: 198, mp_rise: 1640, mp_settle: 1290
    },
    elements: {
      p4_electro_charged: 575, p4_overload: 710, p4_superconduct: 650, p4_freeze: 600,
      p4_melt: 545, p4_vaporize: 670
    },
    expedition: {
      xp_attune: 1040, xp_waypoint: 1220, xp_gate: 1460, xp_descend: 910, xp_clear: 845, xp_checkpoint: 1350
    },
    herald: {
      p4_signal: 720, p4_vanguard: 430, p4_ranger: 380, p4_arcanist: 525, p4_berserker: 450, p4_oath: 640
    },
    riding: {
      p3_saddle: 715, p3_unseat: 491, p3_takeoff: 1175, p3_wing_a: 592, p3_wing_b: 609,
      p3_canter_0: 475, p3_canter_1: 475, p3_canter_2: 475
    },
    bosses: {
      fs_boss_tick: 340, fs_boss_gears: 1100, fs_boss_portal: 1600, fs_boss_blade: 680
    },
    ultimates: {
      fs_ult_vanguard: 3000, fs_ult_berserker: 2600, fs_ult_ranger: 3400, fs_ult_arcanist: 3100
    },
    creatures: {
      vo_cr_alien_death_0: 1300, vo_cr_alien_hurt_0: 445, vo_cr_beast_death_0: 856,
      vo_cr_beast_hurt_0: 900, vo_cr_brute_death_0: 1600, vo_cr_brute_hurt_0: 553,
      vo_cr_critter_death_0: 900, vo_cr_critter_hurt_0: 450, vo_cr_demon_death_0: 1164,
      vo_cr_demon_hurt_0: 673, vo_cr_drake_death_0: 2200, vo_cr_drake_hurt_0: 1200,
      vo_cr_insect_death_0: 689, vo_cr_insect_hurt_0: 485, vo_cr_slime_death_0: 750,
      vo_cr_slime_hurt_0: 500, vo_cr_undead_death_0: 1600, vo_cr_undead_hurt_0: 514
    },
    spells: {
      arcane_orb: 1390, blink: 700, sfx_fire: 2386, fire_impact: 1760, fire_sizzle: 1800,
      fire_whoosh: 2400, goo_death: 1300, sfx_impact: 2161, ice_freeze: 1540, mecha_impact: 1600,
      rock_crumble: 2200, summon: 1840, ult_swell: 2500, xeno_death: 2200, chime: 750, sfx_swipe: 345
    },
    foley: {
      fs_impact_low: 830, fs_impact_mid: 780, fs_impact_big: 1350, fs_body_fall_0: 550,
      fs_body_fall_1: 740, fs_jump_whoosh: 320
    },
    combat: {
      p1_cut1: 240, p1_cut2: 265, p1_cut3: 285, p1_swing: 480, p1_hit1: 235, p1_hit2: 240,
      p1_hit3: 245, p1_heavy: 535, p1_crit: 680, p1_block1: 290, p1_block2: 300, p1_parry1: 510, p1_parry2: 525
    }
  };
  const groupOf = Object.create(null);
  if (polished) for (const [group, entries] of Object.entries(banks)) {
    for (const key of Object.keys(entries)) groupOf[key] = group;
  }

  // Remove soft lead-in once at decode, preserving the packed master.
  // The three gallop takes then reach the first contact within 8–13 ms.
  const rideTrimMs = { p3_saddle:22, p3_canter_0:35, p3_canter_1:10, p3_canter_2:37 };
  async function decodeBank(a, name) {
    const ctx = a.ctx, combat = name === 'combat';
    const path = combat ? 'combat-p1' : 'polish/' + name;
    const response = await fetch(a.base + 'sfx/' + path + '.mp3?v=' + (name === 'loot' ? 3 : 1));
    if (!response.ok) return;
    const bank = await ctx.decodeAudioData(await response.arrayBuffer());
    const entries = Object.entries(banks[name]);
    // Combat uses fixed 768 ms slots for the interchangeable takes.
    const span = ms => combat ? 768 : ms + 48;
    const expected = entries.reduce((total, [,ms]) => total + span(ms), 0) / 1000;
    if (ctx !== a.ctx || bank.duration < expected - .005 || bank.duration > expected + .095) return;
    const hz = bank.sampleRate, clips = {};
    const channels = Array.from({length:bank.numberOfChannels}, (_,i) => bank.getChannelData(i));
    // A decoder without gapless support may retain one frame of MP3 priming.
    const pad = bank.duration - expected > .03 ? 1105 / 48000 : 0;
    let cursor = 24;
    for (const [key, ms] of entries) {
      const trim = rideTrimMs[key] || 0;
      const start = Math.round(((cursor + trim) / 1000 + pad) * hz);
      const length = Math.round((ms - trim) * hz / 1000);
      const clip = ctx.createBuffer(channels.length, length, hz);
      channels.forEach((ch, i) => {
        const out = clip.getChannelData(i);
        out.set(ch.subarray(start, start + length));
        if (trim) for (let j=0, n=Math.round(.003*hz); j<n; j++) out[j] *= j/n;
      });
      clips[key] = clip;
      cursor += span(ms);
    }
    // Publish a complete group at once and release the packed decode.
    Object.assign(a.buffers, clips);
    if (combat) a._combatMix = Object.create(null);
  }

  // Nothing in the first moments of play uses these sheets: they load once the hero can move, so they are
  // not part of what a new player downloads before playing. Longest wait: 60 s.
  const LATER = new Set(['ultimates', 'expedition', 'technique', 'elements', 'bosses']);
  let started = null;
  function playing() {
    return started || (started = new Promise(done => {
      let n = 0, clear = 0;
      const id = setInterval(() => {
        const g = window.game;
        clear = g && g.isInWorld && !g._lv && !g._assetHold && !g._cvPending && !g._epShot && !g.cutsceneActive && !g.isAnyModalOpen ? clear + 1 : 0;
        if (clear > 2 || ++n > 120) { clearInterval(id); done(); }
      }, 500);
    }));
  }

  function requestBank(a, name) {
    const requests = a._soundBanks || (a._soundBanks = Object.create(null));
    if (!requests[name]) requests[name] = (LATER.has(name) ? playing() : Promise.resolve()).then(() => decodeBank(a, name)).catch(() => null);
    return requests[name];
  }

  if (polished) {
    const load = AP.loadBuffer, init = AP.init;
    AP.preparePassage = function () {
      if (this.ctx) return requestBank(this, 'passage');
    };
    AP.prepareRiding = function () {
      if (this.ctx) return requestBank(this, 'riding');
    };
    const beds = { meadows: 'wild', whisperwood: 'wild', badlands: 'wind', frostpeak: 'wind', infernal: 'infernal' };
    AP.soundscape = function (id) { return beds[id] ? 'field_' + beds[id] : null; };
    AP.init = function () {
      const result = init.apply(this, arguments);
      if (this._entryBus) {
        this._entryBus.disconnect();
        this._entryBus.gain.value = 1;
        this._entryBus.connect(this.sfxGain);
        this._entryBus = null;
      }
      if (this.ctx) {
        requestBank(this, 'menu');
        requestBank(this, 'herald');
      }
      return result;
    };
    AP.loadBuffer = function (key, url) {
      if (!this.ctx || this.buffers[key] || this._loading[key]) return load.call(this, key, url);
      let ready;
      if (groupOf[key]) ready = requestBank(this, groupOf[key]);
      else if (key === 'amb_town' || key.startsWith('amb_field_')) {
        const file = key === 'amb_town' ? 'town' : key.slice(10);
        const path = this.base + 'sfx/polish/amb2_' + file + '.mp3?v=1';
        // A failed outdoor bed must not leave the previous zone audible.
        return load.call(this, key, path).then(buf => {
          if (buf) return buf;
          if (key === 'amb_town') return load.call(this, key, url);
          if (key === 'amb_field_infernal') return this.loadBuffer('amb_citadel', this.base + 'ambience/citadel.mp3');
          if (this.amb?.current === key.slice(4)) this.fadeZoneAmbience();
          return null;
        });
      }
      else if (key === 'amb_breach' || key === 'amb_catacombs') {
        // Load long loops separately, only on entry to the corresponding zone.
        ready = load.call(this, 'mix_' + key, this.base + 'sfx/polish/' + key.slice(4) + '.mp3?v=1')
          .then(buf => { if (buf) this.buffers[key] = buf; });
      } else return load.call(this, key, url);
      return this._loading[key] = ready.then(() => {
        if (this.buffers[key]) return this.buffers[key];
        delete this._loading[key];
        return load.call(this, key, url);
      });
    };
    if (!AP.playUI) AP.playUI = function (action) {
      if (!this.ctx || this.muted) return;
      if (action === 'loot') return this.playLootChime();
      const key = action === 'open' ? 'ui_open' : action === 'close' ? 'ui_close' : 'ui_select';
      this.playSample(key, 1, .28);
    };
  }

  function variation(a, keys) {
    const last = a._combatMix[keys[0]];
    const i = last === undefined ? Math.floor(Math.random() * keys.length)
      : (last + 1 + Math.floor(Math.random() * (keys.length - 1))) % keys.length;
    a._combatMix[keys[0]] = i;
    return keys[i];
  }

  const orig = {
    preloadSamples: AP.preloadSamples, playHit: AP.playHit, playSwing: AP.playSwing,
    playMonsterDeath: AP.playMonsterDeath, playPickup: AP.playPickup,
    playLootChime: AP.playLootChime, playJump: AP.playJump
  };
  const gorig = { perfectParry: GP.perfectParry, blockFx: GP.blockFx };

  // Load a file into a buffer key, replacing whatever is (or will be) cached there.
  AP.loadSfxOverride = function (key, url) {
    if (!this.ctx) return;
    if (groupOf[key]) return this.loadBuffer(key, url);
    const p = fetch(url)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(buf => buf && this.ctx.decodeAudioData(buf))
      .then((d) => { if (d) this.buffers[key] = d; return d || this.buffers[key] || null; })
      .catch(() => this.buffers[key] || null);
    this._loading[key] = p;          // a later loadBuffer(key) waits for this instead of the old file
  };

  AP.preloadSamples = function () {
    orig.preloadSamples.call(this);
    const b = this.base + 'sfx/fs/';
    const v = '?v=5';                // bump when a file is replaced under the same name
    SFX.forEach(k => this.loadSfxOverride('fs_' + k, b + k + '.mp3' + v));
    VOICES.forEach(k => this.loadSfxOverride('vo_' + k, b + k + '.mp3' + v));
    if (polished && this.ctx && !this._combatMixLoad) {
      this._combatMixLoad = Promise.all(['combat','actions','bosses','abilities','kinetic','hostiles','elements','expedition','survival','story','technique'].map(k => requestBank(this, k)));
      if (window.CR_IN_COVE) this.preparePassage();
      if (window.game?.player && window.game.mountUnlocked?.('land')) this.prepareRiding();
    }
  };

  AP.fsKey = function (base, n) {
    if (n) {
      const start = Math.floor(Math.random() * n);
      for (let i = 0; i < n; i++) { const k = `fs_${base}_${(start + i) % n}`; if (this.buffers[k]) return k; }
      return null;
    }
    return this.buffers['fs_' + base] ? 'fs_' + base : null;
  };

  // Local ranged attacks wait for the projectile to leave the hand. Remote
  // and untargeted attacks have no release callback and sound immediately.
  // Keep fixed contact times (including Crusher Leap at 360 ms and the
  // three Starfall waves). Each cast uses one source on the emitter bus.
  const abilities = {
    vanguard:  { 2:['p2_guard',.42], 3:['p3_rush',.41], 4:['p3_banner',.36] },
    ranger:    { 2:['p2_volley',.36], 3:['p3_vault',.36], 4:['p3_rain',.37] },
    arcanist:  { 2:['p2_lift',.31], 3:['p3_blink',.33], 4:['p3_freeze',.36] },
    berserker: { 2:['p2_axes',.35], 3:['p3_leap',.48], 4:['p3_frenzy',.34] }
  };
  if (polished) {
    const playSkill = AP.playSkillSfx;
    AP.playSkillSfx = function (cls, slot) {
      const cue = abilities[cls]?.[slot];
      if (!cue || !this.buffers[cue[0]]) return playSkill.call(this, cls, slot);
      const [key, level] = cue;
      if (this.ctx && !this.muted) this.playSample(key, 1, level);
      return true;
    };
    AP.playRoll = function () {
      if (!this.buffers.p3_roll_a) return false;
      if (!this.ctx || this.muted) return true;
      this._rollTake = !this._rollTake;
      this.playSample(this._rollTake ? 'p3_roll_a' : 'p3_roll_b', rnd(.98,1.025), .33);
      return true;
    };
    const passageLevel = { flyby:.42, landing:.48, burn:.36, tether:.29, sunrise:.27, gate:.28, portalstep:.38 };
    AP.playPassage = function (kind, side) {
      const key = 'p3_' + kind;
      if (!this.buffers[key]) return false;
      const ctx = this.ctx;
      if (!ctx || this.muted) return true;
      if (kind !== 'flyby' || !ctx.createStereoPanner || !Number.isFinite(side)) {
        this.playSample(key, 1, passageLevel[kind]);
      } else {
        // Pass the closest point of the flight 440 ms after the cue starts.
        const pan = ctx.createStereoPanner(), gain = ctx.createGain(), src = ctx.createBufferSource();
        pan.pan.setValueAtTime(-side, ctx.currentTime);
        pan.pan.linearRampToValueAtTime(side, ctx.currentTime + .88);
        src.buffer = this.buffers[key];
        gain.gain.value = passageLevel.flyby;
        src.connect(gain); gain.connect(pan); pan.connect(this._out());
        src.start();
      }
      return true;
    };
    const travelLevels = { xp_attune:.32, xp_waypoint:.36, xp_gate:.35, xp_descend:.31, xp_clear:.29, xp_checkpoint:.33 };
    AP.playExpedition = function (key) {
      // The graveyard calls warpToZone immediately after the defeat sound.
      if (key === 'xp_waypoint' && this.ctx && this.ctx.currentTime - this._fallAt < .25) return true;
      if (!travelLevels[key] || !this.buffers[key]) return false;
      if (!this.ctx || this.muted) return true;
      if (key === 'xp_clear' || key === 'xp_checkpoint') {
        const now = this.ctx.currentTime;
        if (now - this._levelAt < .5 || now - this._rewardAt < .25) return true;
        this._rewardAt = now;
      }
      this.playSample(key, 1, travelLevels[key]);
      return true;
    };
    AP.playReaction = function (name) {
      const key = 'p4_' + name;
      if (!this.buffers[key]) return false;
      if (!this.ctx || this.muted) return true;
      const stamps = this._reactionAt || (this._reactionAt = Object.create(null));
      const now = this.ctx.currentTime;
      if (now - stamps[key] < .12) return true;
      stamps[key] = now;
      this.playSample(key, 1, .48);
      return true;
    };
    AP.playCardHover = function () {
      if (!this.ctx || this.muted || this.ctx.currentTime - this._hoverAt < .15) return;
      this._hoverAt = this.ctx.currentTime;
      this.playSample('ui_hover', 1, .09);
    };
    const entryOff = a => a.muted || window.CR_CG?.muted || window.CR_CG?.adOn ||
      (typeof document !== 'undefined' && document.hidden);
    // Ambient one-shots share the voice duck, master mute and memory mix.
    // City sounds come from the buildings. Outside, choose one distant source
    // per interval. No looping emitters, scene traversal or background timers.
    const shops = [
      ['p7_smith', -10.95, 6.36, 24, .32], ['p7_vials', -11.2, 15.2, 16, .25],
      ['p7_crates', -10.4, 24.4, 19, .28], ['p7_latch', 13.2, 22.8, 20, .27],
      ['p7_font', 13, 13, 17, .31]
    ];
    // [base loop gain, playback speed, day sounds, optional night sounds].
    // Two pairs of zones share their recordings. Set the mix from the actual
    // region even when crossing a border doesn't change the loaded loop.
    const landscapes = {
      cove:        [1,1,['gull']],
      town:        [1,1,[]],
      meadows:     [1,1,['song','flit','leaves'],['cricket','flit']],
      whisperwood: [.87,.90,['leaves','song','flit'],['owl','cricket','leaves']],
      catacombs:   [1,1,['drips','scree','links','draft','below']],
      badlands:    [.80,.86,['sand','leaves','scree'],['sand','cricket','scree']],
      frostpeak:   [.83,1.06,['snow','draft','flit'],['snow','draft']],
      breach:      [.42,.97,['pull','below','draft']],
      infernal:    [.78,1,['cinder','scree','below']],
      citadel:     [.74,.94,['links','pull','draft']],
      depths:      [1,.93,['drips','scree','links','draft','below']]
    };
    const floorSounds = {
      badlands:['scree','draft','links'], frostpeak:['drips','draft','scree'],
      breach:['draft','below','scree'], infernal:['links','below','scree'],
      citadel:['links','draft','below']
    };
    const detailLevel = {
      song:.35, flit:.30, cricket:.25, owl:.34, gull:.36, leaves:.34,
      scree:.196, drips:.21, below:.224, links:.182, draft:.238,
      sand:.245, snow:.245, cinder:.225, pull:.24
    };
    const outdoorBed = {
      town:'town', catacombs:'catacombs', breach:'breach', citadel:'citadel'
    };
    function stopDetail(a) {
      const cur = a._ambientDetail;
      if (!cur) return;
      a._ambientDetail = null;
      const now = cur.src.context.currentTime;
      cur.gain.gain.setTargetAtTime(0, now, .045);
      cur.src.stop(now + .22);
    }
    function soundDetail(a, key, gain, pan, rate) {
      const ctx = a.ctx, src = ctx.createBufferSource(), bus = ctx.createGain();
      src.buffer = a.buffers[key];
      src.playbackRate.value = rate;
      bus.gain.value = gain;
      const stereo = ctx.createStereoPanner?.();
      src.connect(bus);
      if (stereo) {
        stereo.pan.value = pan;
        bus.connect(stereo);
        stereo.connect(a.ambGain);
      } else bus.connect(a.ambGain);
      a._ambientDetail = { src, gain:bus };
      src.onended = () => {
        if (a._ambientDetail?.src === src) a._ambientDetail = null;
        src.disconnect(); bus.disconnect(); stereo?.disconnect();
      };
      src.start();
    }
    function nearbyTown(a, state, night, now) {
      let best = .009, pick;
      for (const [key,x,z,range,level] of shops) {
        if (now - state.last[key] < 22 || (night && key !== 'p7_latch' && key !== 'p7_font')) continue;
        const s = a.spatial({x,z}, range);
        const score = level * s.gain * rnd(.7,1.2);
        if (score > best) { best = score; pick = {key, gain:level*s.gain*(night ? .62 : 1), pan:s.pan}; }
      }
      return pick;
    }
    function outsideDetail(a, state, choices, now, shelter) {
      const start = Math.floor(rnd(0, choices.length));
      for (let i=0; i<choices.length; i++) {
        const name = choices[(i + start) % choices.length], key = 'p7_' + name;
        const group = groupOf[key];
        const gap = name === 'below' ? 55 : name === 'owl' || name === 'gull' ? 28 : 13;
        if (now - state.last[key] < gap || (shelter && (group === 'gusts' || name === 'below'))) continue;
        // Never re-play an old scene on completion of a late download.
        if (!a.buffers[key] && a._soundBanks?.[group]) continue;
        let gain = detailLevel[name] * (shelter ? .57 : 1);
        if (group === 'depths') gain *= (1 - rnd(8,11.5) / 45) ** 2;
        return { key, gain, pan:rnd(.18,.63) * (state.side *= -1) };
      }
    }
    AP.updateEnvironment = function (game) {
      const ctx = this.ctx;
      if (!ctx || !this.ambGain || !game.player) return;
      const now = ctx.currentTime;
      const s = this._env || (this._env = { check:0, last:{}, side:1, next:0 });
      if (now < s.check) return;
      s.check = now + .20;
      const dp = game._dp, cove = game._cove?.on;
      const place = game._mmoZoneKey || game.currentZone;
      const zone = cove ? 'cove' : dp ? 'depths' : place === 'ashenvale_bastion' ? 'town' : place;
      const preset = landscapes[zone];
      if (!game.isInWorld || !preset) { stopDetail(this); s.zone = null; s.reflect = false; return; }
      // The Depths suppress the normal region event, and can return to the
      // same overworld region. Change just the ambience, never the music.
      if (s.depth !== !!dp) {
        if (dp) this.setAmbientBed('catacombs');
        else if (s.depth && !cove) this.setAmbientBed(this.soundscape(zone) || outdoorBed[zone]);
        s.depth = !!dp;
      }
      const night = !cove && !dp && (game.nightFactor || 0) > (s.night ? .34 : .62);
      const shelter = !cove && !dp && zone !== 'town' && game.moteU?.uShelter?.value > .55;
      const combat = this.bossActive || this.combatIntensity > 0 ||
        performance.now() - Math.max(game._lastCombatAt || -1e9, game._lastCombatTime || -1e9) < 3e3;
      const changed = s.zone !== zone || s.band !== dp?.band || s.night !== night;
      if (changed || (shelter && !s.safe)) {
        s.zone = zone; s.band = dp?.band; s.night = night;
        s.next = now + rnd(2.8,4.8);
        stopDetail(this);
      }
      const bed = this.amb;
      // The shore already has a wave-synchronised surf loop. Never retime it.
      if (!cove && bed?.src && !bed._coveHush &&
          (changed || s.loop !== bed.src || s.safe !== shelter || s.combat !== combat)) {
        const quietNight = night && (zone === 'town' || preset[3]);
        const level = preset[0] * (quietNight ? .70 : 1) * (shelter ? .68 : 1) * (combat ? .68 : 1);
        bed.gain.gain.setTargetAtTime(level, now, .85);
        bed.src.playbackRate.setTargetAtTime(preset[1] * (quietNight ? .93 : 1), now, 1.45);
        s.loop = bed.src;
      }
      if (!bed?.src || cove) s.loop = null;
      s.safe = shelter; s.combat = combat;
      const busy = combat || game.player.dead || game.isAnyModalOpen || game.cutsceneActive ||
        game._epShot || game._mq?.shot || game._mq?.finale || this.worldGain?.gain.value < .65 ||
        (cove && game._cvS?.step !== 'tut' && game._cvS?.step !== 'walk') ||
        this.isVoiceBusy?.() || entryOff(this) || ctx.state !== 'running';
      s.reflect = !busy && (zone === 'depths' || zone === 'catacombs');
      if (busy) {
        stopDetail(this);
        s.next = Math.max(s.next, now + 2);
        return;
      }
      if (now < s.next || this._ambientDetail) return;
      const choices = dp ? (floorSounds[dp.zone] || preset[2]) : (night && preset[3]) || preset[2];
      const detail = zone === 'town' ? nearbyTown(this, s, night, now) : outsideDetail(this, s, choices, now, shelter);
      if (!detail) { s.next = now + 2; return; }
      const {key,gain,pan} = detail;
      if (!this.buffers[key]) {
        this.prepareSfx(groupOf[key]);
        s.next = now + 1;
        return;
      }
      soundDetail(this, key, gain, pan, rnd(.965,1.035));
      s.last[key] = now;
      s.next = now + (zone === 'town' ? rnd(5.5,10) : rnd(8,15));
    };
    const footstep = AP.playFootstep;
    AP.playFootstep = function (surface) {
      return footstep.call(this, this._env?.depth ? 'stone' : surface);
    };
    // Two damped wall reflections from the SAME step source. No reverb
    // impulse, feedback loop, second footstep sample or combat send.
    AP.reflectStep = function (dry) {
      if (!this._stepWalls) {
        const ctx = this.ctx, filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2850;
        filter.Q.value = .35;
        for (const [time,level,pan] of [[.053,.14,-.53],[.092,.085,.58]]) {
          const wall = ctx.createDelay(.1), ret = ctx.createGain();
          wall.delayTime.value = time;
          ret.gain.value = level;
          filter.connect(wall); wall.connect(ret);
          const stereo = ctx.createStereoPanner?.();
          if (stereo) {
            stereo.pan.value = pan;
            ret.connect(stereo); stereo.connect(this.sfxGain);
          } else ret.connect(this.sfxGain);
        }
        this._stepWalls = filter;
      }
      dry.connect(this._stepWalls);
    };

    // These groups are cold until a fight, a transaction or a reward is near.
    AP.prepareSfx = function (group) {
      if (this.ctx && banks[group]) return requestBank(this, group);
    };
    const claimGains = { rc_ready:.245, rc_claim:.36, rc_gift:.28, rc_daily:.325, rc_bounty:.295 };
    AP.playClaim = function (key) {
      if (!this.buffers[key]) {
        this.prepareSfx('claims');
        return false;
      }
      if (!this.ctx || entryOff(this)) return true;
      const now = this.ctx.currentTime;
      // The deliberate click gets a latch even just after a notification.
      // Automatic notices yield to gear, rarity, level and simultaneous gifts.
      if (key !== 'rc_claim' && (now < this._dropUntil || now - this._rewardAt < .25 ||
          now - this._gearAt < .15 || now - this._levelAt < .5)) return true;
      this._rewardAt = now;
      this.playSample(key, 1, claimGains[key]);
      return true;
    };

    // Pairs are warning and contact, each [sample, pitch, gain].
    const bossCues = {
      swipe:   [null, ['p6_shear',1.2,.34]],
      cleave:  [['fs_boss_blade',.94,.30], ['p6_shear',.9,.54]],
      slam:    [['p6_heave',.89,.27], ['p6_rock',1,.55]],
      quake:   [['p6_heave',1.08,.26], ['p6_rock',.82,.51]],
      charge:  [['p3_rush',.78,.32], ['p6_dash',1,.47]],
      meteors: [['p6_heave',.81,.24], ['p6_meteor',1,.47]],
      nova:    [['fs_boss_portal',.80,.25], ['p6_nova',1,.48]],
      barrage: [['p2_orb',.78,.32], ['p6_fan',1,.43]],
      spin:    [['fs_boss_blade',1.14,.25], ['p6_shear',.8,.4]],
      summon:  [['fs_boss_portal',1.38,.23], ['p6_rift',1,.38]]
    };
    const fungusCues = {
      cleave:  [['p6_root',1.14,.38], ['p6_shear',.81,.39]],
      slam:    [['p6_root',.86,.4], ['p6_rock',.94,.49]],
      meteors: [['p6_root',.76,.38], ['p6_pod',1,.52]],
      summon:  [['p6_root',1.07,.31], ['p6_pod',.81,.4]]
    };
    AP.bossCues = function (m, key) {
      this.prepareSfx('omens');
      return (m.modelKey === 'sf/mycelord' && fungusCues[key]) || bossCues[key];
    };
    AP.prepareMastery = function () {
      if (this.ctx) return requestBank(this, 'mastery');
    };
    // Keep one-shot feedback on the existing effects bus. True means handled,
    // including muted or rate-limited cues, so a stock chime can't leak through.
    AP.playFeedback = function (key, gain, rate = 1, delay = 0) {
      if (!this.buffers[key]) return false;
      if (!this.ctx || entryOff(this)) return true;
      const now = this.ctx.currentTime;
      if (key === 'p5_fall') this._fallAt = now;
      if (key === 'p5_pulse') {
        // Only one warning on crossing the low-HP threshold. Avoid flutter
        // when regeneration or small damage ticks cross it repeatedly.
        if (now - this._pulseAt < 10 || now - this._rescuedAt < 1) return true;
        this._pulseAt = now;
      }
      if (key === 'p5_save') this._rescuedAt = now;
      this.playSample(key, rate, gain, delay);
      return true;
    };
    AP.playInjury = function (lost, maxHp, hp) {
      if (!this.buffers.p5_hurt_a) return false;
      // Rescue and defeat both have a contact baked into their own cue.
      if (!this.ctx || entryOff(this) || hp <= 0 || lost <= 0) return true;
      const heavy = lost > maxHp * .07;
      const now = this.ctx.currentTime;
      if (now - this._hurtAt < .115 && (!heavy || this._hurtHeavy)) return true;
      this._hurtAt = now;
      this._hurtHeavy = heavy;
      if (heavy) this.playSample('p5_crush', 1, .48);
      else {
        this._hurtTake = !this._hurtTake;
        this.playSample(this._hurtTake ? 'p5_hurt_a' : 'p5_hurt_b', 1, .39);
      }
      return true;
    };
    AP.playHerald = function (name) {
      if (entryOff(this)) return true;
      const key = 'p4_' + name;
      if (!banks.herald[key]) return false;
      if (!this.ctx) {
        try { this.init(); } catch (_) { return false; }
      }
      if (!this.ctx) return false;
      const id = this._heraldId = (this._heraldId || 0) + 1;
      const play = () => this.playSample(key, 1, name === 'oath' ? .31 : .30);
      if (this.buffers[key]) play();
      else {
        // Never deliver a stale click after a slow request or a newer pick.
        const at = performance.now();
        requestBank(this, 'herald').then(() => {
          if (id !== this._heraldId || entryOff(this) || performance.now() - at > 200) return;
          if (this.buffers[key]) play();
          else this.playSample(name === 'signal' ? 'ui_open' : 'ui_select', 1, .25);
        });
      }
      return true;
    };
    // The first click can precede the game instance. Prepare only the SFX
    // path in that gesture, then reuse its context and decode at engine init.
    let entry;
    window.CR_ENTRY_SFX = name => {
      try {
        const a = window.game?.audio;
        if (a) return a.playHerald(name);
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx || entryOff({}) || (window.CR_PICKING && !window.CR_CG?.ready)) return;
        if (!entry) {
          const ctx = new AudioCtx(), sfxGain = ctx.createGain();
          sfxGain.gain.value = .595;
          sfxGain.connect(ctx.destination);
          entry = Object.assign(Object.create(AP), { ctx, sfxGain, base:'assets/audio/', buffers:{}, emitterGain:1 });
        }
        entry.playHerald(name);
      } catch (_) { /* A denied audio gesture must never block a pick. */ }
    };
    ChronoAudioEngine.takeEntryContext = function (a) {
      if (!entry) return;
      const early = entry;
      entry = null;
      a._soundBanks = early._soundBanks;
      a.buffers = early.buffers;
      a._entryBus = early.sfxGain;
      return early.ctx;
    };
    AP.playMount = function (flying, on, pos) {
      if (!this.buffers.p3_saddle) {
        // Keep the original summon/blink when available. During a cold
        // decode, use a short ready cue and never replay the summon late.
        if (pos || this.buffers[on ? 'summon' : 'blink']) return false;
        const fallback = flying && on ? 'fs_jump_whoosh' : 'p3_land';
        if (!this.buffers[fallback]) return false;
        if (this.ctx && !this.muted) this.playSample(fallback, 1, .3);
        return true;
      }
      if (!this.ctx || this.muted) return true;
      const key = !on ? 'p3_unseat' : flying ? 'p3_takeoff' : 'p3_saddle';
      if (pos) this.playAt(key, pos, 1, .24, 38);
      else this.playSample(key, 1, .35);
      return true;
    };
    // Limit the audio queue to 4.25 seconds. On dismount, fade the active
    // contact and cancel every future stroke, including before its start.
    AP.stopRide = function (mt) {
      const r = this._ride;
      if (!r || (mt && r.mt !== mt)) return;
      this._ride = null;
      const now = r.ctx.currentTime;
      r.bus.gain.setTargetAtTime(0, now, .004);
      for (const beat of r.queue) beat.src.stop(beat.at > now ? now : now + .024);
    };
    const mute = AP.setMuted;
    AP.setMuted = function (off) {
      if (off) { this.stopRide(); stopDetail(this); }
      return mute.apply(this, arguments);
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (document.hidden && window.game?.audio) {
        window.game.audio.stopRide?.();
        stopDetail(window.game.audio);
      }
    });
    // React to accepted movement keys in the input task, even when the
    // next 3D update is expensive. The regular velocity check takes over
    // on the next update, including for touch controls and auto-pathing.
    AP.rideInput = function (g, key) {
      const mt = g.player?._mount;
      if (!mt || !g.isInWorld || g.isAnyModalOpen || g.cutsceneActive || g.player.dead) return;
      if (key && !/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/.test(key)) return;
      const k = g.keys || {};
      const x = (g.touchVec?.x || 0) + (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
      const z = (g.touchVec?.y || 0) + (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0);
      const moving = Math.hypot(x,z) > .05 || !!g._autoRun ||
        (!key && Math.hypot(g.player.vel?.x || 0, g.player.vel?.z || 0) > .8);
      this.playRideCycle(mt, moving);
    };
    AP.playRideCycle = function (mt, moving) {
      const ctx = this.ctx, fly = mt.id === 'fly';
      if (!ctx || this.muted || (!fly && !moving) || mt.disposed || !this.buffers.p3_saddle ||
          window.CR_CG?.muted || window.CR_CG?.adOn || (typeof document !== 'undefined' && document.hidden)) {
        if (this._ride) this.stopRide();
        return;
      }
      const now = ctx.currentTime;
      let r = this._ride;
      if (r && (r.mt !== mt || r.moving !== moving || r.ctx !== ctx)) {
        this.stopRide();
        r = null;
      }
      // Until the model is ready use the exported Gallop/Fly/Hover timings.
      const action = mt.cur && mt.cur !== (moving ? 'move' : 'idle') ? null : mt.active;
      const duration = action?.getClip().duration || (fly ? (moving ? 5/6 : 2) : 2/3);
      const cycle = Math.max(.38, duration / (fly && !moving ? 2 : 1));
      const period = cycle / (moving ? 1.25 : (mt.d?.idleRate || 1));
      if (!r) {
        const bus = ctx.createGain();
        bus.gain.value = fly ? (moving ? .175 : .088) : .22;
        bus.connect(this.sfxGain);
        r = this._ride = { mt, moving, ctx, bus, next:now, queue:[], take:0 };
        // First hoof contact is immediate. Wings lead the downstroke by the gust.
        if (fly) r.next += .39 * period;
      }
      while (r.queue.length && r.queue[0].end <= now) r.queue.shift();
      if (r.next > now + 3.55) return;
      if (r.next < now) r.next = now;
      // Ease drift into the tail of the queue. Never interrupt a sounding
      // stroke or quantize a late frame into a rapid cluster of hoofbeats.
      if (action && r.queue.length) {
        const drift = action.time / cycle + (r.next - now) / period - (fly ? .39 : 0);
        r.next += Math.max(-.035, Math.min(.035, (Math.round(drift) - drift) * period));
      }
      while (r.next <= now + 4.25) {
        const src = ctx.createBufferSource();
        const key = fly ? (r.take ? 'p3_wing_b' : 'p3_wing_a') : 'p3_canter_' + r.take;
        r.take = fly ? 1 - r.take : (r.take + 1 + Math.floor(Math.random()*2)) % 3;
        src.buffer = this.buffers[key];
        src.playbackRate.value = rnd(.98,1.02);
        src.connect(r.bus);
        const at = Math.max(now, r.next);
        src.start(at);
        r.queue.push({ at, src, end:at + src.buffer.duration / src.playbackRate.value });
        r.next = at + period;
      }
    };
    AP.playRelease = function (bow, powered) {
      if (!this.ctx || this.muted || !this.buffers.p2_bow) return;
      const key = bow ? (powered ? 'p2_volley' : 'p2_bow') : (powered ? 'p2_lift' : 'p2_orb');
      const level = bow ? (powered ? .36 : .32) : (powered ? .31 : .26);
      this.playSample(key, powered ? 1 : rnd(.975, 1.025), level);
    };
    AP.playBossCue = function (name, rate, vol, pos) {
      const key = name === 'sfx_impact' && rate >= 2 ? 'fs_boss_tick'
        : name === 'mecha_impact' ? 'fs_boss_gears' : name === 'summon' ? 'fs_boss_portal'
        : name === 'fs_swing_heavy' ? 'fs_boss_blade' : null;
      if (!key || !this.buffers[key]) return false;
      const speed = name === 'summon' ? Math.min(1.2, Math.max(.9, rate))
        : name === 'fs_swing_heavy' ? Math.min(1.22, Math.max(.87, rate)) : 1;
      if (pos) this.playAt(key, pos, speed, vol, 60);
      else this.playSample(key, speed, vol);
      return true;
    };
  }

  AP.playHit = function (isCrit = false, isHeavy = false) {
    if (!this.ctx || this.muted) return;
    if (!this._combatMix && !this.buffers.fs_hit_1 && !this.buffers.fs_impact_low) {
      return orig.playHit.call(this, isCrit, isHeavy);
    }
    // Collapse hit clusters, but let a critical cut through an ordinary hit.
    const now = this.ctx.currentTime, priority = isCrit ? 2 : isHeavy ? 1 : 0;
    if (now - this._hitTime < 0.055 && priority <= this._hitPriority) return;
    this._hitTime = now;
    this._hitPriority = priority;
    if (this._combatMix) {
      const key = isCrit ? 'p1_crit' : isHeavy ? 'p1_heavy' : variation(this, hits);
      if (this.playSample(key, rnd(.96, 1.045), isCrit ? .82 : isHeavy ? .71 : .59)) {
        this._combatContactTime = now;
      }
      return;
    }
    if (isCrit) {
      this.playSample('fs_hit_1', rnd(0.84, 0.96), 0.48);
      if (this.buffers.fs_impact_mid) this.playSample('fs_impact_mid', rnd(0.90, 1.02), 0.38, 0.015);
      else if (this.buffers.fs_impact_low) this.playSample('fs_impact_low', rnd(1.05, 1.15), 0.32);
      const ring = this.buffers.fs_parry_1 ? 'fs_parry_1' : (this.buffers.fs_parry_0 ? 'fs_parry_0' : null);
      if (ring) this.playSample(ring, rnd(1.18, 1.32), 0.20, 0.035);
    } else if (isHeavy) {
      this.playSample('fs_hit_1', rnd(0.78, 0.90), 0.44);
      if (this.buffers.fs_impact_mid) this.playSample('fs_impact_mid', rnd(0.96, 1.08), 0.34);
      if (this.buffers.fs_impact_low) this.playSample('fs_impact_low', rnd(0.87, 1.0), 0.27, 0.018);
    } else {
      this.playSample('fs_hit_1', rnd(0.92, 1.16), 0.38);
      if (this.buffers.fs_impact_low) this.playSample('fs_impact_low', rnd(1.25, 1.45), 0.16);
    }
  };

  AP.playSwing = function (isHeavy = false) {
    if (!this.ctx || this.muted) return;
    if (this._combatMix) {
      this.playSample(isHeavy ? 'p1_swing' : variation(this, cuts),
        isHeavy ? rnd(.91, 1) : rnd(.99, 1.08), isHeavy ? .55 : .39);
      return;
    }
    const k = isHeavy ? (this.fsKey('swing_heavy') || this.fsKey('swing', 3)) : this.fsKey('swing', 3);
    if (!k) return orig.playSwing.call(this, isHeavy);
    this.playSample(k, isHeavy ? rnd(0.86, 0.96) : rnd(0.98, 1.14), isHeavy ? 0.42 : 0.3);
  };

  // positional deaths (mmo_audio passes pos); the creature's own death cry is played separately
  AP.playMonsterDeath = function (modelKey = '', isBig = false, pos) {
    if (this._suppressDeath) return;
    if (!pos || !this.ctx || this.muted) return orig.playMonsterDeath.apply(this, arguments);
    const mk = modelKey || '';
    const fall = isBig ? (this.fsKey('body_fall_1') || this.fsKey('body_fall_0')) : this.fsKey('body_fall_0');
    if (mk.includes('alien') || mk.includes('imp') || mk.includes('blob') || mk.includes('slime') || !fall) {
      orig.playMonsterDeath.apply(this, arguments);          // goo / xeno layers already suit these
      return;
    }
    this.playAt(fall, pos, isBig ? 0.82 : rnd(0.95, 1.1), isBig ? 0.6 : 0.42, isBig ? 70 : 45, 0.06);
    if (isBig) this.playAt('sfx_impact', pos, 0.7, 0.45, 70);
  };

  // parries and blocks get a real metal clang on top of the existing ring
  GP.perfectParry = function () {
    const r = gorig.perfectParry ? gorig.perfectParry.apply(this, arguments) : undefined;
    const a = this.audio;
    if (a && a.ctx && !a.muted) {
      if (a._combatMix) a.playSample(variation(a, parries), rnd(.99, 1.04), .68);
      else if (a.fsKey('parry_0')) a.playSample('fs_parry_0', rnd(1.0, 1.08), 0.55);
    }
    return r;
  };
  GP.blockFx = function () {
    const r = gorig.blockFx ? gorig.blockFx.apply(this, arguments) : undefined;
    const a = this.audio;
    if (a && a.ctx && !a.muted) {
      if (a._combatMix) a.playSample(variation(a, blocks), rnd(.97, 1.03), .49);
      else if (a.fsKey('parry_1')) a.playSample('fs_parry_1', rnd(1.05, 1.18), 0.32);
    }
    return r;
  };

  // The long tail belongs to the discovery. Taking the item only closes
  // the pouch. Direct rewards without a preceding drop still get an accent.
  const dropKeys = [null, null, 'fs_drop_rare', 'fs_drop_epic', 'fs_drop_legendary',
    'fs_drop_mythic', 'fs_drop_chrono'];
  function discover(a, tier, now) {
    const key = dropKeys[Math.min(tier, 6)];
    if (!key || !a.buffers[key]) return false;
    if (now < a._dropUntil && tier <= a._dropTier) return true;
    a._dropUntil = now + Math.max(.38, a.buffers[key].duration * .82);
    a._dropTier = tier;
    // One chest can land several rarities in a single frame. Resolve the
    // loudest discovery once, before the next browser task, without a timer.
    if (!a._pendingDrop) {
      queueMicrotask(() => {
        const cue = a._pendingDrop;
        a._pendingDrop = null;
        if (!a.muted && a.ctx === cue.ctx) a.playSample(cue.key, 1, cue.level);
      });
    }
    a._pendingDrop = { key, level: tier >= 4 ? .39 : .33, ctx: a.ctx };
    return true;
  }
  function collect(a, gold, tier, announced) {
    const now = a.ctx.currentTime;
    if (gold) {
      const interval = now - (a._coinAt ?? -1);
      if (interval < .15) return;
      a._coinAt = now;
      const cluster = interval < .31;
      const pile = cluster && !a._pile;
      a._pile = pile;
      const quiet = cluster || now < a._dropUntil || now - a._gearAt < .25;
      if (!pile) a._coinId = ((a._coinId ?? 0) + 1 + Math.floor(Math.random()*2)) % 3;
      a.playSample(pile ? 'fs_gold_pile' : 'fs_gold_' + a._coinId, rnd(.96, 1.025), quiet ? .21 : .32);
      return;
    }
    // The rare reward callback and the pickup callback run in either order.
    if (now - a._gearAt < .155 && tier <= a._gearRank) return;
    const recent = now - a._gearAt < .09;
    a._gearAt = now;
    a._gearRank = tier;
    if (!announced && tier >= 2) discover(a, tier, now);
    if (recent) return;
    a._altGrip = !a._altGrip;
    const key = tier >= 4 ? 'fs_loot_relic' : tier >= 1 ? 'fs_loot_item'
      : a._altGrip ? 'fs_loot_grab' : 'fs_loot_grab_alt';
    a.playSample(key, rnd(.945, 1.02), tier >= 2 ? .265 : .345);
  }

  // Stock files and the built-in fallback remain available if a bank fails.
  AP.playPickup = function (kind = 'gold', rarityIdx = 0, announced = false) {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_gold_pile) return collect(this, kind === 'gold', rarityIdx, announced);
    if (kind === 'gold') {
      const k = this.fsKey('gold', 3);
      if (!k) return orig.playPickup && orig.playPickup.call(this, kind, rarityIdx);
      const now = this.ctx.currentTime;
      if (now - this._pkLast < 0.055) return;
      this._pkStreak = now - this._pkLast < 0.7 ? (this._pkStreak + 1) % 6 : 0;
      this._pkLast = now;
      const up = Math.pow(2, this._pkStreak / 12);
      this.playSample(k, rnd(0.97, 1.01) * up, 0.35);
      if (this._pkStreak % 3 === 2) this.playSample(k, 1.42, 0.13, 0.055);
      return;
    }
    const hasGrab = !!this.buffers.fs_loot_grab;
    const hasItem = !!this.buffers.fs_loot_item;
    if (!hasGrab && !hasItem) return orig.playPickup && orig.playPickup.call(this, kind, rarityIdx);
    const now = this.ctx.currentTime;
    // A pile of coins must never swallow the rare gear cue.
    if (now - this._gearLast < 0.085 && rarityIdx <= this._gearTier) return;
    this._gearLast = now;
    this._gearTier = rarityIdx;
    if (hasGrab) this.playSample('fs_loot_grab', rnd(0.94, 1.06), 0.36);
    if (rarityIdx >= 5 && this.buffers.fs_drop_mythic) this.playSample('fs_drop_mythic', 1.0, 0.42, 0.02);
    else if (rarityIdx >= 4 && this.buffers.fs_drop_legendary) this.playSample('fs_drop_legendary', 1.0, 0.42, 0.02);
    else if (rarityIdx === 3 && this.buffers.fs_drop_epic) this.playSample('fs_drop_epic', 1.0, 0.36, 0.02);
    else if (rarityIdx === 2 && this.buffers.fs_drop_rare) this.playSample('fs_drop_rare', 1.06, 0.32, 0.04);
    else if (rarityIdx >= 2 && hasItem) this.playSample('fs_loot_item', 1.06, 0.36, 0.02);
    else if ((rarityIdx === 1 || !hasGrab) && hasItem) this.playSample('fs_loot_item', 0.98, 0.24, 0.02);
  };

  AP.playLootChime = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_gold_pile) {
      const now = this.ctx.currentTime;
      if (now - this._rewardAt < .25 || now - this._gearAt < .15 || now - this._levelAt < .5) return;
      this._rewardAt = now;
      this.playSample('fs_loot_item', rnd(.96, 1.025), .33);
      return;
    }
    if (this.buffers.fs_loot_item) {
      this.playSample('fs_loot_item', rnd(0.97, 1.05), 0.38);
      return;
    }
    if (orig.playLootChime) return orig.playLootChime.call(this);
  };

  AP.playJump = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_jump_whoosh) {
      this.playSample('fs_jump_whoosh', rnd(0.94, 1.10), 0.26);
      return;
    }
    if (orig.playJump) return orig.playJump.call(this);
  };

  AP.playDropChime = function (rarityIdx = 0) {
    if (!this.ctx || this.muted) return false;
    if (this.buffers.fs_gold_pile) return discover(this, rarityIdx, this.ctx.currentTime);
    const key = rarityIdx >= 5 ? 'fs_drop_mythic'
      : (rarityIdx >= 4 ? 'fs_drop_legendary'
      : (rarityIdx === 3 ? 'fs_drop_epic'
      : (rarityIdx >= 2 ? 'fs_drop_rare' : null)));
    if (!key || !this.buffers[key]) return false;
    const vol = rarityIdx >= 5 ? 0.52 : (rarityIdx >= 4 ? 0.50 : (rarityIdx === 3 ? 0.42 : 0.34));
    this.playSample(key, 1.0, vol);
    return true;
  };

  AP.playPotion = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_potion_drink) this.playSample('fs_potion_drink', rnd(0.96, 1.04), 0.48);
    else this.playLootChime();
  };

  AP.playEquip = function (slot = 'weapon') {
    if (!this.ctx || this.muted) return;
    const isWep = slot === 'weapon' || slot === 'offhand' || slot === 'mainhand';
    const key = isWep ? 'fs_equip_weapon' : 'fs_equip_armor';
    if (this.buffers[key]) this.playSample(key, rnd(0.96, 1.05), isWep ? 0.44 : 0.46);
    else this.playLootChime();
  };

  AP.playForge = function (kind = 'temper') {
    if (!this.ctx || this.muted) return;
    const k = this.fsKey('forge_anvil', 2);
    if (k) {
      this.playSample(k, rnd(0.94, 1.06), 0.48);
      if (kind === 'reforge' && this.buffers.fs_drop_epic) this.playSample('fs_drop_epic', 1.12, 0.28, 0.08);
    } else {
      this.playLootChime();
    }
  };

  AP.playSalvage = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_salvage) this.playSample('fs_salvage', rnd(0.94, 1.06), 0.44);
    else this.playLootChime();
  };

  AP.playChestOpen = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_chest_open) this.playSample('fs_chest_open', rnd(0.97, 1.03), 0.50);
    else this.playLootChime();
  };

  AP.playLevelUp = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_loot_relic) {
      if (this.ctx.currentTime - this._levelAt < .55) return;
      this._levelAt = this.ctx.currentTime;
    }
    if (this.buffers.fs_level_up) this.playSample('fs_level_up', 1.0, 0.54);
    else this.playLootChime();
  };

  AP.playQuest = function (kind = 'complete') {
    if (!this.ctx || this.muted) return;
    const key = kind === 'accept' ? 'fs_quest_accept' : 'fs_quest_complete';
    if (this.buffers[key]) this.playSample(key, 1.0, 0.48);
    else this.playLootChime();
  };

  AP.playShrineHeal = function () {
    if (!this.ctx || this.muted) return;
    if (this.buffers.fs_shrine_heal) this.playSample('fs_shrine_heal', 1.0, 0.46);
    else this.playLootChime();
  };

  AP.playUltSfx = function (classId = 'vanguard') {
    if (!this.ctx || this.muted) return false;
    const key = 'fs_ult_' + classId;
    if (!this.buffers[key]) return this.playSample('fs_swing_heavy', 0.76, 0.4, 0, 'ultimate');
    this.playSample(key, 1.0, 0.56, 0, 'ultimate');
    return true;
  };

  // Time the transient to contact, separately from the cast's wind-up.
  const impactTails = {
    vanguard: ['fs_parry_1', 0.80], berserker: ['fs_swing_heavy', 0.74],
    arcanist: ['fs_shrine_heal', 0.68], ranger: ['fs_impact_mid', 1.33]
  };
  AP.playUltImpact = function (cls) {
    if (!this.ctx || this.muted || !impactTails[cls]) return;
    const [tail, rate] = impactTails[cls];
    this.playSample(this.buffers.fs_impact_big ? 'fs_impact_big' : 'fs_impact_low',
      cls === 'ranger' ? 1.14 : 0.86, 0.38, 0, 'ultimate');
    this.playSample(tail, rate, 0.21, 0.055);
  };

  AP.playDragonSfx = function (name, vol = 0.78, rate = 1.0) {
    if (!this.ctx || this.muted) return false;
    const key = 'fs_' + name;
    if (this.buffers[key]) {
      this.playSample(key, rate, vol);
      return true;
    }
    if (this._loading && this._loading[key]) {
      this._loading[key].then((buf) => {
        if (buf && this.ctx && !this.muted) this.playSample(key, rate, vol);
      });
      return true;
    }
    return false;
  };

  window.CR_SFX = { SFX, VOICES };
})();
