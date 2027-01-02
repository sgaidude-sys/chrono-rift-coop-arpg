/* =============================================================================
 * Chrono-Rift — a calm first five levels (?calm=0 = off)
 *
 *  Play data (Dec 2026): half the players who finished the dragon opening left within two minutes
 *  of reaching the world, at level ~2. A play-through showed why: the moment the dragon left, the
 *  screen held about eight goals at once (first hunt, chest timer, Lyra's Signal Fragments card,
 *  quest panel + four bounties, a combat tip, "Talent Points Ready", combo hints, a movement
 *  tutorial), and after the first elite three blocking cards came in a row (weekly rule, daily cache).
 *
 *  For a NEW hero (it played the opening) until level 5 AND the opening story is done (never past 8), body.cr-calm:
 *   • hides the extras: bounties, chest timer, talent nudge, Lyra's signal line, combo hints,
 *     combat tips, the tutorial pill. The story goal, quest panel and skill unlock cards stay.
 *   • holds back the daily cache and the Signal Fragments card (they come right after level 5;
 *     the weekly rule card waits in mmo_weekly.js).
 *   • the tutorial skips Move / Sprint / Dodge for heroes who played the opening (they already did
 *     all three against the dragon) and starts at Perfect Parry after level 5.
 *   • a gold arrow around the hero points at the current goal (the same target AUTO walks to),
 *     with the distance, whenever it is more than a few metres away.
 *  Ends once per hero (mmoState.calmDone), so returning players never see it.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]calm=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const END_LEVEL = 5;

  const CSS = `
  body.cr-calm #cr-tal-nudge, body.cr-calm #cr-chest, body.cr-calm .cr-bounty, body.cr-calm #cr-lyra-sig,
  body.cr-calm #dir-moves, body.cr-calm #touch-moves, body.cr-calm #combat-tip, body.cr-calm #tut-pill, body.cr-calm #tut-hint,
  body.cr-calm #cr-lyra-intro, body.cr-calm .cr-wk, body.cr-calm .cr-daily-trk, body.cr-calm .cr-set-trk, body.cr-calm .cr-weekly,
  body.cr-calm .cr-inc { display: none !important; }
  /* Give the scrollable tracker and move strip independent layers when
     the tutorial releases the HUD. This also applies to the town warm-up. */
  body.cr-ingame:not(.touch-ui):not(.cr-in-cove) :is(#story-tracker, #dir-moves) { will-change: opacity; }
  /* the first hunt / Alpha / report beats: the banner and the arrow are the goal; Elric's quests come after */
  body.cr-calm.cr-calm-op #story-tracker { display: none !important; }
  #cr-goal-arrow { position: fixed; left: 0; top: 0; z-index: 14; pointer-events: none; display: none; transform: translate(-50%, -50%); }
  #cr-goal-arrow.on { display: block; }
  #cr-goal-arrow .a { width: 0; height: 0; border-left: 15px solid transparent; border-right: 15px solid transparent; border-bottom: 28px solid #f2c94c;
    filter: drop-shadow(0 0 6px rgba(242,201,76,.85)) drop-shadow(0 2px 2px rgba(0,0,0,.6)); animation: crGoalPulse 1.1s ease-in-out infinite; }
  #cr-goal-arrow .d { position: absolute; left: 50%; top: 30px; transform: translateX(-50%); white-space: nowrap; font: 800 11px/1 'Plus Jakarta Sans', Inter, sans-serif;
    color: #ffe9a8; letter-spacing: .06em; text-shadow: 0 1px 3px #000, 0 0 6px rgba(0,0,0,.8); }
  @keyframes crGoalPulse { 0%,100% { opacity: .75; } 50% { opacity: 1; } }
  `;

  const orig = {
    updateMMOWorld: GP.updateMMOWorld, teachTip: GP.teachTip, dlyOpen: GP.dlyOpen,
    lyraFragIntro: GP.lyraFragIntro, updateTutorial: GP.updateTutorial, startTutorial: GP.startTutorial
  };
  const calmOn = () => document.body.classList.contains('cr-calm');

  Object.assign(GP, {
    // a new hero (played the opening) below level 5 who has not finished the calm stretch yet
    calmWanted() {
      const st = this.mmoState, p = this.player;
      if (!st || !p || st.calmDone) return false;
      const op = st.opening;
      if (!op || !((op.stage || 0) >= 1)) return false;
      const lv = p.level || 1;
      if (lv >= END_LEVEL + 3) return false;                 // safety: never past level 8
      return lv < END_LEVEL || (op.stage || 0) < 7;           // level 5 AND the opening's story beats done
    },

    calmEnd() {
      const st = this.mmoState;
      if (st && !st.calmDone) { st.calmDone = 1; if (this.saveMMOState) this.saveMMOState(); }
      document.body.classList.remove('cr-calm', 'cr-calm-op');
      const a = document.getElementById('cr-goal-arrow'); if (a) a.classList.remove('on');
      // what was held back comes now, a few seconds apart
      if (this._calmFrag && orig.lyraFragIntro) { this._calmFrag = false; setTimeout(() => { try { orig.lyraFragIntro.call(this); } catch (e) { /* cosmetic */ } }, 4000); }
      // the daily cache opens by itself (mmo_daily.js retries every few calm seconds)
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      try {
        if (!this.isInWorld) return r;
        this._calmT = (this._calmT || 0) - (dt || 0.016);
        if (this._calmT <= 0) {
          this._calmT = 0.5;
          const want = this.calmWanted();
          if (want && !calmOn()) {
            if (!document.getElementById('cr-calm-css')) { const s = document.createElement('style'); s.id = 'cr-calm-css'; s.textContent = CSS; document.head.appendChild(s); }
            document.body.classList.add('cr-calm');
          } else if (!want && calmOn()) this.calmEnd();
          const op = this.mmoState && this.mmoState.opening, opBeat = !!(want && op && (op.stage || 0) < 7);
          if (opBeat !== document.body.classList.contains('cr-calm-op')) document.body.classList.toggle('cr-calm-op', opBeat);
        }
        if (calmOn()) this.calmArrow();
      } catch (e) { /* never break the frame */ }
      return r;
    },

    // gold arrow around the hero toward the current goal
    calmArrow() {
      let el = document.getElementById('cr-goal-arrow');
      if (!el) { el = document.createElement('div'); el.id = 'cr-goal-arrow'; el.innerHTML = '<div class="a"></div><div class="d"></div>'; document.body.appendChild(el); }
      const p = this.player, cam = this.camera;
      const t = this.getMobileObjectiveTarget && this.getMobileObjectiveTarget();
      const busy = this.cutsceneActive || this.isAnyModalOpen || (this._op && !this._op.done) || !p || !p.pos || !cam || typeof THREE === 'undefined';
      const dist = t && p && p.pos ? Math.hypot(t.x - p.pos.x, t.z - p.pos.z) : 0;
      if (busy || !t || dist < 9 || this._mqOnTrail) { el.classList.remove('on'); return; }
      const W = window.innerWidth, H = window.innerHeight;
      const v1 = this._calmV1 || (this._calmV1 = new THREE.Vector3()), v2 = this._calmV2 || (this._calmV2 = new THREE.Vector3());
      v1.set(p.pos.x, (p.pos.y || 0) + 1, p.pos.z).project(cam);
      // a point a few metres toward the goal on the ground: its screen direction is the arrow's
      const k = Math.min(4, dist) / dist;
      v2.set(p.pos.x + (t.x - p.pos.x) * k, (p.pos.y || 0) + 1, p.pos.z + (t.z - p.pos.z) * k).project(cam);
      const hx = (v1.x + 1) / 2 * W, hy = (1 - v1.y) / 2 * H;
      let dx = (v2.x - v1.x) * W, dy = -(v2.y - v1.y) * H;
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const R = Math.min(W, H) * 0.12 + 30;
      el.style.left = (hx + dx * R) + 'px';
      el.style.top = (hy + dy * R) + 'px';
      const ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      el.querySelector('.a').style.transform = `rotate(${ang.toFixed(1)}deg)`;
      const d = el.querySelector('.d'), txt = `${t.label ? t.label + ' · ' : ''}${Math.round(dist)} m`;
      if (d.textContent !== txt) d.textContent = txt;
      el.classList.add('on');
    },

    teachTip(id) {
      if (calmOn()) return false;                 // not shown, not marked seen: it can come later
      return orig.teachTip ? orig.teachTip.apply(this, arguments) : false;
    },

    dlyOpen() {
      if (calmOn() && !(this.dlyGift && this.dlyGift())) return;   // not marked shown: mmo_daily.js opens it after level 5; what Lyra promised yesterday does not wait
      return orig.dlyOpen ? orig.dlyOpen.apply(this, arguments) : undefined;
    },

    lyraFragIntro() {
      if (calmOn()) { this._calmFrag = true; return; }
      return orig.lyraFragIntro ? orig.lyraFragIntro.apply(this, arguments) : undefined;
    },

    updateTutorial(dt) {
      if (calmOn()) return;
      return orig.updateTutorial ? orig.updateTutorial.apply(this, arguments) : undefined;
    },

    // heroes who fought the dragon already moved, sprinted and rolled: start at Perfect Parry
    startTutorial(step) {
      const st = this.mmoState;
      if ((step || 0) < 3 && st && st.opening && (st.opening.stage || 0) >= 1 && !this._calmReplay) step = 3;
      return orig.startTutorial ? orig.startTutorial.call(this, step) : undefined;
    }
  });

  // "Replay Tutorial" in Settings still starts from the first step
  if (GP.replayTutorial) {
    const rp = GP.replayTutorial;
    GP.replayTutorial = function () { this._calmReplay = true; try { return rp.apply(this, arguments); } finally { this._calmReplay = false; } };
  }
})();
