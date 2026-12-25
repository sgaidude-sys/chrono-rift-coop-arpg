/* =============================================================================
 * Chrono-Rift — scene music director
 *
 *  A single music bus serves every zone. Theme fades and dialogue priority
 *  run independently so changing scenes never brings a score up over a line.
 *  Stream long tracks on demand. Only the 32-second battle arrangement needs
 *  decoded samples, for bar-accurate transitions on the Web Audio clock.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoAudioEngine === 'undefined') return;

  const TRACKS = {
    town_day:      { vol: 0.95, resume: true },
    explore_day:   { vol: 0.95, resume: true },
    explore_night: { vol: 1.0,  resume: true },
    catacombs:     { vol: 1.0,  resume: true, fallback: 'explore_night' },
    combat:        { vol: 0.85 },
    boss_epic:     { vol: 0.87 },
    prologue_intro:{ vol: 0.91 },
    lyra:          { vol: 1.16, fallback: 'prologue_intro' },
    combat_p1:     { vol: 1.07, fallback: 'combat' },
    ignaroth:      { vol: 1.08, fallback: 'boss_epic' },
    fungaron:      { vol: 1.10, fallback: 'boss_epic' },
    malakor:       { vol: 1.12, fallback: 'boss_epic' },
    // Non-looping edits. 'tail' is the remaining ring-out at which to
    // start the next song, measured against the media clock, not frame dt.
    p2_victory:     { vol: 1, tail: 3.8 },
    p2_reprise:     { vol: 1, tail: 2.1 },
    p2_resolve:     { vol: 1, tail: 2.0 }
  };
  const REGIONS = {
    meadows: 5.5, whisperwood: 4.8, catacombs: 1.6, badlands: 1.6,
    frostpeak: 3.25, breach: 1.6, infernal: 1.6, citadel: 1.6
  };
  for (const [zone, tail] of Object.entries(REGIONS)) {
    TRACKS['p2_' + zone] = {vol: 1, tail, region: true};
  }
  // Quiet exploration inserts. Times are seconds in the original recording.
  // Dust and Orbit pick up mid-song. The others bridge the end of a loop.
  const INSERTS = {
    meadows: 'p3_fields', whisperwood: 'p3_nocturne', frostpeak: 'p3_nocturne',
    catacombs: 'p3_vault', badlands: 'p3_dust', infernal: 'p3_dust',
    breach: 'p3_orbit', citadel: 'p3_orbit', town: 'p3_homecoming'
  };
  Object.assign(TRACKS, {
    p3_fields:     {vol: 1, bed:'explore_day',   at:208.50, tail:2.25, back:0,      fade:2.08},
    p3_nocturne:   {vol: 1, bed:'explore_night', at:200.10, tail:3.50, back:0,      fade:2.90},
    p3_vault:      {vol: 1, bed:'catacombs',     at:134.40, tail:2.55, back:0,      fade:.85},
    p3_dust:       {vol: 1, bed:'explore_night', at:178.05, tail:2.65, back:178.36, fade:.95},
    p3_orbit:      {vol: 1, bed:'explore_day',   at:123.25, tail:3.70, back:123.69, fade:.80},
    p3_homecoming: {vol: 1, bed:'town_day',      at:222.90, tail:2.65, back:0,      fade:1.75}
  });
  const REVISIT = 8 * 60; // seconds, only on a new arrival
  const FADE_OUT = { default: 1.9, combat: .85, combat_p1: .85, boss_epic: .65,
    ignaroth: .55, fungaron: .7, malakor: .7, lyra: 1.05, prologue_intro: 1.4 };
  const FADE_IN = { default: 2.6, combat: 1, combat_p1: .65, boss_epic: .9,
    ignaroth: .75, fungaron: .9, malakor: 1, lyra: .8, prologue_intro: 2.2 };
  const RESUME_WINDOW = 45; // s: re-entering a fight soon continues the combat song
  const MUSIC = .30, AMBIENCE = .50, EFFECTS = .70;

  // Strongest first. A short hit inside a warning must never add another
  // reduction or start bringing the music up before the warning has ended.
  const PRIORITY = [
    ['voice', 7.6], ['warning', 5], ['parry', 4], ['ultimate', 3.5],
    ['loot', 2], ['hit', 1.4]
  ].map(([kind, db]) => ({kind, gain: MUSIC * 10 ** (-db / 20)}));
  const KINDS = new Set(PRIORITY.map(p => p.kind));
  const LYRA_BEATS = new Set(['cove_lyra_wake', 'cove_lyra_meet', 'cove_lyra_portal',
    'town_lyra_0', 'mq_lyra_hear', 'mq_lyra_after', 'ww_lyra_oak', 'ww_lyra_blade', 'lyra_greet',
    'arc_tether', 'arc_catacombs', 'arc_badlands', 'arc_frostpeak', 'arc_breach', 'arc_infernal',
    'arc_shatter', 'arc_anchor']);

  // Audio can be unlocked at the picker, well before the beach exists.
  // Don't fetch a full town soundtrack while the hero and cove are loading.
  function enteringCove(g) {
    return g?._cvPending || (window.CR_FIRST && window.CR_COVE && !window.CR_RESUMED &&
      !g?._cvStarted && !g?.isInWorld && !g?._op);
  }

  // Keep the instantaneous value even in browsers without cancelAndHoldAtTime.
  function hold(param, now) {
    const value = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(value, now);
  }

  // Into the Fray: 120 BPM, 4/4, three phrases beginning at bars 1, 5, 9.
  // Only two sources can coexist, during the brief handoff at the next bar.
  function battlePhrase(ctx, slot, level) {
    const now = ctx.currentTime, old = slot.phrase;
    if (old && (old.level === level || now < old.start + .1)) return;
    const start = old ? old.start + 2 * Math.ceil((now + .09 - old.start) / 2) : now;
    const offset = level * 8;
    const src = ctx.createBufferSource(), env = ctx.createGain();
    src.buffer = slot.buffer;
    src.loop = true;
    src.loopStart = offset;
    src.loopEnd = Math.min(level === 2 ? 32 : offset + 8, slot.buffer.duration);
    src.connect(env);
    env.connect(slot.g);
    if (old) {
      old.env.gain.setValueAtTime(1, start - .05);
      old.env.gain.linearRampToValueAtTime(0, start + .025);
      old.src.stop(start + .03);
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(1, start + .025);
    }
    src.onended = () => { src.disconnect(); env.disconnect(); slot.sources.delete(src); };
    slot.sources.add(src);
    src.start(start, offset);
    slot.phrase = {level, src, env, start, offset};
  }

  function pauseSlot(slot) {
    clearTimeout(slot.stopTimer);
    slot.stopTimer = null;
    if (slot.el) {
      slot.pos = slot.returnPos ?? (slot.el.currentTime || 0);
      delete slot.returnPos;
      slot.el.pause();
    } else {
      for (const src of slot.sources) src.stop();
      slot.phrase = null;
    }
  }

  const AP = ChronoAudioEngine.prototype;
  const origInit = AP.init;
  const origSetMuted = AP.setMuted;

  Object.assign(AP, {
    init() {
      const first = !this.ctx;
      origInit.call(this);
      if (first && this.ctx) {
        this.musicGain.gain.value = MUSIC;
        if (this.muted) this.masterGain.gain.value = 0;
        this._until = Object.create(null);
        this._speaking = 0;
        this._failedMusic = new Set();
        this._musicSlots = Object.create(null);
        this._heardRegion = Object.create(null);
        const mode = window.game?._coveMusicMode;
        if (mode === 'silent' || enteringCove(window.game)) this.requestMusic(null);
        else this.requestMusic(mode === 'prologue_intro' ? 'lyra' : this._musicWant || 'town_day');
      }
    },

    requestMusic(name) {
      if (name !== null && !Object.hasOwn(TRACKS, name)) return;
      this._musicWant = name;
      this._musicPump();
    },

    _crossfadeMusic() { /* scene director picks tracks */ },
    _musicLevel() { return MUSIC; },
    // Reuse the HUD's actual target, including network bosses and transformations.
    updateMix(boss) { this._bossMob = boss; },

    // Hold dialogue priority for the real source lifetime, including skips,
    // interruptions and pauses of the audio clock. A late onended is harmless.
    holdVoice(id) {
      if (!this.ctx || !this._until || this.muted) return;
      if (LYRA_BEATS.has(id)) {
        this._lyraUntil = this.ctx.currentTime + 18;
        this._lyraStory = id.startsWith('arc_');
      }
      if (++this._speaking === 1) this._scheduleMix();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (--this._speaking === 0) this._scheduleMix();
      };
    },

    // Legacy narrated panels may only have a duration, without a voice file.
    duckMusic(seconds = 2.2) { this.duckCue('voice', seconds); },

    duckCue(kind, seconds) {
      if (!this._until || this.muted || !KINDS.has(kind) || !Number.isFinite(seconds) || seconds <= 0) return;
      const end = this.ctx.currentTime + Math.min(seconds, 60);
      if (end <= (this._until[kind] || 0)) return;
      this._until[kind] = end;
      if (!this._speaking) this._scheduleMix();
    },

    _scheduleMix() {
      const now = this.ctx.currentTime, music = this.musicGain.gain;
      // Walk in priority order. Only schedule a weaker cue if its tail will
      // outlast every stronger cue. No timers or per-frame envelope updates.
      hold(music, now);
      let at = now;
      for (const cue of PRIORITY) {
        const end = this._speaking && cue.kind === 'voice' ? Infinity : this._until[cue.kind];
        if (!(end > at)) continue;
        music.setTargetAtTime(cue.gain, at, at === now && cue.gain < music.value ? .018 : .13);
        at = end;
        if (at === Infinity) break;
      }
      if (at !== Infinity) music.setTargetAtTime(MUSIC, at, .18);

      // Keep wind and surf out of spoken lines. Only trim effects by 1.5 dB
      // during speech so casts and defensive cues still cut through.
      const voiceEnd = this._speaking ? Infinity : (this._until.voice || 0);
      if (voiceEnd === this._voiceEnd) return;
      this._voiceEnd = voiceEnd;
      const shade = (bus, base, under) => {
        const gain = bus.gain;
        hold(gain, now);
        if (voiceEnd > now) gain.setTargetAtTime(under, now, .025);
        if (voiceEnd !== Infinity) gain.setTargetAtTime(base, Math.max(now, voiceEnd), .18);
      };
      shade(this.ambGain, AMBIENCE, .27);
      shade(this.sfxGain, EFFECTS, .59);
    },

    setMuted(m) {
      origSetMuted.call(this, m);
      if (!this.ctx || !this._musicSlots) return;
      clearTimeout(this._musicMuteTimer);
      if (m) {
        this._cancelMusicStart();
        this._musicMuteTimer = setTimeout(() => {
          if (!this.muted) return;
          for (const s of Object.values(this._musicSlots)) {
            if (s.stopTimer || s.name === this._musicCur) pauseSlot(s);
          }
        }, 150);
      } else this._musicPump();
    },

    // Decode only one short, interactive piece. Don't block startup or the
    // previous song while waiting for the first battle on a slow connection.
    prepareBattleMusic() {
      if (!this.ctx || this.muted || this._battleLoad) return;
      this._battleLoad = this.loadBuffer('_battleScore', this.base + 'music/combat_p1.mp3').then(buf => {
        if (buf && buf.duration >= 31.99) this._battleBuffer = buf;
        else this._failedMusic.add('combat_p1');
        if (this._musicWant === 'combat_p1') this._musicPump();
      });
    },

    _musicSlot(name) {
      if (this._musicSlots[name]) return this._musicSlots[name];
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const s = { name, g, lastStop: -1e9, pos: 0 };
      if (name === 'combat_p1') {
        s.buffer = this._battleBuffer;
        s.sources = new Set();
      } else {
        const el = s.el = new Audio();
        el.preload = 'auto';
        el.loop = !TRACKS[name].tail;
        if (!el.loop) el.ontimeupdate = () => {
          if (this._musicCur !== name || this.muted) return;
          // Solo memories suspend the simulation tick. Drop a spent cue
          // even if the player skips the film before the next world update.
          const game = window.game;
          if (game?.audio === this && (game._cineView || window.CR_CINE?.running)) {
            if (game._scoreEnding?.started) game._scoreEnding = null;
            this.requestMusic(null);
            return;
          }
          // An arrival from town may not have its field track cached yet.
          const bed = TRACKS[name].bed || this._musicBed;
          if (bed && this._musicWant === name && !this._musicSlots[bed] &&
              !this._failedMusic.has(bed) && el.duration - el.currentTime < TRACKS[name].tail + 3) {
            this._musicSlot(bed);
          }
        };
        el.crossOrigin = 'anonymous';
        el.onerror = () => this._musicFailure(name);
        try { this.ctx.createMediaElementSource(el).connect(g); }
        catch (_) { this._musicFailure(name); return null; }
        el.src = this.base + 'music/' + name + '.mp3';
      }
      g.connect(this.musicGain);
      this._musicSlots[name] = s;
      return s;
    },

    _musicFailure(name) {
      if (this._failedMusic.has(name)) return;
      this._failedMusic.add(name);
      if (name === this._musicCur || name === this._musicWant || name === this._startingMusic?.slot.name) this._musicPump();
    },

    _musicRamp(s, to, dur) {
      const p = s.g.gain, now = this.ctx.currentTime;
      hold(p, now);
      p.linearRampToValueAtTime(to, now + Math.max(.05, dur));
    },

    // Keep the old song audible while a stream starts. A newer request
    // invalidates the pending play promise, including late rejection events.
    _cancelMusicStart() {
      const job = this._startingMusic;
      if (!job) return;
      this._startingMusic = null;
      clearTimeout(job.timeout);
      pauseSlot(job.slot);
    },

    _fadeMusicOut(s, seconds) {
      if (!s) return;
      const tail = this._musicTail;
      if (tail?.stopTimer && tail !== s) {
        // Interrupted crossfade. Keep the louder song as the outgoing side
        // and release the quieter one quickly, without a hard cut.
        if (tail.g.gain.value > s.g.gain.value) {
          this._retireMusic(s, .05);
          s = tail;
        } else this._retireMusic(tail, .05);
      }
      this._musicTail = s;
      this._retireMusic(s, seconds);
    },

    _retireMusic(s, seconds) {
      clearTimeout(s.stopTimer);
      this._musicRamp(s, 0, seconds);
      const end = this.ctx.currentTime + seconds;
      const stop = () => {
        if (this._musicCur === s.name) return;
        // The Web Audio clock can pause with the tab.
        const left = end - this.ctx.currentTime;
        if (left > .01 && this.ctx.state === 'running') {
          s.stopTimer = setTimeout(stop, left * 1000 + 20);
          return;
        }
        s.lastStop = this.ctx.currentTime;
        pauseSlot(s);
      };
      s.stopTimer = setTimeout(stop, seconds * 1000 + 30);
    },

    _musicPump() {
      if (!this.ctx || this.muted) return;
      let want = this._musicWant;
      if (want === 'combat' && this._failedMusic.has('combat') && this._battleBuffer) want = 'combat_p1';
      if (TRACKS[want]?.tail && this._failedMusic.has(want)) want = TRACKS[want].bed || this._musicBed || 'explore_day';
      while (want && this._failedMusic.has(want)) want = TRACKS[want].fallback || null;
      if (this._startingMusic) {
        if (this._startingMusic.slot.name === want) return;
        this._cancelMusicStart();
      }
      if (want === 'combat_p1' && !this._battleBuffer) {
        this.prepareBattleMusic();
        return;
      }
      const cur = this._musicSlots[this._musicCur];
      if (!want) {
        this._musicCur = null;
        this._musicState = 'idle';
        this._fadeMusicOut(cur, .8);
        return;
      }
      if (cur?.name === want && (cur.el ? !cur.el.paused || cur.el.ended : cur.phrase)) return;
      const next = this._musicSlot(want);
      if (!next) return;
      // A quick reversal (for example, stepping back through a gate)
      // can reclaim a still-playing outgoing song at its instantaneous gain.
      if (next.stopTimer) {
        clearTimeout(next.stopTimer);
        next.stopTimer = null;
        if (next.el ? !next.el.paused : next.phrase) {
          delete next.returnPos;
          this._activateMusic(next);
          return;
        }
      }
      if (next.el && next !== cur) {
        const keep = !TRACKS[want].tail &&
          (TRACKS[want].resume || this.ctx.currentTime - next.lastStop < RESUME_WINDOW);
        const pos = keep && next.pos < next.el.duration - 3 ? next.pos : 0;
        try { if (next.el.currentTime !== pos) next.el.currentTime = pos; }
        catch (_) { /* metadata pending */ }
      }
      this._startMusic(next);
    },

    _activateMusic(next) {
      const cur = this._musicSlots[this._musicCur];
      const name = next.name, cfg = TRACKS[name];
      if (cfg.region) this._heardRegion[name] = this.ctx.currentTime;
      if (cfg.bed && cur?.name === cfg.bed) {
        // Commit the seek only once the new audio plays. Let the outgoing
        // song finish fading before changing its resume point.
        cur.returnPos = cfg.back;
        this._lastInsert = this.ctx.currentTime;
      }
      this._musicCur = name;
      this._musicState = 'in';
      let fade = cfg.fade || (cfg.tail ? (cfg.region ? 1.35 : .48) : FADE_IN[name] || FADE_IN.default);
      if (cur && cur !== next) {
        // Follow the actual ring-out, even after a network delay. Short
        // endings already contain an attack and should land on the kill.
        const tail = TRACKS[cur.name].tail;
        if (tail && !cfg.tail) {
          const left = cur.el.duration - cur.el.currentTime;
          if (left <= tail + .3) fade = Math.max(.18, Math.min(fade, left * .7, 1.7));
        }
        const out = cfg.tail ? fade : Math.min(fade, FADE_OUT[name] || FADE_OUT.default);
        this._fadeMusicOut(cur, this._failedMusic.has(cur.name) ? .08 : out);
        fade = Math.min(fade, out * 1.15);
      }
      this._musicRamp(next, cfg.vol, name === 'p2_reprise' ? .12 : fade);
    },

    _startMusic(s) {
      const now = this.ctx.currentTime;
      s.g.gain.cancelScheduledValues(now);
      s.g.gain.setValueAtTime(0, now);
      if (!s.el) {
        battlePhrase(this.ctx, s, this._intensity || 0);
        this._activateMusic(s);
        return;
      }
      const job = this._startingMusic = {slot: s};
      const done = err => {
        if (this._startingMusic !== job) return;
        clearTimeout(job.timeout);
        this._startingMusic = null;
        if (!err) return this._activateMusic(s);
        pauseSlot(s);
        if (err.name === 'NotAllowedError') this._musicRetryOnGesture();
        else this._musicFailure(s.name);
      };
      // Never hear a delayed reward several seconds into the next scene.
      const cfg = TRACKS[s.name];
      const wait = cfg.tail && !cfg.region ? 2200 : 9000;
      job.timeout = setTimeout(() => done(new Error('Music load timed out')), wait);
      s.el.play().then(() => done(), done);
    },

    _musicRetryOnGesture() {
      if (this._musicRetryArmed) return;
      this._musicRetryArmed = true;
      const go = () => {
        this._musicRetryArmed = false;
        for (const e of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(e, go, true);
        if (this.muted) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        this._musicPump();
      };
      for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, go, true);
    },

    musicDebug() {
      const slots = this._musicSlots || {};
      const now = this.ctx?.currentTime || 0;
      return {
        want: this._musicWant, current: this._musicCur, state: this._musicState,
        intensity: this._intensity, speaking: this._speaking,
        gain: this.musicGain?.gain.value, failed: Array.from(this._failedMusic || []),
        tracks: Object.fromEntries(Object.values(slots).map(s => [s.name, {
          gain: +s.g.gain.value.toFixed(3), paused: s.el ? s.el.paused : !s.phrase,
          t: s.el ? +s.el.currentTime.toFixed(1) : s.phrase ? s.phrase.offset +
            Math.max(0, now - s.phrase.start) % (s.phrase.level === 2 ? 16 : 8) : 0,
          buffered: s.buffer?.duration || (s.el.buffered.length ? +s.el.buffered.end(s.el.buffered.length - 1).toFixed(1) : 0)
        }]))
      };
    }
  });

  function bossScore(m) {
    if (!m) return 'boss_epic';
    const type = m.bossDef?.type || m.typeKey;
    if (m._mqFung || type === 'big_mushroomking' || m.modelKey === 'sf/mycelord') return 'fungaron';
    if (m._opWyrm || type === 'ember_wyrm' || m.modelKey === 'giant/ignaroth') return 'ignaroth';
    if (type === 'malakor' || m.modelKey === 'giant/malakor_knight' ||
        m.modelKey === 'giant/malakor_titan' || m.modelKey === 'boss_chrono_archon') return 'malakor';
    return 'boss_epic';
  }

  function local(mob, player) {
    return !mob?.pos || (mob.pos.x-player.pos.x)**2 + (mob.pos.z-player.pos.z)**2 <= 75*75;
  }

  function endingFor(m) {
    if (!m || m._opWyrm || m._wwGrim || m.isDepth || m.isIncursion || m.bossDef?.storyName) return;
    if (m._mqFung) return 'p2_reprise';
    if (m.isWorldBoss) return 'p2_victory';
    if (m.bossDef?.isFinal) return 'p2_resolve';
  }

  function cueFinished(a, name) {
    if (a._failedMusic.has(name)) return true;
    if (a._musicCur !== name) return false;
    const el = a._musicSlots[name].el;
    return el.ended || el.duration - el.currentTime <= TRACKS[name].tail;
  }

  // Only settle on a biome after two seconds inside it. We don't store this
  // in the character save. No repeats while camping, even after the cooldown.
  function fieldScore(g, bed, now) {
    const a = g.audio, visit = g._scoreVisit;
    if (g._dp || g._chal || !Object.hasOwn(REGIONS, visit.key)) return bed;
    const name = 'p2_' + visit.key;
    if (visit.skip || a._failedMusic.has(name)) return bed;
    // Keep the same performance on a quick step across a border and back.
    if (a._musicWant === name) {
      visit.started = true;
      return cueFinished(a, name) ? bed : name;
    }
    if (now - visit.entered < 2000) {
      const old = a._musicCur;
      if (old === 'town_day' || (TRACKS[old]?.region && !cueFinished(a, old))) return old;
      return bed;
    }
    if (visit.started || a.muted || a._speaking || g.cutsceneActive || g._epShot ||
        visit.arrival - (a._heardRegion[name] ?? -Infinity) < REVISIT) return bed;
    visit.started = true;
    return name;
  }

  function explorationScore(g, bed, now) {
    const a = g.audio;
    if (g._dp || g._chal || g.player.dead || !TRACKS[bed]?.resume) return bed;
    const zone = g._mmoZoneKey || (bed === 'town_day' ? 'town' : null);
    const name = INSERTS[zone], cfg = TRACKS[name];
    if (!cfg || cfg.bed !== bed || a._failedMusic.has(name)) return bed;
    if (a._musicWant === name) return cueFinished(a, name) ? bed : name;
    const clock = a.ctx.currentTime;
    if (a.muted || a._speaking || a._until.voice > clock || g.cutsceneActive || g._epShot ||
        g._scoreEnding || a._musicCur !== bed || a._musicWant !== bed ||
        now - g._scoreVisit.entered < 2000 ||
        clock - (a._lastInsert ?? -Infinity) < (zone === 'town' ? 720 : 360)) return bed;
    // Warm just one stream close to its cue. If the connection is slow
    // or play is interrupted, keep the original loop until the next pass.
    const delta = a._musicSlots[bed].el.currentTime - cfg.at;
    if (delta < -6 || delta > .45) return bed;
    const el = a._musicSlot(name)?.el;
    return delta >= 0 && el?.readyState >= 3 ? name : bed;
  }

  function scoreEnding(g, now, inCombat, inFilm) {
    const end = g._scoreEnding;
    if (!end) return;
    const a = g.audio;
    // Episode I plays the memory between the kill and the road. Preserve
    // that film's own audio and wait for present-day Lyra to finish.
    const memory = end.episode && end.episode === g._mq && end.episode.memory;
    if (end.hero !== g.player || end.zone !== g._mmoZoneKey || g.player.dead ||
        a.muted || g._dp || g._chal || inCombat || (inFilm && !memory) ||
        (end.episode && end.episode !== g._mq) || cueFinished(a, end.name)) {
      g._scoreEnding = null;
      return;
    }
    if (memory || inFilm) return;
    if (end.started && a._musicCur !== end.name && !a._startingMusic && now - end.startTime > 2400) {
      g._scoreEnding = null;
      return;
    }
    if (!end.started) {
      if (end.episode) {
        // Time spent inside the memory doesn't consume Lyra's speech window.
        end.readyAt ??= now;
        if (now - end.time < 300 || (a._speaking && now - end.readyAt < 12000)) return;
      }
      if (!end.episode && now - end.time > 2400) {
        g._scoreEnding = null;
        return;
      }
      end.started = true;
      end.startTime = now;
    }
    return end.name;
  }

  const dragonScene = new Set(['arrive', 'stand', 'broken', 'climax', 'seal', 'retreat']);
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    updateMMOWorld: GP.updateMMOWorld,
    applyDamageToMonster: GP.applyDamageToMonster,
    onBossDefeated: GP.onBossDefeated,
    damagePlayer: GP.damagePlayer
  };

  Object.assign(GP, {
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      if (!fromNetwork && (!attacker || attacker === this.player)) this._lastCombatAt = performance.now();
      return orig.applyDamageToMonster.apply(this, arguments);
    },

    damagePlayer() {
      this._lastCombatAt = performance.now();
      return orig.damagePlayer.apply(this, arguments);
    },

    // The HUD target also disappears on retreat and during transformations.
    // Only the guarded death callback can award an ending. Never modify
    // combat timers used by gameplay or replay a scripted line.
    onBossDefeated(mob, fromNetwork) {
      const result = orig.onBossDefeated?.apply(this, arguments);
      const a = this.audio, p = this.player, name = endingFor(mob);
      if (!name || !a?.ctx || a.muted || !p?.pos || p.dead || this._dp || this._chal ||
          !mob.dead || !local(mob, p) || this._cineView || window.CR_CINE?.running) return result;
      const now = performance.now();
      if (fromNetwork && !(a._bossMob === mob ||
          (mob.id != null && this._scoredBossId === mob.id && now - this._lastBossAt < 2500))) return result;
      if (name === 'p2_reprise' && !this._mq?.finale) return result;
      if (name === 'p2_resolve' && !(mob._chapterCleared && this.mmoState?.endingPending)) return result;
      this._scoreClearAt = now;
      this._scoreEnding = {name, time: now, hero: p, zone: this._mmoZoneKey,
        episode: mob._mqFung ? this._mq : null};
      return result;
    },

    updateMusicDirector(dt) {
      const a = this.audio;
      if (!a?.ctx || !a.requestMusic || !this.player?.pos) return;
      this._musicTick = (this._musicTick || 0) + dt;
      if (this._musicTick < .25) return;
      this._musicTick = 0;
      const now = performance.now(), mode = this._coveMusicMode;
      const cove = mode === 'prologue_intro';
      const lesson = cove && this._cvS?.beat?.n;
      const opening = this._op?.boss;
      const ring = this._mq?.ring?.boss;
      const p = this.player.pos;
      const active = a._bossMob;
      // The host can simulate a co-op boss on the opposite side of the map.
      const localBoss = a.bossActive && !active?.dead && local(active, this.player);
      const film = this._cineView || window.CR_CINE?.running;
      const zone = this._mmoZoneKey;
      if (!this._scoreVisit || zone !== this._scoreVisit.key) {
        this._scoreVisit = {key: zone, entered: now, arrival: a.ctx.currentTime};
      }
      let boss;
      if (dragonScene.has(opening?.state)) boss = 'ignaroth';
      else if (ring && !ring.dead && !this._mq.finale && (this._mq.rise || this._mq.shot)) boss = 'fungaron';
      else if (localBoss && !active?._opHidden) boss = bossScore(active);
      if (boss) {
        this._bossScore = boss;
        this._lastBossAt = now;
        // Keep only the identifier, never a despawned boss and its scene graph.
        this._scoredBossId = active?.id;
        // Warm only the relevant short ending, late in an actual boss fight.
        const ending = endingFor(active);
        if (ending && !a.muted && !cove && !film && !this._dp && !this._chal &&
            active.hp > 0 && active.hp < active.maxHp * .35 && !a._failedMusic.has(ending)) {
          a._musicSlot(ending);
        }
      }

      // Count only local aggressors. Three is enough to select the full band.
      let nearby = 0;
      const ms = this.monsters;
      if (ms && !boss) for (let i = 0; i < ms.length && nearby < 3; i++) {
        const m = ms[i];
        if (m.dead || !m.pos || m._opHidden || !(m.aggroTimer > 0 || m.windupTimer > 0 || m.attackAnimTimer > 0)) continue;
        const dx = m.pos.x - p.x, dz = m.pos.z - p.z;
        if (dx * dx + dz * dz < 400) nearby++;
      }
      if (nearby || (lesson >= 3 && lesson <= 6) || this._chal?.phase === 'run') this._lastCombatAt = now;
      if (lesson === 2) a.prepareBattleMusic();
      const clearedAt = this._scoreClearAt ?? -1e9;
      const fighting = this._lastCombatAt > clearedAt && now - this._lastCombatAt < 6500;
      const lyra = a._lyraUntil > a.ctx.currentTime;
      const n = this.nightFactor ?? this.skyUniforms?.uNight?.value ?? 0;
      if (this._musicNight) { if (n < .35) this._musicNight = false; }
      else if (n > .65) this._musicNight = true;
      a._musicBed = zone === 'catacombs' && !this._dp && !this._chal ? 'catacombs' :
        this._musicNight || this._dp ? 'explore_night' : 'explore_day';

      if (this._scoreEnding && this._scoreEnding.zone === zone) this._scoreVisit.skip = true;
      const ending = scoreEnding(this, now, boss || nearby || fighting || cove || mode === 'silent', film);
      let want;
      if (mode === 'silent' || enteringCove(this) || film) want = null;
      else if (this.player.dead) want = TRACKS[a._musicWant]?.tail ? null : a._musicWant;
      else if (boss) want = boss;
      else if (ending) want = ending;
      else if (this._mq?.finale || (cove && (lesson === 7 || this._cvS?.step === 'walk' || opening?.state === 'done'))) want = 'lyra';
      else if (lyra && a._lyraStory && !cove && !nearby && !this._dp && !this._chal && now - (this._lastCombatAt ?? -1e9) > 1000) want = 'lyra';
      else if (this._lastBossAt > clearedAt && now - this._lastBossAt < 4500) want = this._bossScore || 'boss_epic';
      else if (fighting) want = 'combat_p1';
      else if (cove) want = 'lyra';
      else if (lyra && !this._dp) want = 'lyra';
      else if (!this._dp && (zone === 'town' || (!zone && this.currentZone === 'ashenvale_bastion'))) want = 'town_day';
      else want = fieldScore(this, a._musicBed, now);

      want = explorationScore(this, want, now);
      if (want === 'combat_p1') {
        if (a._musicWant !== 'combat_p1' && a._musicWant !== 'combat') {
          this._fightStart = now;
          this._packAt = -1e9;
        }
        const age = now - this._fightStart;
        // Let a sustained duel build too. Hold the last tier briefly when a
        // pack thins, instead of changing phrases with every kill or respawn.
        if (nearby >= 3 || (age > 14500 && now - this._lastCombatAt < 2000)) this._packAt = now;
        const skirmish = nearby >= 2 || age >= 3800 || lesson >= 3;
        a._intensity = now - this._packAt < 4000 ? 2 : skirmish ? 1 : 0;
        const slot = a._musicSlots.combat_p1;
        // Keep the interactive arrangement for short fights and the tutorial.
        // Once Final Surge enters, stay with it through the combat grace period.
        const sustained = (age >= 11500 && nearby >= 3) ||
          (age >= 22000 && now - this._lastCombatAt < 1800);
        if (!cove && !a._failedMusic.has('combat') && (a._musicWant === 'combat' || sustained)) {
          want = 'combat';
        } else if (!a.muted && a._musicCur === want && slot?.phrase) {
          battlePhrase(a.ctx, slot, a._intensity);
        }
      }
      if (want !== a._musicWant) a.requestMusic(want);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateMusicDirector(dt);
    }
  });
})();
