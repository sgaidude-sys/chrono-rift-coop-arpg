/* =============================================================================
 * Chrono-Rift — reaching Level 50, and Paragon titles (reasons to keep playing at the cap)
 *
 *  • LEVEL 50 MOMENT: a big card when the hero hits the cap: the "Ascendant" title, their place on
 *    the Hall of Fame's "Fastest to 50" board (kept for good), and what Paragon does from here.
 *  • PARAGON TITLES: earned, never pulled from the gacha. Ascendant (Level 50), Veteran (Paragon 5),
 *    Champion (15), Legend (30), Mythic (50). They join the hero's cosmetic titles (mmo_gacha.js),
 *    so they show under the hero's name on the HUD and on co-op partners' name tags, and the newest
 *    one is put on automatically unless the player wears a gacha title. The Hall of Fame shows the
 *    title each hero has earned next to their name.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const CAP = (window.MMO && MMO.WORLD && MMO.WORLD.levelCap) || 50;
  const TITLES = [
    { id: 'pt_ascendant', par: 0, name: 'Ascendant', icon: '🌅' },
    { id: 'pt_veteran', par: 5, name: 'Veteran', icon: '⭐' },
    { id: 'pt_champion', par: 15, name: 'Champion', icon: '🛡️' },
    { id: 'pt_legend', par: 30, name: 'Legend', icon: '🔥' },
    { id: 'pt_mythic', par: 50, name: 'Mythic', icon: '💠' }
  ];
  // join the cosmetic title list (star 0: never in the gacha pool)
  const COS = window.CR_GACHA && CR_GACHA.COS;
  if (COS) TITLES.forEach((t) => { if (!COS[t.id]) COS[t.id] = { kind: 'title', star: 0, name: t.name, icon: t.icon, earned: true }; });

  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hms = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; };
  const orig = { gainXP: GP.gainXP, updateMMOWorld: GP.updateMMOWorld };

  Object.assign(GP, {
    // the best title a hero at this level / Paragon has earned (null below Level 50)
    ascTitleFor(lvl, par) {
      if ((lvl || 0) < CAP) return null;
      let best = null;
      for (const t of TITLES) if ((par || 0) >= t.par) best = t;
      return best;
    },
    ascNext(par) { return TITLES.find((t) => t.par > (par || 0)) || null; },

    // give the hero every title they've earned; put the newest on unless they wear a gacha title
    ascGrant(quiet) {
      if (!COS || !this.gc || (this.player.level || 1) < CAP) return;
      const G = this.gc(); if (!G || !G.own) return;
      const par = (this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      let newest = null;
      TITLES.forEach((t) => { if (par >= t.par && !G.own.includes(t.id)) { G.own.push(t.id); newest = t; } });
      if (!newest) return;
      if (!G.title || /^pt_/.test(G.title)) G.title = newest.id;
      if (this.saveMMOState) this.saveMMOState();
      if (this.broadcastPlayerState) this.broadcastPlayerState(false);
      if (quiet || newest.par === 0) return;                                  // Ascendant is announced by the Level 50 card
      const nx = this.ascNext(par);
      if (this.fameBanner) this.fameBanner('NEW TITLE', `${newest.icon} ${esc(newest.name)}`, `Paragon ${newest.par}: shown under your name${nx ? `. Next: ${esc(nx.name)} at Paragon ${nx.par}` : ''}`);
      else if (this.showLootToast) this.showLootToast(`🏅 New title: ${newest.icon} ${newest.name}!`);
    },

    // ---- the Level 50 card ----
    async ascCard() {
      // wait for other cards (level-up, daily…) to close first, up to 25 s
      for (let i = 0; i < 50; i++) {
        if (!this.isAnyModalOpen && !this.cutsceneActive && !document.querySelector('.cr-eng-card, #cr-daily.on, #cr-wb-card, #cr-lvl-card, #cr-bye')) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      await new Promise((r) => setTimeout(r, 1500));                           // let the Hall of Fame record the climb
      try { if (this.fameLoad) await this.fameLoad(); } catch (e) { /* offline */ }
      const me = this._fame && this._fame.me, fast = me && me.fast;
      const nx = TITLES[1];
      const lines = [
        ['🌅', `Title earned: <b>« Ascendant »</b>, shown under your name`],
        fast ? ['🏆', `Fastest to 50: <b>#${fast.rank}</b> · ${hms(fast.t50)} played. Your place is kept for good`] : ['🏆', 'Your climb is recorded on the Hall of Fame\'s <b>Fastest to 50</b> board'],
        ['✨', '<b>Paragon unlocked.</b> XP keeps counting: every Paragon level gives a stat point and moves you up the Hall of Fame'],
        ['⭐', `Next title: <b>${nx.icon} ${nx.name}</b> at Paragon ${nx.par}. Then Champion (15), Legend (30), Mythic (50)`]
      ];
      document.querySelectorAll('#cr-asc, #cr-fame-up').forEach((x) => x.remove());
      document.body.classList.add('cr-asc-on');
      const c = document.createElement('div'); c.id = 'cr-asc';
      c.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:49;padding:20px 22px 18px;border-radius:2px;width:min(92vw,420px);max-height:90vh;overflow:auto;" +
        "background:linear-gradient(90deg,rgba(201,164,82,.72) 0 0) top left/12px 1px no-repeat,linear-gradient(180deg,rgba(201,164,82,.72) 0 0) top left/1px 12px no-repeat,linear-gradient(270deg,rgba(201,164,82,.72) 0 0) top right/12px 1px no-repeat,linear-gradient(180deg,rgba(201,164,82,.72) 0 0) top right/1px 12px no-repeat,linear-gradient(90deg,rgba(201,164,82,.72) 0 0) bottom left/12px 1px no-repeat,linear-gradient(0deg,rgba(201,164,82,.72) 0 0) bottom left/1px 12px no-repeat,linear-gradient(270deg,rgba(201,164,82,.72) 0 0) bottom right/12px 1px no-repeat,linear-gradient(0deg,rgba(201,164,82,.72) 0 0) bottom right/1px 12px no-repeat,linear-gradient(168deg,rgba(17,20,30,.98),rgba(9,11,17,.99));border:1px solid rgba(154,164,184,.24);box-shadow:0 0 0 1px rgba(4,5,9,.95),0 0 0 2px rgba(201,164,82,.12),0 24px 60px rgba(0,0,0,.78),inset 0 1px 0 rgba(255,248,232,.08);color:#dcd6c8;font-family:'Plus Jakarta Sans',Inter,sans-serif;text-align:left";
      c.innerHTML = `<div style="text-align:center;font:700 10px 'Plus Jakarta Sans',sans-serif;letter-spacing:.32em;color:#c9a452">PARAGON ASCENSION</div>` +
        `<div style="text-align:center;font:600 36px/1.1 'Cinzel',serif;color:#ebd396;text-shadow:0 2px 14px rgba(0,0,0,.8);margin:6px 0 10px">LEVEL ${CAP}</div>` +
        `<div style="height:1px;margin:0 0 12px;background:linear-gradient(90deg,transparent,rgba(201,164,82,.48),transparent)"></div>` +
        lines.map(([i, t]) => `<div style="display:flex;gap:10px;align-items:flex-start;font-size:12.5px;line-height:1.45;margin:7px 0"><span style="font-size:17px;width:24px;text-align:center">${i}</span><span>${t}</span></div>`).join('') +
        `<div style="display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap">` +
        `<button type="button" data-a="hof" style="all:unset;cursor:pointer;padding:10px 18px;border-radius:2px;background:linear-gradient(180deg,rgba(28,33,46,.92),rgba(13,16,24,.96));border:1px solid rgba(154,164,184,.28);box-shadow:0 2px 8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.1);color:#e6e1d6;font:600 11.5px 'Plus Jakarta Sans',sans-serif;letter-spacing:.08em">Hall of Fame</button>` +
        `<button type="button" data-a="ok" style="all:unset;cursor:pointer;padding:10px 22px;border-radius:2px;background:linear-gradient(180deg,#3c2e16 0%,#241b0c 54%,#161007 100%);border:1px solid rgba(212,175,55,.78);box-shadow:0 4px 16px rgba(0,0,0,.65),inset 0 0 0 2px rgba(9,11,17,.88),inset 0 0 0 3px rgba(212,175,55,.22),inset 0 1px 0 rgba(255,236,179,.28);color:#f5e2ae;font:600 11.5px 'Cinzel',serif;letter-spacing:.16em;text-transform:uppercase;text-shadow:0 1px 2px rgba(0,0,0,.85)">CONTINUE</button></div>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        c.remove(); document.body.classList.remove('cr-asc-on');
        if (b.dataset.a === 'hof' && this.openJourney) { this._fameBoard = 'fast'; this.openJourney('fame'); }
      });
      document.body.appendChild(c);
      if (this.haptic) this.haptic([30, 50, 30, 50, 60]);
      try { if (this.audio && this.audio.playUI) this.audio.playUI('open'); } catch (e) { /* audio */ }
    },

    gainXP() {
      const L0 = this.player.level, P0 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      const r = orig.gainXP.apply(this, arguments);
      const P1 = (this.mmoState && this.mmoState.paragon && this.mmoState.paragon.lv) || 0;
      if (L0 < CAP && this.player.level >= CAP) { this.ascGrant(true); this.ascCard(); }
      else if (P1 > P0) this.ascGrant(false);
      return r;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      // heroes already at the cap (or Paragon gained elsewhere): catch up every few seconds
      this._ascT = (this._ascT || 0) - dt;
      if (this._ascT <= 0 && this.isInWorld) { this._ascT = 4; try { this.ascGrant(!this._ascSeen); } catch (e) { /* no gacha state yet */ } this._ascSeen = true; }
    }
  });
})();
