/* =============================================================================
 * Chrono-Rift — combat sound effects from Freesound (all CC0)
 *
 *  Loaded when the audio engine starts (assets/audio/sfx/fs/, ~380 KB total):
 *    hit_0..2        weapon hits on monsters (slash / cut / RPG slash)
 *    crit_0..2       crits & heavy hits (big slashes, body punch) + the old low thump
 *    swing_0..2      sword whooshes; swing_heavy for heavy attacks
 *    body_fall_0..1  monster drops on death (replaces the generic rock crumble)
 *    bone_snap       extra layer when skeletons die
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

  const orig = {
    preloadSamples: AP.preloadSamples, playHit: AP.playHit, playSwing: AP.playSwing,
    playMonsterDeath: AP.playMonsterDeath, playPickup: AP.playPickup,
    playLootChime: AP.playLootChime, playJump: AP.playJump
  };
  const gorig = { perfectParry: GP.perfectParry, blockFx: GP.blockFx };

  // Load a file into a buffer key, replacing whatever is (or will be) cached there.
  AP.loadSfxOverride = function (key, url) {
    if (!this.ctx) return;
    const p = fetch(url)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(buf => (buf ? new Promise((res, rej) => this.ctx.decodeAudioData(buf, res, rej)) : null))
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
  };

  AP.fsKey = function (base, n) {
    if (n) {
      const start = Math.floor(Math.random() * n);
      for (let i = 0; i < n; i++) { const k = `fs_${base}_${(start + i) % n}`; if (this.buffers[k]) return k; }
      return null;
    }
    return this.buffers['fs_' + base] ? 'fs_' + base : null;
  };

  AP.playHit = function (isCrit = false, isHeavy = false) {
    if (!this.ctx || this.muted) return;
    if (!this.buffers.fs_hit_1 && !this.buffers.fs_impact_low) {
      return orig.playHit.call(this, isCrit, isHeavy);
    }
    // Collapse hit clusters, but let a critical cut through an ordinary hit.
    const now = this.ctx.currentTime, priority = isCrit ? 2 : isHeavy ? 1 : 0;
    if (now - this._hitTime < 0.055 && priority <= this._hitPriority) return;
    this._hitTime = now;
    this._hitPriority = priority;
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
    if (a && a.ctx && !a.muted && a.fsKey('parry_0')) a.playSample('fs_parry_0', rnd(1.0, 1.08), 0.55);
    return r;
  };
  GP.blockFx = function () {
    const r = gorig.blockFx ? gorig.blockFx.apply(this, arguments) : undefined;
    const a = this.audio;
    if (a && a.ctx && !a.muted && a.fsKey('parry_1')) a.playSample('fs_parry_1', rnd(1.05, 1.18), 0.32);
    return r;
  };

  // Floor pickups: crisp CC0 coin clinks + rarity-tiered gear grabs (replaces WebAudio sine/triangle beeps)
  AP.playPickup = function (kind = 'gold', rarityIdx = 0) {
    if (!this.ctx || this.muted) return;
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
    if (!this.buffers[key]) return this.playSample('fs_swing_heavy', 0.76, 0.4);
    this.playSample(key, 1.0, 0.56);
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
      cls === 'ranger' ? 1.14 : 0.86, 0.38);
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
