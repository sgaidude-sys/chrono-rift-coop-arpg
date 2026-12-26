/* =============================================================================
 * Chrono-Rift — style rank (combat upgrade, phase 2)
 *
 *  Replaces the plain hit counter with a live D → C → B → A → S → SS → SSS gauge.
 *
 *  Scoring (local to each hero):
 *   • every hit you land scores by the move that caused it: basic attack 4,
 *     skills 9, ultimate 14, capped per cast so one AoE can't fill the bar
 *   • variety matters: a move you used recently scores less each time
 *     (1 → 1 → 1 fades to 100% / 60% / 35% / 20% / 12%), mixing moves keeps it fresh
 *   • combat physics add flair: juggling an airborne foe +5, hitting a downed
 *     foe +4, a launch +8, a slam +10, a kill +12
 *   • a Perfect Parry jumps you up one rank
 *   • the gauge drains when you stop fighting (faster at high ranks), and a
 *     heavy hit drops you 1 rank (8%+ of max HP) or 2 ranks (20%+)
 *
 *  Rank bonuses: +3% attack speed and +2.5% move speed per rank above D (SSS:
 *  +18% / +15%), and your weapon trail burns brighter, turning crimson at S.
 *
 *  Style pays: every kill adds bonus gold to a pot (C +10% … SSS +100% of the foe's gold) and gives
 *  extra XP at once (up to +40%). From S up, a kill can drop one extra item. The pot is paid out with
 *  a short "Style bonus" line when the fight dies down. Tuning: PAY below. Grey foes pay nothing.
 * ============================================================================= */
(function () {
  'use strict';
  const RANKS = [
    { l: 'D', name: 'Dauntless', c: '#9fb3d9' },
    { l: 'C', name: 'Cutthroat', c: '#7fe3ff' },
    { l: 'B', name: 'Brutal', c: '#7dffb0' },
    { l: 'A', name: 'Arcane', c: '#ffd56b' },
    { l: 'S', name: 'Savage', c: '#ff9a3c' },
    { l: 'SS', name: 'Sovereign', c: '#ff4f6a' },
    { l: 'SSS', name: 'Rift-Shattering', c: '#ff2a8a' }
  ];
  const PER_RANK = 100, MAX = PER_RANK * RANKS.length - 1;
  const FRESH = [1, 0.6, 0.35, 0.2, 0.12];
  const BASE = { b: 4, s2: 9, s3: 9, s4: 9, ult: 14, mv_lunge: 8, mv_rise: 9, mv_break: 9, ms_delay: 10, ms_wheel: 8, ms_flurry: 6, ms_release: 14,
    ms_b_delay: 12, ms_b_step: 8, ms_b_wheel: 6, ms_b_flurry: 6, ms_b_release: 5, ms_r_delay: 5, ms_r_step: 6, ms_r_wheel: 5, ms_r_flurry: 6, ms_r_release: 14, ms_a_delay: 6, ms_a_step: 9, ms_a_wheel: 13, ms_a_flurry: 6, ms_a_release: 14 };
  const CAST_CAP = 40;
  // per rank D … SSS: bonus gold, bonus XP, chance of one extra item from a kill
  const PAY = { gold: [0, 0.1, 0.2, 0.3, 0.5, 0.75, 1], xp: [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4], item: [0, 0, 0, 0, 0.04, 0.07, 0.1] };
  const SHOW_AT = 6;                         // points before the gauge appears

  const css = `
  #style-rank { position: fixed; right: 4.2vw; top: 33%; text-align: right; pointer-events: none; z-index: 59; opacity: 0; transition: opacity .3s; }
  #style-rank.on { opacity: 1; }
  #style-rank .l { font: 900 64px/0.9 'Cinzel', Georgia, serif; letter-spacing: -2px; display: inline-block; transform-origin: 100% 70%;
    text-shadow: 0 0 18px currentColor, 0 3px 0 rgba(0,0,0,.55); }
  #style-rank .l.up { animation: styleUp .35s cubic-bezier(.2,1.6,.4,1); }
  #style-rank .l.down { animation: styleDown .35s ease-out; }
  @keyframes styleUp { 0% { transform: scale(1.9) rotate(-6deg); filter: brightness(2.2); } 100% { transform: none; filter: none; } }
  @keyframes styleDown { 0% { transform: translateX(-10px); filter: grayscale(1) brightness(.6); } 100% { transform: none; filter: none; } }
  #style-rank .nm { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 4px; text-transform: uppercase; margin-top: 4px; opacity: .9; }
  #style-rank .gauge { width: 150px; height: 5px; margin: 7px 0 0 auto; background: rgba(245,242,235,.13); border-radius: 3px; overflow: hidden; }
  #style-rank .gauge i { display: block; height: 100%; width: 100%; transform-origin: left; transform: scaleX(0); border-radius: 3px; transition: transform .12s linear; box-shadow: 0 0 10px currentColor; }
  #style-rank .hits { font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 3px; color: rgba(245,242,235,.6); margin-top: 6px; }
  #style-rank .hits b { font-size: 15px; color: #f5f2eb; letter-spacing: 0; margin-right: 4px; }
  #style-rank .pay { font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .6px; color: #f3d478; margin-top: 4px; min-height: 14px; }
  #style-pay { position: fixed; right: 4.2vw; top: 33%; text-align: right; pointer-events: none; z-index: 59; opacity: 0; transform: translateY(6px); transition: opacity .35s, transform .35s; }
  #style-pay.on { opacity: 1; transform: none; }
  #style-pay .t { font: 700 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 2.4px; text-transform: uppercase; color: rgba(245,242,235,.72); }
  #style-pay .g { font: 800 24px/1.25 'Cinzel', Georgia, serif; color: #f3d478; text-shadow: 0 2px 8px rgba(0,0,0,.7); }
  body.epic-cine #style-pay, body.cr-title-on #style-pay { opacity: 0 !important; }
  body.touch-ui #style-pay { top: 172px; right: 10px; }
  body.touch-ui #style-pay .g { font-size: 17px; }
  body.touch-ui #style-rank .pay { font-size: 9.5px; margin-top: 2px; }
  #epic-combo { display: none !important; }
  body.epic-cine #style-rank, body.cr-title-on #style-rank { opacity: 0 !important; }
  body.touch-ui #style-rank { top: 172px; right: 10px; }
  body.touch-ui #style-rank .l { font-size: 36px; }
  body.touch-ui #style-rank .gauge { width: 88px; }
  @media (max-height: 500px) {
    body.touch-ui #style-rank { top: 106px; right: 10px; }
    body.touch-ui #style-rank .l { font-size: 28px; }
    body.touch-ui #style-rank .nm { font-size: 9px; letter-spacing: 2px; }
    body.touch-ui #style-rank .gauge { width: 72px; height: 3px; }
  }`;

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, useSkill: GP.useSkill,
    applyDamageToMonster: GP.applyDamageToMonster, damagePlayer: GP.damagePlayer, perfectParry: GP.perfectParry,
    getMoveSpeedMult: GP.getMoveSpeedMult, ccApply: GP.ccApply, updateWeaponTrails: GP.updateWeaponTrails,
    grantKillRewards: GP.grantKillRewards, gainXP: GP.gainXP
  };
  const _c = new THREE.Color(), _gold = new THREE.Color(0xfff2cc), _crim = new THREE.Color(0xff2a5a);

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      if (!document.getElementById('style-rank-css')) {
        const st = document.createElement('style'); st.id = 'style-rank-css'; st.textContent = css; document.head.appendChild(st);
      }
      let el = document.getElementById('style-rank');
      if (!el) {
        el = document.createElement('div'); el.id = 'style-rank';
        el.innerHTML = '<span class="l">D</span><div class="nm"></div><div class="gauge"><i></i></div><div class="hits"><b>0</b>HITS</div><div class="pay"></div>';
        document.body.appendChild(el);
      }
      let pay = document.getElementById('style-pay');
      if (!pay) { pay = document.createElement('div'); pay.id = 'style-pay'; document.body.appendChild(pay); }
      this._style = {
        el, L: el.querySelector('.l'), nm: el.querySelector('.nm'), bar: el.querySelector('.gauge i'), hits: el.querySelector('.hits b'),
        payTag: el.querySelector('.pay'), payEl: pay, pot: 0, top: 0, kills: 0,
        pts: 0, rank: -1, shown: false, hitN: 0, idle: 0, hist: [], cast: null, castPts: 0
      };
      this.styleRender(true);
    },

    styleRank() { const S = this._style; return S ? Math.min(RANKS.length - 1, Math.floor(S.pts / PER_RANK)) : 0; },

    styleAdd(pts) {
      const S = this._style; if (!S || pts <= 0) return;
      S.pts = Math.min(MAX, S.pts + pts);
      S.idle = 0;
      this.styleRender();
    },

    // knock the gauge down n ranks (keeps a little progress so it doesn't feel like a reset)
    styleDrop(n) {
      const S = this._style; if (!S || S.pts <= 0) return;
      const r = Math.max(0, this.styleRank() - n);
      S.pts = Math.min(S.pts, r * PER_RANK + PER_RANK * 0.3);
      this.styleRender();
    },

    styleRender(force) {
      const S = this._style; if (!S) return;
      const r = this.styleRank(), R = RANKS[r];
      if (r !== S.rank || force) {
        const up = r > S.rank;
        S.el.dataset.rank = r;
        S.L.textContent = R.l; S.L.style.color = R.c; S.nm.textContent = R.name; S.nm.style.color = R.c;
        S.bar.style.background = R.c; S.bar.style.color = R.c;
        S.payTag.textContent = PAY.gold[r] ? `+${Math.round(PAY.gold[r] * 100)}% gold` : '';
        if (!force) {
          if (S.L.animate) {
            S.rankAnim?.cancel();
            S.rankAnim = S.L.animate([
              up ? { transform: 'scale(1.9) rotate(-6deg)', filter: 'brightness(2.2)' }
                 : { transform: 'translateX(-10px)', filter: 'grayscale(1) brightness(.6)' },
              { transform: 'none', filter: 'none' }
            ], { duration: 350, easing: up ? 'cubic-bezier(.2,1.6,.4,1)' : 'ease-out' });
          } else {
            S.L.classList.remove('up', 'down');
            S.L.classList.add(up ? 'up' : 'down');
          }
          if (up && r >= 4) {
            if (this.epicCallout) this.epicCallout(`${R.l} · ${R.name.toUpperCase()}`, R.c);
            if (this.epicImpact) this.epicImpact(0.6 + (r - 4) * 0.25, 0.12);
          }
        }
        S.rank = r;
      }
      const pct = r === RANKS.length - 1 && S.pts >= MAX - 1 ? 100 : Math.round((S.pts % PER_RANK) * 100 / PER_RANK);
      if (force || pct !== S.drawnPct) { S.bar.style.transform = 'scaleX(' + (pct / 100) + ')'; S.drawnPct = pct; }
      if (force || S.hitN !== S.drawnHits) { S.hits.textContent = S.hitN; S.drawnHits = S.hitN; }
      const show = S.pts >= SHOW_AT;
      if (show !== S.shown) { S.shown = show; S.el.classList.toggle('on', show); }
    },

    // ---- scoring -------------------------------------------------------------------
    useSkill(slot, isRemoteOrAI, actor) {
      const local = (!actor || actor === this.player) && !isRemoteOrAI;
      const p = this.player;
      const before = local && p.cooldowns ? p.cooldowns[slot] || 0 : 0;
      const r = orig.useSkill.apply(this, arguments);
      const S = this._style;
      if (!local || !S || this._styleInSkill) return r;
      const after = p.cooldowns ? p.cooldowns[slot] || 0 : 0;
      if (after <= before + 0.001) return r;                       // refused
      this.styleNoteCast(slot === 1 ? 'b' : (slot === 5 ? 'ult' : 's' + slot));
      // rank bonus: faster attacks (the basic attack swing and its cooldown)
      const asp = 1 - this.styleRank() * 0.03;
      if (asp < 1) {
        if (slot === 1) p.cooldowns[1] *= asp;
        if (p.attackTimer > 0) p.attackTimer *= asp;
      }
      return r;
    },

    // a new move started: later hits score by it, with less for recently repeated moves
    styleNoteCast(kind) {
      const S = this._style; if (!S) return;
      const same = S.hist.filter(k => k === kind).length;
      S.hist.push(kind); if (S.hist.length > 5) S.hist.shift();
      S.cast = { kind, fresh: FRESH[Math.min(same, FRESH.length - 1)], at: performance.now() };
      S.castPts = 0;
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      const S = this._style;
      const local = !fromNetwork && (!attacker || attacker === this.player);
      if (!S || !local || !mob || mob.dead) return orig.applyDamageToMonster.apply(this, arguments);
      const wasAlive = mob.hp > 0;
      const st = this.ccState ? this.ccState(mob) : 'ground';
      const r = orig.applyDamageToMonster.apply(this, arguments);
      if (!wasAlive) return r;
      const c = S.cast && performance.now() - S.cast.at < 1500 ? S.cast : { kind: 'b', fresh: 0.5 };
      let pts = (BASE[c.kind] || 6) * c.fresh;
      if (st === 'air') pts += 5;
      else if (st === 'down') pts += 4;
      const room = CAST_CAP - S.castPts;
      pts = Math.max(0, Math.min(pts, room));
      S.castPts += pts;
      S.hitN++;
      if (mob.hp <= 0 || mob.dead) pts += 12;
      this.styleAdd(pts);
      return r;
    },

    ccApply(m, tag, o, caster) {
      const r = orig.ccApply ? orig.ccApply.apply(this, arguments) : false;
      if (r && (!caster || caster === this.player)) {
        if (tag === 'launch') this.styleAdd(8);
        else if (tag === 'slam') this.styleAdd(10);
      }
      return r;
    },

    perfectParry(attacker) {
      const r = orig.perfectParry.apply(this, arguments);
      const S = this._style;
      if (S) { S.pts = Math.min(MAX, (this.styleRank() + 1) * PER_RANK + 10); S.idle = 0; this.styleRender(); }
      return r;
    },

    damagePlayer(dmg) {
      const p = this.player, before = p ? p.hp : 0;
      const r = orig.damagePlayer.apply(this, arguments);
      if (p && this._style && before > p.hp) {
        const f = (before - p.hp) / Math.max(1, p.maxHp);
        if (f >= 0.2) this.styleDrop(2); else if (f >= 0.08) this.styleDrop(1);
      }
      return r;
    },

    // ---- rank bonuses -----------------------------------------------------------------
    getMoveSpeedMult() {
      const b = orig.getMoveSpeedMult ? orig.getMoveSpeedMult.apply(this, arguments) : 1;
      return b * (1 + this.styleRank() * 0.025);
    },

    updateWeaponTrails() {
      if (orig.updateWeaponTrails) orig.updateWeaponTrails.apply(this, arguments);
      const r = this.styleRank();
      if (!this._trails || r <= 0) return;
      const tr = this._trails.find(t => t.owner === this.player);
      if (!tr) return;
      tr.uniforms.uAlpha.value = 1 + r * 0.22;
      if (r >= 4) { _c.copy(tr.uniforms.uColor.value).lerp(_crim, 0.25 + (r - 4) * 0.2); tr.uniforms.uColor.value.copy(_c); }
      else if (r >= 2) { tr.uniforms.uColor.value.lerp(_gold, 0.2); }
    },

    // ---- rewards ----------------------------------------------------------------------
    grantKillRewards(mob) {
      const S = this._style, p = this.player;
      if (!S || !mob || !p) return orig.grantKillRewards.apply(this, arguments);
      const r = this.styleRank(), L = mob.level || 1;
      const near = Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) <= (mob.isBoss ? 110 : 75);
      const pays = near && r > 0 && !p.dead && L - (p.level || 1) >= -5;
      this._styleXp = pays ? 1 + PAY.xp[r] : 1;
      let out;
      try { out = orig.grantKillRewards.apply(this, arguments); } finally { this._styleXp = 1; }
      if (!pays) return out;
      S.pot += (2 + L * 1.6) * (mob.isWorldBoss ? 30 : mob.isBoss ? 12 : mob.isElite ? 4 : 1) * PAY.gold[r];
      S.kills++; S.top = Math.max(S.top, r);
      if (!mob.isAdd && Math.random() < PAY.item[r] && this.generateItem && this.spawnItemDrop) {
        const it = this.generateItem({ ilvl: L, minRarity: 'uncommon' });
        if (it) this.spawnItemDrop(mob.pos.clone(), it, 0, null);
      }
      return out;
    },

    gainXP(amount, showText) {
      const k = this._styleXp || 1;
      return orig.gainXP.call(this, k > 1 && amount > 0 ? Math.round(amount * k) : amount, showText);
    },

    // the fight is over: pay the pot
    stylePayout() {
      const S = this._style; if (!S) return 0;
      const gold = Math.round(S.pot), top = S.top;
      S.pot = 0; S.top = 0; S.kills = 0;
      if (gold < 1) return 0;
      this.player.gold = (this.player.gold || 0) + gold;
      S.payEl.innerHTML = `<div class="t">Style bonus · ${RANKS[top].l}</div><div class="g">+${gold} gold</div>`;
      S.payEl.dataset.rank = top;
      S.payEl.classList.add('on');
      S.payT = 2.6;
      if (!this.audio?.playFeedback?.('fs_gold_pile', .16, 1.06)) this.audio?.playSample?.('chime', 1.2, 0.16);
      if (this.saveMMOState) this.saveMMOState();
      return gold;
    },

    // ---- decay ------------------------------------------------------------------------
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      const S = this._style; if (!S) return;
      if (S.payT > 0 && (S.payT -= dt) <= 0) S.payEl.classList.remove('on');
      if (S.pot > 0 && (S.pts <= 0 || this.player.dead)) this.stylePayout();
      if (this.player.dead && S.pts > 0) { S.pts = 0; S.hitN = 0; S.hist.length = 0; this.styleRender(); return; }
      if (S.pts <= 0) { if (S.hitN) { S.hitN = 0; this.styleRender(); } return; }
      S.idle += dt;
      if (S.idle > 1.4) {
        const rate = 7 + this.styleRank() * 5;           // high ranks need constant pressure
        S.pts = Math.max(0, S.pts - rate * dt * Math.min(2.5, 1 + (S.idle - 1.4) * 0.5));
        if (S.pts <= 0) { S.hitN = 0; S.hist.length = 0; }
        this.styleRender();
      }
    }
  });

  window.CR_STYLE = { RANKS, PER_RANK, PAY };
})();
