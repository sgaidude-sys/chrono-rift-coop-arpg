/* =============================================================================
 * Chrono-Rift — come back where you left off
 *
 *  Every few seconds the hero's nearest discovered waypoint (the Bastion counts) is noted in their
 *  save (mmoState.resumeWp: one short id, saved with the rest of the hero; no extra network). On the
 *  next login the hero arrives at that waypoint instead of the Bastion, and only that zone's outpost
 *  is built.
 *
 *  Never on a brand-new hero (the prologue and first hunt stay as they are), never while a cutscene
 *  or the opening fight runs, and never to a waypoint the hero hasn't discovered: anything odd falls
 *  back to the Bastion as before. The hero list shows where each hero will arrive.
 *
 *  Off switch: ?resume=0 (or localStorage cr_resume_off = 1). window.CR_RESUME shows what it did.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('resume') === '0';
  try { if (localStorage.getItem('cr_resume_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  const info = { off, applied: false, to: null, why: null, tracked: null };
  window.CR_RESUME = info;
  if (off) return;

  const HINT = 'cr_resume_';                                     // + hero id: waypoint name for the hero list
  const charId = () => { try { const c = JSON.parse(sessionStorage.getItem('cr_char') || 'null'); return c && c.id; } catch (e) { return null; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function nearestWp(g) {
    const p = g.player, st = g.mmoState; if (!p || !st || !g.waypoints) return null;
    let best = null, bd = Infinity;
    for (let i = 0; i < g.waypoints.length; i++) {
      const wp = g.waypoints[i];
      if (!wp.isTown && !st.waypoints.has(wp.id)) continue;
      const x = wp.isTown ? 0 : wp.x, z = wp.isTown ? 10 : wp.z;
      const d = (x - p.pos.x) * (x - p.pos.x) + (z - p.pos.z) * (z - p.pos.z);
      if (d < bd) { bd = d; best = wp; }
    }
    return best;
  }

  // the hero may arrive away from the Bastion: past the opening, nothing scripted running
  function canResume(g) {
    if (g._op || g.cutsceneActive) return false;
    const seen = g.storyState && g.storyState.seen && g.storyState.seen.has && g.storyState.seen.has('ch1');
    return (g.player && g.player.level >= 2) || !!seen;
  }

  function tryResume(g) {
    const st = g.mmoState, id = st && st.resumeWp;
    if (!id || id === 'town') { info.why = 'no saved spot / Bastion'; return true; }
    const wp = (g.waypoints || []).find((w) => w.id === id);
    if (!wp || !st.waypoints.has(id)) { info.why = 'unknown or undiscovered waypoint'; return true; }
    if (!canResume(g)) return false;                             // wait a little (cutscene, opening)
    g.warpToZone(id);
    info.to = id; info.why = 'resumed';
    try { g.showLootToast && g.showLootToast(`📍 Welcome back: ${wp.name}`); } catch (e) { /* cosmetic */ }
    return true;
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld, acctShowChars: GP.acctShowChars };
  Object.assign(GP, {
    rememberWaypoint(wp) {
      if (!wp || this.mmoState.resumeWp === wp.id) return;
      this.mmoState.resumeWp = wp.id; info.tracked = wp.id;
      const cid = charId();
      if (cid) { try { localStorage.setItem(HINT + cid, wp.name); } catch (e) { /* storage blocked */ } }
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      if (!this.isInWorld || !this.mmoState) return r;
      const step = Math.min(dt || 0.016, 0.1);
      // the login move: whatever way the world was entered (hero list, room join), shortly after arriving
      if (!info.applied) {
        this._crResumeIn = (this._crResumeIn || 0) + step;
        if (this._crResumeIn < 0.75) return r;
        let done = true;
        try { done = tryResume(this) || this._crResumeIn > 12; } catch (e) { info.why = 'error: ' + (e && e.message); }
        if (done) { info.applied = true; if (!info.why) info.why = 'gave up (scene busy)'; }
        return r;
      }
      // then note the spot every 2 s (only after the login move, or the Bastion start would overwrite it)
      this._crResumeT = (this._crResumeT || 0) - step;
      if (this._crResumeT > 0) return r;
      this._crResumeT = 2;
      try {
        if (this._op || this.cutsceneActive || !this.player || this.player.hp <= 0) return r;
        const wp = nearestWp(this); if (!wp) return r;
        this.rememberWaypoint(wp);
      } catch (e) { /* tracking is best effort */ }
      return r;
    },

    // the hero list: where each hero will arrive
    async acctShowChars() {
      const r = orig.acctShowChars ? await orig.acctShowChars.apply(this, arguments) : undefined;
      try {
        const A = this._acct; if (!A || !A.pane || !A.chars) return r;
        A.pane.querySelectorAll('.ch[data-i]').forEach((el) => {
          const c = A.chars[+el.dataset.i]; if (!c) return;
          let nm = null; try { nm = localStorage.getItem(HINT + c.id); } catch (e) { /* storage blocked */ }
          const meta = el.querySelector('.meta');
          if (nm && meta && !meta.querySelector('.cr-resume')) meta.insertAdjacentHTML('beforeend', `<span class="cr-resume"> · 📍 ${esc(nm)}</span>`);
        });
      } catch (e) { /* cosmetic */ }
      return r;
    }
  });
})();
