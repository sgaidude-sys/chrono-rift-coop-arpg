/* =============================================================================
 * Chrono-Rift — a boss always gets to fight (?bossgate=0 = off)
 *
 *  Bosses used to stand open while they were being introduced, and their phases were only marks on the
 *  health bar: a strong hero with an ultimate went straight past both and never saw the signature move.
 *
 *   • ENTRANCE: while his shot is on screen a boss takes no damage, no guard damage and no launch, and
 *     special moves wait (they are not spent on him by accident).
 *   • ROAR: he cannot be hurt while he changes phase.
 *   • PHASES: health stops just above the next mark until he has fought back in this phase, his signature
 *     move included. If he is being juggled when that happens he breaks free. The signature comes at once.
 *   • BURST: damage far above a normal pace is softened, so an ultimate still takes a large bite.
 *   • Every hold has a time limit. Bosses far below the hero's level need one attack per phase, not the set.
 *  With other players the entrance and burst rules apply; the holds are for a hero fighting alone.
 *  All damage asks bossAllow(m, n): the core hit code and the three giants' hurt().
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]bossgate=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {};
  for (const k of ['applyDamageToMonster', 'ccApply', 'staggerMob', 'addPosture', 'useSkill', 'updateMMOWorld']) orig[k] = GP[k];
  const T = { cap: .16, refill: .07, over: .3, limit: 8, turn: 9, last: .04, step: .012, easy: 15 };
  const stats = { intro: 0, holds: 0, freed: 0, timeouts: 0, softened: 0 };
  const REST = new Set(['wait', 'roar', 'stalk', 'open', 'recover', 'parried', 'jam', 'kneel', 'skid']);

  const boss = (m) => !!(m && m.isBoss && m.bossDef && !m._opWyrm && !m._wyrmHead && !m._tiHead && !m._igHead && !m._thornOf);
  const solo = (g) => !(g.remotePeers && g.remotePeers.size) && (!g.isSimHost || g.isSimHost());

  // how this boss counts its phases, whichever fight script drives it
  function read(m) {
    const D = m._duel, F = m._tb || m._ig || m._ti;
    if (D) return { D, ph: D.phase, lim: [.66, .33], roar: D.st === 'bloom', special: (D.cfg && D.cfg.special) || 'ricochet' };
    if (F) return { F, ph: F.ph, lim: (F.D && F.D.PH) || [.66, .33], roar: F.st === 'roar' };
    const st = m.bossState, P = m.bossDef.phases || [];
    return { st, ph: st ? st.phase : 0, lim: P.slice(1).map((p) => p.hp), roar: false };
  }
  const gate = (m) => m._gate || (m._gate = { ph: 0, moves: 0, sp: false, hold: 0, held: false, wait: 0, b: T.cap, low: false, mv: null, mvT: 0, st: '', stT: 0, since: 0, ok: false });

  function intro(g, m) {
    if (g.cutsceneActive) return true;
    if (m._mqFung) return !!(g._mq && g._mq.shot);
    if (m._wwGrim) return !!(g._ww && g._ww.shot);
    return false;
  }
  const easy = (g, m) => !m._mqFung && !m._wwGrim && (g.player.level || 1) >= (m.level || 1) + T.easy;
  // once he has had his say in this phase it stays so
  const ready = (g, m, G, S) => G.ok || (G.ok = answered(g, m, G, S));
  function answered(g, m, G, S) {
    if (G.hold > T.limit) return true;
    // once his health has stopped, one answer is enough: the signature move, or any attack in the first phase
    if (G.held && !S.st && (S.ph > 0 && S.D ? G.sp : G.since > 0)) return true;
    const few = easy(g, m) ? 1 : 2, turns = S.st ? Math.min(few + 1, ((m.bossDef.phases[S.ph] || {}).rotation || []).length || 1) : few;
    return G.moves >= turns && (S.ph === 0 || !S.D || G.sp || easy(g, m));
  }

  // held in the air or reeling when his health stops: he comes down, shoves the hero off and answers
  function free(g, m, S) {
    if (!S.D) return;
    if (m.cc && m.cc.st === 1) { S.D.tired = true; m.cc.slam = true; m.cc.hold = 0; m.cc.vy = Math.min(m.cc.vy || 0, -13); if (g._blAirTarget === m) g._blAirT = 0; stats.freed++; }
    else if (m.staggerTimer > .35) { m.staggerTimer = .35; stats.freed++; }
    if (S.ph > 0) S.D.ricAt = (S.D.count || 0) - 9;                       // the signature move is next
    S.D.cd = Math.min(S.D.cd || 0, .25);
  }

  Object.assign(GP, {
    // how much of this damage the boss really takes
    bossAllow(m, n) {
      if (!boss(m) || m.dead || !(n > 0) || m._tiKill || m._tbKill || m._igKill) return n;
      if (intro(this, m)) { stats.intro++; return 0; }
      const S = read(m), G = gate(m), max = m.maxHp || 1;
      if (S.roar) return 0;
      const share = n / max, full = Math.min(share, G.b);
      if (share > full) { stats.softened++; n = Math.max(1, Math.round((full + (share - full) * T.over) * max)); }
      G.b -= full;
      if (!solo(this)) return n;
      const next = S.lim[S.ph], ok = ready(this, m, G, S);
      let floor = next == null ? (ok ? 0 : T.last) : ok ? (G.wait > T.turn ? (S.lim[S.ph + 1] ?? T.last) : next) : next + T.step;
      floor = Math.floor(floor * max);
      if (m.hp - n >= floor && !(floor > 0 && m.hp - n < floor + .5)) return n;
      if (floor <= 0) return n;
      if (!G.held) { G.held = true; G.since = 0; stats.holds++; free(this, m, S); }
      return Math.max(0, Math.round(m.hp - floor));
    },
    applyDamageToMonster(m, dmg, heavy, by, fromNetwork) {
      if (!fromNetwork && boss(m) && intro(this, m)) { stats.intro++; return undefined; }
      return orig.applyDamageToMonster.apply(this, arguments);
    },
    ccApply(m) { if (boss(m) && intro(this, m)) return false; return orig.ccApply.apply(this, arguments); },
    addPosture(m) { if (boss(m) && (intro(this, m) || (m._gate && m._gate.held))) return undefined; return orig.addPosture.apply(this, arguments); },
    staggerMob(m, dur) {
      if (boss(m) && (intro(this, m) || (m._gate && m._gate.held && dur > 1))) return false;
      return orig.staggerMob.apply(this, arguments);
    },
    useSkill(slot, ai, actor) {
      if (slot > 1 && !ai && (!actor || actor === this.player) && this._gateIntro) return undefined;
      return orig.useSkill.apply(this, arguments);
    },
    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld || !this.monsters) return r;
      let show = false, held = null;
      for (const m of this.monsters) {
        if (!m || !m.isBoss || m.dead || !boss(m)) continue;
        if ((m._mqFung || m._wwGrim) && intro(this, m)) show = true;
        const S = read(m), G = gate(m), k = m.hp / (m.maxHp || 1);
        if (k > .995 && G.low) { m._gate = null; continue; }              // walked home, or a new form on a fresh bar
        if (k < .985) G.low = true;
        if (S.ph !== G.ph) { G.ph = S.ph; G.moves = 0; G.sp = false; G.hold = G.wait = 0; G.held = G.ok = false; G.since = 0; }
        G.b = Math.min(T.cap, G.b + T.refill * dt);
        if (S.D) {                                                        // an attack counts once its first blow has been struck
          const mv = S.D.mv;
          if (mv !== G.mv) { G.mv = mv; G.seen = false; }
          if (mv && !G.seen) { const h = mv.hits && mv.hits[0]; if (h ? h.done || S.D.t > h.t : S.D.t > 1) { G.seen = true; G.moves++; G.since++; if (mv.id === S.special) G.sp = true; } }
        } else if (S.F) {
          if (S.F.st !== G.st) { G.st = S.F.st; G.seen = REST.has(G.st); }
          if (!G.seen && S.F.t > .8) { G.seen = true; G.moves++; G.since++; }
          if (G.held && S.F.tp > 0) S.F.tp = 0;                            // Thornback is not toppled again before he answers
        } else if (S.st) G.moves = S.st.rot;
        if (G.held) {
          held = m;
          if (!ready(this, m, G, S)) { G.hold += dt; if (G.hold > T.limit) stats.timeouts++; }
          else { const next = S.lim[S.ph]; if (next == null || k > next + .002) G.held = false; else G.wait += dt; }
        }
      }
      this._gateIntro = show;
      if (held !== this._gateHeld) {
        this._gateHeld = held; const H = document.getElementById('boss-hud');
        if (H) H.classList.toggle('cr-hold', !!held);
      }
      return r;
    }
  });
  const st = document.createElement('style');
  // his health bar turns to iron while it cannot fall: a reason for the player, in the place they are looking
  st.textContent = `#boss-hud.cr-hold .boss-hp-track { box-shadow: 0 0 0 1px #f3d79a, 0 0 9px rgba(243,215,154,.55) !important; }
  #boss-hud.cr-hold #boss-hp-fill { background: linear-gradient(180deg, #e9d3a0, #a98444) !important; }`;
  document.head.appendChild(st);
  window.CR_BOSSGATE = { T, stats, read };
})();
