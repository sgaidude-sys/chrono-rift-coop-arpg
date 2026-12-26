// =============================================================================
// CHRONO-RIFT MMO AUDIO — spatial SFX, voice limiting, creature voices (Kokoro),
// hero grunts, boss voices & ability sounds, quest-giver voices.
// =============================================================================
(function () {
  'use strict';
  const M = window.MMO;
  const AP = ChronoAudioEngine.prototype;
  const GP = ChronoRiftCoOpGame.prototype;

  // ---------------------------------------------------------------------------
  // Engine: spatial playback + per-sound limits
  // ---------------------------------------------------------------------------
  // Music only yields to audible, admitted sources. A shared envelope per
  // cue family coalesces packs and multi-layer impacts on the audio clock.
  // [music priority, hold seconds, minimum interval, minimum audible gain]
  const focus = {
    hit:       ['hit',      .12, .22, .14],
    cast:      ['hit',      .18, .72, .15],
    warning:   ['warning',  .40, .19, .07],
    glint:     ['warning',  .22, .26, .14],
    parry:     ['parry',    .34, .16, .16],
    ultimate:  ['ultimate', .65, .35, .18],
    coin:      ['loot',     .14, .65, .28],
    loot:      ['loot',     .24, .35, .19],
    discovery: ['loot',     .42, .32, .19]
  };
  const cueFor = Object.create(null);
  function register(kind, keys) {
    for (const key of keys.split(' ')) cueFor[key] = kind;
  }
  register('hit', 'p1_hit1 p1_hit2 p1_hit3 p1_heavy p1_crit p1_block1 p1_block2 fs_hit_1 fs_parry_1');
  register('hit', 'p3_lift p3_spike p3_stagger p5_hurt_a p5_hurt_b p5_crush fs_dragon_stomp fs_dragon_jet');
  register('hit', 'p6_lash_snap p6_crown p6_azure_break p6_epoch fs_impact_big');
  register('cast', 'p3_ember p3_cast');
  register('warning', 'p3_guard p5_pulse p5_save p5_fall p6_lash_draw p6_azure_scar fs_boss_blade fs_boss_portal');
  register('parry', 'p1_parry1 p1_parry2 fs_parry_0');
  register('coin', 'fs_gold_0 fs_gold_1 fs_gold_2 fs_gold_pile');
  register('loot', 'fs_loot_grab fs_loot_grab_alt fs_loot_item fs_loot_relic fs_chest_open fs_potion_drink');
  register('discovery', 'fs_drop_rare fs_drop_epic fs_drop_legendary fs_drop_mythic fs_drop_chrono fs_level_up');

  function focusSample(a, key, rate, level, delay, spatial, kind) {
    if (!a.duckCue || (!spatial && a.emitterGain < .99)) return;
    if (!kind) {
      // Glints use the same metal hit as blocks and critical-hit tails.
      // Clock ticks, mount wingbeats and quiet debris stay in the bed.
      if (spatial && (key === 'fs_parry_1' || key === 'chime')) kind = 'glint';
      else if (key === 'fs_swing_heavy' && (spatial || (rate < .7 && level >= .5))) kind = 'warning';
      else if ((key === 'fs_dragon_growl' || key === 'vo_cr_drake_hurt_0') && level >= .25) kind = 'warning';
      else if (a.bossActive && (key === 'fs_dragon_wings' || key === 'fs_dragon_roar_flyby')) kind = 'warning';
      else if (key === 'sfx_impact' && rate < 1.9) kind = 'hit';
      else if ((key === 'fs_impact_low' || key === 'fs_impact_mid') && level >= .45) kind = 'hit';
      else if (!delay || key !== 'fs_parry_1') kind = cueFor[key];
    }
    const spec = focus[kind];
    if (!spec || level < spec[3] || delay > .15 || window.CR_CG?.muted || window.CR_CG?.adOn ||
        (typeof document !== 'undefined' && document.hidden)) return;
    const now = a.ctx.currentTime;
    const next = a._cueNext || (a._cueNext = Object.create(null));
    if (now < next[kind]) return;
    next[kind] = now + spec[2];
    a.duckCue(spec[0], spec[1] + delay);
  }

  const origPlaySample = AP.playSample;
  AP.playSample = function (key, rate = 1.0, vol = 0.5, delay = 0, cue) {
    if (!this.ctx) return false;
    if (key === 'chime' && this.buffers?.p3_signal) key = 'p3_signal';
    this._lim = this._lim || {};
    const L = this._lim[key] || (this._lim[key] = { last: -Infinity, active: 0 });
    const now = this.ctx.currentTime;
    if (delay === 0 && (L.active >= 5 || now - L.last < 0.03)) return false; // stop identical sounds stacking
    L.last = now;
    L.active++;
    setTimeout(() => { L.active = Math.max(0, L.active - 1); }, 700);
    const played = origPlaySample.call(this, key, rate, vol, delay);
    if (played) focusSample(this, key, rate, vol, delay, false, cue);
    return played;
  };

  // listener = hero position + camera yaw (set by the game every frame)
  AP.spatial = function (pos, maxDist) {
    const l = this.listener;
    if (!l || !pos) return { gain: 1, pan: 0 };
    const dx = pos.x - l.x, dz = pos.z - l.z;
    const d = Math.hypot(dx, dz);
    const md = maxDist || 45;
    if (d >= md) return { gain: 0, pan: 0 };
    const k = 1 - d / md;
    // camera looks toward -Z rotated by yaw; right vector = (cos yaw, -sin yaw)
    const rx = Math.cos(l.yaw), rz = -Math.sin(l.yaw);
    const pan = d > 0.5 ? Math.max(-0.85, Math.min(0.85, (dx * rx + dz * rz) / Math.max(6, d))) : 0;
    return { gain: k * k, pan };
  };

  AP._spatialOut = function (gain, pan) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(this.sfxGain);
    } else g.connect(this.sfxGain);
    return g;
  };

  AP.playAt = function (key, pos, rate = 1, vol = 0.5, maxDist = 45, delay = 0, cue) {
    if (!this.ctx || this.muted || !this.buffers[key]) return false;
    const s = this.spatial(pos, maxDist);
    if (s.gain * vol < 0.01) return false;
    this._lim = this._lim || {};
    const L = this._lim[key] || (this._lim[key] = { last: -Infinity, active: 0 });
    const now = this.ctx.currentTime;
    if (L.active >= 4 || now - L.last < 0.035) return false;
    L.last = now; L.active++;
    setTimeout(() => { L.active = Math.max(0, L.active - 1); }, 800);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[key];
    src.playbackRate.value = rate;
    src.connect(this._spatialOut(vol * s.gain, s.pan));
    src.start(now + delay);
    focusSample(this, key, rate, vol * s.gain, delay, true, cue);
    return true;
  };

  // Hero lines & grunts come in several takes: any request for hero_<cls>_<key>[_n] or
  // grunt_<cls>_<kind>_<n> plays a random take of that moment (never the same twice running).
  AP.pickTake = function (id) {
    if (!/^(hero_|grunt_)/.test(id) || !this.voiceManifest) return id;
    const base = id.replace(/_\d+$/, '');
    this._takeCache = this._takeCache || {};
    let list = this._takeCache[base];
    if (!list) {
      const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(_\\d+)?$');
      list = Object.keys(this.voiceManifest).filter(k => re.test(k));
      if (list.length) this._takeCache[base] = list;
    }
    if (!list || list.length < 2) return list && list.length ? list[0] : id;
    this._lastTake = this._lastTake || {};
    let pick;
    do { pick = list[Math.floor(Math.random() * list.length)]; } while (pick === this._lastTake[base] && list.length > 1);
    this._lastTake[base] = pick;
    return pick;
  };
  const origPlayVoice = AP.playVoice;
  // bosses, the world announcer, the narrator ("aldous_*", "pro_open", "call_2", "answer_0", "cs_ch1_0", "cs_ch5_0"),
  // repetitive zone quest-board / turn-in voices ("qg_*"), and random combat barks ("hero_*" except exact
  // "hero_<cls>_ult") are silenced so combat & questing stay clean and un-upgraded barks never play.
  const SILENT = /^(boss_|wb_|ann_|gronk_|xeno_|aldous_|qg_|pro_open$|call_2$|answer_0$|cs_ch1_0$|cs_ch5_0$)/;
  const HERO_ULT_ONLY = /^hero_(vanguard|ranger|arcanist|berserker)_ult$/;
  AP.playVoice = function (id, priority, vol) {
    if (!id || SILENT.test(id)) return false;
    if (/^hero_/.test(id) && !HERO_ULT_ONLY.test(id)) return false;
    if (HERO_ULT_ONLY.test(id)) return origPlayVoice.call(this, id, priority, vol);
    return origPlayVoice.call(this, this.pickTake(id), priority, vol);
  };

  // Short voice clips (creatures, grunts) that should NOT duck the music or block dialogue
  AP.playClipAt = function (id, pos, vol = 0.6, rate = 1, maxDist = 40) {
    id = this.pickTake(id);
    if (!this.ctx || this.muted || !this.hasVoice(id)) return;
    const s = pos ? this.spatial(pos, maxDist) : { gain: 1, pan: 0 };
    if (s.gain * vol < 0.015) return;
    const now = this.ctx.currentTime;
    this._clipActive = this._clipActive || 0;
    if (this._clipActive >= 3) return; // never more than 3 creature/grunt voices at once
    this.loadBuffer('vo_' + id, `${this.base}voice/${id}.mp3?${this.voiceVer}`).then((buf) => {
      // Several requests can finish decoding in one tick. Recheck the shared
      // grunt/creature limit before admitting a priority death.
      if (!buf || this.muted || (this._combatMix && this._clipActive >= 3)) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const out = this._spatialOut(vol * s.gain, s.pan);
      src.connect(out);
      this._clipActive++;
      src.onended = () => { this._clipActive = Math.max(0, this._clipActive - 1); };
      src.start(Math.max(now, this.ctx.currentTime));
    });
  };

  // Deaths are played positionally by the game (see handleMonsterDeath wrapper)
  const origDeath = AP.playMonsterDeath;
  AP.playMonsterDeath = function (modelKey, isBig, pos) {
    if (this._suppressDeath) return;
    if (!pos) return origDeath.call(this, modelKey, isBig);
    if (!this.ctx || this.muted) return;
    if (modelKey.includes('alien')) {
      this.playAt('xeno_death', pos, 1 + Math.random() * 0.15, 0.4);
      this.playAt('mecha_impact', pos, 0.9, 0.35, 45, 0.1);
    } else if (modelKey.includes('imp') || modelKey.includes('blob') || modelKey.includes('slime')) {
      this.playAt('goo_death', pos, 0.9 + Math.random() * 0.2, 0.42);
    } else {
      this.playAt('rock_crumble', pos, 1.0 + Math.random() * 0.15, 0.36);
    }
    if (isBig) this.playAt('sfx_impact', pos, 0.7, 0.55, 70);
  };

  // ---------------------------------------------------------------------------
  // Creature voice families
  // ---------------------------------------------------------------------------
  const FAMILY = {
    critter: ['field_rat', 'cluckbeast', 'glade_pecker', 'birbling', 'crypt_bat'],
    slime: ['meadow_slime', 'bubble_ooze', 'grave_ooze', 'xeno_blob', 'prickleblob', 'sporecap', 'sporecap_brute', 'frozen_gulper', 'bog_hopper'],
    beast: ['prowler', 'thicket_hound', 'thumper', 'monkroose', 'dustclaw', 'snow_yeti', 'yeti_brute', 'hellfire_alpaca'],
    insect: ['thornwing', 'webspinner', 'moss_viper', 'venomfang', 'dune_armabee', 'armabee_queen'],
    undead: ['restless_bones', 'wailing_spirit', 'skullwraith', 'chrono_revenant', 'archon_sentinel'],
    brute: ['puglin', 'puglin_chief', 'sandscar', 'ironjaw', 'skullcrusher', 'cactoro', 'chrono_assassin', 'shade_initiate', 'goleling', 'goleling_elder', 'malakor'],
    demon: ['flame_imp', 'inferno_imp', 'cryo_imp', 'pit_fiend', 'azure_hellion', 'timeworn_magus'],
    alien: ['scolitex', 'oculi', 'xeno_stalker', 'void_squidle', 'cyclops', 'frost_glub'],
    drake: ['ember_drake', 'lava_whelp', 'ember_wyrm', 'storm_sovereign', 'leviathan']
  };
  const attackSounds = {
    demon: 'p3_ember', drake: 'p3_ember', slime: 'p3_slime', brute: 'p3_maul',
    beast: 'p3_claw', critter: 'p3_claw', insect: 'p3_claw', undead: 'p3_bones', alien: 'p3_cast'
  };
  const FAM_OF = {};
  Object.entries(FAMILY).forEach(([f, list]) => list.forEach(t => { FAM_OF[t] = f; }));
  const VARIANTS = { aggro: 2, hurt: 1, death: 1 };

  // Boss voice packs generated by scripts/build_audio.py
  const BOSS_VOICE = {
    'Mycelord Fungaron': 'mycelord', 'Grimtooth': 'grimtooth', 'Warchief Skullcrusher': 'skullcrusher', 'Frostmaw': 'frostmaw',
    'Azhazel': 'azhazel', 'Ignaroth': 'ignaroth', 'Hywirl': 'hywirl', 'The Abyssal Leviathan': 'leviathan', 'Gronk': 'gronk',
    'Astral Cyclops Juggernaut': 'xeno'
  };
  const GIVER_VOICE = { meadows: 'elric', whisperwood: 'sylwen', catacombs: 'moss', badlands: 'rhaz', frostpeak: 'ylva', breach: 'ozen', infernal: 'ashka' };
  // Boss ability sounds: [windup, impact]
  const ABILITY_SFX = {
    cleave: [['sfx_swipe', 0.75, 0.5], ['sfx_impact', 1.1, 0.45]],
    swipe: [null, ['sfx_swipe', 0.85, 0.45]],
    slam: [['ult_swell', 0.8, 0.35], ['sfx_impact', 0.7, 0.7], ['rock_crumble', 0.9, 0.5]],
    quake: [['ult_swell', 0.7, 0.35], ['rock_crumble', 0.8, 0.6], ['sfx_impact', 0.6, 0.6]],
    charge: [['fire_whoosh', 0.8, 0.35], ['sfx_impact', 0.85, 0.6]],
    meteors: [['fire_whoosh', 0.7, 0.4], ['fire_impact', 0.9, 0.55]],
    nova: [['summon', 0.8, 0.5], ['sfx_fire', 0.75, 0.6], ['ult_swell', 0.9, 0.4]],
    barrage: [['arcane_orb', 0.8, 0.4], ['fire_sizzle', 1.0, 0.5]],
    spin: [['fire_whoosh', 1.1, 0.4], ['fire_whoosh', 0.9, 0.45]],
    summon: [['summon', 1.0, 0.5], ['blink', 0.8, 0.4]]
  };

  // Tie the impact to the actual telegraph resolution, even when the game
  // clock slows or pauses. A cancelled warning never runs the callback.
  AP.startBossSound = function (m, key, params) {
    const stock = ABILITY_SFX[key];
    if (!stock || !this.ctx || !this.bossCues) return;
    const cues = this.bossCues(m, key);
    const pitch = (m.desiredHeight || 4) > 6 ? .85 : 1;
    const origin = { x:m.pos.x, z:m.pos.z };
    const quiet = () => this.muted || window.CR_CG?.muted || window.CR_CG?.adOn ||
      (typeof document !== 'undefined' && document.hidden);
    const warn = this.buffers[cues[0]?.[0]] ? cues[0] : stock[0];
    if (warn && !quiet()) this.playAt(warn[0], origin, warn[1] * pitch, warn[2], 80, 0, 'warning');
    let sounded = false;
    return point => {
      if (sounded) return;
      sounded = true;
      if (m.dead || quiet()) return;
      // One volley can have many circles. Pan to the nearest actual landing,
      // even if the caster is offscreen. Use one source for the whole volley.
      let pos = point || origin;
      if (key === 'meteors' && this.listener && params.pts?.length) {
        let best = Infinity;
        for (const pt of params.pts) {
          const d = (pt[0]-this.listener.x)**2 + (pt[1]-this.listener.z)**2;
          if (d < best) { best = d; pos = { x:pt[0], z:pt[1] }; }
        }
      }
      const impact = cues[1];
      if (this.buffers[impact[0]]) this.playAt(impact[0], pos, impact[1] * pitch, impact[2], 85, 0, 'hit');
      else for (let i=1; i<stock.length; i++) {
        const [id, rate, level] = stock[i];
        this.playAt(id, pos, rate * pitch, level, 85, (i-1) * .05, 'hit');
      }
    };
  };

  function pickVariant(fam, kind) {
    const n = VARIANTS[kind] || 1;
    return `cr_${fam}_${kind}_${Math.floor(Math.random() * n)}`;
  }

  const origUpdateMMOWorld = GP.updateMMOWorld;
  const origHandleDeath = GP.handleMonsterDeath;
  const origApplyDmg = GP.applyDamageToMonster;
  const origDamagePlayer = GP.damagePlayer;
  const origUseSkill = GP.useSkill;
  const origRunBoss = GP.runBossAbility;
  const origOpenQG = GP.openQuestGiver;
  const origTurnIn = GP.turnInMMOQuest;
  const origSpawnCampMob = GP.spawnCampMob;
  const origInitWorld = GP.initMMOWorld;

  Object.assign(GP, {
    initMMOWorld() {
      origInitWorld.call(this);
      // give every boss its generated voice pack
      M.ZONES.forEach((z) => {
        [z.boss, z.worldBoss].forEach((b) => {
          if (!b) return;
          const k = BOSS_VOICE[b.name];
          if (!k || b.isFinal) return;
          const v = Object.assign({}, b.voice || {});
          if (!v.engage) v.engage = `boss_${k}_engage`;
          if (!v.death) v.death = `boss_${k}_death`;
          v.half = `boss_${k}_p2`;
          v.quarter = `boss_${k}_p3`;
          b.voice = v;
        });
      });
    },

    updateMMOWorld(dt) {
      origUpdateMMOWorld.call(this, dt);
      const a = this.audio;
      if (!a) return;
      a.listener = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.cameraYaw || 0 };
      if (!a.ctx) return;
      a.updateEnvironment?.(this);
      this.updateCreatureVoices(dt);
      // the hero reacts when a boss fight starts (once per fight)
      if (a.bossActive && !this._heroSawBoss) { this._heroSawBoss = true; this.heroBark('boss', 0.9); }
      else if (!a.bossActive && this._heroSawBoss) this._heroBossClear = (this._heroBossClear || 0) + dt;
      if (this._heroBossClear > 20) { this._heroSawBoss = false; this._heroBossClear = 0; }
    },

    // Mid-combat hero chatter disabled — only explicit Ultimates and story/NPC dialogues speak
    heroBark() {
      return;
    },

    mobVoiceRate(m) {
      const h = m.desiredHeight || 1.5;
      return Math.max(0.72, Math.min(1.3, 1.22 - (h - 1.2) * 0.1)) * (0.94 + Math.random() * 0.12);
    },

    mobVoice(m, kind, vol = 0.55) {
      const fam = FAM_OF[m.typeKey] || 'beast';
      const now = performance.now();
      if (m._voiceAt && now - m._voiceAt < 2500) return;
      // handleMonsterDeath resets the victim's cooldown. In the polished mix,
      // let one kill follow an aggro/hurt immediately, then close the same gate
      // for the whole pack. No queued calls after the player leaves the fight.
      const priority = kind === 'death' && this.audio._combatMix && this._lastMobVoiceKind !== 'death';
      if (this._anyVoiceAt != null && now - this._anyVoiceAt < 220 && !priority) return;
      this._lastMobVoiceKind = kind;
      m._voiceAt = now; this._anyVoiceAt = now;
      this.audio.playClipAt(pickVariant(fam, kind), m.pos, vol * (m.isElite ? 1.2 : 1), this.mobVoiceRate(m), m.isBoss ? 70 : 38);
    },

    updateCreatureVoices() {
      const px = this.player.pos.x, pz = this.player.pos.z;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (m.dead) continue;
        const d2 = (m.pos.x - px) ** 2 + (m.pos.z - pz) ** 2;
        if (d2 > 45 * 45) { m._aggroVoiced = false; m._lastAnimSnd = m.animState; continue; }
        if (!m._aggroVoiced && d2 < 15 * 15 && !m.isBoss) {
          m._aggroVoiced = true;
          if (Math.random() < 0.7) this.mobVoice(m, 'aggro', 0.55);
        } else if (m._aggroVoiced && d2 > 30 * 30) m._aggroVoiced = false;
        const anim = m.animState;
        if (anim !== m._lastAnimSnd) {
          if (anim === 'Sword_Attack' || anim === 'Sword_Heavy_Combo' || anim === 'Spell_Simple_Shoot') {
            const heavy = (m.desiredHeight || 1.5) > 2.2;
            const family = FAM_OF[m.typeKey];
            const magic = m.typeKey === 'cryo_imp' || m.typeKey === 'timeworn_magus' || m.typeKey === 'storm_sovereign';
            const shot = anim === 'Spell_Simple_Shoot' && family !== 'demon' && family !== 'drake';
            const key = magic || shot ? 'p3_cast' : attackSounds[family];
            if (key && this.audio.buffers?.[key]) {
              this.audio.playAt(key, m.pos, heavy ? .92 : 1.05, heavy ? .42 : .30, 35);
            } else this.audio.playAt('sfx_swipe', m.pos, heavy ? 0.72 : 1.05 + Math.random() * 0.2, heavy ? 0.42 : 0.3, 35);
            if (Math.random() < 0.3 && !m.isBoss) this.mobVoice(m, 'aggro', 0.42);
          }
          m._lastAnimSnd = anim;
        }
      }
    },

    handleMonsterDeath(mob, fromNetwork = false, hitDir = null) {
      const was = !mob || mob.dead;
      this.audio._suppressDeath = true;
      try { origHandleDeath.call(this, mob, fromNetwork, hitDir); } finally { this.audio._suppressDeath = false; }
      if (was || !mob.dead) return;
      this.audio.playMonsterDeath(mob.modelKey || '', mob.isBoss || mob.isElite, mob.pos);
      if (!mob.isBoss) { mob._voiceAt = 0; this.mobVoice(mob, 'death', 0.6); }
      // the hero comments on their own kills: always for elites, sometimes for regular foes
      if (!fromNetwork && mob._lastHitLocal && !mob.isBoss && (mob.isElite || Math.random() < 0.14)) this.heroBark('kill', 0.35);
      else if (!fromNetwork && mob._lastHitLocal && mob.isBoss) this.heroBark('kill', 3.2);
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork = false, netData = null, opts = {}) {
      const remote = fromNetwork || (attacker && attacker !== this.player);
      if (mob && remote && this.audio.ctx) {
        const s = this.audio.spatial(mob.pos, 40);
        this.audio.withEmitter(Math.max(0, s.gain * 0.8), () => origApplyDmg.call(this, mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts));
      } else {
        origApplyDmg.call(this, mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts);
      }
      if (mob) mob._lastHitLocal = !fromNetwork && (!attacker || attacker === this.player);
      if (mob && !mob.dead && !mob.isBoss && Math.random() < 0.22) this.mobVoice(mob, 'hurt', 0.45);
    },

    damagePlayer(dmg, sourceName, srcLevel) {
      const before = this.player.hp;
      origDamagePlayer.call(this, dmg, sourceName, srcLevel);
      const lost = before - this.player.hp;
      const now = performance.now();
      if (lost > this.player.maxHp * 0.07 && now - (this._hurtGruntAt || 0) > 1600 && this.player.hp > 0) {
        this._hurtGruntAt = now;
        const gm = { vanguard: { bank: 'ranger', rate: 0.96 }, berserker: { bank: 'arcanist', rate: 0.92 }, ranger: { bank: 'ranger', rate: 1.03 }, arcanist: { bank: 'arcanist', rate: 1.00 } }[this.player.classId] || { bank: 'ranger', rate: 1.0 };
        this.audio.playClipAt(`grunt_${gm.bank}_hurt_0`, null, 0.36, gm.rate);
      }
    },

    useSkill(slot, isRemoteOrAI = false, actor = null) {
      const ent = actor || this.player;
      const cdBefore = this.player.cooldowns[slot];
      origUseSkill.call(this, slot, isRemoteOrAI, actor);
      if (ent !== this.player || isRemoteOrAI) return;
      const fired = !(cdBefore > 0) && this.player.cooldowns[slot] > 0;
      if (!fired) return;
      const now = performance.now();
      const chance = slot === 1 ? 0.08 : (slot === 5 ? 0 : 0.28);
      if (Math.random() < chance && now - (this._gruntAt || 0) > 650) {
        this._gruntAt = now;
        const gm = { vanguard: { bank: 'ranger', rate: 0.96 }, berserker: { bank: 'arcanist', rate: 0.92 }, ranger: { bank: 'ranger', rate: 1.03 }, arcanist: { bank: 'arcanist', rate: 1.00 } }[this.player.classId] || { bank: 'ranger', rate: 1.0 };
        this.audio.playClipAt(`grunt_${gm.bank}_attack_0`, null, 0.34, gm.rate * (0.97 + Math.random() * 0.06));
      }
    },

    runBossAbility(m, key, params) {
      origRunBoss.call(this, m, key, params);
      const sfx = ABILITY_SFX[key];
      if (!sfx || !this.audio.ctx) return;
      if (!this.audio.bossCues) {
        const ab = key === 'swipe' ? { windup: 0.75 } : M.ABILITIES[key];
        const wind = (ab ? ab.windup : 1) * (m.enraged ? 0.82 : 1);
        const big = (m.desiredHeight || 4) > 6 ? 0.85 : 1;
        if (sfx[0]) this.audio.playAt(sfx[0][0], m.pos, sfx[0][1] * big, sfx[0][2], 80, 0, 'warning');
        const pos = m.pos.clone();
        setTimeout(() => {
          for (let i = 1; i < sfx.length; i++) this.audio.playAt(sfx[i][0], pos, sfx[i][1] * big, sfx[i][2], 85, i * 0.05, 'hit');
        }, wind * 1000);
      }
      if (m.isBoss && key !== 'swipe' && Math.random() < 0.35) this.mobVoice(m, 'aggro', 0.7);
    },

    openQuestGiver(zoneId) {
      origOpenQG.call(this, zoneId);
      const g = GIVER_VOICE[zoneId];
      if (g) this.audio.playVoice(`qg_${g}_greet`, 2);
    },

    turnInMMOQuest(id) {
      const q = this.questById && this.questById[id];
      origTurnIn.call(this, id);
      const g = q && GIVER_VOICE[this._qgZone || q.zone];
      if (g) this.audio.playVoice(`qg_${g}_thanks`, 2);
      else this.audio.playVoice('ann_quest_done', 2);
      // the hero answers once the quest giver has finished speaking
      const said = g ? `qg_${g}_thanks` : 'ann_quest_done';
      this.heroBark('quest', (this.audio.voiceDuration(said) || 1.5) + 0.5);
    },

    spawnCampMob(c, slotIdx, gen) {
      const m = origSpawnCampMob.call(this, c, slotIdx, gen);
      return m;
    }
  });
})();
