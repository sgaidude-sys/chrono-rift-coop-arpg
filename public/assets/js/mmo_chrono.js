/* =============================================================================
 * Chrono-Rift — Chrono gear: the tier above Mythic, for the players who farm
 *
 *  • CHRONO rarity (mmo_data.js): ×2.1 base stats, 6 bonuses, the strongest legendary power (×2).
 *    Never rolled at random.
 *  • CHRONO SHARDS ⌛: the upgrade material. From every Rift Incursion chest (6, Grand 12) and every
 *    Rift Trial cleared at Tier 15+ (more with the tier).
 *  • DIRECT DROPS: an Incursion chest has a 12% chance of a Chrono piece (Grand 30%); a Trial cleared
 *    at Tier 20+ has a 1%-per-tier-above-20 chance (capped at 15%).
 *  • THE FORGE (Kaelen) gains a Chrono Workshop:
 *      – CHRONO INFUSION: a Mythic you own becomes Chrono (stats lifted to the Chrono tier, one more
 *        bonus, its power kept). 20 ⌛ + gold.
 *      – ATTUNEMENT: a Chrono piece is attuned +1 … +5 (each +5% to its damage, armor and bonuses).
 *        6, 9, 12, 15, 18 ⌛.
 *
 *  Save: mmoState.chrono = { shards, infused, attuned }
 *  Off switch: ?chrono=0 (or localStorage cr_chrono_off = 1): no shards or drops, no workshop
 *  (Chrono items already owned keep working). window.CR_CHRONO.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('chrono') === '0';
  try { if (localStorage.getItem('cr_chrono_off') === '1') off = true; } catch (e) { /* storage blocked */ }

  const RAR = {}; (M.RARITIES || []).forEach((r, i) => { RAR[r.id] = Object.assign({ idx: i }, r); });
  if (!RAR.chrono) return;
  const COL = '#4ff3e6';
  const INFUSE = 20, ATTUNE = [6, 9, 12, 15, 18], ATT_MAX = 5, ATT_STEP = 0.05;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const info = { off, INFUSE, ATTUNE };
  window.CR_CHRONO = info;

  const CSS = `
  .fl-chrono { position: relative; overflow: hidden; animation: flChrono 1.6s ease-in-out infinite alternate; }
  @keyframes flChrono { from { box-shadow: 0 0 6px rgba(79,243,230,.35), inset 0 0 6px rgba(79,243,230,.18); } to { box-shadow: 0 0 16px rgba(79,243,230,.75), inset 0 0 10px rgba(255,214,107,.25); } }
  .fl-chrono::after { content: ''; position: absolute; top: -50%; left: -60%; width: 40%; height: 200%; pointer-events: none;
    background: linear-gradient(100deg, transparent, rgba(180,255,248,.4), transparent); transform: rotate(18deg); animation: flChronoSweep 2.4s linear infinite; }
  @keyframes flChronoSweep { to { left: 130%; } }
  .cr-chw { grid-column: 1 / -1; border-color: rgba(79,243,230,.45) !important; background: linear-gradient(180deg, rgba(79,243,230,.07), rgba(0,0,0,0)) !important; }
  .cr-chw .t { font-family: 'Cinzel', serif; font-weight: 700; color: ${COL}; display: flex; justify-content: space-between; gap: 8px; align-items: baseline; flex-wrap: wrap; }
  .cr-chw .t span { font: 800 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #e9fffd; }
  .cr-chw .d { font-size: 12px; color: var(--text-muted); margin: 3px 0 6px; line-height: 1.4; }
  .cr-chw .row { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-top: 1px solid rgba(255,255,255,.07); }
  .cr-chw .row .n { flex: 1; min-width: 0; font-size: 12px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cr-chw .row .n small { display: block; font-weight: 600; color: var(--text-muted); }
  .cr-chw .row button { flex: none; border-color: ${COL}; white-space: nowrap; }
  .cr-chw .none { font-size: 12px; color: var(--text-muted); padding: 4px 0; }`;
  function ensureCss() {
    if (document.getElementById('cr-chrono-css')) return;
    const st = document.createElement('style'); st.id = 'cr-chrono-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  const orig = {
    renderForgeModal: GP.renderForgeModal, itemTooltipHtml: GP.itemTooltipHtml, renderInventoryModal: GP.renderInventoryModal,
    trialReward: GP.trialReward, incChest: GP.incChest
  };

  Object.assign(GP, {
    chronoState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.chrono) S.chrono = { shards: 0, infused: 0, attuned: 0 };
      return S.chrono;
    },

    chronoAdd(n, why) {
      const C = this.chronoState(); if (!C || !n) return 0;
      C.shards = (C.shards || 0) + n;
      if (why && this.addChatMessage) this.addChatMessage('Chrono', `⌛ +${n} Chrono Shards (${why}). You have ${C.shards}.`, 'sys-loot');
      return n;
    },

    // a Chrono piece made for this hero
    chronoItem(L, slot) {
      const it = this.generateItem({ ilvl: L, rarity: 'chrono', minRarity: 'chrono', cls: this.player.classId, slot });
      if (it) { it.attune = 0; it.chrono = 1; }
      return it;
    },

    // every item the hero owns (equipped first), with where it is
    chronoOwned() {
      const S = this.mmoState; if (!S) return [];
      const out = [];
      Object.keys(S.equip || {}).forEach((k) => { const it = S.equip[k]; if (it) out.push({ it, where: 'Equipped' }); });
      (S.bag || []).forEach((it) => { if (it) out.push({ it, where: 'Bag' }); });
      return out;
    },
    chronoFind(uidStr) { const h = this.chronoOwned().find((o) => o.it.uid === uidStr); return h ? h.it : null; },

    // Mythic → Chrono: stats rise to the Chrono tier, one more bonus, the power stays
    chronoInfuse(uidStr) {
      if (off) return;
      const it = this.chronoFind(uidStr), C = this.chronoState(), p = this.player;
      if (!it || !C || it.rarity !== 'mythic') return;
      const gold = this.chronoInfuseGold(it);
      if ((C.shards || 0) < INFUSE || (p.gold || 0) < gold) { if (this.showLootToast) this.showLootToast(`Need ${INFUSE} ⌛ Chrono Shards and ${gold} 🪙`); return; }
      C.shards -= INFUSE; p.gold -= gold;
      const k = RAR.chrono.mult / RAR.mythic.mult, kA = (0.8 + RAR.chrono.idx * 0.12) / (0.8 + RAR.mythic.idx * 0.12);
      if (it.dmg) it.dmg = Math.round(it.dmg * k);
      if (it.armor) it.armor = Math.round(it.armor * k);
      Object.keys(it.affixes || {}).forEach((a) => { it.affixes[a] = Math.max(1, Math.round(it.affixes[a] * (a === 'vit' ? k : kA))); });
      const pool = (M.AFFIXES || []).filter((a) => !(a.id in it.affixes));
      if (pool.length) {
        const a = pool[Math.floor(Math.random() * pool.length)];
        let v = a.roll(it.ilvl);
        v = a.id === 'vit' ? Math.round(v * RAR.chrono.mult) : Math.max(1, Math.round(v * (0.8 + RAR.chrono.idx * 0.12)));
        it.affixes[a.id] = v;
      }
      it.rarity = 'chrono'; it.attune = 0; it.chrono = 1;
      const pre = M.PREFIXES && M.PREFIXES.chrono;
      if (pre && pre.length && it.baseName) {
        const sfx = it.name && it.name.indexOf(it.baseName) >= 0 ? it.name.slice(it.name.indexOf(it.baseName) + it.baseName.length) : '';
        it.name = `${pre[Math.floor(Math.random() * pre.length)]} ${it.baseName}${sfx}`;
      }
      it.value = Math.round(it.value * 1.6);
      C.infused = (C.infused || 0) + 1;
      this.chronoFlash(`CHRONO INFUSION — ${it.name}`);
      this.chronoAfter(it);
    },
    chronoInfuseGold(it) { return Math.round(200 * Math.max(10, it.ilvl || 1)); },

    // +1 … +5: each step lifts the piece's damage, armor and bonuses by 5% of what it had when it became Chrono
    chronoAttune(uidStr) {
      if (off) return;
      const it = this.chronoFind(uidStr), C = this.chronoState();
      if (!it || !C || it.rarity !== 'chrono') return;
      const a = it.attune || 0; if (a >= ATT_MAX) return;
      const cost = ATTUNE[a];
      if ((C.shards || 0) < cost) { if (this.showLootToast) this.showLootToast(`Need ${cost} ⌛ Chrono Shards`); return; }
      C.shards -= cost;
      if (!it.chBase) it.chBase = { dmg: it.dmg || 0, armor: it.armor || 0, aff: Object.assign({}, it.affixes) };
      const B = it.chBase, f = 1 + ATT_STEP * (a + 1);
      if (B.dmg) it.dmg = Math.round(B.dmg * f);
      if (B.armor) it.armor = Math.round(B.armor * f);
      Object.keys(it.affixes || {}).forEach((k) => { if (B.aff[k] != null) it.affixes[k] = Math.max(B.aff[k], Math.round(B.aff[k] * f)); });
      it.attune = a + 1;
      C.attuned = (C.attuned || 0) + 1;
      this.chronoFlash(`ATTUNED +${it.attune} — ${it.name}`);
      this.chronoAfter(it);
    },

    chronoAfter(it) {
      const eq = this.mmoState && this.mmoState.equip && this.mmoState.equip[it.slot] === it;
      if (eq && this.recalcPlayerStats) this.recalcPlayerStats(false);
      if (eq && this.player._flair) this.player._flair.key = '';
      if (eq && this.broadcastPlayerState) this.broadcastPlayerState(false);
      if (this.saveMMOState) this.saveMMOState();
      if (this.updateHUD) { try { this.updateHUD(); } catch (e) { /* hud */ } }
      this.renderForgeModal();
    },

    chronoFlash(text) {
      const p = this.player; if (!p) return;
      const v = new THREE.Vector3(p.pos.x, 0, p.pos.z);
      if (this.vfxPillar) this.vfxPillar(v, 14, 1.5, 0x4ff3e6, 0xffe29a, 0);
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(p.pos.x, 1.2, p.pos.z), 36, { cols: [0x4ff3e6, 0xffe29a, 0xffffff], speed: [3, 8], life: [0.4, 0.9], grav: 4, width: 0.05, upBias: 0.7 });
      if (this.epicFlash) this.epicFlash(0.4, 360, COL);
      if (this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().add(new THREE.Vector3(0, 2.8, 0)), text.split(' — ')[0], '#7ff8ee', 17);
      if (this.addChatMessage) this.addChatMessage('Forge', `⌛ ${text}`, 'sys-loot');
      if (this.audio && this.audio.playLootChime) this.audio.playLootChime();
    },

    // ---- the Chrono Workshop at the forge ----
    renderForgeModal() {
      const r = orig.renderForgeModal.apply(this, arguments);
      if (off) return r;
      try {
        const grid = document.getElementById('forge-weapons-grid'); if (!grid || !this.mmoState) return r;
        ensureCss();
        const C = this.chronoState(), sh = C.shards || 0, p = this.player;
        const own = this.chronoOwned();
        const myth = own.filter((o) => o.it.rarity === 'mythic');
        const chr = own.filter((o) => o.it.rarity === 'chrono');
        const row = (o, btn) => `<div class="row"><div class="n" style="color:${RAR[o.it.rarity].color};">${esc(o.it.icon || '')} ${esc(o.it.name)}${o.it.attune ? ` <span style="color:#ffe29a;">✦${o.it.attune}</span>` : ''}<small>${o.where} · ${esc((M.EQUIP_SLOTS.find((s) => s.id === o.it.slot) || {}).name || o.it.slot)} · iLvl ${o.it.ilvl}</small></div>${btn}</div>`;
        const infRows = myth.map((o) => {
          const g = this.chronoInfuseGold(o.it), ok = sh >= INFUSE && (p.gold || 0) >= g;
          return row(o, `<button class="mini-btn" ${ok ? '' : 'disabled'} onclick="window.game.chronoInfuse('${o.it.uid}')">Infuse — ${INFUSE} ⌛, ${g} 🪙</button>`);
        }).join('');
        const attRows = chr.map((o) => {
          const a = o.it.attune || 0;
          if (a >= ATT_MAX) return row(o, '<button class="mini-btn" disabled>MAX ✦5</button>');
          const c = ATTUNE[a];
          return row(o, `<button class="mini-btn" ${sh >= c ? '' : 'disabled'} onclick="window.game.chronoAttune('${o.it.uid}')">Attune +${a + 1} — ${c} ⌛</button>`);
        }).join('');
        // the goal: World Tier gates need a Chrono Rating (mmo_wtier.js); show where the hero stands
        let goal = '';
        if (this.wtChronoRating && this.wtNextGate && (p.level || 1) >= ((M.WORLD && M.WORLD.levelCap) || 50)) {
          const cr = this.wtChronoRating(), G = this.wtNextGate();
          const worn = Object.values((this.mmoState && this.mmoState.equip) || {}).filter((it) => it && it.rarity === 'chrono');
          const att = worn.reduce((n, it) => n + (it.attune || 0), 0);
          const bagged = chr.filter((o) => !worn.includes(o.it)).length;
          const cheap = chr.filter((o) => (o.it.attune || 0) < ATT_MAX).map((o) => ATTUNE[o.it.attune || 0]).sort((x, y) => x - y)[0];
          const tips = [];
          if (bagged) tips.push(`wear the ${bagged} Chrono piece${bagged > 1 ? 's' : ''} in your bag (+${bagged})`);
          if (cheap != null) tips.push(`next attunement: ${cheap} ⌛ (+1)`);
          if (myth.length) tips.push(`infuse a Mythic: ${INFUSE} ⌛ (+1)`);
          const pct = G ? Math.min(100, Math.round(cr / G.need * 100)) : 100;
          goal = `<div class="cr-chg" style="margin:8px 0 4px;padding:8px 10px;border:1px solid rgba(255,226,154,.35);border-radius:4px;background:rgba(255,226,154,.06);">
            <div style="display:flex;justify-content:space-between;gap:8px;font:800 11px 'Plus Jakarta Sans',sans-serif;letter-spacing:1px;color:#ffe29a;"><span>⌛ CHRONO RATING ${cr}</span><span>${G ? `WORLD TIER ${G.t} NEEDS ${G.need}` : 'EVERY TIER OPEN'}</span></div>
            <div style="height:6px;margin:6px 0;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#c98a2a,#ffe29a);"></div></div>
            <div style="font:500 11px/1.45 'Plus Jakarta Sans',sans-serif;color:rgba(235,230,220,.8);">Worn: ${worn.length} Chrono piece${worn.length === 1 ? '' : 's'} · ${att} attunement${att === 1 ? '' : 's'}. 1 per piece worn, +1 per attunement.${tips.length ? '<br>Next: ' + tips.join(' · ') : ''}</div></div>`;
        }
        const card = document.createElement('div');
        card.className = 'weapon-card cr-chw';
        card.innerHTML = `<div class="t">⌛ Chrono Workshop <span>${sh} Chrono Shards</span></div>
          <div class="d">Chrono is the tier above Mythic. Earn shards from Rift Incursions and Rift Trials at Tier 15+. Infuse a Mythic to make it Chrono, then attune it up to +5 (+5% stats each). At Level 50 your Chrono gear ascends with your highest World Tier, so it never falls behind.</div>
          ${goal}
          <div style="font:800 10px 'Plus Jakarta Sans',sans-serif;letter-spacing:1.4px;color:#ff8aa0;margin-top:4px;">CHRONO INFUSION</div>
          ${infRows || '<div class="none">No Mythic gear yet. World bosses, Incursions and Trials drop them.</div>'}
          <div style="font:800 10px 'Plus Jakarta Sans',sans-serif;letter-spacing:1.4px;color:${COL};margin-top:8px;">ATTUNEMENT</div>
          ${attRows || '<div class="none">No Chrono gear yet.</div>'}`;
        grid.appendChild(card);
      } catch (e) { console.warn('[chrono] workshop', e); }
      return r;
    },

    itemTooltipHtml(it) {
      let html = orig.itemTooltipHtml.apply(this, arguments);
      if (it && it.rarity === 'chrono') {
        const line = `<div style="font-size:11px;color:#ffe29a;">⌛ Attuned ${it.attune || 0}/${ATT_MAX}${(it.attune || 0) < ATT_MAX ? ' · attune it at the Forge' : ''}</div>`;
        const req = html.indexOf('Requires Level');
        const at = req > 0 ? html.lastIndexOf('<div', req) : -1;
        html = at > 0 ? html.slice(0, at) + line + html.slice(at) : html + line;
      }
      return html;
    },

    // the shimmer on Chrono gear in the bag
    renderInventoryModal() {
      const r = orig.renderInventoryModal.apply(this, arguments);
      try {
        ensureCss();
        const st = this.mmoState; if (!st) return r;
        const byUid = {};
        (st.bag || []).forEach((i) => { if (i) byUid[i.uid] = i; });
        Object.values(st.equip || {}).forEach((i) => { if (i) byUid[i.uid] = i; });
        document.querySelectorAll('#inventory-modal [onmouseenter*="showItemTip"]').forEach((el) => {
          const m = /showItemTip\('([^']+)'/.exec(el.getAttribute('onmouseenter') || '');
          const it = m && byUid[m[1]];
          if (it && it.rarity === 'chrono') el.classList.add('fl-chrono');
        });
        const sum = document.getElementById('inv-hero-summary');
        const C = this.chronoState();
        if (sum && C && (C.shards || C.infused) && !sum.querySelector('.cr-chs')) {
          const d = document.createElement('div'); d.className = 'inv-stat-row cr-chs';
          d.innerHTML = `<span>Chrono Shards</span><span><b style="color:${COL};">${C.shards || 0} ⌛</b></span>`;
          sum.appendChild(d);
        }
      } catch (e) { /* cosmetic */ }
      return r;
    }
  });

  if (off) return;

  // ---- where Chrono comes from ----
  Object.assign(GP, {
    // Rift Incursion chest: shards always, sometimes a Chrono piece
    incChest(mob) {
      const S = this.incState ? this.incState() : null;
      const fresh = !!(S && mob && !S.claimed.includes(mob.incSlot));
      const r = orig.incChest ? orig.incChest.apply(this, arguments) : undefined;
      if (!fresh) return r;
      try {
        const grand = !!mob.incGrand, n = grand ? 12 : 6;
        this.chronoAdd(n);
        const add = [`⌛ ${n} Chrono Shards`];
        if (Math.random() < (grand ? 0.3 : 0.12)) {
          const it = this.chronoItem((mob.level || 30) + 3);
          if (it) { this.spawnItemDrop(this.player.pos, it, 0, null); add.push(`<span style="color:${COL};">⌛ ${esc(it.name)}</span>`); }
        }
        if (this.saveMMOState) this.saveMMOState();
        const rw = document.querySelector('.cr-eng-card.cr-incc .rw');
        if (rw) rw.innerHTML += '<br>' + add.join('<br>');
        if (this.addChatMessage) this.addChatMessage('Rift Incursion', `⌛ Also in the chest: ${add.map((l) => l.replace(/<[^>]+>/g, '')).join(', ')}.`, 'sys-loot');
      } catch (e) { console.warn('[chrono] incursion', e); }
      return r;
    },

    // Rift Trials from Tier 15: shards, and from Tier 20 a chance of a Chrono piece
    trialReward(rf, left) {
      const r = orig.trialReward ? orig.trialReward.apply(this, arguments) : undefined;
      try {
        const T = (rf && rf.tier) || 0;
        if (T >= 15) {
          const n = Math.min(10, 1 + Math.floor((T - 15) / 5));
          this.chronoAdd(n, `Trial Tier ${T}`);
          if (T > 20 && Math.random() < Math.min(0.15, 0.01 * (T - 20))) {
            const it = this.chronoItem(Math.max(this.player.level || 1, rf.lv || 1) + 2);
            if (it) {
              this.spawnItemDrop(this.player.pos.clone(), it, 0, null);
              if (this.addChatMessage) this.addChatMessage('Trial', `⌛ A Chrono piece fell from the Trial: ${it.name}!`, 'sys-loot');
            }
          }
          if (this.saveMMOState) this.saveMMOState();
        }
      } catch (e) { console.warn('[chrono] trial', e); }
      return r;
    }
  });
})();
